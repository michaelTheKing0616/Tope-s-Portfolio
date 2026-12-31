import { describe, expect, it } from "vitest";
import { evaluateClubPlayingTimeCoverage, isClubSeasonCoverageEligible } from "@draftballer/data";
import { applySeasonStatCaps } from "../sources/season-stat-limits.js";

/** Gate must match post-cap member fields (same path as build-snapshot). */
describe("coverage gate vs stored members", () => {
  it("fails eligibility when post-cap stats are cleared but pre-cap parse would pass", () => {
    const raw = {
      allCompetitionAppearances: 90,
      appearances: 90,
      starts: 20,
    };
    const capped = applySeasonStatCaps(raw, 38);
    const stored = {
      appearances: capped.allCompetitionAppearances,
      leagueAppearances: capped.leagueAppearances,
      allCompetitionAppearances: capped.allCompetitionAppearances,
      starts: capped.allCompetitionAppearances != null ? capped.starts : undefined,
    };
    const preCapCov = evaluateClubPlayingTimeCoverage([raw]);
    const postCapCov = evaluateClubPlayingTimeCoverage([stored]);
    expect(preCapCov.rate).toBe(1);
    expect(postCapCov.rate).toBeLessThan(preCapCov.rate);
    expect(
      isClubSeasonCoverageEligible({
        ...postCapCov,
        hasSquad: true,
        leagueResultsJoined: true,
      }),
    ).toBe(false);
  });
});