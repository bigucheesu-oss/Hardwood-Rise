// v118 the NBA floor: node tests/court.js [summers ahead] [games]. The engine's floor is 94 x 50 ft with everything on it where
// the rule book has it, a corner three is a three at both ends, the contest and the moments use the same rim, nobody plays off
// the floor, and whole games on it (today's rosters or the ones seasons ahead) still look like basketball.
'use strict';
const path = require('path'), fs = require('fs'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js'), C = Match.COURT, ft = (f, i) => (f * 12 + (i || 0)) * 0.0254;
const AHEAD = process.argv[2] != null ? +process.argv[2] : 5, GAMES = +process.argv[3] || 4, near = (a, b, m) => assert(Math.abs(a - b) < 0.011, m + ' ' + a + ' is not ' + b.toFixed(3));
near(C.BASE * 2, ft(94), 'length'); near(C.SIDE * 2, ft(50), 'width'); near(C.BASE - C.HX, ft(5, 3), 'rim to baseline'); near(C.R3, ft(23, 9), 'the three'); near(C.C3Z, ft(22), 'the corner three');
near(C.HX - C.FTD, C.BASE - ft(19), 'the free throw line'); near(C.LANE_L, ft(19), 'lane length'); near(C.LANE_W * 2, ft(16), 'lane width');
['contest', 'moments', 'scene', 'tutorial', 'tutorial-liga', 'tutorial-chosen'].forEach(f => { const m = /var HX = ([\d.]+)/.exec(fs.readFileSync(root + '/' + f + '.js', 'utf8')); assert(m && +m[1] === C.HX, f + '.js has another rim'); });
const L = S.cmNew({ seed: 33 }); for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const T = L.league.teams, five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((k, i) => JSON.parse(JSON.stringify(t.roster.find(p => p.pos === k) || t.roster[i]))), R = [0, 1].map(() => ({ fga: 0, tpa: 0, c3: 0 })); let pts = 0;
for (let n = 0; n < GAMES; n++) {
  let s = n * 977 + 11, m; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  m = new Match({ us: five(T[(n * 5) % T.length]), them: five(T[(n * 5 + 3) % T.length]), coach: Coach, qlen: 360, rnd, onEvent(t, e) { if (t !== 'release') return; const p = m.ball.shot && m.ball.shot.by, r = R[e.team]; r.fga++; if (e.three) r.tpa++; if (p && e.d > 6.75 && e.d < 7.18 && e.three) r.c3++; } });
  if (!n) m.teams.forEach(t => { const p = t.p[0], at = (x, z) => { p.x = t.s * x; p.z = z; return m._shotEV(p, 0).three; }; const o = [p.x, p.z]; [1, -1].forEach(z => { assert(at(C.HX - 0.9, z * 7), 'no corner three for team ' + t.t); assert(!at(C.HX - 0.9, z * 6.5), 'a long two in the corner counted three'); }); assert(at(C.HX - 7.3, 0) && !at(C.HX - 7, 0)); p.x = o[0]; p.z = o[1]; });
  for (let i = 0; i < 60 * 60 * 60 && !m.done; i++) { m.tick(1 / 60); if (m.phase === 'live') m.all.forEach(p => assert(p.oob || Math.abs(p.x) <= C.BASE && Math.abs(p.z) <= C.SIDE, p.name + ' is off the floor')); }
  assert(m.done, 'a game never ended'); pts += m.score[0] + m.score[1];
}
console.log('points a side a half', (pts / GAMES / 2).toFixed(1), JSON.stringify(R)); R.forEach(r => { assert(r.c3 > 0, 'nobody took a corner three'); assert(r.tpa / r.fga > 0.1 && r.tpa / r.fga < 0.6); }); assert(pts / GAMES / 2 > 35 && pts / GAMES / 2 < 90); // v121 the drawn man and the engine's man are the same height: 1.98 m is 64 px, hair takes the top 4
{ const fs = require('fs'), rd = f => fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8'), n = +/const HPX = (\d+)/.exec(rd('sprites.js'))[1], e = +/function tall\(p\) \{ return \(\(p\.hIn \|\| 78\) - (\d+)\) \* PXM/.exec(rd('match.js'))[1];
  require('assert').equal(n, e, 'sprites.js HPX and match.js tall()'); for (let h = 69; h <= 87; h++) require('assert')(Math.abs((h - n - 4) * 1.98 / 64 / 0.0254 - h) < 2.1, h + ' in is drawn at his height'); }
console.log('court ok,', AHEAD, 'summers ahead');
