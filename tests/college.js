// v103 the college league, no browser: node tests/college.js [seed] [seasons]. Whole commissioner seasons with their summers: the shape of
// the college season, the draft fed by it, potential that never moves, stars that follow a season, scouts who see past points, a save
// that comes back the same, and old saves (before v103) picked up at any moment of the year.
'use strict';
const assert = require('node:assert/strict'), db = new Map();
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Co = require('../college.js'), St = require('../collegestory.js'), D = Co.D, X = Co._, seed = +process.argv[2] || 31, YEARS = +process.argv[3] || 5;
const near = (a, lo, hi, m) => assert(a >= lo && a <= hi, `${m}: ${a} is not in ${lo}..${hi}`), night = st => S.cmNight(st, { noSave: true, autoEnd: true }), copy = o => JSON.parse(JSON.stringify(o));

// ---- the map
assert.equal(D.LIST.length, 64); ['name', 'id', 'abbr', 'short'].forEach(f => assert.equal(new Set(D.LIST.map(s => s[f])).size, 64, 'unique ' + f));
D.CONFS.forEach((c, i) => assert.equal(D.LIST.filter(s => s.conf === i).length, 8, c.name));
const nil = D.LIST.map(s => [D.CONFS[s.conf].tier, s.nil]); assert(Math.max(...nil.filter(x => x[0] === 1).map(x => x[1])) > Math.min(...nil.filter(x => x[0] === 2).map(x => x[1])), 'a rich mid-major outspends a poor high-major');

// ---- years of it, inside the pro league
let st = S.cmNew({ seed }); const all = () => st.league.teams.flatMap(t => t.roster); night(st); let C = st.col; const seen = {}, T0 = new Map(), H0 = new Map(), sum = { pool: 0, und: 0, stay: 0, por: 0, five: 0, fiveLow: 0 };
for (let y = 0; y < YEARS; y++) {
  let w = -1; for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) { night(st); C = st.col; assert(C.w >= w); w = C.w; C.pl.concat(C.hs).forEach(k => { if (T0.has(k.id)) { assert.equal(k.T, T0.get(k.id), 'his ceiling never moves'); assert.equal(k.h, H0.get(k.id), 'his high school rating never moves'); } else { T0.set(k.id, k.T); H0.set(k.id, k.h); } }); }
  // a whole season happened: 30 games each (and the conference tournaments), a field of 32, one champion
  assert.equal(C.w, Co.STEPS); assert(C.tr && C.tr.ch != null && C.tr.r.length === 5); assert.equal(new Set(C.tr.reg.flat().map(x => Array.isArray(x) ? x[0] : x)).size, 32); assert.equal(C.tr.r[0].length, 64);
  C.sc.forEach((s, u) => near(s.w + s.l, 31, 39, D.LIST[u].name + ' games')); X.rosters(C).forEach(r => assert.equal(r.length, 13)); assert.equal(C.sc.reduce((a, s) => a + s.w - s.l, 0), 0);
  const P = C.pl.filter(k => k.S[0] > 10).map(k => k.S[3] / k.S[0]).sort((a, b) => b - a); near(P[0], 20, 34, 'the top scorer'); const G = C.gm.flatMap(g => { const o = []; for (let i = 0; i < g.length; i += 4) o.push(g[i + 2], g[i + 3]); return o; }); near(G.reduce((a, b) => a + b) / G.length, 64, 75, 'points a game');
  assert(C.awd.POY && C.awd.FOY && C.awd.DPOY && C.awd.TMVP && C.awd.AA1.length === 5 && C.awd.AA2.length === 5); assert.equal(X.index(C)[C.awd.FOY[0]].y, 1); assert(C.dec.some(d => d[1])); sum.stay += C.dec.filter(d => !d[1] && d[2] <= 30).length; sum.por += C.por.length;
  assert(C.hs.length >= 200); C.hs.forEach(k => { near(k.h, 0, 10, 'stars'); assert(D.HIGH[k.hs] && k.hl.length === 6); if (k.h === 10 && k.cm != null) { sum.five++; if (X.tier(C, k.cm) < 2) sum.fiveLow++; } });
  // the draft is this class
  const was = new Set(all().map(p => p.id)), order = new Map(C.pl.map(k => [k.id, k])), dec = new Set(C.dec.filter(d => d[1]).map(d => d[0])), s = st.season; S.cmOffseason(st); C = st.col; assert.equal(st.season, s + 1);
  const L = st.fo.lastDraft; assert.equal(L.picks.length, 60); const now = new Map(all().map(p => [p.id, p])); let col = 0;
  L.picks.forEach(d => { if (!d.u && d.u !== 0) return; col++; const k = order.get(d.pid); assert(k, 'he played college ball this year'); assert.equal(d.pot, k.T); assert(d.s2 != null && d.h != null && d.from); const p = now.get(d.pid); if (p) { assert(p.col && p.col.L.length); assert.equal(p.col.h, H0.get(d.pid)); } }); near(col, 54, 60, 'picks out of college');
  const ch = new Set(L.picks.map(d => d.pid)); dec.forEach(id => { if (!ch.has(id)) sum.und++; }); st.fo.pool.forEach(p => { if (p.draft && p.draft.pick === 0 && p.col) sum.pool++; });
  X.rosters(C).forEach(r => { assert.equal(r.length, 13); r.forEach(k => { near(k.y, 1, 4, 'year'); assert(!ch.has(k.id)); }); }); assert.equal(C.hist[C.hist.length - 1].s, s); all().forEach(p => { if (!p.isMe) assert(p.col, p.name + ' came from somewhere'); });
  C.pl.forEach(k => { seen[k.id] = (seen[k.id] || 0) + 1; near(seen[k.id], 1, 4, 'four years at most'); });
}
near(sum.por / YEARS, 40, 190, 'transfers a year'); assert(sum.stay > 0, 'first-rounders who went back'); assert(sum.pool > 0, 'undrafted players wait in free agency'); assert(sum.five > 0);
const o = all().map(p => p.ovr).sort((a, b) => b - a); near(o.filter(x => x >= 90).length, 4, 20, 'pros at 90 or better'); near(o.reduce((a, b) => a + b) / o.length, 64, 75, 'the average pro');

