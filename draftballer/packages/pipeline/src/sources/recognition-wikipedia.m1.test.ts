import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { draftballerRoot } from "../config/paths.js";
import { loadM1Coverage2Config } from "../config/m1-coverage-2.js";
import {
  countBallonDorMenTableRows,
  extractBallonDorPlacings,
  extractLaLigaLfpTeamOfSeason,
  extractPfaPremierLeagueTeamOfSeason,
  extractSerieATeamOfSeasonFromLeaguePage,
  isPlausibleEuropeanClubIdent,
} from "./recognition-wikipedia.js";

const root = draftballerRoot();

function readPin(pinId: string) {
  const p = path.join(root, "data/pins/wikipedia-parse", `${pinId}.json`);
  return JSON.parse(fs.readFileSync(p, "utf8")) as { html: string };
}

describe("M1 recognition parsers (pinned Wikipedia)", () => {
  const cfg = loadM1Coverage2Config(root);

  it("isPlausibleEuropeanClubIdent rejects round labels, dates, and time zones", () => {
    for (const label of [
      "UTC+2",
      "+2",
      "Matchday 6",
      "Quarter-finals",
      "9–10 December 2014",
      "knockout-stage",
      "Non-champions(10 teams)",
      "Second qualifying round(32 teams)",
    ]) {
      expect(isPlausibleEuropeanClubIdent(label), label).toBe(false);
    }
    expect(isPlausibleEuropeanClubIdent("Manchester United")).toBe(true);
    expect(isPlausibleEuropeanClubIdent("FC Barcelona")).toBe(true);
  });

  it("team of the season: 11 players per published XI", () => {
    const awards = cfg?.awardWikipediaPages?.filter((a) => a.awardKind === "team-of-season") ?? [];
    for (const award of awards) {
      const pin = readPin(award.pinId);
      const p = award.teamOfSeasonParse!;
      let n = 0;
      if (p.style === "pfa-decade") {
        n = extractPfaPremierLeagueTeamOfSeason(pin.html, p.seasonHeading).length;
      } else if (p.style === "la-liga-league-page") {
        n = extractLaLigaLfpTeamOfSeason(pin.html).length;
      } else if (p.style === "serie-a-league-page") {
        n = extractSerieATeamOfSeasonFromLeaguePage(pin.html).length;
      }
      expect(n, `${award.leagueSeasonId} from ${award.pinId}`).toBe(11);
    }
  });

  it("ballon d'Or: row count matches men's ranked table on each pin", () => {
    const awards = cfg?.awardWikipediaPages?.filter((a) => a.awardKind === "ballon-dor") ?? [];
    for (const award of awards) {
      const pin = readPin(award.pinId);
      const parsed = extractBallonDorPlacings(pin.html);
      const expected = countBallonDorMenTableRows(pin.html);
      expect(parsed.length, `${award.pinId} ${award.ballonAwardYear}`).toBe(expected);
      expect(parsed.length).toBeGreaterThan(0);
    }
  });
});