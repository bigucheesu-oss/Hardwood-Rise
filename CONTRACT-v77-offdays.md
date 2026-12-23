# v77: off days are basketball days, and your phone

Shine: "I feel like dating has taken up too much ... every off day you can only train which is the gym, or practice ... and
every off day there will be a extra option ... with the tweeter symbol on the top right being a phone symbol".

**The off day** (days.js, offday.js). `slots = { day: 1, night: 1 }`: `day` is your work (GYM = `ActScene 'train'`, or
PRACTICE), `night` is the one invite. `Days.extra(st)` is that invite: `{ k: 'park' | 'hang' | 'watch' | 'date' | 'agent' |
'act', title, sub, why, done, ... }`, rolled in `startOff` (`rollExtra`), closed by `exDone(st)`. Order: a date you promised,
your agent's call, a date night, then a weighted pick (the park most often, never the same thing twice running except the
park, with another teammate). `D.work = { t, s, g }` is what the card says you did today. `D.last.line / .rep` is last night.

**Dating's own clock** (love.js). `days.ln` counts date nights: one off day in `Days.LOVE_EVERY` (4), `days.lday` = tonight is
one. Everything that was "in N off days" (due dates, the date book, mad, birthdays, storylines) counts `ln`. Texts and
swipes refresh every off day (`realN`). `Love.nightOf(st)` = whose night it is. One date per night, four women at once
(`Love.max`). Old saves convert in `Days.ensure` and `nights(L)`. New code: use `offN` for plans, never `days.n`.

**Practice.** `practice.js` (HR.Practice): 16 drills with the rating each trains; `today(st)` = three on the board (LAST GAME
from `problems(st)`, YOUR GAME = your best tool, ROOM TO GROW = furthest under your cap) and the rest; `setup(st, id)` = the
coach (5'9", black turtleneck, ratings scaled from yours) and the plan; `finish(st, id, q, fixed, trainRun)` pays through
`Sim.train`. No names, no teams: everything reads ratings, caps, the body and last night's numbers.
- match.js practice mode: `street: { to: 9999, prac: { mode: 'one' | 'stick' | 'spot' | 'def', goal, n, spots, legs } }`.
  Events `repstart`, `rep { g 0..1, t, note }`, `pcend { q, res }`, then `end`. `Match.rep` = your shot zones, contests,
  blocks, strips, and what your man did, in every normal game (`applyTo` puts it on the session as `s.rep`).
- scene.js `practiceDress` (`setScene('arena', { practice: { stick } })`): the team gym. `stick` = the long arm pads from
  Shine's picture, one strapped on each arm.
- sprites.js: kit `bot` (shorts of another colour), casual `neck: 'turtle'`.
- ui.js `startPractice / pracEvent / finishPractice`; `HR.UI.debug.go('practice', { id })`.

**The phone** (phone.js, HR.Phone). The top-bar button (`.tw-btn.ph-btn`, `data-act="phone"`) opens it any day: Tweeter, Findr,
Messages, Dates, Scores, Call home. `open() / close() / app(k) / refresh() / badge(st)`. The commissioner still gets Tweeter alone.

Tests: `node tests/practice.js [seasons ahead]`, `node tests/love.js`, `node tests/street.js`.
