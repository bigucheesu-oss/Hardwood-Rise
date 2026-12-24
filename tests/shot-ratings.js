// v86 shooting ratings: node tests/shot-ratings.js [seasons ahead]. A thumb with a steady rhythm (it lets go about a fiftieth
// of a second either side of where it means to) shoots through the real engine and the meter's own arithmetic: spot drills
// and free throws in the practice gym, and jumpers in whole five-on-five games it plays itself. The men are the ones the
// league generates: today's rosters and the rosters seasons from now, at their own ratings, plus one man walked up the scale.
// What has to hold, whoever the player is: a poor shooter can't be timed into a great one, and every step up the rating pays.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js');
global.window = global; global.HR = { Sim: S, LoveGfx: { css: c => String(c), VENUES: {}, bodyLook: () => ({}) } }; global.document = { createElement: () => ({ getContext: () => ({}) }) };
for (const f of ['days', 'practice']) require(path.join(root, f + '.js'));
const PR = HR.Practice, AHEAD = process.argv[2] != null ? +process.argv[2] : 6, clone = x => JSON.parse(JSON.stringify(x)), DT = 1 / 60, TOP = 0.96;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, pc = x => (x * 100).toFixed(0) + '%';
const L = S.cmNew({ seed: 17 }), now = clone(L.league.teams);
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const later = L.league.teams;
assert(later.reduce((a, T) => a + T.roster.filter(p => now.some(N => N.roster.some(q => q.id === p.id))).length, 0) < later.reduce((a, T) => a + T.roster.length, 0) * 0.7, 'the later league is still today\'s');

// ---- the curves themselves
const RS = [40, 45, 50, 57, 65, 70, 75, 80, 85, 90, 95, 99];
RS.forEach((r, i) => { if (i) { assert(Match.greenSize(r) >= Match.greenSize(RS[i - 1])); assert(Match.formWobble(r) <= Match.formWobble(RS[i - 1])); } });
assert(Match.greenSize(80) > Match.greenSize(57) * 2.2 && Match.greenSize(40) >= 0.03 && Match.greenSize(99) <= 0.2 && Match.greenSize(92) >= 0.15);
assert.equal(Match.formWobble(94), 0); assert(Match.formWobble(57) > 0.09 && Match.formWobble(40) <= 0.13);

