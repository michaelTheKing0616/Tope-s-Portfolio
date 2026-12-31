import fs from "node:fs";
import path from "node:path";
import { namesMatchLoose } from "@draftballer/data";
import { describe, expect, it } from "vitest";
import { extractSquadRowsFromSeasonHtml } from "./wikipedia.js";

const root = path.resolve(import.meta.dirname, "../../../..");
const wiki = path.join(root, "tests/fixtures/wikipedia");
const spec = JSON.parse(
  fs.readFileSync(path.join(wiki, "hand-checked-pre1990-html.json"), "utf8"),
) as {
  cases: Array<{
    fixture: string;
    rows: Array<{
      name: string;
      position: string;
      appearances: number | null;
      goals: number | null;
      nationality: string | null;
    }>;
  }>;
};

function findRow(
  parsed: Array<{
    displayName: string;
    wikipediaPlayerTitle?: string;
    positions: string[];
    appearances?: number;
    goals?: number;
    nationality?: string;
  }>,
  name: string,
) {
  return parsed.find(
    (r) => namesMatchLoose(r.displayName, name) || namesMatchLoose(r.wikipediaPlayerTitle ?? "", name),
  );
}

describe("hand-checked-pre1990-html.json (values from HTML cells)", () => {
  for (const c of spec.cases) {
    it(c.fixture, () => {
      const html = fs.readFileSync(path.join(wiki, c.fixture, "page.html"), "utf8");
      const parsed = extractSquadRowsFromSeasonHtml(html);
      for (const want of c.rows) {
        const got = findRow(parsed, want.name);
        expect(got, want.name).toBeDefined();
        if (want.position !== "unknown") {
          expect(got!.positions[0], want.name).toBe(want.position);
        }
        expect(got!.appearances ?? null, want.name).toBe(want.appearances);
        expect(got!.goals ?? null, want.name).toBe(want.goals);
        expect(got!.nationality ?? null, want.name).toBe(want.nationality);
      }
    });
  }
});