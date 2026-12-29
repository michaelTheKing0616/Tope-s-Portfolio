#!/usr/bin/env npx tsx
/** Re-resolve results club → Wikipedia season titles from pinned league-season HTML. */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { clubSeasonIdFromParts } from "../packages/pipeline/src/util/club-season-id.js";
import {
  matchResultsIdentToSeasonLink,
  parseClubSeasonLinksFromLeaguePage,
  stripResultsTeamSuffix,
} from "../packages/pipeline/src/sources/wikipedia-league-club-links.js";
import { readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";

type CoverageConfig = {
  schemaVersion: number;
  leagueSeasons: Array<{
    leagueSeasonId: string;
    seasonLabel: string;
    clubs: Array<{
      clubSeasonId: string;
      clubDisplayName: string;
      wikipediaSeasonTitle: string;
      schochasticsIdent?: string;
    }>;
  }>;
};

function main() {
  const root = draftballerRoot();
  const cfgPath = path.join(root, "data/curated/m1-coverage-1.json");
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as CoverageConfig;
  const byLeague: Record<string, Record<string, unknown>> = {};
  let fixed = 0;
  for (const ls of cfg.leagueSeasons) {
    const pin = readPinnedWikipediaParse(ls.leagueSeasonId);
    if (!pin?.html) {
      console.error(`Missing league pin ${ls.leagueSeasonId}`);
      continue;
    }
    const links = parseClubSeasonLinksFromLeaguePage(pin.html, ls.seasonLabel);
    byLeague[ls.leagueSeasonId] = {};
    for (const club of ls.clubs) {
      const ident = club.schochasticsIdent;
      if (!ident) continue;
      const link = matchResultsIdentToSeasonLink(ident, links);
      if (!link) continue;
      const display = stripResultsTeamSuffix(ident);
      const clubSeasonId = clubSeasonIdFromParts(display, ls.seasonLabel);
      if (
        club.wikipediaSeasonTitle !== link.wikipediaSeasonTitle ||
        club.clubSeasonId !== clubSeasonId
      ) {
        fixed += 1;
        console.log(
          `${club.clubSeasonId} -> ${clubSeasonId}: ${club.wikipediaSeasonTitle} -> ${link.wikipediaSeasonTitle}`,
        );
      }
      club.clubSeasonId = clubSeasonId;
      club.clubDisplayName = display;
      club.wikipediaSeasonTitle = link.wikipediaSeasonTitle;
      byLeague[ls.leagueSeasonId][ident] = {
        schochasticsIdent: ident,
        clubDisplayName: display,
        wikipediaSeasonTitle: link.wikipediaSeasonTitle,
        wikipediaClubTitle: link.linkText,
        clubSeasonId,
      };
    }
  }
  fs.writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`);
  fs.writeFileSync(
    path.join(root, "data/curated/m1-results-club-map.json"),
    `${JSON.stringify({ schemaVersion: 1, byLeagueSeason: byLeague }, null, 2)}\n`,
  );
  console.log(`Updated club links; ${fixed} titles changed`);
}

main();