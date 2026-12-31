/**
 * Milestone 1B Phase A artefact builder (untuned ratings, pairwise orderings, baseline report).
 */
import fs from "node:fs";
import path from "node:path";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import {
  assignReviewSplit,
  buildRatingPoolCatalogue,
  buildRatingsFromSnapshot,
  enrichReviewSetWithAnchors,
  expertPriorScoreFromStats,
  generatePairwiseOrderings,
  pairwiseMatchRate,
  writeM1bArtifacts,
  type M1bRatingBundle,
} from "../packages/rating/src/index.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { m1LeagueSeasonIdSet } from "../packages/pipeline/src/build/m1-coverage-2-assemble.js";

const root = draftballerRoot();
const snapId = process.env.DRAFTBALLER_SNAPSHOT_ID ?? "v1-m1-coverage-1-2026-12-29";
if (snapId !== "v1-m1-coverage-1-2026-12-29") {
  throw new Error(`M1B Phase A requires snapshot v1-m1-coverage-1-2026-12-29 (got ${snapId})`);
}

const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
const m1Config = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
) as {
  leagueSeasonCompetitionEditions: Record<string, string>;
  uefaClubEditionByLeagueSeason: Record<string, string>;
};
const leagueSeasonIds = [...m1LeagueSeasonIdSet(root)].sort();
const uefaEditionByLeagueSeason = m1Config.uefaClubEditionByLeagueSeason;

const catalogue = buildRatingPoolCatalogue(bundle, leagueSeasonIds);
const ratingBundle = buildRatingsFromSnapshot(bundle, {
  draftballerRoot: root,
  leagueSeasonIds,
  uefaEditionByLeagueSeason,
});
writeM1bArtifacts(root, catalogue, ratingBundle);

const reviewPath = path.join(root, "data/curated/m1-rating-review-set.json");
const reviewJson = JSON.parse(fs.readFileSync(reviewPath, "utf8")) as {
  players: Array<{
    playerId: string;
    displayName: string;
    clubSeasonId: string;
    leagueId: string;
    leagueSeasonId?: string;
    seasonLabel: string;
    positionBucket: string;
  }>;
};
const displayNames = new Map(reviewJson.players.map((p) => [p.playerId, p.displayName]));
const membersByKey = new Map(
  bundle.clubSeasonMembersCcBySa.map((m) => [`${m.playerId}\0${m.clubSeasonId}`, m]),
);
const recognitionByPlayer = new Map<string, number>();
for (const r of bundle.recognitionRecords ?? []) {
  if (r.playerId) recognitionByPlayer.set(r.playerId, (recognitionByPlayer.get(r.playerId) ?? 0) + 1);
}
let reviewPlayers = reviewJson.players.map((p) => {
  const m = membersByKey.get(`${p.playerId}\0${p.clubSeasonId}`);
  return {
    ...p,
    split: assignReviewSplit(p.playerId),
    expertPriorScore: expertPriorScoreFromStats({
      positionBucket: p.positionBucket,
      appearances: m?.appearances,
      starts: m?.starts,
      goals: m?.goals,
      ageAtSeasonStart: m?.ageAtSeasonStart,
      recognitionCount: recognitionByPlayer.get(p.playerId) ?? 0,
    }),
  };
});
reviewPlayers = enrichReviewSetWithAnchors(reviewPlayers, ratingBundle.ratings, displayNames);

const pairs = generatePairwiseOrderings(reviewPlayers, ratingBundle.ratings);
const csvHeader =
  "pairId,split,higherPlayerId,higherClubSeasonId,lowerPlayerId,lowerClubSeasonId,positionGroupA,positionGroupB,reason";
const csvLines = [
  csvHeader,
  ...pairs.map((p) =>
    [
      p.pairId,
      p.split,
      p.higherPlayerId,
      p.higherClubSeasonId,
      p.lowerPlayerId,
      p.lowerClubSeasonId,
      p.positionGroupA,
      p.positionGroupB,
      `"${p.reason.replace(/"/g, '""')}"`,
    ].join(","),
  ),
];
const csvPath = path.join(root, "data/curated/m1b-expected-pairwise-orderings.csv");
fs.writeFileSync(csvPath, `${csvLines.join("\n")}\n`);

