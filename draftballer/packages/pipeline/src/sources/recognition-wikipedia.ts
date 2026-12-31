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
};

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
  if (!home || !away || homeGoals > 15 || awayGoals > 15) return;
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

  $(".footballbox").each((_, box) => {
    const $b = $(box);
    const teams = $b.find('a[href^="/wiki/"]').filter((__, a) => {
      const t = $(a).text().trim();
      return t.length > 1 && !/stadium|referee|venue/i.test(t);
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
      if (isLikelyClubArticleTitle(label) || /\bFC\b|\bUnited\b| Madrid| Milan| Barcelona| Bayern| Juventus/i.test(label)) {
        if (!home) home = label;
        else if (!away && label !== home) away = label;
      } else if (!home) home = label;
      else if (!away && label !== home) away = label;
    });
    if (!home || !away || scoreIdx < 0) return;
    const sm = $(cells[scoreIdx]).text().match(scoreRe);
    if (!sm) return;
    pushUclFixture(out, ctx, home, away, parseInt(sm[1]!, 10), parseInt(sm[2]!, 10));
  });
  return out;
}

export function extractCupFinalWinnerFromWikipedia(html: string): ParsedCupFinalWinner {
  const $ = cheerio.load(html);
  const teamScores: Array<{ label: string; goals: number }> = [];
  $(".footballbox, .footballbox-grid, table.plainlinks").each((_, box) => {
    const $b = $(box);
    $b.find(".fleft, .fright, .tleft, .tright").each((__, side) => {
      const link = $(side).find('a[href^="/wiki/"]').first();
      const label = link.text().replace(/\s+/g, " ").trim();
      const scoreTxt = $(side).find(".score, .fscore").first().text();
      const goals = parseInt(scoreTxt.replace(/\D/g, ""), 10);
      if (label && Number.isFinite(goals)) teamScores.push({ label, goals });
    });
  });
  if (teamScores.length >= 2) {
    teamScores.sort((a, b) => b.goals - a.goals);
    return { winnerClubLabel: teamScores[0]!.label };
  }
  let winnerClubLabel: string | undefined;
  $(".infobox tr").each((_, tr) => {
    const th = $(tr).find("th").first().text().toLowerCase();
    if (!/champion|winner|team./.test(th)) return;
    const link = $(tr).find("td a[href^='/wiki/']").first();
    const label = (link.text() || $(tr).find("td").first().text()).replace(/\s+/g, " ").trim();
    if (label.length > 1) winnerClubLabel = label.split(/\s*\n/)[0]!.trim();
  });
  return { winnerClubLabel };
}