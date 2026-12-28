// v155 overlooked stars, no browser: node tests/overlooked.js [seasons] [leagues]. Generated leagues, years of drafts: some of the best players were
// nobody's idea of a star at seventeen and went late or not at all, most were still known early, and the league has no more stars than it had. About a minute.
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), near = (a, lo, hi, m) => assert(a >= lo && a <= hi, `${m}: ${a} is not in ${lo}..${hi}`), copy = o => JSON.parse(JSON.stringify(o));
const db = new Map(); global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Co = require('../college.js'), St = require('../collegestory.js'), X = Co._, night = st => S.cmNight(st, { noSave: true, autoEnd: true }), all = st => st.league.teams.flatMap(t => t.roster);
if (process.argv[2] === 'league') {
  const st = S.cmNew({ seed: +process.argv[3], noSave: true }), YEARS = +process.argv[4], D = new Map(), n90 = [], pots = new Map(), news = { leap: 0, saw: 0 }; night(st);
  for (let y = 0; y < YEARS; y++) {
    for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night(st);
    all(st).forEach(p => { const d = p.draft; if (!d || !(d.s >= 1) || !p.col) return; const e = D.get(p.id) || { pick: d.pick, hr: p.col.hr, h: p.col.h, pk: 0, lp: null }; e.pk = Math.max(e.pk, p.ovr); e.age = p.age; D.set(p.id, e);
      if (p.lp) { if (!e.lp) { e.lp = p.lp; assert(p.lp[2] > p.lp[1] && p.lp[2] <= 97 && p.age - (st.season - p.lp[0]) <= 27, 'a young man, upward'); assert.equal(St.timeline(st, St.person(st, p.id)).filter(x => /^Made the leap/.test(x.t)).length, 1, 'on his page'); } assert.deepEqual(e.lp, p.lp, 'once in his life'); } });
    if (y >= 6) n90.push(all(st).filter(p => p.ovr >= 90).length);
    S.cmOffseason(st); (st.news || []).forEach(n => { const t = n.text || n.t || n; if (/^THE LEAP/.test(t)) news.leap++; if (/^NOBODY SAW/.test(t)) news.saw++; assert(!/undefined|NaN| {2}/.test(String(t)), t); });
  }
  process.stdout.write(JSON.stringify({ D: [...D.values()], n90, news }) + '\n', () => process.exit(0));
} else (async () => {
  // ---- the class: who is hidden, that it stays a secret, and that a save keeps it
  { const st = S.cmNew({ seed: 5, noSave: true }); night(st); const C = st.col; let lt = 0, star = 0, far = [];
    for (let s = 0; s < 8; s++) { const q = S.cmNew({ seed: 700 + s, noSave: true }); const w = Co.tick(q); w.hs.concat(w.pl).forEach(k => { if (k.T < 86) return; star++; if (!k.lt) return; lt++; assert(!k.gen); if (k.lt === 2) far.push(k.hr); const r = St.report(q, k); assert(!/overlook|sleeper|hidden/i.test(r)); }); }
    near(lt / star, 0.3, 0.7, 'stars nobody has noticed'); far.sort((a, b) => a - b); assert(far.length > 5 && far[far.length >> 1] > 45, 'a long way down the rankings: ' + far);
    const k = C.pl.find(x => x.y === 1 && !x.gen); k.lt = 2; const b = copy(st); Co.tick(b); assert.equal(X.index(b.col)[k.id].lt, 2, 'the save keeps it');
    const v = o => { X.rt(C).stock = null; return X.scout(C, Object.assign(Object.create(null), k, o)).v; }; assert(Math.abs(v({ lt: 2, T: 95 }) - v({ lt: 2, T: 88 })) < 0.01, 'the scouts cannot tell how good he will be'); X.rt(C).stock = null; }
  // ---- the leap: read from the man, not from the dice; and the commissioner's word stands
  { const st = S.cmNew({ seed: 9, noSave: true }), T0 = { id: 'x', abbr: 'X', name: 'X', roster: [] }; night(st); const kid = all(st).find(p => p.pot && p.age <= 21 && p.pot <= 80) || all(st).find(p => p.age <= 21); let n = 0, set = 0; const up = [];
    for (let i = 0; i < 1500; i++) { const mk = o => Object.assign(copy(kid), { id: 'q' + i, seed: i, age: 21, exp: i % 5, pot: 76, potX: 0, peak: undefined, col: null }, o), p = mk({}); delete p.peak; p.pot = Math.max(76, p.ovr); S._agePlayer(st, T0, p, null); if (p.lp) { n++; up.push(p.lp[2] - p.lp[1]); assert(p.pot >= p.lp[2]); } const q = mk({ potSet: 1 }); delete q.peak; S._agePlayer(st, T0, q, null); if (q.lp) set++; }
    assert.equal(set, 0, 'a potential the commissioner set stays'); near(n / 1500 * 5, 0.03, 0.14, 'one player in about fourteen, some time in five summers'); near(Math.min(...up), 3, 8, 'a small one'); near(Math.max(...up), 13, 20, 'a big one');
    const e = all(st).find(p => p.age <= 22 && p.ovr < 80); S.cmEdit(st, e.id, { pot: 90 }); assert.equal(e.pot, 90); assert.equal(e.potSet, 1); }
  // ---- years of it
  const Y = +process.argv[2] || 16, N = +process.argv[3] || 4, R = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => { const c = spawn(process.execPath, [__filename, 'league', 41 + i * 13, Y], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', d => { t += d; }); c.on('close', x => x ? no(new Error('league ' + i)) : ok(JSON.parse(t))); })));
  const D = R.flatMap(r => r.D), B = D.filter(p => p.pk >= 88), f = c => B.filter(c).length / B.length, n90 = R.flatMap(r => r.n90), a90 = n90.reduce((a, b) => a + b, 0) / n90.length, L = D.filter(p => p.lp), pc = x => Math.round(x * 100) + '%';
  console.log(`${N} leagues, ${Y} seasons: ${B.length} drafted players became stars (88+). Top-10 recruits ${pc(f(p => p.hr && p.hr <= 10))}, outside the top 40 ${pc(f(p => !p.hr || p.hr > 40))}; top-three picks ${pc(f(p => p.pick && p.pick <= 3))}, 15th or later or undrafted ${pc(f(p => !p.pick || p.pick > 14))}. ${L.length} leaps, ${L.filter(p => p.pk >= 88).length} of them to stardom. ${a90.toFixed(1)} players at 90 a season. News: ${JSON.stringify(R.map(r => r.news))}`);
  near(f(p => p.hr && p.hr <= 10), 0.3, 0.72, 'top-10 recruits among the stars'); assert(f(p => !p.hr || p.hr > 40) >= 0.05, 'and some nobody ranked'); near(f(p => p.pick && p.pick <= 3), 0.18, 0.55, 'top-three picks among the stars'); near(f(p => !p.pick || p.pick > 14), 0.14, 0.5, 'stars who went late'); near(a90, 10, 21, 'players at 90 or better'); assert(L.length >= N * Y * 0.8 && L.some(p => p.pk >= 88)); assert(R.some(r => r.news.leap) && R.some(r => r.news.saw), 'and the news says so');
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
