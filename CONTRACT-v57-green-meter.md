# v57 The shot meter with a green tip (2K style)

Shine: "Change the shot bar to a meter with a green tip depending on your attributes like 2k".

- The live meter beside your player fills from the bottom while you hold SHOOT (free throws: hold anywhere).
  The green is the tip at the top. The top of your jump is the middle of the green.
- Green size (`Match#greenWindow`, a share of the meter, about 0.045 .. 0.22): the rating for the shot you are taking
  (Three, Mid, Inside for short shots and hooks, Layup / Dunk at the rim, FT for free throws), smaller when contested,
  on a fade, on the run or from deep, bigger on fire and for finishes at the rim.
- Let go in the green: GREEN!, the meter lights up green, and the shot goes in unless he's all over it
  (at least 95% open, down to about 45-50% with a hand in your face). A green free throw is 97%.
- Just outside it: SLIGHTLY EARLY / SLIGHTLY LATE (about an average release). Further out: EARLY / LATE (worse).
- Engine: `release(1)` / `releaseFT(1)` mark a green (`act.green`). UI: `greenTiming` replaces the old gold/teal zones on
  the live meter only (the classic tap meter is unchanged).

## v57.1 (Shine sent a picture: "curved and green at the end")
- The meter is now a thin curved hook drawn in SVG: a point at the bottom, bowing up and over to the right, wider toward a round tip; it fills white from the bottom and the green is the tip. Same timing and green sizes as v57.
