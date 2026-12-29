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

  for (const [clubSeasonId, members] of byClub) {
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

export function assertSnapshotIntegrity(bundle: SnapshotBundle): void {
  const issues = validateSnapshotSquads(bundle);
  if (issues.length) {
    throw new Error(
      `Snapshot integrity failed: ${issues.map((i) => i.message).join("; ")}`,
    );
  }
}