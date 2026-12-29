import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseWorldCupSquadsTxt, resolveWorldCupEditionDir } from "./openfootball.js";
import { draftballerRoot } from "../config/paths.js";

describe("openfootball worldcup squads.txt", () => {
  const repo = path.join(draftballerRoot(), "data/cache/raw/openfootball-worldcup");

  it("parses Brazil rows from 1970 squads.txt", () => {
    const editionDir = resolveWorldCupEditionDir(repo, "1970");
    const text = fs.readFileSync(path.join(editionDir, "squads.txt"), "utf8");
    const rows = parseWorldCupSquadsTxt(text, ["bra"]);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.some((r) => /pelé|pele/i.test(r.name))).toBe(true);
  });
});