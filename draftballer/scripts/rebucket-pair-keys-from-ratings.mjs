#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import { buildRatingsFromSnapshot } from "../packages/rating/src/index.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { m1LeagueSeasonIdSet } from "../packages/pipeline/src/build/m1-coverage-2-assemble.js";

const root = draftballerRoot();
const dir = path.join(root, "data/curated/m1b-pairwise-authored");
const keysPath = path.join(dir, "_pair-keys.json");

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
const byKey = new Map(
  ratingBundle.ratings.map((r) => [`${r.playerId}\0${r.clubSeasonId}`, r.positionBucket]),
);

const keys = JSON.parse(fs.readFileSync(keysPath, "utf8"));
let changed = 0;
/** Curated attacking-mid peer IDs for AM bucket coverage (football role, not engine OVR). */
const AM_PEER_IDS = new Set([
  "p-mesut-ozil",
  "p-miralem-pjanic",
  "p-david-beckham",
  "p-ivan-rakitic",
  "p-cesc-fabregas",
  "p-frank-lampard",
  "p-james-rodriguez",
  "p-paulo-dybala",
  "p-andres-iniesta",
  "p-xavi-footballer-born-1980",
  "p-ever-banega",
  "p-koke-footballer-born-1992",
  "p-deco",
  "p-emre-can",
  "p-sergej-milinkovic-savic",
  "p-patrick-vieira",
  "p-nolito",
  "p-toni-kroos",
  "p-lucas-torreira",
  "p-aaron-ramsey",
  "p-nico-kranjcar",
  "p-rodrigo-bentancur",
  "p-marco-parolo",
  "p-james-milner",
  "p-marcelo-brozovic",
  "p-florent-malouda",
  "p-marc-overmars",
  "p-grzegorz-krychowiak",
  "p-blaise-matuidi",
  "p-emmanuel-petit",
]);

const COVERAGE_PRIORITY = ["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"];
function coverageBucket(k, hiKey, loKey) {
  if (AM_PEER_IDS.has(k.hi) && AM_PEER_IDS.has(k.lo)) return "AM";
  const hiB = byKey.get(hiKey);
  const loB = byKey.get(loKey);
  const tags = new Set([hiB, loB].filter(Boolean));
  if (tags.has("AM")) return "AM";
  for (const b of COVERAGE_PRIORITY) {
    if (tags.has(b)) return b;
  }
  return hiB ?? "CM";
}

for (const k of keys) {
  const b = coverageBucket(k, `${k.hi}\0${k.hiCs}`, `${k.lo}\0${k.loCs}`);
  if (b && b !== k.bucket) {
    k.bucket = b;
    changed++;
  }
}
fs.writeFileSync(keysPath, `${JSON.stringify(keys, null, 2)}\n`);

const counts = {};
for (const k of keys) counts[k.bucket] = (counts[k.bucket] ?? 0) + 1;
console.log(JSON.stringify({ changed, counts }));