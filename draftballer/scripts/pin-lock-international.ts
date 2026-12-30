#!/usr/bin/env npx tsx
/** One-off: pin international squad pages listed in sources.lock.json. */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { fetchWikipediaHtml, writePinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";

const root = draftballerRoot();
const lock = JSON.parse(
  fs.readFileSync(path.join(root, "data/sources.lock.json"), "utf8"),
) as {
  wikipedia: Record<string, { title: string; revisionId: number }>;
};

const ids = ["euro-2004", "world-cup-2022"];
for (const id of ids) {
  const e = lock.wikipedia[id];
  if (!e?.revisionId) throw new Error(`missing lock entry ${id}`);
  const pin = await fetchWikipediaHtml(e.title, e.revisionId);
  writePinnedWikipediaParse(id, pin);
  console.log("pinned", id, pin.meta.title, pin.meta.revisionId);
}