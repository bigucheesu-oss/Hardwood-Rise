// v129 the screen for the ball and the help behind it: node tests/screens.js [summers ahead] [games] [first game]. Computer against computer, generated
// players years into a league, both teams with their coach's game plan (without one nobody calls a pick and roll, which is how this was missed).
//   every trip off a ball screen, until a shot goes up or 6 seconds are gone: what it is worth, how often it gets to the rim, how open that is
//   the big who guards the screener is between the ball and the rim when it comes off, somebody else has his man, and help gets there in front
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'), hy = Math.hypot; global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; global.window = global; global.HR = {};
for (const f of ['tools', 'impact', 'sim', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match']) require(path.join(root, f + '.js'));
const S = HR.Sim, AHEAD = process.argv[2] != null ? +process.argv[2] : 5, N = +process.argv[3] || 20, FROM = +process.argv[4] || 0, cp = o => JSON.parse(JSON.stringify(o)), near = (a, lo, hi, m) => assert(a >= lo && a <= hi, `${m}: ${a.toFixed(2)} is not in ${lo}..${hi}`);
const L = S.cmNew({ seed: 29, noSave: true }); for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const sides = L.league.teams.map(t => ({ five: S.teamRotation(L, t.id).map(r => t.roster.find(p => p.id === r.starter.id)), plan: HR.Coach.planFor(t, t.roster) }));
const R = { n: 0, pts: 0, shot: 0, rim: 0, rimIn: 0, open: 0, off: 0, front: 0, help: 0, gone: 0, all: 0, tag: 0, poss: 0 };
for (let n = FROM; n < FROM + N; n++) {
  let seed = n * 7919 + 13, act = null, was = null, ps = -1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, A = sides[n % 30], B = sides[(n * 7 + 4) % 30];
  const m = new HR.Match({ us: cp(A.five), them: cp(B.five), plans: { us: cp(A.plan), them: cp(B.plan) }, coach: HR.Coach, qlen: 240, rnd, onEvent(t, o) {
    if (t === 'release' && act && act.team === o.team && !act.shot) { act.shot = true; R.shot++; if (o.d < 2.4) { R.rim++; if (o.make) R.rimIn++; if (o.c < 0.3) R.open++; } }
    if (t === 'score' && act && act.team === o.team) R.pts += o.pts;
  } });
  for (let i = 0; i < 400000 && !m.done; i++) {
    m.tick(1 / 30); const off = m.off, H = m.ball.holder; if (!off) continue;
    if (m.possN !== ps) { ps = m.possN; R.poss++; act = null; } if (act && !act.shot && m.time - act.t > 6) act = null;
    const s = off.screen, C = off.cov, hx = m.teams[off.team].s * 12.725, rim = p => hy(hx - p.x, p.z);
    if (s && s.used && s.set && s !== was && H && H.team === off.team) { was = s; act = { t: m.time, team: off.team }; R.n++; }
    if (C && C.off && !C.seen && H === C.H) { C.seen = true; R.off++; if (rim(C.big) < rim(H) - 0.5) R.front++; }
    if (C && C.tag && !C.told) { C.told = true; R.tag++; }
    if (H && H.drive && m.time - m.helpT < 0.05) { R.help++; if (rim(m.helpLast) > rim(H) + 1) R.gone++; }
    m.all.forEach(p => assert(isFinite(p.x + p.z + p.tx + p.tz)));
  }
  assert(m.done, 'the game ends'); R.all += m.score[0] + m.score[1];
}
const G = 2 * N, ppp = R.pts / R.n;
console.log(`${AHEAD} summers on, a team a game: ${(R.n / G).toFixed(1)} ball screens, ${ppp.toFixed(2)} points each (${(R.all / R.poss).toFixed(2)} a trip overall, ${(R.all / G).toFixed(1)} points), at the rim ${(100 * R.rim / R.n).toFixed(0)}%, in ${(100 * R.rimIn / R.rim).toFixed(0)}%, uncontested ${(100 * R.open / R.rim).toFixed(0)}% | the big in front of the ball ${(100 * R.front / R.off).toFixed(0)}%, the roller tagged ${(100 * R.tag / R.off).toFixed(0)}%, help from behind the ball ${(100 * R.gone / R.help).toFixed(0)}%`);
near(R.n / G, 5, 14, 'ball screens'); near(ppp, 0.85, 1.25, 'points a ball screen'); near(R.rim / R.n, 0.3, 0.62, 'at the rim'); near(R.rimIn / R.rim, 0.42, 0.7, 'made at the rim'); near(R.open / R.rim, 0, 0.45, 'nobody there at the rim');
near(R.front / R.off, 0.85, 1, 'the big is in front of the ball'); near(R.gone / R.help, 0, 0.05, 'help from behind the ball'); near(R.all / G, 42, 53, 'points');
console.log('ok');
