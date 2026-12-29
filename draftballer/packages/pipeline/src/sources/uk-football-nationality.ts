import { canonicalCountryLabel, filterKnownCountries } from "@draftballer/data";

const UK_CONSTITUENTS = new Set(["England", "Scotland", "Wales", "Northern Ireland"]);

const NATIONAL_TEAM_HINTS: Array<{ pattern: RegExp; country: string }> = [
  { pattern: /\bengland\b/i, country: "England" },
  { pattern: /\bscotland\b/i, country: "Scotland" },
  { pattern: /\bwales\b/i, country: "Wales" },
  { pattern: /\bnorthern ireland\b/i, country: "Northern Ireland" },
];

export type UkNationalityHints = {
  sportCountries: string[];
  nationalTeamLabels: string[];
  birthCountryLabels: string[];
};

function constituentFromLabel(label: string): string | undefined {
  const c = canonicalCountryLabel(label);
  if (c && UK_CONSTITUENTS.has(c)) return c;
  for (const { pattern, country } of NATIONAL_TEAM_HINTS) {
    if (pattern.test(label)) return country;
  }
  return undefined;
}

/** Resolve UK labels to a single constituent football nationality using P1532-style hints. */
export function resolveUkFootballNationality(hints: UkNationalityHints): string[] {
  const fromSport = hints.sportCountries
    .map((l) => constituentFromLabel(l))
    .filter((c): c is string => Boolean(c));
  if (fromSport.length) return filterKnownCountries(fromSport);

  for (const label of hints.nationalTeamLabels) {
    const c = constituentFromLabel(label);
    if (c) return [c];
  }
  for (const label of hints.birthCountryLabels) {
    const c = constituentFromLabel(label);
    if (c) return [c];
  }
  return [];
}

export function containsDisallowedUk(labels: string[]): boolean {
  return labels.some(
    (n) =>
      /^united kingdom$/i.test(n.trim()) ||
      /^uk$/i.test(n.trim()) ||
      /^great britain$/i.test(n.trim()),
  );
}