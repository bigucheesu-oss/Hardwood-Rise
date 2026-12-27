// v142 the best players are ranked by winning (Sim.winChance), not by overall: node tests/best-players.js [summers ahead] [leagues]
//   no rating is read: with everybody's ratings, overall and Intangibles wiped mid-season the order is the same
//   it is right: the ranking goes with what a man really adds to an average team in this league, and winners pass bigger names
//   the first weeks, a new season, a rookie, a free agent, a career, and a save from before v142
'use strict';
const assert = require('node:assert/strict'), path = require('path'), { spawn } = require('node:child_process'), root = path.join(__dirname, '..');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, String(v)), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), cp = o => JSON.parse(JSON.stringify(o)), every = st => st.league.teams.flatMap(t => t.roster.map(p => ({ p, t }))), mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const nights = (st, n) => { for (let i = 0; i < n && st.phase === 'regular'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); }, order = st => every(st).sort((a, b) => S.winChance(st, b.p).v - S.winChance(st, a.p).v).map(x => x.p.id);
const corr = (a, b) => { const x = mean(a), y = mean(b); return mean(a.map((v, i) => (v - x) * (b[i] - y))) / Math.sqrt(mean(a.map(v => (v - x) ** 2)) * mean(b.map(v => (v - y) ** 2))); };
const sound = (st, tag) => { const L = S.leagueLeaders(st); assert.equal(L.length, 25); L.forEach((x, i) => { assert.equal(x.rank, i + 1); assert(x.win && x.win.pct > 45 && x.win.pct < 80, tag + ' ' + x.player.name + ' ' + JSON.stringify(x.win)); if (i) assert(x.win.v <= L[i - 1].win.v, tag); }); every(st).forEach(({ p }) => { const w = S.winChance(st, p); assert(Number.isFinite(w.pct) && w.pct > 30 && w.pct < 80, tag + ' ' + JSON.stringify(w)); }); return L; };

if (process.argv[2] === 'league') {
  const st = S.cmNew({ seed: +process.argv[3], noSave: true }), out = { r: [], ro: [], top: [], passed: [], pos: {}, same: [] };
  assert(every(st).every(({ p }) => S.winChance(st, p).from === 'guess')); sound(st, 'before the first game');
  for (let y = 0; y < +process.argv[4]; y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); S.cmOffseason(st); }
  if (+process.argv[4]) { const L = sound(st, 'a new season'); assert(L.filter(x => x.win.from === 'last').length >= 20, 'last season counts on opening night'); }
  nights(st, 1); sound(st, 'one night'); nights(st, 9); const early = S.leagueLeaders(st).map(x => x.player.id); sound(st, 'ten nights'); nights(st, 72); const L = sound(st, 'a season');
  out.keep = early.filter(id => L.some(x => x.player.id === id)).length;
  // what he really adds: the odds of an average team with him in the place of its man at his position
  const mid = st.league.teams.slice().sort((a, b) => a.rating - b.rating).slice(13, 17), R = every(st).filter(({ p }) => p.im && p.im[0] === st.season && p.im[1] >= 40), real = p => mean(mid.map(t => { const r = t.roster.slice().sort((a, b) => S.skill(b) - S.skill(a)), old = r.find(x => x.pos === p.pos) || r[4], at = l => S._teamRating({ ...t, roster: l }); return at(r.map(x => x === old ? p : x)) - at(r); }));
  out.r.push(corr(R.map(x => S.winChance(st, x.p).v), R.map(x => real(x.p)))); out.ro.push(corr(R.map(x => x.p.ovr), R.map(x => real(x.p)))); out.top.push(L[0].win.pct); L.slice(0, 10).forEach(x => { out.pos[x.player.pos] = (out.pos[x.player.pos] || 0) + 1; });
  const byO = every(st).map(x => x.p).sort((a, b) => b.ovr - a.ovr).slice(0, 25).map(p => p.id); out.same.push(L.filter((x, i) => byO[i] === x.player.id).length);
  L.forEach((x, i) => { const y = L.slice(i + 1).find(z => z.player.ovr >= x.player.ovr + 2); if (y) out.passed.push(x.win.wp - y.win.wp); });
  // nothing but results: wipe the ratings
  const was = order(st), q = cp(st); every(q).forEach(({ p }) => { Object.keys(p.attrs).forEach(k => { p.attrs[k] = 60; }); p.ovr = 60; delete p.ib; p.itg = 70; p.eye = 0; });
  const seen = id => { const p = every(st).find(x => x.p.id === id).p; return p.im && (p.im[10] != null || p.im[1] >= 15); }; assert.deepEqual(order(q).filter(seen), was.filter(seen), 'a rating was read');
  console.log(JSON.stringify(out)); process.exit(0);
}
(async () => {
  const AHEAD = process.argv[2] != null ? +process.argv[2] : 4, N = +process.argv[3] || 4;
  const R = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => { const c = spawn(process.execPath, [__filename, 'league', 5 + i * 23, AHEAD], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', d => { t += d; }); c.on('exit', x => x ? no(new Error('league ' + i)) : ok(JSON.parse(t))); })));
  const all = k => R.flatMap(r => r[k]), pos = {}; R.forEach(r => Object.keys(r.pos).forEach(k => { pos[k] = (pos[k] || 0) + r.pos[k]; }));
  console.log(`${AHEAD} summers ahead, ${N} leagues: goes with what they really add ${mean(all('r')).toFixed(2)} (overall does ${mean(all('ro')).toFixed(2)}), the best man ${mean(all('top')).toFixed(1)}%, ${mean(all('same')).toFixed(1)} of 25 at the rank their overall gives, ${mean(R.map(r => r.keep)).toFixed(0)} of the 25 after 10 nights still there; a man ahead of a better overall wins ${(mean(all('passed')) * 100).toFixed(0)}% more; top tens ${JSON.stringify(pos)}`);
  assert(Math.min(...all('r')) > 0.7 && mean(all('r')) > mean(all('ro')), 'closer to the truth than the overall'); assert(mean(all('top')) > 60 && mean(all('top')) < 72); assert(mean(all('same')) < 13, 'just the overall again'); assert(mean(all('passed')) > 0.05, 'winners pass bigger names'); assert(Object.keys(pos).length >= 4);

  // a trade, a free agent, a save from before v142 (no last-season worth, a league fit without the positions)
  const st = S.cmNew({ seed: 9, noSave: true }); nights(st, 40); const old = cp(st); every(old).forEach(({ p }) => { if (p.im) p.im.length = 10; }); delete old.league.imf.f.per; sound(old, 'an old save'); nights(old, 3); sound(old, 'and on');
  const star = S.leagueLeaders(st)[0].player.id, v = S.winChance(st, S.findPlayer(st, star)).v, to = st.league.teams.find(t => !t.roster.some(p => p.id === star)).id; S.cmEdit(st, star, { dest: to }); assert.equal(S.winChance(st, S.findPlayer(st, star)).v, v, 'his results go with him');
  assert.equal(S.winChance(st, st.player), null);
  // a career: you are on the list by what you do too
  const c = S.newCareer({ name: 'Mo Rey', number: 8, position: 'PG', look: { skin: 1, hair: 'buzz', heightIn: 75, weightLb: 195, wingspanIn: 79 }, seed: 12, noSave: true }); const me = () => S.leagueLeaders(c).find(x => x.player.isMe);
  assert(me() && me().win.from === 'guess'); for (let i = 0; i < 20; i++) { c.player.energy = 90; S.startGame(c).simToEnd(); } assert(me().win.from === 'now' && me().win.g === 20 && me().rank > 0);
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
