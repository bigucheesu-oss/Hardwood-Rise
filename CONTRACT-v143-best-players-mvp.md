# v143: the best players list is the MVP rating, highest to lowest

Shine: "just make it highest to lowest mvp ratings, like an actual best players list, keep the ovr on it." (Replaces v142's chance to win,
which was a wrong reading: `winChance` and its part of impact.js are gone. A save that met v142 has an 11th number in `p.im`; nothing reads it.)

`Sim.mvpBoard(st)` -> everybody in the league, best first: `{ id, v, a (season averages or null), w, l }`. `v` is `awardRows`' `mvp`, the number the
vote and the Dynamite desk's ladder go by (v92: 70% box score, 30% team wins). Two things so that one list can hold everybody:
- short of the games minimum (55% of the nights so far): his share of it;
- the first 15 nights: last season's box score fills in, less each night (his ratings if he has none). Team wins come in at the same pace.
From night 15 on, for anybody with enough games, it is the vote's number to the last digit. The trophy's top six rule isn't in the list.

Where: `Sim.leagueLeaders` (LEAGUE > STARS, Tweeter's top 25) and the commissioner's PLAYERS tab (opens on it, first in SORT BY). The row:
overall in the box, MVP rating under it, points and team record in the text. Free agents and prospects aren't in the race and show their overall.

## Tests
`node tests/best-players.js [summers ahead] [leagues]`: same scores and order as `mvpLadder` at four points of a season and in a career, opening
night, games missed. 0, 6 and 14 summers ahead pass. `tests/find-player.js`: the screen shows the same list, with the overall.
