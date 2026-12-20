# v59.2: three seconds and an open lane (Shine: "look at how crowded the paint is ... add a 3 second violation")

Cause (6 exhibitions, half-court sets): on average 3.2 players besides the ball handler stood in the lane (offense 0.95,
defense 2.1). Off-ball defenders sagged up to 60% of the way to the rim, the post spots (lblock/rblock) were inside the
lane, and there was no three-second rule. Coaching styles only change pace and pressing, not this.

- `_inLane(p, team)`: the paint, 4.9 m wide and 5.8 m off the baseline.
- `_lane3Tick` (after `_liveTick`): counts per player while his team holds it in the frontcourt (not during a shot or a
  loose ball). Offense: any man without the ball. Defense: a man not within 1.4 m of his man (2.2 m of the ball).
  Computer players step out at 2.0 s (offense, to the short corner) / 1.8 s (defense, toward his man).
- `_off3`: turnover, side inbound. `_def3`: technical, the offense's best free-throw shooter takes one, the offense keeps
  it with its shot clock (14 at least). Events 'violation' with kind 'off3' / 'def3'; the play call says which.
- `_defense` wrapper: off the ball only one defender (the best rim protector) may sit in the lane unless his man is
  in there; the others guard from its edge. On a drive or a post-up everyone helps as before.
- Sag: 0.2 + dB/36, capped at 0.48 (was 0.22 + dB/32 capped at 0.6); loaded-up walk-up sag 0.32 (was 0.4).
- Post spots moved onto the lane line (z 2.65).

After: 1.9 players in the lane on average (offense 0.2, defense 1.65), most often 1; ~1 offensive and ~1 defensive
three-second call in 6 games; scoring 72 -> 75 a game.
