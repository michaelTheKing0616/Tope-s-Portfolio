# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: `v1-m1-coverage-1-2026-12-29`
- Rating version: `m1b-untuned-1.0.0`
- Authored pairwise: 650 (tuning 427, held-out 223); split mix: `{"W":{"tuning":21,"heldOut":15},"FB":{"tuning":33,"heldOut":20},"AM":{"tuning":53,"heldOut":28},"CM":{"tuning":32,"heldOut":13},"ST":{"tuning":31,"heldOut":26},"GK":{"tuning":96,"heldOut":46},"CB":{"tuning":116,"heldOut":55},"DM":{"tuning":45,"heldOut":20}}`
- Pairwise pairs: 650 (CSV: `data/curated/m1b-expected-pairwise-orderings.csv`)
- Authored from football priors + sourced season facts — **not** from engine OVR or expertPriorScore.
- **Do not tune** until Tope review.

## Untuned baseline match (engine vs football-judgement orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | 345 | 427 | 80.8% |
| Held-out | 180 | 223 | 80.7% |

### By position group (tuning)

- GK: 85.4% (82/96)
- CB: 80.2% (93/116)
- FB: 69.7% (23/33)
- DM: 80.0% (36/45)
- CM: 71.9% (23/32)
- AM: 79.2% (42/53)
- W: 95.2% (20/21)
- ST: 83.9% (26/31)

### By position group (held-out)

- GK: 87.0% (40/46)
- CB: 65.5% (36/55)
- FB: 85.0% (17/20)
- DM: 85.0% (17/20)
- CM: 69.2% (9/13)
- AM: 85.7% (24/28)
- W: 100.0% (15/15)
- ST: 84.6% (22/26)
