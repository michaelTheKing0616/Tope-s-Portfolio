import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { headerTexts } from "./wikipedia-table-utils.js";
import { leagueTableColumnIndex } from "./wikipedia-league-table-headers.js";
import { normalizeFinalTableTeamKey, wikiFinalTableLabelForIdent } from "./wikipedia-club-season-resolve.js";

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
  /** Points subtracted per Wikipedia table footnotes (already reflected in `points`). */
  pointsDeducted?: number;
};

export function cleanFinalTableTeamLabel(raw: string): string {
  return raw
    .replace(/\[[a-z\d]+\]/gi, "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function teamLabelFromRow(_$: cheerio.CheerioAPI, tr: cheerio.Cheerio<Element>): string {
  const rowHeader = tr.find('th[scope="row"]').first();
  if (rowHeader.length) {
    const label = cleanFinalTableTeamLabel(rowHeader.text().replace(/\[[\d]+\]/g, "").trim());
    if (/^\d{1,2}$/.test(label)) return "";
    return label;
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
      if (
        !headers.some((h) => /^team\b/.test(h) || h === "club" || h.startsWith("club")) &&
        !joined.includes("team")
      ) {
        return;
      }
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

function findWikiFinalTableRow(
  wiki: ParsedLeagueTableRow[],
  wikiLabel: string,
): ParsedLeagueTableRow | undefined {
  const byWiki = new Map(wiki.map((r) => [normalizeFinalTableTeamKey(r.teamLabel), r]));
  return byWiki.get(normalizeFinalTableTeamKey(wikiLabel));
}

/** Parse point deductions from league-season article footnotes (e.g. [g] three points). */
export function parseLeagueTablePointDeductions(html: string): Map<string, number> {
  const $ = cheerio.load(html);
  const refNotes = new Map<string, string>();
  $("[id^='cite_note-']").each((_, el) => {
    const id = $(el).attr("id") ?? "";
    const letter = id.match(/cite_note-([a-z])-/i);
    const numeric = id.match(/cite_note-(\d+)-/);
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (letter) refNotes.set(letter[1]!.toLowerCase(), text);
    if (numeric) refNotes.set(numeric[1]!, text);
  });

  const deductions = new Map<string, number>();
  const applyNote = (teamLabel: string, noteText: string) => {
    const dm =
      noteText.match(/(\d+)\s*points?\s*(?:deducted|deduction|dock)/i) ??
      noteText.match(/(?:dock(?:ed)?|deduct(?:ed)?)\s+(\d+)\s*points?/i);
    if (dm) {
      const pts = parseInt(dm[1]!, 10);
      const key = normalizeFinalTableTeamKey(teamLabel);
      deductions.set(key, (deductions.get(key) ?? 0) + pts);
    }
  };

  $("[id^='cite_note-']").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    const docked = text.match(
      /^([^.;]+?)\s+was\s+(?:dock(?:ed)?|deducted)\s+(\d+)\s*points?/i,
    );
    if (docked) {
      const team = cleanFinalTableTeamLabel(docked[1]!);
      const pts = parseInt(docked[2]!, 10);
      const key = normalizeFinalTableTeamKey(team);
      deductions.set(key, (deductions.get(key) ?? 0) + pts);
    } else {
      const were = text.match(
        /^([^.;]+?)\s+were\s+(?:dock(?:ed)?|deducted)\s+(\d+)\s*points?/i,
      );
      if (were) {
        const team = cleanFinalTableTeamLabel(were[1]!);
        const pts = parseInt(were[2]!, 10);
        const key = normalizeFinalTableTeamKey(team);
        deductions.set(key, (deductions.get(key) ?? 0) + pts);
      }
    }
  });

  $("table.wikitable tr").each((_, tr) => {
    const label = teamLabelFromRow($, $(tr));
    if (!label) return;
    const raw = $(tr).find("th[scope='row']").text() + $(tr).text();
    for (const m of raw.matchAll(/\[([a-z]|\d+)\]/gi)) {
      const key = m[1]!.toLowerCase();
      const note = refNotes.get(key);
      if (note) applyNote(label, note);
    }
  });

  return deductions;
}

export function leagueTablesMatchWithClubMap(
  computed: Array<{ teamIdent: string; points: number; goalsFor: number; goalsAgainst: number }>,
  wiki: ParsedLeagueTableRow[],
  clubMap: Record<
    string,
    {
      wikipediaClubTitle?: string;
      wikipediaFinalTableLabel?: string;
      clubDisplayName?: string;
    }
  >,
  pointDeductions?: Map<string, number>,
): LeagueTableCompareResult {
  const mismatches: string[] = [];
  if (wiki.length < 5) {
    return { match: false, matchedTeams: 0, totalTeams: computed.length, mismatches: ["wiki table too short"] };
  }
  let matched = 0;
  for (const row of computed) {
    const wikiLabel = wikiFinalTableLabelForIdent(row.teamIdent, clubMap);
    const w = findWikiFinalTableRow(wiki, wikiLabel);
    if (!w) {
      mismatches.push(`${row.teamIdent}: no Wikipedia table row (tried "${wikiLabel}")`);
      continue;
    }
    const goalsMatch =
      w.goalsFor === row.goalsFor && w.goalsAgainst === row.goalsAgainst;
    const deducted =
      pointDeductions?.get(normalizeFinalTableTeamKey(w.teamLabel)) ??
      w.pointsDeducted ??
      0;
    const computedAfterDeduction = row.points - deducted;
    const pointsMatch = w.points === computedAfterDeduction;
    if (goalsMatch && pointsMatch) {
      matched += 1;
      if (deducted > 0) {
        mismatches.push(
          `${row.teamIdent}: applied ${deducted}p deduction (computed ${row.points}p → ${computedAfterDeduction}p, wiki ${w.points}p)`,
        );
      }
    } else {
      mismatches.push(
        `${row.teamIdent} vs ${w.teamLabel}: computed ${row.points}p ${row.goalsFor}-${row.goalsAgainst}, wiki ${w.points}p ${w.goalsFor}-${w.goalsAgainst}`,
      );
    }
  }
  const totalTeams = computed.length;
  const hardMismatches = mismatches.filter((m) => !/applied \d+p deduction/.test(m));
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