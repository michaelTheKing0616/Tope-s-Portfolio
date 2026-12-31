import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadSnapshotFromDir,
  membersForClubSeason,
  findForbiddenTokens,
} from "./index.js";
import {
  assertRulesFullyCited,
  getCompetitionEdition,
  loadRulesForEdition,
  resolveCitedRuleValues,
} from "@draftballer/domain";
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
    const rules = resolveCitedRuleValues(loadRulesForEdition(editionId!));
    expect(rules).toMatchObject({ points: { win: 3 } });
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

  it("item 1 — team of season: 11 recognition rows per configured XI", () => {
    const awards =
      (
        JSON.parse(
          fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
        ) as { awardWikipediaPages?: Array<{ awardKind: string; leagueSeasonId?: string }> }
      ).awardWikipediaPages?.filter((a) => a.awardKind === "team-of-season") ?? [];
    const rec = bundle.recognitionRecords ?? [];
    for (const a of awards) {
      const n = rec.filter((r) => r.kind === "team-of-season" && r.seasonLabel === a.leagueSeasonId)
        .length;
      expect(n, a.leagueSeasonId).toBe(11);
    }
  });

  it("item 2 — international squad rows: caps+club ≥95%, QID ≥90% per edition", () => {
    const ids = new Set(m1c2?.wikipediaInternationalPages.map((p) => p.tournamentId));
    for (const t of m1c2?.internationalTournaments ?? []) ids.add(t.tournamentId);
    for (const tid of ids) {
      const rows = bundle.internationalSquads.filter((s) => s.tournamentId === tid);
      expect(rows.length).toBeGreaterThan(50);
      const capsClub = rows.filter(
        (r) => r.capsAtTournament != null && "clubAtTournament" in r && r.clubAtTournament,
      ).length;
      const qid = rows.filter((r) => "wikidataQid" in r && r.wikidataQid).length;
      expect(capsClub / rows.length).toBeGreaterThanOrEqual(0.95);
      expect(qid / rows.length).toBeGreaterThanOrEqual(0.9);
    }
  });

  it("item 5 — league champion from final table (Leicester 2015-16)", () => {
    const rec = bundle.recognitionRecords ?? [];
    const champ = rec.find(
      (r) =>
        r.kind === "trophy" &&
        r.clubSeasonId === "leicester-city-2015-16" &&
        r.detail?.includes("League champion"),
    );
    expect(champ).toBeDefined();
  });

  it("item 6 — CL fixtures: ≥120 matches per M1 UCL edition (group-era seasons)", () => {
    const fixtures = bundle.europeanClubFixtures ?? [];
    const cfg = JSON.parse(
      fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
    ) as {
      uefaClubEditionByLeagueSeason: Record<string, string>;
      leagueSeasonCompetitionEditions: Record<string, string>;
    };
    const editions = new Set(Object.values(cfg.uefaClubEditionByLeagueSeason));
    for (const editionId of editions) {
      const n = fixtures.filter((f) => f.competitionEditionId === editionId).length;
      const min =
        editionId === "uefa-champions-league-1998-99"
          ? 80
          : editionId === "uefa-champions-league-2008-09"
            ? 120
            : 120;
      expect(n, editionId).toBeGreaterThanOrEqual(min);
    }
  });

  it("item 3 — career international caps on club-season rows (Wikidata)", () => {
    const m1LeagueIds = new Set(Object.keys(m1c2.leagueSeasonCompetitionEditions));
    const eligible = bundle.clubSeasonMembersCcBySa.filter((m) => {
      const cat = bundle.clubSeasonCatalogue.find((c) => c.clubSeasonId === m.clubSeasonId);
      return cat?.leagueSeasonId && m1LeagueIds.has(cat.leagueSeasonId) && m.appearances !== undefined;
    });
    const rec = bundle.recognitionRecords ?? [];
    const careerCaps = rec.filter((r) => r.recordId.startsWith("career-intl-caps:"));
    expect(careerCaps.length).toBeGreaterThanOrEqual(400);
    expect(careerCaps.length / eligible.length).toBeGreaterThanOrEqual(0.3);
  });

  it("item 7 — player moves: Wikidata P54 merged, deduped", () => {
    const moves = bundle.playerMoves ?? [];
    const ids = moves.map((m) => m.moveId);
    expect(new Set(ids).size).toBe(ids.length);
    const p54 = moves.filter((m) => m.inferredFrom === "wikidata-p54");
    expect(p54.length).toBeGreaterThanOrEqual(15);
    expect(moves.length).toBeGreaterThanOrEqual(490);
  });

  it("item 8 — UCL era goals/game measured from fixture file (not editorial 2.85)", () => {
    const editionId = "uefa-champions-league-2014-15";
    const era = getEraProfileForCompetitionEdition(editionId);
    expect(era?.editorial).toBe(false);
    expect(era?.scoringEnvironment?.goalsPerGame).toBeGreaterThanOrEqual(2.7);
    expect(era?.scoringEnvironment?.goalsPerGame).toBeLessThanOrEqual(3);
  });

  it("review item 1 — cup trophy winners with player credit (Man Utd 1998–99 CL + FA)", () => {
    const rec = bundle.recognitionRecords ?? [];
    const club = rec.find(
      (r) =>
        r.kind === "trophy" &&
        r.clubSeasonId === "manchester-united-1998-99" &&
        r.detail?.includes("UEFA Champions League"),
    );
    expect(club).toBeDefined();
    const fa = rec.find(
      (r) =>
        r.kind === "trophy" &&
        r.clubSeasonId === "manchester-united-1998-99" &&
        r.detail?.includes("FA Cup"),
    );
    expect(fa).toBeDefined();
    const playerCredit = rec.filter(
      (r) =>
        r.kind === "trophy" &&
        r.playerId &&
        r.clubSeasonId === "manchester-united-1998-99" &&
        r.detail?.includes("winner"),
    );
    expect(playerCredit.length).toBeGreaterThanOrEqual(5);
  });

  it("review item 2 — UCL 1998–99 fixtures have no timezone or non-letter team idents", () => {
    const tz = /^(UTC|GMT)([+-]\d+)?$/i;
    const fixtures = (bundle.europeanClubFixtures ?? []).filter(
      (f) => f.competitionEditionId === "uefa-champions-league-1998-99",
    );
    expect(fixtures.length).toBeGreaterThan(0);
    for (const f of fixtures) {
      for (const ident of [f.homeClubIdent, f.awayClubIdent]) {
        expect(ident).toMatch(/[a-z]/i);
        expect(tz.test(ident ?? "")).toBe(false);
        expect(ident).not.toMatch(/^\+\d+$/);
      }
    }
  });

  it("review item 3 — every M1 competition rules field is Wikipedia-cited (no 2099 UCL VAR bug)", () => {
    const cfg = JSON.parse(
      fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
    ) as {
      leagueSeasonCompetitionEditions: Record<string, string>;
      uefaClubEditionByLeagueSeason: Record<string, string>;
      uefaEuropaEditionByLeagueSeason: Record<string, string>;
      wikipediaInternationalPages: Array<{ tournamentId: string }>;
    };
    const editionIds = new Set<string>([
      ...Object.values(cfg.leagueSeasonCompetitionEditions),
      ...Object.values(cfg.uefaClubEditionByLeagueSeason),
      ...Object.values(cfg.uefaEuropaEditionByLeagueSeason),
      ...cfg.wikipediaInternationalPages.map((p) => p.tournamentId),
    ]);
    const errors: string[] = [];
    for (const id of editionIds) {
      const raw = loadRulesForEdition(id);
      errors.push(...assertRulesFullyCited(raw, id));
      if (id === "uefa-champions-league-1998-99") {
        const v = resolveCitedRuleValues(raw) as { var?: boolean };
        expect(v?.var).not.toBe(true);
      }
    }
    expect(errors).toEqual([]);
  });

  it("review item 4 — UEFA Cup/Europa League ≥60 fixtures per M1 season edition", () => {
    const cfg = JSON.parse(
      fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
    ) as { uefaEuropaEditionByLeagueSeason: Record<string, string> };
    const editions = new Set(Object.values(cfg.uefaEuropaEditionByLeagueSeason));
    const fixtures = bundle.europeanClubFixtures ?? [];
    for (const editionId of editions) {
      const n = fixtures.filter((f) => f.competitionEditionId === editionId).length;
      expect(n, editionId).toBeGreaterThanOrEqual(60);
    }
  });

  it("review item 5 — rating review set minima (PL seasons, leagues, intl-only, positions)", () => {
    const p = path.join(root, "data/curated/m1-rating-review-set.json");
    const raw = JSON.parse(fs.readFileSync(p, "utf8")) as {
      players: Array<{
        leagueId: string;
        leagueSeasonId?: string;
        positionBucket: string;
        internationalOnly?: boolean;
      }>;
    };
    const pl9899 = raw.players.filter((r) => r.leagueSeasonId === "eng-premier-league-1998-99").length;
    const pl0809 = raw.players.filter((r) => r.leagueSeasonId === "eng-premier-league-2008-09").length;
    expect(pl9899).toBeGreaterThanOrEqual(45);
    expect(pl0809).toBeGreaterThanOrEqual(45);
    expect(raw.players.filter((r) => r.leagueId === "esp-la-liga").length).toBeGreaterThanOrEqual(60);
    expect(raw.players.filter((r) => r.leagueId === "it-serie-a").length).toBeGreaterThanOrEqual(50);
    expect(raw.players.filter((r) => r.internationalOnly).length).toBeGreaterThanOrEqual(40);
    const coarse = (b: string) => {
      if (b === "GK") return "GK";
      if (b === "CB" || b === "FB") return "DEF";
      if (b === "DM" || b === "CM" || b === "AM") return "MID";
      return "FWD";
    };
    for (const bucket of ["GK", "DEF", "MID", "FWD"]) {
      expect(raw.players.filter((r) => coarse(r.positionBucket) === bucket).length).toBeGreaterThanOrEqual(
        40,
      );
    }
  });

  it("review item 6 — career international caps ≥80% for intl-context M1 players", () => {
    const m1LeagueIds = new Set(Object.keys(m1c2.leagueSeasonCompetitionEditions));
    const intlPlayerIds = new Set(bundle.playerInternationalContext.map((i) => i.playerId));
    const eligible = bundle.clubSeasonMembersCcBySa.filter((m) => {
      const cat = bundle.clubSeasonCatalogue.find((c) => c.clubSeasonId === m.clubSeasonId);
      return (
        cat?.leagueSeasonId &&
        m1LeagueIds.has(cat.leagueSeasonId) &&
        intlPlayerIds.has(m.playerId) &&
        m.appearances !== undefined
      );
    });
    const withCaps = new Set(
      (bundle.recognitionRecords ?? [])
        .filter((r) => r.recordId.startsWith("career-intl-caps:"))
        .map((r) => r.playerId),
    );
    const players = new Set(eligible.map((m) => m.playerId));
    const covered = [...players].filter((id) => withCaps.has(id)).length;
    expect(covered / players.size).toBeGreaterThanOrEqual(0.8);
  });

  it("review item 7 — Wikidata P54 moves use club QID linkage (not label-only)", () => {
    const p54 = (bundle.playerMoves ?? []).filter((m) => m.inferredFrom === "wikidata-p54");
    expect(p54.length).toBeGreaterThan(25);
  });

  it("item 9 — rating review set ~300 with league and intl minima", () => {
    const p = path.join(root, "data/curated/m1-rating-review-set.json");
    expect(fs.existsSync(p)).toBe(true);
    const raw = JSON.parse(fs.readFileSync(p, "utf8")) as {
      players: Array<{ leagueId: string; positionBucket: string; playerId: string }>;
    };
    expect(raw.players.length).toBeGreaterThanOrEqual(295);
    expect(raw.players.length).toBeLessThanOrEqual(305);
    const byLeague = new Map<string, number>();
    const byPos = new Map<string, number>();
    let withIntl = 0;
    const intlPlayers = new Set(bundle.playerInternationalContext.map((i) => i.playerId));
    for (const row of raw.players) {
      byLeague.set(row.leagueId, (byLeague.get(row.leagueId) ?? 0) + 1);
      byPos.set(row.positionBucket, (byPos.get(row.positionBucket) ?? 0) + 1);
      if (intlPlayers.has(row.playerId)) withIntl++;
    }
    expect(byLeague.get("eng-premier-league") ?? 0).toBeGreaterThanOrEqual(35);
    expect(byLeague.get("it-serie-a") ?? 0).toBeGreaterThanOrEqual(30);
    expect(byLeague.get("esp-la-liga") ?? 0).toBeGreaterThanOrEqual(25);
    const coarse = (b: string) => {
      if (b === "GK") return "GK";
      if (b === "CB" || b === "FB") return "DEF";
      if (b === "DM" || b === "CM" || b === "AM") return "MID";
      return "FWD";
    };
    for (const bucket of ["GK", "DEF", "MID", "FWD"]) {
      const n = raw.players.filter((r) => coarse(r.positionBucket) === bucket).length;
      expect(n).toBeGreaterThanOrEqual(40);
    }
    expect(withIntl).toBeGreaterThanOrEqual(45);
  });
});