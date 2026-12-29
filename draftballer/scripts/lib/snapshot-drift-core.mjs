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

/**
 * Compare rebuilt snapshot dir (paths relative to snapshot root) to git at ref.
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function compareRebuiltToGit({
  repoRoot,
  draftballerRel,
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

  const rebuiltRel = listJsonFiles(rebuiltSnapshotDir);
  const committedSet = new Set(committedRelPaths);
  const rebuiltSet = new Set(rebuiltRel);

  for (const rel of committedRelPaths) {
    if (!rebuiltSet.has(rel)) {
      errors.push(`missing rebuilt file ${rel}`);
    }
  }
  for (const rel of rebuiltRel) {
    if (!committedSet.has(rel)) {
      errors.push(`extra rebuilt file ${rel}`);
    }
  }

  for (const rel of committedRelPaths) {
    if (!rebuiltSet.has(rel)) continue;
    const normA = normalizeJsonFile(rel, readGitJson(repoRoot, draftballerRel, snapshotId, rel, ref));
    const normB = normalizeJsonFile(rel, JSON.parse(fs.readFileSync(path.join(rebuiltSnapshotDir, rel), "utf8")));
    if (stableStringify(normA) !== stableStringify(normB)) {
      errors.push(`content mismatch ${rel}`);
    }
  }

  return { ok: errors.length === 0, errors };
}