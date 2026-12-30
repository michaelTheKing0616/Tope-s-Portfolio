# M1 coverage expansion — part 1 (full league seasons)

**Branch:** `cursor/draftballer-m0-m1-aa58`  
**Expanded snapshot:** `v1-m1-coverage-1-2026-12-29` (reproducible via pinned Wikipedia HTML + `sources.lock.json`)  
**Curated wheel (fast drift):** `v1-curated-2026-12-29-m1review`

## Review `64ff1bf` fixes (same six seasons)

| Area | Change |
| --- | --- |
| League final table | `th[scope=row]` team cells, exact header columns (`league-table-headers.ts`), top-flight table scoring, fuzzy club map + Athletic Bilbao / AFC Wimbledon aliases; GF–GA must match Wikipedia; documented point deductions (e.g. Almería 2014–15: 32p computed vs 29p wiki) |
| Pins | `club-season-pin.ts` validation; invalid pins removed (Barcelona B, Derby list page, etc.); `club-season-pins.test.ts` over all pins |
| Club → season mapping | `wikipedia-club-season-resolve.ts` + `m1-resolve-and-expand-config.ts`; `m1-mapping-report.json` for unmapped clubs |
| Appearances | Role-heading squads, roster↔stats merge by player link, multi-comp Total column, sanitizer for bogus career totals in ingest |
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

**Computed standings vs Wikipedia:** all six seasons `finalTableMatchesSource: true`. Notes on real discrepancies: `esp-la-liga-2014-15` — Ud Almería three-point deduction (GF–GA agree).

## Six league seasons (survey picks)

| League season | Decade | Survey eligible | Matches | Expected | Match OK |
| --- | --- | --- | --- | --- | --- |
| `esp-la-liga-2014-15` | 2010s | 9/20 | 380 | 380 | yes |
| `eng-first-division-1987-88` | 1980s | 6/21 | 420 | 420 | yes |
| `esp-la-liga-2008-09` | 2000s | 4/20 | 380 | 380 | yes |
| `eng-premier-league-1998-99` | 1990s | 3/20 | 380 | 380 | yes |
| `esp-la-liga-2015-16` | 2010s | 3/20 | 380 | 380 | yes |
| `esp-la-liga-1998-99` | 1990s | 2/20 | 380 | 380 | yes |

## Current league-season catalogue

| League season | Decade | Clubs in config | In catalogue | Eligible | Matches | n×(n−1) OK | Wiki final table OK | League complete |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `esp-la-liga-2014-15` | 2010s | 18 | 20 | 17/20 | 380 | True | True | False |
| `eng-first-division-1987-88` | 1980s | 20 | 21 | 9/21 | 420 | True | True | False |
| `esp-la-liga-2008-09` | 2000s | 17 | 20 | 4/20 | 380 | True | True | False |
| `eng-premier-league-1998-99` | 1990s | 20 | 20 | 16/20 | 380 | True | True | False |
| `esp-la-liga-2015-16` | 2010s | 17 | 20 | 6/20 | 380 | True | True | False |
| `esp-la-liga-1998-99` | 1990s | 18 | 20 | 9/20 | 380 | True | True | False |

**Results fixture:** `data/fixtures/league-results/m1-coverage-1.json` (schochastics / ODC-BY).  
**Club map:** `data/curated/m1-results-club-map.json`.

Regenerate the ineligible-club table after a rebuild:

```bash
python3 scripts/m1-export-coverage-report.py
```

## Ineligible clubs (remaining)

