#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));

const { loadLatestSnapshot } = await import("../packages/data/src/index.ts");
process.env.DRAFTBALLER_ROOT = root;
const {
  fetchIdentitiesForQidsFromLive,
  writeWikidataFixtureBundle,
  isStubWikidataIdentity,
} = await import("../packages/pipeline/src/sources/wikidata.ts");

const bundle = loadLatestSnapshot(root);
const missing = [
  ...new Set(
    bundle.playersCc0
      .map((p) => p.wikidataQid)
      .filter((qid) => Boolean(qid && isStubWikidataIdentity(fixture.identitiesByQid?.[qid]))),
  ),
];

console.log("Patching", missing.length, "missing/stub QIDs");
for (const qid of missing) {
  const live = await fetchIdentitiesForQidsFromLive([qid]);
  const row = live.get(qid);
  if (row && !isStubWikidataIdentity(row)) {
    fixture.identitiesByQid[qid] = row;
    console.log("  ok", qid, row.nationalities);
  } else {
    console.warn("  still stub", qid, row);
  }
}
writeWikidataFixtureBundle(fixture, root);