# v109: stars are well-rounded, and well-rounded wins

Shine: "the super stars in this game are all specialists ... a player that helps win games is a well rounded player". A
LeBron-type build was a 90 that every all-shooting guard beat, teams with a 90+ star won 44 games, and everyone else was near 41.

- **OVR** (`ovrFor`, sim.js) is six jobs (`jobsOf`): finishing (his best way of scoring inside), shooting, playmaking, perimeter
  defense, inside defense, rebounding. They are ranked best first and weighted `JOB_W`, so the third and fourth job count nearly
  as much as the first, and being elite twice at the same thing adds little. `JOB_FIT`: a small nudge for what a position does.
  Never falls when a rating rises. Every position can reach 98.
- `shapeOvr` is the old formula. It still draws the first shape of a generated player and runs your own player's build meter.
- **Generated players** (`roundOut`, end of `genPlayer`) keep their shape and strengths, and lose the holes, the better the more.
  `ALLROUND` is how far under his level each skill may sit per position. No dice are used, so the official league keeps its people.
- `TOTAL_MAX` 1,100 (was 1,040). Growth spreads wider, and the budget never takes back what a player already has.
- **Winning**: `computeRating` uses `starValue`, where each point of OVR is worth more the higher it is. `WIN_W` 7.8.
- **Stat lines**: assists follow the ball as well as Pass (`AST_USE`, pro and college). Star rebounds up a little. College guards
  and wings rebound more, college bigs pass more.
- **Old saves** (`OVR_MODEL` 4, `reshape`): everyone keeps his OVR and is rounded out once. Hand-made players (created, or over the
  old 1,040) keep every rating and get their OVR read again. College players go through `rounded` in college.js.

Checked on three leagues, seasons 10 to 13, against v108: wins spread 6.4 -> 10.6 (NBA about 12), best record 55 -> 68, teams led by
a 95+ won 64, by a 90 to 94 52, by under 80 27. 95+ about one a year, 90+ ten. 24+ scorers average 5 to 8 assists as guards and 4 to
5 as bigs. College stars: PG 17/4/6, SG 19/5/4, SF 19/6/3, PF 16/9/2, C 16/10/1. Test: `tests/all-round.js`.

Also: `days.js` no longer trips over a missing browser in `mates` (it stopped `tests/season-awards.js`). `tests/tweeter-films.js`
failed before this version too.
