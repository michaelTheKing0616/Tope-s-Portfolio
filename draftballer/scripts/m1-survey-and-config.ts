#!/usr/bin/env npx tsx
/**
 * Survey candidate league seasons, pick six (≥3 decades), resolve club season titles from
 * league-season Wikipedia pages, validate match counts, write m1-coverage-1.json + club map.
 */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { clubSeasonIdFromParts } from "../packages/pipeline/src/util/club-season-id.js";
import {
  expectedRoundRobinMatchCount,
  matchResultsIdentToSeasonLink,
  parseClubSeasonLinksFromLeaguePage,
  stripResultsTeamSuffix,
} from "../packages/pipeline/src/sources/wikipedia-league-club-links.js";
import {
  extractSquadRowsFromSeasonHtml,
  fetchWikipediaHtml,
  resolveWikipediaTitle,
  writePinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";
import {
  evaluateClubPlayingTimeCoverage,
  isClubSeasonCoverageEligible,
} from "@draftballer/data";
import { execFileSync } from "node:child_process";

type Candidate = {
  leagueSeasonId: string;
  leagueId: string;
  leagueDisplayName: string;
  seasonLabel: string;
  wikipediaLeagueSeasonTitle: string;
  competitionCountry: string;
  seasonStart: string;
  seasonEnd: string;
};

function plSeason(
  startYear: number,
  wikiTitle: string,
  seasonEndYear?: number,
): Candidate {
  const endY = seasonEndYear ?? startYear + 1;
  const label = `${startYear}–${String(endY).slice(-2)}`;
  return {
    leagueSeasonId: `eng-premier-league-${startYear}-${String(endY).slice(-2)}`,
    leagueId: "eng-premier-league",
    leagueDisplayName: "Premier League",
    seasonLabel: label,
    wikipediaLeagueSeasonTitle: wikiTitle,
    competitionCountry: "england",
    seasonStart: `${startYear}-08-01`,
    seasonEnd: `${endY}-05-31`,
  };
}

function laLigaSeason(startYear: number, endY?: number): Candidate {
  const ey = endY ?? startYear + 1;
  const label = `${startYear}–${String(ey).slice(-2)}`;
  return {
    leagueSeasonId: `esp-la-liga-${startYear}-${String(ey).slice(-2)}`,
    leagueId: "esp-la-liga",
    leagueDisplayName: "La Liga",
    seasonLabel: label,
    wikipediaLeagueSeasonTitle: `${label} La Liga`,
    competitionCountry: "spain",
    seasonStart: `${startYear}-08-01`,
    seasonEnd: `${ey}-06-30`,
  };
}

function bundesligaSeason(startYear: number): Candidate {
  const label = `${startYear}–${String(startYear + 1).slice(-2)}`;
  return {
    leagueSeasonId: `de-bundesliga-${startYear}-${String(startYear + 1).slice(-2)}`,
    leagueId: "de-bundesliga",
    leagueDisplayName: "Bundesliga",
    seasonLabel: label,
    wikipediaLeagueSeasonTitle: `${label} Bundesliga`,
    competitionCountry: "germany",
    seasonStart: `${startYear}-08-01`,
    seasonEnd: `${startYear + 1}-05-31`,
  };
}

function serieASeason(startYear: number): Candidate {
  const label = `${startYear}–${String(startYear + 1).slice(-2)}`;
  return {
    leagueSeasonId: `it-serie-a-${startYear}-${String(startYear + 1).slice(-2)}`,
    leagueId: "it-serie-a",
    leagueDisplayName: "Serie A",
    seasonLabel: label,
    wikipediaLeagueSeasonTitle: `${label} Serie A`,
    competitionCountry: "italy",
    seasonStart: `${startYear}-08-01`,
    seasonEnd: `${startYear + 1}-06-30`,
  };
}

function ligue1Season(startYear: number, wikiSuffix = "Ligue 1"): Candidate {
  const label = `${startYear}–${String(startYear + 1).slice(-2)}`;
  const wiki =
    startYear < 2002
      ? `${label} French Division 1`
      : startYear === 2002
        ? "2002–03 French Division 1"
        : `${label} ${wikiSuffix}`;
  return {
    leagueSeasonId: `fra-ligue-1-${startYear}-${String(startYear + 1).slice(-2)}`,
    leagueId: "fra-ligue-1",
    leagueDisplayName: "Ligue 1",
    seasonLabel: label,
    wikipediaLeagueSeasonTitle: wiki,
    competitionCountry: "france",
    seasonStart: `${startYear}-08-01`,
    seasonEnd: `${startYear + 1}-05-31`,
  };
}

const CANDIDATES: Candidate[] = [
  {
    leagueSeasonId: "eng-premier-league-1998-99",
    leagueId: "eng-premier-league",
    leagueDisplayName: "Premier League",
    seasonLabel: "1998–99",
    wikipediaLeagueSeasonTitle: "1998–99 FA Premier League",
    competitionCountry: "england",
    seasonStart: "1998-08-01",
    seasonEnd: "1999-05-31",
  },
  {
    leagueSeasonId: "eng-premier-league-2003-04",
    leagueId: "eng-premier-league",
    leagueDisplayName: "Premier League",
    seasonLabel: "2003–04",
    wikipediaLeagueSeasonTitle: "2003–04 FA Premier League",
    competitionCountry: "england",
    seasonStart: "2003-08-01",
    seasonEnd: "2004-05-31",
  },
  {
    leagueSeasonId: "eng-premier-league-2014-15",
    leagueId: "eng-premier-league",
    leagueDisplayName: "Premier League",
    seasonLabel: "2014–15",
    wikipediaLeagueSeasonTitle: "2014–15 Premier League",
    competitionCountry: "england",
    seasonStart: "2014-08-01",
    seasonEnd: "2015-05-31",
  },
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
    leagueSeasonId: "esp-la-liga-2014-15",
    leagueId: "esp-la-liga",
    leagueDisplayName: "La Liga",
    seasonLabel: "2014–15",
    wikipediaLeagueSeasonTitle: "2014–15 La Liga",
    competitionCountry: "spain",
    seasonStart: "2014-08-01",
    seasonEnd: "2015-05-31",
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
    leagueSeasonId: "de-bundesliga-1998-99",
    leagueId: "de-bundesliga",
    leagueDisplayName: "Bundesliga",
    seasonLabel: "1998–99",
    wikipediaLeagueSeasonTitle: "1998–99 Bundesliga",
    competitionCountry: "germany",
    seasonStart: "1998-08-01",
    seasonEnd: "1999-05-31",
  },
  {
    leagueSeasonId: "de-bundesliga-2003-04",
    leagueId: "de-bundesliga",
    leagueDisplayName: "Bundesliga",
    seasonLabel: "2003–04",
    wikipediaLeagueSeasonTitle: "2003–04 Bundesliga",
    competitionCountry: "germany",
    seasonStart: "2003-08-01",
    seasonEnd: "2004-05-31",
  },
  {
    leagueSeasonId: "it-serie-a-1998-99",
    leagueId: "it-serie-a",
    leagueDisplayName: "Serie A",
    seasonLabel: "1998–99",
    wikipediaLeagueSeasonTitle: "1998–99 Serie A",
    competitionCountry: "italy",
    seasonStart: "1998-08-01",
    seasonEnd: "1999-06-30",
  },
  {
    leagueSeasonId: "it-serie-a-2003-04",
    leagueId: "it-serie-a",
    leagueDisplayName: "Serie A",
    seasonLabel: "2003–04",
    wikipediaLeagueSeasonTitle: "2003–04 Serie A",
    competitionCountry: "italy",
    seasonStart: "2003-08-01",
    seasonEnd: "2004-05-31",
  },
  {
    leagueSeasonId: "fra-ligue-1-1999-2000",
    leagueId: "fra-ligue-1",
    leagueDisplayName: "Ligue 1",
    seasonLabel: "1999–2000",
    wikipediaLeagueSeasonTitle: "1999–2000 French Division 1",
    competitionCountry: "france",
    seasonStart: "1999-08-01",
    seasonEnd: "2000-05-31",
  },
  ...[2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022].map(
    (y) => (y === 2014 ? plSeason(2014, "2014–15 Premier League") : plSeason(y, y >= 2016 ? `${y}–${String(y + 1).slice(-2)} Premier League` : `${y}–${String(y + 1).slice(-2)} FA Premier League`)),
  ),
  ...[2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022].map(
    laLigaSeason,
  ),
  ...[2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022].map(
    bundesligaSeason,
  ),
  ...[2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022].map(
    serieASeason,
  ),
  ...[2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022].map(
    (y) => ligue1Season(y),
  ),
];

