# v62: No pass loops, real isos, high-flyers every season

Shine: "dash is passing it to the corner, corner passes it back, passes it to the other corner, passes it back to dash,
over and over ... make him call another play or take it into his own hands ... when players call an iso their teammates
should move out the way ... they should only pass the ball if there defender sticks on them and doesnt get cooked."
"Not a player, just no loops, this league is gonna be automated for years of simulation."

Everything here is a rule of the game. It reads ratings and what is happening on the floor, never names, teams or
positions, so it holds for any five in any season, a team with no playmaker included.

## Swing passes (match.js, v62 section)
- Every half-court pass is either an advantage pass (from a drive, a post touch, a paint touch, after help came, to a
  cutter or the roll man, or after his man went down) or a swing. Swings are counted per trip (`off.sw`, `off.swTot`), with
  who has already swung it (`off.gave`) and how often each pair has swung it to each other (`off.pair`). An advantage pass
  clears the count; a new set clears `off.sw` only.
- ON THE CLOCK: three swings in a row, or the ball swung back to a man who already swung it (two swings), or six swings in
  the trip. On the clock the only passes left are real looks: a cutter or roller, a sealed post, the user calling for it,
  or (once a trip) a shooter whose defender has left him to help. Never straight back to the man who just passed it.
- Two men who have swung it to each other twice don't do it a third time (a real look aside), clock or not.
- On the clock with nothing there: a man who can create (`_canIso`, or the best creator on the floor) calls a new set
  (45%, once, with time left) or takes it himself (`_takeover`: he is the attack man). Anyone else hands it to the best
  creator on the floor (`_bestCreator`: highest create score of the five, whoever that is; up to two hand-offs a trip,
  never to the same man twice), who must attack. With nobody better to hand it to he makes the simple play himself:
  the lane, his shot, a move at his man.
- Late (under 12 on the shot clock) a dead play by a man who can't create goes to the best creator, never an iso.

## Isos
- `_canIso`: Ball Handle 70+ (75+ for a big) and create score 72+ (45% handle, 30% best jumper, 25% best finish). Coach
  calls (bring-up iso, the iso play) and dead-play isos need it. An iso call for a man who can't gets a pick and roll
  (drive and kick with no big on the floor).
- The iso belongs to one man (`off.isoMan`). When he gives it up, the iso is over.
- Clear-out: the other four go to the far side. A non-shooting big to the weak-side dunker spot, shooters (best first)
  to the corners and the deep wing, non-shooters high on the weak side. The side only flips when he really goes to the
  other side.
- The iso man attacks: a move at his man, the drive, his jumper. He may pass only when help comes (a second defender who
  has left his man is on him) or his man has stayed in front through two tries (or 5.5 s).

## High-flyer guards every season (sim.js)
- `seasonHighFlyers` runs every summer in startNextSeason. Open high-flyer tiers (a flier has left the league or his dunk
  has aged under 80) go to the most athletic guard who now meets the v61.4 rule, age 27 or under. Existing fliers are
  never touched again: age takes their bounce the normal way.

## Measured (16 AI games, same seeds)
| | before | after |
|---|---|---|
| Trips with one pair passing back and forth 3+ times | 130 | 56 (mostly hand-offs to the creator, drive-and-kicks) |
| Trips with 8+ passes | 60 | 12 |
| Trips with 7+ passes | 6.5% | 2.6% |
| Isos that end in a pass | 53% | 38% (over half of those when help came) |
| Isos that end with his man still on him and a pass | 206 | 51 |
| Points per iso trip vs all trips | below | above |
| Teammates near the rim when the iso man drives | 1.92 | 1.30 |

Generated league, 4 seasons on (old code / new code): 7+ pass trips 12.3% / 2.9%; back-and-forth trips 221 / 51.
Eight seasons on: 2.1% and 34. Posters, post-ups, paint spacing and high-flyers all still there.

## v62.1 Ankle breakers come from the defender, never straight from Dribble
Shine's first rule of dribbling (Dec 14): no "high dribble attribute = ankle breaker". Dribble sets how far and how
believable a fake is, so whether the defender bites; he gets crossed up only if he actually believed it and went.
- `_ankle`: the handle-minus-P DEF `edge` is gone. Freeze and fall come only from his commitment (how fast and how far he
  went the wrong way) and his own balance (P DEF footwork, strength base).
- Spin: how turned around he is comes from how hard he was cutting it off, not the handle.
- Drive behind-the-back: he is wrong-footed only if he really was moving the way the ball was going (was a handle roll).
- Handle still feeds the sell: fake distance, bite chance, the drive hesi catching him. That's the believability.
Measured (16 AI games), freezes + falls per 100 moves by handle: before 4.2 / 6.1 / 8.8 / 11.9 (<65 / 65-74 / 75-84 / 85+);
after 5.6 / 7.8 / 7.4 / 8.0. Generated league 8 seasons on: 7.4 / 3.0 / 7.8 / 7.5.

## v62.2 What a higher Dribble does: bigger, quicker, chainable moves (still no ankle bonus)
Shine: "all a higher dribble should do is change the reach and distance of the dribble moves ... the moves inside the
grey circle go even farther like a real drive ... make higher dribbling make dribbling slightly faster ... slow down lower
attributes ... not too much ... guarding someone who has a high dribble [should] be actually scary ... bake you with combos".
Everything runs off the handle's sell, (Dribble - 55) / 45, the same for you and for computer handlers:
- Reach: a move/lean carries the body 0.3 m (loose handle) to about 1.2 m (elite), was 0.35 to 0.9. A held lean works
  over 1.0 to 1.55 m/s. Computer handlers' move steps are 0.8x to 1.3x.
- The defender who bites goes as far as the fake did: 0.8 to 1.7 m (was 0.9 to 1.5). Further gone = more freezes and
  falls, through _ankle's commitment terms only.
- Quickness: weight shift 15 to 24 /s (was a flat 20), the step with a move 5.5 to 9 /s (was 7), the legacy cross 12% slower
  to 18% quicker. About plus or minus 20%.
- Combos: the extra reach chance a defender gets on repeated changes of hand starts after the 2nd for a loose handle and
  after the 3rd or 4th for an elite one. Fumbles below a move's minimum are unchanged.
Measured (16 AI games): freezes + falls per 100 moves 5.4 / 5.7 / 8.7 / 8.5 (<65 / 65-74 / 75-84 / 85+); steals 9.3 -> 7.6 a
game; scoring 85.5 -> 88.5. Bite rate on fakes 27% (<70) to 48% (85+).

## v62.3 Iso callers kept passing (Shine: "niggas calling an iso are still immediately passing the ball")
Root cause: the iso man's "worked him long enough" clock (5.5 s) started when the iso was assigned during the walk-up, so
by the time he sized his man up in the half court it had already run out and his passes were unlocked. 29 of the bring-up
isos in 12 games ended with him passing within 3 s.
- The clock now starts when he goes to work in the half court (his first decision with it).
- Help is real help: a second defender inside 2 m, a metre or more off his own man, between him and the rim or on top of him.
- The random "keep it moving" swing in the handler never fires for the man on an iso.
- Clear-Out Iso run for a teammate: the call chip reads "CLEAR OUT: NAME", and from the entry pass it is that man's iso
  (lock, clear-out, attack), shown with the ISO chip when he catches it.
Measured (16 games): iso ends rim 104 / jumper 100 / pass 64, and of the passes only 4 with his man still on him and no
second try (was 140 of 191). Bring-up iso callers passing within 3 s: 29 -> 2. Generated league 8 seasons on: 1 in 62.
