import fs from "node:fs";
import path from "node:path";
import type {
  ClubSeasonCatalogueEntry,
  ClubSeasonMemberCcBySa,
  InternationalSquadMember,
} from "./snapshot-types.js";
import type {
  EuropeanClubFixture,
  InternationalTournamentResult,
  PlayerMoveRecord,
  RecognitionRecord,
} from "@draftballer/data";
import { playerIdFromWikiTitle } from "../util/player-id.js";
import { draftballerRoot } from "../config/paths.js";
import { readPinnedWikipediaParse } from "../sources/wikipedia.js";
import {
  countBallonDorMenTableRows,
  extractBallonDorPlacings,
  extractClubSeasonTrophyOutcomes,
  extractLaLigaLfpTeamOfSeason,
  extractPfaPremierLeagueTeamOfSeason,
  extractSerieATeamOfSeasonFromLeaguePage,
} from "../sources/recognition-wikipedia.js";
import { loadM1Coverage2Config } from "../config/m1-coverage-2.js";
import { loadM1CoverageConfig } from "../config/m1-coverage.js";

function sourceWikipedia(pinId: string, meta: { pageUrl: string; revisionId?: number }) {
  return {
    sourceType: "wikipedia" as const,
    sourceId: `wikipedia:${pinId}`,
    pageUrl: meta.pageUrl,
    licence: "CC-BY-SA-4.0" as const,
    revisionId: meta.revisionId,
  };
}

function sourceOpenFootball(tournamentId: string) {
  return {
    sourceType: "openfootball" as const,
    sourceId: `openfootball:worldcup:${tournamentId}`,
    licence: "CC0" as const,
  };
}

export function loadEuropeanClubFixturesFixture(root = draftballerRoot()): EuropeanClubFixture[] {
  const p = path.join(root, "data/fixtures/european-club/m1-scope.json");
  if (!fs.existsSync(p)) return [];
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as { fixtures?: EuropeanClubFixture[] };
  return raw.fixtures ?? [];
}

export function buildRecognitionRecords(
  _members: ClubSeasonMemberCcBySa[],
  catalogue: ClubSeasonCatalogueEntry[],
  m1LeagueSeasonIds: Set<string>,
): RecognitionRecord[] {
  const m1c2 = loadM1Coverage2Config();
  const out: RecognitionRecord[] = [];
  const clubSeasonIds = new Set(
    catalogue
      .filter((c) => c.leagueSeasonId && m1LeagueSeasonIds.has(c.leagueSeasonId))
      .map((c) => c.clubSeasonId),
  );

  for (const clubSeasonId of clubSeasonIds) {
    const pin = readPinnedWikipediaParse(clubSeasonId);
    if (!pin) continue;
    const trophies = extractClubSeasonTrophyOutcomes(pin.html);
    const cat = catalogue.find((c) => c.clubSeasonId === clubSeasonId);
    for (const t of trophies) {
      out.push({
        recordId: `trophy:${clubSeasonId}:${t.competitionLabel.replace(/\s+/g, "-").slice(0, 40)}`,
        context: "club",
        clubSeasonId,
        seasonLabel: cat?.seasonLabel,
        kind: "trophy",
        detail: `${t.competitionLabel} (${t.outcome})`,
        outcome: t.outcome === "unknown" ? "unknown" : "known",
        source: sourceWikipedia(clubSeasonId, pin.meta),
      });
    }
  }

  if (m1c2?.awardWikipediaPages) {
    for (const award of m1c2.awardWikipediaPages) {
      const pin = readPinnedWikipediaParse(award.pinId);
      if (!pin) continue;
      if (award.awardKind === "ballon-dor") {
        const awardYear = award.ballonAwardYear ?? award.seasonEndYear!;
        const placings = extractBallonDorPlacings(pin.html);
        for (const row of placings) {
          const playerId = playerIdFromWikiTitle(row.wikipediaPlayerTitle, row.playerLabel);
          out.push({
            recordId: `ballon:${awardYear}:${row.rank}:${playerId}`,
            playerId,
            context: "club",
            seasonLabel: String(awardYear),
            kind: "ballon-dor",
            detail: `Ballon d'Or ${awardYear} place ${row.rank}`,
            numericValue: row.rank,
            outcome: "known",
            source: sourceWikipedia(award.pinId, pin.meta),
          });
        }
      }
      if (award.awardKind === "team-of-season" && award.teamOfSeasonParse) {
        let members: ReturnType<typeof extractPfaPremierLeagueTeamOfSeason> = [];
        const p = award.teamOfSeasonParse;
        if (p.style === "pfa-decade") {
          members = extractPfaPremierLeagueTeamOfSeason(pin.html, p.seasonHeading);
        } else if (p.style === "la-liga-league-page") {
          members = extractLaLigaLfpTeamOfSeason(pin.html);
        } else if (p.style === "serie-a-league-page") {
          members = extractSerieATeamOfSeasonFromLeaguePage(pin.html);
        }
        for (const m of members) {
          const playerId = playerIdFromWikiTitle(m.wikipediaPlayerTitle, m.playerLabel);
          out.push({
            recordId: `tos:${award.leagueSeasonId}:${playerId}`,
            playerId,
            context: "club",
            seasonLabel: award.leagueSeasonId,
            kind: "team-of-season",
            detail: `Team of the season ${award.leagueSeasonId}: ${m.playerLabel}`,
            outcome: "known",
            source: sourceWikipedia(award.pinId, pin.meta),
          });
        }
      }
    }
  }

  return out;
}

