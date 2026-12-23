// Run with node tests/ovr-scale.js. The stretched top of the OVR scale (v76): the same ratings read higher past 85,
// everything that was tuned on the old numbers still works on them, and an older save converts without changing a rating.
'use strict';
const assert = require('node:assert/strict');
const S = require('../sim.js');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };

// the two scales
for (let b = 25; b <= 84; b++) assert.equal(S.ovrUp(b), b);
assert.deepEqual([85, 88, 90, 92, 93, 94].map(b => Math.min(99, Math.round(S.ovrUp(b)))), [85, 90, 93, 96, 97, 99]);
for (let b = 25; b <= 94; b++) assert.equal(Math.round(S.ovrDown(Math.round(S.ovrUp(b)))), b, 'round trip ' + b);
for (let o = 250; o < 990; o++) assert(S.ovrUp((o + 1) / 10) > S.ovrUp(o / 10));

// a generated league: nobody's ratings depend on the stretch, the best read 95+, team strength is on the base scale
let s = S.cmNew({ seed: 5, noSave: true });
const all = []; s.league.teams.forEach(t => t.roster.forEach(p => all.push(p)));
let top = 0, topBase = 0;
for (const p of all) {
  const b = S.ovrBase(p.attrs, p.pos);
  assert.equal(p.ovr, S.ovrFor(p.attrs, p.pos));
  assert(p.ovr >= b && (b >= 85 || p.ovr === b), p.name + ' ' + b + ' -> ' + p.ovr);
  assert(Math.abs(p.ovr - S.ovrUp(b)) <= 1.01);
  top = Math.max(top, p.ovr); topBase = Math.max(topBase, b);
}
assert(top >= 95 && top > topBase, 'the best player reads 95+ (' + topBase + ' -> ' + top + ')');
assert(all.filter(p => p.ovr >= 95).length <= 4, '95+ stays rare');
assert.equal(all.filter(p => S.ovrBase(p.attrs, p.pos) >= 90).length, all.filter(p => p.ovr >= 92).length);
for (const t of s.league.teams) assert(t.rating >= 50 && t.rating <= 95);

// the commissioner types the OVR everybody sees
for (const ovr of [72, 88, 95, 97, 99]) {
  const p = S.cmCreate(s, { pos: 'SF', ovr, age: 26, dest: 'fa' });
  assert.equal(p.ovr, ovr);
}
const kid = S.cmCreate(s, { pos: 'PG', ovr: 70, pot: 97, age: 19, dest: 'draft' });
assert(kid.ovr <= 72 && kid.pot >= 94, 'a 97 prospect keeps a star ceiling (' + kid.ovr + ' / ' + kid.pot + ')');

// a save from before the stretch: stored numbers are the old ones. Loading converts them, ratings untouched.
const snap = new Map(), stars = all.filter(p => S.ovrBase(p.attrs, p.pos) >= 88);
assert(stars.length >= 8);
s.league.teams.forEach(t => t.roster.forEach(p => { snap.set(p.id, JSON.stringify(p.attrs)); p.ovr = S.ovrBase(p.attrs, p.pos); if (p.pot) p.pot = Math.round(S.ovrDown(p.pot)); }));
kid.pot = 93; kid.ovr = S.ovrBase(kid.attrs, kid.pos);
s.league.ret = (s.league.ret || []).concat([{ id: 'pX', name: 'Old Star', ovr: 93, retired: 1 }]);
const ratings = s.league.teams.map(t => t.rating);
delete s.ovrModel;
S.save(s);
s = S.cmLoad();
assert.equal(s.ovrModel, S.OVR_MODEL);
s.league.teams.forEach(t => t.roster.forEach(p => {
  assert.equal(JSON.stringify(p.attrs), snap.get(p.id));
  assert.equal(p.ovr, S.ovrFor(p.attrs, p.pos));
  if (p.pot) assert(p.pot >= p.ovr);
}));
assert.deepEqual(s.league.teams.map(t => t.rating), ratings);
assert.equal(s.league.ret.find(r => r.id === 'pX').ovr, 97);
assert.equal(S.cmFind(s, kid.id).p.pot, 97);
S.save(s); s = S.cmLoad();   // loading twice converts once
assert.equal(s.league.ret.find(r => r.id === 'pX').ovr, 97);

// a season and a summer on the new scale: growth and decline still move on the base scale
for (let i = 0; i < 400 && s.phase !== 'offseason'; i++) S.cmNight(s, { noSave: true, autoEnd: true });
const before = new Map(); s.league.teams.forEach(t => t.roster.forEach(p => before.set(p.id, S.ovrBase(p.attrs, p.pos))));
S.cmOffseason(s);
s.league.teams.forEach(t => t.roster.forEach(p => {
  assert.equal(p.ovr, S.ovrFor(p.attrs, p.pos));
  const b0 = before.get(p.id), b1 = S.ovrBase(p.attrs, p.pos);
  if (b0 != null && p.age >= 30) assert(b1 - b0 <= 1 && b1 - b0 >= -6, p.name + ' ' + p.age + ': ' + b0 + ' -> ' + b1);
  if (p.pot) assert(p.pot >= p.ovr && p.pot <= 99);
}));
console.log('OVR scale passed');
