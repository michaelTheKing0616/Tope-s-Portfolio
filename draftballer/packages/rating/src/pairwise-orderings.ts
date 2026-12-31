import { createHash } from "node:crypto";
import { expertPriorScoreFromStats } from "./expert-prior.js";
import type { ClubPlayerSeasonRating } from "./types.js";

export type ReviewPlayerRow = {
  playerId: string;
  displayName: string;
  clubSeasonId: string;
  leagueSeasonId?: string;
  leagueId: string;
  seasonLabel: string;
  positionBucket: string;
  split: "tuning" | "held-out";
  /** Expert-draft prior (independent of untuned engine OVR). */
  expertPriorScore: number;
};

export type PairwiseOrderingRow = {
  pairId: string;
  split: "tuning" | "held-out";
  higherPlayerId: string;
  higherClubSeasonId: string;
  lowerPlayerId: string;
  lowerClubSeasonId: string;
  positionGroupA: string;
  positionGroupB: string;
  reason: string;
  contested?: boolean;
};

function stableHash(s: string): number {
  const h = createHash("sha256").update(s).digest();
  return h.readUInt32BE(0);
}

export function assignReviewSplit(playerId: string): "tuning" | "held-out" {
  return stableHash(`m1b-split-v1:${playerId}`) % 3 === 0 ? "held-out" : "tuning";
}

const ANCHOR_PLAYERS: Array<{ playerId: string; note: string }> = [
  { playerId: "p-jan-oblak", note: "prime Oblak seasons" },
  { playerId: "p-raheem-sterling", note: "prime Sterling seasons" },
  { playerId: "p-miranda-footballer-born-1984", note: "prime Miranda seasons" },
];

export function enrichReviewSetWithAnchors(
  players: ReviewPlayerRow[],
  ratings: ClubPlayerSeasonRating[],
  displayNames: Map<string, string>,
): ReviewPlayerRow[] {
  const have = new Set(players.map((p) => `${p.playerId}\0${p.clubSeasonId}`));
  const out = [...players];
  for (const anchor of ANCHOR_PLAYERS) {
    const seasons = ratings
      .filter((r) => r.playerId === anchor.playerId)
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 3);
    for (const r of seasons) {
      const key = `${r.playerId}\0${r.clubSeasonId}`;
      if (have.has(key)) continue;
      have.add(key);
      out.push({
        playerId: r.playerId,
        displayName: displayNames.get(r.playerId) ?? r.playerId,
        clubSeasonId: r.clubSeasonId,
        leagueSeasonId: r.leagueSeasonId,
        leagueId: r.leagueId,
        seasonLabel: r.seasonLabel,
        positionBucket: r.positionBucket,
        split: assignReviewSplit(r.playerId),
        expertPriorScore: expertPriorScoreFromStats({
          positionBucket: r.positionBucket,
          appearances: r.explanation.playingTime.appearances,
          starts: r.explanation.playingTime.starts,
          goals:
            r.explanation.output.goalsPerApp != null && r.explanation.playingTime.appearances
              ? r.explanation.output.goalsPerApp * r.explanation.playingTime.appearances
              : undefined,
          ageAtSeasonStart: r.explanation.age.ageAtSeasonStart,
          recognitionCount: r.explanation.recognition.lines.length,
        }),
      });
    }
  }
  return out;
}

function ratingKey(ratings: Map<string, number>, playerId: string, clubSeasonId: string): number | undefined {
  return ratings.get(`${playerId}\0${clubSeasonId}`);
}

