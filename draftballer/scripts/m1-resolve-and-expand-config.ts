#!/usr/bin/env npx tsx
/**
 * Resolve every results club in the six M1 league seasons, validate pins, refresh config + map.
 */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { clubSeasonIdFromParts } from "../packages/pipeline/src/util/club-season-id.js";
import {
  expectedRoundRobinMatchCount,
  parseClubSeasonLinksFromLeaguePage,
  stripResultsTeamSuffix,
} from "../packages/pipeline/src/sources/wikipedia-league-club-links.js";
import {
  fetchWikipediaHtml,
  readPinnedWikipediaParse,
  resolveWikipediaTitle,
  writePinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";
import { validateClubSeasonPinTitle } from "../packages/pipeline/src/sources/club-season-pin.js";
import { resolveClubSeasonArticle } from "../packages/pipeline/src/sources/wikipedia-club-season-resolve.js";
import { m1ClubAliasForIdent } from "../packages/pipeline/src/sources/m1-club-aliases.js";
import { loadLeagueResultsFixture } from "../packages/pipeline/src/sources/league-results.js";

type LeagueSeasonCfg = {
  leagueSeasonId: string;
  leagueId: string;
  leagueDisplayName: string;
  seasonLabel: string;
  wikipediaLeagueSeasonTitle: string;
  competitionCountry: string;
  seasonStart: string;
  seasonEnd: string;
  clubCount?: number;
  matchCount?: number;
  expectedMatchCount?: number;
  clubs: Array<{
    clubSeasonId?: string;
    clubDisplayName: string;
    seasonLabel: string;
    leagueId: string;
    leagueDisplayName: string;
    divisionTier: number;
    leagueSeasonId: string;
    wikipediaSeasonTitle?: string;
    schochasticsIdent: string;
    mappingSource?: string;
    mappingNotes?: string;
    articleExists?: boolean;
  }>;
};

function teamsFromFixture(leagueSeasonId: string): string[] {
  const bundle = loadLeagueResultsFixture(leagueSeasonId);
  if (!bundle) return [];
  const teams = new Set<string>();
  for (const m of bundle.matches) {
    teams.add(m.homeIdent);
    teams.add(m.awayIdent);
  }
  return [...teams].sort();
}

async function main() {
  const root = draftballerRoot();
  const cfgPath = path.join(root, "data/curated/m1-coverage-1.json");
  const raw = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as {
    schemaVersion: number;
    leagueSeasons: LeagueSeasonCfg[];
  };
  const mappingReport: unknown[] = [];
  const byLeague: Record<string, Record<string, unknown>> = {};
  const pinDir = path.join(root, "data/pins/wikipedia-parse");

  for (const ls of raw.leagueSeasons) {
    const teams = teamsFromFixture(ls.leagueSeasonId);
    const leagueTitle = await resolveWikipediaTitle(ls.wikipediaLeagueSeasonTitle);
    const leagueHtml = await fetchWikipediaHtml(leagueTitle, undefined, { pinId: ls.leagueSeasonId });
    writePinnedWikipediaParse(ls.leagueSeasonId, leagueHtml);
    const links = parseClubSeasonLinksFromLeaguePage(leagueHtml.html, ls.seasonLabel);
    const bundle = loadLeagueResultsFixture(ls.leagueSeasonId);
    ls.matchCount = bundle?.matches.length ?? 0;
    ls.expectedMatchCount = expectedRoundRobinMatchCount(teams.length);
    ls.clubCount = teams.length;
    ls.clubs = [];
    byLeague[ls.leagueSeasonId] = {};

    for (const ident of teams) {
      const alias = m1ClubAliasForIdent(ls.leagueSeasonId, ident);
      const display = stripResultsTeamSuffix(ident);
      const wikiClubTitle = alias?.wikipediaClubTitle ?? display;
      const report = await resolveClubSeasonArticle({
        schochasticsIdent: ident,
        seasonLabel: ls.seasonLabel,
        leagueSeasonId: ls.leagueSeasonId,
        competitionCountry: ls.competitionCountry,
        leaguePageHtml: leagueHtml.html,
        leagueLinks: links,
      });
      mappingReport.push({ leagueSeasonId: ls.leagueSeasonId, ...report });
      const clubSeasonId = clubSeasonIdFromParts(display, ls.seasonLabel);
      if (report.resolved) {
        const pinPath = path.join(pinDir, `${clubSeasonId}.json`);
        const existing = readPinnedWikipediaParse(clubSeasonId);
        const pinCheck = validateClubSeasonPinTitle(
          existing?.meta.title ?? report.resolved.wikipediaSeasonTitle,
          ls.seasonLabel,
          wikiClubTitle,
        );
        if (existing && !pinCheck.valid) {
          fs.unlinkSync(pinPath);
          console.error(`Removed invalid pin ${clubSeasonId}: ${pinCheck.reasons.join("; ")}`);
        }
        let title = report.resolved.wikipediaSeasonTitle;
        try {
          title = await resolveWikipediaTitle(title);
        } catch {
          /* keep */
        }
        let ingested = false;
        try {
          const clubPage = await fetchWikipediaHtml(title, undefined, { pinId: clubSeasonId });
          let pageCheck = validateClubSeasonPinTitle(
            clubPage.meta.title,
            ls.seasonLabel,
            wikiClubTitle,
          );
          let pageToStore = clubPage;
          if (!pageCheck.valid) {
            mappingReport.push({
              leagueSeasonId: ls.leagueSeasonId,
              schochasticsIdent: ident,
              pinRejected: pageCheck.reasons,
            });
            const fallback = await resolveClubSeasonArticle({
              schochasticsIdent: ident,
              seasonLabel: ls.seasonLabel,
              leagueSeasonId: ls.leagueSeasonId,
              competitionCountry: ls.competitionCountry,
            });
            Object.assign(report, fallback);
            if (fallback.resolved) {
              let fbTitle = fallback.resolved.wikipediaSeasonTitle;
              try {
                fbTitle = await resolveWikipediaTitle(fbTitle);
              } catch {
                /* keep */
              }
              pageToStore = await fetchWikipediaHtml(fbTitle, undefined, { pinId: clubSeasonId });
              pageCheck = validateClubSeasonPinTitle(
                pageToStore.meta.title,
                ls.seasonLabel,
                wikiClubTitle,
              );
              report.resolved = pageCheck.valid ? fallback.resolved : undefined;
            } else {
              report.resolved = undefined;
            }
          }
          if (report.resolved && pageCheck.valid) {
            writePinnedWikipediaParse(clubSeasonId, pageToStore);
            ls.clubs.push({
              clubSeasonId,
              clubDisplayName: display,
              seasonLabel: ls.seasonLabel,
              leagueId: ls.leagueId,
              leagueDisplayName: ls.leagueDisplayName,
              divisionTier: 1,
              leagueSeasonId: ls.leagueSeasonId,
              wikipediaSeasonTitle: pageToStore.meta.title,
              schochasticsIdent: ident,
              mappingSource: report.resolved.source,
              articleExists: report.resolved.articleExists,
            });
            byLeague[ls.leagueSeasonId][ident] = {
              schochasticsIdent: ident,
              clubDisplayName: display,
              wikipediaSeasonTitle: pageToStore.meta.title,
              wikipediaClubTitle: wikiClubTitle,
              wikipediaFinalTableLabel:
                alias?.wikipediaFinalTableLabel ?? wikiClubTitle,
              clubSeasonId,
              mappingSource: report.resolved.source,
            };
            ingested = true;
          }
        } catch (e) {
          mappingReport.push({
            leagueSeasonId: ls.leagueSeasonId,
            schochasticsIdent: ident,
            fetchFailed: String(e),
            resolvedTitle: title,
          });
          report.resolved = undefined;
        }
        if (ingested) continue;
      }
      if (!report.resolved) {
        const unresolvedNote = [
          "No English Wikipedia club-season article.",
          report.searchQueryTried ? `search: ${report.searchQueryTried}` : "",
          report.searchHits?.length
            ? `hits: ${report.searchHits.slice(0, 6).join("; ")}`
            : "search: no hits",
          report.candidateTitlesTried?.length
            ? `candidates tried: ${report.candidateTitlesTried.slice(0, 4).join("; ")}…`
            : "",
        ]
          .filter(Boolean)
          .join(" ");
        ls.clubs.push({
          clubSeasonId,
          clubDisplayName: display,
          seasonLabel: ls.seasonLabel,
          leagueId: ls.leagueId,
          leagueDisplayName: ls.leagueDisplayName,
          divisionTier: 1,
          leagueSeasonId: ls.leagueSeasonId,
          schochasticsIdent: ident,
          mappingNotes: unresolvedNote,
          articleExists: false,
        });
        byLeague[ls.leagueSeasonId][ident] = {
          schochasticsIdent: ident,
          clubDisplayName: display,
          clubSeasonId,
          wikipediaClubTitle: wikiClubTitle,
          wikipediaFinalTableLabel:
            alias?.wikipediaFinalTableLabel ?? wikiClubTitle,
          noEnglishSeasonArticle: true,
          searchQueryTried: report.searchQueryTried,
          searchHits: report.searchHits ?? [],
          candidateTitlesTried: report.candidateTitlesTried ?? [],
          mappingNotes: unresolvedNote,
        };
        mappingReport.push({
          leagueSeasonId: ls.leagueSeasonId,
          schochasticsIdent: ident,
          unresolved: true,
          searchQueryTried: report.searchQueryTried,
          searchHits: report.searchHits,
          candidateTitlesTried: report.candidateTitlesTried,
        });
      }
    }
  }

  fs.writeFileSync(cfgPath, `${JSON.stringify({ schemaVersion: 2, leagueSeasons: raw.leagueSeasons }, null, 2)}\n`);
  fs.writeFileSync(
    path.join(root, "data/curated/m1-results-club-map.json"),
    `${JSON.stringify({ schemaVersion: 1, byLeagueSeason: byLeague }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(root, "data/curated/m1-mapping-report.json"),
    `${JSON.stringify({ schemaVersion: 1, clubs: mappingReport }, null, 2)}\n`,
  );
  console.log("Expanded config for", raw.leagueSeasons.length, "leagues");
}

await main();