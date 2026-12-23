# v71: no rebounding in the park 1v1

Shine: "In the 1v1s in the park make it so if you miss its the other guys ball, no rebounding".

- In a street game (`m.street`) a missed shot ends the play: it's the other man's ball, checked up top after a second. A
  blocked shot counts as a miss, so the blocker gets it.
- Unchanged: make it take it, a foul keeps the ball with the man who got hit, out of bounds and the 14 s shot clock go to
  the other man, and a steal is "take it back".
- Where: the `_ballTick` wrapper in match.js's street section. Only a miss or a block leaves the ball `loose`, so it is
  called before anybody can reach for it (`_stTake(team, 'miss')`).
- ui.js: the rules card and the opening feed line say it, and REB is gone from the 1v1's final card.
- Checked by `node tests/street.js`: 40 full games on generated rosters, no rebounds, the right man checks it every time.
