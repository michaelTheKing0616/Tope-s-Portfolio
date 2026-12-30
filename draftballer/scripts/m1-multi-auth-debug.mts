import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";
import {
  extractSquadRowsFromSeasonHtml,
  readPinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";

const arg = process.argv[2]!;
let html: string;
if (arg.endsWith(".html")) {
  html = fs.readFileSync(arg, "utf8");
} else {
  html = readPinnedWikipediaParse(arg)?.html ?? "";
}
if (!html) throw new Error("no html");
const rows = extractSquadRowsFromSeasonHtml(html);
console.log({
  arg,
  rows: rows.length,
  withApps: rows.filter((r) => r.appearances != null).length,
  maxApps: Math.max(...rows.map((r) => r.appearances ?? 0)),
});