import {
  buildDraftPool,
  getPresetMode,
  loadDraftRival,
  loadSimConfig,
  loadSquadBuilderState,
  loadSquadForSeason,
} from "@sportverse/draftballer-core";
import { generateOpponents, simulateMatchV2 } from "@sportverse/match-sim";
import { renderFitReportHtml } from "./draftballer-sim-setup.js";
import { matchSummaryHtml } from "./draftballer-match-summary.js";
import { buildH2hShareCardDataUrl } from "./draftballer-share.js";

type Navigate = (route: string, param?: string) => void;

function buildSimConfig(saved: NonNullable<ReturnType<typeof loadSquadForSeason>>) {
  const config = loadSimConfig();
  const builder = loadSquadBuilderState();
  return {
    ...config,
    formationHomeId: saved.formationId ?? builder.formationId ?? config.formationHomeId,
    tacticalIdentityHome: saved.tacticalIdentity ?? builder.tacticalIdentity ?? config.tacticalIdentityHome,
  };
}

export function renderDraftballerH2h(root: HTMLElement, navigate: Navigate) {
  const saved = loadSquadForSeason();
  if (!saved?.players.length) {
    root.innerHTML = `
      <div class="shell db-root">
        <p class="db-hero__label">No squad saved</p>
        <p style="color:var(--db-muted)">Complete a draft first.</p>
        <button class="btn" id="hub">DRAFTBALLER Hub</button>
      </div>`;
    root.querySelector("#hub")?.addEventListener("click", () => navigate("draftballer"));
    return;
  }

  const mode = saved.mode ?? getPresetMode("all-time-any");
  const rivalPool = buildDraftPool(mode);
  const seed = `h2h_${Date.now()}`;
  const simConfig = buildSimConfig(saved);
  const userSquad = {
    name: saved.mode.title ?? "Your XI",
    playerIds: saved.playerIds,
    players: saved.players,
    squadOvr: saved.squadOvr,
    formationId: simConfig.formationHomeId,
    tacticalIdentity: simConfig.tacticalIdentityHome,
    draftMode: saved.mode,
  };
  const draftedRival = loadDraftRival();
  const rival = draftedRival
    ? {
        name: draftedRival.name,
        playerIds: draftedRival.playerIds,
        players: draftedRival.players,
        squadOvr: draftedRival.squadOvr,
        tacticalIdentity: "balanced" as const,
      }
    : generateOpponents(userSquad, 1, seed, rivalPool)[0]!;
  const match = simulateMatchV2(userSquad, rival, seed, 1, {
    config: {
      ...simConfig,
      tacticalIdentityAway: rival.tacticalIdentity ?? "balanced",
    },
  });
  const summaryLine =
    match.matchSummary?.lede ??
    (match.matchStats
      ? `${match.matchStats.possessionHome}–${match.matchStats.possessionAway}% · ${match.matchStats.xGHome.toFixed(1)}–${match.matchStats.xGAway.toFixed(1)} xG`
      : undefined);

  root.innerHTML = `
    <div class="shell db-root db-season-page">
      <button class="btn btn--ghost" id="back">← Season</button>
      <header class="db-hero">
        <p class="db-hero__label">Instant H2H · ${match.simulationMode === "realistic" ? match.eraProfileId : "Prime Powers"}</p>
        <p class="db-season-hero">${match.homeGoals} — ${match.awayGoals}</p>
        <p class="db-season-tagline">${userSquad.name} (${simConfig.tacticalIdentityHome.replace(/_/g, " ")}) vs ${rival.name}${
          rival.tacticalIdentity ? ` (${rival.tacticalIdentity.replace(/_/g, " ")})` : ""
        }${draftedRival ? " · drafted rival" : ""}</p>
        ${match.preMatchHeadline ? `<p class="db-hero__sub">${match.preMatchHeadline}</p>` : ""}
        ${
          match.matchStats
            ? `<p class="db-hero__sub db-match-pulse">${match.matchStats.possessionHome}–${match.matchStats.possessionAway}% · ${match.matchStats.xGHome.toFixed(1)}–${match.matchStats.xGAway.toFixed(1)} xG · ${match.matchStats.shotsHome}–${match.matchStats.shotsAway} shots</p>`
            : ""
        }
        ${
          match.synergyPulse
            ? `<p class="db-hero__sub db-match-pulse">Chemistry ${match.synergyPulse.homeScore}–${match.synergyPulse.awayScore}${
                match.synergyPulse.homeHeadline ? ` · ${match.synergyPulse.homeHeadline}` : ""
              }</p>`
            : ""
        }
      </header>
      ${matchSummaryHtml(match.matchSummary, "Match report")}
      <div class="panel">
        <strong>Match story</strong>
        <ul class="db-commentary-list">
          ${match.events
            .filter((e) =>
              [
                "goal",
                "big_chance",
                "shot_saved",
                "chance_missed",
                "corner",
                "free_kick",
                "set_piece_chance",
                "synergy",
                "momentum_swing",
                "fulltime",
                "card_red",
                "penalty_goal",
                "penalty_miss",
              ].includes(e.type),
            )
            .slice(0, 32)
            .map((e) => `<li class="db-commentary-list__${e.type}">${e.text}</li>`)
            .join("")}
        </ul>
      </div>
      ${renderFitReportHtml(match.fitReport, match.simulationMode === "realistic" ? "Post-match fit report" : "")}
      <div class="db-season-actions">
        <button class="btn" id="share">Share result</button>
        <button class="btn" id="rematch">Rematch</button>
        <button class="btn btn--ghost" id="setup">Simulation setup</button>
        <button class="btn btn--ghost" id="season">Season results</button>
      </div>
      <p id="share-status" class="db-hero__sub" style="margin-top:8px"></p>
    </div>`;

  root.querySelector("#back")?.addEventListener("click", () => navigate("draftballer", "season"));
  root.querySelector("#rematch")?.addEventListener("click", () => renderDraftballerH2h(root, navigate));
  root.querySelector("#setup")?.addEventListener("click", () => navigate("draftballer", "sim-setup"));
  root.querySelector("#season")?.addEventListener("click", () => navigate("draftballer", "season"));
  root.querySelector("#share")?.addEventListener("click", async () => {
    const status = root.querySelector("#share-status");
    const homeName = userSquad.name ?? "Your XI";
    const awayName = rival.name ?? "Rival";
    const dataUrl = buildH2hShareCardDataUrl({
      homeName,
      awayName,
      homeGoals: match.homeGoals,
      awayGoals: match.awayGoals,
      modeTitle: mode.title ?? mode.id,
      summaryLine,
      homeIdentity: String(simConfig.tacticalIdentityHome ?? "balanced"),
      awayIdentity: String(rival.tacticalIdentity ?? "balanced"),
    });
    const shareText = `${homeName} ${match.homeGoals}–${match.awayGoals} ${awayName} · DraftBaller H2H`;
    try {
      if (dataUrl && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
      if (dataUrl) {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `draftballer-h2h-${match.homeGoals}-${match.awayGoals}.png`;
        a.click();
      }
      if (status) status.textContent = "Share card downloaded · scoreline copied";
    } catch {
      if (status) status.textContent = shareText;
    }
  });
}