const MUST_INCLUDE_SEASONS = [
  "esp-la-liga-2014-15",
  "eng-premier-league-2015-16",
] as const;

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

function decadeOf(seasonLabel: string): number {
  const y = parseInt(seasonLabel.slice(0, 4), 10);
  return Math.floor(y / 10) * 10;
}

async function surveySeasonLinks(c: Candidate) {
  const { teams, matchCount } = loadParquetTeams(c.competitionCountry, c.seasonStart, c.seasonEnd);
  const expected = expectedRoundRobinMatchCount(teams.length);
  const leagueTitle = await resolveWikipediaTitle(c.wikipediaLeagueSeasonTitle);
  const { html, meta } = await fetchWikipediaHtml(leagueTitle);
  writePinnedWikipediaParse(c.leagueSeasonId, { meta, html });
  const links = parseClubSeasonLinksFromLeaguePage(html, c.seasonLabel);
  let mapped = 0;
  const clubMap: Record<string, unknown> = {};
  for (const ident of teams) {
    const link = matchResultsIdentToSeasonLink(ident, links);
    if (!link) continue;
    mapped += 1;
    const display = stripResultsTeamSuffix(ident);
    const clubSeasonId = clubSeasonIdFromParts(display, c.seasonLabel);
    clubMap[ident] = {
      schochasticsIdent: ident,
      clubDisplayName: display,
      wikipediaSeasonTitle: link.wikipediaSeasonTitle,
      wikipediaClubTitle: link.linkText,
      clubSeasonId,
    };
  }
  return {
    ...c,
    clubCount: teams.length,
    matchCount,
    expectedMatchCount: expected,
    matchCountOk: matchCount === expected,
    leaguePageRevisionId: meta.revisionId,
    mappedClubs: mapped,
    clubMap,
    teams,
    links,
  };
}

