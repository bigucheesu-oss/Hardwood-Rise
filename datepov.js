// v47 Hardwood Rise: the date, seen through your eyes (Shine: "i want it to be from the perspective of the player, so if
// there at a date at a restaurant it will show her sitting across the table from you and moments like *you hold her
// hand* it should say that and also show your hand reaching out and holding it, and tipping the waiter should show the
// waiter coming, and all that little stuff").
//
// A small pixel canvas (192x144, scaled up crisp) drawn every frame: the venue behind her, her (her own sprite, two to
// three times the size, breathing, talking, with a face for every mood), the table between you with plates, glasses and
// a candle, and your own forearms and hands at the bottom of the picture. Every line of the date can carry a beat: the
// waiter walks in with the food or the check, your hand crosses the table to hers, the glasses come up and clink,
// flashes go off in the window, she leans in and your eyes close... Beats come from the script (['do', text, beat]) or
// are read off the words of a line (the check, a waiter, photographers, a text from her...).
//
//   HR.DatePOV.mount(host, { v, k, her: { look, lk, name }, me: { look } }) -> pov
//   pov.line([who, text, beat?])   who: 'nar' | 'her' | 'me' | 'do'; plays the beat it carries or the one its words name
//   pov.beat(name)                 any beat by name (list: BEATS)
//   pov.react(d, tag)              her face after one of your choices (d = what it did to the chemistry)
//   pov.stop()
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var SP = function () { return HR.Sprites; }, LG = function () { return HR.LoveGfx; };
  var W = 192, H = 144, TY = 100;   // the canvas, and the far edge of the table
  var LAYOUT = { rooftop: 'table', sushi: 'table', paris: 'table', gala: 'table', home: 'table', family: 'table', kitchen: 'table',
    studio: 'stand', bowling: 'stand', gallery: 'stand', beach: 'stand', arcade: 'stand', premiere: 'stand', runway: 'stand', court: 'stand',
    track: 'stand', yacht: 'stand', museum: 'stand', chapel: 'stand', courtside: 'side', phone: 'phone', hospital: 'bed' };
  var TOP = { rooftop: ['#f4f0ea', '#d8d0c6'], gala: ['#f4f0ea', '#d8d0c6'], paris: ['#ece0cc', '#cbbca4'], family: ['#9a6a42', '#7a5032', 1], home: ['#6a4a32', '#4e3424', 1],
    sushi: ['#d8b07a', '#b8905a', 1], kitchen: ['#e8e4dc', '#c8c4bc'] };
  var FOOD = { sushi: 'sushi', rooftop: 'steak', gala: 'steak', paris: 'steak', family: 'roast', home: 'pasta', kitchen: 'pasta' };
  var OL = '#14101c';
  var BEATS = ['arrive', 'leave', 'hand', 'release', 'waiter', 'food', 'wine', 'check', 'pay', 'tip', 'cheers', 'laugh', 'cry', 'blush', 'kiss', 'lean', 'hug', 'spin',
    'paps', 'myphone', 'herphone', 'selfie', 'dance', 'rain', 'race', 'music', 'ring', 'ringon', 'gift', 'fry', 'baby', 'holdbaby', 'gesture', 'mad'];
  // the words of a line that name a beat (first match wins)
  var CUES = [
    [/slide the ring|ring onto/i, 'ringon'], [/one knee|open the box|the ring has been/i, 'ring'], [/kiss/i, 'kiss'],
    [/holding hands|hand in yours|takes your hand|take her hand|squeezes your hand|hold(s|ing)? (her|your) hand/i, 'hand'],
    [/\$1,000|leave the waiter|tip the waiter/i, 'tip'], [/check comes|the check|grab it before/i, 'check'], [/waiter|pours/i, 'waiter'],
    [/photographers|flashes|paparazzi|cameras/i, 'paps'], [/a text from|sends you|sent you the link/i, 'myphone'], [/her phone|phone buzzes|on her phone/i, 'herphone'],
    [/selfie|photobomb|take the photo|asks for a photo/i, 'selfie'], [/slow song|dance/i, 'dance'], [/pouring|\brain\b/i, 'rain'],
    [/hold your kid/i, 'holdbaby'], [/spin her|pick her up/i, 'spin'], [/crying|\bcry\b|tears/i, 'cry'], [/laugh/i, 'laugh'],
    [/moves closer|leans on|leans in|falls asleep on your shoulder/i, 'lean'], [/\bfr(y|ies)\b/i, 'fry'], [/small box/i, 'gift'],
    [/shows up/i, 'arrive'], [/get out|i'm going home/i, 'mad'], [/race me|beats you|race her/i, 'race'], [/plays you a song|the beat|single/i, 'music'],
    [/toast|cheers|champagne|raise your glass/i, 'cheers'], [/the call at 4 am/i, 'baby']
  ];
  var MADW = /^(explain|seriously|ugh|wow\. okay|this is not the time|get out|it was a work dinner)/i;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hx(c) { c = String(c || '#000').replace('#', ''); if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2]; var n = parseInt(c, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function shade(c, k) { var a = hx(c); return 'rgb(' + a.map(function (v) { return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)); }).join(',') + ')'; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------------------------------------------------------------- crisp pixel drawing on the small canvas
  function P(g) {
    var o = {};
    o.r = function (x, y, w, h, c) { if (c) g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    o.ell = function (x, y, rx, ry, c) { g.fillStyle = c; x = Math.round(x); y = Math.round(y); for (var dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) { var k = 1 - (dy * dy) / (ry * ry + 0.01); if (k < 0) continue; var w = Math.round(rx * Math.sqrt(k)); g.fillRect(x - w, y + dy, w * 2 + 1, 1); } };
    o.disc = function (x, y, r, c) { o.ell(x, y, r, r, c); };
    o.line = function (x0, y0, x1, y1, r0, r1, c) { var d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d)); for (var i = 0; i <= n; i++) { var t = i / n; o.disc(lerp(x0, x1, t), lerp(y0, y1, t), lerp(r0, r1, t), c); } };
    o.quad = function (pts, c) {   // a convex polygon, row by row
      g.fillStyle = c; var y0 = Infinity, y1 = -Infinity; pts.forEach(function (p) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      for (var y = Math.round(y0); y <= Math.round(y1); y++) {
        var xs = []; for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
        if (xs.length >= 2) { xs.sort(function (p, q) { return p - q; }); g.fillRect(Math.round(xs[0]), y, Math.round(xs[xs.length - 1] - xs[0]), 1); }
      }
    };
    o.heart = function (x, y, c, s) { s = s || 1; x = Math.round(x); y = Math.round(y); var m = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']; g.fillStyle = c; m.forEach(function (row, j) { for (var i = 0; i < 7; i++) if (row[i] === '#') g.fillRect(x + (i - 3) * s, y + j * s, s, s); }); };
    o.star = function (x, y, c, n) { n = n || 2; x = Math.round(x); y = Math.round(y); g.fillStyle = c; g.fillRect(x - n, y, n * 2 + 1, 1); g.fillRect(x, y - n, 1, n * 2 + 1); };
    return o;
  }

  // a forearm and hand, coming into the picture from (x0, y0) to the hand at (x1, y1). o: { w, skin, sleeve, grip, flip }
  function arm(p, x0, y0, x1, y1, o) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, px = -uy, py = ux, w = o.w, r = w / 2;
    var wx = x1 - ux * w * 0.45, wy = y1 - uy * w * 0.45, sk = o.skin, skd = shade(sk, -0.22), skl = shade(sk, 0.14);
    // outline, then the sleeve and the skin
    p.line(x0, y0, wx, wy, r + 1, r * 0.82 + 1, OL);
    if (o.sleeve) { var sx = lerp(x0, wx, 0.62), sy = lerp(y0, wy, 0.62); p.line(x0, y0, sx, sy, r, r * 0.9, o.sleeve); p.line(sx, sy, wx, wy, r * 0.84, r * 0.8, sk); p.line(sx - ux, sy - uy, sx + ux, sy + uy, r * 0.95, r * 0.95, shade(o.sleeve, -0.25)); }
    else p.line(x0, y0, wx, wy, r, r * 0.8, sk);
    p.line(x0 + px * r * 0.55, y0 + py * r * 0.55, wx + px * r * 0.45, wy + py * r * 0.45, Math.max(1, r * 0.22), Math.max(1, r * 0.2), o.sleeve ? shade(o.sleeve, -0.18) : skd);
    // the hand: palm, four fingers, a thumb
    var hr = w * 0.48, fl = o.grip ? w * 0.22 : w * 0.42, fs = o.flip ? -1 : 1;
    p.disc(x1, y1, hr + 1, OL);
    for (var i = 0; i < 4; i++) { var off = (i - 1.5) * w * 0.2, fx = x1 + ux * (hr * 0.7) + px * off, fy = y1 + uy * (hr * 0.7) + py * off; p.line(fx, fy, fx + ux * fl, fy + uy * fl, w * 0.13 + 1, w * 0.12 + 1, OL); }
    var tx = x1 + px * hr * 0.9 * fs, ty = y1 + py * hr * 0.9 * fs; p.line(tx, ty, tx + ux * w * 0.3 + px * w * 0.12 * fs, ty + uy * w * 0.3 + py * w * 0.12 * fs, w * 0.14 + 1, w * 0.12 + 1, OL);
    p.disc(x1, y1, hr, sk);
    for (i = 0; i < 4; i++) { off = (i - 1.5) * w * 0.2; fx = x1 + ux * (hr * 0.7) + px * off; fy = y1 + uy * (hr * 0.7) + py * off; p.line(fx, fy, fx + ux * fl, fy + uy * fl, w * 0.12, w * 0.11, i % 2 ? sk : skl); }
    p.line(tx, ty, tx + ux * w * 0.3 + px * w * 0.12 * fs, ty + uy * w * 0.3 + py * w * 0.12 * fs, w * 0.13, w * 0.11, skd);
    p.disc(x1 - px * hr * 0.35, y1 - py * hr * 0.35, Math.max(1, hr * 0.35), skl);
  }
  function glass(p, x, y, s, wine) {   // a wine glass standing at (x, y) (its foot)
    x = Math.round(x); y = Math.round(y);
    p.r(x - 2 * s, y, 5 * s, 1 * s, '#cfe4f0'); p.r(x, y - 5 * s, s, 5 * s, '#cfe4f0');
    p.ell(x + s / 2, y - 8 * s, 3.2 * s, 3.4 * s, 'rgba(220,240,255,0.55)'); if (wine) p.ell(x + s / 2, y - 7 * s, 2.6 * s, 2 * s, '#8a1830');
    p.r(x - 2 * s, y - 11 * s, s, 2 * s, 'rgba(255,255,255,0.8)');
  }

  // ---------------------------------------------------------------- the view
  function mount(host, o) {
    o = o || {};
    var S0 = SP(); if (!S0 || !S0.player) return null;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.className = 'dpov';
    host.appendChild(cv);
    var g = cv.getContext('2d'); g.imageSmoothingEnabled = false; var p = P(g);
    var lay = LAYOUT[o.v] || 'stand', top = TOP[o.v] || TOP.rooftop, food = FOOD[o.v] || 'steak';
    var herLook = o.her && o.her.look ? JSON.parse(JSON.stringify(o.her.look)) : { heightIn: 67, skin: 2, hair: 'long', mom: { top: '#c03050', bot: '#202030' } };
    if (o.v === 'chapel' || o.k === 'wedding') herLook.mom = { top: '#f8f4ee', bot: '#f8f4ee' };
    if (o.v === 'hospital') herLook.mom = { top: '#cfe0ea', bot: '#cfe0ea' };
    var meLook = o.me && o.me.look ? o.me.look : { skin: 2 }, SK = (S0.SKINS || ['#c98d5f']);
    var mySkin = SK[clamp(meLook.skin | 0, 0, SK.length - 1)], herSkin = SK[clamp(herLook.skin | 0, 0, SK.length - 1)];
    var cas = meLook.casual || {}, mySleeve = cas.sleeve || (cas.top === 'hoodie' || cas.top === 'jacket' || cas.top === 'coat' ? (cas.tee || '#333') : null);
    var herSleeve = herLook.mom && herLook.mom.sl !== 'short' ? herLook.mom.top : null;
    // v47 (Shine): "base there characters more off the artstyle of them on findr": she is her Findr portrait, posed and
    // lit for the date (a face for every mood), with her own arms and hands drawn in front of her
    var PT = o.her && o.her.lk && LG() && LG().portrait ? o.her.lk : null;
    if (PT) { try { herSkin = LG().css(LG().SKIN[clamp(PT.skin | 0, 0, 5)]); } catch (e) {} herSleeve = { strap: 1, off: 1, sequin: 1, corset: 1 }[PT.top || 'strap'] ? null : LG().css(PT.tc || '#c8304a'); if (o.v === 'chapel' || o.k === 'wedding') { PT = Object.assign({}, PT, { top: 'off', tc: '#f8f4ee' }); herSleeve = null; } else if (o.v === 'hospital') { PT = Object.assign({}, PT, { top: 'tee', tc: '#cfe0ea' }); herSleeve = '#cfe0ea'; } }
    function ptMood() {
      if (Z.lean > 0.6 && Z.eyes > 0) return 'closed';
      if (Z.ring > 0.3 && !Z.ringOn) return 'shock';
      if (Z.ringOn > 0) return Z.talk > 0 && Math.floor(Z.t * 7) % 2 ? 'open' : 'laugh';
      if (Z.mad > 0) return Z.talk > 0 && Math.floor(Z.t * 7) % 2 ? 'open' : 'mad';
      if (Z.tear > 0) return 'sad';
      var m = { smile: 'smile', laugh: 'laugh', fond: 'smile', moved: 'sad', sorry: 'sad', mad: 'mad', shock: 'shock', smirk: 'smirk', flat: 'flat', open: 'open' }[Z.mood] || 'smile';
      if (Z.talk > 0) return Math.floor(Z.t * 7) % 2 ? 'open' : (m === 'laugh' ? 'smile' : m);
      if (Math.floor(Z.t * 10) % 41 === 0 && m !== 'laugh') return 'closed';   // she blinks
      return m;
    }
    function ptImg() { try { return LG().portrait(PT, { mood: ptMood(), noBg: true }); } catch (e) { return null; } }
    var kitW = { primary: '#ffffff', secondary: '#ffffff', number: '' };
    var BD = S0.bodyDims ? S0.bodyDims(herLook) : { H: 53, cx: 20, hipY: 30, shY: 16, headTop: 0, headX: 13, sx: 7 };
    var bgC = null; try { bgC = LG() && LG().venue ? LG().venue(o.v === 'hospital' ? 'hospital' : o.v, hash(o.her && o.her.name || '')) : null; } catch (e) { bgC = null; }
    var seed = hash((o.her && o.her.name || '') + o.v), rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    // the waiter and, at her parents' table, her parents
    var waiterLook = { heightIn: 72, weightLb: 175, skin: (seed >> 3) % 6, hair: 'flat', hairColor: '#1a1a1a', casual: { tee: '#f4f2ee', pants: '#16161c', top: 'jacket', sleeve: '#16161c' } };
    var folks = o.v === 'family' ? [{ heightIn: 66, weightLb: 150, skin: herLook.skin, hair: 'long', hairColor: '#8a8a8a', mom: { top: '#6a8a5a', bot: '#3a3a3a' } }, { heightIn: 67, weightLb: 190, skin: herLook.skin, hair: 'balding', hairColor: '#b8b4ac', casual: { tee: '#a85a3a', pants: '#3a3a4a' } }] : null;
    var Z = {
      t: 0, mood: 'smile', moodT: 0, talk: 0, gest: 0, beats: [],
      herX: lay === 'side' ? 132 : 96, herIn: o.k === 'first' ? 0 : 1, gone: 0,
      hold: 0, holdT: 0, lean: 0, leanT: 0, eyes: 0, eyesT: 0, pink: 0,
      waiter: { x: 236, to: 236, tray: null, jump: 0, bang: 0 },
      food: 0, check: 0, card: 0, cash: 0, cheers: 0, phone: 0, herPhone: 0, ring: 0, ringOn: 0, gift: 0, selfie: 0, fry: 0,
      baby: o.v === 'hospital' ? 1 : 0, babyMine: 0, rain: 0, music: 0, dance: 0, race: 0, spin: 0, flash: 0, pops: [], drops: [], blush: 0, tear: 0, mad: 0, shake: 0,
      wine: o.v !== 'kitchen' && o.v !== 'home' && o.v !== 'family' && o.v !== 'hospital'
    };
    if (o.k === 'propose') Z.mood = 'fond';
    function pose() {
      if (Z.ring > 0.5 || Z.ringOn > 0.3) return Z.talk > 0 && Math.floor(Z.t * 7) % 2 ? 'mom_heart' : 'mom_heart';
      if (Z.mad > 0) return Z.talk > 0 && Math.floor(Z.t * 7) % 2 ? 'dt_mado' : 'dt_mad';
      if (Z.tear > 0) return Z.talk > 0 && Math.floor(Z.t * 7) % 2 ? 'dt_movedo' : 'dt_moved';
      if (Z.lean > 0.6 && Z.eyes > 0) return 'dt_flat';
      if (Z.talk > 0) { var m = Z.mood === 'mad' ? 'mad' : Z.mood === 'fond' || Z.mood === 'moved' ? 'fond' : Z.mood === 'laugh' ? 'laugh' : 'smile'; return Math.floor(Z.t * 7) % 2 ? (m === 'mad' ? 'dt_mado' : m === 'fond' ? 'dt_fondo' : 'dt_open') : (m === 'laugh' ? 'dt_laugh' : 'dt_' + m); }
      return 'dt_' + (Z.mood || 'smile');
    }
    function spr(look, ps) { try { return S0.player(look, kitW, ps, 0); } catch (e) { return null; } }
    var IN = { hand: 0.9, release: 0.6, waiter: 3.2, food: 3.4, wine: 3.2, check: 3.0, pay: 1.4, tip: 3.4, cheers: 2.2, laugh: 1.6, cry: 2.6, blush: 2.4, kiss: 2.8, lean: 2.4, hug: 2.4, spin: 2.0,
      paps: 2.4, myphone: 3.2, herphone: 3.0, selfie: 2.2, dance: 3.6, rain: 4, race: 2.6, music: 3.4, ring: 99, ringon: 2.4, gift: 99, fry: 2.2, baby: 99, holdbaby: 99, gesture: 1, mad: 3, arrive: 1.2, leave: 1.6 };
    function beat(k) {
      if (!k || IN[k] == null) return;
      var last = Z.beats[Z.beats.length - 1]; if (last && last.k === k && Z.t - last.t0 < 1.2) return;
      // your right hand does one thing at a time: a new move ends the one before (and lets go of her hand)
      var RH = { hand: 1, cheers: 1, tip: 1, pay: 1, selfie: 1, ringon: 1 };
      if (RH[k]) { Z.beats.forEach(function (x) { if (RH[x.k] && x.k !== k && Z.t - x.t0 < x.dur) x.dur = Math.max(0.01, Z.t - x.t0); }); if (k !== 'hand') Z.holdT = 0; if (k !== 'ringon' && Z.ring && Z.ring < 1) Z.ring = 0; }
      Z.beats.push({ k: k, t0: Z.t, dur: IN[k] });
      if (k === 'hand') { Z.holdT = 1; } else if (k === 'release') Z.holdT = 0;
      else if (k === 'waiter') { Z.waiter.to = 166; Z.waiter.tray = Z.food ? null : 'food'; }
      else if (k === 'food') { Z.waiter.to = 166; Z.waiter.tray = 'food'; }
      else if (k === 'wine') { Z.waiter.to = 166; Z.waiter.tray = 'wine'; Z.wine = true; }
      else if (k === 'check') { Z.waiter.to = 166; Z.waiter.tray = 'check'; }
      else if (k === 'tip') { Z.waiter.to = 166; Z.waiter.tray = null; }
      else if (k === 'kiss' || k === 'lean' || k === 'hug') { Z.leanT = 1; }
      else if (k === 'paps') Z.flash = 1;
      else if (k === 'cry') Z.tear = 4; else if (k === 'blush') Z.blush = 3; else if (k === 'mad') { Z.mad = 4; Z.mood = 'mad'; Z.shake = 0.5; }
      else if (k === 'laugh') { Z.mood = 'laugh'; Z.moodT = 1.8; }
      else if (k === 'gesture') Z.gest = 1;
      else if (k === 'ring') Z.ring = 0.001; else if (k === 'ringon') Z.ringOn = 0.001;
      else if (k === 'gift') Z.gift = 0.001; else if (k === 'baby') Z.baby = 1; else if (k === 'holdbaby') Z.babyMine = 0.001;
      else if (k === 'arrive') Z.herIn = 0; else if (k === 'leave') Z.gone = 0.001;
    }
    function on(k) { var x = null; for (var i = Z.beats.length - 1; i >= 0; i--) if (Z.beats[i].k === k) { x = Z.beats[i]; break; } if (!x) return -1; var u = (Z.t - x.t0) / x.dur; return u <= 1 ? u : -1; }
    function burst(x, y, n, kind, c) { for (var i = 0; i < n; i++) Z.pops.push({ x: x, y: y, vx: (rnd() - 0.5) * 30, vy: -10 - rnd() * 22, t: 0, life: 1 + rnd() * 0.8, kind: kind || 'heart', c: c }); }

    // ---------------------------------------------------------------- one frame
    function frame(dt) {
      Z.t += dt; var t = Z.t;
      Z.talk = Math.max(0, Z.talk - dt); Z.gest = Math.max(0, Z.gest - dt * 1.4); Z.flash = Math.max(0, Z.flash - dt * 0.55);
      Z.blush = Math.max(0, Z.blush - dt); Z.tear = Math.max(0, Z.tear - dt); Z.mad = Math.max(0, Z.mad - dt); Z.shake = Math.max(0, Z.shake - dt);
      if (Z.moodT > 0) { Z.moodT -= dt; if (Z.moodT <= 0 && Z.mood === 'laugh') Z.mood = 'smile'; }
      Z.hold += ((Z.holdT ? 1 : 0) - Z.hold) * Math.min(1, dt * 3.2);
      var lu = Math.max(on('kiss'), on('lean'), on('hug')); Z.leanT = lu >= 0 && lu < 0.78 ? 1 : 0;
      Z.lean += (Z.leanT - Z.lean) * Math.min(1, dt * 3);
      var ku = on('kiss'); Z.eyes = ku > 0.25 && ku < 0.72 ? Math.min(1, (ku - 0.25) * 8) * Math.min(1, (0.72 - ku) * 8) : 0;
      Z.pink = Math.max(ku >= 0 ? Math.sin(clamp(ku, 0, 1) * Math.PI) : 0, Math.max(on('hug'), -1) >= 0 ? Math.sin(on('hug') * Math.PI) * 0.6 : 0);
      if (ku > 0.45 && !Z.kissPop) { Z.kissPop = 1; burst(96, 64, 8, 'heart', '#ff5aa8'); }
      if (ku < 0) Z.kissPop = 0;
      Z.herIn = Math.min(1, Z.herIn + dt / 1.1); if (Z.gone) Z.gone = Math.min(1, Z.gone + dt / 1.4);
      // the waiter comes, stays, goes
      var Wt = Z.waiter, wu = Math.max(on('waiter'), on('food'), on('wine'), on('check'), on('tip'));
      Wt.to = wu >= 0 && wu < 0.78 ? 166 : 236; Wt.x += (Wt.to - Wt.x) * Math.min(1, dt * 3.4);
      if (wu > 0.4 && Wt.tray === 'food') { Z.food = 1; Wt.tray = null; }
      if (wu > 0.4 && Wt.tray === 'check') { Z.check = 1; Wt.tray = null; }
      if (wu > 0.4 && Wt.tray === 'wine') { Z.wine = true; Wt.tray = null; }
      var tu = on('tip'); if (tu > 0.3 && !Z.cash) { Z.cash = 1; } if (tu > 0.45 && !Wt.bang) { Wt.bang = 1; Wt.jump = 1; burst(160, 64, 7, 'cash'); }
      Wt.jump = Math.max(0, Wt.jump - dt * 2.2);
      var pu = on('pay'); if (pu > 0.5) Z.card = 1;
      if (on('check') < 0 && on('pay') < 0 && on('tip') < 0 && Z.check && !(on('waiter') >= 0)) { /* the check stays until something else happens */ }
      Z.phone = on('myphone'); Z.herPhone = on('herphone'); Z.selfie = on('selfie'); Z.cheers = on('cheers'); Z.fry = on('fry'); Z.dance = on('dance'); Z.race = on('race'); Z.spin = on('spin'); Z.music = on('music'); Z.rain = on('rain');
      if (Z.ring) Z.ring = Math.min(1, Z.ring + dt / 0.9); if (Z.ringOn) Z.ringOn = Math.min(1, Z.ringOn + dt / 0.8); if (Z.gift) Z.gift = Math.min(1, Z.gift + dt / 0.8); if (Z.babyMine) Z.babyMine = Math.min(1, Z.babyMine + dt / 1.2);
      if (Z.cheers > 0.45 && !Z.clinked) { Z.clinked = 1; burst(107, TY - 40, 6, 'star', '#fff4c0'); try { HR.Sfx && HR.Sfx.play && HR.Sfx.play('coin'); } catch (e) {} }
      if (Z.cheers < 0) Z.clinked = 0;
      if (Z.flash > 0 && rnd() < 0.3) Z.pops.push({ x: 10 + rnd() * 172, y: 8 + rnd() * 70, vx: 0, vy: 0, t: 0, life: 0.18, kind: 'flash' });
      if (Z.music >= 0 && rnd() < 0.1) Z.pops.push({ x: 40 + rnd() * 112, y: 70, vx: (rnd() - 0.5) * 10, vy: -16, t: 0, life: 1.6, kind: 'note' });
      if (Z.dance >= 0 && rnd() < 0.08) Z.pops.push({ x: 20 + rnd() * 152, y: 60, vx: (rnd() - 0.5) * 10, vy: -14, t: 0, life: 1.6, kind: 'note' });
      if (Z.rain >= 0) for (var q = 0; q < 3; q++) Z.drops.push({ x: rnd() * (W + 40), y: -4, t: 0 });
      if (Z.hold > 0.92 && !Z.holdPop) { Z.holdPop = 1; burst(108, TY + 4, 4, 'heart', '#ff7ab8'); }
      if (Z.hold < 0.5) Z.holdPop = 0;
      if (Z.ringOn > 0.9 && !Z.ringPop) { Z.ringPop = 1; burst(104, TY + 4, 10, 'star', '#fff4c0'); }
      draw();
    }
    function draw() {
      var t = Z.t, shx = Z.shake > 0 ? Math.round(Math.sin(t * 60) * 1.5) : 0, spinX = Z.spin >= 0 ? Math.round(Math.sin(Z.spin * Math.PI) * 60 * Math.sin(Z.spin * Math.PI * 3)) : 0;
      g.setTransform(1, 0, 0, 1, shx, 0);
      // 1. where you are: the venue, a little dimmed so she reads in front of it
      if (lay === 'phone') { g.fillStyle = '#141020'; g.fillRect(0, 0, W, H); }
      else if (bgC) { var bs = lay === 'table' ? 1.6 : lay === 'bed' ? 1.5 : 1.7, bw = bgC.width * bs, bh = bgC.height * bs, fy = lay === 'table' ? TY + 8 : 128, by = Math.round(fy - 70 * bs); g.drawImage(bgC, Math.round((W - bw) / 2 + Math.sin(t * 0.25) * 2 + spinX), by, bw, bh); if (by > 0) { g.fillStyle = shade('#' + '0a0814', 0); g.fillRect(0, 0, W, by); } }
      else { g.fillStyle = '#1a1428'; g.fillRect(0, 0, W, H); }
      g.fillStyle = 'rgba(10,8,20,0.22)'; g.fillRect(-4, 0, W + 8, H);
      if (Z.flash > 0) { g.fillStyle = 'rgba(255,255,255,' + (Z.flash * 0.18 * (Math.floor(t * 12) % 3 === 0 ? 1 : 0.3)) + ')'; g.fillRect(-4, 0, W + 8, H); }
      // her parents across the table, a little further back
      if (folks && lay === 'table') folks.forEach(function (lk, i) { var c = spr(lk, i ? 'dt_flat' : 'dt_smile'); if (!c) return; var s = 1.7, d = S0.bodyDims ? S0.bodyDims(lk) : BD; g.drawImage(c, Math.round((i ? 162 : 30) - c.width * s / 2), Math.round(TY + 6 - d.hipY * s), c.width * s, c.height * s); });
      // 2. the waiter (behind the table)
      var Wt = Z.waiter;
      if (Wt.x < 230 && (lay === 'table' || lay === 'stand')) {
        var wc = spr(waiterLook, Wt.jump > 0.3 ? 'dt_shock' : 'dt_smile'), ws = 2.2, wd = S0.bodyDims ? S0.bodyDims(waiterLook) : BD;
        if (wc) { var wy = Math.round((lay === 'table' ? TY + 14 : 150) - wd.hipY * ws - Wt.jump * 8 * Math.sin(Wt.jump * Math.PI)); g.drawImage(wc, Math.round(Wt.x - wc.width * ws / 2), wy, wc.width * ws, wc.height * ws);
          var trX = Math.round(Wt.x - 22), trY = wy + Math.round((wd.shY + 9) * ws);
          if (Wt.tray) { arm(p, Wt.x - 8, trY + 10, trX + 4, trY + 2, { w: 6, skin: SK[waiterLook.skin], sleeve: '#16161c' }); p.ell(trX, trY, 13, 3, '#b8bcc8'); p.ell(trX, trY - 1, 12, 2, '#dfe2ea');
            if (Wt.tray === 'food') { p.ell(trX - 5, trY - 3, 5, 2, '#f4f0ea'); p.ell(trX + 5, trY - 3, 5, 2, '#f4f0ea'); p.ell(trX - 5, trY - 4, 3, 1, '#8a4a2a'); p.ell(trX + 5, trY - 4, 3, 1, '#c8a040'); }
            else if (Wt.tray === 'check') { p.r(trX - 6, trY - 3, 12, 3, '#18141e'); p.r(trX - 5, trY - 4, 10, 1, '#c9a040'); }
            else if (Wt.tray === 'wine') { p.r(trX - 1, trY - 12, 3, 11, '#3a0a18'); p.r(trX, trY - 15, 1, 3, '#3a0a18'); }
          }
          if (Wt.bang) { g.fillStyle = '#ffd23f'; g.font = 'bold 12px monospace'; if (Wt.jump > 0) g.fillText('!', Math.round(Wt.x) - 2, wy - 4); }
        }
      }
      // 3. her
      var gone = Z.gone, inK = ease(Z.herIn), hx0 = Z.herX + (1 - inK) * 120 - gone * 140 + spinX, bob = Math.round(Math.sin(t * 2.2) * 0.6);
      var dz = Z.dance >= 0 ? Math.sin(Z.dance * Math.PI * 6) * 3 : 0, rz = Z.race >= 0 ? Math.sin(Z.race * Math.PI) : 0;
      var s = (lay === 'table' ? 2 : lay === 'bed' ? 2 : lay === 'phone' ? 1.6 : 2.9) * (1 + 0.45 * ease(Z.lean)) * (1 - 0.55 * rz);
      var hc = PT ? null : spr(herLook, pose()), hy;
      if (PT) {   // v47 her Findr portrait
        var pc = ptImg(), ps = (lay === 'table' ? 1.05 : lay === 'bed' ? 0.95 : lay === 'phone' ? 0.78 : 1.22) * (1 + 0.45 * ease(Z.lean)) * (1 - 0.55 * rz);
        var py = lay === 'table' ? 6 + Z.lean * 12 : lay === 'bed' ? 16 : lay === 'phone' ? 26 : 2 - Z.lean * 22 - rz * 10;
        var px = hx0 - 48 * ps + dz, mp = function (u, v) { return [px + u * ps, py + bob + v * ps]; };
        if (lay === 'phone') { var qx = 56, qy = 10, qw = 80, qh = 124; p.r(qx - 3, qy - 3, qw + 6, qh + 6, '#0a0a0e'); p.r(qx, qy, qw, qh, '#3a3048'); g.save(); g.beginPath(); g.rect(qx, qy, qw, qh); g.clip(); if (bgC) g.drawImage(bgC, qx - 40, qy - 20, 160 * 1.25, 100 * 1.25); if (pc) g.drawImage(pc, Math.round(px), Math.round(py), Math.round(96 * ps), Math.round(120 * ps)); g.restore(); p.r(qx + qw - 22, qy + qh - 32, 18, 26, '#1a1a22'); arm(p, 170, 160, 128, 118, { w: 16, skin: mySkin, sleeve: mySleeve, grip: 1 }); }
        else if (pc) {
          if (lay === 'bed') { var pl = mp(4, 0), pr2 = mp(92, 70); p.r(pl[0], pl[1], pr2[0] - pl[0], pr2[1] - pl[1], '#f4f4f8'); }   // the pillows
          if (o.v === 'chapel') { var a1 = mp(26, 14), a2 = mp(70, 14), a3 = mp(90, 120), a4 = mp(6, 120); p.quad([a1, a2, a3, a4], 'rgba(250,250,255,0.5)'); }   // the veil
          g.globalAlpha = 1 - gone; g.drawImage(pc, Math.round(px), Math.round(py + bob), Math.round(96 * ps), Math.round(120 * ps)); g.globalAlpha = 1;
          if (o.v === 'chapel') { var v1 = mp(30, 18), v2 = mp(66, 18); p.quad([v1, v2, mp(70, 30), mp(26, 30)], 'rgba(250,250,255,0.35)'); p.r(mp(40, 22)[0], mp(40, 22)[1], 16 * ps, 2 * ps, '#ffffff'); }
          if (lay === 'bed') { var bt2 = Math.round(mp(0, 104)[1]); p.quad([[-10, bt2], [W + 10, bt2], [W + 30, H], [-30, H]], '#eef0f6'); p.r(-10, bt2, W + 20, 2, '#ffffff'); g.fillStyle = 'rgba(80,100,140,0.12)'; for (var bq2 = bt2 + 6; bq2 < H; bq2 += 7) g.fillRect(0, bq2, W, 1); }
          if (!gone) {
            if (Z.blush > 0 || Z.hold > 0.8 || Z.ringOn > 0.5) [[37, 59], [59, 59]].forEach(function (c0) { var q = mp(c0[0], c0[1]); p.ell(q[0], q[1], 4 * ps, 2 * ps, 'rgba(255,80,130,0.45)'); });
            if (Z.tear > 0) [[38, 55], [58, 55]].forEach(function (c0, i) { var q = mp(c0[0], c0[1] + ((t * 10 + i * 3) % 9)); p.r(q[0], q[1], Math.max(1, ps), Math.round(2 * ps), '#9ad8ff'); });
            if (Z.herPhone >= 0) { var ph0 = mp(40, 84), sc2 = ps; p.r(ph0[0] - 1, ph0[1] - 1, 18 * sc2 + 2, 26 * sc2 + 2, OL); p.r(ph0[0], ph0[1], 18 * sc2, 26 * sc2, '#1a1a22'); p.r(ph0[0] + sc2, ph0[1] + 2 * sc2, 16 * sc2, 20 * sc2, '#7ac8ff'); var fq = mp(30, 34); g.fillStyle = 'rgba(122,200,255,0.16)'; g.fillRect(Math.round(fq[0]), Math.round(fq[1]), Math.round(36 * ps), Math.round(42 * ps)); var e1 = mp(18, 120), e2 = mp(78, 120); arm(p, e1[0], e1[1], ph0[0] + 2, ph0[1] + 20 * sc2, { w: 7, skin: herSkin, sleeve: herSleeve, grip: 1 }); arm(p, e2[0], e2[1], ph0[0] + 16 * sc2, ph0[1] + 20 * sc2, { w: 7, skin: herSkin, sleeve: herSleeve, grip: 1, flip: 1 }); }
            if (Z.baby && lay === 'bed' && !Z.babyMine) { var bb = mp(48, 100); arm(p, mp(12, 118)[0], mp(12, 118)[1], bb[0] - 10, bb[1] + 2, { w: 7, skin: herSkin, sleeve: herSleeve, grip: 1 }); p.ell(bb[0], bb[1], 15, 8, '#f4d8e0'); p.ell(bb[0] - 6, bb[1] - 2, 6, 5, herSkin); p.r(bb[0] - 8, bb[1] - 3, 1, 1, OL); p.r(bb[0] - 5, bb[1] - 3, 1, 1, OL); arm(p, mp(84, 118)[0], mp(84, 118)[1], bb[0] + 10, bb[1] + 3, { w: 7, skin: herSkin, sleeve: herSleeve, grip: 1, flip: 1 }); }
          }
        }
        if (lay !== 'table' && lay !== 'phone' && lay !== 'bed' && !gone && (Z.hold > 0.01 || Z.dance >= 0)) {   // her hand comes up to meet yours
          var k5 = Z.dance >= 0 ? 1 : ease(Z.hold), sh5 = mp(84, 116); arm(p, sh5[0], H + 10, lerp(sh5[0] + 6, hx0 + 36, k5), lerp(H + 4, H - 14, k5), { w: 9, skin: herSkin, sleeve: herSleeve, flip: 1 });
          if (Z.dance >= 0) { var sh6 = mp(12, 116); arm(p, sh6[0], H + 10, hx0 - 36, H - 14, { w: 9, skin: herSkin, sleeve: herSleeve }); }
        }
        hy = py; Z.ptMap = mp;
      } else if (lay === 'phone') {   // a video call: her in the phone, your thumb on the glass
        var px0 = 56, py0 = 10, pw = 80, ph = 124; p.r(px0 - 3, py0 - 3, pw + 6, ph + 6, '#0a0a0e'); p.r(px0, py0, pw, ph, '#3a3048');
        if (bgC) { g.save(); g.beginPath(); g.rect(px0, py0, pw, ph); g.clip(); g.drawImage(bgC, px0 - 40, py0 - 20, 160 * 1.25, 100 * 1.25); if (hc) g.drawImage(hc, Math.round(96 - hc.width * s / 2), Math.round(py0 + 14 + bob), hc.width * s, hc.height * s); g.restore(); }
        p.r(px0 + pw - 22, py0 + ph - 32, 18, 26, '#1a1a22'); arm(p, 170, 160, 128, 118, { w: 16, skin: mySkin, sleeve: mySleeve, grip: 1 });
      } else if (hc) {
        hy = lay === 'table' || lay === 'bed' ? TY + 10 - BD.hipY * s : 6;
        if (lay !== 'table' && lay !== 'bed' && Z.lean > 0) hy = 6 - Z.lean * 30;
        if (lay === 'table' && Z.lean > 0) hy = TY + 10 - BD.hipY * s + Z.lean * 8;
        if (rz > 0) hy += rz * -10;
        if (lay === 'bed') { p.r(hx0 - 30, hy - 4, 60, 34, '#f4f4f8'); p.r(hx0 - 30, hy + 28, 60, 2, '#dfe2ea'); }   // the pillows
        if (o.v === 'chapel') { var vx = hx0 + dz, vy = hy + bob + (BD.headTop - 1) * s; g.fillStyle = 'rgba(250,250,255,0.55)'; p.quad([[vx - 7 * s, vy], [vx + 7 * s, vy], [vx + 12 * s, vy + 34 * s], [vx - 12 * s, vy + 34 * s]], 'rgba(250,250,255,0.5)'); }   // the veil
        g.globalAlpha = 1 - gone;
        g.drawImage(hc, Math.round(hx0 - hc.width * s / 2 + dz), Math.round(hy + bob), Math.round(hc.width * s), Math.round(hc.height * s));
        g.globalAlpha = 1;
        if (lay === 'bed') { var bt = Math.round(hy + (BD.hipY - 3) * s); p.quad([[-10, bt], [W + 10, bt], [W + 30, H], [-30, H]], '#eef0f6'); p.r(-10, bt, W + 20, 2, '#ffffff'); g.fillStyle = 'rgba(80,100,140,0.12)'; for (var bq = bt + 6; bq < H; bq += 7) g.fillRect(0, bq, W, 1); }   // the blanket
        // her cheeks, her tears, her phone
        var fx0 = hx0 - hc.width * s / 2 + dz + (BD.headX) * s, fy0 = hy + bob + (BD.headTop) * s;
        if ((Z.blush > 0 || Z.hold > 0.8 || Z.ringOn > 0.5) && !gone) { g.fillStyle = 'rgba(255,90,140,0.55)'; g.fillRect(Math.round(fx0 + 2 * s), Math.round(fy0 + 9 * s), Math.round(2 * s), Math.round(s)); g.fillRect(Math.round(fx0 + 10 * s), Math.round(fy0 + 9 * s), Math.round(2 * s), Math.round(s)); }
        if (Z.tear > 0 && !gone) { var ty0 = fy0 + 8 * s + ((t * 14) % (5 * s)); g.fillStyle = '#9ad8ff'; g.fillRect(Math.round(fx0 + 3 * s), Math.round(ty0), Math.max(1, Math.round(s / 2)), Math.round(s)); g.fillRect(Math.round(fx0 + 10 * s), Math.round(ty0 + 2), Math.max(1, Math.round(s / 2)), Math.round(s)); }
        if (Z.herPhone >= 0 && !gone) { var hpx = Math.round(hx0 - 6), hpy = Math.round(fy0 + 17 * s); p.r(hpx - 1, hpy - 1, 14, 22, OL); p.r(hpx, hpy, 12, 20, '#1a1a22'); p.r(hpx + 1, hpy + 2, 10, 15, '#7ac8ff'); g.fillStyle = 'rgba(122,200,255,0.18)'; g.fillRect(Math.round(fx0), Math.round(fy0), Math.round(14 * s), Math.round(14 * s)); arm(p, hx0 - 18, hpy + 30, hpx + 2, hpy + 16, { w: 6, skin: herSkin, sleeve: herSleeve, grip: 1 }); arm(p, hx0 + 18, hpy + 30, hpx + 10, hpy + 16, { w: 6, skin: herSkin, sleeve: herSleeve, grip: 1, flip: 1 }); }
        if (Z.baby && lay === 'bed' && !Z.babyMine) { var bx = Math.round(hx0), byy = Math.round(hy + (BD.shY + 10) * s); arm(p, hx0 - 22, byy + 16, bx - 8, byy + 4, { w: 6, skin: herSkin, sleeve: herSleeve, grip: 1 }); p.ell(bx, byy, 13, 7, '#f4d8e0'); p.ell(bx - 5, byy - 2, 5, 4, herSkin); p.r(bx - 7, byy - 3, 1, 1, OL); p.r(bx - 4, byy - 3, 1, 1, OL); arm(p, hx0 + 22, byy + 16, bx + 8, byy + 5, { w: 6, skin: herSkin, sleeve: herSleeve, grip: 1, flip: 1 }); }
      }
      // 4. the table between you
      if (lay === 'table') {
        p.quad([[8, TY], [184, TY], [216, H], [-24, H]], top[0]);
        p.quad([[8, TY], [184, TY], [185, TY + 1], [7, TY + 1]], shade(top[0], 0.25));
        if (top[2]) for (var k2 = -3; k2 <= 3; k2++) { g.fillStyle = 'rgba(0,0,0,0.12)'; for (var yy = TY + 2; yy < H; yy += 1) { var u2 = (yy - TY) / (H - TY), xx = 96 + k2 * (26 + u2 * 16); g.fillRect(Math.round(xx), yy, 1, 1); } }
        else { g.fillStyle = 'rgba(0,0,0,0.06)'; for (var y3 = TY + 4; y3 < H; y3 += 6) g.fillRect(0, y3, W, 1); }
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, H - 5, W, 5);
        // the candle and its light
        if (o.v !== 'kitchen' && o.v !== 'family') { var fl = Math.sin(t * 17) * 0.5 + Math.sin(t * 7.3) * 0.5; g.fillStyle = 'rgba(255,200,120,' + (0.1 + fl * 0.03) + ')'; p.disc(60, TY - 4, 14, 'rgba(255,190,110,0.12)'); p.r(57, TY - 6, 6, 9, '#f4ead8'); p.r(57, TY - 6, 1, 9, '#d8ccb8'); p.r(59, TY - 9 - Math.round(fl), 2, 3, '#ffd23f'); p.r(59, TY - 8 - Math.round(fl), 2, 1, '#ff8a3a'); }
        // plates, food, glasses
        p.ell(96, TY + 7, 14, 3, '#c8c4bc'); p.ell(96, TY + 6, 13, 2.4, '#fbf9f4');
        p.ell(96, TY + 32, 28, 7, '#c8c4bc'); p.ell(96, TY + 31, 26, 6, '#fbf9f4'); p.ell(96, TY + 31, 18, 4, '#eeeae2');
        if (Z.food) {
          if (food === 'sushi') { [-8, 0, 8].forEach(function (d) { p.r(96 + d - 2, TY + 4, 5, 3, '#f4f0ea'); p.r(96 + d - 2, TY + 3, 5, 1, '#f08a5a'); }); [-14, 0, 14].forEach(function (d) { p.r(96 + d - 4, TY + 27, 9, 5, '#f4f0ea'); p.r(96 + d - 4, TY + 26, 9, 2, '#f08a5a'); p.r(96 + d - 4, TY + 29, 9, 1, '#1a2a1a'); }); }
          else if (food === 'pasta') { p.ell(96, TY + 5, 7, 2, '#e8c860'); p.ell(96, TY + 29, 14, 4, '#e8c860'); p.ell(92, TY + 28, 3, 2, '#c43020'); p.ell(101, TY + 30, 3, 2, '#c43020'); }
          else { p.ell(93, TY + 5, 5, 2, '#7a3a22'); p.ell(101, TY + 5, 3, 1.5, '#5a9a3a'); p.ell(90, TY + 29, 11, 4, '#7a3a22'); p.ell(90, TY + 28, 9, 2, '#9a5a32'); p.ell(106, TY + 30, 6, 3, '#5a9a3a'); }
        }
        if (Z.fry >= 0 || /fr(y|ies)/.test(Z.lastText || '')) for (var f2 = 0; f2 < 7; f2++) p.r(84 + f2 * 4, TY + 26 + (f2 % 3), 2, 6, '#f0c848');
        if (Z.check) { p.r(120, TY + 24, 22, 13, '#18141e'); p.r(121, TY + 25, 20, 1, '#c9a040'); if (Z.card) { p.r(126, TY + 21, 12, 7, '#2a2a34'); p.r(127, TY + 22, 10, 1, '#c9a040'); } }
        if (Z.cash) { for (var c3 = 0; c3 < 4; c3++) p.r(146, TY + 27 - c3 * 2, 18, 4, c3 % 2 ? '#3a8a4a' : '#4aa85a'); p.r(150, TY + 22, 10, 2, '#e8f4e0'); }
        if (Z.gift) { var gy = Math.round(TY + 18 - 6 * ease(Z.gift)); p.r(84, gy, 24, 14, o.k === 'baby' ? '#f4f0ea' : '#c4302b'); p.r(94, gy, 4, 14, '#ffd23f'); p.r(84, gy + 5, 24, 3, '#ffd23f'); if (o.k === 'baby') { p.r(87, gy - 4, 7, 4, '#ff5a4e'); p.r(98, gy - 4, 7, 4, '#ff5a4e'); p.r(87, gy - 1, 7, 1, '#fff'); p.r(98, gy - 1, 7, 1, '#fff'); } }
        // her glass and yours (they come up for a toast)
        var cu = Z.cheers >= 0 ? Math.sin(clamp(Z.cheers, 0, 1) * Math.PI) : 0;
        if (Z.wine) { glass(p, lerp(124, 102, cu), lerp(TY + 4, TY - 26, cu), 1, true); }
        // her hands on the table (and the one you hold)
        if (!Z.gone && Z.herPhone < 0) {
          var hw = PT ? 15 : 7, hl = PT ? [hx0 - 36, TY + 1] : [hx0 - 15, TY + 2], hr2 = PT ? [hx0 + 36, TY + 1] : [hx0 + 15, TY + 2], hlh = [hx0 - hw, TY + 9], hrh = [lerp(hx0 + hw, hx0 + 11, Z.hold), lerp(TY + 9, TY + 13, Z.hold)];
          if (cu > 0.05) hrh = [lerp(hx0 + 8, 102, cu), lerp(TY + 8, TY - 24, cu)];
          if (Z.fry >= 0) { var fu = Math.sin(Z.fry * Math.PI); hlh = [lerp(hx0 - 7, 90, fu), lerp(TY + 8, TY + 26, fu)]; }
          arm(p, hl[0], hl[1], hlh[0], hlh[1], { w: PT ? 8 : 6, skin: herSkin, sleeve: herSleeve });
          arm(p, hr2[0], hr2[1], hrh[0], hrh[1], { w: PT ? 8 : 6, skin: herSkin, sleeve: herSleeve, flip: 1 });
          if (Z.ringOn > 0.6) { p.r(Math.round(hrh[0]) - 1, Math.round(hrh[1]) - 1, 2, 2, '#ffd23f'); if (Math.floor(t * 4) % 2) p.star(hrh[0], hrh[1] - 3, '#ffffff', 1); }
        }
      }
      if (lay === 'side') { p.quad([[0, 118], [W, 112], [W, H], [0, H]], '#2a2440'); }
      // 5. you: your hands at the bottom of the picture
      var gest = Math.sin(Z.gest * Math.PI) * 4, base = lay === 'table' ? 1 : 0;
      var L0 = [26, H + 18], R0 = [168, H + 18];
      var Lh = base ? [58, TY + 30 - gest * 0.3] : [40, H + 14], Rh = base ? [136, TY + 30 - gest] : [152, H + 14];
      if (lay === 'bed') { Lh = [44, H - 8]; Rh = [148, H - 8]; }
      // hold her hand: across the table, or to her side when you are standing
      if (Z.hold > 0.01) { var tgt = lay === 'table' ? [hx0 + 11, TY + 14] : PT ? [hx0 + 40, H - 12] : [hx0 + (BD.sx + 2) * s * 0.9, Math.min(H - 6, (hy || 12) + (BD.hipY + 2) * s)]; Rh = [lerp(Rh[0], tgt[0], ease(Z.hold)), lerp(Rh[1], tgt[1], ease(Z.hold))]; }
      var cuM = Z.cheers >= 0 ? Math.sin(clamp(Z.cheers, 0, 1) * Math.PI) : 0;
      if (cuM > 0.01) Rh = [lerp(Rh[0], 116, cuM), lerp(Rh[1], TY - 16, cuM)];
      if (Z.ring > 0 && !(Z.ringOn > 0)) Rh = [lerp(Rh[0], 100, ease(Z.ring)), lerp(Rh[1], lay === 'table' ? TY + 34 : 122, ease(Z.ring))];
      if (Z.ringOn > 0) Rh = [lerp(Rh[0], lay === 'table' ? hx0 + 12 : hx0 + 14, ease(Z.ringOn)), lerp(Rh[1], lay === 'table' ? TY + 16 : 104, ease(Z.ringOn))];
      if (Z.phone >= 0) { var ph2 = Math.sin(clamp(Z.phone, 0, 1) * Math.PI); Lh = [lerp(Lh[0], 58, Math.min(1, ph2 * 2)), lerp(Lh[1], 96, Math.min(1, ph2 * 2))]; }
      if (Z.selfie >= 0) { var su = Math.sin(clamp(Z.selfie, 0, 1) * Math.PI); Rh = [lerp(Rh[0], 150, Math.min(1, su * 2)), lerp(Rh[1], 40, Math.min(1, su * 2))]; if (Z.selfie > 0.45 && Z.selfie < 0.52) Z.flash = 0.6; }
      var tpu = on('tip'), pyu = on('pay'), cku = on('check');
      if (tpu >= 0) { var u3 = Math.sin(clamp(tpu, 0, 0.5) * Math.PI); Rh = [lerp(Rh[0], 154, u3), lerp(Rh[1], TY + 24, u3)]; }
      if (pyu >= 0 || (cku > 0.5 && /grab/.test(Z.lastText || ''))) { var u4 = Math.sin(clamp(pyu >= 0 ? pyu : 0.5, 0, 1) * Math.PI); Rh = [lerp(Rh[0], 132, u4), lerp(Rh[1], TY + 26, u4)]; }
      if (Z.babyMine) { var bu = ease(Z.babyMine); Lh = [lerp(Lh[0], 80, bu), lerp(Lh[1], 112, bu)]; Rh = [lerp(Rh[0], 114, bu), lerp(Rh[1], 112, bu)]; }
      if (Z.dance >= 0 && lay !== 'table') { var du = Math.min(1, Z.dance * 4), dyy = PT ? H - 16 : 96, dxx = PT ? 42 : 18; Lh = [lerp(Lh[0], hx0 - dxx + dz, du), lerp(Lh[1], dyy, du)]; Rh = [lerp(Rh[0], hx0 + dxx + dz, du), lerp(Rh[1], dyy, du)]; }
      if (Z.babyMine) { p.ell(97, 104 - 4 * ease(Z.babyMine), 16, 9, '#f4d8e0'); p.ell(92, 101, 6, 5, herSkin); p.r(90, 100, 1, 1, OL); p.r(94, 100, 1, 1, OL); }
      if (lay !== 'phone') {
        // the glass in your hand when you toast
        if (cuM > 0.01) glass(p, Rh[0] - 3, Rh[1] - 4, 1.4, Z.wine);
        else if (Z.wine && lay === 'table') glass(p, 156, TY + 26, 1.4, true);
        arm(p, L0[0], L0[1], Lh[0], Lh[1], { w: 15, skin: mySkin, sleeve: mySleeve, grip: Z.babyMine > 0 || Z.phone >= 0 });
        if (Z.phone >= 0) { var mpx = Math.round(Lh[0] - 4), mpy = Math.round(Lh[1] - 44); p.r(mpx - 1, mpy - 1, 30, 50, OL); p.r(mpx, mpy, 28, 48, '#1a1a22'); p.r(mpx + 2, mpy + 4, 24, 38, '#f4f1ff'); p.r(mpx + 4, mpy + 8, 16, 6, '#ff5aa8'); p.r(mpx + 4, mpy + 16, 18, 4, '#d8d4e8'); p.r(mpx + 4, mpy + 22, 12, 4, '#d8d4e8'); p.heart(mpx + 20, mpy + 30, '#ff5aa8'); }
        arm(p, R0[0], R0[1], Rh[0], Rh[1], { w: 15, skin: mySkin, sleeve: mySleeve, flip: 1, grip: Z.ring > 0 || Z.selfie >= 0 || cuM > 0.01 });
        if (Z.selfie >= 0) { p.r(Rh[0] - 10, Rh[1] - 30, 22, 34, OL); p.r(Rh[0] - 9, Rh[1] - 29, 20, 32, '#2a2a34'); p.r(Rh[0] + 4, Rh[1] - 26, 3, 3, '#8ac8ff'); }
        if (Z.ring > 0 && !(Z.ringOn > 0.5)) { var rx = Math.round(Rh[0] - 2), ry = Math.round(Rh[1] - 16); p.r(rx - 10, ry, 20, 10, '#7a0a1e'); p.r(rx - 10, ry - 7, 20, 7, '#5a0614'); p.r(rx - 8, ry - 5, 16, 4, '#2a0208'); p.r(rx - 8, ry + 2, 16, 3, '#2a0208'); p.disc(rx, ry + 1, 3, '#ffd23f'); p.disc(rx, ry + 1, 1, '#7a0a1e'); p.r(rx - 1, ry - 3, 3, 2, '#e8f8ff'); if (Math.floor(t * 5) % 2) p.star(rx + 1, ry - 5, '#ffffff', 2); }
      }
      // 6. the air: hearts, sparkles, notes, flashes, rain
      Z.pops = Z.pops.filter(function (q) { q.t += 1 / 30; return q.t < q.life; });
      Z.pops.forEach(function (q) {
        var x = q.x + q.vx * q.t, y = q.y + q.vy * q.t + (q.kind === 'cash' ? 30 * q.t * q.t : 0), a = 1 - q.t / q.life;
        g.globalAlpha = Math.max(0, a);
        if (q.kind === 'heart') p.heart(x, y, q.c || '#ff5aa8'); else if (q.kind === 'star') p.star(x, y, q.c || '#fff', 2);
        else if (q.kind === 'cash') { p.r(x - 3, y - 2, 7, 4, '#4aa85a'); p.r(x - 1, y - 1, 3, 2, '#e8f4e0'); }
        else if (q.kind === 'note') { p.r(x, y - 6, 1, 7, '#fff4c0'); p.r(x - 2, y, 3, 2, '#fff4c0'); p.r(x + 1, y - 6, 3, 1, '#fff4c0'); }
        else if (q.kind === 'flash') { p.disc(x, y, 3, '#ffffff'); p.star(x, y, '#ffffff', 6); }
        g.globalAlpha = 1;
      });
      if (Z.drops.length) { g.fillStyle = 'rgba(180,210,255,0.6)'; Z.drops = Z.drops.filter(function (d) { d.t += 1 / 30; d.y += 7; d.x -= 2; g.fillRect(Math.round(d.x), Math.round(d.y), 1, 4); return d.y < H; }); }
      if (Z.pink > 0) { g.fillStyle = 'rgba(255,90,168,' + (Z.pink * 0.22) + ')'; g.fillRect(-4, 0, W + 8, H); }
      // your eyes close (the kiss)
      if (Z.eyes > 0) { var e = Math.round(Z.eyes * H / 2); g.fillStyle = '#0a0610'; g.fillRect(-4, 0, W + 8, e); g.fillRect(-4, H - e, W + 8, e); }
      // a soft vignette
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(-4, 0, W + 8, 2); g.fillRect(-4, H - 2, W + 8, 2);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    var raf = 0, last = 0, alive = true;
    function loop(ts) {
      if (!alive) return; raf = requestAnimationFrame(loop);
      if (!cv.isConnected) { stop(); return; }
      var dt = last ? Math.min(0.1, (ts - last) / 1000) : 1 / 30; if (dt < 1 / 34) return; last = ts;
      try { frame(dt); } catch (e) { if (window.console) console.warn('datepov', e); stop(); }
    }
    function stop() { alive = false; cancelAnimationFrame(raf); }
    raf = requestAnimationFrame(loop);
    try { frame(1 / 30); } catch (e) {}
    if (o.k === 'first') beat('arrive');
    var api = {
      el: cv, BEATS: BEATS,
      beat: beat,
      line: function (l) {
        if (!l) return; var who = l[0], tx = String(l[1] || ''); Z.lastText = tx;
        var b = l[2] || null;
        if (!b) for (var i = 0; i < CUES.length; i++) if (CUES[i][0].test(tx)) { b = CUES[i][1]; break; }
        if (b === 'ring' && o.k !== 'propose') b = null;
        if (who === 'her') { Z.talk = clamp(tx.length * 0.045, 0.8, 2.6); if (MADW.test(tx)) { Z.mad = 3; } else if (/YES|!|haha|😂/.test(tx)) { Z.mood = 'laugh'; Z.moodT = 1.4; } else if (/sorry|not ready/i.test(tx)) Z.tear = 2.5; }
        if (who === 'me') Z.gest = 1;
        if (b === 'hand' && Z.hold > 0.5) b = null;
        if (b) beat(b);
        // the check stays on the table until you pay or tip; the ring box until she answers
        if (/^(yes|i love you)/i.test(tx) && Z.ring) { Z.ringOn = 0.001; }
      },
      react: function (d, tag) {
        d = +d || 0;
        if (d >= 9) { Z.mood = tag === 'funny' ? 'laugh' : 'fond'; Z.moodT = tag === 'funny' ? 1.6 : 0; if (tag !== 'funny') Z.blush = 2.2; burst(96, 40, 3, 'heart', '#ff7ab8'); }
        else if (d >= 3) Z.mood = 'smile'; else if (d >= 0) Z.mood = 'smirk';
        else if (d <= -8) { Z.mood = 'mad'; Z.mad = 2.5; } else { Z.mood = 'sorry'; }
      },
      mood: function (m) { Z.mood = m; },
      stop: stop
    };
    return api;
  }
  HR.DatePOV = { mount: mount, BEATS: BEATS, LAYOUT: LAYOUT, P: P, arm: arm, glass: glass };
})();
