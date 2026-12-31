import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";
import type { CitedValue, RulesFieldCitation } from "@draftballer/domain";
import { normalizeRulesPlainText } from "@draftballer/domain";
import { draftballerRoot } from "../config/paths.js";
import { readPinnedWikipediaParse } from "./wikipedia.js";

type PinMeta = { pinId: string; pageUrl: string; revisionId?: number };

type Extracted = { value: unknown; excerpt: string };

function cite(meta: PinMeta, excerpt: string): RulesFieldCitation {
  return {
    sourceType: "wikipedia",
    pinId: meta.pinId,
    pageUrl: meta.pageUrl,
    revisionId: meta.revisionId,
    excerpt: excerpt.slice(0, 280),
  };
}

function cited<T>(value: T, meta: PinMeta, excerpt: string): CitedValue<T> {
  return { value, citation: cite(meta, excerpt) };
}

function infoboxRows(html: string): Array<[string, string]> {
  const $ = cheerio.load(html);
  const rows: Array<[string, string]> = [];
  $("table.infobox").first().find("tr").each((_, tr) => {
    const th = $(tr).find("th").first().text().replace(/\s+/g, " ").trim();
    const td = $(tr).find("td").first().text().replace(/\s+/g, " ").trim();
    if (th && td) rows.push([th, td]);
  });
  return rows;
}

function infoboxCell(html: string, labelRe: RegExp): string | undefined {
  for (const [th, td] of infoboxRows(html)) {
    if (labelRe.test(th)) return td;
  }
  return undefined;
}

function plainSentenceContaining(html: string, needle: RegExp, maxLen = 280): string | undefined {
  const plain = normalizeRulesPlainText(html);
  const m = plain.match(needle);
  if (!m || m.index === undefined) return undefined;
  const idx = m.index;
  let start = plain.lastIndexOf(". ", idx);
  start = start < 0 ? Math.max(0, idx - 60) : start + 2;
  let end = plain.indexOf(". ", idx);
  if (end < 0) end = Math.min(plain.length, idx + maxLen);
  else end += 1;
  let sent = plain.slice(start, end).trim();
  if (!needle.test(sent)) {
    sent = plain.slice(idx, Math.min(plain.length, idx + maxLen)).trim();
  }
  return sent.length >= 12 && needle.test(sent) ? sent.slice(0, maxLen) : undefined;
}

function loadSupplements(editionId: string): Record<string, string> {
  const p = path.join(draftballerRoot(), "data/curated/m1-competition-rules-supplements.json");
  if (!fs.existsSync(p)) return {};
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, Record<string, string>>;
  return raw[editionId] ?? {};
}

function loadCurated(editionId: string): Record<string, Extracted> {
  const p = path.join(draftballerRoot(), "data/curated/m1-competition-rules-curated-fields.json");
  if (!fs.existsSync(p)) return {};
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as Record<
    string,
    Record<string, { value: unknown; excerpt: string; pinId?: string }>
  >;
  const out: Record<string, Extracted> = {};
  for (const [k, v] of Object.entries(raw[editionId] ?? {})) {
    if (v?.excerpt !== undefined) out[k] = { value: v.value, excerpt: v.excerpt };
  }
  return out;
}

function pinHtml(pinId: string): { html: string; meta: PinMeta } | undefined {
  const pin = readPinnedWikipediaParse(pinId);
  if (!pin) return undefined;
  return {
    html: pin.html,
    meta: {
      pinId,
      pageUrl: pin.meta.pageUrl,
      revisionId: pin.meta.revisionId,
    },
  };
}

function pickField(
  editionId: string,
  fieldKey: string,
  primaryHtml: string,
  primaryMeta: PinMeta,
  extract: (html: string) => Extracted | undefined,
): CitedValue<unknown> | undefined {
  const supplements = loadSupplements(editionId);
  const curated = loadCurated(editionId);

  const supPin = supplements[fieldKey];
  if (supPin) {
    const sup = pinHtml(supPin);
    if (sup) {
      const hit = extract(sup.html);
      if (hit) return cited(hit.value, sup.meta, hit.excerpt);
    }
  }

  const hitPrimary = extract(primaryHtml);
  if (hitPrimary) return cited(hitPrimary.value, primaryMeta, hitPrimary.excerpt);

  const cur = curated[fieldKey];
  if (cur) {
    const pinForCurated = supplements[fieldKey] ?? primaryMeta.pinId;
    const src = pinHtml(pinForCurated);
    const meta = src?.meta ?? primaryMeta;
    return cited(cur.value, meta, cur.excerpt);
  }

  return undefined;
}

