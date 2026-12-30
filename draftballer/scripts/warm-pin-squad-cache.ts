#!/usr/bin/env npx tsx
/** Parse every committed Wikipedia pin once and write data/pin-derived/squad-rows caches. */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { sourcesLockPath } from "../packages/pipeline/src/config/sources-lock.js";
import { extractSquadRowsFromSeasonHtml, readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";
import { sanitizeNationalityLabel } from "../packages/pipeline/src/sources/wikipedia-table-utils.js";
import { writePinSquadCache } from "../packages/pipeline/src/sources/pin-squad-cache.js";
import type { WikiFallbackLang } from "../packages/pipeline/src/sources/wikipedia-locale.js";

const root = draftballerRoot();
const lock = JSON.parse(fs.readFileSync(sourcesLockPath(root), "utf8")) as {
  wikipedia: Record<string, { revisionId: number }>;
};
const ids = Object.keys(lock.wikipedia);
let warmed = 0;
for (const id of ids) {
  const pin = readPinnedWikipediaParse(id);
  if (!pin?.html || !pin.meta.revisionId) continue;
  const lang = (pin.meta.wikiLanguage ?? "en") as WikiFallbackLang;
  const rows = extractSquadRowsFromSeasonHtml(pin.html, { wikiLanguage: lang }).map((r) => ({
    ...r,
    nationality: sanitizeNationalityLabel(r.nationality),
  }));
  writePinSquadCache(id, pin.meta.revisionId, pin.html, rows);
  warmed += 1;
}
console.log(`Warmed ${warmed} squad-row caches under data/pin-derived/squad-rows`);