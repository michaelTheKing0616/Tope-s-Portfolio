import { readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";

// @ts-expect-error private re-export hack — duplicate import path for parseSquadStatsMap via extract
import { extractSquadRowsFromSeasonHtml } from "../packages/pipeline/src/sources/wikipedia.js";
import * as mod from "../packages/pipeline/src/sources/wikipedia.js";

const id = process.argv[2]!;
const pin = readPinnedWikipediaParse(id)!;
const rows = extractSquadRowsFromSeasonHtml(pin.html);
const withApps = rows.filter((r) => r.appearances != null).length;
console.log({ id, rows: rows.length, withApps });