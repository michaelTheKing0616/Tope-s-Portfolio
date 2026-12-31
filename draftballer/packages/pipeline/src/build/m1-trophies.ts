import fs from "node:fs";
import path from "node:path";
import type { ClubSeasonCatalogueEntry, ClubSeasonMemberCcBySa } from "./snapshot-types.js";
import type { RecognitionRecord } from "@draftballer/data";
import { draftballerRoot } from "../config/paths.js";
import { loadM1CoverageConfig } from "../config/m1-coverage.js";
import {
  computeStandings,
  loadLeagueResultsFixture,
  pointsRuleForLeague,
} from "../sources/league-results.js";
import { readPinnedWikipediaParse } from "../sources/wikipedia.js";
import { extractCupFinalWinnerFromWikipedia } from "../sources/recognition-wikipedia.js";

function seasonEndYear(label: string): number {
  const m = label.match(/(\d{4})[–-](\d{2,4})/);
  if (!m) return 0;
  const end = m[2]!.length === 2 ? 2000 + parseInt(m[2]!, 10) : parseInt(m[2]!, 10);
  return end;
}

function loadResultsClubMap(root: string): Record<
  string,
  Record<
    string,
    {
      clubSeasonId?: string;
      wikipediaClubTitle?: string;
      clubDisplayName?: string;
      wikipediaFinalTableLabel?: string;
    }
  >
> | null {
  const p = path.join(root, "data/curated/m1-results-club-map.json");
  if (!fs.existsSync(p)) return null;
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as {
    byLeagueSeason?: Record<
      string,
      Record<string, { clubSeasonId?: string; wikipediaClubTitle?: string; clubDisplayName?: string }>
    >;
  };
  return raw.byLeagueSeason ?? null;
}

function resolveClubSeasonId(
  leagueSeasonId: string,
  winnerLabel: string,
  catalogue: ClubSeasonCatalogueEntry[],
  clubMap: ReturnType<typeof loadResultsClubMap>,
  winnerWikipediaTitle?: string,
): string | undefined {
  const bucket = clubMap?.[leagueSeasonId];
  if (bucket) {
    const norm = winnerLabel.toLowerCase();
    const wikiNorm = winnerWikipediaTitle?.toLowerCase();
    for (const row of Object.values(bucket)) {
      if (!row.clubSeasonId) continue;
      const names = [row.clubDisplayName, row.wikipediaClubTitle, row.wikipediaFinalTableLabel].filter(
        Boolean,
      ) as string[];
      if (
        wikiNorm &&
        names.some((n) => n.toLowerCase() === wikiNorm || wikiNorm.startsWith(n.toLowerCase()))
      ) {
        return row.clubSeasonId;
      }
      if (names.some((n) => n.toLowerCase() === norm || norm === n.toLowerCase())) {
        return row.clubSeasonId;
      }
    }
  }
  if (winnerWikipediaTitle) {
    const slug = winnerWikipediaTitle.toLowerCase().replace(/\s+/g, "-").replace(/\.f\.c\./g, "");
    const bySlug = catalogue.find(
      (c) =>
        c.leagueSeasonId === leagueSeasonId &&
        c.clubSeasonId.includes(slug.replace(/[^a-z0-9-]/g, "").slice(0, 24)),
    );
    if (bySlug) return bySlug.clubSeasonId;
  }
  return catalogue.find(
    (c) =>
      c.leagueSeasonId === leagueSeasonId &&
      c.clubDisplayName.toLowerCase() === winnerLabel.toLowerCase(),
  )?.clubSeasonId;
}

function standingsWinnerIdent(leagueSeasonId: string, leagueId: string, seasonLabel: string) {
  const bundle = loadLeagueResultsFixture(leagueSeasonId);
  if (!bundle?.matches.length) return undefined;
  const standings = computeStandings(
    bundle.matches,
    pointsRuleForLeague(leagueId, seasonEndYear(seasonLabel)),
  );
  standings.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    return b.goalsFor - a.goalsFor;
  });
  return standings[0]?.teamIdent;
}

export type M1CupFinalPin = {
  competitionLabel: string;
  pinId: string;
  leagueSeasonId: string;
};

export function loadM1CupFinalPins(root = draftballerRoot()): M1CupFinalPin[] {
  const p = path.join(root, "data/curated/m1-cup-finals.json");
  if (!fs.existsSync(p)) return [];
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as { finals?: M1CupFinalPin[] };
  return raw.finals ?? [];
}

