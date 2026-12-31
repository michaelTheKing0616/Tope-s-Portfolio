import { describe, expect, it } from "vitest";
import {
  CLUB_APPEARANCE_COVERAGE_THRESHOLD,
  evaluateClubPlayingTimeCoverage,
  isClubSeasonCoverageEligible,
} from "./coverage-gates.js";

describe("evaluateClubPlayingTimeCoverage", () => {
  it("treats null as missing in numerator; excludes only exact zero from denominator", () => {
    const members = [
      { appearances: 10, starts: undefined },
      { appearances: 5, starts: undefined },
      { appearances: null, starts: undefined },
      { appearances: null, starts: undefined },
      { appearances: 0, starts: undefined },
      { appearances: 0, starts: undefined },
    ];
    const cov = evaluateClubPlayingTimeCoverage(members);
    expect(cov.playersInSquad).toBe(6);
    expect(cov.playersWithPlayingTime).toBe(2);
    expect(cov.playersInDenominator).toBe(4);
    expect(cov.rate).toBe(0.5);
    expect(cov.rate).toBeLessThan(CLUB_APPEARANCE_COVERAGE_THRESHOLD);
    expect(
      isClubSeasonCoverageEligible({
        ...cov,
        hasSquad: true,
        leagueResultsJoined: true,
      }),
    ).toBe(false);
  });

  it("counts starts toward numerator without appearances", () => {
    const cov = evaluateClubPlayingTimeCoverage([
      { appearances: null, starts: 3 },
      { appearances: null, starts: undefined },
    ]);
    expect(cov.playersWithPlayingTime).toBe(1);
    expect(cov.playersInDenominator).toBe(2);
    expect(cov.rate).toBe(0.5);
  });
});