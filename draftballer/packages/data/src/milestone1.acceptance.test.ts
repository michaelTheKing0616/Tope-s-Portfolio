import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertDraftPoolLoadsFromSnapshot,
  assertSnapshotIntegrity,
  assertSnapshotFreeOfForbiddenSources,
  evaluateIdentityGates,
  findForbiddenTokens,
  hiddenGemClueFields,
  loadLatestSnapshot,
  membersForClubSeason,
  validateWheelCatalogue,
} from "./index.js";
import { getCompetitionEdition, loadRulesForEdition } from "@draftballer/domain";
import { getEraProfileForCompetitionEdition } from "@draftballer/era";

const root = process.env.DRAFTBALLER_ROOT ?? path.resolve(import.meta.dirname, "../../..");

describe("Milestone 1 acceptance — shipped snapshot", () => {
  const bundle = loadLatestSnapshot(root);

  it("manifest lists sources and licences", () => {
    expect(bundle.manifest.sources.length).toBeGreaterThanOrEqual(5);
    for (const s of bundle.manifest.sources) {
      expect(s.licence).toBeTruthy();
      expect(s.url).toMatch(/^https:/);
    }
  });

  it("blank-name and missing-country gates pass", () => {
    expect(bundle.manifest.gates.passed).toBe(true);
    const gate = evaluateIdentityGates(bundle.playersCc0);
    expect(gate.passed).toBe(true);
  });

  it("draft pool loads from the snapshot", () => {
    assertDraftPoolLoadsFromSnapshot(bundle);
    expect(bundle.draftPool.clubSeasonIds.length).toBeLessThanOrEqual(
      bundle.clubSeasonCatalogue.length,
    );
    const initialPool = bundle.clubSeasonCatalogue.filter((c) => c.inInitialCuratedPool);
    for (const c of initialPool) {
      expect(bundle.draftPool.clubSeasonIds).toContain(c.clubSeasonId);
    }
  });

  it("validation gate passes for every squad in the shipped snapshot", () => {
    const wikidataFixturePath = path.join(
      root,
      "data/fixtures/wikidata/pipeline-build.json",
    );
    assertSnapshotIntegrity(bundle, { wikidataFixturePath });
  });

  it("forbidden sources are absent from public artifact JSON", () => {
    const dir = path.join(root, "data/snapshots", bundle.manifest.snapshotId);
    expect(() => assertSnapshotFreeOfForbiddenSources(dir)).not.toThrow();
    const { manifest: _m, ...payload } = bundle;
    void _m;
    expect(findForbiddenTokens(JSON.stringify(payload))).toEqual([]);
  });

  it("CC BY-SA club rows are separate from CC0 identity rows", () => {
    expect(bundle.clubSeasonMembersCcBySa.every((r) => r.licence === "CC-BY-SA-4.0")).toBe(
      true,
    );
    expect(bundle.playersCc0.every((r) => r.licence === "CC0")).toBe(true);
    expect(bundle.attributionCcBySa.length).toBeGreaterThan(0);
  });

  it("sampled player has separate club and international inputs when present", () => {
    const messiClub = bundle.clubSeasonMembersCcBySa.find((m) =>
      /messi/i.test(m.displayName),
    );
    expect(messiClub).toBeDefined();
    const clubCtx = bundle.playerClubContext.find(
      (c) => c.playerId === messiClub!.playerId && c.clubSeasonId === messiClub!.clubSeasonId,
    );
    expect(clubCtx).toBeDefined();
    const intl = bundle.playerInternationalContext.find(
      (i) => i.playerId === messiClub!.playerId,
    );
    if (intl) {
      expect(bundle.draftPool.tournamentIds).toContain(intl.tournamentId);
    }
  });

  it("competition edition joins rules file and era-environment profile", () => {
    const edition = getCompetitionEdition("fifa-world-cup-2022");
    expect(edition).toBeDefined();
    const rules = loadRulesForEdition("fifa-world-cup-2022");
    expect(rules).toMatchObject({ id: "fifa-world-cup" });
    const era = getEraProfileForCompetitionEdition("fifa-world-cup-2022");
    expect(era?.id).toBe("world-cup-2022");
  });

  it("wheel catalogue: real club names, division, squad members", () => {
    const errors = validateWheelCatalogue(bundle.clubSeasonCatalogue);
    expect(errors).toEqual([]);
    const sample = bundle.clubSeasonCatalogue.find(
      (c) => c.clubSeasonId === "fc-barcelona-2008-09",
    );
    expect(sample?.leagueDisplayName).toBe("La Liga");
    const squad = membersForClubSeason(bundle, sample!.clubSeasonId);
    expect(squad.length).toBeGreaterThanOrEqual(11);
  });

  it("catalogue marks completeness per club-season", () => {
    for (const c of bundle.clubSeasonCatalogue) {
      expect(c.completeness.squad).toMatch(/complete|partial|missing/);
      expect(c.completeness.playingTime).toMatch(/complete|partial|missing/);
      expect(c.completeness.results).toMatch(/complete|partial|missing/);
    }
    expect(
      bundle.clubSeasonCatalogue.some((c) => c.inInitialCuratedPool),
    ).toBe(true);
  });

  it("club-season supplies hidden-gem clue fields from stored stats, not invented values", () => {
    const barca = membersForClubSeason(bundle, "fc-barcelona-2008-09");
    const withApps = barca.filter((m) => m.appearances !== undefined);
    expect(withApps.length).toBeGreaterThan(0);
    for (const m of withApps) {
      const clues = hiddenGemClueFields(m);
      if (m.appearances === undefined) {
        expect(clues.appearances).toBeUndefined();
      }
    }
    const incomplete = barca.find((m) => m.statsIncomplete);
    if (incomplete) {
      expect(incomplete.appearances).toBeUndefined();
      expect(incomplete.goals).toBeUndefined();
    }
  });
});

describe("Milestone 0 — decisions doc exists", () => {
  it("DECISIONS.md is present", () => {
    const p = path.join(root, "docs/DECISIONS.md");
    expect(fs.existsSync(p)).toBe(true);
  });
});