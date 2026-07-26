import { describe, expect, it } from "vitest";
import type { RatedPlayerCard, SimSquadInput } from "@sportverse/draftballer-types";
import { DEFAULT_SIM_CONFIG } from "@sportverse/draftballer-types";
import { simulateMatchV2 } from "./sim-engine.js";
import { setSimPartnershipPairs } from "./synergy-graph.js";
import { buildChemistryBrief } from "./chemistry-brief.js";
import { chaseFormationForIdentity, identityFormationBias } from "./identity-tactics.js";
import { pickRivalIdentity } from "./rival-identity.js";
import { createRng } from "./rng.js";

function mockPlayer(
  id: string,
  position: RatedPlayerCard["position"],
  attrs: Partial<RatedPlayerCard["attributes"]>,
  ovr = 80,
): RatedPlayerCard {
  const attributes = { pac: 70, sho: 70, pas: 70, dri: 70, def: 70, phy: 70, ...attrs };
  return {
    playerId: id,
    name: id,
    nationality: "Test",
    position,
    ovr,
    tier: "gold",
    fameScore: 50,
    fameTier: "known",
    attributes,
    confidence: 0.9,
    breakdown: { clubOvrRaw: ovr, intlOvrRaw: ovr, awardBonus: 0, lens: "club_only", blendFactor: 0 },
  };
}

function xi(prefix: string, ovr: number): SimSquadInput {
  const positions: RatedPlayerCard["position"][] = [
    "GK", "CB", "CB", "FB", "FB", "CM", "CM", "AM", "W", "W", "ST",
  ];
  const players = positions.map((pos, i) =>
    mockPlayer(`${prefix}${i}`, pos, { sho: ovr - 5, pas: ovr, def: ovr - 8 }, ovr),
  );
  return {
    name: prefix,
    playerIds: players.map((p) => p.playerId),
    players,
    squadOvr: ovr,
  };
}

describe("chemistry / identity guardrails", () => {
  it("does not change Dixon–Coles target goals when synergy partnerships are injected", () => {
    const home = xi("h", 82);
    const away = xi("a", 78);
    const seed = "chem-guard-1";

    setSimPartnershipPairs([]);
    const cold = simulateMatchV2(home, away, seed, 1, {
      config: { ...DEFAULT_SIM_CONFIG, tacticalIdentityHome: "balanced", tacticalIdentityAway: "balanced" },
    });

    setSimPartnershipPairs([
      { playerAId: "h7", playerBId: "h10", chemistryBonus: 4, label: "Test link" },
      { playerAId: "h5", playerBId: "h6", chemistryBonus: 3, label: "Mid link" },
    ]);
    const hot = simulateMatchV2(home, away, seed, 1, {
      config: { ...DEFAULT_SIM_CONFIG, tacticalIdentityHome: "balanced", tacticalIdentityAway: "balanced" },
    });

    expect(hot.goalRateModel!.targetHomeGoals).toBe(cold.goalRateModel!.targetHomeGoals);
    expect(hot.goalRateModel!.targetAwayGoals).toBe(cold.goalRateModel!.targetAwayGoals);
    expect(hot.goalRateModel!.lambda).toBe(cold.goalRateModel!.lambda);
    expect(hot.goalRateModel!.mu).toBe(cold.goalRateModel!.mu);

    // Cleanup
    setSimPartnershipPairs([]);
  });

  it("buildChemistryBrief exposes sim channels without claiming OVR boosts", () => {
    const squad = [
      mockPlayer("creator", "AM", { pas: 90, sho: 70 }),
      mockPlayer("finisher", "ST", { sho: 92, pas: 60 }),
      mockPlayer("cb1", "CB", { def: 88, phy: 85 }),
      mockPlayer("cb2", "CB", { def: 86, phy: 84 }),
    ];
    const brief = buildChemistryBrief(squad);
    expect(brief.simScore).toBeGreaterThan(0);
    expect(brief.topLinks.length).toBeGreaterThan(0);
    expect(brief.channels.retention).toBeTruthy();
  });

  it("identity×formation bias stays small", () => {
    const bias = identityFormationBias("possession", "4-2-3-1");
    expect(Math.abs(bias.possessionBias)).toBeLessThanOrEqual(0.05);
    expect(bias.chanceVolumeMult).toBeGreaterThan(0.9);
    expect(bias.chanceVolumeMult).toBeLessThan(1.1);
  });

  it("chase formation map is identity-aware", () => {
    expect(chaseFormationForIdentity("possession", "4-4-2")).toBe("4-2-3-1");
    expect(chaseFormationForIdentity("route_one", "4-3-3")).toBe("4-4-2");
    expect(chaseFormationForIdentity("balanced", "4-3-3")).toBe("3-4-3");
  });

  it("pickRivalIdentity returns a valid identity", () => {
    const squad = xi("r", 79);
    const id = pickRivalIdentity(squad, createRng("rival-id"));
    expect(["balanced", "possession", "high_press", "counter", "route_one"]).toContain(id);
  });
});
