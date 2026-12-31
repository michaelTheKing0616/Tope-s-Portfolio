import type { LeagueMatchRow } from "./league-results-io.js";
import type { SourceRef, TeamSeasonStrength } from "./types.js";

const K_ELO = 20;
const HOME_ADV = 60;

export function expectedScore(eloA: number, eloB: number): number {
  return 1 / (1 + 10 ** ((eloB - eloA) / 400));
}

export function computeTeamEloFromMatches(
  leagueSeasonId: string,
  matches: LeagueMatchRow[],
  teamIdentToClubSeason: Map<string, string | undefined>,
  source: SourceRef,
): TeamSeasonStrength[] {
  const elo = new Map<string, number>();
  const played = new Map<string, number>();
  const ensure = (ident: string) => {
    if (!elo.has(ident)) elo.set(ident, 1500);
    played.set(ident, (played.get(ident) ?? 0) + 1);
  };
  const sorted = [...matches].sort(
    (a, b) => a.date.localeCompare(b.date) || a.homeIdent.localeCompare(b.homeIdent),
  );
  for (const m of sorted) {
    ensure(m.homeIdent);
    ensure(m.awayIdent);
    const homeE = elo.get(m.homeIdent)! + HOME_ADV;
    const awayE = elo.get(m.awayIdent)!;
    const expHome = expectedScore(homeE, awayE);
    let scoreHome = 0.5;
    if (m.homeGoals > m.awayGoals) scoreHome = 1;
    else if (m.homeGoals < m.awayGoals) scoreHome = 0;
    const deltaHome = K_ELO * (scoreHome - expHome);
    const deltaAway = K_ELO * ((1 - scoreHome) - (1 - expHome));
    elo.set(m.homeIdent, elo.get(m.homeIdent)! + deltaHome);
    elo.set(m.awayIdent, elo.get(m.awayIdent)! + deltaAway);
  }
  return [...elo.entries()]
    .map(([teamIdent, rating]) => ({
      leagueSeasonId,
      teamIdent,
      clubSeasonId: teamIdentToClubSeason.get(teamIdent),
      elo: Math.round(rating * 10) / 10,
      played: played.get(teamIdent) ?? 0,
      source,
    }))
    .sort((a, b) => b.elo - a.elo);
}

export function leagueMedianElo(rows: TeamSeasonStrength[]): number {
  if (!rows.length) return 1500;
  const sorted = rows.map((r) => r.elo).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}