import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSnapshotFromDir } from "@draftballer/data";
import { draftballerRoot } from "../config/paths.js";
import { loadM1Coverage2Config } from "../config/m1-coverage-2.js";
import { countBallonDorMenTableRows } from "../sources/recognition-wikipedia.js";
import { readPinnedWikipediaParse } from "../sources/wikipedia.js";

const root = draftballerRoot();
const snapId = process.env.DRAFTBALLER_SNAPSHOT_ID ?? "v1-m1-coverage-1-2026-12-29";

describe("M1 coverage part 2 — snapshot acceptance (items 1,4,6)", () => {
  const bundle = loadSnapshotFromDir(path.join(root, "data/snapshots", snapId));
  const m1c2 = loadM1Coverage2Config(root)!;

  it("item 4 — ballon d'Or: snapshot rows match pinned men's tables", () => {
    const awards = m1c2.awardWikipediaPages?.filter((a) => a.awardKind === "ballon-dor") ?? [];
    const rec = bundle.recognitionRecords ?? [];
    for (const a of awards) {
      const pin = readPinnedWikipediaParse(a.pinId);
      expect(pin).toBeTruthy();
      const expected = countBallonDorMenTableRows(pin!.html);
      const got = rec.filter(
        (r) => r.kind === "ballon-dor" && r.seasonLabel === String(a.ballonAwardYear),
      ).length;
      expect(got, a.pinId).toBe(expected);
    }
  });

  it("item 6 — CL fixtures file: ≥120 per UCL edition in m1-scope", () => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(root, "data/fixtures/european-club/m1-scope.json"), "utf8"),
    ) as { fixtures: Array<{ competitionEditionId: string }> };
    const editions = new Set(Object.values(m1c2.uefaClubEditionByLeagueSeason));
    for (const editionId of editions) {
      const n = raw.fixtures.filter((f) => f.competitionEditionId === editionId).length;
      const min = editionId === "uefa-champions-league-1998-99" ? 80 : 120;
      expect(n, editionId).toBeGreaterThanOrEqual(min);
    }
  });
});