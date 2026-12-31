/** M1B Phase A — untuned rating engine (deterministic, free-data only). */
export const M1B_RATING_VERSION = "m1b-untuned-1.0.0";
export const M1B_RATING_DATA_VERSION = "v1-m1-coverage-1-2026-12-29";

export const CALIBRATION_LABEL = "UNCALIBRATED — EXPERT PRIOR" as const;

/** §3.3 starting bounds (LSI v1 bridging); refit in later calibration milestones. */
export const LSI_SCALING_BASE = 0.95;
export const LSI_SCALING_SLOPE = 0.2;
export const LSI_SCALING_MIN = 0.75;
export const LSI_SCALING_MAX = 1.15;
export const LSI_SHIFT_SLOPE = 6;
export const LSI_SHIFT_MIN = -3;
export const LSI_SHIFT_MAX = 3;

export const LSI_SHRINK_K = 30;

export const MAX_PCT_AT_90_PLUS = 0.02;
export const MAX_PCT_SAME_INTEGER_IN_SQUAD = 0.2;
export const MIN_SQUAD_SIZE_FOR_SPREAD_CHECK = 15;

export const RECOGNITION_CAPS = {
  ballonDorMax: 4,
  teamOfSeasonMax: 2,
  trophyMax: 2,
  intlCapsMax: 2,
  perSmallContributionFactor: 0.5,
} as const;

export const FLAG_RATING_STORAGE_KEY = "draftballer-rating-flags-v1";