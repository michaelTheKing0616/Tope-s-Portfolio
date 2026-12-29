import * as cheerio from "cheerio";
import { accentFold, namesMatchLoose } from "@draftballer/data";
import {
  extractSquadRowsFromSeasonHtml,
  listPlayerLinksInSquadSections,
  type ParsedSquadRow,
} from "./wikipedia.js";
import {
  headerTexts,
  isPlausiblePlayerName,
  isSquadLikeTable,
  isTransferOrStaffTable,
  wikiPlayerTitleFromCell,
} from "./wikipedia-table-utils.js";

export type SquadRowExclusion = {
  wikipediaPlayerTitle?: string;
  displayName?: string;
  reason: string;
  tableHint?: string;
};

function rowMatchesParsed(parsed: ParsedSquadRow[], title: string): boolean {
  return parsed.some(
    (r) =>
      (r.wikipediaPlayerTitle && namesMatchLoose(r.wikipediaPlayerTitle, title)) ||
      namesMatchLoose(r.displayName, title),
  );
}

/** Every player-linked row in recognised squad tables is parsed or listed with a reason. */
export function auditClubSquadRowCoverage(html: string): {
  parsed: ParsedSquadRow[];
  exclusions: SquadRowExclusion[];
} {
  const parsed = extractSquadRowsFromSeasonHtml(html);
  const exclusions: SquadRowExclusion[] = [];
  const linked = listPlayerLinksInSquadSections(html);
  for (const title of linked) {
    if (rowMatchesParsed(parsed, title)) continue;
    exclusions.push({
      wikipediaPlayerTitle: title,
      reason: "LINK_IN_SQUAD_SECTION_NOT_IN_PARSED_OUTPUT",
    });
  }

  const $ = cheerio.load(html);
  $("table.wikitable, table.sortable, table.fb-goal, table.flagicon").each((ti, table) => {
    const $t = $(table);
    let inTransfer = false;
    let sawSquad = false;
    $t.find("tr").each((__, tr) => {
      const headers = headerTexts($, $(tr));
      if (isTransferOrStaffTable(headers) && headers.length >= 3) inTransfer = true;
      if (isSquadLikeTable(headers)) sawSquad = true;
      const cells = $(tr).find("td");
      if (!cells.length) return;
      cells.each((___, cell) => {
        const picked = wikiPlayerTitleFromCell($, $(cell));
        if (!picked.wikipediaPlayerTitle && !picked.displayName) return;
        if (!isPlausiblePlayerName(picked.displayName) && !picked.wikipediaPlayerTitle) {
          exclusions.push({
            displayName: picked.displayName,
            reason: "NOT_PLAUSIBLE_PLAYER_NAME",
            tableHint: `table#${ti}`,
          });
          return;
        }
        if (inTransfer && !sawSquad) {
          exclusions.push({
            wikipediaPlayerTitle: picked.wikipediaPlayerTitle,
            displayName: picked.displayName,
            reason: "IN_TRANSFER_TABLE",
          });
          return;
        }
        if (picked.wikipediaPlayerTitle && rowMatchesParsed(parsed, picked.wikipediaPlayerTitle)) {
          return;
        }
        if (rowMatchesParsed(parsed, picked.displayName)) return;
      });
    });
  });

  const seen = new Set<string>();
  const deduped = exclusions.filter((e) => {
    const k = accentFold(e.wikipediaPlayerTitle ?? e.displayName ?? "");
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return !rowMatchesParsed(parsed, e.wikipediaPlayerTitle ?? e.displayName ?? "");
  });

  return { parsed, exclusions: deduped };
}