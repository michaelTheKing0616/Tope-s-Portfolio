#!/usr/bin/env node
/**
 * Pin + apply wbgetentities enrichment: playerIdentityMetaByQid, clubSpellsByQid, careerInternationalByQid.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(ROOT, "data/fixtures/wikidata/pipeline-build.json");
const PIN_PATH = path.join(ROOT, "data/fixtures/wikidata/wbgetentities-pin-m1.json");

const {
  playerIdentityMetaFromEntity,
  clubSpellsFromEntity,
  careerInternationalFromEntity,
  instanceQidsFromTeamEntity,
  p54TeamQidsFromEntity,
  classifyTeamQids,
} = await import("../packages/pipeline/src/sources/wikidata-entity-parse.ts");
const { writeWikidataFixtureBundle } = await import(
  "../packages/pipeline/src/sources/wikidata.ts"
);

const WD_API = "https://www.wikidata.org/w/api.php";
const UA = "DraftBaller-M1-wbgetentities/1.0 (cloud-agent)";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function wbgetentities(ids, props = "claims|labels", attempt = 0) {
  if (!ids.length) return {};
  const url = `${WD_API}?action=wbgetentities&ids=${ids.join("|")}&props=${props}&languages=en&format=json`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (res.status === 429 || res.status >= 500) {
    if (attempt < 5) {
      await sleep(1000 * (attempt + 1) ** 2);
      return wbgetentities(ids, props, attempt + 1);
    }
    throw new Error(`wbgetentities ${res.status}`);
  }
  if (!res.ok) throw new Error(`wbgetentities ${res.status}`);
  const data = await res.json();
  return data.entities ?? {};
}

async function fetchAllEntities(qids) {
  const entities = {};
  const chunk = 50;
  for (let i = 0; i < qids.length; i += chunk) {
    const part = qids.slice(i, i + chunk);
    Object.assign(entities, await wbgetentities(part));
    console.log(`players ${Math.min(i + chunk, qids.length)}/${qids.length}`);
    await sleep(1000);
  }
  return entities;
}

const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
const qidSet = new Set([
  ...Object.values(fixture.titleToQid ?? {}),
  ...Object.values(fixture.playerQidByPlayerId ?? {}),
  ...Object.keys(fixture.identitiesByQid ?? {}),
]);
const playerQids = [...qidSet].filter(Boolean).sort();

let pin = { schemaVersion: 1, fetchedAt: new Date().toISOString(), entities: {} };
const forceRefetch = process.argv.includes("--refetch");
if (!forceRefetch && fs.existsSync(PIN_PATH)) {
  pin = JSON.parse(fs.readFileSync(PIN_PATH, "utf8"));
}
const needFetch = playerQids.filter((q) => !pin.entities?.[q]);
if (needFetch.length) {
  console.log("Fetching", needFetch.length, "new player entities");
  const fresh = await fetchAllEntities(needFetch);
  pin.entities = { ...(pin.entities ?? {}), ...fresh };
  pin.fetchedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(PIN_PATH), { recursive: true });
  fs.writeFileSync(PIN_PATH, `${JSON.stringify(pin)}\n`);
}

const playerEntities = pin.entities;
const teamQidSet = new Set();
for (const qid of playerQids) {
  const ent = playerEntities[qid];
  for (const t of p54TeamQidsFromEntity(ent)) teamQidSet.add(t);
}
const teamQids = [...teamQidSet].sort();
const needTeams = teamQids.filter((q) => !pin.entities?.[q]);
if (needTeams.length) {
  console.log("Fetching", needTeams.length, "team entities");
  const freshTeams = await fetchAllEntities(needTeams);
  pin.entities = { ...pin.entities, ...freshTeams };
  fs.writeFileSync(PIN_PATH, `${JSON.stringify(pin)}\n`);
}

const teamInstanceMap = new Map();
for (const tq of teamQids) {
  const ent = pin.entities[tq];
  teamInstanceMap.set(tq, instanceQidsFromTeamEntity(ent));
}
const teamKindGlobal = classifyTeamQids(teamQids, teamInstanceMap);

const playerIdentityMetaByQid = {};
const clubSpellsByQid = {};
const careerInternationalByQid = { ...(fixture.careerInternationalByQid ?? {}) };

for (const qid of playerQids) {
  const ent = playerEntities[qid];
  if (!ent) continue;
  const meta = playerIdentityMetaFromEntity(ent, teamKindGlobal);
  if (meta) playerIdentityMetaByQid[qid] = meta;

  const spellsRaw = clubSpellsFromEntity(ent);
  const spells = spellsRaw
    .filter((s) => teamKindGlobal.get(s.teamQid) !== true)
    .map((s) => ({
      ...s,
      teamLabel: pin.entities[s.teamQid]?.labels?.en?.value ?? s.teamLabel,
    }));
  if (spells.length) clubSpellsByQid[qid] = spells;

  const career = careerInternationalFromEntity(ent, teamKindGlobal);
  if (career) careerInternationalByQid[qid] = career;
}

fixture.playerIdentityMetaByQid = playerIdentityMetaByQid;
fixture.clubSpellsByQid = clubSpellsByQid;
fixture.careerInternationalByQid = careerInternationalByQid;

writeWikidataFixtureBundle(fixture, ROOT);
console.log(
  "identity meta",
  Object.keys(playerIdentityMetaByQid).length,
  "spells",
  Object.keys(clubSpellsByQid).length,
  "career intl",
  Object.keys(careerInternationalByQid).length,
);