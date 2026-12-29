import fs from "node:fs";
import path from "node:path";
import { namesMatchLoose } from "@draftballer/data";
import { describe, expect, it } from "vitest";
import {
  extractInternationalSquadsFromHtml,
  extractSquadRowsFromSeasonHtml,
} from "./wikipedia.js";

const root = path.resolve(import.meta.dirname, "../../../..");
const wiki = path.join(root, "tests/fixtures/wikipedia");
const spec = JSON.parse(
  fs.readFileSync(path.join(wiki, "html-assertions.json"), "utf8"),
) as {
  cases: Array<{
    fixture: string;
    expectedSquadSize?: number;
    expectedNationCount?: number;
    rows: Array<{
      name: string;
      position: string;
      appearances: number | null;
      goals: number | null;
      nationality: string | null;
    }>;
  }>;
};

function findRow(parsed: ReturnType<typeof extractSquadRowsFromSeasonHtml>, name: string) {
  return parsed.find((r) => namesMatchLoose(r.displayName, name) || namesMatchLoose(r.wikipediaPlayerTitle ?? "", name));
}

describe("html-assertions.json (hand-maintained, not script-generated)", () => {
  const rowCount = spec.cases.reduce((n, c) => n + c.rows.length, 0);
  it(`documents at least 40 player rows (${rowCount})`, () => {
    expect(rowCount).toBeGreaterThanOrEqual(40);
  });

  for (const c of spec.cases) {
    it(c.fixture, () => {
      const html = fs.readFileSync(path.join(wiki, c.fixture, "page.html"), "utf8");
      if (c.fixture.includes("tournaments/")) {
        const sections = extractInternationalSquadsFromHtml(html);
        if (c.expectedNationCount != null) {
          expect(sections.length).toBe(c.expectedNationCount);
        }
        const flat = sections.flatMap((s) => s.rows);
        for (const want of c.rows) {
          expect(findRow(flat, want.name), want.name).toBeDefined();
        }
        return;
      }
      const parsed = extractSquadRowsFromSeasonHtml(html);
      for (const want of c.rows) {
        expect(findRow(parsed, want.name), want.name).toBeDefined();
      }
    });
  }
});