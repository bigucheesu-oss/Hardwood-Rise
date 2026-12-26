// v107 Athleticism, IQ and Build, no browser: node tests/tools.js [seed] [summers]. The traits exist on everybody, old saves included, never draw
// from the league's dice, and do what tools.js says: athletes end up well above their projection and keep gaining until they decline, smart
// players get there years sooner (v108: those two are the big ones, the rest is small), and the league as a whole stays the size it was. All on generated players.
'use strict';
const assert = require('node:assert/strict'), db = new Map(); global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Co = require('../college.js'), T = require('../tools.js'), X = Co._, seed = +process.argv[2] || 11, YEARS = +process.argv[3] || 9;
const near = (a, lo, hi, m) => assert(a >= lo && a <= hi, `${m}: ${a} is not in ${lo}..${hi}`), mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), copy = o => JSON.parse(JSON.stringify(o));
const night = st => S.cmNight(st, { noSave: true, autoEnd: true }), sp = a => Math.sqrt(mean(a.map(x => (x - mean(a)) ** 2)));
// every rating is run by exactly one trait
assert.equal(new Set(Object.values(T.RUNS).flat()).size, 13); assert.equal(Object.values(T.RUNS).flat().length, 13);
const st = S.cmNew({ seed, noSave: true }), all = () => st.league.teams.flatMap(t => t.roster); night(st);
all().forEach(p => { near(p.ath, 25, 99, 'ath'); near(p.iq, 25, 99, 'iq'); }); st.col.pl.concat(st.col.hs).forEach(k => { near(k.ath, 25, 99, 'kid ath'); near(k.iq, 25, 99, 'kid iq'); });
// a save from before: the same people, given their traits once, without touching the dice
{ const o = copy(st), r0 = o.rng, c0 = o.col.rng, strip = p => { delete p.ath; delete p.iq; }; o.league.teams.forEach(t => t.roster.forEach(strip)); o.fo.pool.forEach(strip); o.col.pl = o.col.pl.map(a => a.slice(0, 47)); o.col.hs = o.col.hs.map(a => a.slice(0, 47));
  db.set('hardwood-rise-commish-test', JSON.stringify(o)); S.cmNew({ seed: 1 }); const key = [...db.keys()].find(k => /comm|cm/i.test(k) && k !== 'hardwood-rise-commish-test'); db.set(key, JSON.stringify(o)); const q = S.cmLoad(); assert(q, 'an old save loads');
  assert.equal(q.rng, r0); q.league.teams.forEach(t => t.roster.forEach(p => assert(p.ath >= 25 && p.iq >= 25))); Co.ensure(q); assert.equal(q.col.rng, c0); q.col.pl.forEach(k => assert(k.ath >= 25 && k.iq >= 25)); const a = JSON.stringify(q.col); assert.equal(JSON.stringify(JSON.parse(a)), a); }
