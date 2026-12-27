# v129: screen coverage and the rotation behind it

Shine: "players are scoring like every time on pick and rolls, the center like isnt rotating and help defence doesnt come anymore".

Cause: v122 and v123 emptied the lane (good), but nothing had ever told the screener's defender what to do. He followed his man up to the screen, and the crowd
in the lane had been covering for it. The helper on a drive was whoever stood nearest the ball, even a man it had already gone past. The tests missed it because
they played without the coaches' game plans, and without a plan nobody calls a pick and roll.

All in match.js, "v129 SCREEN COVERAGE". Rules on positions and ratings only, never on names.

- `off.cov` (`_cover`): on from when the screen is about to be set until it has come to nothing. `big`, `low`, `off` (the ball has come off it), `tag`.
- The big drops off the screener and keeps ball and rim in front of him: 1 to 3.2 m behind the screen. Closer against a shooter, deeper the slower he is and
  the less he reads (P DEF, IQ). He goes back to his man when the one who was screened is in front again.
- The low man: far side, the worst shooter out there, the better rim protector. At the edge of the paint while the screen is on, between ball and rim once
  the ball is off it. If the roller is loose he takes him (`cov.tag`), sooner the smarter and the better his I DEF.
- `_helpPick` / `_meet`, for every drive: the helper is a man who can be in the way before the ball is. If the first one is beaten the next one steps up.
- The paint is as open as before when there is no screen and no drive. Your own player is never moved, and nobody waits for you to help.

## Numbers (a trip off a ball screen, with game plans, generated rosters 0, 5 and 9 summers on)
| | v121 | v126 | v129 |
|---|---|---|---|
| points | 1.2 | 1.36 to 1.43 | 0.95 to 1.17 |
| ends at the rim | 68% | 92% | 41 to 48% |
| nobody contesting it there | 55% | 70% | 30 to 40% |
| points a team a game | 47 | 49 to 53 | 47 to 48 |

Tests: `tests/screens.js [summers ahead] [games] [first game]` (plays with game plans), `tests/offball.js` still holds the open paint.
