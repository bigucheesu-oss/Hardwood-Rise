// Hardwood Rise — HR.PlaySim (v169, Shine: "a lot of the activities on your off day is still outdated and tap on the green to
// get perfect, rework them and make them actual activities"). The rules of everything you do with your hands on an off day: the
// lifts, the light drill, the cone weave, the shooting machine, bowling, golf, the kids' clinic and the cold plunge. Plain JS, no
// DOM and no drawing (play.js draws them), so a bot can play every one of them in a test. Nothing here knows a name or a team:
// what you can do comes from ratings and the body, so it fits any build in any season.
// Every one: step(dt, input) moves it on, ev is what just happened (the screen empties it), over says it's done, q() is 0..1.
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined', HR = isBrowser ? (window.HR = window.HR || {}) : {};
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function bump(x, c, w) { var d = (x - c) / w; return Math.exp(-d * d); }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(R) { return (R() + R() + R() + R() - 2) * 0.87; }

  // ================================================================== THE LIFTS
  // You move the bar. The tank is what your legs (or chest) have left: every rep takes some, more the heavier it is, and a little
  // comes back standing tall. When there isn't enough left the bar stops where it always stops, a third of the way up.
  //   kind 'squat'  inp { y: where your thumb wants the bar (0 the hole .. 1 standing), x: -1..1 shifting your weight }
  //   kind 'bench'  inp { l, r: each side held }   the off hand is the weaker one, so the two sides never rise alike
  var PLATES = [{ id: 'light', name: 'Light', rel: 0.52, goal: 12 }, { id: 'work', name: 'Working weight', rel: 0.67, goal: 8 }, { id: 'heavy', name: 'Heavy', rel: 0.83, goal: 4 }];
  function maxOf(kind, strength) { var s = clamp(+strength || 60, 30, 99); return Math.round((kind === 'bench' ? 95 + s * 2.55 : 130 + s * 4.1) / 5) * 5; }
  function load(kind, strength, i) { var P = PLATES[i], m = maxOf(kind, strength), w = Math.max(45, Math.round((m * P.rel) / 5) * 5); return { id: P.id, name: P.name, w: w, goal: P.goal, max: m, rel: P.rel }; }
  function Lift(o) {
    this.kind = o.kind || 'squat'; this.R = rng(o.seed || 7); this.rel = clamp(o.rel, 0.3, 1.1); this.goal = o.goal; this.w = o.w;
    this.h = this.hl = this.hr = 1; this.tank = 1; this.top = 1; this.reps = 0; this.lean = 0; this.lv = 0; this.low = 1; this.v = 0; this.stuck = 0; this.t = 0; this.grind = 0; this.fail = 0; this.nope = 0; this.ev = []; this.over = null; this.push = 0;
  }
  Lift.prototype.power = function (h) { return (0.62 + 0.54 * this.tank) - this.rel * (0.74 + 0.32 * bump(h, 0.33, 0.2)); };
  Lift.prototype.step = function (dt, inp) {
    if (this.over) return; inp = inp || {}; this.t += dt; var k = this.kind, h0 = this.h, m = this.power(this.h), up = clamp(m * 3.3, -0.3, 1.7);
    if (k === 'bench') {
      var side = function (v, held, s) { return clamp(v + (held ? up * s : -0.95) * dt, 0, 1); };
      this.hl = side(this.hl, inp.l, 0.88); this.hr = side(this.hr, inp.r, 1.04); this.h = (this.hl + this.hr) / 2; this.lean = clamp((this.hr - this.hl) / 0.34, -1, 1);
      if (Math.abs(this.hr - this.hl) > 0.34) { this.ev.push({ k: 'tip' }); this.tank = Math.max(0, this.tank - 0.16); this.nope++; this.hl = this.hr = this.h = 1; this.low = 1; }
      this.grind = (inp.l || inp.r) && up < 0.35 && this.h < 0.9 ? 1 : 0;
    } else {
      var want = clamp(inp.y == null ? this.h : inp.y, 0, 1), d = want - this.h;
      this.v = d > 0 ? Math.min(d / Math.max(dt, 0.001), up) : Math.max(d / Math.max(dt, 0.001), -2.3); this.h = clamp(this.h + this.v * dt, 0, 1); this.grind = d > 0.04 && up < 0.35 ? 1 : 0;
      if (h0 > 0.12 && this.h <= 0.12 && this.v < -1.5) { this.ev.push({ k: 'dive' }); this.tank = Math.max(0, this.tank - 0.09 * this.rel); }
      // staying over your feet: fine when you're fresh, a fight when you're not
      var tired = 1 - this.tank; this.push += ((this.R() - 0.5) * 9 - this.push) * dt * 2; this.lv += (this.lean * (0.3 + 2.4 * tired) + this.push * (0.45 + 2.6 * tired) * this.rel * 1.25 - (inp.x || 0) * 4.2 - this.lv * 1.7) * dt; this.lean += this.lv * dt;
      if (this.h > 0.97) { this.lean *= 1 - dt * 1.2; }
      if (Math.abs(this.lean) > 1) { this.ev.push({ k: 'tip' }); this.tank = Math.max(0, this.tank - 0.14); this.lean = this.lv = 0; this.nope++; this.low = 1; this.h = 1; }
    }
    var dh = this.h - h0; if (dh > 0) this.tank -= dh * this.rel * this.rel * 0.245; else if (this.h < 0.95) this.tank -= dt * 0.03 * this.rel;
    if (this.h > 0.97) this.tank += dt * 0.045; this.top = 1 - this.reps * 0.045 * this.rel; this.tank = clamp(this.tank, 0, this.top);
    this.low = Math.min(this.low, k === 'bench' ? Math.max(this.hl, this.hr) : this.h);
    if (this.h > 0.97 && this.low < 0.97) {
      if (this.low <= 0.12) { this.reps++; this.ev.push({ k: 'rep', n: this.reps }); } else if (this.low < 0.72) { this.ev.push({ k: 'high' }); this.nope++; }
      if (this.low < 0.72) this.low = 1;
    }
    var pushing = k === 'bench' ? inp.l || inp.r : inp.y > this.h + 0.03; this.stuck = pushing && this.h < 0.9 && up < 0.05 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 1.5) { this.fail = 1; this.ev.push({ k: 'fail' }); this.over = 'fail'; }
    else if (this.reps >= this.goal + 2) this.over = 'done';
  };
  Lift.prototype.rack = function () { if (!this.over && this.h > 0.9) this.over = 'rack'; return !!this.over; };
  Lift.prototype.q = function () { return clamp(0.12 + 0.78 * this.reps / this.goal + (this.reps > this.goal ? 0.1 : 0) - this.nope * 0.03 - this.fail * 0.1, 0.05, 1); };

  // ================================================================== THE LIGHT DRILL (defensive slides)
  // Five cones in a line, one lights up, get there. inp { x: -1..1 } is which way you push off. Your feet are your rating.
  function footwork(perD, speed) { var v = clamp((+perD || 50) * 0.6 + (+speed || 60) * 0.4, 25, 99); return { top: 2.3 + v * 0.021, acc: 5.5 + v * 0.085 }; }
  function Slides(o) { this.R = rng(o.seed || 3); this.f = o.feet; this.n = 5; this.w = o.w || 1.2; this.T = o.T || 30; this.t = 0; this.x = 2 * this.w; this.v = 0; this.at = 2; this.n0 = 0; this.fake = 0; this.ev = []; this.over = null; this.hits = 0; this.next(); }
  Slides.prototype.next = function () { var a = this.at; do { a = Math.floor(this.R() * this.n); } while (a === this.at); this.from = this.x; this.at = a; this.fake = this.hits > 2 && this.R() < 0.22 ? 1 : 0; this.since = 0; };
  Slides.prototype.step = function (dt, inp) {
    if (this.over) return; this.t += dt; this.since += dt; var want = clamp(inp && inp.x || 0, -1, 1) * this.f.top, d = want - this.v, a = this.f.acc * (want * this.v < 0 ? 1.35 : 1) * dt; this.v += clamp(d, -a, a); this.x += this.v * dt;
    var L = (this.n - 1) * this.w; if (this.x < -0.3 || this.x > L + 0.3) { this.x = clamp(this.x, -0.3, L + 0.3); this.v = 0; }
    var tx = this.at * this.w, far = Math.abs(tx - this.from); if (this.fake && Math.abs(this.x - this.from) > far * 0.5) { this.next(); this.fake = 0; this.ev.push({ k: 'fake' }); return; }
    if (Math.abs(this.x - tx) < 0.2 && Math.abs(this.v) < this.f.top * 0.75) { this.hits++; this.ev.push({ k: 'hit', n: this.hits, s: this.since }); this.next(); }
    if (this.t >= this.T) this.over = 'done';
  };
  Slides.bot = function (o, slow) { var s = new Slides(o), eye = 0, at = s.at; while (!s.over) { if (s.at !== at) { eye += 1 / 60; if (eye > (slow || 0.26)) { at = s.at; eye = 0; } } var d = at * s.w - s.x, stop = s.v * s.v / (2 * s.f.acc * 1.35); s.step(1 / 60, { x: Math.abs(d) < 0.1 ? 0 : Math.sign(d) * (Math.sign(d) === Math.sign(s.v) && stop > Math.abs(d) - 0.08 ? -1 : 1) }); } return s.hits; };
  Slides.prototype.par = function () { return this.par0 || (this.par0 = Math.max(6, Math.round(Slides.bot({ feet: this.f, w: this.w, T: this.T, seed: 11 }) * 0.9))); };
  Slides.prototype.q = function () { return clamp(this.hits / this.par(), 0.05, 1); };

  // ================================================================== THE CONE WEAVE
  // You run the line of cones and back, faster each time; inp { z: -1..1 } moves you off the line. Round alternate sides of them.
  function Weave(o) { var v = clamp(+o.dribble || 50, 25, 99); this.R = rng(o.seed || 5); this.lat = 2.1 + v * 0.022; this.cones = o.cones; this.x0 = o.x0; this.x1 = o.x1; this.T = o.T || 30; this.t = 0; this.x = o.x0; this.z = 0; this.vz = 0; this.dir = 1; this.sp = 1.9; this.side = 1; this.i = 0; this.clean = 0; this.n = 0; this.lost = 0; this.ev = []; this.over = null; this.v = v; }
  Weave.prototype.gate = function () { var L = this.cones, i = this.dir > 0 ? this.i : L.length - 1 - this.i; return this.i < L.length ? { x: L[i], side: this.side, i: i } : null; };
  Weave.prototype.step = function (dt, inp) {
    if (this.over) return; this.t += dt; if (this.t >= this.T) { this.over = 'done'; return; }
    var want = clamp(inp && inp.z || 0, -1, 1) * this.lat; this.vz += (want - this.vz) * Math.min(1, dt * (9 + this.v * 0.05)); this.z = clamp(this.z + this.vz * dt, -0.95, 0.95);
    if (this.lost > 0) { this.lost -= dt; return; }
    var x0 = this.x, G = this.gate(); this.x += this.dir * this.sp * dt;
    if (G && (this.x - G.x) * this.dir >= 0 && (x0 - G.x) * this.dir < 0) {
      this.n++; var z = this.z * G.side, hit = Math.abs(this.z) < 0.17; if (hit) { this.lost = 0.95 - this.v * 0.003; this.ev.push({ k: 'cone', i: G.i }); } else if (z > 0) { this.clean++; this.ev.push({ k: 'gate', i: G.i, n: this.clean }); } else this.ev.push({ k: 'wrong', i: G.i });
      this.i++; this.side = -this.side;
    }
    if ((this.dir > 0 && this.x >= this.x1) || (this.dir < 0 && this.x <= this.x0)) { this.dir = -this.dir; this.i = 0; this.sp = Math.min(3.1, this.sp + 0.14); this.ev.push({ k: 'turn' }); }
  };
  Weave.prototype.q = function () { return clamp(this.clean / 36, 0.05, 1); };

  // ================================================================== THE SHOOTING MACHINE
  // It spits you a ball, you flick it up at the rim. A real arc: how far you flick is how hard, which way is which way. A better
  // shooter's flick is forgiven more. Floor metres, the rim at (0, 0), you at (x, z).
  var RIMY = 3.05, GR = 9.8, ANG = 54 * Math.PI / 180;
  function need(d, y0) { var dy = RIMY - y0, c = Math.cos(ANG), v2 = GR * d * d / (2 * c * c * (d * Math.tan(ANG) - dy)); return Math.sqrt(Math.max(1, v2)); }
  function Shots(o) { this.R = rng(o.seed || 9); this.skill = clamp(+o.skill || 50, 25, 99); this.spots = o.spots; this.T = o.T || 45; this.t = 0; this.i = 0; this.made = 0; this.shot = 0; this.run = 0; this.best = 0; this.wait = 0.5; this.ball = null; this.ev = []; this.over = null; this.y0 = 2.35; }
  Shots.prototype.spot = function () { return this.spots[Math.floor(this.i / 3) % this.spots.length]; };
  // pw: 1 = exactly enough for this distance. ang: radians off the line
  Shots.prototype.flick = function (pw, ang) {
    if (this.over || this.ball || this.wait > 0) return null; var s = this.spot(), d = Math.hypot(s.x, s.z), mis = 1.12 - this.skill * 0.0072, v = need(d, this.y0) * (1 + (clamp(pw, 0.3, 1.9) - 1) * 0.34 * mis + gauss(this.R) * 0.006 * mis), a = clamp(ang, -0.7, 0.7) * 0.42 * mis + gauss(this.R) * 0.008 * mis;
    var c = Math.cos(ANG), sn = Math.sin(ANG), disc = v * v * sn * sn - 2 * GR * (RIMY - this.y0), T, L;
    if (disc <= 0) { T = v * sn / GR; L = v * c * T; } else { T = (v * sn + Math.sqrt(disc)) / GR; L = v * c * T; }
    var off = L * Math.cos(a) - d, side = L * Math.sin(a), e = Math.hypot(off, side), air = disc <= 0 || off < -0.5, soft = this.R();
    var make = !air && (e < 0.155 || (e < 0.265 && soft < 0.55) || (off > 0.2 && off < 0.5 && Math.abs(side) < 0.16 && soft < 0.35));
    this.ball = { t: 0, T: T, v: v, c: c, sn: sn, a: a, d: d, sx: s.x, sz: s.z, off: off, side: side, make: make, kind: make ? (e < 0.11 ? 'swish' : 'in') : air ? 'air' : off < 0 ? 'short' : 'long', hang: make ? 0.45 : 0.75 }; this.shot++; return this.ball;
  };
  Shots.prototype.pos = function () { var b = this.ball; if (!b) return null; var t = Math.min(b.t, b.T), L = b.v * b.c * t, u = L / b.d, y = this.y0 + b.v * b.sn * t - GR * t * t / 2, ex = -b.sx / b.d, ez = -b.sz / b.d, s = L * Math.sin(b.a), f = L * Math.cos(b.a); void u;
    var x = b.sx + ex * f - ez * s, z = b.sz + ez * f + ex * s; if (b.t > b.T) { var k = b.t - b.T; if (b.make) { x *= Math.max(0, 1 - k * 6); z *= Math.max(0, 1 - k * 6); y = RIMY - k * 4; } else { var w = b.kind === 'air' ? 0.3 : 1; x += (ex * (b.off > 0 ? -1.6 : -0.6) - ez * b.side * 5) * k * w; z += (ez * (b.off > 0 ? -1.6 : -0.6) + ex * b.side * 5) * k * w; y = Math.max(0.12, RIMY + 1.8 * k * w - 5.5 * k * k); } } return { x: x, y: y, z: z }; };
  Shots.prototype.step = function (dt) {
    if (this.over) return; this.t += dt; this.wait = Math.max(0, this.wait - dt); var b = this.ball;
    if (b) { var b0 = b.t; b.t += dt; if (b0 < b.T && b.t >= b.T) { if (b.make) { this.made++; this.run++; this.best = Math.max(this.best, this.run); } else this.run = 0; this.ev.push({ k: b.make ? 'make' : 'miss', kind: b.kind, run: this.run }); } if (b.t > b.T + b.hang) { this.ball = null; this.i++; this.wait = 0.12; } }
    if (this.t >= this.T && !this.ball) this.over = 'done';
  };
  Shots.prototype.q = function () { return clamp(this.made / 14, 0.05, 1); };

  // ================================================================== BOWLING
  // Metres: x across (the lane is 1.05 wide), y up the lane from the foul line, the head pin at 18.3. Pins are discs that get
  // knocked along; one that's moving is down and takes up the room of a pin lying on its side.
  var LANE = 0.5265, HEAD = 18.29, BR = 0.109, PR = 0.06, PINS = []; (function () { for (var r = 0; r < 4; r++) for (var i = 0; i <= r; i++) PINS.push([(i - r / 2) * 0.3048, HEAD + r * 0.264]); })();
  function Lane(o) { this.R = rng(o && o.seed || 21); this.rack(); }
  Lane.prototype.rack = function () { this.pins = PINS.map(function (p, i) { return { i: i, x: p[0], y: p[1], vx: 0, vy: 0, up: true, gone: false, a: 0, tip: 0 }; }); this.ball = null; this.ev = []; };
  Lane.prototype.sweep = function () { this.pins.forEach(function (p) { if (!p.up) p.gone = true; }); this.ball = null; };
  // x: where on the boards, ang: radians off straight, sp: metres a second (5.5 .. 10), hook: -1..1 how much you came round it
  Lane.prototype.roll = function (x, ang, sp, hook) { sp = clamp(sp, 4.5, 10.5); this.ball = { x: clamp(x, -LANE + BR, LANE - BR), y: 0, vx: Math.sin(ang) * sp, vy: Math.cos(ang) * sp, hook: clamp(hook, -1, 1), gut: 0, t: 0, done: false, hitAt: 0 }; this.still = 0; };
  Lane.prototype.step = function (dt) {
    var b = this.ball; if (!b || b.done) return; var n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n; for (var i = 0; i < n; i++) this._sub(h);
  };
  Lane.prototype._sub = function (h) {
    var b = this.ball, P = this.pins, me = this, live = false; b.t += h;
    if (b.y < 21) {
      if (!b.gut) { var dry = clamp((b.y - 10) / 7, 0, 1); b.vx += b.hook * 3 * dry * h * (b.vy / 7.5); if (Math.abs(b.x) > LANE) { b.gut = b.x > 0 ? 1 : -1; b.x = b.gut * (LANE + 0.11); b.vx = 0; this.ev.push({ k: 'gutter' }); } }
      b.x += b.vx * h; b.y += b.vy * h; live = true;
    }
    for (var i = 0; i < 10; i++) { var p = P[i]; if (p.gone) continue;
      if (!b.gut && b.y < 20.6) { var dx = p.x - b.x, dy = p.y - b.y, r = BR + (p.up ? PR : 0.075), d2 = dx * dx + dy * dy; if (d2 < r * r && d2 > 0) { var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, rv = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny; if (rv > 0) { var mb = 6.6, mp = 1.5, J = 1.5 * rv / (1 / mb + 1 / mp); p.vx += J / mp * nx; p.vy += J / mp * ny; b.vx -= J / mb * nx; b.vy -= J / mb * ny; if (!b.hitAt) { b.hitAt = b.t; } me.ev.push({ k: 'hit', v: rv }); } p.x = b.x + nx * r; p.y = b.y + ny * r; } }
      for (var j = i + 1; j < 10; j++) { var q = P[j]; if (q.gone || (p.up && q.up && !p.vx && !p.vy && !q.vx && !q.vy)) continue; var ex = q.x - p.x, ey = q.y - p.y, rr = (p.up ? PR : 0.078) + (q.up ? PR : 0.078), e2 = ex * ex + ey * ey; if (e2 >= rr * rr || !e2) continue; var e = Math.sqrt(e2), ux = ex / e, uy = ey / e, w = (p.vx - q.vx) * ux + (p.vy - q.vy) * uy; if (w > 0) { var I = 0.76 * w; p.vx -= I * ux; p.vy -= I * uy; q.vx += I * ux; q.vy += I * uy; } var o = (rr - e) / 2; p.x -= ux * o; p.y -= uy * o; q.x += ux * o; q.y += uy * o; if (w > 0.5) me.ev.push({ k: 'pin', v: w }); } }
    for (i = 0; i < 10; i++) { var g = P[i]; if (g.gone) continue; var s = Math.hypot(g.vx, g.vy); if (s > 0) { if (g.up && s > 0.28) { g.up = false; g.a = Math.atan2(g.vx, g.vy); } g.x += g.vx * h; g.y += g.vy * h; var f = Math.max(0, 1 - (g.up ? 3.2 : 5.6) * h / Math.max(s, 0.25)); g.vx *= f; g.vy *= f; if (s < 0.05) g.vx = g.vy = 0; else live = live || s > 0.15; if (Math.abs(g.x) > LANE + 0.16) { g.x = clamp(g.x, -LANE - 0.16, LANE + 0.16); g.vx *= -0.35; } } if (!g.up) g.tip = Math.min(1, g.tip + h * 5); }
    this.still = live ? 0 : this.still + h; if (this.still > 0.35 || b.t > 9) { b.done = true; this.ev.push({ k: 'done', n: this.down() }); }
  };
  Lane.prototype.down = function () { return this.pins.filter(function (p) { return !p.up && !p.gone; }).length; };
  Lane.prototype.standing = function () { return this.pins.filter(function (p) { return p.up; }).length; };
  // the sheet: rolls of each frame in, running totals out. The last frame gets its extra balls
  function card(frames, N) {
    var all = [], at = [], run = 0, out = []; frames.forEach(function (f) { at.push(all.length); f.forEach(function (r) { all.push(r); }); });
    for (var i = 0; i < N; i++) { var f = frames[i]; if (!f || !f.length) { out.push(null); continue; } var a = at[i], s = null; if (i === N - 1) { if (f.length >= 3 || (f.length === 2 && f[0] + f[1] < 10)) s = f.reduce(function (x, y) { return x + y; }, 0); } else if (f[0] === 10) { if (all.length > a + 2) s = 10 + all[a + 1] + all[a + 2]; } else if (f.length === 2) { if (f[0] + f[1] === 10) { if (all.length > a + 2) s = 10 + all[a + 2]; } else s = f[0] + f[1]; }
      if (s == null || (i && out[i - 1] == null)) out.push(null); else { run += s; out.push(run); } }
    return out;
  }
  function frameDone(f, last) { if (!f) return false; if (!last) return f[0] === 10 || f.length === 2; return f.length === 3 || (f.length === 2 && f[0] + f[1] < 10); }
  // how somebody who isn't you bowls: 0..1, a real ball down the same lane. left: the pins he's aiming at
  function bowlAim(R, skill, pins) {
    var up = pins.filter(function (p) { return p.up; }), full = up.length === 10, tx = full ? 0.075 : up.reduce(function (a, p) { return a + p.x; }, 0) / Math.max(1, up.length); if (!full && up.length > 1) { var f = up.slice().sort(function (a, b) { return a.y - b.y; })[0]; tx = f.x; }
    var er = (1 - skill) * 0.05 + 0.0016, x = full ? 0.16 : clamp(tx * 0.4, -0.3, 0.3), hook = full ? -0.55 : 0, sp = 7.2 + R() * 1.2, drift = hook * 4.9 / sp; return { x: x, ang: Math.atan2(tx - x - drift, HEAD) + gauss(R) * er, sp: sp, hook: hook + gauss(R) * 0.1 };
  }

  // ================================================================== GOLF
  // Metres: z toward the pin from the tee, x across. A real ball: it flies, the wind has it, it bounces and it runs out, faster or
  // slower by what it's on. The swing is yours: how far back you take it is how hard, and the way you come through is where it goes.
  var CLUBS = [['Driver', 235, 13, 0.8], ['3 Wood', 205, 15, 0.82], ['5 Iron', 170, 20, 0.86], ['7 Iron', 145, 26, 0.89], ['9 Iron', 120, 34, 0.92], ['Pitching Wedge', 95, 42, 0.94], ['Sand Wedge', 60, 50, 0.95], ['Chip', 26, 36, 0.7], ['Putter', 24, 0]];
  function Hole(o) { this.R = rng(o.seed || 31); this.h = o.hole; this.wind = o.wind || { x: 0, z: 0 }; this.p = { x: 0, y: 0, z: 0 }; this.v = null; this.strokes = 0; this.ev = []; this.in = false; this.roll = 0; this.last = { x: 0, z: 0 }; }
  Hole.prototype.at = function (x, z) {
    var h = this.h, gx = x - h.pin.x, gz = z - h.pin.z, g = gx * gx / (h.green.rx * h.green.rx) + gz * gz / (h.green.rz * h.green.rz); if (g <= 1) return 'green'; var i, b;
    for (i = 0; i < (h.water || []).length; i++) { b = h.water[i]; if (Math.pow((x - b.x) / b.rx, 2) + Math.pow((z - b.z) / b.rz, 2) < 1) return 'water'; }
    for (i = 0; i < (h.sand || []).length; i++) { b = h.sand[i]; if (Math.pow((x - b.x) / b.rx, 2) + Math.pow((z - b.z) / b.rz, 2) < 1) return 'sand'; }
    if (g < 1.9 || Math.hypot(x, z) < 6) return 'fringe'; return Math.abs(x - this.mid(z)) < h.fw ? 'fairway' : 'rough';
  };
  Hole.prototype.mid = function (z) { var h = this.h, t = clamp(z / h.pin.z, 0, 1); return h.pin.x * t + (h.bend || 0) * Math.sin(t * Math.PI); };
  Hole.prototype.dist = function () { return Math.hypot(this.h.pin.x - this.p.x, this.h.pin.z - this.p.z); };
  Hole.prototype.line = function () { return Math.atan2(this.h.pin.x - this.p.x, this.h.pin.z - this.p.z); };
  Hole.prototype.club = function () { var d = this.dist(), lie = this.at(this.p.x, this.p.z), i; if (lie === 'green' || (lie === 'fringe' && d < 12)) return 8; if (d < 24) return 7; for (i = 6; i > 0; i--) if (CLUBS[i][1] >= d * (lie === 'sand' ? 1.25 : lie === 'rough' ? 1.1 : 1)) return i; return this.strokes ? 1 : 0; };
  // pw 0..1.15 of the club's full swing, side: radians off where you aimed (face open or shut)
  Hole.prototype.hit = function (ci, aim, pw, side) {
    if (this.v || this.in) return; var C = CLUBS[ci], lie = this.at(this.p.x, this.p.z), k = ci === 8 ? 1 : lie === 'sand' ? (ci === 6 ? 0.85 : 0.62) : lie === 'rough' ? 0.86 : 1, d = C[1] * clamp(pw, 0.02, 1.15) * k, a = aim + side * (ci === 8 ? 0.55 : 1); this.strokes++; this.last = { x: this.p.x, z: this.p.z }; this.ci = ci;
    if (ci === 8) { var v = Math.sqrt(2 * 1.05 * d); this.v = { x: Math.sin(a) * v, y: 0, z: Math.cos(a) * v }; this.curve = 0; }
    else { var L = C[2] * Math.PI / 180, carry = d * C[3] * 0.93, sp = Math.sqrt(carry * GR / Math.sin(2 * L)); this.v = { x: Math.sin(a) * Math.cos(L) * sp, y: Math.sin(L) * sp, z: Math.cos(a) * Math.cos(L) * sp }; this.curve = side * sp * 0.16; }
    this.t = 0; this.air = ci !== 8; this.ev.push({ k: 'hit', ci: ci, pw: pw });
  };
  Hole.prototype.slope = function () { return this.h.slope || { x: 0, z: 0 }; };
  Hole.prototype.step = function (dt) { if (!this.v) return; var n = Math.max(1, Math.ceil(dt / 0.01)); for (var i = 0; i < n && this.v; i++) this._sub(dt / n); };
  Hole.prototype._sub = function (h) {
    var v = this.v, p = this.p, H = this.h; this.t += h;
    if (p.y > 0.001 || v.y > 0) {
      v.y -= GR * h; var w = clamp(p.y / 12, 0, 1); v.x += (this.wind.x * 0.085 * w + Math.cos(Math.atan2(v.x, v.z)) * this.curve * 0.5) * h; v.z += this.wind.z * 0.085 * w * h; p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;
      if (p.y <= 0 && v.y < 0) { p.y = 0; var on = this.at(p.x, p.z), B = { green: [0.26, 0.42], fringe: [0.28, 0.48], fairway: [0.32, 0.54], rough: [0.16, 0.36], sand: [0, 0.08], water: [0, 0] }[on]; if (on === 'water') return this._wet(); this.ev.push({ k: 'land', on: on, v: -v.y }); v.y = -v.y * B[0]; v.x *= B[1]; v.z *= B[1]; if (v.y < 0.7) v.y = 0; }
      return;
    }
    var s = Math.hypot(v.x, v.z), at = this.at(p.x, p.z); if (at === 'water') return this._wet();
    var dx = H.pin.x - p.x, dz = H.pin.z - p.z, d = Math.hypot(dx, dz); if (d < 0.14 && s < 2.1) { p.x = H.pin.x; p.z = H.pin.z; this.v = null; this.in = true; this.ev.push({ k: 'in', n: this.strokes }); return; }
    if (d < 0.14 && !this.lip) { this.lip = 1; this.ev.push({ k: 'lip' }); v.x *= 0.8; v.z *= 0.8; }
    var fr = { green: 1.05, fringe: 1.9, fairway: 3.4, rough: 7, sand: 14 }[at] || 3, S = at === 'green' ? this.slope() : { x: 0, z: 0 }; v.x += S.x * h; v.z += S.z * h; var k = Math.max(0, 1 - fr * h / Math.max(s, 0.02)); v.x *= k; v.z *= k; p.x += v.x * h; p.z += v.z * h;
    if (s < 0.06 || this.t > 30) { this.v = null; this.lip = 0; this.ev.push({ k: 'stop', on: at, d: d }); }
  };
  // the first one costs a stroke and you go again; after that there's a drop zone on the far side, so nobody is there all day
  Hole.prototype._wet = function () { this.v = null; this.strokes++; this.wet = (this.wet || 0) + 1; this.p = this.wet > 1 ? { x: this.h.pin.x - 3, y: 0, z: this.h.pin.z - this.h.green.rz - 7 } : { x: this.last.x, y: 0, z: this.last.z }; this.ev.push({ k: 'water' }); };
  // somebody else's round: the same ball, the same wind, his own hands. s 0..1
  Hole.prototype.bot = function (s) {
    var ci = this.club(), d = this.dist(), lie = this.at(this.p.x, this.p.z), k = ci === 8 ? 1 : lie === 'sand' ? (ci === 6 ? 0.85 : 0.62) : lie === 'rough' ? 0.86 : 1, er = 1 - s, a = this.line(), pw = ci === 8 ? (d + 0.35) / CLUBS[8][1] : d / (CLUBS[ci][1] * k); if (ci === 8) { var S = this.slope(); a -= S.x * d * 0.028; } this.hit(ci, a, clamp(pw * (1 + gauss(this.R) * (0.05 + er * 0.24)), 0.02, 1.1), gauss(this.R) * (0.02 + er * 0.2));
  };
  var HOLES = [
    { name: 'The Island', par: 3, pin: { x: 4, z: 138 }, green: { rx: 15, rz: 13 }, fw: 9, sand: [{ x: -15, z: 128, rx: 7, rz: 5 }], water: [{ x: 6, z: 89, rx: 44, rz: 17 }], slope: { x: 0.14, z: -0.05 } },
    { name: 'Dogleg', par: 4, pin: { x: -34, z: 318 }, green: { rx: 14, rz: 15 }, fw: 21, bend: 26, sand: [{ x: 32, z: 212, rx: 11, rz: 14 }, { x: -20, z: 306, rx: 6, rz: 7 }], water: [], slope: { x: -0.16, z: 0.06 } },
    { name: 'Short Stuff', par: 3, pin: { x: -2, z: 104 }, green: { rx: 11, rz: 10 }, fw: 12, sand: [{ x: 10, z: 92, rx: 8, rz: 5 }, { x: -16, z: 106, rx: 5, rz: 8 }], water: [], slope: { x: 0.1, z: 0.1 } },
    { name: 'The Reservoir', par: 3, pin: { x: -8, z: 162 }, green: { rx: 15, rz: 12 }, fw: 12, sand: [{ x: 9, z: 158, rx: 5, rz: 9 }], water: [{ x: -52, z: 120, rx: 34, rz: 62 }], slope: { x: -0.12, z: -0.08 } },
    { name: 'Long Walk', par: 4, pin: { x: 22, z: 342 }, green: { rx: 15, rz: 14 }, fw: 20, bend: -16, sand: [{ x: -30, z: 226, rx: 12, rz: 12 }, { x: 36, z: 330, rx: 6, rz: 9 }], water: [{ x: 6, z: 282, rx: 30, rz: 9 }], slope: { x: 0.08, z: -0.14 } },
    { name: 'The Last One', par: 3, pin: { x: 0, z: 124 }, green: { rx: 13, rz: 12 }, fw: 14, sand: [{ x: -13, z: 116, rx: 6, rz: 6 }, { x: 14, z: 126, rx: 5, rz: 8 }], water: [], slope: { x: -0.1, z: 0.12 } }
  ];

  // ================================================================== THE CLINIC
  // Kids cut to the rim from both wings. Flick the ball to where a kid is going to be: in front of him he lays it up in stride,
  // behind him he has to stop, and too far is off somebody's forehead. Floor metres, the rim at (0, 0), you at the top (0, 6.4).
  function Clinic(o) { this.R = rng(o.seed || 41); this.T = o.T || 60; this.t = 0; this.pass = clamp(+o.pass || 50, 25, 99); this.kids = []; this.ball = null; this.n = 0; this.got = 0; this.pts = 0; this.stride = 0; this.ev = []; this.over = null; this.side = 1; this.cool = 0.4; this.k = 0; }
  Clinic.prototype.step = function (dt) {
    if (this.over) return; this.t += dt; this.cool -= dt; var me = this;
    if (this.cool <= 0 && this.t < this.T - 3 && this.kids.filter(function (k) { return k.st === 'cut'; }).length < 2) { var s = this.side; this.side = -s; var z = 3.6 + this.R() * 2.2, sp = 2.1 + this.R() * 0.9 + this.t * 0.012, x = s * (5.6 + this.R() * 0.6), d = Math.hypot(x, z); this.kids.push({ i: this.k++, x: x, z: z, vx: -x / d * sp, vz: -z / d * sp * 0.92, st: 'cut', t: 0, s: s }); this.cool = 1.5 + this.R() * 0.9 - Math.min(0.6, this.t * 0.01); this.ev.push({ k: 'call', i: this.k - 1 }); }
    this.kids.forEach(function (k) { k.t += dt; if (k.st === 'cut') { k.x += k.vx * dt; k.z += k.vz * dt; if (Math.hypot(k.x, k.z) < 0.9) { k.st = 'gone'; k.t = 0; } } else if (k.st === 'lay') { var d = Math.hypot(k.x, k.z), v = k.good ? 2.9 : 1.7; if (d > 0.75) { k.x -= k.x / d * v * dt; k.z -= k.z / d * v * dt; if (d <= 0.9) k.up = k.t; } else if (!k.did) { k.did = 1; k.up = k.up || k.t; k.make = me.R() < (k.good ? 0.86 : 0.55); k.dt = k.t; if (k.make) me.pts++; me.ev.push({ k: k.make ? 'make' : 'miss', i: k.i, good: k.good }); } if (k.did && k.t - k.dt > 0.9) { k.st = 'gone'; k.t = 0; } } else if (k.st === 'ow') { if (k.t > 1.1) k.st = 'gone', k.t = 0; } else if (k.st === 'gone') { k.x += k.s * 2 * dt; k.z += 0.5 * dt; } });
    this.kids = this.kids.filter(function (k) { return k.st !== 'gone' || k.t < 1.6; });
    var b = this.ball; if (b) { b.t += dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y = 1.15 + Math.sin(clamp(b.t / 0.9, 0, 1) * Math.PI) * 0.3 - Math.max(0, b.t - 0.9) * 1.4;
      var hit = null, bd = 0.62; this.kids.forEach(function (k) { if (k.st !== 'cut') return; var d = Math.hypot(k.x - b.x, k.z - b.z); if (d < bd) { bd = d; hit = k; } });
      if (hit) { var sp = Math.hypot(hit.vx, hit.vz), lead = ((b.x - hit.x) * hit.vx + (b.z - hit.z) * hit.vz) / sp, hard = Math.hypot(b.vx, b.vz); hit.t = 0; if (hard > 13.5) { hit.st = 'ow'; this.ev.push({ k: 'ow', i: hit.i }); } else { hit.st = 'lay'; hit.good = lead > -0.18; this.got++; if (hit.good) this.stride++; this.ev.push({ k: 'catch', i: hit.i, good: hit.good }); } this.ball = null; }
      else if (b.y < 0.1 || Math.hypot(b.x, b.z) > 12) { this.ball = null; this.ev.push({ k: 'loose' }); } }
    if (this.t >= this.T && !this.ball && !this.kids.some(function (k) { return k.st === 'lay'; })) this.over = 'done';
  };
  // vx, vz: metres a second across the floor. A better passer's ball goes a touch nearer to where the nearest runner will be
  Clinic.prototype.throwTo = function (vx, vz) {
    if (this.ball || this.over || vz >= -0.5) return false; var sp = Math.hypot(vx, vz), a = Math.atan2(vx, -vz), best = null, bd = 0.3; sp = clamp(sp, 4, 15);
    this.kids.forEach(function (k) { if (k.st !== 'cut') return; var t = 0.6, x, z; for (var i = 0; i < 4; i++) { x = k.x + k.vx * (t + 0.05); z = k.z + k.vz * (t + 0.05); t = Math.hypot(x, z - 6.4) / sp; } var d = Math.atan2(x, 6.4 - z) - a; if (Math.abs(d) < Math.abs(bd)) { bd = d; best = k; } });
    if (best) a += bd * (0.05 + this.pass * 0.0035); this.ball = { x: 0, z: 6.4, y: 1.15, vx: Math.sin(a) * sp, vz: -Math.cos(a) * sp, t: 0 }; this.n++; return true;
  };
  Clinic.prototype.q = function () { return clamp(0.05 + this.pts / 24 + this.stride / 120, 0.05, 1); };

  // ================================================================== THE COLD PLUNGE
  // Three degrees. Hold to breathe in, let go to breathe out. Long full breaths bring your heart down; gasping sends it up. The
  // longer you last the more your legs get back, until you're only getting cold. You decide when you climb out. One second is four.
  function Plunge(o) { this.t = 0; this.air = 0.4; this.hr = 88; this.calm = 0.15; this.half = 0; this.dir = 0; this.cold = 0; this.panic = 0; this.ev = []; this.over = null; this.lo = this.air; this.hi = this.air; this.tough = clamp((o && +o.tough || 60) / 100, 0.3, 0.99); this.n = 0; }
  Plunge.prototype.step = function (dt, inp) {
    if (this.over) return; this.t += dt; this.half += dt; var d = inp && inp.hold ? 1 : -1; this.air = clamp(this.air + (d > 0 ? 0.36 : -0.3) * dt, 0, 1);
    if (d !== this.dir) { if (this.dir) { var span = this.hi - this.lo, good = span > 0.6 ? 1 : span > 0.4 ? 0.4 : -0.8; this.calm = clamp(this.calm + 0.14 * good, 0, 1); if (this.dir < 0) { this.n++; } this.ev.push({ k: 'breath', good: good }); } this.dir = d; this.half = 0; this.lo = this.hi = this.air; }
    this.lo = Math.min(this.lo, this.air); this.hi = Math.max(this.hi, this.air); var held = (this.air >= 1 || this.air <= 0) ? 1 : 0; if (held && this.half > 4.2) this.calm = Math.max(0, this.calm - 0.16 * dt);
    this.calm = Math.max(0, this.calm - 0.012 * dt); var sec = this.t * 4; this.cold = clamp(sec / 300, 0, 1); var want = 108 + 58 * Math.exp(-this.t / 9) * (1.25 - this.tough * 0.4) + this.cold * 78 - this.calm * 58 + (held && this.half > 4.2 ? 30 : 0); this.hr += (clamp(want, 52, 190) - this.hr) * dt * 0.55;
    this.panic = this.hr > 145 ? this.panic + dt : Math.max(0, this.panic - dt); if (this.panic > 4) { this.over = 'panic'; this.ev.push({ k: 'panic' }); } else if (sec >= 300) this.over = 'max';
  };
  Plunge.prototype.out = function () { if (!this.over) this.over = 'out'; };
  Plunge.prototype.secs = function () { return Math.min(300, Math.round(this.t * 4)); };
  Plunge.prototype.q = function () { var s = this.secs(), v = s <= 210 ? Math.pow(s / 210, 0.85) : 1 - (s - 210) / 90 * 0.3; return clamp(v - (this.over === 'panic' ? 0.15 : 0), 0.05, 1); };

  // ================================================================== THE FILM ROOM
  // The tape is real: tomorrow's two teams play in the match engine, nobody watching, and every touch of the man you're studying
  // is cut into a clip with what he did at the end of it. So whoever he is, next season or in ten years, the tape is him.
  //   var F = new Film({ Match, us, them, plans, coach, id, seed }); while (!F.step(ms)) {...}   F.clips: [{ k, hold, end, f: [frames] }]
  //   a frame: [ball x, y, z, holder index, then x, z, y, pose, facing for each of the ten], 15 a second
  var DID = { drive: 'Attacks the rim', mid: 'Pulls up inside the arc', three: 'Lets the three go', pass: 'Gives it up' }, FPS = 15, HX = 12.725;
  function Film(o) {
    var me = this; this.o = o; this.clips = []; this.tally = { drive: 0, mid: 0, three: 0, pass: 0 }; this.buf = []; this.t = 0; this.catch = null; this.done = false; this.want = o.n || 6; this.pend = null; this.rel = null; var s = (o.seed || 5) * 977 + 11;
    this.M = new o.Match({ us: o.us, them: o.them, plans: o.plans, coach: o.coach, qlen: 180, rnd: function () { return (s = (s * 16807) % 2147483647) / 2147483647; }, onEvent: function (k, e) { if (k === 'release' && me.p && e.who === me.p.name) me.rel = { three: e.three, kind: e.kind, d: Math.hypot(HX - Math.abs(me.p.x), me.p.z) }; } }); this.ids = o.ids || [o.id];   // the man you came to watch first, then whoever else runs their offense this.M.autoMe = true;
    this.find();
  }
  Film.prototype.find = function () { var ids = this.ids, h = this.M.ball.holder; if (this.catch) return; this.p = h && ids.indexOf(h.id) >= 0 ? h : this.p && this.M.all.indexOf(this.p) >= 0 ? this.p : this.M.all.filter(function (p) { return ids.indexOf(p.id) >= 0; })[0] || null; };
  Film.prototype.frame = function () { var b = this.M.ball, all = this.M.all, f = [b.x, b.y, b.z, b.holder ? all.indexOf(b.holder) : -1]; for (var i = 0; i < 10; i++) { var p = all[i]; f.push(p.x, p.z, p.y || 0, p.pose, p.fx || 0); } return f; };
  // run the game for about ms of real time; true once there's enough tape (or the game ran out)
  Film.prototype.step = function (ms) {
    var t0 = Date.now(), M = this.M, n = 0; while (!this.done) {
      for (var k = 0; k < 4; k++) M.tick(1 / 60); this.t += 1 / FPS; this.find(); if (M.phase === 'final' || M.done || this.t > 2600) { this.finish(); break; } if (!this.p) { this.buf.length = 0; this.catch = null; continue; }
      this.buf.push(this.frame()); if (this.buf.length > FPS * 14) this.buf.shift(); if (this.pend && --this.pend.wait <= 0) { var P = this.pend; this.pend = null; this.clips.push({ k: P.k, id: P.id, me: P.me, side: P.side, names: P.names, hold: clamp(this.buf.length - P.back - P.tail, 6, this.buf.length - 1), f: this.buf.slice(), need: P.need }); var C = this.clips[this.clips.length - 1], from = Math.max(0, C.hold - Math.round(FPS * 4.2)); C.f = C.f.slice(from); C.hold -= from; if (this.enough()) { this.finish(); break; } }
      this.watch(); if (++n % 15 === 0 && Date.now() - t0 > ms) return false;
    } return true;
  };
  Film.prototype.enough = function () { var id = this.ids[0], n = this.clips.filter(function (c) { return c.id === id; }).length, by = {}, cap = Math.ceil(this.want / 2), can = 0; this.clips.forEach(function (c) { if ((by[c.k] = (by[c.k] || 0) + 1) <= cap) can++; }); if (can < this.want) return false; return n >= this.want * 1.5 || (this.t > 260 && this.clips.length >= this.want * 1.5 && n >= 3) || (this.t > 480 && this.clips.length >= this.want); };
  Film.prototype.watch = function () {
    var M = this.M, b = M.ball, p = this.p, T = M.teams[p.team], rim = T.s * HX, half = p.x * T.s > 1.5, has = b.holder === p, me = this; if (has && !this.catch && half) this.catch = { t: this.t, far: this.t };
    if (this.catch && has && Math.hypot(rim - p.x, p.z) > 6.1) this.catch.far = this.t; if (!this.catch) { this.rel = null; return; }
    var k = null, back = 0, held = this.t - this.catch.t; if (this.rel) { k = this.rel.d < 3.1 && this.rel.kind !== 'jumper' || this.rel.d < 2.3 ? 'drive' : this.rel.three ? 'three' : 'mid'; back = k === 'drive' ? Math.max(0.9, this.t - this.catch.far + 0.25) : 0.95; } else if (!has) { if (b.pass && b.last === p || (b.pass && b.pass.from === p)) { k = 'pass'; back = 0.55; } else { this.catch = null; return; } }
    if (!k) return; if (held > (k === 'pass' ? 1 : 0.2) && held < 12 && !this.pend) { if (p.id === this.ids[0]) this.tally[k]++; back = clamp(Math.min(back, held - 0.2), 0.15, 5); var idx = M.all.indexOf(p); this.pend = { k: k, id: p.id, wait: Math.round(FPS * 1.7), tail: Math.round(FPS * 1.7), back: Math.round(back * FPS), me: idx, side: T.s, names: M.all.map(function (q) { return [q.id, q.team]; }) }; }
    this.catch = null; this.rel = null; void me;
  };
  // six clips out of what there is: what he does most shows up most, but never one answer all night
  Film.prototype.finish = function () {
    this.done = true; var id = this.ids[0], R = rng((this.o.seed || 5) + 3), out = [], n = this.want, cap = Math.ceil(n / 2), num = function (k) { return out.filter(function (c) { return c.k === k; }).length; };
    [this.clips.filter(function (c) { return c.id === id; }), this.clips.filter(function (c) { return c.id !== id; })].forEach(function (L) {
      var by = {}; L.forEach(function (c) { (by[c.k] = by[c.k] || []).push(c); }); while (out.length < n) { var open = Object.keys(by).filter(function (k) { return by[k].length && num(k) < cap; }); if (!open.length) break; var w = function (k) { return Math.sqrt(by[k].length); }, v = R() * open.reduce(function (a, k) { return a + w(k); }, 0), pk = open[open.length - 1]; for (var i = 0; i < open.length; i++) { v -= w(open[i]); if (v <= 0) { pk = open[i]; break; } } out.push(by[pk].splice(Math.floor(R() * by[pk].length), 1)[0]); }
    }); for (var i = out.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), t = out[i]; out[i] = out[j]; out[j] = t; } this.clips = out;
  };

  HR.PlaySim = { Film: Film, DID: DID, FPS: FPS, clamp: clamp, lerp: lerp, rng: rng, gauss: gauss, PLATES: PLATES, maxOf: maxOf, load: load, Lift: Lift, footwork: footwork, Slides: Slides, Weave: Weave, Shots: Shots, need: need,
    Lane: Lane, LANE: LANE, HEAD: HEAD, BR: BR, PINS: PINS, card: card, frameDone: frameDone, bowlAim: bowlAim, Hole: Hole, HOLES: HOLES, CLUBS: CLUBS, Clinic: Clinic, Plunge: Plunge };
  if (typeof module !== 'undefined' && module.exports) module.exports = HR.PlaySim;
})();
