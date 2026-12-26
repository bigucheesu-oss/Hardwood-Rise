# v116: basketball IQ is how well he reads the game

Shine: "iq is how well a player understands basketball, help defence, understand defences and offense better ... as a player with high
basketball iq drives in expecting the help defence and zips it as the defender gets into the perfect postion for him to zip it to the open
man for a easy bucket, iq should also effect how quickly they see and react to a cut to the basket, and whatever else comes with basketball
iq, and this inturn effects the speed of development especially in passing".

IQ itself is who he is, plus a point or two a year (`Tools.year`). It is not tied to minutes or coaching: IQ drives growth, not the other
way round. Rules on numbers only, never on names.

## The number (tools.js)
- `mind(p)`: -1..1, plain IQ around 58 (31 or less is -1, 85 or more is 1). Not next to his overall. match.js keeps it as `p.mind`.
- `feel(p, gain)`: extra Passing points a summer (pros: `agePlayer`; college: `setOvr`, during the season, never past his ceiling).
  `pull` moves Passing nearly twice as hard as the other ratings IQ runs.
- `passOff(p)`: from 70 IQ, your own Passing upgrades cost a skill point less (`Sim.upgradeCost`).
- Simmed games: assists follow Passing and `mind` (`astPull`, college `rate`); `edge` counts IQ a little more.

## Live games (match.js, "v116 BASKETBALL IQ")
- `_helpComing`, `_noteHelp`, `_sawHelp`: a help defender leaves his man, and the driver knows it after his own delay (`_lag`): about 0 s at
  the top, 0.64 s at the bottom. Until then he drives as if nobody was coming.
- `_helpRead`: a driver who knows waits until the helper can't get back, then `_hitEarly` throws it hard. Only if the pass is worth more
  than his own finish (`_passWorth`, `_finWorth`); a man who can't shoot is not a target on the arc. `_fedGo`: the receiver shoots off the
  catch or goes past the closeout.
- `_cutRead`: the passer sees a cut after his own delay and hits it. A smart man without the ball cuts behind the one who left him.
- Defense: smart helpers leave sooner, recover into the passing lane, and see a cut coming; the others are caught watching the ball.
- Taking contact from help he didn't see costs a finisher more.
- You: `readMan()` is the man your player's IQ sees coming open. His bubble flashes gold (`.mcbub.read`) and PASS goes to him. Hitting him
  then is a `read` event ("GREAT READ") and a faster pass.

## Measured (generated rosters, 4 and 6 summers on, the same five men on both sides, IQ 90 against 35)
Kick-out after 0.35 to 0.41 s against 0.70 to 0.74; about 9 early reads a game against 1.3; assists 15 against 12; turnovers 2.5 against
4.8; 1 to 4 points. Even teams score what they did before.

## Tests
`node tests/tools-live.js 4 24 iq`, `node tests/tools.js`.
