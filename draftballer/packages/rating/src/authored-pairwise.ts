import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { ClubPlayerSeasonRating } from "./types.js";
import type { PositionBucket8 } from "./types.js";
import { splitMixStats } from "./pairwise-split.js";
import {
  isContestableReasonText,
  isTemplateReasonText,
  reasonSkeleton,
  validateReasonNamesForPair,
} from "./pairwise-reason-names.js";

export type AuthoredPairLine = {
  higherPlayerId: string;
  higherClubSeasonId: string;
  lowerPlayerId: string;
  lowerClubSeasonId: string;
  positionGroup: PositionBucket8;
  confidence: "strong" | "moderate";
  contested: boolean;
  split: "tuning" | "held-out";
  reason: string;
};

const POSITION_BUCKETS: PositionBucket8[] = ["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"];
const LEAGUE_IDS = ["eng-premier-league", "esp-la-liga", "it-serie-a"] as const;
const MIN_PER_BUCKET = 35;
const MIN_PER_LEAGUE = 70;
const MIN_HELD_OUT_RATIO = 0.28;
const MAX_HELD_OUT_RATIO = 0.38;

export type AuthoredValidation = {
  ok: boolean;
  errors: string[];
  pairs: AuthoredPairLine[];
  stats: ReturnType<typeof splitMixStats> & { total: number; leagues: Record<string, number>; seasons: Record<string, number> };
};

function stablePairId(parts: string[]): string {
  return `pair-${createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 12)}`;
}

export function loadAuthoredPairwiseDir(dir: string): AuthoredPairLine[] {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".jsonl"))
    .sort();
  const pairs: AuthoredPairLine[] = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const row = JSON.parse(t) as AuthoredPairLine;
      pairs.push(row);
    }
  }
  return pairs;
}

export type ReasonAlignmentReport = {
  aligned: number;
  total: number;
  contestedExcluded: number;
  failures: Array<{ pairKey: string; missing: string[] }>;
};

export function validateAuthoredReasonAlignment(
  pairs: AuthoredPairLine[],
  namesByPlayerId: Map<string, string>,
): ReasonAlignmentReport {
  let aligned = 0;
  let contestedExcluded = 0;
  const failures: ReasonAlignmentReport["failures"] = [];
  for (const p of pairs) {
    if (p.contested) {
      contestedExcluded++;
      continue;
    }
    const pairKey = [p.higherPlayerId, p.higherClubSeasonId, p.lowerPlayerId, p.lowerClubSeasonId].join(
      "|",
    );
    if (isContestableReasonText(p.reason)) {
      failures.push({ pairKey, missing: ["contestable-text"] });
      continue;
    }
    if (isTemplateReasonText(p.reason)) {
      failures.push({ pairKey, missing: ["template-reason"] });
      continue;
    }
    const check = validateReasonNamesForPair(
      p.reason,
      p.higherPlayerId,
      p.lowerPlayerId,
      namesByPlayerId,
    );
    if (check.ok) aligned += 1;
    else failures.push({ pairKey, missing: check.missing });
  }
  const skeletons = new Map<string, string[]>();
  for (const p of pairs) {
    if (p.contested) continue;
    const pairKey = [p.higherPlayerId, p.higherClubSeasonId, p.lowerPlayerId, p.lowerClubSeasonId].join(
      "|",
    );
    const sk = reasonSkeleton(p.reason, p.higherPlayerId, p.lowerPlayerId, namesByPlayerId);
    const arr = skeletons.get(sk) ?? [];
    arr.push(pairKey);
    skeletons.set(sk, arr);
  }
  for (const [sk, keys] of skeletons) {
    if (sk && keys.length > 1) {
      for (const pairKey of keys) failures.push({ pairKey, missing: ["repeated-reason"] });
      aligned = Math.max(0, aligned - keys.length);
    }
  }
  const scored = pairs.filter((p) => !p.contested).length;
  return { aligned, total: scored, contestedExcluded, failures };
}

