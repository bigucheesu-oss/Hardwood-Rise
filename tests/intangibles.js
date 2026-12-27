// v138 Intangibles, plus-minus, and coaches and GMs who go by results: node tests/intangibles.js [summers ahead] [leagues]
// Takes about a minute: generated leagues years down the road (one process each), then a save from before v138, a career and a live game.
//   the example: two players rated 90 with the same stats, one on a top seed, one missing the playoffs, end about 4 overall apart
//   overall is the ratings plus Intangibles, everywhere, and only the ratings win games, grow and decline: the league stays as balanced
//   a coach and a GM think more of the man with the results, and less of one who only has the ratings
'use strict';
const assert = require('node:assert/strict'), path = require('path'), { spawn } = require('node:child_process'), root = path.join(__dirname, '..');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, String(v)), removeItem: k => db.delete(k) };
const S = require('../sim.js'), I = require('../impact.js'), FO = S.FO, mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), cp = o => JSON.parse(JSON.stringify(o));
const near = (v, lo, hi, m) => assert(v >= lo && v <= hi, `${m}: ${v.toFixed(2)} is not in ${lo} to ${hi}`), every = st => st.league.teams.flatMap(t => t.roster.map(p => ({ p, t })));
const until = (st, stop) => { for (let g = 0; g < 400 && !stop(); g++) S.cmNight(st, { noSave: true, autoEnd: true }); };
const sound = (st, tag) => every(st).forEach(({ p }) => {
  assert.equal(S.skill(p), S.ovrFor(p.attrs, p.pos), tag + ' ratings ' + p.name); assert(Number.isFinite(p.ovr) && p.ovr >= 25 && p.ovr <= 99, tag + ' ovr');
  if (p.itg != null) { assert(p.itg >= 25 && p.itg <= 99 && Math.abs(p.eye) <= 16, tag + ' ' + p.name + ' ' + p.itg + ' ' + p.eye); near(S.skill(p) + I.bonus(p.itg) - p.ovr, -9, 9, tag); if (p.ovr < 99) assert.equal(p.ovr, S.skill(p) + I.bonus(p.itg)); }
});

if (process.argv[2] === 'league') {
  const seed = +process.argv[3], ahead = +process.argv[4], st = S.cmNew({ seed, noSave: true }), out = { top: [], miss: [], hi: [], lo: [], n90: [], n94: [], best: [], worst: [], mvp: [], pay: [], trust: [] };
  for (let y = 0; y < ahead + 2; y++) {
    until(st, () => st.phase !== 'regular');
    if (y >= ahead) {
      sound(st, 'season ' + st.season);
      const rank = [...st.league.teams].sort((a, b) => b.w - a.w), all = every(st).filter(({ p }) => { const a = S.seasonAvg(st, p); return a && a.g >= 40; });
      out.best.push(rank[0].w); out.worst.push(rank[29].w); out.n90.push(all.filter(x => x.p.ovr >= 90).length); out.n94.push(all.filter(x => x.p.ovr >= 94).length);
      out.hi.push(Math.max(...all.map(x => x.p.ovr))); out.lo.push(mean(all.map(x => x.p.ovr - S.skill(x.p))));
      all.forEach(({ p, t }) => {
        const V = S.intangibles(st, p.id), r = rank.indexOf(t); assert(V && V.rows.length === 4 && V.word && V.ovr === p.ovr); assert(!/undefined|NaN/.test(JSON.stringify(V)));
        if (S.skill(p) >= 82 && Math.abs(V.rows[0].v) <= 4) (r < 4 ? out.top : r >= 20 ? out.miss : []).push(p.ovr - S.skill(p));   // a star whose stats are what his ratings promise
        // the same man with nothing to his name: what do his results do to his price and to his coach?
        if (S.skill(p) >= 74 && p.age < 32 && Math.abs(p.eye) >= 3) { const q = Object.assign({}, p, { eye: 0 }), a = FO.marketValue(st, p, 3), b = FO.marketValue(st, q, 3); out.pay.push([p.eye, a / b]); }
      });
    }
    until(st, () => st.phase === 'offseason'); S.cmOffseason(st);
  }
  sound(st, 'after the summer'); console.log(JSON.stringify(out)); process.exit(0);
}

