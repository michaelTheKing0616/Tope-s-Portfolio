/**
 * Milestone 1B Phase A artefact builder (untuned ratings, pairwise orderings, baseline report).
 */
import fs from "node:fs";
import path from "node:path";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import {
  authoredPairsToCsvRows,
  buildRatingPoolCatalogue,
  buildRatingsFromSnapshot,
  loadAuthoredPairwiseDir,
  pairwiseMatchRate,
  validateAuthoredPairwise,
  validateAuthoredReasonAlignment,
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

function ratingBefore(): { oblak?: number; kane?: number; cluster31: number } {
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.join(root, "data/curated/m1b-ratings-untuned-v1.json"), "utf8"),
    );
    const oblak = raw.ratings.find(
      (r: { playerId: string; clubSeasonId: string }) =>
        r.playerId === "p-jan-oblak" && r.clubSeasonId === "atletico-madrid-2014-15",
    )?.ovr;
    const kane = raw.ratings.find(
      (r: { playerId: string }) => r.playerId === "p-harry-kane",
    )?.ovr;
    const cluster31 = raw.ratings.filter((r: { ovr: number }) => r.ovr === 31).length;
    return { oblak, kane, cluster31 };
  } catch {
    return { cluster31: 0 };
  }
}

const snapshotBefore = ratingBefore();

const catalogue = buildRatingPoolCatalogue(bundle, leagueSeasonIds);
const ratingBundle = buildRatingsFromSnapshot(bundle, {
  draftballerRoot: root,
  leagueSeasonIds,
  uefaEditionByLeagueSeason,
});
writeM1bArtifacts(root, catalogue, ratingBundle);

const afterOblak = ratingBundle.ratings.find(
  (r) => r.playerId === "p-jan-oblak" && r.clubSeasonId === "atletico-madrid-2014-15",
)?.ovr;
const kaneBySeason = ratingBundle.ratings
  .filter((r) => r.playerId === "p-harry-kane")
  .sort((a, b) => a.seasonLabel.localeCompare(b.seasonLabel));
const after31 = ratingBundle.ratings.filter((r) => r.ovr === 31).length;

const authoredDir = path.join(root, "data/curated/m1b-pairwise-authored");
const namesByPlayerId = new Map(
  bundle.clubSeasonMembersCcBySa.map((m) => [m.playerId, m.displayName ?? ""]),
);
const authoredLines = loadAuthoredPairwiseDir(authoredDir);
const validation = validateAuthoredPairwise(authoredLines, ratingBundle.ratings, namesByPlayerId);
if (!validation.ok) {
  console.error("authored pairwise validation failed:");
  for (const e of validation.errors.slice(0, 30)) console.error(" ", e);
  throw new Error(`authored pairwise: ${validation.errors.length} validation error(s)`);
}
const reasonAlign = validateAuthoredReasonAlignment(authoredLines, namesByPlayerId);
console.log(
  `authored reason alignment: ${reasonAlign.aligned}/${reasonAlign.total}`,
  reasonAlign.contestedExcluded ? `contested excluded ${reasonAlign.contestedExcluded}` : "",
);
if (reasonAlign.aligned !== reasonAlign.total) {
  throw new Error(`authored reason alignment ${reasonAlign.aligned}/${reasonAlign.total}`);
}
const pairs = authoredPairsToCsvRows(authoredLines);
const csvHeader =
  "pairId,split,higherPlayerId,higherClubSeasonId,lowerPlayerId,lowerClubSeasonId,positionGroupA,positionGroupB,confidence,contested,reason";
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
      p.confidence,
      String(p.contested),
      `"${p.reason.replace(/"/g, '""')}"`,
    ].join(","),
  ),
];
const csvPath = path.join(root, "data/curated/m1b-expected-pairwise-orderings.csv");
fs.writeFileSync(csvPath, `${csvLines.join("\n")}\n`);
fs.writeFileSync(
  path.join(root, "data/curated/m1b-football-pairwise-orderings.json"),
  `${JSON.stringify({ schemaVersion: 1, pairs }, null, 2)}\n`,
);

