# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: `v1-m1-coverage-1-2026-12-29`
- Rating version: `m1b-untuned-1.0.0`
- Authored pairwise: 637 (tuning 406, held-out 231); split mix: `{"FB":{"tuning":32,"heldOut":17},"W":{"tuning":22,"heldOut":18},"GK":{"tuning":86,"heldOut":57},"CB":{"tuning":104,"heldOut":53},"DM":{"tuning":49,"heldOut":18},"CM":{"tuning":31,"heldOut":17},"ST":{"tuning":28,"heldOut":20},"AM":{"tuning":54,"heldOut":31}}`
- Pairwise pairs: 637 (CSV: `data/curated/m1b-expected-pairwise-orderings.csv`)
- Authored from football priors + sourced season facts — **not** from engine OVR or expertPriorScore.
- **Do not tune** until Tope review.

## Untuned baseline match (engine vs football-judgement orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | 331 | 406 | 81.5% |
| Held-out | 186 | 231 | 80.5% |

### By position group (tuning)

- GK: 83.7% (72/86)
- CB: 80.8% (84/104)
- FB: 78.1% (25/32)
- DM: 85.7% (42/49)
- CM: 74.2% (23/31)
- AM: 75.9% (41/54)
- W: 100.0% (22/22)
- ST: 78.6% (22/28)

### By position group (held-out)

- GK: 86.0% (49/57)
- CB: 71.7% (38/53)
- FB: 82.4% (14/17)
- DM: 77.8% (14/18)
- CM: 76.5% (13/17)
- AM: 83.9% (26/31)
- W: 94.4% (17/18)
- ST: 75.0% (15/20)
