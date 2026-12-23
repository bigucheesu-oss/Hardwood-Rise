// Hardwood Rise — HR.Fig (v72, Shine: "her arms and in general just look weird. I want a full revamp, new animations. I
// want the girls to actually look pretty other than their face and have different body sizes").
// The people you date, drawn as whole women instead of a head on a box: a posable figure with a real torso, jointed arms,
// hands with fingers, legs, a face whose every part moves on its own, hair that sways, and clothes that sit on the body.
// Nothing here is a stored picture. Every pixel is shaded from the shape under it (light from the upper left, six tones a
// colour, tones shift toward plum in the shade), so any body, any outfit and any pose comes out lit the same way.
//
//   Fig.make(lk, seed)             a woman: her look (Findr's lk), plus a body type, a face shape, eyes, a nose, a mouth
//   Fig.render(f, pose, opt)       -> canvas, W x H, chin at (CX, CY). pose = numbers (see REST); every one can be tweened
//   Fig.portrait(f, opt)           her Findr picture: a pose, an outfit and the place behind her
//   Fig.arm(buf, ...) Fig.hand()   the same arms and hands, for yours at the bottom of the date view
//
// Units are pixels: 46 from chin to crown, about seven and a half heads tall. y goes down from the chin.
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hx(c) { if (typeof c === 'number') return c; c = String(c || '#000').replace('#', ''); if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2]; return parseInt(c, 16) || 0; }
  function mix(a, b, k) { var r = ((a >> 16) & 255) * (1 - k) + ((b >> 16) & 255) * k, g = ((a >> 8) & 255) * (1 - k) + ((b >> 8) & 255) * k, l = (a & 255) * (1 - k) + (b & 255) * k; return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(l); }
  function css(c) { return '#' + ('000000' + (hx(c) >>> 0).toString(16)).slice(-6); }
  function lum(c) { return (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255; }
  function n1(x) { var i = Math.floor(x), f = x - i, a = Math.sin(i * 127.1) * 43758.5453, b = Math.sin((i + 1) * 127.1) * 43758.5453; a -= Math.floor(a); b -= Math.floor(b); f = f * f * (3 - 2 * f); return a + (b - a) * f; }

  var SKIN = [0xf8d9c4, 0xeebd98, 0xd8a070, 0xb87b4c, 0x8f5a38, 0x65402a];
  // six tones: 0 the deepest shade .. 3 the colour itself .. 5 the light on it
  function ramp(c, kind) {
    c = hx(c); var L = lum(c), sh = kind === 'skin' ? mix(mix(c, 0x000000, 0.62), 0x6a1838, 0.34) : mix(mix(c, 0x000000, 0.72), 0x2a1250, 0.36);
    var hi = kind === 'skin' ? (L > 0.55 ? 0xfff2e2 : 0xffd2a0) : 0xfff4ec, a = L < 0.12 ? 0.20 : 0.16;
    return [mix(c, sh, 0.78), mix(c, sh, 0.52), mix(c, sh, 0.25), c, mix(c, hi, a), mix(c, hi, a * 2.5)];
  }
  var TH = [0.10, 0.32, 0.55, 0.885, 0.972];
  function tone(l, T) { T = T || TH; return l < T[0] ? 0 : l < T[1] ? 1 : l < T[2] ? 2 : l < T[3] ? 3 : l < T[4] ? 4 : 5; }
  var LX = -0.46, LY = -0.50, LZ = 0.734;

  // ------------------------------------------------------------------ the buffer: a colour and a part number per pixel
  function Buf(w, h) { this.w = w; this.h = h; this.d = new Int32Array(w * h); this.p = new Uint8Array(w * h); this.part = 1; this.cv = null; this.clear(); }
  Buf.prototype.clear = function () { this.d.fill(-1); this.p.fill(0); this.part = 1; };
  Buf.prototype.s = function (x, y, c) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; var i = y * this.w + x; this.d[i] = c; this.p[i] = this.part; };
  Buf.prototype.on = function (x, y, c) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; var i = y * this.w + x; if (this.d[i] !== -1) this.d[i] = c; };   // only over what is there
  Buf.prototype.g = function (x, y) { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.d[y * this.w + x]; };
  Buf.prototype.tint = function (x, y, c, k) { var v = this.g(x, y); if (v !== -1) this.on(x, y, mix(v, c, k)); };
  Buf.prototype.next = function (n) { this.part = n || Math.min(250, this.part + 1); return this.part; };
  // soft lines where one part lies over another, a dark tinted line round the outside
  Buf.prototype.finish = function (ol) {
    var w = this.w, h = this.h, d = this.d, p = this.p, x, y, i, out = [];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; var me = p[i];
      if (d[i] === -1) {
        var nb = x > 0 && d[i - 1] !== -1 ? d[i - 1] : x < w - 1 && d[i + 1] !== -1 ? d[i + 1] : y > 0 && d[i - w] !== -1 ? d[i - w] : y < h - 1 && d[i + w] !== -1 ? d[i + w] : -1;
        if (nb !== -1) out.push(i, mix(mix(nb, 0x000000, 0.72), ol == null ? 0x1a1024 : ol, 0.55));
      } else {
        var m = Math.max(x > 0 && d[i - 1] !== -1 ? p[i - 1] : 0, x < w - 1 && d[i + 1] !== -1 ? p[i + 1] : 0, y > 0 && d[i - w] !== -1 ? p[i - w] : 0, y < h - 1 && d[i + w] !== -1 ? p[i + w] : 0);
        if (m > me && !this.soft[me * 256 + m]) out.push(i, mix(d[i], 0x2a0e26, 0.42));
      }
    }
    for (i = 0; i < out.length; i += 2) d[out[i]] = out[i + 1];
  };
  Buf.prototype.soft = {};   // pairs of parts with no line between them
  Buf.prototype.canvas = function (into) {
    var c = into || document.createElement('canvas'); if (c.width !== this.w || c.height !== this.h) { c.width = this.w; c.height = this.h; }
    var g = c.getContext('2d'), im = this.im && this.im.width === this.w ? this.im : (this.im = g.createImageData(this.w, this.h)), a = new Uint32Array(im.data.buffer), d = this.d;
    for (var i = 0; i < d.length; i++) { var v = d[i]; a[i] = v === -1 ? 0 : (0xff000000 | ((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255)) >>> 0; }
    g.putImageData(im, 0, 0); return c;
  };

  // ------------------------------------------------------------------ round things: an arm, a finger, a lock of hair
  // pts: [[x, y, r], ...] a smooth run of circles; mat(t 0..1 along, u -1..1 across, x, y) -> a ramp (or null to skip)
  function spline(P, n) {
    if (P.length < 3) { var q = []; for (var j = 0; j <= n; j++) { var k = j / n; q.push([lerp(P[0][0], P[1][0], k), lerp(P[0][1], P[1][1], k), lerp(P[0][2], P[1][2], k)]); } return q; }
    var out = [], S = P.length - 1;
    for (var i = 0; i <= n; i++) {
      var f = i / n * S, a = Math.min(S - 1, Math.floor(f)), t = f - a, p0 = P[Math.max(0, a - 1)], p1 = P[a], p2 = P[a + 1], p3 = P[Math.min(S, a + 2)], r = [];
      for (var c = 0; c < 3; c++) r.push(0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t));
      out.push(r);
    }
    return out;
  }
  function limb(b, pts, mat, o) {
    o = o || {}; var n = pts.length - 1, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i, fl = o.flat || 0, bias = o.bias || 0, T = o.T, isF = typeof mat === 'function';
    for (i = 0; i <= n; i++) { var q = pts[i]; x0 = Math.min(x0, q[0] - q[2]); y0 = Math.min(y0, q[1] - q[2]); x1 = Math.max(x1, q[0] + q[2]); y1 = Math.max(y1, q[1] + q[2]); }
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(b.w - 1, Math.ceil(x1)); y1 = Math.min(b.h - 1, Math.ceil(y1));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var best = 1.0001, bt = 0, bx = 0, by = 0, bs = 1;
      for (i = 0; i < n; i++) {
        var a = pts[i], c = pts[i + 1], dx = c[0] - a[0], dy = c[1] - a[1], L2 = dx * dx + dy * dy || 1e-6, t = ((x - a[0]) * dx + (y - a[1]) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        var ex = x - a[0] - dx * t, ey = y - a[1] - dy * t, r = a[2] + (c[2] - a[2]) * t, k = Math.sqrt(ex * ex + ey * ey) / r;
        if (k < best) { best = k; bt = (i + t) / n; bx = ex / r; by = ey / r; bs = (dx * ey - dy * ex) < 0 ? -1 : 1; }
      }
      if (best > 1) continue;
      var rp = isF ? mat(bt, best * bs, x, y) : mat; if (!rp) continue;
      var nz = Math.sqrt(Math.max(0, 1 - best * best)), l = bx * LX + by * LY + (nz * (1 - fl) + fl) * LZ + bias + 0.12;
      b.s(x, y, rp[tone(l, T)]);
    }
  }
  function ell(b, cx, cy, rx, ry, rp, o) { o = o || {}; for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { var dx = (x - cx) / rx, dy = (y - cy) / ry, d = dx * dx + dy * dy; if (d > 1) continue; b.s(x, y, typeof rp === 'number' ? rp : rp[tone(dx * LX + dy * LY + Math.sqrt(1 - d) * LZ + 0.1 + (o.bias || 0))]); } }
  // the half width of a shape at a row, from a few control points (smooth)
  function curve(P) {
    return function (y) {
      if (y <= P[0][0]) return P[0][1]; var n = P.length - 1; if (y >= P[n][0]) return P[n][1];
      for (var i = 0; i < n; i++) if (y < P[i + 1][0]) {
        var a = P[i], c = P[i + 1], h = c[0] - a[0], t = (y - a[0]) / h, m0 = i ? (c[1] - P[i - 1][1]) / (c[0] - P[i - 1][0]) * h : (c[1] - a[1]), m1 = i < n - 1 ? (P[i + 2][1] - a[1]) / (P[i + 2][0] - a[0]) * h : (c[1] - a[1]), t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[1] + (t3 - t2) * m1;
      }
      return P[n][1];
    };
  }

  // ------------------------------------------------------------------ bodies
  // sh shoulders, bu bust, wa waist, hi hips, ar arms, th thighs, be belly, tall
  var BODY = {
    petite: { sh: 26, bu: 0.35, wa: 15.5, hi: 24, ar: 0.88, th: 0.90, be: 0, tall: 0.94, w: 108 },
    slim: { sh: 28, bu: 0.40, wa: 16, hi: 25.5, ar: 0.90, th: 0.92, be: 0, tall: 1.03, w: 122 },
    athletic: { sh: 30.5, bu: 0.50, wa: 18, hi: 27.5, ar: 1.08, th: 1.08, be: 0, tall: 1.01, w: 142, abs: 1 },
    hourglass: { sh: 28.5, bu: 0.96, wa: 15.8, hi: 33.5, ar: 1.0, th: 1.20, be: 0, tall: 1.0, w: 140 },
    curvy: { sh: 29, bu: 1.0, wa: 18.6, hi: 38, ar: 1.08, th: 1.38, be: 0.12, tall: 1.0, w: 158 },
    plus: { sh: 31.5, bu: 1.16, wa: 24.6, hi: 42, ar: 1.28, th: 1.52, be: 0.5, tall: 0.99, w: 192 }
  };
  var BTYPES = Object.keys(BODY);
  // who tends to be built how (weights in BTYPES order); everybody else is a mix
  var BODY_W = { 'Supermodel': [1, 5, 2, 5, 4, 3], 'Prima ballerina': [4, 6, 3, 0, 0, 0], 'Olympic sprinter': [1, 2, 9, 1, 0, 0], 'Tennis champion': [1, 3, 8, 1, 0, 0], 'Pro hooper': [0, 3, 8, 1, 2, 1], 'Olympic swimmer': [0, 3, 8, 1, 0, 0],
    'any': [2, 3, 2, 6, 6, 3] };
  // everybody without a sport's body is dealt one from here, so any ten women hold every size and plenty of curves
  var DEAL = ['petite', 'slim', 'slim', 'athletic', 'hourglass', 'hourglass', 'hourglass', 'curvy', 'curvy', 'curvy', 'plus', 'plus'];
  var CURVES = { hourglass: 1, curvy: 1, plus: 1 };
  var FACES = ['oval', 'heart', 'round', 'square', 'long'];
  function wpick(r, w) { var s = 0, i; for (i = 0; i < w.length; i++) s += w[i]; var x = r() * s; for (i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return i; } return 0; }
  // a woman from her look. seed fixes everything the look doesn't say.
  function make(lk, seed, job) {
    lk = lk || {}; var r = rng(hash('fig:' + (seed == null ? JSON.stringify(lk) : seed)));
    var bt = BTYPES[wpick(r, BODY_W[job] || BODY_W.any)], sk = clamp(lk.skin | 0, 0, 5);
    var B = Object.assign({}, BODY[lk.body || bt]); B.type = lk.body || bt;
    ['sh', 'wa', 'hi'].forEach(function (k) { B[k] += (r() - 0.5) * 1.8; }); B.bu = clamp(B.bu + (r() - 0.5) * 0.2, 0.2, 1.25);
    var f = { lk: lk, seed: hash(String(seed) + 'f'), B: B, skin: ramp(SKIN[sk], 'skin'), sk: sk, hair: ramp(lk.hc || '#2a1a12'), style: lk.hair || 'long',
      face: FACES[Math.floor(r() * 5)], eyeW: 5 + (r() < 0.45 ? 1 : 0), eyeH: 2.5 + r() * 0.7, cat: r() * 1.4 - 0.1, brow: 0.6 + r() * 0.7, browT: r() < 0.5 ? 1 : 2, nose: sk >= 3 ? 2 + Math.floor(r() * 2) : 1 + Math.floor(r() * 2), lipF: (sk >= 3 ? 1.08 : 0.9) + r() * 0.3, lipW: 3.7 + r() * 0.8,
      part: r() < 0.4 ? 0 : r() < 0.5 ? -5 : 5, len: 0.8 + r() * 0.5, nail: hx(['#c8304a', '#f4e8e4', '#e86aa8', '#1a1a24', '#8a2a3a', '#d8b0a0'][Math.floor(r() * 6)]), dimple: r() < 0.25 };
    f.dark = lum(hx(lk.hc || '#2a1a12')) < 0.16; return f;
  }

  // ------------------------------------------------------------------ clothes
  // top: neckline shape, sleeves, hem; bot: what's below. c / c2 colours. fab: how it takes the light.
  var FAB = { satin: [0.16, 0.40, 0.60, 0.80, 0.90], matte: [0.05, 0.26, 0.50, 0.93, 1.1], knit: [0.05, 0.26, 0.50, 0.91, 1.1], leather: [0.24, 0.46, 0.66, 0.84, 0.93], denim: [0.08, 0.30, 0.52, 0.90, 1.1], sequin: [0.12, 0.34, 0.55, 0.85, 0.94] };
  var FITS = {
    slip: { n: 'a satin slip dress', neck: 'cowl', sl: 0, bot: 'dress', hem: 178, flare: 3, fab: 'satin', dressy: 2 },
    gown: { n: 'a gown', neck: 'sweet', sl: 0, strap: 0, bot: 'dress', hem: 300, flare: 9, slit: 1, fab: 'satin', dressy: 3 },
    sequin: { n: 'a sequin dress', neck: 'sweet', sl: 0, strap: 1, bot: 'dress', hem: 160, flare: 1, fab: 'sequin', dressy: 3 },
    bodycon: { n: 'an off-the-shoulder dress', neck: 'off', sl: 'off', bot: 'dress', hem: 172, flare: -1, fab: 'matte', dressy: 2 },
    halter: { n: 'a halter dress', neck: 'halter', sl: 0, bot: 'dress', hem: 186, flare: 6, fab: 'satin', dressy: 2 },
    sundress: { n: 'a sundress', neck: 'sweet', strap: 1, sl: 0, bot: 'dress', hem: 176, flare: 16, fab: 'matte', print: 1, dressy: 1 },
    blazer: { n: 'a blazer and trousers', neck: 'blazer', sl: 'long', bot: 'pants', fab: 'matte', hemT: 124, dressy: 2 },
    turtle: { n: 'a turtleneck and a skirt', neck: 'turtle', sl: 'long', bot: 'skirt', hem: 166, flare: 2, fab: 'knit', dressy: 1 },
    wrap: { n: 'a wrap top and high-waisted trousers', neck: 'vneck', sl: 'long', bot: 'pants', fab: 'matte', dressy: 1 },
    jeans: { n: 'a cropped tee and jeans', neck: 'crew', sl: 'short', bot: 'jeans', fab: 'matte', crop: 72, dressy: 0 },
    tank: { n: 'a ribbed tank and cargos', neck: 'scoop', sl: 0, bot: 'cargo', fab: 'knit', crop: 80, dressy: 0 },
    hoodie: { n: 'a big hoodie', neck: 'hood', sl: 'long', bot: 'shorts', fab: 'matte', hemT: 140, big: 3, dressy: 0 },
    sweater: { n: 'an oversized sweater', neck: 'slouch', sl: 'long', bot: 'leggings', fab: 'knit', hemT: 134, big: 2.4, dressy: 0 },
    leather: { n: 'a leather jacket over a mini dress', neck: 'jacket', sl: 'long', bot: 'dress', hem: 158, flare: 1, fab: 'leather', dressy: 1 },
    sport: { n: 'a training set', neck: 'sport', sl: 0, bot: 'leggings', fab: 'matte', crop: 62, dressy: 0 },
    corset: { n: 'a corset top and a long skirt', neck: 'sweet', strap: 0, sl: 0, bot: 'skirt', hem: 280, flare: 8, slit: 1, fab: 'satin', bones: 1, dressy: 2 },
    jersey: { n: 'your jersey', neck: 'jersey', sl: 0, bot: 'jeans', fab: 'matte', hemT: 128, big: 2, dressy: 0 },
    wedding: { n: 'the dress', neck: 'sweet', sl: 'lace', bot: 'dress', hem: 300, flare: 22, fab: 'satin', dressy: 4 },
    patient: { n: 'a hospital gown', neck: 'crew', sl: 'short', bot: 'dress', hem: 200, flare: 8, big: 2, fab: 'matte', dressy: 0 },
    coat: { n: 'a long coat', neck: 'coat', sl: 'long', bot: 'pants', fab: 'matte', hemT: 190, big: 1.4, dressy: 1 }
  };
  // what she'd put on for a place: the first number is how dressed up it is
  var WEAR = {
    rooftop: ['slip', 'bodycon', 'halter', 'corset', 'blazer'], sushi: ['turtle', 'wrap', 'slip', 'blazer', 'halter'], paris: ['gown', 'coat', 'halter', 'corset', 'slip'], gala: ['gown', 'sequin', 'gown', 'corset'], premiere: ['gown', 'sequin', 'halter'],
    bowling: ['jeans', 'tank', 'leather', 'jeans'], arcade: ['leather', 'jeans', 'tank', 'hoodie'], beach: ['sundress', 'sundress', 'halter', 'tank'], gallery: ['turtle', 'blazer', 'wrap', 'coat'], museum: ['sweater', 'wrap', 'coat', 'jeans'],
    cafe: ['sweater', 'wrap', 'coat', 'jeans', 'sundress'], studio: ['tank', 'hoodie', 'leather', 'jeans'], runway: ['blazer', 'corset', 'leather', 'coat'], kitchen: ['sweater', 'tank', 'jeans', 'wrap'], home: ['hoodie', 'sweater', 'tank', 'jersey'], couch: ['hoodie', 'sweater', 'tank', 'jersey'],
    court: ['sport', 'jersey', 'sport'], track: ['sport'], yacht: ['sundress', 'halter', 'slip'], family: ['sweater', 'wrap', 'sundress'], hospital: ['patient'], chapel: ['wedding'], courtside: ['jersey', 'leather', 'blazer', 'bodycon'], phone: ['hoodie', 'sweater', 'tank'], club: ['sequin', 'corset', 'bodycon', 'leather'], drive: ['leather', 'jeans', 'sweater'], fair: ['jeans', 'sundress', 'leather']
  };
  var HOMETOP = { strap: ['slip', 'sundress', 'tank'], off: ['bodycon', 'corset'], sequin: ['sequin'], corset: ['corset'], vneck: ['wrap'], blazer: ['blazer'], turtle: ['turtle'], hoodie: ['hoodie', 'jeans'] };
  var C2 = [0x1d1c2b, 0x2a2a34, 0xf0ebe2, 0x3a2a24, 0x4a4438];
  function outfit(f, v, seed) {
    var r = rng(hash(f.seed + ':' + v + ':' + (seed || 0))), a = v ? WEAR[v] || WEAR.cafe : HOMETOP[f.lk.top] || HOMETOP.strap, k = a[Math.floor(r() * a.length)], F;
    if (f.lk.sure && FITS[k].big && k !== 'patient' && k !== 'jersey' && r() < 0.75) k = ['wrap', 'tank', 'turtle'][Math.floor(r() * 3)];   // she isn't hiding under a hoodie
    F = FITS[k];
    var pal = [f.lk.tc || '#c8304a', f.lk.tc || '#c8304a', '#1a1a24', '#f4f0ea', '#8a1a2c', '#1f4a3a', '#24386a', '#e0a8b8', '#c08a4a', '#5a3a7a', '#e8d8b8', '#b84a2a'];
    var c = !v || r() < 0.45 ? pal[0] : pal[Math.floor(r() * pal.length)];
    if (k === 'wedding') c = '#fbf7f0'; if (k === 'patient') c = '#cfe0ea'; if (k === 'jersey') c = (f.team && f.team.primary) || c;
    return dress(k, c, C2[Math.floor(r() * C2.length)], k === 'jersey' ? f.team && f.team.secondary : null);
  }
  function dress(k, c, c2, trim) {
    var F = Object.assign({ k: k }, FITS[k] || FITS.slip); F.c = hx(c); F.r = ramp(F.c); F.T = FAB[F.fab];
    var b2 = F.bot === 'jeans' ? 0x3f5a86 : F.bot === 'leggings' ? (F.neck === 'sport' ? F.c : 0x1c1a26) : F.bot === 'dress' ? F.c : hx(c2 == null ? 0x1d1c2b : c2);
    F.c2 = b2; F.r2 = F.bot === 'dress' ? F.r : ramp(b2); F.T2 = F.bot === 'dress' ? F.T : F.bot === 'jeans' ? FAB.denim : FAB.matte;
    F.trim = ramp(trim ? hx(trim) : mix(F.c, 0xffffff, 0.6)); F.inner = ramp(lum(F.c) > 0.3 ? 0x1c1826 : 0xf0ebe4);
    if (F.neck === 'jacket') { F.rj = ramp(0x1e1a22); F.Tj = FAB.leather; F.T = FAB.matte; F.T2 = FAB.matte; }
    return F;
  }

  // ------------------------------------------------------------------ the pose. Everything is a number so it can move.
  // hands: hL / hR where the wrists are, from the shoulder line's middle (chin at 0,0); eL/eR which way the elbow bends;
  // aL / aR the angle of the hand; gL / gR its shape (a name: see hand()).
  var REST = {
    tilt: 0, turn: 0, nod: 0, lean: 0, breath: 0, sway: 0, hip: 0, shrug: 0, hairX: 0,
    open: 1, squint: 0, gx: 0, gy: 0, browY: 0, browA: 0, smile: 0.5, smirk: 0, mouth: 0, teeth: 1, pout: 0, blush: 0, tear: 0,
    hLx: -31, hLy: 124, hRx: 31, hRy: 124, eL: 1, eR: 1, fL: 1, fR: 1, kL: 0, kR: 0, eLx: -32, eLy: 62, eRx: 32, eRy: 62, aL: 1.7, aR: 1.44, gL: 'rest', gR: 'rest', frontL: 0, frontR: 0, step: 0, legs: 0
  };

  // ------------------------------------------------------------------ hands
  // at the wrist (x, y), pointing along angle a (0 = right, PI/2 = down), size s, side: 1 = the thumb is on the left of the
  // direction it points, -1 = on the right. Shapes are finger curls and spreads: [curl 0..1, spread, thumb out, bend]
  var HANDS = { rest: [0.28, 0.10, 0.35, 0.22], flat: [0, 0.17, 0.75, 0], open: [0.02, 0.26, 1.0, 0], fist: [0.86, 0.02, 0.1, 0], hold: [0.62, 0.05, 0.55, 0.15], pinch: [0.45, 0.05, 0.25, 0.3], point: [0.86, 0.05, 0.2, 0], soft: [0.16, 0.08, 0.4, 0.34], peace: [0.86, 0.05, 0.2, 0], cup: [0.36, 0.07, 0.6, 0.45] };
  function hand(b, x, y, a, s, side, shape, rp, o) {
    o = o || {}; var H = HANDS[shape] || HANDS.rest, fx = Math.cos(a), fy = Math.sin(a), sx = -fy * side, sy = fx * side, P = function (f, d, r) { return [x + (fx * f + sx * d) * s, y + (fy * f + sy * d) * s, r * s]; };
    var base = b.part, F = [0, 1, 2, 3], LEN = [9.6, 11.2, 10.4, 8.0], nail = o.nail;
    var thumb = function () {
      b.next(); var out = H[2], cl = H[0];
      var q = spline([P(1.5, 3.0, 2.2), P(5.2, 4.6 + out * 2.2, 1.95), P(8.8 - cl * 1.5, 4.7 + out * 3.6 - cl * 2.2, 1.55)], 7); limb(b, q, rp, { flat: 0.25 });
      if (nail != null) { var e = q[q.length - 1]; b.s(e[0] + fx * 0.6, e[1] + fy * 0.6, nail); if (s > 1.4) b.s(e[0], e[1], nail); }
    };
    if (o.thumbUnder) thumb();
    b.next(); limb(b, spline([P(-1.5, 0, 3.0), P(3.6, 0.2, 4.4), P(8.0, -0.2, 4.9)], 6), rp, { flat: 0.45 });
    for (var j = 0; j < 4; j++) {
      var i = F[j], c = H[0], sp = H[1]; if (shape === 'point' && i === 0) c = 0; if (shape === 'peace' && i < 2) { c = 0; sp = 0.3; } if (shape === 'pinch' && i > 1) c = 0.2;
      var d0 = 3.7 - i * 2.45, ang = (1.5 - i) * sp, L = LEN[i] * (1 - c * 0.62), bx = H[3] * (i + 1) * 0.10;
      b.next();
      var p1 = P(8.4, d0, 1.55), p2 = P(8.4 + L * 0.55 * Math.cos(ang), d0 + L * 0.55 * Math.sin(ang), 1.5), p3 = P(8.4 + L * Math.cos(ang + bx) - c * 1.2, d0 + L * Math.sin(ang - bx), 1.2), q2 = spline([p1, p2, p3], 6);
      limb(b, q2, rp, { flat: 0.2 });
      if (nail != null && c < 0.7) { var e2 = q2[6]; b.s(e2[0] + fx * 0.4, e2[1] + fy * 0.4, nail); if (s > 1.4) { b.s(e2[0] - fx * 0.8, e2[1] - fy * 0.8, nail); } }
      if (o.ring && i === 2) { var rg = q2[2]; b.s(rg[0], rg[1], 0xffd23f); b.s(rg[0] - fx, rg[1] - fy, 0xe8faff); b.s(rg[0] + sx * 0.9, rg[1] + sy * 0.9, 0xffd23f); }
    }
    if (!o.thumbUnder) thumb();
    void base;
  }
  // an arm from the shoulder to the wrist: a deltoid, a soft upper arm, an elbow, a forearm that tapers to the wrist
  function joint(sx, sy, wx, wy, l1, l2, dir) {
    var dx = wx - sx, dy = wy - sy, d = Math.hypot(dx, dy) || 1, D = clamp(d, Math.abs(l1 - l2) + 2, l1 + l2 - 0.4), a = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)), b = Math.atan2(dy, dx) + a * dir;
    return [sx + Math.cos(b) * l1, sy + Math.sin(b) * l1];
  }
  function arm(b, S, E, W, k, mat, o) {
    var pts = spline([[S[0], S[1], 7.0 * k], [lerp(S[0], E[0], 0.42), lerp(S[1], E[1], 0.42), 6.5 * k], [E[0], E[1], 5.0 * k], [lerp(E[0], W[0], 0.36), lerp(E[1], W[1], 0.36), 5.2 * k], [W[0], W[1], 3.1 * Math.sqrt(k)]], 20);
    limb(b, pts, mat, o);
  }

  HR.Fig = { Buf: Buf, make: make, hand: hand, HANDS: HANDS, arm: arm, joint: joint, limb: limb, spline: spline, ell: ell, curve: curve, ramp: ramp, tone: tone, mix: mix, hx: hx, css: css, hash: hash, rng: rng, n1: n1, lum: lum, clamp: clamp, lerp: lerp,
    BODY_W: BODY_W, DEAL: DEAL, CURVES: CURVES, wpick: wpick, BODY: BODY, BTYPES: BTYPES, SKIN: SKIN, FITS: FITS, WEAR: WEAR, outfit: outfit, dress: dress, REST: REST, L: [LX, LY, LZ] };
})();
