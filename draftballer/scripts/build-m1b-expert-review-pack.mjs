#!/usr/bin/env node
/**
 * Write the Tope review pack from authored expert ratings and kept sanity flags.
 * Does not choose ratings.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cards = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1b-expert-cards-v2.json"), "utf8"),
).cards;
const flagsPath = path.join(root, "data/curated/m1b-expert-sanity-flags.json");
const resolutionsPath = path.join(root, "data/curated/m1b-expert-sanity-resolutions.json");
const flags = fs.existsSync(flagsPath) ? JSON.parse(fs.readFileSync(flagsPath, "utf8")).flags : [];
const resolutions = fs.existsSync(resolutionsPath)
  ? JSON.parse(fs.readFileSync(resolutionsPath, "utf8"))
  : { kept: [] };

const byKey = new Map(cards.map((card) => [`${card.playerId}\0${card.clubSeasonId}`, card]));
const ranked = [...cards].sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name));
const positions = ["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"];

function line(card) {
  return `- **${card.overall}** ${card.name} · ${card.clubName} · ${card.clubSeasonId} · ${card.primaryPosition} · ${card.confidence}: ${card.reason}`;
}

const out = [];
out.push("# M1B v2 expert ratings — Tope review pack");
out.push("");
out.push(`Cards rated: ${cards.length}.`);
out.push("");
out.push("## Top 150 overall");
out.push("");
for (const card of ranked.slice(0, 150)) out.push(line(card));
out.push("");
for (const position of positions) {
  out.push(`## Top 20 ${position}`);
  out.push("");
  const group = ranked.filter((card) => card.primaryPosition === position).slice(0, 20);
  for (const card of group) out.push(line(card));
  out.push("");
}
out.push("## Top 50 sanity flags");
out.push("");
const resolutionRows = resolutions.resolutions ?? resolutions.kept ?? [];
const resolutionByKey = new Map(
  resolutionRows.map((row) => [`${row.kind}\0${row.playerId}\0${row.clubSeasonId}`, row.resolution]),
);
const tierRank = { a: 0, b: 1, d: 2, c: 3 };
const rankedFlags = [...flags].sort((a, b) => {
  const tier = (tierRank[a.tier] ?? 9) - (tierRank[b.tier] ?? 9);
  if (tier) return tier;
  return Math.abs(b.gap ?? 0) - Math.abs(a.gap ?? 0);
});
for (const flag of rankedFlags.slice(0, 50)) {
  const card = byKey.get(`${flag.playerId}\0${flag.clubSeasonId}`);
  const resolution = resolutionByKey.get(`${flag.kind}\0${flag.playerId}\0${flag.clubSeasonId}`) ?? "missing resolution";
  if (!card) {
    out.push(`- Missing card for ${flag.playerId} ${flag.clubSeasonId}`);
    continue;
  }
  out.push(
    `- **${card.overall}** ${card.name} · ${card.clubSeasonId} · ${flag.kind}: ${resolution} Rating reason: ${card.reason}`,
  );
}
out.push("");
out.push(`Flag rows in the sanity report: ${flags.length}.`);
out.push("");
out.push("## Calibration notes");
out.push("");
const notesPath = path.join(root, "data/curated/m1b-expert-calibration-notes.md");
if (fs.existsSync(notesPath)) {
  out.push(fs.readFileSync(notesPath, "utf8").trim());
  out.push("");
}

const dest = path.join(root, "data/curated/m1b-expert-review-pack.md");
fs.writeFileSync(dest, out.join("\n"));
console.log(`build-m1b-expert-review-pack: wrote ${dest}`);
