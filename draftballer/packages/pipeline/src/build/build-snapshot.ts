import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import type {
  ClubSeasonCatalogueEntry,
  LeagueSeasonCatalogueEntry,
  ClubSeasonMemberCcBySa,
  InternationalSquadMember,
  PlayerClubContext,
  PlayerIdentityCc0,
  PlayerInternationalContext,
  SnapshotManifest,
} from "../build/snapshot-types.js";
import {
  FORBIDDEN_SOURCE_PATTERNS,
  assertSquadRowsValid,
  evaluateClubPlayingTimeCoverage,
  evaluateIdentityGates,
  GATE_MAX_BLANK_NAME_RATE,
  GATE_MAX_MISSING_COUNTRY_RATE,
  isClubSeasonCoverageEligible,
} from "@draftballer/data";
import { playerIdFromWikiTitle } from "../util/player-id.js";
import { countryLabelFromInternationalNationCode } from "../util/international-nation-label.js";
import { draftballerOffline } from "../util/offline.js";
import { getInternationalTournament } from "@draftballer/domain";
import {
  extractInternationalSquadsFromHtml,
  extractSquadRowsFromSeasonHtml,
  fetchWikipediaHtml,
  readPinnedWikipediaParse,
  resolveWikipediaTitle,
  writePinnedWikipediaParse,
} from "../sources/wikipedia.js";
import { sanitizeNationalityLabel } from "../sources/wikipedia-table-utils.js";
import {
  fetchIdentitiesForQids,
  fetchWikidataQidsForTitles,
  humanCheckForQid,
} from "../sources/wikidata.js";
import { ageAtSeasonStartFromBirthDate } from "./season-age.js";
import {
  ensureWorldCupRepo,
  loadWorldCupFinalResult,
  loadWorldCupSquads,
  worldCupResultsCoverage,
} from "../sources/openfootball.js";
import {
  countCsvRows,
  countSchochasticsResultArtifacts,
  ensureMartj42,
  ensureSchochastics,
  leagueResultsCoverage,
} from "../sources/results-repos.js";
import {
  buildingSnapshotDir,
  cacheDir,
  curatedPoolPath,
  draftballerRoot,
  finalizeSnapshotDir,
} from "../config/paths.js";
import {
  loadM1CoverageConfig,
  mergedClubSeasonSpecs,
  m1CoverageEnabled,
  type M1ClubSeasonSpec,
} from "../config/m1-coverage.js";
import {
  computeStandings,
  loadLeagueResultsFixture,
  pointsRuleForLeague,
} from "../sources/league-results.js";
import { applySeasonStatCaps } from "../sources/season-stat-limits.js";
import {
  leagueTablesMatchWithClubMap,
  parseLeagueFinalTable,
  parseLeagueTablePointDeductions,
} from "../sources/wikipedia-league-table.js";
import { validateClubSeasonPinTitle } from "../sources/club-season-pin.js";
import { m1ClubAliasForIdent } from "../sources/m1-club-aliases.js";
import {
  loadSourcesLock,
  wikipediaLockForClubSeason,
  wikipediaLockForTournament,
} from "../config/sources-lock.js";
import { resolveClubSeasonPageWithFallback } from "../sources/wikipedia-club-season-fallback.js";
import {
  fetchWikipediaHtmlForLang,
  type WikiFallbackLang,
} from "../sources/wikipedia-locale.js";
import { loadWikidataFixture, titleToQidFromFixture } from "../sources/wikidata-fixture.js";
import { readPinSquadCache, writePinSquadCache } from "../sources/pin-squad-cache.js";
import { loadM1Coverage2Config } from "../config/m1-coverage-2.js";
import {
  attachInternationalRecognition,
  buildRecognitionRecords,
  inferPlayerMoves,
  loadEuropeanClubFixturesFixture,
  m1LeagueSeasonIdSet,
  m1TournamentIdSet,
} from "./m1-coverage-2-assemble.js";
import { fetchCareerInternationalForQids } from "../sources/wikidata-career-international.js";
import { fetchClubSpellsForQids } from "../sources/wikidata-club-spells.js";
import {
  buildCareerInternationalRecognition,
  wikiCareerMapFromFixture,
  inferMovesFromWikidataP54,
  mergePlayerMoves,
} from "./m1-wikidata-extensions.js";

function fixtureTitleToQidMap(titles: string[]): Map<string, string> {
  const fixture = loadWikidataFixture();
  const map = new Map<string, string>();
  if (!fixture) return map;
  for (const t of titles) {
    const qid = titleToQidFromFixture(t, fixture);
    if (qid) map.set(t, qid);
  }
  return map;
}

function allFixtureTitleToQid(): Map<string, string> {
  const fixture = loadWikidataFixture();
  if (!fixture?.titleToQid) return new Map();
  return new Map(Object.entries(fixture.titleToQid));
}

function loadBirthDateByWikipediaTitle(): Map<string, string> {
  const fixture = loadWikidataFixture();
  if (!fixture?.birthDateByWikipediaTitle) return new Map();
  return new Map(Object.entries(fixture.birthDateByWikipediaTitle));
}

function playerQidOverrideByPlayerId(): Map<string, string> {
  const fixture = loadWikidataFixture();
  if (!fixture?.playerQidByPlayerId) return new Map();
  return new Map(Object.entries(fixture.playerQidByPlayerId));
}

function extractClubSquadRows(
  clubSeasonId: string,
  html: string,
  revisionId: number | undefined,
  wikiLanguage: WikiFallbackLang,
) {
  const cached = readPinSquadCache(clubSeasonId, revisionId, html);
  if (cached) return cached;
  const rows = extractSquadRowsFromSeasonHtml(html, { wikiLanguage }).map((r) => ({
    ...r,
    nationality: sanitizeNationalityLabel(r.nationality),
  }));
  if (revisionId) {
    writePinSquadCache(clubSeasonId, revisionId, html, rows);
  }
  return rows;
}

type CuratedPool = {
  id: string;
  clubSeasons: Array<{
    clubSeasonId: string;
    clubDisplayName: string;
    seasonLabel: string;
    leagueId: string;
    leagueDisplayName: string;
    divisionTier: number;
    wikipediaSeasonTitle: string;
  }>;
  internationalTournaments: Array<{
    tournamentId: string;
    displayName: string;
    openfootballEdition: string;
    nationCodes: string[];
  }>;
  wikipediaInternationalPages: Array<{
    tournamentId: string;
    wikipediaTitle: string;
    nationFilter?: string[];
  }>;
};

