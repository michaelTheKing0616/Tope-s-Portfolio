import type { SnapshotBundle } from "./schemas.js";

export function membersForClubSeason(
  bundle: SnapshotBundle,
  clubSeasonId: string,
): SnapshotBundle["clubSeasonMembersCcBySa"] {
  return bundle.clubSeasonMembersCcBySa.filter((m) => m.clubSeasonId === clubSeasonId);
}

export function hiddenGemClueFields(
  member: SnapshotBundle["clubSeasonMembersCcBySa"][number],
): {
  age?: number;
  appearances?: number;
  goals?: number;
} {
  return {
    age: member.ageAtSeasonStart,
    appearances: member.appearances,
    goals: member.goals,
  };
}

export function assertDraftPoolLoadsFromSnapshot(bundle: SnapshotBundle): void {
  if (!bundle.draftPool.snapshotId) throw new Error("draft pool missing snapshotId");
  if (bundle.draftPool.clubSeasonIds.length < 1) {
    throw new Error("draft pool has no club seasons");
  }
  if (bundle.draftPool.playerIds.length < 1) {
    throw new Error("draft pool has no players");
  }
}