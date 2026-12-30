import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../config/paths.js";

export type ClubAliasEntry = {
  wikipediaClubTitle: string;
  wikipediaFinalTableLabel: string;
};

type AliasFile = {
  global?: Record<string, ClubAliasEntry>;
  byLeagueSeason?: Record<string, Record<string, ClubAliasEntry>>;
};

let cached: AliasFile | undefined;

export function loadM1ClubAliases(): AliasFile {
  if (cached) return cached;
  const p = path.join(draftballerRoot(), "data/curated/m1-club-aliases.json");
  cached = JSON.parse(fs.readFileSync(p, "utf8")) as AliasFile;
  return cached;
}

export function m1ClubAliasForIdent(
  leagueSeasonId: string,
  schochasticsIdent: string,
): ClubAliasEntry | undefined {
  const file = loadM1ClubAliases();
  return (
    file.byLeagueSeason?.[leagueSeasonId]?.[schochasticsIdent] ??
    file.global?.[schochasticsIdent]
  );
}