# v128: the jumpshot, and shots off the run

Shine: "work on smoother more realistic jumpshot animation and make it look more realistic when shooting off the run, right now the
momentum stays but its still the same jumpshot animation, it should look like their off run with their legs more turned and out."

It is only what you see. When a shot goes up, when it leaves the hand, whether it drops: decided where they always were (whole games
on fixed seeds come out identical to v126, down to the last dice roll).

- **One motion** (`HR.Sprites.jumper(look, kit, q, view)`): dip, rise, set point, release, follow-through, landing, arms down, worked
  out from his joints in three dimensions and turned to the camera, 60 pictures a second, any height of man.
- **Two clocks** (`p.jq`, from `Match.jumpClock`): `tl` his legs, `ta` his arms, in seconds of a usual jumper (off the floor 0.24, out of
  his hand 0.52, down 0.76, done 1.32). Let go early and the arm still goes all the way through. A free throw keeps his feet down.
- **Off the run**: `run` is how much floor he covers in the gather, in his own leg lengths, `go` which way. He plants one foot after the
  other, his shoulders come round to the rim, his hips stay turned the way he was running and his legs kick out that way in the air.
  Drifting backwards they kick out in front of him. The faster he was going, the more of it.
- **Squaring up** (`q.face`): a fade out of the post turns over the shoulder away from the nearest defender instead of flipping round.
- **The ball** starts at his fingertips (`shot.off`, a picture offset gone by the time it is at the rim).
- The three-point contest shoots the same shot.

Files: `match.js` (last block), `sprites.js` (`jumper`), `scene.js` (`Actor.jumpTex`), `contest.js` (`_shotTick`).
Test: `node tests/jumpshot.js [summers ahead] [games]`.

## v131: the neck, and the jump off the run

Shine: "on a good chunk of the shots the neck gets like too long fix that ... the run jump shot animations are looking better but as an
example i ran from the left to the right and shot it and to the plant it is really good but the jump looks unnatural, maybe the body
should rotate or more realistic direction of the legs."

- **Neck**: see v133.
- **His body turns**: he comes in facing the way he runs (`J.a0`) and his shoulders are still coming round to the rim on the way up, square
  just before the ball leaves (`q.face`). Part way round he is drawn with a narrower chest and the number slid round it (`P.narrow`, `P.turn`),
  and the scene goes from his side to his back as he turns.
- **His legs**: instead of hanging split in a running stride they come through together (`JUMP.sweep`), swing out the way he was going,
  hips following his shoulders round, and he lands on both feet under him.

## v133: his head stays put

Shine: "Now they look a but hunchback when they shoot and there hear gets too low, it should just stay around the same distance from head
to torso." v128 lifted the head a pixel at the top, v131 sank it three. Now `B.hd` is one number for the whole shot, from every side: the
distance he carries it at when he dribbles, a pixel under standing still. Nothing in the shot may move it (the test measures every frame).
