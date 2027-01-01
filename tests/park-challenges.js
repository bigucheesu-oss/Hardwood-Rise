// v170: node tests/park-challenges.js [seed] [seasons ahead]. Challenging the best players who are off today to a 1v1 at the park
// (challenge.js + days.js), what everybody wears there (designer.js) and how they play there (the park layer in match.js), on
// this league and on a generated one years later. No browser, about a minute.
'use strict';
const assert = require('node:assert/strict'), root = require('path').join(__dirname, '..') + '/', db = new Map(), seed = +process.argv[2] || 5, YEARS = process.argv[3] == null ? 6 : +process.argv[3];
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + 'sim.js'), Match = require(root + 'match.js'), Coach = require(root + 'coach.js'), log = [];
const LAB = ['LIKELY', 'MAYBE', 'LONG SHOT'], avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

function league(st, tag) {
  global.window = global; global.HR = { Sim: S }; ['days', 'endorse', 'challenge', 'designer'].forEach(f => { delete require.cache[require.resolve(root + f + '.js')]; require(root + f + '.js'); });
  const D = HR.Days, C = HR.Challenge, T = st.league.teams, me = T[3], P = st.player = { name: 'Test Man', teamId: me.id, energy: 100, fame: 50, fans: 3e6, cash: 1e6, look: {}, attrs: {}, traits: {} };
  const real = S.nextGame; let gm = null; S.nextGame = () => gm; const phase = st.phase, slate0 = st.slate; st.phase = 'regular'; st.days = null; delete st.love;
  const tot = {}, kinds = {}; let kept = 0, due = 0, stood = 0;
  st.schedule = Array.from({ length: 60 }, (_, i) => ({ opp: T[(i * 7 + 5) % T.length].id === me.id ? T[0].id : T[(i * 7 + 5) % T.length].id, home: i % 2 === 0, played: false }));
  const next = () => { const i = st.schedule.findIndex(g => !g.played); gm = i < 0 ? null : { opp: S.team(st, st.schedule[i].opp), home: st.schedule[i].home, label: '', week: i + 1 }; }; next();
  const DD = D.ensure(st), LV = { rookie: [4, 3e4], name: [45, 2.5e6], star: [95, 2e7] }, K = Object.keys(LV), promised = {};
  for (let day = 0; day < 54; day++) {
    st.schedule[day].played = true; next(); D.afterGame(st, null); P.energy = 100; assert(D.isOff(st)); const lv = K[day % 3]; [P.fame, P.fans] = LV[lv];
    const n = DD.n, L = C.available(st), on = new Set(); D.gamesToday(st).forEach(g => { on.add(g.home.id); on.add(g.away.id); });
    const top = T.flatMap(t => t.roster).sort((a, b) => b.ovr - a.ovr).slice(0, 48).map(p => p.id);
    assert(L.length >= 4 && L.length <= 40, tag + ' ' + L.length + ' around');
    L.forEach((x, i) => { assert(x.team.roster.some(p => p.id === x.id) && x.team.id !== me.id, 'somebody else\'s player'); assert(!on.has(x.team.id), x.p.name + ' has a game tonight'); if (!x.due) assert(top.includes(x.id), 'one of the best'); assert(LAB.includes(x.word)); if (i && !L[i - 1].due) assert(L[i - 1].ovr >= x.ovr, 'best first'); });
    assert.deepEqual(C.available(st).map(x => x.id), L.map(x => x.id), 'the same list all day');
    // the day you two picked has come (or he has left the league)
    (promised[n] || []).forEach(id => { const x = L.find(q => q.id === id); assert(x && x.due && C.canPlay(st, id) === null, 'he is there on the day'); const e = D.extra(st); assert(e.k === 'chal' && e.id === id && !/undefined|null/.test(e.title + e.sub), 'and it is on the home screen'); due++; });
    if ((promised[n] || []).length && day % 2) { const id = promised[n][0], f0 = P.fans, r = D.doAct(st, 'chal', { pid: id, res: { won: day % 4 === 1, us: 11, them: 6 } }, { q: 0.8, text: 'x' }); assert(r.ok, r.why); kept++; assert(P.fans > f0 && r.extra.rec[0] + r.extra.rec[1] > 0); assert.equal(C.canPlay(st, id) === null, false, 'once a night'); }
    L.forEach(x => { if (x.state) return; const a = C.ask(st, x.id), b = C.ask(st, x.id); assert.deepEqual(a, b, 'one answer a day'); const t = tot[lv] = tot[lv] || { yes: 0, later: 0, ghost: 0, full: 0 }; t[a.a]++; assert(!/undefined|\{|NaN/.test(a.ask + (a.t || '')), a.t);
      if (a.a === 'yes') { assert(D.canUse(st, 'night') && x.team.id !== gm.opp.id, 'not when the night is gone, not the night before you play him'); assert.equal(C.canPlay(st, x.id), null); }
      if (a.a === 'later') { const pl = C.plans(st).find(q => q.id === x.id); assert(pl && pl.n > n); const w = D.week(st, 13).find(q => q.chal && q.chal.id === x.id); assert(w && w.off && w.d === a.d && D.dayWord(st, w.d) === a.day, 'the day he said is the day on the calendar'); (promised[pl.n] = promised[pl.n] || []).push(x.id); }
      if (a.a === 'ghost') { assert(!a.t); assert.equal(C.available(st).find(q => q.id === x.id).state, 'ghost'); } });
    assert(C.plans(st).length <= 3 && new Set(C.plans(st).map(x => x.n)).size === C.plans(st).length, 'one run a night');
    const waiting = C.plansOn(st, n).length, z = D.sleep(st); if (waiting) { stood++; assert(z.chal && /./.test(z.chal.t), 'he tells you about it'); }
  }
  assert(due > 8 && kept > 2 && stood > 2, `${tag} dates came round: ${due} ${kept} ${stood}`);
  const sh = k => { const t = tot[k], s = t.yes + t.later + t.ghost + t.full; return [t.yes / s, (t.later + t.full) / s, t.ghost / s]; }, r = sh('rookie'), m = sh('name'), s = sh('star');
  assert(r[2] > 0.6 && r[2] > m[2] && m[2] > s[2] && s[2] < 0.25, 'fame stops the ghosting ' + [r[2], m[2], s[2]]); assert(r[0] < m[0] && m[0] < s[0] && s[0] > 0.35, 'and gets you a yes ' + [r[0], m[0], s[0]]);
  log.push(`${tag} yes/later/ghost: unknown ${r.map(x => x.toFixed(2))} known ${m.map(x => x.toFixed(2))} famous ${s.map(x => x.toFixed(2))}`);
  // traded to another team, traded to yours, out of the league, a new season
  D.afterGame(st, null); const x = C.available(st).filter(q => !q.state)[0], pl = { id: x.id, n: DD.n + 1, s: st.season, name: x.p.name }; C.plans(st).push(pl);
  const from = x.team, to = T.find(t => t !== from && t !== me); from.roster.splice(from.roster.indexOf(x.p), 1); to.roster.push(x.p); assert(C.plans(st).some(q => q.id === x.id) && C.teamOf(st, x.id) === to, 'a trade does not break plans');
  to.roster.pop(); assert(!C.plans(st).some(q => q.id === x.id), 'retired'); from.roster.push(x.p); C.plans(st).push(pl); st.season++; assert.equal(C.plans(st).length, 0, 'a new season'); st.season--;
  // ---- the clothes
  const J = HR.Designer, all = T.flatMap(t => t.roster).sort((a, b) => b.ovr - a.ovr), price = c => { const q = J.LIST.find(i => i.fit.tee === c.tee && (i.fit.tex || '') === (c.tex || '') && i.slot === 'top'), w = J.LIST.find(i => i.fit.pants === c.pants && i.slot === 'bottom'); return (q ? q.price : 90) + (w ? w.price : 80); };
  const day = (ps, d) => ps.map(p => J.outfit(p, { day: d, not: '#f2f0ea' }).casual), key = c => JSON.stringify(c), rich = [...all].sort((a, b) => J.means(b).w - J.means(a).w), lo = rich.slice(-60), hi = rich.slice(0, 60), med = a => a.sort((x, y) => x - y)[a.length >> 1];
  const one = day(all, 1), two = day(all, 2), uniq = new Set(one.map(key)).size; assert(uniq > all.length * 0.6, 'different clothes: ' + uniq + ' of ' + all.length); assert.deepEqual(day(all.slice(0, 20), 1).map(key), one.slice(0, 20).map(key), 'the same all day');
  assert(one.filter((c, i) => key(c) !== key(two[i])).length > all.length * 0.85, 'something else next time'); assert(!one.some(c => c.tee === '#f2f0ea' && c.pants === '#3d5f95'), 'nobody in the white tee and blue jeans');
  const ph = med(day(hi, 1).map(price)), pl2 = med(day(lo, 1).map(price)); assert(ph > pl2 * 6, `money shows: ${ph} ${pl2}`); const tastes = {}; all.slice(0, 60).forEach(p => { const t = J.taste(p); tastes[t] = (tastes[t] || 0) + 1; }); assert(Object.keys(tastes).length >= 4 && Math.max(...Object.values(tastes)) < 40, JSON.stringify(tastes));
  const by = {}; all.slice(0, 80).forEach(p => { for (let d = 0; d < 6; d++) { const c = J.outfit(p, { day: d }).casual, k = J.taste(p); (by[k] = by[k] || []).push(parseInt(c.tee.slice(1, 3), 16) * 0.3 + parseInt(c.tee.slice(3, 5), 16) * 0.59 + parseInt(c.tee.slice(5, 7), 16) * 0.11); } }); if (by.cold && by.flash) assert(avg(by.cold) < avg(by.flash), 'the cold ones wear black');
  log.push(`${tag} ${uniq}/${all.length} different fits, typical price ${ph} against ${pl2}, ${JSON.stringify(tastes)}`);
  S.nextGame = real; st.phase = phase; st.slate = slate0; delete global.window; delete global.HR;
}
// ---- nobody stands there: the man with the ball at the park is doing something with it, whoever he is
function iso(st, tag) {
  const all = st.league.teams.flatMap(t => t.roster).sort((a, b) => b.ovr - a.ovr), out = [];
  [[2, 30], [90, 120], [200, 240], [all.length - 60, all.length - 20]].forEach(([a, b], ti) => { let idle = 0, held = 0;
    for (let n = 0; n < 5; n++) { const cp = i => JSON.parse(JSON.stringify(all[i])), us = [cp(60 + n * 5)], them = [cp(a + Math.floor((b - a) * n / 5))]; us[0].isMe = true; us[0].id = 'me'; let sd = n * 77 + ti * 13 + 1, done = false; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const m = new Match({ us, them, coach: Coach, qlen: 180, street: { to: 11 }, rnd, onEvent(t, o) { if (t === 'buzzer' && o.final) done = true; } }); m.autoMe = true;
      for (let i = 0; i < 60 * 60 * 8 && !done; i++) { m.tick(1 / 60); const H = m.ball.holder; if (m.phase === 'live' && H && H.team === 1 && !m._stCheck) { held++; if (Math.hypot(H.vx, H.vz) < 0.7 && !H.ai && !H.drive && !H.act && !H.postUp && !H.post) idle++; } } }
    out.push(idle / Math.max(1, held)); });
  log.push(`${tag} standing with the ball: star ${out.map(x => x.toFixed(2)).join(', ')} bench`); out.forEach((x, i) => assert(x < 0.2, `${tag} tier ${i} stands there ${x.toFixed(2)} of the time`)); return out;
}
const st = S.cmNew({ seed, noSave: true }); iso(st, 'now'); league(st, 'now');
const s2 = S.cmNew({ seed: seed + 1, noSave: true }); for (let y = 0; y < YEARS; y++) { for (let i = 0; i < 400 && s2.phase !== 'offseason'; i++) S.cmNight(s2, { noSave: true, autoEnd: true }); S.cmOffseason(s2); }
iso(s2, 'year ' + YEARS); league(s2, 'year ' + YEARS);
console.log(log.join('\n')); console.log('park challenges: ok');
