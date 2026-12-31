/** Ensures authored reasons mention both players (surname or known alias). */

export const REASON_KNOWN_ALIASES: Record<string, string[]> = {
  "p-lionel-messi": ["Messi"],
  "p-cristiano-ronaldo": ["Ronaldo", "Cristiano"],
  "p-neymar": ["Neymar"],
  "p-kylian-mbappe": ["Mbappé", "Mbappe"],
  "p-zinedine-zidane": ["Zidane"],
  "p-thierry-henry": ["Henry"],
  "p-eden-hazard": ["Hazard"],
  "p-ngolo-kante": ["Kanté", "Kante"],
  "p-kevin-de-bruyne": ["De Bruyne", "Bruyne"],
  "p-mohamed-salah": ["Salah"],
  "p-harry-kane": ["Kane"],
  "p-robert-lewandowski": ["Lewandowski"],
  "p-manuel-neuer": ["Neuer"],
  "p-jan-oblak": ["Oblak"],
  "p-raheem-sterling": ["Sterling"],
};

export function surnameLikeNamesFromPlayerId(playerId: string, displayName?: string): string[] {
  const aliases = REASON_KNOWN_ALIASES[playerId] ?? [];
  if (displayName) {
    const parts = displayName
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .split(/\s+/)
      .filter(Boolean);
    const last = parts[parts.length - 1];
    const tokens = new Set<string>(aliases);
    if (last && last.length > 2) tokens.add(last);
    if (parts.length > 1) {
      const hyphen = parts.find((p) => p.includes("-"));
      if (hyphen) tokens.add(hyphen);
    }
    return [...tokens];
  }
  const slug = playerId.replace(/^p-/, "").replace(/-footballer.*$/, "");
  const bit = slug.split("-").pop();
  if (bit && bit.length > 3) {
    const cap = bit.charAt(0).toUpperCase() + bit.slice(1);
    return [...new Set([...aliases, cap])];
  }
  return aliases;
}

function normalizeForMatch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

export function reasonMentionsPlayer(reason: string, playerId: string, displayName?: string): boolean {
  const hay = normalizeForMatch(reason);
  const needles = surnameLikeNamesFromPlayerId(playerId, displayName).map(normalizeForMatch);
  return needles.some((n) => n.length > 2 && hay.includes(n));
}

export function validateReasonNamesForPair(
  reason: string,
  higherPlayerId: string,
  lowerPlayerId: string,
  namesByPlayerId: Map<string, string>,
): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!reasonMentionsPlayer(reason, higherPlayerId, namesByPlayerId.get(higherPlayerId))) {
    missing.push(higherPlayerId);
  }
  if (!reasonMentionsPlayer(reason, lowerPlayerId, namesByPlayerId.get(lowerPlayerId))) {
    missing.push(lowerPlayerId);
  }
  return { ok: missing.length === 0, missing };
}

export function isContestableReasonText(reason: string): boolean {
  return /\bcontestable\b/i.test(reason) || /\bhard to defend\b/i.test(reason);
}