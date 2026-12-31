/**
 * Refresh 8-way position buckets on m1-rating-review-set.json from snapshot squad rows.
 */
import fs from "node:fs";
import path from "node:path";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import { memberLeagueStats } from "../packages/rating/src/member-league-stats.js";
import { coarseFromMemberPositions, positionBucket8 } from "../packages/rating/src/position-bucket.js";
import { reviewPositionBucket } from "../packages/rating/src/review-position-overrides.js";
import { inferPlayingTime } from "../packages/rating/src/playing-time.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";

const root = draftballerRoot();
const snapId = process.env.DRAFTBALLER_SNAPSHOT_ID ?? "v1-m1-coverage-1-2026-12-29";
const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
const dest = path.join(root, "data/curated/m1-rating-review-set.json");
const review = JSON.parse(fs.readFileSync(dest, "utf8")) as {
  players: Array<{ playerId: string; clubSeasonId: string; positionBucket: string }>;
};
const byKey = new Map(
  bundle.clubSeasonMembersCcBySa.map((m) => [`${m.playerId}\0${m.clubSeasonId}`, m]),
);
for (const p of review.players) {
  const m = byKey.get(`${p.playerId}\0${p.clubSeasonId}`);
  if (!m) continue;
  const pt = inferPlayingTime(m, { playerId: p.playerId, clubSeasonId: p.clubSeasonId });
  const league = memberLeagueStats(m, p.playerId, p.clubSeasonId);
  const inferred = positionBucket8(
    coarseFromMemberPositions(m.positions),
    pt.appearances ?? 0,
    league.goals ?? 0,
    undefined,
  );
  p.positionBucket = reviewPositionBucket(p.playerId, p.clubSeasonId, inferred);
}
fs.writeFileSync(dest, `${JSON.stringify(review, null, 2)}\n`);
console.log("Refreshed position buckets for", review.players.length, "review rows");