import * as cheerio from "cheerio";
import { accentFold, namesMatchLoose } from "@draftballer/data";

export type LeaguePageClubSeasonLink = {
  wikipediaSeasonTitle: string;
  linkText: string;
};

/** Collect `YYYY–YY … season` article links from a league-season Wikipedia page. */
export function parseClubSeasonLinksFromLeaguePage(
  html: string,
  seasonLabel: string,
): LeaguePageClubSeasonLink[] {
  const token = seasonLabel.replace(/-/g, "–");
  const yearRe = new RegExp(
    seasonLabel
      .replace(/–/g, "[–-]")
      .replace(/(\d{4})-(\d{2})/, "($1)[–-]($2)"),
  );
  const $ = cheerio.load(html);
  const out: LeaguePageClubSeasonLink[] = [];
  const seen = new Set<string>();
  $("a[href*='/wiki/']").each((_, a) => {
    const href = $(a).attr("href") ?? "";
    const titleAttr = $(a).attr("title") ?? "";
    const text = $(a).text().trim();
    let title = titleAttr;
    if (!title && href.startsWith("/wiki/")) {
      title = decodeURIComponent(href.slice("/wiki/".length).replace(/_/g, " "));
    }
    if (!title.toLowerCase().includes("season")) return;
    if (!yearRe.test(title) && !title.includes(token)) return;
    if (seen.has(title)) return;
    seen.add(title);
    out.push({ wikipediaSeasonTitle: title, linkText: text || title });
  });
  return out.sort((a, b) => a.wikipediaSeasonTitle.localeCompare(b.wikipediaSeasonTitle));
}

export function stripResultsTeamSuffix(ident: string): string {
  return ident.replace(/\s*\([^)]+\)\s*$/, "").trim();
}

function clubPartFromSeasonTitle(seasonTitle: string): string {
  const beforeSeason = seasonTitle.replace(/\s+season\s*$/i, "");
  return beforeSeason.replace(/^\d{4}[–-]\d{2,4}\s+/i, "").trim();
}

function reserveOrFarmTeamPenalty(clubPart: string): number {
  if (/\bB\b$/i.test(clubPart)) return -50;
  if (/\bII\b$/i.test(clubPart)) return -50;
  if (/\bCastilla\b/i.test(clubPart)) return -40;
  if (/\bAtlético B\b|\bAtletico B\b/i.test(clubPart)) return -40;
  return 0;
}

function scoreResultsIdentToSeasonLink(
  resultsIdent: string,
  link: LeaguePageClubSeasonLink,
): number {
  const club = stripResultsTeamSuffix(resultsIdent);
  const clubPart = clubPartFromSeasonTitle(link.wikipediaSeasonTitle);
  const clubFold = accentFold(club);
  const clubPartFold = accentFold(clubPart);
  let score = reserveOrFarmTeamPenalty(clubPart);
  if (namesMatchLoose(club, clubPart)) score += 100;
  const normClub = clubFold.replace(/\s+fc$/, "").trim();
  const normPart = clubPartFold.replace(/\s+fc$/, "").trim();
  if (normPart === normClub) score += 90;
  else if (normPart.startsWith(normClub) || normClub.startsWith(normPart)) score += 30;
  else if (clubPartFold.includes(clubFold) || clubFold.includes(clubPartFold)) score += 10;
  return score;
}

/** Match schochastics `home_ident` label to a season article link from the league page. */
export function matchResultsIdentToSeasonLink(
  resultsIdent: string,
  links: LeaguePageClubSeasonLink[],
): LeaguePageClubSeasonLink | undefined {
  let best: LeaguePageClubSeasonLink | undefined;
  let bestScore = 0;
  for (const link of links) {
    const score = scoreResultsIdentToSeasonLink(resultsIdent, link);
    if (score > bestScore) {
      bestScore = score;
      best = link;
    }
  }
  return bestScore >= 30 ? best : undefined;
}

export function expectedRoundRobinMatchCount(clubCount: number): number {
  return clubCount * (clubCount - 1);
}