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
| `esp-la-liga-2014-15` | 14/20 | OK (Almería −3p) |
| `eng-premier-league-2015-16` | 13/20 | OK |
| `eng-premier-league-1998-99` | 6/20 | OK |
| `eng-premier-league-2008-09` | 16/20 | OK |
| `it-serie-a-2018-19` | 19/20 | wiki table too short on league page |
| `eng-premier-league-2018-19` | 16/20 | OK |

Non-English Wikipedias (**es / de / it / fr**) were not used in this pass; note for follow-up on class (a)/(c) clubs.

## Parser fixes (class (d)/(e))

- Multi-comp PL 1998–99: `golden/pl-1998-99-multi-comp-snippet`, rowspan grid merge guards.
- Legacy starts/sub goals: `golden/legacy-appearances-starts-sub-norwich` — Dale Gordon **21** total apps.
- Section selection: first-team slices, no whole-`Players` anchor; `trimOversizedSquad` when >60 rows.
- Aliases: Sunderland A.F.C., Bournemouth table label.

**90% gate** unchanged.

```bash
python3 scripts/m1-export-coverage-report.py
```

<!-- BEGIN GENERATED: m1-export-coverage-report.py -->

## League seasons (ingested snapshot)

| League season | Decade | Clubs (results) | Mapped in config | In catalogue | With squad ingest | Eligible | Matches | n×(n−1) OK | Wiki table OK | League complete |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `esp-la-liga-2014-15` | 2010s | 20 | 20 | 20 | 20 | 14/20 | 380 | True | True | False |
| `eng-premier-league-2015-16` | 2010s | 20 | 20 | 20 | 20 | 13/20 | 380 | True | True | False |
| `eng-premier-league-1998-99` | 1990s | 20 | 20 | 20 | 20 | 6/20 | 380 | True | True | False |
| `eng-premier-league-2008-09` | 2000s | 20 | 20 | 20 | 20 | 16/20 | 380 | True | True | False |
| `it-serie-a-2018-19` | 2010s | 20 | 20 | 20 | 19 | 19/20 | 380 | True | False | False |
| `eng-premier-league-2018-19` | 2010s | 20 | 20 | 20 | 20 | 16/20 | 380 | True | True | False |

