import fs from "node:fs";
import path from "node:path";
import { ensureGitClone } from "./git-clone.js";

const MARTJ42 = "https://github.com/martj42/international_results.git";
const SCHOCHASTICS = "https://github.com/schochastics/football-data.git";

export function ensureMartj42(cacheRoot: string, commitSha?: string): string {
  const dest = path.join(cacheRoot, "martj42-international_results");
  ensureGitClone(MARTJ42, dest, { commitSha });
  return dest;
}

export function ensureSchochastics(cacheRoot: string, commitSha?: string): string {
  const dest = path.join(cacheRoot, "schochastics-football-data");
  ensureGitClone(SCHOCHASTICS, dest, { commitSha });
  return dest;
}

export function countCsvRows(filePath: string): number {
  if (!fs.existsSync(filePath)) return 0;
  const lines = fs.readFileSync(filePath, "utf8").split(/\n/).filter(Boolean);
  return Math.max(0, lines.length - 1);
}

export function leagueResultsCoverage(
  schochDir: string,
  _leagueFileHint: string,
  seasonEndYear: number,
): "complete" | "partial" | "missing" {
  const parquet = path.join(schochDir, "data", "results", "games.parquet");
  if (!fs.existsSync(parquet)) return "missing";
  if (seasonEndYear < 1888 || seasonEndYear > 2023) return "partial";
  return "partial";
}

export function countSchochasticsResultArtifacts(schochDir: string): number {
  const resultsDir = path.join(schochDir, "data", "results");
  if (!fs.existsSync(resultsDir)) return 0;
  return fs.readdirSync(resultsDir).length;
}