#!/usr/bin/env npx tsx
/**
 * Fetch + pin club-season pages for Step 5 measurement leagues (not M1 ingest).
 * Rate-limited HTTP (see util/http.ts). Writes data/curated/m1-step5-survey.json + m1-step5-club-ids.json.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  evaluateClubPlayingTimeCoverage,
  isClubSeasonCoverageEligible,
} from "@draftballer/data";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { clubSeasonIdFromParts } from "../packages/pipeline/src/util/club-season-id.js";
import {
  expectedRoundRobinMatchCount,
  matchResultsIdentToSeasonLink,
  parseClubSeasonLinksFromLeaguePage,
  stripResultsTeamSuffix,
} from "../packages/pipeline/src/sources/wikipedia-league-club-links.js";
import { applySeasonStatCaps } from "../packages/pipeline/src/sources/season-stat-limits.js";
import { resolveClubSeasonPageWithFallback } from "../packages/pipeline/src/sources/wikipedia-club-season-fallback.js";
import {
  extractSquadRowsFromSeasonHtml,
  fetchWikipediaHtml,
  readPinnedWikipediaParse,
  resolveWikipediaTitle,
  writePinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";

type Step5Candidate = {
  leagueSeasonId: string;
  leagueId: string;
  leagueDisplayName: string;
  seasonLabel: string;
  wikipediaLeagueSeasonTitle: string;
  competitionCountry: string;
  seasonStart: string;
  seasonEnd: string;
};

const STEP5_LEAGUES: Step5Candidate[] = [
  {
    leagueSeasonId: "esp-la-liga-2008-09",
    leagueId: "esp-la-liga",
    leagueDisplayName: "La Liga",
    seasonLabel: "2008–09",
    wikipediaLeagueSeasonTitle: "2008–09 La Liga",
    competitionCountry: "spain",
    seasonStart: "2008-08-01",
    seasonEnd: "2009-05-31",
  },
  {
    leagueSeasonId: "esp-la-liga-2010-11",
    leagueId: "esp-la-liga",
    leagueDisplayName: "La Liga",
    seasonLabel: "2010–11",
    wikipediaLeagueSeasonTitle: "2010–11 La Liga",
    competitionCountry: "spain",
    seasonStart: "2010-08-01",
    seasonEnd: "2011-05-31",
  },
  {
    leagueSeasonId: "esp-la-liga-2011-12",
    leagueId: "esp-la-liga",
    leagueDisplayName: "La Liga",
    seasonLabel: "2011–12",
    wikipediaLeagueSeasonTitle: "2011–12 La Liga",
    competitionCountry: "spain",
    seasonStart: "2011-08-01",
    seasonEnd: "2012-05-31",
  },
  {
    leagueSeasonId: "esp-la-liga-2015-16",
    leagueId: "esp-la-liga",
    leagueDisplayName: "La Liga",
    seasonLabel: "2015–16",
    wikipediaLeagueSeasonTitle: "2015–16 La Liga",
    competitionCountry: "spain",
    seasonStart: "2015-08-01",
    seasonEnd: "2016-05-31",
  },
  {
    leagueSeasonId: "esp-la-liga-1998-99",
    leagueId: "esp-la-liga",
    leagueDisplayName: "La Liga",
    seasonLabel: "1998–99",
    wikipediaLeagueSeasonTitle: "1998–99 La Liga",
    competitionCountry: "spain",
    seasonStart: "1998-08-01",
    seasonEnd: "1999-05-31",
  },
  {
    leagueSeasonId: "de-bundesliga-2012-13",
    leagueId: "de-bundesliga",
    leagueDisplayName: "Bundesliga",
    seasonLabel: "2012–13",
    wikipediaLeagueSeasonTitle: "2012–13 Bundesliga",
    competitionCountry: "germany",
    seasonStart: "2012-08-01",
    seasonEnd: "2013-05-31",
  },
  {
    leagueSeasonId: "de-bundesliga-2013-14",
    leagueId: "de-bundesliga",
    leagueDisplayName: "Bundesliga",
    seasonLabel: "2013–14",
    wikipediaLeagueSeasonTitle: "2013–14 Bundesliga",
    competitionCountry: "germany",
    seasonStart: "2013-08-01",
    seasonEnd: "2014-05-31",
  },
  {
    leagueSeasonId: "it-serie-a-2015-16",
    leagueId: "it-serie-a",
    leagueDisplayName: "Serie A",
    seasonLabel: "2015–16",
    wikipediaLeagueSeasonTitle: "2015–16 Serie A",
    competitionCountry: "italy",
    seasonStart: "2015-08-01",
    seasonEnd: "2016-05-31",
  },
  {
    leagueSeasonId: "fra-ligue-1-2015-16",
    leagueId: "fra-ligue-1",
    leagueDisplayName: "Ligue 1",
    seasonLabel: "2015–16",
    wikipediaLeagueSeasonTitle: "2015–16 Ligue 1",
    competitionCountry: "france",
    seasonStart: "2015-08-01",
    seasonEnd: "2016-05-31",
  },
  {
    leagueSeasonId: "eng-first-division-1987-88",
    leagueId: "eng-first-division",
    leagueDisplayName: "Football League First Division",
    seasonLabel: "1987–88",
    wikipediaLeagueSeasonTitle: "1987–88 Football League First Division",
    competitionCountry: "england",
    seasonStart: "1987-08-01",
    seasonEnd: "1988-05-31",
  },
];

function loadParquetTeams(
  competition: string,
  start: string,
  end: string,
): { teams: string[]; matchCount: number } {
  const py = `
import json, pandas as pd
from datetime import date
from collections import Counter
p="${path.join(draftballerRoot(), "data/cache/raw/schochastics-football-data/data/results/games.parquet")}"
df=pd.read_parquet(p)
sub=df[(df.competition=="${competition}")&(df.date>=date.fromisoformat("${start}"))&(df.date<=date.fromisoformat("${end}"))&(df.full_time=="F")]
hc=Counter(sub.home_ident)
teams=sorted(t for t,c in hc.items() if c>=max(10, min(hc.values()) if hc else 0))
print(json.dumps({"teams": teams, "matchCount": len(sub)}))
`;
  const out = execFileSync("python3", ["-c", py], { encoding: "utf8" });
  return JSON.parse(out) as { teams: string[]; matchCount: number };
}

function pinHasEligibleSquad(pinId: string, lang: string, matchOk: boolean): boolean {
  const pin = readPinnedWikipediaParse(pinId);
  if (!pin?.html) return false;
  const rows = extractSquadRowsFromSeasonHtml(pin.html, { wikiLanguage: lang as "en" }).map((r) =>
    applySeasonStatCaps(r, undefined),
  );
  const cov = evaluateClubPlayingTimeCoverage(
    rows.map((r) => ({
      appearances: r.allCompetitionAppearances ?? r.appearances,
      leagueAppearances: r.leagueAppearances,
      allCompetitionAppearances: r.allCompetitionAppearances,
      starts: r.starts,
    })),
  );
  return isClubSeasonCoverageEligible({
    ...cov,
    hasSquad: rows.length >= 11,
    leagueResultsJoined: matchOk,
  });
}

async function ensureLeaguePin(c: Step5Candidate): Promise<string> {
  const existing = readPinnedWikipediaParse(c.leagueSeasonId);
  if (existing?.html) return existing.meta.title;
  const leagueTitle = await resolveWikipediaTitle(c.wikipediaLeagueSeasonTitle);
  const leagueHtml = await fetchWikipediaHtml(leagueTitle, undefined, { pinId: c.leagueSeasonId });
  writePinnedWikipediaParse(c.leagueSeasonId, leagueHtml);
  return leagueHtml.meta.title;
}

async function main(): Promise<void> {
  const root = draftballerRoot();
  const outSurvey: Array<Record<string, unknown>> = [];
  const allClubIds: string[] = [];

  for (const c of STEP5_LEAGUES) {
    console.log(`\n=== ${c.leagueSeasonId} ===`);
    const { teams, matchCount } = loadParquetTeams(c.competitionCountry, c.seasonStart, c.seasonEnd);
    const expected = expectedRoundRobinMatchCount(teams.length);
    const matchOk = matchCount === expected;
    const leagueTitle = await ensureLeaguePin(c);
    const leaguePin = readPinnedWikipediaParse(c.leagueSeasonId)!;
    const links = parseClubSeasonLinksFromLeaguePage(leaguePin.html, c.seasonLabel);
    const clubs: Array<Record<string, unknown>> = [];

    for (const ident of teams) {
      const display = stripResultsTeamSuffix(ident);
      console.log(`  club ${display}`);
      const link = matchResultsIdentToSeasonLink(ident, links);
      const clubSeasonId = clubSeasonIdFromParts(display, c.seasonLabel);
      allClubIds.push(clubSeasonId);
      const wikipediaSeasonTitle = link?.wikipediaSeasonTitle;
      const wikipediaClubTitle = link?.linkText ?? display;

      if (pinHasEligibleSquad(clubSeasonId, "en", matchOk)) {
        const pin = readPinnedWikipediaParse(clubSeasonId)!;
        clubs.push({
          clubSeasonId,
          clubDisplayName: display,
          schochasticsIdent: ident,
          wikiLanguage: pin.meta.wikiLanguage ?? "en",
          skipped: "existing-pin",
        });
        continue;
      }

      const existingPin = readPinnedWikipediaParse(clubSeasonId);
      const skipEnSearch = Boolean(
        existingPin?.html &&
          (existingPin.meta.wikiLanguage ?? "en") === "en" &&
          !pinHasEligibleSquad(clubSeasonId, "en", matchOk),
      );
      try {
        const resolved = await resolveClubSeasonPageWithFallback(
          {
            clubSeasonId,
            clubDisplayName: display,
            seasonLabel: c.seasonLabel,
            leagueId: c.leagueId,
            wikipediaSeasonTitle,
            wikipediaClubTitle,
          },
          { skipEnSearch },
        );
        if (!resolved) {
          clubs.push({
            clubSeasonId,
            clubDisplayName: display,
            schochasticsIdent: ident,
            error: "NO_USABLE_WIKIPEDIA_PAGE",
          });
          continue;
        }
        writePinnedWikipediaParse(clubSeasonId, { meta: resolved.meta, html: resolved.html });
        clubs.push({
          clubSeasonId,
          clubDisplayName: display,
          schochasticsIdent: ident,
          wikiLanguage: resolved.sourceLanguage,
          resolvedVia: resolved.resolvedVia,
          pageTitle: resolved.meta.title,
        });
      } catch (err) {
        clubs.push({
          clubSeasonId,
          clubDisplayName: display,
          schochasticsIdent: ident,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    outSurvey.push({
      ...c,
      clubCount: teams.length,
      matchCount,
      expectedMatchCount: expected,
      matchCountOk: matchOk,
      wikipediaLeagueSeasonTitle: leagueTitle,
      clubs,
    });

    const curatedDir = path.join(root, "data/curated");
    fs.mkdirSync(curatedDir, { recursive: true });
    fs.writeFileSync(
      path.join(curatedDir, "m1-step5-survey.json"),
      `${JSON.stringify(outSurvey, null, 2)}\n`,
      "utf8",
    );
    const step5Ids = [
      ...new Set([
        ...outSurvey.flatMap((s) => (s.clubs as Array<{ clubSeasonId: string }>).map((c) => c.clubSeasonId)),
        ...outSurvey.map((s) => s.leagueSeasonId as string),
      ]),
    ];
    fs.writeFileSync(
      path.join(curatedDir, "m1-step5-club-ids.json"),
      `${JSON.stringify({ clubSeasonIds: step5Ids }, null, 2)}\n`,
      "utf8",
    );
  }

  const curatedDir = path.join(root, "data/curated");
  fs.mkdirSync(curatedDir, { recursive: true });
  fs.writeFileSync(
    path.join(curatedDir, "m1-step5-survey.json"),
    `${JSON.stringify(outSurvey, null, 2)}\n`,
    "utf8",
  );
  const step5Ids = [
    ...new Set([
      ...outSurvey.flatMap((s) => s.clubs.map((c) => c.clubSeasonId as string)),
      ...outSurvey.map((s) => s.leagueSeasonId),
    ]),
  ];
  fs.writeFileSync(
    path.join(curatedDir, "m1-step5-club-ids.json"),
    `${JSON.stringify({ clubSeasonIds: step5Ids }, null, 2)}\n`,
    "utf8",
  );
  console.log("\nWrote m1-step5-survey.json and m1-step5-club-ids.json");
}

await main();