export function buildM1TrophyRecognition(
  catalogue: ClubSeasonCatalogueEntry[],
  members: ClubSeasonMemberCcBySa[],
  m1LeagueSeasonIds: Set<string>,
): RecognitionRecord[] {
  const root = draftballerRoot();
  const m1 = loadM1CoverageConfig(root);
  const clubMap = loadResultsClubMap(root);
  const out: RecognitionRecord[] = [];
  const membersByClub = new Map<string, ClubSeasonMemberCcBySa[]>();
  for (const m of members) {
    const list = membersByClub.get(m.clubSeasonId) ?? [];
    list.push(m);
    membersByClub.set(m.clubSeasonId, list);
  }

  if (m1) {
    for (const ls of m1.leagueSeasons) {
      if (!m1LeagueSeasonIds.has(ls.leagueSeasonId)) continue;
      const winnerIdent = standingsWinnerIdent(ls.leagueSeasonId, ls.leagueId, ls.seasonLabel);
      const winnerClubSeasonId = winnerIdent
        ? clubMap?.[ls.leagueSeasonId]?.[winnerIdent]?.clubSeasonId
        : undefined;
      if (!winnerClubSeasonId) continue;
      const leaguePin = readPinnedWikipediaParse(ls.leagueSeasonId);
      out.push({
        recordId: `trophy:league-champion:${ls.leagueSeasonId}:${winnerClubSeasonId}`,
        context: "club",
        clubSeasonId: winnerClubSeasonId,
        seasonLabel: ls.seasonLabel,
        kind: "trophy",
        detail: `League champion ${ls.leagueSeasonId} (final table position 1)`,
        outcome: "known",
        source: leaguePin
          ? {
              sourceType: "wikipedia",
              sourceId: `wikipedia:${ls.leagueSeasonId}`,
              pageUrl: leaguePin.meta.pageUrl,
              licence: "CC-BY-SA-4.0",
              revisionId: leaguePin.meta.revisionId,
            }
          : {
              sourceType: "curated",
              sourceId: `schochastics:league-results:${ls.leagueSeasonId}`,
              licence: "ODC-BY",
            },
      });
      for (const m of membersByClub.get(winnerClubSeasonId) ?? []) {
        if ((m.appearances ?? 0) < 1) continue;
        out.push({
          recordId: `trophy:league-champion-player:${ls.leagueSeasonId}:${m.playerId}`,
          playerId: m.playerId,
          context: "club",
          clubSeasonId: winnerClubSeasonId,
          seasonLabel: ls.seasonLabel,
          kind: "trophy",
          detail: `League champion ${ls.leagueSeasonId} (≥1 league appearance)`,
          outcome: "known",
          source: leaguePin
            ? {
                sourceType: "wikipedia",
                sourceId: `wikipedia:${ls.leagueSeasonId}`,
                pageUrl: leaguePin.meta.pageUrl,
                licence: "CC-BY-SA-4.0",
                revisionId: leaguePin.meta.revisionId,
              }
            : {
                sourceType: "curated",
                sourceId: `schochastics:league-results:${ls.leagueSeasonId}`,
                licence: "ODC-BY",
              },
        });
      }
    }
  }

  for (const fin of loadM1CupFinalPins(root)) {
    if (!m1LeagueSeasonIds.has(fin.leagueSeasonId)) continue;
    const pin = readPinnedWikipediaParse(fin.pinId);
    if (!pin) continue;
    const parsed = extractCupFinalWinnerFromWikipedia(pin.html);
    if (!parsed.winnerClubLabel) continue;
    const winnerClubSeasonId = resolveClubSeasonId(
      fin.leagueSeasonId,
      parsed.winnerClubLabel,
      catalogue,
      clubMap,
      parsed.winnerWikipediaTitle,
    );
    if (!winnerClubSeasonId) continue;
    out.push({
      recordId: `trophy:${fin.pinId}:club`,
      context: "club",
      clubSeasonId: winnerClubSeasonId,
      seasonLabel: fin.leagueSeasonId,
      kind: "trophy",
      detail: `${fin.competitionLabel} winner (${parsed.winnerClubLabel})`,
      outcome: "known",
      source: {
        sourceType: "wikipedia",
        sourceId: `wikipedia:${fin.pinId}`,
        pageUrl: pin.meta.pageUrl,
        licence: "CC-BY-SA-4.0",
        revisionId: pin.meta.revisionId,
      },
    });
    for (const m of membersByClub.get(winnerClubSeasonId) ?? []) {
      if ((m.appearances ?? 0) < 1) continue;
      out.push({
        recordId: `trophy:${fin.pinId}:player:${m.playerId}`,
        playerId: m.playerId,
        context: "club",
        clubSeasonId: winnerClubSeasonId,
        seasonLabel: fin.leagueSeasonId,
        kind: "trophy",
        detail: `${fin.competitionLabel} winner (≥1 league appearance)`,
        outcome: "known",
        source: {
          sourceType: "wikipedia",
          sourceId: `wikipedia:${fin.pinId}`,
          pageUrl: pin.meta.pageUrl,
          licence: "CC-BY-SA-4.0",
          revisionId: pin.meta.revisionId,
        },
      });
    }
  }

  return out;
}