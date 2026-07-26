import type { RatedPlayerCard } from "@sportverse/draftballer-types";
import { buildChemistryBrief, linkHintsForCandidate } from "@sportverse/match-sim";

/** Pre-match chemistry panel — sim channels, not OVR pads. */
export function chemistryPanelHtml(players: RatedPlayerCard[]): string {
  if (players.length < 2) return "";
  const brief = buildChemistryBrief(players);
  const links =
    brief.topLinks.length > 0
      ? brief.topLinks
          .map(
            (l) =>
              `<li><strong>${l.players}</strong> — ${l.label} <span class="db-chem-kind">(${l.kind})</span></li>`,
          )
          .join("")
      : `<li style="color:var(--db-muted)">No strong links yet — draft complementary styles.</li>`;

  return `
    <div class="panel db-chem-panel" style="margin:16px 0;text-align:left">
      <p class="db-hero__label">On-pitch chemistry</p>
      <p style="font-size:0.85rem;color:var(--db-muted);margin:0 0 10px">
        Affects simulation feel (retention, chances, press) — not raw OVR.
      </p>
      <p style="margin:0 0 8px">
        <strong style="color:var(--db-gold);font-size:1.4rem">${brief.simScore}</strong>
        <span class="db-label-caps" style="margin-left:8px">Sim chemistry</span>
      </p>
      ${brief.headline ? `<p style="font-size:0.85rem;color:var(--db-gold);margin:0 0 10px">${brief.headline}</p>` : ""}
      <ul class="db-chem-links">${links}</ul>
      <div class="db-chem-channels">
        <span>Retention <strong>${brief.channels.retention}</strong></span>
        <span>Chance creation <strong>${brief.channels.chanceCreation}</strong></span>
        <span>Chance quality <strong>${brief.channels.chanceQuality}</strong></span>
        <span>Press resist <strong>${brief.channels.pressResistance}</strong></span>
      </div>
    </div>`;
}

/** Soft draft hint under the selection footer. */
export function linkHintHtml(candidate: RatedPlayerCard | null, roster: RatedPlayerCard[]): string {
  if (!candidate || !roster.length) return "";
  const hints = linkHintsForCandidate(candidate, roster, 2);
  if (!hints.length) return "";
  return `<p class="db-link-hint">${hints.map((h) => h.players + " · " + h.label).join(" · ")}</p>`;
}
