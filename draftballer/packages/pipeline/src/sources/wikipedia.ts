import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { fetchJson } from "../util/http.js";
import { draftballerOffline } from "../util/offline.js";
import fs from "node:fs";
import path from "node:path";
import { cacheFile, readCache, writeCache } from "../util/cache.js";
import { cacheDir, draftballerRoot } from "../config/paths.js";
import {
  isPlausiblePlayerName,
  goalsColumnIndex,
  headerIndex,
  headerTexts,
  isInternationalSquadTable,
  isLikelyClubArticleTitle,
  isSquadLikeTable,
  isSquadStatisticsCaption,
  isInTableSquadSubsectionEnd,
  isTransferOrStaffTable,
  isAllowedSquadPosition,
  normalizePositionLabel,
  parseIntLoose,
  sanitizeNationalityLabel,
  posColumnLooksLikeSquadNumbers,
  shirtNumberColumnIndex,
  wikiPlayerTitleFromCell,
  isLikelyNationOrGeographyArticleTitle,
} from "./wikipedia-table-utils.js";
import {
  fingerprintSquadStatsLayoutFromHtml,
  isNationalityAggregateTable,
} from "./wikipedia-layout-fingerprint.js";
import {
  accentFold,
  CLUB_APPEARANCE_COVERAGE_THRESHOLD,
  evaluateClubPlayingTimeCoverage,
} from "@draftballer/data";
import {
  buildColumnDescriptors,
  extractRowCellTexts,
  findTotalAppsGoalsColumnIndices,
  identityColumnCountFromTable,
  parseAppearanceStat,
  parseGoalsStat,
  statsFromRowByDescriptors,
  setWikitableHeaderLanguage,
  sumCompetitionColumns,
  type RowCompetitionStats,
} from "./wikitable-grid.js";

