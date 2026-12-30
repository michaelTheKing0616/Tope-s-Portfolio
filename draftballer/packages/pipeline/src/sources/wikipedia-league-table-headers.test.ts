import { describe, expect, it } from "vitest";
import { leagueTableColumnIndex } from "./wikipedia-league-table-headers.js";

describe("leagueTableColumnIndex", () => {
  it("does not treat Pos as played (pld)", () => {
    const headers = ["pos", "team", "pld", "w", "d", "l", "gf", "ga", "pts"];
    expect(leagueTableColumnIndex(headers, "played")).toBe(2);
    expect(leagueTableColumnIndex(headers, "position")).toBe(0);
  });
});