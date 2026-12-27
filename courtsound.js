/* Hardwood Rise: the sound of a live game (v124, chants v125, Shine: "add crowd cheering, crowd pops on scores, "lets go (team name) lets
   go" and a universal "defence, clap clap clap, defence" ... smooth transitioning dribble sounds and shoe squeaks").
   HR.CourtSound listens to the same things the picture is drawn from. It never touches the game.
     load(ctx, team)     fetch and decode the files (sound-src/ makes them), and the home team's chant
     update(M, o)        every frame of a live game. o: { ctx, mode 'arena' | 'gym' | 'park', home 0 | 1 | null (nobody's building),
                         names [us, them], speed, paused, sim, muted, pan(x, z) -> -1..1 }. Not called for half a second = the game is over: it fades out
     event(type, o)      the engine's events (match.js _ev)
     takes(name)         ui.js Snd.play asks first: true = a real sound stands in for that beep
   The floor: a bounce is heard when the ball that is drawn is at the floor, whatever pose or speed he is in, and how hard, how high
   and how close together they are is eased from one to the next, so walking it up, sizing up and taking off run into each other.
   Shoes squeak when a man's speed really changes. The building: a hum that follows the game (hype), pops, groans, boos, chants.
   Everything goes by sides, score and clock, never by who is playing. A team with no recorded name still gets "let's go". */
