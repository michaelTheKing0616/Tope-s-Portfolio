import path from "node:path";
import { describe, expect, it } from "vitest";
import { computeLeagueStrengthIndices } from "./lsi.js";
import {
  applyLeagueAdjustmentToOvr,
  scalingFactor,
  baselineShift,
  withinLeagueZToOvr,
} from "./league-bridging.js";

describe("LSI §3.3 numeric worked example", () => {
  it("matches bounded scaling and shift constants", () => {
    expect(scalingFactor(1.15)).toBeCloseTo(0.98, 2);
    expect(scalingFactor(0)).toBe(0.75);
    expect(baselineShift(1.15)).toBeCloseTo(0.9, 1);
    expect(baselineShift(0.5)).toBe(-3);
  });

  it("identical league z +2.3 yields OVR gap between 3 and 7 (LSI 1.15 vs 0.70)", () => {
    const leagueZ = 2.3;
    const within = withinLeagueZToOvr(leagueZ);
    expect(within).toBeGreaterThanOrEqual(68);
    expect(within).toBeLessThanOrEqual(80);
    const strong = applyLeagueAdjustmentToOvr(within, leagueZ, 1.15).adjustedOvr;
    const weak = applyLeagueAdjustmentToOvr(within, leagueZ, 0.7).adjustedOvr;
    expect(strong).toBeGreaterThan(weak);
    expect(strong - weak).toBeGreaterThanOrEqual(3);
    expect(strong - weak).toBeLessThanOrEqual(7);
  });
});

describe("sparse / disconnected league handling", () => {
  it("sparse fixture count lowers LSI confidence without collapsing LSI toward zero", () => {
    const source = { sourceType: "openfootball", sourceId: "test", licence: "CC0" as const };
    const draftballerRoot =
      process.env.DRAFTBALLER_ROOT ?? path.resolve(import.meta.dirname, "../../..");
    const rows = computeLeagueStrengthIndices(
      draftballerRoot,
      ["fake-sparse-league-2099-00"],
      new Map([["fake-sparse-league-2099-00", "fake"]]),
      new Map([["fake-sparse-league-2099-00", 2099]]),
      new Map(),
      [],
      source,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.matchEquivalents).toBe(0);
    expect(rows[0]!.confidence).toBeLessThanOrEqual(0.35);
    expect(rows[0]!.lsi).toBeGreaterThan(0.5);
    expect(rows[0]!.lsi).toBeLessThan(1.5);
  });
});