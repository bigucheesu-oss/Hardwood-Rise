// Run with node tests/ovr-scale.js. The OVR scale is the plain one again (v101 took the v76 stretch back out): OVR is
// the formula's own number, and a save written while the stretch was on converts back once, without changing a rating.
'use strict';
const assert = require('node:assert/strict');
const S = require('../sim.js');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const up = b => Math.max(25, Math.min(99, Math.round(b <= 84.5 ? b : 84.5 + (b - 84.5) * 1.5)));   // what v76 showed for a plain number
const each = (s, f) => s.league.teams.forEach(t => t.roster.forEach(f));

// a generated league: one scale, and the commissioner gets the number he types
let s = S.cmNew({ seed: 5, noSave: true });
assert.equal(s.ovrModel, S.OVR_MODEL);
each(s, p => assert.equal(p.ovr, S.ovrFor(p.attrs, p.pos)));
for (const ovr of [72, 88, 93, 97]) assert.equal(S.cmCreate(s, { pos: 'SF', ovr, age: 26, dest: 'fa' }).ovr, ovr);
const kid = S.cmCreate(s, { pos: 'PG', ovr: 70, pot: 93, age: 19, dest: 'draft' });
assert(kid.ovr <= 72 && kid.pot >= 91 && kid.pot <= 93, 'a 93 prospect is a 93 prospect (' + kid.ovr + ' / ' + kid.pot + ')');

// a save from the stretched scale: stored numbers are the stretched ones. Loading puts them back, ratings untouched.
const snap = new Map(), was = new Map(), pots = new Map();
each(s, p => { snap.set(p.id, JSON.stringify(p.attrs)); was.set(p.id, p.ovr); if (p.pot) pots.set(p.id, p.pot); });
assert([...was.values()].filter(o => o >= 88).length >= 8, 'the league has stars to convert');
const ratings = s.league.teams.map(t => t.rating), order = s.league.teams.map(t => t.roster.map(p => p.id).join());
each(s, p => { p.ovr = up(p.ovr); if (p.pot) p.pot = Math.max(p.ovr, up(p.pot)); });
const kidPot = kid.pot; kid.pot = up(kid.pot);
s.league.ret = (s.league.ret || []).concat([{ id: 'pX', name: 'Old Star', ovr: 97, retired: 1 }, { id: 'pY', name: 'Old Sub', ovr: 71, retired: 1 }]);
s.ovrModel = 2;
S.save(s);
s = S.cmLoad();
assert.equal(s.ovrModel, S.OVR_MODEL);
each(s, p => {
  assert.equal(JSON.stringify(p.attrs), snap.get(p.id));
  assert.equal(p.ovr, was.get(p.id), p.name);
  if (pots.has(p.id)) assert(p.pot >= p.ovr && Math.abs(p.pot - pots.get(p.id)) <= 1, p.name + ' pot ' + pots.get(p.id) + ' -> ' + p.pot);
});
assert.deepEqual(s.league.teams.map(t => t.rating), ratings);
assert.deepEqual(s.league.teams.map(t => t.roster.map(p => p.id).join()), order);
assert.equal(s.league.ret.find(r => r.id === 'pX').ovr, 93);
assert.equal(s.league.ret.find(r => r.id === 'pY').ovr, 71);
assert(Math.abs(S.cmFind(s, kid.id).p.pot - kidPot) <= 1);
S.save(s); s = S.cmLoad();   // loading twice converts once
assert.equal(s.league.ret.find(r => r.id === 'pX').ovr, 93);
each(s, p => assert.equal(p.ovr, was.get(p.id)));

// a save that never saw the stretch (no ovrModel) holds plain numbers already: nothing moves
s.league.ret.find(r => r.id === 'pX').ovr = 97; delete s.ovrModel;
S.save(s); s = S.cmLoad();
assert.equal(s.ovrModel, S.OVR_MODEL);
assert.equal(s.league.ret.find(r => r.id === 'pX').ovr, 97);
each(s, p => assert.equal(p.ovr, was.get(p.id)));

// a season and a summer after the conversion: the league carries on, every OVR is still the formula's number
for (let i = 0; i < 400 && s.phase !== 'offseason'; i++) S.cmNight(s, { noSave: true, autoEnd: true });
S.cmOffseason(s, { noSave: true });
let n = 0, top = 0;
each(s, p => { n++; top = Math.max(top, p.ovr); assert.equal(p.ovr, S.ovrFor(p.attrs, p.pos)); if (p.pot) assert(p.pot >= p.ovr); });
assert(n > 380 && top >= 88 && top <= 99);
console.log('ovr-scale: pass (top OVR after a season ' + top + ')');
