# v124: the sound of a live game

`courtsound.js` (`HR.CourtSound`) listens to the match; it never changes it. ui.js calls `update(M, o)` every frame of every live game except
the tutorial (`courtSound(g)`), `event(t, o)` for every engine event, and `Snd.play` asks `takes(name)` first, so a real sound replaces the
beep for swish, whistle, buzzer and cheer. With no Web Audio or no files, the old beeps play.

- Three buildings: `arena` (crowd and floor), `park` (floor, a small crowd), `gym` (practice and shootaround: floor only).
- Home crowd: side 0 when `s.home` or an exhibition, side 1 on the road, nobody in the All-Star Game (everything is cheered, no chants).
- Dribbles play when the drawn ball is on the floor (`LOW`: the floor frames of each pose; `H.hd.ph` for the live handle). A new dribble
  pose needs a line in `LOW` and `NFR`. Never closer than 0.25 s (0.17 for a low crossover); volume and pitch ease between speeds.
- Squeaks: a real change of speed across or against the way he was moving (`SQ`). Steps: from `p.phase`, you and the ball first.
- Chants: "let's go NAME" with the ball, "DE-FENSE" + claps without it (either home side), organ + "charge", "MVP" for a leading scorer
  at the line. More often late and close. They stop on a shot, a whistle, a score or a pause.
- A new team name needs `sfx/chant_<name>.mp3` and its name in `NAMES`. Without one the crowd sings "let's go, let's go".
- 0.5 s without `update` and everything fades out. The decoded files are let go 45 s after a game.

Sources: `sfx-src/` in the project files (`render.py <raw> <out>` builds the mp3s and prints the offset tables).
Test: `node tests/court-sound.js [seed] [summers ahead] [games]`.
