#!/usr/bin/env node
/** Refresh identitiesByQid in pipeline-build.json from live Wikidata (P1532 then P27). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));

const {
  fetchIdentitiesForQidsFromLive,
  writeWikidataFixtureBundle,
  isStubWikidataIdentity,
} = await import("../packages/pipeline/src/sources/wikidata.ts");

const { loadLatestSnapshot } = await import("../packages/data/src/index.ts");
process.env.DRAFTBALLER_ROOT = root;
const snapshotQids = loadLatestSnapshot(root).playersCc0
  .map((p) => p.wikidataQid)
  .filter(Boolean);

const qids = [
  ...new Set([
    ...Object.values(fixture.titleToQid),
    ...Object.keys(fixture.identitiesByQid ?? {}),
    ...snapshotQids,
  ]),
].sort();

const targets = qids.filter((qid) => isStubWikidataIdentity(fixture.identitiesByQid?.[qid]));
if (!targets.length) {
  console.log("All QIDs have identity rows with nationalities; nothing to refresh.");
  process.exit(0);
}

console.log("Fetching", targets.length, "QIDs from Wikidata (of", qids.length, "total)…");

let merged = 0;
const chunk = 5;
for (let i = 0; i < targets.length; i += chunk) {
  const batch = targets.slice(i, i + chunk);
  const live = await fetchIdentitiesForQidsFromLive(batch);
  for (const qid of batch) {
    const row = live.get(qid);
    if (row && !isStubWikidataIdentity(row)) {
      fixture.identitiesByQid[qid] = row;
      merged += 1;
    }
  }
  writeWikidataFixtureBundle(fixture, root);
  console.log(`  ${Math.min(i + chunk, targets.length)}/${targets.length} (merged ${merged})`);
}

console.log("Updated", merged, "identity rows in", fixturePath);