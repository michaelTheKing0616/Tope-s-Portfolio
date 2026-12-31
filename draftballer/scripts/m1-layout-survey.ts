#!/usr/bin/env npx tsx
/**
 * Fingerprint squad-stats table layouts for M1 ingested clubs + Step 5 measurement candidates.
 * Prints a markdown table for docs/milestones/M1-coverage-1.md.
 */
import fs from "node:fs";
import path from "node:path";
import { evaluateClubPlayingTimeCoverage } from "@draftballer/data";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { loadM1CoverageConfig } from "../packages/pipeline/src/config/m1-coverage.js";
import {
  fingerprintSquadStatsLayoutFromHtml,
  type SquadStatsLayoutId,
} from "../packages/pipeline/src/sources/wikipedia-layout-fingerprint.js";
import {
  extractSquadRowsFromSeasonHtml,
  readPinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";
import type { WikiFallbackLang } from "../packages/pipeline/src/sources/wikipedia-locale.js";
import { applySeasonStatCaps } from "../packages/pipeline/src/sources/season-stat-limits.js";
import {
  computeStandings,
  loadLeagueResultsFixture,
  pointsRuleForLeague,
} from "../packages/pipeline/src/sources/league-results.js";

function seasonEndYear(seasonLabel: string): number {
  const m = seasonLabel.match(/(\d{4})[–-](\d{2}|\d{4})/);
  if (!m) return new Date().getFullYear();
  const start = parseInt(m[1]!, 10);
  const end = m[2]!.length === 2 ? start + 1 : parseInt(m[2]!, 10);
  return end;
}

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
  parseRate: number;
  squadRows: number;
};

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

function appearanceParseRate(
  html: string,
  wikiLanguage: WikiFallbackLang,
  clubSeasonId: string,
  leagueSeasonId: string,
  root: string,
): { rate: number; squadRows: number } {
  const cfg = loadM1CoverageConfig(root);
  const club = cfg?.leagueSeasons
    .flatMap((ls) => ls.clubs.map((c) => ({ ...c, leagueSeasonId: ls.leagueSeasonId })))
    .find((c) => c.clubSeasonId === clubSeasonId);
  const fixtureBundle = leagueSeasonId ? loadLeagueResultsFixture(leagueSeasonId) : undefined;
  const leagueMatchesPlayed =
    fixtureBundle && fixtureBundle.matches.length > 0 && club
      ? computeStandings(
          fixtureBundle.matches,
          pointsRuleForLeague(club.leagueId, seasonEndYear(club.seasonLabel)),
        ).find((s) => s.teamIdent === club.schochasticsIdent)?.played
      : undefined;

  const extracted = extractSquadRowsFromSeasonHtml(html, { wikiLanguage });
  const cov = evaluateClubPlayingTimeCoverage(
    extracted.map((r) => {
      const capped = applySeasonStatCaps(r, leagueMatchesPlayed);
      return {
        appearances: capped.allCompetitionAppearances ?? capped.appearances,
        leagueAppearances: capped.leagueAppearances,
        allCompetitionAppearances: capped.allCompetitionAppearances,
        starts: capped.starts,
      };
    }),
  );
  return { rate: cov.rate, squadRows: extracted.length };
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
        parseRate: 0,
        squadRows: 0,
      });
      continue;
    }
    const lang = (pin.meta.wikiLanguage ?? "en") as WikiFallbackLang;
    const fp = fingerprintSquadStatsLayoutFromHtml(pin.html);
    const { rate, squadRows } = appearanceParseRate(
      pin.html,
      lang,
      clubSeasonId,
      leagueSeasonId,
      root,
    );
    rows.push({
      clubSeasonId,
      leagueSeasonId,
      layoutId: fp.layoutId,
      detail: fp.detail,
      pinned: true,
      parseRate: rate,
      squadRows,
    });
  }

  const groups = new Map<SquadStatsLayoutId, Row[]>();
  for (const r of rows) {
    const g = groups.get(r.layoutId) ?? [];
    g.push(r);
    groups.set(r.layoutId, g);
  }

  console.log("## Squad stats layout survey\n");
  console.log(
    "Parse rate = post-cap appearance coverage on the pinned page (same 90% gate denominator as ingest).\n",
  );
  console.log(
    "| Layout | Clubs | Min parse % | Avg parse % | Below 100% | Example club seasons |",
  );
  console.log("| --- | ---: | ---: | ---: | ---: | --- |");
  for (const [layoutId, members] of [...groups.entries()].sort(
    (a, b) => b[1].length - a[1].length,
  )) {
    const rates = members.map((m) => m.parseRate);
    const minPct = Math.round(Math.min(...rates) * 100);
    const avgPct = Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 100);
    const below100 = members.filter((m) => m.parseRate < 1).length;
    const examples = members
      .slice(0, 4)
      .map((m) => `\`${m.clubSeasonId}\``)
      .join(", ");
    console.log(
      `| \`${layoutId}\` | ${members.length} | ${minPct}% | ${avgPct}% | ${below100} | ${examples} |`,
    );
  }
  console.log("\n<details><summary>Full club list by layout</summary>\n");
  for (const [layoutId, members] of [...groups.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    console.log(`\n### ${layoutId} (${members.length})\n`);
    for (const m of members.sort((a, b) => a.clubSeasonId.localeCompare(b.clubSeasonId))) {
      const pin = m.pinned ? "pin" : "no pin";
      const detail = m.detail ? ` — ${m.detail}` : "";
      const pct = Math.round(m.parseRate * 100);
      console.log(
        `- \`${m.clubSeasonId}\` (${m.leagueSeasonId}, ${pin}, parse ${pct}%, ${m.squadRows} rows)${detail}`,
      );
    }
  }
  console.log("\n</details>");
}

main();