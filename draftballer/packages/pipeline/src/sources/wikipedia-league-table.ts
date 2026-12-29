import * as cheerio from "cheerio";
import { headerIndex, headerTexts } from "./wikipedia-table-utils.js";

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

/** Parse the final league table from a Wikipedia league-season article. */
export function parseLeagueFinalTable(html: string): ParsedLeagueTableRow[] {
  const $ = cheerio.load(html);
  let best: ParsedLeagueTableRow[] = [];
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
      if (!headers.some((h) => h.includes("point") || h === "pts")) return;
      const pld = headerIndex(headers, "pld", "p", "played", "mp");
      cols = {
        team: headerIndex(headers, "team", "club"),
        pld,
        w: headerIndex(headers, "w", "won", "win"),
        d: headerIndex(headers, "d", "drawn", "draw"),
        l: headerIndex(headers, "l", "lost", "loss"),
        gf: headerIndex(headers, "gf", "goals for", "f"),
        ga: headerIndex(headers, "ga", "goals against", "a"),
        pts: headerIndex(headers, "pts", "points", "pt"),
      };
    });
    if (!cols || cols.team < 0 || cols.pts < 0) return;
    const rows: ParsedLeagueTableRow[] = [];
    $table.find("tr").each((__, tr) => {
      const cells = $(tr).find("td");
      if (!cells.length) return;
      const teamCell = $(cells[cols!.team]);
      const teamLabel = teamCell.text().replace(/\[[\d]+\]/g, "").trim();
      if (!teamLabel || teamLabel.length < 3) return;
      const read = (idx: number) => {
        if (idx < 0) return 0;
        const n = parseInt($(cells[idx]).text().replace(/[^0-9-]/g, ""), 10);
        return Number.isFinite(n) ? n : 0;
      };
      const pos = read(0) || rows.length + 1;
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
    if (rows.length > best.length) best = rows;
  });
  return best;
}

export function leagueTablesMatch(
  computed: Array<{ teamIdent: string; points: number; goalsFor: number; goalsAgainst: number }>,
  wiki: ParsedLeagueTableRow[],
  normalizeTeam: (label: string) => string,
): boolean {
  if (wiki.length < 5) return false;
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