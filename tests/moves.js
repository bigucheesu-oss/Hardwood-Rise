// v134 passes, shot fakes, passes out of a jumper, blocks and boards: node tests/moves.js [summers ahead] [games].
// Whole computer games: every move is drawn from beginning to end without a jump in it, the ball is never in two places, a pass leaves
// from the hand it is in and gets there when it always did, a flashy one goes the way it says it goes, a blocked shot is a live ball (or
// out of play, and the shooting team keeps it), and nobody is left standing in the middle of something. Then you: a tap is the fake, a
// hold is the shot, and PASS while you are up gives it away. Then the pictures, every size of man from every side.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'), hy = Math.hypot, DT = 1 / 60;
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
global.window = global; global.HR = {}; global.ImageData = function (d, w, h) { this.data = d; this.width = w; this.height = h; };
for (const f of ['tools', 'impact', 'sim', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match', 'sprites']) require(root + '/' + f + '.js');
const S = HR.Sim, Match = HR.Match, Coach = HR.Coach, M = HR.Sprites.MOVES, PASS = Match.PASS, AHEAD = process.argv[2] != null ? +process.argv[2] : 5, GAMES = +process.argv[3] || 4, clone = x => JSON.parse(JSON.stringify(x));
const L = S.cmNew({ seed: 33, noSave: true });
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const T = L.league.teams, five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => clone(t.roster.find(p => p.pos === pos) || t.roster[i]));

// the engine and the drawings agree on when and where the ball leaves
for (const k in PASS) { const s = PASS[k], d = M[k]; assert(d, k + ' is not drawn'); assert.equal(s.at, d.at); assert.equal(s.end, d.end); assert.equal(s.aim || 0, d.aim || 0); const r = d.T.find(e => e[0] === d.at); assert(r, k); s.h.forEach((v, j) => assert(Math.abs(v - r[19 + j]) < 0.02, k + ' leaves from somewhere else')); }

const N = {}, how = {}, inc = (o, k) => { o[k] = (o[k] || 0) + 1; }; let boards = 0, loose = 0, live = 0, kept = 0; const NC = { hit: 0, called: 0, beef: 0, up: [], called_: [] };
for (let n = 0; n < GAMES; n++) {
  let seed = n * 977 + 11, blk = null, dn = new Map(); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, last = new Map(), passes = new Set();
  const m = new Match({ us: five(T[(n * 5) % T.length]), them: five(T[(n * 5 + 3) % T.length]), coach: Coach, qlen: 200, rnd, onEvent(t, o) { if (t === 'block') { inc(how, o.how); assert(o.how, 'a block with no name'); blk = { t: m.time, by: o.team, shot: m.shot }; } if (t === 'rebound' && o.loose) loose++; if (t === 'nocall') NC.beef++; if (t === 'foul' && o.shots) NC.called++; } });
  for (let i = 0; i < 300000 && !m.done; i++) {
    m.tick(DT); const b = m.ball, P = b.pass;
    if (P && P.z && b.st === 'pass') {
      if (!passes.has(P)) { passes.add(P); inc(N, P.z.k); }
      const v = m.passView(0), z = P.z; assert(v, 'nobody knows where the ball is');
      if (P.from.pz === z && P.t < z.w) { assert(v.hid && P.from.mq && P.from.mq.ball, z.k + ' the ball left before he threw it'); }
      if (P.lv && !v.hid && !P.lv.hid) assert(hy(v.x - P.lv.x, v.z - P.lv.z) < 1.2, 'the ball jumped ' + hy(v.x - P.lv.x, v.z - P.lv.z)); P.lv = v;
      if (!P.chk && !v.hid && P.t - z.w < 0.03) { P.chk = 1; assert(hy(v.x - P.from.x, v.z - P.from.z) < 1.9, z.k + ' left from nowhere near him ' + hy(v.x - P.from.x, v.z - P.from.z)); }
      if (z.k === 'back') assert(z.keep * z.hand < 0, 'behind the back to the side the ball was on'); if (z.k === 'nolook') assert(z.eye && z.keep * z.hand > 0);
    }
    if (blk) { if (b.st === 'loose') assert(m._swatOf() || m.time - blk.t > 6, 'a block that is only a rebound'); else { const h = b.holder; live += h ? 1 : 0; if (!h && m.phase === 'inbound') { kept++; assert.equal(m.off.team, 1 - blk.by, 'out off the blocker: it is still their ball'); assert(m.shot <= 24); } blk = null; } }
    m.all.forEach(p => {
      const q = p.mq, r = last.get(p); if (p.act && p.act.type === 'board') boards++;
      if (q) { assert(M[q.k], 'no such move ' + q.k); assert(q.t >= -1e-9 && (M[q.k].loop || q.t <= M[q.k].end + 0.03), q.k + ' ' + q.t); assert(!(q.ball && b.holder !== p && b.st !== 'pass'), q.k + ' with a ball he does not have');
        if (r && r.k === q.k && r.hand === q.hand && q.t >= r.t) assert(q.t - r.t < 0.09, q.k + ' skipped ' + (q.t - r.t)); }
      const K = p.hit, A = p.act; if (K && K.nc && !K.seen) { K.seen = 1; NC.hit++; assert(!m.ball.shot || !m.ball.shot.foul, 'called after all'); }
      if (A && A.type === 'down') { dn.set(p, [A, (dn.has(p) && dn.get(p)[0] === A ? dn.get(p)[1] : 0) + DT]); assert(b.holder !== p, 'he has the ball on the floor'); } else if (dn.has(p)) { const [a, t] = dn.get(p); (a.hit.nc ? NC.up : NC.called_).push(t); dn.delete(p); }
      if (p.beef && p.beef.t > 0) { assert(p.beef.el < 6.5, 'still at it'); assert(b.holder !== p); }
      last.set(p, q ? { k: q.k, t: q.t, hand: q.hand } : null);
      if (p.act && p.act.type === 'contest') { p.act.seen = (p.act.seen || 0) + 1; assert(p.act.seen < 120, 'he never came down'); }
    });
  }
  assert(m.done, 'the game never finished');
}
console.log('+' + AHEAD + ' summers', JSON.stringify(N), 'blocks', JSON.stringify(how), 'loose balls won', loose, 'out of play', kept);
const mean = l => l.reduce((x, y) => x + y, 0) / (l.length || 1); console.log('no calls', NC.hit, 'beside', NC.called, 'called | he let the ref know', NC.beef, '| down', mean(NC.up).toFixed(2), 's, called', mean(NC.called_).toFixed(2), 's');
assert(NC.hit && NC.hit < NC.called * 0.6, 'the refs'); assert(NC.beef && NC.beef <= NC.hit); if (NC.up.length) assert(mean(NC.up) < mean(NC.called_) - 0.3, 'he gets up quicker when nobody blew for it');
const fancy = N.whip + N.nolook + (N.back || 0) + (N.drop || 0), all = Object.values(N).reduce((a, b) => a + b, 0);
assert(fancy / all > 0.1 && fancy / all < 0.45, 'flashy ' + fancy / all); assert(N.chest > N.whip && N.back && N.jpass && N.bounce); assert(loose > GAMES && boards && live);
assert(N.jpass >= GAMES && N.jpass < all * 0.06, 'passes out of a jumper: ' + N.jpass);   // v136 not a rarity, not every trip

// v136 smothered in the air with somebody open: smart passers give it up far more than poor ones, whoever they are
{
  const m = new Match({ us: five(T[0]), them: five(T[1]), coach: Coach, qlen: 300, rnd: Math.random, onEvent() {} }), p = m.teams[0].p[0], d = m.teams[1].p[0]; while (m.phase !== 'live' || m.ball.st !== 'held') m.tick(DT);
  const C = Match.COURT, s = m.teams[0].s, rate = (pass, mind) => { p.a = Object.assign({}, p.a, { pass }); p.mind = mind; let k = 0; for (let i = 0; i < 400; i++) {
    m.off.team = 0; m.phase = 'live'; m.shot = 14; m.clock = 100; m.all.forEach((q, j) => { q.act = null; q.y = q.vy = q.vx = q.vz = q.stun = 0; q.oob = false; q.x = q.team ? -s * 9 : s * (C.HX - 1); q.z = q.team ? j - 7 : [0, 6.8, -6.8, 5.5, -5.5][j % 5]; });
    p.x = s * (C.HX - 5.5); p.z = 0; p.fx = s; p.fz = 0; d.x = p.x + s * 0.75; d.z = 0; d.y = 0.45; d.act = { type: 'contest', pose: 'reach', t: 0.3, T: 0.7, frame: 1, jumpAt: 0, jumped: true }; m.ball.holder = p; m.ball.st = 'held'; m.ball.pass = null; p.y = 0.3;
    p.act = { type: 'shot', kind: 'jumper', pose: 'shoot', t: 0.4, T: 1, relT: 0.52, jumped: true, frame: 1 }; m._act(p, DT); if (m.ball.pass && m.ball.pass.from === p) k++; } return k / 400; };
  const poor = rate(50, -0.5), ok = rate(72, 0), good = rate(88, 0.6); console.log('smothered, somebody open: poor passer gives it up', poor, 'decent', ok, 'smart one', good); assert(poor < 0.15 && ok > 0.3 && good > 0.6);
}

// you
{
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, us = five(T[0]); us[0].isMe = true; let ev = 0;
  const m = new Match({ us, them: five(T[3]), coach: Coach, qlen: 720, rnd, onEvent(t, o) { if (t === 'move' && o.move === 'pumpfake' && o.me) ev++; } }), me = m.me; m.autoMe = false; let f = 0, j = 0, bit = 0, sh = 0;
  for (let i = 0; i < 300000 && !m.done && (f < 12 || j < 12 || sh < 6); i++) {
    m.autoMe = m.phase === 'ft'; m.tick(DT); if (m.userState() !== 'ball' || me.act || me.hold < 0.5 || i % 7) continue; if (m._shotEV(me, 0).d < 3) continue;
    m.shotHold(true); m.command('shoot'); const A = me.act; if (!A || A.type !== 'shot' || A.kind !== 'jumper') { m.shotHold(false); continue; }
    const w = (f + j + sh) % 3;
    if (w === 0) { for (let k = 0; k < 6; k++) m.tick(DT); m.shotHold(false); assert(m.pumpFake(), 'a tap was not a fake'); const F = me.act, fga = me.line.fga; let c = 0; while (me.act === F && c++ < 60) { m.tick(DT); if (me.act === F) assert(me.jq && me.jq.ball); } assert(c < 40); assert.equal(me.line.fga, fga); assert.equal(m.ball.holder, me); f++; if (F.got) bit++; }
    else if (w === 1) { for (let k = 0; k < 22; k++) m.tick(DT); assert(!m.pumpFake(), 'too late to fake it'); const q = m.bestPass(); if (me.act !== A || A.rel || q < 0) { m.shotHold(false); sh++; continue; } const fga = me.line.fga; assert(m.command('pass', q)); assert.equal(m.ball.pass.z.k, 'jpass'); assert.equal(me.line.fga, fga); m.tick(DT); assert(me.mq); m.shotHold(false); j++; }
    else { let c = 0; while (!A.rel && me.act === A && c++ < 90) m.tick(DT); assert(A.rel, 'a held shot never went up'); m.shotHold(false); sh++; }
  }
  assert(f >= 12 && j >= 8 && ev >= f, 'fakes ' + f + ' jump passes ' + j); console.log('you: fakes', f, 'bitten on', bit, 'jump passes', j, 'shots', sh);
}

// the pictures: every move, small and big men, from all round, standing and on the run. Each is a small step from the last
{
  const kit = { primary: '#3344aa', secondary: '#ffffff', number: 11 }; let pics = 0, worst = 0, wk = '';
  for (const h of [70, 79, 88]) { const look = { heightIn: h, weightLb: h * 3 - 20, skin: 2, hair: 'afro', hairColor: '#111', shoes: '#fff', wingspanIn: h + 5 };
    for (const k in M) for (const [v, face, fl] of [['f', Math.PI, 1], ['b', 0.2, 1], ['s', 1.5, 1], ['s', -1.5, -1]]) for (const m of M[k].air ? [0] : [0, 1]) { let was = null;
      for (let i = 0; i <= (M[k].loop || M[k].end) * 60; i++) { const c = HR.Sprites.move(look, kit, { k, t: i / 60, hand: 1, aim: 0.5, face, go: face, m, ph: 0.3, g: 1, fl, look: 0 }, v); assert(c && c.img, k); pics++;
        let top = 1e9, n = 0; for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (c.img.data[(y * c.w + x) * 4 + 3]) { n++; if (y < top) top = y; } assert(n > 300, k + ' is not all there');
        if (was) { let d = 0; for (let q = 3; q < was.length; q += 4) if (!!was[q] !== !!c.img.data[q]) d++; if (d / n > worst) { worst = d / n; wk = k + v; } } was = c.img.data; } } }
  // v135 going down: every kind of fall, to both sides, facing us and facing away, from the bump until he is up. One movement
  const D = [0.3, 0.16, 0.39, 0.4, 0.3, 0.35, 0.5], F = HR.Sprites.tumble, FS = [];
  for (const h of [70, 88]) for (const how of [0, 1]) for (const roll of how ? [0] : [0, 3]) for (const v of ['f', 'b']) for (const fl of [1, -1]) { let was = null, tall = 0; const look = { heightIn: h, weightLb: h * 3 - 20, skin: 2, hair: 'afro', hairColor: '#111', shoes: '#fff', wingspanIn: h + 5 };
    for (let st = 0; st < 7; st++) { if (st === 2 && !roll) continue; for (let t = 0; t < D[st]; t += DT) { const c = F(look, kit, { how, st, r: st === 5 ? t * 5.5 : st === 2 ? t / 0.13 : t / D[st], arm: h > 80 ? 'flex' : '' }, v, fl); assert(c && c.img); pics++;
      let top = c.h, n = 0, low = 0; for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (c.img.data[(y * c.w + x) * 4 + 3]) { n++; if (y < top) top = y; low = y; } assert(n > 300); if (st > 1) assert.equal(low, c.h - 1, 'he is not on the floor'); const H = c.h - top; if (st === 3 && !how) assert(H < tall * 0.62, 'still up'); tall = Math.max(tall, H); if (st === 6 && t + DT >= D[6]) assert(H > tall * 0.8, 'he never got up');
      if (was) { let d = 0; for (let q = 3; q < was.length; q += 4) if (!!was[q] !== !!c.img.data[q]) d++; assert(d / n < 0.85); FS.push(d / n); } was = c.img.data; } } }
  FS.sort((a, b) => a - b); const mid = FS[FS.length >> 1], hi = FS[Math.floor(FS.length * 0.95)]; assert(mid < 0.18 && hi < 0.5, 'the falls are jerky: ' + mid + ' ' + hi);   // (turning over is the only big one)
  console.log('falls, usual step', (mid * 100).toFixed(0) + '%, all but one in twenty under', (hi * 100).toFixed(0) + '%');
  console.log(pics, 'pictures, the biggest step', (worst * 100).toFixed(0) + '% of him', wk); assert(worst < 0.62);
}
console.log('moves ok');
