#!/usr/bin/env npx tsx
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { extractSquadRowsFromSeasonHtml } from "../packages/pipeline/src/sources/wikipedia.js";

const paths = process.argv.slice(2);
if (!paths.length) {
  console.error("Usage: refresh-club-golden-squad.ts <fixture-rel-path>...");
  process.exit(1);
}

const root = draftballerRoot();
const wikiFixturesRoot = path.join(root, "tests/fixtures/wikipedia");

type NormalizedRow = {
  displayName: string;
  wikipediaPlayerTitle: string | null;
  positions: string[];
  nationality?: string | null;
  shirtNumber?: number | null;
  appearances?: number | null;
  goals?: number | null;
  starts?: number | null;
  statsIncomplete: boolean;
};

function normalize(
  r: ReturnType<typeof extractSquadRowsFromSeasonHtml>[number],
): NormalizedRow {
  return {
    displayName: r.displayName,
    wikipediaPlayerTitle: r.wikipediaPlayerTitle ?? null,
    positions: r.positions,
    nationality: r.nationality ?? null,
    shirtNumber: r.shirtNumber ?? null,
    appearances: r.appearances ?? null,
    goals: r.goals ?? null,
    starts: r.starts ?? null,
    statsIncomplete: r.statsIncomplete,
  };
}

for (const rel of paths) {
  const dir = path.join(wikiFixturesRoot, rel);
  const html = fs.readFileSync(path.join(dir, "page.html"), "utf8");
  const rows = extractSquadRowsFromSeasonHtml(html).map(normalize);
  fs.writeFileSync(path.join(dir, "squad.expected.json"), JSON.stringify({ rows }, null, 2) + "\n");
  console.log("updated", rel, rows.length, "rows");
}