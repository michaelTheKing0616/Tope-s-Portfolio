import { memberLeagueStats } from "./member-league-stats.js";

/** Infer starts/minutes when Wikipedia squad rows omit them (common for GKs). */
export type InferredPlayingTime = {
  appearances?: number;
  starts?: number;
  startsInferred: boolean;
  estimatedMinutes?: number;
  minutesInferred: boolean;
};

type MemberLike = {
  appearances?: number;
  starts?: number;
  substituteAppearances?: number;
  goals?: number;
  positions?: string[];
  leagueAppearances?: number;
  leagueGoals?: number;
  allCompetitionAppearances?: number;
  allCompetitionGoals?: number;
  assists?: number;
};

export function inferPlayingTime(
  m: MemberLike,
  ids?: { playerId: string; clubSeasonId: string },
): InferredPlayingTime {
  const league = memberLeagueStats(m, ids?.playerId, ids?.clubSeasonId);
  const apps = league.appearances > 0 ? league.appearances : m.appearances;
  if (apps == null) {
    return { appearances: undefined, starts: undefined, startsInferred: false, minutesInferred: false };
  }
  const startField = league.starts ?? m.starts;
  if (startField != null) {
    const starts = Math.min(startField, apps ?? startField);
    const mins = starts * 78 + Math.max(0, (apps ?? 0) - starts) * 18;
    return {
      appearances: apps,
      starts,
      startsInferred: false,
      estimatedMinutes: mins,
      minutesInferred: true,
    };
  }
  if (m.substituteAppearances != null) {
    const starts = Math.max(0, apps - m.substituteAppearances);
    const mins = starts * 78 + m.substituteAppearances * 18;
    return {
      appearances: apps,
      starts,
      startsInferred: true,
      estimatedMinutes: mins,
      minutesInferred: true,
    };
  }
  const coarse = (m.positions?.[0] ?? "").toUpperCase();
  const isGk = coarse === "GK";
  let starts = apps;
  if (isGk && apps >= 15) {
    starts = Math.round(apps * 0.95);
  } else if (apps >= 20) {
    starts = Math.round(apps * 0.85);
  } else if (apps >= 8) {
    starts = Math.round(apps * 0.65);
  } else {
    starts = Math.max(1, Math.round(apps * 0.4));
  }
  const mins = starts * 78 + Math.max(0, apps - starts) * 22;
  return {
    appearances: apps,
    starts,
    startsInferred: true,
    estimatedMinutes: mins,
    minutesInferred: true,
  };
}