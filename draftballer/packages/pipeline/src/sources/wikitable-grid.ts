import type { Cheerio, CheerioAPI } from "cheerio";
import type { Element } from "domhandler";
import {
  normalizeWikiHeaderLabel,
  setActiveWikiHeaderLanguage,
} from "./wikipedia-header-i18n.js";
import { headerCellRawText, wikiTableCellVisibleText } from "./wikipedia-table-utils.js";

export type StatMetric = "apps" | "goals" | "starts" | "subs" | "discipline" | "other";

const MAX_SYNTHETIC_TOTAL_APPS = 80;

let headerWikiLanguage = "en";

export function setWikitableHeaderLanguage(lang: string): void {
  headerWikiLanguage = lang || "en";
  setActiveWikiHeaderLanguage(headerWikiLanguage);
}

export function getWikitableHeaderLanguage(): string {
  return headerWikiLanguage;
}

export type ColumnDescriptor = {
  competition: string;
  metric: StatMetric;
};

export type ParsedAppearanceStat = {
  appearances: number;
  substituteAppearances?: number;
};

export function parseAppearanceStat(raw: string | undefined): ParsedAppearanceStat | undefined {
  if (!raw?.trim()) return undefined;
  const t = raw.trim().replace(/\[[\d]+\]/g, "");
  if (t === "—" || t === "–" || t.toLowerCase() === "n/a") return undefined;

  const plus = t.match(/^(\d+)\s*\+\s*(\d+)/);
  if (plus) {
    const a = parseInt(plus[1]!, 10);
    const subs = parseInt(plus[2]!, 10);
    if (!Number.isFinite(a) || !Number.isFinite(subs)) return undefined;
    return { appearances: a + subs, substituteAppearances: subs };
  }

  const paren = t.match(/^(\d+)\s*\((\d+)\)/);
  if (paren) {
    const apps = parseInt(paren[1]!, 10);
    const subs = parseInt(paren[2]!, 10);
    if (!Number.isFinite(apps) || !Number.isFinite(subs)) return undefined;
    return { appearances: apps, substituteAppearances: subs };
  }

  const plain = t.match(/^(\d+)/);
  if (!plain) return undefined;
  const n = parseInt(plain[1]!, 10);
  return Number.isFinite(n) ? { appearances: n } : undefined;
}

export function parseGoalsStat(raw: string | undefined): number | undefined {
  if (!raw?.trim()) return undefined;
  const t = raw.trim().replace(/\[[\d]+\]/g, "");
  if (t === "—" || t === "–") return undefined;
  const m = t.match(/^(\d+)/);
  if (!m) return undefined;
  const n = parseInt(m[1]!, 10);
  return Number.isFinite(n) ? n : undefined;
}

function normalizeHeaderLabel(text: string): string {
  return normalizeWikiHeaderLabel(
    text
      .replace(/\[[\d]+\]/g, "")
      .replace(/\s+/g, " ")
      .trim(),
    headerWikiLanguage,
  );
}

function isNoiseHeaderLabel(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (t.includes("{") || t.includes("mw-parser-output") || t.includes(".tooltip")) return true;
  return t.length > 64;
}

function metricFromHeader(label: string): StatMetric {
  if (/\b(app|appear|presenze|partite|spiele|partidos)/.test(label)) return "apps";
  if (/^(p|p\.|pld|played|apps?)$/.test(label)) return "apps";
  if (/^(g|g\.|gls|goals?)$/.test(label)) return "goals";
  if (/\b(goal|gls|reti|gol|tore|but)/.test(label)) return "goals";
  if (/\b(sts|start)/.test(label)) return "starts";
  if (/^sub\b|\bsub$/.test(label)) return "subs";
  if (/\b(discipline|book|card)/.test(label)) return "discipline";
  return "other";
}

function competitionFromHeader(label: string): string {
  const cleaned = label.replace(/\[[\d]+\]/g, "").trim();
  return cleaned || "unknown";
}

