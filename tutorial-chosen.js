// Hardwood Rise — The Chosen One's flashback (contract v20, Shine). HR.Tutorial.flashbacks.c_chosen
// The interview ends in the same white as every origin. For the kid the whole country was watching it lifts on black,
// and on a magazine cover with his face on it. Then another cover, a newspaper, a shoe deal, a billboard, faster and
// faster until the screen is nothing but his own name. Under the pile is the back seat of a car, at sixteen, with the
// cameras going off outside: "What if I just wanna be a normal kid…". His mother answers that. Her last word, "proud",
// is still echoing when the memory inside the memory starts: the high school state final, down one, his ball.
//
// The game part is the same thing the other two flashbacks are: a real HR.Match, staged and directed on that one match
// object (match.js is not touched). The real dribble circle, the real drive (a thumb leaving the circle), the real
// crossover and snatch back (the moves HR.Dribble reads), the real SHOOT / FINISH button and, at the end, the real free
// throw meter. Five lessons, each waiting for the input it names:
//   1. Drive past your defender!   out of the side of the circle; he goes with it, but not all the way
//   2. Cross over!                 back across the circle; he stumbles, recovers, and is on your hip
//   3. Snatchback!                 the flick straight down; he runs on past and has to come back out at you
//   4. Drive again!                out of the circle while he is still closing: his own momentum takes him by
//   5. Finish at the rim!          the FINISH button: a cutscene, a hard foul, "Earn it at the line."
// Then two free throws that are yours to make or miss, and one of three endings. What you did goes into the career
// (ctx.result.flash -> HR.Sim.newCareer): one of two +1 Compassion, both +5 Composure, neither -2 Composure and a
// second origin, The Miss.
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var HX = 12.725, RIM = 3.05, FTD = 4.19;   // v114 (match.js)
  var DONE_KEY = 'hr_tut_seen_chosen';
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  function unit(x, z) { var l = hyp(x, z); return l > 1e-6 ? [x / l, z / l] : [0, 0]; }
  function ease(t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function sstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function eout(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function lens(cam, at) { var dx = cam[0] - at[0], dz = cam[2] - at[2]; return { x: at[0], y: at[1], z: at[2], d: hyp(dx, dz), h: cam[1] - at[1], yaw: Math.atan2(dx, dz) }; }
  function mix3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function lensOf(c) { return { cam: [c.x + Math.sin(c.yaw) * c.d, c.y + c.h, c.z + Math.cos(c.yaw) * c.d], at: [c.x, c.y, c.z] }; }

  // ------------------------------------------------------------------ the two high schools (made up, like everything here)
  var HOME = { name: 'Calder Park High', short: 'Calder Park', abbr: 'CPH', primary: '#14359c', secondary: '#ffb02e', emblem: 4 };
  var AWAY = { name: 'Lakeshore Central', short: 'Lakeshore', abbr: 'LSC', primary: '#7a1524', secondary: '#eadfb4', emblem: 6 };
  function asTeam(S) { return { id: 'hs-' + S.abbr, abbr: S.abbr, city: S.short, name: '', primary: S.primary, secondary: S.secondary, emblem: S.emblem }; }
  var MAG = 'SPORT UNLIMITED';             // the magazine: a parody of the big American sports weekly, under its own name

  // you at fifteen or sixteen: the same face, hair and skin as the rookie on the stage, a couple of inches and a lot of
  // muscle short of him, and no beard yet. (Older than the La Liga memory's boy: this is the adult frame, lighter.)
  function youthLook(look) {
    var l = Object.assign({}, look || {}), h = +l.heightIn || 76, w = +l.weightLb || 195;
    l.beard = false; l.heightIn = clamp(Math.round(h * 0.96), 68, 86); l.weightLb = Math.round(clamp(w * 0.84, 140, 250)); l.wingspanIn = (+l.wingspanIn || h + 4) - 2;
    return l;
  }
  function momLook(look) { return { mom: 1, skin: (look && look.skin) | 0, hair: 'long', hairColor: '#1a1a1a', headband: null, shoes: '#141018', heightIn: 66, weightLb: 150, beard: false }; }
  function carLook(look) { return Object.assign({}, look, { hood: 1, headband: null }); }
  var FOULER_LOOK = { skin: 4, hair: 'flat', hairColor: '#1a1a1a', headband: '#eadfb4', shoes: '#23232e', heightIn: 81, weightLb: 245, wingspanIn: 86, beard: true };
  var KEYS = ['layup', 'dunk', 'inside', 'mid', 'three', 'ft', 'dribble', 'pass', 'reb', 'perD', 'intD', 'steal', 'block'];
  function attrs(base, o) { var a = {}; KEYS.forEach(function (k) { a[k] = base; }); Object.keys(o || {}).forEach(function (k) { a[k] = o[k]; }); return a; }
  var POS = ['PG', 'SG', 'SF', 'PF', 'C'];
  var MATES = [['Okafor', 4], ['Reyes', 12], ['Dunn', 24], ['Hale', 33]], THEM = [['Marsh', 2], ['Voss', 10], ['Petty', 15], ['Graves', 34], ['Rooks', 52]];
  function rosters(c, look) {
    var myPos = POS.indexOf(c.position) >= 0 ? c.position : 'SG', rest = POS.filter(function (p) { return p !== myPos; });
    // you that night. The free throw rating is not a scouting report: in the live game it sets how wide the gold zone of
    // the meter is, and 54 gives the narrow-but-fair window this memory wants (about 6 out of 10).
    var me = { id: 'me', isMe: true, name: c.name, last: c.name, pos: myPos, number: c.number, look: look,
      attrs: attrs(70, { dribble: 94, mid: 84, three: 78, ft: 54, layup: 90, dunk: 82, pass: 80, perD: 72 }), traits: { composure: 70 } };
    var us = [me].concat(rest.map(function (p, i) { return { id: 'cu' + i, name: MATES[i][0], last: MATES[i][0], pos: p, number: MATES[i][1], attrs: attrs(62, { three: 66 }) }; }));
    var them = POS.map(function (p, i) {
      var e = { id: 'ct' + i, name: THEM[i][0], last: THEM[i][0], pos: p, number: THEM[i][1], attrs: attrs(68, { perD: 80, steal: 60, block: 70 }) };
      if (p === 'C') { e.look = FOULER_LOOK; e.attrs.block = 88; }
      return e;
    });
    return { us: us, them: them };
  }

  // ------------------------------------------------------------------ sounds (synthesised on the game's AudioContext, no recordings)
  function Fx(Snd) {
    var ctx = Snd && Snd.ctx, A = { ok: false };
    ['slap', 'shutter', 'riser', 'smack', 'whistle', 'thud', 'tvOff', 'stat', 'heart', 'hum', 'stop', 'gasp', 'swishy'].forEach(function (k) { A[k] = function () {}; });
    if (!ctx || Snd.muted) return A;
    var buf, out;
    try {
      out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 1.5), d; buf = ctx.createBuffer(1, len, ctx.sampleRate); d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      A.ok = true;
    } catch (e) { return A; }
    var tone = function (t, f, dur, type, vol, slide) {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.03);
    };
    var puff = function (t, dur, f, q, vol, type) {
      var s = ctx.createBufferSource(); s.buffer = buf; var bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = type || 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(bp); bp.connect(g); g.connect(out); s.start(t, Math.random(), dur + 0.05);
    };
    A.slap = function (v) { var t = ctx.currentTime; v = v || 1; puff(t, 0.07, 1900, 0.7, 0.16 * v); puff(t, 0.12, 420, 0.8, 0.14 * v); };                 // a magazine landing on a pile
    A.shutter = function (v) { var t = ctx.currentTime + Math.random() * 0.03; v = v || 1; puff(t, 0.018, 5200, 2.5, 0.1 * v); puff(t + 0.045, 0.03, 3300, 2, 0.07 * v); };   // a camera
    A.riser = function (secs) { var t = ctx.currentTime; tone(t, 110, secs, 'sawtooth', 0.02, 330); tone(t, 220, secs, 'sine', 0.03, 900); };
    A.smack = function () { var t = ctx.currentTime; puff(t, 0.05, 2400, 0.9, 0.5); puff(t, 0.09, 700, 0.8, 0.35); tone(t, 210, 0.08, 'triangle', 0.12, -120); };
    A.whistle = function () { var t = ctx.currentTime; [0, 0.34].forEach(function (o, k) { tone(t + o, 2850, k ? 0.5 : 0.26, 'square', 0.035, 40); tone(t + o, 3050, k ? 0.5 : 0.26, 'sine', 0.05, -30); puff(t + o, k ? 0.5 : 0.26, 3000, 6, 0.1); }); };
    A.thud = function (big) { var t = ctx.currentTime; tone(t, big ? 74 : 96, big ? 0.36 : 0.22, 'sine', big ? 0.34 : 0.2, -45); puff(t, 0.12, 240, 0.8, big ? 0.6 : 0.35); };
    A.heart = function (v) { var t = ctx.currentTime; v = v || 1; tone(t, 62, 0.16, 'sine', 0.3 * v, -22); tone(t + 0.2, 54, 0.2, 'sine', 0.22 * v, -18); };
    A.gasp = function () { var t = ctx.currentTime; puff(t, 0.9, 900, 0.6, 0.16); puff(t + 0.1, 1.1, 480, 0.7, 0.14); };
    A.swishy = function () { var t = ctx.currentTime; puff(t, 0.22, 4200, 0.8, 0.12, 'highpass'); };
    // an old television going off: the picture's whine dropping away, a thump, then snow
    A.tvOff = function () { var t = ctx.currentTime; tone(t, 15600 / 4, 0.3, 'sine', 0.03, -3600); tone(t, 180, 0.3, 'sawtooth', 0.09, -140); puff(t + 0.02, 0.1, 300, 0.7, 0.5); };
    A.stat = function (secs, vol) {
      var t = ctx.currentTime, s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; s.loop = true; hp.type = 'highpass'; hp.frequency.value = 1800;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.03); g.gain.setTargetAtTime(0.012, t + secs * 0.45, secs * 0.2);
      s.connect(hp); hp.connect(g); g.connect(out); s.start(t); A._stat = { s: s, g: g };
    };
    A.hum = function (on) {          // the inside of a car with the engine running
      if (on && !A._hum) {
        var o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = 48; lp.type = 'lowpass'; lp.frequency.value = 160; g.gain.value = 0;
        o.connect(lp); lp.connect(g); g.connect(out); o.start(); g.gain.setTargetAtTime(0.05, ctx.currentTime, 0.6); A._hum = { o: o, g: g };
      } else if (!on && A._hum) { var h = A._hum; A._hum = null; h.g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); setTimeout(function () { try { h.o.stop(); } catch (e) {} }, 2500); }
    };
    A.stop = function () {
      A.hum(false);
      try { if (A._stat) { A._stat.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); var s = A._stat.s; setTimeout(function () { try { s.stop(); } catch (e) {} }, 800); A._stat = null; } } catch (e) {}
      try { out.gain.setTargetAtTime(0, ctx.currentTime, 0.25); } catch (e) {}
      setTimeout(function () { try { out.disconnect(); } catch (e) {} }, 1500);
    };
    return A;
  }

  // ------------------------------------------------------------------ pictures of you (the game's own sprites, enlarged)
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  // Scale3x: three times the size without turning every pixel into a block (corners are rounded where two edges agree)
  function scale3x(src) {
    var w = src.width, h = src.height, sg = src.getContext('2d'), sd = new Uint32Array(sg.getImageData(0, 0, w, h).data.buffer);
    var out = mk(w * 3, h * 3), og = out.getContext('2d'), oi = og.createImageData(w * 3, h * 3), od = new Uint32Array(oi.data.buffer);
    var P = function (x, y) { return x < 0 || y < 0 || x >= w || y >= h ? 0 : sd[y * w + x]; };
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var A = P(x - 1, y - 1), B = P(x, y - 1), C = P(x + 1, y - 1), D = P(x - 1, y), E = P(x, y), F = P(x + 1, y), G = P(x - 1, y + 1), H = P(x, y + 1), I = P(x + 1, y + 1);
      var e = [E, E, E, E, E, E, E, E, E];
      if (B !== H && D !== F) {
        e[0] = D === B ? D : E; e[1] = (D === B && E !== C) || (B === F && E !== A) ? B : E; e[2] = B === F ? F : E;
        e[3] = (D === B && E !== G) || (D === H && E !== A) ? D : E; e[5] = (B === F && E !== I) || (H === F && E !== C) ? F : E;
        e[6] = D === H ? D : E; e[7] = (D === H && E !== I) || (H === F && E !== G) ? H : E; e[8] = H === F ? F : E;
      }
      for (var k = 0; k < 9; k++) od[(y * 3 + (k / 3 | 0)) * w * 3 + x * 3 + k % 3] = e[k];
    }
    og.putImageData(oi, 0, 0); return out;
  }
  function crop(src, x, y, w, h) { var c = mk(w, h), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(src, x, y, w, h, 0, 0, w, h); return c; }
  function bounds(src) {           // the box the drawing really fills
    var w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? { x: 0, y: 0, w: w, h: h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  function tight(src) { var b = bounds(src); return crop(src, b.x, b.y, b.w, b.h); }
  function sil(src, color) {       // the same shape, one colour
    var c = mk(src.width, src.height), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return c;
  }
  function url(cv) { try { return cv.toDataURL(); } catch (e) { return ''; } }
  function Photos(look, kit) {
    var S = HR.Sprites, P = {}, get = function (pose, f) { try { return tight(S.player(look, kit, pose, f)); } catch (e) { return mk(4, 4); } };
    P.dunk = get('dunk', 2); P.shoot = get('shoot', 2); P.cele = get('celebrate', 1); P.size = get('sizeup', 1); P.drive = get('drive', 2); P.idle = get('idle', 0); P.lay = get('layup', 1);
    // the portrait every magazine wants: arms folded, half a smile, cut off at the thigh
    var half = function (pose, f) { var c2; try { c2 = S.player(look, kit, pose, f); } catch (e) { return mk(4, 4); } var b = bounds(c2); return crop(c2, b.x - 1, b.y - 1, b.w + 2, Math.round(b.h * 0.62)); };
    P.hero = half('co_cover', 0); P.hero2 = half('shoot', 0);
    return P;
  }

  // ------------------------------------------------------------------ the lessons (the bold line of each is Shine's wording)
  var TIPS = {
    drive: { key: 'co-top', tag: 'DOWN ONE · YOUR BALL', cmd: 'Drive past your defender!', body: 'Start with your thumb inside the grey circle and drag it out past the edge. Left or right: your pick.' },
    cross: { key: 'co-top', tag: 'HE WENT WITH IT', cmd: 'Cross over!', body: 'Quickly drag to the opposite side of the circle.' },
    snatch: { key: 'co-top k-co-red', tag: 'HE IS ON YOUR HIP', cmd: 'Snatchback!', body: 'Flick your thumb straight down inside the circle.' },
    again: { key: 'co-top', tag: 'HE IS FLYING AT YOU', cmd: 'Drive again!', body: 'Drag out of the circle while he is still coming. His momentum does the rest.' },
    finish: { key: 'shoot', tag: 'NOBODY BETWEEN YOU AND THE RIM', cmd: 'Finish at the rim!', body: 'Press FINISH.' },
    ft1: { key: 'co-ft', tag: 'FREE THROWS · 2 SHOTS', cmd: 'Hold anywhere on the screen, then let go in the zone.', body: 'While you hold, the bar beside you fills. Let go while it is inside the green zone (gold is dead centre). Too early or too late and it rims out.' },
    ft2m: { key: 'co-ft', tag: 'SHOT 2 OF 2 · TIED', cmd: 'One more. This one wins it.', body: 'Hold, and let go in the zone.' },
    ft2x: { key: 'co-ft', tag: 'SHOT 2 OF 2 · DOWN ONE', cmd: 'One more. This one ties it.', body: 'Hold, and let go in the zone.' }
  };

  // ==================================================================================================================
  function run(c, U, Sc, finish) {
    var Snd = U.Snd, app = U.app, ui = U.ui, dbg = c.debug || {};
    var look = youthLook(c.look), R = rosters(c, look), my = asTeam(HOME), opp = asTeam(AWAY);
    var kit = { primary: HOME.primary, secondary: HOME.secondary, number: c.number }, okit = { primary: AWAY.primary, secondary: AWAY.secondary, number: 0 };
    var s = { my: my, opp: opp, home: true, lu: { us: R.us, them: R.them }, lineups: { us: R.us, them: R.them }, gplan: {} };
    var st = { step: 'pre', t: 0, tStep: 0, s1: 1, s2: 1, lock: false, aim: null, dm: 'guard', dmT: 0, frz: null, frzAt: 9, clk: 8.6, fts: [], ftT: [], ftPos: [], ending: null, crossT: -9, cine: null, lineId: 0, tipId: 0, flashT: 0, shakeT: 0 };
    var M = null, me = null, def = null, big = null, g = null, fx = Fx(null), PH = null, runId = 0, opening = null;
    var name = String(c.name || 'Rookie'), NAME = name.toUpperCase(), last = NAME.split(' ').pop();
    var done = function () { finish(); };
    var K = HR.Tutorial.kit(c, U, Sc, { finish: done, crowd: HR.Tutorial.Crowd(Snd), seenKey: DONE_KEY, slowSpeed: 0.14,
      caption: '<small>THE STATE CHAMPIONSHIP GAME</small><b>' + esc(HOME.short.toUpperCase()) + ' <i>vs</i> ' + esc(AWAY.short.toUpperCase()) + '</b><span><em>4TH QUARTER</em> 8.6 TO PLAY <u>DOWN 1</u></span>' });
    var els = K.els, crowd = K.crowd, later = function (ms, fn) { return K.later(ms, function () { if (st.step !== 'end') fn(); }); };
    var wait = function (ms) { return new Promise(function (res) { later(ms, res); }); };
    var until = function (fn, maxMs) { return new Promise(function (res) { var t0 = performance.now(); (st.waits = st.waits || []).push(function () { if (fn() || performance.now() - t0 > maxMs) { res(); return true; } return false; }); }); };
    var go = function (step) { st.step = step; st.tStep = 0; };
    var alive = function () { return st.step !== 'end' && !K.whiteOn; };
    var panel = K.panel;
    var WHO_ME = { name: NAME, sub: 'AGE 16 · ' + HOME.name.toUpperCase(), color: '#1ee673', talker: 'y', pitch: 190, jit: 0.06, ms: 62, stop: 330 };
    var WHO_MOM = { name: 'MAMA', sub: 'YOUR MOTHER', color: '#d4317a', talker: 'm', pitch: 268, jit: 0.14, ms: 36, stop: 230 };
    var WHO_BIG = { name: 'ROOKS · #52', sub: AWAY.name.toUpperCase(), color: '#b3202f', talker: 'o', pitch: 104, jit: 0.05, ms: 58, stop: 300 };
    var WHO_NOW = { name: NAME, sub: c.team ? 'PICK ' + c.pick + ' · ' + String((c.team.city || '') + ' ' + (c.team.name || '')).toUpperCase() : 'THE CHOSEN ONE', color: '#1ee673', talker: 'y', pitch: 176, jit: 0.04, ms: 60, stop: 330 };

    // ---- the lesson box, the ghost thumb, slow motion (the kit's, with a guard so a tip on its way out never takes the next one with it)
    function tip(key, ok) {
      var t = els.tip; if (!t) return;
      var id = ++st.tipId;
      if (!key) { if (ok) { t.classList.add('ok'); later(420, function () { if (st.tipId === id) t.classList.remove('on', 'ok'); }); } else t.classList.remove('on', 'ok'); return; }
      var T_ = TIPS[key];
      t.className = 'tut-tip k-' + T_.key;
      t.innerHTML = '<small>' + esc(T_.tag) + '</small><b>' + esc(T_.cmd) + '</b><p>' + esc(T_.body) + '</p><i></i>';
      void t.offsetWidth; t.classList.add('on');
      try { Snd.play('alert'); } catch (e) {}
    }
    function slowmo(on, frzAt) { K.slowmo(on); st.frzAt = on ? (frzAt == null ? 0.75 : frzAt) : 9; if (!on) st.frz = null; }

    // ---- the dialogue box (the interview's own), over whatever is on the screen
    function sayBox() {
      if (els.say && els.say.isConnected) return els.say;
      var w = el('div', 'tut-say co-say');
      w.innerHTML = '<div class="dn-say" id="dn-say"><div class="dn-who"><b></b><span></span></div><p id="dn-txt"></p><i id="dn-next"></i></div>';
      ui.appendChild(w); els.say = w; return w;
    }
    function say(segs, o) {
      o = o || {};
      if (!alive()) return Promise.resolve();
      var box = sayBox(); box.className = 'tut-say co-say' + (o.cls ? ' ' + o.cls : '');
      var n = 0; segs.forEach(function (sg) { var tx = typeof sg === 'string' ? sg : sg.b || sg.g || ''; n += tx.length; });
      var p, lid = ++st.lineId, fin = false, auto = o.auto == null ? Math.max(3600, n * (o.who && o.who.ms || 40) + 2600) : o.auto;
      try { p = U.say(segs, { who: o.who, hold: !!o.hold, auto: 0 }); } catch (e) { p = Promise.resolve(); }
      p = Promise.resolve(p).then(function () { fin = true; });
      // a line waits for a tap (a tap while it types finishes it); left alone it moves on by itself after a read
      if (!o.hold) later(auto, function () { if (fin || st.lineId !== lid || !U.tap) return; U.tap(); later(80, function () { if (!fin && st.lineId === lid) U.tap(); }); });
      return p;
    }
    function hush() { var box = els.say && els.say.querySelector('#dn-say'); if (box) box.classList.remove('on'); }
    function typing() { var t = els.say && els.say.querySelector('#dn-txt'); return !!(t && t.querySelector('.c:not(.in)')); }
    function award(rows) {             // what the memory left you with, written over the light
      var w = el('div', 'co-award');
      w.innerHTML = rows.map(function (r, i) { return '<div class="' + (r.bad ? 'bad' : 'good') + '" style="animation-delay:' + (i * 0.75) + 's"><small>' + esc(r.small) + '</small><b>' + esc(r.big) + '</b></div>'; }).join('');
      app.appendChild(w); els.award = w;
      try { Snd.play(rows[0].bad ? 'bad' : 'perfect'); } catch (e) {}
    }

    // ================================================================================================================
    // PART ONE: the cover, the pile, the car
    // ================================================================================================================
    function Opening() {
      var O = { on: true, raf: 0, t0: performance.now(), mode: '', mt: 0, ext: true, jolt: 0, paper: { m: '' }, shoutK: 0 };
      var root = el('div', 'co-cine'), stack = el('div', 'co-stack'), fl = el('div', 'co-flash');
      root.appendChild(stack); root.appendChild(fl); ui.appendChild(root); els.cine = root;
      var ph = { bust: url(PH.hero), bustF: url(PH.hero2), dunk: url(PH.dunk), shoot: url(PH.shoot), cele: url(PH.cele), size: url(PH.size), drive: url(PH.drive), idle: url(PH.idle), lay: url(PH.lay) };
      var img = function (k, cls) { return '<img class="co-ph ' + (cls || '') + '" src="' + ph[k] + '" alt="">'; };
      var lines = function (n) { var h = ''; for (var i = 0; i < n; i++) h += '<i style="width:' + (62 + (i * 37) % 38) + '%"></i>'; return '<div class="co-lines">' + h + '</div>'; };

      // ---- the things with your face on them
      function cover() {
        return '<div class="co-mag">' +
          '<div class="co-mag-bg"></div>' + img('bust', 'co-mag-ph') +
          '<div class="co-mast">' + MAG + '</div>' +
          '<div class="co-mag-date"><span>FEBRUARY 18</span><span>HIGH SCHOOL HOOPS ISSUE</span><span>$3.99</span></div>' +
          '<div class="co-mag-side"><b>INSIDE</b><p>THE DEATH OF THE MID-RANGE</p><p>12 ARMS TO WATCH THIS SPRING</p></div>' +
          '<div class="co-mag-head"><small>HIGH SCHOOL JUNIOR <u>' + esc(NAME) + '</u> WOULD BE A LOTTERY PICK TOMORROW</small><b>THE<br>CHOSEN<br>ONE</b></div>' +
          '<div class="co-bar"></div></div>';
      }
      function news(paper, head, sub, pic, tone) {
        return '<div class="co-news ' + (tone || '') + '"><div class="co-np-top"><span>VOL. CXII</span><b style="--n:' + paper.length + '">' + esc(paper) + '</b><span>FINAL EDITION</span></div>' +
          '<h3>' + esc(head) + '</h3>' + (sub ? '<h4>' + esc(sub) + '</h4>' : '') +
          '<div class="co-np-body"><div class="co-np-pic">' + img(pic) + '<em>' + esc(name) + ', 16. Photo: staff</em></div>' + lines(9) + '</div>' + lines(4) + '</div>';
      }
      function ad(cls, brand, big2, small, pic) {
        return '<div class="co-ad ' + cls + '"><div class="co-ad-brand">' + brand + '</div>' + img(pic) + '<b>' + big2 + '</b><small>' + small + '</small></div>';
      }
      function mag2(cls, mast, head, pic, kicker) {
        return '<div class="co-mag2 ' + cls + '"><div class="co-m2-mast" style="--n:' + mast.length + '">' + esc(mast) + '</div>' + img(pic) + '<div class="co-m2-head"><small>' + esc(kicker) + '</small><b>' + head + '</b></div></div>';
      }
      function tv(head, sub) {
        return '<div class="co-tv"><div class="co-tv-pic">' + img('drive') + '<i>LIVE</i></div><div class="co-tv-l3"><b>' + esc(head) + '</b><span>' + esc(sub) + '</span></div><div class="co-tv-tick">HARDWOOD TV · PREP GAME OF THE WEEK · NATIONAL BROADCAST · HARDWOOD TV ·</div></div>';
      }
      function pola(pic, cap) { return '<div class="co-pola"><div>' + img(pic) + '</div><em>' + esc(cap) + '</em></div>'; }
      function press(head, body) { return '<div class="co-press"><small>FOR IMMEDIATE RELEASE</small><b>' + esc(head) + '</b><p>' + esc(body) + '</p>' + lines(5) + '<u>APEX ATHLETICS</u></div>'; }
      function ticket(a, b) { return '<div class="co-tix"><small>' + esc(a) + '</small><b>' + esc(b) + '</b><i>SOLD OUT</i></div>'; }
      function head(txt, cls) { return '<div class="co-clip ' + (cls || '') + '"><b>' + esc(txt) + '</b>' + lines(3) + '</div>'; }
      var APEX = '<span class="co-apex">APEX</span>', VOLT = '<span class="co-volt">VOLT</span>';
      // [html, x%, y%, rotation, width in % of the screen's width]; the first is the cover, dead centre
      var IT = [
        [cover(), 50, 47, -2, 80],
        [news('THE DAILY LEDGER', 'HE’S 15. HE’S ALREADY THE FUTURE.', 'Scouts from every team in the league fill a high school gym', 'dunk'), 33, 30, -9, 70],
        [ad('apex', APEX, 'THE ' + esc(last) + ' 1', 'HE HAS NOT PLAYED A PRO MINUTE. THE SHOE IS ALREADY HERE.', 'size'), 68, 62, 7, 60],
        [mag2('gold', 'HOOP NATION', 'KING OF<br>THE CLASS', 'shoot', 'THE #1 PLAYER IN THE COUNTRY IS A SOPHOMORE'), 30, 66, 5, 58],
        [news('CITY TRIBUNE · SPORTS', '11,000 PACK ARENA TO WATCH A HIGH SCHOOL JUNIOR', 'Tickets resold at ten times face value', 'lay', 'warm'), 66, 26, 10, 66],
        [ad('volt', VOLT, 'FUEL THE<br>CHOSEN ONE', 'OFFICIAL SPORTS DRINK OF ' + esc(NAME), 'cele'), 26, 46, -6, 54],
        [tv(NAME + ' · 41 PTS', HOME.name.toUpperCase() + ' · JUNIOR'), 60, 80, -4, 70],
        [press(NAME + ' SIGNS WITH APEX', 'The richest endorsement deal ever offered to a high school athlete.'), 72, 44, 12, 52],
        [pola('bust', 'to my biggest fan!!'), 22, 82, -12, 40],
        [mag2('red', 'THE SCOUT', 'CAN’T<br>MISS', 'drive', 'WE GRADED EVERY PROSPECT SINCE 1990. HE IS FIRST.'), 76, 16, -7, 50],
        [news('NATIONAL POST', 'IS ANY 16-YEAR-OLD WORTH THIS?', '', 'idle'), 28, 14, 6, 60],
        [ticket(HOME.short.toUpperCase() + ' vs LAKESHORE · STATE FINAL', 'THE CHOSEN ONE TOUR'), 50, 92, 3, 62],
        [ad('apex dark', APEX, 'CHOSEN.', 'THE COLLECTION · IN STORES FRIDAY', 'dunk'), 50, 56, -3, 62],
        [head('“BEST PROSPECT IN TWENTY YEARS”'), 22, 34, 14, 50],
        [head('MOM: “HE WAS BORN FOR THIS”', 'warm'), 76, 72, -10, 50],
        [mag2('blue', MAG, 'THE<br>SEQUEL', 'cele', 'ONE YEAR LATER: BIGGER, BETTER, SEVENTEEN'), 34, 54, 9, 56],
        [head('LOTTERY TEAMS ACCUSED OF LOSING ON PURPOSE'), 64, 10, 5, 56],
        [ad('volt', VOLT, 'UNSTOPPABLE', 'NEW FLAVOR · “CHOSEN CITRUS”', 'shoot'), 80, 54, 8, 44],
        [tv('DECISION DAY', 'WILL HE SKIP COLLEGE?'), 34, 90, 6, 62],
        [news('THE DAILY LEDGER', 'A CITY WAITS ON A TEENAGER', 'Billboard goes up downtown', 'size', 'warm'), 62, 40, -12, 64],
        [pola('cele', 'CPH #' + esc(c.number)), 82, 88, 10, 36],
        [head('HIS JERSEY OUTSELLS THE PROS'), 30, 4, -4, 52],
        [mag2('gold', 'HOOP NATION', 'HEIR TO<br>THE THRONE', 'lay', 'COLLECTOR’S ISSUE'), 16, 60, -14, 46],
        [press('APEX: “A GENERATIONAL PARTNERSHIP”', 'Terms were not disclosed. They did not need to be.'), 50, 24, -8, 54],
        [head('PRESSURE? “WHAT PRESSURE?”', 'warm'), 76, 96, -6, 50],
        [ad('apex', APEX, 'WITNESS<br>THE RISE', 'SEASON TICKETS ON SALE THE DAY HE IS DRAFTED', 'drive'), 22, 96, 9, 52],
        [mag2('red', 'THE SCOUT', 'NO. 1', 'bust', 'THE SUREST THING IN SPORTS'), 84, 34, -5, 44],
        [news('NATIONAL POST', 'EVERYBODY WANTS A PIECE OF ' + NAME, '', 'dunk'), 50, 70, 4, 72],
        [head('“DON’T LET US DOWN, KID”'), 40, 40, -9, 58],
        [mag2('blue', MAG, 'CHOSEN', 'bustF', 'THE WEIGHT OF A NATION ON A TEENAGER'), 58, 52, 6, 66]
      ];
      function unitOf(e) { e.style.setProperty('--u', (app.clientWidth * (+e.dataset.w || 50) / 10000).toFixed(3) + 'px'); }   // 1u = a hundredth of the item's width
      function drop(i) {
        var d = IT[i]; if (!d || !O.on) return;
        var e = el('div', 'co-item' + (i ? '' : ' first'), d[0]);
        e.style.left = d[1] + '%'; e.style.top = d[2] + '%'; e.style.width = d[4] + '%'; e.style.setProperty('--r', d[3] + 'deg'); e.style.zIndex = String(2 + i); e.dataset.w = String(d[4]); unitOf(e);
        stack.appendChild(e);
        if (i) { fx.slap(clamp(0.5 + i * 0.03, 0.5, 1.2)); if (i % 2) fx.shutter(0.8); }
        if (i > 4) { fl.classList.remove('pop'); void fl.offsetWidth; fl.style.setProperty('--fa', String(clamp(0.08 + i * 0.014, 0, 0.5))); fl.classList.add('pop'); }
        if (i > 7) { stack.classList.remove('jolt'); void stack.offsetWidth; stack.classList.add('jolt'); }
      }
      // the pile: one cover, held; then everything else, each gap shorter than the last
      function montage() {
        var id = runId, ok = function () { return O.on && alive() && id === runId; };
        O.mode = 'stack';
        drop(0);
        return wait(dbg.quick ? 400 : 3900).then(function () {
          if (!ok()) return;
          stack.classList.add('grow'); fx.riser(7.2);
          return new Promise(function (res) {
            var i = 1, gap = 1150;
            var next = function () {
              if (!ok()) { res(); return; }
              drop(i++);
              if (i >= IT.length) { later(dbg.quick ? 100 : 620, res); return; }
              gap = Math.max(85, gap * 0.835); later(dbg.quick ? 20 : gap, next);
            };
            later(300, next);
          });
        });
      }

      // ---- the car: a real one, built under the arena floor (scene.js, v20). This is who directs it.
      var CC = null, A = { kid: null, mom: null }, cam = null, shouts = el('div', 'co-shouts'), lastT = performance.now(), lastShut = 0, shoutT = 0.5, shoutN = 0;
      root.appendChild(shouts);
      // shots, in the car's own metres: what the lens looks at, from how far, how far above it, and round by how much
      var SHOT = {
        far: { x: -0.5, y: 1.1, z: 0.44, d: 2.9, h: 0.34, yaw: 0.5 },                      // the car and the men round it
        win: { x: -0.8, y: 1.12, z: 0.44, d: 1.42, h: 0.06, yaw: 0.2 },                    // the back window, from the kerb
        win2: { x: -0.84, y: 1.15, z: 0.44, d: 1.22, h: 0.05, yaw: 0.14 },
        two: { x: -1.12, y: 1.1, z: 0, d: 1.72, h: 0.12, yaw: Math.PI / 2 },             // the back seat, from between the front ones
        mom: { x: -1.12, y: 1.22, z: -0.44, d: 0.98, h: 0.04, yaw: Math.PI / 2 - 0.12 },  // her face
        end: { x: -1.12, y: 1.14, z: 0.02, d: 1.58, h: 0.08, yaw: Math.PI / 2 + 0.03 },
        out: { x: -1.6, y: 1.36, z: 0, d: 1.55, h: 0.0, yaw: Math.PI / 2 }                 // past them, to the back window and the bulbs
      };
      function shot(name, secs, cut) { var b = SHOT[name], a = cut || !cam ? b : cam.now; cam = { a: a, b: b, t: 0, T: secs || 0, now: a, snap: !!cut || !cam }; }
      // an animation: frames in a loop; { talk } only moves while a line is being typed; { seq: [[frame, secs]...] } plays once
      function anim(who, pose, o) { A[who] = Object.assign({ pose: pose, fps: 5, t: 0, frames: [0] }, o || {}); }
      function figTick(who, dt) {
        var a = A[who], f = CC[who], i, k, acc = 0; if (!a) return;
        a.t += dt;
        if (a.seq) { i = a.seq.length - 1; for (k = 0; k < a.seq.length; k++) { acc += a.seq[k][1]; if (a.t < acc) { i = k; break; } } f.set(a.pose, a.seq[i][0]); if (a.then && a.t >= acc && i === a.seq.length - 1 && a.seq[i][1] < 8) { var nx = a.then; a.then = null; nx(); } return; }
        if (a.talk && !typing()) { f.set(a.pose, a.rest || 0); return; }
        f.set(a.pose, a.frames[Math.floor(a.t * a.fps) % a.frames.length]);
      }
      var first = NAME.split(' ')[0], SH = [first + '!', 'OVER HERE!', 'ONE PICTURE!', 'CHOSEN ONE!', first + '! ' + first + '!', 'LOOK UP, KID!', 'THIS WAY!', 'WHO YOU SIGNING WITH?', 'SMILE!', 'ROLL THE WINDOW DOWN!'];
      function shout() {
        var b = el('b', '', esc(SH[(shoutN++) % SH.length])), top = shoutN % 3 === 0;
        b.style.left = (4 + Math.random() * 58) + '%'; b.style.top = (top ? 5 + Math.random() * 9 : 77 + Math.random() * 14) + '%'; b.style.setProperty('--r', (Math.random() * 10 - 5).toFixed(1) + 'deg');
        shouts.appendChild(b); later(1500, function () { b.remove(); });
      }
      function flashPop(a) { fl.classList.remove('pop'); void fl.offsetWidth; fl.style.setProperty('--fa', String(a)); fl.classList.add('pop'); }
      function frame(now) {
        if (!O.on) return;
        var dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; O.mt += dt;
        if (O.mode === 'car' && CC) {
          try {
            if (cam) {
              cam.t += dt; var u = cam.T > 0.01 ? ease(cam.t / cam.T) : 1, L = {}; ['x', 'y', 'z', 'd', 'h', 'yaw'].forEach(function (k) { L[k] = lerp(cam.a[k], cam.b[k], u); }); cam.now = L;
              Sc.cine({ x: CC.O[0] + L.x + Math.sin(O.mt * 0.7) * 0.012, y: CC.O[1] + L.y + Math.sin(O.mt * 0.93) * 0.006, z: CC.O[2] + L.z, d: L.d, h: L.h, yaw: L.yaw, k: 16, snap: cam.snap }); cam.snap = false;
            }
            figTick('kid', dt); figTick('mom', dt);
            O.jolt = Math.max(0, O.jolt - dt * 2.4);
            var kid = CC.kid, pp = CC.paper, P = O.paper;
            kid.dx = O.ext ? O.jolt * 0.1 : 0; kid.dy = (O.ext ? -O.jolt * 0.03 : -O.jolt * 0.06) + Math.sin(O.mt * 1.7) * 0.004;
            if (P.m === 'read') { pp.vis = true; pp.x = kid.x + 0.37; pp.y = 0.96 + Math.sin(O.mt * 1.7) * 0.004; pp.z = kid.z + 0.03; pp.rot = -0.1; }
            else if (P.m === 'fly') { P.t += dt; P.vy -= 5.5 * dt; pp.x += P.vx * dt; pp.y += P.vy * dt; pp.rot += 9 * dt; pp.vis = true; }
            else if (P.m === 'seat') { pp.vis = true; pp.x = -0.98; pp.y = 0.72; pp.z = 0.8; pp.rot = -0.35; }
            else pp.vis = false;
            if (O.shoutK > 0) { shoutT -= dt * O.shoutK; if (shoutT <= 0) { shoutT = 0.3 + Math.random() * 0.5; shout(); } }
          } catch (e) { if (!O.err) { O.err = true; console.warn('chosen flashback car', e); } }
        }
        O.raf = requestAnimationFrame(frame);
      }
      O.raf = requestAnimationFrame(frame);
      // the pile lets go: every page goes its own way, and what was under them all the time is the street
      function scatter() {
        root.classList.add('car');
        Array.prototype.forEach.call(stack.children, function (e, i) {
          var ang = Math.random() * Math.PI * 2, far = 95 + Math.random() * 50, r0 = e.style.getPropertyValue('--r') || '0deg';
          e.style.animation = 'none'; e.style.transform = 'translate(-50%, -50%) rotate(' + r0 + ')'; void e.offsetWidth;
          e.style.transition = 'transform ' + (1.1 + Math.random() * 0.8).toFixed(2) + 's cubic-bezier(.55, 0, .85, .45) ' + (i * 0.016).toFixed(3) + 's, opacity .6s ease-in ' + (0.8 + i * 0.016).toFixed(2) + 's, filter 1s';
          e.style.transform = 'translate(calc(-50% + ' + (Math.cos(ang) * far).toFixed(0) + 'vw), calc(-50% + ' + (Math.sin(ang) * far).toFixed(0) + 'vh)) rotate(' + (Math.random() * 260 - 130).toFixed(0) + 'deg) scale(1.5)';
          e.style.opacity = '0'; e.style.filter = 'brightness(.55)';
        });
        later(3000, function () { stack.innerHTML = ''; });
      }
      function echo() {                  // "proud": the word comes back, bigger and fainter each time
        var w = el('div', 'co-echo'); ui.appendChild(w); els.echo = w;
        [0, 1, 2, 3, 4, 5].forEach(function (k) { later(k * 620, function () { var b = el('b', 'e' + k, 'proud'); b.style.setProperty('--k', String(k)); w.appendChild(b); try { Snd.voice(true, 268 * Math.pow(0.94, k), 0.02); } catch (e) {} }); });
        later(7200, function () { w.remove(); });
      }
      function bump(k) { Sc.fx({ shake: k || 0.3 }); fx.slap(0.7); }
      // the back seat, start to finish
      function car() {
        var id = runId, ok = function () { return O.on && alive() && id === runId; };
        CC = Sc.car && Sc.car();
        if (!CC) { root.classList.add('car'); return Promise.resolve(); }
        var kid = CC.kid, mom = CC.mom;
        O.mode = 'car'; O.mt = 0; O.ext = true; O.jolt = 0; O.paper = { m: 'read' }; O.shoutK = 1; fx.hum(true);
        CC.show('ext'); CC.amb = 0.1; CC.rimBase = 0.42; CC.rate = { near: 2.6, far: 1.8, rear: 1.3 };
        CC.onPop = function (grp) { var n = performance.now(); if (n - lastShut > 110) { lastShut = n; fx.shutter(grp === 'near' ? 0.9 : 0.45); } };
        kid.x = -1.02; kid.vis = true; mom.x = -1.5; mom.dy = 0.32; mom.vis = false;
        anim('kid', 'co_read@s'); anim('mom', 'mom_sit@s');
        shot('far', 0, true); shot('win', dbg.quick ? 0.4 : 5.4);
        scatter();
        return wait(dbg.quick ? 600 : 5600).then(function () {
          if (!ok()) return;
          CC.rate = { near: 1.3, far: 1.0, rear: 0.7 }; O.shoutK = 0.4; shot('win2', 10);
          return say(['What if I just wanna be a ', { b: 'normal kid' }, '…'], { who: WHO_ME, hold: true });
        }).then(function () {
          if (!ok()) return;
          CC.rate = { near: 0.45, far: 0.4, rear: 0.3 }; O.shoutK = 0.12;
          return wait(dbg.quick ? 300 : 2600);                   // it is left to sit
        }).then(function () {
          if (!ok()) return;
          hush(); O.shoutK = 0; mom.vis = true;                  // a hand, out of the dark beside him
          anim('mom', 'mom_smack@s', { seq: [[0, 0.14], [1, 9]] });
          return wait(140);
        }).then(function () {
          if (!ok()) return;
          CC.pop('near'); CC.pop('far');                         // and one bulb catches all of it
          CC.burst.fire(kid.x - 0.25, 1.5, kid.z - 0.2);
          anim('kid', 'co_ow@s', { seq: [[0, 0.24], [1, 9]] }); O.jolt = 1;
          O.paper = { m: 'fly', t: 0, vx: 0.9, vy: 1.7 };
          Sc.fx({ shake: 0.55 }); fx.smack(); flashPop(0.22);
          return wait(dbg.quick ? 300 : 620);
        }).then(function () {
          if (!ok()) return;
          // inside: she was there the whole time
          O.ext = false; O.jolt = 0.8; O.paper = { m: 'seat' };
          CC.show('int'); CC.amb = 0.86; CC.rimBase = 0; CC.rate = { near: 0.9, far: 0.9, rear: 1.2 };
          mom.x = -1.12; mom.dy = 0; kid.x = -1.12; kid.dx = 0;
          anim('kid', 'co_ow', { seq: [[0, 0.3], [1, 0.55]], then: function () { anim('kid', 'co_rub', { frames: [0, 1], fps: 3.2 }); } });
          anim('mom', 'mom_smack', { seq: [[2, 0.55]], then: function () { anim('mom', 'mom_sit', { frames: [0, 1], fps: 1.3 }); } });
          shot('two', 0, true); flashPop(0.5); fx.slap(1);
          return wait(dbg.quick ? 300 : 1250);
        }).then(function () {
          if (!ok()) return;
          anim('mom', 'mom_wag', { talk: true, rest: 1, frames: [0, 1, 2, 3], fps: 7 });
          return say(['Normal kid? ', { p: 260 }, { fx: function () { bump(0.34); } }, { b: 'The hell you will!' }], { who: WHO_MOM });
        }).then(function () {
          if (!ok()) return;
          anim('kid', 'co_sulk', { frames: [0, 1], fps: 1.1 });
          anim('mom', 'mom_talk', { talk: true, rest: 0, frames: [0, 1, 2, 3], fps: 6 });
          return say(['When I gave birth to you, you know where we lived? ', { p: 420 }, { fx: function () { anim('mom', 'mom_box', { talk: true, rest: 1, frames: [0, 1], fps: 5 }); bump(0.3); } }, { b: 'A shoe box!' }], { who: WHO_MOM });
        }).then(function () {
          if (!ok()) return;
          shot('mom', 3.4);                                      // in on her, and the street goes quiet
          CC.rate = { near: 0.35, far: 0.3, rear: 0.5 };
          anim('kid', 'co_hear', { frames: [0, 1], fps: 1.1 });
          anim('mom', 'mom_heart', { talk: true, rest: 0, frames: [0, 1, 2, 3], fps: 5 });
          return say(['This mama ', { b: 'sacrificed everything' }, ' for you.'], { who: WHO_MOM });
        }).then(function () {
          if (!ok()) return;
          anim('mom', 'mom_heart', { frames: [0, 2], fps: 1.2 });
          return wait(dbg.quick ? 200 : 1100);
        }).then(function () {
          if (!ok()) return;
          shot('end', 2.8);                                      // back out to the two of them: the hand that hit him, on his shoulder
          anim('mom', 'mom_soft', { talk: true, rest: 0, frames: [0, 1], fps: 5 });
          return say(['And you’re gonna make me ', { p: 380 }, { fx: function () { echo(); } }, { g: 'proud.' }], { who: WHO_MOM, hold: true, cls: 'co-proud' });
        }).then(function () {
          if (!ok()) return;
          anim('mom', 'mom_soft', { frames: [0, 2], fps: 1.2 });
          anim('kid', 'co_nod', { seq: [[0, 0.5], [1, 0.55], [0, 9]] });
          CC.rate = { near: 1.2, far: 1.2, rear: 2.6 }; shot('out', 4.5);
          return wait(dbg.quick ? 300 : 1700);
        });
      }
      O.montage = montage; O.car = car; O.size = function () { Array.prototype.forEach.call(stack.children, unitOf); };
      O.stop = function () { if (!O.on) return; O.on = false; cancelAnimationFrame(O.raf); fx.hum(false); if (CC) { CC.onPop = null; CC.rate = { near: 0, far: 0, rear: 0 }; } };
      O.fade = function (ms) {           // the car dissolves into the gym: its last picture is laid over the floor and let go
        var still = O.mode === 'car' && Sc.grab ? Sc.grab() : null;
        if (still) { still.className = 'co-still'; app.appendChild(still); els.still = still; void still.offsetWidth; still.style.transition = 'opacity ' + ms + 'ms cubic-bezier(.4, 0, .6, 1), transform ' + (ms + 400) + 'ms ease-in'; still.classList.add('out'); later(ms + 120, function () { still.remove(); }); }
        O.stop();
        root.style.transition = 'opacity ' + Math.round(ms * 0.5) + 'ms'; root.classList.add('out');
        later(ms + 80, function () { root.remove(); });
      };
      O.set = function (mode) { O.mode = mode; O.mt = 0; };
      O.o = O; O.root = root; O.drop = drop; O.n = IT.length;
      return O;
    }

    // ================================================================================================================
    // PART TWO: the state final
    // ================================================================================================================
    var hooks = {
      period: '4TH', circle: false,
      prep: function (m) { M = m; stage(m); },
      tick: function (rdt) { tick(rdt); },
      event: function (t, o) { onEvent(t, o); },
      shoot: function () { return st.step === 'finish'; },
      // the finger, on its way to the engine. Each lesson lets through the gesture it is teaching and holds the rest.
      pad: function (kind, x, y) {
        var r = hyp(x, y), sp = st.step, s1 = st.s1;
        if (sp === 'drive1') { if (r > 0.93 && Math.abs(x) < 0.8 * r) { x *= 0.93 / r; y *= 0.93 / r; } return [x, y]; }           // out of the side only
        if (sp === 'run1' || (sp === 'cross' && st.tStep < 0.45)) { if (x * s1 < 0.3) x = 0.3 * s1; return [x, y]; }                 // a thumb already on its way back waits for the lesson
        if (sp === 'cross') { if (x * s1 > -0.1 && r > 0.93) { x *= 0.93 / r; y *= 0.93 / r; } return [x, y]; }
        if (sp === 'run2') return [x, y];
        if (sp === 'snatch') { if (r > 0.84) { x *= 0.84 / r; y *= 0.84 / r; } return [x, y]; }                                     // wherever it is, the flick down reads
        if (sp === 'drive2') { if (r > 0.93 && y < -0.55 * r) { x *= 0.93 / r; y *= 0.93 / r; } return [x, y]; }                    // (straight back out is the step-back: not now)
        if (sp === 'run3' || sp === 'finish') return [x, y];
        return null;
      }
    };

    // ---- where the memory starts: 8.6 seconds left in the state final, down one, four out, and it is yours
    var SPOT = [[7.4, 6.5], [7.4, -6.5], [12.7, 6.7], [12.7, -6.7]];
    function stage(m) {
      var T = m.teams[0], D = m.teams[1];
      me = m.me; def = m._defOf(me);
      big = D.p.filter(function (p) { return p.pos === 'C' && p !== def; })[0] || D.p.filter(function (p) { return p !== def; })[0];
      m.quarter = 4; m.clock = st.clk; m.score = [61, 62]; m.fouls = [2, 2];
      m.phase = 'live'; m.pt = 0; m.poss = 0;
      m._newPoss(0, 'advance');
      var off = m.off; off.stage = 'action'; off.t = 0; off.iso = true; off.signaled = true; off.call = 'iso'; off.callName = 'Isolation'; off.target = me; off.engine = me; off.screen = null; off.cutter = null; off.bring = null;
      m.clockOn = false; m.shotOn = false; m.shot = 24;
      me.x = 4.6; me.z = 0; me.home = [me.x, me.z];
      var k = 0;
      T.p.forEach(function (p) { if (p === me) return; var sp = SPOT[k++ % 4]; p.x = sp[0]; p.z = sp[1]; p.home = [p.x, p.z]; });
      T.p.forEach(function (p) { p.vx = p.vz = 0; p.tx = p.x; p.tz = p.z; p.fx = 1; p.fz = 0; p.act = null; p.def = false; p.drive = null; });
      D.p.forEach(function (d) {
        var a = m._manOf(d), dx = HX - a.x, dz = -a.z, L = hyp(dx, dz) || 1, gap = a === me ? 1.75 : Math.min(1.5, L * 0.45);
        d.x = a.x + dx / L * gap; d.z = a.z + dz / L * gap; d.vx = d.vz = 0; d.tx = d.x; d.tz = d.z; d.fx = -1; d.fz = 0; d.act = null; d.def = true; d.home = [d.x, d.z];
      });
      m.ball.holder = me; m.ball.st = 'held'; m.ball.last = me; me.hold = 1; me.dribT = 1; me.hand = 1;
      me.top = Math.max(me.top, 7.8); me.accel = Math.max(me.accel, 7.6);
      def.top = 8.4; def.accel = 10.5;
      direct(m);
    }

    // ---- direct the match. Only this one object is touched.
    var hdlStop0 = null, ftLands0 = null;
    function direct(m) {
      var nop = function () {};
      ['_handler', '_deadPlay', '_steal', '_gamble', '_userSteal', '_foul', '_offFoul', '_violation', '_offBall', '_hdlFake'].forEach(function (k) { m[k] = nop; });
      // the dribble circle is read in real seconds, however slowly the gym is moving while a lesson is up
      if (m.padI) { var I = m.padI, tick0 = I.tick; I.tick = function (dt) { return tick0.call(I, dt / clamp(K.spd, 0.02, 1)); }; }
      // a drive in a lesson is the script's to end, not the edge of the circle's
      hdlStop0 = m._hdlStop;
      m._hdlStop = function (H) { if (H === me && st.lock) return; return hdlStop0.call(m, H); };
      // the thumb leaving the circle: the real commit. This is where the script learns you went, and which way.
      var hdlCommit = m._hdlCommit;
      m._hdlCommit = function (T, H, d, e) {
        var r = hdlCommit.call(m, T, H, d, e);
        if (H !== me || st.own) return r;
        if (H.act && H.act.type === 'stepb') H.act = null;
        if (!H.drive) return r;
        if (st.step === 'drive1') driven1(H.drive.dir);
        else if (st.step === 'drive2') driven2(H.drive.dir);
        else if (st.step === 'cross' && H.drive.dir[1] * st.s1 < -0.2) crossed();          // straight out of the other side: he has still gone the other way
        return r;
      };
      // the moves the circle reads: the change of hands in lesson 2, the snatch back in lesson 3
      var hdlMove = m._hdlMove;
      m._hdlMove = function (H, d, e, B) {
        var mv = HR.Dribble && HR.Dribble.MOVES[e.id], isCross = H === me && st.step === 'cross' && st.tStep >= 0.45 && mv && mv.on === 'cross' && crossSide(e, B);
        if (isCross && e.soft) { e.soft = false; e.q = Math.max(e.q || 0, 0.85); }           // a slow one counts here too, and gets the full move
        var r = hdlMove.call(m, H, d, e, B);
        if (isCross) crossed();
        else if (H === me && e && e.id === 'pull' && (st.step === 'snatch' || (st.step === 'run2' && st.tStep > 0.25 && hyp(def.x - me.x, def.z - me.z) < 1.9))) snatched();
        return r;
      };
      // your drives in the lessons are aimed for you (you choose the side and the moment; the line is the play's)
      var userDrive = m._userDrive;
      m._userDrive = function (T, D, H, dt) {
        var dr = H.drive;
        if (H !== me || !dr || !st.aim) return userDrive.call(m, T, D, H, dt);
        dr.t += dt; dr.held = true; dr.steer = null;
        var a = st.aim, dir = unit(a.x - H.x, a.z - H.z), dh = hyp(HX - H.x, H.z);
        if (hyp(a.x - H.x, a.z - H.z) < 0.5 && a.next) { st.aim = a.next; }
        dr.dir = dir;
        var hold = st.step === 'finish' && dh < 3.0;                                           // (never as far as the layup by himself)
        if (hold) { H.tx = H.x; H.tz = H.z; H.gait = 'run'; } else { H.tx = clamp(H.x + dir[0] * 3, -13.6, 13.6); H.tz = clamp(H.z + dir[1] * 3, -7.1, 7.1); H.gait = 'sprint'; }
      };
      // everybody else stays home (the lane you open stays open); your man does what your thumb made him do
      var defense = m._defense;
      m._defense = function (D, O, dt) {
        defense.call(m, D, O, dt);
        if (st.cine) return;
        D.p.forEach(function (d) { if (d === def) return; d.act = null; d.bite = null; d.tx = d.home[0]; d.tz = d.home[1]; d.gait = 'slide'; });
        O.p.forEach(function (p) { if (p === me) return; p.tx = p.home[0]; p.tz = p.home[1]; p.gait = 'walk'; p.lookAt = { x: me.x, z: me.z }; });
        defender(dt);
      };
      // the pictures only this memory has
      var anim = m._anim;
      m._anim = function (p, dt) {
        var C = p.co;
        if (C) { p.pose = C.pose; p.frame = C.frame || 0; p.pdir = C.pdir || null; p.hand = 0; if (C.face) { p.fx = C.face[0]; p.fz = C.face[1]; } return; }
        var r = anim.call(m, p, dt);
        if (p === me) {
          var ct = m.time - st.crossT;
          if (ct >= 0 && ct < 0.26 && me.drive) { p.pose = 'cross'; p.frame = Math.min(3, Math.floor(ct / 0.065)); p.pdir = [me.drive.dir[0], me.drive.dir[1]]; }     // the existing crossover, on the run
          else if ((st.step === 'run1' || st.step === 'cross' || st.step === 'run2' || st.step === 'snatch') && p.pose === 'drivef') { p.pose = 'drive'; p.pdir = [p.vx, p.vz]; p.frame = Math.floor(p.phase * 6) % 6; }
        }
        if (p === def && st.dm === 'close' && p.pose !== 'stumble') { p.pose = 'sprint'; p.frame = Math.floor(p.phase * 8) % 8; }
        return r;
      };
      // "Finish at the rim!" is a finish, wherever exactly the button caught you
      var shoot = m._shoot;
      m._shoot = function (p, e, kind) { if (p === me && st.step === 'finish') kind = 'layup'; return shoot.call(m, p, e, kind); };
      // the free throws are the game's own: the same meter, the same motion, the same two shots. The one thing this
      // memory settles is the dice: in the gold it goes in, out of the gold it does not (an ending should not be luck).
      var ftRelease = m._ftRelease;
      m._ftRelease = function (p) {
        var A = p.act, tm = A ? A.timing : null, r = ftRelease.call(m, p), S = m.ball.shot;
        if (p === me && S && S.ft) { S.make = tm != null && tm >= 0.7; st.ftT.push(tm); }
        return r;
      };
      // (where the bar was when you let go: only so a miss can say which side of the gold it was)
      var relFT = m.releaseFT;
      m.releaseFT = function (timing) { var mt = g && g.meter; st.ftPos.push(mt && mt.kind === 'ft' ? mt.pos : null); return relFT.call(m, timing); };
      ftLands0 = m._ftLands;
      m._ftLands = function () {
        var b = m.ball, S = b.shot, p = S.by, make = !!S.make;
        if (p !== me) return ftLands0.call(m);
        st.fts.push(make);
        if (!S.last) { var r = ftLands0.call(m); ftDone(1, make); return r; }
        // the second one: scored the way the game scores it, and then the memory has what it came for (no inbound, no rebound)
        b.shot = null; b.st = 'dead'; b.holder = null;
        if (make) { m.score[0]++; p.line.pts++; p.line.ftm++; m._ev('score', { team: 0, pts: 1, who: p.name, kind: 'ft', me: true }); b.x = HX - 0.05; b.y = RIM - 0.35; b.z = 0; b.vx = -0.35; b.vz = 0.12; b.vy = -1; }
        else { m._ev('ftmiss', { team: 0, me: true }); m._ev('miss', { team: 0 }); b.x = HX - 0.3; b.y = RIM + 0.1; b.z = 0; b.vx = -1.9; b.vz = 0.8; b.vy = 1.7; }
        ftDone(2, make);
      };
      // one frame of the match: afterwards, hold the picture still while a lesson waits, and run the cutscene's bodies
      var tick0m = m.tick;
      m.tick = function (dt) {
        tick0m.call(m, dt);
        if (st.frz) st.frz.forEach(function (q) { q[0].x = q[1]; q[0].z = q[2]; });
        if (st.cine && st.cine.put) st.cine.put();
      };
    }
    function crossSide(e, B) {           // did the ball go to the other side from the one you drove to?
      var w = B.rz * e.dir[0] + B.fz * e.dir[1];
      return Math.abs(w) > 0.15 ? w * st.s1 < 0 : e.side * st.s1 < 0;
    }
    function freeze() { st.frz = M.all.map(function (p) { return [p, p.x, p.z]; }); }
    function ownDrive(aim) {             // the same committed drive a thumb leaving the circle starts, pointed where the play goes
      st.aim = aim;
      var dir = unit(aim.x - me.x, aim.z - me.z), B = (me.hd && me.hd.B) || M._basis(), T = M.teams[0];
      st.own = true;
      try { M._hdlCommit(T, me, def, { dir: [dir[0] * B.rx + dir[1] * B.rz, Math.max(-0.5, dir[0] * B.fx + dir[1] * B.fz)] }); } finally { st.own = false; }
      if (me.act && me.act.type === 'stepb') me.act = null;
      if (!me.drive) me.drive = { t: 0, user: true, dir: dir, held: true, steer: null };
      me.drive.dir = dir; me.burst = 0.34;
    }

    // ---- your man, every tick of the match (st.dm = what he is doing about you)
    function defender(dt) {
      var d = def, dm = st.dm, dir = me.drive ? me.drive.dir : unit(HX - me.x, -me.z);
      if (dm === 'guard') return;
      st.dmT += dt;
      d.act = null; d.bite = null; d.guardBall = true; d.lookAt = { x: me.x, z: me.z }; d.faceLook = true;
      if (dm === 'shade') {              // he goes with the drive: into its path, but he does not sell out for it
        d.tx = me.x + dir[0] * 1.3 + (HX - me.x > 0 ? 0.35 : 0); d.tz = me.z + dir[1] * 1.3; d.gait = 'sprint';
      } else if (dm === 'stumble') {     // his weight was going the other way
        d.tx = d.x + d.vx * 0.2; d.tz = d.z + d.vz * 0.2;
        if (d.stun <= 0) { st.dm = 'hip'; st.dmT = 0; d.top = 10.8; d.accel = 17; d.burst = 0.5; }
      } else if (dm === 'hip') {         // back in it: not in front any more, but right there on your hip
        var n = [-dir[1], dir[0]], sgn = (d.x - me.x) * n[0] + (d.z - me.z) * n[1] >= 0 ? 1 : -1;
        d.tx = me.x + me.vx * 0.14 + n[0] * sgn * 0.8 - dir[0] * 0.12; d.tz = me.z + me.vz * 0.14 + n[1] * sgn * 0.8 - dir[1] * 0.12; d.gait = 'sprint';
        if (hyp(d.x - me.x, d.z - me.z) < 1.05) d.top = Math.max(me.top + 0.6, hyp(me.vx, me.vz) + 0.8);       // caught up: stride for stride from here
      } else if (dm === 'over') {        // you stopped; he did not
        d.tx = st.ovr.x; d.tz = st.ovr.z; d.gait = 'sprint'; d.lookAt = null;
        if (hyp(d.x - st.ovr.x, d.z - st.ovr.z) < 0.55 || st.dmT > 0.62) { st.dm = 'turn'; st.dmT = 0; }
      } else if (dm === 'turn') {        // he finds you again, and sees how much room you have
        d.tx = d.x; d.tz = d.z; d.gait = 'walk';
        if (st.dmT > 0.3) { st.dm = 'close'; st.dmT = 0; d.burst = 0.4; }
      } else if (dm === 'close') {       // straight back out at you, as fast as he can come
        var u = unit(d.x - me.x, d.z - me.z); d.tx = me.x + u[0] * 0.5; d.tz = me.z + u[1] * 0.5; d.gait = 'sprint';
      } else if (dm === 'fly') {         // and you are gone the other way: his own feet take him past
        d.tx = st.fly.x; d.tz = st.fly.z; d.gait = 'sprint'; d.lookAt = null;
        if (hyp(d.x - st.fly.x, d.z - st.fly.z) < 0.7 || st.dmT > 0.5) { st.dm = 'trail'; st.dmT = 0; d.stun = 0.55; d.top = 6.2; }
      } else if (dm === 'trail') { d.tx = me.x - dir[0] * 2.4; d.tz = me.z - dir[1] * 2.4; d.gait = 'run'; }
    }

    // ---- what your thumb did to the play
    function driven1(dir) {              // lesson 1: out of the circle, left or right
      st.s1 = dir[1] >= 0 ? 1 : -1; st.lock = true;
      slowmo(false); tip(null, true); K.ghost(null);
      st.aim = { x: 7.3, z: st.s1 * 3.5 };
      st.dm = 'shade'; st.dmT = 0; def.vx += dir[0] * 1.5; def.vz += dir[1] * 1.5; def.burst = 0.3;
      try { Snd.play('coin'); } catch (e) {}
      Sc.crowd({ burst: 0.3 });
      go('run1');
    }
    function crossed() {                 // lesson 2: the ball changes hands and you go the other way; he does not go down
      if (st.step !== 'cross') return;
      go('run2');
      slowmo(false); tip(null, true); K.ghost(null);
      st.crossT = M.time; me.hand = -st.s1; if (M.padI) M.padI.side = -st.s1;
      // (a line across the lane, not a spot in it; and a change of direction costs you a step: that is what lets him back in)
      if (st.top0 == null) st.top0 = me.top;
      me.top = 5.3;
      ownDrive({ x: me.x + 4.7, z: me.z - st.s1 * 4.4 });
      me.vx *= 0.3; me.vz *= -0.15;
      st.dm = 'stumble'; st.dmT = 0; def.stun = 0.27;
      Sc.crowd({ burst: 0.8, hype: 1 }); Sc.fx({ shake: 0.26, flash: 0.6 });
      crowd.set(1, 0, 0.15, 0.3); crowd.swell(0.7, 2.2);
      try { Snd.play('perfect'); } catch (e) {}
    }
    function snatched() {                // lesson 3: the real snatch back: you stop and come back out, he keeps going
      if (st.step !== 'snatch' && st.step !== 'run2') return;
      var dir = me.drive ? me.drive.dir : unit(me.vx, me.vz), hd = me.hd, f = unit(HX - me.x, -me.z);
      go('sep');
      slowmo(false); tip(null, true); K.ghost(null);
      st.lock = false; st.aim = null; hdlStop0.call(M, me); me.drive = null;
      var back = unit(-dir[0] * 0.7 - f[0] * 0.6, -dir[1] * 0.7 - f[1] * 0.6);
      if (hd) { hd.ax = me.x; hd.az = me.z; hd.jx = back[0] * 1.3; hd.jz = back[1] * 1.3; hd.snap = 1; }
      me.vx = back[0] * 3.0; me.vz = back[1] * 3.0; me.burst = 0.25;
      later(380, function () { if (M.padI) M.padI.up(); });
      st.ovr = { x: clamp(def.x + dir[0] * 2.1, 6, 11.9), z: clamp(def.z + dir[1] * 2.1, -5, 5) };
      st.dm = 'over'; st.dmT = 0; def.vx = dir[0] * 6.5; def.vz = dir[1] * 6.5; def.top = 8.4; def.accel = 10.5;
      if (st.top0 != null) me.top = st.top0;
      try { Snd.play('coin'); } catch (e) {}
      Sc.crowd({ burst: 0.5 }); Sc.fx({ flash: 0.35 });
    }
    function driven2(dir) {              // lesson 4: he is still closing, and you go
      var B = (me.hd && me.hd.B) || M._basis(), n = unit(-(def.z - me.z), def.x - me.x), sd = dir[0] * n[0] + dir[1] * n[1];
      if (Math.abs(sd) < 0.2) sd = -st.s1 * (n[1] >= 0 ? 1 : -1);
      var sg = sd >= 0 ? 1 : -1, u = unit(def.x - me.x, def.z - me.z);
      void B;
      st.s2 = sg; st.lock = true;
      slowmo(false); tip(null, true); K.ghost(null);
      // round him on the side you chose, then straight at the rim
      st.aim = { x: def.x + n[0] * sg * 1.15, z: def.z + n[1] * sg * 1.15, next: { x: HX - 1.2, z: clamp((def.z + n[1] * sg) * 0.25, -0.9, 0.9) } };
      st.fly = { x: me.x - u[0] * 1.9 - n[0] * sg * 0.4, z: me.z - u[1] * 1.9 - n[1] * sg * 0.4 };
      st.dm = 'fly'; st.dmT = 0; def.vx = -u[0] * 6.2; def.vz = -u[1] * 6.2;
      try { Snd.play('perfect'); } catch (e) {}
      Sc.crowd({ burst: 1, hype: 1 }); Sc.fx({ shake: 0.3, flash: 0.7 });
      crowd.set(1, 0, 0.15, 0); crowd.swell(1, 3);
      go('run3');
    }

    // ---- the script, one frame at a time (real seconds)
    var OPEN = 3.9, OPEN_CAM = [-3, 15, 17], OPEN_AT = [8, 3, -2];
    function tick(rdt) {
      if (!M || st.step === 'end') return;
      st.t += rdt; st.tStep += rdt;
      var ts = st.tStep, sp = st.step, I = M.padI, du = def ? hyp(def.x - me.x, def.z - me.z) : 9;
      if (st.waits && st.waits.length) st.waits = st.waits.filter(function (f) { var d = false; try { d = f(); } catch (e) { d = true; } return !d; });
      if (sp === 'pre') { Sc.setMatchSpeed(0.02); return; }
      crowd.tick();
      // time: slow while a lesson is on the screen (and held still if you take your time), real the moment you have done it
      K.time(rdt, st.cine ? st.cine.spd : K.slow ? (ts > st.frzAt ? 0.02 : 0.14) : 1);
      if (K.slow && ts > st.frzAt && !st.frz) freeze();
      if (K.slow && ts > (st.nudgeT || 6)) { st.nudgeT = ts + 6; K.nudge(); } else if (!K.slow) st.nudgeT = 0;
      // the clock runs while you play and waits while you are being taught
      if (!st.ft && !st.cine) { if (!K.slow && sp !== 'open' && sp !== 'catch') st.clk = Math.max(2.4, st.clk - rdt); M.clock = st.clk; M.clockOn = false; }
      st.shakeT -= rdt;
      if (st.shakeT <= 0 && !st.cine && !st.ending) { st.shakeT = 0.12; Sc.fx({ shake: K.slow ? 0 : st.ft ? 0.34 : 0.26 }); }

      if (sp === 'open') {
        // the camera: from high over the corner, down and round, and it settles behind you at the top of the key
        var b = lensOf(HR.Tutorial.behind(me.x, me.z)), u = ease(ts / (OPEN - 0.4));
        var L = lens(mix3(OPEN_CAM, b.cam, u), mix3(OPEN_AT, b.at, ease(Math.pow(clamp(ts / (OPEN - 0.4), 0, 1), 0.8))));
        L.k = 6; L.snap = ts < 0.06; Sc.cine(L);
        if (!st.capOn && ts > 0.7) { st.capOn = true; K.caption(true); }
        if (ts > OPEN - 0.9) K.caption(false);
        if (ts > OPEN) { Sc.cine(null); K.hud(true); Sc.marker(true); go('catch'); }
        return;
      }
      if (sp === 'catch') {                              // a beat of just having it, with the whole gym on its feet
        if (ts > 0.95) lesson('drive1', 'drive', 'co lg-g-drive');
        return;
      }
      if (sp === 'run1') {                               // he goes with it, at full speed, for half a second
        if (ts > 0.5) { go('cross'); slowmo(true, 0.55); tip('cross'); K.ghost(st.s1 > 0 ? 'co-xl' : 'co-xr'); }
        return;
      }
      if (sp === 'cross') return;                        // waiting for the change of hands (see _hdlMove / _hdlCommit)
      if (sp === 'run2') {                               // he has recovered: on your hip, stride for stride
        if ((st.dm === 'hip' && st.dmT > 0.2 && du < 1.2) || ts > 1.35 || me.x > 9.7) { go('snatch'); slowmo(true, 0.5); tip('snatch'); K.ghost('co lg-g-snatch'); }
        return;
      }
      if (sp === 'snatch') return;                       // waiting for the flick down
      if (sp === 'sep') {                                // he is coming back out at you
        if (st.dm === 'close' && (du < 2.45 || st.dmT > 0.7)) { hooks.circle = true; go('drive2'); slowmo(true, 0.3); tip('again'); K.ghost('co lg-g-drive'); }
        return;
      }
      if (sp === 'drive2') return;                       // waiting for the thumb to leave the circle
      if (sp === 'run3') {                               // past him, into the lane
        if (hyp(HX - me.x, me.z) < 3.55 || ts > 1.6) { go('finish'); slowmo(true, 0.12); tip('finish'); K.shootButton(true); }
        return;
      }
      if (sp === 'finish') return;                       // waiting for the thumb on FINISH (see onEvent: 'meter')
      if (sp === 'foul') { if (st.afterTick) st.afterTick(rdt); else foulTick(rdt); return; }
      if (sp === 'ft') { ftTick(rdt); return; }
      if (st.endTick) st.endTick(rdt);
    }
    function lesson(step, tipKey, ghost) {
      hooks.circle = true; panel(true); slowmo(true, 99); go(step);
      later(320, function () { if (st.step === step) { tip(tipKey); K.ghost(ghost); } });
    }

    function onEvent(type, o) {
      if (type === 'meter' && o && o.kind !== 'ft' && st.step === 'finish') { foulStart(); return; }
      if (type === 'meter' && o && o.kind === 'ft' && st.ft) { ftAsk(); return; }
      if (type === 'move' && o && o.me && o.label) { Sc.fx({ flash: 0.3 }); }
    }

    // ================================================================================================================
    // the finish: a cutscene. He goes up, the big man comes across, the lights go down on everything but the two of them
    // ================================================================================================================
    function foulStart() {
      if (st.step === 'foul') return;
      go('foul');
      var C = st.cine = { t: 0, spd: 0.5, ph: 0, hit: false, put: null };
      slowmo(false); tip(null, true); K.ghost(null); K.shootButton(false);
      hooks.circle = false; panel(false); K.hud(false); Sc.marker(false);
      var pl = ui.querySelector('#gpl'); if (pl) pl.classList.remove('tut-shoot', 'tut-dim');
      st.lock = false; st.aim = null; st.frz = null;
      // the body is the cutscene's from here: the game's own shot never leaves his hand
      me.act = null; me.drive = null; M.off.stage = 'walk'; M.user.holdShot = false;
      if (g && g.sh) { g.sh.down = false; if (g.sh.b) g.sh.b.classList.remove('held'); }
      M.ball.holder = me; M.ball.st = 'held'; M.ball.shot = null;
      var sgn = me.z >= 0 ? 1 : -1;
      C.m0 = [me.x, me.z]; C.m1 = [HX - 2.25, me.z * 0.55]; C.m2 = [HX - 1.05, me.z * 0.2];
      C.b0 = [big.x, big.z]; C.b1 = [HX - 0.55, -sgn * 1.9]; C.b2 = [HX - 0.42, C.m2[1] - sgn * 0.62];
      C.sgn = sgn; C.cam0 = Sc.camState() || HR.Tutorial.behind(me.x, me.z);
      C.me = { x: me.x, z: me.z, y: 0 }; C.big = { x: big.x, z: big.z, y: 0 };
      me.co = { pose: 'drive', frame: 0, pdir: [1, 0], face: [1, 0] }; big.co = { pose: 'run', frame: 0, face: unit(C.b1[0] - big.x, C.b1[1] - big.z) };
      C.put = function () {
        me.x = C.me.x; me.z = C.me.z; me.y = C.me.y; me.vx = me.vz = 0; me.vy = 0; me.tx = me.x; me.tz = me.z;
        big.x = C.big.x; big.z = C.big.z; big.y = C.big.y; big.vx = big.vz = 0; big.vy = 0; big.tx = big.x; big.tz = big.z;
        C.others.forEach(function (q) { var p = q[0]; p.x = q[1]; p.z = q[2]; p.y = 0; p.vx = p.vz = 0; p.vy = 0; p.tx = p.x; p.tz = p.z; });
      };
      // everybody else: out from between the lens and the rim, on the far side of the lane, watching (the cut is under a flash)
      var far = -sgn, i1 = 0, i2 = 0;
      var dS = [[HX - 6.4, far * 3.6], [HX - 4.4, far * 5.5], [HX - 1.5, far * 5.7], [HX - 8.3, far * 0.9]], tS = [[HX - 5.3, far * 6.6], [HX - 9.6, far * 3.3], [HX - 0.3, far * 6.9], [HX - 10.4, -far * 3.6]];
      C.others = [];
      M.all.forEach(function (p) {
        if (p === me || p === big) return;
        var sp = p.team === me.team ? tS[i1++ % 4] : dS[i2++ % 4];
        p.act = null; p.drive = null; p.stun = 0; p.co = { pose: 'idle', frame: 0, face: unit(HX - 1 - sp[0], -sp[1]) };
        C.others.push([p, sp[0], sp[1]]);
      });
      // the lights, the bars, the two pairs of eyes
      els.dim = el('div', 'co-dim'); els.glim = el('div', 'co-glim'); els.bars = el('div', 'co-bars', '<i></i><i></i>');
      [els.glim, els.dim, els.bars].forEach(function (e) { app.appendChild(e); });
      var gl = ''; for (var i = 0; i < 26; i++) gl += '<i style="left:' + ((i * 37 + 11) % 100) + '%;top:' + ((i * 53 + 7) % 58) + '%;animation-delay:' + ((i * 0.13) % 1.7).toFixed(2) + 's;--s:' + (0.6 + (i % 5) * 0.25) + '"></i>';
      els.glim.innerHTML = gl;
      requestAnimationFrame(function () { els.glim.classList.add('on'); els.bars.classList.add('on'); });
      Sc.crowd({ hype: 1, burst: 1, rate: 0.5 }); Sc.fx({ flash: 0.8 });
      crowd.set(1, 0.15, 0.3, 0); crowd.swell(0.9, 3);
    }
    var T_UP = 0.5, T_BIG = 1.55, T_HANG = 2.7, T_HIT = 4.75, T_DOWN = 5.45, T_CUT = 6.7;
    function foulTick(rdt) {
      var C = st.cine, t = (C.t += rdt), sg = C.sgn;
      if (t >= T_HIT && C.hx == null) { C.hx = C.me.x; C.hz = C.me.z; C.hy = C.me.y; C.by = C.big.y; }
      // ---- you
      if (t < T_UP) {                    // two steps and the gather
        var u0 = t / T_UP; C.me.x = lerp(C.m0[0], C.m1[0], u0); C.me.z = lerp(C.m0[1], C.m1[1], u0); C.me.y = 0;
        me.co.pose = 'drive'; me.co.frame = Math.floor(u0 * 5.99) % 6; me.co.pdir = [1, 0]; C.spd = 0.6;
      } else if (t < T_HIT) {            // up, and up, and hanging there
        var u1 = eout((t - T_UP) / (T_HANG - T_UP)), dr = t > T_HANG ? (t - T_HANG) * 0.022 : 0;
        C.me.x = lerp(C.m1[0], C.m2[0], u1) + dr; C.me.z = lerp(C.m1[1], C.m2[1], u1); C.me.y = 1.18 * u1 + Math.sin(t * 2.1) * 0.012;
        me.co.pose = 'layup'; me.co.frame = u1 < 0.25 ? 0 : u1 < 0.5 ? 1 : 2; me.co.pdir = null; me.co.face = [1, 0];
        C.spd = lerp(0.5, 0.06, sstep((t - T_UP) / 1.2));
      } else {                           // hit, and down
        var u2 = clamp((t - T_HIT) / (T_DOWN - T_HIT), 0, 1), fall = u2 * u2;
        C.me.x = C.hx - u2 * 1.55; C.me.z = C.hz + sg * u2 * 0.5; C.me.y = Math.max(0, C.hy * (1 - fall) + 0.25 * Math.sin(u2 * Math.PI) * (1 - u2));
        var fr = t - T_HIT; me.co.pose = fr < 0.3 ? 'shoved' : 'tumble'; me.co.frame = fr < 0.14 ? 0 : fr < 0.3 ? 1 : fr < 0.44 ? 0 : fr < 0.6 ? 1 : fr < 0.8 ? 2 : 3; me.co.pdir = [-1, sg * 0.3]; me.co.face = null;
        C.spd = 1;
      }
      // ---- him
      if (t < T_BIG) { big.co.pose = 'stance'; big.co.frame = 0; big.co.face = unit(me.x - big.x, me.z - big.z); }
      else if (t < T_HIT) {
        var ub = clamp((t - T_BIG) / 0.55, 0, 1), uj = eout((t - T_BIG - 0.45) / (T_HANG - T_BIG - 0.25));
        if (ub < 1) { C.big.x = lerp(C.b0[0], C.b1[0], ub); C.big.z = lerp(C.b0[1], C.b1[1], ub); big.co.pose = 'sprint'; big.co.frame = Math.floor(ub * 7.99) % 8; big.co.face = unit(C.b1[0] - C.b0[0], C.b1[1] - C.b0[1]); }
        else { C.big.x = lerp(C.b1[0], C.b2[0], uj); C.big.z = lerp(C.b1[1], C.b2[1], uj); C.big.y = 1.12 * uj + Math.sin(t * 2.4 + 1) * 0.012; big.co.pose = 'reach'; big.co.frame = uj > 0.15 ? 1 : 0; big.co.face = [-1, 0]; }
      } else {
        var u3 = clamp((t - T_HIT) / 0.5, 0, 1); C.big.y = Math.max(0, C.by * (1 - u3 * u3)); C.big.x = C.b2[0] - u3 * 0.25;
        big.co.pose = u3 < 1 ? 'reach' : 'idle'; big.co.frame = 0; big.co.face = [-1, 0];
      }
      // ---- the picture
      var hero = lens([HX - 3.4, 0.85, sg * 6.4], [HX - 1.2, 2.5, 0]), tight2 = lens([HX - 2.5, 1.5, sg * 4.3], [HX - 0.78, 3.05, C.m2[1] * 0.5]);
      var a = lensOf(C.cam0), h = lensOf(hero), q = lensOf(tight2), k1 = ease(t / 1.1), k2 = ease((t - T_BIG - 0.2) / 1.5);
      var L = lens(mix3(mix3(a.cam, h.cam, k1), q.cam, k2), mix3(mix3(a.at, h.at, k1), q.at, k2)), sid = 0, mz = C.m2[1];
      // the stare, as two shots: him over your shoulder, then you over his. Level with their eyes, and nothing else moves.
      if (t > T_HANG + 0.12 && t < T_HIT - 0.1) {
        var half = (T_HIT - T_HANG - 0.22) / 2, u1s = clamp((t - T_HANG - 0.12) / half, 0, 1), u2s = clamp((t - T_HANG - 0.12 - half) / half, 0, 1);
        if (u1s < 1) { sid = 1; L = lens([HX - 1.5 + u1s * 0.1, 3.02, mz + sg * (2.3 - u1s * 0.18)], [HX - 0.7, 3.0, mz - sg * 0.3]); }
        else { sid = 2; L = lens([HX - 0.02, 3.04, mz - sg * (2.25 - u2s * 0.18)], [HX - 0.86, 2.98, mz - sg * 0.1]); }
      }
      if (t >= T_HIT) { var k3 = ease((t - T_HIT) / 0.9), w = lensOf(lens([HX - 3.6, 1.1, sg * 5.6], [HX - 2.1, 1.1, C.hz + sg * 0.3])); L = lens(mix3(q.cam, w.cam, k3), mix3(q.at, w.at, k3)); }
      if (sid !== (C.sid || 0)) { C.sid = sid; L.snap = true; if (sid) fx.heart(1); }
      L.k = 7; Sc.cine(L);
      st.flashT -= rdt; if (st.flashT <= 0 && t < T_BIG + 0.4) { st.flashT = 0.3; Sc.fx({ flash: 0.5 }); }
      // ---- the lights go down as he arrives; only the two of them are left
      var dimK = t < T_BIG ? 0 : t < T_HIT ? sstep((t - T_BIG) / 1.3) : Math.max(0, 1 - (t - T_HIT) / 0.25);
      var pr = Sc.project((C.me.x + C.big.x) / 2, 2.6 + (C.me.y + C.big.y) / 2 * 0.5, (C.me.z + C.big.z) / 2) || { x: 0.5, y: 0.4 };
      els.dim.style.opacity = dimK.toFixed(3); els.dim.style.setProperty('--px', (pr.x * 100).toFixed(1) + '%'); els.dim.style.setProperty('--py', (pr.y * 100).toFixed(1) + '%');
      els.glim.style.opacity = String(clamp(1 - dimK * 0.85, 0, 1) * (t < T_HIT ? clamp(t / 0.6, 0, 1) : Math.max(0, 1 - (t - T_HIT) / 0.4)));
      if (t > T_BIG && C.ph < 1) { C.ph = 1; Sc.crowd({ rate: 0.12 }); crowd.set(0.5, 0.8, 1.2, 0); fx.heart(0.8); }
      if (t > T_HANG + 0.12 && C.ph < 2) { C.ph = 2; els.bars.classList.add('tight'); later(500, function () { fx.heart(0.8); }); }
      if (t > T_HIT - 0.28 && C.ph < 3) { C.ph = 3; }
      if (t >= T_HIT && !C.hit) {        // contact
        C.hit = true;
        var b = M.ball; b.holder = null; b.st = 'dead'; b.last = me; b.x = me.x + 0.2; b.y = 3.0; b.z = me.z; b.vx = -1.2; b.vy = 2.6; b.vz = -sg * 2.6;
        els.bars.classList.remove('on');
        Sc.fx({ shake: 0.6, flash: 1 }); Sc.crowd({ rate: 1, burst: 1, hype: 1 });
        app.classList.remove('co-hit'); void app.offsetWidth; app.classList.add('co-hit');
        fx.thud(true); later(140, function () { fx.whistle(); try { Snd.play('whistle'); } catch (e) {} });
        later(180, function () { try { U.bigText('FOUL!', 'gold result', 1100); } catch (e) {} });
        crowd.set(1, 0, 0.1, 0); crowd.swell(1, 2.4); fx.gasp();
        if (M.refs && M.refs[0]) M.refs[0].hold = 'whistle';
      }
      if (t >= T_DOWN && C.ph < 4) { C.ph = 4; fx.thud(false); Sc.fx({ shake: 0.3 }); }
      if (t >= T_CUT && C.ph < 5) { C.ph = 5; aftermath(); }
    }
    function blackout(ms, mid) {         // a cut through black
      var k = els.black || (els.black = el('div', 'co-black')); if (!k.isConnected) app.appendChild(k);
      k.style.transition = 'opacity ' + ms + 'ms'; void k.offsetWidth; k.classList.add('on');
      later(ms + 40, function () { try { mid(); } catch (e) { console.warn('chosen flashback', e); } later(140, function () { k.classList.remove('on'); }); });
    }
    // ---- "Earn it at the line."
    function aftermath() {
      var C = st.cine, id = runId, ok = function () { return alive() && id === runId && st.step === 'foul'; };
      blackout(380, function () {
        app.classList.remove('co-hit');
        [els.dim, els.glim, els.bars].forEach(function (e) { if (e) e.remove(); });
        var sg = C.sgn, mx = HX - 3.0, mz = sg * 0.7;
        C.me = { x: mx, z: mz, y: 0 }; C.big = { x: mx + 2.3, z: mz - sg * 0.4, y: 0 };
        if (M.refs && M.refs[0]) M.refs[0].hold = null;
        M.ball.vx = M.ball.vz = 0;
        me.co = { pose: 'tumble', frame: 3, pdir: [-1, 0], face: null }; big.co = { pose: 'idle', frame: 0, face: [-1, 0] };
        C.spd = 1; C.after = 0;
        Sc.cine(Object.assign(lens([mx - 0.4, 0.95, mz + sg * 4.2], [mx + 0.9, 1.25, mz]), { k: 8, snap: true }));
        Sc.crowd({ rate: 1, hype: 0.9 }); crowd.set(0.85, 0, 0.4, 0.6);
        var seq = [['getup', 0, 0.24], ['getup', 1, 0.24], ['getup', 2, 0.24], ['getup', 3, 0.2]], t0 = performance.now() + 700;
        st.afterTick = function (rdt) {
          var e = (performance.now() - t0) / 1000; rdt = Math.min(0.05, rdt || 0.016);
          if (e < 0) return;
          if (!C.up) { var acc = 0, f = seq[seq.length - 1]; for (var i = 0; i < seq.length; i++) { if (e < acc + seq[i][2]) { f = seq[i]; break; } acc += seq[i][2]; } me.co.pose = f[0]; me.co.frame = f[1]; if (e > 0.92) { C.up = true; me.co = { pose: 'idle', frame: 0, face: [1, -sg * 0.2] }; } }
          if (C.walk != null) {          // he comes over
            C.walk = Math.min(1, C.walk + rdt / 0.85); C.big.x = lerp(mx + 2.3, mx + 1.25, ease(C.walk));
            big.co.pose = C.walk < 1 ? 'walk' : 'idle'; big.co.frame = Math.floor(C.walk * 7.99) % 8; big.co.face = [-1, sg * 0.15];
          }
          if (C.jog != null) {           // and jogs away: the lens goes with him for a moment
            C.jog += rdt; C.big.x = mx + 1.25 + C.jog * 1.2; C.big.z = mz - sg * 0.4 - sg * C.jog * C.jog * 2.6;
            big.co.pose = C.jog < 0.28 ? 'walk' : 'run'; big.co.frame = Math.floor(C.jog * 9) % 8; big.co.face = unit(1.2, -sg * C.jog * 5.2);
            Sc.cine(Object.assign(lens([mx - 0.4 + C.jog * 0.9, 0.95, mz + sg * 4.2], [C.big.x - 0.2, 1.25, C.big.z * 0.8 + mz * 0.2]), { k: 3.2 }));
          }
        };
        wait(1750).then(function () {
          if (!ok()) return;
          C.walk = 0;
          return wait(1150);
        }).then(function () {
          if (!ok()) return;
          return say([{ b: 'Earn it' }, ' at the line.'], { who: WHO_BIG, auto: 3400 });
        }).then(function () {
          if (!ok()) return;
          hush(); C.walk = null; C.jog = 0;
          return wait(1500);
        }).then(function () { if (ok()) blackout(340, ftStart); });
      });
    }

    // ================================================================================================================
    // the line: two shots, on the game's own free throw meter
    // ================================================================================================================
    function ftStart() {
      var fxl = HX - FTD, b = M.ball;
      st.afterTick = null; st.cine = null; st.ft = { n: 0, asked: 0 };
      slowmo(false); K.ghost(null); st.lock = false; st.aim = null;
      M.all.forEach(function (p) { p.co = null; p.act = null; p.drive = null; p.stun = 0; p.bite = null; p.y = 0; p.vy = 0; p.lookAt = { x: HX, z: 0 }; });
      M.ftS = { by: me, n: 2, k: 0, t: 0, set: true, readyT: 0, wait: false };
      M.phase = 'ft'; M.pt = 0; M.clockOn = false; M.shotOn = false; M.adm = null; M._pendingInbound = null;
      try { if (M._admClear) M._admClear(); M._ftSpots(); } catch (e) { console.warn('chosen flashback ft', e); }
      M.all.forEach(function (p) { p.x = p.tx; p.z = p.tz; p.vx = p.vz = 0; p.fx = p === me ? 1 : unit(HX - p.x, -p.z)[0]; p.fz = p === me ? 0 : unit(HX - p.x, -p.z)[1]; });
      me.x = fxl; me.z = 0; me.tx = fxl; me.tz = 0;
      b.holder = me; b.st = 'held'; b.shot = null; b.pass = null; b.last = me; me.hold = 1; me.dribT = 0;
      M.clock = st.clk = Math.min(st.clk, 2.4);
      Sc.cine(null); Sc.marker(true); K.hud(true); panel(true); hooks.circle = false;
      document.body.classList.add('co-ft');
      Sc.crowd({ hype: 1.1, burst: 1, rate: 1.15 }); crowd.set(1, 0, 0.4, 1); crowd.swell(1, 3);
      go('ft');
    }
    function ftAsk() {                   // the meter is up and waiting for your thumb: say how it works
      var F = st.ft; if (!F) return;
      F.asked++;
      tip(F.asked === 1 ? 'ft1' : st.fts[0] ? 'ft2m' : 'ft2x');
      // her voice comes back at the line (presentation only: the free throw itself is untouched)
      var m = el('div', 'co-mem', F.asked === 1 ? '“…and you’re gonna make me <b>proud</b>.”' : st.fts[0] ? '“…make me <b>proud</b>.”' : '“This mama <b>sacrificed everything</b>…”');
      app.appendChild(m); later(4200, function () { m.remove(); });
      try { Snd.voice(true, 250, 0.015); } catch (e) {}
    }
    function ftTick(rdt) {
      var F = st.ft; F.beat = (F.beat || 0) - rdt;
      if (F.beat <= 0 && g && g.meter && !g.meter.done) { F.beat = 0.92; fx.heart(g.meter.holding ? 1 : 0.6); }
      if (g && g.meter && g.meter.holding && !F.held) { F.held = true; tip(null); }
      if (!(g && g.meter)) F.held = false;
    }
    function ftDone(n, make) {
      var ps = st.ftPos[n - 1], why = make || ps == null ? '' : ps < 0.6 ? 'TOO EARLY' : 'TOO LATE';
      tip(null);
      if (make) { Sc.crowd({ burst: 1 }); crowd.swell(1, 2.2); fx.swishy(); } else { fx.gasp(); crowd.set(0.7, 0.2, 0.3, 0); later(900, function () { if (st.step === 'ft') crowd.set(1, 0, 0.6, 1); }); }
      if (n === 1) { try { U.bigText(make ? 'GOOD!' : why || 'NO GOOD', make ? 'gold result' : 'coral result', 1300); } catch (e) {} return; }
      // both are in the book: which memory this is
      var made = (st.fts[0] ? 1 : 0) + (st.fts[1] ? 1 : 0);
      if (st.ending) return;
      st.ending = made === 2 ? 'B' : made === 1 ? 'A' : 'C';
      document.body.classList.remove('co-ft');
      if (st.ending === 'C') { endC(); return; }
      go('ended');
      later(st.ending === 'B' ? 520 : 900, function () { if (st.ending === 'B') endB(); else endA(); });
    }

    // ================================================================================================================
    // the three ways it ended
    // ================================================================================================================
    function result(traits, origin2) {
      c.result = { flash: { traits: traits, origin2: origin2 || null, ending: st.ending }, ft: st.fts.slice() };
    }
    function endClear() {
      tip(null); K.ghost(null); hooks.circle = false; panel(false); K.hud(false); Sc.marker(false);
      st.ft = null;
      if (els.skip) els.skip.remove();
    }
    // A. one of two: the tie. The rim he is looking at, then him, side on, at the line; and his head goes down.
    function endA() {
      endClear(); go('endA');
      result({ compassion: 1 });
      M.all.forEach(function (p) { p.act = null; p.vx = p.vz = 0; p.vy = 0; });
      var pos = M.all.map(function (p) { return [p, p.x, p.z]; }), t0 = performance.now(), bowAt = null, cut = false;
      st.cine = { spd: 0.3, put: function () { if (!cut) return; pos.forEach(function (q) { var p = q[0]; p.x = q[1]; p.z = q[2]; p.y = 0; p.vx = p.vz = 0; p.vy = 0; p.tx = p.x; p.tz = p.z; }); } };
      els.bars = el('div', 'co-bars', '<i></i><i></i>'); els.vig = el('div', 'co-vig'); app.appendChild(els.vig); app.appendChild(els.bars);
      requestAnimationFrame(function () { els.bars.classList.add('on'); els.vig.classList.add('on'); });
      document.body.classList.add('co-enda');
      Sc.cine(Object.assign(lens([HX - 5.4, 2.2, 1.2], [HX - 0.3, 2.85, -0.9]), { k: 9, snap: true }));       // the rim, from where he stands
      Sc.crowd({ rate: 0.25, hype: 0.5 }); crowd.set(0.42, 0.72, 1.4, 0);
      st.endTick = function () {
        var e = (performance.now() - t0) / 1000;
        if (e > 1.7) {                 // him: the lens level with his eyes, a long way off down the lane line, coming in slowly
          // the others are behind the lens now: he is alone out there
          if (!cut) { cut = true; st.cine.spd = 0.04; pos = M.all.map(function (p, i) { return p === me ? [p, p.x, p.z] : [p, HX - 9 + (i % 5) * 1.3, 9.2 + (i % 2) * 0.8]; }); me.co = { pose: 'co_gaze', frame: 0, face: [1, 0] }; M.ball.holder = null; M.ball.st = 'dead'; M.ball.x = HX + 1.4; M.ball.z = -3; M.ball.y = 0.12; M.ball.vx = M.ball.vy = M.ball.vz = 0; }
          var u = ease((e - 1.7) / 10);
          Sc.cine({ x: me.x + lerp(0.5, 0.3, u), y: 1.5, z: me.z, d: lerp(2.3, 1.45, u), h: 0.02, yaw: 0, k: 12, snap: e < 1.8, near: 0.5 });
        }
        if (bowAt != null) { me.co.pose = 'co_bow'; me.co.frame = clamp(Math.floor((performance.now() - bowAt) / 750), 0, 3); }
      };
      var id = runId, ok = function () { return alive() && id === runId; };
      wait(1700 + 2500).then(function () {
        if (!ok()) return;
        bowAt = performance.now();                                 // slowly, his head goes down
        return wait(2900);
      }).then(function () {
        if (!ok()) return;
        return say(['That tie is my vengeance…'], { who: WHO_NOW, hold: true });
      }).then(function () {
        if (!ok()) return;
        return wait(2700);
      }).then(function () {
        if (!ok()) return;
        K.whiteOut(5000);
        later(2300, function () { award([{ small: 'YOU MADE ONE OF TWO', big: '+1 COMPASSION' }]); });
      });
      later(18000, function () { K.whiteOut(4000); });
    }
    // B. both: the pile. One frame of it, and the building shaking.
    function endB() {
      endClear(); go('endB');
      result({ composure: 5 });
      var T = M.teams[0], D = M.teams[1], cx = me.x, cz = me.z, k = 0;
      var ring = [[-0.95, -0.75, 0.55, 0], [0.9, -0.85, 0.18, 2], [-0.8, 0.95, 0.72, 1], [1.05, 0.8, 0.36, 3]];
      M.all.forEach(function (p) { p.act = null; p.vx = p.vz = 0; p.vy = 0; });
      me.co = { pose: 'celebrate', frame: 1, face: [-1, 0.08] };
      var pos = new Map(); pos.set(me, [cx, cz, 0.3]);
      T.p.forEach(function (p) { if (p === me) return; var r = ring[k++ % 4]; pos.set(p, [cx + r[0] * 0.95 + 0.25, cz + r[1], r[2]]); p.co = { pose: 'celebrate', frame: r[3], face: [-1, r[1] > 0 ? -0.25 : 0.25] }; });
      D.p.forEach(function (p, i) { pos.set(p, [HX - 0.6 + (i % 2) * 0.9, (i - 2) * 2.4, 0]); p.co = { pose: 'idle', frame: 0, face: [1, 0] }; });
      st.cine = { spd: 0.02, put: function () { pos.forEach(function (q, p) { p.x = q[0]; p.z = q[1]; p.y = q[2]; p.vx = p.vz = 0; p.vy = 0; p.tx = p.x; p.tz = p.z; }); } };
      M.ball.holder = null; M.ball.st = 'dead'; M.ball.x = HX - 0.3; M.ball.z = 2.5; M.ball.y = 0.12; M.ball.vx = M.ball.vy = M.ball.vz = 0;
      Sc.cine(Object.assign(lens([cx - 3.5, 0.75, cz + 1.25], [cx + 0.15, 1.62, cz]), { k: 9, snap: true }));
      Sc.crowd({ hype: 1.2, burst: 1, rate: 1 }); Sc.fx({ flash: 1, shake: 0.6 });
      crowd.set(1, 0, 0.1, 1); crowd.swell(1, 5); try { Snd.play('cheer'); Snd.play('buzzer'); } catch (e) {}
      later(260, function () { Sc.crowd({ rate: 0.03 }); });        // the frame: everything stops where it is, and only the camera shakes
      app.classList.add('co-quake'); document.body.classList.add('co-endb');
      st.endTick = function () { st.flashT -= 0.016; if (st.flashT <= 0) { st.flashT = 0.16; Sc.fx({ shake: 0.55, flash: 0.35 }); } };
      var id = runId, ok = function () { return alive() && id === runId; };
      wait(3000).then(function () {
        if (!ok()) return;
        ui.style.zIndex = '61';                                    // his words go over the light this time
        K.whiteOut(7400);
        return wait(1500);
      }).then(function () {
        if (st.step === 'end') return;
        app.classList.remove('co-quake'); st.endTick = null;
        var box = sayBox(); box.classList.add('co-onwhite');
        var p; try { p = U.say(['And you know the story from there.'], { who: WHO_NOW, hold: true }); } catch (e) { p = null; }
        later(1900, function () { award([{ small: 'YOU MADE BOTH', big: '+5 COMPOSURE' }]); });
      });
    }
    // C. neither. The tape stops.
    function endC() {
      endClear(); go('endC');
      result({ composure: -2 }, 'themiss');
      crowd.stop(0.04); fx.tvOff();
      try { Sc.crowd({ rate: 0.1 }); } catch (e) {}
      document.body.classList.add('co-endc');
      var tv = el('div', 'co-vhs'), nz = el('canvas', 'co-noise'), bar = el('i', 'co-track'), osd = el('b', 'co-osd', '■ STOP');
      nz.width = 96; nz.height = 160; tv.appendChild(nz); tv.appendChild(bar); tv.appendChild(osd); ui.appendChild(tv); els.vhs = tv;
      var ng = nz.getContext('2d'), nimg = ng.createImageData(96, 160), nd = new Uint32Array(nimg.data.buffer), on = true;
      var noise = function () {
        if (!on || !nz.isConnected) return;
        for (var i = 0; i < nd.length; i++) { var v = (Math.random() * 255) | 0, row = (i / 96) | 0; if ((row + (performance.now() / 40 | 0)) % 37 < 3) v = Math.min(255, v + 90); nd[i] = 0xff000000 | (v << 16) | (v << 8) | v; }
        ng.putImageData(nimg, 0, 0); setTimeout(noise, 50);
      };
      els.vhsStop = function () { on = false; };
      var id = runId, ok = function () { return alive() && id === runId; };
      // the picture tears, folds into a line, into a dot, and is gone; then the snow
      wait(430).then(function () {
        if (!ok()) return;
        document.body.classList.add('co-off');
        return wait(520);
      }).then(function () {
        if (!ok()) return;
        Sc.pauseMatch(true);
        tv.classList.add('snow'); document.body.classList.remove('co-off'); noise(); fx.stat(2.6, 0.15);
        return wait(1500);
      }).then(function () {
        if (!ok()) return;
        tv.classList.add('low');
        return wait(700);
      }).then(function () {
        if (!ok()) return;
        return say(['I’d rather not talk about that.'], { who: Object.assign({}, WHO_NOW, { ms: 78, stop: 420, pitch: 150 }), hold: true, cls: 'co-quiet' });
      }).then(function () {
        if (!ok()) return;
        return wait(1800);
      }).then(function () {
        if (!ok()) return;
        award([{ small: 'YOU MISSED BOTH', big: '-2 COMPOSURE', bad: true }, { small: 'SECOND ORIGIN', big: 'THE MISS', bad: true }]);
        return wait(3600);
      }).then(function () {
        if (!ok()) return;
        K.whiteOut(3200);
      });
      later(20000, function () { K.whiteOut(3000); });
    }

    // ---- hand the screen back
    function cleanup() {
      st.step = 'end'; runId++; HR.Tutorial._chosenRun = null;
      if (opening) opening.stop();
      try { fx.stop(); } catch (e) {}
      try { if (els.vhsStop) els.vhsStop(); } catch (e) {}
      try { document.removeEventListener('pointerdown', onTap, true); window.removeEventListener('resize', onSize); } catch (e) {}
      ui.style.zIndex = '';
      K.cleanup();
      ['co-on', 'co-ft', 'co-enda', 'co-endb', 'co-endc', 'co-off'].forEach(function (k) { document.body.classList.remove(k); });
      app.classList.remove('co-quake', 'co-hit');
    }
    function onTap(e) {
      if (e.target && e.target.closest && e.target.closest('.tut-skip')) return;
      var box = els.say && els.say.querySelector('#dn-say');
      if (box && box.classList.contains('on') && U.tap) { try { U.tap(); } catch (err) {} }
    }
    function onSize() { if (opening && opening.on) opening.size(); }

    // ---- into the gym: the car lets go of the picture and the state final is underneath it
    function toGame(fadeMs) {
      if (opening) { hush(); opening.fade(fadeMs); }          // (takes the car's last picture before the lens leaves it)
      go('open');
      Sc.pauseMatch(false);
      var L0 = lens(OPEN_CAM, OPEN_AT); L0.k = 6; L0.snap = true; Sc.cine(L0);
      Sc.crowd({ hype: 0.95, rate: 1 });
      crowd.set(0.6, 0.85, 0.05, 1); later(200, function () { crowd.set(0.95, 0, fadeMs / 1000 + 0.6, 1); });
      var cvs = document.getElementById('scene'); if (cvs) { cvs.classList.remove('tut-in'); void cvs.offsetWidth; cvs.classList.add('tut-in'); }
    }

    // ---- go
    K.build();
    document.body.classList.add('co-on');
    fx = Fx(Snd);
    try { PH = Photos(look, kit); } catch (e) { console.warn('chosen flashback photos', e); PH = null; }
    g = U.begin({ s: s, hooks: hooks, scene: { look: look, kit: kit, oppKit: okit, team: my, opp: opp, lineups: s.lineups, car: { kid: carLook(look), mom: momLook(c.look) },
      college: { home: HOME, away: AWAY, title: 'STATE CHAMPIONSHIP', endText: 'STATE FINAL',
        banners: [[HOME.primary, HOME.abbr + ' REGION 4'], [AWAY.primary, AWAY.abbr + ' REGION 2'], ['#1a2a6b', 'STATE FINAL'], ['#c9a13a', 'CLASS 6A'], [HOME.primary, 'GO ' + HOME.abbr], [AWAY.primary, 'GO ' + AWAY.abbr]] } } });
    if (!g || !PH) { cleanup(); return null; }
    Sc.marker(false); Sc.pauseMatch(true); Sc.crowd({ hype: 0.6, rate: 0.2 });
    var L1 = lens(OPEN_CAM, OPEN_AT); L1.k = 6; L1.snap = true; Sc.cine(L1);
    document.addEventListener('pointerdown', onTap, true); window.addEventListener('resize', onSize);
    opening = Opening();
    K.whiteIn(2.2);                                       // the white lifts, as it does for every origin; this time onto black
    var id0 = runId, ok0 = function () { return alive() && id0 === runId; };
    var api = { cleanup: cleanup, st: st, M: function () { return M; }, hooks: hooks, K: K, opening: opening,
      jump: { foul: function () { go('finish'); foulStart(); }, ft: function () { ftStart(); }, endA: function () { st.ending = 'A'; endA(); }, endB: function () { st.ending = 'B'; endB(); }, endC: function () { st.ending = 'C'; endC(); } } };
    HR.Tutorial._chosenRun = api;                         // (for tests and the console)
    // (testing: c.debug.at starts the memory part way in)
    var at = dbg.at || '';
    if (at === 'car') { opening.car().then(function () { if (ok0()) toGame(2600); }); }
    else if (at && at !== 'mag') {
      opening.stop(); opening.root.remove();
      Sc.pauseMatch(false); go('open'); st.tStep = OPEN + 0.01; crowd.set(0.95, 0, 0.4, 1);
      if (at === 'foul' || at === 'ft' || /^end/.test(at)) later(900, function () { K.hud(true); go('idle'); st.s1 = 1; me.x = HX - 3.3; me.z = 0.6; if (at === 'foul') api.jump.foul(); else if (at === 'ft') api.jump.ft(); else { api.jump.ft(); st.fts = at === 'endA' ? [true, false] : at === 'endB' ? [true, true] : [false, false]; later(600, function () { document.body.classList.remove('co-ft'); api.jump[at](); }); } });
    } else {
      opening.montage().then(function () {
        if (!ok0()) return;
        return opening.car();
      }).then(function () { if (ok0()) toGame(2600); });
    }
    return api;
  }

  // ------------------------------------------------------------------ registration
  var T = HR.Tutorial = HR.Tutorial || {};
  T.flashbacks = T.flashbacks || {};
  T.flashbacks.c_chosen = run;
})();
