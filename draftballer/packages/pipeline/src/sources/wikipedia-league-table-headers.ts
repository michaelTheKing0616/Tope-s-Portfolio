/** Header matching for league final tables — avoid substring traps (e.g. `p` in `pos`). */

export function normalizeLeagueHeaderCell(raw: string): string {
  return raw
    .replace(/\[[\d]+\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function leagueTableColumnIndex(headers: string[], kind: string): number {
  const norm = headers.map(normalizeLeagueHeaderCell);
  const exact = (want: string) => norm.findIndex((h) => h === want);
  const word = (re: RegExp) => norm.findIndex((h) => re.test(h));

  switch (kind) {
    case "position":
      return exact("pos") >= 0
        ? exact("pos")
        : word(/^pos\.?$/) >= 0
          ? word(/^pos\.?$/)
          : word(/^#?$/) >= 0
          ? word(/^#?$/)
          : -1;
    case "team":
      return word(/^team$/) >= 0
        ? word(/^team$/)
        : norm.findIndex((h) => h.startsWith("team")) >= 0
          ? norm.findIndex((h) => h.startsWith("team"))
          : word(/^club$/) >= 0
            ? word(/^club$/)
            : norm.findIndex((h) => h.startsWith("club")) >= 0
              ? norm.findIndex((h) => h.startsWith("club"))
              : -1;
    case "played":
      return word(/^pld\.?$/) >= 0
        ? word(/^pld\.?$/)
        : word(/^mp$/) >= 0
          ? word(/^mp$/)
          : word(/^played$/) >= 0
            ? word(/^played$/)
            : -1;
    case "won":
      return word(/^w$/) >= 0 ? word(/^w$/) : word(/^won$/) >= 0 ? word(/^won$/) : -1;
    case "drawn":
      return word(/^d$/) >= 0 ? word(/^d$/) : word(/^drawn$/) >= 0 ? word(/^drawn$/) : -1;
    case "lost":
      return word(/^l$/) >= 0 ? word(/^l$/) : word(/^lost$/) >= 0 ? word(/^lost$/) : -1;
    case "gf":
      return word(/^gf$/) >= 0
        ? word(/^gf$/)
        : word(/^goals for$/) >= 0
          ? word(/^goals for$/)
          : word(/^f$/) >= 0
            ? word(/^f$/)
            : -1;
    case "ga":
      return word(/^ga$/) >= 0
        ? word(/^ga$/)
        : word(/^goals against$/) >= 0
          ? word(/^goals against$/)
          : word(/^a$/) >= 0
            ? word(/^a$/)
            : -1;
    case "points":
      return word(/^pts\.?$/) >= 0
        ? word(/^pts\.?$/)
        : word(/^points$/) >= 0
          ? word(/^points$/)
          : word(/^pt$/) >= 0
            ? word(/^pt$/)
            : -1;
    default:
      return -1;
  }
}