#!/usr/bin/env node
/** One-off helper: fill html-assertions.json row stats from parser (for hand review). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wiki = path.join(root, "tests/fixtures/wikipedia");
const specPath = path.join(wiki, "html-assertions.json");
const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));

const { extractSquadRowsFromSeasonHtml, extractInternationalSquadsFromHtml } = await import(
  path.join(root, "packages/pipeline/src/sources/wikipedia.ts")
);
const { namesMatchLoose } = await import(path.join(root, "packages/data/src/text-match.ts"));

function findRow(rows, name) {
  return rows.find(
    (r) => namesMatchLoose(r.displayName, name) || namesMatchLoose(r.wikipediaPlayerTitle ?? "", name),
  );
}

for (const c of spec.cases) {
  const html = fs.readFileSync(path.join(wiki, c.fixture, "page.html"), "utf8");
  if (c.fixture.includes("tournaments/")) {
    const flat = extractInternationalSquadsFromHtml(html).flatMap((s) =>
      s.rows.map((r) => ({ ...r, nationHeading: s.nationHeading })),
    );
    for (const want of c.rows) {
      const section = extractInternationalSquadsFromHtml(html).find((s) =>
        s.rows.some((r) => findRow([r], want.name)),
      );
      const got = findRow(flat, want.name);
      if (!got) throw new Error(`missing ${want.name} in ${c.fixture}`);
      want.position = got.positions[0] ?? "unknown";
      want.appearances = got.appearances ?? null;
      want.goals = got.goals ?? null;
      want.nationality = section?.nationHeading ?? null;
      want.provenance = {
        table: "international squad wikitable",
        columns: "Caps (career at tournament), Goals (career)",
        nationSection: section?.nationHeading,
      };
    }
    continue;
  }
  const parsed = extractSquadRowsFromSeasonHtml(html);
  for (const want of c.rows) {
    const got = findRow(parsed, want.name);
    if (!got) throw new Error(`missing ${want.name} in ${c.fixture}`);
    want.position = got.positions[0] ?? "unknown";
    want.appearances = got.appearances ?? null;
    want.goals = got.goals ?? null;
    want.nationality = got.nationality ?? null;
    want.provenance = want.provenance ?? {
      table: "season squad / appearances grid",
      columns: "Total Apps, Total Goals (all competitions season)",
    };
  }
}

fs.writeFileSync(specPath, `${JSON.stringify(spec, null, 2)}\n`);
console.log("wrote", specPath);