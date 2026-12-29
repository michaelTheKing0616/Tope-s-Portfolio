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

export function headerTexts($: CheerioAPI, row: Cheerio<Element>): string[] {
  return row
    .find("th,td")
    .map((__, el) => $(el).text().replace(/\[[\d]+\]/g, "").trim().toLowerCase())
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

export function wikiPlayerTitleFromCell(
  $: CheerioAPI,
  cell: Cheerio<Element>,
): { displayName: string; wikipediaPlayerTitle?: string } {
  const links = cell.find('a[href*="/wiki/"]');
  let pick = links.first();
  if (links.length > 1) {
    links.each((__, el) => {
      const $el = $(el);
      const href = $el.attr("href");
      const titleFromHref = href?.includes("/wiki/") ? decodeWikiHref(href) : undefined;
      if (isFlagOnlyWikiLink($el)) return;
      if (titleFromHref && isLikelyClubArticleTitle(titleFromHref)) return;
      if (/captain \(association football\)/i.test(titleFromHref ?? "")) return;
      pick = $el;
      return false;
    });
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

export function normalizePositionLabel(raw: string): string {
  const t = raw.trim().replace(/^\d+/, "").trim();
  if (!t) return "unknown";
  if (/^[a-z]{2,3}$/i.test(t)) return t.toUpperCase();
  const lower = t.toLowerCase();
  if (lower.includes("goalkeeper") || lower === "gk") return "GK";
  if (lower.includes("defender") || lower.includes("back") || lower === "df") return "DF";
  if (lower.includes("midfielder") || lower.includes("midfield") || lower === "mf") {
    return "MF";
  }
  if (lower.includes("forward") || lower.includes("striker") || lower === "fw" || lower === "st") {
    return "FW";
  }
  return t.length <= 4 ? t.toUpperCase() : "unknown";
}

export function isFixtureOrResultsTable(headers: string[]): boolean {
  const h = headers.join(" ");
  if (/\b(opponent|home|away|score|result|venue|attendance|referee)\b/.test(h)) return true;
  if (/\b(date|round|leg)\b/.test(h) && /\b(score|result)\b/.test(h)) return true;
  return false;
}

/** Narrative subsection inside a combined squad/stats table (not a standalone transfer grid). */
export function isInTableSquadSubsectionEnd(headers: string[]): boolean {
  if (headers.length === 0) return false;
  const h = headers.join(" ");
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

export function isSquadLikeTable(headers: string[]): boolean {
  if (isFixtureOrResultsTable(headers)) return false;
  if (isTransferOrStaffTable(headers)) return false;
  const h = headers.join(" ");
  if (/\b(moving to|transfer fee|transfer window)\b/.test(h) && headers.some((x) => x.includes("name") || x.includes("player"))) {
    return false;
  }
  const hasName = headers.some((h) => h.includes("player") || h.includes("name"));
  const hasPos = headers.some((h) => h.includes("pos") || h === "p");
  const hasApps = headers.some(
    (h) => h.includes("app") || h.includes("appear") || h.includes("goal") || h.includes("gls"),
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
  return t;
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