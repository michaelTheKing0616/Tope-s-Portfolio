#!/usr/bin/env python3
"""Print markdown blocks for M1-coverage-1.md from committed snapshot catalogue."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SNAP = ROOT / "data/snapshots/v1-m1-coverage-1-2026-12-29"
cat = json.loads((SNAP / "catalogue/club-seasons.json").read_text())
ls = json.loads((SNAP / "catalogue/league-seasons.json").read_text())
members = json.loads((SNAP / "cc-by-sa/club-season-members.json").read_text())
cfg = json.loads((ROOT / "data/curated/m1-coverage-1.json").read_text())
club_map = json.loads((ROOT / "data/curated/m1-results-club-map.json").read_text())

by_club = {}
for m in members:
    by_club[m["clubSeasonId"]] = by_club.get(m["clubSeasonId"], 0) + 1

cfg_clubs_by_ls: dict[str, list] = {}
for x in cfg["leagueSeasons"]:
    cfg_clubs_by_ls[x["leagueSeasonId"]] = x["clubs"]

cat_by_id = {c["clubSeasonId"]: c for c in cat}


def ineligible_reason(c: dict) -> str:
    note = (c.get("notes") or "").strip()
    if note.startswith("No English Wikipedia"):
        return "no English Wikipedia club-season article"
    if "Missing from m1-results-club-map" in note:
        return "not in m1-results-club-map"
    if "roster-only" in note or "No per-season appearances" in note:
        return "no stats on page (roster-only Wikipedia layout)"
    if "did not reach 90%" in note:
        return note
    cov = c.get("coverage") or {}
    n = by_club.get(c["clubSeasonId"], 0)
    rate = cov.get("appearanceCoverageRate")
    if n < 11:
        return f"squad<{11} ({n} parsed rows)"
    if isinstance(rate, (int, float)) and rate < 0.9:
        pct = f"{rate:.1%}"
        return f"appearance rate {pct} (<90%)"
    if not cov.get("leagueResultsJoined", True):
        return "results not joined"
    if c.get("completeness", {}).get("playingTime") == "missing":
        return note or "no playing-time stats"
    return note or "failed coverage gate"


print("## League seasons (ingested snapshot)\n")
print(
    "| League season | Decade | Clubs (results) | Mapped in config | In catalogue | "
    "With squad ingest | Eligible | Matches | n×(n−1) OK | Wiki table OK | League complete |"
)
print("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
for row in ls:
    lid = row["leagueSeasonId"]
    decade = row["seasonLabel"][:4]
    decade = f"{int(decade)//10*10}s"
    cfg_clubs = cfg_clubs_by_ls.get(lid, [])
    mapped = len(cfg_clubs)
    with_title = sum(1 for c in cfg_clubs if c.get("wikipediaSeasonTitle"))
    in_cat = [c for c in cat if c.get("leagueSeasonId") == lid]
    ingested = sum(1 for c in in_cat if by_club.get(c["clubSeasonId"], 0) >= 11)
    print(
        f"| `{lid}` | {decade} | {row['clubCount']} | {mapped} | {len(in_cat)} | "
        f"{ingested} | {row['eligibleClubCount']}/{row['clubCount']} | "
        f"{row['actualMatchCount']} | {row['matchCountValid']} | {row['finalTableMatchesSource']} | {row['complete']} |"
    )

print("\n## Ineligible clubs (M1 league seasons)\n")
print("| Club season | League | Squad rows | Appearance rate | Reason |")
print("| --- | --- | --- | --- | --- |")
for c in sorted(cat, key=lambda x: (x.get("leagueSeasonId") or "", x["clubSeasonId"])):
    if not c.get("leagueSeasonId"):
        continue
    cov = c.get("coverage") or {}
    if cov.get("eligible"):
        continue
    n = by_club.get(c["clubSeasonId"], 0)
    rate = cov.get("appearanceCoverageRate")
    rate_s = f"{rate:.0%}" if isinstance(rate, (int, float)) else "—"
    print(f"| `{c['clubSeasonId']}` | `{c['leagueSeasonId']}` | {n} | {rate_s} | {ineligible_reason(c)} |")

unmapped = [c for c in cat if c["clubSeasonId"].startswith("unmapped-")]
if unmapped:
    print("\n### Unmapped catalogue ids (must be zero)\n")
    for c in unmapped:
        print(f"- `{c['clubSeasonId']}` ({c.get('leagueSeasonId')})")