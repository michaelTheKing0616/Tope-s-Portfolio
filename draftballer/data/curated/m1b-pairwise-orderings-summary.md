# M1B expected pairwise orderings (Phase A — untuned)

- Snapshot: `v1-m1-coverage-1-2026-12-29`
- Rating version: `m1b-untuned-1.0.0`
- Review players: 304 (tuning 198, held-out 106)
- Pairwise pairs: 849 (CSV: `data/curated/m1b-expected-pairwise-orderings.csv`)
- Authored from football priors + sourced season facts — **not** from engine OVR or expertPriorScore.
- **Do not tune** until Tope review.

## Untuned baseline match (engine vs football-judgement orderings)

| Split | Matched | Total | % |
|-------|---------|-------|---|
| Tuning | 225 | 380 | 59.2% |
| Held-out | 324 | 469 | 69.1% |

### By position group (tuning)

- GK: 53.7% (36/67)
- CB: 57.0% (53/93)
- FB: 50.0% (13/26)
- DM: 56.7% (17/30)
- CM: 66.7% (64/96)
- AM: 80.0% (4/5)
- W: 87.5% (28/32)
- ST: 32.3% (10/31)

### By position group (held-out)

- GK: 59.9% (85/142)
- CB: 63.8% (74/116)
- FB: 83.8% (31/37)
- DM: 80.4% (37/46)
- CM: 70.4% (38/54)
- AM: 0.0% (0/0)
- W: 83.7% (36/43)
- ST: 74.2% (23/31)
