#!/usr/bin/env npx tsx
/**
 * Step 5 measurement table (parser + language fallback) for M1-coverage-1.md.
 */
import fs from "node:fs";
import path from "node:path";
import {
  CLUB_APPEARANCE_COVERAGE_THRESHOLD,
  evaluateClubPlayingTimeCoverage,
  isClubSeasonCoverageEligible,
} from "@draftballer/data";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import {
  computeStandings,
  loadLeagueResultsFixture,
  pointsRuleForLeague,
} from "../packages/pipeline/src/sources/league-results.js";
import { applySeasonStatCaps } from "../packages/pipeline/src/sources/season-stat-limits.js";
import {
  extractSquadRowsFromSeasonHtml,
  readPinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";
import type { WikiFallbackLang } from "../packages/pipeline/src/sources/wikipedia-locale.js";

const SNAP_ID = "v1-m1-coverage-1-2026-12-29";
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

function seasonEndYear(seasonLabel: string): number {
  const m = seasonLabel.match(/(\d{4})[–-](\d{2}|\d{4})/);
  if (!m) return new Date().getFullYear();
  const start = parseInt(m[1]!, 10);
  return m[2]!.length === 2 ? start + 1 : parseInt(m[2]!, 10);
}

type SurveyClub = {
  clubSeasonId: string;
  leagueSeasonId: string;
  leagueId?: string;
  seasonLabel?: string;
  clubCount?: number;
};

function surveyClubsForLeague(root: string, leagueSeasonId: string): SurveyClub[] {
  const surveyPath = path.join(root, "data/curated/m1-survey-results.json");
  const survey = JSON.parse(fs.readFileSync(surveyPath, "utf8")) as Array<{
    leagueSeasonId: string;
    leagueId?: string;
    seasonLabel?: string;
    clubMap?: Record<string, { clubSeasonId: string }>;
    clubs?: Array<{ clubSeasonId: string }>;
  }>;
  const cand = survey.find((c) => c.leagueSeasonId === leagueSeasonId);
  if (!cand) return [];
  const clubCount = (cand as { clubCount?: number }).clubCount;
  const ids =
    cand.clubs?.map((c) => c.clubSeasonId).filter(Boolean) ??
    Object.values(cand.clubMap ?? {})
      .map((c) => c.clubSeasonId)
      .filter(Boolean);
  return ids.map((clubSeasonId) => ({
    clubSeasonId,
    leagueSeasonId,
    leagueId: cand.leagueId,
    seasonLabel: cand.seasonLabel,
    clubCount,
  }));
}

function surveyClubCount(root: string, leagueSeasonId: string): number | undefined {
  const surveyPath = path.join(root, "data/curated/m1-survey-results.json");
  const survey = JSON.parse(fs.readFileSync(surveyPath, "utf8")) as Array<{
    leagueSeasonId: string;
    clubCount?: number;
  }>;
  return survey.find((c) => c.leagueSeasonId === leagueSeasonId)?.clubCount;
}

function main(): void {
  const root = draftballerRoot();
  const snap = path.join(root, "data/snapshots", SNAP_ID);
  const clubSeasons = JSON.parse(
    fs.readFileSync(path.join(snap, "catalogue/club-seasons.json"), "utf8"),
  ) as Array<{
    clubSeasonId: string;
    leagueSeasonId: string;
    leagueId: string;
    seasonLabel: string;
    schochasticsIdent?: string;
    coverage?: { eligible?: boolean; appearanceCoverageRate?: number };
  }>;
  const leagueSeasons = JSON.parse(
    fs.readFileSync(path.join(snap, "catalogue/league-seasons.json"), "utf8"),
  ) as Array<{
    leagueSeasonId: string;
    clubCount: number;
    eligibleClubCount: number;
    finalTableMatchesSource: boolean;
  }>;
  const members = JSON.parse(
    fs.readFileSync(path.join(snap, "cc-by-sa/club-season-members.json"), "utf8"),
  ) as Array<{ clubSeasonId: string }>;
  const memberCount = new Map<string, number>();
  for (const m of members) {
    memberCount.set(m.clubSeasonId, (memberCount.get(m.clubSeasonId) ?? 0) + 1);
  }
  const lock = JSON.parse(fs.readFileSync(path.join(root, "data/sources.lock.json"), "utf8")) as {
    wikipedia: Record<string, { wikiLanguage?: string }>;
    wikipediaDropped?: Record<string, { wikiLanguage?: string }>;
  };

  const lsById = new Map(leagueSeasons.map((r) => [r.leagueSeasonId, r]));
  const catById = new Map(clubSeasons.map((c) => [c.clubSeasonId, c]));

  console.log("## Step 5 measurement (post-parser + language fallback)\n");
  console.log(
    "Eligible = post-cap 90% gate on pinned Wikipedia HTML (snapshot members when ingested, else live parse).\n",
  );
  console.log("| League season | Eligible | Table match | Languages used |");
  console.log("| --- | ---: | :---: | --- |");

  for (const lid of STEP5_LEAGUES) {
    const snapRow = lsById.get(lid);
    const surveyClubs = surveyClubsForLeague(root, lid);
    const clubIds =
      snapRow || surveyClubs.length === 0
        ? clubSeasons.filter((c) => c.leagueSeasonId === lid).map((c) => c.clubSeasonId)
        : surveyClubs.map((c) => c.clubSeasonId);

    let eligible = 0;
    const langs = new Set<string>();
    for (const clubSeasonId of clubIds) {
      const cat = catById.get(clubSeasonId);
      const lockEntry =
        lock.wikipedia[clubSeasonId] ?? lock.wikipediaDropped?.[clubSeasonId];
      langs.add(lockEntry?.wikiLanguage ?? "en");

      if (cat?.coverage?.eligible) {
        eligible += 1;
        continue;
      }
      const stored = memberCount.get(clubSeasonId) ?? 0;
      if (stored >= 11 && (cat?.coverage?.appearanceCoverageRate ?? 0) >= CLUB_APPEARANCE_COVERAGE_THRESHOLD) {
        eligible += 1;
        continue;
      }

      const pin = readPinnedWikipediaParse(clubSeasonId);
      if (!pin?.html) continue;
      const metaClub = cat ?? surveyClubs.find((c) => c.clubSeasonId === clubSeasonId);
      const leagueId = metaClub?.leagueId ?? lid.replace(/-\d{4}.*/, "");
      const seasonLabel = metaClub?.seasonLabel ?? lid.replace(/^[^-]+-/, "").replace("-", "–");
      const lang = (pin.meta.wikiLanguage ?? lockEntry?.wikiLanguage ?? "en") as WikiFallbackLang;
      const fixture = loadLeagueResultsFixture(lid);
      const leagueResultsJoined = Boolean(fixture && fixture.matches.length > 0);
      const played =
        fixture && fixture.matches.length > 0 && cat?.schochasticsIdent
          ? computeStandings(
              fixture.matches,
              pointsRuleForLeague(leagueId, seasonEndYear(seasonLabel)),
            ).find((s) => s.teamIdent === cat.schochasticsIdent)?.played
          : undefined;
      const rows = extractSquadRowsFromSeasonHtml(pin.html, { wikiLanguage: lang }).map((row) => {
        const capped = applySeasonStatCaps(row, played);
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
          leagueResultsJoined,
        })
      ) {
        eligible += 1;
      }
    }

    const cap =
      snapRow?.clubCount ??
      surveyClubCount(root, lid) ??
      (lid.includes("bundesliga") ? 18 : lid.includes("first-division") ? 22 : 20);
    const eligibleStr = snapRow
      ? `${snapRow.eligibleClubCount}/${snapRow.clubCount}`
      : `${eligible}/${cap}`;
    const tableOk = snapRow?.finalTableMatchesSource ? "yes" : "no";
    console.log(`| \`${lid}\` | ${eligibleStr} | ${tableOk} | ${[...langs].sort().join(", ") || "en"} |`);
  }
}

main();