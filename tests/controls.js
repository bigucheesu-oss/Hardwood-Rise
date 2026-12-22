// Run with node tests/controls.js. What the dribble circle reads from a thumb (dribble.js).
'use strict';
const assert = require('node:assert/strict');
const D = require('../dribble.js');
const DT = 1 / 60;

// path(t) gives the finger at t seconds; hz = how often the phone reports it
function play(path, secs, hz) {
  const I = D.create(), out = [];
  let s = 0;
  I.down(...path(0));
  for (let f = 1; f <= Math.round(secs / DT); f++) {
    for (; (s + 1) / hz <= f * DT + 1e-9; s++) I.move(...path((s + 1) / hz));
    out.push(...I.tick(DT));
  }
  return { I, out };
}
const count = (r, type) => r.out.filter(e => e.type === type).length;
const sweep = w => t => [0.75 * Math.cos(Math.PI * 2 * t / w), 0];

// staying inside the circle never drives; leaving it always does, the way the thumb left
assert.equal(count(play(sweep(0.4), 2, 60), 'commit'), 0);
const go = play(t => [Math.min(1.3, t * 8), 0.2], 0.4, 60);
assert.equal(count(go, 'commit'), 1);
assert(go.out.find(e => e.type === 'commit').dir[0] > 0.9);

// letting go inside holds the ball: no drive, no move
const h = play(() => [0.2, 0], 0.3, 60);
h.I.up();
assert.deepEqual(h.I.tick(DT).map(e => e.type), ['hold']);

// crossovers read the same on a 60 Hz and a 120 Hz screen
const crosses = hz => play(sweep(0.4), 2, hz).out.filter(e => e.type === 'move' && e.side).length;
assert(crosses(60) >= 8);
assert.equal(crosses(60), crosses(120));

// a drawn circle spins him; a flat back and forth never does
const oval = k => t => [0.7 * Math.cos(t * 9), 0.7 * k * Math.sin(t * 9)];
assert(count(play(oval(1), 1.2, 60), 'spin') >= 1);
assert.equal(count(play(oval(0.15), 3, 60), 'spin'), 0);

// a thumb already outside the circle when the ball arrives goes at once
const I = D.create();
assert(I.grab(1.2, 0.3));
assert(I.tick(DT).concat(I.tick(DT)).some(e => e.type === 'commit'));

console.log('Dribble circle controls passed');
