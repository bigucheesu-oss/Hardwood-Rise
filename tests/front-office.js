// v161 front offices that mind the money: node tests/front-office.js [seasons] [leagues]. About a minute, one process a league, on the players each league generates.
//   payrolls: the bill of the whole league stays level, few teams end a season over the line that costs the first-round pick, and those are mostly teams that win
//   tanking: only for a prospect worth it, only from teams going nowhere, never in the bottom three, never in the playoffs, never your own team
//   contracts: what a player wants (minutes, winning, home, a big city, money) moves what an offer is worth to him, and only heart takes a pay cut for a title
//   nobody good is thrown away, rosters are legal, and a save from before all this plays on
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), cp = o => JSON.parse(JSON.stringify(o));
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const S = require('../sim.js'), FO = require('../frontoffice.js'), W = require('../wants.js'), Co = require('../college.js'), mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const night = st => S.cmNight(st, { noSave: true, autoEnd: true });

if (process.argv[2] === 'league') {
  const st = S.cmNew({ seed: +process.argv[3], noSave: true }), L = st.league, Y = +process.argv[4], out = { over: [], win: [], med: [], tanks: [], weak: 0, sat: 0, champs: [], cuts: 0 };
  for (let y = 1; y <= Y; y++) {
    const seen = {};
    while (st.phase === 'regular') {
      night(st); if (st.phase !== 'regular') break;
      const T = S.standings(st), n = (st.schedule || []).filter(g => g.played).length;
      T.forEach((r, i) => {
        const k = r.team.fo.tank, off = FO.sitters(st, r.team) || []; if (!k || k.s !== st.season) return assert.equal(off.length, 0);
        assert(n >= Math.round(st.schedule.length / 2), 'nobody gives up before the middle of the season'); assert(off.length <= 3 && off.every(id => r.team.roster.some(p => p.id === id)));
        if (i >= 27) assert.equal(off.length, 0, 'nobody loses on purpose from the bottom three'); if (off.length) out.sat++;
        if (!seen[r.team.id]) { seen[r.team.id] = 1; const c = T.filter(x => S.confOf(x.team.id) === S.confOf(r.team.id)); assert(c.indexOf(r) >= 6, 'a team in the top six does not tank'); assert(Co.prospects(st, 3)[0].pc >= 87, 'and not for just anybody'); }
      });
    }
    out.tanks.push(Object.keys(seen).length);
    while (st.phase !== 'offseason') { L.teams.forEach(t => assert.equal(FO.sitters(st, t), null, 'everybody plays in the playoffs')); night(st); }
    const T = L.teams.slice().sort((a, b) => b.w - a.w), pay = T.map(t => FO.payroll(st, t, st.season)), over = pay.map((p, i) => p > FO.APRON1 ? i : -1).filter(i => i >= 0);
    if (y > 1) { out.over.push(over.length); out.win.push(...over); } out.med.push(pay.slice().sort((a, b) => a - b)[15]); out.champs.push(L.champions.at(-1).teamId);
    S.cmOffseason(st);
    L.teams.forEach(t => { assert(t.roster.length >= 13 && t.roster.length <= 15, t.id + ' has ' + t.roster.length); t.roster.forEach(p => { assert(p.ct && p.ct.amt <= FO.maxFor(p.exp || 0) + 1 || p.ct.start < st.season, p.name + ' over the max'); if (p.ct.cut && p.ct.start === st.season) { out.cuts++; assert(p.traits.compassion > 50 && p.ct.cut <= 24, 'a pay cut takes heart'); } }); });
    assert(!st.fo.log.some(e => e.s === st.season - 1 && e.k === 'waive' && /crunch/.test(e.txt) && (S.findPlayer(st, e.pid) || { ovr: 0 }).ovr >= 78), 'a good player was cut to make room');
    assert(st.fo.pool.filter(p => p.ovr >= 78 && p.age < 34).length === 0, 'a good player has no team');
  }
  process.send(out); process.disconnect();
} else {
  // what a player wants, on a generated league three seasons on
  const st = S.cmNew({ seed: 9, noSave: true }); for (let y = 0; y < 3; y++) { while (st.phase !== 'offseason') night(st); S.cmOffseason(st); }
  const L = st.league, ctx = t => FO._ctx(st, t), best = L.teams.slice().sort((a, b) => ctx(b).champ - ctx(a).champ)[0], worst = L.teams.slice().sort((a, b) => a.rating - b.rating)[0];
  const big = L.teams.find(t => t.fo.market === 'big' && ctx(t).champ < 0.02), small = L.teams.find(t => t.fo.market === 'small' && ctx(t).champ < 0.02);
  const men = L.teams.flatMap(t => t.roster).filter(p => p.ovr >= 74 && p.ovr <= 82 && p.age >= 24 && p.age <= 31).slice(0, 80), u = (p, t) => FO.offerUtility(st, p, { tid: t.id, amt: 20000, yrs: 3 }) / 20000;
  const as = (p, wn, tr) => Object.assign(cp(p), { wn, traits: Object.assign({}, p.traits, tr), rings: 0 }), diff = (a, b, A, B) => mean(men.map(p => (u(as(p, A), a) - u(as(p, A), b)) - (u(as(p, B), a) - u(as(p, B), b))));
  assert(diff(best, worst, [50, 50, 95, 50], [50, 50, 5, 50]) > 0.03, 'a player who wants to win leans to the contender');
  assert(diff(best, worst, [95, 50, 50, 50], [5, 50, 50, 50]) < 0, 'one who wants the money cares less who pays it');
  const fun = men.filter(p => W.of(p, 50).fun > 0.65), calm = men.filter(p => W.of(p, 50).fun < 0.35), pull = a => mean(a.map(p => u(p, big) - u(p, small))); assert(fun.length && calm.length && pull(fun) > pull(calm), 'nightlife');
  const deep = men.filter(p => ctx(best).list[5] && p.ovr < ctx(best).list[5].ovr - 1); if (deep.length) assert(mean(deep.map(p => u(as(p, [50, 95, 50, 50]), best) - u(as(p, [50, 5, 50, 50]), best))) < 0, 'the bench is no place for a man who wants minutes');
  men.forEach(p => { assert.equal(FO._cut(st, as(p, [50, 50, 90, 50], { compassion: 45 }), best), 0); assert(FO._cut(st, as(p, [50, 50, 90, 50], { compassion: 90 }), best) > FO._cut(st, as(p, [50, 50, 90, 50], { compassion: 90 }), worst)); assert(FO._cut(st, Object.assign(as(p, [50, 50, 90, 50], { compassion: 90 }), { rings: 3 }), best) < FO._cut(st, as(p, [50, 50, 90, 50], { compassion: 90 }), best)); });
  // how far a GM goes: no title shot, no second apron. An old team spends less than the same team young
  L.teams.forEach(t => { const b = FO.budgetOf(st, t); if (!FO._shot(st, t)) assert(b <= FO.APRON1, t.id + ' has no shot and plans for ' + b); assert(b <= FO.APRON2 + 26000); });
  { const o = cp(st), t = o.league.teams.find(x => x.id === best.id), y = FO.budgetOf(o, t); t.roster.slice(0, 4).forEach(p => { p.age = 34; }); FO._ctxBump(); assert(FO.budgetOf(o, t) <= y, 'an old contender starts saving'); FO._ctxBump(); }
  // a save from before v161 has none of this in it
  { const o = cp(st); delete o.fo.px; delete o.fo.tanks; o.league.teams.forEach(t => { delete t.fo.tank; delete t.fo.bill; t.roster.forEach(p => { delete p.wn; if (p.ct) delete p.ct.cut; }); }); FO._ctxBump(); for (let y = 0; y < 2; y++) { while (o.phase !== 'offseason') night(o); S.cmOffseason(o); } FO._ctxBump(); }
  const Y = +process.argv[2] || 9, N = +process.argv[3] || 4, seeds = [2, 7, 11, 33, 5, 21, 48, 3].slice(0, N);
  Promise.all(seeds.map(s => new Promise((ok, no) => { let r = null; spawn(process.execPath, [__filename, 'league', s, Y], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }).on('message', m => { r = m; }).on('exit', c => c || !r ? no(new Error('league ' + s)) : ok(r)); }))).then(R => {
    const all = k => R.flatMap(r => r[k]), over = mean(all('over')), med = mean(R.flatMap(r => r.med.slice(-3))), top = all('win').filter(i => i < 10).length / Math.max(1, all('win').length), tanks = all('tanks');
    console.log(`over $205M ${over.toFixed(1)} teams a season (most ${Math.max(...all('over'))}), ${Math.round(top * 100)}% of them top ten teams; median payroll of the last three seasons $${Math.round(med / 1000)}M; tanking ${mean(tanks).toFixed(1)} a season, none in ${tanks.filter(x => !x).length} of ${tanks.length}; ${mean(R.map(r => new Set(r.champs).size)).toFixed(1)} champions in ${Y} seasons; ${mean(R.map(r => r.cuts)).toFixed(1)} pay cuts a league`);
    assert(over >= 1 && over <= 8, 'teams over the line'); assert(top >= 0.55, 'they should be the good ones'); assert(med >= 165000 && med <= 203000, 'median payroll'); assert(mean(tanks) >= 1 && mean(tanks) <= 6); assert(tanks.some(x => !x), 'some years nobody does'); console.log('ok');
  }).catch(e => { console.error(e); process.exit(1); });
}
