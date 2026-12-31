#!/usr/bin/env node
/** CI: every M1B pool rating card has required explanation fields. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundlePath = path.join(root, "data/curated/m1b-ratings-untuned-v1.json");
if (!fs.existsSync(bundlePath)) {
  console.error("m1b-pool-card-scan: missing", bundlePath);
  process.exit(1);
}
const bundle = JSON.parse(fs.readFileSync(bundlePath, "utf8"));
const errors = [];
for (const r of bundle.ratings ?? []) {
  const ex = r.explanation;
  if (!ex) {
    errors.push(`${r.ratingId}: missing explanation`);
    continue;
  }
  if (typeof ex.confidence !== "number") errors.push(`${r.ratingId}: confidence`);
  if (!ex.teamStrength?.teamElo) errors.push(`${r.ratingId}: teamStrength`);
  if (!ex.playingTime) errors.push(`${r.ratingId}: playingTime`);
  if (!ex.sources?.length) errors.push(`${r.ratingId}: sources`);
  if (ex.attributes?.driEstimate !== true) errors.push(`${r.ratingId}: driEstimate label`);
  if (typeof ex.attributes?.pasEstimate !== "boolean") errors.push(`${r.ratingId}: pasEstimate label`);
  if (ex.withinLeagueValue == null) errors.push(`${r.ratingId}: withinLeagueValue`);
  if (!ex.leagueAdjustment) errors.push(`${r.ratingId}: leagueAdjustment`);
}
if (errors.length) {
  console.error(`m1b-pool-card-scan: ${errors.length} failures (first 20):`);
  for (const e of errors.slice(0, 20)) console.error(" ", e);
  process.exit(1);
}
console.log(`m1b-pool-card-scan: OK — ${bundle.ratings.length} cards`);