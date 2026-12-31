# Milestone 1 — Coverage part 2 (remainder of M1 / M1B inputs)

Snapshot: `v1-m1-coverage-1-2026-12-29` (rebuilt on branch `cursor/draftballer-m0-m1-aa58`).

Owner constraints: free sources only (Wikidata, Wikipedia CC BY-SA, openfootball, CC0/ODC-BY results), club vs international separation, historical rules per competition edition, pinned pages + offline deterministic drift.

## Coverage summary

| Item | Target | Shipped count / status | Primary source |
| --- | --- | --- | --- |
| 1 — Team of the season | 11 per configured XI | **66** `team-of-season` rows (6 league-season pins) | Pinned PFA / La Liga / Serie A award pages |
| 2 — International squads | 10 editions, high caps+QID | **5,283** squad rows; ≥95% caps+club and ≥90% QID per edition | Wikipedia squad pages (pinned) + `titleToQid` fixture |
| 3 — Career international caps/goals | Club-season linked, not tournament-only | **2,532** career intl recognition rows (~31% of eligible M1 club-season rows with apps) | Wikidata national-team P54 (P1350/P1351) in `pipeline-build.json` |
| 4 — Ballon d'Or | Rows match pinned men's tables | **187** ranked rows | Wikipedia award pages (pinned) |
| 5 — Club trophies (season) | Table/cup winners | **190** trophy outcomes (e.g. Leicester 2015–16 league champion) | Schochastics standings + pinned cup final pages |
| 6 — European club fixtures | ≥120 per M1 UCL edition | **860** fixtures across 5 UCL editions | openfootball champions-league git pin + Wikipedia group/knockout pins |
| 7 — Player moves | Squad + Wikidata P54 merged | **495** moves (**18** `wikidata-p54`, remainder squad inference) | Squad membership + Wikidata club P54 spells fixture |
| 8 — Rules + era | Measured GPG where possible | **22** competition editions; UCL era GPG from `m1-scope.json` (e.g. 2.92 for 2014–15); league VAR/subs from league-season Wikipedia pins | `generate-m1-domain-artifacts.mjs` + pins |
| 9 — Rating review set | ~300 with spread minima | **300** players (≥35 EPL, ≥30 Serie A, ≥25 La Liga, ≥40 per position bucket, ≥45 with intl context) | `scripts/build-m1-rating-review-set.ts` |
| 10 — Docs + acceptance | Enforced numeric tests | `m1-coverage-2.acceptance.test.ts` (items 1–9) + snapshot acceptance + dual offline drift | This file |

### International squad rows by tournament

| Tournament | Squad rows | Source |
| --- | ---: | --- |
| world-cup-1998 | ~572 | Wikipedia `1998 FIFA World Cup squads` |
| world-cup-2010 | ~736 | Wikipedia `2010 FIFA World Cup squads` |
| world-cup-2014 | ~736 | Wikipedia |
| world-cup-2018 | ~736 | Wikipedia |
| euro-2008 | ~368 | Wikipedia |
| euro-2016 | ~552 | Wikipedia |
| copa-america-2015 | ~277 | Wikipedia |
| copa-america-2019 | ~276 | Wikipedia |
| afcon-2019 | ~546 | Wikipedia |
| gold-cup-2019 | ~357 | Wikipedia |

### Rating review set spread (n = 300)

Rebuilt with explicit minima per league, position bucket, and international context (see item 9 acceptance test).

## Known gaps

- **Career international coverage** is limited to players with Wikidata national-team statistics; many squad-only or lower-tier players remain without career caps on club-season rows.
- **Wikidata P54 moves** only add cross-club transitions that align with M1 catalogue seasons and English team labels; most moves remain squad-inferred.
- **Tournament finals** for Wikipedia-only editions (Euro, Copa, AFCON, Gold Cup) still lack `tournament-results` rows beyond openfootball WCs.
- **Player-page Wikipedia infobox** senior international stats are not merged yet (Wikidata-only for item 3).

## Scripts

| Script | Purpose |
| --- | --- |
| `scripts/fetch-m1-coverage-2-pins.ts` | Pin intl squad + award Wikipedia pages (network) |
| `scripts/fetch-m1-cup-final-pins.ts` | Pin domestic + European cup final pages |
| `scripts/build-m1-european-fixtures.ts` | Build `data/fixtures/european-club/m1-scope.json` |
| `scripts/enrich-wikidata-m1-career-and-spells.mjs` | Fill `careerInternationalByQid` + `clubSpellsByQid` in Wikidata fixture |
| `scripts/build-m1-rating-review-set.ts` | Curate 300-player review list from snapshot |
| `scripts/generate-m1-domain-artifacts.mjs` | Competition editions, rules JSON, era profiles (fixture-based UCL GPG) |

## Acceptance tests

`packages/data/src/m1-coverage-2.acceptance.test.ts` — items 1–9 with enforced counts/thresholds.  
`packages/pipeline/src/build/m1-coverage-2.snapshot.acceptance.test.ts` — Ballon row parity vs pins, UCL fixture file floors.