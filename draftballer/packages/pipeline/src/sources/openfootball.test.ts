import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseWorldCupSquadsTxt, resolveWorldCupEditionDir } from "./openfootball.js";

const fixtureRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../tests/fixtures/openfootball",
);

describe("openfootball worldcup squads.txt", () => {
  const repo = fixtureRoot;

  it("parses Brazil rows from committed 1970 excerpt", () => {
    const editionDir = resolveWorldCupEditionDir(repo, "1970");
    const text = fs.readFileSync(path.join(editionDir, "squads.txt"), "utf8");
    const rows = parseWorldCupSquadsTxt(text, ["bra"]);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.some((r) => /pelé|pele/i.test(r.name))).toBe(true);
  });
});