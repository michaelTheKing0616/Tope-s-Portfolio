#!/usr/bin/env node
/** Resolve Wikipedia titles (with redirects) to QIDs and merge into pipeline-build.json */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://en.wikipedia.org/w/api.php";
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");

const titles = process.argv.slice(2);
if (!titles.length) {
  console.error("usage: node scripts/refresh-wikidata-title-qids.mjs <title>...");
  process.exit(1);
}

const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
const chunkSize = 40;
for (let i = 0; i < titles.length; i += chunkSize) {
  const chunk = titles.slice(i, i + chunkSize);
  const url = `${API}?action=query&redirects&prop=pageprops&ppprop=wikibase_item&titles=${chunk.map((t) => encodeURIComponent(t)).join("|")}&format=json&origin=*`;
  const res = await fetch(url);
  const data = await res.json();
  const redirects = new Map((data.query?.redirects ?? []).map((r) => [r.from, r.to]));
  for (const p of Object.values(data.query?.pages ?? {})) {
    const qid = p.pageprops?.wikibase_item;
    if (p.title && qid) fixture.titleToQid[p.title] = qid;
  }
  for (const t of chunk) {
    if (fixture.titleToQid[t]) continue;
    const to = redirects.get(t);
    if (to && fixture.titleToQid[to]) fixture.titleToQid[t] = fixture.titleToQid[to];
  }
  await new Promise((r) => setTimeout(r, 1200));
}

fs.writeFileSync(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`);
console.log("updated", fixturePath, "for", titles.length, "titles");