# Free football data sources for the all-time draft simulator

Researched 29 December 2026 for Tope. This builds on sections 1.7, 2.4, 3.3 and 4.7 of `sportverse-plan-final.md`. It is a product recommendation, **not legal advice**. Licences were read on the primary source unless marked otherwise.

## 1. Short answer

**No fully free, commercially safe source covers everything the game needs.** The free sources that are safe for commercial use cover identity, results and international tournament squads well. None of them gives historical **club-season squads with season stats** across many decades, and none gives **attribute ratings** (pace, finishing, dribbling and so on).

The best free route is a stack:

1. **Wikidata (CC0)** as the identity backbone: names, birth dates, nationality, positions, and club spells with start and end dates.
2. **English Wikipedia (CC BY-SA 4.0)** for the missing core: club-season squad tables, season appearances and goals, player career tables by season, and squads for the Euros, AFCON, Copa América, Asian Cup and Gold Cup. Commercial use is allowed, but it requires attribution and **share-alike on the adapted data**.
3. **openfootball (CC0)** for World Cup squads from 1930 to 2026, club and international results, and a player list with positions and birth dates.
4. **martj42 international results (CC0)** and **schochastics football-data (ODC-BY)** for calibrating the simulation.
5. **Our own ratings**, derived from the stats above plus team strength, honours and a small hand-checked set of legend anchors.

The main decision for Tope: accept CC BY-SA share-alike on the Wikipedia-derived part of the database (credit Wikipedia and publish that derived dataset under CC BY-SA), or pay for a licensed feed. Share-alike applies to adapted data, not automatically to the game code, but a lawyer should confirm how it applies to a database shipped to browsers.

## 2. What the game needs, and what is free

| Need | Best free option | Licence position | Coverage quality |
| --- | --- | --- | --- |
| Player identity, age, nationality, position | Wikidata | CC0, safe | Good. 394,055 items are "association football player" (SPARQL count, 29 Dec 2026). |
| Career history across clubs (Time machine) | Wikidata P54 spells with start/end, plus Wikipedia player career tables | CC0 / CC BY-SA | Wikidata spells are often year-precision. Wikipedia career tables give season-by-season apps and goals per club for many notable players (checked: Messi, Best, Milla, Maldini). |
| Historical club-season squads | Wikipedia club-season articles | CC BY-SA | Uneven. English clubs often have per-competition apps and goals back to the 1970s. Many continental clubs list only squad, position and nationality. Some seasons or clubs have no page (for example Santos 1970 and Al Ahly 1999 were missing under the names tried). |
| Season appearances and goals | Wikipedia season squad-stats tables and player career tables | CC BY-SA | Good for major clubs and notable players, thin for squad players at smaller clubs and for older eras. |
| National-team tournament squads | openfootball World Cup squads; Wikipedia "… squads" pages for other tournaments; Fjelstul World Cup Database | CC0 / CC BY-SA / CC BY-SA | Strong. World Cup squads exist for every edition 1930–2026 in openfootball. |
| Match results for calibration | openfootball, martj42, schochastics | CC0 / CC0 / ODC-BY | Strong for results. No player-level events. |
| Attribute ratings | None free and safe | — | Must be derived in-house. |
| Competition formats | Official regulations (already verified in plan §4.6) | Facts, encoded by us | Done in the plan. |

## 3. Comparison table

"Commercial" means use in a public game with ads and a purchase. "Derived ratings" means building our own ratings from the data.

