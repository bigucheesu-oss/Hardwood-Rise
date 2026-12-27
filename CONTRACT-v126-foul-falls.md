# v126: the foul you can see

Shine: "Make players fall the way they got fouled on shots, like if they go for a layup and get bumped from their left they tumble to
their left in motion, and if they get fouled and make it they get hyped for the and 1, stronger players dont fall that often if it wasnt
a foul with too much momentum but still flex after getting the and 1."

One rule for everybody (`match.js`, the v126 block at the end). It is only what you see: the call, the shot and the free throws are
decided where they always were, and it rolls its own dice (`vis`).

- **Which way** (`_bumpOf`): the side of him the fouler is on when the ball leaves his hand. Bumped from his left he goes down to his
  left, still carrying his drive. Hit square in front at low speed he sits down backwards. `HIT_SIDE = -1` flips it (away from the bump).
- **Whether** he goes down: how hard it was (closing speed, his own speed, how high he is) against his grip (his Strength, and his
  Strength against the other man's). Light men go down on roughly 75 to 90% of fouled shots, strong ones (80+) on 13 to 20%, and on
  more of the hard ones. A man who stays up may stagger that way.
- **On the floor** (`act.type 'down'`): in the air, landing, rolling over on a hard one, lying, sitting up, sitting, getting up.
- **It went in**: `flex`, `flexone`, `roar` or `pump`, on his feet, on the floor, or both. Strong men mostly flex.
- The free throw waits for him (12 s at most), a whistle doesn't stand him up, the others give him room. In the park the check waits too.
- Skipped in the shootaround and in the tutorial flashbacks.

Drawing: `HR.Sprites.tumble(look, kit, q, view)` from `p.tq`, `Actor.tumbleTex` in `scene.js`. On screen he tips toward the side the
fouler is on. After the whistle the camera goes in on him (`rm.foulCam`); anybody between him and the lens steps out of the shot.
Events: `knock`, `down`, `hype` (shake, crowd, floor sounds).

Test: `node tests/foul-falls.js [summers ahead] [games]`.
