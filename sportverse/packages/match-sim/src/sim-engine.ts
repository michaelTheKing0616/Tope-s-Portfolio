import type {
  ExtendedMatchEvent,
  FitReportLine,
  MatchResultV2,
  PlayerSimState,
  SimMatchConfig,
  SimSquadInput,
  SimSquadInputV2,
  ZoneOverloadEvent,
} from "@sportverse/draftballer-types";
import { DEFAULT_SIM_CONFIG, PRIME_POWERS_CONFIG } from "@sportverse/draftballer-types";
import { createRng, type Rng } from "./rng.js";
import { squadStrengths } from "./squad.js";
import { resolveEraProfile } from "./era-profiles.js";
import { computePlayerMeta } from "./player-meta.js";
import {
  buildFitSummary,
  computeFitTerms,
  effectiveAttributes,
  effectiveOvrForPosition,
  fatigueTollProbability,
  pickPhaseZone,
  playerPeakEraId,
} from "./fit-model.js";
import {
  commentaryForV2,
  fitCommentary,
  momentumCommentary,
  overloadCommentary,
  tacticalPreviewHeadline,
} from "./commentary-v2.js";
import {
  buildCommentaryProfile,
  seededCardCommentary,
  seededChanceCommentary,
  seededFatigueCommentary,
  seededFulltimeCommentary,
  seededGoalCommentary,
  seededInjuryCommentary,
  seededKickoffCommentary,
  seededSaveCommentary,
} from "./commentary-seeded.js";
import { getFormation, zoneOverloadModifier } from "./formations.js";
import { assignPlayersToFormationSlots, roleFitModifier } from "./role-fit.js";
import { resolveWeather } from "./weather.js";
import { simulatePenaltyShootout } from "./penalties.js";
import { computeMatchGoalRates } from "./match-rates.js";
import { sampleDixonColesScore } from "./dixon-coles.js";
import type { TacticalIdentity } from "@sportverse/draftballer-types";
import {
  chaseIntensity,
  consumeGoalSlot,
  dueGoalSlot,
  emptyPhaseStats,
  identityPhaseProfile,
  isBigChance,
  sampleChanceXg,
  scheduleGoalMinutes,
  summarizeMatchStats,
} from "./chance-model.js";
import {
  seededBigChanceCommentary,
  seededFulltimePulseCommentary,
} from "./commentary-seeded.js";
import {
  buildSquadSynergy,
  pickLinkedScorer,
  synergySimModifiers,
} from "./synergy-graph.js";
import {
  buildPersonaMap,
  squadSetPieceThreat,
  traitScorerWeight,
  traitXgBias,
  type PlayerMatchPersona,
} from "./player-traits.js";
import { pickSetPieceKind, resolveSetPiece, shouldTriggerSetPiece } from "./set-piece.js";
import { resolveOpenPlayChain } from "./open-play-chain.js";
import {
  buildMatchSummary,
  buildPeriodPulses,
  emptyPeriodAccumulators,
  matchPeriodIndex,
  openPlayCauseForIdentity,
} from "./match-story.js";
import { chaseFormationForIdentity, identityFormationBias } from "./identity-tactics.js";

/** Phase density for Layer-2 possession loop (score targets still come from Dixon–Coles). */
const PHASES = 85;
const MOMENTUM_DECAY = 0.92;

/** Small α boost from tactical identity (Sim Engine v2 §3). */
function tacticalAttackBoost(identity: TacticalIdentity): number {
  switch (identity) {
    case "high_press":
      return 0.05;
    case "counter":
      return 0.03;
    case "possession":
      return 0.02;
    case "route_one":
      return -0.02;
    default:
      return 0;
  }
}

function initPlayerStates(players: SimSquadInput["players"], carry?: Map<string, number>): Map<string, PlayerSimState> {
  const map = new Map<string, PlayerSimState>();
  for (const p of players) {
    const carryFatigue = carry?.get(p.playerId) ?? 0;
    map.set(p.playerId, {
      playerId: p.playerId,
      fatigueMultiplier: Math.max(0.7, 1 - carryFatigue * 0.05),
      injured: false,
      sentOff: false,
      carryFatigue,
    });
  }
  return map;
}