async function ingestSquadsForSeason(
  base: Awaited<ReturnType<typeof surveySeasonLinks>>,
) {
  let eligible = 0;
  const clubs: Array<Record<string, unknown>> = [];
  const matchOk = base.matchCountOk;
  for (const ident of base.teams) {
    const entry = base.clubMap[ident] as
      | {
          clubSeasonId: string;
          clubDisplayName: string;
          wikipediaSeasonTitle: string;
          schochasticsIdent: string;
        }
      | undefined;
    if (!entry) {
      clubs.push({ schochasticsIdent: ident, error: "NO_LEAGUE_PAGE_SEASON_LINK" });
      continue;
    }
    let seasonTitle = entry.wikipediaSeasonTitle;
    try {
      seasonTitle = await resolveWikipediaTitle(entry.wikipediaSeasonTitle);
    } catch {
      /* use link text as-is */
    }
    let squadRows: ReturnType<typeof extractSquadRowsFromSeasonHtml> = [];
    try {
      const clubHtml = await fetchWikipediaHtml(seasonTitle);
      writePinnedWikipediaParse(entry.clubSeasonId, clubHtml);
      squadRows = extractSquadRowsFromSeasonHtml(clubHtml.html);
    } catch (e) {
      clubs.push({
        ...entry,
        wikipediaSeasonTitle: seasonTitle,
        error: `FETCH_FAILED: ${e}`,
      });
      continue;
    }
    const cov = evaluateClubPlayingTimeCoverage(
      squadRows.map((r) => ({ appearances: r.appearances, starts: r.starts })),
    );
    const ok = isClubSeasonCoverageEligible({
      ...cov,
      hasSquad: squadRows.length >= 11,
      leagueResultsJoined: Boolean(matchOk),
    });
    if (ok) eligible += 1;
    clubs.push({
      clubSeasonId: entry.clubSeasonId,
      clubDisplayName: entry.clubDisplayName,
      seasonLabel: base.seasonLabel,
      leagueId: base.leagueId,
      leagueDisplayName: base.leagueDisplayName,
      divisionTier: 1,
      leagueSeasonId: base.leagueSeasonId,
      wikipediaSeasonTitle: seasonTitle,
      schochasticsIdent: ident,
      surveySquadCount: squadRows.length,
      surveyAppearanceRate: cov.rate,
      surveyEligible: ok,
    });
  }
  return { ...base, eligibleClubs: eligible, clubs };
}

