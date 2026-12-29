#!/usr/bin/env node
/**
 * Rebuild snapshot from data/sources.lock.json pins (+ Wikidata fixture) and fail on drift
 * vs the committed snapshot tree. Ignores volatile manifest fields only.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SNAPSHOT_ID = "v1-curated-2026-12-29-m1review";
const committedDir = path.join(root, "data", "snapshots", SNAPSHOT_ID);
const VOLATILE_MANIFEST_KEYS = new Set([
  "pipelineGitSha",
  "builtAt",
  "builtAtIso",
  "generatedAt",
]);

function loadJson(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function stableStringify(obj) {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(stableStringify).join(",")}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

function normalizeJsonFile(relPath, data) {
  if (relPath === "manifest.json" && data && typeof data === "object") {
    const copy = { ...data };
    for (const k of VOLATILE_MANIFEST_KEYS) delete copy[k];
    return copy;
  }
  return data;
}

function listJsonFiles(dir, base = dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listJsonFiles(full, base));
    else if (ent.name.endsWith(".json")) out.push(path.relative(base, full));
  }
  return out.sort();
}

if (!fs.existsSync(committedDir)) {
  console.error(`snapshot-drift: missing committed snapshot at ${committedDir}`);
  process.exit(1);
}

const build = spawnSync("npm", ["run", "pipeline", "--", SNAPSHOT_ID], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, DRAFTBALLER_ROOT: root },
});
if (build.status !== 0) {
  console.error("snapshot-drift: pipeline rebuild failed");
  process.exit(build.status ?? 1);
}

const rebuiltDir = path.join(root, "data", "snapshots", SNAPSHOT_ID);
const relFiles = listJsonFiles(committedDir);
let failed = false;

for (const rel of relFiles) {
  const a = path.join(committedDir, rel);
  const b = path.join(rebuiltDir, rel);
  if (!fs.existsSync(b)) {
    console.error(`snapshot-drift: missing rebuilt file ${rel}`);
    failed = true;
    continue;
  }
  const normA = normalizeJsonFile(rel, loadJson(a));
  const normB = normalizeJsonFile(rel, loadJson(b));
  if (stableStringify(normA) !== stableStringify(normB)) {
    console.error(`snapshot-drift: content mismatch ${rel}`);
    failed = true;
  }
}

if (failed) {
  console.error(
    `snapshot-drift: committed ${SNAPSHOT_ID} does not match lock-pin rebuild (volatile manifest keys ignored)`,
  );
  process.exit(1);
}

console.log(`snapshot-drift: OK — ${relFiles.length} JSON files match for ${SNAPSHOT_ID}`);