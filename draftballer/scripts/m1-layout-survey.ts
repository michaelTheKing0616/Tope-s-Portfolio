#!/usr/bin/env npx tsx
/**
 * Fingerprint squad-stats table layouts for M1 ingested clubs + Step 5 measurement candidates.
 * Prints a markdown table for docs/milestones/M1-coverage-1.md.
 */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { loadM1CoverageConfig } from "../packages/pipeline/src/config/m1-coverage.js";
import {
  fingerprintSquadStatsLayoutFromHtml,
  type SquadStatsLayoutId,
} from "../packages/pipeline/src/sources/wikipedia-layout-fingerprint.js";
import { readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";

const STEP5_EXTRA_LEAGUE_SEASONS = [
  "eng-first-division-1987-88",
  "esp-la-liga-1998-99",
] as const;

type Row = {
  clubSeasonId: string;
  leagueSeasonId: string;
  layoutId: SquadStatsLayoutId;
  detail?: string;
  pinned: boolean;
};

function pinsDir(root: string): string {
  return path.join(root, "data/pins/wikipedia-parse");
}

function collectClubSeasonIds(root: string): Array<{ clubSeasonId: string; leagueSeasonId: string }> {
  const cfg = loadM1CoverageConfig(root);
  const out: Array<{ clubSeasonId: string; leagueSeasonId: string }> = [];
  if (cfg) {
    for (const ls of cfg.leagueSeasons) {
      for (const c of ls.clubs) {
        out.push({ clubSeasonId: c.clubSeasonId, leagueSeasonId: ls.leagueSeasonId });
      }
    }
  }
  const surveyPath = path.join(root, "data/curated/m1-survey-results.json");
  if (fs.existsSync(surveyPath)) {
    const survey = JSON.parse(fs.readFileSync(surveyPath, "utf8")) as {
      candidates?: Array<{ leagueSeasonId: string; clubs?: Array<{ clubSeasonId: string }> }>;
    };
    for (const cand of survey.candidates ?? []) {
      if (
        !STEP5_EXTRA_LEAGUE_SEASONS.includes(
          cand.leagueSeasonId as (typeof STEP5_EXTRA_LEAGUE_SEASONS)[number],
        ) &&
        !cfg?.leagueSeasons.some((ls) => ls.leagueSeasonId === cand.leagueSeasonId)
      ) {
        continue;
      }
      for (const club of cand.clubs ?? []) {
        if (club.clubSeasonId) {
          out.push({ clubSeasonId: club.clubSeasonId, leagueSeasonId: cand.leagueSeasonId });
        }
      }
    }
  }
  const seen = new Set<string>();
  return out.filter(({ clubSeasonId }) => {
    if (seen.has(clubSeasonId)) return false;
    seen.add(clubSeasonId);
    return true;
  });
}

function main(): void {
  const root = draftballerRoot();
  const pairs = collectClubSeasonIds(root);
  const rows: Row[] = [];
  for (const { clubSeasonId, leagueSeasonId } of pairs) {
    const pin = readPinnedWikipediaParse(clubSeasonId);
    if (!pin?.html) {
      rows.push({
        clubSeasonId,
        leagueSeasonId,
        layoutId: "no-squad-table",
        pinned: false,
      });
      continue;
    }
    const fp = fingerprintSquadStatsLayoutFromHtml(pin.html);
    rows.push({
      clubSeasonId,
      leagueSeasonId,
      layoutId: fp.layoutId,
      detail: fp.detail,
      pinned: true,
    });
  }

  const groups = new Map<SquadStatsLayoutId, Row[]>();
  for (const r of rows) {
    const g = groups.get(r.layoutId) ?? [];
    g.push(r);
    groups.set(r.layoutId, g);
  }

  console.log("## Squad stats layout survey\n");
  console.log("| Layout | Clubs | Example club seasons |");
  console.log("| --- | ---: | --- |");
  for (const [layoutId, members] of [...groups.entries()].sort(
    (a, b) => b[1].length - a[1].length,
  )) {
    const examples = members
      .slice(0, 4)
      .map((m) => `\`${m.clubSeasonId}\``)
      .join(", ");
    console.log(`| \`${layoutId}\` | ${members.length} | ${examples} |`);
  }
  console.log("\n<details><summary>Full club list by layout</summary>\n");
  for (const [layoutId, members] of [...groups.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    console.log(`\n### ${layoutId} (${members.length})\n`);
    for (const m of members.sort((a, b) => a.clubSeasonId.localeCompare(b.clubSeasonId))) {
      const pin = m.pinned ? "pin" : "no pin";
      const detail = m.detail ? ` — ${m.detail}` : "";
      console.log(`- \`${m.clubSeasonId}\` (${m.leagueSeasonId}, ${pin})${detail}`);
    }
  }
  console.log("\n</details>");
}

main();