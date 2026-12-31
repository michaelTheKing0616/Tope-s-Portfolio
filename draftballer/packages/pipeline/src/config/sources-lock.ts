import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "./paths.js";

export type WikipediaLockEntry = {
  title: string;
  revisionId: number;
  wikiLanguage?: string;
  pageUrl?: string;
  licence?: string;
};

export type GitLockEntry = {
  url: string;
  commitSha: string;
};

export type SourcesLockFile = {
  schemaVersion: 1;
  wikipedia: Record<string, WikipediaLockEntry>;
  git?: Record<string, GitLockEntry>;
};

export function sourcesLockPath(root: string): string {
  return path.join(root, "data", "sources.lock.json");
}

export function loadSourcesLock(root = draftballerRoot()): SourcesLockFile | undefined {
  const p = sourcesLockPath(root);
  if (!fs.existsSync(p)) return undefined;
  return JSON.parse(fs.readFileSync(p, "utf8")) as SourcesLockFile;
}

export function wikipediaLockForClubSeason(
  lock: SourcesLockFile | undefined,
  clubSeasonId: string,
  fallbackTitle: string,
): WikipediaLockEntry | undefined {
  if (!lock) return undefined;
  return lock.wikipedia[clubSeasonId] ?? lock.wikipedia[fallbackTitle];
}

export function wikipediaLockForTournament(
  lock: SourcesLockFile | undefined,
  tournamentId: string,
  fallbackTitle: string,
): WikipediaLockEntry | undefined {
  if (!lock) return undefined;
  return lock.wikipedia[tournamentId] ?? lock.wikipedia[fallbackTitle];
}