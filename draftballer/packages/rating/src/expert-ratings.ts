import fs from "node:fs";
import path from "node:path";
import type { PositionBucket8 } from "./types.js";

export type ExpertConfidence = "high" | "medium" | "low";

export type ExpertOutfieldAttributes = {
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
};

export type ExpertGkAttributes = {
  div: number;
  han: number;
  kic: number;
  ref: number;
  spd: number;
  pos: number;
};

export type ExpertRating = {
  playerId: string;
  clubSeasonId: string;
  primaryPosition: PositionBucket8;
  overall: number;
  attributes: ExpertOutfieldAttributes | ExpertGkAttributes;
  confidence: ExpertConfidence;
  reason: string;
};

const POSITIONS = new Set<PositionBucket8>(["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"]);

export function expertRatingKey(playerId: string, clubSeasonId: string): string {
  return `${playerId}\0${clubSeasonId}`;
}

/** Load hand-authored expert ratings. Does not compute overalls. */
export function loadExpertRatings(dir: string): ExpertRating[] {
  if (!fs.existsSync(dir)) return [];
  const rows: ExpertRating[] = [];
  for (const season of fs.readdirSync(dir).sort()) {
    const seasonDir = path.join(dir, season);
    if (!fs.statSync(seasonDir).isDirectory()) continue;
    for (const file of fs.readdirSync(seasonDir).sort()) {
      if (!file.endsWith(".jsonl")) continue;
      const text = fs.readFileSync(path.join(seasonDir, file), "utf8");
      for (const line of text.split("\n")) {
        if (!line.trim()) continue;
        const row = JSON.parse(line) as ExpertRating;
        if (!POSITIONS.has(row.primaryPosition)) {
          throw new Error(`bad primaryPosition for ${row.playerId} ${row.clubSeasonId}`);
        }
        rows.push(row);
      }
    }
  }
  return rows;
}

export function expertRatingsByKey(rows: ExpertRating[]): Map<string, ExpertRating> {
  const map = new Map<string, ExpertRating>();
  for (const row of rows) map.set(expertRatingKey(row.playerId, row.clubSeasonId), row);
  return map;
}