function pickScorer(
  squad: SimSquadInput,
  rng: Rng,
  personas?: Map<string, PlayerMatchPersona>,
): SimSquadInput["players"][number] {
  const attackers = squad.players.filter((p) => ["ST", "W", "AM", "CM"].includes(p.position));
  const pool = attackers.length ? attackers : squad.players;
  const weights = pool.map((p) =>
    traitScorerWeight(personas?.get(p.playerId), p.attributes.sho + p.ovr * 0.3),
  );
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i]!;
    if (roll <= 0) return pool[i]!;
  }
  return pool[0]!;
}

function profileFor(
  player: SimSquadInput["players"][number],
  statsFor?: (playerId: string) => import("@sportverse/sports-db").PlayerSeasonStat[],
) {
  if (!statsFor) return null;
  const stats = statsFor(player.playerId);
  return buildCommentaryProfile(stats, player.position === "GK");
}

function eventCommentary(
  type: "goal" | "chance_missed" | "shot_saved" | "big_chance",
  scorer: SimSquadInput["players"][number],
  minute: number,
  statsFor?: (playerId: string) => import("@sportverse/sports-db").PlayerSeasonStat[],
  xg?: number,
): string {
  const profile = profileFor(scorer, statsFor);
  if (type === "big_chance") {
    if (profile) return seededBigChanceCommentary(scorer.name, minute, profile, xg);
    return `${minute}' Big chance! ${scorer.name} — this has to go in…`;
  }
  if (profile) {
    if (type === "goal") return seededGoalCommentary(scorer.name, minute, profile);
    if (type === "chance_missed") return seededChanceCommentary(scorer.name, minute, profile);
    return seededSaveCommentary(scorer.name, minute, profile);
  }
  return commentaryForV2(type, scorer.name, minute);
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function activeCount(states: Map<string, PlayerSimState>): number {
  let n = 0;
  for (const s of states.values()) if (!s.sentOff && !s.injured) n++;
  return n;
}

export interface SimulateMatchOptions {
  config?: Partial<SimMatchConfig>;
  statsFor?: (playerId: string) => import("@sportverse/sports-db").PlayerSeasonStat[];
  carryFatigueHome?: Map<string, number>;
  carryFatigueAway?: Map<string, number>;
}

/** Simulation Intelligence Engine v2 + Formation overload (§2, §3). */
export function simulateMatchV2(
  home: SimSquadInput | SimSquadInputV2,
  away: SimSquadInput | SimSquadInputV2,
  seed: string,
  matchday: number,
  options: SimulateMatchOptions = {},
): MatchResultV2 {
  const config: SimMatchConfig = { ...DEFAULT_SIM_CONFIG, ...options.config };
  const rng = createRng(`${seed}:md${matchday}:v2`);

  if (config.simulationMode === "prime_powers") {
    return simulatePrimePowersSync(home, away, seed, matchday);
  }

  const era = resolveEraProfile(
    config.eraContext,
    (home as SimSquadInputV2).draftMode?.decade,
    (away as SimSquadInputV2).draftMode?.decade,
  );
  const weather = resolveWeather(config.weather, rng);
  const formHome = config.formationHomeId ?? (home as SimSquadInputV2).formationId ?? "4-4-2";
  const formAway = config.formationAwayId ?? (away as SimSquadInputV2).formationId ?? "4-4-2";
  // Callers (season / H2H) should set identities per venue side; squad field is fallback.
  const identityHome =
    config.tacticalIdentityHome ?? (home as SimSquadInputV2).tacticalIdentity ?? "balanced";
  const identityAway =
    config.tacticalIdentityAway ?? (away as SimSquadInputV2).tacticalIdentity ?? "balanced";
  const formBiasHome = identityFormationBias(identityHome, formHome);
  const formBiasAway = identityFormationBias(identityAway, formAway);
  const statsFor = options.statsFor ?? (() => []);

  const homeStates = initPlayerStates(home.players, options.carryFatigueHome);
  const awayStates = initPlayerStates(away.players, options.carryFatigueAway);

  const homeMeta = home.players.map((p) => computePlayerMeta(p, statsFor(p.playerId), p.breakdown.awardBonus));
  const awayMeta = away.players.map((p) => computePlayerMeta(p, statsFor(p.playerId), p.breakdown.awardBonus));
  const avgTriHome =
    homeMeta.reduce((s, m) => s + m.technicalRelianceIndex, 0) / Math.max(1, homeMeta.length);
  const avgTriAway =
    awayMeta.reduce((s, m) => s + m.technicalRelianceIndex, 0) / Math.max(1, awayMeta.length);

  const homeAssignments = assignPlayersToFormationSlots(home.players, formHome, getFormation);
  const awayAssignments = assignPlayersToFormationSlots(away.players, formAway, getFormation);

  const effectiveHome = home.players.map((p, i) => {
    const peakEraId = playerPeakEraId(statsFor(p.playerId));
    const terms = computeFitTerms(era, p.attributes, homeMeta[i]!, identityHome, peakEraId);
    const slot = homeAssignments.get(p.playerId);
    const roleMod = slot ? roleFitModifier(p, slot) : 0;
    const attrs = effectiveAttributes(p.attributes, terms, 1, 1, 0, roleMod);
    return {
      ...p,
      attributes: attrs,
      ovr: effectiveOvrForPosition(p.ovr, p.attributes, attrs, p.position),
      _anachronism: Math.abs(terms.anachronismTerm),
    };
  });
  const effectiveAway = away.players.map((p, i) => {
    const peakEraId = playerPeakEraId(statsFor(p.playerId));
    const terms = computeFitTerms(era, p.attributes, awayMeta[i]!, identityAway, peakEraId);
    const slot = awayAssignments.get(p.playerId);
    const roleMod = slot ? roleFitModifier(p, slot) : 0;
    const attrs = effectiveAttributes(p.attributes, terms, 1, 1, 0, roleMod);
    return {
      ...p,
      attributes: attrs,
      ovr: effectiveOvrForPosition(p.ovr, p.attributes, attrs, p.position),
      _anachronism: Math.abs(terms.anachronismTerm),
    };
  });

  const homeEraFriction =
    effectiveHome.reduce((s, p) => s + ((p as { _anachronism?: number })._anachronism ?? 0), 0) /
    Math.max(1, effectiveHome.length);
  const awayEraFriction =
    effectiveAway.reduce((s, p) => s + ((p as { _anachronism?: number })._anachronism ?? 0), 0) /
    Math.max(1, effectiveAway.length);

  let activeFormHome = formHome;
  let activeFormAway = formAway;
  let homeFormationChanges = 0;
  let awayFormationChanges = 0;

  let momentum = 0;
  let homeGoals = 0;
  let awayGoals = 0;

  const goalRates = computeMatchGoalRates({
    homePlayers: effectiveHome,
    awayPlayers: effectiveAway,
    formationHomeId: formHome,
    formationAwayId: formAway,
    homeAdvantage: config.venue.homeAdvantage,
    era,
    tacticalIdentityHome: identityHome,
    tacticalIdentityAway: identityAway,
    tacticalAttackBoostHome: tacticalAttackBoost(identityHome),
    tacticalAttackBoostAway: tacticalAttackBoost(identityAway),
    homeEraFriction,
    awayEraFriction,
  });
  let [targetHomeGoals, targetAwayGoals] = sampleDixonColesScore(
    goalRates.lambda,
    goalRates.mu,
    rng,
    goalRates.rho,
  );
  // Draw break — authentic football clusters around 1-0 / 2-1 / 2-0, not endless 0-0 / 1-1.
  // Hidden xG stays in λ/μ; we only nudge sampled draws when the rates aren't a coin flip.
  const rateGap = Math.abs(goalRates.lambda - goalRates.mu);
  const totalRate = goalRates.lambda + goalRates.mu;
  if (targetHomeGoals === targetAwayGoals) {
    const nilNil = targetHomeGoals === 0;
    const breakP = nilNil
      ? Math.min(0.8, 0.3 + totalRate * 0.12 + rateGap * 0.22)
      : rateGap >= 0.4
        ? Math.min(0.72, 0.24 + rateGap * 0.35)
        : rateGap >= 0.22
          ? 0.2
          : 0;
    if (breakP > 0 && rng() < breakP) {
      [targetHomeGoals, targetAwayGoals] = sampleDixonColesScore(
        goalRates.lambda,
        goalRates.mu,
        rng,
        goalRates.rho,
      );
      if (targetHomeGoals === targetAwayGoals) {
        if (goalRates.lambda >= goalRates.mu) targetHomeGoals += 1;
        else targetAwayGoals += 1;
      }
    }
  }
  const events: ExtendedMatchEvent[] = [];
  const zoneEvents: ZoneOverloadEvent[] = [];
  const phaseStats = emptyPhaseStats();
  const periodAcc = emptyPeriodAccumulators();
  const homeGoalSlots = scheduleGoalMinutes(targetHomeGoals, rng);
  const awayGoalSlots = scheduleGoalMinutes(targetAwayGoals, rng);
  const homeSynergy = buildSquadSynergy(effectiveHome);
  const awaySynergy = buildSquadSynergy(effectiveAway);
  const chemHome = synergySimModifiers(homeSynergy);
  const chemAway = synergySimModifiers(awaySynergy);
  const homeIdentityProfile = identityPhaseProfile(identityHome);
  const awayIdentityProfile = identityPhaseProfile(identityAway);
  const homePersonas = buildPersonaMap(effectiveHome);
  const awayPersonas = buildPersonaMap(effectiveAway);
  const homeSpThreat = squadSetPieceThreat(homePersonas);
  const awaySpThreat = squadSetPieceThreat(awayPersonas);
  // Kickoff effective OVRs — same values that drive goal rates (not chance-loop noise).
  const fitAccum = new Map<string, { base: number; eff: number; name: string }>();
  for (const p of home.players) {
    const eff = effectiveHome.find((e) => e.playerId === p.playerId);
    fitAccum.set(p.playerId, { base: p.ovr, eff: eff?.ovr ?? p.ovr, name: p.name });
  }
  for (const p of away.players) {
    const eff = effectiveAway.find((e) => e.playerId === p.playerId);
    fitAccum.set(p.playerId, { base: p.ovr, eff: eff?.ovr ?? p.ovr, name: p.name });
  }

  events.push({
    minute: 0,
    type: "kickoff",
    team: "home",
    text: options.statsFor
      ? seededKickoffCommentary(era.label, home.name ?? "Home", away.name ?? "Away")
      : commentaryForV2("kickoff", undefined, undefined, era.label),
  });
  if (homeSynergy.headline) {
    events.push({
      minute: 0,
      type: "synergy",
      team: "home",
      text: `${home.name ?? "Home"} chemistry: ${homeSynergy.headline}.`,
    });
  }
  if (awaySynergy.headline) {
    events.push({
      minute: 0,
      type: "synergy",
      team: "away",
      text: `${away.name ?? "Away"} chemistry: ${awaySynergy.headline}.`,
    });
  }

  for (let phase = 0; phase < PHASES; phase++) {
    momentum *= MOMENTUM_DECAY;
    const minute = Math.min(90, Math.floor((phase / PHASES) * 90) + 1);

    if (
      config.allowMidmatchFormationChange &&
      phase === Math.floor(PHASES / 2) &&
      homeGoals <= awayGoals - 2 &&
      homeFormationChanges < 1
    ) {
      activeFormHome = chaseFormationForIdentity(identityHome, activeFormHome);
      homeFormationChanges++;
      events.push({
        minute,
        type: "momentum_swing",
        team: "home",
        text: `${home.name} switches to ${activeFormHome} — chasing the game.`,
      });
    }
    if (
      config.allowMidmatchFormationChange &&
      phase === Math.floor(PHASES / 2) &&
      awayGoals <= homeGoals - 2 &&
      awayFormationChanges < 1
    ) {
      activeFormAway = chaseFormationForIdentity(identityAway, activeFormAway);
      awayFormationChanges++;
      events.push({
        minute,
        type: "momentum_swing",
        team: "away",
        text: `${away.name} switches to ${activeFormAway} — chasing the game.`,
      });
    }

    const homeCount = activeCount(homeStates);
    const awayCount = activeCount(awayStates);
    const homeSquad = {
      ...home,
      players: effectiveHome.filter((p) => {
        const st = homeStates.get(p.playerId);
        return st && !st.sentOff && !st.injured;
      }),
    };
    const awaySquad = {
      ...away,
      players: effectiveAway.filter((p) => {
        const st = awayStates.get(p.playerId);
        return st && !st.sentOff && !st.injured;
      }),
    };

    applyFatigueTolls(home, homeStates, homeMeta, era, weather.fatigueMultiplier, rng, events, minute, "home", options.statsFor);
    applyFatigueTolls(away, awayStates, awayMeta, era, weather.fatigueMultiplier, rng, events, minute, "away", options.statsFor);

    const homeStr = squadStrengths(homeSquad.players);
    const awayStr = squadStrengths(awaySquad.players);
    const numAdvHome = homeCount / Math.max(1, awayCount);
    const numAdvAway = awayCount / Math.max(1, homeCount);
    const chaseHome = chaseIntensity(homeGoals - awayGoals, minute);
    const chaseAway = chaseIntensity(awayGoals - homeGoals, minute);

    const pressVsHome = identityAway === "high_press" ? chemHome.pressResistance : 0;
    const pressVsAway = identityHome === "high_press" ? chemAway.pressResistance : 0;

    let homePossession =
      rng() <
      sigmoid(
        (homeStr.midfield * numAdvHome - awayStr.midfield * numAdvAway) / 12 +
          (config.venue.homeAdvantage ? 0.15 : 0) +
          momentum / 200 +
          (chaseHome - chaseAway) * 1.4 +
          (chemHome.retention - chemAway.retention) * 2.5 +
          (pressVsHome - pressVsAway) * 1.2 +
          (homeIdentityProfile.possessionBias - awayIdentityProfile.possessionBias) +
          (formBiasHome.possessionBias - formBiasAway.possessionBias),
      );

    const periodIdx = matchPeriodIndex(minute);
    const periodBucket = periodAcc[periodIdx]!;
    if (homePossession) {
      phaseStats.possessionHomePhases++;
      periodBucket.possessionHome++;
    } else {
      phaseStats.possessionAwayPhases++;
      periodBucket.possessionAway++;
    }

    const atkIdentity = homePossession ? identityHome : identityAway;
    const atkIdentityProfile = homePossession ? homeIdentityProfile : awayIdentityProfile;
    const atkFormBias = homePossession ? formBiasHome : formBiasAway;
    const zone = pickPhaseZone(atkIdentity, rng);
    const atkForm = homePossession ? activeFormHome : activeFormAway;
    const defForm = homePossession ? activeFormAway : activeFormHome;
    const zMod = zoneOverloadModifier(atkForm, defForm, zone);
    if (Math.abs(zMod) >= 0.08) {
      const atkName = (homePossession ? home.name : away.name) ?? "Attackers";
      zoneEvents.push({
        minute,
        zone,
        team: homePossession ? "home" : "away",
        overloadDelta: Math.round(zMod * 100) / 100,
        text: overloadCommentary(atkName, zone, zMod, atkForm, defForm),
      });
    }

    const atk = homePossession ? homeStr : awayStr;
    const def = homePossession ? awayStr : homeStr;
    const atkSquad = homePossession ? homeSquad : awaySquad;
    const team = homePossession ? "home" : "away";
    const slots = homePossession ? homeGoalSlots : awayGoalSlots;
    const teamChase = homePossession ? chaseHome : chaseAway;
    const teamChem = homePossession ? chemHome : chemAway;
    const teamSynergy = homePossession ? homeSynergy : awaySynergy;
    const teamPersonas = homePossession ? homePersonas : awayPersonas;
    const teamSpThreat = homePossession ? homeSpThreat : awaySpThreat;

    const momBoost = 1 + (homePossession ? momentum : -momentum) / 250 + teamChase;
    const chaos = 1 + (1 - era.tactical_sophistication) * (rng() - 0.5) * 0.4;
    const dueSoon = dueGoalSlot(slots, minute);

    // Set-piece sequences — narrative dead-ball stories that can spend a due goal slot.
    if (
      shouldTriggerSetPiece({
        minute,
        chase: teamChase + atkIdentityProfile.setPieceBias + atkFormBias.setPieceBias,
        setPieceThreat: teamSpThreat,
        dueSoon,
        rng,
      })
    ) {
      const teamCurrent = homePossession ? homeGoals : awayGoals;
      const teamTarget = homePossession ? targetHomeGoals : targetAwayGoals;
      const canScore = teamCurrent < teamTarget && slots.length > 0;
      const sp = resolveSetPiece({
        kind: pickSetPieceKind(rng),
        minute,
        team,
        attackers: atkSquad.players,
        personas: teamPersonas,
        canScore,
        dueSoon,
        rng,
        goalText: (scorer, m, x) => eventCommentary("goal", scorer, m, options.statsFor, x),
      });
      events.push(...sp.events);
      if (homePossession) {
        phaseStats.chancesHome++;
        phaseStats.xGHome += sp.xg;
        periodBucket.xGHome += sp.xg;
        if (sp.scored) {
          homeGoals++;
          consumeGoalSlot(slots);
          momentum += 20;
          phaseStats.shotsHome++;
          periodBucket.shotsHome++;
        } else if (sp.xg >= 0.2) {
          phaseStats.shotsHome++;
          periodBucket.shotsHome++;
          if (isBigChance(sp.xg)) phaseStats.bigChancesHome++;
        }
      } else {
        phaseStats.chancesAway++;
        phaseStats.xGAway += sp.xg;
        periodBucket.xGAway += sp.xg;
        if (sp.scored) {
          awayGoals++;
          consumeGoalSlot(slots);
          momentum -= 20;
          phaseStats.shotsAway++;
          periodBucket.shotsAway++;
        } else if (sp.xg >= 0.2) {
          phaseStats.shotsAway++;
          periodBucket.shotsAway++;
          if (isBigChance(sp.xg)) phaseStats.bigChancesAway++;
        }
      }
      continue;
    }

    // Due goal slots force a chance window so goals land on-script, not 89' dumps.
    const chanceProb =
      (dueSoon
        ? 0.92
        : sigmoid((atk.attack * momBoost * chaos - def.defense) / 14) * weather.chanceMultiplier) *
      (1 + teamChem.chanceCreation) *
      atkIdentityProfile.chanceVolumeMult *
      atkFormBias.chanceVolumeMult;
    if (!dueSoon && rng() > Math.min(0.95, chanceProb * 0.88)) continue;

    if (homePossession) phaseStats.chancesHome++;
    else phaseStats.chancesAway++;

    const linked = pickLinkedScorer(atkSquad.players, atkSquad.players, teamSynergy, rng);
    const scorer = linked ?? pickScorer(atkSquad, rng, teamPersonas);
    const scorerPersona = teamPersonas.get(scorer.playerId);

    const xg = Math.min(
      0.72,
      sampleChanceXg({
        attack: atk.attack,
        defense: def.defense,
        gk: def.gk,
        zoneMod: zMod,
        momentumBoost: momBoost,
        identityBias:
          atkIdentityProfile.xgBias +
          atkIdentityProfile.transitionXgBonus +
          teamChase * 0.5 +
          teamChem.chanceQuality,
        rng,
      }) + traitXgBias(scorerPersona, "open"),
    );

    const teamCurrent = homePossession ? homeGoals : awayGoals;
    const teamTarget = homePossession ? targetHomeGoals : targetAwayGoals;
    const canScore =
      teamCurrent < teamTarget &&
      slots.length > 0 &&
      (dueSoon || (isBigChance(xg) && minute >= (slots[0] ?? 99) - 8));

    const chain = resolveOpenPlayChain({
      minute,
      team,
      attackers: atkSquad.players,
      synergy: teamSynergy,
      personas: teamPersonas,
      scorer,
      xg,
      canScore,
      dueSoon,
      retentionAid: teamChem.retention,
      cause: openPlayCauseForIdentity(atkIdentity, rng),
      rng,
      goalText: (s, m, x) => eventCommentary("goal", s, m, options.statsFor, x),
      missText: (s, m, x, isBig) =>
        eventCommentary(isBig ? "big_chance" : "chance_missed", s, m, options.statsFor, x),
      saveText: (s, m, x, isBig) =>
        eventCommentary(isBig ? "big_chance" : "shot_saved", s, m, options.statsFor, x),
    });

    events.push(...chain.events);
    if (homePossession) {
      phaseStats.xGHome += chain.xg;
      periodBucket.xGHome += chain.xg;
      if (isBigChance(chain.xg)) phaseStats.bigChancesHome++;
      if (chain.shotTaken) {
        phaseStats.shotsHome++;
        periodBucket.shotsHome++;
      }
      if (chain.scored) {
        homeGoals++;
        consumeGoalSlot(slots);
        momentum += 18 + (isBigChance(chain.xg) ? 6 : 0);
      }
    } else {
      phaseStats.xGAway += chain.xg;
      periodBucket.xGAway += chain.xg;
      if (isBigChance(chain.xg)) phaseStats.bigChancesAway++;
      if (chain.shotTaken) {
        phaseStats.shotsAway++;
        periodBucket.shotsAway++;
      }
      if (chain.scored) {
        awayGoals++;
        consumeGoalSlot(slots);
        momentum -= 18 + (isBigChance(chain.xg) ? 6 : 0);
      }
    }
    if (chain.scored && Math.abs(momentum) > 36) {
      events.push({
        minute,
        type: "momentum_swing",
        team,
        text: momentumCommentary(team === "home" ? home.name! : away.name!, momentum),
      });
    }

    if (rng() < era.tackling_leniency * 0.008) {
      const cardPlayer = atkSquad.players[Math.floor(rng() * atkSquad.players.length)]!;
      const cardProfile = profileFor(cardPlayer, options.statsFor);
      if (rng() < 0.12) {
        const st = (team === "home" ? homeStates : awayStates).get(cardPlayer.playerId);
        if (st) st.sentOff = true;
        events.push({
          minute,
          type: "card_red",
          team,
          playerName: cardPlayer.name,
          text: cardProfile
            ? seededCardCommentary(cardPlayer.name, minute, cardProfile, true)
            : `${minute}' RED CARD — ${cardPlayer.name} sent off!`,
        });
      } else {
        events.push({
          minute,
          type: "card_yellow",
          team,
          playerName: cardPlayer.name,
          text: cardProfile
            ? seededCardCommentary(cardPlayer.name, minute, cardProfile, false)
            : `${minute}' Yellow card for ${cardPlayer.name}.`,
        });
      }
    }
  }

  // Safety net only — scheduled slots should land goals in-loop.
  injectRemainingGoals(
    homeGoals,
    targetHomeGoals,
    awayGoals,
    targetAwayGoals,
    effectiveHome,
    effectiveAway,
    home.name ?? "Home",
    away.name ?? "Away",
    events,
    rng,
    options.statsFor,
    homeGoalSlots,
    awayGoalSlots,
  );
  homeGoals = targetHomeGoals;
  awayGoals = targetAwayGoals;

  const matchStats = summarizeMatchStats(phaseStats, buildPeriodPulses(periodAcc));
  events.push({
    minute: 90,
    type: "fulltime",
    team: "home",
    text: seededFulltimePulseCommentary(
      home.name ?? "Home",
      away.name ?? "Away",
      homeGoals,
      awayGoals,
      matchStats,
    ),
  });

  let penaltyShootout: MatchResultV2["penaltyShootout"];
  if (config.isKnockout && homeGoals === awayGoals) {
    const pens = simulatePenaltyShootout(home, away, rng, homeMeta, awayMeta);
    penaltyShootout = pens;
    if (pens.winner === "home") homeGoals++;
    else awayGoals++;
  }

  const fitReport: FitReportLine[] = [];
  for (const [playerId, acc] of fitAccum) {
    const meta = [...homeMeta, ...awayMeta].find((m) => m.playerId === playerId);
    if (!meta) continue;
    // Bound era deltas so fit is expressive without absurd −40 collapses.
    const rawDelta = acc.eff - acc.base;
    const clampedEff = acc.base + Math.max(-12, Math.min(12, rawDelta));
    const { delta, summary, tags } = buildFitSummary(acc.base, clampedEff, era, meta);
    fitReport.push({
      playerId,
      playerName: acc.name,
      baseOvr: acc.base,
      effectiveDelta: delta,
      summary,
      tags,
    });
    if (Math.abs(delta) >= 5) {
      events.push({
        minute: 90,
        type: "fit_commentary",
        team: "home",
        playerName: acc.name,
        text: fitCommentary(acc.name, delta),
      });
    }
  }

  const resultBase = {
    homeGoals,
    awayGoals,
    homeName: home.name ?? "Your XI",
    awayName: away.name ?? "Opponent",
    events,
    mvpPlayerId: pickMvp(home, away, homeGoals, awayGoals, rng),
    fitReport: fitReport.sort((a, b) => b.effectiveDelta - a.effectiveDelta),
    zoneOverloadEvents: zoneEvents,
    momentumFinal: Math.round(momentum),
    eraProfileId: era.id,
    simulationMode: config.simulationMode,
    preMatchHeadline: tacticalPreviewHeadline(home.name ?? "Home", away.name ?? "Away", avgTriHome, avgTriAway),
    penaltyShootout,
    goalRateModel: {
      lambda: Math.round(goalRates.lambda * 1000) / 1000,
      mu: Math.round(goalRates.mu * 1000) / 1000,
      rho: goalRates.rho,
      targetHomeGoals,
      targetAwayGoals,
    },
    matchStats,
    synergyPulse: {
      homeScore: Math.round(homeSynergy.score * 100),
      awayScore: Math.round(awaySynergy.score * 100),
      homeHeadline: homeSynergy.headline,
      awayHeadline: awaySynergy.headline,
    },
  };

  return {
    ...resultBase,
    matchSummary: buildMatchSummary(resultBase, "home"),
  };
}

function injectRemainingGoals(
  homeGoals: number,
  targetHome: number,
  awayGoals: number,
  targetAway: number,
  homePlayers: SimSquadInput["players"],
  awayPlayers: SimSquadInput["players"],
  homeName: string,
  awayName: string,
  events: ExtendedMatchEvent[],
  rng: Rng,
  statsFor?: (playerId: string) => import("@sportverse/sports-db").PlayerSeasonStat[],
  homeSlots: number[] = [],
  awaySlots: number[] = [],
): void {
  let h = homeGoals;
  let a = awayGoals;
  const homeSquad = { name: homeName, playerIds: [], players: homePlayers, squadOvr: 0 };
  const awaySquad = { name: awayName, playerIds: [], players: awayPlayers, squadOvr: 0 };

  while (h < targetHome) {
    h++;
    const scorer = pickScorer(homeSquad, rng);
    const minute = homeSlots.shift() ?? 78 + Math.floor(rng() * 10);
    events.push({
      minute,
      type: "goal",
      team: "home",
      playerName: scorer.name,
      cause: "chaos",
      text: eventCommentary("goal", scorer, minute, statsFor),
    });
  }
  while (a < targetAway) {
    a++;
    const scorer = pickScorer(awaySquad, rng);
    const minute = awaySlots.shift() ?? 78 + Math.floor(rng() * 10);
    events.push({
      minute,
      type: "goal",
      team: "away",
      playerName: scorer.name,
      cause: "chaos",
      text: eventCommentary("goal", scorer, minute, statsFor),
    });
  }
}

function applyFatigueTolls(
  squad: SimSquadInput,
  states: Map<string, PlayerSimState>,
  metaList: ReturnType<typeof computePlayerMeta> extends infer T ? T[] : never,
  era: ReturnType<typeof resolveEraProfile>,
  weatherMult: number,
  rng: Rng,
  events: ExtendedMatchEvent[],
  minute: number,
  team: "home" | "away",
  statsFor?: (playerId: string) => import("@sportverse/sports-db").PlayerSeasonStat[],
) {
  for (const p of squad.players) {
    const st = states.get(p.playerId);
    const meta = metaList.find((m) => m.playerId === p.playerId);
    if (!st || !meta || st.sentOff || st.injured) continue;
    const prob = fatigueTollProbability(era, meta, weatherMult);
    if (rng() > prob) continue;
    if (rng() < 0.15) {
      st.injured = true;
      st.carryFatigue += 2;
      const profile = profileFor(p, statsFor);
      events.push({
        minute,
        type: "substitution",
        team,
        playerName: p.name,
        text: profile
          ? seededInjuryCommentary(p.name, minute, profile)
          : `${minute}' ${p.name} forced off — injury in heavy conditions.`,
      });
    } else {
      st.fatigueMultiplier = Math.max(0.75, st.fatigueMultiplier - 0.05 - rng() * 0.1);
      st.carryFatigue += 1;
      if (rng() < 0.08) {
        const profile = profileFor(p, statsFor);
        events.push({
          minute,
          type: "fit_commentary",
          team,
          playerName: p.name,
          text: profile
            ? seededFatigueCommentary(p.name, minute, profile)
            : `${p.name} is starting to feel the pace of this one.`,
        });
      }
    }
  }
}

function pickMvp(
  home: SimSquadInput,
  away: SimSquadInput,
  hg: number,
  ag: number,
  rng: Rng,
): string | undefined {
  const wonHome = hg > ag;
  const squad = wonHome || hg === ag ? home : away;
  if (!squad.players.length) return undefined;
  const sorted = [...squad.players].sort((a, b) => b.ovr - a.ovr);
  return sorted[Math.floor(rng() * Math.min(3, sorted.length))]?.playerId;
}

import { simulateMatchLegacy } from "./match-legacy.js";

function simulatePrimePowersSync(
  home: SimSquadInput,
  away: SimSquadInput,
  seed: string,
  matchday: number,
): MatchResultV2 {
  const legacy = simulateMatchLegacy(home, away, seed, matchday);
  return {
    ...legacy,
    fitReport: [],
    zoneOverloadEvents: [],
    momentumFinal: 0,
    eraProfileId: "prime-powers",
    simulationMode: "prime_powers",
    events: legacy.events.map((e) => ({ ...e, type: e.type as ExtendedMatchEvent["type"] })),
  };
}

export function extractCarryFatigue(states: Map<string, PlayerSimState>): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, st] of states) out.set(id, st.carryFatigue);
  return out;
}
