# M1 coverage expansion — part 1 (full league seasons)

**Branch:** `cursor/draftballer-m0-m1-aa58`  
**Expanded snapshot:** `v1-m1-coverage-1-2026-12-29` (pinned English Wikipedia HTML + `sources.lock.json`)  
**Curated wheel (fast drift):** `v1-curated-2026-12-29-m1review`

## Season selection (English Wikipedia survey)

Dropped **`eng-first-division-1987-88`** and **`esp-la-liga-1998-99`** (missing articles / roster-only pages on en.wikipedia.org). Surveyed **2005–2023** across Premier League, La Liga, Bundesliga, Serie A, and Ligue 1 via `scripts/m1-survey-and-config.ts`; full survey table below.

**Kept:** `esp-la-liga-2014-15` (Oblak / Miranda). **Sterling era:** `eng-premier-league-2015-16`.

**Six ingested seasons** (La Liga, Premier League, Serie A — decades 1990s–2010s):

| League season | Snapshot eligible | Final table |
| --- | --- | --- |
| `esp-la-liga-2014-15` | 20/20 | OK (Almería −3p) |
| `eng-premier-league-2015-16` | 20/20 | OK |
| `eng-premier-league-1998-99` | 20/20 | OK |
| `eng-premier-league-2008-09` | 20/20 | OK |
| `it-serie-a-2018-19` | 19/20 | Chievo −3p vs computed GF/GA (no EN club-season article) |
| `eng-premier-league-2018-19` | 20/20 | OK |

Non-English Wikipedias (**es / de / it / fr**) were not used in this pass; note for follow-up on class (a)/(c) clubs.

## Parser fixes (class (d)/(e))

| Layout | Fixture | Fix |
| --- | --- | --- |
| PL 1998–99 rowspan multi-comp (Total + FA Premier League…) | `golden/pl-1998-99-multi-comp-snippet` | `wikitable-grid` descriptors, `Statistics` h2 slice, exhaustive roster null-fill |
| Legacy Apps / Starts / Sub | `golden/legacy-appearances-starts-sub-norwich` | Dale Gordon **21** total apps (row alignment) |
| Watford-style **P** / **G** per competition | (pinned `watford-fc-2015-16`) | `metricFromHeader` + competition row merge |
| Serie A final table (Pos in `th[scope=row]`) | pinned `it-serie-a-2018-19` | `parseLeagueFinalTable` + `m1-club-aliases.json` |

### Class (d)/(e) appearance rates (`1eaefcf` → committed snapshot)

Rates from `catalogue/club-seasons.json` → `coverage.appearanceCoverageRate`; eligible = **90% gate** on pre-cap Wikipedia parse. Only clubs whose rate or eligibility changed on seasons still in the six-league config:

| Club season | League season | Rate before | Rate after | Eligible before | Eligible after |
| --- | --- | --- | --- | --- | --- |
| `afc-wimbledon-1998-99` | `eng-premier-league-1998-99` | 74% | 100% | no | yes |
| `arsenal-fc-1998-99` | `eng-premier-league-1998-99` | 100% | 96% | yes | yes |
| `aston-villa-1998-99` | `eng-premier-league-1998-99` | 80% | 93% | no | yes |
| `blackburn-rovers-1998-99` | `eng-premier-league-1998-99` | 67% | 100% | no | yes |
| `charlton-athletic-1998-99` | `eng-premier-league-1998-99` | 0% | 91% | no | yes |
| `chelsea-1998-99` | `eng-premier-league-1998-99` | 66% | 100% | no | yes |
| `coventry-city-1998-99` | `eng-premier-league-1998-99` | 63% | 100% | no | yes |
| `everton-1998-99` | `eng-premier-league-1998-99` | 19% | 100% | no | yes |
| `leeds-united-1998-99` | `eng-premier-league-1998-99` | 80% | 100% | no | yes |
| `leicester-city-1998-99` | `eng-premier-league-1998-99` | 29% | 100% | no | yes |
| `liverpool-1998-99` | `eng-premier-league-1998-99` | 74% | 100% | no | yes |
| `manchester-united-1998-99` | `eng-premier-league-1998-99` | 0% | 100% | no | yes |
| `middlesbrough-fc-1998-99` | `eng-premier-league-1998-99` | 11% | 100% | no | yes |
| `newcastle-united-1998-99` | `eng-premier-league-1998-99` | 57% | 100% | no | yes |
| `nottingham-forest-1998-99` | `eng-premier-league-1998-99` | 0% | 100% | no | yes |
| `sheffield-wednesday-1998-99` | `eng-premier-league-1998-99` | 74% | 100% | no | yes |
| `tottenham-hotspur-1998-99` | `eng-premier-league-1998-99` | 70% | 100% | no | yes |
| `celta-de-vigo-2014-15` | `esp-la-liga-2014-15` | 83% | 100% | no | yes |
| `cordoba-cf-2014-15` | `esp-la-liga-2014-15` | 70% | 100% | no | yes |
| `elche-cf-2014-15` | `esp-la-liga-2014-15` | 77% | 100% | no | yes |
| `espanyol-2014-15` | `esp-la-liga-2014-15` | 83% | 100% | no | yes |
| `rayo-vallecano-2014-15` | `esp-la-liga-2014-15` | 72% | 100% | no | yes |

