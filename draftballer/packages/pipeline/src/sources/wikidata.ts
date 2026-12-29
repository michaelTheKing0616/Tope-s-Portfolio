import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "../config/paths.js";
import { fetchJson } from "../util/http.js";
import {
  isHumanQid,
  loadWikidataFixture,
  titleToQidFromFixture,
  type WikidataFixtureBundle,
} from "./wikidata-fixture.js";

const SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";
const WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php";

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

function identitiesFromFixture(
  qids: string[],
  fixture: WikidataFixtureBundle,
): Map<string, WikidataIdentity> {
  const map = new Map<string, WikidataIdentity>();
  for (const qid of qids) {
    const row = fixture.identitiesByQid[qid];
    if (row) map.set(qid, row);
  }
  return map;
}

export async function fetchIdentitiesForQids(qids: string[]): Promise<Map<string, WikidataIdentity>> {
  const map = new Map<string, WikidataIdentity>();
  if (!qids.length) return map;
  const unique = [...new Set(qids)];
  const fixture = loadWikidataFixture();
  if (fixture) {
    return identitiesFromFixture(unique, fixture);
  }
  const chunkSize = 80;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const values = chunk.map((q) => `wd:${q}`).join(" ");
    const query = `
SELECT ?player ?playerLabel ?birth ?countrySport ?citizenship ?position ?height WHERE {
  VALUES ?player { ${values} }
  ?player wdt:P31 wd:Q5 .
  OPTIONAL { ?player wdt:P569 ?birth. }
  OPTIONAL { ?player wdt:P1532 ?countrySport. }
  OPTIONAL { ?player wdt:P27 ?citizenship. }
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
      const sportLabel = (b as Record<string, { value?: string }>).countrySportLabel?.value;
      const citizenLabel = (b as Record<string, { value?: string }>).citizenshipLabel?.value;
      for (const countryVal of [sportLabel, citizenLabel]) {
        if (countryVal && !row.nationalities.includes(countryVal)) {
          row.nationalities.push(countryVal);
        }
      }
      if (b.positionLabel?.value && !row.positions.includes(b.positionLabel.value)) {
        row.positions.push(b.positionLabel.value);
      }
    }
    for (const [, v] of byQ) {
      if (!v.nationalities.length) v.nationalities = ["Unknown"];
      map.set(v.qid, v);
    }
  }
  return map;
}

export async function fetchWikidataQidsForTitles(titles: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!titles.length) return map;
  const fixture = loadWikidataFixture();
  if (fixture) {
    for (const t of titles) {
      const qid = titleToQidFromFixture(t, fixture);
      if (qid) map.set(t, qid);
    }
    return map;
  }
  const chunkSize = 40;
  for (let i = 0; i < titles.length; i += chunkSize) {
    const chunk = titles.slice(i, i + chunkSize);
    const url = `${WIKIPEDIA_API}?action=query&redirects&prop=pageprops&ppprop=wikibase_item&titles=${chunk.map((t) => encodeURIComponent(t)).join("|")}&format=json&origin=*`;
    const data = await fetchJson<{
      query?: {
        redirects?: Array<{ from: string; to: string }>;
        normalized?: Array<{ from: string; to: string }>;
        pages?: Record<string, { title?: string; pageprops?: { wikibase_item?: string } }>;
      };
    }>(url, "wikipedia wikibase_item");
    const titleToCanonical = new Map<string, string>();
    for (const r of data.query?.redirects ?? []) {
      titleToCanonical.set(r.from, r.to);
    }
    for (const n of data.query?.normalized ?? []) {
      titleToCanonical.set(n.from, n.to);
      titleToCanonical.set(n.from.replace(/ /g, "_"), n.to);
    }
    for (const p of Object.values(data.query?.pages ?? {})) {
      const qid = p.pageprops?.wikibase_item;
      if (p.title && qid) map.set(p.title, qid);
    }
    for (const requested of chunk) {
      if (map.has(requested)) continue;
      const viaRedirect =
        titleToCanonical.get(requested) ??
        titleToCanonical.get(requested.replace(/ /g, "_"));
      if (viaRedirect && map.get(viaRedirect)) map.set(requested, map.get(viaRedirect)!);
    }
  }
  for (const t of titles) {
    if (map.has(t)) continue;
    const underscored = t.replace(/ /g, "_");
    if (map.has(underscored)) map.set(t, map.get(underscored)!);
  }
  return map;
}

export function humanCheckForQid(qid: string | undefined): boolean | "unknown" {
  if (!qid) return "unknown";
  return isHumanQid(qid);
}

export function writeWikidataFixtureBundle(
  bundle: WikidataFixtureBundle,
  root = draftballerRoot(),
): void {
  const p = path.join(root, "data", "fixtures", "wikidata", "pipeline-build.json");
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `${JSON.stringify(bundle, null, 2)}\n`, "utf8");
}