#!/usr/bin/env node
console.error(
  "join-hand-reasons-to-jsonl.mjs is retired: reasons must live on each JSONL row (no index-aligned join).",
);
console.error("Use scripts/repair-authored-jsonl-from-f49.mjs only for historical recovery, then hand-edit batch-*.jsonl.");
process.exit(1);