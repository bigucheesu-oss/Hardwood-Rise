// Hardwood Rise — HR.Match (contract v11): the live game. Ten players on the floor with real movement (acceleration,
// top speed, reaction time), a running game clock and a 24-second shot clock, possessions that start with a jump ball
// or an inbound, a walk-up and a play call, then a read-and-react offense against a man-to-man defence.
// Dribble moves are real fakes: the defender only gets beaten if his AI bites on the fake (and then physics does the
// rest: he has to stop and change direction). Plain script, no DOM, no THREE: the scene draws what it computes.
// Also runs in Node (require) so full games can be tested headless.
(function () {
  'use strict';
  var HR = typeof window !== 'undefined' ? (window.HR = window.HR || {}) : {};
  // v13 (Shine): the dribble circle's gesture interpreter
  var DRB = HR.Dribble || null;
  try { if (!DRB && typeof window === 'undefined' && typeof require === 'function') DRB = require('./dribble.js'); } catch (e) { DRB = null; }
  // v14 (Shine): how a computer-controlled player works that same circle
  var DAI = HR.DribbleAI || null;
  try { if (!DAI && typeof window === 'undefined' && typeof require === 'function') DAI = require('./dribbleai.js'); } catch (e) { DAI = null; }
  // v26 (Shine): player tendencies. Each player's HR.Tend leans his choices (never decides them: the moment does)
  var TND = HR.Tend || null;
  try { if (!TND && typeof window === 'undefined' && typeof require === 'function') TND = require('./tendencies.js'); } catch (e) { TND = null; }
  // v107: Athleticism, Basketball IQ and Build
  var TLS = HR.Tools || null;
  try { if (!TLS && typeof window === 'undefined' && typeof require === 'function') TLS = require('./tools.js'); } catch (e) { TLS = null; }
  // v119: badges and the Clutch Gene (badges.js). bw: how much of a badge he has, 0..1
  var BDG = HR.Badges || null;
  try { if (!BDG && typeof window === 'undefined' && typeof require === 'function') BDG = require('./badges.js'); } catch (e) { BDG = null; }
  function bw(p, id) { if (!p) return 0; var B = p.bw; if (!B) { try { B = BDG && p.pl ? BDG.weights(p.pl) : {}; } catch (e) { B = {}; } p.bw = B; } return B[id] || 0; }
  function tv(p, k) { var v = p && p.tn ? +p.tn[k] : NaN; return isFinite(v) ? v : 50; }
  // lo at 0, 1 for a typical player (the league median of that tendency), hi at 100; tk the same as a lean -1..1
  function tm(p, k, lo, hi) { if (!p || !p.tn || !TND) return 1; var l = TND.lean(p.tn[k], k); return l < 0 ? 1 + (1 - lo) * l : 1 + (hi - 1) * l; }
  function tk(p, k) { return p && p.tn && TND ? TND.lean(p.tn[k], k) : 0; }
  // v118 (Shine: "make the court the realistic size"): the NBA floor to the inch. 94 x 50 ft, the rim 5'3" in from the baseline,
  // the three 23'9" out and 22' in the corners, the line 15' from the glass, a lane 16 ft wide and 19 ft deep. Metres.
  var HX = 12.725, BASE = 14.325, SIDE = 7.62, R3 = 7.24, C3Z = 6.706, RIM = 3.05, FTD = 4.19, LANE_L = 5.79, LANE_W = 2.44;
  var POS_H = { PG: 74.5, SG: 77, SF: 79, PF: 81, C: 83.8 };
  // frames per animation (must match sprites.js POSES)
  var NF = { idle: 4, ready: 2, help: 2, walk: 8, run: 8, sprint: 8, slide: 4, stance: 2, dribble: 4, dribwalk: 8, dribrun: 8, signal: 4, sizeup: 6,
    triple: 2, post: 4, fade: 4, screen: 2, cross: 4, drive: 6, drivef: 8, hesi: 4, stepback: 4, shoot: 4, layup: 4, dunk: 4, dunkweak: 4, pass: 2, reach: 2, swipe: 3, stumble: 2, fall: 6, getup: 4, celebrate: 4, defend: 2, handle: 1 };
  // v58 (Shine): how contested a shot was, in words
  function contestLabel(c) { return c < 0.06 ? 'WIDE OPEN' : c < 0.16 ? 'OPEN' : c < 0.28 ? 'SLIGHTLY CONTESTED' : c < 0.45 ? 'CONTESTED' : c < 0.7 ? 'HEAVILY CONTESTED' : 'SMOTHERED'; }
  var TIGHT = 0.45;   // v11.8 a contest this heavy (a hand right there) is no shot unless the clock says so
  var STRIDE = { walk: 1.1, dribwalk: 1.5, run: 2.3, dribrun: 2.2, drive: 2.4, drivef: 2.45, sprint: 3.0, slide: 0.95 };
  var BALL_IN_SPRITE = { dribble: 1, dribwalk: 1, dribrun: 1, signal: 1, sizeup: 1, triple: 1, post: 1, cross: 1, drive: 1, drivef: 1, hesi: 1, stepback: 1, shoot: 1, fade: 1, layup: 1, dunk: 1, dunkweak: 1, pass: 1, handle: 1 };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  function g(a, k) { var v = +(a && a[k]); return isFinite(v) && v > 0 ? v : 50; }
  function trait(pl, k) { var t = pl && pl.traits; return t && t[k] != null ? +t[k] : 50; }
  function sur(n) { var p = String(n || '').split(' '); return p[p.length - 1]; }

  function Match(cfg) {
    var m = this;
    m.cfg = cfg; m.R = cfg.rnd || Math.random;
    m.qlen = Math.max(60, cfg.qlen || 180);
    m.onEvent = cfg.onEvent || function () {};
    m.coach = cfg.coach || (HR.Coach) || null;
    m.plans = cfg.plans || {};
    m.time = 0;
    m.quarter = 1; m.clock = m.qlen; m.shot = 24; m.clockOn = false;
    m.score = [0, 0]; m.fouls = [0, 0]; m.ot = 0;
    // man-to-man: slot i guards slot i, so line the visitors up against us by position
    var PI = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 }, left = (cfg.them || []).slice(0, 5), them = [];
    (cfg.us || []).forEach(function (u, i) {
      if (!left.length) return;
      var want = u && PI[u.pos] != null ? PI[u.pos] : i, bi = 0, bd = 1e9;
      left.forEach(function (e, j) { var d = Math.abs((PI[e && e.pos] != null ? PI[e.pos] : 2) - want); if (d < bd) { bd = d; bi = j; } });
      them.push(left.splice(bi, 1)[0]);
    });
    cfg = Object.assign({}, cfg, { them: them.concat(left) });
    m.teams = [0, 1].map(function (t) {
      var list = (t === 0 ? cfg.us : cfg.them) || [];
      return { t: t, s: t === 0 ? 1 : -1, plan: t === 0 ? m.plans.us : m.plans.them, p: list.map(function (pl, i) { return mkPlayer(m, pl, t, i); }) };
    });
    m.all = m.teams[0].p.concat(m.teams[1].p);
    m.me = m.all.filter(function (p) { return p.isMe; })[0] || null;
    m.ball = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, st: 'dead', holder: null, last: null, pass: null, shot: null };
    m.phase = 'intro'; m.pt = 0; m.off = null; m.poss = 0; m.jumpWinner = 0;
    // v11.5 two refs: a lead on the baseline the offence attacks, a trail on the far sideline. They stop play, fetch the ball
    // and hand it over for free throws and side inbounds.
    m.refs = [0, 1].map(function (i) { return { i: i, seed: 3 + i * 4, x: i ? 3 : -3, z: SIDE + 0.6, vx: 0, vz: 0, tx: i ? 3 : -3, tz: SIDE + 0.6, fx: 0, fz: -1, pose: 'idle', frame: 0, ph: 0, t: 0, role: i ? 'trail' : 'lead', job: null, hold: null }; });
    m.feedQ = []; m.user = { cmd: null, call: 0, tight: false };
    // v13 (Shine): the dribble circle. padI reads the finger, hd is your handle while you have the ball, fo says whether
    // the game needs you right now (it simulates on its own when it doesn't)
    m.padI = DRB ? DRB.create() : null; m.padB = null; m.hd = null;
    m.fo = { on: false, why: '', cool: 0, since: 0 };
    m.press = { gwMiss: 0, gwMake: 0, cMake: 0, cMiss: 0, easyMiss: 0 };   // v12: your shots under pressure (composure)
    m.done = false;
    // v48 (Shine): street 1v1 (see the end of this file). No refs and no game clock: the shot clock still runs
    m.street = cfg.street || null;
    if (m.street) { m.refs = null; m.clock = m.qlen = 99999; m.street.to = m.street.to || 11; }
    m.mc = cfg.mc && m.me ? mcNew(m) : null;   // v50 (Shine): MyCareer play, you are on the floor the whole game (see the end of this file)
    if (cfg.allstar) m._asInit(cfg);   // v65 the All-Star Game (see the end of this file)
    if (cfg.rot) m._lcInit(cfg);       // v89 line changes: the backups play their minutes (see the end of this file)
    m._setupJump();
  }
  var MP = Match.prototype;

  // ------------------------------------------------------------------ players
  function physFn() {
    if (HR.Sim && HR.Sim.physicals) return HR.Sim.physicals;
    try { if (typeof window === 'undefined' && typeof require === 'function') { var S = require('./sim.js'); return S && S.physicals; } } catch (e) {}
    return null;
  }
  // v140: a star who shares the ball with other stars has a job on this team (coach.js starJobs), and the shots he gives up go
  // into it: he is a better defender, rebounder, passer or shooter here than his card says, the more so the more he gives up.
  // Your own player is what you make of him
  var JOB_UP = { rim: ['intD', 'block'], lock: ['perD', 'steal'], glass: ['reb'], lead: ['pass'], space: ['three'] }, JOB_PTS = 24, JOB_MAX = 6;
  function jobAttrs(m, pl, team) {
    var a = pl.attrs || {}, plan = m.plans && (team === 0 ? m.plans.us : m.plans.them), J = plan && plan.jobs && plan.jobs[pl.id], f = plan && plan.freed && plan.freed[pl.id] || 0;
    var up = J && !pl.isMe ? Math.min(JOB_MAX, Math.round(f * JOB_PTS)) : 0; if (up <= 0 || !JOB_UP[J.job]) return a;
    var b = Object.assign({}, a); JOB_UP[J.job].forEach(function (k) { b[k] = Math.max(a[k] || 0, Math.min(99, g(a, k) + up)); });
    return b;
  }
  function mkPlayer(m, pl, team, i) {
    pl = pl || { id: 'x' + team + i, name: 'Player', pos: ['PG', 'SG', 'SF', 'PF', 'C'][i], attrs: {} };
    var a = jobAttrs(m, pl, team), hIn = (pl.look && pl.look.heightIn) || POS_H[pl.pos] || 78;
    var ath = (g(a, 'layup') + g(a, 'dunk') + g(a, 'perD') + g(a, 'steal')) / 4;
    var p = {
      m: m, pl: pl, id: pl.id, team: team, i: i, a: a, isMe: !!pl.isMe, name: pl.isMe ? 'You' : (pl.last || sur(pl.name)), pos: pl.pos,
      hIn: hIn, h: hIn * 0.0254, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, fx: team === 0 ? 1 : -1, fz: 0, tx: 0, tz: 0,
      gait: 'jog', lookAt: null, pose: 'idle', frame: 0, phase: 0, t: m.R() * 4, act: null, stun: 0, burst: 0, think: 0,
      hist: [], bite: null, spot: null, hold: 0, dribT: 0, cutT: 0, crash: false, oob: false,
      line: { pts: 0, reb: 0, oreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pf: 0, dfga: 0, dfgm: 0, dstop: 0, dbeat: 0 }
    };
    // v11.11 (Shine): Speed and Strength come from height, weight and body type (HR.Sim.physicals)
    var PF = physFn(), OF = TLS ? TLS.off(pl) : null, S = PF ? PF(pl.look, a, pl.pos, OF && !pl.isMe ? OF.ath : 0) : null;
    p.gift = OF || { ath: 0, iq: 0, build: 0 };   // v107: Athleticism, IQ and Build next to what his overall promises, -1..1 each
    p.mind = TLS && TLS.mind ? TLS.mind(pl) : 0;   // v116: his Basketball IQ, how early he sees things, -1..1
    p.spd = S ? S.speed : clamp(70 + (ath - 65) * 0.4 - (hIn - 78) * 1.6, 40, 99);
    p.str = S ? S.strength : clamp(60 + (hIn - 78) * 2, 35, 99);
    p.build = S ? S.build : 'athletic';
    p.top = clamp(7.1 + (p.spd - 70) * 0.035, 6.0, 8.5);
    p.accel = clamp(6.0 + (p.spd - 70) * 0.05, 4.2, 7.8);
    if (pl.glow) { p.top *= 1 + pl.glow.e * 0.0015; p.accel *= 1 + pl.glow.e * 0.003; }   // v88
    p.push = clamp(1.35 - p.str * 0.007, 0.65, 1.1);   // how easily he gets moved off his spot (lower = holds ground)
    p.react = p.react0 = clamp(0.3 - (g(a, 'perD') - 50) * 0.0035 - (trait(pl, 'composure') - 50) * 0.001 - p.mind * 0.02, 0.1, 0.36);
    p.big = TLS && TLS.big ? TLS.big(pl) : pl.pos === 'C' || hIn >= 82 || (pl.pos === 'PF' && hIn >= 80);   // v156: a forward who handles it isn't one
    p.canDunk = g(a, 'dunk') >= 55 || hIn >= 80;
    try { p.tn = TND ? TND.of(pl) : null; } catch (e) { p.tn = null; }
    return p;
  }
  var GAIT = { stand: 0, walk: 2.0, jog: 4.6, run: 6.1, slide: 3.9 };   // v11.1 (Shine): a bit quicker everywhere
  MP._teamOf = function (p) { return this.teams[p.team]; };
  MP._opp = function (p) { return this.teams[1 - p.team]; };
  MP._hoop = function (team) { return this.teams[team].s * HX; };          // the hoop a team attacks
  MP._defOf = function (p) { return this._opp(p).p[p.i]; };                 // man-to-man: slot i guards slot i
  MP._manOf = function (d) { return this._opp(d).p[d.i]; };

  function setT(p, x, z, gait) { p.tx = x; p.tz = z; if (gait) p.gait = gait; }
  function dist(a, b) { return hyp(a.x - b.x, a.z - b.z); }
  function dHoop(p, hx) { return hyp(p.x - hx, p.z); }

  MP._move = function (p, dt) {
    var maxS = p.gait === 'sprint' ? p.top : p.gait === 'run' ? Math.min(p.top, GAIT.run) : (GAIT[p.gait] != null ? GAIT[p.gait] : 4);
    if (p.gait === 'jog' || p.gait === 'walk') maxS *= clamp(p.top / 7.1, 0.9, 1.1);
    if (p.capV != null) { maxS = Math.min(p.top, p.capV); p.capV = null; }   // v67 the stick says exactly how fast (no gears)
    // v69 (Shine: "going one way, cross, going other direction"): a change of direction with the ball is a plant and a
    // push-off, not a turn. While he's planted his momentum dies in a few hundredths of a second; then he leaves the other
    // way at speed, all at once.
    var C = p.plant, planted = false;
    if (C) {
      if (this.ball.holder !== p || p.stun > 0 || (p.act && p.act.type !== 'stepb')) C = p.plant = null;
      else if ((C.t -= dt) > 0) planted = true;
      else { var cv = Math.min(C.v, p.top * 0.92); p.vx = C.dx * cv; p.vz = C.dz * cv; p.burst = Math.max(p.burst || 0, C.b); p.going = true; p.plant = null; }
    }
    var live = p.footT === this.time;                                        // v67 he is working the ball: his feet answer the handle, not a spot on the floor
    if (this.ball.holder === p) maxS *= 0.92;
    if (p.stun > 0) { p.stun -= dt; maxS = 0.4; }
    if (p.hung > 0) { p.hung -= dt; maxS *= 0.35; }   // v11.6 caught on a screen: fighting over it
    // v11.2 (Shine: "the floor feels like ice"): feet plant. Players brake hard, cut on a plant instead of drifting round
    // in an arc, and don't creep: a tiny adjustment is a step or nothing, never a glide.
    var dx = p.tx - p.x, dz = p.tz - p.z, d = hyp(dx, dz), dec = p.accel * 2.6, sp = hyp(p.vx, p.vz);
    // v93 (Shine: "sliding all over the place"): a man off the ball moves when there is somewhere to go, not for every inch his
    // spot shifts; he slows down into it over a couple of steps; and squared up to the ball he can only shuffle. To cover ground he
    // turns his hips and runs.
    var free = this._offFeet(p), go0 = 0.22, end0 = 0.05, mine = p.isMe && this.mc && !this.autoMe;   // mine: your thumb runs him. Nothing here slows him down, he only turns to run
    if (mine) { p.hips = free && this._hips(p, 0, sp); free = false; }
    if (free && p.def && this.phase === 'live') {   // a help defender reads the floor and drifts to his new spot, he doesn't snap to it
      if (!(this.time - p.aimT < 0.1)) { p.aimX = p.tx; p.aimZ = p.tz; }
      var ka = 1 - Math.exp(-dt / 0.14); p.aimT = this.time; p.aimX += (p.tx - p.aimX) * ka; p.aimZ += (p.tz - p.aimZ) * ka;
      dx = p.aimX - p.x; dz = p.aimZ - p.z; d = hyp(dx, dz);
    }
    if (free) { go0 = p.def ? 0.5 : 0.34; end0 = 0.1; dec = p.accel * (p.def ? 2.1 : 1.7); p.hips = this._hips(p, d, sp); if (!p.hips) maxS = Math.min(maxS, p.def ? SHUF_D : SHUF_O); } else if (!mine) p.hips = false;
    // v67: once he has started a step he takes it. (The start line used to move with his speed, so a player standing on it
    // started, stopped and started again many times a second: that was the twitching feet.)
    if (p.going ? d < end0 : d >= go0) p.going = !p.going;
    if (live) p.going = true;
    var want = (live ? d < 0.02 : !p.going) ? 0 : Math.min(maxS, Math.sqrt(2 * dec * Math.max(0, d - (live ? 0.01 : 0.03))));
    if (!live && want > 0 && want < 0.9 && sp < 0.3) want = 0.9;            // start with a real step
    var wx = d > 1e-4 ? dx / d * want : 0, wz = d > 1e-4 ? dz / d * want : 0;
    if (want > 0.5 && !planted && p.y <= 0) { var ar = this._around(p, wx, wz, want, d); if (ar) { wx = ar[0]; wz = ar[1]; } }   // v93 he runs round people
    var dvx = wx - p.vx, dvz = wz - p.vz, dv = hyp(dvx, dvz);
    var cosT = sp > 0.5 && want > 0.1 ? (p.vx * wx + p.vz * wz) / (sp * want) : 1;
    // speeding up is limited by acceleration; stopping, and changing direction (a plant), by the much stronger braking
    var lim = (want < sp - 0.1 || cosT < 0.75 ? dec : p.accel) * dt * (p.burst > 0 ? 1.7 : live ? 1.5 : 1);
    if (p.burst > 0) p.burst -= dt;
    if (dv > lim) { dvx *= lim / dv; dvz *= lim / dv; }
    if (planted) { var kq = Math.exp(-dt / 0.03); p.vx *= kq; p.vz *= kq; dvx = dvz = 0; }
    p.vx += dvx; p.vz += dvz;
    if (want === 0 && !planted && hyp(p.vx, p.vz) < 0.35) { p.vx = 0; p.vz = 0; }       // planted
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (!p.oob) { p.x = clamp(p.x, -BASE + 0.25, BASE - 0.25); p.z = clamp(p.z, -SIDE + 0.25, SIDE - 0.25); }
    if (p.y > 0 || p.vy > 0) { p.vy -= 20 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
    // facing: the look target, or the way he runs when moving fast without one
    sp = hyp(p.vx, p.vz);
    var fx = 0, fz = 0;
    if ((p.pose === 'drive' || p.pose === 'cross') && this.ball.holder === p) { fx = this.teams[p.team].s * HX - p.x; fz = -p.z; }
    else if (p.hips || (p.guardBall && this.ball.holder !== p && !p.act && this._hips(p, d, sp))) { fx = p.vx; fz = p.vz; }   // v93 running: his body goes the way he is going, his eyes stay on the ball
    else if (p.lookAt && (free || !(sp > 3.2 && !p.faceLook))) { fx = p.lookAt.x - p.x; fz = p.lookAt.z - p.z; }
    else if (sp > 0.35) { fx = p.vx; fz = p.vz; }
    var fl = hyp(fx, fz);
    if (fl > 1e-3) {
      fx /= fl; fz /= fl;
      var ca = Math.atan2(p.fz, p.fx), ta = Math.atan2(fz, fx), da = ta - ca;
      while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      var st = clamp(da, -9 * dt, 9 * dt), na = ca + st;
      p.fx = Math.cos(na); p.fz = Math.sin(na);
    }
    p.hist.push(p.x, p.z); if (p.hist.length > HISTN) p.hist.splice(0, 2);
  };
  // where a defender "sees" his man: a little in the past (reaction time), or ahead if he bit on a fake
  // v67: what he sees never jumps. When he is wrong-footed his picture of the man stops for a beat (the lag grows no
  // faster than time passes) instead of leaping back to where the man used to be, then he catches back up quickly; a
  // fake pulls his eyes over in a few hundredths of a second instead of at once, and lets go of them the same way.
  var HISTN = 120, EYE = 0.045;
  MP._seen = function (d, a) {
    var m = this, V = d.eye, dt = V ? m.time - V.t : 1;
    if (!V || V.a !== a || dt > 0.25) V = d.eye = { a: a, t: m.time, lag: d.react, ox: 0, oz: 0 };
    else if (dt > 0) V.lag = d.react > V.lag ? Math.min(d.react, V.lag + dt) : Math.max(d.react, V.lag - dt * 2.5);
    var n = a.hist.length / 2, k = clamp(n - 1 - V.lag * 60, 0, Math.max(0, n - 1)), i = Math.floor(k), f = k - i, j = Math.min(n - 1, i + 1);
    var sx = n ? lerp(a.hist[i * 2], a.hist[j * 2], f) : a.x, sz = n ? lerp(a.hist[i * 2 + 1], a.hist[j * 2 + 1], f) : a.z;
    var on = d.bite && d.bite.on, ox = on ? a.x + d.bite.x - sx : 0, oz = on ? a.z + d.bite.z - sz : 0;
    if (dt > 0) { var e = 1 - Math.exp(-Math.min(dt, 0.25) / EYE); V.ox += (ox - V.ox) * e; V.oz += (oz - V.oz) * e; V.t = m.time; }
    return { x: sx + V.ox, z: sz + V.oz };
  };
  // v93 everybody's feet ---------------------------------------------------------------------------------------------------
  // is he a man moving about without the ball (not in the middle of a shot, a reach, a screen)
  var SHUF_D = 3.5, SHUF_O = 2.5;   // the fastest he goes sideways, facing the ball: in a stance, and standing up
  MP._offFeet = function (p) { return this.ball.holder !== p && !p.guardBall && !p.act && !(p.stun > 0) && !(p.hung > 0) && !p.contest; };
  // has he turned to run (true), or is he still squared up to what he is watching. d: how far he has to go
  MP._hips = function (p, d, sp) {
    var was = !!p.hipsOn, on, lk = p.lookAt;
    if (p.guardBall && this.ball.holder !== p) on = sp > (was ? 3.7 : 4.5) || !!(p.openHip && this.ball.holder && this.ball.holder.drive && sp > 1.5);   // on the ball he slides as long as he can; v100 a step behind the angle he turns and runs
    else if (!lk) on = true;
    else on = p.def ? d > (was ? 1.0 : 2.0) || sp > (was ? 2.6 : 3.7) : d > (was ? 0.6 : 1.3) || sp > (was ? 1.7 : 2.7);
    return (p.hipsOn = on);
  };
  // Nobody walks through anybody. Two halves: everybody sees who he is about to run into and goes round him (_around), and
  // bodies are solid when they do meet (_separate).
  var BODY = 0.68, TOUCH = 0.54, SEE = 1.0;   // how close two men pass; how close a man with the ball and his defender get; how far ahead he looks (s)
  // two men who are supposed to come together: a defender and the ball, a screener and the man he screens, a post player and
  // the man behind him, a box-out
  MP._meant = function (p, q) {
    var H = this.ball.holder, S = this.off && this.off.screen;
    if (p.guardBall && q === H) return true;
    if (S && S.by === p && !S.set && H && q === this._defOf(H)) return true;
    if (p.team !== q.team && (q === this._defOf(p) || p === this._defOf(q)) && (p.post || q.post || this.ball.st === 'shot' || this.ball.st === 'loose')) return true;
    return p.team !== q.team && q === H && !!H.drive;                                 // the help steps into the drive
  };
  MP._around = function (p, wx, wz, want, d) {
    var m = this, H = m.ball.holder;
    if (p === H && (p.drive || p.hd && p.footT === m.time)) return null;                // the man working the ball picks his own way
    if (m.mc && p === m.me && !m.autoMe && m.mc.st && m.mc.st.on) return null;           // your thumb does
    if (p.anchor || p.oob) return null;
    var ux = wx / want, uz = wz / want, L = m.all, best = 0, i;
    for (i = 0; i < L.length; i++) {
      var q = L[i]; if (q === p || q.y > 0.5) continue;
      var rx = q.x - p.x, rz = q.z - p.z, r = hyp(rx, rz); if (r > 7 || r < 1e-3) continue;
      var rvx = wx - q.vx, rvz = wz - q.vz, vv = rvx * rvx + rvz * rvz; if (vv < 0.4) continue;
      var t = (rx * rvx + rz * rvz) / vv; if (t <= 0 || t > SEE || want * t > d + 0.2) continue;   // not coming together, too far off, or he stops short of him
      var cx = rx - rvx * t, cz = rz - rvz * t, c = hyp(cx, cz), R = BODY + (q === H ? 0.3 : 0.14);
      if (c >= R || m._meant(p, q)) continue;
      var lat = ux * cz - uz * cx, s = Math.abs(lat) > 0.1 ? (lat > 0 ? -1 : 1) : (p.avT > m.time ? p.avS : 1);   // the side he isn't on; dead ahead, both of them go to their own right
      p.avS = s; p.avT = m.time + 0.4;
      var v = s * Math.min(want * 0.85, (R - c) / Math.max(t, 0.12) * (hyp(q.vx, q.vz) > 1 && q !== H ? 0.65 : 1));
      if (Math.abs(v) > Math.abs(best)) best = v;
    }
    if (!best) return null;
    var f = Math.sqrt(Math.max(0, want * want - best * best));
    return [ux * f - uz * best, uz * f + ux * best];
  };
  MP._separate = function () {
    var m = this, L = m.all, H = m.ball.holder, i, j, k, board = m.ball.st === 'shot' || m.ball.st === 'loose';
    for (k = 0; k < 2; k++) for (i = 0; i < L.length; i++) for (j = i + 1; j < L.length; j++) {
      var a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z; if (dx > 0.7 || dx < -0.7 || dz > 0.7 || dz < -0.7) continue;
      if (Math.abs(a.y - b.y) > 0.8 || down(a) || down(b)) continue;                     // over him, or he is on the floor
      var d = hyp(dx, dz), air = a.y > 0.05 || b.y > 0.05, ball = a === H || b === H || shooting(a) || shooting(b);
      var min = air ? 0.46 : ball ? TOUCH : board ? 0.58 : BODY;
      if (d >= min) continue;
      if (d < 1e-3) { dx = 0.01; dz = i % 2 ? 0.01 : -0.01; d = hyp(dx, dz); }
      var ux = dx / d, uz = dz / d, wa = wt(m, a), wb = wt(m, b), t = wa + wb, over = Math.min(0.07, (min - d) * (ball ? 0.35 : 0.5));
      a.x -= ux * over * wa / t; a.z -= uz * over * wa / t; b.x += ux * over * wb / t; b.z += uz * over * wb / t;
      // and they stop pushing into each other: only what they had going past each other is left
      var vn = (b.vx - a.vx) * ux + (b.vz - a.vz) * uz;
      if (vn < 0 && !air && k === 0) {
        vn *= ball ? 0.5 : 1;
        if (!a.plant) { a.vx += ux * vn * wa / t; a.vz += uz * vn * wa / t; }
        if (!b.plant) { b.vx -= ux * vn * wb / t; b.vz -= uz * vn * wb / t; }
      }
    }
  };
  function down(p) { return !!(p.act && (p.act.type === 'ankle' && p.act.kind === 'fall' || p.act.type === 'down')); }
  function shooting(p) { return !!(p.act && p.act.type === 'shot'); }
  function wt(m, p) { return (p.anchor ? 0.2 : shooting(p) ? 0.3 : m.ball.holder === p ? (p.drive ? 0.7 : 0.4) : p.guardBall ? 0.6 : 1) * (p.push || 1); }
  // v91 (Shine): the ball rides in the outside hand on a drive: the lead side when he is going across, away from the man
  // who is on his hip when he is going at the rim. Picked once, as the stride starts
  // (or when he switches hands). Only how he is drawn: p.hand, which the game plays by, is left alone.
  MP._outside = function (p, fx, fz, sp) {
    var rt = sp > 0.1 ? (p.vz * fx - p.vx * fz) / sp : 0, d = this._defOf ? this._defOf(p) : null, k = 0;   // rt: toward his own right (facing the rim)
    if (Math.abs(rt) > 0.45) k = rt;
    else if (d) { var ox = d.x - p.x, oz = d.z - p.z, o = oz * fx - ox * fz; if (hyp(ox, oz) < 1.6 && Math.abs(o) > 0.25) k = -o; }
    if (k) p.out = k > 0 ? 1 : -1; else if (!p.out) p.out = p.hd && p.hd.I && p.hd.I.side < 0 ? -1 : 1;
  };
  // v91 how far his whole body is tipped, -1..1 toward the right of the way he is going: into the turn (the harder he is
  // turning at speed, the more), and into a man who is on his hip
  MP._leanTick = function (p, dt, sp) {
    var want = 0;
    if (sp > 1.5 && p.lvx != null && dt > 0) {
      var ax = (p.vx - p.lvx) / dt, az = (p.vz - p.lvz) / dt;
      want = clamp((az * p.vx - ax * p.vz) / sp / 9, -1, 1);
      var d = this.ball.holder === p && this._defOf ? this._defOf(p) : null;
      if (d) { var ox = d.x - p.x, oz = d.z - p.z, dd = hyp(ox, oz), o = (oz * p.vx - ox * p.vz) / sp / (dd || 1); if (dd < 0.95 && Math.abs(o) > 0.5) want += (o > 0 ? 0.35 : -0.35) * clamp((0.95 - dd) / 0.3, 0, 1); }
    }
    p.lvx = p.vx; p.lvz = p.vz;
    p.lean = (p.lean || 0) + (clamp(want, -1, 1) - (p.lean || 0)) * (1 - Math.exp(-dt / 0.13));
  };
  // v93 how a man without the ball stands: knees bent and hands out for a pass while the play is on, one arm at his man and one at
  // the ball in help, down in a real stance only when he's on the ball or boxing out, and just standing when nothing's on
  var STILL = { idle: 1, stance: 1, ready: 1, help: 1 };
  MP._still = function (p) {
    var o = this.off, on = this.phase === 'live' && o && !this.street && (o.stage === 'set' || o.stage === 'action');
    if (p.def) return on && !p.guardBall && (this.ball.st === 'held' || this.ball.st === 'pass') ? 'help' : 'stance';
    return on ? 'ready' : 'idle';
  };
  MP._anim = function (p, dt) {
    var sp = hyp(p.vx, p.vz), pose, hasB = this.ball.holder === p;
    this._leanTick(p, dt, sp);
    if (p.stun > 0) { p.pose = 'stumble'; p.t += dt; p.frame = Math.floor(p.t * 4) % 2; return; }
    p.pdir = null;
    if (!hasB) p.hand = p.out = 0;
    if (p.hand !== p.outH) { if (p.hand) p.out = p.hand; p.outH = p.hand; }
    if (p.act && p.act.pose) { p.pose = p.act.pose; p.frame = p.act.frame || 0; p.pdir = p.act.pdir || null; return; }
    if (p.scr && sp < 0.5) { p.pose = 'screen'; p.t += dt; p.frame = Math.floor(p.t * 2) % 2; return; }
    if (hasB) {
      pose = p.hold < 0.35 && sp < 0.6 && !p.dribT ? 'triple' : sp < (p.pose === 'dribble' ? 0.5 : 0.3) ? 'dribble' : sp < (p.pose === 'dribrun' ? 2.2 : 2.7) ? 'dribwalk' : 'dribrun';   // v67 slack between the gears, so a speed on the line doesn't flicker
      // v13 (Shine): while you steer the ball the body is the live handle, worked out from your finger (p.hdl); it hands
      // over to the drive strides once the first step has really gone
      // v14.1 (Shine): an AI handler sizing his man up at the start of a spell uses Shine's posed sizeup frames too
      if (p.ai && p.ai.B && p.ai.B.phase === 'size' && sp < 0.9 && !p.drive) { p.pose = 'sizeup'; p.t += dt; p.frame = Math.floor(p.t * 5) % NF.sizeup; p.wasH = false; return; }
      var free = !!(p.hd && p.hd.free && this._hdlOn(p));   // v68 nobody on him: an ordinary dribble, walking or running, not the attack
      if (free && sp > (p.wasH ? 0.9 : 0.5)) { if (p.wasH) { p.wasH = false; p.phase = 0; } }
      else if (this._hdlOn(p) && p.hdl && pose !== 'triple') {
        var udr = p.drive && (p.drive.user || p.drive.ai) && (p.wasH ? p.drive.t > 0.2 && sp > 2.6 : sp > 1.5);   // once striding, stay striding
        if (!udr) { p.pose = 'handle'; p.frame = 0; p.wasH = true; return; }
        if (p.wasH) { p.wasH = false; p.phase = p.hd ? p.hd.st : 0; }   // v91 the legs carry on round: no reset between the handle and the stride
      }
      // v11.2 attacking: low and leaning into it. Sideways (relative to the rim) it's the lunge-dribble, at the rim the low push
      var hx = this.teams[p.team].s * HX, rx = hx - p.x, rz = -p.z, rl = hyp(rx, rz) || 1;
      if (sp > 2.6 && !free && (p.drive || (rl < 10 && sp > 3.6))) {
        var side = Math.abs(p.vx * rz - p.vz * rx) / rl;
        // v18.1: the stride he started the drive in is the stride he keeps unless his line really changes (no pop between views)
        pose = side > sp * (p.pose === 'drive' ? 0.46 : p.pose === 'drivef' ? 0.78 : 0.62) ? 'drive' : 'drivef';
        if (pose === 'drive') p.pdir = [p.vx, p.vz];
        if (p.pose !== 'drive' && p.pose !== 'drivef') this._outside(p, rx / rl, rz / rl, sp);
      } else if (pose === 'dribrun' && !p.out) this._outside(p, rx / rl, rz / rl, sp);
    }
    else if (p.guardBall && !p.hipsOn) {
      var lat = p.fx * p.vz - p.fz * p.vx;
      pose = sp < (p.pose === 'stance' ? 0.5 : 0.25) ? 'stance' : Math.abs(lat) > sp * (p.pose === 'slide' ? 0.3 : p.pose === 'run' ? 0.72 : 0.55) ? 'slide' : 'run';   // v18.1: a slide stays a slide (no one-frame run in the middle of it)
    } else pose = sp < (STILL[p.pose] ? 0.3 : 0.1) ? this._still(p) : sp < (p.pose === 'run' || p.pose === 'sprint' ? 2.0 : 2.5) ? 'walk' : sp < (p.pose === 'sprint' ? 4.6 : 5.2) ? 'run' : 'sprint';   // v67 slack between the gears
    // v67 a pose he would only hold for a frame or two isn't shown: between two steps his feet don't snap together, and
    // from the size-up he goes straight into the handle
    if (pose !== p.pose && ((STILL[pose] && (p.pose === 'walk' || p.pose === 'run' || p.pose === 'slide')) || (pose === 'dribble' && p.pose === 'sizeup'))) {
      p.poseT = (p.poseT || 0) + dt; if (p.poseT < 0.09) pose = p.pose;
    } else p.poseT = 0;
    var n = NF[pose] || 4;
    if (STRIDE[pose]) { p.phase += sp * dt / STRIDE[pose]; p.frame = Math.floor(p.phase * n) % n; }
    else { p.t += dt; p.frame = Math.floor(p.t * (pose === 'dribble' || pose === 'triple' ? 5 : pose === 'stance' || pose === 'ready' || pose === 'help' ? 2 : 3.5)) % n; }
    p.pose = pose;
  };

  // ------------------------------------------------------------------ events / feed
  MP._ev = function (type, o) { try { this.onEvent(type, o || {}); } catch (e) { if (typeof console !== 'undefined') console.warn('match event', e); } };
  MP._feed = function (text, team) { this._ev('feed', { text: text, team: team }); };

  // ------------------------------------------------------------------ the clock
  MP.tick = function (dt) {
    if (this.done) return;
    dt = Math.min(dt, 0.05);
    this.time += dt; this.pt += dt;
    var m = this;
    if (m.clockOn) {
      m.clock -= dt;
      if (m.shotOn) m.shot -= dt;
      if (m.shotOn && m.shot <= 0 && m.clock > 0.3 && m.ball.st !== 'shot') { m.shot = 0; m._violation(); }
      if (m.clock <= 0) { m.clock = 0; m.clockOn = false; m._buzzer(); }
    }
    // phase logic
    if (m.phase === 'intro') { if (m.pt > 1.6) m._jumpBall(); }
    else if (m.phase === 'jump') m._jumpTick(dt);
    else if (m.phase === 'live') m._liveTick(dt);
    else if (m.phase === 'inbound') m._inboundTick(dt);
    else if (m.phase === 'ft') m._ftTick(dt);
    else if (m.phase === 'break') { if (m.pt > 2.6) m._nextPeriod(); }
    else if (m.phase === 'final') { if (m.pt > 2.2 && !m.done) { m.done = true; m._ev('end', m.result()); } }
    m.all.forEach(function (p) { if (p.act) m._act(p, dt); });
    m.all.forEach(function (p) { m._move(p, dt); });
    m._separate();
    m._refTick(dt);
    m._ballTick(dt);
    m.all.forEach(function (p) { m._anim(p, dt); if (m.ball.holder === p) p.hold += dt; else p.hold = 0; });
    if (m.user.call > 0) m.user.call -= dt;
    m._focusTick(dt);
  };
  MP._buzzer = function () {
    var m = this;
    if (m.ball.st === 'shot') { m.endAfterShot = true; return; }   // a shot in the air at the buzzer still counts
    m._endPeriod();
  };
  MP._endPeriod = function () {
    var m = this; m.endAfterShot = false;
    m.clockOn = false; m.shotOn = false; m.ball.st = 'dead'; m.ball.holder = null; m._admClear();
    m.all.forEach(function (p) { p.act = null; p.bite = null; p.anchor = false; p.scr = false; });
    var q = m.quarter, tie = m.score[0] === m.score[1];
    if (q >= 4 && !tie) { m.phase = 'final'; m.pt = 0; m._ev('buzzer', { final: true }); m._feed('Final: ' + m.score[0] + '-' + m.score[1]); return; }
    m.phase = 'break'; m.pt = 0;
    m._ev('buzzer', { quarter: q });
    m._ev('quarter', { quarter: q + 1, text: (q >= 4 ? 'Tied at ' + m.score[0] + ' — overtime!' : 'End of ' + ['', '1st', '2nd', '3rd'][q] + ': ' + m.score[0] + '-' + m.score[1]) });
    m.all.forEach(function (p) { setT(p, p.team === 0 ? -2 - p.i * 0.6 : 2 + p.i * 0.6, 6.4, 'walk'); p.lookAt = { x: 0, z: 0 }; });
  };
  MP._nextPeriod = function () {
    var m = this;
    m.quarter++;
    if (m.quarter > 4) m.ot++;
    m.clock = m.quarter > 4 ? Math.max(60, Math.round(m.qlen * 5 / 12)) : m.qlen;
    m.fouls = [0, 0];
    // possession arrow: the team that lost the opening tip starts the 2nd and 3rd, the winner the 4th (and OT: alternate)
    var t = m.quarter === 2 || m.quarter === 3 ? 1 - m.jumpWinner : m.quarter === 4 ? m.jumpWinner : (m.jumpWinner + m.quarter) % 2;
    m._inbound(t, 'base');
  };

  // ------------------------------------------------------------------ jump ball
  MP._setupJump = function () {
    var m = this;
    m.teams.forEach(function (T) {
      var c = T.p.slice().sort(function (a, b) { return b.hIn - a.hIn; })[0]; T.jumper = c;
      var spots = [[-3.4, 2.6], [-3.4, -2.6], [-6.0, 0.8], [-1.6, 4.3]], k = 0;
      T.p.forEach(function (p) {
        if (p === c) { p.x = -T.s * 0.45; p.z = 0; }
        else { var s = spots[k++]; p.x = T.s * s[0]; p.z = s[1] * (T.t === 0 ? 1 : -1); }
        setT(p, p.x, p.z, 'walk'); p.lookAt = { x: 0, z: 0 };
      });
    });
    m.ball.x = 0; m.ball.y = 1.3; m.ball.z = 0.2; m.ball.st = 'dead';
  };
  MP._jumpBall = function () {
    var m = this; m.phase = 'jump'; m.pt = 0;
    m.ball.st = 'toss'; m.ball.x = 0; m.ball.z = 0; m.ball.y = 1.6; m.ball.vy = 7.2; m.ball.vx = m.ball.vz = 0;
    m._ev('jump', {});
    var A = m.teams[0].jumper, B = m.teams[1].jumper;
    var sc = function (p) { return p.hIn * 2 + g(p.a, 'reb') * 0.35 + g(p.a, 'dunk') * 0.25 + m.R() * 14; };
    m.jumpWinner = sc(A) >= sc(B) ? 0 : 1;
    m._jt = { a: 0.42 + m.R() * 0.08, b: 0.42 + m.R() * 0.08 };
  };
  MP._jumpTick = function () {
    var m = this, A = m.teams[0].jumper, B = m.teams[1].jumper;
    if (m.pt > m._jt.a && !A.jumped) { A.jumped = true; A.vy = 6.2; A.act = { type: 'pose', pose: 'reach', frame: 1, t: 0, T: 0.7 }; }
    if (m.pt > m._jt.b && !B.jumped) { B.jumped = true; B.vy = 6.2; B.act = { type: 'pose', pose: 'reach', frame: 1, t: 0, T: 0.7 }; }
    if (m.pt > 0.72 && m.ball.st === 'toss') {
      var W = m.teams[m.jumpWinner], tipper = W.jumper;
      var mates = W.p.filter(function (p) { return p !== tipper; });
      var to = mates.sort(function (a, b) { return (a.pos === 'PG' ? -1 : 0) - (b.pos === 'PG' ? -1 : 0) || dist(a, tipper) - dist(b, tipper); })[0];
      m.ball.st = 'free'; m.ball.last = tipper;
      m._passTo(tipper, to, 'tip');
      m.phase = 'live'; m.clockOn = true; m.shotOn = true; m.shot = 24;
      m._newPoss(m.jumpWinner, 'tip');
      m._feed((tipper.isMe ? 'You win' : tipper.name + ' wins') + ' the tip for the ' + (W.t === 0 ? 'home side' : 'visitors') + '.', W.t);
    }
  };

  // ------------------------------------------------------------------ possessions
  MP._engine = function (T) {
    var C = this.coach, floor = T.p.map(function (p) { return p.pl; }), e = C && C.engineOf ? C.engineOf(T.plan, floor) : null;
    var p = e ? T.p.filter(function (x) { return x.pl === e; })[0] : null;
    return p || T.p.filter(function (x) { return x.pos === 'PG'; })[0] || T.p[0];
  };
  // v140 stars together: the ball finds everybody who should have it. A star who hasn't had his part of the shots yet (the part
  // the plan gives him, sim.js shareOut) is due: more trips are drawn up for him, they look for him, and he looks for his own.
  // Without this the men who handle the ball kept it, and a great big man next to two of them hardly saw it. p.due: -0.7 to 0.9
  var DUE_CALL = 1.6, DUE_PASS = 0.3, DUE_SHOT = 0.12, DUE_WAIT = 0.5;
  MP._setDue = function (T) {
    var m = this, plan = T.plan, on = plan && plan.stars && plan.stars.length >= 2 && plan.share, att = 0, sec = 0, rate = 0;
    var had = function (p) { return p.line.fga + 0.44 * p.line.fta; };
    T.fed = !!on; T.p.forEach(function (p) { p.due = 0; if (!on) return; att += had(p); sec += p.sec || 0; rate += (plan.share[p.id] || 0.1) / 5; });
    if (on) T.p.forEach(function (p) {
      var want = att * (plan.share[p.id] || 0.1) / rate * (sec > 0 ? (p.sec || 0) / sec : 0.2);
      if (!p.isMe || m.autoMe) p.due = clamp(Math.log((want + 2) / (had(p) + 2)), -0.7, 0.9);
    });
  };
  // who the trip is drawn up for: the coaching plan's shot shares (stars first), compassion's iso engine keeps it more
  MP._pickTarget = function (T) {
    var m = this, plan = T.plan, C = m.coach, floor = T.p.map(function (p) { return p.pl; }), tot = 0;
    var w = T.p.map(function (p) {
      var u = plan && plan.use ? (plan.use[p.id] || 1) : 1, sc = Math.max(g(p.a, 'three'), g(p.a, 'mid'), g(p.a, 'layup'), g(p.a, 'inside'));
      var v = u * Math.exp((sc - 72) / 14) * (C && C.isoKeep ? C.isoKeep(plan, floor, p.pl) : 1);
      if (T.fed) v = (plan.share[p.id] || 0.1) * Math.exp(DUE_CALL * p.due);
      if (p.isMe) v *= (m.user.call > 0 ? 1.6 : 1) * (m.mc ? 1.35 : 1);
      if (bw(p, 'gene') && m._clutch()) v *= GENE_BALL;   // v119 the last minute of a tight one: it goes to the man with the gene
      tot += v; return v;
    });
    var r = m.R() * tot;
    for (var i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return T.p[i]; }
    return T.p[0];
  };
  MP._newPoss = function (team, how) {
    var m = this, T = m.teams[team], C = m.coach;
    m.poss = team; m.possN = (m.possN || 0) + 1;
    m.all.forEach(function (p) { p.ai = null; p.seqB = null; p.aiN = 0; p.aiCool = 0; });
    m._setDue(T); var tgt = m._pickTarget(T), floor = T.p.map(function (p) { return p.pl; });
    var call = null, bring = null;
    try {
      if (C && T.plan) call = C.call(T.plan, tgt.pl, { R: m.R, floor: floor, clutch: m.quarter >= 4 && m.clock < 60 && Math.abs(m.score[0] - m.score[1]) <= 5 });
      if (C && C.bringUp) bring = C.bringUp(T.plan, floor, { R: m.R, shooter: tgt.pl, call: call, push: how === 'push', press: how === 'inbound' && m._pressNow(1 - team) });
    } catch (e) { call = null; bring = null; }
    // v140 a star big man who hasn't had his part: a roll or a screen is only a chance at a touch, so they put him on the block
    if (T.fed && call && tgt.big && tgt.due > 0.15 && g(tgt.a, 'inside') >= 72 && !/post|elbow|pop|late/.test(call.id) && how !== 'push' && m.R() < tgt.due + 0.2) call = Object.assign({}, call, { id: 'post', name: 'Post-Up' });
    var eng = m._engine(T);
    m.off = { team: team, stage: how === 'push' ? 'push' : how === 'tip' ? 'advance' : 'advance', t: 0, call: call ? call.id : 'motion', callName: call ? call.name : 'Motion',
      target: tgt, engine: eng, bring: bring, iso: !!(bring && bring.how === 'iso'), signaled: false, screen: null, cutter: null, touches: 0 };
    m.teams[1 - team].p.forEach(function (d) { d.def = true; d.crash = false; d.post = false; }); T.p.forEach(function (p) { p.def = false; p.guardBall = false; p.crash = false; p.anchor = false; p.scr = false; p.post = false; });
    m._assignSpots(T, true);
  };
  // floor spots, relative to the attacked hoop: [metres out from the baseline, z]
  // v122 (Shine: "make it realistic spacing"): where they stand in the league now: a step behind the arc and as wide as the floor goes, the
  // corners on the sideline, and a big without the ball outside the lane, not on the edge of it
  var SPOTS = { top: [8.0, 0.4], lslot: [7.6, 3.5], rslot: [7.6, -3.5], lwing: [4.9, 6.3], rwing: [4.9, -6.3], lcorner: [0.5, 7.12], rcorner: [0.5, -7.12],
    ldunk: [0.4, 4.6], rdunk: [0.4, -4.6], lshort: [0.1, 5.4], rshort: [0.1, -5.4], lblock: [1.9, 2.9], rblock: [1.9, -2.9], lelbow: [4.7, 2.9], relbow: [4.7, -2.9] };
  function spotXY(T, name) { var s = SPOTS[name] || SPOTS.top; return { x: T.s * HX - T.s * s[0], z: s[1] }; }
  MP._assignSpots = function (T, fresh) {
    var m = this, off = m.off, plan = T.plan, used = {}, eng = off.engine;
    var take = function (p, list) { for (var i = 0; i < list.length; i++) if (!used[list[i]]) { used[list[i]] = 1; p.spot = list[i]; return; } p.spot = 'top'; };
    eng.spot = 'top'; used.top = 1;
    var others = T.p.filter(function (p) { return p !== eng; });
    var role = function (p) { return plan && plan.roles ? plan.roles[p.id] : null; };
    // bigs first: rim runners in the dunker spots, post scorers on the blocks, hubs at the elbow, poppers outside
    // v93 one big lives down there. A second one steps out to where he can shoot it, or to the elbow, so there is a lane to drive
    // and the paint isn't four men deep (the better inside man stays)
    var inn = 0;
    others.filter(function (p) { return p.big; }).sort(function (a, b) { return tv(b, 'post') + g(b.a, 'inside') - g(b.a, 'three') - tv(a, 'post') - g(a.a, 'inside') + g(a.a, 'three'); }).forEach(function (p) {
      if (inn && g(p.a, 'three') < 72) { take(p, ['rslot', 'lslot', 'rwing', 'lwing', 'relbow', 'lelbow']); return; }   // v122 out on the arc whether he can shoot it or not: he screens from there
      inn++;
      var r = role(p);
      var pt = tv(p, 'post');
      if ((r === 'popper' || (g(p.a, 'three') >= 72)) && !(pt >= 70 && m.R() < 0.5)) take(p, ['lslot', 'rslot', 'lwing', 'rwing']);
      else if (r === 'postb' || (p.tn && pt >= 38 && m.R() < 0.4 + (pt - 38) / 50)) {
        // v26: a post-up player on the block wants it there (his man fronting him or not): sometimes he seals and calls for it
        // (v60: more often, and more so the better his Inside scoring. v123: the trips he doesn't, he waits outside the lane like any big)
        var seal = fresh && p.tn && m.R() < clamp((pt - 28) / 60 + (g(p.a, 'inside') - 70) / 100, 0, 0.85);
        take(p, seal ? ['lblock', 'rblock', 'ldunk', 'rdunk'] : ['rdunk', 'ldunk']);
        if (seal && /block/.test(p.spot)) p.post = true;
      }
      else if (plan && plan.info && plan.info[p.id] && plan.info[p.id].ty.type === 'hub') take(p, ['lelbow', 'relbow']);
      else take(p, ['rdunk', 'ldunk', 'rblock', 'lblock']);
    });
    others.filter(function (p) { return !p.big; }).sort(function (a, b) { return g(b.a, 'three') - g(a.a, 'three'); }).forEach(function (p) {
      take(p, g(p.a, 'three') >= 70 ? ['lcorner', 'rcorner', 'lwing', 'rwing', 'lslot', 'rslot'] : ['lwing', 'rwing', 'lcorner', 'rcorner', 'lslot', 'rslot']);
    });
  };
  MP._inbound = function (team, where) {
    var m = this, T = m.teams[team], D = m.teams[1 - team];
    m.phase = 'inbound'; m.pt = 0; m.clockOn = false; m.shotOn = false; m.shot = 24; m._pendingInbound = null;
    m._admClear();
    if (where === 'side') m._deadBall(T.s);   // v11.5 whistle: the ball stays where play stopped; a ref goes and gets it
    else { m.ball.st = 'dead'; m.ball.holder = null; m.ball.pass = null; m.ball.shot = null; }
    m.all.forEach(function (p) { p.act = null; p.bite = null; p.anchor = false; p.scr = false; p.stun = 0; p.oob = false; });
    m._newPoss(team, 'inbound');
    if (m.allstar && where === 'base') m._asWalkUp(T);
    var eng = m.off.engine, ibr = T.p.filter(function (p) { return p !== eng; }).sort(function (a, b) { return b.hIn - a.hIn; })[1] || T.p[1];
    var own = -T.s * HX, zs = m.R() < 0.5 ? 1 : -1;
    m.inb = { by: ibr, to: eng, where: where };
    if (where === 'side') {
      var x0 = clamp(m.ball.x, -T.s * 6, T.s * 9) || 0; if (T.s * x0 < -6) x0 = -T.s * 6;
      ibr.oob = true; setT(ibr, x0, SIDE + 0.45, 'jog');   // he goes to the spot (v11.5: no more teleport)
      m.inb.spot = { x: x0, z: SIDE + 0.45 };
      setT(eng, x0 + T.s * 1.2, 3.6, 'jog');
      m._stopAll([ibr, eng]);
      var sx = x0, self = m;
      m._admStart({ ref: m._refNear(m.ball), to: ibr, spot: { x: x0 - T.s * 0.9, z: SIDE - 0.35 }, bounce: false, show: 'carry', showT: 0.3,
        ready: function () { return hyp(ibr.x - sx, ibr.z - (SIDE + 0.45)) < 0.45 || self.adm.total > 8; } });
    } else {
      ibr.oob = true; ibr.x = -T.s * (BASE + 0.4); ibr.z = 1.6 * zs; setT(ibr, ibr.x, ibr.z, 'walk');
      setT(eng, own + T.s * 4.2, -2.6 * zs, 'jog');
    }
    ibr.lookAt = eng; if (where !== 'side') { m.ball.x = ibr.x; m.ball.z = ibr.z; m.ball.y = 1.2; }
    T.p.forEach(function (p) {
      if (p === ibr || p === eng) return;
      var s = spotXY(T, p.spot); setT(p, where === 'side' ? s.x : lerp(own, s.x, 0.55), s.z * 0.8, 'jog'); p.lookAt = { x: m.ball.x, z: m.ball.z };
    });
    var press = m.off.bring && m.off.bring.press;
    D.p.forEach(function (d) {
      var a = m._manOf(d), hx = T.s * HX;
      if (press && where !== 'side') { setT(d, a.tx + T.s * 0.9, a.tz * 0.9, 'run'); }
      else { var sx = lerp(hx, T.s * HX - T.s * 9, 0.4); setT(d, lerp(sx, hx, 0.35) + (d.i - 2) * 0.2 * -T.s, (d.i - 2) * 1.4, 'run'); }
      d.lookAt = a;
    });
  };
  MP._inboundTick = function (dt) {
    var m = this, I = m.inb;
    if (!I) return;
    if (I.where === 'side') {
      if (I.spot && m.ball.holder !== I.by) { var sd0 = hyp(I.by.x - I.spot.x, I.by.z - I.spot.z); setT(I.by, I.spot.x, I.spot.z, sd0 > 2.5 ? 'jog' : 'walk'); I.by.lookAt = m.ball; }
      if (m.adm) { m._admTick(dt); if (m.adm && m.adm.st !== 'done') return; m.adm = null; I.got = 0; }
      if (m.ball.holder !== I.by) return;
      I.got = (I.got || 0) + dt;
      if (I.got > 0.6 && (dist(I.to, { x: I.to.tx, z: I.to.tz }) < 0.8 || I.got > 2.5)) {
        m._passTo(I.by, I.to, 'inbound');
        m.phase = 'live'; m.pt = 0;
        I.by.oob = false;
        var T0 = m.teams[m.off.team], s0 = spotXY(T0, I.by.spot); setT(I.by, s0.x, s0.z, 'jog');
      }
      return;
    }
    var ready = m.pt > 1.3 && dist(I.to, { x: I.to.tx, z: I.to.tz }) < 0.8;
    if ((ready || m.pt > 3.2) && m.ball.st === 'dead') {
      m.ball.holder = I.by; m.ball.st = 'held';
      m._passTo(I.by, I.to, 'inbound');
      m.phase = 'live'; m.pt = 0;
      I.by.oob = false;
      var T = m.teams[m.off.team], s = spotXY(T, I.by.spot); setT(I.by, s.x, s.z, 'jog');
    }
  };

  // ------------------------------------------------------------------ live play
  MP._liveTick = function (dt) {
    var m = this, off = m.off;
    if (!off) return;
    off.t += dt;
    var T = m.teams[off.team], D = m.teams[1 - off.team], hx = T.s * HX, b = m.ball, H = b.holder;
    var tdefend = H && H.team === off.team ? null : null; void tdefend;
    // a change of possession on a live ball (rebound, steal): the other team is on offense now
    if (H && H.team !== off.team) { m._newPoss(H.team, m._pushOk(H) ? 'push' : 'advance'); return; }
    m._offense(T, D, dt);
    m._defense(D, T, dt);
  };
  // v11.7 (Shine: "stop making them full court press so early"): a press is a late-game tool. A pressing team turns it on
  // when it's behind late (or now and then in the second half when chasing); everyone else only when behind late in the 4th.
  MP._pressNow = function (dtm) {
    var m = this, P = m.teams[dtm].plan, sty = P && P.style, behind = m.score[dtm] < m.score[1 - dtm], gap = m.score[1 - dtm] - m.score[dtm];
    var late = m.quarter >= 4 && m.clock < m.qlen * 0.5;
    if (sty === 'press') return (late && behind && m.R() < 0.7) || (m.quarter >= 3 && gap >= 6 && m.R() < 0.25);
    return late && gap >= 4 && m.R() < 0.35;
  };
  MP._clutch = function () { var m = this; return m.quarter >= 4 && m.clock < Math.min(60, m.qlen * 0.33) && Math.abs(m.score[0] - m.score[1]) <= 5; };
  MP._pushOk = function (H) {
    var m = this, T = m.teams[H.team], D = m.teams[1 - H.team], hx = T.s * HX;
    var ahead = D.p.filter(function (d) { return dHoop(d, hx) < dHoop(H, hx) - 1; }).length;
    var sty = T.plan && T.plan.style, k = sty === 'run' || sty === 'pace' || sty === 'press' ? 0.15 : 0;
    return ahead <= 3 && m.R() < 0.55 + k + 0.18 * Math.max(-0.35, tk(H, 'push'));
  };

  // ---- offense
  MP._offense = function (T, D, dt) {
    var m = this, off = m.off, b = m.ball, H = b.holder, hx = T.s * HX, ownHalf;
    // advance: walk it up (left hand, hand signal), or push it
    if (H && H.team === T.t && !H.act) {
      ownHalf = T.s * H.x < 0.5;
      if (off.stage === 'advance' || off.stage === 'push') {
        if (off.logoX != null && m._asLogoShot(T, H)) return;
        var myBring = m._mcBring(H);   // v50: your ball in the backcourt and your thumb on it: you bring it up
        if (H !== off.engine && !(m.mc && H.isMe) && (off.stage === 'advance') && H.hold > 0.4 && off.engine && !off.engine.act && dist(H, off.engine) < 14 && m._laneClear(H, off.engine)) {
          m._passTo(H, off.engine, 'outlet'); return;
        }
        var push = off.stage === 'push';
        var top = spotXY(T, 'top');
        if (!myBring) { setT(H, top.x, H.z * 0.6 + top.z * 0.4, push ? 'sprint' : (m.shot < 15 ? 'jog' : 'walk'));   // v13: the walk-up is simulated for you too
        H.lookAt = { x: hx, z: 0 }; H.faceLook = false; }
        if (!push && !off.signaled && T.s * H.x > -2.5 && !off.iso && !(m.mc && H.isMe)) {
          off.signaled = true;
          H.act = { type: 'signal', pose: 'signal', t: 0, T: 1.1 };
          m._ev('call', { team: T.t, name: off.callName, who: H.name });
        }
        if (push) {   // in transition, attack before the defence is set
          var ahead = D.p.filter(function (d) { return dHoop(d, hx) < dHoop(H, hx); }).length;
          if (!ownHalf && (dHoop(H, hx) < 8.5 || ahead >= 4)) { off.stage = 'action'; off.t = 0; H.think = 0; H.act = null; }
        } else if (!ownHalf && (dHoop(H, hx) < 9.2 || off.t > 9)) {
          off.stage = 'set'; off.t = 0;
          if (off.iso && !H.isMe) { m._ev('iso', { team: T.t, who: H.name }); H.act = { type: 'sizeup', pose: 'sizeup', t: 0, T: 1.2 + m.R() * 0.9 }; }
          // v11.9 (Shine): the size-up isn't just for isos. Play called, waiting on it to get set: he sizes his man up
          else if ((!H.isMe || m.autoMe) && m.R() < 0.8) H.act = { type: 'sizeup', pose: 'sizeup', t: 0, T: 0.8 + m.R() * 0.8 };
        }
      }
    }
    // everyone else: spots, cuts, screens, crashing
    T.p.forEach(function (p) { if (p !== H && !p.act) m._offBall(T, p, dt); });
    if (!H || H.team !== T.t) return;
    if (off.stage === 'set') {
      off.t += 0;
      if (off.t > (off.iso ? 0.4 : 0.9 + m.R() * 0.3)) { off.stage = 'action'; off.t = 0; m._startPlay(T); }
    }
    if (off.stage === 'action' && !H.act && (!H.isMe || m.autoMe)) m._handler(T, D, H, dt);
    // v14: a computer player standing with it keeps the same live handle you have (at rest, or rocking as he sizes his man up)
    if (m._aiCtl(H) && m.ball.holder === H && (off.stage === 'set' || off.stage === 'action')) {
      if (H.ai) { if (H.act && H.hd) H.hd.last = m.time; }
      else if (!H.drive) m._aiIdle(H, dt);
    }
    // v13 (Shine): your ball. The finger in the circle is the dribble; leaving the circle is the drive
    if (H.isMe && !m.autoMe && (off.stage === 'set' || off.stage === 'action' || m._mcBring(H))) m._hdlTick(T, D, H, dt);
    if (H.isMe && !H.act && m.shot < 1.6 && m.clock > 1 && m.ball.holder === H) { H.drive = null; m._handler(T, D, H, dt, true); }   // the AI won't let you eat a violation
  };
  MP._startPlay = function (T) {
    var m = this, off = m.off, H = m.ball.holder, tgt = off.target, id = off.call;
    // pick and roll / pop / two-man / hand-off: a big comes up and screens the handler's man
    if ((id === 'pnr' || id === 'roll' || id === 'pop' || id === 'twoman' || id === 'dho' || (off.bring && off.bring.screen)) && !off.iso) {
      var scr = tgt !== H && tgt.big ? tgt : T.p.filter(function (p) { return p !== H && p.big; })[0] || T.p.filter(function (p) { return p !== H; }).sort(function (a, b) { return b.hIn - a.hIn; })[0];
      if (scr) off.screen = { by: scr, t: 0, pop: id === 'pop' || g(scr.a, 'three') >= 74, side: H.z > 0 ? -1 : 1 };
    }
    if ((id === 'post' || id === 'elbow' || (off.bring && off.bring.how === 'post')) && tgt !== H) {
      tgt.spot = id === 'elbow' ? (tgt.z > 0 ? 'lelbow' : 'relbow') : (tgt.z > 0 ? 'lblock' : 'rblock');
      tgt.post = true;
    }
    if (id === 'cut' && tgt !== H && !tgt.big) off.cutter = tgt;   // v123 (motion too): motion is played around the arc
    if (id === 'floppy' && tgt !== H) tgt.spot = tgt.z > 0 ? 'lwing' : 'rwing';
    H.think = 0.2;
  };
  MP._offBall = function (T, p, dt) {
    var m = this, off = m.off, b = m.ball, H = b.holder, hx = T.s * HX;
    p.lookAt = H || { x: b.x, z: b.z };
    p.anchor = false; p.scr = false;
    if (b.st === 'shot') {     // crash the glass or get back
      // v26: whether he goes to the glass is his "crashes the glass" tendency (decided once per shot, then he commits)
      if (p.crashFor !== b.shot) { p.crashFor = b.shot; p.crashOn = p.tn ? m.R() < clamp((tv(p, 'crash') - 18) / 55 + (T.plan && T.plan.crash > 0.6 ? 0.2 : 0), 0.03, 0.97) : null; }
      var crash = p.crashOn != null ? p.crashOn : (p.big || trait(p.pl, 'hustle') > 62 || T.plan && T.plan.crash > 0.6 && p.i % 2);
      // v93 he picks his spot once, when the ball goes up, and goes there (it used to be a new spot sixty times a second)
      if (p.crashAt !== b.shot) { p.crashAt = b.shot; p.crashX = 1.4 + m.R() * 0.8; p.crashZ = (p.z > 0 ? 1 : -1) * (0.8 + m.R()); p.backX = lerp(p.x, -hx * 0.3, 0.6); p.backZ = p.z * 0.6; }
      if (crash && !p.isGuard) setT(p, hx - T.s * p.crashX, p.crashZ, 'run');
      else setT(p, p.backX, p.backZ, 'jog');
      return;
    }
    if (off.stage === 'advance' || off.stage === 'push') {
      var s0 = spotXY(T, p.spot);
      var push = off.stage === 'push';
      setT(p, push && !p.big ? s0.x + T.s * (p.spot.indexOf('corner') >= 0 ? 0 : 0.5) : s0.x, s0.z, push ? 'sprint' : (T.s * p.x < T.s * s0.x - 6 ? 'run' : 'jog'));
      return;
    }
    // screen for the handler
    var S = off.screen;
    if (S && S.by === p && H) {
      var hd = m._defOf(H);
      S.t += dt;
      if (!S.set) {
        var sx = hd.x + S.side * 0.0 - T.s * 0.1, sz = hd.z + S.side * 0.55;
        setT(p, sx, sz, 'run'); p.lookAt = hd;
        if (hyp(p.x - sx, p.z - sz) < 0.35 || S.t > 2.2) { S.set = true; S.t = 0; p.anchor = true; p.vx = p.vz = 0; }
      } else if (S.t < 1.6) {   // the screen: feet set wide, planted, arms in, he doesn't move
        p.anchor = true; p.scr = true; p.vx = p.vz = 0; setT(p, p.x, p.z, 'walk'); p.lookAt = hd;
      }
      else {                // roll or pop
        p.scr = false;
        var r = S.pop ? spotXY(T, H.z > 0 ? 'rslot' : 'lslot') : { x: hx - T.s * 1.6, z: S.side * 0.8 };
        setT(p, r.x, r.z, 'run'); p.lookAt = H;
        if (S.t > 3.2) { off.screen = null; }
      }
      return;
    }
    // a cut: when his man is ball-watching (or the play calls it), go backdoor
    var dfd = m._defOf(p);
    if (!p.cutT && p !== off.target && dist(dfd, p) > 2.4 && dHoop(p, hx) > 5 && m.R() < dt * 0.12 * tm(p, 'cut', 0.2, 2.4) * (1 + 0.7 * p.mind) && !p.big && m._insideFree(T, p)) p.cutT = 1.6;
    if (off.cutter === p && !p.cutT && off.t > 0.6) { p.cutT = 1.8; off.cutter = null; }
    if (p.cutT > 0) {
      p.cutT -= dt;
      setT(p, hx - T.s * 1.2, p.z > 0 ? 0.9 : -0.9, 'sprint');
      if (p.cutT <= 0) { p.cutT = 0; p.spot = p.spot; }
      return;
    }
    var s = spotXY(T, p.spot);
    // on a drive, shooters drift to open space and bigs slide along the baseline
    if (H && H.drive) { s.x = s.x; s.z += (s.z > 0 ? 0.6 : -0.6); }
    if (p.post && H) { var pd = m._defOf(p); p.lookAt = H; p.anchor = dist(p, pd) < 0.9; }
    setT(p, s.x, s.z, dist(p, s) > 3 ? 'run' : 'jog');
  };

  // the ball handler's read: shoot, drive, beat his man with a move, pass, or hold it and let the play develop
  MP._handler = function (T, D, H, dt, forced) {
    var m = this, off = m.off, hx = T.s * HX, d0 = m._defOf(H);
    H.lookAt = { x: hx, z: 0 }; H.faceLook = true;
    H.think -= dt;
    // v14: he is working on his man: HR.DribbleAI has the ball in its hands until it goes, rises, or gives it up
    if (H.ai) {
      if (forced || (m.shot < 2.8 && m.clock > m.shot) || m.time - H.ai.last > 0.3) m._aiEnd(H);
      else { m._aiTick(T, D, H, dt); return; }
    }
    // keep driving once he has started (finish, kick out or pull up)
    if (H.drive) { m._drive(T, D, H, dt); return; }
    // v11.6 (Shine: "when calling a pick and roll players don't know they should use it"): the handler waits for the
    // screen, sets his man up with a step the other way, then comes off the screener's outside shoulder and reads it
    var S = off.screen;
    if (S && S.by && S.by !== H && !S.used && !forced && m.shot > 5) {
      var sb = S.by;
      if (!S.set) {
        if (!S.setup) { S.setup = true; setT(H, H.x - T.s * 0.2, clamp(H.z - S.side * 0.7, -6.5, 6.5), 'walk'); }
        else if (!S.sized && dist(H, { x: H.tx, z: H.tz }) < 0.3 && S.t < 2) { S.sized = true; H.act = { type: 'sizeup', pose: 'sizeup', t: 0, T: 0.7 + m.R() * 0.5 }; return; }
        if (S.t < 3) return;
        S.used = true;
      } else {
        var px = sb.x + T.s * 0.55, pz = clamp(sb.z + S.side * 0.8, -6.8, 6.8);
        if (!S.rub) { S.rub = true; H.burst = 0.25; H.dribT = 1; }
        setT(H, px, pz, 'run');
        var past = T.s * (H.x - sb.x) > 0.15 || hyp(H.x - px, H.z - pz) < 0.5;
        if (!past && S.t < 1.8) return;
        S.used = true;
        m._pnrRead(T, D, H, S); return;
      }
    }
    if (H.think > 0 && !forced) {
      if (dist(H, { x: H.tx, z: H.tz }) < 0.2 && m.R() < dt * 0.35 && (!H.sized || m.time - H.sized.t > 4)) { H.act = { type: 'sizeup', pose: 'sizeup', t: 0, T: 0.6 + m.R() * 0.6 }; return; }
      if (dist(H, { x: H.tx, z: H.tz }) < 0.2 && m.R() < dt * 0.6) {   // jab and probe instead of standing still
        setT(H, H.x + (m.R() - 0.5) * 1.2, clamp(H.z + (m.R() - 0.5) * 1.4, -6.5, 6.5), 'walk');
      }
      return;
    }
    H.think = m.shot < 5 ? 0.15 : (0.45 + m.R() * 0.55) * (m.shot > 12 ? 1.35 : 1);
    if (m.shot < 2.8 && m.clock > m.shot) forced = true;   // the jumper now takes ~0.5s to get up: decide in time
    var sc = m.shot, thr = forced || sc < 3 ? 0 : sc < 7 ? 0.8 : sc < 13 ? 0.98 : sc < 17 ? 1.06 : 1.14;   // v120 (0.96, 1.05): there is more coming than there was, so early on they run it
    var me = m._shotEV(H, 0), mev = me.ev;
    // v11.8 (Shine: "passing the ball and chucking it up contested"): a hand in the face is a reason not to shoot, not just
    // a lower make chance. Early in the clock he wants it clean; late he'll live with some of a contest.
    // v26: how much a hand bothers his decision is his "contested shots" tendency (a tough-shot maker lives with more)
    if (!forced && me.d > 2.2) mev -= me.c * (me.three ? 0.55 : 0.4) * (sc > 8 ? 1 : 0.5) * tm(H, 'contested', 1.4, 0.5);
    if (!forced && me.d > 2.2 && me.c >= Math.min(0.6, TIGHT * tm(H, 'contested', 0.82, 1.3))) mev = -1;   // heavily contested: he doesn't take it. That simple.
    // v58 (Shine: "even if people have nasty three ball they still shouldn't shoot when contested or overall not open"):
    // a jumper is only a shot when he's open; the tendency to hunt threes only counts when the look is clean
    if (!forced && !m._jumperOK(H, me, me.d < 1.7 ? 'layup' : 'jumper')) mev = -1;
    var cP = m._cProj ? m._cProj(H, me) : me.c, open3 = me.three && cP < 0.1, wide = cP < 0.06;   // v58.1: open when the ball comes out, not just now
    // v26 shot diet: the threes he hunts, the mid-range he likes
    // (a slasher's three tendency counts for less: his first step is the weapon, the three is what the defence gives him)
    var sl0 = m._slashOf(H);
    if (me.three) mev += 0.07 * tk(H, 'shoot3') * (open3 ? 1 : 0.3) * (1 - 0.6 * sl0); else if (me.d > 2.6) mev += 0.07 * tk(H, 'shootMid') * (me.c < 0.16 ? 1 : 0.4);
    // given room by a man sagging off him: a shooter takes it
    if (me.three && wide && g(H.a, 'three') >= 75 && mev > -1) mev += (0.1 + 0.04 * Math.max(0, tk(H, 'shoot3'))) * (1 - 0.5 * sl0);
    if (me.three && wide && H.hold < 0.8 && g(H.a, 'three') >= 66 && mev > -1) mev += 0.14;   // v93 it came to him open with his feet set: that is the shot they were looking for
    // shot diet: a non-shooter doesn't hunt threes, the play's target looks for his own, a willing passer for others
    if (me.three) mev -= Math.max(0, 72 - g(H.a, 'three')) * 0.012;
    // v11.2 shot discipline (Shine): a good shooter doesn't just walk it up, pause and launch. A three off his own dribble,
    // before the play has run, needs to be a real look: wide open, or he's an elite pull-up shooter. Otherwise he works
    // for a better one (runs the action, uses the screen, attacks, swings it) and the catch-and-shoot comes from that.
    if (me.three && H.hold > 1.0 && !forced) {
      var pullUp = clamp((g(H.a, 'three') - 80) / 22 + (g(H.a, 'dribble') - 72) / 70, 0, 0.75);
      var early = off.t < 3.5 && sc > 11, selfUp = off.touches === 0;
      // even an elite pull-up shooter doesn't launch a contested one the moment he arrives
      var pen = 0.06 * (1 - pullUp) + (early ? 0.13 * (1 - pullUp * 0.4) : 0) + (selfUp ? 0.04 : 0) + me.c * (early ? 0.26 : 0.12);
      if (me.c < 0.08) pen *= early ? 0.6 : 0.35;         // nobody near him: that's a shot (still not on arrival)
      mev -= pen;
      // and whether he's in a pull-up mood this trip is decided once: most trips he runs the offence first
      if (early) {
        if (off.pull3 === undefined || off.pull3by !== H) { off.pull3by = H; off.pull3 = m.R() < (0.1 + pullUp * 0.3) * tm(H, 'pullup', 0.35, 1.9); }
        if (!off.pull3 && !(wide && g(H.a, 'three') >= 75)) mev = -1;   // v58 wide open is still a shot
      }
    }
    mev += (off.target === H ? 0.06 : -0.03) + DUE_SHOT * (H.due || 0);
    // drive: what he expects at the rim, given whether he's past his man and the lane is open
    var beaten = m._beaten(H, d0, hx), lane = m._driveLane(H, hx);
    var fin = Math.max(g(H.a, 'layup'), H.canDunk ? g(H.a, 'dunk') : 0), dh = dHoop(H, hx);
    // attack the closeout: his man flying at him is the easiest man to drive by
    var cx0 = d0 ? H.x - d0.x : 0, cz0 = d0 ? H.z - d0.z : 0, cl0 = hyp(cx0, cz0) || 1;
    var closing = d0 && cl0 < 4 && (d0.vx * cx0 + d0.vz * cz0) / cl0 > 2.6;
    if (closing && m.R() < 0.5) beaten = true;
    var sz = H.sized && m.time - H.sized.t < 5 && H.sized.vs === d0 ? H.sized.edge : 0;   // what his size-up told him
    var expC = (beaten ? 0.3 : 1.0) + (lane ? 0 : 0.45) + (d0 && d0.big ? 0.1 : 0) - Math.max(0, sz) * 0.01;
    var dev = 2 * clamp(0.56 + (fin - 60) * 0.0075, 0.3, 0.88) * (1 - 0.32 * Math.min(1.2, expC)) + 0.1 - (dh > 9 ? 0.08 : 0);
    if (H.big && dh > 6) dev -= 0.15;
    dev += 0.09 * tk(H, 'drive');                                               // v26: he likes going downhill (or doesn't)
    // v58 (Shine: "the quickest first step in the league ... should be trying to dribble and size up to get more space for a
    // better shot and to get to the rim"): a handle and a first step against the man in front of him, and who's at the rim
    var slash = m._slashOf(H), edgeM = m._edgeOn(H, d0), rimP = m._rimGuard(D, hx);
    dev += 0.12 * slash + 0.15 * edgeM - Math.max(0, rimP - fin) / 220;
    if (me.three) mev -= (open3 ? (wide ? 0.04 : 0.1) : 0.16) * slash + 0.08 * Math.max(0, edgeM);
    // v58.3 past his man with nobody in the lane: that's the rim. Take it until the lane closes
    var openLane = beaten && lane && dh > 1.6;
    if (openLane) dev += 0.35 + 0.15 * slash;
    // v140 the trip is drawn up for another star who hasn't had his part yet: he runs it before he looks for his own (an open
    // lane is still an open lane, and with the clock running down it's anybody's)
    var tg = off.target, wait = T.fed && tg && tg !== H && sc > 7 ? clamp(DUE_WAIT * ((tg.due || 0) - Math.max(0, H.due || 0)), 0, 0.4) : 0;
    if (wait > 0) { mev -= wait * (wide ? 0.5 : 1); if (!openLane) dev -= wait; }
    // best pass
    var bp = m._bestPass(T, H), best = bp.p, bev = bp.ev;
    var passer = (g(H.a, 'pass') - 60) / 100 + clamp((trait(H.pl, 'compassion') - 55) / 200, -0.1, 0.15);
    bev += passer * 0.15 + 0.1 * tk(H, 'share');
    var nz = function () { return (m.R() - 0.5) * 0.14 * (1 - 0.6 * H.mind); };   // v107: how often he misreads what is there is his IQ
    // v58 work his man: a handle sizes him up for a better shot or a way to the rim (more against a weak defender)
    var wv = !lane && !beaten && !H.post && m._aiCtl(H) && m._aiMay(H) && slash > 0.15 ? 0.78 + 0.32 * slash + 0.22 * edgeM + 0.08 * tk(H, 'iso') + (sc > 10 ? 0.05 : -0.1) - wait : -1;
    var opts = [['shoot', mev + nz()], ['drive', lane || beaten ? dev + nz() : -1], ['pass', best ? bev + nz() : -1], ['work', wv > 0 ? wv + nz() : -1]];
    opts.sort(function (a, b) { return b[1] - a[1]; });
    var pick = opts[0];
    if (forced) { if (best && bev > mev + 0.2 && m.shot > 2.0) m._passTo(H, best, 'pass'); else m._shoot(H, me); return; }
    if (pick[1] >= thr) {
      if (pick[0] === 'shoot') { H.src = H.hold > 1.0 ? 'offdrib' : 'catch'; m._shoot(H, me); return; }
      if (pick[0] === 'drive') {
        // v14 (Shine): a man already beaten (or flying out at him) is attacked now. A man still in front of him has to be
        // worked first: that is a spell with the ball, played his way (HR.DribbleAI)
        if (H.post || !m._aiCtl(H)) { m._startDrive(T, H); return; }
        // (v15, Shine: "they should start it up with a size up usually": only a man who is really gone, down, or flying
        // out at him is attacked on the spot; a man who is merely shaded off the line gets sized up first)
        var gone = !d0 || d0.stun > 0 || closing || dHoop(d0, hx) > dh - 0.2;
        if (beaten && (gone || openLane || m.R() < 0.3 || !m._aiMay(H))) { m._aiStart(H, true); return; }
        if (m._aiMay(H)) { m._aiStart(H, false); return; }
      }
      if (pick[0] === 'pass') { m._passTo(H, best, 'pass'); return; }
      if (pick[0] === 'work') { m._aiStart(H, false); return; }
    }
    // v11.10 (Shine): the play's dead (it's run its course and nobody's open): react by role
    // v15.2 (Shine: "when a play fails and a loop's about to begin instead they run a different play... or get the bucket
    // themself with an iso or a quick call of a screen, or passing it to the engine or a playmaker"): the same reaction
    // fires the moment the only thing he likes is giving it back to the man he just swapped it with, or when the
    // engine has been handed a dead play to sort out
    var loopy = (bp.loop || off.fix === H) && sc > 6 && (off.resets || 0) < 3;
    if ((loopy || (off.t > 4.6 && sc > 8 && (off.resets || 0) < 2)) && !(off.attack === H)) { if (m._deadPlay(T, H, best, bev, thr, loopy)) return; }
    // tight defender in front: try to beat him with a move
    if (d0 && dist(H, d0) < 1.9 && !beaten && (off.iso || off.attack === H || off.target === H || sz > 10 || m.R() < 0.35)) {
      var tryP = 0.25 + (g(H.a, 'dribble') - 60) / 90 + (off.iso || off.attack === H ? 0.3 : 0) + sz / 60 + 0.22 * tk(H, 'iso');
      if (m.R() < tryP) { if (!m._aiCtl(H)) { m._move3(H, null); return; } if (m._aiMay(H)) { m._aiStart(H, false); return; } }
    }
    // a decent drive when nothing else is there: put it on the floor and see what the defence does
    if (lane && dev > thr - 0.18 && m.R() < 0.4 * tm(H, 'drive', 0.5, 1.6)) { if (!m._aiCtl(H) || H.post) { m._startDrive(T, H); return; } if (m._aiMay(H)) { m._aiStart(H, false); return; } }
    // nothing there: swing it so the ball keeps moving
    // (v15.1: not back and forth between the same two men: after a couple of swaps the ball goes somewhere else or he keeps it)
    var swapped = function (p) { var k = H.id < p.id ? H.id + '|' + p.id : p.id + '|' + H.id; return off.px ? off.px[k] || 0 : 0; };
    if (H.hold > 2.4 && best && swapped(best) < 3 && m.R() < 0.6 * tm(H, 'share', 0.7, 1.3)) { m._passTo(H, best, 'pass'); return; }
    if (H.hold > 1.5 && m.R() < 0.4 && !(m._isoLead && m._isoLead(H))) { var o = T.p.filter(function (p) { return p !== H && !p.act && m._laneClear(H, p) && dist(H, p) < 9 && swapped(p) < 2 && !(p === H.from && m.time - H.fromT < 5); }); if (o.length) { m._passTo(H, o[Math.floor(m.R() * o.length)], 'pass'); return; } }
  };
  // v93 how far the nearest defender will be from him when a pass from H gets there
  MP._roomAt = function (p, H) {
    var r = 9, t = dist(p, H) / (14 * this._zip(H)) + 0.1, D = this._opp(p).p, i;
    for (i = 0; i < D.length; i++) { var o = D[i]; if (o.stun > 0) continue; r = Math.min(r, hyp(o.x + clamp(o.vx, -3, 3) * 0.2 - p.x, o.z + clamp(o.vz, -3, 3) * 0.2 - p.z) - (this._manOf(o) === p ? t * 2.4 : t * 1.2)); }
    return r;
  };
  // v93 drive and kick: the help has come to him, so somebody is alone out there. A computer driver looks once
  MP._kickOut = function (T, D, H) {
    var m = this, hx = T.s * HX, dr = H.drive, dh = dHoop(H, hx), d0 = m._defOf(H);
    if (!dr || dr.t < 0.35 || dh > 6.5 || (dr.mode && dr.mode !== 'full') || (H.isMe && !m.autoMe)) return false;
    var n = 0; D.p.forEach(function (d) { if (d.stun <= 0 && dHoop(d, hx) < dh + 0.3 && dist(d, H) < 2.3) n += d === d0 ? 0.5 : 1; });
    if (n < 1 || (dr.kickN || 0) >= n || !m._sawHelp(H, dr) || !m._drvRead(H).by) return false;
    dr.kickN = n;
    var best = null, bw = 0;
    T.p.forEach(function (q) {
      if (!m._giveOk(T, H, q)) return;
      var e = m._shotEV(q, 0.25); if (!e.three || g(q.a, 'three') < 64) return;
      var w = (m._roomAt(q, H) - 1.6) * (0.5 + (g(q.a, 'three') - 64) / 40);
      if (w > bw) { bw = w; best = q; }
    });
    if (!best) return false;
    if (m.R() > clamp(0.25 + (g(H.a, 'pass') - 55) / 80 + bw * 0.12 + (n - 1) * 0.15, 0.1, 0.9) * tm(H, 'finish', 1.4, 0.4) * tm(H, 'share', 0.8, 1.25)) return false;
    H.drive = null; m._passTo(H, best, 'kick'); return true;
  };
  MP._bestPass = function (T, H) {
    var m = this, off = m.off, best = null, bev = -1, raw = null, rev = -1;
    T.p.forEach(function (p) {
      if (p === H || p.act) return;
      if (!m._laneClear(H, p)) return;
      var pe = m._shotEV(p, 0.25), e = pe.ev * 0.9 - (pe.three ? Math.max(0, 72 - g(p.a, 'three')) * 0.012 : 0) +
        (p === off.target && off.touches < 2 ? 0.12 : 0) + DUE_PASS * (p.due || 0) * (p === off.target ? 2.2 : 1) + (p.cutT > 0 ? 0.12 : 0) + (p.isMe && m.user.call > 0 ? 0.25 : 0) + (p.ask && (p.ask.yes || m._yours(H)) ? 0.06 + 0.16 * p.ask.w : 0) +
        (off.rollTo === p && m.time < off.rollUntil && !(m._beaten(H, m._defOf(H), T.s * HX) && m._driveLane(H, T.s * HX)) ? 0.22 : 0);
      if (p.post) e = Math.max(e, (p.sealT ? 1.1 : 0.95) + (g(p.a, 'inside') - 70) / 100);   // v123 he only holds it a moment: now is when to give it to him
      if (pe.three && pe.c < 0.1 && g(p.a, 'three') >= 74) e += 0.1 + (pe.c < 0.05 ? 0.06 : 0);   // v58 the open shooter gets it
      // v93 open is how much room he will have when it gets there, not that nobody is touching him now: the man with the most
      // floor around him gets the swing, the skip or the kick, and he has time to shoot it
      if (pe.three && g(p.a, 'three') >= 66) e += clamp((m._roomAt(p, H) - 1.9) * 0.16, 0, 0.3) * clamp((g(p.a, 'three') - 56) / 24, 0.3, 1.1);
      // v15.1 (Shine): the man who just passed it looks open because his defender relaxed the moment he gave it up. That
      // isn't an open shot, it's the same look they just turned down: straight back is worth less, and less again each
      // time these two swap it. (Not you when you call for it.)
      var e0 = e, sw = 0;
      if (!(p.isMe && m.user.call > 0)) {
        var pk = H.id < p.id ? H.id + '|' + p.id : p.id + '|' + H.id, nx = off.px ? off.px[pk] || 0 : 0;
        if (nx >= 2) { e -= 0.18 * (nx - 1) + (p === H.from && m.time - H.fromT < 5 ? 0.06 : 0); sw = nx; }
      }
      if (e0 > rev) { rev = e0; raw = sw ? p : null; }
      if (e > bev) { bev = e; best = p; }
    });
    // loop: the look he likes best is the man he has already swapped it with (the start of going back and forth)
    return { p: best, ev: bev, loop: !!raw };
  };
  // v11.6 coming off the screen: turn the corner if his man is caught or the lane is there, pull up in the space it made,
  // or (the big helped) hit the roll man / the popper
  MP._pnrRead = function (T, D, H, S) {
    var m = this, hx = T.s * HX, d0 = m._defOf(H), off = m.off;
    var caught = d0 && (d0.hung > 0 || m._beaten(H, d0, hx)), lane = m._driveLane(H, hx), me = m._shotEV(H, 0);
    off.rollTo = S.by; off.rollUntil = m.time + 2.6;
    // v58.3 (Shine: "when players are driving and have an open lane to the basket they should take it until they don't
    // have that lane anymore"): his man caught on the screen and nobody in the lane is a layup, not a pass to the popper.
    // The roll/pop pass is for when the help comes (the kick-out in _drive) or the lane was never there.
    if ((caught || lane) && m.R() < (caught && lane ? 0.95 : caught ? 0.75 : 0.55 + 0.3 * m._slashOf(H))) { m._startDrive(T, H); H.drive.pnr = S.by; return; }
    if (caught && lane) off.rollUntil = m.time;   // (and he didn't go: he still isn't looking to dump it off)
    var shooter = me.three ? g(H.a, 'three') >= 78 : g(H.a, 'mid') >= 66;
    if (shooter && me.c < 0.35 && m.R() < 0.6) { H.src = 'pullup'; m._shoot(H, me, me.three ? undefined : 'jumper'); return; }
    H.think = clamp(0.25 - 0.2 * H.mind, 0.05, 0.45);   // read it next: the pass to the roller is weighted up for a moment
  };
  // v11.10 the play failed. A role player swings it to the engine; a scorer/star (or a big handle) makes something happen
  // himself; the engine/creator calls a new set off his role and the matchups. Returns true if he did something.
  MP._deadPlay = function (T, H, best, bev, thr, loopy) {
    var m = this, off = m.off, C = m.coach, plan = T.plan, role = plan && plan.roles ? plan.roles[H.id] : null, eng = off.engine;
    var fixing = off.fix === H; off.fix = null;
    var maker = role === 'star' || role === 'costar' || role === 'scorer' || role === 'slasher' || g(H.a, 'dribble') >= 80 || (tv(H, 'iso') >= 72 && g(H.a, 'dribble') >= 70);   // v26: a player who loves the iso
    var runner = H === eng || role === 'creator' || (plan && plan.info && plan.info[H.id] && /playmaker|playshooter/.test(plan.info[H.id].ty && plan.info[H.id].ty.type || ''));
    off.resets = (off.resets || 0) + 1;
    // a role player gives it to the engine, or to the best playmaker he can reach; whoever gets it sorts the play out (off.fix)
    if (!runner && !maker && !fixing) {
      var pm = eng && eng !== H && !eng.act && m._laneClear(H, eng) && dist(H, eng) < 12 ? eng : null;
      if (!pm) {
        var pv = -1;
        T.p.forEach(function (q) {
          if (q === H || q.act || !m._laneClear(H, q) || dist(H, q) > 12) return;
          var qr = plan && plan.roles ? plan.roles[q.id] : null, v = g(q.a, 'pass') * 0.5 + g(q.a, 'dribble') * 0.5 + (qr === 'creator' || qr === 'star' ? 12 : qr === 'costar' ? 6 : 0);
          if (v > pv && v >= 70) { pv = v; pm = q; }
        });
      }
      if (pm) {
        if (m.R() < 0.3) m._feed('Nothing there — ' + (H.isMe ? 'you get' : H.name + ' gets') + ' it back to ' + (pm.isMe ? 'you' : pm.name) + '.', T.t);
        off.t = 2.6; off.fix = pm.isMe && !m.autoMe ? null : pm;   // he gets a beat, then it is on him to run something
        m._ev('deadplay', { team: T.t, how: 'engine', loop: !!loopy }); m._passTo(H, pm, 'pass'); return true;
      }
    }
    // a quick screen: a big comes up for him and he uses it (a scorer or the engine with a bad matchup to shake)
    if ((maker || runner) && m.shot > 9 && !off.screen && off.call !== 'pnr' && m.R() < (loopy ? 0.34 : 0.2) * tm(H, 'iso', 1.6, 0.6)) {
      var bigs = T.p.filter(function (q) { return q !== H && q.big && !q.act && !q.post; }).sort(function (a, b) { return dist(a, H) - dist(b, H); });
      if (bigs.length) {
        off.call = 'pnr'; off.callName = 'Quick Screen'; off.iso = false; off.attack = null; off.cutter = null; off.target = H;
        off.screen = { by: bigs[0], t: 0, pop: g(bigs[0].a, 'three') >= 74, side: H.z > 0 ? -1 : 1 }; off.t = 0;
        m._ev('call', { team: T.t, name: off.callName, who: H.name }); m._ev('deadplay', { team: T.t, how: 'screen', loop: !!loopy });
        if (m.R() < 0.5) m._feed((H.isMe ? 'You wave' : H.name + ' waves') + ' ' + bigs[0].name + ' up for a quick screen.', T.t);
        return true;
      }
    }
    // (v62: the iso is for a man who can create: a handle and a shot off the bounce)
    if ((!m._canIso || m._canIso(H) || (H.isMe && !m.autoMe)) && ((maker && !runner && m.R() < 0.55 + 0.45 * tm(H, 'iso', 0.2, 1)) || (maker && m.R() < 0.5 * tm(H, 'iso', 0.25, 1.75)) || m.shot < 12)) {
      off.attack = H; off.target = H; m._ev('deadplay', { team: T.t, how: 'iso', loop: !!loopy });
      if (m.R() < 0.5) m._feed((H.isMe ? 'You wave' : H.name + ' waves') + ' it out and goes to work.', T.t);
      H.act = { type: 'sizeup', pose: 'sizeup', t: 0, T: 0.6 + m.R() * 0.5 };
      return true;
    }
    // run something new: his call, built on who he is and who's out there
    var tgt = m._pickTarget(T), call = null, floor = T.p.map(function (p) { return p.pl; });
    try { if (C && plan) call = C.call(plan, tgt.pl, { R: m.R, floor: floor, clutch: m._clutch() }); } catch (e) { call = null; }
    if (!call || call.id === off.call) { var alt = [['pnr', 'Pick & Roll'], ['dho', 'Hand-Off'], ['kick', 'Drive & Kick'], ['motion', 'Motion']].filter(function (c) { return c[0] !== off.call; }); var c0 = alt[Math.floor(m.R() * alt.length)]; call = { id: c0[0], name: c0[1] }; }
    off.call = call.id; off.callName = call.name; off.target = tgt; off.screen = null; off.cutter = null; off.iso = false; off.attack = null;
    off.stage = 'set'; off.t = 0;
    T.p.forEach(function (p) { p.post = false; });
    H.act = { type: 'signal', pose: 'signal', t: 0, T: 1.0 };
    m._ev('call', { team: T.t, name: off.callName, who: H.name }); m._ev('deadplay', { team: T.t, how: 'newset', loop: !!loopy });
    m._feed((H.isMe ? 'You call' : H.name + ' calls') + ' a new set: ' + off.callName + '.', T.t);
    return true;
  };
  // v11.9 the size-up is a read: handle and quickness against his man's feet and size. A real edge and he goes at him.
  MP._sizeRead = function (p) {
    var m = this, d = m._defOf(p); if (!d) return;
    var edge = (g(p.a, 'dribble') - g(d.a, 'perD')) * 0.8 - 8 + (p.top - d.top) * 6 + (d.big && !p.big ? 8 : 0) + (d.line && d.line.pf >= 4 ? 5 : 0);
    p.sized = { edge: clamp(Math.round(edge), -20, 30), t: m.time, vs: d };
    if (edge > 16 && m.time - (p.sizeFeed || -99) > 90 && m.R() < 0.5 && (p.sizeFeed = m.time)) m._feed((p.isMe ? 'You size up ' : p.name + ' sizes up ') + d.name + (d.big && !p.big ? ': a big on an island.' : ' and likes what he sees.'), p.team);
  };
  MP._beaten = function (H, d, hx) {
    if (!d) return true;
    var hd = dHoop(H, hx), dd = dHoop(d, hx);
    if (dd > hd - 0.2) return true;                  // he's level or behind
    var ux = (hx - H.x) / hd, uz = -H.z / hd, rx = d.x - H.x, rz = d.z - H.z, lat = Math.abs(rx * uz - rz * ux);
    return lat > 1.0 || d.stun > 0;
  };
  MP._driveLane = function (H, hx) {
    var m = this, ok = true, d0 = m._defOf(H);
    m._opp(H).p.forEach(function (d) {
      if (d === d0) return;
      var t = segT(d.x, d.z, H.x, H.z, hx - (hx > 0 ? 0.8 : -0.8), 0);
      if (t.d < 0.9 && t.t > 0.15) ok = false;
    });
    return ok;
  };
  function segT(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
    return { t: t, d: hyp(px - ax - dx * t, pz - az - dz * t) };
  }
  MP._laneClear = function (a, b) {
    var ok = true, m = this;
    m._opp(a).p.forEach(function (d) { var t = segT(d.x, d.z, a.x, a.z, b.x, b.z); if (t.d < 0.75 && t.t > 0.12 && t.t < 0.9) ok = false; });
    return ok;
  };
  MP._startDrive = function (T, H) {
    H.drive = { t: 0 }; H.burst = 0.3; H.dribT = 1;
    var hx = T.s * HX; setT(H, hx - T.s * 0.9, H.z * 0.3, 'sprint');
  };
  // v61.4 (Shine: "this is just a realistic revamp"): a guard who can dunk still lays most half-court drives in; the
  // shorter he is, the more he needs the bounce and a head of steam to go up. 6'8" and up: unchanged
  MP._guardDunk = function (H, want) {
    var h = H.hIn || 78; if (h >= 80) return want;
    var gd = clamp((g(H.a, 'dunk') - 60) / 35, 0, 1) * clamp(0.2 + (h - 74) * 0.1, 0.2, 1) + clamp((hyp(H.vx, H.vz) - 5) / 10, 0, 0.12);
    return Math.min(want, gd);
  };
  function hk171(H) { return clamp((g(H.a, 'dribble') - 50) / 45, 0, 1); }
  MP._drive = function (T, D, H, dt) {
    var m = this, hx = T.s * HX, dr = H.drive; dr.t += dt;
    var dh = dHoop(H, hx), ux = (hx - H.x) / (dh || 1), uz = -H.z / (dh || 1), d0 = m._defOf(H), hsp = hyp(H.vx, H.vz);
    if (dr.ai) {      // v14: it started in the circle. The handle is still his body through the first step
      if (H.hd && !H.hd.user) { H.hd.last = m.time; H.hdl = m._hdlOut(H, dt); }
      if (dr.t < 0.26) { setT(H, clamp(H.x + dr.dir[0] * 3, -BASE + 0.4, BASE - 0.4), clamp(H.z + dr.dir[1] * 3, -SIDE + 0.4, SIDE - 0.4), 'sprint'); return; }
      if (hsp > 1.2) dr.dir = turnTo(dr.dir, [H.vx / hsp, H.vz / hsp], 6 * dt);
      if (!dr.judged && dr.t > 0.7) { dr.judged = true; if (d0 && d0.stun <= 0 && dHoop(d0, hx) > dh + 0.1) m._defCredit(d0, 'beat', H); }
      // v15 a probe: the combo carries on after it. He attacks to move his man, then pulls it back out (into his handle,
      // or with a snatch-back). If the man is simply beaten it stops being a probe: he takes the drive.
      if (dr.mode && dr.mode !== 'full') {
        var qx = d0 ? d0.x - H.x : 0, qz = d0 ? d0.z - H.z : 0, qf = qx * ux + qz * uz, ql = Math.abs(qx * uz - qz * ux);
        var beat = !d0 || d0.stun > 0 || qf < 0.1 || (d0.biteRec > 0 && qf < 0.7 && ql > 0.45);
        if ((beat && dr.t > 0.3) || dh < 3.3 || m.shot < 6) dr.mode = 'full';
        else if (dr.t > dr.tp || (dr.t > 0.25 && d0 && qf > 0 && qf < 1.15 && ql < 0.6)) {      // time to come back out, or his man has got in front of it
          if (dr.mode === 'snatch') { m._aiHop(H, [0, -1], 'snatch', dr.then); return; }
          H.drive = null; H.vx *= 0.5; H.vz *= 0.5;
          if (!m._aiResume(H, 'stop')) H.think = 0.25;
          return;
        }
      }
      // the drive was for his spot, not the rim (a mid-range shot creator): he rises when he has the room, or snatches
      // it back off a man who is still going backwards
      if (dr.end === 'mid' && dr.t > 0.42 && dh < 6.0 && dh > 2.9) {
        var pe = m._shotEV(H, 0), P0 = m._dribP(H);
        var bt = d0 && hk171(H) > 0.3 && (d0.x - H.x) * ux + (d0.z - H.z) * uz < 0.15 && m._driveLane(H, hx);   // v171 he has gone by him and there is nobody else: that is a layup, not a runner
        if (!pe.three && !bt) {
          // (a real shot-maker lives with a hand nearer to him than most would)
          if (pe.c < 0.2 + 0.14 * clamp((P0.pullMid - 0.5) / 0.45, 0, 1) && dh < 5.5) { H.drive = null; H.src = 'pullup'; m._shoot(H, pe, 'jumper'); return; }
          var back = d0 ? d0.vx * ux + d0.vz * uz : 0;
          if (d0 && !dr.snb && pe.c >= 0.2 && dh < 5.2 && back > 1.6 && dist(d0, H) < 1.7 && P0.step > 0.4) { dr.snb = true; if (m.R() < 0.75) { m._aiHop(H, [0, -1], 'snatch', 'mid'); return; } }
        }
      }
    }
    // v26 (Shine: "drive and hesi"): his man is chasing on his hip, so he slams on the brakes. A man who reads it stays
    // with him; one who doesn't runs past the spot or stands up, and the driver goes again
    if (dr.hgo && m.time >= dr.hgo) { dr.hgo = 0; H.burst = 0.42; dr.t = Math.min(dr.t, 0.6); }
    if (dr.ai && (!dr.mode || dr.mode === 'full') && !dr.hz && d0 && d0.stun <= 0 && dr.t > 0.35 && dh > 3.8 && dh < 8.5 && hsp > 3.2 && m._aiCtl(H)) {
      var hqx = d0.x - H.x, hqz = d0.z - H.z, hqf = hqx * ux + hqz * uz, hql = Math.abs(hqx * uz - hqz * ux), dsp0 = d0.vx * ux + d0.vz * uz;
      if (hqf > -0.9 && hqf < 0.5 && hql < 1.4 && dsp0 > 2.4 && m.R() < dt * 3.2 * Math.pow(tv(H, 'driveHesi') / 55, 1.6)) { m._driveHesi(T, H, d0, dr); return; }
    }
    // a defender square in front: go around him (whichever side he isn't), or run into him
    var wall = null, wd = 9;
    D.p.forEach(function (d) {
      var rx = d.x - H.x, rz = d.z - H.z, fw = rx * ux + rz * uz, lat = rx * uz - rz * ux;
      if (fw > 0 && fw < 1.6 && Math.abs(lat) < 0.75 && d.stun <= 0 && fw < wd) { wd = fw; wall = { d: d, lat: lat }; }
    });
    if (wall) {
      var sd = wall.lat > 0 ? -1 : 1, aim = dr.atkHelp && wall.d === dr.atkHelp ? 0.25 : 1.3;
      setT(H, H.x + ux * 1.6 + uz * sd * aim, clamp(H.z + uz * 1.6 - ux * sd * aim, -6.8, 6.8), 'sprint');
      // v14: a man on his hip, or still sorting his feet out after a fake, is not a wall: the driver brushes past him.
      // To stop a drive the defender has to have got his body in front of it.
      var inWay = Math.abs(wall.lat) < 0.5 && !(wall.d.biteRec > 0);
      if (dr.ai && H.seqB && (!dr.mode || dr.mode === 'full') && wall.d === d0 && inWay && !dr.hit && wd < 1.35 && wd > 0.5 && dh > 2.8 && dr.t > 0.3 && !(dr.cutT && m.time - dr.cutT < 0.6)) {
        dr.cutT = m.time;
        var CP = H.seqB.P, lv = H.vx * uz - H.vz * ux, cs = Math.abs(lv) > 0.5 ? (lv > 0 ? -1 : 1) : sd, over = clamp((hyp(d0.vx, d0.vz) - 1.5) / 2.5, 0, 1);
        // v26 (Shine: "a pure slasher can still tell he should cross over if his defender over commits"): his tendency sets
        // how often he crosses back; a man who has badly over-committed gets crossed by anyone who can dribble
        var pX = CP.counter * (0.45 + 0.4 * over);
        if (over > 0.55 && CP.t.hnd > 0.2) pX = Math.max(pX, 0.22 + 0.55 * (over - 0.55) + 0.2 * CP.t.hnd);
        if (dr.xc < (CP.t.hnd > 0.6 ? 2 : 1) && m.R() < pX) { m._aiCounter(T, H, d0, cs, over); return; }
        // no room to go back across: a good handle doesn't run into him, he snatches it back and goes to work again
        var SBq = H.seqB;
        if (CP.t.hnd > 0.4 && m.shot > 7 && SBq.n < CP.chain && SBq.drives <= CP.maxDrives && dh > 3.4 && m.R() < (0.2 + 0.5 * CP.t.hnd) * tm(H, 'driveSnatch', 0.3, 1.6)) { m._aiHop(H, [0, -1], 'snatch', dr.end === 'mid' ? 'mid' : null); return; }
      }
      if (wd < 0.68 && !dr.hit && !inWay && dr.brush !== wall.d) {
        dr.brush = wall.d; H.vx *= 0.86; H.vz *= 0.86;
        // quick hands get a swipe at it as he goes by (never you: that's your STEAL button)
        if (!(wall.d.isMe && !m.autoMe) && wall.d.stun <= 0 && m.R() < (0.012 + 0.07 * m._guard(wall.d).st) * clamp(1.3 - (g(H.a, 'dribble') - 50) / 60, 0.5, 1.3) * tm(wall.d, 'steal', 0.5, 1.4)) { m._steal(wall.d, H); return; }
      }
      if (wd < 0.68 && !dr.hit && inWay) {                 // contact
        dr.hit = true;
        var sp = hyp(wall.d.vx, wall.d.vz);
        var WG = m._guard(wall.d);
        if (m._through(H, wall.d, hyp(H.vx, H.vz) > 0.5 ? unit2(H.vx, H.vz) : [ux, uz], hyp(H.vx, H.vz))) { dr.brush = wall.d; return; }   // v90 through him: the drive goes on
        var sEdge = clamp(((H.str || 60) - (wall.d.str || 60)) / 100 - (dh < 5.5 ? WG.id * 0.12 : 0), -0.25, 0.3);   // v11.11 a strong driver bumps through; v14 an interior defender holds his ground in the paint
        H.vx *= 0.35 + sEdge; H.vz *= 0.35 + sEdge;
        if (sp < 1.0 && m.R() < 0.03) { m._offFoul(H, wall.d); return; }          // he was set: charge
        if (sp >= 1.4 && m.R() < 0.14) { m._foul(wall.d, H, m.fouls[wall.d.team] >= 4 ? 2 : 0); return; }   // still moving: blocking foul
        if (m.R() < (0.06 + Math.max(0, 70 - g(H.a, 'dribble')) * 0.002) * (1 - sEdge) * (0.6 + 1.3 * WG.st) * (wall.d === d0 ? 1 : 1 - 0.5 * H.mind)) { m._steal(wall.d, H); return; }   // stripped in traffic (quick hands do it more)
        // v61 he was going at the help on purpose: up through him from here
        if (dr.atkHelp === wall.d && dh < 3.8 && m.ball.holder === H) {
          var yam2 = H.canDunk && g(H.a, 'dunk') >= 58 && dh < 3.1 && m._guardDunk(H, (g(H.a, 'dunk') - 45) / 50 + 0.25 * tk(H, 'poster')) > m.R();
          H.drive = null; H.src = 'drive'; m._shoot(H, m._shotEV(H, 0, yam2 ? 'dunk' : 'layup'), yam2 ? 'dunk' : 'layup'); return;
        }
        // cut off: pull up, back it out, or keep attacking
        var pu = m._shotEV(H, 0), r = m.R();
        if (dh > 2.4 && !pu.three && (pu.c < TIGHT || m.shot < 4) && r < (pu.ev > 0.7 ? 0.55 : 0.2) * tm(H, 'pullup', 0.6, 1.35)) { H.drive = null; H.src = 'pullup'; m._shoot(H, pu, 'jumper'); return; }
        // does the cut-off hold? That is the defender's positioning: P DEF out on the floor, I DEF in the paint
        if (r < 0.56 + 0.3 * Math.max(0, dh < 5 ? WG.id : WG.pd) - sEdge) { H.drive = null; if (dr.ai && m._aiResume(H, 'cut')) return; m._defCredit(wall.d, 'stop', H); setT(H, H.x - ux * 2.4, H.z - uz * 2.4, 'run'); H.think = 0.5 + m.R() * 0.4; H.aiCool = m.time + 1.6; H.seqB = null; return; }
      }
    } else setT(H, hx - T.s * 0.9, H.z * 0.35, 'sprint');
    // a help defender steps in front: kick it out to his man, or finish through him
    var help = null;
    // v58.3 (Shine: "the guard barely takes the screen and is already chucking it to the center"): help is help when it
    // has actually stepped into his path ahead of him, close enough to stop him. A big hanging around the screen or
    // waiting deep in the paint 4 m away isn't that yet: keep attacking until the lane really closes
    var dhH = dHoop(H, hx);
    D.p.forEach(function (d) { if (d === m._defOf(H)) return; var t = segT(d.x, d.z, H.x, H.z, hx, 0), dd = dist(d, H); if (t.d < 0.9 && t.t > 0.05 && dd < (dhH < 3.2 ? 2.0 : 1.7) && dHoop(d, hx) < dhH) help = d; });
    // v61 (Shine: "the offensive player should know to dump it to the guy the big rotated off of, or try to yam it on the
    // rotating big or lay on them"): the moment the help commits, a computer driver reads it once. Dump it to the man the
    // help left (a good passer sees it more, and more when that man is open near the rim), go right at the help and finish
    // through him (a strong finisher and a posterizer more), or play on as before (kick, pull up, reset)
    if (help && !m._sawHelp(H, dr, help)) help = dr.atkHelp === help ? help : null;   // v116 he has not noticed him yet (Basketball IQ): he drives on into it
    if (help && !dr.hread && dr.t > 0.25 && !(H.isMe && !m.autoMe) && m.ball.holder === H) {
      dr.hread = help;
      var hm = m._manOf(help), wD = 0, wA = 0, wK = 1.3;
      if (hm && m._giveOk(T, H, hm)) {
        var od = 9; D.p.forEach(function (q) { if (q !== help) od = Math.min(od, dist(q, hm)); });
        var mdh = dHoop(hm, hx), opn = clamp((od - 0.9) / 1.5, 0, 1) * (mdh < 3.2 ? 1.25 : mdh < 5.5 ? 0.85 : 0.45);
        wD = opn * clamp(0.4 + (g(H.a, 'pass') - 60) / 40, 0.1, 1.2) * tm(H, 'share', 0.75, 1.35) * tm(H, 'finish', 1.5, 0.45) * (hm.big ? 1.15 : 1);
      }
      var rimR = Math.max(g(H.a, 'layup'), H.canDunk ? g(H.a, 'dunk') : 0);
      wA = (dhH < 4.2 ? 1 : 0.55) * clamp(0.3 + (rimR - 62) / 45 + ((H.str || 60) - (help.str || 60)) / 120, 0.05, 1.1) * tm(H, 'finish', 0.45, 1.7) * (H.canDunk ? tm(H, 'poster', 0.75, 1.45) : 1);
      var xr = m.R() * (wD + wA + wK);
      if (xr < wD) { H.drive = null; hm.dumpT = m.time; m._passTo(H, hm, 'kick'); m._tagDump(D, hm, help, d0); m._ev('dump', { who: H.name, to: hm.name, by: help.name, team: H.team }); return; }
      if (xr < wD + wA) dr.atkHelp = help;
    }
    if (dr.atkHelp && help === dr.atkHelp && dhH < (H.canDunk ? 3.1 : 2.8) && m.ball.holder === H && !H.act) {   // up through him
      H.drive = null; H.src = 'drive';
      var yam = H.canDunk && g(H.a, 'dunk') >= 58 && m._guardDunk(H, (g(H.a, 'dunk') - 45) / 50 + 0.25 * tk(H, 'poster') + 0.15 * tk(H, 'dunk') + clamp((hyp(H.vx, H.vz) - 4) / 10, 0, 0.18)) > m.R();
      m._shoot(H, m._shotEV(H, 0, yam ? 'dunk' : 'layup'), yam ? 'dunk' : 'layup');
      return;
    }
    if (help && !dr.atkHelp && dr.t > 0.3 && m.R() < dt * (1.6 + g(H.a, 'pass') / 45) * (dr.pnr && m._defOf(dr.pnr) === help ? 1.4 : 1)) {
      var open = m._manOf(help);
      // v26 (Shine: drive and kick-out if not open <-> drive and take the contested finish): his "when help comes" slider
      if (open && m._giveOk(T, H, open) && m.R() < (0.35 + (g(H.a, 'pass') - 50) / 100 + (open === dr.pnr ? 0.2 : 0)) * tm(H, 'finish', 1.65, 0.3) * tm(H, 'share', 0.85, 1.2)) { H.drive = null; m._passTo(H, open, 'kick'); return; }
    }
    if (dh < (H.canDunk && g(H.a, 'dunk') >= 60 ? 2.65 : 2.35) && T.s * (H.x - hx) < 0.3) {   // v90.3 not from behind the backboard: he comes back round to the front first
      H.drive = null;
      // v11.8 a big standing right there at the rim: dump it off / kick it to whoever's open instead of forcing it
      var fe = m._shotEV(H, 0);
      if (fe.c >= 0.75 && m.shot > 3 && !dr.atkHelp && m.R() < 0.6 * tm(H, 'finish', 1.4, 0.3)) {
        var dump = null, dq = 0.2;
        T.p.forEach(function (q) { if (!m._giveOk(T, H, q)) return; var qe = m._shotEV(q, 0.25); if (qe.c < dq) { dq = qe.c; dump = q; } });
        if (dump) { m._passTo(H, dump, 'kick'); return; }
      }
      var dunk = !dr.lay && H.canDunk && m._guardDunk(H, (g(H.a, 'dunk') - 40) / 60 + (help ? -0.3 : 0.15) * (help ? tm(H, 'dunk', 1.5, 0.3) : 1) + 0.22 * tk(H, 'dunk') +
        (help ? 0.22 * tk(H, 'poster') + clamp((hyp(H.vx, H.vz) - 4) / 10, 0, 0.18) : 0)) > m.R();   // v61.1 a posterizer with a head of steam goes up at the help
      H.src = 'drive'; m._shoot(H, m._shotEV(H, 0), dunk ? 'dunk' : 'layup');
      return;
    }
    // stalled (a defender is sitting in front of him): pull up or back it out
    if (dr.t > 2.2 || (hyp(H.vx, H.vz) < 0.8 && dr.t > 0.8)) {
      H.drive = null;
      var e = m._shotEV(H, 0);
      if ((e.ev > 0.72 && (e.c < TIGHT || e.d < 2.2)) || m.shot < 4) m._shoot(H, e); else { if (dr.ai && m._aiResume(H, 'cut')) return; if (d0) m._defCredit(d0, 'stop', H); setT(H, H.x - T.s * 2.2, H.z, 'run'); H.think = 0.6; H.aiCool = m.time + 1.6; H.seqB = null; }
    }
  };

  MP._driveHesi = function (T, H, d, dr) {
    var m = this, G = m._guard(d), dsp = hyp(d.vx, d.vz);
    dr.hz = true; dr.hgo = m.time + 0.3;
    H.act = { type: 'pose', pose: 'hesi', t: 0, T: 0.3, frame: 0 };
    H.vx *= 0.3; H.vz *= 0.3; setT(H, H.x + H.vx * 0.15, H.z + H.vz * 0.15, 'walk');
    if (H.seqB) { H.seqB.moves.push('dhesi'); H.seqB.n += 0.5; }
    m._ev('move', { who: H.name, move: 'hesi', label: 'HESI', team: H.team, me: false, drive: true });
    // does he buy it? His perimeter read against the handle, and how hard he was running
    var pb = clamp(0.3 + (g(H.a, 'dribble') - 70) / 90 - (G.pd - 0.1) * 0.5 + clamp((dsp - 3) / 4, 0, 0.25) + (m.R() - 0.5) * 0.2, 0.08, 0.8);
    if (m.R() < pb) { d.hung = 0.4 + 0.25 * m.R(); if (!(d.biteRec > 0)) d.react += 0.18; d.biteRec = 0.45; setT(d, d.x + d.vx * 0.35, d.z + d.vz * 0.35, 'run'); }
  };
  // ---- shots
  // v89 (Shine: "I'm completely on a guy smothering him from three and it says slightly contested ... P DEF should affect it
  // but not as much ... if you jump contest it should smother them even more"). A contest outside the paint is, in order:
  // how close he is (all of it inside CON_FULL metres, none past CON_FAR), whether he goes up with the shot, then P DEF.
  var CON_FAR = 2.1, CON_FULL = 0.8, CON_STAND = 0.7, CON_JUMP = 1.35, CON_PD = 220, CON_K = 0.34;
  // make chance for p from where he stands (or a spot) right now: distance, skill, the closest contest
  MP._shotEV = function (p, catchBonus, kind) {
    var m = this, T = m.teams[p.team], hx = T.s * HX, d = dHoop(p, hx);
    var three = d > R3 - 0.05 || Math.abs(p.z) > C3Z, a = p.a, base;   // v118 the corner three counts at both ends (it never did for the team going left)
    if (kind === 'dunk') base = 0.8 + (g(a, 'dunk') - 60) * 0.004;
    else if (d < 1.8 || kind === 'layup') base = 0.62 + (Math.max(g(a, 'layup'), p.canDunk ? g(a, 'dunk') * 0.95 : 0) - 60) * 0.0075;
    else if (d < 4.2) base = 0.4 + ((p.post ? g(a, 'inside') : 0.6 * g(a, 'mid') + 0.4 * g(a, 'inside')) - 60) * 0.005;
    else if (!three) base = 0.39 + (g(a, 'mid') - 60) * 0.0055;
    else base = 0.345 + (g(a, 'three') - 60) * 0.0058 - Math.max(0, d - 7.8) * 0.07;
    // v11.11 backing down a weaker man; v14 into a good interior defender it is harder
    // (v14 fix: this line used to sit in the middle of the chain above, which made every layup and dunk by a player who
    // wasn't posting up fall at his mid-range rate)
    if (p.post && d < 4.2) { var pmd = m._defOf(p); if (pmd) base += clamp(((p.str || 60) - (pmd.str || 60)) * 0.0025, -0.06, 0.07) - (g(pmd.a, 'intD') - 65) * 0.0012; }
    // the contest: the closest defender, how close, how long and how good
    var cd = null, cdd = 9;
    m._opp(p).p.forEach(function (o) { var dd = dist(o, p); if (dd < cdd) { cdd = dd; cd = o; } });
    // v14 (Shine): how good the contest is and whether it gets blocked are two different things. The contest is being
    // there, in front, on balance, and good at it: I DEF at the rim, P DEF on the perimeter, a blend in the paint. Block
    // is only the swat (see _releaseShot), from how near he is (prox).
    var c = 0, prox = 0, trail = false, jk = 1;
    if (cd) {
      var rimShot = d < 2.2, pw = clamp((d - 2.2) / 2.4, 0, 1), skill = lerp(g(cd.a, 'intD'), g(cd.a, 'perD'), pw);
      prox = clamp((2.1 - cdd) / 1.5, 0, 1);
      var up = !!(cd.act && cd.act.type === 'contest' && (cd.act.jumped || cd.act.t >= cd.act.jumpAt));
      c = prox * clamp(0.7 + (cd.h - p.h) * 1.2 + (skill - 60) / 70, 0.3, 1.45);   // v58 (Shine): I DEF decides how much a contest at the rim is worth
      if (cd.isMe && m.mc && !m.autoMe) c *= cd.act && cd.act.type === 'contest' ? 1.12 : 0.85;   // v50: you went up with him, or you just stood there
      if (pw > 0) {   // v89 outside: being there first, then going up, then the rating
        c = lerp(c, clamp((CON_FAR - cdd) / (CON_FAR - CON_FULL), 0, 1) * clamp(CON_STAND + (cd.h - p.h) + (skill - 65) / CON_PD, 0.3, 1.2), pw);
        if (up) jk = lerp(1, CON_JUMP, pw);
      }
      if (cd.stun > 0 || (cd.act && cd.act.type === 'ankle')) c *= cd.act && cd.act.kind === 'fall' ? 0.05 : 0.2;
      else if (cd.biteRec > 0) c *= 0.75;                                                // wrong-footed: he's there, but late and off balance
      // chasing from behind is not a contest: he has to be between the shooter and the rim to bother it properly
      var ax = hx - p.x, az = -p.z, al = hyp(ax, az) || 1, side = ((cd.x - p.x) * ax + (cd.z - p.z) * az) / al;
      if (d > 0.9 && side < -0.15 && cdd > 0.5) { trail = true; c *= d < 3.2 ? 0.62 : 0.8; }
      // and a man still arriving at a run is not set: he bothers a close shot less than one who was waiting there
      var csp = hyp(cd.vx, cd.vz); if (!trail && d < 4.2 && csp > 2.5) c *= clamp(1.2 - csp * 0.09, 0.62, 1);
      if (rimShot) { var ms = m._muscle(p, cd); c *= 1 - ms * (cdd < 1.1 ? 0.26 : 0.175); }   // v11.11 strong finishers play through contact (v90: a body on him counts for more than a hand near him)
    }
    if (d < 2.2) { base += p.gift.ath * 0.03; if (cd) c *= 1 - p.gift.build * 0.1 - p.gift.ath * 0.06 + cd.gift.ath * 0.08; if (cd && cd !== m._defOf(p) && !m.street) c *= 1 - 0.35 * p.mind + 0.12 * cd.mind; }   // (v116: a finisher who knew the help was coming is ready for it; one who didn't runs into it)   // v107: lift over a contest, a body that plays through it, and the lift of the man contesting
    else { base += p.mind * 0.012; if (cd) c *= 1 + cd.mind * 0.08; }   // v107: away from the rim, a smart scorer gets to his spots on balance and a smart defender is already there
    var cs = c; c *= jk;   // cs: the same contest with his feet on the floor
    var pr = clamp(base * (1 - (d < 2.2 ? 0.32 : CON_K) * c) + (catchBonus || 0) * 0.08, 0.04, 0.93);
    return { p: pr, ev: pr * (three ? 3 : 2), three: three, d: d, c: c, cd: cd, prox: prox, trail: trail, base: base, cs: cs, jk: jk, kc: d < 2.2 ? 0.32 : CON_K, cb: (catchBonus || 0) * 0.08 };
  };
  // v12 (Shine): your shots when it matters. Game-winner = the last 8 seconds of the 4th/OT with your team down by no
  // more than the shot is worth (or tied). Clutch = the clutch window; easy = at the rim.
  MP._pressShot = function (p, make, e, kind) {
    var m = this, P = m.press; if (!P) return;
    var diff = m.score[p.team] - m.score[1 - p.team], pts = e.three ? 3 : 2;
    if (m.quarter >= 4 && m.clock <= 8 && diff <= 0 && diff + pts > 0) { if (make) P.gwMake++; else P.gwMiss++; return; }
    if (!m._clutch()) return;
    if (make) P.cMake++; else { P.cMiss++; if (kind === 'layup' || kind === 'dunk' || e.d < 2.2) P.easyMiss++; }
  };
  MP._shoot = function (p, e, kind) {
    var m = this, T = m.teams[p.team];
    kind = kind || (e.d < 1.6 ? 'layup' : 'jumper');
    p.drive = null; p.dribT = 0; p.ai = null; p.seqB = null;
    p.act = { type: 'shot', kind: kind, t: 0, three: e.three, pose: kind === 'dunk' ? (g(p.a, 'dunk') >= 75 ? 'dunk' : 'dunkweak') : kind === 'layup' ? 'layup' : 'shoot', frame: 0, rel: false,
      user: p.isMe && !m.autoMe, held: !!(p.isMe && !m.autoMe && m.user.holdShot), c0: e.cs };
    setT(p, p.x, p.z, 'walk');
    if (kind !== 'jumper') { var hx = T.s * HX, dd = dHoop(p, hx); setT(p, lerp(p.x, hx, Math.min(0.85, 0.9 / Math.max(0.5, dd))), p.z * 0.6, 'run'); }
    m.ball.shotUp = true;
    if (p.act.user) m._ev('meter', { kind: kind });
    // defenders contest
    var cd = e.cd;
    if (cd && dist(cd, p) < 2.6 && !cd.act && !(cd.isMe && !m.autoMe)) cd.act = { type: 'contest', pose: 'reach', t: 0, T: 0.7, frame: 0, jumpAt: 0.14 + cd.react * 0.4 };
  };
  MP.release = function (timing) {       // you let go of the shot button
    var me = this.me; if (!me || !me.act || me.act.type !== 'shot' || me.act.rel) return;
    me.act.timing = clamp(+timing || 0, 0, 1); me.act.relNow = true; me.act.green = +timing >= 0.999;
  };
  // v13.1 (Shine: hold and release). The UI says when your thumb is down on SHOOT. A shot that starts under a held thumb
  // waits for you to let go (hang on too long and it leaves late); a shot nobody is holding goes at the top, plain.
  MP.shotHold = function (on) {
    var m = this, me = m.me; m.user.holdShot = !!on;
    if (on && me && me.act && me.act.type === 'shot' && me.act.user && !me.act.rel) me.act.held = true;
  };
  MP.ftHold = function (on) { this.user.holdFT = !!on; };
  MP._releaseShot = function (p) {
    var m = this, A = p.act, T = m.teams[p.team], hx = T.s * HX, e = m._shotEV(p, p.hold < 0.6 && !p.dribT ? 0.3 : -0.1, A.kind);
    A.rel = true;
    // v14: timing of the contest. A hand that was there when he went up bothers the shot; one that arrives as it leaves
    // bothers it less (how much less is the closing defender's read: P DEF outside, I DEF inside)
    // (v89: late is about getting there. Going up with a man you were already on is not late)
    if (A.kind === 'jumper' && A.c0 != null && e.cs > A.c0 && e.cd) {
      var CG = m._guard(e.cd), late = 0.6 + 0.2 * Math.max(0, e.d < 4.2 ? (CG.id + CG.pd) / 2 : CG.pd);
      e.c = lerp(A.c0, e.cs, late) * e.jk; e.p = clamp(e.base * (1 - e.kc * e.c) + e.cb, 0.04, 0.93);
    }
    var pr = e.p;
    if (A.green) pr = Math.max(clamp(pr * 1.45, 0.03, 0.97), clamp(0.95 - 0.5 * e.c, 0.45, 0.95));   // v57 a green: it's going in unless he's all over it
    // v86.1 (Shine: "still a bit too easy"): a jumper you let go outside the green is a worse shot than his plain one, the
    // further out the worse (it used to be about his plain shot or a touch better, so missing the green cost nothing).
    // A shot nobody was holding (A.plain) is still his plain shot; finishes keep the old scale.
    else if (A.timing != null && A.kind === 'jumper' && A.user && !A.plain) pr = clamp(pr * (A.timing >= 0.6 ? Math.min(1, 0.7 + (A.timing - 0.6) * 0.8) : 0.4 + A.timing * 0.5), 0.03, 0.96);
    else if (A.timing != null) pr = clamp(pr * (A.timing >= 0.95 ? 1.28 : A.timing >= 0.6 ? 1 + (A.timing - 0.6) * 0.25 : 0.55 + A.timing * 0.5), 0.03, 0.96);
    // blocks: a contesting defender in the air, at the rim mostly
    var blk = null;
    if (e.cd && e.cd.act && e.cd.act.type === 'contest' && e.cd.y > 0.2 && dist(e.cd, p) < 1.5) {
      // v14: the Block rating is the swat itself (timing and reach); being a good positional defender doesn't make you one
      var bkr = g(e.cd.a, 'block') / 70;
      var pb = (e.cd.isMe && m.mc && !m.autoMe ? 1.35 : 1) * (e.d < 2.2 ? 0.185 : e.d < 4.2 ? 0.075 : 0.035) * e.prox * bkr * bkr * clamp(1 + (e.cd.h - p.h) * 2, 0.5, 1.6) * (e.trail ? 0.55 : 1) * (e.cd.biteRec > 0 ? 0.6 : 1) * tm(e.cd, 'block', 0.4, 1.55);
      if (m.R() < pb) blk = e.cd;
    }
    if (!blk && A.chaser) blk = m._chaseSwat(p, A.chaser);   // v134 the man running it down from behind
    var make = !blk && m.R() < pr;
    if (p.isMe) m._pressShot(p, make, e, A.kind);
    // fouls: contact on drives, now and then on jumpers
    var foul = !blk && e.cd && dist(e.cd, p) < 1.4 && m.R() < (e.d < 2.4 ? 0.24 : 0.025) * (0.6 + e.c) * (e.d < 2.4 ? tm(e.cd, 'block', 0.7, 1.35) : 1);   // v26: a shot-blocker fouls more
    var bx = m.ball;
    bx.holder = null; bx.st = 'shot'; bx.last = p;
    bx.x = p.x + p.fx * 0.2; bx.z = p.z + p.fz * 0.2; bx.y = p.h + 0.25 + p.y;
    var T_ = A.kind === 'dunk' ? 0.16 : A.kind === 'layup' ? 0.45 : 0.85 + e.d * 0.06;
    bx.shot = { by: p, make: make, three: e.three, t: 0, T: T_, ax: bx.x, ay: bx.y, az: bx.z, apex: A.kind === 'dunk' ? 0 : A.kind === 'layup' ? RIM + 0.7 : RIM + 1.4 + e.d * 0.22,
      foul: foul, fouler: foul ? e.cd : null, blk: blk, kind: A.kind, fin: A.fin || null, from: A.v94 && A.v94.dunk && A.v94.jd ? A.v94.jd : null, pts: e.three ? 3 : 2, ast: m._assister(p), cdef: e.cd && e.c >= 0.18 ? e.cd : null, c: e.c };
    p.line.fga++; if (e.three) p.line.tpa++;
    if (e.cd && e.c >= 0.18) e.cd.line.dfga++;                    // a shot he made difficult
    if (blk) {
      bx.st = 'loose'; bx.shot = null; bx.vx = -T.s * (2 + m.R() * 2); bx.vz = (m.R() - 0.5) * 5; bx.vy = 2.5 + m.R() * 2;
      blk.line.blk++; m.ballFreeAt = m.time;
      var how = m._swatted(p, blk, A), yb = blk.isMe, on = p.isMe ? 'you' : p.name;   // v134 where it goes, and how hard
      m._ev('block', { by: blk.name, on: p.name, team: blk.team, how: how, me: yb && !m.autoMe });
      m._feed((yb ? 'You ' : blk.name + ' ') + (how === 'pin' ? (yb ? 'chase ' : 'chases ') + on + ' down and ' + (yb ? 'pin' : 'pins') + ' it on the glass!' : how === 'chase' ? (yb ? 'chase ' : 'chases ') + on + ' down from behind. Swatted!' : how === 'stands' ? (yb ? 'send ' : 'sends ') + (p.isMe ? 'yours' : 'it') + ' into the seats!' : how === 'spike' ? (yb ? 'spike ' : 'spikes ') + (p.isMe ? 'your shot' : "it on " + p.name) + '!' : (yb ? 'swat ' : 'swats ') + on + '! Loose ball!'), blk.team);
    }
    m._ev('release', { team: p.team, who: p.name, me: p.isMe && !m.autoMe, look: contestLabel(e.c), three: e.three, make: make, kind: A.kind, fin: A.fin || null, c: e.c, p: pr, d: e.d, src: p.src || (p.post ? 'post' : p.cutT > 0 ? 'cut' : 'set') });
    p.src = null;
  };
  MP._assister = function (p) {
    var lp = this.lastPass;
    return lp && lp.to === p && this.time - lp.t < 4 && lp.from.team === p.team ? lp.from : null;
  };
  MP._shotLands = function () {
    var m = this, b = m.ball, S = b.shot, p = S.by, T = m.teams[p.team], hx = T.s * HX;
    b.shot = null; b.shotUp = false;
    if (S.make) {
      m.score[p.team] += S.pts; p.line.pts += S.pts; p.line.fgm++; if (S.three) p.line.tpm++;
      if (S.cdef) S.cdef.line.dfgm++;
      if (S.ast) S.ast.line.ast++;
      var txt = (p.isMe ? 'You ' : p.name + ' ') + (p.isMe ? (S.kind === 'dunk' ? (SHOWY[S.fin] ? 'throw down ' + SHOWY[S.fin] : 'throw it down') : S.kind === 'layup' ? 'finish at the rim' : S.three ? 'drain a three' : 'hit the jumper') : (S.kind === 'dunk' ? (SHOWY[S.fin] ? 'throws down ' + SHOWY[S.fin] : 'throws it down') : S.kind === 'layup' ? 'finishes at the rim' : S.three ? 'drains a three' : 'hits the jumper')) +
        (S.ast ? ' (' + (S.ast.isMe ? 'your' : S.ast.name + "'s") + ' assist)' : '') + (S.foul ? ' — and one!' : '');
      m._feed(txt, p.team);
      m._ev('score', { team: p.team, pts: S.pts, who: p.name, kind: S.kind, fin: S.fin || null, poster: S.poster ? S.poster.name : null, from: S.from || null, show: !!SHOWY[S.fin], three: S.three, me: p.isMe, and1: S.foul });
      b.st = 'dead'; b.x = hx; b.y = RIM - 0.4; b.z = 0; b.vx = -T.s * 0.6; b.vy = -1; b.vz = (m.R() - 0.5) * 0.6;
      if (S.foul) { m._foul(S.fouler, p, 1); return; }
      if (m.endAfterShot) { m._endPeriod(); return; }
      m.deadT = 0; m.phase = 'dead'; m.pt = 0;
      var self = m; m._afterDead = function () { self._inbound(1 - p.team, 'base'); };
      m.phase = 'live'; m._pendingInbound = { team: 1 - p.team, at: m.time + 0.9 };
      m.clockOn = m.clock < 120 && m.quarter >= 4 ? false : m.clockOn; m.shotOn = false;
      return;
    }
    if (S.foul) { m._foul(S.fouler, p, S.three ? 3 : 2); return; }
    // miss: off the rim, the battle for the board
    if (S.cdef && S.c >= 0.42 && !S.foul && m.R() < (S.cdef.isMe ? 0.9 : 0.3)) m._feed((S.cdef.isMe ? 'You make ' : S.cdef.name + ' makes ') + (p.isMe ? 'you' : p.name) + ' take a tough one: no good.', S.cdef.team);
    else
    m._feed((p.isMe ? 'You miss ' : p.name + ' misses ') + (S.three ? 'from deep' : S.kind === 'layup' ? 'at the rim' : 'the jumper') + '.', p.team);
    b.st = 'loose'; b.x = hx - T.s * 0.25; b.y = RIM + 0.1; b.z = (m.R() - 0.5) * 0.4;
    var ang = (m.R() - 0.5) * 2.4 + (T.s > 0 ? Math.PI : 0), spd = (S.three ? 2.4 : 1.6) + m.R() * 2.2;
    b.vx = Math.cos(ang) * spd; b.vz = Math.sin(ang) * spd; b.vy = 2.6 + m.R() * 1.6;
    m.ballFreeAt = m.time;
    m._ev('miss', { team: p.team });
    if (m.endAfterShot) { m._endPeriod(); return; }
    m.shotOn = false;   // v11.8 it hit the rim: the shot clock waits for the rebound (14 on an offensive board, 24 on a change)
  };

  // ---- v11.5 the refs
  MP._refNear = function (pt) {
    var r = this.refs; return hyp(r[0].x - pt.x, r[0].z - pt.z) <= hyp(r[1].x - pt.x, r[1].z - pt.z) ? r[0] : r[1];
  };
  // the whistle kills the ball where it is: in someone's hands it's dropped, off the rim it comes down
  MP._deadBall = function (s) {
    var m = this, b = m.ball, H = b.holder;
    if (b.st === 'ref' || b.st === 'refpass') return;
    if (H) { b.vx = H.vx * 0.3; b.vz = H.vz * 0.3; b.vy = 1.2; b.y = Math.max(b.y, 1); }
    else if (b.st === 'shot' || b.y > RIM - 0.4) { b.vx = -s * 1.1; b.vz = (m.R() - 0.5) * 1.2; b.vy = 0.6; }
    b.holder = null; b.st = 'dead'; b.pass = null; b.shot = null;
  };
  // everyone pulls up (a few steps to stop, no snapping)
  MP._stopAll = function (except) {
    this.all.forEach(function (p) {
      p.act = null; p.drive = null; p.bite = null; p.anchor = false; p.scr = false;
      if (except && except.indexOf(p) >= 0) return;
      setT(p, p.x + p.vx * 0.22, p.z + p.vz * 0.22, 'walk');
    });
  };
  MP._admClear = function () {
    var m = this; m.adm = null;
    (m.refs || []).forEach(function (r) { r.job = null; r.hold = null; });
    if (m.ball.st === 'ref' || m.ball.st === 'refpass') { m.ball.st = 'dead'; m.ball.ref = null; m.ball.rp = null; }
  };
  // a ref administers the dead ball: whistle -> fetch it -> carry it to his spot -> (signal) -> hand / bounce it over
  MP._admStart = function (o) {
    var m = this;
    (m.refs || []).forEach(function (r) { r.job = null; r.hold = null; });
    o.st = o.skipWhistle ? 'fetch' : 'whistle'; o.t = 0; o.total = 0;
    if (!o.skipWhistle) { o.ref.hold = 'whistle'; o.ref.job = { x: o.ref.x, z: o.ref.z, mode: 'walk' }; }
    m.adm = o;
  };
  MP._admTick = function (dt) {
    var m = this, A = m.adm, r = A.ref, b = m.ball;
    A.t += dt; A.total += dt;
    if (A.st === 'whistle') { if (A.t > 0.9) { A.st = 'fetch'; A.t = 0; r.hold = null; } return; }
    if (A.st === 'fetch') {
      var bd = hyp(r.x - b.x, r.z - b.z);
      r.job = { x: b.x - (b.x - r.x) / (bd || 1) * 0.3, z: b.z - (b.z - r.z) / (bd || 1) * 0.3, mode: bd > 4 ? 'run' : bd > 1.2 ? 'jog' : 'walk', look: b };
      if ((bd < 0.6 && b.y < 1.7) || A.t > 6) { b.st = 'ref'; b.ref = r; b.holder = null; r.hold = 'carry'; A.st = 'carry'; A.t = 0; }
      return;
    }
    if (A.st === 'carry') {
      var sd = hyp(r.x - A.spot.x, r.z - A.spot.z);
      r.job = { x: A.spot.x, z: A.spot.z, mode: sd > 6 ? 'run' : sd > 1.5 ? 'jog' : 'walk', look: A.to };
      // a long way from the spot on a side inbound: he just tosses it to the inbounder once he's there
      var far = !A.bounce && sd > 6 && hyp(r.x - A.to.x, r.z - A.to.z) < 16;
      if ((far || (sd < 0.3 && hyp(r.vx, r.vz) < 0.4)) && A.ready()) { A.st = 'show'; A.t = far ? A.showT : 0; r.hold = far ? null : A.show; r.job = { x: r.x, z: r.z, mode: 'walk', look: A.to }; }
      return;
    }
    if (A.st === 'show') {
      if (A.t > A.showT) {
        r.hold = 'give'; A.st = 'pass'; A.t = 0;
        b.st = 'refpass'; b.ref = null;
        var pd = hyp(b.x - A.to.x, b.z - A.to.z);
        b.rp = { ax: b.x, ay: 1.0, az: b.z, to: A.to, t: 0, T: A.bounce ? 0.55 : clamp(0.35 + pd * 0.06, 0.35, 1.2), bounce: A.bounce, h: 0.35 + pd * 0.08 };
      }
      return;
    }
    if (A.st === 'pass') {
      if (b.holder === A.to) { A.st = 'done'; r.hold = null; r.job = null; }
      else if (A.t > 2) { b.holder = A.to; b.st = 'held'; b.rp = null; A.st = 'done'; r.hold = null; r.job = null; }
    }
  };
  MP._refTick = function (dt) {
    var m = this, b = m.ball, off = m.off, s = off ? m.teams[off.team].s : 1;
    if (!m.refs) return;
    // on a change of ends the ref nearer the new baseline becomes the lead
    if (off && m._refSide !== s) {
      m._refSide = s; var Lx = s * (BASE + 0.55), a = m.refs[0], c = m.refs[1];
      a.role = Math.abs(a.x - Lx) <= Math.abs(c.x - Lx) ? 'lead' : 'trail'; c.role = a.role === 'lead' ? 'trail' : 'lead';
    }
    m.refs.forEach(function (r) {
      r.t += dt;
      var J = r.job, mode = null, look = { x: b.x, z: b.z };
      if (J) { r.tx = J.x; r.tz = J.z; mode = J.mode; if (J.look) look = J.look; }
      else if (r.role === 'lead') { r.tx = s * (BASE + 0.55); r.tz = m.phase === 'ft' ? -2.8 : clamp(b.z * 0.6, -3.2, 3.2); }
      else { r.tx = clamp(b.x - s * 2.5, -BASE + 1.5, BASE - 1.5); r.tz = SIDE + 0.6; }
      var dx = r.tx - r.x, dz = r.tz - r.z, d = hyp(dx, dz), sp = hyp(r.vx, r.vz);
      if (!J && d < 0.9 && sp < 0.2) d = 0;   // in play he holds his spot until the action moves away
      if (!mode) mode = d > 6 ? 'run' : d > 2 ? 'jog' : 'walk';
      var maxS = mode === 'run' ? 6.2 : mode === 'jog' ? 3.6 : 1.5, acc = 5, dec = 8;
      var want = d < 0.06 ? 0 : Math.min(maxS, Math.sqrt(2 * dec * Math.max(0, d - 0.04)));
      var wx = d > 0 ? dx / d * want : 0, wz = d > 0 ? dz / d * want : 0, ddx = wx - r.vx, ddz = wz - r.vz, dl = hyp(ddx, ddz), lim = (want < sp - 0.05 ? dec : acc) * dt;
      if (dl > lim) { ddx *= lim / dl; ddz *= lim / dl; }
      r.vx += ddx; r.vz += ddz;
      if (want === 0 && hyp(r.vx, r.vz) < 0.3) r.vx = r.vz = 0;
      r.x += r.vx * dt; r.z += r.vz * dt; sp = hyp(r.vx, r.vz);
      if (sp > 0.4) { r.fx = r.vx / sp; r.fz = r.vz / sp; }
      else { var lx = look.x - r.x, lz = look.z - r.z, ll = hyp(lx, lz); if (ll > 0.2) { r.fx = lx / ll; r.fz = lz / ll; } }
      if (r.hold && sp < (r.hold === 'whistle' ? 2.6 : 0.6)) { r.pose = r.hold; r.frame = 0; return; }
      var pose = sp < 0.12 ? 'idle' : sp < 2.3 ? 'walk' : 'run', n = NF[pose] || 4;
      if (STRIDE[pose]) { r.ph += sp * dt / STRIDE[pose]; r.frame = Math.floor(r.ph * n) % n; } else r.frame = Math.floor(r.t * 3.5) % n;
      r.pose = pose;
    });
  };

  // ---- fouls and free throws
  MP._foul = function (by, on, shots) {
    var m = this;
    if (by) { by.line.pf++; m.fouls[by.team]++; }
    m._ev('foul', { by: by ? by.name : '', on: on.name, shots: shots });
    m._feed('Foul on ' + (by ? (by.isMe ? 'you' : by.name) : 'the defence') + (shots ? ' — ' + (on.isMe ? 'you go' : on.name + ' goes') + ' to the line for ' + shots + '.' : '.'), by ? by.team : null);
    if (!shots) {
      if (m.fouls[by.team] >= 5) shots = 2;   // in the bonus
      else { m._inbound(on.team, 'side'); return; }
    }
    m._pendingInbound = null;
    m.ftS = { by: on, n: shots, k: 0, t: 0, set: false, readyT: 0 };
    m.phase = 'ft'; m.pt = 0; m.clockOn = false; m.shotOn = false;
    var T = m.teams[on.team], hx = T.s * HX, fx = hx - T.s * FTD;
    // v11.5 the whistle: play stops where it is, the ball is dead (it drops, or comes down through/off the rim),
    // then the lead ref goes and gets it while everyone walks to the lane, and he bounces it to the shooter.
    m._deadBall(T.s);
    m._stopAll();
    var self = m;
    m._admStart({ ref: m._refNear({ x: hx, z: 0 }), to: on, spot: { x: hx - T.s * (FTD - 1.7), z: 0.9 }, bounce: true,
      show: 'shots' + Math.min(3, shots), showT: 0.8,
      ready: function () { return self._ftReady(); } });
  };
  MP._ftSpots = function () {
    var m = this, on = m.ftS.by, T = m.teams[on.team], hx = T.s * HX, fx = hx - T.s * FTD;
    setT(on, fx, 0, 'walk'); on.lookAt = { x: hx, z: 0 };
    var lane = [[1.2, 2.3], [2.2, 2.3], [3.1, 2.3]], k = 0, kd = 0;
    m.teams[1 - on.team].p.concat(T.p).forEach(function (p) {
      if (p === on) return;
      var defn = p.team !== on.team, L;
      if (defn && kd < 4) { L = lane[kd % 3]; setT(p, hx - T.s * L[0], (kd % 2 ? -1 : 1) * L[1], 'walk'); kd++; }
      else if (!defn && k < 2) { L = lane[1 + k % 2]; setT(p, hx - T.s * (L[0] + 0.0), (k % 2 ? 1 : -1) * L[1] * 1.0 + (k % 2 ? 0.0 : 0), 'walk'); k++; }
      else setT(p, fx - T.s * 2.5, (p.i % 2 ? 1 : -1) * 3.5, 'walk');
      p.lookAt = { x: hx, z: 0 };
    });
  };
  MP._ftReady = function () {
    var m = this, on = m.ftS.by, T = m.teams[on.team], fx = T.s * HX - T.s * FTD, ok = hyp(on.x - fx, on.z) < 0.35;
    m.all.forEach(function (p) { if (p !== on && hyp(p.x - p.tx, p.z - p.tz) > 0.7) ok = false; });
    return ok || (m.adm && m.adm.total > 9);
  };
  MP._ftTick = function (dt) {
    var m = this, F = m.ftS, p = F.by, T = m.teams[p.team], hx = T.s * HX;
    if (m.adm) {
      m._admTick(dt);
      if (!F.set && m.adm && m.adm.st !== 'whistle') { F.set = true; m._ftSpots(); }
      if (m.adm && m.adm.st !== 'done') return;
      m.adm = null; F.readyT = 0;
    }
    if (p.act) return;
    if (F.k >= F.n) return;
    if (m.ball.holder !== p) return;
    F.readyT += dt; if (F.readyT < 0.9) return;   // a couple of dribbles, a breath
    if (p.isMe && !m.autoMe && !F.wait) { F.wait = true; m._ev('meter', { kind: 'ft' }); }
    p.act = { type: 'ft', pose: 'shoot', t: 0, frame: 0, user: p.isMe && !m.autoMe };
  };
  MP._ftRelease = function (p) {
    var m = this, F = m.ftS, A = p.act, T = m.teams[p.team], hx = T.s * HX;
    var pr = clamp(0.56 + (g(p.a, 'ft') - 50) * 0.007 + (m._bigLift ? m._bigLift(p, 1) : 0), 0.42, 0.95);
    if (A.green) pr = Math.max(pr, 0.97);   // v57 a green free throw
    else if (A.timing != null) pr = clamp(pr * (A.timing >= 0.95 ? 1.12 : A.timing >= 0.6 ? Math.min(1, 0.82 + (A.timing - 0.6) * 0.5) : 0.6 + A.timing * 0.4), 0.2, 0.98);   // v86.1 outside the green costs something
    var make = m.R() < pr, b = m.ball;
    F.k++; F.wait = false; p.line.fta++;
    b.holder = null; b.st = 'shot'; b.last = p; b.x = p.x; b.z = 0; b.y = p.h + 0.3;
    b.shot = { by: p, make: make, ft: true, t: 0, T: 0.75, ax: b.x, ay: b.y, az: 0, apex: RIM + 1.1, kind: 'ft', pts: 1, last: F.k >= F.n };
  };
  MP._ftLands = function () {
    var m = this, b = m.ball, S = b.shot, p = S.by, T = m.teams[p.team], hx = T.s * HX;
    b.shot = null;
    if (S.make) { m.score[p.team]++; p.line.pts++; p.line.ftm++; m._ev('score', { team: p.team, pts: 1, who: p.name, kind: 'ft', me: p.isMe }); }
    else { m._ev('ftmiss', { team: p.team, me: p.isMe }); if (p.isMe && m.press && m._clutch()) m.press.easyMiss++; }
    if (!S.last) {
      // v11.5 the ball comes down through the net (or off the rim) and the lead ref fetches it for the next one
      b.st = 'dead'; b.holder = null;
      if (S.make) { b.x = hx - T.s * 0.05; b.y = RIM - 0.35; b.z = 0; b.vx = -T.s * 0.35; b.vz = (m.R() - 0.5) * 0.4; b.vy = -1; }
      else { b.x = hx - T.s * 0.3; b.y = RIM + 0.1; b.vx = -T.s * (1 + m.R()); b.vz = (m.R() - 0.5) * 1.6; b.vy = 1.4; }
      var self = m, left = m.ftS.n - m.ftS.k;
      m._admStart({ ref: m._refNear({ x: hx, z: 0 }), to: p, spot: { x: hx - T.s * (FTD - 1.7), z: 0.9 }, bounce: true,
        show: 'shots' + Math.min(3, left), showT: 0.6, skipWhistle: true, ready: function () { return self._ftReady(); } });
      return;
    }
    m._feed((p.isMe ? 'You go ' : p.name + ' goes ') + p.line.ftm + '-' + p.line.fta + ' at the line tonight.', p.team);
    if (S.make) {
      if (m.endAfterShot) { m._endPeriod(); return; }
      m._inbound(1 - p.team, 'base'); return;
    }
    // missed last free throw: live rebound
    m.phase = 'live'; m.clockOn = true; m.shotOn = false;
    b.st = 'loose'; b.x = hx - T.s * 0.25; b.y = RIM + 0.1; b.z = (m.R() - 0.5) * 0.3;
    b.vx = -T.s * (1.2 + m.R() * 1.5); b.vz = (m.R() - 0.5) * 3; b.vy = 2.4; m.ballFreeAt = m.time;
    m.off.stage = 'action';
  };

  // ---- turnovers
  MP._violation = function () {
    var m = this, T = m.teams[m.off.team];
    m._feed('Shot clock violation on the ' + (T.t === 0 ? 'home side' : 'visitors') + '.', T.t);
    var H = m.ball.holder; if (H) H.line.tov++;
    m._ev('violation', { team: T.t });
    m._inbound(1 - T.t, 'side');
  };

  // ---- passes
  MP._passTo = function (a, b, kind) {
    var m = this, B = m.ball;
    var d = dist(a, b), zip = kind === 'tip' || kind === 'check' || kind === 'feed' ? 1 : m._zip(a), sp = (kind === 'tip' ? 9 : kind === 'inbound' || kind === 'outlet' ? 13 : 14.5) * zip;   // v113 how hard he throws it is the Pass rating (checking the ball or feeding a shooter is a toss, the same from anybody)
    // lead the receiver
    var T_ = clamp(d / sp, 0.18 / zip, 1.1 / Math.min(1, zip)), lx = b.x + b.vx * T_ * 0.7, lz = b.z + b.vz * T_ * 0.7;
    B.holder = null; B.st = 'pass'; B.last = a;
    B.pass = { from: a, to: b, t: 0, T: T_, ax: B.x, ay: kind === 'tip' ? Math.max(B.y, 3.2) : 1.15, az: B.z, bx: lx, bz: lz, kind: kind,
      apex: kind === 'tip' ? 3.4 : d > 9 ? clamp(2.4 - (zip - 1) * 3, 1.6, 3.1) : clamp(1.2 - (zip - 1) * 1.6, 1.2, 1.6) };   // v113 a hard one goes on a line, a soft one floats
    if (a && kind !== 'tip') { a.act = { type: 'pose', pose: 'pass', t: 0, T: 0.28, frame: 0 }; a.lookAt = b; }
    b.lookAt = a; b.want = true;
    // v15.1 (Shine: "they pass to the corner to the key to the corner, over and over"): who gave it to him, and how many
    // times these two have already passed it to each other this trip (see _bestPass)
    if (a && b && a.team === b.team && m.off && kind !== 'tip' && kind !== 'inbound') {
      b.from = a; b.fromT = m.time;
      var px = m.off.px || (m.off.px = {}), pk = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id; px[pk] = (px[pk] || 0) + 1;
    }
    // interception: a defender close to the lane who reads it
    if (kind === 'pass' || kind === 'kick' || kind === 'outlet') {
      m._opp(a).p.forEach(function (o) {
        var t = segT(o.x, o.z, a.x, a.z, lx, lz);
        var lr = clamp(0.7 + 0.6 * (T_ - d / 14.5), 0.58, 0.9) + 0.15 * Math.max(0, tk(o, 'lanes'));   // v113 the longer it hangs, the further he can come                                         // v26: he jumps it from further away
        if (t.d < lr && t.t > 0.15 && t.t < 0.92 && !B.pass.pick) {
          var pp = 0.5 * Math.pow(g(o.a, 'steal') / 70, 2) * (1 - t.d / lr) * clamp(1.4 - g(a.a, 'pass') / 100, 0.4, 1) * tm(o, 'lanes', 0.5, 1.4) * (1 - (kind === 'kick' ? 0.5 : 0.3) * a.mind + 0.3 * o.mind) * (1 + 0.35 * bw(o, 'lanes')) * (1 - 0.3 * bw(a, 'dimer'));   // v14: reading the lane is the Steal rating (v107: and who sees it first is IQ)
          if (m.R() < pp) B.pass.pick = o;
        }
      });
    }
    if (a && kind !== 'tip') { a.dribT = 0; a.ai = null; a.seqB = null; }
    m.off && m.off.touches++;
  };

  // ---- dribble moves (crossover, hesitation, step-back): real fakes, the defender has to bite
  var MOVES = {
    cross: { fake: 0.5, cross: 0.2, go: 0.5, pose: 'drive' },        // v11.2: a real drive one way, the low snatch, drive the other way
    hesi: { fake: 0.34, cross: 0.08, go: 0.42, pose: 'hesi' },
    step: { fake: 0.26, cross: 0.1, go: 0.34, pose: 'stepback' }
  };
  MP._move3 = function (H, which) {
    var m = this, T = m.teams[H.team], hx = T.s * HX, d = m._defOf(H);
    if (!which) {
      var r = m.R(), st = g(H.a, 'three') >= 72 && g(H.a, 'mid') >= 68;
      which = r < (st ? 0.4 : 0.55) ? 'cross' : r < (st ? 0.62 : 0.85) ? 'hesi' : (st ? 'step' : 'cross');
    }
    var fwdx = (hx - H.x), fwdz = -H.z, fl = hyp(fwdx, fwdz) || 1; fwdx /= fl; fwdz /= fl;
    var side = H.z > 4.5 ? -1 : H.z < -4.5 ? 1 : (m.R() < 0.5 ? 1 : -1);   // fake toward the middle near a sideline
    var lx = -fwdz * side, lz = fwdx * side;                                    // the fake direction (lateral)
    var drb = g(H.a, 'dribble'), sell = clamp((drb - 55) / 45, 0, 1.1);
    H.act = { type: 'move', mv: which, t: 0, ph: 0, fwd: [fwdx, fwdz], lat: [lx, lz], sell: sell, pose: MOVES[which].pose, frame: 0, def: d };
    H.dribT = 1;
    // the defender's read, decided now: does he buy it? Sell (handle, how sharp the fake is) vs read (his perimeter
    // defence and composure), how tight he is, and whether he has seen this move from him already
    if (d && !(d.isMe && !m.autoMe)) {
      d.seenMv = d.seenMv || {};
      var seen = d.seenMv[H.id + which] || 0;
      var read = (g(d.a, 'perD') - 55) / 60 + (trait(d.pl, 'composure') - 50) / 200 + d.mind * 0.14;   // v107: IQ sees the fake coming
      var tight = clamp((1.8 - dist(H, d)) / 1.2, 0, 1);
      var pb = clamp(0.2 + sell * 0.55 - read * 0.45 + tight * 0.15 - seen * 0.12 + (m.R() - 0.5) * 0.2, 0.03, 0.85);
      H.act.bit = m.R() < pb;
      d.seenMv[H.id + which] = seen + 1;
    }
    m._ev('move', { who: H.name, move: which, team: H.team, me: H.isMe });
  };
  MP._moveTick = function (H, dt) {
    var m = this, A = H.act, M = MOVES[A.mv], d = A.def, T = m.teams[H.team], hx = T.s * HX;
    A.t += dt;
    var fake = M.fake * (1.12 - A.sell * 0.3), crossT = M.cross * (1.08 - 0.16 * Math.min(1, A.sell)), goT = M.go;   // v62.2 quicker with a handle
    var reach = 0.3 + A.sell * 0.85;                                   // how far the fake goes (handle = bigger, more believable)
    var n = NF[M.pose];
    if (A.ph === 0) {                       // the fake
      if (A.mv === 'cross') {
        // a genuine attack the fake way: two hard dribble strides, low, chest over the ball (the handle decides how far and how real)
        setT(H, H.x + A.lat[0] * (1.2 + reach) + A.fwd[0] * 0.5, H.z + A.lat[1] * (1.2 + reach) + A.fwd[1] * 0.5, 'run');
        A.pose = 'drive'; A.pdir = A.lat;
        A.frame = Math.floor(A.t / fake * 6) % 6;
      }
      else if (A.mv === 'hesi') setT(H, H.x + A.fwd[0] * 0.1, H.z + A.fwd[1] * 0.1, 'walk');            // sudden stop, rise up
      else setT(H, H.x + A.fwd[0] * reach * 0.6, H.z + A.fwd[1] * reach * 0.6, 'run');                  // step-back: sell the drive
      if (A.mv !== 'cross') A.frame = Math.min(1, Math.floor(A.t / fake * 2));
      if (d && A.bit && !(d.isMe && !m.autoMe)) {
        // he bites: his weight goes the way of the fake
        if (A.mv === 'cross') d.bite = { on: true, x: A.lat[0] * (0.8 + A.sell * 0.85), z: A.lat[1] * (0.8 + A.sell * 0.85), x0: d.x, z0: d.z };
        else if (A.mv === 'hesi') d.bite = { on: true, x: -A.fwd[0] * 0.6, z: -A.fwd[1] * 0.6, relax: true };   // he stands up / steps in
        else d.bite = { on: true, x: A.fwd[0] * 1.4, z: A.fwd[1] * 1.4 };                                   // he backs off the drive
      }
      if (A.t >= fake) { A.ph = 1; A.t = 0; }
    } else if (A.ph === 1) {                // the cross / the pause
      if (A.mv === 'cross') {
        // v11.2 (Shine): never a stand-still. Frames 1-2 he's still carried the first way while the ball comes across,
        // frames 3-4 he cuts hard the other way: the plant foot redirects his momentum in one push, not a slow turn
        A.frame = Math.min(3, Math.floor(A.t / crossT * 4));
        A.pose = 'cross'; A.pdir = A.lat;
        if (A.frame < 2) setT(H, H.x + A.lat[0] * 1.2 + A.fwd[0] * 0.3, H.z + A.lat[1] * 1.2 + A.fwd[1] * 0.3, 'run');
        else {
          if (!A.cut) {
            A.cut = true;
            var cs = Math.max(3.4, hyp(H.vx, H.vz) * 0.85) * (0.9 + A.sell * 0.15);
            H.vx = -A.lat[0] * cs + A.fwd[0] * 0.8; H.vz = -A.lat[1] * cs + A.fwd[1] * 0.8;
          }
          setT(H, H.x - A.lat[0] * 1.6 + A.fwd[0] * 0.6, H.z - A.lat[1] * 1.6 + A.fwd[1] * 0.6, 'sprint'); H.burst = 0.3;
        }
      } else A.frame = 2 + Math.min(1, Math.floor(A.t / crossT * 2));
      if (A.mv === 'step') { setT(H, H.x - A.fwd[0] * 1.3, H.z - A.fwd[1] * 1.3, 'sprint'); H.burst = 0.25; }
      if (A.t >= crossT) {
        A.ph = 2; A.t = 0;
        // a defender who bit hard and is moving fast the wrong way can lose his footing (rare: it's physics, not a rating)
        if (d && A.bit && A.mv !== 'step' && !(d.isMe && !m.autoMe)) {
          var vtoward = (d.vx * A.lat[0] + d.vz * A.lat[1]) * (A.mv === 'cross' ? 1 : 0);
          if (d.bite) d.bite.on = false; d.react += 0.22; d.biteRec = 0.5;
          m._ankle(d, H, A.lat, vtoward, d.bite && d.bite.x0 != null ? (d.x - d.bite.x0) * A.lat[0] + (d.z - d.bite.z0) * A.lat[1] : null);   // v51: frozen with a stumble, or on the floor
        }
      }
    } else {                                 // go
      A.frame = Math.min(n - 1, 4 + Math.floor(A.t / goT * 2));
      if (A.mv === 'cross') {
        // and go the other way, low, the ball now in the other hand
        if (!A.went) { A.went = true; H.hand = -(H.hand || 1); }
        setT(H, H.x - A.lat[0] * 1.5 + A.fwd[0] * 1.2, H.z - A.lat[1] * 1.5 + A.fwd[1] * 1.2, 'sprint'); H.burst = 0.3;
        A.pose = 'drive'; A.pdir = [-A.lat[0], -A.lat[1]];
        A.frame = Math.floor(A.t / goT * 6) % 6;
      }
      else if (A.mv === 'hesi') { setT(H, hx - T.s * 0.9, H.z * 0.4, 'sprint'); H.burst = 0.35; }
      if (A.t >= goT) {
        H.act = null;
        if (d && d.biteRec) { /* handled in defense tick */ }
        if (A.mv === 'step' && !H.isMe) { var se = m._shotEV(H, -0.05); if (se.c < TIGHT || m.shot < 4) { m._shoot(H, se); return; } H.think = 0.2; }   // v11.8 the stepback didn't get him space: no shot
        if (!H.isMe) {
          if (m._beaten(H, d, hx) && m._driveLane(H, hx)) m._startDrive(T, H);
          else H.think = 0.1;
        }
      }
    }
    // a loose handle under pressure can cost the ball
    if (A.ph === 1 && !A.lostChk && d) {
      A.lostChk = true;
      var lose = Math.max(0, 62 - g(H.a, 'dribble')) * 0.004 + (A.bit ? 0 : 0.015 * g(d.a, 'steal') / 70) * (1 - 0.3 * H.mind);   // v107: he knows when to give it up
      if (m.R() < lose && dist(H, d) < 1.6) { m._steal(d, H); }
    }
  };
  MP._steal = function (d, H) {
    var m = this, b = m.ball;
    H.act = null; H.drive = null; H.ai = null; H.seqB = null;
    H.line.tov++; d.line.stl++;
    b.holder = d; b.st = 'held'; b.last = d;
    m._feed((d.isMe ? 'You pick ' : d.name + ' picks ') + (H.isMe ? 'your pocket' : H.name + "'s pocket") + '!', d.team);
    m._ev('steal', { by: d.name, on: H.name, team: d.team, me: d.isMe });
    m.shot = 24;
  };

  MP._offFoul = function (H, d) {
    var m = this;
    H.act = null; H.drive = null; H.line.tov++; H.line.pf++;
    m._feed((d.isMe ? 'You take ' : d.name + ' takes ') + 'the charge on ' + (H.isMe ? 'you' : H.name) + '!', d.team);
    m._ev('charge', { by: d.name, on: H.name, team: d.team, me: d.isMe });
    d.act = { type: 'pose', pose: 'stumble', t: 0, T: 0.6, frame: 0 };
    m._inbound(d.team, 'side');
  };
  // ---- actions (shots, poses, contests, FTs)
  MP._act = function (p, dt) {
    var m = this, A = p.act, b = m.ball;
    if (A.type === 'move') { m._moveTick(p, dt); return; }
    A.t += dt;
    if (A.type === 'stepb') {   // v13: jab, hop back off the front foot, land balanced
      A.frame = Math.min(3, Math.floor(A.t / A.T * 4));
      if (A.t < A.T * 0.62) { setT(p, p.x + A.dir[0] * 1.3, clamp(p.z + A.dir[1] * 1.3, -SIDE + 0.4, SIDE - 0.4), 'sprint'); p.burst = 0.2; }
      else setT(p, p.x + p.vx * 0.05, p.z + p.vz * 0.05, 'walk');
      if (A.t >= A.T) { p.act = null; if (p.hd) { p.hd.ax = p.x; p.hd.az = p.z; p.hd.last = m.time; } if (A.ai) m._aiAfterHop(p, A); else if (A.then === 'shoot') m.command('shoot'); }
      return;
    }
    if (A.type === 'pose' || A.type === 'signal' || A.type === 'sizeup') {
      var n = NF[A.pose] || 2;
      A.frame = A.type === 'pose' ? Math.min(n - 1, Math.floor(A.t / A.T * n)) : Math.floor(A.t * (A.type === 'sizeup' ? 5 : 6)) % n;
      if (A.type === 'sizeup') setT(p, p.x, p.z, 'walk');
      if (A.t >= A.T) { p.act = null; if (A.type === 'sizeup') m._sizeRead(p); }
      return;
    }
    if (A.type === 'ankle') { m._ankleTick(p, A); return; }
    if (A.type === 'contest') {
      A.frame = A.t < A.jumpAt ? 0 : 1;
      var sh = m.ball.shot && m.ball.shot.by;
      if (!A.jumped && A.t >= A.jumpAt) { A.jumped = true; p.vy = 3.8 + g(p.a, 'block') / 40; }
      var tgt = sh || m.ball.holder; if (tgt) { setT(p, lerp(p.x, tgt.x, 0.5), lerp(p.z, tgt.z, 0.5), 'run'); }
      if (A.t >= A.T && p.y <= 0) p.act = null;
      return;
    }
    if (A.type === 'shot') {
      // gather -> rise -> release at the top
      var gT = A.kind === 'dunk' ? 0.2 : A.kind === 'layup' ? 0.22 : 0.24, rel = A.kind === 'dunk' ? 0.36 : A.kind === 'layup' ? 0.4 : 0.52;
      if (A.relT) { gT = A.gT; rel = A.relT; }   // v70 a finish started from further out
      if (A.t < gT) A.frame = 0;
      else {
        if (!A.jumped) { A.jumped = true; p.vy = A.kind === 'dunk' ? (A.pose === 'dunk' ? 7.8 : 6.6) : A.kind === 'layup' ? 6 : 5.2; }
        A.frame = A.t < rel ? (A.kind === 'jumper' ? 1 : 1) : 2;
      }
      if (A.kind !== 'jumper' && A.t < rel) { var T = m.teams[p.team], hx = T.s * HX; setT(p, lerp(p.x, hx - T.s * 0.6, 0.5), p.z * 0.7, 'run'); }
      var hold = A.user && A.held, autoRel = A.t >= rel + (hold ? 0.32 : 0);
      // let go before he has even left the floor and it still has to come up through the gather: it just goes early
      if (!A.rel && ((A.relNow && A.t >= gT) || (A.t >= rel && !hold) || autoRel)) {
        if (A.user && A.timing == null) { A.timing = hold ? 0.35 : 0.6; A.plain = !hold; }
        m._releaseShot(p);
      }
      if (A.rel) A.frame = Math.min(3, 2 + Math.floor((A.t - rel) / 0.15));
      if (A.t > rel + (A.kind === 'jumper' ? 0.8 : 0.55) && p.y <= 0) { p.act = null; }   // hold the follow-through
      return;
    }
    if (A.type === 'ft') {
      A.frame = A.t < 0.5 ? 0 : A.t < 0.75 ? 1 : 3;
      if (A.t >= 0.62 && !A.rel && (!A.user || A.relNow || A.t > 3.5)) {
        if (A.user && A.timing == null) A.timing = A.relNow ? A.timing : 0.35;
        A.rel = true; m._ftRelease(p);
      }
      if (A.user && !A.rel) A.t = Math.min(A.t, m.user.holdFT ? 0.6 : 0.45);   // the ball comes up when your thumb goes down
      if (A.t > 1.3) p.act = null;
    }
  };
  MP.releaseFT = function (timing) { var me = this.me; if (me && me.act && me.act.type === 'ft' && !me.act.rel) { me.act.timing = clamp(+timing || 0, 0, 1); me.act.green = +timing >= 0.999; me.act.relNow = true; me.act.t = 0.62; } };

  // ------------------------------------------------------------------ defense
  // v14 (Shine): defenders read the offence. They have four ratings and nothing else: P DEF is how well they read and
  // position on the perimeter, I DEF the same inside, Steal is seeing when the ball is there to be taken, Block is the
  // swat. How fast they slide and recover is their legs (speed), not a rating. They only ever see what the handler has
  // already done: where he has been (a reaction time ago), which hand the ball is in, what he did the last few times.
  MP._defense = function (D, O, dt) {
    var m = this, b = m.ball, H = b.holder, ohx = O.s * HX;
    var driver = H && H.drive ? H : null, helper = null;
    if (driver && m.street) {   // one help defender steps in front of the drive: interior defenders see it first and come from further
      var bd = 1e9;
      D.p.forEach(function (d) {
        if (d === m._defOf(driver)) return;
        var HG = m._guard(d), k = dist(d, driver) - (d.big ? 1.0 : 0) - HG.id * 1.1 - HG.bk * 0.4 - 0.9 * tk(d, 'help') - (m.helpLast === d && m.time - m.helpT < 0.3 ? 0.7 : 0);
        if (k < bd && dHoop(d, ohx) < dHoop(driver, ohx) + 1) { bd = k; helper = d; }
      });
      if (helper) { m.helpLast = helper; m.helpT = m.time; }
    } else if (driver) helper = m._helpPick(D, driver, ohx);   // v129 whoever can still get in front of it
    var transition = m.off && m.off.stage === 'push' && H && O.s * H.x < 3;
    D.p.forEach(function (d) {
      d.def = true;
      if (d.act && d.act.type !== 'contest') return;
      if (d.act) return;
      if (d.isMe && m.user.cmd === 'steal' && H) { m._userSteal(d, H); }
      var a = m._manOf(d), hb = H === a;
      d.guardBall = hb;
      if (d.biteRec > 0) { d.biteRec -= dt; if (d.biteRec <= 0) { d.react = d.react0 || Math.max(0.1, d.react - 0.22); d.bite = null; } }
      if (b.st === 'shot' || (b.st === 'loose' && m.time - (m.ballFreeAt || 0) < 3)) {   // box out / go get it
        m._boxOut(d, a, ohx); return;
      }
      if (transition && dHoop(d, ohx) > dHoop(a, ohx) - 0.5) {   // sprint back first
        setT(d, lerp(ohx, a.x, 0.35), a.z * 0.5, 'sprint'); d.lookAt = H; return;
      }
      var sn = m._seen(d, a), hx = ohx, vx = hx - sn.x, vz = -sn.z, L = hyp(vx, vz) || 1, gap, G = m._guard(d);
      if (d === helper) {
        // step in front of where the drive is going (the better the interior defender, the earlier he is there). v129 a place he can be at first
        var la0 = 0.2 * Math.max(0, G.id), hx2 = d.helpAt ? d.helpAt.x : lerp(driver.x + driver.vx * la0, hx, 0.35), hz2 = d.helpAt ? d.helpAt.z : lerp(driver.z + driver.vz * la0, 0, 0.35);
        // v116 a smart one comes with his body in the pass he is leaving open: the ball has to go over or around him
        if (d.mind > 0 && a !== driver) { var pl0 = segT(hx2, hz2, driver.x, driver.z, a.x, a.z); if (pl0.t > 0.05 && pl0.d < 1.6) { var kz = 0.3 * d.mind; hx2 = lerp(hx2, lerp(driver.x, a.x, pl0.t), kz); hz2 = lerp(hz2, lerp(driver.z, a.z, pl0.t), kz); } }
        setT(d, hx2, hz2, 'sprint'); d.lookAt = driver; return;
      }
      if (hb) {
        // v11.6 the screen: if the screener is set between him and the ball, he gets caught on it for a moment
        var SC = m.off && m.off.screen;
        if (SC && SC.set && !SC.hit && SC.t < 1.8 && SC.by && dist(d, SC.by) < 1.2) {
          var st0 = segT(SC.by.x, SC.by.z, d.x, d.z, a.x, a.z);
          if (st0.d < 0.75 && st0.t > 0.05 && st0.t < 0.95) {
            SC.hit = true;
            if (m.R() < 0.2 + (g(d.a, 'perD') - 70) / 90) d.hung = 0.12; else   // a good defender gets skinny and fights over it
            d.hung = clamp(0.55 + (SC.by.big ? 0.15 : 0) + (SC.by.hIn - 78) * 0.02 - (g(d.a, 'perD') - 70) / 120 + ((SC.by.str || 60) - (d.str || 60)) * 0.006, 0.2, 1.0) + 0.2 * bw(SC.by, 'wall');   // v11.11 a strong screener holds you longer
          }
        }
        // ---- on the ball
        var gd = d.gd, pd = Math.max(0, G.pd);
        if (!gd || gd.man !== a || m.time - gd.last > 0.6) gd = d.gd = { man: a, cx: sn.x, cz: sn.z, lean: 0, lungeT: gd ? gd.lungeT : -9, reaches: gd && gd.poss === m.possN ? gd.reaches : 0, poss: m.possN, jump: null, last: m.time };
        if (gd.poss !== m.possN) { gd.poss = m.possN; gd.reaches = 0; }
        gd.last = m.time;
        var bitten = !!(d.bite && d.bite.on), asp = hyp(a.vx, a.vz), hopping = !!(a.act && a.act.type === 'stepb');
        // a hop back: until he recognises it (P DEF) his feet are still where the last dribble left them
        if (hopping && m.time < (d.hopSee || 0)) { setT(d, d.x + d.vx * 0.1, d.z + d.vz * 0.1, 'run'); d.lookAt = a; d.faceLook = true; return; }
        var hop = hopping;
        var really = a.drive || hop ? 1 : clamp((asp - 1.5) / 1.5, 0, 1);
        // 1. what he guards. A lean is weight, not a move: a disciplined defender stays on the middle of where his man has
        // been and only goes with him once it is real (he is travelling, or the lean has held). A poor one chases every twitch.
        var kE = 1 - Math.exp(-dt / 0.4); gd.cx += (sn.x - gd.cx) * kE; gd.cz += (sn.z - gd.cz) * kE;
        if (hyp(sn.x - gd.cx, sn.z - gd.cz) > 0.22) gd.lean = Math.min(0.6, gd.lean + dt); else gd.lean = Math.max(0, gd.lean - dt * 2);
        var follow = bitten ? 1 : Math.max(lerp(1, 0.42, pd), really, clamp(gd.lean / 0.42, 0, 1));
        gd.fol = gd.fol == null ? follow : gd.fol + (follow - gd.fol) * (1 - Math.exp(-dt / 0.05)); follow = gd.fol;   // v67 he turns his attention, he doesn't switch it
        var px = lerp(gd.cx, sn.x, follow), pz = lerp(gd.cz, sn.z, follow);
        // 2. cutting him off. Once the ball is really going somewhere he heads for where it is going, not where it was
        if (really > 0 && !bitten) { var lead = really * (0.02 + 0.11 * pd) * (d.biteRec > 0 ? 0.3 : 1); px += a.vx * lead; pz += a.vz * lead; }
        // 3. waiting for a move he has seen before
        if (gd.jump) { if (m.time < gd.jump.until && !bitten) { px += gd.jump.x; pz += gd.jump.z; } else gd.jump = null; }
        vx = hx - px; vz = -pz; L = hyp(vx, vz) || 1;
        var fx = vx / L, fz = vz / L, rx = -fz, rz = fx;
        // 4. how much room. Up into a shooter where he can hurt you, off a quicker man who can't; the better the read the finer the tuning
        var dd = dHoop(a, hx), sh3 = g(a.a, 'three');
        gap = dd > 8.8 ? 1.9 : 1.1 + (sh3 < 62 && dd > 6 ? 0.8 : 0) + (a.post ? -0.35 : 0);
        if (dd <= 8.8 && !a.post && pd > 0) {
          var threat = dd > 6.4 ? clamp((sh3 - 66) / 24, 0, 1) : dd > 3 ? clamp((g(a.a, 'mid') - 64) / 26, 0, 1) : 0.5;
          gap += pd * (-0.2 * threat + 0.3 * clamp((a.top - d.top) / 1.2, 0, 1) * (1 - threat));
        }
        // v99 one on one there is nobody behind him: a man who can't run with the ball gives it room (and lives with the jumper)
        if (m.street && !m.street.prac && !a.post && dd > 3.5 && dd <= 8.8) gap += 1.1 * clamp((a.top - d.top) / 1.2, 0, 1) * (sh3 >= 80 && dd > 6.4 ? 0.7 : 1);
        var pressing = m.off && m.off.bring && m.off.bring.press;
        if (pressing && O.s * a.x < 0) gap = 0.9;
        if (d.bite && d.bite.relax) gap += 0.5;
        if (d.isMe && m.user.tight) gap = Math.max(0.75, gap - 0.5);   // v13: you chose to get up into him
        if (hop) gap = Math.min(gap, 0.9);                             // he has hopped back for a shot: close the space
        // 5. which side. A touch toward the ball hand, and toward the side this man has been going all night
        var mm = d.mem && d.mem[a.id], bs = a.hd && m.time - a.hd.last < 0.12 ? a.hd.I.side : (a.hand || 0);
        var shade = pd * ((mm && mm.n >= 2 ? mm.side * 0.28 : 0) + bs * 0.08);
        // v11.7 he doesn't hound the ball up the floor: he waits and picks it up around half court (deeper in the clutch)
        var reach = L - gap, pick = pressing ? 99 : m._clutch() ? 12.8 : 10.4;
        if (reach > pick) { gap = L - pick; shade = 0; }
        var tx = px + fx * gap + rx * shade, tz = pz + fz * gap + rz * shade;
        // 6. beaten. He doesn't chase the ball's back: he runs for a spot between it and the rim (how good a spot is the
        // read; whether he gets there is his legs)
        gd.beat = !!(a.drive && dd > 1.3 && dHoop(d, hx) > dd - (gd.beat ? 0.4 : 0.15));   // v67 with some slack: level with the ball he picks one job, not both in turn
        if (gd.beat) {
          var la = 0.08 + 0.26 * pd, fr = 0.2 + 0.12 * pd;
          tx = lerp(a.x + a.vx * la, hx, fr); tz = lerp(a.z + a.vz * la, 0, fr);
        }
        // v89 the angle (Shine: "they should have cut me off, or backed up and cut me off to get a better angle"): on a
        // drive he has seen, he gives ground to the first spot on the way to the rim he can be at before the ball.
        // Once he is square in front of the ball he is there: he holds his ground as always (1 to 4 above).
        // v100 (Shine: "if I'm clearly going right they should read it right no matter what, it's just their reaction time and
        // perimeter defence that helps if I cross over. Defenders in general should understand angles"): every defender knows
        // the angle. `_wayGoing` is where he thinks the ball is going: a drive that goes where it started is read by anybody,
        // and a change of direction is news that takes him his reaction time and his P DEF to see. A bite or a stun still
        // takes the angle away.
        var way = a.drive ? m._wayGoing(gd, d, a, pd, asp, fx, fz) : null; d.openHip = false;
        if (way && dd > 2 && !bitten && !(d.biteRec > 0)) {
          var cx = d.x - a.x, cz = d.z - a.z, cf = cx * way[0] + cz * way[1], cl = Math.abs(cx * way[1] - cz * way[0]);
          var sq = gd.beat ? 0 : clamp((SQ_IN - cl) / 0.3, 0, 1) * clamp((cf - 0.1) / 0.3, 0, 1);   // 1: square in front, 0: off to the side
          // he has just cut the drive off: he stands in, a body away, instead of being walked back to the rim
          if (sq > 0.5 && a.wallT != null && m.time - a.wallT < WALL_T) { tx = px + fx * 0.72; tz = pz + fz * 0.72; }
          else if (sq < 1) {
            var cut = m._cutSpot(d, a, hx, dd, way), cd = hyp(cut[0] - d.x, cut[1] - d.z); tx = lerp(tx, cut[0], 1 - sq); tz = lerp(tz, cut[1], 1 - sq);
            d.openHip = sq < 0.5 && cd > (d.hipsOn ? 0.45 : 0.9);   // more than a slide away: he opens his hips and runs to the spot
            // his first step, the same push-off the driver gets, along that angle: only while he is giving ground, never into the ball
            if (gd.push !== a.drive && sq < 0.7 && !(d.hung > 0) && (tx - d.x) * fx + (tz - d.z) * fz > 0) { gd.push = a.drive; d.burst = Math.max(d.burst || 0, CUT_STEP * (gd.way.n ? lerp(STEP_LO, 1, pd) : 1)); }
          }
        }
        setT(d, tx, tz, a.drive || hop || asp > 3 ? 'sprint' : reach > pick ? 'jog' : 'run');
        // v93 the closeout: he runs at a shooter and then chops his feet to get there under control. He can't arrive flat out and stop dead
        if (!a.drive && !hop && !gd.beat && asp < 3) { var co = hyp(tx - d.x, tz - d.z); if (co > 0.5) d.capV = 1.3 + 1.4 * co; }
        d.lookAt = a; d.faceLook = true;
        // 7. the ball itself. He reaches when he sees it there to be taken (Steal is how well he sees that and times it):
        // a crossover right in front of him, a loose handle, a man too close with it, the same dribble again and again
        if (!(d.isMe && !m.autoMe) && !a.act && d.stun <= 0 && !(d.biteRec > 0) && dist(d, a) < 1.55) {
          var opp = m._stealOpp(d, a), seenOpp = opp + (m.R() - 0.5) * 0.4 * (1 - G.st);
          // v26: a gambler reaches at less, and more often (more steals, more fouls, more blow-bys); a disciplined man waits
          var rate = (0.4 + 3.4 * G.st) * clamp(seenOpp - 0.6 + 0.07 * tk(d, 'steal'), 0, 0.8) * 3.0 / (1 + gd.reaches * 1.2 * tm(d, 'steal', 1.3, 0.8)) * tm(d, 'steal', 0.4, 1.3);
          if (m.R() < dt * rate) m._gamble(d, a, opp);
        }
      } else {
        // off the ball: sag toward the rim and the ball (help side), deny a shooter one pass away
        // v11.7 (Shine: not cramped and face-guarded the whole time): off the ball he sags into help, more the further
        // he is from the ball and while it's still being walked up; he only denies a shooter in the clutch (or a sniper
        // one pass away once the play is on)
        var B = H || b, dB = dist(a, B), walkUp = m.off && (m.off.stage === 'advance' || m.off.stage === 'set'), s3 = g(a.a, 'three');
        var t = clamp(0.19 + dB / 42, 0.2, 0.42) * (s3 >= 70 && dHoop(a, hx) > 6.5 ? lerp(0.62, 1.05, clamp((dB - 5.5) / 5, 0, 1)) : 1) * tm(d, 'help', 0.75, 1.25);   // v93 two passes away he is a help defender: a foot in the paint, and a real closeout to run if it swings
        if (walkUp && !m._clutch() && dB > 7) t = Math.max(t, 0.32);   // loaded up toward the paint while the ball is far
        var qx = lerp(sn.x, hx, t), qz = lerp(sn.z, 0, t);
        var ql = 0.12 + 0.07 * Math.max(0, tk(d, 'lanes'));                       // v26: a lane-jumper cheats toward the ball
        qx = lerp(qx, B.x, ql); qz = lerp(qz, B.z, ql);
        var deny = m._clutch() ? s3 >= 70 && dB < 7.5 : !walkUp && s3 >= 82 && dB < 6.5;
        if (deny && dHoop(a, hx) > 6.5) { qx = lerp(sn.x, B.x, 0.12); qz = lerp(sn.z, B.z, 0.12); }
        if (a.cutT > 0 && m.time - (a.cutOn || 0) > clamp(0.12 - 0.3 * d.mind, 0, 0.42)) { qx = lerp(a.x, hx, 0.3); qz = lerp(a.z, 0, 0.3); }   // v116 caught watching the ball: he is a beat behind the cut
        // closeout when his man catches it
        var close = m.ball.pass && m.ball.pass.to === a;
        setT(d, qx, qz, close || dist(d, { x: qx, z: qz }) > 3 ? 'sprint' : 'run');
        d.lookAt = B; d.faceLook = true;
      }
    });
    m.user.cmd = m.user.cmd === 'steal' ? null : m.user.cmd;
  };
  // v89 where to meet a drive: walk along the way he is going (his direction now, bending to the rim, picking up speed) and
  // take the spot, a body's length ahead of the ball, that the defender's own legs reach in time, the earlier the better.
  // He never needs to be faster than the driver: giving ground toward the rim he has less far to run.
  var CUT_GAP = 0.8, CUT_EARLY = 0.1, SQ_IN = 0.75, CUT_STEP = 0.4;
  // v100 which way a defender thinks the drive is going: [x, z], or null while he hasn't seen it go yet. f: the way to the rim.
  // Bending toward the rim is what he expects. Going away from it, or across to the other side, is a change of direction, and
  // until he has seen that he runs to where the ball was going.
  // (SEE_GO: seconds to see a plain drive go; TURN_*: what is a turn, and how long until he has seen one, by his reaction time and P DEF; STEP_LO: how much of a push-off a poor P DEF gets going back)
  var SEE_GO = 0.14, TURN_MIN = 0.55, TURN_REACT = 0.6, TURN_PD = 0.12, STEP_LO = 0.5;
  MP._wayGoing = function (gd, d, a, pd, asp, fx, fz) {
    var m = this, dr = a.drive, w = gd.way;
    if (!w || w.dr !== dr && m.time - w.t > 1) w = gd.way = { dr: dr, t: m.time, x: 0, z: 0, seen: false, off: 0 };
    w.dr = dr; w.t = m.time;   // out of a crossover it's the same drive to him: he was still going the other way
    if (!w.seen && dr.t < Math.min(d.react, SEE_GO)) return null;
    var x = asp > 2 ? a.vx / asp : dr.dir ? dr.dir[0] : asp > 1 ? a.vx / asp : fx, z = asp > 2 ? a.vz / asp : dr.dir ? dr.dir[1] : asp > 1 ? a.vz / asp : fz;   // his first step says it before his speed does
    if (!w.seen) { w.seen = true; w.x = x; w.z = z; return [x, z]; }
    var now = Math.atan2(x * fz - z * fx, x * fx + z * fz), was = Math.atan2(w.x * fz - w.z * fx, w.x * fx + w.z * fz);   // the angle off the straight line to the rim, now and as he has it
    var news = Math.abs(now - was) > TURN_MIN && (now * was < 0 || Math.abs(now) > Math.abs(was) && (w.off || dr.t > 0.35));
    if (news) { if (!w.off) w.off = m.time; if (m.time - w.off < d.react * TURN_REACT + TURN_PD * (1 - pd)) return [w.x, w.z]; }
    if (w.off) { gd.push = null; w.n = (w.n || 0) + 1; }   // seen it: he pushes off again, the other way
    w.off = 0; w.x = x; w.z = z; return [x, z];
  };
  MP._cutSpot = function (d, a, hx, dd, way) {
    var sp = hyp(a.vx, a.vz), top = Math.max(sp, a.top * 0.8), v = sp, ux = way[0], uz = way[1];
    var x = a.x, z = a.z, st = 0.1, best = null, bc = 1e9, t, fx, fz, L;
    for (t = 0; t < 2; t += st) {
      fx = hx - x; fz = -z; L = hyp(fx, fz) || 1; fx /= L; fz /= L;
      if (best && L < 1.8) break;
      var sx = x + fx * Math.min(CUT_GAP, L * 0.6), sz = z + fz * Math.min(CUT_GAP, L * 0.6);
      // his time to that spot: from the speed he already has toward it, up to his top speed
      var ex = sx - d.x, ez = sz - d.z, D = hyp(ex, ez), v0 = D > 0.01 ? clamp((d.vx * ex + d.vz * ez) / D, -2, d.top) : 0, tv = (d.top - v0) / d.accel, dv = (d.top + v0) / 2 * tv;
      var need = D < 0.15 ? 0 : D < dv ? (Math.sqrt(v0 * v0 + 2 * d.accel * D) - v0) / d.accel : tv + (D - dv) / d.top;
      var c = Math.max(0, need - t) + t * CUT_EARLY;
      if (c < bc) { bc = c; best = [sx, sz]; }
      var k = 1 - Math.exp(-st * 3.2); ux += (fx - ux) * k; uz += (fz - uz) * k; L = hyp(ux, uz) || 1;
      v = Math.min(top, v + a.accel * st);
      x += ux / L * v * st; z += uz / L * v * st;
    }
    return best;
  };
  // how much the ball is there to be taken right now (0 .. about 1.5), as it really is: how near the defender is, where
  // the handler is keeping it, a crossover in front of him, a handle that just got loose, a dribble he keeps repeating
  MP._stealOpp = function (d, a) {
    var m = this, hd = a.hd, live = !!(hd && m.time - hd.last < 0.12), dd = dist(d, a);
    var close = clamp((1.6 - dd) / 0.7, 0, 1), o = 0.55 * (live ? m._exposed(a, d) : 0.8);
    if (live) {
      if (m.time - hd.crossT < 0.2 && hd.crossDep > 0.5) o += 0.55;
      if (m.time - hd.loose < 0.4) o += 0.5;
      o += Math.max(0, hd.spam - 1.5) * 0.14;
    }
    if (dd < 0.8) o += 0.15;
    if (a.drive) o *= 0.6;
    return o * close;
  };
  // a reach. Get it and it's a steal; miss and he is out of the play for a beat (and the more he reaches the more he fouls)
  MP._gamble = function (d, a, opp) {
    var m = this, G = m._guard(d), gd = d.gd, base = (g(d.a, 'steal') - g(a.a, 'dribble')), ps;
    if (opp == null) ps = clamp(0.2 + base / 100, 0.04, 0.5) * clamp(0.3 + m._stealOpp(d, a) * 0.95, 0.4, 1.5);     // your STEAL button: your timing is the read
    else ps = clamp((0.215 + base / 125) * (0.35 + opp), 0.03, 0.5);
    d.act = { type: 'pose', pose: 'reach', t: 0, T: 0.35, frame: 0 };
    if (m.R() < ps) { m._steal(d, a); return true; }
    var n = gd && gd.poss === m.possN ? gd.reaches : 0;
    if (gd) { gd.reaches = n + 1; gd.lungeT = m.time; }
    if (m.R() < 0.12 + 0.07 * n + (1 - G.st) * 0.06) { m._foul(d, a, 0); return false; }
    if (!(d.biteRec > 0)) d.react += 0.25;
    d.biteRec = 0.6;     // he lunged and missed: out of position for a moment
    return false;
  };
  MP._userSteal = function (d, H) { if (dist(d, H) < 1.7) this._gamble(d, H); else { d.act = { type: 'pose', pose: 'reach', t: 0, T: 0.3, frame: 0 }; } };
  // good defence that isn't a steal or a block: he stayed in front and the handler gave it up (stop), or he got beaten (beat)
  MP._defCredit = function (d, what, H) {
    var m = this; if (!d || !d.line) return;
    if (what === 'stop') {
      if (m.time - (d.stopT || -9) < 1.5) return;
      d.stopT = m.time; d.line.dstop++;
      m._ev('stop', { by: d.name, on: H && H.name, team: d.team, me: d.isMe });
      if (m.R() < (d.isMe ? 0.85 : 0.14)) m._feed((d.isMe ? 'You stay ' : d.name + ' stays ') + 'in front of ' + (H.isMe ? 'you' : H.name) + (H.isMe ? ': nothing there.' : ': he has to give it up.'), d.team);
    } else if (what === 'beat') { d.line.dbeat++; m._ev('beat', { by: H && H.name, on: d.name, team: H ? H.team : 1 - d.team }); }
  };
  MP._boxOut = function (d, a, hx) {
    var m = this, b = m.ball;
    if (b.st === 'loose') { var L = m._landing(); if (dist(d, L) < 3.2) { setT(d, L.x, L.z, 'sprint'); return; } }
    var vx = hx - a.x, vz = -a.z, l = hyp(vx, vz) || 1;
    setT(d, a.x + vx / l * 0.7, a.z + vz / l * 0.7, 'run'); d.lookAt = { x: hx, z: 0 };
  };
  MP._landing = function () {     // where the loose ball comes down to grabbing height
    var b = this.ball, vy = b.vy, y = b.y, t = 0, yr = 2.4;
    if (y > yr || vy > 0) { var disc = vy * vy + 2 * 9.8 * (y - yr); t = disc > 0 ? (vy + Math.sqrt(disc)) / 9.8 : 0; }
    return { x: clamp(b.x + b.vx * t, -BASE, BASE), z: clamp(b.z + b.vz * t, -SIDE, SIDE) };
  };

  // ------------------------------------------------------------------ the ball
  MP._ballTick = function (dt) {
    var m = this, b = m.ball, H = b.holder;
    if (m._pendingInbound && m.time >= m._pendingInbound.at) { var pi = m._pendingInbound; m._pendingInbound = null; m._inbound(pi.team, 'base'); return; }
    if (H) {
      b.st = 'held';
      b.x = H.x + H.fx * 0.25; b.z = H.z + H.fz * 0.25; b.y = H.y + (H.pose === 'dribble' || H.pose === 'dribwalk' || H.pose === 'dribrun' ? 0.6 : 1.0);
      // v93 a man who came down with it while his arms were up has it up there in his hands, then brings it in
      if (H.act && H.act.pose === 'reach') { H.reachT = (H.reachT || 0) + dt; b.x = H.x + H.fx * 0.12; b.z = H.z + H.fz * 0.12; b.y = H.y + (H.h || 2) * 1.12; if (H.reachT > 0.2 && H.y <= 0.02 && H.act.type === 'contest') H.act = null; } else H.reachT = 0;
      if (H.pose === 'handle' && H.hdl && H.hd) { var Q = H.hdl, PB = H.hd.B; b.x = H.x + (PB.rx * Q.bl + PB.fx * Q.bf) * 0.5; b.z = H.z + (PB.rz * Q.bl + PB.fz * Q.bf) * 0.5; b.y = 0.14 + Q.bh * 0.7; }
      return;
    }
    if (b.st === 'ref' && b.ref) {   // v11.5 a ref has it
      var rf = b.ref; b.x = rf.x + rf.fx * 0.3; b.z = rf.z + rf.fz * 0.3; b.y = rf.pose === 'give' ? 0.95 : 1.1; b.vx = b.vy = b.vz = 0; return;
    }
    if (b.st === 'refpass' && b.rp) {   // v11.5 the ref's bounce pass (or a short toss on the sideline)
      var RP = b.rp; RP.t += dt;
      var e0 = clamp(RP.t / RP.T, 0, 1), tx0 = RP.to.x + RP.to.fx * 0.25, tz0 = RP.to.z + RP.to.fz * 0.25;
      b.x = lerp(RP.ax, tx0, e0); b.z = lerp(RP.az, tz0, e0);
      if (RP.bounce) { var k0 = 0.55; b.y = e0 < k0 ? lerp(RP.ay, 0.12, e0 / k0) : 0.12 + (1.0 - 0.12) * Math.sin((e0 - k0) / (1 - k0) * Math.PI / 2); }
      else b.y = lerp(RP.ay, 1.1, e0) + 4 * e0 * (1 - e0) * (RP.h || 0.35);
      if (e0 >= 1) { b.rp = null; b.holder = RP.to; b.st = 'held'; b.last = RP.to; RP.to.hold = 0; RP.to.dribT = 0; }
      return;
    }
    if (b.st === 'pass' && b.pass) {
      var P = b.pass; P.t += dt;
      var e = clamp(P.t / P.T, 0, 1);
      // the receiver keeps moving: aim at where he is now as the pass arrives
      var tx = lerp(P.bx, P.to.x, e), tz = lerp(P.bz, P.to.z, e);
      b.x = lerp(P.ax, tx, e); b.z = lerp(P.az, tz, e);
      b.y = lerp(P.ay, 1.15, e) + 4 * e * (1 - e) * Math.max(0, P.apex - 1.15);
      if (P.pick && e > 0.55) {
        var o = P.pick; b.pass = null; o.line.stl++; P.from.line.tov++;
        b.holder = o; b.st = 'held'; b.last = o;
        m._feed((o.isMe ? 'You jump ' : o.name + ' jumps ') + 'the passing lane — steal!', o.team);
        m._ev('steal', { by: o.name, team: o.team, me: o.isMe });
        m.shot = 24; m.lastPass = null; return;
      }
      if (e >= 1) {
        b.pass = null; b.holder = P.to; b.st = 'held'; b.last = P.to; P.to.want = false;
        if (P.from && P.from.team === P.to.team && P.kind !== 'inbound' && P.kind !== 'tip') m.lastPass = { from: P.from, to: P.to, t: m.time };
        else m.lastPass = null;
        P.to.hold = 0; P.to.dribT = 0; P.to.think = 0.25 + m.R() * 0.3; P.to.aiN = 0; P.to.aiCool = 0;
        // v15.1: a shooter who catches it with room lets it go before the closeout gets there (that open look is what the
        // pass was for; hesitating is how the ball ended up going back and forth)
        if (P.to.team === m.off.team && P.kind !== 'inbound' && P.kind !== 'tip' && !(P.to.isMe && !m.autoMe)) {
          var ce = m._shotEV(P.to, 0.25);
          if (ce.c < 0.3 && (ce.three ? g(P.to.a, 'three') >= 72 : ce.d > 2.6 && g(P.to.a, 'mid') >= 76)) P.to.think = 0.08 + m.R() * 0.12;
          if (P.to.dumpT && m.time - P.to.dumpT < 2) { P.to.finishNow = true; P.to.think = 0; }   // v61 the dump-off: catch and go
        }
        if (P.kind === 'inbound' || P.kind === 'tip') { m.clockOn = true; m.shotOn = true; m.shot = Math.min(24, m.shot); }
        if (P.to.team !== m.off.team) { m._newPoss(P.to.team, 'advance'); }
      }
      return;
    }
    if (b.st === 'shot' && b.shot) {
      var S = b.shot; S.t += dt;
      var T = m.teams[S.by.team], hx = T.s * HX, e2 = clamp(S.t / S.T, 0, 1);
      var ex = hx - T.s * 0.05, ez = 0, ey = RIM + 0.12;
      b.x = lerp(S.ax, ex, e2); b.z = lerp(S.az, ez, e2);
      b.y = lerp(S.ay, ey, e2) + 4 * e2 * (1 - e2) * Math.max(0, S.apex - (S.ay + ey) / 2);
      if (e2 >= 1) { if (S.ft) m._ftLands(); else m._shotLands(); }
      return;
    }
    if (b.st === 'loose' || b.st === 'dead' || b.st === 'free') {
      b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < 0.12) { b.y = 0.12; b.vy = Math.abs(b.vy) * 0.55; b.vx *= 0.82; b.vz *= 0.82; if (b.vy < 0.6) b.vy = 0; }
      if (b.st === 'dead') return;
      // out of bounds (v134 one that was swatted flies on into the seats before it is blown dead, and the clock stays where it was)
      var sw = m._swatOf(), od = sw ? 1.3 : 0.1;
      if (sw && m.phase === 'live' && !sw.out && (Math.abs(b.x) > BASE + 0.1 || Math.abs(b.z) > SIDE + 0.1)) { sw.out = true; if (!m.street) m.clockOn = m.shotOn = false; }
      if (sw && sw.out && b.y < 0.2 && hyp(b.vx, b.vz) < 1) od = 0.1;   // v138 a soft block that dies just over the line never made the seats, and the game stood still
      if (Math.abs(b.x) > BASE + od || Math.abs(b.z) > SIDE + od) {
        var lt = b.last ? b.last.team : m.off.team;
        m._feed('Out of bounds — ' + (1 - lt === 0 ? 'home' : 'visitors') + ' ball.', 1 - lt);
        b.x = clamp(b.x, -BASE + 1, BASE - 1); b.z = clamp(b.z, -SIDE, SIDE);
        var left = m.shot; m._inbound(1 - lt, 'side'); if (sw) m.shot = clamp(left, 2, 24); return;
      }
      if (sw && sw.out) return;
      // rebounders go up for it
      var L = m._landing();
      m.all.forEach(function (p) { if (!p.act && p.crash !== false && dist(p, L) < 4.5 && !(p.team === m.off.team && !p.big && dHoop(p, m.teams[m.off.team].s * HX) > 6)) setT(p, L.x, L.z, 'sprint'); });
      var cand = [];
      m.all.forEach(function (p) {
        var hd = hyp(p.x - b.x, p.z - b.z), reachY = p.h + 0.45 + p.y + 0.5;
        if (hd < 0.95 && b.y < reachY && !(p.act && p.act.type === 'down') && !(sw && m._tooHot(p, b, sw, dt))) cand.push(p);
      });
      if (cand.length) {
        var tot = 0, w = cand.map(function (p) { var v = Math.pow(g(p.a, 'reb') / 60, 2) * (p.h / 2) * (0.7 + trait(p.pl, 'hustle') / 160) * (p.team === m.off.team ? 0.75 : 1) * (0.75 + (p.str || 50) / 200); tot += v; return v; });
        var r = m.R() * tot, win = cand[0];
        for (var i = 0; i < cand.length; i++) { r -= w[i]; if (r <= 0) { win = cand[i]; break; } }
        if (b.y > 1.4) { win.vy = 4.5; win.act = { type: 'pose', pose: 'reach', t: 0, T: 0.5, frame: 1 }; }
        b.holder = win; b.st = 'held'; b.last = win;
        var offR = win.team === m.off.team;
        win.line.reb++; if (offR) win.line.oreb++;
        if (m.ftS) m.ftS = null;
        if (sw && !m.street) { m.shot = offR ? Math.max(m.shot, 2) : 24; m.shotOn = true; if (offR) { m.off.stage = 'action'; win.think = 0.25; } m._feed((win.isMe ? 'You come' : win.name + ' comes') + ' up with the loose ball.', win.team); }   // v134 it never touched the rim: no new clock
        else if (offR) { m.shot = Math.max(m.shot, 14); m.shotOn = true; m.off.stage = 'action'; win.think = 0.4; m._feed(m.chase && m.chase.on && m.time - m.chase.id > 1.2 ? (win.isMe ? 'You beat ' : win.name + ' beats ') + 'everybody to the loose ball.' : (win.isMe ? 'You grab ' : win.name + ' grabs ') + 'the offensive board.', win.team); }
        else { m.shot = 24; m.shotOn = true; m._feed(m.chase && m.chase.on && m.time - m.chase.id > 1.2 ? (win.isMe ? 'You run ' : win.name + ' runs ') + 'down the loose ball.' : (win.isMe ? 'You pull ' : win.name + ' pulls ') + 'down the rebound.', win.team); }
        m._ev('rebound', { team: win.team, who: win.name, off: offR, me: win.isMe, loose: !!sw });
        m.lastPass = null;
        if (b.st === 'held' && m.phase !== 'live') m.phase = 'live';
      }
    }
  };

  // ------------------------------------------------------------------ you
  // what you can do right now: 'ball' (your ball: the dribble circle), 'drive' (you left the circle), 'off' (a teammate
  // has it and you're in the play), 'def' (your man is in the play), 'shot' (your meter), 'ft', 'busy', 'sim' (the game is
  // playing itself until it needs you), 'none'
  MP.userState = function () {
    var m = this, me = m.me, b = m.ball;
    if (!me || m.phase === 'final' || m.done) return 'none';
    if (me.act && me.act.type === 'shot' && me.act.user && !me.act.rel) return 'shot';
    if (me.act && me.act.type === 'ft' && me.act.user && !me.act.rel) return 'ft';
    if (m.phase !== 'live') return m.me && !m.autoMe ? 'sim' : 'none';
    if (b.holder === me) {
      if (!m._ctl(me)) return 'sim';                       // the walk-up is simulated
      if (me.act) return me.act.type === 'stepb' ? 'ball' : 'busy';
      return me.drive ? 'drive' : 'ball';
    }
    if (me.act && me.act.type === 'move') return 'busy';
    if (!m.fo.on && !m.mc) return 'sim';
    if (m.off && m.off.team === me.team) return 'off';
    return 'def';
  };
  MP.command = function (cmd, arg) {
    var m = this, me = m.me; if (!me) return false;
    var st = m.userState(), T = m.teams[me.team], D = m.teams[1 - me.team];
    if (st === 'ball' || st === 'drive') {
      if (me.act && me.act.type === 'stepb') { if (cmd === 'shoot') { me.act.then = 'shoot'; return true; } return false; }
      if (cmd === 'shoot') {
        var e = m._shotEV(me, me.hold < 0.6 ? 0.3 : 0), run = !!me.drive || !!(me.hd && me.hd.free && m._hdlOn(me) && hyp(me.vx, me.vz) > 3), kind = e.d < 1.7 || (run && e.d < 3.4) || (run && m._atRim(me, e.d)) ? 'layup' : 'jumper', up = run && me.canDunk && g(me.a, 'dunk') >= 70 && m._atRim(me, e.d, false, m._dunkFrom(me) + 1.2) && m._canLaunch(me, e.d, 1.2);   // v113 up: in range for his Dunk rating
        if ((up || (kind === 'layup' && me.canDunk && e.d < 2.7)) && (g(me.a, 'dunk') - 40) / 60 + (run ? 0.1 : -0.1) > m.R()) kind = 'dunk';
        if (run) me.src = kind === 'jumper' ? 'pullup' : 'drive'; else if (me.dribT) me.src = 'offdrib';
        me.drive = null; m._shoot(me, e, kind); return true;
      }
      if (cmd === 'drive' && st === 'ball') { m._hdlCommit(T, me, m._defOf(me), { dir: [0, 1] }); return true; }
      if (cmd === 'pass') { var to = T.p[arg]; if (to && to !== me) { var kick = !!me.drive; me.drive = null; m._passTo(me, to, kick ? 'kick' : 'pass'); return true; } }
    }
    if (st === 'off' && cmd === 'call') { m.user.call = 3; m._ev('call4ball', {}); var H = m.ball.holder; if (H && !H.isMe && m._laneClear(H, me) && m.R() < 0.75) H.think = Math.min(H.think, 0.05); return true; }
    if (st === 'off' && cmd === 'cut') {   // v13: go to the rim now; the handler looks for the cutter
      if (me.cutT > 0 || me.act) return false;
      me.cutT = 1.7; m.user.call = Math.max(m.user.call, 1.7);
      var H2 = m.ball.holder; if (H2 && !H2.isMe) H2.think = Math.min(H2.think, clamp(0.3 - 0.25 * H2.mind, 0.05, 0.55));   // v116 how quickly he sees you go is his IQ
      return true;
    }
    if (st === 'def' && cmd === 'steal') { m.user.cmd = 'steal'; return true; }
    if (st === 'def' && cmd === 'press') { m.user.tight = !m.user.tight; return true; }
    if (st === 'def' && cmd === 'contest') {
      if (!me.act) me.act = { type: 'contest', pose: 'reach', t: 0, T: 0.7, frame: 0, jumpAt: 0.05 };
      void D; return true;
    }
    return false;
  };
  // your player while you hold the ball: AI runs your legs only when you aren't steering
  MP._meTick = function () {};
  // the open look for each teammate (for the pass buttons)
  MP.passTargets = function () {
    var m = this, me = m.me; if (!me) return [];
    return m.teams[me.team].p.map(function (p, i) {
      if (p === me) return null;
      var od = 9; m._opp(p).p.forEach(function (o) { od = Math.min(od, dist(o, p)); });
      return { i: i, name: p.name, open: od, lane: m._laneClear(me, p), pos: p.pos, call: !!p.ask };
    }).filter(Boolean);
  };


  // ------------------------------------------------------------------ v13 your hands on the ball (Shine's dribble circle)
  // The finger in the grey circle is read by HR.Dribble (dribble.js). Here that becomes basketball:
  //   inside the circle  -> your weight and the ball follow the finger (hd.lat / hd.fwd, the ball out on that side)
  //   a change of direction -> a move (crossover, between the legs, behind the back, in-and-out, hesitation, snatch back)
  //   out of the circle  -> a committed drive the way the finger left (straight back = a step-back)
  //   lifting inside     -> a stationary dribble; you keep the ball and can start again
  // The defender reads every shift of weight exactly the way he reads an AI dribble move (_move3): he bites or he
  // doesn't, from your handle against his perimeter defence and composure, how tight he is and how often he has seen it.
  // If he bit and you go the other way he is wrong-footed (late, sometimes on the floor); if he didn't, he is still there.
  MP._ctl = function (p) {     // are you steering the ball right now?
    var m = this, off = m.off;
    return !!(p && p.isMe && !m.autoMe && m.padI && m.ball.holder === p && m.phase === 'live' && off && off.team === p.team && (off.stage === 'set' || off.stage === 'action' || (m.mc && (off.stage === 'advance' || off.stage === 'push'))));
  };
  function unit2(x, z) { var l = hyp(x, z); return l > 1e-6 ? [x / l, z / l] : [0, 0]; }
  MP._basis = function () {    // screen right / screen up on the floor (from the camera); straight at the rim without one
    var m = this, B = m.padB; if (B) return B;
    var s = m.me ? m.teams[m.me.team].s : 1; return { rx: 0, rz: s, fx: s, fz: 0 };
  };
  // v14: a computer-controlled handler's circle points at the rim: x = his right, y = toward the basket
  MP._rimBasis = function (H, x, z) {
    var s = this.teams[H.team].s, f = unit2(s * HX - x, -z); if (!f[0] && !f[1]) f = [s, 0];
    return { rx: -f[1], rz: f[0], fx: f[0], fz: f[1] };
  };
  // the finger: kind 'down' | 'move' | 'up', sx / sy in circle radii (right / up on the screen), B the camera basis
  MP.pad = function (kind, sx, sy, B) {
    var m = this, me = m.me, I = m.padI; if (!me || !I) return false;
    if (B && isFinite(B.rx + B.rz + B.fx + B.fz)) m.padB = B;
    if (kind === 'up') { I.up(); return true; }
    if (!m._ctl(me)) return false;
    if (me.act && me.act.type !== 'stepb') {   // v67 mid-spin, mid-gather: nothing to steer yet, but keep hold of the thumb so the next move starts from where it really is
      if (I.st !== 'idle' || kind === 'down') I.hold(sx, sy); return false;
    }
    if (m.mc && m.off && (m.off.stage === 'advance' || m.off.stage === 'push')) m.mc.bring = m.possN;   // v50: you took it over in the backcourt
    if (kind === 'down') return I.down(sx, sy);
    if (I.st === 'idle') { I.grab(sx, sy); return true; }   // v67 the ball arrived under a thumb already pushed out of the circle: you're going (this used to do nothing until you came back in)
    I.move(sx, sy); return true;
  };
  MP.padState = function () {  // for the circle on screen
    var m = this, I = m.padI, hd = m.hd; if (!I) return null;
    return { st: I.st, x: I.x, y: I.y, side: I.side, move: hd && hd.mv && m.time - hd.mv.t < 0.7 ? hd.mv.id : null, label: hd && hd.mv && m.time - hd.mv.t < 0.7 ? hd.mv.label : '', mt: hd && hd.mv ? hd.mv.t : 0,
      free: !!(hd && hd.free && m.me && m.me.hd === hd && m._hdlOn(m.me) && !m.me.drive && !m.me.act) };
  };
  // v14 (Shine): every player's handle is the same machine. H.hd is one spell with the ball: its own circle (hd.I, read by
  // HR.Dribble), its own idea of right and forward (hd.B: your screen, or the rim for a computer player) and the body and
  // ball worked out from them. Yours is fed by your thumb; theirs by HR.DribbleAI (see _aiTick below).
  MP._hdlOn = function (p) {
    var hd = p.hd; return !!(hd && this.ball.holder === p && this.time - hd.last < 0.12 && (!hd.user || this._ctl(p)));
  };
  MP._hdlStart = function (H, user) {
    var m = this, I = user ? m.padI : (H.padI || (H.padI = DRB.create())), sp = hyp(H.vx, H.vz), T = m.teams[H.team], hx = T.s * HX;
    var held = user && I.st !== 'idle' ? [I.rx, I.ry] : null;
    I.reset(H.hand < 0 ? -1 : H.hand > 0 ? 1 : (!user && H.tn && H.tn.side < 50 ? -1 : 1));   // v26: a fresh catch goes to his strong hand (lefties too)
    if (held) I.grab(held[0], held[1]);   // v67 your thumb was already down when the ball got to you: it stays yours
    var ax = H.x + H.vx * 0.18, az = H.z + H.vz * 0.18;
    var hd = H.hd = { I: I, user: !!user, B: user ? m._basis() : m._rimBasis(H, ax, az), last: m.time, on: false, lat: 0, fwd: 0, hl: 0, bl: 0.36 * I.side, bf: 0.15, bh: 1, ph: 0, dep: 1, depT: 0, low: 0.28, rise: 0,
      snap: 0, push: 0, st: 0, sv: 0, ax: ax, az: az, creep: 0, spam: 0, mv: null, fakeT: -9, fakeDir: null, crossT: -9, crossDep: 1, loose: -9, goEnd: null,
      sell: clamp((g(H.a, 'dribble') - 55) / 45, 0, 1.1) };
    if (user) {
      m.hd = hd; H.drive = null; H.ai = null;
      // the ball found you on the move (a break, a catch on the run): you're already attacking, the circle can take over
      var dh = dHoop(H, hx);
      if (sp > 3.4 && dh > 2.6 && !(m.mc && dh > 6 && !m._guarded(H, null, hx)) && (H.vx * (hx - H.x) + H.vz * -H.z) / (sp * (dh || 1)) > 0.5) H.drive = { t: 0.3, user: true, dir: [H.vx / sp, H.vz / sp], held: false, steer: null, auto: true };
    }
    H.hdl = m._hdlOut(H, 0);
    return hd;
  };
  MP._hdlTick = function (T, D, H, dt) {
    var m = this, I = m.padI, hd = H.hd, hx = T.s * HX, d0 = m._defOf(H);
    if (!I) return;
    if (!hd || !hd.user || m.time - hd.last > 0.12) hd = m._hdlStart(H, true);          // a new spell with the ball
    hd.last = m.time; m.hd = hd;
    var B = hd.B = m._basis();
    if (H.act) { if (hd.free && I.st !== 'idle') hd.gate = [I.rx, I.ry]; hd.free = false; hd.openT = 0; H.hdl = m._hdlOut(H, dt); return; }
    H.lookAt = { x: hx, z: 0 }; H.faceLook = true;
    if (m.mc && m._freeTick(T, H, hd, dt, hx)) { H.hdl = m._hdlOut(H, dt); return; }
    var evs = I.tick(dt), i, e;
    for (i = 0; i < evs.length; i++) {
      e = evs[i];
      if (e.type === 'in') { hd.on = true; H.dribT = 1; }
      else if (e.type === 'move') { if (m._hdlMove(H, d0, e, B) === false) return; }
      else if (e.type === 'commit') {
        // v69 out of one side and straight out of the other: that was a crossover, even if the thumb was too quick to read
        var sl = e.dir[0], ol = hd.backDir ? hd.backDir[0] * B.rx + hd.backDir[1] * B.rz : 0;
        if (hd.backDir && m.time - hd.backT < 0.3 && hd.crossT < hd.backT && e.dir[1] > -0.62 && sl * ol < 0 && Math.abs(sl) > 0.3 && Math.abs(ol) > 0.3) {
          I.side = sl > 0 ? 1 : -1;
          if (m._hdlMove(H, d0, { type: 'move', id: 'cross', side: I.side, dir: [I.side, 0], from: [-I.side, 0], amp: 0.9, speed: 6, q: 0.85 }, B) === false) return;
        }
        m._hdlCommit(T, H, d0, e); if (H.act) { H.hdl = m._hdlOut(H, dt); return; }
      }
      else if (e.type === 'back') { if (H.drive) { hd.backV = [H.vx, H.vz]; hd.backT = m.time; hd.backDir = H.drive.dir; m._hdlStop(H); } hd.on = true; }
      else if (e.type === 'hold') { var hs = settle(H); hd.on = false; hd.jx = hd.jz = 0; hd.ax = clamp(hs[0], -BASE + 0.8, BASE - 0.8); hd.az = clamp(hs[1], -SIDE + 0.6, SIDE - 0.6); hd.creep = 0; }   // you let go: he settles where he is
      else if (e.type === 'drop') { if (H.drive) H.drive.held = false; }
      else if (e.type === 'spin' && m._spinMove && m._spinMove(H, m._spinSide(H, e, B), false)) { H.hdl = m._hdlOut(H, dt); return; }   // v55.1 drawn
    }
    if (m.ball.holder !== H) return;
    hd.spam = Math.max(0, hd.spam - dt / 3);
    if (I.st === 'out' && !H.drive && !H.act && m._goAgain(H, hd, B, hx)) { m._hdlCommit(T, H, d0, { type: 'commit', dir: [I.x, I.y] }); if (H.act) { H.hdl = m._hdlOut(H, dt); return; } }
    if (H.drive) {
      if (I.st === 'out') { H.drive.held = true; H.drive.steer = m._rimPull(H, unit2(B.rx * I.x + B.fx * I.y, B.rz * I.x + B.fz * I.y), hx); }
      else { H.drive.steer = null; if (I.st === 'idle') H.drive.held = false; }
      m._userDrive(T, D, H, dt);
      if (m.ball.holder === H && !H.act) H.hdl = m._hdlOut(H, dt);
      return;
    }
    m._hdlBody(H, hd, dt, true);
    // a defender who bit sorts himself out if you just stay there
    if (d0 && d0.bite && d0.bite.usr && d0.bite.on && m.time - d0.bite.t > 0.8) d0.bite = null;
    H.hdl = m._hdlOut(H, dt);
  };
  // v67: the drive stopped (stood up, out of floor, a step-back) and your thumb is still out there. It used to be dead until
  // you came back into the circle; now he goes again when you point somewhere new, or after a beat the same way if there is floor
  MP._goAgain = function (H, hd, B, hx) {
    var I = hd.I, w = unit2(B.rx * I.x + B.fx * I.y, B.rz * I.x + B.fz * I.y), f = unit2(hx - H.x, -H.z), g0 = hd.goDir;
    if (I.y < -0.62 && w[0] * f[0] + w[1] * f[1] < 0.2) return false;                       // still pulled back: that is a step-back, once
    if (Math.abs(H.x + w[0] * 1.4) > BASE - 0.5 || Math.abs(H.z + w[1] * 1.4) > SIDE - 0.5) return false;
    return !g0 || w[0] * g0[0] + w[1] * g0[1] < 0.75 || this.time - (hd.stopT || -9) > 0.4;
  };
  // ---- v68 (Shine: "until someones in like guarding range of you you can dribble it up but then it becomes like dribble
  // mode"). With nobody guarding you the circle is a stick: you walk, jog or run with the ball, anywhere, and it is never a
  // drive. The moment a defender is in guarding range you gather it and the circle is the dribble circle again.
  // Is somebody guarding him? Close enough to play him, and not a man he has already gone past or put on the floor, nor one
  // who only happens to be near while he runs back on defence.
  MP._guarded = function (H, hd, hx) {
    var on = hd && hd.gd, mine = this._defOf(H), f = unit2(hx - H.x, -H.z), best = null, bk = 9;
    this._opp(H).p.forEach(function (d) {
      if (d.act && d.act.type === 'ankle' && on !== d) return;               // (froze him a moment ago: pushing out still blows by him)
      var x = d.x - H.x, z = d.z - H.z, k = hyp(x, z) || 0.01, cl = -((d.vx - H.vx) * x + (d.vz - H.vz) * z) / k;
      if (k > 1.4 && on !== d && ((d !== mine && !d.guardBall) || (d.vx * x + d.vz * z) / k > 2.2)) return;
      if (k < (on === d ? 3.1 : 2.3 + clamp(cl * 0.12, 0, 0.8)) && (k < 1.2 || (x * f[0] + z * f[1]) / k > -0.25) && k < bk) { bk = k; best = d; }
    });
    return best;
  };
  // returns true while the free dribble has him
  MP._freeTick = function (T, H, hd, dt, hx) {
    var m = this, I = hd.I, first = hd.openT == null, gd = hd.gd = m._guarded(H, hd, hx), down = I.st !== 'idle', r = hyp(I.rx, I.ry);
    if (gd) {
      if (first && r > 0.45 && dHoop(H, hx) > 12) { hd.gate = [I.rx, I.ry]; m._hdlStop(H); }   // picked up on the run under pressure in your own half: same thing
      hd.openT = 0;
      if (hd.free) {                                                      // he's on you: gather it, face him up
        hd.free = false; m._hdlStop(H); hd.on = down; hd.mv = { id: 'guard', label: 'DRIBBLE MODE', t: m.time };
        if (down) { hd.gate = [I.rx, I.ry]; I.hold(I.rx, I.ry); } else { I.q.length = I.ev.length = 0; }
      }
    } else hd.openT = first ? 9 : (hd.openT || 0) + dt;
    // the push that carried you up the floor is not a drive. Bring the thumb back in, or push somewhere new, and it is yours again
    var held = false;
    if (hd.gate) {
      if (!down) hd.gate = null;
      else if (r < 0.3 || hyp(I.rx - hd.gate[0], I.ry - hd.gate[1]) > 0.38) { var nx = I.rx, ny = I.ry; I.hold(hd.gate[0], hd.gate[1]); I.move(nx, ny); hd.gate = null; }   // read from where the thumb was
      else held = true;
    }
    if (gd || (held && hd.openT < 0.35)) {
      if (held) { I.hold(I.rx, I.ry); I.x = I.y = 0; m._hdlBody(H, hd, dt, true); }
      return held;
    }
    if (!hd.free) {
      // a drive stays a drive until it's over (or he has beaten the press with the whole floor left). A thumb resting near
      // the middle keeps its handle; one that is up, or pushing somewhere, has the floor
      if (H.drive ? !(H.drive.t > 0.8 && dHoop(H, hx) > 11) : !(first || (hd.openT >= 0.35 && (!down || r > 0.45)))) return false;
      H.drive = null; hd.gate = null; hd.free = true; hd.dir = null; m._hdlStop(H);
    }
    if (down) I.hold(I.rx, I.ry);
    I.q.length = I.ev.length = 0; I.x = I.y = 0; hd.on = false;
    if (down && r > 0.16) {
      var w = unit2(hd.B.rx * I.rx + hd.B.fx * I.ry, hd.B.rz * I.rx + hd.B.fz * I.ry), f = unit2(hx - H.x, -H.z), k = Math.min(1, r);
      if (k > 0.8 && dHoop(H, hx) < 4.2 && w[0] * f[0] + w[1] * f[1] > 0.5) {   // nobody there and he is running at the rim: he finishes
        hd.free = false; if (r > 1) I.st = 'out'; m._hdlCommit(T, H, m._defOf(H), { type: 'commit', dir: unit2(I.rx, I.ry) }); return false;
      }
      if ((!hd.dir || w[0] * hd.dir[0] + w[1] * hd.dir[1] < 0.6) && k > 0.4) H.burst = Math.max(H.burst || 0, 0.2);
      hd.dir = w; m._hdlBody(H, hd, dt, false);
      var la = 0.6 + 2.6 * k;
      setT(H, clamp(H.x + w[0] * la, -BASE + 0.6, BASE - 0.6), clamp(H.z + w[1] * la, -SIDE + 0.5, SIDE - 0.5), 'sprint');
      H.capV = stickCap(k); H.faceLook = false;
      var st = settle(H); hd.ax = clamp(st[0], -BASE + 0.8, BASE - 0.8); hd.az = clamp(st[1], -SIDE + 0.6, SIDE - 0.6);
    } else { hd.dir = null; m._hdlBody(H, hd, dt, true); }                 // stopped: he stands there with his dribble alive
    return true;
  };
  // what the screen shows while somebody is guarding you: who, and what a shot is worth right now
  MP.guardView = function () {
    var m = this, me = m.me, hd = me && me.hd;
    if (!m.mc || !hd || m.ball.holder !== me || m.phase !== 'live' || !m._ctl(me) || me.act || me.postUp || !m._hdlOn(me)) return null;
    return { free: !!hd.free, d: hd.gd || null, p: m._shotEV(me, 0).p };
  };
  // v67: close to the rim, a thumb pointing roughly at it means the rim (holding "up" used to run you past the basket)
  MP._rimPull = function (H, w, hx) {
    var dh = dHoop(H, hx), f = unit2(hx - H.x, -H.z), c = w[0] * f[0] + w[1] * f[1];
    var k = 0.85 * clamp((7 - dh) / 3.5, 0, 1) * clamp((c - 0.35) / 0.4, 0, 1);
    return k > 0 ? unit2(lerp(w[0], f[0], k), lerp(w[1], f[1], k)) : w;
  };
  // handling: the weight goes where the finger is. Shoulders first, hips a beat later, and (feet) the feet take a real
  // step once the lean is more than a shift of weight (the plant-and-brake movement does the rest)
  MP._hdlBody = function (H, hd, dt, feet) {
    var I = hd.I, B = hd.B, on = I.st === 'in', sx = on ? I.x : 0, sy = on ? I.y : 0, mag = hyp(sx, sy);
    // v62.2 (Shine: "make higher dribbling make dribbling slightly faster ... slow down lower attributes ... not too much"):
    // the weight gets there a touch quicker with a real handle and a touch slower with a loose one (about +-20%)
    var qk = 15 + 9 * Math.min(1, hd.sell || 0);
    hd.lat += (sx - hd.lat) * (1 - Math.exp(-dt * qk)); hd.fwd += (sy - hd.fwd) * (1 - Math.exp(-dt * qk));
    hd.hl += (sx - hd.hl) * (1 - Math.exp(-dt * (7 + 4 * Math.min(1, hd.sell || 0))));
    hd.low += ((on ? 0.62 + 0.38 * Math.min(1, mag) : 0.28) - hd.low) * (1 - Math.exp(-dt * 8));
    if (!feet) return;
    if (hd.jx || hd.jz) {                                                // v15 the step that goes with a move
      var kj = 1 - Math.exp(-dt * (5.5 + 3.5 * Math.min(1, hd.sell || 0))), sx2 = (hd.jx || 0) * kj, sz2 = (hd.jz || 0) * kj;
      hd.ax = clamp(hd.ax + sx2, -BASE + 0.8, BASE - 0.8); hd.az = clamp(hd.az + sz2, -SIDE + 0.6, SIDE - 0.6);
      hd.jx -= sx2; hd.jz -= sz2; if (Math.abs(hd.jx) + Math.abs(hd.jz) < 0.01) hd.jx = hd.jz = 0;
    }
    // how far a lean carries him: the handle. v62.2 (Shine: "the moves inside the grey circle go even farther like a real
    // drive"): an elite handle's move is a real attack the way it goes (about 1.2 m), a loose one a shift of weight (0.3 m)
    var reach = 0.3 + hd.sell * 0.85;
    if (on && mag > 0.74) hd.creep = Math.min(1, hd.creep + dt * 2.2); else hd.creep = Math.max(0, hd.creep - dt * 5);
    if (hd.creep > 0.5 && mag > 0.01) {                                 // a lean held right out: he works his way over, dribble by dribble
      var cs = (1.0 + 0.55 * hd.sell) * (hd.creep - 0.5) * 2 * dt;
      hd.ax = clamp(hd.ax + (B.rx * sx + B.fx * sy) / mag * cs, -BASE + 0.8, BASE - 0.8); hd.az = clamp(hd.az + (B.rz * sx + B.fz * sy) / mag * cs, -SIDE + 0.6, SIDE - 0.6);
    }
    var fl = hd.lat, ff = hd.fwd;
    if (on && this.time - (hd.cutT || -9) < 0.3) { fl = sx; ff = sy; }   // v69 off a crossover his feet go where the thumb is now, not where the lean has eased to
    if (!on) reach = 0;                                                  // v67 the thumb is up: the weight settles over his feet, the feet stay
    setT(H, clamp(hd.ax + (B.rx * fl + B.fx * ff) * reach, -BASE + 0.4, BASE - 0.4), clamp(hd.az + (B.rz * fl + B.fz * ff) * reach, -SIDE + 0.4, SIDE - 0.4), 'run');
    H.footT = this.time;   // his feet follow the ball straight away (_move)
  };
  // the ball and the numbers the sprite is drawn from (scene.js hands p.hdl to HR.Sprites.handle)
  MP._hdlOut = function (H, dt) {
    var m = this, hd = H.hd, I = hd.I, B = hd.B, sp = hyp(H.vx, H.vz), dr = H.drive;
    var on = I.st === 'in', q = H.hdl || (H.hdl = {});
    hd.snap *= Math.exp(-dt * 7); hd.push = Math.max(0, hd.push - dt * 3.2); hd.rise = Math.max(0, hd.rise - dt * 2.6);
    hd.go = clamp((sp - 1.1) / 1.9, 0, 1); hd.st = (hd.st + sp * dt / lerp(0.95, STRIDE.drivef, hd.go)) % 1;   // v91 go: how much of a run his legs are in hd.sv += (clamp(sp / 1.6, 0, 1) - hd.sv) * (1 - Math.exp(-dt * 10));
    var lat = hd.lat, fwd = hd.fwd, tb, tf;
    if (dr) {                 // the launch: everything goes with the first step
      var dx = dr.dir[0] * B.rx + dr.dir[1] * B.rz, dy = dr.dir[0] * B.fx + dr.dir[1] * B.fz, k = 1 - Math.exp(-dt * 16);
      hd.lat += (dx * 1.15 - hd.lat) * k; hd.fwd += (dy * 1.1 - hd.fwd) * k; hd.hl += (dx - hd.hl) * (1 - Math.exp(-dt * 10));
      hd.low += (1 - hd.low) * k; lat = hd.lat; fwd = hd.fwd;
      tb = Math.abs(dx) > 0.3 ? dx * 1.1 : I.side * 0.42; tf = 0.3 + dy * 0.5;
    } else {
      var sx = on ? I.x : 0, sy = on ? I.y : 0, tx = sx * 1.1;
      if (Math.abs(tx) < 0.36 && Math.abs(I.vx) < 1.2) tx = I.side * 0.36;      // at rest the ball sits in his hand by the hip
      tb = tx; tf = on ? sy * 0.8 : 0.15;
    }
    var kb = 1 - Math.exp(-dt * (16 + hd.sell * 12));
    hd.bl += (tb - hd.bl) * kb; hd.bf += (tf - hd.bf) * kb;
    // the bounce: quicker and lower the harder he's working it; through the middle the ball is down by the floor
    var fq = dr ? 3.2 : on ? 2.3 + Math.min(1.5, I.speed * 0.22) + Math.min(1, hyp(lat, fwd)) * 0.4 : 1.75;
    if (hd.rise > 0.35) hd.ph = 0;            // the hesitation holds it up top for a beat
    else hd.ph = (hd.ph + dt * fq) % 1;
    var bh = Math.pow(0.5 + 0.5 * Math.cos(hd.ph * Math.PI * 2), 0.8), ab = Math.abs(hd.bl), tmid = clamp((ab - 0.08) / 0.42, 0, 1);
    bh = Math.min(bh, 0.12 + 0.88 * tmid * tmid * (3 - 2 * tmid));
    hd.bh = bh;
    if (m.time > hd.depT) hd.dep = 1;
    q.lat = lat; q.fwd = fwd; q.hl = hd.hl; q.bl = hd.bl; q.bf = hd.bf; q.bh = bh; q.dep = hd.dep; q.low = hd.low; q.rise = hd.rise;
    q.snap = Math.min(1, hd.snap); q.push = hd.push; q.st = hd.st; q.sv = hd.sv; q.side = I.side;
    q.go = hd.go; if (sp > 0.4) { q.dx = (H.vx * B.rx + H.vz * B.rz) / sp; q.dy = (H.vx * B.fx + H.vz * B.fz) / sp; } else if (q.dx == null) { q.dx = 0; q.dy = 1; }
    // whose right and forward these numbers are in: null = already the screen's (yours); the scene turns the others
    q.B = hd.user ? null : B;
    return q;
  };
  // how easy the ball is to reach for: out in front of him toward the defender is easy, on the far hip or behind is not
  MP._exposed = function (H, d) {
    var hd = H.hd, B = hd.B, bx = B.rx * hd.bl + B.fx * hd.bf, bz = B.rz * hd.bl + B.fz * hd.bf;
    var u = unit2(d.x - H.x, d.z - H.z), toward = bx * u[0] + bz * u[1];
    return clamp(0.85 + toward * 0.55 - (hd.dep < 1 ? 0.3 : 0), 0.35, 1.4);
  };
  // a move the circle recognised. Returns false if it cost him the ball.
  MP._hdlMove = function (H, d, e, B) {
    var m = this, hd = H.hd, M = DRB.MOVES[e.id]; if (!M) return;
    var w = unit2(B.rx * e.dir[0] + B.fx * e.dir[1], B.rz * e.dir[0] + B.fz * e.dir[1]);
    var soft = !!e.soft, lab = soft ? '' : M.label;
    if (lab || !(hd.mv && hd.mv.label && m.time - hd.mv.t < 0.7)) hd.mv = { id: e.id, label: lab, t: m.time };   // a lean doesn't wipe the name of the move just made
    if (M.on === 'cross') {            // the ball changes hands: it has to come through low, and the body drops with it
      hd.ph = 0.42; hd.snap = Math.max(hd.snap, soft ? 0.25 : 0.4 + 0.6 * e.q); hd.dep = soft ? 1 : M.dep; hd.depT = m.time + 0.26; H.hand = e.side;
      hd.crossT = m.time; hd.crossDep = soft ? 1 : M.dep;
    }
    if (soft) { m._hdlFake(H, d, w, DRB.MOVES.lean, e.q * 0.6, e.amp); return; }   // just changing hands
    if (M.fake === 'freeze') hd.rise = 1;
    if (lab) m._ev('move', { who: H.name, move: e.id, label: lab, team: H.team, me: !!hd.user, q: e.q });
    // a loose handle under pressure can cost the ball: a move his rating isn't up to, a reach timed because the
    // defender has seen the same thing three times running
    if (M.on === 'cross' || M.on === 'turn') {
      hd.spam = Math.min(4, hd.spam + 1);
      if (d) {
        var drb = g(H.a, 'dribble'), tight = clamp((1.7 - dist(H, d)) / 1.0, 0, 1), bit = d.bite && d.bite.on;
        var fumble = (Math.max(0, M.need - drb) * 0.005 + Math.max(0, 62 - drb) * 0.003) * tight;
        if (fumble > 0 && m.R() < fumble * 2.2) hd.loose = m.time;                // it got away from him for a beat: there to be taken
        var lose = fumble + ((d.isMe && !m.autoMe) || bit || d.stun > 0 ? 0 : (0.016 + Math.max(0, hd.spam - 1 - 1.5 * Math.min(1, hd.sell || 0)) * 0.008) * Math.pow(g(d.a, 'steal') / 70, 2) * (1 - M.safe)) * tight;
        if (m.R() < lose) { m._steal(d, H); return false; }
      }
    }
    // v15 (Shine: "they shouldn't be stationary... each move should be feinting in a direction"): a computer player's
    // move carries his feet with it: a hard step the way the ball went and at his man, a stutter forward on the
    // hesitation, a real step back on the snatch-back. (Never into his man's chest.)
    var cutOn = M.on === 'cross' && !H.postUp;
    if (cutOn && hd.user) {            // v69 yours: the way the ball went, and up or back the floor with your thumb
      var Iu = hd.I, sd = e.side || (e.dir[0] >= 0 ? 1 : -1), gs = unit2(sd * Math.max(0.6, Math.abs(Iu.rx)), clamp(Iu.ry, -0.7, 0.9));
      m._crossFeet(H, hd, unit2(B.rx * gs[0] + B.fx * gs[1], B.rz * gs[0] + B.fz * gs[1]), e.q, null);
    }
    if (!hd.user) {
      var Tm = m.teams[H.team], ff = unit2(Tm.s * HX - hd.ax, -hd.az), PJ = m._dribP(H), kj = (0.55 + 0.4 * PJ.t.agi) * (0.8 + 0.45 * Math.min(1.1, hd.sell || 0)), jx, jz;   // v62.2 the handle carries it further
      if (M.fake === 'freeze') { jx = ff[0] * 0.65 * kj; jz = ff[1] * 0.65 * kj; }
      else if (M.fake === 'pull') { jx = w[0] * 0.95 * kj; jz = w[1] * 0.95 * kj; }
      else { jx = (w[0] * 0.9 + ff[0] * 0.4) * kj; jz = (w[1] * 0.9 + ff[1] * 0.4) * kj; }
      if (d && hyp(d.x - (hd.ax + jx), d.z - (hd.az + jz)) < 1.05) {
        if (M.fake === 'freeze') jx = jz = 0; else if (M.fake !== 'pull') { jx = w[0] * 0.9 * kj; jz = w[1] * 0.9 * kj; }
      }
      var jl = hyp(jx, jz);
      if (cutOn && jl > 0.2) m._crossFeet(H, hd, [jx / jl, jz / jl], e.q, jl);   // v69 the same plant and push-off you have
      else { hd.jx = (hd.jx || 0) + jx; hd.jz = (hd.jz || 0) + jz; }
    }
    m._hdlFake(H, d, w, M, e.q, e.amp);
  };
  // v69 the feet of a crossover. He plants (shorter with a better handle), then pushes off the way the ball went: harder
  // with a better handle, a faster man, a sharper move, and with more to push against if he was really going the other way.
  // Where the push carries him is where his feet settle unless the thumb takes him further, or out of the circle into a drive.
  MP._crossFeet = function (H, hd, dir, q, step) {
    var m = this, sell = Math.min(1, hd.sell || 0), bv = hd.backV && m.time - hd.backT < 0.3 ? hd.backV : null;
    var vin = Math.max(0, -(H.vx * dir[0] + H.vz * dir[1]), bv ? -(bv[0] * dir[0] + bv[1] * dir[1]) : 0);
    // v69.1 (Shine: "missing the slight pause of the cross, like drive plant cross" and "my character had a 67 dribble and
    // was flying"): the plant is a beat you can see, the ball coming across while he's stopped, and what he leaves with is
    // his handle: a loose one gets a step out of it, an average one a start, only a real one a burst.
    var v = H.top * (0.24 + 0.42 * sell) * (0.8 + 0.2 * clamp(q, 0, 1)) + 0.13 * vin * sell;
    if (step == null) step = 0.45 + 0.75 * sell + 0.1 * vin * sell;
    else step *= 0.6 + 0.4 * sell;
    H.plant = { t: 0.2 - 0.07 * sell + Math.min(0.04, 0.007 * vin), dx: dir[0], dz: dir[1], v: v, b: 0.08 + 0.22 * sell };
    hd.cutT = m.time; hd.jx = hd.jz = 0; hd.creep = 0;
    var px = H.x + dir[0] * step, pz = H.z + dir[1] * step, I = hd.I, B = hd.B, reach = 0.3 + (hd.sell || 0) * 0.85, on = I.st === 'in';
    if (hd.user) { px -= on ? (B.rx * I.x + B.fx * I.y) * reach : 0; pz -= on ? (B.rz * I.x + B.fz * I.y) * reach : 0; }
    else { px = hd.ax + dir[0] * step; pz = hd.az + dir[1] * step; }
    hd.ax = clamp(px, -BASE + 0.8, BASE - 0.8); hd.az = clamp(pz, -SIDE + 0.6, SIDE - 0.6);
  };
  // ---- v14 (Shine): the defender's read of a shift of weight. He sees what the handler has just done (never what is
  // coming) and decides whether it is real. P DEF is that judgement: a good perimeter defender buys fewer fakes, commits
  // less of his weight when he does, learns what this man likes faster and, once he has seen the same change of hands
  // from him a couple of times, is waiting for it. Nobody is immune: an elite handle selling it well still gets its bites.
  MP._guard = function (d) {
    return d.G || (d.G = { pd: clamp((g(d.a, 'perD') - 50) / 45, -0.25, 1), id: clamp((g(d.a, 'intD') - 50) / 45, -0.25, 1),
      st: clamp((g(d.a, 'steal') - 50) / 45, 0, 1), bk: clamp((g(d.a, 'block') - 50) / 45, -0.25, 1), comp: (trait(d.pl, 'composure') - 50) / 50 });
  };
  MP._hdlFake = function (H, d, w, M, q, amp) {
    var m = this, hd = H.hd; if (!d || d.stun > 0 || (d.act && d.act.type === 'ankle')) return;
    // v51 (Shine): you're steering your defender, so nobody decides whether you bit: you did or you didn't. Sliding hard
    // the way he was going when he crosses back is the bite, and your own momentum is what freezes or drops you
    if (d.isMe && m.mc && m.mc.man && !m.autoMe) {
      if ((M.on === 'cross' || M.on === 'turn') && dist(H, d) < 2.8) { var vu = -(d.vx * w[0] + d.vz * w[1]); m._ankle(d, H, [-w[0], -w[1]], vu * (0.75 + 0.35 * clamp(q, 0, 1))); }
      return;
    }
    var T = m.teams[H.team], hx = T.s * HX, f = unit2(hx - H.x, -H.z), old = d.bite && d.bite.on && d.bite.usr ? d.bite : null, G = m._guard(d);
    if (old) {
      // he was already leaning somewhere. Same way: nothing new to read. Another way: he's been had
      if (old.kind === 'side' && M.fake === 'side' && w[0] * old.dir[0] + w[1] * old.dir[1] > 0.3) { old.t = m.time; return; }
      m._wrongFoot(d, H, old);
    }
    if (hd.fakeDir && m.time - hd.fakeT < 0.18 && w[0] * hd.fakeDir[0] + w[1] * hd.fakeDir[1] > 0.6) return;   // the same shift, already read
    hd.fakeT = m.time; hd.fakeDir = w;
    var lr = w[0] * -f[1] + w[1] * f[0], fb = w[0] * f[0] + w[1] * f[1];
    var key = H.id + ':' + M.id + (Math.abs(lr) > Math.abs(fb) ? (lr > 0 ? 'r' : 'l') : (fb > 0 ? 'f' : 'b'));
    // what he remembers of this man doing this: it fades, and a sharper defender takes more from each look
    var S = d.seenU || (d.seenU = {}), s0 = S[key], seen = s0 ? Math.max(0, s0.n - (m.time - s0.t) / 6) : 0;
    S[key] = { n: Math.min(4, seen + 0.55 + 0.9 * Math.max(0, G.pd)), t: m.time };
    var sell = hd.sell * M.sell * (0.55 + 0.45 * clamp(q, 0, 1));
    var tight = clamp((1.8 - dist(H, d)) / 1.2, 0, 1);
    var pb = clamp(0.2 + sell * 0.55 - (G.pd - 0.11) * 0.42 - G.comp * 0.05 + tight * 0.15 - seen * 0.12 + (m.R() - 0.5) * 0.2, 0.02 + sell * 0.05, 0.85);
    var gd = d.gd;
    if (m.R() >= pb) {
      if (!(d.biteRec > 0)) d.bite = null;
      // he didn't buy it, and if he has seen this change of hands from him before he is already going there with it
      if (gd && M.on === 'cross' && seen >= 1.5 && G.pd > 0.3 && m.R() < 0.25 + 0.5 * G.pd) gd.jump = { x: w[0] * 0.42, z: w[1] * 0.42, until: m.time + 0.5 };
      return;
    }
    // he bites: his weight goes where the fake said (a disciplined man less far)
    var far = (0.8 + hd.sell * 0.85) * clamp(amp || 1, 0.6, 1) * (1.08 - 0.33 * Math.max(0, G.pd)), bt = { on: true, usr: true, kind: M.fake, dir: w, t: m.time, x0: d.x, z0: d.z };
    if (M.fake === 'freeze') { bt.x = -f[0] * 0.6; bt.z = -f[1] * 0.6; bt.relax = true; }        // he stands up / steps in
    else if (M.fake === 'pull') { bt.x = -f[0] * 0.9; bt.z = -f[1] * 0.9; }                      // he comes out after him
    else { bt.x = w[0] * far; bt.z = w[1] * far; }
    d.bite = bt; if (gd) gd.jump = null;
  };
  MP._wrongFoot = function (d, H, bite) {
    var m = this;
    bite.on = false;
    if (!(d.biteRec > 0)) d.react += 0.22;
    d.biteRec = 0.5;
    // bit hard and moving fast the wrong way: now and then his feet go (physics, not a rating; and not every time)
    var vt = d.vx * bite.dir[0] + d.vz * bite.dir[1];
    if (bite.kind === 'side') m._ankle(d, H, bite.dir, vt, bite.x0 != null ? (d.x - bite.x0) * bite.dir[0] + (d.z - bite.z0) * bite.dir[1] : null);   // v51: frozen with a stumble, or on the floor
  };
  // the finger left the circle: go. Straight back out of it is the step-back.
  MP._hdlCommit = function (T, H, d, e) {
    var m = this, hd = H.hd && m.time - H.hd.last < 0.3 ? H.hd : m._hdlStart(H, H.isMe && !m.autoMe), B = hd.B, hx = T.s * HX;
    var w = unit2(B.rx * e.dir[0] + B.fx * e.dir[1], B.rz * e.dir[0] + B.fz * e.dir[1]), f = unit2(hx - H.x, -H.z), cf = w[0] * f[0] + w[1] * f[1];
    var bite = d && d.bite && d.bite.on && d.bite.usr ? d.bite : null;
    if (bite) { if (bite.kind !== 'side' || w[0] * bite.dir[0] + w[1] * bite.dir[1] < 0.35) m._wrongFoot(d, H, bite); else bite.on = false; }
    hd.push = 1; hd.on = true; hd.creep = 0; H.dribT = 1; hd.mv = null; hd.goDir = w; hd.stopT = m.time;
    // v69 out of the circle off a crossover: the push-off is the first step of the drive, the way the thumb went
    if (H.plant) { H.plant.dx = w[0]; H.plant.dz = w[1]; }
    else if (m.time - (hd.cutT || -9) < 0.3) { var sp0 = hyp(H.vx, H.vz); H.vx = w[0] * sp0; H.vz = w[1] * sp0; }
    else if (hd.user) {
      // v69.1 any drive that sets off against the way he's still moving starts with a plant, crossover or not: he can't
      // go from one direction straight into the other. The more he's carrying, the longer the foot is down.
      var agst = -(H.vx * w[0] + H.vz * w[1]), sl2 = Math.min(1, hd.sell || 0);
      if (agst > 1) H.plant = { t: clamp(0.05 + 0.028 * agst, 0.08, 0.2 - 0.05 * sl2), dx: w[0], dz: w[1], v: Math.max(1.2, H.top * (0.2 + 0.25 * sl2)), b: 0.08 + 0.22 * sl2 };
    }
    // which way he went, for the man guarding him to remember
    if (d) { var lr = w[0] * -f[1] + w[1] * f[0], mem = d.mem || (d.mem = {}), mm = mem[H.id] || (mem[H.id] = { side: 0, n: 0 }); mm.side += ((lr > 0.2 ? 1 : lr < -0.2 ? -1 : 0) - mm.side) * 0.45; mm.n++; }
    if (!hd.user) {            // a computer player: his legs take it from here (_drive), the handle stays his body through the first step
      H.drive = { t: 0, ai: true, dir: w, end: hd.goEnd || 'rim', mode: hd.goMode || 'full', then: hd.goThen || null, tp: 0.45 + 0.3 * m.R(), xc: 0 }; H.burst = 0.34;
      hd.goMode = hd.goThen = null;
      // v171 the first step: what he leaves with is his handle (yours has always had its push)
      var k171 = Math.max(0, 0.5 + 1.5 * Math.min(1, hd.sell || 0) - (H.vx * w[0] + H.vz * w[1])); if (!H.plant) { H.vx += w[0] * k171; H.vz += w[1] * k171; }
      setT(H, clamp(H.x + w[0] * 3, -BASE + 0.4, BASE - 0.4), clamp(H.z + w[1] * 3, -SIDE + 0.4, SIDE - 0.4), 'sprint');
      m._ev('drive', { me: false, team: H.team, who: H.name, end: H.drive.end });
      return;
    }
    // straight back out of the bottom of the circle (as you see it) is the step-back, whatever the camera angle
    if (e.dir[1] < -0.62 && cf < 0.2) {
      H.act = { type: 'stepb', pose: 'stepback', t: 0, T: 0.44, frame: 0, dir: w, user: true }; H.burst = 0.25; H.plant = null;
      H.vx = H.vx * 0.3 + w[0] * 2.4; H.vz = H.vz * 0.3 + w[1] * 2.4;          // v14: the push off the front foot (the hop covers real ground)
      if (d) d.hopSee = m.time + 0.1 + 0.3 * (1 - Math.max(0, m._guard(d).pd)) + (d.biteRec > 0 || (d.bite && d.bite.on) ? 0.14 : 0);
      m._ev('move', { who: H.name, move: 'step', label: 'STEP-BACK', team: H.team, me: true });
      return;
    }
    H.drive = { t: 0, user: true, dir: w, held: true, steer: null };
    H.burst = 0.34;
    var v0 = H.vx * w[0] + H.vz * w[1], kick = Math.max(0, 1.2 - v0); H.vx += w[0] * kick; H.vz += w[1] * kick;   // v67 he goes when your thumb does: the push off the back foot
    m._ev('drive', { me: true, team: H.team });
  };
  MP._hdlStop = function (H) {      // the drive is over (you came back into the circle, got cut off, ran out of floor)
    var hd = H.hd, dr = H.drive;
    H.drive = null; if (!hd) return;
    var B = hd.B, hs = settle(H); hd.stopT = this.time; if (dr) hd.goDir = dr.dir;
    hd.ax = clamp(hs[0], -BASE + 0.8, BASE - 0.8); hd.az = clamp(hs[1], -SIDE + 0.6, SIDE - 0.6); hd.creep = 0;
    if (dr) { hd.lat = clamp(dr.dir[0] * B.rx + dr.dir[1] * B.rz, -1, 1); hd.fwd = clamp(dr.dir[0] * B.fx + dr.dir[1] * B.fz, -1, 1); hd.hl = hd.lat; }
  };

  // ------------------------------------------------------------------ v14 the computer's hands on the ball (Shine)
  // A computer-controlled handler works the same circle you do. HR.DribbleAI gives him a profile (who he is with the
  // ball, from his ratings, build and the coach's read of him) and, for each spell, a brain that moves a finger: sizing
  // his man up, a move that answers what the defender is doing, then the drive, the rise, a hop back for space, or
  // giving it up. Everything the finger does goes through HR.Dribble and the code above, so the body, the ball, the
  // fakes and the defender's read are exactly yours.
  MP._aiCtl = function (H) { return !!(H && DRB && DAI && (!H.isMe || this.autoMe)); };
  MP._dribP = function (H) {
    if (H.dp) return H.dp;
    var T = this.teams[H.team], info = T.plan && T.plan.info && T.plan.info[H.id], ty = info && info.ty && info.ty.type;
    return (H.dp = DAI.profile({ id: H.id, a: H.a, spd: H.spd, hIn: H.hIn, pos: H.pos, big: H.big, canDunk: H.canDunk, type: ty, composure: trait(H.pl, 'composure'), smart: H.mind * 0.7, tn: H.tn }));
  };
  // may he go to work on his man right now? (not straight after giving it up, and only so many times a touch)
  MP._aiMay = function (H, hot) {
    var m = this, off = m.off; if (!m._aiCtl(H)) return false;
    if (hot) return true;
    var lead = off && (off.iso || off.attack === H || off.target === H), P = m._dribP(H);
    return m.time >= (H.aiCool || 0) && (H.aiN || 0) < (lead ? 3 : P.t.hnd > 0.55 ? 2 : 1);
  };
  MP._aiStart = function (H, hot) {
    var m = this; if (!m._aiCtl(H)) return false;
    var hd = H.hd, fresh = hd && !hd.user && m.time - hd.last < 0.12;
    if (!fresh) hd = m._hdlStart(H, false);
    hd.ax = clamp(H.x + H.vx * 0.18, -BASE + 0.8, BASE - 0.8); hd.az = clamp(H.z + H.vz * 0.18, -SIDE + 0.6, SIDE - 0.6);
    hd.B = m._rimBasis(H, hd.ax, hd.az); hd.creep = 0; hd.jx = hd.jz = 0; hd.goEnd = hd.goMode = hd.goThen = null; hd.last = m.time;
    var P = m._dribP(H), B = DAI.create(P, m.R);
    H.ai = { B: B, t: 0, last: m.time, evs: null, hot: !!hot, hops: 0, passT: 0.35 };
    H.dribT = 1; H.drive = null; H.aiN = (H.aiN || 0) + 1; H.seqB = B;
    B.start(m._aiView(H));
    B.x = hd.I.st === 'in' ? hd.I.x : 0; B.y = hd.I.st === 'in' ? hd.I.y : 0;
    m._ev('spell', { who: H.name, team: H.team, style: P.style, hot: !!hot });
    return true;
  };
  // what he can see: his man (where he is, which way his weight is going, whether he just reached), the shot he has from
  // here, the lane, the sideline, the clock. All of it in his own frame: x = his right, y = toward the rim.
  MP._aiView = function (H) {
    var m = this, T = m.teams[H.team], hx = T.s * HX, hd = H.hd, ai = H.ai, d = m._defOf(H), f = unit2(hx - H.x, -H.z), r = [-f[1], f[0]];
    var V = { side: hd.I.side, d: null, clock: m.shot, hot: !!(ai && ai.hot), stage: H.drive ? 'out' : 'in', events: ai ? ai.evs : null, wall: 0, edge: 0, lane: m._driveLane(H, hx), hopped: !!(ai && ai.hops) };
    if (d) {
      var rx = d.x - H.x, rz = d.z - H.z, dd = hyp(rx, rz);
      if (dd < 4.2) {
        V.d = { x: rx * r[0] + rz * r[1], y: rx * f[0] + rz * f[1], vx: d.vx * r[0] + d.vz * r[1], vy: d.vx * f[0] + d.vz * f[1], dist: dd,
          off: d.stun > 0 ? 1 : d.biteRec > 0 ? 0.55 : 0, lunge: !!(d.gd && m.time - d.gd.lungeT < 0.5), froze: !!(d.bite && d.bite.on && d.bite.relax) };
        V.edge = H.top - d.top;
      }
    }
    var e = m._shotEV(H, 0);
    V.shot = { ev: e.ev - (e.three ? Math.max(0, 72 - g(H.a, 'three')) * 0.012 : 0) - (m._jumperOK && !m._jumperOK(H, e, e.d < 1.7 ? 'layup' : 'jumper') ? 0.8 : 0) - (m._slashOf && e.three && e.c > 0.05 ? 0.15 * m._slashOf(H) : 0), c: e.c, three: e.three, d: e.d };
    if (Math.abs(H.z + r[1] * 1.7) > SIDE - 0.7 || Math.abs(H.x + r[0] * 1.7) > BASE - 0.7) V.wall = 1;
    else if (Math.abs(H.z - r[1] * 1.7) > SIDE - 0.7 || Math.abs(H.x - r[0] * 1.7) > BASE - 0.7) V.wall = -1;
    return V;
  };
  MP._aiTick = function (T, D, H, dt) {
    var m = this, ai = H.ai, hd = H.hd, d0 = m._defOf(H), off = m.off;
    if (!hd || hd.user) { H.ai = null; return; }
    ai.t += dt; ai.last = m.time; hd.last = m.time;
    var I = hd.I, B = hd.B, V = m._aiView(H), out = ai.B.tick(dt, V), a = out.act, i, e;
    // eyes up: a man clearly open (a cutter, the roll man, you calling for it) gets the ball; he isn't dribbling for its own sake
    ai.passT -= dt;
    if (!a && ai.passT <= 0 && ai.B.phase !== 'gone') {
      ai.passT = 0.3;
      var bp = m._bestPass(T, H), passer = (g(H.a, 'pass') - 60) / 100;
      if (bp.p && bp.ev > (m.shot < 9 ? 1.08 : 1.24) - passer * 0.25 - 0.12 * tk(H, 'share') + 0.06 * Math.max(0, tk(H, 'iso'))) { m._aiEnd(H); m._passTo(H, bp.p, 'pass'); return; }
    }
    if ((ai.t > 6 || ai.B.t > 4.5 + 5 * ai.B.P.t.hnd) && !a) a = { type: 'reset' };
    if (a) {
      if (a.type === 'shoot') { var e0 = m._shotEV(H, 0); m._aiEnd(H); H.src = 'offdrib'; m._shoot(H, e0); return; }
      if (a.type === 'reset') { m._aiEnd(H, 'reset'); return; }
      if (a.type === 'hop') { m._aiHop(H, a.dir); return; }
      if (a.type === 'pump') { m._aiEnd(H, 'pump'); m._pump(H, { rd: true }); return; }   // v171
      if (a.type === 'go') { hd.goEnd = a.end; hd.goMode = a.mode; hd.goThen = a.then; }
    }
    if (out.down) { if (I.st === 'idle') I.down(clamp(out.x, -0.7, 0.7), clamp(out.y, -0.7, 0.7)); else I.move(out.x, out.y); }
    else if (I.st !== 'idle') I.up();
    var evs = ai.evs = I.tick(dt);
    for (i = 0; i < evs.length; i++) {
      e = evs[i];
      if (e.type === 'in') { hd.on = true; H.dribT = 1; }
      else if (e.type === 'move') { if (m._hdlMove(H, d0, e, B) === false) { H.ai = null; return; } }
      else if (e.type === 'commit') { m._hdlCommit(T, H, d0, e); m._aiEnd(H, 'go'); return; }
      else if (e.type === 'hold') { hd.on = false; hd.creep = 0; }
    }
    if (m.ball.holder !== H) { H.ai = null; return; }
    hd.spam = Math.max(0, hd.spam - dt / 3);
    m._hdlBody(H, hd, dt, true);
    if (d0 && d0.bite && d0.bite.usr && d0.bite.on && m.time - d0.bite.t > 0.8) d0.bite = null;
    H.hdl = m._hdlOut(H, dt);
    void off;
  };
  MP._aiEnd = function (H, why) {
    var m = this, ai = H.ai; H.ai = null; if (why !== 'go') H.seqB = null; if (!ai) return;
    if (why === 'reset') {
      var T = m.teams[H.team], d = m._defOf(H), lead = m.off && (m.off.iso || m.off.attack === H);
      H.think = 0.1 + m.R() * 0.2; H.aiCool = m.time + (lead ? 1.3 : 2.4);
      if (H.hd && H.hd.I.st !== 'idle') H.hd.I.up();
      // he tried his man and got nowhere: that's a stop for the defender
      if (d && ai.B.n >= 1 && !m._beaten(H, d, T.s * HX)) m._defCredit(d, 'stop', H);
      m._ev('spellend', { who: H.name, team: H.team, why: 'reset', n: ai.B.n, moves: ai.B.moves.slice() });
    } else m._ev('spellend', { who: H.name, team: H.team, why: why || 'end', n: ai.B.n, moves: ai.B.moves.slice(), end: H.drive && H.drive.end });
  };
  // the hop back (or to the side) for a jumper: the same step-back you have
  MP._aiHop = function (H, dir, how, want) {
    var m = this, hd = H.hd, live = hd && !hd.user && m.time - hd.last < 0.3, B = live ? hd.B : m._rimBasis(H, H.x, H.z), d = m._defOf(H);
    var w = unit2(B.rx * dir[0] + B.fx * dir[1], B.rz * dir[0] + B.fz * dir[1]), side = Math.abs(dir[0]) > 0.6;
    var bite = d && d.bite && d.bite.on && d.bite.usr ? d.bite : null;
    if (bite) { if (bite.kind !== 'side' || w[0] * bite.dir[0] + w[1] * bite.dir[1] < 0.35) m._wrongFoot(d, H, bite); else bite.on = false; }
    H.drive = null; H.dribT = 1;
    if (live) { hd.push = 1; hd.mv = null; }
    var hopV = 2.1 + 0.95 * clamp((g(H.a, 'dribble') - 55) / 38, 0, 1);   // v171 the room he gets off it is his handle
    H.act = { type: 'stepb', pose: 'stepback', t: 0, T: side ? 0.4 : 0.44, frame: 0, dir: w, ai: true, how: how || (side ? 'side' : 'step'), want: want || null }; H.burst = 0.25;
    H.vx = H.vx * 0.3 + w[0] * hopV; H.vz = H.vz * 0.3 + w[1] * hopV;          // the push off the front foot
    if (d) d.hopSee = m.time + 0.1 + 0.3 * (1 - Math.max(0, m._guard(d).pd)) + (d.biteRec > 0 || (d.bite && d.bite.on) ? 0.14 : 0);   // when his man recognises it
    if (H.ai) H.ai.hops++; else if (H.seqB) H.seqB.moves.push('snatch');
    m._ev('move', { who: H.name, move: side ? 'side' : how === 'snatch' ? 'snatch' : 'step', label: side ? 'SIDE-STEP' : 'STEP-BACK', team: H.team, me: false });
  };
  // he has landed: if the hop made the space, he rises; if his man stayed with him, there's no shot there
  MP._aiAfterHop = function (H, A) {
    var m = this, e = m._shotEV(H, 0), ai = H.ai, P = m._dribP(H), want = A && A.want, late = m.shot < 4 && e.c < 0.7;
    if (ai) {
      ai.last = m.time;
      if (e.c < 0.33 || late) { m._aiEnd(H, 'shot'); H.src = 'stepback'; m._shoot(H, e, 'jumper'); return; }
      ai.B.phase = 'read'; ai.B.wait = P.read; ai.B.n += 1; ai.B.x = 0; ai.B.y = 0; ai.B.q.length = 0; return;
    }
    // v15: a snatch-back out of a drive. If the jumper was the point of it (and it's there) he rises; if it was to
    // set up the next part of his combo, he goes straight back to work on his man
    var aff = e.three ? P.pull3 : P.pullMid, lim = want ? 0.36 + 0.12 * clamp((aff - 0.5) / 0.45, 0, 1) : 0.16;
    if (late || (e.d > 2.6 && e.c < lim && (want || aff > 0.55))) { H.seqB = null; H.src = 'stepback'; m._shoot(H, e, 'jumper'); return; }
    if (m._aiResume(H, 'snatch')) return;
    H.seqB = null; H.think = 0.2;
    var d = m._defOf(H); if (d) m._defCredit(d, 'stop', H);
  };
  // v15 (Shine: "size up drive snatch back into a double crossover"): the drive came back out and he still has moves
  // in him: the same brain picks the sequence up where it left off
  MP._aiResume = function (H, how) {
    var m = this, B = H.seqB; if (!B || !m._aiCtl(H) || m.ball.holder !== H) return false;
    var P = B.P, hd = H.hd;
    if (m.shot < 6 || B.n >= P.chain + 1 || B.t > 4 + 5 * P.t.hnd) { H.seqB = null; return false; }
    if (hd && !hd.user && m.time - hd.last < 0.3) { hd.I.reset(H.hand < 0 ? -1 : 1); hd.mv = null; hd.on = false; }
    else hd = m._hdlStart(H, false);
    hd.ax = clamp(H.x + H.vx * 0.18, -BASE + 0.8, BASE - 0.8); hd.az = clamp(H.z + H.vz * 0.18, -SIDE + 0.6, SIDE - 0.6);
    hd.B = m._rimBasis(H, hd.ax, hd.az); hd.creep = 0; hd.jx = hd.jz = 0; hd.goEnd = hd.goMode = hd.goThen = null; hd.last = m.time;
    H.ai = { B: B, t: 0, last: m.time, evs: null, hot: false, hops: 0, passT: 0.25 };
    H.dribT = 1; H.drive = null; H.think = 0;
    B.resume(m._aiView(H), how);
    m._ev('spell', { who: H.name, team: H.team, style: P.style, resume: how });
    return true;
  };
  // v15 (Shine: "slashers should size up, hesi, drive and cross if defenders over commit on the cutoff"): his man has got
  // in front of the drive, so he plants and takes it back across. Whether the defender goes with it is the defender's
  // P DEF against how hard he was moving to cut the drive off.
  MP._aiCounter = function (T, H, d, cs, over) {
    var m = this, hx = T.s * HX, dh = dHoop(H, hx) || 1, ux = (hx - H.x) / dh, uz = -H.z / dh, dr = H.drive, hd = H.hd;
    var w = unit2(ux * 0.6 + uz * cs, uz * 0.6 - ux * cs), old = [-uz * cs, ux * cs];
    dr.dir = w; dr.t = 0; dr.xc = (dr.xc || 0) + 1; dr.hit = false; dr.brush = null;
    H.vx *= 0.45; H.vz *= 0.45; H.burst = 0.3; H.hand = H.hand < 0 ? 1 : -1; H.wasH = true;
    if (hd) { hd.snap = 1; hd.ph = 0.42; hd.dep = 1; hd.crossT = m.time; hd.crossDep = 1; hd.push = 1; hd.mv = { id: 'cross', label: 'CROSSOVER', t: m.time }; hd.I.reset(H.hand < 0 ? -1 : 1); }
    if (H.seqB) { H.seqB.moves.push('xcut'); H.seqB.n += 1; }
    m._ev('move', { who: H.name, move: 'cross', label: 'CROSSOVER', team: H.team, me: false, drive: true });
    if (!d || d.stun > 0) return;
    var G = m._guard(d), sell = hd ? hd.sell : 0.5;
    var pb = clamp(0.28 + sell * 0.35 + over * 0.3 - (G.pd - 0.11) * 0.45 - G.comp * 0.05 + (m.R() - 0.5) * 0.2, 0.05, 0.85);
    if (m.R() < pb) m._wrongFoot(d, H, { on: true, usr: true, kind: 'side', dir: old, t: m.time });
  };
  // standing with it, not attacking anybody: the same live handle at rest (or rocking, while he sizes his man up)
  MP._aiIdle = function (H, dt) {
    var m = this, sp = hyp(H.vx, H.vz), hd = H.hd, fresh = !!(hd && !hd.user && m.time - hd.last < 0.12);
    if (H.act) return;     // v14.1 (Shine: "bring my size up animation back"): a size-up plays Shine's posed sizeup frames
    if (sp > (fresh ? 1.9 : 1.2) || (H.hold < 0.35 && !H.dribT)) return;      // on the move it's the ordinary dribble strides
    if (!fresh) hd = m._hdlStart(H, false);
    hd.last = m.time; hd.B = m._rimBasis(H, H.x, H.z);
    var I = hd.I;
    if (I.st !== 'idle') I.up();
    I.tick(dt);
    m._hdlBody(H, hd, dt, false);
    H.hdl = m._hdlOut(H, dt);
  };
  function turnTo(dir, to, max) {   // rotate a unit vector toward another by at most max radians
    var a = Math.atan2(dir[1], dir[0]), b = Math.atan2(to[1], to[0]), da = b - a;
    while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    a += clamp(da, -max, max); return [Math.cos(a), Math.sin(a)];
  }
  // your drive. It goes the way you left the circle, turns the corner for the rim once the first steps are down, and
  // ends in a finish at the rim, in contact, or back in your hands when you bring the finger back inside.
  var WALL_T = 1.6;
  MP._userDrive = function (T, D, H, dt) {
    var m = this, hx = T.s * HX, dr = H.drive; dr.t += dt;
    var dh = dHoop(H, hx), f = [(hx - H.x) / (dh || 1), -H.z / (dh || 1)], sp = hyp(H.vx, H.vz);
    if (dr.steer) dr.dir = turnTo(dr.dir, dr.steer, (4 + 2 * Math.min(1, H.hd ? H.hd.sell : 0.4)) * dt);   // finger still out there: it bends the line. v67: as fast as his feet can really turn it (they set the limit in _move), quicker with a better handle
    else if (dr.t > 0.3 && dr.dir[0] * f[0] + dr.dir[1] * f[1] > -0.35) dr.dir = turnTo(dr.dir, f, 2.3 * dt);   // turn the corner
    var dir = dr.dir, cf = dir[0] * f[0] + dir[1] * f[1];
    // a defender square in the way: that's contact, and what comes of it (the same odds as an AI drive)
    var wall = null, wd = 9;
    D.p.forEach(function (d) {
      var rx = d.x - H.x, rz = d.z - H.z, fw = rx * dir[0] + rz * dir[1], lat = rx * dir[1] - rz * dir[0];
      if (fw > 0 && fw < 1.2 && Math.abs(lat) < 0.6 && d.stun <= 0 && !(d.act && d.act.type === 'ankle') && fw < wd) { wd = fw; wall = d; }
    });
    // v89 (Shine: "a weird bump mechanic ... it was just that they should cut you off"): running into him is one knock.
    // Keep pushing and he is simply in the way: you go no further through him, with no more knocks, fouls or strips.
    if (wall && wd < 0.8 && H.wallT != null && m.time - H.wallT < WALL_T) {
      H.wallT = m.time;
      var inw = H.vx * dir[0] + H.vz * dir[1], ww = Math.max(0, wall.vx * dir[0] + wall.vz * dir[1]) + Math.max(0, wd - 0.62) * 6;
      if (inw > ww) { H.vx -= dir[0] * (inw - ww); H.vz -= dir[1] * (inw - ww); }
    } else if (wall && wd < 0.62 && !dr.hit && dr.t > 0.12 && m._through(H, wall, dir, sp)) {
      // v90 through him: the drive goes on
    } else if (wall && wd < 0.62 && !dr.hit && dr.t > 0.12) {
      dr.hit = true; dr.hitT = dr.t; H.wallT = m.time;
      var dsp = hyp(wall.vx, wall.vz), sEdge = clamp(((H.str || 60) - (wall.str || 60)) / 100, -0.2, 0.3);
      H.vx *= 0.35 + sEdge; H.vz *= 0.35 + sEdge;
      if (dsp < 1.0 && sp > 4 && m.R() < 0.035) { m._offFoul(H, wall); return; }                                   // he was set: charge
      if (dsp >= 1.4 && m.R() < 0.14) { m._foul(wall, H, m.fouls[wall.team] >= 4 ? 2 : 0); return; }              // still moving: blocking foul
      if (m.R() < (0.035 + Math.max(0, 70 - g(H.a, 'dribble')) * 0.002) * (1 - sEdge)) { m._steal(wall, H); return; }   // stripped in traffic
    }
    if (dr.hit && dr.t - dr.hitT > 0.5) dr.hit = false;
    setT(H, clamp(H.x + dir[0] * 3, -BASE + 0.4, BASE - 0.4), clamp(H.z + dir[1] * 3, -SIDE + 0.4, SIDE - 0.4), 'sprint');
    // at the rim: finish (your meter rides the jump as always)
    if (dh < (H.canDunk && g(H.a, 'dunk') >= 60 ? 2.65 : 2.35) && cf > 0.2 && T.s * (H.x - hx) < 0.3) {
      var help = null;
      D.p.forEach(function (d) { if (d !== m._defOf(H) && dist(d, H) < 1.6) help = d; });
      var dunk = H.canDunk && (g(H.a, 'dunk') - 40) / 60 + (help ? -0.3 : 0.15) + 0.22 * tk(H, 'dunk') > m.R();
      H.drive = null; H.src = 'drive'; m._shoot(H, m._shotEV(H, 0), dunk ? 'dunk' : 'layup');
      return;
    }
    // it ends when there's no floor left, when he's been stood up, or when a drive nobody is steering has gone nowhere
    var edge = (Math.abs(H.x + dir[0] * 0.9) > BASE - 0.5 && dir[0] * H.x > 0) || (Math.abs(H.z + dir[1] * 0.9) > SIDE - 0.5 && dir[1] * H.z > 0);
    if (edge || (dr.t > 0.7 && sp < 0.9) || (!dr.held && cf < 0.3 && dr.t > 0.9) || dr.t > 5) m._hdlStop(H);
  };

  // ------------------------------------------------------------------ v13 does the game need you? (Shine's possession sim)
  // The engine always plays every second of the game. What changes is whether you are in it: when none of these is true
  // the UI runs the clock fast and you watch; the moment one becomes true it drops to real time and hands you the controls.
  MP._openness = function (p) { var od = 9; this._opp(p).p.forEach(function (o) { od = Math.min(od, dist(o, p)); }); return od; };
  MP._involved = function () {
    var m = this, me = m.me, b = m.ball, off = m.off; if (!me || m.autoMe) return '';
    if (me.act && (me.act.type === 'shot' || me.act.type === 'ft') && me.act.user) return 'shot';
    if (m.phase === 'ft') return m.ftS && m.ftS.by === me && b.holder === me ? 'ft' : '';
    if (m.phase !== 'live' || !off || m._pendingInbound) return '';
    var H = b.holder, live = off.stage === 'set' || off.stage === 'action', hx, P = b.pass;
    if (off.team === me.team) {
      hx = m.teams[me.team].s * HX;
      if (H === me) return live ? 'ball' : '';
      if (b.st === 'pass' && P && P.to === me) return !live && (P.kind === 'inbound' || P.kind === 'outlet' || P.kind === 'tip') ? '' : 'pass';
      if (b.st === 'shot') return (b.shot && b.shot.by === me) ? 'shot' : dHoop(me, hx) < 4.6 ? 'board' : '';
      if (b.st === 'loose') return dist(me, m._landing()) < 3.6 ? 'board' : '';
      if (!live) return '';
      if (off.target === me) return 'play';                                   // the play is for you
      if (off.cutter === me || me.cutT > 0) return 'cut';
      if (off.screen && off.screen.by === me) return 'screen';                // you're in the two-man game
      if (off.rollTo === me && m.time < off.rollUntil) return 'roll';
      if (me.post) return 'post';
      if (m.user.call > 0) return 'call';
      if (H && H.drive) { var md = m._defOf(me); if (md && dist(md, H) < 2.8) return 'kick'; }   // your man went to help: the kick-out is yours
      if (H && !H.act && dist(H, me) < 7.5 && dHoop(me, hx) < 8.8 && m._openness(me) > 2.5 && m._laneClear(H, me)) return 'open';
      return '';
    }
    var a = m._manOf(me); hx = m.teams[1 - me.team].s * HX;
    if (!a) return '';
    if (b.st === 'shot') return (b.shot && b.shot.by === a) || dHoop(me, hx) < 4.6 ? 'board' : '';
    if (b.st === 'loose') return dist(me, m._landing()) < 3.6 || dHoop(me, hx) < 4 ? 'board' : '';
    if (H === a) return live || dHoop(a, hx) < 10.6 ? 'man' : '';              // your man has it (once he's brought it into range)
    if (!live) return '';
    if (b.st === 'pass' && P && P.to === a) return 'man';
    if (off.target === a || off.cutter === a || a.cutT > 0 || a.post || (off.screen && off.screen.by === a)) return 'manplay';
    if (H && H.drive && dist(me, H) < 3.4 && dHoop(me, hx) < dHoop(H, hx) + 1) return 'help';   // the drive is coming at you
    if (b.st === 'pass' && P) { var t = segT(me.x, me.z, b.x, b.z, P.bx, P.bz); if (t.d < 1.3) return 'lane'; }
    return '';
  };
  MP._focusTick = function (dt) {
    var m = this, fo = m.fo, why = m._involved();
    if (why) {
      if (!fo.on || fo.why !== why) { var was = fo.on; fo.on = true; if (!was) fo.since = m.time; fo.why = why; m._ev('focus', { on: true, why: why, fresh: !was }); }
      fo.cool = why === 'shot' || why === 'board' ? 0.5 : 0.9;
    } else if (fo.on) {
      fo.cool -= dt;
      if (fo.cool <= 0 || m.phase !== 'live') { fo.on = false; fo.why = ''; m._ev('focus', { on: false }); }
    }
  };
  MP.focus = function () { return this.fo; };

  // ------------------------------------------------------------------ results
  MP.result = function () {
    var m = this;
    return { us: m.score[0], them: m.score[1], ot: m.ot, players: m.all.map(function (p) { return { id: p.id, team: p.team, isMe: p.isMe, pl: p.pl, line: p.line, sec: p.sec || 0, pm: p.pm || 0 }; }) };
  };
  MP.view = function () {
    var m = this;
    return { quarter: m.quarter, clock: m.clock, shot: m.shot, shotOn: m.shotOn && m.clock > m.shot, score: m.score.slice(), poss: m.off ? m.off.team : null, phase: m.phase, ot: m.ot };
  };
  // write the finished game into the career's GameSession and let it book the result (save format unchanged)
  MP.applyTo = function (s) {
    var m = this;
    s.press = m.press ? Object.assign({}, m.press) : null;
    s.live = true; s.gradeK = m.gradeK || Math.max(1, Math.min(6, 720 / m.qlen)); s.score = { us: m.score[0], them: m.score[1] }; s._ot = m.ot; s.quarter = Math.min(4, m.quarter); s.clock = '0:00';
    var L = s.myLine || (s.myLine = {}), me = m.me;
    if (me) ['pts', 'reb', 'oreb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'dstop', 'dbeat', 'dfga', 'dfgm'].forEach(function (k) { L[k] = me.line[k] || 0; });   // v14: the last four are your defence beyond steals and blocks (the grade reads them; they are not saved)
    s.box = {};
    // v89: everybody who played (the reserves who checked in too), and how long each of them was on the floor: the
    // box score's minutes are the real ones
    var sec = { us: {}, them: {} }, pm = { us: {}, them: {} }, tot = 0;
    m.result().players.forEach(function (p) {
      if (!p.isMe && p.line.pts > 0 && s._credit) s._credit(p.pl, p.line.pts);
      if (p.sec > 0) { sec[p.team === 0 ? 'us' : 'them'][p.isMe ? 'me' : p.id] = p.sec; tot += p.sec; pm[p.team === 0 ? 'us' : 'them'][p.isMe ? 'me' : p.id] = p.pm || 0; }
    });
    s.floorSec = tot > 0 && !m.street ? sec : null; s.floorPM = s.floorSec ? pm : null;   // v138: and the score while each of them was out there
    s.pending = null;
    return s._finish();
  };
  MP.ballInSprite = function (p) { return !!BALL_IN_SPRITE[p.pose]; };

  // after a made basket the live tick keeps players moving until the inbound starts
  var _lt = MP._liveTick;
  MP._liveTick = function (dt) {
    if (this._pendingInbound) {   // trot back the other way
      var m = this, scorer = m.teams[1 - m._pendingInbound.team];
      scorer.p.forEach(function (p) { setT(p, lerp(p.x, -scorer.s * HX * 0.5, 0.5), p.z * 0.7, 'jog'); p.lookAt = { x: m.ball.x, z: m.ball.z }; });
      m.teams[m._pendingInbound.team].p.forEach(function (p) { p.lookAt = { x: m.ball.x, z: m.ball.z }; });
      return;
    }
    _lt.call(this, dt);
  };


  // ------------------------------------------------------------------ v48 (Shine): STREET 1v1
  // "1v1ing your teammate will make it a actual 1v1 on a concrete court with a crowd around you guys". new Match({ us: [you],
  // them: [him], street: { to: 11, loser: false } }) plays a real 1v1 with everything the live game has (the dribble circle,
  // the size-up, his DribbleAI, the shot meter, contests, blocks, boards), under street rules:
  //   one hoop: every possession starts with a check at the top of the key, both players square, the defender hands it over.
  //   1s and 2s (a shot from behind the arc is worth 2), make it take it (or loser's ball with street.loser), first to `to`.
  //   v71: no rebounding. A miss (or a block) is the other man's ball. A steal is "take it back": play stops, he checks it.
  //   a foul is called by the man who got hit: his ball. Out of bounds or the shot clock (14 s): the other man's ball.
  // The street court only has the one rim, so each check turns both teams round (T.s) to attack +HX. Nobody is moving
  // and the ball is dead at that moment, so the engine never sees the switch; the scene cuts on the 'check' event.
  //   v89 the 1V1 LAB (street.only = a team): that man is on offense every time, whatever ends the possession.
  var ST_SC = 14;
  function stOnly(m) { return m.street && m.street.only != null ? m.street.only : null; }
  // "Your ball." / "His ball.": who the rules give it to (team t), or in the lab the man who always has it
  function stBall(m, t) { var o = stOnly(m), p = m.teams[o != null ? o : t].p[0]; return o != null && o !== t ? (p.isMe ? 'Your ball again.' : p.name + "'s ball again.") : (p.isMe ? 'Your ball.' : p.name + "'s ball."); }
  MP._check = function (team, why) {
    var m = this, T = m.teams[team], D = m.teams[1 - team], b = m.ball;
    T.s = 1; D.s = -1;
    m.phase = 'check'; m.pt = 0; m.clockOn = false; m.shotOn = false; m.shot = ST_SC; m._pendingInbound = null; m._stCheck = null; m.endAfterShot = false;
    b.pass = null; b.shot = null; b.shotUp = false; b.vx = b.vy = b.vz = 0;
    m.all.forEach(function (p) { p.act = null; p.drive = null; p.bite = null; p.ai = null; p.seqB = null; p.stun = 0; p.vx = p.vz = p.vy = 0; p.y = 0; p.hold = 0; p.oob = false; p.burst = 0; p.crash = false; p.want = false; });
    if (m.padI && m.padI.up) { try { m.padI.up(); } catch (e) {} }
    m.hd = null;
    var O = T.p[0], d = D.p[0], z0 = (m.R() - 0.5) * 1.4;
    O.x = HX - 8.5; O.z = z0; d.x = HX - 6.95; d.z = z0 * 0.7;
    setT(O, O.x, O.z, 'walk'); setT(d, d.x, d.z, 'walk');
    O.fx = 1; O.fz = 0; d.fx = -1; d.fz = 0; O.lookAt = d; d.lookAt = O;
    m._newPoss(team, 'check'); m.off.stage = 'set'; m.off.t = 0; m.off.iso = true;
    b.holder = d; b.st = 'held'; b.last = d; b.x = d.x - 0.3; b.z = d.z; b.y = 1.0;
    m.lastPass = null;
    m._ev('check', { team: team, why: why || '', me: !!O.isMe });
  };
  MP._checkTick = function () {
    var m = this, off = m.off; if (!off) return;
    var O = m.teams[off.team].p[0], d = m.teams[1 - off.team].p[0];
    O.lookAt = d; d.lookAt = O;
    if (m.pt > 1.05 && m.ball.holder === d) {   // "check": he bounces it over, it's live the moment it's in your hands
      m._passTo(d, O, 'check');
      m.phase = 'live'; m.clockOn = true; m.shotOn = true; m.shot = ST_SC; m.clock = 99999;
      O.think = 0.5 + m.R() * 0.4;
    }
  };
  // play stops; the new offense checks it up top in a moment
  MP._stTake = function (team, why) {
    var m = this; if (stOnly(m) != null) team = stOnly(m);
    m._stCheck = { team: team, at: m.time + (why === 'make' ? 1.35 : 1.0), why: why };
    m.clockOn = false; m.shotOn = false;
    m.all.forEach(function (p) { p.act = null; p.drive = null; p.ai = null; p.bite = null; setT(p, p.x + p.vx * 0.2, p.z + p.vz * 0.2, 'walk'); p.lookAt = { x: m.ball.x, z: m.ball.z }; });
    m._ev('stop', { team: team, why: why });
  };
  MP._stFinal = function (team) {
    var m = this, W = m.teams[team].p[0];
    m.phase = 'final'; m.pt = 0; m.clockOn = false; m.shotOn = false; m._stCheck = null;
    m._feed((W.isMe ? 'You win it ' : W.name + ' wins it ') + m.score[team] + '-' + m.score[1 - team] + '.', team);
    m._ev('buzzer', { final: true, street: true, team: team });
    m.all.forEach(function (p) { p.act = p === W ? { type: 'pose', pose: 'celebrate', t: 0, T: 2.4, frame: 0 } : null; p.drive = null; p.ai = null; });
  };
  var stTick0 = MP.tick;
  MP.tick = function (dt) {
    var m = this;
    if (m.street && !m.done) {
      if (m.phase === 'check') m._checkTick(dt);
      if (m._stCheck && m.time >= m._stCheck.at) { var c = m._stCheck; m._stCheck = null; m._check(c.team, c.why); }
    }
    stTick0.call(this, dt);
  };
  var stJump0 = MP._setupJump;
  MP._setupJump = function () { if (this.street) { this._check(this.street.first != null ? this.street.first : (this.R() < 0.5 ? 0 : 1), 'start'); return; } stJump0.call(this); };
  var stLive0 = MP._liveTick;
  MP._liveTick = function (dt) {
    var m = this;
    if (m.street) {
      if (m._stCheck || m.phase !== 'live') return;
      var off = m.off, b = m.ball, H = b.holder;
      if (off && H && H.team !== off.team) { m._feed(stOnly(m) != null ? 'Stripped. ' + stBall(m, H.team) : H.isMe ? 'Your ball. Take it back.' : H.name + "'s ball.", H.team); m._stTake(H.team, 'stop'); return; }
      if (off && (b.st === 'loose' || b.st === 'free') && b.x < -0.4) { var lt = b.last ? b.last.team : off.team; m._feed('Out. ' + stBall(m, 1 - lt), 1 - lt); m._stTake(1 - lt, 'out'); return; }
    }
    stLive0.call(this, dt);
    // a ball knocked free: nobody else is out there, so both of you go and get it
    if (m.street && m.phase === 'live' && !m._stCheck) {
      var bl = m.ball;
      if (bl.st === 'free' && m.time - (m.ballFreeAt || 0) > 0.45) {
        var Lb = bl.y > 1.2 ? m._landing() : { x: bl.x + bl.vx * 0.3, z: bl.z + bl.vz * 0.3 };
        m.all.forEach(function (p) { if (!p.act) { setT(p, Lb.x, Lb.z, 'sprint'); p.lookAt = bl; } });
      }
    }
  };
  // v71 (Shine): "if you miss it's the other guy's ball, no rebounding". Only a miss or a block leaves the ball 'loose' (a
  // fumble is 'free'), so before anybody can reach for it the play is over. The ball bounces away dead.
  var stBall0 = MP._ballTick;
  MP._ballTick = function (dt) {
    var m = this, b = m.ball;
    if (m.street && m.phase === 'live' && !m._stCheck && b.st === 'loose') {
      var by = b.last ? b.last.team : m.off.team, N = m.teams[1 - by].p[0];
      b.st = 'dead';
      m._feed(stBall(m, N.team), N.team);
      m._stTake(N.team, 'miss');
    }
    stBall0.call(this, dt);
  };
  var stLand0 = MP._shotLands;
  MP._shotLands = function () {
    var m = this; if (!m.street) return stLand0.call(m);
    var S = m.ball.shot, p = S.by, fouled = S.foul, fouler = S.fouler;
    S.pts = S.three ? 2 : 1; S.foul = false;
    stLand0.call(m);
    if (S.make) {
      m._pendingInbound = null; m.shotOn = false;
      if (m.score[p.team] >= m.street.to) { m._stFinal(p.team); return; }
      m._stTake(m.street.loser ? 1 - p.team : p.team, 'make');
      p.lookAt = m.teams[1 - p.team].p[0];
      return;
    }
    if (fouled) {
      if (fouler) fouler.line.pf++;
      m.ball.st = 'dead';
      m._feed((p.isMe ? 'You call' : p.name + ' calls') + ' the foul. ' + (stOnly(m) != null ? stBall(m, p.team) : (p.isMe ? 'Your' : 'His') + ' ball.'), p.team);
      m._ev('foul', { by: fouler ? fouler.name : '', on: p.name, shots: 0, street: true });
      m._stTake(p.team, 'foul');
    }
  };
  var stInb0 = MP._inbound;
  MP._inbound = function (team, where) { if (this.street) { this._stTake(team, where === 'side' ? 'out' : 'make'); return; } stInb0.call(this, team, where); };
  var stFoul0 = MP._foul;
  MP._foul = function (by, on, shots) {
    var m = this; if (!m.street) return stFoul0.call(m, by, on, shots);
    if (by) by.line.pf++;
    m._deadBall(1);
    m._feed((on.isMe ? 'You call' : on.name + ' calls') + ' the foul. ' + (stOnly(m) != null ? stBall(m, on.team) : (on.isMe ? 'Your' : 'His') + ' ball.'), on.team);
    m._ev('foul', { by: by ? by.name : '', on: on.name, shots: 0, street: true });
    m._stTake(on.team, 'foul');
  };
  var stViol0 = MP._violation;
  MP._violation = function () {
    var m = this; if (!m.street) return stViol0.call(m);
    var T = m.teams[m.off.team], H = m.ball.holder; if (H) H.line.tov++;
    m._feed('Shot clock. ' + stBall(m, 1 - T.t), 1 - T.t);
    m._ev('violation', { team: T.t, street: true });
    m._stTake(1 - T.t, 'clock');
  };
  var stMove0 = MP._move;
  MP._move = function (p, dt) {
    stMove0.call(this, p, dt);
    if (this.street) {   // the fence: half court, a step past the lines
      if (p.x < -0.8) { p.x = -0.8; if (p.vx < 0) p.vx = 0; }
      if (p.x > BASE + 0.9) { p.x = BASE + 0.9; if (p.vx > 0) p.vx = 0; }
      if (Math.abs(p.z) > SIDE + 1.1) { p.z = (SIDE + 1.1) * (p.z < 0 ? -1 : 1); p.vz = 0; }
    }
  };

  // ------------------------------------------------------------------ v51 (Shine): REAL ANKLE BREAKERS
  // "faking left and crossing over right ... if they slide left because the guy was driving left but they cross over it
  // should freeze you in the direction you were going with a little stumble, and if someone bites way too hard and gets
  // crossed that's when they fall". One rule for everybody, you included: when the ball goes back the other way, how hard
  // the defender was moving the wrong way (vt, metres a second toward the fake) decides it.
  //   freeze: he keeps sliding the way he was going, plants, a stumble (arms out), then a beat to recover. ~0.75 s.
  //   fall:   he was flying that way (most of his top speed) and the handle is good: his feet go out from under him the
  //           way he was going, he hits the floor, sits there, and gets up. ~2.5 s out of the play.
  // A good P DEF (footwork, recovery) and a strong base keep you up more often.
  // v62.1 (Shine, the first rule of dribbling: no "high dribble attribute = ankle breaker"): the handle is nowhere in
  // here. It only decides how far and how believable the fake is, so whether the defender bites; once he has bitten,
  // whether he freezes or goes down is his own commitment (how fast and how far he went the wrong way) and his balance.
  // moved: how far he has already gone that way since he bit (metres); left out, guessed from his speed
  MP._ankle = function (d, H, dir, vt, moved) {
    var m = this; if (!d || !H || d.stun > 0 || (d.act && (d.act.type === 'ankle' || d.act.type === 'shot'))) return null;
    if (!(vt > 1.2)) return null;
    var dl = hyp(dir[0], dir[1]) || 1; dir = [dir[0] / dl, dir[1] / dl];
    if (moved == null) moved = vt * 0.3;
    // how committed he is: how fast he is going the wrong way (a hard defensive slide is ~3.4 m/s) and how far he went
    var k = clamp(vt / 3.4, 0, 1.4) * 0.6 + clamp(moved / 1.3, 0, 1.3) * 0.4;
    var rec = (g(d.a, 'perD') - 62) / 100, base = clamp(((d.str || 60) - 60) / 250, -0.08, 0.12);   // his feet and his base
    var pFall = k > 0.6 ? clamp((k - 0.6) * 1.8 - rec * 0.9 - base, 0, 0.55) : 0;
    var pFreeze = clamp((k - 0.3) * 1.6 - rec * 0.6 + 0.15 - base, 0, 0.92);
    var r = m.R(), kind = r < pFall ? 'fall' : r < pFall + pFreeze ? 'freeze' : null;
    if (!kind) return null;
    var fall = kind === 'fall';
    d.bite = null; d.ai = null; d.drive = null; d.anchor = false; d.scr = false;
    d.act = { type: 'ankle', kind: kind, pose: fall ? 'fall' : 'frozen', t: 0, T: fall ? 2.5 : 0.75, frame: 0, dir: dir, pdir: dir, slide: clamp(vt * (fall ? 0.32 : 0.2), 0.35, fall ? 1.9 : 1.0) };
    d.ankT = d.act.slide;
    setT(d, d.x + dir[0] * d.act.slide, d.z + dir[1] * d.act.slide, 'sprint');
    m._ev('ankles', { who: d.name, by: H.name, team: H.team, fall: fall, me: d.isMe, byMe: H.isMe });
    if (fall) m._feed((H.isMe ? 'You' : H.name) + ' crosses ' + (d.isMe ? 'you' : d.name) + ' up and ' + (d.isMe ? "you're" : "he's") + ' on the floor!', H.team);
    if (m._mcOn && m._mcOn()) { if (H.isMe) { m._tg(fall ? 1.6 : 0.6, fall ? 'Ankle breaker' : 'Froze him'); m._fireAdd(fall ? 0.25 : 0.08); } else if (d.isMe) m._tg(fall ? -1.4 : -0.5, fall ? 'Ankles broken' : 'Got frozen'); }
    return kind;
  };
  MP._ankleTick = function (p, A) {
    var m = this, fall = A.kind === 'fall', dir = A.dir;
    if (!fall) {
      // still going the way he was going: plant the lead foot, one hop on it with the arms out, then stop and look back
      A.frame = A.t < 0.22 ? 0 : A.t < 0.45 ? 1 : 2;
      if (A.t > 0.45) setT(p, p.x + p.vx * 0.05, p.z + p.vz * 0.05, 'walk');
      if (A.t >= A.T) { p.act = null; p.biteRec = Math.max(p.biteRec || 0, 0.25); }
      return;
    }
    // feet out from under him (0 .. 0.75 s), on the floor (to 1.9 s), up (to 2.5 s)
    if (A.t < 0.75) A.frame = Math.min(4, Math.floor(A.t / 0.15));
    else if (A.t < 1.9) { A.frame = 5; setT(p, p.x, p.z, 'walk'); }
    else { A.pose = 'getup'; A.pdir = null; A.frame = Math.min(3, Math.floor((A.t - 1.9) / 0.15)); setT(p, p.x, p.z, 'walk'); }
    if (A.t >= A.T) { p.act = null; p.biteRec = Math.max(p.biteRec || 0, 0.3); }
  };

  // ------------------------------------------------------------------ v50 (Shine): MY CAREER PLAY
  // "something players can play without simming, like 2K MyCareer". new Match({ ..., mc: true }): you are on the floor
  // the whole game and the game never plays itself for you.
  //   the stick: off the ball the same grey circle moves you (push to the edge to sprint). On defence you guard your man
  //     with it; let go and you fall back into a stance on him (auto-guard), on offence you hold the spot you ran to.
  //   with the ball: the dribble circle exactly as before, and in the backcourt too (touch it and you bring it up).
  //   calls: CALL FOR IT (an open man with a clear lane gets it), SET A SCREEN for the handler, CALL A SCREEN when it's yours.
  //   defence: BLOCK (you go up; the contest is better with your hands up, and you can get a piece of it) and STEAL.
  //   the teammate grade: every play you make moves it (A+ .. D), and it is your game grade at the end.
  //   ON FIRE: good plays fill a meter; full, your shooting and handle are boosted for a stretch.
  var TG_ORDER = ['D', 'C', 'C+', 'B', 'B+', 'A', 'A+'], TG_CUT = [0, 48, 58, 66, 74, 82, 90];
  function tgLetter(v) { var i = TG_CUT.length - 1; while (i > 0 && v < TG_CUT[i]) i--; return TG_ORDER[i]; }
  var FIRE_BOOST = { three: 10, mid: 10, layup: 8, dunk: 8, inside: 8, dribble: 8, ft: 6 };
  function mcNew(m) {
    // short games have fewer plays: each one is worth more, so a whole game spans the same range of grades
    var k = clamp(0.7 * Math.sqrt(720 / (m.qlen || 180)), 0.7, 1.6);
    return { st: { on: false, x: 0, y: 0, r: 0 }, man: false, lastT: -9, hx: 0, hz: 0, poss: -1, bring: -1, callT: 0, callBy: null,
      tg: 60, tk: k, log: [], snap: null, hog: -1, fire: { k: 0, on: false, until: 0, base: null, n: 0 }, scr: null, won: null };
  }
  MP.tgLetter = tgLetter;
  MP._mcOn = function () { var m = this; return !!(m.mc && (!m.autoMe || m.mc.test)); };   // test: grade the autopilot too
  MP._mcBring = function (H) { var m = this; return !!(m.mc && H && H.isMe && !m.autoMe && m.off && (m.off.stage === 'advance' || m.off.stage === 'push') && m.mc.bring === m.possN); };
  // the stick (no ball): kind 'down' | 'move' | 'up', sx / sy in circle radii (right / up on the screen), B the camera basis
  MP.stick = function (kind, sx, sy, B) {
    var m = this, mc = m.mc; if (!mc) return false;
    if (B && isFinite(B.rx + B.rz + B.fx + B.fz)) m.padB = B;
    var S = mc.st;
    if (kind === 'up') { S.on = false; S.r = 0; return true; }
    var r = hyp(sx, sy); if (r > 1) { sx /= r; sy /= r; r = 1; }
    S.on = true; S.x = sx; S.y = sy; S.r = r;
    return true;
  };
  function stickCap(r) { return r < 0.8 ? lerp(1.4, GAIT.run, (r - 0.16) / 0.64) : lerp(GAIT.run, 9, clamp((r - 0.8) / 0.12, 0, 1)); }
  // v67 where his feet stop if he puts the brakes on now (so letting go never carries him past the spot and back)
  function settle(p) { var sp = hyp(p.vx, p.vz), k = sp / (2 * p.accel * 2.6) + 0.02; return [p.x + p.vx * k, p.z + p.vz * k]; }
  // is the stick steering you right now
  MP._mcSteer = function (p) {
    var m = this, mc = m.mc, S = mc.st;
    if (m.autoMe || m.phase !== 'live' || m.ball.holder === p || p.act || p.oob || p.stun > 0) { if (m.ball.holder === p) mc.man = false; return; }
    if (mc.poss !== m.possN) { mc.poss = m.possN; if (!S.on) mc.man = false; }
    var off = m.off, onO = off && off.team === p.team;
    if (S.on && S.r > 0.16) {
      if (off && off.screen && off.screen.by === p && S.r > 0.55) { off.screen = null; p.anchor = false; p.scr = false; }   // you ran out of the screen
      if (p.cutT > 0) p.cutT = 0;
      p.anchor = false; p.scr = false;
      var B = m._basis(), dx = B.rx * S.x + B.fx * S.y, dz = B.rz * S.x + B.fz * S.y, L = hyp(dx, dz) || 1;
      dx /= L; dz /= L;
      var la = 0.6 + 2.6 * S.r, tx = p.x + dx * la, tz = p.z + dz * la, gait = S.r > 0.88 ? 'sprint' : S.r > 0.5 ? 'run' : 'jog';
      // v67: how far you push is how fast he goes, all the way through (it was three speeds, the slowest already a jog),
      // and his first step off a standstill or a cut comes off a hard plant
      var cap = stickCap(S.r);
      var cut = !mc.dir || dx * mc.dir[0] + dz * mc.dir[1] < 0.6; if (cut) { mc.dir = [dx, dz]; if (S.r > 0.4) p.burst = Math.max(p.burst || 0, 0.3); }
      else mc.dir = unit2(mc.dir[0] * 0.8 + dx * 0.2, mc.dir[1] * 0.8 + dz * 0.2);
      // on the ball the stick has help: close to your man and not running away from him, your feet also go where a good
      // defender's would (the auto-guard spot _defense just set), so a thumb can stay in front of a real handle
      var man = !onO ? m._manOf(p) : null;
      if (man && m.ball.holder === man && dist(man, p) < 2.8) {
        var ax = p.tx - p.x, az = p.tz - p.z, al = hyp(ax, az), agree = al > 0.05 ? (ax * dx + az * dz) / al : 1;
        if (agree > -0.2) { var w = m._feetLate(p, man) * 0.55 * clamp((2.8 - dist(man, p)) / 1.2, 0, 1); tx = lerp(tx, p.tx, w); tz = lerp(tz, p.tz, w); if (p.gait === 'sprint') { gait = 'sprint'; cap = 9; } }
      }
      setT(p, clamp(tx, -BASE + 0.3, BASE - 0.3), clamp(tz, -SIDE + 0.3, SIDE - 0.3), gait);
      p.capV = cap;
      var hs = settle(p); mc.man = true; mc.lastT = m.time; mc.hx = hs[0]; mc.hz = hs[1];
      if (!onO) { var a = m._manOf(p); p.lookAt = a && dist(a, p) < 4 ? a : (m.ball.holder || m.ball); p.faceLook = true; }
      return;
    }
    mc.dir = null;
    if (!mc.man) return;
    // you let go: on offence you stay where you ran to (until the shot goes up or a few seconds pass); on defence you
    // drop back into a stance on your man a beat later (auto-guard)
    var keep = onO ? (m.time - mc.lastT < 4.5 && m.ball.st !== 'shot' && m.ball.st !== 'loose') : m.time - mc.lastT < 0.3;
    if (keep) setT(p, mc.hx, mc.hz, 'walk'); else mc.man = false;
  };
  var mcMove0 = MP._move;
  MP._move = function (p, dt) {
    if (this.mc && p === this.me) this._mcSteer(p, dt);
    mcMove0.call(this, p, dt);
  };
  // the grade: one call per play you made
  MP._tg = function (d, why) {
    var m = this, mc = m.mc; if (!m._mcOn() || !d || m.street) return;   // v54: no teammate grade in a 1v1 (no teammates)
    var dv = d * mc.tk, v0 = mc.tg;
    mc.tg = clamp(mc.tg + dv, 0, 100);
    mc.log.push({ t: m.time, d: d, why: why });
    m._ev('tg', { d: d, why: why, v: mc.tg, letter: tgLetter(mc.tg), was: tgLetter(v0) });
  };
  MP._fireAdd = function (k) {
    var m = this, F = m.mc && m.mc.fire; if (!F || !m._mcOn() || F.on) return;
    F.k = clamp(F.k + k, 0, 1);
    if (F.k >= 1) {
      var me = m.me; F.on = true; F.until = m.time + 40; F.n++; F.base = me.a;
      var a = Object.assign({}, me.a); Object.keys(FIRE_BOOST).forEach(function (s) { a[s] = Math.min(99, g(me.a, s) + FIRE_BOOST[s]); }); me.a = a;
      if (me.hd) me.hd.sell = clamp((g(a, 'dribble') - 55) / 45, 0, 1.1);
      m._feed("You're ON FIRE!", me.team);
      m._ev('fire', { on: true });
    }
  };
  MP._fireTick = function (dt) {
    var m = this, F = m.mc.fire, me = m.me;
    if (F.on) { if (m.time >= F.until || m.phase === 'final') { F.on = false; F.k = 0; if (F.base) me.a = F.base; F.base = null; m._ev('fire', { on: false }); } return; }
    if (m.phase === 'live') F.k = Math.max(0, F.k - dt * 0.0025);
  };
  var LINE_K = ['reb', 'oreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'dstop', 'dbeat', 'fta'];
  MP._mcTick = function (dt) {
    var m = this, mc = m.mc, me = m.me, L = me.line, s = mc.snap;
    if (!s) { s = mc.snap = {}; LINE_K.forEach(function (k) { s[k] = L[k] || 0; }); }
    var dd = {}; LINE_K.forEach(function (k) { dd[k] = (L[k] || 0) - s[k]; s[k] = L[k] || 0; });
    if (dd.oreb > 0) { m._tg(1.5, 'Offensive board'); m._fireAdd(0.12); }
    if (dd.reb - dd.oreb > 0) m._tg(0.9, 'Rebound');
    if (dd.ast > 0) { m._tg(2.4, 'Assist'); m._fireAdd(0.16); }
    if (dd.stl > 0) { m._tg(2.4, 'Steal'); m._fireAdd(0.22); }
    if (dd.blk > 0) { m._tg(2.4, 'Block'); m._fireAdd(0.22); }
    if (dd.tov > 0) { m._tg(-2.6, 'Turnover'); m.mc.fire.k = Math.max(0, m.mc.fire.k - 0.25); }
    if (dd.pf > 0) m._tg(-1.2, 'Foul');
    if (dd.dstop > 0) { m._tg(1.4, 'Defensive stop'); m._fireAdd(0.08); }
    if (dd.dbeat > 0) m._tg(-0.9, 'Blown by');
    // a call for it: an open man with a clear lane gets it
    var H = m.ball.holder;
    if (mc.callT && m.time >= mc.callT) {
      var by = mc.callBy; mc.callT = 0; mc.callBy = null;
      if (H && H === by && !H.isMe && H.team === me.team && !H.act && m.phase === 'live' && m.off && m.off.team === me.team) {
        var open = m._openness(me), lane = m._laneClear(H, me);
        if (lane && open > 1.5 && dist(H, me) < 15 && m.R() < 0.6 + 0.12 * open) { H.drive = null; H.ai = null; m._passTo(H, me, 'pass'); }
        else m._ev('covered', { lane: lane, open: open });
      }
    }
    // holding it with nothing happening
    if (H === me && me.hold > 8 && m.off && m.off.stage === 'action' && mc.hog !== m.possN) { mc.hog = m.possN; m._tg(-1, 'Holding the ball'); }
    // the screen you set
    var S = m.off && m.off.screen;
    if (S && S.by === me && S.set && !S.mcT) { S.mcT = m.time; mc.scr = { t: m.time, h: H }; }
    m._fireTick(dt);
  };
  var mcTick0 = MP.tick;
  MP.tick = function (dt) {
    mcTick0.call(this, dt);
    if (this.mc && !this.done) this._mcTick(Math.min(dt, 0.05));
  };
  // shots: how good a look it was, and whether your man got his because you weren't there
  var mcRel0 = MP._releaseShot;
  MP._releaseShot = function (p) {
    var m = this, mc = m.mc, sc = m.shot;
    mcRel0.call(m, p);
    if (!m._mcOn()) return;
    var S = m.ball.shot, me = m.me; if (!S) return;
    if (p.isMe) {
      var rim = S.kind === 'dunk' || S.kind === 'layup';
      S.mq = S.c >= (rim ? 0.75 : 0.5) && sc > 5 ? (S.three && sc > 14 ? -2 : -1.4) : S.c < 0.2 && !rim ? 0.4 : 0;
    }
    if (p.team !== me.team && m._manOf(me) === p) { S.meD = dist(me, p); }
    if (p.team === me.team && !p.isMe && mc.scr && m.time - mc.scr.t < 4.5 && mc.scr.h === p) S.scrA = true;
  };
  var mcLand0 = MP._shotLands;
  MP._shotLands = function () {
    var m = this, mc = m.mc, S = m.ball.shot;
    mcLand0.call(m);
    if (!m._mcOn() || !S) return;
    var me = m.me, p = S.by;
    if (p.isMe) {
      if (S.make) { m._tg(S.c >= 0.55 ? 2.2 : 1.6, S.c >= 0.55 ? 'Tough bucket' : 'Bucket'); m._fireAdd(S.kind === 'dunk' ? 0.3 : S.three ? 0.28 : 0.22); }
      else { if (S.mq < 0) m._tg(S.mq, 'Bad shot'); else if (S.mq > 0) m._tg(S.mq, 'Good look'); mc.fire.k = Math.max(0, mc.fire.k - 0.05); }
    } else if (p.team !== me.team && S.meD != null) {
      if (S.make && S.meD > 3.6 && S.c < 0.25 && S.cdef !== me) m._tg(-2.4, 'Left your man open');
      else if (S.make && S.cdef === me) m._tg(-0.5, 'Scored on');
    }
    if (!S.make && S.cdef === me && S.c >= 0.38) { m._tg(1.2, 'Contested shot'); m._fireAdd(0.06); }
    if (S.make && S.scrA) { m._tg(1.2, 'Screen assist'); mc.scr = null; }
  };
  var mcFT0 = MP._ftLands;
  MP._ftLands = function () {
    var m = this, made0 = m.me ? m.me.line.ftm : 0, att = m.ftS && m.ftS.by === m.me;
    var r = mcFT0.apply(m, arguments);
    if (m._mcOn() && att && m.me) { if (m.me.line.ftm > made0) m._tg(0.4, 'Free throw'); else m._tg(-0.4, 'Missed free throw'); }
    return r;
  };
  // the buttons off the ball and on defence
  var mcCmd0 = MP.command;
  MP.command = function (cmd, arg) {
    var m = this, me = m.me, mc = m.mc;
    if (!mc || !me) return mcCmd0.call(m, cmd, arg);
    var st = m.userState(), T = m.teams[me.team], H = m.ball.holder;
    if (cmd === 'call' && st === 'off') {
      m.user.call = 3; m._ev('call4ball', {});
      if (H && !H.isMe && H.team === me.team) { mc.callT = m.time + 0.25 + m.R() * 0.35; mc.callBy = H; H.think = Math.min(H.think, 0.05); }
      return true;
    }
    if (cmd === 'screen' && st === 'off') {   // go and set one for the man with the ball
      if (!H || H.isMe || H.team !== me.team || !m.off || m.off.stage === 'advance' || m.off.stage === 'push') return false;
      m.off.screen = { by: me, t: 0, pop: g(me.a, 'three') >= 74, side: H.z > 0 ? -1 : 1, user: true };
      me.cutT = 0; mc.man = false; mc.st.on = false;
      m._ev('screencall', { by: me.name, user: true });
      return true;
    }
    if (cmd === 'callscreen' && (st === 'ball' || st === 'drive')) {   // your ball: wave a big up to set one
      if (!m.off || m.off.screen) return false;
      var cand = T.p.filter(function (p) { return p !== me && !p.act && !p.oob; });
      cand.sort(function (a, b) { return (b.big ? 1 : 0) - (a.big ? 1 : 0) || dist(a, me) - dist(b, me); });
      var by = cand[0]; if (!by) return false;
      m.off.screen = { by: by, t: 0, pop: g(by.a, 'three') >= 74, side: me.z > 0 ? -1 : 1 };
      by.cutT = 0;
      m._feed('You wave ' + by.name + ' up for a screen.', me.team);
      m._ev('screencall', { by: by.name });
      return true;
    }
    if (cmd === 'block' && st === 'def') cmd = 'contest';
    if (cmd === 'contest' && st === 'def') {
      if (me.act) return false;
      me.act = { type: 'contest', pose: 'reach', t: 0, T: 0.62, frame: 0, jumpAt: 0.04 };
      return true;
    }
    return mcCmd0.call(m, cmd, arg);
  };
  // the open man to hit when you tap PASS (or null)
  MP.bestPass = function () {
    var m = this, me = m.me; if (!me || m.ball.holder !== me) return -1;
    var T = m.teams[me.team], b = m._bestPass(T, me), p = b && b.p;
    if (!p) { var nd = 1e9; T.p.forEach(function (q) { if (q !== me && !q.oob && dist(q, me) < nd) { nd = dist(q, me); p = q; } }); }
    return p ? T.p.indexOf(p) : -1;
  };
  // what the HUD needs: the grade, the fire meter, whether your man's handle is there to be taken
  MP.mcView = function () {
    var m = this, mc = m.mc, me = m.me; if (!mc || !me) return null;
    var H = m.ball.holder, ex = 0;
    if (H && H.team !== me.team && dist(H, me) < 1.8 && m.phase === 'live') ex = m._stealOpp(me, H);
    return { tg: mc.tg, letter: tgLetter(mc.tg), fire: mc.fire.on ? 1 : mc.fire.k, on: mc.fire.on, left: mc.fire.on ? Math.max(0, mc.fire.until - m.time) : 0,
      exposed: ex, man: m._manOf(me), steering: mc.man };
  };
  var mcApply0 = MP.applyTo;
  MP.applyTo = function (s) {
    var m = this;
    if (m._mcOn() && m.me) {
      if (m.score[m.me.team] > m.score[1 - m.me.team]) m._tg(2, 'Team win');
      s.tg = { v: Math.round(m.mc.tg), letter: tgLetter(m.mc.tg), fire: m.mc.fire.n, log: m.mc.log.slice(-60).map(function (e) { return [Math.round(e.d * 10) / 10, e.why]; }) };
    }
    if (m.mc && m.mc.fire.on && m.mc.fire.base && m.me) { m.me.a = m.mc.fire.base; m.mc.fire.on = false; }
    return mcApply0.call(m, s);
  };

  // ------------------------------------------------------------------ v54 (Shine): WHERE YOU GO IN THE PLAY
  // "when your team draws up a play put arrows and circle for where your supposed to go". When your team calls a play
  // (the hand signal, a new set, a quick screen) and you're off the ball, the engine already knows where it would take
  // you: your spot, the screen you're setting, the cut, the post. playGuide() hands the UI that spot (an arrow from you
  // to it and a circle on it) until you get there, the play is done, or the possession ends. It is guidance: steer
  // there with the stick, or let go and your player goes there on his own.
  MP._mcWant = function (p) {   // called before the stick takes over: what the play wanted from you this tick
    var m = this, mc = m.mc, off = m.off;
    if (!off || off.team !== p.team || m.ball.holder === p || m.phase !== 'live') { mc.want = null; return; }
    mc.want = { x: p.tx, z: p.tz, t: m.time };
  };
  var pgSteer0 = MP._mcSteer;
  MP._mcSteer = function (p, dt) { if (this.mc) this._mcWant(p); return pgSteer0.call(this, p, dt); };
  var pgEv0 = MP._ev;
  MP._ev = function (type, o) {
    var m = this;
    if (type === 'call' && m.mc && m.me && o && o.team === m.me.team && m.ball.holder !== m.me) { m.mc.play = { at: m.time, poss: m.possN, name: o.name || '', done: false, act: -1 }; }
    return pgEv0.call(this, type, o);
  };
  var pgStart0 = MP._startPlay;
  MP._startPlay = function (T) {
    var m = this, r = pgStart0.call(this, T), P = m.mc && m.mc.play;
    if (P && P.poss === m.possN && !P.done) P.act = m.time;
    else if (m.mc && m.me && T.t === m.me.team && m.ball.holder !== m.me && !m.street) m.mc.play = { at: m.time, poss: m.possN, name: m.off.callName || '', done: false, act: m.time };
    return r;
  };
  MP.playGuide = function () {
    var m = this, mc = m.mc, me = m.me, off = m.off, b = m.ball;
    if (!mc || !me || m.autoMe || m.street) return null;
    var P = mc.play;
    if (!P || P.done || P.poss !== m.possN || m.phase !== 'live' || !off || off.team !== me.team) return null;
    if (b.holder === me || b.st === 'shot' || b.st === 'loose' || me.act) return null;
    if (m.time - P.at > 14 || (P.act >= 0 && m.time - P.act > 6)) { P.done = true; return null; }
    var W = mc.want; if (!W || m.time - W.t > 0.25) return null;
    var S = off.screen, job;
    if (S && S.by === me) { if (S.set) { P.done = true; return null; } job = 'screen'; }
    else if (me.cutT > 0) job = 'cut';
    else if (me.post) job = 'post';
    else if (off.target === me) job = 'target';
    else job = 'spot';
    var d = hyp(W.x - me.x, W.z - me.z);
    if (d < 0.6) { if (job !== 'screen' && P.act >= 0) P.done = true; return null; }   // you're there
    return { x: W.x, z: W.z, d: d, job: job, name: P.name, fresh: m.time - P.at < 1.5 };
  };

  // ------------------------------------------------------------------ v55 (Shine): SPINS, THE POST, FADEAWAYS, CONTACT
  // "add spin moves, and behind the backs, also when you drive and they cut you off correctly or are on your hip it should
  // like bump you and make it hard to go that direction, and add a post up button that make you post up and you can do
  // post spins and post move from there. And add fade away, if i pull my joystick back and shoot from anywhere or from
  // posting up i do a fade away, other players get these moves too, also add momentum to the shots so if i run and shoot
  // my jumpshot doesnt just go straight up but in the direction of the residual of my momentum".
  //   SPIN: a full turn off the defender to one side and away (act 'spin'). It beats a man who is cutting off the other
  //     side (he's turned round: a freeze, now and then a fall) and runs into one who is already there. You: the SPIN button
  //     (away from the side your man is on). Computer handlers spin when they're cut off, and from the post.
  //   BEHIND THE BACK: the circle already reads one (round the bottom); the BTB button does one on demand, on a drive too.
  //   CONTACT: a defender riding your hip on a drive bumps you (strength decides how much) and walls that side off: you
  //     can't drift into him. One who has cut you off square bumps you back (the old contact, now with a knock).
  //   THE POST: POST UP (with the ball inside ~8.5 m) puts your back to the basket. Thumb up in the circle backs him down
  //     (strength against strength and his I DEF); a flick to a side is a drop step that way; SPIN is the post spin;
  //     SHOOT is a hook, or a turnaround fade with the thumb pulled back; leaving the circle faces up and drives; POST UP
  //     again faces up. Computer bigs who post up back down and then pick a move from their ratings.
  //   FADEAWAY: SHOOT with the thumb pulled back in the circle (or from the post): he jumps away from the rim. It's a
  //     harder shot that creates space (the contest counts for less). Good mid-range shooters fade on their own when crowded.
  //   MOMENTUM: every jumper carries what the shooter had going when he rose: he drifts on through the shot that way
  //     (a quick pull-up off a sprint drifts the most, and is a touch less accurate).
  function rightOf(f) { return [-f[1], f[0]]; }
  MP._toRim = function (H) { var hx = this.teams[H.team].s * HX, f = unit2(hx - H.x, -H.z); if (!f[0] && !f[1]) f = [this.teams[H.team].s, 0]; return f; };
  // ---- the spin
  MP._spinMove = function (H, side, post) {
    var m = this; if (m.ball.holder !== H || H.act || m.phase !== 'live') return false;
    var f = m._toRim(H), r = rightOf(f), d = m._defOf(H);
    if (!side) { var rl = d ? (d.x - H.x) * r[0] + (d.z - H.z) * r[1] : 0; side = rl > 0 ? -1 : 1; }   // away from your man
    var fw = post ? 0.9 : 0.55, lt = post ? 0.55 : 0.85, ex = unit2(f[0] * fw + r[0] * side * lt, f[1] * fw + r[1] * side * lt);
    var wasPost = !!H.postUp; if (wasPost) m._postEnd(H, 'move');
    H.drive = null; H.ai = null; H.seqB = null; H.post = !!post;
    H.act = { type: 'spin', t: 0, T: 0.5, dir: ex, side: side, sgn: -side, a0: Math.atan2(H.fz, H.fx), pose: 'dribrun', frame: 0, post: !!post, user: H.isMe && !m.autoMe };
    H.burst = 0.3; setT(H, H.x + ex[0] * 2, H.z + ex[1] * 2, 'sprint');
    m._ev('move', { who: H.name, move: 'spin', label: post ? 'POST SPIN' : 'SPIN MOVE', team: H.team, me: H.isMe && !m.autoMe, q: 1 });
    if (H.seqB) H.seqB.moves.push('spin');
    // a loose handle can lose it in the turn
    var drb = g(H.a, 'dribble');
    if (d && dist(d, H) < 1.6 && m.R() < Math.max(0, 68 - drb) * 0.006) { H.act = null; m._steal(d, H); return true; }
    if (!d || dist(d, H) > 2.4 || d.stun > 0) return true;
    var rel = [d.x - H.x, d.z - H.z], dl = (rel[0] * r[0] + rel[1] * r[1]) * side;
    if (dl < 0.2) {      // he was on the other side (cutting that way off): he's turned round
      var away = [-r[0] * side, -r[1] * side], vt = Math.max(0, d.vx * away[0] + d.vz * away[1]);
      d.bite = null; if (!(d.biteRec > 0)) d.react += 0.25; d.biteRec = 0.5;
      var G = m._guard(d), turned = 1.5 + vt * 0.6 - G.pd * 0.5;   // (v62.1: how hard he was cutting it off, not the handle)
      m._ankle(d, H, away, Math.max(1.25, turned), post ? 0.7 : 0.5);
    } else H.act.into = d;   // he's already there: you're spinning into his chest
    return true;
  };
  MP._spinTick = function (H, A, dt) {
    var m = this, u = clamp(A.t / A.T, 0, 1);
    A.frame = Math.floor(A.t * 16) % (NF.dribrun || 8);
    if (A.into && !A.hit && A.t > A.T * 0.45 && dist(A.into, H) < 0.85 && m._moveThru(H, A)) { /* v90 the turn carries on through him */ }
    else if (A.into && !A.hit && A.t > A.T * 0.45 && dist(A.into, H) < 0.85) {     // spun right into him
      A.hit = true; H.vx *= 0.3; H.vz *= 0.3; A.dir = [A.dir[0] * 0.3, A.dir[1] * 0.3];
      m._ev('bump', { who: H.name, by: A.into.name, me: H.isMe && !m.autoMe, byMe: A.into.isMe && !m.autoMe, front: true });
      if (m.R() < 0.05) { H.act = null; m._offFoul(H, A.into); return; }
      if (m.R() < 0.07 * (0.6 + m._guard(A.into).st)) { H.act = null; m._steal(A.into, H); return; }
    }
    if (!A.hit) setT(H, H.x + A.dir[0] * 2, H.z + A.dir[1] * 2, 'sprint'); else setT(H, H.x, H.z, 'walk');
    if (A.t < A.T) return;
    H.act = null;
    var T = m.teams[H.team], hx = T.s * HX, dh = dHoop(H, hx);
    if (m.ball.holder !== H) return;
    if (A.post && dh < 2.7 && !A.hit) { H.src = 'post'; m._shoot(H, m._shotEV(H, 0), H.canDunk && g(H.a, 'dunk') >= 60 && m.R() < 0.6 * tm(H, 'dunk', 0.4, 1.5) ? 'dunk' : 'layup'); return; }
    if (A.hit) { H.post = false; if (H.hd) { H.hd.ax = H.x; H.hd.az = H.z; H.hd.last = m.time; } H.think = 0.4; return; }
    var sp = hyp(H.vx, H.vz), dir = sp > 0.5 ? [H.vx / sp, H.vz / sp] : A.dir;
    // v89: who has him NOW decides what the spin runs into, not who started it (the stick can change hands mid-spin)
    if (H.isMe && !m.autoMe) { if (H.hd) { H.hd.last = m.time; H.drive = { t: 0.3, user: true, dir: dir, held: false, steer: null, auto: true }; } }
    else { H.post = false; m._startDrive(T, H); H.drive.t = 0.3; }
  };
  // ---- behind the back, on demand (yours)
  MP._btb = function (H) {
    var m = this, hd = H.hd, I = m.padI; if (!hd || !I || m.ball.holder !== H || H.act || H.postUp) return false;
    var side = -(I.side || 1); I.side = side; I.ext = 0;
    var B = m._basis(), e = { type: 'move', id: 'bhb', soft: false, side: side, dir: [side, 0], from: [-side * 0.7, -0.5], amp: 0.9, speed: 6, q: 0.95 };
    if (H.drive) {   // on the move: it takes the drive across to the other hand's side
      var f = m._toRim(H), r = rightOf(f), w = unit2(B.rx * side, B.rz * side), s = w[0] * r[0] + w[1] * r[1] > 0 ? 1 : -1;
      H.drive.dir = unit2(f[0] * 0.55 + r[0] * s * 0.85, f[1] * 0.55 + r[1] * s * 0.85); H.drive.steer = null; H.burst = 0.25;
    }
    return m._hdlMove(H, m._defOf(H), e, B) !== false;
  };
  // ---- v90 (Shine: "i want strength to have meaning"): who wins a body against a body. One number for every kind of
  // contact: Strength against Strength, 1 = a whole mismatch (STR_GAP points), 0 = even, and even is what it always was.
  var STR_GAP = 28;
  MP._muscle = function (a, b) { return clamp(((a.str || 60) - (b.str || 60)) / STR_GAP, -1.3, 1.3); };
  function handleK(H) { return clamp((g(H.a, 'dribble') - 50) / 45, 0, 1); }
  // he gets moved: shoved along dir, off balance for a beat, then he has to recover (hard: 0..1)
  MP._shove = function (d, dir, hard) {
    d.vx += dir[0] * (2 + 1.6 * hard); d.vz += dir[1] * (2 + 1.6 * hard);
    d.stun = Math.max(d.stun, 0.04 + 0.2 * hard); d.hung = Math.max(d.hung || 0, 0.02 + 0.2 * hard);
    if (d.bite) d.bite.on = false;
    if (!(d.biteRec > 0)) d.react += 0.1; d.biteRec = Math.max(d.biteRec || 0, 0.25 + 0.3 * hard);
  };
  // does a driver go through the contact? The stronger man with the ball under control does; a weaker or an even one
  // doesn't. A handle makes the strength usable, P DEF (his feet) helps the defender keep his spot, I DEF in the paint.
  // One try per contact: leaning on him again right away doesn't roll again.
  MP._bully = function (H, d, k) {
    var m = this, e = m._muscle(H, d); if (e <= 0 || (H.bullyT != null && m.time - H.bullyT < WALL_T)) return 0;
    H.bullyT = m.time;
    var G = m._guard(d), feet = Math.max(0, dHoop(H, m.teams[H.team].s * HX) < 5 ? G.id : G.pd);
    return m.R() < clamp(Math.pow(e, 1.25) * (0.35 + 0.6 * handleK(H)) * (1 - 0.3 * feet) * k, 0, 0.85) ? clamp(e, 0.2, 1) : 0;
  };
  // square or shoulder contact in front of a drive (dir: the way he is going): through him, and he is knocked aside
  MP._through = function (H, d, dir, sp) {
    var m = this, lat = (d.x - H.x) * dir[1] - (d.z - H.z) * dir[0], off = clamp(Math.abs(lat) / 0.5, 0, 1);
    var w = m._bully(H, d, (0.55 + 0.35 * off) * clamp(0.35 + sp / 6, 0.4, 1.1)); if (!w) return false;   // a shoulder is easier to go through than a chest, and it takes some speed
    var s = Math.abs(lat) > 0.08 ? (lat > 0 ? 1 : -1) : (m.R() < 0.5 ? 1 : -1);
    m._shove(d, unit2(dir[0] * 0.45 + dir[1] * s, dir[1] * 0.45 - dir[0] * s), w);
    H.vx *= 0.7 + 0.2 * w; H.vz *= 0.7 + 0.2 * w; H.burst = Math.max(H.burst || 0, 0.2);
    m._ev('bump', { who: H.name, by: d.name, me: H.isMe && !m.autoMe, byMe: d.isMe && !m.autoMe, front: true, won: true });
    return true;
  };
  // a drop step or a spin into a man who was already there: the stronger man finishes the move through him
  MP._moveThru = function (H, A) {
    var m = this, d = A.into, w = m._bully(H, d, 1.2); if (!w) return false;
    A.into = null; m._shove(d, unit2(d.x - H.x + A.dir[0] * 0.3, d.z - H.z + A.dir[1] * 0.3), w * 0.7);
    m._ev('bump', { who: H.name, by: d.name, me: H.isMe && !m.autoMe, byMe: d.isMe && !m.autoMe, front: true, won: true });
    return true;
  };
  // ---- contact on a drive: a man on your hip
  MP._hipCheck = function (H, dir, dt) {
    var m = this, d = m._defOf(H); if (!d || d.stun > 0 || d.act || !dir) return null;
    var rx = d.x - H.x, rz = d.z - H.z, fw = rx * dir[0] + rz * dir[1], lat = rx * dir[1] - rz * dir[0], dl = Math.abs(lat);
    var dsp = d.vx * dir[0] + d.vz * dir[1];
    if (!(fw > -0.7 && fw < 0.8 && dl > 0.2 && dl < 1.0 && dsp > 1.6)) return null;
    var s = lat > 0 ? 1 : -1, n = [dir[1] * s, -dir[0] * s];   // the way to him
    // v90 (Shine: "high strength and a good dribble raises the chances of you bumping them out the way when they're on
    // your hip"): he puts his shoulder in and the man comes off him. The drive goes on and that side is open again.
    if (dl < 0.78) {
      var w = m._bully(H, d, 1);
      if (w) {
        H.bumpT = m.time; m._shove(d, unit2(n[0] - dir[0] * 0.35, n[1] - dir[1] * 0.35), w);
        m._ev('bump', { who: H.name, by: d.name, me: H.isMe && !m.autoMe, byMe: d.isMe && !m.autoMe, hip: true, won: true });
        return null;
      }
    }
    var into = H.vx * n[0] + H.vz * n[1];
    if (into > 0) { H.vx -= n[0] * into * 0.9; H.vz -= n[1] * into * 0.9; }   // that side is shut
    if (dl < 0.78 && (!H.bumpT || m.time - H.bumpT > (H.isMe && !m.autoMe ? WALL_T : 0.75))) {
      H.bumpT = m.time;
      var edge = clamp(((H.str || 60) - (d.str || 60)) / 100, -0.25, 0.3), k = clamp(0.8 - edge, 0.45, 1.1);
      H.vx = H.vx * (0.86 + edge * 0.3) - n[0] * k; H.vz = H.vz * (0.86 + edge * 0.3) - n[1] * k;
      d.vx += n[0] * (0.6 + edge); d.vz += n[1] * (0.6 + edge);
      m._ev('bump', { who: H.name, by: d.name, me: H.isMe && !m.autoMe, byMe: d.isMe && !m.autoMe, hip: true });
    }
    return { d: d, n: n };
  };
  var c55UD = MP._userDrive;
  MP._userDrive = function (T, D, H, dt) {
    var m = this, dr = H.drive, th = dr && dr.steer ? dr.steer.slice() : null, th0 = th ? H.vx * th[0] + H.vz * th[1] : 0;   // th: where your thumb is pushing
    if (dr && dr.dir) {
      var hp = m._hipCheck(H, dr.dir, dt);
      if (hp) {   // you can't steer into him
        var tw = dr.dir[0] * hp.n[0] + dr.dir[1] * hp.n[1]; if (tw > 0) dr.dir = unit2(dr.dir[0] - hp.n[0] * tw, dr.dir[1] - hp.n[1] * tw);
        if (dr.steer) { var ts = dr.steer[0] * hp.n[0] + dr.steer[1] * hp.n[1]; if (ts > 0) dr.steer = unit2(dr.steer[0] - hp.n[0] * ts * 1.2, dr.steer[1] - hp.n[1] * ts * 1.2); }
      }
    }
    var hit0 = dr && dr.hit;
    c55UD.call(this, T, D, H, dt);
    if (dr && dr.hit && !hit0 && m.ball.holder === H && H.drive === dr) {   // cut off square: the knock
      var f = dr.dir, kn = Math.min(0.9, Math.max(0, H.vx * f[0] + H.vz * f[1])); H.vx -= f[0] * kn; H.vz -= f[1] * kn;
      m._ev('bump', { who: H.name, by: '', me: H.isMe && !m.autoMe, front: true });
    }
    // v89 (Shine: "at some points I get pushed to half court"): a man in the way stops you or makes you go along him. He
    // never sends you, or turns your drive, back against the way your thumb is pushing.
    if (th && m.ball.holder === H && H.drive === dr && dr.dir) {
      var bk = dr.dir[0] * th[0] + dr.dir[1] * th[1], vk = H.vx * th[0] + H.vz * th[1] - Math.min(0, th0);
      if (hp && bk < 0 && bk > -0.95) dr.dir = unit2(dr.dir[0] - th[0] * bk, dr.dir[1] - th[1] * bk);
      if (vk < 0) { H.vx -= th[0] * vk; H.vz -= th[1] * vk; }
    }
  };
  var c55D = MP._drive;
  MP._drive = function (T, D, H, dt) {
    var m = this, dr = H.drive, sp = hyp(H.vx, H.vz);
    if (dr && sp > 2) {
      var dir = [H.vx / sp, H.vz / sp], hp = m._hipCheck(H, dir, dt);
      // a computer driver with a man on his hip and the handle for it: spin away from him now and then
      if (hp && dr.t > 0.3 && dHoop(H, T.s * HX) > 3.5 && m.R() < dt * 1.5 * clamp((g(H.a, 'dribble') - 58) / 30, 0, 1) * tm(H, 'spin', 0.2, 2.2)) { var f0 = m._toRim(H), r0 = rightOf(f0), sd = (hp.n[0] * r0[0] + hp.n[1] * r0[1]) > 0 ? -1 : 1; if (m._spinMove(H, sd, false)) return; }
      // or takes it behind his back, away from the man on his hip
      else if (hp && dr.t > 0.35 && H.hd && dHoop(H, T.s * HX) > 3 && m.R() < dt * 0.7 * clamp((g(H.a, 'dribble') - 62) / 28, 0, 1) * tm(H, 'btb', 0.15, 2.4)) { m._aiBtb(T, H, hp); return; }
    }
    var hit0 = dr && dr.hit;
    if (dr && m.ball.holder === H && !H.act && !m.street && m._kickOut(T, D, H)) return;
    c55D.call(this, T, D, H, dt);
    if (dr && dr.hit && !hit0) {
      var f = m._toRim(H); H.vx -= f[0] * 0.8; H.vz -= f[1] * 0.8;
      m._ev('bump', { who: H.name, by: '', me: H.isMe && !m.autoMe, front: true });
      // still his ball and still driving: a good handle spins off the man who cut him off
      if (m.ball.holder === H && H.drive === dr && !H.act && dHoop(H, T.s * HX) > 2.6 && m.R() < 0.6 * clamp((g(H.a, 'dribble') - 56) / 30, 0, 1.2) * tm(H, 'spin', 0.2, 1.6)) m._spinMove(H, 0, false);
    }
  };
  // which way a drawn loop spins him: he turns the way you drew it, anticlockwise spins him back over his left shoulder and off to his right (v55.1 flipped, Shine)
  MP._spinSide = function (H, e, B) {
    var f = this._toRim(H), r = rightOf(f), wx = B.rx * e.turn, wz = B.rz * e.turn, s = wx * r[0] + wz * r[1];
    return s > 0.05 ? 1 : s < -0.05 ? -1 : 0;
  };
  MP._aiBtb = function (T, H, hp) {
    var m = this, dr = H.drive, hd = H.hd, d = m._defOf(H), f = m._toRim(H), r = rightOf(f);
    var away = (hp.n[0] * r[0] + hp.n[1] * r[1]) > 0 ? -1 : 1;
    dr.dir = unit2(f[0] * 0.6 + r[0] * away * 0.8, f[1] * 0.6 + r[1] * away * 0.8); dr.t = 0; dr.hit = false; dr.brush = null; dr.steer = null;
    H.vx *= 0.7; H.vz *= 0.7; H.burst = 0.3; H.hand = H.hand < 0 ? 1 : -1; H.wasH = true;
    if (hd) { hd.snap = 1; hd.ph = 0.42; hd.dep = 1; hd.crossT = m.time; hd.crossDep = 1; hd.push = 1; hd.mv = { id: 'bhb', label: 'BEHIND THE BACK', t: m.time }; if (hd.I && hd.I.reset) hd.I.reset(H.hand < 0 ? -1 : 1); }
    m._ev('move', { who: H.name, move: 'bhb', label: 'BEHIND THE BACK', team: H.team, me: false, drive: true });
    // (v62.1: wrong-footed only if he really was going the way the ball was: his feet, not the handle, decide that)
    var wd = [-r[0] * away, -r[1] * away];
    if (d && !d.stun && d.vx * wd[0] + d.vz * wd[1] > 1.0) m._wrongFoot(d, H, { on: true, usr: true, kind: 'side', dir: wd, t: m.time });
  };
  // ---- the post
  MP._postStart = function (H) {
    var m = this, T = m.teams[H.team];
    if (m.ball.holder !== H || H.act || m.phase !== 'live' || !m.off || m.off.team !== H.team) return false;
    if (dHoop(H, T.s * HX) > 8.5) return false;
    H.drive = null; H.ai = null; H.seqB = null; H.post = true;
    H.postUp = { t: 0, bt: 0, mv: 0, ai: !(H.isMe && !m.autoMe), next: (H.big ? 1.4 : 1.0) + m.R() * (H.big ? 1.1 : 0.8) };
    m._ev('post', { who: H.name, me: H.isMe && !m.autoMe, team: H.team, on: true });
    return true;
  };
  MP._postEnd = function (H, why) {
    var m = this; if (!H.postUp) return;
    H.postUp = null; if (why !== 'move' && why !== 'shot') H.post = false;
    if (H.hd) { H.hd.ax = H.x; H.hd.az = H.z; H.hd.last = m.time; }
    m._ev('post', { who: H.name, me: H.isMe && !m.autoMe, team: H.team, on: false, why: why || '' });
  };
  // push: 0..1 backing him down; lat: -1..1 along the baseline (+ = your right as you face the rim)
  MP._postTick = function (T, D, H, dt, push, lat) {
    var m = this, P = H.postUp, f = m._toRim(H), r = rightOf(f), d = m._defOf(H), hx = T.s * HX, dh = dHoop(H, hx);
    P.t += dt; P.bt = Math.max(0, P.bt - dt);
    H.lookAt = { x: H.x - f[0] * 3, z: H.z - f[1] * 3 }; H.faceLook = true; H.dribT = 1;
    var front = d && !d.act && d.stun <= 0 && dist(d, H) < 1.4 && ((d.x - H.x) * f[0] + (d.z - H.z) * f[1]) > 0.1;
    var tx = H.x + r[0] * lat * 0.8, tz = H.z + r[1] * lat * 0.8;
    if (push > 0.3 && dh > 1.6) {
      if (!front) { if (!(d && dist(d, H) < 0.8 && ((d.x - H.x) * f[0] + (d.z - H.z) * f[1]) > 0.1)) { tx += f[0] * 1.2; tz += f[1] * 1.2; } }   // v90.2 a man reaching or off balance is still a body in the way
      else if (P.bt <= 0) {       // a bump: shoulder into him, one dribble's worth of ground
        P.bt = 0.62;
        // v90 (Shine: "posting up with much more strength than your defender will make you back them down way easier"):
        // the ground a bump takes is the strength between them. Even is a hard half step, a mismatch is a stride and now and
        // then knocks him off balance, and a much weaker man is leaning on a wall.
        var G = m._guard(d), e = m._muscle(H, d), gain = clamp(0.3 + e * (e > 0 ? 0.46 : 0.24) - G.id * 0.12 + (m.R() - 0.5) * 0.12, 0.02, 0.85);
        P.gain = gain; P.gT = 0.25 + Math.max(0, gain - 0.3) * 0.45; P.n = (P.n || 0) + 1;
        var won = e > 0.35 && m.R() < (e - 0.35) * 0.45;
        d.vx += f[0] * gain * 2.6; d.vz += f[1] * gain * 2.6;
        if (won) m._shove(d, f, clamp(e, 0, 1) * 0.6);
        m._ev('bump', { who: H.name, by: d.name, me: H.isMe && !m.autoMe, byMe: d.isMe && !m.autoMe, post: true, gain: gain, won: won });
      }
    }
    var deep = P.gT > 0 && P.gain > 0.4;
    if (P.gT > 0) { P.gT -= dt; tx += f[0] * P.gain * 1.4; tz += f[1] * P.gain * 1.4; }
    // however far he moves him, he stops with room to go up: not underneath the basket
    var over = 1.45 - ((hx - tx) * f[0] - tz * f[1]); if (push > 0.3 && over > 0) { over = Math.min(over, Math.max(0, (tx - H.x) * f[0] + (tz - H.z) * f[1])); tx -= f[0] * over; tz -= f[1] * over; }
    setT(H, clamp(tx, -BASE + 0.4, BASE - 0.4), clamp(tz, -SIDE + 0.4, SIDE - 0.4), deep ? 'jog' : 'walk');
  };
  // the drop step: one big step past his hip to the rim
  MP._dropStep = function (H, side) {
    var m = this; if (m.ball.holder !== H || H.act) return false;
    var f = m._toRim(H), r = rightOf(f), d = m._defOf(H), ex = unit2(f[0] * 0.8 + r[0] * side * 0.6, f[1] * 0.8 + r[1] * side * 0.6);
    m._postEnd(H, 'move'); H.post = true;
    H.act = { type: 'dropstep', t: 0, T: 0.42, dir: ex, side: side, pose: 'drive', pdir: ex, frame: 0, user: H.isMe && !m.autoMe };
    H.burst = 0.35; setT(H, H.x + ex[0] * 1.8, H.z + ex[1] * 1.8, 'sprint');
    m._ev('move', { who: H.name, move: 'dropstep', label: 'DROP STEP', team: H.team, me: H.isMe && !m.autoMe, q: 1 });
    if (d && dist(d, H) < 1.8) {
      var dl = ((d.x - H.x) * r[0] + (d.z - H.z) * r[1]) * side;
      if (dl > 0.25 && m.R() < 0.55 + m._guard(d).id * 0.3) H.act.into = d;      // he was sealing that side
      else { if (!(d.biteRec > 0)) d.react += 0.2; d.biteRec = 0.45; d.hung = 0.35; }
    }
    return true;
  };
  MP._dropTick = function (H, A, dt) {
    var m = this;
    A.frame = Math.min((NF.drive || 6) - 1, Math.floor(A.t / A.T * (NF.drive || 6)));
    if (A.into && !A.hit && dist(A.into, H) < 0.8 && m._moveThru(H, A)) { /* v90 his hip moves the man sealing that side */ }
    else if (A.into && !A.hit && dist(A.into, H) < 0.8) {
      A.hit = true; H.vx *= 0.25; H.vz *= 0.25;
      m._ev('bump', { who: H.name, by: A.into.name, me: H.isMe && !m.autoMe, byMe: A.into.isMe && !m.autoMe, front: true });
      if (m.R() < 0.06) { H.act = null; m._offFoul(H, A.into); return; }
    }
    if (!A.hit) setT(H, H.x + A.dir[0] * 2, H.z + A.dir[1] * 2, 'sprint'); else setT(H, H.x, H.z, 'walk');
    if (A.t < A.T) return;
    H.act = null; if (m.ball.holder !== H) return;
    var T = m.teams[H.team], dh = dHoop(H, T.s * HX);
    if (H.hd) { H.hd.ax = H.x; H.hd.az = H.z; H.hd.last = m.time; }
    if (A.hit) { m._postStart(H); return; }          // stood up: back to the post
    var mine = H.isMe && !m.autoMe;   // v89: who has him now, not who started the move
    if (!mine && dh < 3.2) { H.src = 'post'; m._shoot(H, m._shotEV(H, 0), H.canDunk && dh < 2.3 && g(H.a, 'dunk') >= 55 && m.R() < 0.7 * tm(H, 'dunk', 0.4, 1.35) ? 'dunk' : 'layup'); return; }
    if (!mine) { H.post = false; m._startDrive(T, H); }
  };
  // a computer player's post game: back him down, then a move from his ratings and his post tendencies.
  // v60 (Shine: "add those and a post fade, and bigs should post up more obviously"; "hooks and stuff like that are based
  // off of inside scoring"): every move's weight starts from his Inside scoring, then what else it needs, then his
  // tendency for it. A big backs down longer (two or three bumps you can see), and a face-up is a move of its own
  MP._postAI = function (T, D, H, dt) {
    var m = this, P = H.postUp, hx = T.s * HX, dh = dHoop(H, hx);
    m._postTick(T, D, H, dt, P.t < P.next ? 1 : 0, 0);
    // v90 he feels how the bumps are going: moving his man, he keeps going until he is under the rim; leaning on a wall, he
    // stops wasting the clock and gets to his move
    if (P.n && P.n !== P.nSeen) {
      P.nSeen = P.n;
      if (P.gain > 0.42 && dh > 2.2 && (P.more || 0) < 3 && m.shot > 5) { P.more = (P.more || 0) + 1; P.next = Math.max(P.next, P.t + 0.66); }
      else if (P.gain < 0.12 && P.n >= 2) P.next = Math.min(P.next, P.t + 0.2);
    }
    if (P.t < P.next && m.shot > 3 && dh > 1.8) return;
    var d = m._defOf(H), e = m._shotEV(H, 0), fr = m._toRim(H), r = rightOf(fr);
    var side = d ? (((d.x - H.x) * r[0] + (d.z - H.z) * r[1]) > 0 ? -1 : 1) : (m.R() < 0.5 ? 1 : -1);
    var ins = (g(H.a, 'inside') - 60) / 40, dr = (g(H.a, 'dribble') - 55) / 50, md = (g(H.a, 'mid') - 60) / 40, sg = ((H.str || 60) - 60) / 60;
    var w = { hook: 0.45 + 0.9 * ins, drop: 0.3 + 0.5 * ins + 0.7 * sg, spin: 0.15 + 0.4 * ins + 0.6 * dr, fade: 0.1 + 0.55 * ins + 0.35 * md,
      face: 0.12 + 0.6 * dr + 0.4 * md, kick: 0.25 };
    if (d) { var em = m._muscle(H, d); w.drop += 0.45 * em; w.hook += 0.2 * em; if (em < 0) { w.face -= 0.35 * em; w.fade -= 0.25 * em; w.kick -= 0.3 * em; } }   // v90 over a weaker man he goes through him, against a stronger one he goes away from him or gives it up
    w.hook *= tm(H, 'hook', 0.2, 1.9); w.drop *= tm(H, 'dropstep', 0.2, 1.9); w.spin *= tm(H, 'postSpin', 0.2, 2);
    w.fade *= tm(H, 'postFade', 0.2, 2.2); w.face *= tm(H, 'faceUp', 0.2, 2.2); w.kick *= tm(H, 'share', 0.6, 1.5);
    Object.keys(w).forEach(function (k) { w[k] = Math.max(0.02, w[k]); });
    if (dh > 4.4) { w.hook *= 0.3; w.fade *= 1.6; w.face *= 1.4; }
    if (m.shot < 2.5) { w.face *= 0.2; w.kick *= 0.4; }
    var tot = 0, k, pick = 'hook'; for (k in w) tot += w[k];
    var x = m.R() * tot; for (k in w) { x -= w[k]; if (x <= 0) { pick = k; break; } }
    if (pick === 'kick') {
      var best = m._bestPass(T, H);
      if (best && best.p) { m._postEnd(H, 'pass'); m._passTo(H, best.p, 'kick'); return; }
      pick = 'hook';
    }
    if (pick === 'drop') { m._dropStep(H, side); return; }
    if (pick === 'spin') { m._spinMove(H, side, true); return; }
    if (pick === 'face') {        // turns to face: from here it's his jab, his drive or his jumper, like any handler
      m._postEnd(H, 'face'); H.faced = m.time; H.think = 0.25 + m.R() * 0.2; H.pTry = m.time;
      m._ev('move', { who: H.name, move: 'faceup', label: 'FACE UP', team: H.team, me: false, q: 1 });
      return;
    }
    m._postEnd(H, 'shot'); H.src = 'post';
    if (pick === 'fade') H.fadeNext = true; else H.hookNext = true;
    m._shoot(H, e, e.d < 1.7 ? 'layup' : 'jumper');
  };
  var c55H = MP._handler;
  MP._handler = function (T, D, H, dt, forced) {
    var m = this;
    if (H.postUp && !forced) { m._postAI(T, D, H, dt); return; }
    // a post player with it on the block, or a big with a mismatch: he posts up
    if (!forced && !H.act && !H.drive && !H.postUp && H.post && (!H.pTry || m.time - H.pTry > 4) && dHoop(H, T.s * HX) < 6.5) {
      H.pTry = m.time;
      if (m.R() < 0.8 * tm(H, 'post', 0.35, 1.3) && m._postStart(H)) return;
    }
    // v60: a big who catches it near the block, or any player with a smaller man on him down low, backs him down
    // too (not just the one the play was for), the more so the better his Inside scoring and post tendency
    if (!forced && !H.act && !H.drive && !H.postUp && !H.post && !m.street && m.off && (m.off.stage === 'set' || m.off.stage === 'action') && m.shot > 5 &&
        (!H.pTry || m.time - H.pTry > 5) && !(H.faced && m.time - H.faced < 6)) {
      var dh0 = dHoop(H, T.s * HX), md0 = m._defOf(H), em0 = md0 ? m._muscle(H, md0) : 0, small = md0 && ((H.hIn || 78) - (md0.hIn || 78) >= 3 || (em0 > 0.6 && g(H.a, 'inside') >= 60));   // v90 a much weaker man is a mismatch too
      if (dh0 < (small ? 6.5 : 5.2) && (H.big || small)) {
        H.pTry = m.time;
        var pc = (H.big ? 0.3 : 0.1) + (small ? 0.25 : 0) + clamp((g(H.a, 'inside') - 65) / 60, -0.2, 0.3) + 0.12 * em0;
        if (m.R() < clamp(pc, 0.05, 0.9) * tm(H, 'post', 0.25, 1.5) && m._postStart(H)) return;
      }
    }
    // v90.1 the park: nobody to run a play for him, so a man much stronger than the one on him walks him in from further out
    if (!forced && m.street && !m.street.prac && !H.act && !H.drive && !H.postUp && !H.post && m.phase === 'live' && m.shot > 6 && (!H.pTry || m.time - H.pTry > 5)) {
      var ds = m._defOf(H), es = ds ? m._muscle(H, ds) : 0;
      if (es > 0.5 && g(H.a, 'inside') >= 60 && dHoop(H, T.s * HX) < 8.2 && dist(ds, H) < 2) {
        H.pTry = m.time;
        if (m.R() < clamp(0.2 + 0.25 * es + (g(H.a, 'inside') - 65) / 100, 0.1, 0.6) * tm(H, 'post', 0.4, 1.4) && m._postStart(H)) { H.postUp.next = 2.4 + m.R(); return; }
      }
    }
    return c55H.call(this, T, D, H, dt, forced);
  };
  // yours: the circle drives the post
  var c55HT = MP._hdlTick;
  MP._hdlTick = function (T, D, H, dt) {
    var m = this;
    if (!H.postUp) return c55HT.call(this, T, D, H, dt);
    var I = m.padI, hd = H.hd; if (!I) return;
    if (!hd || !hd.user || m.time - hd.last > 0.12) hd = m._hdlStart(H, true);
    hd.last = m.time; m.hd = hd;
    var B = hd.B = m._basis(), f = m._toRim(H), r = rightOf(f);
    if (H.act) { H.hdl = m._hdlOut(H, dt); return; }
    var evs = I.tick(dt);
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'spin') { if (m._spinMove(H, m._spinSide(H, e, B), true)) { H.hdl = m._hdlOut(H, dt); return; } continue; }
      if (e.type === 'commit') {
        var w = unit2(B.rx * e.dir[0] + B.fx * e.dir[1], B.rz * e.dir[0] + B.fz * e.dir[1]), fw = w[0] * f[0] + w[1] * f[1], lw = w[0] * r[0] + w[1] * r[1];
        if (fw > 0.2 && Math.abs(lw) > 0.25) { m._dropStep(H, lw > 0 ? 1 : -1); return; }   // out of the circle toward the rim on one side: drop step
        m._postEnd(H, 'face'); return c55HT.call(this, T, D, H, 0);                       // otherwise: face up
      }
      if (e.type === 'move' && e.id === 'lean' && e.dir) {
        var w2 = unit2(B.rx * e.dir[0] + B.fx * e.dir[1], B.rz * e.dir[0] + B.fz * e.dir[1]), l2 = w2[0] * r[0] + w2[1] * r[1], f2 = w2[0] * f[0] + w2[1] * f[1];
        if (Math.abs(l2) > 0.7 && f2 > -0.3 && (e.speed || 0) > 3) { m._dropStep(H, l2 > 0 ? 1 : -1); return; }
      }
    }
    var on = I.st === 'in', wx = on ? B.rx * I.x + B.fx * I.y : 0, wz = on ? B.rz * I.x + B.fz * I.y : 0;
    var push = Math.max(0, wx * f[0] + wz * f[1]), lat = clamp(wx * r[0] + wz * r[1], -1, 1);
    m._postTick(T, D, H, dt, push > 0.3 ? push : 0, Math.abs(lat) > 0.3 ? lat : 0);
    H.hdl = m._hdlOut(H, dt);
  };
  // the man guarding a post-up: body on him, between him and the rim
  var c55Def = MP._defense;
  MP._defense = function (D, O, dt) {
    c55Def.call(this, D, O, dt);
    var m = this, H = m.ball.holder; if (!H || !H.postUp || H.team !== O.t) return;
    var d = m._defOf(H); if (!d || d.act || d.stun > 0 || (d.isMe && !m.autoMe && m.mc && m.mc.man)) return;
    var f = m._toRim(H); setT(d, H.x + f[0] * 0.62, H.z + f[1] * 0.62, 'run'); d.lookAt = H; d.guardBall = true;
  };
  // v90.2 (Shine: "when he's posting up he's like posting through me and clipping past me"): in the post the two bodies are
  // solid. The ordinary nudge apart is too soft for a man leaning in on purpose, so here nobody ever gets inside the other:
  // whoever is pushing moves the other only as far as strength lets him, and takes the rest of it himself. You can't walk
  // through a man posting you up either: lean on him and you hold him (or get moved), go round him and you are round him.
  var POST_BODY = 0.56;
  var c90Sep = MP._separate;
  MP._separate = function () {
    c90Sep.call(this);
    var m = this, H = m.ball.holder; if (!H || !H.postUp || m.phase !== 'live') return;
    m._opp(H).p.forEach(function (d) {
      if (d.act && d.act.type === 'ankle' && d.act.kind === 'fall') return;
      var dx = d.x - H.x, dz = d.z - H.z, dd = hyp(dx, dz); if (dd >= POST_BODY) return;
      var f = m._toRim(H), nx = dd > 1e-3 ? dx / dd : f[0], nz = dd > 1e-3 ? dz / dd : f[1], over = POST_BODY - dd;
      var vh = H.vx * nx + H.vz * nz, vd = -(d.vx * nx + d.vz * nz), kd = clamp(0.5 + 0.35 * m._muscle(H, d), 0.15, 0.85);   // kd: how much of it the defender gives
      if (H.postUp.gT > 0 && vh > 0) kd = Math.max(kd, 0.9);       // a bump that has landed: the ground it takes was already settled by strength
      else if (vd > 0.2 && vh <= 0.2) kd = clamp(kd + 0.4, 0.6, 1);   // only the defender is leaning in: the man with the ball is planted
      // a defender walking into him is stopped where he is, back along the way he came (he doesn't slide round the body)
      var dv = hyp(d.vx, d.vz), cs = dv > 0.2 ? vd / dv : 0;
      if (cs > 0.5) { d.x -= d.vx / dv * over * kd / cs; d.z -= d.vz / dv * over * kd / cs; }
      else { d.x += nx * over * kd; d.z += nz * over * kd; }
      H.x -= nx * over * (1 - kd); H.z -= nz * over * (1 - kd);
      // and neither keeps walking into the other
      if (vh > 0) { H.vx -= nx * vh * (1 - kd); H.vz -= nz * vh * (1 - kd); }
      if (vd > 0) { d.vx += nx * vd * kd; d.vz += nz * vd * kd; }
      if (vd > 0.2 && cs > 0.3) { var tx = -nz, tz = nx, vt = d.vx * tx + d.vz * tz; d.vx -= tx * vt * 0.6; d.vz -= tz * vt * 0.6; d.x -= tx * vt * 0.6 / 60; d.z -= tz * vt * 0.6 / 60; }   // chest to back, his feet grip: leaning on him is not a way round him
      d.x = clamp(d.x, -BASE + 0.25, BASE - 0.25); d.z = clamp(d.z, -SIDE + 0.25, SIDE - 0.25);
      var d2 = hyp(d.x - H.x, d.z - H.z); if (d2 < POST_BODY - 0.01) { H.x = d.x - nx * POST_BODY; H.z = d.z - nz * POST_BODY; }   // his back is to the wall: the post player is the one who stops
    });
  };
  // the post pose, and the turn of a spin
  var c55Anim = MP._anim;
  MP._anim = function (p, dt) {
    c55Anim.call(this, p, dt);
    if (p.postUp && !p.act && this.ball.holder === p) { p.pose = 'post'; p.t += dt; p.frame = Math.floor(p.t * 4.5) % (NF.post || 4); p.pdir = null; }
  };
  var c55Move = MP._move;
  MP._move = function (p, dt) {
    var A = p.act;
    // v55.1 (Shine: "it stops me and then makes me shoot going in a direction, it should be fluid"): a running jumper
    // keeps his feet moving through the gather, takes that speed up with him and floats on through the release
    if (A && A.type === 'shot' && A.dv && p.y <= 0.02 && !A.jumped) {
      var kg = Math.exp(-dt * (A.fade ? 7 : A.mom ? 2.2 : 5));
      p.vx *= kg; p.vz *= kg;
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.x = clamp(p.x, -BASE + 0.25, BASE - 0.25); p.z = clamp(p.z, -SIDE + 0.25, SIDE - 0.25);
      setT(p, p.x, p.z, 'walk');
      if (A.face) { var kf = 1 - Math.exp(-dt * 14); p.fx += (A.face[0] - p.fx) * kf; p.fz += (A.face[1] - p.fz) * kf; var fl = hyp(p.fx, p.fz) || 1; p.fx /= fl; p.fz /= fl; }
      p.hist.push(p.x, p.z); if (p.hist.length > HISTN) p.hist.splice(0, 2);
      return;
    }
    if (A && A.type === 'shot' && A.dv && p.y > 0.02) {   // in the air: the drift carries him (no feet on the floor to stop it)
      if (A.tAir == null) { A.tAir = A.t; if (A.mom) A.dv = [p.vx * 0.95, p.vz * 0.95]; }   // what he still had at the jump
      var k = Math.exp(-(A.t - A.tAir) * (A.mom ? 1.8 : 2.2));
      p.vx = A.dv[0] * k; p.vz = A.dv[1] * k;
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.x = clamp(p.x, -BASE + 0.25, BASE - 0.25); p.z = clamp(p.z, -SIDE + 0.25, SIDE - 0.25);
      p.vy -= 20 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; }
      setT(p, p.x, p.z, 'walk');
      if (A.face) { p.fx = A.face[0]; p.fz = A.face[1]; }
      p.hist.push(p.x, p.z); if (p.hist.length > HISTN) p.hist.splice(0, 2);
      return;
    }
    c55Move.call(this, p, dt);
    if (A && A.type === 'spin') { var an = A.a0 + A.sgn * Math.PI * 2 * Math.min(1, A.t / A.T); p.fx = Math.cos(an); p.fz = Math.sin(an); }
  };
  var c55Act = MP._act;
  MP._act = function (p, dt) {
    var A = p.act;
    if (A && A.type === 'spin') { A.t += dt; this._spinTick(p, A, dt); return; }
    if (A && A.type === 'dropstep') { A.t += dt; this._dropTick(p, A, dt); return; }
    return c55Act.call(this, p, dt);
  };
  // ---- shots: fadeaways, hooks, momentum
  var c55Shoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this, v = [p.vx, p.vz], sp = hyp(v[0], v[1]), wasPost = !!p.postUp, fade = !!p.fadeNext, hook = !!p.hookNext;
    p.fadeNext = false; p.hookNext = false;
    if (wasPost) m._postEnd(p, 'shot');
    var k0 = kind || (e.d < 1.6 ? 'layup' : 'jumper');
    // a computer shooter crowded in the mid-range who can shoot it fades on his own now and then
    if (!fade && k0 === 'jumper' && !(p.isMe && !m.autoMe) && e.d > 2.6 && e.d < 7 && e.c > 0.22 && m.R() < (wasPost ? (0.2 + 0.4 * clamp((g(p.a, 'inside') - 60) / 25, 0, 1)) * tm(p, 'postFade', 0.15, 1.8) : 0.6 * clamp((g(p.a, 'mid') - 60) / 25, 0, 1) * tm(p, 'fade', 0.15, 1.8))) fade = true;
    var fromPost = wasPost || p.src === 'post';
    c55Shoot.call(this, p, e, kind);
    var A = p.act; if (!A || A.type !== 'shot') return;
    var f = m._toRim(p);
    A.face = f; A.postShot = fromPost;
    if (A.kind === 'jumper') {
      if (fade) {
        A.fade = true; A.pose = 'fade';
        var r = rightOf(f), lat = v[0] * r[0] + v[1] * r[1];
        A.dv = [-f[0] * 2.8 + r[0] * lat * 0.3, -f[1] * 2.8 + r[1] * lat * 0.3];
      } else if (hook || wasPost) { A.hook = true; A.pose = 'layup'; A.dv = [f[0] * 0.5, f[1] * 0.5]; }
      else if (sp > 1.2) { A.dv = [v[0], v[1]]; A.mom = sp; }
      if (A.dv) { p.vx = v[0]; p.vz = v[1]; }   // no dead stop: the gather eats the speed (a fade's quickly, a runner's hardly)
    }
  };
  // v89 a fadeaway already gets its room from the step it takes away from him (the distance): it was 0.62 on top of that,
  // so a man you were smothering read as open the moment he leaned back
  var FADE_C = 0.85;
  var c55EV = MP._shotEV;
  MP._shotEV = function (p, cb, kind) {
    var m = this, r = c55EV.call(this, p, cb, kind), A = p.act;
    if (!A || A.type !== 'shot') return r;
    var b = r.base, c = r.c, sh = 1;   // sh: how much of the contest this kind of shot gets away from
    if (A.kind !== 'jumper') {   // v60 a finish out of a post move (drop step, post spin): half his layup, half his Inside scoring
      if (A.postShot && A.kind === 'layup') { var rl = Math.max(g(p.a, 'layup'), p.canDunk ? g(p.a, 'dunk') * 0.95 : 0); b += (0.5 * rl + 0.5 * g(p.a, 'inside') - rl) * 0.0075; }
      else return r;
    } else if (A.postShot) {     // v60 a hook or a post fade: his Inside scoring, whatever the base read used at this distance
      var dd = r.d != null ? r.d : dHoop(p, m.teams[p.team].s * HX), used = dd < 4.2 ? (p.post ? g(p.a, 'inside') : 0.6 * g(p.a, 'mid') + 0.4 * g(p.a, 'inside')) : g(p.a, 'mid');
      var want = A.fade ? 0.7 * g(p.a, 'inside') + 0.3 * g(p.a, 'mid') : g(p.a, 'inside');
      b += (want - used) * (dd < 4.2 ? 0.005 : 0.0055);
    }
    if (A.kind !== 'jumper') { /* finish: no shot-type change */ }
    else if (A.fade && A.postShot) { b *= 0.9 + clamp((g(p.a, 'inside') - 72) / 220, -0.08, 0.1); sh = FADE_C; }
    else if (A.fade) { b *= 0.88 + clamp((g(p.a, 'mid') - 72) / 220, -0.08, 0.1); sh = FADE_C; }
    else if (A.hook) { b *= 0.97 + clamp((g(p.a, 'inside') - 70) / 300, -0.05, 0.06); sh = 0.85; }
    else if (A.mom) b *= 1 - clamp((A.mom - 2.4) * 0.022, 0, 0.1);
    c *= sh; r.cs *= sh; r.base = b; r.c = c; r.p = clamp(b * (1 - r.kc * c) + r.cb, 0.04, 0.93); r.ev = r.p * (r.three ? 3 : 2);
    return r;
  };
  // ---- your buttons
  MP._wantFade = function () { var I = this.padI; return !!(I && (I.st === 'in' || I.st === 'out') && I.y < -0.4); };
  var c55Cmd = MP.command;
  MP.command = function (cmd, arg) {
    var m = this, me = m.me; if (!me) return false;
    var st = m.userState(), mine = m.ball.holder === me && !m.autoMe;
    if (cmd === 'post') {
      if (!mine) return false;
      if (me.postUp) { m._postEnd(me, 'face'); return true; }
      if (me.act || st === 'shot') return false;
      if (me.drive) me.drive = null;
      return m._postStart(me);
    }
    if (cmd === 'spin') { if (!mine || me.act) return false; return m._spinMove(me, 0, !!me.postUp); }
    if (cmd === 'btb') { if (!mine || me.act || !m._ctl(me)) return false; return m._btb(me); }
    if (cmd === 'shoot' && mine && (st === 'ball' || st === 'drive' || (me.postUp && st === 'busy'))) {
      if (m._wantFade()) me.fadeNext = true;
      if (me.postUp) {
        if (!me.fadeNext) me.hookNext = true;
        var e = m._shotEV(me, 0); me.src = 'post'; m._shoot(me, e, e.d < 1.7 ? 'layup' : 'jumper'); return true;
      }
      var ok = c55Cmd.call(this, cmd, arg); if (!ok) { me.fadeNext = false; me.hookNext = false; }
      return ok;
    }
    return c55Cmd.call(this, cmd, arg);
  };
  // the post ends when the ball goes
  var c55Tick = MP.tick;
  MP.tick = function (dt) {
    c55Tick.call(this, dt);
    var m = this, H = m.ball.holder;
    m.all.forEach(function (p) { if (p.postUp && (H !== p || m.phase !== 'live')) { p.postUp = null; p.post = false; } });
  };
  MP.postView = function () { var me = this.me; return me && me.postUp ? { t: me.postUp.t } : null; };


  // ------------------------------------------------------------------ v56 (Shine): the reach
  // "if you're more on the right side of the person you reach on that arm, so if the ball's on his left and you're on his
  // left you steal it on that side, but if you reach on that side and they cross and you reach on the side without the
  // ball it punishes you by freezing you: you reach, I teach. For the others too. And put the steal attribute into it."
  // A reach goes in with the arm on the side you're on (straight in front of him: the side the ball is on as you start).
  // It lands a beat later (quick hands, the Steal rating, land sooner). Where the ball is THEN decides it:
  //   on your side    the old steal roll (Steal against Dribble, and how open it is), or a foul, or nothing
  //   the other side  he took it away from your hand: you're frozen reaching at nothing (shorter for a good stealer)
  function faceOf(p) { var l = hyp(p.fx || 0, p.fz || 0); return l > 0.01 ? [p.fx / l, p.fz / l] : [1, 0]; }
  // which side of him the ball is on (+1 his right, as rightOf counts it)
  MP._ballSide = function (H) {
    var m = this, b = m.ball;
    if (H.bsOv && m.time < H.bsOv.until) return H.bsOv.side;
    var r = rightOf(faceOf(H)), lat = (b.x - H.x) * r[0] + (b.z - H.z) * r[1];
    if (Math.abs(lat) > 0.07) return lat > 0 ? 1 : -1;
    return (H.hand || 1) * (m._handSign || 1) > 0 ? 1 : -1;
  };
  // which side of him a defender is on, and so which arm he reaches with
  MP._reachSide = function (d, H) {
    var r = rightOf(faceOf(H)), lat = (d.x - H.x) * r[0] + (d.z - H.z) * r[1];
    return Math.abs(lat) > 0.16 ? (lat > 0 ? 1 : -1) : this._ballSide(H);
  };
  MP._gamble = function (d, a, opp) {
    var m = this, G = m._guard(d), st = g(d.a, 'steal'), side = m._reachSide(d, a), bs = m._ballSide(a);
    // a computer defender who can read it doesn't reach for a ball that isn't on his side (a gambler sometimes does)
    if (opp != null && side !== bs && m.R() < (0.3 + 0.65 * G.st) * tm(d, 'steal', 1.15, 0.7)) return false;
    var r = rightOf(faceOf(a)), dir = [r[0] * side, r[1] * side];
    var hit = clamp(0.26 - (st - 50) / 300, 0.12, 0.3);   // the windup: a slow pair of hands can be read and crossed away from
    d.act = { type: 'swipe', pose: 'swipe', t: 0, T: hit + 0.26, hit: hit, frame: 0, side: side, on: a, opp: opp, dir: dir, pdir: dir };
    setT(d, d.x + (a.x - d.x) * 0.15, d.z + (a.z - d.z) * 0.15, 'walk');
    m._ev('reach', { who: d.name, on: a.name, side: side, me: d.isMe && !m.autoMe, onMe: a.isMe && !m.autoMe, team: d.team });
    // a computer handler with the handle for it sees it coming and takes it away from the hand (quick hands leave him less time)
    if (!(a.isMe && !m.autoMe) && side === bs && !a.act && m.ball.holder === a) {
      var pc = clamp((g(a.a, 'dribble') - 58) / 45, 0, 0.6) * clamp((hit - 0.07) / 0.15, 0.25, 1);
      if (m.R() < pc) m._teachCross(a, -bs);
    }
    return true;
  };
  MP._teachCross = function (H, side) {
    var m = this, hd = H.hd;
    H.hand = side * (m._handSign || 1); H.bsOv = { side: side, until: m.time + 0.55 };
    if (hd) { hd.snap = 1; hd.ph = 0.42; hd.dep = 1; hd.crossT = m.time; hd.crossDep = 1; hd.mv = { id: 'cross', label: 'CROSSOVER', t: m.time }; if (hd.I && hd.I.reset) hd.I.reset(H.hand < 0 ? -1 : 1); }
    m._ev('move', { who: H.name, move: 'cross', label: 'CROSSOVER', team: H.team, me: false });
  };
  MP._userSteal = function (d, H) {
    if (dist(d, H) < 1.75) this._gamble(d, H);
    else { var r = rightOf(faceOf(H)), sd = this._reachSide(d, H), dir = [r[0] * sd, r[1] * sd]; d.act = { type: 'swipe', pose: 'swipe', t: 0, T: 0.4, hit: 0.18, frame: 0, side: sd, on: H, air: true, dir: dir, pdir: dir }; }
  };
  MP._swipeTick = function (d, A, dt) {
    var m = this, a = A.on;
    A.frame = A.t < A.hit * 0.6 ? 0 : A.t < A.hit + 0.12 ? 1 : 2;
    if (!A.done && A.t >= A.hit) {
      A.done = true;
      if (!A.air && a && m.ball.holder === a && m.phase === 'live' && dist(d, a) < 1.9) {
        var bs = m._ballSide(a), G = m._guard(d), gd = d.gd;
        if (bs !== A.side) { m._reachTeach(d, a, A); return; }
        var base = g(d.a, 'steal') - g(a.a, 'dribble'), ps;
        if (A.opp == null) ps = clamp(0.2 + base / 100, 0.04, 0.5) * clamp(0.3 + m._stealOpp(d, a) * 0.95, 0.4, 1.5);   // yours: your timing is the read
        else ps = clamp((0.215 + base / 125) * (0.35 + A.opp), 0.03, 0.5);
        ps = Math.min(0.85, ps * 1.15 * (1 + 0.35 * bw(d, 'glove')) * (1 - 0.4 * bw(a, 'handle')));   // right side, right arm: a cleaner swipe than the old blind reach
        if (m.R() < ps) { m._steal(d, a); return; }
        var n = gd && gd.poss === m.possN ? gd.reaches : 0;
        if (gd) { gd.reaches = n + 1; gd.lungeT = m.time; }
        if (m.R() < 0.1 + 0.07 * n + (1 - G.st) * 0.08) { d.act = null; m._foul(d, a, 0); return; }
        if (!(d.biteRec > 0)) d.react += 0.15;
        d.biteRec = 0.4;     // got a piece of nothing: a beat to get set again
      }
    }
    if (A.t >= A.T) d.act = null;
  };
  MP._reachTeach = function (d, a, A) {
    var m = this, st = g(d.a, 'steal'), gd = d.gd;
    var T = clamp(1.0 - (st - 60) / 160, 0.7, 1.15);
    d.act = { type: 'ankle', kind: 'freeze', pose: 'frozen', t: 0, T: T, frame: 0, dir: A.dir, pdir: A.dir, slide: 0.4, teach: true };
    d.ankT = 0.4; d.bite = null; d.ai = null; d.drive = null;
    setT(d, d.x + A.dir[0] * 0.4, d.z + A.dir[1] * 0.4, 'sprint');
    if (gd) { gd.reaches = (gd.poss === m.possN ? gd.reaches : 0) + 1; gd.lungeT = m.time; }
    d.biteRec = Math.max(d.biteRec || 0, 0.3);
    a.burst = Math.max(a.burst || 0, 0.35);
    m._ev('reachteach', { who: d.name, by: a.name, team: a.team, me: d.isMe && !m.autoMe, byMe: a.isMe && !m.autoMe });
    m._feed((a.isMe ? 'You take ' : a.name + ' takes ') + 'it away from ' + (d.isMe ? 'your' : d.name + "'s") + ' reach and ' + (d.isMe ? "you're" : "he's") + ' frozen.', a.team);
    if (m._mcOn && m._mcOn()) { if (a.isMe) { m._tg(0.5, 'Beat the reach'); if (m._fireAdd) m._fireAdd(0.06); } else if (d.isMe) m._tg(-0.5, 'Reached and got frozen'); }
    // a computer handler looks to go right at the hole it left
    if (!(a.isMe && !m.autoMe)) a.think = Math.min(a.think || 0, 0.05);
  };
  var c56Act = MP._act;
  MP._act = function (p, dt) {
    var A = p.act;
    if (A && A.type === 'swipe') { A.t += dt; this._swipeTick(p, A, dt); return; }
    return c56Act.call(this, p, dt);
  };
  // the glow on your STEAL button: only when the ball is on your side of him
  var c56View = MP.mcView;
  MP.mcView = function () {
    var m = this, V = c56View.call(this), me = m.me, H = m.ball.holder;
    if (V && H && H.team !== me.team && V.exposed > 0) { V.side = m._reachSide(me, H); if (m._ballSide(H) !== V.side) V.exposed = 0; }
    return V;
  };

  // v56.2 (Shine: "also add a CROSSED and a DROPPED"): a defender who bit and got wrong-footed but kept his feet is CROSSED
  var c56WF = MP._wrongFoot;
  MP._wrongFoot = function (d, H, bite) {
    c56WF.call(this, d, H, bite);
    if (d && H && !(d.act && d.act.type === 'ankle')) this._ev('crossed', { who: d.name, by: H.name, team: H.team, me: d.isMe && !this.autoMe, byMe: H.isMe && !this.autoMe });
  };

  // ------------------------------------------------------------------ v57 (Shine): the shot meter's green tip, like 2K
  // How wide the green at the top of your meter is (a share of the meter, about 0.04 .. 0.2): the rating for the shot you
  // are taking, how hard it's contested, a fade or a shot on the run, how deep it is, being on fire.
  MP.greenWindow = function (kind) {
    var m = this, p = m.me; if (!p) return 0.08;
    var a = p.a, A = p.act, w;
    if (kind === 'ft' || (A && A.type === 'ft')) return clamp(0.06 + (g(a, 'ft') - 50) / 45 * 0.09, 0.04, 0.17);
    if (!A || A.type !== 'shot') return 0.08;
    var e = m._shotEV(p, 0, A.kind), r;
    if (A.kind === 'dunk') r = g(a, 'dunk');
    else if (A.kind === 'layup') { r = Math.max(g(a, 'layup'), p.canDunk ? g(a, 'dunk') * 0.95 : 0); if (A.postShot) r = 0.5 * r + 0.5 * g(a, 'inside'); }
    else if (e.three) r = g(a, 'three');
    else if (A.postShot) r = A.fade ? 0.7 * g(a, 'inside') + 0.3 * g(a, 'mid') : g(a, 'inside');   // v60 post shots: Inside scoring
    else if (e.d < 4.2) r = A.hook ? g(a, 'inside') : 0.6 * g(a, 'mid') + 0.4 * g(a, 'inside');
    else r = g(a, 'mid');
    w = clamp(0.07 + (r - 50) / 45 * 0.1, 0.045, 0.19);
    if (A.kind !== 'jumper') w += 0.03;
    w *= 1 - 0.45 * clamp(e.c || 0, 0, 1.2);
    if (A.fade) w *= A.postShot ? 0.88 : 0.82;
    if (A.mom) w *= clamp(1.12 - A.mom * 0.05, 0.75, 1);
    if (e.three) w *= clamp(1 - Math.max(0, (e.d || 0) - 7.8) * 0.3, 0.35, 1);
    if (m.mc && m.mc.fire && m.mc.fire.on) w *= 1.3;
    return clamp(w, 0.025, 0.22);
  };

  // ------------------------------------------------------------------ v58 (Shine): shot selection
  // "even if people have nasty three ball they still shouldn't shoot when contested or overall not open ... if a player is
  // wide open or someone is giving them too much space they should take the three or get passed the ball ... it's an
  // overall tendency problem". One gate for every computer jumper, whatever path it comes from: the most contest he'll
  // rise into (a tough-shot maker a little more), unless the clock says shoot. Shots in the paint live with bodies.
  // v58.1: only the last-gasp heave is a free pass; before that the clock loosens what counts as good enough, a little at a time
  MP._lateClock = function () { var m = this; return (m.shot < 1.8 && m.clock > m.shot) || m.clock < 2.5; };
  MP._clockLeft = function () { var m = this; return Math.min(m.shot, m.clock); };
  MP._openLim = function (H, e) {
    var tc = Math.max(0, tk(H, 'contested')), u = clamp((8 - this._clockLeft()) / 6, 0, 1);
    return e.three ? 0.22 + 0.06 * tc + 0.2 * u : 0.32 + 0.08 * tc + 0.3 * u;
  };
  MP._jumperOK = function (H, e, kind) {
    if (kind && kind !== 'jumper') return true;
    if (!e || e.d < 4.2 || H.postUp || H.post) return true;
    if (this._lateClock()) return true;
    return this._cProj(H, e) <= this._openLim(H, e);
  };
  // v58.1: the ball comes out about half a second after he decides. A real shooter reads the closeout: a man flying at
  // him will be in his face by then, one drifting away won't. Project every defender along his run to the release.
  MP._cProj = function (H, e) {
    if (!e) return 0; if (e.cP != null) return e.cP;
    var m = this, D = m._opp(H).p, sv = [], r = null;
    D.forEach(function (o) {
      sv.push([o.x, o.z]);
      var dd = dist(o, H); if (dd < 0.7 || dd > 6 || o.stun > 0 || (o.act && o.act.type === 'ankle')) return;
      var ux = (H.x - o.x) / dd, uz = (H.z - o.z) / dd, vx = o.vx || 0, vz = o.vz || 0, vt = vx * ux + vz * uz;
      var T = 0.45, rc = Math.min(T, o.react || 0.2), top = Math.min(o.top || 7, 1.3 + 1.4 * Math.max(0, dd - 1));   // v93 he closes out under control
      // he keeps going his way until he sees it go up, then sprints at the shooter
      var close = Math.max(0, vt) * rc + Math.min(top, (Math.max(0, vt) + top) / 2) * (T - rc) * 0.6;
      close = Math.min(close, Math.max(0, dd - 0.6));
      var px = vx - vt * ux, pz = vz - vt * uz;   // his sideways drift carries on while he reacts
      o.x += ux * close + px * rc; o.z += uz * close + pz * rc;
    });
    try { r = m._shotEV(H, 0, 'jumper'); } finally { D.forEach(function (o, i) { o.x = sv[i][0]; o.z = sv[i][1]; }); }
    return (e.cP = r ? r.c : e.c);
  };
  // how much of a slasher he is (0..1): the drive tendency, the handle, the first step
  MP._slashOf = function (H) { return clamp(0.45 * Math.max(0, tk(H, 'drive')) + (g(H.a, 'dribble') - 72) / 45 + ((H.spd || 70) - 75) / 60, 0, 1); };
  // his handle and first step against the man on him (-0.6 .. 0.8): break down the weak defender, move it off the stopper
  MP._edgeOn = function (H, d) { if (!d) return 0.5; return clamp((g(H.a, 'dribble') * 0.55 + (H.spd || 70) * 0.45 - g(d.a, 'perD')) / 40, -0.6, 0.8); };
  // the best rim protector between him and the basket
  MP._rimGuard = function (D, hx) { var b = 0; D.p.forEach(function (q) { if (dHoop(q, hx) < 3.2) b = Math.max(b, g(q.a, 'intD') + (q.big ? 5 : 0)); }); return b; };
  // a computer shooter who isn't open doesn't take it: he goes, moves it, or works his man for a better one
  var c58Shoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this;
    if (!(p.isMe && !m.autoMe) && m.ball.holder === p && m.phase === 'live' && e) {
      var k0 = kind || (e.d < 1.6 ? 'layup' : 'jumper');
      if (k0 === 'jumper' && !m._jumperOK(p, e, k0) && m._noShot(p, e)) return;
    }
    return c58Shoot.call(this, p, e, kind);
  };
  MP._noShot = function (H, e) {
    var m = this, T = m.teams[H.team], hx = T.s * HX, again = m.time - (H.noShotT || -9) < 1.5;
    if (H.ai) m._aiEnd(H, 'reset');
    H.drive = null; H.seqB = null; H.noShotT = m.time;
    var lane = m._driveLane(H, hx), slash = m._slashOf(H);
    // v58.1 attack the closeout: a man flying at him is off balance. Shot fake, rip past him, one or two dribbles in
    var co = null; m._opp(H).p.forEach(function (o) { var dd = dist(o, H); if (dd < 1 || dd > 5.5 || o.stun > 0) return;
      var vt = ((o.vx || 0) * (H.x - o.x) + (o.vz || 0) * (H.z - o.z)) / dd; if (vt > 2.2 && (!co || dd < co.dd)) co = { o: o, dd: dd }; });
    if (co && !again && m.R() < 0.7 + 0.25 * slash) {
      m._pump(H, { T: 0.36, co: co.o });   // v134 you see the fake; he goes past him out of it (_act)
      return true;
    }
    if (lane && (slash > 0.1 || g(H.a, 'layup') >= 70) && m.R() < 0.5 + 0.4 * slash) {
      if (m._aiCtl(H) && !again) m._aiStart(H, true); else m._startDrive(T, H);
      return true;
    }
    var bp = m._bestPass(T, H);
    if (bp.p && (bp.ev > 0.85 || again) && m.R() < 0.85) { m._passTo(H, bp.p, 'pass'); return true; }
    if (!again && slash > 0.2 && m._aiCtl(H) && m._aiMay(H)) { m._aiStart(H, false); return true; }
    if (bp.p && m.R() < 0.7) { m._passTo(H, bp.p, 'pass'); return true; }
    H.think = Math.max(H.think || 0, 0.3); return true;
  };

  // ------------------------------------------------------------------ v59 FINISHING (Shine: "revamp the finishing, the dunk
  // animations are lame and one dimensional, add posterizations and add underhand layups away from where the defender is
  // on their hip"). A finish is read off where the nearest defender is against his line to the rim:
  //   at the rim / in front: a big dunker tries to go through him (the poster), anyone else protects it with two hands;
  //     a layup goes under to the other side (reverse) or steps round him (euro)
  //   on his hip: the ball goes out to the far side, underhand (the scoop) or one hand away from him
  //   nobody there: a dunker shows off (tomahawk, reverse, windmill: the better the dunker the more often), a layup is a
  //     layup or a finger roll
  // Everybody gets these, you included: what you see is what the defence gave you.
  var SHOWY = { windmill: 'a windmill', dunkrev: 'a reverse jam', clutch: 'a double clutch jam', cradle: 'a rock the cradle', btl: 'one between the legs', spin360: 'a 360', spinmill: 'a 360 windmill', glide: 'one from way out' };   // v113
  var POSTER = { poster: 1, poster2: 1, posthawk: 1 };
  Object.assign(NF, { dunk2: 4, tomahawk: 4, windmill: 4, dunkrev: 4, poster: 4, scoop: 4, revlay: 4, euro: 6 });
  Object.assign(BALL_IN_SPRITE, { dunk2: 1, tomahawk: 1, windmill: 1, dunkrev: 1, poster: 1, scoop: 1, revlay: 1, euro: 1 });
  MP._finRead = function (p) {
    var m = this, T = m.teams[p.team], hx = T.s * HX, ux = hx - p.x, uz = -p.z, ul = hyp(ux, uz) || 1; ux /= ul; uz /= ul;
    var best = null, bd = 3.2;
    m._opp(p).p.forEach(function (o) { var dd = dist(o, p); if (dd < bd && !(o.stun > 0) && !(o.act && o.act.type === 'ankle')) { bd = dd; best = o; } });
    if (!best) return { d: null, dist: 9, where: 'open', ux: ux, uz: uz, away: [-uz, ux] };
    var rx = best.x - p.x, rz = best.z - p.z, fwd = rx * ux + rz * uz, lat = rx * -uz + rz * ux;   // lat > 0: he's on the left of the line
    var where = fwd > 0.45 ? 'front' : fwd < -0.6 ? 'behind' : 'hip';
    if (fwd > 0 && dHoop(best, hx) < 1.7) where = 'rim';
    return { d: best, dist: bd, fwd: fwd, lat: lat, where: where, ux: ux, uz: uz, away: lat >= 0 ? [uz, -ux] : [-uz, ux] };
  };
  MP._posterOdds = function (p, d, rim) {
    var m = this, T = m.teams[p.team], dk = g(p.a, 'dunk'), sp = hyp(p.vx, p.vz);
    var mo = clamp((sp - 3.5) / 3, 0, 1), hlp = d !== m._defOf(p), atRim = rim || dHoop(d, T.s * HX) < 2.2;
    var pc = clamp((dk - 70) / 28, 0, 1) * 0.5 + clamp(((p.str || 60) - (d.str || 60)) / 120, -0.15 + 0.08 * mo, 0.2) + clamp((p.h - d.h) * 0.8, -0.25 + 0.1 * mo, 0.15)
      - clamp((g(d.a, 'block') - 65) / 140, 0, 0.25) + 0.08 * tk(p, 'dunk') + 0.2 * tk(p, 'poster')   // v59 his posterizer tendency
      + 0.18 * mo + (atRim ? 0.08 : 0) + (hlp && atRim ? 0.08 : 0);
    if (!atRim) pc *= 0.45;
    if (!d.big && !hlp) pc *= 0.6;   // his own small man trailing into him: less of a poster than the big who came over
    if ((p.hIn || 78) < 80) pc *= 0.8;   // v61.4 a guard going through a big is the highlight of the night, not every night
    return pc;
  };
  MP._pickFin = function (p, kind, user) {
    var m = this, F = m._finRead(p), a = p.a, dk = g(a, 'dunk'), ly = g(a, 'layup'), sp = hyp(p.vx, p.vz), near = F.d && F.dist < 2.3;
    var T = m.teams[p.team], dh = dHoop(p, T.s * HX), r = { fin: kind, F: F, away: null, on: null };
    if (kind === 'dunk') {
      if (near && (F.where === 'front' || F.where === 'rim') && F.dist < 1.8) {
        // through him: the dunk rating, being stronger and taller, against his block. A real dunker goes looking for it
        // v61.1 (Shine: "explosive guards that get into the paint with momentum", "posters usually should happen on people
        // near the rim like rotating bigs"): a head of steam counts as much as size, and the man to dunk on is the one
        // at the rim or the help coming over, not a defender standing out in front
        var pc = m._posterOdds(p, F.d, F.where === 'rim');
        if (dk >= 72 && m.R() < pc) { r.fin = 'poster'; r.on = F.d; return r; }
        r.fin = dk >= 75 || m.R() < 0.5 ? 'dunk2' : 'dunkweak'; return r;   // through traffic: two hands, protect it
      }
      if (dk < 75) { r.fin = dk >= 66 && m.R() < 0.5 ? 'dunk2' : 'dunkweak'; return r; }
      if (near && F.where === 'hip') { r.fin = m.R() < 0.5 ? 'dunk' : 'tomahawk'; return r; }
      var show = clamp((dk - 78) / 20, 0, 1) * (sp > 4.5 ? 1.35 : 0.85) * tm(p, 'flashy', 0.25, 1.9), q = m.R();   // v59 his flashy-dunk tendency
      if (dk >= 86 && !near && q < 0.32 * show) r.fin = 'windmill';
      else if (dk >= 82 && q < 0.55 * show) r.fin = 'dunkrev';
      else if (q < 0.6) r.fin = 'tomahawk';
      else r.fin = m.R() < 0.55 ? 'dunk' : 'dunk2';
      return r;
    }
    var sk = clamp((ly - 55) / 40, 0, 1);
    if (near && F.where !== 'behind') {
      r.away = F.away;
      if (F.where === 'rim' || F.where === 'front') {
        // v59 his reverse / euro / underhand tendencies weight the pick
        var euroOK = !user && dh > 1.4 && F.dist > 0.8;
        var wR = (0.3 + 0.25 * sk) * tm(p, 'reverse', 0.25, 2), wE = euroOK ? (0.4 + 0.1 * sk) * tm(p, 'euro', 0.2, 2.2) : 0, wS = 0.3 * tm(p, 'scoop', 0.3, 2), q2 = m.R() * (wR + wE + wS);
        r.fin = q2 < wR ? 'revlay' : q2 < wR + wE ? 'euro' : 'scoop';
      } else { var wS2 = (0.5 + 0.35 * sk) * tm(p, 'scoop', 0.3, 1.8); r.fin = m.R() * (wS2 + 0.5) < wS2 ? 'scoop' : 'layup'; }
      return r;
    }
    r.fin = m.R() < (0.15 + 0.1 * sk) * tm(p, 'scoop', 0.3, 2.2) ? 'scoop' : 'layup';
    if (r.fin === 'scoop') r.away = F.d ? F.away : [-F.uz, F.ux];
    return r;
  };
  var c59Shoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this, r0 = c59Shoot.call(this, p, e, kind), A = p.act;
    if (!A || A.type !== 'shot' || (A.kind !== 'dunk' && A.kind !== 'layup') || A.fin) return r0;
    var r = m._pickFin(p, A.kind, A.user);
    A.fin = r.fin; A.pose = r.fin;
    if (r.away) { A.away = r.away; A.pdir = r.away; }
    if (r.on) A.posterOn = r.on;
    var T = m.teams[p.team], hx = T.s * HX;
    if (A.fin === 'euro') A.pre = 0.32;
    if (A.fin === 'revlay' && A.away) { A.tx = hx - T.s * 0.35 + A.away[0] * 0.9; A.tz = clamp(A.away[1] * 1.0, -1.4, 1.4); }
    return r0;
  };
  var c59Act = MP._act;
  MP._act = function (p, dt) {
    var m = this, A = p.act;
    if (!A || A.type !== 'shot' || !A.fin) return c59Act.call(this, p, dt);
    var T = m.teams[p.team], hx = T.s * HX;
    if (A.pre > 0) {   // the euro's two steps: one at him to sell it, a long one away with the ball swung out of reach
      A.pre -= dt; A.frame = A.pre > 0.16 ? 0 : 1;
      var ux = hx - p.x, uz = -p.z, ul = hyp(ux, uz) || 1, aw = A.away || [0, 0];
      if (A.pre > 0.16) setT(p, p.x + ux / ul * 0.4 - aw[0] * 0.45, p.z + uz / ul * 0.4 - aw[1] * 0.45, 'run');
      else setT(p, p.x + ux / ul * 0.3 + aw[0] * 1.2, p.z + uz / ul * 0.3 + aw[1] * 1.2, 'sprint');
      return;
    }
    c59Act.call(this, p, dt);
    if (p.act !== A) return;
    if (A.fin === 'euro') A.frame = Math.min(5, (A.frame || 0) + 2);
    if (A.fin === 'revlay' && A.tx != null && !A.rel) setT(p, A.tx, A.tz, 'run');   // under the rim and out the other side
    if (A.fin === 'scoop' && A.away && !A.rel) setT(p, p.tx + A.away[0] * 0.25, p.tz + A.away[1] * 0.25, 'run');   // carried out away from him
  };
  // finishing away from him takes his contest (and his swat) away; the better the finisher the more of it
  var c59EV = MP._shotEV;
  MP._shotEV = function (p, cb, kind) {
    var r = c59EV.call(this, p, cb, kind), A = p.act;
    if (!A || A.type !== 'shot' || !A.fin || (A.kind !== 'dunk' && A.kind !== 'layup')) return r;
    var sk = clamp((g(p.a, 'layup') - 55) / 40, 0, 1), c = r.c, prox = r.prox, base = r.base;
    if (A.fin === 'scoop' || A.fin === 'revlay' || A.fin === 'euro') { var k = 0.8 - 0.22 * sk; c *= k; prox *= k; base -= A.fin === 'revlay' ? 0.03 : 0.015; }
    else if (POSTER[A.fin]) { c *= 0.3; prox = 0; base = Math.max(base, 0.84); }
    else if (A.fin === 'dunk2') c *= 0.85;
    else if (A.fin === 'windmill' || A.fin === 'dunkrev') base -= 0.03;   // showtime costs a little
    r.c = c; r.prox = prox; r.base = base; r.p = clamp(base * (1 - r.kc * c) + r.cb, 0.04, 0.95); r.ev = r.p * (r.three ? 3 : 2);
    return r;
  };
  // the poster: it goes down on him and he goes down
  var c59Rel = MP._releaseShot;
  MP._releaseShot = function (p) {
    var m = this, A = p.act; c59Rel.call(this, p);
    var S = m.ball.shot;
    if (!A || !POSTER[A.fin] || !A.posterOn || !S || !S.make) return;
    var d = A.posterOn, T = m.teams[p.team], hx = T.s * HX, ux = hx - p.x, uz = -p.z, ul = hyp(ux, uz) || 1, dir = [ux / ul, uz / ul];
    S.poster = d;
    if (dist(d, p) < 2.4 && !(d.act && d.act.type === 'ankle') && !(d.isMe && !m.autoMe && m.R() < 0.4)) {
      d.bite = null; d.ai = null; d.drive = null; d.anchor = false; d.scr = false;
      d.act = { type: 'ankle', kind: 'fall', pose: 'fall', t: 0, T: 2.2, frame: 0, dir: dir, pdir: dir, slide: 0.9, poster: true };
      d.ankT = 0.9; setT(d, d.x + dir[0] * 0.9, d.z + dir[1] * 0.9, 'sprint');
    }
    m._ev('poster', { who: p.name, on: d.name, team: p.team, me: p.isMe && !m.autoMe, onMe: d.isMe && !m.autoMe });
    m._feed((p.isMe ? 'You put ' : p.name + ' puts ') + (d.isMe ? 'you' : d.name) + ' on a poster!', p.team);
    if (m._mcOn && m._mcOn()) { if (p.isMe) { m._tg(1.8, 'Posterized him'); m._fireAdd(0.3); } else if (d.isMe) m._tg(-1.2, 'Got posterized'); }
  };

  // ------------------------------------------------------------------ v59.2 THREE SECONDS (Shine: "look at how crowded
  // the paint is ... add a 3 second violation or something, it's like impossible for players to get in the paint without
  // there being like 4 dudes in there"). The lane is the paint (4.9 m wide, 5.8 m off the baseline).
  //   offensive: a man without the ball in there 3 s while his team has it in the frontcourt -> turnover
  //   defensive: a defender in there 3 s who isn't right on his man -> technical: one free throw, offense keeps it
  // The count stops while a shot is up or the ball is loose. Players know the rule: they step out at about 2 s, so a
  // call is rare; what changes is that the lane is open for the drive.
  MP._inLane = function (p, team) { var sx = this.teams[team].s, ax = p.x * sx; return Math.abs(p.z) < LANE_W && ax >= BASE - LANE_L && ax <= BASE + 0.2; };
  MP._lane3Tick = function (dt) {
    var m = this, off = m.off, b = m.ball; if (!off || m.street || m.phase !== 'live') return;
    var T = m.teams[off.team], D = m.teams[1 - off.team], H = b.holder;
    var counting = H && H.team === off.team && off.stage !== 'push' && off.stage !== 'advance' && b.st !== 'shot' && b.st !== 'loose';
    T.p.forEach(function (p) {
      if (!counting || p === H || (p.act && p.act.type === 'shot') || !m._inLane(p, off.team)) { p.l3 = 0; return; }
      p.l3 = (p.l3 || 0) + dt;
      if (p.l3 > 2.0 && !(p.isMe && !m.autoMe)) {   // step out: to the short corner / dunker spot on his side
        var hx = T.s * HX, sz = p.z >= 0 ? 1 : -1; setT(p, lerp(p.x, hx - T.s * 1.2, 0.5), sz * 2.95, 'run');
      }
    });
    D.p.forEach(function (d) {
      var a = m._manOf(d), onHim = a && (a === H ? dist(d, a) < 2.2 : dist(d, a) < 1.4);
      if (!counting || onHim || d.act || !m._inLane(d, off.team)) { d.l3 = 0; return; }
      d.l3 = (d.l3 || 0) + dt;
      if (d.l3 > 1.8 && !(d.isMe && !m.autoMe)) {   // step out toward his man, then he can come back in
        var tx = a ? lerp(d.x, a.x, 0.5) : d.x, tz = a ? lerp(d.z, a.z, 0.5) : d.z;
        if (Math.abs(tz) < 2.7) tz = (tz >= 0 ? 1 : -1) * 2.75;
        setT(d, tx, tz, 'run');
      }
    });
    var o3 = T.p.filter(function (p) { return p.l3 > 3; })[0];
    if (o3) { m._off3(o3); return; }
    var d3 = D.p.filter(function (d) { return d.l3 > 3; })[0];
    if (d3) m._def3(d3);
  };
  MP._off3 = function (p) {
    var m = this, T = m.teams[p.team];
    p.l3 = 0; p.line.tov++;
    m._feed('Three seconds on ' + (p.isMe ? 'you' : p.name) + '. Turnover.', p.team);
    m._ev('violation', { team: p.team, kind: 'off3', who: p.name, me: p.isMe });
    if (m._mcOn && m._mcOn() && p.isMe) m._tg(-1.0, 'Three seconds');
    m._deadBall(T.s); m._inbound(1 - p.team, 'side');
  };
  MP._def3 = function (d) {
    var m = this, O = m.teams[1 - d.team], on = O.p.slice().sort(function (a, b) { return g(b.a, 'ft') - g(a.a, 'ft'); })[0];
    d.l3 = 0; m.all.forEach(function (q) { q.l3 = 0; });
    m._feed('Defensive three seconds on ' + (d.isMe ? 'you' : d.name) + '. ' + (on.isMe ? 'You shoot' : on.name + ' shoots') + ' the technical.', d.team);
    m._ev('violation', { team: d.team, kind: 'def3', who: d.name, me: d.isMe });
    if (m._mcOn && m._mcOn() && d.isMe) m._tg(-0.8, 'Defensive three seconds');
    m._pendingInbound = null;
    m.ftS = { by: on, n: 1, k: 0, t: 0, set: false, readyT: 0, tech: true, keepShot: m.shot };
    m.phase = 'ft'; m.pt = 0; m.clockOn = false; m.shotOn = false;
    var T = m.teams[on.team], hx = T.s * HX;
    m._deadBall(T.s); m._stopAll();
    var self = m;
    m._admStart({ ref: m._refNear({ x: hx, z: 0 }), to: on, spot: { x: hx - T.s * (FTD - 1.7), z: 0.9 }, bounce: true,
      show: 'shots1', showT: 0.8, ready: function () { return self._ftReady(); } });
  };
  // the technical: whatever happens at the line, the offense keeps it (and keeps its shot clock, 14 at least)
  var c592FT = MP._ftLands;
  MP._ftLands = function () {
    var m = this, F = m.ftS, S = m.ball.shot;
    if (!F || !F.tech || !S || !S.last) return c592FT.call(this);
    var p = S.by, keep = Math.max(14, F.keepShot || 14);
    m.ball.shot = null;
    if (S.make) { m.score[p.team]++; p.line.pts++; p.line.ftm++; m._ev('score', { team: p.team, pts: 1, who: p.name, kind: 'ft', me: p.isMe }); }
    else m._ev('ftmiss', { team: p.team, me: p.isMe });
    m._inbound(p.team, 'side'); m.shot = Math.min(24, keep);
  };
  // off the ball, one man may sit in the lane (the low man: the best rim protector among them), the rest guard from the
  // edge of it. When the ball goes to the rim (a drive, a post-up) everybody helps as before
  var c592Def = MP._defense;
  MP._defense = function (D, O, dt) {
    c592Def.call(this, D, O, dt);
    var m = this, off = m.off, b = m.ball, H = b.holder;
    if (m.street || !off || m.phase !== 'live' || !H || H.team !== O.t || H.drive || H.postUp) return;
    if (off.stage === 'push' || off.stage === 'advance' || b.st === 'shot' || b.st === 'loose') return;
    var sx = O.s, inT = function (x, z) { var ax = x * sx; return Math.abs(z) < LANE_W && ax >= BASE - LANE_L && ax <= BASE + 0.2; };
    var cand = D.p.filter(function (d) { var a = m._manOf(d); return a && a !== H && !(d.isMe && !m.autoMe) && !d.act && !m._inLane(a, O.t) && inT(d.tx, d.tz); });
    if (cand.length < 2) return;
    cand.sort(function (a, b2) { return (g(b2.a, 'intD') + (b2.big ? 8 : 0)) - (g(a.a, 'intD') + (a.big ? 8 : 0)); });
    cand.slice(1).forEach(function (d) { d.tz = (d.tz >= 0 ? 1 : -1) * 2.6; });
  };
  var c592Live = MP._liveTick;
  MP._liveTick = function (dt) {
    c592Live.call(this, dt);
    if (this.phase === 'live') this._lane3Tick(dt);
  };

  // ------------------------------------------------------------------ v61 the dump-off catch
  // The man the help left catches it and goes straight up (near the rim) or straight at it (a step or two out): no
  // dribbling around waiting for his man to recover
  // the low man: when the help leaves his man, the nearest weak-side defender sinks to tag that man. A good interior
  // defender who likes to help gets there; the rest are late, and the dump-off is a layup
  MP._tagDump = function (D, hm, help, d0) {
    var m = this, best = null, bd = 4.2;
    D.p.forEach(function (q) { if (q === help || q === d0 || q.act || q.stun > 0 || (q.isMe && !m.autoMe)) return; var dd = dist(q, hm); if (dd < bd) { bd = dd; best = q; } });
    if (!best) return;
    var G = m._guard(best);
    if (m.R() < clamp(0.25 + 0.45 * G.id + 0.2 * tk(best, 'help') + 0.22 * best.mind - (bd - 2) * 0.12, 0.05, 0.85)) { best.tagOn = hm; best.tagT = m.time + 1.3; }
  };
  // v93 two help defenders never stand in the same place: each shades back toward his own man, so the help covers the floor
  // instead of making a wall of shoulders
  var c92Def = MP._defense;
  MP._defense = function (D, O, dt) {
    c92Def.call(this, D, O, dt);
    var m = this, H = m.ball.holder, L = D.p, i, j; if (m.street || !H || H.team !== O.t || m.phase !== 'live') return;
    for (i = 0; i < L.length; i++) for (j = i + 1; j < L.length; j++) {
      var a = L[i], b = L[j]; if (a.act || b.act || a.guardBall && b.guardBall || (a.isMe || b.isMe) && !m.autoMe) continue;
      var dx = b.tx - a.tx, dz = b.tz - a.tz, d = hyp(dx, dz); if (d >= HELP_GAP) continue;
      var ma = m._manOf(a), mb = m._manOf(b); if (!ma || !mb) continue;
      var mx = mb.x - ma.x, mz = mb.z - ma.z, ml = hyp(mx, mz); if (ml < 0.8) continue;
      mx /= ml; mz /= ml;
      var k = (HELP_GAP - d) * (a.guardBall || b.guardBall ? 1 : 0.5);
      if (!a.guardBall && a !== m.helpLast) { a.tx -= mx * k; a.tz -= mz * k; }
      if (!b.guardBall && b !== m.helpLast) { b.tx += mx * k; b.tz += mz * k; }
    }
  };
  var HELP_GAP = 1.5;
  var c61Def = MP._defense;
  MP._defense = function (D, O, dt) {
    c61Def.call(this, D, O, dt);
    var m = this, hx = O.s * HX;
    D.p.forEach(function (q) {
      if (!q.tagOn || !(q.tagT > m.time) || q.act || q.stun > 0 || (q.isMe && !m.autoMe)) { q.tagOn = null; return; }
      var t = q.tagOn, l = dHoop(t, hx) || 1;
      setT(q, t.x + (hx - t.x) / l * 0.7, t.z + (0 - t.z) / l * 0.7, 'sprint'); q.lookAt = t;
    });
  };
  var c61H = MP._handler;
  MP._handler = function (T, D, H, dt, forced) {
    var m = this;
    if (H.finishNow && !H.act && m.ball.holder === H) {
      H.finishNow = false; H.dumpT = 0;
      var dh = dHoop(H, T.s * HX);
      if (dh < 2.7) {
        var dk = H.canDunk && g(H.a, 'dunk') >= 55 && m.R() < 0.55 + (g(H.a, 'dunk') - 60) / 60 + 0.2 * tk(H, 'dunk');
        H.src = 'dump'; m._shoot(H, m._shotEV(H, 0, dk ? 'dunk' : 'layup'), dk ? 'dunk' : 'layup'); return;
      }
      if (dh < 5.5 && !H.drive) { H.ai = null; H.seqB = null; m._startDrive(T, H); return; }
    }
    if (H.finishNow && m.ball.holder !== H) H.finishNow = false;
    return c61H.call(this, T, D, H, dt, forced);
  };

  // ------------------------------------------------------------------ v62 NO LOOPS, REAL ISOS (Shine: "dash is passing it
  // to the corner, corner passes it back, passes it to the other corner, passes it back to dash, over and over ... make him
  // call another play or take it into his own hands, and when players call an iso their teammates should move out the way
  // ... they should only pass the ball if there defender sticks on them and doesnt get cooked"; "Not a player, just no
  // loops, this league is gonna be automated for years of simulation").
  // These are rules of the game, not of anybody on it. They read only ratings and what is happening on the floor, so they
  // hold for any five a team puts out, in any season, a team with no playmaker included:
  //   1. Swing passes are counted. A pass with no advantage behind it (no drive, no post touch, no help drawn, nobody
  //      cutting or rolling to it) is a swing. Once the ball has been swung around and comes back to a man who already
  //      swung it, or three swings go by, or six in the trip, the man with it is ON THE CLOCK: he can no longer just
  //      move it on. He shoots if he's open, hits a man who is truly open (cutting, rolling, sealed, wide-open shooter)
  //      or goes: a man who can create calls a new set or takes it himself; one who can't gives it, once, to the best
  //      creator on the floor (whoever that is: the best of the five, not a named player), who must then attack.
  //      Nobody ever swings it on the clock, so the loop can't start again.
  //   2. An iso belongs to one man. Only a player who can create (a handle and a shot off the bounce) gets one; when
  //      the call goes to one who can't, the team runs a pick and roll instead. While he works, his four teammates clear
  //      to the far side (shooters to the weak corner, wing and slot, a non-shooting big to the weak-side dunker spot),
  //      so help has a long way to come. (v123: the big goes out to the arc as well.)
  //   3. The man on the iso attacks. He gives it up only when help comes (a second defender on him), or when his man has
  //      stayed in front through two tries; otherwise he keeps going at him. When he gives it up, the iso is over.
  var DH = function (p, hx) { return hyp(hx - p.x, p.z); };
  MP._createOf = function (p) {
    var a = p.a; return 0.45 * g(a, 'dribble') + 0.3 * Math.max(g(a, 'mid'), g(a, 'three')) + 0.25 * Math.max(g(a, 'layup'), p.canDunk ? g(a, 'dunk') : 0);
  };
  MP._canIso = function (p) { return !!p && g(p.a, 'dribble') >= (p.big ? 75 : 70) && this._createOf(p) >= 72; };
  MP._bestCreator = function (T, skip) {
    var m = this, b = null, bv = -1;
    T.p.forEach(function (q) { if (q === skip || q.oob) return; var v = m._createOf(q) + (q.big ? -6 : 0); if (v > bv) { bv = v; b = q; } });
    return b;
  };
  // real help: a second defender who has left his own man to come at the ball
  MP._helpOn = function (H) {
    var m = this, d0 = m._defOf(H), r = false;
    // (v62.3: really on him: inside 2 m, well off his own man, and either between him and the rim or on top of him)
    var hx = m.teams[H.team].s * HX, hd = DH(H, hx);
    m._opp(H).p.forEach(function (q) { if (q === d0 || r) return; var dq = dist(q, H), mm = m._manOf(q); if (dq < 2.0 && (!mm || dq < dist(q, mm) - 1.0) && (DH(q, hx) < hd || dq < 1.3)) r = true; });
    return r;
  };
  MP._isoLead = function (H) { var off = this.off; return !!(off && H && (off.attack === H || (off.iso && off.isoMan === H))); };
  // may the man on the iso give it up? help came, or his man has stuck with him through two tries
  MP._isoMayPass = function (H) {
    var m = this, d0 = m._defOf(H), hx = m.teams[H.team].s * HX;
    if (!d0 || m._helpOn(H)) return true;
    var lt = m.off.leadT && m.off.leadT.p === H ? m.time - m.off.leadT.t : 0;
    return ((H.aiN || 0) >= 2 || lt > 5.5) && !m._beaten(H, d0, hx);
  };
  MP._onClock = function (H) {
    var off = this.off; if (!off || !(off.stage === 'set' || off.stage === 'action')) return false;
    var sw = off.sw || 0;
    return (off.swTot || 0) >= 6 || sw >= 3 || (sw >= 2 && !!(off.gave && off.gave[H.id]));
  };
  // on the clock, the only passes left are the ones that are an advantage in themselves
  MP._realLook = function (H, p) {
    var m = this, off = m.off, hx = m.teams[p.team].s * HX;
    if (p.isMe && m.user.call > 0) return true;
    if (p.cutT > 0 && DH(p, hx) < 5.5) return true;
    if (off.rollTo === p && m.time < off.rollUntil) return true;
    if (p.post && DH(p, hx) < 3.6) { var pd = m._defOf(p); if (!pd || dist(pd, p) < 1.2) return true; }
    if (p === H.from && m.time - (H.fromT || -9) < 6) return false;
    // an open shooter: only once a trip on the clock, and only a man whose defender has really left him (helping in
    // the lane), not one who merely looks open now and will have a hand in his face by the time it gets there
    if ((off.openPass || 0) >= 1) return false;
    var pd2 = m._defOf(p), far = 9;
    m._opp(p).p.forEach(function (q) { far = Math.min(far, dist(q, p)); });
    var pe = m._shotEV(p, 0.25);
    if (pe.three) return far > 4.6 && g(p.a, 'three') >= 75 && (!pd2 || DH(pd2, hx) < 4.5);
    return pe.d < 2.2 && far > 2.5;
  };
  var c62BP = MP._bestPass;
  MP._bestPass = function (T, H) {
    var m = this, off = m.off;
    if (!off || (H.isMe && !m.autoMe) || H.postUp || H.drive || !(off.stage === 'set' || off.stage === 'action')) return c62BP.call(this, T, H);
    var lead = m._isoLead(H);
    if (lead && !m._isoMayPass(H)) return { p: null, ev: -1, loop: false };
    // two men who have already swung it to each other twice this trip don't do it a third time (a real look aside)
    var pr = off.pair || {}, pk = function (p) { return H.id < p.id ? H.id + '|' + p.id : p.id + '|' + H.id; };
    var clk = !lead && m._onClock(H);
    if (!clk && !T.p.some(function (p) { return p !== H && (pr[pk(p)] || 0) >= 2; })) return c62BP.call(this, T, H);
    var ok = T.p.filter(function (p) { return p === H || (clk || (pr[pk(p)] || 0) >= 2 ? m._realLook(H, p) : true); });
    if (ok.length < 2) return { p: null, ev: -1, loop: false };
    var T2 = Object.create(T); T2.p = ok;
    var r = c62BP.call(this, T2, H); r.loop = false; return r;
  };
  // the swing count (and who has already swung it), and the end of an iso when the man on it gives it up
  var c62Pass = MP._passTo;
  MP._passTo = function (a, b, kind) {
    var m = this, off = m.off;
    if (off && a && b && a.team === b.team && a.team === off.team && kind !== 'tip' && kind !== 'inbound' && kind !== 'outlet' && (off.stage === 'set' || off.stage === 'action')) {
      var hx = m.teams[a.team].s * HX, d0 = m._defOf(a), help = m._helpOn(a);
      var adv = !!(a.drive || a.postUp || kind === 'kick' || kind === 'dump' || DH(a, hx) < 4.2 || help || b.cutT > 0 || (off.rollTo === b && m.time < off.rollUntil) || (d0 && d0.stun > 0));
      if (!adv && m._onClock(a) && !m._isoLead(a)) off.openPass = (off.openPass || 0) + 1;
      if (adv) { off.sw = 0; off.gave = {}; }
      else {
        off.sw = (off.sw || 0) + 1; off.swTot = (off.swTot || 0) + 1; (off.gave || (off.gave = {}))[a.id] = 1;
        var pr = off.pair || (off.pair = {}), k2 = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id; pr[k2] = (pr[k2] || 0) + 1;
      }
      if (off.attack === a && off.handTo !== b) off.attack = null;
      if (off.isoMan === a) { off.iso = false; off.isoMan = null; off.isoDone = true; }
      if (off.handTo === b) off.handTo = null;
      // v62.3 the Clear-Out Iso play: the entry pass goes to the man it's for, and from the catch it's his iso
      if (off.call === 'iso' && b === off.target && !off.isoDone && !off.isoMan && m._canIso(b) && !(b.isMe && !m.autoMe)) {
        off.iso = true; off.isoMan = b; off.attack = b; off.leadT = null; off.isoDone = true;
        m._ev('iso', { team: b.team, who: b.name });
      }
    }
    return c62Pass.apply(this, arguments);
  };
  // a new set is a fresh start for the swing count (not for the trip's total, or for who has already swung it)
  var c62Dead = MP._deadPlay;
  MP._deadPlay = function (T, H, best, bev, thr, loopy) {
    var m = this, off = m.off;
    // late in the clock a man who can't create doesn't call a new set: it goes to the best creator, who goes
    if (!m._canIso(H) && !(H.isMe && !m.autoMe) && m.shot < 12) { m._handOrGo(T, H); return true; }
    var r = c62Dead.call(this, T, H, best, bev, thr, loopy);
    if (r && m.ball.holder === H && off.attack !== H) off.sw = 0;   // (who has already swung it is remembered all trip)
    if (r && off.attack === H) off.leadT = { p: H, t: m.time };
    return r;
  };
  // the iso call: only for a man who can create; and the iso is his alone
  var c62Off = MP._offense;
  MP._offense = function (T, D, dt) {
    var m = this, off = m.off, H = m.ball.holder;
    // v62.3 (Shine: "niggas calling an iso are still immediately passing the ball"): the Clear-Out Iso set for a teammate
    // reads as his on the call ("CLEAR OUT: NAME"), so the man walking it up and giving it to him isn't the one who called an iso
    if (off && off.call === 'iso' && !off.isoNamed && off.target && H && H.team === T.t && off.target !== H && off.stage === 'advance') {
      off.isoNamed = true; off.callName = 'Clear Out: ' + (off.target.name || '').split(' ').pop();
    }
    if (off && off.iso && !off.isoMan && H && H.team === T.t && off.stage !== 'push' && (off.stage !== 'advance' || H === off.engine)) {
      // (v62.3: his clock on the iso starts when he goes to work in the half court, not while he walks it up)
      if (m._canIso(H) || (H.isMe && !m.autoMe)) { off.isoMan = H; off.attack = H.isMe && !m.autoMe ? off.attack : H; off.leadT = null; }
      else {
        off.iso = false;
        var big = T.p.some(function (p) { return p !== H && p.big; });
        off.call = big ? 'pnr' : 'kick'; off.callName = big ? 'Pick & Roll' : 'Drive & Kick'; off.signaled = false;
      }
    }
    return c62Off.call(this, T, D, dt);
  };
  MP._takeover = function (T, H) {
    var m = this, off = m.off;
    off.attack = H; off.target = H; off.leadT = { p: H, t: m.time }; off.fix = null;
    H.aiN = 0; H.aiCool = 0;
    m._ev('takeover', { team: T.t, who: H.name });
    if (m.time - (off.toFeed || -99) > 1 && m.R() < 0.6) { off.toFeed = m.time; m._feed((H.isMe ? 'You wave' : H.name + ' waves') + ' everybody out and takes it himself.', T.t); }
    H.act = { type: 'sizeup', pose: 'sizeup', t: 0, T: 0.35 + m.R() * 0.35 };
  };
  var c62H = MP._handler;
  MP._handler = function (T, D, H, dt, forced) {
    var m = this, off = m.off;
    var mine = !(H.isMe && !m.autoMe) && off && (off.stage === 'set' || off.stage === 'action') && m.phase === 'live';
    var deciding = mine && !forced && !H.ai && !H.drive && !H.postUp && (H.think || 0) - dt <= 0 && !H.finishNow;
    if (mine && m._isoLead(H) && (!off.leadT || off.leadT.p !== H)) off.leadT = { p: H, t: m.time };
    c62H.call(this, T, D, H, dt, forced);
    if (!mine || m.ball.holder !== H) return;
    if (H.drive || H.postUp) { off.sw = 0; off.gave = {}; return; }
    if (!deciding || H.ai || H.act || m.shot < 2.8) return;
    var hx = T.s * HX, d0 = m._defOf(H);
    if (m._isoLead(H)) {
      // he's on the iso: he goes at his man (a move, a drive, his jumper), not around in circles
      if (H.hold < 0.5) return;
      if (m._aiCtl(H) && m._aiMay(H)) { m._aiStart(H, false); return; }
      if (m._driveLane(H, hx) && (!m._aiCtl(H) || m._beaten(H, d0, hx))) { m._startDrive(T, H); return; }
      if (!m._isoMayPass(H)) { var me = m._shotEV(H, 0); if (me.ev > 0.8 && (!m._jumperOK || m._jumperOK(H, me, me.d < 1.7 ? 'layup' : 'jumper'))) { H.src = 'offdrib'; m._shoot(H, me); } }
      return;
    }
    if (!m._onClock(H) || m.shot < 4) return;
    // on the clock and nothing for him: a creator makes the call or takes it; anyone else gets it to the best creator, once
    var c = m._bestCreator(T), self = m._canIso(H) || c === H || (c && m._createOf(H) >= m._createOf(c) - 3);
    if (self) {
      if (m.shot > 12 && (off.resets || 0) < 2 && !off.clkSet && m.R() < 0.45) { off.clkSet = true; if (m._deadPlay(T, H, null, -1, 0, true)) return; }
      m._takeover(T, H); return;
    }
    m._handOrGo(T, H);
  };
  MP._handOrGo = function (T, H) {
    var m = this, off = m.off, c = m._bestCreator(T, H);
    if ((off.handed || 0) < 2 && c && !c.act && c !== off.lastHand && m._laneClear(H, c) && dist(H, c) < 14 && m._createOf(c) > m._createOf(H) + 2) {
      off.handed = (off.handed || 0) + 1; off.lastHand = c; off.attack = c; off.target = c; off.handTo = c; off.leadT = { p: c, t: m.time + 0.6 }; off.fix = null;
      if (m.R() < 0.4) m._feed('Nothing there: ' + (H.isMe ? 'you get' : H.name + ' gets') + ' it to ' + (c.isMe ? 'you' : c.name) + ' and gets out of the way.', T.t);
      m._passTo(H, c, 'pass'); return;
    }
    if (m._canIso(H) || !c || m._createOf(H) + 2 >= m._createOf(c)) { m._takeover(T, H); return; }
    // a man who can't create and can't get it to someone who can: no iso, he just makes the simple play himself (the
    // lane if it's there, his shot if he has one, a dribble at his man) and the clock does the rest
    var hx = T.s * HX, me = m._shotEV(H, 0);
    if (m._driveLane(H, hx)) { m._startDrive(T, H); return; }
    if (me.ev > 0.72 && (!m._jumperOK || m._jumperOK(H, me, me.d < 1.7 ? 'layup' : 'jumper'))) { H.src = H.hold > 1 ? 'offdrib' : 'catch'; m._shoot(H, me); return; }
    if (m._aiCtl(H) && m._aiMay(H)) { m._aiStart(H, false); return; }
    H.think = 0.3;
  };
  // the clear-out: his four teammates go to the far side, away from the man on the iso
  SPOTS.ldeep = [3.3, 6.9]; SPOTS.rdeep = [3.3, -6.9];   // the deep wing, between the wing and the corner
  // v123 (Shine: "make isos so the centers also get more out of the paint"): five out. All four are on the arc, the big too, and up high if he
  // can: that is where his man is furthest from the rim. Nobody waits by the basket
  var CLEAR = { top: ['lcorner', 'lwing', 'rwing', 'rcorner'], l: ['lcorner', 'rslot', 'rwing', 'rcorner'], r: ['rcorner', 'lslot', 'lwing', 'lcorner'] };
  MP._clearSpots = function (T, L) {
    var m = this, off = m.off, side = Math.abs(L.z) < 1.8 ? 'top' : L.z > 0 ? 'l' : 'r', c0 = off.clear;
    // (once the floor is cleared it stays cleared: it only flips when he has really gone to the other side)
    if (c0 && c0.lead === L) {
      var keep = c0.side === 'top' ? Math.abs(L.z) < 3.2 : c0.side === 'l' ? L.z > -2.6 : L.z < 2.6;
      if (keep) return c0.at;
      if (c0.side !== 'top' && Math.abs(L.z) < 3.2) side = 'top';
    }
    var key = L.id + side;
    // who goes where: the least walking, not through the lane, the shooters to the corners and a big who can't shoot to the wing or the slot
    var at = {}, rest = T.p.filter(function (p) { return p !== L; }), S = CLEAR[side], best = null, bc = 1e9;
    var cost = rest.map(function (p) {
      var sh = g(p.a, 'three'); return S.map(function (n) {
        var q = spotXY(T, n), c = hyp(q.x - p.x, q.z - p.z) + (m._thruLane(T, p, q) ? 6 : 0);
        return c + (/corner/.test(n) ? (p.big ? 5 : clamp((72 - sh) / 6, -1.5, 2)) : 0);
      });
    });
    (function go(i, use, c, pick) {
      if (c >= bc) return;
      if (i === rest.length) { bc = c; best = pick.slice(); return; }
      S.forEach(function (n, k) { if (use & 1 << k) return; pick[i] = n; go(i + 1, use | 1 << k, c + cost[i][k], pick); });
    })(0, 0, 0, []);
    rest.forEach(function (p, i) { at[p.id] = best ? best[i] : 'top'; });
    off.clear = { key: key, at: at, lead: L, side: side };
    return at;
  };
  var c62OB = MP._offBall;
  MP._offBall = function (T, p, dt) {
    var m = this, off = m.off, b = m.ball, L = b.holder;
    c62OB.call(this, T, p, dt);
    if (!off || !L || L.team !== T.t || L === p || b.st === 'shot' || !(off.stage === 'set' || off.stage === 'action') || !m._isoLead(L)) return;
    if ((off.screen && off.screen.by === p) || p.cutT > 0 || (p.isMe && !m.autoMe && m.mc)) return;
    var at = m._clearSpots(T, L), s = spotXY(T, at[p.id] || 'top');
    p.post = false;
    setT(p, s.x, s.z, dist(p, s) > 2.5 ? 'run' : 'jog');
  };

  // ------------------------------------------------------------------ v65 (Shine): THE ALL-STAR GAME
  // "players should noticeably play more leniently and take wilder shots in the all star game". new Match({ allstar: true,
  // bench: { us: [...], them: [...] } }). Nothing here knows who is playing: it is how everybody plays on that night.
  //  - Effort (_asEffort, 0..1): a stroll for three quarters (0.3), a bit more once the 4th starts close (0.6), real
  //    defence when it's close late (0.95), like the real thing.
  //  - Defence at low effort: they sag off their man toward the rim, jog instead of sprinting, rarely reach, and a hand up is
  //    worth much less (the contest shrinks with effort).
  //  - Offence: shooters pull up from 26-32 feet in rhythm (more after a make), more threes count as "open enough", a
  //    dunker turns layups into dunks and shows off (windmill, reverse, tomahawk), and the lob: a dunker running free at
  //    the rim gets an alley-oop.
  //  - Line changes: everyone plays. Q1 starters, Q2 the five best reserves, Q3 three starters and the last two reserves,
  //    Q4 (and OT) the starters. You (MyCareer) stay on the floor.
  MP._asInit = function (cfg) {
    var m = this, B = cfg.bench || {};
    m.allstar = true;
    m.asBench = [0, 1].map(function (t) { return ((t === 0 ? B.us : B.them) || []).map(function (pl, i) { return mkPlayer(m, pl, t, 5 + i); }); });
    m.asStart = m.teams.map(function (T) { return T.p.slice(); });
    m.all.forEach(function (p) { p.react = p.react0 = p.react + 0.06; });
    m.asBench.forEach(function (L) { L.forEach(function (p) { p.react = p.react0 = p.react + 0.06; }); });
    m.asOops = 0; m.asDeep = 0;
  };
  MP._asEffort = function () {
    var m = this, close = Math.abs(m.score[0] - m.score[1]) <= 10;
    if (m.quarter >= 4 && close && m.clock < m.qlen * 0.4) return 0.95;
    if (m.quarter >= 4 && close) return 0.6;
    return 0.3;
  };
  function posI(p) { var v = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 }[p && p.pos]; return v == null ? 2 : v; }
  MP._asLineup = function () {
    var m = this, q = m.quarter, out = [];
    [0, 1].forEach(function (t) {
      var S = m.asStart[t], Bn = m.asBench[t]; if (!Bn || !Bn.length) return;
      var want = q === 2 ? Bn.slice(0, 5) : q === 3 ? S.slice(0, 3).concat(Bn.slice(5, 7)) : S.slice();
      // fill up from whoever is left (a short bench) and keep you on the floor
      var pool = S.concat(Bn); pool.forEach(function (p) { if (want.length < 5 && want.indexOf(p) < 0) want.push(p); });
      var T = m.teams[t], me = T.p.filter(function (p) { return p.isMe; })[0];
      if (me && want.indexOf(me) < 0) { want.pop(); want.unshift(me); }
      want = want.slice(0, 5);
      // each slot keeps its position as near as it can (slot i guards slot i)
      var slots = T.p.slice(), left = want.slice(), next = [];
      slots.forEach(function (o, i) {
        var pick = null;
        if (left.indexOf(o) >= 0) pick = o;
        else { var bd = 9; left.forEach(function (c) { if (c.isMe) return; var d = Math.abs(posI(c) - posI(o)); if (d < bd && !(slots.indexOf(c) >= 0 && c !== o)) { bd = d; pick = c; } }); }
        if (!pick) pick = left.filter(function (c) { return slots.indexOf(c) < 0; })[0] || o;
        left.splice(left.indexOf(pick), 1); next[i] = pick;
      });
      next.forEach(function (n, i) {
        var o = T.p[i]; if (n === o) return;
        n.x = o.x; n.z = o.z; n.y = 0; n.vx = n.vz = n.vy = 0; n.fx = o.fx; n.fz = o.fz; n.i = i; n.team = t; n.act = null; n.hist = []; n.tx = o.tx; n.tz = o.tz;
        T.p[i] = n; out.push({ team: t, i: i, off: o.name, on: n.name, id: n.id });
      });
    });
    if (out.length) {
      m.all = m.teams[0].p.concat(m.teams[1].p);
      m._ev('subs', { list: out });
      m._feed('Line change: ' + out.map(function (x) { return x.on; }).slice(0, 5).join(', ') + (out.length > 5 ? ' and more' : '') + ' check in.');
    }
  };
  var c63Next = MP._nextPeriod;
  MP._nextPeriod = function () {
    if (this.allstar) { this.quarter++; this._asLineup(); this.quarter--; }
    return c63Next.apply(this, arguments);
  };
  // every player who played, for the box score (bench included)
  var c63Res = MP.result;
  MP.result = function () {
    var r = c63Res.apply(this, arguments), m = this;
    if (m.allstar && m.asBench) {
      var seen = {}; r.players.forEach(function (x) { seen[x.id] = 1; });
      m.asStart.concat(m.asBench).forEach(function (L) { L.forEach(function (p) { if (!seen[p.id]) { seen[p.id] = 1; r.players.push({ id: p.id, team: p.team, isMe: p.isMe, pl: p.pl, line: p.line }); } }); });
    }
    return r;
  };
  // ---- defence: a stroll until it matters
  var c63Def = MP._defense;
  MP._defense = function (D, O, dt) {
    c63Def.call(this, D, O, dt);
    var m = this; if (!m.allstar) return;
    var eff = m._asEffort(), hx = O.s * HX, H = m.ball.holder;
    if (eff > 0.9) return;
    D.p.forEach(function (d) {
      if ((d.isMe && !m.autoMe) || d.act || d.stun > 0) return;
      var a = m._manOf(d); if (!a || m.ball.st === 'shot' || m.ball.st === 'loose') return;
      var k = (1 - eff) * (H === a ? 0.32 : 0.55), rx = lerp(d.tx, hx, 0.45), rz = d.tz * 0.55;
      d.tx = lerp(d.tx, rx, k); d.tz = lerp(d.tz, rz, k);
      if (d.gait === 'sprint' && m.R() < 0.8 - eff * 0.5) d.gait = 'run';
      else if (d.gait === 'run' && eff < 0.5) d.gait = 'jog';
    });
  };
  var c63Pass = MP._passTo;
  MP._passTo = function (a, b, kind) {   // nobody jumps the passing lane much tonight
    var r = c63Pass.apply(this, arguments), P = this.ball.pass;
    if (this.allstar && P && P.pick && this.R() < 0.75 * (1 - this._asEffort())) P.pick = null;
    return r;
  };
  var c63Gamble = MP._gamble;
  MP._gamble = function (d, a, opp) {
    if (this.allstar && opp != null && this.R() < 0.75 * (1 - this._asEffort())) return false;
    return c63Gamble.apply(this, arguments);
  };
  var c63EV = MP._shotEV;
  MP._shotEV = function (p, cb, kind) {
    var r = c63EV.call(this, p, cb, kind), m = this;
    if (!m.allstar || !r) return r;
    var k = 0.35 + 0.6 * m._asEffort();
    r.c *= k; r.prox *= k; r.p = clamp(r.base * (1 - r.kc * r.c) + r.cb, 0.04, 0.95); r.ev = r.p * (r.three ? 3 : 2);
    return r;
  };
  // ---- offence: let it fly
  var c63Lim = MP._openLim;
  MP._openLim = function (H, e) { var v = c63Lim.call(this, H, e); return this.allstar ? v + 0.22 * (1 - this._asEffort()) + 0.06 : v; };
  var c63Shoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this;
    // a dunker at the rim doesn't lay it in tonight
    if (m.allstar && !(p.isMe && !m.autoMe) && e && (kind === 'layup' || (!kind && e.d < 1.6)) && p.canDunk && g(p.a, 'dunk') >= 62 && e.d < 2.4 && m.R() < 0.85) {
      kind = 'dunk'; e = m._shotEV(p, 0, 'dunk');
    }
    return c63Shoot.call(this, p, e, kind);
  };
  var c63Fin = MP._pickFin;
  MP._pickFin = function (p, kind, user) {
    var r = c63Fin.call(this, p, kind, user), m = this;
    if (!m.allstar || kind !== 'dunk') return r;
    var dk = g(p.a, 'dunk');
    if (p.oopNow) { p.oopNow = false; r.fin = dk >= 84 && m.R() < 0.45 ? 'windmill' : dk >= 78 && m.R() < 0.5 ? 'dunkrev' : m.R() < 0.6 ? 'tomahawk' : 'dunk2'; r.on = null; r.oop = true; return r; }
    if (POSTER[r.fin]) return r;
    var q = m.R();
    if (dk >= 82 && q < 0.35) r.fin = 'windmill';
    else if (dk >= 76 && q < 0.62) r.fin = 'dunkrev';
    else if (dk >= 68 && q < 0.85) r.fin = 'tomahawk';
    return r;
  };
  // the lob and the pull-up from way downtown, decided before the normal read of the play
  var c63H = MP._handler;
  MP._handler = function (T, D, H, dt, forced) {
    var m = this;
    if (m.allstar && !forced && !(H.isMe && !m.autoMe) && m.phase === 'live' && !H.act && !H.postUp && m.ball.holder === H && m.off && m.off.team === H.team && H.hold > 0.25 && m.shot > 1.5) {
      if (m._asOop(T, D, H, dt)) return;
      if (m._asPullUp(T, D, H, dt)) return;
    }
    return c63H.apply(this, arguments);
  };
  MP._asOop = function (T, D, H, dt) {
    var m = this, hx = T.s * HX, eff = m._asEffort(), best = null, bs = 0;
    if (m.asOopPoss === m.possN) return false;   // one lob look a trip
    T.p.forEach(function (p) {
      if (p === H || (p.isMe && !m.autoMe) || !p.canDunk || g(p.a, 'dunk') < 68) return;
      var dh = dHoop(p, hx); if (dh < 0.8 || dh > 5.8) return;
      var vx = (hx - p.x) / dh, vz = -p.z / dh, run = (p.vx || 0) * vx + (p.vz || 0) * vz;
      if (run < 1.2 && dh > 2.6) return;                        // running at the rim, or already there
      var od = 9; m._opp(H).p.forEach(function (o) { od = Math.min(od, dist(o, p)); });
      if (od < 1.25) return;
      var dd = dist(H, p); if (dd < 3 || dd > 15) return;
      var s = (g(p.a, 'dunk') - 60) / 30 + od * 0.25 + run * 0.15 + (g(H.a, 'pass') - 60) / 60;
      if (s > bs) { bs = s; best = p; }
    });
    if (!best || m.R() > dt * 0.3 * (1.1 - eff) * clamp(bs, 0.3, 2)) return false;
    m.asOopPoss = m.possN; m.asOops++;
    var b = best;
    m._passTo(H, b, 'lob');
    var P = m.ball.pass; if (P) { var dd = dist(H, b); P.T = clamp(dd / 11, 0.5, 1.05); P.apex = RIM + 1.1; P.bx = lerp(b.x, hx - T.s * 0.7, 0.75); P.bz = lerp(b.z, 0, 0.75); P.lob = true; }
    b.oopRun = { x: hx - T.s * 0.75, z: clamp(b.z * 0.3, -0.8, 0.8), until: m.time + 1.6 };
    b.dumpT = m.time;
    m._ev('oop', { team: H.team, from: H.name, to: b.name });
    m._feed(H.name + ' throws it up for ' + b.name + '...', H.team);
    return true;
  };
  // Use the same 3PT cutoff as other All-Star pull-ups, favoring elite shooters.
  // Roll once per baseline inbound, never once per frame. Leave the user's touches alone.
  MP._asWalkUp = function (T) {
    var m = this, off = m.off, guard = off.engine;
    if (m.clock < 12 || m._asEffort() > 0.3 || (guard.isMe && !m.autoMe) ||
        m.possN - (m.asLogoPoss || -10) < 4) return;
    // Space these out more in full-length quarters.
    if (m.R() >= 0.15 * Math.sqrt(180 / m.qlen)) return;
    var pool = T.p.filter(function (p) { return (!p.isMe || m.autoMe) && p !== m.asLastLogo && g(p.a, 'three') >= 74; });
    if (!pool.length) return;
    var elite = pool.filter(function (p) { return g(p.a, 'three') >= 85; });
    if (elite.length && m.R() < 0.7) pool = elite;
    var H = pool[Math.floor(m.R() * pool.length)];
    guard.spot = H.spot; H.spot = 'top'; off.engine = H;
    off.signaled = true;   // no play call on the way across the logo
    off.logoX = m.R() * 1.75 - 0.45;
  };
  MP._asLogoShot = function (T, H) {
    var m = this, off = m.off;
    if (T.s * H.x < off.logoX) return false;
    off.logoX = null;
    if (H !== off.engine || (H.isMe && !m.autoMe) || H.hold < 0.4 || m._clockLeft() < 5 || m._asEffort() > 0.3) return false;
    var e = m._shotEV(H, 0, 'jumper');
    if (e.d < 10.5 || e.d > 13.5 || e.c > 0.18 || !m._jumperOK(H, e, 'jumper')) return false;
    m.asLogoPoss = m.possN; m.asLastLogo = H;
    m.asDeep++; H.src = 'logo';
    m._ev('deep', { team: H.team, who: H.name, ft: Math.round(e.d * 3.28), logo: true });
    m._shoot(H, e, 'jumper');
    return true;
  };
  MP._asPullUp = function (T, D, H, dt) {
    var m = this, hx = T.s * HX, dh = dHoop(H, hx), th = g(H.a, 'three'), eff = m._asEffort();
    if (th < 74 || dh < 7.7 || dh > 10.4) return false;
    var e = m._shotEV(H, 0, 'jumper'); if (!e.three || e.c > 0.35) return false;
    var heat = H.line.tpm >= 2 ? 1.5 : 1, rate = 0.2 * clamp((th - 70) / 22, 0.15, 1.1) * heat * (1.15 - eff) * tm(H, 'shoot3', 0.6, 1.5) * tm(H, 'pullup', 0.8, 1.3);
    if (m.R() > dt * rate) return false;
    m.asDeep++; H.src = 'deep';
    m._ev('deep', { team: H.team, who: H.name, ft: Math.round(dh * 3.28) });
    c63Shoot.call(this, H, e, 'jumper');
    return true;
  };
  // the man the lob is for goes to the rim to meet it, and goes straight up with it
  var c63OB = MP._offBall;
  MP._offBall = function (T, p, dt) {
    c63OB.call(this, T, p, dt);
    var m = this, R = p.oopRun;
    if (!R) return;
    if (m.time > R.until || !(m.ball.st === 'pass' && m.ball.pass && m.ball.pass.to === p)) { p.oopRun = null; return; }
    setT(p, R.x, R.z, 'sprint');
  };
  var c63Ball = MP._ballTick;
  MP._ballTick = function (dt) {
    var m = this, P = m.ball.pass, lob = m.allstar && P && P.lob && m.ball.st === 'pass' ? P : null;
    c63Ball.call(this, dt);
    if (lob && m.ball.holder === lob.to) {
      var p = lob.to, T = m.teams[p.team], hx = T.s * HX;
      p.oopRun = null; p.finishNow = false; p.oopNow = true;
      if (dHoop(p, hx) < 3.2) { p.src = 'oop'; m._feed('ALLEY-OOP! ' + p.name + ' throws it down.', p.team); m._shoot(p, m._shotEV(p, 0, 'dunk'), 'dunk'); }
      else { p.oopNow = false; p.finishNow = true; }
    }
  };

  // ------------------------------------------------------------------ v67 (Shine): THE CONTROLS ANSWER
  // "dribbling, movement, shooting and the defense's reactions feel much smoother". A button pressed a beat early is kept
  // for a moment and played the instant he can: SHOOT while he is still spinning or the pass is in the air, PASS in the
  // middle of a step-back. (It used to be thrown away.) The rest of v67 lives where it acts: _move, _seen, _anim,
  // _defense, _mcSteer, pad and dribble.js. Notes in CONTRACT-v67-smooth.md.
  var QUEUE = { shoot: 0.6, pass: 0.45, btb: 0.35, post: 0.35 };
  // the ball is yours but he is in the middle of something, or it is on its way to you
  MP.incoming = function () { var b = this.ball, me = this.me, P = b.pass; return !!(me && !this.autoMe && this.phase === 'live' && b.st === 'pass' && P && P.to === me && !P.pick && P.kind !== 'inbound' && P.kind !== 'tip' && P.kind !== 'outlet'); };
  MP.mayQueue = function (cmd) {
    var m = this, me = m.me; if (!me || m.autoMe || m.phase !== 'live' || !QUEUE[cmd]) return false;
    if (cmd === 'shoot' && m.incoming()) return true;
    var A = me.act; return !!(m.ball.holder === me && A && A.type !== 'shot' && A.type !== 'ft' && A.type !== 'ankle');
  };
  var c67Cmd = MP.command;
  MP.command = function (cmd, arg) {
    var m = this, ok = c67Cmd.call(this, cmd, arg);
    if (ok) { m.user.q = null; return ok; }
    if (!m.mayQueue(cmd)) return ok;
    m.user.q = { cmd: cmd, arg: arg, until: m.time + QUEUE[cmd], air: m.incoming() };
    return true;
  };
  var c67Tick = MP.tick;
  MP.tick = function (dt) {
    c67Tick.call(this, dt);
    var m = this, Q = m.user.q; if (!Q) return;
    if (Q.air && m.incoming()) { Q.until = m.time + 0.3; return; }       // still in the air: it goes on the catch
    if (m.time > Q.until || m.phase !== 'live' || !m.me || m.autoMe || (m.ball.holder !== m.me)) { m.user.q = null; return; }
    if (m.me.act && m.me.act.type !== 'stepb') return;
    m.user.q = null; c67Cmd.call(m, Q.cmd, Q.arg);
  };

  // ------------------------------------------------------------------ v70 the finish starts earlier
  // Shine: "the layup should be triggered much earlier ... im driving around my guy and its making me pull up, when im
  // driving and im like past the free throw line like it should put me into layup animation pretty quickly".
  // FINISH on a drive only meant a layup inside 3.4 m (and by itself at 2 m); anything further was a pull-up jumper.
  //  - Going at the rim from inside the free throw line (4.8 m with a step to spare), FINISH is the finish.
  //  - With the lane open he gathers by himself at 3.9 m instead of 2.
  //  - A finish started out there keeps his speed through the gather and the jump and is timed to get him to the rim
  //    (`act.gT`, `act.relT`; the meter fills over the same time). One let go short of it is a runner, and harder.
  var FIN_FAR = 4.8, FIN_AUTO = 3.9, FIN_LAY = 1.25, FIN_DUNK = 0.8;   // where a finish can start, where he gathers by himself, and how far from the rim it leaves his hand
  // is he attacking the rim: moving, and moving at it (round his man and turning in counts; along the baseline or away doesn't)
  // and with nobody standing square in the way of his next two steps: cut off, it's still the pull-up
  MP._atRim = function (p, d, straight, lim) {   // v113 lim: how far out counts, for a dunker who goes up from further
    var hx = this.teams[p.team].s * HX, f = unit2(hx - p.x, -p.z), sp = hyp(p.vx, p.vz);
    // (slowed by a man on his hip, it's the way he's driving that counts, not the speed he has left)
    var u = sp > 3 ? [p.vx / sp, p.vz / sp] : !straight && p.drive && p.drive.dir ? p.drive.dir : null;
    if (!u || !(d < (lim || (p.drive && p.drive.up ? Math.max(FIN_FAR, p.drive.up.from + 3) : FIN_FAR)) && u[0] * f[0] + u[1] * f[1] > (straight ? 0.6 : 0.3))) return false;
    var ux = u[0], uz = u[1], cut = false;
    this._opp(p).p.forEach(function (o) {
      var rx = o.x - p.x, rz = o.z - p.z, fw = rx * ux + rz * uz, lat = rx * uz - rz * ux;
      if (fw > 0 && fw < 1.1 && Math.abs(lat) < 0.4 && o.stun <= 0 && !(o.act && o.act.type === 'ankle')) cut = true;
    });
    return !cut;
  };
  var c70Shoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this, sp = hyp(p.vx, p.vz), r0 = c70Shoot.call(this, p, e, kind), A = p.act;
    if (!A || A.type !== 'shot' || A.kind === 'jumper' || A.pre > 0) return r0;
    var hx = m.teams[p.team].s * HX, dd = dHoop(p, hx), dunk = A.kind === 'dunk';
    if (dd < 3.0) return r0;
    // how long it takes to get there at the speed he's carrying; the last of it is in the air
    var t = (dd - (dunk ? FIN_DUNK : FIN_LAY)) / clamp(sp + 0.6, 4.5, p.top), rel0 = dunk ? 0.36 : 0.4, fly = dunk ? 0.2 : 0.2;
    A.relT = clamp(t, rel0, 0.62); A.gT = A.relT - fly; A.far = true; A.pose0 = A.pose; A.pdir0 = A.pdir || null;
    var cd = e && e.cd;
    if (cd && cd.act && cd.act.type === 'contest' && cd.act.t === 0) { cd.act.jumpAt += A.relT - rel0; cd.act.T += A.relT - rel0; }   // his man goes up when he does
    return r0;
  };
  var c70Act = MP._act;
  MP._act = function (p, dt) {
    var A = p.act;
    // still on the floor and not going to get there in time (he came in on an angle, or somebody slowed him): another step
    if (A && A.type === 'shot' && A.far && !A.jumped && !A.stuck) {
      // a defender square in his way while he's still on the floor: he doesn't run through him. It goes up from there.
      var m = this, sp = hyp(p.vx, p.vz), ux = sp > 0.5 ? p.vx / sp : 0, uz = sp > 0.5 ? p.vz / sp : 0;
      m._opp(p).p.forEach(function (d) {
        var rx = d.x - p.x, rz = d.z - p.z, fw = rx * ux + rz * uz, lat = rx * uz - rz * ux;
        if (!A.stuck && fw > 0 && fw < 0.75 && Math.abs(lat) < 0.45 && d.stun <= 0 && !(d.act && d.act.type === 'ankle')) {
          A.stuck = true; p.vx *= 0.4; p.vz *= 0.4; A.gT = Math.min(A.gT, A.t + 0.06); A.relT = A.gT + 0.2;
          m._ev('bump', { who: p.name, by: d.name, me: p.isMe && !m.autoMe, front: true });
        }
      });
    }
    if (A && A.type === 'shot' && A.far && !A.jumped && !A.stuck && A.relT < 0.85) {
      var late = (dHoop(p, this.teams[p.team].s * HX) - (A.kind === 'dunk' ? FIN_DUNK : FIN_LAY)) / Math.max(4, hyp(p.vx, p.vz)) - (A.relT - A.t);
      if (late > 0.02) { late = Math.min(dt, late); A.relT += late; A.gT += late; }
    }
    c70Act.call(this, p, dt);
    if (A && p.act === A && A.far && !A.stuck && !A.rel && !(A.fin === 'revlay' && A.tx != null)) {   // still coming: at the rim, flat out
      var T = this.teams[p.team], hx = T.s * HX;
      if (dHoop(p, hx) > 1.7) { setT(p, hx - T.s * 0.5, p.z * 0.4, 'sprint'); p.going = true; }
    }
    // more than a gather's worth of floor still to cover: those are strides, the ball comes up for the last two steps
    if (A && p.act === A && A.far && A.pose0) {
      if (!A.jumped && !A.stuck && A.t < A.gT - 0.22) { A.pose = 'drivef'; A.pdir = null; p.phase += hyp(p.vx, p.vz) * dt / STRIDE.drivef; A.frame = Math.floor(p.phase * NF.drivef) % NF.drivef; }
      else if (A.pose !== A.pose0) { A.pose = A.pose0; A.pdir = A.pdir0; A.frame = 0; }
    }
  };
  // let go from further out than a layup is laid up from, it's a runner
  var c70EV = MP._shotEV;
  MP._shotEV = function (p, cb, kind) {
    var r = c70EV.call(this, p, cb, kind);
    if (kind === 'layup' && r.d > 2.4 && p.act && p.act.type === 'shot' && p.act.far) {
      r.base -= 0.2 * (r.d - 2.4); r.p = clamp(r.base * (1 - r.kc * r.c) + r.cb, 0.04, 0.95); r.ev = r.p * 2;
    }
    return r;
  };
  // the lane is open and he's past the free throw line: he gathers
  var c70UD = MP._userDrive;
  MP._userDrive = function (T, D, H, dt) {
    var m = this, dr = H.drive, hx = T.s * HX, dh = dHoop(H, hx);
    if (dr && dr.t > 0.2 && dh < Math.max(FIN_AUTO, !dr.lay && H.canDunk && g(H.a, 'dunk') >= 72 ? m._dunkFrom(H) + 0.6 : 0) && dh > 2.2 && !H.plant && m._atRim(H, dh, true, Math.max(FIN_FAR, m._dunkFrom(H) + 0.7))) {
      var f = unit2(hx - H.x, -H.z), open = true, help = null;
      D.p.forEach(function (d) {
        var rx = d.x - H.x, rz = d.z - H.z, fw = rx * f[0] + rz * f[1], lat = Math.abs(rx * f[1] - rz * f[0]);
        if (fw > 0.2 && fw < dh + 0.3 && lat < 0.85 && d.stun <= 0 && !(d.act && d.act.type === 'ankle')) open = false;
        if (d !== m._defOf(H) && dist(d, H) < 1.6) help = d;
      });
      if (open) {
        var dunk = H.canDunk && g(H.a, 'dunk') >= 60 && (g(H.a, 'dunk') - 40) / 60 + (help ? -0.3 : 0.15) + 0.22 * tk(H, 'dunk') > m.R() && !dr.lay;
        if (!dunk && dh >= FIN_AUTO) { dr.lay = true; return c70UD.call(this, T, D, H, dt); }   // v113 too far out to lay it up: he keeps coming
        H.drive = null; H.src = 'drive'; m._shoot(H, m._shotEV(H, 0), dunk ? 'dunk' : 'layup');
        return;
      }
    }
    return c70UD.call(this, T, D, H, dt);
  };

  // ------------------------------------------------------------------ v77 (Shine): PRACTICE
  // "practice where it brings you to a regular 3d practice court in a practice jersey where it either makes you work on a
  // move one on one with a 5'9 guy whos in a coach turtle neck, the same guy but with one of those sticks they use to
  // simulate a bigger wingspan for driving practices, or work on certain shots with a rebounder". A workout is the street
  // one on one with a plan: new Match({ us: [you], them: [the coach], street: { to: 9999, prac: { mode, goal, n, spots } } }).
  //   mode 'one'    he guards you, the ball is always yours; goal = the move you're here for ('cross', 'hesi', 'bhb',
  //                 'spin', 'step', 'pull' = a pull-up)
  //        'stick'  he waits in front of the rim with the long pads strapped on his arms: get there and finish over it (goal 'rim', 'dunk'),
  //                 or he leans on you in the post (goal 'post')
  //        'spot'   he rebounds and feeds you at the next spot: spots [{ d, a }] = metres from the rim, angle in degrees
  //                 (0 straight on); goal 'ft' = free throws
  //        'def'    his ball every time: goal 'stay' (keep him in front), 'strip' (take it), 'rim' (meet him at the basket)
  // Every rep is graded 0..1 and called ('rep' events); after n of them the workout is over ('pcend', then 'end').
  // Nothing here knows who you are: the ratings on both sides decide what works, exactly as in a game.
  var PC_SAME = { cross: ['cross', 'btl'], hesi: ['hesi', 'inout'], bhb: ['bhb'], spin: ['spin', 'dropstep'], step: ['step', 'pull', 'side', 'snatch'] };
  var PC_NAME = { cross: 'CROSSOVER', hesi: 'HESITATION', bhb: 'BEHIND THE BACK', spin: 'SPIN', step: 'STEP-BACK', pull: 'PULL-UP' };
  var PC_REACH = 2.24;   // where the pad on the stick gets to, against a man's height (metres)
  function pcOf(m) { return m.street && m.street.prac || null; }
  function pcSpot(P) { var S = P.spots[P.k % P.spots.length], r = (S.a || 0) * Math.PI / 180; return { x: HX - S.d * Math.cos(r), z: S.d * Math.sin(r), three: S.d >= R3 - 0.1 || !!S.three }; }
  function pcRep(P) { return P.R = { mv: {}, beat: false, rel: null, blk: false, stl: null, late: false }; }
  MP._pcStart = function (P) {
    P.n = P.n || 6; P.i = 0; P.k = 0; P.redo = 0; P.res = []; P.done = false; P.mode = P.mode || 'one';
    var c = this.teams[1].p[0]; if (P.mode === 'stick' && c) { c.h = Math.max(c.h, PC_REACH); c.stick = true; }
    var y = this.teams[0].p[0]; if (P.legs && c && y) c.top = clamp(y.top * P.legs, 5.6, 8.2);   // his legs are about yours
    P.on = true;
  };
  var pcCheck0 = MP._check;
  MP._check = function (team, why) {
    var m = this, P = pcOf(m); if (!P) return pcCheck0.call(m, team, why);
    if (!P.on) m._pcStart(P);
    if (P.res.length >= P.n) { m._pcEnd(); return; }
    pcRep(P);
    var side = P.mode === 'def' ? 1 : 0;
    if (P.mode === 'spot') { m._pcFeed(why); }
    else {
      pcCheck0.call(m, side, why);
      var O = m.teams[side].p[0], d = m.teams[1 - side].p[0], sg = P.i % 2 ? -1 : 1;
      if (P.goal === 'post') { O.x = HX - 4.2; O.z = 2.4 * sg; d.x = HX - 3.0; d.z = 1.5 * sg; }
      else if (P.mode === 'stick') { O.z = sg * (1.5 + m.R() * 2); d.x = HX - 1.9; d.z = 0.35 * sg; }
      else if (P.goal === 'rim') { d.x = HX - 2.4; d.z = 0; }
      if (P.goal === 'post' || P.mode === 'stick' || P.goal === 'rim') {
        [O, d].forEach(function (p) { setT(p, p.x, p.z, 'walk'); });
        var f = unit2(d.x - O.x, d.z - O.z); O.fx = f[0]; O.fz = f[1]; d.fx = -f[0]; d.fz = -f[1];
        m.ball.x = d.x + d.fx * 0.3; m.ball.z = d.z + d.fz * 0.3;
      }
    }
    m._ev('repstart', { i: P.res.length + 1, n: P.n, mode: P.mode, goal: P.goal });
  };
  // the rebounder: the ball is his until you're on your spot
  MP._pcFeed = function (why) {
    var m = this, P = pcOf(m), me = m.teams[0].p[0], c = m.teams[1].p[0], b = m.ball, first = !m.off;
    m.teams[0].s = 1; m.teams[1].s = -1;
    m._stCheck = null; m._pendingInbound = null; m.ftS = null; m.adm = null;
    m.all.forEach(function (p) { p.act = null; p.drive = null; p.ai = null; p.bite = null; p.stun = 0; p.oob = false; p.postUp = null; });
    var S = P.spot = P.goal === 'ft' ? { x: HX - FTD, z: 0 } : pcSpot(P);
    if (first) { me.x = S.x - 1.6; me.z = S.z * 0.8; c.x = HX - 1.0; c.z = 0.4; }
    m._newPoss(0, 'check'); m.off.stage = 'set'; m.off.t = 0; m.off.iso = true;
    m.phase = 'live'; m.clockOn = false; m.shotOn = false; m.shot = ST_SC; m.clock = 99999; m.lastPass = null;
    b.pass = null; b.shot = null; b.shotUp = false; b.vx = b.vy = b.vz = 0; b.holder = c; b.st = 'held'; b.last = c;
    P.st = 'move'; P.t = m.time; void why;
  };
  MP._pcSpotTick = function (dt) {   // true: the rep's own business this tick, the possession engine waits
    var m = this, P = pcOf(m), me = m.teams[0].p[0], c = m.teams[1].p[0], b = m.ball, S = P.spot;
    var home = { x: HX - 0.9, z: clamp(S.z * 0.12, -0.8, 0.8) }; void dt;
    if (P.st === 'move') {
      var far = hyp(me.x - S.x, me.z - S.z);
      if (m.mc && !m.mc.st.on) m.mc.man = false;                                  // thumb up: he jogs to the spot himself
      setT(me, S.x, S.z, far > 2.4 ? 'run' : 'jog'); me.lookAt = c; me.faceLook = far < 1.5;
      setT(c, home.x, home.z, 'jog'); c.lookAt = me; c.faceLook = true;
      if ((far < 0.5 && hyp(me.vx, me.vz) < 2.6 && m.time - P.t > 0.3) || m.time - P.t > 7) {
        P.st = 'shoot'; P.t = m.time; m._passTo(c, me, 'feed'); m.off.stage = 'action'; m.shot = 6.5; m.shotOn = true; m.clockOn = true;
      }
      return true;
    }
    if (P.goal === 'ft' && b.holder === me) { m.phase = 'ft'; m.clockOn = m.shotOn = false; m.ftS = { by: me, n: 1, k: 0, t: 0, set: true, readyT: 0.35 }; setT(me, S.x, 0, 'walk'); me.lookAt = { x: HX, z: 0 }; return true; }
    return b.st === 'pass';
  };
  var pcLive0 = MP._liveTick;
  MP._liveTick = function (dt) {
    var m = this, P = pcOf(m);
    if (P && P.mode === 'spot' && m.phase === 'live') {
      if (m._stCheck) {   // between shots: he gets the rebound, you're already on your way
        var me = m.teams[0].p[0], c = m.teams[1].p[0], N = P.next;
        setT(c, clamp(m.ball.x, HX - 3, HX + 0.4), clamp(m.ball.z, -2.5, 2.5), 'run'); c.lookAt = m.ball;
        if (N && !me.act && m.time > P.t + 0.35) setT(me, N.x, N.z, 'jog');
        return;
      }
      if (m._pcSpotTick(dt)) return;
    }
    pcLive0.call(this, dt);
  };
  var pcDef0 = MP._defense;
  MP._defense = function (D, O, dt) {
    var m = this, P = pcOf(m), d = D.p[0], H = m.ball.holder;
    if (P && P.mode === 'spot' && !d.isMe) { d.def = true; setT(d, HX - 0.8, 0, 'jog'); d.lookAt = m.ball; d.faceLook = true; return; }
    if (P && P.mode === 'stick' && P.goal !== 'post' && !d.isMe && H && !d.act) {
      // he lives in front of the rim and steps up to meet you, pad first
      var dh = dHoop(H, HX), up = clamp(2.1 + (6 - dh) * 0.25, 1.15, 2.4), f = unit2(H.x - HX, H.z);
      d.def = true; d.guardBall = true; setT(d, HX + f[0] * Math.min(up, Math.max(0.9, dh - 0.9)), f[1] * Math.min(up, Math.max(0.9, dh - 0.9)), dh < 5 ? 'run' : 'slide');
      d.lookAt = H; d.faceLook = true; return;
    }
    pcDef0.call(this, D, O, dt);
  };
  var pcEv0 = MP._ev;
  MP._ev = function (type, o) {
    var m = this, P = pcOf(m), R = P && P.R, me = m.me;
    if (R && me && o) {
      var mine = o.who === me.name && (o.team == null || o.team === me.team);
      if (type === 'move' && mine) R.mv[o.move] = Math.max(R.mv[o.move] || 0, o.q || 0.8);
      else if ((type === 'ankles' || type === 'crossed') && (o.byMe || o.by === me.name)) R.beat = true;
      else if (type === 'beat' && o.by === me.name) R.beat = true;
      else if (type === 'beat' && o.on === me.name) R.lost = true;
      else if (type === 'block') R.blk = true;
      else if (type === 'steal') R.stl = o.team;
      if (type === 'stop' && o.by == null) return;   // the park's "take it back" call: a workout has its own
    }
    return pcEv0.call(this, type, o);
  };
  var pcRel0 = MP._releaseShot;
  MP._releaseShot = function (p) {
    var m = this, P = pcOf(m), A = p.act, src = p.src, hd = p.hd;
    pcRel0.call(m, p);
    if (!P || !P.R) return;
    var S = m.ball.shot || null, dh = dHoop(p, HX);
    P.R.rel = { by: p.team, d: dh, kind: A && A.kind, src: src || null, c: S ? S.c || 0 : 1, three: S ? !!S.three : false, t: A && A.timing != null ? A.timing : null, green: !!(A && A.green), rush: !!(hd && P.mode === 'spot') };
  };
  var pcLand0 = MP._ftLands;
  MP._ftLands = function () {
    var m = this, P = pcOf(m); if (!P) return pcLand0.call(m);
    var b = m.ball, S = b.shot, p = S.by; b.shot = null; b.st = 'dead';
    if (S.make) { p.line.pts++; p.line.ftm++; b.x = HX; b.y = RIM - 0.35; b.z = 0; b.vx = -0.4; b.vy = -1; b.vz = 0; } else { b.x = HX - 0.3; b.y = RIM + 0.1; b.vx = -1.4; b.vy = 1.4; b.vz = (m.R() - 0.5) * 1.4; }
    m._ev(S.make ? 'score' : 'ftmiss', { team: p.team, pts: 1, who: p.name, kind: 'ft', me: p.isMe });
    m.ftS = null; m.phase = 'live'; P.R.ft = S.make ? 1 : 0;
    m._stTake(0, S.make ? 'make' : 'miss');
  };
  // how the rep went: [0..1, what to call it, what he'd tell you]
  MP._pcGrade = function (why, team) {
    var P = pcOf(this), R = P.R, L = R.rel, made = why === 'make', g = 0, t = '', n = '';
    if (P.mode === 'def') {
      if (why === 'foul') return [0.2, 'FOUL', 'Hands off him. Move your feet.'];
      if (R.stl === 0) return [1, 'CLEAN STRIP', 'That\'s your ball.'];
      if (R.blk) return [1, 'BLOCKED', 'Get that out of here.'];
      if (made) { var ct = L && L.c >= 0.45; return [ct ? (P.goal === 'strip' ? 0.35 : 0.45) : R.lost ? 0 : 0.15, ct ? 'TOUGH SHOT' : R.lost ? 'BLOWN BY' : 'TOO MUCH ROOM', ct ? 'Good hand. He hit a tough one.' : R.lost ? 'Give him a step. Beat him to the spot.' : 'Get a hand up.']; }
      g = why === 'clock' || why === 'out' ? 1 : L && L.c >= 0.35 ? 1 : 0.65; if (P.goal === 'strip') g = Math.min(g, 0.75);
      return [g, why === 'clock' ? 'LOCKED UP' : g >= 0.75 ? 'STOP' : 'GOT AWAY WITH IT', g >= 0.75 ? 'That\'s a stop.' : 'He missed it. You didn\'t make him.'];
    }
    if (P.mode === 'spot') {
      if (P.goal === 'ft') return R.ft ? [1, 'GOOD', ''] : [0.15, 'MISS', 'Same routine every time.'];
      if (!L) return [0, 'NO SHOT', 'Catch it ready.'];
      var S = P.spot || {}, off = (S.three && !L.three) || (L.kind !== 'jumper');
      g = made ? 0.85 : L.t != null && L.t >= 0.9 ? 0.35 : 0.12; if (made && (L.green || L.t == null || L.t >= 0.9)) g = 1; if (off) g *= 0.5;
      return [g, made ? (L.green ? 'PERFECT' : 'GOOD') : 'MISS', off ? (S.three ? 'Toes behind the line.' : 'Shoot it from the spot.') : made ? '' : L.t != null && L.t >= 0.9 ? 'Good form. Next one drops.' : 'Let it go at the top.'];
    }
    if (why === 'clock') return [0, 'TOO SLOW', 'You had all day. Go.'];
    if (R.stl === 1 || (why === 'stop' && team === 1)) return [0, 'HE TOOK IT', 'Keep it away from him.'];
    if (why === 'out') return [0.05, 'OUT OF BOUNDS', 'Stay on the floor.'];
    if (P.mode === 'stick') {
      if (R.blk) return [0.1, 'STUFFED', 'He got the pad on it. Use your body, change the angle.'];
      if (!L) return [0, 'NO SHOT', 'Get to the rim.'];
      if (P.goal === 'post') { g = made ? 0.9 : L.d < 4.4 ? 0.35 : 0.15; if (R.mv.dropstep || R.mv.spin) g += 0.1; return [Math.min(1, g), made ? 'BUCKET' : 'MISS', made ? 'Feet first, then the ball.' : 'Get deeper before you go.']; }
      var rim = L.kind === 'layup' || L.kind === 'dunk';
      if (P.goal === 'dunk') return L.kind === 'dunk' ? (made ? [1, 'OVER THE TOP', 'That\'s the one.'] : [0.45, 'RATTLED OUT', 'Stronger. Two hands if you need them.']) : [made ? 0.55 : 0.15, made ? 'BUCKET' : 'MISS', 'I want you dunking it.'];
      return rim ? (made ? [1, 'FINISHED', 'Right over the pads.'] : [0.35, 'MISS', 'Good drive. Finish it.']) : [made ? 0.45 : 0.1, made ? 'BUCKET' : 'MISS', 'All the way to the rim.'];
    }
    // one on one with a move to work on
    var did = P.goal === 'pull' ? !!(L && L.kind === 'jumper' && (L.src === 'pullup' || L.src === 'offdrib')) : (PC_SAME[P.goal] || []).some(function (k) { return R.mv[k]; });
    var room = !!(L && L.c < 0.32) || R.beat, nm = PC_NAME[P.goal] || 'MOVE';
    g = (did ? 0.4 : 0) + (made ? 0.4 : L ? (room ? 0.15 : 0.05) : 0) + (room && (did || made) ? 0.2 : 0);
    if (did && made) { t = 'THAT\'S THE MOVE'; n = room ? 'Again. Just like that.' : 'He was still there. Sell it more.'; }
    else if (did) { t = 'GOOD MOVE'; n = R.blk ? 'Get more room before you go up.' : room ? 'You had him. Finish it.' : 'Set him up first.'; }
    else if (made) { t = 'BUCKET'; n = 'Fine. Now do it with the ' + nm.toLowerCase() + '.'; }
    else { t = R.blk ? 'BLOCKED' : 'MISS'; n = 'We\'re here for the ' + nm.toLowerCase() + '.'; }
    return [Math.min(1, g), t, n];
  };
  var pcTake0 = MP._stTake;
  MP._stTake = function (team, why) {
    var m = this, P = pcOf(m); if (!P) return pcTake0.call(m, team, why);
    if (m._stCheck || P.done) return;
    var fm = why === 'foul' && P.mode !== 'def', again = fm && P.redo < 2, G = again ? null : fm ? [0.7, 'FOUL', 'And they\'ll call that.'] : m._pcGrade(why, team);
    if (G) { P.res.push({ g: G[0], t: G[1] }); P.i++; P.k++; P.redo = 0; } else P.redo++;
    pcTake0.call(m, team, why);
    m.lastPass = null;
    var last = P.res.length >= P.n;
    if (P.mode === 'spot') {
      m._stCheck.at = m.time + (last ? 1.2 : 0.95); P.t = m.time; P.next = P.goal === 'ft' ? P.spot : pcSpot(P);
      var b = m.ball, c = m.teams[1].p[0]; if (b.st === 'dead' && why === 'miss' && P.goal !== 'ft') { b.vx = (c.x - b.x) / 0.95; b.vz = (c.z - b.z) / 0.95; }   // long or short, he runs it down
    } else m._stCheck.at = m.time + (last ? 1.6 : 1.5);
    m._ev('rep', { i: P.res.length, n: P.n, g: G ? G[0] : null, t: G ? G[1] : 'FOUL', note: G ? G[2] : 'He got you. Run it back.', again: !!again, made: why === 'make' });
  };
  MP._pcScore = function () { var P = pcOf(this), r = P ? P.res : []; return r.length ? r.reduce(function (a, x) { return a + x.g; }, 0) / r.length : 0; };
  MP._pcEnd = function () {
    var m = this, P = pcOf(m); if (P.done) return;
    P.done = true; m.phase = 'final'; m.pt = 0; m.clockOn = m.shotOn = false; m._stCheck = null; m.ftS = null;
    m._ev('pcend', { q: m._pcScore(), res: P.res.slice() });
  };
  // the ring on the floor: your next spot
  var pcGuide0 = MP.playGuide;
  MP.playGuide = function () {
    var m = this, P = pcOf(m); if (!P) return pcGuide0.call(m);
    if (P.mode !== 'spot' || m.autoMe || m.phase !== 'live' || !m.me) return null;
    var S = m._stCheck ? (P.res.length < P.n ? P.next : null) : P.st === 'move' ? P.spot : null; if (!S) return null;
    var d = hyp(S.x - m.me.x, S.z - m.me.z);
    return d < 0.5 ? null : { x: S.x, z: S.z, d: d, job: 'spot', name: '', fresh: false };
  };
  var pcFire0 = MP._fireAdd;
  MP._fireAdd = function (k) { if (pcOf(this)) return; pcFire0.call(this, k); };   // nobody is on fire at practice: the ratings you work on are your own

  // v77 what went right and wrong for you in a game, in the words a workout needs (practice.js reads it the next day):
  // where your shots came from and how they went, who got to them, who took the ball, what the man you guard did
  function repNew() { return { rim: [0, 0], mid: [0, 0], three: [0, 0], cont: 0, blk: 0, strip: 0, man: [0, 0], beat: 0 }; }
  var rpEv0 = MP._ev;
  MP._ev = function (type, o) {
    var m = this, me = m.me;
    if (me && o && !m.street) {
      var R = m.rep || (m.rep = repNew()), his = m._manOf(me);
      if (type === 'release') {
        if (o.team === me.team && o.who === me.name) { var z = R[o.three ? 'three' : o.d < 2.9 ? 'rim' : 'mid']; z[1]++; if (o.make) z[0]++; if (o.c >= 0.5) R.cont++; }
        else if (his && o.team === his.team && o.who === his.name) { R.man[1]++; if (o.make) R.man[0]++; }
      } else if (type === 'block' && o.on === me.name && o.team !== me.team) R.blk++;
      else if (type === 'steal' && o.on === me.name && o.team !== me.team) R.strip++;
      else if (type === 'beat' && o.on === me.name && o.team !== me.team) R.beat++;
    }
    return rpEv0.call(this, type, o);
  };
  var rpApply0 = MP.applyTo;
  MP.applyTo = function (s) { if (this.rep) s.rep = this.rep; return rpApply0.call(this, s); };

  // ------------------------------------------------------------------ v79 a loose ball is somebody's
  // (Shine: "the ball bounced to where it is as a loose ball and no one went for it".) Only the men who happened to be
  // standing next to a loose ball went for it, so a long rebound or a swat that carried out to the wing sat on the floor
  // with ten players looking at it. Now, on any loose ball that isn't about to land in somebody's hands, the man on each
  // team who can get to it first goes and gets it, wherever it is; everybody else plays on. He runs to where he and the
  // ball meet, not to where it is now. The scrum under the rim is untouched: box-outs and who crashes still decide that.
  var LB_STEP = 0.05, LB_N = 80, LB_LATE = 0.3;
  MP._loosePath = function () {     // where the ball will be for the next few seconds (the same bounces _ballTick gives it)
    var b = this.ball, x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz, out = [], i, k;
    for (i = 0; i <= LB_N; i++) {
      out.push({ x: x, y: y, z: z, out: Math.abs(x) > BASE + 0.1 || Math.abs(z) > SIDE + 0.1 });
      for (k = 0; k < 3; k++) {
        vy -= 9.8 * LB_STEP / 3; x += vx * LB_STEP / 3; y += vy * LB_STEP / 3; z += vz * LB_STEP / 3;
        if (y < 0.12) { y = 0.12; vy = Math.abs(vy) * 0.55; vx *= 0.82; vz *= 0.82; if (vy < 0.6) { vy = 0; vx = 0; vz = 0; } }
      }
    }
    return out;
  };
  // the first place he can have his hands on it, and how long until then
  MP._looseMeet = function (p, path) {
    var i, q, last = path[0], v = hyp(p.vx, p.vz), t0 = -1, tl;
    for (i = 0; i < path.length; i++) {
      q = path[i]; if (q.out) break;
      last = q;
      if (q.y >= p.h + 0.9) continue;
      if (t0 < 0) t0 = i * LB_STEP;                                              // it is down where a hand can get it: was he there?
      var d = hyp(q.x - p.x, q.z - p.z), need = 0.15 + Math.max(0, d - 0.8) / p.top + (d > 0.8 ? 0.3 * (1 - clamp(v / p.top, 0, 1)) : 0);
      if (need <= i * LB_STEP) return { x: q.x, z: q.z, t: i * LB_STEP, late: i * LB_STEP - t0 };
    }
    tl = LB_N * LB_STEP + hyp(last.x - p.x, last.z - p.z) / p.top;
    return { x: last.x, z: last.z, t: tl, late: tl - Math.max(0, t0) };
  };
  var c79Live = MP._liveTick;
  MP._liveTick = function (dt) {
    c79Live.call(this, dt);
    var m = this, b = m.ball, C = m.chase;
    if (m.street || m.phase !== 'live' || b.st !== 'loose' || m._pendingInbound) { if (C) m.chase = null; return; }
    if (!C || C.id !== m.ballFreeAt) C = m.chase = { id: m.ballFreeAt, on: false, by: [null, null] };
    var path = m._loosePath(), best = [null, null], bt = [1e9, 1e9], late = 1e9;
    m.all.forEach(function (p) {
      if (p.act || p.stun > 0 || p.oob) return;
      if (p.isMe && m.mc && !m.autoMe && m.mc.st && m.mc.st.on) return;       // your thumb is on the stick: where you go is yours
      var M = m._looseMeet(p, path), t = M.t - (C.by[p.team] === p ? 0.25 : 0);   // the man already going keeps going
      late = Math.min(late, M.late);
      if (t < bt[p.team]) { bt[p.team] = t; best[p.team] = p; p.lbM = M; }
    });
    // coming down where somebody already is: that is a rebound, and the men under it have it covered. Nobody under it
    // (or it has been on the floor): it is a loose ball
    if (!C.on && (late > LB_LATE || m.time - C.id > 1.6 || (m._swatOf() && m.time - C.id > 0.12))) C.on = true;   // v134 a blocked shot is anybody's, straight away
    if (!C.on) return;
    for (var t = 0; t < 2; t++) {
      var p = best[t]; C.by[t] = p;
      if (p) { setT(p, clamp(p.lbM.x, -BASE + 0.3, BASE - 0.3), clamp(p.lbM.z, -SIDE + 0.3, SIDE - 0.3), 'sprint'); p.lookAt = b; p.faceLook = false; p.anchor = false; }
    }
  };

  // ------------------------------------------------------------------ v85 (Shine): PLAY BY MOMENTS
  // The game sims with the computer running your player (autoMe) and you hop in for the big plays (moments.js picks them).
  // takeOver() gives you your player in the middle of whatever is happening; handBack() gives him back to the computer.
  // Nothing on the floor moves: only what one of you had started with the ball (a size-up, a planned move) is dropped.
  MP.takeOver = function () {
    var m = this, me = m.me; if (!me) return false; if (!m.autoMe) return true;
    m.autoMe = false;
    me.ai = null; me.seqB = null; me.aiN = 0; me.hd = null; m.hd = null; me.padI = null; me.drive = null; me.postUp = null;
    if (me.act && (me.act.type === 'sizeup' || me.act.type === 'signal')) me.act = null;
    if (m.padI && m.padI.up) m.padI.up();
    m.user.cmd = null; m.user.call = 0; m.user.tight = false; m.user.holdShot = false; m.user.holdFT = false;
    if (m.mc) { m.mc.st.on = false; m.mc.st.r = 0; m.mc.man = false; m.mc.callT = 0; m.mc.callBy = null; m.mc.play = null; }
    m.fo.on = false; m.fo.why = ''; m.fo.cool = 0;
    return true;
  };
  MP.handBack = function () {
    var m = this, me = m.me, A; if (!me) return false; if (m.autoMe) return true;
    A = me.act;
    if (A && A.user && !A.rel) { if (A.type === 'ft') m.releaseFT(0.8); else if (A.type === 'shot') m.release(0.8); }   // it was waiting on your thumb: it goes up
    if (m.padI && m.padI.up) m.padI.up();
    m.user.cmd = null; m.user.call = 0; m.user.tight = false; m.user.holdShot = false; m.user.holdFT = false;
    if (m.mc) { m.mc.st.on = false; m.mc.st.r = 0; m.mc.man = false; m.mc.callT = 0; m.mc.play = null; }
    m.autoMe = true;
    me.hd = null; m.hd = null; me.ai = null; me.drive = null; me.think = 0.2;
    if (me.postUp) me.postUp.ai = true;
    return true;
  };

  // While a game sims, a big lead eases off the way a real one does (there is no bench on this floor to send in): the team
  // that is well ahead makes a little less, the team that is well behind a little more, more so the bigger the lead (against
  // the length of the game). Only the simmed part of a game played by moments (cfg.moments): never while you're on the ball.
  var evEV = MP._shotEV;
  MP._shotEV = function (p, cb, kind) {
    var m = this, e = evEV.call(m, p, cb, kind);
    if (!m.cfg.moments || !m.autoMe || !e) return e;
    var lead = (m.score[p.team] - m.score[1 - p.team]) * Math.sqrt(720 / m.qlen), over = Math.abs(lead) - 9;
    if (over > 0) e.p = clamp(e.p - (lead > 0 ? 1 : -1) * Math.min(0.13, over * 0.0075), 0.04, 0.95);
    return e;
  };

  // ------------------------------------------------------------------ v86 (Shine: "I have a 57 three and I easily hit all my
  // threes in the corner three practice. Why would I work on it if an 80 is as easy as a 50")
  // It was: any open green went in 95 times in 100 whoever shot it, and the rating only made the green a little wider, so a
  // steady thumb made a 57 shoot like a 93. Now the rating for the shot you are taking (Three, Mid, Inside on post shots,
  // FT at the line) decides two things about your meter, for every jumper and every free throw, whoever you are:
  //  1. how big the green is (`Match.greenSize`): a curve, small for a poor shooter, about what it was for a great one
  //  2. how repeatable the release is (`Match.formWobble`): a great shooter's shot comes up in the same time every time, so
  //     its rhythm can be learned; a poor shooter's rise is a little quicker or slower each time (`act.relT`: the motion
  //     and the meter both), so the same thumb is early on one and late on the next. The meter shows it honestly.
  // A green is still a green. Finishes at the rim keep the v57 sizes and their own timing (v70).
  // v86.1 (Shine: "it's still a bit too easy"): a thinner green and more wobble below the 90s, and the wobble is all in the
  // rise (see `_shoot` below), where it can't be read off the first half of the meter
  function greenSize(r) { return clamp(0.03 + 0.16 * Math.pow(clamp((r - 45) / 54, 0, 1), 1.9), 0.03, 0.19); }
  function formWobble(r) { return clamp((93 - r) * 0.003, 0, 0.13); }   // one standard deviation, as a share of the usual release time
  Match.greenSize = greenSize; Match.formWobble = formWobble;
  // v86.2 (Shine: "middies are way harder to make than threes even though they're both 57, swap them"): range counts. At
  // the same rating a jumper inside the arc has a bigger green and a steadier rise than one behind it, and the three is
  // the hardest jumper there is to green. Post shots and hooks (Inside scoring) sit between, as they were.
  // -> [the rating that shoots it, x green size, x wobble]
  var RANGE3 = [0.8, 1.15], RANGE2 = [1.5, 0.75];
  MP._jumperForm = function (p, A, e) {
    var a = p.a;
    if (e && e.three) return [g(a, 'three'), RANGE3[0], RANGE3[1]];
    if (A && A.postShot) return [A.fade ? 0.7 * g(a, 'inside') + 0.3 * g(a, 'mid') : g(a, 'inside'), 1, 1];   // v60 post shots: Inside scoring
    if (e && e.d < 4.2) return A && A.hook ? [g(a, 'inside'), 1, 1] : [0.6 * g(a, 'mid') + 0.4 * g(a, 'inside'), RANGE2[0], RANGE2[1]];
    return [g(a, 'mid'), RANGE2[0], RANGE2[1]];
  };
  MP._jumperRating = function (p, A, e) { return this._jumperForm(p, A, e)[0]; };
  var J_GT = 0.24, J_REL = 0.52;   // a jumper's usual gather and release (see _act)
  MP._formPace = function (r, k) {   // this shot's time against his usual: 1 for a pure shooter, either side of it for the rest
    var s = Math.min(0.15, formWobble(r) * (k || 1)); if (!s) return 1;
    return 1 + clamp((this.R() + this.R() + this.R() - 1.5) * 2, -2, 2) * s;
  };
  // how far up the meter this shot is (1 = the release, the middle of the green) and how fast it is filling (per second).
  // A jumper gathers in his usual time and the wobble is in the rise, so the meter changes pace as he leaves the floor.
  MP.meterAt = function () {
    var p = this.me, A = p && p.act; if (!A || A.type !== 'shot') return 0;
    if (!A.pace) return A.t / (A.relT || (A.kind === 'dunk' ? 0.36 : A.kind === 'layup' ? 0.4 : J_REL));
    var f0 = J_GT / J_REL; return A.t < A.gT ? A.t / A.gT * f0 : f0 + (1 - f0) * (A.t - A.gT) / (A.relT - A.gT);
  };
  MP.meterRate = function () {
    var p = this.me, A = p && p.act; if (!A || A.type !== 'shot') return 0;
    if (!A.pace) return 1 / (A.relT || (A.kind === 'dunk' ? 0.36 : A.kind === 'layup' ? 0.4 : J_REL));
    var f0 = J_GT / J_REL; return A.t < A.gT ? f0 / A.gT : (1 - f0) / (A.relT - A.gT);
  };
  var c86GW = MP.greenWindow;
  MP.greenWindow = function (kind) {
    var m = this, p = m.me; if (!p) return 0.08;
    var A = p.act;
    if (kind === 'ft' || (A && A.type === 'ft')) return greenSize(g(p.a, 'ft'));
    if (!A || A.type !== 'shot' || A.kind !== 'jumper') return c86GW.call(m, kind);
    var e = m._shotEV(p, 0, A.kind), F = m._jumperForm(p, A, e), w = greenSize(F[0]) * F[1];
    w *= 1 - 0.45 * clamp(e.c || 0, 0, 1.2);
    if (A.fade) w *= A.postShot ? 0.88 : 0.82;
    if (A.mom) w *= clamp(1.12 - A.mom * 0.05, 0.75, 1);
    if (e.three) w *= clamp(1 - Math.max(0, (e.d || 0) - 7.8) * 0.3, 0.35, 1);
    if (m.mc && m.mc.fire && m.mc.fire.on) w *= 1.3;
    return clamp(w, 0.025, 0.22);
  };
  var c86Shoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this, r0 = c86Shoot.call(m, p, e, kind), A = p.act;
    if (A && A.type === 'shot' && A.user && A.kind === 'jumper' && !A.relT) {
      var F = m._jumperForm(p, A, e || m._shotEV(p, 0, 'jumper')), k = m._formPace(F[0], F[2]);
      A.gT = J_GT; A.relT = J_GT + Math.max(0.14, J_REL * k - J_GT); A.pace = A.relT / J_REL;
    }
    return r0;
  };
  // the free throw meter is the page's own clock: it asks how quick the top of this one comes up (1 is his usual)
  MP.ftPace = function () { var p = this.me; return p && !this.autoMe ? this._formPace(g(p.a, 'ft')) : 1; };

  // v88: what last night did for you, this game only: calmer hands (a little more green), fresher legs (a little quicker)
  var c88GW = MP.greenWindow;
  MP.greenWindow = function (kind) { var w = c88GW.call(this, kind), G = this.me && this.me.pl && this.me.pl.glow; return G ? w * (1 + G.c * 0.012) : w; };

  // ------------------------------------------------------------------ v89 (Shine): LINE CHANGES
  // "Each position should have a player playing it for 48 minutes, 240 minutes total, when one's off the other's on."
  // new Match({ rot: { us: [...], them: [...] } }): one row per starter, { start: his player object, back: his backup's,
  // min: the starter's minutes of the 48 } (HR.Sim's rotation). The backup plays the rest, on this floor:
  //  - The starter sits twice, once in each half, half of his rest each time. A team's two heaviest-minute starters rest
  //    the way stars do: across the quarter break, from the last minute of the 1st into the 2nd, and from late in the
  //    3rd into the 4th (back with at least five minutes left). The others sit earlier, from the middle of the 1st and
  //    the 3rd, and are back around the break. So the five who started also finish, and the two groups overlap only
  //    for a moment.
  //  - A change waits for a whistle (out of bounds, a foul, free throws, the start of a quarter). If none comes for
  //    about half a minute, it happens after a made basket.
  //  - A blowout (18+ in the last six minutes, in a full-length game's points): the starters are done for the night,
  //    unless it gets back under 10 with more than a minute to play.
  //  - Overtime is the starters'. You (MyCareer) stay on the floor: your backup doesn't play in a game you play.
  //  - Every man's time on the floor is counted (p.sec, game seconds); applyTo() hands it to the box score.
  var LC_LATE = 0.012, LC_MOP = 18;
  MP._lcInit = function (cfg) {
    var m = this, R = cfg.rot, slots = []; m.lc = null;
    if (!R || m.street || cfg.allstar) return;
    [0, 1].forEach(function (t) {
      var rows = (t === 0 ? R.us : R.them) || [];
      m.teams[t].p.forEach(function (p, i) {
        var row = rows.filter(function (r) { return r && r.start && r.start.id === p.id; })[0];
        if (!row || !row.back || row.back.isMe || p.isMe) return;
        slots.push({ t: t, i: i, start: p, back: mkPlayer(m, row.back, t, i), rest: (1 - clamp((+row.min || 32) / 48, 0.5, 1)) / 2, due: -1 });
      });
    });
    [0, 1].forEach(function (t) {   // each team's two heaviest-minute starters rest across the quarter breaks
      slots.filter(function (s) { return s.t === t; }).sort(function (a, b) { return a.rest - b.rest; }).forEach(function (s, k) { s.late = k < 2; });
    });
    // when each of them sits: [from, to) as parts of regulation, one stretch in each half
    slots.forEach(function (s) {
      var r = s.rest, a = s.late ? 0.23 : Math.max(0.10, 0.27 - r), b = s.late ? Math.min(0.70, 0.895 - r) : Math.max(0.56, 0.72 - r);
      s.sit = [[a, a + r], [b, b + r]];
    });
    if (slots.length) m.lc = { slots: slots, mop: false, all: m.all.concat(slots.map(function (s) { return s.back; })) };
  };
  // how much of regulation has been played (0..1; overtime is 1)
  MP._lcU = function () { var m = this; return m.quarter > 4 ? 1 : ((m.quarter - 1) * m.qlen + (m.qlen - m.clock)) / (4 * m.qlen); };
  // who should be playing this position now
  MP._lcWant = function (s, u) {
    if (this.lc.mop) return s.back;
    return (u >= s.sit[0][0] && u < s.sit[0][1]) || (u >= s.sit[1][0] && u < s.sit[1][1]) ? s.back : s.start;
  };
  MP._lcSwap = function (where) {
    var m = this, L = m.lc; if (!L || m.done) return;
    var u = m._lcU(), lead = Math.abs(m.score[0] - m.score[1]) * Math.sqrt(720 / m.qlen);
    if (m.quarter === 4 && u >= 0.875 && lead >= LC_MOP) L.mop = true;
    else if (L.mop && (m.quarter !== 4 || (lead < LC_MOP - 8 && u < 0.98))) L.mop = false;   // it became a game again, with time left: the starters go back
    var whistle = where === 'side' || m.phase === 'ft' || m.phase === 'break', out = [];
    L.slots.forEach(function (s) {
      var T = m.teams[s.t], o = T.p[s.i], n = m._lcWant(s, u);
      if (o === n) { s.due = -1; return; }
      if (!whistle) { if (s.due < 0) { s.due = u; return; } if (u - s.due < LC_LATE) return; }
      s.due = -1;
      n.x = o.x; n.z = o.z; n.y = 0; n.vx = n.vz = n.vy = 0; n.fx = o.fx; n.fz = o.fz; n.tx = o.tx; n.tz = o.tz; n.i = s.i; n.team = s.t;
      n.act = null; n.hist = []; n.stun = 0; n.burst = 0; n.bite = null; n.oob = false; n.hold = 0; n.l3 = 0; n.lookAt = o.lookAt;
      T.p[s.i] = n; out.push({ team: s.t, i: s.i, off: o.name, on: n.name, id: n.id });
    });
    if (!out.length) return;
    m.all = m.teams[0].p.concat(m.teams[1].p);
    m._ev('subs', { list: out });
    [0, 1].forEach(function (t) {
      var l = out.filter(function (x) { return x.team === t; }); if (!l.length) return;
      m._feed((l.length > 1 ? 'Subs: ' : 'Sub: ') + l.map(function (x) { return x.on + ' for ' + x.off; }).join(', ') + '.', t);
    });
  };
  var lcInb = MP._inbound;
  MP._inbound = function (team, where) { if (this.lc) this._lcSwap(where); return lcInb.call(this, team, where); };
  // the clock: every second it runs is a second on the floor for the ten who are out there
  var lcTick = MP.tick;
  MP.tick = function (dt) {
    var m = this, q = m.quarter, c = m.clock, on = m.all, r = lcTick.apply(m, arguments);
    if (!m.street && m.quarter === q && m.clock < c) { var d = c - m.clock; for (var i = 0; i < on.length; i++) on[i].sec = (on[i].sec || 0) + d; }
    // v138 plus-minus: whatever the score did, the ten who were out there own it
    var mar = m.score[0] - m.score[1], ch = mar - (m._pmAt || 0);
    if (ch) { m._pmAt = mar; for (var j = 0; j < on.length; j++) on[j].pm = (on[j].pm || 0) + (on[j].team === 0 ? ch : -ch); }
    return r;
  };
  // everybody who played, for the box score
  var lcRes = MP.result;
  MP.result = function () {
    var r = lcRes.apply(this, arguments), m = this;
    if (m.lc) {
      var seen = {}; r.players.forEach(function (x) { seen[x.id] = 1; });
      m.lc.all.forEach(function (p) { if (!seen[p.id] && p.sec > 0) { seen[p.id] = 1; r.players.push({ id: p.id, team: p.team, isMe: p.isMe, pl: p.pl, line: p.line, sec: p.sec, pm: p.pm || 0 }); } });
    }
    return r;
  };

  // ------------------------------------------------------------------ v90.3 (Shine: "often dudes are laying up or dunking
  // from behind the backboard or mad far away"). Measured over 1,000 finishes: 6% left the hand behind the backboard and
  // 9% from too far (a dunk let go 2.5 m out). Three rules, for everybody:
  //   1. a finish is let go at the rim: one started a few steps out, or behind the backboard, takes the steps to get to the
  //      front of the rim first (up to FIN_EXT seconds more), and the last of the way is covered in the air
  //   2. nobody drifts behind the backboard while finishing (a man backing down under the basket used to float through it)
  //   3. stood up by a defender well short of the rim, it is not a dunk or a layup from there: he pulls up
  var FIN_BEHIND = 0.15, FIN_EXT = 0.5, FIN_AIR = 6;
  var c903Shoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this, r = c903Shoot.call(m, p, e, kind), A = p.act;
    if (!A || A.type !== 'shot' || A.kind === 'jumper') return r;
    var T = m.teams[p.team], hx = T.s * HX, dd = dHoop(p, hx), b = T.s * (p.x - hx), dunk = A.kind === 'dunk';
    A.bMax = Math.max(FIN_BEHIND, b);
    if (!A.far && !A.relT && (dd > 1.5 || b > FIN_BEHIND)) {
      var t = Math.max(0, dd - (dunk ? FIN_DUNK : FIN_LAY)) / clamp(hyp(p.vx, p.vz) + 0.6, 4.5, p.top), rel0 = dunk ? 0.36 : 0.4;
      A.relT = clamp(t, rel0, 0.62); A.gT = A.relT - 0.2; A.near = true;
      var cd = e && e.cd; if (cd && cd.act && cd.act.type === 'contest' && cd.act.t === 0) { cd.act.jumpAt += A.relT - rel0; cd.act.T += A.relT - rel0; }
    }
    return r;
  };
  var c903Act = MP._act;
  MP._act = function (p, dt) {
    var m = this, A = p.act, fin = A && A.type === 'shot' && A.kind !== 'jumper' && !A.rel, T, hx, d, b;
    if (fin) {
      T = m.teams[p.team]; hx = T.s * HX; d = dHoop(p, hx); b = T.s * (p.x - hx);
      var dunk = A.kind === 'dunk';
      if (A.stuck && !A.jumped && d > (dunk ? 1.6 : 2.1)) {   // 3. stood up out there: a pull-up
        A.kind = 'jumper'; A.pose = 'shoot'; A.far = A.near = false; A.fin = null; A.pose0 = null; A.pdir = null; A.relT = A.gT = null; A.t = 0; A.three = false;
        p.src = 'pullup'; A.c0 = m._shotEV(p, 0).cs; setT(p, p.x, p.z, 'walk');
        if (A.user) m._ev('meter', { kind: 'jumper' });
        fin = false;
      } else if (!A.jumped && !A.stuck && A.relT && (A.ext || 0) < FIN_EXT) {   // 1. the steps it takes
        var late = b > FIN_BEHIND ? dt : A.near ? (d - (dunk ? FIN_DUNK : FIN_LAY)) / Math.max(4, hyp(p.vx, p.vz)) - (A.relT - A.t) : 0;
        if (late > 0.02) { late = Math.min(dt, late); A.relT += late; A.gT += late; A.ext = (A.ext || 0) + late; }
      }
    }
    c903Act.call(m, p, dt);
    if (fin && p.act === A && !A.rel && !A.jumped && !A.stuck && (b > FIN_BEHIND || (A.near && d > 1.7))) { setT(p, hx - T.s * 0.5, p.z * 0.4, 'sprint'); p.going = true; }
  };
  var c903Move = MP._move;
  MP._move = function (p, dt) {
    c903Move.call(this, p, dt);
    var A = p.act; if (!A || A.type !== 'shot' || A.kind === 'jumper' || A.bMax == null) return;
    var T = this.teams[p.team], hx = T.s * HX, b = T.s * (p.x - hx);
    if (b > A.bMax) { p.x = hx + T.s * A.bMax; if (p.vx * T.s > 0) p.vx = 0; b = A.bMax; }   // 2. never further behind the board than he already was
    A.bMax = Math.max(FIN_BEHIND, Math.min(A.bMax, b));
    if (A.jumped && !A.rel) {   // in the air he is going to the rim
      var d = dHoop(p, hx), R = A.kind === 'dunk' ? FIN_DUNK : FIN_LAY + 0.2;
      if (d > R) { var k = Math.min(d - R, FIN_AIR * dt) / d; p.x += (hx - p.x) * k; p.z -= p.z * k; }
    }
  };

  // ------------------------------------------------------------------ v94 (Shine): FINISHING ON THE MOVE
  // "it should match, go from the drive to him in momentum taking the two steps and a medium scooping the ball into the basket
  // or even off the glass ... you can really tell a layup from a dunk so a dunk should be realistic higher than a layup"
  // Measured: a layup started 2 m out, braked from 5.5 to 1.8 m/s in a squat, then went up 0.85 m (a dunk went 1.03). Now:
  //   1. the ball is picked up on the run about two steps out (_gath) and he takes those steps on the legs of the drive. That is
  //      only how he is drawn: whether he shoots, dumps it off or pulls up is still decided where it always was
  //   2. he goes up off one foot at the speed he came in with, and it carries him to the rim (nobody brakes to jump)
  //   3. how high is what the finish needs: a layup is a glide with the ball let go under the rim, up softly over the front of it
  //      or off the glass; a dunker's hand has to get over the rim, so his feet are twice as far off the floor
  //   4. after a dunk goes down he hangs on the rim for a moment, his legs swing under it, and he drops
  // One rule for everybody, worked out from his height, his speed and where he is. p.fq is the moment he is in (HR.Sprites.finish).
  var PXM = 1.98 / 64, STEP = 1.35, G_IN = 2.9;                 // metres a sprite pixel; a step of the run-up; how far before the jump the ball comes up
  var FR = { layup: 0.8, scoop: 0.95, euro: 0.85, revlay: 0.35, hook: 1.5 }, FR_DUNK = 0.52;   // how far his body is from the middle of the rim when it leaves his hand
  var HANG = { poster: 0.62, dunk2: 0.5, dunk: 0.4, tomahawk: 0.42, windmill: 0.42, dunkrev: 0.36, toma2: 0.5, clutch: 0.44, glide: 0.5, cradle: 0.44, btl: 0.46, spin360: 0.42, spinmill: 0.42, poster2: 0.7, posthawk: 0.62 };
  var ONE = { dunk: 1, tomahawk: 1, windmill: 1, poster: 1, glide: 1, cradle: 1, btl: 1, spin360: 1, spinmill: 1, posthawk: 1 }, ARM = 0.27;                         // one-handed; how far out to the side that hand is
  function tall(p) { return ((p.hIn || 78) - 10) * PXM; }        // as he is drawn: his hand gets to here stretched right up
  function rightPh(u, hand) { return (((u / 2 + (hand < 0 ? 0.5 : 0)) % 1) + 1) % 1; }
  // which foot he goes up off, and so which hand: whichever comes out right from the step he is on and the floor he has left (his
  // outside hand when it is close). left: the steps still to take, ending with the push off the inside foot
  MP._steps = function (p, D) {
    var m = this, s = m.teams[p.team].s, ph = ((p.phase || 0) % 1 + 1) % 1, want = clamp(D / STEP, 0.35, 2.7), side = p.z * s, pref = Math.abs(side) > 0.7 ? (side > 0 ? 1 : -1) : 1, best = null;
    [1, -1].forEach(function (h) {
      var u = (ph + (h < 0 ? 0.5 : 0)) % 1 * 2, n;
      for (n = 1.76 - u - 2; n < 3.2; n += 2) { if (n < 0.3) continue; var c = Math.abs(n - want) + (h === pref ? 0 : 0.22); if (!best || c < best.c) best = { c: c, hand: h, u: u, left: n }; }
    });
    return best;
  };
  MP._takeoff = function (p) { return p.drive && p.drive.up ? p.drive.up.from : p.canDunk && g(p.a, 'dunk') >= 60 ? 2.35 : 2.05; };   // where a drive turns into a finish (see _drive)
  MP._gath = function (H, dt) {
    var m = this, hx = m.teams[H.team].s * HX, G = H.g94, dd = dHoop(H, hx), sp = hyp(H.vx, H.vz), cos = sp > 0.5 ? (H.vx * (hx - H.x) - H.vz * H.z) / (sp * (dd || 1)) : 0, D = dd - m._takeoff(H), fr = m.teams[H.team].s * (hx - H.x);
    if (!G) {
      if (!(D < G_IN && D > 0.5 && sp > 3.6 && cos > (H.isMe && !m.autoMe ? 0.9 : 0.78) && fr > 0.5) || !(H.pose === 'drive' || H.pose === 'drivef' || H.pose === 'dribrun') || !m._atRim(H, dd, true)) return;
      var S = m._steps(H, D); G = H.g94 = { u: S.u, left: S.left, n: S.left, hand: S.hand, slow: 0, lat: 0 };
      if (m._pickEuro) m._pickEuro(H, G, dd);
    }
    G.slow = sp < 2.2 || cos < 0.35 ? G.slow + dt : 0;
    if (G.slow > 0.1 || D > 3.6) { m._ungath(H); return; }
    var ds = sp * dt, du = Math.min(G.left, ds / 0.85, D > 0.02 ? G.left * ds / D : G.left); G.u += du; G.left -= du; G.t = m.time;
    if (G.euro) {   // one step at him to sell it, a long one away with the ball swung across out of reach
      var k = 1 - G.left / G.n, w = k < 0.4 ? -0.7 : 1.5, tl = hyp(H.tx - H.x, H.tz - H.z) || 1;
      setT(H, H.x + (H.tx - H.x) / tl * 2 + G.euro[0] * w, clamp(H.z + (H.tz - H.z) / tl * 2 + G.euro[1] * w, -6.8, 6.8), 'sprint'); G.lat = w > 0 ? 1 : -0.5;
    }
  };
  // he put it back on the floor (cut off, steered away): the legs carry on from the step he is on
  MP._ungath = function (p) { if (p.g94) { p.phase = rightPh(p.g94.u, p.g94.hand); p.g94 = null; } };
  MP._pickEuro = function (H, G, dd) {
    var m = this; if (H.isMe && !m.autoMe) return;
    var F = m._finRead(H), sk = clamp((g(H.a, 'layup') - 55) / 40, 0, 1);
    if (!F.d || F.dist > 2.9 || F.dist < 0.9 || !(F.where === 'front' || F.where === 'rim') || G.n < 1.3) return;
    if (m.R() < (0.48 + 0.15 * sk) * tm(H, 'euro', 0.2, 2.2)) G.euro = F.away;
  };
  var c94D = MP._drive;
  MP._drive = function (T, D, H, dt) {
    c94D.call(this, T, D, H, dt);
    if (this.ball.holder === H && H.drive && !H.act && this.phase === 'live') this._gath(H, dt);
  };
  var c94UD = MP._userDrive;
  MP._userDrive = function (T, D, H, dt) {
    var r = c94UD.call(this, T, D, H, dt);
    if (this.ball.holder === H && H.drive && !H.act && this.phase === 'live') this._gath(H, dt);
    return r;
  };
  var c94Pick = MP._pickFin;
  MP._pickFin = function (p, kind, user) {
    var r = c94Pick.call(this, p, kind, user), G = p.g94;
    if (kind === 'layup' && G && this.time - G.t < 0.1) {
      if (G.euro) { r.fin = 'euro'; r.away = r.away || G.euro; } else if (r.fin === 'euro') r.fin = 'scoop';   // his two steps are already taken
    }
    return r;
  };
  var c94Shoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this, G = p.g94 && m.time - p.g94.t < 0.1 ? p.g94 : null, v = [p.vx, p.vz], sp = hyp(v[0], v[1]), r = c94Shoot.call(m, p, e, kind), A = p.act;
    p.g94 = null;
    if (!A || A.type !== 'shot') return r;
    if (A.kind === 'jumper') { if (G) p.phase = rightPh(G.u, G.hand); return r; }
    var T = m.teams[p.team], hx = T.s * HX, dd = dHoop(p, hx), dunk = A.kind === 'dunk', V = A.v94 = { st: 0, r: 0, fin: A.fin || A.kind, dunk: dunk };
    var old = A.relT || (dunk ? 0.36 : 0.4), euro = A.pre > 0; A.pre = 0; A.relT = A.gT = null; A.pose0 = null;
    p.vx = v[0]; p.vz = v[1];
    var f = unit2(hx - p.x, -p.z), cos = sp > 0.5 ? (v[0] * f[0] + v[1] * f[1]) / sp : 0;
    V.R = V.fin === 'dunkrev' ? 0.5 : dunk ? FR_DUNK : FR[V.fin] || FR.layup;
    var from = dunk ? m._goUpFrom(p, A, V, dd) : V.R + clamp(sp, 3, 6) * 0.3, D = dd - from;                 // where he goes up from, and the floor he still has to cover
    if (G) { V.hand = G.hand; V.u = G.u; V.left = V.n = G.left; V.D = Math.max(D, G.left * 0.9); }
    else if ((sp > 2.4 && cos > 0.2 && dd > 1.3) || dd > (dunk ? 1.5 : 2.1) || euro || T.s * (p.x - hx) > 0.3) {
      var S = m._steps(p, euro ? Math.max(D, 2.1) : D); V.hand = S.hand; V.u = S.u; V.left = V.n = S.left; V.D = Math.max(D, S.left * (euro ? 0.8 : 0.45));
      if (euro) V.euro = A.away;
    } else { V.two = true; V.left = 0; V.hand = p.z * T.s >= 0 ? 1 : -1; V.gT = dunk ? 0.17 : 0.15; }
    if (dunk && (V.fin === 'dunk2' || V.fin === 'dunkweak') && V.left < 0.5 && sp < 3.4 && dd < 1.6) { V.two = true; V.gT = V.gT || 0.12; }
    if (A.away && !dunk) {   // carried on the side away from the man
      var rt = -f[1] * A.away[0] + f[0] * A.away[1]; if (V.two && Math.abs(rt) > 0.3) V.hand = rt > 0 ? 1 : -1;
    }
    V.v = Math.max(sp, 3.9); V.air = dunk ? clamp((from - V.R) / Math.max(sp, 4.5), 0.33, 0.62) : 0.31; m._finTime(p, A, V, dd);
    var cd = e && e.cd, dT = A.relT - old;                                                   // his man goes up when he does
    if (cd && cd.act && cd.act.type === 'contest' && cd.act.t === 0) { cd.act.jumpAt = Math.max(0.02, cd.act.jumpAt + dT); cd.act.T = Math.max(0.45, cd.act.T + dT); }
    return r;
  };
  // when he will leave the floor and when it will leave his hand (the meter runs on it)
  MP._finTime = function (p, A, V, dd) {
    if (V.two) A.gT = V.gT;
    else A.gT = A.t + V.D / Math.max(3.4, hyp(p.vx, p.vz), V.v * 0.9);
    A.relT = A.gT + V.air;
    if (A.user && A.relT < 0.4) A.relT = 0.4;                                                 // your meter is never quicker than it was
  };
  // up: how high for this finish, and the time and speed that gets him there
  MP._finJump = function (p, A, V) {
    var m = this, T = m.teams[p.team], hx = T.s * HX, dd = dHoop(p, hx), sp = hyp(p.vx, p.vz), h = tall(p), at, need;
    V.st = 1; V.tJ = A.t; A.jumped = true;
    var ex = (p.x - hx) / (dd || 1), ez = p.z / (dd || 1);
    if (V.fin === 'revlay') at = [hx - T.s * 0.1, -(Math.sign(p.z) || (V.hand > 0 ? 1 : -1)) * T.s * T.s * 0.55];   // under the rim and out the other side
    else {   // to his side of the rim, not through the middle of it
      var off = V.dunk ? 0 : V.hand * T.s * 0.22; at = [hx + ex * V.R, ez * V.R + off * Math.abs(ex)];
      if (V.dunk && ONE[V.fin]) { at[0] -= ez * V.hand * ARM; at[1] += ex * V.hand * ARM; }     // a one-hander has that hand over the rim, not his head
      if (T.s * (at[0] - hx) > 0.1) at[0] = hx + T.s * 0.1;
    }
    need = hyp(at[0] - p.x, at[1] - p.z);
    V.air = V.two ? (V.dunk ? 0.34 : 0.3) : clamp(need / Math.max(sp, 2.5), V.dunk ? Math.min(AIR[V.fin] || 0.32, Math.max(0.32, need / 3.2)) : 0.29, V.dunk ? clamp(0.44 + (need - 2) * 0.11, 0.44, 0.64) : 0.4);   // v113 the further out he goes up, the longer he is up there
    if (A.user) V.air = Math.max(V.air, 0.4 - A.t);
    var k = T.s * (p.x - hx) > 0.15 ? 1 : Math.min(1, (sp * 1.12 + 1.1) * V.air / (need || 1));                              // he can only float as far as he was going
    V.vx = (at[0] - p.x) * k / V.air; V.vz = (at[1] - p.z) * k / V.air; V.toX = at[0];
    var ath = clamp((g(p.a, 'dunk') - 60) / 38, 0, 1);
    V.hang = RIM + 0.01 - h;
    V.top = V.dunk ? Math.max(0.72, RIM + (V.fin === 'dunkweak' ? 0.03 : 0.1 + 0.07 * ath + (AIR[V.fin] ? 0.1 : 0)) - h) : clamp(0.44 + 0.14 * ath - (h - 1.98) * 0.35, 0.34, 0.6) * (V.two ? 0.85 : 1);
    var up = V.air / (V.dunk ? 0.94 : 0.9); V.gv = 2 * V.top / (up * up); p.vy = V.gv * up; A.relT = A.t + V.air;
  };
  var c94Act = MP._act;
  MP._act = function (p, dt) {
    var m = this, A = p.act, V = A && A.type === 'shot' ? A.v94 : null;
    if (!V) {
      c94Act.call(m, p, dt);
      if (A && A.hook && A.jumped && !A.v94h && p.act === A) { A.v94h = true; p.vy = 4.1; }    // a hook goes up off the shoulder, not over the rim
      return;
    }
    A.t += dt;
    var T = m.teams[p.team], hx = T.s * HX, dd = dHoop(p, hx), sp = hyp(p.vx, p.vz);
    if (V.st === 0) {
      // a defender square in his way while he's still on the floor: he doesn't run through him. It goes up from there, or he pulls up
      if (!V.two && !A.stuck && sp > 0.5) {
        var ux = p.vx / sp, uz = p.vz / sp;
        m._opp(p).p.forEach(function (d) {
          var rx = d.x - p.x, rz = d.z - p.z, fw = rx * ux + rz * uz, lat = rx * uz - rz * ux;
          if (!A.stuck && V.left > 0.3 && fw > 0 && fw < 0.75 && Math.abs(lat) < 0.45 && d.stun <= 0 && !(d.act && d.act.type === 'ankle')) {
            A.stuck = true; p.vx *= 0.4; p.vz *= 0.4;
            m._ev('bump', { who: p.name, by: d.name, me: p.isMe && !m.autoMe, front: true });
          }
        });
        if (A.stuck && dd > (V.dunk ? 1.6 : 2.1)) {
          A.v94 = null; A.kind = 'jumper'; A.pose = 'shoot'; A.far = A.near = false; A.fin = null; A.pose0 = null; A.pdir = null; A.relT = A.gT = null; A.t = 0; A.three = false; A.bMax = null;
          p.src = 'pullup'; A.c0 = m._shotEV(p, 0).cs; setT(p, p.x, p.z, 'walk'); if (A.user) m._ev('meter', { kind: 'jumper' });
          return;
        }
        if (A.stuck) { V.two = true; V.gT = A.t + 0.08; A.gT = V.gT; A.relT = A.gT + V.air; }
      }
      if (V.two) { if (A.t >= V.gT) m._finJump(p, A, V); }
      else {
        var b = T.s * (p.x - hx), ds = sp * dt, du = V.D > 0.02 ? V.left * ds / V.D : V.left; V.D -= ds; V.u += du; V.left -= du;
        if (b > 0.15 && A.t < 0.95) { V.D = Math.max(V.D, 0.5); V.left = Math.max(V.left, 0.4); }    // behind the backboard: he comes round to the front first
        if (V.left <= 0.02 || V.D <= 0.02 || A.t > 1.1) m._finJump(p, A, V); else m._finTime(p, A, V, dd);
      }
    }
    if (V.st === 1) {
      V.r = clamp((A.t - V.tJ) / V.air, 0, 1);
      var hold = A.user && A.held, late = A.t >= A.relT + (hold ? 0.32 : 0);
      if (!A.rel && ((A.relNow && V.r > 0.3) || (A.t >= A.relT && !hold) || late)) {
        if (A.user && A.timing == null) { A.timing = hold ? 0.35 : 0.6; A.plain = !hold; }
        V.r1 = V.r; m._releaseShot(p); m._finOut(p, A, V);
      }
    }
    if (A.rel) {
      V.tR = (V.tR || 0) + dt;
      if (V.st === 3) {
        V.th += dt; V.sw = Math.cos(V.th * 6.2) * V.sw0 * Math.exp(-V.th * 1.6);
        if (V.th > V.hT) { V.st = 2; V.yR = p.y; p.vy = -0.4; V.gv = 14; V.vx = -T.s * 0.35; V.vz = p.vz * 0.2; }
      } else if (V.st === 2) V.r = V.yR > 0.02 ? clamp(1 - p.y / V.yR, 0, 1) : 1;
      if (V.st === 2 && p.y <= 0) { V.st = 4; V.tL = 0; V.r = 0; }
      if (V.st === 4) { V.tL += dt; V.r = clamp(V.tL / 0.2, 0, 1); if (V.tL > 0.2) { p.act = null; p.fq = null; } }
    }
    A.frame = V.st === 0 ? 0 : V.st === 1 ? (V.r < 0.5 ? 1 : 2) : 3; if (A.fin === 'euro') A.frame += 2;
  };
  // it has left his hand
  MP._finOut = function (p, A, V) {
    var m = this, T = m.teams[p.team], hx = T.s * HX, b = m.ball, S = b.shot, h = tall(p), up = clamp(V.r1, 0.3, 1);
    V.st = 2; V.yR = Math.max(p.y, 0.05); V.r = 0;
    if (V.dunk) {
      var on = S && S.make && HANG[V.fin] && dHoop(p, hx) < 0.95 && !(p.hit && p.hit.fall);   // v126 knocked out of the air: he never gets to hang on it
      if (S) { b.y = S.ay = p.y + h + 0.13; var rx = hx - p.x, rl = hyp(rx, p.z) || 1; b.x = S.ax = p.x + rx / rl * Math.min(0.3, rl); b.z = S.az = p.z - p.z / rl * Math.min(0.3, rl); S.T = 0.13; S.apex = 0; }
      if (on) {   // he hangs on it for a moment: carried under the rim by the speed he came in with, and back
        V.st = 3; V.th = 0; V.hT = HANG[V.fin] * (0.8 + 0.45 * m.R()); V.sw0 = clamp(0.35 + hyp(p.vx, p.vz) * 0.12, 0.4, 0.95); V.sw = V.sw0;
        var ql = dHoop(p, hx) || 1; V.hx = hx + (p.x - hx) / ql * 0.42; V.hz = p.z / ql * 0.42; if (ONE[V.fin]) { V.hx -= p.z / ql * V.hand * ARM; V.hz += (p.x - hx) / ql * V.hand * ARM; } if (T.s * (V.hx - hx) > 0.05) V.hx = hx + T.s * 0.05;
        m._ev('hang', { team: p.team, T: V.hT, who: p.name });
      } else { V.vx *= 0.35; V.vz *= 0.35; V.gv = 15; }
      return;
    }
    V.gv = Math.max(V.gv, 9);
    if (!S) return;
    // where the ball really is: at the end of his arm
    var F = { layup: [0.22, 0.14], euro: [0.22, 0.14], scoop: [0.46, -0.06], revlay: [-0.12, 0.14], hook: [0.05, 0.14] }[V.fin] || [0.22, 0.14], sd = V.hand * ARM;
    b.x = S.ax = p.x + p.fx * F[0] - p.fz * sd; b.z = S.az = p.z + p.fz * F[0] + p.fx * sd; b.y = S.ay = p.y + lerp(h * 0.72, h + F[1], (up - 0.3) / 0.7);
    // off the glass from the side, over the front of the rim from straight on
    var ax = T.s * (hx - b.x), az = Math.abs(b.z), ang = Math.atan2(az, Math.max(0.05, ax + 0.3)), glass = V.fin === 'revlay' || (ang > 0.3 && m.R() < 0.85) || (ang > 0.12 && m.R() < 0.35);
    if (ax < -0.25) glass = V.fin === 'revlay';
    S.ez = S.make ? 0 : (m.R() - 0.5) * 0.4; S.ex = S.make ? hx - T.s * 0.05 : hx - T.s * 0.25; S.apex = Math.max(RIM + 0.34, S.ay + 0.25);
    if (glass) { S.glass = { x: hx + T.s * 0.27, y: RIM + 0.42, z: (Math.sign(b.z) || 1) * clamp(az * 0.35, 0.06, 0.22) }; S.T = 0.52; } else S.T = 0.46 + 0.05 * Math.min(1, dHoop(p, hx));
  };
  var c94Ball = MP._ballTick;
  MP._ballTick = function (dt) {
    var m = this, b = m.ball, S = b.st === 'shot' ? b.shot : null; c94Ball.call(m, dt);
    if (!S || S.ez == null) return;
    if (b.shot !== S) { if (b.st === 'loose' && !S.make && !S.blk) b.z = S.ez; return; }
    var k = clamp(S.t / S.T, 0, 1), W = S.glass, u;
    if (W) {   // up onto the glass, and down off it
      if (k < 0.58) { u = k / 0.58; b.x = lerp(S.ax, W.x, u); b.z = lerp(S.az, W.z, u); b.y = lerp(S.ay, W.y, u) + 4 * u * (1 - u) * 0.12; }
      else { u = (k - 0.58) / 0.42; b.x = lerp(W.x, S.ex, u); b.z = lerp(W.z, S.ez, u); b.y = W.y + 0.05 * u - (W.y + 0.05 - RIM - 0.1) * u * u; }
    } else { b.x = lerp(S.ax, S.ex, k); b.z = lerp(S.az, S.ez, k); b.y = lerp(S.ay, RIM + 0.1, k) + 4 * k * (1 - k) * Math.max(0, S.apex - (S.ay + RIM + 0.1) / 2); }
  };
  // the way he moves: his own speed all the way. On the floor he runs at the rim and bends his line; in the air nothing pushes him
  var c94Move = MP._move;
  MP._move = function (p, dt) {
    var m = this, A = p.act, V = A && A.type === 'shot' ? A.v94 : null;
    if (!V) return c94Move.call(m, p, dt);
    var T = m.teams[p.team], hx = T.s * HX, sp = hyp(p.vx, p.vz), want, a;
    if (V.st === 0) {
      if (V.two) { var kq = Math.exp(-dt * 7); p.vx *= kq; p.vz *= kq; }
      else {
        var gx = hx - T.s * 0.35, gz = V.dunk ? 0 : V.hand * T.s * 0.35, d = unit2(gx - p.x, gz - p.z);
        if (V.euro) { var kk = 1 - V.left / V.n, w = kk < 0.42 ? -0.45 : 0.95; d = unit2(d[0] + V.euro[0] * w, d[1] + V.euro[1] * w); }
        want = A.stuck ? sp : Math.min(p.top, Math.max(V.v, 3.9)); var dv = [d[0] * want - p.vx, d[1] * want - p.vz], dl = hyp(dv[0], dv[1]), lim = p.accel * (V.euro ? 3 : 1.7) * dt;
        if (dl > lim) { dv[0] *= lim / dl; dv[1] *= lim / dl; } p.vx += dv[0]; p.vz += dv[1];
      }
    } else if (V.st === 1) {
      if (!A.rel && V.toX != null && T.s * (p.x - hx) > 0.15) V.vx = clamp((V.toX - p.x) / Math.max(dt, A.relT - A.t), -5, 5);   // v122 up from under the board with a body in his way: he still gets round to the front of it
      p.vx = V.vx; p.vz = V.vz;
    }
    else if (V.st === 2) { var ka = Math.exp(-dt * 1.6); V.vx *= ka; V.vz *= ka; p.vx = V.vx; p.vz = V.vz; }
    else if (V.st === 3) { p.vx = (V.hx - p.x) * 14; p.vz = (V.hz - p.z) * 14; }
    else { var kl = Math.exp(-dt * 7); p.vx *= kl; p.vz *= kl; }
    p.x += p.vx * dt; p.z += p.vz * dt;
    var b = T.s * (p.x - hx), mx = Math.max(0.15, A.bMax || 0); A.bMax = Math.max(0.15, Math.min(mx, b));
    if (b > mx) { p.x = hx + T.s * mx; if (p.vx * T.s > 0) p.vx = V.vx = 0; }
    p.x = clamp(p.x, -BASE + 0.25, BASE - 0.25); p.z = clamp(p.z, -SIDE + 0.25, SIDE - 0.25);
    if (V.st === 3) { p.vy = 0; p.y += (V.hang - p.y) * (1 - Math.exp(-dt * 16)); }
    else if (V.st === 1 || V.st === 2) { p.vy -= V.gv * dt; p.y = Math.max(0, p.y + p.vy * dt); if (p.y <= 0) p.vy = 0; }
    else { p.y = 0; p.vy = 0; }
    // he faces the way he is going; a reverse turns his back to the rim on the way up; hanging, he looks at it
    var fx = p.vx, fz = p.vz, tr = 9; sp = hyp(fx, fz);
    if (V.st >= 1 && V.dunk) { fx = hx - p.x; fz = -p.z; if (V.fin === 'dunkrev' && V.st < 4) { fx = -fx; fz = -fz; tr = 14; } if (SPIN[V.fin] && V.st === 1) { m._spin(p, V, fx, fz); fx = p.fx; fz = p.fz; } }
    else if (V.two || sp < 0.8) { fx = V.st >= 2 ? p.fx : hx - p.x; fz = V.st >= 2 ? p.fz : -p.z; }
    a = Math.atan2(p.fz, p.fx); var da = Math.atan2(fz, fx) - a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    a += clamp(da, -tr * dt, tr * dt); p.fx = Math.cos(a); p.fz = Math.sin(a);
    if (V.st < 2) setT(p, p.x, p.z, 'walk'); p.going = false;   // (once it is gone he may already have been told where to go next)
    p.hist.push(p.x, p.z); if (p.hist.length > HISTN) p.hist.splice(0, 2);
  };
  // a whistle or a made basket doesn't pull him out of the air: he hangs, comes down and lands, then goes where he is told
  function airborne(m) { return m.all.filter(function (p) { var A = p.act; return A && A.v94 && A.rel && A.v94.st >= 1 && (p.y > 0 || A.v94.st === 4); }).map(function (p) { return [p, p.act]; }); }
  ['_stopAll', '_inbound'].forEach(function (k) {
    var f = MP[k];
    MP[k] = function () { var up = airborne(this), r = f.apply(this, arguments); if (this.phase !== 'final' && this.phase !== 'break') up.forEach(function (u) { if (!u[0].act && this.ball.holder !== u[0]) u[0].act = u[1]; }, this); return r; };
  });
  // how far a direction is toward his own right, -1..1
  MP._sideOf = function (p, d) { return clamp((p.fx * d[1] - p.fz * d[0]) * 1.4, -1, 1); };
  // the moment he is in, for whoever draws him
  var c94Anim = MP._anim;
  MP._anim = function (p, dt) {
    var m = this, G = p.g94, A = p.act, V = A && A.type === 'shot' ? A.v94 : null;
    if (G && (m.ball.holder !== p || A || m.phase !== 'live' || !p.drive || m.time - G.t > 0.05)) { m._ungath(p); G = null; }
    if (G && G.pose) p.pose = G.pose;
    c94Anim.call(m, p, dt);
    p.fq = null;
    if (G) { G.pose = p.pose; p.pose = 'layup'; p.frame = 0; p.pdir = null; p.fq = { k: G.euro ? 'euro' : 'layup', st: 0, ph: rightPh(G.u, G.hand), s: 0.85 * (1 - G.left / G.n), r: 0, hand: G.hand, two: 0, lean: G.euro ? G.lat * m._sideOf(p, G.euro) : p.lean || 0 }; G.s = p.fq.s; }
    else if (V) {
      var n = V.n || 1, s = V.two ? 1 : 1 - V.left / n; if (V.s0 == null) V.s0 = V.two ? 1 : p.gs || 0;
      p.fq = { k: V.fin, st: V.st, ph: V.st === 0 && !V.two ? rightPh(V.u, V.hand) : 0, s: lerp(V.s0, 1, s), r: V.st === 0 ? clamp(A.t / (V.gT || 1), 0, 1) : V.st === 3 ? V.sw : V.r, hand: V.hand, two: V.two ? 1 : 0, lean: V.st > 0 ? 0 : V.euro ? (s < 0.42 ? -0.5 : 1) * m._sideOf(p, V.euro) : (p.lean || 0) * 0.6 };
    } else if (A && A.type === 'shot' && A.hook && A.kind === 'jumper') {
      var j = A.jumped, q = j ? (A.t - (A.gT || 0.24)) / ((A.relT || 0.52) - (A.gT || 0.24)) : A.t / (A.gT || 0.24), R = A.rel ? (A.t - (A.relT || 0.52)) / 0.4 : 0;
      p.fq = { k: 'hook', st: !j ? 0 : A.rel ? (p.y <= 0 && R > 0.5 ? 4 : 2) : 1, ph: 0, s: 1, r: clamp(A.rel ? (p.y <= 0 && R > 0.5 ? (R - 0.5) * 2 : R) : q, 0, 1), hand: p.hookH || (p.hookH = p.z * m.teams[p.team].s >= 0 ? 1 : -1), two: 1, lean: 0 };
    } else p.hookH = 0;
    p.gs = p.fq && p.fq.st === 0 ? p.fq.s : 0;
  };

  // ------------------------------------------------------------------ v113 (Shine): THE PASS AND DUNK RATINGS YOU CAN SEE
  // "pass rating effects how fast the pass is too, dunk rating effects how far the player can dunk from ... add more for
  // flashy dunks, tomahawks, 360s windmills, and posters". Rules for everybody, from ratings, speed and tendencies only.
  //   1. _zip: how hard he throws it. A 69 Pass is the old speed; a 45 floats it at three quarters of that and a 99 throws it
  //      a third harder, on a line. The slower it goes, the further a defender can come into the lane (_passTo), and the more
  //      ground the closeout makes up (_roomAt)
  //   2. _dunkFrom: how far from the rim he can go up and still dunk it, at a run. A 60 needs to be right there, an 80 goes from
  //      about 3 m, a 99 from the free throw line. Standing still nobody flies
  //   3. the computer looks for it: a clear lane from his spot, or one man at the rim he thinks he can go over (_launch)
  //   4. what he does up there (_show): room, the Dunk rating, the flashy tendency, and the moment
  var AIR = { windmill: 0.4, clutch: 0.42, cradle: 0.44, spin360: 0.48, spinmill: 0.5, btl: 0.5 };   // how long each one takes up there
  var SPIN = { spin360: 1, spinmill: 1 }, HARD = { dunkrev: 0.03, windmill: 0.03, clutch: 0.03, cradle: 0.045, spin360: 0.06, spinmill: 0.08, btl: 0.09, glide: 0.02 };
  Object.assign(NF, { toma2: 4, clutch: 4, glide: 4, cradle: 4, btl: 4, spin360: 4, spinmill: 4, poster2: 4, posthawk: 4 });
  Object.assign(BALL_IN_SPRITE, { toma2: 1, clutch: 1, glide: 1, cradle: 1, btl: 1, spin360: 1, spinmill: 1, poster2: 1, posthawk: 1 });
  MP._zip = function (p) { return p ? clamp(1 + (g(p.a, 'pass') - 69) * 0.0115, 0.72, 1.33) : 1; };
  MP._dunkFrom = function (p, sp) {
    var r = FR_DUNK + 1.45 + 2.35 * Math.pow(clamp((g(p.a, 'dunk') - 55) / 44, 0, 1), 1.4);
    return sp == null ? r : lerp(Math.min(r, FR_DUNK + 0.95), r, clamp((sp - 2.4) / 2.8, 0, 1));
  };
  // what is between him and the rim: null nothing, a defender standing at the rim, or false (somebody in the way further out)
  MP._flightPath = function (p) {
    var m = this, hx = m.teams[p.team].s * HX, dh = dHoop(p, hx) || 1, ux = (hx - p.x) / dh, uz = -p.z / dh, on = null, no = false;
    m._opp(p).p.forEach(function (d) {
      if (d.stun > 0 || (d.act && d.act.type === 'ankle')) return;
      var rx = d.x + clamp(d.vx, -4, 4) * 0.25 - p.x, rz = d.z + clamp(d.vz, -4, 4) * 0.25 - p.z, fw = rx * ux + rz * uz, lat = Math.abs(rx * uz - rz * ux);
      if (fw < 0.35 || fw > dh + 0.5 || lat > 0.62) return;
      if (dHoop(d, hx) < 1.9 && !on) on = d; else no = true;
    });
    return no ? false : on;
  };
  // can he go up from out there (within more metres of it): going at the rim with a dunk in range and nobody in the way short of it
  MP._canLaunch = function (p, dd, more) {
    return p.canDunk && dd < this._dunkFrom(p, hyp(p.vx, p.vz)) + more && this._flightPath(p) !== false;
  };
  // where this dunk goes up from
  MP._goUpFrom = function (p, A, V, dd) {
    var m = this, up = p.upNow, sp = hyp(p.vx, p.vz), far = m._dunkFrom(p, Math.max(sp, 3));
    if (up && up.from) return Math.max(V.R + 0.9, Math.min(up.from, far));
    return A.user ? far : Math.min(far, Math.max(V.R + clamp(sp, 3, 6) * 0.33, far * (0.72 + 0.2 * m.R())));
  };
  // on the way in: does he go up from out here? Asked once a drive, when he is a couple of steps from as far as he can go
  MP._launch = function (H) {
    var m = this, dr = H.drive, hx = m.teams[H.team].s * HX, dh = dHoop(H, hx), dk = g(H.a, 'dunk'), sp = hyp(H.vx, H.vz), T = m.teams[H.team];
    if (!H.canDunk || dk < 70 || (H.isMe && !m.autoMe) || H.act || (dr.mode && dr.mode !== 'full')) return;
    var on = null;
    if (dr.up) {
      on = m._flightPath(H); var reach = m._dunkFrom(H, sp), now = dh <= dr.up.from + 0.3, shut = on === false || (on && on !== dr.up.on);
      if (shut && dh <= reach + 0.2 && m._atRim(H, dh, true)) { now = true; if (on && m.R() < m._posterOdds(H, on, true)) dr.up.on = on; dr.up.from = Math.min(reach, Math.max(dr.up.from, dh - 0.2)); }   // somebody is coming over and he is already in range: he goes now
      else if (shut || sp < 2.8 || (!dr.up.on && dh > dr.up.from + 0.8 && !m._atRim(H, dh, true))) { dr.up = null; dr.asked = (dr.asks = (dr.asks || 0) + 1) > 1; return; }   // it closed on him: he plays on (and may look once more)
      if (now) {
        H.upNow = dr.up; H.drive = null; H.src = 'drive'; m._shoot(H, m._shotEV(H, 0, 'dunk'), 'dunk'); H.upNow = null;
      }
      return;
    }
    if (dr.asked || dr.t < 0.25 || sp < 3.8 || T.s * (hx - H.x) < 0.9) return;
    var far = m._dunkFrom(H, sp); if (dh > far + 1.9 || dh < 2.7) return;
    if (!m._atRim(H, dh, true, far + 2) || (on = m._flightPath(H)) === false) return;
    dr.asked = true;
    if (on) {   // somebody waiting for him: only if he fancies it
      if (dk < 76 || m.R() > m._posterOdds(H, on, true) * 0.9) return;
      dr.up = { from: Math.min(far, 2.5 + 0.9 * m.R()), on: on }; return;
    }
    if (m._guardDunk(H, (dk - 40) / 60 + 0.15 + 0.22 * tk(H, 'dunk')) > m.R()) dr.up = { from: Math.max(2.35, far * (0.76 + 0.24 * m.R() * tm(H, 'flashy', 0.6, 1.2))), on: null };
    else dr.lay = true;
    if (dr.up) dr.up.from = Math.min(dr.up.from, far);
  };
  var c113D = MP._drive;
  MP._drive = function (T, D, H, dt) {
    if (H.drive && !H.act && this.ball.holder === H && this.phase === 'live') { this._launch(H); if (!H.drive || H.act) return; }
    c113D.call(this, T, D, H, dt);
  };
  var c113Shoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this, up = p.upNow, r = c113Shoot.call(m, p, e, kind), A = p.act, d = A && A.type === 'shot' && A.posterOn;
    if (d && !d.act && !(d.stun > 0) && !(d.isMe && !m.autoMe) && A.relT) d.act = { type: 'contest', pose: 'reach', t: 0, T: A.relT + 0.35, frame: 0, jumpAt: Math.max(0.05, A.relT - 0.3) };   // he goes up with him
    p.upNow = null; void up; return r;
  };
  // the dunk itself
  function pickW(m, W) { var t = 0, k, q; for (k in W) t += W[k]; q = m.R() * t; for (k in W) { q -= W[k]; if (q <= 0) return k; } return 'dunk'; }
  MP._show = function (p, F) {
    var m = this, dk = g(p.a, 'dunk'), hx = m.teams[p.team].s * HX, sp = hyp(p.vx, p.vz), dd = dHoop(p, hx), far = p.upNow && p.upNow.from ? p.upNow.from : Math.min(dd, m._dunkFrom(p, sp));
    var room = !F.d || F.dist > 2.3 || F.where === 'behind' ? 0.9 : F.where === 'hip' && F.dist > 1.1 ? 0.5 : 0, tight = m.quarter >= 4 && m.clock < 60 && Math.abs(m.score[0] - m.score[1]) <= 6;
    var s = tm(p, 'flashy', 0.3, 1.9) * (!F.d ? 1.7 : room) * (tight ? 0.3 : 1) * (m.allstar ? 4 : 1), fly = sp > 3.4 && far > 2 ? 1 : 0, k = function (at) { return dk < at ? 0 : clamp(0.35 + (dk - at) / 16, 0, 1.1) * s; };
    var W = { dunk: m.allstar ? 0.2 : 1.1, dunk2: (m.allstar ? 0.2 : 0.9) * (p.big ? 1.5 : 0.9), tomahawk: 1.2, toma2: dk >= 76 ? 0.9 : 0.3 };
    W.dunkrev = 0.8 * k(78); W.clutch = 0.8 * k(78); W.windmill = 1.2 * k(80) * (fly || (far > 1.5 ? 0.5 : 0)); W.cradle = 0.9 * k(82) * fly;
    if (fly && far > 2.3) { W.spin360 = 1.1 * k(84); W.spinmill = 0.8 * k(88); W.btl = 0.9 * k(90); }
    if (far > 3.3) W.glide = 1.6 + 2.2 * clamp((far - 3.3) / 0.8, 0, 1);
    return pickW(m, W);
  };
  var c113Pick = MP._pickFin;
  MP._pickFin = function (p, kind, user) {
    var m = this, r = c113Pick.call(m, p, kind, user), dk = g(p.a, 'dunk'), F = r.F, up = p.upNow, on;
    if (kind !== 'dunk' || r.oop) return r;
    if (up && up.on) { r.fin = 'poster'; r.on = up.on; }
    else if (user && !POSTER[r.fin] && dk >= 72 && (on = m._flightPath(p)) && dist(on, p) >= 1.8 && m.R() < m._posterOdds(p, on, true)) { r.fin = 'poster'; r.on = on; }   // you went up from way out with a man waiting at the rim
    if (POSTER[r.fin]) { r.fin = pickW(m, { poster: 1, poster2: p.big || p.str >= 78 ? 1.3 : 0.6, posthawk: dk >= 80 ? 0.6 + clamp((dk - 80) / 15, 0, 1) : 0.2 }); return r; }
    if (dk < 75 || (F && F.d && F.dist < 1.8 && (F.where === 'front' || F.where === 'rim'))) return r;   // no bounce to spare, or a man right there: as it was
    if (F && F.d && F.dist < 1.1 && F.where === 'hip') { r.fin = pickW(m, { dunk: 1, tomahawk: 1, toma2: 0.5 }); return r; }
    r.fin = m._show(p, F || { d: null }); return r;
  };
  var c113EV = MP._shotEV;
  MP._shotEV = function (p, cb, kind) {
    var r = c113EV.call(this, p, cb, kind), A = p.act, V = A && A.type === 'shot' && A.kind === 'dunk' ? A.v94 : null, h;
    if (!V) return r;
    h = (HARD[A.fin] || 0) * (1.3 - clamp((g(p.a, 'dunk') - 75) / 24, 0, 1) * 0.8) - (A.fin === 'windmill' || A.fin === 'dunkrev' ? 0.03 : 0) + 0.03 * Math.max(0, (V.jd || 0) - 2.6);   // showtime costs a little, and so does going up from way out
    r.base -= h; r.p = clamp(r.base * (1 - r.kc * r.c) + r.cb, 0.04, 0.95); r.ev = r.p * 2; return r;
  };
  var c113Jump = MP._finJump;
  MP._finJump = function (p, A, V) {
    V.jd = dHoop(p, this.teams[p.team].s * HX);
    // going too slowly to get there from here: he takes another step (two at most) before he goes up
    if (V.dunk && !V.two && !A.stuck && (V.more || 0) < 2 && A.t < 1.1 && V.jd - V.R > (hyp(p.vx, p.vz) * 1.12 + 1.1) * 0.5 + 0.1) { V.more = (V.more || 0) + 1; V.left = 0.9; V.D = 0.75; V.n += 0.9; this._finTime(p, A, V, V.jd); return; }
    c113Jump.call(this, p, A, V);
    if (V.dunk) this._ev('takeoff', { who: p.name, team: p.team, d: V.jd, fin: V.fin, me: p.isMe && !this.autoMe });
  };
  // once round on the way up, toward the hand that finishes, and square to the rim again to put it down
  MP._spin = function (p, V, fx, fz) {
    var u = clamp((V.r - 0.04) / 0.82, 0, 1), a = Math.atan2(fz, fx) + (V.hand > 0 ? -1 : 1) * 2 * Math.PI * u * u * (3 - 2 * u) * 1; p.fx = Math.cos(a); p.fz = Math.sin(a);
  };

  // ------------------------------------------------------------------ v116 BASKETBALL IQ (Shine: "when players drive to the rim and
  // help defence is rotating they immediately zip it to the guy that got open ... a regular player notices a help defender coming in
  // and is led to pass to the open teammate, being a bit late on the pass, a player with high basketball iq drives in expecting the
  // help and zips it as the defender gets into the perfect position ... iq should also effect how quickly they see and react to a cut")
  // One idea for everybody: things happen, and p.mind (Tools.mind, -1..1) is how soon he sees them.
  //   the help leaves   dr.com: who is coming, since when, and how long until the driver knows (`lag`). A smart driver knew he would
  //                     come. Everybody else keeps driving until he has seen it, and then the ball leaves late or not at all.
  //   the early pass    once he knows and the help is not in front of him yet, he waits for the moment the helper can't get back to
  //                     his man, and throws it hard (`_helpRead`). It is only on if it beats his own finish.
  //   a cut             the passer sees it after his own delay, and leads the man to the rim (`_cutRead`)
  //   without the ball  a smart man cuts behind the defender who left him, and an open one calls for it (_askTick)
  // The other end (who leaves when, who tags, who is caught watching the ball) is in _defense and _tagDump.
  MP._lag = function (p, mid, swing) { return clamp(mid - swing * p.mind - (g(p.a, 'pass') - 70) * 0.001 + (this.R() - 0.5) * 0.16, 0.02, 1.1); };
  // is a help defender on his way to this drive: he has left his man and is closing on the ball
  MP._helpComing = function (H) {
    var m = this, q = m.helpLast; if (!q || m.time - m.helpT > 0.08 || q.team === H.team || q === m._defOf(H) || q.stun > 0) return null;
    var a = m._manOf(q), d = dist(q, H); if (!a || a === H || d > 4.6 || dist(q, a) < 1.3) return null;
    return m._drvRead(H).by === q ? q : null;   // v123 a step his way is not help (it was: a man leaning toward the drive counted)
  };
  MP._noteHelp = function (H, dr, q) { if (!dr.com) { dr.com = { d: q, t: this.time, lag: this._lag(H, 0.3, 0.34) }; } return dr.com; };
  // has he seen the help yet. (your own drives: your eyes, not his)
  MP._sawHelp = function (H, dr, help) {
    var m = this; if (m.street || H.isMe && !m.autoMe) return true;
    var q = dr.com ? null : m._helpComing(H) || help; if (q) m._noteHelp(H, dr, q);
    return !dr.com || m.time >= dr.com.t + dr.com.lag;
  };
  // what the ball is worth in q's hands by the time it gets there, next to what the driver can make of it himself
  MP._passWorth = function (H, q, hx) {
    var m = this, e = m._shotEV(q, 0.3), room = m._roomAt(q, H), dq = dHoop(q, hx), near = dq < 3.4 || q.cutT > 0 && dq < 5.5, v;
    if (near) v = 2 * clamp(0.58 + (Math.max(g(q.a, 'layup'), q.canDunk ? g(q.a, 'dunk') : 0) - 60) * 0.0075, 0.4, 0.9) * (1 - 0.32 * clamp((1.7 - room) / 1.1, 0, 1.2));
    else { v = (e.three ? 3 : 2) * e.base * (1 - 0.6 * clamp((2.1 - room) / 1.4, 0, 1)); if (e.three) v -= clamp((74 - g(q.a, 'three')) * 0.03, 0, 0.45); else v -= 0.15; }   // nobody has to guard a man who can't shoot it
    return { v: v, room: room, near: near };
  };
  // v123 (Shine: "high iq players should pass quicker if someone rotates but they shouldnt be passing if they still have a lane and can easily
  // score with the big rotating, a lot of times there driving and the help defenders moves an inch and hes zipping it to a guy whos not even
  // open yet"). One look at the drive, for every pass out of one, whoever has the ball:
  //   by    the help defender who has really rotated: he has left his man, and he is in the way or will be at the rim before the ball is
  //   easy  nobody gets there in time, or his man is beaten and the lane is still open, or the ones in it can't stop him: he keeps going
  //   v     what going up with it is worth against the men who will be there
  MP._drvRead = function (H) {
    var m = this, R = H.drvR; if (R && R.t === m.time) return R;
    var hx = m.teams[H.team].s * HX, dh = dHoop(H, hx) || 1, ux = (hx - H.x) / dh, uz = -H.z / dh, d0 = m._defOf(H), k = Math.min(1.5, dh * 0.6), fx = hx - ux * k, fz = -uz * k;
    var sp = clamp(hyp(H.vx, H.vz) + 1, 4.5, H.top), tH = Math.max(0, dh - 1.9) / sp, fin = Math.max(g(H.a, 'layup'), H.canDunk ? g(H.a, 'dunk') : 0), c = 0, by = null, bt = 9;
    m._opp(H).p.forEach(function (d) {
      if (d.stun > 0) return;
      var x = d.x + d.vx * 0.1, z = d.z + d.vz * 0.1, seg = segT(x, z, H.x, H.z, fx, fz), G = m._guard(d), at = hyp(x - fx, z - fz);
      if (d === d0) { if (!m._beaten(H, d, hx)) c += 0.75 + 0.25 * Math.max(0, G.pd); else if (dist(d, H) < 1.3) c += 0.3; return; }
      var way = seg.d < 0.85 && seg.t > 0.08, t = Math.max(0, at - 0.75) / (0.85 * d.top) + ((fx - x) * d.vx + (fz - z) * d.vz > 1 ? 0 : 0.18);
      if (!way && t > tH + 0.03) return;                                                  // he won't make it
      c += clamp(0.6 + 0.4 * Math.max(0, G.id) + 0.15 * Math.max(0, G.bk) - clamp(((H.str || 60) - (d.str || 60)) / 160, -0.2, 0.2) - (way ? 0 : 0.1), 0.25, 1.1);
      var a = m._manOf(d); if (a && a !== H && dist(d, a) > 1.8 && (way || dist(d, H) < 3.4) && t < bt) { bt = t; by = d; }
    });
    // (measured over a few thousand drives into help: what they are worth, in the same points as _passWorth, runs from about 0.8 to 1.3)
    var v = 0.38 + 1.8 * clamp(0.6 + (fin - 60) * 0.0075, 0.3, 0.93) * (1 - 0.36 * Math.min(1.5, c)) + 0.08 * tk(H, 'finish') - 0.08 * tk(H, 'share');
    return (H.drvR = { t: m.time, by: by, v: v, c: c, easy: !by || v > 1.1 || dist(by, H) > 1.5 && m._beaten(H, d0, hx) && m._driveLane(H, hx) });
  };
  // is q open, now and when it gets there: a shooter needs room to let it go, a man at the rim needs less
  MP._openTo = function (H, q, hx) {
    var near = 9, dq = dHoop(q, hx), in_ = dq < 3.4; this._opp(H).p.forEach(function (d) { if (!(d.stun > 0)) near = Math.min(near, dist(d, q)); });
    return near > (in_ ? 1.1 : 1.8) && this._roomAt(q, H) > (in_ ? 0.8 : 1.4);
  };
  // may a computer driver give it up to q: somebody has rotated, his own finish isn't there, and q is open and the better shot
  MP._giveOk = function (T, H, q) {
    var m = this, hx = T.s * HX; if (!q || q === H || q.act || q.oob || !m._laneClear(H, q)) return false;
    if (m.street || H.isMe && !m.autoMe) return true;
    var R = m._drvRead(H); return !R.easy && m._openTo(H, q, hx) && m._passWorth(H, q, hx).v > R.v - 0.08 - 0.1 * H.mind;   // (a smart one knows the open man beats backing it out)
  };
  MP._helpRead = function (T, D, H) {
    var m = this, dr = H.drive; if (!dr || m.street || H.act || m.ball.holder !== H || (H.isMe && !m.autoMe) || dr.t < 0.2 || dr.atkHelp || dr.hread) return false;
    if (dr.read === 2) return false;
    var hx = T.s * HX, q = m._helpComing(H); if (!q) return false;
    var C = m._noteHelp(H, dr, q); if (m.time < C.t + C.lag) return false;
    if (dr.read !== 1 && dist(q, H) < 1.5) { dr.read = 2; return false; }   // he looks up and the help is already there: too late for the early one, the ordinary read is next
    dr.read = 1;
    var best = null, bv = 0, hm = m._manOf(q), nz = 0.3 * (1 - H.mind);
    T.p.forEach(function (p) {
      if (dist(H, p) > 13 || !m._giveOk(T, H, p)) return;
      var w = m._passWorth(H, p, hx), v = w.v + (p === hm ? 0.06 : 0); if (v > bv) { bv = v; best = { p: p, w: w }; }
    });
    var close = dist(q, H), dh = dHoop(H, hx);
    if (!best) { if (close < 1.5) dr.read = 2; return false; }   // (v123 the help has really come and the man is open: a smart one does not wait any longer)
    if (dr.own == null) dr.own = (m.R() - 0.5) * nz;
    if (bv < m._drvRead(H).v + dr.own - 0.08 - 0.1 * H.mind) { if (close < 1.5 || dh < 2.8) dr.read = 2; return false; }
    m._hitEarly(H, best.p, 'help', q, best.w.near); if (best.p === hm) m._tagDump(D, hm, q, m._defOf(H));
    return true;
  };
  // the pass that was already on its way in his head: hard, flat, on time
  MP._hitEarly = function (H, to, why, by, near) {
    var m = this; if (m.ball.holder !== H) return; H.drive = null; if (H.ai) m._aiEnd(H);
    if (near) to.dumpT = m.time;
    m._passTo(H, to, 'kick'); var P = m.ball.pass; if (!P) return;
    var k = clamp(0.5 + 0.5 * H.mind + (g(H.a, 'pass') - 70) / 120, 0, 1); P.T = Math.max(0.16, P.T * lerp(1, 0.78, k)); P.apex = Math.min(P.apex, 1.45); P.read = why; to.fed = { t: m.time + P.T, by: H };
    m._ev('read', { why: why, who: H.name, to: to.name, by: by ? by.name : null, team: H.team, me: H.isMe, toMe: to.isMe });
    if (m.time - (m.readFeed || -99) > 25 && m.R() < 0.6) { m.readFeed = m.time;
var you = H.isMe, a = you ? 'You' : H.name, b = to.isMe ? 'you' : to.name;   // short: it is one line on a phone
      m._feed(why === 'cut' ? a + (you ? ' spot ' : ' spots ') + (to.isMe ? 'your' : b + "'s") + ' cut early.' : a + (you ? ' read the help and zip it to ' : ' reads the help and zips it to ') + b + '.', H.team); }
  };
  MP._cutRead = function (T, H) {
    var m = this, off = m.off; if (m.street || !off || off.stage !== 'action' && off.stage !== 'set' || H.act || H.postUp || H.isMe && !m.autoMe || m.ball.holder !== H || H.hold < 0.12) return false;
    var hx = T.s * HX, best = null, bv = 0;
    T.p.forEach(function (p) {
      if (p === H || p.act || !(p.cutT > 0) || p.cutOn == null) return;
      var c = p.cutEye; if (!c || c.by !== H || c.on !== p.cutOn) c = p.cutEye = { by: H, on: p.cutOn, t: Math.max(m.time, p.cutOn), lag: m._lag(H, 0.62, 0.55) };   // he starts looking when he has the ball
      if (m.time < c.t + c.lag || dHoop(p, hx) > 6.2 || !m._laneClear(H, p)) return;
      var w = m._passWorth(H, p, hx); if (w.room > 0.8 && w.v > bv) { bv = w.v; best = p; }
    });
    if (!best || bv < 1.12 - 0.08 * tk(H, 'share')) return false;
    m._hitEarly(H, best, 'cut', null, true); return true;
  };
  // the ball got there on time: the defense is still turning round. An open shooter lets it go off the catch; anybody else, or
  // a shooter with a hand coming at him, goes past the man who is flying at him before he has set his feet
  MP._fedGo = function (T, D, H) {
    var m = this, F = H.fed; if (!F) return false;
    if (m.time - F.t > 1 || H.isMe && !m.autoMe) { H.fed = null; return false; }
    if (H.act || H.drive || H.ai || H.postUp || H.finishNow || H.hold < 0.06) return false;
    H.fed = null; var hx = T.s * HX, dh = dHoop(H, hx), e = m._shotEV(H, 0.3), d0 = m._defOf(H);
    if (dh > 2.6 && e.c < 0.3 && (e.three ? g(H.a, 'three') >= 68 : g(H.a, 'mid') >= 72) && m._jumperOK(H, e, 'jumper')) { H.src = 'catch'; m._shoot(H, e, 'jumper'); return true; }
    if (dh > 2.6 && dh < 9.5 && m._driveLane(H, hx) && (!d0 || dist(d0, H) > 1.6 || m._beaten(H, d0, hx))) { m._startDrive(T, H); return true; }
    return false;
  };
  var c116D = MP._drive;
  MP._drive = function (T, D, H, dt) { if (this._helpRead(T, D, H)) return; return c116D.call(this, T, D, H, dt); };
  var c116H = MP._handler;
  MP._handler = function (T, D, H, dt, forced) { if (!forced && this.phase === 'live' && (H.fed && this._fedGo(T, D, H) || this._cutRead(T, H))) return; return c116H.apply(this, arguments); };
  var c116OB = MP._offBall;
  MP._offBall = function (T, p, dt) {
    var m = this, off = m.off, H = m.ball.holder; c116OB.call(m, T, p, dt);
    if (!(p.cutT > 0)) p.cutOn = null; else if (p.cutOn == null) p.cutOn = m.time;
    if (m.street || !off || !H || H.team !== T.t || H === p || (p.isMe && !m.autoMe) || p.cutT > 0 || p.act || p.post || p.finishNow || m.phase !== 'live' || off.stage !== 'action' || off.screen && off.screen.by === p) return;
    if (!H.drive) return;
    // his man has gone to help: a smart man who is no shooter goes to the rim behind him, a man calling for it steps to where the ball can reach him
    var hx = T.s * HX, q = m._helpComing(H), left = q && m._manOf(q) === p, dh = dHoop(p, hx);
    if (left && !p.big && g(p.a, 'three') < 74 && dh > 3 && dh < 8.5 && m._insideFree(T, p) && m.R() < dt * 3 * clamp(p.mind + 0.25, 0, 1.25)) { p.cutT = 1.1; p.cutOn = m.time; return; }
    if (p.ask) m._askGo(T, p, H);
  };
  // a cut belongs to the trip it was made on
  var c116NP = MP._newPoss;
  MP._newPoss = function () { this.all.forEach(function (p) { p.cutT = 0; p.cutOn = null; }); return c116NP.apply(this, arguments); };
  // your own drives: how early he shows you the man the help is about to leave (the HUD lights him up, and PASS / KICK OUT finds him)
  MP.readMan = function () {
    var m = this, me = m.me; if (!me || m.street || m.ball.holder !== me || m.phase !== 'live') return -1;
    var T = m.teams[me.team], dr = me.drive, hx = T.s * HX, b = -1, bv = 0;
    if (dr) {
      var q = m._helpComing(me); if (q) m._noteHelp(me, dr, q);
      if (dr.com && m.time >= dr.com.t + dr.com.lag && m.time < dr.com.t + 2) { var hm = m._manOf(dr.com.d); if (hm && !hm.act && hm !== me && m._laneClear(me, hm) && m._roomAt(hm, me) > 1) return T.p.indexOf(hm); }
    }
    T.p.forEach(function (p, i) {
      if (p === me || !(p.cutT > 0) || p.cutOn == null || p.act) return;
      var c = p.cutEye; if (!c || c.by !== me || c.on !== p.cutOn) c = p.cutEye = { by: me, on: p.cutOn, t: Math.max(m.time, p.cutOn), lag: m._lag(me, 0.62, 0.55) };
      if (m.time < c.t + c.lag || dHoop(p, hx) > 6.2 || !m._laneClear(me, p)) return;
      var w = m._passWorth(me, p, hx); if (w.room > 0.8 && w.v > Math.max(1, bv)) { bv = w.v; b = i; }
    });
    return b;
  };
  // you hit him while he is coming open: the same pass a smart computer driver throws, and he is ready for it
  var c116Cmd = MP.command;
  MP.command = function (cmd, arg) {
    var m = this, me = m.me, hit = cmd === 'pass' && !m.warm && !m.street && me && m.ball.holder === me && !m.autoMe && m.readMan() === arg, dr = me && me.drive, r = c116Cmd.apply(m, arguments), P = m.ball.pass;
    if (hit && r && P && P.from === me) { P.T = Math.max(0.16, P.T * lerp(0.95, 0.78, clamp(0.5 + 0.5 * me.mind, 0, 1))); P.apex = Math.min(P.apex, 1.45); P.read = dr ? 'help' : 'cut'; P.to.fed = { t: m.time + P.T, by: me };
      if (dHoop(P.to, m.teams[me.team].s * HX) < 3.4 || P.to.cutT > 0) P.to.dumpT = m.time;
      m._ev('read', { why: P.read, who: me.name, to: P.to.name, by: null, team: me.team, me: true, toMe: false }); }
    return r;
  };
  var c116BP = MP.bestPass;
  MP.bestPass = function () { var i = this.warm ? -1 : this.readMan(); return i >= 0 ? i : c116BP.call(this); };

  // ------------------------------------------------------------------ v120 (Shine): OFF THE BALL
  // "players should move around more realistically off ball like a actual basketball team". They had a spot each and stood on it.
  // v123 (Shine: "the off ball movement made the paint even more crowded, when i say off ball movement i really just mean players around the
  // arc move like around the arc a bit to get like an actual passing angle"). Everything here happens on the arc:
  //   fill      the ball has a place on the arc, and the spots around it belong to that place (FILL). When the ball moves, the men out
  //             there shift around the arc in the order they stand in. Nobody runs through or under the basket to get to a spot
  //   a call    he holds his spot. When he wants it he calls for it, and shifts a step or two to where the ball can get to him (`_askTick`, v144)
  //   the drive the man behind the ball fills in behind it, the wing in its way slides down to the corner, a big waiting on that side
  //             steps out along the baseline, and everybody else holds his spot
  //   inside    a post man seals for a moment and gets out if it doesn't come (`_seal`). A cut to the rim needs an empty inside (`_insideFree`)
  //   screens   in a floppy or motion set, a man screens for a shooter off the ball (`mo.pin`). His defender gets caught on it, or fights over
  //             it (Perimeter D, strength, IQ), and the passer finds the shooter as soon as he has seen him (`_offRead`, the IQ rule)
  // Your own player is left alone: he counts as standing where he stands, and nobody fills on top of him. Isos stay cleared out.
  var RING = ['lcorner', 'lwing', 'lslot', 'top', 'rslot', 'rwing', 'rcorner'];
  // where the men around the ball belong, the ones closest to the play first (the ball on the left; the right is the mirror)
  var FILL = { top: ['lwing', 'rwing', 'lcorner', 'rcorner'], lslot: ['rslot', 'lcorner', 'rwing', 'rcorner'], lwing: ['top', 'lcorner', 'rwing', 'rcorner'], lcorner: ['lwing', 'top', 'rwing', 'rcorner'],
    lin: ['lwing', 'top', 'rwing', 'rcorner'] };
  function flip(n) { return n === 'top' ? n : (n.charAt(0) === 'l' ? 'r' : 'l') + n.slice(1); }
  function onRing(n) { return RING.indexOf(n) >= 0 || /deep/.test(n); }
  function ringI(n) { return n === 'ldeep' ? 0.5 : n === 'rdeep' ? 5.5 : RING.indexOf(n); }
  MP._yours = function (p) { return p.isMe && !this.autoMe; };
  // the place on the arc this man is at ('lin' / 'rin': inside it). It takes a real step toward the next one to change it
  MP._ringAt = function (T, p, was) {
    var hx = T.s * HX, b = 'top', bd = 1e9;
    if (dHoop(p, hx) < 4.4) return p.z >= 0 ? 'lin' : 'rin';
    RING.forEach(function (n) { var s = spotXY(T, n), d = hyp(s.x - p.x, s.z - p.z) - (n === was ? 1.1 : 0); if (d < bd) { bd = d; b = n; } });
    return b;
  };
  MP._moOn = function (T) {
    var m = this, off = m.off;
    return !(m.street || m.warm || m.phase !== 'live' || !off || off.team !== T.t || T.p.length < 5 || off.stage !== 'set' && off.stage !== 'action' || m.ball.st === 'shot' || m.ball.st === 'loose');
  };
  // may the motion move him: not the ball, not you, not a man who already has a job
  MP._moFree = function (p) {
    var m = this, off = m.off, M = off.mo, S = off.screen, P = M && M.pin;
    return p !== m.ball.holder && !m._yours(p) && !p.act && !p.post && !p.finishNow && !(p.cutT > 0) && !(S && S.by === p) && !(P && (P.by === p || P.to === p)) && !(m.ball.pass && m.ball.pass.to === p);
  };
  MP._moGo = function (p, spot, wait) { p.next = { s: spot, t: this.time + (wait == null ? 0.12 + 0.3 * this.R() - 0.1 * p.mind : wait) }; };
  function goal(p) { return p.next ? p.next.s : p.spot; }
  // everybody on the arc takes one of the spots that go with where the ball is
  MP._fill = function (T, at) {
    var m = this, off = m.off, M = off.mo, H = m.ball.holder, left = at.charAt(0) !== 'r', L = FILL[left ? at : flip(at)] || FILL.top, taken = [], hx = T.s * HX;
    if (M.low === 'l' && at === 'top') L = ['lwing', 'rwing', 'rcorner', 'lcorner'];   // the big is on the left: the corner man goes right
    var want = left ? L.slice() : L.map(flip), men = [];
    T.p.forEach(function (p) {
      if (p === H) return;
      if (m._yours(p)) { taken.push(m._ringAt(T, p)); taken.push(p.spot); return; }
      var P = M.pin; if (P && P.to === p) { taken.push(P.spot); return; }
      if (P && P.by === p && !P.big) return;
      if (onRing(goal(p)) && !p.post && !(off.screen && off.screen.by === p) && !(p.cutT > 0)) men.push(p);
    });
    // v144 the corner on the side where the big waits is the last one to be filled, and then a step higher up: two men there are in each other's way
    var by = M.low ? M.low + 'corner' : '', far = by && want.indexOf(by) >= 0; if (far) { want.splice(want.indexOf(by), 1); want.push(by); }
    want = want.filter(function (n) { return taken.indexOf(n) < 0; }).slice(0, men.length).map(function (n) { return n === by ? M.low + 'deep' : n; }).sort(function (a, b) { return ringI(b) - ringI(a); });
    men.sort(function (a, b) { return m._bearing(T, a.x, a.z) - m._bearing(T, b.x, b.z); });   // v123 in the order they stand in: nobody passes anybody, nobody goes through the lane
    men.forEach(function (p, i) { if (want[i] && goal(p) !== want[i] && m._moFree(p)) m._moGo(p, want[i]); });
  };
  // the open spot for a man coming back out after a cut: far from the ball, near him
  MP._outTo = function (T, p, at) {
    var m = this, H = m.ball.holder, used = T.p.filter(function (o) { return o !== p; }).map(function (o) { return o === H ? at : m._yours(o) ? m._ringAt(T, o) : goal(o); }), b = null, bc = 1e9;
    RING.forEach(function (n, i) {
      if (used.indexOf(n) >= 0) return;
      var s = spotXY(T, n), c = hyp(s.x - p.x, s.z - p.z) - 0.5 * (H ? hyp(s.x - H.x, s.z - H.z) : 0);
      T.p.forEach(function (o) { if (o === p) return; var q = o === H ? o : spotXY(T, goal(o)); c += 6 * Math.max(0, 3.6 - hyp(q.x - s.x, q.z - s.z)); });
      if (c < bc) { bc = c; b = n; }
    });
    return b;
  };
  // which sets run shooters off screens
  MP._pinSet = function () { var c = this.off.call; return c === 'floppy' || c === 'motion' || c === 'cut'; };
  // he has just passed it to H: now and then he goes and screens for a shooter
  MP._passed = function (T, p, H, at) {
    var m = this; if (!m._moFree(p) || m.shot < 4 || !m._pinSet() || m.R() > 0.06) return;
    m._pin(T, H, at, p);
  };
  // a screen away from the ball. by: a certain man sets it (or whoever is best placed). True if it is on
  MP._pin = function (T, H, at, by) {
    var m = this, M = m.off.mo, hx = T.s * HX; if (M.pin || m.off.screen || m.shot < 6) return false;
    var best = null, bw = 0;
    T.p.forEach(function (s) {
      var v = Math.max(g(s.a, 'three'), g(s.a, 'mid') - 6), n = goal(s); if (s === by || v < 70 || RING.indexOf(n) < 0 || !m._moFree(s) || dist(s, H) < 4) return;
      // where he comes to: a step along the arc toward the ball, if nobody is there
      var i = RING.indexOf(n), h = RING.indexOf(at); if (h < 0) h = H.z >= 0 ? 1 : 5;
      [1, 2].forEach(function (k) {
        var j = i + (h > i ? k : -k), to = RING[j]; if (!to || (h > i ? j >= h : j <= h)) return;
        var q = spotXY(T, to); if (hyp(q.x - H.x, q.z - H.z) < 3.2 || hyp(q.x - s.x, q.z - s.z) < 2.4) return;
        if (T.p.some(function (o) { return o !== s && o !== H && o !== by && hyp(spotXY(T, goal(o)).x - q.x, spotXY(T, goal(o)).z - q.z) < 2.4 && m._moFree(o) === false; })) return;
        T.p.forEach(function (b) {
          if (b === s || b === H || by && b !== by || !m._moFree(b) || dist(b, s) > 8) return;
          if (!b.big && g(b.a, 'three') > v + 4) return;   // the shooter isn't the one who screens
          var w = Math.exp((v - 78) / 9) * (b.big ? 1.6 : 1) * (1.3 - dist(b, s) / 9) * (0.6 + 0.8 * m.R());
          if (w > bw) { bw = w; best = { by: b, to: s, spot: to, big: !onRing(goal(b)), from: n }; }
        });
      });
    });
    if (!best) return false;
    best.t = 0; best.st = 0; M.pin = best; best.by.next = best.to.next = null; if (!best.big) best.by.spot = goal(best.by);
    m._ev('offball', { k: 'screen', who: best.by.name, to: best.to.name, team: T.t }); return true;
  };
  MP._pinEnd = function (T) {
    var m = this, M = m.off.mo, P = M.pin; if (!P) return; M.pin = null;
    P.by.anchor = P.by.scr = false;
    if (P.st > 0) P.to.spot = P.spot; if (!P.big && P.st > 0) m._moGo(P.by, P.from, 0); M.again = m.time + 0.5;   // he fills the spot the shooter came from
  };
  // the men in a screen: where each of them goes this tick. p is the screener or the shooter
  MP._pinTick = function (T, p, P) {
    var m = this, hx = T.s * HX, s = P.to, d = m._defOf(s), q = spotXY(T, P.spot), ux = q.x - s.x, uz = q.z - s.z, l = hyp(ux, uz) || 1;
    if (P.st === 0) {   // he comes over and gets in the way of the man guarding the shooter; the shooter takes his man down a step first
      var X = { x: lerp(d.x, s.x, 0.25) + ux / l * 0.95, z: lerp(d.z, s.z, 0.25) + uz / l * 0.95 };
      if (p === P.by) { setT(p, X.x, X.z, 'run'); p.lookAt = d; if (hyp(p.x - X.x, p.z - X.z) < 0.4) { P.st = 1; P.t = 0; p.vx = p.vz = 0; } }
      else { var h = dHoop(s, hx) || 1, s0 = spotXY(T, P.from); setT(s, s0.x + (hx - s.x) / h * 0.9, s0.z - s.z / h * 0.9, 'jog'); }
      return;
    }
    var b = P.by;
    if (p === b) { p.anchor = p.scr = P.t < 1.15; if (p.scr) { p.vx = p.vz = 0; setT(p, p.x, p.z, 'walk'); p.lookAt = d; } return; }
    // round his shoulder, on the side away from the rim, and up to the spot
    var ox = b.x - hx, oz = b.z, ol = hyp(ox, oz) || 1, wx = b.x + ox / ol * 0.75, wz = b.z + oz / ol * 0.75;
    if (!P.by1 && ((s.x - wx) * ux + (s.z - wz) * uz > 0 || hyp(s.x - wx, s.z - wz) < 0.45)) { P.by1 = true; P.off = m.time; }
    if (P.by1) setT(s, q.x, q.z, 'sprint'); else setT(s, wx, wz, 'sprint');
    s.lookAt = m.ball.holder || s.lookAt;
  };
  // the defender chasing him runs into it, once
  MP._pinHit = function (P) {
    var m = this, d = m._defOf(P.to), b = P.by; if (P.hit || P.st !== 1 || P.t > 1.15 || !d || d.act || dist(d, b) > 1.1) return;
    var k = segT(b.x, b.z, d.x, d.z, P.to.x, P.to.z); if (k.d > 0.75 || k.t < 0.05 || k.t > 0.95) return;
    P.hit = true;
    d.hung = Math.max(d.hung || 0, clamp(0.55 + (b.big ? 0.12 : 0) - (g(d.a, 'perD') - 70) / 150 - 0.12 * d.mind + ((b.str || 60) - (d.str || 60)) * 0.004, 0.12, 0.95));
  };
  // somebody drives: the other four make room and make themselves available
  MP._driveSpace = function (T, H, at) {
    var m = this, hx = T.s * HX, M = m.off.mo, side = Math.abs(H.z) > 1.4 ? (H.z > 0 ? 'l' : 'r') : H.vz < 0 ? 'r' : 'l', o = side === 'l' ? 'r' : 'l', used = T.p.map(function (p) { return p === H ? '' : goal(p); });
    var see = function (p) { return clamp(0.32 - 0.2 * p.mind + 0.15 * m.R(), 0.05, 0.6); };
    var go = function (p, n) { if (!p || used.indexOf(n) >= 0) return; used[used.indexOf(goal(p))] = n; m._moGo(p, n, see(p)); };
    var men = T.p.filter(function (p) { return p !== H && m._moFree(p); }), arc = men.filter(function (p) { return onRing(goal(p)); });
    // the wing on that side is in the way unless the corner is his
    if (at !== side + 'wing' && at !== side + 'corner') arc.forEach(function (p) { if (goal(p) === side + 'wing' || goal(p) === side + 'slot') go(p, used.indexOf(side + 'corner') < 0 ? side + 'corner' : side + 'deep'); });
    // somebody comes in behind the ball, for the pass back out
    if (onRing(at) && !/corner/.test(at)) { var f = null, fd = 7.5, s = spotXY(T, at); arc.forEach(function (p) { if (/corner|deep/.test(goal(p))) return; var d = hyp(p.x - s.x, p.z - s.z); if (d < fd) { fd = d; f = p; } }); if (f) go(f, at); }
    // and the far corner is worth the most to a driver: it should have somebody in it
    if (used.indexOf(o + 'corner') < 0) { var w = arc.filter(function (p) { return goal(p) === o + 'wing'; })[0]; if (w && arc.length > 2) go(w, o + 'corner'); }
    men.forEach(function (p) { var n = goal(p); if (n === side + 'dunk' || n === side + 'block') { go(p, side + 'short'); n = side + 'short'; }   // v123 out along the baseline, not across in front of the ball
      if (/short|dunk/.test(n)) arc.forEach(function (o) { if (goal(o) === n.charAt(0) + 'corner') go(o, n.charAt(0) + 'deep'); }); });   // v144 and the man in that corner a step up, out of his way
  };
  // where on the arc: 0 is straight out from the rim, plus is the left corner, minus the right one
  MP._bearing = function (T, x, z) { return Math.atan2(z, Math.max(-1.2, (T.s * HX - x) * T.s)); };
  // a step behind the line at that bearing (it runs straight down the sideline to the corner)
  MP._arcAt = function (T, th) { var r = Math.min(8, 7.12 / Math.max(0.01, Math.abs(Math.sin(th)))); return { x: T.s * HX - T.s * Math.cos(th) * r, z: Math.sin(th) * r }; };
  // how far the nearest defender is from the line of a pass from H to q (as he will be in a moment)
  MP._passGap = function (H, q, skip) {
    var b = 9; this._opp(H).p.forEach(function (d) { if (d.stun > 0 || d === skip) return; var t = segT(d.x + d.vx * 0.12, d.z + d.vz * 0.12, H.x, H.z, q.x, q.z); if (t.t > 0.1 && t.t < 0.93) b = Math.min(b, t.d); });
    return b;
  };
  // v144 (Shine: "theres like no space to go because there trying to get in a lane ... when a player wants a ball ... they should call for the
  // ball ... then they should shift a bit to a position where they can get a pass better"; "regular players call for the ball when there open").
  // Everybody holds his spot. A man who wants it calls for it (p.ask), one at a time on a team, and only he moves:
  //   who       anybody who is open, now and then. How much he wants it (_wants, 0..1) is what he can do next to the other four, his role, being the
  //             engine or the man the play is for, and Score vs pass. The ones who want it most call with a man near them too
  //   the shift a step or two from his spot to where the ball can reach him with the most room, never on top of a teammate; then back to his spot
  //   the ball  a computer ballhandler hears it after his own delay (IQ), and looks at him sooner and with more trust, the more so the better he is.
  //             Never a covered man. When it is your ball, his bubble says so, and it is your call
  var ASK_R = { star: 0.3, costar: 0.22, scorer: 0.22, sixth: 0.18, creator: 0.12, postb: 0.12, slasher: 0.08 };
  MP._wants = function (T, p) {
    var m = this, off = m.off, hx = T.s * HX, R = T.plan && T.plan.roles ? T.plan.roles[p.id] : null, top = 0;
    var can = function (q) { return Math.max(m._createOf(q), dHoop(q, hx) > 5.5 ? g(q.a, 'three') - 4 : g(q.a, 'inside') - 2); };
    T.p.forEach(function (q) { top = Math.max(top, can(q)); });
    return clamp(0.6 * clamp(1 - (top - can(p)) / 22, 0, 1) + (ASK_R[R] || 0) + (p === off.engine ? 0.2 : 0) + (p === off.target ? 0.12 : 0) - 0.15 * tk(p, 'share'), 0.03, 1);
  };
  // the step or two he takes while he calls: along the arc, or a little further out; a big inside, along the baseline
  MP._askSpot = function (T, p, H) {
    var m = this, hx = T.s * HX, x0 = p.tx, z0 = p.tz, arc = hyp(hx - x0, z0) > 6, th0 = m._bearing(T, x0, z0), L = [], own = m._defOf(p), best = null, bv = -1e9;
    var mate = function (q) { var b = 9; T.p.forEach(function (o) { if (o !== p) b = Math.min(b, hyp(o.x - q.x, o.z - q.z), o !== H && !m._yours(o) && o.tx != null ? hyp(o.tx - q.x, o.tz - q.z) : 9); }); return b; };
    if (arc) [-3, -2, -1, 1, 2, 3].forEach(function (i) { [0, 0.7].forEach(function (r) {
      var th = th0 + i * 0.105; if (Math.abs(th) > 1.52 || r && Math.abs(th) > 1) return; var q = m._arcAt(T, th); q.x -= T.s * Math.cos(th) * r; q.z += Math.sin(th) * r; L.push(q);
    }); });
    else [[0.9, 0], [-0.7, 0], [0, 0.8], [0, -0.8]].forEach(function (d) { L.push({ x: x0 - T.s * d[0], z: z0 + d[1] }); });
    var home = { x: x0, z: z0 }, near = Math.min(3.9, mate(home)); L.push(home); best = home;
    L.forEach(function (q) {
      if (q !== home && (Math.abs(q.z) > SIDE - 0.35 || Math.abs(q.x) > BASE - 0.4 || !arc && Math.abs(q.z) < LANE_W + 0.3 && Math.abs(z0) >= LANE_W || mate(q) < near)) return;
      var room = 9; m._opp(p).p.forEach(function (d) { room = Math.min(room, hyp(d.x - q.x, d.z - q.z)); });
      var gap = m._passGap(H, q), rest = m._passGap(H, q, own);   // (his own man comes along: what counts most is that nobody else is in the way)
      var v = 0.8 * Math.min(1.3, gap) + 1.4 * Math.min(1.3, rest) - (gap < 0.85 ? 0.3 : 0) - (rest < 0.95 ? 0.6 : 0) + 0.25 * Math.min(4, room) - 0.14 * hyp(q.x - x0, q.z - z0); if (v > bv) { bv = v; best = q; }
    });
    return { x: best.x - x0, z: best.z - z0, fx: x0, fz: z0 };
  };
  MP._askEnd = function (p) { if (p.ask) { p.ask = null; p.askT = this.time; } };
  MP._askTick = function (T, dt) {
    var m = this, off = m.off, H = m.ball.holder, hx = T.s * HX, on = null;
    T.p.forEach(function (p) {
      var A = p.ask; if (!A) return;
      if (!H || p === H || H !== A.of || m.time > A.end || !m._moFree(p) || m._openness(p) < 0.7) { m._askEnd(p); return; }
      on = p;
      // the man with the ball hears him
      if (!A.heard && m.time > A.hear && !m._yours(H)) { A.heard = true; if (m.R() < 0.3 + 0.45 * A.w + 0.15 * tk(H, 'share')) { A.yes = true; if (H.think > 0.05) H.think = 0.05; } }
    });
    if (on || !H || H.team !== T.t || H.act || H.postUp || off.screen && !H.drive || m.time < (off.mo.ask || 0) || m.shot < 1.5) return;
    var lead = m._isoLead(H) && !H.drive && !m._yours(H), left = H.drive ? m._helpComing(H) : null; if (left) left = m._manOf(left);
    T.p.forEach(function (p) {
      if (on || p === H || !m._moFree(p) || m.time - (p.askT || -9) < 3.5 || H.from === p && m.time - H.fromT < 1.2) return;
      var arc = dHoop(p, hx) > 5.5, near = m._openness(p), open = near > (arc ? 1.9 : 1.3) && m._roomAt(p, H) > (arc ? 1.5 : 0.9), w = m._wants(T, p);
      var r = open ? 0.07 + 0.4 * w : w > 0.45 && near > 0.9 && !H.drive ? 0.4 * (w - 0.4) : 0;
      if (arc && g(p.a, 'three') < 62) r *= 0.4;                                     // nobody is looking for him out there, and he knows it
      if (H.drive) r *= p === left ? 5 : 1.5; else if (lead) r *= open ? 0.3 : 0;     // the help has left him: now. An iso is left alone, unless nobody is on him
      if (!r || m.R() > r * dt) return;
      on = p; off.mo.ask = m.time + 1.2 + m.R();
      p.ask = { of: H, w: w, open: open, t: m.time, end: m.time + (H.drive ? 1.2 : 1.9 + 0.8 * m.R()), hear: m.time + m._lag(H, 0.4, 0.3), heard: false, yes: false, to: null };
      m._ev('offball', { k: 'call', who: p.name, id: p.id, w: w, open: open, role: T.plan && T.plan.roles ? T.plan.roles[p.id] || null : null, drive: !!H.drive, me: m._yours(H), team: T.t });
    });
  };
  MP._askGo = function (T, p, H) {
    var m = this, A = p.ask, B = A.to;
    if (!B || Math.abs(B.fx - p.tx) + Math.abs(B.fz - p.tz) > 0.8 || m.time - B.t > 0.7 && !m._laneClear(H, p)) { A.to = m._askSpot(T, p, H); A.to.t = m.time; }   // still shut: he tries the next place
    setT(p, p.tx + A.to.x, p.tz + A.to.z, 'run');
  };
  // is there anybody in the way of a cut to the rim: a teammate in there, or more than one of theirs
  MP._insideFree = function (T, p) {
    var m = this, hx = T.s * HX, H = m.ball.holder, n = 0;
    if (m.street) return true;
    if (H && m._isoLead(H) || T.p.some(function (q) { return q !== p && q !== H && (q.cutT > 0 || q.post || dHoop(q, hx) < 5.2) || q === H && !q.drive && dHoop(q, hx) < 5.2; })) return false;
    m._opp(p).p.forEach(function (d) { if (d !== m._defOf(p) && dHoop(d, hx) < 3.6) n++; });
    return n < 2;
  };
  // v123 a post man without the ball: he seals his man for a couple of seconds once he is down there. If it doesn't come, or somebody drives or
  // goes one on one, he is out of there, away from the ball
  MP._seal = function (T, H) {
    var m = this, off = m.off, hx = T.s * HX;
    T.p.forEach(function (p) {
      if (!p.post || p === H || m._yours(p) || m.ball.pass && m.ball.pass.to === p) return;
      if (!p.sealT && off.stage === 'action' && (dHoop(p, hx) < 4.6 || off.t > 2.5)) p.sealT = m.time + 1.5 + m.R() * 0.7 + (off.target === p ? 0.8 : 0);
      if (!(H.drive || m._isoLead(H) || p.sealT && m.time > p.sealT)) return;
      p.post = false; p.sealT = 0; p.anchor = false;
      var at = m._ringAt(T, H), s = Math.abs(H.z) > 1.8 ? (H.z > 0 ? 'r' : 'l') : p.z > 0 ? 'l' : 'r', n = g(p.a, 'three') >= 70 ? m._outTo(T, p, at) : null;
      if (H.drive) s = p.z > 0 ? 'l' : 'r';
      p.next = null; p.spot = n || s + (H.drive ? 'short' : 'dunk');
    });
  };
  MP._motionTick = function (T, dt) {
    var m = this, off = m.off, H = m.ball.holder, M = off.mo;
    if (!M) M = off.mo = { at: null, H: null, pin: null, next: m.time + 0.5 + m.R(), dr: null, low: '' };
    if (!H || H.team !== T.t) return;
    m._seal(T, H, dt);
    var big = T.p.filter(function (p) { return p !== H && /dunk|block|short/.test(goal(p)); })[0]; M.low = big ? goal(big).charAt(0) : '';
    T.p.forEach(function (p) { if (p.next && m.time >= p.next.t) { if (m._moFree(p)) p.spot = p.next.s; p.next = null; } });
    // a cut is over and the ball didn't come: out the other side, to whatever is open
    T.p.forEach(function (p) {
      if (p.cutT > 0 && p !== H && !p.big && !p.finishNow && dHoop(p, T.s * HX) < 1.9 && !(m.ball.pass && m.ball.pass.to === p)) p.cutT = Math.min(p.cutT, 0.12);   // v122 he got there and it didn't come: he keeps going, he doesn't wait under the rim
      if (p.cutT > 0) { if (!p.moCut) { p.moCut = true; if (M.at && !H.drive) m._fill(T, M.at); } }
      else if (p.moCut) { p.moCut = false; if (p !== H && !p.big && m._moFree(p)) { var n = m._outTo(T, p, M.at || 'top'); if (n) { p.next = null; p.spot = n; } } }
    });
    var iso = m._isoLead(H), P = M.pin;
    if (P) {
      P.t += dt; m._pinHit(P);
      if (H === P.to || H === P.by || H.drive || iso || off.screen || P.by.act || P.to.act || P.st === 0 && P.t > 2.4 || P.st === 1 && P.t > 2.1) { if (P.off && H !== P.to) M.came = null; m._pinEnd(T); P = null; }
      else if (P.off && !M.came) M.came = { p: P.to, t: P.off };
    }
    if (M.came && (m.time - M.came.t > 1.6 || H === M.came.p)) M.came = null;
    // the ball has moved
    if (H !== M.H) {
      var from = M.H; M.H = H; M.at = m._ringAt(T, H); M.cand = null; M.dr = null;
      if (from && from !== H && from.team === T.t && !iso) { m._passed(T, from, H, M.at); if (M.pin) P = M.pin; }
      if (!iso) m._fill(T, M.at); return;
    }
    if (H.drive) { if (M.dr !== H.drive) { M.dr = H.drive; if (!iso || m.off.t > 0) m._driveSpace(T, H, M.at || 'top'); } return; }
    M.dr = null; if (iso) return;
    var now = m._ringAt(T, H, M.at);
    if (now !== M.at) { if (!M.cand || M.cand.n !== now) M.cand = { n: now, t: m.time }; else if (m.time - M.cand.t > 0.35) { M.at = now; M.cand = null; m._fill(T, now); } } else M.cand = null;
    if (m.time < M.next || off.stage !== 'action' || P || off.screen || H.postUp || m.shot < 4) return;
    // nothing is happening: a screen for a shooter. Quicker teams and smarter ones don't wait as long
    var wit = 0; T.p.forEach(function (p) { wit += p.mind / 5; }); M.next = m.time + clamp(1.7 - 0.5 * wit + (off.call === 'post' || off.call === 'elbow' ? 0.8 : off.call === 'motion' || off.call === 'cut' || off.call === 'floppy' ? -0.4 : 0), 0.7, 2.6) + m.R() * 1.1;
    if (m._pinSet() && m.R() < 0.14) m._pin(T, H, M.at);
  };
  var cOBOff = MP._offense;
  MP._offense = function (T, D, dt) { if (this._moOn(T)) { this._motionTick(T, dt); if (this.off.mo) this._askTick(T, dt); } else T.p.forEach(function (p) { p.ask = null; }); return cOBOff.call(this, T, D, dt); };
  var cOBOB = MP._offBall;
  MP._offBall = function (T, p, dt) {
    var m = this, off = m.off, M = off && off.mo; cOBOB.call(m, T, p, dt);
    if (!M || !m._moOn(T) || m._yours(p)) return;
    var P = M.pin, H = m.ball.holder, hx = T.s * HX;
    if (P && (P.by === p || P.to === p) && !p.act && !(m.ball.pass && m.ball.pass.to === p)) { m._pinTick(T, p, P); return; }
    if (!H || H.team !== T.t || H.drive || !m._moFree(p)) return;
    if (p.ask) m._askGo(T, p, H);
  };
  // the passer sees the shooter come off the screen after his own delay
  MP._offRead = function (T, H) {
    var m = this, M = m.off && m.off.mo, C = M && M.came; if (!C || H === C.p || H.act || H.drive || H.postUp || m._yours(H) || H.hold < 0.15) return false;
    if (C.eye !== H) { C.eye = H; C.see = Math.max(m.time, C.t) + m._lag(H, 0.42, 0.36); }
    if (m.time < C.see || C.p.act || !m._laneClear(H, C.p)) return false;
    var w = m._passWorth(H, C.p, T.s * HX); M.came = null; if (w.v < 0.9 || w.room < 0.9) return false;
    m._passTo(H, C.p, 'pass'); var q = m.ball.pass; if (q) C.p.fed = { t: m.time + q.T, by: H }; m._ev('offball', { k: 'hit', who: H.name, to: C.p.name, team: T.t }); return true;
  };
  var cOBH = MP._handler;
  MP._handler = function (T, D, H, dt, forced) { if (!forced && this._moOn(T) && this._offRead(T, H)) return; return cOBH.apply(this, arguments); };
  var cOBMe = MP._meant;
  MP._meant = function (p, q) { var P = this.off && this.off.mo && this.off.mo.pin; return !!(P && P.by === p && P.st === 0 && q === this._defOf(P.to)) || cOBMe.call(this, p, q); };
  var cOBNP = MP._newPoss;
  MP._newPoss = function () { this.all.forEach(function (p) { p.next = null; p.moCut = false; p.sealT = 0; p.ask = null; p.askT = -9; }); return cOBNP.apply(this, arguments); };

  // the other side of it: a man who runs has to be run with, and a shooter coming off a screen is chased, not watched. How soon
  // the defender knows it is coming is his IQ
  var cOBDef = MP._defense;
  MP._defense = function (D, O, dt) {
    cOBDef.call(this, D, O, dt);
    var m = this, off = m.off, M = off && off.mo, H = m.ball.holder; if (!M || !m._moOn(O) || !H || H.team !== O.t || H.drive || H.postUp) return;
    var hx = O.s * HX, P = M.pin;
    D.p.forEach(function (d) {
      var a = m._manOf(d); if (!a || a === H || d.guardBall || d.act || d.stun > 0 || m._yours(d) || a.cutT > 0) return;
      var sp = hyp(a.vx, a.vz), dd = dist(d, a), chase = P && P.to === a && P.t > 0.35 - 0.3 * d.mind || M.came && M.came.p === a;
      if (chase) { var h = dHoop(a, hx) || 1, k = clamp(1.25 - (g(a.a, 'three') - 75) / 60, 0.8, 1.4); setT(d, a.x + a.vx * 0.12 + (hx - a.x) / h * k, a.z + a.vz * 0.12 - a.z / h * k, dd > 1.6 ? 'sprint' : 'run'); }
      else {
        if (off.stage === 'action' && dist(a, H) < 8 && g(a.a, 'three') >= 72 && dHoop(a, hx) > 6) setT(d, lerp(d.tx, a.x, 0.18), lerp(d.tz, a.z, 0.18), d.gait);   // a shooter a pass away: up a step
        if (sp > 2.2 && hyp(d.tx - d.x, d.tz - d.z) > 0.9) d.gait = 'sprint';
      }
    });
  };

  // ------------------------------------------------------------------ v122 (Shine): AN OPEN PAINT
  // "the spacing is really bad and the paint is always crowded". Two halves:
  //   the offense  nobody walks through the lane to get somewhere else. A man on his way to a spot goes round the top, or along the
  //                baseline, whichever is shorter; one who is caught in there gets out first. In the lane: a cutter, a roller, a post man.
  //   the defense  one man may stand in there, the low man. Everybody else helps from the edge of it, on his own man's side, and comes
  //                in when the ball does
  // Lane coordinates: u = metres out from the rim, z = across. The box is the paint and a shoulder's width around it.
  var BOXU = 4.75, BOXZ = 2.95;
  MP._thruLane = function (T, p, q) {
    var hx = T.s * HX, u0 = (hx - p.x) * T.s, u1 = (hx - q.x) * T.s, i, u, z;
    for (i = 1; i < 10; i++) { u = lerp(u0, u1, i / 10); z = lerp(p.z, q.z, i / 10); if (u < BOXU && u > -0.7 && Math.abs(z) < BOXZ) return true; }
    return false;
  };
  MP._goRound = function (T, p) {
    var m = this, hx = T.s * HX, u0 = (hx - p.x) * T.s, u1 = (hx - p.tx) * T.s, z0 = p.z, z1 = p.tz;
    if (Math.abs(z1) < BOXZ && u1 < BOXU) return;                                         // that is where he is going
    var at = function (u, z) { setT(p, hx - T.s * u, z, 'run'); };
    if (Math.abs(z0) < BOXZ - 0.15 && u0 < BOXU - 0.15 && u0 > -0.7) {                    // he is in it: the short way out, toward where he is going
      var side = Math.abs(z0) > 1.2 && z0 * z1 > 0 ? (z0 > 0 ? 1 : -1) : z1 > 0 ? 1 : -1, across = Math.abs(side * BOXZ - z0), up = BOXU - u0;
      if (u1 > BOXU && up < across) at(BOXU + 0.3, z0); else if (u0 < 1.2 && z0 * side < 0) at(-0.95, side * (BOXZ + 0.3)); else at(u0, side * (BOXZ + 0.35)); p.gait = 'sprint'; return;
    }
    if (!m._thruLane(T, p, { x: p.tx, z: p.tz })) return;
    var s0 = z0 > 0 ? 1 : -1, s1 = z1 > 0 ? 1 : -1, zz = BOXZ + 0.3, top = hyp(Math.max(0, BOXU + 0.4 - u0), 0) + 2 * zz + Math.max(0, BOXU + 0.4 - u1), base = Math.max(0, u0 + 0.95) + 2 * zz + Math.max(0, u1 + 0.95);
    if (base < top) { if (u0 > -0.6) at(-0.95, s0 * zz); else at(-0.95, s1 * zz); }
    else if (u0 < BOXU + 0.1) at(BOXU + 0.4, s0 * zz); else at(BOXU + 0.4, s1 * zz);
  };
  var cSPOB = MP._offBall;
  MP._offBall = function (T, p, dt) {
    var was = p.cutT > 0; cSPOB.call(this, T, p, dt); var m = this, off = m.off, P = off && off.mo && off.mo.pin, S = off && off.screen;
    // a cut needs an empty side to cut to: the big over there goes across first, and if he is posting up, or somebody is already in there, it waits
    if (!was && p.cutT > 0 && m._moOn(T) && !m._yours(p)) {
      var hx0 = T.s * HX, side = p.z > 0 ? 1 : -1, full = T.p.some(function (q) { return q !== p && (q.cutT > 0 || q.post && q.z * side > 0 || dHoop(q, hx0) < 3 && q !== m.ball.holder && !m._moFree(q)); });
      if (full) { p.cutT = 0; return; }
      T.p.forEach(function (q) { if (q !== p && /dunk|block|short/.test(q.next ? q.next.s : q.spot) && q.z * side > 0 && m._moFree(q)) m._moGo(q, (side > 0 ? 'r' : 'l') + 'dunk', 0); });
    }
    if (!off || !m._moOn(T) || m._yours(p) || p.act || p.cutT > 0 || p.post || p.finishNow || p.oopRun || S && S.by === p || P && P.by === p || m.ball.pass && m.ball.pass.to === p) return;
    m._goRound(T, p);
  };
  var cSPDef = MP._defense;
  MP._defense = function (D, O, dt) {
    cSPDef.call(this, D, O, dt);
    var m = this, off = m.off, H = m.ball.holder; if (!off || !m._moOn(O) || !H || H.team !== O.t) return;
    var hx = O.s * HX, low = null, lv = 1e9, L = D.p.filter(function (d) { var a = m._manOf(d); return a && a !== H && !d.guardBall && !d.act && !m._yours(d) && !(m.time - m.helpT < 0.3 && m.helpLast === d) && !(d.tagOn && m.time < d.tagT); });
    // the low man: whoever's man is closest to the rim, a good rim protector before a poor one
    L.forEach(function (d) { var a = m._manOf(d), v = dHoop(a, hx) - (g(d.a, 'intD') + g(d.a, 'block') - 120) / 25 - (d.big ? 1 : 0) - (off.lowD === d ? 0.8 : 0); if (v < lv) { lv = v; low = d; } });
    off.lowD = low;
    // v123 nobody of theirs inside: the low man has nobody to guard in there, so he helps from the edge of the lane like the rest,
    // on his own man's side, until the ball goes
    var clear = !H.drive && !H.postUp && !O.p.some(function (q) { return q !== H && dHoop(q, hx) < 5; });
    L.forEach(function (d) {
      var a = m._manOf(d), u = (hx - d.tx) * O.s, z = d.tz, au = (hx - a.x) * O.s, in_ = Math.abs(a.z) < BOXZ && au < BOXU;
      if (d === low && !clear || in_ || a.cutT > 0 || a.post || !(u < BOXU + 0.15 && Math.abs(z) < BOXZ + 0.2)) return;
      if (Math.abs(a.z) > 2.6) d.tz = (a.z > 0 ? 1 : -1) * (BOXZ + 0.25); else d.tx = hx - O.s * (BOXU + 0.2);
    });
    // and two of them don't guard one man: a helper gives another man's defender room, back toward his own
    L.forEach(function (d) {
      var a = m._manOf(d), k, i, q; if (d === low || a.cutT > 0) return;
      for (k = 0; k < 5; k++) { for (i = 0; i < 5; i++) { q = O.p[i]; if (q !== a && q !== H && hyp(d.tx - q.x, d.tz - q.z) < 2.3) break; } if (i === 5) return; d.tx = lerp(d.tx, a.x, 0.22); d.tz = lerp(d.tz, a.z, 0.22); }
    });
  };

  // ------------------------------------------------------------------ v129 (Shine): SCREEN COVERAGE AND THE ROTATION BEHIND IT
  // "players are scoring like every time on pick and rolls, the center isnt rotating and help defence doesnt come anymore". The big whose
  // man sets the screen had no job of his own: he trailed his man up to it, and once v122 / v123 emptied the lane there was nobody behind
  // him. The help was whoever stood nearest the ball, even a man already behind it. Now, for every screen and every drive, by position
  // and ratings only:
  //   the big    (`off.cov`) drops off the screener into the lane as it is set: up near the level of it against a man who shoots off the
  //              dribble, deeper the slower he is or the worse the shooter. He keeps ball and rim in front of him until the man who was
  //              screened is back, then he goes back to his own
  //   the low man  the one on the far side whose man hurts least from out there takes a step to the edge of the paint while the screen is on.
  //              When the big has the ball, he has the roller (`cov.tag`)
  //   the help   (`_helpPick`) is a man who can be in the way before the ball is (`_meet`). Nobody chases it from behind
  // The paint stays open the rest of the time: this is only on while there is a screen or a drive.
  // The first place on the way to the rim, no further out than `out`, where d can be before the ball: how late he is there (s), and where
  MP._meet = function (d, H, hx, out, early) {
    var dh = dHoop(H, hx) || 1, ux = (hx - H.x) / dh, uz = -H.z / dh, sp = clamp(H.vx * ux + H.vz * uz + 0.8, 4.2, H.top), end = Math.max(0, dh - 1.1), s = Math.min(end, Math.max(0.8, dh - out)), best = null;
    for (;; s = Math.min(end, s + 0.4)) {
      // (from a standstill, or going the other way, he needs a moment to get going)
      var x = H.x + ux * s, z = H.z + uz * s, gx = x - d.x, gz = z - d.z, gl = hyp(gx, gz) || 1, late = Math.max(0, gl - 0.45) / (0.88 * d.top) + 0.3 * clamp(1 - (gx * d.vx + gz * d.vz) / gl / 4, 0, 1.3) * clamp((gl - 0.3) / 0.8, 0, 1) + 0.05 - s / sp;
      if (!best || late < best.late) best = { late: late, x: x, z: z };
      if (late <= -early || s >= end) return best;
    }
  };
  MP._helpPick = function (D, H, hx) {
    var m = this, off = m.off, C = off && off.cov, d0 = m._defOf(H), best = null, bk = 1e9, bm = null, t = H.drive.t;
    var held = !m._beaten(H, d0, hx) && !(d0.hung > 0) && dist(d0, H) < 1.7;                     // his own man has him
    D.p.forEach(function (d) {
      d.helpAt = null;
      if (d === d0 || d.act || d.stun > 0 || m._yours(d)) return;                                   // (you go when you decide to: a teammate doesn't wait for you)
      var G = m._guard(d), on = !!(C && C.big === d), going = m.helpLast === d && m.time - m.helpT < 0.3, M = m._meet(d, H, hx, on ? 5.6 : 3.4 + 0.8 * Math.max(0, G.id), on ? 0.12 + 0.1 * Math.max(0, G.id) : 0);
      if (M.late > 0.5) return;
      // the big in the coverage first, then a rim protector; one who is on his way keeps going
      var k = Math.max(0, M.late) * 14 + dist(d, M) * 0.4 - (d.big ? 0.5 : 0) - 0.8 * G.id - 0.3 * G.bk - 0.5 * tk(d, 'help') - (going ? 0.7 : 0) - (on ? 1.6 : 0);
      if (k < bk) { bk = k; best = d; bm = M; }
    });
    if (!best) return null;
    var B = m._guard(best), wait = clamp(0.36 - B.id * 0.4 - 0.12 * tk(best, 'help') - 0.14 * best.mind, 0, 0.6);   // a poor one is a beat late
    if (C && (C.big === best || C.low === best)) wait *= 0.4;                                          // he was waiting for it
    if (t < wait || held && C && C.big === best && dist(best, H) > 2.2) return null;
    best.helpAt = { x: bm.x, z: bm.z }; m.helpLast = best; m.helpT = m.time;
    return best;
  };
  // the screen for the ball: who is in the coverage, from when it is about to be set until it has come to nothing
  MP._cover = function (O, D, H) {
    var m = this, off = m.off, S = off.screen, C = off.cov, hx = O.s * HX, d0 = m._defOf(H);
    if (S && S.by && S.by !== H && (!C || C.S !== S) && (S.set || dist(S.by, d0) < 2.6) && dist(S.by, H) < 5) {
      var big = m._defOf(S.by), G = m._guard(big), sh = clamp((Math.max(g(H.a, 'three'), g(H.a, 'mid') - 4) - 68) / 24, 0, 1);
      C = off.cov = { S: S, by: S.by, big: big, H: H, t: m.time, low: null, tag: false,
        deep: clamp(3.0 - 1.7 * sh * clamp(0.6 + 0.35 * G.pd + 0.25 * big.mind + (big.top - 6.2) * 0.25, 0.35, 1.1), 1, 3.2) };
    }
    if (!C) return null;
    if (C.H !== H || m.time - C.t > 6.5 || C.by === H || !C.off && dist(C.by, H) > 6 || !H.drive && off.screen !== C.S && m.time - C.t > 4) { off.cov = null; return null; }
    if (!C.off && (H.drive || O.s * (H.x - C.by.x) > 0.1 && C.S.set)) C.off = m.time;                 // the ball has come off it
    return C;
  };
  var cCVDef = MP._defense;
  MP._defense = function (D, O, dt) {
    cCVDef.call(this, D, O, dt);
    var m = this, off = m.off, H = m.ball.holder; if (!off || !m._moOn(O) || !H || H.team !== O.t || H.postUp) return;
    var C = m._cover(O, D, H), hx = O.s * HX, d0 = m._defOf(H), can = function (d) { return d && !d.act && !(d.stun > 0) && !m._yours(d); };
    if (!C) return;
    var big = C.big, by = C.by, dh = dHoop(H, hx) || 1, helping = m.time - m.helpT < 0.1 ? m.helpLast : null;
    // the low man, chosen once: the far side of where the ball is going, the worst shooter out there, the best at the rim
    if (!C.low) {
      var bv = 1e9; D.p.forEach(function (d) {
        var a = m._manOf(d); if (d === d0 || d === big || a === H || !can(d)) return;
        var v = dHoop(a, hx) * 0.35 + clamp((g(a.a, 'three') - 65) / 12, 0, 2.2) - (a.z * C.S.side < 0 ? 0.8 : 0) - m._guard(d).id * 1.2 - (d.big ? 0.8 : 0) - 0.4 * d.mind; if (v < bv) { bv = v; C.low = d; } });
    }
    var back = C.off && !(d0.hung > 0) && !m._beaten(H, d0, hx) && dist(d0, H) < 1.6;               // the man who was screened is back in front
    if (can(big) && helping !== big && !(back && m.time - C.off > 0.4)) {
      var lx = H.x, lz = H.z + (C.off ? 0 : C.S.side * 1.1), ld = hyp(hx - lx, lz) || 1, deep = C.off ? Math.max(1.5, Math.min(C.deep, dh - 3)) : C.deep, u;
      // in front of the ball, on its way to the rim: `deep` metres behind the screen, and never further out than that
      u = clamp(Math.min(ld - deep, dHoop(by, hx) - deep + (C.off ? 0.6 : 0)), 1.6, 6.6);
      setT(big, hx - (hx - lx) / ld * u, lz / ld * u, C.off ? 'sprint' : 'run'); big.lookAt = H; big.faceLook = true;
    }
    var low = C.low; if (!can(low) || helping === low || !(C.S.set || C.off)) return;
    var a = m._manOf(low), rd = dHoop(by, hx), roll = C.off && dist(big, by) > 1.6 && rd < 5.4 && !(C.S.pop) && rd < dh + 2.5;
    if (a.cutT > 0) return;
    C.tag = !!(roll && (C.tag || m.time - C.off > clamp(0.3 - 0.25 * low.mind - 0.2 * Math.max(0, m._guard(low).id), 0, 0.6)));
    if (C.tag) { setT(low, by.x + by.vx * 0.12 + (hx - by.x) / (rd || 1) * 0.8, by.z + by.vz * 0.12 - by.z / (rd || 1) * 0.8, 'sprint'); low.lookAt = by; }
    else if (C.off && dh > 2) { setT(low, hx - (hx - H.x) / dh * 1.7, H.z / dh * 1.7 + (a.z > 0 ? 0.3 : -0.3), 'run'); low.lookAt = H; }   // between the ball and the rim, a step to his own man's side
    else { setT(low, hx - O.s * 2.0, (a.z > 0 ? 1 : -1) * (1.9 + 0.5 * clamp((g(a.a, 'three') - 70) / 20, 0, 1)), 'run'); low.lookAt = H; }
  };
  var cCVNP = MP._newPoss;
  MP._newPoss = function () { this.all.forEach(function (p) { p.helpAt = null; }); return cCVNP.apply(this, arguments); };

  // ------------------------------------------------------------------ v98 (Shine): THE SHOOTAROUND
  // "when i go from the tunnel to the court when im shooting around the camera should just pan and become the regular
  // gameplay but as a shoot around ... it should just be the same as like a game or practice but shooting around with your
  // team". new Match({ us, them, mc: true, warm: { T: seconds, from: { x, z } | null } }): the game's own floor, players,
  // controls, finishes and shot meter with nobody guarding anybody. Your team has the basket you run out at (-HX), the
  // other team has the far one. Everybody shoots with his own ball (p.wb) from where his ratings say he shoots, except
  // one big man at your rim: he boards for you and throws it back out. PASS to a teammate and he shoots it.
  //   Nothing is counted: no score, no stats, no grade, no fire, no fouls, no clocks.
  // How the other balls work: everything in this file that touches the ball reads m.ball, so while one of those players is
  // being moved, posed or shot, m.ball IS his ball (wuWith). They play by exactly the rules you do.
  //   m.warm: { left, made, shots, on } for the board; 'warmnet' = one of the other balls went up, 'warmend' = time.
  function wuBall() { return { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, st: 'dead', holder: null, last: null, pass: null, shot: null }; }
  function wuWith(m, p, fn) { var b = m.ball, q = m._wuP; m.ball = p.wb; m._wuP = p; try { return fn(); } finally { m.ball = b; m._wuP = q; } }
  function wuOwn(m, p) { return !!(m.warm && p.wb && !m._wuP && !(m.ball.holder === p && p.wb.holder !== p)); }   // is it his own ball he is playing with right now
  function wuHold(b, p) { b.holder = p; b.st = 'held'; b.last = p; b.shot = b.pass = null; b.x = p.x; b.z = p.z; p.wuH = 0; p.dribT = 1; }
  // where a loose ball comes down (off the floor too: they go and get it), and going there
  var WU_X = BASE + 1.1, WU_Z = SIDE + 0.9;
  function wuWhere(b) {
    var y = 1.5, t = b.y > y || b.vy > 0 ? Math.max(0, (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 19.6 * (b.y - y)))) / 9.8) : 0.12, x = clamp(b.x + b.vx * t, -WU_X, WU_X), z = clamp(b.z + b.vz * t, -WU_Z, WU_Z);
    return { x: x, z: z, out: Math.abs(x) > BASE - 0.3 || Math.abs(z) > SIDE - 0.3 };
  }
  function wuGo(p, L) { p.oob = L.out || Math.abs(p.x) > BASE - 0.3 || Math.abs(p.z) > SIDE - 0.3; setT(p, L.x, L.z, hyp(L.x - p.x, L.z - p.z) > 3 ? 'run' : 'jog'); }
  var wuSet0 = MP._setupJump;
  MP._setupJump = function () {
    var m = this, c = m.cfg.warm; if (!c) return wuSet0.call(m);
    var us = m.teams[0], th = m.teams[1], me = m.me, W = m.warm = { left: c.T || 45, made: 0, shots: 0, streak: 0, on: false, over: false, feed: null };
    us.s = -1; th.s = 1; m.refs = null; m.clock = 99999; m.phase = 'live'; m.pt = 0;
    m._newPoss(0, 'check'); m.off.stage = 'action'; m.off.iso = true; m.off.screen = m.off.cutter = null; m.clockOn = m.shotOn = false; m.shot = 24;
    // the feeder: whoever on your side rebounds best for his size
    us.p.forEach(function (p) { if (p !== me && (!W.feed || g(p.a, 'reb') + p.hIn > g(W.feed.a, 'reb') + W.feed.hIn)) W.feed = p; });
    m.all.forEach(function (p) {
      p.def = false; p.post = false; p.spot = null; p.lookAt = null;
      if (p === me || p === W.feed) return;
      p.wb = wuBall(); m._wuPick(p); p.x = p.wu.x; p.z = p.wu.z; setT(p, p.x, p.z, 'walk'); m._wuFace(p); wuHold(p.wb, p); p.wuH = 1; p.wu.at = m.R() * 2.4;
    });
    var F = W.feed; if (F) { F.x = -HX + 1.5; F.z = 0.9; setT(F, F.x, F.z, 'walk'); }
    if (me) {
      var a = c.from; me.x = a ? a.x : -HX + 6.4; me.z = a ? a.z : 1.6; W.spot = { x: -HX + 6.4, z: a ? clamp(a.z, -2.6, 2.6) : 1.6 };
      if (a) { me.fx = 1; me.fz = 0; me.vx = a.v || 0; me.oob = true; } else { me.fx = -1; me.fz = 0; }
      setT(me, W.spot.x, W.spot.z, 'run');
    }
    if (F) { m.ball.holder = F; m.ball.st = 'held'; m.ball.last = F; } else if (me) { m.ball.holder = me; m.ball.st = 'held'; m.ball.last = me; }
  };
  MP._wuFace = function (p) { var hx = this.teams[p.team].s * HX, f = unit2(hx - p.x, -p.z); p.fx = f[0]; p.fz = f[1]; };
  // where he shoots from next, and what: his ratings weigh the arc, the mid-range and the rim against each other
  MP._wuPick = function (p) {
    var m = this, s = m.teams[p.team].s, a = p.a, me = m.me, w3 = Math.max(0, g(a, 'three') - 48) * 1.15, w2 = Math.max(0, g(a, 'mid') - 45) * 0.8, w1 = 14 + Math.max(0, Math.max(g(a, 'layup'), p.canDunk ? g(a, 'dunk') : 0) - 55) * 0.5;
    var r = m.R() * (w3 + w2 + w1), k = r < w3 ? 'three' : r < w3 + w2 ? 'mid' : 'rim', best = null, bv = -1, i, n, an, d, x, z, v;
    for (i = 0; i < 9; i++) {
      an = (m.R() - 0.5) * (k === 'three' ? 2.7 : 2.3); d = k === 'three' ? 7.6 + m.R() * 0.4 : k === 'mid' ? 4.2 + m.R() * 1.8 : 7.4 + m.R() * 1.2;
      x = s * (HX - Math.cos(an) * d); z = Math.sin(an) * d; if (Math.abs(z) > SIDE - 0.5) { z = (z < 0 ? -1 : 1) * (SIDE - 0.5); if (k === 'three') x = s * (HX - 2.2 * m.R()); }
      v = 9; for (n = 0; n < m.all.length; n++) { var q = m.all[n]; if (q === p) continue; v = Math.min(v, hyp((q.wu ? q.wu.x : q.x) - x, (q.wu ? q.wu.z : q.z) - z), hyp(q.x - x, q.z - z)); }
      if (me && me.team === p.team) v = Math.min(v, hyp(me.x - x, me.z - z) * 0.8);                       // he leaves you room
      if (v > bv) { bv = v; best = [x, z]; }
      if (v > 2.6) break;
    }
    p.wu = { k: k, st: 'go', x: best[0], z: best[1], t: 0, at: 0.35 + m.R() * (m.R() < 0.3 ? 2.6 : 0.9) };
  };
  MP._wuKind = function (p, d) { var a = p.a; return p.canDunk && g(a, 'dunk') >= 58 && this.R() < 0.3 + (g(a, 'dunk') - 58) / 60 ? 'dunk' : d < 5 ? 'layup' : 'jumper'; };
  // one of the others, with his own ball
  MP._wuTick = function (p, dt) {
    var m = this, U = p.wu, b = p.wb, hx = m.teams[p.team].s * HX, rim = { x: hx, z: 0 }, has = b.holder === p, d;
    U.t += dt; p.faceLook = false;
    if (m.ball.holder === p) {   // yours: he puts his own down and shoots it
      if (p.act) return;
      if (has) { b.holder = null; b.st = 'loose'; b.vx = -p.fx * 0.8 + p.fz; b.vz = -p.fz * 0.8 - p.fx; b.vy = 0; }
      p.lookAt = rim; p.faceLook = true; setT(p, p.x, p.z, 'walk');
      if (p.hold > 0.45) { d = dHoop(p, hx); var kd = d < 2.4 ? m._wuKind(p, d) : 'jumper'; p.src = 'catch'; m._shoot(p, m._shotEV(p, 0.3, kd === 'jumper' ? undefined : kd), kd); }
      return;
    }
    if (m.ball.st === 'pass' && m.ball.pass && m.ball.pass.to === p) { if (!p.act) { setT(p, p.x, p.z, 'walk'); p.lookAt = m.ball.pass.from; p.faceLook = true; } return; }
    if (p.act) return;
    if (!has) {   // it's bouncing somewhere: he runs it down
      if (b.st === 'shot') { p.lookAt = rim; p.faceLook = true; if (U.st !== 'up') { U.st = 'up'; U.t = 0; } if (U.t > 0.25 && dHoop(p, hx) > 2.6) setT(p, lerp(p.x, hx, 0.4), p.z * 0.7, 'jog'); return; }
      var L = wuWhere(b); U.st = 'get'; p.lookAt = b; wuGo(p, L); return;
    }
    if (U.st !== 'go' && U.st !== 'set' && U.st !== 'in') { m._wuPick(p); U = p.wu; }
    d = dHoop(p, hx);
    p.oob = Math.abs(p.x) > BASE - 0.3 || Math.abs(p.z) > SIDE - 0.3;   // (he went off the floor after it: back on)
    if (U.st === 'go') { p.lookAt = rim; setT(p, U.x, U.z, 'jog'); if (hyp(p.x - U.x, p.z - U.z) < 0.45 || U.t > 7) { U.st = 'set'; U.t = 0; } return; }
    if (U.st === 'set') {
      p.lookAt = rim; p.faceLook = true; setT(p, p.x, p.z, 'walk'); if (U.t < U.at || !m.warm.on && p.team === 0 && U.t < U.at + 0.6) return;
      if (U.k === 'rim') { U.st = 'in'; U.t = 0; return; }
      wuWith(m, p, function () { p.src = 'set'; m._shoot(p, m._shotEV(p, 0.2), 'jumper'); }); U.st = 'up'; U.t = 0; return;
    }
    // at the rim
    setT(p, hx, 0, 'run'); p.lookAt = rim;
    if (d < 4.4 || U.t > 3) { U.st = 'up'; U.t = 0; wuWith(m, p, function () { var k = m._wuKind(p, d); p.src = 'drive'; m._shoot(p, m._shotEV(p, 0, k), k); }); }
  };
  // the man under your basket: the ball comes down, he gets it, you get it
  MP._wuFeed = function (F) {
    var m = this, b = m.ball, me = m.me, hx = m.teams[0].s * HX, s = m.teams[0].s;
    if (F.act) return;
    if (b.holder === F) {
      F.lookAt = me; F.faceLook = true; setT(F, F.x, F.z, 'walk');
      if (me && !me.act && F.hold > 0.3 && (m.warm.on || dHoop(me, hx) > 3.2) && hyp(me.x - F.x, me.z - F.z) < 19) m._passTo(F, me, 'feed');
      return;
    }
    F.lookAt = b; F.faceLook = true;
    if (b.st === 'loose') { var L = wuWhere(b); if (!me || me.act || L.out || hyp(L.x - me.x, L.z - me.z) > 0.8 * hyp(L.x - F.x, L.z - F.z)) { wuGo(F, L); return; } }
    F.oob = Math.abs(F.x) > BASE - 0.3 || Math.abs(F.z) > SIDE - 0.3;
    setT(F, hx - s * 1.5, clamp((b.holder || b).z * 0.25, -1.1, 1.1) || 0.9, 'jog');
  };
  var wuLive0 = MP._liveTick;
  MP._liveTick = function (dt) {
    var m = this, W = m.warm; if (!W) return wuLive0.call(m, dt);
    var me = m.me, H = m.ball.holder, hx = m.teams[0].s * HX;
    m.off.t += dt; m.off.stage = 'action'; m.shot = 24;
    if (me) {
      if (!W.on) {   // running out of the tunnel (yours the moment your thumb goes down)
        if (me.oob && Math.abs(me.x) < BASE - 0.4 && Math.abs(me.z) < SIDE - 0.4) me.oob = false;
        if (!me.oob && (m.mc && m.mc.st.on) || H === me || hyp(me.x - W.spot.x, me.z - W.spot.z) < 0.6) W.on = true;
        else { setT(me, W.spot.x, W.spot.z, 'run'); if (dHoop(me, hx) < 3.4 && me.x < W.spot.x) setT(me, W.spot.x, (W.spot.z < 0 ? -1 : 1) * 3, 'run'); me.lookAt = null; }
      } else if (H !== me && !me.act) { me.lookAt = H || m.ball; me.faceLook = hyp(me.vx, me.vz) < 1.4; }
      if (H === me && !m.autoMe) m._hdlTick(m.teams[0], m.teams[1], me, dt);
      else if (H === me && !me.act) { me.lookAt = { x: hx, z: 0 }; setT(me, me.x, me.z, 'walk'); if (me.hold > 0.7) { me.src = 'set'; m._shoot(me, m._shotEV(me, 0.2), 'jumper'); } }
    }
    if (W.feed) m._wuFeed(W.feed);
    m.all.forEach(function (p) { if (p.wb) m._wuTick(p, dt); });
    if (W.on && !W.over) {
      W.left -= dt; var air = me && (me.act && me.act.type === 'shot' || m.ball.st === 'shot' && m.ball.last === me);
      if (W.left <= 0 && (!air || W.left < -3)) { W.over = true; m._ev('warmend', { made: W.made, shots: W.shots }); }
    }
  };
  // his own ball is the ball while he is being moved, posed and shot
  ['_move', '_act', '_anim'].forEach(function (k) {
    var f = MP[k];
    MP[k] = function (p, dt) {
      var m = this; if (!wuOwn(m, p)) return f.call(m, p, dt);
      if (k === '_anim') { p.wuH = p.wb.holder === p ? (p.wuH || 0) + dt : 0; p.hold = p.wuH; if (p.wb.holder === p && !p.act) p.dribT = 1; }
      return wuWith(m, p, function () { return f.call(m, p, dt); });
    };
  });
  // the balls. Held, passed and shot they are the game's; on the floor they just bounce till somebody who wants one has it
  var wuBall0 = MP._ballTick;
  MP._ballTick = function (dt) {
    var m = this; if (!m.warm) return wuBall0.call(m, dt);
    m._wuBall(dt); m.all.forEach(function (p) { if (p.wb) wuWith(m, p, function () { m._wuBall(dt); }); });
  };
  MP._wuBall = function (dt) {
    var m = this, b = m.ball, own = m._wuP, W = m.warm;
    if (b.st !== 'loose' && b.st !== 'dead' && b.st !== 'free') { wuBall0.call(m, dt); return; }
    b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < 0.12) { b.y = 0.12; b.vy = Math.abs(b.vy) * 0.62; b.vx *= 0.86; b.vz *= 0.86; if (b.vy < 0.6) { b.vy = 0; b.vx *= 1 - dt * 1.2; b.vz *= 1 - dt * 1.2; } }
    if (Math.abs(b.x) > WU_X) { b.x = b.x < 0 ? -WU_X : WU_X; b.vx *= -0.5; } if (Math.abs(b.z) > WU_Z) { b.z = b.z < 0 ? -WU_Z : WU_Z; b.vz *= -0.5; }
    var got = null, bd = 0.85, L = own ? [own] : [m.me, W.feed];
    L.forEach(function (p) { if (!p || p.act || p.stun > 0) return; var d = hyp(p.x - b.x, p.z - b.z); if (d < bd && b.y < p.h + 0.3 && (b.vy <= 0.5 || b.y < 1.3)) { bd = d; got = p; } });
    if (!got) return;
    if (b.y > 1.6) got.act = { type: 'pose', pose: 'reach', t: 0, T: 0.32, frame: 1 };
    b.shot = b.pass = null; b.holder = got; b.st = 'held'; b.last = got; b.vx = b.vy = b.vz = 0; got.hold = 0; got.dribT = own ? 1 : 0; got.wuH = 0;
    if (!own && got.isMe) m._ev('warmgot', {});
  };
  var wuLand0 = MP._shotLands;
  MP._shotLands = function () {
    var m = this, W = m.warm; if (!W) return wuLand0.call(m);
    var b = m.ball, S = b.shot, p = S.by, s = m.teams[p.team].s, hx = s * HX, mine = p.isMe && !m._wuP;
    b.shot = null; b.shotUp = false; b.st = 'loose'; m.lastPass = null;
    if (mine) { W.shots++; if (S.make) { W.made++; W.streak++; } else W.streak = 0; }
    if (S.make) { b.x = hx; b.y = RIM - 0.4; b.z = 0; b.vx = -s * (0.3 + m.R() * 0.7); b.vy = -1; b.vz = (m.R() - 0.5) * 0.9; }
    else { var an = (m.R() - 0.5) * 2.4 + (s > 0 ? Math.PI : 0), v = (S.three ? 1.8 : 1.2) + m.R() * 1.6; b.x = hx - s * 0.25; b.y = RIM + 0.1; b.z = (m.R() - 0.5) * 0.4; b.vx = Math.cos(an) * v; b.vz = Math.sin(an) * v; b.vy = 2.2 + m.R() * 1.4; }
    if (m._wuP) m._ev('warmnet', { team: p.team, make: S.make, kind: S.kind });
    else m._ev(S.make ? 'score' : 'miss', { team: p.team, pts: S.three ? 3 : 2, who: p.name, kind: S.kind, fin: S.fin || null, three: S.three, me: p.isMe, streak: W.streak });
  };
  // a man already with a ball in his hands gives yours a second look: only the hang on the rim is worth telling anybody about
  var wuEv0 = MP._ev;
  MP._ev = function (type, o) {
    if (this.warm && ((this._wuP && type !== 'warmnet' && type !== 'hang') || type === 'feed' || type === 'iso' || type === 'call')) return;
    return wuEv0.call(this, type, o);
  };
  // none of it counts
  ['_tg', '_fireAdd', '_foul', '_violation', '_inbound', '_offFoul', '_steal', '_lane3Tick'].forEach(function (k) { var f = MP[k]; if (f) MP[k] = function () { if (this.warm) return; return f.apply(this, arguments); }; });
  var wuStill0 = MP._still; MP._still = function (p) { return this.warm ? (p === this.warm.feed && this.ball.holder !== p ? 'ready' : 'idle') : wuStill0.call(this, p); };
  var wuGuide0 = MP.playGuide; MP.playGuide = function () { return this.warm ? null : wuGuide0.call(this); };
  // who you can throw it to: the shooters (the feeder only ever gives it back)
  var wuTg0 = MP.passTargets, wuBest0 = MP.bestPass;
  MP.passTargets = function () { var m = this, L = wuTg0.call(m); return m.warm ? L.filter(function (t) { return m.teams[0].p[t.i] !== m.warm.feed; }) : L; };
  MP.bestPass = function () {
    var m = this, me = m.me; if (!m.warm) return wuBest0.call(m); if (!me || m.ball.holder !== me) return -1;
    var b = -1, bv = 1e9; m.teams[0].p.forEach(function (p, i) { if (p === me || p === m.warm.feed || p.oob) return; var v = hyp(p.x - me.x, p.z - me.z) + (p.act ? 4 : 0) + (p.wb && p.wb.holder !== p ? 3 : 0); if (v < bv) { bv = v; b = i; } });
    return b;
  };
  // the other balls, for whoever draws them
  MP.warmBalls = function () { return this.warm ? this.all.filter(function (p) { return p.wb; }).map(function (p) { return p.wb; }) : []; };

  // ------------------------------------------------------------------ v119 (Shine): BADGES, THE CLUTCH GENE, HALF-COURT THREES
  // "add badges, clutch gene, one for contests being less effective on close outs, and more, without making composure,
  // compassion and hustle useless or even intertwined"; "players above a 85 three should have a half court three shot tendency".
  // badges.js says who has what (0..1 each, read once per player). Here is what each one does, always on the shot's own numbers
  // (r.base, r.c), so the meter, the make chance and the computer's read of a shot all see the same thing.
  //   a late contest (a closeout): `clo`, 0..1, is how much his man had to run to get there. The Closeout Killer takes away up to
  //     half of that contest, the Closeout Artist puts up to 0.3 of it back. A man already on him is no closeout: neither counts
  //   the Clutch Gene: GENE_UP in the clutch window, GENE_WIN more on a shot that ties or wins it in the last 24 seconds
  //   composure and compassion do in a live game what they always did in a simmed one (the same numbers), badge or no badge
  var CLO_KILL = 0.5, CLO_ART = 0.3, GENE_UP = 0.04, GENE_WIN = 0.03, GENE_BALL = 1.8, HEAT_MAX = 4, RANGE_K = 0.45, USUAL3 = 0.022, USUAL2 = 0.009;
  MP._bdOn = function () { return !this.warm && !pcOf(this); };   // not at practice: the ratings you work on are your own
  // under pressure: [composure's part, the gene's part] for a shot worth pts
  MP._bigLift = function (p, pts, parts) {
    var m = this; if (m.street || m.allstar || !m._bdOn()) return parts ? [0, 0] : 0;
    var cl = m._clutch(), po = !!m.cfg.playoff, pr = po ? (cl ? 1.3 : 0.4) : cl ? 1 : 0, c = trait(p.pl, 'composure'), h = trait(p.pl, 'compassion');
    var mind = pr ? (c + Math.max(0, h - c) * 0.35 - 50) * 0.0012 * pr : 0, gene = 0, down = m.score[1 - p.team] - m.score[p.team];
    if (cl && bw(p, 'gene')) gene = GENE_UP + (m.clock <= 24 && down >= 0 && pts >= down ? GENE_WIN : 0);
    return parts ? [mind, gene] : mind + gene;
  };
  var bdEV = MP._shotEV;
  MP._shotEV = function (p, cb, kind) {
    var m = this, r = bdEV.call(m, p, cb, kind); if (!r || !m._bdOn()) return r;
    var A = p.act && p.act.type === 'shot' ? p.act : null, k = A ? A.kind : kind || (r.d < 1.6 ? 'layup' : 'jumper'), jump = k === 'jumper', cd = r.cd, b = 0, q = 1, on = [], stop = null, w, W;
    var add = function (id, v) { if (v > 0) { b += v; on.push([id, v]); } };
    if (jump && A && A.postShot) add('post', 0.045 * bw(p, 'post'));
    else if (jump && r.d > 3.4) {
      var c0 = A ? A.catchUp : (cb || 0) > 0, off = A ? !A.catchUp && (A.fade || A.offD) : (cb || 0) <= 0;
      if (c0) add('catch', 0.027 * bw(p, 'catch')); else if (off) add('creator', 0.03 * bw(p, 'creator'));
      if (r.three && r.d > 7.8) add('range', 0.07 * (Math.min(r.d, 13.5) - 7.8) * RANGE_K * bw(p, 'range'));
      if (r.three && Math.abs(p.z) > C3Z - 0.7 && Math.abs(p.x) > HX - 2.6) add('corner', 0.03 * bw(p, 'corner'));
      w = A && A.feeder; if (w) { W = 0.025 * bw(w, 'dimer'); if (W) { b += W; r.dimer = w; } }
      if (cd && A) {   // a man still running at him when he goes up, or who only got there after
        var clo = Math.max(A.clo || 0, 0);
        if (clo && r.c > 0.03) { W = CLO_KILL * bw(p, 'closeout') * clo; if (W) { q *= 1 - W; on.push(['closeout', W * r.c * r.kc * r.base]); } W = CLO_ART * bw(cd, 'artist') * clo; if (W) { q *= 1 + W; stop = 'artist'; } }
      }
    } else if (!jump && cd && r.c > 0.03) {
      w = k === 'dunk' ? 'poster' : 'acrobat'; W = (k === 'dunk' ? 0.3 : 0.26) * bw(p, w); if (W) { q *= 1 - W; on.push([w, W * r.c * r.kc * r.base]); }
      W = 0.22 * bw(cd, 'rim'); if (W && !r.trail) { q *= 1 + W; stop = 'rim'; }
    }
    if ((p.heat || 0) >= 2) add('heat', 0.009 * Math.min(p.heat, HEAT_MAX) * bw(p, 'heat'));
    var L = m._bigLift(p, r.three ? 3 : 2, true); b += L[0]; add('gene', L[1]);
    if (m.quarter >= 4 && !m.street && !m.allstar) b += (trait(p.pl, 'compassion') - 50) * 0.0005;   // tired legs, as in a simmed game
    r.bd = b; r.on = on; r.stop = stop;
    if (jump && r.d > 3.4) b -= r.three ? USUAL3 : USUAL2;   // what the badges of the men who take these shots add up to, taken back out: the league shoots what it shot
    if (!b && q === 1) return r;
    var hi = jump ? 0.93 : 0.95, was = clamp(r.base * (1 - r.kc * r.c) + r.cb, 0.04, hi);
    r.base += b; r.c *= q; if (r.cs != null) r.cs *= q;
    r.dp = clamp(r.base * (1 - r.kc * r.c) + r.cb, 0.04, hi) - was; r.p = clamp(r.p + r.dp, 0.04, 0.95); r.ev = r.p * (r.three ? 3 : 2);
    return r;
  };
  // what kind of look it was, settled as he goes up: off the catch or off the dribble, whose pass, and how far his man had to come
  var bdShoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this, hold = p.hold, drib = p.dribT, cd = e && e.cd, dd = cd ? dist(cd, p) : 9, vt = cd && dd > 0.05 ? ((cd.vx || 0) * (p.x - cd.x) + (cd.vz || 0) * (p.z - cd.z)) / dd : 0;
    var old = p.act, lead = m._assister(p), r0 = bdShoot.call(m, p, e, kind), A = p.act;
    if (!A || A === old || A.type !== 'shot' || A.kind !== 'jumper') return r0;
    A.catchUp = hold < 1 && !drib && !A.fade; A.offD = !A.catchUp; A.feeder = A.catchUp && lead ? lead : null;
    // running at him, or (on a catch) not there yet when he goes up
    A.clo = cd && !A.postShot ? Math.max(clamp((vt - 0.9) / 1.8, 0, 1), A.catchUp ? clamp((dd - 1.15) / 0.75, 0, 1) : 0) : 0;
    return r0;
  };
  // a shooter who doesn't mind a closeout takes a few more over one
  var bdLim = MP._openLim;
  MP._openLim = function (H, e) { return bdLim.call(this, H, e) + (H.hold < 1 && this._bdOn() ? 0.07 * bw(H, 'closeout') : 0); };
  // your meter: what a badge or the moment adds to the shot also makes the green bigger (or, with shaky nerves, smaller)
  var bdGW = MP.greenWindow;
  MP.greenWindow = function (kind) {
    var m = this, w = bdGW.call(m, kind), p = m.me, A = p && p.act; if (!p || !m._bdOn()) return w;
    var b = kind === 'ft' || (A && A.type === 'ft') ? m._bigLift(p, 1) : A && A.type === 'shot' ? (m._shotEV(p, 0, A.kind).bd || 0) : 0;
    return b ? clamp(w * clamp(1 + 4 * b, 0.75, 1.5), 0.025, 0.25) : w;
  };
  // the call-out: the badge that did the most on a make, or the defender's on a miss
  var bdRel = MP._releaseShot;
  MP._releaseShot = function (p) {
    var m = this, A = p.act, seen = null, ev0 = m._shotEV;
    m._shotEV = function () { var r = ev0.apply(m, arguments); if (!seen && arguments[0] === p) seen = r; return r; };   // the numbers this shot was judged on
    try { bdRel.call(m, p); } finally { delete m._shotEV; }
    var S = m.ball.shot; if (!A || !S || !seen || !seen.on) return;
    var best = null; seen.on.forEach(function (x) { if (x[1] >= 0.008 && (!best || x[1] > best[1] || x[0] === 'gene')) best = x[0] === 'gene' || !best || best[0] !== 'gene' ? x : best; });
    if (S.make && best) m._badge(p, best[0]);
    else if (S.make && seen.dimer && !best) m._badge(seen.dimer, 'dimer');
    else if (!S.make && seen.stop && seen.cd && S.c > 0.16) m._badge(seen.cd, seen.stop);
    if (S.make && best && best[0] === 'gene') S.gene = true;
  };
  MP._badge = function (p, id) {
    var B = BDG && BDG.BY_ID[id]; if (!B) return;
    var t = BDG.of(p.pl)[id] || 0; if (t) this._ev('badge', { id: id, tier: t, name: B.name, who: p.name, team: p.team, me: p.isMe && !this.autoMe });
  };
  // hot and cold: straight makes from the floor
  var bdLand = MP._shotLands;
  MP._shotLands = function () {
    var S = this.ball.shot, p = S && !S.ft ? S.by : null, r = bdLand.apply(this, arguments);
    if (p) { p.heat = S.make ? (p.heat || 0) + 1 : 0; if (S.gene) this._feed((p.isMe ? 'You have' : p.name + ' has') + ' the clutch gene. Nobody in the building is surprised.', p.team); }
    return r;
  };
  // ankle breakers: his moves look more real
  var bdFake = MP._hdlFake;
  MP._hdlFake = function (H, d) {
    var hd = H.hd, w = hd && this._bdOn() ? 0.2 * bw(H, 'ankles') : 0, s = hd && hd.sell;
    if (!w) return bdFake.apply(this, arguments);
    hd.sell = s + w; try { return bdFake.apply(this, arguments); } finally { hd.sell = s; }
  };

  // ---- the half-court three. Two times a man lets it go from out there:
  //   the quarter is running out. Nobody walks it up with a few seconds left, and whoever has it far from the rim at the end lets
  //     it fly: always when his team needs it, most of the time if he is that kind of shooter, seldom otherwise (it would only
  //     cost him his percentage)
  //   nobody picked him up. Now and then (LOGO_P a trip at a tendency of 100, more when he is hot, hardly ever while protecting a
  //     lead late) a man with the tendency (Three above 85) stops at the logo and shoots it, but not with a man up on him
  // The computer's shots only: your player's are yours.
  var LOGO_P = 0.11;
  function logoOf(p) { var v = p.tn ? +p.tn.logo : 0; return isFinite(v) ? v / 100 : 0; }
  MP._deepLook = function (T) {
    var m = this, off = m.off, H = m.ball.holder; if (!off || !H || H.team !== T.t || off.team !== T.t || m.street || m.allstar || !m._bdOn() || m.phase !== 'live' || !m.clockOn) return false;
    var hx = T.s * HX, left = m.clock, lead = m.score[T.t] - m.score[1 - T.t], late = m.quarter >= 4, sit = late && lead > 0;
    if (left < 7 && !sit && off.stage === 'advance') off.stage = 'push';
    if ((H.isMe && !m.autoMe) || H.act && H.act.type !== 'sizeup' && H.act.type !== 'signal' || H.postUp || H.plant || H.y > 0 || H.hold < 0.12 || H.drive && left > 1) return false;
    var d = dHoop(H, hx), v = logoOf(H), e;
    if (left < 1.5 && !sit && d > R3 + 1.2) {
      if (off.heave == null) { var need = late && lead <= 0 && lead >= -3; off.heave = need || m.R() < (v ? 0.55 + 0.45 * v : 0.12) ? 0.62 + 0.6 * m.R() : 0; }
      if (!off.heave || left > off.heave || left < 0.56) return false;
      H.drive = null; H.act = null; H.src = 'heave'; m._shoot(H, m._shotEV(H, 0, 'jumper'), 'jumper'); return true;
    }
    if (!v || left < 5 || m.shot < 6 || off.stage === 'action' && off.touches > 0 || T.s * H.x < -0.8 || d < R3 + 1.7) return false;
    if (off.logo == null) off.logo = m.R() < LOGO_P * Math.pow(v, 1.2) * ((H.heat || 0) >= 2 ? 1.8 : 1) * (late && lead > 0 && left < m.qlen * 0.35 ? 0.2 : 1) ? lerp(R3, HX, 0.62 + 0.36 * m.R()) : 0;
    if (!off.logo || d > off.logo) return false;
    e = m._shotEV(H, 0, 'jumper'); if (e.c > 0.2 || m._cProj(H, e) > 0.3) return false;   // his man is off him, or giving him the room nobody gives up closer in
    off.logo = 0; H.act = null; H.src = 'logo'; m._shoot(H, e, 'jumper'); return true;
  };
  var bdOff = MP._offense;
  MP._offense = function (T, D, dt) { if (this._deepLook(T)) return; return bdOff.apply(this, arguments); };

  // ------------------------------------------------------------------ v126 (Shine): THE FOUL YOU CAN SEE
  // "Make players fall the way they got fouled on shots, like if they go for a layup and get bumped from their left they tumble to
  // their left in motion, and if they get fouled and make it they get hyped for the and 1, stronger players dont fall that often if
  // it wasnt a foul with too much momentum but still flex after getting the and 1". One rule for everybody.
  //   the bump    where the man who fouled him is when the ball leaves his hand: which side of him, or square in front
  //   how hard    how fast they come together, how fast the shooter is going himself, and how far off the floor he is
  //   his grip    his own Strength, and his Strength against the other man's (_muscle). A strong man stays up through an ordinary
  //               bump and goes down when it is a hard one; a light one goes down most of the time
  // Then: he goes down on the side it came from, still carrying his drive, and slides (hard ones roll him over first), or takes a
  // stumble that way, or doesn't move at all. Hit square in the chest at no speed he sits down backwards.
  // If it went in he lets everybody know: on the floor, on his feet, or both. Strong men flex.
  // Only what you see: the call, the shot and the free throws are decided where they always were, and none of the game's dice are used.
  var HIT_SIDE = 1;                       // 1 he goes down toward the side the bump came from, -1 away from it
  var MINE = { down: 1, stagger: 1, hype: 1 }, HYPE_T = 1.25;
  Object.assign(NF, { flex: 4, flexone: 4, roar: 4, pump: 4, shoved: 2 });
  function vis(m) { var s = m.visS || (m.visS = 1 + Math.floor(Math.abs(m.all.reduce(function (t, p) { return t * 31 % 99991 + Math.abs(p.x) * 997 + (p.str || 60); }, 7)) % 2147483000)); return (m.visS = s * 16807 % 2147483647) / 2147483647; }
  function busy(p) { return !!(p.act && MINE[p.act.type]); }
  // how a bump on a shooter comes out: { fall, how, dir, hard, stag }
  MP._bumpOf = function (p, d) {
    var m = this, sp = hyp(p.vx, p.vz), f = sp > 1.2 ? unit2(p.vx, p.vz) : m._toRim(p), r = rightOf(f), n = unit2(d.x - p.x, d.z - p.z);
    var side = n[0] * r[0] + n[1] * r[1], front = n[0] * f[0] + n[1] * f[1], close = Math.max(0, (p.vx - d.vx) * n[0] + (p.vz - d.vz) * n[1]);
    var sd = Math.abs(side) > 1e-6 ? (side > 0 ? 1 : -1) : vis(m) < 0.5 ? 1 : -1;
    var imp = 0.5 * close + 0.32 * sp + 1.2 * Math.min(p.y, 1), grip = ((p.str || 60) - 60) / 36 + 0.5 * m._muscle(p, d);
    var pf = 1 / (1 + Math.exp(-(1.15 * (imp - 1.9) - 1.75 * grip))), hard = clamp((imp - 1.7) / 1.8, 0, 1), how = front > 0.55 && sp < 2.6 ? 1 : 0;
    var dir = how ? unit2(-n[0] + r[0] * sd * HIT_SIDE * 0.3, -n[1] + r[1] * sd * HIT_SIDE * 0.3) : [r[0] * sd * HIT_SIDE, r[1] * sd * HIT_SIDE];
    return { by: d, imp: imp, grip: grip, pf: pf, hard: hard, how: how, dir: dir, from: n, go: f, fall: vis(m) < pf, stag: vis(m) < clamp(0.75 - 0.5 * grip + 0.2 * (imp - 2), 0.08, 0.95), res: null, t: m.time };
  };
  var ftvRel = MP._releaseShot;
  MP._releaseShot = function (p) {
    var m = this, A = p.act; p.hit = null; ftvRel.call(m, p);
    var S = m.ball.shot; if (!A || !S || S.by !== p || !S.foul || !S.fouler || m.warm || Object.prototype.hasOwnProperty.call(m, '_foul')) return;   // (a flashback runs its own play)
    p.hit = m._bumpOf(p, S.fouler); p.hit.kind = S.kind;
  };
  // the moment of it: a few hundredths after the ball is gone
  MP._knock = function (p) {
    var m = this, K = p.hit, d = K.by, A = p.act, away = unit2(d.x - p.x, d.z - p.z), v = [p.vx, p.vz], h = 0.5 + 0.9 * K.hard;
    K.on = true; m._ev('knock', { who: p.name, by: d.name, team: p.team, fall: K.fall, hard: K.hard, me: p.isMe && !m.autoMe, byMe: d.isMe && !m.autoMe });
    d.vx += away[0] * (0.8 + h); d.vz += away[1] * (0.8 + h); if (d.y <= 0 && !(d.act && d.act.type === 'contest')) d.stun = Math.max(d.stun, 0.1 + 0.15 * K.hard);   // the man who hit him comes off it too
    if (!K.fall) return;
    if (K.how) { p.vx = v[0] * 0.15 + K.dir[0] * (1 + h); p.vz = v[1] * 0.15 + K.dir[1] * (1 + h); }
    else { p.vx = v[0] * 0.85 + K.dir[0] * h; p.vz = v[1] * 0.85 + K.dir[1] * h; }
    p.vy = Math.min(p.vy, 0.6); var air = Math.max(0.22, (p.vy + Math.sqrt(p.vy * p.vy + 2 * 13 * Math.max(0, p.y))) / 13);
    var roll = !K.how && K.hard > 0.45 && hyp(p.vx, p.vz) > 2.4 ? 3 : 0;
    p.act = { type: 'down', pose: 'fall', frame: 0, t: 0, st: 0, s: 0, how: K.how, roll: roll, air: air, lie: K.how ? 0.14 : 0.24 + 0.3 * K.hard, pdir: K.dir, hit: K, arm: '' };
    p.act.T = air + 0.16 + roll * 0.13 + p.act.lie + 0.3 + 0.4 + 0.5;
    p.fq = null; p.stun = 0;
  };
  // which one he does. Strong men flex; anybody else lets it out one way or another, a showman a little more often with one arm up
  MP._hypeOf = function (p) {
    var big = clamp(((p.str || 60) - 62) / 22, 0, 1), W = { flex: 0.25 + 2.2 * big, flexone: 0.45 + 0.6 * big + 0.3 * Math.max(0, tk(p, 'flashy')), roar: 0.7, pump: 0.8 * (1 - 0.7 * big) }, t = 0, k, x;
    for (k in W) t += W[k]; x = vis(this) * t; for (k in W) if ((x -= W[k]) <= 0) return k; return 'flex';
  };
  MP._hype = function (p, T) {
    var m = this, K = p.hit; p.act = { type: 'hype', pose: m._hypeOf(p), frame: 0, t: 0, T: T || HYPE_T }; if (K) K.hyped = true;
    p.vx *= 0.3; p.vz *= 0.3; m._ev('hype', { who: p.name, team: p.team, pose: p.act.pose, me: p.isMe && !m.autoMe });
  };
  // where he was told to go while he was busy
  function sendOn(m, p) { if (m.phase === 'ft' && m.ftS && m.ftS.set) { var a = {}; m.all.forEach(function (q) { a[q.id] = [q.tx, q.tz, q.gait, q.lookAt]; }); m._ftSpots(); m.all.forEach(function (q) { var o = a[q.id]; if (q !== p && o) { q.tx = o[0]; q.tz = o[1]; q.gait = o[2]; q.lookAt = o[3]; } }); } else setT(p, p.x, p.z, 'walk'); }
  MP._hitTick = function (p) {
    var m = this, K = p.hit, A = p.act; if (!K) return;
    if (m.phase === 'final' || m.phase === 'break' || m.phase === 'check' || m.time - K.t > 9) { if (!busy(p)) p.hit = null; return; }
    if (!K.on) { if (m.time - K.t >= (A && A.v94 ? 0.05 : 0.08)) m._knock(p); return; }
    if (A || p.y > 0) return;
    if (!K.fall && !K.stood) {      // he has come down on his feet
      K.stood = true; if (K.stag) { p.act = { type: 'stagger', pose: 'shoved', frame: 0, t: 0, T: 0.34 + 0.16 * K.hard, pdir: K.dir }; p.vx = p.vx * 0.5 + K.dir[0] * (1.1 + K.hard); p.vz = p.vz * 0.5 + K.dir[1] * (1.1 + K.hard); return; }
    }
    if (K.nc) { p.hit = null; m._beef(p, K); return; }      // v135 no whistle: play on
    if (K.res == null) return;      // it is still up there: he watches it
    if (K.res && !K.hyped) { m._hype(p); return; }
    p.hit = null; sendOn(m, p);
  };
  var ftvTick = MP.tick;
  MP.tick = function (dt) { var m = this, r = ftvTick.apply(m, arguments), i, L = m.all; for (i = 0; i < L.length; i++) if (L[i].hit) { var A = L[i].act; m._hitTick(L[i]); if (L[i].act !== A) m._anim(L[i], 0); } return r; };
  // how long each part of it takes. Nobody lies there when there was no whistle (v135)
  function downD(A) { var q = !!A.hit.nc; return [A.air, 0.16, A.roll * 0.13, A.lie * (q ? 0.4 : 1), q ? 0.22 : 0.3, A.hold || 0.35, q ? 0.36 : 0.5]; }
  var ftvAct = MP._act;
  MP._act = function (p, dt) {
    var m = this, A = p.act; if (!busy(p)) return ftvAct.call(m, p, dt);
    A.t += dt;
    if (A.type === 'stagger') { A.frame = A.t < A.T * 0.5 ? 1 : 0; if (A.t >= A.T) p.act = null; return; }
    if (A.type === 'hype') { A.frame = A.t < 0.13 ? 0 : 1 + Math.floor((A.t - 0.13) * 7) % 3; if (A.t >= A.T) p.act = null; return; }
    var K = A.hit, D = downD(A); A.s += dt;
    if (A.st === 5 && K.nc) A.hold = 0.08;
    if (A.st === 5 && !A.hold) {    // sitting there: did it go in?
      if (K.res == null && A.s < 1.6) return;
      A.hold = 0.3; A.s = 0;
      if (K.res) { A.arm = vis(m) < 0.3 + 0.5 * clamp(((p.str || 60) - 55) / 30, 0, 1) ? 'flex' : vis(m) < 0.75 ? 'yell' : ''; if (A.arm) { A.hold = 0.75; K.hyped = vis(m) < 0.35; m._ev('hype', { who: p.name, team: p.team, pose: A.arm, floor: true, me: p.isMe && !m.autoMe }); } }
      return;
    }
    if (A.s < D[A.st] || (A.st === 0 && p.y > 0)) return;
    A.s = 0; A.st++; if (A.st === 1) m._ev('down', { who: p.name, team: p.team, hard: K.hard, me: p.isMe && !m.autoMe });
    if (A.st === 2 && !A.roll) A.st = 3;
    if (A.st > 6) p.act = null;
  };
  // he goes where the bump and his own speed take him, and the floor stops him
  var ftvMove = MP._move;
  MP._move = function (p, dt) {
    var m = this, A = p.act; if (!busy(p)) return ftvMove.call(m, p, dt);
    var sp = hyp(p.vx, p.vz), air = p.y > 0 || (A.type === 'down' && A.st === 0), dec = air ? 0.6 : A.type === 'down' ? (A.st === 2 ? 4 : A.st < 5 ? 6.5 : 12) : A.type === 'stagger' ? 5 : 14, k = sp > 0 ? Math.max(0, sp - dec * dt) / sp : 0;
    p.vx *= k; p.vz *= k; p.x += p.vx * dt; p.z += p.vz * dt;
    var slip = A.type === 'down' ? (m.phase === 'live' ? 0 : 0.3) : -0.25, X = BASE + slip, Z = SIDE + slip;   // (he slides over the line once it is dead)
    if (Math.abs(p.x) > X) { p.x = p.x < 0 ? -X : X; p.vx = 0; } if (Math.abs(p.z) > Z) { p.z = p.z < 0 ? -Z : Z; p.vz = 0; }
    if (p.y > 0 || p.vy > 0) { p.vy -= 13 * dt; p.y = Math.max(0, p.y + p.vy * dt); if (p.y <= 0) p.vy = 0; }
    if ((A.type === 'down' && A.st >= 4) || A.type === 'hype') {   // up the floor, at everybody watching
      var a = Math.atan2(p.fz, p.fx), da = Math.atan2(-p.z * 0.3, -m.teams[p.team].s * 3) - a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      a += clamp(da, -9 * dt, 9 * dt); p.fx = Math.cos(a); p.fz = Math.sin(a);
    }
    p.going = false; p.hist.push(p.x, p.z); if (p.hist.length > HISTN) p.hist.splice(0, 2);
  };
  // the moment he is in, for whoever draws him (HR.Sprites.tumble)
  var ftvAnim = MP._anim;
  MP._anim = function (p, dt) {
    var m = this, A = p.act, K = p.hit; ftvAnim.call(m, p, dt); p.tq = null;
    if (A && A.type === 'down') {
      var D = downD(A), st = A.st; D[2] = 0.13; D[5] = 1;
      p.fq = null; p.pose = 'fall'; p.frame = st < 5 ? Math.min(4, st + 1) : 5; p.pdir = A.pdir;
      p.tq = { how: A.how, st: st, r: st === 5 ? A.s * 5.5 : A.s / D[st], arm: A.arm, dir: A.pdir, from: A.how ? null : [K.from[0] * HIT_SIDE, K.from[1] * HIT_SIDE], go: K.go, up: K.res || K.nc ? 1 : 0, dunk: K.kind === 'dunk' ? 1 : 0 };
    } else if (K && K.on && !K.fall && p.fq && p.fq.st >= 2 && p.fq.st !== 3) p.fq.lean = clamp(m._sideOf(p, K.dir) * (0.35 + 0.5 * K.hard) * clamp((m.time - K.t) / 0.12, 0, 1), -1, 1);   // he felt it
  };
  // nobody stands on him: a man on the floor is stepped round, and whoever is on the spot he slides into gives way
  var ftvSep = MP._separate;
  MP._separate = function () {
    ftvSep.call(this); var m = this, L = m.all, dead = m.phase !== 'live', i, j, p, q, dx, dz, d, o, R = dead ? 1.15 : 0.72, s;
    for (i = 0; i < L.length; i++) { p = L[i]; if (!p.hit || !p.act || !(p.act.type === 'down' || (dead && p.act.type === 'hype'))) continue;
      s = m.teams[p.team].s;
      for (j = 0; j < L.length; j++) {
        q = L[j]; if (q === p || q.y > 0.5 || down(q)) continue; dx = q.x - p.x; dz = q.z - p.z; d = hyp(dx, dz);
        if (d < R) { if (d < 1e-3) { dx = -p.hit.dir[0]; dz = -p.hit.dir[1]; d = 1; } o = Math.min(dead ? 0.03 : 0.06, R - d); q.x += dx / d * o; q.z += dz / d * o; }
        else if (dead && -dx * s > 0 && -dx * s < 2.6 && Math.abs(dz) < 1) q.z += (dz >= 0 ? 1 : -1) * 0.025;   // they give him room up the floor
        else continue;
        if (!q.oob) { q.x = clamp(q.x, -BASE + 0.25, BASE - 0.25); q.z = clamp(q.z, -SIDE + 0.25, SIDE - 0.25); }
      } }
  };
  // a whistle doesn't stand him up
  ['_stopAll', '_inbound', '_stTake', '_stFinal', '_endPeriod'].forEach(function (k) {
    var f = MP[k];
    MP[k] = function () {
      var m = this, on = m.all.filter(busy).map(function (p) { return [p, p.act]; }), r = f.apply(m, arguments);
      on.forEach(function (u) { if ((!u[0].act || k === '_stFinal') && m.ball.holder !== u[0]) u[0].act = u[1]; });
      if (k === '_stTake' && m._stCheck) m.all.forEach(function (p) { var K = p.hit; if (!K) return; var A = p.act, left = A && A.type === 'down' ? A.T - A.t : K.fall && !K.on ? 2.6 : 0.3; m._stCheck.at = Math.max(m._stCheck.at, m.time + left + (K.res ? HYPE_T : 0) + 0.2); });   // in the park he gets his moment before the check
      return r;
    };
  });
  var ftvLand = MP._shotLands;
  MP._shotLands = function () { var S = this.ball.shot, p = S && !S.ft ? S.by : null, K = p && p.hit; if (K) K.res = S.make ? 1 : 0; return ftvLand.apply(this, arguments); };
  // the line waits for him
  var ftvReady = MP._ftReady;
  MP._ftReady = function () { var m = this, on = m.ftS && m.ftS.by; return on && (busy(on) || on.hit) && (!m.adm || m.adm.total < 12) ? false : ftvReady.call(m); };

  // ------------------------------------------------------------------ v128 (Shine): THE JUMPSHOT, AND SHOTS OFF THE RUN
  // "smoother more realistic jumpshot animation and make it look more realistic when shooting off the run, right now the momentum
  // stays but its still the same jumpshot animation". Only what you see: when it goes up, when it leaves and whether it drops are
  // decided where they always were. p.jq is the moment he is in, for whoever draws him (HR.Sprites.jumper): two clocks, his legs
  // (tl) and his arms (ta), in seconds of a usual jumper, because it can leave his hand early or late in the same jump. One rule
  // for everybody, from his height, his speed and the way he was going when he picked the ball up.
  var J_UP = 0.24, J_OUT = 0.52, J_DOWN = 0.76, J_END = 1.32, RUNP = { dribwalk: 1, dribrun: 1, run: 1, sprint: 1, walk: 1, jog: 1, drive: 1 }, DRIB = { dribble: 1, dribwalk: 1, dribrun: 1, handle: 1, drive: 1, drivef: 1, cross: 1, hesi: 1, stepback: 1, sizeup: 1, signal: 1 };
  // o: t how long he has been in it, up when he leaves the floor (null: he stays on it), out when the ball should leave his hand,
  // rel it has left, g the pull that brings him down
  function jumpClock(p, J, o, dt) {
    if (o.up == null) {         // a free throw: he sits into it, waits, and goes
      if (!o.rel) J.ta = J.tl = o.t < 0.45 ? o.t / 0.45 * 0.1 : Math.min(0.44, 0.1 + (o.t - 0.45) * 2.2);
    } else {
      if (!J.up && !(o.t >= o.up && (p.y > 0 || p.vy > 0))) J.tl = Math.min(1, o.t / o.up) * J_UP;
      else {
        if (!J.up) { J.up = o.t; J.air = Math.max(0.2, 2 * (p.vy + o.g * dt) / o.g); }
        if (J.land == null && p.y <= 0 && o.t > J.up + 0.1) J.land = o.t;
        J.tl = J.land == null ? J_UP + (J_DOWN - J_UP) * Math.min(1, (o.t - J.up) / J.air) : J_DOWN + o.t - J.land;
      }
      if (!o.rel) J.ta = o.t < o.up ? o.t / o.up * J_UP : Math.min(J_OUT - 0.015, J_UP + (J_OUT - J_UP) * (o.t - o.up) / Math.max(0.05, o.out - o.up));
    }
    if (o.rel) {   // let go short of the top: the arm still goes all the way through, only quicker
      if (J.t1 == null) J.t1 = J.ta; J.ta += dt * (J.ta < J_OUT ? Math.max(1, (J_OUT - J.t1) / 0.06) : 1); if (o.up == null) J.tl = J.ta;
    }
    J.ta = Math.min(J.ta, J_END); J.tl = Math.min(J.tl, J_END);
    return p.jq = { tl: J.tl, ta: J.ta, run: J.run || 0, go: J.go || null, back: J.back || 0, ft: o.up == null ? 1 : 0, drib: J.drib || 0, first: J.first || 0, ball: o.rel ? 0 : 1 };
  }
  // where the ball is in his hands at that moment (the same points HR.Sprites draws it at): along his right, out in front, off the floor
  function jumpHand(hIn, ta) {
    var A = 21 + (hIn - 78) * 0.45, k = clamp(ta, 0.24, J_OUT), up = k < 0.34 ? lerp(0.1, 0.6, (k - 0.24) / 0.1) : k < 0.42 ? lerp(0.6, 0.78, (k - 0.34) / 0.08) : lerp(0.78, 1.18, (k - 0.42) / 0.1);
    return [0.39 * A * PXM, 0.34 * A * PXM, (hIn - 32.5 + up * A) * PXM];
  }
  Match.jumpClock = jumpClock; Match.jumpHand = jumpHand;
  // and how far that is from where the engine starts the flight: the picture of the ball starts in his hand and is back on its line at the rim (shot.off, scene.js)
  function fromHand(p, b, ta) { var H = jumpHand(p.hIn || 78, ta), r = rightOf([p.fx, p.fz]); b.shot.off = [p.x + p.fx * H[1] + r[0] * H[0] - b.x, p.y + H[2] - b.y, p.z + p.fz * H[1] + r[1] * H[0] - b.z]; }
  var jsRel = MP._releaseShot;
  MP._releaseShot = function (p) {
    var A = p.act, J = A && A.js; jsRel.call(this, p);
    if (J && A.kind === 'jumper' && !A.hook && this.ball.shot && this.ball.shot.by === p) fromHand(p, this.ball, J.ta);
  };
  var jsFt = MP._ftRelease;
  MP._ftRelease = function (p) { var J = p.act && p.act.js; jsFt.call(this, p); if (J && this.ball.shot && this.ball.shot.ft) fromHand(p, this.ball, J.ta); };
  var jsAnim = MP._anim;
  MP._anim = function (p, dt) {
    var m = this, A = p.act, was = p.pose, fx0 = [p.fx, p.fz], hand = (p.out || p.hand || 1) < 0 ? -1 : 1, ph = ((p.phase || 0) % 1 + 1) % 1; jsAnim.call(m, p, dt); p.jq = null;
    if (!A || p.act !== A || p.tq) return;
    if (A.type === 'ft') { jumpClock(p, A.js || (A.js = {}), { t: A.t, up: null, rel: A.rel }, dt); return; }
    if (A.type !== 'shot' || A.kind !== 'jumper' || A.hook) return;
    var gT = A.gT || J_UP, J = A.js;
    if (!J) {
      J = A.js = { drib: DRIB[was] ? hand : 0, back: A.fade ? 1 : 0, first: ph < 0.5 ? 1 : 0 };
      var v = A.dv && !A.fade ? hyp(A.dv[0], A.dv[1]) : 0;
      if (v > 0.8) {   // the floor he will cover before he goes up, in his own leg lengths, and which foot he plants last: the one on the side he is going
        J.go = [A.dv[0] / v, A.dv[1] / v]; J.run = v * (1 - Math.exp(-2.2 * gT)) / 2.2 / ((15 + Math.round(((p.hIn || 78) - 64) * 0.6)) * PXM);
        var f = A.face || [p.fx, p.fz], sd = J.go[0] * -f[1] + J.go[1] * f[0]; if (Math.abs(sd) > 0.35) J.first = sd > 0 ? 1 : 0;
      }
    }
    var q = jumpClock(p, J, { t: A.t, up: gT, out: A.relT || J_OUT, rel: A.rel, g: 20 }, dt), to = m._toRim(p);
    // squaring up: his shoulders come round to the rim over the gather, and out of the post the whole man turns, over the shoulder
    // away from the nearest defender, and is still finishing it on the way up
    if (J.a0 == null) {
      J.a0 = Math.atan2(fx0[1], fx0[0]);
      if (J.run > 0.3 && RUNP[was]) { J.a0 = Math.atan2(J.go[1], J.go[0]); var d0 = angTo(J.a0, to); if (Math.abs(d0) > 2) J.a0 += d0 > 0 ? d0 - 2 : d0 + 2; }   // v131 he comes in facing the way he runs, and the turn carries on up into the air
      J.da = angTo(J.a0, to);
      if (Math.abs(J.da) > 2.4) { var n = null, nd = 9; m.all.forEach(function (d) { var l = d.team !== p.team ? hyp(d.x - p.x, d.z - p.z) : 9; if (l < nd) { nd = l; n = d; } }); var sg = n ? (n.x - p.x) * -to[1] + (n.z - p.z) * to[0] : 0; J.sg = Math.abs(sg) > 0.1 ? (sg > 0 ? -1 : 1) : hand; }
    }
    var da = angTo(J.a0, to); if (J.sg && da * J.sg < 0) da += J.sg * 2 * Math.PI;
    var tr = J.run > 0.3 && !J.sg, u = clamp(q.tl / (tr ? lerp(J_UP, 0.47, clamp(Math.abs(J.da) / 0.9, 0, 1)) : Math.abs(J.da) > 1.6 ? 0.38 : J_UP), 0, 1), an = J.a0 + da * (tr ? (u + Math.sin(u * Math.PI / 2)) / 2 : u * u * (3 - 2 * u)); q.face = [Math.cos(an), Math.sin(an)];
  };
  function angTo(a, f) { var d = Math.atan2(f[1], f[0]) - a; return Math.atan2(Math.sin(d), Math.cos(d)); }

  // ------------------------------------------------------------------ v134 (Shine): PASSES YOU CAN SEE, SHOT FAKES, THE PASS OUT OF A JUMPER
  // "make fancy passes ... for a pass or zip thats to an open man or cutter make their be flashier passes like no looks behind the backs
  // and one hand passes like lamelo, they should make sense depending on where the person their passing to is, also add passing out of a
  // jumpshot, pumpfakes". p.mq is the moment he is in, for whoever draws him (HR.Sprites.move): which move, how far into it, which hand,
  // which way his chest points and how far round from there it is going.
  // How a pass is thrown is only what you see: who it goes to, how long it takes and whether it is picked off are decided where they
  // always were. The wind-up comes out of the time the pass already takes. One rule for everybody:
  //   an ordinary pass         two hands from the chest, over the top when it is far, off the floor through traffic, one hand the length of it
  //   an open man or a cutter  a passer with some flair in him shows it, and where the man is picks how: in front of him one hand whipped off
  //                            the dribble, out to the side a no-look or round his back, behind him dropped off his hip without turning
  // (none of the game's dice are used for that: vis)
  var PASS = {   // at: when it leaves his hand in the drawing   w: the wind-up, seconds   h: where the ball leaves (his right, in front, up, in arm lengths)
    chest: { at: 0.16, end: 0.62, w: 0.09, h: [0, 1, -0.12] }, bounce: { at: 0.17, end: 0.62, w: 0.1, h: [0.02, 0.92, -0.62], floor: 1 }, over: { at: 0.18, end: 0.66, w: 0.12, h: [0, 0.62, 0.86] },
    long: { at: 0.2, end: 0.78, w: 0.17, h: [0.36, 0.62, 0.86], one: 1 }, whip: { at: 0.16, end: 0.66, w: 0.1, h: [0.42, 0.94, -0.14], one: 1, aim: 0.7 }, nolook: { at: 0.16, end: 0.8, w: 0.11, h: [0.86, 0.5, -0.2], one: 1, aim: 0.45, eye: 1 },
    back: { at: 0.2, end: 0.72, w: 0.15, h: [-0.48, -0.42, -0.62], one: 1, eye: 1 }, drop: { at: 0.17, end: 0.66, w: 0.11, h: [0.52, -0.78, -0.5], one: 1, eye: 1 }, jpass: { at: 0.14, end: 0.8, w: 0.09, h: [0.26, 0.9, 0.36], one: 1, aim: 0.8 }
  }, CATCH = { at: 0.24, end: 0.56 }, FANCY = { whip: 1, nolook: 1, back: 1, drop: 1 };
  Match.PASS = PASS;
  // a point in his own terms (arm lengths from between his shoulders) on the floor of the game
  function handAt(p, f, h, mir) { var H = p.hIn || 78, A = (21 + (H - 78) * 0.45) * PXM, r = rightOf(f); return [p.x + r[0] * h[0] * mir * A + f[0] * h[1] * A, (p.y || 0) + Math.max(0.2, (H - 34) * PXM + h[2] * A), p.z + r[1] * h[0] * mir * A + f[1] * h[1] * A]; }
  function rot(f, a) { var c = Math.cos(a), s = Math.sin(a), r = rightOf(f); return [f[0] * c + r[0] * s, f[1] * c + r[1] * s]; }   // a > 0 toward his right
  function toward(p, q) { var u = unit2(q.x - p.x, q.z - p.z); return u[0] || u[1] ? u : [p.fx, p.fz]; }
  function aimOf(f, d) { var r = rightOf(f); return Math.atan2(d[0] * r[0] + d[1] * r[1], d[0] * f[0] + d[1] * f[1]); }
  // how he gives it to him. f: the way he is facing, hand: the one the ball is in (0 both)
  MP._passStyle = function (a, b, kind, f, hand) {
    var m = this, d = dist(a, b), aim = aimOf(f, toward(a, b)), aa = Math.abs(aim), side = aim > 0 ? 1 : -1, off = m.off, L = m._opp(a).p;
    if (a.y > 0.05) return { k: 'jpass', hand: hand || 1 };
    if (kind === 'check' || kind === 'feed') return { k: 'chest', hand: 1 };
    if (kind === 'inbound') return { k: d > 8 ? 'over' : 'chest', hand: 1 };
    if (kind === 'lob') return { k: 'over', hand: 1 };
    var cut = b.cutT > 0 || (b.dumpT && m.time - b.dumpT < 0.05) || (off && off.rollTo === b && m.time < off.rollUntil), open = cut || kind === 'kick' || m._openness(b) > 2.2;
    var flair = clamp(0.6 + (g(a.a, 'pass') - 72) / 55 + 0.22 * tk(a, 'flashy') + 0.25 * bw(a, 'dimer'), 0.12, 0.95);
    if (open && kind !== 'outlet' && vis(m) < flair) {
      if (aa < 0.75) return { k: 'whip', hand: hand || side };
      if (aa < 2.3 && d < 8) return hand === -side || (!hand && vis(m) < 0.5) ? { k: vis(m) < 0.8 && d < 7 ? 'back' : 'nolook', hand: 0, side: side } : { k: 'nolook', hand: 0, side: side };
      if (aa >= 2.3 && d < 6) return { k: 'drop', hand: hand || side };
      return { k: 'whip', hand: side };
    }
    if (d > 12) return { k: 'long', hand: hand || 1 };
    if (d > 7.5) return { k: 'over', hand: 1 };
    // somebody's hands are in the way of a flat one: off the floor, under them
    var low = d > 2.4 && (b.post || L.some(function (o) { var t = segT(o.x, o.z, a.x, a.z, b.x, b.z); return t.d < 1 && t.t > 0.12 && t.t < 0.9; }));
    return { k: low ? 'bounce' : 'chest', hand: 1 };
  };
  var psPass = MP._passTo;
  MP._passTo = function (a, b, kind) {
    var m = this, f = a ? [a.fx, a.fz] : null, hand = a && (a.dribT || a.drive || a.ai) ? ((a.out || a.hand || 1) < 0 ? -1 : 1) : 0, st = a && b && kind !== 'tip' ? m._passStyle(a, b, kind, f, hand) : null, r = psPass.apply(m, arguments), P = m.ball.pass;
    if (!st || !P || P.from !== a) return r;
    var S = PASS[st.k], aim = aimOf(f, toward(a, b)); if (!st.hand) st.hand = st.k === 'back' ? -st.side : st.side;
    a.pz = P.z = { k: st.k, hand: st.hand, t: 0, w: 0, P: P, to: b, f0: f, f: f, fancy: !!FANCY[st.k], eye: S.eye ? (st.k === 'nolook' ? rot(f, -st.hand * 0.9) : f) : null };
    // how far round he turns for it: square to an ordinary one; a no-look, one behind him or behind his back he throws from where he stands
    var keep = st.k === 'nolook' ? st.hand * 1.25 : st.k === 'back' ? -st.hand * 1.45 : st.k === 'drop' ? st.hand * 2.75 : st.k === 'whip' ? clamp(aim, -0.5, 0.5) : st.k === 'jpass' ? clamp(aim, -0.9, 0.9) : 0;
    a.pz.keep = keep; a.pz.d0 = aim - keep; return r;
  };
  // the ball between his hand and the other man's: { x, y, z, hid } (hid: it is drawn in somebody's hands)
  MP.passView = function (back) {
    var m = this, P = m.ball.pass, z = P && P.z; if (!z || m.ball.st !== 'pass' || !z.s) return null;
    var t = P.t - (back || 0); if (t < z.w) return { x: z.s[0], y: z.s[1], z: z.s[2], hid: true };
    var u = clamp((t - z.w) / Math.max(0.01, P.T - z.w), 0, 1), q = P.to, f = toward(q, P.from), C = P.pick ? [m.ball.x, 1.2, m.ball.z] : handAt(q, f, [0, 0.94, -0.18], 1), e = u, y;
    var x = lerp(z.s[0], C[0], e), Z = lerp(z.s[2], C[2], e), d = hyp(C[0] - z.s[0], C[2] - z.s[2]);
    if (PASS[z.k].floor) { var n = 0.6; y = e < n ? lerp(z.s[1], 0.13, Math.pow(e / n, 1.15)) : 0.13 + (C[1] - 0.13) * (1 - Math.pow(1 - (e - n) / (1 - n), 1.6)); }
    else y = lerp(z.s[1], C[1], e) + 4 * e * (1 - e) * (P.lob ? Math.max(0.4, P.apex - (z.s[1] + C[1]) / 2) : clamp((d - 3) * 0.055, 0.04, z.k === 'long' ? 1.1 : 0.5) * clamp(P.apex / 1.4, 0.7, 1.6));
    return { x: x, y: y, z: Z, hid: false };
  };
  // ---- the shot fake. He brings it up like he means it and pulls it back down. The man on him goes for it or he doesn't: how good a
  // shooter it is from there, whether his man is close enough to be bothered, against P DEF and Basketball IQ, and less every time he sees it
  var PUMP_T = 0.44;
  MP._bitePump = function (p) {
    var m = this, any = null, e = m._shotEV(p, 0), thr = clamp(((e.three ? g(p.a, 'three') : e.d > 2.6 ? g(p.a, 'mid') : g(p.a, 'layup')) - 68) / 30, -0.8, 1);
    m._opp(p).p.slice().sort(function (a, b) { return dist(a, p) - dist(b, p); }).forEach(function (o, i) {
      var d = dist(o, p), A = o.act, mine = A && A.type === 'contest' && !A.jumped; if (d > 3.2 || o.y > 0 || o.stun > 0 || (A && !mine)) return;
      if (o.isMe && !m.autoMe) return;   // you decide that for yourself
      var vt = (o.vx * (p.x - o.x) + o.vz * (p.z - o.z)) / (d || 1), seen = o.pumpBy === p && m.time - o.pumpAt < 6 ? 0.45 : 1; o.pumpBy = p; o.pumpAt = m.time;
      var pr = clamp((0.4 + 0.26 * thr + 0.09 * clamp(vt, 0, 4) - (g(o.a, 'perD') - 70) / 90 - 0.28 * o.mind + 0.14 * tk(o, 'block')) * seen * (d > 2.3 ? 0.6 : 1) * (any ? 0.25 : i ? 0.6 : 1), 0.02, 0.85);   // one man leaves his feet for it, hardly ever two
      if (m.R() < pr) { o.act = { type: 'contest', pose: 'reach', t: 0, T: 0.66, frame: 0, jumpAt: 0.05 + 0.3 * o.react, bit: true }; if (!(o.biteRec > 0)) o.react += 0.2; o.biteRec = Math.max(o.biteRec || 0, 0.75); any = any || o; }
      else if (mine) o.act = null;
    });
    return any;
  };
  MP._pump = function (p, o) {
    var m = this; p.act = Object.assign({ type: 'pump', pose: 'triple', frame: 0, t: 0, T: PUMP_T, seen: false }, o || {}); p.pumpT = m.time;
    m._ev('move', { team: p.team, who: p.name, me: p.isMe && !m.autoMe, move: 'pumpfake', label: 'SHOT FAKE' });
  };
  // you: a tap of SHOOT (up and let go before he has left the floor) is the fake; holding it is the shot
  MP.pumpFake = function () {
    var m = this, me = m.me, A = me && me.act; if (!A || m.autoMe || m.warm || m.contest || A.type !== 'shot' || A.kind !== 'jumper' || !A.user || A.rel || A.jumped || A.hook || A.fade || A.t > 0.19 || m.ball.holder !== me) return false;
    m._pump(me, { t: Math.min(A.t, 0.12), user: true, js: A.js }); return true;
  };
  var psAct = MP._act;
  MP._act = function (p, dt) {
    var m = this, A = p.act;
    if (A && A.type === 'pump') {
      A.t += dt; setT(p, p.x, p.z, 'walk'); p.lookAt = { x: m.teams[p.team].s * HX, z: 0 }; p.faceLook = true;
      if (!A.seen && A.t >= 0.15) { A.seen = true; A.got = m._bitePump(p); }
      if (A.t < A.T) return; p.act = null; p.hold = Math.max(p.hold, 0.3); if (A.user || m.ball.holder !== p || m.phase !== 'live') return;
      var T = m.teams[p.team], hx = T.s * HX;
      if (A.co && !A.got && A.co.act == null) { if (!(A.co.biteRec > 0)) A.co.react += 0.2; A.co.biteRec = 0.45; setT(A.co, A.co.x + A.co.vx * 0.3, A.co.z + A.co.vz * 0.3, 'run'); }   // he was flying at him: even a man who stays down has to stop
      if ((A.got || A.co) && m._driveLane(p, hx) && (A.co || m.R() < 0.6)) { if (m._aiCtl(p)) m._aiStart(p, true); else m._startDrive(T, p); }
      else if (A.got) { p.pumpT = m.time; m._shoot(p, m._shotEV(p, 0), 'jumper'); }
      else p.think = Math.max(p.think || 0, 0.05);
      return;
    }
    // v136 (Shine: "if there mid jumpshot and there completely smothered by a jump contest and someones open, if theyre iq and pass rating
    // is decent enough theyll attempt to pass out of the jumpshot, shouldnt be too rare"): he goes up, somebody comes up with him, and until it
    // leaves his hand he can still give it to an open man (you do it yourself: PASS while he is up)
    if (A && A.type === 'shot' && A.kind === 'jumper' && !A.hook && !A.rel && !A.jpC && A.jumped && A.t > (A.relT || 0.52) - 0.24 && !(p.isMe && !m.autoMe) && !m.warm && !m.street && !m.contest && m.phase === 'live' && m.shot > 1.8 && m.clock > 1.8) {
      var ev = m._shotEV(p, 0, 'jumper');
      if (m._smothered(p, ev)) {
        A.jpC = 1; var to = m._outlet(p, ev);
        if (to && m.R() < clamp(0.42 + 0.3 * p.mind + (g(p.a, 'pass') - 70) / 75 + 0.15 * tk(p, 'share'), 0.04, 0.72)) { m._jumpPass(p, to); return; }
      }
    }
    return psAct.call(m, p, dt);
  };
  // all over his shot: a man up in the air with him, right on him
  MP._smothered = function (p, e) { return e.c > 0.45 && this._opp(p).p.some(function (o) { return o.y > 0.1 && dist(o, p) < 1.5; }); };
  // the man to give it to from up there: open, nobody in the way, and a better look than the one he has (or all the room in the world)
  MP._outlet = function (p, e) {
    var m = this, best = null, bv = -1; m.teams[p.team].p.forEach(function (q) {
      if (q === p || q.act || q.oob || q.stun > 0 || dist(p, q) < 1.8) return; var o = m._openness(q); if (o < 1.9 || !m._laneClear(p, q)) return;
      var v = m._shotEV(q, 0.2).ev; if (v < e.ev + 0.05 && o < 3) return; v += clamp((o - 2) * 0.08, 0, 0.25); if (v > bv) { bv = v; best = q; }
    }); return best;
  };
  MP._jumpPass = function (p, to) {
    var m = this; p.act = null; p.jq = null; p.src = null; m._passTo(p, to, 'kick'); m._ev('jumppass', { who: p.name, to: to.name, team: p.team, me: p.isMe && !m.autoMe });
  };
  var psCmd = MP.command;
  MP.command = function (cmd, arg) {
    var m = this, me = m.me, A = me && me.act, to;
    if (cmd === 'pass' && A && A.type === 'shot' && A.kind === 'jumper' && !A.rel && A.user && !m.autoMe && !m.warm && m.ball.holder === me) { to = m.teams[me.team].p[arg]; if (!to || to === me) return false; m._jumpPass(me, to); return true; }
    return psCmd.apply(m, arguments);
  };
  // the computer uses the fake too: a hand near him, or somebody flying at him, and a second to do it in
  var psShoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this;
    if (!(p.isMe && !m.autoMe) && !m.warm && !m.contest && m.ball.holder === p && m.phase === 'live' && !p.act && e && e.d > 2.7 && (kind || 'jumper') === 'jumper' && !p.post && !p.postUp && !p.finishNow && hyp(p.vx, p.vz) < 1.5 && m.shot > 3 && m.clock > 4 && m.time - (p.pumpT || -99) > 9 && !(p.src === 'heave' || p.src === 'logo')) {
      var near = false; m._opp(p).p.forEach(function (o) { var d = dist(o, p), vt = (o.vx * (p.x - o.x) + o.vz * (p.z - o.z)) / (d || 1); if (d < 2.1 || (d < 4 && vt > 1.8)) near = true; });
      if (near && m.R() < clamp(0.13 + 0.12 * p.mind + (g(p.a, 'dribble') - 72) / 250, 0.03, 0.3)) { p.drive = null; m._pump(p); return; }
    }
    return psShoot.apply(m, arguments);
  };
  var psAnim = MP._anim;
  MP._anim = function (p, dt) {
    var m = this, A = p.act, b = m.ball, z = p.pz; psAnim.call(m, p, dt); p.mq = null;
    if (A && A.type === 'pump' && p.act === A) {
      var J = A.js || (A.js = { drib: p.dribT ? ((p.out || p.hand || 1) < 0 ? -1 : 1) : 0, first: 1 }), t = A.t, up = t < 0.17 ? t / 0.17 : t < 0.23 ? 1 : 1 - (t - 0.23) / (A.T - 0.23); up = clamp(up, 0, 1); up = up * up * (3 - 2 * up);
      var a0 = J.a0 != null ? J.a0 : (J.a0 = Math.atan2(p.fz, p.fx)), u = clamp(t / 0.16, 0, 1); a0 += angTo(a0, m._toRim(p)) * u * u * (3 - 2 * u);
      p.jq = { tl: 0.19 * up + 0.02 * (1 - up), ta: 0.37 * up, run: 0, go: null, back: 0, ft: 0, drib: t < 0.17 ? J.drib : 0, first: J.first || 0, ball: 1, face: [Math.cos(a0), Math.sin(a0)] }; return;
    }
    if (z) {
      var S = PASS[z.k]; z.t += dt; if (!z.w) z.w = Math.min(S.w, 0.42 * z.P.T);
      var over = p.tq || p.jq || p.fq || p.stun > 0 || (A && A.type !== 'pose') || (z.t > z.w && b.holder === p) || (z.t < z.w && b.holder !== p && b.st !== 'pass'), tt = z.t < z.w ? z.t / z.w * S.at : S.at + z.t - z.w;
      if (over || tt >= S.end) p.pz = null;
      else {
        var u2 = clamp(z.t / Math.max(z.w * 1.25, 0.08), 0, 1), f = rot(z.f0, z.d0 * u2 * u2 * (3 - 2 * u2)), un = clamp((tt - S.at - 0.16) / (S.end - S.at - 0.16), 0, 1); if (un > 0) f = rot(f, aimOf(f, [p.fx, p.fz]) * un);   // and then he is back to playing
        z.f = f; if (z.t < z.w || !z.s) z.s = handAt(p, f, S.aim ? turned(S.h, z.keep * z.hand * S.aim) : S.h, z.hand);
        p.mq = { k: z.k, t: tt, hand: z.hand, aim: S.aim ? z.keep : 0, face: f, eye: tt < S.at + 0.36 ? z.eye : null, air: z.k === 'jpass' && p.y > 0 ? 1 : 0, ball: z.t < z.w ? 1 : 0 }; return;
      }
    }
    // it is coming to him: his hands go out for it, and he pulls it in
    var P = b.st === 'pass' ? b.pass : null;
    if (P && P.to === p && !P.lob && P.kind !== 'tip' && !A && !p.tq && !(p.y > 0) && P.T - P.t < CATCH.at) p.cz = { t: CATCH.at - (P.T - P.t), P: P, f: toward(p, b) };
    else if (p.cz) {
      p.cz.t += dt; var C = p.cz; if (b.holder !== p && C.t > CATCH.at + 0.05 || A || p.tq || p.jq || p.fq || p.stun > 0 || C.t >= CATCH.end || (C.t > CATCH.at + 0.12 && (p.dribT || p.drive || hyp(p.vx, p.vz) > 2.6))) p.cz = null;
    }
    if (p.cz) { var c = p.cz, w = clamp((c.t - CATCH.at) / 0.25, 0, 1), rn = hyp(p.vx, p.vz) > 1.6, ff = rn ? toward(p, { x: p.x + p.vx, z: p.z + p.vz }) : [p.fx, p.fz], am = clamp(aimOf(ff, c.f), -1.2, 1.2); if (!rn && Math.abs(aimOf(ff, c.f)) > 1.2) { ff = rot(c.f, -am); }
      p.mq = { k: 'catch', t: c.t, hand: am < 0 ? -1 : 1, aim: am * (1 - w), face: ff, eye: null, air: 0, ball: b.holder === p ? 1 : 0 }; }
  };
  function turned(h, w) { var c = Math.cos(w), s = Math.sin(w); return [h[0] * c + h[1] * s, h[1] * c - h[0] * s, h[2]]; }
  // the ball is in the drawing of a man in the middle of one of these
  var psIn = MP.ballInSprite;
  MP.ballInSprite = function (p) { return p.mq ? !!p.mq.ball : p.jq ? !!p.jq.ball : psIn.call(this, p); };

  // ------------------------------------------------------------------ v134 (Shine): BLOCKS, LOOSE BALLS, BOARDS
  // "make a better blocking animation but also like effect, right now when they block it it just turns into a rebound, make it into a
  // actual loose ball or spike it, chase down blocks too!" Where a blocked ball goes comes from the men in it: which way the arm was
  // swinging, how much of a shot blocker he is (Block, his tendency for it) and whether it was at the rim.
  //   swat    out over the shooter's head, a live ball both teams run after        spike   straight down, and it bounces high and long
  //   stands  out of play: the shooting team keeps it with what is left on the clock   chase / pin  run down from behind, off the glass
  MP._swatOf = function () { var s = this.ball.swat; return s && this.ball.st === 'loose' && s.id === this.ballFreeAt ? s : null; };
  // nobody gets a hand on it as it leaves the block, and one coming at him that hard he has to catch cleanly
  MP._tooHot = function (p, b, s, dt) { var t = this.time - s.id, v = hyp(b.vx, b.vz); return t < (p === s.by || p === s.on ? 0.6 : 0.38) || (v > 3.4 && this.R() > dt * 5 * clamp(g(p.a, 'reb') / 80, 0.5, 1.3)); };
  MP._swatted = function (p, d, A) {
    var m = this, b = m.ball, s = m.teams[p.team].s, hx = s * HX, rim = A.kind !== 'jumper', pow = clamp((g(d.a, 'block') - 66) / 30, 0, 1), show = 0.08 * tk(d, 'block'), q = m.R();
    var out = unit2(p.x - hx - s * 1.2, p.z), sw = unit2(p.x - d.x, p.z - d.z), side = (m.R() < 0.5 ? -1 : 1) * (0.25 + 0.75 * m.R()), v, vy, how, u;
    if (A.chaser === d || (d.act && d.act.chase)) {
      if (rim && dHoop(p, hx) < 2 && q < 0.72) { how = 'pin'; b.x = hx + s * 0.22; b.y = Math.max(b.y, RIM + 0.15); b.z = clamp(p.z * 0.6, -0.7, 0.7); u = unit2(-s, 0.75 * side); v = 3.4 + 2 * m.R(); vy = -0.6 + 1.6 * m.R(); }
      else { how = 'chase'; u = unit2(sw[0] * 0.5 - s * 0.4, sw[1] * 0.5 + side); v = 5 + 2.5 * m.R(); vy = 1 + 1.4 * m.R(); }
    } else {
      how = rim && q < 0.08 + 0.13 * pow + show ? 'stands' : q < (rim ? 0.36 : 0.1) + 0.2 * pow + show ? 'spike' : 'swat';
      if (how === 'stands') { u = unit2(s * 0.5, (p.z || side) > 0 ? 1 : -1); v = 9 + 2 * m.R(); vy = 2.6 + m.R(); }
      else { u = unit2(out[0] * 0.8 + sw[0] * 0.5 - s * 0.2, out[1] * 0.8 + sw[1] * 0.5 + side * 0.9); v = how === 'spike' ? 4.6 + 2.2 * m.R() : 4.4 + 3 * m.R(); vy = how === 'spike' ? -7.5 : 1.2 + 1.8 * m.R(); }
    }
    b.vx = u[0] * v; b.vz = u[1] * v; b.vy = vy; if (!m.street) b.last = d;   // (in the park a block is the other man's ball)
    b.swat = { id: m.ballFreeAt, by: d, on: p, how: how }; d.swT = { t: 0, how: how }; return how;
  };
  // ---- the chase-down. A man beaten to the rim but still running with him goes up after it: how close he is and how fast he is coming,
  // his Block rating and how much he looks for it
  MP._chaseWho = function (p, A) {
    var m = this, sp = hyp(p.vx, p.vz), tr = (A.relT || 0.5) - A.t, best = null, bv = 0; if (sp < 2.8 || tr < 0.16 || m.warm || m.contest) return null;
    var f = unit2(p.vx, p.vz), X = p.x + p.vx * tr * 0.85, Z = p.z + p.vz * tr * 0.85;
    m._opp(p).p.forEach(function (o) {
      if (o.act || o.y > 0 || o.stun > 0 || (o.isMe && !m.autoMe)) return;
      var rx = o.x - p.x, rz = o.z - p.z, d = hyp(rx, rz), ah = rx * f[0] + rz * f[1], on = o.vx * f[0] + o.vz * f[1]; if (d > 3.4 || ah > 0.25 || on < 2) return;
      if (hyp(X - o.x, Z - o.z) - 0.9 > (on + 2.2) * tr) return;
      var v = 0.35 + (g(o.a, 'block') - 62) / 60 + 0.22 * tk(o, 'block') + 0.2 * (o.gift ? o.gift.ath : 0) + 0.12 * (o.h - 1.98) * 4 - (g(p.a, 'dunk') > 88 ? 0.05 : 0); if (v > bv) { bv = v; best = o; }
    });
    return best && m.R() < clamp(bv, 0.06, 0.92) ? best : null;
  };
  MP._chaseSwat = function (p, d) {
    var m = this; if (d.y < 0.16 || dist(d, p) > 1.55 || !(d.act && d.act.chase)) return null;
    var k = g(d.a, 'block') / 80, dunk = p.act && p.act.kind === 'dunk';
    return m.R() < clamp(0.17 * k * k * (1 + (d.h - p.h) * 1.4) * tm(d, 'block', 0.6, 1.4) * (dunk ? 0.6 : 1) * (d.isMe && !m.autoMe ? 1.5 : 1), 0.01, 0.55) ? d : null;
  };
  var bkShoot = MP._shoot;
  MP._shoot = function (p, e, kind) {
    var m = this, was = p.act, r = bkShoot.apply(m, arguments), A = p.act, o;
    if (A && A !== was && A.type === 'shot' && A.kind !== 'jumper' && !A.hook && !A.chaser && (o = m._chaseWho(p, A))) { var tr = A.relT - A.t; o.act = { type: 'contest', pose: 'reach', t: 0, T: tr + 0.4, frame: 0, jumpAt: Math.max(0.04, tr - 0.24), chase: p }; A.chaser = o; }
    return r;
  };
  var bkCmd = MP.command;
  MP.command = function (cmd, arg) {   // you, a step behind a man on his way in
    var m = this, me = m.me, had = me && me.act, r = bkCmd.apply(m, arguments), A = me && me.act, H = m.ball.holder, S = H && H.act;
    if (r && A && A !== had && A.type === 'contest' && !m.autoMe && S && S.type === 'shot' && S.kind !== 'jumper' && !S.rel && dist(H, me) < 2.8) { var t = m._toRim(H); if ((me.x - H.x) * t[0] + (me.z - H.z) * t[1] < 0.1) { A.chase = H; S.chaser = me; } }
    return r;
  };
  // ---- the board: he goes up to meet it with both hands instead of waiting for it to land on him
  MP._boards = function () {
    var m = this, b = m.ball; if (b.st !== 'loose' || b.vy > 1.5 || b.y < 2 || m.phase !== 'live' || m.warm || m.street || m.contest) return;
    var up = [0, 0]; m.all.forEach(function (p) { if (p.act && p.act.type === 'board') up[p.team]++; });
    m.all.slice().sort(function (p, q) { return hyp(p.x - b.x, p.z - b.z) - hyp(q.x - b.x, q.z - b.z); }).forEach(function (p) {
      if (p.act || p.stun > 0 || p.y > 0 || up[p.team] > 1) return;
      var top = p.h + 1.3, v = b.vy, t = b.y <= top ? 0 : (v + Math.sqrt(Math.max(0, v * v + 19.6 * (b.y - top)))) / 9.8; if (t > 0.24) return;
      if (hyp(b.x + b.vx * t - p.x, b.z + b.vz * t - p.z) > 0.9 || b.y < p.h + 0.55) return;
      up[p.team]++; p.act = { type: 'board', pose: 'reach', frame: 1, t: 0, T: 0.62 }; p.vy = 4.1 + 0.5 * (p.gift ? clamp(p.gift.ath, -1, 1) : 0); p.vx *= 0.7; p.vz *= 0.7;
    });
  };
  var bkBall = MP._ballTick;
  MP._ballTick = function (dt) {
    var m = this, b = m.ball, was = b.st === 'loose', y = b.y; if (was) m._boards();
    var up = was ? m.all.map(function (p) { return p.act; }) : null, vy = was ? m.all.map(function (p) { return p.vy; }) : null; bkBall.call(m, dt);
    var H = b.holder; if (!was || !H || m.warm) return; b.swat = null; var i = m.all.indexOf(H);
    if (y > 1.4) { var A = up[i] && up[i].type === 'board' ? up[i] : { type: 'board', pose: 'reach', frame: 1, t: 0, T: 0.5 }; if (up[i] === A) H.vy = vy[i]; H.act = A; A.got = 0; A.T = A.t + 0.46; }
    else if (y < 0.95) H.oz = { k: 'scoop', t: 0.1, hand: 1 };
  };
  var bkAct = MP._act;
  MP._act = function (p, dt) {
    var m = this, A = p.act;
    if (A && A.type === 'board') { A.t += dt; if (A.got != null) A.got += dt; p.lookAt = m.ball; if (A.t >= A.T && p.y <= 0) p.act = null; return; }
    if (A && A.type === 'contest' && A.chase) {
      var H = A.chase, S = H.act, tr = S && S.type === 'shot' && !S.rel ? Math.max(0.05, S.relT - S.t) : 0; A.t += dt; A.frame = A.t < A.jumpAt ? 0 : 1; p.lookAt = H; p.faceLook = true;
      var X = H.x + H.vx * tr, Z = H.z + H.vz * tr, u = unit2(X - p.x, Z - p.z), d = hyp(X - p.x, Z - p.z);
      if (!A.jumped) { setT(p, X, Z, 'sprint'); p.burst = 0.1; if (A.t >= A.jumpAt) { A.jumped = true; p.vy = 4.3 + g(p.a, 'block') / 55; if (tr) { var v = clamp((d - 0.55) / Math.max(0.12, tr), 0, Math.max(5, hyp(p.vx, p.vz) + 1.2)); A.v = [u[0] * v, u[1] * v]; } } }
      if (A.jumped && p.y > 0 && A.v) { p.vx = A.v[0]; p.vz = A.v[1]; A.v[0] *= 0.985; A.v[1] *= 0.985; }
      if (A.t >= A.T && p.y <= 0) p.act = null; return;
    }
    return bkAct.call(m, p, dt);
  };
  // the moment he is in. a: 0.16 he leaves the floor .. 0.62 he is back on it, whatever the jump
  function airT(A, p, dt, at) {
    if (A.up == null) { if (!(p.y > 0 || p.vy > 0)) return 0.16 * clamp(A.t / Math.max(0.03, at), 0, 1); A.up = 0; A.fly = Math.max(0.2, 2 * Math.max(p.vy, 2) / 20); }
    if (A.dn == null) { A.up += dt; if (p.y <= 0 && A.up > 0.06) A.dn = 0; else return 0.16 + 0.46 * Math.min(1, A.up / A.fly); }
    A.dn += dt; return 0.62 + A.dn;
  }
  var bkAnim = MP._anim;
  MP._anim = function (p, dt) {
    var m = this, A = p.act; bkAnim.call(m, p, dt); if (p.tq || p.jq || p.fq || p.stun > 0) { p.oz = p.swT = null; return; }
    var z = p.swT;   // his hand is on it: the arm goes on through
    if (z) { z.t += dt; var E = { swat: 0.7, stands: 0.76, spike: 0.76, chase: 0.7, pin: 0.8 }[z.how], L = z.how === 'swat' || z.how === 'chase' ? 0.3 : z.how === 'pin' ? 0.36 : 0.3; if (z.t > L && p.y > 0) z.t = L; if (z.t >= E || (A && A.type !== 'contest')) p.swT = null; else { p.mq = { k: z.how === 'stands' ? 'spike' : z.how === 'chase' ? 'swat' : z.how, t: z.t, hand: z.hand || (z.hand = m._sideOf(p, unit2(m.ball.vx, m.ball.vz)) > 0 ? -1 : 1), aim: 0, face: null, eye: null, air: p.y > 0 ? 1 : 0, ball: 0 }; return; } }
    if (A && A.type === 'contest') {
      if (!A.dk) { var h = m.ball.holder, q = h && h.act; A.dk = A.chase ? 'leap' : q && q.type === 'shot' && q.kind !== 'jumper' && !q.hook ? 'wall' : 'contest'; A.hd = h && m._sideOf(p, toward(p, h)) < -0.15 ? -1 : 1; }
      p.mq = { k: A.dk, t: Math.min(0.86, airT(A, p, dt, A.jumpAt)), hand: A.hd, aim: 0, face: null, eye: null, air: p.y > 0 || A.dk !== 'leap' && A.jumped ? 1 : 0, ball: 0 }; return;
    }
    if (A && A.type === 'board') { var t = airT(A, p, dt, 0.02); if (A.got != null) A.sn = Math.min(p.y > 0 ? Math.min(A.got, 0.26) : 0.72, Math.max(A.sn || 0, 0) + dt * (A.sn < A.got ? 2 : 1));   // (held up there until he is down, then it catches up)
      p.mq = A.got != null ? { k: 'snag', t: A.sn, hand: 1, aim: 0, face: null, eye: null, air: 1, ball: 1 } : { k: 'board', t: Math.min(t, 0.86), hand: 1, aim: 0, face: null, eye: null, air: 1, ball: 0 }; return; }
    // a move of the hands alone, on top of whatever his feet are doing
    var o = p.oz; if (o) { o.t += dt; if (A || p.mq || o.t > (o.k === 'scoop' ? 0.52 : 0.6) || (o.k === 'scoop' && (m.ball.holder !== p || (o.t > 0.3 && (p.dribT || p.drive))))) p.oz = null; else p.mq = { k: o.k, t: o.t, hand: o.hand, aim: 0, face: null, eye: null, air: 0, ball: o.k === 'scoop' ? 1 : 0 }; }
  };

  // ------------------------------------------------------------------ v135 (Shine): NO CALL
  // "make it so fouls can happen as normal but theres a chance the ref wont call it so theyll get up quicker and put their arms out as
  // they get back on defence looking at the ref confused and annoyed before shaking their head or a upset clap". The fouls that are called
  // are called exactly as often as they were. On top of them there is contact at the rim nobody blows for: about one in four of all the
  // bumps, a little more in the last two minutes, when refs let them play. The shot is what it was going to be, and the game goes on
  // while he picks himself up. Then he lets the nearest ref know about it on his way back. One rule for everybody, you too.
  var NOCALL = 0.32;
  MP._noCall = function (p) {
    var m = this, S = m.ball.shot; if (!m.refs || !S || S.by !== p || S.ft || S.foul || S.blk || p.hit || m.warm || m.street || m.contest || m.allstar || Object.prototype.hasOwnProperty.call(m, '_foul')) return null;
    if (dHoop(p, m.teams[p.team].s * HX) > 2.4) return null;
    var d = null, bd = 1.4; m._opp(p).p.forEach(function (o) { var q = dist(o, p); if (q < bd && !(o.act && MINE[o.act.type])) { bd = q; d = o; } }); if (!d) return null;
    var late = m.quarter >= 4 && m.clock < Math.min(120, m.qlen * 0.3) ? 1.4 : 1;
    return m.R() < 0.24 * NOCALL * (0.6 + (S.c || 0)) * tm(d, 'block', 0.7, 1.35) * late ? d : null;
  };
  var ncRel = MP._releaseShot;
  MP._releaseShot = function (p) {
    var m = this; ncRel.apply(m, arguments); var d = m._noCall(p); if (!d) return;
    var K = p.hit = m._bumpOf(p, d); K.nc = true; K.kind = m.ball.shot.kind;
  };
  // he is on his feet again. His team still has it: no time for that. Otherwise he turns to the nearest ref with his arms out
  MP._beef = function (p, K) { p.beef = { t: -1, at: this.time, K: K, clap: vis(this) < 0.5 }; };
  var ncPass = MP._passTo;
  MP._passTo = function (a, b) {   // nobody throws it to a man on the floor
    var m = this, A = b && b.act, x = null, bd = 1e9; if (!A || A.type !== 'down' || m.phase !== 'live') return ncPass.apply(m, arguments);
    m.teams[a.team].p.forEach(function (q) { if (q !== a && q !== b && !q.act && !q.oob && dist(q, a) < bd) { bd = dist(q, a); x = q; } });
    if (x) { var g_ = Array.prototype.slice.call(arguments); g_[1] = x; return ncPass.apply(m, g_); } return false;
  };
  var ncAnim = MP._anim;
  MP._anim = function (p, dt) {
    var m = this, G = p.beef, b = m.ball; ncAnim.call(m, p, dt); if (!G) return;
    if (m.phase === 'ft' || m.phase === 'final' || m.phase === 'break' || !m.refs || b.holder === p || (b.pass && b.pass.to === p) || p.act || p.tq || p.y > 0) { p.beef = null; return; }
    if (G.t < 0) {
      if (m.time - G.at > 2.6 || (b.holder && b.holder.team === p.team && m.phase === 'live')) { p.beef = null; return; }
      if (!b.holder && !m._pendingInbound && m.phase === 'live') return;      // it is still anybody's: he goes on playing
      G.t = 0; G.ref = m._refNear(p); m._feed((p.isMe ? 'You want' : p.name + ' wants') + ' a foul. No call.', p.team); m._ev('nocall', { who: p.name, by: G.K.by.name, team: p.team, me: p.isMe && !m.autoMe });
    }
    G.t += dt; G.el = (G.el || 0) + dt; if (G.el > 1.7 && hyp(b.x - p.x, b.z - p.z) < 8.5) G.near = true;
    if (G.t >= 0.95 && !G.near && G.el < 4) G.t -= 0.75;      // the ball is up the other end already: his arms stay out till he has caught up with the play
    var man = b.holder && m._defOf && m._defOf(b.holder) === p && dist(b.holder, p) < 3 && G.el > 1.7;
    if (G.t > 2.3 || man || p.mq || p.jq || p.fq || p.stun > 0) { p.beef = null; return; }
    var R = G.ref, e = [R.x - p.x, R.z - p.z]; if (!G.clap && G.t > 1.25) { var h = Math.sin((G.t - 1.25) * 15) * 1.1, c = Math.cos(h), s = Math.sin(h); e = Math.abs(h) < 0.35 ? [p.fx, p.fz] : [p.fx * c - p.fz * s, p.fx * s + p.fz * c]; }   // shaking his head
    p.mq = { k: G.clap ? 'gclap' : 'gripe', t: G.t, hand: 1, aim: 0, face: null, eye: e, air: 0, ball: 0 };
  };

  // ------------------------------------------------------------------ v135 (Shine: "yeah do all that"): STANDING, THE POST, STEPBACKS, STEALS
  // Two drawings each until now. What he is doing and how long it takes is untouched; this only says which movement it is and where he is in it.
  var STAND_K = { idle: 'sidle', ready: 'sready', help: 'shelp', stance: 'sguard', screen: 'screen' };
  var stAnim = MP._anim;
  MP._anim = function (p, dt) {
    var m = this, A = p.act, P = p.postUp, k = '', t = 0, hand = 1, aim = 0, ball = 0, lazy = 0; stAnim.call(m, p, dt);
    if (p.mq || p.tq || p.jq || p.fq || p.stun > 0 || p.y > 0) return;
    var mine = m.ball.holder === p;
    if (A && A === p.act && A.type === 'swipe') { var h = A.hit || 0.18; k = 'swipe'; t = Math.min(0.5, A.t < h ? A.t / h * 0.16 : 0.16 + A.t - h); hand = A.side > 0 ? -1 : 1; if (A.on) aim = clamp(-hand * m._sideOf(p, unit2(A.on.x - p.x, A.on.z - p.z)), -1, 1); }
    else if (A && A.type === 'stepb' && mine) { k = 'stepb'; t = Math.min(0.46, A.t / A.T * 0.46); hand = (p.hand || p.out || 1) < 0 ? -1 : 1; ball = 1; }
    else if (A && A.type === 'dropstep' && mine) { k = 'dropst'; t = Math.min(0.44, A.t); hand = A.side > 0 ? 1 : -1; ball = 1; }
    else if (!A && P && mine && p.pose === 'post') { hand = (p.hand || p.out || 1) < 0 ? -1 : 1; ball = 1; if (P.bt > 0.02) { k = 'bump'; t = 0.62 - P.bt; P.lt = 0; } else { k = 'backin'; P.lt = (P.lt || 0) + dt; t = P.lt; lazy = 1; } }
    else if (!A && !mine && p.pose === 'ready' && (p.ask || p.post && p.sealT)) { k = 'scall'; p.askAt = p.askAt || m.time; t = m.time - p.askAt; hand = m.ball.holder && m._sideOf(p, m.ball.holder) < 0 ? 1 : -1; lazy = 1; }   // v144 a hand up for the ball
    else if (!A && !mine && STAND_K[p.pose]) { k = STAND_K[p.pose]; t = p.t; lazy = 1; }
    if (k !== 'scall') p.askAt = 0;
    if (k) p.mq = { k: k, t: t, hand: hand, aim: aim, face: null, eye: null, air: 0, ball: ball, lazy: lazy, watch: k !== 'swipe' };
  };

  // ------------------------------------------------------------------ v170 (Shine): EVERYBODY PLAYS ISO AT THE PARK
  // "when you 1v1 someone at the park put their iso rating to 100, when its a role player all they do is stand still and do like drive".
  // In a game a role player waits for the play; out there he is the play. His iso tendency is 100, he looks for a move before a
  // straight line, he never holds it waiting, and between two goes at you he takes it somewhere else on the floor. What he tries comes
  // from HR.DribbleAI (info.park); how well it works is still his hands, his legs and his shot against yours.
  var PK_UP = ['sizeCross', 'chain', 'driveCross', 'driveHesi', 'driveSnatch', 'pullup', 'stepback', 'spin', 'contested'];
  function parkTn(t) { var o = Object.assign({}, t); o.iso = 100; o.share = Math.min(o.share || 0, 10); PK_UP.forEach(function (k) { if (o[k] != null) o[k] = Math.round(o[k] + (100 - o[k]) * 0.3); }); o.straight = Math.round((o.straight || 0) * 0.5); return o; }
  MP._park = function () { return !!(this.street && !this.street.prac); };
  var pkP = MP._dribP;
  MP._dribP = function (H) {
    if (H.dp || !this._park()) return pkP.call(this, H);
    if (H.tn) H.tn = parkTn(H.tn);
    return (H.dp = DAI.profile({ id: H.id, a: H.a, spd: H.spd, hIn: H.hIn, pos: H.pos, big: H.big, canDunk: H.canDunk, composure: trait(H.pl, 'composure'), smart: H.mind * 0.7, tn: H.tn, park: true }));
  };
  var pkH = MP._handler;
  MP._handler = function (T, D, H, dt, forced) {
    var m = this;
    if (!forced && m._park() && m._aiCtl(H) && m.phase === 'live' && !m._stCheck && !H.ai && !H.drive && !H.postUp && !H.post && m.shot > 3.2) {
      var P = m._dribP(H), d = m._defOf(H), dh = dHoop(H, T.s * HX);
      if (H.act) return pkH.call(m, T, D, H, dt, forced);
      H.think = Math.min(H.think, 0.3); H.aiCool = Math.min(H.aiCool || 0, m.time + 0.9);
      // a big on a smaller or weaker man, or one who lives down there, backs him in now and then instead
      if (H.big && (!H.pTry || m.time - H.pTry > 6) && dh < 8.6 && H.hold > 0.5 && g(H.a, 'inside') >= 55 && g(H.a, 'inside') + 6 > g(H.a, 'dribble')) {
        H.pTry = m.time; if (m.R() < clamp(0.35 + (d ? 0.25 * m._muscle(H, d) : 0) + (g(H.a, 'inside') - 70) / 90, 0.1, 0.75) * tm(H, 'post', 0.5, 1.4) && m._postStart(H)) { H.postUp.next = 1.8 + m.R(); return; }
      }
      if (H.hold > 0.35 && m.time >= H.aiCool) { H.aiN = 0; H.pkGo = 0; m._aiStart(H, false); return; }
      // between goes: he takes it to another spot, dribbling, instead of standing there
      if (H.pkGo !== H.aiCool) {
        H.pkGo = H.aiCool; var a = Math.atan2(H.z, T.s * HX - H.x), side = Math.abs(a) > 0.55 ? (a > 0 ? -1 : 1) : m.R() < 0.5 + 0.3 * P.fav ? 1 : -1, na = clamp(a + side * (0.35 + 0.35 * m.R()), -1, 1), rr = clamp(dh + (dh > 8 ? -1 : dh < 5 ? 1.6 : 0), 4.6, 8.6);
        setT(H, T.s * HX - T.s * Math.cos(na) * rr, clamp(Math.sin(na) * rr, -6.4, 6.4), 'run');
      }
      return;
    }
    return pkH.call(m, T, D, H, dt, forced);
  };

  // ------------------------------------------------------------------ v171 (Shine): WHAT HIS RATINGS FEEL LIKE WHEN YOU GUARD HIM
  // "if someone has a 93 dribble, it should feel like im guarding someone with a 93 dribble, if someone has a 93 three pointer it should
  // feel like it, and if they have both i should be terrified". Nothing here knows who is a star: every line is a rating, for everybody.
  //  the read      how this man has been guarding him: up in him, off him, biting on the fake, getting beaten (HR.DribbleAI decides with it)
  //  the dime      a scorer on his way in stops when his man is running for the rim: the middie, or the fake of it
  //  the fake      you go up, or come flying: he goes by you. You stay down: he shoots it if you gave him room, or goes back to work
  //  your feet     the help your stick gets on the ball comes a beat late against a handle your P DEF can't read
  //  the make      an open layup goes in; a great shooter's open look is a great shooter's look
  MP._rd = function (H, d) {
    var S = H.rds || (H.rds = {}), k = d.id; return S[k] || (S[k] = { press: 0.35, sag: 0, win: 0.5, jumpy: 0.15, t: this.time });
  };
  var rdView = MP._aiView;
  MP._aiView = function (H) {
    var m = this, V = rdView.call(m, H), d = m._defOf(H); if (!V.d || !d) return V;
    var r = m._rd(H, d), dt = clamp(m.time - r.t, 0, 0.1), k = 1 - Math.exp(-dt / 0.9); r.t = m.time;
    if (!H.act && !H.drive) { r.press += (clamp((1.8 - V.d.dist) / 0.6, 0, 1) - r.press) * k; r.sag += (clamp((V.d.dist - 1.9) / 0.6, 0, 1) - r.sag) * k; }
    V.g = r; return V;
  };
  // a beat late: how long his change of direction stays news to your feet
  MP._feetLate = function (p, H) {
    var hd = H.hd, dr = H.drive; if (!hd || hd.user) return 1;
    var since = Math.min(this.time - (hd.crossT || -9), dr ? dr.t : 9), adv = clamp(0.4 + (g(H.a, 'dribble') - g(p.a, 'perD')) / 50, 0, 1);
    return since > 1 ? 1 : clamp((since - 0.5 * adv) / 0.2, 0, 1);
  };
  MP._dime = function (T, H) {
    var m = this, dr = H.drive, hx = T.s * HX, dh = dHoop(H, hx), d = m._defOf(H);
    if (!dr || !dr.ai || dr.dm || H.act || dr.up || dr.t < 0.34 || !m._aiCtl(H) || H.g94 || m.shot < 2 || !d || d.stun > 0) return false;
    if (dr.dmAt == null) dr.dmAt = 3.5 + 2.5 * m.R();
    if (dh > dr.dmAt || dh < 2.9) return false;
    var f = unit2(hx - H.x, -H.z), q = (d.x - H.x) * f[0] + (d.z - H.z) * f[1], back = d.vx * f[0] + d.vz * f[1], P = m._dribP(H), r = m._rd(H, d); dr.dm = true;
    if (hyp(H.vx, H.vz) < 2.2 || back < 0.8 || q < -0.5 || dist(d, H) > 3) return false;       // he has gone by him, or there is nobody running back: he finishes
    var sk = clamp(0.8 * P.t.mid + 0.4 * (P.t.real || 0) - 0.15, 0, 1), pr = sk * (q > 0.5 ? 0.95 : 0.78) * tm(H, 'pullup', 0.6, 1.3) * (m.street ? 1 : 0.6) * (r.win > 0.7 ? 0.8 : 1);
    if (m.R() > pr) return false;
    H.drive = null; H.seqB = null; H.vx *= 0.5; H.vz *= 0.5; H.dime = { t: 0, at: 0.13 + 0.06 * (1 - (P.t.real || 0)) }; var s = settle(H); setT(H, s[0], s[1], 'walk');
    m._ev('move', { who: H.name, move: 'dime', label: 'STOPS ON A DIME', team: H.team, me: false }); return true;
  };
  var dmDrive = MP._drive;
  MP._drive = function (T, D, H, dt) {
    var m = this, dr = H.drive, d = dr && m._defOf(H);
    if (dr && dr.ai && !dr.rdJ && dr.t > 0.6 && d) { dr.rdJ = true; var hx = T.s * HX, r = m._rd(H, d); r.win += ((d.stun > 0 || dHoop(d, hx) > dHoop(H, hx) - 0.1 ? 1 : 0) - r.win) * 0.3; }
    if (dr && m.phase === 'live' && m.ball.holder === H && m._dime(T, H)) return;
    dmDrive.call(m, T, D, H, dt);
  };
  // going by him: away from where he is, or from where he is falling
  MP._goBy = function (H, d) {
    var m = this, T = m.teams[H.team], hd = m._hdlStart(H, false), B = hd.B, x = d ? (d.x + d.vx * 0.25 - H.x) * B.rx + (d.z + d.vz * 0.25 - H.z) * B.rz : 0, s = x > 0.05 ? -1 : x < -0.05 ? 1 : m._dribP(H).fav;
    if (Math.abs(H.z + B.rz * s * 1.6) > SIDE - 0.6) s = -s;
    hd.goEnd = 'rim'; hd.goMode = 'full'; H.ai = null; m._hdlCommit(T, H, d, { dir: [s * 0.55, 0.84] }); if (H.drive) { H.drive.dm = m.R() < 0.6; H.drive.rdJ = true; }
  };
  var dmHand = MP._handler;
  MP._handler = function (T, D, H, dt, forced) {
    var m = this, q = H.dime;
    if (q && (m.phase !== 'live' || H.act || H.drive || !m._aiCtl(H))) q = H.dime = null;
    if (!q) return dmHand.call(m, T, D, H, dt, forced);
    q.t += dt; H.lookAt = { x: T.s * HX, z: 0 }; H.faceLook = true; if (q.t < q.at) return;
    H.dime = null; var d = m._defOf(H), e = m._shotEV(H, 0), dd = d ? dist(d, H) : 9, vt = d ? (d.vx * (H.x - d.x) + d.vz * (H.z - d.z)) / (dd || 1) : 0, r = d ? m._rd(H, d) : null;
    H.src = 'pullup';
    if (d && dd < 2.8 && m.shot > 3 && m.R() < clamp(0.2 + 0.3 * clamp(vt, 0, 2) + 0.5 * r.jumpy + (e.c > 0.25 ? 0.25 : 0), 0, 0.85)) { m._pump(H, { rd: true }); return; }
    if (e.c < 0.36 || m.shot < 3) { m._shoot(H, e, 'jumper'); return; }
    if (!m._aiStart(H, true)) H.think = 0.1;
  };
  var dmAct = MP._act;
  MP._act = function (p, dt) {
    var m = this, A = p.act, d = A && A.type === 'pump' && !A.user && m.ball.holder === p && m.phase === 'live' ? m._defOf(p) : null;
    if (d && d.isMe && !m.autoMe) {          // you decide for yourself whether you go for it. He is watching
      var dd = dist(d, p), vt = (d.vx * (p.x - d.x) + d.vz * (p.z - d.z)) / (dd || 1), C = d.act && d.act.type === 'contest', r = m._rd(p, d);
      if (A.t > 0.08 && dd < 3 && (C || d.y > 0 || vt > 2.3)) A.hb = true;
      if (A.t >= (A.hb && (C || d.y > 0) ? 0.3 : A.T - dt)) {
        p.act = null; p.hold = Math.max(p.hold, 0.3); r.jumpy += ((A.hb ? 1 : 0) - r.jumpy) * 0.35; d = m._defOf(p);
        if (A.hb) { m._goBy(p, d); return; }
        var e = m._shotEV(p, 0); if (e.d > 2.6 && e.c < 0.3) { p.pumpT = m.time; p.src = p.src || 'offdrib'; m._shoot(p, e, 'jumper'); return; }
        p.src = null; if (!m._aiStart(p, false)) p.think = 0.1; return;
      }
    }
    return dmAct.call(m, p, dt);
  };
  // the make. Added on top of everything else the shot is judged on (r.cb carries it through a late contest)
  var mkEV = MP._shotEV;
  MP._shotEV = function (p, cb, kind) {
    var m = this, r = mkEV.call(m, p, cb, kind), A = p.act && p.act.type === 'shot' ? p.act : null, k = A ? A.kind : kind || (r.d < 1.8 ? 'layup' : 'jumper'), add = 0, c = Math.max(0, r.c);
    if (k !== 'jumper') {
      if (r.d < 3) { var fin = clamp((Math.max(g(p.a, 'layup'), p.canDunk ? g(p.a, 'dunk') * 0.95 : 0) - 55) / 38, 0, 1); add = (1 - r.p) * clamp(1 - c / 0.22, 0, 1) * (0.35 + 0.57 * fin); }
    } else if (r.d > 2.6 && !(p.isMe && !m.autoMe) && !(A && A.postShot)) {
      var E = clamp((g(p.a, r.three ? 'three' : 'mid') - 78) / 17, 0, 1.1); add = Math.pow(E, 1.2) * (0.03 + 0.07 * clamp(1 - c / 0.4, 0, 1));
    }
    if (add > 0) { r.cb = (r.cb || 0) + add; r.p = clamp(r.p + add, 0.04, 0.985); r.ev = r.p * (r.three ? 3 : 2); }
    return r;
  };

  Match.NF = NF; Match.HX = HX; Match.COURT = { HX: HX, BASE: BASE, SIDE: SIDE, R3: R3, C3Z: C3Z, FTD: FTD, LANE_L: LANE_L, LANE_W: LANE_W }; Match.contestLabel = contestLabel;
  HR.Match = Match;
  if (typeof module !== 'undefined' && module.exports) module.exports = Match;
})();
