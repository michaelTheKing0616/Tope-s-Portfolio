#!/usr/bin/env node
/**
 * Map M1 club-season rows to Wikidata club QIDs via en.wikipedia pageprops (wikibase_item).
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const fixturePath = path.join(ROOT, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
const snapDir = path.join(ROOT, "data/snapshots/v1-m1-coverage-1-2026-12-29");
const catalogue = JSON.parse(
  fs.readFileSync(path.join(snapDir, "catalogue/club-seasons.json"), "utf8"),
);
const clubMap = JSON.parse(
  fs.readFileSync(path.join(ROOT, "data/curated/m1-results-club-map.json"), "utf8"),
).byLeagueSeason;
const m1c2 = JSON.parse(
  fs.readFileSync(path.join(ROOT, "data/curated/m1-coverage-2.json"), "utf8"),
);
const m1Leagues = new Set(Object.keys(m1c2.leagueSeasonCompetitionEditions));

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function resolveTitlesViaWikipedia(titles) {
  const out = new Map();
  const unique = [...new Set(titles)];
  const chunkSize = 8;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const expanded = new Set();
    for (const title of chunk) {
      expanded.add(title);
      if (!/\bFC\b|F\.C\./i.test(title)) {
        expanded.add(`${title} F.C.`);
        expanded.add(`${title} FC`);
      }
    }
    const url = `https://en.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&format=json&titles=${[...expanded]
      .map((t) => encodeURIComponent(t))
      .join("|")}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "DraftBaller-M1-club-qid/1.0" },
    });
    if (!res.ok) {
      console.warn("wikipedia batch failed", res.status);
      await sleep(2000);
      continue;
    }
    const data = await res.json();
    const pages = data.query?.pages ?? {};
    const qidByWikiTitle = new Map();
    for (const page of Object.values(pages)) {
      const qid = page.pageprops?.wikibase_item;
      if (qid && page.title) qidByWikiTitle.set(page.title.toLowerCase(), qid);
    }
    for (const title of chunk) {
      const candidates = [title, `${title} F.C.`, `${title} FC`].map((t) => t.toLowerCase());
      for (const c of candidates) {
        if (qidByWikiTitle.has(c)) {
          out.set(title, qidByWikiTitle.get(c));
          fixture.titleToQid[title] = qidByWikiTitle.get(c);
          break;
        }
      }
    }
    await sleep(400);
  }
  return out;
}

const clubSeasonToTitle = new Map();
for (const cat of catalogue) {
  if (!cat.leagueSeasonId || !m1Leagues.has(cat.leagueSeasonId)) continue;
  const bucket = clubMap[cat.leagueSeasonId];
  if (!bucket) continue;
  for (const r of Object.values(bucket)) {
    if (r.clubSeasonId === cat.clubSeasonId) {
      clubSeasonToTitle.set(cat.clubSeasonId, r.wikipediaClubTitle ?? r.clubDisplayName);
      break;
    }
  }
}

const titleQid = await resolveTitlesViaWikipedia([...clubSeasonToTitle.values()]);
const out = {};
for (const [clubSeasonId, title] of clubSeasonToTitle) {
  const qid = titleQid.get(title);
  if (qid) out[clubSeasonId] = qid;
}
fixture.clubSeasonQidByClubSeasonId = out;
fs.writeFileSync(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`);
console.log(
  "clubSeasonQidByClubSeasonId",
  Object.keys(out).length,
  "/",
  clubSeasonToTitle.size,
  "man utd",
  out["manchester-united-1998-99"],
);