| Source | What it has | Coverage and depth | Licence | Commercial use | Redistribution | Derived ratings | Attribution | Limits / freshness | Upstream flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Wikidata** | Identity, DOB, nationality (P1532), positions (P413), club spells (P54) with start/end and often spell totals for apps (P1350) and goals (P1351) | 394,055 footballers; 142,162 club-season items for 10,939 clubs, but players are almost never linked to a season item (only 2 seasons had player links) | CC0 | Yes | Yes | Yes | Not required | Live. Spell totals are for the whole spell, not per season. | Community-edited; some facts originate from many sites, released as CC0 by contributors. |
| **English Wikipedia** (articles via API or dumps) | Club-season squad and squad-stats tables, player career tables by season, tournament squad pages | Decades, uneven by club and era (sample in §4) | CC BY-SA 4.0 (text) | Yes | Yes, under share-alike | Yes, but the derived dataset may need to be CC BY-SA | Required, with link to page and licence | Live, edited daily. Table formats vary a lot, so parsing needs per-format handling and checks. | Some tables cite Transfermarkt or other sites as references. Facts are not owned by those sites, but do not copy their tables wholesale; keep provenance per row. |
| **openfootball** (football.json, country repos, worldcup, players, clubs) | Fixtures and results; World Cup squads 1930–2026 (number, position, name, birth date, and for older editions caps and club); a few club squads | football.json 2010/11–2026/27; England results archive back to the 1880s/1890s. Club squads only for England 2014-15 (6 clubs) and 2023-24, and Spain, Italy, Germany 2023-24. Euro squads only 2021 and 2024; Copa América only 2021 and 2024. | CC0 | Yes | Yes | Yes | Not required | Current season updated daily by GitHub Action; players repo last pushed June 2024. | World Cup and club squads cite Wikipedia. |
| **martj42 international_results** | Men's full internationals: results, shootouts, goalscorers with assists | 1872 to Nov 2026 (last push 23 Nov 2026) | CC0 | Yes | Yes | Yes | Not required | Updated periodically | Gathered from Wikipedia, RSSSF and federation sites. |
| **schochastics/football-data** | 1.2M+ results, 207 domestic leagues, 20 international tournaments | 1888–2023 | ODC-BY | Yes | Yes | Yes | Required | Last push March 2026 | Compiled from public sources. |
| **Fjelstul World Cup Database** | Squads, player appearances, goals, bookings, standings, men's and women's World Cups | All World Cups | CC BY-SA 4.0 | Yes | Yes, share-alike | Yes, share-alike | Required (author, notice, link) | Last push June 2026 | FIFA match reports and Wikipedia. |
| **Fjelstul English Football Database** | 208,028 English league matches 1888–2024, team appearances, standings | England only; "appearances" are team-per-match, not player-level | CC BY-SA 4.0 | Yes | Yes, share-alike | Yes | Required | — | Wikipedia. |
| **MUFC historical dataset** (jgib645) | One club, 1878–2026: line-ups, player season rows | Manchester United only | CC BY 4.0 | Yes | Yes | Yes | Credit dataset and MUFCInfo | Occasional updates | MUFCInfo with permission; Wikipedia. Useful as a model and for one club. |
| **Wyscout / Pappalardo event dataset** | Event data, line-ups | Big-five leagues 2017/18, World Cup 2018, Euro 2016 | CC BY 4.0 (stated in koenvo repackage README) | Yes | Yes | Yes | Required | Static | Useful only to calibrate attribute proxies on one modern season. |
| **StatsBomb Open Data** | Rich event data, line-ups | 80 competition-seasons, 24 competitions, including historic World Cups and La Liga 2004–2021 | Custom user agreement | **No**: forbids commercial exploitation of the data or analysis derived from it | **No**: forbids distributing to third parties | No | Logo required | Last push Nov 2026 | Do not use in the public game. |
| **football-data.co.uk** | Results, match stats, odds | Up to 22 divisions back to 1993/94 | Site says use is "intended for private individuals only, NOT commerical…" | **No**, without permission | Unclear | — | — | Weekly | Do not use commercially without written permission. |
| **Transfermarkt datasets** (dcaribou, also on Kaggle as "player-scores") | 12 tables: players, appearances, line-ups, valuations, transfers, national teams; 65 competitions | Mostly modern top flights | Repo says CC0 | **Unsafe**: upstream scraped from Transfermarkt | — | — | — | Updates paused since July 2026 (per curated list) | **Scraped from Transfermarkt**, whose terms forbid automated copying. A CC0 label from a republisher does not clear the upstream terms. This is the current game's source (D1). |
| **Kaggle FIFA / EA player datasets** (e.g. FIFA 22 complete player dataset) | EA attribute ratings | FIFA editions | Kaggle page shows CC0 | **Unsafe** | — | — | — | Static | **EA / SoFIFA ratings.** Same problem as D2. The Kaggle European Soccer Database (ODbL) also contains SoFIFA attributes. |
| **football-data.org** | Fixtures, tables, scorers; squads only on paid "Deep Data" | Free: 12 competitions | API terms | Free tier exists; FAQ requires "Data provided by football-data.org" | — | — | Required | Free: 10 calls/min, delayed scores. Squads and line-ups from €29/month (third-party review, Nov 2026). Little history on free tier. | Not a historical squad source. |
| **API-Football (API-Sports)** | Fixtures, squads, player season stats | 1,200+ leagues; history mostly from about 2010 | Terms page blocked by Cloudflare for automated fetch; plan §4.7 records it allows apps but grants no publication licence for underlying data | Free plan exists | No resale | — | — | Free: 100 requests/day (third-party comparison, Dec 2026) | Modern seasons only. |
| **Sportmonks** | Squads, player stats, line-ups | Free: Danish Superliga, Scottish Premiership, plus 2 rotating top leagues; 180 requests/hour | Terms | Free plan is for building and testing | — | — | — | Paid from €29/month | Sportmonks says logos and photos are not licensed through the API. |
| **TheSportsDB** | Player bios, teams, some squads, artwork | Crowd-sourced, uneven | Terms updated 14 Dec 2026 | **Free API is for developing and testing**; publishing an app needs Premium or Business | Local caching allowed | — | Not required | Free: 30 requests/min | Artwork has its own image-licence flags. |
| **FBref / Sports-Reference** | Player season stats, deep history | Hundreds of competitions | Data-use page blocked by Cloudflare; not verified today | Treat as not licensed for reuse | — | — | — | Advanced Opta stats removed Jan 2026 | Do not scrape. |
| **ClubElo** | Club Elo ratings since 1939 | European clubs | Terms not verified | Unknown | — | — | — | — | Could be a team-strength input only after checking terms. |