export function validateAuthoredPairwise(
  pairs: AuthoredPairLine[],
  ratings: ClubPlayerSeasonRating[],
  namesByPlayerId?: Map<string, string>,
): AuthoredValidation {
  const errors: string[] = [];
  const pool = new Set(ratings.map((r) => `${r.playerId}\0${r.clubSeasonId}`));
  const ratingByKey = new Map(ratings.map((r) => [`${r.playerId}\0${r.clubSeasonId}`, r]));
  const seen = new Set<string>();

  if (pairs.length < 600 || pairs.length > 900) {
    errors.push(`pair count ${pairs.length} outside 600–900`);
  }

  const bucketCounts = new Map<string, number>();
  const leagueCounts = new Map<string, number>();
  const seasonCounts = new Map<string, number>();
  const splitRows: Array<{ split: "tuning" | "held-out"; positionBucket: string }> = [];

  for (const p of pairs) {
    const k = [p.higherPlayerId, p.higherClubSeasonId, p.lowerPlayerId, p.lowerClubSeasonId].join("|");
    if (seen.has(k)) errors.push(`duplicate pair ${k}`);
    seen.add(k);
    if (!pool.has(`${p.higherPlayerId}\0${p.higherClubSeasonId}`)) {
      errors.push(`higher not in pool: ${p.higherPlayerId} ${p.higherClubSeasonId}`);
    }
    if (!pool.has(`${p.lowerPlayerId}\0${p.lowerClubSeasonId}`)) {
      errors.push(`lower not in pool: ${p.lowerPlayerId} ${p.lowerClubSeasonId}`);
    }
    if (!p.reason || p.reason.length < 24) errors.push(`reason too short: ${k}`);
    if (/Football judgement \(clearly higher/i.test(p.reason)) {
      errors.push(`template-like reason: ${k}`);
    }
    if (isContestableReasonText(p.reason) && !p.contested) {
      errors.push(`contestable reason text requires drop or contested=true: ${k}`);
    }
    if (isTemplateReasonText(p.reason)) {
      errors.push(`template reason: ${k}`);
    }
    if (namesByPlayerId && !p.contested) {
      const check = validateReasonNamesForPair(
        p.reason,
        p.higherPlayerId,
        p.lowerPlayerId,
        namesByPlayerId,
      );
      if (!check.ok) errors.push(`reason missing player names (${check.missing.join(", ")}): ${k}`);
    }
    const hi = ratingByKey.get(`${p.higherPlayerId}\0${p.higherClubSeasonId}`);
    void ratingByKey.get(`${p.lowerPlayerId}\0${p.lowerClubSeasonId}`);
    const bucket = p.positionGroup ?? hi?.positionBucket ?? "CM";
    if (!POSITION_BUCKETS.includes(bucket as PositionBucket8)) {
      errors.push(`bad bucket ${bucket}`);
    }
    bucketCounts.set(bucket, (bucketCounts.get(bucket) ?? 0) + 1);
    splitRows.push({ split: p.split, positionBucket: bucket });
    if (hi) {
      leagueCounts.set(hi.leagueId, (leagueCounts.get(hi.leagueId) ?? 0) + 1);
      seasonCounts.set(hi.leagueSeasonId, (seasonCounts.get(hi.leagueSeasonId) ?? 0) + 1);
    }
  }

  for (const b of POSITION_BUCKETS) {
    if ((bucketCounts.get(b) ?? 0) < MIN_PER_BUCKET) {
      errors.push(`position ${b} has ${bucketCounts.get(b) ?? 0} < ${MIN_PER_BUCKET}`);
    }
  }
  for (const lg of LEAGUE_IDS) {
    if ((leagueCounts.get(lg) ?? 0) < MIN_PER_LEAGUE) {
      errors.push(`league ${lg} has ${leagueCounts.get(lg) ?? 0} < ${MIN_PER_LEAGUE}`);
    }
  }
  if (namesByPlayerId) {
    const skeletons = new Map<string, number>();
    for (const p of pairs) {
      if (p.contested) continue;
      const sk = reasonSkeleton(p.reason, p.higherPlayerId, p.lowerPlayerId, namesByPlayerId);
      skeletons.set(sk, (skeletons.get(sk) ?? 0) + 1);
    }
    for (const [sk, n] of skeletons) {
      if (sk && n > 1) errors.push(`reason repeated across ${n} pairs beyond player names`);
    }
  }

  const mix = splitMixStats(splitRows);
  const heldRatio = mix.heldOut / Math.max(pairs.length, 1);
  if (heldRatio < MIN_HELD_OUT_RATIO || heldRatio > MAX_HELD_OUT_RATIO) {
    errors.push(`held-out ratio ${heldRatio.toFixed(3)} outside [${MIN_HELD_OUT_RATIO}, ${MAX_HELD_OUT_RATIO}]`);
  }

  return {
    ok: errors.length === 0,
    errors,
    pairs,
    stats: {
      ...mix,
      total: pairs.length,
      leagues: Object.fromEntries(leagueCounts),
      seasons: Object.fromEntries(seasonCounts),
    },
  };
}

export function authoredPairsToCsvRows(pairs: AuthoredPairLine[]): Array<{
  pairId: string;
  split: "tuning" | "held-out";
  higherPlayerId: string;
  higherClubSeasonId: string;
  lowerPlayerId: string;
  lowerClubSeasonId: string;
  positionGroupA: string;
  positionGroupB: string;
  confidence: "strong" | "moderate";
  contested: boolean;
  reason: string;
}> {
  return pairs.map((p) => ({
    pairId: stablePairId([
      p.higherPlayerId,
      p.higherClubSeasonId,
      p.lowerPlayerId,
      p.lowerClubSeasonId,
    ]),
    split: p.split,
    higherPlayerId: p.higherPlayerId,
    higherClubSeasonId: p.higherClubSeasonId,
    lowerPlayerId: p.lowerPlayerId,
    lowerClubSeasonId: p.lowerClubSeasonId,
    positionGroupA: p.positionGroup,
    positionGroupB: p.positionGroup,
    confidence: p.confidence,
    contested: p.contested,
    reason: p.reason,
  }));
}