// years of drafts
const D = new Map();
for (let y = 0; y < YEARS; y++) {
  for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night(st);
  const o = all().map(p => p.ovr); near(o.filter(x => x >= 90).length, 3, 20, 'at 90 or better'); near(mean(o), 63, 75, 'the average pro'); near(mean(all().map(T.edge)), -0.6, 0.6, 'nobody is better on average');
  near(mean(all().map(p => p.ath)), 48, 64, 'average ath'); near(mean(all().map(p => p.iq)), 50, 66, 'average iq'); near(sp(all().map(p => p.ath)), 9, 16, 'spread ath'); near(sp(all().map(p => p.iq)), 8, 15, 'spread iq');
  S.cmOffseason(st); st.fo.lastDraft.picks.forEach(d => { const p = all().find(q => q.id === d.pid); if (p) D.set(p.id, { p, pick: d.pick, o0: d.ovr, pot: d.pot, ath: T.ath(p) - T.athPar(p.pot), iq: T.iq(p) - T.iqPar(p.pot, p.age), s: st.season, h: {} }); }); D.forEach(t => { t.h[st.season - t.s] = t.p.ovr; });
}
const L = [...D.values()].filter(t => t.h[4] != null), third = (f, g) => { const q = L.slice().sort((a, b) => f(a) - f(b)), n = Math.floor(q.length / 3); return [q.slice(0, n), q.slice(-n)].map(x => +mean(x.map(g)).toFixed(2)); };
const A = third(t => t.ath, t => t.h[4] - t.pot), I = third(t => t.iq, t => (t.h[2] - t.o0) / Math.max(4, t.pot - t.o0)); console.log(L.length + ' draftees, four summers on. OVR against projection, poor and great athletes: ' + A.join(' / ') + '. Part of the way there after two summers, low and high IQ: ' + I.join(' / '));
assert(A[1] - A[0] > 2.5, 'athletes have more in them'); assert(I[1] - I[0] > 0.15, 'smart players develop faster');
// v108 the two big jobs, on the same young man: his IQ is how soon, his Athleticism is how much, and neither does the other's
{ const kid = st.fo.lastDraft.picks.map(d => all().find(q => q.id === d.pid)).filter(p => p && p.age <= 21 && p.pot - p.ovr >= 9 && p.pot <= 81)[0]   /* (no higher: the total a body can carry stops the very best) */, T0 = st.league.teams[2]; assert(kid);
  const life = o => { const by = {}; for (let n = 0; n < 60; n++) { const p = copy(kid), a = T.athPar(p.pot), q = T.iqPar(p.pot, p.age); p.seed = 1000 + n; p.id = 'x' + n; p.declSet = 33; p.ath = a + (o.ath || 0); p.iq = q + (o.iq || 0); p.potX = 0; while (p.age < 32) { S._agePlayer(st, T0, p, null); (by[p.age] = by[p.age] || []).push(p.ovr); } } return a => mean(by[a]); };
  const fast = life({ iq: 16 }), slow = life({ iq: -16 }), high = life({ ath: 18 }), low = life({ ath: -18 }), a = kid.age + 2, row = f => [a, 24, 27, 31].map(x => f(x).toFixed(1)).join(' '); console.log(`the same ${kid.age}-year-old (${kid.ovr} now, ${kid.pot} projected) at ${a}, 24, 27, 31. High IQ ${row(fast)} | low IQ ${row(slow)} | great athlete ${row(high)} | poor athlete ${row(low)}`);
  assert(fast(a) - slow(a) > 2.5, 'IQ is speed'); assert(Math.abs(fast(31) - slow(31)) < 2.2, 'and not a higher ceiling'); assert(high(31) - low(31) > 5, 'Athleticism is how much'); assert(high(31) - high(24) > low(31) - low(24), 'and he gains for longer'); }
