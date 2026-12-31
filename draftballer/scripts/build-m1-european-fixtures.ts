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

const wikiUclPages =
  (
    cfg as {
      uefaChampionsLeagueWikipediaPages?: Array<{
        pinId: string;
        competitionEditionId: string;
        seasonLabel: string;
      }>;
    }
  ).uefaChampionsLeagueWikipediaPages ?? [];
const uclEditionsWithGroupPin = new Set(
  wikiUclPages.filter((p) => p.pinId.includes("-group")).map((p) => p.competitionEditionId),
);

for (const row of wikiUclPages) {
  if (row.pinId.includes("-season") && uclEditionsWithGroupPin.has(row.competitionEditionId)) {
    console.log("wikipedia-skip-season-group-present", row.pinId);
    continue;
  }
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

function normClub(ident: string | undefined): string {
  return (ident ?? "").trim().toLowerCase().replace(/\s+/g, "-");
}

function dedupeKey(f: Record<string, unknown>): string {
  const edition = String(f.competitionEditionId ?? "");
  const home = normClub(f.homeClubIdent as string | undefined);
  const away = normClub(f.awayClubIdent as string | undefined);
  const date = String(f.date ?? "").trim();
  if (date) return `${edition}|${date}|${home}|${away}`;
  const hg = f.homeGoals ?? "?";
  const ag = f.awayGoals ?? "?";
  return `${edition}|nodate|${home}|${away}|${hg}-${ag}`;
}

/** Collapse nodate duplicates: keep one row per home/away per edition when date missing. */
function collapseUndatedDupes(fixtures: Record<string, unknown>[]): Record<string, unknown>[] {
  const byPair = new Map<string, Record<string, unknown>>();
  const out: Record<string, unknown>[] = [];
  for (const f of fixtures) {
    const edition = String(f.competitionEditionId ?? "");
    const home = normClub(f.homeClubIdent as string | undefined);
    const away = normClub(f.awayClubIdent as string | undefined);
  const date = String(f.date ?? "").trim();
    if (date) {
      out.push(f);
      continue;
    }
    const pair = `${edition}|${home}|${away}`;
    const prev = byPair.get(pair);
    if (!prev || sourceRank(f) < sourceRank(prev)) byPair.set(pair, f);
  }
  return [...out, ...byPair.values()];
}

/** Prefer openfootball rows (have inferredFrom openfootball) over wikipedia when duplicate. */
function sourceRank(f: Record<string, unknown>): number {
  const src = String((f.source as { sourceId?: string } | undefined)?.sourceId ?? "");
  if (src.includes("openfootball")) return 0;
  if (src.includes("wikipedia")) return 1;
  return 2;
}

const byKey = new Map<string, Record<string, unknown>>();
for (const f of all) {
  const key = dedupeKey(f);
  const prev = byKey.get(key);
  if (!prev || sourceRank(f) < sourceRank(prev)) byKey.set(key, f);
}
let deduped = [...byKey.values()];
deduped = collapseUndatedDupes(deduped);
deduped = deduped.filter((f) => {
  const h = f.homeGoals as number | undefined;
  const a = f.awayGoals as number | undefined;
  if (h == null || a == null) return false;
  if (h < 0 || a < 0 || h > 6 || a > 6) return false;
  return true;
});
console.log("deduped", all.length, "→", deduped.length);

const dest = path.join(root, "data/fixtures/european-club/m1-scope.json");
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, `${JSON.stringify({ schemaVersion: 1, fixtures: deduped }, null, 2)}\n`);
console.log("Wrote", deduped.length, "fixtures to", dest);