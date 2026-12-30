// v89 line changes: node tests/line-changes.js [summers ahead] [games]. Live games with each team's backups checking in
// for their minutes, on today's rosters and on the ones the league generates `summers` ahead, at both quarter lengths,
// with the computer on your player and with a bot taking the stick for stretches. A starter and his backup share their
// position for the whole game, you never come off, the five who started close a close game, and the box score's minutes
// are the time each man spent on the floor.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem() {}, removeItem() {} };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js'); global.window = global; global.HR = { Tend: require(root + '/tendencies.js'), College: require(root + '/college.js'), Sim: S };
const AHEAD = process.argv[2] != null ? +process.argv[2] : 5, GAMES = +process.argv[3] || 12, DT = 1 / 60, POS = ['PG', 'SG', 'SF', 'PF', 'C'];
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

// ---- 1. the engine, on league rosters now and `AHEAD` summers from now
const L = S.cmNew({ seed: 31, noSave: true }), plans = t => S.teamRotation(L, t.id), by = (t, id) => t.roster.find(p => p.id === id);
const rows = t => plans(t).map(r => ({ start: by(t, r.starter.id), back: by(t, r.backup.id), min: r.starter.min }));
const off = [], startMin = [], benchPer36 = []; let games = 0, subs = 0, blow = 0, closers = 0, hops = 0;
function game(n, qlen, bot) {
  // neighbours in strength, so most games are games; every fourth is a mismatch, for the mop-up
  const str = t => plans(t).reduce((a, r) => a + r.starter.ovr, 0), T = L.league.teams.slice().sort((a, b) => str(a) - str(b));
  const A = T[(n * 7) % T.length], B = T[(n * 7 + (n % 4 === 3 ? 11 : 1)) % T.length], rot = { us: rows(A), them: rows(B) };
  const meAt = n % 5, me = Object.assign({}, rot.us[meAt].start, { isMe: true }); rot.us[meAt] = { start: me, back: rot.us[meAt].back, min: 34 };
  let seed = n * 977 + 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, log = [];
  const M = new Match({ us: rot.us.map(r => r.start), them: rot.them.map(r => r.start), plans: { us: Coach.planFor(A, A.roster), them: Coach.planFor(B, B.roster) }, coach: Coach, qlen, mc: true, rnd, rot,
    onEvent(t, o) { if (t === 'subs') { subs++; log.push(o); o.list.forEach(x => assert(x.on && x.off && x.on !== x.off)); } if (t === 'feed') assert(!/undefined|NaN|null/.test(o.text), o.text); } });
  M.autoMe = true; assert(M.lc && M.lc.slots.length === 9, 'nine men have a backup, you do not');
  const slots = M.lc.slots, B0 = { rx: 0, rz: 1, fx: 1, fz: 0 }; let handsOn = 0;
  for (let i = 0; i < 2500000 && !M.done; i++) {
    if (bot && M.autoMe && i % 900 === 450 && rnd() < 0.5 && M.phase === 'live' && M.takeOver()) { handsOn = 300 + Math.floor(rnd() * 900); hops++; }
    if (handsOn > 0) {   // a bot on the stick and the buttons, straight through whatever line change comes
      const st = M.userState();
      if (i % 20 === 0) { const a = rnd() * 6.28; if (st === 'ball' || st === 'drive') M.pad(rnd() < 0.5 ? 'down' : 'move', Math.cos(a) * 0.8, Math.sin(a) * 0.8, B0); else if (rnd() < 0.5) M.stick('down', Math.cos(a), Math.sin(a), B0); else M.stick('up'); }
      if (st === 'ball' && M.me.hold > 1 && rnd() < 0.03) { if (rnd() < 0.6) M.command('shoot'); else M.command('pass', M.bestPass()); }
      if (st === 'shot' && M.me.act && M.me.act.t > 0.4 && rnd() < 0.2) M.release(rnd());
      if (st === 'ft' && rnd() < 0.05) M.releaseFT(rnd());
      if (st === 'def' && rnd() < 0.01) M.command(rnd() < 0.5 ? 'steal' : 'block');
      if (--handsOn === 0) M.handBack();
    }
    M.tick(DT);
    if (i % 600 === 0) {   // five a side, you among them, nobody twice, every man where his position is
      M.teams.forEach((Tm, t) => { assert.equal(Tm.p.length, 5); assert.equal(new Set(Tm.p.map(p => p.id)).size, 5); Tm.p.forEach((p, k) => { assert.equal(p.i, k); assert.equal(p.team, t); }); });
      assert(M.teams[0].p.includes(M.me)); assert.equal(M.all.length, 10); slots.forEach(s => { const on = M.teams[s.t].p[s.i]; assert(on === s.start || on === s.back); });
    }
  }
  assert(M.done, 'the game never finished: ' + M.phase + ' Q' + M.quarter + ' ' + M.clock); games++;
  const len = 4 * qlen + M.ot * Math.max(60, Math.round(qlen * 5 / 12)), k = 720 / qlen, R = M.result(), lead = Math.abs(M.score[0] - M.score[1]) * Math.sqrt(k), mop = M.lc.mop;
  // every position was played the whole game by the starter and his backup; you never came off
  slots.forEach(s => assert(Math.abs((s.start.sec || 0) + (s.back.sec || 0) - len) < 0.01, `${s.start.name} + ${s.back.name}: ${s.start.sec} + ${s.back.sec} of ${len}`));
  assert(Math.abs(M.me.sec - len) < 0.01); [0, 1].forEach(t => assert(Math.abs(R.players.filter(p => p.team === t).reduce((a, p) => a + p.sec, 0) - 5 * len) < 0.05));
  [0, 1].forEach(t => assert.equal(R.players.filter(p => p.team === t).reduce((a, p) => a + p.line.pts, 0), M.score[t], 'the box score does not add up'));
  R.players.forEach(p => { const l = p.line; assert(l.fgm <= l.fga && l.ftm <= l.fta && l.tpm <= l.tpa); assert(p.sec > 0 || l.pts + l.reb + l.ast === 0); });
  // the five who started finish it, unless it was a blowout
  if (mop) blow++; else { closers++; slots.forEach(s => assert.equal(M.teams[s.t].p[s.i], s.start, s.start.name + ' was not on the floor at the end of a ' + M.score.join('-') + ' game')); }
  // the minutes are the plan's, give or take the wait for a whistle (a blowout sits the starters early)
  slots.forEach(s => { const want = 48 - s.rest * 2 * 48, got = s.start.sec / 60 * k; startMin.push(got); if (!mop && !M.ot) off.push(Math.abs(got - want)); if (!mop && !M.ot) assert(Math.abs(got - want) < 6.5, `${s.start.name}: ${got.toFixed(1)} minutes, the plan was ${want.toFixed(1)}`);
    assert(s.back.sec > 0, s.back.name + ' never checked in'); benchPer36.push([s.back.line.pts, s.back.line.reb, s.back.line.ast, s.back.sec / 60]); });
  return { M, log, lead };
}
for (let n = 0; n < GAMES; n++) game(n, n % 3 === 2 ? 360 : 720, n % 2 === 1);
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
for (let n = 0; n < GAMES; n++) game(n + 40, n % 3 === 2 ? 360 : 720, n % 2 === 0);
assert(closers >= Math.min(4, GAMES), 'only ' + closers + ' games that were not blowouts'); if (GAMES >= 8) assert(blow > 0, 'no blowout to empty the bench in'); assert(hops > 10, 'the bot only took the stick ' + hops + ' times');
const bt = benchPer36.reduce((a, b) => a.map((v, i) => v + b[i]), [0, 0, 0, 0]), b36 = bt.slice(0, 3).map(v => v / bt[3] * 36);
assert(mean(off) < 2.5, 'minutes are ' + mean(off).toFixed(1) + ' off the plan on average'); assert(b36[0] >= 8 && b36[1] >= 3 && b36[2] >= 1.2, 'the reserves per 36: ' + b36.map(v => v.toFixed(1)));
console.log(`engine: ${games} games, ${(subs / games).toFixed(1)} line changes a game, ${blow} blowouts, starters ${mean(startMin).toFixed(1)} min (${mean(off).toFixed(1)} off the plan), reserves per 36: ${b36.map(v => v.toFixed(1)).join(' / ')}, the bot took over ${hops} times`);

