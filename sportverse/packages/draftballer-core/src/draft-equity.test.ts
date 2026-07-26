import { describe, expect, it } from "vitest";
import {
  beatPercentile,
  draftSlotValue,
  estimateDailyBeat,
  rankAmongOvrs,
  snakeSeatEquity,
  syntheticDailyField,
} from "./draft-equity.js";
import { softmaxPickFromShortlist, valueOverReplacement } from "./bot-drafter.js";
import { vorpAuctionFairPrice } from "./draft-auction.js";
import type { RatedPlayerCard } from "@sportverse/draftballer-types";

function card(partial: Partial<RatedPlayerCard> & { playerId: string; ovr: number; position: RatedPlayerCard["position"] }): RatedPlayerCard {
  return {
    name: partial.name ?? partial.playerId,
    fameScore: 0,
    ...partial,
  } as RatedPlayerCard;
}

describe("draft equity (GDD §6–7)", () => {
  it("beatPercentile maps rank 1 of 100 to 99", () => {
    expect(beatPercentile(1, 100)).toBe(99);
  });

  it("beatPercentile maps last place to 0", () => {
    expect(beatPercentile(100, 100)).toBe(0);
  });

  it("draftSlotValue decays with pick index", () => {
    expect(draftSlotValue(0)).toBeGreaterThan(draftSlotValue(10));
  });

  it("snakeSeatEquity favors seat 0 over last seat in 4-drafter room", () => {
    const first = snakeSeatEquity(0, 4, 11);
    const last = snakeSeatEquity(3, 4, 11);
    expect(first).toBeGreaterThan(last);
  });
});

describe("bot drafter softmax / VORP (GDD §6.3)", () => {
  it("softmaxPickFromShortlist returns a shortlist member", () => {
    const shortlist = [{ score: 10, id: "a" }, { score: 8, id: "b" }, { score: 6, id: "c" }];
    let i = 0;
    const rng = () => {
      const vals = [0.01, 0.5, 0.99];
      return vals[i++ % vals.length]!;
    };
    const picked = softmaxPickFromShortlist(shortlist, rng, 4);
    expect(picked && ["a", "b", "c"].includes(picked.id)).toBe(true);
  });

  it("valueOverReplacement is positive for top peer", () => {
    const pool = [
      card({ playerId: "a", ovr: 90, position: "ST" }),
      card({ playerId: "b", ovr: 80, position: "ST" }),
      card({ playerId: "c", ovr: 78, position: "ST" }),
      card({ playerId: "d", ovr: 76, position: "ST" }),
      card({ playerId: "e", ovr: 74, position: "ST" }),
      card({ playerId: "f", ovr: 70, position: "ST" }),
      card({ playerId: "g", ovr: 68, position: "ST" }),
    ];
    const vorp = valueOverReplacement(pool[0]!, {
      openSlots: [{ id: "s0", position: "ST" }],
      candidates: pool,
      pool,
      pickedIds: new Set(),
      difficulty: "normal",
      seed: "t",
    });
    expect(vorp).toBeGreaterThan(0);
  });
});

describe("auction VORP fair price (GDD §6.2)", () => {
  it("prices elite surplus above replacement", () => {
    const pool = [
      card({ playerId: "a", ovr: 92, position: "ST" }),
      card({ playerId: "b", ovr: 80, position: "ST" }),
      card({ playerId: "c", ovr: 78, position: "ST" }),
      card({ playerId: "d", ovr: 76, position: "ST" }),
      card({ playerId: "e", ovr: 74, position: "ST" }),
      card({ playerId: "f", ovr: 72, position: "ST" }),
      card({ playerId: "g", ovr: 70, position: "ST" }),
    ];
    const elite = vorpAuctionFairPrice(92, "ST", pool, 2200);
    const mid = vorpAuctionFairPrice(74, "ST", pool, 2200);
    expect(elite).toBeGreaterThan(mid);
    expect(elite).toBeGreaterThanOrEqual(1);
  });
});

describe("offline daily beat estimate (D2)", () => {
  it("rankAmongOvrs puts higher OVR ahead", () => {
    expect(rankAmongOvrs(90, [88, 86, 84])).toEqual({ rank: 1, total: 4 });
    expect(rankAmongOvrs(84, [90, 88, 86])).toEqual({ rank: 4, total: 4 });
  });

  it("syntheticDailyField is deterministic per day", () => {
    expect(syntheticDailyField("2026-07-26")).toEqual(syntheticDailyField("2026-07-26"));
    expect(syntheticDailyField("2026-07-26")).not.toEqual(syntheticDailyField("2026-07-27"));
  });

  it("estimateDailyBeat prefers live peers and labels estimated", () => {
    const est = estimateDailyBeat(90, "2026-07-26", [80, 82, 84, 86]);
    expect(est.estimated).toBe(true);
    expect(est.rank).toBe(1);
    expect(est.beatPct).toBeGreaterThan(50);
  });
});
