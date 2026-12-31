import fs from "node:fs";
import path from "node:path";
import { namesMatchLoose } from "@draftballer/data";
import { describe, expect, it } from "vitest";
import {
  extractInternationalSquadsFromHtml,
  extractSquadRowsFromSeasonHtml,
} from "./wikipedia.js";
import { isAllowedSquadPosition } from "./wikipedia-table-utils.js";

const root = path.resolve(import.meta.dirname, "../../../..");
const wiki = path.join(root, "tests/fixtures/wikipedia");
const spec = JSON.parse(
  fs.readFileSync(path.join(wiki, "parser-squad-assertions.json"), "utf8"),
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
      provenance?: { table?: string; columns?: string; nationSection?: string };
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

function assertRowMatches(
  got: NonNullable<ReturnType<typeof findRow>>,
  want: (typeof spec.cases)[number]["rows"][number],
  options: { international?: boolean; nationHeading?: string | null },
) {
  if (want.position !== "unknown") {
    expect(isAllowedSquadPosition(want.position), `${want.name} position ${want.position}`).toBe(
      true,
    );
  }
  expect(got.positions[0], want.name).toBe(want.position);
  expect(got.appearances ?? null, want.name).toBe(want.appearances);
  expect(got.goals ?? null, want.name).toBe(want.goals);
  if (options.international) {
    expect(options.nationHeading ?? null, `${want.name} nation section`).toBe(want.nationality);
  } else {
    expect(got.nationality ?? null, want.name).toBe(want.nationality);
  }
}

describe("parser-squad-assertions.json (expected parser output)", () => {
  const handChecked = JSON.parse(
    fs.readFileSync(path.join(wiki, "hand-checked-pre1990-html.json"), "utf8"),
  ) as { cases: Array<{ rows: unknown[] }> };
  const rowCount =
    spec.cases.reduce((n, c) => n + c.rows.length, 0) +
    handChecked.cases.reduce((n, c) => n + c.rows.length, 0);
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
        for (const want of c.rows) {
          const section = sections.find((s) =>
            s.rows.some((r) => findRow([r], want.name)),
          );
          const got = findRow(sections.flatMap((s) => s.rows), want.name);
          expect(got, want.name).toBeDefined();
          assertRowMatches(got!, want, {
            international: true,
            nationHeading: section?.nationHeading ?? null,
          });
          expect(want.provenance?.table, want.name).toBeTruthy();
        }
        return;
      }
      const parsed = extractSquadRowsFromSeasonHtml(html);
      if (c.expectedSquadSize != null) {
        expect(parsed.length).toBeGreaterThanOrEqual(Math.min(c.expectedSquadSize, 11));
      }
      for (const want of c.rows) {
        const got = findRow(parsed, want.name);
        expect(got, want.name).toBeDefined();
        assertRowMatches(got!, want, { international: false });
        expect(want.provenance?.columns, want.name).toBeTruthy();
      }
    });
  }
});