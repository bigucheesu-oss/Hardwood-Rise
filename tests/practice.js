// v77 off days and practice: node tests/practice.js. Real careers, simmed season after season with the generated league,
// so the men on the floor are the ones who come along years from now. Checks that an off day is the gym or practice plus one
// invite, that dates only come on date nights, that the drills on the board fit you and last night, and that every drill
// plays through and pays off, for generated players of every build.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js');
// days.js, love.js and practice.js as the page loads them
global.window = global; global.HR = { Tend: require(root + '/tendencies.js'), College: require(root + '/college.js'), Sim: S, Tools: require(root + '/tools.js'), LoveGfx: { css: c => String(c), VENUES: {}, bodyLook: () => ({}) } }; global.document = { createElement: () => ({ getContext: () => ({}) }) };
for (const f of ['days', 'figure', 'figdraw', 'dateplaces', 'lovetext', 'lovearcs', 'love', 'lovedates', 'practice']) require(path.join(root, f + '.js'));
const Days = HR.Days, PR = HR.Practice, Love = HR.Love;
const FUTURE = +process.argv[2] || 6, clone = x => JSON.parse(JSON.stringify(x)), kinds = {}, tags = {}, lead = {}, drills = {};
const L0 = S.cmNew({ seed: 11 }), now = clone(L0.league.teams);
for (let y = 0; y < FUTURE; y++) { for (let i = 0; i < 400 && L0.phase !== 'offseason'; i++) S.cmNight(L0, { noSave: true, autoEnd: true }); S.cmOffseason(L0); }
// the off day itself, over whole seasons
for (const [pos, inch, seed] of [['PG', 74, 3], ['SG', 78, 4], ['SF', 80, 5], ['C', 85, 6]]) {
  const st = S.newCareer({ name: 'Test ' + pos, number: 5, position: pos, look: { skin: 1, hair: 'buzz', heightIn: inch, weightLb: 215, wingspanIn: inch + 4 }, seed });
  let n = 0, last = null, run = 0;
  for (let g = 0; g < 82 && st.phase === 'regular'; g++) {
    st.player.energy = 90; const gs = new S.GameSession(st, {}); gs.simToEnd();
    const D = Days.ensure(st); if (!D.off) { if (st.phase !== 'regular') break; Days.startOff(st); }
    n++;
    const e = Days.extra(st); assert(e, 'no invite'); assert(e.title && e.sub && !/undefined|\{\w+\}|NaN/.test(e.title + e.sub), e.title + ' ' + e.sub); kinds[e.k === 'act' ? e.id : e.k] = (kinds[e.k === 'act' ? e.id : e.k] || 0) + 1;
    if (e.k === 'date') assert(D.lday);
    run = last === e.k + (e.pid || e.id || '') ? run + 1 : 0; last = e.k + (e.pid || e.id || ''); assert(run < 2 || e.k === 'agent', 'the same invite three days running: ' + last + ' ' + JSON.stringify([D.day, D.exL, D.exM, D.lday, D.ag]));
    if (Love.list(st).length < 2) { const d = Love.deck(st, 3); d.cards.forEach(c => Love.swipe(st, c.c.id, 'r')); }
    const T = PR.today(st); assert.equal(T.picks.length, 3); assert.equal(new Set(T.picks.concat(T.rest).map(x => x.id)).size, PR.open(st).length);
    T.picks.forEach(p => { assert(!/undefined|NaN/.test(p.name + p.why + p.label)); tags[p.tag] = (tags[p.tag] || 0) + 1; }); lead[T.picks[0].id] = (lead[T.picks[0].id] || 0) + 1;
    if (T.picks[0].tag === 'LAST GAME') assert(PR.problems(st).length);
    assert.equal(Days.slotsLeft(st).day, 1); const r = PR.finish(st, T.picks[0].id, 0.7, true, (k, q) => S.train(st, k, q)); assert(r.ok, r.reason); assert.equal(Days.slotsLeft(st).day, 0); assert(!Days.canUse(st, 'day'));
    Days.sleep(st);
  }
  assert(n > 60, 'only ' + n + ' off days');
}
// every drill, for men from today's league and from years ahead
const later = L0.league.teams, me = p => Object.assign(clone(p), { isMe: true });
let games = 0;
assert(later.reduce((a, T) => a + T.roster.filter(p => now.some(N => N.roster.some(q => q.id === p.id))).length, 0) < later.reduce((a, T) => a + T.roster.length, 0) * 0.7, 'the later league is still today\'s');
for (const teams of [now, later]) teams.forEach((T, ti) => {
  const pl = T.roster[ti % Math.min(9, T.roster.length)], st = { player: Object.assign(clone(pl), { position: pl.pos, teamId: T.id }), rng: ti, season: 1, phase: 'regular', schedule: [], league: { teams }, teamId: T.id };
  PR.open(st).forEach((d, di) => {
    if ((ti + di) % 3) return;
    const s = PR.setup(st, d.id); assert.equal(s.coach.look.heightIn, 69); let seed = ti * 31 + di + 7, end = null; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const m = new Match({ us: [me(pl)], them: [s.coach], coach: Coach, mc: true, rnd, street: { to: 9999, prac: s.prac }, onEvent(t, o) { if (t === 'pcend') end = o; } }); m.autoMe = true;
    let i = 0; for (; i < 60 * 240 && !end; i++) m.tick(1 / 60);
    assert(end, d.id + ' never finished'); assert.equal(end.res.length, s.prac.n); assert(end.q >= 0 && end.q <= 1);
    const x = drills[d.id] = drills[d.id] || [0, 0]; x[0]++; x[1] += end.q; games++;
  });
});
assert.equal(Object.keys(drills).length, PR.DRILLS.length, 'some drill never came up');
Object.keys(drills).forEach(k => { const q = drills[k][1] / drills[k][0]; assert(q > 0.2 && q < 0.92, k + ' is ' + q.toFixed(2)); });
console.log('invites', JSON.stringify(kinds)); console.log('board', JSON.stringify(tags), JSON.stringify(lead));
console.log('drills', games, Object.keys(drills).map(k => k + ' ' + (drills[k][1] / drills[k][0]).toFixed(2)).join(', ')); console.log('OK');
