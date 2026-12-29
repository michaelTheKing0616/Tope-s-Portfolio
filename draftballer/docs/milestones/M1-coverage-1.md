# M1 coverage expansion — part 1 (full league seasons)

**Branch:** `cursor/draftballer-m0-m1-aa58`  
**Baseline:** `e99c553`  
**Curated snapshot (wheel):** `v1-curated-2026-12-29-m1review` (initial 8 club-seasons; M1 leagues built separately)

## Leftovers (Review 6 → Review 7)

| Item | Status | Evidence |
| --- | --- | --- |
| A. UK → constituent football nationality | **Done** | `United Kingdom` removed from `known-countries`; `uk-football-nationality.ts` + Wikidata P1532 / P54(national) / P19; `uk-football-nationality.test.ts`; snapshot rebuild has **zero** `United Kingdom` nationalities |
| B. Valencia 2010–11 layout | **Done** | `Current_squad` heading + anchor; held-out `valencia-cf-2010-11/page.html`; `wikipedia-valencia-2010-11.test.ts` (37 parsed rows live, ≥20 offline) |
| C. Parse vs link inflation | **Done** | Multi-comp rows require `wikipediaPlayerTitle`; dedupe prefers titled rows; drops numeric-only junk |
| D. HTTP retry test | **Done** | `packages/pipeline/src/util/http.test.ts` (429 → backoff → success) |
| E. Snapshot id without manual edit | **Done** | `npm run pipeline -- <snapshot-id>`; `draft-pool.json` uses same `snapshotId` (already wired in `build-snapshot.ts`) |

## Six league seasons (config)

Defined in `data/curated/m1-coverage-1.json` (116 club-season rows from schochastics `games.parquet` domestic fixtures):

| League season | Decade | Clubs (data) | Match rows (fixture) | Player targets |
| --- | --- | --- | --- | --- |
| `eng-premier-league-2014-15` | 2010s | 20 | 376 | Raheem Sterling (Liverpool) |
| `eng-premier-league-1998-99` | 1990s | 20 | 380 | — |
| `esp-la-liga-2014-15` | 2010s | 20 | 380 | João Miranda (`atl-tico-madrid-2014-15`) |
| `esp-la-liga-2015-16` | 2010s | 20 | 380 | Jan Oblak (`atl-tico-madrid-2015-16`) |
| `de-bundesliga-1998-99` | 1990s | 18 | 306 | — |
| `fra-ligue-1-1999-2000` | 1990s | 20 | 297 | — |

Leagues covered: England, Spain, Germany, France (5 countries / 4 top flights). Decades: 1990s, 2010s.

**Results fixture:** `data/fixtures/league-results/m1-coverage-1.json` (ODC-BY schochastics; no raw HTML).  
**Wikipedia league-page pins:** `data/sources.lock.json` keys `eng-premier-league-2014-15`, … (revision IDs only).

## Coverage gate (unchanged threshold)

- Club-season **eligible** iff squad ≥11, ≥90% of players have appearances or starts, and league results joined for that `leagueSeasonId`.
- League season **complete** iff every club in the season is eligible (`catalogue/league-seasons.json` when built with M1 enabled).
- Incomplete seasons stay flagged in catalogue; no invented stats.

## Building a full M1 snapshot

```bash
cd draftballer
# Default CI / drift keeps M1 off (8 club-season wheel + existing internationals):
DRAFTBALLER_M1_COVERAGE=0 npm run pipeline -- v1-curated-2026-12-29-m1review

# Full league expansion (network; pin club-season revisions before drift):
DRAFTBALLER_M1_COVERAGE=1 npm run pipeline -- v1-m1-coverage-1-YYYYMMDD
```

Outputs when `DRAFTBALLER_M1_COVERAGE=1`:

- `catalogue/club-seasons.json` — per-club `coverage` block
- `catalogue/league-seasons.json` — aggregates + `finalTableMatchesSource` (computed table vs Wikipedia league page)
- Joined schochastics results drive `completeness.results: complete` for M1 clubs

**Gap (honest):** At ingest time, **zero** of six league seasons are expected to be fully complete until all 116 club-season Wikipedia articles are pinned, parsed, and pass the 90% playing-time gate. Schochastics provides results for all clubs; Wikipedia squad quality varies by era. Replaced seasons: none yet — document per-club failures in `catalogue/*.notes` after a full `DRAFTBALLER_M1_COVERAGE=1` run.

## CI

- `DRAFTBALLER_M1_COVERAGE=0` on snapshot-drift (`.github/workflows/draftballer-ci.yml`) so drift stays on the committed 8-season wheel.
- Unit tests cover league math, UK nationality, Valencia layout, HTTP retries (no full M1 network ingest in CI).

## Fresh-clone verification

```text
npm ci
npm test        → 18 files, 92 tests passed
npm run data-quality → snapshot integrity OK
```

## Evidence commands

```bash
npx vitest run packages/pipeline/src/sources/wikipedia-valencia-2010-11.test.ts
npx vitest run packages/pipeline/src/util/http.test.ts
npx vitest run packages/pipeline/src/sources/uk-football-nationality.test.ts
python3 scripts/generate-coverage-1-clubs.py   # refreshes m1-coverage-1.json + league-results fixture
```