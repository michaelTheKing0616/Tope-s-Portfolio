#!/usr/bin/env node
/** Joins index-aligned hand reason lines with pair keys into batch JSONL. Does not invent winners or reasons. */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

function assignPairSplit(positionBucket, pairKey, seed = "m1b-pair-split-v2") {
  const h = createHash("sha256").update(`${seed}:${positionBucket}:${pairKey}`).digest();
  const v = h.readUInt32BE(0) % 100;
  return v < 34 ? "held-out" : "tuning";
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const keys = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1b-pairwise-authored/_pair-keys.json"), "utf8"),
);
const reasonLines = fs
  .readFileSync(path.join(root, "data/curated/m1b-pairwise-authored/hand-reasons-all.txt"), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"));

if (reasonLines.length < keys.length) {
  throw new Error(`need ${keys.length} reason lines, got ${reasonLines.length}`);
}
if (reasonLines.length > keys.length) {
  throw new Error(`too many reason lines: ${reasonLines.length} > ${keys.length}`);
}

const outDir = path.join(root, "data/curated/m1b-pairwise-authored");
fs.mkdirSync(outDir, { recursive: true });

const rows = keys.map((k, i) => {
  const id = `${k.hi}\0${k.hiCs}\0${k.lo}\0${k.loCs}`;
  return {
    higherPlayerId: k.hi,
    higherClubSeasonId: k.hiCs,
    lowerPlayerId: k.lo,
    lowerClubSeasonId: k.loCs,
    positionGroup: k.bucket,
    confidence: k.conf === "moderate" ? "moderate" : "strong",
    contested: false,
    split: assignPairSplit(k.bucket, id),
    reason: reasonLines[i],
  };
});

const batchSize = 50;
let batch = 0;
for (let i = 0; i < rows.length; i += batchSize) {
  batch += 1;
  const slice = rows.slice(i, i + batchSize);
  fs.writeFileSync(
    path.join(outDir, `batch-${String(batch).padStart(3, "0")}.jsonl`),
    `${slice.map((r) => JSON.stringify(r)).join("\n")}\n`,
  );
}
console.log(`joined ${rows.length} pairs into ${batch} jsonl batches`);
const held = rows.filter((r) => r.split === "held-out").length;
console.log(`held-out ${held} / ${rows.length} = ${((held / rows.length) * 100).toFixed(1)}%`);