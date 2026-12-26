# v113: the pass and dunk ratings you can see

Shine: "pass rating effects how fast the pass is too, dunk rating effects how far the player can dunk from ... youbve done a great job
with the new animations, add more for flashy dunks, tomahawks, 360s windmills, and posters to go along with it".

All of it is a rule for everybody: ratings, speed, room and tendencies. Nothing knows a name or a team.

## Passes (match.js `_zip`, `_passTo`, `_roomAt`)
- Pass 69 is the old speed (14.5 m/s). 45: 10.5, 60: 13, 75: 15.5, 90: 18, 99: 19.3. Hard ones go on a line, soft ones float.
- The longer it hangs, the further a defender can come into the lane, and the more ground the closeout makes up. A computer passer
  knows his own arm when he looks for an open shooter.
- Checking the ball (one on one) and feeding a shooter in practice are tosses: the same speed from anybody. When the check ball followed the
  Pass rating, the catch came at a different moment and `tests/cutoff.js` 5 and 7 seasons ahead lost what P DEF is worth on a crossover.

## Takeoff (match.js v113 block)
- `_dunkFrom(p, speed)`: how far from the middle of the rim he can go up. At a run 60: 2.2 m, 70: 2.5, 80: 2.8 to 3, 90: 3.5, 99: 4.1 to 4.3
  (the free throw line is 4.2). Standing still nobody gets more than about 1.5. All in metres, so the size of the court doesn't matter.
- `_launch`: the computer decides once a drive, a couple of steps before his range. The lane has to be clear (`_flightPath`), or there is
  one man at the rim and he fancies going over him (`_posterOdds`, the v59 rule on its own). If somebody comes over while he is already in
  range he goes then. `dr.up.from` is where he takes off; `_takeoff`, `_gath` and `_goUpFrom` use it.
- You: FINISH on a drive goes up as a dunk from your range when the lane allows it, and by itself 0.6 m before it.
- Longer flights hang longer (up to 0.64 s) and cost a little (0.03 a metre past 2.6). Too slow to get there: another step first.

## Dunks (sprites.js `FIN`, match.js `_show`)
- New: `toma2` two-hand tomahawk, `clutch` double clutch, `glide` one hand from way out, `cradle`, `btl` between the legs, `spin360`,
  `spinmill` 360 windmill, `poster2` two hands over him, `posthawk` tomahawk over him.
- `FIN` can also say `legs` (the shape at the top), `arch` (chest back and through) and `bt` (the ball changing hands). `SPIN` ones are
  turned by the engine (`_spin`) and drawn from whichever side he faces (`FIN_TURN` in scene.js).
- Picked by room, Dunk rating (78 and up for the first of them, 90 for between the legs), the flashy tendency; more on the break and in the
  All-Star Game, much less in a one-possession last minute. `HARD`: what each costs; `AIR`: how long it takes.
- The scoreboard names them; from the free throw line it says so. The crowd gets up for the showy ones (`show` on the score event).

## Test
`node tests/dunks.js [summers ahead] [games]`; also `tests/finish.js`, `tests/motion.js`.
