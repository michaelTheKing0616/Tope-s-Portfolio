/**
 * Collect Wikipedia player titles from M1 club-season squad pins and resolve QIDs into pipeline-build.json.
 */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { loadM1Coverage2Config } from "../packages/pipeline/src/config/m1-coverage-2.js";
import { loadM1CoverageConfig } from "../packages/pipeline/src/config/m1-coverage.js";
import { readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";
import { extractSquadRowsFromSeasonHtml } from "../packages/pipeline/src/sources/wikipedia.js";
import { fetchWikidataQidsForTitles } from "../packages/pipeline/src/sources/wikidata.js";

const root = draftballerRoot();
const cfg2 = loadM1Coverage2Config(root);
const cfg1 = loadM1CoverageConfig(root);
if (!cfg2 || !cfg1?.leagueSeasons?.length) throw new Error("M1 coverage config missing");
const m1LeagueSeasonIds = new Set(Object.keys(cfg2.leagueSeasonCompetitionEditions));

const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as {
  titleToQid: Record<string, string>;
};

const titles = new Set<string>();
const unresolvedSamples: Array<{ title?: string; displayName: string; clubSeasonId: string; reason: string }> =
  [];

for (const ls of cfg1.leagueSeasons) {
  if (!m1LeagueSeasonIds.has(ls.leagueSeasonId)) continue;
  for (const club of ls.clubs) {
    const pinId = club.clubSeasonId;
    if (!pinId) continue;
    const pin = readPinnedWikipediaParse(pinId);
    if (!pin) {
      unresolvedSamples.push({
        displayName: club.clubDisplayName,
        clubSeasonId: pinId,
        reason: "missing-pin",
      });
      continue;
    }
    const lang = pin.meta.wikiLanguage ?? "en";
    const rows = extractSquadRowsFromSeasonHtml(pin.html, { wikiLanguage: lang });
    for (const row of rows) {
      if (row.wikipediaPlayerTitle) titles.add(row.wikipediaPlayerTitle);
      else if (row.displayName) {
        unresolvedSamples.push({
          displayName: row.displayName,
          clubSeasonId: pinId,
          reason: "no-wikipedia-link-in-squad-table",
        });
      }
    }
  }
}

console.log("unique squad-linked titles", titles.size);
const map = await fetchWikidataQidsForTitles([...titles]);
let added = 0;
for (const [title, qid] of map) {
  if (!fixture.titleToQid[title]) {
    fixture.titleToQid[title] = qid;
    added++;
  }
}

const stillMissing = [...titles].filter((t) => !fixture.titleToQid[t] && !map.has(t));
for (const t of stillMissing.slice(0, 500)) {
  unresolvedSamples.push({ title: t, displayName: t, clubSeasonId: "—", reason: "no-wikidata-sitelink" });
}

fs.writeFileSync(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`);
const reportPath = path.join(root, "data/curated/m1-qid-unresolved.json");
fs.writeFileSync(
  reportPath,
  `${JSON.stringify(
    {
      schemaVersion: 1,
      squadLinkedTitles: titles.size,
      resolved: map.size,
      titleToQidAdded: added,
      unresolvedTitleCount: stillMissing.length,
      unresolvedSamples: unresolvedSamples.slice(0, 200),
    },
    null,
    2,
  )}\n`,
);

console.log("titleToQid added", added, "unresolved titles", stillMissing.length, "report", reportPath);