import { describe, expect, it } from "vitest";
import { ovrFromAttributes } from "./position-weights.js";
import { attributesLagOvr, reconcileAttributesToOvr } from "./reconcile-attributes.js";
import type { PlayerAttributes } from "@sportverse/draftballer-types";

const compressed: PlayerAttributes = {
  pac: 49,
  sho: 63,
  pas: 52,
  dri: 59,
  def: 50,
  phy: 50,
};

describe("reconcileAttributesToOvr", () => {
  it("lifts compressed ST face stats to match elite OVR (Kanu-class bug)", () => {
    expect(attributesLagOvr("ST", compressed, 85)).toBe(true);
    const fixed = reconcileAttributesToOvr("ST", compressed, 85);
    const fromAttrs = ovrFromAttributes("ST", fixed);
    expect(Math.abs(fromAttrs - 85)).toBeLessThanOrEqual(2);
    expect(fixed.sho).toBeGreaterThanOrEqual(80);
    expect(fixed.pac).toBeGreaterThan(compressed.pac);
    expect(fixed.def).toBeLessThanOrEqual(55); // ST hard cap preserved
  });

  it("preserves relative shape (shooting stays above defense for ST)", () => {
    const fixed = reconcileAttributesToOvr("ST", compressed, 88);
    expect(fixed.sho).toBeGreaterThan(fixed.def);
    expect(fixed.sho).toBeGreaterThan(fixed.pas);
  });

  it("is near no-op when attrs already match OVR", () => {
    const elite: PlayerAttributes = {
      pac: 84,
      sho: 90,
      pas: 78,
      dri: 86,
      def: 42,
      phy: 82,
    };
    const before = ovrFromAttributes("ST", elite);
    const fixed = reconcileAttributesToOvr("ST", elite, before);
    expect(Math.abs(ovrFromAttributes("ST", fixed) - before)).toBeLessThanOrEqual(1);
    expect(Math.abs(fixed.sho - elite.sho)).toBeLessThanOrEqual(2);
  });

  it("works for CB anchors without breaking role caps", () => {
    const lowDef: PlayerAttributes = {
      pac: 55,
      sho: 40,
      pas: 52,
      dri: 48,
      def: 58,
      phy: 60,
    };
    const fixed = reconcileAttributesToOvr("CB", lowDef, 90);
    expect(ovrFromAttributes("CB", fixed)).toBeGreaterThanOrEqual(88);
    expect(fixed.def).toBeGreaterThanOrEqual(85);
    expect(fixed.sho).toBeLessThanOrEqual(68);
  });

  it("handles every position without throwing", () => {
    const positions = ["ST", "W", "AM", "CM", "DM", "FB", "CB", "GK"] as const;
    for (const pos of positions) {
      const fixed = reconcileAttributesToOvr(pos, compressed, 82);
      expect(ovrFromAttributes(pos, fixed)).toBeGreaterThanOrEqual(80);
    }
  });
});
