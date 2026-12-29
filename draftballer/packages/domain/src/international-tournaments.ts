import catalog from "../data/international-tournaments.json" with { type: "json" };

export type InternationalTournamentMeta = {
  tournamentId: string;
  displayName: string;
  teamCount: number;
};

export const INTERNATIONAL_TOURNAMENTS: InternationalTournamentMeta[] =
  catalog as InternationalTournamentMeta[];

export function getInternationalTournament(
  tournamentId: string,
): InternationalTournamentMeta | undefined {
  return INTERNATIONAL_TOURNAMENTS.find((t) => t.tournamentId === tournamentId);
}