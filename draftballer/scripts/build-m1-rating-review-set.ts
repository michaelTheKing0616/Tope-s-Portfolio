/**
 * Curate ~300 players with complete M1 rating inputs.
 */
import fs from "node:fs";
import path from "node:path";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { m1LeagueSeasonIdSet } from "../packages/pipeline/src/build/m1-coverage-2-assemble.js";

const root = draftballerRoot();
const snapId = process.env.DRAFTBALLER_SNAPSHOT_ID ?? "v1-m1-coverage-1-2026-12-29";
const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
const m1Leagues = m1LeagueSeasonIdSet(root);

const catalogueByClub = new Map(bundle.clubSeasonCatalogue.map((c) => [c.clubSeasonId, c]));
const recognitionByPlayer = new Map<string, number>();
for (const r of bundle.recognitionRecords ?? []) {
  if (r.playerId) {
    recognitionByPlayer.set(r.playerId, (recognitionByPlayer.get(r.playerId) ?? 0) + 1);
  }
}
const intlByPlayer = new Map(
  bundle.playerInternationalContext.map((i) => [i.playerId, i]),
);

type Candidate = {
  playerId: string;
  displayName: string;
  clubSeasonId: string;
  leagueId: string;
  seasonLabel: string;
  positionBucket: string;
  eraBucket: string;
  score: number;
  reason: string;
};

const candidates: Candidate[] = [];
for (const m of bundle.clubSeasonMembersCcBySa) {
  const cat = catalogueByClub.get(m.clubSeasonId);
  if (!cat?.leagueSeasonId || !m1Leagues.has(cat.leagueSeasonId)) continue;
  if (cat.coverage && !cat.coverage.eligible) continue;
  const hasApps = m.appearances !== undefined && m.ageAtSeasonStart !== undefined;
  const hasGoals = m.goals !== undefined;
  const rec = (recognitionByPlayer.get(m.playerId) ?? 0) > 0;
  const intl = intlByPlayer.has(m.playerId);
  if (!hasApps) continue;
  const score =
    (hasGoals ? 1 : 0) +
    (rec ? 2 : 0) +
    (intl ? 1 : 0) +
    (m.starts !== undefined ? 1 : 0) +
    Math.min((m.appearances ?? 0) / 30, 1);
  const endYear = parseInt(cat.seasonLabel.split("–")[1]!.replace(/^(\d{2})$/, "20$1"), 10);
  const eraBucket = endYear < 2005 ? "1990s" : endYear < 2015 ? "2000s-early-2010s" : "2010s-late";
  const pos = (m.positions[0] ?? "unknown").toUpperCase();
  const positionBucket = /GK|Goal/.test(pos)
    ? "GK"
    : /DF|Def/.test(pos)
      ? "DEF"
      : /FW|For|Stri/.test(pos)
        ? "FWD"
        : "MID";
  let reason = "Eligible club-season with apps, age, and position";
  if (rec) reason += "; recognition on file";
  if (intl) reason += "; international context";
  if ((m.appearances ?? 0) >= 25) reason += "; high appearances";
  candidates.push({
    playerId: m.playerId,
    displayName: m.displayName,
    clubSeasonId: m.clubSeasonId,
    leagueId: cat.leagueId,
    seasonLabel: cat.seasonLabel,
    positionBucket,
    eraBucket,
    score,
    reason,
  });
}

candidates.sort((a, b) => b.score - a.score);

const MIN_BY_LEAGUE: Record<string, number> = {
  "eng-premier-league": 35,
  "it-serie-a": 30,
  "esp-la-liga": 25,
};
const MIN_BY_POSITION = 40;
const MIN_WITH_INTL = 45;

function pickBalanced(max: number): typeof candidates {
  const picked: Candidate[] = [];
  const counts = new Map<string, number>();
  const key = (c: Candidate) => `${c.positionBucket}|${c.leagueId}|${c.eraBucket}`;
  const cap = Math.ceil(max / 12);
  const hasPicked = (c: Candidate) =>
    picked.some((p) => p.playerId === c.playerId && p.seasonLabel === c.seasonLabel);

  const tryPick = (c: Candidate) => {
    if (picked.length >= max) return false;
    if (hasPicked(c)) return false;
    const k = key(c);
    if ((counts.get(k) ?? 0) >= cap) return false;
    picked.push(c);
    counts.set(k, (counts.get(k) ?? 0) + 1);
    return true;
  };

  const leagueCount = (leagueId: string) =>
    picked.filter((p) => p.leagueId === leagueId).length;
  const posCount = (bucket: string) =>
    picked.filter((p) => p.positionBucket === bucket).length;
  const intlCount = () =>
    picked.filter((p) => intlByPlayer.has(p.playerId)).length;

  for (const c of candidates) {
    if (picked.length >= max) break;
    for (const [leagueId, min] of Object.entries(MIN_BY_LEAGUE)) {
      if (c.leagueId === leagueId && leagueCount(leagueId) < min) {
        tryPick(c);
        break;
      }
    }
  }
  for (const bucket of ["GK", "DEF", "MID", "FWD"]) {
    for (const c of candidates) {
      if (posCount(bucket) >= MIN_BY_POSITION) break;
      if (c.positionBucket === bucket) tryPick(c);
    }
  }
  for (const c of candidates) {
    if (intlCount() >= MIN_WITH_INTL) break;
    if (intlByPlayer.has(c.playerId)) tryPick(c);
  }
  for (const c of candidates) {
    if (picked.length >= max) break;
    tryPick(c);
  }
  for (const c of candidates) {
    if (picked.length >= max) break;
    if (hasPicked(c)) continue;
    picked.push(c);
  }
  return picked;
}

const review = pickBalanced(300);
const out = {
  schemaVersion: 1,
  snapshotId: snapId,
  targetSize: 300,
  players: review.map((r) => ({
    playerId: r.playerId,
    displayName: r.displayName,
    clubSeasonId: r.clubSeasonId,
    leagueId: r.leagueId,
    seasonLabel: r.seasonLabel,
    positionBucket: r.positionBucket,
    eraBucket: r.eraBucket,
    reason: r.reason,
  })),
};
const dest = path.join(root, "data/curated/m1-rating-review-set.json");
fs.writeFileSync(dest, `${JSON.stringify(out, null, 2)}\n`);
console.log("Wrote", review.length, "players to", dest);