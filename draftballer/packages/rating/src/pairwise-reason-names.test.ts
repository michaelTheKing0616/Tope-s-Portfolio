import { describe, expect, it } from "vitest";
import { reasonMentionsPlayer, validateReasonNamesForPair } from "./pairwise-reason-names.js";

describe("pairwise-reason-names", () => {
  it("accepts known alias Ronaldo without full surname in reason", () => {
    expect(
      reasonMentionsPlayer("Ronaldo’s 48-goal La Liga season dwarfed the rival.", "p-cristiano-ronaldo"),
    ).toBe(true);
  });

  it("requires both surnames for a typical pair", () => {
    const names = new Map([
      ["p-paulo-dybala", "Paulo Dybala"],
      ["p-felipe-caicedo", "Felipe Caicedo"],
    ]);
    const ok = validateReasonNamesForPair(
      "Dybala led Juventus’ attack in 2018–19; Caicedo’s Lazio role was narrower.",
      "p-paulo-dybala",
      "p-felipe-caicedo",
      names,
    );
    expect(ok.ok).toBe(true);
  });
});