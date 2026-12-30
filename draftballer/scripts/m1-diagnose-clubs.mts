import { readPinnedWikipediaParse, extractSquadRowsFromSeasonHtml } from "../packages/pipeline/src/sources/wikipedia.js";
import {
  evaluateClubPlayingTimeCoverage,
  isClubSeasonCoverageEligible,
} from "@draftballer/data";

const ids = process.argv.slice(2);
if (!ids.length) {
  console.error("usage: m1-diagnose-clubs.mts club-season-id ...");
  process.exit(1);
}

for (const id of ids) {
  const pin = readPinnedWikipediaParse(id);
  if (!pin) {
    console.log(id, "NO_PIN");
    continue;
  }
  const rows = extractSquadRowsFromSeasonHtml(pin.html);
  const cov = evaluateClubPlayingTimeCoverage(
    rows.map((r) => ({
      appearances: r.appearances,
      leagueAppearances: r.leagueAppearances,
      allCompetitionAppearances: r.allCompetitionAppearances,
      starts: r.starts,
    })),
  );
  const elig = isClubSeasonCoverageEligible({
    ...cov,
    hasSquad: rows.length >= 11,
    leagueResultsJoined: true,
  });
  const withApps = rows.filter((r) => r.appearances != null || r.leagueAppearances != null).length;
  const multi = rows.filter((r) => r.fromMultiCompGrid).length;
  console.log(
    JSON.stringify({
      id,
      rows: rows.length,
      multiComp: multi,
      withAnyApps: withApps,
      rate: cov.rate,
      eligible: elig,
      playersWithPlayingTime: cov.playersWithPlayingTime,
      playersInDenominator: cov.playersInDenominator,
    }),
  );
}