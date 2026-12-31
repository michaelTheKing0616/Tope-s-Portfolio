#!/usr/bin/env npx tsx
/** Re-ingest one M1 club season into an existing snapshot (offline, uses pinned HTML). */
import fs from "node:fs";
import path from "node:path";
import {
  assertSquadRowsValid,
  evaluateClubPlayingTimeCoverage,
  isClubSeasonCoverageEligible,
} from "@draftballer/data";
import { playerIdFromWikiTitle } from "../packages/pipeline/src/util/player-id.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { loadM1CoverageConfig } from "../packages/pipeline/src/config/m1-coverage.js";
import {
  computeStandings,
  loadLeagueResultsFixture,
  pointsRuleForLeague,
} from "../packages/pipeline/src/sources/league-results.js";
import { applySeasonStatCaps } from "../packages/pipeline/src/sources/season-stat-limits.js";
import {
  extractSquadRowsFromSeasonHtml,
  readPinnedWikipediaParse,
  writePinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";
import { sanitizeNationalityLabel } from "../packages/pipeline/src/sources/wikipedia-table-utils.js";
import type { WikiFallbackLang } from "../packages/pipeline/src/sources/wikipedia-locale.js";
import type { ClubSeasonMemberCcBySa } from "../packages/pipeline/src/build/snapshot-types.js";

const SNAP_ID = "v1-m1-coverage-1-2026-12-29";

function seasonEndYear(seasonLabel: string): number {
  const m = seasonLabel.match(/(\d{4})[–-](\d{2}|\d{4})/);
  if (!m) return new Date().getFullYear();
  const start = parseInt(m[1]!, 10);
  const end = m[2]!.length === 2 ? start + 1 : parseInt(m[2]!, 10);
  return end;
}

async function main(): Promise<void> {
  const clubSeasonId = process.argv[2];
  if (!clubSeasonId) {
    console.error("Usage: m1-ingest-single-club-season.ts <clubSeasonId>");
    process.exit(1);
  }
  const root = draftballerRoot();
  const cfg = loadM1CoverageConfig(root);
  if (!cfg) throw new Error("M1 config missing");
  const club = cfg.leagueSeasons
    .flatMap((ls) => ls.clubs.map((c) => ({ ...c, leagueSeasonId: ls.leagueSeasonId })))
    .find((c) => c.clubSeasonId === clubSeasonId);
  if (!club) throw new Error(`Club ${clubSeasonId} not in M1 config`);

  const pin = readPinnedWikipediaParse(clubSeasonId);
  if (!pin?.html) throw new Error(`Missing pin ${clubSeasonId}`);
  writePinnedWikipediaParse(clubSeasonId, pin);

  const sourceLanguage = (pin.meta.wikiLanguage ?? "en") as WikiFallbackLang;
  const fixtureBundle = club.leagueSeasonId
    ? loadLeagueResultsFixture(club.leagueSeasonId)
    : undefined;
  const leagueMatchesPlayed =
    fixtureBundle && fixtureBundle.matches.length > 0
      ? computeStandings(
          fixtureBundle.matches,
          pointsRuleForLeague(club.leagueId, seasonEndYear(club.seasonLabel)),
        ).find((s) => s.teamIdent === club.schochasticsIdent)?.played
      : undefined;

  const squadRows = extractSquadRowsFromSeasonHtml(pin.html, {
    wikiLanguage: sourceLanguage,
  }).map((row) => {
    const capped = applySeasonStatCaps(row, leagueMatchesPlayed);
    return {
      ...row,
      nationality: sanitizeNationalityLabel(row.nationality),
      leagueAppearances: capped.leagueAppearances ?? undefined,
      leagueGoals: capped.leagueGoals ?? undefined,
      allCompetitionAppearances: capped.allCompetitionAppearances ?? undefined,
      allCompetitionGoals: capped.allCompetitionGoals ?? undefined,
      appearances: capped.allCompetitionAppearances ?? capped.appearances ?? undefined,
      goals: capped.allCompetitionGoals ?? capped.goals ?? undefined,
      statsIncomplete: capped.statsIncomplete ?? row.statsIncomplete,
    };
  });

  assertSquadRowsValid(
    clubSeasonId,
    squadRows.map((r) => ({
      displayName: r.displayName,
      positions: r.positions.length ? r.positions : ["unknown"],
      wikipediaPlayerTitle: r.wikipediaPlayerTitle,
      shirtNumber: r.shirtNumber,
      appearances: r.appearances,
      goals: r.goals,
    })),
    { clubDisplayName: club.clubDisplayName },
  );

  const playingCov = evaluateClubPlayingTimeCoverage(
    squadRows.map((r) => ({
      appearances: r.appearances,
      leagueAppearances: r.leagueAppearances,
      allCompetitionAppearances: r.allCompetitionAppearances,
      starts: r.starts,
    })),
  );
  const leagueResultsJoined = Boolean(fixtureBundle && fixtureBundle.matches.length > 0);
  const eligible = isClubSeasonCoverageEligible({
    ...playingCov,
    hasSquad: squadRows.length >= 11,
    leagueResultsJoined,
  });

  const snapDir = path.join(root, "data/snapshots", SNAP_ID);
  const cataloguePath = path.join(snapDir, "catalogue/club-seasons.json");
  const membersPath = path.join(snapDir, "cc-by-sa/club-season-members.json");
  const leaguePath = path.join(snapDir, "catalogue/league-seasons.json");
  const poolPath = path.join(snapDir, "draft-pool.json");

  const catalogue = JSON.parse(fs.readFileSync(cataloguePath, "utf8")) as Array<Record<string, unknown>>;
  const members = JSON.parse(fs.readFileSync(membersPath, "utf8")) as ClubSeasonMemberCcBySa[];
  const leagues = JSON.parse(fs.readFileSync(leaguePath, "utf8")) as Array<Record<string, unknown>>;
  const pool = JSON.parse(fs.readFileSync(poolPath, "utf8")) as { clubSeasonIds: string[] };

  const filteredMembers = members.filter((m) => m.clubSeasonId !== clubSeasonId);
  const newMembers: ClubSeasonMemberCcBySa[] = squadRows.map((row) => ({
    playerId: playerIdFromWikiTitle(row.wikipediaPlayerTitle, row.displayName),
    clubSeasonId,
    displayName: row.displayName,
    shirtNumber: row.shirtNumber,
    positions: row.positions.length ? row.positions : ["unknown"],
    nationality: row.nationality,
    ageAtSeasonStart: row.age,
    appearances: row.appearances,
    substituteAppearances: row.substituteAppearances,
    goals: row.goals,
    leagueAppearances: row.leagueAppearances,
    leagueGoals: row.leagueGoals,
    allCompetitionAppearances: row.allCompetitionAppearances,
    allCompetitionGoals: row.allCompetitionGoals,
    starts: row.starts,
    statsIncomplete: row.statsIncomplete,
    statsIncompleteReason: row.statsIncompleteReason,
    licence: "CC-BY-SA-4.0",
    wikipediaPlayerTitle: row.wikipediaPlayerTitle,
    wikipediaSeasonPageTitle: pin.meta.title,
    wikipediaRevisionId: pin.meta.revisionId,
    wikipediaPageUrl: pin.meta.pageUrl,
  }));

  const catIdx = catalogue.findIndex((c) => c.clubSeasonId === clubSeasonId);
  const entry = {
    clubSeasonId,
    clubDisplayName: club.clubDisplayName,
    seasonLabel: club.seasonLabel,
    leagueId: club.leagueId,
    leagueDisplayName: club.leagueDisplayName,
    divisionTier: club.divisionTier,
    wikipediaSeasonTitle: pin.meta.title,
    inInitialCuratedPool: false,
    leagueSeasonId: club.leagueSeasonId,
    schochasticsIdent: club.schochasticsIdent,
    squadCount: squadRows.length,
    completeness: {
      squad: squadRows.length >= 11 ? "complete" : "partial",
      playingTime: eligible ? "complete" : playingCov.rate >= 0.5 ? "partial" : "missing",
      results: leagueResultsJoined ? "complete" : "missing",
      lineup: "missing",
    },
    coverage: {
      eligible,
      appearanceCoverageRate: playingCov.rate,
      playersWithPlayingTime: playingCov.playersWithPlayingTime,
      playersInDenominator: playingCov.playersInDenominator,
      playersInSquad: playingCov.playersInSquad,
      leagueResultsJoined,
    },
    notes:
      sourceLanguage !== "en"
        ? `Wikipedia squad source: ${sourceLanguage}.wikipedia.org (${pin.meta.pageUrl})`
        : undefined,
  };
  if (catIdx >= 0) catalogue[catIdx] = entry;
  else catalogue.push(entry);

  if (!pool.clubSeasonIds.includes(clubSeasonId)) {
    pool.clubSeasonIds.push(clubSeasonId);
  }

  const lsIdx = leagues.findIndex((l) => l.leagueSeasonId === club.leagueSeasonId);
  if (lsIdx >= 0 && club.leagueSeasonId) {
    const clubsInLeague = catalogue.filter((c) => c.leagueSeasonId === club.leagueSeasonId);
    const eligibleCount = clubsInLeague.filter(
      (c) => (c.coverage as { eligible?: boolean })?.eligible,
    ).length;
    const ingested = clubsInLeague.filter((c) => ((c.squadCount as number) ?? 0) > 0).length;
    leagues[lsIdx] = {
      ...leagues[lsIdx],
      eligibleClubCount: eligibleCount,
      clubsIngestedCount: ingested,
      complete: eligibleCount >= (leagues[lsIdx]!.clubCount as number),
    };
  }

  fs.writeFileSync(membersPath, `${JSON.stringify([...filteredMembers, ...newMembers], null, 2)}\n`);
  fs.writeFileSync(cataloguePath, `${JSON.stringify(catalogue, null, 2)}\n`);
  fs.writeFileSync(leaguePath, `${JSON.stringify(leagues, null, 2)}\n`);
  fs.writeFileSync(poolPath, `${JSON.stringify(pool, null, 2)}\n`);

  console.log(
    JSON.stringify({ clubSeasonId, eligible, rate: playingCov.rate, squadRows: squadRows.length }),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});