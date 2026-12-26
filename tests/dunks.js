// v113 the pass and dunk ratings you can see: node tests/dunks.js [summers ahead] [games]. Generated players, today and seasons on.
//   1. the same pass by the same man, his Pass rating walked up the scale: a better passer gets it there quicker, every step of the way
//   2. the same run at an open rim, his Dunk rating walked up: he goes up from further out, never from past his range, and gets there
//   3. whole computer games: takeoffs follow the rating, every kind of dunk ends at the rim, and the game still looks like basketball
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'), hy = Math.hypot, DT = 1 / 60;
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js'), HX = Match.HX;
const AHEAD = process.argv[2] != null ? +process.argv[2] : 5, GAMES = +process.argv[3] || 12, clone = x => JSON.parse(JSON.stringify(x));
const L = S.cmNew({ seed: 23 }), now = clone(L.league.teams);
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => clone(t.roster.find(p => p.pos === pos) || t.roster[i]));
const rng = n => { let s = n * 977 + 19; return () => (s = (s * 16807) % 2147483647) / 2147483647; }, avg = a => a.reduce((t, x) => t + x, 0) / a.length;
const mk = (teams, n, ev) => new Match({ us: five(teams[(n * 5) % teams.length]), them: five(teams[(n * 5 + 3) % teams.length]), coach: Coach, qlen: 150, rnd: rng(n), onEvent: ev || (() => {}) });
const live = M => { for (let i = 0; i < 6000 && !(M.phase === 'live' && M.ball.holder && M.off); i++) M.tick(DT); return M; };

function passes(teams) {
  const out = [];
  for (const r of [45, 60, 75, 90, 99]) {
    const t = [];
    for (let n = 0; n < 6; n++) {
      const M = live(mk(teams, n)), a = M.ball.holder, T = M.teams[a.team], b = T.p.find(p => p !== a); M._opp(a).p.forEach(d => { d.x = -T.s * 10; d.z = 7; });
      a.a = Object.assign({}, a.a, { pass: r }); b.vx = b.vz = 0; b.x = a.x; b.z = a.z > 0 ? a.z - 7 : a.z + 7; M._passTo(a, b, 'pass'); t.push(M.ball.pass.T);
    }
    out.push(avg(t));
  }
  for (let i = 1; i < out.length; i++) assert(out[i] < out[i - 1] * 0.95, 'a better passer has to throw it harder: ' + out);
  return out.map(t => (7 / t).toFixed(1) + ' m/s').join(', ');
}
function runway(teams) {
  const out = [];
  for (const r of [60, 70, 80, 90, 99]) {
    const from = []; let ends = [];
    for (let n = 0; n < 8; n++) {
      let up = null; const M = live(mk(teams, n, (t, o) => { if (t === 'takeoff') up = o; })), p = M.ball.holder, T = M.teams[p.team], hx = T.s * HX;
      p.a = Object.assign({}, p.a, { dunk: r }); p.canDunk = true; p.hIn = 79; p.act = p.ai = p.post = null; M.all.forEach(q => { if (q !== p) { q.act = null; q.x = -T.s * 9; q.z = q.i * 1.5 - 3; } });
      p.x = hx - T.s * 7; p.z = 1; p.vx = T.s * 6.2; p.vz = 0; p.drive = { t: 0.3 }; const far = M._dunkFrom(p, 6.2);
      p.drive = null; M._shoot(p, M._shotEV(p, 0, 'dunk'), 'dunk'); const A = p.act; A.user = false;
      for (let i = 0; i < 200 && !A.rel; i++) M.tick(DT);
      assert(up && up.d <= far + 0.45, 'went up from past his range ' + (up && up.d) + ' ' + far); from.push(up.d); ends.push(hy(p.x - hx, p.z));
    }
    assert(Math.max(...ends) < 1.05, 'came up short from out there ' + ends); out.push(Math.max(...from));
  }
  for (let i = 1; i < out.length; i++) assert(out[i] > out[i - 1], 'a better dunker goes up from further out: ' + out);
  assert(out[0] < 2.6 && out[4] > 3.9, 'a 60 is close in, a 99 is at the free throw line: ' + out);
  return out.map(d => d.toFixed(2) + ' m').join(', ');
}
function games(name, teams) {
  const bad = [], kinds = {}, by = {}, T = { fga: 0, fgm: 0, pts: 0, tov: 0 }; let dunks = 0, made = 0, posters = 0;
  for (let n = 0; n < GAMES; n++) {
    const jump = new Map(); let M; M = mk(teams, n, (t, o) => {
      if (t === 'takeoff') jump.set(o.who + o.team, o);
      if (t === 'poster') posters++;
      if (t === 'release' && o.kind === 'dunk') { const u = jump.get(o.who + o.team); dunks++; if (o.make) made++; kinds[o.fin] = (kinds[o.fin] || 0) + 1; if (o.d > 1.6) bad.push(o.fin + ' let go ' + o.d.toFixed(2) + ' m out'); if (u) { const p = M.teams[o.team].p.find(q => q.name === o.who || (o.me && q.isMe)); if (p) { if (u.d > M._dunkFrom(p) + 0.5) bad.push('up from ' + u.d.toFixed(2) + ' with a ' + p.a.dunk); const k = p.a.dunk >= 85 ? 'hi' : p.a.dunk < 75 ? 'lo' : 'mid'; (by[k] = by[k] || []).push(u.d); } } }
    });
    for (let i = 0; i < 200000 && !M.done; i++) M.tick(DT); assert(M.done, 'the game never finished');
    M.all.forEach(p => { for (const k in T) T[k] += p.line[k]; });
  }
  const top = a => { a = (a || [0]).slice().sort((x, y) => y - x); return avg(a.slice(0, Math.max(1, Math.ceil(a.length / 4)))); }, fg = T.fgm / T.fga;
  console.log(name, 'a team:', (T.pts / GAMES / 2).toFixed(1), 'points,', (fg * 100).toFixed(0) + '%,', (T.tov / GAMES / 2).toFixed(1), 'turnovers | dunks a game', (dunks / GAMES).toFixed(1), (made / dunks * 100).toFixed(0) + '%', 'posters', (posters / GAMES).toFixed(1), '| furthest quarter of takeoffs', ['lo', 'mid', 'hi'].map(k => k + ' ' + top(by[k]).toFixed(2)).join(', '), '|', Object.keys(kinds).sort((a, b) => kinds[b] - kinds[a]).map(k => k + ' ' + kinds[k]).join(' '));
  if (bad.length) console.log('  odd ones:', bad.join(', ')); assert(bad.length <= dunks * 0.03, 'dunks from where nobody can dunk');   // (stood up in the air by a body now and then)
  assert(fg > 0.42 && fg < 0.6 && T.tov / GAMES / 2 < 5, 'it stopped being basketball'); assert(made / dunks > 0.55 && Object.keys(kinds).length >= 6, 'the same dunk every time');
}
[['today', now]].concat(AHEAD ? [['+' + AHEAD + ' summers', L.league.teams]] : []).forEach(([name, teams]) => {
  console.log(name, '| 7 m pass at 45, 60, 75, 90, 99:', passes(teams), '| takeoff at 60, 70, 80, 90, 99:', runway(teams)); games(name, teams);
});
console.log('Dunk and pass checks passed');
