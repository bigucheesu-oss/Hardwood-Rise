// v153 retired greats keep their college years, no browser: node tests/hall-college.js [seed] [seasons]. Everybody in the Hall of Fame has a college
// page for good, also in saves where the college game came after he retired; and it never touches the league's dice. About a minute.
'use strict';
const assert = require('node:assert/strict'), db = new Map();
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Co = require('../college.js'), St = require('../collegestory.js'), night = st => S.cmNight(st, { noSave: true, autoEnd: true });
let st = S.cmNew({ seed: +process.argv[2] || 53 }); const YEARS = +process.argv[3] || 12, was = {};
const hall = st => st.league.ret.filter(r => r.hof), BAD = /undefined|NaN|\[object|null/;
const check = (st, tag) => hall(st).forEach(r => { const Q = St.person(st, r.id); assert(Q && Q.col && Q.kind === 'old' && Q.pro, tag + ' ' + r.name); if (!Q.col.pro) { assert(Q.col.L.length >= 1 && Q.u >= 0, r.name); St.lines(Q.col).forEach(l => assert(l.gp > 0 && l.pts >= 0 && l.pts < 40, r.name)); assert(Q.col.L.every(l => l[0] <= r.out - (r.yrs || 0) + 1), r.name + ' was in college before the pros'); } const t = St.timeline(st, Q); assert(t.length && !BAD.test(JSON.stringify(t.map(x => x.t))), r.name); });
for (let y = 0; y < YEARS; y++) {
  for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night(st); S.cmOffseason(st); check(st, 'season ' + st.season);
  hall(st).forEach(r => { const c = JSON.stringify(st.col.ar[r.id].c); if (was[r.id]) assert.equal(c, was[r.id]); was[r.id] = c; });
}
assert(hall(st).length >= 5, 'a Hall of Fame');
// older saves: the archive never had them, with and without their ratings on file
const a = JSON.parse(JSON.stringify(st)), b = JSON.parse(JSON.stringify(st)); delete b.col.ho; delete b.col.dc; hall(b).forEach((r, i) => { delete b.col.ar[r.id]; if (i % 2) { delete r.attrs; delete r.cx; } });
Co.tick(a); Co.tick(b); check(b, 'an older save'); const again = JSON.stringify(b.col.ar); Co.tick(b); assert.equal(JSON.stringify(b.col.ar), again, 'written once');
for (let i = 0; i < 20; i++) { night(a); night(b); } assert.equal(a.rng, b.rng); assert.equal(a.col.rng, b.col.rng); assert.deepEqual(a.league.teams.map(t => [t.w, t.l]), b.league.teams.map(t => [t.w, t.l]));
const s = JSON.parse(JSON.stringify(b)); check(s, 'after a reload');
console.log('ok: ' + hall(st).length + ' Hall of Famers over ' + YEARS + ' seasons, all with their college years');
