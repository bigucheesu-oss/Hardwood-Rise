// The regression age in commissioner mode (v88): what it says is what happens, nobody loses a point before it, the commissioner's own number wins, and the
// spread is the one every league has. Whole leagues simmed for years, so most of these players are generated along the way.
// node tests/decline-age.js [seasons] [seed]
'use strict';
const assert = require('node:assert/strict'), db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), seasons = +process.argv[2] || 12, st = S.cmNew({ seed: +process.argv[3] || 77 });
const all = () => S.cmList(st), age = p => S.declineAge(st, p), said = new Map(), started = {}, drop = { before: [], after: [] }; let kept = 0, moved = 0, held = 0, fell1 = 0;
assert.equal(S.declineAge(S.newCareer({ name: 'Me', noSave: true, seed: 3 }), all()[0].p), null);   // a career keeps it hidden
// what the editor does
{ const p = all().find(x => x.p.age < 26).p, a0 = age(p); assert(!a0.set && a0.at >= 32 && a0.at <= 36); S.cmEdit(st, p.id, { declAge: 29 }); assert.deepEqual([age(p).at, age(p).set, age(p).auto], [29, true, a0.at]);
  S.cmEdit(st, p.id, { declAge: null }); assert.deepEqual(age(p), a0); S.cmEdit(st, p.id, { declAge: 90 }); assert.equal(age(p).at, 45); S.cmEdit(st, p.id, { declAge: null });
  const o = all().find(x => x.p.age >= 37); if (o) { assert(age(o.p).on); S.cmEdit(st, o.p.id, { age: 24 }); assert(!age(o.p).on, 'young again'); }
  const n = S.cmCreate(st, { name: 'Set Early', age: 23, ovr: 80, pos: 'SG', dest: st.league.teams[0].id, declAge: 24 }); assert.equal(age(n).at, 24); }
// a few players the commissioner decides about: prime until 40, and over at 25
const roster = all().filter(x => x.where === 'team'), late = roster.filter(x => x.p.age >= 29 && x.p.age <= 31).slice(0, 25).map(x => x.p), early = roster.filter(x => x.p.age <= 23).slice(0, 25).map(x => x.p);
late.forEach(p => S.cmEdit(st, p.id, { declAge: 40 })); early.forEach(p => S.cmEdit(st, p.id, { declAge: 25 })); const lateO = late.map(p => p.ovr), at24 = new Map(), at28 = new Map(); let seen40 = 0;
for (let y = 0; y < seasons; y++) {
  all().forEach(({ p }) => { const a = age(p); assert(a.at >= 20 && a.at <= 45); said.set(p.id, { a, c: p.traits && p.traits.compassion, age: p.age, o: p.ovr }); });
  let g = 0; while (st.phase !== 'offseason' && g++ < 400) S.cmNight(st, { noSave: true, autoEnd: true });
  const pre = new Map(all().map(({ p }) => [p.id, p.ovr])); S.cmOffseason(st);
  all().forEach(({ p, where }) => {
    const w = said.get(p.id); if (!w || where !== 'team') return; const a = age(p);
    if (p.age === w.age + 1 && pre.has(p.id) && p.age >= 30) (a.on && p.age > a.at ? drop.after : a.on ? [] : drop.before).push(p.ovr - pre.get(p.id));
    if (!a.on && pre.has(p.id)) { held++; if (p.ovr < pre.get(p.id)) { fell1++; if (fell1 < 6) console.log('FELL', p.name, p.age, pre.get(p.id), '->', p.ovr, JSON.stringify(a)); } }
    if (w.a.set) { assert(a.set && a.at === w.a.at); return; }
    if (a.at === w.a.at) kept++; else { moved++; assert((p.traits && p.traits.compassion) !== w.c || !w.a.on, p.name + ' changed for no reason'); }
    if (w.a.on) assert(a.on && a.at === w.a.at, 'a decline that started stays started');
    if (a.on && !w.a.on) started[a.at] = (started[a.at] || 0) + 1;
  });
  late.forEach(p => { const h = S.cmFind(st, p.id); if (h && p.age <= 39) assert(!age(p).on); if (h && p.age === 41) seen40++; });
  early.forEach(p => { if (p.age === 24) at24.set(p.id, p.ovr); if (p.age === 28) at28.set(p.id, p.ovr); });
  assert.deepEqual(S.cmLoad() && age(all()[0].p), age(all()[0].p));
}
const avg = a => a.reduce((x, y) => x + y, 0) / a.length, n = Object.values(started).reduce((x, y) => x + y, 0), fell = [...at28].filter(([k]) => at24.has(k)).map(([k, v]) => v - at24.get(k));
console.log('declines started at', Object.keys(started).map(k => k + ': ' + Math.round(started[k] / n * 100) + '%').join(', '), 'of', n);
console.log('a year before it', avg(drop.before).toFixed(2), 'a year after it', avg(drop.after).toFixed(2), '| what the card said held', (kept / (kept + moved) * 100).toFixed(1) + '%', '| set to 25: OVR from 24 to 28', avg(fell).toFixed(1), '| set to 40, still playing at 41:', seen40, 'of', late.length);
assert(Object.keys(started).every(k => k >= 32 && k <= 36)); assert(started[32] > started[36]); assert(avg(drop.before) >= 0 && avg(drop.after) < -2);
console.log('summers before the regression age', held, 'lost a point in', fell1); assert.equal(fell1, 0); assert(kept / (kept + moved) > 0.9); assert(avg(fell) < -4);
if (seasons >= 12) assert(seen40 > 0);
console.log('ALL GOOD');
