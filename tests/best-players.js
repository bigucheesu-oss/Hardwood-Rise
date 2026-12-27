// v143 the best players list goes by MVP rating (Sim.mvpBoard), highest to lowest: node tests/best-players.js [summers ahead] [leagues]
//   from game 15 on it is the vote's own number: same order and same scores as the MVP ladder the desk and the trophy read
//   the first weeks lean on last season; a man who misses games drops; a career, a new league, a rookie, the summer
'use strict';
const assert = require('node:assert/strict'), path = require('path'), { spawn } = require('node:child_process'), root = path.join(__dirname, '..');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, String(v)), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), every = st => st.league.teams.flatMap(t => t.roster.map(p => ({ p, t }))), mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const nights = (st, n) => { for (let i = 0; i < n && st.phase === 'regular' && !S.seasonReady(st); i++) S.cmNight(st, { noSave: true }); };
const sound = (st, tag) => {
  const B = S.mvpBoard(st), L = S.leagueLeaders(st), n = every(st).length + (st.commish ? 0 : 1); assert.equal(B.length, n, tag); assert.equal(new Set(B.map(x => x.id)).size, n);
  B.forEach((x, i) => { assert(Number.isFinite(x.v) && x.v >= 0 && x.v < 70, tag + ' ' + JSON.stringify(x)); if (i) assert(x.v <= B[i - 1].v, tag + ' goes down'); });
  L.slice(0, 25).forEach((x, i) => { assert.equal(x.rank, i + 1); assert.equal(x.mvp.v, B[i].v, tag); assert(x.player.ovr > 0); }); return L;
};
const ladder = (st, tag) => { const by = {}; S.mvpBoard(st).forEach((x, i) => { by[x.id] = { ...x, i }; }); let last = -1; S.mvpLadder(st).forEach(x => { assert(Math.abs(by[x.id].v - x.score) < 1e-9, `${tag}: ${x.name} ${by[x.id].v} is not ${x.score}`); assert(by[x.id].i > last, tag + ' the same order'); last = by[x.id].i; }); return by; };

if (process.argv[2] === 'league') {
  const st = S.cmNew({ seed: +process.argv[3], noSave: true }), out = { lead: [], keep: [], same: [], open: [], mvp: [] };
  for (let y = 0; y < +process.argv[4]; y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); sound(st, 'the summer'); S.cmOffseason(st); }
  const open = sound(st, 'opening night').map(x => x.player.id); nights(st, 1); sound(st, 'one night'); nights(st, 7); const early = sound(st, 'eight nights').map(x => x.player.id);
  for (const k of [7, 20, 25, 22]) { nights(st, k); sound(st, 'night'); ladder(st, `season ${st.season} night ${st.schedule.filter(g => g.played).length}`); }
  nights(st, 9); assert(S.seasonReady(st)); const L = sound(st, 'a season'), ids = L.map(x => x.player.id), byO = every(st).map(x => x.p).sort((a, b) => b.ovr - a.ovr).slice(0, 25).map(p => p.id);
  out.keep.push(early.filter(id => ids.includes(id)).length); out.open.push(open.filter(id => ids.includes(id)).length); out.lead.push(L[0].mvp.v, L[24].mvp.v); out.same.push(ids.filter((id, i) => id === byO[i]).length);
  const first = S.mvpLadder(st)[0].id; S.endRegularSeason(st); out.mvp.push(ids.indexOf(first) + 1); assert(ids.indexOf(first) >= 0 && ids.indexOf(first) < 8, 'the MVP is near the top');
  console.log(JSON.stringify(out)); process.exit(0);
}
(async () => {
  const AHEAD = process.argv[2] != null ? +process.argv[2] : 4, N = +process.argv[3] || 4;
  const R = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => { const c = spawn(process.execPath, [__filename, 'league', 5 + i * 23, AHEAD], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', d => { t += d; }); c.on('exit', x => x ? no(new Error('league ' + i)) : ok(JSON.parse(t))); })));
  const all = k => R.flatMap(r => r[k]);
  console.log(`${AHEAD} summers ahead, ${N} leagues: first ${mean(R.map(r => r.lead[0])).toFixed(1)}, 25th ${mean(R.map(r => r.lead[1])).toFixed(1)}; the MVP is number ${all('mvp').join(', ')}; ${mean(all('open')).toFixed(0)} of the 25 on opening night and ${mean(all('keep')).toFixed(0)} after 8 nights are there at the end; ${mean(all('same')).toFixed(1)} of 25 where their overall would put them`);
  assert(mean(all('same')) < 13, 'just the overall again'); assert(mean(all('open')) >= 13 && mean(all('keep')) >= 14, 'the early list makes sense');

  // a man who has missed most of the season gives up most of his rating
  const st = S.cmNew({ seed: 9, noSave: true }); nights(st, 60); const x = S.leagueLeaders(st)[0], p = S.findPlayer(st, x.player.id), f = 10 / p.sx.r[0]; p.sx.r = p.sx.r.map(v => v == null ? v : v * f);
  const y = S.mvpBoard(st).find(z => z.id === p.id); assert(y.v < x.mvp.v * 0.45 && y.v > x.mvp.v * 0.15, x.mvp.v + ' > ' + y.v);
  // a career: you are on it, by the same number
  const c = S.newCareer({ name: 'Mo Rey', number: 8, position: 'PG', look: { skin: 1, hair: 'buzz', heightIn: 75, weightLb: 195, wingspanIn: 79 }, seed: 12, noSave: true }), me = () => S.leagueLeaders(c).find(z => z.player.isMe);
  sound(c, 'a new career'); assert(me() && me().mvp && !me().mvp.a); for (let i = 0; i < 20; i++) { c.player.energy = 90; S.startGame(c).simToEnd(); } sound(c, 'a career'); ladder(c, 'a career'); assert(me().mvp.a.g > 0 && me().rank > 0);
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