// ---- 2. a career: the box score of a game played live is what happened on the floor
const c = S.newCareer({ name: 'Line Change', number: 8, position: 'SG', look: { skin: 1, hair: 'buzz', heightIn: 77, weightLb: 205, wingspanIn: 81 }, seed: 12, noSave: true });
const liveGame = (n, qlen) => {
  c.player.energy = 90; const gs = S.startGame(c), chart = { us: S.teamRotation(c), them: S.teamRotation(c, gs.opp.id) }; let seed = n * 131 + 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  assert(gs.liveRot && gs.liveRot.us.length === 5 && gs.liveRot.them.length === 5);
  const M = new Match({ us: gs.lu.us, them: gs.lu.them, plans: gs.gplan, coach: Coach, qlen, mc: true, rnd, rot: gs.liveRot, onEvent() {} }); M.autoMe = true;
  for (let i = 0; i < 2500000 && !M.done; i++) M.tick(DT);
  const done = M.applyTo(gs), e = c.gameLog[c.gameLog.length - 1], G = (4 * qlen + M.ot * Math.max(60, Math.round(qlen * 5 / 12))) / 60;
  assert(done && done.result); assert(Math.abs(done.result.myLine.min - G) < 0.51, 'you played ' + done.result.myLine.min + ' of ' + G);
  ['us', 'them'].forEach((k, t) => {
    const row = {}; e.box[k].forEach(r => { row[r[0]] = { min: r[6], pts: r[7], gs: r[5], name: r[1] }; });
    assert(Math.abs(e.box[k].reduce((s, r) => s + r[6], 0) - 5 * G) < 0.51, k + ' minutes');   // half minutes (a short overtime) may round either way
    assert.equal(e.box[k].reduce((s, r) => s + r[7], 0), M.score[t], k + ' points');
    M.result().players.filter(p => p.team === t).forEach(p => { const r = row[p.isMe ? 'me' : p.id]; assert(r && Math.abs(r.min - p.sec / 60) <= 1.01, `${r && r.name}: ${r && r.min} in the box, ${(p.sec / 60).toFixed(1)} on the floor`); assert.equal(r.pts, p.line.pts, r.name + ' points'); });
    chart[k].forEach(r => { const s = row[r.starter.isMe ? 'me' : r.starter.id], b = row[r.backup.id]; assert(s.gs && !b.gs); if (r.starter.isMe) assert.equal(b.min, 0, 'your backup played'); else { assert(Math.abs(s.min + b.min - G) <= 1.01, `${r.pos}: ${s.min} + ${b.min}`); assert(b.min > 0, b.name + ' sat all game'); } if (r.third) assert.equal(row[r.third.id].min, 0); });
  });
};
for (let n = 0; n < 4; n++) liveGame(n, n % 2 ? 360 : 720);
for (let n = 0; n < 6; n++) { c.player.energy = 90; S.startGame(c).simToEnd(); }   // and a simmed one after it is still 240
{ const e = c.gameLog[c.gameLog.length - 1]; ['us', 'them'].forEach(k => assert([240, 265, 290].includes(e.box[k].reduce((s, r) => s + r[6], 0)))); }
const mates = c.league.teams.find(t => t.id === c.player.teamId).roster.map(p => ({ p, a: S.seasonAvg(c, p) })).filter(x => x.a && x.a.g >= 8 && !x.a.gs);
assert(mates.length >= 3); mates.forEach(x => assert(x.a.pts / x.a.min * 36 >= 3.5, `your teammate ${x.p.name}: ${x.a.min} minutes, ${x.a.pts} points`));
console.log('career: 4 live games and 6 simmed, your bench: ' + mates.map(x => `${x.a.min} min ${x.a.pts} pts ${x.a.reb} reb ${x.a.ast} ast`).join(' | ')); console.log('OK');
