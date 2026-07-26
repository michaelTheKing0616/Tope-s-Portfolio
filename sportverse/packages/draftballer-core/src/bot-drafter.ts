import type { DraftDifficulty, FormationSlot, Position, RatedPlayerCard } from "@sportverse/draftballer-types";
import { createRng } from "./rng.js";
import { draftPickAllowedForSlot } from "./squad-rules.js";

export interface BotDraftContext {
  openSlots: FormationSlot[];
  candidates: RatedPlayerCard[];
  pool: RatedPlayerCard[];
  pickedIds: Set<string>;
  difficulty: DraftDifficulty;
  seed: string;
}

function scarcityWeight(position: Position, pool: RatedPlayerCard[], picked: Set<string>): number {
  const remaining = pool.filter((p) => !picked.has(p.playerId) && p.position === position).length;
  if (position === "GK") return remaining <= 3 ? 1.5 : 1;
  if (position === "CB") return remaining <= 8 ? 1.2 : 1;
  return 1;
}

/** VORP-style surplus vs remaining peers at the same position (GDD §6.2 / §6.3). */
export function valueOverReplacement(candidate: RatedPlayerCard, ctx: BotDraftContext): number {
  const pos = candidate.position;
  const peers = ctx.pool.filter((p) => !ctx.pickedIds.has(p.playerId) && p.position === pos);
  const sorted = peers.map((p) => p.ovr).sort((a, b) => b - a);
  // Replacement ≈ 6th-best remaining at position (or worst if shallow).
  const replacement = sorted.length > 5 ? sorted[5]! : sorted[sorted.length - 1] ?? candidate.ovr - 8;
  return candidate.ovr - replacement;
}

/** Softmax over a scored shortlist — favors the best pick, allows upsets (GDD §6.3). */
export function softmaxPickFromShortlist<T extends { score: number }>(
  shortlist: T[],
  rngNext: () => number,
  temperature: number,
): T | null {
  if (!shortlist.length) return null;
  if (shortlist.length === 1) return shortlist[0]!;
  const t = Math.max(0.5, temperature);
  const exps = shortlist.map((row) => Math.exp(row.score / t));
  const sum = exps.reduce((a, b) => a + b, 0);
  let roll = rngNext() * sum;
  for (let i = 0; i < shortlist.length; i++) {
    roll -= exps[i]!;
    if (roll <= 0) return shortlist[i]!;
  }
  return shortlist[0]!;
}

export function botPickPlayer(ctx: BotDraftContext): RatedPlayerCard | null {
  if (!ctx.candidates.length) return null;
  const rng = createRng(`${ctx.seed}:bot`);
  const slot = ctx.openSlots[0];
  const requiredPos = slot?.position;

  const eligible = requiredPos
    ? ctx.candidates.filter((c) => draftPickAllowedForSlot(c, requiredPos, true))
    : ctx.candidates;
  const pool = eligible.length ? eligible : ctx.candidates;

  const needPos = new Set(ctx.openSlots.map((s) => s.position));
  const ranked = pool
    .map((c) => ({
      card: c,
      score:
        valueOverReplacement(c, ctx) * scarcityWeight(c.position, ctx.pool, ctx.pickedIds) +
        (needPos.has(c.position) ? 8 : 0) +
        (c.fameScore ?? 0) * 0.02 +
        (rng.next() * 1.2 - 0.6),
    }))
    .sort((a, b) => b.score - a.score);

  const diff = ctx.difficulty;
  // Hard → cold softmax (almost greedy). Easy → warmer, deeper shortlist.
  const shortN = diff === "easy" ? 8 : diff === "normal" ? 5 : 3;
  const temperature = diff === "easy" ? 6 : diff === "normal" ? 4 : 1.8;
  const shortlist = ranked.slice(0, shortN);
  return softmaxPickFromShortlist(shortlist, () => rng.next(), temperature)?.card ?? null;
}

export function botAutoPickFromPool(
  pool: RatedPlayerCard[],
  roster: string[],
  openPositions: Position[],
  difficulty: DraftDifficulty,
  seed: string,
): RatedPlayerCard | null {
  const pickedIds = new Set(roster);
  const remaining = pool.filter((p) => !pickedIds.has(p.playerId));
  const pos = openPositions[0];
  const candidates = pos
    ? remaining.filter((p) => draftPickAllowedForSlot(p, pos, true))
    : remaining;
  return botPickPlayer({
    openSlots: openPositions.map((position, i) => ({ id: `s${i}`, position })),
    candidates: candidates.length ? candidates : remaining,
    pool,
    pickedIds,
    difficulty,
    seed,
  });
}
