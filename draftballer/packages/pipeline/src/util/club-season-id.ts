import { accentFold } from "@draftballer/data";

/** Stable club-season id: accents folded (Atlético → atletico), season as 2014-15. */
export function clubSeasonIdFromParts(clubDisplayName: string, seasonLabel: string): string {
  const slug = accentFold(clubDisplayName)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const season = seasonLabel.replace(/–/g, "-").replace(/\//g, "-");
  return `${slug}-${season}`;
}