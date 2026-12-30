# M1 coverage expansion — part 1 (full league seasons)

**Branch:** `cursor/draftballer-m0-m1-aa58`  
**Expanded snapshot:** `v1-m1-coverage-1-2026-12-29` (reproducible via pinned Wikipedia HTML + `sources.lock.json`)  
**Curated wheel (fast drift):** `v1-curated-2026-12-29-m1review`

## Review `3b3e1c0` fixes (same six seasons)

| Area | Change |
| --- | --- |
| 90% eligibility gate | `coverage-gates.ts`: denominator = squad minus members with **exactly** 0 appearances; numerator = apps or starts **> 0** (null = missing). `coverage-gates.test.ts` covers half-null → ineligible. |
| Multi-comp tables | `wikitable-grid.ts` expands rowspan/colspan before descriptors; `playerNameFromDataRow` ignores numeric shirt `th[scope=row]`; golden `multi-comp-rowspan` fixture. |
| League vs all-comp stats | Separate `leagueAppearances` / `leagueGoals` / `allCompetitionAppearances` / `allCompetitionGoals`; ignore Career/club-total columns; `applySeasonStatCaps` (league apps ≤ league Pld, all-comp apps ≤ 80, goals caps + ratio). Catalogue `notes`: `statsIncomplete before→after caps`. |
| Section choice | Senior “Squad, appearances and goals” / first-team sections; exclude youth, B, reserves, academy, loan-out-only (e.g. Barcelona 2014–15 → 33-row senior squad). |
| Club mapping | `m1-club-aliases.json` per-ident Wikipedia titles + final-table labels; no fuzzy table matching; era override Wimbledon (`Afc Wimbledon` → `Wimbledon F.C.` 1998–99). |
| Standings | `parseLeagueTablePointDeductions` from table footnotes; compare applies deductions to computed points. |
| Dedupe | Merge rows by `wikipediaPlayerTitle`, then display name only when unique. |

## Review `64ff1bf` fixes (same six seasons)

| Area | Change |
| --- | --- |
| League final table | `th[scope=row]` team cells, exact header columns (`league-table-headers.ts`), top-flight table scoring; GF–GA must match Wikipedia |
| Pins | `club-season-pin.ts` validation; `club-season-pins.test.ts` validates pin title vs resolved Wikipedia club name |
| Club → season mapping | `wikipedia-club-season-resolve.ts` + `m1-resolve-and-expand-config.ts`; `m1-mapping-report.json` |
| Catalogue | Every results club per league season (`resultsClubCount`, `clubsMappedCount`, `clubsIngestedCount`, `eligibleClubCount`) |

## Before / after (ingested snapshot metrics)

| League season | Eligible (before → after) | In catalogue (before → after) | Ingested (before → after) | Wiki final table |
| --- | --- | --- | --- | --- |
| `esp-la-liga-2014-15` | 9/18 → **17/20** | 18 → **20** | 18 → 18 | False → **True** |
| `eng-first-division-1987-88` | 6/13 → **9/21** | 13 → **21** | 13 → 13 | False → **True** |
| `esp-la-liga-2008-09` | 3/7 → **4/20** | 7 → **20** | 7 → 7 | False → **True** |
| `eng-premier-league-1998-99` | 2/16 → **16/20** | 16 → **20** | 18 → 18 | False → **True** |
| `esp-la-liga-2015-16` | 3/17 → **6/20** | 17 → **20** | 17 → 17 | False → **True** |
| `esp-la-liga-1998-99` | 2/10 → **9/20** | 10 → **20** | 10 → 10 | False → **True** |

“Before” = committed snapshot metrics prior to this review pass (`M1-coverage-1.md` table, Dec 2026). “After” = `catalogue/league-seasons.json` in `v1-m1-coverage-1-2026-12-29` after rebuild.

## Resolver + second M1 rebuild (Dec 2026)

