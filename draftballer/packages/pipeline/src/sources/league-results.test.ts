import { describe, expect, it } from "vitest";
import { computeStandings } from "./league-results.js";

describe("computeStandings", () => {
  it("awards 3 points per win (modern)", () => {
    const table = computeStandings(
      [
        {
          date: "2014-08-01",
          homeIdent: "A",
          awayIdent: "B",
          homeGoals: 2,
          awayGoals: 0,
        },
      ],
      { win: 3, draw: 1, loss: 0 },
    );
    expect(table.find((r) => r.teamIdent === "A")?.points).toBe(3);
    expect(table.find((r) => r.teamIdent === "B")?.points).toBe(0);
  });
});