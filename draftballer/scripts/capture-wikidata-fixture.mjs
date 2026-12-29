#!/usr/bin/env node
/** One-off: fetch Wikidata + title map for curated pool and write data/fixtures/wikidata/pipeline-build.json */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
if (fs.existsSync(fixturePath)) fs.unlinkSync(fixturePath);
const { fetchWikidataQidsForTitles, fetchIdentitiesForQids, writeWikidataFixtureBundle } =
  await import("../packages/pipeline/src/sources/wikidata.ts");

const titles = new Set();
const snapRoot = path.join(root, "data/snapshots");
const snapId = fs
  .readdirSync(snapRoot)
  .filter((n) => n !== "building" && fs.statSync(path.join(snapRoot, n)).isDirectory())
  .sort()
  .pop();
const membersPath = path.join(snapRoot, snapId, "cc-by-sa/club-season-members.json");
const members = JSON.parse(fs.readFileSync(membersPath, "utf8"));
for (const m of members) {
  if (m.wikipediaPlayerTitle) titles.add(m.wikipediaPlayerTitle);
}
const intlPath = path.join(snapRoot, snapId, "international/squads.json");
const intl = JSON.parse(fs.readFileSync(intlPath, "utf8"));
for (const s of intl) {
  if (s.wikipediaPlayerTitle) titles.add(s.wikipediaPlayerTitle);
}
const titleToQid = await fetchWikidataQidsForTitles([...titles]);
const qids = [...new Set(titleToQid.values())];
const identities = await fetchIdentitiesForQids(qids);
const identitiesByQid = {};
for (const [qid, row] of identities) identitiesByQid[qid] = row;

const bundle = {
  schemaVersion: 1,
  titleToQid: Object.fromEntries(titleToQid),
  identitiesByQid,
  humanQids: qids,
  nonHumanQids: [],
};

writeWikidataFixtureBundle(bundle, root);
console.log("wrote pipeline-build.json", "titles", titleToQid.size, "qids", qids.length);