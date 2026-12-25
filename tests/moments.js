// v85 play by moments: node tests/moments.js [seasons ahead] [games]. Whole games simmed with the computer on your player,
// stopped at every moment the director asks about. Some are declined; the rest are taken over with takeOver(), left to a
// simple bot on the stick and the buttons, and handed back. Men from today's league and from seasons ahead, both quarter
// lengths. The game must finish, the box score must add up, and every line must read right.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js'), Mo = require(root + '/moments.js');
const AHEAD = process.argv[2] != null ? +process.argv[2] : 5, GAMES = +process.argv[3] || 10, SHOW = process.argv.includes('-v'), clone = x => JSON.parse(JSON.stringify(x)), DT = 1 / 60;
const L = S.cmNew({ seed: 21 }), now = clone(L.league.teams);
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const later = L.league.teams, five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => clone(t.roster.find(p => p.pos === pos) || t.roster[i]));
const kinds = {}, ends = {}, types = {}; let plays = 0; let asked = [], close = [], played = 0, total = 0, longest = 0, good = 0, lens = {};

function game(n, teams, qlen) {
  const us = five(teams[(n * 7) % teams.length]), them = five(teams[(n * 7 + 3) % teams.length]); us[n % 5].isMe = true;
  let seed = n * 977 + 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let D = null, Rd = null, end = null, pts = [0, 0];
  const M = new Match({ us, them, coach: Coach, qlen, mc: true, rnd, onEvent(t, o) { if (D) { D.event(t, o); if (M.autoMe) Rd.event(t, o); } if (t === 'score') pts[o.team] += o.pts; if (t === 'end') end = o; } });
  D = new Mo.Director(M); Rd = new Mo.Reader(M); M.autoMe = true;
  let i = 0, count = 0, lastEl = -99; const seen = [];
  for (; i < 900000 && !M.done; i++) {
    M.tick(DT);
    while (Rd.q.length) {   // the board: every play reads right and is somebody on that team's
      const P = Rd.q.shift(); plays++; types[P.type] = (types[P.type] || 0) + 1;
      assert(P.head && P.text && !/undefined|NaN|\bnull\b/.test(P.head + P.text + P.tag), P.head + ' | ' + P.text); assert(P.head.length <= 23, 'headline too long: ' + P.head); assert(P.text.length <= 110, 'too long: ' + P.text);
      assert(P.p && P.p.team === P.team, P.head); if (P.x != null) assert(Math.abs(P.x) < 17 && Math.abs(P.z) < 11 && Math.abs(P.s) === 1);
    }
    const mo = D.tick(); if (!mo) continue;
    count++; total++; kinds[mo.kind] = (kinds[mo.kind] || 0) + 1; seen.push(mo.kind);
    assert(mo.tag && mo.text && !/undefined|NaN|\bnull\b|\{/.test(mo.tag + mo.text), mo.text); assert(mo.text.length <= 95, 'too long: ' + mo.text); longest = Math.max(longest, mo.text.length);
    if (!mo.big) assert(mo.el - lastEl > 20, 'two asks ' + (mo.el - lastEl).toFixed(1) + 's apart'); lastEl = mo.el;
    if (mo.kind === 'clockD') assert(!mo.off && M.shot < 5.6 && (!/guarding/.test(mo.text) || M._manOf(M.me) === M.ball.holder));
    if (mo.kind === 'lead') assert(mo.off && mo.mar <= 0 && mo.mar >= -3);
    if (mo.kind === 'clutch') assert(M.quarter >= 4 && M.clock <= 120 && Math.abs(mo.mar) <= 8);
    if (SHOW && n < 3) console.log(Mo.qName(M.quarter), Mo.mmss(M.clock), M.score.join('-'), '[' + mo.tag + ']', mo.text);
    if (rnd() < 0.35) { D.skip(mo); continue; }
    // hop in
    D.begin(mo); const pos0 = M.all.map(p => [p.x, p.z]), h0 = M.ball.holder; assert(M.takeOver()); assert(!M.autoMe);
    M.all.forEach((p, k) => assert.deepEqual([p.x, p.z], pos0[k], 'somebody moved')); assert.equal(M.ball.holder, h0);
    const st0 = M.userState(); assert(['ball', 'off', 'def', 'ft', 'sim'].includes(st0) , 'hopped in and got ' + st0 + ' in ' + mo.kind);
    if (mo.kind === 'clockO' || mo.kind === 'fast') assert.equal(st0, 'ball', mo.kind + ' ' + st0); if (mo.kind === 'clockD') assert.equal(st0, 'def');
    let k = 0, why = null, B = { rx: 0, rz: 1, fx: 1, fz: 0 };
    for (; k < 60 * 60 * 14 && !(why = D.over()); k++) {
      const st = M.userState();
      if (k % 20 === 0) { const a = rnd() * 6.28; if (st === 'ball' || st === 'drive') M.pad(rnd() < 0.5 ? 'down' : 'move', Math.cos(a) * 0.8, Math.sin(a) * 0.8, B); else if (rnd() < 0.5) M.stick('down', Math.cos(a), Math.sin(a), B); else M.stick('up'); }
      if (st === 'ball' && M.me.hold > 1 && rnd() < 0.03) { if (rnd() < 0.6) { M.command('shoot'); } else M.command('pass', M.bestPass()); }
      if (st === 'shot' && M.me.act.t > 0.4 && rnd() < 0.2) M.release(rnd());
      if (st === 'ft' && rnd() < 0.05) M.releaseFT(rnd());
      if (st === 'def' && rnd() < 0.01) M.command(rnd() < 0.5 ? 'steal' : 'block');
      M.tick(DT);
    }
    assert(why, mo.kind + ' never ended: ' + M.phase + ' ' + M.clock); ends[why] = (ends[why] || 0) + 1; (lens[mo.until] = lens[mo.until] || []).push(k / 60);
    M.handBack(); assert(M.autoMe); const r = D.finish(); Rd.reset(); played++; if (r.good) good++;
    assert(r.text && !/undefined|NaN/.test(r.text + r.sub)); if (SHOW && n < 3) console.log('     ->', why, (k / 60).toFixed(1) + 's', r.text, '|', r.sub, r.good ? '(good)' : '');
  }
  assert(M.done && end, 'the game never finished: ' + M.phase + ' Q' + M.quarter + ' ' + M.clock);
  [0, 1].forEach(t => { const sum = M.teams[t].p.reduce((a, p) => a + p.line.pts, 0); assert.equal(sum, M.score[t], 'the box score does not add up'); assert.equal(pts[t], M.score[t]); });
  assert(M.score[0] !== M.score[1]); M.all.forEach(p => { const l = p.line; assert(l.fgm <= l.fga && l.ftm <= l.fta && l.tpm <= l.tpa); });
  const sm = D.summary(); assert.equal(sm.asked, count); asked.push(count); if (Math.abs(M.score[0] - M.score[1]) < 25) close.push(count);
  if (SHOW) console.log('game', n, qlen / 60 + 'm', M.score.join('-'), 'asked', count, seen.join(' '));
}
for (let n = 0; n < GAMES; n++) game(n, n % 2 ? later : now, n % 3 === 2 ? 720 : 360);
const avg = asked.reduce((a, b) => a + b, 0) / asked.length;
assert(avg >= 5 && avg <= 14, 'asked ' + avg.toFixed(1) + ' times a game'); assert(Math.min(...close) >= 3 && Math.min(...asked) >= 1, 'a game with ' + Math.min(...asked) + ' moments');   // (a 30-point rout has little to ask about)
assert(Object.keys(kinds).length >= 6, 'only ' + Object.keys(kinds).join(', '));
console.log('games', GAMES, 'asked a game', avg.toFixed(1), 'min', Math.min(...asked), 'max', Math.max(...asked), 'played', played, 'good', good, 'longest line', longest);
console.log('kinds', JSON.stringify(kinds), 'ends', JSON.stringify(ends), Object.keys(lens).map(k => k + ' ' + (lens[k].reduce((a, b) => a + b, 0) / lens[k].length).toFixed(1) + 's').join(', ')); console.log('OK');
