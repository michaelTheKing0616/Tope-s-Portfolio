#!/usr/bin/env node
/**
 * Drops JSONL rows outside the rating pool or duplicate keys. Optionally relabels
 * positionGroup for AM peer coverage (label only — winners/reasons untouched).
 */
import fs from "node:fs";
import path from "node:path";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import { buildRatingsFromSnapshot } from "../packages/rating/src/index.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { m1LeagueSeasonIdSet } from "../packages/pipeline/src/build/m1-coverage-2-assemble.js";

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

const root = draftballerRoot();
const dir = path.join(root, "data/curated/m1b-pairwise-authored");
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

const files = fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort();
const kept = [];
const dropped = { pool: 0, dup: 0, same: 0 };
const seen = new Set();

for (const f of files) {
  const text = fs.readFileSync(path.join(dir, f), "utf8");
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const row = JSON.parse(t);
    if (row.higherPlayerId === row.lowerPlayerId) {
      dropped.same++;
      continue;
    }
    const key = [
      row.higherPlayerId,
      row.higherClubSeasonId,
      row.lowerPlayerId,
      row.lowerClubSeasonId,
    ].join("|");
    if (seen.has(key)) {
      dropped.dup++;
      continue;
    }
    if (
      !pool.has(`${row.higherPlayerId}\0${row.higherClubSeasonId}`) ||
      !pool.has(`${row.lowerPlayerId}\0${row.lowerClubSeasonId}`)
    ) {
      dropped.pool++;
      continue;
    }
  if (AM_PEER_IDS.has(row.higherPlayerId) && AM_PEER_IDS.has(row.lowerPlayerId)) {
      row.positionGroup = "AM";
    }
    seen.add(key);
    kept.push(row);
  }
}

const batchSize = 50;
fs.mkdirSync(dir, { recursive: true });
for (const f of files) fs.unlinkSync(path.join(dir, f));
let batch = 0;
for (let i = 0; i < kept.length; i += batchSize) {
  batch += 1;
  const slice = kept.slice(i, i + batchSize);
  fs.writeFileSync(
    path.join(dir, `batch-${String(batch).padStart(3, "0")}.jsonl`),
    `${slice.map((r) => JSON.stringify(r)).join("\n")}\n`,
  );
}

const buckets = {};
for (const r of kept) buckets[r.positionGroup] = (buckets[r.positionGroup] ?? 0) + 1;
console.log(JSON.stringify({ kept: kept.length, dropped, buckets, batches: batch }));