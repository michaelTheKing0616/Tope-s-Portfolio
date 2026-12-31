import fs from "node:fs";
import path from "node:path";
import type { EuropeanClubFixture } from "@draftballer/data";
import { ensureGitClone } from "./git-clone.js";

const REPO = "https://github.com/openfootball/champions-league.git";

export function ensureChampionsLeagueRepo(cacheRoot: string, commitSha?: string): string {
  const dest = path.join(cacheRoot, "openfootball-champions-league");
  ensureGitClone(REPO, dest, { commitSha });
  return dest;
}

const MATCH_LINE =
  /^\s*(\d{1,2}:\d{2})?\s*(.+?)\s+v\s+(.+?)\s+(\d+)\s*-\s*(\d+)/;

function parseTeamIdent(raw: string): { ident: string; country?: string } {
  const m = raw.trim().match(/^(.+?)\s+\(([A-Z]{3})\)\s*$/);
  if (m) return { ident: m[1]!.trim(), country: m[2] };
  return { ident: raw.trim() };
}

export function parseChampionsLeagueTxt(
  text: string,
  ctx: {
    competitionEditionId: string;
    seasonLabel: string;
    sourceId: string;
  },
): EuropeanClubFixture[] {
  const out: EuropeanClubFixture[] = [];
  let round = "group";
  for (const line of text.split(/\n/)) {
    if (/^▪/.test(line)) {
      round = line.replace(/^▪\s*/, "").trim().toLowerCase().replace(/\s+/g, "-");
      continue;
    }
    const m = line.match(MATCH_LINE);
    if (!m) continue;
    const home = parseTeamIdent(m[2]!);
    const away = parseTeamIdent(m[3]!);
    const homeGoals = parseInt(m[4]!, 10);
    const awayGoals = parseInt(m[5]!, 10);
    const date = m[1] ? undefined : undefined;
    const fixtureId = `ofcl:${ctx.competitionEditionId}:${home.ident}:${away.ident}:${homeGoals}-${awayGoals}:${out.length}`
      .replace(/\s+/g, "-")
      .slice(0, 140);
    out.push({
      fixtureId,
      competitionEditionId: ctx.competitionEditionId,
      seasonLabel: ctx.seasonLabel,
      round,
      date,
      homeClubIdent: home.ident,
      awayClubIdent: away.ident,
      homeGoals,
      awayGoals,
      source: {
        sourceType: "openfootball",
        sourceId: ctx.sourceId,
        licence: "CC0",
      },
    });
  }
  return out;
}

export function loadChampionsLeagueEdition(
  repoDir: string,
  folder: string,
  competitionEditionId: string,
  seasonLabel: string,
): EuropeanClubFixture[] {
  const clPath = path.join(repoDir, folder, "cl.txt");
  if (!fs.existsSync(clPath)) {
    throw new Error(`Missing openfootball champions-league cl.txt at ${clPath}`);
  }
  const text = fs.readFileSync(clPath, "utf8");
  return parseChampionsLeagueTxt(text, {
    competitionEditionId,
    seasonLabel,
    sourceId: `openfootball:champions-league:${folder}`,
  });
}