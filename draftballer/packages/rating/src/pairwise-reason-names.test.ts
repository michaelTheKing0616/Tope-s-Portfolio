import { describe, expect, it } from "vitest";
import {
  isTemplateReasonText,
  reasonMentionsPlayer,
  reasonSkeleton,
  validateReasonNamesForPair,
} from "./pairwise-reason-names.js";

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

  it("rejects f49 template openers and league-apps paste", () => {
    expect(isTemplateReasonText("Recognition context aside, Messi at barcelona: 57 league apps, 58 league goals")).toBe(
      true,
    );
    expect(isTemplateReasonText("M1 review set rates Kane higher: Harry Kane at tottenham")).toBe(true);
    expect(
      isTemplateReasonText("Messi scored 58 times for Barcelona in 2014–15; Iwobi managed three for Arsenal."),
    ).toBe(false);
  });

  it("treats name-swapped copies as the same skeleton", () => {
    const names = new Map([
      ["p-lionel-messi", "Lionel Messi"],
      ["p-alex-iwobi", "Alex Iwobi"],
      ["p-mohamed-salah", "Mohamed Salah"],
    ]);
    const a = reasonSkeleton(
      "Messi carried Barcelona; Iwobi was a squad winger.",
      "p-lionel-messi",
      "p-alex-iwobi",
      names,
    );
    const b = reasonSkeleton(
      "Salah carried Barcelona; Iwobi was a squad winger.",
      "p-mohamed-salah",
      "p-alex-iwobi",
      names,
    );
    expect(a).toBe(b);
  });
});