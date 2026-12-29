// v159 the league's memory: node tests/history.js [seasons] [seed]. Wins and losses balance, the Finals and playoffs add up, the book agrees with the careers it is made of, honours
// and retired numbers follow the rule and nobody new wears one, the season's awards, and a save from before the book opens one. On generated rosters, years on.
'use strict';
const assert = require('node:assert/strict'), S = require('../sim.js'), H = require('../history.js'), Y = +process.argv[2] || 14, SEED = +process.argv[3] || 5;
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const st = S.cmNew({ seed: SEED, noSave: true }), L = st.league, wore = {}, copy = x => JSON.parse(JSON.stringify(x)), old = [];
const check = (st, full) => {
  const T = H.teams(st), sum = k => T.reduce((a, x) => a + x[k], 0), n = st.league.book.last - st.league.book.from + 1; assert.equal(T.length, 30); assert.equal(sum('w'), sum('l'));
  if (full) { assert.equal(sum('ti'), n); assert.equal(sum('fin'), 2 * n); assert.equal(sum('po'), 16 * n); assert.equal(sum('pw'), sum('pl')); H.seasons(st).forEach(c => { assert(c.sc[0] === 4 && c.sc[1] < 4 && c.opp && c.opp !== c.team && c.rec[0] + c.rec[1] === 82); }); }
  const R = H.records(st), all = st.league.teams.flatMap(t => t.roster);
  for (const [k] of R.stats) { ['g', 's', 'c'].forEach(q => (R[q][k] || []).reduce((a, e) => { assert(Number.isFinite(e[0]) && e[2] && e[0] <= a[0], 'in order'); return e; }, [Infinity])); assert.equal(new Set(R.c[k].map(e => e[1])).size, R.c[k].length, 'a man is in a career list once'); }
  for (const p of all) { const c = S.playerStats(st, p.id), v = (c.seasons || []).reduce((a, x) => a + x.tot.pts, 0), e = R.c.pts.find(e => e[1] === p.id); if (e) assert.equal(e[0], v, 'the book is his career'); else assert(v <= R.c.pts.at(-1)[0], p.name + ' is missing'); }
  H.coaches(st); H.numbers(st); st.league.teams.forEach(t => assert(H.teamPage(st, t.id).all));
};
for (let y = 1; y <= Y; y++) {
  if (y === 4) old.push(copy(st)); let half = 0;
  for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) { S.cmNight(st, { noSave: true, autoEnd: true }); if (y === 5 && ++half === 50) old.push(copy(st)); if (y === 5 && st.phase === 'playoffs' && old.length < 3) old.push(copy(st)); }
  if (y === 5) old.push(copy(st));
  const h = st.player.career.seasons.find(e => e.season === st.season).honors, six = S.findPlayer(st, h[7][0][0]), c = L.teams.find(t => 'c:' + t.id === h[8][0][0]);
  assert(h.length === 9 && h[8][0][1] === c.coach.name && c.w >= c.l); const line = (six.cx || []).concat(six.sx).filter(x => x.s === st.season).reduce((a, x) => [a[0] + x.r[0], a[1] + x.r[1]], [0, 0]); assert(six.smoy >= 1 && line[1] * 2 < line[0], 'he came off the bench'); check(st, true);
  L.teams.forEach(t => (t.rn || []).forEach(r => { wore[t.id + r[0]] = wore[t.id + r[0]] || new Set(t.roster.filter(p => p.number === r[0]).map(p => p.id)); }));
  S.cmOffseason(st);
  L.teams.forEach(t => { assert.equal(new Set(t.roster.map(p => p.number)).size, t.roster.length, 'one number, one man'); (t.rn || []).forEach(r => { const k = wore[t.id + r[0]]; if (k) t.roster.forEach(p => assert(p.number !== r[0] || k.has(p.id), 'nobody new wears it')); }); });
}
const rn = L.teams.flatMap(t => t.rn || []); assert(rn.length >= 2, 'numbers go up'); assert(rn.length <= Y * 3, 'and not for everybody');
// saves from before the book: summer start, mid season, playoffs, and over the summer
for (const s of old) {
  delete s.league.book; s.league.teams.forEach(t => { delete t.rn; t.roster.forEach(p => { ['tn', 'tp', 'smoy', 'dpoy', 'roy', 'mip'].forEach(k => delete p[k]); }); }); s.league.champions.forEach(c => { delete c.sc; delete c.rec; delete c.ru; }); s.player.career.seasons.forEach(e => { if (e.honors) e.honors.length = 7; }); if (s.broadcast) { s.broadcast.ids.length = 7; }
  const was = s.phase, rng = s.rng, ch = s.league.champions.length; H.open(s); assert.equal(s.rng, rng, 'no dice'); assert.equal(H.teams(s).reduce((a, x) => a + x.ti, 0), ch); assert(s.league.teams.some(t => t.roster.some(p => p.dpoy)), 'past trophies'); H.seasons(s); check(s);
  assert.equal((H.records(s).best || []).length, was === 'offseason' ? 5 : 0); for (let k = 0; k < 2; k++) { for (let i = 0; i < 400 && s.phase !== 'offseason'; i++) S.cmNight(s, { noSave: true, autoEnd: true }); check(s); S.cmOffseason(s); }
  assert(H.records(s).best.length === 5 && H.seasons(s)[0].sc);
}
console.log(`ok: ${Y} seasons, ${rn.length} numbers retired, ${L.ret.filter(r => r.hof).length} in the Hall, ${old.length} older saves, the book is ${Math.round(JSON.stringify(L.book).length / 1024)} KB of ${Math.round(JSON.stringify(st).length / 1024)}`);
