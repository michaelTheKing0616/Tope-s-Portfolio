import fs from "node:fs";
import path from "node:path";
import { filterKnownCountries } from "@draftballer/data";
import {
  containsDisallowedUk,
  resolveUkFootballNationality,
  type UkNationalityHints,
} from "./uk-football-nationality.js";
import { draftballerRoot } from "../config/paths.js";
import { fetchJson, fetchText } from "../util/http.js";
import { draftballerOffline } from "../util/offline.js";
import {
  isHumanQid,
  loadWikidataFixture,
  titleToQidFromFixture,
  type WikidataFixtureBundle,
} from "./wikidata-fixture.js";

export type WikidataIdentity = {
  qid: string;
  displayName: string;
  birthDate?: string;
  nationalities: string[];
  positions: string[];
  heightCm?: number;
};

const SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";
const WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php";

type SparqlBindings = {
  results: {
    bindings: Array<Record<string, { value: string }>>;
  };
};

export function isStubWikidataIdentity(row: WikidataIdentity | undefined): boolean {
  if (!row) return true;
  const nats = row.nationalities.filter((n) => n && n !== "Unknown");
  return nats.length === 0;
}

async function appendP27Nationalities(
  byQ: Map<string, WikidataIdentity>,
  chunk: string[],
): Promise<void> {
  const values = chunk.map((q) => `wd:${q}`).join(" ");
  const query = `
SELECT ?player ?citizenshipLabel WHERE {
  VALUES ?player { ${values} }
  ?player wdt:P27 ?citizenship .
  ?citizenship rdfs:label ?citizenshipLabel .
  FILTER(LANG(?citizenshipLabel) = "en")
}`;
  const bindings = await runSparql(query);
  for (const b of bindings) {
    const qid = b.player?.value?.split("/").pop();
    const label = b.citizenshipLabel?.value;
    if (!qid || !label) continue;
    const row = byQ.get(qid);
    if (!row) continue;
    if (!row.nationalities.includes(label)) row.nationalities.push(label);
  }
}

async function runSparql(query: string): Promise<SparqlBindings["results"]["bindings"]> {
  const text = await fetchText(SPARQL_ENDPOINT, {
    method: "POST",
    label: "wikidata sparql",
    headers: {
      accept: "application/sparql-results+json",
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "DraftBallerDataPipeline/0.1 (research snapshot; https://github.com/michaelTheKing0616/Tope-s-Portfolio)",
    },
    body: new URLSearchParams({ format: "json", query }).toString(),
  });
  const data = JSON.parse(text) as SparqlBindings;
  return data.results.bindings;
}

function getHintsStore(row: WikidataIdentity & { _ukHints?: UkNationalityHints }): UkNationalityHints {
  if (!row._ukHints) {
    row._ukHints = {
      sportCountries: [],
      nationalTeamLabels: [],
      birthCountryLabels: [],
      birthPlaceLabels: [],
    };
  }
  return row._ukHints;
}

function applyUkFootballNationalityResolution(row: WikidataIdentity & { _ukHints?: UkNationalityHints }): void {
  if (!containsDisallowedUk(row.nationalities) && !row.nationalities.includes("United Kingdom")) {
    delete row._ukHints;
    return;
  }
  const hints = row._ukHints ?? {
    sportCountries: [],
    nationalTeamLabels: [],
    birthCountryLabels: [],
    birthPlaceLabels: [],
  };
  const resolved = resolveUkFootballNationality(hints);
  const kept = row.nationalities.filter(
    (n) => n && n !== "Unknown" && !/^(United Kingdom|UK|Great Britain)$/i.test(n.trim()),
  );
  row.nationalities = filterKnownCountries([...kept, ...resolved]);
  delete row._ukHints;
}

