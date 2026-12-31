#!/usr/bin/env npx tsx
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { fetchWikipediaHtml, writePinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";

const pinId = process.argv[2];
if (!pinId) {
  console.error("Usage: pin-from-lock.ts <pinId>");
  process.exit(1);
}
const lock = JSON.parse(
  fs.readFileSync(path.join(draftballerRoot(), "data/sources.lock.json"), "utf8"),
) as { wikipedia: Record<string, { title: string; revisionId: number }> };
const entry = lock.wikipedia[pinId];
if (!entry) throw new Error(`no lock entry for ${pinId}`);
const pin = await fetchWikipediaHtml(entry.title, entry.revisionId, { pinId });
writePinnedWikipediaParse(pinId, pin);
console.log(pin.meta.title, pin.meta.revisionId);