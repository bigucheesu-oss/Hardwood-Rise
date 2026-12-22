# v67: smooth possessions

Shine: dribbling, movement, shooting and the defense's reactions should feel much smoother in a career possession.
The controls are the same ones (grey circle, SHOOT is hold and release). Nothing here reads a name, a team or a position.

## The thumb (dribble.js, ui.js)
- Every sample the screen reports goes to the engine, in order (`I.q`). `I.tick` walks through them, so a crossover
  quicker than a frame keeps its whole path. Reads are the same at 60 and 120 Hz.
- A thumb that is already down when the ball arrives counts (`I.grab`): inside the circle it is the handle, outside he
  goes. While he is busy (a spin, a step-back) the circle follows the thumb without reading a move into it (`I.hold`).
- A spin has to be round: area against path length must reach 0.76. A flat back and forth is crossovers.

## The ball handler (match.js)
- His feet follow the ball at once (`footT`): quicker to start, no forced minimum step. When the thumb lifts he settles
  over his feet; the feet don't drift.
- A drive's first step is a real step, and steering bends it sooner. Inside 7 m, a thumb pointed roughly at the rim is
  pulled the rest of the way (`_rimPull`). If a drive ends and the thumb is still outside, he can go again (`_goAgain`).
- Off the ball the stick's speed is continuous, not three gears. Lifting it stops him where he naturally would.

## Pressing early
- SHOOT, PASS, BEHIND BACK and POST UP pressed a beat too soon are kept for a moment (`QUEUE`) and happen as soon as
  they can. With a pass on its way to you the button is SHOOT, ON THE CATCH.

## Everybody (match.js)
- A man must be 0.22 m off his spot to start moving and gets to 0.05 m before he stops, and speed gears have a gap
  between up and down, so feet and poses don't flicker.
- Defenders see the ball handler a moment late, as before, but what they see now moves continuously (`_seen`): it slows
  down when they're fooled and catches up faster than real time after. Who helps, how closely a man follows and
  whether he's beaten don't flip back and forth on the line.

## The picture (scene.js)
- The match runs in fixed 1/60 steps and the drawing blends between the last two, so uneven frames don't show as
  stutter. Slow motion (tutorials) keeps its own variable step.
- The match camera is a critically damped spring: no kick when its target changes.

## Checked
- Scoring, shooting, steals and turnovers over 32 games each on generated rosters 1, 4 and 8 seasons on: level with v66.
- `node tests/controls.js` covers what the circle reads.
