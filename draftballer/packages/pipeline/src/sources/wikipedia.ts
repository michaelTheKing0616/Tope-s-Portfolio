import * as cheerio from "cheerio";
import { fetchJson } from "../util/http.js";
import { cacheFile, readCache, writeCache } from "../util/cache.js";
import { cacheDir, draftballerRoot } from "../config/paths.js";

export type WikipediaPageMeta = {
  title: string;
  pageid: number;
  revisionId?: number;
  pageUrl: string;
};

type ParseResponse = {
  parse?: {
    pageid: number;
    title: string;
    revid?: number;
    text?: { "*": string };
  };
};

type WikiSearchResponse = {
  query?: { search?: Array<{ title: string; pageid: number }> };
};

const API = "https://en.wikipedia.org/w/api.php";

export async function fetchWikipediaHtml(title: string): Promise<{
  meta: WikipediaPageMeta;
  html: string;
}> {
  const cacheKey = cacheFile(cacheDir(draftballerRoot()), "wikipedia-parse", title);
  const cached = readCache<{ meta: WikipediaPageMeta; html: string }>(cacheKey);
  if (cached) return cached;
  const url = `${API}?action=parse&page=${encodeURIComponent(title)}&prop=text|revid&format=json&origin=*`;
  const data = await fetchJson<ParseResponse>(url, `wikipedia parse ${title}`);
  const parse = data.parse;
  if (!parse?.text?.["*"]) throw new Error(`Wikipedia parse failed for ${title}`);
  const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
  const result = {
    meta: {
      title: parse.title,
      pageid: parse.pageid,
      revisionId: parse.revid,
      pageUrl,
    },
    html: parse.text["*"],
  };
  writeCache(cacheKey, result);
  return result;
}

export async function resolveWikipediaTitle(title: string): Promise<string> {
  const url = `${API}?action=query&titles=${encodeURIComponent(title)}&format=json&origin=*`;
  const data = await fetchJson<{ query?: { pages?: Record<string, { missing?: string; title?: string }> } }>(
    url,
    `wikipedia exists ${title}`,
  );
  const pages = data.query?.pages ?? {};
  const page = Object.values(pages)[0];
  if (page?.missing !== undefined) {
    const searchUrl = `${API}?action=query&list=search&srsearch=${encodeURIComponent(title)}&srlimit=1&format=json&origin=*`;
    const search = await fetchJson<WikiSearchResponse>(searchUrl, `wikipedia search ${title}`);
    const hit = search.query?.search?.[0];
    if (!hit) throw new Error(`Wikipedia page not found: ${title}`);
    return hit.title;
  }
  return page?.title ?? title;
}

export type ParsedSquadRow = {
  displayName: string;
  shirtNumber?: number;
  positions: string[];
  nationality?: string;
  age?: number;
  appearances?: number;
  goals?: number;
  starts?: number;
  statsIncomplete: boolean;
};

function parseIntLoose(raw: string | undefined): number | undefined {
  if (!raw?.trim()) return undefined;
  const n = parseInt(raw.replace(/[^0-9-]/g, ""), 10);
  return Number.isFinite(n) ? n : undefined;
}

function playerKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSquadStatsMap(html: string): Map<
  string,
  { appearances?: number; goals?: number; starts?: number }
> {
  const stats = new Map<string, { appearances?: number; goals?: number; starts?: number }>();
  const anchorIdx = html.search(/id="Squad_stats"/i);
  if (anchorIdx < 0) return stats;
  const slice = html.slice(anchorIdx, anchorIdx + 120_000);
  const tableOpen = slice.search(/<table[^>]*wikitable/i);
  if (tableOpen < 0) return stats;
  const tableHtml = slice.slice(tableOpen);
  const tableClose = tableHtml.search(/<\/table>/i);
  if (tableClose < 0) return stats;
  const $ = cheerio.load(`<div>${tableHtml.slice(0, tableClose + 8)}</div>`);
  const table = $("table").first();
  if (!table.length) return stats;

  let headerRowIdx = -1;
  table.find("tr").each((i, tr) => {
    const thText = $(tr)
      .find("th")
      .map((__, el) => $(el).text().toLowerCase())
      .get()
      .join(" ");
    if (thText.includes("name") && thText.includes("app")) headerRowIdx = i;
  });
  if (headerRowIdx < 0) return stats;

  table
    .find("tr")
    .slice(headerRowIdx + 1)
    .each((__, tr) => {
      const cells = $(tr).find("td");
      if (cells.length < 6) return;
      const nameCell = $(cells[3]);
      const link = nameCell.find("a").first();
      const displayName =
        link.attr("title")?.trim() || link.text().trim() || nameCell.text().trim();
      if (!displayName) return;
      const starts = parseIntLoose($(cells[4]).text());
      const appearances = parseIntLoose($(cells[5]).text());
      const goals = parseIntLoose($(cells[6]).text());
      stats.set(playerKey(displayName), { appearances, goals, starts });
      if (link.text().trim()) {
        stats.set(playerKey(link.text().trim()), { appearances, goals, starts });
      }
    });
  return stats;
}

