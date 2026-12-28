// v146 the scouting report stays with a drafted player, no browser: node tests/scout-report.js [seed] [seasons]. The words on his college
// page the day before the draft are the words on it as a rookie, years later and after a reload; older saves get theirs filled in; and
// none of it touches the league's dice. About half a minute.
'use strict';
const assert = require('node:assert/strict'), db = new Map();
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Co = require('../college.js'), St = require('../collegestory.js'), X = Co._, seed = +process.argv[2] || 46, YEARS = +process.argv[3] || 8;
const night = st => S.cmNight(st, { noSave: true, autoEnd: true }), BAD = /undefined|NaN|null|\[object|Infinity|\bOVR\b|\bPOT\b|  /, pros = st => st.league.teams.flatMap(t => t.roster).concat(st.fo.pool || [], st.col.ov || []);
const every = (st, tag) => { let n = 0; pros(st).forEach(p => { if (p.isMe || !p.col || p.col.pro || !p.col.L.length) return; n++; assert(p.col.rp && p.col.rp.length > 60 && !BAD.test(p.col.rp) && /\.$/.test(p.col.rp), tag + ' ' + p.name + ': ' + p.col.rp); assert.equal(St.person(st, p.id).col.rp, p.col.rp); }); assert(n > 350, tag + ' ' + n); return n; };
let st = S.cmNew({ seed }); night(st); every(st, 'a new league');
const kept = new Map(), left = new Set(); let drafted = 0, still = 0;
for (let y = 0; y < YEARS; y++) {
  for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night(st);
  const day = new Map(st.col.pl.map(k => [k.id, St.report(st, k)])); S.cmOffseason(st); const ix = new Map(pros(st).map(p => [p.id, p]));
  let n = 0; st.fo.lastDraft.picks.forEach(d => { const p = ix.get(d.pid); if (!p || !day.has(d.pid)) return; n++; assert.equal(p.col.rp, day.get(d.pid), 'the same words as before the draft'); kept.set(d.pid, p.col.rp); }); assert(n >= 30, 'picks out of college in season ' + st.season + ': ' + n); drafted += n;
  Object.keys(st.col.ar).forEach(id => { if (day.has(id)) { assert.equal(st.col.ar[id].c.rp, day.get(id), 'a college great who never turned pro'); left.add(id); } });
  every(st, 'season ' + st.season); if (y === 3) st = JSON.parse(JSON.stringify(st));
}
const now = new Map(pros(st).map(p => [p.id, p])); kept.forEach((t, id) => { const Q = St.person(st, id); if (Q) { assert.equal(Q.col.rp, t, 'years later too'); still++; } }); assert(still > drafted * 0.4);
// a save from before v146: everybody gets one, once, and the league plays on exactly the same
const a = JSON.parse(JSON.stringify(st)), b = JSON.parse(JSON.stringify(st)); delete b.col.rp; pros(b).forEach(p => { if (p.col) delete p.col.rp; }); Co.tick(b); every(b, 'an older save');
const t1 = pros(b).map(p => p.col && p.col.rp).join('|'); for (let i = 0; i < 30; i++) { night(a); night(b); } assert.equal(a.rng, b.rng); assert.equal(a.col.rng, b.col.rng); assert.deepEqual(a.league.teams.map(t => [t.w, t.l]), b.league.teams.map(t => [t.w, t.l])); const t2 = new Map(pros(b).map(p => [p.id, p.col && p.col.rp])); assert(t1.split('|').filter(t => [...t2.values()].includes(t)).length > 380, 'and it stays the same');
console.log('ok: ' + drafted + ' drafted players over ' + YEARS + ' seasons, ' + still + ' still on file with the same report, ' + left.size + ' college greats, save ' + Math.round(JSON.stringify(st).length / 1e3) + ' KB of which reports ' + Math.round(pros(st).reduce((s, p) => s + (p.col && p.col.rp || '').length, 0) / 1e3) + ' KB');
