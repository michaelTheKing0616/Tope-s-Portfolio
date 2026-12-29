#!/usr/bin/env node
/**
 * Independent golden builder — does NOT import pipeline parsers.
 * See ../INDEPENDENT_GOLDEN.md
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const wikiRoot = path.join(root, "tests/fixtures/wikipedia");

const SQUAD_SECTION_HEADING =
  /^(first[- ]team squad|squad statistics|squad stats|squad information|squad|players|senior squad|team squad)\s*$/i;

function squadSectionSlices(html) {
  if (/class="redirectMsg"/i.test(html)) return [];
  const $ = cheerio.load(html);
  const slices = [];
  $(".mw-parser-output")
    .find("div.mw-heading, h2, h3")
    .each((_, el) => {
      const headline = $(el).find(".mw-headline, h2, h3").first().text() || $(el).text();
      const text = headline.replace(/\s*\[edit\]\s*$/i, "").trim();
      if (!SQUAD_SECTION_HEADING.test(text)) return;
      const idx = html.indexOf($.html(el));
      if (idx >= 0) slices.push(html.slice(idx, idx + 150_000));
    });
  return slices.length ? slices : [html];
}

function parseApps(raw) {
  if (!raw?.trim()) return { appearances: null, substituteAppearances: null };
  const t = raw.trim().replace(/\[[\d]+\]/g, "");
  const plus = t.match(/^(\d+)\s*\+\s*(\d+)/);
  if (plus) {
    const a = parseInt(plus[1], 10);
    const s = parseInt(plus[2], 10);
    return { appearances: a + s, substituteAppearances: s };
  }
  const paren = t.match(/^(\d+)\s*\((\d+)\)/);
  if (paren) {
    return {
      appearances: parseInt(paren[1], 10),
      substituteAppearances: parseInt(paren[2], 10),
    };
  }
  const m = t.match(/^(\d+)/);
  return { appearances: m ? parseInt(m[1], 10) : null, substituteAppearances: null };
}

function parseGoals(raw) {
  if (!raw?.trim()) return null;
  const m = raw.trim().replace(/\[[\d]+\]/g, "").match(/^(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

function decodeHref(href) {
  const part = href?.split("/wiki/")[1]?.split("#")[0];
  if (!part) return undefined;
  try {
    return decodeURIComponent(part.replace(/_/g, " "));
  } catch {
    return part.replace(/_/g, " ");
  }
}

function headerTexts($, row) {
  return row
    .find("th,td")
    .map((__, el) => $(el).text().replace(/\[[\d]+\]/g, "").trim().toLowerCase())
    .get();
}

function headerIndex(headers, ...needles) {
  for (const needle of needles) {
    const idx = headers.findIndex((h) => h.includes(needle));
    if (idx >= 0) return idx;
  }
  return -1;
}

function isFixtureTable(headers) {
  const h = headers.join(" ");
  return /\b(opponent|home|away|score|result|venue|attendance|referee)\b/.test(h);
}

function isTransfer(headers) {
  const h = headers.join(" ");
  const hasName = headers.some((x) => x.includes("player") || x.includes("name"));
  if (hasName && /\b(loan|loaned)\b/.test(h)) return true;
  if (hasName && /\bfee\b/.test(h) && /\b(signed from|transferred from|from club)\b/.test(h)) {
    return true;
  }
  if (/\b(transferred from|transferred to|from club|to club)\b/.test(h) && hasName) return true;
  if (hasName && headers.some((x) => x === "date") && /\b(signed from|transferred from)\b/.test(h)) {
    return true;
  }
  if (/\b(staff|manager|coach|assistant)\b/.test(h) && hasName) return true;
  return false;
}

function isSquadLike(headers) {
  if (isFixtureTable(headers) || isTransfer(headers)) return false;
  const j = headers.join(" ");
  return (j.includes("player") || j.includes("name")) && j.includes("pos");
}

function isSquadStatsCaption(caption) {
  return /\bsquad stat/i.test(caption);
}

function isClubOrgTitle(title) {
  if (!title) return false;
  if (/\bfootballer\b/i.test(title) || /\(born/i.test(title)) return false;
  return /(F\.C\.|FC|CF|SC|U\.D\.|A\.F\.C\.)/.test(title);
}

function shouldParseTable($, $table) {
  let sawSquad = false;
  let isXfer = false;
  $table.find("tr").each((__, tr) => {
    const h = headerTexts($, $(tr));
    if (isTransfer(h)) {
      isXfer = true;
      return false;
    }
    if (isSquadLike(h)) sawSquad = true;
  });
  if (isXfer) return false;
  if (sawSquad) return true;
  return isSquadStatsCaption($table.find("caption").text());
}

function playerFromCell($, cell) {
  const link = cell.find('a[href*="/wiki/"]').not(".flagicon a").first();
  const href = link.attr("href");
  const title = decodeHref(href);
  const displayName =
    link.attr("title")?.trim() ||
    link.text().replace(/\s+/g, " ").trim() ||
    cell.text().replace(/\[[\d]+\]/g, "").trim();
  return { displayName, wikipediaPlayerTitle: title ?? null };
}

function findTotalCols($, table) {
  const row1 = table.find("tr").first();
  let identity = 0;
  let comp = 0;
  let totalIdx = -1;
  row1.find("th").each((__, th) => {
    const colspan = parseInt($(th).attr("colspan") ?? "1", 10) || 1;
    const label = $(th).text().trim().toLowerCase();
    if (colspan === 1 && /^(no\.|no|pos\.|pos|name|nat\.|nat|player)/.test(label)) {
      identity++;
      return;
    }
    if (label.includes("total")) totalIdx = comp;
    if (colspan >= 2) comp++;
  });
  if (totalIdx < 0) return null;
  return { appsIdx: identity + totalIdx * 2, goalsIdx: identity + totalIdx * 2 + 1 };
}

function extractClubRows(html) {
  const searchHtml = squadSectionSlices(html).join("\n");
  const $ = cheerio.load(searchHtml);
  const rows = [];
  $("table.wikitable, table.sortable").each((_, table) => {
    const $t = $(table);
    if (!shouldParseTable($, $t)) return;
    const caption = $t.find("caption").text().toLowerCase();
    let headers = null;
    let isMulti =
      caption.includes("squad statistics") || caption.includes("squad stats");
    $t.find("tr").each((__, tr) => {
      const h = headerTexts($, $(tr));
      if (h.filter((x) => x.includes("app")).length >= 3) isMulti = true;
      if (!headers && (isSquadLike(h) || isMulti) && !isTransfer(h)) headers = h;
    });
    if (!headers && !isMulti) return;
    const totalCols = isMulti ? findTotalCols($, $t) : null;
    let idx = null;
    $t.find("tr").each((__, tr) => {
      const h = headerTexts($, $(tr));
      if (!idx && isSquadLike(h)) {
        idx = {
          name: headerIndex(h, "player", "name"),
          pos: headerIndex(h, "pos"),
          nat: headerIndex(h, "nat"),
          apps: headerIndex(h, "app"),
          goals: headerIndex(h, "goal", "gls"),
          starts: headerIndex(h, "start", "sts"),
          no: headerIndex(h, "no."),
        };
        return;
      }
      if (!idx) return;
      const cells = $(tr).find("td, th[scope='row']");
      if (!cells.filter("td").length) return;
      let nameCell = idx.name >= 0 ? $(cells[idx.name]) : $(cells[0]);
      if (isMulti) {
        const rowTh = $(tr).find('th[scope="row"]').first();
        if (rowTh.length) nameCell = rowTh;
      }
      const { displayName, wikipediaPlayerTitle } = playerFromCell($, nameCell);
      if (!displayName || displayName.length < 2) return;
      if (isClubOrgTitle(displayName) || isClubOrgTitle(wikipediaPlayerTitle ?? "")) return;
      let appearances = null;
      let goals = null;
      if (isMulti && totalCols) {
        const texts = [];
        cells.each((__, c) => texts.push($(c).text().trim()));
        const apps = parseApps(texts[totalCols.appsIdx]);
        appearances = apps.appearances;
        goals = parseGoals(texts[totalCols.goalsIdx]);
      } else {
        if (idx.apps >= 0) appearances = parseApps($(cells[idx.apps]).text()).appearances;
        if (idx.goals >= 0) goals = parseGoals($(cells[idx.goals]).text());
      }
      rows.push({
        displayName,
        wikipediaPlayerTitle,
        positions: [$(cells[idx.pos]).text().trim() || "unknown"],
        nationality: idx.nat >= 0 ? $(cells[idx.nat]).text().replace(/\[[\d]+\]/g, "").trim() || null : null,
        shirtNumber: idx.no >= 0 ? parseInt($(cells[idx.no]).text(), 10) || null : null,
        appearances,
        goals,
        starts: idx.starts >= 0 ? parseInt($(cells[idx.starts]).text(), 10) || null : null,
        statsIncomplete: appearances === null && goals === null,
      });
    });
  });
  const byKey = new Map();
  for (const r of rows) {
    const key = (r.wikipediaPlayerTitle ?? r.displayName).toLowerCase();
    const prev = byKey.get(key);
    if (!prev || (r.appearances ?? 0) > (prev.appearances ?? 0)) byKey.set(key, r);
  }
  return [...byKey.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

const SKIP_INTL =
  /^(contents|references|external links|see also|navigation|squads|player representation|coaches|team officials|legend)$/i;

function extractIntl(html) {
  const $ = cheerio.load(html);
  const sections = [];
  let currentHeading = "";

  const visit = (el) => {
    const tag = el.tagName?.toLowerCase();
    if (!tag) return;
    const $el = $(el);
    if (tag === "h2" || tag === "h3" || tag === "h4" || tag === "div") {
      const headline = $el.find(".mw-headline").first().text().trim() || $el.text().trim();
      const cleaned = headline.replace(/\s*\[edit[^\]]*\](\s*\[edit[^\]]*\])?\s*$/i, "").trim();
      if (
        cleaned &&
        !SKIP_INTL.test(cleaned) &&
        (tag !== "div" || $el.hasClass("mw-heading"))
      ) {
        if (tag !== "div" || cleaned.length < 80) currentHeading = cleaned;
      }
    }
    if (tag === "table" && $el.hasClass("wikitable") && currentHeading) {
      const rows = [];
      let idx = null;
      $el.find("tr").each((__, tr) => {
        const h = headerTexts($, $(tr));
        if (!idx && h.join(" ").includes("player") && h.join(" ").includes("pos")) {
          idx = {
            name: headerIndex(h, "player", "name"),
            pos: headerIndex(h, "pos"),
            caps: headerIndex(h, "cap"),
            goals: headerIndex(h, "goal"),
            no: headerIndex(h, "no."),
          };
          return;
        }
        if (!idx) return;
        const cells = $(tr).find("td, th[scope='row']");
        if (!cells.filter("td").length) return;
        const rowTh = $(tr).find('th[scope="row"]').first();
        const nameCell = rowTh.length ? rowTh : $(cells[idx.name]);
        const { displayName, wikipediaPlayerTitle } = playerFromCell($, nameCell);
        if (!displayName) return;
        rows.push({
          displayName,
          wikipediaPlayerTitle,
          positions: [$(cells[idx.pos]).text().trim() || "unknown"],
          shirtNumber: idx.no >= 0 ? parseInt($(cells[idx.no]).text(), 10) || null : null,
          appearances: idx.caps >= 0 ? parseInt($(cells[idx.caps]).text(), 10) || null : null,
          goals: idx.goals >= 0 ? parseInt($(cells[idx.goals]).text(), 10) || null : null,
          starts: null,
          statsIncomplete: false,
        });
      });
      if (rows.length >= 11 && !SKIP_INTL.test(currentHeading)) {
        sections.push({ nationHeading: currentHeading, rows });
      }
    }
    $el.children().each((__, child) => visit(child));
  };

  $(".mw-parser-output").children().each((_, el) => visit(el));
  return sections;
}

const bases = process.argv.includes("--all")
  ? [
      "golden/club-seasons",
      "held-out/club-seasons",
      "golden/tournaments",
      "held-out/tournaments",
    ]
  : [
      "golden/club-seasons",
      "golden/tournaments",
    ];

for (const base of bases) {
  const full = path.join(wikiRoot, base);
  for (const id of fs.readdirSync(full)) {
    const dir = path.join(full, id);
    if (!fs.statSync(dir).isDirectory()) continue;
    const html = fs.readFileSync(path.join(dir, "page.html"), "utf8");
    const out = path.join(dir, "squad.expected.json");
    if (base.includes("tournaments")) {
      const sections = extractIntl(html);
      fs.writeFileSync(out, `${JSON.stringify({ sections }, null, 2)}\n`);
      console.log("intl", id, sections.length);
    } else {
      const rows = extractClubRows(html);
      fs.writeFileSync(out, `${JSON.stringify({ rows }, null, 2)}\n`);
      console.log("club", id, rows.length);
    }
  }
}