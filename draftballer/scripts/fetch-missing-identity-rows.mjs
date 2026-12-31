#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const playersPath = path.join(
  root,
  "data/snapshots/v1-m1-coverage-1-2026-12-29/cc0/players.json",
);

const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
fixture.identitiesByQid = fixture.identitiesByQid ?? {};
const players = JSON.parse(fs.readFileSync(playersPath, "utf8"));

const need = players
  .filter((p) => {
    const q = p.wikidataQid;
    return Boolean(q && !fixture.identitiesByQid[q]);
  })
  .map((p) => p.wikidataQid);

const {
  fetchIdentitiesForQidsFromLive,
  writeWikidataFixtureBundle,
  isStubWikidataIdentity,
} = await import("../packages/pipeline/src/sources/wikidata.ts");

console.log("Fetching", need.length, "missing identity rows");
const chunk = 12;
let ok = 0;
for (let i = 0; i < need.length; i += chunk) {
  const batch = need.slice(i, i + chunk);
  let live;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      live = await fetchIdentitiesForQidsFromLive(batch, { chunkSize: 12 });
      break;
    } catch (e) {
      if (attempt === 4) throw e;
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
  for (const qid of batch) {
    const row = live.get(qid);
    if (row && !isStubWikidataIdentity(row)) {
      fixture.identitiesByQid[qid] = row;
      ok++;
    }
  }
  console.log(`  ${Math.min(i + chunk, need.length)}/${need.length} ok ${ok}`);
}
writeWikidataFixtureBundle(fixture, root);
console.log("done ok", ok, "still missing", need.length - ok);