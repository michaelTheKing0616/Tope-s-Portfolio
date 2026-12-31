export const MAX_ALL_COMPETITION_APPEARANCES = 80;
export const MAX_ALL_COMPETITION_GOALS = 80;
const MAX_GOALS_PER_APPEARANCE = 3;

export type SeasonStatCapsInput = {
  leagueAppearances?: number | null;
  leagueGoals?: number | null;
  allCompetitionAppearances?: number | null;
  allCompetitionGoals?: number | null;
  appearances?: number | null;
  goals?: number | null;
  starts?: number | null;
};

export type SeasonStatCapsResult = SeasonStatCapsInput & {
  statsIncomplete?: boolean;
  statsIncompleteReason?: string;
};

export function applySeasonStatCaps(
  row: SeasonStatCapsInput,
  leagueMatchesPlayed: number | undefined,
): SeasonStatCapsResult {
  const out: SeasonStatCapsResult = { ...row };
  const reasons: string[] = [];

  if (
    out.leagueAppearances != null &&
    leagueMatchesPlayed != null &&
    out.leagueAppearances > leagueMatchesPlayed
  ) {
    out.leagueAppearances = undefined;
    out.leagueGoals = undefined;
    reasons.push(
      `league appearances ${row.leagueAppearances} exceeds league matches ${leagueMatchesPlayed}`,
    );
  }

  if (
    out.allCompetitionAppearances != null &&
    out.allCompetitionAppearances > MAX_ALL_COMPETITION_APPEARANCES
  ) {
    out.allCompetitionAppearances = undefined;
    out.allCompetitionGoals = undefined;
    reasons.push(
      `all-competition appearances ${row.allCompetitionAppearances} exceeds ${MAX_ALL_COMPETITION_APPEARANCES}`,
    );
  }

  if (
    out.leagueGoals != null &&
    leagueMatchesPlayed != null &&
    out.leagueGoals > leagueMatchesPlayed
  ) {
    out.leagueGoals = undefined;
    reasons.push(
      `league goals ${row.leagueGoals} exceeds league matches ${leagueMatchesPlayed}`,
    );
  }

  if (
    out.allCompetitionGoals != null &&
    out.allCompetitionGoals > MAX_ALL_COMPETITION_GOALS
  ) {
    out.allCompetitionGoals = undefined;
    reasons.push(
      `all-competition goals ${row.allCompetitionGoals} exceeds ${MAX_ALL_COMPETITION_GOALS}`,
    );
  }

  if (out.goals != null && out.goals > MAX_ALL_COMPETITION_GOALS) {
    out.goals = undefined;
    reasons.push(`goals ${row.goals} exceeds ${MAX_ALL_COMPETITION_GOALS}`);
  }

  if (
    out.appearances != null &&
    out.appearances > MAX_ALL_COMPETITION_APPEARANCES
  ) {
    out.appearances = undefined;
    reasons.push(
      `appearances ${row.appearances} exceeds ${MAX_ALL_COMPETITION_APPEARANCES}`,
    );
  }

  const appsForRatio =
    out.allCompetitionAppearances ?? out.leagueAppearances ?? out.appearances;
  const goalsForRatio =
    out.allCompetitionGoals ?? out.leagueGoals ?? out.goals;
  if (
    appsForRatio != null &&
    goalsForRatio != null &&
    appsForRatio > 0 &&
    goalsForRatio > appsForRatio * MAX_GOALS_PER_APPEARANCE
  ) {
    out.leagueGoals = undefined;
    out.allCompetitionGoals = undefined;
    out.goals = undefined;
    reasons.push(
      `goals ${goalsForRatio} exceeds ${MAX_GOALS_PER_APPEARANCE}x appearances ${appsForRatio}`,
    );
  }

  if (reasons.length) {
    out.statsIncomplete = true;
    out.statsIncompleteReason = reasons.join("; ");
  }

  return out;
}