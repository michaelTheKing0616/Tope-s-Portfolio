import { canonicalCountryLabel } from "@draftballer/data";
import {
  getActiveWikiHeaderLanguage,
  normalizeWikiHeaderLabel,
} from "./wikipedia-header-i18n.js";
import type { Cheerio, CheerioAPI } from "cheerio";
import type { Element } from "domhandler";

const NUMERIC_NAME_RE = /^\d+$/;

export function isLikelyClubArticleTitle(title: string): boolean {
  const t = title.trim();
  if (/\bfootballer\b/i.test(t) || /\(born/i.test(t)) return false;
  if (
    /(F\.C\.|FC|CF|SC|AC|BC|U\.D\.|UD|S\.D\.|SD|S\.C\.|C\.F\.|A\.F\.C\.|AFC|B\.C\.)/.test(t)
  ) {
    return true;
  }
  if (/\b(Football Club|Futbol Club|Futbol Clube|Sport Club|Sporting Club)\b/i.test(t)) {
    return true;
  }
  if (/\bUnited\b/i.test(t) && /\b(F\.C\.|FC|A\.F\.C\.|AFC|City|Town|County)\b/i.test(t)) {
    return true;
  }
  if (/\b(City|Town|County|Wanderers|Rovers|Albion)\b/.test(t) && /\bF\.?C\.?\b/i.test(t)) {
    return true;
  }
  if (/\bseason\b/i.test(t)) return true;
  if (/\b(national football team|football association)\b/i.test(t)) return true;
  return false;
}

export function isPlausiblePlayerName(name: string): boolean {
  const t = name.trim();
  if (t.length < 2) return false;
  if (NUMERIC_NAME_RE.test(t)) return false;
  const normalized = t.normalize("NFC");
  return /\p{L}/u.test(normalized);
}

export function parseIntLoose(raw: string | undefined): number | undefined {
  if (!raw?.trim() || raw.trim() === "—" || raw.trim() === "–") return undefined;
  const n = parseInt(raw.replace(/[^0-9-]/g, ""), 10);
  return Number.isFinite(n) ? n : undefined;
}

/** Strip sort keys / hidden padding digits used in some enwiki appearance cells (e.g. 23⟨hidden⟩0⟩(0)). */
export function wikiTableCellVisibleText(_$: CheerioAPI, cell: Cheerio<Element>): string {
  const $c = cell.clone();
  $c.find('[aria-hidden="true"], .sortkey').remove();
  $c.find('[style*="visibility:hidden"], [style*="visibility: hidden"]').remove();
  return $c.text().replace(/\[[\d]+\]/g, "").replace(/\s+/g, " ").trim();
}

export function headerCellRawText(_$: CheerioAPI, cell: Cheerio<Element>): string {
  const raw = cell.text().replace(/\[[\d]+\]/g, "").trim();
  if (raw) return raw;
  const imgTitle =
    cell.find("img[title]").first().attr("title") ??
    cell.find("img[alt]").first().attr("alt") ??
    cell.find("a[title]").first().attr("title");
  return imgTitle?.replace(/\[[\d]+\]/g, "").trim() ?? "";
}

export function headerTexts($: CheerioAPI, row: Cheerio<Element>): string[] {
  const lang = getActiveWikiHeaderLanguage();
  return row
    .find("th,td")
    .map((__, el) => normalizeWikiHeaderLabel(headerCellRawText($, $(el)), lang))
    .get();
}

export function headerIndex(headers: string[], ...needles: string[]): number {
  for (const needle of needles) {
    const idx = headers.findIndex((h) => h.includes(needle));
    if (idx >= 0) return idx;
  }
  return -1;
}

/** Shirt/squad number column — avoids matching headings like "squad no." */
export function shirtNumberColumnIndex(headers: string[]): number {
  const exact = headers.findIndex((h) => /^(no\.?|n)$/.test(h));
  if (exact >= 0) return exact;
  return headerIndex(headers, "shirt", "number");
}

/** Goals column for legacy grids where the goals header is icon-only after a Total apps column. */
export function goalsColumnIndex(headers: string[], appsIdx: number): number {
  const explicit = headerIndex(headers, "goal", "gls");
  if (explicit >= 0) return explicit;
  if (appsIdx >= 0 && appsIdx + 1 < headers.length) return appsIdx + 1;
  return -1;
}

/** Some legacy "Players used" tables label the squad number column "Pos." */
export function posColumnLooksLikeSquadNumbers(
  $: CheerioAPI,
  table: Cheerio<Element>,
  posIdx: number,
): boolean {
  if (posIdx < 0) return false;
  let checked = 0;
  let numeric = 0;
  table.find("tr").each((_idx: number, tr: Element) => {
    if (checked >= 8) return false;
    const cells = $(tr).find("td, th[scope='row']");
    if (!cells.length || cells.filter("td").length === 0) return;
    const raw = $(cells[posIdx]).text().replace(/\s+/g, " ").trim();
    if (!raw) return;
    checked += 1;
    if (/^\d{1,2}$/.test(raw)) numeric += 1;
  });
  return checked >= 3 && numeric === checked;
}

function decodeWikiHref(href: string): string | undefined {
  const part = href.split("/wiki/")[1]?.split("#")[0];
  if (!part) return undefined;
  try {
    return decodeURIComponent(part.replace(/_/g, " "));
  } catch {
    return part.replace(/_/g, " ");
  }
}

function isFlagOnlyWikiLink(link: Cheerio<Element>): boolean {
  if (!link.parents(".flagicon").length) return false;
  return link.find("img").length > 0 || /^Flag of /i.test(link.attr("title") ?? "");
}

/** Country, federation, or geography articles — not footballers. */
export function isLikelyNationOrGeographyArticleTitle(title: string): boolean {
  const t = title.trim();
  if (!t || /\bfootballer\b/i.test(t) || /\(born/i.test(t)) return false;
  if (isLikelyClubArticleTitle(t)) return false;
  if (/\b(national football team|football association|federation)\b/i.test(t)) return true;
  const canon = canonicalCountryLabel(t);
  return canon !== undefined && canon.length > 0;
}

export function wikiPlayerTitleFromCell(
  $: CheerioAPI,
  cell: Cheerio<Element>,
): { displayName: string; wikipediaPlayerTitle?: string } {
  const tagName = cell.prop("tagName")?.toLowerCase();
  if (tagName === "a" && cell.attr("href")?.includes("/wiki/")) {
    const href = cell.attr("href");
    const titleFromHref = href?.includes("/wiki/") ? decodeWikiHref(href) : undefined;
    if (!isFlagOnlyWikiLink(cell) && !(titleFromHref && isLikelyNationOrGeographyArticleTitle(titleFromHref))) {
      const wikipediaPlayerTitle = titleFromHref;
      const displayName =
        (cell.attr("title")?.trim() ||
          cell.text().replace(/\s+/g, " ").trim()) ??
        "";
      if (displayName && isPlausiblePlayerName(displayName)) {
        return { displayName, wikipediaPlayerTitle };
      }
    }
    return { displayName: "", wikipediaPlayerTitle: undefined };
  }
  const links = cell.find('a[href*="/wiki/"]');
  let pick: Cheerio<Element> | undefined;
  links.each((__, el) => {
    const $el = $(el);
    const href = $el.attr("href");
    const titleFromHref = href?.includes("/wiki/") ? decodeWikiHref(href) : undefined;
    if (isFlagOnlyWikiLink($el)) return;
    if (titleFromHref && isLikelyClubArticleTitle(titleFromHref)) return;
    if (titleFromHref && isLikelyNationOrGeographyArticleTitle(titleFromHref)) return;
    if (/captain \(association football\)/i.test(titleFromHref ?? "")) return;
    pick = $el;
    return false;
  });
  if (!pick || !pick.length) {
    return { displayName: "", wikipediaPlayerTitle: undefined };
  }
  const href = pick.attr("href");
  let wikipediaPlayerTitle: string | undefined;
  if (href?.includes("/wiki/")) {
    wikipediaPlayerTitle = decodeWikiHref(href);
  }
  const primaryText = pick.length ? pick.text().replace(/\s+/g, " ").trim() : "";
  const displayName =
    (pick.attr("title")?.trim() ||
      primaryText ||
      cell.clone().children("small").remove().end().text().replace(/\[[\d]+\]/g, "").trim()) ??
    "";
  return { displayName, wikipediaPlayerTitle };
}

const ALLOWED_SQUAD_POSITIONS = new Set(["GK", "DF", "MF", "FW"]);

export function isAllowedSquadPosition(pos: string): boolean {
  return ALLOWED_SQUAD_POSITIONS.has(pos);
}

const DEFENDER_ABBREVS = new Set([
  "CB",
  "LB",
  "RB",
  "LWB",
  "RWB",
  "WB",
  "SW",
  "FB",
  "DF",
]);
const MIDFIELDER_ABBREVS = new Set([
  "CM",
  "DM",
  "AM",
  "CDM",
  "CAM",
  "RM",
  "LM",
  "MF",
]);
const FORWARD_ABBREVS = new Set(["FW", "ST", "CF", "SS", "LW", "RW", "W"]);

export function normalizePositionLabel(raw: string): string {
  const t = raw.trim().replace(/^\d+/, "").trim();
  if (!t || t === "=" || t === "—" || t === "-") return "unknown";
  if (/^w$/i.test(t)) return "FW";
  if (/^[a-z]{2,3}$/i.test(t)) {
    const up = t.toUpperCase();
    if (isAllowedSquadPosition(up)) return up;
    if (DEFENDER_ABBREVS.has(up)) return "DF";
    if (MIDFIELDER_ABBREVS.has(up)) return "MF";
    if (FORWARD_ABBREVS.has(up)) return "FW";
    return "unknown";
  }
  const lower = t.toLowerCase();
  if (lower.includes("goalkeeper") || lower === "gk") return "GK";
  if (lower.includes("defender") || lower.includes("back") || lower === "df") return "DF";
  if (lower.includes("midfielder") || lower.includes("midfield") || lower === "mf") {
    return "MF";
  }
  if (lower.includes("forward") || lower.includes("striker") || lower === "fw" || lower === "st") {
    return "FW";
  }
  const up = t.toUpperCase();
  return isAllowedSquadPosition(up) ? up : "unknown";
}

export function isFixtureOrResultsTable(headers: string[]): boolean {
  const h = headers.join(" ");
  if (/\b(opponent|home|away|score|result|venue|attendance|referee)\b/.test(h)) return true;
  if (/\b(date|round|leg)\b/.test(h) && /\b(score|result)\b/.test(h)) return true;
  return false;
}

/** Narrative subsection inside a combined squad/stats table (not a standalone transfer grid). */
/** Mid-season departures that still have per-competition apps in the same stats grid. */
export function isMidSeasonDepartureStatsSubsection(headers: string[]): boolean {
  const h = headers.join(" ");
  return /\b(sold|loaned)\s+out\b/i.test(h) && /\bafter\b/i.test(h);
}

export function isInTableSquadSubsectionEnd(headers: string[]): boolean {
  if (headers.length === 0) return false;
  const h = headers.join(" ");
  if (isMidSeasonDepartureStatsSubsection(headers)) return false;
  if (
    headers.length <= 2 &&
    /\b(players sold|players loaned|loaned out|departures|left the club|transferred out)\b/i.test(h)
  ) {
    return true;
  }
  return isTransferOrStaffTable(headers) && headers.length >= 3;
}

export function isTransferOrStaffTable(headers: string[]): boolean {
  const h = headers.join(" ");
  if (headers.length < 2) {
    if (headers.length === 1 && /\b(players sold|loaned out|departures)\b/i.test(h)) return true;
    return false;
  }
  const hasName = headers.some((x) => x.includes("player") || x === "name" || x.includes("name"));
  if (
    hasName &&
    /\b(loan|loaned)\b/.test(h) &&
    (/\bfee\b/.test(h) || /\bmoving\b/.test(h) || headers.some((x) => x === "from" || x === "to"))
  ) {
    return true;
  }
  if (hasName && /\bfee\b/.test(h) && /\b(signed from|transferred from|from club)\b/.test(h)) {
    return true;
  }
  if (/\b(transferred from|transferred to|from club|to club)\b/.test(h) && hasName) {
    return true;
  }
  if (
    hasName &&
    (headers.some((x) => x === "from" || x.includes("moving to") || x.includes("moving from")) ||
      /\bmoving to\b/.test(h))
  ) {
    return true;
  }
  if (hasName && (/\btransfer fee\b/.test(h) || headers.some((x) => x.includes("transfer fee")))) {
    return true;
  }
  if (hasName && (/\bloaned to\b/.test(h) || headers.some((x) => x.includes("loaned to")))) {
    return true;
  }
  if (hasName && /\bfee\b/.test(h) && /\bfrom\b/.test(h)) {
    return true;
  }
  if (
    hasName &&
    headers.some((x) => x === "date" || /^date$/.test(x)) &&
    /\b(signed from|transferred from|from club)\b/.test(h)
  ) {
    return true;
  }
  if (/\b(staff|manager|coach|assistant)\b/.test(h) && headers.some((x) => x.includes("name"))) {
    return true;
  }
  return false;
}

/** Goal ranking grids use a "Position" column for scorer rank, not football role. */
export function isGoalscorersRankingTable(headers: string[]): boolean {
  const joined = headers.join(" ");
  if (!/\bpremier league\b/.test(joined)) return false;
  const hasRankPosition = headers.some((h) => h === "position");
  const hasShirtNumber = headers.some((h) => h === "number");
  const hasNation = headers.some((h) => h === "nation" || h.includes("nat"));
  const hasName = headers.some((h) => h.includes("name") || h.includes("player"));
  return hasRankPosition && hasShirtNumber && hasNation && hasName;
}

/** "Top scorer" / "Most appearances" subtables on legacy season pages (ranked lists, not full squads). */
export function isSeasonStatRankingTable(headers: string[]): boolean {
  const hasRank = headers.some((h) => h === "p." || h === "p");
  const hasRolePosition = headers.some((h) => h === "position");
  const hasGoalsCol = headers.some((h) => h.includes("goal") || h === "gls");
  return hasRank && hasRolePosition && !hasGoalsCol;
}

export function isSquadLikeTable(headers: string[]): boolean {
  if (isFixtureOrResultsTable(headers)) return false;
  if (isTransferOrStaffTable(headers)) return false;
  if (isGoalscorersRankingTable(headers)) return false;
  if (isSeasonStatRankingTable(headers)) return false;
  const h = headers.join(" ");
  if (/\b(moving to|transfer fee|transfer window)\b/.test(h) && headers.some((x) => x.includes("name") || x.includes("player"))) {
    return false;
  }
  const hasName = headers.some(
    (h) => h.includes("player") || h.includes("name") || h.includes("giocatore"),
  );
  const hasPos = headers.some((h) => h.includes("pos") || h === "p");
  const hasApps = headers.some(
    (h) =>
      h.includes("app") ||
      h.includes("appear") ||
      h.includes("presenze") ||
      h.includes("partite") ||
      h.includes("goal") ||
      h.includes("gls") ||
      h.includes("reti"),
  );
  return hasName && (hasPos || hasApps);
}

const FA_OR_CLUB_NAT_RE =
  /\b(football association|federation|f\.?\s*a\.?|fútbol|calcio|fußball|voetbal)\b/i;

export function sanitizeNationalityLabel(raw: string | undefined): string | undefined {
  if (!raw?.trim()) return undefined;
  const t = raw.replace(/\[[\d]+\]/g, "").trim();
  if (!t || /^flag of /i.test(t)) return undefined;
  if (FA_OR_CLUB_NAT_RE.test(t)) return undefined;
  if (isLikelyClubArticleTitle(t)) return undefined;
  const canon = canonicalCountryLabel(t);
  if (!canon) return undefined;
  return canon;
}

export function isSquadStatisticsCaption(caption: string): boolean {
  return /\bsquad stat/i.test(caption);
}

export function isInternationalSquadTable(headers: string[]): boolean {
  if (isFixtureOrResultsTable(headers)) return false;
  const h = headers.join(" ");
  return (
    (h.includes("player") || h.includes("name")) &&
    (h.includes("pos") || h.includes("caps") || h.includes("club"))
  );
}