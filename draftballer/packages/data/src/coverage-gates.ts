export const CLUB_APPEARANCE_COVERAGE_THRESHOLD = 0.9;

export type ClubPlayingTimeCoverage = {
  playersInSquad: number;
  playersWithAppearancesOrStarts: number;
  rate: number;
};

export function evaluateClubPlayingTimeCoverage(members: Array<{
  appearances?: number;
  starts?: number;
}>): ClubPlayingTimeCoverage {
  const playersInSquad = members.length;
  const playersWithAppearancesOrStarts = members.filter(
    (m) => m.appearances !== undefined || m.starts !== undefined,
  ).length;
  const rate = playersInSquad === 0 ? 0 : playersWithAppearancesOrStarts / playersInSquad;
  return { playersInSquad, playersWithAppearancesOrStarts, rate };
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