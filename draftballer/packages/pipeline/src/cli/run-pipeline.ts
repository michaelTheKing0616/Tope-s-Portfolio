#!/usr/bin/env node
import path from "node:path";
import { runPipeline } from "../build/build-snapshot.js";

function readSnapshotIdArg(argv: string[]): string | undefined {
  const flagIdx = argv.indexOf("--snapshot-id");
  if (flagIdx >= 0 && argv[flagIdx + 1]) return argv[flagIdx + 1];
  const positional = argv.find((a) => a && !a.startsWith("-"));
  return positional;
}

const snapshotId = readSnapshotIdArg(process.argv.slice(2));
const outParent = process.env.DRAFTBALLER_SNAPSHOT_OUTPUT_PARENT?.trim();
const id = await runPipeline({
  snapshotId: snapshotId || undefined,
  snapshotOutputParentDir: outParent || undefined,
});
const where = outParent ? path.join(outParent, id) : `data/snapshots/${id}`;
console.log(`Snapshot written: ${where}`);