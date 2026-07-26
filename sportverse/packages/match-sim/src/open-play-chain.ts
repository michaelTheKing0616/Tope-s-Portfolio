/**
 * Open-play event chains — Layer 2 narrative.
 * Progression → chance quality → shot outcome, still gated by Dixon–Coles goal slots.
 */

import type { ChanceCause, ExtendedMatchEvent, RatedPlayerCard } from "@sportverse/draftballer-types";
import type { Rng } from "./rng.js";
import type { PlayerMatchPersona } from "./player-traits.js";
import type { SquadSynergy } from "./synergy-graph.js";

export interface OpenPlayChainOutcome {
  events: ExtendedMatchEvent[];
  scored: boolean;
  shotTaken: boolean;
  xg: number;
  scorer: RatedPlayerCard;
  cause: ChanceCause;
}

function pickCreator(
  attackers: RatedPlayerCard[],
  scorer: RatedPlayerCard,
  personas: Map<string, PlayerMatchPersona>,
  rng: Rng,
): RatedPlayerCard {
  const creators = attackers.filter(
    (p) => p.playerId !== scorer.playerId && ["AM", "CM", "W", "FB", "DM"].includes(p.position),
  );
  const pool = creators.length ? creators : attackers.filter((p) => p.playerId !== scorer.playerId);
  if (!pool.length) return scorer;
  const weights = pool.map((p) => {
    const persona = personas.get(p.playerId);
    let w = p.attributes.pas * 1.3 + p.ovr * 0.2;
    if (persona?.traits.includes("creator")) w *= 1.35;
    return w;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i]!;
    if (roll <= 0) return pool[i]!;
  }
  return pool[0]!;
}

function linkedPair(
  a: RatedPlayerCard,
  b: RatedPlayerCard,
  synergy: SquadSynergy,
): boolean {
  return synergy.links.some(
    (l) =>
      l.strength >= 0.65 &&
      ((l.playerAId === a.playerId && l.playerBId === b.playerId) ||
        (l.playerAId === b.playerId && l.playerBId === a.playerId)),
  );
}

/**
 * Resolve a short open-play chain around a pre-sampled hidden xG.
 * Conversion only when `canScore` / `dueSoon` allow — L1 score script stays king.
 */
export function resolveOpenPlayChain(opts: {
  minute: number;
  team: "home" | "away";
  attackers: RatedPlayerCard[];
  synergy: SquadSynergy;
  personas: Map<string, PlayerMatchPersona>;
  scorer: RatedPlayerCard;
  xg: number;
  canScore: boolean;
  dueSoon: boolean;
  /** Soft chemistry aid for keeping the move alive (0–0.1). */
  retentionAid: number;
  /** Causal tag for structured summaries. */
  cause?: ChanceCause;
  rng: Rng;
  goalText: (scorer: RatedPlayerCard, minute: number, xg: number) => string;
  missText: (scorer: RatedPlayerCard, minute: number, xg: number, big: boolean) => string;
  saveText: (scorer: RatedPlayerCard, minute: number, xg: number, big: boolean) => string;
}): OpenPlayChainOutcome {
  const events: ExtendedMatchEvent[] = [];
  const { minute, team, scorer, xg, rng } = opts;
  const cause: ChanceCause = opts.cause ?? "build_up";
  const big = xg >= 0.32;
  const creator = pickCreator(opts.attackers, scorer, opts.personas, rng);
  const linked = linkedPair(creator, scorer, opts.synergy);

  // 1) Build-up / progression — chemistry helps retention; counters skip straight to threat.
  const progressP = Math.min(0.94, 0.62 + opts.retentionAid * 1.4 + (linked ? 0.12 : 0));
  if (!opts.dueSoon && rng() > progressP) {
    events.push({
      minute,
      type: "chance_missed",
      team,
      playerName: creator.name,
      xg: Math.max(0.04, xg * 0.35),
      cause,
      text: `${minute}' Move breaks down — ${creator.name}'s progressive pass is cut out.`,
    });
    return { events, scored: false, shotTaken: false, xg: Math.max(0.04, xg * 0.35), scorer, cause };
  }

  // 2) Combination / arrival line — only when it adds a real story beat.
  if (linked && creator.playerId !== scorer.playerId && rng() < 0.7) {
    events.push({
      minute,
      type: "synergy",
      team,
      playerName: creator.name,
      xg,
      cause,
      text: `${minute}' ${creator.name.split(" ").pop()} finds ${scorer.name.split(" ").pop()} — the link clicks.`,
    });
  } else if (big) {
    events.push({
      minute,
      type: "big_chance",
      team,
      playerName: scorer.name,
      xg,
      cause,
      text: `${minute}' Great chance developing — ${scorer.name} arrives in the box!`,
    });
  }

  // 3) Shot decision
  const shotProb = opts.dueSoon ? 0.97 : Math.min(0.96, 0.38 + xg * 1.05);
  if (rng() > shotProb) {
    events.push({
      minute,
      type: big ? "big_chance" : "chance_missed",
      team,
      playerName: scorer.name,
      xg,
      cause,
      text: opts.missText(scorer, minute, xg, big),
    });
    return { events, scored: false, shotTaken: false, xg, scorer, cause };
  }

  // 4) Convert or deny — still slot-gated
  const convertP = opts.dueSoon
    ? Math.min(0.98, 0.72 + xg * 0.35)
    : opts.canScore && big
      ? xg * 0.55
      : 0;

  if (opts.canScore && rng() < convertP) {
    events.push({
      minute,
      type: "goal",
      team,
      playerName: scorer.name,
      xg,
      cause,
      text: opts.goalText(scorer, minute, xg),
    });
    return { events, scored: true, shotTaken: true, xg, scorer, cause };
  }

  events.push({
    minute,
    type: big ? "big_chance" : "shot_saved",
    team,
    playerName: scorer.name,
    xg,
    cause,
    text: big
      ? opts.missText(scorer, minute, xg, true)
      : opts.saveText(scorer, minute, xg, false),
  });
  return { events, scored: false, shotTaken: true, xg, scorer, cause };
}
