import type { CitedValue } from "./cited-rules.js";
import { booleanValueMatchesExcerpt } from "./rules-boolean-citation.js";

export function normalizeRulesPlainText(htmlOrText: string): string {
  return htmlOrText
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function excerptAppearsInHtml(html: string, excerpt: string): boolean {
  if (!excerpt || excerpt.length < 2) return false;
  const hay = normalizeRulesPlainText(html).toLowerCase();
  const needle = normalizeRulesPlainText(excerpt).toLowerCase();
  if (hay.includes(needle)) return true;
  if (needle.length >= 8) {
    const compactHay = hay.replace(/\s+/g, "");
    const compactNeedle = needle.replace(/\s+/g, "");
    if (compactHay.includes(compactNeedle)) return true;
  }
  if (/^\d{1,3}$/.test(needle.trim()) && new RegExp(`\\b${needle.trim()}\\b`).test(hay)) {
    return true;
  }
  return false;
}

function rulesFieldLeaf(fieldPath: string): string {
  const parts = fieldPath.split(".");
  if (parts.length >= 2 && parts[parts.length - 2] === "points") {
    return `points.${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1] ?? fieldPath;
}

export function valueMatchesExcerpt(
  fieldPath: string,
  value: unknown,
  excerpt: string,
): boolean {
  const e = normalizeRulesPlainText(excerpt).toLowerCase();
  const leaf = rulesFieldLeaf(fieldPath);

  if (leaf === "goldenGoal") {
    if (value === true) return /golden goal/.test(e);
    if (value === false) return !/introduction of golden goal|golden goal rule|golden goals/.test(e);
  }

  if (leaf === "awayGoalsRule") {
    if (value === true) return /away goals? rule/.test(e);
    if (value === false) return /no away goals? rule|abolish|removed/.test(e) || !/away goals? rule/.test(e);
  }

  if (leaf === "bestThirdPlacedQualifiers" && typeof value === "number") {
    if (value === 0)
      return (
        (/\bno\b.*third/.test(e) || /third[- ]placed.*\bzero\b/.test(e)) &&
        !/four best third|best four third/.test(e)
      );
    const words = ["zero", "one", "two", "three", "four", "five", "six"];
    const w = words[value] ?? "";
    return (
      new RegExp(`\\b${value}\\b`).test(e) ||
      (w.length > 0 && e.includes(`${w} best third`)) ||
      e.includes(`best ${value} third`) ||
      e.includes(`best four third`) ||
      e.includes(`four best third`)
    );
  }

  if (leaf === "teams" && typeof value === "number") {
    return new RegExp(`\\b${value}\\b`).test(e);
  }

  if (leaf === "points.win" && value === 3) {
    return (
      /three points? (were |are )?(awarded )?for (each )?a win/.test(e) ||
      /teams (are |were )?awarded three points? for a win/.test(e) ||
      /for each win, teams were awarded three points/.test(e) ||
      /three points? for a win/.test(e) ||
      /receive three points? for a win/.test(e) ||
      /awarded three points/.test(e)
    );
  }

  if (leaf === "points.draw" && value === 1) {
    return (
      /one point (for|awarded)/.test(e) ||
      /one point for a draw/.test(e) ||
      /one point awarded for a draw/.test(e)
    );
  }

  if (leaf === "format" && typeof value === "string") {
    if (value === "group_stage_plus_knockout") return /group stage/.test(e);
    if (value === "double_round_robin") return /twice|round[- ]robin|each club plays/.test(e);
  }

  if (leaf === "points.loss" && value === 0) {
    return /no points for a loss/.test(e) || /zero points/.test(e);
  }

  if (leaf === "substitutions" && typeof value === "number") {
    return new RegExp(`\\b${value}\\b`).test(e) && /substitut/.test(e);
  }

  if (typeof value === "boolean") {
    return booleanValueMatchesExcerpt(fieldPath, value, excerpt);
  }

  if (typeof value === "number") {
    return new RegExp(`\\b${value}\\b`).test(e);
  }

  if (typeof value === "string") {
    return e.includes(value.toLowerCase().replace(/_/g, " "));
  }

  return false;
}

export function walkCitedFields(
  citedFields: Record<string, CitedValue<unknown> | Record<string, CitedValue<unknown>>>,
  prefix: string,
  fn: (path: string, cv: CitedValue<unknown>) => void,
): void {
  for (const [k, v] of Object.entries(citedFields)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && "value" in v && "citation" in v) {
      fn(path, v as CitedValue<unknown>);
    } else if (v && typeof v === "object") {
      walkCitedFields(v as Record<string, CitedValue<unknown>>, path, fn);
    }
  }
}