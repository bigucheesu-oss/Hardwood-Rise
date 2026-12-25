// v98 the shootaround: node tests/shootaround.js [seasons ahead]. The game's own engine with nobody guarding anybody, for
// today's teams and for the ones who are around seasons later. One career hand on the stick (runs to spots, shoots, drives,
// passes), one left alone. Checks that you get the ball back every time, that your teammates and the other team get their
// shots up at their own ends, that nobody leaves the floor, freezes, or shares a ball, and that nothing is counted.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js');
const FUTURE = process.argv[2] == null ? 6 : +process.argv[2], clone = x => JSON.parse(JSON.stringify(x)), HX = Match.HX;
const L0 = S.cmNew({ seed: 11 }), now = clone(L0.league.teams);
for (let y = 0; y < FUTURE; y++) { for (let i = 0; i < 400 && L0.phase !== 'offseason'; i++) S.cmNight(L0, { noSave: true, autoEnd: true }); S.cmOffseason(L0); }
const five = T => { const L = T.roster.slice().sort((a, b) => b.ovr - a.ovr), out = []; ['PG', 'SG', 'SF', 'PF', 'C'].forEach(k => { const p = L.find(q => q.pos === k && !out.includes(q)) || L.find(q => !out.includes(q)); out.push(p); }); return out.map(clone); };
const R = { me: [], pct: [], mates: [], them: [], wait: [], kinds: {}, pass: 0, long: 0 };
function run(us, them, seed, hand, from) {
  us.forEach((p, i) => { p.isMe = i === seed % 5; }); let s0 = seed * 7919 + 13; const rnd = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;
  const n = { me: 0, mates: 0, them: 0, made: 0 }, hold = new Map(); let end = null, badEv = null, m;
  const ev = (t, o) => { if (t === 'warmend') end = o; if (t === 'warmnet') { n[o.team ? 'them' : 'mates']++; R.kinds[o.kind] = (R.kinds[o.kind] || 0) + 1; } if (/^(tg|fire|foul|violation|steal|block|feed)$/.test(t)) badEv = t; };
  const C = Object.assign({}, { us, them, coach: Coach, mc: true, rnd, warm: { T: 45, from }, onEvent: ev }); m = new Match(C); if (hand !== 1) m.autoMe = true;
  const me = m.me, base = me.a; let dry = 0, dryMax = 0, plan = null, idle = new Map(), i = 0;
  const B = { rx: 0, rz: 1, fx: -1, fz: 0 }, steer = (tx, tz) => { const dx = tx - me.x, dz = tz - me.z, d = Math.hypot(dx, dz) || 1, x = dx / d * B.rx + dz / d * B.rz, y = dx / d * B.fx + dz / d * B.fz, r = Math.min(1, d / 2.2) * (plan.go ? 1 : 0.8); return [x * r, y * r, d]; };
  for (; i < 60 * 75 && !end; i++) {
    if (hand === 1 && m.warm.on) {
      const has = m.ball.holder === me; if (!plan || m.time > plan.until) { const k = rnd(), a = (rnd() - 0.5) * 2.4, d = 4 + rnd() * 4; plan = { x: -HX + Math.cos(a) * d, z: Math.sin(a) * d, until: m.time + 5, act: k < 0.2 ? 'drive' : k < 0.35 ? 'pass' : 'shoot' }; if (plan.act === 'pass') R.pass++; }
      if (me.act && me.act.type === 'shot') { if (!me.act.rel && me.act.t > (me.act.relT || 0.5)) { m.shotHold(false); m.release(1); plan.until = m.time + 0.4; } }
      else if (has && plan.act === 'drive') { plan.go = 1; const q = steer(-HX, 0); m.pad(plan.dn ? 'move' : 'down', q[0], q[1], B); plan.dn = 1; if (q[2] < 4.3) { m.shotHold(true); m.command('shoot'); } }
      else { const q = steer(plan.x, plan.z), k = q[2] < 0.7 ? null : 1; if (has) { if (k) m.pad(plan.dn ? 'move' : 'down', q[0], q[1], B); else { m.pad('up'); if (plan.act === 'pass') { const j = m.bestPass(); if (j >= 0) m.command('pass', j); plan.until = m.time + 1; } else { m.shotHold(true); m.command('shoot'); } } plan.dn = k; } else m.stick(k ? 'move' : 'up', q[0], q[1], B); }
    }
    m.tick(1 / 60);
    const holds = [m.ball].concat(m.warmBalls()).map(b => b.holder).filter(Boolean); assert(m.ball.holder === null || m.all.includes(m.ball.holder));
    m.all.forEach(p => {
      assert(isFinite(p.x + p.z + p.y) && Math.abs(p.x) < 19 && Math.abs(p.z) < 9.5, p.name + ' is at ' + p.x + ',' + p.z); assert(p.pose && Number.isFinite(p.frame), p.pose);
      if (p !== me && i > 120) assert(p.team ? p.x > 0 : p.x < 0.5, p.name + ' crossed half court ' + p.x);
      if (p.wb) { assert(p.wb.holder === null || p.wb.holder === p); const h = p.wb.st === 'loose' ? (idle.get(p) || 0) + 1 : 0; idle.set(p, h); assert(h < 60 * 9, p.name + ' never picked it up at ' + [p.x, p.z, p.wb.x, p.wb.z, p.act && p.act.type]); }
    });
    if (m.warm.on && m.ball.holder !== me && !(me.act && me.act.type === 'shot')) { dry++; if (dry > dryMax) dryMax = dry; } else dry = 0;
  }
  assert(end, 'it never ended'); assert(!badEv, badEv); assert.deepEqual(m.score, [0, 0]); assert.equal(me.a, base); assert.equal(m.mc.log.length, 0);
  R.me.push(end.shots); R.pct.push(end.made / Math.max(1, end.shots)); R.mates.push(n.mates); R.them.push(n.them); R.wait.push(dryMax / 60); if (dryMax > 60 * 9) R.long++; return m;
}
const later = L0.league.teams; let seed = 1;
for (const teams of [now, later]) teams.forEach((T, i) => { const O = teams[(i + 7) % teams.length]; [0, 1].forEach(h => run(five(T), five(O), seed++, h, i % 2 ? { x: -13, z: 3, v: 4 } : null)); });
const av = a => a.reduce((x, y) => x + y, 0) / a.length, mn = a => Math.min(...a), mx = a => Math.max(...a);
console.log('runs', R.me.length, 'your shots', av(R.me).toFixed(1), mn(R.me), mx(R.me), 'made', av(R.pct).toFixed(2), 'teammates', av(R.mates).toFixed(1), mn(R.mates), 'other end', av(R.them).toFixed(1), mn(R.them), 'longest wait for the ball', av(R.wait).toFixed(1), mx(R.wait).toFixed(1), 'kinds', JSON.stringify(R.kinds), 'passes', R.pass);
assert(mn(R.me) >= 4); assert(mn(R.mates) >= 6); assert(mn(R.them) >= 8); assert(R.kinds.dunk && R.kinds.layup && R.kinds.jumper); assert(R.long <= R.me.length * 0.03, R.long + ' long waits'); console.log('OK');
