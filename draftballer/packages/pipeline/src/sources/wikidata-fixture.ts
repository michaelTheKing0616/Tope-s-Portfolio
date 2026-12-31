import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../config/paths.js";
import type { PlayerIdentityMeta } from "@draftballer/domain";
import type { WikidataIdentity } from "./wikidata.js";

export type WikidataClubSpell = {
  teamLabel: string;
  teamQid?: string;
  start?: string;
  end?: string;
};

export type WikidataFixtureBundle = {
  schemaVersion: 1;
  titleToQid: Record<string, string>;
  identitiesByQid: Record<string, WikidataIdentity>;
  humanQids: string[];
  nonHumanQids: string[];
  careerInternationalByQid?: Record<string, { caps?: number; goals?: number }>;
  careerInternationalWikipediaByQid?: Record<
    string,
    { caps?: number; goals?: number; pageUrl: string; revisionId?: number; lang: string }
  >;
  clubSeasonQidByClubSeasonId?: Record<string, string>;
  clubSpellsByQid?: Record<string, WikidataClubSpell[]>;
  birthDateByWikipediaTitle?: Record<string, string>;
  playerIdentityMetaByQid?: Record<string, PlayerIdentityMeta>;
  playerQidByPlayerId?: Record<string, string>;
};

let cached: WikidataFixtureBundle | undefined;

export function wikidataFixturePath(root = draftballerRoot()): string {
  return path.join(root, "data", "fixtures", "wikidata", "pipeline-build.json");
}

export function loadWikidataFixture(root = draftballerRoot()): WikidataFixtureBundle | undefined {
  if (cached) return cached;
  const p = wikidataFixturePath(root);
  if (!fs.existsSync(p)) return undefined;
  cached = JSON.parse(fs.readFileSync(p, "utf8")) as WikidataFixtureBundle;
  return cached;
}

export function isHumanQid(qid: string, fixture?: WikidataFixtureBundle): boolean | "unknown" {
  const f = fixture ?? loadWikidataFixture();
  if (!f) return "unknown";
  if (f.humanQids.includes(qid)) return true;
  if (f.nonHumanQids.includes(qid)) return false;
  return "unknown";
}

export function titleToQidFromFixture(
  title: string,
  fixture?: WikidataFixtureBundle,
): string | undefined {
  const f = fixture ?? loadWikidataFixture();
  if (!f) return undefined;
  const direct = f.titleToQid[title] ?? f.titleToQid[title.replace(/ /g, "_")];
  if (direct) return direct;
  const lower = title.toLowerCase();
  for (const [k, v] of Object.entries(f.titleToQid)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}