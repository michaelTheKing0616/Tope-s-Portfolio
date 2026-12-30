#!/usr/bin/env npx tsx
import { fetchWikipediaHtml, writePinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";

const [pinId, title] = process.argv.slice(2);
if (!pinId || !title) {
  console.error("Usage: pin-club-from-title.ts <pinId> <wikipedia-title>");
  process.exit(1);
}

async function main(): Promise<void> {
  const { meta, html } = await fetchWikipediaHtml(title, undefined, { pinId });
  writePinnedWikipediaParse(pinId, { meta, html });
  console.log({ pinId, title: meta.title, revisionId: meta.revisionId });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});