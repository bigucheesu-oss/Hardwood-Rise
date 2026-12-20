# v55 Spin moves, behind-the-backs, contact, post-ups and fadeaways

Shine asked for spin moves and behind-the-backs, contact on drives, a POST UP button with post spins and post moves,
fadeaways (pull the stick back and shoot), the same moves for the other players, and jumpers that carry your momentum.

## Controls (MyCareer and the park 1v1)
- Small buttons above SHOOT and PASS while you have the ball: POST UP, SPIN, BEHIND BACK (SCREEN moved up beside them).
- SPIN: a 360 spin away from your man (or past him when he is square). A defender on the far side gets turned round.
- BEHIND BACK: the ball goes behind your back to the other hand; on a drive it takes the drive across.
- POST UP (within 8.5 m of the rim): back to the basket. The buttons change to HOOK, FACE UP and POST SPIN.
  - In the post: circle up = back him down (each bump gains ground by strength), a quick sideways flick = drop step,
    any other drag out = face up. POST SPIN spins off him to the rim and finishes.
- Fadeaway: pull the circle back (down) while you press SHOOT, from anywhere or from the post. You drift back as you rise;
  harder to block, a bit harder to make, better for good mid-range shooters.
- A running jumper carries what is left of your momentum through the air; the faster you were going the harder it is.

## Contact
- A defender square in your lane bumps you back (CUT OFF). One riding your hip (HE'S ON YOUR HIP) walls off that side:
  you cannot steer into him, and you get knocked off line every so often (strength decides how much).

## The other players
- Computer handlers spin or go behind the back off a man on their hip or one who cuts them off (by their handle rating),
  post up near the block, and pick hooks, drop steps, post spins, fadeaways or kick-outs from there.
  Good mid-range shooters take fadeaways when contested.

## Engine
- match.js v55 section (wrappers before `Match.NF = NF`): `_spinMove`, `_spinTick`, `_btb`, `_aiBtb`, `_hipCheck`,
  `_postStart/_postEnd/_postTick`, `_dropStep/_dropTick`, `_postAI`; wraps `_userDrive`, `_drive`, `_handler`, `_hdlTick`,
  `_defense`, `_anim`, `_move`, `_act`, `_shoot`, `_shotEV`, `command`, `tick`. Commands: `post`, `spin`, `btb`.
- Events: `bump` {me, byMe, hip|front|post}, `post` {on, why}, `move` labels SPIN MOVE, POST SPIN, DROP STEP, BEHIND THE BACK.
- sprites.js: new `fade` pose (4 frames). ui.js: buttons, cues, tips. scene.js: a small shake on contact.

## v55.1 (Shine: running shots should be fluid; spin should be drawn, not a button)
- A running jumper no longer stops dead at the gather: the feet keep moving (speed bleeds off through the gather), he
  takes almost all of what's left up with him and floats on through the release. Fades bleed the run off fast, then drift back.
- SPIN button removed. Draw a loop (about 300 degrees, any size, anywhere) inside the dribble circle to spin; he turns
  the way you drew it: anticlockwise spins back over the left shoulder and off to the right, clockwise off to the left (flipped in v55.1 at Shine's ask). In the post it is a post spin. dribble.js emits `spin` {turn}.
- POST UP too far out says GET CLOSER TO POST UP. Players past the first tips see NEW: tips for the spin and the fade for a few games.
