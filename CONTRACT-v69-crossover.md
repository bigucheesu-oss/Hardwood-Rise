# v69: the crossover is a change of direction

Shine: "its supposed to be a sharp change of direction, im driving right and crossing left but my characters movement
just goes from going right to slowly sliding and gaining moementum to the other side, it should be going one way, cross,
going other direction in those steps, change of direction, thats the whole point".

Three beats, for you and for every computer ball handler (crossover, between the legs, behind the back):

1. **Going one way.** The lean inside the circle, or a drive.
2. **The plant** (`p.plant`, read in `_move`). He stops dead and stays down while the ball comes across: a pause you can
   see, 0.13 s with an elite handle, 0.2 s with a loose one, a touch longer the faster he was going. Nothing eases or slides.
3. **The push-off.** He leaves the other way all at once (`_crossFeet`), and what he leaves with is his handle: about
   2 m/s for a 50, 3 for a 67, 4 for an 82, 5 for a 96, more if he really was going the other way and has the handle to
   use it. Inside the circle that's one hard step (0.45 to 1.9 m) and he settles there. Take the thumb out of the circle
   and that push-off is the first step of the drive, the way the thumb went, building from there at his usual rate.

v69.1 (Shine: "missing the slight pause of the cross, like drive plant cross" and "my character had a 67 dribble and was
flying"): the plant went from 0.06-0.09 s to the pause above, and the push-off from 4-5.5 m/s for everybody to the scale
above. And any drive that sets off against the way he's still moving (over 1 m/s) starts with a plant, crossover or not.

- Out of a drive: thumb back through the circle and across is the plant and the push-off the other way. A thumb too quick
  for the screen to follow (out of one side, straight out of the other) is read as the same crossover: the path between two
  far-apart samples is filled in (dribble.js), and a reversal within 0.3 s of leaving a drive counts.
- Straight back out of the circle is still the step-back, never a crossover.
- Computer handlers used to ease their step in over a third of a second. They plant and push off by the same rule now.
- Balance on generated rosters (seasons 1, 4, 8): computer games level on points and shooting with v68. A scripted user
  scores 0.87 / 1.05 / 1.17 a trip with a 60 / 80 / 94 handle (v68: 0.98 / 1.11 / 1.22). The handle decides what it's worth.
- Checked by `node tests/controls.js` (inside the circle, and out of a drive).
