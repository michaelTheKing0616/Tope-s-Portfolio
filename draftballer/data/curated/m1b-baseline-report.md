# M1B Phase A baseline report (untuned)

Generated: 2026-12-31T15:00:58.384Z

## Data fix — before / after (same formula, playing-time inference + squad de-cluster)

| Metric | Before | After |
|--------|--------|-------|
| Oblak 2014–15 OVR | 69 | 69 |
| Harry Kane 2015–16 OVR | 77 | 77 |
| Harry Kane 2018–19 OVR | — | 73 |
| Count at OVR 31 | 34 | 34 |

## OVR 31 cluster

After squad de-cluster and the league-apps ≥3 filter, **34** club-season rows share OVR **31**: they sit at the **backup-band floor** within sparse or weak squad cohorts (low minutes, inferred playing time, or thin league data), not a separate hard-coded constant.

## Pairwise split (seed `m1b-pair-split-v2`, stratified by position group)

Held-out share: **34.0%** (target 28–38%). Per-bucket counts: `{"GK":{"tuning":119,"heldOut":56},"CB":{"tuning":138,"heldOut":73},"FB":{"tuning":66,"heldOut":44},"DM":{"tuning":43,"heldOut":17},"CM":{"tuning":66,"heldOut":39},"AM":{"tuning":53,"heldOut":20},"W":{"tuning":51,"heldOut":26},"ST":{"tuning":48,"heldOut":26}}`.

## Spread

- % ratings ≥ 90: 0.00%
- % squads with distinct star/starter/backup bands: 100.0%
- % squads failing 20% integer cap: 0.0%

## Pairwise baseline

- Tuning: 89.2% (521/584)
- Held-out: 82.7% (249/301)

## Top 25 OVR

- 84 p-cristiano-ronaldo 2018–19 juventus-fc-2018-19 (ST)
- 83 p-aymeric-laporte 2018–19 manchester-city-2018-19 (CB)
- 83 p-dwight-yorke 1998–99 manchester-united-1998-99 (ST)
- 83 p-nemanja-vidic 2008–09 manchester-united-2008-09 (FB)
- 82 p-david-beckham 1998–99 manchester-united-1998-99 (CM)
- 82 p-eliaquim-mangala 2018–19 manchester-city-2018-19 (CB)
- 82 p-jaap-stam 1998–99 manchester-united-1998-99 (CB)
- 81 p-bernardo-silva 2018–19 manchester-city-2018-19 (CM)
- 81 p-edwin-van-der-sar 2008–09 manchester-united-2008-09 (GK)
- 81 p-fernandinho-footballer-born-may-1985 2018–19 manchester-city-2018-19 (DM)
- 81 p-gary-neville 1998–99 manchester-united-1998-99 (CB)
- 81 p-ivan-rakitic 2014–15 fc-barcelona-2014-15 (CM)
- 81 p-lionel-messi 2014–15 fc-barcelona-2014-15 (W)
- 81 p-nicolas-anelka 2008–09 chelsea-2008-09 (ST)
- 81 p-sergio-aguero 2018–19 manchester-city-2018-19 (W)
- 80 p-andy-cole 1998–99 manchester-united-1998-99 (ST)
- 80 p-dani-alves 2014–15 fc-barcelona-2014-15 (CB)
- 80 p-ederson-footballer-born-1993 2018–19 manchester-city-2018-19 (GK)
- 80 p-gabriel-jesus 2018–19 manchester-city-2018-19 (W)
- 80 p-john-stones 2018–19 manchester-city-2018-19 (FB)
- 80 p-kyle-walker 2018–19 manchester-city-2018-19 (CB)
- 80 p-neymar 2014–15 fc-barcelona-2014-15 (ST)
- 80 p-patrice-evra 2008–09 manchester-united-2008-09 (CB)
- 80 p-raheem-sterling 2018–19 manchester-city-2018-19 (AM)
- 80 p-rio-ferdinand 2008–09 manchester-united-2008-09 (CB)

## Bottom 25 OVR

- 31 p-nicolas-frey 2018–19 chievo-verona-2018-19 (CM)
- 31 p-nicolo-brighenti 2018–19 frosinone-calcio-2018-19 (CB)
- 31 p-pepin-footballer-born-1996 2018–19 parma-2018-19 (DM)
- 31 p-ryder-matos 2014–15 cordoba-cf-2014-15 (W)
- 31 p-scot-gemmill 1998–99 everton-1998-99 (CM)
- 31 p-shayne-bradley 1998–99 southampton-1998-99 (W)
- 31 p-vadis-odjidja-ofoe 2015–16 norwich-city-2015-16 (DM)
- 30 p-andrea-seculin 2018–19 chievo-verona-2018-19 (CM)
- 30 p-ben-gibson 2018–19 burnley-fc-2018-19 (CM)
- 30 p-bukayo-saka 2018–19 arsenal-fc-2018-19 (W)
- 30 p-chris-doig 1998–99 nottingham-forest-1998-99 (FB)
- 30 p-fran-serrano 2014–15 cordoba-cf-2014-15 (CB)
- 30 p-geoff-thomas-footballer-born-1964 1998–99 nottingham-forest-1998-99 (CM)
- 30 p-havard-nordtveit 2018–19 fulham-2018-19 (CB)
- 30 p-iago-bouzon 2014–15 cordoba-cf-2014-15 (CB)
- 30 p-joao-carlos-teixeira 2015–16 liverpool-2015-16 (DM)
- 30 p-jordan-rossiter 2015–16 liverpool-2015-16 (DM)
- 30 p-kevin-toner 2015–16 aston-villa-2015-16 (CM)
- 30 p-pedro-chirivella 2015–16 liverpool-2015-16 (AM)
- 30 p-peter-fear 1998–99 afc-wimbledon-1998-99 (DM)
- 30 p-sebastien-perez 1998–99 blackburn-rovers-1998-99 (CM)
- 30 p-steve-sidwell 2015–16 stoke-city-2015-16 (DM)
- 30 p-steven-davis 2018–19 southampton-2018-19 (CM)
- 29 p-nick-pope-footballer 2018–19 burnley-fc-2018-19 (CM)
- 29 p-peter-crouch 2018–19 burnley-fc-2018-19 (CM)

## Famous names (best club-season in pool)

- p-lionel-messi: 81 (2014–15) (1 seasons)
- p-cristiano-ronaldo: 84 (2018–19) (3 seasons)
- p-zinedine-zidane: not in pool (0 seasons)
- p-thierry-henry: not in pool (0 seasons)
- p-steven-gerrard: 69 (2008–09) (2 seasons)
- p-frank-lampard: 72 (1998–99) (2 seasons)
- p-john-terry: 76 (2008–09) (3 seasons)
- p-petr-cech: 74 (2008–09) (3 seasons)
- p-sergio-aguero: 81 (2018–19) (2 seasons)
- p-harry-kane: 77 (2015–16) (2 seasons)
- p-kevin-de-bruyne: 69 (2018–19) (2 seasons)
- p-virgil-van-dijk: 73 (2018–19) (2 seasons)
- p-ngolo-kante: not in pool (0 seasons)
- p-mohamed-salah: 77 (2018–19) (1 seasons)
- p-sadio-mane: 80 (2018–19) (2 seasons)
- p-robert-lewandowski: not in pool (0 seasons)
- p-manuel-neuer: not in pool (0 seasons)
- p-jan-oblak: 69 (2014–15) (1 seasons)
- p-raheem-sterling: 80 (2018–19) (2 seasons)
- p-miranda-footballer-born-1984: 66 (2014–15) (2 seasons)
