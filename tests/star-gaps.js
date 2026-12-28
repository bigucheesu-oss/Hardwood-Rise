// v151 a few stars keep a real weakness: node tests/star-gaps.js [summers ahead] [leagues]. Generated leagues years down the road. Among everybody rated
// 84 and up (by ratings) some can't defend and some can't shoot, most are complete, and one who can't defend plays and scores like the star he is.
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
if (process.argv[2] === 'league') {
  const S = require('../sim.js'), st = S.cmNew({ seed: +process.argv[3], noSave: true }), out = [], until = stop => { for (let g = 0; g < 400 && !stop(); g++) S.cmNight(st, { noSave: true, autoEnd: true }); };
  for (let y = 0; y < +process.argv[4] + 3; y++) {
    until(() => st.phase !== 'regular');
    if (y >= +process.argv[4]) st.league.teams.forEach(t => t.roster.forEach(p => { const a = S.seasonAvg(st, p); if (S.skill(p) >= 84 && a && a.g >= 40) out.push({ j: S.jobsOf(p.attrs), s: S.skill(p), o: p.ovr, pts: a.pts, min: a.min }); }));
    until(() => st.phase === 'offseason'); S.cmOffseason(st);
  }
  process.stdout.write(JSON.stringify(out) + '\n', () => process.exit(0));
} else (async () => {
  const AHEAD = +process.argv[2] || 9, N = +process.argv[3] || 4;
  const A = (await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => { const c = spawn(process.execPath, [__filename, 'league', 23 + i * 19, AHEAD], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', d => { t += d; }); c.on('close', x => x ? no(new Error('league ' + i)) : ok(JSON.parse(t.trim().split('\n').pop()))); })))).flat();
  const noD = A.filter(x => Math.max(x.j[3], x.j[4]) < 67), noShot = A.filter(x => x.j[1] < 62), full = A.filter(x => !noD.includes(x) && !noShot.includes(x)), n = N * 3;
  console.log(`${AHEAD} summers ahead, ${n} seasons, stars 84+: ${(A.length / n).toFixed(1)} a season, can't defend ${(noD.length / n).toFixed(1)}, can't shoot ${(noShot.length / n).toFixed(1)}; can't defend ${mean(noD.map(x => x.pts)).toFixed(1)} points in ${mean(noD.map(x => x.min)).toFixed(0)} minutes, the complete ones ${mean(full.map(x => x.pts)).toFixed(1)} in ${mean(full.map(x => x.min)).toFixed(0)}`);
  assert(noD.length / n >= 0.8, 'nobody who can\'t defend'); assert(noShot.length / n >= 0.8, 'nobody who can\'t shoot'); assert(full.length > A.length * 0.6, 'most stars are complete');
  assert(mean(noD.map(x => x.pts)) > mean(full.map(x => x.pts)) - 2 && mean(noD.map(x => x.min)) > mean(full.map(x => x.min)) - 3, 'he is held back');
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