const tuning = pairwiseMatchRate(pairs, ratingBundle.ratings, "tuning");
const held = pairwiseMatchRate(pairs, ratingBundle.ratings, "held-out");
const heldOutCount = reviewPlayers.filter((p) => p.split === "held-out").length;
const tuningCount = reviewPlayers.length - heldOutCount;

function topBottom(bundle: M1bRatingBundle, n: number) {
  const sorted = [...bundle.ratings].sort((a, b) => b.ovr - a.ovr);
  return { top: sorted.slice(0, n), bottom: sorted.slice(-n) };
}
const famousIds = [
  "p-lionel-messi",
  "p-cristiano-ronaldo",
  "p-zinedine-zidane",
  "p-thierry-henry",
  "p-steven-gerrard",
  "p-frank-lampard",
  "p-john-terry",
  "p-petr-cech",
  "p-sergio-aguero",
  "p-harry-kane",
  "p-kevin-de-bruyne",
  "p-virgil-van-dijk",
  "p-ngolo-kante",
  "p-mohamed-salah",
  "p-sadio-mane",
  "p-robert-lewandowski",
  "p-manuel-neuer",
  "p-jan-oblak",
  "p-raheem-sterling",
  "p-miranda-footballer-born-1984",
];
const famous = famousIds.map((id) => {
  const rows = ratingBundle.ratings.filter((r) => r.playerId === id).sort((a, b) => b.ovr - a.ovr);
  return { playerId: id, best: rows[0], count: rows.length };
});

const { top, bottom } = topBottom(ratingBundle, 25);
const summary = `# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: \`${snapId}\`
- Rating version: \`${ratingBundle.ratingVersion}\`
- Review players: ${reviewPlayers.length} (tuning ${tuningCount}, held-out ${heldOutCount})
- Pairwise pairs: ${pairs.length} (CSV: \`data/curated/m1b-expected-pairwise-orderings.csv\`)
- **Do not tune** against these orderings until Tope review.

## Untuned baseline match (engine vs drafted orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | ${tuning.matched} | ${tuning.total} | ${(tuning.pct * 100).toFixed(1)}% |
| Held-out | ${held.matched} | ${held.total} | ${(held.pct * 100).toFixed(1)}% |

Anchors: Oblak, Sterling, Miranda seasons included via \`enrichReviewSetWithAnchors\`.
`;
fs.writeFileSync(path.join(root, "data/curated/m1b-pairwise-orderings-summary.md"), summary);

const baseline = `# M1B Phase A baseline report (untuned)

Generated: ${ratingBundle.generatedAt}

## Spread

- % ratings ≥ 90: ${(ratingBundle.spread.pctAt90Plus * 100).toFixed(2)}%
- % squads with distinct star/starter/backup bands: ${(ratingBundle.spread.pctSquadsWithDistinctBands * 100).toFixed(1)}%

## Pairwise baseline

- Tuning: ${(tuning.pct * 100).toFixed(1)}% (${tuning.matched}/${tuning.total})
- Held-out: ${(held.pct * 100).toFixed(1)}% (${held.matched}/${held.total})

## Top 25 OVR

${top.map((r) => `- ${r.ovr} ${r.playerId} ${r.seasonLabel} ${r.clubSeasonId} (${r.positionBucket})`).join("\n")}

## Bottom 25 OVR

${bottom.map((r) => `- ${r.ovr} ${r.playerId} ${r.seasonLabel} ${r.clubSeasonId} (${r.positionBucket})`).join("\n")}

## Famous names (best club-season in pool)

${famous.map((f) => `- ${f.playerId}: ${f.best ? `${f.best.ovr} (${f.best.seasonLabel})` : "not in pool"} (${f.count} seasons)`).join("\n")}
`;
fs.writeFileSync(path.join(root, "data/curated/m1b-baseline-report.md"), baseline);

console.log(
  JSON.stringify({
    ratings: ratingBundle.ratings.length,
    pairs: pairs.length,
    tuningPct: tuning.pct,
    heldPct: held.pct,
    csvPath: "data/curated/m1b-expected-pairwise-orderings.csv",
  }),
);