/**
 * Persist the human's draft rival XI so Mini League can include the real drafted opponent.
 */

import type { RatedPlayerCard, SimSquadInput } from "@sportverse/draftballer-types";

const RIVAL_KEY = "db_draft_rival";

export interface DraftRivalPayload {
  name: string;
  playerIds: string[];
  players: RatedPlayerCard[];
  squadOvr: number;
  source: "snake" | "auction" | "blind" | "wheel";
  savedAt: string;
}

export function saveDraftRival(
  name: string,
  playerIds: string[],
  pool: RatedPlayerCard[] | Map<string, RatedPlayerCard>,
  squadOvr: number,
  source: DraftRivalPayload["source"],
): void {
  const get = (id: string) =>
    pool instanceof Map ? pool.get(id) : pool.find((p) => p.playerId === id);
  const players = playerIds.map((id) => get(id)).filter(Boolean) as RatedPlayerCard[];
  if (players.length < 11) return;
  const payload: DraftRivalPayload = {
    name,
    playerIds: players.map((p) => p.playerId),
    players,
    squadOvr,
    source,
    savedAt: new Date().toISOString(),
  };
  try {
    sessionStorage.setItem(RIVAL_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

export function loadDraftRival(): DraftRivalPayload | null {
  try {
    const raw = sessionStorage.getItem(RIVAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DraftRivalPayload;
    if (!parsed?.players?.length || parsed.players.length < 11) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearDraftRival(): void {
  sessionStorage.removeItem(RIVAL_KEY);
}

export function draftRivalToSimSquad(rival: DraftRivalPayload): SimSquadInput {
  return {
    name: rival.name,
    playerIds: rival.playerIds,
    players: rival.players,
    squadOvr: rival.squadOvr,
  };
}
