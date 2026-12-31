import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const results = JSON.parse(
  fs.readFileSync(path.join(ROOT, "data/fixtures/league-results/m1-coverage-1.json"), "utf8"),
).seasons;

const m1c2 = JSON.parse(
  fs.readFileSync(path.join(ROOT, "data/curated/m1-coverage-2.json"), "utf8"),
);

function gpgFor(leagueSeasonId) {
  const s = results[leagueSeasonId];
  if (!s?.matches?.length) return 2.6;
  let g = 0;
  for (const m of s.matches) g += m.homeGoals + m.awayGoals;
  return Math.round((g / s.matches.length) * 1000) / 1000;
}

const uclFixtures = JSON.parse(
  fs.readFileSync(path.join(ROOT, "data/fixtures/european-club/m1-scope.json"), "utf8"),
).fixtures;

function plausibleClubIdent(name) {
  const t = String(name ?? "").replace(/\s+/g, " ").trim();
  if (t.length < 2 || t.length > 80) return false;
  if (!/[a-zA-Z]/.test(t)) return false;
  if (/^UTC[+-]?\d*$/i.test(t) || /^[+-]?\d+$/.test(t)) return false;
  if (/matchday\s+\d|quarter[- ]final|semi[- ]final|knockout[- ]stage|group[- ]stage|qualifying\s+round|non[- ]champions|\(\d+\s*teams?\)/i.test(t)) {
    return false;
  }
  if (/^\d{1,2}[–-]\d{1,2}\s+\w+\s+\d{4}$/i.test(t)) return false;
  return true;
}

function gpgForUclEdition(editionId) {
  const matches = uclFixtures.filter(
    (f) =>
      f.competitionEditionId === editionId &&
      f.homeGoals != null &&
      f.awayGoals != null &&
      plausibleClubIdent(f.homeClubIdent) &&
      plausibleClubIdent(f.awayClubIdent),
  );
  if (!matches.length) return 2.85;
  let g = 0;
  for (const m of matches) g += m.homeGoals + m.awayGoals;
  return Math.round((g / matches.length) * 1000) / 1000;
}

function leagueSignalsFromWikipediaPin(leagueSeasonId) {
  const pinPath = path.join(ROOT, "data/pins/wikipedia-parse", `${leagueSeasonId}.json`);
  if (!fs.existsSync(pinPath)) return { subs: 3, varEnabled: false, sourceNote: null };
  const pin = JSON.parse(fs.readFileSync(pinPath, "utf8"));
  const html = pin.html ?? "";
  const varEnabled = /video assistant referee|\\bVAR\\b/i.test(html);
  const subsM = html.match(/(\d)\s*(?:allowed\s*)?substitutes/i);
  const subs = subsM ? parseInt(subsM[1], 10) : 3;
  return {
    subs: Number.isFinite(subs) ? subs : 3,
    varEnabled,
    sourceNote: `Wikipedia league season pin (${leagueSeasonId}).`,
  };
}

function leagueRulesTemplate({ id, edition, teams, win, subs, varEnabled, awayGoals }) {
  return {
    schemaVersion: 1,
    id,
    edition,
    format: "double_round_robin",
    teams,
    matchdays: (teams - 1) * 2,
    points: { win, draw: 1, loss: 0 },
    tieBreakers: ["points", "goal_difference", "goals_for"],
    substitutions: subs,
    extraTimeInLeague: false,
    awayGoalsRule: awayGoals ?? false,
    var: varEnabled ?? false,
    sourceNote: "Historical rules profile for played-era axis (editorial, free sources).",
  };
}

function uefaRulesTemplate(edition, { awayGoals = true, varEnabled = false } = {}) {
  return {
    schemaVersion: 1,
    id: "uefa-champions-league",
    edition,
    format: "group_stage_plus_knockout",
    groupSize: 4,
    points: { win: 3, draw: 1, loss: 0 },
    awayGoalsRule: awayGoals,
    extraTimeInKnockout: true,
    penalties: true,
    substitutions: 3,
    var: varEnabled,
  };
}

function worldCupRules(year) {
  const teams = year >= 1998 ? 32 : 24;
  return {
    schemaVersion: 1,
    id: "fifa-world-cup",
    edition: String(year),
    format: "group_stage_plus_knockout",
    teams,
    groupSize: 4,
    points: { win: 3, draw: 1, loss: 0 },
    awayGoalsRule: false,
    extraTimeInKnockout: true,
    penalties: true,
    substitutions: year >= 2018 ? 3 : 3,
    var: year >= 2018,
  };
}

function euroRules(year) {
  const teams = year >= 2016 ? 24 : 16;
  return {
    schemaVersion: 1,
    id: "uefa-euro",
    edition: String(year),
    format: "group_stage_plus_knockout",
    teams,
    points: { win: 3, draw: 1, loss: 0 },
    extraTimeInKnockout: true,
    penalties: true,
    substitutions: 3,
    var: year >= 2016,
  };
}

