import type { DraftModeConfig, Position, RatedPlayerCard } from "@sportverse/draftballer-types";
import { parseSeasonStartYear } from "@sportverse/sports-db";

function tierFromOvr(ovr: number): RatedPlayerCard["tier"] {
  if (ovr >= 90) return "prismatic";
  if (ovr >= 85) return "gold_plus";
  if (ovr >= 75) return "gold";
  if (ovr >= 65) return "silver";
  return "bronze";
}

export type ExpertGameCard = {
  playerId: string;
  name: string;
  clubSeasonId: string;
  clubName: string;
  seasonStartYear: number;
  primaryPosition: Position;
  overall: number;
  confidence: "high" | "medium" | "low";
  cameo?: boolean;
  reason: string;
  attributes: RatedPlayerCard["attributes"];
  gkAttributes?: RatedPlayerCard["gkAttributes"];
};

let expertCards: ExpertGameCard[] = [];
let byNameYear = new Map<string, ExpertGameCard[]>();

function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeClub(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\b(fc|cf|afc|calcio|club)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function confidenceScore(confidence: ExpertGameCard["confidence"]): number {
  if (confidence === "high") return 0.9;
  if (confidence === "medium") return 0.7;
  return 0.5;
}

/** Load the generated expert-card index. Ratings themselves are authored, not computed here. */
export function setExpertRatings(cards: ExpertGameCard[]): void {
  expertCards = cards;
  byNameYear = new Map();
  for (const card of cards) {
    const key = `${normalizeName(card.name)}|${card.seasonStartYear}`;
    const list = byNameYear.get(key) ?? [];
    list.push(card);
    byNameYear.set(key, list);
  }
}

export function expertRatingCount(): number {
  return expertCards.length;
}

function clubMatches(cardClub: string, statClub: string | undefined): boolean {
  if (!statClub) return false;
  const a = normalizeClub(cardClub);
  const b = normalizeClub(statClub);
  return a === b || a.includes(b) || b.includes(a);
}

function pickExpertCard(
  card: RatedPlayerCard,
  mode: DraftModeConfig,
  clubName?: string,
): ExpertGameCard | null {
  const seasonYear =
    mode.ratingBasis === "season"
      ? (mode.year ?? parseSeasonStartYear(card.breakdown.seasonLabel ?? ""))
      : null;
  const nameKey = normalizeName(card.name);
  const candidates =
    seasonYear != null
      ? (byNameYear.get(`${nameKey}|${seasonYear}`) ?? [])
      : expertCards.filter((row) => normalizeName(row.name) === nameKey);
  if (!candidates.length) return null;
  const clubHit = clubName ? candidates.find((row) => clubMatches(row.clubName, clubName)) : undefined;
  if (clubHit) return clubHit;
  if (candidates.length === 1) return candidates[0] ?? null;
  return [...candidates].sort((a, b) => b.overall - a.overall)[0] ?? null;
}

/** Replace the card face with the expert rating when a matching player-season exists. */
export function applyExpertRating(
  card: RatedPlayerCard,
  mode: DraftModeConfig,
  clubName?: string,
): RatedPlayerCard {
  if (!expertCards.length) return card;
  const expert = pickExpertCard(card, mode, clubName);
  if (!expert) return card;
  return {
    ...card,
    position: expert.primaryPosition,
    ovr: expert.overall,
    tier: tierFromOvr(expert.overall),
    attributes: expert.attributes,
    gkAttributes: expert.gkAttributes ?? card.gkAttributes,
    confidence: confidenceScore(expert.confidence),
    expertReason: expert.reason,
    expertConfidence: expert.confidence,
    expertClubSeasonId: expert.clubSeasonId,
    cameo: expert.cameo === true,
    statsCheckOvr: card.ovr,
    contextLine: card.contextLine ?? `${expert.name} · ${expert.clubName}`,
  };
}
