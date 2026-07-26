/**
 * Pick a believable tactical identity for generated rivals from squad shape.
 */

import type { RatedPlayerCard, SimSquadInput, TacticalIdentity } from "@sportverse/draftballer-types";
import type { Rng } from "./rng.js";

function avgAttr(
  players: RatedPlayerCard[],
  key: keyof RatedPlayerCard["attributes"],
): number {
  if (!players.length) return 70;
  return players.reduce((s, p) => s + p.attributes[key], 0) / players.length;
}

export function pickRivalIdentity(squad: SimSquadInput, rng: Rng): TacticalIdentity {
  const players = squad.players;
  const stW = players.filter((p) => p.position === "ST" || p.position === "W").length;
  const creators = players.filter((p) => ["AM", "CM", "DM"].includes(p.position));
  const defenders = players.filter((p) => ["CB", "FB", "GK", "DM"].includes(p.position));
  const pas = avgAttr(creators.length ? creators : players, "pas");
  const pac = avgAttr(players.filter((p) => p.position === "W" || p.position === "ST"), "pac");
  const phy = avgAttr(defenders.length ? defenders : players, "phy");

  const weights: { id: TacticalIdentity; w: number }[] = [
    { id: "balanced", w: 1.2 },
    { id: "possession", w: pas >= 78 ? 1.6 : 0.7 },
    { id: "high_press", w: pac >= 80 && pas >= 74 ? 1.4 : 0.8 },
    { id: "counter", w: stW >= 3 && pac >= 78 ? 1.5 : 0.9 },
    { id: "route_one", w: phy >= 80 ? 1.3 : 0.6 },
  ];

  const total = weights.reduce((s, row) => s + row.w, 0);
  let roll = rng() * total;
  for (const row of weights) {
    roll -= row.w;
    if (roll <= 0) return row.id;
  }
  return "balanced";
}

/** Attach a tactical identity to a generated rival squad. */
export function withRivalIdentity(squad: SimSquadInput, rng: Rng): SimSquadInput & {
  tacticalIdentity: TacticalIdentity;
} {
  return {
    ...squad,
    tacticalIdentity: pickRivalIdentity(squad, rng),
  };
}
