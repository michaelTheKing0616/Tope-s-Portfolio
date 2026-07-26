import type { MatchSummary } from "@sportverse/draftballer-types";
import { formatMatchSummaryLines } from "@sportverse/match-sim";

/** Compact HTML panel for structured match reports. */
export function matchSummaryHtml(summary: MatchSummary | undefined, title = "Match report"): string {
  if (!summary) return "";
  const lines = formatMatchSummaryLines(summary);
  if (!lines.length) return "";
  return `
    <div class="panel db-match-report">
      <strong class="db-label-caps">${title}</strong>
      <div class="db-match-report__body">
        ${lines.map((line) => `<p class="db-match-report__line">${line}</p>`).join("")}
      </div>
    </div>`;
}
