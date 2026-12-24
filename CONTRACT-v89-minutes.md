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

## Games played live: line changes (match.js `_lcInit`, `_lcSwap`; sim.js `session.liveRot`, `floorMinutes`)
- The same plan as the simmed games. `session.liveRot = { us, them }`, five rows `{ start, back, min }` (min of 48), goes
  to `new Match({ rot })`. Career games only: not the All-Star Game (its own bench), the park, practice, the tutorial.
- Each starter (not you) rests `48 - min` minutes in two equal stretches, one a half, as parts of regulation, so it is
  the same at any quarter length. The two heaviest-minute starters of a team rest across the quarter breaks (end of the
  1st into the 2nd, end of the 3rd into the 4th), the other three in the middle of the 2nd and around the end of the 3rd.
  Everyone who started is back with about five minutes left.
- A change happens at an inbound: at once on a whistle (sideline, after free throws, a quarter break), after a made
  basket only once it is `LC_LATE` (1.2% of regulation, about 35 seconds of a 48 minute game) overdue.
- Mop-up: 4th quarter, half of it gone, a lead of `LC_MOP` (18, scaled by the square root of the quarter length): both
  benches finish. If it gets back under 10 with time left the starters return.
- You never come off in a live game (your backup does not play); the computer's minutes for you only apply to simmed games.
- Every man's seconds on the floor are counted (`p.sec`), `applyTo()` hands them to the session (`floorSec`) and the box
  score's minutes are those (whole minutes that add up to the game's real length, 24 a position with 6 minute quarters).
  Points, boards and assists in the box are what each man did on the floor, reserves included.
- Scene and UI needed nothing new: the All-Star Game's `subs` event and `Scene.matchSubs` are reused.
- Fixed on the way (play by moments, v85): a spin or a post move the computer started on your player and that ended
  after you took the stick started a computer drive in your hands and crashed `_userDrive`. What a move runs into now
  depends on who has the player when it ends.

## Tests
- tests/minutes.js [seed] [years]: depth chart adds up, season minutes, production follows minutes, stars still lead,
  every box of a simmed career season adds up position by position.
- tests/dynamite-race.js: the runaway-race seed moved from 29 to 32 (the sim's numbers moved).
- tests/line-changes.js [summers ahead] [games]: live games on today's rosters and on generated ones years later, at 12
  and 6 minute quarters, with the computer on your player and with a bot taking the stick at random moments. A starter
  and his backup cover the whole game, you never come off, the starters close a close game, the minutes follow the plan
  and the career box score is the floor time.

## 1V1 LAB (ui.js `labPick`, `pdTest`; Shine: "give me something so I can 1v1 a guy at the park with 99 P DEF and 70, like a 1v1 lab")
- A button under Exhibition on the Today tab. It asks for the opponent's Perimeter Defence (99 / 85 / 70 / 40) and starts
  a park game to 11 against your mirror: your ratings, position and size, a teammate's face, only `perD` changed.
- `startStreet({ mate, tag, note })`: `mate` is a made-up opponent instead of a teammate id, `tag` replaces his OVR on
  the intro card, `note` replaces the trash-talk line. No `done` callback, so nothing touches the career.
- The lab button closes the Today tab on every kind of day (it is added in `renderTab`, not in one of `tabToday`'s layouts).
- In the lab you are on offense every possession ("start me with the ball if I'm testing their defence"):
  `new Match({ street: { first: 0, only: 0 } })`. `street.only` = the team that gets the ball whatever ended the
  possession (make, miss, strip, foul, out, shot clock); `_stTake` redirects and the feed says "Your ball again."

## Cutting off a drive (match.js `_cutSpot`, `_defense` on the ball, `_userDrive`)
Shine, from the lab: "off the check I easily was able to just immediately dribble around a 99 to the basket ... they should
have cut me off, or backed up and cut me off to get a better angle." A first try (a push-off burst at the ball) made him
run into you: 1.0 -> 4.5 bumps a drive, and you were sent backwards. "Like a weird bump mechanic, impossible to do
anything, at some points I get pushed to half court." That is gone. The rule now:
- The angle: once he has seen the drive (reaction time), a defender who is not square in front heads for the first spot on
  your way to the rim that his own legs reach before the ball (`_cutSpot`), giving ground to get there, with a push-off
  along that line only (`CUT_STEP` x pd, never toward the ball). How much of the angle he takes is pd = (P DEF - 50) / 45:
  none at 50, all of it from about 91. Not when he is bitten on a fake, recovering, stunned or hung on a screen.
- Standing in: when he has cut you off he holds that spot (`WALL_T` 1.6 s) instead of being walked back to the rim.
- Contact on your drive is one knock. Keep pushing and he is simply in the way: no more knocks, fouls or strips from the
  same contact. Contact never sends you, or turns your drive, back against the way your thumb is pushing.
- Bot off the check against a mirror (scored % / bumps a drive), original -> now:
  straight round him: 40 P DEF 70 / 0.0 -> same; 70: 65 / 0.6 -> 40 / 1.1; 99: 58 / 1.0 -> 35 / 1.6
  straight at him, 99: 26 / 4.5 -> 29 / 0.8. A fake one way then the other, 99: 33 / 4.2 -> 37 / 1.0
  8 best guards round a 99: 47. Guards generated 4 summers ahead: 74 / 68 / 42 at 40 / 70 / 99.
- Full 5v5 games (40 each, computer on everyone), original -> now: points a team 60.9 -> 61.3, layups and dunks made
  19.3 -> 19.7, fouls 10.1 -> 10.2. (The full-game numbers noted for the first try were measured against a broken copy
  of the engine and were wrong.)

## Contests outside the paint (match.js `_shotEV`, `CON_*`, `FADE_C`)
Shine: "I'm completely on a guy smothering him from three after playing perfect defence but it says slightly contested ...
P DEF should affect it but not as much ... if you jump contest someone it should smother them even more."
- In order: how close he is (full inside 0.8 m, nothing past 2.1 m), then whether he goes up with the shot (x1.35), then
  height and P DEF ((P DEF - 65) / 220: a 40 is 0.6 and a 99 is 0.85 body to body; it was 0.33 and 1.0).
  Body to body standing reads HEAVILY CONTESTED or SMOTHERED for anyone, with a jump SMOTHERED for anyone.
- Same rule for you and the computer. The old "you just stood there" cut (x0.85) and the 1.12 for going up are at the rim only.
- Getting there late still counts less; going up with a man you were already on is not late (it used to be).
- A fadeaway kept 62% of the contest on top of the room it made; now 85%, the room does the rest.
- The rim (I DEF, inside 2.2 m) is unchanged; 2.2 to 4.6 m blends.
- `CON_K` 0.34 (was 0.36) holds overall shooting: 56 full games, jumpers 37.7% -> 37.8%, points a team 61.7 -> 60.5.
