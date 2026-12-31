#!/usr/bin/env node
/**
 * Check that every sanity flag has an individual re-judgement.
 * Rejects duplicate resolution skeletons. Does not choose ratings.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const flags = JSON.parse(fs.readFileSync(path.join(root, "data/curated/m1b-expert-sanity-flags.json"), "utf8")).flags;
const doc = JSON.parse(fs.readFileSync(path.join(root, "data/curated/m1b-expert-sanity-resolutions.json"), "utf8"));
const resolutions = doc.resolutions ?? [];
const members = JSON.parse(
  fs.readFileSync(
    path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29/cc-by-sa/club-season-members.json"),
    "utf8",
  ),
);
const nameByKey = new Map(
  members.map((member) => [`${member.playerId}\0${member.clubSeasonId}`, member.displayName ?? member.playerId]),
);

const errors = [];
const byKey = new Map();
for (const row of resolutions) {
  const key = `${row.kind}\0${row.playerId}\0${row.clubSeasonId}`;
  if (byKey.has(key)) errors.push(`duplicate resolution ${key}`);
  byKey.set(key, row);
}

const skeletons = new Map();
for (const flag of flags) {
  const key = `${flag.kind}\0${flag.playerId}\0${flag.clubSeasonId}`;
  const row = byKey.get(key);
  if (!row) {
    errors.push(`missing resolution for ${flag.kind} ${flag.playerId} ${flag.clubSeasonId}`);
    continue;
  }
  const text = typeof row.resolution === "string" ? row.resolution.trim() : "";
  if (!/^(kept because |adjusted \d+->\d+ because )/.test(text)) {
    errors.push(`${flag.playerId} ${flag.clubSeasonId}: resolution must start with kept because or adjusted X->Y because`);
  }
  if (text.length < 48) {
    errors.push(`${flag.playerId} ${flag.clubSeasonId}: resolution is too short to be an individual judgement`);
  }
  const boilerplate = [
    "untuned engine",
    "minutes do not set",
    "honour list in the snapshot",
    "thin sample",
    "league standing does not pull",
    "scout reading",
    "season evidence supports the band",
    "cross-check here",
    "sits above the",
    "sits below the",
  ];
  const lowered = text.toLowerCase();
  for (const phrase of boilerplate) {
    if (lowered.includes(phrase)) {
      errors.push(`${flag.playerId} ${flag.clubSeasonId}: resolution uses boilerplate phrase "${phrase}"`);
    }
  }
  const name = nameByKey.get(`${flag.playerId}\0${flag.clubSeasonId}`) ?? "";
  const skeleton = text
    .toLowerCase()
    .replaceAll(name.toLowerCase(), " ")
    .replaceAll(flag.playerId, " ")
    .replaceAll(flag.clubSeasonId, " ")
    .replace(/\d+/g, " ")
    .replace(/[^a-z]+/g, " ")
    .trim();
  if (skeletons.has(skeleton)) {
    errors.push(`${flag.playerId} ${flag.clubSeasonId}: duplicate resolution skeleton also used by ${skeletons.get(skeleton)}`);
  } else {
    skeletons.set(skeleton, `${flag.playerId} ${flag.clubSeasonId}`);
  }
}

if (resolutions.length !== flags.length) {
  errors.push(`resolution count ${resolutions.length} does not match flag count ${flags.length}`);
}

if (errors.length) {
  console.error(`validate-m1b-expert-sanity: ${errors.length} failures`);
  for (const error of errors.slice(0, 40)) console.error(" ", error);
  process.exit(1);
}
console.log(`validate-m1b-expert-sanity: OK — ${flags.length} flags`);
