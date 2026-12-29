import fs from "node:fs";
import path from "node:path";
import { ensureGitClone } from "./git-clone.js";

export type OpenFootballSquadPlayer = {
  name: string;
  position?: string;
  birthDate?: string;
  club?: string;
  number?: number;
  caps?: number;
};

export type WorldCupSquadRow = OpenFootballSquadPlayer & { nationCode: string };

const WORLDCUP_REPO = "https://github.com/openfootball/worldcup.git";

export function ensureWorldCupRepo(cacheRoot: string, commitSha?: string): string {
  const dest = path.join(cacheRoot, "openfootball-worldcup");
  ensureGitClone(WORLDCUP_REPO, dest, { commitSha });
  return dest;
}

export function resolveWorldCupEditionDir(repoDir: string, editionYear: string): string {
  const entries = fs.readdirSync(repoDir, { withFileTypes: true });
  const match = entries.find(
    (e) => e.isDirectory() && e.name.startsWith(`${editionYear}--`),
  );
  if (!match) {
    throw new Error(`No openfootball worldcup folder for year ${editionYear} under ${repoDir}`);
  }
  return path.join(repoDir, match.name);
}

const SECTION_RE = /^==\s+.+?\((\w{3})\)/;
const PLAYER_RE =
  /^\s*\(?\s*(\d+)\s*\)?\s+(GK|DF|MF|FW)\s+(.+?)\s{2,}##\s*(\d+)?\s*,\s*(.+)\s*$/;

export function parseWorldCupSquadsTxt(
  text: string,
  nationCodes: string[],
): WorldCupSquadRow[] {
  const wanted = new Set(nationCodes.map((c) => c.toUpperCase()));
  const out: WorldCupSquadRow[] = [];
  let currentCode: string | undefined;
  for (const line of text.split(/\n/)) {
    const section = line.match(SECTION_RE);
    if (section) {
      currentCode = section[1]!.toUpperCase();
      continue;
    }
    if (!currentCode || !wanted.has(currentCode)) continue;
    const m = line.match(PLAYER_RE);
    if (!m) continue;
    const name = m[3]!.trim();
    if (!name) continue;
    const caps = m[4] ? parseInt(m[4], 10) : undefined;
    out.push({
      nationCode: currentCode.toLowerCase(),
      name,
      position: m[2],
      number: parseInt(m[1]!, 10),
      caps: Number.isFinite(caps) ? caps : undefined,
      club: m[5]!.trim(),
    });
  }
  return out;
}

export function loadWorldCupSquads(
  repoDir: string,
  editionYear: string,
  nationCodes: string[],
): WorldCupSquadRow[] {
  const editionDir = resolveWorldCupEditionDir(repoDir, editionYear);
  const squadsTxt = path.join(editionDir, "squads.txt");
  if (!fs.existsSync(squadsTxt)) {
    throw new Error(`Missing openfootball squads.txt for ${editionYear} at ${squadsTxt}`);
  }
  return parseWorldCupSquadsTxt(fs.readFileSync(squadsTxt, "utf8"), nationCodes);
}

export function worldCupResultsCoverage(
  repoDir: string,
  editionYear: string,
): "complete" | "partial" | "missing" {
  try {
    const editionDir = resolveWorldCupEditionDir(repoDir, editionYear);
    const hasSquads = fs.existsSync(path.join(editionDir, "squads.txt"));
    const hasCup = fs.existsSync(path.join(editionDir, "cup.txt"));
    if (hasSquads && hasCup) return "complete";
    if (hasSquads || hasCup) return "partial";
    return "missing";
  } catch {
    return "missing";
  }
}