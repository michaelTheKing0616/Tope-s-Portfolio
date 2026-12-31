#!/usr/bin/env node
/** Add Wikidata QIDs for Wikipedia player titles found on international squad pins. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"));
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
fixture.titleToQid = fixture.titleToQid ?? {};

const { extractInternationalSquadsFromHtml } = await import(
  "../packages/pipeline/src/sources/wikipedia.ts"
);
const { fetchWikidataQidsForTitles, writeWikidataFixtureBundle } = await import(
  "../packages/pipeline/src/sources/wikidata.ts"
);
const { getInternationalTournament } = await import("@draftballer/domain");

const titles = new Set();
for (const p of cfg.wikipediaInternationalPages ?? []) {
  const pinPath = path.join(root, "data/pins/wikipedia-parse", `${p.tournamentId}.json`);
  if (!fs.existsSync(pinPath)) continue;
  const { html } = JSON.parse(fs.readFileSync(pinPath, "utf8"));
  const meta = getInternationalTournament(p.tournamentId);
  const sections = extractInternationalSquadsFromHtml(html, {
    expectedTeamCount: meta?.teamCount ?? 24,
  });
  for (const s of sections) {
    for (const r of s.rows) {
      if (r.wikipediaPlayerTitle) titles.add(r.wikipediaPlayerTitle);
    }
  }
}

const missing = [...titles].filter((t) => !fixture.titleToQid[t]);
console.log("Titles on intl pins:", titles.size, "missing QID:", missing.length);
const chunk = 40;
for (let i = 0; i < missing.length; i += chunk) {
  const batch = missing.slice(i, i + chunk);
  const map = await fetchWikidataQidsForTitles(batch);
  for (const t of batch) {
    const qid = map.get(t);
    if (qid) fixture.titleToQid[t] = qid;
  }
  writeWikidataFixtureBundle(fixture, root);
  console.log(`  ${Math.min(i + chunk, missing.length)}/${missing.length}`);
}
console.log("Done. titleToQid size", Object.keys(fixture.titleToQid).length);