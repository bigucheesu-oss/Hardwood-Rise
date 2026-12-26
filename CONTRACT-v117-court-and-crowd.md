# v117 the real court and the walkout crowd

Shine: "make the court the realistic size" and "make the crowd look like how it looks in the walkout unless it would cause too
much performance issues".

- **The floor is NBA size.** It was the international one (28 x 15 m with the rim 12.4 m from half court). Now 94 x 50 ft:
  `HX 12.725, BASE 14.325, SIDE 7.62, R3 7.24, C3Z 6.706, FTD 4.19`, lane 16 x 19 ft. match.js owns the numbers
  (`Match.COURT`); scene, contest, moments and the three tutorials keep their own `HX`, and `tests/court.js` fails if one drifts.
- **Fixed: the corner three only counted at one end.** The team going left was given two for it, so it never went there.
  `three` is now "past the arc, or past 22 ft across the floor", for both teams.
- **The picture of the floor** is `HR.Bowl.court(team)` (bowl.js): narrow boards, 2 inch lines, lane marks, coaching box, the
  painted border with the city and the name. The walk-in, the game and the practice gym lay the same one. The street court and
  the old gym draw their own, at the same size. A pale lane gets dark lines.
- **The building** is `HR.Bowl.build({ host, guest })` (bowl.js): the walk-in's stands, suites, ribbons, lamps, a board with the
  live score, and the walk-in's own people (`HR.Pregame.crowd`) in 6,500 seats. Any two team cards work. The flashbacks and the gyms keep theirs.
- **Cost.** The people are one mesh that moves in its shader; everything still is six more. Nothing per fan runs in script.
  Seats that face away from the camera are not drawn, so the camera can stand in the near rows.
- **The building follows the game** (`bowlTick`, `bowlEvent` in scene.js): the home team's baskets, blocks, steals and ankle
  breakers get people up, the visitors' hardly do, a close fourth quarter keeps them standing. On the road it is their building.

Test: `node tests/court.js [summers ahead] [games]`, and `tests/pregame.js` for the walk-in.

## Threes, after the IQ update
The left-going team's corner threes used to be scored as twos. Counting them is most of the rise in the share of shots that are threes: over six 12-minute games on rosters 5 summers on it went 33% (main), 47% (main with only the counting fixed), 51% (this court). Over ten full 48-minute games a set it is 28% today and 40% five summers on. tests/motion.js had a 50% ceiling set under the old count; it is 66 now because its default is only two or three short games.
