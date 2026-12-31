#!/usr/bin/env node
/** Fill birthDateByWikipediaTitle in pipeline-build.json from player article infoboxes. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
fixture.birthDateByWikipediaTitle = fixture.birthDateByWikipediaTitle ?? {};

const { loadSnapshotFromDir } = await import("../packages/data/src/index.ts");
const { extractBirthDateFromPlayerInfobox } = await import(
  "../packages/pipeline/src/sources/wikipedia-player-infobox.ts"
);
const { normalizeBirthDateForAge } = await import(
  "../packages/pipeline/src/build/season-age.ts"
);

const snap = loadSnapshotFromDir(path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29"));
const m1c2 = JSON.parse(fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"));
const leagues = new Set(Object.keys(m1c2.leagueSeasonCompetitionEditions));
const catBy = new Map(snap.clubSeasonCatalogue.map((c) => [c.clubSeasonId, c]));

const titles = new Set();
for (const m of snap.clubSeasonMembersCcBySa) {
  const c = catBy.get(m.clubSeasonId);
  if (!c?.leagueSeasonId || !leagues.has(c.leagueSeasonId)) continue;
  if (m.appearances == null || m.ageAtSeasonStart != null) continue;
  if (m.wikipediaPlayerTitle) titles.add(m.wikipediaPlayerTitle);
}

const need = [...titles].filter((t) => !fixture.birthDateByWikipediaTitle[t]);
console.log("fetching birth dates for", need.length, "titles");

async function fetchHtml(title) {
  const url = `https://en.wikipedia.org/w/api.php?action=parse&prop=text&format=json&page=${encodeURIComponent(title)}`;
  const res = await fetch(url, { headers: { "User-Agent": "DraftBaller-M1-birth/1.0" } });
  if (!res.ok) throw new Error(`parse ${res.status}`);
  const data = await res.json();
  if (data.error) return undefined;
  return data.parse?.text?.["*"];
}

let ok = 0;
for (let i = 0; i < need.length; i++) {
  const title = need[i];
  try {
    const html = await fetchHtml(title);
    if (!html) continue;
    const raw = extractBirthDateFromPlayerInfobox(html);
    const iso = raw && normalizeBirthDateForAge(raw);
    if (iso) {
      fixture.birthDateByWikipediaTitle[title] = iso;
      ok++;
    }
  } catch (e) {
    console.warn("fail", title, e.message);
  }
  if (i % 25 === 0) {
    fs.writeFileSync(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`);
    console.log("progress", i, ok);
  }
  await new Promise((r) => setTimeout(r, 350));
}
fs.writeFileSync(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`);
console.log("stored birth dates", ok);