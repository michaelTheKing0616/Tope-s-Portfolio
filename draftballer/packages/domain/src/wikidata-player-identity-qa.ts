/** Validation for Wikidata QIDs linked to football squad players (M1). */

export const WD_ASSOCIATION_FOOTBALL_PLAYER = "Q937857";
export const WD_ASSOCIATION_FOOTBALL_CLUB = "Q476028";
export const WD_NATIONAL_ASSOCIATION_FOOTBALL_TEAM = "Q6979593";

export type PlayerIdentityMeta = {
  qid: string;
  birthDate?: string;
  occupationQids: string[];
  p54TeamQids: string[];
  /** P54 teams classified as association football clubs (not national teams). */
  footballClubTeamQids: string[];
};

export function isFootballerFromIdentityMeta(meta: PlayerIdentityMeta): boolean {
  if (meta.occupationQids.includes(WD_ASSOCIATION_FOOTBALL_PLAYER)) return true;
  return meta.footballClubTeamQids.length > 0;
}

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

export function ageAtSeasonStart(
  birthDateIso: string,
  seasonStartIso: string,
): number | undefined {
  const b = birthDateIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const s = seasonStartIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!b || !s) return undefined;
  const by = parseInt(b[1]!, 10);
  const bm = parseInt(b[2]!, 10);
  const bd = parseInt(b[3]!, 10);
  const sy = parseInt(s[1]!, 10);
  const sm = parseInt(s[2]!, 10);
  const sd = parseInt(s[3]!, 10);
  let age = sy - by;
  if (sm < bm || (sm === bm && sd < bd)) age -= 1;
  return age;
}

export type PlayerQidIdentityContext = {
  seasonStartIso: string;
  /** Club season team QID from fixture map, if known. */
  expectedClubTeamQid?: string;
  wikipediaPlayerTitle?: string;
};

export type PlayerQidIdentityIssueCode =
  | "NOT_FOOTBALLER"
  | "AGE_OUT_OF_RANGE"
  | "MISSING_BIRTH_DATE"
  | "CLUB_MISMATCH";

export function validatePlayerQidIdentity(
  meta: PlayerIdentityMeta | undefined,
  ctx: PlayerQidIdentityContext,
): PlayerQidIdentityIssueCode[] {
  const issues: PlayerQidIdentityIssueCode[] = [];
  if (!meta) {
    issues.push("NOT_FOOTBALLER", "MISSING_BIRTH_DATE");
    return issues;
  }
  if (!isFootballerFromIdentityMeta(meta)) issues.push("NOT_FOOTBALLER");
  if (!meta.birthDate) issues.push("MISSING_BIRTH_DATE");
  else {
    const age = ageAtSeasonStart(meta.birthDate, ctx.seasonStartIso);
    if (age === undefined || age < 15 || age > 45) issues.push("AGE_OUT_OF_RANGE");
  }
  if (
    ctx.expectedClubTeamQid &&
    meta.footballClubTeamQids.length > 0 &&
    !meta.p54TeamQids.includes(ctx.expectedClubTeamQid) &&
    !meta.footballClubTeamQids.includes(ctx.expectedClubTeamQid)
  ) {
    issues.push("CLUB_MISMATCH");
  }
  return issues;
}