// the same man twice: what a trait does on the floor and with age
const p0 = all().filter(p => p.ovr >= 76 && p.age <= 28)[0], tw = o => Object.assign(copy(p0), o), hiA = tw({ ath: 95 }), loA = tw({ ath: 30 }), hiQ = tw({ iq: 95 }), loQ = tw({ iq: 30 });
assert(T.edge(hiA) > T.edge(loA) + 0.5 && T.edge(hiQ) > T.edge(loQ) + 0.5 && T.edge(hiA) < T.edge(loA) + 2 && T.edge(hiQ) < T.edge(loQ) + 2); assert(S.physicals(p0.look, p0.attrs, p0.pos, T.off(hiA).ath).speed > S.physicals(p0.look, p0.attrs, p0.pos, T.off(loA).ath).speed);
assert(T.pull(hiA, true).dunk > T.pull(loA, true).dunk && T.pull(hiA, false).dunk < T.pull(loA, false).dunk && T.pull(hiA, true).pass === T.pull(loA, true).pass);
assert(T.savvy(hiQ) > 0 && T.savvy(hiQ) <= 0.4 && T.savvy(loQ) < 0);   // and a touch in old age
// simmed box scores: the same roster twice, all smart or all not, all athletes or not
{ const A0 = st.league.teams[0], B0 = st.league.teams[1], run = o => { const R = A0.roster; A0.roster = R.map(p => Object.assign(copy(p), o)); const s = { tov: 0, fga: 0, fta: 0, pts: 0 }; for (let n = 0; n < 200; n++) S._gameBox(st, { t: A0, pts: 105 }, { t: B0, pts: 105 }, 0).a.forEach(l => { for (const k in s) s[k] += l[k]; }); A0.roster = R; return { tov: s.tov / 200, ts: s.pts / 2 / (s.fga + 0.44 * s.fta) * 100, fta: s.fta / 200 }; };
  const q1 = run({ iq: 88 }), q0 = run({ iq: 32 }), a1 = run({ ath: 88 }), a0 = run({ ath: 32 }), f = x => `${x.tov.toFixed(1)} turnovers, ${x.ts.toFixed(1)}% true shooting, ${x.fta.toFixed(1)} free throws`; console.log(`a smart team: ${f(q1)}\na team that isn't: ${f(q0)}\nathletes: ${f(a1)}\nno athletes: ${f(a0)}`); assert(q1.tov < q0.tov - 1 && q1.ts > q0.ts && a1.ts > a0.ts && a1.fta > a0.fta); }
{ const t = all().filter(p => p.declAt && p.age >= p.declAt); t.forEach(p => assert(/Declining/.test(T.rows(p)[0].means))); all().filter(p => p.age <= 26 && p.pot).forEach(p => { const w = T.rows(p)[0].means; if (/Plenty/.test(w)) assert(T.upside(p) > 0.5); if (/Not much/.test(w)) assert(T.upside(p) < -0.5); }); }
// v114 IQ is reading the game first, and Passing follows it the closest
near(mean(all().map(T.mind)), -0.2, 0.25, 'an ordinary pro reads the game like an ordinary pro'); assert(T.mind({ ovr: 60, iq: 90 }) === 1 && T.mind({ ovr: 60, iq: 30 }) < -0.9 && T.mind({ ovr: 90, iq: 58 }) === 0 && T.mind(null) === 0);
{ const kids = all().filter(p => p.age <= 22 && p.pot && p.pot - p.ovr >= 4).slice(0, 40);
  let up = 0, dn = 0; kids.forEach(k => { for (let y = 0; y < 4; y++) { const q = o => T.feel(Object.assign(copy(k), { age: k.age + y, iq: Math.max(25, Math.min(99, T.iqPar(k.ovr, k.age + y) + o)) }), 3); up += q(18); dn += q(-18); } }); assert(kids.length > 8 && up > dn + kids.length * 4, 'the smart ones become passers: ' + up + ' / ' + dn); }
{ const p = { iq: 80, attrs: { pass: 80 } }, q = { iq: 50, attrs: { pass: 80 } }; assert.equal(S.upgradeCost(p, 'pass'), S.upgradeCost(q, 'pass') - 1); p.attrs.pass = q.attrs.pass = 65; assert.equal(S.upgradeCost(p, 'pass'), 1); assert.equal(S.upgradeCost(q, 'pass'), 2); p.attrs.pass = 95; assert.equal(S.upgradeCost(p, 'pass'), 2); p.attrs.pass = 40; assert.equal(S.upgradeCost(p, 'pass'), 1); p.attrs.three = 80; assert.equal(S.upgradeCost(p, 'three'), 2); }
// your own IQ is your own pace: more XP, never less
{ const c = S.newCareer({ name: 'Test Guy', seed: 7 }); c.player.iq = 40; const a = S.xpAmt(c, 100); c.player.iq = 90; const b = S.xpAmt(c, 100); c.player.iq = 55; assert.equal(a, S.xpAmt(c, 100)); near(b / a, 1.18, 1.25, 'XP at 90 IQ'); }
// the commissioner can set them
{ const p = st.league.teams[3].roster[4], q = S.cmEdit(st, p.id, { ath: 97, iq: 33 }); assert.equal(q.ath, 97); assert.equal(q.iq, 33); const e = T.ath(q) - T.athPar(q.pot || q.ovr); S.cmEdit(st, p.id, { ovr: Math.max(45, q.ovr - 15) }); assert(q.ath <= 97 && Number.isFinite(q.iq) && Number.isFinite(e)); }
console.log('ok: ' + all().length + ' pros and ' + (st.col.pl.length + st.col.hs.length) + ' in school after ' + YEARS + ' summers');
