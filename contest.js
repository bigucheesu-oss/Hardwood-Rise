// Hardwood Rise — HR.Contest (v65, Shine: "a three point contest where its like a regular game with the 3d court ... you
// can watch the other contestants or skip to one or skip to the end").
// The All-Star Saturday three-point contest, played on the arena floor. It looks like a live game to the scene (teams,
// players, a ball, tick), so Scene.startMatch draws it with the same actors, and it adds the racks and the extra balls.
// Format (every season, any field): five racks round the arc from one corner to the other, four balls worth 1 and a
// money ball worth 2 on each; one rack of the shooter's choosing is all money balls; two deep balls worth 3 sit between
// the racks on either side of the top. 70 seconds. Everyone shoots a first round; the top three shoot the final.
// A tie that decides who goes through (or who wins) is settled by a 25-second shoot-off from the top rack.
// Whether a ball goes in comes from the shooter's Three Pointer rating, his rhythm and the clock, never from who he is.
// Plain script, no DOM, no THREE. Also runs in Node (require) for headless tests.
(function () {
  'use strict';
  var HR = typeof window !== 'undefined' ? (window.HR = window.HR || {}) : {};
  var HX = 12.725, RIM = 3.05, BASE = 14.325, SIDE = 7.62, BR = 0.155;   // v118 the NBA floor (match.js)
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  function g(a, k) { var v = +(a && a[k]); return isFinite(v) && v > 0 ? v : 50; }
  function trait(pl, k) { var t = pl && pl.traits; return t && t[k] != null ? +t[k] : 50; }
  function sur(n) { var p = String(n || '').split(' '); return p[p.length - 1]; }
  var POS_H = { PG: 74.5, SG: 77, SF: 79, PF: 81, C: 83.8 };

  // ---- the floor: where the shooter stands at each station, measured from the rim (angle 0 = straight out to the top)
  function spotAt(ang, r) { var a = ang * Math.PI / 180; return { x: HX - r * Math.cos(a), z: r * Math.sin(a) }; }
  var STATIONS = [
    { kind: 'rack', rack: 0, x: HX - 0.85, z: 7.0, name: 'LEFT CORNER' },
    { kind: 'rack', rack: 1, ang: 52, r: 7.65, name: 'LEFT WING' },
    { kind: 'deep', deep: 0, ang: 26, r: 9.15, name: 'DEEP LEFT' },
    { kind: 'rack', rack: 2, ang: 0, r: 7.7, name: 'TOP OF THE KEY' },
    { kind: 'deep', deep: 1, ang: -26, r: 9.15, name: 'DEEP RIGHT' },
    { kind: 'rack', rack: 3, ang: -52, r: 7.65, name: 'RIGHT WING' },
    { kind: 'rack', rack: 4, x: HX - 0.85, z: -7.0, name: 'RIGHT CORNER' }
  ];
  STATIONS.forEach(function (s) {
    if (s.ang != null) { var p = spotAt(s.ang, s.r); s.x = p.x; s.z = p.z; }
    // the rack stands beside him, on the side away from the middle of the floor (tangent to the arc)
    var rx = s.x - HX, rz = s.z, L = hyp(rx, rz) || 1, ux = rx / L, uz = rz / L, tx = -uz, tz = ux;
    var side = s.z > 0.3 ? 1 : s.z < -0.3 ? -1 : 1;
    if (tz * side < 0) { tx = -tx; tz = -tz; }
    s.rx = s.x + tx * 0.78 + ux * 0.1; s.rz = s.z + tz * 0.78 + uz * 0.1; s.rTan = [tx, tz];
    s.d = hyp(s.x - HX, s.z);
  });
  var RACK_ST = STATIONS.filter(function (s) { return s.kind === 'rack'; });
  var ROUND_FULL = { stations: [0, 1, 2, 3, 4, 5, 6], time: 70, money: true };
  var ROUND_OFF = { stations: [3], time: 25, money: false };

  // ---- how a contestant shoots it (any player, any season: ratings only)
  function shooterOf(e) {
    var a = e.attrs || {}, th = g(a, 'three');
    var comp = trait(e, 'composure');
    return {
      th: th,
      // rhythm: a pure shooter gets it off quicker; a big body less so
      grab: clamp(0.62 - (th - 60) * 0.0055 - (g(a, 'dribble') - 60) * 0.0015, 0.34, 0.72),
      settle: clamp(0.34 - (comp - 50) * 0.002 - (th - 70) * 0.003, 0.08, 0.42),
      speed: clamp(5.2 + (g(a, 'dribble') - 60) * 0.02 - ((e.look && e.look.heightIn) || POS_H[e.pos] || 78) * 0.0 , 4.6, 6.4),
      comp: comp
    };
  }
  // the chance a ball goes in, before your timing (the user's meter) is applied
  function baseP(sh, st, ballIx, streak, rushed, rackN) {
    var p = 0.36 + (sh.th - 60) * 0.0068;                      // 60 -> 36%, 75 -> 46%, 90 -> 56%, 99 -> 62%
    if (st.kind === 'deep') p -= 0.13;
    if (st.kind === 'rack' && (st.rack === 0 || st.rack === 4)) p += 0.02;   // the corners are the shortest look
    if (ballIx === 4 && st.kind === 'rack') p += (sh.comp - 50) * 0.0008;    // the money ball: nerve
    p += streak >= 3 ? 0.035 : streak <= -3 ? -0.025 : 0;      // heating up / cold
    p -= Math.max(0, rackN - 3) * 0.012 * clamp(1 - (sh.th - 70) / 60, 0.3, 1);   // tired legs late in the round
    if (rushed) p -= 0.06;
    return clamp(p, 0.08, 0.8);
  }
  function greenW(sh) { return clamp(0.055 + (sh.th - 60) * 0.0016, 0.035, 0.12); }

  // ------------------------------------------------------------------ the contest
  // cfg: { field: [{ id, name, last, pos, look, attrs, traits, number, isMe, team: { abbr, primary, secondary } }], rnd,
  //        onEvent(type, o), money: { id: rackIndex } (optional) }
  function Contest(cfg) {
    var c = this;
    c.cfg = cfg; c.R = cfg.rnd || Math.random; c.onEvent = cfg.onEvent || function () {};
    c.contest = true; c.time = 0; c.quiet = false;
    c.field = (cfg.field || []).slice(0, 10);
    c.money = cfg.money || {};
    // the actors: YOU (if you're in it) first, five a side (the scene has five actors per side)
    var me = c.field.filter(function (e) { return e.isMe; })[0] || null, rest = c.field.filter(function (e) { return e !== me; });
    var ord = me ? [me].concat(rest) : rest;
    c.players = ord.map(function (e, i) { return mkP(c, e, i < 5 ? 0 : 1, i < 5 ? i : i - 5); });
    c.teams = [{ t: 0, s: 1, p: c.players.slice(0, 5) }, { t: 1, s: 1, p: c.players.slice(5) }];
    c.all = c.players; c.me = c.players.filter(function (p) { return p.isMe; })[0] || null;
    c.ball = { x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0, st: 'dead', holder: null, last: null, pass: null, shot: null };
    c.balls = [];                       // the ones in the air or rolling away
    c.score = [0, 0]; c.quarter = 1; c.clock = 70; c.shot = 70; c.phase = 'live'; c.off = null; c.refs = null; c.mc = null; c.street = null;
    c.rounds = []; c.round = -1; c.done = false; c.winner = null; c.user = { hold: false, holdT: 0 };
    c.racks = STATIONS.map(function () { return []; });
    c._newRound('FIRST ROUND', c.players.slice(), ROUND_FULL);
  }
  var CP = Contest.prototype;
  function mkP(c, e, team, i) {
    var hIn = (e.look && e.look.heightIn) || POS_H[e.pos] || 78;
    return { c: c, pl: e, e: e, id: e.id, isMe: !!e.isMe, team: team, i: i, a: e.attrs || {}, name: e.isMe ? 'You' : (e.last || sur(e.name)),
      full: e.isMe ? (e.name || 'You') : e.name, pos: e.pos, hIn: hIn, h: hIn * 0.0254, sh: shooterOf(e),
      x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, fx: 0, fz: -1, pose: 'idle', frame: 0, act: null, pdir: null, hand: 1, noSide: false, hidden: false,
      wait: null, t: c.R() * 3 };
  }
  CP._ev = function (type, o) { if (this.quiet) return; try { this.onEvent(type, o || {}); } catch (e) { if (typeof console !== 'undefined') console.warn('contest event', e); } };
  CP.ballInSprite = function (p) { return !!(p && (p.pose === 'triple' || p.pose === 'shoot')); };

  // ---- rounds and turns
  CP._newRound = function (name, who, fmt) {
    var c = this, r = { name: name, fmt: fmt, order: who.slice(), k: -1, res: {}, done: false, off: fmt === ROUND_OFF };
    who.forEach(function (p) { r.res[p.id] = { pts: 0, made: 0, att: 0, log: [], done: false, money: null }; });
    c.rounds.push(r); c.round = c.rounds.length - 1;
    c._waitSpots();
    c._ev('round', { name: name, n: who.length, off: r.off });
    c._nextTurn();
  };
  CP.cur = function () { return this.rounds[this.round]; };
  CP._waitSpots = function () {   // everybody not shooting stands on the far sideline, at the shooting end
    var c = this, r = c.cur(), shooting = c.turn ? c.turn.p : null, i = 0;
    c.players.forEach(function (p) {
      if (p === shooting) return;
      var inR = !!r.res[p.id];
      p.wait = { x: 2.6 + i * 1.05, z: -SIDE - 0.95 - (inR ? 0 : 0.6) }; i++;
      p.x = p.wait.x; p.z = p.wait.z; p.y = 0; p.vy = 0; p.fx = 0; p.fz = 1; p.pose = 'idle'; p.act = null;
    });
  };
  CP._nextTurn = function () {
    var c = this, r = c.cur();
    r.k++;
    if (r.k >= r.order.length) { c._endRound(); return; }
    var p = r.order[r.k], fmt = r.fmt;
    // the racks fill up again; his money rack (all five are money balls)
    var mr = fmt.money ? c._moneyRack(p) : -1;
    r.res[p.id].money = mr;
    c.racks = STATIONS.map(function (s) {
      if (fmt.stations.indexOf(STATIONS.indexOf(s)) < 0) return [];
      if (s.kind === 'deep') return [{ money: 1, pts: 3, on: true, deep: true }];
      return [0, 1, 2, 3, 4].map(function (b) { var m = s.rack === mr || b === 4; return { money: m ? 1 : 0, pts: m ? 2 : 1, on: true }; });
    });
    c.balls = [];
    var s0 = STATIONS[fmt.stations[0]];
    c.turn = { p: p, st: 'intro', t: 0, si: 0, bi: 0, clock: fmt.time, pts: 0, made: 0, att: 0, streak: 0, rackN: 0, log: [], A: null, hurry: false, lastMade: null };
    c.clock = fmt.time; c.shot = fmt.time; c.score = [0, 0];
    p.x = s0.x - 1.2; p.z = s0.z * 0.86; p.y = 0; p.vy = 0; p.pose = 'idle'; p.act = null; p.hidden = false;
    c._face(p);
    c._waitSpots();
    c._ev('turn', { who: p.full, me: p.isMe, id: p.id, money: mr, round: r.name, k: r.k, n: r.order.length });
  };
  CP._moneyRack = function (p) {
    if (this.money[p.id] != null) return clamp(this.money[p.id] | 0, 0, 4);
    var R = this.R(); return R < 0.34 ? 4 : R < 0.62 ? 0 : R < 0.75 ? 2 : R < 0.88 ? 1 : 3;   // most take a corner
  };
  CP.setMoney = function (id, rack) { this.money[id] = rack; var r = this.cur(), t = this.turn; if (t && t.p.id === id && t.st === 'intro') { this.money[id] = rack; r.k--; this._nextTurn(); } };
  CP._endRound = function () {
    var c = this, r = c.cur(); r.done = true; c.turn = null;
    var rows = r.order.map(function (p) { return { p: p, pts: r.res[p.id].pts }; }).sort(function (a, b) { return b.pts - a.pts; });
    c._ev('roundEnd', { name: r.name, rows: rows.map(function (x) { return { who: x.p.full, pts: x.pts, me: x.p.isMe }; }) });
    // who goes on: the final takes three, a shoot-off settles a tie at the cut (or at the top)
    var need = r.off ? r.need : (r.name === 'FIRST ROUND' ? 3 : 1);
    var cut = rows[need - 1] ? rows[need - 1].pts : -1, above = rows.filter(function (x) { return x.pts > cut; }), at = rows.filter(function (x) { return x.pts === cut; });
    var base = r.off ? r.base : r;
    if (above.length + at.length > need && at.length > 1) {
      if ((r.offN || 0) >= 3) at.sort(function () { return c.R() - 0.5; });   // three shoot-offs and still level: a coin decides
      else {
        var nr = { prev: base, sure: (r.sure || []).concat(above.map(function (x) { return x.p; })) };
        c._pending = { name: 'SHOOT-OFF', who: at.map(function (x) { return x.p; }), need: need - above.length, base: base, sure: nr.sure, offN: (r.offN || 0) + 1 };
        return;
      }
    }
    var go = (r.sure || []).concat(above.concat(at).slice(0, need).map(function (x) { return x.p; }));
    var stage = base.name === 'FIRST ROUND' ? 'final' : 'champ';
    if (stage === 'final') {
      // the final: the lowest first-round score shoots first, the leader last
      var fr = c.rounds[0];
      go.sort(function (a, b) { return fr.res[a.id].pts - fr.res[b.id].pts; });
      c._pending = { name: 'FINAL ROUND', who: go, fmt: ROUND_FULL };
    } else {
      c.winner = go[0]; c.done = true; c.phase = 'final';
      c._ev('champion', { who: c.winner.full, me: c.winner.isMe, id: c.winner.id, pts: base.res[c.winner.id].pts });
    }
  };
  // between rounds the UI shows the table; next() starts the next round
  CP.pending = function () { return this._pending || null; };
  CP.next = function () {
    var c = this, P = c._pending; if (!P) return false; c._pending = null;
    if (P.name === 'SHOOT-OFF') {
      c._newRound('SHOOT-OFF', P.who, ROUND_OFF);
      var r = c.cur(); r.need = P.need; r.base = P.base; r.sure = P.sure; r.offN = P.offN;
    } else c._newRound(P.name, P.who, P.fmt || ROUND_FULL);
    return true;
  };

  CP._face = function (p) { var dx = HX - p.x, dz = -p.z, L = hyp(dx, dz) || 1; p.fx = dx / L; p.fz = dz / L; };
  CP._st = function () { var t = this.turn, r = this.cur(); return STATIONS[r.fmt.stations[t.si]]; };

  // ------------------------------------------------------------------ the clock
  CP.tick = function (dt) {
    var c = this; c.time += dt;
    c._ballsTick(dt);
    c.players.forEach(function (p) { if (p !== (c.turn && c.turn.p)) { p.t += dt; p.pose = 'idle'; p.frame = Math.floor(p.t * 3) % 4; } });
    var T = c.turn; if (!T) return;
    var p = T.p; p.jq = null;
    p.vy -= 20 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; }
    T.t += dt;
    var live = T.st !== 'intro' && T.st !== 'end' && T.st !== 'over';
    if (live) {
      T.clock = Math.max(0, T.clock - dt); c.clock = T.clock; c.shot = T.clock;
      if (T.clock <= 0) { c._buzzer(); }
    }
    if (T.st === 'intro') {
      p.pose = 'idle'; p.frame = Math.floor(T.t * 3) % 4;
      var s0 = c._st(); c._run(p, s0.x, s0.z, dt, 3.2);
      if (T.t > (p.isMe && !c.auto ? 2.2 : 1.7)) { p.x = s0.x; p.z = s0.z; c._face(p); T.st = 'grab'; T.t = 0; c._ev('go', { who: p.full, me: p.isMe }); }
      return;
    }
    if (T.st === 'grab') {
      p.pose = 'triple'; p.frame = T.t < 0.18 ? 0 : 1; c._face(p);
      var gT = p.sh.grab * (T.hurry ? 0.7 : 1);
      if (T.t >= gT) {
        var st = c._st(), rk = c.racks[STATIONS.indexOf(st)], b = rk[T.bi];
        if (b) b.on = false;
        T.cur = b || { pts: 1, money: 0 };
        c.ball.holder = p; c.ball.st = 'held';
        T.st = 'ready'; T.t = 0;
      }
      return;
    }
    if (T.st === 'ready') {   // the ball is in his hands: the computer goes straight up; you go when your thumb goes down
      p.pose = 'triple'; p.frame = 1; c._face(p);
      if (!c._userOn(p) || c.user.hold || c.user.tap) { c.user.tap = false; c._startShot(p); }
      return;
    }
    if (T.st === 'shot') { c._shotTick(p, T, dt); return; }
    if (T.st === 'move') {
      var ns = c._st();
      p.pose = 'run'; p.frame = Math.floor(T.t * 11) % 8;
      if (c._run(p, ns.x, ns.z, dt, p.sh.speed * (T.hurry ? 1.12 : 1))) { c._face(p); T.st = 'grab'; T.t = 0; }
      return;
    }
    if (T.st === 'end') {
      p.pose = T.lastMade ? 'celebrate' : 'idle'; p.frame = Math.floor(T.t * 5) % 4;
      if (T.t > 0.6 && !c.balls.some(function (b) { return b.st === 'fly'; })) {
        var rr = c.cur().res[p.id]; rr.pts = T.pts; rr.made = T.made; rr.att = T.att; rr.log = T.log; rr.done = true;
        c._ev('turnEnd', { who: p.full, me: p.isMe, id: p.id, pts: T.pts, made: T.made, att: T.att });
        T.st = 'over'; T.t = 0;
      }
      return;
    }
    if (T.st === 'over') {
      p.pose = 'idle'; p.frame = Math.floor(T.t * 3) % 4;
      if (T.t > 1.6) c._nextTurn();
    }
  };
  CP._run = function (p, x, z, dt, sp) {
    var dx = x - p.x, dz = z - p.z, d = hyp(dx, dz);
    if (d < 0.05) { p.vx = p.vz = 0; return true; }
    var s = Math.min(d, sp * dt * clamp(d / 0.6, 0.35, 1));
    p.vx = dx / d * sp; p.vz = dz / d * sp; p.x += dx / d * s; p.z += dz / d * s; p.fx = dx / d; p.fz = dz / d;
    return d - s < 0.05;
  };
  CP._userOn = function (p) { return !!(p.isMe && !this.auto && !this.quiet); };
  CP._startShot = function (p) {
    var T = this.turn;
    T.st = 'shot'; T.t = 0;
    T.A = { jumped: false, rel: false, user: this._userOn(p), gT: 0.2, top: 0.5 };
  };
  // v128 the same worked-out jumpshot as in a game (Match.jumpClock)
  CP._shotTick = function (p, T, dt) {
    var A = T.A, M = HR.Match; this._shotTick0(p, T, dt);
    if (M && M.jumpClock && T.A === A && T.st === 'shot' && p.pose === 'shoot') M.jumpClock(p, A.js || (A.js = {}), { t: T.t, up: A.gT, out: A.top, rel: A.rel, g: 20 }, dt);
  };
  CP._shotTick0 = function (p, T, dt) {
    var c = this, A = T.A; c._face(p);
    p.pose = 'shoot';
    if (T.t < A.gT) p.frame = 0;
    else {
      if (!A.jumped) { A.jumped = true; p.vy = 4.4; }
      p.frame = A.rel ? Math.min(3, 2 + Math.floor((T.t - A.relT) / 0.15)) : 1;
    }
    if (!A.rel) {
      var go = A.user ? (!c.user.hold && T.t >= A.gT * 0.5) || T.t > A.top + 0.55 : T.t >= A.top;
      if (go) c._release(p, T, A);
    }
    if (A.rel && T.t > A.relT + 0.32 + p.sh.settle * (T.hurry ? 0.4 : 1) && p.y <= 0) c._afterShot(p, T);
  };
  CP._release = function (p, T, A) {
    var c = this, st = c._st(), b = T.cur || { pts: 1, money: 0 };
    A.rel = true; A.relT = T.t;
    c.ball.holder = null; c.ball.st = 'dead'; c.ball.y = -5;
    if (T.clock <= 0) return;   // the horn beat him
    var pr = baseP(p.sh, st, T.bi, T.streak, T.hurry, T.rackN), timing = null, green = false;
    if (A.user) {
      timing = clamp((T.t - A.gT) / (A.top - A.gT), 0, 1.8);
      var off = Math.abs(timing - 1), gw = greenW(p.sh);
      green = off <= gw;
      pr = green ? (st.kind === 'deep' ? 0.86 : 0.95) : clamp(pr * clamp(1.2 - off * 2.2, 0.15, 1.12), 0.02, 0.9);
      c._ev('timing', { t: timing, green: green, early: timing < 1 });
    }
    var make = c.R() < pr;
    T.att++;
    var hx = HX, ax = p.x + p.fx * 0.2, az = p.z + p.fz * 0.2, ay = p.h + 0.25 + p.y, JH = A.js && HR.Match && HR.Match.jumpHand ? HR.Match.jumpHand(p.hIn, A.js.ta) : null, d = hyp(hx - p.x, p.z);
    if (JH) { ax = p.x + p.fx * JH[1] - p.fz * JH[0]; az = p.z + p.fz * JH[1] + p.fx * JH[0]; ay = p.y + JH[2]; }   // v128 from his fingertips
    var miss = make ? null : { side: c.R() < 0.5 ? -1 : 1, long: c.R() < 0.55 };
    var tx = hx, tz = 0;
    if (miss) { var ux = (hx - ax) / (d || 1), uz = -az / (d || 1); tx = hx + ux * (miss.long ? 0.2 : -0.24) - uz * miss.side * 0.12; tz = uz * (miss.long ? 0.2 : -0.24) + ux * miss.side * 0.12; }
    c.balls.push({ st: 'fly', t: 0, T: 0.88 + d * 0.06, ax: ax, ay: ay, az: az, bx: tx, by: RIM + 0.12, bz: tz, apex: RIM + 1.5 + d * 0.2,
      x: ax, y: ay, z: az, vx: 0, vy: 0, vz: 0, make: make, pts: b.pts, money: b.money, deep: !!b.deep, life: 0, by_: p });
    c._ev('release', { who: p.full, me: p.isMe, money: !!b.money, deep: !!b.deep, p: pr, green: green, timing: timing });
    T.log.push({ s: T.si, b: T.bi, m: make ? 1 : 0, pts: b.pts, money: b.money ? 1 : 0, deep: b.deep ? 1 : 0 });
    if (make) { T.streak = T.streak > 0 ? T.streak + 1 : 1; } else { T.streak = T.streak < 0 ? T.streak - 1 : -1; }
  };
  CP._afterShot = function (p, T) {
    var c = this, st = c._st(), rk = c.racks[STATIONS.indexOf(st)], r = c.cur();
    T.bi++;
    // running out of time? the computer speeds up (and shoots worse); you can see the clock
    var left = 0; for (var i = T.si; i < r.fmt.stations.length; i++) left += c.racks[STATIONS.indexOf(STATIONS[r.fmt.stations[i]])].filter(function (b) { return b.on; }).length;
    var need = left * (p.sh.grab + 0.85 + p.sh.settle) + (r.fmt.stations.length - 1 - T.si) * 1.6;
    T.hurry = !p.isMe || c.auto || c.quiet ? need > T.clock * 1.02 : false;
    if (T.bi < rk.length) { T.st = 'grab'; T.t = 0; return; }
    T.si++; T.bi = 0; T.rackN++;
    if (T.si >= r.fmt.stations.length) { T.st = 'end'; T.t = 0; c._ev('allShot', { who: p.full }); return; }
    T.st = 'move'; T.t = 0;
  };
  CP._buzzer = function () {
    var c = this, T = c.turn; if (!T || T.st === 'end' || T.st === 'over') return;
    if (T.st === 'shot' && T.A && !T.A.rel) { T.A.rel = true; T.A.relT = T.t; c.ball.holder = null; c.ball.y = -5; }
    if (T.st === 'grab' || T.st === 'ready') { c.ball.holder = null; c.ball.y = -5; }
    T.st = 'end'; T.t = 0;
    c._ev('buzzer', { who: T.p.full });
  };
  CP._ballsTick = function (dt) {
    var c = this, T = c.turn;
    c.balls.forEach(function (b) {
      if (b.st === 'fly') {
        b.t += dt; var e = clamp(b.t / b.T, 0, 1);
        b.x = lerp(b.ax, b.bx, e); b.z = lerp(b.az, b.bz, e);
        b.y = lerp(b.ay, b.by, e) + 4 * e * (1 - e) * Math.max(0, b.apex - (b.ay + b.by) / 2);
        if (e >= 1) {
          if (b.make) {
            b.st = 'drop'; b.x = HX; b.z = 0; b.y = RIM - 0.05; b.vx = -0.3 + c.R() * 0.2; b.vz = (c.R() - 0.5) * 0.5; b.vy = -2.2;
            if (T) { T.pts += b.pts; T.made++; c.score[0] = T.pts; T.lastMade = true; }
            c._ev('make', { pts: b.pts, money: !!b.money, deep: b.deep, total: T ? T.pts : 0 });
          } else {
            b.st = 'loose'; var ang = (c.R() - 0.5) * 2.2 + Math.PI, sp = 2 + c.R() * 2.4;
            b.vx = Math.cos(ang) * sp; b.vz = Math.sin(ang) * sp; b.vy = 2.4 + c.R() * 1.8;
            if (T) T.lastMade = false;
            c._ev('miss', { money: !!b.money, deep: b.deep });
          }
        }
        return;
      }
      // under the net or off the rim: it bounces and rolls away toward the baseline
      b.life += dt;
      b.vy -= 13 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < BR) { b.y = BR; b.vy = Math.abs(b.vy) * 0.52; b.vx *= 0.86; b.vz *= 0.86; if (b.vy < 0.6) b.vy = 0; if (b.st === 'drop') { b.st = 'loose'; b.vx = 0.8 + c.R() * 1.2; } }
      if (b.x > BASE + 1.2) { b.x = BASE + 1.2; b.vx = -Math.abs(b.vx) * 0.4; }
      if (Math.abs(b.z) > SIDE + 1) { b.z = (SIDE + 1) * Math.sign(b.z); b.vz *= -0.4; }
    });
    c.balls = c.balls.filter(function (b) { return b.st === 'fly' || b.life < 3.2; });
  };

  // ------------------------------------------------------------------ for the screen and the scene
  CP.stations = function () { return STATIONS; };
  CP.racksView = function () { return this.racks; };   // per station: [{ on, money, pts, deep }]
  CP.view = function () {
    var c = this, r = c.cur(), T = c.turn, st = T ? c._st() : null;
    var bySt = T ? r.fmt.stations.map(function (si, k) {
      var s = STATIONS[si], rk = c.racks[si] || [], log = T.log.filter(function (x) { return x.s === k; });
      return { name: s.name, deep: s.kind === 'deep', balls: rk.map(function (b, i) { var L = log.filter(function (x) { return x.b === i; })[0]; return { money: b.money, deep: !!b.deep, r: L ? (L.m ? 'm' : 'x') : null }; }), now: k === T.si };
    }) : [];
    return { round: r.name, k: r.k, n: r.order.length, who: T ? T.p.full : null, me: !!(T && T.p.isMe), id: T ? T.p.id : null, clock: T ? T.clock : 0,
      pts: T ? T.pts : 0, made: T ? T.made : 0, att: T ? T.att : 0, st: T ? T.st : 'none', station: st ? st.name : '', racks: bySt,
      money: T ? r.res[T.p.id].money : -1, table: c.table(), pending: c._pending ? { name: c._pending.name, who: c._pending.who.map(function (p) { return p.full; }) } : null,
      done: c.done, winner: c.winner ? { who: c.winner.full, me: c.winner.isMe, id: c.winner.id } : null };
  };
  CP.table = function () {
    var c = this;
    return c.rounds.map(function (r) {
      return { name: r.name, rows: r.order.map(function (p, i) { var x = r.res[p.id]; return { id: p.id, who: p.full, me: p.isMe, pts: x.pts, made: x.made, att: x.att, done: x.done, now: i === r.k && !r.done, k: i, money: x.money }; }) };
    });
  };
  // the shot meter while you rise: 0..1 fill (1 = the top of your jump), the green band
  CP.meter = function () {
    var T = this.turn; if (!T || !T.p.isMe || this.auto) return null;
    var gw = greenW(T.p.sh);
    if (T.st === 'shot' && T.A) { var A = T.A; return { on: !A.rel, fill: clamp((T.t - A.gT) / (A.top - A.gT), 0, 1.6), green: [1 - gw, 1 + gw], rel: A.rel }; }
    return { on: false, ready: T.st === 'ready' || T.st === 'grab', fill: 0, green: [1 - gw, 1 + gw] };
  };
  CP.hold = function (on) { this.user.hold = !!on; if (on) this.user.tap = true; };
  // the full result for the save: the winner, every round's table
  CP.result = function () {
    var c = this;
    return { winner: c.winner ? c.winner.id : null, winnerName: c.winner ? c.winner.full : null,
      rounds: c.rounds.map(function (r) { return { name: r.name, rows: r.order.map(function (p) { var x = r.res[p.id]; return { id: p.id, name: p.full, pts: x.pts, made: x.made, att: x.att }; }) }; }) };
  };

  // ---- skipping: a turn played in an instant is the same turn (same rules, same dice), just not drawn
  CP._fast = function (until) {
    var c = this, n = 0; c.quiet = true;
    try { while (!c.done && n < 400000 && !until()) { if (c._pending) c.next(); else c.tick(1 / 15); n++; } } finally { c.quiet = false; }
  };
  // the round's k-th shooter (in this round's order): everybody before him has shot when it returns
  CP.skipTo = function (k) {
    var c = this, r = c.cur(); if (!r || r.done || k <= r.k) return false;
    var ri = c.round;
    c._fast(function () { var R = c.cur(); return c.round !== ri || (R.k >= k && c.turn && c.turn.st === 'intro'); });
    c.balls = [];
    if (c.turn) { c.turn.t = 0; c._waitSpots(); }
    return true;
  };
  CP.skipTurn = function () { var r = this.cur(); return r && !r.done ? this.skipTo(r.k + 1) : false; };
  CP.skipToEnd = function () { var c = this; c.auto = true; c._fast(function () { return c.done; }); c.balls = []; return c.done; };
  CP.autoMe = function (on) { this.auto = !!on; };

  Contest.STATIONS = STATIONS; Contest.RACKS = RACK_ST; Contest.baseP = baseP; Contest.shooterOf = shooterOf;
  // a whole contest with nobody watching (the league's own All-Star Saturdays, a skipped weekend)
  Contest.simulate = function (field, rnd) {
    var c = new Contest({ field: field, rnd: rnd }); c.auto = true; c.skipToEnd(); return c.result();
  };
  HR.Contest = Contest;
  if (typeof module !== 'undefined' && module.exports) module.exports = Contest;
})();
