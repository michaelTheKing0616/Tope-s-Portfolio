import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "./paths.js";

export type M1ClubSeasonSpec = {
  clubSeasonId: string;
  clubDisplayName: string;
  seasonLabel: string;
  leagueId: string;
  leagueDisplayName: string;
  divisionTier: number;
  wikipediaSeasonTitle: string;
  leagueSeasonId?: string;
  schochasticsIdent?: string;
  inInitialCuratedPool: boolean;
  mappingNotes?: string;
};

export type M1LeagueSeasonSpec = {
  leagueSeasonId: string;
  leagueId: string;
  leagueDisplayName: string;
  seasonLabel: string;
  wikipediaLeagueSeasonTitle: string;
  competitionCountry: string;
  seasonStart: string;
  seasonEnd: string;
  clubs: M1ClubSeasonSpec[];
};

export function m1CoverageConfigPath(root = draftballerRoot()): string {
  return path.join(root, "data/curated/m1-coverage-1.json");
}

export function m1CoverageEnabled(_root = draftballerRoot(), snapshotId?: string): boolean {
  if (process.env.DRAFTBALLER_M1_COVERAGE === "0") return false;
  if (process.env.DRAFTBALLER_M1_COVERAGE === "1") return true;
  if (snapshotId?.startsWith("v1-m1-coverage")) return true;
  return false;
}

export function loadM1CoverageConfig(root = draftballerRoot()): {
  leagueSeasons: M1LeagueSeasonSpec[];
} | null {
  const p = m1CoverageConfigPath(root);
  if (!fs.existsSync(p)) return null;
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as {
    leagueSeasons: Array<Omit<M1LeagueSeasonSpec, "clubs"> & { clubs: Omit<M1ClubSeasonSpec, "inInitialCuratedPool">[] }>;
  };
  return {
    leagueSeasons: raw.leagueSeasons.map((ls) => ({
      ...ls,
      clubs: ls.clubs
        .filter((c) => c.clubSeasonId && c.wikipediaSeasonTitle)
        .map((c) => {
          const {
            surveySquadCount: _a,
            surveyAppearanceRate: _b,
            surveyEligible: _c,
            error: _e,
            ...rest
          } = c as M1ClubSeasonSpec & {
            surveySquadCount?: number;
            surveyAppearanceRate?: number;
            surveyEligible?: boolean;
            error?: string;
          };
          return { ...rest, inInitialCuratedPool: false };
        }),
    })),
  };
}

export function mergedClubSeasonSpecs(
  initial: M1ClubSeasonSpec[],
  m1: M1ClubSeasonSpec[],
): M1ClubSeasonSpec[] {
  const byId = new Map<string, M1ClubSeasonSpec>();
  for (const c of m1) byId.set(c.clubSeasonId, c);
  for (const c of initial) {
    const m1Row = byId.get(c.clubSeasonId);
    byId.set(c.clubSeasonId, {
      ...m1Row,
      ...c,
      leagueSeasonId: m1Row?.leagueSeasonId ?? c.leagueSeasonId,
      schochasticsIdent: m1Row?.schochasticsIdent ?? c.schochasticsIdent,
      inInitialCuratedPool: true,
    });
  }
  return [...byId.values()];
}