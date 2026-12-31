#!/usr/bin/env node
/**
 * Audit every snapshot player QID against footballer + age rules; fix title/QID mismatches.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(ROOT, "data/fixtures/wikidata/pipeline-build.json");
const SNAP_ID = process.env.DRAFTBALLER_SNAPSHOT_ID ?? "v1-m1-coverage-1-2026-12-29";
const snapDir = path.join(ROOT, "data/snapshots", SNAP_ID);

const {
  validatePlayerQidIdentity,
  seasonStartDateIso,
  isFootballerFromIdentityMeta,
} = await import("@draftballer/domain");
const { loadSnapshotFromDir } = await import("@draftballer/data");
const { writeWikidataFixtureBundle, fetchWikidataQidsForTitles } = await import(
  "../packages/pipeline/src/sources/wikidata.ts"
);

const m1c2 = JSON.parse(
  fs.readFileSync(path.join(ROOT, "data/curated/m1-coverage-2.json"), "utf8"),
);
const m1LeagueSeasonIds = new Set(Object.keys(m1c2.leagueSeasonCompetitionEditions));

const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
fixture.playerQidByPlayerId = fixture.playerQidByPlayerId ?? {};
const metaByQid = fixture.playerIdentityMetaByQid ?? {};

const bundle = loadSnapshotFromDir(snapDir);
const catById = new Map(bundle.clubSeasonCatalogue.map((c) => [c.clubSeasonId, c]));
const clubQid = fixture.clubSeasonQidByClubSeasonId ?? {};

const candidatesByPlayer = new Map();
for (const m of bundle.clubSeasonMembersCcBySa) {
  const cat = catById.get(m.clubSeasonId);
  if (!cat?.leagueSeasonId || !m1LeagueSeasonIds.has(cat.leagueSeasonId)) continue;
  const list = candidatesByPlayer.get(m.playerId) ?? [];
  list.push({ member: m, cat });
  candidatesByPlayer.set(m.playerId, list);
}

const failures = [];
for (const p of bundle.playersCc0) {
  if (!p.wikidataQid) continue;
  const rows = candidatesByPlayer.get(p.playerId);
  if (!rows?.length) continue;
  for (const { member, cat } of rows) {
    const meta = metaByQid[p.wikidataQid];
    const issues = validatePlayerQidIdentity(meta, {
      seasonStartIso: seasonStartDateIso(cat.seasonLabel, cat.leagueId),
      expectedClubTeamQid: clubQid[member.clubSeasonId],
      wikipediaPlayerTitle: member.wikipediaPlayerTitle,
    });
    const hard = issues.filter((c) =>
      ["NOT_FOOTBALLER", "AGE_OUT_OF_RANGE", "MISSING_BIRTH_DATE"].includes(c),
    );
    if (hard.length) {
      failures.push({
        playerId: p.playerId,
        qid: p.wikidataQid,
        displayName: p.displayName,
        clubSeasonId: member.clubSeasonId,
        wikipediaPlayerTitle: member.wikipediaPlayerTitle,
        issues: hard,
      });
      break;
    }
  }
}

console.log("identity failures before fix:", failures.length);

const fixed = [];
const unresolved = [];

async function tryResolveTitle(row) {
  const titles = [];
  const t = row.wikipediaPlayerTitle ?? row.displayName;
  if (t) {
    titles.push(t);
    if (!/\(footballer/i.test(t)) titles.push(`${t} (footballer)`);
    for (const y of ["1981", "1980", "1979", "1978", "1977", "1976"]) {
      titles.push(`${t} (footballer, born ${y})`);
    }
  }
  const map = await fetchWikidataQidsForTitles([...new Set(titles)]);
  const seen = new Set();
  for (const title of titles) {
    const qid = map.get(title);
    if (!qid || seen.has(qid)) continue;
    seen.add(qid);
    const meta = metaByQid[qid];
    if (!meta) continue;
    const ctx = candidatesByPlayer.get(row.playerId)?.[0];
    if (!ctx) continue;
    const issues = validatePlayerQidIdentity(meta, {
      seasonStartIso: seasonStartDateIso(ctx.cat.seasonLabel, ctx.cat.leagueId),
      expectedClubTeamQid: clubQid[ctx.member.clubSeasonId],
      wikipediaPlayerTitle: title,
    });
    const hard = issues.filter((c) =>
      ["NOT_FOOTBALLER", "AGE_OUT_OF_RANGE", "MISSING_BIRTH_DATE"].includes(c),
    );
    if (!hard.length && isFootballerFromIdentityMeta(meta)) {
      return { qid, title, via: title };
    }
  }
  return undefined;
}

for (const row of failures) {
  let resolved;
  if (row.playerId === "p-alex-higgins") {
    resolved = { qid: "Q19282292", title: "Alex Higgins (footballer, born 1981)", via: "manual-sheffield-wednesday-1998-99" };
  } else {
    resolved = await tryResolveTitle(row);
  }
  if (resolved) {
    fixture.playerQidByPlayerId[row.playerId] = resolved.qid;
    if (row.wikipediaPlayerTitle) fixture.titleToQid[row.wikipediaPlayerTitle] = resolved.qid;
    fixed.push({ ...row, newQid: resolved.qid, via: resolved.via });
  } else {
    unresolved.push(row);
  }
}

const reportPath = path.join(ROOT, "data/curated/m1-identity-qa-report.json");
fs.writeFileSync(
  reportPath,
  `${JSON.stringify(
    {
      schemaVersion: 1,
      snapshotId: SNAP_ID,
      failuresBeforeFix: failures.length,
      fixedCount: fixed.length,
      unresolvedCount: unresolved.length,
      fixed,
      unresolved,
    },
    null,
    2,
  )}\n`,
);

writeWikidataFixtureBundle(fixture, ROOT);
console.log("fixed", fixed.length, "unresolved", unresolved.length, "report", reportPath);