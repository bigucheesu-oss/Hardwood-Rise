# v134: passes, shot fakes, passes out of a jumper, blocks and boards

Shine: "for passing make fancy passes like if its a regular pass than whatever but for a pass or zip thats to an open man or cutter make their be
flashier passes like no looks behind the backs and one hand passes like lamelo, they should make sense depending on where the person their passing
to is, also add passing out of a jumpshot, pumpfakes. And also make a better blocking animation but also like effect, right now when they block it
it just turns into a rebound, make it into a actual loose ball or spike it, chase down blocks too!"

**The rig** (`HR.Sprites.move(look, kit, q, view)`, table `MOVES`). Every move is key frames of a man in three dimensions (feet, hips, trunk, both
hands, the ball), turned to the camera like the jumper. Running, his legs keep running under it. The engine says what he is doing in `p.mq`:
`{ k, t, hand, aim, face, eye, air, ball }`. The head never leaves its distance from the shoulders.

**Passes** (`_passStyle`, `PASS`). An ordinary pass is a chest, bounce, overhead or long pass. To an open man or a cutter it can be a one-hand whip,
a no-look (he looks at somebody else), behind the back (only to the side the ball is NOT on, never across a defender's hands) or a drop-off to a man
trailing him. How often: his passing, his tendencies, his badge. Only drawing: when the ball arrives and who can steal it are as they were.

**Fakes** `m.pumpFake()`: letting go of SHOOT straight away (a tap). Who bites goes by his defensive IQ, how good the shooter is and how close it
looks; the nearest first, rarely two. The computer fakes too, and drives by a man who left his feet.
**Out of a jumper** `m.command('pass', i)` while he is up and has not let go. No shot is counted. The computer does it when help leaves somebody.

**Blocks** (`_swatted`, `how` on the 'block' event): `swat` and `spike` are live loose balls, `stands` goes out of play (the shooting team keeps it
and what is left on the clock), `pin` is off the glass, `chase` is from behind on a break. Somebody has to run a swatted ball down; the shot
clock does not reset for the shooting team. `_chaseWho`: anybody behind the play who can get there, by speed, jump and will.
**Boards** the rebounder goes up for it (`act 'board'`, then `snag`), or bends for it (`scoop`).

Tests: `tests/moves.js [summers ahead] [games]`.

**v136, out of a jumper.** Shine: "if there mid jumpshot and there completely smothered by a jump contest and someones open, if theyre iq and pass
rating is decent enough theyll attempt to pass out of the jumpshot, shouldnt be too rare". `_smothered`: somebody up in the air with him, right on
him, at any moment before it leaves his hand. `_outlet`: a man with room, a clear lane and a better look. Then his passing and IQ: a poor passer
nearly always forces it, a decent one gives it up about half the time, a smart one seven times in ten. One rule for everybody.
