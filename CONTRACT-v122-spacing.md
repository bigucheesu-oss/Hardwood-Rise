# v122: floor spacing and an open paint

Shine: "The spacing is really bad and the paint is always crowded, make it realistic spacing and stuff."

## Offense (match.js)
- `SPOTS` are metres out from the rim (x) and across (z). Wings and slots stand a step behind the arc and as wide as the floor goes, corners are on
  the sideline, and a big without the ball waits outside the lane. `top` stays at 8.0: a one on one check starts there, and tests/cutoff.js depends on it.
- Only one non-shooting big plays inside. The second one goes out to a slot or a wing and screens from there.
- `_thruLane(T, p, q)`: does the straight line from p to q cross the lane. `_fill` charges for it when it hands out spots.
- `_goRound(T, p)`: a man on his way to a spot goes round the top or along the baseline, and one caught in the lane sprints out first.
  Cutters, rollers, post men, screeners and your own player are left alone.
- A cut starts only toward an empty side, and the big over there clears across first. A cutter who reaches the rim without the ball keeps going.

## Defense (match.js)
- `off.lowD`: the one helper who may stand in the lane, picked by whose man is nearest the rim, then by interior defence and blocks.
- Everybody else helps from the edge of the lane on his own man's side, or from the nail, and keeps away from a teammate's man.
- On-ball defenders, tags, helpers already rotating and your own player are left alone.

## Numbers (action phase, 20 games, before and after)
| | v121 | v122 |
|---|---|---|
| four or more men in the paint | 26% | 5% |
| none or one | 25% | 52% |
| offense in the paint without the ball | 0.62 | 0.27 |
| defenders in the paint | 1.98 | 1.4 |
| points a team | 48 | 44 to 47 |

A finish from under the board (`V.toX` in `_finJump`): in the air he still gets round to the front of it with a body in his way.

tests/offball.js [summers] [games] [first game] holds these ranges on rosters generated years ahead.
