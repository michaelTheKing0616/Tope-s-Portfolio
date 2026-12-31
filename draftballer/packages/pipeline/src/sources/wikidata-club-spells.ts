import { draftballerOffline } from "../util/offline.js";
import { fetchJson } from "../util/http.js";
import {
  loadWikidataFixture,
  type WikidataClubSpell,
  type WikidataFixtureBundle,
} from "./wikidata-fixture.js";

const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";

export function clubSpellsFromFixture(
  qid: string,
  fixture?: WikidataFixtureBundle,
): WikidataClubSpell[] {
  const f = fixture ?? loadWikidataFixture();
  return f?.clubSpellsByQid?.[qid] ?? [];
}

export async function fetchClubSpellsForQidsFromLive(
  qids: string[],
  options?: { chunkSize?: number },
): Promise<Map<string, WikidataClubSpell[]>> {
  const map = new Map<string, WikidataClubSpell[]>();
  if (!qids.length) return map;
  const unique = [...new Set(qids)];
  const chunkSize = options?.chunkSize ?? 15;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const values = chunk.map((q) => `wd:${q}`).join(" ");
    const query = `
SELECT ?player ?team ?teamLabel ?start ?end WHERE {
  VALUES ?player { ${values} }
  ?player p:P54 ?stmt .
  ?stmt ps:P54 ?team .
  ?team rdfs:label ?teamLabel .
  FILTER(LANG(?teamLabel) = "en")
  FILTER NOT EXISTS { ?team wdt:P31/wdt:P279* wd:Q6979593 }
  OPTIONAL { ?stmt pq:P580 ?start . }
  OPTIONAL { ?stmt pq:P582 ?end . }
}`;
    const url = `${WIKIDATA_SPARQL}?format=json&query=${encodeURIComponent(query)}`;
    const data = await fetchJson<{
      results?: { bindings?: Array<Record<string, { value: string }>> };
    }>(url, "wikidata club spells P54");
    for (const b of data.results?.bindings ?? []) {
      const iri = b.player?.value;
      if (!iri || !b.teamLabel?.value) continue;
      const qid = iri.split("/").pop()!;
      const teamIri = b.team?.value;
      const teamQid = teamIri?.split("/").pop();
      const spell: WikidataClubSpell = {
        teamLabel: b.teamLabel.value,
        teamQid,
        start: b.start?.value?.slice(0, 10),
        end: b.end?.value?.slice(0, 10),
      };
      const list = map.get(qid) ?? [];
      list.push(spell);
      map.set(qid, list);
    }
    if (i + chunkSize < unique.length) {
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  return map;
}

export async function fetchClubSpellsForQids(
  qids: string[],
): Promise<Map<string, WikidataClubSpell[]>> {
  if (!qids.length) return new Map();
  const unique = [...new Set(qids)];
  const fixture = loadWikidataFixture();
  const map = new Map<string, WikidataClubSpell[]>();
  const needLive: string[] = [];
  for (const qid of unique) {
    const spells = clubSpellsFromFixture(qid, fixture);
    if (spells.length) map.set(qid, spells);
    else needLive.push(qid);
  }
  if (!needLive.length) return map;
  if (draftballerOffline()) return map;
  const live = await fetchClubSpellsForQidsFromLive(needLive);
  for (const [qid, spells] of live) map.set(qid, spells);
  return map;
}