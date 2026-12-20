# v56 The reach: ball side, and "you reach, I teach"

Shine: "if you're more on the right side of the person you reach on that arm ... if you reach on that side and they
cross and you reach on the side without the ball it punishes you by freezing you, 'you reach I teach'. For the others
too. And implement the steal attribute into this."

- A reach (your STEAL button, or a computer defender's gamble) goes in with the arm on the side of the handler you are on
  (straight in front: the side the ball is on as you start). New one-armed `swipe` pose (3 frames, mirrored by side).
- It lands after a windup: 0.26 s at Steal 50 down to 0.12 s at Steal 90+. Where the ball is at that moment decides it:
  - ball on your side: the steal roll (Steal against Dribble and how open it is, a bit better than the old blind reach),
    else a foul chance (grows with each reach in the possession, lower for good stealers), else a short reset.
  - ball on the other side (he crossed it away, or it was never there): the defender freezes reaching
    at nothing (the v51 freeze, 1.0 s at Steal 60, 0.7 s at 100+), the handler gets a burst. Grade +0.5 / -0.5.
- Computer defenders who read it well don't reach for a ball that isn't on their side; gamblers still do.
  Computer handlers with a good handle sometimes see a reach coming and cross it away (less time against quick hands).
- No banner for it (Shine: the phrase was just an example): the small FROZE HIM / FROZEN call like any freeze.
- STEAL button glows only when the ball is on your side and open. Small text now says BALL SIDE.
- Engine: `_ballSide`, `_reachSide`, `_gamble` (replaced), `_teachCross`, `_userSteal` (replaced), `_swipeTick`,
  `_reachTeach`, `mcView` wrapper. Events: `reach`, `reachteach` {me, byMe}.

## v56.2 (Shine: "also add a CROSSED and a DROPPED")
- Small calls: FROZE HIM / FROZEN (a freeze), CROSSED (he bit, got wrong-footed, kept his feet: new `crossed` event), DROPPED (on the floor; replaces the ANKLES! banner and the CROSSED UP / ANKLES BROKEN calls).
