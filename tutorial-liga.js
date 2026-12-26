// Hardwood Rise — the La Liga origin's flashback (contract v19, Shine). HR.Tutorial.flashbacks.c_liga
// The interview ends in the same white as every origin. For the kid from Europe it does not lift on a title game. It
// lifts on an old school gymnasium, on you at about fourteen, and on your uncle: a very large man in an undershirt who
// is not a coach and has decided to teach you basketball. He teaches the drive by shoving you over when you try it,
// and the snatch back by trying to do it again. Then you shoot, the ball bounces away, and the memory ends on the
// ceiling.
//
// Like the Normal flashback this is not a second copy of the game. It stages a real HR.Match in the gym (Scene option
// `gym`), with the real dribble circle, the real drive (a thumb leaving the circle), the real snatch back (the 'pull'
// move HR.Dribble reads) and the real SHOOT button, and directs it by replacing methods on that one match object. The
// uncle is the man guarding you; what he does is decided by what your thumb did: which way he turns, whether the
// shove lands, whether he ends up on the floor. Nothing advances until the input it is waiting for has happened.
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var HX = 12.725, RIM = 3.05;   // v115 (match.js)
  var TOP = { x: 5.5, z: 0 };                       // the top of the key, and how far in front of you he stands
  var GAP_TALK = 2.2, GAP_NEAR = 1.45, GAP_GUARD = 1.95;
  var CEIL = { x: 2.2, y: 7.1, z: -8.35, d: 1.75, h: -6.55, yaw: 0.2 };   // the last shot: the roof, the broken basket bottom right (scene.js GYM.broken)
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  function unit(x, z) { var l = hyp(x, z); return l > 1e-6 ? [x / l, z / l] : [0, 0]; }
  function ease(t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  var DONE_KEY = 'hr_tut_seen_liga';

  // ------------------------------------------------------------------ who is in the gym
  var KEYS = ['layup', 'dunk', 'inside', 'mid', 'three', 'ft', 'dribble', 'pass', 'reb', 'perD', 'intD', 'steal', 'block'];
  function attrs(base, o) { var a = {}; KEYS.forEach(function (k) { a[k] = base; }); Object.keys(o || {}).forEach(function (k) { a[k] = o[k]; }); return a; }
  var POS = ['PG', 'SG', 'SF', 'PF', 'C'];
  // you at fourteen: the same face, hair and skin, a head shorter and a good deal lighter (sprites.js draws look.teen
  // with a boy's frame: it is not the adult scaled down)
  function teenLook(look) {
    var l = Object.assign({}, look || {}), h = +l.heightIn || 76, w = +l.weightLb || 195;
    l.teen = 1; l.beard = false; l.heightIn = clamp(Math.round(h * 0.87), 60, 71); l.weightLb = Math.round(clamp(w * 0.66, 95, 150)); l.wingspanIn = l.heightIn + 1;
    return l;
  }
  var UNCLE_LOOK = { uncle: 1, skin: 0, hairColor: '#6b4424', heightIn: 75, weightLb: 300, shoes: '#e9e6dc' };
  var TEEN_KIT = { primary: '#8fa3bf', secondary: '#2b3040', number: '' }, UNCLE_KIT = { primary: '#f1eee4', secondary: '#27304d', number: '' };
  function rosters(c, teen) {
    var myPos = POS.indexOf(c.position) >= 0 ? c.position : 'SG', rest = POS.filter(function (p) { return p !== myPos; });
    var me = { id: 'me', isMe: true, name: c.name, last: c.name, pos: myPos, number: '', look: teen,
      attrs: attrs(58, { dribble: 80, mid: 80, three: 77, ft: 76, layup: 70, dunk: 30 }), traits: { composure: 60 } };
    var uncle = { id: 'uncle', name: 'Uncle', last: 'Uncle', pos: myPos, number: '', look: UNCLE_LOOK, attrs: attrs(50, { perD: 45, steal: 30, block: 30 }) };
    // a match is five against five: the other eight are parked off in a corner and never drawn
    var us = [me].concat(rest.map(function (p, i) { return { id: 'lu' + i, name: 'Nobody', last: 'Nobody', pos: p, number: 0, attrs: attrs(50) }; }));
    var them = [uncle].concat(rest.map(function (p, i) { return { id: 'lt' + i, name: 'Nobody', last: 'Nobody', pos: p, number: 0, attrs: attrs(50) }; }));
    return { us: us, them: them };
  }

  // ------------------------------------------------------------------ the sounds of an empty gym (synthesised, no recordings)
  function Room(Snd) {
    var ctx = Snd && Snd.ctx, A = { ok: false };
    A.stop = A.laugh = A.thud = A.squeak = A.bounce = A.clank = A.grunt = function () {};
    if (!ctx || Snd.muted) return A;
    try {
      var out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
      // room tone: a little air, and the lamps humming
      var len = Math.floor(ctx.sampleRate * 2), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), b0 = 0;
      for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; b0 = 0.985 * b0 + w * 0.06; d[i] = b0; }
      var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; var g0 = ctx.createGain(); g0.gain.value = 0.5;
      src.connect(lp); lp.connect(g0); g0.connect(out); src.start();
      var hum = ctx.createOscillator(), hg = ctx.createGain(); hum.type = 'sawtooth'; hum.frequency.value = 100; hg.gain.value = 0.006; var hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 420;
      hum.connect(hf); hf.connect(hg); hg.connect(out); hum.start();
      out.gain.setTargetAtTime(0.5, ctx.currentTime, 0.8);
      A.ok = true; A.buf = buf;
      A.stop = function (secs) {
        if (!A.ok) return; A.ok = false; var t = ctx.currentTime;
        try { out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, Math.max(0.05, (secs || 0.4) / 3)); } catch (e) {}
        setTimeout(function () { try { src.stop(); hum.stop(); out.disconnect(); } catch (e) {} }, (secs || 0.4) * 1000 + 400);
      };
    } catch (e) { A.ok = false; }
    var tone = function (t, f, dur, type, vol, slide) {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.03);
    };
    var puff = function (t, dur, f, q, vol) {
      if (!A.buf) return; var s = ctx.createBufferSource(); s.buffer = A.buf; var bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(bp); bp.connect(g); g.connect(ctx.destination); s.start(t, Math.random() * 1.5, dur + 0.05);
    };
    // "HO, ho, ho, ho, ho...": a big chest, slowing down and running out of air
    A.laugh = function () {
      var t = ctx.currentTime + 0.05, gap = 0.2, f = 132;
      for (var k = 0; k < 8; k++) { tone(t, f, 0.15, 'sawtooth', k ? 0.045 : 0.06, -22); tone(t, f * 2.02, 0.12, 'square', 0.012, -40); puff(t, 0.12, 900, 1.2, 0.25); t += gap; gap *= 1.07; f *= 0.955; }
    };
    A.grunt = function () { var t = ctx.currentTime; tone(t, 118, 0.16, 'sawtooth', 0.05, -30); puff(t, 0.1, 700, 1, 0.3); };
    A.thud = function (big) { var t = ctx.currentTime; tone(t, big ? 78 : 96, big ? 0.34 : 0.22, 'sine', big ? 0.3 : 0.2, -45); puff(t, 0.12, 240, 0.8, big ? 1.4 : 0.9); if (big) { tone(t + 0.09, 60, 0.3, 'sine', 0.16, -25); puff(t + 0.1, 0.2, 160, 0.7, 0.9); } };
    A.squeak = function () { var t = ctx.currentTime; tone(t, 1900, 0.09, 'triangle', 0.02, 900); tone(t + 0.05, 2500, 0.07, 'triangle', 0.014, -700); };
    A.bounce = function (v) { var t = ctx.currentTime, k = clamp(v / 5, 0.12, 1); tone(t, 150, 0.09, 'sine', 0.13 * k, -70); puff(t, 0.04, 480, 0.9, 0.5 * k); };
    A.clank = function () { var t = ctx.currentTime; tone(t, 510, 0.3, 'triangle', 0.05, -30); tone(t, 765, 0.22, 'square', 0.012, -20); puff(t, 0.05, 2600, 2, 0.35); };
    return A;
  }

  // ------------------------------------------------------------------ the camera a live game would give you behind (x, z)
  function behind(x, z) {
    var vx = x - HX, vz = z, dist = hyp(vx, vz) || 1, ux = vx / dist * 0.45 - 0.55, uz = vz / dist * 0.45 + 0.18, ul = hyp(ux, uz) || 1;
    ux /= ul; uz /= ul;
    var la = clamp(dist * 0.42, 1.6, 4.4);
    return { x: x - ux * la, y: 1.5, z: z - uz * la, d: 7.6 + la * 0.55, h: 3.6, yaw: Math.atan2(ux, uz) };
  }

  // ------------------------------------------------------------------ the lessons (the bold line of each is Shine's wording)
  var TIPS = {
    drive: { tag: 'THE DRIVE', cmd: 'Drag outside the circle to drive in that direction!', body: 'Start with your thumb inside the grey circle and pull it out past the edge. Left or right: your pick.' },
    again: { tag: 'ONE MORE TIME', cmd: 'Drive again!', body: 'Drag out of the circle, left or right.' },
    snatch: { tag: 'HERE HE COMES', cmd: 'Quick! Snatch back!', body: 'Flick your thumb straight down inside the circle.', bar: true },
    shoot: { tag: 'WIDE OPEN', cmd: 'Shoot! You’re open!', body: 'Hold SHOOT, then let go at the top of your jump.' }
  };
  // animation scripts: [pose, frame, seconds]
  var SEQ = {
    stare: [['unc_idle', 0, 0.7], ['unc_idle', 1, 0.7], ['unc_idle', 2, 0.7], ['unc_idle', 3, 0.7]],
    talk: [['unc_talk', 0, 0.13], ['unc_talk', 1, 0.13], ['unc_talk', 2, 0.13], ['unc_talk', 3, 0.13]],
    laugh: [['unc_laugh', 0, 0.11], ['unc_laugh', 1, 0.11], ['unc_laugh', 2, 0.11], ['unc_laugh', 3, 0.11]],
    beckon: [['unc_beckon', 0, 0.16], ['unc_beckon', 1, 0.16], ['unc_beckon', 2, 0.16], ['unc_beckon', 3, 0.16]],
    wind: [['unc_wind', 0, 0.08], ['unc_wind', 1, 9]],
    shove: [['unc_shove', 0, 0.06], ['unc_shove', 1, 0.14], ['unc_shove', 2, 0.5]],
    // the one that misses: both arms through thin air, three steps he did not plan to take, and the floor
    miss: [['unc_shove', 0, 0.06], ['unc_shove', 1, 0.11], ['unc_shove', 2, 0.1], ['unc_miss', 0, 0.13], ['unc_miss', 1, 0.13], ['unc_miss', 2, 0.15], ['unc_down', 0, 0.12], ['unc_down', 1, 0.16], ['unc_down', 2, 9e9]],
    fall: [['shoved', 0, 0.12], ['shoved', 1, 0.17], ['tumble', 0, 0.14], ['tumble', 1, 0.16], ['tumble', 2, 0.22], ['tumble', 3, 9e9]],
    getup: [['getup', 0, 0.2], ['getup', 1, 0.2], ['getup', 2, 0.2], ['getup', 3, 0.16]]
  };
  var MISS_DOWN = 0.06 + 0.11 + 0.1 + 0.13 + 0.13 + 0.15;   // when he hits the floor
  function seqLen(s) { var t = 0; s.forEach(function (f) { t += f[2]; }); return t; }
  function seqAt(A, now) {
    var s = A.seq, t = now - A.t0, tot;
    if (A.loop) { tot = seqLen(s); t = ((t % tot) + tot) % tot; }
    for (var i = 0; i < s.length; i++) { if (t < s[i][2]) return s[i]; t -= s[i][2]; }
    return s[s.length - 1];
  }

  function run(c, U, Sc, finish) {
    var Snd = U.Snd, app = U.app, ui = U.ui, white = c.white, dbg = c.debug || {};
    var teen = teenLook(c.look), R = rosters(c, teen);
    if (dbg.ceil) Object.assign(CEIL, dbg.ceil);
    var my = { id: 'lg-me', abbr: 'YOU', city: 'You', name: '', primary: TEEN_KIT.primary, secondary: TEEN_KIT.secondary, emblem: 1 };
    var opp = { id: 'lg-unc', abbr: 'UNC', city: 'Uncle', name: '', primary: '#7a3d34', secondary: '#f1eee4', emblem: 2 };
    var s = { my: my, opp: opp, home: true, lu: { us: R.us, them: R.them }, lineups: { us: R.us, them: R.them }, gplan: {} };
    var st = { step: 'open', t: 0, tStep: 0, spd: 1, want: 1, slow: false, lock: false, side: 1, um: 'stand', ug: null, uA: null, meA: null, aim: null, ld: null, windT: 0, hitT: -1,
      pulled: false, fails: 0, falls: 0, landed: null, floorT: -1, pauseT: 0, whiteOn: false, cam: 'open', camT: 0, lastVy: 0, lineId: 0, ceilSaid: false };
    var M = null, me = null, unc = null, g = null, els = {}, timers = [], room = null, hdlStop0 = null, seenBefore = false, runId = 0;
    try { seenBefore = localStorage.getItem(DONE_KEY) === '1'; } catch (e) {}
    var later = function (ms, fn) { var id = setTimeout(function () { try { if (st.step !== 'end') fn(); } catch (e) { console.warn('liga flashback', e); } }, ms); timers.push(id); return id; };
    var wait = function (ms) { return new Promise(function (res) { later(ms, res); }); };
    var until = function (fn, maxMs) {            // resolves when fn() is true (checked every frame of the script), or after maxMs
      return new Promise(function (res) { var t0 = performance.now(); (st.waits = st.waits || []).push(function () { if (fn() || performance.now() - t0 > maxMs) { res(); return true; } return false; }); });
    };
    var go = function (step) { st.step = step; st.tStep = 0; };
    var alive = function () { return st.step !== 'end' && !st.whiteOn; };

    // ---- the hooks the live game calls (g.tut)
    var hooks = {
      period: '', circle: false,
      prep: function (m) { M = m; stage(m); },
      tick: function (rdt) { tick(rdt); },
      event: function (t, o) { onEvent(t, o); },
      shoot: function () { return st.step === 'shoot'; },
      // the finger, on its way to the engine. In the drive lessons only a thumb that goes out of the SIDE of the circle
      // leaves it (out of the top would run you into his chest, out of the bottom is the step-back). When he is winding
      // up, a thumb that is still outside the circle is brought back to its edge, so the flick down reads from wherever
      // it is. The rest of the time the circle is not listening.
      pad: function (kind, x, y) {
        var r = hyp(x, y), sp = st.step;
        if (sp === 'drive1' || sp === 'drive2') { if (r > 0.93 && Math.abs(x) < 0.8 * r) { x *= 0.93 / r; y *= 0.93 / r; } return [x, y]; }
        if (sp === 'run1' || sp === 'run2') return [x, y];
        if (sp === 'snatch') { if (r > 0.84) { x *= 0.84 / r; y *= 0.84 / r; } return [x, y]; }
        return null;
      }
    };

    // ---- the gym, as the memory starts: you at the top of the key with the ball, him in front of you
    function stage(m) {
      me = m.me; unc = m._defOf(me);
      m.quarter = 1; m.clock = 600; m.clockOn = false; m.shotOn = false; m.shot = 24; m.score = [0, 0]; m.fouls = [0, 0];
      m.phase = 'live'; m.pt = 0; m.poss = 0;
      m._newPoss(0, 'advance');
      var off = m.off; off.stage = 'walk'; off.t = 0; off.iso = true; off.signaled = true; off.call = 'iso'; off.callName = ''; off.target = me; off.engine = me; off.screen = null; off.cutter = null; off.bring = null;
      var k = 0;
      m.all.forEach(function (p) {
        p.vx = p.vz = 0; p.act = null; p.drive = null; p.stun = 0; p.lookAt = null;
        if (p === me) { p.x = TOP.x; p.z = TOP.z; p.fx = 1; p.fz = 0; }
        else if (p === unc) { p.x = TOP.x + GAP_TALK; p.z = TOP.z; p.fx = -1; p.fz = 0; p.noSide = true; }
        else { p.hidden = true; p.x = -13.2 + (k % 2) * 0.9; p.z = -6.4 + Math.floor(k / 2) * 1.1; k++; p.fx = 1; p.fz = 0; }
        p.tx = p.x; p.tz = p.z;
      });
      m.ball.holder = me; m.ball.st = 'held'; m.ball.last = me; me.hold = 1; me.dribT = 1; me.hand = 1;
      me.lookAt = { x: unc.x, z: unc.z }; me.faceLook = true;
      me.top = 6.3; me.accel = 6.6;          // a quick kid
      unc.top = 7.7; unc.accel = 9.5;        // and a man who covers two metres faster than anybody that shape should
      direct(m);
    }

    // ---- direct the match. Only this one object is touched.
    function direct(m) {
      var nop = function () {};
      ['_handler', '_deadPlay', '_steal', '_gamble', '_userSteal', '_foul', '_offFoul', '_violation', '_inbound', '_offBall', '_hdlFake'].forEach(function (k) { m[k] = nop; });
      // the dribble circle is read in real seconds, however slowly the gym is moving while a lesson is up
      if (m.padI) { var I = m.padI, tick0 = I.tick; I.tick = function (dt) { return tick0.call(I, dt / clamp(st.spd, 0.05, 1)); }; }
      // nobody guards anybody: the uncle is the whole defence, and he does what this script tells him
      m._defense = function (D) { D.p.forEach(function (d) { d.def = true; if (d !== unc) { d.tx = d.x; d.tz = d.z; d.vx = d.vz = 0; } }); m.teams[0].p.forEach(function (p) { if (p !== me) { p.tx = p.x; p.tz = p.z; p.vx = p.vz = 0; } }); uncle(); };
      // a drive in a lesson is his to end, not the edge of the circle's: it runs until the shove lands or the snatch back is made
      hdlStop0 = m._hdlStop;
      m._hdlStop = function (H) { if (H === me && st.lock) return; return hdlStop0.call(m, H); };
      var userDrive = m._userDrive;
      m._userDrive = function (T, D, H, dt) {
        if (H === me && st.lock && hyp(HX - H.x, H.z) < 2.6) { H.drive.t += dt; return; }   // (never as far as a layup)
        return userDrive.call(m, T, D, H, dt);
      };
      // the thumb leaving the circle: the real commit. This is where the script learns which way you went.
      var hdlCommit = m._hdlCommit;
      m._hdlCommit = function (T, H, d, e) {
        var r = hdlCommit.call(m, T, H, d, e);
        if (H === me && (st.step === 'drive1' || st.step === 'drive2')) {
          if (H.act && H.act.type === 'stepb') H.act = null;
          if (H.drive) driven(H.drive.dir);
        }
        return r;
      };
      // the snatch back: the real 'pull' move from the real circle, nothing else
      var hdlMove = m._hdlMove;
      m._hdlMove = function (H, d, e, B) {
        var r = hdlMove.call(m, H, d, e, B);
        if (H === me && e && e.id === 'pull' && (st.step === 'snatch' || (st.step === 'run2' && hyp(unc.x - me.x, unc.z - me.z) < 2.7))) snatched();
        return r;
      };
      // "you're open": a man lying on the floor is not a contest
      var shotEV = m._shotEV;
      m._shotEV = function (p, cb, kind) {
        var e = shotEV.call(m, p, cb, kind);
        if (p === me) { e.c = 0; e.cd = null; e.prox = 0; e.trail = false; e.p = clamp(e.base + (e.cb || 0), 0.04, 0.93); e.ev = e.p * (e.three ? 3 : 2); }
        return e;
      };
      // make or miss, the ball is nobody's afterwards: it drops, bounces and rolls
      var shotLands = m._shotLands;
      m._shotLands = function () {
        var S = m.ball.shot, make = !!(S && S.make);
        shotLands.call(m);
        m._pendingInbound = null; m.phase = 'live'; m.ball.st = 'dead'; m.ball.holder = null;
        st.landed = { make: make, t: st.t };
      };
      // the poses only this memory has
      var anim = m._anim;
      m._anim = function (p, dt) {
        var A = p === unc ? st.uA : p === me ? st.meA : null;
        if (p.hidden) { p.pose = 'idle'; p.frame = 0; return; }
        if (!A) { anim.call(m, p, dt); return; }
        var f = seqAt(A, m.time);
        p.pose = f[0]; p.frame = f[1]; p.pdir = A.dir || null; p.hand = 0;
        if (A.face) { var fc = A.face === 'cam' ? toCam() : A.face; p.fx = fc[0]; p.fz = fc[1]; }
      };
    }
    function setU(name, o) { st.uA = name ? Object.assign({ seq: SEQ[name], t0: M.time, loop: false, name: name }, o || {}) : null; }
    function setMe(name, o) { st.meA = name ? Object.assign({ seq: SEQ[name], t0: M.time, loop: false, name: name }, o || {}) : null; }
    function toCam() {                                  // the way a man faces to show the lens his front
      var cs = Sc.camState && Sc.camState(); if (!cs) return [-1, 0];
      return unit(cs.x + Math.sin(cs.yaw) * cs.d - unc.x, cs.z + Math.cos(cs.yaw) * cs.d - unc.z);
    }

    // ---- the uncle, every tick of the match (st.um = what he is doing)
    function uncle() {
      var u = unc, dx = me.x - u.x, dz = me.z - u.z, d = hyp(dx, dz) || 1, m = st.um;
      u.def = true; u.guardBall = false; u.lookAt = { x: me.x, z: me.z }; u.faceLook = true; u.stun = 0;
      if (m === 'stand') { u.tx = u.x; u.tz = u.z; u.gait = 'walk'; }
      else if (m === 'goto') { u.tx = st.ug.x; u.tz = st.ug.z; u.gait = st.ug.gait || 'walk'; }
      else if (m === 'guard') {                         // in his stance, between you and the basket, sliding with you a little
        var hx = HX - me.x, hz = -me.z, hl = hyp(hx, hz) || 1;
        u.tx = me.x + hx / hl * GAP_GUARD; u.tz = me.z + hz / hl * GAP_GUARD; u.gait = 'slide'; u.guardBall = true;
      } else if (m === 'chase') {                       // you went: he turns that way and comes straight at you
        var ax = me.x + me.vx * 0.16, az = me.z + me.vz * 0.16, al = hyp(ax - u.x, az - u.z) || 1, stop = Math.max(0, al - (st.step === 'run2' ? 1.5 : 0.78));   // the second time he shadows you for a beat before he loads up
        u.tx = u.x + (ax - u.x) / al * stop; u.tz = u.z + (az - u.z) / al * stop; u.gait = 'sprint'; u.guardBall = true;
      } else if (m === 'lunge') {                       // committed: through the place you were going to be, and beyond
        u.lookAt = null; u.tx = st.aim.x + st.ld[0] * st.carry; u.tz = clamp(st.aim.z + st.ld[1] * st.carry, -6.9, 6.9); u.gait = 'sprint';
      } else if (m === 'down') { u.lookAt = null; u.tx = u.x; u.tz = u.z; u.gait = 'walk'; u.vx *= 0.9; u.vz *= 0.9; }
      void dx; void dz; void d;
    }

    // ---- what your thumb did to the scene
    function driven(dir) {                              // you left the circle: full speed, and he reacts to the side you chose
      var second = st.step === 'drive2';
      st.side = dir[1] >= 0 ? 1 : -1; st.lock = true; st.pulled = false; st.windT = 0; st.hitT = -1;
      slowmo(false); tip(null, true); ghost(null);
      st.um = 'chase'; setU(null);
      room.squeak();
      go(second ? 'run2' : 'run1');
    }
    function shoveHit() {                               // both hands, square in the chest
      var sd = unit(me.x - unc.x, me.z - unc.z), b = M.ball;
      if (!sd[0] && !sd[1]) sd = [-0.6, st.side * 0.8];
      sd = unit(sd[0] - 0.25, sd[1] + st.side * 0.35);  // out to the side you were going, and back up the floor a little
      st.lock = false; hdlStop0.call(M, me); me.drive = null; me.act = null;
      M.off.stage = 'walk'; hooks.circle = false; if (M.padI) M.padI.up();
      b.holder = null; b.st = 'dead'; b.last = me; b.x = me.x + sd[0] * 0.3; b.y = 0.95; b.z = me.z + sd[1] * 0.3; b.vx = sd[0] * 2.2 - 0.9; b.vy = 3.1; b.vz = sd[1] * 2.6;
      me.vx = sd[0] * 5.6; me.vz = sd[1] * 5.6; me.tx = clamp(me.x + sd[0] * 2.0, -13, 13); me.tz = clamp(me.z + sd[1] * 2.0, -6.8, 6.8); me.gait = 'sprint';
      me.lookAt = { x: unc.x, z: unc.z }; me.faceLook = true;
      setMe('fall', { dir: sd });
      st.um = 'stand'; unc.vx *= 0.2; unc.vz *= 0.2;
      st.falls++;
      Sc.fx({ shake: 0.42 }); room.thud(false); later(330, function () { room.thud(false); room.squeak(); });
      slowmo(false); tip(null); ghost(null);
      go(st.step === 'shove1' ? 'fall1' : 'fall2');
    }
    function snatched() {                               // the real snatch back, in time: you are not where he is going
      if (st.pulled) return; st.pulled = true;
      var dr = me.drive, dir = dr ? dr.dir : unit(me.vx, me.vz), hd = me.hd, f = unit(HX - me.x, -me.z);
      // he had already picked his spot: the place your drive was taking you
      st.aim = { x: me.x + dir[0] * 0.55, z: me.z + dir[1] * 0.55 };
      st.ld = unit(st.aim.x - unc.x, st.aim.z - unc.z); if (!st.ld[0] && !st.ld[1]) st.ld = [0, st.side];
      st.carry = 2.5;
      // you: the drive stops dead and the ball and the body come back the way they came
      st.lock = false; hdlStop0.call(M, me); me.drive = null;
      var back = unit(-dir[0] * 0.75 - f[0] * 0.55, -dir[1] * 0.75 - f[1] * 0.55);
      if (hd) { hd.ax = me.x; hd.az = me.z; hd.jx = back[0] * 1.15; hd.jz = back[1] * 1.15; }
      me.vx = back[0] * 2.8; me.vz = back[1] * 2.8; me.burst = 0.25;
      later(380, function () { if (M.padI) M.padI.up(); });
      // him: both arms into the space, and the rest of him follows them
      st.um = 'lunge'; unc.vx = st.ld[0] * 6.4; unc.vz = st.ld[1] * 6.4; unc.burst = 0.3;
      setU('miss', { dir: st.ld, face: 'cam' });
      slowmo(false); tip(null, true); ghost(null);
      try { Snd.play('coin'); } catch (e) {}
      room.squeak(); room.grunt();
      st.cam = 'after'; st.camT = 0;
      go('miss');
    }

    // ---- everything on screen that is not the game
    function build() {
      document.body.classList.add('tut-on', 'tut-cine', 'lg-on');
      els.vig = el('div', 'tut-vig lg-vig'); els.grey = el('div', 'tut-grey'); els.tip = el('div', 'tut-tip');
      [els.vig, els.grey, els.tip].forEach(function (e) { app.appendChild(e); });
      els.tap = function (e) {
        if (e.target && e.target.closest && e.target.closest('.tut-skip')) return;
        var box = els.say && els.say.querySelector('#dn-say');
        if (box && box.classList.contains('on') && U.tap) { try { U.tap(); } catch (err) {} }
      };
      document.addEventListener('pointerdown', els.tap, true);
      if (seenBefore) {
        els.skip = el('button', 'tut-skip', 'SKIP »'); els.skip.type = 'button';
        els.skip.addEventListener('click', function () { if (!st.whiteOn) whiteOut(900); });
        app.appendChild(els.skip);
      }
    }
    function tip(key, ok) {
      var t = els.tip; if (!t) return;
      var id = st.tipId = (st.tipId || 0) + 1;         // (a tip that is on its way out must not take the next one with it)
      if (!key) { if (ok) { t.classList.add('ok'); later(420, function () { if (st.tipId === id) t.classList.remove('on', 'ok'); }); } else t.classList.remove('on', 'ok'); return; }
      var T_ = TIPS[key];
      t.className = 'tut-tip lg-tip k-' + key;
      t.innerHTML = '<small>' + T_.tag + '</small><b>' + T_.cmd + '</b><p>' + T_.body + '</p>' + (T_.bar ? '<u class="lg-bar"><s></s></u>' : '') + '<i></i>';
      void t.offsetWidth; t.classList.add('on');
      try { Snd.play('alert'); } catch (e) {}
    }
    function ghost(kind) {                              // the gesture, drawn in the circle itself
      var c = ui.querySelector('#dcirc'); if (!c) return;
      var old = c.querySelector('.tut-ghost'); if (old) old.remove();
      c.classList.toggle('tut-hi', !!kind);
      if (!kind) return;
      c.appendChild(el('i', 'tut-ghost lg-g-' + kind));
    }
    function slowmo(on, k) {                            // the same grey, slowed-down hold the Normal flashback teaches in
      st.slow = !!on; st.want = on ? (k || 0.2) : 1;
      els.grey.classList.toggle('on', !!on);
      var pl = ui.querySelector('#gpl'); if (pl) pl.classList.toggle('tut-dim', !!on);
      document.body.classList.toggle('tut-slow', !!on);
    }
    function panel(on) { document.body.classList.toggle('tut-cine', !on); }
    var WHO_U = { name: 'UNCLE', sub: 'NOT A COACH', color: '#b8452f', talker: 'u', pitch: 92, jit: 0.22, ms: 46, stop: 250 };
    function sayBox() {                               // the interview's own text box, put over the game when somebody speaks
      if (els.say && els.say.isConnected) return els.say;
      var w = el('div', 'tut-say lg-say');
      w.innerHTML = '<div class="dn-say" id="dn-say"><div class="dn-who"><b></b><span></span></div><p id="dn-txt"></p><i id="dn-next"></i></div>';
      ui.appendChild(w); els.say = w; return w;
    }
    function say(segs, o) {
      o = o || {};
      if (!alive()) return Promise.resolve();
      sayBox().classList.toggle('lg-red', !!o.red);
      var words = 0; segs.forEach(function (sg) { var tx = typeof sg === 'string' ? sg : sg.b || sg.g || ''; words += tx.length; });
      if (!o.who && !o.keep) { setU('talk', { loop: true, face: 'cam' }); later(words * 50 + 500, function () { if (st.uA && st.uA.name === 'talk') setU('stare', { loop: true, face: 'cam' }); }); }
      // a line waits for a tap (a tap while it types finishes it); left alone it moves on by itself after a read
      var p, lid = ++st.lineId, done = false, auto = o.auto == null ? Math.max(4600, words * 100 + 2800) : o.auto;
      try { p = U.say(segs, { who: o.who || WHO_U, hold: !!o.hold, auto: U.tap || o.hold ? 0 : auto }); } catch (e) { p = Promise.resolve(); }
      p = Promise.resolve(p).then(function () { done = true; });
      if (U.tap && !o.hold) later(auto, function () { if (done || st.lineId !== lid) return; U.tap(); later(80, function () { if (!done && st.lineId === lid) U.tap(); }); });
      return p;
    }
    function hush() { var box = els.say && els.say.querySelector('#dn-say'); if (box) box.classList.remove('on'); }

    // ---- the scenes that are not lessons (each one waits for the thing before it)
    function intro() {
      var id = runId;
      var ok = function () { return alive() && id === runId; };
      return wait(900).then(function () {
        if (!ok()) return;
        return say(['You come cry because man at court elbow you?']);
      }).then(function () {
        if (!ok()) return;
        hush(); setU('laugh', { loop: true, face: 'cam' }); room.laugh(); st.cam = 'laugh'; st.camT = 0;
        return wait(2150);
      }).then(function () {
        if (!ok()) return;
        st.cam = 'two'; st.camT = 0;
        return say(['And you think you can play in ', { g: 'La Liga' }, '?']);
      }).then(function () {
        if (!ok()) return;
        hush(); setU(null); st.um = 'goto'; st.ug = { x: me.x + GAP_NEAR, z: me.z, gait: 'walk' };   // he steps up to you
        return until(function () { return hyp(unc.x - st.ug.x, unc.z - st.ug.z) < 0.12; }, 1600);
      }).then(function () {
        if (!ok()) return;
        st.um = 'stand'; setU('beckon', { loop: true, face: 'cam' });
        return say(['Come here poosy-cat, ', { p: 220 }, { b: 'drive.' }], { keep: true });
      }).then(function () {
        if (!ok()) return;
        hush(); setU(null); st.um = 'guard';             // and drops into his stance
        st.cam = 'play'; st.camT = 0; panel(true);
        return wait(1150);
      }).then(function () { if (ok()) lesson('drive1'); });
    }
    function lesson(kind) {                             // 'drive1' | 'drive2': grey, slow, the circle lit, and the game waits for your thumb
      if (!alive()) return;
      M.off.stage = 'action'; hooks.circle = true; panel(true); Sc.marker(true);
      me.lookAt = { x: HX, z: 0 }; st.um = 'guard'; setU(null); setMe(null);
      slowmo(true, 0.2); go(kind);
      later(320, function () { if (st.step === kind) { tip(kind === 'drive1' ? 'drive' : 'again'); ghost('drive'); } });
    }
    function scold() {                                  // you are on the floor, he is not impressed
      var id = runId, first = st.step === 'fall1';
      var ok = function () { return alive() && id === runId; };
      var p = first
        ? say([{ fx: function () { shakeWord(); } }, { g: 'Жалкий!' }, ' You are even softer than poosy-cat… ', { p: 320 }, 'even softer than those in soft baby-feet american league, ', { p: 260 }, 'try again.'], { red: true })
        : say([{ fx: function () { shakeWord(); } }, { g: 'Жалкий!' }, ' ', { p: 200 }, 'Too slow. ', { p: 200 }, 'Try again.'], { red: true, auto: 3600 });
      go('scold');
      return p.then(function () {
        if (!ok()) return;
        hush(); setU('stare', { loop: true, face: 'cam' });
        return recover();
      });
    }
    function shakeWord() {                              // the picture jumps as the word lands
      Sc.fx({ shake: 0.3 }); room.thud(false);
      app.classList.remove('lg-shake'); void app.offsetWidth; app.classList.add('lg-shake');
      later(520, function () { app.classList.remove('lg-shake'); });
    }
    function recover() {                                // up, fetch the ball, back to the top of the key; he goes back to his spot and waits
      var id = runId, b = M.ball;
      var ok = function () { return alive() && id === runId; };
      go('getup'); st.cam = 'play'; st.camT = 0;
      setMe('getup', { dir: st.meA && st.meA.dir });
      return wait(Math.round(seqLen(SEQ.getup) * 1000) - 20).then(function () {
        if (!ok()) return;
        setMe(null); me.lookAt = null; me.faceLook = false; go('fetch');
        setU(null); st.um = 'goto'; st.ug = { x: TOP.x + GAP_GUARD, z: TOP.z, gait: 'walk' };
        return until(function () { me.tx = b.x; me.tz = b.z; me.gait = hyp(b.x - me.x, b.z - me.z) > 2.2 ? 'jog' : 'walk'; return hyp(b.x - me.x, b.z - me.z) < 0.62 && b.y < 0.9; }, 7000);
      }).then(function () {
        if (!ok()) return;
        b.holder = me; b.st = 'held'; b.last = me; b.vx = b.vy = b.vz = 0; me.hold = 0.5; me.dribT = 1; me.hand = 1; room.bounce(2);
        go('back');
        return until(function () { me.tx = TOP.x; me.tz = TOP.z; me.gait = 'jog'; var near = hyp(TOP.x - me.x, TOP.z - me.z) < 0.3; if (hyp(TOP.x - me.x, TOP.z - me.z) < 1.6) { me.lookAt = { x: HX, z: 0 }; me.faceLook = true; } return near && hyp(me.vx, me.vz) < 0.4; }, 8000);
      }).then(function () {
        if (!ok()) return;
        me.lookAt = { x: HX, z: 0 }; me.faceLook = true; st.um = 'guard';
        return wait(450);
      }).then(function () { if (ok()) lesson('drive2'); });
    }

    // ---- the script, one frame at a time (real seconds)
    function tick(rdt) {
      if (!M || st.step === 'end') return;
      st.t += rdt; st.tStep += rdt; st.camT += rdt;
      var ts = st.tStep, b = M.ball, sp = st.step, du = hyp(unc.x - me.x, unc.z - me.z);
      // time: slow while a lesson is on the screen, real the moment you have done it
      st.spd += (st.want - st.spd) * (1 - Math.exp(-rdt * (st.want < st.spd ? 14 : 12)));
      if (Math.abs(st.want - st.spd) < 0.006) st.spd = st.want;
      Sc.setMatchSpeed(st.spd);
      M.shot = 24; M.clock = 600;
      if (st.waits && st.waits.length) st.waits = st.waits.filter(function (f) { var done = false; try { done = f(); } catch (e) { done = true; } return !done; });
      // a ball nobody holds stays in the gym, and you can hear it
      if (!b.holder && b.st === 'dead') {
        if (Math.abs(b.x) > 13.4) { b.x = 13.4 * Math.sign(b.x); b.vx *= -0.5; }
        if (Math.abs(b.z) > 7.1) { b.z = 7.1 * Math.sign(b.z); b.vz *= -0.5; }
        if (st.lastVy < -0.9 && b.vy >= 0 && b.y < 0.2) { room.bounce(-st.lastVy); if (st.landed && st.floorT < 0) st.floorT = 0; }
        st.lastVy = b.vy;
        if (st.landed && st.floorT < 0 && b.y < 0.16 && Math.abs(b.vy) < 0.7) st.floorT = 0;
      }
      camera(rdt);

      if (sp === 'open') { if (ts > 3.3 && !st.introOn) { st.introOn = true; st.cam = 'two'; st.camT = 0; intro(); } return; }
      if (sp === 'run1' || sp === 'run2') {
        // he is on you: the first time the shove simply comes; the second time you are given the one beat it takes to see it
        var close = sp === 'run1' ? 1.42 : 1.8;
        if ((sp === 'run1' || ts >= 0.3) && (du < close || ts > 1.3)) {
          setU('wind', { dir: [me.x - unc.x, me.z - unc.z], face: 'cam' }); st.windT = 0; room.grunt();
          if (sp === 'run1') go('wind1');
          else { go('snatch'); slowmo(true, 0.085); tip('snatch'); ghost('snatch'); }
        }
        return;
      }
      if (sp === 'wind1' || sp === 'snatch') {
        st.windT += rdt * st.spd;
        if (st.uA) st.uA.dir = [me.x - unc.x, me.z - unc.z];
        var W = sp === 'wind1' ? 0.15 : 0.3;
        if (sp === 'snatch') { var bar = els.tip.querySelector('.lg-bar s'); if (bar) bar.style.transform = 'scaleX(' + clamp(1 - st.windT / W, 0, 1).toFixed(3) + ')'; }
        if (st.windT >= W) {                                            // too late: here it comes
          if (sp === 'snatch' && st.slow) { slowmo(false); tip(null); ghost(null); }
          if (du < 1.02 || st.windT > W + 0.3) {
            setU('shove', { dir: [me.x - unc.x, me.z - unc.z], face: 'cam' }); st.hitT = 0;
            go(sp === 'wind1' ? 'shove1' : 'shove2');
          }
        }
        return;
      }
      if (sp === 'shove1' || sp === 'shove2') { st.hitT += rdt * st.spd; if (st.hitT >= 0.06) shoveHit(); return; }
      if (sp === 'fall1' || sp === 'fall2') {
        if (ts > 0.5 && st.uA && st.uA.name === 'shove') setU('stare', { loop: true, face: 'cam' });
        if (ts > 0.75 && st.cam !== 'low') { st.cam = 'low'; st.camT = 0; panel(false); Sc.marker(false); }
        if (ts > 1.9) scold();
        return;
      }
      if (sp === 'miss') {
        if (ts >= MISS_DOWN && !st.downed) { st.downed = true; st.um = 'down'; Sc.fx({ shake: 0.5 }); room.thud(true); }
        if (st.downed && hyp(unc.vx, unc.vz) < 0.35) {   // he has stopped sliding: now nothing happens, for exactly two and a half seconds
          M.off.stage = 'walk'; hooks.circle = false; me.lookAt = { x: HX, z: 0 }; me.faceLook = true; me.dribT = 1;
          st.pauseT = 0; go('pause');
        }
        return;
      }
      if (sp === 'pause') {
        st.pauseT += rdt;
        if (st.pauseT >= 2.5) {
          M.off.stage = 'action'; hooks.circle = true; go('shoot'); tip('shoot');
          var pl = ui.querySelector('#gpl'); if (pl) pl.classList.add('tut-shoot');
        }
        return;
      }
      if (sp === 'shoot') return;                       // waiting for your thumb on SHOOT (see onEvent: 'meter')
      if (sp === 'shot') {
        if (st.floorT >= 0) st.floorT += rdt;
        if (st.floorT > 1.35 || ts > 9) ceiling();      // it has come down and had its bounce: cut
        return;
      }
      if (sp === 'ceil') { ceilTick(rdt); return; }
    }

    function onEvent(type, o) {
      if (type === 'meter' && st.step === 'shoot') { tip(null, true); go('shot'); return; }
      if (type === 'score' && o && o.team === 0) { try { Snd.play('swish'); } catch (e) {} return; }
      if (type === 'miss') { room.clank(); return; }
    }

    // ---- the camera (always directed here: the gym is small and the walls are close)
    function camera(rdt) {
      var cmode = st.cam, t = st.camT, o;
      if (cmode === 'open') {             // the white lifts on the whole gym, and the lens comes down the floor to the two of you
        var u = ease(t / 3.4), a = { x: 6.2, y: 2.3, z: -0.4, d: 16.5, h: 3.1, yaw: -Math.PI / 2 + 0.46 }, e2 = two();
        o = { x: lerp(a.x, e2.x, u), y: lerp(a.y, e2.y, u), z: lerp(a.z, e2.z, u), d: lerp(a.d, e2.d, u), h: lerp(a.h, e2.h, u), yaw: lerp(a.yaw, e2.yaw, u), k: 6, snap: st.t < 0.05 };
      } else if (cmode === 'two') { o = two(); o.k = 2.4; }
      else if (cmode === 'laugh') { o = two(); o.d -= 1.0; o.y += 0.22; o.h -= 0.15; o.k = 1.6; }                              // in on the laugh
      else if (cmode === 'low') {         // from the floor beside you, looking up at him
        var dm = hyp(me.x - unc.x, me.z - unc.z), yb = Math.atan2(me.x - unc.x, me.z - unc.z), dd = clamp(dm + 2.5, 4.4, 6.6);
        if (t < 0.05 || st.lowOff == null) {   // keep the lens clear of the walls and what hangs on them, wherever you landed
          var offs = [0.36, -0.36, 0.75, -0.75, 1.15, -1.15], oi, cx, cz; st.lowOff = 0.36;
          for (oi = 0; oi < offs.length; oi++) { cx = unc.x + Math.sin(yb + offs[oi]) * dd; cz = unc.z + Math.cos(yb + offs[oi]) * dd; if (Math.abs(cz) < 6.7 && cx > -9 && cx < 10.6) { st.lowOff = offs[oi]; break; } }
        }
        o = { x: unc.x, y: 1.4, z: unc.z, d: dd, h: -0.42, yaw: yb + st.lowOff, k: 2.2 };
      } else if (cmode === 'play') { o = behind(me.x, me.z); o.k = 2.6; }
      else if (cmode === 'after') {       // you with the ball, and him on the floor, both in the picture
        var sep = hyp(unc.x - me.x, unc.z - me.z), q = clamp(0.42 - Math.max(0, sep - 3) * 0.04, 0.25, 0.42);
        o = behind(me.x + (unc.x - me.x) * q, me.z + (unc.z - me.z) * q); o.d += clamp(sep * 0.55, 0, 3.2); o.h += clamp(sep * 0.12, 0, 0.7); o.k = 1.8;
      }
      else return;
      Sc.cine(o);
    }
    function two() {                      // over your shoulder at him
      return { x: unc.x - 0.5, y: 1.3, z: unc.z, d: 4.35, h: 0.5, yaw: -Math.PI / 2 + 0.36 };
    }

    // ---- the end: the ceiling, the broken basket, you, and one line
    function ceiling() {
      if (st.step === 'ceil') return;
      go('ceil'); st.cam = 'ceil'; st.ceilT = 0;
      hooks.circle = false; panel(false); Sc.marker(false); tip(null); ghost(null); slowmo(false);
      var pl = ui.querySelector('#gpl'); if (pl) pl.classList.remove('tut-shoot', 'tut-dim');
      if (els.skip) els.skip.remove();
      Sc.cine({ x: CEIL.x, y: CEIL.y, z: CEIL.z, d: CEIL.d, h: CEIL.h, yaw: CEIL.yaw, k: 0.6, snap: true });
      document.body.classList.add('lg-ceil');
      // you, leaning into the bottom of the frame
      var bust = el('div', 'lg-bust'), cv = null;
      try { cv = HR.Sprites && HR.Sprites.bust ? HR.Sprites.bust(teen, TEEN_KIT, 'frown') : null; } catch (e) { cv = null; }
      if (cv) {   // (his shirt carried on down, so the text box can sit across his chest)
        var ext = 34, copy = document.createElement('canvas'), cg; copy.width = cv.width; copy.height = cv.height + ext; cg = copy.getContext('2d'); cg.imageSmoothingEnabled = false;
        cg.drawImage(cv, 0, 0); cg.drawImage(cv, 0, cv.height - 1, cv.width, 1, 0, cv.height, cv.width, ext); bust.appendChild(copy);
      }
      ui.appendChild(bust); els.bust = bust;
    }
    function ceilTick(rdt) {
      st.ceilT += rdt;
      var t = st.ceilT;
      Sc.cine({ x: CEIL.x, y: CEIL.y, z: CEIL.z, d: CEIL.d, h: CEIL.h, yaw: CEIL.yaw + t * 0.004, k: 0.6 });   // it hardly moves
      if (t > 2.3 && !st.bustIn) { st.bustIn = true; els.bust.classList.add('in'); }                            // quiet first, then he comes into it, slowly
      if (t > 6.1 && !st.ceilSaid) {
        st.ceilSaid = true;
        var who = { name: String(c.name || 'Rookie').toUpperCase(), sub: c.team ? 'PICK ' + c.pick + ' · ' + String((c.team.city || '') + ' ' + (c.team.name || '')).toUpperCase() : 'LA LIGA', color: '#2f7dff', talker: 'y', pitch: 150, jit: 0.2, ms: 70, stop: 340 };
        say(['That was the day ', { p: 380 }, 'my uncle died…'], { who: who, hold: true }).then(function () { later(3100, function () { whiteOut(5000); }); });   // and it is left to sit
        later(11000, function () { whiteOut(5000); });   // (never stuck on the line)
      }
    }

    // ---- the same white that ended the interview takes the screen again
    function whiteOut(ms) {
      if (st.whiteOn) return; st.whiteOn = true; runId++;
      if (els.skip) els.skip.remove();
      try { localStorage.setItem(DONE_KEY, '1'); } catch (e) {}
      if (room) room.stop(ms / 1000 * 0.8);
      if (!white || !white.isConnected) { later(ms, finish); return; }
      white.classList.remove('fade', 'full', 'go'); white.style.transition = ''; white.style.opacity = ''; white.style.pointerEvents = '';
      void white.offsetWidth;
      white.style.setProperty('--wd', ms + 'ms'); white.classList.add('go');
      var cv = document.getElementById('scene'); if (cv) { cv.style.setProperty('--wd', ms + 'ms'); cv.classList.add('tut-bloom'); }
      try { Snd.play('whiteout'); } catch (e) {}
      later(ms, function () { white.classList.add('full'); later(650, finish); });
    }

    function cleanup() {
      st.step = 'end'; runId++; HR.Tutorial._ligaRun = null;
      timers.forEach(clearTimeout);
      try { if (room) room.stop(0.3); } catch (e) {}
      try { document.removeEventListener('pointerdown', els.tap, true); } catch (e) {}
      try { Sc.pauseMatch(false); Sc.marker(true); } catch (e) {}
      try { U.end(); } catch (e) { console.warn('liga flashback end', e); }
      Object.keys(els).forEach(function (k) { if (els[k] && els[k].remove) els[k].remove(); });
      document.body.classList.remove('tut-on', 'tut-cine', 'tut-slow', 'tut-hud', 'lg-on', 'lg-ceil');
      app.classList.remove('lg-shake');
      var cv = document.getElementById('scene'); if (cv) { cv.classList.remove('tut-bloom', 'tut-in'); cv.style.removeProperty('--wd'); }
    }

    // ---- go
    build();
    g = U.begin({ s: s, hooks: hooks, scene: { look: teen, kit: TEEN_KIT, oppKit: UNCLE_KIT, team: my, opp: opp, lineups: s.lineups, gym: { v: 1 } } });
    if (!g) { cleanup(); return null; }
    room = Room(Snd);
    Sc.marker(false);
    setU('stare', { loop: true, face: [-1, 0.3] });
    camera(0);
    // the white lifts off the memory, slowly, as it does for every origin
    var cv = document.getElementById('scene'); if (cv) cv.classList.add('tut-in');
    if (white && white.isConnected) {
      white.classList.remove('go'); white.classList.add('full');
      white.style.transition = 'opacity 2.8s cubic-bezier(.4, 0, .5, 1)';
      requestAnimationFrame(function () { requestAnimationFrame(function () { white.style.opacity = '0'; white.style.pointerEvents = 'none'; }); });
    }
    // (testing: c.debug.at = 'drive1' | 'drive2' | 'shoot' | 'ceil' starts the memory there)
    if (dbg.at) {
      st.introOn = true; hush();
      if (dbg.at === 'drive1') { st.cam = 'play'; later(300, function () { lesson('drive1'); }); }
      else if (dbg.at === 'drive2') { st.cam = 'play'; st.falls = 1; later(300, function () { lesson('drive2'); }); }
      else if (dbg.at === 'shoot') { st.cam = 'play'; later(300, function () { panel(true); Sc.marker(true); unc.x = me.x + 1.6; unc.z = me.z + 2.2; st.um = 'down'; setU('miss', { dir: [0.3, 1], t0: M.time - 5 }); st.downed = true; go('miss'); }); }
      else if (dbg.at === 'ceil') later(300, ceiling);
    }
    var api = { cleanup: cleanup, st: st, M: function () { return M; }, hooks: hooks };
    HR.Tutorial._ligaRun = api;                      // (for tests and the console)
    return api;
  }

  // ------------------------------------------------------------------ registration
  // HR.Tutorial.start(ctx) (tutorial.js, contract v18) calls HR.Tutorial.flashbacks[ctx.origin](ctx, U, Sc, finish) and
  // expects { cleanup } back. If this file is ever loaded without that dispatcher, start() is wrapped here instead so
  // the La Liga origin still gets its memory; every other origin goes to whatever start() was before.
  function start(c) {
    var U = HR.UI && HR.UI.tut, Sc = HR.Scene;
    if (!c || !U || !Sc || !Sc.startMatch || !HR.Match) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false, S = null;
      var finish = function () { if (done) return; done = true; try { if (S) S.cleanup(); } catch (e) { console.warn('liga flashback cleanup', e); } resolve(); };
      try { S = run(c, U, Sc, finish); } catch (e) { console.warn('liga flashback', e); finish(); }
      if (!S) finish();
    });
  }
  var T = HR.Tutorial = HR.Tutorial || {}, dispatched = !!(T.flashbacks && typeof T.start === 'function');
  T.flashbacks = T.flashbacks || {};
  T.flashbacks.c_liga = run;
  if (!dispatched) {
    var start0 = T.start;
    T.start = function (c) {
      if (c && c.origin === 'c_liga') return start(c);
      return typeof start0 === 'function' ? start0.apply(T, arguments) : Promise.resolve();
    };
  }
})();
