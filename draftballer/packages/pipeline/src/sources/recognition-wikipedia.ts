import * as cheerio from "cheerio";

export type ParsedClubTrophyOutcome = {
  competitionLabel: string;
  outcome: "won" | "runner-up" | "unknown";
};

/** Generic scan for season-level honours (infobox + honours lists). */
export function extractClubSeasonTrophyOutcomes(html: string): ParsedClubTrophyOutcome[] {
  const $ = cheerio.load(html);
  const out: ParsedClubTrophyOutcome[] = [];
  const push = (label: string, text: string) => {
    const lower = text.toLowerCase();
    let outcome: ParsedClubTrophyOutcome["outcome"] = "unknown";
    if (/\bwinner\b|\bchampions?\b|\bwon\b/.test(lower) && !/runners?-?up/.test(lower)) {
      outcome = "won";
    } else if (/runners?-?up|finalist|second place/.test(lower)) {
      outcome = "runner-up";
    }
    if (label.trim().length < 2) return;
    out.push({ competitionLabel: label.trim(), outcome });
  };

  $(".infobox tr").each((_, tr) => {
    const th = $(tr).find("th").first().text().replace(/\s+/g, " ").trim();
    const td = $(tr).find("td").first().text().replace(/\s+/g, " ").trim();
    if (/competition|honou?rs?|troph/i.test(th) && td.length > 0) {
      push(th, td);
    }
    if (/premier league|la liga|serie a|champions league|fa cup|copa del rey|uefa/i.test(th)) {
      push(th, td);
    }
  });
  $(".infobox .infobox-full-data, .infobox-data").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (/winner|champions|runners?-?up/i.test(text)) push("competition", text);
  });

  let inHonours = false;
  $(".mw-parser-output")
    .children()
    .each((_, el) => {
      const tag = el.tagName?.toLowerCase();
      const $el = $(el);
      const headline =
        $el.find(".mw-headline").first().text().trim() || $el.text().trim().slice(0, 80);
      if (tag === "h2" || tag === "h3") {
        inHonours = /honou?rs?/i.test(headline);
        return;
      }
      if (!inHonours) return;
      if (tag === "ul" || tag === "ol") {
        $el.find("li").each((__, li) => {
          const text = $(li).text().replace(/\s+/g, " ").trim();
          if (!text) return;
          const m = text.match(/^([^:–-]+?)[:–-]\s*(.+)$/);
          if (m) push(m[1]!, m[2]!);
          else push("honour", text);
        });
      }
    });

  const seen = new Set<string>();
  return out.filter((r) => {
    const k = `${r.competitionLabel}|${r.outcome}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export type BallonDorPlacing = {
  rank: number;
  playerLabel: string;
  wikipediaPlayerTitle?: string;
};

/** Parse ranked Ballon d'Or list tables (1st col rank or medal icons). */
export function extractBallonDorPlacings(html: string): BallonDorPlacing[] {
  const $ = cheerio.load(html);
  const out: BallonDorPlacing[] = [];
  $("table.wikitable").each((_, table) => {
    const rows = $(table).find("tr");
    if (rows.length < 3) return;
    const header = rows
      .first()
      .find("th,td")
      .map((__, c) => $(c).text().toLowerCase())
      .get()
      .join("|");
    if (!/player|footballer|name/.test(header) && !/rank|#|place/.test(header)) return;

    rows.slice(1).each((__, tr) => {
      const cells = $(tr).find("th,td");
      if (cells.length < 2) return;
      const rankText = $(cells[0]).text().replace(/\s+/g, " ").trim();
      const rank = parseInt(rankText.replace(/[^\d]/g, ""), 10);
      if (!Number.isFinite(rank) || rank < 1 || rank > 50) return;
      const nameCell = cells.length >= 3 ? $(cells[1]) : $(cells[0]);
      const link = nameCell.find("a").first();
      const playerLabel = (link.text() || nameCell.text()).replace(/\s+/g, " ").trim();
      if (!playerLabel) return;
      const href = link.attr("href") ?? "";
      const wikiTitle = href.startsWith("/wiki/")
        ? decodeURIComponent(href.slice("/wiki/".length)).replace(/_/g, " ")
        : undefined;
      out.push({ rank, playerLabel, wikipediaPlayerTitle: wikiTitle });
    });
  });
  return out;
}