const leagueMeta = {
  "esp-la-liga-2014-15": { key: "esp-la-liga", name: "La Liga 2014–15", season: "2014–15", subs: 3, var: false },
  "eng-premier-league-2015-16": {
    key: "eng-premier-league",
    name: "Premier League 2015–16",
    season: "2015–16",
    subs: 3,
    var: false,
  },
  "eng-premier-league-1998-99": {
    key: "eng-premier-league",
    name: "Premier League 1998–99",
    season: "1998–99",
    subs: 3,
    var: false,
  },
  "eng-premier-league-2008-09": {
    key: "eng-premier-league",
    name: "Premier League 2008–09",
    season: "2008–09",
    subs: 3,
    var: false,
  },
  "it-serie-a-2018-19": {
    key: "it-serie-a",
    name: "Serie A 2018–19",
    season: "2018–19",
    subs: 3,
    var: true,
  },
  "eng-premier-league-2018-19": {
    key: "eng-premier-league",
    name: "Premier League 2018–19",
    season: "2018–19",
    subs: 3,
    var: true,
  },
};

const rulesDir = path.join(ROOT, "packages/domain/data/rules");

function writeRulesUnlessCited(rulesFile, rules) {
  const p = path.join(rulesDir, rulesFile);
  if (fs.existsSync(p)) {
    try {
      const existing = JSON.parse(fs.readFileSync(p, "utf8"));
      if (existing?.schemaVersion === 2) return;
    } catch {
      /* fall through */
    }
  }
  fs.writeFileSync(p, `${JSON.stringify(rules, null, 2)}\n`);
}
const editions = JSON.parse(
  fs.readFileSync(path.join(ROOT, "packages/domain/data/competition-editions.json"), "utf8"),
);
const eraProfiles = JSON.parse(
  fs.readFileSync(path.join(ROOT, "packages/era/data/era-profiles.json"), "utf8"),
);
const eraMap = JSON.parse(
  fs.readFileSync(path.join(ROOT, "packages/era/data/edition-era-map.json"), "utf8"),
);

const newEditions = [];
const newEraProfiles = [];
const newEraMap = [];

for (const [id, meta] of Object.entries(leagueMeta)) {
  const rulesFile = `${id}.json`;
  const win = meta.key.startsWith("eng") && id.includes("1998") ? 3 : 3;
  const wiki = leagueSignalsFromWikipediaPin(id);
  const rules = leagueRulesTemplate({
    id: meta.key,
    edition: meta.season,
    teams: 20,
    win,
    subs: wiki.subs ?? meta.subs,
    varEnabled: wiki.varEnabled ?? meta.var,
    awayGoals: false,
  });
  if (wiki.sourceNote) rules.sourceNote = wiki.sourceNote;
  writeRulesUnlessCited(rulesFile, rules);
  newEditions.push({
    id,
    competitionKey: meta.key,
    displayName: meta.name,
    seasonLabel: meta.season,
    rulesFile,
    rulesVersion: meta.season,
    teamCount: 20,
    notes: "M1 historical league-season rules profile.",
  });
  const eraId = `league-env-${id}`;
  newEraProfiles.push({
    id: eraId,
    label: `${meta.name} scoring environment`,
    editorial: false,
    scoringEnvironment: { goalsPerGame: gpgFor(id) },
    leagueSeasonId: id,
  });
  newEraMap.push({ competitionEditionId: id, eraProfileId: eraId });
  const seasonParts = meta.season.match(/(\d{4})[–-](\d{2,4})/);
  const startY = seasonParts ? parseInt(seasonParts[1], 10) : 2000;
  let endYear = seasonParts
    ? seasonParts[2].length === 4
      ? parseInt(seasonParts[2], 10)
      : startY + parseInt(seasonParts[2], 10)
    : 2000;
  if (seasonParts && seasonParts[2].length === 2) {
    const yy = parseInt(seasonParts[2], 10);
    const century = Math.floor(startY / 100) * 100;
    endYear = century + yy;
    if (endYear < startY) endYear += 100;
  }
  const uefaId = m1c2.uefaClubEditionByLeagueSeason[id];
  if (uefaId) {
    const uefaRulesFile = `${uefaId}.json`;
    writeRulesUnlessCited(
      uefaRulesFile,
      uefaRulesTemplate(meta.season, { awayGoals: endYear < 2021, varEnabled: endYear >= 2018 }),
    );
    newEditions.push({
      id: uefaId,
      competitionKey: "uefa-champions-league",
      displayName: `UEFA Champions League ${meta.season}`,
      seasonLabel: meta.season,
      rulesFile: uefaRulesFile,
      rulesVersion: meta.season,
      teamCount: 32,
    });
    const uefaEra = `uefa-env-${uefaId}`;
    const uclGpg = gpgForUclEdition(uefaId);
    newEraProfiles.push({
      id: uefaEra,
      label: `UCL ${meta.season} environment`,
      editorial: false,
      scoringEnvironment: { goalsPerGame: uclGpg },
    });
    newEraMap.push({ competitionEditionId: uefaId, eraProfileId: uefaEra });
  }
  const uelId = m1c2.uefaEuropaEditionByLeagueSeason?.[id];
  if (uelId) {
    const uelRulesFile = `${uelId}.json`;
    const endYearUel = endYear;
    writeRulesUnlessCited(uelRulesFile, {
      ...uefaRulesTemplate(meta.season, { awayGoals: endYearUel < 2021, varEnabled: endYearUel >= 2018 }),
      id: uelId.startsWith("uefa-cup") ? "uefa-cup" : "uefa-europa-league",
    });
    newEditions.push({
      id: uelId,
      competitionKey: uelId.startsWith("uefa-cup") ? "uefa-cup" : "uefa-europa-league",
      displayName: `${uelId.startsWith("uefa-cup") ? "UEFA Cup" : "UEFA Europa League"} ${meta.season}`,
      seasonLabel: meta.season,
      rulesFile: uelRulesFile,
      rulesVersion: meta.season,
      teamCount: 48,
    });
    const uelEra = `uel-env-${uelId}`;
    const uelGpg =
      uclFixtures.filter((f) => f.competitionEditionId === uelId).reduce(
        (acc, m) => acc + (m.homeGoals ?? 0) + (m.awayGoals ?? 0),
        0,
      ) /
      Math.max(1, uclFixtures.filter((f) => f.competitionEditionId === uelId).length);
    newEraProfiles.push({
      id: uelEra,
      label: `UEL ${meta.season} environment`,
      editorial: false,
      scoringEnvironment: { goalsPerGame: Math.round(uelGpg * 1000) / 1000 || 2.7 },
    });
    newEraMap.push({ competitionEditionId: uelId, eraProfileId: uelEra });
  }
}

