# v85: season settings and play by moments

Asked for by Shine: after the city intro, a pop-up asks for a 24, 32 or 82 game season, 6 or 12 minute quarters, and
play by moments or full game. By moments, the game sims on a screen like Madden's sim view and stops to ask "Hop in?".

## The save
`state.rules = { v: 1, games: 24|32|82, qlen: 6|12, play: 'moments'|'full' }`. A save without it plays 82 games (as before)
and is asked once, on its next visit to the hub. `Sim.setRules(st, {games, qlen, play})` returns `games: 'now'|'next'|'same'`:
a new length counts now if no game of the season has been played, else from next season. Never set in commissioner leagues.

## moments.js
- `Director(M)`: which seconds are worth asking about. `tick()` after every engine step gives a moment or null; `begin`,
  `over`, `finish`, `skip`, `summary`. Rules read score, clocks, runs, ratings and the ball. No names, no teams.
- `Reader(M)`: engine events to plays ("24 FOOT THREE", type, player, spot on the floor).
- `View(o)`: the sim screen. `run(dt, ms)` sims to the next play, shows it, holds it by the speed (SLOW, NORMAL, FAST).
- `card(summary, esc)`: YOUR MOMENTS on the final screen.

## match.js
`takeOver()` / `handBack()` swap you and the computer on your player mid-play. `cfg.moments` eases big leads while it sims.

## scene.js
`simView({side})` / `simView(null)`, `simMark({x, z, s, color, from})`, `simQuad()` (the board's corners on the screen).
The board itself is a page element laid on those corners with a CSS matrix, so its text stays sharp.

## Tests
`node tests/moments.js [seasons ahead] [games]`, `node tests/season-rules.js [seasons]`.
