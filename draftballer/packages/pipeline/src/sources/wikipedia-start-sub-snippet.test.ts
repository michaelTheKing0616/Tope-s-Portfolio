import { describe, expect, it } from "vitest";
import { extractSquadRowsFromSeasonHtml, readPinnedWikipediaParse } from "./wikipedia.js";

describe("start/sub per competition layout", () => {
  it("derives appearances from Start+Sub columns (Aston Villa 2015–16)", () => {
    const pin = readPinnedWikipediaParse("aston-villa-2015-16");
    expect(pin).toBeTruthy();
    const rows = extractSquadRowsFromSeasonHtml(pin!.html);
    const hutton = rows.find(
      (r) =>
        r.wikipediaPlayerTitle === "Alan Hutton" || /hutton/i.test(r.displayName),
    );
    expect(hutton?.allCompetitionAppearances ?? hutton?.appearances).toBeGreaterThanOrEqual(28);
  });
});