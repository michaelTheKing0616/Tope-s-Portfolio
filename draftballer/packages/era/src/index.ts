import profiles from "../data/era-profiles.json" with { type: "json" };
import editionMap from "../data/edition-era-map.json" with { type: "json" };

export type EraProfile = (typeof profiles)[number];

export const ERA_PROFILES: EraProfile[] = profiles;

export function getEraProfile(id: string): EraProfile | undefined {
  return ERA_PROFILES.find((p) => p.id === id);
}

export function getEraProfileForCompetitionEdition(
  competitionEditionId: string,
): EraProfile | undefined {
  const link = editionMap.find((m) => m.competitionEditionId === competitionEditionId);
  if (!link) return undefined;
  return getEraProfile(link.eraProfileId);
}