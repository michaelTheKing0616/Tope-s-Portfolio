# DRAFTBALLER — Next Implementation Roadmap

**Status:** Phases A–F (except F2 Potential lens) landed for solo MVP path (2026-07-26)  
**Owner:** Solo ship path (MacBook Air, zero-budget hosting)  
**Date:** 2026-07-26  
**Purpose:** Ordered next work that *pushes what we already have*, without breaking the calibrated score-first simulator.

---

## 0. Hard constraints (do not violate)

These are the product contract. Next steps must respect them.

| Constraint | Why it exists |
|---|---|
| **Dixon–Coles decides final score** | Season GPG (~2.3–3.6 mid, sane elite), draw share, OVR→points separation are guarded by `season-calibration.test.ts` |
| **Layer 2 narrates; it does not rewrite λ/μ** | Chemistry, identity, traits, synergy, open-play chains stay capped soft modifiers |
| **Client-side sim stays cheap** | 38-match seasons + mini leagues must stay browser-viable |
| **No loot / pay-to-win power** | Progression = cosmetics / unlocks / lenses, not OVR boosts |
| **Solo MVP modes first** | Quick Draft + Daily + Season remain the spine; real-time PvP stays deferred |

**Explicitly out of scope for this roadmap** (see §6):

- Free-running goals from xG (changes score authority)
- True ~120-possession emergent Markov engine
- Continuous manager personality sliders without a continuous tactic model
- LLM / essay-length match reports without periodized causal telemetry

---

## 1. Where we are now (baseline)

### Already strong

| Layer | What’s live |
|---|---|
| **Squad building** | Four-axis modes, wheel / snake / auction / blind, VORP bots, daily challenge, mini league, H2H |
| **Ratings** | EB-style pipeline, LSI / league adjustment knobs, rating cache versioning (`RATING_ENGINE_REVISION` + cal version) |
| **Layer 1 score** | Dixon–Coles + intelligence stack + aggregation bridge + season calibration tests |
| **Layer 2 story** | 85-phase loop, hidden xG, chase momentum, traits, set-piece chains, open-play chains, synergy graph |
| **Chemistry → sim quality** | `synergySimModifiers` (retention / chance creation / chance quality / press resistance) — not OVR pads |
| **Tactical identity** | `identityPhaseProfile` reshapes possession share, chance volume, set-piece lean, transition xG |
| **Virality hooks** | Daily beat-percentile + share card; season share card; mini-league / instant match CTAs after draft |

### Known gaps worth closing next

1. Match telemetry is **match-total**, not periodized → weak “first half story.”
2. Chances lack **causal tags** → hard to write honest short summaries.
3. Display chemistry (rating-engine / draftballer-core) and sim synergy still **tell two stories**.
4. Daily / share loop is live but can be deepened (formation on card, offline percentile estimate).
5. Draft equity helpers exist but are barely surfaced in UI.
6. Identity is a **5-enum preset**, not continuous sliders (correct for now).

---

## 2. Guiding principle for “next”

> **Make Layer 2 more legible and more decisive for drafting choices, without letting it become the score engine.**

Every phase below should answer at least one of:

- Does the player understand *why* the match felt that way?
- Does the draft decision (links, identity, formation) show up in the story?
- Does the viral / retention loop get sharper?
- Can we ship it without retuning Dixon–Coles?

If a task requires reopening λ/μ calibration as a prerequisite, it belongs in §6 (deferred), not here.

---

## 3. Implementation phases

### Phase A — Match memory (telemetry that unlocks narrative)

**Goal:** Store the signals a short match summary needs, without changing scores.

| ID | Task | Primary files | Acceptance criteria |
|---|---|---|---|
| A1 | **Period buckets** for phase stats (0–20 / 21–45 / 46–70 / 71–90) | `chance-model.ts`, `sim-engine.ts`, `sim-types.ts` | `MatchResultV2` exposes period possession + xG + shots; FT pulse can mention “controlled the opening” from data |
| A2 | **Causal chance tags** on open-play / set-piece outcomes | `open-play-chain.ts`, `set-piece.ts`, `sim-types.ts` | Each chance/goal event carries `cause?: "build_up" \| "transition" \| "set_piece" \| "chaos"` |
| A3 | **Score vs xG posture helper** | new small pure fn e.g. `match-story.ts` | Given goals + xG, returns `"clinical" \| "wasteful" \| "smash_and_grab" \| "even"` — used by summary, never alters score |
| A4 | Tests | `layer2-channels.test.ts` or new `match-story.test.ts` | Deterministic fixtures for period rollups + posture helper |

**Push after A:** Short structured match summary (Phase B) becomes honest instead of vibes.

**Do not in A:** Free conversion from xG; bumping `PHASES` “for realism.”

---

### Phase B — Short structured match report (not an essay)

