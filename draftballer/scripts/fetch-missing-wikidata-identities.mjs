#!/usr/bin/env node
/** Fetch identitiesByQid rows (incl. P569 birthDate) for titleToQid targets missing birthDate. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
fixture.identitiesByQid = fixture.identitiesByQid ?? {};

const { fetchIdentitiesForQidsFromLive, writeWikidataFixtureBundle, isStubWikidataIdentity } =
  await import("../packages/pipeline/src/sources/wikidata.ts");

const qids = [...new Set(Object.values(fixture.titleToQid ?? {}))].filter(Boolean);
const targets = qids.filter((q) => {
  const row = fixture.identitiesByQid[q];
  return !row || isStubWikidataIdentity(row) || !row.birthDate;
});
const missingRows = qids.filter((q) => !fixture.identitiesByQid[q]);
for (const q of missingRows) {
  if (!targets.includes(q)) targets.push(q);
}

console.log("Fetching identities for", targets.length, "of", qids.length, "title-mapped QIDs");
const chunk = 5;
let merged = 0;
for (let i = 0; i < targets.length; i += chunk) {
  const batch = targets.slice(i, i + chunk);
  let live;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      live = await fetchIdentitiesForQidsFromLive(batch);
      break;
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
    }
  }
  for (const qid of batch) {
    const row = live.get(qid);
    if (row && !isStubWikidataIdentity(row)) {
      fixture.identitiesByQid[qid] = row;
      merged++;
    }
  }
  if ((i / chunk) % 20 === 0) {
    writeWikidataFixtureBundle(fixture, root);
    console.log("progress", i, "/", targets.length, "merged", merged);
  }
  await new Promise((r) => setTimeout(r, 400));
}
writeWikidataFixtureBundle(fixture, root);
console.log("done merged", merged);