# v138: Intangibles, plus-minus, and coaches and GMs who go by results (Shine, Dec 27 2026)

"The highest overall doesn't mean the best player in the league. Overall should be affected by performance a lot. Add an
attribute called intangibles, based off of stats, consistency, plus-minus, and like record and impact on the team, so two 90
overall PGs averaging similar stats, one helping their team to the first seed while the other is missing the playoffs: one
should be like a 94 while the other is still like a 90. Like how 2K ratings are given."
"And make overall have less impact on coaches' and GMs' opinions, based on their impact on the team and stats."

## Three numbers for a player
- `p.ovr`: what everybody sees. The 13 ratings and his Intangibles (`p.ib`, 5 points of the rating = 1 overall).
- `Sim.skill(p)` = `p.ovr - (p.ib || 0)`: the 13 ratings alone. Everything that decides how a game goes, how a team is rated,
  how a player grows, declines and what his potential is reads this one. So winning never makes a team better at winning.
- `Sim.eyeOvr(p)` = skill + `p.eye`: what a coach or a GM goes by. The ratings, all of his results, and the stat sheet once more.
- For you: `Sim.ovr(player)`, `Sim.mySkill(st)`, `Sim.myEye(st)`.
New code that ranks or shows players uses `p.ovr`; code that plays, grows or generates them uses `skill`; money, minutes and
trades use `eyeOvr`. Changing ratings: `setOvr(p, ovrFor(p.attrs, p.pos))`, never `p.ovr = ...` on a man in the league.

## The rating (impact.js, pure, no dice)
`p.itg` 25-99, 70 = plays exactly what his ratings promise. Read again after every game from `p.im` = [season, games, mean
impact, spread, minutes, plus-minus, wins, last season's rating, last season's eye].
- Production: his numbers against what the league gets this season out of the same ratings, offence share and position
  (`fit`, worked out once a night, `league.imf`). Per minute and per night, so a small role is not a free ride.
- Winning: the record in games he played x his share of the team's production, bent so a great record is worth much more.
- Plus-minus: above what a man that good usually brings.
- Consistency: how much his nights differ from the usual for his numbers (from 5 games on).
- It believes the season as the minutes come in (minutes / (minutes + 450)); before that, last season's rating. Playoffs x1.5.
Nothing looks at who a player is or which team it is.

## Plus-minus
`pm` is the last stat key (rows from before have none and show a dash). A live game counts it from the score while a man is on the
floor (`p.pm` in match.js, `s.floorPM`). A simmed game shares the margin out (`Impact.plusMinus`), with dice of its own. A side
always adds up to five times the margin.

## Coaches and GMs
- Coach: minutes, roles and who the offence runs through go by `eye`. `tr` (trust) moves with plus-minus and results as well as points.
- GM: price, fit, trade grades, cuts and free agents go by `eyeOvr`. `gr` (his opinion) now moves a little every game, half from
  what the ratings promise and half from what the minutes are worth, plus the result, and never past -25 or 40 on results alone.

## Saves
`IMPACT_MODEL` / `upgradeImpactModel`: an older save gets its Intangibles from the season so far (averages, record, last games).

## Screens
Every player card and PLAYER > RATINGS: the rating, a word for it, ratings + Intangibles = overall, and the four parts. +/- in the
career table, game log and box score. Composure, Hustle and Compassion, which used to be called intangibles, are now MENTAL TRAITS.
The Commissioner types the overall he wants, Intangibles included.

## Also fixed: a live game that stood still
Since v134 a blocked shot flies on into the seats before it is blown dead. One that stopped between 0.1 and 1.3 m over the line
never got there: clock off, nobody allowed to touch it, for good. Now it is out once it has stopped rolling.

## Tests
`node tests/intangibles.js [summers ahead] [leagues]`, about a minute. The other suites compare ratings with `S.skill`.
Already failing before v138 and unchanged: dynamite-race (its seeds have no RUNAWAY any more), tweeter-films (does not know the Boxis film).
Also as before: shot-ratings (its thumb takes too few mid-range jumpers) and line-changes (in a live overtime game with 6-minute quarters
`floorMinutes` can round you down a minute; that function has not changed).
