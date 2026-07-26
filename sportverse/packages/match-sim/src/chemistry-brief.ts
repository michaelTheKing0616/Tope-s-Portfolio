/**
 * Chemistry ownership (Phase C):
 *
 * - **Display chemistry** (`rating-engine` `computeChemistryBonus`) — may nudge
 *   squad OVR badge in the builder. Never feeds Dixon–Coles λ/μ.
 * - **Sim chemistry** (`synergy-graph` → `synergySimModifiers`) — Layer-2 only:
 *   retention / chance creation / chance quality / press resistance.
 *
 * This brief is the single player-facing story for sim chemistry.
 */

import type { RatedPlayerCard } from "@sportverse/draftballer-types";
import {
  buildSquadSynergy,
  synergySimModifiers,
  type SquadSynergy,
  type SynergySimModifiers,
} from "./synergy-graph.js";

export interface ChemistryLinkBrief {
  label: string;
  kind: string;
  players: string;
  strength: number;
}

export interface ChemistryBrief {
  /** 0–100 sim chemistry score (from synergy graph). */
  simScore: number;
  headline?: string;
  topLinks: ChemistryLinkBrief[];
  /** Plain-language channel labels for UI. */
  channels: {
    retention: string;
    chanceCreation: string;
    chanceQuality: string;
    pressResistance: string;
  };
  /** Raw modifiers — for tests / advanced UI. */
  modifiers: SynergySimModifiers;
  synergy: SquadSynergy;
}

function channelLabel(value: number, kind: "retention" | "chance" | "quality" | "press"): string {
  if (value < 0.02) return kind === "press" ? "Ordinary" : "Standard";
  if (value < 0.05) return "Good";
  if (value < 0.08) return "Strong";
  return "Elite";
}

export function buildChemistryBrief(players: RatedPlayerCard[]): ChemistryBrief {
  const synergy = buildSquadSynergy(players);
  const modifiers = synergySimModifiers(synergy);
  const topLinks = synergy.links.slice(0, 3).map((l) => ({
    label: l.label,
    kind: l.kind,
    players: `${l.playerAName.split(" ").pop()} ↔ ${l.playerBName.split(" ").pop()}`,
    strength: l.strength,
  }));

  return {
    simScore: Math.round(synergy.score * 100),
    headline: synergy.headline,
    topLinks,
    channels: {
      retention: channelLabel(modifiers.retention, "retention"),
      chanceCreation: channelLabel(modifiers.chanceCreation, "chance"),
      chanceQuality: channelLabel(modifiers.chanceQuality, "quality"),
      pressResistance: channelLabel(modifiers.pressResistance, "press"),
    },
    modifiers,
    synergy,
  };
}

/**
 * Soft draft hint — links the candidate would form with the current roster.
 * Never auto-picks; UI copy only.
 */
export function linkHintsForCandidate(
  candidate: RatedPlayerCard,
  roster: RatedPlayerCard[],
  maxHints = 2,
): ChemistryLinkBrief[] {
  if (!roster.length) return [];
  const probe = buildSquadSynergy([...roster, candidate]);
  return probe.links
    .filter(
      (l) =>
        l.playerAId === candidate.playerId ||
        l.playerBId === candidate.playerId,
    )
    .sort((a, b) => b.strength - a.strength)
    .slice(0, maxHints)
    .map((l) => {
      const other =
        l.playerAId === candidate.playerId ? l.playerBName : l.playerAName;
      return {
        label: l.label,
        kind: l.kind,
        players: `Links with ${other.split(" ").pop()}`,
        strength: l.strength,
      };
    });
}
