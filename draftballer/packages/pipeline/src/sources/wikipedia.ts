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
  shirtNumberColumnIndex,
  wikiPlayerTitleFromCell,
} from "./wikipedia-table-utils.js";
import {
  extractRowCellTexts,
  findTotalAppsGoalsColumnIndices,
  identityColumnCountFromTable,
  parseAppearanceStat,
  parseGoalsStat,
  sumCompetitionColumns,
  type RowCompetitionStats,
} from "./wikitable-grid.js";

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
  substituteAppearances?: number;
  goals?: number;
  starts?: number;
  competitionStats?: RowCompetitionStats[];
  statsIncomplete: boolean;
  /** True when the row came from a multi-competition squad statistics grid. */
  fromMultiCompGrid?: boolean;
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

function positionTextFromCell(_$: cheerio.CheerioAPI, cell: cheerio.Cheerio<Element>): string {
  const abbrText = cell.find("a abbr").first().text().trim();
  const raw = abbrText || cell.text().trim();
  return raw.split("/")[0]?.trim() ?? "";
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

function isOrganizationSquadRow(displayName: string, wikipediaPlayerTitle?: string): boolean {
  if (isLikelyClubArticleTitle(displayName)) return true;
  if (wikipediaPlayerTitle && isLikelyClubArticleTitle(wikipediaPlayerTitle)) return true;
  return false;
}

function nationalityFromCell(_$: cheerio.CheerioAPI, cell: cheerio.Cheerio<Element>): string | undefined {
  const flagTitle = cell.find(".flagicon a[title]").first().attr("title");
  if (flagTitle && !/^flag of /i.test(flagTitle)) return flagTitle;
  const linkTitle = cell.find('a[href*="/wiki/"]').not(".flagicon a").first().attr("title");
  return linkTitle?.trim() || cell.text().replace(/\[[\d]+\]/g, "").trim() || undefined;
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

function htmlHasMultiCompetitionStatsGrid(searchHtml: string): boolean {
  const $ = cheerio.load(searchHtml);
  let found = false;
  $("table.wikitable, table.sortable").each((_, table) => {
    if (found) return false;
    if (tableLooksLikeMultiCompetitionStats($, $(table))) found = true;
  });
  return found;
}

function parseSquadTable(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
  options?: { pageMultiGrid?: boolean },
): ParsedSquadRow[] {
  const pageMultiGrid = options?.pageMultiGrid ?? false;
  const rows: ParsedSquadRow[] = [];
  const multiCompStats = tableLooksLikeMultiCompetitionStats($, table);
  const identityCols = multiCompStats ? identityColumnCountFromTable($, table) : 0;
  const totalCols = multiCompStats ? findTotalAppsGoalsColumnIndices($, table) : null;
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
        noIdx: shirtNumberColumnIndex(headers),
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
    if (isOrganizationSquadRow(displayName, wikipediaPlayerTitle)) return;

  const posRaw =
    headerIdxs.posIdx >= 0 ? positionTextFromCell($, $(cells[headerIdxs.posIdx])) : "";
  const positions = [normalizePositionLabel(posRaw)];
  const nationality =
    headerIdxs.natIdx >= 0 ? nationalityFromCell($, $(cells[headerIdxs.natIdx])) : undefined;
  let appearances: number | undefined;
  let substituteAppearances: number | undefined;
  let goals: number | undefined;
  let competitionStats: RowCompetitionStats[] | undefined;
  if (multiCompStats) {
    const cellTexts = extractRowCellTexts($, $tr);
    competitionStats = sumCompetitionColumns($, table, cellTexts, identityCols);
    if (totalCols) {
      const appsRaw = cellTexts[totalCols.appsIdx];
      const goalsRaw = cellTexts[totalCols.goalsIdx];
      const parsedApps = parseAppearanceStat(appsRaw);
      appearances = parsedApps?.appearances ?? appearances;
      substituteAppearances = parsedApps?.substituteAppearances;
      goals = parseGoalsStat(goalsRaw) ?? goals;
    } else {
      const summed = competitionStats.reduce(
        (acc, c) => ({
          appearances: (acc.appearances ?? 0) + (c.appearances ?? 0),
          substituteAppearances:
            (acc.substituteAppearances ?? 0) + (c.substituteAppearances ?? 0),
          goals: (acc.goals ?? 0) + (c.goals ?? 0),
        }),
        { appearances: 0, substituteAppearances: 0, goals: 0 },
      );
      appearances = summed.appearances;
      substituteAppearances = summed.substituteAppearances;
      goals = summed.goals;
    }
  } else if (!pageMultiGrid) {
    if (headerIdxs.appsIdx >= 0) {
      const parsedApps = parseAppearanceStat($(cells[headerIdxs.appsIdx]).text());
      appearances = parsedApps?.appearances;
      substituteAppearances = parsedApps?.substituteAppearances;
    }
    if (headerIdxs.goalsIdx >= 0) {
      goals = parseGoalsStat($(cells[headerIdxs.goalsIdx]).text());
    }
  }
  const starts =
    !pageMultiGrid && headerIdxs.startsIdx >= 0
      ? parseIntLoose($(cells[headerIdxs.startsIdx]).text())
      : undefined;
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
    substituteAppearances,
    goals,
    starts,
    competitionStats,
    statsIncomplete: appearances === undefined && goals === undefined && starts === undefined,
    fromMultiCompGrid: multiCompStats || undefined,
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
        appearances:
          appsCol >= 0 ? parseAppearanceStat($(cells[appsCol]).text())?.appearances : undefined,
        goals: goalsCol >= 0 ? parseGoalsStat($(cells[goalsCol]).text()) : undefined,
      };
      const keys = new Set<string>();
      if (wikipediaPlayerTitle) keys.add(wikipediaPlayerTitle.toLowerCase());
      keys.add(displayName.toLowerCase());
      for (const k of keys) stats.set(k, stat);
    });
  return stats;
}