function mergeBindingIntoIdentity(
  row: WikidataIdentity & { _ukHints?: UkNationalityHints },
  b: Record<string, { value?: string }>,
): void {
  const sportLabel = b.countrySportLabel?.value;
  const citizenLabel = b.citizenshipLabel?.value;
  const hints = getHintsStore(row);
  if (sportLabel && !hints.sportCountries.includes(sportLabel)) {
    hints.sportCountries.push(sportLabel);
  }
  if (b.teamLabel?.value && !hints.nationalTeamLabels.includes(b.teamLabel.value)) {
    hints.nationalTeamLabels.push(b.teamLabel.value);
  }
  if (b.birthCountryLabel?.value && !hints.birthCountryLabels.includes(b.birthCountryLabel.value)) {
    hints.birthCountryLabels.push(b.birthCountryLabel.value);
  }
  const birthPlaceLabel = b.birthPlaceLabel?.value;
  if (birthPlaceLabel && !hints.birthPlaceLabels.includes(birthPlaceLabel)) {
    hints.birthPlaceLabels.push(birthPlaceLabel);
  }
  for (const countryVal of [sportLabel, citizenLabel]) {
    if (countryVal && !row.nationalities.includes(countryVal)) {
      row.nationalities.push(countryVal);
    }
  }
  if (b.positionLabel?.value && !row.positions.includes(b.positionLabel.value)) {
    row.positions.push(b.positionLabel.value);
  }
  if (b.birth?.value && !row.birthDate) row.birthDate = b.birth.value.slice(0, 10);
  if (b.height?.value && row.heightCm === undefined) {
    row.heightCm = Math.round(parseFloat(b.height.value));
  }
  if (b.playerLabel?.value && b.playerLabel.value !== row.qid) {
    row.displayName = b.playerLabel.value;
  }
}

