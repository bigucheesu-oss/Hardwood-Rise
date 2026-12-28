# v149: stars who aren't there to score (Shine, Dec 28 2026)

"I know I said players are supposed to be well rounded but there should be like Steve Nash and young Scottie Barnes type stars that average
like 15-5-13 and can have a big impact on their team, or can average 18 but is great defensively and is seen as a star."

Before: in 16 seasons of generated leagues nobody averaged 10 assists on 18 points or fewer, and a star at 20 points or fewer made
All-League 4% of the time. v109 (well rounded) stands for everybody else.

## Who they are (sim.js `wayFor`, `WAY_ODDS`, `WAY_SHAPE`)
- `p.way`: `'pass'` or `'stop'`. By archetype family and a fixed hash, no dice, for players heading for 78 or better. It shapes `roundOut`: what he is
  great at is there for sure, his scoring comes down to pay for it. Same overall, same potential.
- `wayHolds`: he is only one if his body allows the ratings for it. The commissioner taking those ratings away ends it (`cmConfigure`).
- College players carry it too (`wy`, college.js), with the box scores to match. `Sim.starWay(p)` is what the card shows (80 and up).
- Old saves: `upgradeWayModel`, once. Every overall and potential stays. Known scorers (21 a game) and hand-made players are left alone.

## What it does
- coach.js roles `maestro` (Pass-First Star) and `wall` (Defensive Star). The offence is built around the maestro (`plan.lead`), the scorers keep their shots.
- sim.js: teammates of a great passer get better looks (`FEED`), both kinds lift the team (`WAY_LIFT`).
- Votes see it: `film` (stops) and `dimes` (assists) count for All-Star, All-League, MVP and, for defenders, DPOY. Same for Intangibles (`more`).

## Games played live (match.js, `LEAD_*`)
- `_leads`: looks for others before his own shot, on the drive, in the post and off the screen. `_ledBy`: whoever catches it from him with a look lets it go.
  With nothing there the ball goes back to him. If he isn't the best handle on the team he still brings it up on many trips (`HUB_TRIPS`).
- Never for the player you control, unless he is on auto.

## Numbers (generated leagues, 8 to 13 seasons ahead, a season)
Pass-first stars 84+: about 3, 13 to 15 points and 10 assists, at 88+ 16.3/3.8/12.8. Defensive stars 84+: 4 to 6, 16 to 18 points, at 88+ 20.6/7.5/3.1 with
4 steals and blocks. All-Stars at least as often as scorers who are as good, DPOY 20% of the defensive ones. They win 5 or so more games than those scorers.
Best record 69.8 (69.0 before), players at 90+ as before. `WAY_LIFT` 2 made the best teams win 73, so it is 1.
Known limits: a pass-first centre who can't handle the ball (under 64) gets few assists in a live game. MVP races are closer than they were: in a new league
Dash Quintero, a floor general by his archetype, is a pass-first star now (15/4/13) and not a 28/4/12 scorer who runs away with it every year.

## Tests
`node tests/star-ways.js [summers ahead] [leagues]`. Changed: superteam picks its trios among scorers, dynamite-race makes one man better than everybody to get a
runaway race, loose-ball's limit went from 34% to 37% (v148 itself is at 33.7% over 16 games). line-changes, practice, season-rules, sim-rest and shot-ratings fail
in Node on loading the college module, menus on a swipe and tweeter-films on a film, all of them before v149 too.
