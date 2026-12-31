# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: `v1-m1-coverage-1-2026-12-29`
- Rating version: `m1b-untuned-1.0.0`
- Authored pairwise: 885 (tuning 584, held-out 301); split mix: `{"GK":{"tuning":119,"heldOut":56},"CB":{"tuning":138,"heldOut":73},"FB":{"tuning":66,"heldOut":44},"DM":{"tuning":43,"heldOut":17},"CM":{"tuning":66,"heldOut":39},"AM":{"tuning":53,"heldOut":20},"W":{"tuning":51,"heldOut":26},"ST":{"tuning":48,"heldOut":26}}`
- Pairwise pairs: 885 (CSV: `data/curated/m1b-expected-pairwise-orderings.csv`)
- Authored from football priors + sourced season facts — **not** from engine OVR or expertPriorScore.
- **Do not tune** until Tope review.

## Untuned baseline match (engine vs football-judgement orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | 521 | 584 | 89.2% |
| Held-out | 249 | 301 | 82.7% |

### By position group (tuning)

- GK: 92.4% (110/119)
- CB: 88.4% (122/138)
- FB: 89.4% (59/66)
- DM: 95.3% (41/43)
- CM: 93.9% (62/66)
- AM: 69.8% (37/53)
- W: 88.2% (45/51)
- ST: 93.8% (45/48)

### By position group (held-out)

- GK: 80.4% (45/56)
- CB: 86.3% (63/73)
- FB: 86.4% (38/44)
- DM: 88.2% (15/17)
- CM: 87.2% (34/39)
- AM: 70.0% (14/20)
- W: 69.2% (18/26)
- ST: 84.6% (22/26)
