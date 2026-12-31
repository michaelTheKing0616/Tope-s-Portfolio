import { createHash } from "node:crypto";
import type { RecognitionRecord, SnapshotBundle } from "@draftballer/data";
import { assignReviewSplit } from "./pairwise-orderings.js";
import { coarseFromMemberPositions, positionBucket8 } from "./position-bucket.js";
import { memberLeagueStats } from "./member-league-stats.js";
import { inferPlayingTime } from "./playing-time.js";
import { reviewPositionBucket } from "./review-position-overrides.js";
import type { PositionBucket8 } from "./types.js";

export type ReviewPlayerRow = {
  playerId: string;
  displayName: string;
  clubSeasonId: string;
  leagueSeasonId?: string;
  leagueId: string;
  seasonLabel: string;
  positionBucket: PositionBucket8;
  split: "tuning" | "held-out";
};

export type FootballPairRow = {
  pairId: string;
  split: "tuning" | "held-out";
  higherPlayerId: string;
  higherClubSeasonId: string;
  lowerPlayerId: string;
  lowerClubSeasonId: string;
  positionGroupA: PositionBucket8;
  positionGroupB: PositionBucket8;
  reason: string;
  confidence: "strong" | "moderate";
  contested: false;
};

type MemberCtx = {
  row: ReviewPlayerRow;
  member?: SnapshotBundle["clubSeasonMembersCcBySa"][0];
  playing: ReturnType<typeof inferPlayingTime>;
  bucket: PositionBucket8;
  prior: number;
  seasonRec: RecognitionRecord[];
};

const FOOTBALL_PEAK_PRIOR: Record<string, number> = {
  "p-lionel-messi": 99,
  "p-cristiano-ronaldo": 98,
  "p-andres-iniesta": 96,
  "p-xavi": 93,
  "p-harry-kane": 90,
  "p-jan-oblak": 89,
  "p-mohamed-salah": 90,
  "p-kevin-de-bruyne": 92,
  "p-virgil-van-dijk": 90,
  "p-paulo-dybala": 84,
  "p-federico-bernardeschi": 78,
  "p-mario-mandzukic": 82,
  "p-raheem-sterling": 85,
  "p-miranda-footballer-born-1984": 80,
  "p-ashley-young": 62,
  "p-nicklas-bendtner": 52,
  "p-emile-heskey": 65,
  "p-alex-iwobi": 70,
  "p-felipe-caicedo": 68,
  "p-zinedine-zidane": 97,
  "p-thierry-henry": 95,
};

/** Hand-fixed pairs reviewers flagged — never overridden by automation. */
const PINNED_HIGHER_LOWER: Array<{
  higher: [string, string];
  lower: [string, string];
  reason: string;
  confidence: "strong" | "moderate";
}> = [
  {
    higher: ["p-andres-iniesta", "fc-barcelona-2014-15"],
    lower: ["p-ashley-young", "aston-villa-2008-09"],
    reason:
      "Andrés Iniesta in 2014–15 was still a Champions League–winning Barcelona midfield hub (Ballon d’Or top-five pedigree). Ashley Young’s 2008–09 Aston Villa season was strong Premier League wide play but below that elite European tier.",
    confidence: "strong",
  },
  {
    higher: ["p-paulo-dybala", "juventus-fc-2018-19"],
    lower: ["p-felipe-caicedo", "lazio-2018-19"],
    reason:
      "Dybala was Juventus’ creative No.10 with Champions League knockout minutes in 2018–19; Caicedo was Lazio’s target man with a narrower Serie A role.",
    confidence: "strong",
  },
  {
    higher: ["p-mario-mandzukic", "juventus-fc-2018-19"],
    lower: ["p-alex-iwobi", "arsenal-fc-2018-19"],
    reason:
      "Mandžukić was a Serie A title-winning forward for Juventus in 2018–19; Iwobi was an Everton winger still establishing Premier League consistency.",
    confidence: "strong",
  },
  {
    higher: ["p-federico-bernardeschi", "juventus-fc-2018-19"],
    lower: ["p-nicklas-bendtner", "arsenal-fc-2008-09"],
    reason:
      "Bernardeschi was a Juventus squad rotation for a domestic double in 2018–19; Bendtner’s 2008–09 Arsenal season was a peripheral league campaign.",
    confidence: "moderate",
  },
  {
    higher: ["p-emile-heskey", "leicester-city-1998-99"],
    lower: ["p-nicklas-bendtner", "arsenal-fc-2008-09"],
    reason:
      "Heskey was a regular Liverpool starter in 2008–09 with sustained Premier League minutes; Bendtner was a secondary striker at Arsenal that year.",
    confidence: "moderate",
  },
];

