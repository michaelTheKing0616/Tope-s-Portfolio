import { evaluateClubPlayingTimeCoverage } from "@draftballer/data";
import { fetchWikidataQidsForTitles } from "./wikidata.js";
import { validateClubSeasonPinTitle } from "./club-season-pin.js";
import { extractSquadRowsFromSeasonHtml } from "./wikipedia.js";
import {
  fallbackLanguageChain,
  fetchWikipediaHtmlForLang,
  fetchWikidataSitelinkTitle,
  homeWikiLanguageForLeague,
  resolveWikipediaTitleForLang,
  searchWikipediaLang,
  type WikiFallbackLang,
} from "./wikipedia-locale.js";
import type { WikipediaPageMeta } from "./wikipedia.js";

export type ClubSeasonPageResolveInput = {
  clubSeasonId: string;
  clubDisplayName: string;
  seasonLabel: string;
  leagueId: string;
  wikipediaSeasonTitle?: string;
  wikipediaClubTitle?: string;
};

export type ResolvedClubSeasonPage = {
  meta: WikipediaPageMeta;
  html: string;
  sourceLanguage: WikiFallbackLang;
  resolvedVia: "en_config" | "en_search" | "wikidata_sitelink" | "lang_search";
};

function seasonTokens(seasonLabel: string): string[] {
  const m = seasonLabel.match(/(\d{4})[–-](\d{2}|\d{4})/);
  if (!m) return [seasonLabel];
  const start = m[1]!;
  const end = m[2]!.length === 2 ? m[2]! : m[2]!.slice(-2);
  const enDash = `${start}–${end}`;
  const hyphen = `${start}-${end}`;
  return [enDash, hyphen, seasonLabel];
}

/** Require a stat-backed squad (not EN roster-only) before accepting a Wikipedia page. */
export function pageHasUsableSquad(html: string, wikiLanguage: WikiFallbackLang = "en"): boolean {
  const rows = extractSquadRowsFromSeasonHtml(html, { wikiLanguage });
  if (rows.length < 11) return false;
  const cov = evaluateClubPlayingTimeCoverage(
    rows.map((r) => ({
      appearances: r.appearances,
      leagueAppearances: r.leagueAppearances,
      allCompetitionAppearances: r.allCompetitionAppearances,
      starts: r.starts,
    })),
  );
  return cov.rate >= 0.9;
}

async function tryLangTitle(
  lang: WikiFallbackLang,
  title: string,
  pinId: string,
  clubDisplayName: string,
  seasonLabel: string,
): Promise<ResolvedClubSeasonPage | undefined> {
  const resolved = await resolveWikipediaTitleForLang(lang, title);
  if (!resolved) return undefined;
  const pinCheck = validateClubSeasonPinTitle(resolved, seasonLabel, clubDisplayName);
  if (!pinCheck.valid) return undefined;
  const { meta, html } = await fetchWikipediaHtmlForLang(lang, resolved, undefined, { pinId });
  if (!pageHasUsableSquad(html, lang)) return undefined;
  return {
    meta: { ...meta, wikiLanguage: lang, licence: "CC-BY-SA-4.0" },
    html,
    sourceLanguage: lang,
    resolvedVia: lang === "en" ? "en_config" : "wikidata_sitelink",
  };
}

async function searchLangForSeason(
  lang: WikiFallbackLang,
  input: ClubSeasonPageResolveInput,
): Promise<ResolvedClubSeasonPage | undefined> {
  const club = input.wikipediaClubTitle ?? input.clubDisplayName;
  for (const tok of seasonTokens(input.seasonLabel)) {
    const queries = [
      `${tok} ${club}`,
      `${tok} ${club} season`,
      `stagione ${tok} ${club}`,
      `temporada ${tok} ${club}`,
      `${tok} Saison ${club}`,
    ];
    for (const q of queries) {
      const hits = await searchWikipediaLang(lang, q, 6);
      for (const hit of hits) {
        const pinCheck = validateClubSeasonPinTitle(hit.title, input.seasonLabel, input.clubDisplayName);
        if (!pinCheck.valid) continue;
        const got = await tryLangTitle(lang, hit.title, input.clubSeasonId, input.clubDisplayName, input.seasonLabel);
        if (got) {
          return { ...got, resolvedVia: lang === "en" ? "en_search" : "lang_search" };
        }
      }
    }
  }
  return undefined;
}

async function localizedClubNames(
  input: ClubSeasonPageResolveInput,
  lang: WikiFallbackLang,
): Promise<string[]> {
  const names = new Set<string>();
  if (input.wikipediaClubTitle) names.add(input.wikipediaClubTitle);
  names.add(input.clubDisplayName);
  if (input.wikipediaClubTitle) {
    const qidMap = await fetchWikidataQidsForTitles([input.wikipediaClubTitle]);
    const qid = qidMap.get(input.wikipediaClubTitle);
    if (qid) {
      const localized = await fetchWikidataSitelinkTitle(qid, lang);
      if (localized) names.add(localized);
    }
  }
  return [...names];
}

async function searchLangForSeasonWithLocalizedClub(
  lang: WikiFallbackLang,
  input: ClubSeasonPageResolveInput,
): Promise<ResolvedClubSeasonPage | undefined> {
  const clubs = await localizedClubNames(input, lang);
  for (const club of clubs) {
    const hit = await searchLangForSeason(lang, { ...input, wikipediaClubTitle: club });
    if (hit) return hit;
  }
  return searchLangForSeason(lang, input);
}

export type ClubSeasonFallbackOptions = {
  /** Languages to skip (e.g. after EN roster-only failed the 90% gate). */
  skipLanguages?: WikiFallbackLang[];
  /** When true, skip exhaustive EN search after configured EN title fails (existing unusable EN pin). */
  skipEnSearch?: boolean;
};

/** EN first, then home-league language, then remaining CC BY-SA Wikipedias. */
export async function resolveClubSeasonPageWithFallback(
  input: ClubSeasonPageResolveInput,
  options?: ClubSeasonFallbackOptions,
): Promise<ResolvedClubSeasonPage | undefined> {
  const home = homeWikiLanguageForLeague(input.leagueId);
  const chain = fallbackLanguageChain(home);
  const skip = new Set(options?.skipLanguages ?? []);

  if (!skip.has("en") && input.wikipediaSeasonTitle?.trim()) {
    const en = await tryLangTitle(
      "en",
      input.wikipediaSeasonTitle,
      input.clubSeasonId,
      input.clubDisplayName,
      input.seasonLabel,
    );
    if (en) return { ...en, resolvedVia: "en_config" };
  }

  if (!skip.has("en") && !options?.skipEnSearch) {
    const enSearch = await searchLangForSeason("en", input);
    if (enSearch) return enSearch;
  }

  for (const lang of chain) {
    if (lang === "en" || skip.has(lang)) continue;
    const viaSearch = await searchLangForSeasonWithLocalizedClub(lang, input);
    if (viaSearch) return viaSearch;
  }
  return undefined;
}