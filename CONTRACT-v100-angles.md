# v100: every defender understands the angle

Shine: "if I'm clearly going right, that should read it right no matter what, it's just their reaction time and perimeter defence
that helps if I decide to cross over ... defenders in general should understand angles and how to cut me off without having to
chase me only laterally". Replaces v99's good or bad read per drive.

- **match.js `_wayGoing`**: which way a defender thinks the drive is going. A plain drive is seen by anybody after `SEE_GO` 0.14 s
  (his first step says it before his speed does), and bending toward the rim is expected. Going away from the rim or across to
  the other side is news: until he has seen it he keeps running to where the ball was going. That takes 0.6 x his reaction time
  plus up to 0.12 s for a poor P DEF. A crossover that ends one drive and starts another is one drive to him.
- **`_defense`**: the full angle (`_cutSpot`) and the full first step for every rating. The first step is no longer lost when the
  first frame's target isn't toward the rim. The push-off back the other way after a crossover is half for a poor P DEF, all of it
  for a 95. Bites, stuns, screens and a stronger driver going through him still beat it.
- **`openHip`**: more than a slide away from his spot he turns his hips and runs to it, then squares up.
- Beaten clean, % of drives, P DEF 40 / 55 / 70 / 90: plain 8 / 8 / 7 / 6, crossover 69 / 69 / 49 / 34. Six seasons ahead plain
  10 / 9 / 7 / 3, crossover 66 / 70 / 42 / 37. Real teammates PG-C on a plain drive 30 / 20 / 11 / 8 / 22 (what is left of the
  guards is mostly strength). Full 5v5 games: 61.7 points a team, FG 49.0% (60.2 and 48.7% before v99).
- **Tests** `tests/cutoff.js [seasons ahead]`. `tests/finish.js` measures speed kept into a finish by its average.
