import type { RatedPlayerCard } from "@sportverse/draftballer-types";

/** Short card tag for expert cameo seasons, e.g. "1 app before leaving". */
export function cameoBadgeLabel(card: RatedPlayerCard): string {
  if (!card.cameo) return "Cameo";
  const reason = card.expertReason ?? "";
  const countMatch = reason.match(
    /\b(?:only|made|started|played|appeared in)\s+(?:a\s+)?(?:single|one|1)\s+(?:(?:league|cup|United|Madrid|Spurs|Palace)\s+)?(?:appearance|app|game)s?\b/i,
  );
  const numericMatch = reason.match(
    /\b(?:only|made|started|played)\s+(\d+)\s+(?:league\s+)?(?:appearances?|apps?|games?)\b/i,
  );
  const fewMatch = reason.match(/\b(?:a\s+)?(?:couple|handful)\s+of\s+(\w+)\s+(?:league\s+)?(?:appearances?|apps?|games?)\b/i);
  const beforeLeave =
    /\b(before (?:the )?move|before leaving|left early|before (?:his|her|their) (?:move|loan)|before joining)\b/i.test(
      reason,
    );
  const suffix = beforeLeave ? " before leaving" : "";
  if (numericMatch) return `${numericMatch[1]} apps${suffix}`;
  if (countMatch) return `1 app${suffix}`;
  if (fewMatch) {
    const word = fewMatch[1]?.toLowerCase();
    if (word === "two") return `2 apps${suffix}`;
    if (word === "three") return `3 apps${suffix}`;
    if (word === "four") return `4 apps${suffix}`;
  }
  if (reason.match(/\bzero league appearances\b/i)) return `0 league apps${suffix}`;
  return beforeLeave ? `Cameo${suffix}` : "Cameo season";
}