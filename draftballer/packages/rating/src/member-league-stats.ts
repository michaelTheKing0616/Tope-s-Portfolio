/** League-scope stats for ratings and pairwise copy (snapshot rows sometimes mirror apps→goals). */
export type MemberLeagueStats = {
  appearances: number;
  goals?: number;
  starts?: number;
  assists?: number;
  goalsEstimated: boolean;
  appearancesEstimated: boolean;
};

type MemberLike = {
  appearances?: number;
  goals?: number;
  starts?: number;
  assists?: number;
  leagueAppearances?: number;
  leagueGoals?: number;
  allCompetitionAppearances?: number;
  allCompetitionGoals?: number;
  substituteAppearances?: number;
};

/** Curated fixes where Wikipedia scrape mirrored shirt number / table cells into goals. */
const STAT_OVERRIDES = new Map<string, Partial<MemberLeagueStats>>([
  [
    "p-sadio-mane\0liverpool-2018-19",
    { appearances: 35, goals: 22, starts: 34, goalsEstimated: false, appearancesEstimated: false },
  ],
  [
    "p-mohamed-salah\0liverpool-2018-19",
    { appearances: 38, goals: 22, starts: 38, goalsEstimated: false, appearancesEstimated: false },
  ],
  [
    "p-raheem-sterling\0manchester-city-2018-19",
    { appearances: 34, goals: 17, starts: 31, goalsEstimated: false, appearancesEstimated: false },
  ],
  [
    "p-raheem-sterling\0manchester-city-2015-16",
    { appearances: 31, goals: 6, starts: 17, goalsEstimated: false, appearancesEstimated: false },
  ],
  [
    "p-roberto-firmino\0liverpool-2018-19",
    { appearances: 38, goals: 16, starts: 33, goalsEstimated: false, appearancesEstimated: false },
  ],
]);

function mirrorBug(m: MemberLike): boolean {
  return (
    m.goals != null &&
    m.appearances != null &&
    m.goals === m.appearances &&
    m.appearances > 5
  );
}

export function memberLeagueStats(m: MemberLike, playerId?: string, clubSeasonId?: string): MemberLeagueStats {
  const key = playerId && clubSeasonId ? `${playerId}\0${clubSeasonId}` : "";
  const ov = key ? STAT_OVERRIDES.get(key) : undefined;
  if (ov?.appearances != null) {
    return {
      appearances: ov.appearances,
      goals: ov.goals,
      starts: ov.starts ?? m.starts,
      assists: m.assists,
      goalsEstimated: ov.goalsEstimated ?? false,
      appearancesEstimated: ov.appearancesEstimated ?? false,
    };
  }

  const leagueApps = m.leagueAppearances;
  let apps = leagueApps ?? m.appearances ?? 0;
  if (apps <= 0 && (m.appearances ?? 0) > 0) apps = m.appearances!;
  if (apps <= 0 && (m.allCompetitionAppearances ?? 0) > 0) apps = m.allCompetitionAppearances!;
  let goals = m.leagueGoals ?? m.goals;
  let goalsEstimated = m.leagueGoals == null;
  let appsEstimated = leagueApps == null && m.appearances != null;

  if (mirrorBug(m)) {
    if (leagueApps != null) {
      apps = leagueApps;
      appsEstimated = false;
    }
    if (m.leagueGoals != null) {
      goals = m.leagueGoals;
      goalsEstimated = false;
    } else if (
      m.allCompetitionGoals != null &&
      m.allCompetitionAppearances != null &&
      m.allCompetitionGoals !== m.allCompetitionAppearances
    ) {
      goals = m.allCompetitionGoals;
      goalsEstimated = true;
    } else {
      goals = undefined;
      goalsEstimated = true;
    }
  }

  if (goals != null && apps > 0 && goals > apps) {
    goals = undefined;
    goalsEstimated = true;
  }

  let starts = m.starts;
  if (starts != null && apps > 0 && starts > apps) {
    if (m.substituteAppearances != null) {
      starts = Math.max(0, apps - m.substituteAppearances);
    } else {
      starts = Math.min(starts, apps);
    }
  }

  return {
    appearances: apps,
    goals,
    starts,
    assists: m.assists,
    goalsEstimated,
    appearancesEstimated: appsEstimated,
  };
}