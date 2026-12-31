import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractSquadRowsFromSeasonHtml } from "./wikipedia.js";

const wiki = path.resolve(import.meta.dirname, "../../../..", "tests/fixtures/wikipedia");

describe("non-EN wikitable layout goldens", () => {
  it("it — Chievo 2018-19 player statistics (presenze/reti headers)", () => {
    const html = fs.readFileSync(
      path.join(wiki, "golden/itwiki-chievo-stats-snippet/page.html"),
      "utf8",
    );
    const rows = extractSquadRowsFromSeasonHtml(html, { wikiLanguage: "it" });
    expect(rows.length).toBeGreaterThanOrEqual(20);
    expect(rows.some((r) => /pellissier/i.test(r.displayName))).toBe(true);
    expect(rows.every((r) => !/^(serie a|coppa italia)$/i.test(r.displayName))).toBe(true);
  });

  it("es — simple estadísticas table (jugador/partidos/goles headers)", () => {
    const html = fs.readFileSync(
      path.join(wiki, "golden/eswiki-simple-stats-snippet/page.html"),
      "utf8",
    );
    const rows = extractSquadRowsFromSeasonHtml(html, { wikiLanguage: "es" });
    expect(rows.length).toBeGreaterThanOrEqual(3);
    const pereira = rows.find((r) => /pereira/i.test(r.displayName));
    expect(pereira?.appearances).toBe(35);
    expect(pereira?.goals).toBe(7);
  });
});