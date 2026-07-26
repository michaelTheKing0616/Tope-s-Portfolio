/**
 * Match memory → short structured summary.
 * Pure helpers — never alter Dixon–Coles score authority.
 */

import type {
  ChanceCause,
  ExtendedMatchEvent,
  MatchPeriodId,
  MatchPeriodPulse,
  MatchPulseStats,
  MatchResultV2,
  MatchSummary,
  ScoreXgPosture,
} from "@sportverse/draftballer-types";

export const MATCH_PERIOD_DEFS: { id: MatchPeriodId; label: string; from: number; to: number }[] = [
  { id: "p1", label: "Opening", from: 1, to: 20 },
  { id: "p2", label: "First half", from: 21, to: 45 },
  { id: "p3", label: "Second half", from: 46, to: 70 },
  { id: "p4", label: "Closing", from: 71, to: 90 },
];

export function matchPeriodId(minute: number): MatchPeriodId {
  if (minute <= 20) return "p1";
  if (minute <= 45) return "p2";
  if (minute <= 70) return "p3";
  return "p4";
}

export function matchPeriodIndex(minute: number): number {
  const id = matchPeriodId(minute);
  return MATCH_PERIOD_DEFS.findIndex((p) => p.id === id);
}

/**
 * Scoreline vs chance quality for the perspective side.
 * Used to narrate variance honestly ("clinical" / "wasteful") without implying scripting.
 */
export function scoreXgPosture(opts: {
  goalsFor: number;
  goalsAgainst: number;
  xgFor: number;
  xgAgainst: number;
}): ScoreXgPosture {
  const { goalsFor, goalsAgainst, xgFor, xgAgainst } = opts;
  const finishingDelta = goalsFor - xgFor;
  const won = goalsFor > goalsAgainst;
  const lost = goalsFor < goalsAgainst;

  if (won && xgFor + 0.4 < xgAgainst) return "smash_and_grab";
  if (finishingDelta >= 0.7) return "clinical";
  if (finishingDelta <= -0.7 || (lost && xgFor > xgAgainst + 0.35)) return "wasteful";
  return "even";
}

function causeLabel(cause: ChanceCause): string {
  switch (cause) {
    case "transition":
      return "on the break";
    case "set_piece":
      return "from a set piece";
    case "chaos":
      return "in a broken passage of play";
    default:
      return "after sustained pressure";
  }
}

function openingControl(periods: MatchPeriodPulse[] | undefined, perspective: "home" | "away"): string {
  const opening = periods?.find((p) => p.id === "p1");
  if (!opening) return "The sides traded spells of control early on.";
  const poss = perspective === "home" ? opening.possessionHome : opening.possessionAway;
  const nameSide = perspective === "home" ? "Your side" : "The opposition";
  if (poss >= 60) return `${nameSide} controlled the opening period (${poss}% possession).`;
  if (poss <= 40) return `${nameSide} were pinned back in the opening period.`;
  return "The opening period was evenly contested.";
}

function firstGoalEvent(events: ExtendedMatchEvent[]): ExtendedMatchEvent | undefined {
  return events
    .filter((e) => e.type === "goal" || e.type === "penalty_goal")
    .sort((a, b) => a.minute - b.minute)[0];
}

function lastGoalEvent(events: ExtendedMatchEvent[]): ExtendedMatchEvent | undefined {
  const goals = events
    .filter((e) => e.type === "goal" || e.type === "penalty_goal")
    .sort((a, b) => a.minute - b.minute);
  return goals[goals.length - 1];
}

function postureSentence(
  posture: ScoreXgPosture,
  perspective: "home" | "away",
  goalsFor: number,
  goalsAgainst: number,
): string | undefined {
  const you = perspective === "home" ? "You" : "They";
  const your = perspective === "home" ? "Your" : "Their";
  switch (posture) {
    case "clinical":
      return `${your} finishing was clinical when the moments arrived.`;
    case "wasteful":
      return `${you} created the better openings but were wasteful in front of goal.`;
    case "smash_and_grab":
      return goalsFor > goalsAgainst
        ? `${you} struck clinically against the run of play.`
        : undefined;
    default:
      return undefined;
  }
}

/**
 * Build a 3–5 beat spectator summary from periodized pulse + causal events.
 * Perspective defaults to home (the drafted user XI in H2H / season).
 */
