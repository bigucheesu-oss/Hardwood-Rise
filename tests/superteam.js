// v139 stars together, and no position on top of the league for good: node tests/superteam.js [summers ahead] [leagues]
// About a minute. Generated leagues years down the road (one process each). In each one the same season is played twice from the
// same save: once with the stars where they are, once with three of them (three positions) on one team. Then the two are compared:
//   the first option stays about the same, the second gives up a little, the third more, and nobody turns into a role player
//   they shoot better, the third star does more on defence, the team wins, and none of their overalls goes down for it
//   nobody on a team, stacked or not, plays without getting the ball
// And over the seasons in between: the five best players of the league are rarely three or more of the same position.
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), cp = o => JSON.parse(JSON.stringify(o));
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, String(v)), removeItem: k => db.delete(k) };
const S = require('../sim.js'), mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), every = st => st.league.teams.flatMap(t => t.roster.map(p => ({ p, t })));
const near = (v, lo, hi, m) => assert(v >= lo && v <= hi, `${m}: ${v.toFixed(2)} is not in ${lo} to ${hi}`), POS = ['PG', 'SG', 'SF', 'PF', 'C'];
const until = (st, stop) => { for (let g = 0; g < 400 && !stop(); g++) S.cmNight(st, { noSave: true, autoEnd: true }); };

if (process.argv[2] === 'league') {
  const st = S.cmNew({ seed: +process.argv[3], noSave: true }), ahead = +process.argv[4], out = { top: [], trio: [], low: 1 };
  for (let y = 0; y < ahead; y++) {
    until(st, () => st.phase !== 'regular');
    if (y) out.top.push(every(st).map(x => x.p).sort((a, b) => b.ovr - a.ovr).slice(0, 5).map(p => p.pos));
    until(st, () => st.phase === 'offseason'); S.cmOffseason(st);
  }
  const A = cp(st), B = cp(st), at = id => B.league.teams.find(t => t.id === id), sk = S.skill, groups = [], used = {};
  const stars = A.league.teams.map(t => { const r = t.roster.slice().sort((a, b) => sk(b) - sk(a)); return { id: r[0].id, t: t.id, pos: r[0].pos, s: sk(r[0]), next: sk(r[1]) }; }).filter(x => x.s >= 87 && x.next <= x.s - 3).sort((a, b) => b.s - a.s);
  stars.forEach(x => { if (used[x.id]) return; const g = [x]; stars.forEach(y => { if (g.length < 3 && !used[y.id] && !g.some(q => q.pos === y.pos)) g.push(y); }); if (g.length === 3) { g.forEach(q => { used[q.id] = 1; }); groups.push(g); } });
  groups.forEach(g => g.slice(1).forEach(y => {   // he changes places with their man at his position
    const h = at(g[0].t), f = at(y.t), p = f.roster.find(q => q.id === y.id), back = h.roster.filter(q => q.pos === y.pos).sort((a, b) => sk(b) - sk(a))[0] || h.roster.slice().sort((a, b) => sk(a) - sk(b))[0];
    f.roster[f.roster.indexOf(p)] = back; h.roster[h.roster.indexOf(back)] = p;
  }));
  const season = L => { until(L, () => L.phase !== 'regular'); const o = {}; every(L).forEach(({ p, t }) => { const a = S.seasonAvg(L, p); if (a && a.g >= 40) o[p.id] = { t: t.id, w: t.w, o: p.ovr, a }; }); return o; };
  groups.forEach(g => S.teamRotation(B, g[0].t).forEach(r => [r.starter, r.backup].forEach(m => { out.low = Math.min(out.low, m.share / m.min * 240); })));
  const a = season(A), b = season(B);
  groups.forEach(g => { const r = g.map(x => ({ a: a[x.id], b: b[x.id] })); if (r.every(x => x.a && x.b && x.b.t === r[0].b.t)) out.trio.push(r.sort((x, y) => y.b.a.pts - x.b.a.pts)); });
  console.log(JSON.stringify(out)); process.exit(0);
}

