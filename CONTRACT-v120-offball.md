# v120: the four without the ball

Shine: "players should move around more realistically off ball like a actual basketball team".

Before: a spot each, and they stood on it (still 58% of the time, 18 stretches of 4 seconds a game). Now they play off the ball. Rules on
where people are and what their ratings are, never on names. All in match.js, "v120 OFF THE BALL"; state lives in `off.mo`, one per trip.

- `_ringAt` says where on the arc the ball is; `FILL` says which spots belong to that. `_fill` puts the free men on them, walking the least.
  `p.next` = a spot he leaves for in a moment, `p.spot` = the one he has.
- `_passed`: the passer cuts, screens away, or steps into the next open spot. `_outTo`: where a cutter comes back out.
- `_driveSpace`: on a drive somebody fills behind the ball, the wing in its way slides to the corner, the big on that side goes round.
- `_pin`, `_pinTick`, `_pinHit`: a screen off the ball for a shooter (Three or Mid from 70 up). The man guarding him is held up (0.12 to
  0.95 s) by Perimeter D, strength and IQ. `_offRead`: the passer sees him come open after his own delay (`_lag`, v116) and hits him.
- `_motionTick`: every second or two, if nothing is on, something starts: a screen, two weak side men swapping, a big flashing to the elbow (more
  if he can shoot or pass). Smarter teams and motion sets wait less. `p.fid`: small steps of a man on his spot.
- Defense (`_defense` wrapper): a man who runs is run with, a shooter coming off a screen is chased. Early in the clock teams are a little
  choosier (`thr` in `_handler`), so the points a game stay within about 4% of what they were.
- Not in isos (still a clear-out), the street, practice, warmups. Your own player is never given a job; he counts as standing where he stands.
- `onEvent('offball', { k: 'screen' | 'cut' | 'swap' | 'flash' | 'hit', who, to, team })`, for tests; the HUD ignores it.

A team a game now: about 26 screens off the ball, 6 swaps, 6 flashes, 2 give-and-gos; still 32% of the time.

Test: `node tests/offball.js [summers ahead] [games] [first game]`.
