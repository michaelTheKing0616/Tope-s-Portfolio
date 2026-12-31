# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: `v1-m1-coverage-1-2026-12-29`
- Rating version: `m1b-untuned-1.0.0`
- Review players: 304 (tuning 198, held-out 106)
- Pairwise pairs: 900 (CSV: `data/curated/m1b-expected-pairwise-orderings.csv`)
- **Do not tune** against these orderings until Tope review.

## Untuned baseline match (engine vs drafted orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | 279 | 420 | 66.4% |
| Held-out | 344 | 480 | 71.7% |

Anchors: Oblak, Sterling, Miranda seasons included via `enrichReviewSetWithAnchors`.
