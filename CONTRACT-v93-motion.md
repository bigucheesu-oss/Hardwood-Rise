# v93 How everybody moves

Shine: "Games have players clipping into each other a bunch and sliding all over the place, they all off ball look like
they're ice skating ... a full deep clean so it's cleaner, higher quality, realistic, and more fun to watch in general".

What was wrong: a man without the ball always faced the ball, so 78% of the ground covered off the ball was run sideways or
backwards; the running pictures barely lifted a foot and played on a clock instead of on the ground covered; two bodies could
stand in the same place (13 s a minute closer than half a metre, men walked through each other 20 times a minute); spots were
picked again every tick; and help defenders never really helped, so nobody was ever open out there.

All of it is a rule for everybody (ratings, tendencies, who has the ball). Nothing knows a name or a team.

## Legs (sprites.js, scene.js)
- `HR.Sprites.gait(look, kit, q, view)`: walk, jog, run, sprint, back-pedal, defensive slide and upright side-step, worked out
  joint by joint for front, back and profile. `gaitLen(look, g)` is the metres one cycle covers; `Actor.gaitTex` advances the
  phase by the ground really covered, so the planted foot stays planted. The head turns to what he is watching (`drv.watch`).
- Pictures are plain pixels in an LRU (3000), at most 4 new ones a frame (`gaitStat.left`); past that the last one stands.
- The refs use the same legs (`officialLook`).
- New standing poses `ready` (no ball, play on) and `help` (off-ball defender). `stance` is for the man on the ball, and boxing out.

## Feet (match.js)
- `_hips(p, d, sp)`: has he turned to run, or is he squared up. Squared up he can only shuffle (`SHUF_D` 3.5, `SHUF_O` 2.5 m/s);
  to cover ground he turns and runs. The man on the ball slides up to about 4.5 m/s first. Your own player is never slowed.
- Off the ball he starts for a new spot only when it has really moved (0.34 m, 0.5 on defence) and slows into it.
- Off-ball defenders ease toward a moving help spot (`aimX`, `aimZ`). The rebounding spot is picked once a shot.
- A rebounder has the ball up in his hands, then brings it in.

## Bodies
- `_around`: he sees who he is about to run into (1 s ahead) and goes round him. Exempt: the man working the ball, your thumb,
  screens, and pairs that are meant to meet (`_meant`).
- `_separate`: solid. `BODY` 0.68 m, 0.58 on the boards, `TOUCH` 0.54 with the ball or a shooter, 0.46 in the air. Only the speed
  into each other is taken away. Post bodies (v90.2) and strength contact (v90) still sit on top.

## The game around it
- Two passes away a defender really is in help; the closeout is a run and then chopped steps (`capV = 1.3 + 1.4 * distance`).
- `_roomAt`: open means how much room he will have when the pass gets there. `_bestPass` uses it.
- `_kickOut`: a computer driver who has drawn the help looks once for a shooter who is alone (passing, `finish`, `share`).
- An open catch is a shot. The v58 rule stands: nobody takes a contested three.
- One big lives inside. The second one steps out, or to the elbow. Two help defenders keep 1.5 m between them.
- With bodies no longer overlapping: rim blocks 0.155 -> 0.21, rim fouls 0.20 -> 0.24, passing lanes 0.27 -> 0.5, reaches 0.19 -> 0.215.

## Measured (3-minute quarters, 12 games, today / 6 summers on; before in brackets)
- Closer than half a metre: 0.85 / 0.83 s a minute (13.1 / 14.7). Walked through each other: 0.2 / 0.1 a minute (20 / 22).
- Side-on or backwards off the ball: 13% / 12% of the ground (78% / 79%), all of it at a shuffle.
- A team: 30.3 / 33.0 points (27.6 / 31.8), FG 52% / 52% (51 / 51), threes 23% / 24% of the shots (8% / 7%), turnovers 2.7 / 2.5 (3.5 / 3.3).
- `node tests/motion.js [summers] [games]` holds these.
