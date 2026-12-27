# v144: they hold their spots, and call for the ball

Shine (Dec 27): "The off ball movement isnt what i was hoping, theres like no space to go because there trying to get in a lane. ... when a player
wants a ball ... how likely they should ... call for the ball if there like a scorer or an engine, and if they call for the ball then they should
shift a bit to a position where they can get a pass better", and "regular players call for the ball when there open".

- **Spots.** `_angle` (v123, everybody sliding along the arc after a passing lane) is gone. A man without the ball stands on his spot. The big's side:
  the corner there is the last one filled, and the man who goes there stands a step higher (`ldeep` / `rdeep`, moved to 3.3 m), not 1.8 m from the big.
- **Calling.** `p.ask = { of, w, open, t, end, hear, heard, yes, to }`, at most one man on a team at a time, about 30 a team a game (4-minute quarters).
  `_wants(T, p)` 0..1: his best way of scoring next to the other four, his role in the plan, being `off.engine` or `off.target`, less the more he is
  Pass first. Open men call, more the more they want it; men who want it most call with somebody near them too; a man out there who can't shoot
  hardly calls; the man the help left on a drive calls right away; a computer teammate's iso is left alone unless the caller is open.
- **The shift.** `_askSpot`: up to about 2.5 m from his spot (usually under 1), to the widest lane, his own man counted less because he comes
  along, never within 3.9 m of a teammate. If it is still shut he tries once more after 0.7 s. Then back to his spot. `_askGo` moves him.
- **The ball.** A computer ballhandler hears it after his `_lag` (IQ) and may say yes (`yes`): `_bestPass` then gives that man 0.06 to 0.22. The lane must
  be open as for any pass. With your player on the ball the same goes for the PASS button, and nothing is thrown for you.
- **What you see.** The `scall` movement in sprites.js (one arm up and waving, the other hand a target), for a sealing post man too, and a BALL! tag on
  his pass bubble (`passTargets()[i].call`); a caller out of the picture has his bubble at the edge of it.
- Your own player never calls by himself: that is still your CALL button. Event: `offball` with `k: 'call'`. Test: `tests/offball.js [summers] [games]`.
