import { createHash } from "node:crypto";

/** Seeded ~⅓ held-out split, stratified by position bucket (pair level). */
export function assignPairSplit(
  positionBucket: string,
  pairKey: string,
  seed = "m1b-pair-split-v2",
): "tuning" | "held-out" {
  const h = createHash("sha256").update(`${seed}:${positionBucket}:${pairKey}`).digest();
  const v = h.readUInt32BE(0) % 100;
  return v < 34 ? "held-out" : "tuning";
}

export function splitMixStats(
  rows: Array<{ split: "tuning" | "held-out"; positionBucket: string }>,
): {
  tuning: number;
  heldOut: number;
  byBucket: Record<string, { tuning: number; heldOut: number }>;
} {
  const byBucket: Record<string, { tuning: number; heldOut: number }> = {};
  let tuning = 0;
  let heldOut = 0;
  for (const r of rows) {
    const b = byBucket[r.positionBucket] ?? { tuning: 0, heldOut: 0 };
    if (r.split === "held-out") {
      heldOut += 1;
      b.heldOut += 1;
    } else {
      tuning += 1;
      b.tuning += 1;
    }
    byBucket[r.positionBucket] = b;
  }
  return { tuning, heldOut, byBucket };
}