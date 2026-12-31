// v167 a past season's bracket: node tests/bracket.js [seasons] [seed]. Every season's bracket is kept as it ends (play-in, 15 series, every score), reads back the same
// years later, and a season from before v167 is put back together from the book: the same series, the same winners, the same scores. On generated rosters, years on.
'use strict';
const assert = require('node:assert/strict'), S = require('../sim.js'), H = require('../history.js'), Y = +process.argv[2] || 12, SEED = +process.argv[3] || 5;
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const copy = x => JSON.parse(JSON.stringify(x)), then = {}, flat = V => S.CONFS.flatMap(c => ['r1', 'r2', 'r3'].flatMap(r => V.confs[c][r])).concat([V.final]);
const sig = V => JSON.stringify(flat(V).concat(S.CONFS.flatMap(c => V.confs[c].playin)).map(m => [line(m), m.games]));
const line = m => [m.round, m.a.id, m.b.id, m.seedA, m.seedB, m.wa, m.wb, m.winner].join(' ');
const check = (V, pf, tag) => {
  assert(V && V.final && V.champion, tag + ': no bracket'); assert.equal(V.champion.id, pf.bracket.champion);
  for (const c of S.CONFS) {
    const X = V.confs[c]; assert.deepEqual([X.r1.length, X.r2.length, X.r3.length], [4, 2, 1], tag);
    assert.deepEqual(X.r1.map(m => [m.seedA, m.seedB]), [[1, 8], [4, 5], [3, 6], [2, 7]]); X.r1.concat(X.r2, X.r3).forEach(m => assert.equal(S.confOf(m.a.id), c) || assert.equal(S.confOf(m.b.id), c));
    assert.deepEqual(X.r2.flatMap(m => [m.a.id, m.b.id]).sort(), X.r1.map(m => m.winner).sort()); assert.deepEqual([X.r3[0].a.id, X.r3[0].b.id].sort(), X.r2.map(m => m.winner).sort());
  }
  assert.deepEqual([V.final.a.id, V.final.b.id].sort(), S.CONFS.map(c => V.confs[c].r3[0].winner).sort()); assert.notEqual(S.confOf(V.final.a.id), S.confOf(V.final.b.id));
  flat(V).forEach(m => { assert(m.done && Math.max(m.wa, m.wb) === 4 && Math.min(m.wa, m.wb) < 4 && m.winner === (m.wa === 4 ? m.a.id : m.b.id), tag + ' ' + line(m)); });
};
let games = 0, size = 0;
for (const mode of ['cm', 'career']) {
  const st = mode === 'cm' ? S.cmNew({ seed: SEED, noSave: true }) : S.newCareer({ name: 'T', position: 'SG', seed: SEED + 3, noSave: true }), n = mode === 'cm' ? Y : 2;
  const night = () => { if (mode === 'cm') return S.cmNight(st, { noSave: true, autoEnd: true }); if (S.seasonReady(st)) { S.endRegularSeason(st); S.releasePlayoffs(st); return; } st.player.energy = 90; const g = S.startGame(st); if (g) g.simToEnd(); };
  for (let y = 1; y <= n; y++) {
    for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night();
    assert.equal(st.phase, 'offseason'); const pf = st.playoff, V = H.bracket(st, st.season), tag = mode + ' season ' + st.season; check(V, pf, tag); assert(V.kept);
    // what was kept is the bracket that was played: every series, every score, the play-in
    const live = S.playoffView(st), a = flat(V), b = flat(live); assert.equal(a.length, 15);
    a.forEach((m, i) => { const x = b[i]; assert.deepEqual([m.a.id, m.b.id, m.seedA, m.seedB, m.wa, m.wb, m.winner, m.games], [x.a.id, x.b.id, x.seedA, x.seedB, x.wa, x.wb, x.winner, x.games.map(g => [g[0], g[1], g[2] ? 1 : 0])], tag);
      assert.equal(m.games.length, m.wa + m.wb); assert.equal(m.games.filter(g => g[0] > g[1]).length, m.wa); games += m.games.length; });
    for (const c of S.CONFS) { const P = V.confs[c].playin; assert.equal(P.length, 3, tag + ' play-in'); assert.deepEqual(P.map(m => m.pi), ['78', '910', '8']); P.forEach(m => assert(m.need === 1 && m.done && m.games.length === 1)); assert.deepEqual(P.map(line), live.confs[c].playin.map(m => line(Object.assign({ round: 0 }, m)))); }
    // a book that never kept it puts the same bracket back together from seeds, finishes and playoff wins
    const K = st.league.book.k[st.season]; size = Math.max(size, JSON.stringify(K).length); delete st.league.book.k[st.season];
    const R = H.bracket(st, st.season); check(R, pf, tag + ' rebuilt'); assert(!R.kept); assert.deepEqual(flat(R).slice(0, 14).map(line), a.slice(0, 14).map(line), tag + ' rebuilt');
    { const f = R.final, g = V.final, sw = f.a.id !== g.a.id; assert.deepEqual(sw ? [f.b.id, f.a.id, f.wb, f.wa] : [f.a.id, f.b.id, f.wa, f.wb], [g.a.id, g.b.id, g.wa, g.wb]); assert.equal(f.winner, g.winner); }
    st.league.book.k[st.season] = K; then[mode + st.season] = sig(H.bracket(copy(st), st.season));
    // a save from before v167, loaded in the summer, starts keeping this bracket
    { const old = copy(st); delete old.league.book.k; const W = H.bracket(old, old.season); assert(W.kept && old.league.book.k[old.season].length === 21); }
    if (mode === 'cm') S.cmOffseason(st); else if (y < n) { const v = S.foOpen(st); if (v && v.stage === 'resign') S.foAct(st, 'testfa'); for (let k = 0; k < 10 && st.fo && st.fo.off && st.fo.off.stage === 'fa'; k++) { const w = S.foView(st) || {}; if (w.mine && w.mine.fa && !w.mine.signed && (w.offers || []).length) S.foAct(st, 'sign', w.offers[0].tid); else S.foAct(st, 'wait'); } Object.assign(st, S.startNextSeason(st) || st); }
  }
  // years later every bracket is still what it was, and a season before the book has none
  const B = st.league.book; for (let s = B.from; s <= B.last; s++) { const V = H.bracket(st, s); assert(V && V.kept, mode + ' ' + s); assert.equal(sig(V), then[mode + s]); assert.equal(V.champion.id, st.league.champions.find(c => c.season === s).teamId); }
  assert.equal(H.bracket(st, B.from - 1), null); assert.equal(H.bracket(st, B.last + 1), null);
  // a save with a broken book entry shows nothing, never a made-up bracket
  { const x = copy(st), t = x.league.teams.find(t => x.league.book.h[t.id].some(r => r[0] === B.from && r[4] === 3)); delete x.league.book.k[B.from]; x.league.book.h[t.id].find(r => r[0] === B.from)[4] = 2; assert.equal(H.bracket(x, B.from), null); }
}
console.log('ok: ' + Y + ' simmed seasons and 2 career seasons of brackets, ' + games + ' games kept, at most ' + size + ' bytes a season');