/** Expand wikitable header rows into one descriptor per logical data column. */
export function buildColumnDescriptors(
  $: CheerioAPI,
  table: Cheerio<Element>,
): ColumnDescriptor[] | null {
  const headerRows: Cheerio<Element>[] = [];
  let sawDataRow = false;
  const ROLE_SECTION_ROW =
    /^(goalkeepers?|defenders?|midfielders?|forwards?|players|management|other players)$/i;
  table.find("tr").each((__, tr) => {
    if (sawDataRow) return false;
    const cells = $(tr).find("th,td");
    const hasTd = cells.filter("td").length > 0;
    if (hasTd) {
      const labels = cells
        .toArray()
        .map((cell) => normalizeHeaderLabel($(cell).text()))
        .filter(Boolean);
      const headerishTd =
        !$(tr).find('a[href*="/wiki/"]').length &&
        labels.length >= 4 &&
        labels.some((h) => h === "player" || h.includes("player")) &&
        (labels.some((h) => /^start$/i.test(h)) ||
          labels.some((h) => /premier league|fa cup|league cup|total/.test(h)));
      if (!headerishTd) {
        sawDataRow = true;
        return false;
      }
    }
    if (cells.length === 1) {
      const lone = normalizeHeaderLabel(cells.first().text());
      if (ROLE_SECTION_ROW.test(lone)) {
        return;
      }
    }
    if (cells.length) headerRows.push($(tr));
  });
  if (!headerRows.length) return null;

  const grid: string[][] = [];
  const rowSpanRemain = new Map<string, string>();

  for (let r = 0; r < headerRows.length; r++) {
    const row: string[] = [];
    let col = 0;
    headerRows[r]!.find("th,td").each((__, cell) => {
      const $cell = $(cell);
      while (rowSpanRemain.has(`${r},${col}`)) {
        row.push(rowSpanRemain.get(`${r},${col}`)!);
        rowSpanRemain.delete(`${r},${col}`);
        col++;
      }
      let text = normalizeHeaderLabel(headerCellRawText($, $cell));
      if (isNoiseHeaderLabel(headerCellRawText($, $cell))) text = "";
      const colspan = parseInt($cell.attr("colspan") ?? "1", 10) || 1;
      const rowspan = parseInt($cell.attr("rowspan") ?? "1", 10) || 1;
      for (let c = 0; c < colspan; c++) {
        row.push(text);
        if (rowspan > 1) {
          for (let dr = 1; dr < rowspan; dr++) {
            rowSpanRemain.set(`${r + dr},${col}`, text);
          }
        }
        col++;
      }
    });
    while (rowSpanRemain.has(`${r},${col}`)) {
      row.push(rowSpanRemain.get(`${r},${col}`)!);
      rowSpanRemain.delete(`${r},${col}`);
      col++;
    }
    grid.push(row);
  }

  const width = Math.max(...grid.map((row) => row.length), 0);
  if (width === 0) return null;

  const descriptors: ColumnDescriptor[] = [];
  for (let c = 0; c < width; c++) {
    const parts = grid.map((row) => row[c] ?? "").filter(Boolean);
    const top = parts[0] ?? "";
    const sub = parts[parts.length - 1] ?? "";
    let competition = competitionFromHeader(top);
    let metric = metricFromHeader(sub || top);
    if (
      /^(p|p\.|pld|g|g\.|gls)$/.test(top) &&
      sub &&
      !/^(p|p\.|pld|g|g\.|gls)$/.test(sub)
    ) {
      competition = competitionFromHeader(sub);
      metric = metricFromHeader(top);
    } else if (metric === "other" && metricFromHeader(top) !== "other") {
      metric = metricFromHeader(top);
    }
    if (
      /^(total|overall|totals?\s*all)/i.test(competition) ||
      top === "total" ||
      /totals?\s*all\s*competitions/i.test(competition.replace(/\s+/g, " "))
    ) {
      competition = "Total";
    }
    if (/career|club total|at club|all time/i.test(parts.join(" "))) {
      competition = "Career";
      metric = "other";
    }
    if (!parts.some((p) => /app|goal|start|discipline|book|^p\.?$|^g\.?$|pld|played/.test(p))) {
      descriptors.push({ competition: competition || "info", metric: "other" });
    } else {
      descriptors.push({ competition, metric });
    }
  }
  return descriptors;
}