// ---- plus-minus: five men share every point, so a side adds up to five times the margin; and the better man has the better number
{
  let s = 5; const dice = () => (s = (s * 16807) % 2147483647) / 2147483647, sum = [0, 0]; let n = 0;
  for (let g = 0; g < 400; g++) {
    const min = [36, 34, 34, 32, 30, 22, 18, 14, 12, 8], rows = min.map((m, i) => ({ min: m, gs: i < 5 ? 1 : 0, pl: { sk: i === 0 ? 92 : 76 }, pts: i === 0 ? 30 : Math.round(m * 0.45), reb: 4, ast: i === 0 ? 8 : 2, stl: 1, blk: 0, tov: 2, fgm: i === 0 ? 11 : 4, fga: i === 0 ? 21 : 9, tpm: 1, tpa: 3, ftm: 2, fta: 3, oreb: 1, dreb: 3 }));
    const mar = (g % 41) - 20; I.plusMinus(rows, mar, dice, p => p.sk); assert.equal(rows.reduce((a, r) => a + r.pm, 0), 5 * mar); assert(rows.every(r => Number.isInteger(r.pm) && Math.abs(r.pm) < 60));
    sum[0] += rows[0].pm; sum[1] += rows[1].pm; n++;
  }
  near((sum[0] - sum[1]) / n, 2, 12, 'the star\'s plus-minus over a teammate\'s');
}