// ---- the thumb: the page's meter (ui.js openLiveMeter / greenTiming), and a hand that means the top every time
let gs = 4242; const gr = () => (gs = (gs * 16807) % 2147483647) / 2147483647, gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += gr(); return (u - 3) / Math.sqrt(0.5); };
function greenTiming(pos, m) {
  const slack = Math.max(0, (m.step || 0) - m.zoneWidth) / 2, lo = m.zoneStart - slack, hi = m.zoneStart + m.zoneWidth + slack, band = Math.max(0.06, m.zoneWidth);
  if (pos >= lo && pos <= hi) return 1;
  const early = pos < lo, d = early ? lo - pos : pos - hi;
  return d <= band ? 0.92 - 0.3 * d / band : Math.max(0, 0.55 * (1 - (d - band) / 0.3));
}
const SIG = 0.02;
// call after every tick: it shoots jumpers and free throws the way a person holding SHOOT does. A plain thumb has learned
// the usual rhythm and lets go on it; one that `watch`es the meter picks up part of a slow rise (there is no time on a quick one)
function Thumb(m, watch) {
  let meter = null, plan = 0, ft = null;
  return function () {
    const me = m.me, A = me && me.act;
    if (A && A.type === 'shot' && A.user && !A.rel) {
      if (!meter) {
        const w = m.greenWindow(null), rel = A.relT || (A.kind === 'dunk' ? 0.36 : A.kind === 'layup' ? 0.4 : 0.52); meter = { zoneStart: TOP - w, zoneWidth: w };
        const usual = A.kind === 'jumper' ? 0.52 : rel, read = watch && A.pace ? 0.8 * clamp((A.relT - A.gT - 0.18) / 0.2, 0, 1) : 0;
        plan = usual + read * (rel - usual) + gauss() * SIG;
      }
      if (A.t + DT / 2 >= plan) {
        const k = TOP - meter.zoneWidth / 2, rel = A.relT || 0.52; meter.step = A.pace ? k * m.meterRate() / 60 : k / (60 * rel);
        const v = greenTiming(clamp(A.pace ? m.meterAt() * k : A.t / (rel / k), 0, 1), meter); m.shotHold(false); m.release(v); return { kind: A.kind, three: !!A.three, green: v >= 1, pace: A.pace || 1 };
      }
    } else meter = null;
    if (A && A.type === 'ft' && A.user && !A.rel) {
      // hold anywhere: the bar fills, the top of it at this one's pace, and the hand lets go where the middle of the green usually is
      if (!ft) { const w = m.greenWindow('ft'), pace = m.ftPace(), mid = TOP - w / 2; m.ftHold(true); ft = { zoneStart: TOP - w, zoneWidth: w, pos: 0, pace, plan: mid / 0.95 + (watch ? 0.5 : 0) * (mid - 0.42) / 0.95 * (pace - 1) + gauss() * SIG, t: 0 }; }
      ft.t += DT; ft.pos = Math.min(1, ft.pos + 0.95 * DT / (ft.pos >= 0.42 ? ft.pace : 1));
      if (ft.t >= ft.plan || ft.pos >= 1) { const v = greenTiming(ft.pos, ft); m.ftHold(false); m.releaseFT(v); ft = null; return { kind: 'ft', green: v >= 1 }; }
    } else ft = null;
    return null;
  };
}
// ---- the practice gym
function gym(pl, teams, T, drill, seed, watch) {
  const st = { player: Object.assign(clone(pl), { position: pl.pos, teamId: T.id }), rng: seed, season: 1, phase: 'regular', schedule: [], league: { teams }, teamId: T.id };
  const s = PR.setup(st, drill); let sd = seed * 31 + 7, end = null, made = 0, n = 0, greens = 0; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const m = new Match({ us: [Object.assign(clone(pl), { isMe: true })], them: [s.coach], coach: Coach, mc: true, rnd, street: { to: 9999, prac: s.prac }, onEvent(t, o) { if (t === 'pcend') end = o; if (t === 'score' && o.me) made++; } });
  const thumb = Thumb(m, watch); let wait = 0;
  for (let i = 0; i < 60 * 400 && !end; i++) {
    m.tick(DT);
    if (m.userState() === 'ball' && !m.me.act) { wait += DT; if (wait > 0.2) { m.shotHold(true); m.command('shoot'); } } else wait = 0;
    const r = thumb(); if (r) { n++; if (r.green) greens++; }
  }
  assert(end, drill + ' never finished'); assert.equal(n, s.prac.n, drill + ': ' + n + ' shots');
  return [made, n, greens];
}
const ATTR = { corner: 'three', arc: 'three', mid: 'mid', ft: 'ft' }, add = (a, b) => { a[0] += b[0]; a[1] += b[1]; a[2] += b[2]; return a; };
// one man walked up the scale, in every drill, on men from both leagues
const curve = {}, watched = {};
for (const drill of Object.keys(ATTR)) {
  curve[drill] = {}; watched[drill] = {};
  for (const r of [45, 57, 70, 80, 92]) {
    const tot = [0, 0, 0], wt = [0, 0, 0];
    for (let k = 0; k < 40; k++) {
      const teams = k % 2 ? later : now, T = teams[(k * 5) % teams.length], pl = clone(T.roster[k % Math.min(9, T.roster.length)]); pl.attrs[ATTR[drill]] = r;
      add(tot, gym(pl, teams, T, drill, k * 13 + r)); if (k < 20) add(wt, gym(pl, teams, T, drill, k * 13 + r + 5, true));
    }
    curve[drill][r] = tot[0] / tot[1]; watched[drill][r] = wt[0] / wt[1];
  }
  const c = curve[drill], w = watched[drill]; console.log(drill.padEnd(7), Object.keys(c).map(r => r + ': ' + pc(c[r])).join('  '), ' | watching the meter', Object.keys(w).map(r => r + ': ' + pc(w[r])).join('  '));
  [[45, 57], [57, 70], [70, 80], [80, 92]].forEach(([a, b]) => assert(c[b] > c[a], drill + ': ' + b + ' shoots no better than ' + a));
  if (drill === 'ft') { assert(c[57] < 0.8 && w[57] < 0.85, 'a 57 at the line makes ' + pc(c[57]) + ', ' + pc(w[57]) + ' watching'); assert(c[80] - c[57] > 0.1); assert(c[92] > 0.9); }
  else {
    const lim = drill === 'mid' ? 0.6 : 0.42;   // inside the arc is the easier jumper (v86.2)
    assert(c[57] < lim, drill + ': a 57 makes ' + pc(c[57])); assert(w[57] < lim + 0.08, drill + ': a 57 watching the meter makes ' + pc(w[57]));
    assert(c[80] - c[57] > 0.25, drill + ': 80 against 57'); assert(c[70] - c[57] > 0.06 && c[80] - c[70] > 0.1); assert(c[92] > 0.85, drill + ': a 92 makes ' + pc(c[92])); assert(c[45] > 0.15);
  }
}
// range: at the same rating the mid-range jumper is the easier one to make, the three the hardest
[45, 57, 70, 80].forEach(r => { const three = (curve.corner[r] + curve.arc[r]) / 2; assert(curve.mid[r] - three > (r < 50 ? 0.04 : 0.1), 'rated ' + r + ': mid-range ' + pc(curve.mid[r]) + ', threes ' + pc(three)); });
// the league's own men, at their own ratings, seasons from now
const bands = { three: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], ft: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] }, band = v => v < 64 ? 0 : v < 78 ? 1 : 2;
later.forEach((T, ti) => T.roster.forEach((pl, pi) => {
  if (pl.attrs.three >= 45) add(bands.three[band(pl.attrs.three)], gym(pl, later, T, (ti + pi) % 2 ? 'corner' : 'arc', ti * 40 + pi));
  if ((ti + pi) % 2) add(bands.ft[band(pl.attrs.ft)], gym(pl, later, T, 'ft', ti * 40 + pi + 9));
}));
for (const k of ['three', 'ft']) {
  const b = bands[k].map(x => x[0] / x[1]); console.log('generated men, ' + AHEAD + ' seasons on, ' + k + ':', bands[k].map((x, i) => ['under 64', '64 to 77', '78 and up'][i] + ' ' + pc(b[i]) + ' (' + x[1] + ' shots, ' + pc(x[2] / x[1]) + ' green)').join(' | '));
  bands[k].forEach(x => assert(x[1] >= 60, 'too few shots in a band')); assert(b[1] - b[0] > (k === 'ft' ? 0.05 : 0.1) && b[2] - b[1] > (k === 'ft' ? 0.03 : 0.1), k + ' bands ' + b.map(pc));
}