League eligible totals on overlapping seasons: `eng-premier-league-1998-99` **4/20 → 20/20**; `esp-la-liga-2014-15` **15/20 → 20/20**. Other ingested seasons were not in the `1eaefcf` M1 snapshot at full club count. Norwich **Dale Gordon** row drift (`legacy-appearances-starts-sub-norwich` golden): **21** total apps vs prior **0** from misaligned Apps/Starts/Sub columns.

- Section slices: `Statistics`, first-team squad; `trimOversizedSquad` when >60 rows.
- Coverage **90% gate** uses pre-cap Wikipedia parse; `applySeasonStatCaps` still flags bad rows in members.
- **es / de / it / fr** Wikipedias not used (follow-up for class (a)/(c)).

```bash
python3 scripts/m1-export-coverage-report.py
```

<!-- BEGIN GENERATED: m1-export-coverage-report.py -->

## League seasons (ingested snapshot)

| League season | Decade | Clubs (results) | Mapped in config | In catalogue | With squad ingest | Eligible | Matches | n×(n−1) OK | Wiki table OK | League complete |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `esp-la-liga-2014-15` | 2010s | 20 | 20 | 20 | 20 | 20/20 | 380 | True | True | True |
| `eng-premier-league-2015-16` | 2010s | 20 | 20 | 20 | 20 | 20/20 | 380 | True | True | True |
| `eng-premier-league-1998-99` | 1990s | 20 | 20 | 20 | 20 | 20/20 | 380 | True | True | True |
| `eng-premier-league-2008-09` | 2000s | 20 | 20 | 20 | 20 | 20/20 | 380 | True | True | True |
| `it-serie-a-2018-19` | 2010s | 20 | 20 | 20 | 19 | 19/20 | 380 | True | False | False |
| `eng-premier-league-2018-19` | 2010s | 20 | 20 | 20 | 20 | 20/20 | 380 | True | True | True |

## Season survey (candidate leagues, English Wikipedia)

Survey probe at config time (`m1-survey-results.json`); **Eligible %** is pre-parser snapshot sampling, not post-ingest `v1-m1-coverage-1-2026-12-29` eligibility.

