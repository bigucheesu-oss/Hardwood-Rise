# v90: strength in contact

Shine: "i want strength to have meaning, posting up with much more strength than your defender will make you back them down
way easier and if you have high strength and a good dribble it raises the chances of you bumping them out the way when
they're on your hip and better at getting them off you on straight line drives and whatever more".

Before: a 40 point strength edge backed a man down 9% faster than an even matchup, and handle did nothing in contact.

## The rule (match.js, all in the v55 contact section)
- `_muscle(a, b)`: Strength against Strength, `STR_GAP` 28 points = 1 (a whole mismatch), 0 = even. Even matchups never win
  a contact roll, so the v89 drive defence is unchanged there. Same rule for you and the computer, every player, every season.
- `_bully`: does the ball handler win this contact? muscle^1.25 x (0.35 + 0.6 handle) x the defender's feet (P DEF outside,
  I DEF in the paint, up to -30%). One roll per contact (`WALL_T` 1.6 s). A weaker or even man always gets 0.
- `_shove`: the man who lost it stumbles 0.04-0.24 s, is slow for a beat, then recovers.

## Where it counts
- Post: ground per bump = 0.3 + muscle x 0.46 (x 0.24 when weaker) - I DEF. A big edge now and then knocks him back.
  You stop with room to go up (1.45 m), never under the basket.
- Man on your hip (`_hipCheck`): win it and he comes off you and that side opens again.
- Man in front (`_through`): win it and the drive goes on. Harder than the hip, and it takes some speed.
- Drop step or spin into a man sealing that side (`_moveThru`).
- Finishing at the rim with a body on you: strength moves the contest up to 1.5x as much as before.
- Computer: posts a much weaker man even at the same height, keeps backing down while it works, stops when he won't budge,
  goes to the drop step over weaker men and to face-ups, fades and passes against stronger ones.
- Not touched: rebounds (Rebound rating and minutes only), and the v89 rule that contact never sends you against your thumb.
- Calls (ui.js): BUMPED HIM OFF, POWERED THROUGH, KNOCKED HIM BACK, HE WON'T BUDGE; on defence BUMPED OFF, KNOCKED BACK, HOLDING HIM UP.

## Results
- Backing down, m/s at gaps -28 / -14 / 0 / 14 / 28 (generated bigs 4 summers ahead): 0.07 / 0.13 / 0.39 / 0.66 / 1.08.
- Bumped off the hip, 90 handle: even 0%, +14 43%, +28 80%; 55 handle at +28: 48%. In front: 0 / 30 / 53 / 25.
- 192 full computer games a side per roster set, old -> new: points a team 43.6 -> 44.7 today, 45.4 -> 46.0 six summers ahead.
- tests/strength.js [summers ahead]. tests/controls.js: its finish check counts 40 games, not 10 (about 1 in 11 starts a
  stride late in the old build too, so 10 games was a coin flip).
- Node tests that want the real Strength must set `global.window` and `global.HR` before requiring the game files.

## 1V1 LAB: VS THE TANK (ui.js `TANK`, `tankTest`)
- Shine: "add a 95 strength 85 dribble 6'8 dude to the 1v1 lab with a 92 layup and 94 dunk", "let my build just one v one a
  bot that is the tank". Your own player against him, park rules (make it, take it; miss, lose it), first to 11, nothing
  counts for the career. `debug.go('lab')` opens the picker.
- Computer players in any park 1v1 (not practice) now post up: Inside 60+, more than 14 Strength over the man on them, from
  up to 8.2 m. Before, nobody posted in the park. Against an even man nothing changes.

## v90.2 solid bodies in the post (match.js `_separate` wrapper, `POST_BODY` 0.56 m)
- Shine: "when he's posting up he's like posting through me and clipping past me". The ordinary nudge apart (0.7 m/s) could
  not keep up with a man backing down: against a 45 Strength defender he was inside the body 20% of the time and came out
  the far side in 8 of 30 post ups. Now the pair never overlaps: the overlap is given back every tick, split by strength
  (a landed bump moves the defender 90%), a defender walking into him is stopped where he is, and a man reaching or off
  balance still counts as a body in the way. Inside the body: 0% of frames, passed through: 0 of 30, at every strength.
- Backing down is slower for it, m/s at gaps -28 / -14 / 0 / 14 / 28: 0.00 / 0.05 / 0.20 / 0.35 / 0.73 (was 0.07 .. 1.08).

## v90.3 finishes leave the hand at the rim (match.js, last block: `FIN_BEHIND`, `FIN_EXT`, `FIN_AIR`)
- Shine: "often dudes are laying up or dunking from behind the backboard or mad far away". Over 1,000 computer finishes: 61
  left the hand behind the backboard and 93 from too far (dunks past 1.35 m, layups past 1.9 m). Now 0 and 0.
- A finish started more than 1.5 m out or behind the board takes the steps to the front of the rim first (up to 0.5 s),
  and covers the last of it in the air (up to 6 m/s toward the rim).
- Nobody drifts further behind the backboard during a finish. A drive does not start a finish from behind the board.
- Stood up by a defender short of the rim (dunk 1.6 m, layup 2.1 m): it becomes a pull-up jumper, not a finish from there.
- 24 full games on rosters six summers ahead: rim attempts a team 23.6 -> 22.0, points 46.0 -> 44.4.
