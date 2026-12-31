# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: `v1-m1-coverage-1-2026-12-29`
- Rating version: `m1b-untuned-1.0.0`
- Authored pairwise: 885 (tuning 594, held-out 291); split mix: `{"GK":{"tuning":119,"heldOut":56},"CB":{"tuning":140,"heldOut":71},"FB":{"tuning":68,"heldOut":42},"DM":{"tuning":43,"heldOut":17},"CM":{"tuning":69,"heldOut":36},"AM":{"tuning":54,"heldOut":19},"W":{"tuning":52,"heldOut":25},"ST":{"tuning":49,"heldOut":25}}`
- Pairwise pairs: 885 (CSV: `data/curated/m1b-expected-pairwise-orderings.csv`)
- Authored from football priors + sourced season facts — **not** from engine OVR or expertPriorScore.
- **Do not tune** until Tope review.

## Untuned baseline match (engine vs football-judgement orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | 540 | 594 | 90.9% |
| Held-out | 251 | 291 | 86.3% |

### By position group (tuning)

- GK: 95.0% (113/119)
- CB: 90.0% (126/140)
- FB: 94.1% (64/68)
- DM: 95.3% (41/43)
- CM: 97.1% (67/69)
- AM: 72.2% (39/54)
- W: 86.5% (45/52)
- ST: 91.8% (45/49)

### By position group (held-out)

- GK: 85.7% (48/56)
- CB: 87.3% (62/71)
- FB: 90.5% (38/42)
- DM: 88.2% (15/17)
- CM: 100.0% (36/36)
- AM: 73.7% (14/19)
- W: 68.0% (17/25)
- ST: 84.0% (21/25)
