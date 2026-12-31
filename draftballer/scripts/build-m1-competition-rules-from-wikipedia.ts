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
  wikipediaInternationalPages: Array<{ tournamentId: string }>;
};

const pinMap = JSON.parse(
  fs.readFileSync(path.join(root, "data/curated/m1-competition-rules-pin-map.json"), "utf8"),
) as { editionRulesPinId: Record<string, string> };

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

function kindForEdition(editionId: string): "league" | "ucl" | "uel" | "intl" {
  if (editionId.startsWith("uefa-champions-league")) return "ucl";
  if (editionId.startsWith("uefa-europa") || editionId.startsWith("uefa-cup")) return "uel";
  if (
    editionId.startsWith("world-cup-") ||
    editionId.startsWith("euro-") ||
    editionId.startsWith("copa-") ||
    editionId.startsWith("afcon-") ||
    editionId.startsWith("gold-cup-")
  ) {
    return "intl";
  }
  return "league";
}

function pinForEdition(editionId: string): { pinId: string; kind: "league" | "ucl" | "uel" | "intl" } {
  const mapped = pinMap.editionRulesPinId[editionId];
  const pinId = mapped ?? editionId;
  return { pinId, kind: kindForEdition(editionId) };
}

let written = 0;
for (const edition of editions) {
  if (!m1EditionIds.has(edition.id)) continue;
  const pinMeta = pinForEdition(edition.id);
  const pin = readPinnedWikipediaParse(pinMeta.pinId);
  if (!pin) {
    console.warn("missing pin file", pinMeta.pinId, "for", edition.id);
    continue;
  }
  const seasonLabel =
    edition.seasonLabel ??
    edition.id
      .replace(/^(uefa-champions-league|uefa-europa-league|uefa-cup|eng-premier-league)-/, "")
      .replace(/-/g, "–");
  const extracted = extractCitedCompetitionRulesFromWikipedia(
    pin.html,
    {
      pinId: pinMeta.pinId,
      pageUrl: pin.meta.pageUrl,
      revisionId: pin.meta.revisionId,
    },
    {
      competitionKey: edition.competitionKey,
      editionId: edition.id,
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