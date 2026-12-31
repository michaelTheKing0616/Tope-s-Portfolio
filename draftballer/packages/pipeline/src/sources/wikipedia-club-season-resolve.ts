import * as cheerio from "cheerio";
import { accentFold } from "@draftballer/data";
import {
  matchResultsIdentToSeasonLink,
  parseClubSeasonLinksFromLeaguePage,
  stripResultsTeamSuffix,
  type LeaguePageClubSeasonLink,
} from "./wikipedia-league-club-links.js";
import { validateClubSeasonPinTitle } from "./club-season-pin.js";
import { m1ClubAliasForIdent } from "./m1-club-aliases.js";
import { resolveWikipediaTitle } from "./wikipedia.js";

export type ClubSeasonResolveSource =
  | "league_page_link"
  | "list_of_seasons"
  | "candidate_title"
  | "search"
  | "unresolved";

export type ResolvedClubSeason = {
  wikipediaSeasonTitle: string;
  source: ClubSeasonResolveSource;
  articleExists: boolean;
};

export type ClubSeasonResolveReport = {
  schochasticsIdent: string;
  clubDisplayName: string;
  seasonLabel: string;
  resolved?: ResolvedClubSeason;
  searchHits?: string[];
  searchQueryTried?: string;
  candidateTitlesTried?: string[];
  notes?: string;
};

function seasonYearToken(seasonLabel: string): string {
  return seasonLabel.replace(/-/g, "–");
}

const CLUB_ALIASES: Record<string, string[]> = {
  Mallorca: ["RCD Mallorca", "Mallorca"],
  "Manchester United": ["Manchester United F.C.", "Manchester United"],
};

function candidateSeasonTitles(
  seasonLabel: string,
  clubDisplayName: string,
  countryHint?: string,
): string[] {
  const y = seasonYearToken(seasonLabel);
  const club = clubDisplayName.trim();
  const out = new Set<string>();
  for (const alias of CLUB_ALIASES[club] ?? []) {
    out.add(`${y} ${alias} season`);
    if (countryHint === "england") out.add(`${y} ${alias}`.replace(/F\.C\./, "F.C.") + " season");
  }
  if (countryHint === "england" || clubDisplayName.endsWith("United") || /\bF\.?C\.?\b/i.test(club)) {
    out.add(`${y} ${club} F.C. season`);
    out.add(`${y} ${club.replace(/\s+FC$/i, "")} F.C. season`);
  }
  if (countryHint === "spain" || /\b(CF|FC|UD|SD|CD)\b/i.test(club)) {
    if (!/\bCF\b/i.test(club)) out.add(`${y} ${club} CF season`);
    if (!/\bFC\b/i.test(club)) out.add(`${y} ${club} FC season`);
    out.add(`${y} ${club.replace(/\s+CF$/i, "")} season`);
  }
  out.add(`${y} ${club} season`);
  out.add(`${y} FC ${club.replace(/^FC\s+/i, "")} season`);
  return [...out];
}

function listOfSeasonsTitle(clubDisplayName: string): string {
  const c = clubDisplayName.trim();
  if (/\bF\.?C\.?\b/i.test(c) || c.endsWith("United") || c.includes(" County")) {
    return `List of ${c} seasons`.replace(/\s+FC\s+/i, " F.C. ");
  }
  return `List of ${c} seasons`;
}

function parseListOfSeasonsPage(html: string, seasonLabel: string): string | undefined {
  const token = seasonYearToken(seasonLabel);
  const $ = cheerio.load(html);
  let best: string | undefined;
  $("a[href*='/wiki/']").each((_, a) => {
    const titleAttr = $(a).attr("title") ?? "";
    const href = $(a).attr("href") ?? "";
    let title = titleAttr;
    if (!title && href.startsWith("/wiki/")) {
      title = decodeURIComponent(href.slice("/wiki/".length).replace(/_/g, " "));
    }
    if (!title.includes(token) || !/\sseason\s*$/i.test(title)) return;
    if (/^List of /i.test(title)) return;
    if (/\bB\b season$/i.test(title)) return;
    best = title;
  });
  return best;
}

async function titleLikelyExists(title: string): Promise<boolean> {
  try {
    await resolveWikipediaTitle(title);
    return true;
  } catch {
    return false;
  }
}

