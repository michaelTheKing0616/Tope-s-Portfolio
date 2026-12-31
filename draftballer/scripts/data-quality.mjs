#!/usr/bin/env node
/** Offline snapshot + parser integrity checks (no network). */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertSnapshotIntegrity, loadLatestSnapshot } from "@draftballer/data";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.DRAFTBALLER_ROOT = root;

const bundle = loadLatestSnapshot(root);
const wikidataFixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
assertSnapshotIntegrity(bundle, { wikidataFixturePath });
console.log("data-quality: snapshot integrity OK for", bundle.manifest.snapshotId);

import { execSync } from "node:child_process";
execSync("npx tsx scripts/validate-authored-pairwise-reasons.mjs", {
  cwd: root,
  stdio: "inherit",
});
execSync("node scripts/validate-m1b-expert-ratings.mjs", {
  cwd: root,
  stdio: "inherit",
});
execSync("node scripts/validate-m1b-expert-sanity.mjs", {
  cwd: root,
  stdio: "inherit",
});