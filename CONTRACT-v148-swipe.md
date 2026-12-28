# v148 — swipe menus (replaces the tiles of v147)

Shine picked the second of the three layout photos: every page is one screen, swipe sideways for the next one, PLAY is always under
your thumb. The rooms from v147 (locker, city street, TV studio, park, gym) stay as what is behind the pages.

- **Lanes** (`LANES()` in ui.js): `today`, `player`, `team`, `league` for a career; `today`, `teams`, `players`, `league` for the
  commissioner. A lane is a list of stops (`'player'`, `'player:stats'`). `setPlace('team')` goes to the first stop of the lane.
  The bracket leads the league lane while there is one. To add a page: put it in `PLACES[..].pages` and in its lane.
- **Strip** (`laneHTML`): previous, name and dots, next. Tapping the name lists the whole lane.
- **Bar** (`renderDock`, `dockMain`): four places and one big button that moves the day along (PLAY, SLEEP, END, NEXT, STARS, SIM).
  Buttons that did the same thing on the home screen are gone.
- **Swipe** (`swStart/swMove/swEnd`): touch, mouse, arrow keys. The stop next door is drawn into a second `.hub-body.peek`
  (`fillStop`). A table that can still move sideways goes first; up and down stays a scroll; the end of a swipe is not a tap.
- `hubFit` keeps the room in sight; on your card the room is the window `.pc-win`.
- `HR.UI.lane()`, `HR.UI.step(±1)`, `HR.UI.door()` (the place whose first stop you are on: the tutorial waits for it).
- Tests: `node tests/menus.js [seasons ahead] [shots] [all|career|states|swipe|cm]`.
