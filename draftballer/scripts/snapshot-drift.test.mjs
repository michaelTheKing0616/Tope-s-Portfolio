import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  DEFAULT_SNAPSHOT_ID,
  compareRebuiltToGitAndWorkingTree,
  gitCommittedSnapshotJsonPaths,
  readGitJson,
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
    const text = fs.readFileSync(path.join(draftballerRoot, "data/snapshots", snapshotId, rel), "utf8");
    const dest = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, text);
  }

  const manifestPath = path.join(tmp, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.rowCounts = { ...manifest.rowCounts, playersCc0: (manifest.rowCounts.playersCc0 ?? 0) + 1 };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  const result = compareRebuiltToGitAndWorkingTree({
    repoRoot,
    draftballerRel,
    draftballerRoot,
    snapshotId,
    rebuiltSnapshotDir: tmp,
    ref: "HEAD",
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes("manifest.json")));
});

test("compareRebuiltToGitAndWorkingTree fails when working-tree snapshot is tampered", () => {
  const snapshotId = DEFAULT_SNAPSHOT_ID;
  const snapshotDir = path.join(draftballerRoot, "data/snapshots", snapshotId);
  const manifestPath = path.join(snapshotDir, "manifest.json");
  const backup = fs.readFileSync(manifestPath, "utf8");
  const manifest = JSON.parse(backup);
  manifest.rowCounts = { ...manifest.rowCounts, playersCc0: (manifest.rowCounts.playersCc0 ?? 0) + 999 };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  const committed = gitCommittedSnapshotJsonPaths(repoRoot, draftballerRel, snapshotId);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "snapshot-drift-wt-"));
  for (const rel of committed) {
    const norm = readGitJson(repoRoot, draftballerRel, snapshotId, rel, "HEAD");
    const dest = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, `${JSON.stringify(norm, null, 2)}\n`);
  }

  try {
    const result = compareRebuiltToGitAndWorkingTree({
      repoRoot,
      draftballerRel,
      draftballerRoot,
      snapshotId,
      rebuiltSnapshotDir: tmp,
      ref: "HEAD",
    });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((e) => e.startsWith("working-tree ") && e.includes("manifest.json")));
  } finally {
    fs.writeFileSync(manifestPath, backup);
  }
});