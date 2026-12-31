import * as cheerio from "cheerio";

export type SeniorInternationalFromInfobox = {
  caps?: number;
  goals?: number;
};

function parseCapsGoalsFromCell(text: string): { caps?: number; goals?: number } {
  const caps = parseInt(text.replace(/[^\d]/g, " ").trim().split(/\s+/)[0] ?? "", 10);
  const goalsM = text.match(/\((\d+)\)/);
  return {
    caps: Number.isFinite(caps) ? caps : undefined,
    goals: goalsM ? parseInt(goalsM[1]!, 10) : undefined,
  };
}

/** Parse senior national team apps/goals from a player Wikipedia article (infobox). */
export function extractSeniorInternationalFromPlayerWikipedia(html: string): SeniorInternationalFromInfobox {
  const $ = cheerio.load(html);
  let inInternational = false;
  let caps = 0;
  let goals = 0;
  let foundSenior = false;
  let startedCaps = false;

  $(".infobox tr").each((_, tr) => {
    const header = $(tr).find("th[colspan], th.infobox-header").first().text().replace(/\s+/g, " ").trim();
    if (/international career/i.test(header)) {
      inInternational = true;
      return;
    }
    if (inInternational && /club career|club information|personal information|senior career/i.test(header)) {
      inInternational = false;
      return;
    }
    if (!inInternational) return;

    const rowText = $(tr).text();
    if (/under-\d+|u\d{2}\b|youth/i.test(rowText)) return;

    const capsCell = $(tr).find("td.infobox-data-b").first().text().trim();
    const goalsCell = $(tr).find("td.infobox-data-c").first().text().trim();
    if (!capsCell && !goalsCell) return;

    const row = parseCapsGoalsFromCell(`${capsCell} ${goalsCell}`);
    if (row.caps === undefined) return;
    foundSenior = true;
    startedCaps = true;
    caps += row.caps;
    goals += row.goals ?? 0;
  });

  if (foundSenior && startedCaps) {
    return { caps, goals: goals > 0 ? goals : undefined };
  }

  return {};
}