export function attachInternationalRecognition(
  records: RecognitionRecord[],
  squads: InternationalSquadMember[],
  m1TournamentIds: Set<string>,
): RecognitionRecord[] {
  const out = [...records];
  for (const s of squads) {
    if (!m1TournamentIds.has(s.tournamentId)) continue;
    if (s.licence === "CC0" && "capsAtTournament" in s && s.capsAtTournament !== undefined) {
      out.push({
        recordId: `intl-caps:${s.tournamentId}:${s.playerId}`,
        playerId: s.playerId,
        context: "international",
        kind: "international-caps",
        detail: `Caps at ${s.tournamentId}`,
        numericValue: s.capsAtTournament,
        outcome: "known",
        source: sourceOpenFootball(s.tournamentId),
      });
    }
    if (
      s.licence === "CC-BY-SA-4.0" &&
      "capsAtTournament" in s &&
      typeof s.capsAtTournament === "number"
    ) {
      out.push({
        recordId: `intl-caps:${s.tournamentId}:${s.playerId}`,
        playerId: s.playerId,
        context: "international",
        kind: "international-caps",
        detail: `Caps at ${s.tournamentId}`,
        numericValue: s.capsAtTournament,
        outcome: "known",
        source: {
          sourceType: "wikipedia",
          sourceId: `wikipedia:international-squads:${s.tournamentId}`,
          pageUrl: s.wikipediaPageUrl,
          licence: "CC-BY-SA-4.0",
        },
      });
    }
    if (s.licence === "CC-BY-SA-4.0" && "internationalGoals" in s && s.internationalGoals !== undefined) {
      out.push({
        recordId: `intl-goals:${s.tournamentId}:${s.playerId}`,
        playerId: s.playerId,
        context: "international",
        kind: "international-goals",
        detail: `Goals at ${s.tournamentId}`,
        numericValue: s.internationalGoals,
        outcome: "known",
        source: {
          sourceType: "wikipedia",
          sourceId: `wikipedia:international-squads:${s.tournamentId}`,
          pageUrl: s.wikipediaPageUrl,
          licence: "CC-BY-SA-4.0",
        },
      });
    }
  }
  return out;
}

export function inferPlayerMoves(
  members: ClubSeasonMemberCcBySa[],
  catalogue: ClubSeasonCatalogueEntry[],
  m1LeagueSeasonIds: Set<string>,
): PlayerMoveRecord[] {
  const m1ClubSeasons = catalogue.filter(
    (c) => c.leagueSeasonId && m1LeagueSeasonIds.has(c.leagueSeasonId),
  );
  const seasonOrder = (label: string) => {
    const m = label.match(/(\d{4})[–-](\d{2,4})/);
    if (!m) return 0;
    const end = m[2]!.length === 2 ? 2000 + parseInt(m[2]!, 10) : parseInt(m[2]!, 10);
    return end;
  };
  const clubMeta = new Map(m1ClubSeasons.map((c) => [c.clubSeasonId, c]));
  const byPlayer = new Map<string, ClubSeasonMemberCcBySa[]>();
  for (const m of members) {
    if (!clubMeta.has(m.clubSeasonId)) continue;
    const list = byPlayer.get(m.playerId) ?? [];
    list.push(m);
    byPlayer.set(m.playerId, list);
  }
  const moves: PlayerMoveRecord[] = [];
  for (const [playerId, rows] of byPlayer) {
    const uniq = [...new Map(rows.map((r) => [r.clubSeasonId, r])).values()];
    uniq.sort(
      (a, b) =>
        seasonOrder(clubMeta.get(a.clubSeasonId)!.seasonLabel) -
        seasonOrder(clubMeta.get(b.clubSeasonId)!.seasonLabel),
    );
    for (let i = 1; i < uniq.length; i++) {
      const from = clubMeta.get(uniq[i - 1]!.clubSeasonId)!;
      const to = clubMeta.get(uniq[i]!.clubSeasonId)!;
      const clubKey = (id: string) => id.replace(/-\d{4}-\d{2}$/, "");
      if (clubKey(from.clubSeasonId) === clubKey(to.clubSeasonId)) continue;
      if (from.clubSeasonId === to.clubSeasonId) continue;
      moves.push({
        moveId: `move:${playerId}:${from.clubSeasonId}->${to.clubSeasonId}`,
        playerId,
        fromClubSeasonId: from.clubSeasonId,
        toClubSeasonId: to.clubSeasonId,
        fromLeagueId: from.leagueId,
        toLeagueId: to.leagueId,
        seasonLabel: to.seasonLabel,
        inferredFrom: "squad-membership",
        source: {
          sourceType: "curated",
          sourceId: "m1-coverage-2:squad-membership-inference",
          licence: "CC0",
        },
      });
    }
  }
  return moves;
}

export function m1LeagueSeasonIdSet(root = draftballerRoot()): Set<string> {
  const cfg = loadM1CoverageConfig(root);
  return new Set(cfg?.leagueSeasons.map((ls) => ls.leagueSeasonId) ?? []);
}

export function m1TournamentIdSet(root = draftballerRoot()): Set<string> {
  const cfg = loadM1Coverage2Config(root);
  if (!cfg) return new Set();
  return new Set([
    ...cfg.internationalTournaments.map((t) => t.tournamentId),
    ...cfg.wikipediaInternationalPages.map((p) => p.tournamentId),
  ]);
}

export function buildTournamentResults(
  existing: InternationalTournamentResult[],
): InternationalTournamentResult[] {
  return existing;
}