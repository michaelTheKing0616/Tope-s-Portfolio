import { describe, expect, it } from "vitest";
import { resolveUkFootballNationality } from "./uk-football-nationality.js";

describe("resolveUkFootballNationality", () => {
  it("prefers P1532 sport country over generic UK citizenship", () => {
    const out = resolveUkFootballNationality({
      sportCountries: ["England"],
      nationalTeamLabels: [],
      birthCountryLabels: ["United Kingdom"],
    });
    expect(out).toEqual(["England"]);
  });

  it("uses national team label when sport country missing", () => {
    const out = resolveUkFootballNationality({
      sportCountries: [],
      nationalTeamLabels: ["Scotland men's national football team"],
      birthCountryLabels: [],
    });
    expect(out).toEqual(["Scotland"]);
  });
});