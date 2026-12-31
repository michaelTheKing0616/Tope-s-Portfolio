import fs from "node:fs";
import path from "node:path";
import {
  SnapshotBundleSchema,
  type SnapshotBundle,
  SnapshotManifestSchema,
} from "./schemas.js";
import { findForbiddenTokens } from "./forbidden-sources.js";

export function snapshotDir(root: string, snapshotId: string): string {
  return path.join(root, "data", "snapshots", snapshotId);
}

export function readJsonFile<T>(filePath: string): T {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw) as T;
}

type LegacyClubMember = SnapshotBundle["clubSeasonMembersCcBySa"][number] & {
  wikipediaPageTitle?: string;
};

function migrateSnapshotForSchema(bundle: Omit<SnapshotBundle, never>): void {
  const seasonTitleByClub = new Map(
    bundle.clubSeasonCatalogue.map((c) => [c.clubSeasonId, c.wikipediaSeasonTitle ?? ""]),
  );
  bundle.clubSeasonMembersCcBySa = (
    bundle.clubSeasonMembersCcBySa as LegacyClubMember[]
  ).map((m) => {
    const legacyPlayerTitle = m.wikipediaPageTitle;
    const wikipediaPlayerTitle = m.wikipediaPlayerTitle ?? legacyPlayerTitle;
    const wikipediaSeasonPageTitle =
      m.wikipediaSeasonPageTitle ?? seasonTitleByClub.get(m.clubSeasonId) ?? "";
    const { wikipediaPageTitle: _drop, ...rest } = m;
    void _drop;
    return { ...rest, wikipediaPlayerTitle, wikipediaSeasonPageTitle };
  });
  bundle.internationalSquads = bundle.internationalSquads.map((s) => {
    if (s.licence !== "CC-BY-SA-4.0") return s;
    const legacy = s as typeof s & { wikipediaPageTitle?: string };
  return {
      ...s,
      wikipediaPlayerTitle: legacy.wikipediaPlayerTitle ?? legacy.wikipediaPageTitle,
    };
  });
}

export function loadSnapshotFromDir(dir: string): SnapshotBundle {
  const read = (name: string) => readJsonFile<unknown>(path.join(dir, name));
  const bundle: SnapshotBundle = {
    manifest: SnapshotManifestSchema.parse(read("manifest.json")),
    playersCc0: read("cc0/players.json") as SnapshotBundle["playersCc0"],
    clubSeasonMembersCcBySa: read(
      "cc-by-sa/club-season-members.json",
    ) as SnapshotBundle["clubSeasonMembersCcBySa"],
    clubSeasonCatalogue: read(
      "catalogue/club-seasons.json",
    ) as SnapshotBundle["clubSeasonCatalogue"],
    internationalSquads: read(
      "international/squads.json",
    ) as SnapshotBundle["internationalSquads"],
    playerClubContext: read("context/club.json") as SnapshotBundle["playerClubContext"],
    playerInternationalContext: read(
      "context/international.json",
    ) as SnapshotBundle["playerInternationalContext"],
    draftPool: read("draft-pool.json") as SnapshotBundle["draftPool"],
    attributionCcBySa: read("attribution/cc-by-sa.json") as SnapshotBundle["attributionCcBySa"],
    attributionOdcBy: read("attribution/odc-by.json") as SnapshotBundle["attributionOdcBy"],
  };
  const optional = (rel: string) => {
    const p = path.join(dir, rel);
    return fs.existsSync(p) ? read(rel) : undefined;
  };
  bundle.recognitionRecords = optional("extensions/recognition.json") as SnapshotBundle["recognitionRecords"];
  bundle.playerMoves = optional("extensions/player-moves.json") as SnapshotBundle["playerMoves"];
  bundle.europeanClubFixtures = optional(
    "fixtures/european-club.json",
  ) as SnapshotBundle["europeanClubFixtures"];
  bundle.internationalTournamentResults = optional(
    "international/tournament-results.json",
  ) as SnapshotBundle["internationalTournamentResults"];
  migrateSnapshotForSchema(bundle);
  return SnapshotBundleSchema.parse(bundle);
}

export function assertSnapshotFreeOfForbiddenSources(dir: string): void {
  const files: string[] = [];
  const walk = (p: string) => {
    for (const ent of fs.readdirSync(p, { withFileTypes: true })) {
      const full = path.join(p, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith(".json")) files.push(full);
    }
  };
  walk(dir);
  const allHits = new Set<string>();
  for (const f of files) {
    let raw = fs.readFileSync(f, "utf8");
    if (path.basename(f) === "manifest.json") {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      delete parsed.forbiddenSourcePatterns;
      raw = JSON.stringify(parsed);
    }
    for (const h of findForbiddenTokens(raw)) allHits.add(h);
  }
  if (allHits.size) {
    throw new Error(`Forbidden source tokens in snapshot: ${[...allHits].join(", ")}`);
  }
}

export function resolveLatestSnapshotId(root: string): string {
  const snapRoot = path.join(root, "data", "snapshots");
  const ids = fs
    .readdirSync(snapRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "building")
    .map((d) => d.name)
    .sort();
  if (!ids.length) throw new Error(`No snapshots under ${snapRoot}`);
  return ids[ids.length - 1]!;
}

export function loadLatestSnapshot(root: string): SnapshotBundle {
  const id = resolveLatestSnapshotId(root);
  const dir = snapshotDir(root, id);
  assertSnapshotFreeOfForbiddenSources(dir);
  return loadSnapshotFromDir(dir);
}