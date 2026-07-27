/** Standing design rule §4.4 — exported for UI without pulling server-only modules. */
export const NO_POPULARITY_BONUS_RULE =
  "No attribute, bonus, or modifier may be driven by fame, marketability, or social following.";

/**
 * Bump when OVR math / calibration consumers must invalidate client pool caches
 * (GDD §8 rating snapshot versioning).
 */
export const RATING_ENGINE_REVISION = "ovr-pipeline-v4.3-attr-reconcile";
