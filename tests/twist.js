// v165 "X with a jetpack", no browser: node tests/twist.js [seed] [seasons]. On a new league and on generated ones years later: enough prospects get
// one and not everybody; what sets him apart is true of him and not of the pro; nobody hears the same thing twice; it goes with him to the pros word
// for word; an older save gets its own; and the league plays on exactly the same. About a minute.
'use strict';
const assert = require('node:assert/strict'), db = new Map();
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Co = require('../college.js'), X = Co._, Cm = require('../compare.js'), seed = +process.argv[2] || 65, YEARS = +process.argv[3] || 7;
const night = st => S.cmNight(st, { noSave: true, autoEnd: true }), BAD = /undefined|NaN|null|\[object|#|  /, PI = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 }, kinds = new Set(), pros = st => st.league.teams.flatMap(t => t.roster);
let st = S.cmNew({ seed }); night(st);
function look(tag) {
  const C = st.col; let said = 0;
  [[C.hs, 0, 'hs'], [C.pl, 1, 'col']].forEach(([L, i, m]) => {
    const top = L.filter(k => (i ? k.s2 : k.h) >= 7), on = L.filter(k => k.tw && k.tw[i]), n = {}; if (i && C.w < 12) return;
    const f = top.filter(k => k.tw && k.tw[i]).length / top.length; assert(f >= 0.15 && f <= 0.85, tag + ' ' + m + ': some of them, ' + f.toFixed(2));
    on.forEach(k => { const [id, kind, t] = k.tw[i]; said++; kinds.add(kind); n[id] = (n[id] || 0) + 1; assert(!BAD.test(t) && t.length < 80, t); assert.notEqual(id, k.id); if (k.tw[1 - i]) assert(k.tw[1 - i][0] !== id || k.tw[1 - i][1] !== kind, 'two different things'); });
    assert(Math.max(...Object.values(n)) <= 7, tag + ": one pro is not everybody, " + Math.max(...Object.values(n)) + " of " + on.length);
    // what is said today is true today: his own kind of player, and the pro does not have it
    Cm.fresh(); const P = Cm.pool(st), ix = new Map(P.L.map(e => [e.id, e])); L.filter(k => (i ? k.s2 : k.h) >= 7).slice(0, 60).forEach(k => Cm.twists(st, k, m).forEach(x => {
      const e = ix.get(x.e.id), a = X.dec(k.A), lk = X.decLook(k.lk), p = e.p; assert(Math.abs(PI[e.pos] - PI[k.p]) <= 2);
      if (x.id === 'tall') assert(lk.heightIn >= e.look.heightIn + 2.5); if (x.id === 'long') assert(lk.wingspanIn >= e.look.wingspanIn + 4); if (x.id === 'strong') assert(lk.weightLb >= e.look.weightLb + 24);
      if (x.id === 'shoot' && p.attrs) assert(p.attrs.three <= 76, e.name + ' already shoots, ' + p.attrs.three); if (x.id === 'jet' && p.attrs) assert(p.attrs.dunk <= 84, e.name + ' already flies'); if (x.id === 'shoot') assert(a.three >= 45, 'he can shoot, ' + a.three); }));
  });
  assert(said >= 30, tag + ': ' + said); console.log(tag + ': ' + said + ' twists');
}
look('night one');
for (let y = 0; y < YEARS; y++) {
  for (let i = 0; i < 90; i++) night(st); look('season ' + st.season);
  for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night(st);
  const was = new Map(st.col.pl.map(k => [k.id, JSON.stringify(k.tw)])); S.cmOffseason(st); const now = new Map(pros(st).map(p => [p.id, p])); let n = 0;
  st.fo.lastDraft.picks.forEach(d => { const p = now.get(d.pid); if (!p || !was.has(d.pid)) return; assert.equal(JSON.stringify(p.col.tw), was.get(d.pid), 'the same words as before the draft'); if (p.col.tw) n++; }); assert(n >= 12, 'drafted with one: ' + n);
  night(st); if (y === 2) st = JSON.parse(JSON.stringify(st));
}
assert(kinds.size >= 11, 'all kinds of them: ' + [...kinds]);
const gone = st.league.ret.filter(r => r.cmp && r.cmp.a); assert(gone.every(r => r.cmp.a.length === 15 && r.cmp.a.every(v => v > 0)), 'retired greats keep what they were good at');
// a save from before v165
const a = JSON.parse(JSON.stringify(st)), b = JSON.parse(JSON.stringify(st)); Co.tick(b); delete b.col.tw; b.col.pl.concat(b.col.hs).forEach(k => delete k.tw); pros(b).forEach(p => { if (p.col) delete p.col.tw; }); Co.tick(b);
assert(b.col.pl.concat(b.col.hs).filter(k => k.tw).length >= 60 && pros(b).filter(p => p.col && p.col.tw).length >= 15, 'an older save');
for (let i = 0; i < 25; i++) { night(a); night(b); } assert.equal(a.rng, b.rng); assert.equal(a.col.rng, b.col.rng); assert.deepEqual(a.league.teams.map(t => [t.w, t.l]), b.league.teams.map(t => [t.w, t.l]));
console.log('ok: ' + kinds.size + ' kinds, ' + gone.length + ' greats on file, ' + pros(st).filter(p => p.col && p.col.tw).length + ' pros with one, ' + Math.round(JSON.stringify(st.col.pl.concat(st.col.hs).map(k => k.tw || 0).concat(pros(st).map(p => p.col && p.col.tw || 0))).length / 1e3) + ' KB');
