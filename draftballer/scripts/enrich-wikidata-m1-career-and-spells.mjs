#!/usr/bin/env node
/**
 * Enrich pipeline-build.json with careerInternationalByQid and clubSpellsByQid for M1 players.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(ROOT, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));

const SPARQL = "https://query.wikidata.org/sparql";

async function sparql(query) {
  const url = `${SPARQL}?format=json&query=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "DraftBaller-M1-enrich/1.0 (cloud-agent)" },
  });
  if (!res.ok) throw new Error(`SPARQL ${res.status}`);
  return res.json();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function enrichCareer(qids, chunkSize = 25) {
  const out = { ...(fixture.careerInternationalByQid ?? {}) };
  for (let i = 0; i < qids.length; i += chunkSize) {
    const chunk = qids.slice(i, i + chunkSize);
    const values = chunk.map((q) => `wd:${q}`).join(" ");
    const query = `
SELECT ?player (SUM(?caps) AS ?totalCaps) (SUM(?goals) AS ?totalGoals) WHERE {
  VALUES ?player { ${values} }
  ?player p:P54 ?stmt .
  ?stmt ps:P54 ?team .
  ?team wdt:P31/wdt:P279* wd:Q6979593 .
  OPTIONAL { ?stmt pq:P1350 ?caps . }
  OPTIONAL { ?stmt pq:P1351 ?goals . }
}
GROUP BY ?player`;
    const data = await sparql(query);
    for (const b of data.results?.bindings ?? []) {
      const qid = b.player.value.split("/").pop();
      const caps = b.totalCaps?.value ? parseInt(b.totalCaps.value, 10) : undefined;
      const goals = b.totalGoals?.value ? parseInt(b.totalGoals.value, 10) : undefined;
      if (caps !== undefined || goals !== undefined) {
        out[qid] = {
          caps: Number.isFinite(caps) ? caps : undefined,
          goals: Number.isFinite(goals) ? goals : undefined,
        };
      }
    }
    console.log(`career chunk ${i / chunkSize + 1}/${Math.ceil(qids.length / chunkSize)}`);
    await sleep(500);
  }
  return out;
}

async function enrichSpells(qids, chunkSize = 12) {
  const out = { ...(fixture.clubSpellsByQid ?? {}) };
  for (let i = 0; i < qids.length; i += chunkSize) {
    const chunk = qids.slice(i, i + chunkSize);
    const values = chunk.map((q) => `wd:${q}`).join(" ");
    const query = `
SELECT ?player ?team ?teamLabel ?start ?end WHERE {
  VALUES ?player { ${values} }
  ?player p:P54 ?stmt .
  ?stmt ps:P54 ?team .
  ?team rdfs:label ?teamLabel .
  FILTER(LANG(?teamLabel) = "en")
  FILTER NOT EXISTS { ?team wdt:P31/wdt:P279* wd:Q6979593 }
  OPTIONAL { ?stmt pq:P580 ?start . }
  OPTIONAL { ?stmt pq:P582 ?end . }
}`;
    const data = await sparql(query);
    for (const b of data.results?.bindings ?? []) {
      const qid = b.player.value.split("/").pop();
      const spell = {
        teamLabel: b.teamLabel.value,
        teamQid: b.team?.value?.split("/").pop(),
        start: b.start?.value?.slice(0, 10),
        end: b.end?.value?.slice(0, 10),
      };
      const list = out[qid] ?? [];
      list.push(spell);
      out[qid] = list;
    }
    console.log(`spells chunk ${i / chunkSize + 1}/${Math.ceil(qids.length / chunkSize)}`);
    await sleep(600);
  }
  return out;
}

const snapPlayers = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, "data/snapshots/v1-m1-coverage-1-2026-12-29/cc0/players.json"),
    "utf8",
  ),
);
const qids = [...new Set(snapPlayers.filter((p) => p.wikidataQid).map((p) => p.wikidataQid))];
console.log("Enriching", qids.length, "QIDs");

fixture.careerInternationalByQid = await enrichCareer(qids);
fixture.clubSpellsByQid = await enrichSpells(qids);

const careerCount = Object.keys(fixture.careerInternationalByQid).length;
const spellCount = Object.keys(fixture.clubSpellsByQid).length;
console.log("careerInternationalByQid", careerCount, "clubSpellsByQid", spellCount);

fs.writeFileSync(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`);
console.log("Wrote", fixturePath);