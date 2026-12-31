/**
 * Pin Wikipedia pages required for M1 coverage part 2 (intl squads + awards). Network required once.
 */
import { loadM1Coverage2Config } from "../packages/pipeline/src/config/m1-coverage-2.js";
import {
  fetchWikipediaHtml,
  writePinnedWikipediaParse,
} from "../packages/pipeline/src/sources/wikipedia.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { loadSourcesLock } from "../packages/pipeline/src/config/sources-lock.js";

const root = draftballerRoot();
const cfg = loadM1Coverage2Config(root);
if (!cfg) throw new Error("m1-coverage-2.json missing");

const lock = loadSourcesLock(root);

async function pin(title: string, pinId: string) {
  const locked = lock?.wikipedia?.[pinId];
  const { meta, html } = await fetchWikipediaHtml(title, locked?.revisionId, { pinId });
  writePinnedWikipediaParse(pinId, { meta, html });
  console.log("pinned", pinId, meta.title, meta.revisionId);
}

async function main() {
  for (const p of cfg.wikipediaInternationalPages) {
    await pin(p.wikipediaTitle, p.tournamentId);
  }
  for (const a of cfg.awardWikipediaPages ?? []) {
    await pin(a.wikipediaTitle, a.pinId);
  }
  const wikiUcl = (
    cfg as { uefaChampionsLeagueWikipediaPages?: Array<{ wikipediaTitle: string; pinId: string }> }
  ).uefaChampionsLeagueWikipediaPages;
  for (const u of wikiUcl ?? []) {
    await pin(u.wikipediaTitle, u.pinId);
  }
  const wikiUel = (
    cfg as { uefaEuropaLeagueWikipediaPages?: Array<{ wikipediaTitle: string; pinId: string }> }
  ).uefaEuropaLeagueWikipediaPages;
  for (const u of wikiUel ?? []) {
    await pin(u.wikipediaTitle, u.pinId);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});