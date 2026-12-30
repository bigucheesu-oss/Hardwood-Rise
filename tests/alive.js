// v164 a league that lives: node tests/alive.js [seasons] [leagues]. About a minute, one process a league, on the players each league generates.
//   games: the score is what the players made, box and minutes add up, and over a season what happens is as likely as the odds said
//   room for a story: somebody goes for 50 every season, nobody for 90; the best team mostly wins, not always
//   a role player: the best man of a bad team, in the same minutes next to two stars, scores less, not half as much
//   trades: nobody gives a star away, a GM who does his homework comes out ahead of one who doesn't, first-round picks change hands
//   belief stays within its limits, stories only tell what is in the books, and a save from before all this plays on
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), cp = o => JSON.parse(JSON.stringify(o));
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const S = require('../sim.js'), FO = require('../frontoffice.js'), H = require('../history.js'), mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const night = st => S.cmNight(st, { noSave: true, autoEnd: true });
const near = (v, lo, hi, m) => assert(v >= lo && v <= hi, `${m}: ${(+v).toFixed(2)} is not in ${lo} to ${hi}`);

if (process.argv[2] === 'league') {
  const st = S.cmNew({ seed: +process.argv[3], noSave: true }), L = st.league, Y = +process.argv[4], out = { max: [], n50: [], best: [], champ: [], trades: [], picks: 0, gave: [], tales: 0, odds: [], cast: [] };
  let hi = 0, n50 = 0, watch = {}; const g0 = H.game; H.game = function (st, p, tid, a) { if (a[3] >= 50) n50++; hi = Math.max(hi, a[3]); if (a[3] >= 45) watch[p.name] = Math.max(watch[p.name] || 0, a[3]); return g0.apply(this, arguments); };
  // a man's worth, by the ratings alone: the seasons left on his deal, what he can become
  const V = o => Math.max(0, Math.exp((o - 75) / 9) * 21 - 5.5), val = p => { let o = S.skill(p), v = 0; const n = Math.max(1, (p.ct ? p.ct.end : 0) - st.season + 1); for (let k = 0; k < Math.min(5, n + 1); k++) { v += (V(o) - (p.ct ? p.ct.amt / 1400 : 1)) * Math.pow(0.88, k); if (p.pot > o && p.age + k < 27) o += (p.pot - o) * 0.33; else if (p.age + k >= 32) o -= 1.5; } return v; };
  const hook = () => { let cur; const wrap = l => { if (!Object.prototype.hasOwnProperty.call(l, 'push')) Object.defineProperty(l, 'push', { value: function (x) {
    const men = l => l.map(id => S.findPlayer(st, id)).filter(Boolean), t = id => L.teams.find(q => q.id === id), got = men(x.aGot), gave = men(x.bGot), d = got.reduce((s, p) => s + val(p), 0) + x.bPk / 1000 - gave.reduce((s, p) => s + val(p), 0) - x.aPk / 1000;
    out.trades.push([t(x.a).gm.biz, d], [t(x.b).gm.biz, -d]); if (x.aPk || x.bPk) out.picks++;
    got.forEach(p => { if (S.skill(p) >= 88 && p.age <= 29 && p.ct && p.ct.end > st.season) out.gave.push([p.name, S.skill(p), p.age, Math.max(0, ...gave.map(S.skill)), x.aPk]); });
    return Array.prototype.push.call(this, x); } }); return l; }; cur = wrap(st.fo.trades || []); Object.defineProperty(st.fo, 'trades', { enumerable: true, configurable: true, get: () => cur, set: v => { cur = wrap(v || []); } }); };
  hook();
  for (let y = 1; y <= Y; y++) {
    hi = n50 = 0; watch = {}; while (st.phase === 'regular') night(st);
    out.best.push(Math.max(...L.teams.map(t => t.w))); while (st.phase !== 'offseason') night(st);
    const f = st.playoff.bracket.final; out.champ.push(f.winner === f.a ? f.seedA : f.seedB); out.max.push(hi); out.n50.push(n50);
    L.teams.forEach(t => assert(!t.bel || Math.abs(t.bel[1]) <= 0.5));
    const fm = S.findPlayer(st, L.champions.at(-1).fmvp[0]), lost = f.winner === f.a ? f.b : f.a; assert(fm.gl.some(g => g[0] === st.season && g[1] && g[2] === lost), 'the Finals MVP was not in the Finals: ' + fm.name);
    S.seasonStories(st, st.season).forEach(x => { out.tales++; assert(!/undefined|NaN|null| {2}/.test(x.head + x.text), x.head + ' ' + x.text); const m = /^(.*) scores (\d+)$/.exec(x.head); if (m) assert(watch[m[1]] >= +m[2], 'he never did: ' + x.head); });
    S.cmOffseason(st);
  }
  // ---- games, one by one, on these rosters
  const T = L.teams; for (let i = 0; i < 500; i++) {
    const a = T[i % 30], b = T[(i * 7 + 11) % 30]; if (a === b) continue; const p = S.simOdds(st, a, b, true), r = S._simGame(st, a, b, true); assert.notEqual(r.a, r.b); out.odds.push([p, r.aWin ? 1 : 0]);
    [['a', a], ['b', b]].forEach(([k, t]) => { const X = r.box[k], sum = q => X.reduce((s, l) => s + l[q], 0); assert.equal(sum('pts'), r[k]); assert.equal(sum('min'), 240 + 25 * r.ot); X.forEach(l => { assert.equal(l.pts, 2 * (l.fgm - l.tpm) + 3 * l.tpm + l.ftm); assert(l.fga >= l.fgm && l.tpa >= l.tpm && l.fta >= l.ftm && l.reb >= l.oreb); }); });
  }
  // ---- the same man, alone and next to two stars
  const stars = T.flatMap(t => t.roster).filter(p => S.skill(p) >= 90);
  T.map(t => ({ t, m: t.roster.find(p => S.skill(p) >= 79 && S.skill(p) <= 84) })).filter(x => x.m && x.t.rating < 72).slice(0, 3).forEach(({ t, m }) => {
    const keep = t.roster.slice(), per = () => { let p = 0, n = 0; FO._ctxBump(); t.roster.sort((x, y) => y.ovr - x.ovr); for (let i = 0; i < 130; i++) { const o = T[(i * 7 + 3) % 30]; if (o === t) continue; const l = S._simGame(st, t, o, i % 2 === 0).box.a.find(x => x.id === m.id); p += l.pts; n += l.min; } return p / n * 32; };
    const own = keep.filter(p => p !== m).sort((x, y) => S.skill(y) - S.skill(x)), two = stars.filter(p => p.pos !== m.pos && !keep.includes(p)).filter((p, i, l) => l.findIndex(q => q.pos === p.pos) === i).slice(0, 2).map(cp); if (two.length < 2) return;
    const alone = per(); t.roster = keep.filter(p => !own.slice(0, 2).includes(p)).concat(two); const next = per(); t.roster = keep; out.cast.push([alone, next]);
  });
  // ---- a save from before v164 has none of this in it
  const o = cp(st); o.league.teams.forEach(t => { delete t.bel; t.roster.forEach(p => { delete p.fm; }); }); delete o.league.par; delete o.league.fate; delete o.league.tales; for (let i = 0; i < 20; i++) night(o);
  process.send(out); process.disconnect();
} else {
  const Y = +process.argv[2] || 7, N = +process.argv[3] || 4;
  Promise.all([3, 14, 27, 58, 71, 90].slice(0, N).map(s => new Promise((ok, no) => { let r = null; spawn(process.execPath, [__filename, 'league', s, Y], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }).on('message', m => { r = m; }).on('exit', c => c || !r ? no(new Error('league ' + s)) : ok(r)); }))).then(R => {
    const all = k => R.flatMap(r => r[k]), tr = all('trades'), net = (lo, hi) => mean(tr.filter(x => x[0] >= lo && x[0] < hi).map(x => x[1])), od = all('odds'), fav = od.filter(x => x[0] >= 0.7 || x[0] <= 0.3).map(x => x[0] > 0.5 ? x : [1 - x[0], 1 - x[1]]), cast = all('cast');
    console.log(`${N} leagues, ${Y} seasons: most points ${Math.max(...all('max'))}, ${mean(all('n50')).toFixed(1)} games of 50 a season; best record ${mean(all('best')).toFixed(0)} wins; champions seeded ${all('champ').sort().join(' ')}`);
    console.log(`  favourites of ${(mean(fav.map(x => x[0])) * 100).toFixed(0)}% won ${(mean(fav.map(x => x[1])) * 100).toFixed(0)}%; the same man per 32 minutes: ${mean(cast.map(x => x[0])).toFixed(1)} alone, ${mean(cast.map(x => x[1])).toFixed(1)} next to two stars`);
    console.log(`  ${(tr.length / 2 / N / Y).toFixed(1)} trades a season, picks in ${mean(R.map(r => r.picks / r.trades.length * 200)).toFixed(0)}%; net worth a trade by the GM's Business: under 40 ${net(0, 40).toFixed(1)}, 40 to 60 ${net(40, 60).toFixed(1)}, over 60 ${net(60, 101).toFixed(1)}; ${mean(R.map(r => r.tales / Y)).toFixed(1)} stories a season`);
    near(Math.max(...all('max')), 58, 89, 'the most points in a game'); near(mean(all('n50')), 6, 34, '50 point games a season'); near(mean(all('best')), 60, 73, 'the best record');
    near(mean(fav.map(x => x[1])) - mean(fav.map(x => x[0])), -0.045, 0.045, 'the odds are honest'); near(mean(cast.map(x => x[1])) / mean(cast.map(x => x[0])), 0.68, 0.98, 'a role player next to stars');
    assert(net(60, 101) > net(0, 40), 'homework pays'); near(tr.length / 2 / N / Y, 8, 30, 'trades a season'); all('gave').forEach(g => assert(g[3] >= 74 || g[4] >= 25000, 'a star for nothing: ' + g)); console.log('ok');
  }).catch(e => { console.error(e); process.exit(1); });
}
