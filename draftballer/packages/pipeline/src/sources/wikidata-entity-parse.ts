import {
  WD_ASSOCIATION_FOOTBALL_CLUB,
  WD_NATIONAL_ASSOCIATION_FOOTBALL_TEAM,
  type PlayerIdentityMeta,
} from "@draftballer/domain";
import type { WikidataClubSpell } from "./wikidata-fixture.js";

export type WbEntity = {
  id?: string;
  claims?: Record<string, WbClaim[]>;
  labels?: Record<string, { value: string }>;
};

export type WbClaim = {
  mainsnak?: {
    datavalue?: {
      type?: string;
      value?: { id?: string; time?: string; amount?: string };
    };
  };
  qualifiers?: Record<string, WbClaim[]>;
};

function entityIdFromClaim(claim: WbClaim | undefined): string | undefined {
  const v = claim?.mainsnak?.datavalue?.value;
  if (v && typeof v === "object" && "id" in v && v.id) return v.id;
  return undefined;
}

function timeFromClaim(claim: WbClaim | undefined): string | undefined {
  const t = claim?.mainsnak?.datavalue?.value?.time;
  if (!t) return undefined;
  return t.slice(1, 11);
}

export function birthDateFromEntity(entity: WbEntity | undefined): string | undefined {
  return timeFromClaim(entity?.claims?.P569?.[0]);
}

export function occupationQidsFromEntity(entity: WbEntity | undefined): string[] {
  const out: string[] = [];
  for (const c of entity?.claims?.P106 ?? []) {
    const id = entityIdFromClaim(c);
    if (id) out.push(id);
  }
  return out;
}

export function p54TeamQidsFromEntity(entity: WbEntity | undefined): string[] {
  const out: string[] = [];
  for (const c of entity?.claims?.P54 ?? []) {
    const id = entityIdFromClaim(c);
    if (id) out.push(id);
  }
  return [...new Set(out)];
}

/** teamQid -> true if national team, false if football club, undefined if unknown */
export function classifyTeamQids(
  teamQids: string[],
  teamInstanceQids: Map<string, string[]>,
): Map<string, boolean | undefined> {
  const out = new Map<string, boolean | undefined>();
  for (const qid of teamQids) {
    const instances = teamInstanceQids.get(qid) ?? [];
    if (instancesIncludes(instances, WD_NATIONAL_ASSOCIATION_FOOTBALL_TEAM)) {
      out.set(qid, true);
    } else if (instancesIncludes(instances, WD_ASSOCIATION_FOOTBALL_CLUB)) {
      out.set(qid, false);
    } else {
      out.set(qid, undefined);
    }
  }
  return out;
}

function instancesIncludes(instances: string[], target: string): boolean {
  return instances.includes(target);
}

export function footballClubTeamQidsFromP54(
  p54Teams: string[],
  teamKind: Map<string, boolean | undefined>,
): string[] {
  return p54Teams.filter((q) => teamKind.get(q) === false);
}

export function playerIdentityMetaFromEntity(
  entity: WbEntity | undefined,
  teamKind: Map<string, boolean | undefined>,
): PlayerIdentityMeta | undefined {
  if (!entity?.id) return undefined;
  const p54 = p54TeamQidsFromEntity(entity);
  const footballClubs = footballClubTeamQidsFromP54(p54, teamKind);
  return {
    qid: entity.id,
    birthDate: birthDateFromEntity(entity),
    occupationQids: occupationQidsFromEntity(entity),
    p54TeamQids: p54,
    footballClubTeamQids: footballClubs,
  };
}

export function clubSpellsFromEntity(entity: WbEntity | undefined): WikidataClubSpell[] {
  const spells: WikidataClubSpell[] = [];
  for (const stmt of entity?.claims?.P54 ?? []) {
    const teamQid = entityIdFromClaim(stmt);
    if (!teamQid) continue;
    const start = timeFromClaim(stmt.qualifiers?.P580?.[0]);
    const end = timeFromClaim(stmt.qualifiers?.P582?.[0]);
    spells.push({ teamQid, teamLabel: teamQid, start, end });
  }
  return spells;
}

export function careerInternationalFromEntity(
  entity: WbEntity | undefined,
  teamKind: Map<string, boolean | undefined>,
): { caps?: number; goals?: number } | undefined {
  let caps = 0;
  let goals = 0;
  let hasCaps = false;
  let hasGoals = false;
  for (const stmt of entity?.claims?.P54 ?? []) {
    const teamQid = entityIdFromClaim(stmt);
    if (!teamQid || teamKind.get(teamQid) !== true) continue;
    const capStmt = stmt.qualifiers?.P1350?.[0];
    const goalStmt = stmt.qualifiers?.P1351?.[0];
    const cRaw = capStmt?.mainsnak?.datavalue?.value?.amount;
    const gRaw = goalStmt?.mainsnak?.datavalue?.value?.amount;
    if (cRaw !== undefined) {
      const n = parseInt(String(cRaw).replace(/^\+/, ""), 10);
      if (Number.isFinite(n)) {
        caps += n;
        hasCaps = true;
      }
    }
    if (gRaw !== undefined) {
      const n = parseInt(String(gRaw).replace(/^\+/, ""), 10);
      if (Number.isFinite(n)) {
        goals += n;
        hasGoals = true;
      }
    }
  }
  if (!hasCaps && !hasGoals) return undefined;
  return {
    caps: hasCaps ? caps : undefined,
    goals: hasGoals ? goals : undefined,
  };
}

/** Collect P31 instance-of values from team entities (no transitive closure). */
export function instanceQidsFromTeamEntity(entity: WbEntity | undefined): string[] {
  const out: string[] = [];
  for (const c of entity?.claims?.P31 ?? []) {
    const id = entityIdFromClaim(c);
    if (id) out.push(id);
  }
  for (const c of entity?.claims?.P279 ?? []) {
    const id = entityIdFromClaim(c);
    if (id) out.push(id);
  }
  return out;
}