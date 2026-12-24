# v89: minutes first (Shine, Dec 24 2026)

"The bench has become pretty useless, dudes averaging 20 minutes but averaging 2, 2 and 2. Minutes should always be what
primarily affects a player's stats, with the offensive scheme and roster influencing second. Each position should have a
player playing it for 48 minutes, 240 minutes total, when one's off the other's on."

## Minutes (sim.js `depthChart`, `rotation`, `teamRotation`)
- Every position has a starter and a backup and the two share the whole game: 48 minutes a position, 240 a team
  (5 more per position per overtime). A third man only plays to mop up a blowout (margin 18+), for the starter.
- Depth chart: starters as before (`startersOf`). Then the bench, best man first (`trustOvr`): the backup job at his own
  position, else the open one next to it (the one behind the weaker starter), else, once everyone has had that chance,
  the nearest job still open. Third string the same way from whoever is left.
- The split: the starter plays `STARTER_SHARE` (0.67) of the game when his backup is `GAP_PAR` (8) OVR behind him, and
  `GAP_SHARE` (0.0065) more or less per point of gap, between half the game and `SHARE_HI` (0.78): 24 to 37 minutes.
  A little wobble night to night. The old ladder (BENCH_MIN 22/19/16/13/10/6/3, starters by OVR + star bumps) is gone.
- You: `myMinutes` as before (role + coach trust), drawn once when the game starts (`session.meMin`); your backup plays the rest.
- `Sim.teamRotation(st, teamId)` returns the plan for a team's next game: five rows `{ pos, starter, backup, third }`,
  each man `{ id, name, pos, ovr, isMe, min, share }` (share of the team's shots).

## Production
- Shots: a man's weight is `minutes x shotRate`. `shotRate = plan.use (his role in the scheme) x usage(scoring rating)`.
  Minutes are linear (was `(min/32)^1.15`). `usage` is now gentle: `exp(d/USAGE_UP)` above a 72 scoring rating
  (USAGE_UP 30), `exp(d/USAGE_DOWN)` below it (USAGE_DOWN 70); it was `exp(d/16)` both ways, which left role players
  with almost nothing. The scheme's cap on one man's share (`capShares`) is unchanged, so the top scorer still gets his.
- coach.js: defence-first roles get a slightly bigger part of the offense (stopper .6 -> .7, anchor .55 -> .7,
  board .65 -> .75, glue .75 -> .8).
- Assists: `minutes x astPull(Passing rating)` (AST_K 2.6), times the scheme's floor general / playmaking star factor
  and the share tendency. The position table (POS_AS) is gone, like the rebounding one.
- Rebounds, steals, blocks, turnovers: unchanged (already minutes x rating).
- The play-by-play of your simmed games uses the same weights (expected minutes x shotRate) for both teams, and gives the
  last six minutes of an 18+ point game to the reserves, so its points agree with the box score's minutes.

## What it does (30-team leagues, 0 to 9 summers ahead)
- Starters average 32 to 33 minutes (24 to 38), backups 15 to 16 (10 to 24). Every team is at 240.
- Bench per 36 minutes: about 10.5 points (was 7.6), the lowest regular 5 to 6 (was 2.5). Bench points a game 22 (was 20).
- The scoring leader is still 31 to 34. Fewer second options average 25+ (about 9 a league, was 18): their extra shots
  are what the role players got.

## Not done here
- Games played live still have no substitutions: the five starters play the whole game on the floor. The box score still
  lists the bench with minutes (and no shots) for those games. Next step: real line changes in live games.

## Tests
- tests/minutes.js [seed] [years]: depth chart adds up, season minutes, production follows minutes, stars still lead,
  every box of a simmed career season adds up position by position.
- tests/dynamite-race.js: the runaway-race seed moved from 29 to 32 (the sim's numbers moved).