export function buildMatchSummary(
  result: Pick<
    MatchResultV2,
    "homeGoals" | "awayGoals" | "homeName" | "awayName" | "events" | "matchStats" | "synergyPulse"
  >,
  perspective: "home" | "away" = "home",
): MatchSummary {
  const stats = result.matchStats;
  const goalsFor = perspective === "home" ? result.homeGoals : result.awayGoals;
  const goalsAgainst = perspective === "home" ? result.awayGoals : result.homeGoals;
  const xgFor = perspective === "home" ? (stats?.xGHome ?? 0) : (stats?.xGAway ?? 0);
  const xgAgainst = perspective === "home" ? (stats?.xGAway ?? 0) : (stats?.xGHome ?? 0);
  const youName = perspective === "home" ? result.homeName : result.awayName;
  const themName = perspective === "home" ? result.awayName : result.homeName;

  const lede = openingControl(stats?.periods, perspective);

  const firstGoal = firstGoalEvent(result.events);
  let turningPoint: string | undefined;
  if (firstGoal) {
    const how = causeLabel(firstGoal.cause ?? "build_up");
    turningPoint =
      firstGoal.team === perspective
        ? `${youName} struck first ${how} (${firstGoal.minute}').`
        : `${themName} struck first ${how} (${firstGoal.minute}').`;
  }

  const chase = result.events.find(
    (e) => e.type === "momentum_swing" && e.text.toLowerCase().includes("chasing"),
  );
  const response = chase
    ? chase.team === perspective
      ? `${youName} pushed higher after falling behind.`
      : `${themName} chased the game after the opener.`
    : goalsAgainst > goalsFor && (stats?.periods?.find((p) => p.id === "p4")?.possessionHome ?? 50) >= 55 &&
        perspective === "home"
      ? `${youName} forced the issue late without finding a leveller.`
      : undefined;

  const lastGoal = lastGoalEvent(result.events);
  const posture = scoreXgPosture({ goalsFor, goalsAgainst, xgFor, xgAgainst });
  let decisive = postureSentence(posture, perspective, goalsFor, goalsAgainst);
  if (lastGoal && lastGoal.minute >= 75 && lastGoal !== firstGoal) {
    const late =
      lastGoal.team === perspective
        ? `The decisive moment arrived late through ${lastGoal.playerName ?? "a composed finish"} (${lastGoal.minute}').`
        : `${themName} settled it late (${lastGoal.minute}').`;
    decisive = decisive ? `${decisive} ${late}` : late;
  }

  const chem =
    perspective === "home" ? result.synergyPulse?.homeHeadline : result.synergyPulse?.awayHeadline;
  const footer = chem ? `Chemistry note: ${chem}.` : undefined;

  return { lede, turningPoint, response, decisive, footer };
}

/** Join summary beats into paragraphs for UI panels. */
export function formatMatchSummaryLines(summary: MatchSummary): string[] {
  return [summary.lede, summary.turningPoint, summary.response, summary.decisive, summary.footer].filter(
    (line): line is string => Boolean(line && line.trim()),
  );
}

/** Summarize a period accumulator into spectator percentages. */
export function summarizePeriodPulse(
  id: MatchPeriodId,
  label: string,
  possessionHome: number,
  possessionAway: number,
  xGHome: number,
  xGAway: number,
  shotsHome: number,
  shotsAway: number,
): MatchPeriodPulse {
  const total = Math.max(1, possessionHome + possessionAway);
  return {
    id,
    label,
    possessionHome: Math.round((possessionHome / total) * 100),
    possessionAway: Math.round((possessionAway / total) * 100),
    xGHome: Math.round(xGHome * 100) / 100,
    xGAway: Math.round(xGAway * 100) / 100,
    shotsHome,
    shotsAway,
  };
}

export function emptyPeriodAccumulators(): {
  possessionHome: number;
  possessionAway: number;
  xGHome: number;
  xGAway: number;
  shotsHome: number;
  shotsAway: number;
}[] {
  return MATCH_PERIOD_DEFS.map(() => ({
    possessionHome: 0,
    possessionAway: 0,
    xGHome: 0,
    xGAway: 0,
    shotsHome: 0,
    shotsAway: 0,
  }));
}

export function buildPeriodPulses(
  acc: ReturnType<typeof emptyPeriodAccumulators>,
): MatchPeriodPulse[] {
  return MATCH_PERIOD_DEFS.map((def, i) => {
    const a = acc[i]!;
    return summarizePeriodPulse(
      def.id,
      def.label,
      a.possessionHome,
      a.possessionAway,
      a.xGHome,
      a.xGAway,
      a.shotsHome,
      a.shotsAway,
    );
  });
}

/** Infer open-play cause from tactical identity (Layer 2 only). */
export function openPlayCauseForIdentity(identity: string, rng: () => number): ChanceCause {
  if (rng() < 0.08) return "chaos";
  if (identity === "counter" || identity === "high_press") return "transition";
  if (identity === "route_one" && rng() < 0.35) return "chaos";
  return "build_up";
}

export function withCause<T extends ExtendedMatchEvent>(events: T[], cause: ChanceCause): T[] {
  return events.map((e) => (e.cause ? e : { ...e, cause }));
}
