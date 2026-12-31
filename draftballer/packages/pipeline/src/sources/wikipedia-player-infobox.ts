import * as cheerio from "cheerio";

/** Parse birth date from footballer infobox (Born / Date of birth row). */
export function extractBirthDateFromPlayerInfobox(html: string): string | undefined {
  const $ = cheerio.load(html);
  let born = "";
  $("table.infobox tr").each((_, tr) => {
    const th = $(tr).find("th").first().text().replace(/\s+/g, " ").trim();
    if (!/^(born|date of birth)$/i.test(th)) return;
    born = $(tr).find("td").first().text().replace(/\s+/g, " ").trim();
  });
  if (!born) return undefined;
  const years = born.match(/\b(19|20)\d{2}\b/g);
  if (years?.length) {
    const m = born.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    return years[0];
  }
  return undefined;
}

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