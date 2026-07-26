import { describe, expect, it } from "vitest";
import { identityPhaseProfile } from "./chance-model.js";
import { buildSquadSynergy, synergySimModifiers } from "./synergy-graph.js";
import { resolveOpenPlayChain } from "./open-play-chain.js";
import type { RatedPlayerCard } from "@sportverse/draftballer-types";
import { createRng } from "./rng.js";

function mockPlayer(
  id: string,
  position: RatedPlayerCard["position"],
  attrs: Partial<RatedPlayerCard["attributes"]>,
): RatedPlayerCard {
  const attributes = { pac: 70, sho: 70, pas: 70, dri: 70, def: 70, phy: 70, ...attrs };
  const ovr = Math.round(
    (attributes.pac + attributes.sho + attributes.pas + attributes.dri + attributes.def + attributes.phy) / 6,
  );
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

describe("Layer-2 chemistry / identity / open-play channels", () => {
  it("counter identities concede possession but boost transition xG", () => {
    const counter = identityPhaseProfile("counter");
    const possession = identityPhaseProfile("possession");
    expect(counter.possessionBias).toBeLessThan(possession.possessionBias);
    expect(counter.transitionXgBonus).toBeGreaterThan(possession.transitionXgBonus);
    expect(counter.chanceVolumeMult).toBeLessThan(1);
  });

  it("route_one leans into set pieces", () => {
    expect(identityPhaseProfile("route_one").setPieceBias).toBeGreaterThan(
      identityPhaseProfile("balanced").setPieceBias,
    );
  });

  it("synergy modifiers stay capped and rise with style links", () => {
    const squad = [
      mockPlayer("creator", "AM", { pas: 90, sho: 70 }),
      mockPlayer("finisher", "ST", { sho: 92, pas: 60 }),
      mockPlayer("cb1", "CB", { def: 88, phy: 85 }),
      mockPlayer("cb2", "CB", { def: 86, phy: 84 }),
    ];
    const synergy = buildSquadSynergy(squad);
    const mods = synergySimModifiers(synergy);
    expect(synergy.score).toBeGreaterThan(0);
    expect(mods.retention).toBeGreaterThan(0);
    expect(mods.retention).toBeLessThanOrEqual(0.08);
    expect(mods.chanceCreation).toBeLessThanOrEqual(0.1);
    expect(mods.chanceQuality).toBeLessThanOrEqual(0.045);
  });

  it("open-play chain never scores without canScore", () => {
    const attackers = [
      mockPlayer("am", "AM", { pas: 88 }),
      mockPlayer("st", "ST", { sho: 90 }),
    ];
    const synergy = buildSquadSynergy(attackers);
    const rng = createRng("chain-noscore");
    const out = resolveOpenPlayChain({
      minute: 44,
      team: "home",
      attackers,
      synergy,
      personas: new Map(),
      scorer: attackers[1]!,
      xg: 0.45,
      canScore: false,
      dueSoon: true,
      retentionAid: 0.05,
      rng,
      goalText: () => "GOAL",
      missText: () => "MISS",
      saveText: () => "SAVE",
    });
    expect(out.scored).toBe(false);
    expect(out.events.some((e) => e.type === "goal")).toBe(false);
  });

  it("open-play chain can convert when slot is due", () => {
    const attackers = [
      mockPlayer("am", "AM", { pas: 88 }),
      mockPlayer("st", "ST", { sho: 90 }),
    ];
    const synergy = buildSquadSynergy(attackers);
    let scored = false;
    for (let i = 0; i < 40; i++) {
      const rng = createRng(`chain-score-${i}`);
      const out = resolveOpenPlayChain({
        minute: 70,
        team: "home",
        attackers,
        synergy,
        personas: new Map(),
        scorer: attackers[1]!,
        xg: 0.5,
        canScore: true,
        dueSoon: true,
        retentionAid: 0.08,
        rng,
        goalText: () => "GOAL",
        missText: () => "MISS",
        saveText: () => "SAVE",
      });
      if (out.scored) {
        scored = true;
        break;
      }
    }
    expect(scored).toBe(true);
  });
});
