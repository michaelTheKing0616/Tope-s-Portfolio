/**
 * Build european club fixtures for M1 scope (openfootball CL + Wikipedia CL season pages).
 */
import fs from "node:fs";
import path from "node:path";
import { loadM1Coverage2Config } from "../packages/pipeline/src/config/m1-coverage-2.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { loadSourcesLock } from "../packages/pipeline/src/config/sources-lock.js";
import { readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";
import {
  ensureChampionsLeagueRepo,
  loadChampionsLeagueEdition,
} from "../packages/pipeline/src/sources/openfootball-champions-league.js";
import {
  extractUclSeasonFixturesFromWikipedia,
  isPlausibleEuropeanClubIdent,
} from "../packages/pipeline/src/sources/recognition-wikipedia.js";

const root = draftballerRoot();
const cfg = loadM1Coverage2Config(root);
if (!cfg) throw new Error("m1-coverage-2.json missing");

const lock = loadSourcesLock(root);
const cache = path.join(root, "data/cache/raw");
const all: Array<Record<string, unknown>> = [];
const openfootballEditionIds = new Set<string>();

const ofCfg = (
  cfg as {
    openfootballChampionsLeagueFolders?: Array<{
      folder: string;
      competitionEditionId: string;
      seasonLabel: string;
    }>;
    uefaChampionsLeagueWikipediaPages?: Array<{
      pinId: string;
      competitionEditionId: string;
      seasonLabel: string;
    }>;
  }
).openfootballChampionsLeagueFolders;
if (ofCfg?.length) {
  const repo = ensureChampionsLeagueRepo(
    cache,
    lock?.git?.["openfootball-champions-league"]?.commitSha as string | undefined,
  );
  for (const row of ofCfg) {
    const fixtures = loadChampionsLeagueEdition(
      repo,
      row.folder,
      row.competitionEditionId,
      row.seasonLabel,
    );
    all.push(...fixtures);
    if (fixtures.length >= 60) openfootballEditionIds.add(row.competitionEditionId);
    console.log("openfootball", row.folder, fixtures.length);
  }
}

for (const row of (
  cfg as {
    uefaChampionsLeagueWikipediaPages?: Array<{
      pinId: string;
      competitionEditionId: string;
      seasonLabel: string;
    }>;
  }
).uefaChampionsLeagueWikipediaPages ?? []) {
  if (openfootballEditionIds.has(row.competitionEditionId)) {
    console.log("wikipedia-skip-openfootball", row.pinId);
    continue;
  }
  const pin = readPinnedWikipediaParse(row.pinId);
  if (!pin) {
    console.warn("missing pin", row.pinId);
    continue;
  }
  const fixtures = extractUclSeasonFixturesFromWikipedia(pin.html, {
    competitionEditionId: row.competitionEditionId,
    seasonLabel: row.seasonLabel,
    pinId: row.pinId,
    pageUrl: pin.meta.pageUrl,
    revisionId: pin.meta.revisionId,
  }).filter(
    (f) =>
      isPlausibleEuropeanClubIdent(f.homeClubIdent) &&
      isPlausibleEuropeanClubIdent(f.awayClubIdent),
  );
  all.push(...fixtures);
  console.log("wikipedia", row.pinId, fixtures.length);
}

for (const row of (
  cfg as {
    uefaEuropaLeagueWikipediaPages?: Array<{
      pinId: string;
      competitionEditionId: string;
      seasonLabel: string;
    }>;
  }
).uefaEuropaLeagueWikipediaPages ?? []) {
  const pin = readPinnedWikipediaParse(row.pinId);
  if (!pin) {
    console.warn("missing pin", row.pinId);
    continue;
  }
  const fixtures = extractUclSeasonFixturesFromWikipedia(pin.html, {
    competitionEditionId: row.competitionEditionId,
    seasonLabel: row.seasonLabel,
    pinId: row.pinId,
    pageUrl: pin.meta.pageUrl,
    revisionId: pin.meta.revisionId,
  }).filter(
    (f) =>
      isPlausibleEuropeanClubIdent(f.homeClubIdent) &&
      isPlausibleEuropeanClubIdent(f.awayClubIdent),
  );
  all.push(...fixtures);
  console.log("wikipedia-uel", row.pinId, fixtures.length);
}

const dest = path.join(root, "data/fixtures/european-club/m1-scope.json");
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, `${JSON.stringify({ schemaVersion: 1, fixtures: all }, null, 2)}\n`);
console.log("Wrote", all.length, "fixtures to", dest);