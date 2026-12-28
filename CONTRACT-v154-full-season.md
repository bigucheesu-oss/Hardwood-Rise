# v154: the draft board counts a historic season in full

Shine (Dec 28), on a freshman with 26.3 points, 7.9 assists and record steals who was projected No. 5: fix it.

- `form()` graded a season in stars and stopped at 5.3. That is right for reputation (`k.r`, nobody is more than five stars), but since v111 the
  scouts used the same number, so a season for the ages counted the same as a very good one (nearly every All-American was at the limit).
- `form()` now returns `v` (stars, still limited) and `u` (the same season, no upper limit). `scout()` uses `u`. Stars, awards, the hype
  tag and the pro card still use `v`. No awards bonus: awards come from the same season and would count it twice.
- A generational prospect still goes first. Recruiting rank, body, athleticism, age and scout error still count. Drafts already held are untouched.

Measured, 84 generated seasons, old and new: freshmen who won Player of the Year projected No. 1 18 of 39 and 21 of 37, No. 5 or lower 3 and 2.
True ceiling of the top five 84.4 and 84.4, of the first round 77.1 and 77.0, freshmen in the lottery 9.2 and 8.7.

Test: `node tests/full-season.js [seed] [seasons]`.