export function generatePairwiseOrderings(
  players: ReviewPlayerRow[],
  ratings: ClubPlayerSeasonRating[],
  targetMin = 600,
  targetMax = 900,
): PairwiseOrderingRow[] {
  const ovrMap = new Map<string, number>();
  for (const r of ratings) {
    ovrMap.set(`${r.playerId}\0${r.clubSeasonId}`, r.ovr);
  }
  const pairs: PairwiseOrderingRow[] = [];
  const seen = new Set<string>();

  const addPair = (a: ReviewPlayerRow, b: ReviewPlayerRow, reason: string) => {
    if (ratingKey(ovrMap, a.playerId, a.clubSeasonId) == null) return;
    if (ratingKey(ovrMap, b.playerId, b.clubSeasonId) == null) return;
    if (a.expertPriorScore === b.expertPriorScore) return;
    const split =
      a.split === "held-out" || b.split === "held-out" ? ("held-out" as const) : ("tuning" as const);
    const high = a.expertPriorScore >= b.expertPriorScore ? a : b;
    const low = high === a ? b : a;
    const key = [high.playerId, high.clubSeasonId, low.playerId, low.clubSeasonId].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push({
      pairId: `pair-${stableHash(key).toString(16)}`,
      split,
      higherPlayerId: high.playerId,
      higherClubSeasonId: high.clubSeasonId,
      lowerPlayerId: low.playerId,
      lowerClubSeasonId: low.clubSeasonId,
      positionGroupA: high.positionBucket,
      positionGroupB: low.positionBucket,
      reason,
    });
  };

  const byPos = new Map<string, ReviewPlayerRow[]>();
  const byPlayer = new Map<string, ReviewPlayerRow[]>();
  for (const p of players) {
    const bp = byPos.get(p.positionBucket) ?? [];
    bp.push(p);
    byPos.set(p.positionBucket, bp);
    const bpl = byPlayer.get(p.playerId) ?? [];
    bpl.push(p);
    byPlayer.set(p.playerId, bpl);
  }

  for (const [pid, seasons] of byPlayer) {
    if (seasons.length < 2) continue;
    const sorted = [...seasons].sort((x, y) => y.expertPriorScore - x.expertPriorScore);
    for (let i = 0; i < sorted.length - 1; i++) {
      addPair(
        sorted[i]!,
        sorted[i + 1]!,
        `Same player (${pid}) — stronger season had more playing time and output at peak age`,
      );
    }
  }

  for (const [, group] of byPos) {
    const sorted = [...group].sort((a, b) => b.expertPriorScore - a.expertPriorScore);
    for (let i = 0; i < sorted.length - 1 && pairs.length < targetMax; i++) {
      const a = sorted[i]!;
      const b = sorted[i + 1]!;
      addPair(a, b, `Same position (${a.positionBucket}) — higher minute-share and role output in league season`);
    }
    for (let i = 0; i < sorted.length && pairs.length < targetMax; i += 2) {
      for (let j = i + 3; j < Math.min(sorted.length, i + 12) && pairs.length < targetMax; j++) {
        addPair(sorted[i]!, sorted[j]!, `Within ${sorted[i]!.positionBucket} — clearer starter vs squad contributor`);
      }
    }
  }

  const leagues = [...new Set(players.map((p) => p.leagueId))];
  for (let li = 0; li < leagues.length && pairs.length < targetMax; li++) {
    for (let lj = li + 1; lj < leagues.length; lj++) {
      const la = leagues[li]!;
      const lb = leagues[lj]!;
      const ga = players.filter((p) => p.leagueId === la);
      const gb = players.filter((p) => p.leagueId === lb);
      for (let k = 0; k < 40 && pairs.length < targetMax; k++) {
        const a = ga[stableHash(`${la}${k}`) % Math.max(ga.length, 1)]!;
        const b = gb[stableHash(`${lb}${k}`) % Math.max(gb.length, 1)]!;
        if (!a || !b || a.positionBucket !== b.positionBucket) continue;
        addPair(a, b, `Cross-league ${a.positionBucket}: stronger season output after league-normalisation`);
      }
    }
  }

  for (let i = 0; i < players.length && pairs.length < targetMax; i++) {
    for (let j = i + 1; j < Math.min(players.length, i + 30) && pairs.length < targetMax; j++) {
      addPair(
        players[i]!,
        players[j]!,
        players[i]!.positionBucket === players[j]!.positionBucket
          ? "Same role — expert prior favours higher minute-share and season output"
          : "Comparable careers — expert prior orders by role production and age",
      );
    }
  }

  for (let attempt = 0; pairs.length < targetMin && attempt < targetMin * 8; attempt++) {
    const i = stableHash(`fill-${attempt}`) % players.length;
    const j = stableHash(`fillb-${attempt}`) % players.length;
    if (i === j) continue;
    const a = players[i]!;
    const b = players[j]!;
    const before = pairs.length;
    addPair(a, b, "Expert prior ordering — minutes, output and team context in rated seasons");
    if (pairs.length === before && attempt > targetMin) break;
  }

  return pairs.slice(0, targetMax).sort((a, b) => a.pairId.localeCompare(b.pairId));
}

export function pairwiseMatchRate(
  pairs: PairwiseOrderingRow[],
  ratings: ClubPlayerSeasonRating[],
  split?: "tuning" | "held-out",
): { matched: number; total: number; pct: number } {
  const ovrMap = new Map<string, number>();
  for (const r of ratings) {
    ovrMap.set(`${r.playerId}\0${r.clubSeasonId}`, r.ovr);
  }
  const scoring = pairs.filter((p) => !p.contested);
  const subset = split ? scoring.filter((p) => p.split === split) : scoring;
  let matched = 0;
  for (const p of subset) {
    const hi = ovrMap.get(`${p.higherPlayerId}\0${p.higherClubSeasonId}`);
    const lo = ovrMap.get(`${p.lowerPlayerId}\0${p.lowerClubSeasonId}`);
    if (hi == null || lo == null) continue;
    if (hi >= lo) matched += 1;
  }
  const total = subset.length;
  return { matched, total, pct: total ? matched / total : 0 };
}