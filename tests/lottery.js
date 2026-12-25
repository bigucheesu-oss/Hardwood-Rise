// v102 the draft lottery: node tests/lottery.js [seasons] [seed]. Generated leagues are simmed for years and every lottery is
// checked against the rules (16 teams, the ball groups, the floor, no #1 twice running, no third top five running, traded
// picks, the apron, round two turned around), then the drawing is run many times against the exact odds.
'use strict';
const assert = require('node:assert/strict'), db = new Map();
global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), F = S.FO, YEARS = +process.argv[2] || 8, SEED = +process.argv[3] || 31;

// the exact odds: the league's published chances at #1, whole rows and columns, and the floor
const N = [3, 7, 4, 2], P = F._lotteryOdds(N);
[[0, 2 / 37], [1, 3 / 37], [2, 2 / 37], [3, 1 / 37]].forEach(([g, p]) => assert(Math.abs(P[g][0] - p) < 1e-9));
P.forEach(r => assert(Math.abs(r.reduce((a, b) => a + b, 0) - 1) < 1e-9));
for (let k = 0; k < 16; k++) assert(Math.abs(N.reduce((s, n, g) => s + n * P[g][k], 0) - 1) < 1e-9);
assert(P[0].slice(12).every(x => x === 0), 'the worst teams stop at 12');
for (let e = 1; e < 30; e++) assert(F._pickWorth(e) > 0);
assert(F._pickWorth(7) > F._pickWorth(22) && F._pickWorth(2) < F._pickWorth(17) * 1.2, 'losing on purpose buys nothing');

let st = S.cmNew({ seed: SEED }), last = null, before = null, traded = 0, apron = 0, repeats = 0; const ones = new Set();
const play = () => { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); assert.equal(st.phase, 'offseason'); };
for (let y = 0; y < YEARS; y++) {
  const live = F.lotteryView(st); assert(live.live && live.rows.length === 16);
  play();
  if (y === YEARS - 1) break;
  const pf = st.playoff, table = S.standings(st).map(r => r.team.id), s = st.season;
  S.cmOffseason(st);
  const L = st.fo.lottery, D = st.fo.lastDraft, rows = L.rows, inn = rows.filter(r => !r.out); assert.equal(L.s, s); assert.equal(rows.length, 16);
  assert.deepEqual(inn.map(r => r.pick), inn.map((r, i) => i + 1));
  const conf = c => table.filter(id => S.confOf(id) === c), group = g => rows.filter(r => r.g === g).map(r => r.id).sort();
  const nine = [], lost = [], missed = []; S.CONFS.forEach(c => { const ids = conf(c), m = pf.pi[c].s78; nine.push(ids[8], ids[9]); lost.push(m.loser); missed.push(...ids.slice(10)); });
  assert.deepEqual(group(2), nine.sort()); assert.deepEqual(group(3), lost.sort());
  missed.sort((a, b) => table.indexOf(b) - table.indexOf(a)); assert.deepEqual(group(0), missed.slice(0, 3).sort()); assert.deepEqual(group(1), missed.slice(3).sort());
  inn.forEach(r => { assert.equal(r.balls, [2, 3, 2, 1][r.g]); if (r.g === 0) assert(r.pick <= 12); });
  const top = inn.slice(0, 5).map(r => r.id);
  if (last) assert.notEqual(top[0], last[0], 'the same pick was #1 twice running');
  if (before) assert(!top.some(id => last.includes(id) && before.includes(id)), 'a third top five running');
  if (last && top.some(id => last.includes(id))) repeats++;
  before = last; last = top; ones.add(top[0]);
  assert.equal(D.picks.length, 60);
  const r1 = D.picks.slice(0, 30), r2 = D.picks.slice(30); assert.equal(new Set(r1.map(d => d.orig)).size, 30); assert.equal(new Set(r2.map(d => d.orig)).size, 30);
  inn.forEach(r => { const d = r1[r.pick - 1]; assert.equal(d.orig, r.id); assert.equal(d.tid, r.own); if (r.own !== r.id) traded++; });
  assert.deepEqual(r2.slice(0, inn.length).map(d => d.orig), inn.map(r => r.id).reverse());
  rows.filter(r => r.out).forEach(r => { apron++; assert(r.pick > inn.length); });
  const seeds = r1.slice(inn.length).filter(d => !d.moved && !rows.some(r => r.id === d.orig)).map(d => table.indexOf(d.orig)); assert.deepEqual(seeds, seeds.slice().sort((a, b) => b - a));
  assert(st.fo.lotHist.length <= 3); assert(F.lotteryView(st, true).rows[0].pick === 1); assert(F.lotteryView(st).live);
}

// the drawing itself, on that last generated league: 20,000 lotteries against the exact odds (nobody banned, nobody over the apron)
const keep = JSON.stringify(st.fo.lotHist), snap = st.fo.snap; st.fo.snap = { pay: {} };
const M = 20000, hit = P.map(r => r.map(() => 0));
for (let i = 0; i < M; i++) { st.fo.lotHist = []; F._draftOrder(st); st.fo.lottery.rows.forEach(r => hit[r.g][r.pick - 1]++); }
hit.forEach((row, g) => row.forEach((h, k) => assert(Math.abs(h / M / N[g] - P[g][k]) < 0.012, `group ${g} pick ${k + 1}: ${h / M / N[g]} vs ${P[g][k]}`)));
// a pick banned from #1, and one banned from the top five, over and over
const ids = st.fo.lottery.rows.map(r => r.id), a = ids[3], b = ids[6];
for (let i = 0; i < 1500; i++) {
  st.fo.lotHist = [{ s: st.season - 2, top: ['x', b] }, { s: st.season - 1, top: [a, b] }]; F._draftOrder(st);
  const R = st.fo.lottery.rows; assert.notEqual(R[0].id, a); assert(!R.slice(0, 5).some(r => r.id === b)); assert(R.filter(r => r.g === 0).every(r => r.pick <= 12)); assert.equal(R.length, 16);
}
// a lottery team above the second apron, and one beyond it
const low = S.standings(st).slice(-4).map(r => r.team.id); st.fo.lotHist = []; st.fo.snap = { s: st.season, pay: { [low[3]]: 9e5, [low[1]]: F.APRON1 + 1 } };
const o = F._draftOrder(st), at = id => o.find(x => x.orig === id).pick; assert.equal(at(low[3]), 30); assert(at(low[1]) >= 15 && at(low[1]) <= 17); assert.equal(st.fo.lottery.n, 14); assert.equal(new Set(o.map(x => x.orig)).size, 30);
st.fo.lotHist = JSON.parse(keep); st.fo.snap = snap;
// an older save has no lottery at all
const old = S.cmNew({ seed: 5 }); delete old.fo.lotHist; assert(F.lotteryView(old).live); assert.equal(F.lotteryView(old, true), null);
console.log(`ok: ${YEARS - 1} lotteries, ${ones.size} different #1 teams, ${traded} traded lottery picks, ${apron} apron teams, repeats in the top five in ${repeats} years`);