(function () {
  'use strict';
  var HR = typeof window !== 'undefined' ? (window.HR = window.HR || {}) : {};
  // where each sound is in its file: [start, length] in seconds (sound-src/render.py prints these)
  var COURT = { b0: [0.09, 0.42], b1: [0.6, 0.42], b2: [1.11, 0.42], b3: [1.62, 0.42], q0: [2.13, 0.208], q1: [2.428, 0.084], q2: [2.601, 0.269], q3: [2.96, 0.07], q4: [3.12, 0.06], q5: [3.27, 0.058], q6: [3.418, 0.146], q7: [3.653, 0.057], l0: [3.8, 0.51], l1: [4.4, 0.452], l2: [4.942, 0.403], l3: [5.435, 0.269], s0: [5.794, 0.13], s1: [6.014, 0.13], s2: [6.234, 0.13], s3: [6.454, 0.124], s4: [6.668, 0.128], s5: [6.886, 0.126], s6: [7.102, 0.13], s7: [7.322, 0.126], n0: [7.538, 0.418], n1: [8.046, 0.418], n2: [8.554, 0.418], r0: [9.062, 0.7], r1: [9.852, 0.7], r2: [10.642, 0.7], r3: [11.432, 0.7], d0: [12.222, 0.95], d1: [13.262, 0.95], d2: [14.302, 0.95], c0: [15.342, 0.18], c1: [15.612, 0.18], c2: [15.882, 0.18], w0: [16.152, 0.7], w1: [16.942, 0.7], w2: [17.732, 0.7], h0: [18.522, 1.9] };
  var CROWD = { y0: [0.09, 3.4], y1: [3.58, 3.4], y2: [7.07, 3.4], R0: [10.56, 5.2], R1: [15.85, 5.2], R2: [21.14, 5.2], g0: [26.43, 2.5], g1: [29.02, 2.5], B0: [31.61, 3.8], o0: [35.5, 3], o1: [38.59, 3], organ: [41.68, 2.89] };
  // the chants, a file each (sfx/chant_<name>.mp3, sound-src/chants.py): the whole line and its claps, and how long one round lasts
  var ROUND = { comets: 2.92, anchors: 2.92, rattlers: 2.92, owls: 2.92, volts: 2.92, foxes: 2.92, gulls: 2.92, yetis: 3.052, lanterns: 2.92, herons: 2.92, rhinos: 3.003, sundogs: 2.84, krakens: 2.92, tides: 2.92, bison: 2.92, phantoms: 2.92, golems: 3.015, corsairs: 2.92, stags: 2.92, coyotes: 2.92, meteors: 2.92, wraiths: 2.92, condors: 2.92, scorpions: 2.92, narwhals: 3.052, stingrays: 2.92, boars: 2.954, crocs: 2.856, kites: 2.92, monarchs: 2.92, go: 3.2, de: 2.12, mvp: 2.95, charge: 1.6 };
  var V = '?v=3', PAD = 0.09;
  // the frames where the ball is on the floor, pose by pose (sprites.js), and how many frames the pose has
  var LOW = { dribble: [2], signal: [2], dribwalk: [2, 6], dribrun: [2, 6], sizeup: [2, 5], post: [3], cross: [1], drivef: [3], drive: [2] };
  var NFR = { dribble: 4, signal: 4, dribwalk: 8, dribrun: 8, sizeup: 6, post: 4, cross: 4, drivef: 8, drive: 6 };
  var STEPS = { walk: 0.3, dribwalk: 0.35, run: 0.8, dribrun: 0.8, sprint: 1, drive: 1, drivef: 1, slide: 0.55 };
  var GAP = 0.25, SQ = 15;   // the closest two bounces can be; how hard he has to change his speed for his shoes to sing (m/s2)
  var ctx = null, N = null, buf = {}, loading = {}, shift = 0, S = null, last = {}, freeT = 0, live = [];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  function clock() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  function any(a) { return a[Math.floor(Math.random() * a.length)]; }

  // ------------------------------------------------------------------ files and wiring
  function get(id, src) {
    if (buf[id] || loading[id]) return;
    loading[id] = true;
    fetch(src + V).then(function (r) { if (!r.ok) throw new Error(src + ' ' + r.status); return r.arrayBuffer(); })
      .then(function (ab) { return new Promise(function (ok, no) { var p = ctx.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); }); })
      .then(function (b) {
        loading[id] = false; buf[id] = b;
        if (id === 'court') {   // some browsers leave the mp3 encoder's silence in front: find the first bounce and move everything by that
          var d = b.getChannelData(0), n = Math.min(d.length, Math.floor(b.sampleRate * 0.3)), i = 0; while (i < n && Math.abs(d[i]) < 0.12) i++;
          shift = i < n ? clamp(i / b.sampleRate - PAD - 0.002, -0.02, 0.09) : 0;
        }
      }).catch(function (e) { setTimeout(function () { loading[id] = false; }, 5000); if (window.console) console.warn('HR.CourtSound', e && e.message || e); });
  }
  function chantOf(n) { n = String(n || '').toLowerCase().replace(/[^a-z]/g, ''); return ROUND[n] && !/^(go|de|mvp|charge)$/.test(n) ? 'chant_' + n : 'chant_go'; }
  function load(c, team) {
    if (!c) return; ctx = c;
    get('court', 'sfx/court.mp3'); get('crowd', 'sfx/crowd.mp3'); get('bed', 'sfx/crowd_bed2.mp3');
    var want = team ? [chantOf(team), 'chant_de', 'chant_mvp', 'chant_charge'] : [];
    Object.keys(buf).forEach(function (k) { if (k.indexOf('chant_') === 0 && want.indexOf(k) < 0) delete buf[k]; });
    want.forEach(function (k) { get(k, 'sfx/' + k + '.mp3'); });
  }
  function gain(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  function wire() {
    if (N && N.ctx === ctx) return N;
    var out = gain(0.9), lim = ctx.createDynamicsCompressor(), floor = gain(1), crowd = gain(1), soft = ctx.createBiquadFilter();
    lim.threshold.value = -14; lim.ratio.value = 5; lim.attack.value = 0.004; lim.release.value = 0.2; out.connect(lim); lim.connect(ctx.destination);
    floor.connect(out); soft.type = 'lowpass'; soft.frequency.value = 5000; crowd.connect(soft); soft.connect(out);
    var n = Math.floor(ctx.sampleRate * 0.7), ir = ctx.createBuffer(1, n, ctx.sampleRate), d = ir.getChannelData(0), y = 0;   // the room the floor sounds are in
    for (var i = 0; i < n; i++) { var t = i / ctx.sampleRate; y += ((Math.random() * 2 - 1) - y) * 0.35; d[i] = t < 0.012 ? 0 : y * Math.exp(-t * 7.5); }
    var rv = ctx.createConvolver(), wet = gain(0.3); rv.buffer = ir; floor.connect(rv); rv.connect(wet); wet.connect(out);
    var ball = ctx.createBiquadFilter(); ball.type = 'peaking'; ball.frequency.value = 1000; ball.Q.value = 0.5; ball.gain.value = 9; ball.connect(floor);   // the slap of the ball, so a phone's little speaker carries it
    return (N = { ctx: ctx, ball: ball, out: out, floor: floor, crowd: crowd, soft: soft, wet: wet });
  }
  function to(p, v, s) { var t = ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + Math.max(0.01, s)); }
  // one sound: from = 'court' | 'crowd' | a chant name's own file. Returns { s, g } so it can be faded
  function hit(from, k, vol, o) {
    o = o || {}; CS.log && CS.log(k || from, vol, o);
    var b = buf[from], q = from === 'court' ? COURT[k] : from === 'crowd' ? CROWD[k] : null;
    if (!b || !N || vol < 0.004) return null;
    var s = ctx.createBufferSource(), g = gain(vol), at = (q ? q[0] : PAD) + shift, end = g; s.buffer = b; s.playbackRate.value = o.rate || 1; s.connect(g);
    if (o.pan && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = clamp(o.pan, -0.85, 0.85); g.connect(end); }
    end.connect(o.dst || (from === 'court' ? (/^b/.test(k) ? N.ball : N.floor) : N.crowd));
    if (q) s.start(o.at || 0, Math.max(0, at), q[1]); else s.start(o.at || 0, Math.max(0, at));
    s.onended = function () { try { end.disconnect(); } catch (e) { /* gone */ } };
    return { s: s, g: g };
  }
  function pick(p, n) { var i = Math.floor(Math.random() * n); if (i === last[p]) i = (i + 1) % n; last[p] = i; return p + i; }   // never the same take twice running
  function floor(p, n, vol, o) { return hit('court', pick(p, n), vol, o); }

  // ------------------------------------------------------------------ the floor
  function where(P) {   // how close and which side: you (or the ball, when you're only watching) are the middle
    var M = S.M, f = M.me && !M.autoMe ? M.me : M.ball, d = hyp(P.x - f.x, P.z - f.z), pan = 0;
    try { pan = S.o.pan ? S.o.pan(P.x, P.z) || 0 : 0; } catch (e) { /* middle */ }
    return { v: 1 / (1 + d * d / 110), pan: pan * 0.7 };
  }
  function bounce(P, hard, low) {
    var t = S.M.time, gap = t - S.bT; if (gap < (low ? 0.17 : GAP)) return;
    if (gap > 1.2) S.bV = hard; else S.bV += (hard - S.bV) * 0.45;   // eased: a new gear comes in over two or three bounces
    S.bG += (clamp(gap, 0.2, 0.7) - S.bG) * 0.5; S.bT = t;
    var w = where(P), quick = clamp((0.5 - S.bG) / 0.3, 0, 1);        // quicker is lower, so softer and a touch higher in pitch
    floor('b', 4, 0.62 * S.bV * (1 - 0.3 * quick) * w.v * (0.94 + Math.random() * 0.12), { rate: 0.95 + 0.09 * quick + (low ? 0.05 : 0) + Math.random() * 0.03, pan: w.pan });
  }
  function passed(a, b, n, list) {   // did the frames going from a to b go through one of these
    for (var k = 1, d = (b - a + n) % n; k <= d && k <= 3; k++) if (list.indexOf((a + k) % n) >= 0) return true; return false;
  }
  function ballTick() {
    var M = S.M, b = M.ball, H = b.holder, i = S.b, sp, w;
    if (b.st === 'held' && i.st === 'pass' && H) { w = where(H); floor('c', 3, 0.42 * w.v, { pan: w.pan, rate: 0.95 + Math.random() * 0.1 }); }
    if (H && b.st === 'held' && !b.rp) {
      sp = hyp(H.vx, H.vz); var hard = clamp(0.62 + sp * 0.055, 0.6, 1), same = i.h === H && i.pose === H.pose;
      if (H.pose === 'handle' && H.hd) {
        var ph = H.hd.ph || 0, sd = (H.hd.bl || 0) < 0 ? -1 : 1;
        if (same && i.ph < 0.5 && ph >= 0.5) bounce(H, hard);
        else if (same && sd !== i.sd && H.hd.bh < 0.4) bounce(H, hard * 0.85, true);   // through the middle: down low, hand to hand
        i.ph = ph; i.sd = sd;
      } else if (LOW[H.pose]) {
        var n = NFR[H.pose], f0 = same ? i.f : (H.frame - 1 + n) % n;
        if (f0 !== H.frame && passed(f0, H.frame, n, LOW[H.pose])) bounce(H, hard);
      }
      i.pose = H.pose; i.f = H.frame;
    } else { i.pose = ''; if (b.rp && b.rp.bounce && b.rp.T) { var e = b.rp.t / b.rp.T; if (i.rp < 0.55 && e >= 0.55) bounce(b, 0.6); i.rp = e; } else i.rp = 0; }
    if (!H && i.vy < -0.9 && b.vy >= 0 && b.y < 0.4) { w = where(b); floor('b', 4, clamp(-i.vy / 7, 0.1, 0.9) * 0.6 * w.v, { pan: w.pan, rate: 0.96 + Math.random() * 0.05 }); }   // on its own: each one softer
    i.h = H; i.st = b.st; i.vy = b.vy;
  }
  function squeak(P, k, long) {
    var t = S.M.time; if (t - S.sqT < 0.2 || t - (P._sq || -9) < 0.75) return; S.sqT = P._sq = t;
    var w = where(P), H = S.M.ball.holder, near = H ? hyp(P.x - H.x, P.z - H.z) : 5, v = (P.isMe ? 1 : near < 2.5 ? 0.85 : 0.45) * w.v * clamp(k, 0.4, 1);
    if (long) floor('l', 4, 0.4 * v, { pan: w.pan, rate: 0.94 + Math.random() * 0.14 }); else floor('q', 8, 0.5 * v, { pan: w.pan, rate: 0.9 + Math.random() * 0.22 });
  }
  function feetTick(dt) {
    var M = S.M, H = M.ball.holder; S.steps = Math.min(3, S.steps + dt * 5);
    M.all.forEach(function (p) {
      if (p.hidden) return;
      var q = p._cs || (p._cs = { vx: p.vx, vz: p.vz, ax: 0, az: 0, n: 0, y: 0 }), sp = hyp(p.vx, p.vz), was = hyp(q.vx, q.vz), k = 1 - Math.exp(-dt / 0.05);
      q.ax += ((p.vx - q.vx) / dt - q.ax) * k; q.az += ((p.vz - q.vz) / dt - q.az) * k;
      var a = hyp(q.ax, q.az), air = (p.y || 0) > 0.05;
      if (!air && q.y > 0.2) { var l = where(p); floor('s', 8, 0.4 * l.v, { pan: l.pan, rate: 0.8 }); if (Math.random() < 0.3) squeak(p, 0.6); }   // lands
      // braking or cutting, not just setting off: he was moving, and the change is across or against the way he was going
      if (!air && was > 2 && a > SQ && (q.ax * q.vx + q.az * q.vz) / was < a * 0.35) squeak(p, a / 32, a > 27 && was > 4.4);
      q.vx = p.vx; q.vz = p.vz; q.y = p.y || 0;
      var g = STEPS[p.pose]; if (!g || air) return;
      var n = Math.floor((p.phase || 0) * 2 + 0.5); if (n === q.n) return; q.n = n;
      var w = where(p), v = g * w.v * (p.isMe ? 1 : p === H ? 0.8 : 0.4); if (v < 0.16 || S.steps < (p.isMe || p === H ? 1 : 2)) return; S.steps--;
      floor('s', 8, 0.17 * v, { pan: w.pan, rate: 0.92 + Math.random() * 0.18 });
    });
  }

  // ------------------------------------------------------------------ the building
  function late() { var M = S.M; return M.quarter >= 4 && Math.abs(M.score[0] - M.score[1]) <= 8 ? (M.clock < M.qlen * 0.4 ? 1 : 0.5) : 0; }
  function pop(kind, n, v) {
    var t = clock(); if (S.o.sim) { if (t - S.popT < 700) return; v *= 0.5; }
    if (S.popN) { try { to(S.popN.g.gain, 0, 0.5); } catch (e) { /* over */ } }   // a new one takes over from the last
    S.popT = t; S.popN = hit('crowd', pick(kind, n), clamp(v, 0, 1) * 0.8, { rate: 0.97 + Math.random() * 0.06 });
  }
  function mur(k, v, o) {   // a smaller noise under everything else; while a game sims past, only now and then
    if (S.o.sim) { var t = clock(); if (t - S.popT < 700) return; S.popT = t; v *= 0.5; } hit('crowd', k, v, o);
  }
  function hype(d) { S.hype = clamp(S.hype + d, 0, 1); }
  // a basket (or a big play) for a side, 0..1 how big it is
  function big(team, k, oh) {
    var h = S.o.home; k *= 1 + 0.35 * late(); S.swell = 0;
    if (h == null || team === h) {
      S.run = h == null ? 0 : Math.max(0, S.run) + 1; if (S.run >= 3) k += 0.12;
      if (k > 0.72) pop('R', 3, 0.55 + k * 0.4); else pop('y', 3, 0.4 + k * 0.6);
      if (oh) mur(pick('o', 2), 0.55);
      hype(0.1 + k * 0.28);
    } else {   // on the road it still gets heard: your people up in the corner, a gasp for something special, a sigh for the rest
      S.run = Math.min(0, S.run) - 1; hype(-0.08 - k * 0.1);
      if (oh || k > 0.72) pop('o', 2, 0.5 + k * 0.2); else if (S.run <= -3 && Math.random() < 0.4) mur('B0', 0.28); else mur(pick('g', 2), 0.16 + k * 0.22);
      if (team === 0) mur(pick('y', 3), 0.14 + k * 0.16, { rate: 1.05 });
    }
  }
  // one round of each: [when, file or sprite], how long it lasts, and the most times it goes round. A line is always one recording, never words put together
  var CH = {
    go: { max: 3, p: function (id) { return [[0, id]]; } }, de: { max: 7, p: function () { return [[0, 'chant_de']]; } }, mvp: { max: 3, p: function () { return [[0, 'chant_mvp']]; } },
    organ: { max: 1, len: 5, p: function () { return [[0, 'organ'], [3.02, 'chant_charge']]; } }
  };
  function sung(k) { return k === 'go' ? chantOf(S.o.home == null ? '' : S.o.names[S.o.home]) : k === 'organ' ? 'chant_charge' : 'chant_' + k; }
  function chant(k, max) {
    if (S.ch || !buf.crowd || !buf[sung(k)] || !N) { if (!CS.log || S.ch) return false; }
    S.ch = { k: k, left: max || CH[k].max, next: ctx.currentTime + 0.06, g: N ? gain(0) : null, on: [], n: 0 }; CS.log && CS.log('chant:' + k, 1, {});
    if (N) { S.ch.g.connect(N.crowd); S.ch.g.gain.setValueAtTime(0.5, ctx.currentTime); }
    chantTick(); return true;
  }
  function chantTick() {
    var c = S.ch; if (!c) return; var t = ctx.currentTime, D = CH[c.k];
    if (t < c.next - 0.18) return;
    if (c.left-- <= 0) { if (t > c.next + 0.3) { S.ch = null; S.chT = clock(); } return; }
    var id = sung(c.k);
    if (c.next < t) c.next = t + 0.02;
    if (c.g) c.g.gain.linearRampToValueAtTime(clamp(0.42 + 0.12 * c.n + 0.25 * S.hype, 0.4, 0.85), c.next + 1);   // it catches on
    c.on = c.on.filter(function (q) { return q.end > t; });
    D.p(id).forEach(function (q) {
      var own = q[1] !== 'organ', at = c.next + q[0], h = hit(own ? q[1] : 'crowd', own ? null : q[1], own ? 0.85 : 1, { at: at, dst: c.g }); if (h) { h.at = at; h.end = at + 5; c.on.push(h); }
    });
    c.next += D.len || ROUND[id.slice(6)]; c.n++;
  }
  function hush(s) {   // the chant stops: what is being said dies away, what hasn't been said isn't
    var c = S && S.ch; if (!c) return; S.ch = null; S.chT = clock(); if (!c.g) return;
    var t = ctx.currentTime; to(c.g.gain, 0, s || 0.45); c.on.forEach(function (h) { try { h.s.stop(h.at > t ? t : t + (s || 0.45) + 0.05); } catch (e) { /* over */ } });
  }
  function rest() { return (clock() - S.chT) / 1000; }
  function plan(k, wait) { S.plan = { k: k, at: S.M.time + wait }; }
  function crowdTick(dt) {
    var M = S.M, h = S.o.home, O = M.off, L = late(), base = 0.3 + 0.35 * L;
    S.hype += (base - S.hype) * (1 - Math.exp(-dt / 14)); S.swell = Math.max(0, S.swell - dt * 0.35);
    if (N && S.bed) { var v = 0.15 + 0.28 * S.hype + 0.32 * S.swell; if (S.ch) v *= 0.72; S.lv += (v - S.lv) * (1 - Math.exp(-dt / 0.35)); S.bed.g.gain.value = S.lv; N.soft.frequency.value = 3600 + 6000 * clamp(S.hype + S.swell, 0, 1); }
    if (S.o.sim || h == null) { if (S.ch) hush(); S.plan = null; return; }
    if (O && O !== S.off) {   // a new possession: who has it decides what they sing
      S.off = O; hush(0.7); S.plan = null; var D = M.score[h] - M.score[1 - h], cool = L ? 3 : 14;
      if (O.team === h) {
        if (!S.first) { S.first = true; plan('go', 1.6); }
        else if (rest() > cool && Math.random() < 0.26 + 0.2 * L + (D < 0 && D > -12 ? 0.12 : 0) + (S.run >= 2 ? 0.15 : 0)) plan(Math.random() < 0.22 ? 'organ' : 'go', 1.4 + Math.random());
      } else if (rest() > cool && Math.random() < 0.38 + 0.35 * L + 0.25 * S.hype) plan('de', 2.2 + Math.random() * 1.2);
    }
    var ft = M.phase === 'ft' && M.ftS ? M.ftS.by : null;
    if (ft && ft !== S.ft) {
      S.plan = null; hush(); var top = M.teams[ft.team].p.every(function (p) { return p.line.pts <= ft.line.pts; }), pl = ft.pl || {};
      if (ft.team === h && top && M.quarter >= 2 && ft.line.pts >= Math.max(8, M.score[h] * 0.28) && (ft.isMe || pl.ovr >= 85 || ft.line.pts >= M.score[h] * 0.42)) chant('mvp');
      else if (ft.team !== h) hit('crowd', 'B0', 0.3 + 0.25 * L);
    }
    S.ft = ft;
    if (S.plan && M.phase === 'live' && M.time >= S.plan.at) { var b = M.ball; if (O && !b.shot && (S.plan.k !== 'de' || O.team !== h)) chant(S.plan.k); S.plan = null; }
    if (M.phase === 'final' || M.phase === 'break') hush();
    chantTick();
  }

  // ------------------------------------------------------------------ every frame, every event
  var CS = {
    load: load,
    update: function (M, o) {
      if (o.ctx) ctx = o.ctx; if (!ctx || !M) return;
      if (!S || S.M !== M || S.dead) {
        if (S) quiet(0.3);
        S = { M: M, o: o, t: M.time, bT: -9, bV: 0.7, bG: 0.45, sqT: -9, steps: 2, b: { st: '', vy: 0, ph: 0, sd: 1, rp: 0 }, hype: 0.35, swell: 0, lv: 0, run: 0, popT: 0, chT: clock() - 60000, first: false };
        clearTimeout(freeT);
      }
      S.o = o; S.seen = clock();
      load(ctx, o.mode === 'arena' && o.home != null ? o.names[o.home] : '');
      if (typeof ctx.createGain === 'function') wire();
      var vol = o.muted ? 0 : 0.9; if (N && S.vol !== vol) { S.vol = vol; to(N.out.gain, vol, 0.15); }
      if (N && S.wet !== o.mode) { S.wet = o.mode; N.wet.gain.value = o.mode === 'gym' ? 0.5 : o.mode === 'park' ? 0.04 : 0.3; }
      if (N && o.mode === 'arena' && !S.bed && buf.bed) {
        var s = ctx.createBufferSource(), g = gain(0); s.buffer = buf.bed; s.loop = true; s.loopStart = 0.06; s.loopEnd = buf.bed.duration - 0.06; s.connect(g); g.connect(N.crowd); s.start(0, 0.06 + Math.random() * 8); S.bed = { s: s, g: g };
      }
      if (S.held !== !!o.paused) { S.held = !!o.paused; if (N) to(N.crowd.gain, o.paused ? 0.35 : 1, 0.4); if (o.paused) hush(0.3); }
      var dt = M.time - S.t; S.t = M.time; if (o.paused || !(dt > 0)) { if (o.mode === 'arena' && !o.paused) chantTick(); return; }
      if (dt > 0.2) dt = 0.2;
      if (!o.sim && (o.speed || 1) < 1.6) { ballTick(); feetTick(dt); } else S.b.pose = '';
      if (o.mode === 'arena') crowdTick(dt);
    },
    event: function (t, o) {
      if (!S || S.dead) return; o = o || {};
      var h = S.o.home, arena = S.o.mode === 'arena', park = S.o.mode === 'park', sim = S.o.sim, T = S.M.teams && S.M.teams[o.team], w = { v: 1, pan: 0 }, i;
      if (T && /score|miss|warmnet/.test(t)) w = where({ x: T.s * 12.7, z: 0 });
      if (!sim) {
        var nv = 0.45 + 0.55 * w.v, net = t === 'score' || (t === 'warmnet' && o.make);
        if (net) {
          if (o.kind === 'dunk') floor('d', 3, (o.poster || o.show ? 0.85 : 0.7) * nv, { pan: w.pan });
          else if (Math.random() < (o.kind === 'layup' ? 0.3 : 0.14)) floor('r', 4, 0.16 * nv, { pan: w.pan });   // in off the iron
          if (ctx.currentTime != null) floor('n', 3, (o.kind === 'dunk' ? 0.2 : 0.5) * nv, { pan: w.pan, at: ctx.currentTime + (o.kind === 'dunk' ? 0.09 : 0.02), rate: 0.95 + Math.random() * 0.1 });
        } else if (t === 'miss' || t === 'ftmiss' || (t === 'warmnet' && !o.make)) floor('r', 4, 0.6 * nv, { pan: w.pan, rate: 0.94 + Math.random() * 0.12 });
        else if (t === 'block') floor('c', 3, 0.8, { rate: 0.8 });
        else if (t === 'knock') floor('c', 3, 0.35 + 0.3 * (o.hard || 0), { rate: 0.7 });   // v126 two bodies, and the floor
        else if (t === 'down') { floor('d', 3, 0.3 + 0.35 * (o.hard || 0), { rate: 0.62 }); i = S.M.all.filter(function (p) { return p.name === o.who; })[0]; if (i) { i._sq = -9; squeak(i, 0.9, true); } }
        else if (t === 'steal' || t === 'reachteach') floor('c', 3, 0.4, { rate: 1.05 });
        else if (t === 'ankles' || t === 'crossed' || (t === 'move' && /step|snatch|side/.test(o.move || ''))) { i = S.M.ball.holder; if (i) { i._sq = -9; squeak(i, 1, true); } }
      }
      if (park) {   // a few dozen people round the court
        if (t === 'score') pop(o.kind === 'dunk' || o.three ? 'o' : 'y', o.kind === 'dunk' || o.three ? 2 : 3, 0.22 + (o.poster ? 0.35 : o.kind === 'dunk' ? 0.25 : o.three ? 0.15 : 0));
        else if (t === 'block' || (t === 'ankles' && o.fall)) pop('o', 2, 0.45); else if (t === 'buzzer' && o.final) pop('R', 3, 0.5);
      }
      if (!arena) return;
      if (t === 'score') {
        if (o.kind === 'ft') { S.swell = 0; if (h == null || o.team === h) pop('y', 3, 0.2 + 0.2 * late()); return; }
        hush(); big(o.team, (o.poster ? 1 : o.kind === 'dunk' ? (o.show ? 0.92 : 0.74) : o.three ? 0.62 : 0.34) + (o.and1 ? 0.2 : 0) + (o.me ? 0.08 : 0), !!o.poster || !!o.show);
      } else if (t === 'release') { if (S.ch) hush(0.6); S.plan = null; if (h == null || o.team === h) S.swell = o.three || o.kind === 'dunk' ? 0.9 : 0.55; }   // they get up as it goes up
      else if (t === 'miss') { S.swell = 0; if (h != null && !sim) { if (o.team === h) mur(pick('g', 2), 0.2 + 0.3 * late()); else if (Math.random() < 0.45 + late()) mur(pick('y', 3), 0.16 + 0.25 * late()); } }
      else if (t === 'ftmiss') { if (h != null && o.team !== h) pop('y', 3, 0.34); else mur(pick('g', 2), 0.28); }
      else if (t === 'block') { hush(); big(o.team, 0.64, true); }
      else if (t === 'steal') { hush(); big(o.team, 0.45); }
      else if (t === 'charge' || (t === 'violation' && h != null)) { hush(); if (h == null || (t === 'charge' ? o.team === h : o.team !== h)) pop('y', 3, 0.6); else mur('B0', 0.5); }
      else if (t === 'foul') { hush(); i = S.M.all.filter(function (p) { return p.name === o.by; })[0]; if (i && h != null && i.team === h && Math.random() < 0.5 + late()) mur('B0', 0.3 + 0.25 * late()); }
      else if (t === 'ankles') { if (o.fall) { pop('o', 2, 1); hype(0.2); } }
      else if (t === 'nocall') { if (h != null && o.team === h) mur('B0', 0.35 + 0.25 * late()); }   // v135 the whole building saw it
      else if (t === 'down') { if (o.hard > 0.3) pop('o', 2, 0.25 + 0.4 * o.hard); }   // v126
      else if (t === 'hype') { if (h == null || o.team === h) { pop(o.floor ? 'y' : 'R', 3, 0.5 + 0.25 * late()); hype(0.12); } }
      else if (t === 'oop') S.swell = 1;
      else if (t === 'fire') { if (o.on) { if (h !== 1) pop('R', 3, 0.7); hype(0.25); } }
      else if (t === 'rebound') { if (o.off && o.team === h) mur(pick('y', 3), 0.2); }
      else if (t === 'jump') pop('R', 3, 0.7);
      else if (t === 'quarter') S.first = false;   // the first trip of every quarter gets "let's go"
      else if (t === 'buzzer') {
        hush(); if (!o.final) { pop('y', 3, 0.5); return; }
        S.over = true; i = S.M.score[0] > S.M.score[1] ? 0 : 1;
        if (h == null || i === h) { pop('R', 3, 1); mur(pick('y', 3), 0.7); hype(1); } else { pop('g', 2, 0.7); if (i === 0) mur(pick('y', 3), 0.3); }
      }
    },
    takes: function (n) {
      if (n === 'cheer' && S && S.over && clock() - S.seen < 6000 && buf.crowd) return true;   // the last roar is still going
      var on = S && !S.dead && buf.court && clock() - S.seen < (n === 'cheer' ? 4000 : 700); if (!on || !N) return false;
      if (n === 'swish') return !S.o.sim; if (n === 'whistle') { floor('w', 3, 0.42); return true; }
      if (n === 'buzzer') { if (clock() - (S.horn || -9e9) > 3000) { S.horn = clock(); hit('court', 'h0', 0.5); } return true; }
      if (n === 'cheer') { if (!buf.crowd) return false; if (S.o.sim) pop('y', 3, 0.7); return true; }
      return false;
    },
    state: function () { return S ? { hype: S.hype, chant: S.ch && S.ch.k, run: S.run, dead: !!S.dead, mode: S.o.mode, home: S.o.home, bed: S.lv } : null; },
    log: null, _tables: { COURT: COURT, CROWD: CROWD, ROUND: ROUND, LOW: LOW, NFR: NFR }
  };
  function quiet(s) {
    if (!S || S.dead) return; hush(0.3); S.dead = true; var q = S;
    if (q.bed) { to(q.bed.g.gain, 0, s); setTimeout(function () { try { q.bed.s.stop(); q.bed.g.disconnect(); } catch (e) { /* over */ } }, s * 1000 + 100); }
    if (!q.over && q.popN) { try { to(q.popN.g.gain, 0, s); } catch (e) { /* over */ } }
    if (N && q.held) to(N.crowd.gain, 1, s + 0.2);
    clearTimeout(freeT); freeT = setTimeout(function () { if (S && S.dead) buf = {}; }, 45000);   // the decoded crowd is big: a phone gets the memory back
  }
  if (typeof window !== 'undefined' && window.setInterval) setInterval(function () { if (S && !S.dead && clock() - S.seen > 500) quiet(S.over ? 3.5 : 0.6); }, 200);
  HR.CourtSound = CS;
  if (typeof module !== 'undefined' && module.exports) module.exports = CS;
})();
