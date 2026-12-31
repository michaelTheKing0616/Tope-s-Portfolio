import type {
  ClubSeasonCatalogueEntry,
  ClubSeasonMemberCcBySa,
} from "./snapshot-types.js";
import type { PlayerMoveRecord, RecognitionRecord } from "@draftballer/data";
import type { CareerInternationalStats } from "../sources/wikidata-career-international.js";
import type { WikidataClubSpell } from "../sources/wikidata-fixture.js";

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
  const end = m[2]!.length === 2 ? 2000 + parseInt(m[2]!, 10) : parseInt(m[2]!, 10);
  return end;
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
    const career = careerByQid.get(qid);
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
        detail: `Career senior international caps (Wikidata, at ${cat.seasonLabel})`,
        numericValue: career.caps,
        outcome: "known",
        source: {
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
        detail: `Career senior international goals (Wikidata, at ${cat.seasonLabel})`,
        numericValue: career.goals,
        outcome: "known",
        source: {
          sourceType: "wikidata",
          sourceId: `wikidata:${qid}:national-P54`,
          licence: "CC0",
        },
      });
    }
  }
  return out;
}

export function inferMovesFromWikidataP54(
  members: ClubSeasonMemberCcBySa[],
  catalogue: ClubSeasonCatalogueEntry[],
  m1LeagueSeasonIds: Set<string>,
  qidByPlayerId: Map<string, string>,
  spellsByQid: Map<string, WikidataClubSpell[]>,
): PlayerMoveRecord[] {
  const m1ClubSeasons = catalogue.filter(
    (c) => c.leagueSeasonId && m1LeagueSeasonIds.has(c.leagueSeasonId),
  );
  const clubMeta = new Map(m1ClubSeasons.map((c) => [c.clubSeasonId, c]));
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
      if (normalizeClubLabel(fromSpell.teamLabel) === normalizeClubLabel(toSpell.teamLabel)) {
        continue;
      }
      const transitionYear = spellEndYear(fromSpell) ?? spellStartYear(toSpell);
      if (!transitionYear) continue;
      const fromCs = clubSeasonIds.find((id) => {
        const cat = clubMeta.get(id)!;
        return (
          clubSeasonMatchesTeam(cat, fromSpell.teamLabel) &&
          Math.abs(seasonEndYear(cat.seasonLabel) - transitionYear) <= 1
        );
      });
      const toCs = clubSeasonIds.find((id) => {
        const cat = clubMeta.get(id)!;
        return (
          clubSeasonMatchesTeam(cat, toSpell.teamLabel) &&
          Math.abs(seasonEndYear(cat.seasonLabel) - transitionYear) <= 1
        );
      });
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