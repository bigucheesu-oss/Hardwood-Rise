# v95 the pregame walk-in

Shine asked for a stadium that is alive before the game: in from the parking lot in your tunnel fit with a cameraman
walking backwards in front of you, a tunnel you can roam, the locker room, the run-out, a shootaround, and the intros in
the dark. `pregame.js` is all of it.

- `HR.Pregame.run(o) -> Promise('ok')`. `o`: `app, Snd, my, opp, home, playoff, label, seed, me {look, name, number, pos,
  fame}, us (tonight's five), roster, themRoster, kit, oppKit`. It only reads the game that is about to start.
- Four parts, in order: `walk` (lot, tunnel, interview room, lounge, locker room, the empty bowl), `runout`, `shoot`,
  `intro`. SKIP goes to the next one, TIP-OFF goes to the game.
- `ui.js` runs it from `startGame()` for career games only (`pregameOn`). The setting is `hr_pregame` ('0' = off), in the
  season settings and the pause menu.
- Everything is made from the two teams and the player: colours, crests, names, lockers, faces, heights. Nothing knows a
  particular team or man, so generated players and later seasons work the same.
- `love` (how the building feels about you) comes from home or away and fame: it decides the hands over the rail, the
  cheers or boos, how much staff daps you up.
- The announcer is `voice/pa_home.mp3` and `voice/pa_road.mp3`: many short clips end to end, cut apart by the lengths in
  `PA` (pregame.js). `n0..n99` at home, `f0..f99` flat on the road, the positions, and `t_<nickname>` for each team. A new
  team nickname needs a clip; without one he leaves the name out. The clips and `papack.py` are in the shared voice-src.
- `music/arena.mp3` loops from 0.5 s for 13.7143 s and is heard through the walls until you reach the floor.
- `sprites.js`: `actor8` (any pose, any clothes, front/side/back/seated, something in the hand), `gait` options `five` (an
  arm out for a hand) and `item`; a warm-up's `casual.back` is the number on it.
- `city.js` lends its renderer (`gfxInit, gfxSize, gfxFrame, gfxDispose`).

Test: `NODE_PATH=$(npm root -g) node tests/pregame.js [seasons ahead] [games] [first]`.
