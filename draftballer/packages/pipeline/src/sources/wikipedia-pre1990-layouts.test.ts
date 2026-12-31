import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractSquadRowsFromSeasonHtml } from "./wikipedia.js";
import { auditClubSquadRowCoverage } from "./wikipedia-squad-audit.js";

const wiki = path.resolve(import.meta.dirname, "../../../..", "tests/fixtures/wikipedia");
const spec = JSON.parse(
  fs.readFileSync(path.join(wiki, "pre-1990-club-layouts.json"), "utf8"),
) as {
  fixtures: Array<{ path: string; minRows?: number; expectNoSquad?: boolean; note?: string }>;
};

describe("pre-1990 club-season Wikipedia layouts", () => {
  expect(spec.fixtures.length).toBeGreaterThanOrEqual(10);
  for (const fx of spec.fixtures) {
    it(fx.path, () => {
      const htmlPath = path.join(wiki, fx.path, "page.html");
      expect(fs.existsSync(htmlPath), `missing fixture HTML for ${fx.path}`).toBe(true);
      const html = fs.readFileSync(htmlPath, "utf8");
      const rows = extractSquadRowsFromSeasonHtml(html);
      if (fx.expectNoSquad) {
        expect(rows.length, fx.note ?? "no squad on page").toBe(0);
        return;
      }
      const min = fx.minRows ?? 1;
      expect(rows.length, `expected ≥${min} squad rows`).toBeGreaterThanOrEqual(min);
      const audit = auditClubSquadRowCoverage(html);
      expect(
        audit.exclusions.filter((e) => e.reason === "LINK_IN_SQUAD_SECTION_NOT_IN_PARSED_OUTPUT"),
      ).toHaveLength(0);
    });
  }
});