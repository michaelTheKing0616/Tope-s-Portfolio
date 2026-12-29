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

const SQUAD_SECTION_ANCHOR =
  /id="(First[-_]team_squad|Squad_statistics|Squad_stats|Squad_information|First_team_squad|Squad|Players)"/gi;
const SQUAD_SECTION_HEADING =
  /^(first[- ]team squad|squad statistics|squad stats|squad information|squad|players( used)?|players? statistics|senior squad|team squad)\s*$/i;

function squadSectionSlices(html) {
  if (/class="redirectMsg"/i.test(html)) return [];
  const $ = cheerio.load(html);
  const slices = [];
  const majorSections = [];
  $(".mw-parser-output")
    .find("div.mw-heading2, h2")
    .each((_, el) => {
      const idx = html.indexOf($.html(el));
      if (idx >= 0) majorSections.push(idx);
    });
  majorSections.sort((a, b) => a - b);
  const nextMajorAfter = (start) => {
    for (const idx of majorSections) {
      if (idx > start) return idx;
    }
    return html.length;
  };
  $(".mw-parser-output")
    .find("div.mw-heading, h2, h3")
    .each((_, el) => {
      const headline = $(el).find(".mw-headline, h2, h3").first().text() || $(el).text();
      const text = headline.replace(/\s*\[edit\]\s*$/i, "").trim();
      if (!SQUAD_SECTION_HEADING.test(text)) return;
      const idx = html.indexOf($.html(el));
      if (idx < 0) return;
      slices.push(html.slice(idx, nextMajorAfter(idx)));
    });
  if (!slices.length) {
    for (const m of html.matchAll(SQUAD_SECTION_ANCHOR)) {
      const start = m.index ?? 0;
      slices.push(html.slice(start, nextMajorAfter(start)));
    }
  }
  return slices;
}

