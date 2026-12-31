#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
fixture.identitiesByQid = fixture.identitiesByQid ?? {};

const membersPath = path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29/cc0/players.json");
const players = JSON.parse(fs.readFileSync(membersPath, "utf8"));
const qids = [
  ...new Set(
    players.map((p) => p.wikidataQid).filter((q) => q && !fixture.identitiesByQid[q]?.birthDate),
  ),
];
console.log("P569 fetch for", qids.length, "QIDs");

const SPARQL = "https://query.wikidata.org/sparql";
async function fetchP569(batch) {
  const values = batch.map((q) => `wd:${q}`).join(" ");
  const query = `
SELECT ?item ?dob WHERE {
  VALUES ?item { ${values} }
  ?item p:P569 ?stmt .
  ?stmt psv:P569 ?node .
  ?node wikibase:timeValue ?dob .
}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`${SPARQL}?format=json&query=${encodeURIComponent(query)}`, {
      headers: { "User-Agent": "DraftBaller-M1-p569/1.0" },
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 8000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`SPARQL ${res.status}`);
    return res.json();
  }
  throw new Error("SPARQL 429 exhausted");
}

let merged = 0;
for (let i = 0; i < qids.length; i += 40) {
  const batch = qids.slice(i, i + 40);
  const data = await fetchP569(batch);
  for (const b of data.results?.bindings ?? []) {
    const qid = b.item.value.split("/").pop();
    const dob = b.dob.value.slice(0, 10);
    const row = fixture.identitiesByQid[qid];
    if (!row) continue;
    row.birthDate = dob;
    merged++;
  }
  console.log("progress", i + batch.length, "merged", merged);
  await new Promise((r) => setTimeout(r, 1200));
}
fs.writeFileSync(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`);
console.log("done", merged);