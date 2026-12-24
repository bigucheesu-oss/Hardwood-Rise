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

// bringing it up: with nobody guarding you a held push walks or runs the ball up and is never a drive. Once a defender is
// in guarding range it's the dribble circle: the old push does nothing, a new one is the drive.
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Match = require('../match.js'), Coach = require('../coach.js');
const rosters = S.cmNew({ seed: 5 }).league.teams.map(t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => t.roster.find(p => p.pos === pos) || t.roster[i]));
let met = 0, drove = 0;
for (let n = 0; n < 8; n++) {
  const five = t => JSON.parse(JSON.stringify(rosters[t % rosters.length]));
  const us = five(n), them = five(n + 7); us[0].isMe = true;
  let seed = n + 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = new Match({ us, them, coach: Coach, qlen: 180, mc: true, rnd, onEvent() {} }), me = m.me, s = m.teams[me.team].s;
  const rim = () => Math.hypot(me.x - s * 12.4, me.z);
  for (let i = 0; i < 24000 && !(m.phase === 'live' && m.off && m.off.team === me.team && m.off.stage === 'advance' && m.ball.st === 'held' && s * m.ball.holder.x < -6); i++) m.tick(DT);
  const h = m.ball.holder;
  if (h !== me) { [me.x, me.z, h.x, h.z] = [h.x, h.z, me.x, me.z]; m.ball.holder = me; }
  const start = rim();
  m.pad('down', 0, 0);
  let i = 0;
  for (; i < 420 && m.ball.holder === me && m.phase === 'live'; i++) {
    m.pad('move', 0, 1.2); m.tick(DT);
    assert(!me.drive || rim() < 5, 'a held push up the floor turned into a drive');
    if (rim() < 14 && me.hd && !me.hd.free && me.hd.gd && Math.hypot(me.vx, me.vz) < 0.1) break;
  }
  if (m.ball.holder !== me || m.phase !== 'live' || i === 420) continue;
  assert(start - rim() > 5, 'he brought it up');
  met++;
  for (let j = 0; j < 12 && m.ball.holder === me; j++) { m.pad('move', 1.2, 0.4); m.tick(DT); if (me.drive) { drove++; break; } }
}
assert(met >= 4 && drove === met, `met his man ${met} times, drove ${drove}`);

// a crossover is three beats: going one way, a plant (a pause you can see, the ball coming across), then gone the other
// way all at once. Never a slow slide across, never straight from one direction into the other. What he leaves with is his
// handle. Leaning inside the circle, and out of a drive (thumb through the circle and out of the far side).
for (const [name, out] of [['inside the circle', 0.8], ['out of a drive', 1.25]]) {
  let tried = 0, sharp = 0;
  for (let n = 0; n < 12; n++) {
    const five = t => JSON.parse(JSON.stringify(rosters[t % rosters.length]));
    const us = five(n), them = five(n + 7); us[0].isMe = true;
    let seed = n + 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const m = new Match({ us, them, coach: Coach, qlen: 180, mc: true, rnd, onEvent() {} }), me = m.me;
    for (let i = 0; i < 24000 && !(m.phase === 'live' && m.off && m.off.team === me.team && m.off.stage === 'action' && m.ball.st === 'held' && m.ball.holder === me && !me.act); i++) m.tick(DT);
    const mine = () => m.ball.holder === me && m.phase === 'live' && !me.act;
    const side = () => { const B = m._basis(); return me.vx * B.rx + me.vz * B.rz; };
    if (!mine()) continue;
    m.pad('down', 0, 0);
    for (let i = 0; i < 30 && mine(); i++) { m.pad('move', out * Math.min(1, i / 5), 0.15); m.tick(DT); }
    if (!mine() || side() < (out > 1 ? 3 : -1)) continue;
    tried++;
    const v = [];
    for (let i = 0; i < 30 && mine(); i++) {
      const u = Math.min(1, (i + 1) / 6);
      m.pad('move', out * (1 - 2 * (u - 1 / 12)), 0.15); m.pad('move', out * (1 - 2 * u), 0.15); m.tick(DT);
      v.push(side());
    }
    const go = v.findIndex(x => x < -1.5), still = v.slice(0, Math.max(0, go)).filter(x => Math.abs(x) < 0.5).length;
    const handle = me.a.dribble;
    if (go > 0 && go < 20 && Math.abs(v[go - 1]) < 0.5 && still >= 6 && still <= 16 && -v[go] < 2.2 + Math.max(0, handle - 50) * 0.085) sharp++;
  }
  assert(tried >= 5 && sharp >= tried * 0.8, `crossover ${name}: ${sharp} of ${tried} were going one way, a plant, then gone the other way`);
}

// finishing: past the free throw line and going at the rim, FINISH is a layup or a dunk (never a pull-up), it starts
// right there and it leaves his hand at the rim. With the lane open and no button he gathers by himself, well before the rim.
for (const press of [true, false]) {
  let tried = 0, good = 0;
  for (let n = 0; n < 10; n++) {
    const five = t => JSON.parse(JSON.stringify(rosters[t % rosters.length]));
    const us = five(n), them = five(n + 7); us[0].isMe = true;
    let seed = n + 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const m = new Match({ us, them, coach: Coach, qlen: 180, mc: true, rnd, onEvent() {} }), me = m.me, s = m.teams[me.team].s, hx = s * 12.4;
    // (v89: ... and the ball is settled in his hands with a man on him, me.hd.gd: the same catch with nobody near yet is the free dribble, which is not what this checks)
    for (let i = 0; i < 24000 && !(m.phase === 'live' && m.off && m.off.team === me.team && m.off.stage === 'action' && m.ball.st === 'held' && m.ball.holder === me && !me.act && me.hd && me.hd.gd && !me.hd.free); i++) m.tick(DT);
    if (m.ball.holder !== me || m.phase !== 'live') continue;
    const rim = () => Math.hypot(me.x - hx, me.z), clear = () => m.teams[1 - me.team].p.forEach((d, i) => { d.x = hx - s * (9 + i); d.z = 6; d.vx = d.vz = 0; });
    me.x = hx - s * 8.5; me.z = 0; me.vx = me.vz = 0; clear();
    m.pad('down', 0, 0);
    let start = null, left = null, kind = null, pressed = false;
    for (let i = 0; i < 240 && m.phase === 'live'; i++) {
      if (!me.act) { clear(); const B = m._basis(), f = [(hx - me.x) / rim(), -me.z / rim()]; m.pad('move', 1.25 * (f[0] * B.rx + f[1] * B.rz), 1.25 * (f[0] * B.fx + f[1] * B.fz)); }
      if (press && !pressed && me.drive && rim() < 4.6) { pressed = true; m.command('shoot'); }
      m.tick(DT);
      if (start == null && me.act && me.act.type === 'shot') { start = rim(); kind = me.act.kind; }
      if (start != null && left == null && me.act && me.act.rel) { left = rim(); break; }
    }
    if (start == null) continue;
    tried++;
    if (kind !== 'jumper' && left != null && left < 1.8 && start > (press ? 4 : 3)) good++;
  }
  assert(tried >= 6 && good >= tried * 0.9, `finish ${press ? 'on the button' : 'by himself'}: ${good} of ${tried} were a layup or dunk started early and let go at the rim`);
}

console.log('Dribble circle, bring-up, crossover and finishing controls passed');
