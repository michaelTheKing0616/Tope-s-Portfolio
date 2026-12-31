import { describe, expect, it } from "vitest";
import { namesMatchLoose } from "./text-match.js";

describe("accentFold", () => {
  it("folds Slovak and Polish letters used on Wikipedia", () => {
    expect(namesMatchLoose("Hamšík", "Hamsik")).toBe(true);
    expect(namesMatchLoose("Sławomir Wojciechowski", "Slawomir Wojciechowski")).toBe(true);
  });
});