# v69: the crossover is a change of direction

Shine: "its supposed to be a sharp change of direction, im driving right and crossing left but my characters movement
just goes from going right to slowly sliding and gaining moementum to the other side, it should be going one way, cross,
going other direction in those steps, change of direction, thats the whole point".

Three beats, for you and for every computer ball handler (crossover, between the legs, behind the back):

1. **Going one way.** The lean inside the circle, or a drive.
2. **The plant** (`p.plant`, read in `_move`). What he was carrying dies in a few hundredths of a second: 0.06 s with an
   elite handle, 0.09 s with a loose one. Nothing eases, nothing slides.
3. **The push-off.** He leaves the other way at speed, all at once (`_crossFeet`): quicker with a better handle, a faster
   man, a sharper move, and harder still if he really was going the other way. About 4 m/s for a 50 handle, 5.5 for a 96.
   Inside the circle that's one hard step (0.7 to 1.9 m) and he settles there. Take the thumb out of the circle and that
   push-off is the first step of the drive, the way the thumb went, and it keeps building from there.

- Out of a drive: thumb back through the circle and across is the plant and the push-off the other way. A thumb too quick
  for the screen to follow (out of one side, straight out of the other) is read as the same crossover: the path between two
  far-apart samples is filled in (dribble.js), and a reversal within 0.3 s of leaving a drive counts.
- Straight back out of the circle is still the step-back, never a crossover.
- Computer handlers used to ease their step in over a third of a second. They plant and push off by the same rule now.
- Balance on generated rosters (seasons 1, 4, 8), before and after: computer games level on points and shooting; a scripted
  user scores the same per attack. The move looks different, it isn't worth more.
- Checked by `node tests/controls.js` (inside the circle, and out of a drive).