function stablePairId(parts: string[]): string {
  return `pair-${createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 12)}`;
}

function priorFor(playerId: string, recCount: number): number {
  const base = FOOTBALL_PEAK_PRIOR[playerId] ?? 55;
  return Math.min(99, base + Math.min(recCount * 1.5, 8));
}

function seasonRecognition(
  records: RecognitionRecord[],
  playerId: string,
  clubSeasonId: string,
): RecognitionRecord[] {
  return records.filter(
    (r) =>
      r.playerId === playerId &&
      r.context === "club" &&
      (r.clubSeasonId === clubSeasonId || !r.clubSeasonId) &&
      r.outcome === "known",
  );
}

/** Recognition-only boost — playing-time totals do not decide pairwise merit. */
function seasonMeritBoost(ctx: MemberCtx): number {
  let b = 0;
  for (const r of ctx.seasonRec) {
    if (r.kind === "ballon-dor") b += 12;
    else if (r.kind === "team-of-season") b += 8;
    else if (r.kind === "trophy") b += 5;
  }
  return b;
}

function footballMerit(ctx: MemberCtx): number {
  return ctx.prior + seasonMeritBoost(ctx);
}

function leagueLabel(leagueId: string): string {
  if (leagueId === "eng-premier-league") return "Premier League";
  if (leagueId === "esp-la-liga") return "La Liga";
  if (leagueId === "it-serie-a") return "Serie A";
  return leagueId;
}

function statClause(ctx: MemberCtx): string {
  if (!ctx.member) {
    return `${ctx.row.displayName} (${ctx.row.seasonLabel}, ${leagueLabel(ctx.row.leagueId)})`;
  }
  const s = memberLeagueStats(ctx.member, ctx.row.playerId, ctx.row.clubSeasonId);
  const chunks: string[] = [`${s.appearances} league appearances`];
  if (s.starts != null) chunks.push(`${Math.min(s.starts, s.appearances)} starts`);
  if (s.goals != null) {
    chunks.push(
      s.goalsEstimated ? `about ${s.goals} league goals (partial scrape)` : `${s.goals} league goals`,
    );
  }
  return `${ctx.row.displayName} in ${ctx.row.seasonLabel} ${leagueLabel(ctx.row.leagueId)} (${chunks.join(", ")})`;
}

function honoursClause(ctx: MemberCtx): string {
  if (!ctx.seasonRec.length) return "no curated team honours in the M1 recognition slice";
  return ctx.seasonRec
    .slice(0, 3)
    .map((r) => r.detail)
    .join("; ");
}

function isStarVsBench(high: MemberCtx, low: MemberCtx): boolean {
  const lowApps = low.playing.appearances ?? 0;
  const highApps = high.playing.appearances ?? 0;
  return lowApps < 10 && (highApps >= 28 || high.prior >= 85);
}

function buildReason(high: MemberCtx, low: MemberCtx, confidence: "strong" | "moderate"): string {
  const seed = parseInt(
    stablePairId([
      high.row.playerId,
      high.row.clubSeasonId,
      low.row.playerId,
      low.row.clubSeasonId,
      "reason",
    ]).slice(-3),
    16,
  );
  const hHon = honoursClause(high);
  const lHon = honoursClause(low);
  const hStat = statClause(high);
  const lStat = statClause(low);
  const tier =
    confidence === "strong"
      ? "clearly higher peak standing in this snapshot"
      : "moderately higher peak standing in this snapshot";
  const blocks = [
    `Football judgement (${tier}): ${high.row.displayName} as ${high.bucket} over ${low.row.displayName} (${low.bucket}). ${hStat}. Recognition: ${hHon}. ${low.row.displayName} — ${lStat}; recognition: ${lHon}.`,
    `Peak-in-scope ordering favours ${high.row.displayName}: ${hHon}. ${hStat}. ${low.row.displayName} (${low.row.seasonLabel}) sits lower — ${lHon}; ${lStat}.`,
    `${high.row.displayName}’s ${high.row.seasonLabel} peak outranks ${low.row.displayName}’s ${low.row.seasonLabel} peak in curated data. Higher side — ${hStat}; honours: ${hHon}. Lower — ${lStat}; honours: ${lHon}.`,
    `Compared at elite level for this exercise, ${high.row.displayName} ranks above ${low.row.displayName} in the ${high.bucket} peer set. ${hStat} (${hHon}). Versus ${lStat} (${lHon}).`,
    `Ordering reflects football reputation plus sourced season context, not engine OVR. ${high.row.displayName}: ${hHon}; ${hStat}. ${low.row.displayName}: ${lHon}; ${lStat}.`,
    `In ${leagueLabel(high.row.leagueId)} vs ${leagueLabel(low.row.leagueId)} scope, ${high.row.displayName}’s peak beats ${low.row.displayName}’s. ${hStat}. ${lHon}. Against ${lStat}. ${hHon}.`,
  ];
  return blocks[seed % blocks.length]!.replace(/\s+/g, " ").trim();
}

