// Run with node tests/cutoff.js [seasons ahead]. Shine: "I'm playing ones with my teammate on the park and I'm running past him
// every play". A bot takes the check and goes round its man, over and over. Nobody may be beaten clean every time, whatever his
// Perimeter Defence, size or speed, and a better defender has to be beaten less. Clean: the shot goes up at the rim with him behind.
'use strict';
const assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Match = require('../match.js'), Coach = require('../coach.js'), DT = 1 / 60, HX = 12.4, AHEAD = +process.argv[2] || 0;
const L = S.cmNew({ seed: 5 }); for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const cp = o => JSON.parse(JSON.stringify(o)), teams = L.league.teams.map(t => t.roster.slice().sort((a, b) => b.ovr - a.ovr)), isG = p => /G|SF/.test(p.pos);
function drives(me, him, n, seed, o) {
  let end = null; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = new Match({ us: [Object.assign(cp(me), { isMe: true })], them: [cp(him)], coach: Coach, qlen: 180, mc: true, street: { to: 99999, first: 0, only: 0 }, rnd, onEvent(t) { if (/^(score|miss|block|foul|violation)$/.test(t)) end = t; } }), u = m.me, d = m.teams[1].p[0], s = m.teams[0].s;
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < 2400 && !(m.phase === 'live' && m.ball.st === 'held' && m.ball.holder === u && !u.act); i++) m.tick(DT);
    for (let i = 0; i < 10 + rnd() * 30; i++) m.tick(DT);
    end = null; m.pad('down', 0, 0); m.tick(DT); o.n++; let shot = false; const side = k % 2 ? 1 : -1, wide = k % 4 > 1;
    for (let t = 0; t < 9 && !end; t += DT) {
      if (m.ball.holder === u && !u.act) {
        const B = m._basis(), hx = s * HX - u.x, hz = -u.z, dh = Math.hypot(hx, hz) || 1, a = side * (wide ? (t < 0.7 ? 1.25 : 0) : t < 0.4 ? 0.95 : 0), c = Math.cos(a), q = Math.sin(a), x = (hx * c - hz * q) / dh, z = (hx * q + hz * c) / dh;
        m.pad('move', 1.25 * (x * B.rx + z * B.rz), 1.25 * (x * B.fx + z * B.fz));
      } else if (m.ball.holder === d) end = 'strip';
      m.tick(DT);
      if (m.ball.shot && m.ball.shot.by === u && !shot) { shot = true; const mine = Math.hypot(s * HX - u.x, u.z), his = Math.hypot(s * HX - d.x, d.z); if (mine < 3.2 && (Math.hypot(u.x - d.x, u.z - d.z) > 1.5 || his > mine + 0.5)) o.clean++; }
    }
    m.pad('up', 0, 0); for (let i = 0; i < 30; i++) m.tick(DT);
  }
}
const pc = o => Math.round(100 * o.clean / o.n), out = {};
// the same man with a different rating
const G = teams.flat().filter(isG).sort((a, b) => b.ovr - a.ovr);
const at = [40, 55, 70, 90].map(v => { const o = { n: 0, clean: 0 }; for (let i = 0; i < 8; i++) { const me = G[4 + i * 6], him = cp(me); him.attrs.perD = v; drives(me, him, 24, 11 + i, o); } return out['P DEF ' + v] = pc(o); });
// real teammates, by position
const by = ['PG', 'SG', 'SF', 'PF', 'C'].map(pos => { const o = { n: 0, clean: 0 }; for (let i = 0; i < 12; i++) { const T = teams[(i * 3) % teams.length], me = T.filter(isG)[i % 2], him = T.find(p => p.pos === pos && p !== me); if (him) drives(me, him, 12, 31 + i, o); } return out[pos] = pc(o); });
console.log(`beaten clean, % of drives, ${AHEAD} seasons ahead`, JSON.stringify(out));
assert(at[0] < 80 && at[0] > 30, 'a 40 is beaten a lot, not every time'); assert(at[0] > at[2] + 15 && at[1] > at[3] + 15, 'Perimeter Defence has to matter'); assert(at[3] < 20);
by.forEach((v, i) => assert(v < 70, 'position ' + i + ' is run past ' + v + '% of the time'));
