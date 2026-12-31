import type { PositionBucket8 } from "./types.js";

export type PositionModelWeights = {
  playingTime: number;
  startsRatio: number;
  goalsPerApp: number;
  assistsPerApp: number;
  teamDefence: number;
  teamAttack: number;
};

/** Published in-house weights — UNCALIBRATED — EXPERT PRIOR */
export const POSITION_MODEL_WEIGHTS: Record<PositionBucket8, PositionModelWeights> = {
  GK: { playingTime: 0.55, startsRatio: 0.25, goalsPerApp: 0, assistsPerApp: 0, teamDefence: 0.35, teamAttack: 0 },
  CB: { playingTime: 0.45, startsRatio: 0.2, goalsPerApp: 0.08, assistsPerApp: 0.05, teamDefence: 0.3, teamAttack: 0 },
  FB: { playingTime: 0.4, startsRatio: 0.15, goalsPerApp: 0.15, assistsPerApp: 0.2, teamDefence: 0.15, teamAttack: 0.05 },
  DM: { playingTime: 0.42, startsRatio: 0.18, goalsPerApp: 0.1, assistsPerApp: 0.12, teamDefence: 0.18, teamAttack: 0 },
  CM: { playingTime: 0.38, startsRatio: 0.15, goalsPerApp: 0.18, assistsPerApp: 0.22, teamDefence: 0.07, teamAttack: 0 },
  AM: { playingTime: 0.35, startsRatio: 0.12, goalsPerApp: 0.22, assistsPerApp: 0.28, teamDefence: 0, teamAttack: 0.03 },
  W: { playingTime: 0.34, startsRatio: 0.12, goalsPerApp: 0.25, assistsPerApp: 0.26, teamDefence: 0, teamAttack: 0.03 },
  ST: { playingTime: 0.3, startsRatio: 0.1, goalsPerApp: 0.42, assistsPerApp: 0.15, teamDefence: 0, teamAttack: 0.03 },
};

export type PlayerSeasonInputs = {
  appearances?: number;
  starts?: number;
  goals?: number;
  assists?: number;
  teamGoalsAgainstPerGame?: number;
  teamGoalsForPerGame?: number;
  leagueMedianGaPerGame?: number;
};

function safeDiv(a: number, b: number): number {
  return b > 0 ? a / b : 0;
}

export function rawContributionScore(
  position: PositionBucket8,
  input: PlayerSeasonInputs,
): { score: number; output: Record<string, number | undefined> } {
  const w = POSITION_MODEL_WEIGHTS[position];
  const apps = input.appearances ?? 0;
  const starts = input.starts;
  const goals = input.goals ?? 0;
  const assists = input.assists;
  const gpg = safeDiv(goals, apps);
  const apg = assists != null ? safeDiv(assists, apps) : undefined;
  const pt = apps > 0 ? Math.log1p(apps) / Math.log1p(38) : 0;
  const sr = starts != null && apps > 0 ? starts / apps : apps > 0 ? 0.6 : 0;
  let defence = 0;
  if (input.teamGoalsAgainstPerGame != null && input.leagueMedianGaPerGame != null) {
    defence = Math.max(
      -1,
      Math.min(1, (input.leagueMedianGaPerGame - input.teamGoalsAgainstPerGame) / 1.5),
    );
  }
  let attack = 0;
  if (input.teamGoalsForPerGame != null) {
    attack = Math.min(1, input.teamGoalsForPerGame / 2.5);
  }
  const score =
    w.playingTime * pt +
    w.startsRatio * sr +
    w.goalsPerApp * Math.min(gpg, position === "ST" ? 1.2 : position === "GK" ? 0 : 0.35) +
    (apg != null ? w.assistsPerApp * Math.min(apg, 0.5) : 0) +
    w.teamDefence * defence +
    w.teamAttack * attack;
  return {
    score,
    output: {
      goalsPerApp: apps > 0 ? gpg : undefined,
      assistsPerApp: apg,
      playingTimeIndex: pt,
      startsRatio: starts != null ? sr : undefined,
      teamDefenceIndex: defence,
    },
  };
}

/** For acceptance: marginal effect of +5 goals across 30 apps. */
export function marginalGoalsEffect(
  positionA: PositionBucket8,
  positionB: PositionBucket8,
): number {
  const base: PlayerSeasonInputs = {
    appearances: 30,
    starts: 28,
    goals: 2,
    assists: 3,
    teamGoalsAgainstPerGame: 1.1,
    leagueMedianGaPerGame: 1.25,
    teamGoalsForPerGame: 1.6,
  };
  const boosted = { ...base, goals: 7 };
  const a0 = rawContributionScore(positionA, base).score;
  const a1 = rawContributionScore(positionA, boosted).score;
  const b0 = rawContributionScore(positionB, base).score;
  const b1 = rawContributionScore(positionB, boosted).score;
  return a1 - a0 - (b1 - b0);
}