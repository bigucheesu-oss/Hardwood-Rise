# v147: the menus are places

Shine: "the tabs and the scrolling isn't the best idea", picked the big tiles, "but make it feel like you're in each tab, in the
locker room, in the city, stuff like that".

- No tab bar. The home screen is today (the game, PLAY, TRAIN / REST, or the off day) with a tile for each place: PLAYER (your
  own locker), TEAM (the practice gym), LEAGUE (the arena), CITY (a street with the shops), TV (the studio), PARK.
- A tile walks you in: the room fills the screen (`scene.js`, THE PLACES IN THE MENU) and its pages are tiles on top of it. A page
  is one screen; what is still long is split by a row at its top (`subPages`). The red arrow goes back one step.
- `ui.js`, HUB: `PLACES` / `CM_PLACES` say what a place has. To add a page: add it to `pages` and a tile to `tiles()`.
  Navigation: `HR.UI.openSub('team')`, `openSub('player:stats')`, `pickSub('mine:habits')`, `back()`, `at()`. Old names (`shop`,
  `office:pay`, `player:profile`) still work through `OLD_AT`.
- `hubFit()` picks how big the tiles are (`data-fit` 0 to 3) so home and the places never scroll and the room stays in view.
- All of it is styled in `hub.css`. The tutorial (`tour.js`) walks from page to page with `at:` on a step, and has two new
  chapters, TV and PARK. What was the front office tab is now inside TEAM.
- Test: `node tests/menus.js [seasons ahead] [shots folder] [all|career|cm]`.
