#!/usr/bin/env npx tsx
import fs from "node:fs";
import path from "node:path";
import { namesMatchLoose } from "@draftballer/data";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { extractSquadRowsFromSeasonHtml } from "../packages/pipeline/src/sources/wikipedia.js";

const root = draftballerRoot();
const wiki = path.join(root, "tests/fixtures/wikipedia");
const specPath = path.join(wiki, "parser-squad-assertions.json");
const handPath = path.join(wiki, "hand-checked-pre1990-html.json");
const spec = JSON.parse(fs.readFileSync(specPath, "utf8")) as {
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
const hand = JSON.parse(fs.readFileSync(handPath, "utf8")) as typeof spec;

function syncCases(cases: typeof spec.cases, _label: string): void {
for (const c of cases) {
  if (c.fixture.includes("tournaments/")) continue;
  const html = fs.readFileSync(path.join(wiki, c.fixture, "page.html"), "utf8");
  const parsed = extractSquadRowsFromSeasonHtml(html);
  for (const row of c.rows) {
    const got = parsed.find(
      (r) => namesMatchLoose(r.displayName, row.name) || namesMatchLoose(r.wikipediaPlayerTitle ?? "", row.name),
    );
    if (!got) {
      console.warn("missing", c.fixture, row.name);
      continue;
    }
    row.position = got.positions[0] ?? row.position;
    row.appearances = got.appearances ?? null;
    row.goals = got.goals ?? null;
    if (row.nationality !== undefined && !c.fixture.includes("tournaments")) {
      row.nationality = got.nationality ?? null;
    }
  }
}
}

syncCases(spec.cases, "parser-squad-assertions");
syncCases(hand.cases, "hand-checked-pre1990");
fs.writeFileSync(specPath, JSON.stringify(spec, null, 2) + "\n");
fs.writeFileSync(handPath, JSON.stringify(hand, null, 2) + "\n");
console.log("synced", specPath, "and", handPath);