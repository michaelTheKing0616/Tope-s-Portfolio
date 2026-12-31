import type { RecognitionRecord } from "@draftballer/data";
import { RECOGNITION_CAPS } from "./constants.js";
import type { PlayerVersion, SourceRef } from "./types.js";

export type RecognitionBonus = {
  total: number;
  lines: Array<{ label: string; bonus: number; source: SourceRef }>;
};

function sourceFromRecord(r: RecognitionRecord): SourceRef {
  return {
    sourceType: r.source.sourceType,
    sourceId: r.source.sourceId,
    licence: r.source.licence,
    pageUrl: r.source.pageUrl,
  };
}

export function recognitionBonusForClubSeason(
  records: RecognitionRecord[],
  playerId: string,
  clubSeasonId: string,
): RecognitionBonus {
  const lines: RecognitionBonus["lines"] = [];
  let total = 0;
  for (const r of records) {
    if (r.playerId !== playerId) continue;
    if (r.context !== "club") continue;
    if (r.clubSeasonId && r.clubSeasonId !== clubSeasonId) continue;
    if (r.outcome === "unknown") continue;
    let bonus = 0;
    let cap = 2;
    if (r.kind === "ballon-dor") {
      cap = RECOGNITION_CAPS.ballonDorMax;
      bonus = Math.min(cap, r.numericValue != null ? 5 - Math.min(r.numericValue, 4) : 2);
    } else if (r.kind === "team-of-season") {
      cap = RECOGNITION_CAPS.teamOfSeasonMax;
      bonus = cap;
    } else if (r.kind === "trophy") {
      cap = RECOGNITION_CAPS.trophyMax;
      bonus = cap;
    } else continue;
    const appsWeight = 1;
    bonus *= appsWeight;
    if (bonus < 0.5) bonus *= RECOGNITION_CAPS.perSmallContributionFactor;
    bonus = Math.min(bonus, cap);
    if (bonus <= 0) continue;
    total += bonus;
    lines.push({
      label: `${r.kind}: ${r.detail}`,
      bonus,
      source: sourceFromRecord(r),
    });
  }
  return { total: Math.min(total, RECOGNITION_CAPS.ballonDorMax + RECOGNITION_CAPS.teamOfSeasonMax + RECOGNITION_CAPS.trophyMax), lines };
}

export function recognitionBonusInternational(
  records: RecognitionRecord[],
  playerId: string,
): RecognitionBonus {
  const lines: RecognitionBonus["lines"] = [];
  let total = 0;
  for (const r of records) {
    if (r.playerId !== playerId) continue;
    if (r.context !== "international") continue;
    if (r.outcome === "unknown") continue;
    if (r.kind !== "international-caps") continue;
    const caps = r.numericValue ?? 0;
    const bonus = Math.min(RECOGNITION_CAPS.intlCapsMax, caps >= 50 ? 2 : caps >= 20 ? 1 : 0.5);
    if (bonus <= 0) continue;
    total += bonus;
    lines.push({
      label: `intl-caps: ${r.detail}`,
      bonus,
      source: sourceFromRecord(r),
    });
  }
  return { total: Math.min(total, RECOGNITION_CAPS.intlCapsMax), lines };
}

export function applyRecognitionToOvr(baseOvr: number, bonus: number, version: PlayerVersion): number {
  if (version === "international") return Math.min(99, baseOvr + bonus);
  return Math.min(99, baseOvr + bonus);
}