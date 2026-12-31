import fs from "node:fs";
import path from "node:path";
import {
  computeStandings,
  loadLeagueResultsFixture,
  pointsRuleForLeague,
  type StandingRow,
} from "./league-results-io.js";
import { LSI_SHRINK_K } from "./constants.js";
import type { LeagueSeasonStrengthIndex, SourceRef } from "./types.js";

export type EuropeanFixtureRow = {
  fixtureId: string;
  competitionEditionId: string;
  homeClubIdent: string;
  awayClubIdent: string;
  homeGoals: number;
  awayGoals: number;
  homeLeagueId?: string;
  awayLeagueId?: string;
};

export function loadEuropeanM1Fixtures(draftballerRoot: string): EuropeanFixtureRow[] {
  const p = path.join(draftballerRoot, "data/fixtures/european-club/m1-scope.json");
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as { fixtures: EuropeanFixtureRow[] };
  return raw.fixtures ?? [];
}

function pointsPerGame(row: StandingRow): number {
  return row.played > 0 ? row.points / row.played : 0;
}

function shrinkWeight(matchEquivalents: number, k = LSI_SHRINK_K): number {
  return matchEquivalents / (matchEquivalents + k);
}

/** Bradley–Terry style score from domestic table only; bridged via UEFA participants. */
export function computeLeagueStrengthIndices(
  draftballerRoot: string,
  leagueSeasonIds: string[],
  leagueIdBySeason: Map<string, string>,
  seasonEndYearBySeason: Map<string, number>,
  uefaEditionByLeagueSeason: Map<string, string>,
  europeanFixtures: EuropeanFixtureRow[],
  source: SourceRef,
): LeagueSeasonStrengthIndex[] {
  const domesticPpg = new Map<string, number>();
  const matchEq = new Map<string, number>();
  for (const lsId of leagueSeasonIds) {
    const bundle = loadLeagueResultsFixture(draftballerRoot, lsId);
    if (!bundle) {
      domesticPpg.set(lsId, 1);
      matchEq.set(lsId, 0);
      continue;
    }
    const leagueId = leagueIdBySeason.get(lsId) ?? lsId;
    const endY = seasonEndYearBySeason.get(lsId) ?? 2019;
    const rule = pointsRuleForLeague(leagueId, endY);
    const table = computeStandings(bundle.matches, rule);
    const avg =
      table.reduce((s, r) => s + pointsPerGame(r), 0) / Math.max(table.length, 1);
    domesticPpg.set(lsId, avg);
    matchEq.set(lsId, bundle.matches.length);
  }
  const globalAvg =
    [...domesticPpg.values()].reduce((a, b) => a + b, 0) / Math.max(domesticPpg.size, 1);

  const uefaSignal = new Map<string, number>();
  for (const lsId of leagueSeasonIds) {
    const edition = uefaEditionByLeagueSeason.get(lsId);
    if (!edition) continue;
    const fixtures = europeanFixtures.filter((f) => f.competitionEditionId === edition);
    if (!fixtures.length) continue;
    let goalsFor = 0;
    let goalsAgainst = 0;
    let n = 0;
    const leagueId = leagueIdBySeason.get(lsId);
    for (const f of fixtures) {
      const homeIn = f.homeLeagueId === leagueId || (!f.homeLeagueId && f.homeClubIdent);
      const awayIn = f.awayLeagueId === leagueId || (!f.awayLeagueId && f.awayClubIdent);
      if (homeIn) {
        goalsFor += f.homeGoals;
        goalsAgainst += f.awayGoals;
        n += 1;
      }
      if (awayIn) {
        goalsFor += f.awayGoals;
        goalsAgainst += f.homeGoals;
        n += 1;
      }
    }
    if (n > 0) {
      const gdPerGame = (goalsFor - goalsAgainst) / n;
      uefaSignal.set(lsId, gdPerGame);
    }
    matchEq.set(lsId, (matchEq.get(lsId) ?? 0) + fixtures.length * 0.5);
  }

  const uefaMean =
    uefaSignal.size > 0
      ? [...uefaSignal.values()].reduce((a, b) => a + b, 0) / uefaSignal.size
      : 0;

  const rawLsi = new Map<string, number>();
  for (const lsId of leagueSeasonIds) {
    const ppg = domesticPpg.get(lsId) ?? globalAvg;
    const domesticRatio = globalAvg > 0 ? ppg / globalAvg : 1;
    const uefa = uefaSignal.get(lsId);
    const uefaAdj = uefa != null ? 1 + 0.02 * (uefa - uefaMean) : 0;
    rawLsi.set(lsId, domesticRatio + uefaAdj);
  }

  return leagueSeasonIds.map((leagueSeasonId) => {
    const leagueId = leagueIdBySeason.get(leagueSeasonId) ?? leagueSeasonId;
    const eq = matchEq.get(leagueSeasonId) ?? 0;
    const w = shrinkWeight(eq);
    const raw = rawLsi.get(leagueSeasonId) ?? 1;
    const lsi = w * raw + (1 - w) * 1;
    const sparse = eq < LSI_SHRINK_K;
    const confidence = sparse ? Math.min(0.35, w) : Math.min(0.95, 0.4 + w * 0.55);
    return {
      leagueSeasonId,
      leagueId,
      lsi: Math.round(lsi * 1000) / 1000,
      confidence: Math.round(confidence * 1000) / 1000,
      matchEquivalents: Math.round(eq * 10) / 10,
      connectedToUefaGraph: uefaEditionByLeagueSeason.has(leagueSeasonId),
      source,
    };
  });
}