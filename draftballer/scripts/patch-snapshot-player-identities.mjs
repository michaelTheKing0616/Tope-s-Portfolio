#!/usr/bin/env node
/** Add identitiesByQid rows for snapshot playersCc0 QIDs missing from fixture (single write). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const playersPath = path.join(
  root,
  "data/snapshots/v1-m1-coverage-1-2026-12-29/cc0/players.json",
);

const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
fixture.identitiesByQid = fixture.identitiesByQid ?? {};
const players = JSON.parse(fs.readFileSync(playersPath, "utf8"));

const { writeWikidataFixtureBundle } = await import(
  "../packages/pipeline/src/sources/wikidata.ts"
);

let added = 0;
let skipped = 0;
for (const p of players) {
  const q = p.wikidataQid;
  if (!q || fixture.identitiesByQid[q]) continue;
  const nats = (p.nationalities ?? []).filter((n) => n && n !== "Unknown");
  if (!nats.length) {
    skipped++;
    continue;
  }
  let birthDate;
  if (typeof p.birthDate === "string") {
    const m = p.birthDate.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) birthDate = m[1];
  }
  fixture.identitiesByQid[q] = {
    qid: q,
    displayName: p.displayName ?? q,
    nationalities: nats,
    positions: p.positions ?? [],
    ...(birthDate ? { birthDate } : {}),
  };
  added++;
}

writeWikidataFixtureBundle(fixture, root);
console.log("added", added, "skipped no nationality", skipped, "identities total", Object.keys(fixture.identitiesByQid).length);