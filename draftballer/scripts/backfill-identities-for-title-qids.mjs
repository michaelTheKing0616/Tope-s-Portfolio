#!/usr/bin/env node
/** Ensure every titleToQid target has a non-stub identitiesByQid row (for snapshot integrity). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
fixture.identitiesByQid = fixture.identitiesByQid ?? {};

const { loadSnapshotFromDir } = await import("../packages/data/src/index.ts");
const {
  fetchIdentitiesForQidsFromLive,
  writeWikidataFixtureBundle,
  isStubWikidataIdentity,
} = await import("../packages/pipeline/src/sources/wikidata.ts");

const snap = loadSnapshotFromDir(
  path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29"),
);
const need = [
  ...new Set(
    snap.playersCc0.map((p) => p.wikidataQid).filter(Boolean),
  ),
].filter((q) => !fixture.identitiesByQid[q] || isStubWikidataIdentity(fixture.identitiesByQid[q]));

console.log("Backfilling", need.length, "QIDs");
const chunk = 8;
for (let i = 0; i < need.length; i += chunk) {
  const batch = need.slice(i, i + chunk);
  let live;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      live = await fetchIdentitiesForQidsFromLive(batch);
      break;
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
  for (const qid of batch) {
    const row = live.get(qid);
    if (row && !isStubWikidataIdentity(row)) fixture.identitiesByQid[qid] = row;
    else {
      const p = snap.playersCc0.find((x) => x.wikidataQid === qid);
      fixture.identitiesByQid[qid] = {
        qid,
        displayName: p?.displayName ?? qid,
        nationalities: p?.nationalities?.length ? p.nationalities : ["Unknown"],
        positions: p?.positions ?? [],
      };
    }
  }
  writeWikidataFixtureBundle(fixture, root);
  console.log(`  ${Math.min(i + chunk, need.length)}/${need.length}`);
}
console.log("Done");