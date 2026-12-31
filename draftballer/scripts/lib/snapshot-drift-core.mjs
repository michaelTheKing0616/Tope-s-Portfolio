import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const DEFAULT_SNAPSHOT_ID = "v1-curated-2026-12-29-m1review";

export const VOLATILE_MANIFEST_KEYS = new Set([
  "pipelineGitSha",
  "builtAt",
  "builtAtIso",
  "generatedAt",
]);

export function stableStringify(obj) {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(stableStringify).join(",")}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export function normalizeJsonFile(relPath, data) {
  if (relPath === "manifest.json" && data && typeof data === "object") {
    const copy = { ...data };
    for (const k of VOLATILE_MANIFEST_KEYS) delete copy[k];
    return copy;
  }
  return data;
}

export function listJsonFiles(dir, base = dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listJsonFiles(full, base));
    else if (ent.name.endsWith(".json")) out.push(path.relative(base, full));
  }
  return out.sort();
}

/** Paths relative to draftballer/ e.g. data/snapshots/.../manifest.json */
export function gitCommittedSnapshotJsonPaths(repoRoot, draftballerRel, snapshotId, ref = "HEAD") {
  const gitPrefix = `${draftballerRel}/data/snapshots/${snapshotId}/`;
  const raw = execFileSync("git", ["ls-tree", "-r", "--name-only", ref, "--", gitPrefix], {
    cwd: repoRoot,
    encoding: "utf8",
  }).trim();
  return raw
    .split("\n")
    .filter((p) => p.endsWith(".json"))
    .map((p) => p.slice(gitPrefix.length))
    .filter(Boolean)
    .sort();
}

export function readGitJson(repoRoot, draftballerRel, snapshotId, relInSnapshot, ref = "HEAD") {
  const gitPath = `${draftballerRel}/data/snapshots/${snapshotId}/${relInSnapshot.replace(/\\/g, "/")}`;
  const text = execFileSync("git", ["show", `${ref}:${gitPath}`], {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
  });
  return JSON.parse(text);
}

export function committedSnapshotDir(draftballerRoot, snapshotId) {
  return path.join(draftballerRoot, "data/snapshots", snapshotId);
}

export function readWorkingTreeJson(draftballerRoot, snapshotId, relInSnapshot) {
  const full = path.join(committedSnapshotDir(draftballerRoot, snapshotId), relInSnapshot);
  return JSON.parse(fs.readFileSync(full, "utf8"));
}

function compareRebuiltToBaseline({
  baselineRelPaths,
  readBaselineJson,
  rebuiltSnapshotDir,
  labelPrefix = "",
}) {
  const errors = [];
  const rebuiltRel = listJsonFiles(rebuiltSnapshotDir);
  const baselineSet = new Set(baselineRelPaths);
  const rebuiltSet = new Set(rebuiltRel);

  for (const rel of baselineRelPaths) {
    if (!rebuiltSet.has(rel)) errors.push(`${labelPrefix}missing rebuilt file ${rel}`);
  }
  for (const rel of rebuiltRel) {
    if (!baselineSet.has(rel)) errors.push(`${labelPrefix}extra rebuilt file ${rel}`);
  }
  for (const rel of baselineRelPaths) {
    if (!rebuiltSet.has(rel)) continue;
    const normA = normalizeJsonFile(rel, readBaselineJson(rel));
    const normB = normalizeJsonFile(
      rel,
      JSON.parse(fs.readFileSync(path.join(rebuiltSnapshotDir, rel), "utf8")),
    );
    if (stableStringify(normA) !== stableStringify(normB)) {
      errors.push(`${labelPrefix}content mismatch ${rel}`);
    }
  }
  return errors;
}

/**
 * Compare rebuilt snapshot to git HEAD and to on-disk working tree (catches uncommitted edits).
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function compareRebuiltToGitAndWorkingTree({
  repoRoot,
  draftballerRel,
  draftballerRoot,
  snapshotId,
  rebuiltSnapshotDir,
  ref = "HEAD",
}) {
  const errors = [];
  let committedRelPaths;
  try {
    committedRelPaths = gitCommittedSnapshotJsonPaths(repoRoot, draftballerRel, snapshotId, ref);
  } catch (e) {
    return { ok: false, errors: [`git ls-tree failed: ${e}`] };
  }
  if (!committedRelPaths.length) {
    return { ok: false, errors: [`no committed JSON under data/snapshots/${snapshotId}`] };
  }

  errors.push(
    ...compareRebuiltToBaseline({
      baselineRelPaths: committedRelPaths,
      readBaselineJson: (rel) => readGitJson(repoRoot, draftballerRel, snapshotId, rel, ref),
      rebuiltSnapshotDir,
    }),
  );

  const workDir = committedSnapshotDir(draftballerRoot, snapshotId);
  if (fs.existsSync(workDir)) {
    const workingRelPaths = listJsonFiles(workDir);
    errors.push(
      ...compareRebuiltToBaseline({
        baselineRelPaths: workingRelPaths,
        readBaselineJson: (rel) => readWorkingTreeJson(draftballerRoot, snapshotId, rel),
        rebuiltSnapshotDir,
        labelPrefix: "working-tree ",
      }),
    );
  }

  return { ok: errors.length === 0, errors };
}

/** @deprecated use compareRebuiltToGitAndWorkingTree */
export function compareRebuiltToGit(params) {
  return compareRebuiltToGitAndWorkingTree({
    ...params,
    draftballerRoot: path.join(params.repoRoot, params.draftballerRel),
  });
}