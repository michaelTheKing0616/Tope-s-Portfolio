#!/usr/bin/env node
/**
 * Compare authored pairwise orderings with hand expert overalls.
 * Does not change ratings or pairs.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ratingsDir = path.join(root, "data/curated/m1b-expert-ratings");
const pairDir = path.join(root, "data/curated/m1b-pairwise-authored");

const ratings = new Map();
for (const season of fs.readdirSync(ratingsDir)) {
  const seasonDir = path.join(ratingsDir, season);
  if (!fs.statSync(seasonDir).isDirectory()) continue;
  for (const file of fs.readdirSync(seasonDir)) {
    if (!file.endsWith(".jsonl")) continue;
    for (const line of fs.readFileSync(path.join(seasonDir, file), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const row = JSON.parse(line);
      ratings.set(`${row.playerId}\0${row.clubSeasonId}`, row);
    }
  }
}

const pairs = [];
for (const file of fs.readdirSync(pairDir).sort()) {
  if (!file.endsWith(".jsonl")) continue;
  for (const line of fs.readFileSync(path.join(pairDir, file), "utf8").split("\n")) {
    if (line.trim()) pairs.push(JSON.parse(line));
  }
}

const byPos = {};
const disagreements = [];
let agree = 0;
let missing = 0;
for (const pair of pairs) {
  const hi = ratings.get(`${pair.higherPlayerId}\0${pair.higherClubSeasonId}`);
  const lo = ratings.get(`${pair.lowerPlayerId}\0${pair.lowerClubSeasonId}`);
  const bucket = pair.positionGroup;
  byPos[bucket] ??= { agree: 0, total: 0, missing: 0 };
  byPos[bucket].total += 1;
  if (!hi || !lo) {
    missing += 1;
    byPos[bucket].missing += 1;
    disagreements.push({
      positionGroup: bucket,
      higherPlayerId: pair.higherPlayerId,
      higherClubSeasonId: pair.higherClubSeasonId,
      lowerPlayerId: pair.lowerPlayerId,
      lowerClubSeasonId: pair.lowerClubSeasonId,
      resolution: "missing expert rating",
    });
    continue;
  }
  if (hi.overall > lo.overall) {
    agree += 1;
    byPos[bucket].agree += 1;
  } else {
    disagreements.push({
      positionGroup: bucket,
      higherPlayerId: pair.higherPlayerId,
      higherClubSeasonId: pair.higherClubSeasonId,
      higherOverall: hi.overall,
      lowerPlayerId: pair.lowerPlayerId,
      lowerClubSeasonId: pair.lowerClubSeasonId,
      lowerOverall: lo.overall,
      pairReason: pair.reason,
      resolution: "unresolved",
    });
  }
}

const resolutionsPath = path.join(root, "data/curated/m1b-expert-pairwise-resolutions.json");
const resolutionRows = fs.existsSync(resolutionsPath)
  ? JSON.parse(fs.readFileSync(resolutionsPath, "utf8")).resolutions
  : [];
const resolutionByKey = new Map(
  resolutionRows.map((row) => [
    `${row.higherPlayerId}\0${row.higherClubSeasonId}\0${row.lowerPlayerId}\0${row.lowerClubSeasonId}`,
    row.resolution,
  ]),
);
for (const row of disagreements) {
  const key = `${row.higherPlayerId}\0${row.higherClubSeasonId}\0${row.lowerPlayerId}\0${row.lowerClubSeasonId}`;
  row.resolution = resolutionByKey.get(key) ?? row.resolution;
}

const report = {
  pairCount: pairs.length,
  agree,
  agreementPct: pairs.length ? agree / pairs.length : 0,
  missing,
  byPosition: Object.fromEntries(
    Object.entries(byPos).map(([pos, row]) => [
      pos,
      { ...row, agreementPct: row.total ? row.agree / row.total : 0 },
    ]),
  ),
  disagreements,
};
const out = path.join(root, "data/curated/m1b-expert-pairwise-agreement.json");
fs.writeFileSync(out, JSON.stringify(report, null, 2));
console.log(
  `build-m1b-expert-pairwise-check: ${agree}/${pairs.length} (${(report.agreementPct * 100).toFixed(1)}%), disagreements ${disagreements.length}`,
);
