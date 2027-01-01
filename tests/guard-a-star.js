// v171: node tests/guard-a-star.js [seed] [seasons ahead]. What a man's ratings feel like when YOU guard him: a person's thumb (a quarter of
// a second late, up in him / off him / not steering) against made-up men at 60, 75, 85 and 93, then the best scorers of this league and of a
// generated one years later, then a real 5 on 5 with you on the other team's best guard. No browser, about a minute.
'use strict';
const assert = require('node:assert/strict'), root = process.env.ROOT || require('path').join(__dirname, '..') + '/', db = new Map(), seed = +process.argv[2] || 5, YEARS = process.argv[3] == null ? 5 : +process.argv[3];
global.localStorage = { getItem: k => db.has(k) ? db.get(k) : null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + 'sim.js'), Match = require(root + 'match.js'), Coach = require(root + 'coach.js'), cp = o => JSON.parse(JSON.stringify(o)), HX = Match.HX;
const st = S.cmNew({ seed, noSave: true }), all = () => st.league.teams.flatMap(t => t.roster), byOvr = (a, b) => b.ovr - a.ovr;
const guard = all().filter(p => p.pos === 'SG' || p.pos === 'PG').sort(byOvr)[12], me0 = cp(guard); Object.assign(me0.attrs, { perD: 78, steal: 72 });
const man = (dribble, three, mid, layup) => { const q = cp(guard); Object.assign(q.attrs, { dribble, three, mid, layup, dunk: 70 }); return q; };

// the thumb: where you would want to stand, seen a quarter of a second ago; hands up when he shoots (or looks like it)
function thumb(m, team, how, mem) {
  const H = m.ball.holder, me = m.me, mine = !!(H && H.team === team && (m.street || m._defOf(H) === me)); m.autoMe = !(H && H.team === team);
  if (!mine || m.phase !== 'live') { mem.h = []; m.stick('up', 0, 0); return; }
  const hx = m.teams[team].s * HX; mem.h.push([H.x, H.z, H.vx, H.vz]); if (mem.h.length > 15) mem.h.shift();
  const [x, z, vx, vz] = mem.h[0];
  if (how !== 'auto') {
    const px = x + vx * 0.2, pz = z + vz * 0.2, l = Math.hypot(hx - px, pz) || 1, gap = Math.min(l * 0.8, how === 'up' ? 0.95 : 2.4), dx = px + (hx - px) / l * gap - me.x, dz = pz - pz / l * gap - me.z, L = Math.hypot(dx, dz), r = Math.min(1, L / 0.9 + 0.15);
    if (L > 0.25) m.stick('move', dz / L * r, dx / L * r, { rx: 0, rz: 1, fx: 1, fz: 0 }); else m.stick('up', 0, 0);
  }
  const A = H.act; if (A && (A.type === 'shot' || A.type === 'pump') && mem.a !== A && A.t > 0.2 && Math.hypot(me.x - H.x, me.z - H.z) < 2.6) { mem.a = A; m.command('contest'); }
}
function park(him, how, N) {
  const R = { poss: 0, pts: 0, fga: 0, step3: 0, three: 0, tp: 0, rim: 0, open: 0, openIn: 0, openP: 0, go: 0, dime: 0, pump: 0, by: 0, kinds: {} };
  for (let n = 0; n < N; n++) {
    let s = n * 97 + 13 + seed, done = false, last = null, mv = []; const us = cp(me0), h = cp(him), mem = { h: [] }; us.isMe = true; us.id = 'me';
    const m = new Match({ us: [us], them: [h], coach: Coach, qlen: 180, mc: true, street: { to: 11 }, rnd: () => (s = (s * 16807) % 2147483647) / 2147483647, onEvent(e, o) {
      if (e === 'check' && o.team === 1) { R.poss++; mv = []; }
      if (o && o.team === 1 && !o.me) {
        if (e === 'drive') { R.go++; if (last === 'pumpfake') R.by++; mv.push('go'); last = 'go'; }
        if (e === 'move') { if (o.move === 'dime') R.dime++; if (o.move === 'pumpfake') R.pump++; last = o.move; mv.push(o.move); }
        if (e === 'release') { R.fga++; if (o.three) { R.three++; R.tp += o.p; if (o.src === 'stepback') R.step3++; } if (o.d < 2.6) { R.rim++; if (o.c < 0.08) { R.open++; R.openP += o.p; if (o.make) R.openIn++; } } R.kinds[mv.join(' ') + (o.three ? '>3' : o.d < 2.6 ? '>rim' : '>mid')] = 1; }
      }
      if (e === 'buzzer' && o.final) done = true;
    } });
    for (let i = 0; i < 60 * 60 * 12 && !done; i++) { thumb(m, 1, how, mem); m.tick(1 / 60); }
    assert(done, 'it ends'); R.pts += m.score[1];
  }
  R.ppp = R.pts / R.poss; return R;
}
const line = (k, how, r) => console.log(k.padEnd(28), how.padEnd(5), 'pts/poss', r.ppp.toFixed(2), 'drives', (r.go / r.poss).toFixed(2), 'step back threes', Math.round(100 * r.step3 / r.fga) + '%', 'rim', Math.round(100 * r.rim / r.fga) + '%', 'dimes', r.dime, 'fakes', r.pump, 'by you off one', r.by, 'different attacks', Object.keys(r.kinds).length + '/' + r.fga);

