# v99: nobody gets run past every play

Shine: "Im playing ones with my teammate on the park and im running past him every play, didnt we just work on this".
The v89 cut-off (`_cutSpot`) was still there, but how much of the angle he took was (P DEF - 50) / 45, so it only worked from
about 65. The median player is a 58. A bot going round a 40, 50 or 60 beat him clean 100% of the time, a 70 about 15%.

- **match.js `_defense`, on the ball**: every drive is now read well or badly, once, when it starts (`gd.rd`, from `READ_LO`,
  `READ_K` per point of P DEF, `READ_N` luck). He takes that much of the angle and the first step, and sees it sooner on a good
  read (`READ_T`). Never less than the v89 rule gave, so high ratings are as before. Bites, stuns and screens still beat it.
- **One on one** (`m.street`, not practice): a man slower than the ball gives it up to 1.1 m more room, since nobody is behind him.
- Beaten clean, % of drives: P DEF 40 / 55 / 70 / 90 = 45 / 35 / 11 / 8. Teammates by position PG-C 42 / 38 / 10 / 17 / 41 (a
  center was 100). Six seasons ahead 39 / 28 / 29 / 26 / 26. Full 5v5 games, computer on everyone: 60.2 -> 62.1 points a team,
  FG 48.7% -> 48.2%.
- **Tests** `tests/cutoff.js [seasons ahead]`. `tests/finish.js` plays 14 games a league by default (5 was too few for its medians).
