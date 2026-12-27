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