const intlTournaments = [
  { id: "world-cup-1998", key: "fifa-world-cup", year: 1998, teams: 32 },
  { id: "world-cup-2010", key: "fifa-world-cup", year: 2010, teams: 32 },
  { id: "world-cup-2014", key: "fifa-world-cup", year: 2014, teams: 32 },
  { id: "world-cup-2018", key: "fifa-world-cup", year: 2018, teams: 32 },
  { id: "euro-2008", key: "uefa-euro", year: 2008, teams: 16 },
  { id: "euro-2016", key: "uefa-euro", year: 2016, teams: 24 },
  { id: "copa-america-2015", key: "copa-america", year: 2015, teams: 12 },
  { id: "copa-america-2019", key: "copa-america", year: 2019, teams: 12 },
  { id: "afcon-2019", key: "afcon", year: 2019, teams: 24 },
  { id: "gold-cup-2019", key: "concacaf-gold-cup", year: 2019, teams: 16 },
];

for (const t of intlTournaments) {
  let rules;
  let rulesFile;
  if (t.key === "fifa-world-cup") {
    rules = worldCupRules(t.year);
    rulesFile = `fifa-world-cup-${t.year}.json`;
  } else if (t.key === "uefa-euro") {
    rules = euroRules(t.year);
    rulesFile = `uefa-euro-${t.year}.json`;
  } else {
    rules = euroRules(t.year);
    rules.id = t.key;
    rulesFile = `${t.key}-${t.year}.json`;
  }
  rulesFile = `${t.id}.json`;
  writeRulesUnlessCited(rulesFile, rules);
  newEditions.push({
    id: t.id,
    competitionKey: t.key,
    displayName: t.id.replace(/-/g, " "),
    seasonLabel: String(t.year),
    rulesFile,
    rulesVersion: String(t.year),
    teamCount: t.teams,
  });
  const eraId = `intl-env-${t.id}`;
  newEraProfiles.push({
    id: eraId,
    label: `${t.id} tournament environment`,
    editorial: true,
    scoringEnvironment: { goalsPerGame: 2.55 },
    competitionEditionId: t.id,
  });
  newEraMap.push({ competitionEditionId: t.id, eraProfileId: eraId });
}

const mergedEditions = [...editions];
const seen = new Set(editions.map((e) => e.id));
for (const e of newEditions) {
  if (!seen.has(e.id)) {
    mergedEditions.push(e);
    seen.add(e.id);
  }
}
fs.writeFileSync(
  path.join(ROOT, "packages/domain/data/competition-editions.json"),
  `${JSON.stringify(mergedEditions, null, 2)}\n`,
);

const mergedEra = [...eraProfiles];
for (const p of newEraProfiles) {
  const idx = mergedEra.findIndex((x) => x.id === p.id);
  if (idx >= 0) mergedEra[idx] = p;
  else mergedEra.push(p);
}
fs.writeFileSync(
  path.join(ROOT, "packages/era/data/era-profiles.json"),
  `${JSON.stringify(mergedEra, null, 2)}\n`,
);

const mergedMap = [...eraMap];
const mapSeen = new Set(eraMap.map((m) => m.competitionEditionId));
for (const m of newEraMap) {
  if (!mapSeen.has(m.competitionEditionId)) {
    mergedMap.push(m);
    mapSeen.add(m.competitionEditionId);
  }
}
fs.writeFileSync(
  path.join(ROOT, "packages/era/data/edition-era-map.json"),
  `${JSON.stringify(mergedMap, null, 2)}\n`,
);

console.log("Generated", newEditions.length, "editions,", newEraProfiles.length, "era profiles");