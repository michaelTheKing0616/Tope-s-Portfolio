import fs from "node:fs";
import path from "node:path";
import { INTERNATIONAL_TOURNAMENTS } from "@draftballer/domain";
import { describe, expect, it } from "vitest";
import { extractInternationalSquadsFromHtml } from "./wikipedia.js";

const wiki = path.resolve(import.meta.dirname, "../../../..", "tests/fixtures/wikipedia");

const FIXTURE_BY_TOURNAMENT_ID: Record<string, string> = {
  "euro-2004": "golden/tournaments/euro-2004",
  "euro-1992": "held-out/tournaments/euro-1992",
  "world-cup-2022": "golden/tournaments/world-cup-2022",
  "world-cup-1990": "held-out/tournaments/world-cup-1990",
  "copa-america-2019": "held-out/tournaments/copa-america-2019",
  "afcon-2023": "held-out/tournaments/afcon-2023",
  "gold-cup-2019": "held-out/tournaments/gold-cup-2019",
};

describe("international squads — expectedTeamCount (locked tournaments)", () => {
  for (const meta of INTERNATIONAL_TOURNAMENTS) {
    const fixtureRel = FIXTURE_BY_TOURNAMENT_ID[meta.tournamentId];
    if (!fixtureRel) continue;
    it(`${meta.tournamentId} → ${meta.teamCount} nations`, () => {
      const html = fs.readFileSync(path.join(wiki, fixtureRel, "page.html"), "utf8");
      const sections = extractInternationalSquadsFromHtml(html, {
        expectedTeamCount: meta.teamCount,
      });
      expect(sections.length).toBe(meta.teamCount);
      for (const s of sections) {
        expect(s.rows.length).toBeGreaterThanOrEqual(11);
      }
    });
  }
});