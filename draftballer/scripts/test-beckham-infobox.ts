import { extractSeniorInternationalFromPlayerWikipedia } from "../packages/pipeline/src/sources/wikipedia-player-infobox.js";

const res = await fetch(
  "https://en.wikipedia.org/w/api.php?action=parse&page=David_Beckham&prop=text&format=json",
);
const html = ((await res.json()) as { parse: { text: Record<string, string> } }).parse.text["*"];
console.log(extractSeniorInternationalFromPlayerWikipedia(html));