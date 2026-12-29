import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  DEFAULT_SNAPSHOT_ID,
  compareRebuiltToGit,
  gitCommittedSnapshotJsonPaths,
} from "./lib/snapshot-drift-core.mjs";

const draftballerRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(draftballerRoot, "..");
const draftballerRel = path.relative(repoRoot, draftballerRoot).replace(/\\/g, "/");

test("compareRebuiltToGit fails when rebuilt file is tampered", () => {
  const snapshotId = DEFAULT_SNAPSHOT_ID;
  const committed = gitCommittedSnapshotJsonPaths(repoRoot, draftballerRel, snapshotId);
  assert.ok(committed.length > 0, "expected committed snapshot JSON in git");

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "snapshot-drift-test-"));
  for (const rel of committed) {
    const gitPath = `${draftballerRel}/data/snapshots/${snapshotId}/${rel}`;
    const text = fs.readFileSync(path.join(draftballerRoot, "data/snapshots", snapshotId, rel), "utf8");
    const dest = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, text);
  }

  const manifestPath = path.join(tmp, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.rowCounts = { ...manifest.rowCounts, playersCc0: (manifest.rowCounts.playersCc0 ?? 0) + 1 };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  const result = compareRebuiltToGit({
    repoRoot,
    draftballerRel,
    snapshotId,
    rebuiltSnapshotDir: tmp,
    ref: "HEAD",
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes("manifest.json")));
});