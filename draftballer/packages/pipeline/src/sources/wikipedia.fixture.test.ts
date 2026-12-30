import fs from "node:fs";
import path from "node:path";
import { accentFold } from "@draftballer/data";
import { describe, expect, it } from "vitest";
import {
  extractInternationalSquadsFromHtml,
  extractSquadRowsFromSeasonHtml,
  listPlayerLinksInSquadSections,
} from "./wikipedia.js";

const draftballerRoot = path.resolve(import.meta.dirname, "../../../..");
const wikiFixturesRoot = path.join(draftballerRoot, "tests/fixtures/wikipedia");

type NormalizedRow = {
  displayName: string;
  wikipediaPlayerTitle: string | null;
  positions: string[];
  nationality?: string | null;
  shirtNumber?: number | null;
  appearances?: number | null;
  goals?: number | null;
  starts?: number | null;
  statsIncomplete: boolean;
};

function normalizeClubRow(r: ReturnType<typeof extractSquadRowsFromSeasonHtml>[number]): NormalizedRow {
  return {
    displayName: r.displayName,
    wikipediaPlayerTitle: r.wikipediaPlayerTitle ?? null,
    positions: r.positions,
    nationality: r.nationality ?? null,
    shirtNumber: r.shirtNumber ?? null,
    appearances: r.appearances ?? null,
    goals: r.goals ?? null,
    starts: r.starts ?? null,
    statsIncomplete: r.statsIncomplete,
  };
}

function loadExpectedClub(dir: string): NormalizedRow[] {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, "squad.expected.json"), "utf8")) as {
    rows: NormalizedRow[];
  };
  return raw.rows;
}

function loadExpectedIntl(dir: string): Array<{ nationHeading: string; rows: NormalizedRow[] }> {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, "squad.expected.json"), "utf8")) as {
    sections: Array<{ nationHeading: string; rows: NormalizedRow[] }>;
  };
  return raw.sections;
}

const GOLDEN_CLUB = [
  "golden/club-seasons/liverpool-2004-05",
  "golden/club-seasons/fc-barcelona-2008-09",
  "golden/club-seasons/manchester-united-1998-99",
  "golden/multi-comp-rowspan",
  "golden/pl-1998-99-multi-comp-snippet",
  "golden/legacy-appearances-starts-sub-norwich",
];
const HELD_OUT_CLUB = [
  "held-out/club-seasons/arsenal-2003-04",
  "held-out/club-seasons/inter-milan-2009-10",
  "held-out/club-seasons/juventus-2011-12",
  "held-out/club-seasons/borussia-dortmund-1996-97",
  "held-out/club-seasons/leeds-united-1973-74",
];
const GOLDEN_TOURNAMENT = [
  "golden/tournaments/euro-2004",
  "golden/tournaments/world-cup-2022",
];
const HELD_OUT_TOURNAMENT = [
  "held-out/tournaments/copa-america-2019",
  "held-out/tournaments/afcon-2023",
  "held-out/tournaments/gold-cup-2019",
  "held-out/tournaments/world-cup-1990",
  "held-out/tournaments/euro-1992",
];

function assertFullClubSquad(fixtureRelPath: string): void {
  const dir = path.join(wikiFixturesRoot, fixtureRelPath);
  const html = fs.readFileSync(path.join(dir, "page.html"), "utf8");
  const parsed = extractSquadRowsFromSeasonHtml(html).map(normalizeClubRow);
  const expected = loadExpectedClub(dir);
  expect(parsed).toEqual(expected);
  const linked = listPlayerLinksInSquadSections(html);
  const parsedTitles = new Set(
    parsed
      .map((r) => r.wikipediaPlayerTitle ?? r.displayName)
      .filter(Boolean)
      .map((t) => accentFold(t)),
  );
  for (const title of linked) {
    expect(
      parsedTitles.has(accentFold(title)),
      `missing squad output for ${title}`,
    ).toBe(true);
  }
}

function assertFullIntlSquads(fixtureRelPath: string): void {
  const dir = path.join(wikiFixturesRoot, fixtureRelPath);
  const html = fs.readFileSync(path.join(dir, "page.html"), "utf8");
  const parsed = extractInternationalSquadsFromHtml(html).map((s) => ({
    nationHeading: s.nationHeading,
    rows: s.rows.map((r) => ({
      displayName: r.displayName,
      wikipediaPlayerTitle: r.wikipediaPlayerTitle ?? null,
      positions: r.positions,
      shirtNumber: r.shirtNumber ?? null,
      appearances: r.appearances ?? null,
      goals: r.goals ?? null,
      starts: null,
      statsIncomplete: r.statsIncomplete,
    })),
  }));
  const expected = loadExpectedIntl(dir);
  expect(parsed).toEqual(expected);
}

describe("Wikipedia parsers — golden club-season fixtures (full squad)", () => {
  for (const rel of GOLDEN_CLUB) {
    it(rel, () => assertFullClubSquad(rel));
  }
});

describe("Wikipedia parsers — golden tournament fixtures (full squads)", () => {
  for (const rel of GOLDEN_TOURNAMENT) {
    it(rel, () => assertFullIntlSquads(rel));
  }
});

describe("Wikipedia parsers — held-out club-season fixtures (reviewer spot-check)", () => {
  for (const rel of HELD_OUT_CLUB) {
    it(rel, () => assertFullClubSquad(rel));
  }
});

describe("Wikipedia parsers — held-out tournament fixtures (reviewer spot-check)", () => {
  for (const rel of HELD_OUT_TOURNAMENT) {
    it(rel, () => assertFullIntlSquads(rel));
  }
});