#!/usr/bin/env node
/** One-off: fetch fixture HTML and revision metadata for tests + sources-lock. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://en.wikipedia.org/w/api.php";

const CLUB_GOLDEN = [
  ["liverpool-2004-05", "2004–05 Liverpool F.C. season"],
  ["fc-barcelona-2008-09", "2008–09 FC Barcelona season"],
  ["manchester-united-1998-99", "1998–99 Manchester United F.C. season"],
];
const CLUB_HELD_OUT = [
  ["arsenal-2003-04", "2003–04 Arsenal F.C. season"],
  ["inter-milan-2009-10", "2009–10 Inter Milan season"],
  ["juventus-2011-12", "2011–12 Juventus F.C. season"],
  ["borussia-dortmund-1996-97", "1996–97 Borussia Dortmund season"],
  ["leeds-united-1973-74", "1973–74 Leeds United F.C. season"],
];
const TOURNAMENT_GOLDEN = [
  ["euro-2004", "UEFA Euro 2004 squads"],
  ["world-cup-2022", "2022 FIFA World Cup squads"],
];
const TOURNAMENT_HELD_OUT = [
  ["copa-america-2019", "2019 Copa América squads"],
  ["afcon-2023", "2023 Africa Cup of Nations squads"],
];

async function resolveTitle(title) {
  const url = `${API}?action=query&titles=${encodeURIComponent(title)}&format=json&origin=*`;
  const res = await fetch(url);
  const data = await res.json();
  const page = Object.values(data.query?.pages ?? {})[0];
  if (page?.missing !== undefined) {
    const sUrl = `${API}?action=query&list=search&srsearch=${encodeURIComponent(title)}&srlimit=1&format=json&origin=*`;
    const sRes = await fetch(sUrl);
    const sData = await sRes.json();
    const hit = sData.query?.search?.[0];
    if (!hit) throw new Error(`Not found: ${title}`);
    return hit.title;
  }
  return page?.title ?? title;
}

async function fetchParse(title) {
  const resolved = await resolveTitle(title);
  const url = `${API}?action=parse&page=${encodeURIComponent(resolved)}&prop=text|revid&format=json&origin=*`;
  const res = await fetch(url);
  const data = await res.json();
  const p = data.parse;
  if (!p?.text?.["*"]) throw new Error(`Parse failed: ${resolved}`);
  return { title: resolved, revisionId: p.revid, html: p.text["*"] };
}

async function writeFixture(subdir, id, requestedTitle) {
  const dir = path.join(root, "tests/fixtures/wikipedia", subdir, id);
  fs.mkdirSync(dir, { recursive: true });
  const { title, revisionId, html } = await fetchParse(requestedTitle);
  fs.writeFileSync(path.join(dir, "page.html"), html);
  fs.writeFileSync(
    path.join(dir, "meta.json"),
    JSON.stringify({ requestedTitle, title, revisionId }, null, 2) + "\n",
  );
  console.log("wrote", subdir, id, title, revisionId);
  return { id, requestedTitle, title, revisionId };
}

const wikipediaPages = [];
for (const [id, t] of CLUB_GOLDEN) {
  wikipediaPages.push({ kind: "club-golden", ...(await writeFixture("golden/club-seasons", id, t)) });
  await new Promise((r) => setTimeout(r, 1500));
}
for (const [id, t] of TOURNAMENT_GOLDEN) {
  wikipediaPages.push({ kind: "tournament-golden", ...(await writeFixture("golden/tournaments", id, t)) });
  await new Promise((r) => setTimeout(r, 1500));
}
for (const [id, t] of CLUB_HELD_OUT) {
  wikipediaPages.push({ kind: "club-held-out", ...(await writeFixture("held-out/club-seasons", id, t)) });
  await new Promise((r) => setTimeout(r, 1500));
}
for (const [id, t] of TOURNAMENT_HELD_OUT) {
  wikipediaPages.push({ kind: "tournament-held-out", ...(await writeFixture("held-out/tournaments", id, t)) });
  await new Promise((r) => setTimeout(r, 1500));
}

console.log("done", wikipediaPages.length);