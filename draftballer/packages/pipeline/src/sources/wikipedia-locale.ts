import { fetchJson } from "../util/http.js";
import { cacheDir, draftballerRoot } from "../config/paths.js";
import { cacheFile, readCache, writeCache } from "../util/cache.js";
import type { WikipediaPageMeta } from "./wikipedia.js";
import { readPinnedWikipediaParse } from "./wikipedia.js";

export const WIKI_FALLBACK_LANGS = ["en", "es", "de", "it", "fr"] as const;
export type WikiFallbackLang = (typeof WIKI_FALLBACK_LANGS)[number];

const LICENCE = "CC-BY-SA-4.0" as const;

export function homeWikiLanguageForLeague(leagueId: string): WikiFallbackLang {
  if (leagueId.startsWith("esp")) return "es";
  if (leagueId.startsWith("de-")) return "de";
  if (leagueId.startsWith("it-")) return "it";
  if (leagueId.startsWith("fra")) return "fr";
  return "en";
}

export function fallbackLanguageChain(home: WikiFallbackLang): WikiFallbackLang[] {
  const rest = WIKI_FALLBACK_LANGS.filter((l) => l !== "en" && l !== home);
  if (home === "en") return ["en", ...rest];
  return ["en", home, ...rest.filter((l) => l !== home)];
}

function apiBase(lang: WikiFallbackLang): string {
  return `https://${lang}.wikipedia.org/w/api.php`;
}

function pageUrlFor(lang: WikiFallbackLang, title: string): string {
  return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

type ParseResponse = {
  parse?: {
    pageid: number;
    title: string;
    revid?: number;
    text?: { "*": string };
  };
};

export async function fetchWikipediaHtmlForLang(
  lang: WikiFallbackLang,
  title: string,
  revisionId?: number,
  options?: { pinId?: string },
): Promise<{ meta: WikipediaPageMeta; html: string }> {
  if (lang === "en" && options?.pinId) {
    const pinned = readPinnedWikipediaParse(options.pinId);
    if (pinned?.meta.pageUrl.includes("en.wikipedia.org")) return pinned;
  }
  const cacheKey = cacheFile(
    cacheDir(draftballerRoot()),
    `wikipedia-parse-${lang}`,
    revisionId ? `${title}@rev${revisionId}` : title,
  );
  const cached = readCache<{ meta: WikipediaPageMeta; html: string }>(cacheKey);
  if (cached) return cached;
  const API = apiBase(lang);
  const url = revisionId
    ? `${API}?action=parse&oldid=${revisionId}&prop=text|revid|displaytitle&format=json&origin=*`
    : `${API}?action=parse&page=${encodeURIComponent(title)}&redirects=1&prop=text|revid|displaytitle&format=json&origin=*`;
  const data = await fetchJson<ParseResponse>(url, `wikipedia ${lang} parse ${title}`);
  const parse = data.parse;
  if (!parse?.text?.["*"]) throw new Error(`Wikipedia parse failed (${lang}) for ${title}`);
  const result = {
    meta: {
      title: parse.title,
      pageid: parse.pageid,
      revisionId: parse.revid ?? revisionId,
      pageUrl: pageUrlFor(lang, parse.title),
      wikiLanguage: lang,
      licence: LICENCE,
    },
    html: parse.text["*"],
  };
  writeCache(cacheKey, result);
  return result;
}

export async function searchWikipediaLang(
  lang: WikiFallbackLang,
  query: string,
  limit = 8,
): Promise<Array<{ title: string; pageid: number }>> {
  const url = `${apiBase(lang)}?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=${limit}&format=json&origin=*`;
  const data = await fetchJson<{
    query?: { search?: Array<{ title: string; pageid: number }> };
  }>(url, `wikipedia ${lang} search`);
  return data.query?.search ?? [];
}

export async function fetchWikidataSitelinkTitle(
  qid: string,
  lang: WikiFallbackLang,
): Promise<string | undefined> {
  if (!qid.startsWith("Q")) return undefined;
  const url = `https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`;
  const data = await fetchJson<{
    entities?: Record<string, { sitelinks?: Record<string, { title: string }> }>;
  }>(url, `wikidata sitelinks ${qid}`);
  const entity = data.entities?.[qid];
  const key = `${lang}wiki`;
  return entity?.sitelinks?.[key]?.title;
}

export async function resolveWikipediaTitleForLang(
  lang: WikiFallbackLang,
  title: string,
): Promise<string | undefined> {
  const url = `${apiBase(lang)}?action=query&redirects&titles=${encodeURIComponent(title)}&format=json&origin=*`;
  const data = await fetchJson<{
    query?: { pages?: Record<string, { missing?: string; title?: string }> };
  }>(url, `wikipedia ${lang} title exists`);
  for (const p of Object.values(data.query?.pages ?? {})) {
    if (!p.missing && p.title) return p.title;
  }
  return undefined;
}