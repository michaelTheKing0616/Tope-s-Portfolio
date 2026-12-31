import { MAX_PCT_AT_90_PLUS, MAX_PCT_SAME_INTEGER_IN_SQUAD, MIN_SQUAD_SIZE_FOR_SPREAD_CHECK } from "./constants.js";
import type { RatingBand } from "./types.js";

export function bandFromOvr(ovr: number, squadOvrs?: number[]): RatingBand {
  if (squadOvrs && squadOvrs.length >= 5) {
    const sorted = [...squadOvrs].sort((a, b) => b - a);
    const top = sorted[Math.floor(sorted.length * 0.15)] ?? sorted[0]!;
    const mid = sorted[Math.floor(sorted.length * 0.55)] ?? sorted[Math.floor(sorted.length / 2)]!;
    if (ovr >= top) return "star";
    if (ovr >= mid) return "starter";
    if (ovr >= mid - 8) return "backup";
    return "fringe";
  }
  if (ovr >= 84) return "star";
  if (ovr >= 73) return "starter";
  if (ovr >= 62) return "backup";
  return "fringe";
}

export type SpreadReport = {
  pctAt90Plus: number;
  pctSquadsWithDistinctBands: number;
  pctSquadsClumpedInteger: number;
  byPosition: Record<string, { count: number; mean: number; p90: number }>;
  byLeague: Record<string, { count: number; mean: number }>;
  byEra: Record<string, { count: number; mean: number }>;
};

export function computeSpreadReport(
  ratings: Array<{ ovr: number; positionBucket: string; leagueId: string; era: string; clubSeasonId: string }>,
): SpreadReport {
  const n = ratings.length;
  const pctAt90Plus = n ? ratings.filter((r) => r.ovr >= 90).length / n : 0;
  const byClub = new Map<string, number[]>();
  for (const r of ratings) {
    const arr = byClub.get(r.clubSeasonId) ?? [];
    arr.push(r.ovr);
    byClub.set(r.clubSeasonId, arr);
  }
  let squadsOk = 0;
  let squadsTotal = 0;
  let squadsClumped = 0;
  for (const [, ovrs] of byClub) {
    if (ovrs.length < MIN_SQUAD_SIZE_FOR_SPREAD_CHECK) continue;
    squadsTotal += 1;
    const bands = new Set(ovrs.map((o) => bandFromOvr(o, ovrs)));
    if (bands.size >= 3) squadsOk += 1;
    const freq = new Map<number, number>();
    for (const o of ovrs) freq.set(o, (freq.get(o) ?? 0) + 1);
    const maxFrac = Math.max(...freq.values()) / ovrs.length;
    if (maxFrac > MAX_PCT_SAME_INTEGER_IN_SQUAD) squadsClumped += 1;
  }
  const bucketStats = (keyFn: (r: (typeof ratings)[0]) => string, withP90: boolean) => {
    const m = new Map<string, number[]>();
    for (const r of ratings) {
      const k = keyFn(r);
      const a = m.get(k) ?? [];
      a.push(r.ovr);
      m.set(k, a);
    }
    const out: Record<string, { count: number; mean: number; p90?: number }> = {};
    for (const [k, vals] of m) {
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const entry: { count: number; mean: number; p90?: number } = {
        count: vals.length,
        mean: Math.round(mean * 10) / 10,
      };
      if (withP90) {
        const sorted = [...vals].sort((a, b) => a - b);
        entry.p90 = sorted[Math.floor(sorted.length * 0.9)] ?? sorted.at(-1)!;
      }
      out[k] = entry;
    }
    return out;
  };
  return {
    pctAt90Plus,
    pctSquadsWithDistinctBands: squadsTotal ? squadsOk / squadsTotal : 0,
    pctSquadsClumpedInteger: squadsTotal ? squadsClumped / squadsTotal : 0,
    byPosition: bucketStats((r) => r.positionBucket, true) as SpreadReport["byPosition"],
    byLeague: bucketStats((r) => r.leagueId, false) as SpreadReport["byLeague"],
    byEra: bucketStats((r) => r.era, false) as SpreadReport["byEra"],
  };
}

export function spreadConstraintsMet(report: SpreadReport): boolean {
  return (
    report.pctAt90Plus <= MAX_PCT_AT_90_PLUS + 0.005 &&
    report.pctSquadsWithDistinctBands >= 0.9 - 0.02 &&
    report.pctSquadsClumpedInteger <= 0
  );
}