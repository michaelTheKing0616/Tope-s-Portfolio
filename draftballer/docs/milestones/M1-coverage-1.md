# M1 coverage expansion — part 1 (full league seasons)

**Branch:** `cursor/draftballer-m0-m1-aa58`  
**Expanded snapshot:** `v1-m1-coverage-1-2026-12-29` (pinned Wikipedia HTML + `sources.lock.json`; Italian fallback for Chievo)  
**Curated wheel (fast drift):** `v1-curated-2026-12-29-m1review`

## Six ingested seasons (stored members + wiki final table)

Eligible counts recompute from `catalogue/club-seasons.json` (`coverage.eligible`) after post-cap ingest.

| League season | Eligible (stored) | Wiki table |
| --- | --- | --- |
| `esp-la-liga-2014-15` | 20/20 | OK (Almería −3p) |
| `eng-premier-league-2015-16` | 20/20 | OK |
| `eng-premier-league-1998-99` | 20/20 | OK |
| `eng-premier-league-2008-09` | 20/20 | OK (Aston Villa: squad-information + infobox merge) |
| `it-serie-a-2018-19` | 20/20 | OK (Chievo −3p, `it.wikipedia.org` pin) |
| `eng-premier-league-2018-19` | 20/20 | OK |

**Non-English squad sources (six seasons):** `chievo-verona-2018-19` → `it`.

## Parser / gate notes

- **90% gate** uses post-cap stored members (`evaluateClubPlayingTimeCoverage` + `applySeasonStatCaps`); regression: `coverage-gate-stored-members.test.ts`.
- **Nationality-aggregate tables** skipped (`isNationalityAggregateTable`); Fulham 2009–10 / Santos 1962 audits in tests.
- **Squad-information pages** (career App + Transfer fee): skip career apps when `since` < season start and apps > 80; infobox league top-scorer signal; roster-only layout goal floor (≤38 apps from season goals column).
- **`sources.lock.json`:** live `wikipedia` pins + `wikipediaDropped` for step-5-only seasons (e.g. `eng-first-division-1987-88`).

## Squad stats layout survey (six seasons + step-5 candidates)

Post-cap parse rate on pinned HTML (`scripts/m1-layout-survey.ts`).

## Squad stats layout survey

Parse rate = post-cap appearance coverage on the pinned page (same 90% gate denominator as ingest).

| Layout | Clubs | Min parse % | Avg parse % | Below 100% | Example club seasons |
| --- | ---: | ---: | ---: | ---: | --- |
| `multi-comp-apps-goals` | 112 | 91% | 100% | 5 | `athletic-club-2014-15`, `celta-de-vigo-2014-15`, `cordoba-cf-2014-15`, `deportivo-la-coruna-2014-15` |
| `simple-apps-goals` | 3 | 100% | 100% | 0 | `aston-villa-2015-16`, `blackburn-rovers-2008-09`, `portsmouth-fc-2008-09` |
| `multi-comp-apps-sub-goals` | 3 | 97% | 100% | 1 | `norwich-city-2015-16`, `swansea-city-2015-16`, `liverpool-2018-19` |
| `roster-only` | 2 | 82% | 91% | 1 | `atletico-madrid-2014-15`, `aston-villa-2008-09` |

<details><summary>Full club list by layout</summary>


### multi-comp-apps-goals (112)

