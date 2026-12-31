# Sportverse / DraftBaller — Audit and Upgrade Plan

**Date:** 29 December 2026  
**Scope:** Read-only audit of the existing football draft-and-simulate game. No repository code was changed, no branch was pushed, no pull request was opened, and nothing was published.  
**Codebase:** `sportverse/` inside [michaelTheKing0616/Tope-s-Portfolio](https://github.com/michaelTheKing0616/Tope-s-Portfolio), branch `main`, latest commit `a5766b5` (`fix(ratings): keep face stats aligned with final OVR`).  
**Live deploy checked:** `https://tope-s-portfolio.vercel.app/play/sportverse/` (HTTP 200; season-stats manifest served, 1,879,941 rows).  
**This is not legal advice.** Licensing notes below are a product-risk summary for the owner to take to counsel.

Screenshots of the running app:

- ![Hub, including the false “validated” engine numbers and zero pool counts](/workspace/sportverse-audit/hub.png)
- ![Wheel draft after a Stuttgart 05/06 spin](/workspace/sportverse-audit/draft.png)
- ![Completed 38-game season result](/workspace/sportverse-audit/season.png)
- ![“Champions League” mode after a saved XI, which is a two-squad match labelled Round of 16](/workspace/sportverse-audit/ucl.png)
- ![Linear room with no saved mode showing NaN ratings](/cursor/stores/bc-813b5168-51c3-506e-be20-61ee3ce3d05f/artifacts/play-v3/linear-nan.png)
- ![Auction completed, both sides 95, no goalkeeper](/cursor/stores/bc-813b5168-51c3-506e-be20-61ee3ce3d05f/artifacts/play-v3/auction-complete.png)

---

## Verdict

The original idea is a football version of 82-0: spin a historical club or nation, draft an XI, then play a competition with that XI. What exists is a large, ambitious prototype. The wheel draft, card inspect, an 11-player XI, and a 38-game season can be played end to end, locally and on the live site. The competition layer the owner described — real domestic leagues, domestic cups, a current Champions League, Euros, Copa América, AFCON, Gold Cup, and the World Cup — is not built. The one mode labelled Champions League is a single auto-simulated match against “Seed 1”.

The rating and match-simulation packages are worth keeping as a starting point. The product shell, competition rules, data licensing, validation story, and UI should be rebuilt rather than patched further. The planning documents say every gameplay feature is done. The running app and the code disagree.

**Recommendation:** keep `@sportverse/rating-engine`, `@sportverse/match-sim`, and the sports-db schema as libraries; replace the vanilla view layer, the competition engine, the data pipeline’s scraped sources, and the trust/security model. Do not throw away the engine work, and do not ship the current competition modes as if they were real tournaments.

---

## 1. What the original idea is, in full

### 1.1 Product intent

Two layers sit in the same monorepo, and they are easy to confuse.

**SPORTVERSE**, described in `src/content/projects/sportverse.md` and the SPORTVERSE hub (`sportverse/apps/web/src/views/hub.ts`), is a sports-gaming platform: Football IQ puzzles, Goalkeeper Instinct, Sports IQ quizzes (Who Am I?, True/False, Speed Round, Career Path, Decathlon), shared XP, coins, streak, achievements, and a leaderboard. The portfolio case study describes this layer. It does not describe the draft game.

**DraftBaller**, described in `DRAFTBALLER_MASTER_PLAN.md`, `DRAFTBALLER_GAME_MODES.md`, `BIBLE_V1_FEATURE_AUDIT.md`, and `BUILD_LOG.md`, is the game the owner is asking about. The north-star targets in the master plan are:

1. Compete in any league and any era.
2. Win the Champions League in any year.
3. Beat friends’ squads, including multiplayer and head-to-head.
4. Ratings and simulation that feel incredibly realistic.

The play loop the docs describe, and that comparable games actually sell, is: choose a mode, spin a historical club-season or nation, pick one player into an open formation slot, repeat until the XI is full, then simulate. The owner’s request goes further than the current docs: after the draft, the player should be able to choose a real competition — a domestic league, the Champions League, a domestic cup, Euros, Copa América, AFCON, Gold Cup, or the World Cup — and play that competition out with the drafted team.

`BIBLE_V1_FEATURE_AUDIT.md` (audit date 2026-07-03) states: “All user-facing product features are implemented.” That claim is not supported by the code or by playing the app.

### 1.2 Draft axes and preset modes

`DRAFTBALLER_GAME_MODES.md` says modes are compositions of four filters, not separate code paths:

| Axis | What it controls | Examples in the docs |
| --- | --- | --- |
| Era | Which career window counts | Single year, decade, custom range, all-time peak-4 |
| Competition scope | Which competitions feed the pool | Any league, single league, continental, international, custom set |
| Rating lens | Club vs international vs blend | Club-only, international-only, blended slider, best-context |
| Eligibility | Who is draftable | Minimum appearances, nationality, legends-only, position-locked |

The docs list **9 presets**. The code in `sportverse/packages/draftballer-core/src/modes.ts` has **14**:

| ID | Title | Built? |
| --- | --- | --- |
| `all-time-any` | All-Time · Any League | Yes. Featured route `#/draftballer/mode/all-time-any` completed an 11-player XI on the full browser chunks (1,879,941 season rows). |
| `club-only` | Club Version | Preset exists. Not separately playtested. |
| `international` | International Version | Played to a completed XI on full chunks. The wheel listed clubs (Nantes, Birmingham, Watford, Mönchengladbach, Lille, and others), and the copy said “Spin for a club / year”. See G18. |
| `premier-league` | Premier League | Played to a completed XI on full chunks. Wheel labels were Premier League clubs. Filter still uses club-name membership, not season competition id (`mode-filters.ts`). |
| `decade-2010s` | 2010s Decade | Preset exists. |
| `single-year-2020` | 2020 Season | Preset exists. |
| `continental-cl` | Champions League | Preset exists. Used by the UCL screen as a draft pool, not as a tournament. |
| `best-context` | Best Context | Preset exists. |
| `ea-current` | EA FC 26 · Current | Preset exists. Depends on the EA FC 26 index. |
| `peak-season-form` | Peak-Season Form | Preset exists. |
| `season-form-2023` | 2023 Season Form | Preset exists. |
| `pack-euro-peaks` | Pack · European Peaks | Preset exists. Top-five leagues, prime years, 4-3-3. |
| `pack-ucl-nights` | Pack · UCL Nights | Preset exists. Shown as the featured mode on the hub. |
| `custom` | Draft Architect | Route `#/draftballer/architect` exists. |

Draft Architect is the intended “build your own era, scope, and lens” screen. In the follow-up playthrough it was used to save a position-locked custom mode, and that draft completed. The other architect axes were not separately exhausted.

### 1.3 Draft formats

Documented and routed in `sportverse/apps/web/src/main.ts`:

| Format | Route | Intended behaviour | What was observed or read |
| --- | --- | --- | --- |
| Spin & Build | `#/draftballer/wheel` | Land on club/nation + season; draft one player into an open slot. | **Observed.** Wheel spins, cards appear, inspect works, an XI can be completed. |
| Snake vs bot | `#/draftballer/room` | 1 human + 1 bot, snake order, 11 picks. | **Not completed.** Fresh open on full browser chunks rendered “UNDEFINED · SNAKE DRAFT”, every visible OVR `NaN`, and WF `NaN`. The room became readable, then the first legal pick froze the page. See G16 and G23. |
| Linear vs bot | `#/draftballer/room/linear` | Same pick order every round. | **Not completed.** Fresh browser, opened directly at the route, full chunks. Screen: “UNDEFINED · LINEAR DRAFT · PICK 1”, “Your pick — need GK”, cards `NaN` and `WFNaN`. Clicking GK Sebastián Peratta froze the page. The 120-second outer timeout then killed the browser. A second fresh browser, with a real `all-time-any` preset in session storage, showed “ALL-TIME · ANY LEAGUE” and real OVRs, including GK Kosuke Shirai at 84. Clicking that GK froze the page again: six later reads timed out, and the screenshot timed out. See G23. |
| Auction vs bot | `#/draftballer/auction` | Budget bidding. | **Completed** on full browser chunks, fresh browser, direct route. End screen: “AUCTION COMPLETE”, “You win the auction!”, Your squad OVR 95, Bot 95. The XI was Pelé, Maradona, Eusébio, Garrincha, Cristiano Ronaldo, Maldini, Gerd Müller, Platini, Alex, Yoshihiro Shoji, Ronaldinho. No goalkeeper and no centre-back. See G24. |
| Blind vs bot | `#/draftballer/blind` | Simultaneous hidden picks. | **Completed** on full browser chunks, fresh browser, direct route. End screen: “BLIND DRAFT COMPLETE”, both sides 95. Round 1 said “PHASE 01: GOALKEEPER SELECTION” and revealed Lionel Messi as W. The finished XI includes two goalkeepers, Alisson and Lev Yashin. See G25. |
| Multiplayer snake/linear/auction/blind | `#/draftballer/mp-lobby` | 2–12 humans, 45s timer, WebSocket room, auto-pick, spectators. | **Not completed.** Fresh browser, two pages, direct lobby route. Lobby showed API ON. Quick Match left the host on the lobby with the CREATING overlay and no room code. Guest never joined. Console: WebSocket handshake 404 to `ws://localhost:8792/ws/draft/`. The local API is on fixture season stats. A direct REST create returned `poolCount: 5`. See G28. |
| Position-locked | Architect checkbox | Must fill required positions each round. | **Completed** on full browser chunks. Architect saved `positionLocked: true`. The XI finished at squad rating 83: Drommel, Layún, Otamendi, Ćorluka, Johnston, one unnamed CM, Aslan, Forson, Siligardi, Pérez, Mané. The first board had 30 enabled cards and 0 disabled. One pick label had no player name: “80 CM Playmaker”. See G26. |
| Daily challenge | `#/draftballer/daily` | Date-seeded pool; submit squad OVR. | **Completed** on full browser chunks. Challenge: International Version, 2026-12-29, seed `daily-2026-12-29`. XI rated 83. Submit used the fixture API and returned “Submitted — rank #2”. The board showed two Guest rows at 83. See G27 and X3. |
| Featured preset spins | `#/draftballer/mode/{id}` | Hub shortcuts into the wheel. | **Played.** All-Time, Premier League, and International each completed an 11-player XI on the full browser chunks. |

Documented bot personalities — Balanced, Star Hunter, Formation Purist, Nostalgia Bot — live in `bot-banter.ts`. They do not change draft behaviour. No view imports `BOT_PERSONALITIES` or `botBanterLine`. Snake picks call `botAutoPickFromPool` with difficulty and a seed. The snake screen that did render showed no personality control. See G14.

Wheel rules observed in play:

- The spin lands on a club and season, for example VfB Stuttgart 05/06 or AZ Alkmaar 23/24.
- The player inspects a card, then confirms a pick into a 4-3-3.
- A completed XI shows squad rating, on-pitch chemistry, and a tactical identity.
- Actions after the draft: Simulate Season, Run Mini League, Instant Match, Spin again, DraftBaller Hub.
- Respin is rendered in code, and only in two states. On the pick board, `#respin-empty` is written when there are zero eligible cards and `rerollsLeft > 0` (`draftballer-wheel.ts` lines 120–123). After a spin, the same button is written when `fallback === "respin_free"` (lines 584–586). The click calls `useReroll`, which sets `rerollsLeft` to `rerollsLeft - 1` (`spin-wheel.ts` lines 545–558). A normal spin calls `spinToPlayableSegment`, which retries up to 16 slices and does not spend a reroll (lines 513–542). A fresh full-chunk wheel draft completed an XI rated 87 and never rendered `#respin-empty`. Every observed board still had selectable cards. The counter was therefore not seen to decrement in the UI. See U7.

### 1.4 Formations, ratings, chemistry, tactics

**Formations** in `sportverse/packages/match-sim/src/formations.ts`: 2-3-5 Pyramid, W-M, 4-4-2, 4-4-2 Diamond, 4-3-3, 4-2-3-1, 4-1-4-1, 4-5-1, 3-5-2, 3-4-3, 3-4-2-1, 5-3-2, 4-3-1-2. The wheel playtest used 4-3-3. Squad Builder and Formation Canvas routes exist for changing shape after the draft.

**Rating pipeline**, as documented and as implemented in `rating-engine` and `draftballer-core`:

- Season-stat pillars, era z-scores, and league-strength bridging (LSI v2).
- Position weights “reverse-engineered from EA FC 26” (`rating-engine/src/ea-ratings.ts`).
- EA FC 26 floors and a SoFIFA historical index, built by scrapers under `scripts/scrapers/` and `scripts/etl/build-ea-fc26-index.mjs`.
- Transfermarkt market-value blend, labelled in the methodology copy as a capped, separate input.
- 385 manual legend OVRs in `packages/sports-db/data/legend-ratings.json` (Messi, Pelé, Di Stéfano, Puskás, Beckenbauer, and others). Some legend ids in the wider archive are malformed, for example `not-applicable-eusebio`.
- Fame is documented as display-only and must not change OVR. A fame-firewall test exists and passed on the fixture pool.
- Face stats (PAC, SHO, PAS, DRI, DEF, PHY) and traits (weak foot, skill moves, work rate) are shown on the inspect card. The UI labels some of these as estimates. In the playtest, weak foot and skill moves were almost always 5 stars.

**Chemistry** has two meanings, stated in `match-sim/src/chemistry-brief.ts`:

- Display chemistry (`rating-engine/src/chemistry.ts`) adds small bonuses for nationality clusters, positional coverage, and curated partnership pairs. It may nudge the squad OVR badge. It does not feed Dixon–Coles λ/μ.
- Sim chemistry (`synergy-graph.ts`) affects Layer-2 narration only: retention, chance creation, chance quality, press resistance.

The draft-complete screen showed “100 SIM CHEMISTRY” and “5 strong on-pitch links” for a mixed XI. That number is a display score, not a match-strength input. Players will read 100 as “this team is perfectly bonded,” which the simulation does not honour at the scoreline layer.

**Tactical identity** (balanced and other identities) and **formation** do change the match model. Era context, weather, and “Prime Powers” are exposed on Simulation Conditions (`#/draftballer/sim-setup`).

### 1.5 Simulation model

Documented model, and the code that implements it:

1. **Layer 1.** Squad strengths are turned into expected goals λ and μ. A Dixon–Coles sampler draws the scoreline (`sim-engine.ts`, `sampleDixonColesScore`).
2. **Draw break.** If the sample is a draw, a heuristic may resample and, if it is still a draw, add a goal to the stronger side (`sim-engine.ts` around lines 296–320). This was added to cut draw inflation. It means the published score is not a pure Dixon–Coles draw.
3. **Layer 2.** About 85 phases narrate the match and are then forced to the Layer-1 scoreline (`homeGoals = targetHomeGoals` near line 697). Commentary can therefore disagree with the events a player just watched.
4. **Knockout.** If `isKnockout` and the score is level, a penalty shootout runs, then the winner’s goal count is incremented by 1 (`sim-engine.ts` lines 714–719). There is no extra time. The scoreline a player sees is not the shootout; it is 90 minutes plus one cosmetic goal.
5. **Two-legged ties.** `knockout.ts` `resolveTwoLeggedTie` uses aggregate, then **away goals**, then the second-leg home side. UEFA removed the away-goals rule from club competitions from 2021/22.
6. **Season.** `season.ts` sets `SEASON_LENGTH = 38` for every league. Home and away alternate by match index (`i % 2 === 0`), which is not a double round-robin. Historical challengers are cycled until 38 opponents exist (`opponent.ts` `generateHistoricalOpponents`). A 22-club Championship season therefore repeats opponents and does not produce a real table.
7. **Calibration.** `engine-calibration.json` contains an archive fit with `betaIntercept` of about −1.118. `aggregation-bridge.ts` rejects a fit unless `betaIntercept > -0.55`, so runtime uses hand-set `DEFAULT_BRIDGE_COEFFICIENTS`. The methodology panel still talks as if the archive fit is what the engine uses.
8. **Validation.** `packages/sports-db/data/sim-validation-report.json` records n=200, **RPS −0.0143**, Brier 0.685, accuracy 27.5%, against a cited benchmark of RPS 0.2063 and accuracy 52.4%. Ranked Probability Score cannot be negative. The hub displays the negative number as a validation result.

Season calibration tests that passed on the fixture pool reported, for an 86-OVR elite draft, about 85 points, 99 goals for, and 3.76 goals per game. Those tests use synthetic squads, not the full archive, and they do not check league tables, cups, or tournaments.

### 1.6 Competitions: planned versus built

| Competition the owner asked for | In the docs | In the code | Played |
| --- | --- | --- | --- |
| Domestic league season | 38-game season vs AI or a historical league-season | Always 38 games. Historical challenger catalog exists. No full table of every club. | Yes. Result looked like a season record (for example 31W 2D 5L, 95 points) with a fixture list. No league table. |
| Champions League | “4/8/16 bracket, seeded by squad rating” | `#/draftballer/ucl` builds at most one AI seed, auto-sims, labels the round Round of 16. | Yes. Screenshot shows “2 squads · single elimination”, Your XI 1–2 Seed 1, champion Seed 1. |
| Domestic cups (FA Cup, Copa del Rey, and others) | Not a first-class mode | No cup routes in `main.ts`. | No. |
| Euros | Not a route | No route. | No. |
| Copa América | Not a route | No route. | No. |
| AFCON | Not a route | No route. | No. |
| Gold Cup | Not a route | No route. | No. |
| World Cup | International draft scope exists; no tournament | National-team stats exist (`world-cup` rows). No World Cup competition route. | No. |
| Mini league | Round-robin with AI | Yes. 5 teams, 10 fixtures, a table. | Yes, including a run that included “Your XI”. Code also allows AI-only teams if no squad is saved, as long as at least 3 teams can be built. |
| Head-to-head | Instant match | Route `#/draftballer/h2h`. Not linked from the hub’s “All modes” list. Reachable from the draft-complete “Instant Match” button. | **Played** after a full-chunk wheel XI. Result: 2–0 vs Devid XI (64 OVR), 88–12%, xG 24.3–1.5, shots 45–4, chemistry 100–22. The same-tab reload kept this result. Share on this screen was not clicked. |
| Era Lab | Batch-test the XI across eras | Route exists. | **Completed** from an XI drafted in the same fresh browser on full chunks, squad rating 84. Era records updated, including 1990s 3-0-0 and 2020s 3-0-0. The pitch showed OVRs and no names. The screen also printed engine stability 98.22%, draft power 1,352 kW, latency 14ms, and win probability 100. See G29. |
| Share card | 1080×1350 share image | Documented. Season share downloads `draftballer-season.png` when `navigator.share` is absent. | **Completed.** Fresh browser drafted an XI on full chunks, simulated the season, and downloaded `draftballer-season.png`. Season result: 27W 4D 7L, 85 points, GD +39. |

There is no competition picker. After a draft, the player is offered a season, a mini league, or an instant match. The owner’s core request — draft, then choose the competition — is not the product that shipped.

### 1.7 Data sources and coverage

Measured from the committed data files and the season-stats manifest:

| Item | Count | Notes |
| --- | --- | --- |
| Extended players | 98,437 | `players-extended.json`. 520 have blank names. |
| Season-stat rows | 1,879,941 | 42 chunks, manifest `season-stats.manifest.json`. The monolith `season-stats.json` is gitignored. |
| Competitions | 1,644 | `competitions.json`. 1,627 are missing a country. Many ids are Transfermarkt codes (`tm-frc`, `tm-fac`, `tm-clq`). |
| Legend overrides | 385 | Manual OVRs. |
| Canonical continental rows | champions-league 17,144; europa-league 16,270 | 11,267 players have at least one of champions-league, europa-league, or conference-league. conference-league did not appear in the full scan of those three ids. |
| International rows in a 3-chunk sample | world-cup | National-team context exists. Other international tournaments are not cleanly separated in the sample. |

Documented sources, from the master plan, `KNOWN_SIMPLIFICATIONS.md`, and the ETL scripts:

- Curated quiz bank (small, hand-written).
- `datasets/football-datasets` / football-data style World Cup and league files, cloned at build time.
- Transfermarkt archive CSVs and an R2 CDN dump: profiles, performances, national performances, transfers, market values. `KNOWN_SIMPLIFICATIONS.md` says the archive is not on GitHub and a Netlify build clones and downloads it.
- EA FC 26 index (`ea-fc26-index.json`) and SoFIFA harvest scripts.
- openfootball-style and other public match files used in calibration (`cross-league-fixtures.json`, `team-season-records.json`).

The browser loads chunks from `/data/chunks/…` or from `VITE_SPORTS_DB_CDN`. Local dev and the live Vercel deploy both served the full chunk set. The API and the test runner do **not**: if `season-stats.json` is missing they fall back to `season-stats.fixture.json`, a 5-row fixture (`services/api/src/server.ts` `bootstrapSportsDb`, and the Vitest setup). The API log during this audit said it was using the fixture. So the playable browser game and the API/tests are not looking at the same database.

### 1.8 Screens and persistence

Hash routes in `main.ts`: hub, quiz, football-iq, goalkeeper, DraftBaller hub, architect, room, wheel, season, daily, h2h, mp-lobby, mp-room, ucl, import, sim-setup, era-lab, squad-builder, formation-canvas, auction, blind, mini-league, compare, mode-code.

The DraftBaller hub’s primary actions are Spin & Build, Daily Protocol, and Custom Engine. “All modes & tools” lists spins, bot drafts, multiplayer, squad builder, sim setup, era lab, compare, knockout cup, and mini league. It does **not** list the 38-game season or head-to-head. Those are reached after a draft.

Persistence:

- The drafted XI is stored in `sessionStorage` under `db_squad` (`draftballer-core/src/squad-session.ts`). A controlled same-tab reload does **not** clear it, once the XI has been saved. Completing the XI alone does not save it: `db_squad` was still null on the draft-complete screen. Clicking Instant Match wrote 11 players. After reload, the payload was identical and Head-to-Head still had the squad. A new tab still will not see `sessionStorage`.
- Trophies and some progress are in `localStorage`.
- Profiles, daily scores, and draft rooms are on the API when it is running. The static Vercel deploy serves the game and the data files. Multiplayer and server leaderboards need the API, which the static deploy does not replace.
- Share codes exist for squad import (`#/draftballer/import/...`).

### 1.9 Built versus only planned

**Built and playable:** SPORTVERSE hub, DraftBaller hub, data load, wheel draft, card inspect, XI completion, season simulation, mini-league table, UCL screen (as a stub), multiplayer lobby screen, live static deploy of the same hub.

**Played to an end screen on a fresh browser and the full chunks:** auction vs bot, blind vs bot, position-locked architect draft, daily challenge, Era Lab, and the season share download. **Opened and not completed:** snake vs bot, linear vs bot, and two-client multiplayer. Head-to-head and the featured All-Time, Premier League, and International wheel drafts were also completed in the follow-up playthrough. Squad builder, formation canvas, sim setup, and compare were outside this follow-up.

**Documented as done, but not actually a competition:** Champions League, “any league”, realistic historical seasons.

**Not built:** domestic cups, Euros, Copa América, AFCON, Gold Cup, World Cup tournament play, a competition picker, extra time, current UEFA knockout rules, real league sizes, server-verified scores, licensed data.

**Quiz and skill games:** present as a separate product inside the same app. They are out of scope for the football draft upgrade except where they share data, XP, and the load path.


### 1.10 The original vision in the Claude chats

Tope shared four Claude chats that informed the original build, and highlighted two axes: any era for the game rules and environment, and any version of the player (International or Club version). The chats are source material. Their recovered text and files are saved under `original-chats/`.

What was recovered:

- Chat 1 (1 July 2026), “Football draft game architecture and design specification”: Tope’s brief and Claude’s summary of a “DraftLegend FC” design and technical spec. The presented file `football-draft-game-GDD.md` is not included in the public share. The full DraftLegend FC document was later found pasted into the local “Repo bug analysis” session (§1.16).
- Chat 2 (1–3 July 2026), same title: the conversation text, plus two attached files recovered from the public snapshot: `DRAFTBALLER-design-bible.md` and `DRAFTBALLER-simulation-engine-v2.md`.
- Chat 3 (20 July 2026), “Faceless player cards for draft games”: the conversation, and the source of the first card-concept widget. The second widget timed out in the chat itself.
- Chat 4 (26 July 2026), “EA Sports viral football draft game development plan”: the conversation, and the attached `DRAFTBALLER_GameDesignDoc.md`, recovered from the file-creation step.

Tope’s opening brief, in chats 1 and 2, asks for a football draft web game with multiple modes: single league, any league, single year, decade, all-time, a club version that dynamically rates a player from club performance only, and an international version that dynamically rates a player from national-team performance only. Combinations of these modes should be made intelligently by the game, and the user can change them manually. The brief also asks for UI/UX, game content, accurate dynamically assigned ratings for every player in every mode or combination, and graphics.

The design bible turns that brief into four filter axes plus a rating lens, and says the named modes are presets over one filter system:

| Axis | What it controls | Examples in the bible |
| --- | --- | --- |
| Era filter | Which time window of a player’s career counts | Single year, decade, all-time, custom range |
| Competition scope | Which competitions feed the pool and ratings | Single league, any league, continental only, international only, custom league set |
| Rating lens | Which part of a player’s record calculates the rating | Club-only, international-only, blended, best-context |
| Eligibility | Who is draftable | Nationality, position, age at the time, minimum appearances, legends only, active players only |

Club Version is the club-only lens on top of any era and competition combination. Every stat, award and performance used in the rating comes only from club competitions: domestic league, domestic cups and continental club competitions. International caps, goals and tournaments are excluded from the number, though they can still appear on the card as flavour. International Version is the international-only lens: only national-team appearances, goals, assists and tournament performance feed the rating, with friendlies weighted lowest. The bible says this reshuffles the tier list: a legendary club player with a poor international record drops, and a World Cup talisman with a modest club career rises.

The hybrid Draft Architect exposes every axis. If the user does not set the lens, the bible’s intelligent default depends on competition scope: domestic leagues only lean 85% club and 15% international; international competitions only use 100% international; both together use a genuine blend. The user can override the blend with a slider, and ratings recompute live.

The later GDD keeps a four-axis system, but names the lens differently: peak-season form, career total output, potential/age-curve projection, and an “eye test”. It argues that combinations of the axes produce many draft formats from one database. That is a later variation, not a replacement of Tope’s club/international request.

Other original design points from the recovered chats:

- Ratings are derived, explainable, era-normalised, and carry a confidence score. Sparse historical data uses an archetype fallback and an “Estimated” badge, so early legends stay draftable.
- League strength is an evidence-based, time-varying index applied as a bounded bridge, skipped in single-league mode, with an optional raw-dominance view.
- Draft formats in the bible: snake, auction, linear, blind/simultaneous, and position-locked. Squads can include a bench. Multi-position eligibility is allowed, with a natural-position bonus and an out-of-position penalty applied in simulation, not in the draft-pool rating.
- Post-draft play in the bible: head-to-head, a 4/8/16 bracket, a season league, and leaderboards. The GDD adds Quick Draft, a longer season mode, head-to-head from a shared pool, a multi-user bracket, and a daily challenge.
- Visual direction: a dark, floodlit look, rarity shown through card frames, and shareable result images. Chat 3 proposes faceless cards: silhouette and pose, attribute radar, positional heatmap, jersey-back art, procedural patterns, almanac stat blocks, and rarity in the frame rather than a photo.
- The GDD’s solo re-scope says to cut real-time PvP first, ship one rating lens for a first version, and start from one well-documented competition or era. That is a build-order suggestion, not a decision to drop the axes.

### 1.11 Axis: any era for the game rules and environment

This axis is the era in which the competition is played. It is not the era filter on the draft pool.

The simulation-engine addendum splits two variables. Draft era decides who is eligible and how base ratings are computed. Simulation era context decides the conditions of the match: how physical, fast, technical and permissively officiated the football is. A squad drafted from modern technical players can be simulated in a tougher historical context without changing its draft-pool rating.

An era profile has five dimensions: physicality intensity, tackling leniency, pitch and ball quality, tactical sophistication, and tempo. The addendum gives reference profiles from the 1950s–60s through the 2020s, and allows competition-level overrides, for example a more tactical 1980s Serie A than the 1980s English First Division.

The fit model adds durability and a technical reliance index. A physicality fit term is symmetric: technical squads are penalised in tough eras, and gritty squads are penalised in a hyper-technical modern context. A technical ceiling dampener limits fine technique when pitch and ball quality are poor. Low tactical sophistication increases chaos. Fatigue and attrition depend on tackling leniency and durability, so bench depth matters. Weather, home advantage, era-based cards, momentum, and tactical identity are further layers. A Fit Report explains each player’s base rating against effective match performance.

The selector offers matching the higher-drafted squad’s era, a modern neutral profile, a custom decade, or a historical match recreation. Both squads play under the same era profile. Era Lab batch-simulates one squad across the reference eras. A toggle offers Realistic Era Simulation, default on, or Prime Powers Mode, which uses base ratings with no era-fit penalty and no fatigue.

Era-specific competition rules are the other half of this axis. The plan already versions competition formats by edition, including era-correct away goals. The rules of the edition being played, such as substitutions, extra time, and tie-breaks, belong with the environment of that edition. The current plan treats historical rules mainly as format files, and does not make the played era’s environment a core simulation input.

### 1.12 Axis: club version and international version

The player-version axis decides whether a drafted player is rated from club football, international football, a blend, or the better of the two. It changes the rating, and it should change what the card explains.

In the current game, International Version is a preset, but the completed run used a club wheel and club players (G18). International coverage in the sample is dominated by World Cup rows, and Euros, Copa, AFCON and Gold Cup are not clean scopes (D6). The plan records those findings, but it does not treat club versus international as a core rating and data axis for every mode.

### 1.13 What the plan missed or underplayed

- The played era’s rules and environment are underplayed. Era appears mainly as a draft-pool filter, and Era Lab is recorded as a screen with unauditable figures (G29), not as the era-context system.
- Club version and international version are underplayed as rating lenses. International Version does not currently behave as a national-team version.
- The intelligent default blend, the manual override slider, and best-context were approved on 29 December 2026 and are now in Milestone 2.
- Explainable ratings, confidence badges, and the separation between draft-pool rating and in-match effective performance are original requirements that the validation and chemistry findings touch, but not as this two-axis design.
- Faceless cards from chat 3 were approved on 29 December 2026 as the baseline for Milestone 2; real photos are being explored separately.

### 1.14 Approved features from the chats

Tope approved all six on 29 December 2026. The acceptance checks are in the milestones named below.

1. **Approved — Milestone 3.** Fit Report after each match, showing base rating against effective performance in that era’s conditions.
2. **Approved — Milestone 3.** Prime Powers Mode as an explicit opt-out from era fit and fatigue, beside Realistic Era Simulation.
3. **Approved — Milestone 4.** Historical Match Recreation, which loads the era profile of a real fixture.
4. **Approved — Milestone 2.** Intelligent default blend by competition scope, with a manual club-to-international slider and a best-context lens.
5. **Approved — Milestone 2.** Faceless card system from chat 3, with rarity in the frame. Faceless cards are the baseline; real photos are being explored separately.
6. **Approved — Milestone 8.** Share card that includes a percentile against other drafts, as the GDD proposes for the daily challenge.

### 1.15 Approved fresh ideas inspired by the chats

Tope approved all six on 29 December 2026. The acceptance checks are in the milestones named below.

1. **Approved — Milestone 3.** Show the played edition’s rule card and environment card together before kick-off, so the player can see both the rules and the conditions.
2. **Approved — Milestone 2.** Default the player version from the competition being played: club version for club competitions, international version for national-team tournaments, with a manual override.
3. **Approved — Milestone 4.** Let Era Lab compare the same squad across editions of one competition, not only across decades.
4. **Approved — Milestone 3.** Record which lens produced each rating on the share card, so a club-version XI and an international-version XI are not compared as if they used the same rating.
5. **Approved — Milestone 7.** Use nation links from the approved club-loyalty system as the visible chemistry for international-version squads, without changing the approved loyalty rules.
6. **Approved — Milestone 2.** Mark low-confidence international ratings separately from low-confidence club ratings, because the free sources cover those records unevenly.


---

### 1.16 Local Grok Build sessions, overhaul plan, and UI mockups

Two local Grok Build sessions from 20–27 July 2026, an uploaded overhaul plan, and local-only UI mockups were read as source material. Readable extracts are in `local/extracted/`. The local repo is on the same commit, `a5766b5`, as GitHub.

**Missing Claude documents.** The “Repo bug analysis” session contains the original documents Tope pasted on 20 July. Recovered in full and saved under `local/recovered-docs/`:

- DraftLegend FC, Full Game Design Document and Technical Architecture. This is the missing `football-draft-game-GDD.md` content.
- Formation System v1, the formation addendum.
- Rating Engine v3, benchmarked against EA Sports FC, the EA ratings addendum.
- League Strength Index v1.
- Statistical Rigor Standard and LSI v2.
- Real-World Grounded Engine v4, which rebuilds the rating and simulation engines on possession-value and Dixon–Coles methods.

The design bible and Simulation Engine v2 are also in that paste, and match the copies recovered earlier apart from spacing.

**What DraftLegend FC adds.** It describes the modes as two independent axes. Axis A, the pool filter, is time and competition scope: single league, any league, single year, decade, all-time, custom range. Axis B, the valuation filter, is rating context: Club Version, International Version, and Combined as the default. Every draft is a pair of those two, and the game suggests a rating context for the chosen time scope while the user can override it. Its core hook is that a player’s rating changes with context, for example 1970 World Cup Pelé versus Santos-career Pelé versus Brazil-only Pelé. This matches the two axes Tope highlighted.

**What the formation addendum adds.** Formation shape becomes a simulation input. A canonical library runs from the 2-3-5 Pyramid and W-M to modern shapes, each tagged by era. A 3×3 zone grid drives formation-versus-formation overloads. An optional era-authentic formation filter can surface era-typical shapes without restricting the pick. One formation change per half is allowed, with a short reorganization penalty.

**“Repo bug analysis”, 20 July.** Tope asked for a bug scan, then a production-ready clone, then a plan to make DraftBaller the best game of its kind, using 38-0.app as inspiration. He reported that drafting was broken, ratings were unsatisfactory, available players were largely unknown, and the same pool kept repeating. He then said he did not want a 38-0 clone and wanted the original idea kept, and pasted the original documents.

The session’s bug audit listed routing failures for auction, blind, mini-league and linear, a hub daily button that opened a quiz, inconsistent API defaults, and multiplayer seat and disconnect bugs. The session reported those fixed, with 104 sportverse tests passing. It also added `season-stats.fixture.json` as the fallback when the full stats file is absent. The current audit still finds that fallback in use by the API and tests.

The overhaul plan traced Tope’s complaints to deterministic OVR-sorted pools, no fame weighting across about 98,000 players, attributes fabricated from goals, assists and minutes, and weak position enforcement. It planned a fame index from market values, a club-season wheel, ratings v5, and a season payoff. The session then wrote an identity-merge plan that kept the original engine, rejected re-platforming, and named “draft era is not simulation era” as the flagship difference. It also said fame may affect visibility in pools, never OVR.

**“Wheel pick + keepie loader”, 20–27 July.** This session implemented the identity merge and then a long run of fixes from Tope’s testing:

- Junk club “ZB Home”, and a demand that the wheel use recognizable clubs and only players from the selected club.
- `tm-` codes shown instead of names, a respin repeating Udinese 18/19, wrong positions offered, and no visible wheel spin.
- A club-season with no player for the needed position forcing a finite respin.
- Ratings repeatedly judged too low, including Oblak around 82 and Miranda around 75. Legend anchors were expanded, and EA FC 26 and SoFIFA data were brought in. Those sources are the ones the current plan says not to ship publicly (D2).
- The International–Club slider did not change ratings. It was fixed so the blended lens interpolates, then, after Tope agreed, club-only and international-only were set to ignore the slider.
- Too many draws, including 4W 29D 5L, and a season that appeared all at once instead of game by game.
- Tope restated that the era feature is a key differentiator, and that a drafted team should be playable against any historical league and season, not synthetic opponents such as “Solomon XI”. The session reported historical challengers and cross-era match intelligence shipped.
- Draft flow Tope specified: spin, get a club and year, see the full squad, choose the position, and grey out only players whose playable positions are already filled. He also asked to move a picked player to another position that player can play.
- The Stitch mockups were used for a UI revamp, with the no-image decision kept and image slots filled with data. Tope asked for the `pro_animated` versions, a dark window, readable text, the keepie-uppie loader on loading screens, and a two-step card flip: first tap shows details, a button confirms the pick.
- Later work compared the July GDD, added daily beat-percentage and share cards, and fixed face stats that stayed low when the final OVR was raised by an anchor. The current commit message is about keeping face stats aligned with final OVR.

Several July complaints are still present in the current audit: International Version behaves as a club wheel (G18), ratings bunch (G11), loose position fit (G20), and the sci-fi visual language (U5). No new finding ID is added, because the July issues are either already covered or were reported fixed in those sessions and were not re-verified here.

**Mockups.** `stitch_elite_gridiron_draft_engine/` holds screen mockups for the hub, draft selection, wheel, auction, blind, build-your-own, daily challenge, era lab, knockout cup, multiplayer lobby, season results and tactical pitch, usually in base, pro and pro-animated versions, plus `elite_draft/DESIGN.md`. The design system is dark charcoal with pitch green, Geist type, and glass panels. The hub mockup uses labels such as “INITIALIZE ARENA” and “COMMAND CENTER”. The wheel mockup shows club names without seasons. The knockout mockup is a bracket with a credits pool. The season-results mockup shows 13W 19D 6L, the same draw-heavy pattern Tope complained about. These are design references, not evidence of working features.

**Other local-only files.** `sportverse/FC26_20250921.csv`, the StatsBomb/FBref harvest under `scripts/sportverse/data/raw/open-football`, and `club-season-rosters.json` are local only. The first two come from sources the data plan says to avoid for a public build. The roster file is the club-season squad artifact built in July.

**Ideas from these sessions, with approvals of 29 December 2026.**

1. **Approved — Milestone 2.** The draft flow Tope specified in July: the user spins and sees every player in that team and season, all selectable at the start. As the draft progresses, grey out only players who can play none of the remaining open positions. A picked player can be moved manually to another position that player can play.
2. **Approved — Milestone 2.** Two-step pick: first tap flips to the detailed card, and a separate button confirms.
3. **Approved — Milestone 3.** A season played game by game, rather than shown all at once.
4. **Proposal awaiting Tope’s approval.** Era-tagged formation suggestions from the formation addendum, as information only.
5. **Approved — Milestone 2 and later screens.** Use the Stitch mockups as the visual reference, while replacing sci-fi labels with football wording.

## 2. Everything broken or weak

Severity: **Critical** means the product claim is false, the result is untrustworthy, or the data cannot legally ship. **High** means a main flow is wrong or unusable. **Medium** means the game works but feels broken, unfair, or unfinished. **Low** means polish, debt, or a risk that is real but not blocking a private prototype.

Evidence labels: **Observed** means seen by installing, testing, running, or playing. **Code** means found by reading source, data, or docs. Some findings are both.

### 2.1 How the app was run

- Root `npm install`, then `sportverse` dependencies. Node on the audit machine: v22.24.0.
- `npm test` in `sportverse`: **57 files, 55 passed, 2 failed; 301 tests, 299 passed, 2 failed; about 40 seconds.** Failures: `pool-positions.test.ts` (GK pool expected >1000, got 26) and `spin-wheel.test.ts` (FB-filtered segments length 0). Both tests load the 5-row fixture because `season-stats.json` is absent. **Observed.**
- Vite served at `http://127.0.0.1:5174` (HTTP 200). API served at port 8792 (`/health` HTTP 200) on fixture season stats. **Observed.**
- Main flows played in a browser locally, plus a load of the live Vercel DraftBaller hub. **Observed.**
- Follow-up on featured drafts, reload, and Head-to-Head, same local servers. Browser drafts used the full chunk set (`season-stats.manifest.json`: 42 chunks, 1,879,941 rows). The local API still answered `/api/sports/pool-counts` with `seasonStatRows: 0` and `draftPlayers: 0`, and its log previously said it was using `season-stats.fixture.json`. Featured wheel drafts, the reload check, and the Head-to-Head result used the full browser data. **Observed.**
- Follow-up on the remaining modes. Each remaining mode ran in its own fresh Chrome process, opened directly at its route, with an outer `timeout` of 120 seconds. Browser drafts used the full chunk set. `season-stats.json` is still absent, so the API booted on `season-stats.fixture.json`. Building the monolith was not quick and would have written a large file into the repo, so API-backed steps used fixture data: daily submit, and the multiplayer REST probe. The API log said `Using season-stats.fixture.json`. **Observed.**
- `npm audit` in `sportverse`: **28 vulnerabilities — 4 critical, 11 high, 12 moderate, 1 low.** **Observed.**
- Git history and the listed planning documents were read. **Code.**

### 2.2 Gameplay and competition logic

| ID | Severity | Evidence | Finding | Where |
| --- | --- | --- | --- | --- |
| G1 | Critical | Observed + Code | The Champions League mode is not a Champions League. The UCL view takes `buildDraftPool(mode).slice(0, 16)`, which can fill only one 11-player seed, then prepends the user’s XI and auto-simulates. The screen says “2 squads · single elimination” and labels the only match “R16”. The continental pool itself is large (11,267 players), so the empty bracket is this slice, not a missing dataset. | `apps/web/src/views/draftballer-ucl.ts` lines 183–226; screenshot `ucl.png` |
| G2 | Critical | Code | No routes exist for domestic cups, Euros, Copa América, AFCON, Gold Cup, or the World Cup. The owner’s competition list is unimplemented. | `apps/web/src/main.ts` |
| G3 | Critical | Code + Observed | Every “league season” is 38 games, including a Championship 10/11 challenger with 22 clubs. Opponents are cycled. Home/away is `i % 2`, not a double round-robin. There is no full table, so the player cannot see a title race. | `match-sim/src/season.ts`; `match-sim/src/opponent.ts`; season playtest |
| G4 | High | Code | Knockout draws add one goal after penalties and never play extra time. Two-legged ties still use the away-goals rule. Single-leg draws are resolved by `homeGoals >= awayGoals` after the sim, which makes the home side win a “draw” if the penalty path did not already separate them. Round names are hardcoded and start at “Round of 16” even for a 2-team bracket. | `match-sim/src/knockout.ts`; `sim-engine.ts` lines 714–719 |
| G5 | High | Code + Observed | The season result pitch places `saved.players[i]` on formation slot `i`. Saved players follow pick order, not slot order. The result pitch labels were unreadable in the screenshot (light text on a light pitch), so the wrong-slot names were seen in the playtest and the indexing bug is confirmed in code. | `draftballer-season.ts` `renderSeasonPitchPanel`; `squad-session.ts` |
| G6 | High | Observed | A completed XI of rating 85 produced 95 points and 31 wins. A second run produced 72 points. The pre-season call and the result are shown, but there is no opponent quality curve the player can inspect, and a centre-back (Toni Leistner) was credited with 16 goals as MVP. Goal attribution is not believable. | Season playtest; fixture screenshot notes |
| G7 | High | Observed | Match summaries contradict the score. Examples from the fixture list: a 1–3 loss described as “evenly contested”; a win described as “the opposition controlled the opening period (66% possession)”; possession figures of 74% attached to results they do not explain. | Season fixture list |
| G8 | Medium | Code | Mini league builds AI teams from the top of the draft pool even when the user has no squad, and only stops if fewer than 3 teams exist. A fresh visit can simulate a league the user never entered. | `draftballer-mini-league.ts` lines 64–118 |
| G9 | Medium | Observed + Code | Multiplayer lobby copy is static: “RESULT_SET: 2_ACTIVE”, and room creation always sends `drafters: 2`. The lobby can say API ON while the public deploy has no draft server. | `draftballer-mp-lobby.ts` |
| G10 | Medium | Observed | Hub “All modes” omits Season and Head-to-Head. A player who leaves the draft-complete screen has no obvious way back to those modes. | `draftballer-hub.ts` |
| G11 | Medium | Observed | Ratings bunch. On the Stuttgart spin, most of the visible squad sat on 82, with a few 87–91 outliers. A completed XI averaged 85 while several starters were 82. The draft does not create enough separation for picks to feel decisive. | Wheel and XI screenshots |
| G12 | Medium | Observed | Inspect cards showed weak foot and skill moves at 5 stars for Manuel Neuer, and the UI itself calls some traits estimates. Estimated traits presented as five stars teach the player the wrong thing. | Card inspect screenshot |
| G13 | Medium | Code + Observed | Display chemistry of 100 does not change the scoreline model. The number overclaims. | `chemistry-brief.ts`; draft-complete screenshot |
| G14 | Medium | Code + Observed | Bot personalities do not change draft behaviour. `BOT_PERSONALITIES` and `botBanterLine` are defined in `bot-banter.ts` and imported by no view. Snake and linear call `botAutoPickFromPool(..., mode.difficulty ?? "normal", seed)`. The snake screen that rendered showed no personality name or picker. | `packages/draftballer-core/src/bot-banter.ts`; `apps/web/src/views/draftballer-room.ts` line 40; snake probe |
| G15 | Medium | Code | Continental filter only accepts `champions-league`, `europa-league`, and `conference-league`. Thousands of Transfermarkt continental rows (`tm-clq`, `tm-uefa`, and others) are invisible to that mode. Conference League has no canonical rows in the scan. | `competition-ids.ts`; season-stat scan |
| G16 | High | Observed + Code | Opening Snake or Linear with no `db_mode` titles the room “UNDEFINED · SNAKE DRAFT” or “UNDEFINED · LINEAR DRAFT”. Every visible card shows `NaN` for OVR and `WFNaN`. The console reports SVG polygon points of `NaN`. The room fallback is `{ id: "all-time-any", positionLocked: true }` and has no `title`, `ratingLens`, or `blendFactor`. `lensBlend` returns early only for `club_only`, `international_only`, and `best_context`. An undefined lens falls through to `Math.min(1, blend)`, and `blend` is undefined, so the blend is `NaN`. `clamp` uses `Math.round`, `Math.min`, and `Math.max`, which leave `NaN` as `NaN`. Face attributes are then rescaled to that OVR, so the radar and the weak-foot estimate are also `NaN`. Auction and blind do not use this fallback: both call `PRESET_MODES[0]`, which is the real All-Time preset. A linear room given that preset showed real OVRs. | `draftballer-room.ts` lines 27–28; `lens-blend.ts` lines 8–25; `compute.ts` lines 32–34 and 305; `player-card.ts`; Linear room screenshot showing NaN ratings |
| G18 | High | Observed | International Version is a club wheel. The completed run’s wheel listed FC Nantes, Birmingham City, Watford, Borussia Mönchengladbach, Lille, and other clubs. The instructions said “Spin for a club / year”. The finished XI was club players, rated 82, including İlkay Gündoğan at 67. Full browser chunks. | `#/draftballer/mode/international`; International Version completed XI screenshot |
| G19 | High | Observed | The draft-complete pitch does not keep card positions. Premier League XI cards: Jelavić ST, Sterling W, Gerrard CM, Tarkowski CB, Stack GK, Duffy CB, Touré CM, Shaw FB, Robinho W, Baines FB, Young CM. The pitch showed Sterling and Robinho on the wings, Jelavić at ST on the card row but Gerrard in the ST slot, and Touré at CM. International pitch put Gündoğan, a CM, in the ST slot. Full browser chunks. | Premier League completed XI screenshot; International Version completed XI screenshot |
| G20 | Medium | Observed | Wheel position fit is loose. A completed All-Time XI placed Callum Wilson, whose card role was not a full-back, in an FB slot. The same run placed several WF5 cards. Full browser chunks. | Wheel draft log; Completed wheel draft screenshot |
| G21 | Medium | Observed + Code | Snake pick equity is shown as “You 413.6 · Bot 473.6”. `snakeSeatEquity` sums `100 * e^(-0.045k)` over that seat’s picks and returns the raw sum. The room prints that sum as equity. It is not a share, a percentage, or a rating. | `draft-equity.ts` lines 10–31; `draftballer-room.ts` lines 104–114; snake probe |
| G22 | Medium | Observed | Head-to-Head can be played from a saved full-chunk XI, and the scoreline is not a credible match. The played result was 2–0, with 88–12% win chance, xG 24.3–1.5, and 45–4 shots, against a generated “Devid XI” rated 64. Chemistry was shown as 100–22. | Reload and Head-to-Head screenshot |
| G23 | High | Observed + Code | Snake and linear freeze on the first legal pick. The card click calls `makePick`, then `botPick()`, then `draw()`, all on the main thread. `botAutoPickFromPool` scores every eligible remaining player. For each candidate, `valueOverReplacement` filters the entire pool again. With no `competitionScope`, `buildFilteredPoolInputs` does not filter, so the fallback room rates and then searches the full player list. The page stayed readable until the pick. After the pick, reads and screenshots timed out. This happened with NaN cards and again with real OVRs, so the NaN rating is not the freeze. Neither draft advanced past pick 1. The initial room open also blocks the main thread for tens of seconds while `buildDraftPool` rates that unfiltered list. | `draftballer-room.ts` lines 29 and 168–175; `bot-drafter.ts` lines 22–28, 62–71, and 81–101; `mode-filters.ts` lines 53–58; Linear room screenshot with real OVRs |
| G24 | High | Observed | Auction vs bot completed, and the winning XI is not a football team. Both sides were rated 95. The user’s eleven were Pelé ST, Maradona AM, Eusébio ST, Garrincha W, Cristiano Ronaldo ST, Maldini FB, Gerd Müller ST, Platini AM, Alex AM, Yoshihiro Shoji CM, and Ronaldinho W. There is no goalkeeper and no centre-back. Full browser chunks. Direct open used the All-Time preset, so the ratings were real numbers. | Completed auction screenshot; `draftballer-auction.ts` `loadMode` |
| G25 | High | Observed + Code | Blind vs bot completed, both sides rated 95, and the position rules do not hold. Round 1 was labelled “PHASE 01: GOALKEEPER SELECTION” / “Choose your Goalkeeper”, and the revealed card was Lionel Messi, position W. `phaseHeader` only cycles the label. It does not filter the offer. The finished XI contains two goalkeepers, Alisson and Lev Yashin, plus Maldini, Cruyff, Platini, Shoji, Jonas, Maradona, Di Stéfano, Garrincha, and Messi. Full browser chunks. | `draftballer-blind.ts` lines 29–52; Completed blind draft screenshot |
| G26 | Medium | Observed | Position-locked completed an XI rated 83, and the lock was not shown rejecting anyone. The first board had 30 enabled cards and 0 disabled. The pick list included “80 CM Playmaker” with no player name. The other ten names filled a 4-3-3 by the labels recorded: GK, ST, two FB, two CB, two W, three CM. Full browser chunks. | Position-locked play log |
| G27 | Medium | Observed | Daily challenge completed on full browser chunks as International Version for 2026-12-29, XI rated 83, including Willy Caballero and Nico Williams. Submit talked to the fixture API and returned rank #2. The board then showed two Guest rows, both 83. The score is still the client’s number. | Daily play log; `services/api/data/daily-leaderboard.json` written by that submit |
| G28 | High | Observed + Code | Multiplayer cannot start from the lobby. Quick Match redraws “Creating room…” and shows the CREATING overlay, then stays there. No `db_mp_code` is stored, and the guest page is never opened on a real room. The browser reports a WebSocket handshake 404 for `/ws/draft`. `startServer` creates an `HttpServer`, passes it to `serve`, then calls `attachDraftSocket` on that server. The installed `@hono/node-server` `serve` ignores `options.server` and listens on a new server from `createAdaptorServer`. Socket.IO is attached to the server that is not listening. `GET /ws/draft/?EIO=4&transport=polling` returns Hono’s `404 Not Found`. `socketCreateRoom` waits for an ack and has no timeout, so the REST fallback in `createRoom` never runs. `POST /api/draft/rooms` itself works and, on this API, returned `poolCount: 5` from the fixture. `socketJoinRoom` has the same missing timeout, so a room opened by code would also wait on the dead socket before REST. | `server.ts` lines 467–474; `@hono/node-server` `serve`; `ws.ts` line 83; `draft-socket.ts` lines 12–20; `draftballer-mp-lobby.ts` lines 171–191; Multiplayer Quick Match CREATING overlay screenshot |
| G29 | Medium | Observed | Era Lab runs from a saved full-chunk XI and updates era records. The pitch shows OVRs without player names. The same screen prints engine stability 98.22%, draft power 1,352 kW, latency 14ms, and win probability 100. Those figures are not a match result the player can audit. | Era Lab screenshot |
| G30 | Low | Observed | Season share works when `navigator.share` is absent: the season screen downloaded `draftballer-season.png` after a 27W 4D 7L, 85-point season drafted on full chunks. | Share play log; Season share screenshot |

### 2.3 Simulation realism and validation

| ID | Severity | Evidence | Finding | Where |
| --- | --- | --- | --- | --- |
| S1 | Critical | Observed + Code | The hub says the engine is validated and prints RPS **−0.0143** and accuracy **27.5%**. RPS cannot be negative. Accuracy is far below the benchmark the same panel cites (52.4%). The live deploy shows the same numbers. | `sim-validation-report.json`; `draftballer-hub.ts`; hub screenshots, including the live deploy |
| S2 | High | Code | The archive calibration is rejected at runtime because `betaIntercept` (−1.118) fails the health check (`> -0.55`). The game runs on fallback coefficients while the docs say the bridge was archive-fitted. | `aggregation-bridge.ts`; `engine-calibration.json` |
| S3 | High | Code | Draw-break can overwrite a Dixon–Coles sample and force a winner. Layer 2 then narrates a story that must end on that score. The model is tuned, not measured. | `sim-engine.ts` |
| S4 | High | Code | Penalty wins change the score by +1. Extra time does not exist. Tournament results cannot match real rules. | `sim-engine.ts` |
| S5 | Medium | Observed | Season goal totals and win rates can look plausible in isolation (the calibration test’s 86-OVR side scored about 99). Plausible aggregates are not the same as a believable match, a believable scorer, or a believable table. | Test output; playtest |
| S6 | Medium | Code | `KNOWN_SIMPLIFICATIONS.md` is honest that true xT/VAEP is absent and that cross-era dream matches have no ground truth. The hub badge is not honest about the holdout result. | `KNOWN_SIMPLIFICATIONS.md`; hub |

### 2.4 Data quality, coverage, and licensing

| ID | Severity | Evidence | Finding | Where |
| --- | --- | --- | --- | --- |
| D1 | Critical | Code | The player pool and season stats are built from Transfermarkt archive and CDN data. Transfermarkt’s Terms of Use §11.1, fetched 29 Dec 2026, forbid bots, spiders, screen scraping, and other automated copying, and forbid using the content to train AI. A public game built on that archive is a licensing problem, not a data-cleaning problem. | Transfermarkt terms; `KNOWN_SIMPLIFICATIONS.md`; ETL scripts |
| D2 | Critical | Code | EA FC 26 weights and the EA index, plus SoFIFA harvest scripts, copy a commercial ratings product. Those ratings and the SoFIFA site data are not a free dataset. | `ea-ratings.ts`; `scripts/scrapers/*`; `ea-fc26-index.json` |
| D3 | High | Code | 520 of 98,437 players have blank names. 1,627 of 1,644 competitions have no country. Youth and reserve competitions sit beside senior leagues. Legend ids include placeholders such as `not-applicable-eusebio`. | Data files |
| D4 | High | Observed + Code | Tests and the API silently use a 5-row fixture when the monolith is missing. The browser uses the 42 chunks. A green local API is not evidence that ratings work. | Vitest output; API bootstrap |
| D5 | High | Observed + Code | After the full database loads, the hub still shows Draft Pool **0** and Stat Rows **0**. `poolCounts()` spreads `extCounts`, which is snapshotted at module import, before the async load. The live hub shows the same zeros. | `sports-db/src/index.ts` lines 163 and 247–257; hub screenshots |
| D6 | Medium | Code | International coverage in the sample is dominated by `world-cup`. Euros, Copa, AFCON, and Gold Cup are not clean competition scopes a tournament mode could filter on. | Season-stat sample |
| D7 | Medium | Code | `season-stats.json` is about 287–335 MB and gitignored. Deploys depend on a long ETL or on prebuilt chunks. A failed ETL can ship a game whose tests never saw the real pool. | `KNOWN_SIMPLIFICATIONS.md`; deploy docs |
| D8 | Medium | Code | StatsBomb Open Data is research-only and cannot be the commercial event source. It is not the current pipeline, but it is not a free upgrade path either. | StatsBomb user agreement |

### 2.5 UI, UX, and mobile

| ID | Severity | Evidence | Finding | Where |
| --- | --- | --- | --- | --- |
| U1 | High | Observed | Season result pitch names are effectively unreadable: light labels on a light pitch. The one screen that should show “this is my team” fails. | `season.png` context; season pitch screenshot |
| U2 | High | Observed | At 390px the wheel overflows. Rotated club labels are tiny. The draft, which is the whole game, is the worst mobile screen. | Mobile wheel playtest |
| U3 | High | Observed | Card inspect confirm control has very low contrast. A player can miss the action that commits the pick. | Inspect screenshot |
| U4 | Medium | Observed | Database load took on the order of 13 seconds locally and about 20 seconds on the live site, with a keepie-uppie loader. That is a long wait before the first spin. | Playtest |
| U5 | Medium | Observed | The visual system is a dark terminal with neon green, scanlines, and labels such as “INITIALIZE ARENA”, “RESULT_SET: 2_ACTIVE”, and “COMMAND CENTER”. It reads as a sci-fi dashboard, not a football game. Comparable games win by being immediate and football-shaped. | Hub, lobby, wheel screenshots |
| U6 | Medium | Observed | Hub and live hub show the same broken trust panel. Mobile hub is usable; the false numbers are still the first “facts” on the page. | Mobile and live screenshots |
| U7 | Medium | Observed + Code | Respin is rendered, but only when the board has zero eligible cards and `rerollsLeft > 0`, or when the spin fallback is `respin_free`. A fresh full-chunk wheel draft completed an XI rated 87 and never rendered `#respin-empty`. Every recorded board still had selectable cards, including boards with disabled cards. `useReroll` does decrement `rerollsLeft` in code, and the button click calls it. The decrement was not observed in the UI, because the button never appeared. Normal spins call `spinToPlayableSegment`, which retries other slices without spending a reroll. | `draftballer-wheel.ts` lines 120–123, 584–586, and 796–798; `spin-wheel.ts` lines 513–558; follow-up respin play |
| U8 | Low | Observed | The console 404 is `http://127.0.0.1:5174/favicon.ico`. The browser requested it on hub load. `apps/web/index.html` has no favicon link. A direct request returns HTTP 404. | Hub load console; `apps/web/index.html` |
| U9 | Medium | Code | Views build HTML strings and assign `innerHTML`. Besides the XSS issue in §2.9, this makes accessibility, focus, and incremental updates hard. There is no component model. | `apps/web/src/views/*` |

### 2.6 Performance

| ID | Severity | Evidence | Finding | Where |
| --- | --- | --- | --- | --- |
| P1 | High | Observed | First DraftBaller load fetches and parses the chunked archive before the hub is useful. Tens of seconds on a warm audit machine is too slow for a casual game. | Playtest |
| P2 | Medium | Code | `buildDraftPool` rates the filtered pool. The continental pool is over 11,000 players. The UCL screen calls this on render, then throws almost all of it away with `slice(0, 16)`. | `draftballer-ucl.ts`; `pool.ts` |
| P5 | High | Observed + Code | A room with no competition scope rates the full player list on the main thread before the first card is readable, then freezes again on the bot reply. See G23. Auction and blind also call `buildDraftPool` on render, and those pages did become usable on the full chunks. The room path is the one that then searches that whole list on every bot pick. | `draftballer-room.ts`; `pool.ts`; `bot-drafter.ts` |
| P3 | Medium | Code | Search builds an in-memory index over the extended player list. Acceptable for a prototype; it will not stay acceptable if the client keeps downloading the full archive. | `extended.ts` |
| P4 | Low | Code | Vitest setup alone took about 84 seconds in the re-run, mostly loading fixtures and modules. The suite is not a fast feedback loop. | Test run |

### 2.7 Architecture

| ID | Severity | Evidence | Finding | Where |
| --- | --- | --- | --- | --- |
| A1 | High | Code | The game is a hash-routed set of view functions that write `innerHTML`. Competition rules, UI, and persistence are mixed in those views. `draftballer-ucl.ts` both constructs the fake bracket and renders it. | `apps/web/src/views/*` |
| A2 | High | Code | Two products share one shell: quiz/XP platform and DraftBaller. The portfolio write-up describes the first. The owner’s request is the second. Navigation, load time, and data licensing are coupled. | `hub.ts`; `sportverse.md` |
| A3 | Medium | Code | Browser, API, and tests disagree on which season-stat source is loaded. | `extended.ts`; `server.ts`; Vitest setup |
| A4 | Medium | Code | `poolCounts` caches a pre-load snapshot. Other modules may have the same “read once at import” pattern; the hub is the confirmed case. | `sports-db/src/index.ts` |
| A5 | Medium | Code | Docs, presets, and routes have drifted: 9 modes in the bible, 14 in code; “all features implemented” in the audit doc; competition modes missing. | `modes.ts`; `BIBLE_V1_FEATURE_AUDIT.md` |
| A6 | Low | Code | npm workspaces, typed packages, and a real sim library are a reasonable base. The architecture problem is the product shell and the missing competition domain, not the existence of packages. | `sportverse/package.json` |

### 2.8 Tests, CI, and deploy

| ID | Severity | Evidence | Finding | Where |
| --- | --- | --- | --- | --- |
| T1 | High | Observed | The default test command fails: 2 of 301 tests. The failures are real assertions against a fixture that cannot satisfy them. CI does not run this suite on pull requests. | `npm test` |
| T2 | High | Code | The only GitHub workflow found at the repo root for this product is `.github/workflows/build-sports-db.yml`: sports-db ETL and publish, Node 20, triggered by data-path pushes and a weekly cron. There is no pull-request test, typecheck, or lint workflow for the game. | Workflow file |
| T3 | High | Code | Deploy docs describe Netlify, Node 20, and a 20–25 minute ETL. The live game is on Vercel. The docs do not describe the deploy that is actually serving players. | `NETLIFY_DEPLOY.md`; live URL |
| T4 | Medium | Observed | Tests that passed include useful calibration checks, but they ran on fixture data and synthetic squads. They did not catch the UCL slice, the zero pool counts, the negative RPS, or the 38-game assumption. | Test output |
| T5 | Medium | Code | `npm audit` reports 4 critical and 11 high advisories in the sportverse lockfile, mostly tooling (Vite and related) plus runtime packages such as Socket.IO and Hono. The pinned Vite is `^5.4.11`. Current Vite is 8.4.6. | `apps/web/package.json`; npm audit |
| T6 | Low | Code | Node 20 is pinned in the data workflow and Netlify docs. Node 20 is no longer the current LTS line. | Workflow; deploy docs |

### 2.9 Security (defensive findings only)

No secrets were found committed. These are design gaps, not a penetration test, and no exploit steps are included.

| ID | Severity | Evidence | Finding | Where |
| --- | --- | --- | --- | --- |
| X1 | High | Code | The API enables CORS for every origin, and the Socket.IO server sets `cors.origin` to `*`. | `services/api/src/server.ts`; `ws.ts` |
| X2 | High | Code | There is no authentication on profile create, profile replace, or reward grant. `PUT /api/players/:id` saves the body the client sends. `POST /api/players/:id/reward` grants the reward the client sends. | `server.ts` |
| X3 | High | Code | `POST /api/daily/score` accepts a name and an OVR from the client and writes the leaderboard. A daily board built this way cannot be trusted. All Eras XI’s public listing specifically claims server re-simulation for this reason. | `server.ts` |
| X4 | High | Code | Auction bids and blind picks take `drafterIndex` from the client payload. The socket’s assigned seat is not what those handlers use. A participant can act as another seat if the room logic trusts that index. | `ws.ts` auction_bid and blind_pick handlers |
| X5 | High | Code | Daily leaderboard names are interpolated into HTML without escaping. `showError` in `main.ts` interpolates the error message into HTML. Player-controlled or API-controlled strings can become markup. | `draftballer-daily.ts`; `main.ts` `showError` |
| X6 | Medium | Code | Draft rooms and profiles are file-backed. That is fine for a local demo and weak for a public multiplayer service: no auth, no rate limit observed, open CORS. | API store; `KNOWN_SIMPLIFICATIONS.md` |
| X7 | Medium | Code | The live data responses send `access-control-allow-origin: *`. Public read of game data is expected; it should not be confused with an access-control design for the API. | Live response headers |

### 2.10 Gaps against the owner’s vision

The owner asked for the best football all-time draft and competition simulator: draft a team, then play the competition they choose, with world-class UI, reliability, security, and fun.

What is missing, even after the bugs above are fixed:

- A competition choice after the draft.
- Real formats, listed in §4.6.
- A season the player can watch as a table, not only as their own record.
- Cups and international tournaments with the correct number of teams, advancement rules, extra time, and penalties.
- Ratings the player can believe, with visible uncertainty where the data is thin.
- A mobile draft that fits on a phone.
- A shareable result that is the reward for the run.
- Data the owner can legally publish.
- Scores and leaderboards the server can stand behind.
- A first session that starts in seconds, not after a 20-second archive download.

The fun loop is partly there: spin, pick, see an XI, get a season record. The loop stops being fun when the competition is fake, the pitch cannot be read, the ratings clump, and the hub claims a validation result that cannot be true.

---

## 3. The full fix for each problem

Fixes are written so they can be scheduled. They assume the phased plan in §5: engine libraries kept, product and competitions rebuilt.

### 3.1 Gameplay and competitions

**G1 — Fake Champions League.** Delete the slice-and-auto-sim screen. A Champions League run must create a field of clubs or drafted XIs, play the format selected for that edition, and only then show a bracket. For the current edition that means a 36-team league phase, not a two-team Round of 16. Acceptance: with a saved XI, the mode shows a table or a bracket with the correct number of entrants, and the user’s team plays every match of its path. A 2-squad screen fails the check.

**G2 — Missing competitions.** Add a competition domain that is data, not view code: entrants, stages, legs, tie-breaks, extra time, penalties, and advancement. Ship formats from §4.6. Acceptance: each competition in the owner’s list can be started from a completed XI and finishes with a champion, a table or bracket, and the user’s path.

**G3 — Fake league season.** Season length comes from the league: 38 games for a 20-team double round-robin, 34 for an 18-team league. Generate a real schedule, simulate every match, and show the full table, including the user’s position. Historical mode uses that season’s actual clubs and a season-correct XI for each club, without cycling a short list to pad the fixture count. Acceptance: a Championship season has 24 clubs only if that season had 24, each pair plays home and away once, and the table sums to the fixtures played.

**G4 — Knockout rules.** Implement extra time as its own scoring period, then a penalty shootout that does not rewrite the 90- or 120-minute score. Make away goals a per-competition, per-era rule, defaulting to off for current UEFA club ties. Resolve a level single-leg tie by extra time and penalties, never by “home wins draws”. Name rounds from the actual bracket size. Acceptance: a drawn cup tie shows 90 minutes, extra time, and a shootout as separate results; a 2026/27 Champions League tie level on aggregate goes to extra time.

**G5 — Season pitch.** Render the pitch from formation slots and the saved slot assignment, not from array index. Use the same pitch component as the draft screen, with readable names. Acceptance: the season result pitch shows the same player in the same slot as the draft-complete pitch.

**G6 — Unbelievable scorers and results.** Attribute goals from position, role, and minutes, with a hard cap so a centre-back cannot casually finish a season as a 16-goal MVP unless the match events actually produced those goals. Show opponent strength beside each result. Acceptance: over a seeded season, goal shares by position fall in a documented band, and the MVP’s goals equal the sum of that player’s match goals.

**G7 — Commentary.** Generate the summary from the same event list that produced the score and the possession. If possession and the result disagree, the summary says so or stays quiet. Acceptance: a snapshot test fails if a summary claims the opponent controlled a match the stats say the user’s side controlled, unless the text explicitly describes a smash-and-grab.

**G8 — Mini league without a squad.** If there is no 11-player squad, show the empty state and a draft button. Do not simulate. Acceptance: opening mini league with empty session storage never produces a champion.

**G9 — Multiplayer lobby.** Remove static lobby counts. Show API status from a real health check. Let the host choose drafter count. If the API is absent, say multiplayer is unavailable. Acceptance: a static deploy with no API shows offline, and creating a room with 4 drafters creates a 4-seat room.

**G10 — Hub navigation.** Put Season, Head-to-Head, and every competition on the hub, disabled until an XI exists, with the reason visible. Acceptance: from the hub, a player with a saved XI can start each shipped competition without hunting through the draft-complete screen.

**G11 — Rating clump.** Recalibrate so role players, starters, and stars separate. Show the inputs that produced the OVR. Do not use a commercial game’s overall as the target. Acceptance: on a fixed club-season, the OVR spread and rank order are reviewed against a published rubric, and a regression test fails if more than a set share of a squad collapses onto one integer.

**G12 — Fake traits.** If weak foot or skill moves are estimated, show “estimated” on the card and do not draw five filled stars as if they were measured. Prefer hiding a trait to inventing a maximum value. Acceptance: a card with no source trait cannot display a 5-star trait.

**G13 — Chemistry.** Implement the approved club loyalty system (§4.4): three players from one club give a small boost, five give a bigger boost, and seven unlock a signature style. Nation links work the same way. Links are bonus only, with no penalty for unlinked teams. Feed a bounded, tested chemistry modifier into the match model and show its size. Acceptance: automated tests run the same team thousands of times with and without links, and the linked version wins measurably more; each signature style visibly shifts a match stat such as possession or goals conceded; the result screen shows the links' contribution, and the UI label matches what the simulation uses.

**G14 — Bots.** Either wire the four personalities into `botAutoPickFromPool` and show the personality in the room, or remove them from the product description. Acceptance: a seeded bot draft differs by personality in a recorded pick log, and the room names the personality that picked.

**G16 — Snake room with no saved mode.** Give the room the same preset fallback auction and blind already use, `PRESET_MODES[0]` or `getPresetMode("all-time-any")`, including title, `ratingLens`, and `blendFactor`. Make `lensBlend` reject a missing lens instead of falling through to blend math. Refuse to render a card whose OVR is not a finite number. Acceptance: opening `#/draftballer/room` or `#/draftballer/room/linear` with empty session storage shows “All-Time · Any League”, and every card OVR and weak-foot value is a number.

**G23 — Bot pick freeze.** Do not call `botPick()` on the click stack. Precompute replacement level by position once per pick, instead of filtering the full pool inside `valueOverReplacement` for every candidate. Give the room a real mode, so `buildFilteredPoolInputs` can apply a scope, and rate the pool off the main thread. Acceptance: on the full snapshot, the first legal snake or linear pick returns control, the bot reply appears, and the draft can reach pick 11.

**G24 — Auction squad shape.** An auction win must fill the formation, including one goalkeeper. Do not declare a winner from OVR alone when a required slot is empty. Acceptance: a completed auction XI has one player in every formation slot, and a side with no goalkeeper cannot be shown as the winner.

**G25 — Blind position phases.** The phase label must filter the offer. Round 1 of a goalkeeper phase offers only goalkeepers, and a finished XI has one goalkeeper unless the formation asks for more. Acceptance: the Goalkeeper Selection screen never reveals an outfield player, and the completed XI does not contain two goalkeepers in a one-keeper formation.

**G26 — Position lock feedback.** When position lock is on, illegal cards are disabled and named. A pick row always includes the player name. Acceptance: with `positionLocked: true`, a board that contains an illegal player shows that card disabled, and every recorded pick includes a name.

**G27 — Daily submit.** Keep the daily draft playable. The score path is X3: the server must recompute the OVR from the submitted XI. Until then, the board must say the score is unverified. Acceptance: two submits of the same XI cannot create two trusted Guest rows from a client-supplied 83.

**G28 — Multiplayer socket.** Pass the listening server to Socket.IO. `serve` must use the `HttpServer` that `startServer` created, or `attachDraftSocket` must attach to the server `serve` returns. Give `socketCreateRoom` and `socketJoinRoom` a timeout, then fall back to REST. Acceptance: Quick Match stores a room code and opens the room; a second client can join that code; `/ws/draft/?EIO=4&transport=polling` does not return 404.

**G29 — Era Lab readouts.** Show player names on the Era Lab pitch. Remove or define engine stability, draft power, and latency. Win probability must come from the simulated matches. Acceptance: the pitch names match the saved XI, and every headline number has a definition next to it.

**G30 — Share card.** Keep the download path. Acceptance: after a finished season, Share downloads a PNG that includes the record and the XI.

**G18 — International wheel.** International scope must spin nations or national-team tournaments, and the copy must say so. A club name on that wheel fails the check. Acceptance: every International Version segment label is a nation or a national-team competition, and a completed XI is drawn from those squads.

**G19 — Draft-complete pitch.** Place each drafted player in the formation slot they were assigned, using the same slot order as the cards. Acceptance: on the Premier League and International result screens, the name in each pitch slot matches that player’s drafted position.

**G20 — Position fit.** A pick may fill a slot only when the player’s positions include that slot, or a documented adjacent slot. Acceptance: a striker cannot be confirmed into FB, and the result pitch shows the slot that was filled.

**G21 — Pick equity.** Show each seat’s share of the total slot value, or hide the number. Do not print the raw sum. Acceptance: the two displayed equities are between 0 and 1, or between 0 and 100, and they add up to the whole draft.

**G22 — Head-to-Head scoreline.** Cap displayed xG and shots to the event log, and do not present a generated 64-OVR side as a peer of a drafted XI without showing how that rival was built. Acceptance: the H2H summary’s xG, shots, and score come from the same event list, and xG for a 2–0 stays inside a published band.

**G15 — Competition ids.** Build a competition catalog with canonical ids, country, tier, and type. Map Transfermarkt codes onto that catalog. Continental and international filters use the catalog, not three hardcoded strings. Acceptance: a player whose only European rows are qualifying or Europa League appears in the correct scope, and youth competitions are excluded unless a mode asks for them.

### 3.2 Simulation and validation

**S1 — Broken validation display.** Stop showing the current report. Recompute RPS, Brier, and accuracy with a documented formula, on a holdout that matches the task, and refuse to publish a negative RPS. Until that report exists, the hub says the engine is unvalidated. Acceptance: the hub never displays a negative RPS, and the methodology page links the report, the sample, and the formula.

**S2 — Rejected calibration.** Either refit the bridge until it passes the health check on held-out seasons, or change the health check with a written reason. The runtime coefficients and the methodology page must name the same fit. Acceptance: a test loads `engine-calibration.json` and asserts the runtime bridge equals the fit the docs claim, or the docs say the fallback is in use.

**S3 — Draw break and forced narration.** Keep Dixon–Coles as the score model unless a calibration report shows a specific failure. If a draw-rate correction stays, apply it inside the probability model, not as a second hidden resample. Layer 2 may narrate; it may not change the score. Acceptance: for a fixed seed, the sampled score, the event goals, and the displayed score are the same number, and the draw rate on a holdout is reported.

**S4 — Penalties.** Covered by G4. The match result object needs regulation score, extra-time score, and shootout score as separate fields.

**S5 — Calibration tests.** Keep the points and goals bands, and add table, scorer, and knockout-rule tests on the real pool, not the 5-row fixture. Acceptance: CI runs those tests against a pinned data snapshot.

**S6 — Honest limits.** Keep the simplifications document. The in-game methodology must match it. Acceptance: a reader can see what is measured, what is heuristic, and what is not claimed.

**Simulation specification, adapted from the recovered documents.**

- **Results model.** Keep two layers. Layer 1 is Dixon–Coles: `log(λ) = γ + attack_home + defence_weakness_away` and `log(μ) = attack_away + defence_weakness_home`, with its low-score correction. Fit home advantage, attack, defence and the low-score parameter on the free results sources, separately by era and competition where there is enough data, and pool thin eras. Fit the bridge from player ratings to team attack and defence by predicting the independently fitted strengths of real historical teams. Calibrate on earlier seasons and test on later held-out seasons.
- **Team strength.** Do not simulate from a flat average OVR. Derive attack, midfield control and defence from the positions and roles actually occupied. Apply era fit, formation and tactical identity to effective match performance only.
- **Formations.** Store each formation as 11 slots on a shared 0–100 pitch, reusing the existing 13-formation library. Derive a 3×3 grid of thirds and channels, mirror the away formation, and compute zone overloads. The original modifier is 0.05 per extra player, clamped to ±15%; treat that as an uncalibrated starting value and fit it. Show the formation effect separately from tactical identity and era fit in the match details.
- **Event attribution.** Layer 2 assigns scorers, assists, chances and commentary, consistent with the Layer 1 score. Across many matches it must reproduce Layer 1’s score distribution. Goal attribution uses position and the player’s role. Do not present simulated possession or xG as observed tracking data.
- **Validation.** Report RPS, Brier score and log-loss, plus draws and goals per game, against baselines computed on the same held-out fixtures. The original documents cite the 2017 Soccer Prediction Challenge result (RPS 0.2063, accuracy 52.43%); use it only as context, because it came from a different set of fixtures. Replay real historical matches with in-house ratings to validate the ratings. Cross-era and hypothetical drafted matchups have no ground truth, and the interface must not claim the same certainty for them.

**Further formation option awaiting Tope’s approval:** optional role tags on formation slots, such as inverted full-back or false nine. The approved club loyalty system remains the chemistry system; the recovered documents’ separate chemistry formulas do not replace it. Era-tagged formation suggestions remain a proposal (§1.16).

### 3.3 Data and licensing

**D1 and D2 — Scraped commercial sources.** Stop shipping Transfermarkt archive rows, EA FC ratings, and SoFIFA harvests in any public build. Replace them with a licensed feed or with a smaller, clearly sourced dataset the owner has the right to use. See §4.7. Acceptance: a public build’s data manifest lists each source and its licence, and the forbidden sources are absent from the deployed files.

**D3 — Dirty records.** Drop or quarantine blank names. Require country, type, and tier on every competition. Exclude youth competitions from the senior draft by default. Repair legend ids. Acceptance: a data-quality job fails the build if blank-name rate, missing-country rate, or unknown competition ids exceed a set threshold.

**D4 — Fixture fallback.** Tests and the API must load the same chunked snapshot the browser loads, or a pinned subset of it. The 5-row fixture may remain for unit tests that do not claim pool coverage. Acceptance: `npm test` fails if a coverage test is running on the fixture, and the API refuses to start in production on the fixture.

**D5 — Zero counts.** Compute pool counts after load, from the loaded arrays. Acceptance: after the hub finishes loading, Draft Pool and Stat Rows match the manifest totals.

**D6 — International catalog.** Tag World Cup, Euros, Copa América, AFCON, Gold Cup, and qualifiers as separate competitions. Acceptance: an international mode can draft from one tournament’s squads.

**D7 — Deploy data.** Publish versioned, compressed snapshots. The app loads a search index and the club-seasons needed for the current spin, not the entire 1.88 million rows, before the first interaction. Acceptance: first spin is interactive within a set budget on a mid-range phone profile, with the full pool still reachable.

**D8 — StatsBomb.** Do not use StatsBomb Open Data in a commercial or public game. A paid StatsBomb licence is a separate owner decision.

**In-house rating specification, adapted from the recovered documents.** Implement and accept this specification in Milestone 1B, the realistic-ratings milestone approved on 29 December 2026. Where the recovered documents differ from that approved milestone, Milestone 1B takes precedence; otherwise the corrected statistical-rigor document and engine v4 supersede the earlier formulas. All inputs below come from the accepted free stack in §4.7.

**Calculation order.** Start with the curated pool. Calculate team strength from results. Calculate each player’s contribution from playing time, position-relevant output and age. Normalise those contributions within league, season and position, then apply the league-strength adjustment. Add capped recognition from Ballon d’Or placings, team-of-the-season selections, trophies and international caps. Map the result to the spread-out scale, calculate confidence, and calibrate against human judgements and historical season replays. Keep club and international contexts separate throughout: international caps count in International Version and as the international component of a blend, not in Club Version.

1. **Context first.** Filter records by draft time scope and by club or international context before aggregating. A single season uses that season; a decade or custom range uses only seasons inside it; all-time uses the career peak. Exclude a player with no eligible record rather than rating them zero. Attribute international records only to the nations the player actually represented. Knockout performances may carry more weight where the stage is recorded; friendlies carry less.
2. **Position-specific, transparent weights.** Publish in-house weights for each position, including a separate goalkeeper model, and review each player against the role being rated: a full-back’s peak is not chosen by goals. Build each headline attribute from underlying metrics, with a small weight for specialists such as set-piece scorers. Renormalise weights over the metrics actually available and show missing ones as unavailable or estimated. Map these ratings to the existing card attributes and the approved Fusion attributes; do not replace those attribute sets. Goalkeepers, defenders and midfielders are rated from team results, appearances, goals conceded and recorded honours where individual defensive or goalkeeping stats are missing.
3. **Era, then league.** Normalise first within the player’s league, season and position. Then apply a bounded league-strength bridge. Use LSI v2, not LSI v1: cross-match Elo or Bradley–Terry and Massey rankings, changes in a player’s output when moving between leagues adjusted for age and role, net movement of international players, and a small cap-count signal capped at 8%. Standardise every component before combining and fit the weights. Never derive LSI from the game’s own player ratings.
4. **Sparse and disconnected leagues.** Check that the comparison graph is connected. Link a missing league-season to adjacent seasons of the same league first, then use a regional and tier prior, then the global prior. Shrink by `n / (n + k)`, with `k` fitted from variance and initially about 30 fixture-equivalents. Weight evidence by time distance from the season being estimated, not distance from the present, so historical seasons remain comparable. Sparse archives must not by themselves make a league look weak.
5. **Bounded effects and international leagues.** Apply a larger league adjustment to scoring, creation and defensive output, less to dribbling, and little or none to physical attributes. The original LSI v1 scaling range of 0.75–1.15 and baseline shift of ±3 points are starting bounds only; refit them. Skip cross-league bridging in a single-league draft. Build a separate international index from international results. Keep the original GDD’s scoring-environment measure (goals per game in that league and season) separate from league strength.
6. **Confidence and achievements.** Give each card and each attribute a confidence score based on the evidence behind it, with lower confidence for defensive attributes. Where data is missing, blend toward position profiles and sourced historical honours or hand-checked anchors, and label the result. Replace EA-derived floors with free-data anchors reviewed for real quality, so established stars are not left unrealistically low. Fame changes visibility and discovery only, never OVR. Recognition is limited to documented achievements: Ballon d’Or placings, team-of-the-season selections, trophies and international caps, tagged club or international.
7. **Explanation and consistency.** Each card shows the raw record, the adjusted value, the league adjustment, its confidence and the sources. Keep displayed attributes consistent with the final OVR. Precompute player-season aggregates; lock the rating-data and formula versions when a draft starts.

**Statistical rule for every formula.** Combine only standardised quantities; state how every coefficient was fitted or label it `UNCALIBRATED — EXPERT PRIOR`; handle disconnected data; shrink small samples; fit combined weights against held-out data; and ship a hand-checked example, bounds tests and a backtest. The original formulas’ uncalibrated constants, including era-fit and zone-overload values, carry that label until fitted.

**Further options awaiting Tope’s approval:** a raw-dominance view that switches league bridging off; a reviewer panel allowed to adjust low-confidence ratings by at most ±3 with written evidence; and a displayed squad rating that gives extra weight to above-average stars.

### 3.4 UI, UX, and mobile

**U1.** One pitch component, dark pitch, light names, position labels, 44px minimum tap targets. Acceptance: season result names are readable in a screenshot at desktop and at 390px.

**U2.** Mobile draft is a vertical flow: spin result, candidate list, pitch. The wheel can remain as a flourish if it fits; it cannot be the only way to see the club. Acceptance: at 390px there is no horizontal scroll, and a full XI can be drafted with one thumb.

**U3.** Primary actions use the filled button style already used for Confirm Pick on the wheel. Acceptance: the inspect confirm control meets contrast requirements and is visible without hunting.

**U4 and P1.** Show the hub immediately. Load the draft index in the background. Cache it. Acceptance: hub interactive quickly; draft start waits only for the index, with progress that names what is loading.

**U5.** Redesign around football objects: pitch, shirt, fixture, table, bracket. Keep a distinct identity, and drop terminal cosplay from the main loop. Acceptance: a first-time player can say what to do next on the hub, the draft, and the result without reading a manual. **Approved 29 December 2026:** use the Stitch `pro_animated` mockups as the visual base, with football wording. Keep the no-image decision and fill image areas with useful player and match information. Keep the entire window dark and every text readable.

**U6.** Remove the false validation panel until S1 is fixed. Acceptance: the hub does not claim validation it cannot support.

**U7.** Respin is already rendered when the board has zero eligible cards and rerolls remain, and `useReroll` already decrements `rerollsLeft`. The follow-up draft never reached that state, because `spinToPlayableSegment` retries other slices without spending a reroll. Either make the empty-board state reachable and visible, or stop showing “Rerolls left” for a counter the player cannot spend. Acceptance: a board with 0 selectable cards and a reroll left shows Respin, and using it changes the count from 1 to 0.

**U8.** Add a favicon, or stop the browser requesting `/favicon.ico`. Acceptance: a clean hub load records no 404.

**U9.** Move to components with escaped text. No user or API string is concatenated into HTML. Acceptance: a lint rule or review check flags raw HTML interpolation of external strings.

### 3.5 Performance, architecture, tests, deploy

**P2 and P3.** Rate and search on the server or in a worker, against an index. The UCL or any competition screen must not rate 11,000 players in order to throw them away. Acceptance: starting a competition does not block the main thread for a full-pool rating pass.

**P5.** Covered by G16 and G23. The room must not rate an unscoped full player list on the main thread, and the bot reply must not rescan that list for every candidate. Acceptance: opening snake or linear shows a loading state, then an interactive board, and the first pick does not freeze the page.

**P4 and T1.** Split unit tests from data-coverage tests. Coverage tests use the pinned snapshot. The default test command passes. Acceptance: `npm test` exits 0 on a clean checkout with the snapshot present, and fails if the snapshot is missing rather than silently shrinking the pool.

**A1 and A2.** New app shell. Competition rules live in a pure package with no DOM. DraftBaller can remain inside SPORTVERSE or become its own app; that is an owner decision. Acceptance: a competition can be simulated in a unit test with no browser.

**A3 and D4.** One data loader, one snapshot version, logged at startup.

**A4 and D5.** No module-level snapshot of unloaded data.

**A5.** One mode catalog generates the docs, the hub, and the routes. Acceptance: the preset count in the UI equals the catalog.

**T2.** Pull-request CI: install, typecheck, unit tests, data-quality checks, and a production build. Acceptance: a pull request cannot merge while those fail.

**T3.** Deploy docs describe the host that is actually live, the data snapshot it serves, and how to roll back.

**T5 and T6.** Upgrade the toolchain to the versions in §5.3, and re-run `npm audit` until critical and high runtime advisories are gone or explicitly accepted.

### 3.6 Security

**X1.** Allowlist the web origin. Do not use `*` for the API or the socket server.

**X2.** Add real accounts before any profile, XP, or reward is server-side. Until then, keep progression local and do not expose profile write endpoints.

**X3.** The server drafts or at least re-simulates a daily score from a seed and the submitted picks. It does not accept a bare OVR.

**X4.** Ignore client-supplied seat indexes. Use the seat bound to the socket. Reject a bid or pick that does not match that seat.

**X5.** Escape every external string, or render it as text. Error messages included.

**X6.** Rate-limit room creation and score submission. Persist rooms in a real store before inviting the public.

**X7.** Public game data can stay cacheable. API writes stay authenticated and origin-checked.

---

## 4. Extra features, comparable games, formats, and data

Research date: 29 December 2026. Sources are listed in §4.8.

### 4.1 What makes the comparable games fun

**82-0** is the reference the owner named. The loop is short: spin a franchise and a decade, pick one player into a position that player actually played, fill five slots, and see an 82-game record. Positions lock. A later star at a filled position is simply unavailable. Each game has a small number of respins, classically one team respin and one era respin. The chase is a perfect record. Coverage of the official game says the season rating is built from points, rebounds, assists, steals, and blocks, with estimates for older players who lack steals and blocks. That is why fans argue about old big men.

What to take: a one-minute loop, hard positional constraints, scarce respins, and a single perfect-record fantasy.

What not to take: a season that is only a sum of counting stats. Football needs shape, defence, and the opponent.

**38-0: Football Draft** (App Store, 4.9 from 692 ratings at the time of research) is the closest football analogue. Spin, draft an all-time XI from English, Spanish, or Italian top flights, play 38 games, chase 38-0. A European Nights mode drafts from 36 clubs and plays a league phase and knockouts. Reviews praise that it is addictive, clean, and free of ads. One review complains that knockout goals bunch into the same few minutes. Another asks for more of a manager feel.

**All Eras XI** (formerly Galácticos) uses the same spin-and-pick loop, then a live season and a share card. Its public listing advertises ten modes: classic 38-0-0, world legends, treble, 5-a-side, English archive, survival, giant killer, bidding war, dynasty, and head-to-head. It also advertises a daily challenge, private mini-leagues, achievements, and server re-simulation so scores cannot be faked. The listing says it is free, with no ads and no pay-to-win, and that it is not affiliated with any club or competition. The App Store page had no ratings yet. An earlier note in this audit mentioned a Dynasty complaint; the live listing reviewed for this report did not show user reviews, so that complaint is not repeated as a finding.

**Perfect XI** drafts a Premier League club-season or a World Cup nation, then simulates with a Dixon–Coles model. Its World Cup 2026 mode uses 48 nations, a group stage, and knockouts, with extra time and penalties. It is honest that it plays only the user’s matches and uses a points rule as a stand-in for the full third-place table. Its own guide says cards in the feed do not change a score that was settled first — the same structural choice DraftBaller made, and the same risk that the story and the score drift apart.

**DraftChallenger Soccer** is the same loop again: spin an era, draft eleven, try to win all 38 in a club season or all 8 in an international run.

The shared lesson: the fun is the constraint. A random club-season, one pick, a formation that can refuse a player, a scarce respin, and an immediate result. Depth belongs after that loop works, not in front of it.

### 4.2 Where players complain

From the 82-0 coverage and the r/82and0 threads in October 2026:

- Paid or ad-gated respins, coins, boosters, and pop-ups. Players said the game was fun because it was simple, and that charging for respins removed the reason to play several games in a lunch break.
- Boosters that let a player escape a bad spin. Several players said the randomness is the game, and that prompts to respin a strong roll feel like pressure, not help.
- Older debates, still visible in explainers, that counting stats and estimated defensive stats make some legends into cheat codes, while fit and defence barely matter.

From the football apps:

- Simulation texture: goals clustered in the same minutes feel fake even when the final score is acceptable.
- A wish for more leagues and more of a manager feel, once the basic loop is trusted.
- Trust: the stronger football listing advertises server-verified scores. A client-submitted OVR board will be farmed.

This 82-0 research is context for the monetisation decision approved on 29 December 2026. Everyone gets a small fixed free allowance of drafting aids. In casual play, players may opt in to watch one or two rewarded video ads per draft for an extra aid. A one-time purchase removes ads and grants those extras automatically. Aids are not sold one at a time. Daily challenges and leaderboards stay even, with no way to buy or unlock extra aids. There are no forced ads during a draft; at most, a short ad may appear after the final result.

### 4.3 Features that would make this game much better

These are additions, not substitutes for the fixes in §3.

**The core loop, done properly**

- Spin a real club-season or nation-tournament, show the squad, pick one eligible player, lock the slot.
- One club respin and one season respin per run, free, with no prompt nagging the player to use them.
- A “fit” action that reshuffles the XI when a new pick can play, the way 82-0 lets a player move.
- Instant season or tournament, with a skip, a live table, and a share card.

**Competition choice, which is the owner’s actual game**

After the XI is saved, choose one:

- Domestic league, with the real club count and a full table.
- Domestic cup, with the real entry rounds. A giant-killer path is a mode, not a separate physics engine.
- Champions League, current format, with the user’s XI inserted into a field.
- Europa League and Conference League, once the Champions League format works.
- Euros, Copa América, AFCON, Gold Cup, World Cup, each with that edition’s rules.
- A treble: same XI, league plus cup plus Champions League, with fatigue.

**Modes that comparable games use, adapted rather than copied**

- Daily seed: everyone gets the same spins and the same aids; the server replays the picks.
- Perfect-season chase: 38-0-0, or the equivalent for a 34-game league.
- Survival: a weak drafted squad tries to stay up.
- Head-to-head and Challenge a friend: share exact spins so a friend drafts from them, then the teams play each other.
- Private mini-league with friends, scored by the server.
- Historical challenge: “take this XI into 2003/04 and finish above the real champion’s points.”
- Era lock: only players from one decade, so the draft stays readable.

**Football feel**

- Watch a match as a short event feed, with goals spaced like football, then open the full stats.
- Substitutions and a tactical change at half time in a slower “manager” mode. The default mode stays pre-match only, which is what the fast games do.
- Injuries and suspensions only in longer modes, so the one-minute loop stays intact.
- A golden boot and a clean-sheet race that match the event log.

**Trust and return**

- Rating breakdown on every card: season, league strength, minutes, and what is estimated.
- Personal bests, streaks, and the required trophy cabinet, covering trophies, legendary players, and completed club sets.
- Share links that reopen the same seed so a friend can try the same spins.
- Optional rewarded ads and a one-time ad-removal purchase, as described in §4.4. The free allowance remains available to everyone, and aids are never sold individually.

**Later, only if the owner wants a platform**

- Accounts, cloud saves, and ranked seasons.
- The existing quizzes as a side mode, not as the front door of the draft game.
- User-created draft packs, moderated, with the same data licence.

### 4.4 Approved drafting aids, chemistry, and progression

Tope approved these features on 29 December 2026. Keep the default loop quick: aids are optional, and a player who ignores them can still spin, pick, and play. Contracts are dropped and are not part of the plan.

**Core Scouting aids — Milestone 2**

- Two scouting reports per draft. A report reveals one dial of the next spin, chosen by the player: year, team or position, before the player decides on the current pick.
- The preview is locked in and always comes true. Respinning gives up the preview.
- Partial information creates bets: “2009” could be Messi's Barcelona or a mid-table side.
- The player chooses which dial spins first.
- The position dial uses broad roles: goalkeeper, defender, midfielder, and forward, so spins stay usable.

**Additional dial controls and aids — Milestones 6, 7, and 10**

- Lock one dial and respin the others, for example hold Barcelona or hold goalkeeper.
- Trade-off picks: offer two partial previews; the player commits to one without seeing the rest.
- Combine across rounds: bank a team from one spin and a year from another for one dream pick.
- Swap a dial between two seen spins, once per draft.
- Position as a constraint: a spin can land on a required position; an aid can ignore that constraint.
- Harder scouting variant: show the next spin's club and season but hide player ratings. In hard mode, blind dials can hide one dial until after the pick.
- Two-spin choice: once per draft, spin twice and pick one result.
- Position call: guarantee a spin with at least one player in a needed position.
- Late swap: once per draft, replace an earlier pick with someone from the current spin.
- Gamble pick: take a mystery player from the current squad; a good fit earns a bonus respin.
- Streak rewards: good chemistry links or a well-filled formation earn an extra aid.
- Captain's pick: a captain boosts nearby players, so placement matters.
- Scouting budget: a few points, with each aid priced differently.
- Time machine: the most expensive aid, once per draft. It is limited and costly, never freely available, and moves a picked player to another season of his career.

**Fusion in the normal draft — Milestone 6**

Approved on 29 December 2026, alongside the separate Fusion Draft mode (§4.5), which remains available.

- The normal draft can include a rare random Fusion round.
- Fusion is also available as an aid bought with the scouting budget. It is expensive, like Time machine, and can be used once per draft.
- Each player can be fused at most once.
- In daily challenges, the random Fusion round lands on the same spin for everyone. The aid costs only scouting points, never money.

**Fairness and monetisation**

- Everyone gets a small fixed free allowance.
- Monetisation approved on 29 December 2026: in casual play, players may opt in to watch one or two rewarded video ads per draft for an extra aid. Offer a one-time purchase that removes ads and grants those extras automatically. Do not sell aids one at a time.
- Daily challenges give everyone the same spins and the same aids. Daily challenges and leaderboards have no way to buy or unlock extra aids.
- No forced ads during a draft; at most a short one after the final result.
- Hard mode with no aids gives a higher score multiplier.

**Club loyalty — the chemistry system, Milestone 3**

- Three players from one club give a small boost, five give a bigger boost, and seven unlock a signature style. Nation links work the same way.
- Links give bonuses only. Unlinked teams receive no penalty.
- Loyalty must provably and observably change simulation results. Current chemistry does not (G13).
- Acceptance: test the same team thousands of times with and without links; the linked version must win measurably more. Signature styles must visibly shift a match statistic, such as possession or goals conceded. The result screen shows the links' contribution.

**Approved match and draft features**

- Rival manager: an optional toggle. A computer manager drafts from the same spins, taking players the user passed on, and the user meets that manager in the final.
- Transfer window: one feature covering both the mid-draft window and the mid-season window, with January Window merged into it. Trade a player plus an aid for someone from a short list.
- Hidden gem: an unrated player who may be secretly brilliant. It is rare: about once per draft, sometimes never, and at most twice. The player is a real member of that club-season squad. Clues come from the actual record, such as age, appearances, and goals. The rating is revealed after the pick. Hidden gems lean slightly stronger than average and are optional to take.
- Wildcard wheel: rare and not guaranteed, offering legends, cult heroes, or iconic teams. It has a small random chance, occurs at most once per draft, and must not make drafting too easy. It is excluded from daily challenges unless everyone gets it on the same spin.
- Manager moments and Dressing room: include only if light and well executed. Offer two or three skippable, one-tap choices per competition. They must not hurt pacing; this is not a full football management game.
- What if: after a run, replay the same team against a different era.
- Challenge a friend: share exact spins, let the friend draft from them, and play the two teams against each other.

**Required features**

- Story recap (Milestone 3): a short match-day story of the run.
- Trophy cabinet (Milestone 4): trophies, legendary players, and completed club sets.
- Legacy mode (Milestone 4): carry one player from a winning team into the next draft.
- Weekly themes (Milestone 7): limited events, for example only African players, only the 1990s, or only underdogs.
- Community draft (Milestone 9): everyone votes on one shared team each day and watches how it does. This requires server support for the shared daily draft, votes, and results.

### 4.5 Fusion Draft — separate mode, Milestone 5

Fusion Draft is a separate mode, built after the core draft, league, and cup loop works. Tope approved its attribute split.

- Each round, spin a club and season and pick a base player. A second spin offers three abilities from players in that squad; pick one to replace one of the base player's abilities, then place the player in the formation.
- Outfield attributes: Pace, Finishing, Dribbling, Passing, Defending, Physicality, and Aerial. Outfield players have no goalkeeping attributes.
- Goalkeeper attributes: shot-stopping, distribution, and commanding the box.
- Each attribute feeds a specific simulation mechanic. Finishing affects conversion, passing affects chance creation, dribbling affects beating defenders and fouls won, and defending affects opponent chances. Define and document the mechanics for the remaining attributes before building the mode. Recalculate the overall rating after fusion.
- Show a before-and-after card. Scouting aids can be used on the second spin. Fusions can downgrade a player. A rare double fusion can occur once per draft.
- Acceptance: automated tests run thousands of simulations with and without each borrowed attribute, and the relevant statistic must change measurably.

**Fusion in the normal draft — Milestone 6**

The normal draft also offers fusion, approved on 29 December 2026, while Fusion Draft remains a separate mode. Both use the attributes and simulation rules above.

- The normal draft can include a rare random Fusion round.
- Fusion is also available as an aid bought with the scouting budget. It is expensive, like Time machine, and can be used once per draft.
- Each player can be fused at most once.
- In daily challenges, the random Fusion round lands on the same spin for everyone. The aid costs only scouting points, never money.

### 4.6 Competition formats currently in use

Verified from official or primary pages on 29 December 2026. A game should store these as data, because they change.

**UEFA Champions League, 2026/27.** 36 teams, one league table. Each team plays 8 matches, 4 home and 4 away, against 8 different opponents drawn from four pots. Ranks 1–8 go to the round of 16. Ranks 9–24 play a knockout play-off. Ranks 25–36 are eliminated. League-phase tie-breaks include goal difference, goals scored, and then away goals scored. Away goals do **not** decide a level two-legged knockout tie. A tie level on aggregate after the second leg goes to extra time, then penalties. Sources: UEFA regulations for 2026/27, UEFA’s league-phase explainer, and UEFA’s note that the away-goals rule was removed from club competitions from 2021/22.

**Domestic leagues, 2026/27.** Premier League, La Liga, and Serie A: 20 teams, 38 matches. Bundesliga and Ligue 1: 18 teams, 34 matches. Each club plays every other club home and away. Three points for a win.

**FA Cup, 2025/26.** From the first round, there are no replays. A draw goes to extra time, then penalties. Qualifying rounds still used replays. Premier League clubs enter at the third round.

**Copa del Rey, 2025/26.** Most rounds are single-leg, with the lower-division club at home through the quarter-finals. The preliminary round was two-legged. The semi-finals are two-legged. The final is a single match. A draw is decided by extra time and, if needed, penalties.

**FIFA World Cup 2026.** The tournament has finished, and its format is the current World Cup format: 48 teams, 12 groups of 4, top two plus the 8 best third-placed teams, then a round of 32, round of 16, quarter-finals, semi-finals, third-place match, and final. Knockout matches tied after 90 minutes play extra time, then penalties. Group tie-breaks start with the matches between the tied teams.

**UEFA Euro 2028.** Not yet played. UEFA says the finals format is unchanged since 2016: 24 teams, 6 groups of 4, top two plus the 4 best third-placed teams, then a straight knockout. No third-place match. Knockout ties use extra time, then penalties. The tournament is scheduled for 9 June to 9 July 2028.

**Copa América 2024, and the announced 2028 edition.** 2024: 16 teams, 4 groups of 4, top two into the quarter-finals. In the quarter-finals, semi-finals, and third-place match, a draw after 90 minutes went straight to penalties. Only the final used extra time. CONMEBOL and Concacaf have announced Copa América 2028 in the United States, 9 June to 9 July 2028, again with 16 teams: 10 CONMEBOL and 6 Concacaf. The 2028 knockout timing rules were not in that announcement. The game should not assume 2024’s “no extra time” rule still applies until the 2028 regulations are published. Until then, ship the 2024 rules as a historical edition and mark 2028 rules as unconfirmed.

**AFCON 2025 (played December 2025 to January 2026).** 24 teams, 6 groups of 4, top two plus the 4 best third-placed teams, round of 16, then single-leg knockouts. Round of 16, quarter-finals, semi-finals, and the final use extra time and then penalties. The third-place match went straight to penalties after 90 minutes; Nigeria beat Egypt 4–2 on penalties after 0–0.

**Gold Cup 2025.** 16 teams, 4 groups of 4, top two into the quarter-finals, then semi-finals and a final. The 2025 regulations provide extra time of two 15-minute periods, then penalties. CONMEBOL’s November 2026 note says the 2027 Gold Cup is the qualifying path for Concacaf’s Copa América 2028 places, so the 2027 Gold Cup is the next edition to model, and its final regulations should be checked before that mode ships.

A “current rules” toggle and a “this historical edition” toggle are both required. A 2012 Champions League tie and a 2026/27 tie are not the same game.

### 4.7 Sustainable, legally usable data and ratings

This is a product recommendation, not a legal opinion.

**Do not build the public game on the current sources.**

- Transfermarkt terms §11.1, read on 29 December 2026, prohibit automated access and copying, and prohibit use of the content for AI training. The archive ETL is the opposite of that term.
- EA FC and SoFIFA ratings are a commercial ratings product and a site that republishes them. Reverse-engineered position weights and a harvested index are not a licence.
- StatsBomb Open Data is for research. The user agreement prohibits commercial exploitation of the data or of analysis derived from it, and prohibits redistribution.
- Wikidata structured data is CC0. That covers facts such as a player’s name, nationality, and date of birth. It does not grant the right to use a club crest, a competition logo, or a player photograph. CC0 also does not waive publicity or personality rights.

**Sources that can be part of a lawful stack, each with a limit.**

- **Wikidata (CC0)** for identity: names, nationalities, positions, clubs, dates. Good for a draft pool’s skeleton. Weak for season stats and useless for crests.
- **openfootball / football.json (CC0)** for fixtures and results in many leagues, including the big European leagues. Useful for calibration and for historical tables. It is not a player-rating database. The project says the JSON is public domain and updated for current seasons.
- **A commercial API with an app licence**, such as Sportmonks or API-Football. Sportmonks says commercial apps and games are allowed, caching inside the product is allowed, and resale of the raw feed is not. It also says logos and photos are not licensed by the API. API-Football likewise allows apps and fantasy-style projects, forbids resale of the data, and says it does not grant a publication licence for the underlying sports data; logos are for identification, and the customer must clear trademark use. Either contract has to be read in full before it is relied on. Budget for it.
- **Official or licensed feeds** if the game will use competition names, crests, or kits. That is a separate rights deal from a stats API.

**Ratings the owner can own.**

Build an in-house rating from licensed or CC0 inputs: minutes, goals, assists, defensive actions where the licence allows, team strength, and era. Publish the formula. Use a small panel of documented legend anchors only where the owner is willing to defend the number. Do not target EA’s overall. Do not scrape a ratings site to fill gaps. Where a season has too few minutes, show a low-confidence card or leave the player out of the competitive pool.

**Names, likeness, and trademarks.**

Using a player’s name and factual career record to identify them is the usual descriptive approach taken by the independent games above. Their own listings say they are not affiliated with clubs or competitions. That disclaimer is necessary and not sufficient.

- Competition names such as Premier League, Champions League, World Cup, Copa América, AFCON, and Gold Cup are trademarks. A public game should use descriptive names, or obtain permission, and should not use official logos, trophy images, or anthem-like branding.
- Club crests, kits, and league logos need a licence or a designed substitute.
- Player photographs and likenesses need a licence. A generated portrait is still a likeness problem if it is recognisably the player.
- Do not imply endorsement.


**Decided free data stack, accepted by Tope on 29 December 2026, including Wikipedia’s CC BY-SA 4.0 terms.**

This is a product recommendation, not legal advice. No fully free, commercially safe source covers everything the game needs. The accepted stack is:

1. Wikidata (CC0) as the identity backbone: names, birth dates, nationality, positions, height, and club and national-team spells with dates. Keep the Wikidata QID as the permanent player id.
2. English Wikipedia (CC BY-SA 4.0) for club-season squad tables, season appearances and goals, player career tables by season, and squads for the Euros, AFCON, Copa América, Asian Cup and Gold Cup. Commercial use is allowed, with attribution and share-alike on the adapted data.
3. openfootball (CC0) for World Cup squads from 1930 to 2026, club and international results, and a player list with positions and birth dates.
4. martj42 international results (CC0) and schochastics football-data (ODC-BY) for calibrating the simulation.
5. In-house ratings, derived from those stats plus team strength, honours and a small hand-checked set of legend anchors.

Pipeline:

1. Identity layer from Wikidata.
2. Season squad layer from Wikipedia club-season articles, linked to Wikidata QIDs, storing the source page and revision.
3. Career layer for Time machine, combining Wikidata spells with Wikipedia career tables.
4. National teams from openfootball World Cup squads and Wikipedia squad pages for the other tournaments. Fjelstul (CC BY-SA) adds World Cup appearances and goals.
5. Results for calibration, and team strength per club-season.
6. Manual curation of the most drafted club-seasons and legends, with the source recorded.
7. A manifest: every shipped row carries source and licence. A build check fails if Transfermarkt, EA/SoFIFA or StatsBomb rows appear.
8. Licence separation: keep CC0 data and CC BY-SA data in separate tables, and show credits in the game.

In-house ratings: start from team strength that season, then adjust for appearances and starts, goals per appearance by position, age curve, honours, and international caps. Normalise by era and league. Split the overall into the Fusion attributes using position profiles. Wyscout 2017/18 event data (CC BY 4.0) can check position profiles for one modern season only. Do not target EA’s ratings. Show a low-confidence card where season stats are missing, or keep that player out of competitive pools. Recognition includes Ballon d’Or placings and team-of-the-season selections where the free sources record them; store each source. Calibrate and accept these ratings in Milestone 1B.

Gaps: historical club-season squads with stats are uneven; older eras and smaller leagues are thin; attribute ratings must be derived, and dribbling and passing will be estimates; assists and advanced stats are sparse; logos, crests, photos and competition names are not covered by these licences.

Sources to avoid: Transfermarkt datasets, including those labelled CC0; Kaggle FIFA/EA datasets and the Kaggle European Soccer Database ratings; StatsBomb Open Data for commercial use; football-data.co.uk, which is non-commercial; TheSportsDB free tier, which is for development and testing; and scraping FBref.

**What the two axes need from the data.**

- Club Version needs club-season squad membership and club competition appearances and goals, kept apart from national-team records.
- International Version needs national-team squads, caps and goals, including tournament squads, kept apart from club records. A player with no international record needs an explicit missing-data state, not a club rating reused as an international rating.
- The played-era axis needs the edition’s rules, which the format files already version, and an environment profile for that era and, where relevant, that competition. The free sources above supply results and squads. They do not supply a ready-made environment profile, so era profiles remain a documented, versioned input, labelled where they are editorial rather than measured.
- A lawyer should confirm the share-alike handling before launch, including how CC BY-SA applies to a database shipped to browsers.

**Mapping the recovered documents to the free data stack.**

| Original input | Free-stack replacement | Unavailable or limited input |
| --- | --- | --- |
| EA FC and SoFIFA ratings, attributes and position weights | In-house ratings from Wikipedia appearances and goals, free match results, Wikidata honours and independent hand-checked anchors | No equivalent comprehensive per-player attribute dataset. Derive attributes and mark estimates. Do not use the recovered EA weight tables or ratings as shipped inputs. |
| Transfermarkt squads, career histories, transfers and market values | Wikidata club spells and Wikipedia club-season squads; infer league moves from consecutive recorded clubs in different leagues | Comprehensive transfer and minutes histories are unavailable. Market values are not needed, and fame does not affect OVR. |
| ClubElo or continental cross-league matches | Compute our own Elo and Bradley–Terry values from openfootball and schochastics results, using only fixtures present in those sources | Continental and historical coverage is incomplete. Where it is missing, use inferred player moves and the connected-component fallbacks. |
| International match logs and tournament stages | martj42 international results, openfootball World Cup squads, Fjelstul World Cup appearances and goals, and Wikipedia national-team squads | Complete per-player international match logs are unavailable. Use appearances where minutes are missing, and apply stage weights only where the stage is recorded. |
| Event data for xT, VAEP and commercial OBV | Use per-appearance counts, team results and position profiles. Wyscout 2017/18 may check position profiles for that one season only | StatsBomb, StatsPerform and FBref data are not available for the public game. No historic or league-wide xT, VAEP, tracking, sprint-speed or shot-stopping dataset is available. Use the historical counting-stat method as the default across eras, and give defenders lower confidence. |
| Minutes, assists, xG and defensive actions | Per-appearance rates and the fields the free sources actually record | Store missing values as missing, never as zero. Label any estimated attribute. |

Add to the snapshot: club names and the division that makes each club eligible for the wheel; cross-league fixtures derived from results; inferred player moves; league-season and international strength values with confidence and components; and versioned formation slots. Open fixtures must identify both clubs and the league each played in before they are used as cross-league evidence. The DraftLegend FC coverage target was domestic leagues in Europe, South America, MLS and Saudi Arabia, national teams, and seasons from 1930 onward. Keep that as a long-term coverage target, and release only the club-seasons the free data actually supports. Rebuild the July club-season roster artifact from free sources rather than carrying over rows derived from restricted sources.

The safe public presentation is: real names, factual stats, original card art, original competition titles such as “European Club Cup” unless a licence exists, and a clear unofficial-game notice. The owner should decide how close to the real names the game must be, because that decision changes the legal budget.

### 4.8 Sources

Comparable games and player reaction:

- https://sportsmonkie.com/how-to-play-82-0/
- https://www.gamingpicked.com/guides/82-0-com/
- https://genzdraft.io/basketball/82-0/how-to-play
- https://www.reddit.com/r/82and0/comments/1x0uowc/now_you_need_to_pay_for_respins_or_watch_ads_for/
- https://www.reddit.com/r/82and0/comments/1x6xjhc/the_constant_popups_and_boosters_are_ruining_this/
- https://apps.apple.com/us/app/38-0-football-draft/id6781590450
- https://apps.apple.com/us/app/all-eras-xi-soccer-draft/id6778849684
- https://allerasxi.com/
- https://perfectxi.app/
- https://perfectxi.app/guides/match-engine
- https://perfectxi.app/guides/world-cup-2026-guide
- https://draftchallenger.com/soccer
- https://draftchallenger.com/8-0

Formats:

- https://www.uefa.com/uefachampionsleague/news/02a6-20d57cfcd03e-407c22a7f465-1000--2026-27-champions-league-teams-dates-draws-format-final/
- https://en.wikipedia.org/wiki/2026%E2%80%9327_UEFA_Champions_League_league_phase
- https://www.uefa.com/uefachampionsleague/news/0295-1cd662315a16-d45212883270-1000--away-goals-rule-why-uefa-scrapped-it-for-the-champions-lea/
- https://www.uefa.com/uefachampionsleague/news/0291-1bd88ae04870-e1e038c319e3-1000--champions-league-league-phase-standings-how-teams-level-on-/
- https://www.premierleague.com/en/news/58905/premier-league-explained
- https://en.wikipedia.org/wiki/2026%E2%80%9327_La_Liga
- https://en.wikipedia.org/wiki/2026%E2%80%9327_Serie_A
- https://www.beinsports.com/en-us/soccer/bundesliga/articles/bundesliga-2026-27-teams-format-and-everything-you-need-to-know-2026-08-23
- https://en.wikipedia.org/wiki/2026%E2%80%9327_Ligue_1
- https://www.bbc.com/sport/articles/cwy50zlpw2qo
- https://en.wikipedia.org/wiki/2025%E2%80%9326_Copa_del_Rey
- https://www.fifa.com/en/articles/article-fifa-world-cup-2026-mexico-canada-usa-new-format-tournament-football-soccer
- https://www.fifa.com/en/tournaments/mens/worldcup/canadamexicousa2026/articles/groups-how-teams-qualify-tie-breakers
- https://www.uefa.com/euro2028/news/028f-1b599fe02d18-0c758142f5e4-1000--euro-2028-all-you-need-to-know/
- https://copaamerica.com/en/news/rules-penalties-extra-time-copa-america-2024
- https://www.conmebol.com/noticias/conmebol-and-concacaf-extend-strategic-partnership-to-jointly-organize-conmebol-copa-america-2028-in-the-united-states/
- https://www.cafonline.com/afcon2025/news/all-you-need-to-know-about-the-totalenergies-caf-africa-cup-of-nations-morocco-2025/
- https://www.cafonline.com/media/2c0jm3gj/afcon-regulations.pdf
- https://www.concacaf.com/competitions/gold-cup/news/2025-concacaf-gold-cup-all-you-need-to-know
- https://www.concacaf.com/media/cw4hzmh5/2025-concacaf-gold-cup-regulations-english.pdf

Data and rights:

- https://www.transfermarkt.com/intern/anb
- https://www.wikidata.org/wiki/Wikidata:Licensing
- https://github.com/openfootball/football.json
- https://github.com/openfootball/football.json/blob/master/LICENSE.md
- https://www.sportmonks.com/integrity-support/
- https://www.api-football.com/terms
- https://statsbombc1dev.wpengine.com/academy/

Stack versions, checked 29 December 2026:

- https://www.npmjs.com/package/vite — 8.4.6, published 24 December 2026
- https://www.npmjs.com/package/typescript — 7.1.2, published 17 December 2026
- https://www.npmjs.com/package/react — 19.3.1
- https://www.npmjs.com/package/hono — 5.0.6, published 26 December 2026
- Node.js 26.15.1 was the Active LTS cited by ecosystem trackers during this audit; Node 22, which this machine runs, is in maintenance. Confirm the Node release page before pinning CI.

---

## 5. Phased upgrade plan

### 5.1 Refactor or rebuild

**Rebuild the product. Keep the engines.**

Reasons to rebuild the shell:

- The competition the owner wants does not exist. Patching the UCL view cannot produce a 36-team league phase, a cup, or a World Cup.
- The UI is string-built HTML, with contrast, mobile, and escaping problems on the main path.
- The hub’s trust numbers, pool counts, and mode list are wrong. The docs say the product is finished.
- Data licensing has to change before a public launch. That changes the pool, the ratings, and the ETL, which is most of the current content.

Reasons not to throw the engines away:

- There is a real package split: types, ratings, match simulation, sports-db.
- Dixon–Coles, formations, era profiles, and a large test suite already exist. The suite is not sufficient, but it is a base.
- Season calibration tests already encode a points-and-goals band worth keeping and tightening.

A pure refactor of the current views would spend the next phase preserving a fake Champions League and a 38-game assumption. A full rewrite of the rating maths before the data licence is settled would rate a pool the owner may have to delete. The sequence is: legal data decision, competition engine, new shell, then rating recalibration on the new pool.

### 5.2 Recommended architecture

```text
apps/game          React UI: draft, pitch, table, bracket, share
apps/api           Hono: auth, daily seeds, server simulation, rooms, community draft votes
packages/domain    competitions, schedules, tie-breaks, extra time — no DOM
packages/sim       current match-sim, cleaned up, pure functions
packages/era       played-era rules and environment profiles, separate from the draft-pool era filter
packages/lens      club, international, blended and best-context player versions
packages/ratings   current rating-engine, retargeted to licensed inputs
packages/data      snapshot loader, search index, quality checks
data/snapshots     versioned, licensed, compressed
```

Rules:

- The domain package can simulate a full competition in a unit test.
- The client may preview a result. Any leaderboard result is produced or replayed by the server from the seed and the picks.
- The browser loads an index first. Full season rows load for the club-season on screen.
- Competition formats are JSON, versioned by edition.
- The era of the competition being played supplies both its rules and its environment. It is stored separately from the era filter that limits the draft pool.
- Each player-season stores club-context and international-context inputs separately, so Club Version, International Version, a blend, and best-context can be computed without mixing the records.
- Draft-pool ratings stay fixed for a chosen lens. Era fit changes effective match performance, not the draft-pool rating.
- SPORTVERSE quizzes stay a separate route group or a separate app. They should not block the draft game’s load.

### 5.3 Stack, with versions checked on 29 December 2026

| Piece | Current repo | Recommended | Why |
| --- | --- | --- | --- |
| Language | TypeScript `^5.6.3` | TypeScript 7.1.2 | Current release, 17 Dec 2026. Upgrade after the new shell exists, not as a drive-by. |
| Bundler | Vite `^5.4.11` | Vite 8.4.6 | Current release, 24 Dec 2026. The lockfile audit includes Vite-era advisories. |
| UI | Vanilla TypeScript views | React 19.3.1 | The rebuild needs components, accessible controls, and a pitch that is shared across screens. |
| API | Hono, version pinned in the service lockfile | Hono 5.0.6 | Current release, 26 Dec 2026. Check its Node engine field before adopting; stay on the 4.x line if 5.x requires a Node version CI does not yet run. |
| Runtime | Node 20 in CI and Netlify docs | Node 24 maintenance LTS or Node 26 active LTS, after a compatibility check | Node 22 on this machine is maintenance. Do not stay on Node 20. |
| Tests | Vitest 2.1.9 | Current Vitest, aligned with the Vite upgrade | |
| Realtime | Socket.IO | Keep only if multiplayer is in the first public release | Otherwise defer. |
| Data | Chunked JSON in the static deploy | Versioned snapshots plus a search index | |

Do not adopt a new stack for its own sake. The current packages can stay TypeScript libraries consumed by the new app.

### 5.4 Milestones and acceptance checks

Add features after the fixes they depend on, and keep each addition optional or short enough to preserve the pace of the default loop. Fusion Draft remains a separate mode after the core loop works.

**Milestone 0 — Decisions and a clean baseline.**  
Owner decisions in §5.6. Freeze public deploys that ship scraped ratings if the owner wants a public game. Add CI that runs the current tests and records the two known failures. Record the approved feature decisions in §4.4 and §4.5, including the monetisation decision and the removal of Contracts.  
Acceptance: decisions written down; CI exists; the live hub’s false validation claim is removed or the deploy is marked private. Removing the claim is a product change and waits for the owner’s go-ahead. This audit did not make it.  
The recorded scope includes the approved monetisation rules and excludes Contracts.

**Milestone 1 — Free data snapshot.**  
Use the accepted free stack: Wikidata, English Wikipedia under CC BY-SA 4.0, openfootball, and the CC0/ODC-BY results sources, to feed the in-house ratings in Milestone 1B. Start with well-known clubs and seasons that have good records for squads, playing time and results. Store club-context and international-context records separately, and store edition rules and era-environment inputs needed by the played-era axis. Quality gates for names, competitions, and senior-only pools. Keep the club-season history and player records needed for Hidden gem clues and, later, Time machine and Fusion Draft.  
Acceptance: a manifest lists sources and licences; blank-name and missing-country gates pass; the draft pool loads from the snapshot; EA, SoFIFA, and Transfermarkt files are absent from the public artifact. CC0 and CC BY-SA rows are stored separately and credited. A sampled player has separate club and international inputs where the sources contain them. A sampled competition edition can be joined to its rules file and to an era-environment profile.  
A sampled club-season returns its actual squad members and the available age, appearances, and goals needed for Hidden gem clues.  
**July requirements and recovered ratings — acceptance.** Every club-season in the wheel catalogue has a readable real club name with no internal codes or junk entries such as “ZB Home”, belongs to a recognisable division, and contains the players recorded for that club and season; the club need not be a title contender. The snapshot catalogue lists every league and season with its squad, lineup and fixture coverage, and marks incomplete ones. The snapshot identifies the initial curated pool and records, for each club-season, the completeness of its squad, playing-time and results data. Final ratings are accepted in Milestone 1B.

**Milestone 1B — Realistic in-house ratings.**  
Approved by Tope on 29 December 2026. Ratings are the most important part of the game. This milestone follows the data snapshot, and the draft loop in Milestone 2 starts only after Tope signs off on these ratings. It implements the reconciled rating specification in §3.3 using only the free data stack in §4.7. The numeric thresholds below are the initial acceptance targets; Tope can revise them during calibration.

1. **Curated pool first.** Rate an initial pool of well-known clubs and seasons with good records, covering several recognisable leagues and eras.  
   Acceptance: every club-season released in the initial pool is in a reviewed catalogue; each has its actual squad, recorded appearances or starts for at least 90% of players who played, and enough match results to calculate team strength. Later expansions pass the same data gates and the rating checks below. The long-term goal of any sufficiently covered historical league and season remains unchanged.
2. **Team strength first, then players.** Derive each team’s strength for that season from its results and goals scored and conceded. Then rate players within the team using playing time, position-relevant output and age.  
   Acceptance: for sampled teams, the stored team strength reproduces from recorded results. Changing only team results cannot create circular feedback, because league strength never uses the game’s player ratings. With other inputs fixed, a regular starter with better position-relevant output rates above a comparable backup; a single cameo does not outrank a full season of equivalent play; age adjustments follow the published position-specific curve. Missing values remain missing.
3. **Position-specific judgement.** Publish separate scoring rules for goalkeepers, centre-backs, full-backs, defensive, central and attacking midfielders, wingers and strikers.  
   Acceptance: a reviewed test set for every position group shows that goals dominate neither goalkeeper nor defender ratings. Adding goals, all else equal, helps a striker more than a centre-back. Each player’s peak and card attributes use the position being rated, and goalkeepers use their own model.
4. **League and season normalisation.** Normalise within the same league, season and position, then apply the bounded league-strength adjustment from §3.3.  
   Acceptance: the breakdown shows the within-league value and the league adjustment separately. Identical relative performance gives the expected adjustment for a stronger or weaker league, within the documented bounds. League-strength tests reproduce the §3.3 worked example and handle disconnected leagues. Sparse leagues show low confidence instead of being treated as weak.
5. **Real recognition.** Use recorded Ballon d’Or placings, team-of-the-season selections, trophies and international caps from the free sources, tagged to the correct season and club or international context.  
   Acceptance: every recognition adjustment names its source and award, selection, trophy or caps. Better documented recognition does not lower a rating, and its effect is capped and reduced for very small contributions or duplicate credit. Adding club recognition does not change International Version; adding international caps does not change Club Version. Missing award data is not treated as proof that a player won nothing. Popularity alone does not change OVR.
6. **Spread-out scale.** Publish the rating bands for stars, regular starters and backups.  
   Acceptance: across the whole initial pool, no more than 2% of player-season ratings are 90 or above. In at least 90% of well-recorded club-seasons, the squad contains distinguishable star, starter and backup players according to those bands; weaker teams need not have an artificial star. No single integer covers more than 20% of players in a club-season with 15 or more rated players. The distribution is reported by position, league and era, and established stars are not systematically underrated.
7. **Human calibration.** Build a test set of at least 300 well-known players across positions, leagues and eras, including different seasons of some players, with expected pairwise orderings. Include prime-era Oblak, Sterling and Miranda. Tope and a few fans review the expected orderings before tuning. Reserve about one third of the players as an untouched test group.  
   Acceptance: orderings on which reviewers disagree are recorded and excluded from the mandatory tests. Tune on the tuning group until at least 95% of its agreed orderings match; then match at least 90% of agreed held-out orderings, and at least 85% within each broad position group. CI reruns the set after rating changes. After launch, every player card offers “Flag this rating”, which records the player, season, club or international version, rating, rating version and the player’s reason for human review. A flag never changes a rating automatically. The flag control is built in this milestone; if there is no server yet, flags are kept locally until server collection exists, and the public launch must have a working way to submit them.
8. **Confidence and explanation.** Every card shows confidence and opens an explanation of its rating.  
   Acceptance: an automated check of the whole released pool finds a confidence level, the player version, team strength, playing time, output, age, league adjustment, recognition and sources on each card. Dribbling and passing are explicitly labelled “estimate” wherever they are derived. Low-confidence club and international ratings use the separate context labels approved in §1.15.
9. **Historical backtests.** Replay complete historical seasons with the real teams and their player ratings.  
   Acceptance: use at least six well-covered seasons across at least three leagues and three different decades where the curated data allows; if the initial pool cannot meet that breadth, report the gap and get Tope’s agreement. Hold out at least two seasons from tuning. Run at least 1,000 replays per held-out season and compare average points, final-table rank, goals per game, wins and draws with the real season. On held-out data, the average rank correlation with real final tables and the match-outcome Brier score must both beat a baseline that rates every team equally, and simulated goals per game and draw rate must each be within 15% relative of the real values, or any approved exception must be documented. The report names the data and rating versions.

Milestone 2 begins after Tope approves the calibration and backtest reports. Later data expansions repeat the distribution, calibration and backtest checks.

**Milestone 2 — Draft loop on a phone and core Scouting.**  
Begin after Tope signs off on Milestone 1B, and use that milestone’s accepted ratings.  
Player version is selectable: Club Version, International Version, and the blend. Spin or equivalent club-season reveal, one pick, formation slots, two free respins, readable cards, saved XI. Core Scouting aids: two scouting reports per draft, each revealing the chosen year, team, or position dial of the next spin; player-chosen dial order; broad position roles; a small fixed free allowance for everyone. The initial hard mode disables aids and gives a higher score multiplier.  
Acceptance: a full XI can be drafted at 390px and at desktop; the pitch matches the picks; respin count decrements; first interaction does not wait on the full archive.  
Each unused preview matches the next spin; respinning discards the preview; a third scouting report is unavailable without another allowance; position dials only land on goalkeeper, defender, midfielder, or forward; the allowance is identical for all players; hard mode with no aids applies the higher multiplier. An automated full draft can ignore every aid and finish without extra interruptions.  
Switching the same player between Club Version and International Version changes the rating when the two records differ, and the card says which version was used. International Version draws from national-team context rather than a club wheel. A blend stays between the club and international ratings except for any documented synergy bonus.  
**July requirements — acceptance.** Across at least 100 seeded club drafts, every wheel result is a recognisable club shown by its real name, and every card offered comes from that exact club and season. A respin gives a different club-season whenever another eligible one exists. Every offered club-season can supply a player for an open position; if a rescue is ever needed, it does not consume a finite respin. The keepie-uppie loader appears on every loading screen in the app: a recognisable footballer juggling, in a seamless loop of about one second, with 10–12 frames, and a reduced-motion state. It disappears when loading finishes or fails.
**Approved draft and design decisions (§1.16) — acceptance.** After a spin, the full squad for the chosen team and season is displayed, and in the first round every player is selectable without first choosing a pitch slot. Later rounds grey out only players who cannot play any remaining open position. A player can be moved manually on the pitch to another position they can play; moving Reus from ST to CAM reopens ST, and moves to a position he cannot play are rejected. The first tap on a card flips it to a centred, fully readable and scrollable detail view without drafting; only the confirm button drafts the player, and closing the view leaves the draft unchanged. The hub and draft screens follow the Stitch `pro_animated` design as their visual base, use no AI-generated images, use faceless cards as the baseline while real photos are being explored separately, fill other image areas with useful information, and replace labels such as “INITIALIZE ARENA”, “COMMAND CENTER” and “CRC_OK” with football wording. The whole window is dark, and text is readable on every screen at 390px and desktop.  
**Approved features from the original chats (29 December 2026) — acceptance.**
- - **Default player version and smart blend:** before a draft, a club competition defaults to Club Version and a national-team tournament to International Version. In Draft Architect, a domestic-only scope defaults to the intelligent blend (85% club, 15% international), an international-only scope to International Version, and a mixed scope to a blend. Moving the blend slider immediately recalculates ratings when the two records differ; its endpoints show the pure club and pure international ratings. A manual choice is preserved through the draft, including after reload. Best-context rates each player by comparing their available club and international records and names the chosen context; a missing context is not invented.
- - **Separate international confidence:** store and display club and international confidence independently. A test player with well-covered club data and sparse international data shows a low-confidence international label only on the International Version; a blend shows which component is low-confidence; a player with the reverse coverage shows the club label.
- - **Faceless cards:** every player has a faceless card on the draft, detail and saved-squad screens, with a silhouette and pose, readable player information and rarity shown in the frame. Faceless cards are the baseline; real photos are being explored separately.

**Milestone 3 — One real league, club loyalty, and story recap.**  
The league is played in a chosen era of rules and environment, separate from the draft-pool era filter. A 20-team, 38-game double round-robin, full table, readable result, share card. Club loyalty as the chemistry system, with the same tiers for nations, and the required story recap.  
Acceptance: schedule invariants hold; the user’s position is on the table; the same seed replays to the same table; a centre-back’s goals match the event log.  
Automated tests check the 3-, 5-, and 7-player club and nation tiers and confirm that unlinked teams receive no penalty. Across thousands of simulations of the same team with and without links, the linked version wins measurably more. Each signature style measurably shifts a match statistic such as possession or goals conceded, and the result screen shows the links' contribution. Every completed run produces a short match-day story that agrees with its match events.  
The same drafted squad, same seed, and same opponent produce a measurably different result distribution when the played era’s environment changes, while the draft-pool ratings stay unchanged. The result records the played era, its rules edition, and its environment profile. Changing only the draft-pool era filter does not change the played era.  
**July requirements and recovered simulation — acceptance.** After any draft mode, including Spin & Build, the player can choose any historical league and season in the catalogue that has sufficient data, not only a fixed pair of examples. Every league-season that passes the documented coverage gate is playable with that season’s real clubs, season-correct squads and the correct league size. Before starting, the screen shows each league-season’s coverage; an incomplete league-season is clearly marked and is not filled with invented opponents such as “Solomon XI”. As more free data is added, those league-seasons become playable through the same catalogue.
A squad drafted from one era can play in a different simulation era. The simulation era defaults to the chosen opponent league-season and remains independent of the draft pool. Changing the draft-pool era leaves the chosen simulation era unchanged, and changing the simulation era changes effective match performance without changing draft-pool ratings. Tests cover at least two different draft eras and two different simulation eras.
The season is played game by game: each matchday reveals its results and updates the table before the next, and the final table contains every played match. Reloading mid-season restores the same matchday and results. Simulated seasons on the real snapshot report win, draw and loss rates, goals and points for elite, average and weak squads against comparable free historical results. Stronger squads finish better on average, and the review checks for draw-heavy seasons such as the July example of 4 wins, 29 draws and 5 losses. The ratings-to-team-strength bridge passes its held-out calibration report, or the release records that it is still uncalibrated. Formation tests confirm that mirroring swaps the two sides and that zone modifiers stay within bounds. The season screens use the Stitch visual base with football wording, and the keepie-uppie loader appears whenever a season loads.  
**Approved features from the original chats (29 December 2026) — acceptance.**
- - **Rules and conditions before kick-off:** before each competition starts, the screen shows the played edition’s rules and its environment together. Changing the played edition changes both, and the displayed values match the rules and environment saved with the result.
- - **Fit Report:** after each match, every player who played has a row showing base rating, effective match rating and the effects that explain the difference. Each row matches the values used in that match, and the base rating equals the draft-pool rating.
- - **Prime Powers Mode:** Realistic Era Simulation remains the default. In Prime Powers Mode, tests confirm that era-fit penalties, fatigue and attrition are all disabled. The selected mode is saved with the result, and the same seed and mode replay identically.
- - **Player version on the share card:** every downloaded season share card names the player version used for the ratings, including the percentages for a blend or the best-context label. If a squad contains cards from different saved versions, each card identifies its own version.

**Milestone 4 — Knockout rules and one domestic cup.**  
Extra time, penalties, single-leg and two-leg ties, era-correct away goals. FA Cup or Copa del Rey as the first cup. The required trophy cabinet and legacy mode.  
Acceptance: a drawn tie shows regulation, extra time, and shootout separately; the cup produces a champion; round names match the round.  
After a completed competition, the trophy cabinet retains the trophies, legendary players, and completed club sets across reloads. A winning team lets the player carry exactly one player into the next draft; a losing team does not unlock this carry-over.  
**Approved design — acceptance.** Cup brackets, match views and the trophy cabinet use the Stitch visual base with football wording. Every loading screen added in this milestone uses the keepie-uppie loader.  
**Approved features from the original chats (29 December 2026) — acceptance.**
- - **Historical Match Recreation:** a catalogue of real fixtures from the free data stack lets the player load a fixture’s conditions. Selecting one loads that fixture’s date, competition rules and era-environment profile, and the match result records the source fixture. A fixture whose conditions are editorial rather than measured says so.
- - **Era Lab editions:** the same saved squad can be compared across at least two editions of one competition, as well as across decades. The comparison labels each edition, uses that edition’s rules and environment, keeps the squad and draft-pool ratings unchanged, and reproduces the same results for the same seed.

**Milestone 5 — Fusion Draft, a separate mode.**  
Begin only after the core draft, league, and cup loop works. Build the separate Fusion Draft mode from §4.5, with a base-player spin, a second spin offering three abilities, separate outfield and goalkeeper attributes, before-and-after cards, Scouting aids on the second spin, possible downgrades, and a rare double fusion once per draft.  
Acceptance: Each round offers a base club-season player and then three abilities; outfield players have only the seven outfield attributes and goalkeepers have only the three goalkeeper attributes; the before-and-after card matches the recalculated overall rating; both upgrades and downgrades are possible; no more than one double fusion occurs per draft; the standard draft still plays unchanged.  
Automated tests document which simulation mechanic each attribute feeds. For every attribute, thousands of simulations with and without the borrowed attribute must measurably move the relevant statistic, including Finishing and conversion, Passing and chance creation, Dribbling and beating defenders or fouls won, and Defending and opponent chances.  
**Approved design — acceptance.** Fusion screens use the Stitch visual base with football wording, and every loading screen added in this milestone uses the keepie-uppie loader.

**Milestone 6 — Champions League, current format.**  
36-team league phase, play-off, two-legged knockouts, single-leg final, no away-goals decider. Additional dial controls: lock one dial and respin the others, trade-off picks, combining a team and a year across rounds, swapping a dial between two seen spins once per draft, and position constraints that an aid can ignore. Add a scouting budget with different prices for each aid.  
Acceptance: the user’s team plays 8 league-phase matches; advancement matches the 1–8, 9–24, 25–36 rules; a level aggregate goes to extra time.  
Locking a dial preserves it while the others respin; the player must choose between the two partial previews before seeing the rest of either; a banked team and year produce the intended combined pick when that combination exists; a second dial swap in the same draft is rejected; a position-ignoring aid removes the active position constraint; spending from the scouting budget deducts the correct price and cannot go below zero.  
Add Fusion in the normal draft, using the Fusion mechanics from Milestone 5: a rare random Fusion round, plus a Fusion aid bought with the scouting budget that is expensive like Time machine and usable once per draft.  
Acceptance for Fusion in the normal draft: over many normal drafts, the random Fusion round is rare; the Fusion aid deducts its scouting-budget cost and cannot be used a second time in the same draft; no player in the normal draft can be fused more than once; in daily challenges, every player gets the random Fusion round on the same spin, and the aid can only be bought with scouting points, never money. The separate Fusion Draft mode remains playable.

**Milestone 7 — International tournaments.**  
World Cup 2026 format first, then Euro, Copa, AFCON, and Gold Cup as separate format files. Weekly themes, Hidden gems, and the wildcard wheel. Also add hard-mode variants: show the next spin's club and season while hiding player ratings, or hide one dial until after the pick.  
Acceptance: each mode uses that competition’s team count, advancement, and extra-time rule; Copa 2028 does not ship unconfirmed knockout rules as if they were official.  
Every weekly-theme draft uses only players eligible for that theme, and the event closes when its week ends. Over many drafts, Hidden gems average about once per draft, sometimes never appear, and never exceed two; each is a real member of the spun club-season, its clues match that player's record, its rating appears only after picking, and the player may decline it. The wildcard wheel appears at most once per draft, is not guaranteed, and does not appear in daily challenges unless every player receives it on the same spin. Hidden ratings and blind dials remain hidden until their reveal point.  
**Recovered ratings — acceptance.** International Version uses the separate international strength index and only international records. A player without an international record is not given a copied club rating. International tournament screens and other added modes use the Stitch visual base with football wording, and their loading screens use the keepie-uppie loader.  
**Approved features from the original chats (29 December 2026) — acceptance.**
- - **Nation links:** an International Version squad displays nation links as its main chemistry. Tests confirm the existing 3-, 5- and 7-player tiers, the same boosts as club links, and no penalty for unlinked players. Tests also confirm that changing which links are displayed does not change the approved loyalty calculations.

**Milestone 8 — Trust.**  
Server-replayed daily scores, escaped rendering, locked-down API, honest methodology, real validation report. Daily and leaderboard fairness, the approved casual monetisation, two-spin choice, and position call.  
Acceptance: a client cannot place a daily score by posting an OVR; the hub shows pool counts that match the snapshot; any published RPS is between 0 and 1 and comes from the linked report.  
Two players on the same daily challenge receive the same spins and the same aids. Tests confirm that neither a rewarded ad nor the one-time purchase grants extra aids in daily challenges or leaderboards. In casual play, a completed optional rewarded ad grants one extra aid, with at most two such ads per draft, and skipping an ad grants no extra aid; the one-time purchase removes ads and grants those extras automatically; no individual aid is for sale; no forced ad interrupts a draft, and at most one short ad appears after the final result. Two-spin choice works once per draft, and position call always offers at least one player in a needed position.  
**Recovered validation — acceptance.** The published validation report gives RPS, Brier score and log-loss beside baselines on the same held-out free fixtures, lists every uncalibrated constant, and separates validation on real matches from hypothetical cross-era matchups. The league-strength model beats the equal-leagues baseline on held-out cross-league results before it is treated as validated.  
**Approved features from the original chats (29 December 2026) — acceptance.**
- - **Percentile share card:** the daily challenge share card shows the player’s percentile against other drafts for the same daily challenge. The server calculates it from verified results. Tests confirm that only comparable results from the same challenge are included, that the image matches the server value, and that no percentile is invented when there are no other results. Offline comparisons, if shown, are labelled as estimates.

**Milestone 9 — Social, only after the solo game is good.**  
Head-to-head on a shared seed, private mini-leagues, optional multiplayer draft. Community draft and Challenge a friend. Community draft uses the server for the shared daily draft, votes, deadlines, and simulated results.  
Acceptance: two clients with the same seed and the same picks get the same result from the server; a player cannot act for another seat.  
Multiple clients see the same community draft for a given day; the server stores and counts their votes, selects the shared team's players from those votes, rejects votes after voting closes, and serves the same simulated result to all viewers. A friend opening a challenge receives the exact same spins, and both completed teams can play each other.

**Milestone 10 — Depth modes.**  
Treble, survival, historical season challenge, half-time tactics. Rival manager, Transfer window, Time machine, late swap, gamble pick, streak rewards, captain's pick, What if, and light Manager moments and Dressing room.  
Acceptance: each mode has a rules page and a seeded replay test.  
Rival manager can be switched off; when enabled, the rival drafts from the same spins, takes players the user passed on, and meets the user in the final. Both mid-draft and mid-season transfers use one Transfer window flow, consume a player and an aid, and return a player from the offered short list. Time machine is the most expensive aid and moves one player to another season of that player's career, once per draft. Late swap works once per draft; a good-fit gamble pick earns a bonus respin; qualifying chemistry or formation streaks earn an extra aid; changing the captain changes the boost given to nearby players. What if replays the same team against a different era. Manager moments and Dressing room offer only two or three skippable one-tap choices per competition, and a playtest confirms that skipping them leaves the fast loop intact.

### 5.5 Risks

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Data licence | The current pool cannot be the public pool. | Decide the source before recalibrating ratings. |
| Trademark and likeness | Real competition names and faces are the fantasy, and they are also the legal exposure. | Descriptive titles and original art unless a licence is bought. |
| Rating trust | Players quit when a legend is rated like a squad player, or when every card is an 82. | Publish the formula; review anchors; show confidence. |
| Simulation trust | A fun scoreline with a false story, or a negative RPS on the hub, teaches players to ignore the engine. | One score, one event log, no validation badge until the report is real. |
| Scope | Cups, six international tournaments, multiplayer, and a platform economy will stall the draft loop. Too many new features could also slow drafting. | Ship draft plus one league before any second competition. Keep new aids optional, and build Fusion Draft only after the core loop works. |
| Rewarded ads and fairness | The 82-0 research shows that players object to paid respins, ad-gated respins, and pop-ups. Extra aids could also make competitive modes uneven. | Keep ads optional, retain the free allowance, never sell individual aids, and enforce equal spins and aids on daily challenges and leaderboards. |
| Performance | The current load downloads a huge archive. | Index first, details on demand. |
| Multiplayer security | The current room protocol trusts the client. | Do not open public rooms until seats, auth, and rate limits exist. |
| Doc drift | The bible says the game is finished. | The catalog and the tests are the source of truth; docs are generated or reviewed against them. |
| Historical formats | A single “Champions League” button will be wrong for some years. | Format files per edition, with a current-rules default. |

### 5.6 Decisions the owner should make

1. **Public or private.** A private prototype can keep experimenting. A public game cannot keep the current scraped ratings and Transfermarkt archive.
2. **Data budget — decided 29 December 2026: free stack.** Accepted: Wikidata (CC0), English Wikipedia (CC BY-SA 4.0), openfootball (CC0), martj42 international results (CC0), schochastics football-data (ODC-BY), and in-house ratings. A lawyer should confirm the share-alike handling before launch.
3. **Names and marks.** Real competition and club names with a disclaimer, or original names and art. This changes the legal review and the art direction.
4. **What “best” means for v1.** Recommended v1: draft, one domestic league, one cup, share card, daily seed. Champions League and the World Cup immediately after. Multiplayer after scores are server-side.
5. **Historical accuracy versus current rules.** Recommended default: current rules, with a historical-edition option once the format files exist.
6. **SPORTVERSE.** Keep quizzes in the same app, or split DraftBaller out. Splitting will make the draft game faster and easier to explain.
7. **Multiplayer in the first release.** Recommended: no. The lobby currently overclaims, and the room protocol is not safe to expose.
8. **Monetisation — decided 29 December 2026.** Approved: a small fixed free allowance for everyone; in casual play, players may opt in to watch one or two rewarded video ads per draft for an extra aid; a one-time purchase removes ads and grants those extras automatically. Aids are not sold individually. Daily challenges and leaderboards remain even. No forced ads during a draft; at most a short ad after the final result. The 82-0 backlash about paid respins and pop-ups remains context.
9. **Accounts.** Needed before cloud saves, daily leaderboards, or rewards. Not needed for a local first version.
10. **Host.** The live game is on Vercel. The docs still describe Netlify. Pick one, and make the data snapshot part of that deploy.
11. **Features — decided 29 December 2026.** Approved: Scouting and drafting aids, club loyalty as the chemistry system, Fusion Draft as a separate mode, and the approved and required features in §4.4 and §4.5. Contracts are dropped.

### 5.7 What “done” looks like

A new player opens the game on a phone, drafts an XI from historical club-seasons in a few minutes, chooses a league or a cup, watches a table or a bracket that follows the real rules, and shares a result a friend can try on the same seed. The ratings can be explained. The data can be published. The hub does not claim a validation score the report cannot support. That game does not exist yet. The prototype shows that the loop is worth building properly.

---

## Appendix — Audit notes

- Repository identified: `sportverse/` in Tope-s-Portfolio, as the owner suggested. The portfolio README and the SPORTVERSE case study describe the quiz platform more than the draft game.
- Featured draft data source: featured All-Time, Premier League, and International drafts, the wheel setup draft, the reload check, and Head-to-Head used the full browser chunks (42 chunks, 1,879,941 season rows). The local API remained on the fixture snapshot: `/api/sports/pool-counts` returned `seasonStatRows: 0` and `draftPlayers: 0`. No completed featured draft used fixture data.
- Same-tab reload: settled. After Instant Match saved the XI, reload kept the same `db_squad` payload (11 players) and Head-to-Head still ran. The XI is not saved merely by completing the draft.
- Reroll counter: still not observed to decrement in the UI. Code renders Respin only when eligible picks are 0 and `rerollsLeft > 0`, or when fallback is `respin_free`. Code decrements inside `useReroll`. The follow-up wheel draft never rendered the button.
- Console 404 on the Vite origin remains `http://127.0.0.1:5174/favicon.ico`. Multiplayer adds a second 404: `http://localhost:8792/ws/draft/`.
- Bot personalities: they do not change draft behaviour. They are not shown in the room, and bot picks use difficulty and seed only.
- Completed in the featured draft follow-up: featured preset spins for All-Time, Premier League, and International; Head-to-Head from the saved XI.
- Remaining modes data: browser modes used the full chunks. Daily submit and the multiplayer API used fixture season stats, because `season-stats.json` is absent and loading the real monolith into the API was not quick.
- Completed on a fresh browser: auction, blind, position-locked, daily, Era Lab, share.
- Not completed: snake, linear, multiplayer. Snake and linear freeze on the first legal pick. Multiplayer stays on the CREATING overlay because `/ws/draft` returns 404 and room creation never falls back to REST.
- NaN cause: room fallback mode omits `ratingLens` and `blendFactor`; `lensBlend` then computes `NaN`.
- Freeze cause: the pick handler runs `botAutoPickFromPool` synchronously, and each candidate rescoring filters the full pool. Confirmed with real OVRs after a valid preset.
- Local servers used for the playtest were Vite on port 5174 and the API on port 8792. The follow-up stops both before finishing.
- The daily submit wrote an untracked `sportverse/services/api/data/daily-leaderboard.json`. That runtime file is removed after the servers stop, so the working tree is left clean. No commit, push, pull request, or publish was made.
- Still unverified: a finished snake draft, a finished linear draft, and a two-client multiplayer draft.
- `ROADMAP.md` is a portfolio-wide roadmap, not a DraftBaller plan. `BUILD_LOG.md` records the phased build and is useful history. It is not evidence that the competition modes work.
