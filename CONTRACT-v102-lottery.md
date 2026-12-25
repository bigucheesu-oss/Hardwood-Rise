# v102 (Shine): "make a draft lottery"

The NBA's current rules (approved May 2026), on records and seeds only, so it holds for every generated season.

## The drawing (frontoffice.js)
- 16 teams, 37 balls: the 3 worst records 2 balls each, the other 7 that miss the play-in 3, the 9 and 10 seeds 2, the
  losers of the 7-8 play-in games 1. Every lottery pick is drawn. The 3 worst can't fall past #12 (`mustDraw`).
- A pick can't be #1 two years running or top five three years running (`F.lotHist`, by the pick's original team).
- A team above the second apron has no balls: its pick goes in behind the lottery, 10 spots back or at the end (as before).
- Then everybody else, worst record first. Round 2: the lottery picks turned around (#1 picks last of them), then the
  standings. The order is the table as the season ended (`F.snap.order`), not re-sorted with the summer's ratings.
- `lotteryOdds(counts)` is the exact chance of every pick for every group. `pickWorth(est)` prices a traded pick with it, so
  GMs pay about the same for the worst team's pick as for the tenth worst's.
- `F.lottery = { s, n, rows: [{ id, own, g, seed, w, l, pick, balls, p1, out, no1, no5 }], seen }`.
  `Sim.foLottery(st, last)`: the odds if the season ended today (`live`), this summer's result, or with `last` the latest one.

## The show (lottery.js) and the screens
- `HR.Lottery.play({ view, me, year, teamById, logo, Snd, reduced, app, doneLabel })`. The drum holds the balls of the teams
  still alive; picks are read from the last to #6 on their own, then the top five on a tap, #2 and #1 together. SKIP goes to the end.
- Career: once, on the way into the front office. Commissioner: after DRAFT + FREE AGENCY or SIM 1 SEASON, before the picks.
  WATCH THE LOTTERY replays it. LEAGUE > STANDINGS has the odds table (from 8 games in).
- News line, and Tweeter posts from the real result (`lotteryNight`).

## Tests
`tests/lottery.js [seasons] [seed]`: the rules on simmed leagues, 20,000 drawings against the exact odds, the bans, the apron.
`tests/lottery-show.js [seasons ahead] [shots folder]`: the show in the real game on four screen sizes, and the commissioner's.
Twelve leagues, 12 seasons each, against v101: 90+ players 9.0 (8.9), mean OVR 70.1 (70.2), spread of win% .097 (.094),
different champions per 36 seasons 22 (25): the flatter odds help the very worst teams a little less.
