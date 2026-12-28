// v156 modern forwards: node tests/forwards.js [college years] [worlds]. Classes nobody has seen yet. Among the best small and power forward prospects there are
// ones who score, handle, pass and shoot threes, there are still classic power forwards, and the other positions keep their game.
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), mean = (a, f) => a.reduce((x, y) => x + f(y), 0) / Math.max(1, a.length), pct = (a, f) => 100 * a.filter(f).length / Math.max(1, a.length);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
if (process.argv[2] === 'world') {
  const S = require('../sim.js'), Co = require('../college.js'), T = require('../tools.js'), X = Co._, q = S.cmNew({ seed: +process.argv[3], noSave: true }), out = []; let c = Co.tick(q);
  for (let y = 0; y < +process.argv[4]; y++) {
    while (c.w < Co.STEPS) X.step(q, c); X.close(q, c); X.rt(c).stock = null;
    if (y >= 4) X.board(c).slice(0, 30).forEach((k, i) => {   // by then everybody in school came out of the new classes
      const s = k.S, g = s[0]; if (g < 10) return; const peak = X.dec(k.K);
      out.push({ i, p: k.p, o: k.o, T: k.T, pts: s[3] / g, reb: s[4] / g, ast: s[5] / g, tpa: s[12] / g, big: T.big({ attrs: peak, pos: k.p, look: X.decLook(k.lk) }), dr: peak.dribble - k.T, th: peak.three - k.T });
    });
    const cls = Co.draftClass(q, 84); Co.drafted(q, cls.slice(0, 60).map((r, i) => ({ pid: r.id, pick: i + 1, round: i < 30 ? 1 : 2 }))); q.season++; Co.newYear(q); c = q.col;
  }
  process.stdout.write(JSON.stringify(out) + '\n', () => process.exit(0));
} else (async () => {
  const Y = +process.argv[2] || 14, N = +process.argv[3] || 4;
  const A = (await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => { const c = spawn(process.execPath, [__filename, 'world', 21 + i * 24, Y], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', d => { t += d; }); c.on('close', x => x ? no(new Error('world ' + i)) : ok(JSON.parse(t.trim().split('\n').pop()))); })))).flat();
  const by = {}; ['PG', 'SG', 'SF', 'PF', 'C'].forEach(p => { const a = by[p] = A.filter(x => x.p === p); console.log(`${p} ${(a.length / N / (Y - 4)).toFixed(1)} a year in the top 30: ${['pts', 'reb', 'ast', 'tpa'].map(k => mean(a, x => x[k]).toFixed(1) + ' ' + k).join(', ')}, 20+ points ${pct(a, x => x.pts >= 20).toFixed(0)}%, 4+ assists ${pct(a, x => x.ast >= 4).toFixed(0)}%, 4+ threes ${pct(a, x => x.tpa >= 4).toFixed(0)}%`); });
  const F = by.SF.concat(by.PF), top = F.filter(x => x.i < 5), star = by.PF.filter(x => x.T >= 80);
  console.log(`forwards in the top five: ${mean(top, x => x.pts).toFixed(1)} points, ${mean(top, x => x.ast).toFixed(1)} assists; power forwards with a star's ceiling who play in the paint: ${pct(star, x => x.big).toFixed(0)}%`);
  assert(mean(top, x => x.pts) >= 19.5, 'the best forwards score'); assert(pct(top, x => x.pts >= 20) >= 45, '20 a game is normal for the best of them');
  assert(pct(by.PF, x => x.tpa >= 4) >= 35, 'power forwards shoot threes'); assert(pct(by.PF, x => x.ast >= 4) >= 5 && pct(by.SF, x => x.ast >= 4) >= 12, 'some run the offense');
  assert(pct(star, x => x.big) >= 25 && pct(star, x => x.big) <= 75, 'some classic power forwards, not all'); assert(mean(by.PF, x => x.reb) >= 6.5, 'power forwards still rebound');
  assert(mean(by.PG, x => x.ast) >= 5 && pct(by.C, x => x.tpa >= 4) < 15, 'guards and centers keep their game');
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
