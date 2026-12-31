import {
  LSI_SCALING_BASE,
  LSI_SCALING_MAX,
  LSI_SCALING_MIN,
  LSI_SCALING_SLOPE,
  LSI_SHIFT_MAX,
  LSI_SHIFT_MIN,
  LSI_SHIFT_SLOPE,
} from "./constants.js";

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function scalingFactor(lsi: number): number {
  return clamp(LSI_SCALING_BASE + LSI_SCALING_SLOPE * (lsi - 1), LSI_SCALING_MIN, LSI_SCALING_MAX);
}

export function baselineShift(lsi: number): number {
  return clamp(LSI_SHIFT_SLOPE * (lsi - 1), LSI_SHIFT_MIN, LSI_SHIFT_MAX);
}

/** Bridge league-local z to global scale (§3.3 differential bridging). Baseline shift applies on OVR, not on z. */
export function bridgeLeagueZ(leagueZ: number, lsi: number, sensitivity = 1): number {
  const scale = scalingFactor(lsi);
  const effectiveScale = 1 + sensitivity * (scale - 1);
  return leagueZ * effectiveScale;
}

export function withinLeagueZToOvr(z: number): number {
  return clamp(Math.round(50 + 24 * Math.tanh(z / 1.7)), 1, 99);
}

export function applyLeagueAdjustmentToOvr(
  withinLeagueOvr: number,
  leagueZ: number,
  lsi: number,
): { adjustedOvr: number; leagueAdjustmentPoints: number } {
  const bridgedZ = bridgeLeagueZ(leagueZ, lsi);
  const globalOvr = clamp(
    Math.round(withinLeagueZToOvr(bridgedZ) + baselineShift(lsi)),
    1,
    99,
  );
  const leagueAdjustmentPoints = globalOvr - withinLeagueOvr;
  return { adjustedOvr: globalOvr, leagueAdjustmentPoints };
}