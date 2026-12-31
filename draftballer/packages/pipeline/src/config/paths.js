import path from "node:path";
export function draftballerRoot() {
    const fromEnv = process.env.DRAFTBALLER_ROOT;
    if (fromEnv)
        return fromEnv;
    return path.resolve(import.meta.dirname, "../../../..");
}
export function curatedPoolPath(root) {
    return path.join(root, "data/curated/initial-pool.json");
}
export function cacheDir(root) {
    return path.join(root, "data/cache/raw");
}
export function buildingSnapshotDir(root) {
    return path.join(root, "data/snapshots/building");
}
export function finalizeSnapshotDir(root, snapshotId) {
    return path.join(root, "data/snapshots", snapshotId);
}
//# sourceMappingURL=paths.js.map