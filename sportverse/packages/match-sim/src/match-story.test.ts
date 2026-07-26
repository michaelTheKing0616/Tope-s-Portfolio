import { describe, expect, it } from "vitest";
import {
  buildMatchSummary,
  formatMatchSummaryLines,
  matchPeriodId,
  scoreXgPosture,
} from "./match-story.js";
import type { MatchResultV2 } from "@sportverse/draftballer-types";

describe("match story memory", () => {
  it("maps minutes into period buckets", () => {
    expect(matchPeriodId(12)).toBe("p1");
    expect(matchPeriodId(44)).toBe("p2");
    expect(matchPeriodId(60)).toBe("p3");
    expect(matchPeriodId(88)).toBe("p4");
  });

  it("classifies score vs xG posture", () => {
    expect(
      scoreXgPosture({ goalsFor: 3, goalsAgainst: 1, xgFor: 1.8, xgAgainst: 1.5 }),
    ).toBe("clinical");
    expect(
      scoreXgPosture({ goalsFor: 0, goalsAgainst: 1, xgFor: 1.8, xgAgainst: 0.6 }),
    ).toBe("wasteful");
    expect(
      scoreXgPosture({ goalsFor: 1, goalsAgainst: 0, xgFor: 0.5, xgAgainst: 1.4 }),
    ).toBe("smash_and_grab");
    expect(
      scoreXgPosture({ goalsFor: 1, goalsAgainst: 1, xgFor: 1.1, xgAgainst: 1.0 }),
    ).toBe("even");
  });

  it("builds a short structured summary from period + cause tags", () => {
    const result: Pick<
      MatchResultV2,
      "homeGoals" | "awayGoals" | "homeName" | "awayName" | "events" | "matchStats" | "synergyPulse"
    > = {
      homeGoals: 2,
      awayGoals: 1,
      homeName: "Your XI",
      awayName: "Rivals",
      events: [
        {
          minute: 18,
          type: "goal",
          team: "away",
          playerName: "Striker",
          cause: "transition",
          text: "18' goal",
        },
        {
          minute: 55,
          type: "momentum_swing",
          team: "home",
          text: "Your XI switches to 4-3-3 — chasing the game.",
        },
        {
          minute: 82,
          type: "goal",
          team: "home",
          playerName: "Winger",
          cause: "build_up",
          text: "82' winner",
        },
      ],
      matchStats: {
        possessionHome: 58,
        possessionAway: 42,
        xGHome: 1.6,
        xGAway: 0.9,
        shotsHome: 12,
        shotsAway: 6,
        bigChancesHome: 3,
        bigChancesAway: 1,
        periods: [
          {
            id: "p1",
            label: "Opening",
            possessionHome: 64,
            possessionAway: 36,
            xGHome: 0.3,
            xGAway: 0.4,
            shotsHome: 2,
            shotsAway: 2,
          },
        ],
      },
      synergyPulse: {
        homeScore: 72,
        awayScore: 40,
        homeHeadline: "Creator–finisher axis humming",
      },
    };

    const summary = buildMatchSummary(result, "home");
    const lines = formatMatchSummaryLines(summary);
    expect(summary.lede).toMatch(/controlled the opening/i);
    expect(summary.turningPoint).toMatch(/Rivals struck first on the break/);
    expect(summary.response).toMatch(/pushed higher/i);
    expect(summary.decisive).toBeTruthy();
    expect(summary.footer).toMatch(/Chemistry note/);
    expect(lines.length).toBeGreaterThanOrEqual(3);
  });
});
