import type { PlayerAttributes, Position } from "@sportverse/draftballer-types";
import { applyPositionAttributeCaps, ovrFromAttributes, POSITION_WEIGHTS } from "./position-weights.js";

const ATTR_KEYS: (keyof PlayerAttributes)[] = ["pac", "sho", "pas", "dri", "def", "phy"];

function clampAttr(n: number): number {
  return Math.max(1, Math.min(99, Math.round(n)));
}

/**
 * Rescale face attributes so position-weighted OVR lands near `targetOvr`,
 * while preserving the relative role shape of the source attrs.
 *
 * Required whenever final OVR is floored/overridden (legend anchors, EA/historical
 * floors, professional floors) without a matching attribute set — otherwise cards
 * show e.g. OVR 85 with PAC–PHY stuck in the 50s.
 */
export function reconcileAttributesToOvr(
  position: Position,
  attrs: PlayerAttributes,
  targetOvr: number,
  stats: { goals?: number; appearances?: number }[] = [],
  tolerance = 1,
): PlayerAttributes {
  const target = Math.max(1, Math.min(99, Math.round(targetOvr)));
  let out: PlayerAttributes = { ...attrs };

  for (let iter = 0; iter < 14; iter++) {
    out = applyPositionAttributeCaps(position, out, stats);
    const current = ovrFromAttributes(position, out);
    const gap = target - current;
    if (Math.abs(gap) <= tolerance) return out;

    if (Math.abs(gap) >= 6 && current > 1) {
      const scale = target / current;
      for (const key of ATTR_KEYS) {
        out[key] = clampAttr(out[key] * scale);
      }
      continue;
    }

    const weights = POSITION_WEIGHTS[position] ?? POSITION_WEIGHTS.CM;
    // Skip attrs already sitting on a hard role cap — pushing them wastes gap.
    const caps = positionAttrHardCaps(position);
    let weightSum = 0;
    for (const key of ATTR_KEYS) {
      const cap = caps[key];
      if (cap != null && out[key] >= cap && gap > 0) continue;
      if (out[key] <= 1 && gap < 0) continue;
      if (out[key] >= 99 && gap > 0) continue;
      weightSum += weights[key] ?? 0;
    }
    if (weightSum <= 0) {
      // Fallback: nudge every attr equally.
      for (const key of ATTR_KEYS) out[key] = clampAttr(out[key] + gap);
      continue;
    }
    for (const key of ATTR_KEYS) {
      const cap = caps[key];
      if (cap != null && out[key] >= cap && gap > 0) continue;
      if (out[key] <= 1 && gap < 0) continue;
      if (out[key] >= 99 && gap > 0) continue;
      const share = (weights[key] ?? 0) / weightSum;
      out[key] = clampAttr(out[key] + gap * share * 1.35);
    }
  }

  return applyPositionAttributeCaps(position, out, stats);
}

function positionAttrHardCaps(position: Position): Partial<Record<keyof PlayerAttributes, number>> {
  if (position === "ST") return { def: 55 };
  if (position === "CB") return { sho: 68 };
  if (position === "GK") return { sho: 55, dri: 55, pas: 55 };
  return {};
}

/** True when face-stat weighted OVR is meaningfully below card OVR. */
export function attributesLagOvr(
  position: Position,
  attrs: PlayerAttributes,
  ovr: number,
  lag = 3,
): boolean {
  return ovrFromAttributes(position, attrs) < ovr - lag;
}
