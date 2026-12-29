import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { fetchJson } from "../util/http.js";
import { cacheFile, readCache, writeCache } from "../util/cache.js";
import { cacheDir, draftballerRoot } from "../config/paths.js";
import {
  isPlausiblePlayerName,
  headerIndex,
  headerTexts,
  isInternationalSquadTable,
  isLikelyClubArticleTitle,
  isSquadLikeTable,
  isSquadStatisticsCaption,
  isTransferOrStaffTable,
  normalizePositionLabel,
  parseIntLoose,
  wikiPlayerTitleFromCell,
} from "./wikipedia-table-utils.js";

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

export async function fetchWikipediaHtml(
  title: string,
  revisionId?: number,
): Promise<{ meta: WikipediaPageMeta; html: string }> {
  const cacheKey = cacheFile(
    cacheDir(draftballerRoot()),
    "wikipedia-parse",
    revisionId ? `${title}@rev${revisionId}` : title,
  );
  const cached = readCache<{ meta: WikipediaPageMeta; html: string }>(cacheKey);
  if (cached) return cached;
  const url = revisionId
    ? `${API}?action=parse&oldid=${revisionId}&prop=text|revid|displaytitle&format=json&origin=*`
    : `${API}?action=parse&page=${encodeURIComponent(title)}&redirects=1&prop=text|revid|displaytitle&format=json&origin=*`;
  const data = await fetchJson<ParseResponse>(url, `wikipedia parse ${title}`);
  const parse = data.parse;
  if (!parse?.text?.["*"]) throw new Error(`Wikipedia parse failed for ${title}`);
  const resolvedTitle = parse.title;
  const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(resolvedTitle.replace(/ /g, "_"))}`;
  const result = {
    meta: {
      title: resolvedTitle,
      pageid: parse.pageid,
      revisionId: parse.revid ?? revisionId,
      pageUrl,
    },
    html: parse.text["*"],
  };
  writeCache(cacheKey, result);
  return result;
}

export async function resolveWikipediaTitle(title: string): Promise<string> {
  const url = `${API}?action=query&titles=${encodeURIComponent(title)}&format=json&origin=*`;
  const data = await fetchJson<{
    query?: { pages?: Record<string, { missing?: string; title?: string }> };
  }>(url, `wikipedia exists ${title}`);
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
  wikipediaPlayerTitle?: string;
  shirtNumber?: number;
  positions: string[];
  nationality?: string;
  age?: number;
  appearances?: number;
  goals?: number;
  starts?: number;
  statsIncomplete: boolean;
};

const SQUAD_SECTION_ANCHOR =
  /id="(First[-_]team_squad|Squad_statistics|Squad_stats|Squad_information|First_team_squad|Squad|Players)"/gi;
const SQUAD_SECTION_HEADING =
  /^(first[- ]team squad|squad statistics|squad stats|squad information|squad|players|senior squad|team squad)\s*$/i;

function collectSquadSectionSlices(html: string): string[] {
  if (/class="redirectMsg"/i.test(html)) {
    return [];
  }
  const $ = cheerio.load(html);
  const slices: string[] = [];
  const majorSections: number[] = [];

  $(".mw-parser-output")
    .find("div.mw-heading2, h2")
    .each((_, el) => {
      const idx = html.indexOf($.html(el));
      if (idx >= 0) majorSections.push(idx);
    });
  majorSections.sort((a, b) => a - b);

  const nextMajorAfter = (start: number): number => {
    for (const idx of majorSections) {
      if (idx > start) return idx;
    }
    return html.length;
  };

  $(".mw-parser-output")
    .find("div.mw-heading, h2, h3")
    .each((_, el) => {
      const headline =
        $(el).find(".mw-headline, h2, h3").first().text() || $(el).text();
      const text = headline.replace(/\s*\[edit\]\s*$/i, "").trim();
      if (!SQUAD_SECTION_HEADING.test(text)) return;
      const idx = html.indexOf($.html(el));
      if (idx < 0) return;
      const end = nextMajorAfter(idx);
      slices.push(html.slice(idx, end));
    });

  if (!slices.length) {
    for (const m of html.matchAll(SQUAD_SECTION_ANCHOR)) {
      const start = m.index ?? 0;
      slices.push(html.slice(start, nextMajorAfter(start)));
    }
  }
  return slices;
}

function playerNameFromDataRow($: cheerio.CheerioAPI, tr: cheerio.Cheerio<Element>): {
  displayName: string;
  wikipediaPlayerTitle?: string;
} {
  const rowHeader = tr.find('th[scope="row"]').first();
  if (rowHeader.length) {
    const fromRow = wikiPlayerTitleFromCell($, rowHeader);
    if (fromRow.displayName) return fromRow;
  }
  return { displayName: "", wikipediaPlayerTitle: undefined };
}

function tableHasDisciplineColumns($: cheerio.CheerioAPI, table: cheerio.Cheerio<Element>): boolean {
  let found = false;
  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    if (headers.some((h) => h.includes("discipline") || h.includes("book"))) {
      found = true;
      return false;
    }
  });
  return found;
}

function totalAppsGoalsFromStatsRow(
  tr: cheerio.Cheerio<Element>,
  options?: { disciplineColumns?: boolean },
): { appearances?: number; goals?: number } {
  const cells = tr.find("td");
  if (cells.length < 4) return {};
  const offset = options?.disciplineColumns ? 4 : 2;
  const appsCell = cells.eq(cells.length - offset);
  const goalsCell = cells.eq(cells.length - offset + 1);
  return {
    appearances: parseIntLoose(appsCell.text()),
    goals: parseIntLoose(goalsCell.text()),
  };
}

function tableLooksLikeMultiCompetitionStats(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
): boolean {
  const caption = table.find("caption").text();
  if (isSquadStatisticsCaption(caption)) return true;
  let appsHeaderCount = 0;
  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    appsHeaderCount = Math.max(
      appsHeaderCount,
      headers.filter((h) => h.includes("app")).length,
    );
  });
  return appsHeaderCount >= 3;
}

function parseSquadTable($: cheerio.CheerioAPI, table: cheerio.Cheerio<Element>): ParsedSquadRow[] {
  const rows: ParsedSquadRow[] = [];
  const multiCompStats = tableLooksLikeMultiCompetitionStats($, table);
  const disciplineColumns = multiCompStats && tableHasDisciplineColumns($, table);
  let headerIdxs: {
    nameIdx: number;
    posIdx: number;
    natIdx: number;
    ageIdx: number;
    appsIdx: number;
    goalsIdx: number;
    startsIdx: number;
    noIdx: number;
  } | null = null;

  table.find("tr").each((__, tr) => {
    const $tr = $(tr);
    const headers = headerTexts($, $tr);
    if (!headerIdxs && isSquadLikeTable(headers)) {
      headerIdxs = {
        nameIdx: headerIndex(headers, "player", "name"),
        posIdx: headerIndex(headers, "pos"),
        natIdx: headerIndex(headers, "nat"),
        ageIdx: headerIndex(headers, "age"),
        appsIdx: headerIndex(headers, "app", "appear"),
        goalsIdx: headerIndex(headers, "goal", "gls"),
        startsIdx: headerIndex(headers, "start", "sts"),
        noIdx: headerIndex(headers, "no.", "no ", "number", "shirt"),
      };
      return;
    }
    if (!headerIdxs) return;

    const cells = $tr.find("td, th[scope='row']");
    if (!cells.length || cells.filter("td").length === 0) return;

  let displayName = "";
  let wikipediaPlayerTitle: string | undefined;
  if (multiCompStats) {
    const fromRow = playerNameFromDataRow($, $tr);
    displayName = fromRow.displayName;
    wikipediaPlayerTitle = fromRow.wikipediaPlayerTitle;
    if (!displayName && headerIdxs.nameIdx >= 0) {
      const picked = wikiPlayerTitleFromCell($, $(cells[headerIdxs.nameIdx]));
      displayName = picked.displayName;
      wikipediaPlayerTitle = picked.wikipediaPlayerTitle;
    }
  } else if (headerIdxs.nameIdx >= 0) {
    const picked = wikiPlayerTitleFromCell($, $(cells[headerIdxs.nameIdx]));
    displayName = picked.displayName;
    wikipediaPlayerTitle = picked.wikipediaPlayerTitle;
  }
    if (
      !displayName ||
      !isPlausiblePlayerName(displayName) ||
      displayName.toLowerCase() === "own goal"
    ) {
      return;
    }
    if (wikipediaPlayerTitle && isLikelyClubArticleTitle(wikipediaPlayerTitle)) {
      wikipediaPlayerTitle = undefined;
    }

  const posRaw =
    headerIdxs.posIdx >= 0 ? $(cells[headerIdxs.posIdx]).text().trim() : "";
  const positions = [normalizePositionLabel(posRaw)];
  const nationality =
    headerIdxs.natIdx >= 0
      ? ($(cells[headerIdxs.natIdx]).find("a").attr("title") ??
        $(cells[headerIdxs.natIdx]).text().trim())
      : undefined;
  let appearances =
    headerIdxs.appsIdx >= 0 ? parseIntLoose($(cells[headerIdxs.appsIdx]).text()) : undefined;
  let goals =
    headerIdxs.goalsIdx >= 0 ? parseIntLoose($(cells[headerIdxs.goalsIdx]).text()) : undefined;
  if (multiCompStats) {
    const total = totalAppsGoalsFromStatsRow($tr, { disciplineColumns });
    appearances = total.appearances ?? appearances;
    goals = total.goals ?? goals;
  }
  const starts =
    headerIdxs.startsIdx >= 0 ? parseIntLoose($(cells[headerIdxs.startsIdx]).text()) : undefined;
  const shirtNumber =
    headerIdxs.noIdx >= 0 ? parseIntLoose($(cells[headerIdxs.noIdx]).text()) : undefined;
  const age = headerIdxs.ageIdx >= 0 ? parseIntLoose($(cells[headerIdxs.ageIdx]).text()) : undefined;

  rows.push({
    displayName,
    wikipediaPlayerTitle,
    shirtNumber,
    positions,
    nationality: nationality?.replace(/\[[\d]+\]/g, "").trim() || undefined,
    age,
    appearances,
    goals,
    starts,
    statsIncomplete: appearances === undefined && goals === undefined && starts === undefined,
  });
  });
  return rows;
}

function tableShouldBeParsedAsSquad(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
): boolean {
  let sawSquadHeader = false;
  let isTransfer = false;
  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    if (isTransferOrStaffTable(headers)) {
      isTransfer = true;
      return false;
    }
    if (isSquadLikeTable(headers)) sawSquadHeader = true;
  });
  if (isTransfer) return false;
  if (sawSquadHeader) return true;
  const caption = table.find("caption").text();
  return isSquadStatisticsCaption(caption);
}

function parseSquadStatsMap(html: string): Map<string, { appearances?: number; goals?: number; starts?: number }> {
  const stats = new Map<string, { appearances?: number; goals?: number; starts?: number }>();
  const anchorIdx = html.search(/id="(Squad_stats|Squad_statistics)"/i);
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
  let nameCol = 3;
  let startsCol = 4;
  let appsCol = 5;
  let goalsCol = 6;
  table.find("tr").each((i, tr) => {
    const headers = headerTexts($, $(tr));
    if (headers.join(" ").includes("name") && headers.join(" ").includes("app")) {
      headerRowIdx = i;
      nameCol = headerIndex(headers, "name");
      startsCol = headerIndex(headers, "sts", "start");
      appsCol = headerIndex(headers, "app");
      goalsCol = headerIndex(headers, "goal", "gls");
    }
  });
  if (headerRowIdx < 0) return stats;

  table
    .find("tr")
    .slice(headerRowIdx + 1)
    .each((__, tr) => {
      const cells = $(tr).find("td");
      if (cells.length < 4) return;
      const { displayName, wikipediaPlayerTitle } = wikiPlayerTitleFromCell($, $(cells[nameCol]));
      if (!displayName) return;
      const stat = {
        starts: startsCol >= 0 ? parseIntLoose($(cells[startsCol]).text()) : undefined,
        appearances: appsCol >= 0 ? parseIntLoose($(cells[appsCol]).text()) : undefined,
        goals: goalsCol >= 0 ? parseIntLoose($(cells[goalsCol]).text()) : undefined,
      };
      const keys = new Set<string>();
      if (wikipediaPlayerTitle) keys.add(wikipediaPlayerTitle.toLowerCase());
      keys.add(displayName.toLowerCase());
      for (const k of keys) stats.set(k, stat);
    });
  return stats;
}

function mergeStats(rows: ParsedSquadRow[], statsMap: Map<string, { appearances?: number; goals?: number; starts?: number }>): void {
  for (const r of rows) {
    const key =
      r.wikipediaPlayerTitle?.toLowerCase() ??
      r.displayName.toLowerCase();
    const stat = statsMap.get(key);
    if (!stat) continue;
    r.appearances = stat.appearances ?? r.appearances;
    r.goals = stat.goals ?? r.goals;
    r.starts = stat.starts ?? r.starts;
    r.statsIncomplete =
      r.appearances === undefined && r.goals === undefined && r.starts === undefined;
  }
}

function dedupeSquadRows(rows: ParsedSquadRow[]): ParsedSquadRow[] {
  const byKey = new Map<string, ParsedSquadRow>();
  for (const r of rows) {
    const key = (r.wikipediaPlayerTitle ?? r.displayName).toLowerCase();
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, r);
      continue;
    }
    const prevScore = (prev.appearances ?? 0) + (prev.goals ?? 0);
    const nextScore = (r.appearances ?? 0) + (r.goals ?? 0);
    if (nextScore > prevScore) byKey.set(key, r);
  }
  return [...byKey.values()].sort((a, b) =>
    a.displayName.localeCompare(b.displayName),
  );
}

export function extractSquadRowsFromSeasonHtml(html: string): ParsedSquadRow[] {
  const slices = collectSquadSectionSlices(html);
  const searchHtml = slices.length ? slices.join("\n") : html;
  const $ = cheerio.load(searchHtml);
  const rows: ParsedSquadRow[] = [];
  $("table.wikitable, table.sortable").each((_, table) => {
    const $table = $(table);
    if (!tableShouldBeParsedAsSquad($, $table)) return;
    rows.push(...parseSquadTable($, $table));
  });
  mergeStats(rows, parseSquadStatsMap(html));
  return dedupeSquadRows(rows);
}

function parseInternationalTable($: cheerio.CheerioAPI, table: cheerio.Cheerio<Element>): ParsedSquadRow[] {
  const rows: ParsedSquadRow[] = [];
  let headerIdxs: {
    nameIdx: number;
    posIdx: number;
    capsIdx: number;
    goalsIdx: number;
    noIdx: number;
  } | null = null;

  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    if (!headerIdxs && isInternationalSquadTable(headers)) {
      headerIdxs = {
        nameIdx: headerIndex(headers, "player", "name"),
        posIdx: headerIndex(headers, "pos"),
        capsIdx: headerIndex(headers, "cap"),
        goalsIdx: headerIndex(headers, "goal"),
        noIdx: headerIndex(headers, "no.", "no ", "number"),
      };
      return;
    }
    if (!headerIdxs || headerIdxs.nameIdx < 0) return;
    const cells = $(tr).find("td, th[scope='row']");
    if (!cells.length || cells.filter("td").length === 0) return;
    const fromRow = playerNameFromDataRow($, $(tr));
    let displayName = fromRow.displayName;
    let wikipediaPlayerTitle = fromRow.wikipediaPlayerTitle;
    if (!displayName && headerIdxs.nameIdx >= 0) {
      const picked = wikiPlayerTitleFromCell($, $(cells[headerIdxs.nameIdx]));
      displayName = picked.displayName;
      wikipediaPlayerTitle = picked.wikipediaPlayerTitle;
    }
    if (!displayName || /^\(\d{4}-\d{2}-\d{2}\)/.test(displayName.trim())) return;
    const posRaw = headerIdxs.posIdx >= 0 ? $(cells[headerIdxs.posIdx]).text().trim() : "";
    rows.push({
      displayName,
      wikipediaPlayerTitle,
      shirtNumber: headerIdxs.noIdx >= 0 ? parseIntLoose($(cells[headerIdxs.noIdx]).text()) : undefined,
      positions: [normalizePositionLabel(posRaw)],
      appearances: headerIdxs.capsIdx >= 0 ? parseIntLoose($(cells[headerIdxs.capsIdx]).text()) : undefined,
      goals: headerIdxs.goalsIdx >= 0 ? parseIntLoose($(cells[headerIdxs.goalsIdx]).text()) : undefined,
      statsIncomplete: false,
    });
  });
  return rows;
}

const SKIP_INTL_HEADINGS =
  /^(contents|references|external links|see also|navigation|squads|player representation|coaches|team officials|legend)$/i;

export function extractInternationalSquadsFromHtml(
  html: string,
): Array<{ nationHeading: string; rows: ParsedSquadRow[] }> {
  const $ = cheerio.load(html);
  const sections: Array<{ nationHeading: string; rows: ParsedSquadRow[] }> = [];
  let currentHeading = "";

  const visit = (el: Element) => {
    const tag = el.tagName?.toLowerCase();
    if (!tag) return;
    const $el = $(el);
    if (tag === "h2" || tag === "h3" || tag === "h4" || tag === "div") {
      const headline = $el.find(".mw-headline").first().text().trim() || $el.text().trim();
      const cleaned = headline
        .replace(/\s*\[edit[^\]]*\](\s*\[edit[^\]]*\])?\s*$/i, "")
        .trim();
      if (
        cleaned &&
        !SKIP_INTL_HEADINGS.test(cleaned) &&
        (tag !== "div" || $el.hasClass("mw-heading"))
      ) {
        if (tag !== "div" || cleaned.length < 80) currentHeading = cleaned;
      }
    }
    if (tag === "table" && $el.hasClass("wikitable") && currentHeading) {
      const parsed = parseInternationalTable($, $el);
      if (parsed.length >= 11 && !SKIP_INTL_HEADINGS.test(currentHeading)) {
        sections.push({ nationHeading: currentHeading, rows: dedupeSquadRows(parsed) });
      }
    }
    $el.children().each((__, child) => visit(child));
  };

  $(".mw-parser-output").children().each((_, el) => visit(el));
  return sections;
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