## Season survey (candidate leagues, English Wikipedia)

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
| `aston-villa-1998-99` | `eng-premier-league-1998-99` | (d) | 36 | 78% | appearance rate 77.8% (<90%) — stats on page but below gate or parser miss |
| `blackburn-rovers-1998-99` | `eng-premier-league-1998-99` | (d) | 46 | 67% | appearance rate 67.4% (<90%) — stats on page but below gate or parser miss |
| `charlton-athletic-1998-99` | `eng-premier-league-1998-99` | (d) | 47 | 62% | appearance rate 61.7% (<90%) — stats on page but below gate or parser miss |
| `chelsea-1998-99` | `eng-premier-league-1998-99` | (d) | 44 | 66% | appearance rate 65.9% (<90%) — stats on page but below gate or parser miss |
| `coventry-city-1998-99` | `eng-premier-league-1998-99` | (d) | 49 | 63% | appearance rate 63.3% (<90%) — stats on page but below gate or parser miss |
| `everton-1998-99` | `eng-premier-league-1998-99` | (d) | 53 | 67% | appearance rate 67.3% (<90%) — stats on page but below gate or parser miss |
| `leeds-united-1998-99` | `eng-premier-league-1998-99` | (d) | 30 | 80% | appearance rate 80.0% (<90%) — stats on page but below gate or parser miss |
| `leicester-city-1998-99` | `eng-premier-league-1998-99` | (d) | 34 | 71% | appearance rate 70.6% (<90%) — stats on page but below gate or parser miss |
| `liverpool-1998-99` | `eng-premier-league-1998-99` | (d) | 31 | 81% | appearance rate 80.6% (<90%) — stats on page but below gate or parser miss |
| `manchester-united-1998-99` | `eng-premier-league-1998-99` | (d) | 32 | 0% | appearance rate 0.0% (<90%) — stats on page but below gate or parser miss |
| `middlesbrough-fc-1998-99` | `eng-premier-league-1998-99` | (d) | 39 | 79% | appearance rate 79.5% (<90%) — stats on page but below gate or parser miss |
| `nottingham-forest-1998-99` | `eng-premier-league-1998-99` | (d) | 55 | 62% | appearance rate 61.8% (<90%) — stats on page but below gate or parser miss |
| `sheffield-wednesday-1998-99` | `eng-premier-league-1998-99` | (d) | 35 | 89% | appearance rate 88.6% (<90%) — stats on page but below gate or parser miss |
| `tottenham-hotspur-1998-99` | `eng-premier-league-1998-99` | (d) | 44 | 70% | appearance rate 70.5% (<90%) — stats on page but below gate or parser miss |
| `manchester-city-2008-09` | `eng-premier-league-2008-09` | (d) | 34 | 24% | appearance rate 23.5% (<90%) — stats on page but below gate or parser miss |
| `newcastle-united-2008-09` | `eng-premier-league-2008-09` | (d) | 46 | 63% | appearance rate 63.0% (<90%) — stats on page but below gate or parser miss |
| `sunderland-afc-2008-09` | `eng-premier-league-2008-09` | (d) | 45 | 71% | appearance rate 71.1% (<90%) — stats on page but below gate or parser miss |
| `west-ham-united-2008-09` | `eng-premier-league-2008-09` | (d) | 40 | 85% | appearance rate 85.0% (<90%) — stats on page but below gate or parser miss |
| `aston-villa-2015-16` | `eng-premier-league-2015-16` | (d) | 33 | 74% | appearance rate 74.2% (<90%) — stats on page but below gate or parser miss |
| `chelsea-2015-16` | `eng-premier-league-2015-16` | (d) | 38 | 89% | appearance rate 88.9% (<90%) — stats on page but below gate or parser miss |
| `norwich-city-2015-16` | `eng-premier-league-2015-16` | (d) | 40 | 78% | appearance rate 78.4% (<90%) — stats on page but below gate or parser miss |
| `swansea-city-2015-16` | `eng-premier-league-2015-16` | (d) | 15 | 67% | appearance rate 66.7% (<90%) — stats on page but below gate or parser miss |
| `watford-fc-2015-16` | `eng-premier-league-2015-16` | (d) | 50 | 0% | Squad listed on season page but playing-time stats did not reach 90% coverage. statsIncomplete 50→50 after caps (league Pld 38) |
| `west-bromwich-albion-2015-16` | `eng-premier-league-2015-16` | (d) | 36 | 83% | appearance rate 83.3% (<90%) — stats on page but below gate or parser miss |
| `west-ham-united-2015-16` | `eng-premier-league-2015-16` | (d) | 37 | 89% | appearance rate 89.2% (<90%) — stats on page but below gate or parser miss |
| `brighton-hove-albion-2018-19` | `eng-premier-league-2018-19` | (d) | 35 | 82% | appearance rate 82.4% (<90%) — stats on page but below gate or parser miss |
| `liverpool-2018-19` | `eng-premier-league-2018-19` | (d) | 36 | 78% | appearance rate 78.1% (<90%) — stats on page but below gate or parser miss |
| `newcastle-united-2018-19` | `eng-premier-league-2018-19` | (d) | 35 | 80% | appearance rate 80.0% (<90%) — stats on page but below gate or parser miss |
| `wolverhampton-wanderers-2018-19` | `eng-premier-league-2018-19` | (d) | 30 | 0% | Squad listed on season page but playing-time stats did not reach 90% coverage. statsIncomplete 30→30 after caps (league Pld 38) |
| `celta-de-vigo-2014-15` | `esp-la-liga-2014-15` | (d) | 30 | 83% | appearance rate 82.8% (<90%) — stats on page but below gate or parser miss |
| `cordoba-cf-2014-15` | `esp-la-liga-2014-15` | (d) | 50 | 70% | appearance rate 70.0% (<90%) — stats on page but below gate or parser miss |
| `elche-cf-2014-15` | `esp-la-liga-2014-15` | (d) | 30 | 77% | appearance rate 76.7% (<90%) — stats on page but below gate or parser miss |
| `espanyol-2014-15` | `esp-la-liga-2014-15` | (d) | 36 | 83% | appearance rate 82.9% (<90%) — stats on page but below gate or parser miss |
| `rayo-vallecano-2014-15` | `esp-la-liga-2014-15` | (d) | 39 | 72% | appearance rate 71.8% (<90%) — stats on page but below gate or parser miss |
| `valencia-2014-15` | `esp-la-liga-2014-15` | (d) | 29 | 86% | appearance rate 85.7% (<90%) — stats on page but below gate or parser miss |
| `chievo-verona-2018-19` | `it-serie-a-2018-19` | (a) | 0 | 0% | no English Wikipedia club-season article |


<!-- END GENERATED -->

## Build & CI

```bash
cd draftballer
npm ci && npm test                    # 23 files, 216 tests
DRAFTBALLER_M1_COVERAGE=0 npm run snapshot-drift
DRAFTBALLER_SNAPSHOT_ID=v1-m1-coverage-1-2026-12-29 DRAFTBALLER_M1_COVERAGE=1 npm run snapshot-drift
DRAFTBALLER_M1_COVERAGE=1 npm run pipeline -- v1-m1-coverage-1-2026-12-29
```
