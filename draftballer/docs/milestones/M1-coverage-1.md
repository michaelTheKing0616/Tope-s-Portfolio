# M1 coverage expansion — part 1 (full league seasons)

**Branch:** `cursor/draftballer-m0-m1-aa58`  
**Expanded snapshot:** `v1-m1-coverage-1-2026-12-29` (reproducible via pinned Wikipedia HTML + `sources.lock.json`)  
**Curated wheel (fast drift):** `v1-curated-2026-12-29-m1review`

## What shipped

- Six league seasons chosen after **link + squad survey** on all candidates with valid `n×(n−1)` match counts (`scripts/m1-survey-and-config.ts`). Picks maximize **eligible club count** while covering **four decades** (1980s–2010s).
- Club season articles resolved from **league-season Wikipedia team lists** (not schochastics title heuristics). Mapping: `data/curated/m1-results-club-map.json`.
- **108+** club/league HTML pins under `data/pins/wikipedia-parse/`; revisions merged into `data/sources.lock.json`.
- Full ingest run: **2 726** CC-BY-SA club-season member rows, **25** eligible M1 club-seasons in catalogue (**33** club-seasons in draft pool including the initial 8-season wheel).
- **No** league season is **complete** (100% clubs eligible). Draft pool includes only initial-wheel clubs plus M1 clubs that pass the 90% appearance gate with ≥11 squad rows.

## Parser / identity fixes (Review 7)

| Item | Status |
| --- | --- |
| Accent folding in `clubSeasonId` (e.g. `atletico-madrid-2014-15`, not `atl-tico-madrid`) | Done (`club-season-id.ts` + `accentFold`) |
| Item C — multi-competition rows **without** player links | Kept when position + playing-time stats validate; `missingWikipediaPlayerTitle` on member rows |
| Reserve-team link collision (Barcelona B) | Scored matching in `wikipedia-league-club-links.ts` |
| Pipeline soft-fail on weak M1 squads | Catalogue + members for all ingested pages; `assertSquadRowsValid` only for wheel or ≥11 rows; draft pool gated on `coverage.eligible` |

## Six league seasons (survey picks)

| League season | Decade | Survey eligible | Matches | Expected | Match OK |
| --- | --- | --- | --- | --- | --- |
| `esp-la-liga-2014-15` | 2010s | 9/20 | 380 | 380 | yes |
| `eng-first-division-1987-88` | 1980s | 6/21 | 420 | 420 | yes |
| `esp-la-liga-2008-09` | 2000s | 4/20 | 380 | 380 | yes |
| `eng-premier-league-1998-99` | 1990s | 3/20 | 380 | 380 | yes |
| `esp-la-liga-2015-16` | 2010s | 3/20 | 380 | 380 | yes |
| `esp-la-liga-1998-99` | 1990s | 2/20 | 380 | 380 | yes |

Config clubs (`m1-coverage-1.json`) omit teams with **no league-page season link**; those appear in `m1-link-survey.json` / `m1-survey-results.json` with `NO_LEAGUE_PAGE_SEASON_LINK`.

## Ingested snapshot metrics (`v1-m1-coverage-1-2026-12-29`)

| League season | Decade | Clubs in config | In catalogue | Eligible | Matches | n×(n−1) OK | Wiki final table OK | League complete |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `esp-la-liga-2014-15` | 2010s | 18 | 18 | 9/18 | 380 | True | False | False |
| `eng-first-division-1987-88` | 1980s | 13 | 13 | 6/13 | 420 | True | False | False |
| `esp-la-liga-2008-09` | 2000s | 8 | 7 | 3/7 | 380 | True | False | False |
| `eng-premier-league-1998-99` | 1990s | 17 | 16 | 2/16 | 380 | True | False | False |
| `esp-la-liga-2015-16` | 2010s | 17 | 17 | 3/17 | 380 | True | False | False |
| `esp-la-liga-1998-99` | 1990s | 10 | 10 | 2/10 | 380 | True | False | False |

**Results fixture:** `data/fixtures/league-results/m1-coverage-1.json` (schochastics / ODC-BY).  
**Computed standings vs Wikipedia:** all six seasons currently `finalTableMatchesSource: false` (team label alignment between schochastics `home_ident` and Wikipedia final tables — standings math uses fixture rows; see `catalogue/league-seasons.json`).

Regenerate the ineligible-club table after a rebuild:

```bash
python3 scripts/m1-export-coverage-report.py
```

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
- `npx tsx scripts/m1-refresh-club-links-from-pins.ts` — remap titles from pinned league pages  
- `npx tsx scripts/m1-update-sources-lock.ts` — pin revisions into `sources.lock.json`  
- `python3 scripts/generate-coverage-1-clubs.py` — refresh results fixture from curated config  

## Fresh-clone verification

```text
npm ci && npm test          → 19 files, 93 tests
npm run data-quality        → integrity on latest snapshot (M1 when present)
```