#!/usr/bin/env node
/**
 * Validate hand-authored M1B expert ratings.
 * This script checks structure, coverage, scale rules, and reason hygiene.
 * It does not choose overalls or attributes.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seasonFilter = process.argv.includes("--season")
  ? process.argv[process.argv.indexOf("--season") + 1]
  : null;
const allowPartial = process.argv.includes("--partial");

const OUTFIELD = ["pac", "sho", "pas", "dri", "def", "phy"];
const GK = ["div", "han", "kic", "ref", "spd", "pos"];
const POSITIONS = new Set(["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"]);
const CONFIDENCE = new Set(["high", "medium", "low"]);
const BANNED = [
  "recognition context aside",
  "m1 review set rates",
  "on sourced league logs",
  "ordering reflects football reputation",
  "football judgement",
  "peak-in-scope ordering",
  "compared at elite level",
  "corrupted snapshot",
  "engine ovr",
  "stats engine",
  "formula rating",
  "snapshot",
  "this card",
  "sits at the bottom of the squad",
  "tiny opening cameo",
  "rating rests",
  "without inflating",
  "below the backup band",
  "debut with no further senior minutes",
  "almost no role",
];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function poolCards() {
  const catalogue = readJson(path.join(root, "data/curated/m1b-rating-pool-catalogue.json"));
  const members = readJson(
    path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29/cc-by-sa/club-season-members.json"),
  );
  const pool = new Map();
  for (const row of catalogue.clubSeasons) {
    if (row.inM1bRatingPool) pool.set(row.clubSeasonId, row.leagueSeasonId);
  }
  const seen = new Set();
  const cards = [];
  for (const member of members) {
    const leagueSeasonId = pool.get(member.clubSeasonId);
    if (!leagueSeasonId) continue;
    const key = `${member.playerId}\0${member.clubSeasonId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const leagueApps = member.leagueAppearances ?? 0;
    const apps = member.appearances ?? 0;
    if (leagueApps < 1 && apps < 1) continue;
    if (seasonFilter && leagueSeasonId !== seasonFilter) continue;
    cards.push({
      playerId: member.playerId,
      clubSeasonId: member.clubSeasonId,
      leagueSeasonId,
    });
  }
  return cards;
}

function loadRatings() {
  const dir = path.join(root, "data/curated/m1b-expert-ratings");
  const rows = [];
  if (!fs.existsSync(dir)) return rows;
  for (const season of fs.readdirSync(dir)) {
    const seasonDir = path.join(dir, season);
    if (!fs.statSync(seasonDir).isDirectory()) continue;
    if (seasonFilter && season !== seasonFilter) continue;
    for (const file of fs.readdirSync(seasonDir)) {
      if (!file.endsWith(".jsonl")) continue;
      const text = fs.readFileSync(path.join(seasonDir, file), "utf8");
      for (const [index, line] of text.split("\n").entries()) {
        if (!line.trim()) continue;
        try {
          rows.push({ ...JSON.parse(line), _file: `${season}/${file}`, _line: index + 1 });
        } catch (error) {
          rows.push({
            _file: `${season}/${file}`,
            _line: index + 1,
            _parseError: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
  }
  return rows;
}

function sentenceCount(reason) {
  return reason
    .split(/[.!?]+/)
    .map((part) => part.trim())
    .filter(Boolean).length;
}

const errors = [];
const cards = poolCards();
const ratings = loadRatings();
const byKey = new Map();
const reasons = new Map();
const vectors = new Map();

for (const row of ratings) {
  if (row._parseError) {
    errors.push(`${row._file}:${row._line} invalid JSON (${row._parseError})`);
    continue;
  }
  const key = `${row.playerId}\0${row.clubSeasonId}`;
  if (byKey.has(key)) errors.push(`${row._file}:${row._line} duplicate card ${row.playerId} ${row.clubSeasonId}`);
  byKey.set(key, row);

  if (!POSITIONS.has(row.primaryPosition)) {
    errors.push(`${row.playerId} ${row.clubSeasonId}: primaryPosition`);
  }
  if (!Number.isInteger(row.overall) || row.overall < 30 || row.overall > 99) {
    errors.push(`${row.playerId} ${row.clubSeasonId}: overall`);
  }
  if (!CONFIDENCE.has(row.confidence)) {
    errors.push(`${row.playerId} ${row.clubSeasonId}: confidence`);
  }
  const reason = typeof row.reason === "string" ? row.reason.trim() : "";
  if (reason.length < 40 || reason.length > 360) {
    errors.push(`${row.playerId} ${row.clubSeasonId}: reason length`);
  }
  const sentences = sentenceCount(reason);
  if (sentences < 1 || sentences > 2) {
    errors.push(`${row.playerId} ${row.clubSeasonId}: reason must be 1-2 sentences`);
  }
  const lower = reason.toLowerCase();
  for (const phrase of BANNED) {
    if (lower.includes(phrase)) errors.push(`${row.playerId} ${row.clubSeasonId}: banned phrase "${phrase}"`);
  }
  if (reasons.has(reason)) {
    errors.push(`${row.playerId} ${row.clubSeasonId}: duplicate reason also used by ${reasons.get(reason)}`);
  } else if (reason) {
    reasons.set(reason, `${row.playerId} ${row.clubSeasonId}`);
  }

  const attrs = row.attributes ?? {};
  const keys = row.primaryPosition === "GK" ? GK : OUTFIELD;
  const expectedKeys = new Set(keys);
  const actualKeys = Object.keys(attrs);
  if (actualKeys.length !== keys.length || actualKeys.some((keyName) => !expectedKeys.has(keyName))) {
    errors.push(`${row.playerId} ${row.clubSeasonId}: attribute keys do not match ${row.primaryPosition}`);
  }
  for (const keyName of keys) {
    const value = attrs[keyName];
    if (!Number.isInteger(value) || value < 1 || value > 99) {
      errors.push(`${row.playerId} ${row.clubSeasonId}: attribute ${keyName}`);
    }
  }
  if (row.primaryPosition === "CB" && Number.isInteger(attrs.def) && Number.isInteger(attrs.pas) && attrs.def < attrs.pas - 15) {
    errors.push(`${row.playerId} ${row.clubSeasonId}: centre-back DEF is more than 15 below PAS`);
  }
  if (row.primaryPosition === "W" && Number.isInteger(attrs.pac) && Number.isInteger(attrs.dri)) {
    const ranked = Object.values(attrs).filter((value) => Number.isInteger(value)).sort((a, b) => b - a);
    const second = ranked[1];
    if (attrs.pac < second && attrs.dri < second) {
      errors.push(`${row.playerId} ${row.clubSeasonId}: winger PAC or DRI must be a top-two attribute`);
    }
  }
  if (typeof row.cameo !== "boolean") {
    errors.push(`${row.playerId} ${row.clubSeasonId}: cameo must be true or false`);
  }
  if (row.cameo === true && row.confidence !== "low") {
    errors.push(`${row.playerId} ${row.clubSeasonId}: cameo cards must be low confidence`);
  }
  const vector = JSON.stringify(keys.map((keyName) => attrs[keyName]));
  if (vectors.has(vector)) {
    errors.push(`${row.playerId} ${row.clubSeasonId}: identical attribute vector also used by ${vectors.get(vector)}`);
  } else {
    vectors.set(vector, `${row.playerId} ${row.clubSeasonId}`);
  }
}

const missing = [];
for (const card of cards) {
  const key = `${card.playerId}\0${card.clubSeasonId}`;
  if (!byKey.has(key)) missing.push(`${card.playerId} ${card.clubSeasonId}`);
}
if (!allowPartial && missing.length) {
  errors.push(`missing expert ratings: ${missing.length}`);
  for (const item of missing.slice(0, 20)) errors.push(`  missing ${item}`);
}

const rated = cards
  .map((card) => byKey.get(`${card.playerId}\0${card.clubSeasonId}`))
  .filter(Boolean);

if (!allowPartial && rated.length) {
  const elite = rated.filter((row) => row.overall >= 90).length;
  if (elite / rated.length > 0.02) {
    errors.push(`90+ share ${(elite / rated.length).toFixed(4)} exceeds 2% (${elite}/${rated.length})`);
  }
}

const bySquad = new Map();
for (const row of rated) {
  const list = bySquad.get(row.clubSeasonId) ?? [];
  list.push(row.overall);
  bySquad.set(row.clubSeasonId, list);
}
for (const [clubSeasonId, overalls] of bySquad) {
  if (overalls.length < 15) continue;
  const freq = new Map();
  for (const overall of overalls) freq.set(overall, (freq.get(overall) ?? 0) + 1);
  const maxShare = Math.max(...freq.values()) / overalls.length;
  if (maxShare > 0.2) {
    errors.push(`${clubSeasonId}: one overall covers ${(maxShare * 100).toFixed(1)}% of the squad`);
  }
  const sorted = [...overalls].sort((a, b) => b - a);
  const top = sorted[Math.floor(sorted.length * 0.15)] ?? sorted[0];
  const mid = sorted[Math.floor(sorted.length * 0.55)] ?? sorted[Math.floor(sorted.length / 2)];
  const bands = new Set(
    overalls.map((overall) => {
      if (overall >= top) return "star";
      if (overall >= mid) return "starter";
      if (overall >= mid - 8) return "backup";
      return "fringe";
    }),
  );
  if (bands.size < 3 || sorted[0] - sorted[sorted.length - 1] < 8) {
    errors.push(`${clubSeasonId}: squad lacks clear star/starter/backup bands`);
  }
}

if (!allowPartial) {
  const members = readJson(
    path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29/cc-by-sa/club-season-members.json"),
  );
  const memberByKey = new Map(members.map((member) => [`${member.playerId}\0${member.clubSeasonId}`, member]));
  const appearanceDoc = readJson(path.join(root, "data/curated/m1b-appearance-resolutions.json"));
  const appearanceByKey = new Map(
    appearanceDoc.conflicts.map((row) => [`${row.playerId}\0${row.clubSeasonId}`, row]),
  );
  const leftEarly = new Set(
    readJson(path.join(root, "data/curated/m1b-cameo-left-early.json")).cards.map(
      (row) => `${row.playerId}\0${row.clubSeasonId}`,
    ),
  );
  const poolKeys = new Set(cards.map((card) => `${card.playerId}\0${card.clubSeasonId}`));
  for (const member of members) {
    const key = `${member.playerId}\0${member.clubSeasonId}`;
    if (!poolKeys.has(key)) continue;
    const appearances = member.appearances ?? 0;
    const league = member.leagueAppearances;
    if (typeof league === "number" && league > appearances && !appearanceByKey.has(key)) {
      errors.push(`${member.playerId} ${member.clubSeasonId}: unresolved appearance conflict`);
    }
  }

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
  for (const row of rated) {
    const key = `${row.playerId}\0${row.clubSeasonId}`;
    const member = memberByKey.get(key);
    const apps = resolvedLeagueApps(member, key);
    const expectCameo = apps < 5 || leftEarly.has(key);
    if (Boolean(row.cameo) !== expectCameo) {
      errors.push(`${row.playerId} ${row.clubSeasonId}: cameo flag should be ${expectCameo}`);
    }
    if (apps < 10 && positiveClaim.test(row.reason) && !negatedClaim.test(row.reason)) {
      errors.push(`${row.playerId} ${row.clubSeasonId}: reason claims a regular or first-choice role with ${apps} league apps`);
    }
  }
}

if (errors.length) {
  console.error(`validate-m1b-expert-ratings: ${errors.length} failures`);
  for (const error of errors.slice(0, 40)) console.error(" ", error);
  process.exit(1);
}

console.log(
  `validate-m1b-expert-ratings: OK — ${rated.length} cards` +
    (seasonFilter ? ` in ${seasonFilter}` : "") +
    (allowPartial ? " (partial)" : ""),
);