// 1. the ratings scale
const M = { 60: man(60, 60, 60, 68), 75: man(75, 75, 75, 75), 85: man(85, 85, 85, 85), 93: man(93, 93, 90, 90) }, P = {}; let dimes = 0, by = 0, oI = 0, oN = 0;
for (const k in M) { const u = park(M[k], 'up', 6), a = park(M[k], 'auto', 6); P[k] = (u.ppp + a.ppp) / 2; line(k + ' everything', 'up', u); line('', 'auto', a); if (k === '93') { dimes = u.dime + a.dime; by = u.by + a.by; for (const r of [u, a]) { assert(r.step3 / r.fga < 0.55, 'he does not settle for step backs'); assert(r.go / r.poss > 0.7, 'he comes at you'); assert(Object.keys(r.kinds).length / r.fga > 0.3, 'never the same thing'); } oI += u.openIn + a.openIn; oN += u.open + a.open; assert(u.rim / u.fga > 0.5, 'up in him he goes by you'); } }
console.log('scale', Object.entries(P).map(x => x[0] + ' ' + x[1].toFixed(2)).join('  '));
assert(P[93] > P[60] + 0.18 && P[93] > P[75] + 0.08 && P[85] > P[60], 'the better he is the harder he is');
assert(dimes >= 3 && by >= 5, 'the stop, the fake, and by you: ' + dimes + ' ' + by); assert(oI / oN > 0.9, 'a wide open layup goes in ' + oI + '/' + oN);
// 2. off him: a shooter shoots it, a man who can't shoot doesn't
const off93 = park(M[93], 'off', 4), off60 = park(M[60], 'off', 3); line('93 everything', 'off', off93); line('60 everything', 'off', off60);
assert(off93.three / off93.fga > 0.5 && off93.tp / off93.three > 0.5 && off60.three / Math.max(1, off60.fga) < 0.1);
// 3. the league's own, now and later
function league(tag) { all().filter(p => p.pos === 'PG' || p.pos === 'SG').sort(byOvr).slice(0, 3).forEach(p => { const r = park(p, 'up', 2), q = park(p, 'auto', 2), a = p.attrs; line(tag + ' ' + p.pos + ' d' + a.dribble + ' t' + a.three + ' l' + a.layup, 'both', { ppp: (r.pts + q.pts) / (r.poss + q.poss), ...Object.fromEntries(['poss', 'go', 'step3', 'fga', 'rim', 'dime', 'pump', 'by'].map(k => [k, r[k] + q[k]])), kinds: Object.assign({}, r.kinds, q.kinds) }); assert((r.step3 + q.step3) / (r.fga + q.fga) < 0.6 && (r.go + q.go) / (r.poss + q.poss) > 0.6); }); }
// 4. a real game, you on their best guard
function five(tag) {
  const T = st.league.teams, pick = t => { const r = cp(t.roster).sort(byOvr), o = []; for (const k of ['PG', 'SG', 'SF', 'PF', 'C']) { const i = r.findIndex(p => p.pos === k); o.push(r.splice(i < 0 ? 0 : i, 1)[0]); } return o; };
  for (let n = 0; n < 3; n++) {
    const us = pick(T[n * 3]), them = pick(T[n * 3 + 1]), mem = { h: [] }; let s = n * 31 + 7, done = false, fga = 0, mine = 0; const i = them[0].ovr >= them[1].ovr ? 0 : 1; us[i].isMe = true; us[i].id = 'me'; let star = null;
    const m = new Match({ us, them, coach: Coach, qlen: 120, mc: true, rnd: () => (s = (s * 16807) % 2147483647) / 2147483647, onEvent(e, o) { if (e === 'release' && o.team === 1) { fga++; if (o.who === star) mine++; } if (e === 'buzzer' && o.final) done = true; } });
    star = m.teams[1].p[i].name;
    for (let t = 0; t < 60 * 60 * 30 && !done && !m.done; t++) { thumb(m, 1, 'up', mem); m.tick(1 / 60); }
    console.log(tag, 'real game', m.score.join('-'), star, mine + ' of their ' + fga + ' shots'); assert(done || m.done); assert(m.score[0] + m.score[1] > 15);
  }
}
league('now'); five('now');
if (YEARS) { for (let y = 0; y < YEARS; y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); S.cmOffseason(st); } league('+' + YEARS); five('+' + YEARS); }
console.log('ok guard a star');
