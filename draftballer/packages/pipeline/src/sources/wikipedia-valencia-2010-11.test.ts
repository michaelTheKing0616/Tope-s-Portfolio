import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  extractSquadRowsFromSeasonHtml,
  listPlayerLinksInSquadSections,
} from "./wikipedia.js";

const FIXTURE = "held-out/club-seasons/valencia-cf-2010-11";

describe("Valencia 2010–11 current squad layout", () => {
  it("parses Current squad section (live Wikipedia)", async () => {
    if (!process.env.DRAFTBALLER_LIVE_WIKI) return;
    const { resolveWikipediaTitle, fetchWikipediaHtml } = await import("./wikipedia.js");
    const title = await resolveWikipediaTitle("2010–11 Valencia CF season");
    const { html } = await fetchWikipediaHtml(title);
    const rows = extractSquadRowsFromSeasonHtml(html);
    expect(rows.length).toBeGreaterThanOrEqual(20);
    expect(listPlayerLinksInSquadSections(html).length).toBeGreaterThanOrEqual(20);
  }, 60_000);

  it("parses held-out page.html fixture", () => {
    const root = path.resolve(import.meta.dirname, "../../../..");
    const htmlPath = path.join(root, "tests/fixtures/wikipedia", FIXTURE, "page.html");
    const html = fs.readFileSync(htmlPath, "utf8");
    const rows = extractSquadRowsFromSeasonHtml(html);
    expect(rows.length).toBeGreaterThanOrEqual(20);
    expect(listPlayerLinksInSquadSections(html).length).toBeGreaterThanOrEqual(20);
  });
});