import type {
  ClubSeasonCatalogueEntry,
  ClubSeasonMemberCcBySa,
} from "./snapshot-types.js";
import type { PlayerMoveRecord, RecognitionRecord } from "@draftballer/data";
import type { CareerInternationalStats } from "../sources/wikidata-career-international.js";
import type { WikidataClubSpell, WikidataFixtureBundle } from "../sources/wikidata-fixture.js";
import { loadWikidataFixture } from "../sources/wikidata-fixture.js";

function normalizeClubLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/\b(fc|cf|afc|sc|ac)\b/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

function seasonEndYear(label: string): number {
  const m = label.match(/(\d{4})[–-](\d{2,4})/);
  if (!m) return 0;
  const start = parseInt(m[1]!, 10);
  if (m[2]!.length === 4) return parseInt(m[2]!, 10);
  const yy = parseInt(m[2]!, 10);
  const century = Math.floor(start / 100) * 100;
  let end = century + yy;
  if (end < start) end += 100;
  return end;
}

function spellCoversSeason(spell: WikidataClubSpell, seasonLabel: string): boolean {
  const seasonEnd = seasonEndYear(seasonLabel);
  const seasonStart = seasonEnd - 1;
  const start = spellStartYear(spell) ?? seasonStart - 5;
  const end = spellEndYear(spell) ?? seasonEnd + 2;
  return start <= seasonEnd && end >= seasonStart;
}

function spellEndYear(spell: WikidataClubSpell): number | undefined {
  if (!spell.end) return undefined;
  const y = parseInt(spell.end.slice(0, 4), 10);
  return Number.isFinite(y) ? y : undefined;
}

function spellStartYear(spell: WikidataClubSpell): number | undefined {
  if (!spell.start) return undefined;
  const y = parseInt(spell.start.slice(0, 4), 10);
  return Number.isFinite(y) ? y : undefined;
}

function clubSeasonMatchesTeam(
  cat: ClubSeasonCatalogueEntry,
  teamLabel: string,
): boolean {
  const n = normalizeClubLabel(teamLabel);
  const display = normalizeClubLabel(cat.clubDisplayName);
  return display.includes(n) || n.includes(display) || display === n;
}