export async function resolveClubSeasonArticle(options: {
  schochasticsIdent: string;
  seasonLabel: string;
  leagueSeasonId?: string;
  competitionCountry?: string;
  leaguePageHtml?: string;
  leagueLinks?: LeaguePageClubSeasonLink[];
}): Promise<ClubSeasonResolveReport> {
  const alias =
    options.leagueSeasonId != null
      ? m1ClubAliasForIdent(options.leagueSeasonId, options.schochasticsIdent)
      : undefined;
  const clubDisplayName = alias?.wikipediaClubTitle ?? stripResultsTeamSuffix(options.schochasticsIdent);
  const seasonLabel = options.seasonLabel;
  const report: ClubSeasonResolveReport = {
    schochasticsIdent: options.schochasticsIdent,
    clubDisplayName,
    seasonLabel,
  };

  const links =
    options.leagueLinks ??
    (options.leaguePageHtml
      ? parseClubSeasonLinksFromLeaguePage(options.leaguePageHtml, seasonLabel)
      : []);
  const fromLeague = matchResultsIdentToSeasonLink(options.schochasticsIdent, links);
  if (fromLeague) {
    const pinCheck = validateClubSeasonPinTitle(
      fromLeague.wikipediaSeasonTitle,
      seasonLabel,
      clubDisplayName,
    );
    if (pinCheck.valid) {
      report.resolved = {
        wikipediaSeasonTitle: fromLeague.wikipediaSeasonTitle,
        source: "league_page_link",
        articleExists: true,
      };
      return report;
    }
    report.notes = `League link rejected: ${pinCheck.reasons.join("; ")}`;
  }

  const listTitle = listOfSeasonsTitle(clubDisplayName);
  try {
    const listResolved = await resolveWikipediaTitle(listTitle);
    const { fetchWikipediaHtml } = await import("./wikipedia.js");
    const { html } = await fetchWikipediaHtml(listResolved);
    const fromList = parseListOfSeasonsPage(html, seasonLabel);
    if (fromList) {
      const pinCheck = validateClubSeasonPinTitle(fromList, seasonLabel, clubDisplayName);
      if (pinCheck.valid) {
        report.resolved = {
          wikipediaSeasonTitle: fromList,
          source: "list_of_seasons",
          articleExists: true,
        };
        return report;
      }
    }
  } catch {
    /* no list page */
  }

  const candidates = candidateSeasonTitles(
    seasonLabel,
    clubDisplayName,
    options.competitionCountry,
  );
  report.candidateTitlesTried = candidates;
  for (const candidate of candidates) {
    const pinCheck = validateClubSeasonPinTitle(candidate, seasonLabel, clubDisplayName);
    if (!pinCheck.valid) continue;
    if (await titleLikelyExists(candidate)) {
      report.resolved = {
        wikipediaSeasonTitle: candidate,
        source: "candidate_title",
        articleExists: true,
      };
      return report;
    }
  }

  const y = seasonYearToken(seasonLabel);
  const searchQ = `${y} ${clubDisplayName} season`;
  report.searchQueryTried = searchQ;
  try {
    const { fetchJson } = await import("../util/http.js");
    const API = "https://en.wikipedia.org/w/api.php";
    const searchUrl = `${API}?action=query&list=search&srsearch=${encodeURIComponent(
      searchQ,
    )}&srlimit=8&format=json&origin=*`;
    type WikiSearchResponse = {
      query?: { search?: Array<{ title: string }> };
    };
    const search = await fetchJson<WikiSearchResponse>(searchUrl, `club season search`);
    const hits = (search.query?.search ?? []).map((h) => h.title);
    report.searchHits = hits;
    for (const hit of hits) {
      const pinCheck = validateClubSeasonPinTitle(hit, seasonLabel, clubDisplayName);
      if (!pinCheck.valid) continue;
      report.resolved = {
        wikipediaSeasonTitle: hit,
        source: "search",
        articleExists: true,
      };
      return report;
    }
    report.notes = (report.notes ? `${report.notes}; ` : "") + "search hits did not validate";
  } catch (e) {
    report.notes = (report.notes ? `${report.notes}; ` : "") + `search failed: ${e}`;
  }

  report.resolved = undefined;
  return report;
}

/** Map schochastics team label to Wikipedia final-table team cell text. */
export function wikiFinalTableLabelForIdent(
  ident: string,
  byLeagueSeasonMap: Record<
    string,
    {
      wikipediaClubTitle?: string;
      wikipediaFinalTableLabel?: string;
      clubDisplayName?: string;
    }
  >,
): string {
  const row = byLeagueSeasonMap[ident];
  if (row?.wikipediaFinalTableLabel) return row.wikipediaFinalTableLabel;
  if (row?.wikipediaClubTitle) return row.wikipediaClubTitle;
  return stripResultsTeamSuffix(ident);
}

export function normalizeFinalTableTeamKey(label: string): string {
  return accentFold(label)
    .replace(/\[[a-z]\]/gi, " ")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\b(fc|cf|ud|sd|cd|club|de)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}