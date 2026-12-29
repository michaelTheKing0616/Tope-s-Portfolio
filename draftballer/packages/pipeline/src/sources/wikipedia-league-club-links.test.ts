import { describe, expect, it } from "vitest";
import { matchResultsIdentToSeasonLink } from "./wikipedia-league-club-links.js";

describe("matchResultsIdentToSeasonLink", () => {
  it("prefers first team over Barcelona B for FC Barcelona", () => {
    const links = [
      { wikipediaSeasonTitle: "1998–99 FC Barcelona B season", linkText: "Barcelona B" },
      { wikipediaSeasonTitle: "1998–99 FC Barcelona season", linkText: "Barcelona" },
    ];
    const match = matchResultsIdentToSeasonLink("FC Barcelona (Spain)", links);
    expect(match?.wikipediaSeasonTitle).toBe("1998–99 FC Barcelona season");
  });
});