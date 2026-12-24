# v80: the city is ready before the welcome (Shine: no loading screen after the contract)

On draft night the team is known from the pick, a minute or more before the "WELCOME TO [CITY]" cinematic. The city
is now built in that time, so the cinematic opens on the picture instead of the crest card with a loading bar.

- `HR.Arrival.cityView(team)` (arrival-src/01-core.js): the part of a view the city is built from (team, place, market,
  brand names). Needs no career. `cityKey(v)` is equal for two views that build the same city.
- `HR.FO.marketFor(id)` and `HR.Endorse.companiesFor(team, market)`: the same answers `makeFinance` / `companies` give,
  without a save.
- `buildWorldSteps(v)` (04-city.js): the world as an ordered list of small steps (`W.steps`). `buildWorld(v)` runs them all.
- `HR.Arrival.prepare(v, { app, gap, delay })` (10-show.js): its own renderer on a canvas that is not in the page, one
  step every `gap` ms (50), then the shaders compiled and one unseen frame of each city shot. `prepareDrop()` throws it away.
- `run(v, ctx)` takes the prepared city when `cityKey` matches: no title card, no bar, no 0.9 s hold, first frame drawn
  before the page paints. If the build is not finished it is finished right there. A different team, a lost WebGL
  context or a build error drops it and `run` loads the old way (card and bar).
- ui.js: `arrivalWarm(dn.team)` just before the contract (the screen is white, then lifts onto the paper).
  `goTitle` drops an unused one.

Still on the card: a trade or a free-agent signing, where the team is only known the moment the welcome starts.
Tests: /tests are unchanged; checked in a browser (prepared, not prepared, wrong team, unfinished build, title screen,
and a real draft night through the contract). `tests/season-awards.js` already failed before this change (days.js, `mates`).
