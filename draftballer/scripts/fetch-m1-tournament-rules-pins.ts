/**
 * Pin main tournament articles used for competition rules (not squads list pages).
 */
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import {
  fetchWikipediaHtml,
  writePinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";
import { loadSourcesLock } from "../packages/pipeline/src/config/sources-lock.js";

const root = draftballerRoot();
const lock = loadSourcesLock(root);
const extraPins: Record<string, string> = {
  "rules-uefa-champions-league": "UEFA Champions League",
  "rules-premier-league": "Premier League",
  "rules-la-liga": "La Liga",
  "rules-serie-a": "Serie A",
  "ucl-2014-15-group": "2014–15 UEFA Champions League group stage",
  "ucl-2015-16-group": "2015–16 UEFA Champions League group stage",
  "ucl-2018-19-group": "2018–19 UEFA Champions League group stage",
  "ucl-2014-15-knockout": "2014–15 UEFA Champions League knockout phase",
  "ucl-2015-16-knockout": "2015–16 UEFA Champions League knockout phase",
  "ucl-2018-19-knockout": "2018–19 UEFA Champions League knockout phase",
};

const pinTitles: Record<string, string> = {
  "rules-world-cup-1998": "1998 FIFA World Cup",
  "rules-world-cup-2010": "2010 FIFA World Cup",
  "rules-world-cup-2014": "2014 FIFA World Cup",
  "rules-world-cup-2018": "2018 FIFA World Cup",
  "rules-euro-2008": "UEFA Euro 2008",
  "rules-euro-2016": "UEFA Euro 2016",
  "rules-copa-america-2015": "2015 Copa América",
  "rules-copa-america-2019": "2019 Copa América",
  "rules-afcon-2019": "2019 Africa Cup of Nations",
  "rules-gold-cup-2019": "2019 CONCACAF Gold Cup",
};

async function main() {
  for (const [pinId, title] of Object.entries({ ...pinTitles, ...extraPins })) {
    const locked = lock?.wikipedia?.[pinId];
    const { meta, html } = await fetchWikipediaHtml(title, locked?.revisionId, { pinId });
    writePinnedWikipediaParse(pinId, { meta, html });
    console.log("pinned", pinId, meta.title, meta.revisionId);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});