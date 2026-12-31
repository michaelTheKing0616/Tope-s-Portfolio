# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: `v1-m1-coverage-1-2026-12-29`
- Rating version: `m1b-untuned-1.0.0`
- Authored pairwise: 677 (tuning 452, held-out 225); split mix: `{"W":{"tuning":26,"heldOut":11},"FB":{"tuning":42,"heldOut":12},"AM":{"tuning":61,"heldOut":36},"CM":{"tuning":27,"heldOut":18},"ST":{"tuning":38,"heldOut":20},"GK":{"tuning":95,"heldOut":47},"CB":{"tuning":121,"heldOut":54},"DM":{"tuning":42,"heldOut":27}}`
- Pairwise pairs: 677 (CSV: `data/curated/m1b-expected-pairwise-orderings.csv`)
- Authored from football priors + sourced season facts — **not** from engine OVR or expertPriorScore.
- **Do not tune** until Tope review.

## Untuned baseline match (engine vs football-judgement orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | 364 | 452 | 80.5% |
| Held-out | 185 | 225 | 82.2% |

### By position group (tuning)

- GK: 84.2% (80/95)
- CB: 72.7% (88/121)
- FB: 76.2% (32/42)
- DM: 83.3% (35/42)
- CM: 77.8% (21/27)
- AM: 85.2% (52/61)
- W: 100.0% (26/26)
- ST: 78.9% (30/38)

### By position group (held-out)

- GK: 89.4% (42/47)
- CB: 79.6% (43/54)
- FB: 75.0% (9/12)
- DM: 81.5% (22/27)
- CM: 61.1% (11/18)
- AM: 80.6% (29/36)
- W: 90.9% (10/11)
- ST: 95.0% (19/20)