export async function fetchIdentitiesForQidsFromLive(
  qids: string[],
  options?: { chunkSize?: number },
): Promise<Map<string, WikidataIdentity>> {
  const map = new Map<string, WikidataIdentity>();
  if (!qids.length) return map;
  const unique = [...new Set(qids)];
  const chunkSize = options?.chunkSize ?? 8;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const values = chunk.map((q) => `wd:${q}`).join(" ");
    const query = `
SELECT ?player ?playerLabel ?birth ?countrySport ?countrySportLabel ?citizenship ?citizenshipLabel ?teamLabel ?birthCountryLabel ?birthPlaceLabel WHERE {
  VALUES ?player { ${values} }
  OPTIONAL { ?player rdfs:label ?playerLabel. FILTER(LANG(?playerLabel) = "en") }
  OPTIONAL { ?player wdt:P569 ?birth. }
  OPTIONAL {
    ?player wdt:P1532 ?countrySport.
    OPTIONAL { ?countrySport rdfs:label ?countrySportLabel. FILTER(LANG(?countrySportLabel) = "en") }
  }
  OPTIONAL {
    ?player wdt:P27 ?citizenship.
    OPTIONAL { ?citizenship rdfs:label ?citizenshipLabel. FILTER(LANG(?citizenshipLabel) = "en") }
  }
  OPTIONAL {
    ?player wdt:P54 ?team.
    ?team rdfs:label ?teamLabel.
    FILTER(LANG(?teamLabel) = "en")
    FILTER(CONTAINS(LCASE(?teamLabel), "national"))
  }
  OPTIONAL {
    ?player wdt:P19 ?birthPlace.
    OPTIONAL { ?birthPlace rdfs:label ?birthPlaceLabel. FILTER(LANG(?birthPlaceLabel) = "en") }
    OPTIONAL {
      ?birthPlace wdt:P17 ?birthCountry.
      ?birthCountry rdfs:label ?birthCountryLabel.
      FILTER(LANG(?birthCountryLabel) = "en")
    }
  }
}`;
    const bindings = await runSparql(query);
    const byQ = new Map<string, WikidataIdentity>();
    for (const qid of chunk) {
      byQ.set(qid, { qid, displayName: qid, nationalities: [], positions: [] });
    }
    for (const b of bindings) {
      const iri = b.player?.value;
      if (!iri) continue;
      const qid = iri.split("/").pop()!;
      let row = byQ.get(qid);
      if (!row) {
        row = {
          qid,
          displayName: b.playerLabel?.value ?? qid,
          nationalities: [],
          positions: [],
        };
        byQ.set(qid, row);
      }
      mergeBindingIntoIdentity(row, b);
    }
    await appendP27Nationalities(byQ, chunk);
    for (const [, v] of byQ) {
      applyUkFootballNationalityResolution(v);
      v.nationalities = filterKnownCountries(v.nationalities);
      map.set(v.qid, { qid: v.qid, displayName: v.displayName, nationalities: v.nationalities, positions: v.positions, birthDate: v.birthDate, heightCm: v.heightCm });
    }
    if (i + chunkSize < unique.length) {
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  return map;
}

function identitiesFromFixture(
  qids: string[],
  fixture: WikidataFixtureBundle,
): Map<string, WikidataIdentity> {
  const map = new Map<string, WikidataIdentity>();
  for (const qid of qids) {
    const row = fixture.identitiesByQid[qid];
    if (row && !isStubWikidataIdentity(row)) {
      map.set(qid, {
        ...row,
        nationalities: filterKnownCountries(row.nationalities.filter((n) => n !== "Unknown")),
      });
    }
  }
  return map;
}

export async function fetchIdentitiesForQids(qids: string[]): Promise<Map<string, WikidataIdentity>> {
  if (!qids.length) return new Map();
  const unique = [...new Set(qids)];
  const fixture = loadWikidataFixture();
  const map = fixture ? identitiesFromFixture(unique, fixture) : new Map<string, WikidataIdentity>();
  const needLive = unique.filter((q) => !map.has(q) || isStubWikidataIdentity(map.get(q)));
  if (needLive.length) {
    if (draftballerOffline()) {
      return map;
    }
    const live = await fetchIdentitiesForQidsFromLive(needLive);
    for (const [qid, row] of live) {
      if (!isStubWikidataIdentity(row)) map.set(qid, row);
    }
  }
  if (!fixture && map.size < unique.length) {
    const still = unique.filter((q) => !map.has(q));
    if (still.length) {
      const live = await fetchIdentitiesForQidsFromLive(still);
      for (const [qid, row] of live) map.set(qid, row);
    }
  }
  return map;
}

export async function fetchWikidataQidsForTitles(
  titles: string[],
  wikiLanguage = "en",
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!titles.length) return map;
  const fixture = loadWikidataFixture();
  let needLive = [...titles];
  if (fixture) {
    for (const t of titles) {
      const qid = titleToQidFromFixture(t, fixture);
      if (qid) map.set(t, qid);
    }
    needLive = titles.filter((t) => !map.has(t));
    if (!needLive.length) return map;
  }
  if (draftballerOffline()) {
    if (fixture) return map;
    throw new Error("DRAFTBALLER_OFFLINE: Wikidata fixture bundle not loaded");
  }
  const chunkSize = 40;
  for (let i = 0; i < needLive.length; i += chunkSize) {
    const chunk = needLive.slice(i, i + chunkSize);
    const api =
      wikiLanguage === "en"
        ? WIKIPEDIA_API
        : `https://${wikiLanguage}.wikipedia.org/w/api.php`;
    const url = `${api}?action=query&redirects&prop=pageprops&ppprop=wikibase_item&titles=${chunk.map((t) => encodeURIComponent(t)).join("|")}&format=json&origin=*`;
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
  for (const t of needLive) {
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
  for (const [qid, row] of Object.entries(bundle.identitiesByQid)) {
    if (isStubWikidataIdentity(row)) {
      delete bundle.identitiesByQid[qid];
    } else {
      row.nationalities = filterKnownCountries(row.nationalities.filter((n) => n !== "Unknown"));
    }
  }
  fs.writeFileSync(p, `${JSON.stringify(bundle, null, 2)}\n`, "utf8");
}