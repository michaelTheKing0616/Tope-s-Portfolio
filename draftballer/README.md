# DraftBaller (rebuild)

Greenfield rebuild of the football draft simulator using the approved free data stack. Live `sportverse/` deploy is untouched.

## Layout (plan §5.2)

```text
draftballer/
  packages/data      Snapshot loader, quality gates, draft pool
  packages/domain    Competition edition rules (JSON, no DOM)
  packages/era       Played-era environment profiles
  packages/pipeline  Reproducible ETL from Wikidata, Wikipedia, openfootball, …
  data/curated       Initial pool definition
  data/snapshots     Versioned snapshot artifacts (built by pipeline)
  docs/              Plan, research, decisions, milestone evidence
```

UI (`apps/game`) and ratings (`packages/ratings`) are later milestones.

## Commands

```bash
cd draftballer
npm ci
npm run typecheck
npm run lint
npm test
npm run pipeline          # network + git; writes data/snapshots/<id>/
```

Set `DRAFTBALLER_ROOT` to this folder when running from elsewhere.

## Data pipeline

Sources (see `docs/free-data-research.md`):

- Wikidata (CC0) — identity enrichment via SPARQL
- English Wikipedia (CC BY-SA 4.0) — club-season and international squad tables
- openfootball/worldcup (CC0) — World Cup squads
- martj42/international_results (CC0) — calibration corpus present in cache
- schochastics/football-data (ODC-BY) — league results coverage hints

Forbidden tokens are rejected at build and test time (Transfermarkt, EA/SoFIFA, StatsBomb, FBref).