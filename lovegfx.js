// Hardwood Rise — HR.LoveGfx (v46): the pictures of the dating side of the game, painted as pixel art like everything
// else: the Findr profile photos (a head-and-shoulders portrait of each celebrity, 96x120, in front of where she works),
// and the places you take her (160x100 backdrops). Everything is drawn pixel by pixel into a buffer (no soft edges),
// outlined in the game's near-black, and shown blown up with image-rendering: pixelated.
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hx(c) { if (typeof c === 'number') return c; c = String(c || '#000').replace('#', ''); if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2]; return parseInt(c, 16) || 0; }
  function mix(a, b, k) { a = hx(a); b = hx(b); var r = ((a >> 16) & 255) * (1 - k) + ((b >> 16) & 255) * k, g = ((a >> 8) & 255) * (1 - k) + ((b >> 8) & 255) * k, bl = (a & 255) * (1 - k) + (b & 255) * k; return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl); }
  function dk(c, k) { return mix(c, 0x120a18, k == null ? 0.3 : k); }
  function lt(c, k) { return mix(c, 0xffffff, k == null ? 0.3 : k); }
  function css(c) { return '#' + ('000000' + (hx(c) >>> 0).toString(16)).slice(-6); }
  var OL = 0x1a1220;

  // ------------------------------------------------------------------ a pixel buffer
  function Buf(w, h) { this.w = w; this.h = h; this.d = new Int32Array(w * h).fill(-1); }
  Buf.prototype.s = function (x, y, c) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.d[y * this.w + x] = c; };
  Buf.prototype.g = function (x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1; return this.d[y * this.w + x]; };
  Buf.prototype.rect = function (x, y, w, h, c) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.s(x + i, y + j, c); };
  Buf.prototype.ell = function (cx, cy, rx, ry, c, mask) { for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { var dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1 && (!mask || mask(x, y))) this.s(x, y, c); } };
  Buf.prototype.poly = function (pts, c, mask) {
    var minY = Infinity, maxY = -Infinity, i; for (i = 1; i < pts.length; i += 2) { minY = Math.min(minY, pts[i]); maxY = Math.max(maxY, pts[i]); }
    for (var y = Math.floor(minY); y <= Math.ceil(maxY); y++) { var yy = y + 0.5, xs = [];
      for (i = 0; i < pts.length; i += 2) { var x1 = pts[i], y1 = pts[i + 1], x2 = pts[(i + 2) % pts.length], y2 = pts[(i + 3) % pts.length]; if ((y1 <= yy && y2 > yy) || (y2 <= yy && y1 > yy)) xs.push(x1 + (yy - y1) / (y2 - y1) * (x2 - x1)); }
      xs.sort(function (a, b) { return a - b; });
      for (var k = 0; k + 1 < xs.length; k += 2) for (var x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) if (!mask || mask(x, y)) this.s(x, y, c); }
  };
  Buf.prototype.line = function (x0, y0, x1, y1, c, t) { var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2; for (var i = 0; i <= n; i++) { var x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (t > 1) this.rect(Math.round(x - (t - 1) / 2), Math.round(y - (t - 1) / 2), t, t, c); else this.s(x, y, c); } };
  Buf.prototype.over = function (o, ox, oy) { for (var y = 0; y < o.h; y++) for (var x = 0; x < o.w; x++) { var c = o.d[y * o.w + x]; if (c !== -1) this.s(x + (ox || 0), y + (oy || 0), c); } };
  Buf.prototype.has = function (x, y) { return this.g(x, y) !== -1; };
  // a 1px outline around everything drawn in this buffer (outside the shape)
  Buf.prototype.outline = function (c) { var add = []; for (var y = 0; y < this.h; y++) for (var x = 0; x < this.w; x++) if (this.g(x, y) === -1 && (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1))) add.push(x, y); for (var i = 0; i < add.length; i += 2) this.s(add[i], add[i + 1], c); };
  Buf.prototype.canvas = function () {
    var c = document.createElement('canvas'); c.width = this.w; c.height = this.h; var g = c.getContext('2d'), im = g.createImageData(this.w, this.h);
    for (var i = 0; i < this.d.length; i++) { var v = this.d[i]; if (v === -1) continue; im.data[i * 4] = (v >> 16) & 255; im.data[i * 4 + 1] = (v >> 8) & 255; im.data[i * 4 + 2] = v & 255; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); return c;
  };
  // vertical gradient, ordered-dithered between bands
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function grad(b, x0, y0, w, h, cols) {
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var t = y / Math.max(1, h - 1) * (cols.length - 1), i = Math.min(cols.length - 2, Math.floor(t)), f = t - i, th = (BAYER[((y + y0) & 3) * 4 + ((x + x0) & 3)] + 0.5) / 16;
      b.s(x0 + x, y0 + y, f > th ? hx(cols[i + 1]) : hx(cols[i]));
    }
  }

  // ------------------------------------------------------------------ the people
  var SKIN = [0xf6d7c3, 0xeab894, 0xd29a6a, 0xb07446, 0x8a5634, 0x5e3a24];
  var EYES = { brown: 0x5a3418, dark: 0x2a1810, hazel: 0x7a6a2a, green: 0x3a7a4a, blue: 0x3a6ab0, gray: 0x6a7a8a, amber: 0xa0661a };
  // lk: { skin 0-5, hair (style), hc (hair colour), eye, lip, top (style), tc (top colour), acc: 'hoops'|'studs'|'drops'|'none', neck: 'chain'|'pearls'|'choker'|'none', shades, mole, liner, bg }
  function portrait(lk, o) {
    o = o || {};
    var key = 'pt:' + JSON.stringify(lk) + ':' + (o.mood || '') + ':' + (o.noBg ? 1 : 0);
    if (CACHE[key]) return CACHE[key];
    var W = 96, H = 120, out = new Buf(W, H), r = rng(hash(key));
    if (!o.noBg) background(out, lk.bg || 'stage', lk, r);
    var ch = new Buf(W, H), sk = SKIN[clamp(lk.skin | 0, 0, 5)], skD = mix(sk, 0x5a2030, 0.22), skDD = mix(sk, 0x3a1424, 0.4), skL = lt(sk, 0.18);
    var hc = hx(lk.hc || '#2a1a12'), hD = dk(hc, 0.35), hL = lt(hc, 0.28), style = lk.hair || 'long';
    var cx = 48;
    // the hair behind the head and shoulders
    hairBack(ch, style, hc, hD, hL, r);
    // neck and shoulders, then the top
    ch.poly([42, 70, 54, 70, 55, 86, 41, 86], sk);
    ch.rect(42, 78, 12, 3, skD);
    ch.ell(cx, 122, 41, 34, sk);
    top(ch, lk.top || 'strap', hx(lk.tc || '#c8304a'), sk, skD, r);
    // the head: the cranium and the jaw
    var face = function (x, y) { return true; };
    ch.ell(cx, 47, 15.5, 19, sk); ch.poly([33, 50, 35.5, 63, 42, 72, 48, 75, 54, 72, 60.5, 63, 63, 50], sk);
    ch.ell(32.5, 54, 2.5, 4, sk); ch.ell(63.5, 54, 2.5, 4, sk);   // ears
    ch.s(32, 54, skD); ch.s(64, 54, skD);
    // the light comes from the left: a shadow down the right side of the face, under the jaw
    for (var y = 30; y < 76; y++) for (var x = 49; x < 66; x++) { var c = ch.g(x, y); if (c !== sk) continue; if (ch.g(x + 2, y) !== sk && ch.g(x + 2, y) !== skD) ch.s(x, y, skD); }
    for (x = 40; x < 57; x++) { if (ch.g(x, 77) === sk || ch.g(x, 76) === sk) { ch.s(x, 76, skD); ch.s(x, 77, skD); } }
    ch.rect(36, 40, 3, 6, skL); ch.s(37, 46, skL);
    // the face
    var mood = o.mood || lk.mood || 'smile';
    features(ch, lk, sk, skD, skDD, hc, mood, r);
    // hair in front
    hairFront(ch, style, hc, hD, hL, r);
    // jewelry
    accessories(ch, lk, sk, r);
    ch.outline(OL);
    out.over(ch, 0, 0);
    if (o.noBg) { var cv0 = out.canvas(); CACHE[key] = cv0; return cv0; }
    // a soft light rim on the left edge of the silhouette
    var cv = out.canvas(); CACHE[key] = cv; return cv;
  }
  var CACHE = {};
  function features(b, lk, sk, skD, skDD, hc, mood, r) {
    var eye = EYES[lk.eye] || EYES.brown, lip = hx(lk.lip || '#c43a5a'), lipD = dk(lip, 0.3), lipL = lt(lip, 0.35), brow = mix(hc, 0x1a1010, 0.45), liner = 0x1a1018;
    // brows: arched
    [[37, 45, -1], [59, 45, 1]].forEach(function (e) {
      var x0 = e[0], y0 = e[1], s = e[2];
      for (var i = -4; i <= 4; i++) { var y = y0 - (Math.abs(i + s * 1) < 2 ? 1 : 0) + (i * s > 3 ? 1 : 0);
        // v47 moods for the date view: mad pulls the inner ends down, sad lifts them
        if (mood === 'mad') y += i * s > 1 ? -1 : i * s < -1 ? 1 : 0; else if (mood === 'sad') y += i * s > 1 ? 1 : i * s < -1 ? -1 : 0;
        b.s(x0 + i, y, brow); if (Math.abs(i) < 3) b.s(x0 + i, y + 1, mix(brow, sk, 0.4)); }
    });
    // eyes: almond, an iris, a light, a lash line with a wing
    [[39, 51, -1], [57, 51, 1]].forEach(function (e) {
      var x = e[0], y = e[1], s = e[2];
      if (mood === 'closed' || mood === 'laugh') {   // v47 eyes shut: a curved lash line
        for (var q = -4; q <= 4; q++) b.s(x + q, y + (Math.abs(q) < 3 ? (mood === 'laugh' ? -1 : 1) : 0), liner);
        b.s(x + s * 5, y - 1, liner); return;
      }
      b.rect(x - 3, y - 1, 7, 3, 0xf6f2ee); b.s(x - 4, y, 0xf6f2ee); b.s(x + 4, y, 0xf6f2ee);
      b.rect(x - 1, y - 1, 3, 3, eye); b.s(x, y, 0x0e0810); b.s(x - 1, y - 1, 0xffffff);
      for (var i = -4; i <= 4; i++) b.s(x + i, y - 2, liner);
      b.s(x + s * 5, y - 2, liner); b.s(x + s * 6, y - 3, liner); if (lk.liner) { b.s(x + s * 7, y - 4, liner); b.s(x + s * 5, y - 3, liner); }
      b.s(x - 3, y - 3, liner); b.s(x - 1, y - 3, liner); b.s(x + 1, y - 3, liner); b.s(x + 3, y - 3, liner);   // lashes
      b.s(x - 3, y + 2, skD); b.s(x - 2, y + 2, mix(skD, liner, 0.3)); b.s(x + 2, y + 2, mix(skD, liner, 0.3)); b.s(x + 3, y + 2, skD);
      if (lk.shadowC) { for (var j = -3; j <= 3; j++) b.s(x + j, y - 4, mix(hx(lk.shadowC), sk, 0.45)); }
    });
    // nose: a shadow down one side, the tip, the nostrils
    for (var y = 53; y < 59; y++) b.s(50, y, skD);
    b.s(49, 59, skD); b.s(46, 60, skDD); b.s(50, 60, skDD); b.s(47, 60, skD); b.s(48, 58, mix(sk, 0xffffff, 0.25));
    // blush
    [[37, 59], [59, 59]].forEach(function (p) { b.ell(p[0], p[1], 3.2, 1.6, mix(sk, 0xff6a7a, 0.28)); });
    // lips
    var ly = 66;
    if (mood === 'shock') { b.ell(48, ly + 1, 2.2, 2.6, lipD); b.ell(48, ly + 1, 1.2, 1.6, 0x5a1a24); }
    else if (mood === 'open' || mood === 'laugh') {
      b.poly([42, ly, 48, ly - 1.5, 54, ly, 52, ly + 4, 44, ly + 4], lipD); b.rect(44, ly + 1, 8, 2, 0x5a1a24); b.rect(44, ly + 1, 8, 1, 0xf6f2ee); b.rect(45, ly + 3, 6, 1, lip); b.s(47, ly + 4, lipL);
    } else {
      var up = mood === 'smile' || mood === 'closed' ? 1 : 0, sm = mood === 'smirk';
      for (var x = 43; x <= 53; x++) { var d = Math.abs(x - 48), yy = ly - (d === 1 ? 1 : 0) + (d >= 5 && !up ? 0 : 0); b.s(x, yy, lipD); }
      b.s(48, ly, lipD); b.s(47, ly - 1, lip); b.s(49, ly - 1, lip);
      for (x = 44; x <= 52; x++) { b.s(x, ly + 1, lip); if (x > 44 && x < 52) b.s(x, ly + 2, lip); }
      b.s(46, ly + 1, lipL); b.s(47, ly + 1, lipL);
      b.s(43, ly + (up ? -1 : 1), lipD); b.s(53, ly + (up || sm ? -1 : 1), lipD); if (sm) b.s(54, ly - 2, lipD);
      for (x = 45; x <= 51; x++) b.s(x, ly + 3, skD);
    }
    if (lk.mole) b.s(lk.mole > 0 ? 55 : 41, lk.mole > 0 ? 63 : 58, skDD);
    if (lk.freck) for (var k = 0; k < 9; k++) b.s(38 + (k * 7) % 21, 56 + (k * 3) % 4, mix(sk, 0x7a4a2a, 0.35));
  }
  // the hair: the back part (behind the head and shoulders) and the front (the top, a part or bangs, what frames the face)
  function strands(b, x0, y0, w, h, c, d, l, step, ok) {
    for (var y = y0; y < y0 + h; y++) for (var x = x0; x < x0 + w; x++) { if (!ok(x, y)) continue; var k = (x * 7 + Math.floor(y / 6)) % step; b.s(x, y, k === 0 ? d : k === Math.floor(step / 2) && (y % 9) < 4 ? l : c); }
  }
  function hairBack(b, st, c, d, l, r) {
    var m = new Buf(96, 120);
    if (st === 'long' || st === 'bangs' || st === 'wavy' || st === 'braids') {
      var len = st === 'braids' ? 112 : 106;
      m.ell(48, 44, 24, 24, 1); m.poly([25, 44, 71, 44, 74, len, 22, len], 1);
      if (st === 'wavy') { m.ell(24, 80, 6, 14, 1); m.ell(72, 80, 6, 14, 1); m.ell(22, 98, 5, 10, 1); m.ell(74, 98, 5, 10, 1); }
    } else if (st === 'curly') { for (var i = 0; i < 26; i++) { var a = i / 26 * Math.PI * 2; m.ell(48 + Math.cos(a) * 26, 54 + Math.sin(a) * 30, 9, 9, 1); } m.ell(48, 54, 28, 34, 1); }
    else if (st === 'afro') { for (i = 0; i < 22; i++) { a = i / 22 * Math.PI * 2; m.ell(48 + Math.cos(a) * 27, 42 + Math.sin(a) * 24, 8, 8, 1); } m.ell(48, 42, 29, 27, 1); }
    else if (st === 'bob') { m.ell(48, 46, 23, 24, 1); m.poly([25, 46, 71, 46, 70, 74, 26, 74], 1); }
    else if (st === 'pony') { m.ell(48, 44, 18, 21, 1); m.ell(70, 52, 6, 10, 1); m.poly([66, 52, 76, 52, 74, 96, 68, 98], 1); }
    else if (st === 'bun' || st === 'pixie' || st === 'buns2') { m.ell(48, 44, 17.5, 21, 1); }
    var mask = function (x, y) { return m.has(x, y); };
    if (st === 'braids') { for (var y = 0; y < 120; y++) for (var x = 0; x < 96; x++) if (mask(x, y)) { var col = Math.floor((x - 2) / 3) % 2, k = (y + (col ? 2 : 0)) % 4; b.s(x, y, (x % 3) === 0 ? d : k === 0 ? d : k === 1 ? l : c); } }
    else if (st === 'curly' || st === 'afro') { var rr = rng(hash(st + c)); for (y = 0; y < 120; y++) for (x = 0; x < 96; x++) if (mask(x, y)) { var q = rr(); b.s(x, y, q < 0.18 ? d : q < 0.27 ? l : c); } }
    else strands(b, 0, 0, 96, 120, dk(c, 0.12), d, l, 5, mask);
  }
  function hairFront(b, st, c, d, l, r) {
    var cap = new Buf(96, 120);
    if (st === 'afro' || st === 'curly') {
      cap.ell(48, 33, 18, 9, 1); cap.poly([30, 34, 66, 34, 64, 40, 54, 36, 42, 36, 32, 40], 1);
      var rr = rng(hash('f' + st + c)); for (var y = 0; y < 60; y++) for (var x = 0; x < 96; x++) if (cap.has(x, y)) { var q = rr(); b.s(x, y, q < 0.2 ? d : q < 0.3 ? l : c); }
      if (st === 'curly') { for (var i = 0; i < 5; i++) b.ell(33 + (i % 2), 40 + i * 6, 3, 3.5, i % 2 ? d : c); for (i = 0; i < 5; i++) b.ell(63 - (i % 2), 40 + i * 6, 3, 3.5, i % 2 ? d : c); }
      return;
    }
    // the cap over the top of the head
    cap.ell(48, 37, 17.5, 13, 1);
    var part = st === 'bangs' || st === 'bob' ? 0 : st === 'pixie' ? 14 : 6;
    if (st === 'bangs' || st === 'bob') cap.poly([30.5, 38, 65.5, 38, 65, 44, 31, 44], 1);
    else { cap.poly([31, 38, 48 - part + 2, 31, 38, 44, 32, 52], 1); cap.poly([65, 38, 48 - part + 2, 31, 60, 42, 64.5, 52], 1); }
    if (st === 'pixie') cap.poly([32, 36, 60, 30, 64, 40, 50, 38, 36, 44], 1);
    strands(b, 0, 0, 96, 60, c, d, l, 4, function (x, y) { return cap.has(x, y); });
    // the part line and the sheen
    if (part && st !== 'pixie') for (y = 26; y < 34; y++) b.s(48 - part + 2 + (y - 26) * 0.2, y, d);
    for (x = 36; x < 44; x++) b.s(x, 30 + Math.round((x - 36) * 0.15), l);
    if (st === 'bangs' || st === 'bob') for (x = 31; x <= 65; x++) { if ((x % 4) === 0) b.s(x, 44, d); b.s(x, 45, (x % 3) ? d : c); }
    // strands down the sides of the face
    if (st === 'long' || st === 'bangs' || st === 'wavy' || st === 'bob' || st === 'braids') {
      var end = st === 'bob' ? 72 : 88;
      for (y = 40; y < end; y++) { var w0 = y < 50 ? 3 : y < 66 ? 4 : 5, wob = st === 'wavy' ? Math.round(Math.sin(y / 4) * 1.5) : 0;
        for (x = 0; x < w0; x++) { b.s(30 - x + wob, y, x === 0 ? d : c); b.s(66 + x + wob, y, x === 0 ? d : c); }
        if (st === 'braids' && y % 4 === 0) { b.s(29 + wob, y, l); b.s(67 + wob, y, l); } }
    }
    if (st === 'bun') { b.ell(48, 21, 9, 7.5, c); b.ell(46, 19, 3, 2, l); for (i = 0; i < 4; i++) b.s(42 + i * 4, 24, d); }
    if (st === 'buns2') { b.ell(33, 25, 7, 6.5, c); b.ell(63, 25, 7, 6.5, c); b.s(31, 23, l); b.s(61, 23, l); b.s(36, 28, d); b.s(66, 28, d); }
    if (st === 'pony') { b.rect(62, 44, 4, 3, d); }
  }
  // what she's wearing on top
  function top(b, st, c, sk, skD, r) {
    var cd = dk(c, 0.3), cl = lt(c, 0.3), body = function (x, y) { return b.g(x, y) !== -1; };
    var shoulders = new Buf(96, 120); shoulders.ell(48, 122, 41, 34, 1);
    var on = function (x, y) { return shoulders.has(x, y); };
    var paint = function (fn) { for (var y = 86; y < 120; y++) for (var x = 0; x < 96; x++) if (on(x, y) && fn(x, y)) b.s(x, y, x > 60 ? cd : x < 30 ? cl : c); };
    if (st === 'strap') { paint(function (x, y) { return y >= 100 - Math.abs(x - 48) * 0.05; }); b.line(37, 100, 35, 89, cd, 1); b.line(59, 100, 61, 89, cd, 1); for (var x = 38; x < 59; x++) b.s(x, 100, cl); }
    else if (st === 'off') { paint(function (x, y) { return y >= 97; }); for (x = 8; x < 88; x++) if (on(x, 97)) b.s(x, 97, cl); }
    else if (st === 'turtle') { paint(function () { return true; }); b.poly([41, 76, 55, 76, 56, 88, 40, 88], c); for (var y = 77; y < 88; y += 2) b.line(41, y, 55, y, cd, 1); }
    else if (st === 'vneck') { paint(function (x, y) { return y > 96 - Math.max(0, 9 - Math.abs(x - 48)) * 1.4 || Math.abs(x - 48) > 9; }); }
    else if (st === 'blazer') {
      paint(function () { return true; }); var inner = 0x14121a;
      b.poly([40, 86, 48, 106, 56, 86], sk); b.poly([40, 86, 47, 106, 44, 110, 34, 92], cl); b.poly([56, 86, 49, 106, 52, 110, 62, 92], cd);
      void inner;
    }
    else if (st === 'hoodie') { paint(function () { return true; }); b.ell(48, 90, 14, 6, cd); b.line(44, 92, 43, 104, 0xf4f0ea, 1); b.line(52, 92, 53, 104, 0xf4f0ea, 1); }
    else if (st === 'sequin') { paint(function (x, y) { return y >= 98; }); b.line(38, 98, 36, 88, cd, 1); b.line(58, 98, 60, 88, cd, 1); for (var i = 0; i < 40; i++) { var px = 12 + Math.floor(r() * 72), py = 99 + Math.floor(r() * 20); if (on(px, py)) b.s(px, py, r() < 0.5 ? 0xffffff : cl); } }
    else if (st === 'corset') { paint(function (x, y) { return y >= 96 + Math.abs(x - 48) * 0.08; }); for (y = 100; y < 120; y += 3) { b.s(46, y, cl); b.s(50, y, cl); } b.line(48, 98, 48, 120, cd, 1); }
    else paint(function () { return true; });
  }
  function accessories(b, lk, sk, r) {
    var gold = 0xf2c84a, gD = 0xb08a2a, silver = 0xe8ecf4;
    var m = lk.metal === 'silver' ? silver : gold, mD = lk.metal === 'silver' ? 0x9aa0ae : gD;
    if (lk.acc === 'hoops') [[31, 60], [65, 60]].forEach(function (p) { for (var a = 0; a < 16; a++) { var t = a / 16 * Math.PI * 2; b.s(p[0] + Math.cos(t) * 3, p[1] + 3 + Math.sin(t) * 3.5, a < 8 ? m : mD); } });
    else if (lk.acc === 'studs') [[32, 58], [64, 58]].forEach(function (p) { b.s(p[0], p[1], 0xffffff); b.s(p[0] + 1, p[1], 0xbfe8ff); });
    else if (lk.acc === 'drops') [[32, 58], [64, 58]].forEach(function (p) { b.s(p[0], p[1], m); b.s(p[0], p[1] + 1, mD); b.ell(p[0], p[1] + 4, 1.4, 2.2, lk.gem ? hx(lk.gem) : 0xffffff); });
    if (lk.neck === 'chain') for (var x = 40; x <= 56; x++) b.s(x, 84 + Math.round(Math.pow((x - 48) / 8, 2) * -3 + 3), x % 2 ? m : mD);
    else if (lk.neck === 'pearls') for (x = 40; x <= 56; x += 2) { var y = 84 + Math.round(-Math.pow((x - 48) / 8, 2) * 3 + 3); b.s(x, y, 0xfff8ee); b.s(x + 1, y, 0xd8d0c4); }
    else if (lk.neck === 'choker') { for (x = 42; x <= 54; x++) b.s(x, 79, 0x1a1218); b.s(48, 80, m); }
    else if (lk.neck === 'pendant') { for (x = 41; x <= 55; x++) b.s(x, 84 + Math.round(-Math.pow((x - 48) / 7, 2) * 3 + 3), m); b.ell(48, 89, 1.6, 2, lk.gem ? hx(lk.gem) : 0xffffff); }
    if (lk.shades) { var sc = hx(lk.shades); b.rect(33, 27, 11, 5, sc); b.rect(52, 27, 11, 5, sc); b.rect(44, 28, 8, 1, 0x1a1218); b.s(35, 28, 0xffffff); b.s(54, 28, 0xffffff); }
  }

  // ------------------------------------------------------------------ backgrounds (where she works)
  function stars(b, r, n, col, y1) { for (var i = 0; i < n; i++) b.s(Math.floor(r() * b.w), Math.floor(r() * (y1 || b.h)), col || 0xfff6dc); }
  function background(b, kind, lk, r) {
    var W = b.w, H = b.h, ac = hx(lk.bgc || lk.tc || '#c8304a');
    var BG = {
      stage: function () { grad(b, 0, 0, W, H, ['#14081e', mix(ac, 0x14081e, 0.6), '#2a0f2e']); for (var i = 0; i < 4; i++) { var x0 = 8 + i * 26; b.poly([x0, 0, x0 + 6, 0, x0 + 24, H, x0 - 12, H], mix(ac, 0xffffff, 0.15), function (x, y) { return (x + y) % 3 === 0; }); } stars(b, r, 26, 0xffe6f0); },
      studio: function () { grad(b, 0, 0, W, H, ['#1a1426', '#2a2038']); for (var x = 0; x < W; x += 8) for (var y = 4; y < H; y += 8) b.rect(x + 1, y, 6, 6, ((x + y) / 8) % 2 ? 0x2e2440 : 0x262036); b.ell(80, 20, 10, 10, mix(ac, 0xffffff, 0.3)); b.ell(80, 20, 6, 6, 0xfff0d8); },
      graffiti: function () { grad(b, 0, 0, W, H, ['#3a3a44', '#2a2a32']); for (var y = 0; y < H; y += 6) for (var x = (y / 6) % 2 ? -6 : 0; x < W; x += 12) b.rect(x, y, 11, 5, ((x + y) % 5) ? 0x4a4450 : 0x544c5a); b.ell(18, 26, 16, 10, ac); b.ell(80, 70, 14, 12, 0x2ec4b6); b.ell(14, 90, 10, 14, 0xffd23f); },
      club: function () { grad(b, 0, 0, W, H, ['#0a0614', '#1e0a2a', '#0a0614']); for (var i = 0; i < 6; i++) b.line(48, -10, i * 20 - 4, H, i % 2 ? ac : 0x2ec4b6, 1); stars(b, r, 40, 0xff7ad8); },
      carpet: function () { grad(b, 0, 0, W, H, ['#1a1a22', '#262630']); for (var i = 0; i < 9; i++) { var x = 6 + (i * 37) % 86, y = 6 + (i * 23) % 50; b.ell(x, y, 3, 3, 0xffffff); b.ell(x, y, 6, 6, 0x7a7a90, function (xx, yy) { return (xx + yy) % 2 === 0; }); } b.rect(0, 96, W, 24, 0xa01a2a); b.rect(0, 96, W, 2, 0xc8304a); },
      tvset: function () { grad(b, 0, 0, W, H, ['#10264a', '#1d3f74']); b.rect(0, 70, W, 50, 0x0a1426); for (var x = 4; x < W; x += 14) b.rect(x, 74, 8, 6, 0x2a5aa0); b.ell(20, 22, 12, 12, mix(ac, 0xffffff, 0.2), function (x, y) { return (x + y) % 2; }); },
      mic: function () { grad(b, 0, 0, W, H, ['#2a1010', '#4a1a1a']); for (var x = 0; x < W; x += 6) b.rect(x, 0, 3, H, 0x5a2020); b.ell(48, 10, 40, 30, 0xfff0c8, function (x, y) { return (x + y) % 3 === 0; }); },
      runway: function () { grad(b, 0, 0, W, H, ['#0e0e12', '#22222a']); b.poly([36, 40, 60, 40, 96, 120, 0, 120], 0xe8e4ec); b.poly([36, 40, 60, 40, 62, 44, 34, 44], 0xffffff); stars(b, r, 30, 0xffffff, 40); },
      atelier: function () { grad(b, 0, 0, W, H, ['#efe6da', '#d8cbb8']); for (var i = 0; i < 5; i++) b.line(10 + i * 20, 0, 10 + i * 20, H, 0xc8b8a0, 1); b.ell(14, 70, 9, 20, ac); b.ell(84, 66, 8, 18, 0x2a2a30); b.rect(13, 50, 2, 6, 0x6a4a2a); },
      ringlight: function () { grad(b, 0, 0, W, H, ['#ffd6e8', '#f6b8d8']); for (var a = 0; a < 80; a++) { var t = a / 80 * Math.PI * 2; b.s(48 + Math.cos(t) * 40, 52 + Math.sin(t) * 40, 0xffffff); b.s(48 + Math.cos(t) * 41, 52 + Math.sin(t) * 41, 0xffffff); } b.rect(4, 6, 14, 10, 0xffffff); b.rect(6, 8, 10, 6, 0xff6aa8); },
      gamer: function () { grad(b, 0, 0, W, H, ['#120a2a', '#1a0e3a']); for (var x = 0; x < W; x += 2) b.s(x, 24, 0x6a3aff); for (x = 0; x < W; x += 2) b.s(x, 25, 0xff3ad8); b.rect(70, 50, 22, 40, 0x2a1a4a); for (var y = 54; y < 88; y += 4) b.rect(72, y, 18, 2, (y / 4) % 2 ? 0x3aff9a : 0x6a3aff); },
      pool: function () { grad(b, 0, 0, W, 60, ['#5ab8f0', '#a8e0ff']); grad(b, 0, 60, W, 60, ['#1ab0d8', '#0a7ab0']); for (var i = 0; i < 18; i++) b.rect(Math.floor(r() * 90), 62 + Math.floor(r() * 56), 6, 1, 0xbff0ff); b.rect(84, 20, 3, 40, 0x7a5a30); b.ell(85, 18, 12, 6, 0x2a8a3a); },
      tennis: function () { grad(b, 0, 0, W, 40, ['#8ac8f0', '#c8e8ff']); b.rect(0, 40, W, 80, 0x2a6ab0); b.rect(0, 40, W, 2, 0xffffff); b.line(0, 80, W, 80, 0xffffff, 1); b.line(48, 40, 48, 120, 0xffffff, 1); b.ell(14, 24, 4, 4, 0xd8f040); },
      track: function () { grad(b, 0, 0, W, 50, ['#3a6aa8', '#8ab8e0']); b.rect(0, 50, W, 70, 0xc85a3a); for (var y = 56; y < 120; y += 12) b.rect(0, y, W, 1, 0xf4e8e0); stars(b, r, 8, 0xffffff, 40); },
      court: function () { grad(b, 0, 0, W, 60, ['#1a1430', '#2a2048']); for (var y = 60; y < H; y++) for (var x = 0; x < W; x++) b.s(x, y, (Math.floor(x / 12) + (y % 4 === 0 ? 1 : 0)) % 2 ? 0xc88a4a : 0xb87a3a); b.rect(0, 60, W, 2, 0xf4f0e8); },
      kitchen: function () { grad(b, 0, 0, W, H, ['#f4efe6', '#e4dccd']); for (var x = 0; x < W; x += 8) for (var y = 30; y < 70; y += 6) b.rect(x, y, 7, 5, 0xffffff); b.rect(0, 70, W, 50, 0x3a3a42); b.rect(6, 6, 20, 16, 0xc8a070); b.ell(78, 18, 10, 10, 0x8a8a94); },
      books: function () { grad(b, 0, 0, W, H, ['#3a2a1e', '#2a1e14']); for (var row = 0; row < 4; row++) { b.rect(0, 26 + row * 28, W, 3, 0x6a4a2e); for (var x = 0, i = 0; x < W; i++) { var w = 3 + Math.floor(r() * 4), h = 16 + Math.floor(r() * 7); b.rect(x, 26 + row * 28 - h, w, h, [0x8a2a22, 0x2a4a7a, 0xd8c8a0, 0x3a6a3a, 0xc89a3a, 0x5a3a5a][i % 6]); x += w + 1; } } },
      ballet: function () { grad(b, 0, 0, W, H, ['#2a1424', '#5a2a48', '#2a1424']); for (var x = 0; x < W; x += 5) b.rect(x, 0, 3, H, 0x6a2a4a); b.ell(48, 0, 46, 40, 0xffe8f0, function (x, y) { return (x + y) % 3 === 0; }); },
      skyline: function () { grad(b, 0, 0, W, H, ['#0a0a24', '#2a1a4a', '#c86a5a']); for (var i = 0, x = 0; x < W; i++) { var w = 8 + Math.floor(r() * 10), h = 30 + Math.floor(r() * 50); b.rect(x, H - h, w, h, 0x14102a); for (var k = 0; k < 14; k++) if (r() < 0.5) b.s(x + 1 + Math.floor(r() * (w - 2)), H - h + 2 + Math.floor(r() * (h - 4)), 0xffd88a); x += w + 1; } stars(b, r, 20, 0xffffff, 40); }
    };
    (BG[kind] || BG.skyline)();
  }

  // v72 her job's backdrop on its own (figdraw.js paints her in front of it)
  function backdrop(lk) { var k = 'bd:' + lk.bg + ':' + (lk.bgc || lk.tc); if (CACHE[k]) return CACHE[k]; var b = new Buf(96, 120); background(b, lk.bg || 'stage', lk, rng(hash(k))); return (CACHE[k] = b.canvas()); }

  // ------------------------------------------------------------------ the places you take her (160x100)
  var VENUES = {
    rooftop: { name: 'Rooftop dinner', sky: ['#0a0a24', '#3a1a4a', '#d86a4a'], floor: 0x3a3038 },
    sushi: { name: 'Omakase counter', wall: 0x3a2a1e, floor: 0x2a1e14 },
    bowling: { name: 'Bowling alley', wall: 0x1a1430, floor: 0xc89a5a },
    gallery: { name: 'Art gallery', wall: 0xf2eee6, floor: 0xb8a890 },
    beach: { name: 'Beach at sunset', sky: ['#3a3a8a', '#d86a7a', '#f8c070'], floor: 0xe8d0a0 },
    arcade: { name: 'Arcade', wall: 0x140a2a, floor: 0x1a1030 },
    premiere: { name: 'Movie premiere', wall: 0x1a1a22, floor: 0xa01a2a },
    studio: { name: 'Recording studio', wall: 0x1e1828, floor: 0x2a2430 },
    runway: { name: 'Fashion show', wall: 0x0e0e12, floor: 0xe8e4ec },
    kitchen: { name: 'Her kitchen', wall: 0xf4efe6, floor: 0x8a6a4a },
    court: { name: 'Empty gym', wall: 0x1a1430, floor: 0xc88a4a },
    track: { name: 'The track', sky: ['#3a6aa8', '#8ab8e0', '#cde4f4'], floor: 0xc85a3a },
    yacht: { name: 'A yacht', sky: ['#2a5aa8', '#8ac0f0', '#f8e8c0'], floor: 0xf4ece0 },
    paris: { name: 'Paris at night', sky: ['#0a0a2a', '#1a1a4a', '#4a3a6a'], floor: 0x4a4a54 },
    home: { name: 'Your place', wall: 0x3a3040, floor: 0x6a4a32 },
    gala: { name: 'The gala', wall: 0x2a1a1a, floor: 0x3a2a20 },
    chapel: { name: 'The wedding', sky: ['#f8e8d8', '#f4d8c8', '#e8c8b8'], floor: 0xf4f0ea },
    hospital: { name: 'The hospital', wall: 0xe8f0f4, floor: 0xc8d4dc },
    courtside: { name: 'Courtside', wall: 0x14102a, floor: 0xc88a4a },
    phone: { name: 'A phone call', wall: 0x1a1428, floor: 0x241c34 },
    family: { name: 'Her parents\' house', wall: 0xe8d8c0, floor: 0x8a5a3a },
    museum: { name: 'Natural history museum', wall: 0x2a2a34, floor: 0x5a5a64 }
  };
  function venue(kind, seed) {
    var key = 'v:' + kind + ':' + (seed || 0); if (CACHE[key]) return CACHE[key];
    var V = VENUES[kind] || VENUES.rooftop, W = 160, H = 100, b = new Buf(W, H), r = rng(hash(key)), fy = 70;
    if (V.sky) grad(b, 0, 0, W, fy, V.sky); else grad(b, 0, 0, W, fy, [css(mix(V.wall, 0x000000, 0.25)), css(V.wall)]);
    for (var y = fy; y < H; y++) for (var x = 0; x < W; x++) b.s(x, y, ((x >> 3) + (y >> 2)) % 2 ? V.floor : dk(V.floor, 0.12));
    b.rect(0, fy, W, 1, lt(V.floor, 0.25));
    var P = {
      rooftop: function () { stars(b, r, 30, 0xffffff, 30); for (var i = 0, x = 0; x < W; i++) { var w = 8 + Math.floor(r() * 12), h = 14 + Math.floor(r() * 32); b.rect(x, fy - h, w, h, 0x1a142e); for (var k = 0; k < 10; k++) if (r() < 0.6) b.s(x + 1 + Math.floor(r() * (w - 2)), fy - h + 2 + Math.floor(r() * (h - 3)), 0xffd88a); x += w + 1; } for (x = 0; x < W; x++) { var yy = 8 + Math.round(Math.sin(x / 26) * 4 + 4); b.s(x, yy, 0x3a3a3a); if (x % 9 === 0) { b.s(x, yy + 1, 0xffe8a0); b.s(x, yy + 2, 0xffc860); } } b.rect(0, fy - 6, W, 6, 0x2a2430); },
      sushi: function () { for (var x = 0; x < W; x += 20) { b.rect(x + 2, 6, 14, 22, 0xf4e8d0); b.rect(x + 8, 6, 2, 22, 0x8a6a4a); } b.rect(0, 52, W, 18, 0xc8a070); b.rect(0, 52, W, 2, 0xe8c890); for (var i = 0; i < 5; i++) b.ell(30 + i * 26, 50, 6, 2, i % 2 ? 0xff8a6a : 0xf4f0ea); },
      bowling: function () { for (var i = 0; i < 4; i++) { b.poly([20 + i * 36, fy, 40 + i * 36, fy, 60 + i * 36, H, 0 + i * 36, H], 0xd8aa6a); } for (i = 0; i < 6; i++) b.ell(70 + (i % 3) * 5, 50 + Math.floor(i / 3) * 4, 1.5, 3, 0xffffff); for (var x = 0; x < W; x += 2) b.s(x, 20, (x / 2) % 3 ? 0xff3ad8 : 0x3ad8ff); },
      gallery: function () { [[10, 14, 30, 24, 0x3a6ab0], [56, 10, 44, 34, 0xd86a4a], [116, 16, 32, 26, 0x3a8a5a]].forEach(function (f) { b.rect(f[0] - 2, f[1] - 2, f[2] + 4, f[3] + 4, 0xc8a040); b.rect(f[0], f[1], f[2], f[3], f[4]); b.ell(f[0] + f[2] / 2, f[1] + f[3] / 2, f[2] / 4, f[3] / 4, lt(f[4], 0.4)); b.ell(f[0] + f[2] / 2, 4, 6, 3, 0xfff8e0, function (x, y) { return (x + y) % 2; }); }); },
      beach: function () { b.ell(110, fy - 4, 18, 18, 0xffd890); b.rect(0, fy - 12, W, 12, 0x3a5ab0); for (var i = 0; i < 20; i++) b.rect(Math.floor(r() * W), fy - 11 + Math.floor(r() * 10), 8, 1, 0xf8c880); b.rect(18, 20, 3, 50, 0x7a5a30); b.ell(20, 18, 16, 6, 0x2a7a3a); },
      arcade: function () { for (var i = 0; i < 5; i++) { var x = 8 + i * 32; b.rect(x, 18, 22, 52, 0x2a1a4a); b.rect(x + 3, 22, 16, 14, [0x3aff9a, 0xff3ad8, 0x3ad8ff, 0xffd23f, 0xff6a3a][i]); b.rect(x + 2, 40, 18, 4, 0x4a3a6a); } for (var x2 = 0; x2 < W; x2 += 2) b.s(x2, 10, (x2 / 2) % 2 ? 0xff3ad8 : 0x3aff9a); },
      premiere: function () { for (var i = 0; i < 14; i++) { var x = 6 + (i * 37) % 150, y = 6 + (i * 19) % 40; b.ell(x, y, 2, 2, 0xffffff); } b.rect(0, 30, W, 3, 0xc8a040); for (var x = 0; x < W; x += 16) b.rect(x, 34, 2, 36, 0xc8a040); },
      studio: function () { b.rect(10, 30, 60, 26, 0x2a2a30); for (var i = 0; i < 24; i++) b.rect(12 + i * 2.4, 34 + (i % 3) * 6, 1, 4, i % 2 ? 0xff6a3a : 0x3ad8ff); b.rect(100, 10, 50, 44, 0x0a0a10); b.rect(104, 14, 42, 36, 0x2a3a5a); b.rect(124, 20, 2, 20, 0x8a8a94); b.ell(125, 20, 4, 5, 0x4a4a54); },
      runway: function () { b.poly([60, fy, 100, fy, 160, H, 0, H], 0xf4f0f8); stars(b, r, 40, 0xffffff, fy - 10); for (var x = 0; x < W; x += 6) b.ell(x, fy - 4, 3, 5, 0x2a2a34); },
      kitchen: function () { for (var x = 0; x < W; x += 8) for (var y = 26; y < 50; y += 6) b.rect(x, y, 7, 5, 0xffffff); b.rect(0, 50, W, 20, 0x3a3a42); b.rect(0, 50, W, 3, 0xd8d4cc); b.ell(40, 48, 8, 3, 0x8a8a94); b.rect(110, 6, 40, 18, 0xbfe0f0); },
      court: function () { b.rect(60, 10, 40, 26, 0xffffff); b.rect(76, 30, 8, 8, 0xff6a2a); b.rect(78, 36, 4, 34, 0x8a8a94); for (var x = 0; x < W; x += 3) b.s(x, fy + 14, 0xf4f0e8); },
      track: function () { for (var y = fy + 4; y < H; y += 8) b.rect(0, y, W, 1, 0xf4e8e0); b.rect(0, 40, W, 30, 0x3a7a3a); b.rect(0, 30, W, 10, 0x8a8a94); },
      yacht: function () { b.rect(0, 44, W, 26, 0x2a6ab0); for (var i = 0; i < 24; i++) b.rect(Math.floor(r() * W), 46 + Math.floor(r() * 22), 6, 1, 0xbfe0ff); b.rect(0, fy - 4, W, 4, 0xb08a5a); for (var x = 0; x < W; x += 10) b.rect(x, fy - 14, 2, 10, 0xe8e8f0); b.rect(0, fy - 14, W, 2, 0xe8e8f0); },
      paris: function () { stars(b, r, 30, 0xffffff, 40); b.poly([118, fy, 128, 10, 138, fy], 0x3a2a3a); b.poly([122, fy, 128, 40, 134, fy], 0x5a4a5a); for (var y = 14; y < fy; y += 6) b.s(128, y, 0xffd88a); for (var x = 0; x < 100; x += 14) b.rect(x, 40, 12, 30, 0x2a2440); for (x = 0; x < 100; x += 14) for (var y2 = 44; y2 < 68; y2 += 6) b.rect(x + 3, y2, 2, 3, 0xffd88a); },
      home: function () { b.rect(20, 14, 60, 36, 0x0a0a20); for (var i = 0; i < 16; i++) b.s(22 + Math.floor(r() * 56), 16 + Math.floor(r() * 32), 0xffd88a); b.rect(100, 20, 44, 26, 0x14141a); b.rect(102, 22, 40, 22, 0x2a3a6a); b.rect(10, 52, 80, 18, 0x4a4a5a); },
      gala: function () { b.ell(80, 6, 20, 6, 0xfff0c8); for (var i = 0; i < 12; i++) b.s(62 + i * 3, 12 + (i % 3), 0xffffff); for (var x = 0; x < W; x += 26) { b.ell(x + 12, 56, 10, 4, 0xf4f0ea); b.rect(x + 11, 46, 2, 8, 0xc8a040); } },
      chapel: function () { for (var x = 0; x < W; x += 20) { b.rect(x + 8, 10, 4, 60, 0xffffff); b.ell(x + 10, 10, 6, 4, 0xffffff); } for (var i = 0; i < 30; i++) b.ell(Math.floor(r() * W), 16 + Math.floor(r() * 40), 2, 2, r() < 0.5 ? 0xffb8c8 : 0xffffff); b.rect(70, 60, 20, 10, 0xffffff); },
      hospital: function () { b.rect(10, 10, 40, 28, 0xbfe0f0); b.rect(28, 10, 2, 28, 0xffffff); b.rect(110, 20, 40, 40, 0xf4f4f4); b.rect(126, 26, 8, 2, 0xd83a3a); b.rect(129, 23, 2, 8, 0xd83a3a); },
      courtside: function () { for (var y = 0; y < 50; y += 4) for (var x = (y / 4) % 2 * 3; x < W; x += 6) b.ell(x, y + 2, 2, 2, [0x8a3a4a, 0x3a4a8a, 0xd8b080, 0x4a2a1a][(x + y) % 4]); b.rect(0, 50, W, 6, 0x2a2a44); },
      phone: function () { for (var i = 0; i < 8; i++) b.rect(10 + i * 18, 8, 12, 18, 0x2a2240); },
      family: function () { b.rect(16, 12, 30, 24, 0xc8a070); b.rect(18, 14, 26, 20, 0x8ab0d0); b.rect(100, 18, 20, 14, 0x8a6a4a); b.rect(124, 14, 16, 18, 0x8a6a4a); b.rect(0, 52, W, 18, 0x6a4a32); b.ell(60, 50, 16, 3, 0xf4f0ea); },
      museum: function () { b.rect(60, 18, 50, 4, 0xe8e0d0); b.rect(70, 22, 4, 30, 0xe8e0d0); b.rect(96, 22, 4, 30, 0xe8e0d0); b.ell(84, 30, 24, 8, 0xe8e0d0, function (x, y) { return (x + y) % 2; }); b.rect(0, 0, W, 4, 0x3a3a44); }
    };
    if (P[kind]) P[kind]();
    var cv = b.canvas(); CACHE[key] = cv; return cv;
  }
  // her body for the 3D world and the date scenes: the game's sprite of a woman (look.mom), in her colours
  var SP_HAIR = { long: 'long', bangs: 'long', wavy: 'long', bob: 'long', pony: 'long', bun: 'puffs', buns2: 'puffs', pixie: 'long', braids: 'braids', curly: 'afro', afro: 'afro' };
  function bodyLook(lk, h) {
    return { heightIn: h || 67, weightLb: 130, skin: clamp(lk.skin | 0, 0, 5), hair: SP_HAIR[lk.hair] || 'long', hairColor: css(hx(lk.hc || '#2a1a12')), beard: false,
      mom: { top: css(hx(lk.tc || '#c8304a')), bot: css(hx(lk.bot || '#1d1c2b')) } };
  }
  HR.LoveGfx = { portrait: portrait, backdrop: backdrop, venue: venue, VENUES: VENUES, bodyLook: bodyLook, SKIN: SKIN, css: css, Buf: Buf };
})();
