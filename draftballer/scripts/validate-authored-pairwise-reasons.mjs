#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSnapshotFromDir } from "../packages/data/src/load-snapshot.js";
import {
  loadAuthoredPairwiseDir,
  validateAuthoredReasonAlignment,
} from "../packages/rating/src/authored-pairwise.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";

const root = draftballerRoot();
const dir = path.join(root, "data/curated/m1b-pairwise-authored");
const snapId = "v1-m1-coverage-1-2026-12-29";
const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
const namesByPlayerId = new Map(
  bundle.clubSeasonMembersCcBySa.map((m) => [m.playerId, m.displayName ?? ""]),
);

const pairs = loadAuthoredPairwiseDir(dir);
const report = validateAuthoredReasonAlignment(pairs, namesByPlayerId);

console.log(
  "authored-pairwise-reasons:",
  `${report.aligned}/${report.total} aligned`,
  report.contestedExcluded ? `(${report.contestedExcluded} contested excluded)` : "",
);

if (report.failures.length > 0) {
  for (const f of report.failures.slice(0, 20)) {
    console.error(" ", f.pairKey, f.missing);
  }
  process.exit(1);
}