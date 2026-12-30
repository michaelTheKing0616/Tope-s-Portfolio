#!/usr/bin/env npx tsx
/**
 * Keep sources.lock.json wikipedia entries aligned with pins used by pipeline + step-5 measurement.
 * Every remaining row has title, revisionId, wikiLanguage, pageUrl, licence.
 */
import fs from "node:fs";
import path from "node:path";
import { curatedPoolPath, draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { sourcesLockPath } from "../packages/pipeline/src/config/sources-lock.js";
import { loadM1CoverageConfig } from "../packages/pipeline/src/config/m1-coverage.js";

const root = draftballerRoot();
const lockPath = sourcesLockPath(root);
const pinsDir = path.join(root, "data/pins/wikipedia-parse");

type WikiLockEntry = {
  title: string;
  revisionId: number;
  wikiLanguage: string;
  pageUrl: string;
  licence: string;
};

type LockFile = {
  schemaVersion: 1;
  wikipedia: Record<string, WikiLockEntry>;
  wikipediaDropped?: Record<string, WikiLockEntry & { droppedFromM1?: boolean; droppedReason?: string }>;
  git?: Record<string, unknown>;
};

const LICENCE = "CC-BY-SA-4.0";

function pinMeta(pinId: string): WikiLockEntry | undefined {
  const p = path.join(pinsDir, `${pinId}.json`);
  if (!fs.existsSync(p)) return undefined;
  const { meta } = JSON.parse(fs.readFileSync(p, "utf8")) as {
    meta: {
      title: string;
      revisionId?: number;
      wikiLanguage?: string;
      pageUrl?: string;
      licence?: string;
    };
  };
  if (!meta.revisionId || !meta.title) return undefined;
  const lang = meta.wikiLanguage ?? "en";
  const pageUrl =
    meta.pageUrl ??
    `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(meta.title.replace(/ /g, "_"))}`;
  return {
    title: meta.title,
    revisionId: meta.revisionId,
    wikiLanguage: lang,
    pageUrl,
    licence: meta.licence ?? LICENCE,
  };
}

function collectPipelineIds(): Set<string> {
  const ids = new Set<string>();
  const curated = JSON.parse(fs.readFileSync(curatedPoolPath(root), "utf8")) as {
    clubSeasons: Array<{ clubSeasonId: string }>;
    wikipediaInternationalPages: Array<{ tournamentId: string }>;
  };
  for (const cs of curated.clubSeasons) ids.add(cs.clubSeasonId);
  for (const p of curated.wikipediaInternationalPages) ids.add(p.tournamentId);

  const m1 = loadM1CoverageConfig(root);
  if (m1) {
    for (const ls of m1.leagueSeasons) {
      ids.add(ls.leagueSeasonId);
      for (const c of ls.clubs) {
        if (c.clubSeasonId) ids.add(c.clubSeasonId);
      }
    }
  }

  const step5Path = path.join(root, "data/curated/m1-step5-club-ids.json");
  if (fs.existsSync(step5Path)) {
    const step5 = JSON.parse(fs.readFileSync(step5Path, "utf8")) as { clubSeasonIds?: string[] };
    for (const id of step5.clubSeasonIds ?? []) ids.add(id);
  }

  return ids;
}

const lock = JSON.parse(fs.readFileSync(lockPath, "utf8")) as LockFile;
const needed = collectPipelineIds();
const next: Record<string, WikiLockEntry> = {};
const dropped = { ...(lock.wikipediaDropped ?? {}) };

for (const id of needed) {
  const fromPin = pinMeta(id);
  if (fromPin) {
    next[id] = fromPin;
    continue;
  }
  const legacy = lock.wikipedia[id];
  if (legacy?.revisionId && legacy.title) {
    const merged = {
      title: legacy.title,
      revisionId: legacy.revisionId,
      wikiLanguage: legacy.wikiLanguage ?? "en",
      pageUrl:
        legacy.pageUrl ??
        `https://${legacy.wikiLanguage ?? "en"}.wikipedia.org/wiki/${encodeURIComponent(legacy.title.replace(/ /g, "_"))}`,
      licence: legacy.licence ?? LICENCE,
    };
    if (!pinMeta(id)) {
      console.warn(`warn: ${id} needed but missing pin file`);
    }
    next[id] = merged;
  } else {
    console.warn(`warn: ${id} needed but no pin or lock metadata`);
  }
}

for (const [id, entry] of Object.entries(lock.wikipedia)) {
  if (needed.has(id)) continue;
  const fromPin = pinMeta(id);
  if (fromPin) {
    dropped[id] = { ...fromPin, droppedFromM1: true, droppedReason: "Not in active pipeline lock set" };
  }
}

lock.wikipedia = next;
lock.wikipediaDropped = dropped;
fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
console.log(`sources.lock.json: ${Object.keys(next).length} wikipedia rows (complete metadata)`);