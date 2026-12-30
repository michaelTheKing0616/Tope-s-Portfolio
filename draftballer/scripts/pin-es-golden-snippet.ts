#!/usr/bin/env npx tsx
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import {
  fetchWikipediaHtmlForLang,
  searchWikipediaLang,
} from "../packages/pipeline/src/sources/wikipedia-locale.js";

async function main(): Promise<void> {
  const hits = await searchWikipediaLang("es", "Real Club Deportivo Mallorca 2014-15", 8);
  const title =
    hits.find((h) => /mallorca/i.test(h.title) && /2014/i.test(h.title))?.title ??
    hits[0]?.title;
  if (!title) throw new Error("no ES Mallorca season title");
  const { meta, html } = await fetchWikipediaHtmlForLang("es", title);
  const outDir = path.join(
    draftballerRoot(),
    "tests/fixtures/wikipedia/golden/eswiki-mallorca-stats-snippet",
  );
  fs.mkdirSync(outDir, { recursive: true });
  const lower = html.toLowerCase();
  const idx = Math.max(
    lower.indexOf("estadísticas"),
    lower.indexOf("estadisticas"),
    lower.indexOf("plantilla"),
  );
  const slice = html.slice(idx >= 0 ? idx : 0, (idx >= 0 ? idx : 0) + 80_000);
  fs.writeFileSync(path.join(outDir, "page.html"), `<div class="mw-parser-output">${slice}</div>`);
  fs.writeFileSync(path.join(outDir, "meta.json"), JSON.stringify(meta, null, 2) + "\n");
  console.log({ title: meta.title, sliceLen: slice.length });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});