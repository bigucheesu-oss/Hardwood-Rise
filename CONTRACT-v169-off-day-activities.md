# v169 Off-day activities you actually play

Shine (Jan 1): "A lot of the activites on your off day in the player is still outdated and tap on the green to get perfect, rework them and make them actual
activies like 1 on 1 at the park, streaming, making music and such".

The timing meter and the tap-the-beat lane (`E.meter`, `E.rhythm`) are gone from `actscene.js`. Every activity is a small game with rules of its own.

- **`playsim.js` (HR.PlaySim)**: the rules, no DOM, node-testable. Lift, Slides, Weave, Shots, Lane (ten-pin physics), Hole (golf), Clinic, Plunge, Film. Ratings help
  (strength sets the weight, `perD` and speed the feet, `dribble` the handle, mid and three the release), hands decide. Grades `q()` are 0..1 and feed the same XP as before.
- **`arcade.js` (HR.Arcade)**: three games at 256x192: KNUCKLE UP (fighter), REDLINE (racer), LAST CREW (last one standing). `make({seed, me, foe})`, `step(dt, input)`, `draw(g, p)`.
- **`play.js` (HR.Play)**: thumb pads, flicks, buttons, the little 3D `stage()`, and one function per activity. `HR.Play.cur` is what is being played (for tests).
  `gym2D` is the gym on a phone with no 3D; the others step aside (the night is not used).
- **Gym**: squat (drag down and drive up, hold your balance), bench (both thumbs), slides to the lit cone, cone weave, flick shooting. `arrival-src/16-gym.js` lets `A.live(dt, A.X)` drive the room.
- **Night**: video games and bowling against a teammate (each has his own level per game, from his id), stream (you play, chat asks, donations land), golf with the GM (two of six holes),
  kids' clinic (lead the cutter), cold plunge (slow breaths), club (walk round, dance, photos, trouble, go home on time). Club results are decided by what you do (`perf.caught`, `perf.met`).
- **Film room**: `PlaySim.Film` plays tomorrow's two teams in the real match engine, off screen, in 14 ms slices, and cuts six touches of their best men. The tape stops just before he
  drives, pulls up, shoots a three or passes. 3, 4, 5+ right of 6 = +2, +3, +4 composure in the next game only, through `st.glow` (`film: 1` changes the words).
- **PICK YOUR OWN NIGHT** (`offday.js` `ownList`, `openOwn`): any activity instead of the invite, and you choose the teammate. Same one night slot and the same costs. Hidden on a night you promised a date.
- Left as they were: 1-on-1 at the park, practice, the studio, dinner with Coach, the food run, the barbershop, calling home.

Tests: `node tests/off-day-activities.js [seed] [seasons ahead]` (bots, now and six seasons on), `node tests/off-day-ui.js [shots] [activity]` (every one at 390x844 and 320x568).
