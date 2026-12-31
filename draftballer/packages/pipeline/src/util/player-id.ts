import { normalizeWikiPlayerTitle } from "@draftballer/data";

export function playerIdFromWikiTitle(title: string | undefined, fallbackName: string): string {
  const norm = title ? normalizeWikiPlayerTitle(title) : undefined;
  const base = (norm ?? fallbackName)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `p-${base || "unknown"}`;
}