type ActiveSpan = { value: string; rowsLeft: number };

/** Expand one body row to logical columns (honours rowspan/colspan from prior rows). */
export function expandRowToLogicalCells(
  $: CheerioAPI,
  _table: Cheerio<Element>,
  tr: Cheerio<Element>,
  carry: Map<number, ActiveSpan>,
): string[] {
  const row: string[] = [];
  let col = 0;
  const place = (text: string, colspan: number, rowspan: number) => {
    for (let c = 0; c < colspan; c++) {
      while (carry.has(col)) {
        const span = carry.get(col)!;
        row[col] = span.value;
        span.rowsLeft -= 1;
        if (span.rowsLeft <= 0) carry.delete(col);
        col++;
      }
      row[col] = text;
      if (rowspan > 1) {
        carry.set(col, { value: text, rowsLeft: rowspan - 1 });
      }
      col++;
    }
  };

  tr.children("th,td").each((__, cell) => {
    const $cell = $(cell);
    const text = wikiTableCellVisibleText($, $cell);
    const colspan = parseInt($cell.attr("colspan") ?? "1", 10) || 1;
    const rowspan = parseInt($cell.attr("rowspan") ?? "1", 10) || 1;
    place(text, colspan, rowspan);
  });

  while (carry.has(col)) {
    const span = carry.get(col)!;
    row[col] = span.value;
    span.rowsLeft -= 1;
    if (span.rowsLeft <= 0) carry.delete(col);
    col++;
  }
  return row;
}

export function extractRowCellTexts(
  $: CheerioAPI,
  tr: Cheerio<Element>,
  table?: Cheerio<Element>,
): string[] {
  if (table) {
    const carry = new Map<number, ActiveSpan>();
    let found = false;
    table.find("tr").each((__, row) => {
      if (row === tr.get(0)) {
        found = true;
        return false;
      }
      if ($(row).find("td").length) {
        expandRowToLogicalCells($, table, $(row), carry);
      }
    });
    if (found) {
      return expandRowToLogicalCells($, table, tr, carry);
    }
  }
  const out: string[] = [];
  tr.find("td, th[scope='row']").each((__, cell) => {
    out.push(wikiTableCellVisibleText($, $(cell)));
  });
  return out;
}

export type RowCompetitionStats = {
  competition: string;
  appearances?: number;
  substituteAppearances?: number;
  goals?: number;
  /** Parsed from Start subcolumns before apps are derived. */
  starts?: number;
};

/** Locate Total apps/goals cells in a multi-competition squad statistics row. */
export function findTotalAppsGoalsColumnIndices(
  $: CheerioAPI,
  table: Cheerio<Element>,
): { appsIdx: number; goalsIdx: number } | null {
  const headerRows: Cheerio<Element>[] = [];
  table.find("tr").each((__, tr) => {
    if ($(tr).find("td").length) return false;
    headerRows.push($(tr));
  });
  if (!headerRows.length) return null;
  const row1 = headerRows[0]!;
  const row2 = headerRows[headerRows.length - 1]!;
  const subLabels = row2
    .find("th")
    .toArray()
    .map((th) => normalizeHeaderLabel(headerCellRawText($, $(th))));
  if (
    subLabels.some((h) => /^starts?$/.test(h)) &&
    subLabels.some((h) => /^sub$/.test(h)) &&
    !subLabels.some((h) => h.includes("app") || h.includes("goal"))
  ) {
    return null;
  }

  let compIndex = 0;
  let totalCompIndex = -1;

  row1.find("th").each((__, th) => {
    const $th = $(th);
    const colspan = parseInt($th.attr("colspan") ?? "1", 10) || 1;
    const label = normalizeHeaderLabel($th.text());

    if (label === "total" || /\btotal\b/.test(label)) {
      totalCompIndex = compIndex;
    }
    if (colspan >= 2) compIndex++;
  });

  if (totalCompIndex < 0) return null;
  const identityCols = identityColumnCountFromTable($, table);
  const appsIdx = identityCols + totalCompIndex * 2;
  const goalsIdx = appsIdx + 1;
  return { appsIdx, goalsIdx };
}

