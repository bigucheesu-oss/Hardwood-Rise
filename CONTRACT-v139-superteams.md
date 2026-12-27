# v139: superteams, and no position on top for good (Shine, Dec 27 2026)

"I generated 10 seasons and the top 5 ovrs are all pgs, and in big 2's and 3's ... the small forward and stuff usually performs way
worse. Think about LeBron, Bosh and Wade: LeBron stayed around the same, Wade went from 26 to 24, Bosh went from 20+ to a good bit
lower but was defensively way better. Super teams should be super, they shouldn't make players suck to assimilate."

## Stars together (sim.js `shareOut`; replaced by v140, see CONTRACT-v140-star-roles.md)
Every place that shares out a team's shots (box scores, play by play, the rotation screen) goes through `shareOut(list, cap)`.
- `starPow`: 0 for a good starter, about 1 for one of the best scorers. `crowd`: the star scorers next to the first one.
- The bigger the crowd, the steeper the shares (`DEFER_K`): the men around the stars give up shots first, then the last star option.
  Nobody in a rotation falls under `LOOKS` (36%) of an even share, and nobody gets more than he would as the only star.
- `freed`: how much of the ball a star gives up next to having his own team. It comes back as better shots (`LOOK_FREED`), steals
  (`STL_FREED`), blocks (`DEF_FREED`, never past what a 99 Block does) and boards (`REB_FREED`).
- `help`: star scorers next to him beyond what a team usually has. Everybody on the floor gets easier shots (`LOOK_HELP`).
- `pressure`: a team of thieves forces more turnovers and steals more of them. Before, they split one fixed pile.
- coach.js: a third star used to be filed as a floor general or a cutter and lost a quarter of his shots for it (mostly the
  well-rounded wings). Whoever can score now gets his looks whatever his role is called. Defence-first men still come second.

The same three stars, the same season, alone and then together (26 trios, launch players and generated ones):
points 28 > 26.5, 27 > 23.4, 24 > 19.4 (before: 27 > 24, 27 > 22, 24 > 17, small forwards 27 > 19). Pairs: 27 > 27, 25.5 > 24.
True shooting +1.5 (before 0), overall +1 to +2 each (before 0), 68 wins.

## Intangibles (impact.js)
- `p.im[9]` is his average `freed`. `LESS` (65%) of what a man gives up to the other stars is not held against his production.
- A star is measured against the stars at his own position (a second number per position, from 80 up), and the credit for being
  a scorer is next to his position, not next to the league. Both used to hand point guards a few points for free.

## Positions
- `levelStars`: a new league opens with its stars spread over the positions. The best man at each position, the second best and
  so on (`LEVEL_N`) are brought most of the way to what the five of them average, never by more than 3 points. An older save
  gets it once, if one position holds three or more of its five best (`upgradeStarModel`, `st.starModel`). There the crowded position only comes down and the
  others only go up. Players somebody made or edited are not touched.
- `posStars` / `posLack`: how much star each position has. College classes (`starPos`) send star prospects where the league is
  short, and a good player of 29 or younger at a thin position finds an extra point a little more often (`lackGrowth`), at a
  crowded one a little less. Nobody loses a point by it.
- Three or more of one position among the five best: 60% of seasons before, 11% now in 12-season runs and 16% in 24-season runs (47% before in those).

## Tests
`node tests/superteam.js [summers ahead] [leagues]`, under a minute. dynamite-race, tweeter-films, shot-ratings and line-changes: see v138.
