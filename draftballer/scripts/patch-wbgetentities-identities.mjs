#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "data/fixtures/wikidata/pipeline-build.json");
const playersPath = path.join(
  root,
  "data/snapshots/v1-m1-coverage-1-2026-12-29/cc0/players.json",
);

const { canonicalCountryLabel, filterKnownCountries } = await import(
  "../packages/data/src/known-countries.ts"
);
const { resolveUkFootballNationality, containsDisallowedUk } = await import(
  "../packages/pipeline/src/sources/uk-football-nationality.ts"
);
const { writeWikidataFixtureBundle } = await import(
  "../packages/pipeline/src/sources/wikidata.ts"
);

const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
const players = JSON.parse(fs.readFileSync(playersPath, "utf8"));
const needQids = players
  .filter((p) => p.wikidataQid && !fixture.identitiesByQid?.[p.wikidataQid])
  .map((p) => p.wikidataQid);

const overridesPath = path.join(root, "data/curated/m1-wikidata-identity-overrides.json");
const overrides = fs.existsSync(overridesPath)
  ? JSON.parse(fs.readFileSync(overridesPath, "utf8"))
  : {};

async function entityLabels(ids) {
  const map = new Map();
  const chunk = 50;
  for (let i = 0; i < ids.length; i += chunk) {
    const part = ids.slice(i, i + chunk);
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${part.join(
      "|",
    )}&props=labels&languages=en&format=json`;
    const res = await fetch(url, { headers: { "User-Agent": "DraftBaller/0.1" } });
    const data = await res.json();
    for (const [id, ent] of Object.entries(data.entities ?? {})) {
      const lab = ent?.labels?.en?.value;
      if (lab) map.set(id, lab);
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  return map;
}

function claimEntityId(claims, prop) {
  const v = claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
  return v?.id;
}

function resolveNationalities(countryLabels, birthPlaceLabel, birthCountryLabel) {
  const fromPlace =
    birthPlaceLabel && canonicalCountryLabel(birthPlaceLabel)
      ? [canonicalCountryLabel(birthPlaceLabel)]
      : [];
  let nats = filterKnownCountries([...countryLabels, ...fromPlace]);
  const hints = {
    sportCountries: [],
    nationalTeamLabels: [],
    birthCountryLabels: birthCountryLabel ? [birthCountryLabel] : [],
    birthPlaceLabels: birthPlaceLabel ? [birthPlaceLabel] : [],
  };
  for (const l of countryLabels) {
    if (l) hints.sportCountries.push(l);
  }
  if (containsDisallowedUk(nats) || nats.length === 0) {
    const resolved = resolveUkFootballNationality(hints);
    if (resolved.length) nats = resolved;
  }
  return filterKnownCountries(nats);
}

console.log("Patching", needQids.length, "via wbgetentities");
let ok = 0;
const chunk = 20;
for (let i = 0; i < needQids.length; i += chunk) {
  const batch = needQids.slice(i, i + chunk);
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch.join(
    "|",
  )}&props=claims|labels&languages=en&format=json`;
  const res = await fetch(url, { headers: { "User-Agent": "DraftBaller/0.1" } });
  const data = await res.json();
  const extraIds = new Set();
  for (const qid of batch) {
    const claims = data.entities?.[qid]?.claims ?? {};
    for (const prop of ["P1532", "P27", "P19"]) {
      const id = claimEntityId(claims, prop);
      if (id) extraIds.add(id);
    }
    const p19 = claimEntityId(claims, "P19");
    if (p19) {
      // birth country via P17 on place — fetched below if needed
    }
  }
  const labels = await entityLabels([...extraIds]);
  for (const qid of batch) {
    const ent = data.entities?.[qid];
    const ovr = overrides[qid];
    if (ovr?.nationalities?.length) {
      fixture.identitiesByQid[qid] = {
        qid,
        displayName: ent?.labels?.en?.value ?? ovr.displayName ?? qid,
        nationalities: filterKnownCountries(ovr.nationalities),
        positions: ovr.positions ?? [],
        ...(ovr.birthDate ? { birthDate: ovr.birthDate } : {}),
      };
      ok++;
      continue;
    }
    const claims = ent?.claims ?? {};
    const sportId = claimEntityId(claims, "P1532");
    const citizenId = claimEntityId(claims, "P27");
    const birthPlaceId = claimEntityId(claims, "P19");
    const countryLabels = [sportId, citizenId]
      .map((id) => (id ? labels.get(id) : undefined))
      .filter(Boolean);
    const birthPlaceLabel = birthPlaceId ? labels.get(birthPlaceId) : undefined;
    const birthClaim = claims.P569?.[0]?.mainsnak?.datavalue?.value?.time;
    const birthDate = birthClaim?.slice(1, 11);
    const nats = resolveNationalities(countryLabels, birthPlaceLabel, undefined);
    if (!nats.length) {
      console.warn("still no nat", qid, ent?.labels?.en?.value, countryLabels, birthPlaceLabel);
      continue;
    }
    fixture.identitiesByQid[qid] = {
      qid,
      displayName: ent?.labels?.en?.value ?? qid,
      nationalities: nats,
      positions: [],
      ...(birthDate ? { birthDate } : {}),
    };
    ok++;
  }
  await new Promise((r) => setTimeout(r, 500));
}
writeWikidataFixtureBundle(fixture, root);
console.log("patched", ok, "of", needQids.length);