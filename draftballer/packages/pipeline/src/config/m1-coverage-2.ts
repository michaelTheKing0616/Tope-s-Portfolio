import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "./paths.js";

export type M1IntlOpenFootballSpec = {
  tournamentId: string;
  displayName: string;
  openfootballEdition: string;
  /** Use `"*"` for every nation in squads.txt */
  nationCodes: string[];
};

export type M1IntlWikipediaSpec = {
  tournamentId: string;
  wikipediaTitle: string;
};

export type M1Coverage2Config = {
  schemaVersion: number;
  internationalTournaments: M1IntlOpenFootballSpec[];
  wikipediaInternationalPages: M1IntlWikipediaSpec[];
  /** competitionEditionId per M1 leagueSeasonId */
  leagueSeasonCompetitionEditions: Record<string, string>;
  /** UEFA club cup edition per M1 leagueSeasonId (calendar year = season end) */
  uefaClubEditionByLeagueSeason: Record<string, string>;
  awardWikipediaPages?: Array<{
    awardKind: "ballon-dor" | "team-of-season";
    leagueId?: string;
    leagueSeasonId?: string;
    seasonEndYear?: number;
    ballonAwardYear?: number;
    wikipediaTitle: string;
    pinId: string;
    teamOfSeasonParse?:
      | { style: "pfa-decade"; seasonHeading: string }
      | { style: "la-liga-league-page" }
      | { style: "serie-a-league-page" };
  }>;
};

export function m1Coverage2ConfigPath(root = draftballerRoot()): string {
  return path.join(root, "data/curated/m1-coverage-2.json");
}

export function loadM1Coverage2Config(root = draftballerRoot()): M1Coverage2Config | null {
  const p = m1Coverage2ConfigPath(root);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8")) as M1Coverage2Config;
}