# v98: the shootaround is the real game

Shine: "the camera should just pan and become the regular gameplay but as a shoot around ... it should just be the same as
like a game or practice but shooting around with your team". The separate shootaround in pregame.js is gone.

- **match.js** `new HR.Match({ us, them, mc: true, warm: { T, from: { x, z, v } | null } })`. Same players, shots, meter, dribble
  moves and physics as a game. Everybody else has a ball of his own (`p.wb`); `warmBalls()` lists them. The best rebounder with
  no ball (`m.warm.feed`) boards your shots and throws them back. PASS to a teammate and he shoots it. No clock, fouls, steals
  or stats. Spots come from each player's ratings, so any generated roster works. `m.warm`: `left, made, shots, streak, on, over`.
  Events: `score` (with `streak`), `miss`, `warmnet`, `warmgot`, `warmend`.
- **scene.js** `matchCam` stays on you. `Scene.outfits(fn | null)` puts everybody in warm-ups and back. `cine({ run: true })` keeps up
  with you, which is how the tunnel's camera becomes the game's. `setScene('arena', { host })`: whose floor it is; away games are
  now on the other club's floor (the benches stay the two teams').
- **ui.js** `warmCourt(g)` = `{ prep(), go(at, done), stop() }`, passed to `HR.Pregame.run` as `court`. `WARM_T` = 60 s. SKIP goes
  to the intros, TIP-OFF to the game. While it runs `G` is a temporary game; `stop()` puts the real one back.
- **pregame.js** `PH.runout` runs you round the basket, `PH.shoot` hands over position, speed and camera and fades itself out.
  With no `court` it goes straight to the intros. `HR.Pregame.shirt(look, team, number)` is the warm-up outfit in both places.
- **Tests** `tests/shootaround.js [seasons ahead]`, `tests/pregame.js` (the hand-over).