## 4. Sample checks

**Wikidata (SPARQL and entity data).**
- Lionel Messi (Q615) has 8 "member of sports team" statements. Each club spell has start and end dates and spell totals, for example Barcelona 2004–2021 with 520 appearances and 474 goals, and Argentina with 208 appearances and 126 goals. These are **career-spell totals, not season stats**.
- Query for players whose Barcelona spell started in 2008 returned players who joined in 2008 (Piqué, Alves, Busquets and others), not the full 2008/09 squad. So Wikidata can approximate a squad from overlapping spell dates, but it cannot list a season squad exactly, and it misses loans and mid-season moves.
- The 2008–09 Barcelona season item (Q170605) exists but lists no players.

**Wikipedia (API).**
- 2008–09 FC Barcelona season: squad table with number, position, nationality, name, age, appearances and goals; a "Squad stats" table with starts, appearances and goals split by competition.
- 1975–76 and 1976–77 Liverpool, 1980–81 Liverpool, 1998–99 Manchester United, 1999–2000 Bayern Munich, 2004–05 Liverpool, 1990–91 Red Star Belgrade, 2000–01 Galatasaray: squad tables with appearances and goals by competition.
- 1969–70 and 1970–71 AC Milan, 1966–67 Celtic, 1986–87 Porto, 1994–95 Ajax, 2003–04 Porto, 1985–86 Steaua, 1996–97 Dortmund, 2006–07 Chelsea: squad list with position and nationality only, no stats.
- 2025–26 Arsenal: squad table with positions, birth dates, height and signing details.
- Tournament squad pages (2010 World Cup squads, Euro 2004, AFCON 2002/2004/2023, Copa América 1993/2019, Asian Cup 1996, Gold Cup 2000): number, position, player, date of birth, caps, club, and sometimes international goals.
- Player pages for Messi, Best, Milla and Maldini each have a career table by club and season with league, cup and continental appearances and goals.

