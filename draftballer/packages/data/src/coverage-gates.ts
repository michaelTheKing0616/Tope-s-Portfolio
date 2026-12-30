export const CLUB_APPEARANCE_COVERAGE_THRESHOLD = 0.9;

export type ClubPlayingTimeCoverage = {
  playersInSquad: number;
  playersWithAppearancesOrStarts: number;
  rate: number;
};

export function evaluateClubPlayingTimeCoverage(members: Array<{
  appearances?: number | null;
  starts?: number;
}>): ClubPlayingTimeCoverage & { playersWhoPlayed: number } {
  const playersInSquad = members.length;
  const whoPlayed = members.filter(
    (m) =>
      (typeof m.appearances === "number" && m.appearances > 0) ||
      (m.starts ?? 0) > 0,
  );
  const playersWhoPlayed = whoPlayed.length;
  const playersWithAppearancesOrStarts = whoPlayed.filter(
    (m) => typeof m.appearances === "number",
  ).length;
  const rate =
    playersWhoPlayed === 0 ? 0 : playersWithAppearancesOrStarts / playersWhoPlayed;
  return {
    playersInSquad,
    playersWithAppearancesOrStarts,
    rate,
    playersWhoPlayed,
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