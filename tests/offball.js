// v120 the four without the ball: node tests/offball.js [summers ahead] [games] [first game]. Computer against computer, generated players years into a league.
//   they play off it: little standing around, the spots around the ball filled, screens for shooters, cuts, and nobody in anybody's way
//   it stays a game: scoring, turnovers and three seconds where they were, no man chasing two jobs, and every possession starts clean
//   v122 the paint is open: one man of theirs waiting in it, one helper, and a crowd in it only while the ball is
//   your own player is never moved by it: he only counts as standing where he stands
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'), hy = Math.hypot; global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; global.window = global; global.HR = {};
for (const f of ['tools', 'sim', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match']) require(path.join(root, f + '.js'));
const S = HR.Sim, AHEAD = process.argv[2] != null ? +process.argv[2] : 5, N = +process.argv[3] || 24, FROM = +process.argv[4] || 0, cp = o => JSON.parse(JSON.stringify(o)), near = (a, lo, hi, m) => assert(a >= lo && a <= hi, `${m}: ${a.toFixed(2)} is not in ${lo}..${hi}`);
const L = S.cmNew({ seed: 29, noSave: true }); for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const fives = L.league.teams.map(t => S.teamRotation(L, t.id).map(r => t.roster.find(p => p.id === r.starter.id)));
const game = (n, ev, more) => { let seed = n * 7919 + 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; return new HR.Match(Object.assign({ us: cp(fives[n % 30]), them: cp(fives[(n * 7 + 4) % 30]), coach: HR.Coach, qlen: 240, rnd, onEvent: ev || (() => {}) }, more)); };
const k = {}, s = { pts: 0, tov: 0, n: 0, still: 0, close: 0, t: 0, off3: 0, def3: 0, long: 0, inO: 0, inD: 0, full: 0, open: 0, mate: 0 };
for (let n = FROM; n < FROM + N; n++) {
  const m = game(n, (t, o) => { if (t === 'offball') k[o.k] = (k[o.k] || 0) + 1; if (t === 'violation' && s[o.kind] != null) s[o.kind]++; }), st = new Map(); let i = 0, two = 0;
  for (; i < 400000 && !m.done; i++) {
    m.tick(1 / 30); const off = m.off, H = m.ball.holder; if (m.phase !== 'live' || !off || !H || H.team !== off.team || off.stage !== 'action') { st.clear(); continue; }
    const T = m.teams[off.team], P = off.mo && off.mo.pin, F = T.p.filter(p => p !== H); s.t++;
    const box = p => T.s * (T.s * 14.325 - p.x) < 5.79 && T.s * (T.s * 14.325 - p.x) > 0 && Math.abs(p.z) < 2.44, o = F.filter(box).length, d = m.teams[1 - off.team].p.filter(box).length;
    s.inO += o; s.inD += d; if (o + d >= 4) s.full++; if (o + d <= 1) s.open++; T.p.forEach(p => { s.mate += Math.min(...T.p.filter(q => q !== p).map(q => hy(p.x - q.x, p.z - q.z))) / 5; });
    F.forEach(p => { const v = hy(p.vx, p.vz); s.n++; if (v < 0.4) { s.still++; const x = (st.get(p) || 0) + 1 / 30; st.set(p, x); if (Math.abs(x - 6) < 0.017) s.long++; } else st.delete(p); assert(isFinite(p.x + p.z + p.tx + p.tz)); assert(typeof p.spot === 'string'); });
    if (P) { assert(P.by !== P.to && T.p.includes(P.by) && T.p.includes(P.to)); two = off.screen && off.screen.by === P.by ? two + 1 : 0; assert(two < 3, 'one screen at a time'); }
    const job = p => p.cutT > 0 || p.act || P && (P.by === p || P.to === p) || off.screen && off.screen.by === p;
    if (F.some(p => !job(p) && F.some(q => q !== p && !job(q) && hy(p.x - q.x, p.z - q.z) < 1.5))) s.close++;
  }
  assert(m.done, 'the game ends'); s.pts += m.score[0] + m.score[1]; m.teams.forEach(T => T.p.forEach(p => { s.tov += p.line.tov; }));
}
const G = N * 2; Object.keys(k).forEach(x => { k[x] /= G; });
console.log(`${AHEAD} summers on, a team a game: ${(s.pts / G).toFixed(1)} pts, ${(s.tov / G).toFixed(1)} turnovers, standing still ${(100 * s.still / s.n).toFixed(0)}% of the time, 6 s or more ${(s.long / G).toFixed(1)} times, on top of each other ${(100 * s.close / s.t).toFixed(0)}%, ` + Object.entries(k).map(([a, b]) => a + ' ' + b.toFixed(1)).join(', '));
console.log(`in the paint: ${(s.inO / s.t).toFixed(2)} of theirs without the ball, ${(s.inD / s.t).toFixed(2)} defenders, four or more ${(100 * s.full / s.t).toFixed(0)}% of the time, one or none ${(100 * s.open / s.t).toFixed(0)}%, nearest teammate ${(s.mate / s.t).toFixed(1)} m, defensive threes ${(s.def3 / G).toFixed(2)}`);
near(s.still / s.n, 0.15, 0.42, 'standing still'); near(s.long / G, 0, 3, 'standing 6 seconds'); near(s.close / s.t, 0, 0.2, 'on top of each other');
near(k.screen, 12, 40, 'screens off the ball'); near(k.cut, 0.8, 8, 'pass and cut'); near(k.swap, 2, 16, 'swaps'); near(k.flash, 1, 14, 'flashes'); assert(k.hit > 0.05, 'and the ball finds the shooter now and then');
near(s.inO / s.t, 0.1, 0.55, 'men without the ball in the paint'); near(s.inD / s.t, 0.8, 1.65, 'defenders in the paint'); near(s.full / s.t, 0, 0.16, 'a crowd in the paint'); near(s.open / s.t, 0.38, 1, 'an open paint'); near(s.mate / s.t, 3.9, 6, 'metres to the nearest teammate'); near(s.def3 / G, 0, 0.6, 'defensive three seconds');
near(s.pts / G, 40, 53, 'points'); near(s.tov / G, 2, 5.5, 'turnovers'); near(s.off3 / G, 0, 0.8, 'three seconds');
// you, standing where you like: nothing here gives you a job, and the spot you are on is yours
{ let on = 0, crowd = 0; for (let n = 0; n < 4; n++) {
  const us = cp(fives[n]); us[1].isMe = true; const m = game(n, null, { us, mc: true }), me = m.me; assert(me, 'you are in it');
  for (let i = 0; i < 60000 && !m.done; i++) { m.tick(1 / 30); const off = m.off; if (m.autoMe || !off || off.team !== me.team || m.phase !== 'live' || off.stage !== 'action' || m.ball.holder === me) continue;
    const P = off.mo && off.mo.pin; assert(!me.next && !me.fid && !(P && (P.by === me || P.to === me)), 'your player was given a job'); on++; if (!me.cutT && m.teams[me.team].p.some(p => p !== me && p !== m.ball.holder && !p.cutT && p.spot === m._ringAt(m.teams[me.team], me) && hy(p.x - me.x, p.z - me.z) < 1.2)) crowd++; }
} assert(on > 500, 'you were on the floor without it: ' + on); assert(crowd / on < 0.12, 'somebody stands on your spot: ' + crowd / on); }
console.log('ok');
