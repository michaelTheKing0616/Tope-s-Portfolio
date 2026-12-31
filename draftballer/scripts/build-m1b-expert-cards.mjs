#!/usr/bin/env node
/**
 * Build the game card index from hand-authored expert ratings.
 * Overalls and attributes are copied from the authored files. This script does not choose them.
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
const clubs = JSON.parse(
  fs.readFileSync(
    path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29/catalogue/club-seasons.json"),
    "utf8",
  ),
);
const engine = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1b-ratings-untuned-v1.json"), "utf8"),
);

const nameByKey = new Map();
for (const member of members) {
  nameByKey.set(`${member.playerId}\0${member.clubSeasonId}`, member.displayName ?? member.playerId);
}
const clubById = new Map(clubs.map((club) => [club.clubSeasonId, club]));
const engineByKey = new Map(
  engine.ratings.map((row) => [`${row.playerId}\0${row.clubSeasonId}`, row]),
);

function seasonStartYear(clubSeasonId) {
  const match = clubSeasonId.match(/(\d{4})-\d{2}$/);
  return match ? Number(match[1]) : null;
}

function faceAttributes(row) {
  if (row.primaryPosition !== "GK") return row.attributes;
  const gk = row.attributes;
  return {
    pac: gk.spd,
    sho: gk.kic,
    pas: gk.kic,
    dri: gk.ref,
    def: gk.div,
    phy: gk.han,
  };
}

const cards = [];
for (const season of fs.readdirSync(ratingsDir).sort()) {
  const seasonDir = path.join(ratingsDir, season);
  if (!fs.statSync(seasonDir).isDirectory()) continue;
  for (const file of fs.readdirSync(seasonDir).sort()) {
    if (!file.endsWith(".jsonl")) continue;
    for (const line of fs.readFileSync(path.join(seasonDir, file), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const row = JSON.parse(line);
      const key = `${row.playerId}\0${row.clubSeasonId}`;
      const club = clubById.get(row.clubSeasonId);
      const engineRow = engineByKey.get(key);
      cards.push({
        playerId: row.playerId,
        name: nameByKey.get(key) ?? row.playerId,
        clubSeasonId: row.clubSeasonId,
        clubName: club?.clubDisplayName ?? row.clubSeasonId,
        seasonStartYear: seasonStartYear(row.clubSeasonId),
        primaryPosition: row.primaryPosition,
        overall: row.overall,
        confidence: row.confidence,
        cameo: row.cameo === true,
        reason: row.reason,
        attributes: faceAttributes(row),
        gkAttributes: row.primaryPosition === "GK" ? row.attributes : undefined,
        statsCheck: engineRow
          ? {
              engineOvr: engineRow.ovr,
              positionBucket: engineRow.positionBucket,
              explanation: engineRow.explanation,
            }
          : null,
      });
    }
  }
}

const curatedOut = path.join(root, "data/curated/m1b-expert-cards-v2.json");
fs.writeFileSync(curatedOut, JSON.stringify({ schemaVersion: 1, cards }, null, 2));

const gameIndex = cards.map((card) => ({
  playerId: card.playerId,
  name: card.name,
  clubSeasonId: card.clubSeasonId,
  clubName: card.clubName,
  seasonStartYear: card.seasonStartYear,
  primaryPosition: card.primaryPosition,
  overall: card.overall,
  confidence: card.confidence,
  cameo: card.cameo === true,
  reason: card.reason,
  attributes: card.attributes,
  gkAttributes: card.gkAttributes,
}));
const gameOut = path.resolve(root, "../sportverse/packages/sports-db/data/m1b-expert-ratings.json");
fs.writeFileSync(gameOut, JSON.stringify(gameIndex));
console.log(`build-m1b-expert-cards: ${cards.length} cards`);
