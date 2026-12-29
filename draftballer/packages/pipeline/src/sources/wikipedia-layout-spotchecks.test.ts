import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  extractSquadRowsFromSeasonHtml,
  isAcceptableClubSeasonTitle,
  resolveWikipediaTitle,
} from "./wikipedia.js";
import { isAllowedSquadPosition } from "./wikipedia-table-utils.js";

const wiki = path.resolve(import.meta.dirname, "../../../..", "tests/fixtures/wikipedia");

describe("layout spot-checks (Review 4)", () => {
  it("fulham 2009-10 — no disallowed position tokens", () => {
    const html = fs.readFileSync(
      path.join(wiki, "held-out/club-seasons/fulham-2009-10/page.html"),
      "utf8",
    );
    const rows = extractSquadRowsFromSeasonHtml(html);
    expect(rows.length).toBeGreaterThan(20);
    for (const r of rows) {
      for (const p of r.positions) {
        expect(isAllowedSquadPosition(p), `${r.displayName}: ${p}`).toBe(true);
      }
    }
  });

  it("chelsea 1965-66 — no squad section on locked page", () => {
    const html = fs.readFileSync(
      path.join(wiki, "held-out/club-seasons/chelsea-1965-66/page.html"),
      "utf8",
    );
    expect(extractSquadRowsFromSeasonHtml(html).length).toBe(0);
  });

  it("resolveWikipediaTitle normalizes dashes and follows redirects", async () => {
    const title = await resolveWikipediaTitle("1998-99 Liverpool F.C. season");
    expect(title).toBe("1998–99 Liverpool F.C. season");
  }, 20_000);

  it("isAcceptableClubSeasonTitle requires club token and season suffix", () => {
    expect(
      isAcceptableClubSeasonTitle(
        "1977–78 Bundesliga",
        "1977-78 Borussia Monchengladbach season",
      ),
    ).toBe(false);
    expect(
      isAcceptableClubSeasonTitle(
        "1977–78 Borussia Mönchengladbach season",
        "1977-78 Borussia Monchengladbach season",
      ),
    ).toBe(true);
  });

  it("rejects league-season search hits that omit the club name", async () => {
    await expect(
      resolveWikipediaTitle("1977-78 Borussia Monchengladbach season"),
    ).rejects.toThrow(/not found/i);
  }, 30_000);

});