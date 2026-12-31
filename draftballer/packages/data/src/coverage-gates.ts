export const CLUB_APPEARANCE_COVERAGE_THRESHOLD = 0.9;

export type ClubPlayingTimeCoverage = {
  playersInSquad: number;
  /** Members with numeric league/all-comp appearances or starts > 0. */
  playersWithPlayingTime: number;
  /** Squad members counted toward the rate (excludes explicit zero appearances only). */
  playersInDenominator: number;
  rate: number;
};

function recordedExactlyZeroAppearances(m: {
  appearances?: number | null;
  leagueAppearances?: number | null;
  allCompetitionAppearances?: number | null;
}): boolean {
  const checks = [
    m.appearances,
    m.leagueAppearances,
    m.allCompetitionAppearances,
  ].filter((v) => v !== undefined && v !== null);
  if (!checks.length) return false;
  return checks.every((v) => v === 0);
}

function hasPositivePlayingTime(m: {
  appearances?: number | null;
  leagueAppearances?: number | null;
  allCompetitionAppearances?: number | null;
  starts?: number | null;
}): boolean {
  const appFields = [
    m.appearances,
    m.leagueAppearances,
    m.allCompetitionAppearances,
  ];
  if (appFields.some((v) => typeof v === "number" && v > 0)) return true;
  return (m.starts ?? 0) > 0;
}

export function evaluateClubPlayingTimeCoverage(
  members: Array<{
    appearances?: number | null;
    leagueAppearances?: number | null;
    allCompetitionAppearances?: number | null;
    starts?: number | null;
  }>,
): ClubPlayingTimeCoverage {
  const playersInSquad = members.length;
  const playersWithPlayingTime = members.filter(hasPositivePlayingTime).length;
  const playersInDenominator = members.filter(
    (m) => !recordedExactlyZeroAppearances(m),
  ).length;
  const rate =
    playersInDenominator === 0 ? 0 : playersWithPlayingTime / playersInDenominator;
  return {
    playersInSquad,
    playersWithPlayingTime,
    playersInDenominator,
    rate,
  };
}

export function isClubSeasonCoverageEligible(
  squad: ClubPlayingTimeCoverage & { hasSquad: boolean; leagueResultsJoined: boolean },
): boolean {
  return (
    squad.hasSquad &&
    squad.rate >= CLUB_APPEARANCE_COVERAGE_THRESHOLD &&
    squad.leagueResultsJoined
  );
}