(async () => {
  const AHEAD = process.argv[2] != null ? +process.argv[2] : 3, N = +process.argv[3] || 4;
  const R = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => {
    const c = spawn(process.execPath, [__filename, 'league', 31 + i * 17, AHEAD], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', d => { t += d; }); c.on('exit', x => x ? no(new Error('league ' + i)) : ok(JSON.parse(t.trim().split('\n').pop())));
  })));
  const all = k => R.flatMap(r => r[k]), top = mean(all('top')), miss = mean(all('miss')), up = all('pay').filter(x => x[0] > 0).map(x => x[1]), dn = all('pay').filter(x => x[0] < 0).map(x => x[1]);
  console.log(`${AHEAD} summers ahead, ${N} leagues: stars with the stats of their ratings, ${top >= 0 ? '+' : ''}${top.toFixed(1)} on a top four team (${all('top').length}), ${miss >= 0 ? '+' : ''}${miss.toFixed(1)} outside the playoffs (${all('miss').length})`);
  console.log(`  90+ overall ${mean(all('n90')).toFixed(1)}, 94+ ${mean(all('n94')).toFixed(1)}, highest ${Math.max(...all('hi'))}, wins ${mean(all('best')).toFixed(0)} to ${mean(all('worst')).toFixed(0)}; pay with results x${mean(up).toFixed(2)}, without x${mean(dn).toFixed(2)}`);
  assert(all('top').length >= 5 && all('miss').length >= 2, 'not enough stars to tell'); near(top, 2.2, 5.5, 'a star on a top team'); near(miss, -2, 1.8, 'a star who misses the playoffs'); near(top - miss, 2, 6, 'the two of them');
  near(mean(all('n90')), 5, 20, '90s'); near(mean(all('n94')), 1.5, 12, '94s'); near(mean(all('best')), 62, 77, 'best record'); near(mean(all('worst')), 9, 25, 'worst record'); near(mean(all('lo')), -0.8, 1.2, 'the league as a whole');
  assert(up.every(v => v >= 1) && dn.every(v => v <= 1)); near(mean(up), 1.08, 2, 'results are paid'); near(mean(dn), 0.4, 0.95, 'ratings alone are not');

  // ---- a save from before v138, half way through a season
  const st = S.cmNew({ seed: 77, noSave: true }); for (let i = 0; i < 45; i++) S.cmNight(st, { noSave: true });
  const old = cp(st), was = {}; every(old).forEach(({ p }) => { p.ovr = S.skill(p); ['ib', 'itg', 'eye', 'im'].forEach(k => delete p[k]); if (p.sx) ['r', 'p'].forEach(k => p.sx[k] && (p.sx[k].length = Math.min(p.sx[k].length, 16))); was[p.id] = p.ovr; });
  delete old.league.imf; delete old.impactModel; S.save(old); const now = S.cmLoad(); sound(now, 'an old save');
  assert(every(now).every(({ p }) => S.skill(p) === was[p.id]), 'the ratings are the same'); const moved = every(now).filter(({ p }) => p.ib).length; assert(moved > 60, 'the season so far counts: ' + moved);
  const same = every(now).map(({ p }) => [p, every(st).find(x => x.p.id === p.id).p]).filter(([a, b]) => a.itg != null && b.itg != null && S.skill(a) >= 80); near(mean(same.map(([a, b]) => Math.abs(a.itg - b.itg))), 0, 7, 'about what it would have been');
  const ovrs = every(now).map(({ p }) => p.ovr); S.save(now); assert.deepEqual(every(S.cmLoad()).map(({ p }) => p.ovr), ovrs, 'only once');
  for (let i = 0; i < 5; i++) S.cmNight(now, { noSave: true }); sound(now, 'and on');

  // ---- the commissioner gets the overall he types in, and a coach plays the man with the results
  const q = every(now).find(({ p }) => p.ib >= 2 && S.skill(p) < 88).p; S.cmEdit(now, q.id, { ovr: 88 }); assert.equal(q.ovr, 88); sound(now, 'edited');
  const T = now.league.teams[4], five = T.roster.slice().sort((a, b) => S.skill(b) - S.skill(a)), a = five.find((p, i) => five.slice(i + 1).some(x => x.pos === p.pos && S.skill(p) - S.skill(x) <= 4)), b = five.slice(five.indexOf(a) + 1).find(x => x.pos === a.pos);
  const minOf = p => { const P = S.teamPlan ? S.teamPlan(now, T.id) : require('../coach.js').planFor(T, T.roster), r = JSON.stringify(P.rotation || P); return r; };
  a.eye = -6; b.eye = 8; const w1 = minOf(b); a.eye = 6; b.eye = -4; assert.notEqual(w1, minOf(b), 'the coach did not notice');

  // ---- a career: your own number, your box scores, a live game
  const c = S.newCareer({ name: 'Mo Rey', number: 8, position: 'PG', look: { skin: 1, hair: 'buzz', heightIn: 75, weightLb: 195, wingspanIn: 79 }, seed: 12, noSave: true });
  const Match = require('../match.js'), Coach = require('../coach.js'), play = live => {
    c.player.energy = 90; const s = S.startGame(c);
    if (live) { let r = 9; const M = new Match({ us: s.lu.us, them: s.lu.them, plans: s.gplan, coach: Coach, qlen: 120, mc: true, rnd: () => (r = (r * 16807) % 2147483647) / 2147483647, rot: s.liveRot, onEvent() {} }); M.autoMe = true;
      for (let i = 0; i < 400000 && !M.done && M.phase !== 'final' && (live === 'all' || M.quarter < 2); i++) M.tick(1 / 30);
      const pl = M.result().players; [0, 1].forEach(t => { const mar = (M.score[0] - M.score[1]) * (t ? -1 : 1); assert.equal(pl.filter(p => p.team === t).reduce((x, p) => x + p.pm, 0), 5 * mar + 0, 'live plus-minus of side ' + t); }); M.applyTo(s); }
    s.simToEnd(); const B = S.boxScore(c); [[B.us, B.them], [B.them, B.us]].forEach(([x, y]) => assert.equal(x.rows.reduce((n, r) => n + (r.line.pm || 0), 0), 5 * (x.pts - y.pts), 'the box score adds up' + (live ? ' (live)' : '')));
  };
  play(); play('all'); for (let i = 0; i < 12; i++) play(i % 6 === 2);
  const V = S.intangibles(c, 'me'); assert(V.played && V.rows.length === 4); assert.equal(S.ovr(c.player), V.ovr); assert.equal(V.ovr, V.skill + V.bonus); assert(S.playerStats(c, 'me').seasons[0].avg.pm != null);
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
