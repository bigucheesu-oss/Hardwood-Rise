# v118 the real court and the walkout crowd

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

## v121: players at their listed height
Shine: "are you sure the court is the real size of the nba court relative to their height". The court was (36 x 22 m floor picture drawn 1:1, 94 x 50 ft lines, rim centre
3.05 m up). The players were not: a canvas was heightIn - 14 px with its top 4 px kept for hair, so the crown of a man's head was about 5 in under his listed height.
Canvases are heightIn - `HR.Sprites.HPX` (10) now and the crown sits at the listed height, within 2 in from 5'9" to 7'3". Legs and trunk got the 4 px, widths are as they
were. `tall()` in match.js (how high a finisher's hand gets) must use the same number; tests/court.js checks it.
The ball is still drawn 12 in across (real: 9.4) so it reads on a phone.