function writeJson(p: string, value: unknown): void {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function seasonEndYear(label: string): number {
  const m = label.match(/(\d{4})[–-](\d{2,4})/);
  if (!m) return 2000;
  const end = m[2]!.length === 2 ? 2000 + parseInt(m[2]!, 10) : parseInt(m[2]!, 10);
  return end;
}

function leagueFileHint(leagueId: string): string {
  if (leagueId.startsWith("eng")) return "england";
  if (leagueId.startsWith("esp")) return "spain";
  if (leagueId.startsWith("de")) return "germany";
  if (leagueId.startsWith("it")) return "italy";
  if (leagueId.startsWith("nl")) return "netherlands";
  return leagueId;
}

export async function runPipeline(options?: {
  snapshotId?: string;
  /** When set, write the finished snapshot here instead of data/snapshots/ under the repo root. */
  snapshotOutputParentDir?: string;
}): Promise<string> {
  const root = draftballerRoot();
  const curated: CuratedPool = JSON.parse(
    fs.readFileSync(curatedPoolPath(root), "utf8"),
  ) as CuratedPool;
  const m1ConfigEarly = m1CoverageEnabled(root, options?.snapshotId);
  const outDir = buildingSnapshotDir(root);
  const cache = cacheDir(root);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(cache, { recursive: true });

  const sourcesLock = loadSourcesLock(root);
  const gitLock = sourcesLock?.git ?? {};
  const wcRepo = ensureWorldCupRepo(cache, gitLock["openfootball-worldcup"]?.commitSha);
  const martjDir = ensureMartj42(cache, gitLock["martj42-international_results"]?.commitSha);
  const schochDir = ensureSchochastics(
    cache,
    gitLock["schochastics-football-data"]?.commitSha,
  );
  const martjRows = countCsvRows(path.join(martjDir, "results.csv"));
  const schochMatchFiles = countSchochasticsResultArtifacts(schochDir);

  const clubMembers: ClubSeasonMemberCcBySa[] = [];
  const squadBirthByPlayerId = new Map<string, string>();
  const catalogue: ClubSeasonCatalogueEntry[] = [];
  const leagueSeasonCatalogue: LeagueSeasonCatalogueEntry[] = [];
  const snapshotId =
    options?.snapshotId ??
    `v1-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}Z`;
  const m1Config = m1ConfigEarly ? loadM1CoverageConfig(root) : null;
  const m1Coverage2 = m1Config ? loadM1Coverage2Config(root) : null;
  if (m1Coverage2) {
    curated.internationalTournaments = m1Coverage2.internationalTournaments.map((t) => ({
      tournamentId: t.tournamentId,
      displayName: t.displayName,
      openfootballEdition: t.openfootballEdition,
      nationCodes: t.nationCodes,
    }));
    curated.wikipediaInternationalPages = m1Coverage2.wikipediaInternationalPages.map((p) => ({
      tournamentId: p.tournamentId,
      wikipediaTitle: p.wikipediaTitle,
    }));
  }
  const m1ResultsClubMapPath = path.join(root, "data/curated/m1-results-club-map.json");
  const m1ResultsClubMap = (() => {
    if (!m1Config || !fs.existsSync(m1ResultsClubMapPath)) return null;
    const raw = JSON.parse(fs.readFileSync(m1ResultsClubMapPath, "utf8")) as {
      byLeagueSeason?: Record<
        string,
        Record<string, { wikipediaClubTitle?: string; clubDisplayName?: string }>
      >;
    };
    return raw.byLeagueSeason ?? null;
  })();
  const initialClubSpecs: M1ClubSeasonSpec[] = curated.clubSeasons.map((cs) => ({
    ...cs,
    inInitialCuratedPool: true,
  }));
  const m1ClubSpecs = m1Config ? m1Config.leagueSeasons.flatMap((ls) => ls.clubs) : [];
  const clubSeasonsToIngest = mergedClubSeasonSpecs(initialClubSpecs, m1ClubSpecs);
  const attributionCcBySa: Array<{
    pageTitle: string;
    pageUrl: string;
    licence: "CC-BY-SA-4.0";
    usedFor: string;
  }> = [];
  const nonEnglishClubSeasonSources: Array<{
    clubSeasonId: string;
    wikiLanguage: string;
    pageTitle: string;
    pageUrl: string;
  }> = [];

  const wikiTitlesForQid: string[] = [];

  for (const cs of clubSeasonsToIngest) {
    const m1LeagueClub = Boolean(cs.leagueSeasonId && m1Config);
    if (!cs.wikipediaSeasonTitle?.trim() && !m1LeagueClub) {
      continue;
    }
    const locked = wikipediaLockForClubSeason(
      sourcesLock,
      cs.clubSeasonId,
      cs.wikipediaSeasonTitle ?? "",
    );
    const mapRow =
      cs.leagueSeasonId && cs.schochasticsIdent && m1ResultsClubMap
        ? (m1ResultsClubMap[cs.leagueSeasonId]?.[cs.schochasticsIdent] as
            | { wikipediaClubTitle?: string }
            | undefined)
        : undefined;
    const aliasRow =
      cs.schochasticsIdent && cs.leagueSeasonId
        ? m1ClubAliasForIdent(cs.leagueSeasonId, cs.schochasticsIdent)
        : undefined;
    const pinPath = path.join(root, "data/pins/wikipedia-parse", `${cs.clubSeasonId}.json`);
    const existingPin = readPinnedWikipediaParse(cs.clubSeasonId);
    const pinLang = existingPin?.meta.wikiLanguage ?? "en";
    const pinClubName =
      mapRow?.wikipediaClubTitle ?? aliasRow?.wikipediaClubTitle ?? cs.clubDisplayName;
    if (
      !draftballerOffline() &&
      existingPin &&
      pinLang === "en" &&
      !validateClubSeasonPinTitle(existingPin.meta.title, cs.seasonLabel, pinClubName).valid &&
      !validateClubSeasonPinTitle(existingPin.meta.title, cs.seasonLabel, cs.clubDisplayName).valid
    ) {
      fs.unlinkSync(pinPath);
    }

    let meta: Awaited<ReturnType<typeof fetchWikipediaHtml>>["meta"];
    let html: string;
    let sourceLanguage: WikiFallbackLang = "en";

    if (locked?.revisionId && locked.title) {
      const lang = (locked.wikiLanguage ?? "en") as WikiFallbackLang;
      const pinned = await fetchWikipediaHtmlForLang(lang, locked.title, locked.revisionId, {
        pinId: cs.clubSeasonId,
      });
      meta = pinned.meta;
      html = pinned.html;
      sourceLanguage = lang;
    } else {
      const onDiskPin = readPinnedWikipediaParse(cs.clubSeasonId);
      if (onDiskPin?.html && onDiskPin.meta.revisionId) {
        meta = onDiskPin.meta;
        html = onDiskPin.html;
        sourceLanguage = (onDiskPin.meta.wikiLanguage ?? "en") as WikiFallbackLang;
      } else if (draftballerOffline()) {
        throw new Error(`DRAFTBALLER_OFFLINE: no pin or lock entry for club-season ${cs.clubSeasonId}`);
      } else {
        const resolved = await resolveClubSeasonPageWithFallback({
          clubSeasonId: cs.clubSeasonId,
          clubDisplayName: cs.clubDisplayName,
          seasonLabel: cs.seasonLabel,
          leagueId: cs.leagueId,
          wikipediaSeasonTitle: cs.wikipediaSeasonTitle || locked?.title,
          wikipediaClubTitle: mapRow?.wikipediaClubTitle ?? aliasRow?.wikipediaClubTitle,
        });
        if (!resolved) continue;
        meta = resolved.meta;
        html = resolved.html;
        sourceLanguage = resolved.sourceLanguage;
      }
    }

    if (
      !draftballerOffline() &&
      sourceLanguage === "en" &&
      cs.wikipediaSeasonTitle?.trim()
    ) {
      const resolvedTitle = await resolveWikipediaTitle(meta.title);
      if (resolvedTitle !== meta.title) {
        const enRefetch = await fetchWikipediaHtml(resolvedTitle, meta.revisionId, {
          pinId: cs.clubSeasonId,
        });
        meta = enRefetch.meta;
        html = enRefetch.html;
      }
    }

    const fixtureBundleEarly = cs.leagueSeasonId
      ? loadLeagueResultsFixture(cs.leagueSeasonId)
      : undefined;
    const leagueResultsJoinedEarly = Boolean(
      fixtureBundleEarly && fixtureBundleEarly.matches.length > 0,
    );
    const leagueMatchesPlayedEarly =
      fixtureBundleEarly && fixtureBundleEarly.matches.length > 0
        ? computeStandings(
            fixtureBundleEarly.matches,
            pointsRuleForLeague(cs.leagueId, seasonEndYear(cs.seasonLabel)),
          ).find((s) => s.teamIdent === cs.schochasticsIdent)?.played
        : undefined;

    if (!draftballerOffline() && sourceLanguage === "en") {
      const previewExtracted = extractClubSquadRows(
        cs.clubSeasonId,
        html,
        meta.revisionId,
        sourceLanguage,
      );
      const previewRows = previewExtracted.map((row) => {
        const capped = applySeasonStatCaps(row, leagueMatchesPlayedEarly);
        return {
          appearances: capped.allCompetitionAppearances ?? capped.appearances ?? undefined,
          leagueAppearances: capped.leagueAppearances ?? undefined,
          allCompetitionAppearances: capped.allCompetitionAppearances ?? undefined,
          starts: capped.starts,
        };
      });
      const previewCov = evaluateClubPlayingTimeCoverage(previewRows);
      if (
        previewRows.length >= 11 &&
        !isClubSeasonCoverageEligible({
          ...previewCov,
          hasSquad: true,
          leagueResultsJoined: leagueResultsJoinedEarly,
        })
      ) {
        const alt = await resolveClubSeasonPageWithFallback(
          {
            clubSeasonId: cs.clubSeasonId,
            clubDisplayName: cs.clubDisplayName,
            seasonLabel: cs.seasonLabel,
            leagueId: cs.leagueId,
            wikipediaSeasonTitle: cs.wikipediaSeasonTitle,
            wikipediaClubTitle: mapRow?.wikipediaClubTitle ?? aliasRow?.wikipediaClubTitle,
          },
          { skipLanguages: ["en"] },
        );
        if (alt) {
          meta = alt.meta;
          html = alt.html;
          sourceLanguage = alt.sourceLanguage;
        }
      }
    }

    if (!draftballerOffline()) {
      writePinnedWikipediaParse(cs.clubSeasonId, { meta, html });
    }
    if (sourceLanguage !== "en") {
      nonEnglishClubSeasonSources.push({
        clubSeasonId: cs.clubSeasonId,
        wikiLanguage: sourceLanguage,
        pageTitle: meta.title,
        pageUrl: meta.pageUrl,
      });
    }
    attributionCcBySa.push({
      pageTitle: meta.title,
      pageUrl: meta.pageUrl,
      licence: "CC-BY-SA-4.0",
      usedFor: `club-season squad ${cs.clubSeasonId}${sourceLanguage !== "en" ? ` (${sourceLanguage}.wikipedia.org)` : ""}`,
    });
    const fixtureBundle = cs.leagueSeasonId
      ? loadLeagueResultsFixture(cs.leagueSeasonId)
      : undefined;
    const leagueMatchesPlayed =
      fixtureBundle && fixtureBundle.matches.length > 0
        ? computeStandings(
            fixtureBundle.matches,
            pointsRuleForLeague(cs.leagueId, seasonEndYear(cs.seasonLabel)),
          ).find((s) => s.teamIdent === cs.schochasticsIdent)?.played
        : undefined;
    const extracted = extractClubSquadRows(
      cs.clubSeasonId,
      html,
      meta.revisionId,
      sourceLanguage,
    );
    let statsIncompleteBeforeCaps = 0;
    const squadRows = extracted.map((row) => {
      if (row.statsIncomplete) statsIncompleteBeforeCaps += 1;
      const capped = applySeasonStatCaps(row, leagueMatchesPlayed);
      if (capped.statsIncomplete) row.statsIncomplete = true;
      if (capped.statsIncompleteReason) {
        row.statsIncompleteReason = capped.statsIncompleteReason;
      }
      row.leagueAppearances = capped.leagueAppearances ?? undefined;
      row.leagueGoals = capped.leagueGoals ?? undefined;
      row.allCompetitionAppearances = capped.allCompetitionAppearances ?? undefined;
      row.allCompetitionGoals = capped.allCompetitionGoals ?? undefined;
      row.appearances =
        capped.allCompetitionAppearances ?? capped.appearances ?? undefined;
      row.goals = capped.allCompetitionGoals ?? capped.goals ?? undefined;
      return row;
    });
    const statsIncompleteAfterCaps = squadRows.filter((r) => r.statsIncomplete).length;
    const wikiTitlesClub = squadRows
      .map((r) => r.wikipediaPlayerTitle)
      .filter((t): t is string => Boolean(t));
    const titleToQidClub = draftballerOffline()
      ? fixtureTitleToQidMap([...new Set(wikiTitlesClub)])
      : await fetchWikidataQidsForTitles([...new Set(wikiTitlesClub)], sourceLanguage);
    const squadValidationRows = squadRows.map((r) => {
      const qid = r.wikipediaPlayerTitle
        ? titleToQidClub.get(r.wikipediaPlayerTitle)
        : undefined;
      const human = humanCheckForQid(qid);
      return {
        displayName: r.displayName,
        positions: r.positions.length ? r.positions : ["unknown"],
        wikipediaPlayerTitle: r.wikipediaPlayerTitle,
        shirtNumber: r.shirtNumber,
        appearances: r.appearances,
        goals: r.goals,
        wikidataIsHuman: human,
      };
    });
    if (cs.inInitialCuratedPool || squadRows.length >= 11) {
      assertSquadRowsValid(cs.clubSeasonId, squadValidationRows, {
        clubDisplayName: cs.clubDisplayName,
      });
    }
    const withStats = squadRows.filter(
      (r) => r.appearances !== undefined || r.goals !== undefined,
    ).length;
    const playingTime: "complete" | "partial" | "missing" =
      squadRows.length === 0
        ? "missing"
        : withStats / squadRows.length >= 0.5
          ? withStats / squadRows.length >= 0.8
            ? "complete"
            : "partial"
          : "missing";
    const squadStatus: "complete" | "partial" | "missing" =
      squadRows.length >= 11 ? "complete" : squadRows.length > 0 ? "partial" : "missing";
    const endYear = seasonEndYear(cs.seasonLabel);
    const resultsFixture = cs.leagueSeasonId
      ? loadLeagueResultsFixture(cs.leagueSeasonId)
      : undefined;
    const results =
      resultsFixture && resultsFixture.matches.length > 0
        ? "complete"
        : leagueResultsCoverage(schochDir, leagueFileHint(cs.leagueId), endYear);
    const playingCov = evaluateClubPlayingTimeCoverage(
      squadRows.map((r) => ({
        appearances: r.appearances,
        leagueAppearances: r.leagueAppearances,
        allCompetitionAppearances: r.allCompetitionAppearances,
        starts: r.starts,
      })),
    );
    const leagueResultsJoined = Boolean(resultsFixture && resultsFixture.matches.length > 0);
    const coverageEligible = isClubSeasonCoverageEligible({
      ...playingCov,
      hasSquad: squadRows.length >= 11,
      leagueResultsJoined,
    });

    catalogue.push({
      clubSeasonId: cs.clubSeasonId,
      clubDisplayName: cs.clubDisplayName,
      seasonLabel: cs.seasonLabel,
      leagueId: cs.leagueId,
      leagueDisplayName: cs.leagueDisplayName,
      divisionTier: cs.divisionTier,
      wikipediaSeasonTitle: meta.title,
      inInitialCuratedPool: cs.inInitialCuratedPool,
      leagueSeasonId: cs.leagueSeasonId,
      schochasticsIdent: cs.schochasticsIdent,
      squadCount: squadRows.length,
      completeness: {
        squad: squadStatus,
        playingTime,
        results,
        lineup: "missing",
      },
      coverage: cs.leagueSeasonId
        ? {
            eligible: coverageEligible,
            appearanceCoverageRate: playingCov.rate,
            playersWithPlayingTime: playingCov.playersWithPlayingTime,
            playersInDenominator: playingCov.playersInDenominator,
            playersInSquad: playingCov.playersInSquad,
            leagueResultsJoined,
          }
        : undefined,
      notes:
        [
          playingTime === "missing"
            ? /\bappearances\b/i.test(html) || /\btop scorers\b/i.test(html)
              ? "Squad listed on season page but playing-time stats did not reach 90% coverage."
              : "No per-season appearances or goals table on English Wikipedia season page (roster-only layout)."
            : undefined,
          cs.leagueSeasonId
            ? `statsIncomplete ${statsIncompleteBeforeCaps}→${statsIncompleteAfterCaps} after caps (league Pld ${leagueMatchesPlayed ?? "?"})`
            : undefined,
          sourceLanguage !== "en"
            ? `Wikipedia squad source: ${sourceLanguage}.wikipedia.org (${meta.pageUrl})`
            : undefined,
        ]
          .filter(Boolean)
          .join(" ") || undefined,
    });

    for (const row of squadRows) {
      const playerId = playerIdFromWikiTitle(row.wikipediaPlayerTitle, row.displayName);
      const wikiTitle = row.wikipediaPlayerTitle ?? row.displayName;
      wikiTitlesForQid.push(wikiTitle);
      if (row.birthDate) squadBirthByPlayerId.set(playerId, row.birthDate);
      clubMembers.push({
        playerId,
        clubSeasonId: cs.clubSeasonId,
        displayName: row.displayName,
        shirtNumber: row.shirtNumber,
        positions: row.positions.length ? row.positions : ["unknown"],
        nationality: row.nationality,
        ageAtSeasonStart: row.age,
        appearances: row.appearances,
        substituteAppearances: row.substituteAppearances,
        goals: row.goals,
        leagueAppearances: row.leagueAppearances,
        leagueGoals: row.leagueGoals,
        allCompetitionAppearances: row.allCompetitionAppearances,
        allCompetitionGoals: row.allCompetitionGoals,
        starts: row.starts,
        statsIncomplete: row.statsIncomplete,
        statsIncompleteReason: row.statsIncompleteReason,
        licence: "CC-BY-SA-4.0",
        wikipediaPlayerTitle: row.wikipediaPlayerTitle,
        wikipediaSeasonPageTitle: meta.title,
        wikipediaRevisionId: meta.revisionId,
        wikipediaPageUrl: meta.pageUrl,
      });
    }
  }

  if (m1Config) {
    const catalogueIds = new Set(catalogue.map((c) => c.clubSeasonId));
    for (const ls of m1Config.leagueSeasons) {
      for (const c of ls.clubs) {
        if (!c.clubSeasonId || catalogueIds.has(c.clubSeasonId) || c.wikipediaSeasonTitle?.trim()) {
          continue;
        }
        const mapRow = m1ResultsClubMap?.[ls.leagueSeasonId]?.[c.schochasticsIdent ?? ""];
        catalogue.push({
          clubSeasonId: c.clubSeasonId,
          clubDisplayName: c.clubDisplayName,
          seasonLabel: c.seasonLabel,
          leagueId: c.leagueId,
          leagueDisplayName: c.leagueDisplayName,
          divisionTier: c.divisionTier,
          inInitialCuratedPool: false,
          leagueSeasonId: ls.leagueSeasonId,
          schochasticsIdent: c.schochasticsIdent,
          squadCount: 0,
          completeness: {
            squad: "missing",
            playingTime: "missing",
            results: "complete",
            lineup: "missing",
          },
          coverage: {
            eligible: false,
            appearanceCoverageRate: 0,
            playersWithPlayingTime: 0,
            playersInSquad: 0,
            leagueResultsJoined: Boolean(
              loadLeagueResultsFixture(ls.leagueSeasonId)?.matches.length,
            ),
          },
          notes: c.mappingNotes ?? (mapRow as { mappingNotes?: string })?.mappingNotes ?? "No English season article.",
        } as ClubSeasonCatalogueEntry & { schochasticsIdent?: string });
        catalogueIds.add(c.clubSeasonId);
      }
    }
  }

  const internationalSquads: InternationalSquadMember[] = [];
  const playerIntlContext: PlayerInternationalContext[] = [];
  const internationalTournamentResults: Array<{
    tournamentId: string;
    winnerNationCode?: string;
    runnerUpNationCode?: string;
    notes?: string;
    source: {
      sourceType: "openfootball" | "wikipedia";
      sourceId: string;
      licence: "CC0" | "CC-BY-SA-4.0";
      pageUrl?: string;
    };
  }> = [];

  if (m1Coverage2) {
    for (const year of ["1998", "2010", "2014"]) {
      const final = loadWorldCupFinalResult(wcRepo, year);
      if (!final.winnerCode && !final.runnerUpCode && !final.rawFinalLine) continue;
      const tournamentId =
        year === "1998"
          ? "world-cup-1998"
          : year === "2010"
            ? "world-cup-2010"
            : "world-cup-2014";
      if (internationalTournamentResults.some((r) => r.tournamentId === tournamentId)) continue;
      internationalTournamentResults.push({
        tournamentId,
        winnerNationCode: final.winnerCode,
        runnerUpNationCode: final.runnerUpCode,
        notes: final.rawFinalLine,
        source: {
          sourceType: "openfootball",
          sourceId: `openfootball:worldcup:${year}:cup-finals`,
          licence: "CC0",
        },
      } as (typeof internationalTournamentResults)[number]);
    }
  }

  for (const t of curated.internationalTournaments) {
    const players = loadWorldCupSquads(wcRepo, t.openfootballEdition, t.nationCodes);
    void worldCupResultsCoverage(wcRepo, t.openfootballEdition);
    if (m1Coverage2) {
      const final = loadWorldCupFinalResult(wcRepo, t.openfootballEdition);
      if (final.winnerCode || final.runnerUpCode || final.rawFinalLine) {
        internationalTournamentResults.push({
          tournamentId: t.tournamentId,
          winnerNationCode: final.winnerCode,
          runnerUpNationCode: final.runnerUpCode,
          notes: final.rawFinalLine,
          source: {
            sourceType: "openfootball",
            sourceId: `openfootball:worldcup:${t.openfootballEdition}:cup.txt`,
            licence: "CC0",
          },
        });
      }
    }
    const namesPerNation = new Map<string, Map<string, number>>();
    for (const p of players) {
      const bucket = namesPerNation.get(p.nationCode) ?? new Map<string, number>();
      bucket.set(p.name, (bucket.get(p.name) ?? 0) + 1);
      namesPerNation.set(p.nationCode, bucket);
    }
    for (const p of players) {
      const dup = (namesPerNation.get(p.nationCode)?.get(p.name) ?? 0) > 1;
      const displayName =
        dup && p.number !== undefined ? `${p.name} (#${p.number})` : p.name;
      const playerId = playerIdFromWikiTitle(undefined, displayName);
      internationalSquads.push({
        playerId,
        tournamentId: t.tournamentId,
        nationCode: p.nationCode,
        displayName,
        position: p.position,
        birthDate: p.birthDate,
        clubAtTournament: p.club,
        capsAtTournament: p.caps,
        licence: "CC0",
        openfootballPath: `${t.openfootballEdition}/squads`,
      });
      playerIntlContext.push({
        playerId,
        tournamentId: t.tournamentId,
        nationCode: p.nationCode,
        capsAtTournament: p.caps,
      });
    }
  }

  for (const page of curated.wikipediaInternationalPages) {
    const locked = wikipediaLockForTournament(sourcesLock, page.tournamentId, page.wikipediaTitle);
    const title = locked?.title ?? page.wikipediaTitle;
    const { meta, html } = await fetchWikipediaHtml(title, locked?.revisionId, {
      pinId: page.tournamentId,
    });
    attributionCcBySa.push({
      pageTitle: meta.title,
      pageUrl: meta.pageUrl,
      licence: "CC-BY-SA-4.0",
      usedFor: `international squads ${page.tournamentId}`,
    });
    const tournamentMeta = getInternationalTournament(page.tournamentId);
    if (!tournamentMeta?.teamCount) {
      throw new Error(
        `Missing expectedTeamCount in international-tournaments.json for ${page.tournamentId}`,
      );
    }
    const sections = extractInternationalSquadsFromHtml(html, {
      expectedTeamCount: tournamentMeta.teamCount,
    });
    if (sections.reduce((n, s) => n + s.rows.length, 0) === 0) {
      throw new Error(
        `Wikipedia international squads page produced zero rows for ${page.tournamentId} (${meta.title})`,
      );
    }
    for (const section of sections) {
      if (section.rows.length < 11) continue;
      const nationLabel = section.nationHeading.replace(/\s*\(.*\)\s*$/, "").trim();
      const nationCode =
        nationLabel
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 12) || "unknown";
      assertSquadRowsValid(
        `${page.tournamentId}:${nationLabel}`,
        section.rows.map((r) => ({
          displayName: r.displayName,
          positions: r.positions.length ? r.positions : ["unknown"],
          wikipediaPlayerTitle: r.wikipediaPlayerTitle,
        })),
      );
      for (const row of section.rows) {
        const playerId = playerIdFromWikiTitle(row.wikipediaPlayerTitle, row.displayName);
        if (row.wikipediaPlayerTitle) wikiTitlesForQid.push(row.wikipediaPlayerTitle);
        internationalSquads.push({
          playerId,
          tournamentId: page.tournamentId,
          nationCode,
          displayName: row.displayName,
          position: row.positions[0],
          birthDate: row.birthDate,
          clubAtTournament: row.clubAtTournament,
          capsAtTournament: row.appearances,
          internationalGoals: row.goals,
          licence: "CC-BY-SA-4.0",
          wikipediaPlayerTitle: row.wikipediaPlayerTitle,
          wikipediaPageUrl: meta.pageUrl,
        });
        playerIntlContext.push({
          playerId,
          tournamentId: page.tournamentId,
          nationCode,
          capsAtTournament: row.appearances,
          internationalGoals: row.goals,
        });
      }
    }
  }

  const titleToQid = draftballerOffline()
    ? fixtureTitleToQidMap([...new Set(wikiTitlesForQid)])
    : await fetchWikidataQidsForTitles([...new Set(wikiTitlesForQid)]);
  const qidByPlayerIdOverride = playerQidOverrideByPlayerId();
  const qids = [
    ...new Set([...titleToQid.values(), ...qidByPlayerIdOverride.values()]),
  ];
  const wikidataMap = await fetchIdentitiesForQids(qids);

  const fixtureTitleMap = allFixtureTitleToQid();
  for (const s of internationalSquads) {
    if (s.licence !== "CC-BY-SA-4.0") continue;
    if (s.wikipediaPlayerTitle) {
      const qid =
        titleToQid.get(s.wikipediaPlayerTitle) ?? fixtureTitleMap.get(s.wikipediaPlayerTitle);
      if (qid) s.wikidataQid = qid;
    }
    if (!s.wikidataQid) {
      const byName = fixtureTitleMap.get(s.displayName);
      if (byName) s.wikidataQid = byName;
    }
  }

  const clubNatNullBeforeWd = clubMembers.filter((m) => !m.nationality).length;
  for (const m of clubMembers) {
    if (m.nationality && sanitizeNationalityLabel(m.nationality)) continue;
    if (m.nationality && !sanitizeNationalityLabel(m.nationality)) {
      m.nationality = undefined;
    }
    const qid = m.wikipediaPlayerTitle ? titleToQid.get(m.wikipediaPlayerTitle) : undefined;
    const wd = qid ? wikidataMap.get(qid) : undefined;
    const nat = wd?.nationalities?.find((n) => sanitizeNationalityLabel(n));
    if (nat) m.nationality = sanitizeNationalityLabel(nat);
  }
  const clubNatNullAfterWd = clubMembers.filter((m) => !m.nationality).length;
  const clubMembersMissingWikidataQid = clubMembers.filter(
    (m) => m.wikipediaPlayerTitle && !titleToQid.get(m.wikipediaPlayerTitle),
  ).length;

  const catalogueByClubSeasonId = new Map(catalogue.map((c) => [c.clubSeasonId, c]));
  const birthDateByTitle = loadBirthDateByWikipediaTitle();
  for (const m of clubMembers) {
    const cat = catalogueByClubSeasonId.get(m.clubSeasonId);
    const qid = m.wikipediaPlayerTitle ? titleToQid.get(m.wikipediaPlayerTitle) : undefined;
    const squadBirth = squadBirthByPlayerId.get(m.playerId);
    const titleBirth =
      m.wikipediaPlayerTitle && birthDateByTitle.get(m.wikipediaPlayerTitle);
    const fixtureIdentity = qid ? loadWikidataFixture()?.identitiesByQid[qid] : undefined;
    const bd =
      (qid ? wikidataMap.get(qid)?.birthDate ?? fixtureIdentity?.birthDate : undefined) ??
      titleBirth ??
      squadBirth;
    const computed =
      cat && bd
        ? ageAtSeasonStartFromBirthDate(bd, cat.seasonLabel, cat.leagueId)
        : undefined;
    if (computed !== undefined) m.ageAtSeasonStart = computed;
  }

  const playersCc0: PlayerIdentityCc0[] = [];
  const seenPlayers = new Set<string>();
  for (const m of clubMembers) {
    if (seenPlayers.has(m.playerId)) continue;
    seenPlayers.add(m.playerId);
    const qid =
      qidByPlayerIdOverride.get(m.playerId) ??
      titleToQid.get(m.wikipediaPlayerTitle ?? m.displayName);
    const wd = qid ? wikidataMap.get(qid) : undefined;
    playersCc0.push({
      playerId: m.playerId,
      wikidataQid: qid,
      displayName: wd?.displayName ?? m.displayName,
      birthDate: wd?.birthDate,
      nationalities: wd?.nationalities?.length
        ? wd.nationalities
        : m.nationality
          ? [m.nationality]
          : ["Unknown"],
      positions: wd?.positions?.length ? wd.positions : m.positions,
      heightCm: wd?.heightCm,
      licence: "CC0",
      sourceIds: qid ? [`wikidata:${qid}`] : ["wikipedia:name-only"],
    });
  }

  for (const s of internationalSquads) {
    if (seenPlayers.has(s.playerId)) continue;
    seenPlayers.add(s.playerId);
    const nationality =
      countryLabelFromInternationalNationCode(s.nationCode) ??
      (s.nationCode.length > 2
        ? countryLabelFromInternationalNationCode(
            s.nationCode.replace(/-/g, " ").slice(0, 24),
          )
        : undefined);
    if (!nationality) {
      throw new Error(
        `International squad member ${s.playerId} missing nation code (${s.nationCode})`,
      );
    }
    const intlQid = s.licence === "CC-BY-SA-4.0" && "wikidataQid" in s ? s.wikidataQid : undefined;
    playersCc0.push({
      playerId: s.playerId,
      wikidataQid: intlQid,
      displayName: s.displayName,
      birthDate: "birthDate" in s ? s.birthDate : undefined,
      nationalities: [nationality],
      positions: s.position ? [s.position] : [],
      licence: "CC0",
      sourceIds: intlQid
        ? [`wikidata:${intlQid}`]
        : s.licence === "CC0"
          ? [`openfootball:${s.tournamentId}`]
          : ["wikipedia:international-squad"],
    });
  }

  const qidByPlayerId = new Map(
    playersCc0.flatMap((p) => (p.wikidataQid ? [[p.playerId, p.wikidataQid] as const] : [])),
  );
  for (const s of internationalSquads) {
    if (s.licence !== "CC-BY-SA-4.0" || s.wikidataQid) continue;
    const q = qidByPlayerId.get(s.playerId);
    if (q) s.wikidataQid = q;
  }

  if (m1Config) {
    for (const ls of m1Config.leagueSeasons) {
      const bundle = loadLeagueResultsFixture(ls.leagueSeasonId);
      const matchCount = bundle?.matches.length ?? 0;
      const endYear = seasonEndYear(ls.seasonLabel);
      const standings = bundle
        ? computeStandings(bundle.matches, pointsRuleForLeague(ls.leagueId, endYear))
        : [];
      let finalTableMatchesSource = false;
      let finalTableNotes: string | undefined;
      if (bundle && matchCount > 0) {
        const locked = sourcesLock?.wikipedia[ls.leagueSeasonId];
        const leagueTitle = await resolveWikipediaTitle(
          locked?.title ?? ls.wikipediaLeagueSeasonTitle,
        );
        const { meta: leagueMeta, html: leagueHtml } = await fetchWikipediaHtml(
          leagueTitle,
          locked?.revisionId,
          { pinId: ls.leagueSeasonId },
        );
        if (!draftballerOffline()) {
          writePinnedWikipediaParse(ls.leagueSeasonId, { meta: leagueMeta, html: leagueHtml });
        }
        attributionCcBySa.push({
          pageTitle: leagueMeta.title,
          pageUrl: leagueMeta.pageUrl,
          licence: "CC-BY-SA-4.0",
          usedFor: `league-season results validation ${ls.leagueSeasonId}`,
        });
        const wikiTable = parseLeagueFinalTable(leagueHtml);
        const pointDeductions = parseLeagueTablePointDeductions(leagueHtml);
        const clubMap: Record<
          string,
          {
            wikipediaClubTitle?: string;
            wikipediaFinalTableLabel?: string;
            clubDisplayName?: string;
          }
        > = { ...(m1ResultsClubMap?.[ls.leagueSeasonId] ?? {}) };
        for (const ident of [...new Set(standings.map((s) => s.teamIdent))]) {
          const alias = m1ClubAliasForIdent(ls.leagueSeasonId, ident);
          if (!alias) continue;
          clubMap[ident] = {
            ...clubMap[ident],
            wikipediaClubTitle: alias.wikipediaClubTitle,
            wikipediaFinalTableLabel: alias.wikipediaFinalTableLabel,
          };
        }
        const tableCompare = leagueTablesMatchWithClubMap(
          standings.map((s) => ({
            teamIdent: s.teamIdent,
            points: s.points,
            goalsFor: s.goalsFor,
            goalsAgainst: s.goalsAgainst,
          })),
          wikiTable,
          clubMap,
          pointDeductions,
        );
        finalTableMatchesSource = tableCompare.match;
        finalTableNotes = tableCompare.mismatches.length
          ? tableCompare.mismatches.slice(0, 8).join("; ")
          : undefined;
      }
      const teamIdents = [...new Set(standings.map((s) => s.teamIdent))].sort();
      const clubsInLeague = catalogue.filter((c) => c.leagueSeasonId === ls.leagueSeasonId);
      const catalogueIdents = new Set(
        clubsInLeague.map((c) => (c as { schochasticsIdent?: string }).schochasticsIdent).filter(Boolean),
      );
      const catalogueClubIds = new Set(clubsInLeague.map((c) => c.clubSeasonId));
      for (const ident of teamIdents) {
        if (catalogueIdents.has(ident)) continue;
        const mapRow = m1ResultsClubMap?.[ls.leagueSeasonId]?.[ident] as
          | { clubSeasonId?: string; mappingNotes?: string; noEnglishSeasonArticle?: boolean }
          | undefined;
        if (mapRow?.clubSeasonId && catalogueClubIds.has(mapRow.clubSeasonId)) {
          continue;
        }
        if (!mapRow?.clubSeasonId) {
          catalogue.push({
            clubSeasonId: `unmapped-${ident.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`,
            clubDisplayName: ident.replace(/\s*\([^)]+\)\s*$/, "").trim(),
            seasonLabel: ls.seasonLabel,
            leagueId: ls.leagueId,
            leagueDisplayName: ls.leagueDisplayName,
            divisionTier: 1,
            wikipediaSeasonTitle: "",
            inInitialCuratedPool: false,
            leagueSeasonId: ls.leagueSeasonId,
            squadCount: 0,
            completeness: {
              squad: "missing",
              playingTime: "missing",
              results: "complete",
              lineup: "missing",
            },
            coverage: {
              eligible: false,
              appearanceCoverageRate: 0,
              playersWithPlayingTime: 0,
              playersInSquad: 0,
              leagueResultsJoined: Boolean(bundle && matchCount > 0),
            },
            notes: "Missing from m1-results-club-map.",
            schochasticsIdent: ident,
          } as ClubSeasonCatalogueEntry & { schochasticsIdent?: string });
          continue;
        }
        catalogue.push({
          clubSeasonId: mapRow.clubSeasonId,
          clubDisplayName: ident.replace(/\s*\([^)]+\)\s*$/, "").trim(),
          seasonLabel: ls.seasonLabel,
          leagueId: ls.leagueId,
          leagueDisplayName: ls.leagueDisplayName,
          divisionTier: 1,
          wikipediaSeasonTitle: "",
          inInitialCuratedPool: false,
          leagueSeasonId: ls.leagueSeasonId,
          squadCount: 0,
          completeness: {
            squad: "missing",
            playingTime: "missing",
            results: "complete",
            lineup: "missing",
          },
          coverage: {
            eligible: false,
            appearanceCoverageRate: 0,
            playersWithPlayingTime: 0,
            playersInSquad: 0,
            leagueResultsJoined: Boolean(bundle && matchCount > 0),
          },
          notes:
            mapRow.mappingNotes ??
            (mapRow.noEnglishSeasonArticle
              ? "No English Wikipedia club-season article."
              : "Mapped but not ingested."),
          schochasticsIdent: ident,
        } as ClubSeasonCatalogueEntry & { schochasticsIdent?: string });
      }
      const clubsInLeagueAll = catalogue.filter((c) => c.leagueSeasonId === ls.leagueSeasonId);
      const eligibleClubCount = clubsInLeagueAll.filter((c) => c.coverage?.eligible).length;
      const ingestedCount = clubsInLeagueAll.filter((c) => (c.squadCount ?? 0) > 0).length;
      const mappedCount = teamIdents.filter(
        (id) => m1ResultsClubMap?.[ls.leagueSeasonId]?.[id],
      ).length;
      const expectedMatches =
        (ls as { expectedMatchCount?: number }).expectedMatchCount ??
        (teamIdents.length > 0 ? teamIdents.length * (teamIdents.length - 1) : 0);
      leagueSeasonCatalogue.push({
        leagueSeasonId: ls.leagueSeasonId,
        leagueId: ls.leagueId,
        leagueDisplayName: ls.leagueDisplayName,
        seasonLabel: ls.seasonLabel,
        wikipediaLeagueSeasonTitle: ls.wikipediaLeagueSeasonTitle,
        clubCount: clubsInLeagueAll.length,
        eligibleClubCount,
        complete:
          eligibleClubCount === clubsInLeagueAll.length && clubsInLeagueAll.length > 0,
        resultsMatchCount: matchCount,
        expectedMatchCount: expectedMatches,
        actualMatchCount: matchCount,
        matchCountValid: matchCount === expectedMatches,
        resultsClubCount: teamIdents.length,
        clubsMappedCount: mappedCount,
        clubsIngestedCount: ingestedCount,
        finalTableMatchesSource,
        finalTableNotes:
          typeof finalTableNotes !== "undefined" ? finalTableNotes : undefined,
        notes:
          eligibleClubCount < clubsInLeagueAll.length
            ? `Only ${eligibleClubCount}/${clubsInLeagueAll.length} club-seasons met the 90% playing-time + results gate (${ingestedCount} ingested, ${mappedCount} mapped / ${teamIdents.length} in results).`
            : undefined,
      });
    }
  }

  const playerClubContext: PlayerClubContext[] = clubMembers.map((m) => ({
    playerId: m.playerId,
    clubSeasonId: m.clubSeasonId,
    appearances: m.appearances,
    goals: m.goals,
    starts: m.starts,
  }));

  const memberCountByClub = new Map<string, number>();
  for (const m of clubMembers) {
    memberCountByClub.set(m.clubSeasonId, (memberCountByClub.get(m.clubSeasonId) ?? 0) + 1);
  }
  const draftPoolClubSeasonIds = catalogue
    .filter((c) => {
      const squadSize = memberCountByClub.get(c.clubSeasonId) ?? 0;
      if (squadSize < 11) return false;
      if (c.inInitialCuratedPool) return true;
      return c.coverage?.eligible === true;
    })
    .map((c) => c.clubSeasonId);
  const draftPlayerIds = new Set(
    clubMembers
      .filter((m) => draftPoolClubSeasonIds.includes(m.clubSeasonId))
      .map((m) => m.playerId),
  );
  for (const s of internationalSquads) draftPlayerIds.add(s.playerId);
  const gates = evaluateIdentityGates(playersCc0);
  const draftPool = {
    snapshotId,
    clubSeasonIds: draftPoolClubSeasonIds,
    tournamentIds: [
      ...curated.internationalTournaments.map((t) => t.tournamentId),
      ...curated.wikipediaInternationalPages.map((p) => p.tournamentId),
    ],
    playerIds: playersCc0
      .filter((p) => draftPlayerIds.has(p.playerId))
      .map((p) => p.playerId),
  };

  let pipelineGitSha: string | undefined;
  try {
    pipelineGitSha = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
    }).trim();
  } catch {
    pipelineGitSha = undefined;
  }

  const manifest: SnapshotManifest = {
    schemaVersion: 1,
    snapshotId,
    builtAt: new Date().toISOString(),
    pipelineGitSha,
    curatedPoolId: curated.id,
    sources: [
      {
        id: "wikidata",
        name: "Wikidata",
        licence: "CC0",
        url: "https://www.wikidata.org/",
        retrievalMethod: "SPARQL over HTTPS",
      },
      {
        id: "wikipedia-en",
        name: "English Wikipedia",
        licence: "CC-BY-SA-4.0",
        url: "https://en.wikipedia.org/",
        retrievalMethod: "MediaWiki API action=parse",
      },
      {
        id: "openfootball-worldcup",
        name: "openfootball worldcup",
        licence: "CC0",
        url: "https://github.com/openfootball/worldcup",
        retrievalMethod: "shallow git clone",
      },
      {
        id: "martj42-international",
        name: "martj42 international_results",
        licence: "CC0",
        url: "https://github.com/martj42/international_results",
        retrievalMethod: "shallow git clone",
      },
      {
        id: "schochastics-football-data",
        name: "schochastics football-data",
        licence: "ODC-BY",
        url: "https://github.com/schochastics/football-data",
        retrievalMethod: "shallow git clone",
      },
    ],
    forbiddenSourcePatterns: [...FORBIDDEN_SOURCE_PATTERNS],
    rowCounts: {
      playersCc0: playersCc0.length,
      clubSeasonMembersCcBySa: clubMembers.length,
      clubSeasonCatalogue: catalogue.length,
      leagueSeasonCatalogue: leagueSeasonCatalogue.length,
      internationalSquads: internationalSquads.length,
      martj42ResultsRows: martjRows,
      schochasticsMatchCsvFiles: schochMatchFiles,
      clubNationalityNullBeforeWikidata: clubNatNullBeforeWd,
      clubNationalityNullAfterWikidata: clubNatNullAfterWd,
      clubMembersMissingWikidataQid,
    },
    gates: {
      maxBlankNameRate: GATE_MAX_BLANK_NAME_RATE,
      maxMissingCountryRate: GATE_MAX_MISSING_COUNTRY_RATE,
      blankNameRate: gates.blankNameRate,
      missingCountryRate: gates.missingCountryRate,
      passed: gates.passed,
    },
  };

  if (!gates.passed) {
    throw new Error(`Identity gates failed: ${gates.errors.join("; ")}`);
  }

  clubMembers.sort(
    (a, b) => a.clubSeasonId.localeCompare(b.clubSeasonId) || a.playerId.localeCompare(b.playerId),
  );
  catalogue.sort((a, b) => a.clubSeasonId.localeCompare(b.clubSeasonId));
  leagueSeasonCatalogue.sort((a, b) => a.leagueSeasonId.localeCompare(b.leagueSeasonId));
  playersCc0.sort((a, b) => a.playerId.localeCompare(b.playerId));
  playerClubContext.sort(
    (a, b) => a.clubSeasonId.localeCompare(b.clubSeasonId) || a.playerId.localeCompare(b.playerId),
  );
  playerIntlContext.sort(
    (a, b) =>
      a.tournamentId.localeCompare(b.tournamentId) ||
      a.playerId.localeCompare(b.playerId) ||
      a.nationCode.localeCompare(b.nationCode),
  );
  internationalSquads.sort(
    (a, b) =>
      a.tournamentId.localeCompare(b.tournamentId) ||
      a.nationCode.localeCompare(b.nationCode) ||
      a.playerId.localeCompare(b.playerId),
  );
  attributionCcBySa.sort(
    (a, b) => a.pageUrl.localeCompare(b.pageUrl) || a.usedFor.localeCompare(b.usedFor),
  );
  draftPool.clubSeasonIds.sort();
  draftPool.playerIds.sort();
  draftPool.tournamentIds.sort();

  let recognitionRecords = undefined as ReturnType<typeof buildRecognitionRecords> | undefined;
  let playerMoves = undefined as ReturnType<typeof inferPlayerMoves> | undefined;
  let europeanClubFixtures = undefined as ReturnType<typeof loadEuropeanClubFixturesFixture> | undefined;
  if (m1Config && m1Coverage2) {
    const m1Leagues = m1LeagueSeasonIdSet(root);
    const m1LeagueMemberIds = new Set(
      clubMembers
        .filter((m) => {
          const cat = catalogue.find((c) => c.clubSeasonId === m.clubSeasonId);
          return cat?.leagueSeasonId && m1Leagues.has(cat.leagueSeasonId);
        })
        .map((m) => m.playerId),
    );
    const m1PlayerQids = [
      ...new Set(
        playersCc0
          .filter((p) => p.wikidataQid && m1LeagueMemberIds.has(p.playerId))
          .map((p) => p.wikidataQid!),
      ),
    ];
    const careerByQid = await fetchCareerInternationalForQids(m1PlayerQids);
    const spellsByQid = await fetchClubSpellsForQids(m1PlayerQids);
    recognitionRecords = attachInternationalRecognition(
      buildRecognitionRecords(clubMembers, catalogue, m1Leagues),
      internationalSquads,
      m1TournamentIdSet(root),
    );
    recognitionRecords.push(
      ...buildCareerInternationalRecognition(
        clubMembers,
        catalogue,
        m1Leagues,
        qidByPlayerId,
        careerByQid,
        wikiCareerMapFromFixture(),
      ),
    );
    recognitionRecords.sort((a, b) => a.recordId.localeCompare(b.recordId));
    const squadMoves = inferPlayerMoves(clubMembers, catalogue, m1Leagues);
    const p54Moves = inferMovesFromWikidataP54(
      clubMembers,
      catalogue,
      m1Leagues,
      qidByPlayerId,
      spellsByQid,
    );
    playerMoves = mergePlayerMoves(squadMoves, p54Moves);
    playerMoves.sort((a, b) => a.moveId.localeCompare(b.moveId));
    europeanClubFixtures = loadEuropeanClubFixturesFixture(root);
    europeanClubFixtures.sort((a, b) => a.fixtureId.localeCompare(b.fixtureId));
    manifest.rowCounts.recognitionRecords = recognitionRecords.length;
    manifest.rowCounts.playerMoves = playerMoves.length;
    manifest.rowCounts.europeanClubFixtures = europeanClubFixtures.length;
    manifest.rowCounts.internationalTournamentResults = internationalTournamentResults.length;
  }

  writeJson(path.join(outDir, "manifest.json"), manifest);
  writeJson(path.join(outDir, "cc0/players.json"), playersCc0);
  writeJson(path.join(outDir, "cc-by-sa/club-season-members.json"), clubMembers);
  writeJson(path.join(outDir, "catalogue/club-seasons.json"), catalogue);
  if (leagueSeasonCatalogue.length) {
    writeJson(path.join(outDir, "catalogue/league-seasons.json"), leagueSeasonCatalogue);
  }
  writeJson(path.join(outDir, "international/squads.json"), internationalSquads);
  if (m1Coverage2 && internationalTournamentResults.length) {
    internationalTournamentResults.sort((a, b) => a.tournamentId.localeCompare(b.tournamentId));
    writeJson(
      path.join(outDir, "international/tournament-results.json"),
      internationalTournamentResults,
    );
  }
  if (recognitionRecords?.length) {
    writeJson(path.join(outDir, "extensions/recognition.json"), recognitionRecords);
  }
  if (playerMoves?.length) {
    writeJson(path.join(outDir, "extensions/player-moves.json"), playerMoves);
  }
  if (europeanClubFixtures?.length) {
    writeJson(path.join(outDir, "fixtures/european-club.json"), europeanClubFixtures);
  }
  writeJson(path.join(outDir, "context/club.json"), playerClubContext);
  writeJson(path.join(outDir, "context/international.json"), playerIntlContext);
  writeJson(path.join(outDir, "draft-pool.json"), draftPool);
  writeJson(path.join(outDir, "attribution/cc-by-sa.json"), attributionCcBySa);
  writeJson(path.join(outDir, "attribution/odc-by.json"), [
    {
      name: "schochastics football-data",
      url: "https://github.com/schochastics/football-data",
      licence: "ODC-BY",
    },
  ]);

  const finalDir = options?.snapshotOutputParentDir
    ? path.join(options.snapshotOutputParentDir, snapshotId)
    : finalizeSnapshotDir(root, snapshotId);
  if (options?.snapshotOutputParentDir) {
    fs.mkdirSync(options.snapshotOutputParentDir, { recursive: true });
  }
  fs.rmSync(finalDir, { recursive: true, force: true });
  fs.renameSync(outDir, finalDir);
  return snapshotId;
}