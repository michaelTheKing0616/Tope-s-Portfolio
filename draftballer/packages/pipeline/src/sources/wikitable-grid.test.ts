import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";
import {
  buildColumnDescriptors,
  expandRowToLogicalCells,
  extractRowCellTexts,
  statsFromRowByDescriptors,
} from "./wikitable-grid.js";

const ROWSPAN_GRID = `
<table class="wikitable">
<tr>
<th rowspan="2">No.</th><th rowspan="2">Pos.</th><th rowspan="2">Player</th>
<th colspan="2">La Liga</th><th colspan="2">Copa del Rey</th><th colspan="2">Total</th>
</tr>
<tr>
<th>Apps</th><th>Goals</th><th>Apps</th><th>Goals</th><th>Apps</th><th>Goals</th>
</tr>
<tr>
<th scope="row">7</th><td>MF</td><td><a href="/wiki/Jonny_Castro">Jonny Castro</a></td>
<td>18</td><td>1</td><td>2</td><td>0</td><td>20</td><td>1</td>
</tr>
</table>`;

describe("wikitable rowspan grid", () => {
  it("aligns body cells with expanded header descriptors", () => {
    const $ = cheerio.load(ROWSPAN_GRID);
    const table = $("table").first();
    const descriptors = buildColumnDescriptors($, table)!;
    const dataTr = table.find("tr").filter((_, tr) => $(tr).find("td").length > 0).first();
    const cells = extractRowCellTexts($, dataTr, table);
    expect(cells.length).toBe(descriptors.length);
    const parsed = statsFromRowByDescriptors(cells, descriptors, 3);
    const laLiga = parsed.byCompetition.find((c) => /la liga/i.test(c.competition));
    expect(laLiga?.appearances).toBe(18);
    expect(parsed.total?.appearances).toBe(20);
  });

  it("expandRowToLogicalCells fills rowspan carry", () => {
    const $ = cheerio.load(ROWSPAN_GRID);
    const table = $("table").first();
  const carry = new Map();
    const headerTr = table.find("tr").first();
    expandRowToLogicalCells($, table, headerTr, carry);
    expect(carry.size).toBeGreaterThan(0);
  });
});