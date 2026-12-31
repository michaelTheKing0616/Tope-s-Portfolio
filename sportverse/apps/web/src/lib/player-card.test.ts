import type { RatedPlayerCard } from "@sportverse/draftballer-types";
import { describe, expect, it } from "vitest";
import { playerCardFaceHtml } from "./player-card.js";

describe("player card face", () => {
  it("does not surface cameo metadata on the card", () => {
    const card = {
      playerId: "angel-di-maria",
      name: "Ángel Di María",
      position: "W",
      nationality: "Argentina",
      ovr: 86,
      tier: "gold",
      confidence: "low",
      cameo: true,
      expertReason: "One Madrid appearance before the move.",
      attributes: { pac: 90, sho: 82, pas: 84, dri: 88, def: 40, phy: 72 },
      breakdown: {
        clubOvrRaw: 86,
        intlOvrRaw: 86,
        clubWeight: 1,
        intlWeight: 0,
      },
    } as RatedPlayerCard;

    const html = playerCardFaceHtml(card);
    expect(html).not.toMatch(/cameo/i);
    expect(html).not.toMatch(/db-cameo-tag/);
  });
});