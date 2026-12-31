import type { PositionBucket8 } from "./types.js";

/** Coarse Wikipedia squad roles → eight position models (heuristic split). */
export function positionBucket8(
  coarse: string,
  apps: number,
  goals: number,
  assists?: number,
): PositionBucket8 {
  const c = coarse.trim().toUpperCase();
  const gpg = apps > 0 ? goals / apps : 0;
  const apg = apps > 0 && assists != null ? assists / apps : 0;
  if (c === "GK" || /GOAL/.test(c)) return "GK";
  if (c === "FW" || /FOR|STRI|ATT/.test(c)) {
    return gpg >= 0.28 || (apps >= 8 && gpg >= 0.18) ? "ST" : "W";
  }
  if (c === "DF" || /DEF|BACK/.test(c)) {
    return gpg >= 0.06 || apg >= 0.08 ? "FB" : "CB";
  }
  if (c === "MF" || /MID/.test(c)) {
    if (gpg >= 0.22 || apg >= 0.15) return "AM";
    if (gpg <= 0.04 && apg <= 0.06) return "DM";
    return "CM";
  }
  return "CM";
}

export function coarseFromMemberPositions(positions: string[]): string {
  const p = positions[0]?.trim().toUpperCase() ?? "unknown";
  return p;
}