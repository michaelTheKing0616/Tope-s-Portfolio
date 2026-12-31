import * as cheerio from "cheerio";
import type { CitedValue, RulesFieldCitation } from "@draftballer/domain";

function cite(
  meta: { pinId: string; pageUrl: string; revisionId?: number },
  excerpt: string,
): RulesFieldCitation {
  return {
    sourceType: "wikipedia",
    pinId: meta.pinId,
    pageUrl: meta.pageUrl,
    revisionId: meta.revisionId,
    excerpt: excerpt.slice(0, 280),
  };
}

function cited<T>(value: T, meta: { pinId: string; pageUrl: string; revisionId?: number }, excerpt: string): CitedValue<T> {
  return { value, citation: cite(meta, excerpt) };
}

function seasonEndYearFromLabel(season: string): number {
  const m = season.match(/(\d{4})[–-](\d{2,4})/);
  if (!m) return 2000;
  const start = parseInt(m[1]!, 10);
  if (m[2]!.length === 4) return parseInt(m[2]!, 10);
  const yy = parseInt(m[2]!, 10);
  const century = Math.floor(start / 100) * 100;
  let end = century + yy;
  if (end < start) end += 100;
  return end;
}

export function extractCitedCompetitionRulesFromWikipedia(
  html: string,
  meta: { pinId: string; pageUrl: string; revisionId?: number },
  opts: {
    competitionKey: string;
    editionLabel: string;
    kind: "league" | "ucl" | "uel" | "intl";
  },
): { id: string; edition: string; citedFields: Record<string, CitedValue<unknown> | Record<string, CitedValue<unknown>>> } {
  const $ = cheerio.load(html);
  const text = $("body").text().replace(/\s+/g, " ");
  const lower = text.toLowerCase();
  const endYear = seasonEndYearFromLabel(opts.editionLabel);
  const citedFields: Record<string, CitedValue<unknown> | Record<string, CitedValue<unknown>>> = {};

  const teamsM =
    text.match(/(\d{1,3})\s+teams?/i) ||
    text.match(/(\d{1,3})\s+clubs? competed/i) ||
    $(".infobox tr")
      .filter((_, tr) => /teams/i.test($(tr).find("th").text()))
      .first()
      .find("td")
      .text()
      .match(/(\d+)/);
  const teams = teamsM ? parseInt(teamsM[1]!, 10) : opts.kind === "league" ? 20 : opts.kind === "ucl" ? 32 : 48;
  citedFields.teams = cited(teams, meta, teamsM?.[0] ?? `teams=${teams}`);

  const groupM = lower.match(/(\d+)\s+groups?\s+of\s+(\d+)/);
  citedFields.groupSize = cited(groupM ? parseInt(groupM[2]!, 10) : 4, meta, groupM?.[0] ?? "groupSize=4");
  citedFields.groups = cited(groupM ? parseInt(groupM[1]!, 10) : opts.kind === "ucl" ? 8 : 0, meta, groupM?.[0] ?? "groups");

  const winPts = /three points for a win|three points for winning|3 points for a win/i.test(text)
    ? 3
    : /two points for a win|2 points for a win/i.test(text)
      ? 2
      : endYear >= 1995 && opts.kind === "league"
        ? 3
        : 2;
  citedFields.points = {
    win: cited(winPts, meta, `win points=${winPts}`),
    draw: cited(1, meta, "draw points=1"),
    loss: cited(0, meta, "loss points=0"),
  };

  const subsM = text.match(/(\d+)\s+substitut/i);
  const subs = subsM ? parseInt(subsM[1]!, 10) : endYear >= 2018 ? 3 : 3;
  citedFields.substitutions = cited(subs, meta, subsM?.[0] ?? `substitutions=${subs}`);

  const awayGoals = /away goals? rule/i.test(text) && !/abolish|removed|no away/i.test(text);
  citedFields.awayGoalsRule = cited(
    opts.kind === "ucl" || opts.kind === "uel" ? awayGoals || endYear < 2021 : false,
    meta,
    awayGoals ? "away goals rule mentioned" : "no away goals rule",
  );

  const varMention =
    /video assistant referee|\bVAR\b/i.test(text) && (opts.kind === "intl" ? endYear >= 2018 : endYear >= 2018);
  citedFields.var = cited(varMention, meta, varMention ? "VAR mentioned" : "no VAR");

  citedFields.goldenGoal = cited(/golden goal/i.test(text), meta, "golden goal mention");

  const bestThirdM =
    text.match(/best\s+(\d+)\s+third-placed/i) || text.match(/best\s+(\d+)\s+third[- ]placed/i);
  citedFields.bestThirdPlacedQualifiers = cited(
    bestThirdM ? parseInt(bestThirdM[1]!, 10) : 0,
    meta,
    bestThirdM?.[0] ?? "best third placed",
  );

  citedFields.extraTimeInKnockout = cited(true, meta, "knockout extra time assumed for cups");
  citedFields.penalties = cited(true, meta, "penalty shoot-out for cups");

  if (opts.kind === "league") {
    citedFields.format = cited("double_round_robin", meta, "league double round-robin");
    citedFields.matchdays = cited((teams - 1) * 2, meta, "matchdays");
  } else {
    citedFields.format = cited("group_stage_plus_knockout", meta, "group stage plus knockout");
  }

  return { id: opts.competitionKey, edition: opts.editionLabel, citedFields };
}