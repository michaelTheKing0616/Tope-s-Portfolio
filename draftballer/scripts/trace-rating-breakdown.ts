/** Print full rating breakdown for named players (stdout). */
import fs from "node:fs";
import path from "node:path";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import { buildRatingsFromSnapshot } from "../packages/rating/src/build-from-snapshot.js";
import { memberLeagueStats } from "../packages/rating/src/member-league-stats.js";
import { inferPlayingTime } from "../packages/rating/src/playing-time.js";
import { rawContributionScore } from "../packages/rating/src/position-models.js";
import { ageFactorAtSeason } from "../packages/rating/src/age-curve.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";

const root = draftballerRoot();
const snapId = "v1-m1-coverage-1-2026-12-29";
const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
const m1 = JSON.parse(fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"));
const ratingBundle = buildRatingsFromSnapshot(bundle, {
  draftballerRoot: root,
  leagueSeasonIds: Object.keys(m1.leagueSeasonCompetitionEditions),
  uefaEditionByLeagueSeason: m1.uefaClubEditionByLeagueSeason,
});

const targets = [
  ["p-jan-oblak", "atletico-madrid-2014-15"],
  ["p-harry-kane", "tottenham-hotspur-2015-16"],
  ["p-harry-kane", "tottenham-hotspur-2018-19"],
];

for (const [pid, cs] of targets) {
  const r = ratingBundle.ratings.find((x) => x.playerId === pid && x.clubSeasonId === cs);
  const m = bundle.clubSeasonMembersCcBySa.find((x) => x.playerId === pid && x.clubSeasonId === cs);
  console.log("\n===", pid, cs, "===");
  if (m) {
    const league = memberLeagueStats(m, pid, cs);
    const pt = inferPlayingTime(m, { playerId: pid, clubSeasonId: cs });
    console.log("memberLeagueStats", league);
    console.log("inferPlayingTime", pt);
    if (r) {
      const { score, output } = rawContributionScore(r.positionBucket, {
        appearances: pt.appearances,
        starts: pt.starts,
        goals: league.goals,
      });
      console.log("rawContribution at rating bucket", score, output);
      console.log(
        "ageFactor (explanatory only)",
        ageFactorAtSeason(r.positionBucket, m.ageAtSeasonStart),
      );
    }
  }
  console.log(JSON.stringify(r, null, 2));
}

const at31 = ratingBundle.ratings.filter((r) => r.ovr === 31);
console.log("\n=== OVR 31 cluster:", at31.length, "===");
for (const r of at31.slice(0, 5)) {
  console.log(r.playerId, r.clubSeasonId, r.positionBucket, r.explanation.confidence);
}