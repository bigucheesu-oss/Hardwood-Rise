// v154: the draft board counts a great college season in full. node tests/full-season.js [seed] [seasons]
'use strict';
const assert = require('node:assert/strict'), db = new Map();
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Co = require('../college.js'), X = Co._, seed = +process.argv[2] || 21, YEARS = +process.argv[3] || 8;
const q = S.cmNew({ seed }); let c = Co.tick(q), over = 0;
for (let y = 0; y < YEARS; y++) {
  while (c.w < Co.STEPS) X.step(q, c); X.close(q, c);
  const fresh = f => { X.rt(c).stock = null; const v = f(); X.rt(c).stock = null; return v; };
  c.pl.forEach(k => { const f = X.form(c, k); if (!f) return; assert(f.v <= 5.3 && k.r <= 5, 'stars still stop at five'); assert(f.u >= f.v); if (f.u <= 5.3) assert.equal(f.u, f.v); });
  // everybody past the old limit: the same player with three more steals or two fewer points a game is worth more, or less
  c.pl.filter(k => k.S[0] >= 20 && X.form(c, k).u > 6 && !X.genOn(k)).forEach(k => {
    over++; const n = k.S[0], as = (i, d) => { const s = k.S.slice(); s[i] += d * n; s[15] += d * n; return fresh(() => X.scout(c, Object.assign(Object.create(null), k, { S: s })).v); }, v = fresh(() => X.scout(c, k).v);
    assert(as(6, 3) > v + 0.5, 'more steals count'); assert(as(3, -2) < v - 0.3, 'fewer points count');
  });
  const B = X.board(c), g = B.filter(X.genOn)[0]; if (g) assert.equal(B[0], g, 'the generational prospect is still first');
  const cls = Co.draftClass(q, 84); Co.drafted(q, cls.slice(0, 60).map((r, i) => ({ pid: r.id, pick: i + 1, round: i < 30 ? 1 : 2 }))); q.season++; Co.newYear(q); c = q.col;
}
assert(over > 5, 'seasons past the old limit happen'); console.log('ok: ' + over + ' seasons past the old limit over ' + YEARS + ' years');
