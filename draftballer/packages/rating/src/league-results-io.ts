import fs from "node:fs";
import path from "node:path";

export type LeagueMatchRow = {
  date: string;
  homeIdent: string;
  awayIdent: string;
  homeGoals: number;
  awayGoals: number;
};

export type LeagueSeasonResultsBundle = {
  leagueSeasonId: string;
  competitionCountry: string;
  seasonStart: string;
  seasonEnd: string;
  matches: LeagueMatchRow[];
};

export type StandingRow = {
  teamIdent: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
};

export type PointsRule = { win: number; draw: number; loss: number };

export function pointsRuleForLeague(leagueId: string, seasonEndYear: number): PointsRule {
  if (leadIdStartsEng(leagueId) && seasonEndYear < 1982) {
    return { win: 2, draw: 1, loss: 0 };
  }
  return { win: 3, draw: 1, loss: 0 };
}

function leadIdStartsEng(leagueId: string): boolean {
  return leagueId.startsWith("eng");
}

export function loadLeagueResultsFixture(
  draftballerRoot: string,
  leagueSeasonId: string,
): LeagueSeasonResultsBundle | undefined {
  const file = path.join(draftballerRoot, "data/fixtures/league-results/m1-coverage-1.json");
  if (!fs.existsSync(file)) return undefined;
  const all = JSON.parse(fs.readFileSync(file, "utf8")) as {
    seasons?: Record<string, LeagueSeasonResultsBundle>;
  };
  return all.seasons?.[leagueSeasonId];
}

export function computeStandings(matches: LeagueMatchRow[], rule: PointsRule): StandingRow[] {
  const table = new Map<string, StandingRow>();
  const ensure = (ident: string) => {
    let row = table.get(ident);
    if (!row) {
      row = {
        teamIdent: ident,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0,
      };
      table.set(ident, row);
    }
    return row;
  };
  for (const m of matches) {
    const home = ensure(m.homeIdent);
    const away = ensure(m.awayIdent);
    home.played += 1;
    away.played += 1;
    home.goalsFor += m.homeGoals;
    home.goalsAgainst += m.awayGoals;
    away.goalsFor += m.awayGoals;
    away.goalsAgainst += m.homeGoals;
    if (m.homeGoals > m.awayGoals) {
      home.won += 1;
      away.lost += 1;
      home.points += rule.win;
      away.points += rule.loss;
    } else if (m.homeGoals < m.awayGoals) {
      away.won += 1;
      home.lost += 1;
      away.points += rule.win;
      home.points += rule.loss;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += rule.draw;
      away.points += rule.draw;
    }
  }
  return [...table.values()].sort(
    (a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst),
  );
}