// ---- whole games: the thumb plays your man. It shoots the jumper when it has room, moves it on when it doesn't.
const five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => clone(t.roster.find(p => p.pos === pos) || t.roster[i]));
function game(n, teams, rating) {
  const us = five(teams[(n * 7) % teams.length]), them = five(teams[(n * 7 + 3) % teams.length]), me = us[1 + n % 2]; me.isMe = true; me.attrs.three = rating; me.attrs.mid = rating; me.attrs.ft = rating;
  let seed = n * 977 + 5 + rating, end = null; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, out = { j3: [0, 0, 0], j2: [0, 0, 0], ft: [0, 0, 0], ai: 0 };
  let last = null;
  const M = new Match({ us, them, coach: Coach, qlen: 300, mc: true, rnd, onEvent(t, o) {
    if (t === 'end') end = o;
    if (t === 'score' && o.team === 0 && last && o.who === M.me.name) { if (o.kind === 'ft' || o.pts === 1) { if (last.kind === 'ft') out.ft[0]++; } else if (last.kind === 'jumper') out[last.three ? 'j3' : 'j2'][0]++; last = null; }
  } });
  const thumb = Thumb(M);
  for (let i = 0; i < 60 * 60 * 40 && !M.done; i++) {
    M.tick(DT);
    const st = M.userState(), p = M.me;
    if (st === 'off' && i % 45 === 0) M.command('call');   // it wants the ball
    if (st === 'ball' && !p.act && p.hold > 0.3) {
      const e = M._shotEV(p, 0);
      if (e.d > 4.4 && e.d < 8.2 && e.c < 0.5) { M.shotHold(true); M.command('shoot'); }
      else if (p.hold > 1.5) M.command('pass', M.bestPass());
    }
    const r = thumb(); if (r) { last = r; if (r.kind === 'jumper') { const k = r.three ? 'j3' : 'j2'; out[k][1]++; if (r.green) out[k][2]++; } else if (r.kind === 'ft') { out.ft[1]++; if (r.green) out.ft[2]++; } }
    // the computer's men shoot the way they always have: no wobble for anybody the thumb isn't on
    M.all.forEach(q => { if (q !== p && q.act && q.act.type === 'shot') { out.ai++; assert(!q.act.user && !q.act.pace && (q.act.kind !== 'jumper' || !q.act.relT)); } });
  }
  assert(M.done && end, 'the game never finished: ' + M.phase + ' Q' + M.quarter + ' ' + M.clock);
  [0, 1].forEach(t => assert.equal(M.teams[t].p.reduce((a, q) => a + q.line.pts, 0), M.score[t], 'the box score does not add up'));
  return out;
}
const live = {}, show = x => x[0] + '-' + x[1] + ' ' + pc(x[0] / Math.max(1, x[1])) + ' (' + pc(x[2] / Math.max(1, x[1])) + ' green)';
for (const r of [55, 70, 85]) {
  const t = { j3: [0, 0, 0], j2: [0, 0, 0], ft: [0, 0, 0], ai: 0 };
  for (let n = 0; n < 14; n++) { const o = game(n, n % 2 ? later : now, r); add(t.j3, o.j3); add(t.j2, o.j2); add(t.ft, o.ft); t.ai += o.ai; }
  live[r] = t; assert(t.j3[1] >= 60 && t.j2[1] >= 25, 'only ' + t.j3[1] + ' threes and ' + t.j2[1] + ' mid-range jumpers'); assert(t.ai > 500);
  console.log('games, rated ' + r + ': threes ' + show(t.j3) + ', mid-range ' + show(t.j2) + ', free throws ' + t.ft[0] + '-' + t.ft[1]);
}
const l3 = r => live[r].j3[0] / live[r].j3[1], lj = r => (live[r].j3[0] + live[r].j2[0]) / (live[r].j3[1] + live[r].j2[1]);
assert(lj(70) - lj(55) > 0.06 && lj(85) - lj(70) > 0.08, 'in games: ' + [55, 70, 85].map(r => pc(lj(r))));
assert(l3(55) < 0.36, 'a 55 shoots ' + pc(l3(55)) + ' on threes in games');
console.log('OK');
