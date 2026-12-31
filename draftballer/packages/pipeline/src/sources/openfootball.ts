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
  const allNations =
    nationCodes.length === 0 ||
    (nationCodes.length === 1 && nationCodes[0] === "*");
  const wanted = allNations
    ? null
    : new Set(nationCodes.map((c) => c.toUpperCase()));
  const out: WorldCupSquadRow[] = [];
  let currentCode: string | undefined;
  for (const line of text.split(/\n/)) {
    const section = line.match(SECTION_RE);
    if (section) {
      currentCode = section[1]!.toUpperCase();
      continue;
    }
    if (!currentCode || (wanted && !wanted.has(currentCode))) continue;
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

export type WorldCupFinalResult = {
  winnerCode?: string;
  runnerUpCode?: string;
  rawFinalLine?: string;
};

/** Best-effort parse of openfootball cup.txt final. */
export function parseWorldCupFinalFromCupTxt(text: string): WorldCupFinalResult {
  const lines = text.split(/\n/);
  let finalLine: string | undefined;
  for (const line of lines) {
    if (/Final/i.test(line) && /\d+\s*[-–]\s*\d+/.test(line)) {
      finalLine = line.trim();
    }
  }
  if (!finalLine) return {};
  const m = finalLine.match(/\((\w{3})\)\s+.+\s+(\d+)\s*[-–]\s*(\d+)\s+.+?\((\w{3})\)/);
  if (m) {
    return {
      winnerCode: m[1]!.toLowerCase(),
      runnerUpCode: m[4]!.toLowerCase(),
      rawFinalLine: finalLine,
    };
  }
  return { rawFinalLine: finalLine };
}

export function parseWorldCupFinalFromCupFinalsTxt(text: string): WorldCupFinalResult {
  const lines = text.split(/\n/);
  let inFinal = false;
  for (const line of lines) {
    if (/^▪\s*Final/i.test(line.trim())) {
      inFinal = true;
      continue;
    }
    if (inFinal && /^\s+\d{1,2}:\d{2}/.test(line)) continue;
    if (inFinal && /\d+\s*[-–]\s*\d+/.test(line)) {
      const codes = [...line.matchAll(/\((\w{3})\)/g)].map((m) => m[1]!.toLowerCase());
      const score = line.match(/(\d+)\s*[-–]\s*(\d+)/);
      const namePair = line.match(
        /UTC[^A-Za-z]*([A-Za-z][A-Za-z\s'.-]+?)\s+\d+\s*[-–]\s*\d+[^A-Za-z]+([A-Za-z][A-Za-z\s'.-]+?)\s+@/,
      );
      if (codes.length >= 2 && score) {
        return {
          winnerCode: codes[0],
          runnerUpCode: codes[1],
          rawFinalLine: line.trim(),
        };
      }
      if (namePair) {
        return {
          winnerCode: namePair[1]!.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 24),
          runnerUpCode: namePair[2]!.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 24),
          rawFinalLine: line.trim(),
        };
      }
      return { rawFinalLine: line.trim() };
    }
    if (inFinal && line.trim() === "") continue;
    if (inFinal && /^▪/.test(line)) break;
  }
  return {};
}

export function loadWorldCupFinalResult(
  repoDir: string,
  editionYear: string,
): WorldCupFinalResult {
  try {
    const editionDir = resolveWorldCupEditionDir(repoDir, editionYear);
    const cupFinals = path.join(editionDir, "cup_finals.txt");
    if (fs.existsSync(cupFinals)) {
      const fromFinals = parseWorldCupFinalFromCupFinalsTxt(fs.readFileSync(cupFinals, "utf8"));
      if (fromFinals.rawFinalLine || fromFinals.winnerCode) return fromFinals;
    }
    const cupTxt = path.join(editionDir, "cup.txt");
    if (!fs.existsSync(cupTxt)) return {};
    return parseWorldCupFinalFromCupTxt(fs.readFileSync(cupTxt, "utf8"));
  } catch {
    return {};
  }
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