const tuning = pairwiseMatchRate(pairs, ratingBundle.ratings, "tuning");
const held = pairwiseMatchRate(pairs, ratingBundle.ratings, "held-out");
const heldOutCount = validation.stats.heldOut;
const tuningCount = validation.stats.tuning;

function topBottom(rb: M1bRatingBundle, n: number) {
  const sorted = [...rb.ratings].sort((a, b) => b.ovr - a.ovr);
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

const byPos = (split?: "tuning" | "held-out") => {
  const subset = split ? pairs.filter((p) => p.split === split) : pairs;
  const buckets: PositionBucket8[] = ["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"];
  const lines: string[] = [];
  for (const b of buckets) {
    const sub = subset.filter((p) => p.positionGroupA === b);
  const m = pairwiseMatchRate(sub, ratingBundle.ratings);
    lines.push(`- ${b}: ${(m.pct * 100).toFixed(1)}% (${m.matched}/${m.total})`);
  }
  return lines.join("\n");
};

const { top, bottom } = topBottom(ratingBundle, 25);
const summary = `# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: \`${snapId}\`
- Rating version: \`${ratingBundle.ratingVersion}\`
- Authored pairwise: ${pairs.length} (tuning ${tuningCount}, held-out ${heldOutCount}); split mix: \`${JSON.stringify(validation.stats.byBucket)}\`
- Pairwise pairs: ${pairs.length} (CSV: \`data/curated/m1b-expected-pairwise-orderings.csv\`)
- Authored from football priors + sourced season facts — **not** from engine OVR or expertPriorScore.
- **Do not tune** until Tope review.

## Untuned baseline match (engine vs football-judgement orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | ${tuning.matched} | ${tuning.total} | ${(tuning.pct * 100).toFixed(1)}% |
| Held-out | ${held.matched} | ${held.total} | ${(held.pct * 100).toFixed(1)}% |

### By position group (tuning)

${byPos("tuning")}

### By position group (held-out)

${byPos("held-out")}
`;
fs.writeFileSync(path.join(root, "data/curated/m1b-pairwise-orderings-summary.md"), summary);

const baseline = `# M1B Phase A baseline report (untuned)

Generated: ${ratingBundle.generatedAt}

## Data fix — before / after (same formula, playing-time inference + squad de-cluster)

| Metric | Before | After |
|--------|--------|-------|
| Oblak 2014–15 OVR | ${snapshotBefore.oblak ?? "n/a"} | ${afterOblak ?? "n/a"} |
| Harry Kane 2015–16 OVR | ${snapshotBefore.kane ?? "n/a"} | ${kaneBySeason.find((r) => r.clubSeasonId.includes("2015-16"))?.ovr ?? "n/a"} |
| Harry Kane 2018–19 OVR | — | ${kaneBySeason.find((r) => r.clubSeasonId.includes("2018-19"))?.ovr ?? "n/a"} |
| Count at OVR 31 | ${snapshotBefore.cluster31} | ${after31} |

## OVR 31 cluster

After squad de-cluster and the league-apps ≥3 filter, **${after31}** club-season rows share OVR **31**: they sit at the **backup-band floor** within sparse or weak squad cohorts (low minutes, inferred playing time, or thin league data), not a separate hard-coded constant.

## Pairwise split (seed \`m1b-pair-split-v2\`, stratified by position group)

Held-out share: **${((heldOutCount / pairs.length) * 100).toFixed(1)}%** (target 28–38%). Per-bucket counts: \`${JSON.stringify(validation.stats.byBucket)}\`.

## Spread

- % ratings ≥ 90: ${(ratingBundle.spread.pctAt90Plus * 100).toFixed(2)}%
- % squads with distinct star/starter/backup bands: ${(ratingBundle.spread.pctSquadsWithDistinctBands * 100).toFixed(1)}%
- % squads failing 20% integer cap: ${(ratingBundle.spread.pctSquadsClumpedInteger * 100).toFixed(1)}%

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
    oblakBefore: snapshotBefore.oblak,
    oblakAfter: afterOblak,
    cluster31After: after31,
    csvPath: "data/curated/m1b-expected-pairwise-orderings.csv",
  }),
);