function parseApps(raw) {
  if (!raw?.trim()) return { appearances: null, substituteAppearances: null };
  const t = raw.trim().replace(/\[[\d]+\]/g, "");
  const plus = t.match(/^(\d+)\s*\+\s*(\d+)/);
  if (plus) {
    return {
      appearances: parseInt(plus[1], 10) + parseInt(plus[2], 10),
      substituteAppearances: parseInt(plus[2], 10),
    };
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

function parseIntCell(raw) {
  if (!raw?.trim() || raw.trim() === "—" || raw.trim() === "–") return null;
  const n = parseInt(raw.replace(/[^0-9-]/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

function accentFold(value) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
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

function shirtNumberColumnIndex(headers) {
  const exact = headers.findIndex((h) => /^(no\.?|n)$/.test(h));
  if (exact >= 0) return exact;
  return headerIndex(headers, "shirt", "number");
}

function isFixtureTable(headers) {
  const h = headers.join(" ");
  return /\b(opponent|home|away|score|result|venue|attendance|referee)\b/.test(h);
}

function isTransfer(headers) {
  if (headers.length === 0) return false;
  const h = headers.join(" ");
  if (headers.length === 1 && /\b(players sold|loaned out|departures)\b/i.test(h)) return true;
  if (headers.length < 2 && !/\b(players sold|loaned out)\b/i.test(h)) return false;
  const hasName = headers.some((x) => x.includes("player") || x === "name" || x.includes("name"));
  if (
    hasName &&
    /\b(loan|loaned)\b/.test(h) &&
    (/\bfee\b/.test(h) || /\bmoving\b/.test(h) || headers.some((x) => x === "from" || x === "to"))
  ) {
    return true;
  }
  if (hasName && /\bfee\b/.test(h) && /\b(signed from|transferred from|from club)\b/.test(h)) return true;
  if (/\b(transferred from|transferred to|from club|to club)\b/.test(h) && hasName) return true;
  if (
    hasName &&
    (headers.some((x) => x === "from" || x.includes("moving to") || x.includes("moving from")) ||
      /\bmoving to\b/.test(h))
  ) {
    return true;
  }
  if (hasName && (/\btransfer fee\b/.test(h) || headers.some((x) => x.includes("transfer fee")))) {
    return true;
  }
  if (hasName && (/\bloaned to\b/.test(h) || headers.some((x) => x.includes("loaned to")))) {
    return true;
  }
  if (hasName && /\bfee\b/.test(h) && /\bfrom\b/.test(h)) return true;
  if (
    hasName &&
    headers.some((x) => x === "date" || /^date$/.test(x)) &&
    /\b(signed from|transferred from|from club)\b/.test(h)
  ) {
    return true;
  }
  if (/\b(staff|manager|coach|assistant)\b/.test(h) && headers.some((x) => x.includes("name"))) {
    return true;
  }
  return false;
}

function isSquadLike(headers) {
  if (isFixtureTable(headers) || isTransfer(headers)) return false;
  const j = headers.join(" ");
  if (
    /\b(moving to|transfer fee|transfer window)\b/.test(j) &&
    headers.some((x) => x.includes("name") || x.includes("player"))
  ) {
    return false;
  }
  const hasName = headers.some((h) => h.includes("player") || h.includes("name"));
  const hasPos = headers.some((h) => h.includes("pos") || h === "p");
  const hasApps = headers.some(
    (h) => h.includes("app") || h.includes("appear") || h.includes("goal") || h.includes("gls"),
  );
  return hasName && (hasPos || hasApps);
}

function isSubsectionEnd(headers) {
  if (headers.length === 0) return false;
  const h = headers.join(" ");
  if (
    headers.length === 1 &&
    /\b(players sold|players loaned|loaned out|departures|left the club|transferred out)\b/i.test(h)
  ) {
    return true;
  }
  return isTransfer(headers) && headers.length >= 3;
}

function isSquadStatsCaption(caption) {
  return /\bsquad stat/i.test(caption);
}

function isClubOrgTitle(title) {
  if (!title) return false;
  if (/\bfootballer\b/i.test(title) || /\(born/i.test(title)) return false;
  return /(F\.C\.|FC|CF|SC|U\.D\.|A\.F\.C\.|Football Club|Wanderers)/.test(title);
}

function isPlausiblePlayerName(name) {
  const t = name.trim();
  if (t.length < 2 || /^\d+$/.test(t)) return false;
  if (/^(released|own goal)$/i.test(t)) return false;
  return /\p{L}/u.test(t.normalize("NFC"));
}

function positionTextFromCell($, cell) {
  const abbrText = cell.find("a abbr").first().text().trim();
  const raw = abbrText || cell.text().trim();
  return raw.split("/")[0]?.trim() ?? "";
}

function normalizePosition(raw) {
  const t = raw.trim().replace(/^\d+/, "").trim();
  if (!t) return "unknown";
  const lower = t.toLowerCase();
  if (lower.includes("goalkeeper") || lower === "gk") return "GK";
  if (lower.includes("defender") || lower.includes("back") || lower === "df") return "DF";
  if (lower.includes("midfielder") || lower === "mf") return "MF";
  if (lower.includes("forward") || lower.includes("striker") || lower === "fw") return "FW";
  if (/^[a-z]{2,3}$/i.test(t)) return t.toUpperCase();
  return t.length <= 4 ? t.toUpperCase() : "unknown";
}

function shouldParseTable($, $table) {
  let sawSquad = false;
  let isXfer = false;
  $table.find("tr").each((__, tr) => {
    const h = headerTexts($, $(tr));
    if (isSquadLike(h) || tableIsMultiComp($, $table)) sawSquad = true;
    if (isTransfer(h)) {
      if (!sawSquad) {
        isXfer = true;
        return false;
      }
    }
  });
  if (isXfer) return false;
  if (sawSquad) return true;
  return isSquadStatsCaption($table.find("caption").text());
}

function playerFromCell($, cell) {
  const links = cell.find('a[href*="/wiki/"]').not(".flagicon a");
  let pick = links.first();
  links.each((__, el) => {
    const $el = $(el);
    const href = $el.attr("href");
    const title = href?.includes("/wiki/") ? decodeHref(href) : undefined;
    if ($el.parents(".flagicon").length) return;
    if (title && isClubOrgTitle(title)) return;
    if (/captain \(association football\)/i.test(title ?? "")) return;
    pick = $el;
    return false;
  });
  const href = pick.attr("href");
  const wikipediaPlayerTitle = href?.includes("/wiki/") ? decodeHref(href) : undefined;
  const displayName =
    pick.attr("title")?.trim() ||
    pick.text().replace(/\s+/g, " ").trim() ||
    cell.clone().children("small").remove().end().text().replace(/\[[\d]+\]/g, "").trim();
  return { displayName, wikipediaPlayerTitle: wikipediaPlayerTitle ?? null };
}

const FA_OR_CLUB_NAT_RE =
  /\b(football association|federation|f\.?\s*a\.?|fútbol|calcio|fußball|voetbal)\b/i;

function sanitizeNationality(raw) {
  if (!raw?.trim()) return null;
  const t = raw.replace(/\[[\d]+\]/g, "").trim();
  if (!t || /^flag of /i.test(t)) return null;
  if (FA_OR_CLUB_NAT_RE.test(t)) return null;
  if (isClubOrgTitle(t)) return null;
  return t;
}

function nationalityFromCell($, cell) {
  const flagTitle = cell.find(".flagicon a[title]").first().attr("title");
  const flagAlt = cell.find(".flagicon img[alt]").first().attr("alt");
  const linkTitle = cell.find('a[href*="/wiki/"]').not(".flagicon a").first().attr("title");
  const raw =
    (flagTitle && !/^flag of /i.test(flagTitle) ? flagTitle : undefined) ||
    flagAlt ||
    linkTitle?.trim() ||
    cell.text().replace(/\[[\d]+\]/g, "").trim();
  return sanitizeNationality(raw);
}

function identityColumnCount($, table) {
  const row1 = table.find("tr").first();
  let count = 0;
  row1.find("th").each((__, th) => {
    const colspan = parseInt($(th).attr("colspan") ?? "1", 10) || 1;
    const label = $(th).text().trim().toLowerCase();
    if (colspan === 1 && /^(no\.|no|pos\.|pos|name|nat\.|nat|player)/.test(label)) {
      count++;
    }
  });
  return count || 3;
}

function findTotalCols($, table) {
  const row1 = table.find("tr").first();
  let comp = 0;
  let totalIdx = -1;
  row1.find("th").each((__, th) => {
    const colspan = parseInt($(th).attr("colspan") ?? "1", 10) || 1;
    const label = $(th).text().trim().toLowerCase();
    if (label.includes("total")) totalIdx = comp;
    if (colspan >= 2) comp++;
  });
  if (totalIdx < 0) return null;
  const identity = identityColumnCount($, table);
  return { appsIdx: identity + totalIdx * 2, goalsIdx: identity + totalIdx * 2 + 1 };
}

function buildStatsMap(html) {
  const stats = new Map();
  const anchorIdx = html.search(/id="(Squad_stats|Squad_statistics)"/i);
  if (anchorIdx < 0) return stats;
  const slice = html.slice(anchorIdx, anchorIdx + 120_000);
  const tableOpen = slice.search(/<table[^>]*wikitable/i);
  if (tableOpen < 0) return stats;
  const tableHtml = slice.slice(tableOpen);
  const tableClose = tableHtml.search(/<\/table>/i);
  if (tableClose < 0) return stats;
  const $ = cheerio.load(`<div>${tableHtml.slice(0, tableClose + 8)}</div>`);
  const table = $("table").first();
  if (!table.length) return stats;
  let headerRowIdx = -1;
  let nameCol = 3;
  let startsCol = 4;
  let appsCol = 5;
  let goalsCol = 6;
  table.find("tr").each((i, tr) => {
    const headers = headerTexts($, $(tr));
    if (headers.join(" ").includes("name") && headers.join(" ").includes("app")) {
      headerRowIdx = i;
      nameCol = headerIndex(headers, "name");
      startsCol = headerIndex(headers, "sts", "start");
      appsCol = headerIndex(headers, "app");
      goalsCol = headerIndex(headers, "goal", "gls");
    }
  });
  if (headerRowIdx < 0) return stats;
  table
    .find("tr")
    .slice(headerRowIdx + 1)
    .each((__, tr) => {
      const cells = $(tr).find("td");
      if (cells.length < 4) return;
      const { displayName, wikipediaPlayerTitle } = playerFromCell($, $(cells[nameCol]));
      if (!displayName) return;
      const stat = {
        starts: startsCol >= 0 ? parseInt($(cells[startsCol]).text(), 10) || undefined : undefined,
        appearances: appsCol >= 0 ? parseApps($(cells[appsCol]).text()).appearances : undefined,
        goals: goalsCol >= 0 ? parseGoals($(cells[goalsCol]).text()) : undefined,
      };
      const keys = new Set();
      if (wikipediaPlayerTitle) keys.add(wikipediaPlayerTitle.toLowerCase());
      keys.add(displayName.toLowerCase());
      for (const k of keys) stats.set(k, stat);
    });
  return stats;
}

function mergeStatsMap(rows, statsMap) {
  for (const r of rows) {
    const key = (r.wikipediaPlayerTitle ?? r.displayName).toLowerCase();
    const stat = statsMap.get(key);
    if (!stat) continue;
    if (r.appearances === null && stat.appearances !== undefined && stat.appearances !== null) {
      r.appearances = stat.appearances;
    }
    if (r.goals === null && stat.goals !== undefined && stat.goals !== null) {
      r.goals = stat.goals;
    }
    if (r.starts === null && stat.starts !== undefined && stat.starts !== null) {
      r.starts = stat.starts;
    }
    r.statsIncomplete =
      r.appearances === null && r.goals === null && r.starts === null;
  }
}

function tableIsMultiComp($, $table) {
  if (isSquadStatsCaption($table.find("caption").text())) return true;
  let appsHeaderCount = 0;
  $table.find("tr").each((__, tr) => {
    appsHeaderCount = Math.max(
      appsHeaderCount,
      headerTexts($, $(tr)).filter((h) => h.includes("app")).length,
    );
  });
  return appsHeaderCount >= 3;
}

function htmlHasMultiCompetitionStatsGrid(searchHtml) {
  const $ = cheerio.load(searchHtml);
  let found = false;
  $("table.wikitable, table.sortable, table.fb-goal, table.flagicon, table.nowrap").each((_, table) => {
    if (found) return false;
    if (tableIsMultiComp($, $(table))) found = true;
  });
  return found;
}

function parseTableRows($, $t, options) {
  const { allowMulti, allowRoster, statsMap } = options;
  const isMulti = tableIsMultiComp($, $t);
  const totalCols = isMulti ? findTotalCols($, $t) : null;
  if (isMulti && !allowMulti) return [];
  if (!isMulti && !allowRoster) return [];
  if (isMulti && !totalCols) return [];
  const out = [];
  let idx = isMulti
    ? { name: -1, pos: 0, nat: -1, apps: -1, goals: -1, starts: -1, no: -1 }
    : null;
  let inSquad = true;
  $t.find("tr").each((__, tr) => {
    const h = headerTexts($, $(tr));
    if (isSubsectionEnd(h)) {
      inSquad = false;
      return;
    }
    if (!inSquad) return;
    if (!isMulti && !idx && isSquadLike(h)) {
      idx = {
        name: headerIndex(h, "player", "name"),
        pos: headerIndex(h, "pos"),
        nat: headerIndex(h, "nat"),
        apps: headerIndex(h, "app"),
        goals: headerIndex(h, "goal", "gls"),
        starts: headerIndex(h, "start", "sts"),
        no: shirtNumberColumnIndex(h),
      };
      return;
    }
    if (isMulti && (headerIndex(h, "pos") >= 0 || headerIndex(h, "name", "player") >= 0)) {
      const nameIdx = headerIndex(h, "name", "player");
      if (nameIdx >= 0) idx.name = nameIdx;
      const posIdx = headerIndex(h, "pos");
      if (posIdx >= 0) idx.pos = posIdx;
      if (headerIndex(h, "nat") >= 0) idx.nat = headerIndex(h, "nat");
      if (headerIndex(h, "no.", "no ", "number") >= 0) {
        idx.no = shirtNumberColumnIndex(h);
      }
      return;
    }
    if (!idx) return;
    const cells = $(tr).find("td, th[scope='row']");
    if (!cells.filter("td").length) return;
    let nameCell = idx.name >= 0 ? $(cells[idx.name]) : null;
    if (isMulti) {
      const rowTh = $(tr).find('th[scope="row"]').first();
      if (rowTh.length) nameCell = rowTh;
    }
      if (!nameCell?.length) return;
      const { displayName, wikipediaPlayerTitle } = playerFromCell($, nameCell);
      if (!displayName || !isPlausiblePlayerName(displayName)) return;
      if (isClubOrgTitle(displayName) || isClubOrgTitle(wikipediaPlayerTitle ?? "")) return;
      let appearances = null;
      let goals = null;
      if (isMulti && totalCols) {
        const texts = [];
        cells.each((__, c) => texts.push($(c).text().trim()));
        appearances = parseApps(texts[totalCols.appsIdx]).appearances;
        goals = parseGoals(texts[totalCols.goalsIdx]);
      } else if (!statsMap.size) {
        if (idx.apps >= 0) appearances = parseApps($(cells[idx.apps]).text()).appearances;
        if (idx.goals >= 0) goals = parseGoals($(cells[idx.goals]).text());
      }
      const posIdx = idx.pos >= 0 ? idx.pos : 0;
      const shirtFromNo =
        idx.no >= 0 ? parseIntCell($(cells[idx.no]).text()) : parseIntCell($(cells[0]).text());
      out.push({
        displayName,
        wikipediaPlayerTitle,
        positions: [normalizePosition(positionTextFromCell($, $(cells[posIdx])))],
        nationality: idx.nat >= 0 ? nationalityFromCell($, $(cells[idx.nat])) : null,
        shirtNumber: shirtFromNo,
        appearances,
        goals,
        starts: idx.starts >= 0 ? parseInt($(cells[idx.starts]).text(), 10) || null : null,
        statsIncomplete: appearances === null && goals === null,
        fromMulti: Boolean(isMulti && totalCols),
      });
    });
  return out;
}

function extractClubRows(html) {
  const slices = squadSectionSlices(html);
  const searchHtml = slices.length ? slices.join("\n") : html;
  const hasMultiGrid = htmlHasMultiCompetitionStatsGrid(searchHtml);
  const statsMap = buildStatsMap(html);
  const $ = cheerio.load(searchHtml);
  const multiRows = [];
  const rosterRows = [];
  $("table.wikitable, table.sortable, table.fb-goal, table.flagicon, table.nowrap").each((_, table) => {
    const $t = $(table);
    if (!shouldParseTable($, $t)) return;
    const isMulti = tableIsMultiComp($, $t);
    if (hasMultiGrid && isMulti) {
      multiRows.push(
        ...parseTableRows($, $t, {
          allowMulti: true,
          allowRoster: false,
          statsMap,
          hasMultiGrid,
        }),
      );
    } else if (!isMulti || !hasMultiGrid) {
      rosterRows.push(
        ...parseTableRows($, $t, {
          allowMulti: false,
          allowRoster: true,
          statsMap,
          hasMultiGrid,
        }),
      );
    }
  });

  const byKey = new Map();
  const put = (r, prefer) => {
    const key = accentFold(r.wikipediaPlayerTitle ?? r.displayName);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, r);
      return;
    }
    if (prefer && prev.fromMulti) {
      const rosterPosUnknown = r.positions?.[0] === "unknown";
      const prevPosKnown = prev.positions?.[0] && prev.positions[0] !== "unknown";
      byKey.set(key, {
        ...r,
        displayName:
          (prev.displayName?.length ?? 0) >= (r.displayName?.length ?? 0)
            ? prev.displayName
            : r.displayName,
        wikipediaPlayerTitle: prev.wikipediaPlayerTitle ?? r.wikipediaPlayerTitle,
        positions: rosterPosUnknown && prevPosKnown ? prev.positions : r.positions,
        nationality: r.nationality ?? prev.nationality,
        shirtNumber: r.shirtNumber ?? prev.shirtNumber ?? null,
        appearances: prev.appearances,
        goals: prev.goals,
        starts: prev.starts,
        fromMulti: true,
      });
      return;
    }
    if (r.fromMulti && !prev.fromMulti) byKey.set(key, r);
    else if (!r.fromMulti && prev.fromMulti) {
      byKey.set(key, {
        ...r,
        appearances: prev.appearances,
        goals: prev.goals,
        starts: prev.starts,
        fromMulti: true,
        statsIncomplete: prev.statsIncomplete,
      });
    }
  };
  for (const r of multiRows) put(r, false);
  for (const r of rosterRows) put(r, true);
  const rows = [...byKey.values()];
  mergeStatsMap(rows, statsMap);
  for (const r of rows) {
    delete r.fromMulti;
    r.statsIncomplete = r.appearances === null && r.goals === null && r.starts === null;
  }
  return rows.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

const SKIP_INTL =
  /^(contents|references|external links|see also|navigation|squads|player representation|coaches|team officials|legend|by club nationality|by club|captains|goalkeepers|defenders|midfielders|forwards|players|age)$/i;
const INTL_HEADING_NOISE =
  /\b(provisional|stand-?by|reserve|did not qualify|expansion|overview|qualification)\b/i;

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
      if (cleaned && !SKIP_INTL.test(cleaned) && (tag !== "div" || $el.hasClass("mw-heading"))) {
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
        if (!displayName || !isPlausiblePlayerName(displayName)) return;
        rows.push({
          displayName,
          wikipediaPlayerTitle,
          positions: [normalizePosition($(cells[idx.pos]).text())],
          shirtNumber: idx.no >= 0 ? parseIntCell($(cells[idx.no]).text()) : null,
          appearances: idx.caps >= 0 ? parseIntCell($(cells[idx.caps]).text()) : null,
          goals: idx.goals >= 0 ? parseIntCell($(cells[idx.goals]).text()) : null,
          starts: null,
          statsIncomplete: false,
        });
      });
      if (
        rows.length >= 11 &&
        !SKIP_INTL.test(currentHeading) &&
        !INTL_HEADING_NOISE.test(currentHeading)
      ) {
        const byKey = new Map();
        for (const r of rows) {
          const key = (r.wikipediaPlayerTitle ?? r.displayName).toLowerCase();
          if (!byKey.has(key)) byKey.set(key, r);
        }
        const deduped = [...byKey.values()].sort((a, b) =>
          a.displayName.localeCompare(b.displayName),
        );
        sections.push({ nationHeading: currentHeading, rows: deduped });
      }
    }
    $el.children().each((__, child) => visit(child));
  };
  $(".mw-parser-output").children().each((_, el) => visit(el));
  return sections;
}

const bases = [
  "golden/club-seasons",
  "held-out/club-seasons",
  "golden/tournaments",
  "held-out/tournaments",
];

for (const base of bases) {
  const full = path.join(wikiRoot, base);
  for (const id of fs.readdirSync(full)) {
    const dir = path.join(full, id);
    if (!fs.statSync(dir).isDirectory()) continue;
    const htmlPath = path.join(dir, "page.html");
    if (!fs.existsSync(htmlPath)) continue;
    const html = fs.readFileSync(htmlPath, "utf8");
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