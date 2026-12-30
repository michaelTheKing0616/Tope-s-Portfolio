#!/usr/bin/env npx tsx
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { extractInternationalSquadsFromHtml } from "../packages/pipeline/src/sources/wikipedia.js";

const paths = process.argv.slice(2);
if (!paths.length) {
  console.error("Usage: refresh-intl-golden-squad.ts <fixture-rel-path>...");
  process.exit(1);
}

const root = draftballerRoot();
const wikiFixturesRoot = path.join(root, "tests/fixtures/wikipedia");

for (const rel of paths) {
  const dir = path.join(wikiFixturesRoot, rel);
  const html = fs.readFileSync(path.join(dir, "page.html"), "utf8");
  const sections = extractInternationalSquadsFromHtml(html).map((s) => ({
    nationHeading: s.nationHeading,
    rows: s.rows.map((r) => ({
      displayName: r.displayName,
      wikipediaPlayerTitle: r.wikipediaPlayerTitle ?? null,
      positions: r.positions,
      shirtNumber: r.shirtNumber ?? null,
      appearances: r.appearances ?? null,
      goals: r.goals ?? null,
      starts: null,
      statsIncomplete: r.statsIncomplete,
    })),
  }));
  fs.writeFileSync(
    path.join(dir, "squad.expected.json"),
    `${JSON.stringify({ sections }, null, 2)}\n`,
  );
  const rowCount = sections.reduce((n, s) => n + s.rows.length, 0);
  console.log(`updated ${rel} ${sections.length} sections ${rowCount} rows`);
}