| Club season | League | Squad rows | Appearance rate | Reason |
| --- | --- | --- | --- | --- |
| `arsenal-fc-1987-88` | `eng-first-division-1987-88` | 22 | 0% | appearance rate <90%; no playing-time stats |
| `chelsea-1987-88` | `eng-first-division-1987-88` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `everton-1987-88` | `eng-first-division-1987-88` | 23 | 0% | appearance rate <90%; no playing-time stats |
| `portsmouth-fc-1987-88` | `eng-first-division-1987-88` | 27 | 0% | appearance rate <90%; no playing-time stats |
| `unmapped-charlton-athletic-england-` | `eng-first-division-1987-88` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-coventry-city-england-` | `eng-first-division-1987-88` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-derby-county-england-` | `eng-first-division-1987-88` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-oxford-united-england-` | `eng-first-division-1987-88` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-sheffield-wednesday-england-` | `eng-first-division-1987-88` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-tottenham-hotspur-england-` | `eng-first-division-1987-88` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `watford-fc-1987-88` | `eng-first-division-1987-88` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `wimbledon-1987-88` | `eng-first-division-1987-88` | 28 | 0% | appearance rate <90%; no playing-time stats |
| `charlton-athletic-1998-99` | `eng-premier-league-1998-99` | 49 | 0% | appearance rate <90% |
| `manchester-united-1998-99` | `eng-premier-league-1998-99` | 32 | 0% | appearance rate <90%; no playing-time stats |
| `nottingham-forest-1998-99` | `eng-premier-league-1998-99` | 54 | 0% | appearance rate <90% |
| `unmapped-afc-wimbledon-england-` | `eng-premier-league-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `cf-extremadura-1998-99` | `esp-la-liga-1998-99` | 27 | 0% | appearance rate <90%; no playing-time stats |
| `unmapped-athletic-club-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-cd-tenerife-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-deportivo-la-coruna-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-racing-santander-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-real-betis-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-real-oviedo-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-real-sociedad-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-real-valladolid-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-ud-salamanca-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-villarreal-spain-` | `esp-la-liga-1998-99` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `atletico-madrid-2008-09` | `esp-la-liga-2008-09` | 24 | 0% | appearance rate <90%; no playing-time stats |
| `fc-barcelona-2008-09` | `esp-la-liga-2008-09` | 32 | 0% | appearance rate <90%; no playing-time stats |
| `real-betis-2008-09` | `esp-la-liga-2008-09` | 28 | 0% | appearance rate <90%; no playing-time stats |
| `unmapped-athletic-club-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-cd-numancia-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-deportivo-la-coruna-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-getafe-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-malaga-cf-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-mallorca-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-osasuna-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-racing-santander-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-real-valladolid-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-recreativo-huelva-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-sevilla-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-sporting-gijon-spain-` | `esp-la-liga-2008-09` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `villarreal-2008-09` | `esp-la-liga-2008-09` | 34 | 0% | appearance rate <90%; no playing-time stats |
| `fc-barcelona-2014-15` | `esp-la-liga-2014-15` | 10 | 100% | squad<11 (10 parsed rows) |
| `unmapped-athletic-club-spain-` | `esp-la-liga-2014-15` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-deportivo-la-coruna-spain-` | `esp-la-liga-2014-15` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `celta-de-vigo-2015-16` | `esp-la-liga-2015-16` | 21 | 0% | appearance rate <90%; no playing-time stats |
| `espanyol-2015-16` | `esp-la-liga-2015-16` | 33 | 0% | appearance rate <90%; no playing-time stats |
| `fc-barcelona-2015-16` | `esp-la-liga-2015-16` | 7 | 100% | squad<11 (7 parsed rows) |
| `getafe-2015-16` | `esp-la-liga-2015-16` | 24 | 0% | appearance rate <90%; no playing-time stats |
| `granada-cf-2015-16` | `esp-la-liga-2015-16` | 37 | 0% | appearance rate <90%; no playing-time stats |
| `las-palmas-2015-16` | `esp-la-liga-2015-16` | 35 | 0% | appearance rate <90%; no playing-time stats |
| `levante-ud-2015-16` | `esp-la-liga-2015-16` | 26 | 0% | appearance rate <90%; no playing-time stats |
| `malaga-cf-2015-16` | `esp-la-liga-2015-16` | 31 | 0% | appearance rate <90%; no playing-time stats |
| `rayo-vallecano-2015-16` | `esp-la-liga-2015-16` | 28 | 0% | appearance rate <90%; no playing-time stats |
| `real-betis-2015-16` | `esp-la-liga-2015-16` | 34 | 0% | appearance rate <90%; no playing-time stats |
| `sd-eibar-2015-16` | `esp-la-liga-2015-16` | 40 | 0% | appearance rate <90% |
| `unmapped-athletic-club-spain-` | `esp-la-liga-2015-16` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-deportivo-la-coruna-spain-` | `esp-la-liga-2015-16` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |
| `unmapped-sporting-gijon-spain-` | `esp-la-liga-2015-16` | 0 | 0% | squad<11 (0 parsed rows); no playing-time stats |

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
npm ci && npm test          → 21 files, 181 tests
npm run data-quality        → integrity on latest snapshot (M1 when present)
```