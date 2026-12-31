import fs from "node:fs";
import path from "node:path";
import { accentFold } from "@draftballer/data";
import { describe, expect, it } from "vitest";
import { extractSquadRowsFromSeasonHtml } from "./wikipedia.js";
import { auditClubSquadRowCoverage } from "./wikipedia-squad-audit.js";

const root = path.resolve(import.meta.dirname, "../../../..");
const wiki = path.join(root, "tests/fixtures/wikipedia/held-out/club-seasons");

function loadHtml(id: string): string {
  return fs.readFileSync(path.join(wiki, id, "page.html"), "utf8");
}

describe("held-out layout fixes (Review 3)", () => {
  it("bayern 1999-00 keeps players only in the main multi-comp grid past transfer subsection", () => {
    const html = loadHtml("bayern-munich-1999-00");
    const rows = extractSquadRowsFromSeasonHtml(html);
    const names = new Set(
      rows.flatMap((r) => [accentFold(r.displayName), accentFold(r.wikipediaPlayerTitle ?? "")]),
    );
    for (const need of [
      "Michael Wiesinger",
      "Roque Santa Cruz",
      "Slawomir Wojciechowski",
      "Sławomir Wojciechowski",
      "Mario Basler",
    ]) {
      expect(names.has(accentFold(need)), need).toBe(true);
    }
    expect(rows.length).toBeGreaterThanOrEqual(24);
    const audit = auditClubSquadRowCoverage(html);
    expect(audit.exclusions.every((e) => e.reason.length > 0)).toBe(true);
  });

  it("hamburger 1982-83 prose squad table", () => {
    const html = loadHtml("hamburger-sv-1982-83");
    const rows = extractSquadRowsFromSeasonHtml(html);
    expect(rows.length, rows.map((r) => r.displayName).join(", ")).toBe(17);
    expect(rows.some((r) => r.displayName.includes("Stein"))).toBe(true);
    expect(rows.some((r) => accentFold(r.displayName).includes(accentFold("Hrubesch")))).toBe(true);
    const audit = auditClubSquadRowCoverage(html);
    expect(audit.exclusions.filter((e) => e.reason === "LINK_IN_SQUAD_SECTION_NOT_IN_PARSED_OUTPUT")).toHaveLength(0);
  });

  it("tottenham 1960-61 players-used layout (no Jimmy Greaves — joined Dec 1961)", () => {
    const rows = extractSquadRowsFromSeasonHtml(loadHtml("tottenham-hotspur-1960-61"));
    expect(rows.length).toBeGreaterThanOrEqual(15);
    const names = rows.map((r) => r.displayName);
    expect(names.some((n) => /Mackay|White|Jones/i.test(n))).toBe(true);
    expect(names.some((n) => /Greaves/i.test(n))).toBe(false);
  });
});