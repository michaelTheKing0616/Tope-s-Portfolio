import { describe, expect, it } from "vitest";
import { getPresetMode } from "./modes.js";
import { buildDraftPool, ratePlayerByIdForSeason } from "./pool.js";
import { setExpertRatings } from "./expert-ratings.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const cards = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../sports-db/data/m1b-expert-ratings.json"), "utf8"),
) as Array<{ name: string; cameo?: boolean; seasonStartYear: number; clubName: string }>;

describe("expert cameo cards", () => {
  it("keeps cameo cards out of the default draft pool and available for a historical season rating", () => {
    setExpertRatings(cards as never);
    const cameo = cards.find((card) => card.cameo && card.name.includes("Di María"));
    expect(cameo).toBeTruthy();

    const mode = { ...getPresetMode("all-time-any"), ratingBasis: "season" as const, year: 2014 };
    const pool = buildDraftPool(mode);
    expect(pool.some((card) => card.cameo)).toBe(false);

    const historical = ratePlayerByIdForSeason("angel-di-maria", "2014", mode);
    expect(historical).not.toBeNull();
    expect(historical!.cameo).toBe(true);
    expect(historical!.expertConfidence).toBe("low");
  });
});
