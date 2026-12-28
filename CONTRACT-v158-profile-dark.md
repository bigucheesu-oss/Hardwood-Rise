# v158: player profiles are readable again

Shine (Dec 28): "Also the players profile has been glitched" (a screenshot: everything in the profile nearly black, only the buttons bright).

- **Cause**: v147's card on the PLAYER page was called `.pc` in `hub.css`, with a 2000px dark shadow around it. The Speed and Strength row in every
  profile was already `.phys.pc`, so it threw that shadow over the whole profile.
- **Fix**: the PLAYER page's card is `.lcd`, `.lcd-win`, `.lcd-in`... Practice and the profile keep `.pc-*`.
- **Same clash, smaller**: the rating box in the player lists (`.ovrb.rt`, now `rtv`) and the pass buttons with no lane (`.lane`, now `nolane`) were bent out
  of shape by the menus' `.rt` and `.lane`; the practice scoreboard by `.pc-n`.
- **Rule**: a new class in `hub.css` must not be a name used outside the menus. The test turns `hub.css` off and on and wants no difference in a profile.

Test: `node tests/profile.js [seasons ahead] [shots folder] [game folder]`.
