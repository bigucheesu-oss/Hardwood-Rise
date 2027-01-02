# v172: filter players by attribute and overall in a career

Shine: "In career mode let you be able to filter players by attribute and ovr."

A career had no list of the whole league (only BEST 25). LEAGUE > PLAYERS, after BEST 25, is the commissioner's PLAYERS page
(v141: search, SORT BY, positions) with the career's own player in it, opening on Overall.

- **+ FILTER BY RATING** (ui.js `cmFilAdd`, `.modal.cf`): a rating, at least, at most. The button counts who is left. Overall, every rating in
  `Sim.ATTR_GROUPS`, Speed, Strength, Athleticism, Basketball IQ, Intangibles: read from the sim, so a new rating is on offer by itself.
- Filters (`cmFil`, `{ k, lo, hi }`) add up, one for each rating, and work with the position, the search and the sort. Each one is a
  chip: tap it to change it, ✕ to remove it. They last until the page is reloaded and are not in the save.
- A row shows the ratings it was filtered by (`personRow` `also`). Its number stays the rank in the league.
- `cmEverybody` adds you (`findPlayer(st, 'me')`) in a career. No prospects page there; FREE AGENTS only shows when there are some.
- The commissioner's PLAYERS tab has the same filters. Each mode starts with a clean page (`cmFor`).

## Tests
`node tests/player-filters.js [seasons ahead] [shots folder]`: each rating's filter keeps exactly the players in the range, counts right; two and three
filters, position, name, free agents, change, cancel, clear; 390 and 320 wide. `tests/menus.js` and `tests/find-player.js` cover the page too.

## Known, older than this
Simming season after season in a career without closing the game keeps about 600 MB a season (v171 does it too); a desktop Chromium tab
crashes in the seventh. The test saves and reopens the career every third season.
