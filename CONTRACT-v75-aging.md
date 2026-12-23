# v75: when the decline starts (Shine: "regression is random 32-36, a bit rarer as it gets higher", tied to origins and Compassion)

**The decline** (sim.js `declineOdds`, `declining`, `vetStep`). Every player, generated ones and you included, starts to decline
at an age from 32 to 36. Each summer from 32 a player still in his prime rolls for it; 36 is certain. The age it started is kept
in `p.declAt` (the last prime birthday in `p.primeAt`), and it never un-starts. A birthday nobody rolled (an older save, a veteran
generated mid-career) is caught up the next time he ages.
- Odds at a Compassion of 50: 31 / 24 / 19 / 15 / 11% for 32 / 33 / 34 / 35 / 36. Each step later is `DECL_STEP` (0.78) times as
  likely, times `exp((drive - 50) / DECL_HEART)`. At 70 it is 7 / 11 / 17 / 26 / 39%, at 35 it is 54 / 26 / 12 / 6 / 3%.
- `drive` = Compassion + the origin's longevity (origins.js `long`, shown as a LONGEVITY chip): Glass Body -10, Liga, Football
  Convert, Comeback Kid, Spoiled Prodigy and Burnt Out -4, Late Bloomer, Gym Rat and Born in the Gym +4, Dirt-Court Discovery +6.
  Origins also move it through the Compassion they already give.
- League players 30 and older: in the prime the rating holds, give or take a point (`ri(-1, 0)`); the summer the decline starts
  costs 1 to 4 OVR, every one after 2 to 5. Before v75 everybody slid from 30 and fell from 33.
- You: your ratings drop only once your own decline has started (it was a fixed 32).
- Retirement follows it: nobody retires out of his prime (41 is the hard stop). The first summer a player may go is 35, or two
  years into his decline if that is later, with the old odds from there (35% rising 20% a year, certain after three).
- The market's age curve (frontoffice.js `devStep`) prices in the odds; a GM cannot see which year it is for a player.

**Compassion moves with the career** (sim.js `HEART`, `heart`). Applied to league players and to you by the same code:
- All-Star +1, All-League (any of the three teams) +1, a title +3 (the rotation that gets rings), Finals MVP +4, MVP +4.
- A missed playoffs -1, and another -1 for a bad team (under 35% wins). Whole roster.
- Steps shrink toward either end of the scale (full size at 50, about half at 75 on the way up or at 37 on the way down), so a
  great career adds up without running away. Compassion stays a whole number. It still fades 1 a year after 33.

**Finals MVP** (sim.js `finalsMVP`): the champion's best player over the Finals box scores (up to his last 5 Finals games; an old
save falls back to the playoff line), you included. `st.league.champions[i].fmvp = [id, name]`, `p.fmvp` counts them, yours is the
award 'Finals MVP' in the season entry. It does not count toward the Hall of Fame yet.

**Measured** (six generated leagues, 26 seasons each, seasons 9 on, against the same seeds before the change):
decline starts 39 / 25 / 15 / 11 / 10% league-wide and 26 / 16 / 14 / 18 / 26% for players with 4+ All-Star picks.
Longer primes make the league a little deeper: 90+ OVR players 9.3 -> 10.7 a season, 85+ 30 -> 37, players 33 or older 43 -> 56.
It settles there (no drift). Any change to these numbers should be re-measured the same way; `tests/aging.js` guards the rules.
