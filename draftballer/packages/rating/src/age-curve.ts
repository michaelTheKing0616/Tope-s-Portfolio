import type { PositionBucket8 } from "./types.js";

/**
 * Position-specific peak age prior (years).
 * Based on published career-curve summaries (Dendir, 2006; general outfield peak ~27, GK ~30).
 * Label: UNCALIBRATED — EXPERT PRIOR until fitted on held-out data.
 */
const PEAK_AGE: Record<PositionBucket8, number> = {
  GK: 30,
  CB: 28,
  FB: 27,
  DM: 27,
  CM: 27,
  AM: 26,
  W: 26,
  ST: 27,
};

const WIDTH: Record<PositionBucket8, number> = {
  GK: 6,
  CB: 5,
  FB: 5,
  DM: 5,
  CM: 5,
  AM: 4.5,
  W: 4.5,
  ST: 5,
};

export const AGE_CURVE_REFERENCE =
  "Peak-age Gaussian prior (Dendir 2006-inspired); UNCALIBRATED — EXPERT PRIOR";

export function ageFactorAtSeason(position: PositionBucket8, age?: number): number {
  if (age == null || !Number.isFinite(age)) return 1;
  const peak = PEAK_AGE[position];
  const w = WIDTH[position];
  const z = (age - peak) / w;
  return Math.exp(-0.5 * z * z);
}