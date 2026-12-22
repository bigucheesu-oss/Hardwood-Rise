# v70: the finish starts earlier

Shine: "the layup should be triggered much earlier, idk what triggers it but im driving around my guy and its making me
pull up, when im driving and im like past the free throw line like it should put me into layup animation pretty quickly".

What it was: FINISH on a drive only meant a layup inside 3.4 m, and he only finished by himself at 2 m. Anywhere further
out the same button was a pull-up jumper.

- **FINISH past the free throw line is the finish** (`_atRim`, inside 4.8 m). He has to be driving at the rim: round his
  man and turning in counts, slowed by a man on his hip counts, along the baseline or away from the rim doesn't. With a
  defender standing square in the way of his next step it's still the pull-up: he's been cut off.
- **By himself**: with the lane open he gathers at 3.9 m instead of 2 (`_userDrive`). Hold FINISH on the way up to time it.
- **How a finish from out there goes** (`_shoot`, `_act`, `act.gT` / `act.relT`): he keeps his speed, takes whatever
  strides are left, gathers for the last two steps, goes up and lets it go at the rim (about 1.25 m out for a layup, 0.8
  for a dunk). Coming in on an angle or slowed, he takes another step instead of going up short. The meter fills over
  the whole of it. His man goes up when he does, not when the button went down.
- A defender who steps square in front while he's still on the floor stops him: it goes up from there as a runner, and a
  runner is harder the further out it's let go (`_shotEV`, -0.2 a metre beyond 2.4 m).
- Applies to anybody who starts a layup or dunk from 3 m or more, not only you.
- Numbers on generated rosters (seasons 1, 4, 8): open lane, FINISH at 4.6 m: was a jumper every time (0.83 a try), now a
  layup every time (1.52). Round his man, FINISH at 4.6 m: was a jumper every time, now a layup 134 of 139. Square into
  his man: still the pull-up 60 of 81. A scripted user: 0.96 / 1.07 / 1.25 a trip with a 60 / 80 / 94 handle
  (v68: 0.98 / 1.11 / 1.22). Computer games level.
- Checked by `node tests/controls.js`.
