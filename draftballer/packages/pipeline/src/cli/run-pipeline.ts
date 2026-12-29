#!/usr/bin/env node
import { runPipeline } from "../build/build-snapshot.js";

const snapshotId = process.argv[2];
const id = await runPipeline(snapshotId ? { snapshotId } : undefined);
console.log(`Snapshot written: data/snapshots/${id}`);