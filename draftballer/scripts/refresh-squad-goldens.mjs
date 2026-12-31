#!/usr/bin/env node
/** Rewrite squad.expected.json from current parser output (club fixtures only). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wiki = path.join(root, "tests/fixtures/wikipedia");
// Run via: npx tsx scripts/refresh-squad-goldens.mjs ...
const { extractSquadRowsFromSeasonHtml } = await import(
  "../packages/pipeline/src/sources/wikipedia.ts"
);

function normalizeClubRow(r) {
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

const dirs = process.argv.slice(2);
if (!dirs.length) {
  console.error("Usage: refresh-squad-goldens.mjs <fixture-path> ...");
  process.exit(1);
}

for (const rel of dirs) {
  const dir = path.join(wiki, rel);
  const html = fs.readFileSync(path.join(dir, "page.html"), "utf8");
  const rows = extractSquadRowsFromSeasonHtml(html).map(normalizeClubRow);
  fs.writeFileSync(
    path.join(dir, "squad.expected.json"),
    JSON.stringify({ rows }, null, 2) + "\n",
  );
  console.log("Wrote", rel, rows.length, "rows");
}