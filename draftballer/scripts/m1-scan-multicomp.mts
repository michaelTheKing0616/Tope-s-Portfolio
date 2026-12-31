import * as cheerio from "cheerio";
import { readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";

const id = process.argv[2]!;
const pin = readPinnedWikipediaParse(id);
if (!pin) throw new Error("no pin");
const $ = cheerio.load(pin.html);
let n = 0;
$("table.wikitable").each((_, t) => {
  const $t = $(t);
  let apps = 0;
  $t.find("tr").each((__, tr) => {
    const headers: string[] = [];
    $(tr)
      .find("th")
      .each((___, th) => headers.push($(th).text().toLowerCase()));
    apps = Math.max(apps, headers.filter((x) => x.includes("app")).length);
  });
  const text = $t.text().slice(0, 400);
  if (apps >= 3 || (/premier league|fa cup|total/i.test(text) && apps >= 2)) {
    n++;
    console.log({ apps, caption: $t.find("caption").text().slice(0, 50), sample: text.slice(0, 120) });
  }
});
console.log("count", n);