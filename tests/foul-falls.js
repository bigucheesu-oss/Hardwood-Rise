// v126 the foul you can see: node tests/foul-falls.js [summers ahead] [games]. Whole computer games, every shot that is fouled.
// He goes down on the side the bump came from and keeps moving, light men go down far more than strong ones, a strong man goes
// down when it is a hard one, everybody who made it lets them know, he gets up again, nobody stands on him, and the free throws
// still come. Today's league and rosters from seasons ahead; the park 1v1; and a game with your own man in it.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'), hy = Math.hypot, DT = 1 / 60;
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
global.window = global; global.HR = {}; for (const f of ['tools', 'impact', 'sim', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match', 'sprites']) require(root + '/' + f + '.js');
const S = HR.Sim, Match = HR.Match, Coach = HR.Coach, AHEAD = process.argv[2] != null ? +process.argv[2] : 5, GAMES = +process.argv[3] || 14, clone = x => JSON.parse(JSON.stringify(x)), pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
const L = S.cmNew({ seed: 33, noSave: true }), now = clone(L.league.teams);
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => clone(t.roster.find(p => p.pos === pos) || t.roster[i]));

function play(cfg, n, F, wait) {
  let seed = n * 977 + 11, cur = null, m; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, live = new Map(), at = new Map();
  m = new Match(Object.assign({ coach: Coach, qlen: 180, rnd, onEvent() {} }, cfg)); if (cfg.mc) m.autoMe = true;
  for (let i = 0; i < 300000 && !m.done; i++) {
    m.tick(DT);
    m.all.forEach(p => {
      assert(isFinite(p.x + p.y + p.z + p.vx + p.vz), 'somebody left the world'); const A = p.act, K = p.hit; let r = live.get(p);
      if (K && !K.nc && (!r || r.K !== K)) { r = { K, str: p.str, x: p.x, z: p.z, by: [K.by.x - p.x, K.by.z - p.z], t0: m.time, hype: 0, down: 0 }; live.set(p, r); F.push(r); cur = r; }
      if (!r) return;
      if (A && A.type === 'down') { const o = at.get(p); if (o && r.down) assert(hy(p.x - o[0], p.z - o[1]) < 0.2, 'he jumped along the floor'); r.down += DT; r.mv = [p.x - r.x, p.z - r.z]; r.roll = A.roll; r.floor = r.floor || A.arm; assert(p.tq && p.tq.st === A.st, 'drawn in another moment than he is in'); assert(A.st < 1 || p.y === 0, 'lying in the air');
        if (A.st > 2) m.all.forEach(q => { if (q !== p && q.y === 0 && hy(q.x - p.x, q.z - p.z) < 0.3) r.on = (r.on || 0) + DT; }); }
      else assert(!p.tq, 'still drawn on the floor');
      if (A && A.type === 'hype') r.hype += DT; r.res = K ? K.res : r.res; at.set(p, [p.x, p.z]);
      if (!K) { r.end = m.time; live.delete(p); }
    });
    if (cur && m.phase === 'ft' && m.ball.holder === m.ftS.by) { wait.push(m.time - cur.t0); assert(!m.ftS.by.act || !['down', 'hype', 'stagger'].includes(m.ftS.by.act.type), 'shooting free throws off the floor'); cur = null; }
  }
  assert(m.done, 'the game never finished'); return m;
}
function check(name, F, wait, few) {
  const fell = F.filter(r => r.K.fall), g = (a, b, f) => { const l = F.filter(r => r.str >= a && r.str < b && (!f || f(r))); return [l.filter(r => r.K.fall).length, l.length]; }, weak = g(0, 60), strong = g(80, 200), soft = g(80, 200, r => r.K.imp < 2.2), hard = g(80, 200, r => r.K.imp >= 2.8), made = F.filter(r => r.res === 1);
  wait.sort((a, b) => a - b);
  console.log(name, `${F.length} fouled shots | down ${pct(fell.length, F.length)} | light men ${pct(...weak)} of ${weak[1]} | strong ${pct(...strong)} of ${strong[1]} (ordinary bump ${pct(...soft)}, hard ${pct(...hard)} of ${hard[1]}) | and-ones ${made.length}, hyped ${pct(made.filter(r => r.hype || r.floor).length, made.length)} | to the line ${wait.length ? wait[wait.length >> 1].toFixed(1) + ' s, longest ' + wait[wait.length - 1].toFixed(1) : '-'}`);
  F.forEach(r => { const K = r.K, side = K.dir[0] * K.from[0] + K.dir[1] * K.from[1]; if (!K.how) assert(side > -1e-9, 'he goes down on the wrong side'); else assert(side < 0, 'sat down toward the man in front of him'); });
  fell.forEach(r => { if (r.down && r.end) {   // (the last one of a game can still be sitting there when it ends)
    assert(r.down > 1.2 && r.down < 6, 'on the floor for ' + r.down); assert((r.on || 0) < 0.5, 'somebody stood on him'); } });
  const slid = fell.filter(r => r.mv && !r.K.how), mean = slid.reduce((t, r) => t + hy(...r.mv), 0) / slid.length; assert(few || mean > 0.6, 'he drops on the spot: ' + mean);
  const lost = made.filter(r => r.end && !r.hype && !r.floor).length; assert(lost <= made.length * 0.05, lost + ' and-ones nobody was happy about');
  if (few) return;
  assert(F.length > GAMES * 2, 'hardly any fouls'); assert(weak[0] / weak[1] > 0.65, 'light men stay up'); if (strong[1] > 14) assert(strong[0] / strong[1] < 0.45, 'strong men go down too often'); assert(weak[0] / weak[1] > 2 * soft[0] / soft[1]);
  if (soft[1] > 14) assert(soft[0] / soft[1] < 0.38, 'an ordinary bump puts a strong man down'); if (hard[1] > 7) assert(hard[0] / hard[1] > soft[0] / soft[1] + 0.15, 'a hard one has to tell');
  assert(wait[wait.length - 1] < 14 && wait[wait.length >> 1] < 9.5, 'the free throws take too long');
}
const run = (name, T) => { const F = [], w = []; for (let n = 0; n < GAMES; n++) play({ us: five(T[(n * 5) % T.length]), them: five(T[(n * 5 + 3) % T.length]) }, n, F, w); check(name, F, w); };
if (process.argv[2] == null || !AHEAD) run('today', now); if (AHEAD) run('+' + AHEAD + ' summers', L.league.teams);
const T = L.league.teams;
{ const F = [], w = []; for (let n = 0; n < 24; n++) play({ us: [Object.assign(five(T[n % 30])[n % 5], { isMe: true })], them: [five(T[(n + 7) % 30])[(n * 3) % 5]], street: { to: 11 }, mc: true }, n, F, w); check('the park', F, w, true); }
{ const F = [], w = []; for (let n = 0; n < 3; n++) { const us = five(T[n]); us[n].isMe = true; play({ us, them: five(T[n + 9]), mc: true }, n, F, w); } check('your own man', F, w, true); }

// strong men flex, and the same bump puts a light man down more often than a strong one, whoever it is
{ const m = new Match({ us: five(T[0]), them: five(T[1]), coach: Coach, qlen: 180, rnd: Math.random, onEvent() {} }), p = m.teams[0].p[0], d = m.teams[1].p[0], s = m.teams[0].s, N = 3000;
  const rate = (str, v, y) => { p.str = str; d.str = 65; p.x = s * 10; p.z = 1; p.vx = s * v; p.vz = 0; p.y = y; d.x = p.x + s * 0.3; d.z = p.z + 0.5; d.vx = d.vz = 0; return m._bumpOf(p, d).pf; };
  for (const [v, y] of [[1, 0.2], [3, 0.4], [5, 0.7], [7, 0.9]]) { let last = 1; for (let k = 35; k <= 99; k += 8) { const r = rate(k, v, y); assert(r < last, 'more strength, fewer falls'); last = r; } }
  assert(rate(90, 7, 0.9) > rate(90, 2, 0.3) + 0.25, 'momentum has to matter for a strong man too');
  const flex = str => { p.str = str; let k = 0; for (let i = 0; i < N; i++) if (/flex/.test(m._hypeOf(p))) k++; return k / N; }; const a = flex(50), b = flex(90); console.log('flexes after an and-one: light', pct(a, 1), 'strong', pct(b, 1)); assert(b > 0.7 && b > a + 0.25);
  const D0 = [1, -1].map(z => { p.str = 40; p.x = s * 10; p.z = 0; p.vx = s * 5; p.vz = 0; p.y = 0.5; d.x = p.x; d.z = z * 0.5; const K = m._bumpOf(p, d); return K.dir[1] * z; }); assert(D0.every(v => v > 0.9), 'bumped from the left he goes left, from the right he goes right'); }
console.log('Foul checks passed');   // (v135: contact nobody blew for is checked in tests/moves.js)
