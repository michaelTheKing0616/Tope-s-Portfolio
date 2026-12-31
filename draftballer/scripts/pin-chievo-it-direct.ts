#!/usr/bin/env npx tsx
import { fetchWikipediaHtmlForLang } from "../packages/pipeline/src/sources/wikipedia-locale.js";
import {
  listPlayerLinksInSquadSections,
  writePinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";

const title = "Associazione Calcio ChievoVerona 2018-2019";
const pinId = "chievo-verona-2018-19";

async function main(): Promise<void> {
  const { meta, html } = await fetchWikipediaHtmlForLang("it", title, undefined, { pinId });
  writePinnedWikipediaParse(pinId, {
    meta: { ...meta, wikiLanguage: "it", licence: "CC-BY-SA-4.0" },
    html,
  });
  console.log({
    pinId,
    title: meta.title,
    revisionId: meta.revisionId,
    squadLinks: listPlayerLinksInSquadSections(html).length,
    pageUrl: meta.pageUrl,
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});