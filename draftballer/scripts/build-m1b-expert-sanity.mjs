#!/usr/bin/env node
/**
 * Compare hand expert overalls with the untuned engine.
 * Flags gaps and snapshot contradictions. Does not change ratings.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ratingsDir = path.join(root, "data/curated/m1b-expert-ratings");
const members = JSON.parse(
  fs.readFileSync(
    path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29/cc-by-sa/club-season-members.json"),
    "utf8",
  ),
);
const recognition = JSON.parse(
  fs.readFileSync(
    path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29/extensions/recognition.json"),
    "utf8",
  ),
);
const catalogue = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1b-rating-pool-catalogue.json"), "utf8"),
);
const engine = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1b-ratings-untuned-v1.json"), "utf8"),
);

const leagueByClub = new Map(
  catalogue.clubSeasons.filter((row) => row.inM1bRatingPool).map((row) => [row.clubSeasonId, row.leagueSeasonId]),
);
const memberByKey = new Map();
for (const member of members) {
  memberByKey.set(`${member.playerId}\0${member.clubSeasonId}`, member);
}
const tots = new Set(
  recognition
    .filter((row) => row.kind === "team-of-season")
    .map((row) => `${row.playerId}\0${row.seasonLabel}`),
);
const engineByKey = new Map(engine.ratings.map((row) => [`${row.playerId}\0${row.clubSeasonId}`, row.ovr]));

const flags = [];
for (const season of fs.readdirSync(ratingsDir).sort()) {
  const seasonDir = path.join(ratingsDir, season);
  if (!fs.statSync(seasonDir).isDirectory()) continue;
  for (const file of fs.readdirSync(seasonDir).sort()) {
    if (!file.endsWith(".jsonl")) continue;
    for (const line of fs.readFileSync(path.join(seasonDir, file), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const row = JSON.parse(line);
      const key = `${row.playerId}\0${row.clubSeasonId}`;
      const member = memberByKey.get(key);
      const engineOvr = engineByKey.get(key);
      const leagueApps = member?.leagueAppearances ?? 0;
      const allApps = member?.appearances ?? 0;
      const apps = Math.max(leagueApps, allApps);
      const leagueSeasonId = leagueByClub.get(row.clubSeasonId);
      if (engineOvr != null && Math.abs(row.overall - engineOvr) >= 10) {
        flags.push({
          kind: "engine-gap",
          playerId: row.playerId,
          clubSeasonId: row.clubSeasonId,
          expertOverall: row.overall,
          engineOvr,
          gap: row.overall - engineOvr,
          reason: row.reason,
        });
      }
      if (row.overall >= 80 && apps < 5) {
        flags.push({
          kind: "high-rating-low-apps",
          playerId: row.playerId,
          clubSeasonId: row.clubSeasonId,
          expertOverall: row.overall,
          appearances: apps,
          reason: row.reason,
        });
      }
      if (row.overall >= 90 && leagueSeasonId && !tots.has(`${row.playerId}\0${leagueSeasonId}`)) {
        flags.push({
          kind: "elite-without-tots",
          playerId: row.playerId,
          clubSeasonId: row.clubSeasonId,
          expertOverall: row.overall,
          reason: row.reason,
        });
      }
    }
  }
}

const out = path.join(root, "data/curated/m1b-expert-sanity-flags.json");
fs.writeFileSync(out, JSON.stringify({ schemaVersion: 1, flagCount: flags.length, flags }, null, 2));
console.log(`build-m1b-expert-sanity: ${flags.length} flags`);
