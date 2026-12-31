import editions from "../data/competition-editions.json" with { type: "json" };

export type CompetitionEdition = (typeof editions)[number];

export const COMPETITION_EDITIONS: CompetitionEdition[] = editions;

export function getCompetitionEdition(id: string): CompetitionEdition | undefined {
  return COMPETITION_EDITIONS.find((e) => e.id === id);
}