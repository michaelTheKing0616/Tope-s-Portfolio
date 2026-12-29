export function playerIdFromName(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `p-${base || "unknown"}`;
}

export function clubSeasonId(parts: {
  clubSlug: string;
  seasonSlug: string;
}): string {
  return `${parts.clubSlug}-${parts.seasonSlug}`;
}