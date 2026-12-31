#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { extractSeniorInternationalFromPlayerWikipedia } from "../packages/pipeline/src/sources/wikipedia-player-infobox.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const fixturePath = path.join(ROOT, "data/fixtures/wikidata/pipeline-build.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as {
  careerInternationalByQid?: Record<string, { caps?: number }>;
  careerInternationalWikipediaByQid?: Record<string, { caps?: number; goals?: number; pageUrl: string; lang: string }>;
};

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchEnwikiHtml(title: string) {
  const url = `https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=text&page=${encodeURIComponent(
    title,
  )}`;
  const res = await fetch(url, { headers: { "User-Agent": "DraftBaller-M1-wiki-intl/1.0" } });
  if (!res.ok) return undefined;
  const data = (await res.json()) as { parse?: { text?: Record<string, string> } };
  return data.parse?.text?.["*"];
}

async function titlesForQids(qids: string[]) {
  const out = new Map<string, string>();
  const chunk = 50;
  for (let i = 0; i < qids.length; i += chunk) {
    const part = qids.slice(i, i + chunk);
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${part.join(
      "|",
    )}&props=sitelinks&format=json`;
    const res = await fetch(url, {
      headers: { "User-Agent": "DraftBaller-M1-wiki-intl/1.0" },
    });
    if (!res.ok) {
      await sleep(2000);
      continue;
    }
    const data = (await res.json()) as {
      entities?: Record<string, { sitelinks?: { enwiki?: { title: string } } }>;
    };
    for (const [qid, ent] of Object.entries(data.entities ?? {})) {
      const title = ent.sitelinks?.enwiki?.title;
      if (title) out.set(qid, title);
    }
    await sleep(400);
  }
  return out;
}

const snap = path.join(ROOT, "data/snapshots/v1-m1-coverage-1-2026-12-29");
const intlIds = new Set(
  (JSON.parse(fs.readFileSync(path.join(snap, "context/international.json"), "utf8")) as Array<{
    playerId: string;
  }>).map((r) => r.playerId),
);
const players = JSON.parse(fs.readFileSync(path.join(snap, "cc0/players.json"), "utf8")) as Array<{
  playerId: string;
  wikidataQid?: string;
}>;
const qidToEnTitle = new Map<string, string>();
const members = JSON.parse(
  fs.readFileSync(path.join(snap, "cc-by-sa/club-season-members.json"), "utf8"),
) as Array<{ wikipediaPlayerTitle?: string }>;
const playersById = new Map(players.map((p) => [p.playerId, p]));
for (const m of members as Array<{ playerId: string; wikipediaPlayerTitle?: string }>) {
  const p = playersById.get(m.playerId);
  if (!p?.wikidataQid || !m.wikipediaPlayerTitle) continue;
  qidToEnTitle.set(p.wikidataQid, m.wikipediaPlayerTitle);
}
for (const [title, qid] of Object.entries(
  JSON.parse(fs.readFileSync(fixturePath, "utf8")).titleToQid as Record<string, string>,
)) {
  if (!qidToEnTitle.has(qid)) qidToEnTitle.set(qid, title);
}

const needQids = [
  ...new Set(
    players
      .filter((p) => p.wikidataQid && intlIds.has(p.playerId))
      .map((p) => p.wikidataQid!)
      .filter((qid) => {
        const w = fixture.careerInternationalByQid?.[qid];
        return !w || w.caps === undefined;
      }),
  ),
];
console.log("Need Wikipedia infobox for", needQids.length, "QIDs");
const titles = await titlesForQids(needQids.filter((q) => !qidToEnTitle.has(q)));
for (const [qid, title] of qidToEnTitle) titles.set(qid, title);
const out = { ...(fixture.careerInternationalWikipediaByQid ?? {}) };
let enriched = 0;
for (const qid of needQids) {
  const title = titles.get(qid);
  if (!title) continue;
  const html = await fetchEnwikiHtml(title);
  if (!html) continue;
  const parsed = extractSeniorInternationalFromPlayerWikipedia(html);
  if (parsed.caps === undefined) continue;
  out[qid] = {
    caps: parsed.caps,
    goals: parsed.goals,
    pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    lang: "en",
  };
  enriched++;
  if (enriched % 40 === 0) console.log("enriched", enriched);
  await sleep(100);
}
(fixture as Record<string, unknown>).careerInternationalWikipediaByQid = out;
fs.writeFileSync(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`);
console.log("careerInternationalWikipediaByQid", Object.keys(out).length, "new", enriched);