import type { LicenceKind } from "@draftballer/data";

export type PositionBucket8 = "GK" | "CB" | "FB" | "DM" | "CM" | "AM" | "W" | "ST";

export type PlayerVersion = "club" | "international";

export type RatingBand = "star" | "starter" | "backup" | "fringe";

export type SourceRef = {
  sourceType: string;
  sourceId: string;
  licence?: LicenceKind;
  pageUrl?: string;
};

export type LeagueAdjustmentBreakdown = {
  leagueSeasonId: string;
  leagueStrengthIndex: number;
  lsiConfidence: number;
  withinLeagueZ: number;
  scalingFactor: number;
  baselineShift: number;
  leagueAdjustmentPoints: number;
  sparseLeague: boolean;
};

export type RatingExplanation = {
  ratingVersion: string;
  playerVersion: PlayerVersion;
  confidence: number;
  teamStrength: { teamElo: number; leagueMedianElo: number; source: SourceRef };
  playingTime: {
    appearances?: number;
    starts?: number;
    estimatedMinutes?: number;
    minutesEstimated: boolean;
  };
  output: Record<string, number | undefined>;
  age: { ageAtSeasonStart?: number; ageFactor: number; curveRef: string };
  withinLeagueValue: number;
  leagueAdjustment: LeagueAdjustmentBreakdown;
  recognition: {
    clubBonus: number;
    internationalBonus: number;
    lines: Array<{ label: string; bonus: number; source: SourceRef }>;
  };
  attributes: {
    pac?: number;
    sho?: number;
    pas?: number;
    dri?: number;
    def?: number;
    phy?: number;
    gk?: Record<string, number>;
    pasEstimate: boolean;
    driEstimate: boolean;
  };
  sources: SourceRef[];
};

export type ClubPlayerSeasonRating = {
  ratingId: string;
  playerId: string;
  clubSeasonId: string;
  leagueSeasonId: string;
  leagueId: string;
  seasonLabel: string;
  positionBucket: PositionBucket8;
  ovr: number;
  band: RatingBand;
  explanation: RatingExplanation;
};

export type TeamSeasonStrength = {
  leagueSeasonId: string;
  teamIdent: string;
  clubSeasonId?: string;
  elo: number;
  played: number;
  source: SourceRef;
};

export type LeagueSeasonStrengthIndex = {
  leagueSeasonId: string;
  leagueId: string;
  lsi: number;
  confidence: number;
  matchEquivalents: number;
  connectedToUefaGraph: boolean;
  source: SourceRef;
};

export type RatingFlagRecord = {
  flagId: string;
  createdAt: string;
  playerId: string;
  seasonLabel: string;
  clubSeasonId?: string;
  context: PlayerVersion;
  ovr: number;
  ratingVersion: string;
  reason: string;
};