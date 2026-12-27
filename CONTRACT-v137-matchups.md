# v137: MATCHUPS in Commissioner mode (Shine, Dec 27 2026)

"In commissioner mode let me pick two teams and it will tell me what dates they play each other and I can sim to it."

## Why it needed a calendar
Only the placeholder's team had a schedule. The other 14 games of a night were drawn that night (random pairs, any
conference), so nobody could say when two teams would meet, and some pairs never met in a season while others met eight times.

## The league calendar (sim.js)
- `st.commish.cal = { s: season, n: nights, from, t: [team ids], g: [night -> [home, away, home, away, ...]], r: [night -> [home pts, away pts, ...]] }`
  (indexes into `t`; the placeholder's team's game is first). About 7 KB, plus 10 KB of scores by the end of a season.
- `calBuild(st, k0, old)`: every night from k0 on, built around the placeholder's schedule (it still drives the nights;
  `buildSchedule` is unchanged) and around a night whose games are already drawn (`st.slate`, some may have been watched).
  A first draft by need, then two games of a night trade partners while that helps, then what is still one game off is
  walked around until it cancels out. Hosts take turns in a series; the odd game goes down a chain until everybody has half
  at home; series with an even number of games swap hosts if that shortens a home stand or road trip.
- The shape comes from the league as it is (`confOf`, `CAL_NEAR` = your conference 13/7 as often as the other, the shares
  buildSchedule uses): with 15 and 15 that is the other conference twice (home and away), your own 3 or 4 times, 41 home games.
  Nothing is tied to a team. Its dice are its own (`calDice`, seeded from the league's `fate`, the season and the night), so the save's are not advanced.
- `cmCal(st)`: the calendar of the season being played; made when asked for, made again from tonight on if it no longer
  fits (other teams, another schedule length, the placeholder's next game). Kept through the playoffs and the summer.
- `weekSlate` reads tonight's games from it in a commissioner's league (a career is untouched: same code path as before).
- `calNight` (from `cmNight`): the scores that counted go on the calendar, a watched score included. If a night was not
  the one planned (it should not happen), the calendar takes what was played.
- A league from before v137, part-way through a season: the calendar starts tonight (`from` > 0), tonight's drawn games
  are kept, and the rest of the season is shared out by the same rule. The next season is a full one.
- `Sim.cmMeet(st, a, b)` -> `{ ok, games: [{ week, date, home, away, played, hs, as, tonight }], from, nights, next }`.
- `Sim.cmDate(st, week)` -> `{ y, m, d, wd, mon, day }`: Tweeter's calendar (opening night October 21, 82 nights in 170 days).

## The screen (ui.js `cmMatchups`, style.css `.cm-mf`)
- HOME: MATCHUPS (regular season and playoffs). Two slots, a grid of the teams by conference; tap a slot to change it.
  The pair is remembered while the game is open.
- Each game: date, weekday, night number, away @ home. Played: FINAL and the score (winner in gold), and who is up in the
  season series. Tonight: WATCH (the live 3D game, as from SCHEDULE). Later: SIM TO IT.
- SIM TO IT (`cmSim('to:<nights before it>')`): every night before the game is played (the All-Star weekend on the way is
  simmed), then it stops with TONIGHT'S GAMES open and that game on top. STOP keeps what was played.
- In the playoffs the list is the season series, for the record. Phones 350 px and narrower put the button under the game.

## Tests
- `node tests/calendar.js [summers ahead] [leagues]`: everybody plays once a night; the placeholder's schedule to the
  letter; other conference exactly 2, own conference 3 or 4; 41 home games; a series' hosts differ by one at most; looked
  up, simmed to, watched (131-77 kept), played; the whole season is the calendar's nights and the standings its scores; a
  league without a calendar mid-season; kept through the playoffs; a new one next season; the save's dice untouched.
  New leagues and 6 and 14 summers ahead: all pass. Rematches under 4 nights apart: about 3 in 1,000. Built in 40 ms.
- Browser (390 and 320 wide): pick, change a team, sim to a game, across the All-Star break, schedule opens on the game, watch it.
