import { describe, expect, it } from "vitest";
import { resolveUkFootballNationality } from "./uk-football-nationality.js";

describe("resolveUkFootballNationality", () => {
  it("prefers P1532 sport country over generic UK citizenship", () => {
    const out = resolveUkFootballNationality({
      sportCountries: ["England"],
      nationalTeamLabels: [],
      birthCountryLabels: ["United Kingdom"],
      birthPlaceLabels: [],
    });
    expect(out).toEqual(["England"]);
  });

  it("uses national team label when sport country missing", () => {
    const out = resolveUkFootballNationality({
      sportCountries: [],
      nationalTeamLabels: ["Scotland men's national football team"],
      birthCountryLabels: [],
      birthPlaceLabels: [],
    });
    expect(out).toEqual(["Scotland"]);
  });

  it("infers England from birth city when citizenship is only United Kingdom", () => {
    const out = resolveUkFootballNationality({
      sportCountries: [],
      nationalTeamLabels: [],
      birthCountryLabels: ["United Kingdom"],
      birthPlaceLabels: ["London"],
    });
    expect(out).toEqual(["England"]);
  });

  it("defaults to England for UK birth country with an English town not in the city list", () => {
    const out = resolveUkFootballNationality({
      sportCountries: [],
      nationalTeamLabels: [],
      birthCountryLabels: ["United Kingdom"],
      birthPlaceLabels: ["Bedford"],
    });
    expect(out).toEqual(["England"]);
  });
});