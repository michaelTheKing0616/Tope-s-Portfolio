import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import type { EuropeanClubFixture } from "@draftballer/data";

function isLikelyClubArticleTitle(title: string): boolean {
  const t = title.trim();
  if (/\bfootballer\b/i.test(t) || /\(born/i.test(t)) return false;
  if (/(F\.C\.|CF|SC|AC|A\.F\.C\.|AFC)\b/i.test(t)) return true;
  if (/\b(Football Club|Futbol Club)\b/i.test(t)) return true;
  if (/\b(United|City|Town|Wanderers|Rovers|Albion|Hotspur)\b/i.test(t) && !/\(/.test(t)) {
    return t.split(" ").length >= 2;
  }
  if (/\bseason\b/i.test(t)) return true;
  return false;
}

export type ParsedClubTrophyOutcome = {
  competitionLabel: string;
  outcome: "won" | "runner-up" | "unknown";
};

/** Generic scan for season-level honours (infobox + honours lists). */
export function extractClubSeasonTrophyOutcomes(html: string): ParsedClubTrophyOutcome[] {
  const $ = cheerio.load(html);
  const out: ParsedClubTrophyOutcome[] = [];
  const push = (label: string, text: string) => {
    const lower = text.toLowerCase();
    let outcome: ParsedClubTrophyOutcome["outcome"] = "unknown";
    if (/\bwinner\b|\bchampions?\b|\bwon\b/.test(lower) && !/runners?-?up/.test(lower)) {
      outcome = "won";
    } else if (/runners?-?up|finalist|second place/.test(lower)) {
      outcome = "runner-up";
    }
    if (label.trim().length < 2) return;
    out.push({ competitionLabel: label.trim(), outcome });
  };

  $(".infobox tr").each((_, tr) => {
    const th = $(tr).find("th").first().text().replace(/\s+/g, " ").trim();
    const td = $(tr).find("td").first().text().replace(/\s+/g, " ").trim();
    if (/competition|honou?rs?|troph/i.test(th) && td.length > 0) {
      push(th, td);
    }
    if (/premier league|la liga|serie a|champions league|fa cup|copa del rey|uefa/i.test(th)) {
      push(th, td);
    }
  });
  $(".infobox .infobox-full-data, .infobox-data").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (/winner|champions|runners?-?up/i.test(text)) push("competition", text);
  });

  let inHonours = false;
  $(".mw-parser-output")
    .children()
    .each((_, el) => {
      const tag = el.tagName?.toLowerCase();
      const $el = $(el);
      const headline =
        $el.find(".mw-headline").first().text().trim() || $el.text().trim().slice(0, 80);
      if (tag === "h2" || tag === "h3") {
        inHonours = /honou?rs?/i.test(headline);
        return;
      }
      if (!inHonours) return;
      if (tag === "ul" || tag === "ol") {
        $el.find("li").each((__, li) => {
          const text = $(li).text().replace(/\s+/g, " ").trim();
          if (!text) return;
          const m = text.match(/^([^:–-]+?)[:–-]\s*(.+)$/);
          if (m) push(m[1]!, m[2]!);
          else push("honour", text);
        });
      }
    });

  const seen = new Set<string>();
  return out.filter((r) => {
    const k = `${r.competitionLabel}|${r.outcome}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export type BallonDorPlacing = {
  rank: number;
  playerLabel: string;
  wikipediaPlayerTitle?: string;
};

function normDash(s: string): string {
  return s.replace(/[\u2010-\u2015]/g, "–").replace(/-/g, "–");
}

function wikiTitleFromHref(href: string | undefined): string | undefined {
  if (!href?.startsWith("/wiki/")) return undefined;
  try {
    return decodeURIComponent(href.slice("/wiki/".length)).replace(/_/g, " ");
  } catch {
    return undefined;
  }
}

function playerFromCell(_$: cheerio.CheerioAPI, cell: cheerio.Cheerio<Element>) {
  const link = cell.find("a").first();
  const playerLabel = (link.text() || cell.text()).replace(/\s+/g, " ").trim();
  const wikipediaPlayerTitle = wikiTitleFromHref(link.attr("href"));
  return { playerLabel, wikipediaPlayerTitle };
}

/** Men’s Ballon d'Or ranked list only (excludes Féminin, Kopa, Yashin, etc.). */
export function countBallonDorMenTableRows(html: string): number {
  return extractBallonDorPlacings(html).length;
}

/** Parse full men’s ranked Ballon d'Or table rows for the year page. */
export function extractBallonDorPlacings(html: string): BallonDorPlacing[] {
  const $ = cheerio.load(html);
  const out: BallonDorPlacing[] = [];
  let inMenBallon = false;

  const parseBallonTable = (table: cheerio.Cheerio<Element>) => {
    const rows = table.find("tr");
    if (rows.length < 2) return;
    const header = rows
      .first()
      .find("th,td")
      .map((__, c) => $(c).text().toLowerCase())
      .get()
      .join("|");
    if (!/rank/.test(header) || !/player/.test(header)) return;

    let lastRank = 0;
    rows.slice(1).each((__, tr) => {
      const cells = $(tr).find("th,td");
      if (cells.length < 2) return;
      const rankText = $(cells[0]).text().replace(/\s+/g, " ").trim();
      let rank = parseInt(rankText.replace(/[^\d]/g, ""), 10);
      let nameCellIdx = 1;
      if (!Number.isFinite(rank) || rank < 1) {
        const probe = playerFromCell($, cells.eq(0));
        if (!probe.wikipediaPlayerTitle) return;
        lastRank += 1;
        rank = lastRank;
        nameCellIdx = 0;
      } else {
        lastRank = rank;
      }
      const { playerLabel, wikipediaPlayerTitle } = playerFromCell($, cells.eq(nameCellIdx));
      if (!playerLabel || playerLabel.length < 2) return;
      out.push({ rank, playerLabel, wikipediaPlayerTitle });
    });
  };

  $(".mw-parser-output")
    .children()
    .each((_, el) => {
      const tag = el.tagName?.toLowerCase();
      const $el = $(el);
      if (tag === "div" && $el.hasClass("mw-heading")) {
        const text = $el.text().replace(/\[edit[^\]]*\]/gi, "").trim();
        if (/^(fifa\s+)?ballon d'or$/i.test(text) || /^rankings$/i.test(text)) {
          inMenBallon = true;
          return;
        }
        if (
          inMenBallon &&
          /ballon|trophy|kopa|yashin|féminin|feminin|winner|see also/i.test(text)
        ) {
          inMenBallon = false;
        }
      }
      if (inMenBallon && tag === "table" && $el.hasClass("wikitable")) {
        parseBallonTable($el);
        inMenBallon = false;
      }
    });

  return out;
}

export type TeamOfSeasonMember = {
  playerLabel: string;
  wikipediaPlayerTitle?: string;
  positionBucket?: string;
};

function parsePfaXiTable($: cheerio.CheerioAPI, table: cheerio.Cheerio<Element>): TeamOfSeasonMember[] {
  const out: TeamOfSeasonMember[] = [];
  let playerCol = 1;
  table.find("tr").each((__, tr) => {
    const cells = $(tr).find("th,td");
    if (!cells.length) return;
    const header = cells
      .map((_, c) => $(c).text().toLowerCase())
      .get()
      .join("|");
    if (/player/.test(header) && /club/.test(header)) {
      const idx = cells
        .map((_, c) => $(c).text().toLowerCase())
        .get()
        .findIndex((t) => /player/.test(t));
      playerCol = idx >= 0 ? idx : 1;
      return;
    }
    const pos = $(cells[0]).text().replace(/\s+/g, " ").trim();
    if (!/^(GK|DF|MF|FW)$/i.test(pos)) return;
    const playerCell = cells.eq(playerCol);
    if (!playerCell.length) return;
    const { playerLabel, wikipediaPlayerTitle } = playerFromCell($, playerCell);
    if (!wikipediaPlayerTitle || playerLabel.length < 2) return;
    if (isLikelyClubArticleTitle(wikipediaPlayerTitle)) return;
    out.push({ playerLabel, wikipediaPlayerTitle, positionBucket: pos });
  });
  return out;
}

/** PFA decade pages: season block + FA Premier League table (11 players). */
export function extractPfaPremierLeagueTeamOfSeason(
  html: string,
  seasonHeading: string,
): TeamOfSeasonMember[] {
  const $ = cheerio.load(html);
  const want = normDash(seasonHeading.trim());
  const headings = $(".mw-parser-output > div.mw-heading").toArray();
  for (let i = 0; i < headings.length; i++) {
    const seasonText = normDash($(headings[i]).text().replace(/\[edit[^\]]*\]/gi, "").trim());
    if (!seasonText.includes(want)) continue;
    for (let j = i + 1; j < headings.length; j++) {
      const divText = $(headings[j]).text().replace(/\[edit[^\]]*\]/gi, "").trim();
      if (/^\d{4}[–-]\d{2}$/.test(divText)) break;
      if (/premier league/i.test(divText) && !/first division/i.test(divText)) {
        const $table = $(headings[j]).nextAll("table.wikitable").first();
        if ($table.length) return parsePfaXiTable($, $table);
      }
    }
  }
  return [];
}

/** La Liga season page — LFP Team of the Year (formation grouped cells). */
export function extractLaLigaLfpTeamOfSeason(html: string): TeamOfSeasonMember[] {
  const $ = cheerio.load(html);
  let inSection = false;
  const out: TeamOfSeasonMember[] = [];
  $(".mw-parser-output")
    .children()
    .each((_, el) => {
      const tag = el.tagName?.toLowerCase();
      const $el = $(el);
      if (tag === "div" && $el.hasClass("mw-heading")) {
        const t = $el.text().replace(/\[edit[^\]]*\]/gi, "").trim();
        inSection = t === "Team of the Year";
        return;
      }
      if (!inSection || tag !== "table") return;
      $el.find("a[href^='/wiki/']").each((__, a) => {
        const href = $(a).attr("href") ?? "";
        if (/File:|Category:/.test(href)) return;
        const title = wikiTitleFromHref(href);
        const playerLabel = $(a).text().replace(/\s+/g, " ").trim();
        if (!title || playerLabel.length < 2) return;
        if (isLikelyClubArticleTitle(title)) return;
        if (!out.some((r) => r.wikipediaPlayerTitle === title)) {
          out.push({ playerLabel, wikipediaPlayerTitle: title });
        }
      });
    });
  return out;
}

/** Serie A season page — Serie A Team of the Year list table. */
export function extractSerieATeamOfSeasonFromLeaguePage(html: string): TeamOfSeasonMember[] {
  const $ = cheerio.load(html);
  let best: TeamOfSeasonMember[] = [];
  $("table").each((_, table) => {
    const $t = $(table);
    const head = $t.find("tr").first().text().replace(/\s+/g, " ").trim();
    if (!/^Serie A Team of the Year/i.test(head)) return;
    const members: TeamOfSeasonMember[] = [];
    $t.find("a[href^='/wiki/']").each((__, a) => {
      const href = $(a).attr("href") ?? "";
      if (/File:|Category:/.test(href)) return;
      const wikipediaPlayerTitle = wikiTitleFromHref(href);
      const playerLabel = $(a).text().replace(/\s+/g, " ").trim();
      if (
        !wikipediaPlayerTitle ||
        playerLabel.length < 2 ||
        isLikelyClubArticleTitle(wikipediaPlayerTitle) ||
        /team of the year/i.test(wikipediaPlayerTitle)
      ) {
        return;
      }
      if (!members.some((m) => m.wikipediaPlayerTitle === wikipediaPlayerTitle)) {
        members.push({ playerLabel, wikipediaPlayerTitle });
      }
    });
    if (members.length > best.length) best = members;
  });
  return best;
}

export type ParsedCupFinalWinner = {
  winnerClubLabel?: string;
  /** English Wikipedia article title of the winning club when linked in the scorebox. */
  winnerWikipediaTitle?: string;
};

const NON_CLUB_FIXTURE_LABEL =
  /^(?:matchday\s+\d+|qualifying\s+round|qualifying$)|^(?:first|second|third|fourth)\s+qualifying\s+round|knockout[- ]stage|group[- ]stage|quarter[- ]finals?|semi[- ]finals?|round\s+of\s+\d+|play[- ]off|uefa\s+cup$|non[- ]champions|champions\s+from\s+associations|runners[- ]up\s+from\s+associations|winners\s+from\s+the|\(\d+\s*teams?\)|^\d{1,2}[–-]\d{1,2}\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}$/i;

/** Reject timezone tokens, round labels, dates, and other non-club labels in fixture/cup parsers. */
export function isPlausibleEuropeanClubIdent(name: string): boolean {
  const t = name.replace(/\s+/g, " ").trim();
  if (t.length < 2 || t.length > 80) return false;
  if (!/[a-zA-ZÀ-ÖØ-öø-ÿ]/.test(t)) return false;
  if (/^UTC[+-]?\d*$/i.test(t)) return false;
  if (/^[+-]?\d+$/.test(t)) return false;
  if (/^(BST|CET|CEST|EET|EEST|MSK|WET|GMT)$/i.test(t)) return false;
  if (/summer time|standard time$/i.test(t)) return false;
  if (NON_CLUB_FIXTURE_LABEL.test(t)) return false;
  if (/\bassociations?\s+\d/i.test(t) && /\b(?:champions?|runners[- ]up|third[- ]placed?)\b/i.test(t)) {
    return false;
  }
  return true;
}

function clubLabelFromFootballBoxCell($: cheerio.CheerioAPI, cell: cheerio.Cheerio<Element>): string {
  return clubFromFootballBoxCell($, cell).label;
}

function clubFromFootballBoxCell(
  $: cheerio.CheerioAPI,
  cell: cheerio.Cheerio<Element>,
): { label: string; wikiTitle?: string } {
  const link = cell.find('a[href^="/wiki/"]').filter((__, a) => {
    const href = $(a).attr("href") ?? "";
    return !/Western_European|Summer_Time|Time_zone|UTC/i.test(href);
  }).first();
  const href = link.attr("href") ?? "";
  const label = (link.text() || cell.text()).replace(/\s+/g, " ").trim();
  return { label, wikiTitle: wikiTitleFromHref(href || undefined) };
}

/** Cup final article — winner from infobox / footballbox (CC BY-SA). */
function pushUclFixture(
  out: EuropeanClubFixture[],
  ctx: {
    competitionEditionId: string;
    seasonLabel: string;
    pinId: string;
    pageUrl: string;
    revisionId?: number;
  },
  home: string,
  away: string,
  homeGoals: number,
  awayGoals: number,
) {
  if (
    !isPlausibleEuropeanClubIdent(home) ||
    !isPlausibleEuropeanClubIdent(away) ||
    homeGoals > 15 ||
    awayGoals > 15
  ) {
    return;
  }
  const fixtureId = `wikiucl:${ctx.competitionEditionId}:${home}:${away}:${homeGoals}-${awayGoals}:${out.length}`
    .replace(/\s+/g, "-")
    .slice(0, 140);
  const dup = out.some(
    (f) =>
      f.homeClubIdent === home &&
      f.awayClubIdent === away &&
      f.homeGoals === homeGoals &&
      f.awayGoals === awayGoals,
  );
  if (dup) return;
  out.push({
    fixtureId,
    competitionEditionId: ctx.competitionEditionId,
    seasonLabel: ctx.seasonLabel,
    homeClubIdent: home,
    awayClubIdent: away,
    homeGoals,
    awayGoals,
    source: {
      sourceType: "wikipedia",
      sourceId: `wikipedia:${ctx.pinId}`,
      pageUrl: ctx.pageUrl,
      licence: "CC-BY-SA-4.0",
      revisionId: ctx.revisionId,
    },
  });
}

export function extractUclSeasonFixturesFromWikipedia(
  html: string,
  ctx: {
    competitionEditionId: string;
    seasonLabel: string;
    pinId: string;
    pageUrl: string;
    revisionId?: number;
  },
): EuropeanClubFixture[] {
  const $ = cheerio.load(html);
  const out: EuropeanClubFixture[] = [];
  const scoreRe = /(\d+)\s*[–-]\s*(\d+)/;

  $("table.fevent").each((_, table) => {
    const $t = $(table);
    const homeCell = $t.find("th.fhome").first();
    const awayCell = $t.find("th.faway").first();
    const home = clubLabelFromFootballBoxCell($, homeCell);
    const away = clubLabelFromFootballBoxCell($, awayCell);
    const scoreTxt = $t.find("th.fscore").first().text();
    const sm = scoreTxt.match(scoreRe);
    if (!sm) return;
    pushUclFixture(
      out,
      ctx,
      home,
      away,
      parseInt(sm[1]!, 10),
      parseInt(sm[2]!, 10),
    );
  });

  $(".footballbox").each((_, box) => {
    const $b = $(box);
    if ($b.find("table.fevent").length) return;
    const teams = $b.find('a[href^="/wiki/"]').filter((__, a) => {
      const t = $(a).text().trim();
      const href = $(a).attr("href") ?? "";
      return (
        t.length > 1 &&
        isPlausibleEuropeanClubIdent(t) &&
        !/stadium|referee|venue|summer time|utc/i.test(`${t} ${href}`)
      );
    });
    if (teams.length < 2) return;
    const home = $(teams[0]).text().replace(/\s+/g, " ").trim();
    const away = $(teams[1]).text().replace(/\s+/g, " ").trim();
    const scoreTxt = $b.find(".score, .fscore").first().text();
    const sm = scoreTxt.match(scoreRe);
    if (!sm) return;
    pushUclFixture(
      out,
      ctx,
      home,
      away,
      parseInt(sm[1]!, 10),
      parseInt(sm[2]!, 10),
    );
  });

  $("table tr").each((i, tr) => {
    if (i === 0) return;
    const cells = $(tr).find("td,th");
    if (cells.length < 2) return;
  const rowText = $(tr).text();
    if (!scoreRe.test(rowText)) return;
    let home = "";
    let away = "";
    let scoreIdx = -1;
    cells.each((ci, cell) => {
      const t = $(cell).text().replace(/\s+/g, " ").trim();
      if (scoreRe.test(t) && scoreIdx < 0) scoreIdx = ci;
      const link = $(cell).find('a[href^="/wiki/"]').first();
      const label = (link.text() || t).trim();
      if (!label || /^\d+$/.test(label) || label.length > 80) return;
      if (!isPlausibleEuropeanClubIdent(label)) return;
      if (isLikelyClubArticleTitle(label) || /\bFC\b|\bUnited\b| Madrid| Milan| Barcelona| Bayern| Juventus/i.test(label)) {
        if (!home) home = label;
        else if (!away && label !== home) away = label;
      } else if (!home) home = label;
      else if (!away && label !== home) away = label;
    });
    if (!home || !away || scoreIdx < 0) return;
    if (!isPlausibleEuropeanClubIdent(home) || !isPlausibleEuropeanClubIdent(away)) return;
    const sm = $(cells[scoreIdx]).text().match(scoreRe);
    if (!sm) return;
    pushUclFixture(out, ctx, home, away, parseInt(sm[1]!, 10), parseInt(sm[2]!, 10));
  });
  return out;
}

export function extractCupFinalWinnerFromWikipedia(html: string): ParsedCupFinalWinner {
  const $ = cheerio.load(html);
  const scoreRe = /(\d+)\s*[–-]\s*(\d+)/;

  let winnerFromBox: string | undefined;
  let winnerWikiTitle: string | undefined;
  $("table.fevent").each((_, table) => {
    if (winnerFromBox) return;
    const $t = $(table);
    const homeCell = clubFromFootballBoxCell($, $t.find("th.fhome").first());
    const awayCell = clubFromFootballBoxCell($, $t.find("th.faway").first());
    const home = homeCell.label;
    const away = awayCell.label;
    const sm = $t.find("th.fscore").first().text().match(scoreRe);
    if (!sm || !isPlausibleEuropeanClubIdent(home) || !isPlausibleEuropeanClubIdent(away)) return;
    const hg = parseInt(sm[1]!, 10);
    const ag = parseInt(sm[2]!, 10);
    const notes = $t.text().toLowerCase();
    let winnerSide: "home" | "away" | undefined;
    if (hg === ag) {
      const box = $t.closest(".footballbox");
      const penText = box.length ? box.text() : notes;
      const penIdx = penText.toLowerCase().indexOf("penalties");
      if (penIdx >= 0) {
        const pm = penText.slice(penIdx).match(/(\d+)\s*[–-]\s*(\d+)/);
        if (pm) {
          const ph = parseInt(pm[1]!, 10);
          const pa = parseInt(pm[2]!, 10);
          if (ph > pa) winnerSide = "home";
          else if (pa > ph) winnerSide = "away";
        }
      }
    } else if (hg > ag) winnerSide = "home";
    else if (ag > hg) winnerSide = "away";
    if (winnerSide === "home") {
      winnerFromBox = home;
      winnerWikiTitle = homeCell.wikiTitle;
    } else if (winnerSide === "away") {
      winnerFromBox = away;
      winnerWikiTitle = awayCell.wikiTitle;
    }
  });
  if (winnerFromBox) {
    return { winnerClubLabel: winnerFromBox, winnerWikipediaTitle: winnerWikiTitle };
  }

  const teamScores: Array<{ label: string; goals: number }> = [];
  $(".footballbox, .footballbox-grid").each((_, box) => {
    const $b = $(box);
    $b.find(".fleft, .fright, .tleft, .tright").each((__, side) => {
      const link = $(side).find('a[href^="/wiki/"]').first();
      const label = link.text().replace(/\s+/g, " ").trim();
      const scoreTxt = $(side).find(".score, .fscore").first().text();
      const sm = scoreTxt.match(scoreRe);
      const goals = sm ? parseInt(sm[1]!, 10) : parseInt(scoreTxt.replace(/\D/g, ""), 10);
      if (label && isPlausibleEuropeanClubIdent(label) && Number.isFinite(goals)) {
        teamScores.push({ label, goals });
      }
    });
  });
  if (teamScores.length >= 2) {
    teamScores.sort((a, b) => b.goals - a.goals);
    return { winnerClubLabel: teamScores[0]!.label };
  }

  let winnerClubLabel: string | undefined;
  $(".infobox tr, .infobox .infobox-data").each((_, row) => {
    const th = $(row).find("th, .infobox-label").first().text().toLowerCase();
    if (!/champion|winner/.test(th)) return;
    const link = $(row).find("td a[href^='/wiki/'], a[href^='/wiki/']").first();
    const label = (link.text() || $(row).find("td, .infobox-data").first().text())
      .replace(/\s+/g, " ")
      .trim()
      .split(/\s*\(as/)[0]!
      .trim();
    if (label.length > 1 && isPlausibleEuropeanClubIdent(label)) {
      winnerClubLabel = label;
      winnerWikiTitle = link.length
        ? wikiTitleFromHref(link.attr("href"))
        : winnerWikiTitle;
    }
  });
  return { winnerClubLabel, winnerWikipediaTitle: winnerWikiTitle };
}