#!/usr/bin/env node
/** Drops pairs whose club-seasons are not in the rating pool and dedupes identical matchups. */
import fs from "node:fs";
import path from "node:path";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import { buildRatingsFromSnapshot } from "../packages/rating/src/index.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { m1LeagueSeasonIdSet } from "../packages/pipeline/src/build/m1-coverage-2-assemble.js";

const root = draftballerRoot();
const dir = path.join(root, "data/curated/m1b-pairwise-authored");
const keysPath = path.join(dir, "_pair-keys.json");
const reasonsPath = path.join(dir, "hand-reasons-all.txt");

const snapId = "v1-m1-coverage-1-2026-12-29";
const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
const leagueSeasonIds = [...m1LeagueSeasonIdSet(root)].sort();
const m1Config = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
);
const ratingBundle = buildRatingsFromSnapshot(bundle, {
  draftballerRoot: root,
  leagueSeasonIds,
  uefaEditionByLeagueSeason: m1Config.uefaClubEditionByLeagueSeason,
});
const pool = new Set(ratingBundle.ratings.map((r) => `${r.playerId}\0${r.clubSeasonId}`));

const keys = JSON.parse(fs.readFileSync(keysPath, "utf8"));
const reasonLines = fs
  .readFileSync(reasonsPath, "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"));

if (reasonLines.length < keys.length) {
  throw new Error(`reason lines ${reasonLines.length} < keys ${keys.length}`);
}

const seen = new Set();
const outKeys = [];
const outReasons = [];
const dropped = { notPool: 0, dup: 0, samePlayer: 0 };

for (let i = 0; i < keys.length; i++) {
  const k = keys[i];
  const reason = reasonLines[i];
  if (k.hi === k.lo) {
    dropped.samePlayer++;
    continue;
  }
  const pairKey = [k.hi, k.hiCs, k.lo, k.loCs].join("|");
  if (seen.has(pairKey)) {
    dropped.dup++;
    continue;
  }
  if (!pool.has(`${k.hi}\0${k.hiCs}`) || !pool.has(`${k.lo}\0${k.loCs}`)) {
    dropped.notPool++;
    continue;
  }
  seen.add(pairKey);
  outKeys.push(k);
  outReasons.push(reason);
}

fs.writeFileSync(keysPath, `${JSON.stringify(outKeys, null, 2)}\n`);
fs.writeFileSync(reasonsPath, `${outReasons.join("\n")}\n`);

console.log(JSON.stringify({ kept: outKeys.length, dropped }));