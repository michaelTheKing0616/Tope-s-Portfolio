import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import {
  buildColumnDescriptors,
  identityColumnCountFromTable,
} from "./wikitable-grid.js";
import { headerTexts, isSquadLikeTable } from "./wikipedia-table-utils.js";

export type SquadStatsLayoutId =
  | "roster-only"
  | "simple-apps-goals"
  | "legacy-apps-starts-sub"
  | "multi-comp-apps-goals"
  | "multi-comp-apps-sub-goals"
  | "multi-comp-p-g"
  | "nationality-aggregate"
  | "no-squad-table";

const SQUAD_TABLE_SELECTOR = "table.wikitable";

function tableLooksMultiComp($: cheerio.CheerioAPI, table: cheerio.Cheerio<Element>): boolean {
  let appsHeaderCount = 0;
  let sawAppsSubGoals = false;
  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    if (
      headers.some((h) => /^starts?$/.test(h)) &&
      headers.some((h) => /^sub$/.test(h)) &&
      headers.some((h) => h.includes("goal"))
    ) {
      sawAppsSubGoals = true;
    }
    const appsInRow = headers.filter(
      (h) => /^apps?\.?$/.test(h) || h.includes("app") || /^p\.?$/.test(h) || h === "pld",
    ).length;
    appsHeaderCount = Math.max(appsHeaderCount, appsInRow);
    const joined = headers.join(" ");
    if (/fa premier|la liga|serie a|bundesliga|champions|uefa|cup|total|league/.test(joined) && appsInRow >= 1) {
      return false;
    }
  });
  return appsHeaderCount >= 3 || sawAppsSubGoals;
}

export function isNationalityAggregateTable(
  $: cheerio.CheerioAPI,
  table: cheerio.Cheerio<Element>,
): boolean {
  let headerLine = "";
  table.find("tr").each((__, tr) => {
    const headers = headerTexts($, $(tr));
    if (headers.length >= 2 && $(tr).find("td").length === 0) {
      headerLine = headers.join(" ");
    }
    if (headerLine) return false;
  });
  if (/\bnation\b|\bnationality\b|\bnat\b/.test(headerLine) && !/\bplayer\b|\bname\b/.test(headerLine)) {
    return true;
  }
  let playerLinks = 0;
  let dataRows = 0;
  table.find("tr").each((__, tr) => {
    if (!$(tr).find("td").length) return;
    dataRows++;
    if ($(tr).find('a[href*="/wiki/"]').length && !$(tr).find('a[href*="national"]').length) {
      playerLinks++;
    }
  });
  return dataRows >= 3 && playerLinks === 0 && /\bnation\b|\bnationality\b/.test(headerLine);
}

export function fingerprintSquadStatsLayoutFromHtml(html: string): {
  layoutId: SquadStatsLayoutId;
  detail?: string;
} {
  const $ = cheerio.load(html);
  let best: { layoutId: SquadStatsLayoutId; score: number; detail?: string } = {
    layoutId: "no-squad-table",
    score: 0,
  };

  $(SQUAD_TABLE_SELECTOR).each((_, el) => {
    const table = $(el);
    if (isNationalityAggregateTable($, table)) {
      const score = 5;
      if (score > best.score) best = { layoutId: "nationality-aggregate", score };
      return;
    }
    let sawSquadHeader = false;
    let legacyStartsSub = false;
    let simpleApps = false;
    table.find("tr").each((__, tr) => {
      const headers = headerTexts($, $(tr));
      if (isSquadLikeTable(headers)) {
        sawSquadHeader = true;
        const hasStarts = headers.some((h) => /^starts?$/.test(h));
        const hasSub = headers.some((h) => /^sub$/.test(h));
        const hasApps = headers.some((h) => /app|appear|^p\.?$|pld/.test(h));
        if (hasStarts && hasSub) legacyStartsSub = true;
        if (hasApps && headers.some((h) => h.includes("goal"))) simpleApps = true;
      }
    });
  if (!sawSquadHeader && table.find('a[href*="/wiki/"]').length < 5) return;

    const multi = tableLooksMultiComp($, table);
    if (multi) {
      const desc = buildColumnDescriptors($, table) ?? [];
      const comps = [...new Set(desc.map((d) => d.competition))];
      const detail = comps.slice(0, 6).join("|");
      if (
        desc.some((d) => d.competition === "app" && d.metric === "apps") &&
        !desc.some((d) => /player|premier|serie|liga|cup|total/i.test(d.competition))
      ) {
        const score = 6;
        if (score > best.score) best = { layoutId: "nationality-aggregate", score, detail };
        return;
      }
      const hasPg = desc.some((d) => d.metric === "apps" && /^p$/.test(d.competition));
      const appsSubGoals = desc.filter((d) => d.metric === "subs" || d.metric === "starts").length >= 2;
      const layoutId: SquadStatsLayoutId = hasPg
        ? "multi-comp-p-g"
        : appsSubGoals
          ? "multi-comp-apps-sub-goals"
          : "multi-comp-apps-goals";
      const score = 10 + desc.length;
      if (score > best.score) best = { layoutId, score, detail };
      return;
    }
    if (legacyStartsSub) {
      const score = 8;
      if (score > best.score) best = { layoutId: "legacy-apps-starts-sub", score };
      return;
    }
    if (simpleApps) {
      const score = 7;
      if (score > best.score) best = { layoutId: "simple-apps-goals", score };
      return;
    }
    const idCols = identityColumnCountFromTable($, table);
    if (idCols >= 2) {
      const score = 3;
      if (score > best.score) best = { layoutId: "roster-only", score, detail: `idCols=${idCols}` };
    }
  });

  return { layoutId: best.layoutId, detail: best.detail };
}