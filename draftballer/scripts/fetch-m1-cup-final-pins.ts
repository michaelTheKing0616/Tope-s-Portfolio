/**
 * Pin Wikipedia cup final pages (M1 cup-finals.json). Network required once.
 */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { loadSourcesLock } from "../packages/pipeline/src/config/sources-lock.js";
import {
  fetchWikipediaHtml,
  writePinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";

const root = draftballerRoot();
const cfg = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1-cup-finals.json"), "utf8"),
) as { finals: Array<{ pinId: string; wikipediaTitle: string }> };
const lock = loadSourcesLock(root);

async function main() {
  for (const fin of cfg.finals) {
    const locked = lock?.wikipedia?.[fin.pinId];
    const { meta, html } = await fetchWikipediaHtml(fin.wikipediaTitle, locked?.revisionId, {
      pinId: fin.pinId,
    });
    writePinnedWikipediaParse(fin.pinId, { meta, html });
    console.log("pinned", fin.pinId, meta.title, meta.revisionId);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});