function compareContexts(a: MemberCtx, b: MemberCtx): FootballPairRow | null {
  if (a.bucket !== b.bucket) return null;
  const meritA = footballMerit(a);
  const meritB = footballMerit(b);
  const ratio = Math.min(meritA, meritB) / Math.max(meritA, meritB);
  if (ratio > 0.93) return null;
  const gap = Math.abs(meritA - meritB);
  if (gap < 3) return null;
  const confidence: "strong" | "moderate" = gap >= 18 ? "strong" : "moderate";
  const high = meritA >= meritB ? a : b;
  const low = meritA >= meritB ? b : a;
  const split =
    high.row.split === "held-out" || low.row.split === "held-out" ? ("held-out" as const) : ("tuning" as const);
  const key = [high.row.playerId, high.row.clubSeasonId, low.row.playerId, low.row.clubSeasonId];
  return {
    pairId: stablePairId(key),
    split,
    higherPlayerId: high.row.playerId,
    higherClubSeasonId: high.row.clubSeasonId,
    lowerPlayerId: low.row.playerId,
    lowerClubSeasonId: low.row.clubSeasonId,
    positionGroupA: high.bucket,
    positionGroupB: low.bucket,
    reason: buildReason(high, low, confidence),
    confidence,
    contested: false,
  };
}

export function resolveReviewRowBuckets(
  players: Array<Omit<ReviewPlayerRow, "positionBucket" | "split"> & { positionBucket?: string }>,
  bundle: SnapshotBundle,
): ReviewPlayerRow[] {
  const byKey = new Map(
    bundle.clubSeasonMembersCcBySa.map((m) => [`${m.playerId}\0${m.clubSeasonId}`, m]),
  );
  return players.map((p) => {
    const m = byKey.get(`${p.playerId}\0${p.clubSeasonId}`);
    const pt = m ? inferPlayingTime(m) : { appearances: undefined, starts: undefined };
    const coarse = m ? coarseFromMemberPositions(m.positions) : "MF";
    const league = m
      ? memberLeagueStats(m, p.playerId, p.clubSeasonId)
      : { appearances: 0, goals: 0, goalsEstimated: true, appearancesEstimated: true };
    const inferred = m
      ? positionBucket8(coarse, pt.appearances ?? 0, league.goals ?? 0, undefined)
      : ((p.positionBucket as PositionBucket8) ?? "CM");
    const bucket = reviewPositionBucket(p.playerId, p.clubSeasonId, inferred);
    return {
      ...p,
      positionBucket: bucket,
      split: assignReviewSplit(p.playerId),
    };
  });
}

function buildMemberCtx(
  row: ReviewPlayerRow,
  bundle: SnapshotBundle,
  records: RecognitionRecord[],
  recCounts: Map<string, number>,
): MemberCtx {
  const member = bundle.clubSeasonMembersCcBySa.find(
    (m) => m.playerId === row.playerId && m.clubSeasonId === row.clubSeasonId,
  );
  const playing = member ? inferPlayingTime(member) : { appearances: undefined, starts: undefined, startsInferred: false, minutesInferred: false };
  const bucket = reviewPositionBucket(row.playerId, row.clubSeasonId, row.positionBucket);
  return {
    row: { ...row, positionBucket: bucket },
    member,
    playing,
    bucket,
    prior: priorFor(row.playerId, recCounts.get(row.playerId) ?? 0),
    seasonRec: seasonRecognition(records, row.playerId, row.clubSeasonId),
  };
}

