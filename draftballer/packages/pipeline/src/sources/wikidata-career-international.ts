import { draftballerOffline } from "../util/offline.js";
import { fetchJson } from "../util/http.js";
import { loadWikidataFixture, type WikidataFixtureBundle } from "./wikidata-fixture.js";

const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";

export type CareerInternationalStats = {
  caps?: number;
  goals?: number;
};

export function careerInternationalFromFixture(
  qid: string,
  fixture?: WikidataFixtureBundle,
): CareerInternationalStats | undefined {
  const f = fixture ?? loadWikidataFixture();
  if (!f?.careerInternationalByQid) return undefined;
  return f.careerInternationalByQid[qid];
}

export async function fetchCareerInternationalForQidsFromLive(
  qids: string[],
  options?: { chunkSize?: number },
): Promise<Map<string, CareerInternationalStats>> {
  const map = new Map<string, CareerInternationalStats>();
  if (!qids.length) return map;
  const unique = [...new Set(qids)];
  const chunkSize = options?.chunkSize ?? 25;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const values = chunk.map((q) => `wd:${q}`).join(" ");
    const query = `
SELECT ?player (SUM(?caps) AS ?totalCaps) (SUM(?goals) AS ?totalGoals) WHERE {
  VALUES ?player { ${values} }
  ?player p:P54 ?stmt .
  ?stmt ps:P54 ?team .
  ?team wdt:P31/wdt:P279* wd:Q6979593 .
  OPTIONAL { ?stmt pq:P1350 ?caps . }
  OPTIONAL { ?stmt pq:P1351 ?goals . }
}
GROUP BY ?player`;
    const url = `${WIKIDATA_SPARQL}?format=json&query=${encodeURIComponent(query)}`;
    const data = await fetchJson<{
      results?: { bindings?: Array<Record<string, { value: string }>> };
    }>(url, "wikidata career international");
    for (const b of data.results?.bindings ?? []) {
      const iri = b.player?.value;
      if (!iri) continue;
      const qid = iri.split("/").pop()!;
      const caps = b.totalCaps?.value ? parseInt(b.totalCaps.value, 10) : undefined;
      const goals = b.totalGoals?.value ? parseInt(b.totalGoals.value, 10) : undefined;
      if (caps !== undefined || goals !== undefined) {
        map.set(qid, {
          caps: Number.isFinite(caps) ? caps : undefined,
          goals: Number.isFinite(goals) ? goals : undefined,
        });
      }
    }
    if (i + chunkSize < unique.length) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return map;
}

export async function fetchCareerInternationalForQids(
  qids: string[],
): Promise<Map<string, CareerInternationalStats>> {
  if (!qids.length) return new Map();
  const unique = [...new Set(qids)];
  const fixture = loadWikidataFixture();
  const map = new Map<string, CareerInternationalStats>();
  const needLive: string[] = [];
  for (const qid of unique) {
    const row = careerInternationalFromFixture(qid, fixture);
    if (row && (row.caps !== undefined || row.goals !== undefined)) {
      map.set(qid, row);
    } else {
      needLive.push(qid);
    }
  }
  if (!needLive.length) return map;
  if (draftballerOffline()) return map;
  const live = await fetchCareerInternationalForQidsFromLive(needLive);
  for (const [qid, row] of live) map.set(qid, row);
  return map;
}