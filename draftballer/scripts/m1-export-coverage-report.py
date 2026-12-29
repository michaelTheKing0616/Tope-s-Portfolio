#!/usr/bin/env python3
"""Print markdown table rows for M1-coverage-1.md from committed snapshot catalogue."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SNAP = ROOT / "data/snapshots/v1-m1-coverage-1-2026-12-29"
cat = json.loads((SNAP / "catalogue/club-seasons.json").read_text())
ls = json.loads((SNAP / "catalogue/league-seasons.json").read_text())
members = json.loads((SNAP / "cc-by-sa/club-season-members.json").read_text())
by_club = {}
for m in members:
    by_club[m["clubSeasonId"]] = by_club.get(m["clubSeasonId"], 0) + 1

print("## League seasons (ingested snapshot)\n")
print("| League season | Decade | Clubs in config | In catalogue | Eligible | Matches | n×(n−1) OK | Wiki table OK | League complete |")
print("| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
cfg = json.loads((ROOT / "data/curated/m1-coverage-1.json").read_text())
cfg_by = {x["leagueSeasonId"]: len(x["clubs"]) for x in cfg["leagueSeasons"]}
for row in ls:
    lid = row["leagueSeasonId"]
    decade = row["seasonLabel"][:4]
    decade = f"{int(decade)//10*10}s"
    in_cat = sum(1 for c in cat if c.get("leagueSeasonId") == lid)
    print(
        f"| `{lid}` | {decade} | {cfg_by.get(lid, '?')} | {in_cat} | "
        f"{row['eligibleClubCount']}/{row['clubCount']} | "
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
    reasons = []
    if n < 11:
        reasons.append(f"squad<{11} ({n} parsed rows)")
    elif rate is not None and rate < 0.9:
        reasons.append("appearance rate <90%")
    if not cov.get("leagueResultsJoined", True):
        reasons.append("results not joined")
    if c.get("completeness", {}).get("playingTime") == "missing":
        reasons.append("no playing-time stats")
    if not reasons:
        reasons.append("failed coverage gate")
    print(f"| `{c['clubSeasonId']}` | `{c['leagueSeasonId']}` | {n} | {rate_s} | {'; '.join(reasons)} |")