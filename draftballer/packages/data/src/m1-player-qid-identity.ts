import fs from "node:fs";
import path from "node:path";
import {
  validatePlayerQidIdentity,
  seasonStartDateIso,
  type PlayerIdentityMeta,
  type PlayerQidIdentityIssueCode,
} from "@draftballer/domain";
import type {
  PlayerIdentityCc0,
  ClubSeasonMemberCcBySa,
  ClubSeasonCatalogueEntry,
} from "./schemas.js";

export type M1PlayerQidValidationRow = {
  playerId: string;
  wikidataQid: string;
  clubSeasonId: string;
  seasonLabel: string;
  issues: PlayerQidIdentityIssueCode[];
};

export function loadPlayerIdentityMetaByQid(
  root: string,
): Record<string, PlayerIdentityMeta> | undefined {
  const p = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
  if (!fs.existsSync(p)) return undefined;
  const fixture = JSON.parse(fs.readFileSync(p, "utf8")) as {
    playerIdentityMetaByQid?: Record<string, PlayerIdentityMeta>;
  };
  return fixture.playerIdentityMetaByQid;
}

export function validateSnapshotPlayerQids(
  players: PlayerIdentityCc0[],
  members: ClubSeasonMemberCcBySa[],
  catalogue: ClubSeasonCatalogueEntry[],
  m1LeagueSeasonIds: Set<string>,
  metaByQid: Record<string, PlayerIdentityMeta>,
  clubSeasonQidById?: Record<string, string>,
): M1PlayerQidValidationRow[] {
  const catById = new Map(catalogue.map((c) => [c.clubSeasonId, c]));
  const failures: M1PlayerQidValidationRow[] = [];
  const byPlayer = new Map<string, ClubSeasonMemberCcBySa[]>();
  for (const m of members) {
    const cat = catById.get(m.clubSeasonId);
    if (!cat?.leagueSeasonId || !m1LeagueSeasonIds.has(cat.leagueSeasonId)) continue;
    const list = byPlayer.get(m.playerId) ?? [];
    list.push(m);
    byPlayer.set(m.playerId, list);
  }
  for (const p of players) {
    if (!p.wikidataQid) continue;
    const meta = metaByQid[p.wikidataQid];
    const memberRows = byPlayer.get(p.playerId) ?? [];
    if (!memberRows.length) continue;
    for (const m of memberRows) {
      const cat = catById.get(m.clubSeasonId)!;
      const seasonStartIso = seasonStartDateIso(cat.seasonLabel, cat.leagueId);
      const expectedClub = clubSeasonQidById?.[m.clubSeasonId];
      const issues = validatePlayerQidIdentity(meta, {
        seasonStartIso,
        expectedClubTeamQid: expectedClub,
        wikipediaPlayerTitle: m.wikipediaPlayerTitle,
      });
      const hard = issues.filter(
        (c) => c === "NOT_FOOTBALLER" || c === "AGE_OUT_OF_RANGE" || c === "MISSING_BIRTH_DATE",
      );
      if (hard.length) {
        failures.push({
          playerId: p.playerId,
          wikidataQid: p.wikidataQid,
          clubSeasonId: m.clubSeasonId,
          seasonLabel: cat.seasonLabel,
          issues: hard,
        });
      }
    }
  }
  return failures;
}