**openfootball.** World Cup 1970 squads list number, position, name, caps and club. World Cup 2022 squads list number, name, position and birth date. England 2014-15 Arsenal squad lists number, name, nationality, position and year joined, and cites Wikipedia.

## 5. Recommended free stack and pipeline

1. **Identity layer (CC0).** Pull Wikidata footballers: label, aliases, birth date, country for sport, positions, height, and club and national-team spells (P54) with dates. Keep the Wikidata QID as the permanent player id.
2. **Season squad layer (CC BY-SA).** Use the Wikipedia API or dumps to read club-season articles ("YYYY–YY Club season") for the target clubs and seasons. Parse squad and squad-stats tables into rows: season, club, player, position, nationality, appearances, goals, starts. Link each row to a Wikidata QID through the Wikipedia page link on the player name. Store the source page URL and revision for attribution.
3. **Career layer (Time machine).** Combine Wikidata spells with Wikipedia player career tables by season. This gives each player's seasons at each club, with apps and goals where available.
4. **National teams.** Use openfootball World Cup squads (CC0) for 1930–2026, and Wikipedia squad pages (CC BY-SA) for the Euros, AFCON, Copa América, Asian Cup and Gold Cup. Fjelstul (CC BY-SA) adds World Cup appearances and goals.
5. **Results for calibration.** Use openfootball results (CC0), martj42 internationals (CC0) and schochastics (ODC-BY). Compute team strength per club-season from results (an Elo or points-based rating).
6. **Manual curation.** Hand-check the most drafted club-seasons and legends. Fill gaps for famous older squads by hand from sources we are allowed to use, and record the source.
7. **Manifest.** Every shipped row carries source and licence. A build check fails if Transfermarkt, EA/SoFIFA or StatsBomb rows appear (plan D1, D2, D8).
8. **Licence separation.** Keep CC0 data and CC BY-SA data in separate tables so the share-alike obligation is clear. Show credits on an in-game credits page.

## 6. Deriving our own ratings

No free, commercially safe attribute dataset exists. Build ratings from licensed inputs:

- **Overall rating per player-season:** start from the team's strength that season, then adjust for the player's share of appearances and starts, goals per appearance by position, age curve, honours and awards, and international caps. Normalise by era and league so a 1970s defender and a 2010s defender can be compared.
- **Attributes for Fusion:** split the overall into Pace, Finishing, Dribbling, Passing, Defending, Physicality and Aerial, and goalkeeper attributes, using position profiles. For example, a centre-back's overall leans on defending, aerial and physicality; a winger's on pace and dribbling.
- **Attribute signals we can get for free:** position and sub-position (Wikidata, Wikipedia), goals by competition, height (aerial, physicality), age (pace declines), and appearances. These are weak signals for dribbling and passing, so those attributes will lean on position profile plus overall.
- **Modern calibration only:** the Wyscout 2017/18 event data (CC BY 4.0) can be used to check that position profiles are sensible, for example that wingers dribble more. It covers one season only.
- **Legend anchors:** a small, documented set of hand-set ratings for famous players, as the plan already suggests. Do not target EA's ratings.
- **Confidence:** show a low-confidence card where season stats are missing, or keep that player out of competitive pools.
- **Proof:** the plan's tests apply. Run thousands of simulations with and without each attribute or chemistry link and check the right match stat moves.

## 7. Gaps and how to handle them

