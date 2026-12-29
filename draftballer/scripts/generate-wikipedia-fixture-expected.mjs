#!/usr/bin/env node
/** Regenerate squad.expected.json from committed page.html (run after intentional parser changes). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  extractInternationalSquadsFromHtml,
  extractSquadRowsFromSeasonHtml,
} from "../packages/pipeline/src/sources/wikipedia.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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

function normalizeIntlRow(r) {
  return {
    displayName: r.displayName,
    wikipediaPlayerTitle: r.wikipediaPlayerTitle ?? null,
    positions: r.positions,
    shirtNumber: r.shirtNumber ?? null,
    appearances: r.appearances ?? null,
    goals: r.goals ?? null,
    starts: null,
    statsIncomplete: r.statsIncomplete,
  };
}

const bases = [
  "tests/fixtures/wikipedia/golden/club-seasons",
  "tests/fixtures/wikipedia/held-out/club-seasons",
  "tests/fixtures/wikipedia/golden/tournaments",
  "tests/fixtures/wikipedia/held-out/tournaments",
];

for (const base of bases) {
  const full = path.join(root, base);
  for (const id of fs.readdirSync(full)) {
    const dir = path.join(full, id);
    if (!fs.statSync(dir).isDirectory()) continue;
    const htmlPath = path.join(dir, "page.html");
    const html = fs.readFileSync(htmlPath, "utf8");
    const out = path.join(dir, "squad.expected.json");
    if (base.includes("tournaments")) {
      const sections = extractInternationalSquadsFromHtml(html).map((s) => ({
        nationHeading: s.nationHeading,
        rows: s.rows.map(normalizeIntlRow),
      }));
      fs.writeFileSync(out, `${JSON.stringify({ sections }, null, 2)}\n`);
      const n = sections.reduce((a, s) => a + s.rows.length, 0);
      console.log("intl", id, sections.length, "nations", n, "players");
    } else {
      const rows = extractSquadRowsFromSeasonHtml(html).map(normalizeClubRow);
      fs.writeFileSync(out, `${JSON.stringify({ rows }, null, 2)}\n`);
      console.log("club", id, rows.length);
    }
  }
}