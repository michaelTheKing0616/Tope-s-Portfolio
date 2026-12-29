import { describe, expect, it } from "vitest";
import { parseAppearanceStat, parseGoalsStat } from "./wikitable-grid.js";

describe("parseAppearanceStat", () => {
  it("parses parenthetical subs", () => {
    expect(parseAppearanceStat("43(7)")).toEqual({
      appearances: 43,
      substituteAppearances: 7,
    });
  });
  it("parses spaced parenthetical subs", () => {
    expect(parseAppearanceStat("43 (7)")).toEqual({
      appearances: 43,
      substituteAppearances: 7,
    });
  });
  it("parses plus subs", () => {
    expect(parseAppearanceStat("43+7")).toEqual({
      appearances: 50,
      substituteAppearances: 7,
    });
  });
  it("parses plain apps", () => {
    expect(parseAppearanceStat("43")).toEqual({ appearances: 43 });
  });
});

describe("parseGoalsStat", () => {
  it("parses leading integer", () => {
    expect(parseGoalsStat("24")).toBe(24);
  });
});