function headerIndex(headers: string[], ...needles: string[]): number {
  const lower = headers.map((h) => h.toLowerCase());
  for (const needle of needles) {
    const idx = lower.findIndex((h) => h.includes(needle));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function extractSquadRowsFromSeasonHtml(html: string): ParsedSquadRow[] {
  const $ = cheerio.load(html);
  const rows: ParsedSquadRow[] = [];
  $("table.wikitable").each((_, table) => {
    const headerCells = $(table).find("tr").first().find("th,td");
    const headers = headerCells
      .map((__, el) => $(el).text().replace(/\[[\d]+\]/g, "").trim().toLowerCase())
      .get();
    if (!headers.some((h) => h.includes("player") || h.includes("name"))) return;
    const posIdx = headerIndex(headers, "pos");
    const nameIdx = headerIndex(headers, "player", "name");
    const natIdx = headerIndex(headers, "nat");
    const ageIdx = headerIndex(headers, "age");
    const appsIdx = headerIndex(headers, "apps", "appear");
    const goalsIdx = headerIndex(headers, "goal");
    const noIdx = headerIndex(headers, "no.", "no ", "number");
    if (nameIdx < 0) return;

    $(table)
      .find("tr")
      .slice(1)
      .each((__, tr) => {
        const cells = $(tr).find("td");
        if (!cells.length) return;
        const nameCell = $(cells[nameIdx]);
        const link = nameCell.find("a").first();
        const displayName = (link.text() || nameCell.text()).replace(/\[[\d]+\]/g, "").trim();
        if (!displayName || displayName.toLowerCase() === "player") return;
        const pos = posIdx >= 0 ? $(cells[posIdx]).text().trim() : "";
        const positions = pos ? [pos] : [];
        const nationality = natIdx >= 0 ? $(cells[natIdx]).find("a").attr("title") ?? $(cells[natIdx]).text().trim() : undefined;
        const age = ageIdx >= 0 ? parseIntLoose($(cells[ageIdx]).text()) : undefined;
        const appearances = appsIdx >= 0 ? parseIntLoose($(cells[appsIdx]).text()) : undefined;
        const goals = goalsIdx >= 0 ? parseIntLoose($(cells[goalsIdx]).text()) : undefined;
        const shirtNumber = noIdx >= 0 ? parseIntLoose($(cells[noIdx]).text()) : undefined;
        const statsIncomplete = appearances === undefined && goals === undefined;
        rows.push({
          displayName,
          shirtNumber,
          positions,
          nationality: nationality?.replace(/\[[\d]+\]/g, "").trim() || undefined,
          age,
          appearances,
          goals,
          statsIncomplete,
        });
      });
  });
  const statsMap = extractSquadStatsMap(html);
  if (statsMap.size) {
    for (const r of rows) {
      const stat =
        statsMap.get(playerKey(r.displayName)) ??
        statsMap.get(playerKey(r.displayName.split(" ").pop() ?? r.displayName));
      if (stat) {
        r.appearances = stat.appearances ?? r.appearances;
        r.goals = stat.goals ?? r.goals;
        r.starts = stat.starts ?? r.starts;
        r.statsIncomplete = r.appearances === undefined && r.goals === undefined;
      }
    }
  }

  const dedup = new Map<string, ParsedSquadRow>();
  for (const r of rows) {
    const key = playerKey(r.displayName);
    const prev = dedup.get(key);
    if (!prev) dedup.set(key, r);
    else if ((r.appearances ?? 0) > (prev.appearances ?? 0)) dedup.set(key, r);
  }
  return [...dedup.values()];
}

/** Parse "UEFA Euro 2004 squads" style pages: h3 nation + following table. */
export function extractInternationalSquadsFromHtml(
  html: string,
  nationFilter?: string[],
): Array<{ nationHeading: string; rows: ParsedSquadRow[] }> {
  const $ = cheerio.load(html);
  const sections: Array<{ nationHeading: string; rows: ParsedSquadRow[] }> = [];
  $("h3, h2").each((_, heading) => {
    const nationHeading = $(heading).find(".mw-headline").text().trim() || $(heading).text().trim();
    if (!nationHeading) return;
    const table = $(heading).nextAll("table.wikitable").first();
    if (!table.length) return;
    const fragment = cheerio.load("<div>" + $.html(table) + "</div>")("div").html() ?? "";
    const rows = extractSquadRowsFromSeasonHtml(fragment);
    if (!rows.length) return;
    sections.push({ nationHeading, rows });
  });
  if (!nationFilter?.length) return sections;
  const norm = (s: string) => s.toLowerCase();
  return sections.filter((s) =>
    nationFilter.some((f) => norm(s.nationHeading).includes(f) || norm(f).includes(norm(s.nationHeading))),
  );
}

export async function fetchWikidataQidsForTitles(
  titles: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const chunkSize = 40;
  for (let i = 0; i < titles.length; i += chunkSize) {
    const chunk = titles.slice(i, i + chunkSize);
    const url = `${API}?action=query&prop=pageprops&ppprop=wikibase_item&titles=${chunk.map((t) => encodeURIComponent(t)).join("|")}&format=json&origin=*`;
    const data = await fetchJson<{
      query?: { pages?: Record<string, { title?: string; pageprops?: { wikibase_item?: string } }> };
    }>(url, "wikipedia wikibase_item");
    for (const p of Object.values(data.query?.pages ?? {})) {
      const qid = p.pageprops?.wikibase_item;
      if (p.title && qid) map.set(p.title, qid);
    }
  }
  return map;
}