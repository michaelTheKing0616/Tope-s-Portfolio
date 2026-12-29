import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractSquadRowsFromSeasonHtml } from "./wikipedia.js";

const root = path.resolve(import.meta.dirname, "../../../..");
const wiki = path.join(root, "tests/fixtures/wikipedia");
const layouts = JSON.parse(
  fs.readFileSync(path.join(wiki, "pre-1990-club-layouts.json"), "utf8"),
) as { fixtures: Array<{ path: string; expectNoSquad?: boolean }> };

/** English "Players used" grids: Total apps column plus a trailing goals column (often icon-only header). */
function legacyPlayersUsedGoalsGrid(html: string): boolean {
  return /id="Players_used"/i.test(html) && /(?:fb-goal|soccerball_shade)/i.test(html);
}

/** Legacy "Total apps + icon goals" grids must not leave goals unset when apps are present. */
describe("pre-1990 club layouts — goals column after Total apps", () => {
  for (const { path: fixturePath, expectNoSquad } of layouts.fixtures) {
    if (expectNoSquad) continue;
    const html = fs.readFileSync(path.join(wiki, fixturePath, "page.html"), "utf8");
    if (!legacyPlayersUsedGoalsGrid(html)) continue;

    it(`${fixturePath} — parsed rows with apps have goals (including 0)`, () => {
      const rows = extractSquadRowsFromSeasonHtml(html);
      const offenders = rows.filter(
        (r) => r.appearances !== undefined && r.goals === undefined,
      );
      expect(offenders.map((r) => r.displayName)).toEqual([]);
    });
  }
});