(async () => {
  const AHEAD = process.argv[2] != null ? +process.argv[2] : 8, N = +process.argv[3] || 4;
  const R = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => {
    const c = spawn(process.execPath, [__filename, 'league', 41 + i * 13, AHEAD], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', d => { t += d; }); c.on('exit', x => x ? no(new Error('league ' + i)) : ok(JSON.parse(t.trim().split('\n').pop())));
  })));
  const T = R.flatMap(r => r.trio), opt = i => T.map(g => g[i]), avg = (L, w, k) => mean(L.map(x => x[w].a[k])), ts = (L, w) => mean(L.map(x => x[w].a.pts / 2 / (x[w].a.fga + 0.44 * x[w].a.fta))) * 100, all = T.flat(), stock = (L, w) => avg(L, w, 'stl') + avg(L, w, 'blk');
  assert(T.length >= 3, 'only ' + T.length + ' trios');
  console.log(`${AHEAD} summers ahead, ${N} leagues, ${T.length} trios. alone > together: ` + [0, 1, 2].map(i => `${avg(opt(i), 'a', 'pts').toFixed(1)} > ${avg(opt(i), 'b', 'pts').toFixed(1)}`).join(', ') + ` points; third star ${stock(opt(2), 'a').toFixed(1)} > ${stock(opt(2), 'b').toFixed(1)} steals + blocks`);
  console.log(`  true shooting ${ts(all, 'a').toFixed(1)} > ${ts(all, 'b').toFixed(1)}, wins ${mean(all.map(x => x.a.w)).toFixed(0)} > ${mean(T.map(g => g[0].b.w)).toFixed(0)}, overall ${mean(all.map(x => x.a.o)).toFixed(1)} > ${mean(all.map(x => x.b.o)).toFixed(1)}`);
  near(avg(opt(0), 'b', 'pts') - avg(opt(0), 'a', 'pts'), -3.5, 2, 'the first option'); near(avg(opt(1), 'b', 'pts') - avg(opt(1), 'a', 'pts'), -4.8, 0, 'the second'); near(avg(opt(2), 'b', 'pts') - avg(opt(2), 'a', 'pts'), -6.8, -1, 'the third');
  near(avg(opt(2), 'b', 'pts'), 17, 24, 'the third star still scores'); near(ts(all, 'b') - ts(all, 'a'), 0.4, 4, 'better looks'); near(stock(opt(2), 'b') - stock(opt(2), 'a'), 0, 2, 'and defence');
  near(mean(T.map(g => g[0].b.w)), 62, 80, 'a superteam wins'); near(mean(all.map(x => x.b.o - x.a.o)), 0, 4, 'their overalls'); assert(Math.min(...R.map(r => r.low)) > 0.3, 'somebody next to them never sees the ball');
  const top = R.flatMap(r => r.top), most = top.map(l => Math.max(...POS.map(p => l.filter(x => x === p).length))), part = POS.map(p => mean(top.map(l => l.filter(x => x === p).length)));
  if (top.length) { console.log('  the five best, by position: ' + POS.map((p, i) => p + ' ' + part[i].toFixed(1)).join('  ') + `; three or more alike in ${Math.round(mean(most.map(m => m >= 3 ? 1 : 0)) * 100)}% of ${top.length} seasons`); near(mean(most.map(m => m >= 3 ? 1 : 0)), 0, 0.35, 'one position runs the league'); near(Math.max(...part), 1, 2.4, 'the most common position'); }

  // ---- a league from before v139 is evened out once, when it is opened: nobody by more than 3, a hand-made player not at all
  const st = S.cmNew({ seed: 9, noSave: true }), best = (L, pos) => every(L).filter(x => x.p.pos === pos).map(x => x.p).sort((a, b) => S.skill(b) - S.skill(a));
  const pg = best(st, 'PG'); [97, 96, 95].forEach((o, i) => S.cmEdit(st, pg[i].id, { ovr: o })); pg.slice(0, 2).forEach(p => { delete p._cm; delete p.cmCaps; }); const hand = pg[2]; hand._cm = 1; delete st.starModel; S.save(st);
  const was = {}; every(st).forEach(({ p }) => { was[p.id] = S.skill(p); }); const now = S.cmLoad(), moved = every(now).filter(({ p }) => S.skill(p) !== was[p.id]);
  assert(moved.length >= 3 && moved.length <= 20, moved.length + ' moved'); assert(moved.every(({ p }) => Math.abs(S.skill(p) - was[p.id]) <= 3)); assert.equal(S.skill(best(now, 'PG').find(p => p.id === hand.id)), was[hand.id], 'a hand-made player');
  every(now).forEach(({ p }) => assert.equal(S.skill(p), S.ovrFor(p.attrs, p.pos))); const o1 = every(now).map(({ p }) => p.ovr); S.save(now); assert.deepEqual(every(S.cmLoad()).map(({ p }) => p.ovr), o1, 'only once');
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
