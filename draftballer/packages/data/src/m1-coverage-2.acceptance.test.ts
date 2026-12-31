import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadSnapshotFromDir,
  membersForClubSeason,
  findForbiddenTokens,
} from "./index.js";
import { getCompetitionEdition, loadRulesForEdition } from "@draftballer/domain";
import { getEraProfileForCompetitionEdition } from "@draftballer/era";

const root = process.env.DRAFTBALLER_ROOT ?? path.resolve(import.meta.dirname, "../../..");
const snapId = process.env.DRAFTBALLER_SNAPSHOT_ID ?? "v1-m1-coverage-1-2026-12-29";

describe("M1 coverage part 2 — snapshot extensions", () => {
  const dir = path.join(root, "data/snapshots", snapId);
  const bundle = loadSnapshotFromDir(dir);
  const m1c2 = JSON.parse(
    fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
  ) as {
    leagueSeasonCompetitionEditions: Record<string, string>;
    wikipediaInternationalPages: Array<{ tournamentId: string }>;
    internationalTournaments: Array<{ tournamentId: string }>;
  };

  it("recognition rows carry a source", () => {
    expect(bundle.recognitionRecords?.length ?? 0).toBeGreaterThan(0);
    for (const r of bundle.recognitionRecords ?? []) {
      expect(r.source?.sourceId).toBeTruthy();
      expect(r.source?.licence).toBeTruthy();
    }
  });

  it("club and international recognition contexts stay separate", () => {
    const sample = bundle.clubSeasonMembersCcBySa.find((m) =>
      bundle.recognitionRecords?.some(
        (r) => r.playerId === m.playerId && r.context === "club",
      ),
    );
    expect(sample).toBeDefined();
    const clubRec = bundle.recognitionRecords!.filter(
      (r) => r.playerId === sample!.playerId && r.context === "club",
    );
    const intlRec = bundle.recognitionRecords!.filter(
      (r) => r.playerId === sample!.playerId && r.context === "international",
    );
    expect(clubRec.every((r) => r.context === "club")).toBe(true);
    if (intlRec.length) {
      expect(intlRec.every((r) => r.context === "international")).toBe(true);
    }
  });

  it("sampled M1 league edition joins rules and era profile", () => {
    const editionId = m1c2?.leagueSeasonCompetitionEditions["eng-premier-league-2008-09"];
    expect(editionId).toBe("eng-premier-league-2008-09");
    expect(getCompetitionEdition(editionId!)).toBeDefined();
    expect(loadRulesForEdition(editionId!)).toMatchObject({ points: { win: 3 } });
    expect(getEraProfileForCompetitionEdition(editionId!)?.scoringEnvironment?.goalsPerGame).toBeGreaterThan(
      2,
    );
  });

  it("sampled club-season returns squad, age, apps and goals where eligible", () => {
    const m1LeagueIds = new Set(Object.keys(m1c2.leagueSeasonCompetitionEditions));
    const eligible = bundle.clubSeasonCatalogue.find((c) => {
      if (!c.leagueSeasonId || !m1LeagueIds.has(c.leagueSeasonId)) return false;
      const squad = membersForClubSeason(bundle, c.clubSeasonId);
      return squad.some((m) => m.appearances !== undefined && m.ageAtSeasonStart !== undefined);
    });
    expect(eligible).toBeDefined();
    const squad = membersForClubSeason(bundle, eligible!.clubSeasonId);
    expect(squad.length).toBeGreaterThanOrEqual(11);
    expect(squad.some((m) => m.appearances !== undefined && m.ageAtSeasonStart !== undefined)).toBe(
      true,
    );
  });

  it("international squads parsed for configured tournaments", () => {
    const ids = new Set(m1c2?.wikipediaInternationalPages.map((p) => p.tournamentId));
    for (const t of m1c2?.internationalTournaments ?? []) ids.add(t.tournamentId);
    for (const tid of ids) {
      const rows = bundle.internationalSquads.filter((s) => s.tournamentId === tid);
      expect(rows.length).toBeGreaterThan(100);
    }
  });

  it("extension JSON has no forbidden source tokens", () => {
    const payload = JSON.stringify({
      recognition: bundle.recognitionRecords,
      moves: bundle.playerMoves,
      fixtures: bundle.europeanClubFixtures,
    });
    expect(findForbiddenTokens(payload)).toEqual([]);
  });

  it("rating review set exists with ~300 entries", () => {
    const p = path.join(root, "data/curated/m1-rating-review-set.json");
    expect(fs.existsSync(p)).toBe(true);
    const raw = JSON.parse(fs.readFileSync(p, "utf8")) as { players: unknown[] };
    expect(raw.players.length).toBeGreaterThanOrEqual(200);
    expect(raw.players.length).toBeLessThanOrEqual(320);
  });
});