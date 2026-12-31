import { describe, expect, it } from "vitest";
import { cameoBadgeLabel } from "./cameo-label.js";
import { getPresetMode } from "./modes.js";
import { buildDraftPool, ratePlayerByIdForSeason } from "./pool.js";
import { expertRatingCount, setExpertRatings } from "./expert-ratings.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const cards = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../sports-db/data/m1b-expert-ratings.json"), "utf8"),
) as Array<{ name: string; cameo?: boolean; seasonStartYear: number; clubName: string }>;

describe("expert cameo cards", () => {
  it("keeps cameo cards in the default draft pool and can hide them with a filter", () => {
    setExpertRatings(cards as never);
    expect(expertRatingCount()).toBe(3516);

    const cameo = cards.find((card) => card.cameo && card.name.includes("Di María"));
    expect(cameo).toBeTruthy();

    const mode = { ...getPresetMode("all-time-any"), ratingBasis: "season" as const, year: 2014 };
    const pool = buildDraftPool(mode);
    expect(pool.some((card) => card.cameo)).toBe(true);

    const hidden = buildDraftPool(mode, { excludeCameos: true });
    expect(hidden.some((card) => card.cameo)).toBe(false);
    expect(hidden.length).toBeLessThan(pool.length);

    const historical = ratePlayerByIdForSeason("angel-di-maria", "2014", mode);
    expect(historical).not.toBeNull();
    expect(historical!.cameo).toBe(true);
    expect(historical!.expertConfidence).toBe("low");
    expect(cameoBadgeLabel(historical!)).toMatch(/app/i);
  });
});