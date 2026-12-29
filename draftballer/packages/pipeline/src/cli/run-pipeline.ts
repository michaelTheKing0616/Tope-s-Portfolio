#!/usr/bin/env node
import { runPipeline } from "../build/build-snapshot.js";

function readSnapshotIdArg(argv: string[]): string | undefined {
  const flagIdx = argv.indexOf("--snapshot-id");
  if (flagIdx >= 0 && argv[flagIdx + 1]) return argv[flagIdx + 1];
  const positional = argv.find((a) => a && !a.startsWith("-"));
  return positional;
}

const snapshotId = readSnapshotIdArg(process.argv.slice(2));
const id = await runPipeline(snapshotId ? { snapshotId } : undefined);
console.log(`Snapshot written: data/snapshots/${id}`);