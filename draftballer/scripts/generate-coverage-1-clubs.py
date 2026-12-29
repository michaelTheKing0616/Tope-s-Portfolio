#!/usr/bin/env python3
"""Generate club lists per league season from schochastics games.parquet (pinned via pipeline git lock)."""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path

try:
    import pandas as pd
except ImportError:
    print("pandas required: pip install pandas pyarrow", file=sys.stderr)
    sys.exit(1)

ROOT = Path(__file__).resolve().parents[1]
PARQUET = ROOT / "data/cache/raw/schochastics-football-data/data/results/games.parquet"

# leagueSeasonId, competition, start, end, wikipedia league page title, leagueId
SEASONS = [
    (
        "eng-premier-league-2014-15",
        "england",
        date(2014, 8, 1),
        date(2015, 5, 31),
        "2014–15 Premier League",
        "eng-premier-league",
        "Premier League",
    ),
    (
        "eng-premier-league-1998-99",
        "england",
        date(1998, 8, 1),
        date(1999, 5, 31),
        "1998–99 FA Premier League",
        "eng-premier-league",
        "Premier League",
    ),
    (
        "esp-la-liga-2014-15",
        "spain",
        date(2014, 8, 1),
        date(2015, 5, 31),
        "2014–15 La Liga",
        "esp-la-liga",
        "La Liga",
    ),
    (
        "esp-la-liga-2015-16",
        "spain",
        date(2015, 8, 1),
        date(2016, 5, 31),
        "2015–16 La Liga",
        "esp-la-liga",
        "La Liga",
    ),
    (
        "de-bundesliga-1998-99",
        "germany",
        date(1998, 8, 1),
        date(1999, 5, 31),
        "1998–99 Bundesliga",
        "de-bundesliga",
        "Bundesliga",
    ),
    (
        "fra-ligue-1-1999-2000",
        "france",
        date(1999, 8, 1),
        date(2000, 5, 31),
        "1999–2000 Division 1",
        "fra-ligue-1",
        "Ligue 1",
    ),
]

WIKI_SUFFIX = {
    "england": "F.C. season",
    "spain": "season",
    "germany": "season",
    "france": "season",
}

ALIASES = {
    "Manchester United (England)": ("Manchester United", "1998–99 Manchester United F.C. season"),
    "Liverpool (England)": ("Liverpool", None),
    "Arsenal FC (England)": ("Arsenal", None),
    "Tottenham Hotspur (England)": ("Tottenham Hotspur", None),
    "Chelsea (England)": ("Chelsea", None),
    "Manchester City (England)": ("Manchester City", None),
    "Newcastle United (England)": ("Newcastle United", None),
    "Leicester City (England)": ("Leicester City", None),
    "West Ham United (England)": ("West Ham United", None),
    "Aston Villa (England)": ("Aston Villa", None),
    "Everton (England)": ("Everton", None),
    "Sunderland Afc (England)": ("Sunderland", None),
    "Swansea City (Wales)": ("Swansea City", None),
}


def strip_country(ident: str) -> str:
    return re.sub(r"\s*\([^)]+\)\s*$", "", ident).strip()


def season_label_from_id(league_season_id: str) -> str:
    # eng-premier-league-2014-15 -> 2014–15
    m = re.search(r"(\d{4})-(\d{2})$", league_season_id)
    if not m:
        return league_season_id
    return f"{m.group(1)}–{m.group(2)}"


def wiki_club_name(ident: str) -> str:
    club = strip_country(ident)
    club = re.sub(r"\s+FC$", "", club).strip()
    club = re.sub(r"\s+Afc$", "", club, flags=re.I).strip()
    return club


def wikipedia_club_season_title(
    season_label: str, ident: str, country: str, explicit: str | None
) -> str:
    if explicit:
        return explicit.replace("1998–99", season_label)
    club = wiki_club_name(ident)
    if club in ALIASES and ALIASES[club][1]:
        return ALIASES[club][1].replace("1998–99", season_label)
    if country == "england":
        return f"{season_label} {club} F.C. season"
    if country == "spain":
        if not club.endswith("CF") and "Athletic" not in club:
            if club in ("Real Madrid", "Atlético Madrid", "Deportivo La Coruña"):
                pass
        return f"{season_label} {club} season"
    if country == "germany":
        if "Bayern" in club:
            return f"{season_label} FC Bayern Munich season"
        return f"{season_label} {club} season"
    if country == "france":
        return f"{season_label} {club} season"
    return f"{season_label} {club} season"


def club_season_id(season_label: str, ident: str) -> str:
    club = strip_country(ident)
    slug = re.sub(r"[^a-z0-9]+", "-", club.lower()).strip("-")
    end = season_label.replace("–", "-")
    return f"{slug}-{end}"