| Gap | Handling |
| --- | --- |
| Exact historical club-season squads with stats for many decades | Wikipedia is the only broad free source, with CC BY-SA share-alike. Expect uneven stats; use squad lists without stats plus derived ratings where stats are missing. |
| Older eras (before about 1960) and smaller leagues, Africa, Asia, South America | Thin on Wikipedia. Limit early launch to well-covered clubs and seasons, and add others as curation allows. |
| Attribute ratings | Derive in-house (§6). Accept that dribbling and passing are estimates. |
| Assists and advanced stats | Sparse historically. Do not rely on them for ratings. |
| Hidden gem clues (age, appearances, goals) | Age from Wikidata or Wikipedia; appearances and goals from Wikipedia season tables where present. Hide the gem where clues are missing. |
| Logos, crests, photos, competition names | Not covered by any data licence here. Use original art and descriptive competition names (plan §4.7). |
| Free API tiers | Useful for current squads only, not for decades of history. Several free tiers are for development or testing. |
| Terms not verified today | API-Football terms, FBref data-use page and Transfermarkt terms were blocked by Cloudflare for automated fetch. The plan's earlier reading of Transfermarkt §11.1 stands. |

## 8. Sources flagged as scraped or restricted

- **Transfermarkt datasets (dcaribou / Kaggle "player-scores")**: scraped from Transfermarkt, despite a CC0 label. Do not use.
- **Kaggle FIFA/EA datasets and the Kaggle European Soccer Database**: contain EA/SoFIFA attributes. Do not use the ratings.
- **StatsBomb Open Data**: research only, no commercial use, no redistribution.
- **football-data.co.uk**: private, non-commercial use only, per its own page.
- **TheSportsDB free tier**: development and testing only.
- **FBref**: do not scrape; terms not verified today.

## 9. Source links

- Wikidata licensing: https://www.wikidata.org/wiki/Wikidata:Licensing
- Wikipedia reuse: https://en.wikipedia.org/wiki/Wikipedia:Reusing_Wikipedia_content
- openfootball football.json: https://github.com/openfootball/football.json (licence https://github.com/openfootball/football.json/blob/master/LICENSE.md)
- openfootball worldcup: https://github.com/openfootball/worldcup
- openfootball players: https://github.com/openfootball/players
- openfootball england: https://github.com/openfootball/england
- martj42 international results: https://github.com/martj42/international_results
- schochastics football-data: https://github.com/schochastics/football-data
- Fjelstul World Cup Database: https://github.com/jfjelstul/worldcup
- Fjelstul English Football Database: https://github.com/jfjelstul/englishfootball
- MUFC historical dataset: https://github.com/jgib645/MUFC-Historical-Dataset
- Wyscout / Pappalardo dataset: https://figshare.com/collections/Soccer_match_event_dataset/4415000 and https://github.com/koenvo/wyscout-soccer-match-event-dataset
- StatsBomb Open Data: https://github.com/statsbomb/open-data (licence https://raw.githubusercontent.com/statsbomb/open-data/master/LICENSE.pdf)
- football-data.co.uk: https://www.football-data.co.uk/data.php
- Transfermarkt datasets: https://github.com/dcaribou/transfermarkt-datasets
- Transfermarkt terms: https://www.transfermarkt.com/intern/anb
- Kaggle FIFA 22 dataset: https://www.kaggle.com/datasets/stefanoleone992/fifa-22-complete-player-dataset
- football-data.org coverage, pricing, FAQ: https://www.football-data.org/coverage , https://www.football-data.org/pricing , https://www.football-data.org/documentation/faq
- API-Football pricing and terms: https://www.api-football.com/pricing , https://www.api-football.com/terms
- Sportmonks free plan, pricing, integrity: https://www.sportmonks.com/football-api/free-plan/ , https://www.sportmonks.com/football-api/pricing/ , https://www.sportmonks.com/integrity-support/
- TheSportsDB pricing and terms: https://www.thesportsdb.com/docs_pricing.php , https://www.thesportsdb.com/docs_terms_of_use.php
- Sports-Reference data use: https://www.sports-reference.com/data_use.html
- Curated map of open football data: https://github.com/withqwerty/open-football
- Reep identity register: https://github.com/withqwerty/reep
- Third-party API comparison (Dec 2026): https://www.football-charts.com/best-football-data-apis
- Third-party football-data.org review (Nov 2026): https://sportsapis.dev/apis/football-data-org

Sample files are in `/workspace/sportverse-audit/free-data-samples/`.
