# v164: the league gets a heart

Shine (Dec 30): "something too strict in your mechanics ... no underdog stories that can be built ... its about making a system where stuff like that is
possible while keeping the stats and standings realistic ... your missing something and symbolically i think its a heart."

What was wrong: a simmed game was decided before it was played. A weighted coin picked the winner, a score was made up, and the points were handed out to the
players. Nothing a player did could win a game. Now the players play it, and the score is what they made. Nothing in here picks an underdog or a big night.

## Games (`sim.js`)
- `playGame`: every simmed game, possession by possession. Who shoots, from where, how good the look is (`shotProfile`), who rebounds, passes, steals. Box score = score.
- `gameEdge` is what one team has on the other in points: rating and plan (`EDGE_K` .92 a point), hustle, tools, gel, belief, home court (`HOME_PTS` 2.3, times
  `HOME_PO` 1.75 in the playoffs). `chanceOf` turns it into the odds the menus and the Tweeter show; favourites win as often as it says.
- A hot hand and an off night are real (`believe`, `p.fm`), so are career nights: 17 games of 50 a season in the league, one of 60 a year.
- Gel (`gelOf`): regulars who have been together for years are worth up to 2.5 points, a team of strangers starts that far behind.
- Belief (`BELIEF` 5, `moveBelief`, `t.bel` [season, -.5 to .5]): moves by how surprising a result was, double in the playoffs. **Hustle** makes more of a big win,
  **Composure** forgets a bad loss. 40% of it is still there in the fall.
- Sharing the ball (`setTouch`: `CAST_GIVE`, `EVEN`, `THIRD`, `CAP_K`, `EXTRA`): next to stars a role player gives up shots and gets better ones.
- Career games (`GameSession`) use the same gel, belief, playoff home court and bigger swings from night to night.
- Finals MVP: a man who sat the Finals out isn't judged on the rounds before (it once gave the award to a bench player at 1.3 a game; v75 to v163).
- Fixed on the way: an odd point in `splitPoints` was handed out as a three by men who don't shoot them.

## Trades (`frontoffice.js`)
- `road`: a man is worth the seasons ahead of him, with his potential, his age and his contract. `talent` is exponential, so stars cost stars. Salary is a price tag.
- `misread`: how wrong a GM is about a player goes by his Business. All of them get it wrong sometimes, a bad one more often and by more.
- `buildDeal`: up to three players and four firsts a side, bargained over; the better negotiator gets more of what is on the table. `findDeal`: a seller calls 3 to 20
  teams (Business again) and takes the best offer. Nobody gives his best player away for cap room.
- `F.trades` entries also have `aPk` and `bPk`, the draft picks' worth. Pick values follow the draft.

## Stories (`stories.js`, new)
- Watches the games, the series and the years, and writes down what is worth telling. Nothing in the game reads it back. `st.league.tales[season]` =
  [[weight, kind, headline, text, id]], the best 8 of a season, 4 once it is 30 years old. The loud ones are in the news too.
- Kinds: night, shot, upset, comeback, underdog, run (a low seed that lost the Finals), dynasty, wait, rise, ring, home, revenge, nobody, late, climb, fall.
- LEAGUE > HISTORY: a season's best headline is in its row, and its card opens on STORY.

## Measured (generated leagues, 13 seasons each)
| | v163 | v164 | NBA |
|---|---|---|---|
| champions by seed, 1 to 7 | 171/43/13/8/5/0/0 of 240 | 68/20/9/1/2/2/2 of 104 | 51/16/8/1/0/1/0 of 77 |
| most points in a game, by league | 58 to 62 | 65 to 72 | |
| 50 point games a season | 2 | 17 | 18 (2024-25) |
| 80 to 84 rated, 29 to 35 minutes: 30 wins or fewer / 60 or more | 17.6 / 10.6 | 17.3 / 14.7 | |
| 50 wins again a year later | 71% | 63% | 65% |
| 30 wins or fewer, 50 within five years | 16% | 28% | 35% |
| leading scorer, 10th, 50th | 30.7 / 25.7 / 17.2 | 31.6 / 26.0 / 16.6 | 32.7 / 24.9 / 17.6 |
| value won a trade, GM Business under 25 / over 80 | no pattern | -7.2 / +7.5 | |

Saved: `t.bel`, `p.fm`, `L.par` (how the league as a whole looks, once a fortnight), `L.fate`, `L.tales`, `aPk`/`bPk`. A save from before gets them as it plays.
A season sims in about a fifth more time than it did.

Tests: `node tests/alive.js [seasons] [leagues]`. Bounds moved with the scoring: `minutes` (bench per 36, rebounds), `all-round` (four jobs .80), `lottery` (a 2nd pick is worth more
than a 7th now), `loose-ball` (offensive boards up to .385), `season-awards` (its planted season has a plus-minus), `history-ui` (STORY first).
