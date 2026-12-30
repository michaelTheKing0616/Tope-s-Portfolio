import { accentFold } from "@draftballer/data";

const RESERVE_RE =
  /\bB\b$|\bII\b$|\bCastilla\b|\bAtlético B\b|\bAtletico B\b|\bBarcelona B\b|\bReserves?\b|\bYouth\b|\bWomen\b/i;
const LIST_PAGE_RE = /^List of .+ seasons?$/i;

export type ClubSeasonPinValidation = {
  valid: boolean;
  reasons: string[];
};

/** Validate a pinned club-season Wikipedia page title for a results club. */
export function validateClubSeasonPinTitle(
  pageTitle: string,
  seasonLabel: string,
  clubDisplayName: string,
): ClubSeasonPinValidation {
  const reasons: string[] = [];
  const seasonToken = seasonLabel.replace(/-/g, "–");
  if (!pageTitle.startsWith(seasonToken)) {
    reasons.push(`title does not start with season ${seasonToken}`);
  }
  if (!/\sseason\s*$/i.test(pageTitle) && !/\d{4}[-–]\d{4}$/.test(pageTitle.trim())) {
    reasons.push("title does not end with 'season'");
  }
  if (LIST_PAGE_RE.test(pageTitle)) {
    reasons.push("title is a list-of-seasons page");
  }
  const beforeSeason = pageTitle.replace(/\s+season\s*$/i, "");
  const clubPart = beforeSeason.replace(/^\d{4}[–-]\d{2,4}\s+/i, "").trim();
  if (RESERVE_RE.test(clubPart)) {
    reasons.push(`title names reserve/farm team: ${clubPart}`);
  }
  const foldPart = accentFold(clubPart).replace(/\s+fc$/, "").trim();
  const foldClub = accentFold(clubDisplayName).replace(/\s+fc$/, "").trim();
  if (foldPart !== foldClub && !foldPart.includes(foldClub) && !foldClub.includes(foldPart)) {
    reasons.push(`club name mismatch: title has "${clubPart}", expected "${clubDisplayName}"`);
  }
  return { valid: reasons.length === 0, reasons };
}