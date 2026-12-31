#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { canonicalCountryLabel } = await import("../packages/data/src/known-countries.ts");

const players = JSON.parse(
  fs.readFileSync(
    path.join(root, "data/snapshots/v1-m1-coverage-1-2026-12-29/cc0/players.json"),
    "utf8",
  ),
);
const fixture = JSON.parse(
  fs.readFileSync(path.join(root, "data/fixtures/wikidata/pipeline-build.json"), "utf8"),
);
const by = fixture.identitiesByQid ?? {};
const qids = players
  .filter((p) => p.wikidataQid && !by[p.wikidataQid])
  .map((p) => p.wikidataQid);

async function labelForEntity(id) {
  const r = await fetch(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${id}&props=labels&languages=en&format=json`,
    { headers: { "User-Agent": "DraftBaller/0.1" } },
  );
  const d = await r.json();
  return d.entities?.[id]?.labels?.en?.value;
}

const unknown = new Set();
for (const q of qids) {
  const res = await fetch(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${q}&props=claims&format=json`,
    { headers: { "User-Agent": "DraftBaller/0.1" } },
  );
  const data = await res.json();
  const claims = data.entities?.[q]?.claims ?? {};
  for (const prop of ["P1532", "P27"]) {
    const id = claims[prop]?.[0]?.mainsnak?.datavalue?.value?.id;
    if (!id) continue;
    const lab = await labelForEntity(id);
    if (lab && !canonicalCountryLabel(lab)) unknown.add(lab);
  }
  await new Promise((r) => setTimeout(r, 100));
}
console.log([...unknown].sort().join("\n"));