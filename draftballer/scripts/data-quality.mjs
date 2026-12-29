#!/usr/bin/env node
/** Offline snapshot + parser integrity checks (no network). */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertSnapshotIntegrity, loadLatestSnapshot } from "@draftballer/data";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.DRAFTBALLER_ROOT = root;

const bundle = loadLatestSnapshot(root);
assertSnapshotIntegrity(bundle);
console.log("data-quality: snapshot integrity OK for", bundle.manifest.snapshotId);