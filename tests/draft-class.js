// v152 the draft book, no browser: node tests/draft-class.js [seed] [seasons]. Every draft class stays whole for years, one player to a
// pick, in a new league, after a reload and in an older save; and keeping it never touches the league's dice. About half a minute.
'use strict';
const assert = require('node:assert/strict'), db = new Map();
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Co = require('../college.js'), St = require('../collegestory.js'), X = Co._, seed = +process.argv[2] || 52, YEARS = +process.argv[3] || 10;
const night = st => S.cmNight(st, { noSave: true, autoEnd: true });
const check = (st, tag) => { let n = 0; Object.keys(st.col.dc).forEach(s => { const K = St.draftClass(st, +s), seen = new Set(); K.picks.forEach(x => { assert(x.pick >= 1 && x.pick <= 60 && !seen.has(x.pick), tag + ' two players at No. ' + x.pick + ' in ' + s); seen.add(x.pick); assert(x.name && x.pos && x.tid && x.u != null); }); n += K.picks.length; });
  X.everyPro(st, st.col).forEach(p => { const d = p.draft; if (!d || d.s == null || !p.col) return; const l = St.timeline(st, St.person(st, p.id)).filter(x => /^Drafted No|^Went undrafted/.test(x.t)); assert.equal(l.length, 1, p.name); if (d.pick) { assert.equal(l[0].cls, d.s, 'a way to his class'); assert.equal(St.draftClass(st, d.s).picks.find(x => x.id === p.id).pick, d.pick, 'the same pick on his page and in his class'); } }); return n; };
let st = S.cmNew({ seed }); night(st); check(st, 'a new league'); const first = Object.keys(st.col.dc).length, was = {}; assert(first >= 3);
for (let y = 0; y < YEARS; y++) {
  for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night(st);
  S.cmOffseason(st); const LD = st.fo.lastDraft, K = St.draftClass(st, LD.s); assert.deepEqual(K.picks.map(x => [x.pick, x.id]), LD.picks.map(d => [d.pick, d.pid])); assert(!K.part, 'a whole class'); was[LD.s] = LD.picks.map(d => d.pid + d.name).join();
  if (y === 3) { st = JSON.parse(JSON.stringify(st)); Co.tick(st); } check(st, 'season ' + st.season);
}
Object.keys(was).forEach(s => assert.equal(st.col.dc[s].map(e => e[1] + e[2]).join(), was[s], 'nobody drops out of an old class'));
const old = St.draftClass(st, +Object.keys(was).sort((a, b) => a - b)[0]), gone = old.picks.filter(x => !x.p); assert(gone.length && gone.some(x => x.end.length === 4), 'the ones who left, and how long they lasted');
// a save from before v152: what is still known goes in, once, and the league plays on exactly the same
const a = JSON.parse(JSON.stringify(st)), b = JSON.parse(JSON.stringify(st)); delete b.col.dc; Co.tick(b); check(b, 'an older save');
assert.equal(St.draftClass(b, st.fo.lastDraft.s).picks.length, st.fo.lastDraft.picks.length, 'the last draft is whole');
for (let i = 0; i < 30; i++) { night(a); night(b); } assert.equal(a.rng, b.rng); assert.equal(a.col.rng, b.col.rng); assert.deepEqual(a.league.teams.map(t => [t.w, t.l]), b.league.teams.map(t => [t.w, t.l]));
console.log('ok: ' + Object.keys(st.col.dc).length + ' classes on file after ' + YEARS + ' seasons, ' + gone.length + ' of the oldest one gone, older save recovers ' + Object.keys(b.col.dc).map(s => s + ':' + b.col.dc[s].length).join(' ') + ', book ' + Math.round(JSON.stringify(st.col.dc).length / 1e3) + ' KB');
