import type { LeagueSeasonStrengthIndex } from "./types.js";

export function playerConfidence(input: {
  appearances?: number;
  starts?: number;
  goals?: number;
  ageAtSeasonStart?: number;
  appearanceCoverageRate?: number;
  lsi?: LeagueSeasonStrengthIndex;
}): number {
  let c = 0.35;
  if (input.appearances != null) c += Math.min(0.25, input.appearances / 40);
  if (input.starts != null) c += 0.08;
  if (input.goals != null) c += 0.05;
  if (input.ageAtSeasonStart != null) c += 0.05;
  if (input.appearanceCoverageRate != null) c += input.appearanceCoverageRate * 0.15;
  if (input.lsi) {
    c *= 0.7 + 0.3 * input.lsi.confidence;
    if (input.lsi.matchEquivalents < 30) c = Math.min(c, 0.45);
  }
  return Math.round(Math.min(0.98, c) * 1000) / 1000;
}