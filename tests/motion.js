// v93 how everybody moves: node tests/motion.js [summers ahead] [games]. Whole computer games, watched every tick.
// Nobody walks through anybody, bodies stay out of each other, a man without the ball faces the way he is going when he
// covers ground, and the game still plays like basketball. Today's league and rosters from seasons ahead.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'), hy = Math.hypot, DT = 1 / 60;
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js');
const AHEAD = process.argv[2] != null ? +process.argv[2] : 5, GAMES = +process.argv[3] || 3, clone = x => JSON.parse(JSON.stringify(x));
const L = S.cmNew({ seed: 33 }), now = clone(L.league.teams);
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => clone(t.roster.find(p => p.pos === pos) || t.roster[i]));

function watch(name, teams) {
  const R = { min: 0, deep: 0, near: 0, thru: 0, m: 0, skate: 0, fga: 0, fgm: 0, tpa: 0, pts: 0 };
  for (let n = 0; n < GAMES; n++) {
    let seed = n * 977 + 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const M = new Match({ us: five(teams[(n * 5) % teams.length]), them: five(teams[(n * 5 + 3) % teams.length]), coach: Coach, qlen: 180, rnd, onEvent() {} });
    const pair = new Map(), at = new Map();
    for (let i = 0; i < 200000 && !M.done; i++) {
      M.tick(DT); if (M.phase !== 'live') continue; R.min += DT / 60;
      const A = M.all;
      for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) {
        const p = A[a], q = A[b], dx = q.x - p.x, dz = q.z - p.z, d = hy(dx, dz), k = a * 10 + b; if (Math.abs(p.y - q.y) > 1) continue;
        if (d < 0.5) R.near += DT; if (d < 0.35) R.deep += DT;
        let v = pair.get(k); if (d < 0.62) { if (!v || !v.in) pair.set(k, v = { in: 1, x: dx / d, z: dz / d, min: d }); v.min = Math.min(v.min, d); }
        else { if (v && v.in && (dx * v.x + dz * v.z) / d < -0.5 && v.min < 0.4) R.thru++; pair.set(k, null); }
      }
      A.forEach(p => {
        assert(isFinite(p.x + p.z + p.vx + p.vz), 'somebody left the world'); const o = at.get(p), sp = hy(p.vx, p.vz);
        if (o && M.ball.holder !== p && !p.act) { const go = hy(p.x - o[0], p.z - o[1]); if (go < 0.5) { R.m += go; if (sp > 2.7 && p.pose !== 'slide' && (p.fx * p.vx + p.fz * p.vz) / sp < 0.5) R.skate += go; } }
        at.set(p, [p.x, p.z]);
      });
    }
    assert(M.done, 'the game never finished'); M.result().players.forEach(p => { R.fga += p.line.fga; R.fgm += p.line.fgm; R.tpa += p.line.tpa; R.pts += p.line.pts; });
  }
  const r = { overlap: R.near / R.min, deep: R.deep / R.min, through: R.thru / R.min, skate: 100 * R.skate / R.m, fg: 100 * R.fgm / R.fga, threes: 100 * R.tpa / R.fga, pts: R.pts / (2 * GAMES) };
  console.log(name, Object.keys(r).map(k => k + ' ' + r[k].toFixed(2)).join(' | '));
  assert(r.overlap < 2.5, 'bodies inside each other ' + r.overlap.toFixed(1) + ' s a minute'); assert(r.deep < 0.4, 'one man standing in another');   // it was 13 and 5
  assert(r.through < 1, 'walked through each other ' + r.through.toFixed(1) + ' times a minute');   // it was 20
  assert(r.skate < 8, 'running one way, facing another: ' + r.skate.toFixed(0) + '% of the ground');
  assert(r.fg > 38 && r.fg < 62, 'FG ' + r.fg.toFixed(0) + '%'); assert(r.threes > 8 && r.threes < 66, 'threes ' + r.threes.toFixed(0) + '% of the shots');   // v118 it was 50 while one team's corner threes were counted as twos; a couple of short games swing 13 points around the usual 28 to 51
}
watch('today', now); watch(AHEAD + ' summers on', L.league.teams); console.log('OK');
