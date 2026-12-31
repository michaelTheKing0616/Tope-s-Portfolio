import fs from "node:fs";
import path from "node:path";
import type { SnapshotBundle } from "@draftballer/data";
import {
  computeStandings,
  loadLeagueResultsFixture,
  pointsRuleForLeague,
} from "./league-results-io.js";
import {
  M1B_RATING_VERSION,
  CALIBRATION_LABEL,
} from "./constants.js";
import { ageFactorAtSeason, AGE_CURVE_REFERENCE } from "./age-curve.js";
import { playerConfidence } from "./confidence.js";
import {
  applyLeagueAdjustmentToOvr,
  baselineShift,
  scalingFactor,
  withinLeagueZToOvr,
} from "./league-bridging.js";
import { computeLeagueStrengthIndices, loadEuropeanM1Fixtures } from "./lsi.js";
import { coarseFromMemberPositions, positionBucket8 } from "./position-bucket.js";
import { rawContributionScore } from "./position-models.js";
import { memberLeagueStats } from "./member-league-stats.js";
import { inferPlayingTime } from "./playing-time.js";
import { declusterSquadOvrs } from "./squad-spread.js";
import {
  applyRecognitionToOvr,
  recognitionBonusForClubSeason,
} from "./recognition.js";
import { bandFromOvr, computeSpreadReport, type SpreadReport } from "./spread-bands.js";
import { computeTeamEloFromMatches, leagueMedianElo } from "./team-strength.js";
import type {
  ClubPlayerSeasonRating,
  LeagueSeasonStrengthIndex,
  SourceRef,
  TeamSeasonStrength,
} from "./types.js";

export type M1bRatingPoolCatalogue = {
  schemaVersion: 1;
  snapshotId: string;
  reviewedAt: string;
  leagueSeasonIds: string[];
  clubSeasons: Array<{
    clubSeasonId: string;
    leagueSeasonId: string;
    appearanceCoverageRate: number;
    inM1bRatingPool: boolean;
  }>;
};

export type M1bRatingBundle = {
  schemaVersion: 1;
  ratingVersion: string;
  snapshotId: string;
  calibrationLabel: string;
  generatedAt: string;
  teamStrength: TeamSeasonStrength[];
  leagueStrength: LeagueSeasonStrengthIndex[];
  ratings: ClubPlayerSeasonRating[];
  spread: SpreadReport;
};

function eraBucket(seasonLabel: string): string {
  const m = seasonLabel.match(/(\d{4})/);
  const y = m ? parseInt(m[1]!, 10) : 2010;
  if (y < 2000) return "1990s";
  if (y < 2010) return "2000s";
  if (y < 2015) return "early-2010s";
  return "late-2010s";
}

function seasonEndYear(seasonLabel: string): number {
  const parts = seasonLabel.match(/(\d{4})[–-](\d{2,4})/);
  if (!parts) return 2019;
  const startY = parseInt(parts[1]!, 10);
  if (parts[2]!.length === 4) return parseInt(parts[2]!, 10);
  const yy = parseInt(parts[2]!, 10);
  let end = Math.floor(startY / 100) * 100 + yy;
  if (end < startY) end += 100;
  return end;
}

function zScores(values: number[]): { mean: number; std: number; z: number[] } {
  const mean = values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1);
  const variance =
    values.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(values.length, 1);
  const std = Math.sqrt(variance) || 1;
  return { mean, std, z: values.map((v) => (v - mean) / std) };
}

const RESULTS_SOURCE: SourceRef = {
  sourceType: "openfootball",
  sourceId: "draftballer:league-results:m1-coverage-1",
  licence: "CC0",
};

export function buildRatingPoolCatalogue(
  bundle: SnapshotBundle,
  leagueSeasonIds: string[],
): M1bRatingPoolCatalogue {
  const set = new Set(leagueSeasonIds);
  const clubSeasons = bundle.clubSeasonCatalogue
    .filter((c) => c.leagueSeasonId && set.has(c.leagueSeasonId))
    .map((c) => ({
      clubSeasonId: c.clubSeasonId,
      leagueSeasonId: c.leagueSeasonId!,
      appearanceCoverageRate: c.coverage?.appearanceCoverageRate ?? 0,
      inM1bRatingPool: Boolean(
        c.coverage?.eligible &&
          (c.coverage?.appearanceCoverageRate ?? 0) >= 0.9 &&
          c.coverage?.leagueResultsJoined,
      ),
    }))
    .sort((a, b) => a.clubSeasonId.localeCompare(b.clubSeasonId));
  return {
    schemaVersion: 1,
    snapshotId: bundle.manifest.snapshotId,
    reviewedAt: new Date().toISOString().slice(0, 10),
    leagueSeasonIds: [...leagueSeasonIds].sort(),
    clubSeasons,
  };
}

