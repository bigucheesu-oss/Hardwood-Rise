// v145 who a college player plays like, no browser: node tests/compare.js [seed] [seasons]. Shine's example (the numbers, the size and
// the habits of a star, with far lower ratings, get that star), on a new league and on generated ones years later; what is kept out of
// high school and on draft night; retired greats; and that a comparison never changes the league. About half a minute.
'use strict';
const assert = require('node:assert/strict'), db = new Map();
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Co = require('../college.js'), X = Co._, Cm = require('../compare.js'), seed = +process.argv[2] || 45, YEARS = +process.argv[3] || 9;
const PI = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 }, night = st => S.cmNight(st, { noSave: true, autoEnd: true }), copy = o => JSON.parse(JSON.stringify(o));
const BAD = /undefined|NaN|null|\[object|Infinity|\bOVR\b|\bPOT\b|\boverall\b|  /;
let st = S.cmNew({ seed }), tot = [0, 0, 0], greats = 0; night(st);

function look(tag) {
  const C = st.col, was = JSON.stringify(st); Cm.fresh(); const P = Cm.pool(st); assert(P.L.length >= 200, tag + ': a pool, ' + P.L.length); assert.equal(new Set(P.L.map(e => e.id)).size, P.L.length, 'nobody twice');
  // the example: every star, as a sophomore with ratings 22 lower and somebody else's dice
  const base = C.pl.find(k => k.y === 2), ros = new Map(st.league.teams.flatMap(t => t.roster.map(p => [p.id, p])));
  let one = 0, three = 0, n = 0; P.L.filter(e => ros.has(e.id)).sort((a, b) => b.line.pts - a.line.pts).slice(0, 40).forEach(e => {
    const p = ros.get(e.id), A = {}; Co.KEYS.forEach(q => { A[q] = Math.max(20, p.attrs[q] - 22); }); const g = 25, l = e.line, s = new Array(20).fill(0);
    s[0] = g; s[2] = 33 * g; s[3] = l.pts * g; s[4] = l.reb * g; s[5] = l.ast * g; s[6] = l.stl * g; s[7] = l.blk * g;
    const lk = base.lk.slice(); lk[6] = p.look.heightIn; lk[7] = p.look.weightLb; lk[2] = p.look.wingspanIn;
    const k = Object.assign(Object.create(null), base, { id: 'twin' + e.id, p: p.pos, S: s, A: X.enc(A), lk, o: Math.max(30, p.ovr - 25) }), b = Cm.best(st, k, 'col', 3); n++; if (b[0].e.id === e.id) one++; if (b.some(x => x.e.id === e.id)) three++; });
  tot[0] += one; tot[1] += three; tot[2] += n;
  // everybody: one position apart at most, whole sentences, a spread of names, and close
  const pct = [], names = new Set(); C.pl.forEach((k, i) => ['col', 'hs'].forEach(m => { const b = Cm.best(st, k, m, 1)[0]; if (!b) { assert(m === 'col'); return; } assert(Math.abs(PI[b.e.pos] - PI[k.p]) <= 1); pct.push(b.pct); names.add(b.e.id); if (b.e.leg) greats++;
    if (i % 5 === 0) { assert(b.why.length, X.name(k)); b.why.concat(b.diff || 'He.').forEach(t => assert(!BAD.test(t) && /^[A-Z].*\.$/.test(t), t)); assert.equal(b.bars.length, 5); } }));
  pct.sort((a, b) => a - b); assert(pct[pct.length >> 1] >= 75, tag + ': usually close, ' + pct[pct.length >> 1]); assert(names.size >= 120, tag + ': ' + names.size + ' names');
  assert(C.mock.every(id => Cm.best(st, X.index(C)[id], null, 1).length === 1), 'everybody on the draft board has one'); C.hs.forEach(k => assert(Cm.best(st, k, 'hs', 1)[0]));
  assert(JSON.stringify(st) === was, tag + ': looking changes nothing');
  console.log(tag + ': pool ' + P.L.length + ' (' + P.L.filter(e => e.leg).length + ' greats), the star himself ' + one + '/' + n + ', in the top three ' + three + '/' + n + ', median match ' + pct[pct.length >> 1] + '%, ' + names.size + ' names');
}
look('night one');
for (let y = 0; y < YEARS; y++) {
  for (let i = 0; i < 45; i++) night(st); if (y === 0 || y === 3 || y === YEARS - 1) look('season ' + st.season);
  for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night(st);
  // out of high school it is settled once; on draft night the last one from college goes with him
  const had = new Map(st.col.pl.filter(k => k.cp).map(k => [k.id, k.cp.join()])), hs = new Set(st.col.hs.map(k => k.id));
  if (y === 1) { const all = q => { Co.tick(q); Cm.fresh(); return JSON.stringify(q.col.pl.concat(q.col.hs).map(k => [Cm.freeze(q, k, 'hs'), Cm.freeze(q, k, 'col')])); }, a = all(st); assert.equal(all(copy(st)), a, 'a reloaded save gets the same comparisons'); }
  S.cmOffseason(st);
  night(st); const C = st.col; C.pl.forEach(k => { if (had.has(k.id)) assert.equal(k.cp.join(), had.get(k.id)); if (hs.has(k.id) && k.y === 1) assert(k.cp && k.cp.length === 3 && k.cp[2] > 4, 'his comparison out of high school is kept'); });
  const now = new Map(st.league.teams.flatMap(t => t.roster.map(p => [p.id, p]))); let cc = 0; st.fo.lastDraft.picks.forEach(d => { const p = now.get(d.pid); if (p && p.col && p.col.cc) cc++; if (p && p.col && y > 3 && !p.col.pro && (p.col.ev || []).some(e => e[1] === 'C')) assert(p.col.cp, 'and follows him to the pros'); }); assert(cc >= 25, 'drafted players bring one, ' + cc);
}
assert(tot[0] / tot[2] >= 0.8 && tot[1] / tot[2] >= 0.95, 'the example holds: ' + tot);
const gone = st.league.ret.filter(r => (r.pts || 0) >= 5); { const on = gone.filter(r => r.cmp && r.cmp.l.length === 5 && r.cmp.h.length === Cm.STYLE.length); assert(on.length >= gone.length * 0.85, 'retired greats keep how they played, ' + on.length + ' of ' + gone.length); assert(gone.every(r => !r.hof || r.cmp || !(r.cx || []).some(x => x.r[0] >= 20 && x.r[2] / x.r[0] >= 14)), 'every Hall of Famer who had a real role (six rings on the bench can get a man in too)'); }; assert(greats > 0, 'and kids get compared to them');
console.log('ok: ' + tot.join('/') + ' stars found, ' + gone.length + ' retired greats, ' + greats + ' comparisons to them');
