# v141: find any player, and sort the league by any rating

Shine: "make it so on the players tab I can search for any player and also search players from highest to lowest attribute."

The commissioner's PLAYERS tab (ui.js `cmPlayers`, `cmPlayerList`; style.css `.cm-find`):
- SEARCH ANY PLAYER: by first name, last name or nickname, from the start of a word; capitals, accents and apostrophes don't
  matter. It looks through everybody (`Sim.cmList`): pros, free agents, the commissioner's own prospects, whichever page
  is open. A new search starts at every position; the position buttons narrow it. The page buttons end it.
  Typing redraws the list only, so the phone's keyboard stays up.
- SORT BY: Overall, every rating in `Sim.ATTR_GROUPS`, Speed, Strength, Athleticism, Basketball IQ, Intangibles. Best
  first, ties by overall. The box on the row shows the rating it is sorted by, and the text line his overall.
- The number on a row is his rank in the league (at the position picked) for that rating, in a search too.
- The rating list is read from the sim, so a new rating is on offer without a change here. Nothing is tied to a player.
  Potential is not on offer: most pros have no number for it.
- `personRow(p, team, lead, role, { box, from })`: the row can show another rating than the overall.

## Tests
`node tests/find-player.js [summers ahead] [shots folder]` in the real game: every rating lists the whole league from high to low
with the numbers the sim and the player's card have, at 390 and 320 wide; names typed in; free agents and prospects found.
New league, 8 and 15 summers ahead: all pass, a sort takes about 10 ms. `node tests/menus.js` passes.
