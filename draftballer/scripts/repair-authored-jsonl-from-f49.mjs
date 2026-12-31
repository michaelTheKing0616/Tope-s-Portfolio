#!/usr/bin/env node
/**
 * Re-keys reasons by player-id quadruple from f49d047 JSONL (reason-in-row).
 * Drops Caicedo-high coin-flips and contestable lines; rewrites batches only.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import { buildRatingsFromSnapshot } from "../packages/rating/src/index.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { m1LeagueSeasonIdSet } from "../packages/pipeline/src/build/m1-coverage-2-assemble.js";
import {
  isContestableReasonText,
  validateReasonNamesForPair,
} from "../packages/rating/src/pairwise-reason-names.js";

const F49 = "f49d0470c0eb0b17f89fb5ccfe812fbab157f7a9";
const root = draftballerRoot();
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = path.join(root, "data/curated/m1b-pairwise-authored");

function pairKey(row) {
  return [row.higherPlayerId, row.higherClubSeasonId, row.lowerPlayerId, row.lowerClubSeasonId].join("|");
}

function loadF49Rows() {
  const map = new Map();
  for (let i = 1; i <= 14; i++) {
    const rel = `draftballer/data/curated/m1b-pairwise-authored/batch-${String(i).padStart(3, "0")}.jsonl`;
    let text;
    try {
      text = execSync(`git show ${F49}:${rel}`, { cwd: repoRoot, encoding: "utf8" });
    } catch {
      continue;
    }
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (!t) continue;
      const row = JSON.parse(t);
      map.set(pairKey(row), row);
    }
  }
  return map;
}

function assignPairSplit(positionBucket, pairKeyStr, seed = "m1b-pair-split-v2") {
  const h = createHash("sha256").update(`${seed}:${positionBucket}:${pairKeyStr}`).digest();
  const v = h.readUInt32BE(0) % 100;
  return v < 34 ? "held-out" : "tuning";
}

const f49 = loadF49Rows();
console.log("f49 reason map size", f49.size);

const curDir = outDir;
/** Prefer f49 rows (reason-in-row); supplement with current JSONL for keys only in 650-set. */
const curRows = [...f49.values()];
const curKeys = new Set(curRows.map((r) => pairKey(r)));
for (const f of fs.readdirSync(curDir).filter((x) => x.endsWith(".jsonl")).sort()) {
  for (const line of fs.readFileSync(path.join(curDir, f), "utf8").split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const row = JSON.parse(t);
    const k = pairKey(row);
    if (!curKeys.has(k)) {
      curKeys.add(k);
      curRows.push(row);
    }
  }
}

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
const namesByPlayerId = new Map(bundle.clubSeasonMembersCcBySa.map((m) => [m.playerId, m.displayName]));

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

function coverageBucket(row) {
  if (AM_PEER_IDS.has(row.higherPlayerId) && AM_PEER_IDS.has(row.lowerPlayerId)) return "AM";
  return row.positionGroup;
}

const HAND_REASON_OVERRIDES = new Map([
  [
    "p-andres-iniesta|fc-barcelona-2014-15|p-ashley-young|aston-villa-2008-09",
    "Iniesta was Barcelona’s Champions League–winning midfield conductor in 2014–15, while Young’s 2008–09 Aston Villa season was strong but not at that continental elite tier.",
  ],
  [
    "p-paulo-dybala|juventus-fc-2018-19|p-felipe-caicedo|lazio-2018-19",
    "Dybala led Juventus’ creative attack in their 2018–19 Serie A title season, ahead of Caicedo’s more static Lazio centre-forward role.",
  ],
]);

const dropped = { noF49: 0, pool: 0, caicedoHigh: 0, contestable: 0, badNames: 0, same: 0 };
const fixed = [];
const seen = new Set();

for (const cur of curRows) {
  const k = pairKey(cur);
  if (seen.has(k)) {
    dropped.same++;
    continue;
  }
  seen.add(k);
  if (cur.higherPlayerId === cur.lowerPlayerId) {
    dropped.same++;
    continue;
  }
  if (
    !pool.has(`${cur.higherPlayerId}\0${cur.higherClubSeasonId}`) ||
    !pool.has(`${cur.lowerPlayerId}\0${cur.lowerClubSeasonId}`)
  ) {
    dropped.pool++;
    continue;
  }
  if (cur.higherPlayerId === "p-felipe-caicedo") {
    dropped.caicedoHigh++;
    continue;
  }
  const src = f49.get(k);
  let reason = HAND_REASON_OVERRIDES.get(k) ?? src?.reason ?? cur.reason;
  if (!src && !HAND_REASON_OVERRIDES.has(k)) dropped.noF49++;
  if (isContestableReasonText(reason)) {
    dropped.contestable++;
    continue;
  }
  const positionGroup = coverageBucket(cur);
  const row = {
    higherPlayerId: cur.higherPlayerId,
    higherClubSeasonId: cur.higherClubSeasonId,
    lowerPlayerId: cur.lowerPlayerId,
    lowerClubSeasonId: cur.lowerClubSeasonId,
    positionGroup,
    confidence: src?.confidence ?? cur.confidence ?? "strong",
    contested: false,
    split: assignPairSplit(positionGroup, k),
    reason,
  };
  const nameCheck = validateReasonNamesForPair(
    reason,
    row.higherPlayerId,
    row.lowerPlayerId,
    namesByPlayerId,
  );
  if (!nameCheck.ok) {
    dropped.badNames++;
    console.error("bad names", k, nameCheck.missing, reason.slice(0, 80));
    continue;
  }
  fixed.push(row);
}

fixed.sort((a, b) => pairKey(a).localeCompare(pairKey(b)));

for (const f of fs.readdirSync(outDir).filter((x) => x.endsWith(".jsonl"))) {
  fs.unlinkSync(path.join(outDir, f));
}
const batchSize = 50;
let batch = 0;
for (let i = 0; i < fixed.length; i += batchSize) {
  batch += 1;
  const slice = fixed.slice(i, i + batchSize);
  fs.writeFileSync(
    path.join(outDir, `batch-${String(batch).padStart(3, "0")}.jsonl`),
    `${slice.map((r) => JSON.stringify(r)).join("\n")}\n`,
  );
}

console.log(JSON.stringify({ kept: fixed.length, dropped, batches: batch }));