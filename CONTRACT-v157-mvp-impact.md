# v157: plus-minus and defense in the MVP vote

Shine (Dec 28): "Are the new stuff you added like impact on the team considered in the mvp race?" Then: "Yeah add plus minus, defence beyond stats".

The MVP vote (`sim.js` `mvpScore`, `AWARD_VOTE`) was 70% box score, 30% team wins. Now: **50% box score, 30% team wins, 10% plus-minus, 10% defense.** The top six rule stays.
- Both new parts (`mvpExtras`) run from -1 to 1 and are measured against the league as it is that night: 1 is the best on the ballot, 0 changes nothing, below 0 costs him.
- **Plus-minus**: his season's plus-minus a game. Rows from before v138 have none: the notes behind his Intangibles (`p.im`) stand in.
- **Defense**: how hard he is to score on (`guarding`: the better of Perimeter and Interior Defense 70%, the other 30%), against the average defender in the league, times his minutes.
  Steal and Block ratings are left out, since the box score already pays steals and blocks. A simulated game does not keep who guarded whom, so what a man's opponents shot isn't
  known for the season; if that is ever tracked, it belongs in `guarding`.
- Read by the vote, the Dynamite desk's ladder and the best players list (`mvpBoard`) alike: one number. All-League, Rookie, Defensive Player and Finals MVP are unchanged.

56 seasons (4 leagues, 14 years each), the same seasons voted both ways: another MVP in 2 of the first 36 and in 6 of the last 20 (mostly generated players). The new winners
were better defenders on teams with as many or more wins. MVPs in the last five years: guarding 74.9 then 79.9, plus-minus 9.9 then 10.2, 27.1 then 26.6 points a game.
Test: `node tests/mvp-impact.js [summers ahead]`.
