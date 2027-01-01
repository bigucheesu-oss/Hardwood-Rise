// v169 the off-day activities, no browser: node tests/off-day-activities.js [seed] [seasons ahead]. The rules under the gym, the
// arcade, the lanes, the golf, the clinic, the plunge and the film room (playsim.js, arcade.js), played by bots with the ratings of
// this league's players and of the generated ones years later. About a minute.
'use strict';
const assert = require('node:assert/strict'), db = new Map(), root = require('path').join(__dirname, '..');
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js'), P = require(root + '/playsim.js'), A = require(root + '/arcade.js'), DT = 1 / 60, seed = +process.argv[2] || 31, YEARS = process.argv[3] == null ? 6 : +process.argv[3];
const avg = a => a.reduce((x, y) => x + y, 0) / a.length, near = (v, a, b, m) => assert(v >= a && v <= b, `${m}: ${v} is not in ${a}..${b}`), log = [];

// ---- the gym
function lift(kind, str, i, eye) {   // a steady pair of hands: all the way down, all the way up, catches the lean eye seconds late
  const L = P.load(kind, str, i), g = new P.Lift({ kind, rel: L.rel, goal: L.goal, w: L.w, seed: 4 + i }); let down = true, late = [], c = 0;
  while (!g.over && c++ < 60 * 180) { if (g.h < 0.1) down = false; if (g.h > 0.98 && !down) { down = true; if (g.reps >= L.goal || g.tank < 0.1) { g.rack(); break; } } late.push(g.lean); const ln = late.length > eye * 60 ? late.shift() : 0;
    if (kind === 'bench') { let l = !down, r = !down; if (!down && g.hr - g.hl > 0.1) r = false; g.step(DT, { l, r }); } else g.step(DT, { y: down ? Math.max(0.05, g.h - 1.1 * DT) : 1, x: Math.max(-1, Math.min(1, ln * 2.4)) }); }
  assert(c < 60 * 180, 'a lift ends'); return g;
}
function gym(ps, tag) {
  const reps = [0, 1, 2].map(i => ['squat', 'bench'].map(k => lift(k, 70, i, 0.18))); reps.flat().forEach(g => near(g.q(), 0.05, 1, 'lift grade')); near(avg(reps.flat().map(g => g.q())), 0.55, 1, 'a good set');
  assert.equal(new P.Lift({ kind: 'squat', rel: 0.6, goal: 8, w: 200 }).q() < 0.2, true, 'nothing for nothing');
  const g0 = ps.map(p => ({ p, w: P.maxOf('squat', p.str) })); g0.sort((a, b) => a.p.str - b.p.str); assert(g0[0].w <= g0[g0.length - 1].w); near(g0[0].w, 200, 560, 'a human squat');
  ps.forEach(p => { const f = P.footwork(p.a.perD, p.spd), s = new P.Slides({ feet: f, seed: 3 }), par = s.par(); near(par, 9, 32, tag + ' slide par'); near(new P.Shots({ skill: p.a.three, seed: 1, spots: [{ x: 0, z: 5 }] }).skill, 25, 99, 'a shooter'); });
  const lo = new P.Slides({ feet: P.footwork(35, 45), seed: 3 }).par(), hi = new P.Slides({ feet: P.footwork(95, 92), seed: 3 }).par(); assert(hi > lo, 'quicker feet, a higher par');
  const shoot = (skill, err) => avg([1, 2, 3, 4].map(k => { const R = P.rng(k), g = new P.Shots({ skill, seed: k, T: 45, spots: [{ x: 0, z: 4.6 }, { x: 4, z: 5 }, { x: 0, z: 7.3 }] }); while (!g.over) { if (!g.ball && !g.wait) g.flick(1 + P.gauss(R) * err, P.gauss(R) * err * 0.3); g.step(DT); } return g.made / Math.max(1, g.shot); }));
  const a = shoot(45, 0.18), b = shoot(92, 0.18), c = shoot(70, 0.35), d = shoot(70, 0.06); assert(b > a + 0.1, `the shooter is not worse: ${a} ${b}`); assert(d > c + 0.2, `your hands matter: ${d} ${c}`); log.push(`shots 45:${a.toFixed(2)} 92:${b.toFixed(2)} wild:${c.toFixed(2)} steady:${d.toFixed(2)}`);
  const weave = (dr, late) => { const g = new P.Weave({ dribble: dr, cones: [3, 4.4, 5.8, 7.2, 8.6], x0: 2.3, x1: 9.7, T: 32, seed: 2 }), q = []; while (!g.over) { const G = g.gate(); q.push(G ? Math.max(-1, Math.min(1, (G.side * 0.5 - g.z) * 5)) : 0); g.step(DT, { z: late < 1 && q.length > late * 60 ? q.shift() : 0 }); } return g.q(); };
  const w = weave(60, 0.1), w0 = weave(60, 9); assert(w > 0.6 && w0 < 0.25, `weaving: ${w} against standing still ${w0}`);
}
// ---- the other things
function rest() {
  const score = skill => avg([...Array(12)].map((_, k) => { const R = P.rng(k + 7), g = new P.Lane({ seed: k + 1 }), fr = []; for (let f = 0; f < 5; f++) { fr[f] = []; g.rack(); while (!P.frameDone(fr[f], f === 4)) { const s = P.bowlAim(R, skill, g.pins); g.roll(s.x, s.ang, s.sp, s.hook); let c = 0; while (!g.ball.done && c++ < 900) g.step(DT); assert(g.ball.done, 'the ball gets there'); const n = g.down(); near(n, 0, 10, 'pins'); fr[f].push(n); g.sweep(); if (!g.standing()) g.rack(); } } const c = P.card(fr, 5); near(c[4], 0, 150, 'a five-frame score'); return c[4]; }));
  const lo = score(0.1), hi = score(0.95); near(lo, 25, 60, 'a bad bowler'); assert(hi > lo + 20, `a better bowler: ${hi} ${lo}`); log.push(`bowling ${lo.toFixed(0)} / ${hi.toFixed(0)}`);
  assert.deepEqual(P.card([[10], [10], [10], [10], [10, 10, 10]], 5), [30, 60, 90, 120, 150]); assert.deepEqual(P.card([[9, 1], [5, 0], [0, 0], [3, 4], [1, 1]], 5), [15, 20, 20, 27, 29]);
  P.HOLES.forEach((hole, i) => { const n = s => avg([1, 2, 3, 4, 5].map(k => { const g = new P.Hole({ hole, seed: k * 9 + i, wind: { x: (k - 3) * 2, z: 2 - k } }); let c = 0; while (!g.in && g.strokes < 14) { if (!g.v) g.bot(s); while (g.v && c++ < 60000) g.step(DT); } return g.strokes; })); const g = n(0.95), b = n(0.3); near(g, 1, hole.par + 2, hole.name + ' played well'); assert(b >= g - 0.3, hole.name + ': worse hands, more strokes'); });
  const fight = mine => { let w = 0; for (let k = 0; k < 8; k++) { const g = new A.Fight({ seed: k + 1, foe: { skill: 0.45 } }), ai = { t: 0, x: 0, b: {} }; let c = 0; while (!g.over && c++ < 60 * 400) { const sk = g.skill, a0 = g.ai; g.ai = ai; g.skill = mine; const inp = g.p && !g.post && g.pre <= 0 ? g.think(g.p[0], DT) : {}; g.ai = a0; g.skill = sk; g.step(DT, inp); g.ev.length = 0; } assert(g.over, 'a fight ends'); w += g.over.won ? 1 : 0; } return w; };
  const f0 = fight(0.1), f1 = fight(0.9); assert(f0 <= 3 && f1 >= 6, `the fighter: ${f0} and ${f1} of 8`); log.push(`fights ${f0} / ${f1} of 8`);
  const race = (steer, sk) => avg([1, 2, 3].map(k => { const g = new A.Race({ seed: k + 3, foe: { skill: sk } }); let c = 0; while (!g.over && c++ < 60 * 300) { const s = g.seg(g.pos + 15); g.step(DT, { x: steer ? -g.x * 3 + s.c * 0.14 * (g.v / 63) ** 2 : 0, b: { a: steer && g.nit > 0.3 } }); g.ev.length = 0; } assert(g.over, 'a race ends'); return g.over.place; }));
  const r1 = race(1, 0.5), r0 = race(0, 0.5); assert(r1 < r0, `steering wins races: ${r1} ${r0}`); for (let k = 0; k < 4; k++) { const g = new A.Crew({ seed: k + 1, foe: { skill: 0.5 } }); let c = 0; while (!g.over && c++ < 60 * 300) { g.step(DT, {}); g.ev.length = 0; } assert(g.over && g.over.place >= 1 && g.over.place <= 24, 'the storm ends it'); } log.push(`race ${r1} / ${r0}`);
}
// ---- the film: what is on the tape is what the man does
function film(st, tag) {
  global.window = global; global.HR = { Sim: S, Tend: require(root + '/tendencies.js'), College: require(root + '/college.js') }; const T = st.league.teams, mix = {}; let clips = 0, slow = 0;
  for (let n = 0; n < 5; n++) { const a = T[(n * 7 + 2) % T.length], b = T[(n * 7 + 9) % T.length], was = JSON.stringify([a.roster, b.roster]), s = S.exhibition(st, a.id, b.id), rk = s.lu.us.slice().sort((x, y) => y.ovr - x.ovr), F = new P.Film({ Match, us: s.lu.us, them: s.lu.them, plans: s.gplan, coach: Coach, ids: rk.slice(0, 3).map(p => p.id), seed: n + 1, n: 6 }), t0 = Date.now(); let big = 0; while (true) { const t = Date.now(), d = F.step(14); big = Math.max(big, Date.now() - t); if (d) break; }
    slow = Math.max(slow, Date.now() - t0); assert.equal(JSON.stringify([a.roster, b.roster]), was, 'watching tape changes nobody'); assert.equal(F.clips.length, 6, tag + ' ' + rk[0].name + ': a full reel'); const k = {}; F.clips.forEach(c => { k[c.k] = (k[c.k] || 0) + 1; mix[c.k] = (mix[c.k] || 0) + 1; clips++;
      assert(P.DID[c.k] && rk.slice(0, 3).some(p => p.id === c.id)); near(c.hold, 5, c.f.length - 15, 'there is more tape after the pause'); assert.equal(c.names[c.me][0], c.id); const H = c.f[c.hold]; assert.equal(H[3], c.me, 'he has the ball when it stops (' + c.k + ')'); c.f.forEach(f => assert(f.length === 54 && f.every(v => v != null && v === v), 'a clean frame'));
      const end = c.f.slice(c.hold).map(f => Math.hypot(12.725 - Math.abs(f[4 + c.me * 5]), f[5 + c.me * 5])); if (c.k === 'drive') assert(Math.min(...end) < 3.6, 'a drive gets there'); if (c.k === 'three') assert(end[0] > 5.5, 'a three is from out there'); }); Object.values(k).forEach(v => assert(v <= 3, 'never one answer all night')); }
  delete global.window; delete global.HR; assert(Object.keys(mix).length >= 3, tag + ': ' + JSON.stringify(mix)); log.push(`${tag} film ${JSON.stringify(mix)}, longest cut ${slow}ms`);
}
const people = st => st.league.teams.flatMap(t => t.roster.slice(0, 2)).map(p => { const f = S.physicals(p.look, p.attrs, p.pos); return { a: p.attrs, str: f.strength, spd: f.speed }; });
const st = S.cmNew({ seed, noSave: true }); S.cmNight(st, { noSave: true, autoEnd: true }); gym(people(st), 'now'); rest(); const first = S.cmNew({ seed: seed + 1, noSave: true });
const ids = new Set(st.league.teams.flatMap(t => t.roster.map(p => p.id))); for (let y = 0; y < YEARS; y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); S.cmOffseason(st); }
const nw = st.league.teams.flatMap(t => t.roster).filter(p => !ids.has(p.id)).length, all = st.league.teams.reduce((n, t) => n + t.roster.length, 0); if (YEARS > 4) assert(nw > all * 0.4, 'a later league'); gym(people(st), 'later'); log.push(`season ${st.season}, ${nw} of ${all} players are new`); film(first, 'now'); film(st, 'later');
console.log(log.join('\n') + '\noff-day activities: ok');
