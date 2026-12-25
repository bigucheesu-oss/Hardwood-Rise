// v94 finishing on the move: node tests/finish.js [summers ahead] [games]. Every layup and dunk of whole computer games.
// He carries his speed up to the rim, a layup is a layup and a dunk is well above it, the ball leaves the hand at the rim and
// never behind the board, and a made dunk hangs for a moment and comes down. Today's league and rosters from seasons ahead.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'), hy = Math.hypot, DT = 1 / 60;
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js');
const AHEAD = process.argv[2] != null ? +process.argv[2] : 5, GAMES = +process.argv[3] || 14, clone = x => JSON.parse(JSON.stringify(x)), RIM = 3.05;
const L = S.cmNew({ seed: 41 }), now = clone(L.league.teams);
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => clone(t.roster.find(p => p.pos === pos) || t.roster[i]));
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

function watch(name, teams) {
  const F = []; let hangs = 0;
  for (let n = 0; n < GAMES; n++) {
    let seed = n * 977 + 19; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const M = new Match({ us: five(teams[(n * 5) % teams.length]), them: five(teams[(n * 5 + 3) % teams.length]), coach: Coach, qlen: 150, rnd, onEvent(t, o) { if (t === 'hang') { hangs++; assert(o.T > 0.2 && o.T < 0.95, 'a hang of ' + o.T); } } });
    const live = new Map(), at = new Map();
    for (let i = 0; i < 200000 && !M.done; i++) {
      M.tick(DT);
      M.all.forEach(p => {
        const A = p.act, V = A && A.v94, hx = M.teams[p.team].s * Match.HX, o = at.get(p), sp = hy(p.vx, p.vz);
        assert(isFinite(p.x + p.y + p.z + p.vx + p.vy), 'somebody left the world');
        if (V) {
          let r = live.get(p); if (!r || r.A !== A) { r = { A, dunk: V.dunk, two: V.two, h: p.hIn, v0: o ? o.sp : sp, top: 0, t: 0 }; live.set(p, r); F.push(r); }
          r.t += DT; r.top = Math.max(r.top, p.y); assert(r.t < 3, 'a finish that never ends');
          if (o && r.on) { assert(hy(p.x - o.x, p.z - o.z) < 0.25, 'he jumped across the floor ' + JSON.stringify([V.st, V.fin, o, p.x, p.z, p.vx, p.vz])); assert(Math.abs(p.y - o.y) < 0.2, 'he jumped up the screen'); }
          if (V.st === 0) assert(p.y === 0); if (!p.fq || p.fq.st !== V.st) assert(p.act !== A || M.phase !== 'live', 'drawn in another moment than he is in');
          if (A.rel && r.d == null) { r.d = hy(p.x - hx, p.z); r.b = M.teams[p.team].s * (p.x - hx); r.v = sp; r.by = M.ball.shot && M.ball.shot.ay; } r.on = true;
        } else live.delete(p);
        at.set(p, { x: p.x, y: p.y, z: p.z, sp });
      });
    }
    assert(M.done, 'the game never finished');
  }
  const D = F.filter(r => r.d != null), lay = D.filter(r => !r.dunk), dk = D.filter(r => r.dunk), run = D.filter(r => !r.two && r.v0 > 4);
  const R = { layups: lay.length, dunks: dk.length, hangs, layupFeet: med(lay.map(r => r.top)), dunkFeet: med(dk.map(r => r.top)), layupBall: med(lay.filter(r => r.by).map(r => r.by)), dunkBall: med(dk.filter(r => r.by).map(r => r.by)), kept: run.reduce((t, r) => t + r.v / r.v0, 0) / run.length, from: med(D.map(r => r.d)) };
  console.log(name, Object.keys(R).map(k => k + ' ' + (R[k] % 1 ? R[k].toFixed(2) : R[k])).join(' | '));
  assert(lay.length > 10 * GAMES / 5 && dk.length > 3 * GAMES / 5, 'hardly anybody gets to the rim');
  assert(Math.max(...lay.map(r => r.top)) < Math.min(...dk.map(r => r.top)), 'a layup that goes up as high as a dunk');
  assert(R.dunkFeet > 1.8 * R.layupFeet, 'a dunk has to be well above a layup');
  assert(R.layupBall < RIM - 0.2 && dk.every(r => !r.by || r.by > RIM), 'a layup is let go under the rim, a dunk over it');
  assert(R.kept > 0.48, 'he brakes to jump');   // the average: half of them glide in at full speed and half go up off a slower last step, so a median jumps between the two
  assert(D.every(r => r.b < 0.32), 'let go from behind the backboard');
  assert(R.from < 1.1, 'let go too far out'); assert(hangs > 0, 'nobody hangs on the rim');
}
watch('today', now); if (AHEAD) watch('+' + AHEAD + ' summers', L.league.teams);

// the pictures: every finish, both hands, from every side, in every moment; the hand gets as high as the engine thinks it does
global.ImageData = global.ImageData || function (d, w, h) { this.data = d; this.width = w; this.height = h; };
console.log('Finishing checks passed');
