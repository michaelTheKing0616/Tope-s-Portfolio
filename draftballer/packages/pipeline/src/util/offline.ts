/** When true, pipeline drift/CI must use pins + fixtures only (no HTTP). */
export function draftballerOffline(): boolean {
  const v = process.env.DRAFTBALLER_OFFLINE?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

export class DraftballerOfflineNetworkError extends Error {
  constructor(label: string) {
    super(`DRAFTBALLER_OFFLINE: network blocked (${label})`);
    this.name = "DraftballerOfflineNetworkError";
  }
}