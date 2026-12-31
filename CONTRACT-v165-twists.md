# v165: X with a jetpack

Shine (Dec 31): "in there scouting report you can write (comparison) with a jetpack! (Comparison) that can shoot. A 6'8 ____! ____ with a 7 foot wingspan!
... players that are exactly like a player but with an anomaly, they dont have to be too accurate ... one for high school and one for college."

- **`compare.js` `twists`**: two things have to be true. He is that pro in the rest (numbers, habits, size, and the two skills the pro is best at), and one
  thing sets him apart that the pro doesn't have. A skill is read next to everybody at his own level, a pro's next to the pros. The habits that are the twist
  itself are left out of the likeness. Always something better, never worse. Only pros people know, only kids people talk about (3 stars and up).
- **Kinds** (`TWIST`, plus three about size): bounce, shooting, defense, passing, handle, post game, rebounding, free throws, motor, composure; 3 or more inches
  taller; 5 or more inches longer; 24 or more pounds stronger.
- **`nick`** hands them out, biggest names first: `k.tw = [out of high school, in college]`, each `[pro id, kind, words]` or 0. A pro gets six in a class at most, a kid
  never hears the same thing twice, and what scouts say sticks while it still fits. High school: the day his class is made. College: 10 and 20 games in and at the end.
- **Kept**: last in `FLD`, and on `p.col.tw` in the pros, word for word. Older saves and a new league's pros get theirs once (`C.tw`); a pro only from men 4 or more years older.
- `hall.js` greats: `r.cmp.a` = his 13 ratings, athleticism and overall as he left.
- **Screen**: at the top of SCOUTING REPORT (`collegeui.js` `twistRows`). A tap opens the two side by side, or the pro's card.
- It rolls no league dice. About 40 KB a save.

About 45% of 3-star-and-up recruits get one, 20 to 25% of 3-star-and-up college players, and two thirds of the draft board.

Tests: `node tests/twist.js [seed] [seasons]`.