**Goal:** 3–5 sentence spectator summary from Phase A telemetry.

| ID | Task | Primary files | Acceptance criteria |
|---|---|---|---|
| B1 | **`buildMatchSummary(result)`** discourse planner | new `match-summary.ts` | Returns `{ lede, turningPoint?, response?, decisive?, footer? }` from periods + causes + posture |
| B2 | Wire into H2H + season fixture detail + mini-league champion panel | `draftballer-h2h.ts`, `draftballer-season.ts`, `draftballer-mini-league.ts` | User sees a readable block under the scoreline; no raw xG numbers by default |
| B3 | Optional share-card line | `draftballer-share.ts` | One sentence from lede on season/daily cards when available |
| B4 | Keep season event trim honest | `season.ts` `selectFixtureStoryEvents` | Summary uses full match result before trim; fixture event list still capped |

**Template shape (example):**

1. Lede — control of first period + identity flavour  
2. Turning point — first goal cause (transition / set piece / build-up)  
3. Response — chase / formation change if present  
4. Decisive — late goal or clinical/wasteful posture  
5. Footer — chemistry headline if synergy score high  

**Push after B:** Share cards and Daily feel “alive”; drafting for links/identity has visible payoff.

**Do not in B:** LLM copy; 200-word essays; contradicting forced scorelines.

---

### Phase C — Unify chemistry story (draft ↔ sim)

**Goal:** One mental model: linked XI → better *play*, not fake OVR.

| ID | Task | Primary files | Acceptance criteria |
|---|---|---|---|
| C1 | Shared link inputs | `synergy-graph.ts`, rating-engine chemistry, `draftballer-core/chemistry.ts` | Document which package owns sim modifiers vs display badge; avoid double-counting into λ/μ |
| C2 | Pre-match chemistry panel | wheel/room complete + squad builder | Show top 3 links + expected sim channels (“retention / chance quality”) in plain language |
| C3 | Soft draft hint | bot optional / UI tooltip | “This ST links with your AM” without auto-picking for the human |
| C4 | Guardrail test | match-sim + rating-engine | Chemistry changes do **not** move Dixon–Coles target goals in a controlled fixture (same seed, chem on/off → same `goalRateModel` targets) |

**Push after C:** Synergy graph stops being a hidden spice; it becomes a draft skill.

---

### Phase D — Virality & fairness surfacing

**Goal:** Ship the GDD retention hooks we already half-built.

| ID | Task | Primary files | Acceptance criteria |
|---|---|---|---|
| D1 | Daily card richer payload | `draftballer-share.ts`, `draftballer-daily.ts` | Card includes mode title, OVR, beat%, rank, formation if known |
| D2 | Offline beat estimate | `draft-equity.ts` + daily UI | When API offline, estimate percentile vs local leaderboard cache / synthetic prior — labelled “estimated” |
| D3 | Snake seat equity readout | room lobby / pre-draft | “Pick equity: seat 1 vs seat 2” using `snakeSeatEquity` — transparency only (no currency yet) |
| D4 | Auction fair-value chip | `draftballer-auction.ts` | Optional “suggested ~N” from `vorpAuctionFairPrice` for the human (bot already uses it) |
| D5 | Quick Draft share after mini-league / H2H | share helpers | One-tap PNG after instant match |

**Push after D:** Daily / auction / snake feel studio-grade without new infra.

---

### Phase E — Identity depth (still presets, not sliders)

**Goal:** Make the five identities feel more distinct in Layer 2 only.

| ID | Task | Primary files | Acceptance criteria |
|---|---|---|---|
| E1 | Identity × formation interaction table | `chance-model.ts` / small `identity-tactics.ts` | Documented modifiers; e.g. `counter` + deep block formation slightly lowers possession bias further |
| E2 | Rival bot identity picker | opponent generation / H2H | Rivals not always `balanced`; weighted by squad shape |
| E3 | Mid-match chase uses real formations | `sim-engine.ts` | Replace hard toggle `4-4-2`↔`4-3-3` with next formation from a small chase map for the active identity |
| E4 | Calibration smoke | `season-calibration.test.ts` | Still green after E1–E3; if not, revert Layer-2 magnitudes before touching λ/μ |

**Push after E:** “Authentic gameplay” philosophy is visible without opening slider hell.

**Do not in E:** Continuous Possession/Tempo/Press sliders (see §6).

---

### Phase F — Content / mode growth (solo MVP path)

**Goal:** Grow replayability from the four-axis system without PvP infra.

| ID | Task | Notes |
|---|---|---|
| F1 | Second Rating Lens: Peak-Season Form | Data-layer; reuse OVR pipeline |
| F2 | Optional “Potential” lens (age-curve) | Only after peak lens ships; fit per position group |
| F3 | Daily leaderboard polish | Streak badge, share copy A/B, timezone clarity (UTC already) |
| F4 | Mini-league uses drafted rival when available | Persist bot XI from snake/auction room into mini-league field |
| F5 | One tight new preset pack | Era × scope bundles marketed as “infinite draft, one database” |

