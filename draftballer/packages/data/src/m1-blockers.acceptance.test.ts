import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertRulesFullyCited,
  excerptAppearsInHtml,
  loadRulesForEdition,
  resolveCitedRuleValues,
  valueMatchesExcerpt,
  walkCitedFields,
} from "@draftballer/domain";
import { loadSnapshotFromDir } from "./index.js";
import {
  loadPlayerIdentityMetaByQid,
  validateSnapshotPlayerQids,
} from "./m1-player-qid-identity.js";
import { getEraProfileForCompetitionEdition } from "@draftballer/era";

const root = process.env.DRAFTBALLER_ROOT ?? path.resolve(import.meta.dirname, "../../..");
const snapId = process.env.DRAFTBALLER_SNAPSHOT_ID ?? "v1-m1-coverage-1-2026-12-29";

function pinHtml(pinId: string): string | undefined {
  const p = path.join(root, "data/pins/wikipedia-parse", `${pinId}.json`);
  if (!fs.existsSync(p)) return undefined;
  return (JSON.parse(fs.readFileSync(p, "utf8")) as { html: string }).html;
}

describe("M1 coverage blockers 1–4 (pre-ratings)", () => {
  const m1c2 = JSON.parse(
    fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
  ) as {
    leagueSeasonCompetitionEditions: Record<string, string>;
    uefaClubEditionByLeagueSeason: Record<string, string>;
    uefaEuropaEditionByLeagueSeason: Record<string, string>;
    wikipediaInternationalPages: Array<{ tournamentId: string }>;
  };

  const editionIds = new Set<string>([
    ...Object.values(m1c2.leagueSeasonCompetitionEditions),
    ...Object.values(m1c2.uefaClubEditionByLeagueSeason),
    ...Object.values(m1c2.uefaEuropaEditionByLeagueSeason),
    ...m1c2.wikipediaInternationalPages.map((p) => p.tournamentId),
  ]);

  it("blocker 1 — rules excerpts on pins and values match excerpts", () => {
    const failures: string[] = [];
    for (const editionId of editionIds) {
      const raw = loadRulesForEdition(editionId);
      failures.push(...assertRulesFullyCited(raw, editionId));
      if (!raw || typeof raw !== "object" || !("citedFields" in raw)) continue;
      walkCitedFields(
        (raw as { citedFields: Record<string, unknown> }).citedFields as never,
        editionId,
        (fieldPath, cv) => {
          const excerpt = cv.citation.excerpt ?? "";
          const html = pinHtml(cv.citation.pinId);
          if (!html) {
            failures.push(`${editionId}.${fieldPath}: missing pin ${cv.citation.pinId}`);
            return;
          }
          if (!excerptAppearsInHtml(html, excerpt)) {
            failures.push(`${editionId}.${fieldPath}: excerpt not in pin ${cv.citation.pinId}`);
          }
          if (!valueMatchesExcerpt(fieldPath, cv.value, excerpt)) {
            failures.push(`${editionId}.${fieldPath}: value mismatch`);
          }
        },
      );
    }
    expect(failures).toEqual([]);
    const wc = resolveCitedRuleValues(loadRulesForEdition("world-cup-1998"));
    expect(wc?.teams).toBe(32);
    expect(wc?.goldenGoal).toBe(true);
    const euro = resolveCitedRuleValues(loadRulesForEdition("euro-2016"));
    expect(euro?.teams).toBe(24);
    expect(euro?.bestThirdPlacedQualifiers).toBe(4);
    const ucl = resolveCitedRuleValues(loadRulesForEdition("uefa-champions-league-2008-09"));
    expect(ucl?.teams).toBe(32);
    expect((ucl?.points as { win?: number })?.win).toBe(3);
    expect(ucl?.awayGoalsRule).toBe(true);
    for (const id of Object.values(m1c2.leagueSeasonCompetitionEditions)) {
      expect((resolveCitedRuleValues(loadRulesForEdition(id))?.points as { win?: number })?.win).toBe(
        3,
      );
    }
  });

  it("blocker 2 — ≥95% ageAtSeasonStart per M1 league season (members with apps)", () => {
    const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
    const leagueIds = new Set(Object.keys(m1c2.leagueSeasonCompetitionEditions));
    for (const [leagueSeasonId] of Object.entries(m1c2.leagueSeasonCompetitionEditions)) {
      const members = bundle.clubSeasonMembersCcBySa.filter((m) => {
        const cat = bundle.clubSeasonCatalogue.find((c) => c.clubSeasonId === m.clubSeasonId);
        return cat?.leagueSeasonId === leagueSeasonId && m.appearances !== undefined;
      });
      if (!members.length) continue;
      const withAge = members.filter((m) => m.ageAtSeasonStart !== undefined).length;
      expect(withAge / members.length, leagueSeasonId).toBeGreaterThanOrEqual(0.95);
    }
    expect(leagueIds.size).toBeGreaterThan(0);
  });

  it("blocker 3 — ≥95% Wikidata QID on six-season club players (CC0 identities)", () => {
    const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
    const leagueIds = new Set(Object.keys(m1c2.leagueSeasonCompetitionEditions));
    const playerIds = new Set<string>();
    for (const m of bundle.clubSeasonMembersCcBySa) {
      const cat = bundle.clubSeasonCatalogue.find((c) => c.clubSeasonId === m.clubSeasonId);
      if (cat?.leagueSeasonId && leagueIds.has(cat.leagueSeasonId)) playerIds.add(m.playerId);
    }
    const withQid = bundle.playersCc0.filter((p) => playerIds.has(p.playerId) && p.wikidataQid)
      .length;
    expect(withQid / playerIds.size).toBeGreaterThanOrEqual(0.95);
    const report = path.join(root, "data/curated/m1-qid-unresolved.json");
    expect(fs.existsSync(report)).toBe(true);
  });

  it("identity QA — every linked Wikidata QID is a footballer aged 15–45 at season start", () => {
    const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
    const metaByQid = loadPlayerIdentityMetaByQid(root) ?? {};
    const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
    const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as {
      clubSeasonQidByClubSeasonId?: Record<string, string>;
    };
    const leagueIds = new Set(Object.keys(m1c2.leagueSeasonCompetitionEditions));
    const failures = validateSnapshotPlayerQids(
      bundle.playersCc0,
      bundle.clubSeasonMembersCcBySa,
      bundle.clubSeasonCatalogue,
      leagueIds,
      metaByQid,
      fixture.clubSeasonQidByClubSeasonId,
    );
    expect(failures).toEqual([]);
    expect(Object.keys(metaByQid).length).toBeGreaterThan(3000);
  });

  it("blocker 4 — UCL fixtures deduped; GPG 2.3–3.4 per edition", () => {
    const fixtures = JSON.parse(
      fs.readFileSync(path.join(root, "data/fixtures/european-club/m1-scope.json"), "utf8"),
    ) as {
      fixtures: Array<{
        competitionEditionId: string;
        date?: string;
        homeClubIdent: string;
        awayClubIdent: string;
        homeGoals?: number;
        awayGoals?: number;
      }>;
    };
    const uclEditions = new Set(Object.values(m1c2.uefaClubEditionByLeagueSeason));
    for (const editionId of uclEditions) {
      const rows = fixtures.fixtures.filter((f) => f.competitionEditionId === editionId);
      const keys = new Set<string>();
      for (const f of rows) {
        const k = `${f.date ?? ""}|${f.homeClubIdent}|${f.awayClubIdent}`;
        expect(keys.has(k), `duplicate ${editionId} ${k}`).toBe(false);
        keys.add(k);
      }
      const goals = rows.reduce((s, f) => s + (f.homeGoals ?? 0) + (f.awayGoals ?? 0), 0);
      const gpg = goals / Math.max(1, rows.length);
      expect(gpg, editionId).toBeGreaterThanOrEqual(2.3);
      expect(gpg, editionId).toBeLessThanOrEqual(3.4);
      const era = getEraProfileForCompetitionEdition(editionId);
      if (era?.scoringEnvironment?.goalsPerGame) {
        expect(era.scoringEnvironment.goalsPerGame).toBeGreaterThanOrEqual(2.3);
        expect(era.scoringEnvironment.goalsPerGame).toBeLessThanOrEqual(3.4);
      }
    }
  });
});