import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { draftballerRoot } from "../config/paths.js";
import { validateClubSeasonPinTitle } from "./club-season-pin.js";

describe("M1 club-season Wikipedia pins", () => {
  const root = draftballerRoot();
  const cfg = JSON.parse(
    fs.readFileSync(path.join(root, "data/curated/m1-coverage-1.json"), "utf8"),
  ) as {
    leagueSeasons: Array<{
      seasonLabel: string;
      clubs: Array<{
        clubSeasonId?: string;
        clubDisplayName: string;
        wikipediaSeasonTitle?: string;
      }>;
    }>;
  };
  const pinDir = path.join(root, "data/pins/wikipedia-parse");

  for (const ls of cfg.leagueSeasons) {
    for (const club of ls.clubs) {
      if (!club.clubSeasonId || !club.wikipediaSeasonTitle) continue;
      it(`valid pin for ${club.clubSeasonId}`, () => {
        const pinPath = path.join(pinDir, `${club.clubSeasonId}.json`);
        expect(fs.existsSync(pinPath), `missing pin ${club.clubSeasonId}`).toBe(true);
        const pin = JSON.parse(fs.readFileSync(pinPath, "utf8")) as { meta: { title: string } };
        const wikiClubName =
          club.wikipediaSeasonTitle
            ?.replace(/^\d{4}[–-]\d{2,4}\s+/i, "")
            .replace(/\s+season\s*$/i, "")
            .trim() ?? club.clubDisplayName;
        const check = validateClubSeasonPinTitle(
          pin.meta.title,
          ls.seasonLabel,
          wikiClubName,
        );
        expect(check.valid, check.reasons.join("; ")).toBe(true);
      });
    }
  }
});