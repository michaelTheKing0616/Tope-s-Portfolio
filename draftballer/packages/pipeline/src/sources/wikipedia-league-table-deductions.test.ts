import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  leagueTablesMatchWithClubMap,
  parseLeagueFinalTable,
  parseLeagueTablePointDeductions,
} from "./wikipedia-league-table.js";
import { draftballerRoot } from "../config/paths.js";

describe("league table point deductions", () => {
  it("parses Ud Almería three-point dock from 2014–15 La Liga pin", () => {
    const pinPath = path.join(
      draftballerRoot(),
      "data/pins/wikipedia-parse/esp-la-liga-2014-15.json",
    );
    const pin = JSON.parse(fs.readFileSync(pinPath, "utf8")) as { html: string };
    const ded = parseLeagueTablePointDeductions(pin.html);
    expect(ded.get("almeria")).toBe(3);
    const wiki = parseLeagueFinalTable(pin.html);
    const compare = leagueTablesMatchWithClubMap(
      [
        {
          teamIdent: "Ud Almeria (Spain)",
          points: 32,
          goalsFor: 35,
          goalsAgainst: 64,
        },
      ],
      wiki,
      {
        "Ud Almeria (Spain)": {
          wikipediaFinalTableLabel: "Almería",
        },
      },
      ded,
    );
    expect(compare.match).toBe(true);
  });

  it("parses Chievo three-point deduction from 2018–19 Serie A pin", () => {
    const pinPath = path.join(
      draftballerRoot(),
      "data/pins/wikipedia-parse/it-serie-a-2018-19.json",
    );
    const pin = JSON.parse(fs.readFileSync(pinPath, "utf8")) as { html: string };
    const ded = parseLeagueTablePointDeductions(pin.html);
    expect(ded.get("chievo")).toBe(3);
  });
});