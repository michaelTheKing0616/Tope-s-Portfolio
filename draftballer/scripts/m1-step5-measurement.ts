#!/usr/bin/env npx tsx
/**
 * Step 5 measurement table (parser + language fallback) for M1-coverage-1.md.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { evaluateClubPlayingTimeCoverage, isClubSeasonCoverageEligible } from "@draftballer/data";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import {
  computeStandings,
  pointsRuleForLeague,
} from "../packages/pipeline/src/sources/league-results.js";
import { applySeasonStatCaps } from "../packages/pipeline/src/sources/season-stat-limits.js";
import {
  leagueTablesMatchWithClubMap,
  parseLeagueFinalTable,
  parseLeagueTablePointDeductions,
} from "../packages/pipeline/src/sources/wikipedia-league-table.js";
import {
  extractSquadRowsFromSeasonHtml,
  readPinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";
import type { WikiFallbackLang } from "../packages/pipeline/src/sources/wikipedia-locale.js";

const STEP5_LEAGUES = [
  "esp-la-liga-2008-09",
  "esp-la-liga-2010-11",
  "esp-la-liga-2011-12",
  "esp-la-liga-2015-16",
  "esp-la-liga-1998-99",
  "de-bundesliga-2012-13",
  "de-bundesliga-2013-14",
  "it-serie-a-2015-16",
  "fra-ligue-1-2015-16",
  "eng-first-division-1987-88",
] as const;

type Step5SurveySeason = {
  leagueSeasonId: string;
  leagueId: string;
  seasonLabel: string;
  seasonStart: string;
  seasonEnd: string;
  competitionCountry: string;
  clubCount: number;
  matchCountOk?: boolean;
  clubs: Array<{
    clubSeasonId: string;
    schochasticsIdent?: string;
    clubDisplayName?: string;
    wikiLanguage?: string;
    error?: string;
  }>;
};

function seasonEndYear(seasonLabel: string): number {
  const m = seasonLabel.match(/(\d{4})[–-](\d{2}|\d{4})/);
  if (!m) return new Date().getFullYear();
  const start = parseInt(m[1]!, 10);
  return m[2]!.length === 2 ? start + 1 : parseInt(m[2]!, 10);
}

function loadParquetStandings(
  competition: string,
  start: string,
  end: string,
  leagueId: string,
  seasonLabel: string,
): Array<{ teamIdent: string; points: number; goalsFor: number; goalsAgainst: number }> {
  const py = `
import json, pandas as pd
from datetime import date
p="${path.join(draftballerRoot(), "data/cache/raw/schochastics-football-data/data/results/games.parquet")}"
df=pd.read_parquet(p)
sub=df[(df.competition=="${competition}")&(df.date>=date.fromisoformat("${start}"))&(df.date<=date.fromisoformat("${end}"))&(df.full_time=="F")]
# minimal standings: points from results (3/1/0) aggregated per team ident
pts={}
gf={}
ga={}
for _,r in sub.iterrows():
  for side,ident,gf_,ga_,res in [("h",r.home_ident,r.home_score,r.away_score,r.result),("a",r.away_ident,r.away_score,r.home_score,r.result)]:
    if side=="h":
      win=(res=="H"); dr=(res=="D")
    else:
      win=(res=="A"); dr=(res=="D")
    pts[ident]=pts.get(ident,0)+(3 if win else 1 if dr else 0)
    gf[ident]=gf.get(ident,0)+int(gf_)
    ga[ident]=ga.get(ident,0)+int(ga_)
print(json.dumps([{"teamIdent":k,"points":pts[k],"goalsFor":gf[k],"goalsAgainst":ga[k]} for k in sorted(pts)]))
`;
  const raw = JSON.parse(execFileSync("python3", ["-c", py], { encoding: "utf8" })) as Array<{
    teamIdent: string;
    points: number;
    goalsFor: number;
    goalsAgainst: number;
  }>;
  void leagueId;
  void seasonLabel;
  return raw;
}

function loadStep5Survey(root: string): Step5SurveySeason[] {
  const p = path.join(root, "data/curated/m1-step5-survey.json");
  if (!fs.existsSync(p)) return [];
  return JSON.parse(fs.readFileSync(p, "utf8")) as Step5SurveySeason[];
}

function main(): void {
  const root = draftballerRoot();
  const survey = loadStep5Survey(root);
  const surveyById = new Map(survey.map((s) => [s.leagueSeasonId, s]));

  console.log("## Step 5 measurement (post-parser + language fallback)\n");
  console.log(
    "Eligible = post-cap 90% gate on pinned Wikipedia HTML (`m1-step5-fetch-and-pin.ts` pins).\n",
  );
  console.log("| League season | Eligible | Table match | Languages used |");
  console.log("| --- | ---: | :---: | --- |");

  for (const lid of STEP5_LEAGUES) {
    const season = surveyById.get(lid);
    if (!season) {
      console.log(`| \`${lid}\` | — | — | (run m1-step5-fetch-and-pin.ts) |`);
      continue;
    }

    const langs = new Set<string>();
    let eligible = 0;
    const matchOk = season.matchCountOk === true;
    const clubMap: Record<string, { wikipediaClubTitle?: string; clubDisplayName?: string }> =
      {};

    for (const club of season.clubs) {
      if (club.error) continue;
      const pin = readPinnedWikipediaParse(club.clubSeasonId);
      const lang = (club.wikiLanguage ?? pin?.meta.wikiLanguage ?? "en") as WikiFallbackLang;
      langs.add(lang);
      if (club.schochasticsIdent && club.clubDisplayName) {
        clubMap[club.schochasticsIdent] = {
          wikipediaClubTitle: club.clubDisplayName,
          clubDisplayName: club.clubDisplayName,
        };
      }
      if (!pin?.html) continue;
      const rows = extractSquadRowsFromSeasonHtml(pin.html, { wikiLanguage: lang }).map((row) => {
        const capped = applySeasonStatCaps(row, undefined);
        return {
          appearances: capped.allCompetitionAppearances ?? capped.appearances,
          leagueAppearances: capped.leagueAppearances,
          allCompetitionAppearances: capped.allCompetitionAppearances,
          starts: capped.starts,
        };
      });
      const cov = evaluateClubPlayingTimeCoverage(rows);
      if (
        isClubSeasonCoverageEligible({
          ...cov,
          hasSquad: rows.length >= 11,
          leagueResultsJoined: matchOk,
        })
      ) {
        eligible += 1;
      }
    }

    let tableOk = false;
    const leaguePin = readPinnedWikipediaParse(lid);
    if (matchOk && leaguePin?.html) {
      try {
        const standings = loadParquetStandings(
          season.competitionCountry,
          season.seasonStart,
          season.seasonEnd,
          season.leagueId,
          season.seasonLabel,
        );
        const wikiTable = parseLeagueFinalTable(leaguePin.html);
        const deductions = parseLeagueTablePointDeductions(leaguePin.html);
        const cmp = leagueTablesMatchWithClubMap(standings, wikiTable, clubMap, deductions);
        tableOk = cmp.match;
      } catch {
        tableOk = false;
      }
    }

    const cap = season.clubCount;
    const eligibleStr = `${eligible}/${cap}`;
  const tableStr = tableOk ? "yes" : matchOk ? "no" : "n/a";
    console.log(
      `| \`${lid}\` | ${eligibleStr} | ${tableStr} | ${[...langs].sort().join(", ") || "en"} |`,
    );
  }
}

main();