// ---- everything written about them is a sentence
const BAD = /undefined|NaN|null|\[object|Infinity|\bOVR\b|\bPOT\b|\bpotential of \d/; C.hs.slice(0, 60).concat(C.pl.filter((k, i) => i % 5 === 0)).forEach(k => { const r = St.report(st, k); assert(r.length > 60 && !BAD.test(r), r); const q = St.draftReport(st, k); assert(!BAD.test(JSON.stringify(q))); }); C.news.forEach(n => assert(!BAD.test(n.t), n.t));
all().forEach(p => { if (p.isMe) return; const Q = St.person(st, p.id); assert(Q && !/undefined|NaN/.test(JSON.stringify([St.lines(Q.col), St.honours(Q.col), St.timeline(st, Q), St.ties(st, Q)]))); });

// ---- the save comes back the same and stays small
const txt = JSON.stringify(st), b = JSON.parse(txt); near(JSON.stringify(st.col).length / 1e3, 100, 900, 'college KB in the save'); assert(JSON.stringify(b) === txt, 'a round trip');
for (let i = 0; i < 12; i++) { night(st); night(b); } assert(JSON.stringify(b.col) === JSON.stringify(st.col), 'the same future after a reload'); assert.equal(b.rng, st.rng);

// ---- the stars: a season in a given place, for a player who arrived with a given name
while (C.w < 25) night(st); C = st.col;
const line = l => { const s = new Array(20).fill(0), n = 28, fga = l.p * 0.82, fgm = fga * l.fg, fta = l.p * 0.25, ftm = fta * 0.72, g = l.p + 0.4 * fgm - 0.7 * fga - 0.4 * (fta - ftm) + 0.48 * l.r + (l.st || 0.8) + 0.7 * l.a + 0.7 * (l.b || 0.4) - 2.2 * 0.4 - l.t; s[0] = n; s[2] = (l.m || 32) * n; s[3] = l.p * n; s[4] = l.r * n; s[5] = l.a * n; s[6] = (l.st || 0.8) * n; s[7] = (l.b || 0.4) * n; s[8] = l.t * n; s[9] = fgm * n; s[10] = fga * n; s[13] = ftm * n; s[14] = fta * n; s[15] = g * n; s[16] = (g * g + 30) * n; return s; };
const at = (tier, good) => { const L = D.LIST.map(s => s.i).filter(u => X.tier(C, u) === tier).sort((a, b) => X.pow(C)[b] - X.pow(C)[a]); return L[Math.floor(L.length * (good ? 0.35 : 0.85))]; };
const finish = (h, y, u, l, def) => { const L = X.rosters(C)[u].slice().sort((a, b) => Math.abs(X.rate(C, a).d - def) - Math.abs(X.rate(C, b).d - def)), k = Object.assign(Object.create(null), L[0], { r: h, y, S: line(l) }); for (let i = 0; i < 7; i++) { const f = X.form(C, k); k.r += (f.v - k.r) * (f.v > k.r ? 0.128 : 0.092) * f.w; } return Math.round(k.r * 2) / 2; };
near(finish(5, 1, at(2, 1), { p: 17, r: 6, a: 4, fg: 0.5, t: 1.8 }, 60), 4.5, 5, 'five-star freshman, 17-6-4 and efficient'); near(finish(5, 1, at(2, 1), { p: 9, r: 4, a: 3, fg: 0.38, t: 2.6 }, 47), 3, 3.5, 'five-star freshman, 9-4-3 on 38%');
near(finish(2, 3, at(0, 0), { p: 19, r: 3, a: 7, fg: 0.45, t: 3 }, 50), 2.5, 3, 'two-star on a weak low-major, 19 and 7'); near(finish(2, 3, at(2, 1), { p: 15, r: 8, a: 2, fg: 0.5, t: 1.8 }, 58), 3, 3.5, 'two-star starting at a high-major, 15 and 8');
const one = C.pl.map(k => [k.id, k.r]); night(st); C = st.col; const ix = X.index(C); one.forEach(([id, r]) => { if (ix[id]) assert(Math.abs(ix[id].r - r) < 0.45, 'no swing in a night'); });

// ---- the scouts: a long, careful 12-5-5 wing over a small 23-point guard on a bad small team
{ const base = C.pl.find(k => k.p === 'SF' && k.y === 1), arch = (p, y, u, A, h, l, look, r) => { const k = Object.assign(Object.create(null), base, { id: 'test' + p, p, y, u, h, r, s2: Math.round(r * 2), S: line(l), A: X.enc(A), lk: look }); k.o = 60; k.T = 82; k.X = 4; k.a = y === 1 ? 19 : 21; return k; };
  const A0 = X.dec(base.A), mk = o => Object.assign({}, A0, o), lk = base.lk.slice(), tall = lk.slice(), small = lk.slice(), hi = X.ht({ lk }), idx = lk.indexOf(hi); if (idx >= 0) { tall[idx] = 80; small[idx] = 72; }
  const a = arch('SF', 1, at(2, 1), mk({ perD: 74, intD: 66, steal: 68, block: 62, pass: 64, dribble: 60, three: 60, dunk: 72 }), 10, { p: 12, r: 5, a: 5, st: 1, b: 1, t: 1, fg: 0.49 }, tall, 4.6), b = arch('PG', 3, at(0, 0), mk({ perD: 46, intD: 36, steal: 50, block: 32, pass: 62, dribble: 66, three: 66, dunk: 44 }), 4, { p: 23, r: 2, a: 4, st: 0.3, b: 0.1, t: 4, fg: 0.42 }, small, 3); assert(X.scout(C, a).v > X.scout(C, b).v + 3, 'versatility over volume ' + X.scout(C, a).v + ' ' + X.scout(C, b).v); }

// ---- v104: the draft board is up from the first night, and the generational player: rare, No. 1 everywhere, not always what he seems
{ let kids = [], classes = 0; for (let n = 0; n < 8; n++) { const q = S.cmNew({ seed: 900 + n }); q.rng = 7919 * (seed + n); let c = Co.tick(q); assert.equal(c.w, 0); assert.equal(c.mock.length, 60, 'a board before the first game');
    for (let y = 0; y < 5; y++) { classes++; const on = c.pl.concat(c.hs).filter(X.genOn); assert(on.length <= 1, 'one at a time'); on.forEach(k => { if (k.y) assert.equal(c.mock[0], k.id, 'the top of every board'); else { assert.equal(k.hr, 1); assert.equal(k.h, 10); } if (!kids.includes(k)) kids.push(k); });
      while (c.w < Co.STEPS) { X.step(q, c); assert(c.mock.length === 60); } X.close(q, c); const cls = Co.draftClass(q, 84); Co.drafted(q, cls.slice(0, 60).map((r, i) => ({ pid: r.id, pick: i + 1, round: i < 30 ? 1 : 2 }))); q.season++; Co.newYear(q); assert.equal(c.mock.length, 60, 'and again on the first night of the next season'); c.mock.forEach(id => assert(St.person(q, id).k)); } }
  near(new Set(kids.map(k => k.id)).size / classes, 0.02, 0.3, 'generational players a year'); kids.forEach(k => { assert(k.o >= 69); const r = St.report(st, k); assert(/generation/.test(r) === X.genOn(k)); }); }

// ---- v105: a college game is 40 minutes: every team's box score adds up to 200, and to 25 more for each overtime
{ const q = S.cmNew({ seed: 40 + seed }), c = Co.tick(q); while (c.w < 6) X.step(q, c); assert.equal(Co.GAME_MIN, 40);
  for (let u = 0; u < 64; u++) for (const ot of [0, 1, 3]) { const m = X.boxMins(X.lineup(c, u).m, ot); assert.equal(m.reduce((a, b) => a + b, 0), 200 + 25 * ot); assert(Math.max(...m) <= 40 + 5 * ot && Math.min(...m) >= 0); }
  const gp = c.sc.reduce((a, s) => a + s.w + s.l, 0), min = c.pl.reduce((a, k) => a + k.S[2], 0); assert.equal((min - gp * 200) % 25, 0); near(min / gp, 200, 206, 'minutes a team a game'); }

// ---- a save from before v103: picked up at any time of the year, nothing about the pros changes
const strip = q => { const r = copy(q); delete r.col; r.league.teams.forEach(t => t.roster.forEach(p => { delete p.col; })); (r.fo && r.fo.pool || []).forEach(p => { delete p.col; }); return r; }, core = q => JSON.stringify(q.league.teams.map(t => t.roster.map(p => [p.id, p.name, p.ovr, p.pot, p.age, p.attrs, p.contract])));
for (const stop of ['start', 'mid', 'playoffs', 'offseason']) {
  let q = S.cmNew({ seed: seed + 7 }); if (stop === 'mid') for (let i = 0; i < 40; i++) night(q); else if (stop !== 'start') for (let i = 0; i < 400 && q.phase !== stop; i++) night(q);
  q = strip(q); const before = core(q), rng = q.rng; assert(Co.tick(q)); assert(core(q) === before, stop + ': the pros are untouched'); assert.equal(q.rng, rng, stop + ': the pro league\'s dice are untouched'); q.league.teams.forEach(t => t.roster.forEach(p => assert(p.isMe || p.col)));
  if (stop === 'mid') near(q.col.w, 8, 26, 'caught up with the calendar'); if (stop === 'offseason') assert(q.col.tr && q.col.tr.ch != null);
  for (let i = 0; i < 400 && q.phase !== 'offseason'; i++) night(q); S.cmOffseason(q); assert(q.fo.lastDraft.picks.filter(d => d.u != null).length > 50, stop + ': the next draft comes out of college'); night(q); assert.equal(q.col.s, q.season);
}
console.log(`ok: seed ${seed}, ${YEARS} seasons, ${JSON.stringify(sum)}, save ${(txt.length / 1e6).toFixed(2)} MB (college ${(JSON.stringify(st.col).length / 1e3).toFixed(0)} KB)`);