async function main() {
  const root = draftballerRoot();
  const linkSurvey: Awaited<ReturnType<typeof surveySeasonLinks>>[] = [];
  for (const c of CANDIDATES) {
    console.error(`Link survey ${c.leagueSeasonId}...`);
    try {
      linkSurvey.push(await surveySeasonLinks(c));
    } catch (e) {
      console.error(c.leagueSeasonId, e);
    }
  }
  const linkOk = linkSurvey.filter((s) => s.matchCountOk);
  const linkRanked = [...linkOk].sort(
    (a, b) =>
      b.mappedClubs / Math.max(b.clubCount, 1) - a.mappedClubs / Math.max(a.clubCount, 1) ||
      b.mappedClubs - a.mappedClubs,
  );
  const ingestIds = new Set<string>(MUST_INCLUDE_SEASONS);
  for (const s of linkRanked) {
    if (ingestIds.size >= 36) break;
    ingestIds.add(s.leagueSeasonId);
  }
  for (const id of [
    "eng-premier-league-1998-99",
    "eng-premier-league-2003-04",
    "esp-la-liga-2008-09",
    "esp-la-liga-2015-16",
  ]) {
    ingestIds.add(id);
  }

  const survey: unknown[] = [];
  for (const base of linkOk) {
    if (!ingestIds.has(base.leagueSeasonId)) continue;
    console.error(`Squad ingest ${base.leagueSeasonId}...`);
    survey.push(await ingestSquadsForSeason(base));
  }
  for (const base of linkOk) {
    if (ingestIds.has(base.leagueSeasonId)) continue;
    survey.push({
      ...base,
      eligibleClubs: 0,
      clubs: base.teams.map((ident) => ({
        schochasticsIdent: ident,
        surveySkipped: true,
        surveyLinkOnly: true,
      })),
    });
  }

  type SquadRow = Awaited<ReturnType<typeof ingestSquadsForSeason>>;
  const eligibleScore = (s: SquadRow) =>
    s.eligibleClubs / Math.max(s.clubCount, 1);
  const squadRanked = [...(survey as SquadRow[])].sort(
    (a, b) => eligibleScore(b) - eligibleScore(a) || b.mappedClubs - a.mappedClubs,
  );

  const byId = new Map(squadRanked.map((s) => [s.leagueSeasonId, s]));
  const prePick: SquadRow[] = [];
  const pickedIds = new Set<string>();
  for (const id of MUST_INCLUDE_SEASONS) {
    const row = byId.get(id);
    if (row && !pickedIds.has(id)) {
      prePick.push(row);
      pickedIds.add(id);
    }
  }
  const decadeTargets = new Set(prePick.map((s) => decadeOf(s.seasonLabel)));
  const leagueTargets = new Set(prePick.map((s) => (s as Candidate).leagueId));
  for (const s of squadRanked) {
    if (prePick.length >= 6) break;
    if (pickedIds.has(s.leagueSeasonId)) continue;
    const d = decadeOf(s.seasonLabel);
    const leagueId = (s as Candidate).leagueId;
  const needDecade = decadeTargets.size < 3 && !decadeTargets.has(d);
  const needLeague = leagueTargets.size < 3 && !leagueTargets.has(leagueId);
  if (!needDecade && !needLeague && prePick.length >= 3) continue;
    prePick.push(s);
    pickedIds.add(s.leagueSeasonId);
    decadeTargets.add(d);
    leagueTargets.add(leagueId);
  }
  for (const s of squadRanked) {
    if (prePick.length >= 6) break;
    if (pickedIds.has(s.leagueSeasonId)) continue;
    prePick.push(s);
    pickedIds.add(s.leagueSeasonId);
  }
  const pickedSurvey = prePick;
  fs.writeFileSync(
    path.join(root, "data/curated/m1-link-survey.json"),
    `${JSON.stringify(linkSurvey, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(root, "data/curated/m1-survey-results.json"),
    `${JSON.stringify(survey, null, 2)}\n`,
  );

  type Row = SquadRow & {
    eligibleClubs?: number;
    mappedClubs?: number;
    seasonLabel?: string;
    leagueSeasonId?: string;
    matchCountOk?: boolean;
  };
  const picked = pickedSurvey as Row[];

  const leagueSeasons = picked.map((p) => ({
    leagueSeasonId: p.leagueSeasonId,
    leagueId: (p as Candidate).leagueId,
    leagueDisplayName: (p as Candidate).leagueDisplayName,
    seasonLabel: p.seasonLabel,
    wikipediaLeagueSeasonTitle: (p as Candidate).wikipediaLeagueSeasonTitle,
    competitionCountry: (p as Candidate).competitionCountry,
    seasonStart: (p as Candidate).seasonStart,
    seasonEnd: (p as Candidate).seasonEnd,
    clubCount: (p as { clubCount: number }).clubCount,
    matchCount: (p as { matchCount: number }).matchCount,
    expectedMatchCount: (p as { expectedMatchCount: number }).expectedMatchCount,
    clubs: (p as { clubs: unknown[] }).clubs.filter((c) => (c as { clubSeasonId?: string }).clubSeasonId),
  }));

  const resultsClubMap: Record<string, Record<string, unknown>> = {};
  for (const p of picked) {
    resultsClubMap[p.leagueSeasonId!] = (p as { clubMap: Record<string, unknown> }).clubMap;
  }

  fs.writeFileSync(
    path.join(root, "data/curated/m1-coverage-1.json"),
    JSON.stringify({ schemaVersion: 2, leagueSeasons }, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(root, "data/curated/m1-results-club-map.json"),
    JSON.stringify({ schemaVersion: 1, byLeagueSeason: resultsClubMap }, null, 2) + "\n",
  );
  console.log("Picked", picked.map((p) => `${p.leagueSeasonId} eligible=${p.eligibleClubs}/${(p as { clubCount: number }).clubCount}`).join("\n"));
}

await main();