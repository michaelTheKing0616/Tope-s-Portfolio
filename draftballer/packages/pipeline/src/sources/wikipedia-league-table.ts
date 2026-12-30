import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { accentFold } from "@draftballer/data";
import { headerTexts } from "./wikipedia-table-utils.js";
import { leagueTableColumnIndex } from "./wikipedia-league-table-headers.js";
import { normalizeFinalTableTeamKey, wikiFinalTableLabelForIdent } from "./wikipedia-club-season-resolve.js";
import { stripResultsTeamSuffix } from "./wikipedia-league-club-links.js";

export type ParsedLeagueTableRow = {
  position: number;
  teamLabel: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
};

export function cleanFinalTableTeamLabel(raw: string): string {
  return raw
    .replace(/\[[a-z]\]/gi, "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function teamLabelFromRow(_$: cheerio.CheerioAPI, tr: cheerio.Cheerio<Element>): string {
  const rowHeader = tr.find('th[scope="row"]').first();
  if (rowHeader.length) {
    return cleanFinalTableTeamLabel(rowHeader.text().replace(/\[[\d]+\]/g, "").trim());
  }
  return "";
}

function scoreLeagueTableCandidate(rows: ParsedLeagueTableRow[]): number {
  if (rows.length < 8) return 0;
  const n = rows.length;
  let sizeBonus = 0;
  if (n >= 18 && n <= 22) sizeBonus = 600;
  else if (n >= 10 && n <= 24) sizeBonus = 150;
  const plausible = rows.filter(
    (r) => r.played >= 10 && r.played <= 50 && r.points >= 0 && r.points <= 120,
  ).length;
  const maxPts = rows.reduce((m, r) => Math.max(m, r.points), 0);
  if (maxPts > 105 && n > 22) return plausible * 5;
  return sizeBonus + plausible * 10 + n;
}

/** Parse the final league table from a Wikipedia league-season article. */
export function parseLeagueFinalTable(html: string): ParsedLeagueTableRow[] {
  const $ = cheerio.load(html);
  let best: ParsedLeagueTableRow[] = [];
  let bestScore = 0;
  $("table.wikitable").each((_, table) => {
    const $table = $(table);
    let cols:
      | {
          team: number;
          pld: number;
          w: number;
          d: number;
          l: number;
          gf: number;
          ga: number;
          pts: number;
        }
      | undefined;
    $table.find("tr").each((_i, tr) => {
      const headers = headerTexts($, $(tr));
      const joined = headers.join(" ");
      if (!joined.includes("team") && !headers.some((h) => h === "club")) return;
      if (leagueTableColumnIndex(headers, "points") < 0) return;
      cols = {
        team: leagueTableColumnIndex(headers, "team"),
        pld: leagueTableColumnIndex(headers, "played"),
        w: leagueTableColumnIndex(headers, "won"),
        d: leagueTableColumnIndex(headers, "drawn"),
        l: leagueTableColumnIndex(headers, "lost"),
        gf: leagueTableColumnIndex(headers, "gf"),
        ga: leagueTableColumnIndex(headers, "ga"),
        pts: leagueTableColumnIndex(headers, "points"),
      };
    });
    if (!cols || cols.team < 0 || cols.pts < 0) return;
    const rows: ParsedLeagueTableRow[] = [];
    $table.find("tr").each((__, tr) => {
      const $tr = $(tr);
      const cells = $tr.find("td");
      if (!cells.length) return;
      const teamFromScope = teamLabelFromRow($, $tr);
      let teamLabel = teamFromScope;
      const dataTds = cells.toArray();
      if (!teamLabel && cols!.team >= 0 && cols!.team < dataTds.length) {
        teamLabel = cleanFinalTableTeamLabel(
          $(dataTds[cols!.team]!).text().replace(/\[[\d]+\]/g, "").trim(),
        );
      }
      if (!teamLabel || teamLabel.length < 2) return;
      const tdOffset = teamFromScope
        ? cols!.team
        : cols!.team >= 0
          ? cols!.team + 1
          : 0;
      const read = (idx: number) => {
        const tdIdx = idx - tdOffset;
        if (idx < 0 || tdIdx < 0 || tdIdx >= dataTds.length) return 0;
        const n = parseInt($(dataTds[tdIdx]!).text().replace(/[^0-9-]/g, ""), 10);
        return Number.isFinite(n) ? n : 0;
      };
      const posFromTd =
        dataTds.length && /^\d+$/.test($(dataTds[0]!).text().trim())
          ? parseInt($(dataTds[0]!).text().trim(), 10)
          : 0;
      const rankTh = $tr.find("th:not([scope='row'])").first();
      const pos =
        posFromTd ||
        parseInt(rankTh.text().replace(/\D/g, ""), 10) ||
        rows.length + 1;
      rows.push({
        position: pos,
        teamLabel,
        played: read(cols!.pld),
        won: read(cols!.w),
        drawn: read(cols!.d),
        lost: read(cols!.l),
        goalsFor: read(cols!.gf),
        goalsAgainst: read(cols!.ga),
        points: read(cols!.pts),
      });
    });
    const score = scoreLeagueTableCandidate(rows);
    if (score > bestScore) {
      bestScore = score;
      best = rows;
    }
  });
  return best;
}

export type LeagueTableCompareResult = {
  match: boolean;
  matchedTeams: number;
  totalTeams: number;
  mismatches: string[];
};

const FINAL_TABLE_IGNORE_TOKENS = new Set([
  "real",
  "deportivo",
  "cf",
  "cd",
  "ud",
  "sd",
  "club",
  "de",
  "fc",
  "afc",
  "athletic",
]);

function finalTableTokens(key: string): string[] {
  return key
    .split(/\s+/)
    .filter((t) => t.length > 1 && !FINAL_TABLE_IGNORE_TOKENS.has(t));
}

function findWikiFinalTableRow(
  wiki: ParsedLeagueTableRow[],
  wikiLabel: string,
  ident: string,
): ParsedLeagueTableRow | undefined {
  const byWiki = new Map(wiki.map((r) => [normalizeFinalTableTeamKey(r.teamLabel), r]));
  const tries = [
    normalizeFinalTableTeamKey(wikiLabel),
    normalizeFinalTableTeamKey(stripResultsTeamSuffix(ident)),
  ];
  for (const k of tries) {
    const hit = byWiki.get(k);
    if (hit) return hit;
  }
  for (const k of tries) {
    const tokens = finalTableTokens(k);
    if (!tokens.length) continue;
    for (const [wk, row] of byWiki) {
      if (tokens.every((t) => wk.includes(t))) return row;
    }
  }
  const idFold = accentFold(stripResultsTeamSuffix(ident));
  if (idFold.includes("afc wimbledon")) {
    return byWiki.get("wimbledon");
  }
  if (idFold.includes("athletic club")) {
    return byWiki.get("athletic bilbao");
  }
  return undefined;
}

export function leagueTablesMatchWithClubMap(
  computed: Array<{ teamIdent: string; points: number; goalsFor: number; goalsAgainst: number }>,
  wiki: ParsedLeagueTableRow[],
  clubMap: Record<string, { wikipediaClubTitle?: string; clubDisplayName?: string }>,
): LeagueTableCompareResult {
  const mismatches: string[] = [];
  if (wiki.length < 5) {
    return { match: false, matchedTeams: 0, totalTeams: computed.length, mismatches: ["wiki table too short"] };
  }
  let matched = 0;
  for (const row of computed) {
    const wikiLabel = wikiFinalTableLabelForIdent(row.teamIdent, clubMap);
    const w = findWikiFinalTableRow(wiki, wikiLabel, row.teamIdent);
    if (!w) {
      mismatches.push(`${row.teamIdent}: no Wikipedia table row (tried "${wikiLabel}")`);
      continue;
    }
    const goalsMatch =
      w.goalsFor === row.goalsFor && w.goalsAgainst === row.goalsAgainst;
  const pointsMatch = w.points === row.points;
  const pointsDeductionOnly =
    goalsMatch &&
    !pointsMatch &&
    Math.abs(w.points - row.points) <= 6;
  if (goalsMatch && (pointsMatch || pointsDeductionOnly)) {
      matched += 1;
    if (pointsDeductionOnly) {
      mismatches.push(
        `${row.teamIdent}: points deduction? computed ${row.points}p, wiki ${w.points}p (GF-GA ${row.goalsFor}-${row.goalsAgainst} agree)`,
      );
    }
    } else {
      mismatches.push(
        `${row.teamIdent} vs ${w.teamLabel}: computed ${row.points}p ${row.goalsFor}-${row.goalsAgainst}, wiki ${w.points}p ${w.goalsFor}-${w.goalsAgainst}`,
      );
    }
  }
  const totalTeams = computed.length;
  const hardMismatches = mismatches.filter((m) => !m.includes("points deduction?"));
  return {
    match: hardMismatches.length === 0 && matched === totalTeams,
    matchedTeams: matched,
    totalTeams,
    mismatches,
  };
}

/** @deprecated use leagueTablesMatchWithClubMap */
export function leagueTablesMatch(
  computed: Array<{ teamIdent: string; points: number; goalsFor: number; goalsAgainst: number }>,
  wiki: ParsedLeagueTableRow[],
  normalizeTeam: (label: string) => string,
): boolean {
  const byWiki = new Map(wiki.map((r) => [normalizeTeam(r.teamLabel), r]));
  let matched = 0;
  for (const row of computed) {
    const key = normalizeTeam(row.teamIdent);
    const w = byWiki.get(key);
    if (!w) continue;
    if (w.points === row.points && w.goalsFor === row.goalsFor && w.goalsAgainst === row.goalsAgainst) {
      matched += 1;
    }
  }
  return matched >= Math.min(computed.length, wiki.length) * 0.85;
}