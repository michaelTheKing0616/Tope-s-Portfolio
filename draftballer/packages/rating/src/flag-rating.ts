import { FLAG_RATING_STORAGE_KEY, M1B_RATING_VERSION } from "./constants.js";
import type { PlayerVersion, RatingFlagRecord } from "./types.js";

export { FLAG_RATING_STORAGE_KEY };

export function createFlagRecord(input: {
  playerId: string;
  seasonLabel: string;
  clubSeasonId?: string;
  context: PlayerVersion;
  ovr: number;
  reason: string;
  ratingVersion?: string;
}): RatingFlagRecord {
  const ts = new Date().toISOString();
  return {
    flagId: `flag-${input.playerId}-${input.seasonLabel.replace(/\s/g, "")}-${ts}`,
    createdAt: ts,
    playerId: input.playerId,
    seasonLabel: input.seasonLabel,
    clubSeasonId: input.clubSeasonId,
    context: input.context,
    ovr: input.ovr,
    ratingVersion: input.ratingVersion ?? M1B_RATING_VERSION,
    reason: input.reason,
  };
}

/** Browser local persistence shape (item 7). */
export type FlagRatingLocalStore = {
  schemaVersion: 1;
  storageKey: typeof FLAG_RATING_STORAGE_KEY;
  records: RatingFlagRecord[];
};

export function emptyFlagStore(): FlagRatingLocalStore {
  return { schemaVersion: 1, storageKey: FLAG_RATING_STORAGE_KEY, records: [] };
}