**Push after F:** Retention without WebSockets.

---

## 4. Recommended ship order (default)

```text
A (telemetry) → B (short summary) → C (chemistry unify)
        ↘ D (virality/fairness) can parallelize after A1
E (identity depth) after C4 guardrail
F (content lenses) anytime ratings pipeline is quiet
```

**Suggested first sprint (1 focused pass):**

1. A1 + A2 + A3 + A4 ✅  
2. B1 + B2 ✅  
3. D1 + D3 ✅  

That triad maximizes “feels more real” + “more shareable” with minimal calibration risk.

**Landed next:** C1–C4 ✅, E1–E3 ✅, D2/D4/D5 ✅, F1/F3/F4/F5 ✅.

| ID | Status |
|---|---|
| D2 Offline beat% | ✅ `estimateDailyBeat` + daily UI fallback |
| D4 Auction fair chip | ✅ Suggested ~N + FAIR bid button |
| D5 H2H share | ✅ PNG + clipboard after instant match |
| F1 Peak-Season Form | ✅ preset `peak-season-form` (+ `season-form-2023`) |
| F3 Daily polish | ✅ streak in share, UTC footer, estimated Beat% |
| F4 Drafted rival in mini-league | ✅ `saveDraftRival` / `loadDraftRival` from snake/auction/blind |
| F5 Preset packs | ✅ `pack-euro-peaks`, `pack-ucl-nights` |
| F2 Potential age-curve | Deferred (no age-curve engine yet) |
| E4 Calibration watch | Keep green when touching Layer 2 |

---

## 5. Definition of done (per phase)

A phase is done when:

- [ ] Unit tests for new pure helpers are green  
- [ ] `season-calibration.test.ts` still passes (if sim-engine touched)  
- [ ] `sim-v2.test.ts` / `layer2-channels.test.ts` still pass  
- [ ] UI path exists for a human to *see* the change (no dead modules)  
- [ ] No new path feeds chemistry/identity into λ/μ without an explicit design note  

---

## 6. Deferred (and what would unblock them)

| Deferred idea | Why not now | Unblock condition |
|---|---|---|
| Free-running xG → goals | Breaks score authority; blows GPG/draw bands | Separate conversion model targeting ΣxG ≈ λ+μ, or dual-mode “sandbox sim” behind a flag with its own calibration suite |
| ~120 emergent possessions | Needs possession state machine + restart model | Periodized telemetry (A) proven; then design possession FSM as opt-in narrative density, still slot-gated |
| Manager personality sliders | No continuous tactic manifold; calibration explosion | Map sliders → legal identity vectors; presets become named points; E-phase interactions stable |
| Essay-length reports | Needs A+B first; risk of exposing score/xG tension | Ship B short summary; add discourse only when period+cause tags are trustworthy |
| Real-time PvP draft | Infra vs solo ROI | After Daily viral loop is proven live |
| 23-man Ultimate / XP season economy | Scope | After Quick Draft + Daily + summary loop feel finished |

---

## 7. File map (quick orientation)

| Area | Paths |
|---|---|
| Score authority | `packages/match-sim/src/dixon-coles.ts`, `match-rates.ts`, `match-intelligence.ts` |
| Layer 2 loop | `packages/match-sim/src/sim-engine.ts` |
| Chemistry channels | `packages/match-sim/src/synergy-graph.ts` |
| Identity channels | `packages/match-sim/src/chance-model.ts` (`identityPhaseProfile`) |
| Chains | `packages/match-sim/src/open-play-chain.ts`, `set-piece.ts` |
| Calibration | `packages/match-sim/src/season-calibration.test.ts` |
| Draft equity / daily math | `packages/draftballer-core/src/draft-equity.ts` |
| Auction VORP | `packages/draftballer-core/src/draft-auction.ts` |
| Daily / share UI | `apps/web/src/views/draftballer-daily.ts`, `draftballer-share.ts` |
| Types | `packages/draftballer-types/src/sim-types.ts` |

---

## 8. Success metrics (product, not vanity)

After Phases A–D land:

1. **Comprehension** — player can explain a loss in one sentence that matches the summary (not “scripted”).  
2. **Draft skill** — linked XIs show higher synergy pulse / better story outcomes at same OVR (score distribution unchanged).  
3. **Share rate** — Daily share card used without needing API literacy.  
4. **Calibration** — season bands unchanged; no draw-grind regression.  
5. **Performance** — 38-match season still feels instant on mid-tier hardware.

---

## 9. One-line north star for the next quarter

**Make the score-first engine feel like football by giving players periodized truth, causal stories, and chemistry they can draft for — without ever letting the story steal the scoreboard.**
