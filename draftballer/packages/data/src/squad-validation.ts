import type { ClubSeasonMemberCcBySa } from "./schemas.js";

const NUMERIC_NAME_RE = /^\d+$/;
const OPPONENT_LIKE_RE =
  /\b(aggregat|total|score|opponent|v\.|vs\.|leg \d|semi-?final|quarter-?final)\b/i;

export const VALID_POSITION_TOKENS = new Set([
  "GK",
  "DF",
  "MF",
  "FW",
  "UNKNOWN",
  "CB",
  "LB",
  "RB",
  "DM",
  "CM",
  "AM",
  "ST",
  "LW",
  "RW",
  "W",
]);

export type SquadRowInput = {
  displayName: string;
  positions: string[];
  wikipediaPlayerTitle?: string;
  shirtNumber?: number;
};

export function normalizeWikiPlayerTitle(hrefOrTitle: string): string | undefined {
  const raw = hrefOrTitle.replace(/^.*\/wiki\//, "").replace(/#.*$/, "");
  if (!raw) return undefined;
  try {
    return decodeURIComponent(raw.replace(/_/g, " ")).trim();
  } catch {
    return raw.replace(/_/g, " ").trim();
  }
}

export function isLikelyClubArticleTitle(title: string): boolean {
  const t = title.trim();
  if (/\b(F\.C\.|FC|CF|SC|AC|BC|United|City|Athletic|Sporting)\b/.test(t)) {
    if (!/\bfootballer\b/i.test(t) && !/\(born/i.test(t)) return true;
  }
  if (/\bFootball Club\b/i.test(t)) return true;
  if (/\bseason\b/i.test(t)) return true;
  return false;
}

export function isPlausiblePlayerName(name: string): boolean {
  const t = name.trim();
  if (t.length < 2) return false;
  if (NUMERIC_NAME_RE.test(t)) return false;
  if (OPPONENT_LIKE_RE.test(t)) return false;
  if (/^\d+\s*[-–]/.test(t)) return false;
  return /[a-zA-ZÀ-ž]/.test(t);
}

export function isValidPositionList(positions: string[]): boolean {
  if (!positions.length) return false;
  return positions.every((p) => {
    const token = p.trim().toUpperCase();
    return VALID_POSITION_TOKENS.has(token);
  });
}

export function nameMatchesClub(displayName: string, clubDisplayName: string): boolean {
  const n = displayName.trim().toLowerCase();
  const c = clubDisplayName.trim().toLowerCase();
  if (n === c) return true;
  if (c.includes(n) && n.split(/\s+/).length === 1) return true;
  return false;
}

export type SquadValidationIssue = {
  code: string;
  message: string;
  displayName?: string;
};

export function validateSquadRows(
  squadKey: string,
  rows: SquadRowInput[],
  context?: { clubDisplayName?: string; minSize?: number; maxSize?: number },
): SquadValidationIssue[] {
  const minSize = context?.minSize ?? 11;
  const maxSize = context?.maxSize ?? 60;
  const clubDisplayName = context?.clubDisplayName;
  const issues: SquadValidationIssue[] = [];

  if (rows.length < minSize) {
    issues.push({
      code: "SQUAD_TOO_SMALL",
      message: `${squadKey}: squad has ${rows.length} rows (min ${minSize})`,
    });
  }
  if (rows.length > maxSize) {
    issues.push({
      code: "SQUAD_TOO_LARGE",
      message: `${squadKey}: squad has ${rows.length} rows (max ${maxSize})`,
    });
  }

  const seenTitles = new Set<string>();
  const seenNames = new Set<string>();

  for (const row of rows) {
    if (!isPlausiblePlayerName(row.displayName)) {
      issues.push({
        code: "JUNK_PLAYER_NAME",
        message: `${squadKey}: invalid player name "${row.displayName}"`,
        displayName: row.displayName,
      });
    }
    if (clubDisplayName && nameMatchesClub(row.displayName, clubDisplayName)) {
      issues.push({
        code: "NAME_IS_CLUB",
        message: `${squadKey}: player name matches club name "${row.displayName}"`,
        displayName: row.displayName,
      });
    }
    if (row.wikipediaPlayerTitle && isLikelyClubArticleTitle(row.wikipediaPlayerTitle)) {
      issues.push({
        code: "WIKI_LINK_IS_CLUB",
        message: `${squadKey}: wiki link looks like a club article "${row.wikipediaPlayerTitle}"`,
        displayName: row.displayName,
      });
    }
    if (!isValidPositionList(row.positions)) {
      issues.push({
        code: "INVALID_POSITION",
        message: `${squadKey}: invalid position for ${row.displayName}: ${row.positions.join(",")}`,
        displayName: row.displayName,
      });
    }
    const nameKey = row.displayName.trim().toLowerCase();
    if (seenNames.has(nameKey)) {
      issues.push({
        code: "DUPLICATE_PLAYER",
        message: `${squadKey}: duplicate display name ${row.displayName}`,
      });
    }
    seenNames.add(nameKey);
    if (row.wikipediaPlayerTitle) {
      const tKey = row.wikipediaPlayerTitle.trim().toLowerCase();
      if (seenTitles.has(tKey)) {
        issues.push({
          code: "DUPLICATE_PLAYER",
          message: `${squadKey}: duplicate wiki title ${row.wikipediaPlayerTitle}`,
        });
      }
      seenTitles.add(tKey);
    }
  }
  return issues;
}

export function clubMembersToSquadRows(
  members: ClubSeasonMemberCcBySa[],
): SquadRowInput[] {
  return members.map((m) => ({
    displayName: m.displayName,
    positions: m.positions,
    wikipediaPlayerTitle: m.wikipediaPlayerTitle,
    shirtNumber: m.shirtNumber,
  }));
}

export function assertSquadRowsValid(
  squadKey: string,
  rows: SquadRowInput[],
  context?: { clubDisplayName?: string },
): void {
  const issues = validateSquadRows(squadKey, rows, context);
  if (issues.length) {
    throw new Error(
      `Squad validation failed for ${squadKey}: ${issues.map((i) => i.message).join("; ")}`,
    );
  }
}