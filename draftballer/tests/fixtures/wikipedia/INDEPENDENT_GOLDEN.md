# Independent Wikipedia golden fixtures

Golden `squad.expected.json` files are produced only by:

```bash
node tests/fixtures/wikipedia/scripts/build-independent-golden.mjs
```

That script uses **cheerio** on committed `page.html` fixtures. It does **not** import pipeline parsers.

## Regeneration

The script walks all four fixture directories (golden/held-out × club/tournament), writes `squad.expected.json` for each fixture id, and logs row/section counts.

## Parser alignment (disagreements and fixes)

| Disagreement | Independent / golden expectation | Parser fix |
|--------------|--------------------------------|------------|
| Multi-competition **Total** apps/goals column | `identityColumnCount` + competition index (`findTotalCols`) | `findTotalAppsGoalsColumnIndices` + `identityColumnCountFromTable` in `wikitable-grid.ts` |
| `43(7)` appearance cells | 43 apps, 7 subs | `parseAppearanceStat` |
| Multi-grid + roster on same page | Merge by player key; stats from multi; roster supplies identity, shirt, **position** (last roster row wins) | `dedupeSquadRows` mirrors script `put()`; keep `fromMultiCompGrid: true` on merged rows so later roster overlays still apply |
| Transfer / loans-in tables | Skipped when headers match fee/from/moving from | `isTransferOrStaffTable` + `tableShouldBeParsedAsSquad` |
| Intl section noise | Skip headings (By club, Captains, Goalkeepers, Players, Age, …) | `SKIP_INTL_HEADINGS` in parser and script |
| Intl junk rows | Omit rows with unknown position and no player article | Guard in `parseInternationalTable` |
| Shirt number column | `^no\.?$` / `n`, not `squad no.` | `shirtNumberColumnIndex` |
| Position text | `a abbr`, then cell text; first segment before `/` | `positionTextFromCell`; short codes (e.g. `W`, `RB`) kept via `normalizePositionLabel` |
| Roster nationality overlay | Nationality from flag/name cells only (no cross-table FA title fill) | Removed `applyNationalityRoster` (not used by independent builder) |
| Zod 4 `discriminatedUnion` inference | N/A (build) | Explicit `InternationalSquadMember` type in `schemas.ts` |

Tests: `packages/pipeline/src/sources/wikipedia.fixture.test.ts` deep-compares parser output to these files (12/12 club/tournament fixtures).