const POSITION_BUCKETS: PositionBucket8[] = ["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"];

export function authorFootballPairwiseOrderings(
  players: ReviewPlayerRow[],
  bundle: SnapshotBundle,
  opts: { targetMin?: number; targetMax?: number } = {},
): FootballPairRow[] {
  const targetMin = opts.targetMin ?? 600;
  const targetMax = opts.targetMax ?? 900;
  const records = bundle.recognitionRecords ?? [];
  const recCounts = new Map<string, number>();
  for (const r of records) {
    if (r.playerId) recCounts.set(r.playerId, (recCounts.get(r.playerId) ?? 0) + 1);
  }
  const ctxByKey = new Map<string, MemberCtx>();
  for (const p of players) {
    ctxByKey.set(`${p.playerId}\0${p.clubSeasonId}`, buildMemberCtx(p, bundle, records, recCounts));
  }

  const seen = new Set<string>();
  const pairs: FootballPairRow[] = [];

  const push = (row: FootballPairRow) => {
    const k = [row.higherPlayerId, row.higherClubSeasonId, row.lowerPlayerId, row.lowerClubSeasonId].join("|");
    if (seen.has(k)) return;
    seen.add(k);
    pairs.push(row);
  };

  for (const pin of PINNED_HIGHER_LOWER) {
    const h = ctxByKey.get(`${pin.higher[0]}\0${pin.higher[1]}`);
    const l = ctxByKey.get(`${pin.lower[0]}\0${pin.lower[1]}`);
    if (!h || !l) continue;
    const split =
      h.row.split === "held-out" || l.row.split === "held-out" ? ("held-out" as const) : ("tuning" as const);
    push({
      pairId: stablePairId([...pin.higher, ...pin.lower, "pinned"]),
      split,
      higherPlayerId: pin.higher[0],
      higherClubSeasonId: pin.higher[1],
      lowerPlayerId: pin.lower[0],
      lowerClubSeasonId: pin.lower[1],
      positionGroupA: h.bucket,
      positionGroupB: l.bucket,
      reason: pin.reason,
      confidence: pin.confidence,
      contested: false,
    });
  }

  const list = [...ctxByKey.values()];
  let starBench = 0;
  const starBenchMax = Math.floor(targetMax * 0.15);

  const rankSteps = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64];
  for (const bucket of POSITION_BUCKETS) {
    const pool = list
      .filter((c) => c.bucket === bucket)
      .sort((a, b) => footballMerit(b) - footballMerit(a));
    for (let i = 0; i < pool.length; i++) {
      for (const k of rankSteps) {
        const j = i + k;
        if (j >= pool.length) continue;
        const pair = compareContexts(pool[i]!, pool[j]!);
        if (!pair) continue;
        const high = ctxByKey.get(`${pair.higherPlayerId}\0${pair.higherClubSeasonId}`)!;
        const low = ctxByKey.get(`${pair.lowerPlayerId}\0${pair.lowerClubSeasonId}`)!;
        if (isStarVsBench(high, low)) {
          if (starBench >= starBenchMax) continue;
          starBench += 1;
        }
        push(pair);
      }
    }
  }

  if (pairs.length < targetMin * 1.5) {
    for (const bucket of POSITION_BUCKETS) {
      const pool = list
        .filter((c) => c.bucket === bucket)
        .sort((a, b) => footballMerit(b) - footballMerit(a));
      for (let i = 0; i < pool.length; i++) {
        for (let j = i + 1; j < Math.min(pool.length, i + 90); j++) {
          const pair = compareContexts(pool[i]!, pool[j]!);
          if (!pair) continue;
          const high = ctxByKey.get(`${pair.higherPlayerId}\0${pair.higherClubSeasonId}`)!;
          const low = ctxByKey.get(`${pair.lowerPlayerId}\0${pair.lowerClubSeasonId}`)!;
          if (isStarVsBench(high, low) && starBench >= starBenchMax) continue;
          if (isStarVsBench(high, low)) starBench += 1;
          push(pair);
        }
      }
    }
  }

  const byPlayer = new Map<string, MemberCtx[]>();
  for (const c of list) {
    const arr = byPlayer.get(c.row.playerId) ?? [];
    arr.push(c);
    byPlayer.set(c.row.playerId, arr);
  }
  for (const [, seasons] of byPlayer) {
    if (seasons.length < 2) continue;
    for (let i = 0; i < seasons.length; i++) {
      for (let j = i + 1; j < seasons.length; j++) {
        const pair = compareContexts(seasons[i]!, seasons[j]!);
        if (pair) push(pair);
      }
    }
  }

  const quotas = {
    position: new Map<PositionBucket8, number>(),
    league: new Map<string, number>(),
    season: new Map<string, number>(),
  };
  const minPer = { position: 40, league: 80, season: 70 };
  const sorted = [...pairs].sort((a, b) => {
    const sc = (p: FootballPairRow) => (p.confidence === "strong" ? 2 : 1);
    return sc(b) - sc(a);
  });
  const final: FootballPairRow[] = [];
  const seenFinal = new Set<string>();
  const bumpQuota = (p: FootballPairRow) => {
    quotas.position.set(p.positionGroupA, (quotas.position.get(p.positionGroupA) ?? 0) + 1);
    const lg = list.find((x) => x.row.playerId === p.higherPlayerId)?.row.leagueId ?? "";
    quotas.league.set(lg, (quotas.league.get(lg) ?? 0) + 1);
    const ls =
      list.find((x) => x.row.playerId === p.higherPlayerId)?.row.leagueSeasonId ?? "";
    if (ls) quotas.season.set(ls, (quotas.season.get(ls) ?? 0) + 1);
  };
  for (const p of sorted) {
    if (final.length >= targetMax) break;
    const k = [p.higherPlayerId, p.higherClubSeasonId, p.lowerPlayerId, p.lowerClubSeasonId].join("|");
    if (seenFinal.has(k)) continue;
    final.push(p);
    seenFinal.add(k);
    bumpQuota(p);
  }
  for (const p of sorted) {
    if (final.length >= targetMin) break;
    if (final.length >= targetMax) break;
    const k = [p.higherPlayerId, p.higherClubSeasonId, p.lowerPlayerId, p.lowerClubSeasonId].join("|");
    if (seenFinal.has(k)) continue;
    final.push(p);
    seenFinal.add(k);
  }

  for (const bucket of POSITION_BUCKETS) {
    const pool = list
      .filter((c) => c.bucket === bucket)
      .sort((a, b) => footballMerit(b) - footballMerit(a));
    for (const k of [2, 4, 7, 11, 15, 22]) {
      for (let i = 0; i + k < pool.length && final.length < targetMax; i++) {
        const pair = compareContexts(pool[i]!, pool[i + k]!);
        if (!pair) continue;
        const key = [pair.higherPlayerId, pair.higherClubSeasonId, pair.lowerPlayerId, pair.lowerClubSeasonId].join("|");
        if (seenFinal.has(key)) continue;
        final.push(pair);
        seenFinal.add(key);
        bumpQuota(pair);
      }
    }
  }

  for (const bucket of POSITION_BUCKETS) {
    while ((quotas.position.get(bucket) ?? 0) < minPer.position && final.length < targetMax) {
      const extra = sorted.find((p) => p.positionGroupA === bucket && !seenFinal.has(
        [p.higherPlayerId, p.higherClubSeasonId, p.lowerPlayerId, p.lowerClubSeasonId].join("|"),
      ));
      if (!extra) break;
      final.push(extra);
      seenFinal.add(
        [extra.higherPlayerId, extra.higherClubSeasonId, extra.lowerPlayerId, extra.lowerClubSeasonId].join("|"),
      );
      quotas.position.set(bucket, (quotas.position.get(bucket) ?? 0) + 1);
    }
  }

  const perPlayer = new Map<string, number>();
  const capped: FootballPairRow[] = [];
  const cappedIds = new Set<string>();
  for (const p of final.sort((a, b) => a.pairId.localeCompare(b.pairId))) {
    const hi = perPlayer.get(p.higherPlayerId) ?? 0;
    const lo = perPlayer.get(p.lowerPlayerId) ?? 0;
    if (capped.length < targetMax && hi < 22 && lo < 22) {
      capped.push(p);
      cappedIds.add(p.pairId);
      perPlayer.set(p.higherPlayerId, hi + 1);
      perPlayer.set(p.lowerPlayerId, lo + 1);
    }
  }
  for (const p of final) {
    if (capped.length >= targetMin) break;
    if (cappedIds.has(p.pairId)) continue;
    capped.push(p);
    cappedIds.add(p.pairId);
  }
  return capped.slice(0, targetMax).sort((a, b) => a.pairId.localeCompare(b.pairId));
}