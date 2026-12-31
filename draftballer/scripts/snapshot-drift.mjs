#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_SNAPSHOT_ID,
  compareRebuiltToGitAndWorkingTree,
  gitCommittedSnapshotJsonPaths,
} from "./lib/snapshot-drift-core.mjs";

const draftballerRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(draftballerRoot, "..");
const draftballerRel = path.relative(repoRoot, draftballerRoot).replace(/\\/g, "/");
const SNAPSHOT_ID = process.env.DRAFTBALLER_SNAPSHOT_ID?.trim() || DEFAULT_SNAPSHOT_ID;
/** Derived from snapshot id unless explicitly overridden (0/1). */
const m1Coverage =
  process.env.DRAFTBALLER_M1_COVERAGE?.trim() ??
  (SNAPSHOT_ID.startsWith("v1-m1-coverage") ? "1" : "0");
console.error(
  `snapshot-drift: snapshotId=${SNAPSHOT_ID} DRAFTBALLER_M1_COVERAGE=${m1Coverage} (auto-derived unless env set)`,
);
const tmpParent = fs.mkdtempSync(path.join(os.tmpdir(), "draftballer-snapshot-drift-"));
const rebuiltParent = path.join(tmpParent, "out");

const build = spawnSync(
  "npm",
  ["run", "pipeline:run", "--", "--snapshot-id", SNAPSHOT_ID],
  {
  cwd: draftballerRoot,
  stdio: "inherit",
  env: {
    ...process.env,
    DRAFTBALLER_ROOT: draftballerRoot,
    DRAFTBALLER_SNAPSHOT_OUTPUT_PARENT: rebuiltParent,
    DRAFTBALLER_M1_COVERAGE: m1Coverage,
    DRAFTBALLER_OFFLINE: "1",
  },
  },
);
if (build.status !== 0) {
  console.error("snapshot-drift: pipeline rebuild failed");
  process.exit(build.status ?? 1);
}

const rebuiltSnapshotDir = path.join(rebuiltParent, SNAPSHOT_ID);
const committedPaths = gitCommittedSnapshotJsonPaths(repoRoot, draftballerRel, SNAPSHOT_ID, "HEAD");
const result = compareRebuiltToGitAndWorkingTree({
  repoRoot,
  draftballerRel,
  draftballerRoot,
  snapshotId: SNAPSHOT_ID,
  rebuiltSnapshotDir,
  ref: "HEAD",
});

if (!result.ok) {
  for (const err of result.errors) console.error(`snapshot-drift: ${err}`);
  console.error(
    `snapshot-drift: committed ${SNAPSHOT_ID} does not match lock-pin rebuild (volatile manifest keys ignored)`,
  );
  process.exit(1);
}

console.log(
  `snapshot-drift: OK — ${committedPaths.length} JSON files match git HEAD vs temp rebuild for ${SNAPSHOT_ID}`,
);