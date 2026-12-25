# v106: blocks follow the Block rating (Shine, Dec 25 2026)

"The blocks seem low, a 99 block right now is getting around 2.4 blocks a game, a 99 block should be around the 3's,
3.4's, with height having a slight role."

## The rule (sim.js `blkRate`, `blkPer36`, `boxPhase2`)
- A man's blocks are his own, not a cut of a fixed team total (was: opponent twos x 0.088, shared out by rating,
  Interior Defence, position and role, which held a 99 to about 2.5 and gave every team the same total).
- Of the two-pointers the other team takes while he is on the floor, a 99 Block blocks `BLK_99` (9.1%), falling away
  as `(block / 99) ^ BLK_K` (3.6). Height: `BLK_H` (1.2%) an inch around 6'10", between 0.88 and 1.08. The block
  tendency: 0.8 to 1.1. Position, role and Interior Defence no longer count. Never more than the twos they missed.
- `Sim.blkPer36(p)`: his blocks in 36 minutes against the usual 45 twos.
- Your simmed games: the plays around you use the same rate for your minutes (`BLK_PBP`), taken from their misses so
  the score is unchanged; your big moments still add their own. Live games (match.js) are unchanged: they already
  played at about these rates.

## What it does (30 teams, 0 to 15 summers ahead)
- 99 Block: 3.0 to 3.4 a game at 33 to 36 minutes (7'3" at the top, 6'6" at the bottom). Was 2.1 to 2.9.
- Per 36 by rating: under 50: 0.1, 50s: 0.35, 60s: 0.65, 70s: 1.15, 80s: 1.8, low 90s: 2.5, 97+: 3.2.
- Team totals 4.6 to 5.5 a game (was 4.1), 3 to 8 by team: a team with shot-blockers blocks more.

## Tests
- tests/blocks.js [seed] [years]