export function sumCompetitionColumns(
  $: CheerioAPI,
  table: Cheerio<Element>,
  cellTexts: string[],
  identityCols: number,
): RowCompetitionStats[] {
  const headerRows: Cheerio<Element>[] = [];
  table.find("tr").each((__, tr) => {
    if ($(tr).find("td").length) return false;
    headerRows.push($(tr));
  });
  if (headerRows.length < 2) return [];
  const row1 = headerRows[0]!;
  const row2 = headerRows[headerRows.length - 1]!;

  const competitions: string[] = [];
  row1.find("th").each((__, th) => {
    const $th = $(th);
    const colspan = parseInt($th.attr("colspan") ?? "1", 10) || 1;
    const label = competitionFromHeader($th.text());
    if (colspan >= 2 && !/^total$/i.test(label)) {
      competitions.push(label);
    }
  });

  const subLabels: string[] = [];
  row2.find("th").each((__, th) => {
    subLabels.push(normalizeHeaderLabel(headerCellRawText($, $(th))));
  });

  const stats: RowCompetitionStats[] = [];
  for (let c = 0; c < competitions.length; c++) {
    const appsIdx = identityCols + c * 2;
    const goalsIdx = appsIdx + 1;
    const appsRaw = cellTexts[appsIdx];
    const goalsRaw = cellTexts[goalsIdx];
    const parsedApps = parseAppearanceStat(appsRaw);
    const entry: RowCompetitionStats = {
      competition: competitions[c]!,
      appearances: parsedApps?.appearances,
      substituteAppearances: parsedApps?.substituteAppearances,
      goals: parseGoalsStat(goalsRaw),
    };
    if (
      entry.appearances !== undefined ||
      entry.goals !== undefined ||
      entry.substituteAppearances !== undefined
    ) {
      stats.push(entry);
    }
  }
  return stats;
}

function looksLikePositionCode(text: string): boolean {
  const t = text.trim();
  return /^(GK|DF|DFB|CB|LB|RB|WB|MF|CM|DM|AM|FW|CF|ST|LW|RW|F|D|M|G|A)$/i.test(t);
}

