# v145: who a college player plays like

Shine (Dec 27): "College players have league player or league legend comparisons that you can click based off play style and stats out of
highschool and in college, so even if a guys attributes are completely different, if there averaging 27 7 7 and plays like lebron and is like
around 6'9 and a small forward theyll get compared to lebron as an example."

- **`compare.js`** (`HR.Compare`): half numbers (points, rebounds, assists, steals, blocks a game), three tenths play style, two tenths size, never
  more than one position apart. No rating is compared: style is a player's tendencies next to everybody at HIS level (`norm`, `lean`), so a 55 and a
  95 can play the same way. Nothing names a player; it rolls no league dice and changes nothing.
- **The pool**: every pro with a real role (14 minutes; his three best seasons, or this one from 10 games), stars without a contract, your own player
  in Career, and retired players with 5 or more Hall of Fame points. `hall.js` keeps `r.cmp = { l: line, h: habits }` when one retires (older saves:
  Hall of Famers only, from `cx` and `attrs`). `STYLE` is saved by position: a change in its order or length drops the retired players' `h`.
- **A new league's first nights** have no numbers: `Sim.sketchLines` plays a few games on a copy with its own dice. Shown as EXPECTED.
- **Two comparisons**: in college (this season from 8 games, else the last one) moves with his season. Out of high school is settled the day he
  enrolls (`k.cp = [id, name, pct]`, last in `FLD`). Both go with him to the pros (`p.col.cc`, `p.col.cp`).
- **Screens** (`collegeui.js`): PLAYS LIKE on every college and high school page, the `comp:` page (side by side, why, style chart, four more names, the
  pro's card), a line on the draft board, and "Scouts compared him to" on a pro's card. It never shows a rating or a ceiling.
- `Tend.calc` is `Tend.of` without the cache.

Tests: `node tests/compare.js [seed] [seasons]`, `tests/college-ui.js`. A twin of a star with ratings 22 lower gets that star about 96% of the time, and has
him in the top three nearly every time, in leagues up to 13 seasons on.