function extractTeams(html: string, _kind: string): Extracted | undefined {
  const teamsCell = infoboxCell(html, /^teams$/i);
  if (!teamsCell) return undefined;
  const comp = teamsCell.match(/competition proper:\s*(\d{1,3})/i);
  if (comp) {
    return {
      value: parseInt(comp[1]!, 10),
      excerpt: `Competition proper: ${comp[1]}`,
    };
  }
  const m = teamsCell.match(/^(\d{1,3})\b/) ?? teamsCell.match(/\b(\d{1,3})\s*(?:teams|nations)/i);
  if (m) return { value: parseInt(m[1]!, 10), excerpt: teamsCell.slice(0, 280) };
  return undefined;
}

function extractGroupSize(html: string): Extracted | undefined {
  const sent = plainSentenceContaining(html, /groups? of\s+\d+/i);
  if (sent) {
    const m = sent.match(/groups? of\s+(\d+)/i) ?? sent.match(/eight groups of\s+(\d+)/i);
    if (m) return { value: parseInt(m[1]!, 10), excerpt: sent };
  }
  const cell = infoboxCell(html, /group/i);
  if (cell) {
    const m = cell.match(/(\d+)/);
    if (m) return { value: parseInt(m[1]!, 10), excerpt: cell };
  }
  return undefined;
}

function extractPointsWin(html: string): Extracted | undefined {
  const sent =
    plainSentenceContaining(html, /three points? for a win/i) ??
    plainSentenceContaining(html, /awarded three points?/i) ??
    plainSentenceContaining(html, /receive three points? for a win/i) ??
    plainSentenceContaining(html, /for each win, teams were awarded three points/i);
  if (sent) return { value: 3, excerpt: sent };
  return undefined;
}

function extractPointsDraw(html: string): Extracted | undefined {
  const sent =
    plainSentenceContaining(html, /one point for a draw/i) ??
    plainSentenceContaining(html, /one point awarded for a draw/i);
  if (sent) return { value: 1, excerpt: sent };
  const winSent = extractPointsWin(html);
  if (winSent?.excerpt.toLowerCase().includes("one point")) {
    return { value: 1, excerpt: winSent.excerpt };
  }
  return undefined;
}

function extractPointsLoss(html: string): Extracted | undefined {
  const sent = plainSentenceContaining(html, /no points for a loss/i);
  if (sent) return { value: 0, excerpt: sent };
  const winBlock = extractPointsWin(html);
  if (winBlock?.excerpt.toLowerCase().includes("no points for a loss")) {
    return { value: 0, excerpt: winBlock.excerpt };
  }
  return undefined;
}

function extractSubstitutions(html: string): Extracted | undefined {
  const sent = plainSentenceContaining(html, /\d+\s+substitut/i);
  if (sent) {
    const m = sent.match(/(\d+)\s+substitut/i);
    if (m) return { value: parseInt(m[1]!, 10), excerpt: sent };
  }
  return undefined;
}

function extractAwayGoals(html: string): Extracted | undefined {
  const sent = plainSentenceContaining(html, /away goals? rule/i);
  if (sent) return { value: true, excerpt: sent };
  const off = plainSentenceContaining(html, /away goals? rule (?:was )?abolish/i);
  if (off) return { value: false, excerpt: off };
  return undefined;
}

function extractGoldenGoal(html: string): Extracted | undefined {
  const sent = plainSentenceContaining(html, /golden goals?/i);
  if (!sent) return undefined;
  const off = /abolish|last.*tournament|no longer/i.test(sent);
  return { value: !off && /introduction of golden goal|golden goal/i.test(sent), excerpt: sent };
}

function extractBestThird(html: string): Extracted | undefined {
  const sent =
    plainSentenceContaining(html, /best four third[- ]placed/i) ??
    plainSentenceContaining(html, /four best third[- ]placed/i);
  if (!sent) return undefined;
  const m =
    sent.match(/four best third/i) ??
    sent.match(/best four third/i) ??
    sent.match(/(\d) best third/i);
  if (m) {
    if (/four/i.test(m[0])) return { value: 4, excerpt: sent };
    const d = m[1] ? parseInt(m[1], 10) : undefined;
    if (d !== undefined) return { value: d, excerpt: sent };
  }
  return undefined;
}

