/** Patterns that must not appear anywhere in shipped snapshot JSON (plan D1, D2, D8). */
export const FORBIDDEN_SOURCE_PATTERNS = [
  "transfermarkt",
  "sofifa",
  "statsbomb",
  "ea_fc",
  "ea-fc",
  "fbref",
  "player-scores",
  "eafc26",
] as const;

export function findForbiddenTokens(serialized: string): string[] {
  const lower = serialized.toLowerCase();
  const hits: string[] = [];
  for (const pat of FORBIDDEN_SOURCE_PATTERNS) {
    const escaped = pat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`);
    if (re.test(lower)) hits.push(pat);
  }
  return hits;
}