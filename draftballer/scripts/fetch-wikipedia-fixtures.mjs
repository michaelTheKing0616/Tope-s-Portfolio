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
  ["bayern-munich-1999-00", "1999–2000 FC Bayern Munich season"],
  ["hamburger-sv-1982-83", "1982–83 Hamburger SV season"],
  ["tottenham-hotspur-1960-61", "1960–61 Tottenham Hotspur F.C. season"],
  ["liverpool-1975-76", "1975–76 Liverpool F.C. season"],
  ["real-madrid-1959-60", "1959–60 Real Madrid CF season"],
  ["ac-milan-1988-89", "1988–89 AC Milan season"],
  ["ajax-1971-72", "1971–72 AFC Ajax season"],
  ["juventus-1984-85", "1984–85 Juventus FC season"],
  ["nottingham-forest-1979-80", "1979–80 Nottingham Forest F.C. season"],
  ["benfica-1960-61", "1960–61 S.L. Benfica season"],
  ["celtic-1966-67", "1966–67 Celtic F.C. season"],
  ["santos-1962", "1962 Santos FC season"],
  ["aston-villa-1981-82", "1981–82 Aston Villa F.C. season"],
  ["fulham-2009-10", "2009–10 Fulham F.C. season"],
  ["chelsea-1965-66", "1965–66 Chelsea F.C. season"],
];
const TOURNAMENT_GOLDEN = [
  ["euro-2004", "UEFA Euro 2004 squads"],
  ["world-cup-2022", "2022 FIFA World Cup squads"],
];
const TOURNAMENT_HELD_OUT = [
  ["copa-america-2019", "2019 Copa América squads"],
  ["afcon-2023", "2023 Africa Cup of Nations squads"],
  ["gold-cup-2019", "2019 CONCACAF Gold Cup squads"],
  ["world-cup-1990", "1990 FIFA World Cup squads"],
  ["euro-1992", "UEFA Euro 1992 squads"],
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
const onlyIds = process.env.FETCH_ONLY?.split(",").map((s) => s.trim()).filter(Boolean);

function shouldFetch(id) {
  return !onlyIds?.length || onlyIds.includes(id);
}

for (const [id, t] of CLUB_GOLDEN) {
  if (!shouldFetch(id)) continue;
  wikipediaPages.push({ kind: "club-golden", ...(await writeFixture("golden/club-seasons", id, t)) });
  await new Promise((r) => setTimeout(r, 1500));
}
for (const [id, t] of TOURNAMENT_GOLDEN) {
  if (!shouldFetch(id)) continue;
  wikipediaPages.push({ kind: "tournament-golden", ...(await writeFixture("golden/tournaments", id, t)) });
  await new Promise((r) => setTimeout(r, 1500));
}
for (const [id, t] of CLUB_HELD_OUT) {
  if (!shouldFetch(id)) continue;
  wikipediaPages.push({ kind: "club-held-out", ...(await writeFixture("held-out/club-seasons", id, t)) });
  await new Promise((r) => setTimeout(r, 1500));
}
for (const [id, t] of TOURNAMENT_HELD_OUT) {
  if (!shouldFetch(id)) continue;
  wikipediaPages.push({ kind: "tournament-held-out", ...(await writeFixture("held-out/tournaments", id, t)) });
  await new Promise((r) => setTimeout(r, 1500));
}

console.log("done", wikipediaPages.length);