export function buildCareerInternationalRecognition(
  members: ClubSeasonMemberCcBySa[],
  catalogue: ClubSeasonCatalogueEntry[],
  m1LeagueSeasonIds: Set<string>,
  qidByPlayerId: Map<string, string>,
  careerByQid: Map<string, CareerInternationalStats>,
  wikiCareerByQid?: Map<string, { caps?: number; goals?: number; pageUrl: string; revisionId?: number }>,
): RecognitionRecord[] {
  const clubMeta = new Map(
    catalogue
      .filter((c) => c.leagueSeasonId && m1LeagueSeasonIds.has(c.leagueSeasonId))
      .map((c) => [c.clubSeasonId, c]),
  );
  const out: RecognitionRecord[] = [];
  const seen = new Set<string>();
  for (const m of members) {
    const cat = clubMeta.get(m.clubSeasonId);
    if (!cat) continue;
    const qid = qidByPlayerId.get(m.playerId);
    if (!qid) continue;
    const wikidataCareer = careerByQid.get(qid);
    let career = wikidataCareer;
    let sourceSuffix = "Wikidata";
    let wikiSource:
      | { pageUrl: string; revisionId?: number }
      | undefined;
    if (
      (!wikidataCareer || wikidataCareer.caps === undefined) &&
      wikiCareerByQid?.has(qid)
    ) {
      const w = wikiCareerByQid.get(qid)!;
      career = { caps: w.caps, goals: w.goals };
      sourceSuffix = "wikipedia-infobox";
      wikiSource = { pageUrl: w.pageUrl, revisionId: w.revisionId };
    }
    if (!career) continue;
    const key = `${m.clubSeasonId}:${m.playerId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (career.caps !== undefined) {
      out.push({
        recordId: `career-intl-caps:${m.clubSeasonId}:${m.playerId}`,
        playerId: m.playerId,
        clubSeasonId: m.clubSeasonId,
        context: "international",
        seasonLabel: cat.seasonLabel,
        kind: "international-caps",
        detail: `Career senior international caps (${sourceSuffix}, at ${cat.seasonLabel})`,
        numericValue: career.caps,
        outcome: "known",
        source: wikiSource
          ? {
              sourceType: "wikipedia",
              sourceId: `wikipedia:player-infobox:${qid}`,
              pageUrl: wikiSource.pageUrl,
              licence: "CC-BY-SA-4.0",
              revisionId: wikiSource.revisionId,
            }
          : {
              sourceType: "wikidata",
              sourceId: `wikidata:${qid}:national-P54`,
              licence: "CC0",
            },
      });
    }
    if (career.goals !== undefined) {
      out.push({
        recordId: `career-intl-goals:${m.clubSeasonId}:${m.playerId}`,
        playerId: m.playerId,
        clubSeasonId: m.clubSeasonId,
        context: "international",
        seasonLabel: cat.seasonLabel,
        kind: "international-goals",
        detail: `Career senior international goals (${sourceSuffix}, at ${cat.seasonLabel})`,
        numericValue: career.goals,
        outcome: "known",
        source: wikiSource
          ? {
              sourceType: "wikipedia",
              sourceId: `wikipedia:player-infobox:${qid}`,
              pageUrl: wikiSource.pageUrl,
              licence: "CC-BY-SA-4.0",
              revisionId: wikiSource.revisionId,
            }
          : {
              sourceType: "wikidata",
              sourceId: `wikidata:${qid}:national-P54`,
              licence: "CC0",
            },
      });
    }
  }
  return out;
}

export function wikiCareerMapFromFixture(fixture?: WikidataFixtureBundle): Map<
  string,
  { caps?: number; goals?: number; pageUrl: string; revisionId?: number }
> {
  const f = fixture ?? loadWikidataFixture();
  const map = new Map<string, { caps?: number; goals?: number; pageUrl: string; revisionId?: number }>();
  if (!f?.careerInternationalWikipediaByQid) return map;
  for (const [qid, row] of Object.entries(f.careerInternationalWikipediaByQid)) {
    if (row.caps !== undefined || row.goals !== undefined) {
      map.set(qid, {
        caps: row.caps,
        goals: row.goals,
        pageUrl: row.pageUrl,
        revisionId: row.revisionId,
      });
    }
  }
  return map;
}

export function inferMovesFromWikidataP54(
  members: ClubSeasonMemberCcBySa[],
  catalogue: ClubSeasonCatalogueEntry[],
  m1LeagueSeasonIds: Set<string>,
  qidByPlayerId: Map<string, string>,
  spellsByQid: Map<string, WikidataClubSpell[]>,
  clubSeasonQidById?: Record<string, string>,
): PlayerMoveRecord[] {
  const m1ClubSeasons = catalogue.filter(
    (c) => c.leagueSeasonId && m1LeagueSeasonIds.has(c.leagueSeasonId),
  );
  const clubMeta = new Map(m1ClubSeasons.map((c) => [c.clubSeasonId, c]));
  const fixtureMap = clubSeasonQidById ?? loadWikidataFixture()?.clubSeasonQidByClubSeasonId ?? {};
  const qidToClubSeasonIds = new Map<string, string[]>();
  for (const [clubSeasonId, teamQid] of Object.entries(fixtureMap)) {
    if (!clubMeta.has(clubSeasonId) || !teamQid) continue;
    const list = qidToClubSeasonIds.get(teamQid) ?? [];
    list.push(clubSeasonId);
    qidToClubSeasonIds.set(teamQid, list);
  }

  const pickClubSeasonForSpell = (
    spell: WikidataClubSpell,
    playerClubSeasonIds: string[],
  ): string | undefined => {
    if (spell.teamQid) {
      const teamClubSeasons = qidToClubSeasonIds.get(spell.teamQid) ?? [];
      return playerClubSeasonIds.find((id) => {
        const cat = clubMeta.get(id);
        if (!cat || !teamClubSeasons.includes(id)) return false;
        return spellCoversSeason(spell, cat.seasonLabel);
      });
    }
    return playerClubSeasonIds.find((id) => {
      const cat = clubMeta.get(id)!;
      return (
        clubSeasonMatchesTeam(cat, spell.teamLabel) && spellCoversSeason(spell, cat.seasonLabel)
      );
    });
  };
  const memberSeasonsByPlayer = new Map<string, string[]>();
  for (const m of members) {
    if (!clubMeta.has(m.clubSeasonId)) continue;
    const list = memberSeasonsByPlayer.get(m.playerId) ?? [];
    if (!list.includes(m.clubSeasonId)) list.push(m.clubSeasonId);
    memberSeasonsByPlayer.set(m.playerId, list);
  }

  const moves: PlayerMoveRecord[] = [];
  for (const [playerId, clubSeasonIds] of memberSeasonsByPlayer) {
    const qid = qidByPlayerId.get(playerId);
    if (!qid) continue;
    const spells = spellsByQid.get(qid);
    if (!spells?.length) continue;
    const sortedSpells = [...spells].sort(
      (a, b) => (spellStartYear(a) ?? 0) - (spellStartYear(b) ?? 0),
    );
    for (let i = 1; i < sortedSpells.length; i++) {
      const fromSpell = sortedSpells[i - 1]!;
      const toSpell = sortedSpells[i]!;
      if (
        fromSpell.teamQid &&
        toSpell.teamQid &&
        fromSpell.teamQid === toSpell.teamQid
      ) {
        continue;
      }
      if (
        !fromSpell.teamQid &&
        !toSpell.teamQid &&
        normalizeClubLabel(fromSpell.teamLabel) === normalizeClubLabel(toSpell.teamLabel)
      ) {
        continue;
      }
      const fromCs = pickClubSeasonForSpell(fromSpell, clubSeasonIds);
      const toCs = pickClubSeasonForSpell(toSpell, clubSeasonIds);
      if (!fromCs || !toCs || fromCs === toCs) continue;
      const from = clubMeta.get(fromCs)!;
      const to = clubMeta.get(toCs)!;
      moves.push({
        moveId: `move:p54:${playerId}:${fromCs}->${toCs}`,
        playerId,
        fromClubSeasonId: fromCs,
        toClubSeasonId: toCs,
        fromLeagueId: from.leagueId,
        toLeagueId: to.leagueId,
        seasonLabel: to.seasonLabel,
        inferredFrom: "wikidata-p54",
        source: {
          sourceType: "wikidata",
          sourceId: `wikidata:${qid}:club-P54`,
          licence: "CC0",
        },
      });
    }
  }
  return moves;
}

export function mergePlayerMoves(
  squadMoves: PlayerMoveRecord[],
  wikidataMoves: PlayerMoveRecord[],
): PlayerMoveRecord[] {
  const key = (m: PlayerMoveRecord) =>
    `${m.playerId}|${m.fromClubSeasonId ?? ""}|${m.toClubSeasonId ?? ""}|${m.seasonLabel}`;
  const seen = new Set(squadMoves.map(key));
  const out = [...squadMoves];
  for (const m of wikidataMoves) {
    const k = key(m);
    if (seen.has(k)) continue;
    seen.add(k);
    if (out.some((x) => x.moveId === m.moveId)) continue;
    out.push(m);
  }
  return out;
}