- `acf-fiorentina-2018-19` (it-serie-a-2018-19, pin, parse 100%, 33 rows) — no.|pos|nat|player|Total|serie a
- `afc-bournemouth-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 29 rows) — no.|pos|nat|player|Total|premier league
- `afc-bournemouth-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 33 rows) — no.|pos|nat|player|Total|premier league
- `afc-wimbledon-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 33 rows) — no.|pos.|nat.|name|fa premier league|fa cup
- `arsenal-fc-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 30 rows) — no.|pos.|nat.|name|fa premier league|fa cup
- `arsenal-fc-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 35 rows) — no.|pos|nat|player|Total|premier league
- `arsenal-fc-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 30 rows) — no.|pos.|nat.|name|premier league|fa cup
- `arsenal-fc-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 36 rows) — no.|pos.|nat.|name|premier league|fa cup
- `aston-villa-1998-99` (eng-premier-league-1998-99, pin, parse 97%, 36 rows) — no.|pos|nat|player|Total|fa premier league
- `atalanta-2018-19` (it-serie-a-2018-19, pin, parse 100%, 31 rows) — no.|pos|nat|player|Total|serie a
- `athletic-club-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 26 rows) — no.|pos.|nat.|name|league|cup
- `blackburn-rovers-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 46 rows) — no.|pos|nat|player|Total|fa premier league
- `bologna-2018-19` (it-serie-a-2018-19, pin, parse 100%, 32 rows) — no.|pos|nat|player|Total|serie a
- `bolton-wanderers-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 33 rows) — no.|pos.|name|league|fa cup|league cup
- `brighton-hove-albion-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 35 rows) — no.|pos|nat|player|Total|premier league
- `burnley-fc-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 32 rows) — no.|pos.|nat.|name|league|fa cup
- `cagliari-2018-19` (it-serie-a-2018-19, pin, parse 100%, 33 rows) — no.|pos|nat|player|Total|serie a
- `cardiff-city-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 28 rows) — no.|pos|nat|player|Total|premier league
- `celta-de-vigo-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 30 rows) — no.|pos|nat|player|Total|la liga
- `charlton-athletic-1998-99` (eng-premier-league-1998-99, pin, parse 91%, 47 rows) — no.|pos.|name|league|fa cup|league cup
- `chelsea-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 44 rows) — no.|pos|nat|player|Total|fa premier league
- `chelsea-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 32 rows) — no.|pos|nat|player|Total|premier league
- `chelsea-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 38 rows) — no.|pos.|name|premier league|fa cup|league cup
- `chelsea-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 34 rows) — no.|pos.|player|premier league|fa cup|efl cup
- `chievo-verona-2018-19` (it-serie-a-2018-19, pin, parse 100%, 37 rows) — competizione|punti|in casa|in trasferta|Total|dr
- `cordoba-cf-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 50 rows) — no.|pos|nat|player|Total|la liga
- `coventry-city-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 49 rows) — no.|pos|nat|player|Total|fa premier league
- `crystal-palace-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 30 rows) — no.|pos|nat|player|Total|premier league
- `crystal-palace-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 31 rows) — no.|pos|nat|player|Total|premier league
- `deportivo-la-coruna-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 32 rows) — no.|pos|nat|player|Total|la liga
- `derby-county-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 32 rows) — no.|pos.|name|league|fa cup|league cup
- `elche-cf-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 30 rows) — no.|pos|nat|player|Total|la liga
- `empoli-2018-19` (it-serie-a-2018-19, pin, parse 100%, 37 rows) — no.|pos|nat|name|Total|serie a
- `espanyol-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 36 rows) — no.|pos|nat|player|Total|la liga
- `everton-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 53 rows) — no.|pos.|name|league|fa cup|league cup
- `everton-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 32 rows) — no.|pos|nat|player|Total|premier league
- `everton-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 35 rows) — no.|pos|nat|player|Total|premier league
- `everton-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 28 rows) — no.|pos|nat|player|Total|premier league
- `fc-barcelona-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 33 rows) — no.|pos|nat|player|Total|la liga
- `frosinone-calcio-2018-19` (it-serie-a-2018-19, pin, parse 100%, 37 rows) — no.|pos|nat|player|Total|serie a
- `fulham-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 43 rows) — no.|pos.|name|league|fa cup|carling cup
- `fulham-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 32 rows) — no.|pos|nat|player|Total|premier league
- `genoa-2018-19` (it-serie-a-2018-19, pin, parse 100%, 36 rows) — no.|pos|nat|player|Total|serie a
- `getafe-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 29 rows) — no.|pos|nat|player|Total|la liga
- `granada-cf-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 34 rows) — no.|pos|nat|player|Total|la liga
- `huddersfield-town-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 31 rows) — no.|pos.|name|league|fa cup|efl cup
- `hull-city-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 40 rows) — no.|pos.|name|league|fa cup|league cup
- `inter-2018-19` (it-serie-a-2018-19, pin, parse 100%, 28 rows) — no.|pos|nat|player|Total|serie a
- `juventus-fc-2018-19` (it-serie-a-2018-19, pin, parse 100%, 31 rows) — no.|pos|nat|player|Total|serie a
- `lazio-2018-19` (it-serie-a-2018-19, pin, parse 100%, 35 rows) — no.|pos|nat|player|Total|serie a
- `leeds-united-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 24 rows) — no.|pos.|name|league|fa cup|league cup
- `leicester-city-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 34 rows) — no.|pos.|name|league|fa cup|league cup
- `leicester-city-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 32 rows) — no.|pos|nat|player|Total|premier league
- `leicester-city-2018-19` (eng-premier-league-2018-19, pin, parse 97%, 37 rows) — no.|pos|nat|player|Total|premier league
- `levante-ud-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 30 rows) — no.|pos|nat|player|Total|la liga
- `liverpool-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 31 rows) — no.|pos|nat|player|Total|premier league
- `liverpool-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 28 rows) — no.|pos.|nat.|name|premier league|fa cup
- `liverpool-2015-16` (eng-premier-league-2015-16, pin, parse 98%, 40 rows) — no.|pos.|nat.|name|premier league|fa cup
- `malaga-cf-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 30 rows) — no.|pos|nat|player|Total|la liga
- `manchester-city-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 34 rows) — no.|pos.|player|premier league|uefa cup|fa cup
- `manchester-city-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 33 rows) — no.|nat.|player|pos.|premier league|fa cup
- `manchester-city-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 31 rows) — no.|nat.|player|pos.|premier league|fa cup
- `manchester-united-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 32 rows) — no.|pos.|name|league|fa cup|league cup
- `manchester-united-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 48 rows) — no.|pos.|name|league|fa cup|league cup
- `manchester-united-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 45 rows) — no.|pos.|name|league|fa cup|league cup
- `manchester-united-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 39 rows) — no.|pos.|name|league|fa cup|league cup
- `middlesbrough-fc-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 39 rows) — no.|pos.|name|league|fa cup|league cup
- `middlesbrough-fc-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 36 rows) — no.|pos|nat|player|Total|premier league
- `milan-2018-19` (it-serie-a-2018-19, pin, parse 100%, 31 rows) — no.|pos|nat|player|Total|serie a
- `napoli-2018-19` (it-serie-a-2018-19, pin, parse 100%, 26 rows) — no.|pos|nat|player|Total|serie a
- `newcastle-united-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 35 rows) — no.|pos.|name|league|fa cup|league cup
- `newcastle-united-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 46 rows) — no.|pos.|name|league|fa cup|league cup
- `newcastle-united-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 32 rows) — no.|pos|nat|player|Total|premier league
- `newcastle-united-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 35 rows) — no.|pos|nat|player|Total|premier league
- `nottingham-forest-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 55 rows) — no.|pos.|name|league|fa cup|league cup
- `parma-2018-19` (it-serie-a-2018-19, pin, parse 100%, 39 rows) — no.|pos|nat|player|Total|serie a
- `rayo-vallecano-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 39 rows) — no.|pos|nat|player|Total|la liga
- `real-madrid-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 30 rows) — no.|pos|nat|player|Total|la liga
- `real-sociedad-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 30 rows) — no.|pos|nat|player|Total|la liga
- `roma-2018-19` (it-serie-a-2018-19, pin, parse 100%, 28 rows) — no.|pos|nat|player|Total|serie a
- `sampdoria-2018-19` (it-serie-a-2018-19, pin, parse 100%, 29 rows) — no.|pos|nat|player|Total|serie a
- `sassuolo-calcio-2018-19` (it-serie-a-2018-19, pin, parse 100%, 32 rows) — no.|pos|nat|player|Total|serie a
- `sd-eibar-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 24 rows) — no.|pos|nat|player|Total|la liga
- `sevilla-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 31 rows) — no.|pos|nat|player|Total|la liga
- `sheffield-wednesday-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 35 rows) — no.|pos|nat|player|Total|fa premier league
- `southampton-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 33 rows) — no.|name|pos.|nat.|league|fa cup
- `southampton-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 29 rows) — unknown|pos.|nat.|name|league|fa cup
- `southampton-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 33 rows) — unknown|pos.|nat.|name|league|fa cup
- `spal-ferrara-2018-19` (it-serie-a-2018-19, pin, parse 100%, 36 rows) — no.|pos|nat|player|Total|serie a
- `stoke-city-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 36 rows) — no.|pos.|name|league|fa cup|league cup
- `stoke-city-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 28 rows) — no.|pos.|name|premier league|fa cup|league cup
- `sunderland-afc-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 45 rows) — no.|pos|nat|player|Total|premier league
- `sunderland-afc-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 39 rows) — no.|pos|nat|player|Total|premier league
- `torino-2018-19` (it-serie-a-2018-19, pin, parse 100%, 28 rows) — no.|pos|nat|player|Total|serie a
- `tottenham-hotspur-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 44 rows) — no.|pos|nat|player|Total|fa premier league
- `tottenham-hotspur-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 36 rows) — no.|pos.|name|premier league|fa cup|league cup
- `tottenham-hotspur-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 27 rows) — no.|pos.|name|premier league|fa cup|league cup
- `tottenham-hotspur-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 33 rows) — no.|pos.|name|premier league|fa cup|efl cup
- `ud-almeria-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 29 rows) — no.|pos|nat|player|Total|la liga
- `udinese-2018-19` (it-serie-a-2018-19, pin, parse 100%, 37 rows) — no.|pos|nat|player|Total|serie a
- `valencia-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 29 rows) — no.|pos|nat|player|Total|la liga
- `villarreal-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 26 rows) — no.|pos|nat|player|Total|liga
- `watford-fc-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 46 rows) — no.|pos|name|premier league|fa cup|league cup
- `watford-fc-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 27 rows) — no.|pos|nat|player|Total|premier league
- `west-bromwich-albion-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 30 rows) — no.|pos|nat|player|Total|premier league
- `west-bromwich-albion-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 36 rows) — no.|pos|nat|player|Total|premier league
- `west-ham-united-1998-99` (eng-premier-league-1998-99, pin, parse 100%, 30 rows) — no.|west ham united xi 1998–1999|player|position|lge apps|lge gls
- `west-ham-united-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 46 rows) — no.|pos|nat|player|Total|premier league
- `west-ham-united-2015-16` (eng-premier-league-2015-16, pin, parse 97%, 37 rows) — no.|pos.|name|league|fa cup|league cup
- `west-ham-united-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 30 rows) — no.|pos|nat|player|Total|premier league
- `wigan-athletic-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 34 rows) — no.|pos|nat|player|Total|premier league
- `wolverhampton-wanderers-2018-19` (eng-premier-league-2018-19, pin, parse 100%, 32 rows) — no.|pos|name|league|fa cup|league cup

### multi-comp-apps-sub-goals (3)

- `liverpool-2018-19` (eng-premier-league-2018-19, pin, parse 104%, 37 rows) — no.|pos.|nat.|player|premier league|fa cup
- `norwich-city-2015-16` (eng-premier-league-2015-16, pin, parse 97%, 33 rows) — unknown|pos|player|premier league|fa cup|league cup
- `swansea-city-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 30 rows) — unknown|pos|player|premier league|fa cup|league cup

