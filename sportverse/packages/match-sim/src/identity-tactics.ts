/**
 * Identity × formation interactions + chase formation map (Phase E).
 * Layer-2 only — does not rewrite Dixon–Coles λ/μ.
 */

import type { TacticalIdentity } from "@sportverse/draftballer-types";

export interface IdentityFormationBias {
  /** Extra additive possession bias on top of identityPhaseProfile. */
  possessionBias: number;
  /** Multiplier on chance volume (stacked with identity profile). */
  chanceVolumeMult: number;
  /** Additive set-piece bias. */
  setPieceBias: number;
}

/**
 * Soft interactions: identity preferred shapes get a small Layer-2 nudge.
 * Magnitudes stay tiny so season calibration remains stable.
 */
export function identityFormationBias(
  identity: TacticalIdentity,
  formationId: string,
): IdentityFormationBias {
  const id = formationId.toLowerCase();
  const wide = id.includes("3-4-3") || id.includes("3-5-2") || id.includes("4-3-3") || id.includes("4-2-3-1");
  const narrow = id.includes("5-3-2") || id.includes("5-4-1") || id.includes("4-4-2");
  const midfieldHeavy = id.includes("4-2-3-1") || id.includes("4-3-3") || id.includes("3-5-2");

  switch (identity) {
    case "possession":
      return {
        possessionBias: midfieldHeavy ? 0.03 : wide ? 0.01 : 0,
        chanceVolumeMult: midfieldHeavy ? 1.03 : 1,
        setPieceBias: 0,
      };
    case "high_press":
      return {
        possessionBias: wide ? 0.02 : 0,
        chanceVolumeMult: wide ? 1.04 : 1.01,
        setPieceBias: 0,
      };
    case "counter":
      return {
        possessionBias: narrow ? -0.03 : -0.01,
        chanceVolumeMult: narrow ? 0.97 : 1,
        setPieceBias: 0,
      };
    case "route_one":
      return {
        possessionBias: 0,
        chanceVolumeMult: 0.98,
        setPieceBias: narrow || id.includes("4-4-2") ? 0.02 : 0.01,
      };
    default:
      return { possessionBias: 0, chanceVolumeMult: 1, setPieceBias: 0 };
  }
}

/**
 * When chasing a deficit, switch toward a more aggressive shape for the identity.
 * Falls back to 4-3-3 if already on the chase shape.
 */
export function chaseFormationForIdentity(
  identity: TacticalIdentity,
  currentFormationId: string,
): string {
  const chaseMap: Record<TacticalIdentity, string> = {
    possession: "4-2-3-1",
    high_press: "4-3-3",
    counter: "4-3-3",
    route_one: "4-4-2",
    balanced: "4-3-3",
  };
  const target = chaseMap[identity] ?? "4-3-3";
  if (currentFormationId === target) {
    return target === "4-3-3" ? "3-4-3" : "4-3-3";
  }
  return target;
}
