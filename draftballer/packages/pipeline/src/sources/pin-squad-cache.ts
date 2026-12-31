import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../config/paths.js";
import type { WikiFallbackLang } from "./wikipedia-locale.js";

/** Bump when squad HTML parsing logic changes (invalidates committed parse caches). */
export const SQUAD_PARSE_VERSION = 2;

export type CachedSquadRow = {
  displayName: string;
  wikipediaPlayerTitle?: string;
  shirtNumber?: number;
  positions: string[];
  nationality?: string;
  age?: number;
  birthDate?: string;
  appearances?: number;
  substituteAppearances?: number;
  goals?: number;
  leagueAppearances?: number;
  leagueGoals?: number;
  allCompetitionAppearances?: number;
  allCompetitionGoals?: number;
  starts?: number;
  statsIncomplete?: boolean;
  statsIncompleteReason?: string;
};

function htmlDigest(html: string): string {
  return crypto.createHash("sha256").update(html).digest("hex").slice(0, 16);
}

function cacheFileName(clubSeasonId: string, revisionId: number, html: string): string {
  return `${clubSeasonId}@r${revisionId}-v${SQUAD_PARSE_VERSION}-${htmlDigest(html)}.json`;
}

export function pinSquadCacheDir(root = draftballerRoot()): string {
  return path.join(root, "data/pin-derived/squad-rows");
}

export function readPinSquadCache(
  clubSeasonId: string,
  revisionId: number | undefined,
  html: string,
  root = draftballerRoot(),
): CachedSquadRow[] | undefined {
  if (!revisionId) return undefined;
  const p = path.join(pinSquadCacheDir(root), cacheFileName(clubSeasonId, revisionId, html));
  if (!fs.existsSync(p)) return undefined;
  const data = JSON.parse(fs.readFileSync(p, "utf8")) as { rows: CachedSquadRow[] };
  return data.rows;
}

export function writePinSquadCache(
  clubSeasonId: string,
  revisionId: number,
  html: string,
  rows: CachedSquadRow[],
  root = draftballerRoot(),
): void {
  const dir = pinSquadCacheDir(root);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, cacheFileName(clubSeasonId, revisionId, html));
  fs.writeFileSync(p, `${JSON.stringify({ rows }, null, 2)}\n`, "utf8");
}

export type ExtractSquadFn = (
  html: string,
  opts: { wikiLanguage: WikiFallbackLang },
) => CachedSquadRow[];