export function identityColumnCountFromTable($: CheerioAPI, table: Cheerio<Element>): number {
  let row1: Cheerio<Element> | undefined;
  table.find("tr").each((__, tr) => {
    if (row1) return false;
    if ($(tr).find("td").length) return;
    const thCount = $(tr).find("th").length;
    if (thCount >= 3) row1 = $(tr);
  });
  if (!row1) row1 = table.find("tr").first();
  let count = 0;
  row1.find("th").each((__, th) => {
    const colspan = parseInt($(th).attr("colspan") ?? "1", 10) || 1;
    const label = normalizeHeaderLabel($(th).text());
    if (
      colspan === 1 &&
      /^(no\.|no|pos\.|pos|name|nat\.|nat|nation|nationality|player|#)/.test(label)
    ) {
      count++;
    }
  });
  if (count >= 2) return count;
  let dataRow: Element | undefined;
  table.find("tr").each((__, tr) => {
    if (dataRow) return false;
    const cells = $(tr).find("td");
    if (cells.length >= 3 && $(tr).find('a[href*="/wiki/"]').length > 0) dataRow = tr;
  });
  if (dataRow) {
    const cells = $(dataRow).find("td");
    if (cells.length >= 2) {
      const first = $(cells[0]!).text().trim();
      const second = $(cells[1]!).text().trim();
      if (looksLikePositionCode(first) && second.length > 1) {
        return 2;
      }
    }
  }
  return count || 3;
}

export function statsFromRowByDescriptors(
  cellTexts: string[],
  descriptors: ColumnDescriptor[],
  identityColumnCount: number,
): {
  byCompetition: RowCompetitionStats[];
  total?: { appearances?: number; substituteAppearances?: number; goals?: number };
} {
  const byCompetition: RowCompetitionStats[] = [];
  const compMap = new Map<string, RowCompetitionStats>();

  for (let i = identityColumnCount; i < descriptors.length && i < cellTexts.length; i++) {
    const desc = descriptors[i]!;
    const raw = cellTexts[i] ?? "";
    if (desc.metric === "discipline" || desc.metric === "other") continue;

    let entry = compMap.get(desc.competition);
    if (!entry) {
      entry = { competition: desc.competition };
      compMap.set(desc.competition, entry);
      byCompetition.push(entry);
    }

    if (desc.metric === "apps") {
      const parsed = parseAppearanceStat(raw);
      if (parsed) {
        entry.appearances = parsed.appearances;
        entry.substituteAppearances = parsed.substituteAppearances;
      }
    } else if (desc.metric === "starts") {
      const n = parseGoalsStat(raw);
      if (n !== undefined) entry.starts = n;
    } else if (desc.metric === "subs") {
      const parsed = parseAppearanceStat(raw);
      if (parsed?.substituteAppearances !== undefined) {
        entry.substituteAppearances = parsed.substituteAppearances;
      } else {
        const n = parseGoalsStat(raw);
        if (n !== undefined) entry.substituteAppearances = n;
      }
    } else if (desc.metric === "goals") {
      const g = parseGoalsStat(raw);
      if (g !== undefined) entry.goals = (entry.goals ?? 0) + g;
    }
  }

  for (const entry of compMap.values()) {
    const subs = entry.substituteAppearances ?? 0;
    if (entry.starts !== undefined) {
      entry.appearances = entry.starts + subs;
    } else if (entry.appearances !== undefined && subs > 0) {
      entry.appearances = entry.appearances + subs;
      entry.substituteAppearances = subs;
    } else if (subs > 0 && entry.appearances === undefined) {
      entry.appearances = subs;
    }
  }

  let total =
    compMap.get("Total") ??
    compMap.get("total") ??
    [...compMap.values()].find((c) => /^total$/i.test(c.competition));
  const explicitTotalHasApps =
    total?.appearances !== undefined && (total.appearances ?? 0) > 0;
  if (!explicitTotalHasApps) {
    const comps = byCompetition.filter(
      (c) =>
        !/^total$/i.test(c.competition) &&
        c.competition !== "Discipline" &&
        c.competition !== "Career",
    );
    if (comps.length) {
      const summedApps = comps.reduce((s, c) => s + (c.appearances ?? 0), 0);
      if (summedApps <= MAX_SYNTHETIC_TOTAL_APPS) {
        total = {
          competition: "Total",
          appearances: summedApps,
          substituteAppearances: comps.reduce((s, c) => s + (c.substituteAppearances ?? 0), 0),
          goals: comps.reduce((s, c) => s + (c.goals ?? 0), 0),
        };
      }
    }
  }

  if (total && (total.appearances ?? 0) > MAX_SYNTHETIC_TOTAL_APPS) {
    const explicit =
      compMap.get("Total") ??
      compMap.get("total") ??
      [...compMap.values()].find((c) => /^total$/i.test(c.competition));
    if (explicit && (explicit.appearances ?? 0) <= MAX_SYNTHETIC_TOTAL_APPS) {
      total = explicit;
    } else {
      total.appearances = undefined;
      total.substituteAppearances = undefined;
    }
  }

  return {
    byCompetition,
    total: total
      ? {
          appearances: total.appearances,
          substituteAppearances: total.substituteAppearances,
          goals: total.goals,
        }
      : undefined,
  };
}