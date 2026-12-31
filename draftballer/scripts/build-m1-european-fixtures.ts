/**
 * Build european club fixtures fixture from pinned club-season pages (European competition sections).
 */
import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";
import { loadM1CoverageConfig } from "../packages/pipeline/src/config/m1-coverage.js";
import { loadM1Coverage2Config } from "../packages/pipeline/src/config/m1-coverage-2.js";
import { draftballerRoot } from "../packages/pipeline/src/config/paths.js";
import { readPinnedWikipediaParse } from "../packages/pipeline/src/sources/wikipedia.js";

const root = draftballerRoot();
const m1 = loadM1CoverageConfig(root);
const m2 = loadM1Coverage2Config(root);
if (!m1 || !m2) throw new Error("M1 configs missing");

function parseFixturesFromHtml(
  html: string,
  ctx: {
    clubSeasonId: string;
    leagueId: string;
    seasonLabel: string;
    competitionEditionId: string;
    pageUrl: string;
    revisionId?: number;
  },
) {
  const $ = cheerio.load(html);
  const fixtures: Array<Record<string, unknown>> = [];
  let european = false;
  const visit = (el: cheerio.Element) => {
    const tag = el.tagName?.toLowerCase();
    if (!tag) return;
    const $el = $(el);
    if (tag === "h2" || tag === "h3" || tag === "div") {
      const headline =
        $el.find(".mw-headline").first().text().trim() || $el.text().trim().slice(0, 80);
      if (/champions league|uefa cup|europa league|european cup/i.test(headline)) {
        european = true;
      } else if ((tag === "h2" || $el.hasClass("mw-heading")) && headline.length > 0) {
        european = false;
      }
    }
    if (tag === "table" && $el.hasClass("wikitable") && european) {
      $el.find("tr").each((i, tr) => {
        if (i === 0) return;
        const cells = $(tr).find("td,th");
        if (cells.length < 3) return;
        const date = $(cells[0]).text().trim();
        const opp = $(cells[1]).text().trim();
        const ha = $(cells[2]).text().trim();
        const score = $(cells[3]).text().trim() || $(cells[2]).text().trim();
        const m = score.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (!opp || !m) return;
        const isHome = /^\s*h(ome)?\s*$/i.test(ha) || /\bhome\b/i.test(ha);
        const isAway = /^\s*a(way)?\s*$/i.test(ha) || /\baway\b/i.test(ha);
        const fixtureId = `eu:${ctx.competitionEditionId}:${ctx.clubSeasonId}:${date}:${opp}`
          .replace(/\s+/g, "-")
          .slice(0, 120);
        fixtures.push({
          fixtureId,
          competitionEditionId: ctx.competitionEditionId,
          seasonLabel: ctx.seasonLabel,
          date: date || undefined,
          homeClubIdent: isAway ? opp : ctx.clubSeasonId,
          awayClubIdent: isAway ? ctx.clubSeasonId : opp,
          homeLeagueId: isHome || !isAway ? ctx.leagueId : undefined,
          awayLeagueId: isAway ? ctx.leagueId : undefined,
          homeGoals: parseInt(m[1]!, 10),
          awayGoals: parseInt(m[2]!, 10),
          source: {
            sourceType: "wikipedia",
            sourceId: `wikipedia:${ctx.clubSeasonId}`,
            pageUrl: ctx.pageUrl,
            licence: "CC-BY-SA-4.0",
            revisionId: ctx.revisionId,
          },
        });
      });
      return;
    }
    $el.children().each((__, child) => visit(child));
  };
  $(".mw-parser-output").children().each((_, el) => visit(el));
  return fixtures;
}

const all: Array<Record<string, unknown>> = [];
for (const ls of m1.leagueSeasons) {
  const edition = m2.uefaClubEditionByLeagueSeason[ls.leagueSeasonId];
  if (!edition) continue;
  for (const c of ls.clubs) {
    if (!c.clubSeasonId || !c.wikipediaSeasonTitle) continue;
    const pin = readPinnedWikipediaParse(c.clubSeasonId);
    if (!pin) continue;
    all.push(
      ...parseFixturesFromHtml(pin.html, {
        clubSeasonId: c.clubSeasonId,
        leagueId: c.leagueId,
        seasonLabel: c.seasonLabel,
        competitionEditionId: edition,
        pageUrl: pin.meta.pageUrl,
        revisionId: pin.meta.revisionId,
      }),
    );
  }
}

const dest = path.join(root, "data/fixtures/european-club/m1-scope.json");
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, `${JSON.stringify({ schemaVersion: 1, fixtures: all }, null, 2)}\n`);
console.log("Wrote", all.length, "fixtures to", dest);