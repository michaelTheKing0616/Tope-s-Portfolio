import { fetchJson } from "../util/http.js";

const SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";

export type WikidataIdentity = {
  qid: string;
  displayName: string;
  birthDate?: string;
  nationalities: string[];
  positions: string[];
  heightCm?: number;
};

type SparqlBindings = {
  results: {
    bindings: Array<Record<string, { value: string }>>;
  };
};

async function runSparql(query: string): Promise<SparqlBindings["results"]["bindings"]> {
  const url = `${SPARQL_ENDPOINT}?format=json&query=${encodeURIComponent(query)}`;
  const data = await fetchJson<SparqlBindings>(url, "wikidata sparql");
  return data.results.bindings;
}

export async function fetchIdentitiesForQids(qids: string[]): Promise<Map<string, WikidataIdentity>> {
  const map = new Map<string, WikidataIdentity>();
  if (!qids.length) return map;
  const unique = [...new Set(qids)];
  const chunkSize = 80;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const values = chunk.map((q) => `wd:${q}`).join(" ");
    const query = `
SELECT ?player ?playerLabel ?birth ?countryLabel ?positionLabel ?height WHERE {
  VALUES ?player { ${values} }
  ?player wdt:P31 wd:Q5 .
  OPTIONAL { ?player wdt:P569 ?birth. }
  OPTIONAL { ?player wdt:P1532 ?country. }
  OPTIONAL { ?player wdt:P413 ?position. }
  OPTIONAL { ?player wdt:P2048 ?height. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
    const bindings = await runSparql(query);
    const byQ = new Map<string, WikidataIdentity>();
    for (const b of bindings) {
      const iri = b.player?.value;
      if (!iri) continue;
      const qid = iri.split("/").pop()!;
      let row = byQ.get(qid);
      if (!row) {
        row = {
          qid,
          displayName: b.playerLabel?.value ?? qid,
          birthDate: b.birth?.value?.slice(0, 10),
          nationalities: [],
          positions: [],
          heightCm: b.height?.value ? Math.round(parseFloat(b.height.value)) : undefined,
        };
        byQ.set(qid, row);
      }
      if (b.countryLabel?.value && !row.nationalities.includes(b.countryLabel.value)) {
        row.nationalities.push(b.countryLabel.value);
      }
      if (b.positionLabel?.value && !row.positions.includes(b.positionLabel.value)) {
        row.positions.push(b.positionLabel.value);
      }
    }
    for (const [q, v] of byQ) {
      if (!v.nationalities.length) v.nationalities = ["Unknown"];
      map.set(q, v);
    }
  }
  return map;
}