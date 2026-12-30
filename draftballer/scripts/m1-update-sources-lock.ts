#!/usr/bin/env npx tsx
/** Merge Wikipedia revision pins from data/pins/wikipedia-parse into sources.lock.json */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { loadM1CoverageConfig } from "../packages/pipeline/src/config/m1-coverage.js";

const root = draftballerRoot();
const lockPath = path.join(root, "data/sources.lock.json");
const pinsDir = path.join(root, "data/pins/wikipedia-parse");
const lock = JSON.parse(fs.readFileSync(lockPath, "utf8")) as {
  schemaVersion: number;
  wikipedia: Record<
    string,
    { title: string; revisionId: number; wikiLanguage?: string; pageUrl?: string; licence?: string }
  >;
  git: Record<string, unknown>;
};

const cfg = loadM1CoverageConfig();
if (!cfg) throw new Error("m1-coverage-1.json missing");

for (const ls of cfg.leagueSeasons) {
  const pin = path.join(pinsDir, `${ls.leagueSeasonId}.json`);
  if (fs.existsSync(pin)) {
    const { meta } = JSON.parse(fs.readFileSync(pin, "utf8")) as {
      meta: { title: string; revisionId?: number; wikiLanguage?: string; pageUrl?: string; licence?: string };
    };
    if (meta.revisionId) {
      lock.wikipedia[ls.leagueSeasonId] = {
        title: meta.title,
        revisionId: meta.revisionId,
        wikiLanguage: meta.wikiLanguage ?? "en",
        pageUrl: meta.pageUrl,
        licence: meta.licence ?? "CC-BY-SA-4.0",
      };
    }
  }
  for (const club of ls.clubs) {
    const cpin = path.join(pinsDir, `${club.clubSeasonId}.json`);
    if (!fs.existsSync(cpin)) continue;
    const { meta } = JSON.parse(fs.readFileSync(cpin, "utf8")) as {
      meta: { title: string; revisionId?: number; wikiLanguage?: string; pageUrl?: string; licence?: string };
    };
    if (meta.revisionId) {
      lock.wikipedia[club.clubSeasonId] = {
        title: meta.title,
        revisionId: meta.revisionId,
        wikiLanguage: meta.wikiLanguage ?? "en",
        pageUrl: meta.pageUrl,
        licence: meta.licence ?? "CC-BY-SA-4.0",
      };
    }
  }
}

fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
console.log("Updated sources.lock.json wikipedia pins");