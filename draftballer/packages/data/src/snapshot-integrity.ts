import fs from "node:fs";
import { canonicalCountryLabel } from "./known-countries.js";
import type { ClubSeasonMemberCcBySa, SnapshotBundle } from "./schemas.js";
import {
  clubMembersToSquadRows,
  validateSquadRows,
  type SquadValidationIssue,
} from "./squad-validation.js";

export type IntegrityIssue = SquadValidationIssue | { code: string; message: string };

export function validateDraftPoolIntegrity(bundle: SnapshotBundle): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const memberClubIds = new Set(bundle.clubSeasonMembersCcBySa.map((m) => m.clubSeasonId));
  const intlTournamentIds = new Set(bundle.internationalSquads.map((s) => s.tournamentId));

  for (const clubSeasonId of bundle.draftPool.clubSeasonIds) {
    if (!memberClubIds.has(clubSeasonId)) {
      issues.push({
        code: "DRAFT_POOL_EMPTY_CLUB",
        message: `draft pool lists club-season ${clubSeasonId} with zero squad rows`,
      });
    }
  }
  for (const tournamentId of bundle.draftPool.tournamentIds) {
    if (!intlTournamentIds.has(tournamentId)) {
      issues.push({
        code: "DRAFT_POOL_EMPTY_TOURNAMENT",
        message: `draft pool lists tournament ${tournamentId} with zero squad rows`,
      });
    }
  }
  return issues;
}

export function validateSnapshotSquads(bundle: SnapshotBundle): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  issues.push(...validateDraftPoolIntegrity(bundle));

  const byClub = new Map<string, ClubSeasonMemberCcBySa[]>();
  for (const m of bundle.clubSeasonMembersCcBySa) {
    const list = byClub.get(m.clubSeasonId) ?? [];
    list.push(m);
    byClub.set(m.clubSeasonId, list);
  }

  const catalogueById = new Map(
    bundle.clubSeasonCatalogue.map((c) => [c.clubSeasonId, c]),
  );

  const draftClubIds = new Set(bundle.draftPool.clubSeasonIds);
  for (const [clubSeasonId, members] of byClub) {
    if (!draftClubIds.has(clubSeasonId)) continue;
    const cat = catalogueById.get(clubSeasonId);
    issues.push(
      ...validateSquadRows(clubSeasonId, clubMembersToSquadRows(members), {
        clubDisplayName: cat?.clubDisplayName,
        minSize: 11,
        maxSize: 60,
      }),
    );
  }

  const intlBySquadKey = new Map<string, typeof bundle.internationalSquads>();
  for (const s of bundle.internationalSquads) {
    const squadKey = `${s.tournamentId}:${s.nationCode}`;
    const list = intlBySquadKey.get(squadKey) ?? [];
    list.push(s);
    intlBySquadKey.set(squadKey, list);
  }
  for (const [squadKey, squads] of intlBySquadKey) {
    const rows = squads.map((s) => ({
      displayName: s.displayName,
      positions: s.position ? [s.position.toUpperCase()] : ["UNKNOWN"],
      wikipediaPlayerTitle:
        "wikipediaPlayerTitle" in s ? s.wikipediaPlayerTitle : undefined,
    }));
    issues.push(...validateSquadRows(squadKey, rows, { minSize: 11, maxSize: 60 }));
  }

  return issues;
}

export function validateSnapshotNationalities(bundle: SnapshotBundle): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  for (const m of bundle.clubSeasonMembersCcBySa) {
    if (m.nationality && !canonicalCountryLabel(m.nationality)) {
      issues.push({
        code: "INVALID_CLUB_NATIONALITY",
        message: `club member ${m.displayName} (${m.clubSeasonId}) has non-country nationality ${JSON.stringify(m.nationality)}`,
      });
    }
  }
  for (const p of bundle.playersCc0) {
    for (const n of p.nationalities) {
      if (n !== "Unknown" && !canonicalCountryLabel(n)) {
        issues.push({
          code: "INVALID_PLAYER_NATIONALITY",
          message: `player ${p.playerId} has non-country nationality ${JSON.stringify(n)}`,
        });
      }
    }
  }
  return issues;
}

export function validateWikidataIdentityFixture(
  bundle: SnapshotBundle,
  fixturePath: string,
): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  if (!fs.existsSync(fixturePath)) {
    issues.push({
      code: "WIKIDATA_FIXTURE_MISSING",
      message: `Wikidata fixture missing at ${fixturePath}`,
    });
    return issues;
  }
  const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as {
    identitiesByQid?: Record<string, { qid: string; nationalities?: string[] }>;
  };
  const byQid = fixture.identitiesByQid ?? {};
  for (const p of bundle.playersCc0) {
    const qid = p.wikidataQid;
    if (!qid) continue;
    const row = byQid[qid];
    if (!row) {
      issues.push({
        code: "WIKIDATA_IDENTITY_MISSING",
        message: `playersCc0 entry ${p.playerId} references ${qid} with no identitiesByQid row in fixture`,
      });
      continue;
    }
    const nats = (row.nationalities ?? []).filter((n) => n && n !== "Unknown");
    if (!nats.length) {
      issues.push({
        code: "WIKIDATA_IDENTITY_STUB",
        message: `identitiesByQid[${qid}] has no known nationalities`,
      });
    }
  }
  return issues;
}

export function assertSnapshotIntegrity(
  bundle: SnapshotBundle,
  options?: { wikidataFixturePath?: string },
): void {
  const issues = [
    ...validateSnapshotSquads(bundle),
    ...validateSnapshotNationalities(bundle),
    ...(options?.wikidataFixturePath
      ? validateWikidataIdentityFixture(bundle, options.wikidataFixturePath)
      : []),
  ];
  if (issues.length) {
    throw new Error(
      `Snapshot integrity failed: ${issues.map((i) => i.message).join("; ")}`,
    );
  }
}