# v142: the best players are ranked by winning

Shine: "make the best players ranking not by overall but from highest chance to win vs to lowest, like the best players without attributes."

`Sim.winChance(st, p)` -> `{ v, pct, g, pm, wp, from }`. `pct`: put him on an average team against an average team, how often do they win?
(impact.js `winning`, `worth`.) It reads his results only (`p.im`):
- his box scores next to an ordinary man at his position in the same minutes (`F.per`, this season's league, worked out once a night),
- plus-minus a game,
- his team's record in his games times his part of its production.
Ratings, overall, Intangibles and potential are not read. `v` is in points of team strength, 0 = the average starter; `pct` uses the
league's own odds (`WIN_W`). Best man in a league about 65%, average starter 50%, deep bench 42%.

- Season to season: `p.im[10]` is what he was worth when the season began. It gives way as the minutes come in (450, about 13 games).
- Nobody has seen him play (a new league, a rookie): a guess from his ratings, which shrinks each game and is gone after 15.
- Display only. Nothing in a game, a contract or a coach's head reads it.

Where: `Sim.leagueLeaders` (LEAGUE > STARS in a career and as commissioner, Tweeter's top 25) and the commissioner's PLAYERS tab, where
it is the first choice in SORT BY and what the list opens on; Overall is the second. The row shows his team's wins and his +/-, never his overall.
A free agent or prospect who has never played has no place in it and shows his overall. The ? explains it.

Weights: 7,300 player seasons of generated leagues against what each man really adds to an average team there (`computeRating`).
Several mixes do equally well; this is the one that leans on wins the most.

## Tests
`node tests/best-players.js [summers ahead] [leagues]`: wiping every rating mid-season leaves the order the same; it goes with what players
really add better than their overall does (0, 6 and 14 summers ahead: 0.88, 0.89, 0.83 against 0.76, 0.85, 0.77); an old save, a trade, a career.
`tests/find-player.js`: the list on the screen is the same ranking.
