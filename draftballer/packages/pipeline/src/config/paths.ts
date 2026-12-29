import path from "node:path";

export function draftballerRoot(): string {
  const fromEnv = process.env.DRAFTBALLER_ROOT;
  if (fromEnv) return fromEnv;
  return path.resolve(import.meta.dirname, "../../../..");
}

export function curatedPoolPath(root: string): string {
  return path.join(root, "data/curated/initial-pool.json");
}

export function cacheDir(root: string): string {
  return path.join(root, "data/cache/raw");
}

export function buildingSnapshotDir(root: string): string {
  return path.join(root, "data/snapshots/building");
}

export function finalizeSnapshotDir(root: string, snapshotId: string): string {
  return path.join(root, "data/snapshots", snapshotId);
}