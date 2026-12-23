# v78: the new player tutorial

Shine: "start working on a tutorial after getting your contract, it should grey the screen and highlight the price ... a
personalized cut scene will play for each team ... you entering the gm's office and him welcoming you ... his head will be
next to the text box explaining ... a mini tutorial in your first game, and at the end of your second game the best player
will come up to you ... shows you Findr".

**Where it lives.** `tour.js` (HR.Tour) holds everything: the coach-mark engine, every line, and the watcher that decides
what plays. The rest of the game has six small hooks (below). Nothing in the sim changed.

**State.** `st.tour = { v: 1, on: 1, gm: 0|1, seen: { today, off, player, team, office, league, city, game, star, findr,
outro }, g: { g_intro, g_ball, g_off, g_def } }`. `Tour.begin(st)` creates it for a new career (draft night and quick
start), never for the commissioner. A save without `st.tour` never sees a tutorial, so old careers are untouched.
`on` goes to 0 when the eight required chapters are seen or the player taps SKIP TUTORIAL twice.

**The order a new player sees it.**
1. *The contract* (signing.js `signed()`): the page dims, the SALARY row lights up ("Which one is it?"), then the total
   ("As a player you can't calculate your contract very well. You're gonna need an *agent*."). Only when the deal has a
   range (`K.lo != null`). `ctx.noTour` turns it off.
2. *The GM's office* (arrival.js): a new shot `sit` after `gm`, camera `camGMSit`. The film stops there (`ctx.hold`) and
   the GM talks: `Tour.gmLines(st, view)`, seven lines built from the pick, the GM's type, the city, the team's
   direction, its best player, the coach and the team's money. `ctx.hold = { run(h) -> Promise }`, `h = { root, view,
   flat, snd, gm(pose) }`. With no `ctx.hold` the film is exactly as before.
3. *Today* (GM's head): the locker, the debut game card, PLAY, energy, train or rest, then it slides down to the scouting
   report, your role and the player to watch, has you press OPEN on Tweeter, scrolls the feed, shows its tabs and your
   profile, has you close it, then the phone button and the tab bar.
4. *Each other tab the first time you open it* (a gold dot marks the ones left): Player, Team, Office, League, City. City
   is the money talk: nothing has been paid yet, payday at the end of the season, why, the bank, the agency, the shops.
   The first off day gets its own short chapter (gym or practice, the invite, sleep).
5. *The first game* (Coach's head, the game pauses): the court, then one lesson the first time you have the ball, are on
   offence without it, and are on defence. Never in a street or practice game (`g.street`).
6. *After your second game*: the locker room, the best player on the team walks up, takes your phone and opens Findr,
   then walks you through it. If the player already opened Findr alone, the Findr chapter played then (no head) and this
   scene never happens.

**Engine.** `Tour.play(steps, o)` returns a Promise. A step: `{ who: 'gm' | 'coach' | 'star' | null, text, sel, inside,
pad, pos, need: 'tap', until, pan, when, wait, pose }`. `*word*` is gold. A step whose `sel` is not on screen is dropped,
so a chapter survives a layout change. `need: 'tap'` makes the player tap the lit thing; the engine clicks it for them
and waits for `until()`. The watcher runs every 320 ms and after clicks, and only starts a chapter when its screen is
actually showing (it looks at the DOM, not at ui.js state).

**Hooks.** index.html loads `tour.js` before `ui.js`. ui.js: `Tr()`, `Tr().init({...})` in `boot`, `Tr().begin(state)`
in `dnFinish` and `startCareer`, `hold` passed to `A.run` in `arrivalCheck`, `Tr().afterGame(go, { career })` in
`leaveGame`. signing.js: the beat before the page leaves.

**Rules kept.** No names, teams or cities are written into any line: everything is read through `Tour.facts(st)` (the
team's identity, the GM's and coach's views, the finance view, the money module, the next opponent). The star is whoever
is best on the roster that day; the Findr chat cap is read from `Love.max`.

Tests: `node tests/tour.js [seasons ahead] [careers]` reads every chapter and every GM's welcome for a rookie on each of
the 30 teams, an undrafted rookie, then plays careers seasons ahead (summers, trades, new GMs) and reads them all again
each season. It fails on `undefined`, `NaN`, `null`, an unfilled `{token}`, an unbalanced `*`, or a line over 240
characters. Note: `tests/season-awards.js` already fails on main at v77 (days.js has no sim under node); not from this.
