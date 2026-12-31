/**
 * Write schema v2 cited competition rules from pinned Wikipedia pages.
 */
import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";
import { extractCitedCompetitionRulesFromWikipedia } from "../packages/pipeline/src/sources/competition-rules-wikipedia.js";

const root = draftballerRoot();
const rulesDir = path.join(root, "packages/domain/data/rules");
const m1c2 = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1-coverage-2.json"), "utf8"),
) as {
  leagueSeasonCompetitionEditions: Record<string, string>;
  uefaClubEditionByLeagueSeason: Record<string, string>;
  uefaEuropaEditionByLeagueSeason: Record<string, string>;
  uefaChampionsLeagueWikipediaPages?: Array<{ competitionEditionId: string; pinId: string }>;
  uefaEuropaLeagueWikipediaPages?: Array<{ competitionEditionId: string; pinId: string }>;
  wikipediaInternationalPages: Array<{ tournamentId: string }>;
};

type EditionRow = {
  id: string;
  competitionKey: string;
  seasonLabel?: string;
  rulesFile: string;
};

const editions = JSON.parse(
  fs.readFileSync(path.join(root, "packages/domain/data/competition-editions.json"), "utf8"),
) as EditionRow[];

const m1EditionIds = new Set<string>([
  ...Object.values(m1c2.leagueSeasonCompetitionEditions),
  ...Object.values(m1c2.uefaClubEditionByLeagueSeason),
  ...Object.values(m1c2.uefaEuropaEditionByLeagueSeason),
  ...m1c2.wikipediaInternationalPages.map((p) => p.tournamentId),
]);

function pinForEdition(editionId: string): { pinId: string; kind: "league" | "ucl" | "uel" | "intl" } | undefined {
  if (fs.existsSync(path.join(root, "data/pins/wikipedia-parse", `${editionId}.json`))) {
    return { pinId: editionId, kind: "league" };
  }
  const uclPins = m1c2.uefaChampionsLeagueWikipediaPages?.filter(
    (p) => p.competitionEditionId === editionId,
  );
  const uclSeason = uclPins?.find((p) => p.pinId.includes("-season"));
  if (uclSeason) return { pinId: uclSeason.pinId, kind: "ucl" };
  if (uclPins?.[0]) return { pinId: uclPins[0].pinId, kind: "ucl" };
  const uel = m1c2.uefaEuropaLeagueWikipediaPages?.find((p) => p.competitionEditionId === editionId);
  if (uel) return { pinId: uel.pinId, kind: "uel" };
  if (fs.existsSync(path.join(root, "data/pins/wikipedia-parse", `${editionId}.json`))) {
    return { pinId: editionId, kind: "intl" };
  }
  const intlPin = path.join(root, "data/pins/wikipedia-parse", `${editionId}.json`);
  if (fs.existsSync(intlPin)) return { pinId: editionId, kind: "intl" };
  if (editionId.startsWith("world-cup-") || editionId.startsWith("euro-")) {
    return { pinId: editionId, kind: "intl" };
  }
  return undefined;
}

function competitionKeyFor(edition: EditionRow): string {
  return edition.competitionKey;
}

let written = 0;
for (const edition of editions) {
  if (!m1EditionIds.has(edition.id)) continue;
  const pinMeta = pinForEdition(edition.id);
  if (!pinMeta) {
    console.warn("no pin for", edition.id);
    continue;
  }
  const pin = readPinnedWikipediaParse(pinMeta.pinId);
  if (!pin) {
    console.warn("missing pin file", pinMeta.pinId);
    continue;
  }
  const seasonLabel =
    edition.seasonLabel ??
    edition.id.replace(/^(uefa-champions-league|uefa-europa-league|uefa-cup|eng-premier-league)-/, "").replace(/-/g, "–");
  const extracted = extractCitedCompetitionRulesFromWikipedia(
    pin.html,
    {
      pinId: pinMeta.pinId,
      pageUrl: pin.meta.pageUrl,
      revisionId: pin.meta.revisionId,
    },
    {
      competitionKey: competitionKeyFor(edition),
      editionLabel: seasonLabel,
      kind: pinMeta.kind,
    },
  );
  const doc = {
    schemaVersion: 2,
    id: edition.competitionKey,
    edition: seasonLabel,
    citedFields: extracted.citedFields,
  };
  fs.writeFileSync(path.join(rulesDir, edition.rulesFile), `${JSON.stringify(doc, null, 2)}\n`);
  written++;
  console.log("rules", edition.id, pinMeta.pinId);
}
console.log("Wrote", written, "cited rules files");