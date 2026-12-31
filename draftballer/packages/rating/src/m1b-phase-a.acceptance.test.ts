import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSnapshotFromDir } from "../../data/src/load-snapshot.js";
import {
  M1B_RATING_DATA_VERSION,
  FLAG_RATING_STORAGE_KEY,
  marginalGoalsEffect,
  buildRatingPoolCatalogue,
  buildRatingsFromSnapshot,
  spreadConstraintsMet,
  createFlagRecord,
  emptyFlagStore,
  pairwiseMatchRate,
  maxSquadIntegerFraction,
  loadAuthoredPairwiseDir,
  validateAuthoredReasonAlignment,
} from "./index.js";

const root = process.env.DRAFTBALLER_ROOT ?? path.resolve(import.meta.dirname, "../../..");
const snapDir = path.join(root, "data/snapshots", M1B_RATING_DATA_VERSION);

describe("M1B Phase A acceptance", () => {
  it("item 3: goals help ST more than CB; GK model ignores goals", () => {
    expect(marginalGoalsEffect("ST", "CB")).toBeGreaterThan(0);
    expect(marginalGoalsEffect("GK", "CB")).toBeLessThanOrEqual(0);
  });

  it("item 7: flag rating local model", () => {
    expect(FLAG_RATING_STORAGE_KEY).toBe("draftballer-rating-flags-v1");
    const flag = createFlagRecord({
      playerId: "p-test",
      seasonLabel: "2018–19",
      clubSeasonId: "fc-test-2018-19",
      context: "club",
      ovr: 77,
      reason: "Underrates peak form",
    });
    expect(flag.ratingVersion).toBeTruthy();
    expect(emptyFlagStore().records).toEqual([]);
    const modelPath = path.join(root, "data/curated/m1b-rating-flag-model.json");
    expect(fs.existsSync(modelPath)).toBe(true);
  });

  const artefactsExist = fs.existsSync(path.join(root, "data/curated/m1b-ratings-untuned-v1.json"));

  it("item 1: curated pool catalogue — six seasons", () => {
    const bundle = loadSnapshotFromDir(snapDir);
    const m1 = JSON.parse(
      fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
    ) as { leagueSeasonCompetitionEditions: Record<string, string> };
    const leagueSeasonIds = Object.keys(m1.leagueSeasonCompetitionEditions).sort();
    expect(leagueSeasonIds).toHaveLength(6);
    const cataloguePath = path.join(root, "data/curated/m1b-rating-pool-catalogue.json");
    if (!fs.existsSync(cataloguePath)) {
      const cat = buildRatingPoolCatalogue(bundle, leagueSeasonIds);
      expect(cat.leagueSeasonIds).toEqual(leagueSeasonIds);
      return;
    }
    const cat = JSON.parse(fs.readFileSync(cataloguePath, "utf8"));
    expect(cat.leagueSeasonIds).toHaveLength(6);
    const inPool = cat.clubSeasons.filter((c: { inM1bRatingPool: boolean }) => c.inM1bRatingPool);
    expect(inPool.length).toBeGreaterThan(20);
  });

  it("items 2–8: built rating bundle structure", { skip: !artefactsExist }, () => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(root, "data/curated/m1b-ratings-untuned-v1.json"), "utf8"),
    );
    expect(raw.ratings.length).toBeGreaterThan(500);
    const sample = raw.ratings[0];
    expect(sample.explanation.confidence).toBeDefined();
    expect(sample.explanation.withinLeagueValue).toBeDefined();
    expect(sample.explanation.leagueAdjustment.leagueAdjustmentPoints).toBeDefined();
    expect(sample.explanation.attributes.driEstimate).toBe(true);
    for (const r of raw.ratings.slice(0, 50)) {
      expect(r.explanation.sources.length).toBeGreaterThan(0);
    }
    expect(spreadConstraintsMet(raw.spread)).toBe(true);
    const worst = maxSquadIntegerFraction(raw.ratings);
    expect(worst).not.toBeNull();
    expect(worst!.fraction).toBeLessThanOrEqual(0.2);
  });

  it("item 7: pairwise CSV row count 600–900", { skip: !artefactsExist }, () => {
    const csv = fs.readFileSync(
      path.join(root, "data/curated/m1b-expected-pairwise-orderings.csv"),
      "utf8",
    );
    const lines = csv.trim().split("\n").length - 1;
    expect(lines).toBeGreaterThanOrEqual(600);
    expect(lines).toBeLessThanOrEqual(900);
    const bundle = JSON.parse(
      fs.readFileSync(path.join(root, "data/curated/m1b-ratings-untuned-v1.json"), "utf8"),
    );
    const pairs = csv
      .trim()
      .split("\n")
      .slice(1)
      .map((line) => {
        const cols = line.split(",");
        return {
          pairId: cols[0]!,
          split: cols[1] as "tuning" | "held-out",
          higherPlayerId: cols[2]!,
          higherClubSeasonId: cols[3]!,
          lowerPlayerId: cols[4]!,
          lowerClubSeasonId: cols[5]!,
          positionGroupA: cols[6]!,
          positionGroupB: cols[7]!,
          confidence: cols[8] as "strong" | "moderate",
          contested: cols[9] === "true",
          reason: cols.slice(10).join(",").replace(/^"|"$/g, ""),
        };
      });
    expect(pairs.every((p) => p.contested === false)).toBe(true);
    expect(pairs.every((p) => p.reason.length > 40)).toBe(true);
    const tuning = pairwiseMatchRate(pairs, bundle.ratings, "tuning");
    expect(tuning.total).toBeGreaterThan(0);
    const snap = loadSnapshotFromDir(snapDir);
    const namesByPlayerId = new Map(
      snap.clubSeasonMembersCcBySa.map((m) => [m.playerId, m.displayName ?? ""]),
    );
    const authored = loadAuthoredPairwiseDir(path.join(root, "data/curated/m1b-pairwise-authored"));
    const align = validateAuthoredReasonAlignment(authored, namesByPlayerId);
    expect(align.aligned).toBe(align.total);
    expect(align.total).toBeGreaterThanOrEqual(600);
  });

  it("team strength reproducible from fixtures only", () => {
    const bundle = loadSnapshotFromDir(snapDir);
    const m1 = JSON.parse(
      fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
    ) as {
      leagueSeasonCompetitionEditions: Record<string, string>;
      uefaClubEditionByLeagueSeason: Record<string, string>;
    };
    const built = buildRatingsFromSnapshot(bundle, {
      draftballerRoot: root,
      leagueSeasonIds: Object.keys(m1.leagueSeasonCompetitionEditions),
      uefaEditionByLeagueSeason: m1.uefaClubEditionByLeagueSeason,
    });
    expect(built.teamStrength.length).toBeGreaterThan(50);
    expect(built.leagueStrength).toHaveLength(6);
  });
});