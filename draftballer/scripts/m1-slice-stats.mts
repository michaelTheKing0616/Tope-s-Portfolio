import fs from "node:fs";
import { readPinnedWikipediaParse, extractSquadRowsFromSeasonHtml } from "../packages/pipeline/src/sources/wikipedia.js";

const id = process.argv[2]!;
const htmlFile = process.argv[3];
const pin = htmlFile ? null : readPinnedWikipediaParse(id);
const html = htmlFile ? fs.readFileSync(htmlFile, "utf8") : pin?.html;
if (!html) throw new Error("no html");

const rows = extractSquadRowsFromSeasonHtml(html);
console.log({
  id,
  rows: rows.length,
  multi: rows.filter((r) => r.fromMultiCompGrid).length,
  withApps: rows.filter((r) => r.appearances != null).length,
  sample: rows.slice(0, 3).map((r) => ({
    name: r.displayName,
    apps: r.appearances,
    multi: r.fromMultiCompGrid,
  })),
});