def export_league_matches(
    df: pd.DataFrame,
    comp: str,
    start: date,
    end: date,
    ls_id: str,
) -> list[dict]:
    sub = df[(df.competition == comp) & (df.date >= start) & (df.date <= end)].copy()
    sub = sub[sub.full_time == "F"]
    out = []
    for row in sub.itertuples(index=False):
        out.append(
            {
                "date": row.date.isoformat(),
                "homeIdent": row.home_ident,
                "awayIdent": row.away_ident,
                "homeGoals": int(row.gh),
                "awayGoals": int(row.ga),
            }
        )
    return out


def load_seasons_from_curated() -> list[tuple]:
    cfg_path = ROOT / "data/curated/m1-coverage-1.json"
    if not cfg_path.exists():
        return SEASONS
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    rows = []
    for ls in cfg.get("leagueSeasons", []):
        rows.append(
            (
                ls["leagueSeasonId"],
                ls["competitionCountry"],
                date.fromisoformat(ls["seasonStart"]),
                date.fromisoformat(ls["seasonEnd"]),
                ls["wikipediaLeagueSeasonTitle"],
                ls["leagueId"],
                ls["leagueDisplayName"],
            )
        )
    return rows


def write_results_fixture(df: pd.DataFrame, season_rows: list[tuple]) -> None:
    seasons_matches: dict[str, dict] = {}
    for (
        ls_id,
        comp,
        start,
        end,
        _wiki,
        _league_id,
        _league_name,
    ) in season_rows:
        matches = export_league_matches(df, comp, start, end, ls_id)
        n_clubs = len({m["homeIdent"] for m in matches} | {m["awayIdent"] for m in matches})
        expected = n_clubs * (n_clubs - 1) if n_clubs else 0
        print(
            f"  {ls_id}: {len(matches)} matches, {n_clubs} clubs, expected={expected}, ok={len(matches) == expected}"
        )
        seasons_matches[ls_id] = {
            "leagueSeasonId": ls_id,
            "competitionCountry": comp,
            "seasonStart": start.isoformat(),
            "seasonEnd": end.isoformat(),
            "matches": matches,
        }
    res_dest = ROOT / "data/fixtures/league-results/m1-coverage-1.json"
    res_dest.parent.mkdir(parents=True, exist_ok=True)
    res_dest.write_text(
        json.dumps({"schemaVersion": 1, "seasons": seasons_matches}, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {res_dest}")


def main() -> None:
    if not PARQUET.exists():
        print(f"Missing parquet at {PARQUET}; run pipeline once to clone schochastics.", file=sys.stderr)
        sys.exit(1)
    df = pd.read_parquet(PARQUET)
    season_rows = load_seasons_from_curated()
    if season_rows is not SEASONS:
        print("Using league seasons from data/curated/m1-coverage-1.json (fixture only)")
        print("Match counts:")
        write_results_fixture(df, season_rows)
        return
    out = {"schemaVersion": 1, "leagueSeasons": []}
    for (
        ls_id,
        comp,
        start,
        end,
        wiki_league,
        league_id,
        league_name,
    ) in season_rows:
        sub = df[(df.competition == comp) & (df.date >= start) & (df.date <= end)]
        hc = Counter(sub.home_ident)
        teams = sorted(t for t, c in hc.items() if c >= 10)
        season_label = season_label_from_id(ls_id)
        clubs = []
        for ident in teams:
            explicit = ALIASES.get(ident, (None, None))[1]
            if explicit and "1998–99" in explicit and season_label != "1998–99":
                explicit = None
            title = wikipedia_club_season_title(season_label, ident, comp, explicit)
            display = strip_country(ident)
            clubs.append(
                {
                    "clubSeasonId": club_season_id(season_label, ident),
                    "clubDisplayName": display,
                    "seasonLabel": season_label,
                    "leagueId": league_id,
                    "leagueDisplayName": league_name,
                    "divisionTier": 1,
                    "leagueSeasonId": ls_id,
                    "wikipediaSeasonTitle": title,
                    "schochasticsIdent": ident,
                }
            )
        out["leagueSeasons"].append(
            {
                "leagueSeasonId": ls_id,
                "leagueId": league_id,
                "leagueDisplayName": league_name,
                "seasonLabel": season_label,
                "wikipediaLeagueSeasonTitle": wiki_league,
                "competitionCountry": comp,
                "seasonStart": start.isoformat(),
                "seasonEnd": end.isoformat(),
                "clubs": clubs,
            }
        )
    dest = ROOT / "data/curated/m1-coverage-1.json"
    dest.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {dest} with {sum(len(ls['clubs']) for ls in out['leagueSeasons'])} club-seasons")

    write_results_fixture(
        df,
        [
            (
                ls["leagueSeasonId"],
                ls["competitionCountry"],
                date.fromisoformat(ls["seasonStart"]),
                date.fromisoformat(ls["seasonEnd"]),
                ls["wikipediaLeagueSeasonTitle"],
                ls["leagueId"],
                ls["leagueDisplayName"],
            )
            for ls in out["leagueSeasons"]
        ],
    )


if __name__ == "__main__":
    main()