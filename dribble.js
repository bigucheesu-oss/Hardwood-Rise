// Hardwood Rise — HR.Dribble (v13): the dribble circle's gesture interpreter (Shine's spec).
// It turns one finger in a circle into four different things and never into a joystick:
//   1. the finger moving inside the circle     -> where the ball and the player's weight are (read off .x / .y every tick)
//   2. the finger changing direction inside it -> a dribble move ('move' event), picked from the table below by the path
//   3. the finger leaving the circle           -> a committed drive the way it left ('commit' event)
//   4. the finger lifting while inside         -> stop and hold a stationary dribble ('hold' event)
//   5. the finger drawing a loop inside it      -> a spin move ('spin' event, turn +1 = anticlockwise)
// Coordinates are the circle's own, as the thumb sees it: x + = right, y + = up, 1 = the edge of the circle.
// Plain script, no DOM: the match engine feeds it and plays what it reports. Also loads in Node for headless tests.
(function () {
  'use strict';
  var HR = typeof window !== 'undefined' ? (window.HR = window.HR || {}) : {};
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }

  // ------------------------------------------------------------------ the moves
  // To add a move, register it here: the controller, the defender's read, the ball's path and the on-screen label all
  // come from this entry, nothing else needs rewriting.
  //   on    when it is judged: 'cross' the moment the ball changes sides, 'turn' when the finger doubles back,
  //         'stop' when a stroke ends, 'lean' when the weight goes out past half the circle
  //   test  (c) -> 0..1 how well the gesture fits. c = { from, at, to (points [x, y]), amp, speed, s (the stroke that
  //         just ended), prev (the one before), cur (the one starting), side }
  //   fake  what it tells the defender: 'side' I'm going that way, 'freeze' I'm pulling up, 'pull' I'm backing out
  //   dep   on a change of hands, where the ball travels: 1 in front, 0 between the legs, -1 behind the back
  //   sell  how convincing it is next to a plain lean    safe  how much of a reach it takes away (0 none .. 1 all)
  //   need  the dribble rating it takes to do cleanly (below it the ball gets loose more often)
  var MOVES = {}, ORDER = [];
  function register(id, def) { def.id = id; if (!MOVES[id]) ORDER.push(id); MOVES[id] = def; return def; }

  // changes of hands: the same sweep across the body, told apart by where the finger went through
  register('bhb', { label: 'BEHIND THE BACK', on: 'cross', dep: -1, fake: 'side', sell: 1.0, safe: 0.9, need: 74,
    test: function (c) { return c.from[1] <= -0.36 && c.at[1] <= -0.42 ? 1 : 0; } });         // round the bottom of the circle
  register('btl', { label: 'BETWEEN THE LEGS', on: 'cross', dep: 0, fake: 'side', sell: 1.05, safe: 0.65, need: 66,
    test: function (c) { return c.at[1] <= -0.22 ? 0.9 : 0; } });                              // a dip under the middle
  register('cross', { label: 'CROSSOVER', on: 'cross', dep: 1, fake: 'side', sell: 1.15, safe: 0, need: 55,
    test: function () { return 0.5; } });                                                     // straight across
  // the in-and-out: start the ball across, bring it straight back to the same hand
  register('inout', { label: 'IN AND OUT', on: 'turn', fake: 'side', sell: 1.1, safe: 0.2, need: 68, away: true,
    test: function (c) {
      var p = c.prev, s = c.cur; if (!p || !s) return 0;
      var inward = -c.side * (p.x1 - p.x0), back = c.side * s.ux;
      return inward >= 0.28 && c.side * p.x1 > 0.02 && back > 0.6 && p.dur < 0.4 ? 0.9 : 0;
    } });
  // the hesitation: start to go, stop dead
  register('hesi', { label: 'HESITATION', on: 'stop', fake: 'freeze', sell: 1.0, safe: 0.3, need: 60,
    test: function (c) { var s = c.s; return s.uy > 0.72 && s.len >= 0.32 && s.pk >= 2.6 && s.y1 >= 0.22 ? 0.9 : 0; } });
  // the snatch back: yank it back toward half court
  register('pull', { label: 'SNATCH BACK', on: 'stop', fake: 'pull', sell: 0.9, safe: 0.8, need: 62,
    test: function (c) { var s = c.s; return s.uy < -0.72 && s.len >= 0.32 && s.pk >= 2.6 && s.y1 <= -0.22 ? 0.9 : 0; } });
  // a plain lean / jab: the weight goes one way
  register('lean', { label: '', on: 'lean', fake: 'side', sell: 0.8, safe: 0, need: 0, test: function () { return 0.5; } });

  function pick(on, c) {
    var best = null, bs = 0;
    for (var i = 0; i < ORDER.length; i++) { var M = MOVES[ORDER[i]]; if (M.on !== on) continue; var v = 0; try { v = +M.test(c) || 0; } catch (e) { v = 0; } if (v > bs) { bs = v; best = M; } }
    return best;
  }

  // ------------------------------------------------------------------ the interpreter
  var TAU_IN = 0.028;     // input smoothing: enough to take the jitter out of a thumb, not enough to feel
  var V_GO = 1.1;         // a stroke is the finger really moving (circle radii per second)
  var EDGE = 1.0, BACK_IN = 0.86, MID = 0.14, LEAN_ON = 0.55, LEAN_OFF = 0.32;
  function create() {
    var I = {
      st: 'idle',           // 'idle' no finger | 'in' the finger is in the circle | 'out' it has left: the drive is on
      x: 0, y: 0, vx: 0, vy: 0, rx: 0, ry: 0, speed: 0,
      side: 1,              // which side of him the ball is on (+1 = his right hand)
      stroke: null, prev: null, t: 0, ev: [], armed: true, leanDir: null, midY: 0,
      ext: 0, extY: 0, extT: -9,
      q: [],                // v67 every sample the screen reported since the last step, in order
      loop: { acc: 0, t0: 0, still: 0, hx: 0, hy: 0, on: false, cool: 0, area: 0, len: 0, px: 0, py: 0 }   // v55.1 a circle drawn inside the circle: the spin move
    };
    function emit(e) { I.ev.push(e); }
    function endStroke(why) {
      var S = I.stroke; if (!S) return;
      S.x1 = I.x; S.y1 = I.y; S.t1 = I.t; S.dur = I.t - S.t0; S.why = why;
      I.prev = S; I.stroke = null;
      if (S.len < 0.12 || why === 'exit') return;   // a stroke that carries on out of the circle is the drive, not a move
      var M = pick('stop', { s: S, side: I.side, to: [I.x, I.y] });
      if (M) emit({ type: 'move', id: M.id, dir: [S.ux, S.uy], from: [S.x0, S.y0], amp: S.len, speed: S.pk, q: clamp(S.len / 0.6, 0.4, 1) * clamp(S.pk / 6, 0.4, 1) });
    }
    I.down = function (x, y) {
      var r = hyp(x, y); if (r > EDGE) return false;
      I.rx = x; I.ry = y; I.q.length = 0;
      if (I.st === 'idle') { I.x = x * 0.5 + I.x * 0.5; I.y = y * 0.5 + I.y * 0.5; I.vx = I.vy = 0; I.stroke = null; I.armed = true; }
      I.st = 'in'; emit({ type: 'in' }); return true;
    };
    I.move = function (x, y) {
      if (I.st === 'idle') return;
      if (x !== I.rx || y !== I.ry) {
        // v69 a swipe quicker than the screen reports it (right across the circle between two samples): the path in between
        // is filled in, so going out of one side and out of the other still passes through the middle
        var d = hyp(x - I.rx, y - I.ry), n = d > 0.5 ? Math.min(5, Math.ceil(d / 0.4)) : 1, i;
        for (i = 1; i <= n; i++) I.q.push(I.rx + (x - I.rx) * i / n, I.ry + (y - I.ry) * i / n);
        while (I.q.length > 32) I.q.splice(0, 2);
      }
      I.rx = x; I.ry = y;
    };
    // v67 a thumb that is already down when the ball arrives, wherever it is: in the circle it's the handle, outside he goes
    I.grab = function (x, y) {
      var r = hyp(x, y), k = r > 0.9 ? 0.9 / r : 1;
      if (!I.down(x * k, y * k)) return false;
      I.x = x * k; I.y = y * k; I.move(x, y); return true;
    };
    // v67 he is in the middle of something: follow the thumb without reading a move into it
    I.hold = function (x, y) {
      var r = hyp(x, y), k = r > 0.9 ? 0.9 / r : 1; I.st = 'in'; I.q.length = 0;
      I.rx = I.x = x * k; I.ry = I.y = y * k; I.vx = I.vy = 0; I.stroke = I.prev = null; I.armed = false; I.leanDir = r > 0.05 ? [x / r, y / r] : null; I.ext = 0; I.loop.on = false; I.loop.acc = 0;
      if (Math.abs(I.x) > MID) I.side = I.x > 0 ? 1 : -1;
    };
    I.up = function () {
      if (I.st === 'in') { endStroke('lift'); emit({ type: 'hold' }); }
      else if (I.st === 'out') emit({ type: 'drop' });
      I.st = 'idle'; I.stroke = null;
    };
    I.reset = function (side) { I.q.length = 0; I.loop.on = false; I.loop.acc = 0; I.st = 'idle'; I.x = I.y = I.vx = I.vy = I.rx = I.ry = 0; I.stroke = I.prev = null; I.ev.length = 0; I.armed = true; I.leanDir = null; I.ext = 0; I.extY = 0; if (side) I.side = side; };
    // one step of the clock. Returns the events since the last call (and clears them).
    // v67: walked through every sample in between, so a crossover quicker than the screen redraws keeps its whole path
    I.tick = function (dt) {
      var n = I.q.length / 2; if (n < 2 || I.st === 'idle') { I.q.length = 0; return step(dt); }
      var L = I.q.splice(0), ev = [], i;
      for (i = 0; i < n; i++) { I.rx = L[i * 2]; I.ry = L[i * 2 + 1]; ev = ev.concat(step(dt / n)); }
      return ev;
    };
    function step(dt) {
      I.t += dt;
      if (I.st === 'idle') {   // no finger: the stick eases home (the stationary dribble)
        var k0 = 1 - Math.exp(-dt / 0.09); I.x += (0 - I.x) * k0; I.y += (0 - I.y) * k0; I.vx = I.vy = 0; I.speed = 0;
        if (hyp(I.x, I.y) < LEAN_OFF) { I.armed = true; I.leanDir = null; }
        return I.ev.splice(0);
      }
      var rr = hyp(I.rx, I.ry);
      // 3. leaving the circle: the drive is committed, the way the finger left
      if (I.st === 'in' && rr > EDGE) {
        endStroke('exit');
        I.st = 'out';
        emit({ type: 'commit', dir: [I.rx / rr, I.ry / rr], speed: I.speed, from: [I.x, I.y] });
      } else if (I.st === 'out' && rr < BACK_IN) {   // back inside: he gathers it and is handling again
        I.st = 'in'; I.x = I.rx; I.y = I.ry; I.vx = I.vy = 0; I.armed = false; I.leanDir = rr > 0.05 ? [I.rx / rr, I.ry / rr] : null;
        emit({ type: 'back' });
      }
      if (I.st === 'out') { I.x = I.rx / rr; I.y = I.ry / rr; I.speed = 0; return I.ev.splice(0); }
      // 1. moving inside: light smoothing, then where it is and how fast
      var k = 1 - Math.exp(-dt / TAU_IN), ox = I.x, oy = I.y;
      I.x += (I.rx - I.x) * k; I.y += (I.ry - I.y) * k;
      var ivx = (I.x - ox) / dt, ivy = (I.y - oy) / dt;
      var kv = 1 - Math.pow(0.5, dt * 60); I.vx += (ivx - I.vx) * kv; I.vy += (ivy - I.vy) * kv;
      var sp = I.speed = hyp(I.vx, I.vy), S = I.stroke;
      // 5. a loop: the finger's heading turns all the way round one way (anywhere inside the circle, any size) -> 'spin'
      var L = I.loop; L.cool = Math.max(0, L.cool - dt);
      if (sp > 0.9) {
        var hx = I.vx / sp, hy = I.vy / sp;
        if (!L.on) { L.on = true; L.acc = 0; L.t0 = I.t; L.area = L.len = 0; }
        else {
          var da = Math.atan2(L.hx * hy - L.hy * hx, L.hx * hx + L.hy * hy);
          if (Math.abs(da) > 1.3 || (L.acc && da * L.acc < 0 && Math.abs(da) > 0.25) || I.t - L.t0 > 1.4) { L.acc = 0; L.t0 = I.t; L.area = L.len = 0; }   // a snap back or the other way round: not a loop
          else { L.acc += da; L.area += (ox - L.px) * (I.y - L.py) - (I.x - L.px) * (oy - L.py); L.len += hyp(I.x - ox, I.y - oy); }
          if (!L.len) { L.px = I.x; L.py = I.y; }
        }
        L.hx = hx; L.hy = hy; L.still = 0;
        // v67 it has to be round. A thumb going back and forth for crossovers draws a flat oval, and that used to spin him
        var round = L.len > 0 ? 2 * Math.PI * Math.abs(L.area) / (L.len * L.len) : 0;
        if (Math.abs(L.acc) >= Math.PI * 1.7 && round < 0.76) { L.acc = 0; L.area = L.len = 0; L.t0 = I.t; }
        else if (Math.abs(L.acc) >= Math.PI * 1.7 && !L.cool) {
          emit({ type: 'spin', turn: L.acc > 0 ? 1 : -1, at: [I.x, I.y], q: clamp(sp / 5, 0.5, 1) });
          L.acc = 0; L.on = false; L.cool = 0.6;
        }
      } else { L.still += dt; if (L.still > 0.16) { L.on = false; L.acc = 0; } }
      if ((ox > 0) !== (I.x > 0)) I.midY = I.y;   // where it went through the middle
      var onS = I.x * I.side;                     // how far out on the ball's side it has just been (fades in a third of a second)
      I.ext = Math.max(onS, I.ext - dt * 2.6, 0);
      if (onS >= 0.5) { I.extY = I.y; I.extT = I.t; }   // and how high it was when it set off across
      // 2. changes of direction: the path is cut into strokes; a stroke ends when the finger turns back or stops
      if (sp > V_GO) {
        var ux = I.vx / sp, uy = I.vy / sp;
        if (S && ux * S.ux + uy * S.uy < 0.15) { endStroke('turn'); S = null; }
        if (!S) S = I.stroke = { x0: ox, y0: oy, t0: I.t - dt, ux: ux, uy: uy, len: 0, pk: sp, still: 0, turn: !!(I.prev && I.prev.why === 'turn' && I.t - I.prev.t1 < 0.05) };
        else { var nl = hyp(S.ux * 0.75 + ux * 0.25, S.uy * 0.75 + uy * 0.25) || 1; S.ux = (S.ux * 0.75 + ux * 0.25) / nl; S.uy = (S.uy * 0.75 + uy * 0.25) / nl; }
        S.len += sp * dt; S.pk = Math.max(S.pk, sp); S.still = 0;
        // a doubling back (in-and-out and friends), judged as soon as the new stroke is clearly on its way
        if (S.turn && !S.judged && S.len > 0.2) {
          S.judged = true;
          var Mt = pick('turn', { prev: I.prev, cur: S, side: I.side, to: [I.x, I.y] });
          if (Mt) emit({ type: 'move', id: Mt.id, dir: Mt.away ? [-I.side, 0] : [S.ux, S.uy], from: [I.prev.x0, I.prev.y0], amp: I.prev.len, speed: Math.max(S.pk, I.prev.pk), q: clamp(I.prev.len / 0.5, 0.4, 1) * clamp(I.prev.pk / 6, 0.4, 1) });
        }
      } else if (S) { S.still += dt; if (S.still > 0.07) endStroke('stop'); }
      // the ball changing sides: a crossover of some kind, named by the path it took
      if ((I.side > 0 && I.x < -MID) || (I.side < 0 && I.x > MID)) {
        var fr = [I.side * Math.max(0.05, I.ext), I.t - I.extT < 0.3 ? I.extY : 0];
        var lat = Math.abs(I.vx), amp = Math.abs(fr[0]) + MID;
        // a hand switch from the middle, or a slow one, is just changing hands: no move, nothing for the defender to bite on
        var soft = amp < 0.5 || lat < 1.7;
        var Mc = soft ? MOVES.cross : pick('cross', { from: fr, at: [0, I.midY], to: [I.x, I.y], amp: amp, speed: lat, side: I.side, s: S });
        I.side = -I.side; I.ext = 0;
        if (Mc) emit({ type: 'move', id: Mc.id, soft: soft, side: I.side, dir: [I.side, 0], from: fr, amp: amp, speed: lat, q: clamp(amp / 0.7, 0.35, 1) * clamp(lat / 6, 0.3, 1) });
        I.armed = false; I.leanDir = [I.side, 0];
      }
      // the weight going out one way: a lean the defender has to respect (re-armed by coming back in, or by a new direction)
      var r = hyp(I.x, I.y);
      if (r < LEAN_OFF) { I.armed = true; I.leanDir = null; }
      else if (r > LEAN_ON) {
        var dx = I.x / r, dy = I.y / r, fresh = I.armed || !I.leanDir || dx * I.leanDir[0] + dy * I.leanDir[1] < 0.34;
        if (fresh) {
          I.armed = false; I.leanDir = [dx, dy];
          var Ml = pick('lean', { to: [I.x, I.y], side: I.side, s: S });
          if (Ml) emit({ type: 'move', id: Ml.id, dir: [dx, dy], from: S ? [S.x0, S.y0] : [0, 0], amp: r, speed: S ? S.pk : sp, q: clamp((S ? S.pk : sp) / 6, 0.3, 1) });
        }
      }
      return I.ev.splice(0);
    }
    return I;
  }

  var Dribble = { MOVES: MOVES, register: register, create: create, EDGE: EDGE };
  HR.Dribble = Dribble;
  if (typeof module !== 'undefined' && module.exports) module.exports = Dribble;
})();
