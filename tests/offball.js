// v120 the four without the ball: node tests/offball.js [summers ahead] [games] [first game]. Computer against computer, generated players years into a league.
//   they play off it: the spots around the ball filled, a screen for a shooter now and then, and nobody in anybody's way
//   it stays a game: scoring, turnovers and three seconds where they were, no man chasing two jobs, and every possession starts clean
//   v122 the paint is open: one man of theirs waiting in it, one helper, and a crowd in it only while the ball is
//   v123 near the rim is open too (a big on the block is a crowd as well), isos are five out, men slide to where they can be passed to, and a
//   drive is only given up for help that has really come, to a man who is open, and sooner by a smart driver
//   v144 they hold their spots and there is room between them. A man who is open, or who is one of the scorers, calls for it, more the better he is
//   next to the other four; only he shifts, a step or two, to where the ball can reach him, and now and then it comes
//   your own player is never moved by it: he only counts as standing where he stands
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'), hy = Math.hypot; global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; global.window = global; global.HR = {};
for (const f of ['tools', 'impact', 'sim', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match']) require(path.join(root, f + '.js'));
const S = HR.Sim, AHEAD = process.argv[2] != null ? +process.argv[2] : 5, N = +process.argv[3] || 24, FROM = +process.argv[4] || 0, cp = o => JSON.parse(JSON.stringify(o)), near = (a, lo, hi, m) => assert(a >= lo && a <= hi, `${m}: ${a.toFixed(2)} is not in ${lo}..${hi}`);
const L = S.cmNew({ seed: 29, noSave: true }); for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const fives = L.league.teams.map(t => S.teamRotation(L, t.id).map(r => t.roster.find(p => p.id === r.starter.id))), plans = L.league.teams.map(t => HR.Coach.planFor(t, t.roster));
const game = (n, ev, more) => { let seed = n * 7919 + 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; return new HR.Match(Object.assign({ us: cp(fives[n % 30]), them: cp(fives[(n * 7 + 4) % 30]), plans: { us: cp(plans[n % 30]), them: cp(plans[(n * 7 + 4) % 30]) }, coach: HR.Coach, qlen: 240, rnd, onEvent: ev || (() => {}) }, more)); };
const k = {}, s = { pts: 0, tov: 0, n: 0, still: 0, close: 0, t: 0, off3: 0, def3: 0, long: 0, inO: 0, inD: 0, full: 0, open: 0, mate: 0, nearO: 0, nearD: 0, iso: 0, isoIn: 0, kick: 0, early: 0, cov: 0, wide: 0, arc: 0 }, lag = [[], []], ask = { n: 0, open: 0, got: 0, far: 0, moved: 0, shut: 0, free: 0, w: [0, 0, 0], t: [0, 0, 0], pair: 0 };
for (let n = FROM; n < FROM + N; n++) {
  const m = game(n, (t, o) => { if (t === 'offball') { k[o.k] = (k[o.k] || 0) + 1; if (o.k === 'call') { ask.n++; if (o.open) ask.open++; ask.w[Math.min(2, o.w * 3 | 0)]++; } } if (t === 'violation' && s[o.kind] != null) s[o.kind]++; }), st = new Map(); let i = 0, two = 0, isoT = 0, rot = null;
  const calls = new Map(), pass = m._passTo; m._passTo = function (a, b, kind) { if (b.ask) ask.got++;   // every pass a driver makes: who had come, was the lane still his, was the man open
    if (kind === 'kick' && last && last.H === a && m.time - last.t < 0.05) { const D = m._opp(a).p, d0 = m._defOf(a), hx = m.teams[a.team].s * 12.725; s.kick++; if (Math.min(...D.map(d => hy(d.x - b.x, d.z - b.z))) < 1.1) s.cov++;
      if (!m._drvRead(a).by) s.early++; if (m._beaten(a, d0, hx) && m._driveLane(a, hx) && D.every(d => d === d0 || hy(d.x - a.x, d.z - a.z) > 1.9)) s.wide++; if (rot && rot.H === a) lag[a.mind > 0.2 ? 0 : 1].push(m.time - rot.t); }
    return pass.apply(this, arguments); }; let last = null;
  for (; i < 400000 && !m.done; i++) {
    m.tick(1 / 30); const off = m.off, H = m.ball.holder; if (m.phase !== 'live' || !off || !H || H.team !== off.team || off.stage !== 'action') { st.clear(); isoT = 0; continue; }
    if (H.drive) { last = { H, t: m.time }; if (!rot || rot.dr !== H.drive) rot = m._drvRead(H).by ? { H, dr: H.drive, t: m.time } : null; }
    const T = m.teams[off.team], P = off.mo && off.mo.pin, F = T.p.filter(p => p !== H); s.t++;
    const box = p => T.s * (T.s * 14.325 - p.x) < 5.79 && T.s * (T.s * 14.325 - p.x) > 0 && Math.abs(p.z) < 2.44, o = F.filter(box).length, d = m.teams[1 - off.team].p.filter(box).length;
    s.inO += o; s.inD += d; const rim = p => hy(T.s * 12.725 - p.x, p.z); s.nearO += F.filter(p => rim(p) < 4.5).length; s.nearD += m.teams[1 - off.team].p.filter(p => rim(p) < 4.5).length;
    if (m._isoLead(H) && !H.drive && !H.postUp) { isoT += 1 / 30; if (isoT > 2) { s.iso++; if (F.some(p => rim(p) < 5)) s.isoIn++; } } else isoT = 0;
    if (o + d >= 4) s.full++; if (o + d <= 1) s.open++; T.p.forEach(p => { s.mate += Math.min(...T.p.filter(q => q !== p).map(q => hy(p.x - q.x, p.z - q.z))) / 5; });
    F.forEach(p => { const v = hy(p.vx, p.vz); s.n++; if (v < 0.4) { s.still++; const x = (st.get(p) || 0) + 1 / 30; st.set(p, x); if (Math.abs(x - 6) < 0.017) s.long++; } else st.delete(p); assert(isFinite(p.x + p.z + p.tx + p.tz)); assert(typeof p.spot === 'string'); });
    assert(F.filter(p => p.ask).length <= 1 && !H.ask, 'one man calls at a time'); F.forEach(p => {
      ask.t[Math.min(2, m._wants(T, p) * 3 | 0)]++; if (F.some(q => q !== p && !p.cutT && !q.cutT && !(P && (P.by === p || P.to === p || P.by === q || P.to === q)) && !(off.screen && (off.screen.by === p || off.screen.by === q)) && hy(p.x - q.x, p.z - q.z) < 2.5)) ask.pair++;
      if (!p.ask) return; const c = calls.get(p.ask) || { shut: !m._laneClear(H, p) }; calls.set(p.ask, c); if (m._laneClear(H, p)) c.free = true; if (p.ask.to) c.far = Math.max(c.far || 0, hy(p.ask.to.x, p.ask.to.z)); });
    if (P) { assert(P.by !== P.to && T.p.includes(P.by) && T.p.includes(P.to)); two = off.screen && off.screen.by === P.by ? two + 1 : 0; assert(two < 3, 'one screen at a time'); }
    const job = p => p.cutT > 0 || p.act || P && (P.by === p || P.to === p) || off.screen && off.screen.by === p;
    if (F.some(p => !job(p) && F.some(q => q !== p && !job(q) && hy(p.x - q.x, p.z - q.z) < 1.5))) s.close++;
  }
  calls.forEach(c => { ask.far = Math.max(ask.far, c.far || 0); if (c.far > 0.3) ask.moved++; if (c.shut) { ask.shut++; if (c.free) ask.free++; } });
  assert(m.done, 'the game ends'); s.pts += m.score[0] + m.score[1]; m.teams.forEach(T => T.p.forEach(p => { s.tov += p.line.tov; }));
}
const G = N * 2; Object.keys(k).forEach(x => { k[x] /= G; });
console.log(`${AHEAD} summers on, a team a game: ${(s.pts / G).toFixed(1)} pts, ${(s.tov / G).toFixed(1)} turnovers, standing still ${(100 * s.still / s.n).toFixed(0)}% of the time, 6 s or more ${(s.long / G).toFixed(1)} times, on top of each other ${(100 * s.close / s.t).toFixed(0)}%, ` + Object.entries(k).map(([a, b]) => a + ' ' + b.toFixed(1)).join(', '));
console.log(`in the paint: ${(s.inO / s.t).toFixed(2)} of theirs without the ball, ${(s.inD / s.t).toFixed(2)} defenders, four or more ${(100 * s.full / s.t).toFixed(0)}% of the time, one or none ${(100 * s.open / s.t).toFixed(0)}%, nearest teammate ${(s.mate / s.t).toFixed(1)} m, defensive threes ${(s.def3 / G).toFixed(2)}`);
near(s.still / s.n, 0.3, 0.6, 'standing still'); near(s.long / G, 0, 3, 'standing 6 seconds'); near(s.close / s.t, 0, 0.2, 'on top of each other');
near(k.screen, 1, 22, 'screens off the ball');
near(s.inO / s.t, 0, 0.2, 'men without the ball in the paint'); near(s.inD / s.t, 0.6, 1.4, 'defenders in the paint'); near(s.full / s.t, 0, 0.04, 'a crowd in the paint'); near(s.open / s.t, 0.6, 1, 'an open paint'); near(s.mate / s.t, 3.9, 6, 'metres to the nearest teammate'); near(s.def3 / G, 0, 0.6, 'defensive three seconds');
const avg = L => L.reduce((a, b) => a + b, 0) / L.length;
console.log(`within 15 ft of the rim: ${(s.nearO / s.t).toFixed(2)} of theirs without the ball, ${(s.nearD / s.t).toFixed(2)} defenders; somebody in there ${(100 * s.isoIn / s.iso).toFixed(0)}% of an iso | passes out of drives ${(s.kick / G).toFixed(1)} a game, before anybody has come ${(100 * s.early / s.kick).toFixed(0)}%, with the lane open ${(100 * s.wide / s.kick).toFixed(0)}%, to a covered man ${(100 * s.cov / s.kick).toFixed(0)}%, ${avg(lag[0]).toFixed(2)} s after the help comes from smart drivers, ${avg(lag[1]).toFixed(2)} from the rest`);
near(s.nearO / s.t, 0, 0.75, 'men without the ball near the rim'); near(s.nearD / s.t, 1.3, 2.35, 'defenders near the rim'); near(s.isoIn / s.iso, 0, 0.12, 'somebody by the rim in an iso');
near(s.kick / G, 1.5, 9, 'passes out of drives'); near(s.early / s.kick, 0, 0.05, 'given up before the help came'); near(s.wide / s.kick, 0, 0.05, 'given up with the lane open'); near(s.cov / s.kick, 0, 0.04, 'to a covered man'); assert(avg(lag[0]) < avg(lag[1]), 'a smart driver is quicker');
const rate = ask.w.map((x, i) => x / (ask.t[i] / 1800));
console.log(`calling for it: ${(ask.n / G).toFixed(1)} a team a game, open ${(100 * ask.open / ask.n).toFixed(0)}% of the time, ${rate.map(x => x.toFixed(2)).join(' / ')} a minute from the men who want it least / middling / most, answered ${(100 * ask.got / ask.n).toFixed(0)}%, he shifts ${(100 * ask.moved / ask.n).toFixed(0)}% of the time and at most ${ask.far.toFixed(1)} m, a shut lane opened ${(100 * ask.free / ask.shut).toFixed(0)}%, two men within 8 ft ${(100 * ask.pair / s.n).toFixed(1)}%`);
near(ask.n / G, 15, 50, 'calls for the ball'); near(ask.open / ask.n, 0.6, 0.97, 'calls from open men'); assert(rate[0] > 0.3 && rate[1] > rate[0] * 1.2 && rate[2] > rate[1] * 1.15, 'everybody calls, the scorers more'); near(ask.got / ask.n, 0.08, 0.5, 'calls answered');
near(ask.far, 0.8, 3, 'the longest shift'); near(ask.free / ask.shut, 0.4, 1, 'shut lanes he gets open from'); near(ask.pair / s.n, 0, 0.09, 'two men in the same place');
near(s.pts / G, 40, 53, 'points'); near(s.tov / G, 2, 5.5, 'turnovers'); near(s.off3 / G, 0, 0.8, 'three seconds');
// you, standing where you like: nothing here gives you a job, and the spot you are on is yours
{ let on = 0, crowd = 0; for (let n = 0; n < 4; n++) {
  const us = cp(fives[n]); us[1].isMe = true; const m = game(n, null, { us, mc: true }), me = m.me; assert(me, 'you are in it');
  for (let i = 0; i < 60000 && !m.done; i++) { m.tick(1 / 30); const off = m.off; if (m.autoMe || !off || off.team !== me.team || m.phase !== 'live' || off.stage !== 'action' || m.ball.holder === me) continue;
    const P = off.mo && off.mo.pin; assert(!me.next && !me.fid && !me.ask && !(P && (P.by === me || P.to === me)), 'your player was given a job'); on++; if (!me.cutT && m.teams[me.team].p.some(p => p !== me && p !== m.ball.holder && !p.cutT && p.spot === m._ringAt(m.teams[me.team], me) && hy(p.x - me.x, p.z - me.z) < 1.2)) crowd++; }
} assert(on > 500, 'you were on the floor without it: ' + on); assert(crowd / on < 0.12, 'somebody stands on your spot: ' + crowd / on); }
console.log('ok');
