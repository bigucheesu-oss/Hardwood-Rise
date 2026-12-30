// Run with node tests/loose-ball.js [seasons ahead] [games]. A loose ball is somebody's (v79): wherever it ends up, the man
// on each team who can get to it first goes and gets it. Played on rosters the league generates seasons from now.
'use strict';
const assert = require('node:assert/strict');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Match = require('../match.js'), Coach = require('../coach.js');
const AHEAD = process.argv[2] != null ? +process.argv[2] : 4, GAMES = +process.argv[3] || 12, DT = 1 / 60;

const L = S.cmNew({ seed: 11 });
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const rosters = L.league.teams.map(t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => t.roster.find(p => p.pos === pos) || t.roster[i]));
const five = t => JSON.parse(JSON.stringify(rosters[t % rosters.length]));
function game(n, mc, onEvent) {
  const us = five(n * 3), them = five(n * 3 + 7); if (mc) us[n % 5].isMe = true;
  let seed = n + 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = new Match({ us, them, coach: Coach, qlen: 180, mc, rnd, onEvent: onEvent || (() => {}) });
  if (mc) m.autoMe = false;
  return m;
}
const halfCourt = m => m.phase === 'live' && m.off && m.off.stage === 'action' && m.ball.st === 'held' && m.clock > 30 && m.shot > 12;

// 1. a ball dropped anywhere on the floor, however far from everybody, is picked up (or goes out) within a few seconds,
//    and a man from each team went after it
let drops = 0, slowest = 0, chases = 0;
for (let n = 0; n < GAMES; n++) {
  for (const [fx, fz, vx, vz] of [[-0.9, 0.9, 0, 0], [0.3, -0.85, 0, 0], [-0.5, 0, -2, 1.5], [0.6, 0.5, 1, -2], [-0.95, -0.95, 0, 0]]) {
    const m = game(n, false), HX = Match.HX;
    for (let i = 0; i < 40000 && !halfCourt(m); i++) m.tick(DT);
    if (!halfCourt(m)) continue;
    const b = m.ball, s = m.teams[m.off.team].s;
    b.holder.drive = null; b.holder.ai = null; b.holder = null; b.st = 'loose'; b.shot = null; b.pass = null;
    b.x = s * HX * fx; b.z = 7.2 * fz; b.y = 1.2; b.vx = vx; b.vz = vz; b.vy = 1; m.ballFreeAt = m.time; m.shotOn = false;
    const t0 = m.time, went = [false, false];
    let chased = false;
    for (let i = 0; i < 60 * 12 && m.ball.st === 'loose' && m.phase === 'live'; i++) { m.tick(DT); if (m.chase && m.chase.on) { chased = true; m.chase.by.forEach((p, t) => { if (p) went[t] = true; }); } }
    assert.notEqual(m.ball.st, 'loose', `game ${n}: a ball at ${fx},${fz} was still on the floor after 12 seconds`);
    if (chased) { assert(went[0] && went[1], `game ${n}: only one team went after the ball at ${fx},${fz}`); chases++; }   // not chased: it came down on somebody (a rebound)
    drops++; slowest = Math.max(slowest, m.time - t0);
  }
}
assert(drops >= GAMES * 3 && chases >= GAMES * 2, 'too few drops were played');
assert(slowest < 7, 'somebody took ' + slowest.toFixed(1) + ' s to reach a loose ball');

// 2. your thumb on the stick, running the other way: a teammate still goes and gets it
let mine = 0;
for (let n = 0; n < Math.min(GAMES, 6); n++) {
  const m = game(n, true), HX = Match.HX, me = m.me;
  for (let i = 0; i < 40000 && !halfCourt(m); i++) m.tick(DT);
  if (!halfCourt(m)) continue;
  const b = m.ball, s = m.teams[m.off.team].s;
  if (b.holder === me) continue;
  b.holder.drive = null; b.holder.ai = null; b.holder = null; b.st = 'loose'; b.shot = null; b.pass = null;
  b.x = -s * HX * 0.6; b.z = 5; b.y = 1; b.vx = b.vz = 0; b.vy = 0; m.ballFreeAt = m.time; m.shotOn = false;
  let mate = false;
  for (let i = 0; i < 60 * 12 && m.ball.st === 'loose' && m.phase === 'live'; i++) {
    m.stick('move', b.x > me.x ? -1 : 1, 0, { rx: 1, rz: 0, fx: 0, fz: 1 });        // straight away from it
    m.tick(DT);
    const c = m.chase && m.chase.on && m.chase.by[me.team]; if (c) { assert.notEqual(c, me, 'the man with the stick was sent'); mate = true; }
  }
  assert.notEqual(m.ball.st, 'loose', `game ${n}: nobody picked it up while you ran away from it`);
  assert(mate, `game ${n}: no teammate went for it`);
  mine++;
}
assert(mine >= 2, 'too few stick cases were played');

// 3. whole games: no ball ever sits, and the boards under the rim go the way they always have  (a swatted shot run down is not one of them, v134)
let eps = 0, longest = 0, oreb = 0, reb = 0, runs = 0;
for (let n = 0; n < GAMES; n++) {
  const m = game(n + 50, n % 2 === 1, (t, o) => { if (t === 'rebound' && !o.loose) { reb++; if (o.off) oreb++; } if (t === 'feed' && /loose ball/.test(o.text)) runs++; });
  let t0 = null;
  for (let i = 0; i < 60 * 60 * 30 && !m.done; i++) {
    m.tick(DT);
    if (m.me && m.me.act && m.me.act.user && !m.me.act.rel) { if (m.me.act.type === 'ft') m.releaseFT(0.8); else if (m.me.act.type === 'shot') m.release(0.8); }   // nobody is holding the phone
    if (m.ball.st === 'loose' && m.phase === 'live') { if (t0 == null) { t0 = m.time; eps++; } longest = Math.max(longest, m.time - t0); } else t0 = null;
  }
  assert(m.done, 'game ' + n + ' never finished');
}
assert(longest < 6, 'a ball stayed loose for ' + longest.toFixed(1) + ' s');
const share = oreb / Math.max(1, reb);
assert(share > 0.12 && share < 0.385,   // (12 short games: give or take 3 points, twice. 27% over 30 games before v134, 29% after, 31 to 32% on the rosters of v163 and v164)
  'offensive rebound share moved: ' + (share * 100).toFixed(1) + '%');
console.log('loose ball ok', JSON.stringify({ season: L.season, drops, chases, slowest: +slowest.toFixed(2), stick: mine, games: GAMES, loose: eps, longest: +longest.toFixed(2), runDowns: runs, orebShare: +(share * 100).toFixed(1) }));