| Area | Change |
| --- | --- |
| Full resolver run | `m1-resolve-and-expand-config.ts` on all six leagues: **120** results clubs in config; **98** with pinned English season articles; **22** documented `noEnglishSeasonArticle` in `m1-results-club-map.json` with `searchQueryTried`, `searchHits`, and `candidateTitlesTried`. |
| Catalogue | No `unmapped-*` rows: every results club has a `clubSeasonId` (ingested squad or explicit no-article / below-90% row). |
| Final table | `parseLeagueTablePointDeductions` reads cite notes for “docked *N* points” (Ud Almería −3 in 2014–15). **All six** seasons `finalTableMatchesSource: true`. |
| Stats layouts | Top-scorer goal ranking tables merge goals only (under `h2`/`h3` “Top scorers”); roster-only season pages get explicit catalogue reason. |
| Pin fallback | Resolver re-resolves when league-page link fetches a list-of-seasons redirect (e.g. Derby 1987–88). |

**Computed standings vs Wikipedia:** all six seasons `finalTableMatchesSource: true`. `esp-la-liga-2014-15` applies Almería three-point deduction (computed 32p → 29p, wiki 29p; GF–GA match).

**Results fixture:** `data/fixtures/league-results/m1-coverage-1.json` (schochastics / ODC-BY).  
**Club map:** `data/curated/m1-results-club-map.json`.  
**Mapping audit:** `data/curated/m1-mapping-report.json`.

Regenerate tables from the committed snapshot:

```bash
python3 scripts/m1-export-coverage-report.py
```

<!-- BEGIN GENERATED: m1-export-coverage-report.py -->

```bash
cd draftballer
# Fast wheel drift (default job):
DRAFTBALLER_M1_COVERAGE=0 npm run snapshot-drift

# Expanded M1 snapshot (separate job, offline pins):
DRAFTBALLER_SNAPSHOT_ID=v1-m1-coverage-1-2026-12-29 DRAFTBALLER_M1_COVERAGE=1 npm run snapshot-drift

# Rebuild expanded snapshot:
DRAFTBALLER_M1_COVERAGE=1 npm run pipeline -- v1-m1-coverage-1-2026-12-29
```

Supporting scripts:

- `npx tsx scripts/m1-survey-and-config.ts` — survey, pick seasons, write config + club map  
- `npx tsx scripts/m1-resolve-and-expand-config.ts` — resolve season articles, refresh pins  
- `npx tsx scripts/m1-refresh-club-links-from-pins.ts` — remap titles from pinned league pages  
- `npx tsx scripts/m1-update-sources-lock.ts` — pin revisions into `sources.lock.json`  
- `python3 scripts/generate-coverage-1-clubs.py` — refresh results fixture from curated config  

## Fresh-clone verification

```text
npm ci && npm test          → 23 files, 193 tests
npm run data-quality        → integrity on latest snapshot (M1 when present)
```
## League seasons (ingested snapshot)

| League season | Decade | Clubs (results) | Mapped in config | In catalogue | With squad ingest | Eligible | Matches | n×(n−1) OK | Wiki table OK | League complete |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `esp-la-liga-2014-15` | 2010s | 20 | 20 | 20 | 20 | 15/20 | 380 | True | True | False |
| `eng-first-division-1987-88` | 1980s | 21 | 21 | 21 | 13 | 6/21 | 420 | True | True | False |
| `esp-la-liga-2008-09` | 2000s | 20 | 20 | 20 | 11 | 6/20 | 380 | True | True | False |
| `eng-premier-league-1998-99` | 1990s | 20 | 20 | 20 | 20 | 4/20 | 380 | True | True | False |
| `esp-la-liga-2015-16` | 2010s | 20 | 20 | 20 | 20 | 8/20 | 380 | True | True | False |
| `esp-la-liga-1998-99` | 1990s | 20 | 20 | 20 | 12 | 3/20 | 380 | True | True | False |

## Ineligible clubs (M1 league seasons)

