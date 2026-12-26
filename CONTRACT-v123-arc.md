# v123: around the arc, five-out isos, and drivers who finish

Shine: "The off ball movement made the paint even more crowded, when i say off ball movement i really just mean players around the arc move like
around the arc a bit to get like an actual passing angle, and also make isos so the centers also get more out of the paint. Also yes high iq
players should pass quicker if someone rotates but they shouldnt be passing if they still have a lane and can easily score with the big rotating,
a lot of times there driving and the help defenders moves an inch and hes zipping it to a guy whos not even open yet."

v122 only counted men inside the painted box. The post man on the block stands half a metre outside it, so he (and his man) never showed up: he was
there for half of every possession. Count men within 4.5 m of the rim instead. Rules on positions and ratings only, never on names. All in match.js.

## Off the ball
- `_angle`: a man on the arc looks along it on both sides of him and slides to where the ball can reach him. Sooner on a drive, sooner the smarter.
  `_bearing`, `_arcAt`: a place on the arc as an angle. `_passGap`: how far the nearest defender is from the line of the pass.
- `_fill` shifts the men around the arc in the order they stand in. Nobody passes anybody or runs through or under the basket.
- Gone: the cut after a pass, the swaps, the big flashing to the elbow, the step in and out. Screens off the ball only in floppy, motion and cut sets.
- `_insideFree`: any cut to the rim needs nobody of ours in there and at most one of theirs. The motion set no longer sends a cutter.
- `_seal`: a post man holds his seal for about two seconds (a bit longer when the play is for him), then leaves. A drive or an iso sends him out at once.
- Dunker spots are wider, and on a drive the big on that side steps out along the baseline (`lshort`, `rshort`), not across the lane.

## Isos
- `CLEAR`, `_clearSpots`: five out. Four spots on the arc, whoever has the least to walk, shooters to the corners, the big up high.
- The low man helps from the edge of the lane whenever nobody of theirs is inside, isos or not. Everybody sags a little less.

## Giving it up on a drive
- `_drvRead(H)`: one look for every pass out of a drive. `by` is the helper who has really rotated (off his own man, and in the way or at the rim
  before the ball). `easy` is keep going: nobody will be there, or his man is beaten and the lane is open, or he scores over them. `v` is what his finish is worth.
- `_openTo`, `_giveOk`: the man he passes to has to be open now and when it gets there, and a better shot than his own.
- A smart driver throws it the moment that is true. The wait for the "perfect moment" (v116) is gone.
- Your own drives and passes are yours. The gold bubble (`readMan`) uses the same read, so it lights up for real help only.

## Numbers (a team a game, generated rosters 0, 5 and 9 summers on)
| | v122 | v123 |
|---|---|---|
| teammates within 4.5 m of the rim | 1.1 | 0.4 |
| defenders within 4.5 m of the rim | 2.2 | 2.05 |
| passes out of drives | 10 | 4 |
| to a man with a defender within 1.5 m at the catch | 7% | 0 to 2% |
| points | 45 to 47 | 45 to 50 |

Kick-out after the help comes: about 0.4 s for smart drivers, 0.55 s for the rest.

Tests: `tests/offball.js` holds all of it. `tests/tools-live.js`: a smart team now makes about 4 early reads a game (it was 9), because it no longer gives up an open lane.
