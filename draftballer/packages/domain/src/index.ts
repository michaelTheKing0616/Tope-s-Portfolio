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

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getCompetitionEdition } from "./competition-editions.js";

const rulesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data/rules");

export function loadRulesForEdition(editionId: string): unknown {
  const edition = getCompetitionEdition(editionId);
  if (!edition) return undefined;
  const p = path.join(rulesDir, edition.rulesFile);
  if (!fs.existsSync(p)) return undefined;
  return JSON.parse(fs.readFileSync(p, "utf8")) as unknown;
}

export {
  assertRulesFullyCited,
  isCitedRulesDocument,
  resolveCitedRuleValues,
  type CitedCompetitionRulesDocument,
  type CitedValue,
  type RulesFieldCitation,
} from "./cited-rules.js";
export {
  excerptAppearsInHtml,
  normalizeRulesPlainText,
  valueMatchesExcerpt,
  walkCitedFields,
} from "./rules-citation-verify.js";
export { booleanValueMatchesExcerpt } from "./rules-boolean-citation.js";
export {
  WD_ASSOCIATION_FOOTBALL_CLUB,
  WD_ASSOCIATION_FOOTBALL_PLAYER,
  WD_NATIONAL_ASSOCIATION_FOOTBALL_TEAM,
  ageAtSeasonStart,
  isFootballerFromIdentityMeta,
  seasonStartDateIso,
  seasonStartYearFromLabel,
  validatePlayerQidIdentity,
  type PlayerIdentityMeta,
  type PlayerQidIdentityContext,
  type PlayerQidIdentityIssueCode,
} from "./wikidata-player-identity-qa.js";