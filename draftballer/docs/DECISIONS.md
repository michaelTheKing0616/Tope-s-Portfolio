# DraftBaller — recorded decisions

Working decisions for the rebuild (Milestone 0). Legal review still required for names, marks, and CC BY-SA share-alike handling.

## Product and scope

| Topic | Decision | Plan reference |
| --- | --- | --- |
| Public vs private | Build toward a **public** game; do not ship scraped Transfermarkt / EA / SoFIFA data in public artifacts | §5.6 #1 |
| Data budget | **Free stack**: Wikidata (CC0), English Wikipedia (CC BY-SA 4.0), openfootball (CC0), martj42 (CC0), schochastics (ODC-BY), in-house ratings | §5.6 #2, §4.7 |
| SPORTVERSE relationship | **DraftBaller is separate** from SPORTVERSE quizzes; new code lives under `draftballer/`; existing live hub unchanged | §5.6 #6, owner boundary |
| Multiplayer / accounts | **No multiplayer or accounts in v1** | §5.6 #7, #9 |
| Names and marks | **Real club and player names kept as data**; display names configurable pending legal review; descriptive competition titles until licences exist | §5.6 #3, §4.7 |
| Hosting | **Undecided** (Vercel vs Netlify); implementation stays **host-agnostic** (static snapshot + optional API later) | §5.6 #10 |
| Live deploy | **Do not modify** `sportverse/`, `public/play/sportverse/`, or portfolio deploy configs for this rebuild | Owner boundary |

## v1 gameplay scope (target, not this milestone)

| Topic | Decision | Plan reference |
| --- | --- | --- |
| “Best” for v1 | Draft, one domestic league, one cup, share card, daily seed; bigger competitions after | §5.6 #4 |
| Historical vs current rules | Default **current rules**, historical edition option when format files exist | §5.6 #5 |

## Monetisation and features (approved 29 Dec 2026)

| Topic | Decision | Plan reference |
| --- | --- | --- |
| Monetisation | Small fixed free scouting allowance; optional 1–2 rewarded ads per draft for an extra aid in casual play; one-time purchase removes ads and grants extras; **no per-aid sales**; daily/leaderboards stay even | §4.4, §5.6 #8 |
| Contracts | **Dropped** — not in plan | §4.4, §5.6 #11 |
| Scouting aids | Approved (core in M2; extended aids later) | §4.4 |
| Club loyalty | Approved as **chemistry system** (M3) | §4.4 |
| Fusion Draft | **Separate mode** (M5); rare fusion round / budget aid in normal draft (M6) | §4.4, §4.5 |
| Hidden gem, wildcards, rival manager, etc. | Approved per §4.4 | §4.4 |
| Required later | Story recap, trophy cabinet, legacy mode, weekly themes, community draft | §4.4 |

## Ratings

| Topic | Decision | Plan reference |
| --- | --- | --- |
| Ratings source | **In-house** from free-stack stats; **Milestone 1B** before draft UI | §3.3, §4.7, M1 / M1B |
| Forbidden inputs | No Transfermarkt archive, EA/SoFIFA, StatsBomb, FBref scrape in shipped snapshot | §3.3 D1–D8 |

## Milestone 0 CI baseline

| Topic | Decision | Plan reference |
| --- | --- | --- |
| Legacy sportverse tests | Two known failures on fixture pool: `pool-positions.test.ts`, `spin-wheel.test.ts` — isolated in CI, not hidden | §2.8 T1, M0 |
| False validation on live hub | Removal waits for owner go-ahead; **not changed** in this run | M0 acceptance |