| Club season | League | Squad rows | Appearance rate | Reason |
| --- | --- | --- | --- | --- |
| `arsenal-fc-1987-88` | `eng-first-division-1987-88` | 22 | 0% | Squad listed on season page but playing-time stats did not reach 90% coverage. statsIncomplete 22→22 after caps (league Pld 40) |
| `charlton-athletic-1987-88` | `eng-first-division-1987-88` | 0 | 0% | no English Wikipedia club-season article |
| `chelsea-1987-88` | `eng-first-division-1987-88` | 0 | 0% | no stats on page (roster-only Wikipedia layout) |
| `coventry-city-1987-88` | `eng-first-division-1987-88` | 0 | 0% | no English Wikipedia club-season article |
| `derby-county-1987-88` | `eng-first-division-1987-88` | 0 | 0% | no English Wikipedia club-season article |
| `everton-1987-88` | `eng-first-division-1987-88` | 23 | 0% | Squad listed on season page but playing-time stats did not reach 90% coverage. statsIncomplete 23→23 after caps (league Pld 40) |
| `norwich-city-1987-88` | `eng-first-division-1987-88` | 25 | 17% | appearance rate 16.7% (<90%) |
| `nottingham-forest-1987-88` | `eng-first-division-1987-88` | 37 | 68% | appearance rate 67.6% (<90%) |
| `oxford-united-1987-88` | `eng-first-division-1987-88` | 0 | 0% | no English Wikipedia club-season article |
| `portsmouth-fc-1987-88` | `eng-first-division-1987-88` | 25 | 0% | no stats on page (roster-only Wikipedia layout) |
| `queens-park-rangers-1987-88` | `eng-first-division-1987-88` | 27 | 85% | appearance rate 85.2% (<90%) |
| `sheffield-wednesday-1987-88` | `eng-first-division-1987-88` | 0 | 0% | no English Wikipedia club-season article |
| `tottenham-hotspur-1987-88` | `eng-first-division-1987-88` | 0 | 0% | no English Wikipedia club-season article |
| `watford-fc-1987-88` | `eng-first-division-1987-88` | 0 | 0% | no stats on page (roster-only Wikipedia layout) |
| `wimbledon-1987-88` | `eng-first-division-1987-88` | 28 | 0% | no stats on page (roster-only Wikipedia layout) |
| `afc-wimbledon-1998-99` | `eng-premier-league-1998-99` | 43 | 74% | appearance rate 73.5% (<90%) |
| `aston-villa-1998-99` | `eng-premier-league-1998-99` | 36 | 80% | appearance rate 80.0% (<90%) |
| `blackburn-rovers-1998-99` | `eng-premier-league-1998-99` | 46 | 67% | appearance rate 67.4% (<90%) |
| `charlton-athletic-1998-99` | `eng-premier-league-1998-99` | 47 | 0% | appearance rate 0.0% (<90%) |
| `chelsea-1998-99` | `eng-premier-league-1998-99` | 44 | 66% | appearance rate 65.9% (<90%) |
| `coventry-city-1998-99` | `eng-premier-league-1998-99` | 49 | 63% | appearance rate 63.3% (<90%) |
| `everton-1998-99` | `eng-premier-league-1998-99` | 52 | 19% | appearance rate 19.0% (<90%) |
| `leeds-united-1998-99` | `eng-premier-league-1998-99` | 30 | 80% | appearance rate 80.0% (<90%) |
| `leicester-city-1998-99` | `eng-premier-league-1998-99` | 34 | 29% | appearance rate 28.6% (<90%) |
| `liverpool-1998-99` | `eng-premier-league-1998-99` | 34 | 74% | appearance rate 73.5% (<90%) |
| `manchester-united-1998-99` | `eng-premier-league-1998-99` | 32 | 0% | appearance rate 0.0% (<90%) |
| `middlesbrough-fc-1998-99` | `eng-premier-league-1998-99` | 39 | 11% | appearance rate 11.1% (<90%) |
| `newcastle-united-1998-99` | `eng-premier-league-1998-99` | 45 | 57% | appearance rate 57.1% (<90%) |
| `nottingham-forest-1998-99` | `eng-premier-league-1998-99` | 54 | 0% | appearance rate 0.0% (<90%) |
| `sheffield-wednesday-1998-99` | `eng-premier-league-1998-99` | 42 | 74% | appearance rate 73.8% (<90%) |
| `tottenham-hotspur-1998-99` | `eng-premier-league-1998-99` | 44 | 70% | appearance rate 70.5% (<90%) |
| `athletic-club-1998-99` | `esp-la-liga-1998-99` | 25 | 0% | no stats on page (roster-only Wikipedia layout) |
| `atletico-madrid-1998-99` | `esp-la-liga-1998-99` | 39 | 78% | appearance rate 77.8% (<90%) |
| `cd-tenerife-1998-99` | `esp-la-liga-1998-99` | 0 | 0% | no English Wikipedia club-season article |
| `celta-de-vigo-1998-99` | `esp-la-liga-1998-99` | 32 | 71% | appearance rate 71.0% (<90%) |
| `cf-extremadura-1998-99` | `esp-la-liga-1998-99` | 22 | 0% | no stats on page (roster-only Wikipedia layout) |
| `deportivo-la-coruna-1998-99` | `esp-la-liga-1998-99` | 43 | 56% | appearance rate 55.8% (<90%) |
| `fc-barcelona-1998-99` | `esp-la-liga-1998-99` | 38 | 74% | appearance rate 74.3% (<90%) |
| `mallorca-1998-99` | `esp-la-liga-1998-99` | 35 | 64% | appearance rate 63.6% (<90%) |
| `racing-santander-1998-99` | `esp-la-liga-1998-99` | 0 | 0% | no English Wikipedia club-season article |
| `real-betis-1998-99` | `esp-la-liga-1998-99` | 0 | 0% | no English Wikipedia club-season article |
| `real-madrid-1998-99` | `esp-la-liga-1998-99` | 45 | 68% | appearance rate 67.5% (<90%) |
| `real-oviedo-1998-99` | `esp-la-liga-1998-99` | 0 | 0% | no English Wikipedia club-season article |
| `real-sociedad-1998-99` | `esp-la-liga-1998-99` | 0 | 0% | no English Wikipedia club-season article |
| `real-valladolid-1998-99` | `esp-la-liga-1998-99` | 0 | 0% | no English Wikipedia club-season article |
| `ud-salamanca-1998-99` | `esp-la-liga-1998-99` | 0 | 0% | no English Wikipedia club-season article |
| `valencia-1998-99` | `esp-la-liga-1998-99` | 41 | 64% | appearance rate 64.1% (<90%) |
| `villarreal-1998-99` | `esp-la-liga-1998-99` | 0 | 0% | no English Wikipedia club-season article |
| `atletico-madrid-2008-09` | `esp-la-liga-2008-09` | 24 | 0% | Squad listed on season page but playing-time stats did not reach 90% coverage. statsIncomplete 24→24 after caps (league Pld 38) |
| `cd-numancia-2008-09` | `esp-la-liga-2008-09` | 0 | 0% | no English Wikipedia club-season article |
| `fc-barcelona-2008-09` | `esp-la-liga-2008-09` | 32 | 0% | appearance rate 0.0% (<90%) |
| `getafe-2008-09` | `esp-la-liga-2008-09` | 0 | 0% | no English Wikipedia club-season article |
| `malaga-cf-2008-09` | `esp-la-liga-2008-09` | 0 | 0% | no English Wikipedia club-season article |
| `mallorca-2008-09` | `esp-la-liga-2008-09` | 0 | 0% | no English Wikipedia club-season article |
| `osasuna-2008-09` | `esp-la-liga-2008-09` | 0 | 0% | no English Wikipedia club-season article |
| `racing-santander-2008-09` | `esp-la-liga-2008-09` | 0 | 0% | no English Wikipedia club-season article |
| `real-betis-2008-09` | `esp-la-liga-2008-09` | 27 | 0% | no stats on page (roster-only Wikipedia layout) |
| `real-valladolid-2008-09` | `esp-la-liga-2008-09` | 0 | 0% | no English Wikipedia club-season article |
| `recreativo-huelva-2008-09` | `esp-la-liga-2008-09` | 0 | 0% | no English Wikipedia club-season article |
| `sevilla-2008-09` | `esp-la-liga-2008-09` | 0 | 0% | no English Wikipedia club-season article |
| `ud-almeria-2008-09` | `esp-la-liga-2008-09` | 34 | 71% | appearance rate 70.6% (<90%) |
| `villarreal-2008-09` | `esp-la-liga-2008-09` | 34 | 0% | no stats on page (roster-only Wikipedia layout) |
| `celta-de-vigo-2014-15` | `esp-la-liga-2014-15` | 30 | 83% | appearance rate 82.8% (<90%) |
| `cordoba-cf-2014-15` | `esp-la-liga-2014-15` | 50 | 70% | appearance rate 70.0% (<90%) |
| `elche-cf-2014-15` | `esp-la-liga-2014-15` | 30 | 77% | appearance rate 76.7% (<90%) |
| `espanyol-2014-15` | `esp-la-liga-2014-15` | 36 | 83% | appearance rate 82.9% (<90%) |
| `rayo-vallecano-2014-15` | `esp-la-liga-2014-15` | 39 | 72% | appearance rate 71.8% (<90%) |
| `celta-de-vigo-2015-16` | `esp-la-liga-2015-16` | 21 | 0% | no stats on page (roster-only Wikipedia layout) |
| `deportivo-la-coruna-2015-16` | `esp-la-liga-2015-16` | 28 | 0% | no stats on page (roster-only Wikipedia layout) |
| `espanyol-2015-16` | `esp-la-liga-2015-16` | 33 | 0% | no stats on page (roster-only Wikipedia layout) |
| `getafe-2015-16` | `esp-la-liga-2015-16` | 23 | 0% | no stats on page (roster-only Wikipedia layout) |
| `granada-cf-2015-16` | `esp-la-liga-2015-16` | 37 | 0% | no stats on page (roster-only Wikipedia layout) |
| `las-palmas-2015-16` | `esp-la-liga-2015-16` | 35 | 0% | no stats on page (roster-only Wikipedia layout) |
| `levante-ud-2015-16` | `esp-la-liga-2015-16` | 26 | 0% | no stats on page (roster-only Wikipedia layout) |
| `malaga-cf-2015-16` | `esp-la-liga-2015-16` | 31 | 0% | no stats on page (roster-only Wikipedia layout) |
| `rayo-vallecano-2015-16` | `esp-la-liga-2015-16` | 28 | 0% | no stats on page (roster-only Wikipedia layout) |
| `real-betis-2015-16` | `esp-la-liga-2015-16` | 34 | 0% | no stats on page (roster-only Wikipedia layout) |
| `sd-eibar-2015-16` | `esp-la-liga-2015-16` | 37 | 0% | no stats on page (roster-only Wikipedia layout) |
| `villarreal-2015-16` | `esp-la-liga-2015-16` | 33 | 85% | appearance rate 84.8% (<90%) |
<!-- END GENERATED -->

## Build & CI

```bash
cd draftballer
# Fast wheel drift (default job):
DRAFTBALLER_M1_COVERAGE=0 npm run snapshot-drift

# Expanded M1 snapshot (separate job, offline pins):
DRAFTBALLER_SNAPSHOT_ID=v1-m1-coverage-1-2026-12-29 DRAFTBALLER_M1_COVERAGE=1 npm run snapshot-drift

# Rebuild expanded snapshot:
DRAFTBALLER_M1_COVERAGE=1 npm run pipeline -- v1-m1-coverage-1-2026-12-29
```

Supporting scripts:

- `npx tsx scripts/m1-survey-and-config.ts` — survey, pick seasons, write config + club map  
- `npx tsx scripts/m1-resolve-and-expand-config.ts` — resolve season articles, refresh pins  
- `npx tsx scripts/m1-refresh-club-links-from-pins.ts` — remap titles from pinned league pages  
- `npx tsx scripts/m1-update-sources-lock.ts` — pin revisions into `sources.lock.json`  
- `python3 scripts/generate-coverage-1-clubs.py` — refresh results fixture from curated config  

## Fresh-clone verification

```text
npm ci && npm test          → 23 files, 193 tests
npm run data-quality        → integrity on latest snapshot (M1 when present)
```