function extractVar(html: string): Extracted | undefined {
  const sent = plainSentenceContaining(html, /video assistant referee/i);
  if (sent && !/contents \d/i.test(sent)) return { value: true, excerpt: sent };
  const off = plainSentenceContaining(html, /(?:without|no) (?:the )?VAR/i);
  if (off) return { value: false, excerpt: off };
  return undefined;
}

export function extractCitedCompetitionRulesFromWikipedia(
  html: string,
  meta: PinMeta,
  opts: {
    competitionKey: string;
    editionId: string;
    editionLabel: string;
    kind: "league" | "ucl" | "uel" | "intl";
  },
): { id: string; edition: string; citedFields: Record<string, CitedValue<unknown> | Record<string, CitedValue<unknown>>> } {
  const citedFields: Record<string, CitedValue<unknown> | Record<string, CitedValue<unknown>>> = {};
  const teams = pickField(opts.editionId, "teams", html, meta, (h) => extractTeams(h, opts.kind));
  if (teams) citedFields.teams = teams;

  const groupSize = pickField(opts.editionId, "groupSize", html, meta, extractGroupSize);
  if (groupSize) citedFields.groupSize = groupSize;

  const win =
    opts.kind === "league" || opts.kind === "ucl" || opts.kind === "uel"
      ? pickField(opts.editionId, "points.win", html, meta, extractPointsWin)
      : undefined;
  const draw =
    opts.kind === "league" || opts.kind === "ucl" || opts.kind === "uel"
      ? pickField(opts.editionId, "points.draw", html, meta, extractPointsDraw)
      : undefined;
  const loss =
    opts.kind === "league"
      ? pickField(opts.editionId, "points.loss", html, meta, extractPointsLoss)
      : undefined;
  if (win || draw || loss) {
    citedFields.points = {};
    if (win) (citedFields.points as Record<string, CitedValue<unknown>>).win = win;
    if (draw) (citedFields.points as Record<string, CitedValue<unknown>>).draw = draw;
    if (loss) (citedFields.points as Record<string, CitedValue<unknown>>).loss = loss;
  }

  const subs = pickField(opts.editionId, "substitutions", html, meta, extractSubstitutions);
  if (subs) citedFields.substitutions = subs;

  const away = pickField(opts.editionId, "awayGoalsRule", html, meta, extractAwayGoals);
  if (away) citedFields.awayGoalsRule = away;

  const golden = pickField(opts.editionId, "goldenGoal", html, meta, extractGoldenGoal);
  if (golden) citedFields.goldenGoal = golden;

  const bestThird = pickField(opts.editionId, "bestThirdPlacedQualifiers", html, meta, extractBestThird);
  if (bestThird) citedFields.bestThirdPlacedQualifiers = bestThird;

  const varField = pickField(opts.editionId, "var", html, meta, extractVar);
  if (varField) citedFields.var = varField;

  const extraTimeSent = plainSentenceContaining(html, /extra time/i);
  if (extraTimeSent && opts.kind !== "league") {
    citedFields.extraTimeInKnockout = cited(true, meta, extraTimeSent);
  }
  const penSent =
    plainSentenceContaining(html, /penalty shoot-out/i) ??
    plainSentenceContaining(html, /penalty shootout/i);
  if (penSent && opts.kind !== "league") {
    citedFields.penalties = cited(true, meta, penSent);
  }

  if (opts.kind === "league") {
    const formatSent = plainSentenceContaining(html, /(?:each club|teams) (?:play|plays) (?:each other )?twice/i);
    if (formatSent) citedFields.format = cited("double_round_robin", meta, formatSent);
    if (typeof teams?.value === "number" && formatSent) {
      const md = (teams.value as number - 1) * 2;
      citedFields.matchdays = cited(md, meta, formatSent);
    }
  } else {
    const formatSent = plainSentenceContaining(html, /group stage/i);
    if (formatSent && !/contents \d|^format \d/i.test(formatSent.toLowerCase())) {
      citedFields.format = cited("group_stage_plus_knockout", meta, formatSent);
    }
  }

  return { id: opts.competitionKey, edition: opts.editionLabel, citedFields };
}