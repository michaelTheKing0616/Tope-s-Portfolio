#!/usr/bin/env npx tsx
/** Merge Wikipedia revision pins from data/pins/wikipedia-parse into sources.lock.json */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { loadM1CoverageConfig } from "../packages/pipeline/src/config/m1-coverage.js";
import { loadM1Coverage2Config } from "../packages/pipeline/src/config/m1-coverage-2.js";

const root = draftballerRoot();
const lockPath = path.join(root, "data/sources.lock.json");
const pinsDir = path.join(root, "data/pins/wikipedia-parse");
type WikiPin = {
  title: string;
  revisionId: number;
  wikiLanguage?: string;
  pageUrl?: string;
  licence?: string;
  droppedFromM1?: boolean;
  droppedReason?: string;
};

const lock = JSON.parse(fs.readFileSync(lockPath, "utf8")) as {
  schemaVersion: number;
  wikipedia: Record<string, WikiPin>;
  wikipediaDropped?: Record<string, WikiPin>;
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

function mergePinFile(pinId: string) {
  const cpin = path.join(pinsDir, `${pinId}.json`);
  if (!fs.existsSync(cpin)) return;
  const { meta } = JSON.parse(fs.readFileSync(cpin, "utf8")) as {
    meta: { title: string; revisionId?: number; wikiLanguage?: string; pageUrl?: string; licence?: string };
  };
  if (meta.revisionId) {
    lock.wikipedia[pinId] = {
      title: meta.title,
      revisionId: meta.revisionId,
      wikiLanguage: meta.wikiLanguage ?? "en",
      pageUrl: meta.pageUrl,
      licence: meta.licence ?? "CC-BY-SA-4.0",
    };
  }
}

const activeIds = new Set<string>();
for (const ls of cfg.leagueSeasons) {
  activeIds.add(ls.leagueSeasonId);
  for (const club of ls.clubs) activeIds.add(club.clubSeasonId);
}
const m1c2 = loadM1Coverage2Config(root);
if (m1c2) {
  for (const p of m1c2.wikipediaInternationalPages) {
    activeIds.add(p.tournamentId);
    mergePinFile(p.tournamentId);
  }
  for (const a of m1c2.awardWikipediaPages ?? []) {
    activeIds.add(a.pinId);
    mergePinFile(a.pinId);
  }
  const wikiUcl = (
    m1c2 as { uefaChampionsLeagueWikipediaPages?: Array<{ pinId: string }> }
  ).uefaChampionsLeagueWikipediaPages;
  for (const u of wikiUcl ?? []) {
    activeIds.add(u.pinId);
    mergePinFile(u.pinId);
  }
  const wikiUel = (
    m1c2 as { uefaEuropaLeagueWikipediaPages?: Array<{ pinId: string }> }
  ).uefaEuropaLeagueWikipediaPages;
  for (const u of wikiUel ?? []) {
    activeIds.add(u.pinId);
    mergePinFile(u.pinId);
  }
}
const cupPath = path.join(root, "data/curated/m1-cup-finals.json");
if (fs.existsSync(cupPath)) {
  const cup = JSON.parse(fs.readFileSync(cupPath, "utf8")) as {
    finals?: Array<{ pinId: string }>;
  };
  for (const fin of cup.finals ?? []) {
    activeIds.add(fin.pinId);
    mergePinFile(fin.pinId);
  }
}
const droppedLeagueIds = new Set(["eng-first-division-1987-88", "esp-la-liga-1998-99"]);
lock.wikipediaDropped = lock.wikipediaDropped ?? {};
const surveyPath = path.join(root, "data/curated/m1-survey-results.json");
const surveyClubIds = new Set<string>();
if (fs.existsSync(surveyPath)) {
  const survey = JSON.parse(fs.readFileSync(surveyPath, "utf8")) as {
    candidates?: Array<{ leagueSeasonId: string; clubs?: Array<{ clubSeasonId?: string }> }>;
  };
  for (const cand of survey.candidates ?? []) {
    if (!droppedLeagueIds.has(cand.leagueSeasonId)) continue;
    for (const club of cand.clubs ?? []) {
      if (club.clubSeasonId) surveyClubIds.add(club.clubSeasonId);
    }
  }
}
for (const [key, entry] of Object.entries({ ...lock.wikipedia })) {
  if (activeIds.has(key)) continue;
  const isDropped =
    droppedLeagueIds.has(key) ||
    surveyClubIds.has(key) ||
    (key.endsWith("-1987-88") && !activeIds.has(key));
  if (!isDropped) continue;
  lock.wikipediaDropped[key] = {
    ...entry,
    droppedFromM1: true,
    droppedReason: "Step-5 / survey candidate only — not in six-season M1 ingest",
  };
  delete lock.wikipedia[key];
}

fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
console.log("Updated sources.lock.json wikipedia pins");