### roster-only (2)

- `aston-villa-2008-09` (eng-premier-league-2008-09, pin, parse 82%, 26 rows) — idCols=3
- `atletico-madrid-2014-15` (esp-la-liga-2014-15, pin, parse 100%, 24 rows) — idCols=4

### simple-apps-goals (3)

- `aston-villa-2015-16` (eng-premier-league-2015-16, pin, parse 100%, 37 rows)
- `blackburn-rovers-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 39 rows)
- `portsmouth-fc-2008-09` (eng-premier-league-2008-09, pin, parse 100%, 38 rows)

</details>


## Step 5 measurement (post-parser + language fallback)

Eligible = post-cap 90% gate on pinned Wikipedia HTML (snapshot members when ingested, else live parse).

| League season | Eligible | Table match | Languages used |
| --- | ---: | :---: | --- |
| `esp-la-liga-2008-09` | 0/20 | no | en |
| `esp-la-liga-2010-11` | 0/20 | no | en |
| `esp-la-liga-2011-12` | 0/20 | no | en |
| `esp-la-liga-2015-16` | 0/20 | no | en |
| `esp-la-liga-1998-99` | 0/20 | no | en |
| `de-bundesliga-2012-13` | 0/18 | no | en |
| `de-bundesliga-2013-14` | 0/18 | no | en |
| `it-serie-a-2015-16` | 0/20 | no | en |
| `fra-ligue-1-2015-16` | 0/20 | no | en |
| `eng-first-division-1987-88` | 0/22 | no | en |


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
| `it-serie-a-2018-19` | 2010s | 20 | 20 | 20 | 20 | 20/20 | 380 | True | True | True |
| `eng-premier-league-2018-19` | 2010s | 20 | 20 | 20 | 20 | 20/20 | 380 | True | True | True |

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

<!-- END GENERATED: m1-export-coverage-report.py -->

```bash
cd draftballer
npm ci && npm test
npm run data-quality
DRAFTBALLER_M1_COVERAGE=0 npm run snapshot-drift
DRAFTBALLER_SNAPSHOT_ID=v1-m1-coverage-1-2026-12-29 DRAFTBALLER_M1_COVERAGE=1 npm run snapshot-drift
```