function mergeStats(
  rows: ParsedSquadRow[],
  statsMap: Map<string, { appearances?: number; goals?: number; starts?: number }>,
  pageMultiGrid = false,
): void {
  for (const r of rows) {
    const key =
      r.wikipediaPlayerTitle?.toLowerCase() ??
      r.displayName.toLowerCase();
    const stat = statsMap.get(key);
    if (!stat) continue;
  const fillOnly = pageMultiGrid || Boolean(r.competitionStats?.length);
  if (fillOnly) {
    if (r.appearances === undefined && stat.appearances !== undefined) {
      r.appearances = stat.appearances;
    }
    if (r.goals === undefined && stat.goals !== undefined) {
      r.goals = stat.goals;
    }
    if (r.starts === undefined && stat.starts !== undefined) {
      r.starts = stat.starts;
    }
  } else {
    r.appearances = stat.appearances ?? r.appearances;
    r.goals = stat.goals ?? r.goals;
    r.starts = stat.starts ?? r.starts;
  }
    r.statsIncomplete =
      r.appearances === undefined && r.goals === undefined && r.starts === undefined;
  }
}

function dedupeSquadRows(rows: ParsedSquadRow[]): ParsedSquadRow[] {
  const byKey = new Map<string, ParsedSquadRow>();
  const put = (r: ParsedSquadRow, rosterOverlay: boolean) => {
    const key = (r.wikipediaPlayerTitle ?? r.displayName).toLowerCase();
    const fromMulti = Boolean(r.fromMultiCompGrid);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, r);
      return;
    }
    const prevMulti = Boolean(prev.fromMultiCompGrid);
    if (rosterOverlay && prevMulti && !fromMulti) {
      byKey.set(key, {
        ...r,
        shirtNumber: r.shirtNumber ?? undefined,
        appearances: prev.appearances,
        goals: prev.goals,
        starts: prev.starts,
        substituteAppearances: prev.substituteAppearances,
        competitionStats: prev.competitionStats,
        statsIncomplete: prev.statsIncomplete,
        fromMultiCompGrid: true,
      });
      return;
    }
    if (fromMulti && !prevMulti) {
      byKey.set(key, r);
      return;
    }
    if (!fromMulti && prevMulti) {
      byKey.set(key, {
        ...r,
        shirtNumber: r.shirtNumber ?? undefined,
        appearances: prev.appearances,
        goals: prev.goals,
        starts: prev.starts,
        substituteAppearances: prev.substituteAppearances,
        competitionStats: prev.competitionStats,
        statsIncomplete: prev.statsIncomplete,
        fromMultiCompGrid: true,
      });
      return;
    }
    const prevScore = (prev.appearances ?? 0) + (prev.goals ?? 0);
    const nextScore = (r.appearances ?? 0) + (r.goals ?? 0);
    if (nextScore >= prevScore) byKey.set(key, r);
  };
  const multi = rows.filter((r) => r.fromMultiCompGrid);
  const roster = rows.filter((r) => !r.fromMultiCompGrid);
  for (const r of multi) put(r, false);
  for (const r of roster) put(r, true);
  return [...byKey.values()]
    .map((r) => {
      const { fromMultiCompGrid: _drop, ...rest } = r;
      return rest;
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function extractSquadRowsFromSeasonHtml(html: string): ParsedSquadRow[] {
  const slices = collectSquadSectionSlices(html);
  const searchHtml = slices.length ? slices.join("\n") : html;
  const pageMultiGrid = htmlHasMultiCompetitionStatsGrid(searchHtml);
  const $ = cheerio.load(searchHtml);
  const rows: ParsedSquadRow[] = [];
  $("table.wikitable, table.sortable").each((_, table) => {
    const $table = $(table);
    if (!tableShouldBeParsedAsSquad($, $table)) return;
    rows.push(...parseSquadTable($, $table, { pageMultiGrid }));
  });
  const deduped = dedupeSquadRows(rows);
  mergeStats(deduped, parseSquadStatsMap(html), pageMultiGrid);
  return deduped;
}

/** Player article titles linked from squad-like tables in squad sections (for coverage checks). */
export function listPlayerLinksInSquadSections(html: string): string[] {
  const slices = collectSquadSectionSlices(html);
  const searchHtml = slices.length ? slices.join("\n") : html;
  const $ = cheerio.load(searchHtml);
  const titles = new Set<string>();
  $("table.wikitable, table.sortable").each((_, table) => {
    const $table = $(table);
    if (!tableShouldBeParsedAsSquad($, $table)) return;
    const multiComp = tableLooksLikeMultiCompetitionStats($, $table);
    let nameIdx = -1;
    $table.find("tr").each((__, tr) => {
      const headers = headerTexts($, $(tr));
      if (nameIdx < 0 && isSquadLikeTable(headers)) {
        nameIdx = headerIndex(headers, "player", "name");
      }
    });
    $table.find("tr").each((__, tr) => {
      const $tr = $(tr);
      const cells = $tr.find("td, th[scope='row']");
      if (!cells.filter("td").length) return;
      let pickCell: cheerio.Cheerio<Element> | null = null;
      if (multiComp) {
        const rowTh = $tr.find('th[scope="row"]').first();
        if (rowTh.length) pickCell = rowTh;
        else if (nameIdx >= 0) pickCell = $(cells[nameIdx]);
      } else if (nameIdx >= 0) {
        pickCell = $(cells[nameIdx]);
      }
      if (!pickCell?.length) return;
      const { displayName, wikipediaPlayerTitle } = wikiPlayerTitleFromCell($, pickCell);
      if (!displayName || !isPlausiblePlayerName(displayName)) return;
      if (isOrganizationSquadRow(displayName, wikipediaPlayerTitle)) return;
      if (wikipediaPlayerTitle) titles.add(wikipediaPlayerTitle);
    });
  });
  return [...titles].sort((a, b) => a.localeCompare(b));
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
    if (!isPlausiblePlayerName(displayName)) return;
    if (!wikipediaPlayerTitle && normalizePositionLabel(posRaw) === "unknown") {
      return;
    }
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
  /^(contents|references|external links|see also|navigation|squads|player representation|coaches|team officials|legend|by club nationality|by club|captains|goalkeepers|defenders|midfielders|forwards|players|age)$/i;

const INTL_HEADING_NOISE =
  /\b(provisional|stand-?by|reserve|did not qualify|expansion|overview|qualification)\b/i;

function normalizeNationHeading(label: string): string {
  return label
    .replace(/\s*\[edit[^\]]*\]\s*$/i, "")
    .replace(/\s*\(.*\)\s*$/, "")
    .trim()
    .toLowerCase();
}

/** Nations that competed, inferred from national-team article links on the squads page. */
export function extractParticipatingNationsFromSquadsPage(html: string): Set<string> {
  const $ = cheerio.load(html);
  const nations = new Set<string>();
  const addLabel = (raw: string) => {
    const cleaned = raw
      .replace(/\s+national football team$/i, "")
      .replace(/\s+men's national football team$/i, "")
      .replace(/\s+women's national football team$/i, "")
      .trim();
    if (cleaned.length >= 2 && cleaned.length < 60) {
      nations.add(normalizeNationHeading(cleaned));
    }
  };
  $('a[href*="national_football_team"], a[href*="National_football_team"]').each((__, a) => {
    const title = $(a).attr("title") ?? $(a).text();
    if (title) addLabel(title);
  });
  $("table.wikitable").first().find("a[href*='/wiki/']").each((__, a) => {
    const title = $(a).attr("title") ?? "";
    if (/national football team/i.test(title)) addLabel(title);
  });
  return nations;
}

export function filterInternationalSquadSections(
  sections: Array<{ nationHeading: string; rows: ParsedSquadRow[] }>,
  options: { participatingNations?: Set<string>; expectedTeamCount?: number },
): Array<{ nationHeading: string; rows: ParsedSquadRow[] }> {
  const { participatingNations, expectedTeamCount } = options;

  const baseFilter = (
    useParticipating: boolean,
  ): Array<{ nationHeading: string; rows: ParsedSquadRow[] }> =>
    sections.filter((s) => {
      const h = s.nationHeading.trim();
      if (SKIP_INTL_HEADINGS.test(h) || INTL_HEADING_NOISE.test(h)) return false;
      if (useParticipating && participatingNations?.size) {
        const key = normalizeNationHeading(h);
        const matches = [...participatingNations].some(
          (p) => key === p || key.includes(p) || p.includes(key),
        );
        if (!matches) return false;
      }
      return s.rows.length >= 11;
    });

  let filtered = baseFilter(Boolean(participatingNations?.size));
  if (
    expectedTeamCount !== undefined &&
    participatingNations?.size &&
    filtered.length < expectedTeamCount
  ) {
    filtered = baseFilter(false);
  }

  if (expectedTeamCount !== undefined && filtered.length > expectedTeamCount) {
    filtered = filtered
      .slice()
      .sort((a, b) => b.rows.length - a.rows.length)
      .slice(0, expectedTeamCount)
      .sort((a, b) => a.nationHeading.localeCompare(b.nationHeading));
  }

  if (expectedTeamCount !== undefined && filtered.length !== expectedTeamCount) {
    throw new Error(
      `International squads: expected ${expectedTeamCount} nations but parsed ${filtered.length} after filtering`,
    );
  }
  return filtered;
}

export function extractInternationalSquadsFromHtml(
  html: string,
  options?: { expectedTeamCount?: number },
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
  const participating =
    options?.expectedTeamCount !== undefined
      ? extractParticipatingNationsFromSquadsPage(html)
      : new Set<string>();
  return filterInternationalSquadSections(sections, {
    participatingNations: participating.size ? participating : undefined,
    expectedTeamCount: options?.expectedTeamCount,
  });
}

export { fetchWikidataQidsForTitles } from "./wikidata.js";