export type WikipediaPageMeta = {
  title: string;
  pageid: number;
  revisionId?: number;
  pageUrl: string;
  wikiLanguage?: string;
  licence?: string;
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

export function readPinnedWikipediaParse(pinId: string): { meta: WikipediaPageMeta; html: string } | null {
  const p = path.join(draftballerRoot(), "data/pins/wikipedia-parse", `${pinId}.json`);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8")) as { meta: WikipediaPageMeta; html: string };
}

export function writePinnedWikipediaParse(
  pinId: string,
  payload: { meta: WikipediaPageMeta; html: string },
): void {
  const dir = path.join(draftballerRoot(), "data/pins/wikipedia-parse");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${pinId}.json`), `${JSON.stringify(payload)}\n`, "utf8");
}

export async function fetchWikipediaHtml(
  title: string,
  revisionId?: number,
  options?: { pinId?: string },
): Promise<{ meta: WikipediaPageMeta; html: string }> {
  if (options?.pinId) {
    const pinned = readPinnedWikipediaParse(options.pinId);
    if (pinned) return pinned;
    if (draftballerOffline()) {
      throw new Error(`DRAFTBALLER_OFFLINE: missing Wikipedia pin ${options.pinId}`);
    }
  }
  if (draftballerOffline()) {
    throw new Error(`DRAFTBALLER_OFFLINE: missing Wikipedia pin for ${title}`);
  }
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
  const MAX_HTML_BYTES = 6_000_000;
  const htmlBytes = Buffer.byteLength(parse.text["*"], "utf8");
  if (htmlBytes > MAX_HTML_BYTES) {
    throw new Error(
      `Wikipedia HTML for ${title} exceeds ${MAX_HTML_BYTES} bytes (${htmlBytes})`,
    );
  }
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

function seasonYearToken(title: string): string | null {
  const m = title.match(/(19|20)\d{2}[–-](\d{2}|(19|20)\d{2})/);
  return m ? m[0].replace(/-/g, "–") : null;
}

function wikipediaTitleVariants(title: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (t: string) => {
    const k = t.trim();
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push(k);
  };
  push(title);
  push(title.replace(/(\d{4})-(\d{2}|\d{4})/g, "$1–$2"));
  push(title.replace(/(\d{4})–(\d{2}|\d{4})/g, "$1-$2"));
  push(title.replace(/\bF\.C\./g, "FC"));
  push(title.replace(/\bFC\b/g, "F.C."));
  return out;
}

async function queryWikipediaTitleExists(
  title: string,
): Promise<{ found: boolean; resolved?: string }> {
  const url = `${API}?action=query&redirects&titles=${encodeURIComponent(title)}&format=json&origin=*`;
  const data = await fetchJson<{
    query?: {
      pages?: Record<string, { missing?: string; title?: string }>;
    };
  }>(url, `wikipedia exists ${title}`);
  const pages = data.query?.pages ?? {};
  const page = Object.values(pages).find((p) => p?.missing === undefined) ?? Object.values(pages)[0];
  if (page?.missing !== undefined) return { found: false };
  return { found: true, resolved: page?.title ?? title };
}

export async function resolveWikipediaTitle(title: string): Promise<string> {
  if (draftballerOffline()) return title;
  const clubSeasonPage = /\s+season$/i.test(title.trim());
  const acceptableResolved = (resolved: string) =>
    !clubSeasonPage || isAcceptableClubSeasonTitle(resolved, title);

  for (const candidate of wikipediaTitleVariants(title)) {
    const hit = await queryWikipediaTitleExists(candidate);
    if (hit.found && hit.resolved && acceptableResolved(hit.resolved)) {
      return hit.resolved;
    }
  }

  if (!clubSeasonPage) {
    throw new Error(`Wikipedia page not found: ${title}`);
  }

  const year = seasonYearToken(title);
  const clubHint = title
    .replace(/^[\d–-]+\s*/, "")
    .replace(/\s+season$/i, "")
    .trim();
  const searchUrl = `${API}?action=query&list=search&srsearch=${encodeURIComponent(
    year && clubHint ? `intitle:"${year}" ${clubHint} season` : title,
  )}&srlimit=5&format=json&origin=*`;
  const search = await fetchJson<WikiSearchResponse>(searchUrl, `wikipedia search ${title}`);
  const hits = search.query?.search ?? [];
  const match =
    hits.find((h) => year && h.title.replace(/-/g, "–").includes(year)) ??
    hits.find(
      (h) =>
        /season$/i.test(h.title) &&
        (!clubHint ||
          h.title.toLowerCase().includes(clubHint.split(/\s+/).slice(-2)[0]?.toLowerCase() ?? "")),
    );
  if (match) {
    const verify = await queryWikipediaTitleExists(match.title);
    if (verify.found && verify.resolved && acceptableResolved(verify.resolved)) {
      return verify.resolved;
    }
  }
  throw new Error(`Wikipedia page not found: ${title}`);
}

/** Club season pages must mention the club and season year and end with "season". */
export function isAcceptableClubSeasonTitle(resolved: string, requested: string): boolean {
  const r = resolved.trim();
  if (!/\s+season$/i.test(r)) return false;
  const year = seasonYearToken(requested);
  if (year && !r.replace(/-/g, "–").includes(year.split("–")[0] ?? "")) return false;
  const clubPart = requested
    .replace(/^[\d–-]+\s*/, "")
    .replace(/\s+season$/i, "")
    .trim();
  const tokens = clubPart
    .toLowerCase()
    .split(/[\s.]+/)
    .filter((t) => t && !["fc", "f", "c", "sc", "ac", "afc", "cf", "the"].includes(t));
  const needle = tokens.find((t) => t.length >= 5) ?? tokens[0];
  if (needle && !accentFold(r).includes(accentFold(needle))) return false;
  return true;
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
  leagueAppearances?: number;
  leagueGoals?: number;
  allCompetitionAppearances?: number;
  allCompetitionGoals?: number;
  starts?: number;
  competitionStats?: RowCompetitionStats[];
  statsIncomplete: boolean;
  statsIncompleteReason?: string;
  /** True when the row came from a multi-competition squad statistics grid. */
  fromMultiCompGrid?: boolean;
  /** Row has squad stats/position but no player article link (QID may be unknown). */
  missingWikipediaPlayerTitle?: boolean;
  clubAtTournament?: string;
  birthDate?: string;
};

const SQUAD_SECTION_ANCHOR =
  /id="(Current_squad|First[-_]team_squad|Squad_statistics|Squad_stats|First_team_squad|Squad|Players_used|Appearances|Statistics)"/gi;
const SQUAD_SECTION_HEADING =
  /^(current squad|first[- ]team squad|squad statistics|squad stats|squad information|squad|statistics|players$|players used|appearances(?:\s+and\s+goals)?|squad, appearances and goals|squad list|roster|senior squad|team squad|first team|rosa|statistiche(?:\s+dei\s+giocatori)?|plantilla|plantel|kader|effectif|statistiques(?:\s+des\s+joueurs)?)\s*$/i;
const EXCLUDED_SQUAD_SECTION =
  /^(from the youth|youth squad|reserve|reserves|reserve squad|other players|player statistics|barcelona b|\bb team\b|academy|loan|loaned out|women|femin|u19|u-19|under-19|under 19|development)\b/i;

const SQUAD_TABLE_SELECTOR =
  "table.wikitable, table.sortable, table.fb-goal, table.flagicon, table.nowrap";

function eachSquadCandidateTable(
  $: cheerio.CheerioAPI,
  visit: (table: cheerio.Cheerio<Element>) => void,
): void {
  const seen = new Set<Element>();
  const consider = (table: cheerio.Cheerio<Element>) => {
    const el = table.get(0);
    if (!el || seen.has(el)) return;
    seen.add(el);
    visit(table);
  };
  $(SQUAD_TABLE_SELECTOR).each((_, table) => consider($(table)));
  $("table").each((_, table) => {
    const $table = $(table);
    if ($table.hasClass("wikitable") || $table.hasClass("sortable")) return;
    let squadHeader = false;
    $table.find("tr").each((__, tr) => {
      if (squadHeader) return false;
      if (isSquadLikeTable(headerTexts($, $(tr)))) squadHeader = true;
    });
    if (squadHeader) consider($table);
  });
}

function sectionAnchorOffset(html: string, el: Element, $: cheerio.CheerioAPI): number {
  const anchorId =
    $(el).find(".mw-headline[id], h2[id], h3[id]").first().attr("id") ??
    $(el).attr("id");
  if (anchorId) {
    const needle = `id="${anchorId}"`;
    let from = 0;
    let idx = -1;
    while ((idx = html.indexOf(needle, from)) >= 0) {
      const window = html.slice(Math.max(0, idx - 120), idx);
      if (!window.includes('href="#') && !window.includes("toclevel")) {
        return idx;
      }
      from = idx + needle.length;
    }
  }
  return html.indexOf($.html(el));
}

function collectSquadSectionSlices(html: string): string[] {
  if (/class="redirectMsg"/i.test(html)) {
    return [];
  }
  const $ = cheerio.load(html);
  const slices: string[] = [];
  type HeadingMark = { idx: number; level: 2 | 3 };
  const headingMarks: HeadingMark[] = [];

  const pushHeading = (el: Element, level: 2 | 3) => {
    const idx = sectionAnchorOffset(html, el, $);
    if (idx >= 0) headingMarks.push({ idx, level });
  };

  $(".mw-parser-output")
    .find("div.mw-heading2, h2")
    .each((_, el) => pushHeading(el, 2));
  $(".mw-parser-output")
    .find("div.mw-heading3, h3")
    .each((_, el) => pushHeading(el, 3));
  headingMarks.sort((a, b) => a.idx - b.idx);

  const nextSectionAfter = (start: number, level: 2 | 3): number => {
    for (const mark of headingMarks) {
      if (mark.idx > start && mark.level <= level) return mark.idx;
    }
    return html.length;
  };

  $(".mw-parser-output")
    .find("div.mw-heading, h2, h3")
    .each((_, el) => {
      if (
        !$(el).is("div.mw-heading") &&
        $(el).parents("div.mw-heading").length > 0
      ) {
        return;
      }
      const headline =
        $(el).find(".mw-headline, h2, h3").first().text() || $(el).text();
      const text = headline.replace(/\s*\[edit\]\s*$/i, "").trim();
      if (!SQUAD_SECTION_HEADING.test(text)) return;
      if (EXCLUDED_SQUAD_SECTION.test(text)) return;
      const isMajor =
        $(el).is("h2") || $(el).hasClass("mw-heading2") || $(el).find("h2").length > 0;
      const level: 2 | 3 = isMajor ? 2 : 3;
      if (/^players$/i.test(text)) {
        if (level !== 2) return;
        const hasFirstTeamH3 = $(".mw-parser-output")
          .find("div.mw-heading3, h3")
          .toArray()
          .some((h3) =>
            /^first[- ]team squad$/i.test(
              $(h3).text().replace(/\s*\[edit\]\s*$/i, "").trim(),
            ),
          );
        if (hasFirstTeamH3) return;
      }
      const idx = sectionAnchorOffset(html, el, $);
      if (idx < 0) return;
      const end = nextSectionAfter(idx, level);
      slices.push(html.slice(idx, end));
    });

  if (!slices.length) {
    for (const m of html.matchAll(SQUAD_SECTION_ANCHOR)) {
      const start = m.index ?? 0;
      slices.push(html.slice(start, nextSectionAfter(start, 2)));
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
    if (
      fromRow.displayName &&
      isPlausiblePlayerName(fromRow.displayName) &&
      !isLikelyNationOrGeographyArticleTitle(fromRow.displayName) &&
      !(fromRow.wikipediaPlayerTitle && isLikelyNationOrGeographyArticleTitle(fromRow.wikipediaPlayerTitle))
    ) {
      return fromRow;
    }
  }
  const fnCell = tr.find("td.fn").first();
  if (fnCell.length) {
    const fromFn = wikiPlayerTitleFromCell($, fnCell);
    if (
      fromFn.displayName &&
      isPlausiblePlayerName(fromFn.displayName) &&
      !(fromFn.wikipediaPlayerTitle && isLikelyNationOrGeographyArticleTitle(fromFn.wikipediaPlayerTitle))
    ) {
      return fromFn;
    }
  }
  const cells = tr.find("td, th[scope='row']");
  let best: { displayName: string; wikipediaPlayerTitle?: string } = {
    displayName: "",
    wikipediaPlayerTitle: undefined,
  };
  cells.each((__, cell) => {
    const picked = wikiPlayerTitleFromCell($, $(cell));
    if (!picked.displayName || !isPlausiblePlayerName(picked.displayName)) return;
    if (isLikelyNationOrGeographyArticleTitle(picked.displayName)) return;
    if (picked.wikipediaPlayerTitle && isLikelyNationOrGeographyArticleTitle(picked.wikipediaPlayerTitle)) {
      return;
    }
    best = picked;
    return false;
  });
  return best;
}

const POSITION_ARTICLE_TITLES = new Set([
  "goalkeeper",
  "defender",
  "midfielder",
  "forward",
  "wing half",
]);

function normalizePositionArticleTitle(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/\s*\(football\)\s*$/i, "")
    .replace(/\s*\(association football\)\s*$/i, "");
}

function isPositionArticleTitle(title: string): boolean {
  const base = normalizePositionArticleTitle(title);
  return POSITION_ARTICLE_TITLES.has(base);
}

const COMPETITION_ARTICLE_TITLES = new Set([
  "serie a",
  "coppa italia",
  "coppa uefa",
  "uefa champions league",
  "premier league",
  "la liga",
  "bundesliga",
  "ligue 1",
  "fa cup",
  "copa del rey",
  "dfb-pokal",
]);

function isCompetitionSeasonArticleTitle(title: string): boolean {
  const s = title.trim().toLowerCase();
  if (!s) return false;
  if (/\bin english football\b/.test(s)) return true;
  if (/^\d{4}[-–]\d{2,4}\s/.test(s)) {
    return /\b(fa premier league|fa cup|football league cup|league cup|uefa|champions league|coppa|premier league|la liga|bundesliga|serie a|ligue 1)\b/.test(
      s,
    );
  }
  return false;
}

function isOrganizationSquadRow(displayName: string, wikipediaPlayerTitle?: string): boolean {
  const d = displayName.trim().toLowerCase();
  const t = wikipediaPlayerTitle?.trim().toLowerCase();
  if (isCompetitionSeasonArticleTitle(displayName) || (wikipediaPlayerTitle && isCompetitionSeasonArticleTitle(wikipediaPlayerTitle))) {
    return true;
  }
  if (COMPETITION_ARTICLE_TITLES.has(d) || (t && COMPETITION_ARTICLE_TITLES.has(t))) return true;
  if (isPositionArticleTitle(displayName) || (wikipediaPlayerTitle && isPositionArticleTitle(wikipediaPlayerTitle))) {
    return true;
  }
  if (/\(association football\)/i.test(displayName)) return true;
  if (wikipediaPlayerTitle && /\(association football\)/i.test(wikipediaPlayerTitle)) return true;
  if (isLikelyClubArticleTitle(displayName)) return true;
  if (wikipediaPlayerTitle && isLikelyClubArticleTitle(wikipediaPlayerTitle)) return true;
  return false;
}

function nationalityFromCell(_$: cheerio.CheerioAPI, cell: cheerio.Cheerio<Element>): string | undefined {
  const flagTitle = cell.find(".flagicon a[title]").first().attr("title");
  const flagAlt = cell.find(".flagicon img[alt]").first().attr("alt");
  const fromFlag = sanitizeNationalityLabel(flagTitle ?? flagAlt);
  if (fromFlag) return fromFlag;
  const linkTitle = cell.find('a[href*="/wiki/"]').not(".flagicon a").first().attr("title");
  return sanitizeNationalityLabel(
    linkTitle?.trim() || cell.text().replace(/\[[\d]+\]/g, "").trim(),
  );
}

function nationalityFromProsePlayerLink(
  $: cheerio.CheerioAPI,
  link: cheerio.Cheerio<Element>,
): string | undefined {
  type DomNode = { type?: string; name?: string; data?: string; nextSibling?: DomNode | null };
  let node: DomNode | null | undefined = link.get(0) as DomNode | undefined;
  while (node) {
    node = node.nextSibling ?? null;
    if (!node) break;
    if (node.type === "text") {
      if (/[;)]/.test(node.data ?? "")) break;
      continue;
    }
    if (node.type === "tag") {
      if (node.name === "a" && !$(node as Element).closest(".flagicon").length) break;
      if (node.name === "span" && $(node as Element).hasClass("flagicon")) {
        return nationalityFromCell($, $(node as Element));
      }
      if (node.name === "br" || node.name === "b") break;
    }
  }
  return undefined;
}

function parseProseAppearancesGoals(afterLink: string): { appearances?: number; goals?: number } {
  const slash = afterLink.match(/(\d+)\s*\/\s*(\d+)/);
  if (slash) {
    return { appearances: parseInt(slash[1]!, 10), goals: parseInt(slash[2]!, 10) };
  }
  const paren = afterLink.match(/\(\s*(\d+)\s*\)/);
  if (paren) return { appearances: parseInt(paren[1]!, 10) };
  return {};
}

const PROSE_SQUAD_ROLE_RE =
  /(?:^|\s)(Goalkeeper|Goalkeepers|Defender|Defenders|Midfielder|Midfielders|Forward|Forwards)\s*:/i;

function defaultPositionForProseRole(label: string): string {
  const l = label.toLowerCase();
  if (l.startsWith("goal")) return "GK";
  if (l.startsWith("def")) return "DF";
  if (l.startsWith("mid")) return "MF";
  if (l.startsWith("for")) return "FW";
  return "unknown";
}

/** Single-cell wikitable with role-labelled player lists (common on 1980s Bundesliga season pages). */
function parseProseSquadWikitable(
  _$: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
): ParsedSquadRow[] {
  const cell = table.find("td").first();
  if (!cell.length) return [];
  const rawHtml = cell.html() ?? "";
  const plainCell = rawHtml.replace(/<[^>]+>/g, " ");
  if (!PROSE_SQUAD_ROLE_RE.test(plainCell)) return [];
  const cutIdx = rawHtml.search(/<b>\s*Manager:/i);
  const squadHtml = cutIdx > 0 ? rawHtml.slice(0, cutIdx) : rawHtml;
  const didNotPlayIdx = squadHtml.search(/did not play/i);
  const playerHtml = (didNotPlayIdx > 0 ? squadHtml.slice(0, didNotPlayIdx) : squadHtml).replace(
    /<p>\s*<b>/gi,
    "<b>",
  );

  const out: ParsedSquadRow[] = [];
  const roleChunks = playerHtml.split(
    /<b>\s*(Goalkeepers?|Defenders?|Midfielders?|Forwards?)\s*:\s*<\/b>/gi,
  );
  for (let i = 1; i < roleChunks.length; i += 2) {
    const role = defaultPositionForProseRole(roleChunks[i]!);
    const chunk = roleChunks[i + 1] ?? "";
    if (/did not play/i.test(chunk)) break;
    const $chunk = cheerio.load(`<div>${chunk}</div>`);
    $chunk("a[href*='/wiki/']").each((__, a) => {
      const $a = $chunk(a);
      const href = $a.attr("href") ?? "";
      if (href.includes("Captain_(association_football)")) return;
      if ($a.closest(".flagicon").length) return;
      const picked = wikiPlayerTitleFromCell($chunk, $a);
      if (!picked.displayName || !isPlausiblePlayerName(picked.displayName)) return;
      if (isOrganizationSquadRow(picked.displayName, picked.wikipediaPlayerTitle)) return;
      const lineText = $a.parent().text();
      const after = lineText.slice(lineText.indexOf($a.text()) + $a.text().length);
      const stat = parseProseAppearancesGoals(after);
      const appearances = stat.appearances;
      const goals = stat.goals;
      const nationality = nationalityFromProsePlayerLink($chunk, $a);
      out.push({
        displayName: picked.displayName,
        wikipediaPlayerTitle: picked.wikipediaPlayerTitle,
        positions: [role],
        nationality,
        appearances,
        goals,
        statsIncomplete: appearances === undefined && goals === undefined,
      });
    });
  }
  return out;
}

function tableIsProseSquadList(_$: cheerio.CheerioAPI, table: cheerio.Cheerio<Element>): boolean {
  const cellHtml = table.find("td").first().html() ?? "";
  const plain = cellHtml.replace(/<[^>]+>/g, " ");
  return PROSE_SQUAD_ROLE_RE.test(plain);
}

function tableLooksLikeMultiCompetitionStats(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
): boolean {
  const caption = table.find("caption").text();
  if (isSquadStatisticsCaption(caption)) return true;
  let appsHeaderCount = 0;
  let sawCompetitionAppsPair = false;
  let sawStartsSubGoalSubheaders = false;
  let sawStartSubColumnPair = false;
  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    if (headers.some((h) => /^starts?$/.test(h)) && headers.some((h) => /^sub$/.test(h))) {
      sawStartSubColumnPair = true;
      if (headers.some((h) => h.includes("goal"))) sawStartsSubGoalSubheaders = true;
    }
    const appsInRow = headers.filter(
      (h) => /^apps?\.?$/.test(h) || h.includes("app") || /^p\.?$/.test(h) || h === "pld",
    ).length;
    appsHeaderCount = Math.max(appsHeaderCount, appsInRow);
    const joined = headers.join(" ");
    if (
      headers.some((h) => h.includes("player") || h === "name" || h.includes("giocatore")) &&
      headers.some((h) => /^league$/.test(h))
    ) {
      sawCompetitionAppsPair = true;
    }
    if (appsInRow >= 2) sawCompetitionAppsPair = true;
    if (/fa premier|premier league|la liga|serie a|bundesliga|champions league|cup|total/.test(joined)) {
      if (
        appsInRow >= 1 ||
        headers.some((h) => h.includes("player") || h === "name" || h.includes("giocatore"))
      ) {
        sawCompetitionAppsPair = true;
      }
    }
  });
  return (
    appsHeaderCount >= 3 ||
    sawCompetitionAppsPair ||
    sawStartsSubGoalSubheaders ||
    sawStartSubColumnPair
  );
}

function buildInitialMultiCompHeaderIdxs(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
  identityCols: number,
): {
  nameIdx: number;
  posIdx: number;
  natIdx: number;
  ageIdx: number;
  dobIdx: number;
  appsIdx: number;
  goalsIdx: number;
  legacyIconGoalsCol: boolean;
  startsIdx: number;
  noIdx: number;
} {
  let nameIdx = Math.max(0, identityCols - 1);
  let posIdx = identityCols >= 3 ? 0 : -1;
  let natIdx = identityCols >= 4 ? 1 : -1;
  let noIdx = identityCols >= 4 ? 2 : identityCols >= 2 ? 0 : -1;
  table.find("tr").each((__, tr) => {
    if ($(tr).find("td").length) return;
    const headers = headerTexts($, $(tr));
    if (!headers.length) return;
    const nameFromHeader = headerIndex(headers, "player", "name");
    const posFromHeader = headerIndex(headers, "pos");
    const natFromHeader = headerIndex(headers, "nat");
    const noFromHeader = shirtNumberColumnIndex(headers);
    if (nameFromHeader >= 0) nameIdx = nameFromHeader;
    if (posFromHeader >= 0) posIdx = posFromHeader;
    if (natFromHeader >= 0) natIdx = natFromHeader;
    if (noFromHeader >= 0) noIdx = noFromHeader;
    return false;
  });
  return {
    nameIdx,
    posIdx,
    natIdx,
    ageIdx: -1,
    dobIdx: -1,
    appsIdx: -1,
    goalsIdx: -1,
    legacyIconGoalsCol: false,
    startsIdx: -1,
    noIdx,
  };
}

function htmlHasMultiCompetitionStatsGrid(searchHtml: string): boolean {
  const $ = cheerio.load(searchHtml);
  let found = false;
  $(SQUAD_TABLE_SELECTOR).each((_, table) => {
    if (found) return false;
    if (tableLooksLikeMultiCompetitionStats($, $(table))) found = true;
  });
  return found;
}

function parseSquadTable(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
  _options?: { pageMultiGrid?: boolean },
): ParsedSquadRow[] {
  if (isNationalityAggregateTable($, table)) {
    return [];
  }
  const rows: ParsedSquadRow[] = [];
  const multiCompStats = tableLooksLikeMultiCompetitionStats($, table);
  const identityCols = multiCompStats ? identityColumnCountFromTable($, table) : 0;
  const totalCols = multiCompStats ? findTotalAppsGoalsColumnIndices($, table) : null;
  let lastRolePosition = "unknown";
  let headerIdxs: {
    nameIdx: number;
    posIdx: number;
    natIdx: number;
    ageIdx: number;
    dobIdx: number;
    appsIdx: number;
    goalsIdx: number;
    legacyIconGoalsCol: boolean;
    startsIdx: number;
    noIdx: number;
  } | null = multiCompStats
    ? buildInitialMultiCompHeaderIdxs($, table, identityCols)
    : null;

  table.find("tr").each((__, tr) => {
    const $tr = $(tr);
    const headers = headerTexts($, $tr);
    if (isInTableSquadSubsectionEnd(headers)) {
      return;
    }
    if (isSquadLikeTable(headers)) {
      const appsIdx = headerIndex(headers, "app", "appear", "total");
      const explicitGoalsIdx = headerIndex(headers, "goal", "gls");
      const goalsIdx = goalsColumnIndex(headers, appsIdx);
      const fromHeader = {
        nameIdx: headerIndex(headers, "player", "name"),
        posIdx: headerIndex(headers, "pos"),
        natIdx: headerIndex(headers, "nat"),
        ageIdx: headerIndex(headers, "age"),
        dobIdx: headerIndex(headers, "date of birth", "d.o.b", "born"),
        appsIdx: multiCompStats ? -1 : appsIdx,
        goalsIdx: multiCompStats ? -1 : goalsIdx,
        legacyIconGoalsCol:
          !multiCompStats && explicitGoalsIdx < 0 && goalsIdx === appsIdx + 1,
        startsIdx: headerIndex(headers, "start", "sts"),
        noIdx: shirtNumberColumnIndex(headers),
      };
      if (
        fromHeader.posIdx >= 0 &&
        posColumnLooksLikeSquadNumbers($, table, fromHeader.posIdx)
      ) {
        if (fromHeader.noIdx < 0) fromHeader.noIdx = fromHeader.posIdx;
        fromHeader.posIdx = -1;
      }
      headerIdxs = headerIdxs ? { ...headerIdxs, ...fromHeader } : fromHeader;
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
      /^own\s+goals?$/i.test(displayName.trim())
    ) {
      return;
    }
    if (isOrganizationSquadRow(displayName, wikipediaPlayerTitle)) return;
    if (
      isLikelyNationOrGeographyArticleTitle(displayName) ||
      (wikipediaPlayerTitle && isLikelyNationOrGeographyArticleTitle(wikipediaPlayerTitle))
    ) {
      return;
    }

  let posRaw =
    headerIdxs.posIdx >= 0 ? positionTextFromCell($, $(cells[headerIdxs.posIdx])) : "";
  if (posRaw.trim() === "=" && lastRolePosition !== "unknown") posRaw = lastRolePosition;
  const positions = [normalizePositionLabel(posRaw)];
  if (positions.some((p) => /: unknown$/i.test(p) && !/^(GK|DF|MF|FW)\b/i.test(p))) return;
  if (positions[0] !== "unknown") lastRolePosition = positions[0];
  const nationality =
    headerIdxs.natIdx >= 0 ? nationalityFromCell($, $(cells[headerIdxs.natIdx])) : undefined;
  let appearances: number | undefined;
  let substituteAppearances: number | undefined;
  let goals: number | undefined;
  let competitionStats: RowCompetitionStats[] | undefined;
    if (multiCompStats) {
    const cellTexts = extractRowCellTexts($, $tr, table);
    const descriptors = buildColumnDescriptors($, table);
    if (descriptors) {
      const parsed = statsFromRowByDescriptors(cellTexts, descriptors, identityCols);
      competitionStats = parsed.byCompetition;
      if (parsed.total) {
        if ((parsed.total.appearances ?? 0) > 0) {
          appearances = parsed.total.appearances;
          substituteAppearances = parsed.total.substituteAppearances;
          goals = parsed.total.goals ?? goals;
        }
      }
      const totalRow = competitionStats?.find((c) => /^total$/i.test(c.competition));
      if (
        (appearances === undefined || appearances === 0) &&
        totalRow?.appearances !== undefined &&
        totalRow.appearances > 0
      ) {
        appearances = totalRow.appearances;
        substituteAppearances = totalRow.substituteAppearances;
        goals = totalRow.goals ?? goals;
      }
    } else {
      competitionStats = sumCompetitionColumns($, table, cellTexts, identityCols);
    }
    if (totalCols) {
      const appsRaw = cellTexts[totalCols.appsIdx];
      const goalsRaw = cellTexts[totalCols.goalsIdx];
      const parsedApps = parseAppearanceStat(appsRaw);
      if (appearances === undefined) {
        appearances = parsedApps?.appearances;
        substituteAppearances = parsedApps?.substituteAppearances;
      }
      if (goals === undefined) {
        goals = parseGoalsStat(goalsRaw) ?? goals;
      }
    } else if (appearances === undefined && competitionStats?.length) {
      const totalOnly = competitionStats.find((c) => c.competition === "Total");
      if (totalOnly) {
        appearances = totalOnly.appearances;
        substituteAppearances = totalOnly.substituteAppearances;
        goals = totalOnly.goals;
      }
    }
  } else {
    if (headerIdxs.appsIdx >= 0) {
      const parsedApps = parseAppearanceStat($(cells[headerIdxs.appsIdx]).text());
      appearances = parsedApps?.appearances;
      substituteAppearances = parsedApps?.substituteAppearances;
    }
    if (headerIdxs.goalsIdx >= 0) {
      const goalsRaw = $(cells[headerIdxs.goalsIdx]).text();
      goals = parseGoalsStat(goalsRaw);
      if (
        goals === undefined &&
        headerIdxs.legacyIconGoalsCol &&
        appearances !== undefined &&
        !goalsRaw.trim()
      ) {
        goals = 0;
      }
    }
  }
  const starts =
    headerIdxs.startsIdx >= 0
      ? parseIntLoose($(cells[headerIdxs.startsIdx]).text())
      : undefined;
  const shirtNumber =
    headerIdxs.noIdx >= 0 ? parseIntLoose($(cells[headerIdxs.noIdx]).text()) : undefined;
  const age = headerIdxs.ageIdx >= 0 ? parseIntLoose($(cells[headerIdxs.ageIdx]).text()) : undefined;
  const birthDate =
    headerIdxs.dobIdx >= 0
      ? $(cells[headerIdxs.dobIdx]).text().replace(/\s+/g, " ").trim() || undefined
      : undefined;

  const domesticLeagueStat = competitionStats?.find(
    (c) =>
      /la liga|premier league|serie a|bundesliga|football league|first division|division 1/i.test(
        c.competition,
      ) && !/champions|europa|uefa|cup|community|super/i.test(c.competition),
  );
  const totalStat = competitionStats?.find(
    (c) => /^total$/i.test(c.competition) && !/^career$/i.test(c.competition),
  );
  const leagueAppearances = domesticLeagueStat?.appearances;
  const leagueGoals = domesticLeagueStat?.goals;
  const allCompetitionAppearances = totalStat?.appearances ?? appearances;
  const allCompetitionGoals = totalStat?.goals ?? goals;
  appearances = allCompetitionAppearances;
  goals = allCompetitionGoals;

  const hasPlayingTime =
    appearances !== undefined ||
    goals !== undefined ||
    leagueAppearances !== undefined ||
    starts !== undefined;
  const hasValidPosition = positions.some((p) => isAllowedSquadPosition(p));
  if (multiCompStats && !wikipediaPlayerTitle && !(hasValidPosition && hasPlayingTime)) return;

  rows.push({
    displayName,
    wikipediaPlayerTitle,
    missingWikipediaPlayerTitle: multiCompStats && !wikipediaPlayerTitle ? true : undefined,
    shirtNumber,
    positions,
    nationality: nationality?.replace(/\[[\d]+\]/g, "").trim() || undefined,
    age,
    birthDate,
    appearances,
    substituteAppearances,
    goals,
    leagueAppearances,
    leagueGoals,
    allCompetitionAppearances,
    allCompetitionGoals,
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
  if (tableIsProseSquadList($, table)) return true;
  let sawSquadHeader = false;
  let isTransfer = false;
  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    if (isSquadLikeTable(headers) || tableLooksLikeMultiCompetitionStats($, table)) {
      sawSquadHeader = true;
    }
    if (isTransferOrStaffTable(headers)) {
      if (!sawSquadHeader) {
        isTransfer = true;
        return false;
      }
    }
  });
  if (isTransfer) return false;
  if (sawSquadHeader) return true;
  const caption = table.find("caption").text();
  return isSquadStatisticsCaption(caption);
}

function tableLooksLikeGoalOrAppsRanking(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
): "goals" | null {
  if (tableIsSquadListOrStats($, table)) return null;
  let headers: string[] = [];
  table.find("tr").each((__, tr) => {
    const row = headerTexts($, $(tr));
    const joined = row.join(" ");
    if (!/\b(rank|#)\b/i.test(joined) || !/\bplayer\b/i.test(joined)) return;
    if (!/la liga|premier league|serie a|bundes|copa|total|uefa|champions/i.test(joined)) return;
    if (row.some((h) => h.includes("app") || h.includes("appear"))) return;
    if (row.some((h) => /^no\.?$/.test(h) || h === "pos" || h === "position")) return;
    headers = row;
    return false;
  });
  if (!headers.length) return null;
  return "goals";
}

function tableIsSquadListOrStats($: cheerio.CheerioAPI, table: cheerio.Cheerio<Element>): boolean {
  let sawSquadShape = false;
  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    if (
      headers.some((h) => /^no\.?$/.test(h)) &&
      headers.some((h) => h === "pos" || h.includes("position")) &&
      headers.some((h) => h.includes("player") || h === "name")
    ) {
      sawSquadShape = true;
      return false;
    }
  });
  return sawSquadShape || tableShouldBeParsedAsSquad($, table);
}

function absorbGoalRankingTable(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
  stats: Map<string, { appearances?: number; goals?: number; starts?: number }>,
): void {
  let nameIdx = -1;
  let totalIdx = -1;
  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    if (!/\b(rank|#)\b/i.test(headers.join(" "))) return;
    nameIdx = headerIndex(headers, "player", "name");
    totalIdx = headers.findIndex((h) => /^total$/i.test(h));
    if (nameIdx >= 0 && totalIdx >= 0) return false;
  });
  if (nameIdx < 0 || totalIdx < 0) return;

  table.find("tr").each((__, tr) => {
    const $tr = $(tr);
    const cells = $tr.find("td, th[scope='row']");
    if (!cells.filter("td").length && !$tr.find('th[scope="row"]').length) return;
    const cellTexts = extractRowCellTexts($, $tr, table);
    const nameCell =
      $tr.find('th[scope="row"]').length && nameIdx === 0
        ? $tr.find("td").eq(Math.max(0, nameIdx - 1))
        : $tr.find("td, th[scope='row']").eq(nameIdx);
    const fromRow = playerNameFromDataRow($, $tr);
    const picked = fromRow.displayName
      ? fromRow
      : wikiPlayerTitleFromCell($, nameCell.length ? nameCell : $(cells[0]!));
    const { displayName, wikipediaPlayerTitle } = picked;
    if (!displayName || !isPlausiblePlayerName(displayName)) return;
    const raw = cellTexts[totalIdx] ?? "";
    const goals = parseGoalsStat(raw);
    if (goals === undefined) return;
    const keys = new Set<string>();
    if (wikipediaPlayerTitle) keys.add(accentFold(wikipediaPlayerTitle));
    keys.add(accentFold(displayName));
    for (const k of keys) {
      const prev = stats.get(k) ?? {};
      stats.set(k, {
        appearances: prev.appearances,
        goals: preferMergedStatSimple(prev.goals, goals),
        starts: prev.starts,
      });
    }
  });
}

function preferMergedStatSimple(
  current: number | undefined,
  incoming: number | undefined,
): number | undefined {
  if (incoming === undefined) return current;
  if (current === undefined) return incoming;
  return Math.max(current, incoming);
}

function seasonStartYearFromHtml(html: string): number | undefined {
  const m =
    html.match(/\b(20\d{2})[–-]\d{2}\b/) ?? html.match(/\b(19\d{2})[–-]\d{2}\b/);
  return m ? parseInt(m[1]!, 10) : undefined;
}

function tableIsSquadInformationStats(headers: string[]): boolean {
  const joined = headers.join(" ");
  return (
    joined.includes("transfer fee") &&
    (joined.includes("since") || joined.includes("when the player")) &&
    joined.includes("app")
  );
}

function squadSliceHasMultiCompetitionStatsGrid(html: string): boolean {
  const slices = collectSquadSectionSlices(html);
  const searchHtml = slices.length ? slices.join("\n") : html;
  return htmlHasMultiCompetitionStatsGrid(searchHtml);
}

function absorbInfoboxLeagueGoalscorerSignals(
  $: cheerio.CheerioAPI,
  stats: Map<string, { appearances?: number; goals?: number; starts?: number }>,
  html: string,
): void {
  const hasSquadInformationTable =
    /transfer fee/i.test(html) &&
    (/title="Appearances"/i.test(html) || /app\(gs\/sub\)/i.test(html));
  const multiCompInSquadSlice = squadSliceHasMultiCompetitionStatsGrid(html);
  if (multiCompInSquadSlice && !hasSquadInformationTable) return;
  $(".infobox tr").each((_, tr) => {
    const label = $(tr).find("th").text().replace(/\s+/g, " ").trim().toLowerCase();
    if (!label.includes("goalscor")) return;
    const td = $(tr).find("td");
    const leagueBlock = td
      .find("span")
      .filter((__, span) => /league:/i.test($(span).text()))
      .first();
    const scope = leagueBlock.length ? leagueBlock : td;
    scope.find("a[href*='/wiki/']").each((__, a) => {
      const title = $(a).attr("title") ?? $(a).text();
      const display = $(a).text().trim();
      const after = $(a).next().text();
      const scopeText = scope.text().replace(/\s+/g, " ");
      const m =
        after.match(/\((\d+)\)/) ??
        (display
          ? scopeText.match(new RegExp(`${display.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\((\\d+)\\)`))
          : null);
      if (!m || !title) return;
      const leagueGoals = parseInt(m[1]!, 10);
      if (!Number.isFinite(leagueGoals) || leagueGoals <= 0) return;
      const appearances =
        multiCompInSquadSlice && !hasSquadInformationTable
          ? undefined
          : Math.max(leagueGoals, 1);
      const goals =
        multiCompInSquadSlice && !hasSquadInformationTable ? undefined : leagueGoals;
      const keys = new Set<string>([accentFold(title)]);
      if (display) keys.add(accentFold(display));
      for (const k of keys) {
        const prev = stats.get(k) ?? {};
        stats.set(k, {
          appearances: preferMergedStat(prev.appearances, appearances),
          goals: preferMergedStat(prev.goals, goals),
          starts: prev.starts,
        });
      }
    });
  });
}

function absorbStatsTable(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
  stats: Map<string, { appearances?: number; goals?: number; starts?: number }>,
  context?: { seasonStartYear?: number; allowSquadInformationGoalFloor?: boolean },
): void {
  if (tableLooksLikeMultiCompetitionStats($, table)) {
    const identityCols = identityColumnCountFromTable($, table);
    const descriptors = buildColumnDescriptors($, table);
    if (descriptors) {
      table.find("tr").each((__, tr) => {
        const $tr = $(tr);
        if (!$tr.find("td").length) return;
        const cellTexts = extractRowCellTexts($, $tr, table);
        const fromRow = playerNameFromDataRow($, $tr);
        if (!fromRow.displayName || !isPlausiblePlayerName(fromRow.displayName)) return;
        const parsed = statsFromRowByDescriptors(cellTexts, descriptors, identityCols);
        const apps =
          parsed.total?.appearances ??
          parsed.byCompetition.find((c) => /^total$/i.test(c.competition))?.appearances ??
          parsed.byCompetition.find((c) => /serie a/i.test(c.competition))?.appearances;
        const goals =
          parsed.total?.goals ??
          parsed.byCompetition.find((c) => /^total$/i.test(c.competition))?.goals ??
          parsed.byCompetition.find((c) => /serie a/i.test(c.competition))?.goals;
        if (apps === undefined && goals === undefined) return;
        const keys = new Set<string>();
        if (fromRow.wikipediaPlayerTitle) keys.add(accentFold(fromRow.wikipediaPlayerTitle));
        keys.add(accentFold(fromRow.displayName));
        for (const k of keys) {
          const prev = stats.get(k) ?? {};
          stats.set(k, {
            appearances: preferMergedStat(prev.appearances, apps),
            goals: preferMergedStat(prev.goals, goals),
            starts: prev.starts,
          });
        }
      });
      return;
    }
  }
  let headerRowIdx = -1;
  let nameCol = -1;
  let startsCol = -1;
  let appsCol = -1;
  let goalsCol = -1;
  let sinceCol = -1;
  let headerShape: string[] = [];
  const trs = table.find("tr").toArray();
  for (let i = 0; i < trs.length; i++) {
    const headers = headerTexts($, $(trs[i]!));
  if (
      headers.some((h) => h.includes("player") || h === "name" || h === "nat") &&
      (headers.some((h) => h.includes("app") || h === "total") ||
        (i + 1 < trs.length &&
          headerTexts($, $(trs[i + 1]!)).filter((h) => h.includes("app")).length >= 1))
    ) {
      headerRowIdx = i;
      headerShape = headers;
      nameCol = headerIndex(headers, "player", "name");
      startsCol = headerIndex(headers, "sts", "start");
      sinceCol = headerIndex(headers, "since");
      const nextHeaders = i + 1 < trs.length ? headerTexts($, $(trs[i + 1]!)) : [];
      appsCol = headerIndex(headers, "total", "app", "appear");
      if (appsCol < 0 && nextHeaders.length) {
        appsCol = nextHeaders.findIndex((h) => h.includes("app"));
        goalsCol = appsCol >= 0 ? appsCol + 1 : -1;
        headerRowIdx = i + 1;
      } else {
        goalsCol = goalsColumnIndex(headers, appsCol);
      }
      if (nameCol < 0) nameCol = 3;
      break;
    }
  }
  if (headerRowIdx < 0 || appsCol < 0) return;
  const squadInformation = tableIsSquadInformationStats(headerShape);
  const seasonStartYear = context?.seasonStartYear;

  table
    .find("tr")
    .slice(headerRowIdx + 1)
    .each((__, tr) => {
      const $tr = $(tr);
      const cells = $tr.find("td, th[scope='row']");
      if (!cells.filter("td").length && !$tr.find('th[scope="row"]').length) return;
      const rowTh = $tr.find('th[scope="row"]').first();
      const nameCell =
        rowTh.length > 0 ? rowTh : nameCol >= 0 ? $(cells[nameCol]) : undefined;
      if (!nameCell?.length) return;
      const { displayName, wikipediaPlayerTitle } = wikiPlayerTitleFromCell($, nameCell);
      if (!displayName) return;
      let appearances =
        appsCol >= 0 ? parseAppearanceStat($(cells[appsCol]).text())?.appearances : undefined;
      let goals = goalsCol >= 0 ? parseGoalsStat($(cells[goalsCol]).text()) : undefined;
      if (squadInformation && seasonStartYear != null && sinceCol >= 0) {
        const sinceYear = parseIntLoose($(cells[sinceCol]).text());
        if (
          sinceYear != null &&
          sinceYear < seasonStartYear &&
          (appearances ?? 0) > MERGE_STAT_SANITY_MAX
        ) {
          appearances = undefined;
          if ((goals ?? 0) > 25) goals = undefined;
        }
        if (
          context?.allowSquadInformationGoalFloor &&
          appearances === undefined &&
          goals != null &&
          goals > 0 &&
          goals <= 38 &&
          sinceYear != null &&
          sinceYear < seasonStartYear
        ) {
          appearances = goals;
        }
      }
      const stat = {
        starts: startsCol >= 0 ? parseIntLoose($(cells[startsCol]).text()) : undefined,
        appearances,
        goals,
      };
      const keys = new Set<string>();
      if (wikipediaPlayerTitle) keys.add(accentFold(wikipediaPlayerTitle));
      keys.add(accentFold(displayName));
      for (const k of keys) {
        const prev = stats.get(k) ?? {};
        stats.set(k, {
          appearances: pickMergedStat(prev.appearances, sanitizeMergedStat(stat.appearances)),
          goals: pickMergedStat(prev.goals, sanitizeMergedStat(stat.goals)),
          starts: pickMergedStat(prev.starts, sanitizeMergedStat(stat.starts)),
        });
      }
    });
}

export function parseSquadStatsMap(html: string): Map<string, { appearances?: number; goals?: number; starts?: number }> {
  const stats = new Map<string, { appearances?: number; goals?: number; starts?: number }>();
  const seasonStartYear = seasonStartYearFromHtml(html);
  const $page = cheerio.load(html);
  absorbInfoboxLeagueGoalscorerSignals($page, stats, html);
  const hasSquadInformationTable =
    /transfer fee/i.test(html) &&
    (/title="Appearances"/i.test(html) || /app\(gs\/sub\)/i.test(html));
  const statsContext = {
    seasonStartYear,
    allowSquadInformationGoalFloor:
      hasSquadInformationTable &&
      fingerprintSquadStatsLayoutFromHtml(html).layoutId === "roster-only",
  };
  $page("table.wikitable").each((_, table) => {
    const $table = $page(table);
    if (tableLooksLikeGoalOrAppsRanking($page, $table)) {
      absorbGoalRankingTable($page, $table, stats);
      return;
    }
    if (tableLooksLikeMultiCompetitionStats($page, $table)) {
      absorbStatsTable($page, $table, stats, statsContext);
      return;
    }
    let ok = false;
    const trs = $table.find("tr").toArray();
    for (let i = 0; i < trs.length; i++) {
      const headers = headerTexts($page, $page(trs[i]!));
      const next = i + 1 < trs.length ? headerTexts($page, $page(trs[i + 1]!)) : [];
      const hasPlayerCol = (hs: string[]) =>
        hs.some((h) => h.includes("player") || h === "name" || h.includes("giocatore"));
      if (
        hasPlayerCol(headers) &&
        (headers.some((h) => h.includes("app")) ||
          next.filter((h) => h.includes("app")).length >= 1)
      ) {
        ok = true;
        break;
      }
    }
    if (ok) absorbStatsTable($page, $table, stats, statsContext);
  });
  if (stats.size < 12) {
    const anchorIdx = html.search(
      /id="(Squad_stats|Squad_statistics|Appearances_and_goals|Appearances|Statistics|Statistiche[^"]*)"/i,
    );
    if (anchorIdx >= 0) {
      const slice = html.slice(anchorIdx, anchorIdx + 150_000);
      const $ = cheerio.load(slice);
      $("table.wikitable").each((_, table) => {
        const $table = $(table);
        if (tableLooksLikeMultiCompetitionStats($, $table)) {
          absorbStatsTable($, $table, stats, statsContext);
          return;
        }
        absorbStatsTable($, $table, stats, statsContext);
      });
    }
  }

  for (const heading of $page("h2, h3").toArray()) {
    const title = $page(heading).text().replace(/\s*\[.*?\]\s*/g, "").trim();
    if (!/^top scorers?$/i.test(title)) continue;
    let el = $page(heading).next();
    for (let depth = 0; depth < 12 && el.length; depth++) {
      if (el.is("table.wikitable")) {
        if (tableLooksLikeGoalOrAppsRanking($page, el)) {
          absorbGoalRankingTable($page, el, stats);
        }
        break;
      }
      if (el.is("h2, h3")) break;
      el = el.next();
    }
  }

  return stats;
}

const MERGE_STAT_SANITY_MAX = 80;

function sanitizeMergedStat(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (value > MERGE_STAT_SANITY_MAX) return undefined;
  return value;
}

function preferMergedStat(
  current: number | undefined,
  incoming: number | undefined,
): number | undefined {
  if (incoming === undefined) return sanitizeMergedStat(current);
  if (current === undefined) return sanitizeMergedStat(incoming);
  if (incoming === 0 && current > 0) return current;
  if (current === 0 && incoming > 0) return incoming;
  const hi = Math.max(current, incoming);
  const lo = Math.min(current, incoming);
  if (hi > MERGE_STAT_SANITY_MAX && lo <= MERGE_STAT_SANITY_MAX) return lo;
  if (hi > 2 * lo && lo > 0 && hi > 50) return lo;
  return sanitizeMergedStat(hi);
}

function pickMergedStat(a?: number, b?: number): number | undefined {
  const aOk = sanitizeMergedStat(a) !== undefined;
  const bOk = sanitizeMergedStat(b) !== undefined;
  if (aOk && bOk) return preferMergedStat(a, b);
  if (aOk) return a;
  if (bOk) return b;
  return undefined;
}

function mergeStats(
  rows: ParsedSquadRow[],
  statsMap: Map<string, { appearances?: number; goals?: number; starts?: number }>,
  pageMultiGrid = false,
): void {
  for (const r of rows) {
    const key = accentFold(r.wikipediaPlayerTitle ?? r.displayName);
    const stat = statsMap.get(key);
    if (!stat) continue;
  const fillOnly = pageMultiGrid && (Boolean(r.fromMultiCompGrid) || Boolean(r.competitionStats?.length));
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
    r.appearances = preferMergedStat(r.appearances, stat.appearances);
    r.goals = preferMergedStat(r.goals, stat.goals);
    r.starts = preferMergedStat(r.starts, stat.starts);
  }
    r.statsIncomplete =
      r.appearances === undefined && r.goals === undefined && r.starts === undefined;
  }
}

function mergeSquadRowPair(prev: ParsedSquadRow, next: ParsedSquadRow): ParsedSquadRow {
  const preferStats =
    next.fromMultiCompGrid &&
    (sanitizeMergedStat(next.allCompetitionAppearances ?? next.appearances) !== undefined ||
      sanitizeMergedStat(next.goals) !== undefined)
      ? next
      : prev.fromMultiCompGrid &&
          (sanitizeMergedStat(prev.allCompetitionAppearances ?? prev.appearances) !== undefined ||
            sanitizeMergedStat(prev.goals) !== undefined)
        ? prev
        : undefined;
  const pick = (field: keyof ParsedSquadRow) => {
    const a = prev[field] as number | undefined;
    const b = next[field] as number | undefined;
    if (preferStats === next) return sanitizeMergedStat(b) ?? pickMergedStat(a, b);
    if (preferStats === prev) return sanitizeMergedStat(a) ?? pickMergedStat(a, b);
    return pickMergedStat(a, b);
  };
  const positions = next.positions.some((p) => p !== "unknown") ? next.positions : prev.positions;
  const merged: ParsedSquadRow = {
    ...prev,
    displayName:
      prev.displayName.length >= next.displayName.length ? prev.displayName : next.displayName,
    wikipediaPlayerTitle: prev.wikipediaPlayerTitle ?? next.wikipediaPlayerTitle,
    positions,
    nationality: next.nationality ?? prev.nationality,
    shirtNumber: next.shirtNumber ?? prev.shirtNumber,
    appearances: pick("appearances"),
    substituteAppearances: next.substituteAppearances ?? prev.substituteAppearances,
    goals: pick("goals"),
    leagueAppearances: pick("leagueAppearances"),
    leagueGoals: pick("leagueGoals"),
    allCompetitionAppearances: pick("allCompetitionAppearances"),
    allCompetitionGoals: pick("allCompetitionGoals"),
    starts: pick("starts"),
    competitionStats:
      preferStats?.competitionStats ?? prev.competitionStats ?? next.competitionStats,
    statsIncomplete:
      pick("appearances") === undefined &&
      pick("goals") === undefined &&
      pick("starts") === undefined,
    fromMultiCompGrid: Boolean(prev.fromMultiCompGrid || next.fromMultiCompGrid),
  };
  return merged;
}

function dedupeSquadRows(rows: ParsedSquadRow[]): ParsedSquadRow[] {
  const byTitle = new Map<string, ParsedSquadRow>();
  const nameCounts = new Map<string, number>();
  for (const r of rows) {
    const nk = accentFold(r.displayName);
    nameCounts.set(nk, (nameCounts.get(nk) ?? 0) + 1);
  }
  const withoutTitle: ParsedSquadRow[] = [];
  for (const r of rows) {
    if (r.wikipediaPlayerTitle) {
      const k = accentFold(r.wikipediaPlayerTitle);
      const prev = byTitle.get(k);
      byTitle.set(k, prev ? mergeSquadRowPair(prev, r) : r);
    } else {
      withoutTitle.push(r);
    }
  }
  const byUniqueName = new Map<string, ParsedSquadRow>();
  for (const r of withoutTitle) {
    const nk = accentFold(r.displayName);
    if ((nameCounts.get(nk) ?? 0) > 1) continue;
    const prev = byUniqueName.get(nk);
    byUniqueName.set(nk, prev ? mergeSquadRowPair(prev, r) : r);
  }
  return [...byTitle.values(), ...byUniqueName.values()]
    .map((r) => {
      const { fromMultiCompGrid: _drop, ...rest } = r;
      return rest;
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

const ROLE_HEADING_RE =
  /^(goalkeepers?|defenders?|midfielders?|forwards?|players)$/i;

function defaultPositionForRoleHeading(label: string): string {
  const l = label.toLowerCase();
  if (l.startsWith("goal")) return "GK";
  if (l.startsWith("def")) return "DF";
  if (l.startsWith("mid")) return "MF";
  if (l.startsWith("for")) return "FW";
  return "unknown";
}

/** Squad listed as h3/h4 role headings with bullet lists (no wikitable). */
function parseRoleHeadingListSquads(html: string): ParsedSquadRow[] {
  const $ = cheerio.load(html);
  const out: ParsedSquadRow[] = [];
  const $root = $(".mw-parser-output").length
    ? $(".mw-parser-output")
    : $("body").length
      ? $("body")
      : $("html");
  $root
    .find("div.mw-heading h3, div.mw-heading h4, h3, h4")
    .each((_, h) => {
      const label = ($(h).text() || $(h).attr("id") || "")
        .replace(/\s*\[edit\]\s*$/i, "")
        .trim();
      if (!ROLE_HEADING_RE.test(label)) return;
      const role = defaultPositionForRoleHeading(label);
      const headingWrap = $(h).closest("div.mw-heading");
      const scope =
        headingWrap.length > 0
          ? headingWrap.nextUntil("div.mw-heading")
          : $(h).nextUntil("h3, h4, div.mw-heading");
      scope.find("ul li").each((__, li) => {
        const $li = $(li);
        const link = $li.find("a[href*='/wiki/']").filter((_, a) => !$(a).closest(".flagicon").length).first();
        if (!link.length) return;
        const picked = wikiPlayerTitleFromCell($, link);
        if (!picked.displayName || !isPlausiblePlayerName(picked.displayName)) return;
        if (isOrganizationSquadRow(picked.displayName, picked.wikipediaPlayerTitle)) return;
        const nationality = nationalityFromProsePlayerLink($, link);
        out.push({
          displayName: picked.displayName,
          wikipediaPlayerTitle: picked.wikipediaPlayerTitle,
          positions: [role],
          nationality,
          statsIncomplete: true,
        });
      });
    });
  return out;
}

function augmentStatsMapFromSquadRows(
  stats: Map<string, { appearances?: number; goals?: number; starts?: number }>,
  rows: ParsedSquadRow[],
): void {
  for (const r of rows) {
    const apps =
      r.allCompetitionAppearances ?? r.appearances ?? r.leagueAppearances ?? undefined;
  const goals = r.allCompetitionGoals ?? r.goals ?? r.leagueGoals ?? undefined;
    if (apps === undefined && goals === undefined && r.starts === undefined) continue;
    const keys = new Set<string>();
    if (r.wikipediaPlayerTitle) keys.add(accentFold(r.wikipediaPlayerTitle));
    keys.add(accentFold(r.displayName));
    for (const k of keys) {
      const prev = stats.get(k) ?? {};
      stats.set(k, {
        appearances: preferMergedStat(prev.appearances, apps),
        goals: preferMergedStat(prev.goals, goals),
        starts: preferMergedStat(prev.starts, r.starts),
      });
    }
  }
}

function applyAppearanceNullSemantics(
  rows: ParsedSquadRow[],
  statsMap: Map<string, { appearances?: number; goals?: number; starts?: number }>,
  pageMultiGrid = false,
): void {
  const rosterLinked = rows.filter((r) => r.wikipediaPlayerTitle);
  const statsKeys = new Set(statsMap.keys());
  const rosterInStats = rosterLinked.filter((r) =>
    statsKeys.has(accentFold(r.wikipediaPlayerTitle!)),
  ).length;
  const statsWithApps = [...statsMap.values()].filter((s) => s.appearances !== undefined).length;
  /** Squad list + separate multi-comp stats table: anyone not in the stats grid had 0 apps. */
  const exhaustiveListedStatsTable =
    pageMultiGrid &&
    statsWithApps >= 15 &&
    rosterLinked.length > statsWithApps &&
    rosterInStats >= statsWithApps * 0.85;
  for (const r of rows) {
    const key = accentFold(r.wikipediaPlayerTitle ?? r.displayName);
    const inStats = statsKeys.has(key);
    if (r.appearances !== undefined || r.goals !== undefined || r.starts !== undefined) continue;
    if (exhaustiveListedStatsTable && r.wikipediaPlayerTitle && !inStats) {
      (r as ParsedSquadRow & { appearances?: number | null }).appearances = 0;
      r.goals = 0;
      r.statsIncomplete = false;
    }
  }
}

export function extractSquadRowsFromSeasonHtml(
  html: string,
  options?: { wikiLanguage?: string },
): ParsedSquadRow[] {
  setWikitableHeaderLanguage(options?.wikiLanguage ?? "en");
  const slices = collectSquadSectionSlices(html);
  const searchHtml = slices.length ? slices.join("\n") : html;
  const pageMultiGridInSlice = htmlHasMultiCompetitionStatsGrid(searchHtml);
  const pageMultiGridOnFullPage = htmlHasMultiCompetitionStatsGrid(html);
  const pageMultiGrid = pageMultiGridInSlice || pageMultiGridOnFullPage;
  const $ = cheerio.load(searchHtml);
  const rows: ParsedSquadRow[] = [];
  eachSquadCandidateTable($, ($table) => {
    if (!tableShouldBeParsedAsSquad($, $table)) return;
    if (tableIsProseSquadList($, $table)) {
      rows.push(...parseProseSquadWikitable($, $table));
      return;
    }
    rows.push(...parseSquadTable($, $table, { pageMultiGrid }));
  });
  const needFullPageMultiComp =
    searchHtml !== html && !pageMultiGridInSlice && pageMultiGridOnFullPage;
  if (needFullPageMultiComp) {
    const $full = cheerio.load(html);
    eachSquadCandidateTable($full, ($table) => {
      if (!tableLooksLikeMultiCompetitionStats($full, $table)) return;
      if (!tableShouldBeParsedAsSquad($full, $table)) return;
      const tableHtml = $full.html($table.get(0)!) ?? "";
      if (tableHtml && searchHtml.includes(tableHtml.slice(0, Math.min(400, tableHtml.length)))) {
        return;
      }
      rows.push(...parseSquadTable($full, $table, { pageMultiGrid: true }));
    });
  }
  if (rows.length < 11) {
    rows.push(...parseRoleHeadingListSquads(searchHtml));
  }
  const deduped = dedupeSquadRows(rows);
  const meaningfulApps = deduped.filter(
    (r) => (r.appearances ?? 0) > 0 || (r.leagueAppearances ?? 0) > 0,
  ).length;
  const sparseZeroApps =
    deduped.filter((r) => r.appearances === 0).length >= 8 && meaningfulApps < 11;
  const statsMap = parseSquadStatsMap(html);
  augmentStatsMapFromSquadRows(statsMap, deduped);
  const preMergeCoverage = evaluateClubPlayingTimeCoverage(
    deduped.map((r) => ({
      appearances: r.appearances,
      leagueAppearances: r.leagueAppearances,
      allCompetitionAppearances: r.allCompetitionAppearances,
      starts: r.starts,
    })),
  );
  const rosterCareerGoalsWithoutApps = deduped.some(
    (r) =>
      (r.goals ?? 0) > 0 &&
      r.appearances == null &&
      r.leagueAppearances == null &&
      r.allCompetitionAppearances == null &&
      (r.starts ?? 0) <= 0,
  );
  const shouldMergeSecondaryStats =
    meaningfulApps < 11 ||
    (sparseZeroApps && meaningfulApps < 15) ||
    (pageMultiGrid && meaningfulApps < Math.min(deduped.length * 0.55, 14)) ||
    (rosterCareerGoalsWithoutApps &&
      preMergeCoverage.playersInSquad >= 11 &&
      preMergeCoverage.rate < CLUB_APPEARANCE_COVERAGE_THRESHOLD);
  const rosterNeedsGridStats =
    pageMultiGrid &&
    deduped.some((r) => {
      if (!r.wikipediaPlayerTitle) return false;
      if (
        sanitizeMergedStat(r.appearances) !== undefined ||
        sanitizeMergedStat(r.allCompetitionAppearances) !== undefined ||
        (r.starts ?? 0) > 0
      ) {
        return false;
      }
      const s = statsMap.get(accentFold(r.wikipediaPlayerTitle));
      return Boolean(
        s &&
          (sanitizeMergedStat(s.appearances) !== undefined ||
            sanitizeMergedStat(s.starts) !== undefined),
      );
    });
  const forceLocaleStatsMerge =
    Boolean(options?.wikiLanguage && options.wikiLanguage !== "en" && statsMap.size >= 15);
  if (shouldMergeSecondaryStats || rosterNeedsGridStats || forceLocaleStatsMerge) {
    mergeStats(deduped, statsMap, pageMultiGrid);
  }
  if (statsMap.size) {
    applyAppearanceNullSemantics(deduped, statsMap, pageMultiGrid);
  }
  const withoutNationLabelRows = deduped.filter(
    (r) => !r.positions.some((p) => /: unknown$/i.test(p) && !/^(GK|DF|MF|FW)\b/i.test(p)),
  );
  return trimOversizedSquad(withoutNationLabelRows);
}

function trimOversizedSquad(rows: ParsedSquadRow[]): ParsedSquadRow[] {
  if (rows.length <= 60) return rows;
  const withSignal = rows.filter(
    (r) =>
      (r.appearances ?? 0) > 0 ||
      (r.starts ?? 0) > 0 ||
      (r.shirtNumber !== undefined && r.shirtNumber > 0),
  );
  if (withSignal.length >= 11 && withSignal.length <= 60) return withSignal;
  const ranked = [...rows].sort(
    (a, b) =>
      (b.appearances ?? 0) - (a.appearances ?? 0) ||
      (b.starts ?? 0) - (a.starts ?? 0),
  );
  return ranked.slice(0, 60);
}

/** Player article titles linked from squad-like tables in squad sections (for coverage checks). */
export function listPlayerLinksInSquadSections(html: string): string[] {
  const slices = collectSquadSectionSlices(html);
  const searchHtml = slices.length ? slices.join("\n") : html;
  const $ = cheerio.load(searchHtml);
  const titles = new Set<string>();
  eachSquadCandidateTable($, ($table) => {
    if (!tableShouldBeParsedAsSquad($, $table)) return;
    const multiComp = tableLooksLikeMultiCompetitionStats($, $table);
    let nameIdx = -1;
    let inSquadSubsection = true;
    $table.find("tr").each((__, tr) => {
      const headers = headerTexts($, $(tr));
      if (isInTableSquadSubsectionEnd(headers)) {
        inSquadSubsection = false;
        return;
      }
      if (!inSquadSubsection) return;
      if (nameIdx < 0 && isSquadLikeTable(headers)) {
        nameIdx = headerIndex(headers, "player", "name");
      }
    });
    inSquadSubsection = true;
    $table.find("tr").each((__, tr) => {
      const headers = headerTexts($, $(tr));
      if (isInTableSquadSubsectionEnd(headers)) {
        inSquadSubsection = false;
        return;
      }
      if (!inSquadSubsection) return;
      const $tr = $(tr);
      const cells = $tr.find("td, th[scope='row']");
      if (!cells.filter("td").length) return;
      let displayName = "";
      let wikipediaPlayerTitle: string | undefined;
      if (multiComp) {
        const fromRow = playerNameFromDataRow($, $tr);
        displayName = fromRow.displayName;
        wikipediaPlayerTitle = fromRow.wikipediaPlayerTitle;
        if (!displayName && nameIdx >= 0) {
          const picked = wikiPlayerTitleFromCell($, $(cells[nameIdx]));
          displayName = picked.displayName;
          wikipediaPlayerTitle = picked.wikipediaPlayerTitle;
        }
      } else if (nameIdx >= 0) {
        const picked = wikiPlayerTitleFromCell($, $(cells[nameIdx]));
        displayName = picked.displayName;
        wikipediaPlayerTitle = picked.wikipediaPlayerTitle;
      }
      if (!displayName || !isPlausiblePlayerName(displayName)) return;
      if (/^own\s+goals?$/i.test(displayName.trim())) return;
      if (wikipediaPlayerTitle && /^own\s+goals?$/i.test(wikipediaPlayerTitle.trim())) return;
      if (isOrganizationSquadRow(displayName, wikipediaPlayerTitle)) return;
      if (
        wikipediaPlayerTitle &&
        !/^File:/i.test(wikipediaPlayerTitle) &&
        !/^Category:/i.test(wikipediaPlayerTitle)
      ) {
        titles.add(wikipediaPlayerTitle);
      }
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
    clubIdx: number;
    dobIdx: number;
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
        clubIdx: headerIndex(headers, "club", "team"),
        dobIdx: headerIndex(headers, "date of birth", "d.o.b", "birth"),
        noIdx: headerIndex(headers, "no.", "no ", "number"),
      };
      return;
    }
    if (!headerIdxs || headerIdxs.nameIdx < 0) return;
    const cells = $(tr).find("td, th[scope='row']");
    if (!cells.length || cells.filter("td").length === 0) return;
    const picked = wikiPlayerTitleFromCell($, $(cells[headerIdxs.nameIdx]));
    let displayName = picked.displayName;
    let wikipediaPlayerTitle = picked.wikipediaPlayerTitle;
    if (!displayName) {
      const fromRow = playerNameFromDataRow($, $(tr));
      displayName = fromRow.displayName;
      wikipediaPlayerTitle = fromRow.wikipediaPlayerTitle;
    }
    if (!displayName || /^\(\d{4}-\d{2}-\d{2}\)/.test(displayName.trim())) return;
    if (isOrganizationSquadRow(displayName, wikipediaPlayerTitle)) return;
    if (
      isLikelyNationOrGeographyArticleTitle(displayName) ||
      (wikipediaPlayerTitle && isLikelyNationOrGeographyArticleTitle(wikipediaPlayerTitle))
    ) {
      return;
    }
    const posRaw = headerIdxs.posIdx >= 0 ? $(cells[headerIdxs.posIdx]).text().trim() : "";
    if (!isPlausiblePlayerName(displayName)) return;
    if (!wikipediaPlayerTitle && normalizePositionLabel(posRaw) === "unknown") {
      return;
    }
    const clubRaw =
      headerIdxs.clubIdx >= 0
        ? $(cells[headerIdxs.clubIdx]).text().replace(/\s+/g, " ").trim()
        : undefined;
    const dobRaw =
      headerIdxs.dobIdx >= 0
        ? $(cells[headerIdxs.dobIdx]).text().replace(/\s+/g, " ").trim()
        : undefined;
    rows.push({
      displayName,
      wikipediaPlayerTitle,
      shirtNumber: headerIdxs.noIdx >= 0 ? parseIntLoose($(cells[headerIdxs.noIdx]).text()) : undefined,
      positions: [normalizePositionLabel(posRaw)],
      appearances: headerIdxs.capsIdx >= 0 ? parseIntLoose($(cells[headerIdxs.capsIdx]).text()) : undefined,
      goals: headerIdxs.goalsIdx >= 0 ? parseIntLoose($(cells[headerIdxs.goalsIdx]).text()) : undefined,
      statsIncomplete: false,
      clubAtTournament: clubRaw || undefined,
      birthDate: dobRaw || undefined,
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

  const squadSections = sections.filter((s) => {
    const h = s.nationHeading.trim();
    if (SKIP_INTL_HEADINGS.test(h) || INTL_HEADING_NOISE.test(h)) return false;
    return s.rows.length >= 11;
  });

  const nationMatchesParticipating = (heading: string): boolean => {
    if (!participatingNations?.size) return false;
    const key = normalizeNationHeading(heading);
    return [...participatingNations].some((p) => key === p || key.includes(p) || p.includes(key));
  };

  let filtered = squadSections;
  if (participatingNations?.size && expectedTeamCount !== undefined) {
    const inTournament = squadSections.filter((s) => nationMatchesParticipating(s.nationHeading));
    const extras = squadSections.filter((s) => !nationMatchesParticipating(s.nationHeading));
    if (inTournament.length >= expectedTeamCount) {
      filtered = inTournament.sort((a, b) => a.nationHeading.localeCompare(b.nationHeading));
    } else {
      filtered = [
        ...inTournament,
        ...extras.sort((a, b) => b.rows.length - a.rows.length),
      ].slice(0, Math.max(expectedTeamCount, inTournament.length));
      filtered.sort((a, b) => a.nationHeading.localeCompare(b.nationHeading));
    }
  } else if (
    expectedTeamCount !== undefined &&
    squadSections.length > expectedTeamCount
  ) {
    filtered = squadSections
      .slice()
      .sort((a, b) => b.rows.length - a.rows.length)
      .slice(0, expectedTeamCount)
      .sort((a, b) => a.nationHeading.localeCompare(b.nationHeading));
  }

  if (expectedTeamCount !== undefined && filtered.length !== expectedTeamCount) {
    throw new Error(
      `International squads: expected ${expectedTeamCount} nations but parsed ${filtered.length} after filtering (${squadSections.length} squad sections before trim)`,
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