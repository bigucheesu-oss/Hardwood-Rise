# v132: simming the rest of a game (Shine, Dec 27 2026)

"When I watch a game for like 2 minutes and I sim it, it makes players have crazy stat lines" (a 158-123 final, 105 points).

## Why
- Watched games (Commissioner, courtside, Exhibition): SIM TO END ran the live engine to the end at 12-minute quarters. It
  has no benches there, so the ten starters played all 48 minutes, and it feeds one man: the best scorer averaged 69.
- Career games: the score and every teammate's points so far were multiplied up to 12-minute quarters (x4 from 3-minute
  ones), so a hot start became a 50-point night. Fine after 2 minutes, 37 for the best scorer (25 is normal) after 7.
- The box on the screen was not the one in the books: the league drew a new one from the final score.

## Now (sim.js)
- `liveAt`: where the live game stands in a 48-minute one. What was seen stays as it is. The minutes a short quarter leaves
  out are played at the league's pace, and the lead grows with the square root of the length, not with the length.
- `Sim.simRestOfGame(st, homeId, awayId, live, seed)`: the rest of a watched game, by the season simulator: the same
  minutes (`rotation`, less what each man already played), shot shares and box score code as every other league game, for
  the part of the game that is left (`side.part`). Returns `{ home, away, ot, lines, box }`. It records nothing and does
  not touch the save's dice.
- `box` goes to `cmWatched`, `playSlateGame` and `Days.attendDone`, so the books hold the box that was on the screen.
- `GameSession.pickUp(match)`: a career game handed over (was in ui.js). Your line is what you did, teammates keep their
  real points, and the missing minutes are shared out by the rotation (`_pickShooter`).
- The live engine still plays on by itself in the All-Star Game and in a career game's overtime.

## Test
- tests/sim-rest.js [summers ahead] [games]: scores, margins, leaders, minutes and bench points of watched-then-simmed games
  against the league's own simmed games, today and on generated rosters; nothing seen is lost; the books match the screen.

## Known
- A watched game that is NOT simmed at 12-minute quarters still has no benches, so its leaders run high.