| League season | Decade | Clubs | Mapped (league page) | Match count OK | Squad surveyed | Eligible clubs | Eligible % |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `eng-premier-league-2020-21` | 2020s | 20 | 20 | yes | yes | 18 | 90% |
| `eng-premier-league-2018-19` | 2010s | 20 | 20 | yes | yes | 16 | 80% |
| `eng-premier-league-2021-22` | 2020s | 20 | 20 | yes | yes | 16 | 80% |
| `eng-premier-league-2017-18` | 2010s | 20 | 20 | yes | yes | 15 | 75% |
| `eng-premier-league-2008-09` | 2000s | 20 | 19 | yes | yes | 14 | 70% |
| `eng-premier-league-2009-10` | 2000s | 20 | 19 | yes | yes | 14 | 70% |
| `eng-premier-league-2022-23` | 2020s | 20 | 20 | yes | yes | 14 | 70% |
| `eng-premier-league-2016-17` | 2010s | 20 | 19 | yes | yes | 13 | 65% |
| `it-serie-a-2018-19` | 2010s | 20 | 13 | yes | yes | 13 | 65% |
| `eng-premier-league-2015-16` | 2010s | 20 | 19 | yes | yes | 12 | 60% |
| `esp-la-liga-2014-15` | 2010s | 20 | 17 | yes | yes | 12 | 60% |
| `it-serie-a-2017-18` | 2010s | 20 | 13 | yes | yes | 12 | 60% |
| `eng-premier-league-2011-12` | 2010s | 20 | 19 | yes | yes | 11 | 55% |
| `eng-premier-league-2013-14` | 2010s | 20 | 19 | yes | yes | 11 | 55% |
| `eng-premier-league-2010-11` | 2010s | 20 | 19 | yes | yes | 10 | 50% |
| `eng-premier-league-2012-13` | 2010s | 20 | 19 | yes | yes | 10 | 50% |
| `it-serie-a-2015-16` | 2010s | 20 | 12 | yes | yes | 10 | 50% |
| `it-serie-a-2016-17` | 2010s | 20 | 11 | yes | yes | 9 | 45% |
| `eng-premier-league-2007-08` | 2000s | 20 | 19 | yes | yes | 8 | 40% |
| `it-serie-a-2014-15` | 2010s | 20 | 12 | yes | yes | 7 | 35% |
| `eng-premier-league-2006-07` | 2000s | 20 | 20 | yes | yes | 6 | 30% |
| `it-serie-a-2012-13` | 2010s | 20 | 12 | yes | yes | 6 | 30% |
| `de-bundesliga-2013-14` | 2010s | 18 | 8 | yes | yes | 5 | 28% |
| `de-bundesliga-2015-16` | 2010s | 18 | 9 | yes | yes | 5 | 28% |
| `de-bundesliga-2016-17` | 2010s | 18 | 8 | yes | yes | 5 | 28% |
| `esp-la-liga-2015-16` | 2010s | 20 | 15 | yes | yes | 5 | 25% |
| `it-serie-a-2013-14` | 2010s | 20 | 12 | yes | yes | 5 | 25% |
| `eng-premier-league-2005-06` | 2000s | 20 | 19 | yes | yes | 4 | 20% |
| `it-serie-a-2011-12` | 2010s | 20 | 11 | yes | yes | 4 | 20% |
| `de-bundesliga-2014-15` | 2010s | 18 | 8 | yes | yes | 3 | 17% |
| `eng-premier-league-1998-99` | 1990s | 20 | 19 | yes | yes | 3 | 15% |
| `eng-premier-league-2003-04` | 2000s | 20 | 20 | yes | yes | 3 | 15% |
| `esp-la-liga-2008-09` | 2000s | 20 | 7 | yes | yes | 3 | 15% |
| `it-serie-a-2003-04` | 2000s | 18 | 8 | yes | yes | 1 | 6% |
| `fra-ligue-1-2016-17` | 2010s | 20 | 10 | yes | yes | 1 | 5% |
| `it-serie-a-2006-07` | 2000s | 20 | 10 | yes | yes | 1 | 5% |
| `de-bundesliga-1998-99` | 1990s | 18 | 4 | yes | link only | 0 | 0% |
| `de-bundesliga-2003-04` | 2000s | 18 | 5 | yes | link only | 0 | 0% |
| `de-bundesliga-2005-06` | 2000s | 18 | 5 | yes | link only | 0 | 0% |
| `de-bundesliga-2006-07` | 2000s | 18 | 5 | yes | link only | 0 | 0% |
| `de-bundesliga-2007-08` | 2000s | 18 | 6 | yes | link only | 0 | 0% |
| `de-bundesliga-2008-09` | 2000s | 18 | 6 | yes | link only | 0 | 0% |
| `de-bundesliga-2009-10` | 2000s | 18 | 6 | yes | link only | 0 | 0% |
| `de-bundesliga-2010-11` | 2010s | 18 | 5 | yes | link only | 0 | 0% |
| `de-bundesliga-2011-12` | 2010s | 18 | 5 | yes | link only | 0 | 0% |
| `de-bundesliga-2012-13` | 2010s | 18 | 6 | yes | link only | 0 | 0% |
| `de-bundesliga-2017-18` | 2010s | 18 | 7 | yes | link only | 0 | 0% |
| `de-bundesliga-2018-19` | 2010s | 18 | 6 | yes | link only | 0 | 0% |
| `de-bundesliga-2020-21` | 2020s | 18 | 6 | yes | link only | 0 | 0% |
| `de-bundesliga-2021-22` | 2020s | 18 | 5 | yes | link only | 0 | 0% |
| `de-bundesliga-2022-23` | 2020s | 18 | 5 | yes | link only | 0 | 0% |
| `fra-ligue-1-2006-07` | 2000s | 20 | 2 | yes | link only | 0 | 0% |
| `fra-ligue-1-2007-08` | 2000s | 20 | 3 | yes | link only | 0 | 0% |
| `fra-ligue-1-2008-09` | 2000s | 20 | 3 | yes | link only | 0 | 0% |
| `fra-ligue-1-2009-10` | 2000s | 20 | 3 | yes | link only | 0 | 0% |
| `fra-ligue-1-2010-11` | 2010s | 20 | 2 | yes | link only | 0 | 0% |
| `fra-ligue-1-2011-12` | 2010s | 20 | 3 | yes | link only | 0 | 0% |
| `fra-ligue-1-2012-13` | 2010s | 20 | 6 | yes | link only | 0 | 0% |
| `fra-ligue-1-2013-14` | 2010s | 20 | 5 | yes | link only | 0 | 0% |
| `fra-ligue-1-2015-16` | 2010s | 20 | 7 | yes | link only | 0 | 0% |
| `fra-ligue-1-2017-18` | 2010s | 20 | 5 | yes | link only | 0 | 0% |
| `fra-ligue-1-2018-19` | 2010s | 20 | 8 | yes | link only | 0 | 0% |
| `fra-ligue-1-2020-21` | 2020s | 20 | 8 | yes | link only | 0 | 0% |
| `fra-ligue-1-2021-22` | 2020s | 20 | 7 | yes | link only | 0 | 0% |
| `it-serie-a-1998-99` | 1990s | 18 | 6 | yes | link only | 0 | 0% |
| `it-serie-a-2005-06` | 2000s | 20 | 8 | yes | link only | 0 | 0% |
| `it-serie-a-2007-08` | 2000s | 20 | 7 | yes | link only | 0 | 0% |
| `it-serie-a-2008-09` | 2000s | 20 | 8 | yes | link only | 0 | 0% |
| `it-serie-a-2009-10` | 2000s | 20 | 6 | yes | link only | 0 | 0% |
| `it-serie-a-2010-11` | 2010s | 20 | 6 | yes | link only | 0 | 0% |

## Ineligible clubs (M1 league seasons)

| Club season | League | Class | Squad rows | Appearance rate | Reason |
| --- | --- | --- | --- | --- | --- |
| `chievo-verona-2018-19` | `it-serie-a-2018-19` | (a) | 0 | 0% | no English Wikipedia club-season article |
<!-- END GENERATED: m1-export-coverage-report.py -->

```bash
cd draftballer
npm ci && npm test                    # 23 files, 216 tests
DRAFTBALLER_M1_COVERAGE=0 npm run snapshot-drift
DRAFTBALLER_SNAPSHOT_ID=v1-m1-coverage-1-2026-12-29 DRAFTBALLER_M1_COVERAGE=1 npm run snapshot-drift
DRAFTBALLER_M1_COVERAGE=1 npm run pipeline -- v1-m1-coverage-1-2026-12-29
```
