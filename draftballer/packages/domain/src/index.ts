export {
  COMPETITION_EDITIONS,
  getCompetitionEdition,
  type CompetitionEdition,
} from "./competition-editions.js";
export {
  INTERNATIONAL_TOURNAMENTS,
  getInternationalTournament,
  type InternationalTournamentMeta,
} from "./international-tournaments.js";

import { getCompetitionEdition } from "./competition-editions.js";
import engPremRules from "../data/rules/eng-premier-league.json" with { type: "json" };
import uefaRules from "../data/rules/uefa-club-cup.json" with { type: "json" };
import wcRules from "../data/rules/fifa-world-cup.json" with { type: "json" };

const RULES_BY_FILE: Record<string, unknown> = {
  "eng-premier-league.json": engPremRules,
  "uefa-club-cup.json": uefaRules,
  "fifa-world-cup.json": wcRules,
};

export function loadRulesForEdition(editionId: string): unknown {
  const edition = getCompetitionEdition(editionId);
  if (!edition) return undefined;
  return RULES_BY_FILE[edition.rulesFile];
}