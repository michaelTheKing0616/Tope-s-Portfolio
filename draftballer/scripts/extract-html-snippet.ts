#!/usr/bin/env npx tsx
import fs from "node:fs";
import * as cheerio from "cheerio";

const [htmlPath, heading, outPath] = process.argv.slice(2);
if (!htmlPath || !heading || !outPath) {
  console.error("Usage: extract-html-snippet.ts <html-file> <heading> <out-file>");
  process.exit(1);
}
const html = fs.readFileSync(htmlPath, "utf8");
const $ = cheerio.load(html);
let start = -1;
$(".mw-parser-output")
  .find("h2, h3, .mw-headline")
  .each((_, el) => {
    const t = $(el).text().replace(/\s*\[edit\]\s*$/i, "").trim();
    if (t.toLowerCase() === heading.toLowerCase() && start < 0) {
      start = $.html(el).length ? html.indexOf($.html(el)) : -1;
    }
  });
if (start < 0) {
  console.error("heading not found", heading);
  process.exit(1);
}
const slice = html.slice(start, start + 80_000);
fs.mkdirSync(outPath.replace(/\/[^/]+$/, ""), { recursive: true });
fs.writeFileSync(
  outPath,
  `<div class="mw-parser-output">${slice}</div>`,
);
console.log("wrote", outPath, slice.length);