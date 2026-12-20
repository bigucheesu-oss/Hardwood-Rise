# v65 All-Star Weekend (Shine, Dec 20): "a three point contest where its like a regular game with the 3d court ... starts you at the corner and moves you to the next rack ... you can watch the other contestants or skip to one or skip to the end, just players should noticably play more leniantly and take wilder shots in the all star game"

## When (sim.js)
- The break comes once half the regular season is played (`allStarBreakAt` = round(schedule length / 2), game 12 of 24).
  `Sim.allStarDue(st)` is true from then until the weekend is done; the hub's TODAY tab shows the weekend instead of the
  next game. `startGame` simulates a weekend nobody opened, so the season never runs through it.
- The break is an off day; when it's over everybody gets +30 energy.

## Selection (every season, generated players included)
- 12 a side, East vs West when the league has its two conferences (`team.conf`), otherwise two captains draft
  ("TEAM <LAST NAME>"). Score = overall + team winning % bonus + this season's form + a little noise; you are eligible
  if you played half your team's games. Each side carries at least 3 guards and 3 bigs; starters are 2 guards + 3
  frontcourt. The season-end ALL-STARS list (`st.league.allStars`) is the weekend's 24 when there was a weekend.
- Three-point field: 8 shooters with 3PT 60+, ranked by rating, season 3P% and volume (you included when you qualify).

## Three-point contest (contest.js, HR.Contest)
- A duck-typed match drawn on the real 3D court by Scene.startMatch: the shooter, the other contestants waiting on the
  sideline, five racks (left corner, left wing, top, right wing, right corner) and two gold "deep" pedestals between them.
- A rack is 4 balls worth 1 + a money ball worth 2; one money rack (all 2s) picked by the shooter; deep balls are 3.
  27 balls, 70 seconds. Top 3 go to the final (lowest first-round score shoots first); ties go to a 1-rack shoot-off.
- Make chance from the shooter's 3PT rating, distance (deep -0.13, corners +0.02), money nerves, streaks, fatigue and
  rushing. Your shots: hold SHOOT, let go at the top of the meter (green window).
- Watch every shooter, tap a name to skip to that shooter, NEXT SHOOTER / SIM MY TURN, 1X / 2X, SKIP TO END.
- Measured over 300 simulated contests: first-round scores mostly 19-28, winners spread across the field.

## All-Star Game (match.js, cfg.allstar)
- Full benches: Q1 starters, Q2 the reserves, Q3 mixed, Q4 starters; you stay on the floor if you're in it.
- Effort rises late in close games (Q4, last 40%: near full); otherwise defenders sag, close out slowly, don't gamble or
  fight through picks. Shooters take deep pull-ups (7.7-10.4 m, 74+ 3PT, by their own tendencies), handlers throw
  alley-oops (one per possession at most), layups become dunks, finishes get flashier.
- Measured (4 games each, 3-min quarters): normal 70 pts / 10 3PA / 5.5 steals; All-Star 94 pts / 33 3PA / 3.3 oops /
  2.0 steals / 12 dunks. Full simulated games land around 160-190 a side.
- MVP by points, rebounds, assists and winning; you earn XP (40 + 2 per point) and fame.

## Tests
- Generated leagues, 8-15 seasons each (draft classes, trades, playoffs included): 0 rule failures in 35 seasons
  (sides of 12, 3+ guards and bigs, 5 starters, 24 different players, field of 8, contest and game finished, weekend
  never still due after the break).
- Browser: weekend card, rosters, field, contest (watch, shoot, skip to a shooter, skip to end, results), All-Star Game
  with you in it (East blue vs West red, line changes).
