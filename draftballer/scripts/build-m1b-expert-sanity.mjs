#!/usr/bin/env node
/**
 * Flag expert ratings for re-judgement. Does not choose overalls.
 * Tiers:
 *   elite-without-honours — 90+ without Team of the Season or a matching honour
 *   cameo-or-thin-minutes — overall >= 75 with fewer than 5 league apps, or a cameo card
 *   engine-gap — absolute gap versus the untuned engine above 25
 *   role-claim — reason claims a regular or first-choice role with fewer than 10 league apps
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
const appearanceDoc = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1b-appearance-resolutions.json"), "utf8"),
);

const leagueByClub = new Map(
  catalogue.clubSeasons.filter((row) => row.inM1bRatingPool).map((row) => [row.clubSeasonId, row.leagueSeasonId]),
);
const memberByKey = new Map(members.map((member) => [`${member.playerId}\0${member.clubSeasonId}`, member]));
const appearanceByKey = new Map(
  appearanceDoc.conflicts.map((row) => [`${row.playerId}\0${row.clubSeasonId}`, row]),
);
const tots = new Set(
  recognition
    .filter((row) => row.kind === "team-of-season")
    .map((row) => `${row.playerId}\0${row.seasonLabel}`),
);
const engineByKey = new Map(engine.ratings.map((row) => [`${row.playerId}\0${row.clubSeasonId}`, row.ovr]));

function resolvedLeagueApps(member, key) {
  const recorded = appearanceByKey.get(key);
  if (recorded?.regularSeasonUndercount) return 99;
  if (recorded && typeof recorded.resolvedLeagueAppearances === "number") {
    return recorded.resolvedLeagueAppearances;
  }
  const appearances = member?.appearances ?? 0;
  const league = member?.leagueAppearances;
  if (typeof league === "number") return league;
  return appearances;
}

const positiveClaim = /\b((was|were|remained) (the |a )?(regular|first-choice|first choice)|started regularly|regular starter)\b/i;
const negatedClaim = /\b(not|never|without|rather than|below|more than a regular)\b/i;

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
      const apps = resolvedLeagueApps(member, key);
      const leagueSeasonId = leagueByClub.get(row.clubSeasonId);
      const engineOvr = engineByKey.get(key);
      const honourKey = `${row.playerId}\0${leagueSeasonId}`;

      if (row.overall >= 90 && leagueSeasonId && !tots.has(honourKey)) {
        flags.push({
          kind: "elite-without-honours",
          tier: "a",
          playerId: row.playerId,
          clubSeasonId: row.clubSeasonId,
          expertOverall: row.overall,
          leagueApps: apps,
          reason: row.reason,
        });
      }
      if (row.overall >= 75 && (apps < 5 || row.cameo === true)) {
        flags.push({
          kind: "cameo-or-thin-minutes",
          tier: "b",
          playerId: row.playerId,
          clubSeasonId: row.clubSeasonId,
          expertOverall: row.overall,
          leagueApps: apps,
          cameo: row.cameo === true,
          reason: row.reason,
        });
      }
      if (engineOvr != null && Math.abs(row.overall - engineOvr) > 25) {
        flags.push({
          kind: "engine-gap",
          tier: "c",
          playerId: row.playerId,
          clubSeasonId: row.clubSeasonId,
          expertOverall: row.overall,
          engineOvr,
          gap: row.overall - engineOvr,
          leagueApps: apps,
          reason: row.reason,
        });
      }
      if (apps < 10 && positiveClaim.test(row.reason) && !negatedClaim.test(row.reason)) {
        flags.push({
          kind: "role-claim",
          tier: "d",
          playerId: row.playerId,
          clubSeasonId: row.clubSeasonId,
          expertOverall: row.overall,
          leagueApps: apps,
          reason: row.reason,
        });
      }
    }
  }
}

const out = path.join(root, "data/curated/m1b-expert-sanity-flags.json");
fs.writeFileSync(out, JSON.stringify({ schemaVersion: 2, flagCount: flags.length, flags }, null, 2));
console.log(`build-m1b-expert-sanity: ${flags.length} flags`);
