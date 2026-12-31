import { describe, expect, it } from "vitest";
import { getPresetMode } from "./modes.js";
import { buildDraftPool, ratePlayerByIdForSeason } from "./pool.js";
import { expertRatingCount, setExpertRatings } from "./expert-ratings.js";
import { getClubSeasonSquad } from "@sportverse/sports-db";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const cards = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../sports-db/data/m1b-expert-ratings.json"), "utf8"),
) as Array<{ name: string; cameo?: boolean; clubSeasonId: string }>;

describe("expert cameo metadata", () => {
  it("drafts cameo club-season players like any other expert card (no pool filter)", () => {
    setExpertRatings(cards as never);
    expect(expertRatingCount()).toBe(3516);

    const mode = { ...getPresetMode("all-time-any"), ratingBasis: "season" as const, year: 2014 };
    const pool = buildDraftPool(mode);
    expect(pool.some((card) => card.cameo === true)).toBe(true);

    const madridSquad = getClubSeasonSquad("Real Madrid", "14/15");
    if (madridSquad.length) {
      expect(madridSquad).toContain("angel-di-maria");
    }

    const dimaria = pool.find(
      (card) => card.playerId === "angel-di-maria" && card.expertClubSeasonId === "real-madrid-2014-15",
    );
    expect(dimaria?.ovr).toBe(86);
    expect(dimaria?.cameo).toBe(true);
    expect(dimaria?.expertConfidence).toBe("low");

    const historical = ratePlayerByIdForSeason("angel-di-maria", "2014", mode);
    expect(historical).not.toBeNull();
    expect(historical!.ovr).toBe(86);
    expect(historical!.cameo).toBe(true);
    expect(historical!.expertConfidence).toBe("low");
    expect(historical!.expertReason?.length).toBeGreaterThan(10);
  });
});