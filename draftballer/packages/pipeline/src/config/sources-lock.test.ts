import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { curatedPoolPath, draftballerRoot } from "./paths.js";
import { loadM1CoverageConfig } from "./m1-coverage.js";
import { loadM1Coverage2Config } from "./m1-coverage-2.js";
import { sourcesLockPath, type WikipediaLockEntry } from "./sources-lock.js";

function requiredLockIds(root: string): Set<string> {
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
  const m1c2 = loadM1Coverage2Config(root);
  if (m1c2) {
    for (const p of m1c2.wikipediaInternationalPages) ids.add(p.tournamentId);
    for (const a of m1c2.awardWikipediaPages ?? []) ids.add(a.pinId);
    for (const u of (m1c2 as { uefaChampionsLeagueWikipediaPages?: Array<{ pinId: string }> })
      .uefaChampionsLeagueWikipediaPages ?? []) {
      ids.add(u.pinId);
    }
    for (const u of (m1c2 as { uefaEuropaLeagueWikipediaPages?: Array<{ pinId: string }> })
      .uefaEuropaLeagueWikipediaPages ?? []) {
      ids.add(u.pinId);
    }
  }
  const cupPath = path.join(root, "data/curated/m1-cup-finals.json");
  if (fs.existsSync(cupPath)) {
    const cup = JSON.parse(fs.readFileSync(cupPath, "utf8")) as {
      finals?: Array<{ pinId: string }>;
    };
    for (const fin of cup.finals ?? []) ids.add(fin.pinId);
  }
  const step5Path = path.join(root, "data/curated/m1-step5-club-ids.json");
  if (fs.existsSync(step5Path)) {
    const step5 = JSON.parse(fs.readFileSync(step5Path, "utf8")) as { clubSeasonIds?: string[] };
    for (const id of step5.clubSeasonIds ?? []) ids.add(id);
  }
  return ids;
}

function assertComplete(entry: WikipediaLockEntry, id: string): void {
  expect(entry.title, `${id} title`).toBeTruthy();
  expect(entry.revisionId, `${id} revisionId`).toBeGreaterThan(0);
  expect(entry.wikiLanguage, `${id} wikiLanguage`).toBeTruthy();
  expect(entry.pageUrl, `${id} pageUrl`).toMatch(/^https:\/\//);
  expect(entry.licence, `${id} licence`).toBeTruthy();
}

describe("sources.lock.json", () => {
  const root = draftballerRoot();
  const lock = JSON.parse(fs.readFileSync(sourcesLockPath(root), "utf8")) as {
    wikipedia: Record<string, WikipediaLockEntry>;
  };
  const pinDir = path.join(root, "data/pins/wikipedia-parse");

  it("has complete metadata on every active wikipedia row", () => {
    for (const [id, entry] of Object.entries(lock.wikipedia)) {
      assertComplete(entry, id);
    }
  });

  it("has a pin file for every id required by pipeline config", () => {
    for (const id of requiredLockIds(root)) {
      expect(fs.existsSync(path.join(pinDir, `${id}.json`)), `pin ${id}`).toBe(true);
      expect(lock.wikipedia[id], `lock ${id}`).toBeDefined();
    }
  });
});