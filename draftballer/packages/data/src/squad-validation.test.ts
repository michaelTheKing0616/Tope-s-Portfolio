import { describe, expect, it } from "vitest";
import {
  isLikelyClubArticleTitle,
  validateSeasonStatTotals,
  validateSquadRows,
} from "./squad-validation.js";

const baseRow = {
  displayName: "Test Player",
  positions: ["MF"],
  wikipediaPlayerTitle: "Test Player (footballer)",
};

describe("validateSeasonStatTotals", () => {
  it("rejects appearances above 80", () => {
    expect(validateSeasonStatTotals(81, 5)?.code).toBe("STATS_APPS_TOO_HIGH");
  });
  it("rejects goals above 100", () => {
    expect(validateSeasonStatTotals(40, 101)?.code).toBe("STATS_GOALS_TOO_HIGH");
  });
  it("rejects goals above 3x appearances", () => {
    expect(validateSeasonStatTotals(10, 31)?.code).toBe("STATS_GOALS_VS_APPS");
  });
  it("accepts plausible totals", () => {
    expect(validateSeasonStatTotals(50, 30)).toBeNull();
  });
});

describe("validateSquadRows organisation / club names", () => {
  it("rejects Cardiff City F.C. as display name", () => {
    const issues = validateSquadRows("chelsea-2006-07", [
      {
        displayName: "Cardiff City F.C.",
        positions: ["DF"],
      },
    ]);
    expect(issues.some((i) => i.code === "DISPLAY_NAME_IS_CLUB")).toBe(true);
  });
  it("rejects U.D. Leiria wiki link", () => {
    const issues = validateSquadRows("porto-2003-04", [
      {
        displayName: "Loanee",
        positions: ["MF"],
        wikipediaPlayerTitle: "U.D. Leiria",
      },
    ]);
    expect(issues.some((i) => i.code === "WIKI_LINK_IS_CLUB")).toBe(true);
  });
  it("rejects non-human Wikidata entity", () => {
    const issues = validateSquadRows("x", [{ ...baseRow, wikidataIsHuman: false }]);
    expect(issues.some((i) => i.code === "WIKIDATA_NOT_HUMAN")).toBe(true);
  });
});

describe("isLikelyClubArticleTitle", () => {
  it("does not flag human footballers with born disambiguation", () => {
    expect(isLikelyClubArticleTitle("Sergio Agüero (footballer)")).toBe(false);
  });
});