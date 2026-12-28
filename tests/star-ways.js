// v149 stars who aren't there to score: node tests/star-ways.js [summers ahead] [leagues]
// About a minute. Generated leagues years down the road (one process each), three seasons of each:
//   there are pass-first stars (about 15 points and 10 or more assists) and defensive stars (under 21 points, steals and blocks), a few a season,
//   but most stars are still scorers and the best players of the league are no better than they were
//   their teams win at least as much as the teams of a scorer who is as good, and they get picked: All-Stars, All-League, and a defender is DPOY now and then
//   whoever is called one has the ratings for it, and when the commissioner takes those away he isn't one any more
//   played live, a pass-first star with a handle runs the team: he has more assists than anybody else on it and isn't its top scorer
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, String(v)), removeItem: k => db.delete(k) };
const Sim = require('../sim.js'), Coach = require('../coach.js');   // (the whole league first, college and all; the modules a game needs are loaded after it)
const play = () => { global.window = global; global.HR = { Sim, Coach }; ['tools', 'impact', 'badges', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match'].forEach(f => { const m = require('../' + f + '.js'); if (f === 'coach') HR.Coach = m; }); };
const S = Sim, C = Coach, mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), near = (v, lo, hi, m) => assert(v >= lo && v <= hi, `${m}: ${v.toFixed(2)} is not in ${lo} to ${hi}`);
const YEARS = 3, KEYS = ['pts', 'reb', 'ast', 'stl', 'blk'];

if (process.argv[2] === 'league') {
  const seed = +process.argv[3], ahead = +process.argv[4], st = S.cmNew({ seed, noSave: true }), rows = [], live = [];
  const until = stop => { for (let g = 0; g < 400 && !stop(); g++) S.cmNight(st, { noSave: true, autoEnd: true }); };
  for (let y = 0; y < ahead + YEARS; y++) {
    until(() => st.phase !== 'regular');
    if (y >= ahead) {
      const b = st.broadcast.ids, stars = st.league.allStars && st.league.allStars.ids || [];
      st.league.teams.forEach(t => t.roster.forEach(p => {
        const a = S.seasonAvg(st, p); if (!a || a.g < 45) return;
        rows.push({ way: p.way || '', s: S.skill(p), o: p.ovr, pos: p.pos, pass: p.attrs.pass, j: S.jobsOf(p.attrs), w: t.w, min: a.min, l: KEYS.map(k => a[k]), as: stars.includes(p.id), al: [3, 4, 5].some(i => b[i].includes(p.id)), dpoy: b[1].includes(p.id) });
      }));
    }
    until(() => st.phase === 'offseason'); S.cmOffseason(st);
  }
  play();
  // live: five short games of the best pass-first star's team
  const five = t => S.teamRotation(st, t.id).map(r => t.roster.find(p => p.id === r.starter.id)), plan = t => { const share = {}; S.teamRotation(st, t.id).forEach(r => [r.starter, r.backup].forEach(q => { if (q) share[q.id] = q.share; })); return Object.assign({}, C.planFor(t), { share, freed: {} }); };
  const led = st.league.teams.map(t => ({ t, p: t.roster.find(p => p.id === C.planFor(t).lead) })).filter(x => x.p && x.p.attrs.dribble >= 80 && five(x.t).includes(x.p)).sort((a, b) => S.skill(b.p) - S.skill(a.p))[0];
  if (led) for (let n = 0; n < 5; n++) {
    let s = n * 7919 + 13; const b = st.league.teams[(n * 7 + 3) % 30]; if (b === led.t) continue;
    const m = new HR.Match({ us: five(led.t), them: five(b), coach: C, plans: { us: plan(led.t), them: plan(b) }, qlen: 240, rnd: () => (s = (s * 16807) % 2147483647) / 2147483647 });
    for (let i = 0; i < 400000 && !m.done; i++) m.tick(1 / 30);
    live.push(m.teams[0].p.map(p => ({ me: p.id === led.p.id, big: p.big, ast: p.line.ast, pts: p.line.pts })));
  }
  process.stdout.write(JSON.stringify({ rows: rows.filter(x => x.s >= 78 || x.l[2] >= 10), live }) + '\n', () => process.exit(0)); return;
}

(async () => {
  const AHEAD = process.argv[2] != null ? +process.argv[2] : 8, N = +process.argv[3] || 4;
  const R = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => {
    const c = spawn(process.execPath, [__filename, 'league', 29 + i * 17, AHEAD], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', d => { t += d; }); c.on('close', x => x ? no(new Error('league ' + i)) : ok(JSON.parse(t.trim().split('\n').pop())));
  })));
  const A = R.flatMap(r => r.rows), seasons = N * YEARS, of = (w, lo, hi) => A.filter(x => x.way === w && x.s >= lo && x.s <= (hi || 99) && x.min >= 28), line = L => KEYS.map((k, i) => mean(L.map(x => x.l[i])).toFixed(1)).join('/'), pct = (L, k) => mean(L.map(x => x[k] ? 1 : 0)) * 100;
  const show = (n, L) => console.log(`  ${n.padEnd(22)} ${(L.length / seasons).toFixed(1)} a season  ${line(L)}  ${mean(L.map(x => x.w)).toFixed(0)} wins  All-Star ${pct(L, 'as').toFixed(0)}%  All-League ${pct(L, 'al').toFixed(0)}%  DPOY ${pct(L, 'dpoy').toFixed(0)}%`);
  const pass = of('pass', 84), stop = of('stop', 84), sc = of('', 84), dime = A.filter(x => x.l[2] >= 10 && x.l[0] <= 18);
  console.log(`${AHEAD} summers ahead, ${N} leagues, ${YEARS} seasons each (points/rebounds/assists/steals/blocks)`); show('pass-first, 84+', pass); show('defensive, 84+', stop); show('everybody else, 84+', sc); show('10+ ast, 18- pts', dime);
  near(dime.length / seasons, 0.8, 6, 'seasons of 10 assists on 18 points or fewer'); near(pass.length / seasons, 1, 7, 'pass-first stars'); near(stop.length / seasons, 2, 11, 'defensive stars');
  assert(sc.length > 1.5 * (pass.length + stop.length), 'most stars are still scorers');
  near(mean(pass.map(x => x.l[0])), 11, 19, 'what a pass-first star scores'); near(mean(pass.map(x => x.l[2])), 8, 14, 'his assists'); near(mean(stop.map(x => x.l[0])), 12, 21, 'what a defensive star scores'); near(mean(stop.map(x => x.l[3] + x.l[4])), 2.2, 5, 'his steals and blocks');
  const mid = of('', 85, 89), wayMid = of('pass', 85, 89).concat(of('stop', 85, 89));
  near(mean(wayMid.map(x => x.w)) - mean(mid.map(x => x.w)), -3, 16, 'wins, next to a scorer who is as good'); near(pct(wayMid, 'as') - pct(mid, 'as'), -20, 60, 'All-Star picks, next to a scorer who is as good');
  assert(pct(stop, 'dpoy') > 4, 'a defensive star is DPOY now and then'); near(A.filter(x => x.s >= 90).length / seasons, 3, 14, 'players at 90 and up');
  A.filter(x => x.way && x.s >= 80).forEach(x => { if (x.way === 'stop') assert(Math.max(x.j[3], x.j[4]) >= x.s - 4, 'a defensive star who can\'t defend: ' + JSON.stringify(x)); else assert(x.pass >= x.s - 12, 'a pass-first star who can\'t pass: ' + JSON.stringify(x)); });
  const G = R.flatMap(r => r.live), me = G.map(g => g.find(p => p.me)), best = G.map(g => Math.max(...g.filter(p => !p.me).map(p => p.ast))), top = G.map(g => Math.max(...g.map(p => p.pts)));
  console.log(`  live, ${G.length} short games: he has ${mean(me.map(p => p.ast)).toFixed(1)} assists and ${mean(me.map(p => p.pts)).toFixed(1)} points, the next man ${mean(best).toFixed(1)} assists, the top scorer ${mean(top).toFixed(1)} points`);
  if (G.length) { assert(mean(me.map(p => p.ast)) > mean(best), 'the pass-first star leads his team in assists'); assert(mean(me.map(p => p.pts)) < mean(top), 'and is not there to outscore everybody'); }

  // ---- the commissioner takes away what made him one
  const st = S.cmNew({ seed: 5, noSave: true }); for (let y = 0; y < 2; y++) { for (let g = 0; g < 400 && st.phase !== 'offseason'; g++) S.cmNight(st, { noSave: true, autoEnd: true }); S.cmOffseason(st); }
  const all = st.league.teams.flatMap(t => t.roster), p = all.filter(q => q.way === 'stop').sort((a, b) => S.skill(b) - S.skill(a))[0], q = all.filter(x => S.starWay(x) === 'pass')[0];
  assert(p, 'no defender in the league'); S.cmEdit(st, p.id, { attrs: { perD: 40, intD: 40, steal: 40, block: 40 } }); assert(!p.way && S.starWay(p) === null, 'still called a defender');
  if (q) { S.cmEdit(st, q.id, { name: 'Somebody Else' }); assert.equal(q.way, 'pass', 'a new name changes nothing'); }
  console.log('star-ways: ok');
})().catch(e => { console.error(e); process.exit(1); });
