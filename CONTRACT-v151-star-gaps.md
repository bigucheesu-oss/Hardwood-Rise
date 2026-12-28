# v151: a few stars with a real weakness (Shine, Dec 27 2026)

"There's players like Luka who suck at defence but is still clearly a superstar" / "Yeah add a couple stragglers like that into the generation pool, and don't
change it for Nash."

Before: of 233 star seasons (88+) in generated leagues none had both defence jobs under 65. The overall formula was fine with it (a Luka is 92 to 93);
`roundOut` never made one.
- sim.js `gapOf`: one in five new players headed for 80 or better keeps a hole (`GAPS`): no defence, no jump shot (defenders), or a passer who isn't much of a scorer.
  By his archetype, dice-free. Same overall and potential, so the rest of his game is better. No tag, role or vote knows about it.
- Players already in a league or its college classes and the hand-written stars don't change. The overall formula doesn't either.

Numbers (4 leagues, 12 to 15 seasons ahead): about 1 to 2 of the top 15 can't defend, for example a 91 PG at 26/6/13. 90+ players 15.3 a season (14.6 before).
Test: `node tests/star-gaps.js [summers ahead] [leagues]`.
On their default league, intangibles (no star on a losing team to compare) and tools (one kid at 79, too low for a gap, 2.6 over a limit of 2.2) miss; both pass on
another one (`intangibles.js 4 4`, `tools.js 9`).