export function buildRatingsFromSnapshot(
  bundle: SnapshotBundle,
  opts: {
    draftballerRoot: string;
    leagueSeasonIds: string[];
    uefaEditionByLeagueSeason: Record<string, string>;
  },
): M1bRatingBundle {
  const pool = new Set(
    buildRatingPoolCatalogue(bundle, opts.leagueSeasonIds).clubSeasons
      .filter((c) => c.inM1bRatingPool)
      .map((c) => c.clubSeasonId),
  );
  const catalogueByClub = new Map(bundle.clubSeasonCatalogue.map((c) => [c.clubSeasonId, c]));
  const leagueIdBySeason = new Map<string, string>();
  const seasonEndBySeason = new Map<string, number>();
  for (const ls of opts.leagueSeasonIds) {
    const sample = bundle.clubSeasonCatalogue.find((c) => c.leagueSeasonId === ls);
    if (sample) {
      leagueIdBySeason.set(ls, sample.leagueId);
      seasonEndBySeason.set(ls, seasonEndYear(sample.seasonLabel));
    }
  }
  const uefaMap = new Map(Object.entries(opts.uefaEditionByLeagueSeason));
  const european = loadEuropeanM1Fixtures(opts.draftballerRoot);
  const leagueStrength = computeLeagueStrengthIndices(
    opts.draftballerRoot,
    opts.leagueSeasonIds,
    leagueIdBySeason,
    seasonEndBySeason,
    uefaMap,
    european,
    RESULTS_SOURCE,
  );
  const lsiBySeason = new Map(leagueStrength.map((l) => [l.leagueSeasonId, l]));

  const teamStrength: TeamSeasonStrength[] = [];
  const teamEloByLeagueTeam = new Map<string, number>();
  const gaPerGameByTeam = new Map<string, number>();
  const gfPerGameByTeam = new Map<string, number>();
  const leagueMedianGaBySeason = new Map<string, number>();

  for (const lsId of opts.leagueSeasonIds) {
    const bundleResults = loadLeagueResultsFixture(opts.draftballerRoot, lsId);
    if (!bundleResults) continue;
    const leagueId = leagueIdBySeason.get(lsId) ?? lsId;
    const endY = seasonEndBySeason.get(lsId) ?? 2019;
    const rule = pointsRuleForLeague(leagueId, endY);
    const identToClub = new Map<string, string>();
    for (const c of bundle.clubSeasonCatalogue) {
      if (c.leagueSeasonId === lsId && c.schochasticsIdent) {
        identToClub.set(c.schochasticsIdent, c.clubSeasonId);
      }
    }
    const rows = computeTeamEloFromMatches(lsId, bundleResults.matches, identToClub, RESULTS_SOURCE);
    teamStrength.push(...rows);
    const standings = computeStandings(bundleResults.matches, rule);
    const medGa =
      standings.reduce((s, r) => s + (r.played ? r.goalsAgainst / r.played : 0), 0) /
      Math.max(standings.length, 1);
    leagueMedianGaBySeason.set(lsId, medGa);
    for (const r of standings) {
      const key = `${lsId}\0${r.teamIdent}`;
      teamEloByLeagueTeam.set(key, rows.find((t) => t.teamIdent === r.teamIdent)?.elo ?? 1500);
      gaPerGameByTeam.set(key, r.played ? r.goalsAgainst / r.played : medGa);
      gfPerGameByTeam.set(key, r.played ? r.goalsFor / r.played : 1.3);
    }
    for (const r of rows) {
      const key = `${lsId}\0${r.teamIdent}`;
      if (!gaPerGameByTeam.has(key)) gaPerGameByTeam.set(key, medGa);
    }
  }

  type RawRow = {
    member: (typeof bundle.clubSeasonMembersCcBySa)[0];
    cat: NonNullable<ReturnType<typeof catalogueByClub.get>>;
    bucket: ReturnType<typeof positionBucket8>;
    raw: number;
    teamElo: number;
    leagueMedianTeamElo: number;
    teamGaPerGame?: number;
    teamGfPerGame?: number;
    leagueMedianGaPerGame?: number;
    ageAtSeasonStart?: number;
  };
  const rawRows: RawRow[] = [];
  const teamElosByLeague = new Map<string, TeamSeasonStrength[]>();
  for (const t of teamStrength) {
    const arr = teamElosByLeague.get(t.leagueSeasonId) ?? [];
    arr.push(t);
    teamElosByLeague.set(t.leagueSeasonId, arr);
  }

  for (const m of bundle.clubSeasonMembersCcBySa) {
    if (!pool.has(m.clubSeasonId)) continue;
    const cat = catalogueByClub.get(m.clubSeasonId);
    if (!cat?.leagueSeasonId || !cat.schochasticsIdent) continue;
    const coarse = coarseFromMemberPositions(m.positions);
    const assists = "assists" in m ? (m as { assists?: number }).assists : undefined;
    const league = memberLeagueStats(m, m.playerId, m.clubSeasonId);
    if (league.appearances <= 0 && (m.appearances ?? 0) <= 0) continue;
    if (league.appearances < 3 && (m.appearances ?? 0) < 3) continue;
    const playing = inferPlayingTime(m, { playerId: m.playerId, clubSeasonId: m.clubSeasonId });
    const bucket = positionBucket8(
      coarse,
      playing.appearances ?? 0,
      league.goals ?? 0,
      assists,
    );
    const teamKey = `${cat.leagueSeasonId}\0${cat.schochasticsIdent}`;
    const teamGa = gaPerGameByTeam.get(teamKey);
    const teamGf = gfPerGameByTeam.get(teamKey);
    const leagueTeams = teamElosByLeague.get(cat.leagueSeasonId) ?? [];
    const medElo = leagueMedianElo(leagueTeams);
    const teamElo = teamEloByLeagueTeam.get(teamKey) ?? medElo;
    const medGaSeason = leagueMedianGaBySeason.get(cat.leagueSeasonId!) ?? 1.35;
    const { score } = rawContributionScore(bucket, {
      appearances: playing.appearances,
      starts: playing.starts,
      goals: league.goals,
      assists,
      teamGoalsAgainstPerGame: teamGa,
      leagueMedianGaPerGame: medGaSeason,
      teamGoalsForPerGame: teamGf,
    });
    const teamLift = (teamElo - medElo) / 400;
    // Age is explanatory only for M1B untuned — multiplying raw by peak-age Gaussian crushed young stars (e.g. Oblak 21, Kane 22).
    const raw = score + teamLift * 0.12;
    rawRows.push({
      member: m,
      cat,
      bucket,
      raw,
      teamElo,
      leagueMedianTeamElo: medElo,
      teamGaPerGame: teamGa,
      teamGfPerGame: teamGf,
      leagueMedianGaPerGame: medGaSeason,
      ageAtSeasonStart: m.ageAtSeasonStart,
    });
  }

  const groupKey = (r: RawRow) => `${r.cat.leagueSeasonId}\0${r.bucket}`;
  const groups = new Map<string, RawRow[]>();
  for (const r of rawRows) {
    const k = groupKey(r);
    const g = groups.get(k) ?? [];
    g.push(r);
    groups.set(k, g);
  }

  const ratings: ClubPlayerSeasonRating[] = [];
  const recognition = bundle.recognitionRecords ?? [];

  for (const [, group] of groups) {
    const { z } = zScores(group.map((g) => g.raw));
    const squadWithinOvrs = z.map((leagueZ) => withinLeagueZToOvr(leagueZ));
    group.forEach((row, i) => {
      const leagueZ = z[i]!;
      const withinLeagueValue = withinLeagueZToOvr(leagueZ);
      const lsiRow = lsiBySeason.get(row.cat.leagueSeasonId!)!;
      const { adjustedOvr, leagueAdjustmentPoints } = applyLeagueAdjustmentToOvr(
        withinLeagueValue,
        leagueZ,
        lsiRow.lsi,
      );
      const rec = recognitionBonusForClubSeason(
        recognition,
        row.member.playerId,
        row.member.clubSeasonId,
      );
      let ovr = applyRecognitionToOvr(adjustedOvr, rec.total, "club");
      ovr = Math.max(1, Math.min(99, ovr));
      const band = bandFromOvr(ovr, squadWithinOvrs);
      const leagueRow = memberLeagueStats(row.member, row.member.playerId, row.member.clubSeasonId);
      const playingRow = inferPlayingTime(row.member, {
        playerId: row.member.playerId,
        clubSeasonId: row.member.clubSeasonId,
      });
      let conf = playerConfidence({
        appearances: playingRow.appearances,
        starts: playingRow.starts,
        goals: leagueRow.goals,
        ageAtSeasonStart: row.member.ageAtSeasonStart,
        appearanceCoverageRate: row.cat.coverage?.appearanceCoverageRate,
        lsi: lsiRow,
      });
      if (playingRow.startsInferred || playingRow.minutesInferred || leagueRow.goalsEstimated) {
        conf = Math.round(Math.min(conf, 0.55) * 1000) / 1000;
      }
      const memberAssists = "assists" in row.member ? (row.member as { assists?: number }).assists : undefined;
      const estPas = memberAssists == null;
      const estDri = true;
      const ratingId = `r:${row.member.playerId}:${row.member.clubSeasonId}`;
      ratings.push({
        ratingId,
        playerId: row.member.playerId,
        clubSeasonId: row.member.clubSeasonId,
        leagueSeasonId: row.cat.leagueSeasonId!,
        leagueId: row.cat.leagueId,
        seasonLabel: row.cat.seasonLabel,
        positionBucket: row.bucket,
        ovr,
        band,
        explanation: {
          ratingVersion: M1B_RATING_VERSION,
          playerVersion: "club",
          confidence: conf,
          teamStrength: {
            teamElo: row.teamElo,
            leagueMedianElo: row.leagueMedianTeamElo,
            source: RESULTS_SOURCE,
          },
          playingTime: {
            appearances: playingRow.appearances,
            starts: playingRow.starts,
            estimatedMinutes: playingRow.estimatedMinutes,
            minutesEstimated: playingRow.minutesInferred,
          },
          output: rawContributionScore(row.bucket, {
            appearances: playingRow.appearances,
            starts: playingRow.starts,
            goals: leagueRow.goals,
            assists: memberAssists,
            teamGoalsAgainstPerGame: row.teamGaPerGame,
            leagueMedianGaPerGame: row.leagueMedianGaPerGame,
            teamGoalsForPerGame: row.teamGfPerGame,
          }).output,
          age: {
            ageAtSeasonStart: row.member.ageAtSeasonStart,
            ageFactor: ageFactorAtSeason(row.bucket, row.ageAtSeasonStart),
            curveRef: AGE_CURVE_REFERENCE,
          },
          withinLeagueValue,
          leagueAdjustment: {
            leagueSeasonId: row.cat.leagueSeasonId!,
            leagueStrengthIndex: lsiRow.lsi,
            lsiConfidence: lsiRow.confidence,
            withinLeagueZ: leagueZ,
            scalingFactor: scalingFactor(lsiRow.lsi),
            baselineShift: baselineShift(lsiRow.lsi),
            leagueAdjustmentPoints,
            sparseLeague: lsiRow.matchEquivalents < 30,
          },
          recognition: {
            clubBonus: rec.total,
            internationalBonus: 0,
            lines: rec.lines,
          },
          attributes: {
            sho: Math.round(40 + Math.min(1, (leagueRow.goals ?? 0) / 25) * 45),
            pas: estPas ? undefined : Math.round(45 + (memberAssists ?? 0) * 3),
            dri: estDri ? Math.round(50 + leagueZ * 4) : undefined,
            pasEstimate: estPas,
            driEstimate: estDri,
          },
          sources: [RESULTS_SOURCE, ...(rec.lines[0] ? [rec.lines[0]!.source] : [])],
        },
      });
    });
  }

  const decluster = declusterSquadOvrs(
    ratings.map((r) => ({ clubSeasonId: r.clubSeasonId, ovr: r.ovr, ratingId: r.ratingId })),
  );
  for (const r of ratings) {
    const next = decluster.get(r.ratingId);
    if (next != null && next !== r.ovr) {
      const delta = next - r.ovr;
      r.ovr = next;
      r.explanation.withinLeagueValue = Math.max(1, r.explanation.withinLeagueValue + delta);
    }
  }

  const pct90 = ratings.filter((r) => r.ovr >= 90).length / Math.max(ratings.length, 1);
  if (pct90 > 0.02) {
    for (const r of ratings) {
      if (r.ovr >= 90) {
        const compressed = Math.round(85 + (r.ovr - 90) * 0.35);
        const delta = compressed - r.ovr;
        r.ovr = compressed;
        r.explanation.withinLeagueValue = Math.max(1, r.explanation.withinLeagueValue + delta);
      }
    }
  }

  ratings.sort((a, b) => a.ratingId.localeCompare(b.ratingId));

  const spread = computeSpreadReport(
    ratings.map((r) => ({
      ovr: r.ovr,
      positionBucket: r.positionBucket,
      leagueId: r.leagueId,
      era: eraBucket(r.seasonLabel),
      clubSeasonId: r.clubSeasonId,
    })),
  );

  return {
    schemaVersion: 1,
    ratingVersion: M1B_RATING_VERSION,
    snapshotId: bundle.manifest.snapshotId,
    calibrationLabel: CALIBRATION_LABEL,
    generatedAt: new Date().toISOString(),
    teamStrength: teamStrength.sort((a, b) =>
      a.leagueSeasonId.localeCompare(b.leagueSeasonId) || b.elo - a.elo,
    ),
    leagueStrength,
    ratings,
    spread,
  };
}

export function writeM1bArtifacts(
  draftballerRoot: string,
  catalogue: M1bRatingPoolCatalogue,
  bundle: M1bRatingBundle,
): void {
  const curated = path.join(draftballerRoot, "data/curated");
  fs.mkdirSync(curated, { recursive: true });
  fs.writeFileSync(
    path.join(curated, "m1b-rating-pool-catalogue.json"),
    `${JSON.stringify(catalogue, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(curated, "m1b-ratings-untuned-v1.json"),
    `${JSON.stringify(bundle, null, 2)}\n`,
  );
}