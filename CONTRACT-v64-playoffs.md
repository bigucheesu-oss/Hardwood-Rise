# v64 NBA-style playoffs (Shine, Dec 20): "8 from each conference, best of 7, with a play-in tournament first"

## Conferences (sim.js)
- Two conferences of 15, `team.conf` = 'East' / 'West' (fixed map by team id, set in makeLeague and on every load).
  The split goes snake-style down the opening league's ratings, so neither side starts stacked (71.3 vs 70.9).
- `Sim.CONFS`, `Sim.confOf(id)`, `Sim.confStandings(st, conf)`. `Sim.standings` is still the league-wide table.
- Seeds by win %, wins, team rating, id. Regular season schedule and team W-L are unchanged.

## Format (general rules, every season)
- Seeds 1-6 per conference are in. Play-in, one game each: 7 hosts 8 (winner = 7 seed), 9 hosts 10 (loser out), then the
  7-8 loser hosts the 9-10 winner for the 8 seed. 11-15 go home.
- Then best-of-7 series, 2-2-1-1-1 (better seed hosts games 1, 2, 5, 7): 1v8, 4v5, 3v6, 2v7; winners meet in bracket
  order (conference semifinals, conference finals). Finals: the two conference champions, home court to the better record.
- One night = one game of every matchup still going in the round: yours is played (or simmed) by you, the rest are simmed
  with box scores. When your series ends the round's other series finish and the next round starts. A top-6 seed waits
  out the play-in; a 7-8 winner waits out the 8-seed game. Out (or never in): everything is simmed to a champion.

## State
`st.playoff = { fmt: 2, round 0-5 (0 play-in, 1 first round, 2 conf semis, 3 conf finals, 4 Finals, 5 over), pis (play-in
night 1/2), alive, seed (conference seed), conf, made (in the 16), seeds [16 ids after the play-in], cseeds {East, West},
pi {conf: {s78, s910, s8}}, n (your playoff games), bracket { r1[8], r2[4], r3[2], final, champion } }`.
A matchup: `{ a, b, seedA, seedB, conf, need (1 or 4), wa, wb, g [[sa, sb, aHome]], winner, loser, pi }`.
`bracket.champion`, `bracket.final.a/b` and `seeds` keep the old meaning for frontoffice/tweeter/dynamite.
`nextGame` in the playoffs: label "First Round · Game 3" / "Play-In · 7 vs 8", week = REG_GAMES + your game number,
`series { round, name, game, need, us, them, seed, oppSeed, pi }`. The night passed to Dynamite/Tweeter/Days carries
`ser { us, them, need, over, out, adv, champ, pi, status }`. `Sim.playoffView(st)` builds the bracket for the UI.
Season results: Champions, Lost Finals, Lost conference finals, Lost conference semifinals, Lost first round,
Lost in the play-in, Missed playoffs. Old saves inside the old 8-team bracket restart their playoffs in this format.

## UI / shows
- LEAGUE > STANDINGS: one table per conference (your conference first), playoff and play-in lines; during the playoffs and
  the summer after, a bracket card on top (play-in, three rounds per conference, the Finals, your matchup outlined).
- TODAY: the series line under the game tag ("Corsairs lead 3-1 · One win from moving on"), playoff games in LAST RESULTS.
- Dynamite: playoff race segment is per conference (6 in, 7-10 play-in); pregame says the game number and what's riding on
  it; postgame reacts to series lead/trail/tie, the play-in, a series won, elimination, the Finals.
- Tweeter: playoff dates run mid-April to mid-June, the field post lists both conferences, game-day posts carry the series.

## Tested
Generated leagues, 10-20 seasons each, player moved between teams every season: 0 rule failures in 60+ seasons (16
unique seeds, 8 a conference, top 6 in, 11+ out, play-in pairings, 4 wins a series, home pattern, Finals across
conferences, your logged games = your matchup games). Finals length spread 4-7 games; titles split East 10 / West 10
over 20 seasons. Old 8-team save mid-playoffs loads and finishes in the new format.
