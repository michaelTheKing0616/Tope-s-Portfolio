export type RulesFieldCitation = {
  sourceType: "wikipedia";
  pinId: string;
  pageUrl: string;
  revisionId?: number;
  excerpt?: string;
};

export type CitedValue<T> = {
  value: T;
  citation: RulesFieldCitation;
};

export type CitedCompetitionRulesDocument = {
  schemaVersion: 2;
  id: string;
  edition: string;
  citedFields: Record<string, CitedValue<unknown> | Record<string, CitedValue<unknown>>>;
};

export function isCitedRulesDocument(doc: unknown): doc is CitedCompetitionRulesDocument {
  return (
    !!doc &&
    typeof doc === "object" &&
    (doc as CitedCompetitionRulesDocument).schemaVersion === 2 &&
    typeof (doc as CitedCompetitionRulesDocument).citedFields === "object"
  );
}

/** Flatten schema v2 cited rules to plain values for era/domain consumers. */
export function resolveCitedRuleValues(doc: unknown): Record<string, unknown> | undefined {
  if (!doc || typeof doc !== "object") return undefined;
  const d = doc as CitedCompetitionRulesDocument & Record<string, unknown>;
  if (d.schemaVersion !== 2) return d as Record<string, unknown>;
  const out: Record<string, unknown> = {
    schemaVersion: 2,
    id: d.id,
    edition: d.edition,
  };
  for (const [key, raw] of Object.entries(d.citedFields)) {
    if (raw && typeof raw === "object" && "value" in raw && "citation" in raw) {
      out[key] = (raw as CitedValue<unknown>).value;
    } else if (raw && typeof raw === "object") {
      const nested: Record<string, unknown> = {};
      for (const [nk, nv] of Object.entries(raw)) {
        if (nv && typeof nv === "object" && "value" in nv && "citation" in nv) {
          nested[nk] = (nv as CitedValue<unknown>).value;
        }
      }
      out[key] = nested;
    }
  }
  return out;
}

export function assertRulesFullyCited(doc: unknown, path = "rules"): string[] {
  const errors: string[] = [];
  if (!isCitedRulesDocument(doc)) {
    errors.push(`${path}: not schemaVersion 2 cited rules`);
    return errors;
  }
  const walk = (obj: Record<string, unknown>, prefix: string) => {
    for (const [k, v] of Object.entries(obj)) {
      const p = `${prefix}.${k}`;
      if (v && typeof v === "object" && "value" in v && "citation" in v) {
        const c = (v as CitedValue<unknown>).citation;
        if (!c?.pageUrl || !c.pinId) errors.push(`${p}: missing citation pageUrl or pinId`);
        continue;
      }
      if (v && typeof v === "object" && !Array.isArray(v)) {
        walk(v as Record<string, unknown>, p);
      }
    }
  };
  walk(doc.citedFields as Record<string, unknown>, path);
  return errors;
}