/** Age at European football season start (1 August of the start year unless overridden). */

const LEAGUE_SEASON_START: Record<string, string> = {
  "eng-premier-league": "08-01",
};

export function seasonStartYearFromLabel(seasonLabel: string): number {
  const m = seasonLabel.match(/(\d{4})/);
  return m ? parseInt(m[1]!, 10) : 2000;
}

export function seasonStartDateIso(seasonLabel: string, leagueId?: string): string {
  const y = seasonStartYearFromLabel(seasonLabel);
  const md = (leagueId && LEAGUE_SEASON_START[leagueId]) ?? "08-01";
  return `${y}-${md}`;
}

export function parseIsoDate(s: string): { y: number; m: number; d: number } | undefined {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return undefined;
  return { y: parseInt(m[1]!, 10), m: parseInt(m[2]!, 10), d: parseInt(m[3]!, 10) };
}

export function normalizeBirthDateForAge(birthDate: string | undefined): string | undefined {
  if (!birthDate?.trim()) return undefined;
  const raw = birthDate.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  if (/^\d{4}$/.test(raw)) return `${raw}-07-01`;
  const months: Record<string, string> = {
    january: "01",
    february: "02",
    march: "03",
    april: "04",
    may: "05",
    june: "06",
    july: "07",
    august: "08",
    september: "09",
    october: "10",
    november: "11",
    december: "12",
  };
  const m = raw.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (m) {
    const mon = months[m[2]!.toLowerCase()];
    if (mon) {
      const d = String(parseInt(m[1]!, 10)).padStart(2, "0");
      return `${m[3]}-${mon}-${d}`;
    }
  }
  return undefined;
}

export function ageAtSeasonStartFromBirthDate(
  birthDate: string | undefined,
  seasonLabel: string,
  leagueId?: string,
): number | undefined {
  const born = parseIsoDate(normalizeBirthDateForAge(birthDate) ?? "");
  if (!born) return undefined;
  const asOf = parseIsoDate(seasonStartDateIso(seasonLabel, leagueId));
  if (!asOf) return undefined;
  let age = asOf.y - born.y;
  if (asOf.m < born.m || (asOf.m === born.m && asOf.d < born.d)) age -= 1;
  if (age < 15 || age > 45) return undefined;
  return age;
}