# Milestone 1 — Coverage part 2 (remainder of M1 / M1B inputs)

Snapshot: `v1-m1-coverage-1-2026-12-29` (rebuilt on branch `cursor/draftballer-m0-m1-aa58`).

Owner constraints: free sources only (Wikidata, Wikipedia CC BY-SA, openfootball, CC0/ODC-BY results), club vs international separation, historical rules per competition edition, pinned pages + offline deterministic drift.

## Coverage summary

| Item | Target | Shipped count / status | Primary source |
| --- | --- | --- | --- |
| Recognition rows | All M1 league-season players | **1,774** records for **1,361** distinct `playerId`s | Club-season pins (trophies), Ballon d'Or pins, openfootball caps |
| Ballon d'Or placings | Seasons overlapping M1 | **154** ranked rows (5 award-year pins) | Wikipedia award pages (pinned) |
| League team of season | EPL / La Liga / Serie A | **0** parsed rows (PFA / league award pages not yet structured) | Pins present; parser gap |
| Club trophies (season) | Per ingested club-season pin | **312** club-context trophy outcomes | Wikipedia season infobox / honours |
| International caps (tournament) | M1 intl editions | **1,308** known cap rows | openfootball squads (WC 1998/2010) + Wikipedia squads |
| International squads | 10 editions in scope | **5,156** squad rows (see table below) | openfootball + Wikipedia `* squads` pages |
| Competition rules files | One per edition in scope | **22** new editions + rules JSON under `packages/domain/data/rules/` | Editorial historical profiles + generator |
| Era-environment profiles | Join per league-season / edition | **22** profiles in `packages/era` | Measured goals/game for 6 M1 leagues from Schochastics fixture |
| European club fixtures | M1 UEFA seasons | **24** fixtures (club-season pages with UCL sections) | Wikipedia season pages (pinned) |
| Player moves | Cross league-season | **477** inferred moves | Squad membership across M1 catalogue |
| Rating review set | ~300 complete inputs | **300** players | `data/curated/m1-rating-review-set.json` |
| Tournament results | Finals for WCs in scope | **4** rows (1998, 2010, 2014, 2018) | openfootball `cup` / `cup_finals.txt` |

### International squad rows by tournament

| Tournament | Squad rows | Source |
| --- | ---: | --- |
| world-cup-1998 | 572 | openfootball (`*`) |
| world-cup-2010 | 736 | openfootball (`*`) |
| world-cup-2014 | 736 | Wikipedia `2014 FIFA World Cup squads` |
| world-cup-2018 | 736 | Wikipedia `2018 FIFA World Cup squads` |
| euro-2008 | 368 | Wikipedia |
| euro-2016 | 552 | Wikipedia |
| copa-america-2015 | 277 | Wikipedia |
| copa-america-2019 | 276 | Wikipedia |
| afcon-2019 | 546 | Wikipedia |
| gold-cup-2019 | 357 | Wikipedia |

### Rating review set spread (n = 300)

| Position bucket | Count |
| --- | ---: |
| GK | 61 |
| DEF | 73 |
| MID | 98 |
| FWD | 68 |

| League | Count |
| --- | ---: |
| eng-premier-league | 145 |
| it-serie-a | 105 |
| esp-la-liga | 50 |

| Era bucket | Count |
| --- | ---: |
| 2000s–early-2010s | 25 |
| 2010s–late | 275 |

## Known gaps

- **Team of the season** (PFA, La Liga, Serie A team of the year): pins exist (`award-pfa-team`, `award-pfa-team-1990s`) but no generic table parser yet; no `team-of-season` rows in recognition.
- **Career international caps/goals per club season**: not on club-season pages at scale; tournament caps are `international` context only. Missing values remain absent (not “won nothing”).
- **World Cup 2014 openfootball**: `squads.txt` format not parsed (0 rows); replaced with Wikipedia squad page.
- **European fixtures**: only clubs with pinned season pages and visible UEFA Champions League result tables contribute (24 fixtures); no separate openfootball champions-league ingest yet.
- **Wikidata P54 moves**: moves are squad-membership inference only; Wikidata transfer dates not merged.
- **Tournament results**: Wikipedia-only editions (Euro, Copa, AFCON, Gold Cup) have squads but no final-result rows yet.
- **M1 league coverage**: unchanged from part 1 — only club-seasons meeting ingest gates appear in recognition; catalogue still lists un-ingested mapped clubs.

## Scripts

| Script | Purpose |
| --- | --- |
| `scripts/fetch-m1-coverage-2-pins.ts` | Pin intl squad + award Wikipedia pages (network) |
| `scripts/build-m1-european-fixtures.ts` | Build `data/fixtures/european-club/m1-scope.json` from pins |
| `scripts/build-m1-rating-review-set.ts` | Curate 300-player review list from snapshot |
| `scripts/generate-m1-domain-artifacts.mjs` | Competition editions, rules JSON, era profiles |

## Acceptance tests

`packages/data/src/m1-coverage-2.acceptance.test.ts` — recognition sources, club/intl separation, rules+era join, club-season stats, forbidden sources, intl squad counts, review set size.