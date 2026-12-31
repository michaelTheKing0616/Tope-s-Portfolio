import type { ClubSeasonMemberCcBySa } from "./schemas.js";

const NUMERIC_NAME_RE = /^\d+$/;
const OPPONENT_LIKE_RE =
  /\b(aggregat|total|score|opponent|v\.|vs\.|leg \d|semi-?final|quarter-?final)\b/i;

export const MAX_SEASON_APPEARANCES = 80;
export const MAX_SEASON_GOALS = 100;
export const MAX_GOALS_PER_APPEARANCE_RATIO = 3;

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
  appearances?: number;
  goals?: number;
  wikidataIsHuman?: boolean | "unknown";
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
  if (OPPONENT_LIKE_RE.test(t)) return false;
  if (/^\d+\s*[-–]/.test(t)) return false;
  const normalized = t.normalize("NFC");
  return /\p{L}/u.test(normalized);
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

export function validateSeasonStatTotals(
  appearances?: number,
  goals?: number,
): { code: string; message: string } | null {
  if (appearances !== undefined && appearances > MAX_SEASON_APPEARANCES) {
    return {
      code: "STATS_APPS_TOO_HIGH",
      message: `appearances ${appearances} exceeds ${MAX_SEASON_APPEARANCES}`,
    };
  }
  if (goals !== undefined && goals > MAX_SEASON_GOALS) {
    return {
      code: "STATS_GOALS_TOO_HIGH",
      message: `goals ${goals} exceeds ${MAX_SEASON_GOALS}`,
    };
  }
  if (
    appearances !== undefined &&
    goals !== undefined &&
    appearances > 0 &&
    goals > appearances * MAX_GOALS_PER_APPEARANCE_RATIO
  ) {
    return {
      code: "STATS_GOALS_VS_APPS",
      message: `goals ${goals} exceeds ${MAX_GOALS_PER_APPEARANCE_RATIO}x appearances ${appearances}`,
    };
  }
  return null;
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
    if (isLikelyClubArticleTitle(row.displayName)) {
      issues.push({
        code: "DISPLAY_NAME_IS_CLUB",
        message: `${squadKey}: display name looks like a club or organisation "${row.displayName}"`,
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
    if (row.wikidataIsHuman === false) {
      issues.push({
        code: "WIKIDATA_NOT_HUMAN",
        message: `${squadKey}: wiki link resolves to non-human entity for ${row.displayName}`,
        displayName: row.displayName,
      });
    }
    const statIssue = validateSeasonStatTotals(row.appearances, row.goals);
    if (statIssue) {
      issues.push({
        code: statIssue.code,
        message: `${squadKey}: ${row.displayName}: ${statIssue.message}`,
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
    appearances: m.appearances,
    goals: m.goals,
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