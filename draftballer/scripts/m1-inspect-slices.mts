import * as cheerio from "cheerio";
import { readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";

const id = process.argv[2]!;
const pin = readPinnedWikipediaParse(id);
if (!pin) throw new Error("no pin");

const SQUAD_SECTION_HEADING =
  /^(current squad|first[- ]team squad|squad statistics|squad stats|squad|players|players used|players? statistics|appearances(?:\s+and\s+goals)?|squad, appearances and goals|squad list|roster|senior squad|team squad|first team)\s*$/i;

const html = pin.html;
const $ = cheerio.load(html);
$(".mw-parser-output")
  .find("div.mw-heading, h2, h3")
  .each((_, el) => {
    const headline = $(el).find(".mw-headline, h2, h3").first().text() || $(el).text();
    const text = headline.replace(/\s*\[edit\]\s*$/i, "").trim();
    if (SQUAD_SECTION_HEADING.test(text) || /stat|appear|squad/i.test(text)) {
      console.log(text.slice(0, 80), SQUAD_SECTION_HEADING.test(text) ? "MATCH" : "");
    }
  });