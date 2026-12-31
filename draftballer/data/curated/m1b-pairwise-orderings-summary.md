# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: `v1-m1-coverage-1-2026-12-29`
- Rating version: `m1b-untuned-1.0.0`
- Authored pairwise: 673 (tuning 431, held-out 242); split mix: `{"DM":{"tuning":41,"heldOut":28},"W":{"tuning":24,"heldOut":13},"CB":{"tuning":117,"heldOut":58},"GK":{"tuning":85,"heldOut":57},"CM":{"tuning":32,"heldOut":13},"AM":{"tuning":62,"heldOut":35},"ST":{"tuning":28,"heldOut":26},"FB":{"tuning":42,"heldOut":12}}`
- Pairwise pairs: 673 (CSV: `data/curated/m1b-expected-pairwise-orderings.csv`)
- Authored from football priors + sourced season facts — **not** from engine OVR or expertPriorScore.
- **Do not tune** until Tope review.

## Untuned baseline match (engine vs football-judgement orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | 355 | 431 | 82.4% |
| Held-out | 191 | 242 | 78.9% |

### By position group (tuning)

- GK: 90.6% (77/85)
- CB: 75.2% (88/117)
- FB: 81.0% (34/42)
- DM: 80.5% (33/41)
- CM: 75.0% (24/32)
- AM: 83.9% (52/62)
- W: 100.0% (24/24)
- ST: 82.1% (23/28)

### By position group (held-out)

- GK: 78.9% (45/57)
- CB: 74.1% (43/58)
- FB: 58.3% (7/12)
- DM: 85.7% (24/28)
- CM: 61.5% (8/13)
- AM: 82.9% (29/35)
- W: 92.3% (12/13)
- ST: 88.5% (23/26)
