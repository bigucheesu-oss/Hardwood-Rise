// v90 strength in contact: node tests/strength.js [summers ahead]. Generated players from years into a league, two at a
// time, with only their Strength (and the driver's handle) changed: backing a man down, a man on your hip, a man in
// the way. The stronger man wins the contact, more so the bigger the gap; an even matchup never bullies anybody.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.window = global; global.HR = {};   // loaded the way the page loads them, so Strength is the real one
for (const f of ['tools', 'impact', 'sim', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match']) require(path.join(root, f + '.js'));
const S = HR.Sim, Match = HR.Match, DT = 1 / 60, HX = Match.HX, hy = Math.hypot, AHEAD = process.argv[2] != null ? +process.argv[2] : 4;
const L = S.cmNew({ seed: 17, noSave: true });
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const fives = L.league.teams.map(t => S.teamRotation(L, t.id).map(r => t.roster.find(p => p.id === r.starter.id)));

// a live possession with man `slot` on the ball against his own man, everybody else out of the way
function setup(n, slot, str, dstr, handle) {
  const us = JSON.parse(JSON.stringify(fives[n % fives.length])), them = JSON.parse(JSON.stringify(fives[(n * 3 + 7) % fives.length]));
  us[slot].isMe = true; us[slot].look.cmStrength = str; them[slot].look.cmStrength = dstr; if (handle) us[slot].attrs.dribble = handle;
  let seed = n * 7919 + 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, bumps = [];
  const m = new Match({ us, them, coach: HR.Coach, qlen: 720, mc: true, rnd, onEvent(t, o) { if (t === 'bump') bumps.push(o); } }), me = m.me;
  for (let i = 0; i < 30000 && !(m.phase === 'live' && m.off && m.off.team === me.team && m.off.stage === 'action' && m.ball.st === 'held'); i++) m.tick(DT);
  if (m.phase !== 'live' || m.ball.st !== 'held') return null;
  const h = m.ball.holder; if (h !== me) { h.drive = h.ai = h.act = h.postUp = null; m.ball.holder = me; }
  me.act = me.drive = me.postUp = me.ai = null;
  const T = m.teams[me.team], hx = T.s * HX, d = m._defOf(me);
  d.act = d.bite = null; d.stun = d.hung = d.biteRec = 0;
  assert.equal(me.str, str); assert.equal(d.str, dstr);
  const clear = () => m.all.forEach((p, k) => { if (p !== me && p !== d) { p.x = -T.s * (2 + k * 0.5); p.z = k % 2 ? 5 : -5; p.vx = p.vz = 0; p.act = null; } });
  clear(); bumps.length = 0; m.shot = 20;
  const rim = () => hy(me.x - hx, me.z), to = () => [(hx - me.x) / rim(), -me.z / rim()];
  const thumb = (w, r) => { const B = m._basis(); m.pad('move', r * (w[0] * B.rx + w[1] * B.rz), r * (w[0] * B.fx + w[1] * B.fz)); };
  return { m, me, d, T, hx, clear, rim, to, thumb, bumps };
}

// ---- backing him down: metres a second, thumb up in the circle the whole time
function post(gap) {
  let sum = 0, n = 0;
  for (let k = 1; k <= 30; k++) {
    const G = setup(k, 3 + k % 2, 70 + gap / 2, 70 - gap / 2); if (!G) continue;
    const { m, me, d, hx, T, clear, rim, to, thumb } = G;
    me.x = hx - T.s * 5.5; me.z = 1.5; me.vx = me.vz = 0; const f = to(); d.x = me.x + f[0] * 0.65; d.z = me.z + f[1] * 0.65; d.vx = d.vz = 0;
    if (!m.command('post')) continue;
    const start = rim(); m.pad('down', 0, 0); let i = 0;
    for (; i < 120 && m.ball.holder === me && me.postUp && rim() > 1.8; i++) { clear(); thumb(to(), 0.7); m.tick(DT); }
    if (i > 40) { sum += (start - rim()) / (i * DT); n++; }
  }
  assert(n >= 20, 'post ups played: ' + n); return sum / n;
}
const P = [-28, -14, 0, 14, 28].map(post);
console.log('backing down, m/s at strength gaps -28 -14 0 14 28:', P.map(v => v.toFixed(2)).join('  '));
for (let i = 1; i < P.length; i++) assert(P[i] > P[i - 1], 'more strength did not take more ground');
assert(P[4] > P[2] * 1.7, 'a mismatch should be far easier than an even matchup'); assert(P[0] < P[2] * 0.5, 'a much stronger man should not be moved');

// ---- contact on a drive: how often the first one knocks the defender off it (kind: on the hip, or in the way)
function drive(kind, gap, handle, computer) {
  const bumps0 = [0, 0], hip0 = kind === 'hip' ? 1 : 0; let won = 0, n = 0;
  for (let k = 1; k <= 60; k++) {
    const G = setup(k, k % 3, 70 + gap / 2, 70 - gap / 2, handle); if (!G) continue;
    const { m, me, d, hx, T, clear, to, thumb, bumps } = G, s = k % 2 ? 1 : -1, hip = kind === 'hip';
    m.autoMe = !!computer;
    me.x = hx - T.s * 8.5; me.z = s * 1.5; const f = to(), v = 4.6, lat = hip ? 0.55 : 0.12, fw = hip ? 0.1 : 0.95;
    me.vx = f[0] * v; me.vz = f[1] * v; d.vx = f[0] * v * (hip ? 0.95 : 0.2); d.vz = f[1] * v * (hip ? 0.95 : 0.2); d.x = me.x + f[0] * fw - f[1] * s * lat; d.z = me.z + f[1] * fw + f[0] * s * lat;
    m.pad('down', 0, 0); me.drive = computer ? { t: 0.3, dir: f.slice() } : { t: 0.3, user: true, dir: f.slice(), held: true, steer: f.slice() };
    for (let i = 0; i < 40 && !bumps.length && m.ball.holder === me && !me.act; i++) { clear(); if (!computer) { const g = to(); thumb([g[0] - g[1] * s * 0.12, g[1] + g[0] * s * 0.12], 1.25); } m.tick(DT); }
    if (!bumps.length) continue;
    n++; bumps0[bumps[0].hip ? 1 : 0]++; if (bumps[0].won) { won++; assert(d.stun > 0 || d.biteRec > 0, 'he was knocked off it but is still set'); }
    assert(isFinite(me.x + me.z + me.vx + d.x + d.vx));
  }
  assert(n >= 25, `${kind}: only ${n} contacts`); assert(bumps0[hip0] > n * 0.8, kind + ': the wrong kind of contact'); return won / n;
}
for (const kind of ['hip', 'front']) {
  const R = {}; for (const [h, g] of [[90, -28], [90, 0], [90, 14], [90, 28], [55, 28]]) R[h + ':' + g] = drive(kind, g, h);
  console.log(kind + ', knocked off (handle:strength gap):', Object.keys(R).map(k => k + ' ' + Math.round(R[k] * 100) + '%').join('  '));
  assert.equal(R['90:-28'], 0); assert.equal(R['90:0'], 0, 'an even matchup bullied somebody');
  assert(R['90:28'] > R['90:14'] && R['90:14'] > 0.08, 'more strength, more bumps won'); assert(R['90:28'] > R['55:28'] + 0.1, 'a good handle should make the strength usable');
}
const ai = drive('hip', 28, 90, true); console.log('hip, the computer driving, 90:28', Math.round(ai * 100) + '%'); assert(ai > 0.35, 'the same rule for the computer');
console.log('Strength checks passed');
