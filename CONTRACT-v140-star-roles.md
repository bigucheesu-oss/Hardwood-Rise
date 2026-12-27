# v140: stars on one team have roles, not ranks (Shine, Dec 27 2026)

"It was an example. Bosh got better defensively because he knew his new role. It isn't steps like 2 points less, 3 points less. A super
team retains the super with the ball being distributed accordingly. If you're a star you star. Just think of usage and minutes."

Replaces the first part of v139 ("Stars together"): `DEFER_K`, `DEF_FREED`, `STL_FREED` and `REB_FREED` are gone. The rest of v139 stands.

## Who shoots (sim.js `shareOut(list, cap, plan)`)
- No first, second and third option. `want`: a star brings the share he would have on a team of his own (`shareCap`), nudged by his
  tendencies and by whether he is more of a scorer or more of a specialist (`lean`). The others bring what they get here, times
  `cast` (the more stars, the more they leave the shooting to them). The ball is split by `want`. `crowd` (0 to 1) fades it in.
- Equal scorers get equal shots, a much better one gets more. Minutes don't change.
- coach.js: all of them count as stars, however many there are (`plan.stars`, from `STAR_POW`, or `STAR_OVR` for one who also scores),
  they get the same `use`, and each still gets his own plays (`playWeights`). Three stars are a Big Three, four a Superteam.
  A great player who is no scorer is not one of them: he keeps the defence or rebounding role he always had.

## What they do with the rest (coach.js `starJobs`, sim.js `JOB_DOES`)
- Every star gets a job: rim, lock, glass, lead or space. It is what he does best that the others don't do already (`TAKEN`), and
  between equals the stops come first (`STOPS`). The team screen shows it as his role.
- `freed` (what he gives up of his own offence) goes mostly into that job and a little into everything else. Steals and blocks never
  pass what a 99 rating does (`STL_99`, `BLK_99`).

## Games played live (match.js)
- The plan carries `share` and `freed`. `jobAttrs`: up to 6 points on the ratings of his job. Never on your own player.
- `_setDue`: with two or more stars, a man who hasn't had his part of the shots gets more trips, more passes and more patience from
  the man with the ball; a star big gets it on the block. Before, a star power forward took 7 shots next to two star ball handlers
  and 14 without them. Teams without two stars play as before.

## Numbers
Same three stars, same season, apart and then together, generated leagues 13 seasons in (15 trios): 78 > 71 points between them, in the
same minutes, usage 30 > 26.5, true shooting +2, overall +2, 68 wins. Pairs: 52 > 50. Lockdown men 2.3 > 2.7 steals, rim protectors 2.1 > 2.6
blocks and playmakers 6.5 > 7.2 assists although they have the ball less; the glass men hold their boards next to other rebounders. League totals (8 leagues, 12 seasons) didn't move.

## Tests
`node tests/superteam.js [summers ahead] [leagues]`. dynamite-race, tweeter-films, shot-ratings and line-changes: see v138.
