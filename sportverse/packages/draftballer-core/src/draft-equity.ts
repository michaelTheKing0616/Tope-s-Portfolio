/**
 * Draft fairness helpers (GDD §6–7) — snake pick equity + daily beat-percentile.
 */

import { createRng } from "./rng.js";

const DAILY_LB_CACHE_KEY = "db_daily_lb_cache";

/** Approximate draft-slot value curve V(k) = V0 · e^(−δk). Higher = earlier pick. */
export function draftSlotValue(pickIndexZeroBased: number, delta = 0.045, v0 = 100): number {
  return v0 * Math.exp(-delta * Math.max(0, pickIndexZeroBased));
}

/**
 * Residual snake-order equity for drafter `seat` in a room of `drafterCount`
 * over `totalPicks` (e.g. 11). Used for UI transparency / future reroll bonuses.
 */
export function snakeSeatEquity(
  seat: number,
  drafterCount: number,
  totalPicks: number,
): number {
  if (drafterCount < 1 || totalPicks < 1) return 0;
  let sum = 0;
  for (let pick = 0; pick < totalPicks; pick++) {
    const round = Math.floor(pick / drafterCount);
    const posInRound = pick % drafterCount;
    const snakeSeat = round % 2 === 0 ? posInRound : drafterCount - 1 - posInRound;
    if (snakeSeat === seat) sum += draftSlotValue(pick);
  }
  return Math.round(sum * 10) / 10;
}

/**
 * "Beat X% of players today" from 1-based rank and field size.
 * Rank 1 of 100 → 99; last place → 0.
 */
export function beatPercentile(rank: number, total: number): number {
  if (!Number.isFinite(rank) || !Number.isFinite(total) || total <= 0 || rank <= 0) return 0;
  return Math.max(0, Math.min(99, Math.round(((total - rank) / total) * 100)));
}

export interface DailyBeatEstimate {
  beatPct: number;
  rank: number;
  total: number;
  /** True when peers came from cache/synthetic prior, not live API rank. */
  estimated: boolean;
}

/** Persist today's leaderboard OVRs for offline beat estimates. */
export function cacheDailyLeaderboardOvrs(day: string, ovrs: number[]): void {
  try {
    localStorage.setItem(
      DAILY_LB_CACHE_KEY,
      JSON.stringify({ day, ovrs: ovrs.filter((n) => Number.isFinite(n)).slice(0, 200) }),
    );
  } catch {
    /* private mode / quota */
  }
}

export function loadCachedDailyLeaderboardOvrs(day: string): number[] {
  try {
    const raw = localStorage.getItem(DAILY_LB_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { day?: string; ovrs?: number[] };
    if (parsed.day !== day || !Array.isArray(parsed.ovrs)) return [];
    return parsed.ovrs.filter((n) => Number.isFinite(n));
  } catch {
    return [];
  }
}

/** Deterministic synthetic field when no live/cache peers exist (same day → same prior). */
export function syntheticDailyField(day: string, n = 48): number[] {
  const rng = createRng(`daily-prior:${day}`);
  const field: number[] = [];
  for (let i = 0; i < n; i++) {
    // Box-Muller-ish via two uniforms — mean ~84, sd ~3.5
    const u1 = Math.max(1e-6, rng.next());
    const u2 = rng.next();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    field.push(Math.max(72, Math.min(94, Math.round(84 + z * 3.5))));
  }
  return field;
}

/**
 * Rank `userOvr` among peers (descending). Ties break toward worse rank.
 */
export function rankAmongOvrs(userOvr: number, peerOvrs: number[]): { rank: number; total: number } {
  const field = [...peerOvrs, userOvr].sort((a, b) => b - a);
  const rank = field.findIndex((o) => o === userOvr) + 1;
  return { rank: rank > 0 ? rank : field.length, total: field.length };
}

/**
 * Offline / fallback "Beat X%" — prefers cached leaderboard, else synthetic prior.
 * Always labelled estimated when not from a live API rank.
 */
export function estimateDailyBeat(
  userOvr: number,
  day: string,
  liveOvrs?: number[],
): DailyBeatEstimate {
  const peers =
    liveOvrs && liveOvrs.length > 0
      ? liveOvrs
      : (() => {
          const cached = loadCachedDailyLeaderboardOvrs(day);
          return cached.length ? cached : syntheticDailyField(day);
        })();
  const { rank, total } = rankAmongOvrs(userOvr, peers);
  return {
    beatPct: beatPercentile(rank, total),
    rank,
    total,
    estimated: true,
  };
}
