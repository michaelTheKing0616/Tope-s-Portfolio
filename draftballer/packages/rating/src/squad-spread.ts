import { MAX_PCT_SAME_INTEGER_IN_SQUAD, MIN_SQUAD_SIZE_FOR_SPREAD_CHECK } from "./constants.js";

/** Break integer clumps so no OVR covers >20% of a 15+ squad (preserves rank order). */
export function declusterSquadOvrs(
  rows: Array<{ clubSeasonId: string; ovr: number; ratingId: string }>,
): Map<string, number> {
  const adjustments = new Map<string, number>();
  const byClub = new Map<string, typeof rows>();
  for (const r of rows) {
    const g = byClub.get(r.clubSeasonId) ?? [];
    g.push(r);
    byClub.set(r.clubSeasonId, g);
  }
  for (const [, squad] of byClub) {
    if (squad.length < MIN_SQUAD_SIZE_FOR_SPREAD_CHECK) continue;
    const sorted = [...squad].sort((a, b) => b.ovr - a.ovr || a.ratingId.localeCompare(b.ratingId));
    const current = new Map(sorted.map((s) => [s.ratingId, s.ovr]));
    const maxAllowed = Math.max(1, Math.floor(squad.length * MAX_PCT_SAME_INTEGER_IN_SQUAD));

    const worstFrac = () => {
      const freq = new Map<number, number>();
      for (const s of sorted) {
        const v = current.get(s.ratingId)!;
        freq.set(v, (freq.get(v) ?? 0) + 1);
      }
      return Math.max(...freq.values()) / sorted.length;
    };

    let guard = 0;
    while (worstFrac() > MAX_PCT_SAME_INTEGER_IN_SQUAD + 1e-6 && guard++ < 500) {
      const freq = new Map<number, string[]>();
      for (const s of sorted) {
        const v = current.get(s.ratingId)!;
        const arr = freq.get(v) ?? [];
        arr.push(s.ratingId);
        freq.set(v, arr);
      }
      let val = 0;
      let ids: string[] = [];
      for (const [v, list] of freq) {
        if (list.length > ids.length) {
          val = v;
          ids = list;
        }
      }
      if (ids.length <= maxAllowed) break;
      const victim = ids[ids.length - 1]!;
      const rank = sorted.findIndex((s) => s.ratingId === victim);
      const upper = rank > 0 ? current.get(sorted[rank - 1]!.ratingId)! : 99;
      let target = val - 1;
      while (target >= upper) target -= 1;
      target = Math.max(1, target);
      current.set(victim, target);
    }
    for (const [id, ovr] of current) {
      const orig = squad.find((s) => s.ratingId === id)!.ovr;
      if (ovr !== orig) adjustments.set(id, ovr);
    }
  }
  return adjustments;
}

export function maxSquadIntegerFraction(
  rows: Array<{ clubSeasonId: string; ovr: number }>,
): { worstClubSeasonId: string; fraction: number } | null {
  let worst: { worstClubSeasonId: string; fraction: number } | null = null;
  const byClub = new Map<string, number[]>();
  for (const r of rows) {
    const a = byClub.get(r.clubSeasonId) ?? [];
    a.push(r.ovr);
    byClub.set(r.clubSeasonId, a);
  }
  for (const [clubSeasonId, ovrs] of byClub) {
    if (ovrs.length < MIN_SQUAD_SIZE_FOR_SPREAD_CHECK) continue;
    const freq = new Map<number, number>();
    for (const o of ovrs) freq.set(o, (freq.get(o) ?? 0) + 1);
    const frac = Math.max(...freq.values()) / ovrs.length;
    if (!worst || frac > worst.fraction) worst = { worstClubSeasonId: clubSeasonId, fraction: frac };
  }
  return worst;
}