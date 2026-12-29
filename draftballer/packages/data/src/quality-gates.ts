import type { ClubSeasonCatalogueEntry, PlayerIdentityCc0 } from "./schemas.js";

type Player = PlayerIdentityCc0;
type ClubSeason = ClubSeasonCatalogueEntry;

export const GATE_MAX_BLANK_NAME_RATE = 0;
export const GATE_MAX_MISSING_COUNTRY_RATE = 0;

export type GateResult = {
  blankNameRate: number;
  missingCountryRate: number;
  passed: boolean;
  errors: string[];
};

export function evaluateIdentityGates(players: Player[]): GateResult {
  const errors: string[] = [];
  if (players.length === 0) {
    errors.push("No players in CC0 identity layer");
  }
  let blankNames = 0;
  let missingCountry = 0;
  for (const p of players) {
    if (!p.displayName.trim()) blankNames++;
    if (!p.nationalities.length || p.nationalities.every((c) => !c.trim())) {
      missingCountry++;
    }
  }
  const blankNameRate = players.length ? blankNames / players.length : 1;
  const missingCountryRate = players.length ? missingCountry / players.length : 1;
  if (blankNameRate > GATE_MAX_BLANK_NAME_RATE) {
    errors.push(`blank-name rate ${blankNameRate} exceeds ${GATE_MAX_BLANK_NAME_RATE}`);
  }
  if (missingCountryRate > GATE_MAX_MISSING_COUNTRY_RATE) {
    errors.push(
      `missing-country rate ${missingCountryRate} exceeds ${GATE_MAX_MISSING_COUNTRY_RATE}`,
    );
  }
  return {
    blankNameRate,
    missingCountryRate,
    passed: errors.length === 0,
    errors,
  };
}

const JUNK_CLUB_RE =
  /\b(zb home|not applicable|tm-|transfermarkt|undefined)\b/i;

export function validateWheelCatalogue(entries: ClubSeason[]): string[] {
  const errors: string[] = [];
  const pool = entries.filter((e) => e.inInitialCuratedPool);
  if (pool.length === 0) errors.push("Initial curated pool is empty in catalogue");
  for (const e of pool) {
    if (!e.clubDisplayName.trim()) errors.push(`${e.clubSeasonId}: blank club name`);
    if (JUNK_CLUB_RE.test(e.clubDisplayName)) {
      errors.push(`${e.clubSeasonId}: junk club name ${e.clubDisplayName}`);
    }
    if (!e.leagueDisplayName.trim()) {
      errors.push(`${e.clubSeasonId}: missing league display name`);
    }
    if (e.squadCount < 1) {
      errors.push(`${e.clubSeasonId}: catalogue reports zero squad members`);
    }
  }
  return errors;
}