window.HR = window.HR || {};
/* HR.Sprites v2 - procedural pixel art for Hardwood Rise. Everything is drawn pixel by pixel into
   canvases (no image files). Results are cached per argument key.
   v2: chunky thick-outline character style, real height (canvas height = heightIn - HPX) and weight (width). */
(function () {
'use strict';

// ---------------------------------------------------------------- colour helpers
const OL = 0x111111;                       // pure-black outline (v2)
const SHADOW = 0x1c0f33, GLOW = 0xfff3d6;
function hx(s, d) {
  if (typeof s === 'number') return s & 0xffffff;
  if (typeof s !== 'string') return d === undefined ? 0xff00ff : d;
  s = s.trim().replace('#', '');
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  const v = parseInt(s, 16);
  return (s.length === 6 && !isNaN(v)) ? v : (d === undefined ? 0xff00ff : d);
}
function mix(a, b, t) {
  const f = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
}
function lum(c) { return 0.299 * (c >> 16 & 255) + 0.587 * (c >> 8 & 255) + 0.114 * (c & 255); }
// [dark, mid, light]; k darkens the whole ramp (for far limbs / depth)
function ramp(c, k) { c = hx(c); if (k) c = mix(c, SHADOW, k); return [mix(c, SHADOW, 0.4), c, mix(c, GLOW, 0.32)]; }
function readable(fg, bg) { // pick a number/text colour that contrasts with bg
  fg = hx(fg); bg = hx(bg);
  if (Math.abs(lum(fg) - lum(bg)) > 70) return fg;
  return lum(bg) > 140 ? 0x1f1c3d : 0xf4f1ff;
}

// ---------------------------------------------------------------- seeded rng
function rng(seed) {
  let a = ((seed | 0) ^ 0x9e3779b9) >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
function hash(str) { let h = 2166136261; str = String(str); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------------------------------------------------------------- buffers & primitives
class Buf {
  constructor(w, h) { this.w = w; this.h = h; this.a = new Int32Array(w * h).fill(-1); }
  s(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.a[y * this.w + x] = c; }
  sw(x, y, c) { x = ((Math.floor(x) % this.w) + this.w) % this.w; y = ((Math.floor(y) % this.h) + this.h) % this.h; this.a[y * this.w + x] = c; }
  g(x, y) { return (x >= 0 && y >= 0 && x < this.w && y < this.h) ? this.a[y * this.w + x] : -1; }
  gw(x, y) { x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h; return this.a[y * this.w + x]; }
  fill(c) { this.a.fill(c); return this; }
}
class Mask {
  constructor(w, h, wrap) { this.w = w; this.h = h; this.wrap = wrap; this.a = new Uint8Array(w * h); }
  s(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    if (this.wrap) { x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h; }
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.a[y * this.w + x] = 1;
  }
  g(x, y) {
    if (this.wrap) { x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h; }
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.a[y * this.w + x] === 1;
  }
}
// a target that offsets coordinates (head-relative drawing etc.)
const rel = (t, X, Y) => ({ s: (x, y) => t.s(X + x, Y + y) });
// a target that writes a colour straight into a buffer
const col = (b, c) => ({ s: (x, y) => b.s(x, y, c) });
function rect(t, x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) t.s(x + i, y + j); }
function line(t, x0, y0, x1, y1, bw) {
  bw = bw || 1; const o = -((bw - 1) >> 1);
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (let n = 0; n < 200; n++) {
    rect(t, x0 + o, y0 + o, bw, bw);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}
function disc(t, cx, cy, r, f) {
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++)
    for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= r && (!f || f(x, y, d))) t.s(x, y);
    }
}
function poly(t, p) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
    const px = x + 0.5, py = y + 0.5; let ins = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
      if (((yi > py) !== (yj > py)) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) ins = !ins;
    }
    if (ins) t.s(x, y);
  }
}
function starPts(cx, cy, R, r, n) {
  n = n || 5; const p = [];
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, d = i % 2 ? r : R; p.push(cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
  return p;
}
// paint a mask into a buffer with 3-tone shading (light from the top-left)
function paint(b, m, r, o) {
  o = o || {};
  if (o.edge !== undefined) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.g(x, y))
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => { const nx = x + d[0], ny = y + d[1]; if (!m.g(nx, ny) && b.g(nx, ny) !== -1) b.s(nx, ny, o.edge); });
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (!m.g(x, y)) continue;
    let c = r[1];
    if (!o.flat) {
      const R = !m.g(x + 1, y), L = !m.g(x - 1, y), T = !m.g(x, y - 1), D = !m.g(x, y + 1);
      if (R || (o.bot && D)) c = r[0];
      else if ((L && m.g(x + 2, y)) || (o.top && T)) c = r[2];
    }
    b.s(x, y, c);
  }
}
function outline(b, c) {
  const add = [];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++)
    if (b.g(x, y) === -1 && (b.g(x + 1, y) !== -1 || b.g(x - 1, y) !== -1 || b.g(x, y + 1) !== -1 || b.g(x, y - 1) !== -1)) add.push(x, y);
  for (let i = 0; i < add.length; i += 2) b.s(add[i], add[i + 1], c === undefined ? OL : c);
}
function erode(m, n) {
  let cur = m;
  for (let k = 0; k < n; k++) {
    const nm = new Mask(m.w, m.h);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++)
      if (cur.g(x, y) && cur.g(x + 1, y) && cur.g(x - 1, y) && cur.g(x, y + 1) && cur.g(x, y - 1)) nm.s(x, y);
    cur = nm;
  }
  return cur;
}
function toCanvas(b) {
  const c = document.createElement('canvas'); c.width = b.w; c.height = b.h;
  const ctx = c.getContext('2d'), id = ctx.createImageData(b.w, b.h), d = id.data;
  for (let i = 0; i < b.a.length; i++) { const v = b.a[i]; if (v >= 0) { d[i * 4] = v >> 16 & 255; d[i * 4 + 1] = v >> 8 & 255; d[i * 4 + 2] = v & 255; d[i * 4 + 3] = 255; } }
  ctx.putImageData(id, 0, 0);
  return c;
}

// ---------------------------------------------------------------- 3x5 pixel font (rows as octal digits)
const FONT = {
  '0': '75557', '1': '26227', '2': '71747', '3': '71317', '4': '55711', '5': '74717', '6': '74757', '7': '71122', '8': '75757', '9': '75717',
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755',
  N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
  '-': '00700', '.': '00002', '!': '22202', '+': '02720', '?': '71202', ' ': '00000', ':': '02020', '/': '11244', '#': '57575', "'": '22000', '&': '25363', ',': '00024'
};
function text(b, str, x, y, c, sc, sh, mir) {
  sc = sc || 1; str = String(str).toUpperCase();
  // v18.1 mir: written backwards, for a sprite the scene is going to mirror (so the jersey number still reads right)
  const w = (str.length * 4 - 1) * sc;
  for (let i = 0; i < str.length; i++) {
    const g = FONT[str[i]] || FONT['?'];
    for (let r = 0; r < 5; r++) { const bits = parseInt(g[r], 8); for (let k = 0; k < 3; k++) if (bits & (4 >> k)) {
      const px = mir ? x + w - sc - (i * 4 + k) * sc : x + (i * 4 + k) * sc;
      if (sh !== undefined) rect(col(b, sh), px + 1, y + r * sc + 1, sc, sc);
      rect(col(b, c), px, y + r * sc, sc, sc);
    } }
  }
}
const textW = (s, sc) => (String(s).length * 4 - 1) * (sc || 1);

// ---------------------------------------------------------------- v2 palettes & body constants
let W = 40, CX = 20, TOP = 0;                 // canvas width of a full-body sprite and its centre (v11.2: wide poses use 56/28); TOP: headroom for overhead poses (v11.4)
const SKINS = ['#f6d3b3', '#e6b48c', '#c98d5f', '#a1683f', '#78482b', '#4f2e1c'];
const HAIRS = ['buzz', 'afro', 'flat', 'braids', 'mohawk', 'bald', 'long', 'puffs', 'waves', 'fade', 'caesar', 'curls', 'twists', 'locs', 'topknot', 'cornrows', 'frohawk', 'bun', 'quiff', 'slick', 'part', 'shag', 'mullet', 'thinning'];
const HAIRS8 = HAIRS.slice(0, 8);   // the first eight: seeded looks were rolled on these, and still are
const HAIR_COLORS = ['#1a1a1a', '#3b2416', '#5a3a22', '#8a5a2b', '#d9a441', '#c2452d', '#e8e4da', '#3a5fcd'];
const POSES = { idle: 4, run: 6, dribble: 4, shoot: 4, dunk: 4, celebrate: 4, defend: 2, signal: 4, sizeup: 6, triple: 2, post: 4 };
const SHOE_COLORS = ['#ffffff', '#23232e', '#e8423a', '#2ec4b6', '#ffd23f', '#3a6df0', '#f08a24', '#8e4bc7', '#ffffff', '#23232e'];
const TEE_COLORS = ['#ff5a4e', '#2ec4b6', '#ffd23f', '#f4f1ff', '#3a6df0', '#8e4bc7', '#ef8a2e', '#2fae63', '#d94a8c', '#3d3870'];
const BALL = 0xe8742c, WHITE = 0xffffff;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpN = (a, b, t) => a + (b - a) * t;
// THE one shade step used on characters & icons
function dk(c) { return mix(hx(c), 0x1b1424, 0.3); }
// ---------------------------------------------------------------- v42 cloth (Shine: "clothes that aren't just a coloured body")
// Street clothes can have a texture (tex on the top, ptex on the pants) and a baggy cut (bag / pbag). clothC(tex, base,
// t2 light, t3 dark, x, y) gives the colour of one pixel of that cloth; everything is worked out from the pixel's own
// position, so the pattern stays put on the body from frame to frame instead of crawling.
const TEXES = ['fur', 'puffer', 'denim', 'knit', 'cord', 'camo', 'plaid', 'leather', 'croc', 'fleece', 'suede', 'velour', 'shearling', 'twill', 'lynx', 'ermine', 'goldpuff', 'pave', 'lame', 'tiered'];   // v43 couture: lynx, ermine, goldpuff, pave, lame; v44 tiered
function nz(x, y, k) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((k | 0) + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const md = (v, n) => ((v % n) + n) % n;
const FURRY = { fur: 1, lynx: 1, ermine: 1, tiered: 1 };   // cloths that get a ragged hem and fur cuffs
function clothC(tex, c, t2, t3, x, y) {
  switch (tex) {
    case 'fur': {      // long guard hairs: streaks 2-4 px tall in three tones, each column on its own beat, a few dark tips
      const off = Math.floor(nz(x, 0, 3) * 5), seg = Math.floor((y + off) / 3), v = nz(x, seg, 11) * 0.65 + nz(x >> 1, Math.floor((y + off) / 5), 5) * 0.35;
      return v < 0.27 ? t3 : v < 0.5 ? c : v < 0.7 ? mix(c, t2, 0.55) : t2;
    }
    case 'shearling': { const v = nz(x >> 1, y >> 1, 2) * 0.5 + nz(x, y, 6) * 0.5; return v < 0.3 ? mix(c, SHADOW, 0.14) : v > 0.78 ? mix(c, WHITE, 0.3) : c; }   // curly wool
    case 'puffer': { const r = md(y, 4); return r === 0 ? mix(c, SHADOW, 0.38) : r === 1 ? mix(c, WHITE, 0.34) : r === 2 ? mix(c, WHITE, 0.12) : c; }   // baffles: a seam, then the shine on the puff
    case 'denim': {    // a diagonal twill, flecks of white, and a lighter wash (t2) worn into patches
      const f = nz(x, y, 9), w = nz(x >> 1, y >> 2, 8);
      let b = w > 0.66 ? mix(c, t2, 0.55) : c;
      return f < 0.08 ? mix(b, WHITE, 0.32) : md(x * 2 + y, 5) === 0 ? mix(b, WHITE, 0.13) : f > 0.94 ? dk(b) : b;
    }
    case 'twill': return md(x + y, 3) === 0 ? mix(c, SHADOW, 0.13) : nz(x, y, 4) < 0.07 ? mix(c, WHITE, 0.18) : c;
    case 'knit': {     // a cable knit: stitches in columns of three, the cables twisting every other row
      const k = md(x + (md(y >> 1, 2) ? 1 : 0), 4);
      return k === 0 ? mix(c, SHADOW, 0.3) : k === 2 ? mix(c, WHITE, 0.2) : md(y, 2) ? mix(c, SHADOW, 0.08) : c;
    }
    case 'cord': return md(x, 2) ? mix(c, SHADOW, 0.22) : nz(x, y, 3) < 0.1 ? mix(c, WHITE, 0.12) : c;   // corduroy wales
    case 'camo': {
      const v = nz(Math.floor(x / 3), Math.floor(y / 3), 21) * 0.62 + nz(Math.floor((x + 1) / 2), Math.floor((y + 1) / 2), 22) * 0.38;
      return v < 0.3 ? t3 : v < 0.52 ? c : v < 0.74 ? t2 : mix(t3, SHADOW, 0.35);
    }
    case 'plaid': {
      const bx = md(x, 6), by = md(y, 6), vx = bx < 2, vy = by < 2;
      return vx && vy ? t3 : vx || vy ? t2 : (bx === 4 || by === 4) ? mix(c, WHITE, 0.32) : c;
    }
    case 'leather': { const f = nz(x, y, 12); return f < 0.06 ? mix(c, WHITE, 0.4) : f < 0.16 ? mix(c, WHITE, 0.16) : nz(x, y >> 1, 13) < 0.09 ? mix(c, SHADOW, 0.3) : c; }   // shine and creases
    case 'croc': {     // scales: a grid of tiles, every other row offset, each tile its own tone
      const ty = Math.floor(y / 2), tx = Math.floor((x + (md(ty, 2) ? 1 : 0)) / 3);
      if (md(y, 2) === 1 || md(x + (md(ty, 2) ? 1 : 0), 3) === 0) return mix(c, SHADOW, 0.32);
      return nz(tx, ty, 14) < 0.3 ? mix(c, WHITE, 0.2) : c;
    }
    case 'fleece': { const f = nz(x, y, 15); return f < 0.16 ? mix(c, WHITE, 0.12) : f > 0.86 ? mix(c, SHADOW, 0.12) : c; }
    case 'suede': { const v = nz(x >> 1, y >> 1, 16) * 0.5 + nz(x, y, 17) * 0.5; return v < 0.25 ? mix(c, SHADOW, 0.16) : v > 0.8 ? mix(c, WHITE, 0.14) : c; }
    // v43 couture (Shine: "expensive ones, 1 million+")
    case 'lynx': {     // spotted fur: the fur, with dark spots scattered on a jittered grid
      const gx = Math.floor(x / 5), gy = Math.floor(y / 5), sx = gx * 5 + 1 + Math.floor(nz(gx, gy, 41) * 3), sy = gy * 5 + 1 + Math.floor(nz(gx, gy, 42) * 3);
      const u = x - sx, v = y - sy, cut = Math.floor(nz(gx, gy, 44) * 4);   // a 2x2 spot with one corner knocked off, now and then 3 wide
      if (nz(gx, gy, 43) < 0.85 && u >= 0 && v >= 0 && v < 2 && u < (nz(gx, gy, 50) < 0.35 ? 3 : 2) && u + v * 2 !== cut) return t3;
      return clothC('fur', c, t2, mix(c, t3, 0.45), x, y);
    }
    case 'ermine': {   // snow-white fur with the black tail tips set in rows
      const gx = Math.floor(x / 4), gy = Math.floor(y / 5), sx = gx * 4 + 1 + (md(gy, 2) ? 2 : 0), sy = gy * 5 + 1;
      if (md(x, 4) === md(sx, 4) && (y === sy || y === sy + 1)) return t3;
      return clothC('fur', c, t2, mix(c, t3, 0.15), x, y);
    }
    case 'goldpuff': { // the puffer in gold leaf: seams, a bright band on every puff, glints
      const r = md(y, 4), f = nz(x, y, 45);
      if (r === 0) return mix(c, SHADOW, 0.42);
      if (f < 0.05) return 0xffffff;
      return r === 1 ? mix(c, 0xfff6c8, 0.6) : r === 2 ? mix(c, 0xfff0b0, 0.25) : md(x + y, 7) === 0 ? mix(c, 0xfff0b0, 0.35) : c;
    }
    case 'pave': {     // set solid with diamonds: 2x2 stones, each with its own fire
      const st = nz(x >> 1, y >> 1, 46), k = md(x, 2) + md(y, 2) * 2;
      if (k === 3) return mix(c, SHADOW, 0.35);
      if (k === 0 && st < 0.35) return 0xffffff;
      return st < 0.2 ? 0xbfe8ff : st < 0.4 ? 0xe8f4ff : st < 0.5 ? 0xf6d8ff : st > 0.9 ? mix(c, SHADOW, 0.15) : c;
    }
    case 'lame': {     // liquid metal: diagonal bands of light, a few glints
      const v = md(x + y * 2, 9), f = nz(x, y, 47);
      return f < 0.04 ? 0xffffff : v < 2 ? mix(c, 0xfff6d8, 0.55) : v < 4 ? mix(c, 0xfff6d8, 0.2) : v > 7 ? mix(c, SHADOW, 0.25) : c;
    }
    case 'tiered': {   // v44 a tiered fox coat: bands of fur in two tones (c, t2), each tier's tips darker (t3) where it overlaps the next
      const band = Math.floor(y / 5), base = md(band, 2) ? t2 : c, r = md(y, 5);
      if (r === 4 && nz(x, band, 62) < 0.65) return mix(base, t3, 0.55);
      return clothC('fur', base, mix(base, WHITE, 0.45), mix(base, t3, 0.35), x, y);
    }
    case 'velour': return md(x, 4) === 1 ? mix(c, WHITE, 0.2) : md(x, 4) === 3 ? mix(c, SHADOW, 0.14) : c;
  }
  return c;
}
// the texture of a fit's top / its pants, as a fill colour for pixel (x, y)
// v43 gems / pgems 1-3: diamonds set into the cloth (a sparkle on about every 14th / 8th / 5th pixel)
const GEMR = [0, 0.07, 0.12, 0.2];
function gem(n, x, y, k) { if (!n) return -1; const f = nz(x, y, 48); return f < GEMR[n] ? (nz(x, y, 49) < 0.4 ? 0xffffff : ICE[1]) : f < GEMR[n] * 1.4 ? 0x8fb8d8 : -1; }
function topC(fit, c, x, y) { const g = gem(fit.gems, x, y); if (g !== -1) return g; return fit.tex ? clothC(fit.tex, c, fit.t2 != null ? hx(fit.t2) : mix(c, WHITE, 0.38), fit.t3 != null ? hx(fit.t3) : mix(c, SHADOW, 0.42), x, y) : c; }
function botC(fit, c, x, y) { const g = gem(fit.pgems, x, y); if (g !== -1) return g; return fit.ptex ? clothC(fit.ptex, c, fit.p2 != null ? hx(fit.p2) : mix(c, WHITE, 0.38), fit.p3 != null ? hx(fit.p3) : mix(c, SHADOW, 0.42), x, y) : c; }
// v42 the fur hood, up: a ring of fur round the face, fringed at the edge, dark inside. Drawn after the body and before the
// head (the face sits in it); from behind (back) it covers the head.
function drawFurHood(b, X, Y, fit, back) {
  const m = new Mask(b.w, b.h), cx = X + 7, cy = Y + 6.5, c = hx(fit.c1), t2 = fit.t2 != null ? hx(fit.t2) : mix(c, WHITE, 0.38), t3 = fit.t3 != null ? hx(fit.t3) : mix(c, SHADOW, 0.42);
  ellipse(m, cx, cy, 10.2, 10.4); rect(m, X - 2, Y + 8, 18, 10);
  const fr = new Mask(b.w, b.h);   // the fringe: tufts sticking out of the edge
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (!m.g(x, y) && (m.g(x + 1, y) || m.g(x - 1, y) || m.g(x, y + 1) || m.g(x, y - 1)) && y < Y + 14 && nz(x, y, 31) < 0.45) fr.s(x, y);
  const all = union(m, fr);
  olMask(b, all, 1);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (all.g(x, y)) {
    const u = (x + 0.5 - cx) / 7.6, v = (y + 0.5 - cy) / 8.2, inner = u * u + v * v < 1 && y < Y + 14, rim = !all.g(x - 1, y) || !all.g(x + 1, y) || !all.g(x, y - 1);
    let k = fit.tex === 'lynx' || fit.tex === 'ermine' ? clothC(fit.tex, c, t2, t3, x, y) : clothC('fur', c, t2, t3, x, y);
    const g = gem(fit.gems, x, y); if (g !== -1 && !inner) k = g;
    if (rim && g !== -1) { /* a diamond on the rim */ } else if (rim) k = nz(x, y, 32) < 0.5 ? t2 : mix(c, t2, 0.5);           // the light catches the tips
    else if (inner && !back) k = mix(k, SHADOW, 0.5);                  // the shadow inside the hood
    b.s(x, y, k);
  }
}
function skinDk(c) { return mix(c, 0x5a2414, 0.26); }
function SK(i) { return hx(SKINS[clamp(i | 0, 0, 5)]); }

function heightIn(l) { let h = l && +l.heightIn; if (!isFinite(h) || !h) h = 76; return clamp(Math.round(h), l && (l.teen || l.mom) ? 60 : 68, 88); }   // v19: a teenager (look.teen) may be shorter; v20: so may the mother
// v121 (Shine: "are you sure the court is the real size relative to their height"): a canvas is heightIn - HPX pixels, and the top 4 are for the
// hair, so the crown of his head is at his listed height (1.98 m / 64 px). It was 14, which put the hair there and a bald man 5 in short.
const HPX = 10;
function weightLb(l) { let w = l && +l.weightLb; if (!isFinite(w) || !w) w = 205; return clamp(Math.round(w), 160, 300); }
// v5 wingspan (inches): missing/invalid -> heightIn + 4; clamped to heightIn-2 .. heightIn+10 (and 66..98)
function wingspanIn(l, h) {
  h = h || heightIn(l); let w = l && +l.wingspanIn;
  if (!isFinite(w) || !w) w = h + 4;
  return clamp(Math.round(w), Math.max(66, h - 2), Math.min(98, h + 10));
}
// extra arm pixels from the ape index (0 at the typical +4)
function armExtra(L) { return clamp(Math.round((L.wingspanIn - L.heightIn - 4) * 0.5), -2, 4) || 0; }
function heightPx(l) { try { return heightIn(l) - HPX; } catch (e) { return 62; } }

// body measurements (all in sprite pixels) for a normalised look
function dims(L) {
  const H0 = L.heightIn - HPX, H = H0 + TOP, ex = H0 - 54, legEx = Math.round(ex * 0.6), torEx = ex - legEx;
  const wt = clamp((L.weightLb - 160) / 140, 0, 1), wx = Math.round(wt * 4);
  const feetY = H - 2, ankleY = feetY - 4, legLen = 15 + legEx, hipY = ankleY - legLen, torsoLen = 12 + torEx, shY = hipY - torsoLen;
  const thighLen = Math.round(legLen * 0.47), shinLen = legLen - thighLen;
  let tw = 12 + wx, armW = 3 + Math.floor(wt * 2.2), hxh = 3 + Math.round(wx / 2), thighR = 2 + wt, shinR = 1.6, neckW = 6 + (wx >= 3 ? 2 : 0);
  // v19 (the La Liga flashback): a teenager is not a small adult: the same head on narrow shoulders, thin arms and legs;
  // the uncle is a barrel: wide chest, thick arms, heavy legs
  if (L.teen) { tw = 10; armW = 2; thighR = 1.7; shinR = 1.4; neckW = 4; hxh = 3; }
  if (L.uncle) { tw = 18; armW = 5; hxh = 5; thighR = 3.4; shinR = 2.2; neckW = 10; }
  if (L.mom) { tw = 10; armW = 2; thighR = 1.9; shinR = 1.4; neckW = 4; hxh = 3; }   // v20 the mother (the Chosen One flashback)
  const armBase = torsoLen + 1 + Math.round(legEx * 0.2), armX = armExtra(L);
  return {
    H, wt, wx, feetY, ankleY, legLen, hipY, torsoLen, shY, headTop: shY - 16, thighLen, shinLen, tw, armW, hx: hxh,
    sx: tw / 2 + 1 + armW / 2, armLen: armBase + armX, armBase, armX, thighR, shinR,
    tubeR: tw / 2 + 1 - hxh, shortsLen: thighLen + 2, sockLen: 3 + (legEx >= 8 ? 1 : 0), neckW
  };
}

// ---------------------------------------------------------------- v2 raster helpers
function segT(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return { t, d: Math.hypot(px - ax - dx * t, py - ay - dy * t) };
}
function capsule(m, A, B, r) {
  const x0 = Math.floor(Math.min(A[0], B[0]) - r - 1), x1 = Math.ceil(Math.max(A[0], B[0]) + r + 1);
  const y0 = Math.floor(Math.min(A[1], B[1]) - r - 1), y1 = Math.ceil(Math.max(A[1], B[1]) + r + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (segT(x + 0.5, y + 0.5, A[0], A[1], B[0], B[1]).d <= r) m.s(x, y);
}
function slab(m, A, B, r) { // flat-ended thick segment
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1e-3, ux = dx / L, uy = dy / L;
  const x0 = Math.floor(Math.min(A[0], B[0]) - r - 1), x1 = Math.ceil(Math.max(A[0], B[0]) + r + 1);
  const y0 = Math.floor(Math.min(A[1], B[1]) - r - 1), y1 = Math.ceil(Math.max(A[1], B[1]) + r + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5 - A[0], py = y + 0.5 - A[1], t = px * ux + py * uy, d = Math.abs(px * uy - py * ux);
    if (t >= 0 && t <= L && d <= r) m.s(x, y);
  }
}
function ellipse(m, cx, cy, rx, ry) {
  for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
    const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry; if (u * u + v * v <= 1) m.s(x, y);
  }
}
function union(a, b) { const m = new Mask(a.w, a.h); for (let i = 0; i < m.a.length; i++) m.a[i] = a.a[i] | b.a[i]; return m; }
// 1px black outline around a mask. mode 0: overwrite anything; 1: only onto empty pixels
function olMask(b, m, mode) {
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (m.g(x, y) || !(m.g(x + 1, y) || m.g(x - 1, y) || m.g(x, y + 1) || m.g(x, y - 1))) continue;
    if (mode !== 1 || b.g(x, y) === -1) b.s(x, y, OL);
  }
}
// flat fill with exactly one shade step on the left edge (sw px wide); fn(x,y) may override the base colour
const NS = 0x1000000;   // flag: colour returned by a fill callback that must not get the shade step
function fillL(b, m, c, sw, fn, behind) {
  c = hx(c);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (!m.g(x, y) || (behind && b.g(x, y) !== -1)) continue;
    let base = fn ? fn(x, y) : c; if (base === undefined || base === null) base = c;
    if (base & NS) { b.s(x, y, base & 0xffffff); continue; }
    let shd = false; for (let k = 1; k <= sw; k++) if (!m.g(x - k, y)) { shd = true; break; }
    b.s(x, y, shd ? dk(base) : base);
  }
}
function closeHoles(m) {
  const add = [];
  for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++)
    if (!m.g(x, y) && (m.g(x + 1, y) + m.g(x - 1, y) + m.g(x, y + 1) + m.g(x, y - 1)) >= 3) add.push(y * m.w + x);
  add.forEach(i => { m.a[i] = 1; }); return m;
}
function part(b, m, c, sw, fn, mode) { closeHoles(m); olMask(b, m, mode === 2 ? 1 : mode); fillL(b, m, c, sw, fn, mode === 2); }

function ik(A, T, l1, l2, s, k) {
  let dx = T[0] - A[0], dy = T[1] - A[1], d = Math.hypot(dx, dy);
  if (d < 1e-3) { dx = 0; dy = 1; d = 1e-3; }
  const dd = clamp(d, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.001);
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / d, uy = dy / d, px = A[0] + ux * a, py = A[1] + uy * a;
  const c1 = [px - uy * h, py + ux * h], c2 = [px + uy * h, py - ux * h];
  const sc = c => s * (c[0] - px) + 0.3 * (c[1] - py);
  const c = sc(c1) >= sc(c2) ? c1 : c2;
  return [px + (c[0] - px) * k, py + (c[1] - py) * k];
}

// ---------------------------------------------------------------- poses (procedural, any height/weight)
// y: bob (+down)  x: upper-body lean  c: crouch (hips drop, knees bend)  lift:[L,R] foot lift  fx:[L,R] feet outward
// kn: knee splay (0..1)  run: knees forward (front-view foreshortening)  f: face 'smile'|'open'|'focus'
// h:[L,R] hand targets: [out, down, layer] in arm-lengths from the shoulder (out = away from body), or {b:[dx,dy], l} from the ball
// ball: {hd:[dx,dy]} from head-top centre | {sh:[dx,dy]} from shoulder-line centre | {fl:[dx,up]} on floor | {drib:t} under right hand
const HANG = [0.0, 1.0];
const POSE = {
  idle: [0, 0, 1, 1].map((y, i) => ({ y, h: i < 2 ? [HANG, HANG] : [[0.03, 0.97], [0.03, 0.97]] })),
  run: [0, 1, 2, 3, 4, 5].map(f => {
    const s = Math.sin((f + 0.5) / 6 * Math.PI * 2);
    const fwd = [-0.32, 0.52, 'f'], back = [0.17, 0.9], mid = [0.08, 0.97];
    const arm = t => t > 0.6 ? fwd : t > 0.1 ? [-0.1, 0.7, 'f'] : t < -0.6 ? back : mid;
    return { run: 1, y: Math.abs(s) < 0.6 ? 1 : 0, lift: [Math.round(Math.max(0, s) * 4), Math.round(Math.max(0, -s) * 4)], h: [arm(-s), arm(s)] };
  }),
  dribble: [[0, [0.22, 0.55], 0], [1, [0.24, 0.7], 0.5], [1, [0.22, 0.5], 1], [0, [0.22, 0.6], 0.45]].map(d => ({
    c: 2, y: d[0], kn: 0.5, fx: [1, 1], h: [[0.5, 0.55, 'f'], d[1]], ball: { drib: d[2] }
  })),
  // jump shot: posed by Shine in the pose lab (v11.4)
  shoot: [
    {c: 2, kn: 0.5, f: 'focus', ball: {sh: [1, 5]}, h: [{b: [-4, 5]}, {b: [1, 6]}], x: -2, tl: 2, kp: [[-5, 12], [-1, 11]]},
    {f: 'focus', ball: {hd: [-10, 14]}, h: [{b: [-5, 5]}, {b: [0, 4]}], hdx: 0, hd: -1},
    {y: -1, lift: [3, 3], kn: 0.4, f: 'focus', ball: {hd: [-8, -3]}, h: [{b: [-5, 1]}, {b: [3, 2]}], kp: [null, [-1, 12]]},
    {y: -1, lift: [3, 3], kn: 0.4, h: [[0.27, -0.76, 'f'], [-1.15, -1.29, 'f']], kp: [[-1, 9], [-1, 10]]}
  ],
  // v11.4 good dunkers: deep load, one-hand rise, ball cocked high behind the head, thrown down with a hand on the rim
  dunk: [
    { c: 5, tl: 2, kn: 0.8, fx: [2, 2], f: 'focus', ball: { sh: [0, 6] }, h: [{ b: [-4, 1] }, { b: [4, 1] }] },
    { y: -1, lift: [7, 2], kn: 0.45, f: 'focus', ball: { hd: [6, -4] }, h: [[0.55, -0.2, 'f'], { b: [0, 4] }] },
    { y: -1, lift: [5, 6], kn: 0.4, f: 'open', ball: { hd: [3, -8] }, h: [[0.5, -0.3], { b: [0, 3] }] },
    { y: 0, lift: [3, 3], kn: 0.5, f: 'open', h: [[0.3, -0.6], [0.05, -0.97, 'f']] }
  ],
  // v11.4 bad dunkers: barely off the floor, two hands the whole way, the ball just gets pushed over the rim
  dunkweak: [
    { c: 3, kn: 0.6, fx: [1, 1], f: 'focus', ball: { sh: [0, 6] }, h: [{ b: [-4, 1] }, { b: [4, 1] }] },
    { y: 0, lift: [2, 2], kn: 0.5, f: 'focus', ball: { hd: [0, -2] }, h: [{ b: [-4, 1] }, { b: [4, 1] }] },
    { y: -1, lift: [3, 3], kn: 0.45, f: 'focus', ball: { hd: [0, -5] }, h: [{ b: [-4, 2] }, { b: [4, 2] }] },
    { y: 0, lift: [1, 1], kn: 0.5, f: 'open', h: [[0.12, -0.88, 'f'], [0.12, -0.88, 'f']] }
  ],
  celebrate: [
    { f: 'open', h: [[0.35, -0.9], [0.35, -0.9]] },
    { y: -1, lift: [3, 3], kn: 0.45, f: 'open', h: [[0.5, -0.8], [0.5, -0.8]] },
    { c: 2, kn: 0.6, f: 'open', h: [[0.4, -0.85], [0.4, -0.85]] },
    { f: 'open', h: [[-0.25, 0.42, 'f'], [0.12, -0.95]] }
  ],
  defend: [
    { c: 3, fx: [3, 3], kn: 1, f: 'focus', h: [[0.8, 0.05], [0.55, -0.5]] },
    { c: 2, fx: [3, 3], kn: 1, f: 'focus', h: [[0.55, -0.5], [0.8, 0.05]] }
  ],
  // v10 bring-up (Shine): walk it up dribbling with the left hand, the other hand raised to call the play
  // (sig = fingers shown: 0 fist, 1-3 fingers; the frame picks the sign)
  signal: [[0, 0, 0], [1, 0.5, 1], [1, 1, 2], [0, 0.45, 3]].map(d => ({
    y: d[0], kn: 0.4, f: 'focus', ball: { drib: d[1] }, sig: d[2], h: [[0.14, -0.97], [0.22, 0.6]]
  })),
  // the iso size-up: low, wide and slow, the ball crossing hand to hand under the knees
  sizeup: [   // posed by Shine in the pose lab (v11.4)
    {c: 1, y: 0, kn: 1, fx: [3, 3], f: 'focus', ball: {fl: [17, 12]}, h: [[0.26, 1.47, 'f'], {b: [2, -7]}], x: -1, tl: -2, hx: 0, hdx: -3, hd: 5, kp: [[-3, 10], [2, 10]]},
    {c: 0, y: 0, kn: 1, fx: [3, 3], f: 'focus', ball: {fl: [11, 13]}, h: [[0.29, 1.21, 'f'], {b: [2, 0]}], hdx: -3, hd: 5, x: -2, tl: -2, kp: [[-6, 11], [0, 10]], hx: 0},
    {c: 0, y: 1, kn: 1, fx: [3, 3], f: 'focus', ball: {fl: [-1, 3]}, h: [{b: [-15, -15]}, {b: [4, -2]}], x: -2, tl: -2, hdx: -2, hd: 5, hx: 0, kp: [[-7, 11], [-1, 11]]},
    {c: 0, y: 0, kn: 1, fx: [3, 3], f: 'focus', ball: {fl: [-15, 15]}, h: [{b: [-3, -5]}, [0.08, 1.28, 'f']], x: -5, tl: -1, hdx: -3, hd: 7, hx: 0, kp: [[-4, 11], [-1, 11]]},
    {c: 0, y: 0, kn: 1, fx: [3, 3], f: 'focus', ball: {fl: [-13, 11]}, h: [{b: [-4, -2]}, [0.53, 0.99, 'f']], x: -3, tl: 1, hx: -1, hdx: 0, hd: 5, kp: [[0, 11], [2, 13]]},
    {c: 0, y: 1, kn: 1, fx: [3, 3], f: 'focus', ball: {fl: [11, 5]}, h: [{b: [-22, -8]}, {b: [17, -15]}], x: 0, tl: -1, hx: 0, kp: [[-2, 9], [4, 10]], hdx: 0, hd: 5}
  ],
  // triple threat: ball on the hip, then a jab step
  // v11.2 setting a screen: feet set wider than the shoulders, knees bent, hips low, arms crossed in front of the body
  // (legal: hands in, not out), chest square. He doesn't move; the brace just breathes.
  screen: [
    { c: 3, fx: [6, 6], kn: 0.8, f: 'focus', h: [[-0.25, 0.62, 'f'], [-0.25, 0.58, 'f']] },
    { c: 4, y: 0, fx: [6, 6], kn: 0.8, f: 'focus', h: [[-0.25, 0.6, 'f'], [-0.25, 0.56, 'f']] }
  ],
  triple: [
    { c: 3, kn: 0.7, fx: [2, 2], f: 'focus', ball: { sh: [6, 11] }, h: [{ b: [-3, -1] }, { b: [3, 1] }] },
    { c: 4, x: 2, kn: 0.8, fx: [1, 4], lift: [0, 1], f: 'focus', ball: { sh: [8, 12] }, h: [{ b: [-3, -1] }, { b: [3, 1] }] }
  ],
  // post-up: back to the basket, low dribble, the off arm out as an arm bar
  post: [[0, 0.2], [1, 0.8], [1, 0.4], [0, 1]].map(d => ({
    c: 4, y: d[0], kn: 0.9, fx: [2, 2], f: 'focus', ball: { drib: d[1] }, h: [[0.85, 0.15, 'f'], [0.3, 0.6]]
  }))
};

// ---------------------------------------------------------------- v11 live-game poses (Shine: real movement, not cartoon hops)
// front/back rig versions; the side-on versions of the gaits are in SIDE below
const TAU = Math.PI * 2;
const gait8 = (fn) => [0, 1, 2, 3, 4, 5, 6, 7].map(f => fn(Math.sin(f / 8 * TAU), Math.cos(f / 8 * TAU), f));
Object.assign(POSE, {
  // the walk (v11.2): upright and smooth, no wobble; arms hang straight and swing a little with the opposite leg
  walk: gait8((s, c) => ({
    y: Math.abs(s) > 0.7 ? 1 : 0, kn: 0.2, f: 'focus',
    lift: [Math.round(Math.max(0, s) * 2), Math.round(Math.max(0, -s) * 2)],
    h: [[0.03, 0.99 - Math.max(0, -s) * 0.07, s < -0.3 ? 'f' : 'm'], [0.03, 0.99 - Math.max(0, s) * 0.07, s > 0.3 ? 'f' : 'm']]
  })),
  run: gait8((s, c) => ({
    run: 1, y: Math.abs(s) < 0.5 ? 1 : 0, f: 'focus',
    lift: [Math.round(Math.max(0, s) * 5), Math.round(Math.max(0, -s) * 5)],
    h: [s < -0.3 ? [-0.3, 0.5, 'f'] : s > 0.3 ? [0.18, 0.82] : [0.02, 0.7], s > 0.3 ? [-0.3, 0.5, 'f'] : s < -0.3 ? [0.18, 0.82] : [0.02, 0.7]]
  })),
  sprint: gait8((s, c) => ({
    run: 1, y: Math.abs(s) < 0.5 ? 1 : 0, f: 'focus', c: 1,
    lift: [Math.round(Math.max(0, s) * 7), Math.round(Math.max(0, -s) * 7)],
    h: [s < -0.3 ? [-0.36, 0.36, 'f'] : s > 0.3 ? [0.22, 0.75] : [0.0, 0.6], s > 0.3 ? [-0.36, 0.36, 'f'] : s < -0.3 ? [0.22, 0.75] : [0.0, 0.6]]
  })),
  // walking it up: low controlled dribble on the strong side, the off arm loose and protective
  dribwalk: gait8((s, c, f) => ({
    y: Math.abs(s) > 0.6 ? 1 : 0, x: Math.round(s), kn: 0.35, c: 1, f: 'focus',
    lift: [Math.round(Math.max(0, s) * 2), Math.round(Math.max(0, -s) * 2)],
    ball: { drib: [0, 0.55, 1, 0.5][f % 4] }, h: [[0.32, 0.6, 'f'], [0.24, [0.55, 0.7, 0.45, 0.62][f % 4]]]
  })),
  dribrun: gait8((s, c, f) => ({
    run: 1, y: Math.abs(s) < 0.5 ? 1 : 0, c: 1, f: 'focus',
    lift: [Math.round(Math.max(0, s) * 4), Math.round(Math.max(0, -s) * 4)],
    ball: { drib: [0, 0.6, 1, 0.55][f % 4] }, h: [s > 0.3 ? [-0.25, 0.5, 'f'] : [0.15, 0.75], [0.3, [0.5, 0.65, 0.42, 0.6][f % 4]]]
  })),
  // on-ball defence: down in a stance, wide base, hands active
  // v11.2 arms long and active, not bowed: one hand up in the passing lane, the other out low by the ball, elbows down
  stance: [
    { c: 4, fx: [4, 4], kn: 1, f: 'focus', h: [[0.75, 0.66], [0.35, -0.2, 'f']] },
    { c: 4, y: 1, fx: [4, 4], kn: 1, f: 'focus', h: [[0.35, -0.2, 'f'], [0.75, 0.66]] }
  ],
  // the slide (drawn moving to screen-right; flipped for the other way): lead foot out, trail foot follows, never crossing
  // v11.2 posed by Shine in the pose lab
  slide: [
    {c: 4, fx: [11, 11], kn: 1, f: 'focus', h: [[0.68, 0.86, 'f'], [0.78, 0.78, 'f']], x: 2, tl: -2, kp: [[-10, 12], [8, 5]], hx: 1},
    {c: 5, x: 3, fx: [10, 15], kn: 1, f: 'focus', h: [[0.58, 0.78], [0.64, 0.7]], hx: 0, tl: 0},
    {c: 4, y: 1, x: 6, fx: [2, 11], kn: 1, f: 'focus', h: [[0.6, 0.76], [0.62, 0.72]], tl: 0},
    {c: 5, x: 5, fx: [9, 9], kn: 1, f: 'focus', h: [[0.62, 0.74], [0.64, 0.7]], tl: 2, hx: 4}
  ],
  // v11.2 the crossover snatch (Shine's reference): coming out of a drive to screen-right, plant wide and low, the ball
  // snaps low across the body from the right hand to the left, the chest swings over and he pushes off the right foot
  // v11.2 posed by Shine in the pose lab
  cross: [
    {c: 7, tl: 4, hd: 2, x: 8, hx: -2, fx: [12, 4], kn: 1, f: 'focus', ball: {fl: [22, 6]}, h: [[-0.12, 0.95, 'f'], {b: [3, -2]}], kp: [[-4, 11], null]},
    {c: 8, tl: 4, x: 14, hx: 0, fx: [9, 15], kn: 1, f: 'focus', ball: {fl: [24, 11]}, h: [[0.35, 0.85, 'f'], {b: [4, -7]}], kp: [[3, 9], null], hdx: 1, hd: 4},
    {c: 8, tl: 5, x: -5, hx: -1, fx: [6, 16], kn: 1, f: 'focus', ball: {fl: [-20, 10]}, h: [{b: [-6, -2]}, [-0.28, 1.18, 'f']]},
    {c: 7, tl: 6, hd: 2, x: -9, hx: -1, fx: [4, 13], kn: 1, f: 'focus', ball: {fl: [-20, 3]}, h: [{b: [1, -4]}, [-0.12, 0.95, 'f']], kp: [null, [-3, 12]]}
  ],
  // (the drive itself is worked out, not posed: see v91 the stride)
  drive: [], drivef: [],
  // the hesitation: hard stop, rise up like it's a pull-up (eyes to the rim), then drop and burst
  hesi: [
    { c: 3, kn: 0.6, fx: [2, 2], f: 'focus', ball: { drib: 0.75 }, h: [[0.45, 0.45, 'f'], [0.3, 0.62]] },
    { y: -1, kn: 0.2, f: 'focus', ball: { sh: [5, 4] }, h: [{ b: [-4, 1] }, { b: [3, 2] }] },
    { c: 4, x: 2, kn: 0.9, fx: [1, 4], f: 'focus', ball: { fl: [8, 4] }, h: [[0.5, 0.35, 'f'], { b: [1, -4] }] },
    { c: 3, x: 4, kn: 0.8, fx: [0, 5], lift: [3, 0], f: 'focus', ball: { fl: [10, 9] }, h: [[0.2, 0.55, 'f'], { b: [0, -4] }] }
  ],
  // the step-back: jab at the defence, hop back off the front foot, land balanced and rise
  stepback: [
    { c: 3, x: 2, kn: 0.8, fx: [0, 4], lift: [0, 1], f: 'focus', ball: { drib: 0.6 }, h: [[0.5, 0.4, 'f'], [0.35, 0.6]] },
    { c: 1, y: -2, kn: 0.5, lift: [3, 3], fx: [2, 2], f: 'focus', ball: { sh: [6, 9] }, h: [{ b: [-4, 0] }, { b: [3, 1] }] },
    { c: 4, kn: 1, fx: [3, 3], f: 'focus', ball: { sh: [2, 6] }, h: [{ b: [-4, 1] }, { b: [4, 1] }] },
    { c: 2, kn: 0.5, f: 'focus', ball: { sh: [1, 5] }, h: [{ b: [-4, 1] }, { b: [4, 2] }] }
  ],
  // the layup: two-hand gather, plant, drive the knee up, extend and lay it off the glass (last frame: ball gone)
  layup: [
    { c: 3, kn: 0.7, fx: [1, 3], f: 'focus', ball: { sh: [3, 7] }, h: [{ b: [-4, 0] }, { b: [4, 1] }] },
    { y: -1, kn: 0.4, lift: [0, 5], f: 'focus', ball: { hd: [6, 4] }, h: [{ b: [-4, 1] }, { b: [3, 3] }] },
    { y: -2, kn: 0.6, lift: [1, 9], f: 'focus', ball: { hd: [6, -7] }, h: [[0.3, -0.4], { b: [0, 4] }] },
    { y: -2, kn: 0.6, lift: [1, 7], f: 'open', h: [[0.4, -0.1], [0.12, -0.97, 'f']] }
  ],
  pass: [
    { c: 2, kn: 0.5, fx: [1, 2], f: 'focus', ball: { sh: [0, 8] }, h: [{ b: [-4, 0] }, { b: [4, 0] }] },
    { c: 2, x: 1, kn: 0.5, fx: [0, 4], f: 'focus', h: [[0.2, 0.4, 'f'], [0.2, 0.4, 'f']] }
  ],
  reach: [
    { c: 3, kn: 0.7, fx: [2, 2], f: 'focus', h: [[0.35, -0.55], [0.35, -0.55]] },
    { y: -1, kn: 0.4, lift: [2, 2], f: 'open', h: [[0.1, -0.98], [0.2, -0.95]] }
  ],
  // v56 (Shine: "you reach on that arm"): a one-armed swipe at the ball, drawn reaching screen-right (the scene mirrors it to
  // the side he reaches on): cock it, stab it in low across his body, pull it back
  swipe: [
    { x: 1, c: 3, kn: 0.7, fx: [1, 4], f: 'focus', h: [[0.55, 0.5], [0.5, 0.82]] },
    { x: 3, hx: 1, c: 4, tl: 1, kn: 0.8, fx: [0, 6], lift: [2, 0], f: 'focus', h: [[-0.92, 0.4], [0.62, 0.75]] },
    { x: 2, c: 3, kn: 0.7, fx: [1, 5], f: 'open', h: [[-0.55, 0.8], [0.55, 0.82]] }
  ],
  // caught leaning the wrong way: weight gone, arms out for balance
  stumble: [
    { x: -3, c: 2, kn: 0.6, fx: [0, 4], lift: [0, 2], f: 'open', h: [[1.0, 0.1], [0.55, 0.6]] },
    { x: -2, c: 3, kn: 0.8, fx: [5, 0], f: 'open', h: [[0.85, 0.45], [1.0, 0.05]] }
  ],
  // v51 (Shine: "if they slide left because the guy was driving left but they cross over it should freeze you in the
  // direction you were going with a little stumble"). Drawn going screen-right, mirrored by the scene: he plants the lead
  // foot wide with everything still going that way, hops once on it with his arms out, then stops and twists back.
  frozen: [
    { x: 5, hx: 3, c: 4, tl: 1, kn: 0.8, fx: [-2, 8], lift: [4, 0], f: 'shock', h: [[0.9, -0.4], [0.8, 0.45]] },
    { x: 6, hx: 3, c: 3, tl: 2, kn: 0.7, fx: [0, 7], lift: [1, 3], f: 'shock', h: [[0.95, -0.15], [0.9, -0.3]] },
    { x: 1, hx: 2, c: 3, kn: 0.8, fx: [1, 7], f: 'frown', h: [[0.95, 0.15], [0.45, 0.7]] }
  ],
  // v55 (Shine): the fadeaway. The shot itself, but he's going away from it: the off knee kicks up (the one-legged fade),
  // the upper body sits back, and he lands a long way from where he left.
  fade: [
    { c: 3, kn: 0.6, f: 'focus', ball: { sh: [1, 5] }, h: [{ b: [-4, 5] }, { b: [1, 6] }], x: -3, tl: 2, kp: [[-5, 12], [-1, 11]] },
    { x: -2, f: 'focus', lift: [4, 0], ball: { hd: [-10, 14] }, h: [{ b: [-5, 5] }, { b: [0, 4] }], hdx: -1, hd: -1, kp: [[-4, 8], null] },
    { x: -3, y: -1, lift: [9, 2], kn: 0.5, f: 'focus', ball: { hd: [-8, -3] }, h: [{ b: [-5, 1] }, { b: [3, 2] }], kp: [[-5, 5], [-1, 12]] },
    { x: -3, y: -1, lift: [8, 2], kn: 0.5, h: [[0.27, -0.76, 'f'], [-1.15, -1.29, 'f']], kp: [[-5, 5], [-1, 10]] }
  ],
  // v18 the ankle-breaker (the tutorial flashback). v18.1 (Shine: "it looks weird"): it was a tidy squat straight down.
  // Now he goes the way he was sliding (drawn sliding screen-right, mirrored by the scene): the lead foot shoots out from
  // under him, his arms fly up, he goes over backwards with that leg in the air, lands on the seat of his shorts, rocks
  // once and stays there on one hand watching you go. Frames are functions of the body so any size sits on the floor.
  fall: [
    D => ({ x: 3, c: 2, kn: 0.5, fx: [1, 8], f: 'shock', h: [[0.9, 0.1], [0.9, -0.2]] }),
    D => ({ x: -2, hx: 2, c: 4, kn: 0.6, fx: [2, 9], lift: [0, 4], f: 'shock', h: [[1.0, -0.5], [0.9, -0.4]] }),
    D => ({ x: -5, hx: 1, c: Math.round(D.legLen * 0.5), tl: -1, kn: 0.9, fx: [3, 9], lift: [0, 7], f: 'shock', h: [[0.9, 0.55], [1.0, -0.25]] }),
    D => ({ x: -4, c: D.legLen - 5, tl: -2, kn: 1, fx: [6, 10], lift: [0, 6], kp: [[-5, -4], null], f: 'shock', h: [[0.85, 0.8], [0.9, 0.25]] }),
    D => ({ x: -2, c: D.legLen - 5, tl: 1, hd: 1, kn: 1, fx: [7, 10], lift: [0, 1], kp: [[-5, -5], [6, -2]], f: 'shock', h: [[0.8, 0.82], [0.8, 0.72]] }),
    D => ({ x: -1, c: D.legLen - 5, kn: 1, fx: [7, 10], kp: [[-5, -5], [6, -3]], f: 'frown', h: [[0.8, 0.82], [0.72, 0.5]] })
  ]
});
// v19 the La Liga flashback (Shine): the uncle, and you at fourteen. Front rig like everything else; the ones that go
// somewhere are drawn heading screen-right and mirrored by the scene. A pose may be a function of the body it is drawn
// on (D), so a fall sits a short boy and a big man on the floor alike.
const UARM = [[-0.5, 0.42, 'f'], [-0.5, 0.52, 'f']];   // arms folded over the chest
Object.assign(POSE, {
  unc_idle: [{ f: 'flat', h: UARM }, { f: 'flat', h: UARM }, { y: 1, f: 'flat', h: UARM }, { y: 1, f: 'flat', h: UARM }],
  unc_talk: [{ f: 'flat', h: UARM }, { f: 'flat_open', h: UARM }, { f: 'flat', h: [UARM[0], [0.5, 0.38]] }, { y: 1, f: 'flat_open', h: [UARM[0], [0.55, 0.3]] }],
  // the laugh: head back, eyes shut, both hands on a belly that is going up and down
  unc_laugh: [
    { hd: -2, f: 'laugh', h: [[-0.12, 0.78, 'f'], [-0.12, 0.78, 'f']] },
    { y: 2, x: -1, hd: -1, f: 'laugh', h: [[-0.1, 0.7, 'f'], [-0.14, 0.72, 'f']] },
    { hd: -3, f: 'laugh', h: [[-0.14, 0.76, 'f'], [-0.1, 0.8, 'f']] },
    { y: 2, x: 1, hd: -1, f: 'laugh', h: [[-0.14, 0.72, 'f'], [-0.1, 0.7, 'f']] }
  ],
  // "come here": one hand out, the fingers curling in
  unc_beckon: [{ f: 'flat', h: [[0.02, 0.98], [0.62, 0.12]] }, { f: 'flat_open', h: [[0.02, 0.98], [0.34, -0.2, 'f']] }, { f: 'flat', h: [[0.02, 0.98], [0.6, 0.1]] }, { f: 'flat_open', h: [[0.02, 0.98], [0.34, -0.2, 'f']] }],
  // the shove (heading screen-right): he turns, loads both hands by his chest, and throws them through whoever is there
  unc_wind: [
    { x: -2, hx: 0, c: 2, kn: 0.6, fx: [2, 3], f: 'focus', h: [[-0.2, 0.3, 'f'], [0.1, 0.25, 'f']] },
    { x: -4, hx: -1, c: 3, kn: 0.7, fx: [3, 3], f: 'focus', h: [[-0.1, 0.22, 'f'], [-0.08, 0.2, 'f']] }
  ],
  unc_shove: [
    { x: 2, hx: 0, c: 3, kn: 0.7, fx: [1, 5], f: 'open', h: [[-0.5, 0.16, 'f'], [0.55, 0.1, 'f']] },
    { x: 6, hx: 2, c: 3, tl: 1, kn: 0.7, fx: [0, 8], lift: [1, 0], f: 'open', h: [[-0.98, 0.06, 'f'], [1.0, 0.0, 'f']] },
    { x: 7, hx: 3, c: 4, tl: 1, kn: 0.8, fx: [-1, 8], lift: [2, 0], f: 'open', h: [[-0.98, 0.1, 'f'], [1.0, 0.04, 'f']] }
  ],
  // nobody there: his own weight takes him past the spot, arms going round, and over
  unc_miss: [
    { x: 8, hx: 3, c: 4, tl: 2, kn: 0.8, fx: [-2, 7], lift: [4, 0], f: 'open', h: [[-0.9, -0.2, 'f'], [0.95, -0.35, 'f']] },
    { x: 9, hx: 4, c: 6, tl: 4, kn: 0.9, fx: [-3, 6], lift: [7, 0], f: 'open', h: [[-0.7, 0.5, 'f'], [0.9, 0.3, 'f']] },
    { x: 10, hx: 5, c: 9, tl: 6, kn: 1, fx: [-3, 5], lift: [9, 1], f: 'open', h: [[-0.5, 0.8, 'f'], [0.85, 0.6, 'f']] }
  ],
  unc_down: [{}, {}, {}],   // on the floor (see LIE below)
  // you, shoved: knocked sideways, a foot off the floor, then down on the seat of your shorts
  shoved: [
    { x: 3, hx: -1, c: 1, lift: [4, 0], fx: [0, 3], f: 'open', h: [[0.9, -0.3], [0.8, 0.15]] },
    { x: 5, hx: 1, c: 3, kn: 0.8, lift: [6, 0], fx: [-1, 5], f: 'open', h: [[1.0, -0.5], [0.95, 0.35]] }
  ],
  tumble: [
    D => ({ x: 4, c: Math.round(D.legLen * 0.45), tl: -1, kn: 1, fx: [3, 6], lift: [3, 0], f: 'open', h: [[0.95, 0.0], [0.9, 0.45]] }),
    D => ({ x: 2, c: D.legLen - 4, tl: -1, kn: 1, fx: [5, 7], lift: [1, 0], f: 'open', h: [[0.9, 0.5], [0.85, 0.65]] }),
    D => ({ c: D.legLen - 2, kn: 1, fx: [7, 7], f: 'open', h: [[0.8, 0.82], [0.8, 0.82]] }),
    D => ({ c: D.legLen - 2, kn: 1, fx: [7, 7], f: 'frown', h: [[0.8, 0.82], [0.8, 0.82]] })
  ],
  getup: [
    D => ({ x: -1, c: Math.round(D.legLen * 0.75), kn: 1, fx: [5, 5], f: 'frown', h: [[0.75, 0.8], [0.3, 0.6, 'f']] }),
    D => ({ c: Math.round(D.legLen * 0.45), kn: 0.8, fx: [3, 3], f: 'frown', h: [[0.3, 0.8], [0.2, 0.7, 'f']] }),
    D => ({ c: Math.round(D.legLen * 0.15), kn: 0.5, fx: [1, 1], f: 'frown', h: [[0.1, 0.95], [0.1, 0.95]] }),
    { f: 'frown' }
  ],
  frown: [{ f: 'frown' }, { f: 'frown' }, { y: 1, f: 'frown' }, { y: 1, f: 'frown' }]
});
// v20 the Chosen One flashback (Shine): the back seat of the car. You in a hoodie with the paper, and your mother beside
// you. Everybody is sitting, so only what is above the seat matters: the scene hides the legs. In the front view she is
// on the right of the picture and you are on the left, so her arm 0 (screen-left) is the one that reaches you.
const LAP = [[-0.15, 0.8, 'f'], [-0.15, 0.8, 'f']], MLAP = [-0.2, 0.72, 'f'];
Object.assign(POSE, {
  co_read: [{ hd: 2, f: 'flat', h: [[-0.1, 0.55, 'f'], [-0.1, 0.55, 'f']] }, { y: 1, hd: 2, f: 'flat', h: [[-0.1, 0.55, 'f'], [-0.1, 0.55, 'f']] }],
  co_sit: [{ hd: 1, f: 'flat', h: LAP }, { y: 1, hd: 1, f: 'flat', h: LAP }],
  // smacked: the head goes forward and the hands come up, then one of them finds the spot
  co_ow: [{ y: 3, hd: 4, f: 'shock', h: [[0.75, -0.15], [0.75, -0.15]] }, { y: 1, hd: 2, f: 'shock', h: [[0.55, 0.2], [0.6, 0.3]] }],
  co_rub: [{ hd: 1, f: 'frown', h: [[0.22, -0.6, 'b'], LAP[1]] }, { y: 1, hd: 1, f: 'frown', h: [[0.32, -0.56, 'b'], LAP[1]] }],
  co_sulk: [{ y: 1, hd: 1, f: 'flat', h: UARM }, { y: 2, hd: 1, f: 'flat', h: UARM }],
  co_hear: [{ hdx: 1, f: 'sorry', h: LAP }, { y: 1, hdx: 1, f: 'sorry', h: LAP }],
  co_nod: [{ hdx: 1, f: 'sorry', h: LAP }, { hdx: 1, hd: 2, f: 'sorry', h: LAP }],
  // her
  mom_sit: [{ f: 'mad', h: UARM }, { y: 1, f: 'mad', h: UARM }],
  mom_smack: [
    { x: -1, f: 'mad_open', h: [[0.5, -0.9], MLAP] },
    { x: -4, hx: -1, f: 'mad_open', h: [[1.0, -0.3], MLAP] },
    { x: -3, hx: -1, f: 'mad', h: [[0.95, 0.12], MLAP] }
  ],
  mom_wag: [
    { f: 'mad_open', h: [[0.28, -0.52, 'f'], MLAP] }, { x: -1, f: 'mad', h: [[0.5, -0.46, 'f'], MLAP] },
    { f: 'mad_open', h: [[0.28, -0.52, 'f'], MLAP] }, { x: -1, y: 1, f: 'mad_open', h: [[0.5, -0.46, 'f'], MLAP] }
  ],
  mom_talk: [{ f: 'mad', h: [MLAP, [0.4, 0.42]] }, { f: 'mad_open', h: [MLAP, [0.55, 0.3]] }, { y: 1, f: 'mad', h: [MLAP, [0.45, 0.38]] }, { f: 'mad_open', h: [MLAP, [0.6, 0.22]] }],
  // "a shoe box": this big
  mom_box: [{ f: 'mad_open', h: [[-0.08, 0.28, 'f'], [-0.08, 0.28, 'f']] }, { y: 1, f: 'mad', h: [[0.05, 0.3, 'f'], [0.05, 0.3, 'f']] }],
  // a hand flat on her chest
  mom_heart: [{ f: 'moved', h: [MLAP, [-0.52, 0.36, 'f']] }, { f: 'moved_open', h: [MLAP, [-0.52, 0.36, 'f']] }, { y: 1, f: 'moved', h: [MLAP, [-0.5, 0.4, 'f']] }, { y: 1, f: 'moved_open', h: [MLAP, [-0.5, 0.4, 'f']] }],
  // the same hand that hit you, on your shoulder
  mom_soft: [{ x: -2, f: 'fond', h: [[0.98, 0.02], MLAP] }, { x: -2, f: 'fond_open', h: [[0.98, 0.02], MLAP] }, { x: -2, y: 1, f: 'fond', h: [[0.98, 0.06], MLAP] }],
  mom_fond: [{ f: 'fond', h: [MLAP, MLAP] }, { y: 1, f: 'fond', h: [MLAP, MLAP] }],
  // the photographers: a camera held up to the face
  co_pap: [{ h: [[-0.2, -0.22, 'f'], [-0.2, -0.22, 'f']] }, { y: 1, h: [[-0.2, -0.22, 'f'], [-0.2, -0.22, 'f']] }, { h: [[-0.2, -0.22, 'f'], [0.3, -0.95]] }],
  // the cover of the magazine, and the line after the second free throw
  co_cover: [{ f: 'smirk', h: UARM }],
  co_gaze: [{ f: 'flat' }],
  co_bow: [{ hd: 1, f: 'frown' }, { hd: 2, f: 'frown' }, { hd: 3, f: 'frown' }, { hd: 3, f: 'frown' }]
});
// v59 (Shine: "revamp the finishing, the dunk animations are lame and one dimensional, add posterizations and add
// underhand layups away from where the defender is"). Four frames each like the shot (gather, rise, release, follow),
// the euro six (two steps first). The layups that go somewhere (scoop, reverse, euro) are drawn finishing screen-right
// and mirrored by the scene to the side away from the defender.
const LOAD = { c: 5, tl: 2, kn: 0.8, fx: [2, 2], f: 'focus', ball: { sh: [0, 6] }, h: [{ b: [-4, 1] }, { b: [4, 1] }] };
Object.assign(POSE, {
  // the rim-rattler: both hands, straight up and through it, hanging on with both
  dunk2: [
    LOAD,
    { y: -1, lift: [6, 6], kn: 0.5, f: 'focus', ball: { hd: [0, -5] }, h: [{ b: [-4, 2] }, { b: [4, 2] }] },
    { y: -1, lift: [7, 7], kn: 0.4, f: 'open', ball: { hd: [0, -11] }, h: [{ b: [-4, 2] }, { b: [4, 2] }] },
    { lift: [4, 4], kn: 0.6, fx: [2, 2], f: 'open', h: [[0.12, -0.95, 'f'], [0.12, -0.95, 'f']] }
  ],
  // the tomahawk: one hand, the ball cocked way up and back, thrown down from the top
  tomahawk: [
    { c: 5, tl: 2, kn: 0.8, fx: [2, 2], f: 'focus', ball: { sh: [2, 5] }, h: [{ b: [-4, 1] }, { b: [3, 1] }] },
    { y: -1, x: -1, hd: 1, lift: [7, 3], kn: 0.5, f: 'focus', ball: { hd: [-4, -4] }, h: [[0.6, -0.5, 'f'], { b: [3, 2] }] },
    { y: -1, x: 1, lift: [6, 6], kn: 0.4, f: 'open', ball: { hd: [2, -13] }, h: [[0.55, -0.3], { b: [0, 3] }] },
    { lift: [3, 3], kn: 0.5, f: 'open', h: [[0.5, -0.2], [0.05, -0.97, 'f']] }
  ],
  // the windmill: the ball swung down past the hip and all the way round over the top
  windmill: [
    LOAD,
    { y: -1, lift: [6, 2], kn: 0.5, f: 'focus', ball: { sh: [12, 15] }, h: [[0.5, -0.3], { b: [-2, -3] }] },
    { y: -1, lift: [6, 6], kn: 0.4, f: 'open', ball: { hd: [10, -9] }, h: [[0.6, -0.2], { b: [-1, 2] }] },
    { lift: [3, 3], kn: 0.5, f: 'open', h: [[0.55, -0.15], [0.05, -0.97, 'f']] }
  ],
  // the reverse jam: back to it, leaning away, both hands back over his head
  dunkrev: [
    { c: 4, kn: 0.7, fx: [2, 2], f: 'focus', ball: { sh: [0, 6] }, h: [{ b: [-4, 1] }, { b: [4, 1] }] },
    { y: -1, x: -2, hd: -2, lift: [5, 5], kn: 0.5, f: 'focus', ball: { hd: [-2, -5] }, h: [{ b: [-4, 2] }, { b: [4, 2] }] },
    { y: -1, x: -3, hd: -3, lift: [6, 6], kn: 0.5, f: 'open', ball: { hd: [-5, -10] }, h: [{ b: [-4, 2] }, { b: [4, 2] }] },
    { x: -2, lift: [3, 3], kn: 0.5, f: 'open', h: [[0.2, -0.95, 'f'], [0.2, -0.95, 'f']] }
  ],
  // the poster: a knee up into the man, the ball cocked, thrown down on him, hanging there over him
  poster: [
    { c: 5, tl: 2, kn: 0.8, fx: [2, 3], f: 'focus', ball: { sh: [2, 5] }, h: [{ b: [-4, 1] }, { b: [3, 1] }] },
    { y: -2, x: 1, lift: [10, 2], kn: 0.3, f: 'focus', ball: { hd: [6, -10] }, h: [[0.7, -0.1, 'f'], { b: [0, 3] }] },
    { y: -2, x: 2, lift: [9, 4], kn: 0.4, f: 'open', ball: { hd: [1, -6] }, h: [[0.7, 0.1, 'f'], { b: [0, 3] }] },
    { lift: [6, 3], kn: 0.6, fx: [1, 4], f: 'open', h: [[0.7, 0.2], [0.05, -0.97, 'f']] }
  ],
  // the scoop: underhand, palm up, the ball carried out away from the man on his hip and rolled up off the fingers
  scoop: [
    { c: 3, x: 1, kn: 0.7, fx: [0, 4], f: 'focus', ball: { sh: [6, 9] }, h: [{ b: [-4, 0] }, { b: [3, 2] }] },
    { y: -1, x: 1, kn: 0.4, lift: [6, 0], f: 'focus', ball: { sh: [9, 8] }, h: [[0.4, 0.3, 'f'], { b: [0, 3] }] },
    { y: -2, x: 2, kn: 0.5, lift: [9, 1], f: 'focus', ball: { hd: [13, 3] }, h: [[0.45, 0.2], { b: [-1, 3] }] },
    { y: -2, x: 2, kn: 0.6, lift: [7, 1], f: 'open', h: [[0.45, 0.25], [0.95, -0.3, 'f']] }
  ],
  // the reverse layup: under the rim and out the other side, flipped up backwards over his head off the glass
  revlay: [
    { c: 3, x: 2, kn: 0.7, fx: [0, 4], f: 'focus', ball: { sh: [4, 8] }, h: [{ b: [-4, 0] }, { b: [3, 1] }] },
    { y: -1, x: 1, hd: -1, kn: 0.4, lift: [0, 6], f: 'focus', ball: { hd: [-3, 0] }, h: [{ b: [-3, 3] }, { b: [3, 2] }] },
    { y: -2, x: -1, hd: -2, kn: 0.5, lift: [1, 9], f: 'focus', ball: { hd: [-9, -7] }, h: [{ b: [0, 3] }, [0.4, -0.1]] },
    { y: -2, x: -1, kn: 0.6, lift: [1, 7], f: 'open', h: [[0.3, -0.95, 'f'], [0.4, 0]] }
  ],
  // the euro step: one step at him, a long one away with the ball swung across out of reach, then up and lay it in
  euro: [
    { c: 3, x: -3, hx: -2, tl: -1, kn: 0.7, fx: [7, -1], lift: [0, 2], f: 'focus', ball: { sh: [-7, 7] }, h: [{ b: [-4, 0] }, { b: [4, 1] }] },
    { c: 5, x: 4, hx: 3, tl: 2, kn: 0.9, fx: [-2, 10], lift: [2, 0], f: 'focus', ball: { sh: [9, 6] }, h: [{ b: [-4, 0] }, { b: [4, 1] }] },
    { c: 3, x: 2, kn: 0.7, fx: [1, 4], f: 'focus', ball: { sh: [4, 7] }, h: [{ b: [-4, 0] }, { b: [4, 1] }] },
    { y: -1, x: 2, kn: 0.4, lift: [6, 0], f: 'focus', ball: { hd: [6, 3] }, h: [{ b: [-4, 1] }, { b: [3, 3] }] },
    { y: -2, x: 2, kn: 0.5, lift: [8, 1], f: 'focus', ball: { hd: [7, -7] }, h: [[0.35, -0.3], { b: [0, 4] }] },
    { y: -2, x: 2, kn: 0.6, lift: [6, 1], f: 'open', h: [[0.4, -0.1], [0.12, -0.97, 'f']] }
  ]
});
Object.keys(POSE).forEach(k => { POSES[k] = POSE[k].length; });

function rig(D, P) {
  // v11.2 x: shoulders sideways, hx: hips sideways (the torso shears between them = a lean), tl: the upper body drops
  // further than the hips (a deep lean / bend)
  const S = [-1, 1], ox = P.x || 0, oy = (P.y || 0) + (P.c || 0), hxs = P.hx || 0, oyS = oy + (P.tl || 0);
  const hipY = D.hipY + oy, head = [CX - 7 + ox + (P.hdx || 0), D.headTop + oyS + (P.hd || 0)];   // hd: the head sinks forward of the shoulders
  const hips = S.map((s, i) => [CX + hxs + (P.hp ? P.hp[i] : s * D.hx), hipY]);   // v128 hp: turned hips, seen part side-on
  const shs = S.map(s => [CX + ox + s * D.sx, D.shY + oyS + 0.5 + D.armW / 2]);
  const legs = S.map((s, i) => {
    const hip = hips[i], lift = P.lift ? P.lift[i] : 0, fx = P.fx ? P.fx[i] : 0;
    let ax = hip[0] + s * fx, ay = D.ankleY - lift;
    const dx = ax - hip[0], dy = ay - hip[1], d = Math.hypot(dx, dy);
    if (d > D.legLen) { ax = hip[0] + dx / d * D.legLen; ay = hip[1] + dy / d * D.legLen; }
    ax = Math.round(ax); ay = Math.round(ay);
    let knee;
    if (P.run) { const t = D.thighLen / D.legLen; knee = [hip[0] + (ax - hip[0]) * t, hip[1] + (ay - hip[1]) * t]; }
    else knee = ik(hip, [ax, ay], D.thighLen, D.shinLen, s * (P.kd ? P.kd[i] : 1), (P.kn === undefined ? 0.35 : P.kn) * (P.kb ? P.kb[i] : 1));   // kd: -1 bends the knee inward (a crossing step); kb: how far each knee bends, below 0 = inward (v18.2, blends smoothly)
    if (P.kp && P.kp[i]) knee = [hip[0] + P.kp[i][0], hip[1] + P.kp[i][1]];   // kp: a knee placed by hand (pose lab)
    return { hip, knee, ank: [ax, ay], s, sole: P.sole ? P.sole[i] : 0, toe: P.toe ? P.toe[i] : null };
  });
  const bs = P.ball; let ball = null, arms = null;
  const placeBall = () => {
    let x = 20, y = D.shY;
    if (bs.hd) { x = CX + ox + bs.hd[0]; y = head[1] + bs.hd[1]; }
    else if (bs.sh) { x = CX + ox + bs.sh[0]; y = D.shY + oyS + bs.sh[1]; }
    else if (bs.fl) { x = CX + bs.fl[0]; y = D.feetY - 3 - (bs.fl[1] || 0); }
    else if (bs.ab) { x = bs.ab[0]; y = bs.ab[1]; }   // v13: placed in canvas pixels (the live handle works its own reach out)
    else if (bs.drib !== undefined && arms) { const h = arms[1].h; x = h[0] + 1; const y0 = h[1] + 5, y1 = D.feetY - 3; y = y0 + (y1 - y0) * bs.drib; }
    return [clamp(Math.round(x), 5, W - 5), clamp(Math.round(y), 5, D.H - 5)];
  };
  if (bs && bs.drib === undefined) ball = placeBall();
  const hr = D.armW >= 4 ? 2.6 : 1.6, ar = D.armW / 2;       // hand / arm radius (as drawn by drawArm)
  const mkArms = () => S.map((s, i) => {
    let hs = P.h ? P.h[i] : HANG, tx, ty, ly = 'm', len = D.armLen, gap = 0;
    if (!Array.isArray(hs) && !hs.p && !ball) hs = HANG;
    const A = shs[i];
    if (Array.isArray(hs)) { tx = A[0] + s * hs[0] * D.armLen; ty = A[1] + hs[1] * D.armLen; ly = hs[2] || 'm'; }
    else if (hs.p) { tx = hs.p[0]; ty = hs.p[1]; ly = hs.l || 'm'; if (hs.fs) len = Math.min(len, Math.max(5, Math.hypot(tx - A[0], ty - A[1]) * hs.fs)); }   // v13: a hand placed in canvas pixels. v93 fs: an arm pointing at the camera is drawn shorter (this much longer than straight)
    else { tx = ball[0] + hs.b[0]; ty = ball[1] + hs.b[1]; ly = hs.l || 'f'; }
    // keep the hand (and its outline) inside the canvas
    const hm = Math.ceil(hr + 0.5);    // drawArm centres the hand disc on the rounded hand point
    const d0 = Math.hypot(tx - A[0], ty - A[1]);
    tx = clamp(tx, Math.max(3, hm - 0.5), Math.min(W - 3, W - hm + 0.49)); ty = clamp(ty, Math.max(3, hm - 0.5), D.H - 3);
    // a pose hand pulled in by the canvas edge: shorten (foreshorten) the arm by the same ratio instead of folding
    // it into a blob at the edge. Only the extra length of long arms is taken back, so normal arms look as before.
    if (Array.isArray(hs) && D.armX > 0 && d0 > 1) {
      const d1 = Math.hypot(tx - A[0], ty - A[1]);
      if (d1 < d0 - 0.5) len = Math.max(D.armBase, len * d1 / d0);
    }
    // v5 long arms: a hanging hand stops ~2px above its knee (or where a normal-length arm would hang); the arm stays straight
    if (Array.isArray(hs) && hs[1] >= 0.85 && !bs && D.armX > 0) {
      const lim = Math.max(legs[i].knee[1] - 2, A[1] + hs[1] * D.armBase);
      if (ty > lim) { ty = lim; len = Math.min(len, Math.hypot(tx - A[0], ty - A[1])); }
    }
    const dx = tx - A[0], dy = ty - A[1], d = Math.hypot(dx, dy);
    if (d > len) {
      // how far short of a ball-relative target the hand stops, beyond what a normal-length arm would (v5 short arms)
      if (!Array.isArray(hs) && !hs.p && ly !== 'b') gap = Math.min(d, Math.max(0, d - len) - Math.max(0, d - D.armBase));
      tx = A[0] + dx / d * len; ty = A[1] + dy / d * len;
    }
    // a hanging arm stays nearly straight (no bowed-out elbows); raised / reaching arms bend
    const rd = (ty - A[1]) / len, e = ik(A, [tx, ty], len / 2, len / 2, s, rd > 0.62 ? 0.3 : rd > 0.38 ? 0.3 + (0.62 - rd) / 0.24 * 0.6 : 0.9);
    if (hs.e) { e[0] = hs.e[0]; e[1] = hs.e[1]; }   // v128 an elbow worked out by the pose
    e[0] = clamp(e[0], ar + 0.51, W - ar - 0.51); e[1] = Math.max(e[1], ar + 0.51);
    return { s: A, e, h: [tx, ty], ly, side: s, top: clamp(D.shY + oyS, 0, D.H - 1), gap, dir: d ? [dx / d, dy / d] : [0, 0] };
  });
  arms = mkArms();
  // short arms can't reach where the pose holds the ball: bring the ball to the hands instead of detaching them
  if (ball && bs.drib === undefined) {
    const g = arms.reduce((m, a) => a.gap > m.gap ? a : m, { gap: 0.5 });
    if (g.dir) { ball = [clamp(Math.round(ball[0] - g.dir[0] * g.gap), 5, W - 5), clamp(Math.round(ball[1] - g.dir[1] * g.gap), 5, D.H - 5)]; arms = mkArms(); }
  }
  if (bs && bs.drib !== undefined) ball = placeBall();
  return { ox, oy, oyS, hxs, hipY, head, hips, shs, legs, arms, ball };
}

// ---------------------------------------------------------------- body parts (v2 style)
// 8x8 ball interior (o = leather, d = shade, K = seam) centred on a pixel corner
const BALL_T = ['..ooKo..', '.Kooood.', 'oKooKood', 'KKKKKKKK', 'oKooKood', 'dKooKodd', '.dKoKdd.', '..ddKd..'];
function drawBall(b, cx, cy) {
  const m = new Mask(b.w, b.h); disc(m, cx, cy, 4.1);
  olMask(b, m, 0);
  BALL_T.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') b.s(cx - 4 + i, cy - 4 + j, ch === 'K' ? OL : ch === 'd' ? dk(BALL) : BALL); }));
  b.s(cx - 4 + 4, cy - 4 + 1, OL);
}

// head-unit masks. Head interior is 14x14 units (u 0..13, v 0..13) + ears at u -1 / 14, v 6..8
// v115 (Shine: "slightly variating head shapes"): the skull is the same for everybody, so every haircut, headband and hat
// still fits; the jaw, the chin and the ears are his own. look.head picks one. rows: [first u, last u] from v 0 down.
const SKULL = [[3, 10], [1, 12], [0, 13], [0, 13], [0, 13], [0, 13], [0, 13], [0, 13], [0, 13]];
const HEADS = [
  { id: 'classic', j: [[0, 13], [0, 13], [1, 12], [2, 11], [3, 10]], e: [6, 3] },
  { id: 'narrow', j: [[1, 12], [1, 12], [2, 11], [3, 10], [4, 9]], e: [6, 3] },
  { id: 'square', j: [[0, 13], [0, 13], [0, 13], [1, 12], [2, 11]], e: [6, 3] },
  { id: 'round', j: [[0, 13], [0, 13], [1, 12], [3, 10]], e: [6, 2] },
  { id: 'long', j: [[0, 13], [1, 12], [1, 12], [2, 11], [2, 11], [4, 9]], e: [5, 4] },
  { id: 'strong chin', j: [[0, 13], [1, 12], [1, 12], [2, 11], [2, 11]], e: [6, 3] }
];
HEADS.forEach(h => { h.rows = SKULL.concat(h.j); h.bot = h.rows.length - 1; });
function headOf(L) { return HEADS[(L && L.head) | 0] || HEADS[0]; }
function headMask(m, X, Y, s, H) {
  H = H || HEADS[0];
  H.rows.forEach((r, v) => rect(m, X + r[0] * s, Y + v * s, (r[1] - r[0] + 1) * s, s));
  rect(m, X - s, Y + H.e[0] * s, s, H.e[1] * s); rect(m, X + 14 * s, Y + H.e[0] * s, s, H.e[1] * s);
}
// ---------------------------------------------------------------- v115 hair
// Every haircut is a small grid of tones in head units, one for each layer: f the front, h what hangs behind the head (seen
// from the front), s side-on (face to the right), k from behind. Tones: 1 hair, 2 its shade, 3 its light, 4 a dark fade,
// 5 a light fade (mostly skin), 6 a parting (skin), 7 a tie or a bead. R(u, v, w, h, tone), E an ellipse, T a texture:
// fn(u, v) over what is already there, a tone to change it.
const GW = 30, GH = 30, GU = 8, GV = 10;   // grid size, and where u 0 / v 0 sit in it
function cap14(R, side, t) { R(3, 0, 8, 1); R(1, 1, 12, 1); R(0, 2, 14, 1); R(0, 3, 1, 1, t); R(13, 3, 1, 1, t); if (side > 1) { R(0, 4, 1, side - 1, t); R(13, 4, 1, side - 1, t); } }
function capS(R, low, t) { R(2, 0, 7, 1); R(0, 1, 10, 1); R(0, 2, 9, 1); R(0, 3, 8, 1); R(0, 4, 4, 2); if (low > 6) { R(0, 6, 4, 1, t); R(0, 7, 4, low - 7, t && 5); } }
function capK(R, low, t) { R(3, 0, 8, 1); R(1, 1, 12, 1); R(0, 2, 14, 5); R(0, 7, 14, 1, t); R(0, 8, 14, low - 8, t && 5); }
// the sides of a fade: shorter the lower it goes
function fadeF(R) { R(0, 2, 1, 1, 4); R(13, 2, 1, 1, 4); R(0, 3, 1, 2, 5); R(13, 3, 1, 2, 5); }
function fadeS(R) { R(2, 0, 7, 1); R(0, 1, 10, 1); R(0, 2, 9, 1); R(0, 3, 8, 1, 4); R(0, 4, 4, 1, 4); R(0, 5, 4, 2, 5); }
function fadeK(R) { R(3, 0, 8, 1); R(1, 1, 12, 1); R(0, 2, 14, 2); R(0, 4, 14, 1, 4); R(0, 5, 14, 2, 5); }
const curlT = (u, v) => { const n = nz(u, v, 71); return n < 0.24 ? 3 : n < 0.46 ? 2 : 0; };
const rope = (u, v) => md(u, 2) ? 2 : (md(v + (md(u, 4) ? 1 : 0), 3) === 0 ? 3 : 0);   // twisted strands, one unit wide with a gap between
const fine = (u, v) => nz(u, v >> 1, 72) < 0.2 ? 3 : nz(u, v, 73) < 0.14 ? 2 : 0;
const HAIRG = {
  buzz: { f(R, E, T) { cap14(R, 2, 4); T((u, v) => v < 2 && u > 6 && u < 11 && (u + v) % 2 ? 3 : 0); }, s(R, E, T) { capS(R, 8, 4); T((u, v) => v === 1 && u > 4 && u < 9 && u % 2 ? 3 : 0); }, k(R) { capK(R, 9, 4); } },
  waves: { f(R, E, T) { cap14(R, 2, 4); T((u, v) => v < 3 && md(Math.round(Math.abs(u - 6.5)) + v * 2, 4) === 0 ? 3 : 0); }, s(R, E, T) { capS(R, 8, 4); T((u, v) => v < 4 && md(u + v * 2, 4) === 0 ? 3 : 0); }, k(R, E, T) { capK(R, 9, 4); T((u, v) => v < 6 && md(Math.round(Math.hypot(u - 6.5, (v - 2) * 1.4)), 3) === 0 ? 3 : 0); } },
  caesar: { f(R, E, T) { cap14(R, 2); R(1, 3, 12, 1); R(1, -1, 12, 1); R(2, 3, 1, 1, 2); T((u, v) => v === 3 ? (u % 3 === 1 ? 2 : 0) : fine(u, v)); }, s(R, E, T) { capS(R, 8); R(1, -1, 8, 1); R(8, 2, 2, 2); T(fine); }, k(R, E, T) { capK(R, 9); R(2, -1, 10, 1); T(fine); } },
  fade: { f(R, E, T) { fadeF(R); R(3, 0, 8, 1); R(1, 1, 12, 1); R(1, 2, 12, 1); R(1, -1, 12, 2); R(2, -2, 10, 1); T((u, v) => v < 2 && u % 3 === 1 ? 3 : v === 0 && u % 3 === 2 ? 2 : 0); }, s(R, E, T) { fadeS(R); R(1, -1, 9, 1); R(2, -2, 8, 1); T((u, v) => v < 1 && u % 3 === 1 ? 3 : 0); }, k(R, E, T) { fadeK(R); R(1, -1, 12, 1); R(2, -2, 10, 1); T((u, v) => v < 2 && u % 3 === 1 ? 3 : 0); } },
  flat: { f(R, E, T) { fadeF(R); R(1, 0, 12, 3); R(1, -4, 12, 4); T((u, v) => v === -4 ? (u % 2 ? 3 : 0) : v < 2 && nz(u, v, 74) < 0.16 ? 2 : 0); }, s(R, E, T) { fadeS(R); R(1, -4, 9, 5); T((u, v) => v === -4 ? (u % 2 ? 3 : 0) : v < 1 && nz(u, v, 74) < 0.16 ? 2 : 0); }, k(R, E, T) { fadeK(R); R(1, -4, 12, 5); T((u, v) => v === -4 ? (u % 2 ? 3 : 0) : v < 2 && nz(u, v, 74) < 0.16 ? 2 : 0); } },
  curls: { f(R, E, T) { fadeF(R); R(1, -2, 12, 4); R(0, -1, 14, 3); R(2, -3, 4, 1); R(7, -3, 5, 1); R(2, 2, 3, 1); R(6, 2, 2, 1); R(9, 2, 3, 1); R(3, 3, 1, 1); R(10, 3, 1, 1); T(curlT); }, s(R, E, T) { fadeS(R); R(0, -2, 10, 4); R(2, -3, 4, 1); R(7, -3, 2, 1); R(9, 1, 2, 2); T((u, v) => v < 3 ? curlT(u, v) : 0); }, k(R, E, T) { fadeK(R); R(0, -1, 14, 4); R(1, -2, 12, 1); R(2, -3, 4, 1); R(7, -3, 5, 1); T((u, v) => v < 3 ? curlT(u, v) : 0); } },
  afro: { h(R, E, T) { E(6.5, 2.2, 9.4, 7.3); T(curlT); }, f(R, E, T) { cap14(R, 3); R(1, -1, 12, 2); T(curlT); }, s(R, E, T) { E(3.6, 2.6, 7.0, 6.6); T(curlT); }, k(R, E, T) { E(6.5, 2.2, 9.4, 7.3); R(1, 8, 12, 2); T(curlT); } },
  twists: { f(R, E, T) { fadeF(R); R(1, -1, 12, 4); [0, 3, 6, 9, 12].forEach((u, i) => R(u, [-2, -3, -4, -3, -2][i], 2, 4)); R(2, 3, 1, 1); R(7, 3, 1, 1); R(11, 3, 1, 1); T((u, v) => v > 2 ? 0 : md(u, 3) === 2 ? 2 : (v & 1) ? 3 : 0); }, s(R, E, T) { fadeS(R); [0, 3, 6, 9].forEach((u, i) => R(u, [-2, -3, -4, -3][i], 2, 5)); R(0, -1, 10, 3); T((u, v) => v > 2 ? 0 : md(u, 3) === 2 ? 2 : (v & 1) ? 3 : 0); }, k(R, E, T) { fadeK(R); R(0, -1, 14, 4); [0, 3, 6, 9, 12].forEach((u, i) => R(u, [-2, -3, -4, -3, -2][i], 2, 4)); T((u, v) => v > 2 ? 0 : md(u, 3) === 2 ? 2 : (v & 1) ? 3 : 0); } },
  braids: { h(R, E, T) { R(-2, 3, 3, 9); R(13, 3, 3, 9); T((u, v) => u === 0 || u === 13 ? 0 : v === 11 ? 7 : md(u, 2) ? 2 : md(v + (md(u, 4) ? 1 : 0), 3) === 0 ? 3 : 0); }, f(R, E, T) { cap14(R, 4); R(2, -1, 10, 1); T((u, v) => u === 6 && v < 2 ? 6 : md(u, 2) ? 2 : md(v + (md(u, 4) ? 1 : 0), 3) === 0 ? 3 : 0); }, s(R, E, T) { capS(R, 8); R(1, -1, 9, 1); R(-2, 4, 6, 9); T((u, v) => v === 12 ? 7 : md(u, 2) ? 2 : md(v + (md(u, 4) ? 1 : 0), 3) === 0 ? 3 : 0); }, k(R, E, T) { capK(R, 11); R(2, -1, 10, 1); R(-2, 4, 18, 9); T((u, v) => v === 12 ? (md(u, 2) ? 0 : 7) : md(u, 2) ? 2 : md(v + (md(u, 4) ? 1 : 0), 3) === 0 ? 3 : 0); } },
  locs: { h(R, E, T) { R(-2, 2, 4, 13); R(12, 2, 4, 13); R(-3, 5, 1, 8); R(16, 5, 1, 8); T(rope); }, f(R, E, T) { cap14(R, 5); R(1, -1, 12, 1); R(3, -2, 8, 1); R(1, 3, 1, 3); R(12, 3, 1, 3); R(3, 3, 1, 1); R(10, 3, 1, 1); T(rope); }, s(R, E, T) { capS(R, 9); R(1, -1, 9, 1); R(3, -2, 5, 1); R(-3, 3, 7, 12); R(9, 2, 1, 2); T(rope); }, k(R, E, T) { capK(R, 11); R(1, -1, 12, 1); R(3, -2, 8, 1); R(-2, 2, 18, 13); R(-3, 5, 20, 8); T(rope); } },
  topknot: { f(R, E, T) { fadeF(R); R(1, 0, 12, 3); R(4, -1, 6, 1, 7); R(3, -3, 8, 2); R(1, -4, 3, 3); R(10, -4, 3, 3); R(4, -4, 2, 1); R(8, -4, 2, 1); R(0, -2, 1, 2); R(13, -2, 1, 2); T((u, v) => v === -1 ? 0 : v < 0 ? rope(u, v) : md(u, 2) ? 2 : 0); }, s(R, E, T) { fadeS(R); R(0, 0, 10, 3); R(1, -1, 5, 1, 7); R(-1, -3, 8, 2); R(-3, -3, 3, 4); R(1, -4, 2, 1); R(5, -4, 2, 1); R(-2, -4, 2, 1); T((u, v) => v === -1 && u > 0 ? 0 : v < 0 ? rope(u, v) : v < 3 && md(u + v, 2) ? 2 : 0); }, k(R, E, T) { fadeK(R); R(0, 1, 14, 3); R(4, -1, 6, 1, 7); R(3, -3, 8, 2); R(1, -4, 3, 4); R(10, -4, 3, 4); R(4, -4, 2, 1); R(8, -4, 2, 1); T((u, v) => v === -1 && u > 3 && u < 10 ? 0 : v < 0 ? rope(u, v) : v < 4 && md(u, 2) ? 2 : 0); } },
  cornrows: { f(R, E, T) { cap14(R, 3); T((u, v) => v > 2 ? 0 : md(u, 3) === 2 ? 6 : md(u, 3) === 0 && (v & 1) ? 3 : 0); }, s(R, E, T) { capS(R, 9); R(-1, 9, 4, 2); T((u, v) => v > 8 ? (u & 1 ? 2 : 0) : md(v + (u >> 2), 3) === 2 ? 6 : md(v + (u >> 2), 3) === 0 && (u & 1) ? 3 : 0); }, k(R, E, T) { capK(R, 10); R(1, 10, 2, 4); R(4, 10, 2, 4); R(8, 10, 2, 4); R(11, 10, 2, 4); T((u, v) => v === 13 ? 7 : v > 9 ? (v & 1 ? 3 : 0) : md(u, 3) === 2 ? 6 : md(u, 3) === 0 && (v & 1) ? 3 : 0); } },
  mohawk: { f(R, E, T) { cap14(R, 2, 5); R(1, 1, 4, 1, 5); R(9, 1, 4, 1, 5); R(3, 0, 2, 1, 5); R(9, 0, 2, 1, 5); R(0, 2, 5, 1, 5); R(9, 2, 5, 1, 5); R(5, -4, 4, 7); T((u, v) => u > 4 && u < 9 ? (u === 7 && v < 2 ? 3 : v === -4 && u % 2 ? 2 : 0) : (u + v) % 2 ? 4 : 0); }, s(R, E, T) { capS(R, 8, 5); R(0, 4, 4, 2, 5); R(0, 1, 10, 3, 5); R(1, -3, 8, 3); R(3, -4, 5, 1); R(-1, -2, 3, 6); R(0, 4, 2, 5); T((u, v) => v < 0 && u % 3 === 2 ? 3 : v > 0 && u > 1 && (u + v) % 2 ? 0 : 0); }, k(R, E, T) { capK(R, 9, 5); R(1, 1, 12, 7, 5); R(0, 2, 14, 6, 5); R(5, -4, 4, 14); T((u, v) => u > 4 && u < 9 ? (u === 7 && v % 3 ? 3 : 0) : (u + v) % 2 ? 4 : 0); } },
  frohawk: { f(R, E, T) { fadeF(R); R(1, 1, 2, 2, 4); R(11, 1, 2, 2, 4); R(3, -3, 8, 6); R(4, -4, 6, 1); R(2, -2, 10, 3); T(curlT); }, s(R, E, T) { fadeS(R); R(0, 2, 9, 1, 4); R(0, -3, 10, 5); R(2, -4, 6, 1); R(-1, -2, 2, 6); T((u, v) => v < 2 || u < 1 ? curlT(u, v) : 0); }, k(R, E, T) { capK(R, 8, 5); R(0, 4, 14, 4, 5); R(0, 2, 14, 3, 4); R(3, -3, 8, 11); R(4, -4, 6, 1); R(2, -2, 10, 3); T((u, v) => u > 1 && u < 12 && v < 8 && (u > 2 && u < 11 || v < 1) ? curlT(u, v) : 0); } },
  long: { h(R, E, T) { R(-1, 3, 16, 10); R(0, 13, 14, 1); T((u, v) => md(u, 4) === 1 ? 2 : u === 15 || u === -1 ? 0 : nz(u, 0, 75) < 0.2 ? 3 : 0); }, f(R, E, T) { cap14(R, 7); R(2, -1, 10, 1); R(1, 3, 2, 1); R(11, 3, 2, 1); R(1, 4, 1, 2); R(12, 4, 1, 2); T((u, v) => u === 6 && v < 3 ? (v < 2 ? 2 : 0) : (u === 3 || u === 10) && v < 2 ? 3 : 0); }, s(R, E, T) { capS(R, 9); R(1, -1, 9, 1); R(-1, 3, 6, 11); R(5, 3, 1, 5); T((u, v) => md(u + (v >> 2), 3) === 0 ? 2 : nz(u, v >> 2, 75) < 0.2 ? 3 : 0); }, k(R, E, T) { capK(R, 11); R(2, -1, 10, 1); R(-1, 3, 16, 10); R(0, 13, 14, 1); T((u, v) => md(u, 4) === 1 ? 2 : md(u, 4) === 3 && v < 9 ? 3 : 0); } },
  puffs: { h(R, E, T) { E(-1.2, 0.8, 3.4, 3.4); E(14.2, 0.8, 3.4, 3.4); T(curlT); }, f(R, E, T) { cap14(R, 2); R(2, -1, 10, 1); T((u, v) => u === 6 && v < 3 ? 6 : md(u, 3) === 0 ? 2 : 0); R(1, 1, 1, 1, 7); R(12, 1, 1, 1, 7); }, s(R, E, T) { R(1, 0, 9, 2); R(0, 2, 9, 1); R(0, 3, 8, 1); R(0, 4, 4, 5); T((u, v) => (u + v) % 3 === 0 ? 2 : 0); E(0.5, 0.5, 3.4, 3.4, 1); T((u, v) => Math.hypot(u - 0.5, v - 0.5) < 3.5 ? curlT(u, v) : 0); }, k(R, E, T) { capK(R, 10); R(2, -1, 10, 1); T((u, v) => u === 6 ? 6 : 0); E(-1.2, 0.8, 3.4, 3.4); E(14.2, 0.8, 3.4, 3.4); T((u, v) => u < 3 && v < 5 || u > 10 && v < 5 ? curlT(u, v) : 0); } },
  bun: { f(R, E, T) { cap14(R, 2, 4); R(5, -1, 4, 1, 7); R(4, -3, 6, 2); R(5, -4, 4, 1); T((u, v) => v === -1 ? 0 : v < 0 ? (u === 8 && v < -1 ? 3 : u === 5 ? 2 : 0) : md(u + (u < 7 ? v : -v), 3) === 0 ? 2 : 0); }, s(R, E, T) { capS(R, 8); R(-1, -1, 3, 2, 7); R(-4, -3, 5, 3); R(-3, -4, 3, 1); T((u, v) => u < 1 && v < 0 ? (u === -2 && v === -3 ? 3 : 0) : v >= 0 && md(u + v, 3) === 0 ? 2 : 0); }, k(R, E, T) { capK(R, 9); R(5, -1, 4, 2, 7); R(4, -3, 6, 3); R(5, -4, 4, 1); T((u, v) => v < 0 ? (u === 8 ? 3 : u === 5 ? 2 : 0) : md(u + (u < 7 ? v : -v), 3) === 0 ? 2 : 0); } },
  quiff: { f(R, E, T) { fadeF(R); R(1, -1, 12, 4); R(2, -3, 11, 2); R(5, -4, 7, 1); R(1, 2, 3, 1, 2); T((u, v) => v > 2 ? 0 : md(u + v, 4) === 0 ? 3 : md(u + v, 4) === 2 && v > -1 ? 2 : 0); }, s(R, E, T) { fadeS(R); R(1, -2, 9, 3); R(5, -4, 6, 3); R(9, -2, 2, 3); T((u, v) => v < 2 && md(u + v, 4) === 0 ? 3 : v < 2 && md(u + v, 4) === 2 ? 2 : 0); }, k(R, E, T) { fadeK(R); R(1, -2, 12, 3); R(3, -3, 9, 1); T((u, v) => v < 3 && u % 4 === 1 ? 3 : 0); } },
  slick: { f(R, E, T) { R(2, -1, 10, 1); R(1, 0, 12, 1); R(0, 1, 14, 1); R(0, 2, 3, 1); R(11, 2, 3, 1); R(6, 2, 2, 1); R(0, 3, 1, 2); R(13, 3, 1, 2); T((u, v) => v < 2 && u % 4 === 1 ? 3 : v < 2 && u % 4 === 3 ? 2 : 0); }, s(R, E, T) { capS(R, 9); R(1, -1, 8, 1); R(-1, 5, 3, 5); T((u, v) => md(v + (u >> 2), 2) === 0 && v > -1 ? (md(u, 5) === 1 ? 0 : 3) : 0); }, k(R, E, T) { capK(R, 11); R(2, -1, 10, 1); T((u) => u % 4 === 1 ? 3 : u % 4 === 3 ? 2 : 0); } },
  part: { f(R, E, T) { cap14(R, 3); R(2, -1, 10, 1); R(5, -2, 7, 1); R(9, 3, 4, 1); R(11, 4, 2, 1); T((u, v) => u === 4 && v < 2 && v > -2 ? 6 : v < 3 && md(u - v, 4) === 2 ? 3 : 0); }, s(R, E, T) { capS(R, 9); R(1, -1, 9, 1); R(3, -2, 6, 1); R(8, 2, 2, 2); T((u, v) => v < 4 && md(u - v, 4) === 2 ? 3 : 0); }, k(R, E, T) { capK(R, 10); R(2, -1, 10, 1); T((u, v) => v < 5 && md(u + v, 4) === 2 ? 3 : 0); } },
  shag: { h(R) { R(-1, 3, 1, 5); R(14, 3, 1, 5); }, f(R, E, T) { cap14(R, 5); R(1, -1, 12, 1); R(2, -2, 4, 1); R(7, -2, 4, 1); R(1, 3, 3, 1); R(5, 3, 3, 1); R(9, 3, 4, 1); R(2, 4, 1, 1); R(12, 4, 1, 1); T((u, v) => md(u * 2 + v, 5) === 0 ? 3 : md(u + v * 2, 5) === 3 ? 2 : 0); }, s(R, E, T) { capS(R, 9); R(0, -1, 9, 1); R(2, -2, 3, 1); R(6, -2, 2, 1); R(-1, 4, 5, 6); R(4, 4, 2, 2); R(8, 2, 2, 2); T((u, v) => md(u * 2 + v, 5) === 0 ? 3 : md(u + v * 2, 5) === 3 ? 2 : 0); }, k(R, E, T) { capK(R, 11); R(1, -1, 12, 1); R(2, -2, 4, 1); R(7, -2, 4, 1); R(-1, 3, 16, 6); R(2, 11, 2, 1); R(6, 11, 3, 1); R(10, 11, 2, 1); T((u, v) => md(u * 2 + v, 5) === 0 ? 3 : md(u + v * 2, 5) === 3 ? 2 : 0); } },
  mullet: { h(R, E, T) { R(-1, 8, 16, 6); R(0, 14, 14, 1); T((u) => md(u, 3) === 0 ? 2 : 0); }, f(R, E, T) { cap14(R, 4); R(2, -1, 10, 1); R(2, 3, 2, 1); R(6, 3, 2, 1); R(10, 3, 2, 1); T(fine); }, s(R, E, T) { capS(R, 9); R(1, -1, 9, 1); R(-2, 8, 5, 6); R(-1, 6, 4, 3); T((u, v) => v > 6 ? (md(u, 2) ? 2 : 0) : fine(u, v)); }, k(R, E, T) { capK(R, 11); R(2, -1, 10, 1); R(-1, 8, 16, 6); R(0, 14, 14, 1); T((u, v) => v > 7 ? (md(u, 3) === 0 ? 2 : 0) : fine(u, v)); } },
  thinning: { f(R) { R(0, 2, 1, 3, 4); R(13, 2, 1, 3, 4); R(4, 0, 2, 1, 5); R(8, 0, 2, 1, 5); R(1, 1, 2, 1, 5); R(11, 1, 2, 1, 5); }, s(R) { R(0, 3, 4, 5, 4); R(0, 5, 3, 3); R(1, 1, 4, 1, 5); R(4, 3, 2, 1, 5); }, k(R) { R(0, 4, 14, 2, 4); R(0, 6, 14, 3); R(3, 2, 8, 1, 5); } },
  balding: { h(R, E, T) { E(-1.4, 5.6, 2.2, 3.4); E(14.4, 5.6, 2.2, 3.4); T((u, v) => (u + v * 2) % 3 === 0 ? 2 : 0); }, f(R) { R(-1, 4, 1, 2); R(14, 4, 1, 2); }, s(R) { R(-1, 5, 5, 6); }, k(R) { R(-1, 5, 16, 5); R(0, 10, 14, 2); } },   // v19 curls over the ears, nothing on top (the uncle)
  bald: { f() { }, s() { }, k() { } }
};
const hairGrids = {};
// one layer of a haircut as a grid; line 1-2: the hairline going back at the temples, then right across
function hairGrid(style, layer, line) {
  const key = style + layer + (line | 0); if (hairGrids[key]) return hairGrids[key];
  const g = new Uint8Array(GW * GH), I = (u, v) => (v + GV) * GW + u + GU, H = HAIRG[style] || HAIRG.buzz, fn = H[layer];
  const R = (u, v, w, h, t) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[I(u + i, v + j)] = t || 1; };
  const E = (cu, cv, ru, rv) => { for (let v = -GV; v < GH - GV; v++) for (let u = -GU; u < GW - GU; u++) if (((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 <= 1) g[I(u, v)] = 1; };
  const T = (f) => { for (let v = -GV; v < GH - GV; v++) for (let u = -GU; u < GW - GU; u++) { const t = g[I(u, v)]; if (t === 1) { const k = f(u, v); if (k) g[I(u, v)] = k; } } };
  if (fn) fn(R, E, T);
  const X = (u, v) => { g[I(u, v)] = 0; };
  if (layer === 'f' && line) {
    for (let u = 1; u < 13; u++) for (let v = 3; v < 5; v++) X(u, v);
    [2, 3, 4, 9, 10, 11].forEach(u => X(u, 2)); if (line > 1) for (let u = 1; u < 13; u++) { X(u, 2); if (u < 5 || u > 8) X(u, 1); }
  }
  if (layer === 's') {
    for (let v = 4; v < GH - GV; v++) for (let u = 6; u < GW - GU; u++) X(u, v);   // never over the face
    for (let v = 2; v < 4; v++) for (let u = 10; u < GW - GU; u++) X(u, v);
    if (line) for (let v = 1; v < 4; v++) for (let u = 9 - v - (line > 1 ? 1 : 0); u < GW - GU; u++) X(u, v);
  }
  return (hairGrids[key] = g);
}
// the colours of his hair: black hair is lifted a touch off the outline so a braid or a wave can be seen in it at all
function hairPal(L, sk, own) {
  let hc = hx(own && L.hc0 ? L.hc0 : L.hairColor, 0x1a1a1a); const dark = lum(hc) < 48, c = dark ? mix(hc, 0x6a5a78, 0.12) : hc;
  const p = [0, c, dark ? mix(hc, 0x08060c, 0.55) : dk(c), dark ? mix(hc, 0x9a8ab0, 0.34) : mix(c, WHITE, 0.3), mix(c, sk, 0.42), mix(c, sk, 0.74), mix(skinDk(sk), c, 0.18), L.tie != null ? hx(L.tie) : 0xe8c060];
  // grey 1-3: a few at the temples, salt and pepper, nearly all of it
  const G = [0, 0.16, 0.46, 0.86][clamp(L.grey | 0, 0, 3)], gw = 0xc4c1bd;
  p.at = (t, u, v, temple) => {
    const q = p[t] === undefined ? c : p[t]; if (!G || t === 6 || t === 7) return q;
    const k = Math.min(0.94, G * (temple ? 1.9 : 0.8)); return nz(u, v, 77) < k ? mix(q, t === 2 ? 0x8f8c8a : t === 3 ? 0xe6e4e0 : gw, t > 3 ? 0.5 : 0.82) : q;
  };
  p.base = G > 0.8 ? mix(c, gw, 0.7) : G > 0.4 ? mix(c, gw, 0.3) : c;
  return p;
}
// paint a hair grid: ol 1 outlines the parts of it that stick out past the head (hm)
function paintHair(b, X, Y, s, g, pal, hm, all) {
  const at = (u, v) => u < -GU || v < -GV || u >= GW - GU || v >= GH - GV ? 0 : g[(v + GV) * GW + u + GU];
  const px = (u, v, c) => { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) b.s(X + u * s + i, Y + v * s + j, c); };
  if (all || hm) for (let y = Y - GV * s; y < Y + (GH - GV) * s; y++) for (let x = X - GU * s; x < X + (GW - GU) * s; x++) {
    const U = Math.floor((x - X) / s), V = Math.floor((y - Y) / s); if (at(U, V) || (hm && hm.g(x, y))) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(d => at(Math.floor((x + d[0] - X) / s), Math.floor((y + d[1] - Y) / s)) && !(hm && hm.g(x + d[0], y + d[1])))) b.s(x, y, OL);
  }
  for (let v = -GV; v < GH - GV; v++) for (let u = -GU; u < GW - GU; u++) {
    let t = at(u, v); if (!t) continue;
    if (t === 1 && !at(u - 1, v) && (v < 3 || all)) t = 2;   // the shade side
    px(u, v, pal.at(t, u, v, v > 2 || u < 2 || u > 11));
  }
}
function hairTop(L) { const g = hairGrid(L.hair, 'f', 0), h = hairGrid(L.hair, 'h', 0); for (let i = 0; i < g.length; i++) if (g[i] || h[i]) return Math.floor(i / GW) - GV; return 0; }
function drawHairBack(b, X, Y, L, s) {
  const g = hairGrid(L.hair, 'h', 0), sk = SK(L.skin);
  if (L.mom) {   // v20 hers falls past the shoulders
    const m = new Mask(b.w, b.h), hc = hx(L.hairColor, 0x1a1a1a); rect(m, X - 2 * s, Y + 5 * s, 2 * s, 12 * s); rect(m, X + 14 * s, Y + 5 * s, 2 * s, 12 * s); part(b, m, hc, s, null, 0);
  }
  if ((HAIRG[L.hair] || {}).h) paintHair(b, X, Y, s, g, hairPal(L, sk), null, true);
}
// ---------------------------------------------------------------- v115 facial hair, for any jaw
// A tone (as above) for every head unit, worked out from the edge of his own jaw. mouth(u, v): 1 where the mouth is.
const BEARDS = ['none', 'stubble', 'mustache', 'horseshoe', 'goatee', 'chin', 'chinstrap', 'sideburns', 'short', 'full', 'long'];
function beardTone(kind, u, v, H, open) {
  const r = H.rows[v], bot = H.bot;
  if (v > bot) { if (kind !== 'long') return 0; const w = [[2, 11], [3, 10], [4, 9], [6, 7]][v - bot - 1]; return w && u >= w[0] && u <= w[1] ? (md(u + v, 3) === 0 ? 2 : nz(u, v, 78) < 0.2 ? 3 : 1) : 0; }
  if (!r || u < r[0] || u > r[1]) return 0;
  const e = Math.min(u - r[0], r[1] - u), lip = v === 9 && u >= 4 && u <= 9, chin = v >= (open ? 13 : 12);
  switch (kind) {
    case 'stubble': return v >= 9 && (e <= 1 || chin || lip || (v === 11 && e <= 2)) ? 5 : 0;
    case 'mustache': return lip ? 1 : v === 10 && (u === 3 || u === 10) ? 4 : 0;
    case 'horseshoe': return lip || (v >= 9 && v <= 12 && (u === 3 || u === 10)) ? 1 : 0;
    case 'goatee': return lip || (v >= 10 && v <= 12 && (u === 3 || u === 10)) || (chin && u >= 4 && u <= 9) ? 1 : 0;
    case 'chin': return chin && u >= 5 && u <= 8 ? 1 : v === 11 && !open && (u === 6 || u === 7) ? 4 : 0;
    case 'chinstrap': return (v >= 5 && e === 0) || v === bot || (v === bot - 1 && e <= 1) ? 1 : 0;
    case 'sideburns': return v >= 4 && v <= 9 && e <= (v >= 7 ? 1 : 0) ? (v === 9 ? 4 : 1) : 0;
    case 'short': return v >= 5 && v < 9 ? (e === 0 ? 4 : 0) : lip ? 4 : v >= 9 && (e === 0 || chin) ? 1 : v >= 9 && (e === 1 || (v === 11 && e <= 2)) ? 4 : 0;
    case 'full': case 'long': return v >= 5 && v < 8 ? (e === 0 ? 1 : 0) : v === 8 ? (e <= 1 ? 1 : 0) : lip || (v >= 9 && (u === 3 || u === 10)) || (v >= 9 && e <= 2) || (v === 11 && e <= 3) || chin ? (v < 12 && e === 2 && nz(u, v, 78) < 0.3 ? 3 : 1) : 0;
  }
  return 0;
}
function drawBeard(b, X, Y, L, s, H, pal, mouth, open) {
  const kind = L.fh; if (!kind || kind === 'none') return;
  const T = (u, v) => v < 0 || (mouth && mouth(u, v)) ? 0 : beardTone(kind, u, v, H, open), px = (u, v, c) => rect(col(b, c), X + u * s, Y + v * s, s, s);
  if (kind === 'long') { const m = new Mask(b.w, b.h); for (let v = H.bot + 1; v < H.bot + 5; v++) for (let u = 0; u < 14; u++) if (T(u, v)) rect(m, X + u * s, Y + v * s, s, s); rect(m, X + 3 * s, Y + H.bot * s, 8 * s, s); olMask(b, m, 0); }
  for (let v = 4; v < H.bot + 5; v++) for (let u = 0; u < 14; u++) { const t = T(u, v); if (t) px(u, v, pal.at(t === 1 && !T(u - 1, v) && u < 3 ? 2 : t, u, v, true)); }
}
// v115 the years on a face. look.age 1-4: tired eyes, then lines by the mouth and across the forehead, then deeper ones
function drawYears(P, L, sk, face) {
  const n = clamp(L.age | 0, 0, 4); if (!n) return;
  const k = 0.10 + n * 0.035 + (L.skin > 3 ? 0.06 : 0), a = mix(sk, SHADOW, k), c = mix(sk, SHADOW, k * 0.6);
  P(3, 8, n > 1 ? a : c, 2, 1); P(9, 8, n > 1 ? a : c, 2, 1);
  if (n > 1) { P(3, 9, c); P(10, 9, c); P(4, 3, c, 2, 1); P(8, 3, c, 2, 1); }
  if (n > 2) { P(4, 3, a, 6, 1); P(2, 6, a); P(11, 6, a); P(3, 9, a); P(10, 9, a); P(2, 10, c); P(11, 10, c); }
  if (n > 3) { P(2, 8, c); P(11, 8, c); P(2, 10, a); P(11, 10, a); P(5, 2, c, 4, 1); if (face !== 'open') P(5, 12, c, 4, 1); }
}
// v115 headbands: 0 the usual one, 1 thin, 2 tied at the back with the tails hanging, 3 wide
function drawBand(P, L, view) {
  if (!L.headband) return;
  const hb = hx(L.headband), hd = dk(hb), hl = mix(hb, WHITE, 0.28), k = L.hbs | 0, w = view === 's' ? 12 : 14, v0 = k === 3 ? 1 : k === 1 ? 3 : 2, h = k === 3 ? 3 : k === 1 ? 1 : 2;
  P(0, v0, hb, w, h); P(0, v0, hd, 1, h); if (h > 1) { P(0, v0 + h - 1, hd, w, 1); P(view === 's' ? 6 : 8, v0, hl, 3, 1); }
  if (view === 's') { P(-1, v0 + (h > 1 ? 1 : 0), hb, 1, k === 2 ? 1 : Math.min(2, h)); if (k === 2) { P(-2, 3, hb, 2, 1); P(-3, 4, hb, 2, 1); P(-4, 5, hd, 2, 2); P(-2, 5, hd, 1, 3); } }
  if (view === 'f' && k === 2) { P(-2, 3, hb, 2, 1); P(-3, 4, hd, 2, 2); P(-2, 6, hb, 1, 1); }
  if (view === 'k') { if (k === 2) { P(6, 2, hd, 2, 2); P(5, 4, hb, 2, 3); P(8, 4, hb, 1, 5); P(5, 7, hd, 1, 1); } else if (k !== 1) { P(6, v0 + h, hb, 2, 1); P(5, v0 + h, hd); P(8, v0 + h, hd); } }
}
// v115 what a player wears on the court: a short string, 'sl1w wr3k' = a white sleeve on his right arm, black wristbands on
// both. sl arm sleeve, el elbow pad, wr wristband, tp taped fingers, ls leg sleeve, kn knee pad, hs high socks, gg goggles;
// 1 his right, 2 his left, 3 both; w white, k black, p the team's colour, s its second one.
const GEARS = ['sl', 'el', 'wr', 'tp', 'ls', 'kn', 'hs', 'gg'], gearC = {};
function gearOf(str) {
  if (!str) return null; if (gearC[str]) return gearC[str];
  const o = {}; String(str).split(' ').forEach(q => { const m = /^([a-z]{2})([123])([wkps])$/.exec(q); if (m && GEARS.indexOf(m[1]) >= 0) o[m[1]] = [+m[2], m[3]]; });
  return (gearC[str] = o);
}
function gearCol(fit, c) { return c === 'w' ? 0xf4f2f6 : c === 'k' ? 0x1d1c24 : c === 's' ? hx(fit.c2) : lum(hx(fit.c1)) > 215 ? hx(fit.c2) : hx(fit.c1); }
const onSide = (q, right) => !!q && (q[0] === 3 || q[0] === (right ? 1 : 2));

// face expressions & accessories in head units; o = { s, face, glasses, cap, seed }
// v38 (Shine's redesign): a small, stable variation per player, from his look (brow length, which side the shirt folds)
// v115: nothing that can change from year to year goes into it, so his eyebrows stay his own when he cuts his hair
function lookVar(L) { return Math.abs((L.heightIn | 0) * 7 + (L.skin | 0) * 11 + (L.head | 0) * 5 + (L.nose | 0) * 3) % 4; }
// v38: the face has no dark outline any more; only the top of the head (the hair) keeps one
function olTop(b, hm, Y, s) {
  const lim = Y + 2 * s;
  for (let y = 0; y < hm.h && y < lim; y++) for (let x = 0; x < hm.w; x++) {
    if (hm.g(x, y) || !(hm.g(x + 1, y) || hm.g(x - 1, y) || hm.g(x, y + 1) || hm.g(x, y - 1))) continue;
    b.s(x, y, OL);
  }
}
function drawHead(b, X, Y, L, o) {
  const s = o.s || 1, sk = SK(L.skin), skd = skinDk(sk), hc = hx(L.hairColor, 0x1a1a1a);
  const P = (u, v, c, w, h) => rect(col(b, c), X + u * s, Y + v * s, (w || 1) * s, (h || 1) * s);
  const H = L.uncle ? HEADS[0] : headOf(L), hm = new Mask(b.w, b.h), pal = hairPal(L, sk), pal2 = L.hc0 ? hairPal(L, sk, 1) : pal; headMask(hm, X, Y, s, H);
  if (L.uncle) { rect(hm, X - s, Y + 4 * s, s, 8 * s); rect(hm, X + 14 * s, Y + 4 * s, s, 8 * s); rect(hm, X - 2 * s, Y + 6 * s, s, 3 * s); rect(hm, X + 15 * s, Y + 6 * s, s, 3 * s); rect(hm, X + 2 * s, Y + 13 * s, 10 * s, s); }   // v19 a broad, round face
  const fm = new Mask(b.w, b.h), R = (u, v, w, h) => rect(fm, X + u * s, Y + v * s, w * s, h * s);
  const style = L.hair;
  if (o.cap) { R(1, -2, 12, 2); R(0, 0, 14, 3); R(0, 3, 15, 1); }
  if (o.cap) olMask(b, union(hm, fm), 0); else olTop(b, hm, Y, s);
  // skin with one shade step: left cheek column + jaw
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (hm.g(x, y)) {
    const u = Math.floor((x - X) / s), v = Math.floor((y - Y) / s);
    const shd = L.uncle ? (u === -2 || (u === -1 && (v >= 9 || v < 6)) || (u === 0 && v >= 11) || (u === 1 && v >= 12) || (u === 15 && v === 7))
      : u === -1 || (u === 0 && v >= 2) || (v >= 9 && u === H.rows[v][0]) || (v >= 10 && u === H.rows[v][0] + (H.rows[v][0] ? 0 : 1)) || (v >= 12 && u <= 2) || (u === 14 && v === 7);
    b.s(x, y, shd ? skd : sk);
  }
  if ((style === 'bald' || style === 'balding' || style === 'thinning') && !o.cap) { P(9, 1, mix(sk, WHITE, 0.45)); P(10, 2, mix(sk, WHITE, 0.3)); }
  if (style === 'balding' && !o.cap) { P(3, 0, dk(hc)); P(5, 1, hc); P(7, 0, hc); P(10, 0, dk(hc)); P(2, 2, hc); P(11, 2, hc); }   // v19 what is left on top
  if (style === 'bald' && !o.cap && !L.uncle) { P(0, 3, mix(sk, hc, 0.12)); P(13, 3, mix(sk, hc, 0.12)); }
  // brows, eyes, nose, mouth
  const browC = (style === 'bald' || o.cap) ? mix(mix(skd, OL, 0.35), 0xb8b4b0, (L.grey | 0) * 0.12) : mix(hc === 0xe8e4da && !L.hc0 ? 0x9a948a : pal2.base, OL, 0.3);
  // v12.3: a face may carry a mood: 'moved' (brows up, a tear), 'flat' (half-closed eyes), 'smirk'; '_open' opens the mouth
  const face0 = o.face || 'smile', mood = face0.split('_')[0], isOpen = /open$/.test(face0);
  // v19: 'laugh' (eyes shut, mouth wide open) and 'frown' (brows down, mouth turned down)
  // v20: 'mad' (brows down, and it can shout), 'fond' (brows up, a small smile), 'sorry' (brows up, a small mouth)
  const face = isOpen || mood === 'laugh' || mood === 'shock' ? 'open' : (mood === 'moved' || mood === 'flat' || mood === 'frown' || mood === 'mad' || mood === 'fond' || mood === 'sorry' || mood === 'sleep') ? 'focus' : mood === 'smirk' ? 'smile' : face0;
  if (o.glasses) {
    P(1, 6, 0x141418, 12, 1); P(2, 7, 0x141418, 4, 1); P(8, 7, 0x141418, 4, 1); P(2, 6, 0x5a6a9a); P(8, 6, 0x5a6a9a);
  } else {
    if (mood === 'laugh') { P(3, 3, browC, 3, 1); P(8, 3, browC, 3, 1); }
    else if (mood === 'sleep') { P(3, 5, browC, 3, 1); P(8, 5, browC, 3, 1); }   // v27 dozing off: brows slack, eyes shut, mouth hanging open
    else if (mood === 'shock') { P(3, 3, browC, 3, 1); P(8, 3, browC, 3, 1); }   // v18.1 caught out: brows up, eyes wide, a small round mouth
    else if (mood === 'moved' || mood === 'fond' || mood === 'sorry') { P(3, 5, browC); P(4, 4, browC, 2, 1); P(10, 5, browC); P(8, 4, browC, 2, 1); }
    else if (mood === 'smirk') { P(3, 4, browC, 3, 1); P(8, 3, browC, 3, 1); }
    else if ((face === 'focus' && mood !== 'flat') || mood === 'mad') { P(3, 4, browC, 2, 1); P(5, 5, browC); P(9, 4, browC, 2, 1); P(8, 5, browC); }
    else if (L.uncle || L.teen || L.mom) { P(3, 4, browC, 3, 1); P(8, 4, browC, 3, 1); }
    else { const wb = lookVar(L) & 1 ? 3 : 4; P(6 - wb, 4, browC, wb, 1); P(8, 4, browC, wb, 1); }   // v38 longer brows (Shine), a little shorter on some
    if (L.uncle && mood !== 'laugh') { P(3, 5, browC, 3, 1); P(8, 5, browC, 3, 1); if (mood !== 'flat') { P(5, 6, browC); P(8, 6, browC); } }   // v19 heavy brows
    if (mood === 'laugh') { P(3, 7, OL); P(4, 6, OL); P(5, 7, OL); P(8, 7, OL); P(9, 6, OL); P(10, 7, OL); }
    else if (mood === 'sleep') { P(3, 7, OL, 3, 1); P(8, 7, OL, 3, 1); P(3, 6, skd, 3, 1); P(8, 6, skd, 3, 1); }
    else if (mood === 'flat') { P(4, 6, skd); P(9, 6, skd); P(4, 7, OL); P(9, 7, OL); }
    else if (L.teen || L.mom || mood === 'shock' || mood === 'sorry') { P(4, 6, OL, 1, 2); P(9, 6, OL, 1, 2); P(3, 6, WHITE, 1, 2); P(10, 6, WHITE, 1, 2); if (L.mom) { P(2, 6, OL); P(11, 6, OL); } }   // v19 a boy's wide eyes; v20 hers, with lashes
    else if (L.uncle) { P(4, 6, OL, 1, 2); P(9, 6, OL, 1, 2); }
    else { const lid = mix(OL, 0x3a2a4a, 0.35); P(3, 6, lid, 3, 1); P(8, 6, lid, 3, 1); P(4, 7, OL); P(9, 7, OL); }   // v38 heavy-lidded eyes (Shine)
    if (mood === 'moved') { P(3, 8, 0xd6f0ff); P(3, 9, 0x8fd0ff); }
    if (s > 1) { const ey = L.uncle || L.teen || L.mom || mood === 'shock' || mood === 'sorry' ? 6 : 7; b.s(X + 4 * s + 1, Y + ey * s, mix(OL, WHITE, 0.6)); b.s(X + 9 * s + 1, Y + ey * s, mix(OL, WHITE, 0.6)); }
  }
  if (!o.glasses) drawYears(P, L, sk, face);
  const ns = L.nose | 0; if (ns === 2) P(6, 8, skd, 2, 1); else { P(6, ns === 3 ? 6 : 7, skd, 1, ns === 3 ? 3 : 2); P(7, 8, skd); } if (ns === 1) { P(5, 8, skd); P(8, 8, mix(sk, skd, 0.5)); }   // nose shadow (v115: regular, wide, small, long)
  if (L.uncle) { P(6, 8, skd, 2, 2); P(5, 9, mix(skd, OL, 0.25)); P(8, 9, mix(skd, OL, 0.25)); }   // v19 a big nose
  const lip = L.mom ? 0xc41e48 : mix(skd, 0x5a1010, 0.35);
  if (mood === 'sleep') { if (isOpen) { P(5, 10, 0x5c1418, 3, 2); P(6, 11, 0xc4505a, 1, 1); } else P(6, 10, 0x5c1418, 2, 1); }
  else if (mood === 'shock') { P(6, 10, 0x5c1418, 2, 2); }
  else if (face === 'open' && mood === 'flat') { P(5, 10, 0x5c1418, 4, 2); P(6, 11, 0xc4505a, 2, 1); }
  else if (mood === 'laugh') { P(3, 10, WHITE, 8, 1); P(3, 11, 0x5c1418, 8, 1); P(4, 12, 0x5c1418, 6, 1); P(5, 12, 0xc4505a, 4, 1); }
  else if (face === 'open') { P(4, 10, WHITE, 6, 1); P(4, 11, 0x5c1418, 6, 1); P(5, 12, 0x5c1418, 4, 1); P(6, 12, 0xc4505a, 2, 1); }
  else if (mood === 'moved' || mood === 'frown' || mood === 'mad') { P(5, 10, lip, 4, 1); P(4, 11, lip); P(9, 11, lip); }
  else if (mood === 'fond') { P(5, 11, lip, 4, 1); P(4, 10, lip); P(9, 10, lip); }
  else if (mood === 'sorry') { P(6, 10, lip, 2, 1); }
  else if (mood === 'smirk') { P(5, 10, WHITE, 5, 1); P(6, 11, WHITE, 3, 1); P(10, 9, lip); }
  else if (face === 'focus') { P(5, 10, lip, 4, 1); }
  else { P(4, 10, WHITE, 6, 1); P(5, 11, WHITE, 4, 1); P(3, 10, skd); P(10, 10, skd); if (s === 1) { P(4, 11, skd); P(9, 11, skd); } }   // v38 shaded corners
  if (L.mom) {     // v20 lipstick on an open mouth too, and gold hoops
    if (face === 'open' && mood !== 'shock' && mood !== 'laugh') P(5, 12, 0xc41e48, 4, 1);
    P(-1, 9, 0xffd23f, 1, 2); P(14, 9, 0xffd23f, 1, 2); P(-2, 10, 0xc99a1e); P(15, 10, 0xc99a1e);
  }
  if (L.uncle) {   // v19 a day of stubble along the jaw, and a second chin
    const st = mix(sk, 0x4a3a3a, 0.3);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (hm.g(x, y)) {
      const u = Math.floor((x - X) / s), v = Math.floor((y - Y) / s), c0 = b.g(x, y);
      if (c0 === sk && (v >= 12 || (v >= 9 && (u <= 1 || u >= 12)) || (v === 11 && (u <= 3 || u >= 10)))) b.s(x, y, st);
    }
    P(4, 13, skd, 6, 1);
    const rosy = mix(sk, 0xe0705c, 0.42); P(1, 8, rosy, 2, 2); P(11, 8, rosy, 2, 2); P(6, 9, mix(sk, 0xe0705c, 0.3), 2, 1);   // a ruddy face
  }
  // v115 facial hair: everything but the mouth itself
  if (L.fh && L.fh !== 'none') {
    const wide = mood === 'laugh', big = face === 'open' || wide;
    drawBeard(b, X, Y, L, s, H, pal2, (u, v) => wide ? v >= 10 && v <= 12 && u >= 3 && u <= 10 : big ? (v === 10 || v === 11) && u >= 4 && u <= 9 || v === 12 && u >= 5 && u <= 8 : face === 'focus' ? v === 10 && u >= 4 && u <= 9 : v === 10 && u >= 4 && u <= 9 || v === 11 && u >= 5 && u <= 8, big);
    if (face === 'focus' && !/^(moved|frown|mad|fond|sorry|sleep|shock)$/.test(mood)) P(4, 10, lip, 6, 1);
  }
  const gg = !L.casual && !o.glasses && gearOf(L.gear); if (gg && gg.gg) drawGoggles(P, 'f', gg.gg[1]);
  // front hair / cap
  if (o.cap) {
    const c = hx(o.cap), cd = dk(c);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (fm.g(x, y)) {
      const u = Math.floor((x - X) / s), v = Math.floor((y - Y) / s);
      b.s(x, y, v === 3 ? cd : (u === 0 || u === 1 && v < 0) ? cd : c);
    }
    P(6, -1, WHITE, 2, 2);
  } else {
    paintHair(b, X, Y, s, hairGrid(style, 'f', L.line), pal, hm);
    drawBand(P, L, 'f');
  }
}
// v115 sports goggles: a wrap frame with clear lenses, the strap round the head
function drawGoggles(P, view, c) {
  const f = c === 'k' || c === 'p' ? 0x1d1c24 : c === 's' ? 0xb83232 : 0xe4e6ec, l = 0xcfe6f4;
  if (view === 's') { P(0, 6, f, 8, 1); P(8, 5, f, 4, 1); P(8, 6, f, 1, 2); P(10, 6, l, 2, 2); P(8, 8, mix(f, l, 0.55), 4, 1); return; }
  if (view === 'k') { P(0, 6, f, 14, 1); return; }
  P(0, 6, f, 2, 1); P(12, 6, f, 2, 1); P(2, 5, f, 10, 1); P(6, 6, f, 2, 1); P(2, 6, f, 1, 2); P(11, 6, f, 1, 2); [3, 5, 8, 10].forEach(u => P(u, 7, l)); P(3, 8, mix(f, l, 0.55), 3, 1); P(8, 8, mix(f, l, 0.55), 3, 1);
}

function drawArm(b, a, fit, sk, D, behind) {
  const m = new Mask(b.w, b.h), r1 = D.armW / 2, r2 = r1, hr = D.armW >= 4 ? 2.6 : 1.6;
  const hc = [Math.round(a.h[0]), Math.round(a.h[1])];
  capsule(m, a.s, a.e, r1); capsule(m, a.e, a.h, r2); disc(m, hc[0], hc[1], hr);
  const sx0 = Math.round(a.s[0] - D.armW / 2); rect(m, sx0, a.top, D.armW, 3); m.a[a.top * m.w + (a.side > 0 ? sx0 + D.armW - 1 : sx0)] = 0;
  const l1 = Math.hypot(a.e[0] - a.s[0], a.e[1] - a.s[1]), l2 = Math.hypot(a.h[0] - a.e[0], a.h[1] - a.e[1]);
  const sleeve = fit.sleeve, sc = hx(fit.sleeveC || fit.c1);
  // v42 a baggy sleeve: a fatter tube over the arm, to the wrist (long) or past the elbow (an oversized tee)
  const bag = sleeve && fit.bag ? fit.bag : 0, cov = bag && sleeve === 'long' && fit.cover ? fit.cover : 0;
  const sEnd = sleeve === 'short' ? l1 * (bag ? 0.95 : 0.62) : l1 + l2 - 1.6 + (cov ? cov + 1.6 : 0);   // v44 cover: the sleeve hangs past the hand
  let thin = null;
  if (bag) {
    thin = new Mask(b.w, b.h); thin.a.set(m.a);
    const rr = r1 + (bag > 2 ? 2 : bag > 1 ? 1.4 : 0.9), at = t => t <= l1 ? [a.s[0] + (a.e[0] - a.s[0]) * t / (l1 || 1), a.s[1] + (a.e[1] - a.s[1]) * t / (l1 || 1)] : [a.e[0] + (a.h[0] - a.e[0]) * (t - l1) / (l2 || 1), a.e[1] + (a.h[1] - a.e[1]) * (t - l1) / (l2 || 1)];
    const end = at(Math.max(0, sEnd - (sleeve === 'short' ? 0 : 0.6)));
    if (fit.balloon && sEnd > l1) {   // v44 balloon sleeves: huge through the elbow, gathered back in at the wrist
      const mid = at(l1 * 0.85); capsule(m, a.s, mid, rr + 0.6); disc(m, Math.round(mid[0]), Math.round(mid[1]), rr + 1.6); capsule(m, mid, end, rr - 0.6);
    } else if (sEnd <= l1) capsule(m, a.s, end, rr); else { capsule(m, a.s, a.e, rr); capsule(m, a.e, end, rr - 0.2); }
    if (cov) { disc(m, Math.round(end[0]), Math.round(end[1]), rr + 0.3); }   // the cuff flares where it hangs
    rect(m, sx0 - 1, a.top, D.armW + 2, 3);
  }
  const trim = fit.trim != null ? hx(fit.trim) : null;
  // v115 what is on a bare arm: ink, a shooting sleeve, an elbow pad, wristbands, tape (right: his own right arm)
  const right = a.far !== undefined ? !a.far : a.side < 0, G = fit.top === 'tank' && !sleeve ? gearOf(fit.gear) : null, tat = fit.tat | 0, ink = tat ? mix(sk, 0x141a30, 0.42) : null;
  const slv = G && onSide(G.sl, right) ? gearCol(fit, G.sl[1]) : null, elb = G && onSide(G.el, right) ? gearCol(fit, G.el[1]) : null, wrb = G && onSide(G.wr, right) ? gearCol(fit, G.wr[1]) : null, tape = G && onSide(G.tp, right);
  const inked = ink != null && (tat === 1 ? right : tat === 2 ? !right : true), full = tat > 2;
  const inkAt = (x, y, al, up) => al > (full ? l1 * 0.2 : l1 * 0.75) && nz(Math.round(al / 1.7), Math.round(x - (up ? a.s[0] : a.h[0])), 82 + (right ? 1 : 0)) < 0.48;
  part(b, m, sk, 1, (x, y) => {
    if (!sleeve) {
      if (!G && !inked) return sk;
      const q0 = segT(x + 0.5, y + 0.5, a.s[0], a.s[1], a.e[0], a.e[1]), q1 = segT(x + 0.5, y + 0.5, a.e[0], a.e[1], a.h[0], a.h[1]), al = q0.d <= q1.d ? q0.t * l1 : l1 + q1.t * l2, end = l1 + l2 - hr;
      const hand = Math.hypot(x + 0.5 - hc[0], y + 0.5 - hc[1]) <= hr && al > end - 0.6;
      if (hand) return tape && nz(x - hc[0], y - hc[1], 81) < 0.45 ? 0xf0ece4 : sk;
      if (wrb != null && al > end - 2.2) return wrb;
      if (slv != null && al > l1 * 0.38) return al < l1 * 0.38 + 1.1 ? mix(slv, SHADOW, 0.25) : slv;
      if (elb != null && Math.abs(al - l1) < 2.4) return elb;
      if (inked && inkAt(x, y, al, q0.d <= q1.d)) return ink;
      return sk;
    }
    const p0 = segT(x + 0.5, y + 0.5, a.s[0], a.s[1], a.e[0], a.e[1]), p1 = segT(x + 0.5, y + 0.5, a.e[0], a.e[1], a.h[0], a.h[1]);
    const along = p0.d <= p1.d ? p0.t * l1 : l1 + p1.t * l2;
    const fat = thin && !thin.g(x, y);
    if (!cov && !fat && Math.hypot(x + 0.5 - hc[0], y + 0.5 - hc[1]) <= hr && along > l1 + l2 - hr - 0.6) return sk;
    const inS = fat || along < sEnd;
    if (!inS) return inked && inkAt(x, y, along, p0.d <= p1.d) ? ink : sk;
    if (fit.top === 'ref' && ((x + 1) % 3 === 0)) return 0x18181e;
    if (trim != null && along > sEnd - 2.2) return clothC(FURRY[fit.tex] ? 'fur' : 'shearling', trim, mix(trim, WHITE, 0.4), mix(trim, SHADOW, 0.35), x, y);   // a fur / knit cuff
    return topC(fit, sc, x, y);
  }, behind ? 2 : 0);
}

// v115 a leg sleeve from mid-thigh to the sock, or a knee pad; high socks are longer ones
function highSock(fit, D) { const G = fit.top === 'tank' && !fit.pants && gearOf(fit.gear); return G && G.hs ? Math.round(D.shinLen * 0.36) : 0; }
function legGear(fit, L, right, x, y, sk) {
  const G = fit.top === 'tank' ? gearOf(fit.gear) : null; if (!G) return sk;
  if (onSide(G.ls, right)) return gearCol(fit, G.ls[1]);
  if (onSide(G.kn, right) && Math.hypot(x + 0.5 - L.knee[0], y + 0.5 - L.knee[1]) < 3.1) return gearCol(fit, G.kn[1]);
  return sk;
}
// v130 one leg of a pair of long pants. However wide the cut is, it starts out as wide as the hips it hangs from and gets its
// width on the way down to the knee; nothing of it sticks up beside the waist
function pantsLeg(b, L, fit, D) {
  const pb = fit.pbag || 0, m = new Mask(b.w, b.h), sr = 2.05 + pb * 0.95, r1 = D.thighR + pb * 0.9, r0 = Math.min(r1, D.tw / 2 + 0.5 - D.hx);
  for (let i = 0; i <= 8; i++) { const t = i / 8, q = [lerpN(L.hip[0], L.knee[0], t), lerpN(L.hip[1], L.knee[1], t)]; capsule(m, q, q, lerpN(r0, r1, Math.min(1, t * 1.25))); }
  const top = Math.round(Math.min(L.hip[1] - 1, L.knee[1] - r1));
  for (let y = 0; y < top; y++) for (let x = 0; x < m.w; x++) m.a[y * m.w + x] = 0;
  capsule(m, L.knee, L.ank, sr);
  // v42 baggy pants: the legs hang straight and wide and the hem stacks on top of the sneaker
  if (pb) slab(m, [L.ank[0] + L.s * 0.5, L.ank[1] - 2], [L.ank[0] + L.s * 0.5, L.ank[1] + 2.2], sr + 0.45);
  return m;
}
function drawLeg(b, L, fit, sk, D) {
  const pb = fit.pants && fit.pbag ? fit.pbag : 0, m = fit.pants ? pantsLeg(b, L, fit, D) : new Mask(b.w, b.h), sr = D.shinR;
  if (!fit.pants) { capsule(m, L.hip, L.knee, D.thighR); capsule(m, L.knee, L.ank, sr); }
  const ay = L.ank[1], top = ay - D.sockLen + 1 - highSock(fit, D), ky = Math.round(L.knee[1]);
  const outer = (x, y) => { let k = 1; while (k < 5 && m.g(x + L.s * k, y)) k++; return k; };   // px to the outside seam
  part(b, m, fit.pants ? fit.botC : sk, 1, (x, y) => {
    if (fit.pants) {
      if (fit.track && !m.g(x + L.s, y) && m.g(x - L.s, y)) return 0xe9e6dc | NS;
      const c = hx(fit.botC);
      let k = botC(fit, c, x, y);
      if (fit.cargo && y >= ky - 3 && y <= ky + 1) { const o = outer(x, y); if (o <= 3) k = (y === ky - 3 || o === 3) ? mix(c, SHADOW, 0.4) : y === ky - 2 ? mix(c, WHITE, 0.12) : k; }   // a cargo pocket on the outside of the knee
      if (pb && y >= ay - 5 && md(y, 2) === 0 && md(x + (y >> 1), 3) !== 0) k = mix(k, SHADOW, 0.3);   // the stack: folds round the ankle
      return k;
    }
    const onShin = segT(x + 0.5, y + 0.5, L.knee[0], L.knee[1], L.ank[0], L.ank[1]).d <= sr + 0.01;
    if (onShin && y >= top) return y === top + 1 ? hx(fit.stripe) : hx(fit.sock);
    return legGear(fit, L, L.s < 0, x, y, sk);
  }, 0);
}

// lo: [far, near], when one leg is clearly in front of the other (a stride): the far one goes down whole first
function drawLegs(b, R, fit, sk, D, lo) {
  if (lo) { lo.forEach(i => { const l = R.legs[i]; if (fit.pbag) drawShoe(b, l, fit); drawLeg(b, l, fit, sk, D); if (!fit.pbag) drawShoe(b, l, fit); }); return; }
  if (fit.pbag) R.legs.forEach(l => drawShoe(b, l, fit));   // v42 baggy pants stack over the sneakers
  R.legs.forEach(l => drawLeg(b, l, fit, sk, D));
  if (!fit.pbag) R.legs.forEach(l => drawShoe(b, l, fit));
}
// v128 a shoe turned the way the foot points: d the toe to the right (1) or left (-1) of the picture, or toward / away from
// the camera (0, aw); dn 0 flat on the floor .. 1 hanging off a pointed foot
function shoeAt(m, ax, ay, T) {
  const d = T.d, R = (x0, y, w) => rect(m, d < 0 ? ax - x0 - w : ax + x0, ay + y, w, 1);   // rows, written for a toe to the right
  if (d) {
    if (T.dn < 0.35) { R(-2, 1, 4); R(-2, 2, 5); R(-2, 3, 7); R(-2, 4, 7); }
    else if (T.dn < 0.8) { R(-2, 0, 4); R(-2, 1, 5); R(-1, 2, 5); R(0, 3, 5); R(2, 4, 3); }
    else { R(-2, 0, 4); R(-2, 1, 4); R(-1, 2, 4); R(-1, 3, 4); R(0, 4, 4); R(1, 5, 2); }
  } else if (T.dn < 0.35) { rect(m, ax - 2, ay + 1, 4, 1); rect(m, ax - 3, ay + 2, 6, 3); }
  else { rect(m, ax - 2, ay, 4, 5); rect(m, ax - 1, ay + 5, 2, 1); }
}
function drawShoe(b, L, fit) {
  const ax = Math.round(L.ank[0]), ay = Math.round(L.ank[1]), s = L.s, m = new Mask(b.w, b.h);
  if (L.toe && (L.toe.d || L.toe.dn >= 0.35)) {
    shoeAt(m, ax, ay, L.toe); const up = hx(fit.shoes), sole = hx(fit.sole), un = !L.toe.d && L.toe.aw;
    part(b, m, up, 0, (x, y) => un ? (y >= ay + 3 ? sole : up) : !m.g(x, y + 1) ? sole : up, 1); return;
  }
  if (L.sole) {   // v91 pushed off and swinging through: from behind you see the bottom of the shoe, the toe hanging down
    rect(m, ax - 2, ay, 4, 6); rect(m, ax - 1, ay + 6, 2, 1);
    const up = hx(fit.shoes), sole = hx(fit.sole);
    part(b, m, up, 0, (x, y) => y <= ay + 1 ? up : y === ay + 3 ? dk(sole) : sole, 1);
    return;
  }
  rect(m, ax - 2, ay + 1, 4, 1);
  rect(m, s < 0 ? ax - 3 : ax - 2, ay + 2, 5, 1);
  rect(m, s < 0 ? ax - 4 : ax - 2, ay + 3, 6, 2);
  if (!fit.slides) rect(m, s < 0 ? ax - 5 : ax + 4, ay + 3, 1, 2);   // v38 (Shine) a chunkier sneaker, the toe turned out
  const up = hx(fit.shoes), sole = hx(fit.sole);
  part(b, m, up, 1, (x, y) => y === ay + 4 ? sole : (fit.slides && y === ay + 2) ? 0x3a3a46 : up, 1);   // v19 slides over socks: a dark strap
  if (!fit.pants) { const tx = s < 0 ? ax - 3 : ax + 2; b.s(tx, ay + 3, hx(fit.shoeAcc)); }
}

function drawShorts(b, R, fit, D) {
  const hipY = R.hipY, x0 = Math.round(CX + (R.hxs || 0) - D.tw / 2 - 1), waist = new Mask(b.w, b.h);
  if (fit.pants) {
    // v130 the seat: as wide as the body at the waist, running into the outside of the legs below it. It used to be a box wider
    // than both, wider still on a baggy cut, which gave everybody huge hips (most of all from behind, feet close together)
    const legs = union(pantsLeg(b, R.legs[0], fit, D), pantsLeg(b, R.legs[1], fit, D)), n = 3 + (fit.pbag ? 1 : 0), a0 = x0 + 1, a1 = x0 + D.tw, yE = hipY - 1 + n;
    let l = 0, r = b.w - 1; while (l < b.w && !legs.g(l, yE)) l++; while (r >= 0 && !legs.g(r, yE)) r--;
    if (l > r) { l = a0; r = a1; }
    l = clamp(l, a0 - 1, a0 + 2); r = clamp(r, a1 - 2, a1 + 1);
    for (let i = 0; i <= n; i++) { const xl = Math.round(lerpN(a0, l, i / n)), xr = Math.round(lerpN(a1, r, i / n)); rect(waist, xl, hipY - 1 + i, xr - xl + 1, 1); }
  } else rect(waist, x0, hipY - 1, D.tw + 2, 4);
  const c1 = hx(fit.botC), c2 = hx(fit.c2), acc = hx(fit.acc);
  if (fit.pants) {
    part(b, waist, c1, 1, (x, y) => y === hipY - 1 ? 0x24202a : botC(fit, c1, x, y), 1);
    if (!fit.track) { b.s(CX, hipY - 1, 0xc9a040); b.s(CX - 1, hipY - 1, 0xc9a040); }
    return;
  }
  const tubes = R.legs.map(L => {
    const m = new Mask(b.w, b.h), dx = L.knee[0] - L.hip[0], dy = L.knee[1] - L.hip[1], d = Math.hypot(dx, dy) || 1;
    const len = D.shortsLen * Math.min(1, d / D.thighLen + 0.15);
    slab(m, [L.hip[0], L.hip[1]], [L.hip[0] + dx / d * len, L.hip[1] + dy / d * len], D.tubeR);
    return m;
  });
  olMask(b, union(union(tubes[0], tubes[1]), waist), 1);
  tubes.forEach((m, i) => {
    const s = R.legs[i].s;
    fillL(b, m, c1, 1, (x, y) => {
      if (!m.g(x, y + 1) || !m.g(x, y + 2) && y > hipY + 2) return !m.g(x, y + 1) ? c2 : acc;   // hem band
      if (!m.g(x + s, y)) return c2 | NS;                                                    // side panel
      if (!m.g(x + 2 * s, y) && D.tubeR >= 3.5) return acc;                                   // side stripe
      return c1;
    });
  });
  fillL(b, waist, c1, 1, (x, y) => {
    if (y === hipY - 1) return c2;
    if (!waist.g(x - 1, y) || !waist.g(x + 1, y)) return c2 | NS;
    if ((!waist.g(x - 2, y) || !waist.g(x + 2, y)) && D.tubeR >= 3.5) return acc;
    return c1;
  });
  // inseam
  const L0 = R.legs[0], L1 = R.legs[1], y0 = hipY + Math.max(3, Math.round(D.shortsLen * 0.35));
  for (let y = y0; y < b.h; y++) {
    const ax = (L0.hip[0] + L1.hip[0]) / 2 + ((L0.knee[0] - L0.hip[0]) + (L1.knee[0] - L1.hip[0])) / 2 * clamp((y - hipY) / D.thighLen, 0, 1);
    const px = Math.floor(ax - 0.5);
    if ((tubes[0].g(px, y) || tubes[0].g(px - 1, y)) && (tubes[1].g(px + 1, y) || tubes[1].g(px, y))) b.s(px, y, OL);
  }
}

function drawTorso(b, R, fit, sk, D, back, lv) {
  const tw = D.tw, y0 = D.shY + R.oyS, yH = R.hipY - 2 + (fit.hem || 0), y1 = yH + (fit.long || 0), m = new Mask(b.w, b.h);   // v19 hem: a shirt worn outside; v42 long: a coat
  const rx = y => Math.round(CX + lerpN(R.hxs || 0, R.ox, yH > y0 ? clamp((yH - y) / (yH - y0), 0, 1) : 1) - tw / 2);   // row start (sheared)
  const x0 = rx(y0), bag = fit.bag || 0;
  // v19 the uncle's belly: the shirt is wider each side over it. v42 a baggy top hangs wider all the way down (a coat flares past the hips)
  const bel = y => bag ? (y === y0 ? bag - 1 : bag + (y > yH ? 1 : 0)) : !(fit.uncle || fit.belly) || y < y0 + 6 || y > y1 ? 0 : (y >= y0 + 9 && y < y1 - 1 ? 2 : 1);
  for (let y = y0; y <= y1; y++) rect(m, rx(y) - bel(y), y, tw + 2 * bel(y), 1);
  if (fit.ragged && !fit.uncle) {   // v44 an uneven hem: longer at the sides, stepping up and down across the front
    const xa = rx(y1) - bel(y1), xb = xa + tw + 2 * bel(y1) - 1, mid = (xa + xb) / 2, half = Math.max(1, (xb - xa) / 2);
    for (let x = xa; x <= xb; x++) { const ex = Math.round(Math.abs(x - mid) / half * 3 + (nz(x >> 1, 0, 61) < 0.5 ? 1 : 0)); for (let k = 1; k <= ex; k++) m.s(x, y1 + k); }
  }
  m.a[y0 * m.w + x0 - bel(y0)] = 0; m.a[y0 * m.w + x0 + tw - 1 + bel(y0)] = 0;
  const c1 = hx(fit.c1), c2 = hx(fit.c2), acc = hx(fit.acc), cx = x0 + Math.floor(tw / 2), skd = skinDk(sk);
  const sw = tw >= 14 ? 2 : 1;
  part(b, m, c1, sw, (x, y) => (fit.top === 'ref' && (x - x0) % 3 === 1) ? 0x18181e : topC(fit, c1, x, y), 1);
  const S = (x, y, c) => { if (m.g(x, y)) b.s(x, y, c); };
  if (fit.uncle && back) {
    for (let r = 0; r < 4; r++) {
      const xs = rx(y0 + r), a = 3 - (r > 1 ? 1 : 0), nb = 6;
      for (let x = xs; x < xs + a; x++) S(x, y0 + r, sk);
      for (let x = xs + tw - a; x < xs + tw; x++) S(x, y0 + r, r === 0 ? skd : sk);
      if (r < 2) for (let x = xs + nb; x < xs + tw - nb; x++) S(x, y0 + r, r === 0 ? skd : sk);
    }
    for (let y = y0 + 8; y < y1 - 1; y++) S(rx(y) - bel(y), y, c2);
    for (let x = rx(y1) + 1; x < rx(y1) + tw - 2; x++) S(x, y1 - 1, c2);
  } else if (fit.top === 'tank' && back) {
    for (let x = cx - 2; x < cx + 2; x++) S(x, y0, skd);
    S(cx - 3, y0, c2); S(cx + 2, y0, c2);
    for (let y = y0; y < y0 + 4; y++) { S(rx(y), y, c2); S(rx(y) + tw - 1, y, c2); }
    S(rx(y0 + 4) + 1, y0 + 4, c2); S(rx(y0 + 4) + tw - 2, y0 + 4, c2); S(rx(y0 + 3) + 1, y0 + 3, c2); S(rx(y0 + 3) + tw - 2, y0 + 3, c2);
  } else if (fit.uncle) {
    // v19 a white undershirt: thin straps, a deep scoop with chest hair in it, the cloth pulled tight under the chest and round the belly
    const hair = 0x5a3a1e, lo = y1 - y0;
    for (let r = 0; r < 4; r++) {
      const xs = rx(y0 + r), a = 3 - (r > 1 ? 1 : 0), nb = 5 + (r > 2 ? 1 : 0);
      for (let x = xs; x < xs + a; x++) S(x, y0 + r, r === 0 ? skd : sk);                                 // bare shoulders
      for (let x = xs + tw - a; x < xs + tw; x++) S(x, y0 + r, sk);
      for (let x = xs + nb; x < xs + tw - nb; x++) S(x, y0 + r, r === 0 ? skd : ((x + r) % 3 === 0 ? hair : sk));   // the scoop
    }
    for (let x = rx(y0 + 4) + 7; x < rx(y0 + 4) + tw - 7; x++) S(x, y0 + 4, c2);
    for (let x = cx - 6; x < cx + 6; x++) if (x !== cx - 1 && x !== cx) S(x, y0 + 7, c2);                 // under the chest
    for (let y = y0 + 8; y < y1 - 1; y++) S(rx(y) + tw + bel(y) - 1, y, c2);                               // the belly turns away from the light
    for (let x = rx(y1) + 2; x < rx(y1) + tw - 1; x++) { S(x, y1 - 1, c2); }
    void lo;
  } else if (fit.top === 'tank') {
    const nk = fit.over ? 0xf2f0f4 : skd;   // v27 a jersey pulled on over a shirt and tie: the collar shows in the neck hole
    for (let x = cx - 3; x < cx + 3; x++) S(x, y0, nk);
    for (let x = cx - 2; x < cx + 2; x++) { S(x, y0 + 1, nk); S(x, y0 + 2, c2); }
    if (fit.over && fit.tie) { S(cx - 1, y0, hx(fit.tie)); S(cx, y0, hx(fit.tie)); S(cx - 1, y0 + 1, dk(hx(fit.tie))); S(cx, y0 + 1, dk(hx(fit.tie))); }
    S(cx - 4, y0, c2); S(cx + 3, y0, c2); S(cx - 3, y0 + 1, c2); S(cx + 2, y0 + 1, c2);
    for (let y = y0; y < y0 + 4; y++) { S(rx(y), y, c2); S(rx(y) + tw - 1, y, c2); }
    S(rx(y0 + 4) + 1, y0 + 4, c2); S(rx(y0 + 4) + tw - 2, y0 + 4, c2); S(rx(y0 + 3) + 1, y0 + 3, c2); S(rx(y0 + 3) + tw - 2, y0 + 3, c2);
    if (fit.num !== '' && fit.num !== undefined && fit.num !== null) {
      const str = String(fit.num).replace(/[^0-9]/g, '').slice(0, 2) || '0', nc = readable(c2, c1), w = textW(str);
      text(b, str, Math.round(rx(y0 + 7) + Math.floor(tw / 2) - w / 2), y0 + 5, nc, 1, undefined, fit.numMir);
    }
  } else if (fit.top === 'suit') {
    const tie = hx(fit.tie || '#c4302b');
    for (let r = 0; r < 6; r++) for (let x = cx - 3 + Math.ceil(r / 2); x < cx + 3 - Math.ceil(r / 2); x++) S(x, y0 + r, 0xf2f0f4);
    for (let r = 1; r < 8; r++) { S(cx - 1, y0 + r, tie); S(cx, y0 + r, r < 2 ? tie : dk(tie)); }
    for (let r = 0; r < 7; r++) { S(cx - 4 + Math.ceil(r / 2), y0 + r, dk(c1)); S(cx + 3 - Math.ceil(r / 2), y0 + r, dk(c1)); }
    S(cx + 1, y0 + 8, dk(c1)); S(cx + 1, y0 + 10, dk(c1));
    if (fit.pocket) { S(x0 + 2, y0 + 3, WHITE); S(x0 + 3, y0 + 3, hx(fit.pocket)); }
  } else if (fit.mom) {
    // v20 her blouse: an open neck, a gold chain, a lighter fold down each side
    for (let x = cx - 3; x < cx + 3; x++) S(x, y0, skd);
    for (let x = cx - 2; x < cx + 2; x++) S(x, y0 + 1, sk);
    S(cx - 1, y0 + 2, sk); S(cx, y0 + 2, sk);
    S(cx - 2, y0 + 2, 0xffd23f); S(cx + 1, y0 + 2, 0xffd23f); S(cx - 1, y0 + 3, 0xffd23f); S(cx, y0 + 3, 0xc99a1e);
    for (let y = y0 + 1; y < y1; y++) S(rx(y) + tw - 2, y, c2);
    for (let x = rx(y1) + 1; x < rx(y1) + tw - 1; x++) S(x, y1, dk(c1));
  } else if (back && (fit.hood || fit.top === 'jacket' || fit.top === 'coat')) {
    // v42 hoodies, jackets and coats from behind: no zip or open front, just the hood lying on the back or the collar
    if (fit.hood) {
      for (let r = 0; r < 5; r++) for (let x = cx - 4 + (r > 2 ? r - 2 : 0); x < cx + 4 - (r > 2 ? r - 2 : 0); x++) S(x, y0 + r, r === 0 || x === cx - 4 + (r > 2 ? r - 2 : 0) ? dk(c2) : c2);
      for (let x = cx - 1; x < cx + 1; x++) S(x, y0 + 5, dk(c2));
    } else if (fit.top === 'coat' && fit.neck === 'zip') {
      for (let y = y0 - 2; y <= y0; y++) for (let x = cx - 4; x < cx + 4; x++) b.s(x, y, y === y0 - 2 ? mix(c1, WHITE, 0.25) : topC(fit, c1, x, y));
      for (let x = cx - 4; x < cx + 4; x++) b.s(x, y0 - 3, OL);
      for (let y = y0 - 2; y < y0; y++) { b.s(cx - 5, y, OL); b.s(cx + 4, y, OL); }
    } else {
      const col = fit.trim != null ? hx(fit.trim) : mix(c1, WHITE, 0.25);
      for (let x = cx - 4; x < cx + 4; x++) { S(x, y0, fit.trim != null ? clothC('shearling', col, 0, 0, x, y0) : col); if (fit.trim != null) S(x, y0 + 1, clothC('shearling', col, 0, 0, x, y0 + 1)); }
    }
    if (FURRY[fit.tex]) for (let x = rx(y1) - bel(y1); x < rx(y1) + tw + bel(y1); x++) if (nz(x, y1, 33) < 0.42 && b.g(x, y1 + 1) !== -1) { b.s(x, y1 + 1, topC(fit, c1, x, y1 + 1)); b.s(x, y1 + 2, OL); }
    else if (fit.top !== 'jacket' || fit.hem) for (let x = rx(y1) - bel(y1); x < rx(y1) + tw + bel(y1); x++) S(x, y1, fit.trim != null ? clothC('shearling', hx(fit.trim), 0, 0, x, y1) : mix(c1, SHADOW, 0.3));
  } else if (fit.hood) {
    // v20 a hoodie: the hood lying round his neck, two strings, a pouch
    for (let x = cx - 2; x < cx + 2; x++) S(x, y0, skd);
    for (let x = cx - 5; x < cx + 5; x++) if (x < cx - 2 || x > cx + 1) { S(x, y0, c2); S(x, y0 + 1, x < cx - 3 || x > cx + 2 ? c2 : dk(c1)); }
    S(cx - 2, y0 + 1, dk(c1)); S(cx - 1, y0 + 1, dk(c1)); S(cx, y0 + 1, dk(c1)); S(cx + 1, y0 + 1, dk(c1));
    for (let r = 2; r < 6; r++) { S(cx - 2, y0 + r, 0xe8e6f0); S(cx + 1, y0 + r, 0xe8e6f0); }
    for (let x = cx - 3; x < cx + 3; x++) S(x, y1 - 5, dk(c1));
    S(cx - 4, y1 - 4, dk(c1)); S(cx + 3, y1 - 4, dk(c1)); S(cx - 4, y1 - 3, dk(c1)); S(cx + 3, y1 - 3, dk(c1));
  } else if (fit.top === 'jacket') {
    // v40 an open jacket over a tee: the tee down the middle, the zip edges, a collar, a darker band at the hem
    const inn = hx(fit.inner || 0xf2f0ea), lt = mix(c1, WHITE, 0.28);
    for (let y = y0; y <= y1; y++) for (let x = cx - 2; x < cx + 2; x++) S(x, y, y === y0 ? skd : (y === y0 + 1 ? dk(inn) : inn));
    for (let y = y0 + 1; y <= y1; y++) { S(cx - 3, y, dk(c1)); S(cx + 2, y, dk(c1)); }
    S(cx - 4, y0, lt); S(cx + 3, y0, lt); S(cx - 3, y0, lt); S(cx + 2, y0, lt); S(cx - 4, y0 + 1, lt); S(cx + 3, y0 + 1, lt);
    for (let x = rx(y1); x < rx(y1) + tw; x++) if (x < cx - 3 || x > cx + 2) S(x, y1, dk(c1));
    if (fit.studs) for (let y = y0 + 2; y < y1; y++) for (let x = rx(y); x < rx(y) + tw; x++) if ((x < cx - 3 || x > cx + 2) && (x * 5 + y * 3) % 7 === 0) S(x, y, ICE[(x + y) & 1]);   // set with diamonds
    if (fit.print) { const p = hx(fit.print); S(rx(y0 + 4) + 2, y0 + 4, p); S(rx(y0 + 4) + 3, y0 + 4, p); S(rx(y0 + 5) + 2, y0 + 5, dk(p)); S(rx(y0 + 5) + 3, y0 + 5, p); }   // a chest patch
  } else if (fit.top === 'coat') {
    // v42 a coat (fur, puffer, shearling): zipped to a stand collar, or open at the neck over a tee
    const inn = hx(fit.inner || 0xf2f0ea), zc = mix(c1, SHADOW, 0.45), tr = fit.trim != null ? hx(fit.trim) : null;
    if (FURRY[fit.tex] && !back) for (let x = rx(y1) - bel(y1); x < rx(y1) + tw + bel(y1); x++) if (nz(x, y1, 33) < 0.42 && b.g(x, y1 + 1) !== -1) {   // a ragged fur hem
      b.s(x, y1 + 1, topC(fit, c1, x, y1 + 1)); b.s(x, y1 + 2, OL);
    }
    if (fit.neck === 'zip') {
      for (let y = y0 - 2; y <= y0 + 1; y++) for (let x = cx - 4; x < cx + 4; x++) b.s(x, y, y === y0 - 2 ? mix(c1, WHITE, 0.25) : topC(fit, c1, x, y));
      for (let x = cx - 4; x < cx + 4; x++) b.s(x, y0 - 3, OL);
      for (let y = y0 - 2; y < y0; y++) { b.s(cx - 5, y, OL); b.s(cx + 4, y, OL); }
      for (let y = y0 - 1; y <= y1; y++) b.s(cx - 1, y, zc);
      b.s(cx - 1, y0 - 1, 0xd8d4c8); b.s(cx, y0, 0xd8d4c8);   // the zip pull
    } else if (fit.shawl) {
      // v44 worn open with a big fur shawl collar: the tee down the middle, a lining showing on one side, and a thick roll of
      // fur up round the neck and down both front edges
      const sc = mix(c1, WHITE, 0.3), lin = fit.lining != null ? hx(fit.lining) : null, rO = lin != null ? 3 : 0;
      for (let y = y0; y <= y1; y++) for (let x = cx - 2; x < cx + 2 + rO; x++) {
        const k = x >= cx + 2 ? clothC('shearling', lin, 0, 0, x, y) : y === y0 ? skd : y === y0 + 1 ? dk(inn) : inn;
        S(x, y, x === cx + 2 && rO ? mix(k, SHADOW, 0.22) : k);
      }
      // the collar itself is drawn over the sleeves (drawShawl, after the arms)
    } else {
      for (let r = 0; r < 4; r++) for (let x = cx - 3 + r; x < cx + 3 - r; x++) S(x, y0 + r, r === 0 ? skd : r === 1 ? dk(inn) : inn);
      for (let r = 0; r < 4; r++) { S(cx - 4 + r, y0 + r, tr != null ? tr : dk(c1)); S(cx + 3 - r, y0 + r, tr != null ? tr : dk(c1)); }
      for (let y = y0 + 4; y <= y1; y++) S(cx - 1, y, FURRY[fit.tex] ? (md(y, 3) ? zc : 0xd8d4c8) : zc);   // the front closes down the middle
    }
    if (tr != null) {   // a shearling lining showing at the front edges and the hem
      for (let y = y0 + 3; y <= y1; y++) for (let x = cx - 2; x < cx + 1; x++) if (x !== cx - 1 || fit.neck !== 'zip') S(x, y, clothC('shearling', tr, 0, 0, x, y));
      for (let x = rx(y1) - bel(y1); x < rx(y1) + tw + bel(y1); x++) S(x, y1, clothC('shearling', tr, 0, 0, x, y1));
    } else if (fit.tex !== 'fur') for (let x = rx(y1) - bel(y1); x < rx(y1) + tw + bel(y1); x++) S(x, y1, mix(c1, SHADOW, 0.3));
    if (fit.tex === 'puffer' || fit.tex === 'suede') {   // hand-warmer pockets
      const py = Math.min(y1 - 3, yH - 3); S(cx - 5, py, zc); S(cx - 4, py + 1, zc); S(cx - 4, py + 2, zc); S(cx + 4, py, zc); S(cx + 3, py + 1, zc); S(cx + 3, py + 2, zc);
    }
  } else if (fit.top === 'tee' && fit.neck === 'boat') {   // v44 a wide boat neck
    for (let x = cx - 4; x < cx + 4; x++) { S(x, y0, skd); S(x, y0 + 1, (x === cx - 4 || x === cx + 3) ? skd : dk(c1)); }
    S(cx - 5, y0, dk(c1)); S(cx + 4, y0, dk(c1));
  } else if (fit.top === 'tee' && fit.neck === 'turtle') {   // v77 the coach's turtleneck: a rolled collar, a whistle on a cord
    const cr = mix(c1, WHITE, 0.24);
    for (let x = cx - 3; x < cx + 3; x++) { b.s(x, y0 - 1, cr); S(x, y0, mix(c1, WHITE, 0.14)); S(x, y0 + 1, dk(c1)); }
    if (!back) { [[-3, 1], [-2, 2], [-2, 3], [-1, 4], [2, 1], [1, 2], [1, 3], [0, 4]].forEach(q => S(cx + q[0], y0 + q[1], 0xd8352a)); S(cx - 1, y0 + 5, 0xe8e8ee); S(cx, y0 + 5, 0xb8bac4); S(cx - 1, y0 + 6, 0xb8bac4); }
  } else if (fit.top === 'tee') {
    for (let x = cx - 2; x < cx + 2; x++) { S(x, y0, skd); S(x, y0 + 1, dk(c1)); }
    S(cx - 3, y0, dk(c1)); S(cx + 2, y0, dk(c1));
    if (fit.print && !(back && fit.back)) { const p = hx(fit.print); for (let y = 0; y < 3; y++) for (let x = -2; x < 2; x++) S(cx + x, y0 + 4 + y, (x === -2 || y === 2) ? dk(p) : p); }
  } else if (fit.top === 'ref') {
    for (let x = cx - 2; x < cx + 2; x++) { S(x, y0, skd); S(x, y0 + 1, 0x18181e); }
    S(cx - 3, y0, 0x18181e); S(cx + 2, y0, 0x18181e);
    S(cx + 1, y0 + 3, 0xc9c6d8); S(cx + 2, y0 + 4, 0xe8e6f0); S(cx + 1, y0 + 2, 0x9a96a8);
  }
  if (back && fit.back) {   // v95 the warm-up carries his number between the shoulders, under the hood
    const str = fit.back.replace(/[^0-9]/g, '').slice(0, 2) || '0', oy = y0 + (fit.hood ? 7 : 4);
    if (oy + 5 < y1) text(b, str, Math.round(rx(oy + 2) + Math.floor(tw / 2) - textW(str) / 2), oy, readable(fit.print != null ? hx(fit.print) : c2, c1), 1, undefined, !fit.numMir);
  }
  // v38 (Shine's redesign): the shirt creases. A short fold down from one armpit, one in from the other side, and the
  // cloth bunching at the hem. Only on plain cloth (never over a number or a print), mirrored on some players.
  if (!back && !fit.uncle && !fit.mom && !fit.hood && (fit.top === 'tee' || fit.top === 'tank')) {
    const fc = dk(c1), mir = lv === 0 || lv === 3, F = (x, y) => { if (m.g(x, y) && b.g(x, y) === c1) b.s(x, y, fc); };
    const at = (y, i) => { const l = rx(y) + 1, r = rx(y) + tw - 2; return mir ? r - i : l + i; };   // i pixels in from the fold's own side
    const op = (y, i) => { const l = rx(y) + 1, r = rx(y) + tw - 2; return mir ? l + i : r - i; };   // ...from the other side
    if (y0 + 8 < y1 - 3) { F(op(y0 + 6, 1), y0 + 6); F(op(y0 + 7, 2), y0 + 7); F(op(y0 + 7, 1), y0 + 7); F(op(y0 + 8, 3), y0 + 8); F(op(y0 + 8, 2), y0 + 8); }
    if (y0 + 10 < y1 - 3) { F(at(y0 + 9, 0), y0 + 9); F(at(y0 + 9, 1), y0 + 9); F(at(y0 + 10, 2), y0 + 10); F(at(y0 + 10, 3), y0 + 10); }
    if (fit.top === 'tee') for (let k = 0; k < 3; k++) for (let i = 0; i <= [1, 2, 4][k]; i++) F(at(y1 - 2 + k, i), y1 - 2 + k);
  }
}

function drawNeck(b, R, D, sk, fit) {
  const m = new Mask(b.w, b.h), nw = D.neckW;
  rect(m, Math.round(R.head[0] + 7 - nw / 2), R.head[1] + 11, nw, Math.max(1, D.shY + R.oyS - (R.head[1] + 11) + 2));
  const tu = fit && fit.neck === 'turtle' ? hx(fit.c1) : null;   // v77 a turtleneck: the neck is the shirt
  part(b, m, tu != null ? mix(tu, WHITE, 0.16) : skinDk(sk), 0, null, 0);
}

// v10 back of the head: hair (or skin) where the face was, ears, headband knot
function drawHeadBack(b, X, Y, L, o) {
  const sk = SK(L.skin), skd = skinDk(sk), H = headOf(L), P = (u, v, c, w, h) => rect(col(b, c), X + u, Y + v, w || 1, h || 1);
  const hm = new Mask(b.w, b.h); headMask(hm, X, Y, 1, H);
  const fm = new Mask(b.w, b.h), R = (u, v, w, h) => rect(fm, X + u, Y + v, w, h);
  if (o.cap) { R(1, -2, 12, 2); R(0, 0, 14, 6); olMask(b, union(hm, fm), 0); } else olTop(b, hm, Y, 1);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (hm.g(x, y)) {
    const u = x - X, v = y - Y;
    b.s(x, y, u === -1 || u === 14 || u === 0 && v >= 2 || v >= 12 ? skd : sk);
  }
  if (o.cap) {
    const c0 = hx(o.cap);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (fm.g(x, y)) b.s(x, y, y - Y === 5 && x - X > 4 && x - X < 9 ? 0x24202a : fm.g(x - 1, y) ? c0 : dk(c0));   // the cap strap
    return;
  }
  if (L.fh === 'long') P(3, H.bot + 1, skd, 8, 1);
  const G = !L.casual && gearOf(L.gear);
  paintHair(b, X, Y, 1, hairGrid(L.hair, 'k', 0), hairPal(L, sk), hm);
  if (G && G.gg) drawGoggles(P, 'k', G.gg[1]);
  drawBand(P, L, 'k');
}
// v10 a fingers-up hand sign above a raised hand (n: 0 fist, 1-3 fingers)
function drawSign(b, a, n, sk) {
  if (!n) return;
  const hx_ = Math.round(a.h[0]), top = Math.round(a.h[1]) - 3, x0 = hx_ - (n - 1);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * 2;
    for (let y = top - 3; y <= top; y++) { b.s(x, y, sk); if (b.g(x - 1, y) === -1) b.s(x - 1, y, OL); if (b.g(x + 1, y) === -1) b.s(x + 1, y, OL); }
    b.s(x, top - 4, OL);
  }
}
// v10 back view: the same rig drawn from behind (layers swapped, back of the head, number on the back), then mirrored
// so the hands swap sides the way they do when you walk around someone
function personBack(L, fit, P, extra, D, b, R, sk) {
  const lay = a => a.ly === 'f' ? 'b' : a.ly === 'b' ? 'f' : 'm';
  const x0 = Math.round(CX + lerpN(R.hxs || 0, R.ox, 0.6) - D.tw / 2), ty0 = D.shY + R.oyS;
  // v13 ball depth (the live handle): 1 = out in front of him, so from behind it goes behind his legs; -1 = behind his
  // back, so from behind it is the nearest thing to the camera
  const bdep = P.ball && P.ball.dep;
  const ballOnBody = R.ball && !(bdep < 0) && Math.abs(R.ball[0] - (CX + R.ox)) < D.tw / 2 + 2 && R.ball[1] > ty0 - 2 && R.ball[1] < R.hipY + 4;
  const ballFar = R.ball && bdep > 0 && !ballOnBody;
  if (ballFar) drawBall(b, R.ball[0], R.ball[1]);
  drawLegs(b, R, fit, sk, D, P.lo);
  drawShorts(b, R, fit, D);
  R.arms.forEach(a => lay(a) === 'b' && drawArm(b, a, fit, sk, D, true));
  if (ballOnBody) drawBall(b, R.ball[0], R.ball[1]);
  // v11.2 leaning forward away from the camera: the head drops in front of the shoulders, so the back covers its base
  const tuck = (P.hd || 0) > 1;
  if (tuck) { if (P.look) turnHead(b, R.head[0], R.head[1], L, -P.look, extra.cap); else { drawHeadBack(b, R.head[0], R.head[1], L, { cap: extra.cap }); } }
  else drawNeck(b, R, D, sk, fit);
  drawTorso(b, R, fit, sk, D, true);
  if (!tuck) { if (P.look) turnHead(b, R.head[0], R.head[1], L, -P.look, extra.cap); else { drawHeadBack(b, R.head[0], R.head[1], L, { cap: extra.cap }); } }
  if (fit.fhood && !extra.cap) drawFurHood(b, R.head[0], R.head[1], fit, true);   // v42 the hood up, from behind
  else if (L.casual && L.casual.hat && !extra.cap) drawBeanie(b, R.head[0], R.head[1], 1, L.casual);   // v44 (the back of a beanie looks like the front)
  R.arms.forEach(a => lay(a) === 'm' && drawArm(b, a, fit, sk, D));
  if (R.ball && !ballOnBody && !ballFar && !(bdep < 0)) drawBall(b, R.ball[0], R.ball[1]);
  R.arms.forEach(a => lay(a) === 'f' && drawArm(b, a, fit, sk, D));
  if (R.ball && bdep < 0) drawBall(b, R.ball[0], R.ball[1]);
  if (P.sig) drawSign(b, R.arms[0], P.sig, sk);
  // mirror
  for (let y = 0; y < b.h; y++) { const r = b.a.subarray(y * b.w, (y + 1) * b.w); r.reverse(); }
  // the number on the back, only where the jersey shows
  if (fit.top === 'tank' && fit.num !== '' && fit.num != null) {
    const str = String(fit.num).replace(/[^0-9]/g, '').slice(0, 2) || '0', c1 = hx(fit.c1), nc = readable(hx(fit.c2), c1), w = textW(str);
    const tb = new Buf(W, D.H), mx0 = W - x0 - D.tw, cx = mx0 + Math.floor(D.tw / 2) + Math.round((P.turn || 0) * -1.4);
    text(tb, str, Math.round(cx - w / 2), ty0 + 4, nc, 1, undefined, fit.numMir);
    for (let i = 0; i < tb.a.length; i++) if (tb.a[i] !== -1 && b.a[i] === c1) b.a[i] = tb.a[i];
  }
  return b;
}

// ---------------------------------------------------------------- v11 side view (profile, facing screen-right)
// The gaits seen side-on: the stride, knee drive, back kick and arm swing that a front view can't show.
// ft: [far, near] foot [dx forward px, lift px]; ah: [far, near] hand [forward, down] in arm lengths from the shoulder;
// lean: shoulders forward (px); y: bob; c: crouch; ball: { drib: t } bounced by the near hand
const SIDE = {
  walk: gait8((s, c) => ({
    y: Math.abs(s) > 0.65 ? 1 : 0, lean: 0,
    ft: [[-s * 5, c < -0.2 ? Math.round(-c * 2) : 0], [s * 5, c > 0.2 ? Math.round(c * 2) : 0]],
    ah: [[s * 0.3 + 0.03, 0.95], [-s * 0.4 + 0.04, 0.93]]
  })),
  run: gait8((s, c) => ({
    y: Math.abs(c) > 0.7 ? 0 : 1, lean: 2,
    ft: [[-s * 6.5, c < 0 ? Math.round(-c * 5 + (s > 0 ? 2 : 0)) : 0], [s * 6.5, c > 0 ? Math.round(c * 5 + (s < 0 ? 2 : 0)) : 0]],
    ah: [[s * 0.4 + 0.06, s > 0 ? 0.8 - s * 0.36 : 0.8], [-s * 0.4 + 0.06, s < 0 ? 0.8 + s * 0.36 : 0.8]]
  })),
  sprint: gait8((s, c) => ({
    y: Math.abs(c) > 0.7 ? 0 : 1, lean: 3, c: 1,
    ft: [[-s * 8, c < 0 ? Math.round(-c * 7 + (s > 0 ? 2 : 0)) : 0], [s * 8, c > 0 ? Math.round(c * 7 + (s < 0 ? 2 : 0)) : 0]],
    ah: [[s * 0.52 + 0.08, s > 0 ? 0.74 - s * 0.42 : 0.74], [-s * 0.52 + 0.08, s < 0 ? 0.74 + s * 0.42 : 0.74]]
  })),
  dribwalk: gait8((s, c, f) => ({
    y: Math.abs(s) > 0.65 ? 1 : 0, lean: 1, c: 1,
    ft: [[-s * 4, c < -0.2 ? Math.round(-c * 2) : 0], [s * 4, c > 0.2 ? Math.round(c * 2) : 0]],
    ah: [[s * 0.25, 0.9], [0.32, [0.6, 0.72, 0.55, 0.66][f % 4]]], ball: { drib: [0, 0.55, 1, 0.5][f % 4], dx: 3 }
  })),
  dribrun: gait8((s, c, f) => ({
    y: Math.abs(c) > 0.7 ? 0 : 1, lean: 2, c: 1,
    ft: [[-s * 6, c < 0 ? Math.round(-c * 4 + (s > 0 ? 2 : 0)) : 0], [s * 6, c > 0 ? Math.round(c * 4 + (s < 0 ? 2 : 0)) : 0]],
    ah: [[s * 0.4 + 0.06, s > 0 ? 0.8 - s * 0.36 : 0.8], [0.5, [0.55, 0.7, 0.5, 0.64][f % 4]]], ball: { drib: [0, 0.6, 1, 0.55][f % 4], dx: 6 }
  }))
};
Object.keys(SIDE).forEach(k => { SIDE[k].forEach(P => { P.ft.forEach(t => { t[0] = Math.round(t[0]); }); }); });
// v20 the Chosen One flashback, side-on: the back seat through the window, and the free throw line in profile
Object.assign(SIDE, {
  co_read: [{ lean: 2, tl: 1, hd: 2, hdx: 1, ft: [[3, 0], [5, 0]], ah: [[0.5, 0.42], [0.55, 0.4]] }],
  co_ow: [{ lean: 6, tl: 3, hd: 3, hdx: 3, ft: [[3, 0], [5, 0]], ah: [[0.75, 0.1], [0.8, 0.0]] }, { lean: 4, tl: 2, hd: 2, hdx: 2, ft: [[3, 0], [5, 0]], ah: [[0.6, 0.3], [0.65, 0.25]] }],
  mom_sit: [{ lean: 0, ft: [[3, 0], [5, 0]], ah: [[0.2, 0.8], [0.25, 0.8]] }],
  mom_smack: [
    { lean: 1, ft: [[3, 0], [5, 0]], ah: [[0.2, 0.8], [-0.25, -0.85]] },
    { lean: 4, tl: 1, ft: [[3, 0], [5, 0]], ah: [[0.2, 0.8], [0.98, -0.2]] },
    { lean: 3, ft: [[3, 0], [5, 0]], ah: [[0.2, 0.8], [0.9, 0.25]] }
  ],
  co_gaze: [{ lean: 0, ft: [[-1, 0], [1, 0]], ah: [[0.03, 0.97], [0.05, 0.97]] }],
  co_bow: [
    { lean: 0, nod: 7, ft: [[-1, 0], [1, 0]], ah: [[0.03, 0.97], [0.05, 0.97]] },
    { lean: 0, nod: 14, ft: [[-1, 0], [1, 0]], ah: [[0.03, 0.97], [0.05, 0.97]] },
    { lean: 0, nod: 20, ft: [[-1, 0], [1, 0]], ah: [[0.03, 0.97], [0.05, 0.97]] },
    { lean: 0, nod: 25, ft: [[-1, 0], [1, 0]], ah: [[0.03, 0.97], [0.05, 0.97]] }
  ]
});
// side head: 12 wide x 14 tall, face to the right
const SHEAD = [[3, 9], [1, 10], [0, 11], [0, 11], [0, 11], [0, 11], [0, 12], [0, 12], [0, 12], [0, 11], [1, 11], [1, 11], [2, 10], [3, 9]];
const SJAW = [null, { 11: [2, 10], 12: [3, 10], 13: [5, 9] }, { 11: [1, 11], 12: [1, 11], 13: [2, 10] }, { 12: [3, 9], 13: null }, { 13: [2, 10], 14: [4, 9] }, { 12: [2, 11], 13: [3, 11] }];   // v115 the same jaws side-on
const SHEADS = SJAW.map(j => { const r = SHEAD.slice(); if (j) Object.keys(j).forEach(v => { r[+v] = j[v]; }); return r.filter(Boolean); });
function drawHeadSide(b, X, Y, L, o) {
  const sk = SK(L.skin), skd = skinDk(sk), style = L.hair, cap = o.cap, pal = hairPal(L, sk), pal2 = L.hc0 ? hairPal(L, sk, 1) : pal, rows = SHEADS[L.head | 0] || SHEAD, bot = rows.length - 1;
  const hm = new Mask(b.w, b.h); rows.forEach((r, v) => rect(hm, X + r[0], Y + v, r[1] - r[0] + 1, 1));
  const fm = new Mask(b.w, b.h), R = (u, v, w, h) => rect(fm, X + u, Y + v, w, h);
  if (cap) { R(1, -1, 10, 1); R(0, 0, 12, 4); R(9, 3, 5, 1); for (let v = 4; v < 16; v++) for (let u = 6; u < 16; u++) if (X + u < fm.w && Y + v < fm.h) fm.a[(Y + v) * fm.w + X + u] = 0; olMask(b, union(hm, fm), 0); }
  else olTop(b, hm, Y, 1);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (hm.g(x, y)) {
    const u = x - X, v = y - Y;
    b.s(x, y, (u <= 1 || v >= 12) ? skd : sk);
  }
  const P = (u, v, c, w, h) => rect(col(b, c), X + u, Y + v, w || 1, h || 1);
  // ear, eye, brow, nose, mouth
  P(4, 6, skd, 2, 3); P(5, 7, mix(skd, OL, 0.3));
  const yr = L.age | 0; if (yr) { const a = mix(sk, SHADOW, 0.1 + yr * 0.04 + (L.skin > 3 ? 0.06 : 0)); P(9, 8, a, 2, 1); if (yr > 1) P(9, 9, a); if (yr > 2) { P(8, 6, a); P(9, 3, a, 2, 1); } }
  P(9, 6, OL, 1, 2); P(8, 4, style === 'bald' || cap ? mix(skd, OL, 0.4) : mix(pal2.base, OL, 0.3), 3, 1);
  P(12, 7, sk); P(12, 8, skd); b.s(X + 13, Y + 7, OL); b.s(X + 13, Y + 8, OL);
  P(10, 10, mix(skd, 0x5a1010, 0.35), 2, 1);
  const f = L.fh;
  if (f && f !== 'none' && !cap) {   // the same beards in profile
    const B = (u, v, t, w, h) => { for (let j = 0; j < (h || 1); j++) for (let i = 0; i < (w || 1); i++) if (v + j > bot || (rows[v + j] && u + i >= rows[v + j][0] && u + i <= rows[v + j][1])) b.s(X + u + i, Y + v + j, pal2.at(t, u + i, v + j, true)); };
    if (f === 'stubble') { B(4, 9, 5, 2, 2); B(5, 11, 5, 6, 3); B(9, 9, 5, 2, 1); }
    if (f === 'mustache' || f === 'horseshoe' || f === 'goatee') B(9, 9, 1, 3, 1);
    if (f === 'horseshoe' || f === 'goatee') B(9, 10, 1, 1, 3);
    if (f === 'goatee') B(9, 11, 1, 3, 3);
    if (f === 'chin') B(9, 12, 1, 3, 2);
    if (f === 'chinstrap') { B(5, 9, 1, 1, 3); B(5, 12, 1, 2, 1); B(5, bot, 1, 6, 1); }
    if (f === 'sideburns') { B(5, 4, 1, 1, 2); B(6, 6, 1, 1, 4); B(5, 9, 1, 3, 1); }
    if (f === 'short') { B(5, 9, 4, 3, 2); B(6, 11, 4, 3, 1); B(7, 12, 1, 5, 2); B(9, 9, 4, 3, 1); B(9, 11, 1, 3, 1); }
    if (f === 'full' || f === 'long') { B(5, 9, 1, 3, 2); B(5, 11, 1, 7, 3); B(8, 9, 1, 4, 1); B(8, 10, 1, 1, 1); }
    if (f === 'long') {   // hanging off the chin, forward of the chest
      const W_ = [[6, 11], [7, 11], [8, 10]]; W_.forEach((r, i) => { for (let u = r[0] - 1; u <= r[1] + 1; u++) if (i === 2 || u < W_[i + 1][0] || u > W_[i + 1][1]) b.s(X + u, Y + bot + 1 + i + (u >= r[0] && u <= r[1] ? 1 : 0), OL); });
      W_.forEach((r, i) => { for (let u = r[0]; u <= r[1]; u++) b.s(X + u, Y + bot + 1 + i, pal2.at(md(u + i, 3) === 0 ? 3 : 1, u, bot + 1 + i, true)); });
    }
  }
  if (cap) {
    const hcol = hx(cap);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (fm.g(x, y)) b.s(x, y, y - Y === 3 && x - X >= 9 ? dk(hcol) : hcol);
    return;
  }
  const G = !L.casual && gearOf(L.gear); if (G && G.gg) drawGoggles(P, 's', G.gg[1]);
  paintHair(b, X, Y, 1, hairGrid(style, 's', L.line), pal, hm);
  drawBand(P, L, 's');
}
function personSide(L, fit, P, extra) {
  const D = dims(L), b = new Buf(W, D.H), sk = SK(L.skin), skd = skinDk(sk);
  if (typeof P === 'function') P = P(D);
  const oy = (P.y || 0) + (P.c || 0), lean = P.lean || 0, cx = P.cx || 18;
  const hipY = D.hipY + oy, hip = [cx, hipY];
  const tl = P.tl || 0, tws = Math.max(9, Math.round(D.tw * 0.7)), shY = D.shY + oy + tl;   // tl: a leaning chest drops (v11.2)
  const sh = [cx + lean, shY + 0.5 + D.armW / 2];
  // legs: knee bends forward
  const legs = P.ft.map((t, i) => {
    let ax = cx + t[0], ay = D.ankleY - (t[1] || 0);
    const dx = ax - hip[0], dy = ay - hip[1], d = Math.hypot(dx, dy);
    if (d > D.legLen) { ax = hip[0] + dx / d * D.legLen; ay = hip[1] + dy / d * D.legLen; }
    ax = Math.round(ax); ay = Math.round(ay);
    const knee = P.kp && P.kp[i] ? [hip[0] + P.kp[i][0], hip[1] + P.kp[i][1]] : ik(hip, [ax, ay], D.thighLen, D.shinLen, 1, t[1] > 0 ? 1 : 0.4);
    return { hip: [hip[0] + (i ? 0 : -1), hip[1]], knee, ank: [ax, ay], s: 1, far: !i, toe: P.toe ? P.toe[i] : null };
  });
  // arms: elbow bends back
  const arms = P.ah.map((t, i) => {
    const A = [sh[0] + (i ? 0 : -1), sh[1]];
    let tx = A[0] + t[0] * D.armLen, ty = A[1] + t[1] * D.armLen;
    const dx = tx - A[0], dy = ty - A[1], d = Math.hypot(dx, dy);
    if (d > D.armLen) { tx = A[0] + dx / d * D.armLen; ty = A[1] + dy / d * D.armLen; }
    tx = clamp(tx, 3, W - 3); ty = clamp(ty, 3, D.H - 3);
    const e = P.ep ? [A[0] + P.ep[i][0], A[1] + P.ep[i][1]] : ik(A, [tx, ty], D.armLen / 2, D.armLen / 2, -1, 0.9);
    return { s: A, e, h: [tx, ty], side: 1, top: clamp(shY, 0, D.H - 1), far: !i };
  });
  let ball = null;
  if (P.ball && P.ball.at) ball = [clamp(Math.round(cx + P.ball.at[0]), 5, W - 5), clamp(Math.round(P.ball.at[1]), 5, D.H - 5)];   // v91 worked out by the stride
  else if (P.ball) { const h = arms[1].h, y0 = h[1] + 4, y1 = D.feetY - 3; ball = [clamp(Math.round(h[0] + (P.ball.dx || 2)), 5, W - 5), clamp(Math.round(y0 + (y1 - y0) * P.ball.drib), 5, D.H - 5)]; }
  const dim = { skin: skd, fit: Object.assign({}, fit, { c1: dk(fit.c1), sock: dk(fit.sock), shoes: dk(fit.shoes), stripe: dk(fit.stripe), sleeveC: fit.sleeveC ? dk(fit.sleeveC) : fit.sleeveC }) };
  const legSide = (l, far) => {
    const f = far ? dim.fit : fit, s_ = far ? dim.skin : sk, m = new Mask(b.w, b.h), pb = fit.pants && fit.pbag ? fit.pbag : 0, sr = pb ? 2.05 + pb * 0.8 : D.shinR;
    capsule(m, l.hip, l.knee, D.thighR + pb * 0.7); capsule(m, l.knee, l.ank, sr);   // v95 street clothes in profile: the wide leg, the cloth, a coat's length
    const top = l.ank[1] - D.sockLen + 1 - highSock(fit, D);
    if (fit.pants) { const pc = far ? dk(hx(fit.botC)) : hx(fit.botC); part(b, m, pc, 1, fit.ptex || fit.track ? (x, y) => fit.track && !far && m.g(x - 1, y) && !m.g(x - 2, y) ? 0xe9e6dc : botC(fit, pc, x, y) : null, 0); }   // v11.5 long trousers (the refs)
    else part(b, m, s_, 1, (x, y) => {
      const onShin = segT(x + 0.5, y + 0.5, l.knee[0], l.knee[1], l.ank[0], l.ank[1]).d <= sr + 0.01;
      if (onShin && y >= top) return y === top + 1 ? hx(f.stripe) : hx(f.sock);
      return legGear(f, l, !far, x, y, s_);
    }, 0);
    // shoe, toe forward; tipped up when the foot is in the air behind
    const ax = l.ank[0], ay = l.ank[1], up = hx(f.shoes), sole = far ? dk(hx(fit.sole)) : hx(fit.sole), sm = new Mask(b.w, b.h);
    const air = ay < D.ankleY - 1, back = ax < cx - 2;
    if (l.toe) shoeAt(sm, ax, ay, l.toe);
    else if (air && back) { rect(sm, ax - 2, ay, 4, 3); rect(sm, ax - 3, ay + 2, 3, 2); }
    else { rect(sm, ax - 2, ay + 1, 4, 2); rect(sm, ax - 2, ay + 3, 7, 2); }
    part(b, sm, up, 0, (x, y) => (!sm.g(x, y + 1) ? sole : up), 1);
  };
  const shortsSide = (l, far) => {
    if (fit.pants) return;
    const f = far ? dim.fit : fit, m = new Mask(b.w, b.h), dx = l.knee[0] - l.hip[0], dy = l.knee[1] - l.hip[1], d = Math.hypot(dx, dy) || 1;
    const len = D.shortsLen * Math.min(1, d / D.thighLen + 0.15);
    slab(m, [l.hip[0], l.hip[1] - 1], [l.hip[0] + dx / d * len, l.hip[1] + dy / d * len], D.tubeR * 0.95);
    const c1 = far ? dk(hx(fit.botC)) : hx(fit.botC), c2 = hx(fit.c2);
    part(b, m, c1, 0, (x, y) => (!m.g(x, y + 1) || !m.g(x, y + 2)) ? c2 : c1, 1);
    void f;
  };
  const armSide = (a, far) => drawArm(b, a, far ? dim.fit : fit, far ? dim.skin : sk, D, false);
  // far side first
  if (ball && P.ball.far) drawBall(b, ball[0], ball[1]);
  armSide(arms[0], true);
  legSide(legs[0], true); shortsSide(legs[0], true);
  // torso: a leaning slab from the hips to the shoulders
  const tm = new Mask(b.w, b.h), tTop = shY, tBot = hipY - 1, sbag = fit.bag || 0, tLow = tBot + (fit.pants && fit.top !== 'suit' ? 2 + Math.min(12, fit.long || 0) : fit.top === 'suit' ? 3 : 0);
  for (let y = tTop; y <= tLow; y++) {
    const k = (tBot - y) / Math.max(1, tBot - tTop), off = Math.round(lean * k);
    const w = tws + (y - tTop < 3 ? 0 : 1) + (y > tTop ? sbag * 2 : 0);
    rect(tm, cx + off - Math.floor(w / 2), y, w, 1);
  }
  const c1 = hx(fit.c1), c2 = hx(fit.c2);
  legSide(legs[1], false);
  // waistband
  const wm = new Mask(b.w, b.h); rect(wm, cx - Math.floor(tws / 2), hipY - 1, tws + 1, 3);
  part(b, wm, hx(fit.botC), 0, (x, y) => y === hipY - 1 ? c2 : hx(fit.botC), 1);
  shortsSide(legs[1], false);
  part(b, tm, c1, 1, (x, y) => {
    // armhole + side panel of the jersey
    const row = y - tTop, rx = x - (cx + Math.round(lean * (tBot - y) / Math.max(1, tBot - tTop)) - Math.floor(tws / 2));
    if (fit.top === 'tank' && row < 5 && rx > 1 && rx < tws - 2 && row > 0) return row === 1 || rx === 2 || rx === tws - 3 ? c2 : skd;
    if (fit.top === 'ref') return rx % 3 === 1 ? c2 : c1;   // v11.5 the stripes
    if (fit.top === 'suit') return rx > tws - 3 && row < 9 ? (row < 6 ? 0xf2f0f4 : c1) : c1;
    if (fit.hood && row < 3 && rx < 5) return c2;
    return fit.tex ? topC(fit, c1, x, y) : c1;
  }, 0);
  // neck + head
  const nm = new Mask(b.w, b.h), hdX = cx + lean - 6 + 1 + (P.hdx || 0), hdY = D.headTop + oy + tl + (P.hd || 0);
  rect(nm, hdX + 3, hdY + 11, 5, Math.max(1, shY - (hdY + 11) + 2));
  part(b, nm, fit.neck === 'turtle' ? mix(c1, WHITE, 0.16) : skd, 0, null, 0);
  if (!extra.cap) {
    if (L.hair === 'afro') { /* drawn with the head */ }
  }
  if (P.nod) {                       // v20b: the head alone tips forward on the neck (chin to chest), the back stays straight
    const hb = new Buf(b.w, b.h); drawHeadSide(hb, hdX, hdY, L, { cap: extra.cap });
    const px = hdX + 5.5, py = hdY + 12.5, an = P.nod * Math.PI / 180, ca = Math.cos(an), sa = Math.sin(an);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const dx = x + 0.5 - px, dy = y + 0.5 - py, sx = Math.floor(px + dx * ca + dy * sa), sy = Math.floor(py - dx * sa + dy * ca), c = hb.g(sx, sy);
      if (c !== -1) b.s(x, y, c);
    }
  } else if (P.look > 0) { if (!extra.cap) drawHairBack(b, hdX - 1, hdY, L, 1); drawHead(b, hdX - 1, hdY, L, { s: 1, face: P.f || 'focus', cap: extra.cap }); }   // v93 toward the camera
  else if (P.look < 0) { drawHeadBack(b, hdX - 1, hdY, L, { cap: extra.cap }); }
  else drawHeadSide(b, hdX, hdY, L, { cap: extra.cap });
  if (L.casual && L.casual.hat && !extra.cap && !P.nod) { const hc = hx(L.casual.hatC, 0xf2f0ea), bm = new Mask(b.w, b.h); rect(bm, hdX + 1, hdY - 2, 9, 3); rect(bm, hdX, hdY + 1, 11, 3); part(b, bm, hc, 1, (x, y) => (x & 1) ? mix(hc, SHADOW, 0.2) : hc, 1); }
  if (ball && !P.ball.far) drawBall(b, ball[0], ball[1]);
  armSide(arms[1], false);
  if (extra.item) extra.item(b, { arms: arms }, D);
  return b;
}

// ------------------------------------------------------------------ v39 jewelry (Shine: made to go with the casual redesign)
// slot: chain (short, round the neck) | necklace (longer, with a pendant or stones) | ears | ring. metal: gold, white
// (white gold), rose, black. ice: diamonds set in it. Pixel shapes are drawn at the sprite's own scale (s = 1 on the
// body, 2 on the portrait). A piece's `px` (when set) is a hand-drawn override from the jewelry lab.
const METALS = { gold: [0xe8c060, 0xb08a2e, 0xfff0b0], white: [0xd0d6e0, 0x8890a0, 0xffffff], rose: [0xeaa48c, 0xb46a58, 0xffd8c8], black: [0x2c2c34, 0x141418, 0x5a5a66] };
const ICE = [0xffffff, 0xbfe8ff];
// v39.3 coloured stones for the high-end pieces: [stone, its light]
const GEMS = { canary: [0xffd83a, 0xfff4a8], blue: [0x3f9bff, 0xbfe0ff], emerald: [0x17a352, 0x86eeb0], pink: [0xff6fb4, 0xffd0e6] };
const JEWELS = {
  j_cuban_gold: { slot: 'chain', metal: 'gold', thick: 1 },
  j_rope_white: { slot: 'chain', metal: 'white', rope: 1 },
  j_cuban_iced: { slot: 'chain', metal: 'gold', thick: 1, ice: 1 },
  j_franco_rose: { slot: 'chain', metal: 'rose' },
  j_crown: { slot: 'necklace', metal: 'gold', pend: 'crown' },
  j_ball_iced: { slot: 'necklace', metal: 'white', pend: 'ball', ice: 1 },
  j_tennis: { slot: 'necklace', metal: 'white', tennis: 1, ice: 1 },
  j_onyx_beads: { slot: 'necklace', metal: 'black', beads: 1 },
  j_studs: { slot: 'ears', metal: 'white', stud: 1, ice: 1 },
  j_hoops_gold: { slot: 'ears', metal: 'gold', hoop: 1 },
  j_onyx_studs: { slot: 'ears', metal: 'black', stud: 1 },
  j_huggies_iced: { slot: 'ears', metal: 'white', hoop: 1, ice: 1 },
  j_signet: { slot: 'ring', metal: 'gold' },
  j_pinky_iced: { slot: 'ring', metal: 'white', ice: 1 },
  j_band_black: { slot: 'ring', metal: 'black' },
  j_ring_iced: { slot: 'ring', metal: 'gold', ice: 1, big: 1 },
  // v39.3 (Shine: "add more jewelry, 1 million and 5-10 million+"): the high-end cases
  j_cuban_full: { slot: 'chain', metal: 'gold', thick: 1, ice: 1, full: 1 },
  j_franco_canary: { slot: 'chain', metal: 'gold', ice: 1, stone: 'canary' },
  j_riviera: { slot: 'necklace', metal: 'white', tennis: 1, ice: 1, stone: 'emerald' },
  j_medallion: { slot: 'necklace', metal: 'gold', pend: 'medal', ice: 1, full: 1, double: 1 },
  j_canary_studs: { slot: 'ears', metal: 'gold', stud: 1, ice: 1, stone: 'canary' },
  j_blue_studs: { slot: 'ears', metal: 'white', stud: 1, ice: 1, stone: 'blue', big: 1 },
  j_emerald_ring: { slot: 'ring', metal: 'white', ice: 1, big: 1, stone: 'emerald' },
  j_pink_ring: { slot: 'ring', metal: 'white', ice: 1, big: 1, stone: 'pink' }
};
// A = { cx, ny: neckline y, s: scale, ears: [[x, y], [x, y]] (each ear's lowest pixel), hand: [x, y] or null }
function drawJewels(b, L, A) {
  const J = L.jewel; if (!J) return;
  const s = A.s || 1, B = (x, y, c) => rect(col(b, c), x, y, s, s);
  const chainLine = (q, hw, depth, y0, thick) => {   // a U from one side of the neck to the other, one link per pixel
    const M = METALS[q.metal] || METALS.gold, IC = GEMS[q.stone] || ICE;
    for (let i = -hw; i <= hw; i++) {
      const t = i / hw, y = y0 + Math.round(depth * (1 - t * t)) * (A.dstep || s), x = A.cx + i * s, k = i + hw;
      let c = q.rope ? (k % 2 ? M[1] : M[2]) : (k % 2 ? M[1] : M[0]);
      if (q.beads) c = k % 2 ? M[0] : M[2];
      if (q.ice && k % 3 === 1) c = IC[k % 2];
      if (q.full) c = k % 2 ? IC[0] : M[0];   // a stone in every other link, so the gold still shows on a white tee
      if (q.tennis) c = Math.abs(i) >= hw - 1 ? M[1] : (i === 0 ? ICE[0] : q.stone ? (k % 2 ? IC[0] : ICE[0]) : (k % 2 ? ICE[1] : M[1]));
      B(x, y, c);
      if (thick && Math.abs(i) < hw) B(x, y + s, q.full ? (k % 2 ? M[1] : IC[1]) : q.ice && k % 3 === 2 ? IC[1] : M[1]);
    }
  };
  if (J.chain) { const q = JEWELS[J.chain]; chainLine(q, 3, 2, A.ny - s, q.thick); }
  if (J.necklace) {
    const q = JEWELS[J.necklace], M = METALS[q.metal] || METALS.gold, d = q.pend ? 4 : 3, y0 = A.ny - s;
    chainLine(q, 4, d, y0, 0);
    if (q.double) chainLine(q, 3, 2, y0, 0);   // a second, shorter strand
    const py = y0 + d * (A.dstep || s) + s, x = A.cx;   // the pendant hangs from the lowest link
    if (q.pend === 'crown') { const G = METALS.gold; B(x - s, py, G[0]); B(x + s, py, G[0]); B(x, py, G[2]); B(x - s, py + s, G[0]); B(x, py + s, 0xc4302b); B(x + s, py + s, G[0]); B(x - s, py + 2 * s, G[1]); B(x, py + 2 * s, G[1]); B(x + s, py + 2 * s, G[1]); }
    else if (q.pend === 'medal') {   // a round iced medallion, a gold disc in the middle with a big stone
      const G = METALS.gold, R = [[0, 1, 1, 1, 0], [1, 2, 2, 2, 1], [1, 2, 3, 2, 1], [1, 2, 2, 2, 1], [0, 1, 1, 1, 0]];
      R.forEach((row, j) => row.forEach((v, i) => { if (v) B(x + (i - 2) * s, py + j * s, v === 1 ? ((i + j) % 2 ? ICE[0] : G[1]) : v === 2 ? ((i + j) % 2 ? G[0] : G[2]) : 0x3f9bff); }));
    }
    else if (q.pend === 'ball') { B(x - s, py, 0xff7a1a); B(x, py, ICE[0]); B(x + s, py, 0xff7a1a); B(x - s, py + s, 0xd95a10); B(x, py + s, 0x5a2a10); B(x + s, py + s, ICE[1]); B(x, py - s, M[0]); }
  }
  if (J.ears && A.ears) {
    const q = JEWELS[J.ears], M = METALS[q.metal] || METALS.gold, IC = GEMS[q.stone] || ICE;
    A.ears.forEach((e, i) => {
      const [x, y] = e, out = i === 0 ? -1 : 1;
      if (q.stud) { if (q.metal === 'black') B(x - out * s, y, M[2]); else B(x, y, q.ice ? IC[0] : M[0]); if (q.big) B(x, y + s, IC[1]); }   // onyx sits on the lobe so the dark stone shows
      if (q.hoop) { B(x, y + s, q.ice ? ICE[0] : M[0]); B(x + out * s, y + 2 * s, M[1]); B(x, y + 3 * s, q.ice ? ICE[1] : M[0]); if (s > 1) B(x - out * s, y + 2 * s, M[0]); }
    });
  }
  if (J.ring && A.hand) {
    const q = JEWELS[J.ring], M = METALS[q.metal] || METALS.gold, IC = GEMS[q.stone] || ICE, [x, y] = A.hand;
    B(x, y, M[0]); B(x + s, y, q.ice ? ICE[0] : M[1]);
    if (q.big) { B(x, y - s, q.stone ? IC[0] : ICE[1]); B(x + s, y - s, q.stone ? IC[1] : M[2]); }
  }
}
// v40 designer sunglasses, in head units: a frame across the brow line, two dark lenses over the eyes
// v44 (Shine) a knit beanie pulled on high: a rounded crown and a folded rib cuff above the brows. s: 1 body, 2 portrait
function drawBeanie(b, X, Y, s, C) {
  const c = hx(C.hatC, 0xf2f0ea), m = new Mask(b.w, b.h), R = (u, v, w) => rect(m, X + u * s, Y + v * s, w * s, s);
  R(4, -5, 6); R(2, -4, 10); R(1, -3, 12); R(0, -2, 14); R(0, -1, 14); R(-1, 0, 16); R(-1, 1, 16); R(-1, 2, 16);
  olMask(b, m, 0);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (m.g(x, y)) {
    const u = Math.floor((x - X) / s), v = Math.floor((y - Y) / s), cuff = v >= 0;
    let k = cuff ? (md(u, 2) ? mix(c, SHADOW, 0.13) : c) : (md(u, 3) === 0 ? mix(c, SHADOW, 0.08) : c);
    if (v === 0) k = mix(k, SHADOW, 0.16);                      // the fold
    if (!cuff && u <= 0) k = mix(k, SHADOW, 0.18);              // the shade side
    if (!cuff && (v === -4 && u >= 7 && u <= 9 || v === -3 && u >= 9 && u <= 11)) k = mix(c, WHITE, 0.35);   // light on the crown
    b.s(x, y, k);
  }
}
// v44 a big fur shawl collar on an open coat: a thick roll of fur up round the neck and down both front edges, drawn over
// the sleeves so it reads as the biggest thing on him (front view)
function drawShawl(b, R, D, fit) {
  const tw = D.tw, y0 = D.shY + R.oyS, y1 = R.hipY - 2 + (fit.hem || 0) + (fit.long || 0), cx = Math.round(CX + R.ox - tw / 2) + Math.floor(tw / 2);
  const c1 = hx(fit.c1), sc = mix(c1, WHITE, 0.3), rO = fit.lining != null ? 3 : 0;
  const sm = new Mask(b.w, b.h), L0 = [], R0 = [];
  for (let y = y0 - 3; y <= y1; y++) {
    const w = y < y0 + 2 ? 5 : y < y0 + 7 ? 4 : 3, fz = nz(y, 0, 63) < 0.4 ? 1 : 0;   // fz: a tuft sticking out
    L0[y] = cx - 3 - (w - 1) - fz; R0[y] = cx + 2 + rO + (w - 1) + fz;
    for (let x = L0[y]; x <= cx - 3; x++) sm.s(x, y);
    for (let x = cx + 2 + rO; x <= R0[y]; x++) sm.s(x, y);
  }
  olMask(b, sm, 0);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (sm.g(x, y)) {
    const outer = x === L0[y] || x === R0[y];
    b.s(x, y, clothC('fur', outer ? mix(sc, SHADOW, 0.32) : sc, mix(sc, WHITE, 0.55), mix(c1, SHADOW, 0.25), x, y));
  }
}
function drawShades(b, X, Y, s, C) {
  const f = hx(C.frame, 0x141418), l = hx(C.lens, 0x1c1c28), P = (u, v, c, w, h) => rect(col(b, c), X + u * s, Y + v * s, (w || 1) * s, (h || 1) * s);
  P(1, 6, f, 12, 1); P(2, 7, l, 4, 1); P(8, 7, l, 4, 1);
  P(2, 7, mix(l, WHITE, 0.45)); P(8, 7, mix(l, WHITE, 0.45));
  if (C.ice) for (let u = 1; u < 13; u += 2) P(u, 6, ICE[(u >> 1) % 2]);
}
function jewelAnchors(L, R, D) {
  const X = R.head[0], Y = R.head[1], a = R.arms.filter(q => q.side > 0)[0] || R.arms[0];
  return { cx: X + 7, ny: D.shY + R.oyS, s: 1, ears: [[X - 1, Y + 8], [X + 14, Y + 8]], hand: a ? [Math.round(a.h[0]) - 1, Math.round(a.h[1])] : null };
}

// full figure. fit = { top, c1, c2, acc, num, botC, pants, sleeve, sleeveC, shoes, sole, shoeAcc, sock, stripe, tie }
function person(L, fit, P, extra) {
  extra = extra || {};
  const D = dims(L), b = new Buf(W, D.H);
  if (typeof P === 'function') P = P(D, !!extra.back);   // v13: a pose worked out from the body it is drawn on (the live handle)
  NEAR = P.near || 0;
  if (P.narrow) { D.tw -= P.narrow; D.sx -= P.narrow / 2; }
  const R = rig(D, P), sk = SK(L.skin);
  if (extra.back) return tiltBuf(personBack(L, fit, P, extra, D, b, R, sk), P.tilt, 1);
  if (!extra.cap && !P.look) drawHairBack(b, R.head[0], R.head[1], L, 1);
  const bdep = P.ball && P.ball.dep;   // v13: -1 = the ball is behind his back: hidden by the body from the front
  if (R.ball && bdep < 0) drawBall(b, R.ball[0], R.ball[1]);
  drawLegs(b, R, fit, sk, D, P.lo);
  drawShorts(b, R, fit, D);
  drawNeck(b, R, D, sk, fit);
  drawTorso(b, R, fit, sk, D, false, lookVar(L));
  R.arms.forEach(a => a.ly === 'b' && drawArm(b, a, fit, sk, D, true));
  if (fit.fhood && !extra.cap) drawFurHood(b, R.head[0], R.head[1], fit);   // v42
  if (P.look) turnHead(b, R.head[0], R.head[1], L, P.look, extra.cap);   // v93 looking over at the ball
  else drawHead(b, R.head[0], R.head[1], L, { s: 1, face: P.f, glasses: extra.glasses, cap: extra.cap });
  if (L.casual && L.casual.hat && !extra.cap) drawBeanie(b, R.head[0], R.head[1], 1, L.casual);   // v44
  if (L.casual && L.casual.shades && !extra.glasses) drawShades(b, R.head[0], R.head[1], 1, L.casual);   // v40
  const JA = L.jewel ? jewelAnchors(L, R, D) : null;
  if (JA) drawJewels(b, { jewel: Object.assign({}, L.jewel, { ring: null }) }, JA);   // v39 chains, necklaces, earrings
  R.arms.forEach(a => a.ly === 'm' && drawArm(b, a, fit, sk, D));
  if (fit.shawl && fit.top === 'coat' && fit.neck !== 'zip') drawShawl(b, R, D, fit);   // v44
  if (R.ball && !(bdep < 0)) drawBall(b, R.ball[0], R.ball[1]);
  R.arms.forEach(a => a.ly === 'f' && drawArm(b, a, fit, sk, D));
  if (JA && L.jewel.ring) drawJewels(b, { jewel: { ring: L.jewel.ring } }, JA);   // v39 the ring, on top of the hand
  if (P.sig) drawSign(b, R.arms[0], P.sig, sk);
  if (extra.item) extra.item(b, R, D);
  return tiltBuf(b, P.tilt, -1);
}
// v91 the lean of the whole body: columns step down toward the side he is leaning to (k toward his own right)
function tiltBuf(b, k, sgn) {
  if (!k) return b;
  const o = new Buf(b.w, b.h), c = b.w / 2;
  for (let x = 0; x < b.w; x++) { const d = Math.round((x + 0.5 - c) * k * sgn); for (let y = 0; y < b.h; y++) { const v = b.g(x, y - d); if (v !== -1) o.s(x, y, v); } }
  return o;
}

// ---------------------------------------------------------------- v12 draft night (Shine): the commissioner, you in a suit
// with your new team's hat, and the handshake. Front view only (an 8-bit cutscene). pose: idle | walk | read | speak |
// cough | laugh | shake | wave. side: which way an extended arm points ('l' or 'r', from the viewer).
const COMMISH_LOOK = { heightIn: 75, weightLb: 215, skin: 1, hair: 'buzz', hairColor: '#b8b4ac', headband: null, shoes: '#141018', beard: false };
function dposeP(pose, frame, side) {
  const out = side === 'l' ? 0 : 1, other = 1 - out, P = { f: null };
  if (pose === 'walk') return Object.assign({}, POSE.walk[((frame | 0) % POSE.walk.length + POSE.walk.length) % POSE.walk.length]);
  if (pose === 'idle' || !pose) return Object.assign({}, POSE.idle[((frame | 0) % 4 + 4) % 4]);
  const h = [HANG, HANG];
  if (pose === 'read' || pose === 'speak') { h[0] = [-0.22, 0.52, 'f']; h[1] = pose === 'speak' && (frame & 1) ? [0.35, 0.45, 'f'] : [-0.22, 0.52, 'f']; }
  if (pose === 'cough') { h[1] = [-0.36, -0.32, 'f']; h[0] = [-0.22, 0.52, 'f']; P.y = frame & 1; }
  if (pose === 'laugh') { h[1] = [-0.34, -0.3, 'f']; h[0] = [-0.22, 0.52, 'f']; P.f = 'open'; P.y = frame & 1; }
  if (pose === 'shake') { h[out] = [0.78, 0.42 + ((frame & 1) ? 0.08 : 0)]; }
  if (pose === 'wave') { h[out] = [0.45, -0.75 + ((frame & 1) ? 0.08 : 0)]; P.f = 'open'; }
  // v12.3 the post-draft interview: listening and talking, one set per personality, plus the reporter and crew
  if (pose === 'talk') { P.f = (frame & 1) ? 'open' : 'smile'; }
  if (pose === 'emo') { P.f = 'moved'; }
  if (pose === 'sniff') { h[out] = [-0.36, -0.36, 'f']; P.f = 'moved'; P.y = frame & 1; }
  if (pose === 'talk_emo') { P.f = (frame & 1) ? 'moved_open' : 'moved'; if (frame & 2) h[out] = [-0.3, 0.15, 'f']; }
  if (pose === 'cool') { P.f = 'flat'; }
  if (pose === 'talk_cool') { P.f = (frame & 1) ? 'flat_open' : 'flat'; if (frame & 2) h[out] = [0.42, 0.5]; }
  if (pose === 'proud') { P.f = 'smirk'; h[other] = [-0.3, 0.12, 'f']; }
  if (pose === 'talk_proud') { P.f = (frame & 1) ? 'smirk_open' : 'smirk'; h[other] = [-0.3, 0.12, 'f']; if (frame & 2) h[out] = [0.4, 0.3]; }
  if (pose === 'mic') { h[out] = [0.72, -0.05]; }
  if (pose === 'ask') { h[out] = [-0.3, -0.18, 'f']; P.f = (frame & 1) ? 'open' : 'smile'; }
  if (pose === 'hold') { h[out] = [-0.26, 0.2, 'f']; }
  if (pose === 'film') { h[0] = [-0.2, -0.2, 'f']; h[1] = [-0.2, -0.2, 'f']; }
  P.h = h; return P;
}
const REPORTER_LOOK = { heightIn: 68, weightLb: 140, skin: 2, hair: 'long', hairColor: '#3a2416', headband: null, shoes: '#141018', beard: false };
const CREW_LOOK = { heightIn: 73, weightLb: 195, skin: 3, hair: 'buzz', hairColor: '#1a1a1a', headband: null, shoes: '#141018', beard: false };
// kind: 'commish' | 'draftee' | 'reporter' (blazer, holds a flagged mic) | 'crew' | 'crewback' (seen from behind)
function draftFig(kind, look, kit, pose, frame, side) {
  const isC = kind === 'commish', isR = kind === 'reporter', isK = kind === 'crew' || kind === 'crewback';
  const base = isC ? COMMISH_LOOK : isR ? REPORTER_LOOK : isK ? CREW_LOOK : null;
  const L = normLook(base ? Object.assign({}, base, look || {}) : look), K = normKit(kit);
  const P = dposeP(pose, frame, side), staff = isC || isR || isK;
  return cached('dfig' + JSON.stringify([kind, L, staff ? 0 : [K.primary, K.secondary], pose, frame | 0, side, kit && kit.cap ? 1 : 0]), W, L.heightIn - HPX, () => {
    const dress = hx('#1a1a1e'), suit = isC ? '#23253a' : isR ? '#c22a3a' : isK ? '#15171f' : '#1d1c2b', pants = isR ? '#1d1c2b' : suit;
    const fit = { top: 'suit', c1: suit, c2: suit, acc: suit, botC: pants, pants: 1, sleeve: 'long', sleeveC: suit, shoes: '#141018', sole: dress,
      tie: isC ? '#ffd23f' : isR ? '#f4f1ff' : isK ? '#15171f' : K.primary, pocket: isC ? '#e8e4da' : isR ? '#f4f1ff' : isK ? '#2f7bff' : K.secondary };
    const holds = isC && (pose === 'read' || pose === 'speak' || pose === 'cough' || pose === 'laugh');
    return person(L, fit, P, { glasses: 0, back: kind === 'crewback', cap: isK ? '#15171f' : (!staff && kit && kit.cap ? K.primary : null), item: (b, R) => {
      if (holds) {   // the card with the pick on it
        const h = R.arms[0].h, x = Math.round(h[0]) - 1, y = Math.round(h[1]) - 6, m = new Mask(b.w, b.h);
        rect(m, x, y, 8, 7); part(b, m, 0xf6f4ee, 1, null, 0);
        rect(col(b, 0xb8b4c4), x + 1, y + 2, 5, 1); rect(col(b, 0xb8b4c4), x + 1, y + 4, 4, 1);
      }
      if (isR) {   // the microphone: foam head, a white flag with the league blue, a dark handle
        const h = R.arms[side === 'l' ? 0 : 1].h, x = Math.round(h[0]), y = Math.round(h[1]);
        rect(col(b, 0x15171f), x, y - 3, 2, 5);
        rect(col(b, 0xf4f7ff), x - 1, y - 6, 4, 3); rect(col(b, 0x0b46d8), x - 1, y - 6, 4, 1); rect(col(b, 0x0b46d8), x, y - 5, 2, 1);
        rect(col(b, 0x2c2f3a), x - 1, y - 9, 4, 3); rect(col(b, 0x4a4f60), x, y - 9, 1, 1);
      }
      if (!staff && kit && kit.cap) {   // the team logo on the hat: a little badge in the secondary colour
        const hx0 = Math.round(R.head[0]) + 6, hy0 = Math.round(R.head[1]) + 1;
        rect(col(b, hx(K.secondary)), hx0, hy0, 2, 2);
      }
    } });
  });
}

// ---------------------------------------------------------------- v21 Dynamite: the four studio analysts
// Front view, seated behind the desk (the studio hides everything below the hands). Every pose is drawn on the same
// 64 px wide canvas with 14 px of headroom, so the studio can swap frames without the figure moving.
// o = { mood: smile | open | flat | mad | smirk | laugh | shock, g: gesture, f: gesture frame (0/1), talk: mouth open,
//       side: 'l' | 'r' (which way a pointing arm goes, from the viewer), cone: the orange cone of a lost bet, shades: sunglasses (v23g) }
const ANALYSTS = {
  deac: { look: { heightIn: 73, weightLb: 205, skin: 4, hair: 'buzz', hairColor: '#b8b4ac', beard: true }, suit: '#7a1626', tie: '#ffd23f', pocket: '#ffd23f' },
  tripp: { look: { heightIn: 69, weightLb: 160, skin: 0, hair: 'flat', hairColor: '#d9a441', beard: false }, suit: '#2fa596', tie: '#f2f0f4', pocket: '#ff6fae', bow: '#ff6fae', stache: '#8a5a2b' },
  tone: { look: { heightIn: 86, weightLb: 300, skin: 5, hair: 'afro', hairColor: '#1a1a1a', beard: true }, suit: '#5b2a9e', tie: '#e8e4da', pocket: '#ffd23f' },
  duke: { look: { heightIn: 77, weightLb: 285, skin: 3, uncle: 1, hairColor: '#3b2416' }, suit: '#c58a1c', tie: '#3d2a7a', pocket: '#f4f1ff', stache: '#3b2416', wide: 1 }
};
const A_W = 64, A_TOP = 14, A_FACE = { smile: 'smile', open: 'fond', flat: 'flat', mad: 'mad', smirk: 'smirk', laugh: 'laugh', shock: 'shock', frown: 'frown', sleep: 'sleep' };
function analystP(g, f, side, mood, talk) {
  return (D) => {
    const out = side === 'l' ? 0 : 1, S2 = [-1, 1], restY = D.hipY - 6;
    const rest = (i, dx) => ({ p: [CX + S2[i] * (D.tw / 2 - 1 + (dx || 0)), restY], l: 'f' });
    const sh = i => [CX + S2[i] * D.sx, D.shY + 0.5 + D.armW / 2];
    const at = (i, dx, dy, l) => ({ p: [sh(i)[0] + S2[i] * dx * D.armLen, sh(i)[1] + dy * D.armLen], l: l || 'm' });
    const h = [rest(0), rest(1)], P = { h };
    if (g === 'point') h[out] = at(out, 0.86, -0.04 + f * 0.07);
    else if (g === 'count') h[out] = at(out, 0.22, -0.5 + f * 0.1, 'f');
    else if (g === 'chop') h[out] = at(out, 0.12, f ? 0.42 : -0.06, 'f');
    else if (g === 'wide') { h[0] = at(0, 0.9, 0.12 - f * 0.08); h[1] = at(1, 0.9, 0.12 - f * 0.08); }
    else if (g === 'shrug') { h[0] = at(0, 0.62, 0.02); h[1] = at(1, 0.62, 0.02); P.y = f ? 0 : -1; }
    else if (g === 'up') { h[0] = at(0, 0.4, -0.9 + f * 0.08); h[1] = at(1, 0.4, -0.9 + f * 0.08); }
    else if (g === 'lean') { h[0] = rest(0, 4); h[1] = rest(1, 4); P.y = 1; P.hd = 1; }
    else if (g === 'palm') h[out] = at(out, 0.3, -0.22 + f * 0.05, 'f');
    else if (g === 'face') { h[out] = { p: [CX + S2[out] * 2, D.headTop + 7], l: 'f' }; P.hd = 1; }
    else if (g === 'slam') { if (!f) { h[0] = at(0, 0.25, -0.12, 'f'); h[1] = at(1, 0.25, -0.12, 'f'); } else P.y = 1; }
    else if (g === 'read') { h[0] = { p: [CX - 4, restY - 5], l: 'f' }; h[1] = { p: [CX + 4, restY - 5], l: 'f' }; }
    else if (g === 'tie') h[out] = { p: [CX + S2[out], D.shY + 4], l: 'f' };
    else if (g === 'wave') h[out] = at(out, 0.45, -0.8 + f * 0.08);
    else if (g === 'chill') { h[0] = { p: [CX - 9, D.headTop + 3], l: 'b' }; h[1] = { p: [CX + 9, D.headTop + 3], l: 'b' }; P.y = 1; }   // v23g leaned back, hands behind his head
    const m = A_FACE[mood] || 'smile';   // talk = the mouth is open on this frame (the studio flaps it while he speaks)
    if (m === 'laugh') { P.f = talk ? 'laugh' : 'smile'; P.y = (P.y || 0) + (talk ? 1 : 0); }
    else if (m === 'shock') P.f = talk ? 'fond_open' : 'shock';
    else P.f = talk ? m + '_open' : m;
    if (m === 'sleep') { P.hd = 1; P.y = (P.y || 0) + 1; }   // v27 his chin drops to his chest
    return P;
  };
}
function analystDims(id) {
  const A = ANALYSTS[id] || ANALYSTS.deac, L = normLook(A.look);
  const w0 = W, c0 = CX, t0 = TOP; W = A_W; CX = A_W / 2; TOP = A_TOP;
  try { const D = dims(L); return { w: A_W, h: D.H, hipUp: D.H - D.hipY, headUp: D.H - D.headTop, shoulderUp: D.H - D.shY, cx: A_W / 2 }; }
  finally { W = w0; CX = c0; TOP = t0; }
}
function analyst(id, o) {
  o = o || {};
  const A = ANALYSTS[id] || ANALYSTS.deac, L = normLook(A.look), g = o.g || 'rest', f = (o.f | 0) & 1, side = o.side === 'l' ? 'l' : 'r', mood = o.mood || 'smile';
  const J = o.jersey && o.jersey.c1 ? o.jersey : null;   // v27 an old jersey pulled on over the suit: { c1, c2, num }
  return cached('analyst' + JSON.stringify([id, g, f, side, mood, o.talk ? 1 : 0, o.cone ? 1 : 0, o.shades ? 1 : 0, J ? [J.c1, J.c2, J.num] : 0]), A_W, L.heightIn - HPX + A_TOP, () => {
    const w0 = W, c0 = CX, t0 = TOP; W = A_W; CX = A_W / 2; TOP = A_TOP;
    try {
      const fit = { top: 'suit', c1: A.suit, c2: A.suit, acc: A.suit, botC: A.suit, pants: 1, sleeve: 'long', sleeveC: A.suit, shoes: '#141018', sole: hx('#1a1a1e'), tie: A.tie, pocket: A.pocket, belly: A.wide ? 1 : 0 };
      if (J) { fit.top = 'tank'; fit.over = 1; fit.c1 = J.c1; fit.c2 = J.c2 || '#ffffff'; fit.num = J.num; fit.belly = 1; }
      return person(L, fit, analystP(g, f, side, mood, !!o.talk), { item: (b, R, D) => {
        const X = Math.round(R.head[0]), Y = Math.round(R.head[1]), cx = CX + (R.ox || 0), y0 = D.shY + (R.oyS || 0);
        if (A.stache && !L.beard) { const mc = hx(A.stache); if (id === 'duke') { rect(col(b, mc), X + 4, Y + 9, 6, 1); rect(col(b, dk(mc)), X + 3, Y + 10, 1, 1); rect(col(b, dk(mc)), X + 10, Y + 10, 1, 1); } else rect(col(b, mc), X + 5, Y + 9, 4, 1); }
        if (A.bow) {   // a bow tie: two wings and a knot
          const bc = hx(A.bow); rect(col(b, bc), cx - 4, y0, 3, 3); rect(col(b, bc), cx + 1, y0, 3, 3); rect(col(b, dk(bc)), cx - 1, y0 + 1, 2, 1); rect(col(b, dk(bc)), cx - 4, y0 + 2, 1, 1); rect(col(b, dk(bc)), cx + 3, y0 + 2, 1, 1);
        }
        if (g === 'read') {   // the sheet he reads the results from
          const px = cx - 4, py = D.hipY - 17, m = new Mask(b.w, b.h); rect(m, px, py, 9, 10); part(b, m, 0xf6f4ee, 1, null, 0);
          for (let i = 0; i < 4; i++) rect(col(b, 0xb8b4c4), px + 1, py + 2 + i * 2, i % 2 ? 5 : 7, 1);
        }
        if (J) {   // v27 the jersey is two sizes too small now: it rides up over the belly, and the cloth is pulled into lines
          const j1 = hx(J.c1), j2 = hx(J.c2 || '#ffffff'), y1 = R.hipY - 2, y0 = D.shY + (R.oyS || 0), shirt = 0xf2f0f4, sk = SK(L.skin);
          for (let y = y0 + 7; y <= y1; y++) for (let x = 0; x < b.w; x++) {
            const c0 = b.g(x, y); if (c0 !== j1 && c0 !== j2 && c0 !== dk(j1)) continue;
            if (y >= y1 - 3) b.s(x, y, y === y1 - 3 ? dk(j1) : (y === y1 - 1 && (x + y) % 5 === 0 ? SK(L.skin) : shirt));   // the dress shirt where the jersey won't reach, and a peek of belly
            else if (y >= y0 + 11 && (y - y0) % 3 === 0 && c0 === j1) b.s(x, y, mix(j1, 0x000000, 0.18));            // stretched
          }
          for (let y = y0 + 6; y < y1 - 3; y++) {   // and it can't reach round him any more: the suit shows down both sides
            let lo = -1, hi = -1;
            for (let x = 0; x < b.w; x++) { const c0 = b.g(x, y); if (c0 === j1 || c0 === j2 || c0 === dk(j1) || c0 === mix(j1, 0x000000, 0.18)) { if (lo < 0) lo = x; hi = x; } }
            if (lo >= 0 && hi - lo > 8) { b.s(lo, y, hx(A.suit)); b.s(hi, y, dk(hx(A.suit))); if (y > y0 + 9) { b.s(lo + 1, y, hx(A.suit)); b.s(hi - 1, y, dk(hx(A.suit))); } }
          }
          void sk;
        }
        if (o.shades) {   // v23g sunglasses, indoors, at night: the look of the only man at the desk who got it right
          const sc = 0x101016, gl = 0x5c6680;
          rect(col(b, sc), X + 1, Y + 5, 12, 1); rect(col(b, sc), X + 2, Y + 6, 4, 2); rect(col(b, sc), X + 8, Y + 6, 4, 2);
          rect(col(b, gl), X + 2, Y + 6, 1, 1); rect(col(b, gl), X + 8, Y + 6, 1, 1);
        }
        if (o.cone) {   // the traffic cone of a lost bet, worn for a whole show
          const base = Y - (L.hair === 'flat' ? 3 : L.hair === 'afro' ? 1 : 0), m = new Mask(b.w, b.h), cxh = X + 7;
          for (let r = 0; r < 11; r++) { const hw = 1 + Math.floor(r * 0.5); rect(m, cxh - hw, base - 11 + r, hw * 2, 1); }
          rect(m, cxh - 7, base, 14, 2);
          part(b, m, 0xff7a1a, 1, null, 0);
          for (let r = 0; r < 11; r++) { const hw = 1 + Math.floor(r * 0.5); rect(col(b, 0xd9560c), cxh - hw, base - 11 + r, 1, 1); if (r >= 4 && r <= 6) rect(col(b, 0xf6f4ee), cxh - hw, base - 11 + r, hw * 2, 1); }
          rect(col(b, 0xd9560c), cxh - 7, base + 1, 14, 1);
        }
      } });
    } finally { W = w0; CX = c0; TOP = t0; }
  });
}

// ---------------------------------------------------------------- v31 (Shine): the shoe companies' people, for the door-knock reveal
// rep(id, o): 'chip' (SWISH: swept-up blond hair, loud sunglasses, an open Hawaiian shirt, shorts, arms spread against the
// door frame), 'kessler' (THE VEST: navy suit, silver tie, hands folded), 'guard' / 'guard2' (his two bodyguards: black
// suits, shades, an earpiece), 'ray' (BOXI'S: a man in his fifties in a light-blue checked flannel and jeans, hands in his
// pockets). o = { g: pose, f: frame 0/1, mood, talk }. Drawn like the DYNAMITE hosts (64 px wide), front view only.
const REPS = {
  chip: { look: { heightIn: 74, weightLb: 182, skin: 0, hair: 'buzz', hairColor: '#f3d36b', beard: false, shoes: '#7b3fe4' },
    fit: { top: 'tee', c1: '#6a2bb8', c2: '#cdbb8e', acc: '#e2d3ad', botC: '#efe3c4', sleeve: 'short', sleeveC: '#6a2bb8', shoes: '#7b3fe4', sole: '#ffd23f', sock: '#ffffff', stripe: '#ffd23f', hem: 1 },
    g: 'spread', mood: 'smirk', hawaii: ['#6a2bb8', '#ffd23f', '#ff7ac8', '#2ec4b6'], quiff: 1, shades: 'gold', chain: 1, shorts: 1 },
  kessler: { look: { heightIn: 75, weightLb: 196, skin: 1, hair: 'buzz', hairColor: '#c9ccd6', beard: false },
    suit: '#17223f', tie: '#c3cad8', pocket: '#f4f1ff', g: 'clasp', mood: 'flat' },
  guard: { look: { heightIn: 80, weightLb: 280, skin: 4, hair: 'bald', hairColor: '#1a1a1a', beard: false },
    suit: '#101018', tie: '#101018', g: 'clasp', mood: 'flat', shades: 'black', ear: 1 },
  guard2: { look: { heightIn: 79, weightLb: 265, skin: 1, hair: 'buzz', hairColor: '#2a2a2a', beard: true },
    suit: '#101018', tie: '#101018', g: 'clasp', mood: 'flat', shades: 'black', ear: 1 },
  ray: { look: { heightIn: 71, weightLb: 204, skin: 1, hair: 'buzz', hairColor: '#aaa59b', beard: false, shoes: '#6b4a2e' },
    fit: { top: 'tee', c1: '#8ec5ff', c2: '#8ec5ff', acc: '#8ec5ff', botC: '#3d5f95', pants: 1, sleeve: 'long', sleeveC: '#8ec5ff', shoes: '#6b4a2e', sole: '#3a2418', hem: 1 },
    g: 'pockets', mood: 'open', plaid: ['#8ec5ff', '#f2f7ff', '#5f93d6'], stache: '#8e897f', jeans: '#3d5f95' },
  // v35 (Shine): the city. The bank teller (bank-green suit, gold tie, a gold name pin, neat side part and a moustache) and
  // the agency's receptionist (charcoal suit, white blouse, hair pulled up in a bun, small gold earrings).
  teller: { look: { heightIn: 70, weightLb: 175, skin: 1, hair: 'flat', hairColor: '#4a3020', beard: false },
    suit: '#163a2c', tie: '#ffd23f', pocket: '#ffd23f', g: 'clasp', mood: 'smile', stache: '#4a3020', pin: 1 },
  recep: { look: { heightIn: 67, weightLb: 135, skin: 2, hair: 'buzz', hairColor: '#2a1a12', beard: false },
    suit: '#23262f', tie: '#f4f1ff', pocket: '#23262f', g: 'clasp', mood: 'smile', bun: '#2a1a12', earrings: 1 },
  // v36 (Shine): the city's stores. The sneaker-store kid (black tee, orange cap and lanyard), the jeweller (black suit,
  // pearls), the designer-store stylist (black turtleneck, bleached flat-top, shades indoors) and the realtor (red blazer).
  sneak: { look: { heightIn: 72, weightLb: 172, skin: 3, hair: 'braids', hairColor: '#1a1a1a', beard: false, shoes: '#ff7a1a' },
    fit: { top: 'tee', c1: '#17181c', c2: '#ff7a1a', acc: '#ff7a1a', botC: '#2a2c34', pants: 1, sleeve: 'short', sleeveC: '#17181c', shoes: '#ff7a1a', sole: '#f4f1ff', hem: 1 },
    g: 'clasp', mood: 'smile', cap: '#ff7a1a', lanyard: '#ff7a1a' },
  jewel: { look: { heightIn: 68, weightLb: 130, skin: 0, hair: 'long', hairColor: '#d8b46a', beard: false },
    suit: '#101016', tie: '#f4f1ff', pocket: '#e8c3a0', g: 'clasp', mood: 'smile', earrings: 1, pearls: 1 },
  stylist: { look: { heightIn: 74, weightLb: 168, skin: 5, hair: 'buzz', hairColor: '#ece6d6', beard: false, shoes: '#121214' },
    fit: { top: 'tee', c1: '#121214', c2: '#121214', acc: '#121214', botC: '#1c1c22', pants: 1, sleeve: 'long', sleeveC: '#121214', shoes: '#121214', sole: '#f4f1ff', hem: 1 },
    g: 'clasp', mood: 'smirk', shades: 'black', turtle: '#121214', chain2: 1 },
  realtor: { look: { heightIn: 69, weightLb: 150, skin: 2, hair: 'puffs', hairColor: '#3a2418', beard: false },
    suit: '#9a2230', tie: '#f4f1ff', pocket: '#f4f1ff', g: 'clasp', mood: 'smile', earrings: 1, pin: 1 }
};
function repP(g, f, mood, talk) {
  return (D) => {
    const S2 = [-1, 1], restY = D.hipY - 6;
    const sh = i => [CX + S2[i] * D.sx, D.shY + 0.5 + D.armW / 2];
    const at = (i, dx, dy, l) => ({ p: [sh(i)[0] + S2[i] * dx * D.armLen, sh(i)[1] + dy * D.armLen], l: l || 'm' });
    const h = [{ p: [CX - (D.tw / 2 - 1), restY], l: 'f' }, { p: [CX + (D.tw / 2 - 1), restY], l: 'f' }], P = { h };
    if (g === 'spread') { h[0] = at(0, 0.92, -0.18 - f * 0.06); h[1] = at(1, 0.92, -0.18 - f * 0.06); P.y = f ? -1 : 0; }   // arms out on the door frame: "yeah. it's me."
    else if (g === 'point') { h[0] = at(0, 0.92, -0.18); h[1] = at(1, 0.8, -0.05 + f * 0.05, 'f'); }
    else if (g === 'clasp') { h[0] = { p: [CX - 2, D.hipY - 1], l: 'f' }; h[1] = { p: [CX + 2, D.hipY - 1], l: 'f' }; }
    else if (g === 'gesture') { h[0] = { p: [CX - 2, D.hipY - 1], l: 'f' }; h[1] = at(1, 0.42, 0.28 - f * 0.08, 'f'); }
    else if (g === 'pockets') { h[0] = { p: [CX - (D.tw / 2 - 2), D.hipY + 2], l: 'f' }; h[1] = { p: [CX + (D.tw / 2 - 2), D.hipY + 2], l: 'f' }; P.y = f ? 1 : 0; }
    else if (g === 'wave') { h[0] = { p: [CX - (D.tw / 2 - 2), D.hipY + 2], l: 'f' }; h[1] = at(1, 0.45, -0.8 + f * 0.08); }
    const m = A_FACE[mood] || 'smile';
    if (m === 'laugh') P.f = talk ? 'laugh' : 'smile';
    else P.f = talk ? m + '_open' : m;
    return P;
  };
}
function rep(id, o) {
  o = o || {};
  const A = REPS[id] || REPS.chip, L = normLook(A.look), g = o.g || A.g, f = (o.f | 0) & 1, mood = o.mood || A.mood;
  return cached('rep' + JSON.stringify([id, g, f, mood, o.talk ? 1 : 0]), A_W, L.heightIn - HPX + A_TOP, () => {
    const w0 = W, c0 = CX, t0 = TOP; W = A_W; CX = A_W / 2; TOP = A_TOP;
    try {
      const fit = A.fit ? Object.assign({}, A.fit) : { top: 'suit', c1: A.suit, c2: A.suit, acc: A.suit, botC: A.suit, pants: 1, sleeve: 'long', sleeveC: A.suit, shoes: '#141018', sole: hx('#1a1a1e'), tie: A.tie, pocket: A.pocket };
      return person(L, fit, repP(g, f, mood, !!o.talk), { cap: A.cap || null, item: (b, R, D) => {
        const X = Math.round(R.head[0]), Y = Math.round(R.head[1]), cx = CX + (R.ox || 0), y0 = D.shY + (R.oyS || 0), y1 = R.hipY - 2 + (fit.hem || 0), sk = SK(L.skin);
        const c1 = fit.c1 ? hx(fit.c1) : -2;
        if (A.hawaii) {   // the print: big flowers over the whole shirt (sleeves too), then the shirt hangs open down the middle
          const [base, gold, pink, teal] = A.hawaii.map(c => hx(c));
          for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
            if (b.g(x, y) !== c1) continue;
            const u = (x + 64) % 7, v = (y + (Math.floor((x + 64) / 7) % 2) * 3) % 7;
            let c = base;
            if (u === 3 && v === 3) c = gold; else if ((u === 3 && (v === 2 || v === 4)) || (v === 3 && (u === 2 || u === 4))) c = pink;
            else if (u === 5 && v === 6) c = teal; else if (u === 0 && v === 1) c = mix(base, 0xffffff, 0.25);
            b.s(x, y, c);
          }
          for (let y = y0; y <= y1; y++) {   // the open front: bare chest, a widening gap, the collar flopped back
            const half = y < y0 + 3 ? 2 : y < y0 + 8 ? 1 : 1, xl = cx - half - (y >= y0 + 9 ? 0 : 0);
            for (let x = xl; x < cx + half; x++) if (b.g(x, y) !== -1) b.s(x, y, y > y1 - 2 ? skinDk(sk) : sk);
          }
          for (let r = 0; r < 4; r++) { b.s(cx - 3 - (r > 1 ? 1 : 0), y0 + r, 0xf4f1ff); b.s(cx + 2 + (r > 1 ? 1 : 0), y0 + r, 0xf4f1ff); }
          if (A.chain) { [[-2, 2], [-1, 3], [0, 3], [1, 2]].forEach(([dx, dy]) => b.s(cx + dx, y0 + dy, 0xffd23f)); b.s(cx - 1, y0 + 4, 0xffe98a); }
        }
        if (A.plaid) {   // flannel: light blue and white checks, a darker stripe through every other row and column
          const [lb, wh, ln] = A.plaid.map(c => hx(c));
          for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
            if (b.g(x, y) !== c1) continue;
            const a = Math.floor((x + 64) / 2) % 2, bb = Math.floor(y / 2) % 2;
            b.s(x, y, (x + 64) % 6 === 0 || y % 6 === 0 ? ln : a ^ bb ? lb : wh);
          }
          for (let y = y0 + 2; y < y1; y += 2) b.s(cx, y, 0xf4f1ff);           // the buttons
          b.s(cx - 2, y0, 0xf2f7ff); b.s(cx + 1, y0, 0xf2f7ff); b.s(cx - 1, y0 + 1, skinDk(sk)); b.s(cx, y0 + 1, skinDk(sk));   // the open collar
        }
        if (g === 'pockets' && A.jeans) {   // hands in his jean pockets: the pocket covers the hand, a seam over it
          const jc = hx(A.jeans);
          R.arms.forEach(a => {
            const hx_ = Math.round(a.h[0]), hy = Math.round(a.h[1]);
            for (let yy = hy - 1; yy <= hy + 3; yy++) for (let xx = hx_ - 2; xx <= hx_ + 2; xx++) { const c0 = b.g(xx, yy); if (c0 === sk || c0 === skinDk(sk) || c0 === OL) b.s(xx, yy, yy === hy - 1 ? dk(jc) : jc); }
            b.s(hx_ - 2, hy - 1, OL); b.s(hx_ + 2, hy - 1, OL);
          });
        }
        if (A.quiff) {   // swept up and back: a big blond wave over the forehead
          const hc = hx(A.look.hairColor), hl = mix(hc, 0xffffff, 0.45), hd = dk(hc);
          const rows = [[3, 11], [1, 13], [0, 14], [-1, 15], [0, 15], [2, 14]];
          rows.forEach(([a0, a1], i) => { const yy = Y - 5 + i; for (let u = a0; u < a1; u++) b.s(X + u, yy, i === 0 || u === a0 ? OL : u > a1 - 3 ? hd : (u + i) % 4 === 0 ? hl : hc); b.s(X + a1, yy, OL); });
          for (let u = 1; u < 14; u++) b.s(X + u, Y + 1, (u % 3) ? hc : hd);
        }
        if (A.stache) { const mc = hx(A.stache); rect(col(b, mc), X + 4, Y + 9, 6, 1); b.s(X + 4, Y + 10, dk(mc)); b.s(X + 9, Y + 10, dk(mc)); }
        if (A.shades === 'gold') {   // obnoxious: wide gold rims, purple lenses with a white glint, sticking out past his head
          const rim = 0xffd23f, ln = 0x7b3fe4;
          rect(col(b, rim), X - 1, Y + 5, 16, 1);
          [[0, 6], [8, 6]].forEach(([u]) => { rect(col(b, rim), X + u, Y + 5, 6, 4); rect(col(b, ln), X + u + 1, Y + 6, 4, 2); b.s(X + u + 1, Y + 6, 0xffffff); b.s(X + u + 4, Y + 7, 0xff7ac8); });
          b.s(X + 6, Y + 6, rim); b.s(X + 7, Y + 6, rim);
        } else if (A.shades) {
          const sc = 0x101016, gl = 0x5c6680;
          rect(col(b, sc), X + 1, Y + 5, 12, 1); rect(col(b, sc), X + 2, Y + 6, 4, 2); rect(col(b, sc), X + 8, Y + 6, 4, 2);
          b.s(X + 2, Y + 6, gl); b.s(X + 8, Y + 6, gl);
        }
        if (A.bun) {   // hair pulled up: a round bun on top of the head, a band where it is tied
          const hc = hx(A.bun), hl = mix(hc, 0xffffff, 0.22), cxb = X + 7;
          const rows = [[-2, 2], [-3, 3], [-3, 3], [-3, 3], [-2, 2]];
          rows.forEach(([a0, a1], i) => { const yy = Y - 5 + i; for (let u = a0 - 1; u <= a1; u++) { const edge = u === a0 - 1 || u === a1 || i === 0; if (b.g(cxb + u, yy) === -1 || i >= 3) b.s(cxb + u, yy, edge ? OL : (u + i) % 3 === 0 ? hl : hc); } });
          rect(col(b, 0x8a2a3a), cxb - 2, Y, 4, 1);
        }
        if (A.earrings) { b.s(X - 1, Y + 9, 0xffd23f); b.s(X + 14, Y + 9, 0xffd23f); }
        if (A.turtle) { const tc = hx(A.turtle); rect(col(b, tc), cx - 3, y0 - 2, 6, 3); rect(col(b, mix(tc, 0xffffff, 0.18)), cx - 3, y0 - 2, 6, 1); }   // v36 the turtleneck
        if (A.pearls) [[-3, 0], [-2, 1], [-1, 2], [0, 2], [1, 1], [2, 0]].forEach(([dx, dy]) => b.s(cx + dx, y0 + dy, dy === 2 ? 0xffffff : 0xf2ece0));   // v36 a string of pearls
        if (A.chain2) { [[-2, 1], [-1, 2], [0, 2], [1, 1]].forEach(([dx, dy]) => b.s(cx + dx, y0 + dy + 1, 0xe8e8ee)); }   // v36 a thin silver chain
        if (A.lanyard) {   // v36 a lanyard and a staff badge
          const lc = hx(A.lanyard);
          for (let k = 0; k < 6; k++) { b.s(cx - 3 + Math.floor(k / 2), y0 + k, lc); b.s(cx + 2 - Math.floor(k / 2), y0 + k, lc); }
          rect(col(b, 0xf4f1ff), cx - 2, y0 + 6, 4, 3); b.s(cx - 1, y0 + 7, lc); b.s(cx, y0 + 7, lc);
        }
        if (A.pin) { b.s(cx + 4, y0 + 4, 0xffd23f); b.s(cx + 5, y0 + 4, 0xffd23f); b.s(cx + 4, y0 + 5, 0xb8901a); b.s(cx + 5, y0 + 5, 0xb8901a); }
        if (A.ear) { b.s(X + 14, Y + 7, 0x2a2a34); b.s(X + 15, Y + 8, 0xc9ccd6); for (let yy = Y + 9; yy < Y + 13; yy++) b.s(X + 15, yy, 0xc9ccd6); }   // the earpiece and its curly wire
      } });
    } finally { W = w0; CX = c0; TOP = t0; }
  });
}

// ---------------------------------------------------------------- cache, normalisers & public API
const cache = new Map();
function placeholder(w, h) {
  const b = new Buf(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b.s(x, y, ((x >> 2) + (y >> 2)) % 2 ? 0xff00ff : 0x200020);
  return toCanvas(b);
}
function cached(key, w, h, fn) {
  if (cache.has(key)) return cache.get(key);
  let c = null;
  try { const r = fn(); c = r instanceof Buf ? toCanvas(r) : r; } catch (e) { if (typeof console !== 'undefined') console.warn('HR.Sprites', key, e); }
  if (!c) { try { c = placeholder(w, h); } catch (e) { c = null; } }
  if (cache.size > 6000) cache.clear();
  cache.set(key, c); return c;
}
const hex6 = (v) => '#' + v.toString(16).padStart(6, '0');
function normLook(l) {
  l = (l && typeof l === 'object') ? l : {};
  const o = {
    skin: clamp(l.skin | 0, 0, 5), hair: HAIRS.indexOf(l.hair) >= 0 ? l.hair : 'buzz', hairColor: hex6(hx(l.hairColor, 0x1a1a1a)),
    headband: l.headband ? hex6(hx(l.headband, 0xffffff)) : null, shoes: hex6(hx(l.shoes, 0xffffff)),
    heightIn: heightIn(l), weightLb: weightLb(l), wingspanIn: wingspanIn(l), beard: !!l.beard
  };
  // v115: the rest of a face, only what is set (see looks.js, which deals it out and ages it)
  if (l.hair === 'balding') o.hair = 'balding';
  const fh = BEARDS.indexOf(l.fh) > 0 ? l.fh : l.fh == null && l.beard ? 'full' : null; if (fh) o.fh = fh; o.beard = !!fh && fh !== 'stubble';
  if (HEADS[l.head | 0] && (l.head | 0)) o.head = l.head | 0;
  if (l.hc0) o.hc0 = hex6(hx(l.hc0, 0x1a1a1a));   // his own colour under a dye: the beard and the brows keep it
  if (l.nose) o.nose = clamp(l.nose | 0, 0, 3); if (l.age > 0) o.age = clamp(l.age | 0, 0, 4); if (l.grey) o.grey = clamp(l.grey | 0, 0, 3); if (l.line) o.line = clamp(l.line | 0, 0, 2);
  if (o.headband && l.hbs) o.hbs = clamp(l.hbs | 0, 0, 3); if (o.headband && l.hbT) o.hbT = 1;
  if (l.tat) o.tat = clamp(l.tat | 0, 0, 4); if (typeof l.gear === 'string' && l.gear) o.gear = l.gear;
  // v19 (the La Liga flashback): two looks the league never generates. `teen`: you at about fourteen (same face and hair,
  // no beard, a smaller and thinner frame, a T-shirt). `uncle`: the uncle (balding, a barrel in a white undershirt).
  if (l.teen || l.uncle || l.mom) ['fh', 'age', 'grey', 'line', 'tat', 'gear', 'hbs', 'hbT'].concat(l.uncle ? ['head', 'nose'] : []).forEach(k => { delete o[k]; });
  if (l.teen) { o.teen = 1; o.beard = false; }
  if (l.uncle) { o.uncle = 1; o.hair = 'balding'; o.beard = false; o.headband = null; }
  // v20 (the Chosen One flashback): `mom`: the mother (long hair, gold hoops, a blouse, a smaller frame). `hood`: you off
  // the court, in a hoodie and track pants.
  if (l.mom) { o.mom = 1; o.hair = ['long', 'puffs', 'braids', 'afro'].indexOf(l.hair) >= 0 ? l.hair : 'long'; o.beard = false; o.headband = null;
    // v46 (Findr): a woman in her own clothes: { top, bot } colours (and the same long/puffs/braids/afro hair the league has)
    if (typeof l.mom === 'object') o.mom = { top: hex6(hx(l.mom.top, 0xb5245f)), bot: hex6(hx(l.mom.bot, 0x1d1c2b)), sl: l.mom.sl === 'short' ? 'short' : 'long' }; }
  if (l.hood) { o.hood = 1; o.headband = null; }
  if (l.hood || l.casual) { delete o.gear; delete o.hbs; delete o.hbT; }
  // v38 (Shine, off-court customization): `casual`: everyday clothes, a short-sleeve T-shirt and long pants. `true` for
  // the default (white tee, blue jeans), or { tee, pants } colours.
  // v39 (Shine): jewelry being worn: { chain, necklace, ears, ring } -> piece ids from JEWELS (see jewels.js for the store)
  if (l.jewel && typeof l.jewel === 'object') { const j = {}; ['chain', 'necklace', 'ears', 'ring'].forEach(k => { const id = l.jewel[k]; if (id && JEWELS[id] && JEWELS[id].slot === k) j[k] = id; }); if (Object.keys(j).length) o.jewel = j; }
  if (l.casual) {
    if (typeof l.casual === 'object') {
      const c = l.casual, oc = o.casual = { tee: hex6(hx(c.tee, 0xf2f0ea)), pants: hex6(hx(c.pants, 0x3d5f95)) };
      // v40 (Shine: Maison Élan's clothes): top 'hoodie' | 'jacket' (c2: the hood/strings, or the tee under the jacket;
      // sleeve: the jacket's sleeves), print (a logo on the chest), track (a stripe down the pants), shades (frame, lens, ice)
      if (c.top === 'hoodie' || c.top === 'jacket') oc.top = c.top;
      ['c2', 'sleeve', 'print', 'frame', 'lens'].forEach(k => { if (c[k] != null && c[k] !== '') oc[k] = hex6(hx(c[k])); });
      if (c.track) oc.track = 1; if (c.back != null && c.back !== '') oc.back = String(c.back).replace(/[^0-9]/g, '').slice(0, 2); if (c.shades) oc.shades = 1; if (c.ice) oc.ice = 1; if (c.studs) oc.studs = 1;
      // v42 (Shine: textured, baggy clothes): top 'coat'; tex / ptex a cloth (TEXES) on the top / the pants with t2, t3 /
      // p2, p3 its light and dark tones; bag / pbag 1-2 a baggy cut; long: a coat's extra length (px); fhood: a fur hood up;
      // neck 'zip' (a stand collar) or open; trim: a shearling / fur lining and cuffs; cargo: pockets on the pants
      if (c.top === 'coat') oc.top = 'coat';
      ['t2', 't3', 'p2', 'p3', 'trim'].forEach(k => { if (c[k] != null && c[k] !== '') oc[k] = hex6(hx(c[k])); });
      if (TEXES.indexOf(c.tex) >= 0) oc.tex = c.tex; if (TEXES.indexOf(c.ptex) >= 0) oc.ptex = c.ptex;
      if (c.bag) oc.bag = clamp(c.bag | 0, 1, 3); if (c.pbag) oc.pbag = clamp(c.pbag | 0, 1, 2); if (c.long) oc.long = clamp(c.long | 0, 1, 9);
      if (c.fhood) oc.fhood = 1; if (c.ls) oc.ls = 1;
      // v44: hat 'beanie' (hatC its colour); cover: sleeves hanging past the hands (px); ragged: an uneven hem; neck 'boat'
      if (c.hat === 'beanie') { oc.hat = 'beanie'; oc.hatC = hex6(hx(c.hatC, 0xf2f0ea)); }
      if (c.cover) oc.cover = clamp(c.cover | 0, 1, 6); if (c.shawl) oc.shawl = 1; if (c.balloon) oc.balloon = 1; if (c.lining != null && c.lining !== '') oc.lining = hex6(hx(c.lining)); if (c.ragged) oc.ragged = 1; if (c.neck === 'boat') oc.neck = 'boat'; if (c.neck === 'turtle') oc.neck = 'turtle';
      if (c.gems) oc.gems = clamp(c.gems | 0, 1, 3); if (c.pgems) oc.pgems = clamp(c.pgems | 0, 1, 3);   // v43 diamonds set in the top / the pants if (c.neck === 'zip') oc.neck = 'zip'; if (c.cargo) oc.cargo = 1;
    } else o.casual = 1;
    o.headband = null;
  }
  return o;
}
function fitFor(L, K) {
  if (L.uncle) {
    return { top: 'tank', c1: 0xf1eee4, c2: 0xcfcaba, acc: 0xcfcaba, num: '', botC: 0x27304d, pants: 1, track: 1, slides: 1, hem: 2, uncle: 1,
      shoes: 0xe9e6dc, sole: 0x1c1c22, shoeAcc: 0x1c1c22, sock: WHITE, stripe: WHITE };
  }
  if (L.mom) {
    const MC = typeof L.mom === 'object' ? L.mom : null, mt = MC ? hx(MC.top, 0xb5245f) : 0xb5245f, mb = MC ? hx(MC.bot, 0x1d1c2b) : 0x1d1c2b;
    return { top: 'tee', c1: mt, c2: MC ? mix(mt, WHITE, 0.25) : 0xd9588c, acc: 0xffd23f, num: '', botC: mb, pants: 1, sleeve: MC && MC.sl === 'short' ? 'short' : 'long', sleeveC: mt, hem: 1, mom: 1,
      shoes: 0x141018, sole: 0x1a1a1e, shoeAcc: 0x1a1a1e, sock: WHITE, stripe: WHITE };
  }
  const f = kitFit(L, K);
  if (L.hood) {   // v20 off the court: a grey hoodie and dark track pants
    f.top = 'tee'; f.sleeve = 'long'; f.c1 = 0x727a8e; f.sleeveC = f.c1; f.c2 = 0x959db0; f.acc = f.c2; f.num = ''; f.hem = 2; f.botC = 0x23263a; f.pants = 1; f.hood = 1;
    return f;
  }
  if (L.casual) {   // v38 a plain T-shirt worn untucked over long pants, his own sneakers
    const C = typeof L.casual === 'object' ? L.casual : {}, tee = hx(C.tee, 0xf2f0ea), pn = hx(C.pants, 0x3d5f95);
    f.top = 'tee'; f.sleeve = 'short'; f.c1 = tee; f.sleeveC = tee; f.c2 = dk(tee); f.acc = dk(tee); f.num = ''; f.hem = 2; f.botC = pn; f.pants = 1; f.stripe = tee;
    if (C.print != null) f.print = hx(C.print);
    if (C.back != null) f.back = String(C.back);   // v95 his number on the back of a warm-up
    if (C.top === 'hoodie') { f.hood = 1; f.sleeve = 'long'; f.c2 = C.c2 != null ? hx(C.c2) : mix(tee, WHITE, 0.25); f.acc = f.c2; }   // v40
    if (C.top === 'jacket') { f.top = 'jacket'; f.sleeve = 'long'; f.sleeveC = C.sleeve != null ? hx(C.sleeve) : tee; f.inner = C.c2 != null ? hx(C.c2) : 0xf2f0ea; f.hem = 1; if (C.studs) f.studs = 1; }
    if (C.top === 'coat') { f.top = 'coat'; f.sleeve = 'long'; f.sleeveC = C.sleeve != null ? hx(C.sleeve) : tee; f.inner = C.c2 != null ? hx(C.c2) : 0xf2f0ea; f.hem = 2; if (C.neck) f.neck = C.neck; }   // v42
    ['tex', 't2', 't3', 'ptex', 'p2', 'p3', 'bag', 'pbag', 'long', 'fhood', 'cargo', 'gems', 'pgems', 'cover', 'ragged', 'neck', 'shawl', 'lining', 'balloon'].forEach(k => { if (C[k] != null) f[k] = C[k]; });
    if (C.ls && f.top === 'tee') f.sleeve = 'long';   // v42 a long-sleeved top (a sweater, a flannel)
    if (C.trim != null) f.trim = C.trim;
    if (C.track) f.track = 1;
    const sh = hx(L.shoes); f.sole = lum(sh) > 200 ? 0xcfcbc2 : WHITE; f.shoeAcc = lum(sh) > 200 ? 0xa9a59d : mix(sh, WHITE, 0.55);   // street sneakers, not team colours
    return f;
  }
  if (L.teen) {   // a plain T-shirt a size too big, worn outside his shorts
    const bot = K.secondary;
    f.top = 'tee'; f.sleeve = 'short'; f.sleeveC = f.c1; f.num = ''; f.hem = 2; f.botC = bot; f.c2 = mix(bot, WHITE, 0.22); f.acc = f.c2; f.stripe = f.c1;
  }
  return f;
}
function normKit(k) {
  k = (k && typeof k === 'object') ? k : {};
  return { primary: hx(k.primary, 0xd8352a), secondary: hx(k.secondary, 0xffffff), number: (k.number === undefined || k.number === null) ? '' : String(k.number).slice(0, 3), mir: k.mir ? 1 : 0, ...(k.bot != null ? { bot: hx(k.bot, 0x23232e) } : {}) };   // v77 bot: shorts of another colour (the practice jersey)
}
function kitFit(L, K) {
  const p = K.primary, s = K.secondary, shoes = hx(L.shoes);
  const acc = Math.abs(lum(s) - lum(WHITE)) < 40 ? (lum(p) > 150 ? 0x23232e : dk(p)) : WHITE;
  const sole = lum(shoes) > 200 ? (Math.abs(lum(p) - 230) > 40 ? p : s) : WHITE;
  const stripe = Math.abs(lum(s) - 240) > 30 ? s : p;
  if (L.hbT && L.headband) L.headband = hex6(lum(p) > 215 ? s : p);   // v115 a headband in his team's colour follows him to the next team
  return { gear: L.gear, tat: L.tat, top: 'tank', c1: p, c2: s, acc, num: K.number, numMir: K.mir, botC: K.bot != null ? K.bot : p, shoes, sole, shoeAcc: lum(shoes) > 200 ? (lum(p) > 200 ? s : p) : mix(shoes, WHITE, 0.55), sock: WHITE, stripe };
}
function poseOf(pose, frame) {
  const fr = POSE[pose] || POSE.idle, f = ((frame | 0) % fr.length + fr.length) % fr.length;
  return { P: fr[f], f };
}
// pose 'name@b' = the same pose seen from behind (v10 behind-the-ball camera)
const WIDE = { drive: 1, drivef: 1, cross: 1, stance: 1, slide: 1, screen: 1, fall: 1, frozen: 1 };   // lunges need a wider canvas (56 px, centre 28)
const TALL = { shoot: 10, dunk: 10, dunkweak: 10, layup: 8 };
Object.assign(TALL, { drive: 4, drivef: 4 });   // v91
Object.assign(TALL, { dunk2: 10, tomahawk: 12, windmill: 10, dunkrev: 10, poster: 10, scoop: 8, revlay: 8, euro: 8 });   // v59
Object.assign(WIDE, { tomahawk: 1, windmill: 1, poster: 1, scoop: 1, revlay: 1, euro: 1 });   // v59 the ball goes out wide   // v11.4 overhead poses get headroom so the ball can go above the head (feet stay anchored)
// pose 'name@s' = side-on, facing screen-right (v11; only the gaits in SIDE have one, others fall back to the front)
Object.assign(WIDE, { unc_wind: 1, unc_shove: 1, unc_miss: 1, shoved: 1, tumble: 1, getup: 1 });   // v19
Object.assign(WIDE, { flex: 1, flexone: 1, roar: 1, pump: 1 }); Object.assign(TALL, { pump: 8 });   // v126
Object.assign(WIDE, { mom_smack: 1, mom_soft: 1, mom_wag: 1, co_ow: 1 });   // v20
// v19 a body on the floor. The rig only stands people up, so a lying figure is a standing one (seen from behind, arms
// thrown out past the head: he is face down) turned a quarter turn, head toward screen-right, and laid on the floor.
const LIE = {
  unc_down: [
    { back: 1, lift: 3, P: { fx: [3, 4], kn: 0.2, h: [[0.7, -0.6], [0.75, -0.5]] } },
    { back: 1, lift: 0, P: { fx: [2, 3], kn: 0.2, h: [[0.25, -0.92], [0.5, -0.8]] } },
    { back: 1, lift: 0, P: { fx: [2, 3], kn: 0.2, h: [[0.2, -0.95], [0.95, -0.25]] } }
  ]
};
function lying(L, K, pose, frame) {
  const fr = LIE[pose], f = ((frame | 0) % fr.length + fr.length) % fr.length, S = fr[f];
  return cached('lie' + JSON.stringify([L, K, pose, f]), 72, 30, () => {
    let src;
    W = 56; CX = 28; TOP = 0;
    try { src = person(L, fitFor(L, K), S.P, S.back ? { back: true } : null); } finally { W = 40; CX = 20; TOP = 0; }
    let x0 = src.w, x1 = -1, y0 = src.h, y1 = -1;
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.g(x, y) !== -1) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return src;
    const bw = y1 - y0 + 1, bh = x1 - x0 + 1, out = new Buf(Math.max(72, bw + 4), bh + 1 + (S.lift || 0));
    const ox = Math.floor((out.w - bw) / 2), oy = out.h - (S.lift || 0) - bh;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = src.g(x, y); if (c !== -1) out.s(ox + (y1 - y), oy + (x - x0), c); }
    return out;
  });
}
// v19 head and shoulders at three times the size, on nothing: the close-up that leans into the last shot of the flashback
function bust(look, kit, face) {
  const L = normLook(look), K = normKit(kit), fit = fitFor(L, K);
  return cached('bust' + JSON.stringify([L, K, face || '']), 90, 100, () => {
    const s = 3, BW = 90, BH = 100, b = new Buf(BW, BH), X = 24, Y = 20, sk = SK(L.skin), skd = skinDk(sk), T = Y + 14 * s + 5, c1 = hx(fit.c1);
    drawHairBack(b, X, Y, L, s);
    let m = new Mask(BW, BH); poly(m, [6, BH, 7, T + 14, 12, T + 5, 26, T, 64, T, 78, T + 5, 83, T + 14, 84, BH]); part(b, m, c1, 3, null, 0);
    for (let y = T; y < BH; y++) for (let x = 0; x < BW; x++) if (m.g(x, y) && !m.g(x, y - 1) && b.g(x, y) === c1) b.s(x, y, mix(c1, WHITE, 0.25));
    m = new Mask(BW, BH); rect(m, 36, T - 8, 18, 9); rect(m, 37, T + 1, 16, 2); rect(m, 39, T + 3, 12, 2); fillL(b, m, skd, 0); olMask(b, m, 1);
    for (let x = 34; x < 56; x++) for (let y = T; y < T + 7; y++) if (b.g(x, y) === c1 && (b.g(x, y - 1) === skd || b.g(x + 1, y) === skd || b.g(x - 1, y) === skd)) b.s(x, y, dk(c1));
    drawHead(b, X, Y, L, { s: s, face: face || 'frown' });
    return b;
  });
}
function player(look, kit, pose, frame) {
  const L = normLook(look), K = normKit(kit), back = /@b$/.test(String(pose)), side = /@s$/.test(String(pose));
  pose = String(pose).replace(/@[bs]$/, ''); pose = POSE[pose] ? pose : 'idle';
  if (LIE[pose]) return lying(L, K, pose, frame);
  if (side && SIDE[pose]) {
    const fr = SIDE[pose], f = ((frame | 0) % fr.length + fr.length) % fr.length;
    return cached('s' + JSON.stringify([L, K, pose, f]), W, L.heightIn - HPX, () => personSide(L, fitFor(L, K), fr[f], {}));
  }
  const pf = poseOf(pose, frame), wide = WIDE[pose], top = TALL[pose] || 0;
  return cached('p' + JSON.stringify([L, K, pose, pf.f, back ? 1 : 0]), wide ? 56 : 40, L.heightIn - HPX + top, () => {
    if (wide) { W = 56; CX = 28; }
    TOP = top;
    try { return person(L, fitFor(L, K), pf.P, back ? { back: true } : null); } finally { W = 40; CX = 20; TOP = 0; }
  });
}
// ---------------------------------------------------------------- v13 the live handle (Shine's dribble circle)
// One pose worked out from numbers instead of a set of fixed frames, so the body can follow the finger without snapping.
// Everything is the player's own left and right (lat + = toward his right hand, fwd + = toward the rim):
//   lat / fwd  where his shoulders are leaning (-1..1, a little past 1 on the launch)   hl  his hips (they follow late)
//   bl / bf    the ball: 1 = an arm's reach out to the side / out in front             bh  0 on the floor .. 1 in the hand
//   dep        1 the ball is in front of his body, 0 under it (between the legs), -1 behind his back
//   low        how deep he sits (0 relaxed .. 1 attacking)   rise  standing up out of it (hesitation)
//   snap       the drop on a hard change of direction        push  the first step of a drive
//   st / sv    where he is in his step (shared with the stride) and the size of the small steps under a lean
//   go / dx / dy  v91 how much of a run his legs are in (0 planted .. 1 flat out) and the way he is going, so a drive starts from it clean
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function handleP(q) {
  return (D) => {
    const lat = clamp(q.lat, -1.4, 1.4), a = Math.min(1, Math.abs(lat)), over = Math.max(0, Math.abs(lat) - 1);
    const fw = clamp(q.fwd, 0, 1.3), bk = clamp(-q.fwd, 0, 1), low = q.low, rise = q.rise, snap = q.snap, push = q.push;
    const c = Math.round(clamp(1.5 + low * 2.5 + a * 1.5 + fw * 2 + snap * 2.5 + push * 0.5 - rise * 3.5 - bk * 1, 0, 9));
    const tl = Math.round(clamp(low * 1 + a * 3 + fw * 3.5 + snap * 1.5 - rise * 1.5 - bk * 0.5, -1, 6));
    const hd = Math.round(clamp(a * 5.5 + fw * 3 + snap - rise * 2, 0, 7));
    // canvas x runs against his own right in the front view (the back view is mirrored after it is drawn)
    const x = Math.round(-lat * 8.5), hxs = Math.round(-clamp(q.hl, -1.3, 1.3) * 2.2), hdx = Math.round(-lat * 1.6);
    const base = 3.5 + low * 2.5 + snap * 1.5 - rise * 2;
    // the lean: the trail leg stays long and pushes, the lead foot reaches out under the shoulders
    const lead = base + a * 3.5 + over * 4 + push * 2, trail = base + a * 5.5 + push * 1.5;
    const sw = Math.sin(q.st * TAU) * q.sv;
    const P = {
      c, tl, hd, hdx, x, hx: hxs, y: rise > 0.5 ? -1 : 0, kn: 1, f: 'focus',
      fx: [Math.round(lat >= 0 ? lead : trail), Math.round(lat >= 0 ? trail : lead)],
      lift: [Math.round(Math.max(0, sw) * 2.6), Math.round(Math.max(0, -sw) * 2.6)]
    };
    // v18.2 (Shine): the push-off knee points in toward the lean instead of the leg going out dead straight. It turns in
    // as he leans, so the square stance keeps both knees out and nothing pops on the way.
    const kIn = lerpN(1, -0.75, sstep(0.12, 0.6, a)); P.kb = lat >= 0 ? [1, kIn] : [kIn, 1];
    if (a > 0.3) { const ti = lat >= 0 ? 1 : 0; P.fx[ti] = Math.max(2, P.fx[ti] - Math.round(sstep(0.3, 0.8, a) * 2)); }   // and that foot comes in a touch so the knee has room to bend
    // v91 once he is really moving he runs on those legs: the squat's planted feet blend into the stride (q.go), and he comes up over them
    const go = clamp(q.go || 0, 0, 1);
    if (go > 0) {
      const S = strideP({ ph: q.st, dx: q.dx, dy: q.dy, back: q.back, amp: 0.45 + 0.55 * go, lean: 0, hand: 1 })(D);
      const g = sstep(0, 0.75, go), up = Math.round(Math.max(0, c + tl * 0.6 - 4) * 0.75 * go);
      P.c = Math.round(lerpN(c, S.c, g)); P.tl = tl - Math.min(up, Math.max(0, tl - 2)); P.hd = Math.round(lerpN(hd, Math.min(hd, 4), go));
      const hipAt = i => CX + hxs + (i ? 1 : -1) * D.hx, sHip = i => CX + S.hx + (i ? 1 : -1) * D.hx, hipY = D.hipY + P.y + P.c, sHipY = D.hipY + S.c;
      const sq = rig(D, Object.assign({}, P, { c, ball: null, h: null })).legs;   // where the squat would have put them
      P.kp = [0, 1].map(i => [lerpN(sq[i].knee[0], sHip(i) + S.kp[i][0], g) - hipAt(i), lerpN(sq[i].knee[1], sHipY + S.kp[i][1], g) - hipY]);
      P.fx = [0, 1].map(i => { const s = i ? 1 : -1; return s * (lerpN(sq[i].ank[0], sHip(i) + s * S.fx[i], g) - hipAt(i)); });
      P.lift = P.lift.map((v, i) => lerpN(v, S.lift[i], g));
      P.near = S.near * g;
      if (g > 0.5) { P.sole = S.sole; P.lo = S.lo; }
    }
    // shoulders as the rig will place them
    const oyS = P.y + P.c + P.tl, shY = D.shY + oyS + 0.5 + D.armW / 2, sh = [-1, 1].map(s => [CX + x + s * D.sx, shY]);
    // the ball: bounced between the floor and as low a hand as the stance gives him
    const lowness = clamp(low * 0.6 + a * 0.35 + fw * 0.25 + snap * 0.4 - rise * 0.6, 0, 1), floorY = D.feetY - 3;
    let topY = Math.min(floorY - 5, lerpN(shY + D.armLen * 0.6, shY + D.armLen * 0.95, lowness) + 4);
    topY = lerpN(topY, shY + 7, rise * 0.85);   // the hesitation: the ball comes up like a pull-up
    let bx = CX - clamp(q.bl, -1.25, 1.25) * 21, by = lerpN(floorY, topY, clamp(q.bh, 0, 1));
    const bi = bx < CX + x ? 0 : 1, bs = bi ? 1 : -1, A = sh[bi];   // the arm on the ball's side
    // near the top of the bounce the ball is in his hand: bring it in if the arm can't reach where it was asked to be
    const hold = sstep(0.45, 0.85, q.bh), hxT = bx + bs, hyT = by - 5, dd = Math.hypot(hxT - A[0], hyT - A[1]), ex = dd - D.armLen * 0.97;
    if (ex > 0 && dd > 0) { bx -= (hxT - A[0]) / dd * ex * hold; by -= (hyT - A[1]) / dd * ex * hold; }
    bx = clamp(Math.round(bx), 5, W - 5); by = clamp(Math.round(by), 6, D.H - 5);
    P.ball = { ab: [bx, by], dep: q.dep };
    // the hand rides the ball down most of the way, then waits for it
    const hover = lerpN(floorY, topY, 0.3) - 5, onBall = [bx + bs, Math.min(by - 5, hover)];
    const guard = (i) => {
      const s = i ? 1 : -1, off = i !== bi;
      const o = lerpN(0.42, 0.14, off ? Math.max(push, a * 0.6) : 0) + rise * -0.2, d = lerpN(0.6, 0.74, off ? Math.max(push, a * 0.5) : 0) - rise * 0.15;
      return [sh[i][0] + s * o * D.armLen, sh[i][1] + d * D.armLen];
    };
    P.h = [0, 1].map(i => {
      const s = i ? 1 : -1, g = guard(i);
      // through the middle both hands are at the ball: one giving it, one taking it
      const t = Math.max(sstep(-7, 2, s * (bx - (CX + x))), i !== bi ? rise * 0.9 : 0);
      return { p: [lerpN(g[0], onBall[0] + (i !== bi ? s * 2 : 0), t), lerpN(g[1], onBall[1] + (i !== bi ? 1 : 0), t)], l: q.dep < 0 && i === bi ? 'b' : 'f' };
    });
    return P;
  };
}
// ---------------------------------------------------------------- v91 the stride (Shine: "this little gremlin waddle isn't gonna cut it")
// Every drive is one run worked out from the body instead of a set of squat frames: each leg goes round a real cycle (the
// foot lands ahead, is run over, pushes off behind with the heel coming up, and the knee drives through) in the plane he
// is travelling in, and that is turned to whichever side the camera is on. The feet land under him, near one line, the
// chest is up over them, the ball is out wide in the outside hand and the other arm swings for balance.
//   ph   0..1 round one cycle (two steps)        dx / dy  the way he is going: toward his own right / the way he faces
//   lean -1..1 his whole body tipped toward his own right (into the turn, or into the man on his hip)
//   hand 1 the ball in his right, -1 in his left  amp  how long the step is (1 = flat out)
const TILT = 0.36;   // how far the camera looks down: a foot this much further away sits this much higher
// one leg at t (0 = the foot lands): how far ahead of the hip the knee and ankle are, and how far below it. hip = its height
function legAt(D, t, amp, hip) {
  t = md(t, 1); const S = 0.38, Lg = D.legLen, front = 0.6 * Lg * amp, rear = 0.82 * Lg * amp;
  let f, h;
  if (t < S) { const u = t / S; f = front + (-rear - front) * u; h = u > 0.6 ? (u - 0.6) / 0.4 * 0.17 * Lg * amp : 0; }
  else { const u = (t - S) / (1 - S); f = lerpN(-rear, front, 0.5 - 0.5 * Math.cos(Math.PI * Math.pow(u, 0.85))); h = (0.17 * (1 - u) + 0.44 * Math.sin(Math.PI * Math.pow(u, 0.72))) * Lg * amp; }
  let dn = hip - h; const d = Math.hypot(f, dn), mx = Lg - 0.3;
  if (d > mx) { f *= mx / d; dn *= mx / d; }
  const k = ik([0, 0], [f, dn], D.thighLen, D.shinLen, 1, 1);
  return { f, dn, kf: k[0], kd: k[1], air: t >= S - 0.06, t };
}
// the ball: down and back up once a cycle, out of the hand as the ball side's foot leaves the floor
const bounce = ph => Math.pow(0.5 + 0.5 * Math.cos((ph + 0.12) * TAU), 0.75);
let NEAR = 0;   // px: how much nearer the camera than his middle the lowest foot of the last body drawn is (the scene stands the picture there)
function strideP(q) {
  return (D) => {
    const back = !!q.back, ud = back ? 1 : -1, amp = q.amp == null ? 1 : q.amp, L = clamp(q.lean || 0, -1, 1), hand = q.hand < 0 ? -1 : 1;
    const n = Math.hypot(q.dx, q.dy) || 1, bk = q.dy < -0.2 * n ? -1 : 1, dx = q.dx / n * bk, dy = q.dy / n * bk, ady = Math.abs(dy);   // bk: backing up, the same legs run the other way
    const step = Math.cos(q.ph * 2 * TAU), c = 2.2 + 0.8 * amp + step * 0.9, base = 0.5 * D.legLen * amp * ady * TILT;
    const tl = Math.round(1 + ady * 1.4), hd = Math.round(1 + ady * 2.4);
    const x = Math.round(-L * 8 - dx * 5), hxs = Math.round(-L * 3.4 - dx * 1), oy = Math.round(c - base), hipU = D.legLen - c;
    const P = { c: oy, tl, hd, x, hx: hxs, hdx: Math.round(-L * 2 - dx * 1.6), f: 'focus', fx: [0, 0], lift: [0, 0], kp: [null, null], sole: [0, 0], tilt: L * 0.13, near: base / TILT };
    const legs = [0, 1].map(i => legAt(D, q.ph * bk + (i ? 0.5 : 0), bk < 0 ? amp * 0.7 : amp, hipU));
    legs.forEach((g, i) => {
      const s = i ? 1 : -1, hipX = CX + hxs + s * D.hx, up = v => v * dy * TILT * ud;
      const ax = CX - g.f * dx + s * (1.4 + D.wx * 0.25) * ady + s * 0.6, ay = D.hipY + oy + g.dn - up(g.f);
      P.fx[i] = s * (ax - hipX); P.lift[i] = Math.max(0, D.ankleY - ay);
      P.kp[i] = [lerpN(0, ax - hipX, 0.42) - (g.kf - g.f * 0.47) * dx, g.kd - up(g.kf)];
      P.sole[i] = back && dy > 0.45 && g.air && g.f < -1 ? 1 : 0;
    });
    const away = i => legs[i].f * dy * ud; P.lo = away(0) >= away(1) ? [0, 1] : [1, 0];
    // shoulders as the rig will place them
    const shY = D.shY + oy + tl + 0.5 + D.armW / 2, sh = [-1, 1].map(s => [CX + x + s * D.sx, shY]);
    const bi = hand > 0 ? 0 : 1, bs = bi ? 1 : -1, oi = 1 - bi, os = -bs, bh = bounce(q.ph), floorY = D.feetY - 3 - base * 0.6;
    const out = 0.26 + 0.3 * ady, topY = Math.min(floorY - 6, shY + D.armLen * 0.78 + 4);
    const bx = clamp(Math.round(sh[bi][0] + bs * out * D.armLen - dx * 5), 5, W - 5), by = Math.round(lerpN(floorY, topY, bh));
    P.ball = { ab: [bx, by], dep: 0 };
    P.h = [];
    P.h[bi] = { p: [bx - bs * 1, Math.min(by - 5, topY - 1)], l: back ? 'm' : 'f' };
    // the off arm: out from the body, swinging against its own leg
    const sw = Math.sin((q.ph + (oi ? 0.5 : 0)) * TAU - 0.5);
    P.h[oi] = { p: [sh[oi][0] + os * (0.4 - 0.08 * sw) * D.armLen - dx * sw * 0.3 * D.armLen, shY + (0.8 - 0.1 * Math.abs(sw)) * D.armLen + sw * dy * ud * 2.5], l: 'm' };
    return P;
  };
}
// v93 standing without the ball: ready for a pass (knees soft, hands up in front of him), and helping off the ball (wide, one
// arm out toward each of the men he is minding)
Object.assign(POSE, {
  ready: [
    { c: 2, fx: [2, 2], kn: 0.6, f: 'focus', h: [[0.0, 0.56, 'f'], [0.0, 0.56, 'f']] },
    { c: 2, y: 1, fx: [2, 2], kn: 0.6, f: 'focus', h: [[0.02, 0.54, 'f'], [0.02, 0.54, 'f']] }
  ],
  help: [
    { c: 3, fx: [4, 4], kn: 0.9, f: 'focus', h: [[0.7, 0.56], [0.5, 0.74]] },
    { c: 3, y: 1, fx: [4, 4], kn: 0.9, f: 'focus', h: [[0.68, 0.58], [0.52, 0.7]] }
  ]
});
POSE.drivef = gait8((s, c, f) => (D, back) => strideP({ ph: f / 8, dx: 0, dy: 1, hand: -1, back })(D));
POSE.drive = [0, 1, 2, 3, 4, 5].map(f => (D, back) => strideP({ ph: f / 6, dx: -0.8, dy: 0.6, lean: -0.35, hand: -1, back })(D));
// the same run in profile (drawn going screen-right). far: the ball is in the hand on the far side of him
function strideS(q) {
  return (D) => {
    const amp = q.amp == null ? 1 : q.amp, step = Math.cos(q.ph * 2 * TAU), c = 2.2 + 0.8 * amp + step * 0.9, oy = Math.round(c), hipU = D.legLen - c;
    const legs = [q.far ? q.ph : q.ph + 0.5, q.far ? q.ph + 0.5 : q.ph].map(t => legAt(D, t, amp, hipU)), bh = bounce(q.ph), lean = 5, tl = 1;
    const shY = D.shY + oy + tl + 0.5 + D.armW / 2, floorY = D.feetY - 3, topY = Math.min(floorY - 6, shY + D.armLen * 0.72 + 4), bxr = lean + 0.62 * D.armLen, by = lerpN(floorY, topY, bh);
    const hold = [0.56, clamp((Math.min(by - 5, topY - 1) - shY) / D.armLen, 0.4, 0.95)], sw = Math.sin((q.ph + (q.far ? 0.5 : 0)) * TAU + 0.4), free = [-0.55 * sw + 0.05, 0.8 - 0.26 * Math.abs(sw)];
    return { cx: 25, c: oy, lean, tl, hd: 1, hdx: 1, ft: legs.map(g => [g.f, Math.max(0, D.ankleY - (D.hipY + oy + g.dn))]), kp: legs.map(g => [g.kf, g.kd]),
      ah: q.far ? [hold, free] : [free, hold], ball: { at: [bxr, by], far: q.far ? 1 : 0 } };
  };
}
SIDE.drivef = gait8((s, c, f) => strideS({ ph: f / 8 }));
// v93 standing side-on (they used to be drawn from the front whichever way they faced)
Object.assign(SIDE, {
  idle: [0, 0, 1, 1].map(y => ({ y, lean: 0, ft: [[-1, 0], [2, 0]], ah: [[0.04, 0.97], [0.08, 0.96]] })),
  ready: [0, 1].map(y => ({ y, c: 2, lean: 2, tl: 1, hd: 1, ft: [[-3, 0], [3, 0]], ah: [[0.46, 0.42], [0.42, 0.5]] })),
  help: [0, 1].map(y => ({ y, c: 3, lean: 3, tl: 1, hd: 1, ft: [[-5, 0], [4, 0]], ah: [[-0.35, 0.66], [0.62, 0.42]] })),
  stance: [0, 1].map(y => ({ y, c: 4, lean: 4, tl: 2, hd: 1, ft: [[-5, 0], [4, 0]], ah: [[0.7, 0.2 + y * 0.06], [0.6, 0.66 - y * 0.06]] }))
});
const HQ = [['lat', 17], ['fwd', 8], ['hl', 4], ['bl', 21], ['bf', 2], ['bh', 12], ['low', 4], ['rise', 4], ['snap', 3], ['push', 3], ['st', 12], ['sv', 2], ['go', 4], ['dx', 3], ['dy', 3]];
const hcache = new Map(), hpre = new WeakMap();
// the player in the live handle pose. q as above; back = seen from behind. Cached on the rounded numbers.
function handle(look, kit, q, back) {
  q = q || {};
  let pre = look && typeof look === 'object' ? hpre.get(look) : null, L, K;
  if (!pre || pre.kit !== kit) { L = normLook(look); K = normKit(kit); pre = { kit, L, K, key: JSON.stringify([L, K]) }; if (look && typeof look === 'object') hpre.set(look, pre); }
  L = pre.L; K = pre.K;
  const Q = { back: !!back, dep: q.dep > 0 ? 1 : q.dep < 0 ? -1 : 0 };
  let key = pre.key + (back ? 'b' : 'f') + Q.dep;
  for (let i = 0; i < HQ.length; i++) { const k = HQ[i][0], n = HQ[i][1], v = Math.round((+q[k] || 0) * n); Q[k] = v / n; key += ',' + v; }
  let c = hcache.get(key);
  if (c) { hcache.delete(key); hcache.set(key, c); return c; }
  W = 56; CX = 28; TOP = 4;
  try { c = toCanvas(person(L, fitFor(L, K), handleP(Q), back ? { back: true } : null)); c.near = NEAR; }
  catch (e) { if (typeof console !== 'undefined') console.warn('HR.Sprites.handle', e); c = null; }
  finally { W = 40; CX = 20; TOP = 0; }
  if (!c) return player(look, kit, back ? 'dribble@b' : 'dribble', 0);
  if (hcache.size > 700) hcache.delete(hcache.keys().next().value);
  hcache.set(key, c); return c;
}

const SQ = 16;   // pictures round one cycle
// the player on the drive. q: ph, dx, dy, lean, hand, amp as above; view 'f' | 'b' | 's' (drawn going screen-right; far = ball in the far hand)
function stride(look, kit, q, view) {
  let pre = look && typeof look === 'object' ? hpre.get(look) : null, L, K;
  if (!pre || pre.kit !== kit) { L = normLook(look); K = normKit(kit); pre = { kit, L, K, key: JSON.stringify([L, K]) }; if (look && typeof look === 'object') hpre.set(look, pre); }
  L = pre.L; K = pre.K;
  const ph = md(Math.floor(md(q.ph, 1) * SQ), SQ) / SQ, side = view === 's', back = view === 'b', amp = Math.round((q.amp == null ? 1 : q.amp) * 4) / 4;
  const an = Math.round(Math.atan2(q.dx, q.dy) / (Math.PI / 12)), Q = { ph, amp, back, hand: q.hand < 0 ? -1 : 1, far: q.far ? 1 : 0, lean: Math.round(clamp(q.lean || 0, -1, 1) * 5) / 5, dx: Math.sin(an * Math.PI / 12), dy: Math.cos(an * Math.PI / 12) };
  const key = pre.key + 'S' + view + [ph, amp].join() + (side ? Q.far : [an, Q.lean, Q.hand].join());
  let c = hcache.get(key);
  if (c) { hcache.delete(key); hcache.set(key, c); return c; }
  W = 56; CX = 28; TOP = 4;
  try { c = toCanvas(side ? personSide(L, fitFor(L, K), strideS(Q), {}) : person(L, fitFor(L, K), strideP(Q), back ? { back: true } : null)); c.near = side ? 0 : NEAR; }
  catch (e) { if (typeof console !== 'undefined') console.warn('HR.Sprites.stride', e); c = null; }
  finally { W = 40; CX = 20; TOP = 0; }
  if (!c) return player(look, kit, 'dribrun' + (side ? '@s' : back ? '@b' : ''), 0);
  if (hcache.size > 700) hcache.delete(hcache.keys().next().value);
  hcache.set(key, c); return c;
}

// ---------------------------------------------------------------- v93 everybody's feet (Shine: "they all look like they're ice skating")
// Everyone without the ball (and the walk up with it) moves on the same worked-out legs as the drive: a foot lands, stays
// where it landed while the body goes over it, and pushes off. How far one trip round the cycle carries him is worked out
// from those legs (gaitLen), and the scene turns the legs by the ground he really covers, so a planted foot never slides.
//   walk jog run sprint   the way he is facing          back   backpedalling, facing where he came from
//   slide                 the defensive slide, low and wide, never crossing (Shine's stance from the pose lab)
//   step                  the same side-step standing up: a small move to one side, still facing the ball
// S: the share of the cycle a foot is down   f / r: how far ahead / behind the hip it is planted (leg lengths)
// toe: how high the heel comes up before it leaves   kick: how high the foot comes through   c / b: how low he runs, and the bounce
const GAITS = {
  walk: { S: 0.6, f: 0.40, r: 0.46, toe: 0.10, kick: 0.09, c: 0.6, b: 0.5, tl: 0, hd: 0, arm: 0 },
  jog: { S: 0.4, f: 0.44, r: 0.60, toe: 0.14, kick: 0.28, c: 1.6, b: 0.8, tl: 1, hd: 1, arm: 0.7 },
  run: { S: 0.33, f: 0.50, r: 0.68, toe: 0.17, kick: 0.42, c: 2.2, b: 0.9, tl: 1, hd: 1, arm: 0.9 },
  sprint: { S: 0.28, f: 0.54, r: 0.74, toe: 0.19, kick: 0.54, c: 2.8, b: 1.0, tl: 2, hd: 2, arm: 1.1 },
  back: { S: 0.42, f: 0.34, r: 0.34, toe: 0.05, kick: 0.16, c: 3, b: 0.6, tl: 0, hd: 1, arm: 0 },
  slide: { S: 0.42, w: 0.56, c: 4.5 }, step: { S: 0.46, w: 0.42, c: 1.5 }
};
// one leg of a gait at t (0 = the foot lands): how far ahead of the hip, how far below it, and the knee
function legG(D, t, G, hip) {
  t = md(t, 1); const S = G.S, Lg = D.legLen, front = G.f * Lg, rear = G.r * Lg;
  let f, h;
  if (t < S) { const u = t / S; f = front - (rear + front) * u; h = u > 0.6 ? (u - 0.6) / 0.4 * G.toe * Lg : 0; }
  else { const u = (t - S) / (1 - S); f = lerpN(-rear, front, 0.5 - 0.5 * Math.cos(Math.PI * Math.pow(u, 0.85))); h = (G.toe * (1 - u) + G.kick * Math.sin(Math.PI * Math.pow(u, 0.72))) * Lg; }
  let dn = hip - h; const d = Math.hypot(f, dn), mx = Lg - 0.3;
  if (d > mx) { if (Math.abs(f) < mx - 1) dn = Math.sqrt(mx * mx - f * f); else { f *= mx / d; dn *= mx / d; } }   // a long step comes up on the toe; the foot stays where it is on the floor
  const k = ik([0, 0], [f, dn], D.thighLen, D.shinLen, 1, 1);
  return { f, dn, kf: k[0], kd: k[1], air: t >= S - 0.06, t };
}
// metres one trip round the cycle covers: what a foot goes back under him while it is down, over the share of the time it is down
function gaitLen(look, g) {
  const G = GAITS[g] || GAITS.run, h = heightIn(look || {}), leg = 15 + Math.round((h - HPX - 54) * 0.6);
  return (G.w ? G.w : G.f + G.r) * leg / G.S * (1.98 / 64);
}
// the way his head is turned: -1 / 1 toward the left / right of the canvas (front and back), 1 toward the camera, -1 away (side)
function turnHead(b, X, Y, L, way, cap) {
  const t = new Buf(b.w, b.h), hx0 = Math.floor(b.w / 2) - 6; drawHeadSide(t, hx0, Y, L, { cap });
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const c = t.g(x, y); if (c !== -1) b.s(way > 0 ? X + 1 + x - hx0 : X + 12 - (x - hx0), y, c); }
}
// seen from in front or behind. dx / dy as the stride: toward his own right / the way he is facing
function runP(q) {
  return (D) => {
    const G = GAITS[q.g] || GAITS.run, back = !!q.back, ud = back ? 1 : -1, bk = q.g === 'back' ? -1 : 1, n = Math.hypot(q.dx, q.dy) || 1, dx = q.dx / n * bk, dy = q.dy / n * bk, ady = Math.abs(dy);
    const step = Math.cos(q.ph * 2 * TAU), c = G.c + step * G.b, base = 0.62 * G.r * D.legLen * ady * TILT, oy = Math.round(c - base), hipU = D.legLen - Math.max(0, c);
    const x = Math.round(-dx * (G.arm ? 2.5 + G.tl : 0.6)), hxs = Math.round(-dx * 0.6), tl = Math.round(G.tl * (0.5 + 0.5 * ady));
    const P = { c: oy, tl, hd: G.hd, x, hx: hxs, hdx: Math.round(-dx * G.tl), f: 'focus', look: q.look || 0, fx: [0, 0], lift: [0, 0], kp: [null, null], sole: [0, 0], near: base / TILT };
    const legs = [0, 1].map(i => legG(D, q.ph * bk + (i ? 0.5 : 0), G, hipU));
    legs.forEach((g, i) => {
      const s = i ? 1 : -1, hipX = CX + hxs + s * D.hx, up = v => v * dy * TILT * ud, wide = G.arm ? 1.4 + D.wx * 0.25 : D.hx * 0.8;
      const ax = CX - g.f * dx + s * wide * ady + s * 0.6, ay = D.hipY + oy + g.dn - up(g.f);
      P.fx[i] = s * (ax - hipX); P.lift[i] = Math.max(0, D.ankleY - ay);
      P.kp[i] = [lerpN(0, ax - hipX, 0.42) - (g.kf - g.f * 0.47) * dx, g.kd - up(g.kf)];
      P.sole[i] = back && dy > 0.45 && G.arm && g.air && g.f < -1 ? 1 : 0;
    });
    const away = i => legs[i].f * dy * ud; P.lo = away(0) >= away(1) ? [0, 1] : [1, 0];
    const shY = D.shY + oy + tl + 0.5 + D.armW / 2, A = D.armLen;
    P.h = [0, 1].map(i => {
      const s = i ? 1 : -1, shX = CX + x + s * D.sx, sw = (i ? 1 : -1) * Math.cos(q.ph * TAU), u = (sw + 1) / 2;   // sw: -1 behind him .. 1 out in front, against his own leg
      if (q.g === 'back') return { p: [shX + s * (0.30 + 0.05 * sw) * A, shY + (0.60 + 0.06 * sw) * A], l: 'f', fs: 1.12 };                      // hands up in front of him, ready
      if (!G.arm) return { p: [shX + s * 0.05 * A - sw * dx * 0.24 * A, shY + (0.98 - 0.07 * Math.abs(sw)) * A - sw * dy * ud * 0.1 * A], l: sw > 0.3 ? 'f' : 'm' };   // walking: they just hang and swing
      const k = Math.min(1, G.arm);   // running: elbows in and bent, one hand up by his chest while the other goes back past his hip
      return { p: [shX + s * lerpN(0.26, -0.10, u) * A - dx * sw * 0.42 * A, shY + lerpN(0.72, 0.66 - 0.26 * k, u) * A], l: sw > 0.05 ? 'f' : 'm', fs: 1.1 };
    });
    if (q.ball) {   // the walk up with it: a waist-high dribble on one side, the other arm loose
      const hand = q.hand < 0 ? -1 : 1, bi = hand > 0 ? 0 : 1, bs = bi ? 1 : -1, bh = bounce(q.ph), floorY = D.feetY - 3 - base * 0.6, topY = Math.min(floorY - 6, shY + A * 0.72 + 4);
      const bx = clamp(Math.round(CX + x + bs * (D.sx + 0.3 * A)), 5, W - 5), by = Math.round(lerpN(floorY, topY, bh));
      P.ball = { ab: [bx, by], dep: 0 }; P.h[bi] = { p: [bx - bs, Math.min(by - 5, topY - 1)], l: back ? 'm' : 'f' };
    }
    if (q.five) {   // v95 an arm comes up for somebody's hand (1 = low, a dap; 3 = high over his shoulder) without breaking step
      const bi = q.five > 0 ? 0 : 1, bs = bi ? 1 : -1, l = Math.abs(q.five);
      P.h[bi] = { p: [CX + x + bs * (D.sx + (l > 2 ? 0.34 : 0.42) * A), shY + [0.72, 0.4, 0.05, -0.72][l] * A], l: back ? 'm' : 'f' };
    }
    if (q.item === 'cam') P.h = [0, 1].map(i => ({ p: [CX + x + (i ? 6 : -5), shY - 0.1 * A], l: 'f' }));
    else if (q.item) P.h[1] = { p: [CX + x + D.sx - 0.25 * A, shY + 0.45 * A], l: back ? 'm' : 'f', fs: 1.1 };
    return P;
  };
}
// the same in profile, going screen-right (bk: facing screen-right, backing off to the left)
function runS(q) {
  return (D) => {
    const G = GAITS[q.g] || GAITS.run, bk = q.g === 'back' ? -1 : 1, step = Math.cos(q.ph * 2 * TAU), c = G.c + step * G.b, oy = Math.round(c), hipU = D.legLen - Math.max(0, c);
    const legs = [q.ph, q.ph + 0.5].map(t => legG(D, t * bk, G, hipU)), lean = q.g === 'walk' ? 0 : bk < 0 ? 1 : 2 + Math.round(G.tl * 1.4), tl = Math.round(G.tl * 0.6);
    const arm = i => {
      const sw = (i ? 1 : -1) * Math.cos(q.ph * TAU), u = (sw + 1) / 2;
      if (bk < 0) return [0.55 + 0.05 * sw, 0.42 + (i ? 0.12 : 0) + 0.05 * sw];
      if (!G.arm) return [0.04 + sw * 0.3, 0.95 - 0.05 * Math.abs(sw)];
      return [0.05 + sw * 0.5 * Math.min(1, G.arm + 0.1), lerpN(0.62, 0.42, u) + (1 - Math.abs(sw)) * 0.24];
    };
    const P = { cx: 27, c: oy, lean, tl, hd: G.hd ? 1 : 0, hdx: G.hd ? 1 : 0, look: q.look || 0, ft: legs.map(g => [g.f, Math.max(0, D.ankleY - (D.hipY + oy + g.dn))]), kp: legs.map(g => [g.kf, g.kd]), ah: [arm(0), arm(1)] };
    if (q.ball) {
      const bh = bounce(q.ph), shY = D.shY + oy + tl + 0.5 + D.armW / 2, floorY = D.feetY - 3, topY = Math.min(floorY - 6, shY + D.armLen * 0.7 + 4), by = lerpN(floorY, topY, bh), hold = [0.42, clamp((Math.min(by - 5, topY - 1) - shY) / D.armLen, 0.4, 0.95)];
      P.lean = 1; P.ah[q.far ? 0 : 1] = hold; P.ball = { at: [1 + 0.5 * D.armLen, by], far: q.far ? 1 : 0 };
    }
    if (q.five) P.ah[q.five > 0 ? 1 : 0] = [0.72, [0.7, 0.42, 0.05, -0.62][Math.abs(q.five)]];   // v95
    if (q.item) P.ah[1] = q.item === 'cam' ? [0.45, -0.12] : [0.42, 0.45];
    return P;
  };
}
// the slide: going screen-right. The lead foot reaches out and lands, the back foot pushes and comes up to it; they never cross
function slideP(q) {
  return (D) => {
    const G = GAITS[q.g] || GAITS.slide, low = q.g === 'slide', A = G.w * D.legLen, S = G.S, foot = (t, lead) => {
      t = md(t, 1); const u = t < S ? t / S : (t - S) / (1 - S), e = 0.5 - 0.5 * Math.cos(Math.PI * u);
      return t < S ? [lead ? A * (1 - u) : A * u, 0] : [lead ? A * e : A * (1 - e), Math.sin(Math.PI * u) * (low ? 2.4 : 1.8)];
    };
    const a = foot(q.ph, 1), b = foot(q.ph + 0.5, 0), wv = Math.sin(q.ph * TAU), in0 = low ? 2 : 0;
    const P = { c: Math.round(G.c - 0.6 * Math.cos(q.ph * 2 * TAU)), kn: low ? 1 : 0.5, f: 'focus', look: q.look || 0, x: low ? Math.round(3 + 1.6 * wv) : 1, hx: low ? 1 : 0, tl: low ? 0 : 0, fx: [Math.round(b[0] + in0), Math.round(a[0] + in0)], lift: [Math.round(b[1]), Math.round(a[1])] };
    P.h = low ? [[0.6 + 0.05 * wv, 0.77, 'm'], [0.68 + 0.05 * wv, 0.72, 'm']] : [[0.2, 0.72, 'f'], [0.22, 0.7, 'f']];
    return P;
  };
}
// and the slide in profile: he is square to somebody at the side of the screen and going toward or away from the camera
function slideS(q) {
  return () => {
    const low = q.g === 'slide', s = Math.sin(q.ph * TAU), w = low ? 6 : 3;
    return { cx: 26, c: low ? 4 : 1, lean: low ? 4 : 1, tl: low ? 2 : 0, hd: low ? 1 : 0, look: q.look || 0, ft: [[-w + Math.round(s), Math.round(Math.max(0, s) * 2.4)], [w - 1 + Math.round(s), Math.round(Math.max(0, -s) * 2.4)]], ah: low ? [[0.72, 0.3], [0.62, 0.66]] : [[0.45, 0.6], [0.4, 0.66]] };
  };
}
// Pictures are kept as plain pixels (no canvas each): ten men in motion need a lot of them. left: how many new ones may
// still be drawn this frame; past that a man keeps the picture he had for one more frame.
const GN = 12, gmap = new Map(), GMAX = 3000;
const gaitStat = { made: 0, left: 1e9 };
function gaitPre(look, kit) {
  let pre = hpre.get(look);
  if (!pre || pre.kit !== kit) { const ref = kit && kit.fit, L = ref ? look : normLook(look), K = ref ? kit : normKit(kit); pre = { kit, L, K, key: JSON.stringify([L, K]) }; hpre.set(look, pre); }
  return pre;
}
// q: g, ph 0..1, dx / dy (from in front / behind), look, ball, hand, far. view 'f' | 'b' | 's'. Returns { w, h, img, near } or null
function gait(look, kit, q, view) {
  if (!look || typeof look !== 'object') return null;
  const pre = gaitPre(look, kit), L = pre.L, K = pre.K, slid = q.g === 'slide' || q.g === 'step', side = view === 's', back = view === 'b';
  const pi = md(Math.floor(md(q.ph, 1) * GN), GN), an = side || slid ? 0 : Math.round(Math.atan2(q.dx, Math.abs(q.dy)) / (Math.PI / 4)), lk = q.look || 0, fv = clamp(Math.round(q.five || 0), -3, 3), it = CARRY[q.item] ? q.item : '', bl = q.ball ? (side ? (q.far ? 2 : 1) : q.hand < 0 ? 2 : 1) : 0;
  const key = pre.key + 'G' + q.g + view + pi + ',' + an + ',' + lk + ',' + bl + (fv || it ? ',' + fv + it : '');
  let c = gmap.get(key);
  if (c) { gmap.delete(key); gmap.set(key, c); return c; }
  if (gaitStat.left <= 0) return null;
  gaitStat.left--; gaitStat.made++;
  const Q = { g: q.g, ph: (pi + 0.5) / GN, back, look: lk, dx: Math.sin(an * Math.PI / 4), dy: (q.g === 'back' ? -1 : 1) * Math.cos(an * Math.PI / 4), ball: bl ? 1 : 0, hand: bl === 2 ? -1 : 1, far: side && bl === 2 ? 1 : 0, five: fv, item: it };
  const ex = it || K.cap || K.glasses ? { back, cap: K.cap || null, glasses: K.glasses || 0, item: it && !(back && it !== 'cart') ? CARRY[it] : null } : back ? { back: true } : null;
  W = 56; CX = 28; TOP = 4;
  try {
    const fit = K.fit || fitFor(L, K), b = side ? personSide(L, fit, slid ? slideS(Q) : runS(Q), ex || {}) : person(L, fit, slid ? slideP(Q) : runP(Q), ex), d = new Uint8ClampedArray(b.w * b.h * 4);
    for (let i = 0; i < b.a.length; i++) { const v = b.a[i]; if (v >= 0) { d[i * 4] = v >> 16 & 255; d[i * 4 + 1] = v >> 8 & 255; d[i * 4 + 2] = v & 255; d[i * 4 + 3] = 255; } }
    c = { w: b.w, h: b.h, img: new ImageData(d, b.w, b.h), near: side || slid ? 0 : NEAR };
  } catch (e) { if (typeof console !== 'undefined') console.warn('HR.Sprites.gait', e); c = null; }
  finally { W = 40; CX = 20; TOP = 0; }
  if (!c) return null;
  if (gmap.size > GMAX) gmap.delete(gmap.keys().next().value);
  gmap.set(key, c); return c;
}

// ---------------------------------------------------------------- v94 finishing (Shine: "go from the drive to him in momentum
// taking the two steps and a medium scooping the ball into the basket or even off the glass")
// A finish used to be four drawings (a squat, a jump). Now it is one movement worked out from the body, like the drive it comes
// out of: he picks the ball up on the run, takes his last steps on the same legs, goes up off the inside foot with the other
// knee driving, and the arm carries the ball to wherever this finish lets it go. The engine gives the moment:
//   st   0 on the floor   1 going up (r 0..1, 1 = the ball leaves his hand)   2 after it (r 0..1, 1 = he lands)
//        3 hanging on the rim (r = how far his legs have swung)              4 the landing (r 0..1, back up out of it)
//   ph   where he is in his steps: his own right foot lands at 0 (as the stride)      s   0..1 how far the ball has come up into his hands
//   hand 1 finishes with his right, -1 his left            two   up off both feet (under the rim, no run-up)
//   k    which finish (FIN below)         lean -1..1 toward his own right (the euro step)
// The arms, in arm lengths from their own shoulder: forward, up, out. s: the hand that finishes, g: the other one. t is the
// time going up; past 1 it is the way down. b: where the ball is (0 the finishing hand, 1 between both hands).
const FIN = {
  layup: { s: [[0, 0.5, -0.12, -0.1], [0.45, 0.42, 0.55, 0], [1, 0.36, 0.98, 0], [1.35, 0.42, 0.9, 0.05], [1.7, 0.45, 0.35, 0.15], [2, 0.3, -0.45, 0.32]], g: [[0, 0.5, -0.12, -0.25], [0.5, 0.5, 0.3, 0.1], [1, 0.45, 0.05, 0.3], [2, 0.3, -0.45, 0.35]], b: 0.55, face: 'focus' },
  scoop: { s: [[0, 0.35, -0.7, 0.15], [0.4, 0.8, -0.4, 0.2], [0.75, 0.95, 0.15, 0.15], [1, 0.8, 0.62, 0.1], [1.35, 0.55, 0.88, 0.1], [1.7, 0.45, 0.35, 0.2], [2, 0.3, -0.45, 0.32]], g: [[0, 0.45, -0.45, 0], [0.4, 0.55, 0.05, 0.25], [1, 0.4, 0.1, 0.4], [2, 0.25, -0.5, 0.4]], b: 0.3, palm: 1, face: 'focus' },
  revlay: { s: [[0, 0.45, -0.3, -0.05], [0.45, 0.45, 0.45, 0], [0.8, 0.1, 0.95, 0], [1, -0.22, 0.98, 0], [1.35, -0.4, 0.85, 0.05], [1.7, 0.1, 0.35, 0.2], [2, 0.25, -0.45, 0.32]], g: [[0, 0.45, -0.3, -0.2], [0.5, 0.5, 0.2, 0.15], [1, 0.4, -0.1, 0.35], [2, 0.3, -0.45, 0.35]], b: 0.5, hd: -1, face: 'focus' },
  hook: { s: [[0, 0.3, -0.3, 0.1], [0.45, 0.05, 0.1, 0.8], [0.8, 0, 0.75, 0.55], [1, 0.1, 1, 0.05], [1.35, 0.3, 0.9, -0.1], [1.7, 0.4, 0.35, 0.1], [2, 0.3, -0.45, 0.32]], g: [[0, 0.45, -0.2, 0], [0.5, 0.45, 0.25, 0.3], [1, 0.4, 0.1, 0.45], [2, 0.25, -0.5, 0.35]], b: 0.35, face: 'focus' },
  // dunks: the ball gets up over the rim and is put down through it
  dunk: { s: [[0, 0.45, -0.1, -0.1], [0.5, -0.05, 0.9, 0.15], [0.8, 0.1, 1, 0.05], [1, 0.42, 0.95, 0]], g: [[0, 0.45, -0.1, -0.2], [0.4, 0.5, 0.45, 0.15], [1, 0.4, 0.1, 0.5]], b: 0.4 },
  dunk2: { both: 1, s: [[0, 0.45, -0.1, -0.15], [0.55, 0.05, 0.95, -0.1], [0.8, 0, 1, -0.1], [1, 0.42, 0.93, -0.12]], b: 1 },
  dunkweak: { both: 1, s: [[0, 0.45, -0.1, -0.15], [0.55, 0.3, 0.8, -0.12], [1, 0.42, 0.95, -0.12]], b: 1 },
  tomahawk: { s: [[0, 0.4, -0.2, -0.05], [0.35, 0.1, 0.6, 0.25], [0.65, -0.55, 0.75, 0.25], [0.85, -0.2, 1, 0.1], [1, 0.45, 0.93, 0]], g: [[0, 0.45, -0.2, -0.2], [0.35, 0.6, 0.35, 0.2], [1, 0.45, 0, 0.55]], b: 0.25 },
  windmill: { s: [[0, 0.45, -0.3, 0], [0.25, 0.15, -0.9, 0.15], [0.45, -0.7, -0.45, 0.3], [0.65, -0.75, 0.4, 0.3], [0.85, -0.2, 1, 0.1], [1, 0.45, 0.93, 0]], g: [[0, 0.45, -0.25, -0.15], [0.3, 0.6, 0.1, 0.3], [1, 0.4, 0.05, 0.6]], b: 0.2 },
  dunkrev: { both: 1, s: [[0, 0.45, -0.1, -0.15], [0.45, 0.35, 0.75, -0.1], [0.75, 0, 1, -0.1], [1, -0.4, 0.92, -0.12]], b: 1, hd: -2 },
  poster: { s: [[0, 0.4, -0.15, -0.05], [0.35, 0, 0.8, 0.25], [0.7, -0.4, 0.92, 0.2], [0.88, 0, 1, 0.05], [1, 0.45, 0.95, 0]], g: [[0, 0.45, -0.15, -0.2], [0.35, 0.7, 0.2, 0.2], [1, 0.75, 0.05, 0.25]], b: 0.25, knee: 1 }
};
FIN.euro = FIN.layup;
// v113 (Shine: "add more for flashy dunks, tomahawks, 360s windmills, and posters"). bt: where the ball is over time when it
// changes hands (0 the finishing hand, 1 between both, 2 the other one). legs: the shape his legs make at the top, in leg
// lengths [the knee he drives: ahead, down, the leg he went up off: ahead, down]. arch: how far his chest leans (back is minus) on the way up.
// A spin is the engine turning him round.
Object.assign(FIN, {
  // both hands, the ball cocked right behind his head
  toma2: { both: 1, s: [[0, 0.45, -0.1, -0.15], [0.3, 0.35, 0.7, -0.1], [0.6, -0.42, 0.72, -0.05], [0.8, -0.3, 0.92, -0.08], [1, 0.45, 0.92, -0.12]], b: 1, legs: [0.3, 0.6, -0.5, 0.62], arch: [[0, 0], [0.6, -3.4], [0.8, -2], [1, 2]] },
  // up with it, down to the waist and up again
  clutch: { both: 1, s: [[0, 0.45, -0.1, -0.15], [0.28, 0.35, 0.72, -0.1], [0.55, 0.5, -0.4, -0.15], [0.8, 0.2, 0.92, -0.1], [1, 0.42, 0.93, -0.12]], b: 1, legs: [0.42, 0.45, -0.3, 0.6], arch: [[0, 0], [0.55, 2.4], [0.8, -1], [1, 1]] },
  // the glide from way out: the ball held up behind him in one hand, legs wide open
  glide: { s: [[0, 0.4, -0.2, -0.05], [0.25, 0.1, 0.55, 0.25], [0.45, -0.35, 0.85, 0.2], [0.8, -0.3, 0.95, 0.15], [1, 0.48, 0.92, 0]], g: [[0, 0.45, -0.2, -0.2], [0.3, 0.65, 0.2, 0.25], [0.8, 0.6, -0.15, 0.5], [1, 0.4, -0.1, 0.5]], b: 0.25, legs: [0.62, 0.42, -0.6, 0.5], arch: [[0, 0], [0.4, 1.5], [0.75, -1.5], [1, 2]] },
  // cupped against the forearm, rocked down past the hip and up over the top
  cradle: { s: [[0, 0.5, -0.2, -0.2], [0.22, 0.4, 0.5, 0.1], [0.45, -0.1, -0.2, 0.6], [0.62, -0.6, -0.25, 0.4], [0.82, -0.35, 0.85, 0.25], [1, 0.45, 0.93, 0]], g: [[0, 0.45, -0.2, -0.2], [0.3, 0.55, 0.3, 0.2], [1, 0.4, 0, 0.65]], b: 0.3, legs: [0.4, 0.42, -0.45, 0.56], arch: [[0, 0], [0.62, -2], [0.85, -2], [1, 1.5]] },
  // between the legs: under the knee from one hand to the other, then up and in
  btl: { s: [[0, 0.45, -0.3, -0.05], [0.28, 0.4, -0.7, 0.05], [0.46, 0.45, -0.98, -0.05], [0.6, 0.05, -0.55, 0.3], [0.72, -0.45, 0.3, 0.35], [0.86, -0.25, 0.95, 0.15], [1, 0.45, 0.93, 0]], g: [[0, 0.45, -0.3, -0.15], [0.28, 0.6, -0.65, 0.1], [0.44, 0.5, -0.98, -0.05], [0.62, 0.55, -0.2, 0.3], [1, 0.4, 0.05, 0.6]], b: 0.6, bt: [[0, 1], [0.2, 2], [0.42, 2], [0.5, 0], [1, 0]], legs: [0.5, 0.2, -0.25, 0.72], arch: [[0, 0], [0.42, 4], [0.7, -1.5], [1, 1.5]] },
  // all the way round in the air, then thrown down
  spin360: { s: [[0, 0.42, -0.15, -0.1], [0.3, 0.4, 0.15, -0.05], [0.6, 0.2, 0.55, 0.15], [0.82, -0.2, 0.98, 0.12], [1, 0.45, 0.93, 0]], g: [[0, 0.45, -0.15, -0.2], [0.3, 0.42, 0.12, -0.15], [0.62, 0.45, 0.25, 0.2], [1, 0.4, 0.05, 0.6]], b: 0.5, legs: [0.36, 0.5, -0.3, 0.6] },
  // the same turn with the ball going round as well
  spinmill: { s: [[0, 0.45, -0.3, 0], [0.25, 0.2, -0.85, 0.2], [0.45, -0.55, -0.45, 0.4], [0.65, -0.65, 0.4, 0.35], [0.85, -0.2, 1, 0.1], [1, 0.45, 0.93, 0]], g: [[0, 0.45, -0.25, -0.15], [0.3, 0.55, 0.1, 0.25], [1, 0.4, 0.05, 0.6]], b: 0.2, legs: [0.4, 0.46, -0.4, 0.6] },
  // over somebody: both hands and a knee in his chest, or the ball cocked back behind one ear
  poster2: { both: 1, s: [[0, 0.45, -0.1, -0.15], [0.35, 0.1, 0.85, -0.05], [0.65, -0.4, 0.85, -0.05], [0.85, -0.15, 1, -0.1], [1, 0.45, 0.93, -0.12]], b: 1, knee: 1, legs: [0.55, 0.3, -0.45, 0.62], arch: [[0, 0], [0.62, -3], [0.82, -2], [1, 2.6]] },
  posthawk: { s: [[0, 0.4, -0.2, -0.05], [0.3, 0.05, 0.65, 0.3], [0.62, -0.62, 0.72, 0.28], [0.85, -0.25, 1, 0.12], [1, 0.48, 0.92, 0]], g: [[0, 0.45, -0.2, -0.2], [0.35, 0.8, 0.25, 0.15], [0.8, 0.85, 0.1, 0.2], [1, 0.7, 0, 0.35]], b: 0.25, knee: 1, legs: [0.6, 0.34, -0.55, 0.55], arch: [[0, 0], [0.62, -3.6], [0.84, -2], [1, 2.6]] }
});
const DUNKS = { dunk: 1, dunk2: 1, dunkweak: 1, tomahawk: 1, windmill: 1, dunkrev: 1, poster: 1, toma2: 1, clutch: 1, glide: 1, cradle: 1, btl: 1, spin360: 1, spinmill: 1, poster2: 1, posthawk: 1 };
function along(T, t) {
  let i = 0; while (i < T.length - 1 && T[i + 1][0] <= t) i++;
  const a = T[i], b = T[Math.min(i + 1, T.length - 1)], d = b[0] - a[0], u = d > 0 ? clamp((t - a[0]) / d, 0, 1) : 0, k = u * (0.35 + 0.65 * u * (3 - 2 * u));
  return [1, 2, 3].map(j => lerpN(a[j], b[j], Math.min(1, k + (u >= 1 ? 1 : 0))));
}
function onTrack(T, t) { let i = 0; while (i < T.length - 1 && T[i + 1][0] <= t) i++; const a = T[i], b = T[Math.min(i + 1, T.length - 1)], d = b[0] - a[0]; return lerpN(a[1], b[1], d > 0 ? clamp((t - a[0]) / d, 0, 1) : 0); }
// a leg folded to put its foot f ahead of the hip and dn below it
function legTo(D, f, dn) {
  const mx = D.legLen - 0.3, d = Math.hypot(f, dn); if (d > mx) { f *= mx / d; dn *= mx / d; }
  const k = ik([0, 0], [f, dn], D.thighLen, D.shinLen, 1, 1); return { f, dn, kf: k[0], kd: k[1] };
}
const legMix = (D, a, b, u) => legTo(D, lerpN(a.f, b.f, u), lerpN(a.dn, b.dn, u));
// the body at that moment, in the plane he is travelling in: everything both views need
function finBody(D, q) {
  const F = FIN[q.k] || FIN.layup, dunk = !!DUNKS[q.k], si = q.hand < 0 ? 1 : 0, gi = 1 - si, r = q.r || 0, Lg = D.legLen, st = q.st, two = !!q.two;
  const B = { c: 0, tl: 0, lean: 0, hd: F.hd && st > 0 ? F.hd : 0, legs: [], arms: [], ball: null, si, gi, face: F.face || (r > 0.75 || st > 1 ? 'open' : 'focus') };
  const wide = two ? 0.06 * Lg : 0;
  if (st === 0) {
    if (two) {      // no run-up: down on both feet, the ball in tight
      const d = Math.sin(Math.PI * clamp(r, 0, 1) * 0.6) ; B.c = 1 + 3.6 * d; B.lean = 2; B.tl = 1.4 * d;
      B.legs = [legTo(D, wide, Lg - B.c), legTo(D, -wide, Lg - B.c)];
    } else {
      const step = Math.cos(q.ph * 2 * TAU); B.c = 3 + step * 0.9 - 0.8 * q.s; B.lean = 5 - 2.4 * q.s; B.tl = 1;
      B.legs = [0, 1].map(i => legAt(D, q.ph + (i ? 0.5 : 0), 1, Lg - B.c));
    }
  } else {
    // off the floor: the foot he went up off trails and straightens, the other knee drives up; then both come down under him
    const ph = (q.hand < 0 ? 0.5 : 0) + 0.88, T0 = two ? legTo(D, -wide, Lg - 1) : legAt(D, ph + (gi ? 0.5 : 0), 1, Lg - 1), K0 = two ? legTo(D, wide, Lg - 1) : legAt(D, ph + (si ? 0.5 : 0), 1, Lg - 1);
    const u = st === 1 ? sstep(0, 0.4, r) : 1, w = st === 2 ? sstep(0.25, 1, r) : st >= 3 ? 1 : 0;
    const kn = two ? 0.12 : F.knee ? 0.5 : dunk ? 0.4 : 0.36, kd = two ? 0.86 : F.knee ? 0.36 : dunk ? 0.52 : 0.5;
    const lg = F.legs && !two ? F.legs : null;
    let T1 = lg ? legTo(D, lg[2] * Lg, lg[3] * Lg) : dunk ? legTo(D, -0.34 * Lg, 0.76 * Lg) : legTo(D, -0.2 * Lg, 0.96 * Lg), K1 = lg ? legTo(D, lg[0] * Lg, lg[1] * Lg) : legTo(D, kn * Lg * 0.9, kd * Lg);
    let T = legMix(D, T0, T1, u), K = legMix(D, K0, K1, u);
    if (st === 2) { T = legMix(D, T1, legTo(D, -0.05 * Lg, Lg), w); K = legMix(D, K1, legTo(D, 0.16 * Lg, 0.97 * Lg), w); }
    if (st === 3) { const sw = r * Lg; T = legTo(D, sw * 0.55 - 0.08 * Lg, 0.9 * Lg); K = legTo(D, sw * 0.62 + 0.1 * Lg, 0.8 * Lg); }   // on the rim: his legs carry on under it and come back
    if (st === 4) { const d = Math.sin(Math.PI * clamp(0.25 + 0.75 * r, 0, 1)); B.c = 4 * d; B.lean = 3 * d; B.tl = d; T = legTo(D, -0.1 * Lg, Lg - B.c); K = legTo(D, 0.2 * Lg, Lg - B.c); }
    else { B.c = st === 1 ? lerpN(1, -1, u) : st === 2 ? lerpN(-1, 0, w) : -1; B.lean = st === 1 ? lerpN(2.6, dunk ? -0.6 : 0, u) + (dunk ? 3.2 * sstep(0.8, 1, r) : 0) : st === 2 ? (dunk ? 2.6 * (1 - w) : 0) + w : lerpN(1.5, -3, clamp(r + 0.3, 0, 1)); }
    if (F.arch && st === 1) B.lean += onTrack(F.arch, r);
    B.legs[si] = K; B.legs[gi] = T;
  }
  // the arms
  const t = st === 1 ? r : st === 2 ? 1 + r : st === 3 ? 1 : st === 4 ? 2 : 0, S0 = along(F.s, 0), G0 = F.both ? S0 : along(F.g, 0);
  let S, G;
  if (st === 0) {   // off the last dribble into both hands, across the front of him (away from anybody reaching) and up on the side he finishes
    const s = two ? 1 : q.s, H0 = [0.45, -0.75, 0.32], M = [0.52, -0.5, -0.22], u = sstep(0, 0.45, s), w = sstep(0.45, 1, s);
    S = [0, 1, 2].map(j => lerpN(lerpN(H0[j], M[j], u), S0[j], w));
    G = [0, 1, 2].map(j => lerpN(lerpN([0.1, -0.7, 0.35][j], [0.52, -0.5, -0.05][j], u), G0[j], w));
    B.ball = { b: lerpN(0.1, F.b, u) };
  } else {
    S = along(F.s, dunk ? Math.min(t, 1) : t); G = F.both ? S.slice() : along(F.g, dunk ? Math.min(t, 1) : t);
    if (st === 1) B.ball = { b: F.bt ? onTrack(F.bt, r) : F.b * (F.both ? 1 : 1 - sstep(0.15, 0.6, r)) };
    if (dunk && (st === 2 || st === 4)) { const w = st === 4 ? 1 : sstep(0.05, 0.8, r), dn = [0.28, -0.5, 0.34]; S = S.map((v, j) => lerpN(v, dn[j], w)); G = G.map((v, j) => lerpN(v, dn[j], w)); }
    if (st === 3) { S = [q.k === 'dunkrev' ? -0.3 : 0.4, 1, F.both ? -0.05 : 0]; G = F.both ? S.slice() : [0.3, 0.2 - 0.3 * r, 0.45]; }
  }
  // reaching all the way up: the shoulder comes up with the arm, so the hand gets to where the engine has it (his height off the floor)
  B.rise = st === 0 || st === 4 ? 0 : st === 1 ? sstep(0.35, 0.95, r) : st === 2 ? 1 - sstep(0, 0.6, r) : 1;
  B.arms[si] = S; B.arms[gi] = G; B.up = 0;
  return B;
}
// how long his arm is when it is stretched right up: the hand gets to the top line of his picture (as tall as he is listed)
function finArm(D, B) { const full = D.shY + 0.5 + D.armW / 2 - 1 - TOP - 1; return lerpN(D.armLen, Math.max(D.armLen, full), B.rise); }
function finP(q) {
  return (D, bk) => {
    const back = !!bk, ud = back ? 1 : -1, n = Math.hypot(q.dx, q.dy) || 1, dx = q.dx / n, dy = q.dy / n, ady = Math.abs(dy), B = finBody(D, q), A = D.armLen = finArm(D, B);
    const L = q.lean || 0, base = 0.5 * D.legLen * ady * TILT, oy = Math.round(B.c - base), tl = Math.round(B.tl + ady * Math.max(0, B.lean) * 0.22), x = Math.round(-dx * B.lean - L * 7), hxs = Math.round(-dx * 0.6 - L * 3);
    const P = { c: oy, tl, hd: Math.round(B.hd + ady * Math.max(0, B.lean) * 0.3), x, hx: hxs, hdx: Math.round(-dx * Math.max(0, B.lean) * 0.3 - L * 1.5), f: B.face, fx: [0, 0], lift: [0, 0], kp: [null, null], sole: [0, 0], tilt: L * 0.11, near: base / TILT };
    B.legs.forEach((g, i) => {
      const s = i ? 1 : -1, hipX = CX + hxs + s * D.hx, up = v => v * dy * TILT * ud, sp = q.two || q.st > 1 ? D.hx * 0.7 : 1.4 + D.wx * 0.25;
      const ax = CX - g.f * dx + s * sp * ady + s * 0.6, ay = D.hipY + oy + g.dn - up(g.f);
      P.fx[i] = s * (ax - hipX); P.lift[i] = Math.max(0, D.ankleY - ay);
      P.kp[i] = [lerpN(0, ax - hipX, 0.42) - (g.kf - g.f * 0.47) * dx, g.kd - up(g.kf)];
      P.sole[i] = back && dy > 0.45 && g.f < -0.3 * D.legLen ? 1 : 0;
    });
    const away = i => B.legs[i].f * dy * ud; P.lo = away(0) >= away(1) ? [0, 1] : [1, 0];
    const shY = D.shY + oy + tl + 0.5 + D.armW / 2, hand = B.arms.map((a, i) => {
      const s = i ? 1 : -1; return [CX + x + s * D.sx + s * a[2] * A - a[0] * A * dx, shY - a[1] * A - a[0] * A * dy * TILT * ud];
    });
    P.h = hand.map((h, i) => ({ p: h, l: B.arms[i][1] > 0.75 ? (B.ball && !back ? 'f' : 'm') : B.arms[i][0] * dy > 0.1 || ady < 0.5 ? 'f' : B.arms[i][0] * dy < -0.25 ? 'b' : 'm', fs: 1.08 }));
    if (B.ball) {
      const S = hand[B.si], G = hand[B.gi], up = sstep(-0.35, 0.35, B.arms[B.si][1]), k = B.ball.b * 0.5, bx = lerpN(S[0], G[0], k), by = lerpN(S[1], G[1], k);
      P.ball = { ab: [clamp(Math.round(bx), 5, W - 5), clamp(Math.round(by - (FIN[q.k] && FIN[q.k].palm ? 4 : lerpN(-2.5, 4.5, up))), 5, D.H - 5)], dep: B.arms[B.si][0] < -0.3 && B.arms[B.si][1] < 0.7 ? -1 : 0 };
      if (B.ball.b >= 0.5 && B.ball.b <= 1.5) { const w = Math.abs(S[0] - P.ball.ab[0]); P.h.forEach((h, i) => { const s = i ? 1 : -1; if (w < 5 || (FIN[q.k] && FIN[q.k].both && q.st === 1)) h.p[0] = lerpN(h.p[0], P.ball.ab[0] + s * 4, Math.min(1, B.ball.b)); }); }
    }
    return P;
  };
}
// the same in profile, going screen-right
function finS(q) {
  return (D) => {
    const B = finBody(D, q), A = D.armLen = finArm(D, B), oy = Math.round(B.c), lean = Math.round(B.lean), tl = Math.round(B.tl), ord = [q.near ? 1 - B.si : B.si, q.near ? B.si : 1 - B.si];   // [far, near]; near: the finishing hand is on the camera's side
    const shY = D.shY + oy + tl + 0.5 + D.armW / 2, cx = 26, side = a => [a[0], -a[1]];
    const P = { cx, c: oy, lean, tl, hd: B.hd < 0 ? 0 : 1, hdx: B.lean > 2 ? 1 : 0, ft: ord.map(i => [B.legs[i].f, D.ankleY - (D.hipY + oy + B.legs[i].dn)]), kp: ord.map(i => [B.legs[i].kf, B.legs[i].kd]), ah: ord.map(i => side(B.arms[i])) };
    if (B.ball) {
      const S = B.arms[B.si], G = B.arms[B.gi], k = B.ball.b * 0.5, up = sstep(-0.35, 0.35, S[1]);
      P.ball = { at: [lean + lerpN(S[0], G[0], k) * A + (up < 0.5 ? 1 : 0), shY - lerpN(S[1], G[1], k) * A - (FIN[q.k] && FIN[q.k].palm ? 4 : lerpN(-2.5, 4.5, up))], far: (B.ball.b > 1.5 ? !q.near : q.near) ? 0 : 1 };
    }
    return P;
  };
}
const FQ = 10;
function finish(look, kit, q, view) {
  let pre = look && typeof look === 'object' ? hpre.get(look) : null, L, K;
  if (!pre || pre.kit !== kit) { L = normLook(look); K = normKit(kit); pre = { kit, L, K, key: JSON.stringify([L, K]) }; if (look && typeof look === 'object') hpre.set(look, pre); }
  L = pre.L; K = pre.K;
  const side = view === 's', back = view === 'b', st = q.st | 0, an = side ? 0 : Math.round(Math.atan2(q.dx, q.dy) / (Math.PI / 12));
  const Q = { k: FIN[q.k] ? q.k : 'layup', st, hand: q.hand < 0 ? -1 : 1, two: q.two ? 1 : 0, near: q.near ? 1 : 0, ph: st ? 0 : md(Math.floor(md(q.ph || 0, 1) * SQ), SQ) / SQ, s: st ? 0 : Math.round(clamp(q.s || 0, 0, 1) * 8) / 8,
    r: st === 3 ? Math.round(clamp(q.r, -1, 1) * 6) / 6 : Math.round(clamp(q.r || 0, 0, 1) * FQ) / FQ, lean: side ? 0 : Math.round(clamp(q.lean || 0, -1, 1) * 5) / 5, dx: Math.sin(an * Math.PI / 12), dy: Math.cos(an * Math.PI / 12) };
  const key = pre.key + 'F' + view + [Q.k, st, Q.hand, Q.two, Q.ph, Q.s, Q.r].join() + (side ? ',' + Q.near : ',' + an + ',' + Q.lean);
  let c = hcache.get(key);
  if (c) { hcache.delete(key); hcache.set(key, c); return c; }
  W = 56; CX = 28; TOP = 16;
  try { const fit = fitFor(L, K); c = toCanvas(side ? personSide(L, fit, finS(Q), {}) : person(L, fit, finP(Q), back ? { back: true } : null)); c.near = side ? 0 : NEAR; }
  catch (e) { if (typeof console !== 'undefined') console.warn('HR.Sprites.finish', e); c = null; }
  finally { W = 40; CX = 20; TOP = 0; }
  if (!c) return null;
  if (hcache.size > 700) hcache.delete(hcache.keys().next().value);
  hcache.set(key, c); return c;
}

// ---------------------------------------------------------------- v128 the jumpshot (Shine: "smoother more realistic jumpshot
// animation and make it look more realistic when shooting off the run ... their legs more turned and out")
// It was four drawings, and a shot on the run was the same four sliding sideways. Now it is one movement worked out from the
// body: down into the dip, up through his legs into the set point over the shooting shoulder, off the fingertips at the top,
// the wrist through, down on both feet, and the hands come down. On the run the last two steps are the plant: the back foot,
// then the lead foot out in front of him, hips still turned the way he was going while his shoulders square up; in the air
// that lead leg kicks out ahead of him, the other one trails behind it bent, his chest stays back over them, and he lands
// lead foot first. Every joint is a point in space and is turned to whichever side the camera is on.
//   tl / ta  where his legs / his arms are in it, in seconds of a usual jumper: 0 the ball comes up, 0.24 he leaves the floor,
//            0.52 it leaves his hand, 0.76 he lands, 1.32 his hands are down (two clocks: it can be let go early or late)
//   run      how much floor he covers in the gather, in leg lengths (0 standing still)      go    the way he is travelling
//   face     the way he is facing. Both are angles on the screen: 0 straight away from the camera, a quarter turn = to the right
//   back     a fadeaway: up off a push backwards, the knee on his shooting side up          ft    a free throw: he stays on the floor
//   drib     it came off the dribble: 1 out of his right hand, -1 his left, 0 a catch       first the foot he plants first (0 his right)
//   ball     it is still in his hands
const JT = { up: 0.24, rel: 0.52, land: 0.76, end: 1.32 };
// a smooth line through [time, value, ...] points: no corner at any of them, and it never swings past one
function flow(K, t) {
  const n = K.length, w = K[0].length - 1, one = w === 1; if (t <= K[0][0]) return one ? K[0][1] : K[0].slice(1); if (t >= K[n - 1][0]) return one ? K[n - 1][1] : K[n - 1].slice(1);
  let i = 0; while (K[i + 1][0] < t) i++;
  const a = K[i], b = K[i + 1], z = K[i - 1], y = K[i + 2], h = b[0] - a[0], u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u, o = [];
  for (let j = 1; j <= w; j++) {
    const s = (b[j] - a[j]) / h, sa = z ? (a[j] - z[j]) / (a[0] - z[0]) : 0, sb = y ? (y[j] - b[j]) / (y[0] - b[0]) : 0;
    const ma = sa * s > 0 ? 2 * sa * s / (sa + s) : 0, mb = sb * s > 0 ? 2 * sb * s / (sb + s) : 0;
    o.push((2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * h * ma + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * mb);
  }
  return one ? o[0] : o;
}
// two bones in space: the joint between them, bending toward pole
function joint3(T, l1, l2, pole) {
  let d = Math.hypot(T[0], T[1], T[2]) || 1e-3; const n = [T[0] / d, T[1] / d, T[2] / d]; d = clamp(d, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.001);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), k = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2], p = [0, 1, 2].map(j => pole[j] - k * n[j]), pl = Math.hypot(p[0], p[1], p[2]) || 1e-3;
  return [0, 1, 2].map(j => n[j] * a + p[j] / pl * h);
}
const JUMP = {
  // how far his hips are down (px on an average leg): the dip, up through the floor, soft on the landing
  c: [[0, 2], [0.1, 5.8], [0.17, 3.8], [0.24, -0.6], [0.36, -1], [0.62, -0.8], [0.76, 0.2], [0.85, 4.4], [1, 2], [1.15, 1.2], [1.32, 1.4]],
  cRun: [[0, 2.6], [0.08, 4.4], [0.15, 5.6], [0.24, 0], [0.36, -1], [0.62, -0.6], [0.76, 0.8], [0.87, 5], [1.04, 2.6], [1.18, 1.4], [1.32, 1.4]],
  cFt: [[0, 1], [0.1, 3.6], [0.2, 2], [0.36, -0.6], [0.52, -1.2], [0.8, -1], [1, 0], [1.32, 0.6]],
  // his shoulders ahead of his hips, px: along the way he faces standing still, along the way he is going on the run
  lean: [[0, 1.4], [0.1, 3.4], [0.24, 0.8], [0.4, -0.4], [0.6, -0.4], [0.76, 0.6], [0.86, 2.2], [1.05, 0.8], [1.32, 0.8]],
  leanRun: [[0, 3], [0.1, -1], [0.17, -2.2], [0.3, -1.8], [0.46, -2.2], [0.62, -1.6], [0.76, 0], [0.88, 1.6], [1.08, 0.4], [1.32, 0]],
  leanBack: [[0, 0.5], [0.12, 0], [0.24, 3], [0.42, 5.4], [0.6, 5.6], [0.76, 3.4], [0.88, 0.6], [1.08, 0], [1.32, 0]],
  // the feet, in leg lengths from the middle of his hips: how far ahead (the way he faces), how high. Right, then left
  feet: [[[0, 0.06, 0], [0.24, 0.05, 0.07], [0.4, 0.06, 0.08], [0.56, 0.13, 0.08], [0.76, 0.17, 0], [1.32, 0.09, 0]], [[0, -0.05, 0], [0.24, -0.07, 0.07], [0.4, -0.1, 0.13], [0.56, 0, 0.12], [0.76, 0.06, 0], [1.32, -0.05, 0]]],
  feetFt: [[[0, 0.06, 0], [0.2, 0.06, 0], [0.38, 0.06, 0.07], [0.8, 0.06, 0.07], [1.05, 0.06, 0], [1.32, 0.06, 0]], [[0, -0.05, 0], [0.2, -0.05, 0], [0.38, -0.05, 0.07], [0.8, -0.05, 0.07], [1.05, -0.05, 0], [1.32, -0.05, 0]]],
  // a fade: he pushes off, the right knee comes up and out toward the rim, the left leg hangs long under it
  feetBack: [[[0, 0.1, 0], [0.12, 0.22, 0.04], [0.24, 0.26, 0.14], [0.42, 0.46, 0.38], [0.6, 0.44, 0.3], [0.76, 0.26, 0.04], [0.86, 0.12, 0], [1.32, 0.09, 0]], [[0, -0.1, 0], [0.12, -0.2, 0.03], [0.24, 0.02, 0.05], [0.42, 0.16, 0.08], [0.6, 0.18, 0.06], [0.76, 0.06, 0], [1.32, -0.05, 0]]],
  // on the run, once he is off the floor: his legs come through together, swinging out the way he was going and back under him to land
  // (v131; ahead = the way he is going). The one he pushed off last is a little ahead, the other is bent and catches up
  sweep: [[0.24, 0], [0.36, 0.11], [0.5, 0.23], [0.62, 0.23], [0.76, 0.13], [0.9, 0.04], [1.05, 0]], leadH: [[0.24, 0.05], [0.36, 0.09], [0.5, 0.13], [0.64, 0.08], [0.76, 0]], trailH: [[0.24, 0.16], [0.34, 0.25], [0.48, 0.23], [0.62, 0.13], [0.76, 0.02], [0.84, 0]],
  // the ball, in arm lengths from between his shoulders: toward his right, out in front, up
  ball: [[0.08, 0.15, 0.5, -0.62], [0.14, 0.22, 0.46, -0.52], [0.24, 0.32, 0.4, 0.1], [0.34, 0.37, 0.32, 0.6], [0.42, 0.38, 0.26, 0.78], [0.52, 0.4, 0.36, 1.18]],
  // from the ball to each hand while he has it: the shooting hand gets round under it, the other stays on the side of it
  handS: [[0, 0.16, -0.08, 0.02], [0.14, 0.12, -0.1, -0.12], [0.3, 0.02, -0.08, -0.22], [0.42, 0, -0.1, -0.21], [0.52, 0, -0.04, -0.22]], handG: [[0, -0.19, 0, 0], [0.42, -0.2, 0.02, 0], [0.47, -0.22, 0.02, -0.06], [0.52, -0.27, 0.02, -0.2]],
  // and after it has gone: the wrist goes through and the arm stays up there until he is down
  armS: [[0.52, 0.41, 0.32, 0.96], [0.6, 0.41, 0.46, 0.88], [0.76, 0.42, 0.5, 0.82], [0.94, 0.44, 0.52, 0.7], [1.1, 0.5, 0.5, 0.02], [1.24, 0.5, 0.36, -0.6], [1.32, 0.5, 0.32, -0.7]],
  armG: [[0.52, 0.14, 0.38, 0.98], [0.62, -0.1, 0.46, 0.74], [0.78, -0.32, 0.5, 0.3], [0.94, -0.48, 0.45, -0.25], [1.12, -0.5, 0.36, -0.62], [1.32, -0.5, 0.32, -0.7]]
};
// everything both views need, turned to the camera: [to the right of the screen, away from the camera, up], px
function jumpBody(D, q) {
  const t = q.tl, a = q.ta, Lg = D.legLen, k = Lg / 23, F = [Math.sin(q.face), Math.cos(q.face)], R = [F[1], -F[0]], G = [Math.sin(q.go), Math.cos(q.go)], cs = F[0] * G[0] + F[1] * G[1], RG = [G[1] * cs, -G[0] * cs];
  const bk = q.back ? 1 : 0, run = q.ft || bk ? 0 : clamp(q.run, 0, 1.3), m = sstep(0.08, 0.75, run) * (1 - sstep(0.9, 1.16, t)), away = sstep(-0.2, -0.75, cs);   // away: drifting backwards, his legs kick out in front of him instead
  const B = { legs: [], arms: [], ball: null };
  B.c = (q.ft ? flow(JUMP.cFt, t) : lerpN(flow(JUMP.c, t), flow(JUMP.cRun, t), m)) * k;
  const l0 = flow(JUMP.lean, t) * (1 - m) * (q.ft ? 0.6 : 1), l1 = flow(JUMP.leanRun, t) * m * lerpN(1, -0.7, away), lb = bk ? -flow(JUMP.leanBack, t) - l0 : 0;
  B.lean = [(F[0] * (l0 + lb) + G[0] * l1) * k, (F[1] * (l0 + lb) + G[1] * l1) * k]; B.fwd = B.lean[0] * F[0] + B.lean[1] * F[1];
  // his hips: turned the way he is going, and coming round under his shoulders
  let yaw = Math.atan2(R[0] * G[0] + R[1] * G[1], cs); yaw = clamp(yaw, -1.4, 1.4) * m * (1 - away) * flow([[0, 1], [0.24, 0.86], [0.38, 0.6], [0.52, 0.36], [0.76, 0.18], [1, 0.04], [1.32, 0]], t);
  const air = t > JT.up && t < JT.land ? Math.sin((t - JT.up) / (JT.land - JT.up) * Math.PI) : 0, on = Math.abs(cs) * m * (1 - away); yaw += (q.first ? 1 : -1) * 0.4 * air * on;   // straight ahead he opens up: his hips turn toward the lead leg and the legs split wide
  const cy = Math.cos(yaw), sy = Math.sin(yaw), HF = [F[0] * cy + R[0] * sy, F[1] * cy + R[1] * sy], HR_ = [HF[1], -HF[0]];
  // the plant: x is how much of the gather's floor he has covered. A foot that is down stays where it landed while he goes over it
  const x = u => run * (1 - Math.exp(-2.2 * u)) / (1 - Math.exp(-2.2 * JT.up)), am = Math.min(1, run / 0.8), leadI = 1 - q.first, st = JUMP[q.ft ? 'feetFt' : bk ? 'feetBack' : 'feet'];
  const footRun = i => {
    const g = Math.min(t, JT.up), T0 = 0.02, T1 = 0.12, fa = 0.4 * am, fb = 0.62 * am, la = fa - (x(JT.up) - x(T0)), lbf = fb - (x(JT.up) - x(T1)); let f, h;
    if (i !== leadI) {        // the first foot down: he runs over it and comes off its toe
      f = g < T0 ? fa : fa - (x(g) - x(T0)); h = g < T0 ? (T0 - g) * 3 : 0.16 * sstep(0.13, 0.24, g) * am;
      if (t > JT.up) { f = la; h = lerpN(0.16 * am, flow(JUMP.trailH, t), sstep(0.24, 0.36, t)); }
    } else {                  // the last one: it comes through from behind and lands out in front of him
      const w = sstep(0, T1, g); f = g < T1 ? lerpN(-0.5 * am, fb, w) : fb - (x(g) - x(T1)); h = g < T1 ? 0.3 * am * (1 - w) + 0.1 * Math.sin(Math.PI * w) : 0.05 * sstep(0.17, 0.24, g);
      if (t > JT.up) { f = lbf; h = flow(JUMP.leadH, t); }
    }
    return [f, h];
  };
  const off = sstep(JT.up, 0.44, t), sw = flow(JUMP.sweep, t) * Math.min(1, 0.4 + 0.6 * am) * lerpN(1, -0.9, away);   // from where each foot left the floor to side by side under his hips
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, hip = [HR_[0] * s * D.hx, HR_[1] * s * D.hx], S = flow(st[i], t), M = footRun(i), w = D.hx + (3.4 - 1.4 * air) * k, wr = 2.4 + 1.2 * air * k * (1 - away), fly = sw + (i === leadI ? 0.07 : -0.07) * (1 - sstep(0.7, 0.95, t));
    const gd = j => lerpN(R[j] * s * w + F[j] * S[0] * Lg, lerpN(G[j] * M[0] * Lg + RG[j] * s * wr, HR_[j] * s * (D.hx + 1.8 * k) + G[j] * fly * Lg, off), m), h = lerpN(S[1], M[1], m) * Lg, v = [gd(0) - hip[0], gd(1) - hip[1], 0], mx = Lg - 0.3;
    let dn = Lg - B.c - h, gl = Math.hypot(v[0], v[1]); if (gl > mx - 2) { v[0] *= (mx - 2) / gl; v[1] *= (mx - 2) / gl; gl = mx - 2; }
    if (Math.hypot(gl, dn) > mx) dn = Math.sqrt(mx * mx - gl * gl); v[2] = -dn;
    const sp = 0.22 * s, po = [HF[0] + HR_[0] * sp, HF[1] + HR_[1] * sp, 0.05], kn = joint3(v, D.thighLen, D.shinLen, po), up = (Lg - B.c - dn) / Lg;
    B.legs.push({ hip, v, kn, h: Lg - B.c - dn, toe: po, dn: clamp((up - 0.025) / 0.05, 0, 1) });
  }
  // the ball and the hands
  const A = D.armLen, sx = D.sx / A, P3 = p => [(R[0] * p[0] + F[0] * p[1]) * A, (R[1] * p[0] + F[1] * p[1]) * A, p[2] * A], add = (p, o) => p.map((v, j) => v + o[j]); let S, G_;
  if (q.ball || a < JT.rel) {   // (let go early: his hands still go up the same way without it)
    const st0 = q.drib ? [0.6 * q.drib, 0.3, -0.98] : [0.1, 0.56, -0.34], b = flow([[0].concat(st0)].concat(JUMP.ball), a), hs = flow(JUMP.handS, a), hg = flow(JUMP.handG, a), late = q.drib ? 1 - sstep(0, 0.09, a) : 0;
    if (q.ball) B.ball = P3(b); S = add(b, hs); G_ = add(b, hg);
    if (q.drib > 0) { S = add(b, [0.04, -0.02, 0.24].map((v, j) => lerpN(hs[j], v, late))); G_ = [-0.5, 0.3, -0.7].map((v, j) => lerpN(G_[j], v, late)); }
    if (q.drib < 0) { G_ = add(b, [-0.04, -0.02, 0.24].map((v, j) => lerpN(hg[j], v, late))); S = [0.5, 0.3, -0.7].map((v, j) => lerpN(S[j], v, late)); }
  } else { S = flow(JUMP.armS, a); G_ = flow(JUMP.armG, a); }
  [S, G_].forEach((p, i) => {
    const s = i ? -1 : 1, d = [p[0] - s * sx, p[1], p[2]], l = Math.hypot(d[0], d[1], d[2]), top = 1.04; if (l > top) for (let j = 0; j < 3; j++) d[j] *= top / l;
    const e = joint3(d, top / 2, top / 2, i ? [-0.45, d[2] < 0 ? -0.5 : 0.25, -0.9] : [0.28, d[2] < 0 ? -0.5 : 0.35, -1]);
    B.arms.push({ h: P3([d[0] + s * sx, d[1], d[2]]), sh: P3([s * sx, 0, 0]), e: P3([e[0], e[1], e[2]]), f: d[1], u: d[2] });
  });
  B.face = 'focus'; B.hd = 1;   // v133 his head stays put on his shoulders the whole way through, the distance he carries it at when he dribbles (it was up a pixel in v128, sunk three in v131)
  return B;
}
const jumpP = q => (D, back) => frontOf(D, jumpBody(D, q), q.face, back), jumpS = q => D => sideOf(D, jumpBody(D, q), q.fl);
// a body worked out in space, seen from the front or from behind (face: the way his chest points on the screen)
function frontOf(D, B, face, back) {
  const mx = back ? -1 : 1, cf = Math.abs(Math.cos(face)), fw = Math.max(0, B.fwd), k = D.legLen / 23;
  const under = B.legs.map(l => -(l.hip[1] + l.v[1]) * TILT - l.h), base = Math.max(0, under[0], under[1]), oy = Math.round(B.c - base), lx = mx * B.lean[0], x = Math.round(lx * 0.62), hxs = Math.round(-lx * 0.38), tl = Math.round(fw * 0.3 * cf);
  const P = { c: oy, tl, hd: B.hd, x, hx: hxs, hdx: Math.round(lx * 0.1), f: B.face, fx: [0, 0], lift: [0, 0], kp: [null, null], hp: [0, 0], toe: [null, null], near: (B.c - oy) / TILT };
  B.legs.forEach((l, i) => {
    const s = i ? 1 : -1, hd = lerpN(s * D.hx, mx * l.hip[0], 0.7), hipX = CX + hxs + hd, ax = CX + hxs + mx * (l.hip[0] + l.v[0]), ay = D.hipY + oy - l.v[2] - (l.hip[1] + l.v[1]) * TILT;
    P.hp[i] = hd; P.fx[i] = s * (ax - hipX); P.lift[i] = Math.max(0, D.ankleY - ay); P.kp[i] = [mx * (l.hip[0] + l.kn[0]) - hd, -l.kn[2] - (l.hip[1] + l.kn[1]) * TILT];
    const tx = mx * l.toe[0]; P.toe[i] = { d: Math.abs(tx) > 0.62 ? (tx > 0 ? 1 : -1) : 0, dn: l.dn, aw: l.toe[1] > 0 };
  });
  const dep = i => B.legs[i].hip[1] + B.legs[i].v[1] * 0.6 + B.legs[i].kn[1] * 0.4; P.lo = Math.abs(dep(0) - dep(1)) < 1 ? null : dep(0) > dep(1) ? [0, 1] : [1, 0];
  const tn = Math.sin(face) * (back ? 1 : -1), ns = P.narrow = 2 * Math.round(Math.abs(tn) * D.tw * 0.1), SX = D.sx - ns / 2; P.turn = tn;   // v131 part way round to the rim: a narrower chest, the number sliding round it
  const shY = D.shY + oy + tl + 0.5 + D.armW / 2, at = v => [CX + x + mx * v[0], shY - v[2] - v[1] * TILT];
  P.h = B.arms.map((h, i) => {
    const s = i ? 1 : -1, sh = [CX + x + s * SX, shY], ts = at(h.sh), p = at(h.h), gap = [sh[0] - ts[0], sh[1] - ts[1]], e = [ts[0] + mx * h.e[0] + gap[0] * 0.6, ts[1] - h.e[2] - h.e[1] * TILT + gap[1] * 0.6];
    return { p, e, l: h.f > 0.12 ? 'f' : h.f < -0.2 && h.u < 0.3 ? 'b' : 'm' };
  });
  if (B.ball) { const b = at(B.ball); P.ball = { ab: [clamp(Math.round(b[0]), 5, W - 5), clamp(Math.round(b[1]), 5, D.H - 5)], dep: B.behind ? -1 : back ? 1 : 0 }; }
  return P;
}
// the same in profile. fl: 1 he is facing the right of the screen, -1 the left (drawn to the right either way, the scene turns it)
function sideOf(D, B, fl) {
  const near = fl > 0 ? 0 : 1, ord = [1 - near, near], oyf = B.c, under = B.legs.map(l => -(l.hip[1] + l.v[1]) * TILT - l.h), base = Math.max(0, under[0], under[1]), oy = Math.round(oyf - base), lean = Math.round(fl * B.lean[0]), tl = Math.round(Math.max(0, B.fwd) * 0.2), cx = CX - 2;
  const P = { cx, c: oy, lean, tl, hd: B.hd, hdx: B.fwd > 2 ? 1 : 0, near: (B.c - oy) / TILT, ft: ord.map(i => { const l = B.legs[i]; return [fl * (l.hip[0] + l.v[0]), D.ankleY - (D.hipY + oy - l.v[2] - (l.hip[1] + l.v[1]) * TILT)]; }),
    kp: ord.map(i => { const l = B.legs[i]; return [fl * (l.hip[0] + l.kn[0]), -l.kn[2] - (l.hip[1] + l.kn[1]) * TILT]; }), toe: ord.map(i => { const tx = fl * B.legs[i].toe[0]; return { d: Math.abs(tx) > 0.5 ? (tx > 0 ? 1 : -1) : 0, dn: B.legs[i].dn, aw: B.legs[i].toe[1] > 0 }; }) };
  const A = D.armLen, dn = v => (-v[2] - v[1] * TILT) / A; P.ah = ord.map(i => [fl * B.arms[i].h[0] / A, dn(B.arms[i].h) + B.arms[i].sh[1] * TILT / A]); P.ep = ord.map(i => [fl * B.arms[i].e[0], -B.arms[i].e[2] - B.arms[i].e[1] * TILT]);
  if (B.ball) P.ball = { at: [lean + fl * B.ball[0], D.shY + oy + tl + 0.5 + D.armW / 2 - B.ball[2] - B.ball[1] * TILT * 0.4], far: near === 0 ? 0 : 1 };
  return P;
}
const JF = 60;   // pictures a second
// q as above (face and go in radians). view 'f' | 'b' | 's'. Plain pixels, like the gaits: { w, h, img, near }
function jumper(look, kit, q, view) {
  if (!look || typeof look !== 'object') return null;
  const pre = gaitPre(look, kit), side = view === 's', back = view === 'b', A15 = Math.PI / 12, run = Math.round(clamp(q.run || 0, 0, 1.3) * 5) / 5, fl = q.fl < 0 ? -1 : 1, on = q.ball ? 1 : 0;
  const tl = Math.round(clamp(q.tl, 0, JT.end) * JF), ta = Math.round(clamp(q.ta, 0, JT.end) * JF), fa = side ? fl * clamp(Math.round(fl * q.face / A15), 3, 9) : Math.round(q.face / A15), go = run ? Math.round(q.go / A15) : 0, dr = q.drib > 0 ? 1 : q.drib < 0 ? -1 : 0;
  const key = pre.key + 'J' + view + [tl, ta, fa, go, run, q.back ? 1 : 0, q.ft ? 1 : 0, dr, q.first ? 1 : 0, on].join();
  let c = hcache.get(key);
  if (c) { hcache.delete(key); hcache.set(key, c); return c; }
  W = 64; CX = 32; TOP = 26;
  try {
    const Q = { tl: tl / JF, ta: ta / JF, face: fa * A15, go: go * A15, run, back: q.back, ft: q.ft, drib: dr, first: q.first ? 1 : 0, ball: on, fl }, fit = pre.K.fit || fitFor(pre.L, pre.K);
    const b = side ? personSide(pre.L, fit, jumpS(Q), {}) : person(pre.L, fit, jumpP(Q), back ? { back: true } : null), d = new Uint8ClampedArray(b.w * b.h * 4);
    for (let i = 0; i < b.a.length; i++) { const v = b.a[i]; if (v >= 0) { d[i * 4] = v >> 16 & 255; d[i * 4 + 1] = v >> 8 & 255; d[i * 4 + 2] = v & 255; d[i * 4 + 3] = 255; } }
    c = { w: b.w, h: b.h, img: new ImageData(d, b.w, b.h), near: NEAR };
  } catch (e) { if (typeof console !== 'undefined') console.warn('HR.Sprites.jumper', e); c = null; }
  finally { W = 40; CX = 20; TOP = 0; }
  if (!c) return null;
  if (hcache.size > 700) hcache.delete(hcache.keys().next().value);
  hcache.set(key, c); return c;
}

// ---------------------------------------------------------------- v134 everything else he does (Shine: "make fancy passes ... no looks
// behind the backs and one hand passes", then blocks, rebounds, stances, the post, steals). These were two to four drawings each.
// Now every one of them is one movement in space on the same body as the jumpshot: a few moments of it are set down here, the rest is
// worked out between them, and his legs keep running underneath it when he is on the move.
//   A moment: [time, { what has changed since the last one }]
//     c how far his hips are down   lf / lr his shoulders ahead of / to the right of his hips (px on an average leg)
//     tw / hy his chest / his hips turned toward his right (radians)
//     R L his feet [out to his right, ahead, up] in leg lengths    r l his hands, b the ball [to his right, in front, up] in arm lengths
//     from between his shoulders     hd his head ahead / down (px)
//   All of it is a right-handed man; hand -1 is the same in the mirror. Nothing here is about anybody in particular.
const STAND = { c: 0.8, lf: 0.6, lr: 0, tw: 0, hy: 0, hd: 0, R: [0.24, 0.03, 0], L: [-0.24, -0.03, 0], r: [0.47, 0.06, -0.93], l: [-0.47, 0.06, -0.93], b: [0.1, 0.45, -0.35] };
const MK = ['c', 'lf', 'lr', 'tw', 'hy', 'hd', 'R', 'L', 'r', 'l', 'b'];
function track(from, keys) {
  let S = Object.assign({}, STAND, from); const row = (t, K) => MK.reduce((o, k) => o.concat(K[k]), [t]);
  return keys.map(e => row(e[0], S = Object.assign({}, S, e[1])));
}
const READY = { c: 2.4, lf: 1.6, hd: 1, R: [0.3, 0.05, 0], L: [-0.3, -0.04, 0], r: [0.34, 0.56, -0.5], l: [-0.34, 0.56, -0.5] };
const HELP = { c: 3.4, lf: 1.8, hd: 1, R: [0.4, 0.04, 0], L: [-0.4, -0.02, 0], r: [0.86, 0.32, -0.3], l: [-0.6, 0.45, -0.62] };
const GUARD = { c: 5.2, lf: 3, hd: 1, R: [0.46, -0.08, 0], L: [-0.44, 0.12, 0], r: [0.78, 0.4, -0.42], l: [-0.42, 0.8, -0.12] };
const PROTECT = { c: 3.4, lf: 2, hd: 1, R: [0.32, -0.12, 0], L: [-0.28, 0.16, 0], r: [0.52, 0.3, -0.52], l: [0.1, 0.46, -0.62], b: [0.36, 0.42, -0.6] };
const BACKIN = { c: 5.6, lf: 0.4, hd: 1, R: [0.42, -0.05, 0], L: [-0.42, 0.05, 0], r: [0.62, 0.34, -0.72], l: [-0.74, 0.05, -0.34], b: [0.64, 0.4, -0.95] };
const AIR = { R: [0.16, -0.02, 0.1], L: [-0.16, -0.1, 0.16] };
// loop: it goes round and round, this long     ball: he has it until this moment     at: the moment that matters (the ball leaving, the hit)
// air: his feet are off the floor between these, so his legs do not run    eye: his eyes are where they were, not on the man he gives it to
const MOVES = {
  // ---- passes. at: it leaves his hand
  chest: { at: 0.16, end: 0.62, ball: 0.16, f: 'focus', T: track(PROTECT, [
    [0, { c: 2.6, b: [0.05, 0.42, -0.34], r: [0.24, 0.38, -0.38], l: [-0.14, 0.38, -0.38] }],
    [0.07, { c: 3.8, lf: 0.6, b: [0, 0.32, -0.24], r: [0.2, 0.24, -0.26], l: [-0.2, 0.24, -0.26], L: [-0.24, 0.1, 0.05] }],
    [0.16, { c: 3.2, lf: 4, b: [0, 1, -0.12], r: [0.14, 0.9, -0.16], l: [-0.14, 0.9, -0.16], L: [-0.22, 0.4, 0], R: [0.24, -0.2, 0] }],
    [0.28, { lf: 4.4, c: 3, r: [0.2, 1.0, -0.14], l: [-0.2, 1.0, -0.14], R: [0.24, -0.24, 0.06] }],
    [0.44, { lf: 2.6, c: 2, r: [0.4, 0.7, -0.42], l: [-0.4, 0.7, -0.42], R: [0.24, -0.04, 0.05], L: [-0.26, 0.2, 0] }],
    [0.62, Object.assign({}, READY)]]) },
  bounce: { at: 0.17, end: 0.62, ball: 0.17, f: 'focus', T: track(PROTECT, [
    [0, { c: 3, b: [0.05, 0.42, -0.4], r: [0.24, 0.38, -0.44], l: [-0.14, 0.38, -0.44] }],
    [0.08, { c: 5, lf: 1.4, b: [0.1, 0.34, -0.34], r: [0.28, 0.26, -0.34], l: [-0.1, 0.26, -0.36], L: [-0.26, 0.14, 0.05] }],
    [0.17, { c: 5.6, lf: 4.6, b: [0.02, 0.92, -0.62], r: [0.16, 0.84, -0.6], l: [-0.12, 0.84, -0.6], L: [-0.24, 0.44, 0], R: [0.26, -0.18, 0] }],
    [0.3, { c: 5, lf: 4.6, r: [0.2, 0.86, -0.7], l: [-0.2, 0.86, -0.7], R: [0.26, -0.22, 0.05] }],
    [0.46, { c: 2.8, lf: 2.6, r: [0.4, 0.6, -0.55], l: [-0.4, 0.6, -0.55], R: [0.26, -0.02, 0.04], L: [-0.28, 0.18, 0] }],
    [0.62, Object.assign({}, READY)]]) },
  over: { at: 0.18, end: 0.66, ball: 0.18, f: 'focus', T: track(PROTECT, [
    [0, { c: 2, b: [0, 0.42, -0.1], r: [0.2, 0.34, -0.14], l: [-0.2, 0.34, -0.14] }],
    [0.09, { c: 2.4, lf: -1.2, b: [0, -0.02, 0.78], r: [0.2, -0.06, 0.72], l: [-0.2, -0.06, 0.72], L: [-0.24, 0.12, 0.06] }],
    [0.18, { c: 2, lf: 3.6, b: [0, 0.62, 0.86], r: [0.17, 0.5, 0.82], l: [-0.17, 0.5, 0.82], L: [-0.22, 0.42, 0], R: [0.24, -0.2, 0] }],
    [0.32, { lf: 4.4, r: [0.2, 0.98, 0.18], l: [-0.2, 0.98, 0.18], R: [0.24, -0.22, 0.06] }],
    [0.48, { lf: 2.4, r: [0.38, 0.7, -0.35], l: [-0.38, 0.7, -0.35], R: [0.24, -0.04, 0.05], L: [-0.26, 0.18, 0] }],
    [0.66, Object.assign({}, READY)]]) },
  // one hand, the length of the floor, off the back foot
  long: { at: 0.2, end: 0.78, ball: 0.2, one: 1, f: 'focus', T: track(PROTECT, [
    [0, { c: 2.6, b: [0.3, 0.36, -0.3], r: [0.42, 0.24, -0.34], l: [0.08, 0.38, -0.36], tw: 0.1 }],
    [0.1, { c: 3.6, lf: -2.4, tw: 0.75, hy: 0.5, b: [0.52, -0.3, 0.42], r: [0.52, -0.46, 0.34], l: [-0.34, 0.84, 0.2], L: [-0.2, 0.3, 0.12], R: [0.22, -0.2, 0] }],
    [0.2, { c: 2, lf: 3.4, tw: -0.2, hy: 0.1, b: [0.36, 0.62, 0.86], r: [0.36, 0.5, 0.82], l: [-0.6, 0.2, -0.2], L: [-0.16, 0.5, 0], R: [0.22, -0.3, 0.02] }],
    [0.34, { lf: 5.4, tw: -0.6, hy: -0.2, r: [0.02, 0.96, -0.1], l: [-0.62, -0.2, -0.4], R: [0.2, -0.1, 0.22] }],
    [0.52, { lf: 3.4, tw: -0.4, r: [-0.1, 0.6, -0.6], l: [-0.52, 0.1, -0.7], R: [0.24, 0.2, 0.05], L: [-0.24, 0.1, 0] }],
    [0.78, Object.assign({ tw: 0, hy: 0 }, READY)]]) },
  // one hand off the dribble, side arm, whipped past the man in front of him
  whip: { at: 0.16, end: 0.66, ball: 0.16, one: 1, aim: 0.7, f: 'open', T: track(PROTECT, [
    [0, { c: 3.6, b: [0.6, 0.22, -0.66], r: [0.62, 0.1, -0.54], l: [-0.5, 0.42, -0.4] }],
    [0.08, { c: 4.2, lf: 1, lr: 1.6, tw: 0.42, b: [0.78, -0.2, -0.3], r: [0.74, -0.36, -0.3], l: [-0.52, 0.5, -0.2], L: [-0.26, 0.14, 0.06] }],
    [0.16, { c: 3.6, lf: 3.2, lr: 0.6, tw: -0.2, b: [0.42, 0.94, -0.14], r: [0.42, 0.8, -0.14], l: [-0.66, 0.16, -0.32], L: [-0.24, 0.42, 0], R: [0.26, -0.2, 0] }],
    [0.28, { lf: 3.8, lr: -0.8, tw: -0.55, r: [0.02, 0.98, 0.06], l: [-0.7, -0.1, -0.34], R: [0.24, -0.2, 0.12] }],
    [0.42, { lf: 2.8, tw: -0.4, r: [-0.16, 0.8, 0.02], l: [-0.6, 0.1, -0.5], R: [0.26, 0, 0.08], L: [-0.26, 0.2, 0] }],
    [0.66, Object.assign({ tw: 0, lr: 0 }, READY)]]) },
  // looking one way, giving it the other: across his body and out to his right, his chin on his other shoulder
  nolook: { at: 0.16, end: 0.8, ball: 0.16, one: 1, aim: 0.45, eye: 1, f: 'focus', T: track(PROTECT, [
    [0, { c: 3.4, b: [0.02, 0.44, -0.42], r: [-0.14, 0.38, -0.42], l: [-0.2, 0.36, -0.46] }],
    [0.08, { c: 4.2, lf: 1, lr: -1.8, tw: -0.4, b: [-0.36, 0.42, -0.36], r: [-0.22, 0.34, -0.4], l: [-0.5, 0.3, -0.38] }],
    [0.16, { c: 3.4, lr: 0.8, tw: 0.1, b: [0.86, 0.5, -0.2], r: [0.76, 0.46, -0.2], l: [-0.42, 0.36, -0.44], R: [0.38, 0.12, 0] }],
    [0.28, { lr: 1.2, tw: 0.22, r: [0.98, 0.3, -0.04], l: [-0.5, 0.3, -0.5] }],
    [0.56, { c: 2.4, lr: 0.6, tw: 0.12, r: [0.92, 0.32, -0.12], l: [-0.46, 0.2, -0.7] }],
    [0.8, Object.assign({ tw: 0, lr: 0 }, READY)]]) },
  // round his back from his right hand to a man on his left
  back: { at: 0.2, end: 0.72, ball: 0.2, one: 1, f: 'focus', eye: 1, T: track(PROTECT, [
    [0, { c: 3.4, b: [0.62, 0.3, -0.7], r: [0.66, 0.16, -0.62], l: [-0.46, 0.44, -0.42] }],
    [0.08, { c: 4, lf: 2.4, lr: 1, tw: 0.3, b: [0.72, -0.16, -0.7], r: [0.74, -0.14, -0.56], l: [-0.6, 0.4, -0.3] }],
    [0.15, { lf: 3.4, tw: 0.2, b: [0.16, -0.52, -0.74], r: [0.34, -0.5, -0.68], l: [-0.74, 0.34, -0.12] }],
    [0.2, { lf: 3.4, lr: -0.6, tw: -0.1, b: [-0.48, -0.42, -0.62], r: [-0.12, -0.52, -0.66], l: [-0.82, 0.3, 0.02] }],
    [0.3, { lf: 3, lr: -1.2, tw: -0.24, r: [-0.36, -0.46, -0.58], l: [-0.84, 0.26, 0.06], L: [-0.32, 0.12, 0] }],
    [0.46, { c: 2.8, tw: -0.12, r: [0.16, -0.42, -0.74], l: [-0.66, 0.36, -0.3] }],
    [0.72, Object.assign({ tw: 0, lr: 0 }, READY)]]) },
  // dropped off behind him, off the hip, for the man trailing: he never turns round
  drop: { at: 0.17, end: 0.66, ball: 0.17, one: 1, f: 'focus', eye: 1, T: track(PROTECT, [
    [0, { c: 3.4, b: [0.52, 0.5, -0.58], r: [0.56, 0.38, -0.5], l: [-0.44, 0.42, -0.4] }],
    [0.08, { c: 4.4, lf: 3, b: [0.62, 0.16, -0.78], r: [0.64, 0.12, -0.66], l: [-0.56, 0.44, -0.24] }],
    [0.17, { lf: 4.2, tw: 0.3, b: [0.52, -0.78, -0.5], r: [0.54, -0.64, -0.5], l: [-0.66, 0.44, -0.1] }],
    [0.28, { lf: 4.2, tw: 0.36, r: [0.5, -0.86, -0.28], l: [-0.66, 0.44, -0.1] }],
    [0.44, { lf: 2.6, tw: 0.1, r: [0.56, -0.3, -0.74], l: [-0.52, 0.42, -0.4] }],
    [0.66, Object.assign({ tw: 0 }, READY)]]) },
  // out of a jumpshot: up there with it, no shot, so it comes down to somebody
  jpass: { at: 0.14, end: 0.8, ball: 0.14, one: 1, air: 1, aim: 0.8, f: 'open', T: track(Object.assign({}, STAND, AIR), [
    [0, { c: -1, lf: -0.6, b: [0.36, 0.3, 0.76], r: [0.36, 0.2, 0.56], l: [0.16, 0.32, 0.7] }],
    [0.06, { lf: -0.4, tw: 0.16, b: [0.42, 0.16, 0.6], r: [0.42, 0.02, 0.52], l: [0.1, 0.4, 0.4], R: [0.16, 0.12, 0.2], L: [-0.18, -0.12, 0.2] }],
    [0.14, { lf: 2.2, tw: -0.16, b: [0.26, 0.9, 0.36], r: [0.28, 0.8, 0.32], l: [-0.5, 0.34, -0.1], R: [0.18, 0.02, 0.16], L: [-0.2, 0.02, 0.22] }],
    [0.28, { lf: 2.4, tw: -0.34, r: [0.08, 0.96, -0.06], l: [-0.62, 0.16, -0.3], R: [0.22, 0.02, 0.06], L: [-0.22, 0, 0.12] }],
    [0.4, { c: 3.6, r: [0.2, 0.7, -0.4], l: [-0.6, 0.2, -0.5], R: [0.28, 0.06, 0], L: [-0.28, -0.04, 0] }],
    [0.8, Object.assign({ tw: 0 }, READY)]]) },
  // hands out for it, and it is pulled in. at: it gets there
  catch: { at: 0.24, end: 0.56, ball: [0.24, 9], aim: 0.6, f: 'focus', T: track(READY, [
    [0, {}],
    [0.14, { lf: 2.6, r: [0.22, 0.86, -0.2], l: [-0.22, 0.86, -0.2] }],
    [0.24, { lf: 2.6, b: [0, 0.94, -0.18], r: [0.17, 0.82, -0.2], l: [-0.17, 0.82, -0.2] }],
    [0.34, { c: 3.2, lf: 1.2, b: [0.06, 0.52, -0.3], r: [0.26, 0.44, -0.32], l: [-0.14, 0.46, -0.34] }],
    [0.56, Object.assign({}, PROTECT)]]) },
  // ---- hands up. One for a shooter, both straight up at the rim. In the air from 0.16 to 0.62
  contest: { end: 0.86, air: 1, f: 'focus', T: track(GUARD, [
    [0, { c: 5, r: [0.56, 0.4, -0.1], l: [-0.5, 0.5, -0.4] }],
    [0.1, { c: 6.4, lf: 2, r: [0.46, 0.22, -0.5], l: [-0.52, 0.1, -0.6], R: [0.3, -0.06, 0], L: [-0.3, 0.1, 0] }],
    [0.17, { c: 0, lf: 0.4, r: [0.36, 0.34, 0.62], l: [-0.56, 0.2, -0.3], R: [0.2, -0.04, 0.04], L: [-0.2, 0.04, 0.04] }],
    [0.3, { c: -1, lf: 1, lr: 0.5, r: [0.46, 0.34, 1.02], l: [-0.66, 0.24, -0.1], R: [0.16, -0.06, 0.12], L: [-0.18, 0.02, 0.3] }],
    [0.48, { r: [0.44, 0.48, 0.96], l: [-0.68, 0.24, -0.12], R: [0.18, -0.04, 0.1], L: [-0.2, 0.02, 0.2] }],
    [0.62, { c: 1.4, r: [0.34, 0.62, 0.5], l: [-0.62, 0.24, -0.3], R: [0.26, 0, 0], L: [-0.26, 0.04, 0] }],
    [0.7, { c: 5.4, lf: 2.4, r: [0.5, 0.56, -0.1], l: [-0.56, 0.36, -0.42] }],
    [0.86, Object.assign({}, GUARD)]]) },
  wall: { end: 0.86, air: 1, f: 'focus', T: track(GUARD, [
    [0, { c: 4.4, r: [0.44, 0.4, 0.1], l: [-0.44, 0.4, 0.1] }],
    [0.1, { c: 6.2, lf: 1.2, r: [0.42, 0.26, 0.2], l: [-0.42, 0.26, 0.2], R: [0.3, 0, 0], L: [-0.3, 0.02, 0] }],
    [0.18, { c: 0, lf: 0, r: [0.42, 0.12, 0.92], l: [-0.42, 0.12, 0.92], R: [0.2, 0, 0.04], L: [-0.2, 0, 0.04] }],
    [0.3, { c: -1, lf: -0.6, r: [0.42, 0.14, 1.03], l: [-0.42, 0.14, 1.03], R: [0.18, -0.08, 0.14], L: [-0.18, -0.04, 0.2] }],
    [0.5, { r: [0.42, 0.16, 1.02], l: [-0.42, 0.16, 1.02], R: [0.2, -0.04, 0.08], L: [-0.2, -0.02, 0.12] }],
    [0.62, { c: 1.4, r: [0.43, 0.24, 0.9], l: [-0.43, 0.24, 0.9], R: [0.26, 0, 0], L: [-0.26, 0.02, 0] }],
    [0.7, { c: 5, lf: 1.6, r: [0.42, 0.36, 0.5], l: [-0.42, 0.36, 0.5] }],
    [0.86, Object.assign({}, GUARD)]]) },
  // running it down from behind: off one foot at full stretch
  leap: { end: 0.86, air: 1, f: 'open', T: track(GUARD, [
    [0, { c: 4, lf: 4, r: [0.5, 0.1, -0.7], l: [-0.42, 0.5, -0.3], R: [0.14, -0.4, 0.2], L: [-0.14, 0.3, 0] }],
    [0.16, { c: 1, lf: 3, r: [0.42, 0.2, 0.3], l: [-0.46, 0.5, 0.2], R: [0.16, 0.34, 0.34], L: [-0.14, -0.26, 0.02] }],
    [0.3, { c: -1, lf: 3.4, lr: 0.8, r: [0.46, 0.54, 0.98], l: [-0.6, 0.2, 0], R: [0.18, 0.34, 0.42], L: [-0.16, -0.42, 0.22] }],
    [0.48, { lf: 3.6, r: [0.42, 0.7, 0.84], l: [-0.66, 0.02, -0.1], R: [0.18, 0.3, 0.26], L: [-0.16, -0.4, 0.3] }],
    [0.62, { c: 1.6, lf: 2.4, r: [0.36, 0.7, 0.2], l: [-0.6, 0.1, -0.4], R: [0.22, 0.26, 0], L: [-0.2, -0.24, 0.16] }],
    [0.72, { c: 5, lf: 3, r: [0.5, 0.4, -0.3], l: [-0.5, 0.2, -0.6], R: [0.26, 0.14, 0], L: [-0.26, -0.1, 0.04] }],
    [0.86, Object.assign({}, READY)]]) },
  // ---- got it. 0 is his hand on the ball: his arm carries on through it
  swat: { end: 0.7, air: 1, f: 'mad_open', T: track(Object.assign({}, GUARD, { R: [0.18, -0.06, 0.16], L: [-0.18, -0.2, 0.3] }), [
    [0, { c: -1, lf: 0.4, lr: 0.8, tw: 0.3, r: [0.46, 0.38, 0.98], l: [-0.62, 0.3, 0] }],
    [0.06, { lf: 2.6, lr: 0, tw: -0.2, r: [0.06, 0.88, 0.58], l: [-0.7, 0.1, -0.1] }],
    [0.15, { lf: 3.6, lr: -1, tw: -0.6, r: [-0.4, 0.86, 0.02], l: [-0.72, -0.2, -0.24], R: [0.2, 0.06, 0.14], L: [-0.2, -0.3, 0.36] }],
    [0.3, { lf: 3, lr: -1, tw: -0.62, r: [-0.62, 0.52, -0.34], l: [-0.64, -0.24, -0.4], R: [0.24, 0.06, 0.04], L: [-0.22, -0.16, 0.12] }],
    [0.42, { c: 5, lf: 2.8, lr: 0, tw: -0.4, r: [-0.3, 0.5, -0.6], l: [-0.6, 0, -0.6], R: [0.32, 0.04, 0], L: [-0.3, -0.04, 0] }],
    [0.7, Object.assign({ tw: 0 }, GUARD)]]) },
  spike: { end: 0.76, air: 1, f: 'mad_open', T: track(Object.assign({}, GUARD, { R: [0.2, -0.24, 0.3], L: [-0.2, -0.3, 0.34] }), [
    [0, { c: -1, lf: -1.6, r: [0.4, 0.22, 1.02], l: [-0.36, 0.3, 0.96] }],
    [0.06, { lf: 3, r: [0.2, 0.92, 0.5], l: [-0.18, 0.92, 0.42] }],
    [0.14, { lf: 5.4, r: [0.18, 0.8, -0.56], l: [-0.2, 0.78, -0.56], R: [0.2, 0.1, 0.2], L: [-0.2, 0, 0.3] }],
    [0.3, { lf: 4.6, r: [0.34, 0.36, -0.88], l: [-0.36, 0.34, -0.88], R: [0.26, 0.08, 0.02], L: [-0.26, 0.02, 0.06] }],
    [0.44, { c: 5.4, lf: 3, r: [0.62, 0.3, -0.6], l: [-0.62, 0.3, -0.6], R: [0.36, 0.04, 0], L: [-0.36, -0.02, 0] }],
    [0.76, Object.assign({}, GUARD)]]) },
  pin: { end: 0.8, air: 1, f: 'mad_open', T: track(Object.assign({}, GUARD, { R: [0.18, 0.32, 0.36], L: [-0.16, -0.42, 0.26] }), [
    [0, { c: -1, lf: 3.4, lr: 0.6, r: [0.42, 0.62, 0.92], l: [-0.6, 0.2, 0] }],
    [0.09, { lf: 4.2, r: [0.16, 0.92, 0.62], l: [-0.66, 0, -0.1], L: [-0.16, -0.46, 0.4] }],
    [0.2, { lf: 3.4, tw: -0.3, r: [-0.12, 0.96, 0.2], l: [-0.66, -0.1, -0.2], R: [0.2, 0.26, 0.2], L: [-0.18, -0.36, 0.34] }],
    [0.36, { c: 1, lf: 2.6, tw: -0.3, r: [-0.1, 0.7, -0.4], l: [-0.6, 0, -0.5], R: [0.24, 0.24, 0], L: [-0.2, -0.2, 0.14] }],
    [0.5, { c: 5, lf: 3, tw: 0, r: [0.3, 0.5, -0.6], l: [-0.5, 0.2, -0.6], R: [0.28, 0.12, 0], L: [-0.26, -0.08, 0] }],
    [0.8, Object.assign({}, READY)]]) },
  // ---- the board: both hands up for it, and when he has it, ripped down under his chin with his elbows out
  board: { end: 0.86, air: 1, f: 'open', T: track(READY, [
    [0, { c: 3 }],
    [0.09, { c: 6.6, lf: 2.4, r: [0.5, 0, -0.5], l: [-0.5, 0, -0.5], R: [0.3, 0.02, 0], L: [-0.3, -0.02, 0] }],
    [0.17, { c: 0, lf: 0, r: [0.46, 0.3, 0.6], l: [-0.46, 0.3, 0.6], R: [0.22, 0, 0.04], L: [-0.22, 0, 0.04] }],
    [0.3, { c: -1.2, lf: -0.6, r: [0.36, 0.2, 1.03], l: [-0.36, 0.2, 1.03], R: [0.22, -0.16, 0.24], L: [-0.22, -0.1, 0.16] }],
    [0.48, { r: [0.36, 0.3, 0.98], l: [-0.36, 0.3, 0.98], R: [0.24, -0.06, 0.12], L: [-0.24, -0.04, 0.1] }],
    [0.62, { c: 1.4, r: [0.4, 0.4, 0.3], l: [-0.4, 0.4, 0.3], R: [0.3, 0, 0], L: [-0.3, 0, 0] }],
    [0.7, { c: 5, lf: 2, r: [0.46, 0.44, -0.3], l: [-0.46, 0.44, -0.3] }],
    [0.86, Object.assign({}, READY)]]) },
  snag: { end: 0.72, air: 1, ball: 9, f: 'mad', T: track(PROTECT, [
    [0, { c: -1.2, lf: -0.4, b: [0, 0.24, 1.12], r: [0.2, 0.2, 1.02], l: [-0.2, 0.2, 1.02], R: [0.24, -0.14, 0.24], L: [-0.24, -0.08, 0.16] }],
    [0.1, { lf: 1, tw: 0.1, b: [0.04, 0.46, 0.46], r: [0.24, 0.38, 0.42], l: [-0.18, 0.4, 0.42], R: [0.32, 0.02, 0.24], L: [-0.32, -0.04, 0.2] }],
    [0.22, { c: 0, lf: 1.6, tw: 0.2, b: [0.06, 0.4, 0.02], r: [0.26, 0.32, 0], l: [-0.16, 0.34, 0], R: [0.4, 0.02, 0.06], L: [-0.4, 0, 0.06] }],
    [0.34, { c: 6, lf: 2.6, b: [0.08, 0.4, -0.12], r: [0.28, 0.32, -0.14], l: [-0.14, 0.34, -0.14], R: [0.46, 0, 0], L: [-0.44, 0.02, 0] }],
    [0.52, { c: 4.4, tw: -0.2, b: [-0.06, 0.4, -0.18], r: [0.16, 0.34, -0.2], l: [-0.26, 0.32, -0.2] }],
    [0.72, Object.assign({ tw: 0 }, PROTECT)]]) },
  // ---- standing there. These go round and round, and never stand still: he breathes, shifts his weight, keeps his hands alive
  sidle: { loop: 3.2, end: 3.2, T: track(STAND, [
    [0, { r: [0.5, 0.1, -0.92], l: [-0.5, 0.1, -0.92] }],
    [0.9, { c: 1.4, lr: 0.8, r: [0.52, 0.16, -0.88], l: [-0.48, 0.08, -0.92] }],
    [1.7, { c: 0.8, lr: 0.4, r: [0.5, 0.1, -0.92] }],
    [2.5, { c: 1.4, lr: -0.8, r: [0.48, 0.08, -0.92], l: [-0.52, 0.16, -0.88] }],
    [3.2, Object.assign({}, STAND, { r: [0.5, 0.1, -0.92], l: [-0.5, 0.1, -0.92] })]]) },
  sready: { loop: 2, end: 2, f: 'focus', T: track(READY, [
    [0, {}],
    [0.5, { c: 3.6, lr: 0.9, r: [0.34, 0.6, -0.4], l: [-0.36, 0.54, -0.54], L: [-0.31, -0.02, 0.04] }],
    [1, { c: 2.4, lr: 0, r: [0.32, 0.58, -0.44], l: [-0.32, 0.58, -0.44], L: [-0.3, -0.04, 0] }],
    [1.5, { c: 3.6, lr: -0.9, r: [0.36, 0.54, -0.54], l: [-0.34, 0.6, -0.4], R: [0.31, 0.06, 0.04] }],
    [2, Object.assign({ lr: 0 }, READY)]]) },
  // v144 calling for the ball: one hand high and waving, the other one out in front of his chest for a target
  scall: { loop: 0.9, end: 0.9, f: 'open', T: track(READY, [
    [0, { c: 0.8, r: [0.5, 0.1, 1.02], l: [-0.36, 0.72, -0.1] }],
    [0.22, { c: 0, r: [0.78, 0.14, 0.86] }],
    [0.45, { c: 0.8, r: [0.48, 0.12, 1.02], l: [-0.32, 0.78, 0] }],
    [0.68, { c: 0, r: [0.76, 0.1, 0.88] }],
    [0.9, Object.assign({}, READY, { c: 0.8, r: [0.5, 0.1, 1.02], l: [-0.36, 0.72, -0.1] })]]) },
  shelp: { loop: 2.2, end: 2.2, f: 'focus', T: track(HELP, [
    [0, {}],
    [0.5, { c: 4.6, lr: 1, r: [0.92, 0.34, -0.12], l: [-0.66, 0.4, -0.52], L: [-0.4, 0, 0.05] }],
    [1.1, { c: 3.6, lr: 0, r: [0.88, 0.36, -0.36], l: [-0.72, 0.44, -0.36], L: [-0.42, -0.02, 0] }],
    [1.6, { c: 4.6, lr: -1, r: [0.8, 0.36, -0.3], l: [-0.78, 0.4, -0.24], R: [0.41, 0.02, 0.05] }],
    [2.2, Object.assign({ lr: 0 }, HELP)]]) },
  sguard: { loop: 2.4, end: 2.4, f: 'focus', T: track(GUARD, [
    [0, {}],
    [0.3, { c: 6, lr: 0.9, r: [0.82, 0.44, -0.5], l: [-0.42, 0.84, 0.02], L: [-0.44, 0.12, 0.06] }],
    [0.6, { c: 5, lr: 0.4, r: [0.76, 0.46, -0.36], L: [-0.45, 0.1, 0] }],
    [0.95, { c: 6.2, lr: -0.6, r: [0.6, 0.66, -0.24], l: [-0.6, 0.62, -0.3], R: [0.46, -0.06, 0.06] }],
    [1.25, { c: 5.2, lr: -0.9, r: [0.42, 0.8, -0.06], l: [-0.8, 0.42, -0.44], R: [0.45, -0.04, 0] }],
    [1.6, { c: 6, lr: -0.6, r: [0.42, 0.82, 0], l: [-0.8, 0.42, -0.38], L: [-0.46, 0.08, 0.05] }],
    [2, { c: 5.4, lr: 0.4, r: [0.62, 0.62, -0.26], l: [-0.58, 0.64, -0.26], L: [-0.44, 0.1, 0] }],
    [2.4, Object.assign({ lr: 0 }, GUARD)]]) },
  // a screen: wide, low, his arms crossed over himself, ready to be run into
  screen: { loop: 1.8, end: 1.8, f: 'focus', T: track(STAND, [
    [0, { c: 4, lf: 0.8, R: [0.5, 0, 0], L: [-0.5, 0, 0], r: [-0.14, 0.4, -0.52], l: [0.14, 0.42, -0.42] }],
    [0.9, { c: 5, lf: 0.2, r: [-0.13, 0.42, -0.48], l: [0.14, 0.44, -0.38] }],
    [1.8, { c: 4, lf: 0.8, r: [-0.14, 0.4, -0.52], l: [0.14, 0.42, -0.42] }]]) },
  // ---- in the post, his back to the rim: low, wide, his other arm keeping the man off, a dribble out by his far foot
  backin: { loop: 0.84, end: 0.84, ball: 9, f: 'focus', T: track(BACKIN, [
    [0, { b: [0.62, 0.42, -1.02], r: [0.58, 0.34, -0.8] }],
    [0.2, { c: 6.2, b: [0.66, 0.46, -1.72], r: [0.6, 0.36, -0.88], lr: -0.6 }],
    [0.42, { c: 5.8, b: [0.62, 0.42, -1.0], r: [0.58, 0.34, -0.72] }],
    [0.6, { c: 5.4, b: [0.6, 0.4, -0.86], r: [0.58, 0.34, -0.64], lr: 0.4 }],
    [0.84, Object.assign({ lr: 0 }, BACKIN, { b: [0.62, 0.42, -1.02], r: [0.58, 0.34, -0.8] })]]) },
  // his shoulder into the man behind him: he coils, drives back off his front leg, and settles again
  bump: { end: 0.6, ball: 9, f: 'mad', T: track(BACKIN, [
    [0, { b: [0.62, 0.42, -1.02], r: [0.58, 0.34, -0.8] }],
    [0.09, { c: 7.6, lf: 2.6, b: [0.64, 0.46, -1.5], r: [0.58, 0.36, -0.86], l: [-0.7, 0.2, -0.4] }],
    [0.21, { c: 5, lf: -4.4, tw: -0.24, b: [0.64, 0.46, -1.68], r: [0.6, 0.36, -0.88], l: [-0.78, -0.2, -0.2], R: [0.4, 0.26, 0], L: [-0.42, -0.2, 0] }],
    [0.38, { c: 5.4, lf: -1.6, tw: -0.1, b: [0.62, 0.42, -0.98], r: [0.58, 0.34, -0.76], l: [-0.76, -0.02, -0.3], R: [0.42, 0.06, 0.03], L: [-0.42, -0.04, 0] }],
    [0.6, Object.assign({ tw: 0 }, BACKIN, { b: [0.62, 0.42, -1.02], r: [0.58, 0.34, -0.8] })]]) },
  // one big step past his hip, a hard dribble with both hands, and up through it
  dropst: { end: 0.44, ball: 9, f: 'mad', T: track(BACKIN, [
    [0, { b: [0.5, 0.42, -0.8], r: [0.52, 0.34, -0.7], l: [-0.4, 0.3, -0.5] }],
    [0.12, { c: 7, lf: 4, lr: -1.4, tw: -0.3, b: [0.1, 0.56, -1.4], r: [0.3, 0.5, -0.86], l: [-0.2, 0.5, -0.86], L: [-0.42, 0.5, 0.1], R: [0.3, -0.36, 0] }],
    [0.24, { c: 6, lf: 4.6, b: [0.04, 0.54, -1.1], r: [0.24, 0.48, -0.86], l: [-0.2, 0.48, -0.86], L: [-0.36, 0.56, 0], R: [0.28, -0.44, 0.04] }],
    [0.44, { c: 4, lf: 3, lr: 0, tw: 0, b: [0.06, 0.48, -0.44], r: [0.26, 0.42, -0.46], l: [-0.16, 0.44, -0.46], L: [-0.26, 0.3, 0], R: [0.28, 0.06, 0.12] }]]) },
  // ---- the stepback: he sells the drive, pushes off his front foot, floats back and lands square with the ball coming up
  stepb: { end: 0.46, ball: 9, f: 'focus', T: track(PROTECT, [
    [0, { c: 5, lf: 4, b: [0.6, 0.34, -1.3], r: [0.58, 0.28, -0.86], l: [-0.4, 0.5, -0.34], L: [-0.24, 0.4, 0], R: [0.28, -0.24, 0] }],
    [0.09, { c: 6.4, lf: 3, lr: 0.6, b: [0.52, 0.42, -1.5], r: [0.52, 0.34, -0.86], L: [-0.24, 0.48, 0] }],
    [0.2, { c: 1.4, lf: -1.6, lr: 0, b: [0.24, 0.44, -0.72], r: [0.36, 0.36, -0.66], l: [-0.24, 0.42, -0.5], L: [-0.24, 0.42, 0.16], R: [0.24, 0.04, 0.12] }],
    [0.3, { c: 3, lf: -1.8, b: [0.12, 0.42, -0.5], r: [0.3, 0.34, -0.5], l: [-0.1, 0.4, -0.48], L: [-0.24, 0.22, 0.1], R: [0.26, -0.08, 0] }],
    [0.46, { c: 5.4, lf: 0.6, b: [0.14, 0.42, -0.4], r: [0.32, 0.34, -0.42], l: [-0.06, 0.42, -0.4], L: [-0.26, 0.08, 0], R: [0.26, -0.04, 0] }]]) },
  // ---- going for it: in off the front foot, his hand through where the ball is and back out of it. 0.16 he gets there
  swipe: { end: 0.5, aim: 0.6, one: 1, at: 0.16, f: 'mad', T: track(GUARD, [
    [0, {}],
    [0.08, { c: 6.6, lf: 3, tw: 0.3, r: [0.7, 0.16, -0.4], l: [-0.6, 0.3, -0.4], L: [-0.4, 0.2, 0.05] }],
    [0.16, { c: 7, lf: 6.4, tw: -0.2, r: [0.36, 0.98, -0.5], l: [-0.72, 0, -0.3], L: [-0.34, 0.5, 0], R: [0.42, -0.3, 0] }],
    [0.24, { lf: 6, tw: -0.5, r: [-0.16, 0.9, -0.34], l: [-0.74, -0.1, -0.3] }],
    [0.36, { c: 6, lf: 4, tw: -0.2, r: [0.2, 0.7, -0.4], l: [-0.6, 0.3, -0.3], L: [-0.4, 0.3, 0], R: [0.44, -0.16, 0] }],
    [0.5, Object.assign({ tw: 0 }, GUARD)]]) },
  // ---- no whistle. His arms out at the ref, what was that; then a shake of his head on the way back, or a clap that isn't for anybody
  gripe: { end: 2.4, f: 'mad_open', T: track(STAND, [
    [0, { c: 1.6, lf: 1.4, r: [0.5, 0.3, -0.7], l: [-0.5, 0.3, -0.7] }],
    [0.2, { c: 0.8, lf: 0.2, r: [1.02, 0.34, -0.3], l: [-1.02, 0.34, -0.3] }],
    [0.42, { c: 1.4, r: [0.98, 0.36, -0.5], l: [-0.98, 0.36, -0.5] }],
    [0.62, { c: 0.6, lf: -0.4, r: [1.04, 0.36, -0.16], l: [-1.04, 0.36, -0.16] }],
    [0.95, { c: 0.8, lf: 0.2, r: [1.02, 0.34, -0.3], l: [-1.02, 0.34, -0.3] }],
    [1.3, { c: 1, lf: 1, hd: 1, r: [0.62, 0.12, -0.86], l: [-0.62, 0.12, -0.86] }],
    [2.4, { r: [0.5, 0.16, -0.88], l: [-0.5, 0.16, -0.88] }]]) },
  gclap: { end: 2.4, f: 'mad_open', T: track(STAND, [
    [0, { c: 1.6, lf: 1.4, r: [0.5, 0.3, -0.7], l: [-0.5, 0.3, -0.7] }],
    [0.2, { c: 0.8, lf: 0.2, r: [1.02, 0.34, -0.3], l: [-1.02, 0.34, -0.3] }],
    [0.42, { c: 1.4, r: [0.98, 0.36, -0.5], l: [-0.98, 0.36, -0.5] }],
    [0.62, { c: 0.6, lf: -0.4, r: [1.04, 0.36, -0.16], l: [-1.04, 0.36, -0.16] }],
    [0.95, { c: 0.8, lf: 0.2, r: [1.02, 0.34, -0.3], l: [-1.02, 0.34, -0.3] }],
    [1.1, { c: 1.4, lf: 1.4, r: [0.06, 0.66, -0.3], l: [-0.06, 0.66, -0.3] }],
    [1.17, { r: [0.08, 0.66, -0.32], l: [-0.08, 0.66, -0.32] }],
    [1.36, { r: [0.7, 0.54, -0.2], l: [-0.7, 0.54, -0.2] }],
    [1.5, { c: 2, lf: 2.2, r: [0.05, 0.66, -0.4], l: [-0.05, 0.66, -0.4] }],
    [1.6, { r: [0.08, 0.64, -0.42], l: [-0.08, 0.64, -0.42] }],
    [1.95, { c: 1, lf: 1, hd: 1, r: [0.66, 0.2, -0.76], l: [-0.66, 0.2, -0.76] }],
    [2.4, { r: [0.5, 0.16, -0.88], l: [-0.5, 0.16, -0.88] }]]) },
  // off the floor on the run: down with one hand, up into both
  scoop: { end: 0.56, ball: [0.12, 9], f: 'focus', T: track(READY, [
    [0, { c: 6, lf: 6, hd: 2, r: [0.4, 0.7, -0.72], l: [-0.4, 0.4, -0.5] }],
    [0.12, { c: 10, lf: 9, hd: 3, b: [0.22, 0.78, -0.98], r: [0.28, 0.66, -0.94], l: [-0.1, 0.6, -0.8], R: [0.34, -0.16, 0], L: [-0.3, 0.32, 0] }],
    [0.26, { c: 7, lf: 6, hd: 2, b: [0.12, 0.6, -0.74], r: [0.3, 0.5, -0.74], l: [-0.08, 0.52, -0.74] }],
    [0.42, { c: 4, lf: 3, hd: 1, b: [0.1, 0.48, -0.42], r: [0.3, 0.4, -0.44], l: [-0.1, 0.42, -0.44], R: [0.3, -0.04, 0], L: [-0.28, 0.14, 0] }],
    [0.56, Object.assign({}, PROTECT)]]) }
};
Object.keys(MOVES).forEach(k => { MOVES[k].k = k; });
const MSTEP = Math.PI / 12;
// q: k t hand | face go the way his chest points and the way he is travelling (radians on the screen) | m 0..1 how much of a run his legs are in,
// ph where they are in it | aim how far to his right of where he faces it is going | look his head, f his face, fl as the jumper
function moveBody(D, q) {
  const M = q.M || MOVES[q.k], mir = q.hand < 0 ? -1 : 1, v = flow(M.T, M.loop ? md(q.t, M.loop) : clamp(q.t, 0, M.end)), Lg = D.legLen, k = Lg / 23, A = D.armLen, V = i => [v[i] * mir, v[i + 1], v[i + 2]];
  const m = q.m || 0, tw = v[3] * mir, hy = v[4] * mir * (1 - m), fc = q.face + tw, F = [Math.sin(fc), Math.cos(fc)], R = [F[1], -F[0]], H0 = q.face + hy;
  // on the move his hips turn the way he is going (backwards when he backs off)
  let bk = 1, go = q.go; if (m && Math.cos(q.go - q.face) < -0.2) { bk = -1; go += Math.PI; }
  const dy = Math.atan2(Math.sin(go - H0), Math.cos(go - H0)), H = H0 + clamp(dy, -1.3, 1.3) * m, HF = [Math.sin(H), Math.cos(H)], HR_ = [HF[1], -HF[0]], G = [Math.sin(go), Math.cos(go)], RG = [G[1], -G[0]];
  const Q = GAITS[bk < 0 ? 'back' : q.g === 2 ? 'run' : 'jog'], stp = Math.cos((q.ph || 0) * 2 * TAU), cr = Q.c + stp * Q.b, B = { legs: [], arms: [], ball: null };
  B.c = lerpN(v[0], cr + Math.max(0, v[0] - 2) * 0.4, m) * k; const lf = v[1] + m * bk * 1.2, lr = v[2] * mir;
  B.lean = [(F[0] * lf + R[0] * lr) * k, (F[1] * lf + R[1] * lr) * k]; B.fwd = lf * k;
  const hipU = Lg - Math.max(0, cr * k), P = [V(6), V(9)]; if (mir < 0) P.reverse();
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, hip = [HR_[0] * s * D.hx, HR_[1] * s * D.hx], p = P[i], g = legG(D, (q.ph || 0) * bk + (i ? 0.5 : 0), Q, hipU), f0 = q.face + hy, f = [Math.sin(f0), Math.cos(f0)], r = [f[1], -f[0]];
    const gd = j => lerpN(r[j] * p[0] * Lg + f[j] * p[1] * Lg, G[j] * g.f + RG[j] * s * 1.7 * k, m), h = lerpN(p[2] * Lg, Math.max(0, hipU - g.dn), m), u = [gd(0) - hip[0], gd(1) - hip[1], 0], mx = Lg - 0.3;
    let dn = Lg - B.c - h, gl = Math.hypot(u[0], u[1]); if (gl > mx - 2) { u[0] *= (mx - 2) / gl; u[1] *= (mx - 2) / gl; gl = mx - 2; }
    if (Math.hypot(gl, dn) > mx) dn = Math.sqrt(mx * mx - gl * gl); u[2] = -dn;
    const po = [HF[0] + HR_[0] * 0.3 * s * (1 - m), HF[1] + HR_[1] * 0.3 * s * (1 - m), 0.05], kn = joint3(u, D.thighLen, D.shinLen, po), up = (Lg - B.c - dn) / Lg;
    B.legs.push({ hip, v: u, kn, h: Lg - B.c - dn, toe: po, dn: clamp((up - 0.03) / 0.06, 0, 1) });
  }
  // his hands. aim: a pass goes where the man is, so the arm that throws it (and the ball) swings round that way as it leaves
  const sx = D.sx / A, P3 = p => [(R[0] * p[0] + F[0] * p[1]) * A, (R[1] * p[0] + F[1] * p[1]) * A, p[2] * A], at = M.at || 0, w = M.aim && q.aim ? q.aim * M.aim * sstep(at * 0.35, at, q.t) * (1 - sstep(at + 0.18, at + 0.4, q.t)) : 0;
  const turn = p => { if (!w) return p; const c = Math.cos(w), s = Math.sin(w); return [p[0] * c + p[1] * s, p[1] * c - p[0] * s, p[2]]; };
  let hs = [V(12), V(15)]; if (mir < 0) hs.reverse(); const thr = M.one ? (mir > 0 ? 0 : 1) : -1; hs = hs.map((p, i) => thr < 0 || i === thr ? turn(p) : p);
  hs.forEach((p, i) => {
    const s = i ? -1 : 1, d = [p[0] - s * sx, p[1], p[2]], l = Math.hypot(d[0], d[1], d[2]), top = 1.04; if (l > top) for (let j = 0; j < 3; j++) d[j] *= top / l;
    const e = joint3(d, top / 2, top / 2, d[1] < -0.08 ? [s * 0.8, -0.8, -0.15] : [s * 0.42, d[2] < 0 ? -0.55 : 0.3, -0.95]);
    B.arms.push({ h: P3([d[0] + s * sx, d[1], d[2]]), sh: P3([s * sx, 0, 0]), e: P3([e[0], e[1], e[2]]), f: d[1], u: d[2] });
  });
  const has = Array.isArray(M.ball) ? q.t >= M.ball[0] && q.t < M.ball[1] : M.ball ? q.t < M.ball : 0;
  if (has) { const b = turn(V(18)); B.ball = P3(b); B.behind = b[1] < -0.08; }
  B.face = q.f || M.f || 'focus'; B.hd = Math.round(v[5]); B.look = q.look || 0; B.cf = fc;
  return B;
}
const mmap = new Map(), MMAX = 1500, LF = 12;   // LF: pictures a second of what goes round and round
function move(look, kit, q, view) {
  const M = MOVES[q.k]; if (!M || !look || typeof look !== 'object') return null;
  const pre = gaitPre(look, kit), side = view === 's', back = view === 'b', fl = q.fl < 0 ? -1 : 1, t = Math.round((M.loop ? md(q.t, M.loop) : clamp(q.t, 0, M.end)) * (M.loop ? LF : JF)) / (M.loop ? LF : JF);
  const face = side ? fl * clamp(Math.round(fl * q.face / MSTEP), 3, 9) : Math.round(q.face / MSTEP), m = Math.round(clamp(q.m || 0, 0, 1) * 4) / 4, go = m ? Math.round(q.go / MSTEP) : 0, ph = m ? Math.floor(md(q.ph || 0, 1) * 16) / 16 : 0;
  const Q = { k: q.k, t, hand: q.hand < 0 ? -1 : 1, face: face * MSTEP, m, go: go * MSTEP, ph, g: m && q.g === 2 ? 2 : 1, aim: M.aim ? Math.round((q.aim || 0) / 0.2) * 0.2 : 0, look: q.look > 0 ? 1 : q.look < 0 ? -1 : 0, f: q.f || '', fl };
  const key = pre.key + 'M' + view + [q.k, Math.round(t * 60), Q.hand, face, m, go, ph, Q.g, Math.round(Q.aim * 5), Q.look, Q.f, side ? fl : 0].join();
  let c = mmap.get(key);
  if (c) { mmap.delete(key); mmap.set(key, c); return c; }
  if (q.lazy) { if (gaitStat.left <= 0) return null; gaitStat.left--; gaitStat.made++; }
  W = 64; CX = 32; TOP = 26;
  try {
    const fit = pre.K.fit || fitFor(pre.L, pre.K), P = D => { const B = moveBody(D, Q), p = side ? sideOf(D, B, fl) : frontOf(D, B, B.cf, back); p.look = B.look; if (side) p.f = B.face; return p; };
    const b = side ? personSide(pre.L, fit, P, {}) : person(pre.L, fit, P, back ? { back: true } : null), d = new Uint8ClampedArray(b.w * b.h * 4);
    for (let i = 0; i < b.a.length; i++) { const v = b.a[i]; if (v >= 0) { d[i * 4] = v >> 16 & 255; d[i * 4 + 1] = v >> 8 & 255; d[i * 4 + 2] = v & 255; d[i * 4 + 3] = 255; } }
    c = { w: b.w, h: b.h, img: new ImageData(d, b.w, b.h), near: NEAR };
  } catch (e) { if (typeof console !== 'undefined') console.warn('HR.Sprites.move', e); c = null; }
  finally { W = 40; CX = 20; TOP = 0; }
  if (!c) return null;
  if (mmap.size > MMAX) mmap.delete(mmap.keys().next().value);
  mmap.set(key, c); return c;
}

// ---------------------------------------------------------------- v126 going down (Shine: "make players fall the way they got fouled on shots
// ... they tumble to their left in motion, and if they get fouled and make it they get hyped for the and 1")
// One fall worked out from numbers, drawn going down to the right of the picture (the scene mirrors it; from behind it comes out the
// other way round, like every pose that goes somewhere). The rig only stands people up, so he is posed standing and then tipped over.
//   how  0 over on his side (then a roll, however many quarter turns the engine asks for)   1 back onto the seat of his shorts
//   st   0 in the air, knocked over (r 0..1)     1 hitting the floor (r 0..1)     2 rolling (r = quarter turns done)
//        3 on his back (r 0..1)     4 sitting up (r 0..1)     5 sitting there (r = beat; arm: 'flex' 'yell' or nothing)     6 getting up (r 0..1)
// v135 (Shine: "the animation of a foul after a dunk looks pretty stiff when they fall"): one movement from the bump to his feet again,
// on the same body as the jumpshot. He is posed in his own frame (his spine is up) and that is tipped over about his hips, more of
// him every picture: the leg that was hit goes first, the arms come round late, he gives when he lands, comes over onto his back,
// sits up off it, and gets up off one knee. u is st + r, so the parts run into each other.
//   FALL.side  over on his left (hand -1 the other side)     FALL.seat  back onto the seat of his shorts
//   rot        how far over he is, in degrees   hip  how high his hips are held (leg px; 0 whatever is lowest is on the floor)
//   psi        which way his chest points: 0 as he started, 1 straight up when he is lying down, 2 on his feet, half turned to us
const SIT = { c: 21.5, lf: 2.6, lr: 0, tw: 0, hy: 0, hd: 1, R: [0.34, 0.78, 0.02], L: [-0.32, 0.62, 0.04], r: [0.5, -0.3, -0.78], l: [-0.36, 0.62, -0.5] };
const GETUP = [
  [6, Object.assign({}, SIT)],
  [6.2, { c: 18.5, lf: 6, R: [0.28, 0.34, 0], L: [-0.24, 0.42, 0.02], r: [0.56, 0.1, -0.86], l: [-0.34, 0.6, -0.4] }],
  [6.48, { c: 11.5, lf: 8, hd: 2, R: [0.26, 0.3, 0], L: [-0.22, -0.5, 0.03], r: [0.32, 0.52, -0.72], l: [-0.5, 0.4, -0.6] }],
  [6.76, { c: 5.4, lf: 6, hd: 1, R: [0.26, 0.2, 0], L: [-0.22, -0.28, 0.04], r: [0.4, 0.4, -0.7], l: [-0.44, 0.3, -0.74] }],
  [7, Object.assign({}, STAND, { c: 1.6 })]];
const FALL = {
  side: { T: track(STAND, [
    [0, { c: 0, lf: 0.6, r: [0.36, 0.46, 0.8], l: [-0.3, 0.56, 0.5], R: [0.2, 0.1, 0.18], L: [-0.18, -0.14, 0.1] }],
    [0.22, { c: 0, lr: 2.6, tw: 0.24, r: [0.56, 0.3, 0.84], l: [-0.7, 0.36, 0.24], R: [0.4, 0.12, 0.2], L: [-0.02, 0, 0.12] }],
    [0.55, { lr: 3, tw: 0.3, r: [0.86, 0.12, 0.5], l: [-0.92, 0.26, -0.2], R: [0.62, 0.2, 0.34], L: [0.1, 0.16, 0.2] }],
    [1, { c: 2, lr: 1.4, tw: 0.2, r: [0.9, 0.2, 0.1], l: [-0.84, 0.22, -0.5], R: [0.62, 0.3, 0.42], L: [0.04, 0.3, 0.28] }],
    [1.45, { c: 5, lr: -1.6, tw: -0.1, hd: 0, r: [0.6, 0.6, 0.1], l: [-0.86, 0.3, 0], R: [0.42, 0.42, 0.4], L: [-0.08, 0.36, 0.3] }],
    [2, { c: 4, lr: -1, tw: -0.24, r: [0.2, 0.88, 0], l: [-0.66, 0.36, 0.66], R: [0.2, 0.34, 0.24], L: [-0.14, 0.2, 0.18] }],
    [3, {}],
    [3.3, { c: 3, lr: 0, tw: -0.1, r: [0.36, 0.7, -0.2], l: [-0.74, 0.2, 0.5], R: [0.22, 0.3, 0.12], L: [-0.18, 0.1, 0.06] }],
    [3.7, { c: 3, tw: 0, r: [0.62, 0.16, -0.36], l: [-0.76, 0.1, 0.1], R: [0.24, 0.42, 0.2], L: [-0.2, 0.06, 0.02] }],
    [4, { c: 4, lf: 1, r: [0.6, 0, -0.6], l: [-0.66, 0.2, -0.2], R: [0.24, 0.42, 0.16], L: [-0.22, 0.1, 0] }],
    [4.35, { c: 11, lf: 3.4, r: [0.54, -0.2, -0.76], l: [-0.44, 0.66, -0.2], R: [0.28, 0.6, 0.12], L: [-0.26, 0.4, 0.02] }],
    [4.75, { c: 18.5, lf: 4, r: [0.52, -0.34, -0.8], l: [-0.38, 0.7, -0.36], R: [0.32, 0.78, 0.04], L: [-0.3, 0.6, 0.04] }],
    [5, Object.assign({}, SIT)]]).concat(track(SIT, GETUP)),
    rot: [[0, 0], [0.22, 7], [0.55, 26], [1, 56], [1.45, 82], [2, 93], [3, 93], [3.22, 88], [3.5, 91], [4, 86], [4.35, 56], [4.75, 14], [5, 0]],
    hip: [[0, 23], [0.55, 20], [1, 11], [1.3, 0]], psi: [[0, 0], [3.05, 0], [3.7, 1], [6.5, 1], [7, 2]] },
  seat: { T: track(STAND, [
    [0, { c: 0, lf: 0.6, r: [0.36, 0.46, 0.8], l: [-0.3, 0.56, 0.5], R: [0.2, 0.1, 0.18], L: [-0.18, -0.14, 0.1] }],
    [0.3, { lf: 3, r: [0.5, 0.8, 0.4], l: [-0.46, 0.84, 0.2], R: [0.22, 0.34, 0.2], L: [-0.2, 0.2, 0.12] }],
    [0.7, { c: 3, lf: 3.4, r: [0.66, 0.6, 0.1], l: [-0.62, 0.6, 0], R: [0.26, 0.6, 0.3], L: [-0.24, 0.44, 0.2] }],
    [1, { c: 7, lf: 2.6, r: [0.66, 0.1, -0.5], l: [-0.6, 0.14, -0.5], R: [0.28, 0.72, 0.34], L: [-0.26, 0.6, 0.26] }],
    [1.5, { c: 13, lf: 1, hd: 1, r: [0.56, -0.44, -0.7], l: [-0.56, -0.42, -0.7], R: [0.3, 0.82, 0.42], L: [-0.28, 0.78, 0.34] }],
    [2, { c: 12, lf: 3, r: [0.58, -0.5, -0.62], l: [-0.58, -0.48, -0.62], R: [0.3, 0.78, 0.5], L: [-0.28, 0.76, 0.4] }],
    [3, {}],
    [4, { c: 15, lf: 3.4, r: [0.54, -0.42, -0.72], l: [-0.52, -0.4, -0.72], R: [0.32, 0.82, 0.3], L: [-0.3, 0.78, 0.22] }],
    [4.5, { c: 19, lf: 3.4, r: [0.52, -0.34, -0.78], l: [-0.44, 0.2, -0.7], R: [0.34, 0.8, 0.08], L: [-0.32, 0.68, 0.06] }],
    [5, Object.assign({}, SIT)]]).concat(track(SIT, GETUP)),
    rot: [[0, 0], [0.3, 6], [0.7, 18], [1, 27], [1.5, 36], [2, 46], [3, 46], [3.5, 40], [4, 34], [4.6, 8], [5, 0]],
    hip: [[0, 23], [0.6, 19], [1, 11], [1.25, 0]], psi: [[0, 0], [0.55, 1], [6.5, 1], [7, 2]] }
};
const FSTEP = [15, 10, 24, 16, 18, 12, 28];   // pictures in each part
function flex5(T, arm, b) {   // sitting there: only his arms and his head do anything
  const o = Object.assign({}, SIT);
  if (arm === 'flex') { o.r = [0.46, 0.3, 0.52 + 0.16 * b]; o.l = [-0.46, 0.3, 0.52 + 0.16 * b]; o.lf = 1.4 - b; }
  else if (arm === 'yell') { o.r = [0.62, 0.66, -0.16 + 0.24 * b]; o.l = [-0.62, 0.66, -0.16 + 0.24 * b]; o.lf = 4 - 3 * b; o.hd = b; }
  else { o.lf = 2.6 + b * 0.8; o.hd = 1 + b * 0.6; }
  return track(o, [[0, {}], [1, {}]]);
}
// a drawn figure tipped over by deg to the right about his hips (px, py), which land on (ox, oy). Every pixel of the new picture takes
// the colour most of it comes from, so the outline stays one line
function tipBuf(b, deg, px, py, w, h, ox, oy) {
  const o = new Buf(w, h), a = -deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), N = 3, cs = [0, 0, 0, 0, 0, 0, 0, 0, 0], ns = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const mx = Math.floor(px + (x + 0.5 - ox) * ca - (y + 0.5 - oy) * sa), my = Math.floor(py + (x + 0.5 - ox) * sa + (y + 0.5 - oy) * ca); if (mx < -1 || my < -1 || mx > b.w || my > b.h) continue;
    let none = 0, k = 0, best = -1, bn = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const dx = x + (i + 0.5) / N - ox, dy = y + (j + 0.5) / N - oy, c = b.g(Math.floor(px + dx * ca - dy * sa), Math.floor(py + dx * sa + dy * ca));
      if (c === -1) { none++; continue; }
      let q = 0; while (q < k && cs[q] !== c) q++; if (q === k) { cs[k] = c; ns[k++] = 0; } ns[q] += c === OL ? 0.9 : 1; if (ns[q] > bn) { bn = ns[q]; best = c; }
    }
    if (none < 5 && best !== -1) o.s(x, y, best);
  }
  return o;
}
// q: how st r arm up, roll (quarter turns of st 2), dunk (his arms start where a dunk leaves them). view: he is hit facing us 'f' or facing
// away 'b'. fl: 1 he goes down to the right of the picture, -1 to the left. It comes out the way it is meant to be shown
function tumble(look, kit, q, view, fl) {
  if (!look || typeof look !== 'object') return null;
  fl = fl < 0 ? -1 : 1; const pre = gaitPre(look, kit), st = clamp(q.st | 0, 0, 6), n = FSTEP[st], back = view === 'b', M = q.how ? FALL.seat : FALL.side, beat = st === 5 ? Math.round(6 - 6 * Math.cos(Math.PI * (q.r || 0))) / 12 : 0;
  const r = st === 5 ? 0 : Math.round(clamp(st === 2 ? (q.r || 0) / 3 : q.r || 0, 0, 1) * n) / n, arm = st === 5 ? q.arm || '' : '', up = st >= 5 && q.up ? 1 : 0, dk = q.dunk && st < 1 ? 1 : 0;
  const key = pre.key + 'T' + (back ? 'b' : 'f') + [fl, q.how ? 1 : 0, st, r, arm, beat, up, dk].join();
  let c = hcache.get(key);
  if (c) { hcache.delete(key); hcache.set(key, c); return c; }
  W = 64; CX = 32; TOP = 26;
  try {
    const u = st + r, rot = flow(M.rot, u), k3 = flow(M.psi, u), HP = Math.PI / 2, s0 = back ? 0 : Math.PI, s1 = back ? -HP : 3 * HP, s2 = back ? -0.8 * Math.PI : 1.2 * Math.PI;
    let psi = k3 <= 1 ? lerpN(s0, s1, k3) : lerpN(s1, s2, k3 - 1); if (st === 2) psi += (back ? -1 : 1) * 2 * Math.PI * r; psi *= fl;   // on his back his chest is up, whichever side he went down on
    const cs = Math.cos(psi), sn = Math.sin(psi), side = Math.abs(cs) < 0.6, vb = !side && cs > 0, sf = sn >= 0 ? 1 : -1, hand = back ? -fl : fl;
    let T = M.T; if (st === 5) T = flex5(M.T, arm, beat); else if (dk) { T = T.map(x => x.slice()); [[0, [0.24, 0.86, 0.14], [-0.3, 0.8, 0.2]], [1, [0.5, 0.74, 0.5], [-0.62, 0.6, 0.1]]].forEach(e => { e[1].forEach((v, j) => { T[e[0]][13 + j] = v; }); e[2].forEach((v, j) => { T[e[0]][16 + j] = v; }); }); }
    const f = st === 5 ? (arm ? 'mad_open' : 'frown') : st === 6 ? (r > 0.7 ? (up ? 'mad_open' : 'focus') : 'frown') : u < 2.6 ? 'shock' : 'frown';
    const mv = { M: { k: 'fall', end: 7, T }, t: st === 5 ? 0 : u, hand, face: side ? sf * clamp(Math.abs(Math.atan2(sn, cs)), Math.PI / 4, 3 * Math.PI / 4) : Math.atan2(sn, cs), go: 0, m: 0, ph: 0, g: 1, aim: 0, look: 0, f, fl: sf };
    let hy = 0; const fit = pre.K.fit || fitFor(pre.L, pre.K), P = D => { const B = moveBody(D, mv), p = side ? sideOf(D, B, sf) : frontOf(D, B, B.cf, vb); if (side) p.f = f; hy = D.hipY + p.c; return p; };
    let b = side ? personSide(pre.L, fit, P, {}) : person(pre.L, fit, P, vb ? { back: true } : null), cx = side ? CX - 2 : CX;
    if (side && sf < 0) { const o = new Buf(b.w, b.h); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) o.s(b.w - 1 - x, y, b.g(x, y)); b = o; cx = b.w - cx; }
    const TW = 124, TH = 104, OY = 62, t = Math.abs(rot) < 1.5 ? tipBuf(b, 0, cx, hy, TW, TH, TW / 2, OY) : tipBuf(b, rot * fl, cx, hy, TW, TH, TW / 2, OY);
    // whatever is lowest is what touches the floor; in the air his hips come down the way they fall, not the way his feet move
    let low = -1; for (let y = TH - 1; y >= 0 && low < 0; y--) for (let x = 0; x < TW; x++) if (t.g(x, y) !== -1) { low = y; break; }
    const hip = Math.round(flow(M.hip, u) * dims(pre.L).legLen / 23), dy = Math.min(TH - 1 - low, TH - 1 - hip - OY < 0 ? TH - 1 - low : hip ? TH - 1 - hip - OY : 1e9), d = new Uint8ClampedArray(TW * TH * 4);
    for (let y = 0; y <= low; y++) for (let x = 0; x < TW; x++) { const v = t.g(x, y), i = ((y + dy) * TW + x) * 4; if (v !== -1 && y + dy >= 0 && y + dy < TH) { d[i] = v >> 16 & 255; d[i + 1] = v >> 8 & 255; d[i + 2] = v & 255; d[i + 3] = 255; } }
    c = { w: TW, h: TH, img: new ImageData(d, TW, TH), near: 0 };
  } catch (e) { if (typeof console !== 'undefined') console.warn('HR.Sprites.tumble', e); c = null; }
  finally { W = 40; CX = 20; TOP = 0; }
  if (!c) return null;
  if (hcache.size > 700) hcache.delete(hcache.keys().next().value);
  hcache.set(key, c); return c;
}

// v11.5 the refs: a referee who walks, runs, blows the whistle and handles the ball like a player does.
// pose: any player pose (idle/walk/run...), plus 'whistle' (fist up), 'shots1'..'shots3' (fingers up for the free throws),
// 'carry' (ball held at the chest: the ball itself is drawn by the game) and 'give' (arms out, handing it over). '@b' = from behind.
const REFP = {
  whistle: { f: 'open', h: [HANG, [0.12, -0.92]] },
  carry: { h: [[0.3, 0.42, 'f'], [0.3, 0.42, 'f']] },
  give: { c: 1, h: [[0.5, 0.15, 'f'], [0.5, 0.15, 'f']] }
};
function officialLook(seed) {
  seed = seed | 0;
  const r = rng(seed * 31 + 3 * 101 + 7);
  const L = randomLook(seed * 31 + 3 * 101, { heightIn: 68 + Math.floor(r() * 10) });
  L.weightLb = clamp(Math.round((165 + (L.heightIn - 68) * 4 + r() * 50) / 5) * 5, 160, 300);
  L.headband = null; L.hair = pick(r, ['buzz', 'bald', 'flat']);
  const fit = { top: 'ref', c1: '#f2f0f4', c2: '#18181e', acc: '#18181e', botC: '#1d1d24', pants: 1, sleeve: 'short', sleeveC: '#f2f0f4', shoes: '#141018', sole: hx('#1a1a1e') };
  return { look: L, kit: { fit } };
}
function official(seed, pose, frame) {
  seed = seed | 0;
  const back = /@b$/.test(String(pose)), side = /@s$/.test(String(pose)); pose = String(pose).replace(/@[bs]$/, '');
  const { look: L, kit: { fit } } = officialLook(seed);
  if (side && SIDE[pose]) {
    const fr = SIDE[pose], sf = ((frame | 0) % fr.length + fr.length) % fr.length, Q = Object.assign({}, fr[sf]); delete Q.ball;
    return cached('refs' + JSON.stringify([seed, pose, sf]), W, L.heightIn - HPX, () => personSide(L, fit, Q, {}));
  }
  const sig = /^shots(\d)$/.exec(pose);
  let P, key = pose, f = frame | 0;
  if (sig) { P = Object.assign({}, REFP.whistle, { h: [HANG, [0.14, -0.97]], sig: +sig[1] }); f = 0; }
  else if (REFP[pose]) { P = REFP[pose]; f = 0; }
  else { const pf = poseOf(POSE[pose] ? pose : 'idle', frame); P = Object.assign({}, pf.P); delete P.ball; key = POSE[pose] ? pose : 'idle'; f = pf.f; }
  return cached('ref' + JSON.stringify([seed, key, f, back ? 1 : 0]), W, L.heightIn - HPX, () => person(L, fit, P, back ? { back: true } : {}));
}
function randomLook(seed, ov) {
  try {
    const r = rng((seed | 0) * 7919 + 13), sk = Math.floor(r() * 6);
    let hair = pick(r, HAIRS8); if (hair === 'puffs' && r() < 0.5) hair = 'buzz';
    const hcI = r() < 0.86 ? (sk < 2 ? Math.floor(r() * 6) : Math.floor(r() * 3)) : 6 + Math.floor(r() * 2);
    const band = r() < 0.25 ? (r() < 0.5 ? '#ffffff' : pick(r, ['#e8423a', '#2ec4b6', '#ffd23f', '#23232e', '#3a6df0'])) : null;
    const shoes = pick(r, SHOE_COLORS);
    const h = Math.round(78 + (r() + r() + r() - 1.5) * 7.5);
    const beard = r() < 0.3, wr = r();
    const L = { skin: sk, hair, hairColor: HAIR_COLORS[hcI], headband: band, shoes, heightIn: clamp(h, 68, 88), weightLb: 0, beard };
    if (ov && typeof ov === 'object') Object.keys(ov).forEach(k => { if (ov[k] !== undefined && ov[k] !== null) L[k] = ov[k]; });
    if (!(ov && ov.weightLb)) L.weightLb = clamp(Math.round((160 + (L.heightIn - 68) * 5.2 + (wr - 0.45) * 50) / 5) * 5, 160, 300);
    // v5 wingspan: drawn last so the rest of every seeded look stays as before. Mostly ~N(+4, 2.5),
    // ~7% long-armed (+8..+10), ~6% short-armed (-2..0)
    if (!(ov && ov.wingspanIn)) {
      const wa = r(), wb = (r() + r() + r() + r() - 2) * 1.73 * 2.5;
      const ape = wa < 0.07 ? 8 + Math.floor(r() * 3) : wa < 0.13 ? -2 + Math.floor(r() * 3) : clamp(Math.round(4 + wb), -1, 9);
      L.wingspanIn = heightIn(L) + ape;
    }
    return normLook(L);
  } catch (e) { return normLook({}); }
}
function npc(seed, kit, pose, frame) {
  const k = normKit(kit); if (k.number === '') k.number = (Math.abs(seed | 0) * 37 + 3) % 60;
  return player(randomLook(seed | 0), { primary: k.primary, secondary: k.secondary, number: k.number, mir: k.mir }, pose, frame);
}

// ---------------------------------------------------------------- v95 the arena before the game (pregame.js)
// what people carry, drawn over their hands. R: the rig of the pose (front view), or the hand of the side view
function carryAt(R, i) { const a = R && R.arms && R.arms[i]; return a ? [Math.round(a.h[0]), Math.round(a.h[1])] : null; }
const CARRY = {
  phone: (b, R) => { const h = carryAt(R, 1); if (!h) return; rect(col(b, 0x101018), h[0] - 2, h[1] - 5, 4, 6); rect(col(b, 0x9fd6ff), h[0] - 1, h[1] - 4, 2, 4); },
  clip: (b, R) => { const h = carryAt(R, 1); if (!h) return; rect(col(b, 0x1a1420), h[0] - 6, h[1] - 8, 9, 11); rect(col(b, 0xf4f1ea), h[0] - 5, h[1] - 6, 7, 8); rect(col(b, 0x9a96a8), h[0] - 4, h[1] - 4, 5, 1); rect(col(b, 0x9a96a8), h[0] - 4, h[1] - 2, 4, 1); rect(col(b, 0xc4c8d4), h[0] - 3, h[1] - 8, 3, 2); },
  cam: (b, R) => {   // a shoulder camera pointed at us: the body, the lens hood, the light on top and the red lamp
    const h = carryAt(R, 0), g = carryAt(R, 1); if (!h || !g) return; const x = Math.round((h[0] + g[0]) / 2) - 7, y = Math.min(h[1], g[1]) - 9;
    rect(col(b, 0x0c0c12), x - 1, y - 1, 17, 12); rect(col(b, 0x2b2d38), x, y, 15, 10); rect(col(b, 0x44475a), x, y, 15, 2);
    rect(col(b, 0x0c0c12), x + 2, y + 2, 9, 8); rect(col(b, 0x1d2233), x + 3, y + 3, 7, 6); rect(col(b, 0x4a6aa8), x + 4, y + 4, 3, 2); rect(col(b, 0xcfe4ff), x + 4, y + 4, 1, 1);
    rect(col(b, 0xff2a2a), x + 12, y + 3, 2, 2); rect(col(b, 0x0c0c12), x + 3, y - 5, 8, 5); rect(col(b, 0xfff6d8), x + 4, y - 4, 6, 3);
  },
  mic: (b, R) => { const h = carryAt(R, 1); if (!h) return; rect(col(b, 0x15171f), h[0], h[1] - 3, 2, 5); rect(col(b, 0xf4f7ff), h[0] - 1, h[1] - 6, 4, 3); rect(col(b, 0x2c2f3a), h[0] - 1, h[1] - 9, 4, 3); },
  towels: (b, R) => { const h = carryAt(R, 1), g = carryAt(R, 0); if (!h) return; const x = Math.min(h[0], g ? g[0] : h[0] - 8) - 1, y = h[1] - 8; rect(col(b, 0x8a8c98), x - 1, y - 1, 14, 10); for (let k = 0; k < 3; k++) { rect(col(b, 0xf4f1ea), x, y + k * 3, 12, 2); } },
  shirt: (b, R) => {   // a top coming off over his head
    const h = carryAt(R, 0), g = carryAt(R, 1); if (!h || !g) return; const x0 = Math.min(h[0], g[0]), x1 = Math.max(h[0], g[0]), y = Math.min(h[1], g[1]), c = R.cloth || 0xf2f0ea;
    rect(col(b, OL), x0 - 1, y - 1, x1 - x0 + 3, 13); rect(col(b, c), x0, y, x1 - x0 + 1, 11); for (let k = x0 + 2; k < x1; k += 4) rect(col(b, mix(c, SHADOW, 0.35)), k, y + 2, 1, 8);
  }
};
// anybody in any pose: P is a pose of the rig (as in POSE), or the name of one. kit is a team kit, or { fit } for clothes of
// their own. o: { back, side, cap, glasses, item, cloth, seat 0..1, slant } -> a canvas, feet on the bottom row
function actor8(look, kit, P, frame, o) {
  o = o || {}; const own = kit && kit.fit, L = normLook(look), K = own ? kit : normKit(kit), nm = typeof P === 'string' ? P : '';
  const PP = nm ? poseOf(nm, frame).P : P, side = o.side && PP.ft, top = o.top == null ? 12 : o.top;
  const c = cached('a8' + JSON.stringify([L, own ? K.fit : K, nm || PP, nm ? frame | 0 : 0, o.back ? 1 : 0, side ? 1 : 0, o.cap || 0, o.glasses || 0, o.item || 0, o.cloth || 0, top]), 56, L.heightIn - HPX + top, () => {
    W = 56; CX = 28; TOP = top;
    try {
      const fit = own ? K.fit : fitFor(L, K), it = CARRY[o.item], ex = { cap: o.cap || null, glasses: o.glasses || 0, item: it && !o.back ? (b, R, D) => { if (R) R.cloth = o.cloth ? hx(o.cloth) : 0; it(b, R, D); } : null };
      if (o.back) ex.back = true;
      return side ? personSide(L, fit, PP, ex) : person(L, fit, PP, ex);
    } finally { W = 40; CX = 20; TOP = 0; }
  });
  return o.seat ? seatedOf(L, c, o.seat, o.slant, top) : c;
}
// the sit of seated(), for a figure with headroom above it: the headroom is cut off first
function seatedOf(L, c, k, slant, top) {
  let s = c.sit95; if (!s) { s = document.createElement('canvas'); s.width = c.width; s.height = c.height - top; s.getContext('2d').drawImage(c, 0, -top); c.sit95 = s; }
  return seated(L, null, '', 0, k, { src: s, side: slant });
}

const FIG = { coach: 1, agent: 1, fan: 1, ref: 1 };
function figure(kind, arg) {
  let L, seed;
  if (arg && typeof arg === 'object') { L = normLook(arg); seed = hash(JSON.stringify(L)); }
  else { seed = arg | 0; L = null; }
  if (!FIG[kind]) return cached('fig?' + kind, W, L ? L.heightIn - HPX : 60, () => null);
  const r = rng(seed * 31 + kind.length * 101 + 7);
  if (!L) {
    const base = randomLook(seed * 31 + kind.length * 101, { heightIn: 68 + Math.floor(r() * 10) });
    base.weightLb = clamp(Math.round((165 + (base.heightIn - 68) * 4 + r() * 50) / 5) * 5, 160, 300);
    base.headband = null; L = base;
    if (kind === 'coach') { L.hair = pick(r, ['buzz', 'flat', 'bald', 'long', 'buzz']); if (r() < 0.45) L.hairColor = '#e8e4da'; }
    if (kind === 'ref') L.hair = pick(r, ['buzz', 'bald', 'flat']);
    if (kind === 'agent') L.hair = pick(r, ['flat', 'buzz', 'long', 'bald']);
  } else L = Object.assign({}, L, { headband: null });
  return cached('fig' + kind + JSON.stringify(L) + seed, W, L.heightIn - HPX, () => {
    const dress = hx('#1a1a1e');
    if (kind === 'coach') {
      const suit = pick(r, ['#2c3350', '#3b3b46', '#4a2234', '#263f3a', '#5a4632']);
      const fit = { top: 'suit', c1: suit, c2: suit, acc: suit, botC: dk(suit), pants: 1, sleeve: 'long', sleeveC: suit, shoes: '#3a2418', sole: dress, tie: pick(r, ['#c4302b', '#ffd23f', '#2ec4b6', '#e8e4da']), pocket: pick(r, ['#c4302b', '#ffd23f', '#2ec4b6']) };
      return person(L, fit, { h: [HANG, [-0.28, 0.5, 'f']] }, { item: (b, R) => {
        const h = R.arms[1].h, m = new Mask(b.w, b.h), x = Math.round(h[0]) - 3, y = Math.round(h[1]) - 6;
        rect(m, x, y, 6, 8); part(b, m, 0x9a6a3a, 0, null, 0);
        rect(col(b, 0xf6f4ee), x + 1, y + 1, 4, 6); rect(col(b, 0xb8b4c4), x + 2, y, 2, 1);
        b.s(x + 2, y + 3, 0x3a6df0); b.s(x + 3, y + 4, 0x3a6df0); b.s(x + 2, y + 5, 0xe8423a); b.s(x + 1, y + 2, 0x23232e);
        const hm = new Mask(b.w, b.h); disc(hm, h[0], h[1] + 0.5, 1.75); part(b, hm, SK(L.skin), 1, null, 0);
      } });
    }
    if (kind === 'agent') {
      const suit = pick(r, ['#16141f', '#e6dcc4', '#5b2a6e', '#1f3c5e']);
      const fit = { top: 'suit', c1: suit, c2: suit, acc: suit, botC: suit, pants: 1, sleeve: 'long', sleeveC: suit, shoes: '#141018', sole: dress, tie: pick(r, ['#ffd23f', '#ff5a4e', '#16141f']) };
      return person(L, fit, { h: [[0.1, 0.9], [-0.12, -0.72, 'f']] }, { glasses: 1, item: (b, R) => {
        const h = R.arms[1].h; rect(col(b, 0x22202e), Math.round(h[0]) - 1, Math.round(h[1]) - 3, 2, 4); b.s(Math.round(h[0]) - 1, Math.round(h[1]) - 3, 0x6fd3ff);
        const h2 = R.arms[0].h, m = new Mask(b.w, b.h); rect(m, Math.round(h2[0]) - 3, Math.round(h2[1]) + 1, 7, 5); part(b, m, 0x6b3a20, 1, null, 0);
        rect(col(b, 0xffd23f), Math.round(h2[0]), Math.round(h2[1]) + 2, 1, 1);
      } });
    }
    if (kind === 'ref') {
      const fit = { top: 'ref', c1: '#f2f0f4', c2: '#18181e', acc: '#18181e', botC: '#1d1d24', pants: 1, sleeve: 'short', sleeveC: '#f2f0f4', shoes: '#141018', sole: dress };
      return person(L, fit, { h: [HANG, [0.12, -0.92]] }, {});
    }
    // fan
    L.hair = pick(r, HAIRS8); L.hairColor = pick(r, HAIR_COLORS); L.shoes = pick(r, SHOE_COLORS);
    const shirt = pick(r, TEE_COLORS), cheer = r() < 0.5, cap = !cheer && r() < 0.4 ? pick(r, TEE_COLORS) : null;
    const pants = pick(r, ['#3b4f8a', '#2a2a3a', '#6b5a48', '#4a6a9a']);
    const fit = { top: 'tee', c1: shirt, c2: shirt, acc: shirt, botC: pants, pants: 1, sleeve: 'short', sleeveC: shirt, shoes: L.shoes, sole: lum(hx(L.shoes)) > 200 ? 0x9a96a8 : WHITE, print: r() < 0.6 ? pick(r, TEE_COLORS) : null };
    const P = cheer ? { f: 'open', h: [[0.35, -0.9], [0.35, -0.9]] } : { h: [HANG, HANG] };
    const foam = cheer && r() < 0.6 ? pick(r, ['#ffd23f', '#ff5a4e', '#2ec4b6']) : null;
    return person(L, fit, P, { cap, item: foam ? (b, R) => {
      const h = R.arms[1].h, x = Math.round(h[0]), y = Math.round(h[1]), m = new Mask(b.w, b.h);
      rect(m, x - 1, y - 7, 3, 8); rect(m, x, y - 10, 1, 3); rect(m, x - 2, y - 3, 5, 4); part(b, m, foam, 1, null, 0);
    } : null });
  });
}

function portrait(look, kit) {
  const L = normLook(look), K = normKit(kit);
  const LP = Object.assign({}, L); delete LP.wingspanIn;   // head & shoulders only: wingspan doesn't change it
  return cached('por' + JSON.stringify([LP, K]), 40, 40, () => {
    const b = new Buf(40, 40), p = K.primary, s2 = K.secondary, sk = SK(L.skin), skd = skinDk(sk);
    const bg0 = mix(p, 0x15131f, 0.72), bg1 = mix(p, 0x15131f, 0.55);
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) b.s(x, y, ((x + y) >> 2) % 2 ? bg0 : mix(bg0, bg1, 0.5));
    disc(col(b, bg1), 20, 19, 17);
    const up = hairTop(L), dn = up <= -3 ? 4 : up <= -2 ? 2 : 0, fig = new Buf(40, 40), X = 6, Y = 3 + dn, T = 30 + dn, fit = kitFit(L, K);   // v115 tall hair gets headroom
    drawHairBack(fig, X, Y, L, 2);
    // shoulders (arms) + tank top
    let m = new Mask(40, 40); poly(m, [-1, 40, 0, T + 3, 3, T + 0.5, 11, T, 29, T, 37, T + 0.5, 40, T + 3, 41, 40]); part(fig, m, sk, 2, null, 0);
    m = new Mask(40, 40); rect(m, 8, T, 24, 40 - T); rect(m, 9, T - 1, 22, 1); part(fig, m, p, 2, null, 0);
    for (let y = T - 1; y < 40; y++) { fig.s(8, y, s2); fig.s(31, y, s2); fig.s(9, y, y < T + 2 ? s2 : p); fig.s(30, y, y < T + 2 ? s2 : p); }
    rect(col(fig, fit.acc), 10, T, 1, 2); rect(col(fig, fit.acc), 29, T, 1, 2);
    m = new Mask(40, 40); rect(m, 14, T - 6, 12, 7); rect(m, 15, T + 1, 10, 1); rect(m, 16, T + 2, 8, 1);
    fillL(fig, m, skd, 0);
    for (let x = 13; x < 27; x++) { if (fig.g(x, T + 1) === p) fig.s(x, T + 1, s2); if (fig.g(x, T + 2) === p) fig.s(x, T + 2, s2); }
    for (let x = 15; x < 25; x++) fig.s(x, T + 3, s2);
    olMask(fig, m, 1);
    if (K.number !== '' && T < 34) { const n = String(K.number).replace(/[^0-9]/g, '').slice(0, 2); if (n) text(fig, n, 20 - Math.round(textW(n) / 2), T + 5, readable(s2, p)); }
    if (L.casual && L.casual.neck === 'turtle') {   // v77 the coach: a turtleneck up to the chin, the whistle on its cord
      const tc = hx(L.casual.tee, 0x17161d), hi = mix(tc, WHITE, 0.2);
      m = new Mask(40, 40); poly(m, [-1, 40, 0, T + 3, 3, T + 0.5, 11, T - 1, 29, T - 1, 37, T + 0.5, 40, T + 3, 41, 40]); part(fig, m, tc, 2, null, 0);
      m = new Mask(40, 40); rect(m, 13, T - 5, 14, 8); part(fig, m, hi, 2, (x, y) => (y === T - 1 ? tc : hi), 0);
      for (let k = 0; k < 6; k++) { fig.s(13 + k, T + 3 + k, 0xd8352a); fig.s(26 - k, T + 3 + k, 0xd8352a); } rect(col(fig, 0xd8dae2), 18, 38, 4, 2);
    }
    drawHead(fig, X, Y, L, { s: 2, face: 'smile' });
    if (L.casual && L.casual.hat) drawBeanie(fig, X, Y, 2, L.casual);   // v44
    if (L.casual && L.casual.shades) drawShades(fig, X, Y, 2, L.casual);   // v40
    if (L.jewel) drawJewels(fig, L, { cx: 20, ny: T + 2, s: 2, dstep: 1, ears: [[X - 2, Y + 16], [X + 28, Y + 16]], hand: null });   // v39
    for (let i = 0; i < fig.a.length; i++) if (fig.a[i] !== -1) b.a[i] = fig.a[i];
    return b;
  });
}

function ball() { return cached('ball', 10, 10, () => { const b = new Buf(10, 10); drawBall(b, 5, 5); return b; }); }

// ---------------------------------------------------------------- icons 16x16 (thick black outline, one shade step)
const GOLD = 0xffd23f, CORAL = 0xff5a4e, TEAL = 0x2ec4b6, INK = 0xf4f1ff, GREEN = 0x4bd66f, DIM = 0x9d97c9, BLUE = 0x3a6df0, BRICK = 0xc0503a;
function paint2(b, m, c, o) {
  o = o || {}; c = hx(c); const d = dk(c);
  if (o.edge !== undefined) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.g(x, y))
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(q => { const nx = x + q[0], ny = y + q[1]; if (!m.g(nx, ny) && b.g(nx, ny) !== -1) b.s(nx, ny, o.edge); });
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.g(x, y))
    b.s(x, y, (!o.flat && (!m.g(x + 1, y) || ((o.bot || o.top) && !m.g(x, y + 1)))) ? d : c);
}
function seamBall(b, cx, cy, r) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const u = x + 0.5 - cx, v = y + 0.5 - cy; if (Math.hypot(u, v) > r) continue;
    if (x === Math.floor(cx) || y === Math.floor(cy)) b.s(x, y, OL);
  }
}
const net = (b, x0, y0, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w - y * 0.5; x++) b.s(x0 + Math.floor(y * 0.25) + x, y0 + y, (x + y) % 2 ? INK : 0xb9b4cc); };
const ICONS = {
  // v35: dollars and the city
  cash(L, b) { L(m => rect(m, 1, 4, 14, 9), 0x4bd66f, { bot: 1 }); rect(col(b, 0x2f9a52), 2, 5, 12, 1); rect(col(b, 0x2f9a52), 2, 11, 12, 1);
    disc(col(b, 0x8af0a8), 8, 8.5, 2.6, (x, y, d) => d > 1.6);
    ['0110', '1000', '0110', '0001', '0110'].forEach((r, y) => [...r].forEach((c, x) => c === '1' && b.s(6 + x, 6 + y, 0x1d6e3a))); b.s(7, 5, 0x1d6e3a); b.s(7, 11, 0x1d6e3a); },
  city(L, b) { L(m => { rect(m, 1, 7, 4, 8); rect(m, 5, 2, 5, 13); rect(m, 10, 5, 5, 10); }, 0x7a8fd6, { bot: 1 });
    [[6, 4], [8, 4], [6, 7], [8, 7], [6, 10], [8, 10], [2, 9], [2, 12], [11, 7], [13, 7], [11, 10], [13, 10]].forEach(q => b.s(q[0], q[1], GOLD)); rect(col(b, 0x4a5aa0), 7, 0, 1, 2); },
  coin(L, b) { L(m => disc(m, 8, 8, 6.6), GOLD, { bot: 1 }); disc(col(b, 0xd99a1c), 8, 8, 5.2, (x, y, d) => d > 4.2);
    ['010', '111', '100', '111', '001', '111', '010'].forEach((r, y) => [...r].forEach((c, x) => c === '1' && b.s(7 + x, 4 + y, 0xb8741a))); b.s(5, 4, 0xfff6c8); },
  energy(L) { L(m => poly(m, [9.5, 0.5, 2.5, 9, 7, 9, 5.5, 15.5, 13.5, 6.5, 9, 6.5, 11.5, 0.5]), GOLD, { bot: 1 }); },
  star(L, b) { L(m => poly(m, starPts(8, 8.7, 7.8, 3.3)), GOLD, { bot: 1 }); b.s(7, 5, 0xfff6c8); },
  xp(L, b) { L(m => { rect(m, 1, 4, 14, 8); rect(m, 2, 3, 12, 10); }, 0x7a4fd6, { bot: 1 }); text(b, 'XP', 4, 5, INK, 1, 0x3a2470); },
  shooting(L, b) { [[2, 13, 2], [4, 11, 2], [6, 10, 1]].forEach(p => rect(col(b, DIM), p[0], p[1], p[2], p[2])); L(m => disc(m, 10, 6, 4.6), BALL, { bot: 1 }); seamBall(b, 10, 6, 4.6); },
  three(L, b) { L(m => disc(m, 8, 8, 7.2), CORAL, { bot: 1 }); text(b, '3', 5, 3, INK, 2, 0x8a2020); },
  finishing(L, b) { L(m => disc(m, 8, 4, 3.4), BALL, { bot: 1 }); seamBall(b, 8, 4, 3.4); L(m => poly(m, [3, 8, 13, 8, 11, 14.5, 5, 14.5]), INK, { flat: 1 }); net(b, 4, 9, 8, 6);
    L(m => rect(m, 1, 7, 14, 2), CORAL, { bot: 1 }); },
  passing(L, b) { L(m => { rect(m, 1, 4, 8, 3); poly(m, [8, 0.5, 15, 5.5, 8, 10.5]); }, TEAL, { bot: 1 }); L(m => disc(m, 5, 11.5, 3.6), BALL, { bot: 1, edge: OL }); seamBall(b, 5, 11.5, 3.6); },
  defense(L) { L(m => poly(m, [1.5, 1, 14.5, 1, 14.5, 8, 8, 15.5, 1.5, 8]), GOLD, { bot: 1 }); L(m => poly(m, [3.5, 3, 12.5, 3, 12.5, 8, 8, 13, 3.5, 8]), TEAL, { bot: 1 }); L(m => rect(m, 7, 4, 2, 7), 0x8ff0e6, { flat: 1 }); },
  speed(L, b) { rect(col(b, DIM), 0, 3, 5, 1); rect(col(b, DIM), 2, 6, 4, 1); rect(col(b, DIM), 0, 9, 3, 1);
    L(m => poly(m, [3, 8, 7, 4, 10, 4, 10, 8, 15, 10, 15, 13, 3, 13]), CORAL, { bot: 1 }); rect(col(b, 0xe8e4f4), 3, 13, 12, 2); b.s(8, 6, INK); b.s(9, 8, INK); b.s(12, 11, GOLD); b.s(13, 11, GOLD); },
  stamina(L, b) { L(m => { disc(m, 5, 6, 3.7); disc(m, 11, 6, 3.7); poly(m, [1.5, 7, 14.5, 7, 8, 14.5]); }, 0xff3b5c, { bot: 1 }); b.s(4, 4, 0xffd0d8);
    [[3, 8], [4, 8], [5, 8], [6, 7], [6, 6], [7, 7], [7, 8], [7, 9], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8], [12, 8]].forEach(p => b.s(p[0], p[1], INK)); },
  trophy(L, b) { L(m => { line(m, 2, 3, 1, 4); line(m, 1, 5, 2, 7); line(m, 13, 3, 14, 4); line(m, 14, 5, 13, 7); }, 0xd99a1c, { flat: 1 }); L(m => poly(m, [3, 2, 13, 2, 12.5, 7, 10, 9.5, 6, 9.5, 3.5, 7]), GOLD, { bot: 1 });
    L(m => rect(m, 7, 9, 2, 3), 0xd99a1c, { flat: 1 }); L(m => { rect(m, 4, 12, 8, 3); }, 0x8a5a32, { bot: 1 }); b.s(5, 3, 0xfff6c8); b.s(5, 4, 0xfff6c8); rect(col(b, GOLD), 6, 13, 4, 1); },
  calendar(L, b) { L(m => rect(m, 2, 3, 12, 12), INK, { bot: 1 }); L(m => rect(m, 2, 3, 12, 3), CORAL, { flat: 1 }); rect(col(b, OL), 4, 1, 2, 3); rect(col(b, OL), 10, 1, 2, 3);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) rect(col(b, i === 2 && j === 1 ? CORAL : 0x9d97c9), 4 + i * 3, 8 + j * 3, 2, 2); },
  contract(L, b) { L(m => rect(m, 2, 1, 10, 14), 0xf3ead2, { bot: 1 }); for (let y = 3; y < 10; y += 2) rect(col(b, 0xb7ad94), 4, y, y === 9 ? 4 : 6, 1);
    [[4, 12], [5, 11], [6, 12], [7, 11], [8, 12]].forEach(p => b.s(p[0], p[1], BLUE)); L(m => line(m, 9, 13, 14, 8, 2), GOLD, { bot: 1, edge: OL }); b.s(9, 14, OL); },
  play(L) { L(m => disc(m, 8, 8, 7.2), TEAL, { bot: 1 }); L(m => poly(m, [5.5, 3.5, 12.5, 8, 5.5, 12.5]), INK, { flat: 1 }); },
  shop(L, b) { disc(col(b, 0x5a4a8a), 8, 6.5, 4, (x, y, d) => d > 2.6 && y < 7); L(m => rect(m, 2, 6, 12, 9), CORAL, { bot: 1 }); rect(col(b, 0xc8373a), 3, 7, 10, 1); L(m => poly(m, starPts(8, 11, 3, 1.3)), GOLD, { flat: 1 }); },
  home(L, b) { L(m => rect(m, 11, 2, 2, 4), 0xb83a3a, { flat: 1 }); L(m => poly(m, [0.5, 8.5, 8, 1, 15.5, 8.5]), CORAL, { bot: 1 }); L(m => rect(m, 3, 8, 10, 7), 0xf3ead2, { bot: 1, edge: OL }); L(m => rect(m, 7, 10, 3, 5), 0x8a5a32, { flat: 1 }); b.s(4, 10, 0x6fd3ff); b.s(5, 10, 0x6fd3ff); },
  player(L) { L(m => disc(m, 8, 16, 7, (x, y) => y < 15), TEAL, { bot: 1 }); L(m => disc(m, 8, 5.5, 3.8), INK, { bot: 1, edge: OL }); },
  team(L) { L(m => { disc(m, 3.5, 14.5, 3.6, (x, y) => y < 14); disc(m, 3.5, 6, 2.4); disc(m, 12.5, 14.5, 3.6, (x, y) => y < 14); disc(m, 12.5, 6, 2.4); }, 0x2a8f86, { bot: 1 });
    L(m => disc(m, 8, 17, 5.2, (x, y) => y < 15), TEAL, { bot: 1, edge: OL }); L(m => disc(m, 8, 8, 3), INK, { bot: 1, edge: OL }); },
  career(L) { L(m => poly(m, [3, 0.5, 7, 0.5, 9.5, 7, 6, 7]), CORAL, { flat: 1 }); L(m => poly(m, [9, 0.5, 13, 0.5, 10, 7, 6.5, 7]), TEAL, { flat: 1 });
    L(m => disc(m, 8, 10.5, 4.8), GOLD, { bot: 1, edge: OL }); L(m => poly(m, starPts(8, 10.8, 3, 1.3)), 0xfff6c8, { flat: 1 }); },
  lock(L, b) { disc(col(b, 0xb9b4cc), 8, 7, 4.2, (x, y, d) => d > 2.4 && y < 8); L(m => rect(m, 3, 7, 10, 8), GOLD, { bot: 1 }); rect(col(b, OL), 7, 9, 2, 2); rect(col(b, OL), 7, 11, 1, 2); },
  up(L) { L(m => poly(m, [8, 0.5, 15.5, 8, 11, 8, 11, 15.5, 5, 15.5, 5, 8, 0.5, 8]), GREEN, { bot: 1 }); },
  check(L) { L(m => poly(m, [0.5, 8, 3.5, 5, 6.5, 8, 12.5, 1.5, 15.5, 4.5, 6.5, 13.5]), GREEN, { bot: 1 }); },
  // ---- v2 attribute icons
  layup(L, b) { L(m => rect(m, 8, 3, 8, 2), CORAL, { bot: 1 }); L(m => poly(m, [9, 5, 15, 5, 14, 10, 10, 10]), INK, { flat: 1 }); net(b, 9, 5, 6, 5);
    [[4, 7], [5, 5], [7, 3]].forEach(p => b.s(p[0], p[1], DIM)); L(m => disc(m, 5, 11.5, 3.6), BALL, { bot: 1, edge: OL }); seamBall(b, 5, 11.5, 3.6); },
  dunk(L, b) { L(m => disc(m, 8, 4.5, 4), BALL, { bot: 1 }); seamBall(b, 8, 4.5, 4); L(m => poly(m, [3.5, 11, 12.5, 11, 11, 15.5, 5, 15.5]), INK, { flat: 1 }); net(b, 4, 11, 8, 5);
    L(m => rect(m, 1, 9, 14, 2), CORAL, { bot: 1, edge: OL }); [[1, 5], [2, 6], [14, 5], [13, 6], [0, 2], [15, 2]].forEach(p => b.s(p[0], p[1], GOLD)); },
  inside(L, b) { L(m => poly(m, [4.5, 5, 11.5, 5, 14.5, 15.5, 1.5, 15.5]), BLUE, { bot: 1 }); rect(col(b, INK), 4, 5, 8, 1);
    L(m => rect(m, 5, 1, 6, 2), CORAL, { bot: 1 }); L(m => disc(m, 8, 11, 3.3), BALL, { bot: 1, edge: OL }); seamBall(b, 8, 11, 3.3); },
  mid(L, b) { rect(col(b, 0xe8e4f4), 0, 14, 16, 1); [[2, 11, 2], [4, 9, 2], [6, 8, 1]].forEach(p => rect(col(b, DIM), p[0], p[1], p[2], p[2])); L(m => disc(m, 10.5, 5.5, 4.4), BALL, { bot: 1 }); seamBall(b, 10.5, 5.5, 4.4);
    rect(col(b, GOLD), 1, 13, 3, 1); },
  ft(L, b) { L(m => { rect(m, 1, 3, 14, 10); rect(m, 2, 2, 12, 12); }, 0x7a4fd6, { bot: 1 }); text(b, 'FT', 4, 4, INK, 1, 0x3a2470); rect(col(b, INK), 3, 11, 10, 1); },
  dribble(L, b) { rect(col(b, 0xe8e4f4), 1, 14, 14, 1); [[3, 10], [3, 12], [12, 10], [12, 12]].forEach(p => rect(col(b, DIM), p[0], p[1], 1, 1)); L(m => disc(m, 8, 6.5, 5), BALL, { bot: 1 }); seamBall(b, 8, 6.5, 5);
    rect(col(b, DIM), 6, 13, 4, 1); },
  pass(L, b) { ICONS.passing(L, b); },
  reb(L, b) { L(m => rect(m, 1, 1, 9, 7), INK, { bot: 1 }); rect(col(b, CORAL), 4, 3, 3, 3); rect(col(b, INK), 5, 4, 1, 1); L(m => rect(m, 4, 8, 4, 1), CORAL, { flat: 1 });
    L(m => disc(m, 11, 11.5, 3.8), BALL, { bot: 1, edge: OL }); seamBall(b, 11, 11.5, 3.8); [[9, 6], [11, 5], [13, 6]].forEach(p => b.s(p[0], p[1], GREEN)); },
  perD(L, b) { L(m => poly(m, [4.5, 1, 11.5, 1, 11.5, 8, 8, 14.5, 4.5, 8]), TEAL, { bot: 1 }); L(m => rect(m, 7, 3, 2, 6), 0x8ff0e6, { flat: 1 });
    L(m => poly(m, [0.5, 8, 3.5, 4.5, 3.5, 11.5]), GOLD, { flat: 1 }); L(m => poly(m, [15.5, 8, 12.5, 4.5, 12.5, 11.5]), GOLD, { flat: 1 }); },
  intD(L, b) { L(m => rect(m, 1, 3, 14, 12), BRICK, { bot: 1 });
    for (let y = 3; y < 15; y++) for (let x = 1; x < 15; x++) { const row = Math.floor((y - 3) / 3); if ((y - 3) % 3 === 2 || (x + (row % 2) * 3) % 6 === 0) b.s(x, y, 0x5a2a20); }
    L(m => rect(m, 0, 1, 16, 2), 0x9d97c9, { bot: 1 }); },
  steal(L, b) { L(m => disc(m, 10.5, 10.5, 4.3), BALL, { bot: 1 }); seamBall(b, 10.5, 10.5, 4.3);
    [[0, 1], [0, 5], [3, 0]].forEach((p, i) => { for (let k = 0; k < 5; k++) b.s(p[0] + k + (i === 2 ? 1 : 0), p[1] + k + (i === 1 ? 0 : 1), GOLD); }); },
  block(L, b) { const S = 0xe6b48c; L(m => { rect(m, 3, 7, 8, 8); rect(m, 3, 2, 2, 5); rect(m, 5, 1, 2, 6); rect(m, 7, 1, 2, 6); rect(m, 9, 2, 2, 5); rect(m, 11, 6, 3, 3); }, S, { bot: 1 });
    [[5, 3], [5, 4], [5, 5], [7, 2], [7, 3], [7, 4], [7, 5], [9, 3], [9, 4], [9, 5]].forEach(p => b.s(p[0], p[1], dk(S)));
    L(m => disc(m, 13, 13, 2.6), BALL, { bot: 1, edge: OL }); }
};
function icon(name) {
  if (typeof name !== 'string' || !ICONS[name]) return cached('ico?' + name, 16, 16, () => null);
  return cached('ico' + name, 16, 16, () => {
    const b = new Buf(16, 16);
    ICONS[name]((fn, c, o) => { const m = new Mask(16, 16); fn(m); paint2(b, m, c, o || {}); }, b);
    outline(b, OL); return b;
  });
}

// ---------------------------------------------------------------- team logos 32x32
const EMBLEMS = [
  t => poly(t, starPts(16, 12.2, 7, 2.9)),
  t => poly(t, [18, 4, 11, 13, 15.5, 13, 13, 20, 21.5, 10, 17, 10, 20, 4]),
  t => { for (let x = 8; x < 25; x++) { const y = Math.round(9 + 2.2 * Math.sin((x - 8) / 16 * Math.PI * 2)); rect(t, x, y, 1, 3); rect(t, x, y + 5, 1, 3); } },
  t => { poly(t, [16, 4, 21, 10, 22, 15, 19, 19, 13, 19, 10, 15, 11, 10, 13, 12, 14, 8]); },
  t => { poly(t, [9.5, 18, 9.5, 8, 13, 12, 16, 5.5, 19, 12, 22.5, 8, 22.5, 18]); },
  t => { poly(t, [8, 9, 24, 6, 23, 9, 21, 9.5, 22, 12, 18.5, 12.5, 19, 15, 15, 15.5, 13, 19, 10, 15]); },
  t => { poly(t, [7, 19, 13.5, 7, 17, 13, 19.5, 9.5, 25, 19]); },
  t => { poly(t, [11.5, 17.5, 13, 13, 16, 11.5, 19, 13, 20.5, 17.5, 16, 18.5]); disc(t, 10, 10.5, 1.9); disc(t, 14, 7, 1.9); disc(t, 18, 7, 1.9); disc(t, 22, 10.5, 1.9); }
];
function badgeLogo(team) {   // the v1 badge: kept for teams without a drawn logo
  team = team || {};
  const abbr = String(team.abbr || '???').toUpperCase().slice(0, 3), p = hx(team.primary, 0x3d3870), s = hx(team.secondary, 0xffd23f), em = ((team.emblem | 0) % 8 + 8) % 8;
  return cached('logo' + JSON.stringify([abbr, p, s, em]), 32, 32, () => {
    const b = new Buf(32, 32), shape = (em + hash(abbr)) % 3, m = new Mask(32, 32);
    if (shape === 0) poly(m, [3, 2, 29, 2, 29, 16, 27, 22, 16, 30.5, 5, 22, 3, 16]);
    else if (shape === 1) disc(m, 16, 16, 14.8);
    else poly(m, [16, 0.5, 31, 16, 16, 31.5, 1, 16]);
    paint(b, m, ramp(s), { top: 1, bot: 1 });
    const inner = erode(m, 2); paint(b, inner, ramp(p), { top: 1, bot: 1 });
    const ec = readable(s, p), em1 = new Mask(32, 32);
    EMBLEMS[em](rel(em1, 0, -1));
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (em1.g(x, y) && !em1.g(x + 1, y + 1)) b.s(x + 1, y + 1, mix(p, SHADOW, 0.5));
    paint(b, em1, ramp(ec), { top: 1, bot: 1 });
    if (em === 3) disc(col(b, mix(ec, 0xffffff, 0.5)), 16, 14.5, 2.4);
    if (em === 4) [11, 16, 21].forEach(x => b.s(x, 14, CORAL));
    if (em === 6) poly(col(b, 0xffffff), [11.5, 10, 13.5, 6, 15.5, 10, 13.5, 9]);
    const w = textW(abbr), tx = Math.round((32 - w) / 2), band = mix(p, SHADOW, 0.45);
    for (let y = 18; y < 25; y++) for (let x = 0; x < 32; x++) if (inner.g(x, y) && Math.abs(x + 0.5 - 16) <= w / 2 + 2) b.s(x, y, band);
    text(b, abbr, tx, 19, readable(0xf4f1ff, band));
    outline(b, OL);
    return b;
  });
}

// ---------------------------------------------------------------- v25 team logos 48x48 (Shine: "look like a sports team logo")
// Every team has its own drawn logo: a mascot, a wordmark and colours that fit the city (big markets glossy and loud,
// small towns rustic). Drawn into a 48x48 buffer, then a black outline. Unknown teams fall back to badgeLogo.
const LS = 48;
const LM = fn => { const m = new Mask(LS, LS); fn(m); return m; };
function lFill(b, m, c) { c = hx(c); for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (m.g(x, y)) b.s(x, y, c); }
function lEdge(b, m, c, w) {   // the inner rim of a mask, w px thick
  c = hx(c); w = w || 1; const inner = erode(m, w);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (m.g(x, y) && !inner.g(x, y)) b.s(x, y, c);
}
function lClip(m, k) { const o = new Mask(LS, LS); for (let i = 0; i < o.a.length; i++) o.a[i] = m.a[i] & k.a[i]; return o; }
function lMinus(m, k) { const o = new Mask(LS, LS); for (let i = 0; i < o.a.length; i++) o.a[i] = m.a[i] & (1 - k.a[i]); return o; }
function lBands(b, m, cols, y0, y1) {   // horizontal colour bands across a mask (retro sunsets, skies)
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (m.g(x, y)) {
    const t = clamp((y - y0) / Math.max(1, y1 - y0), 0, 0.999); b.s(x, y, hx(cols[Math.floor(t * cols.length)]));
  }
}
function lDither(b, m, c1, c2, y0, y1) {   // two-colour vertical blend with a checker dither in the middle
  c1 = hx(c1); c2 = hx(c2);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (m.g(x, y)) {
    const t = clamp((y - y0) / Math.max(1, y1 - y0), 0, 1), d = ((x + y) & 1) ? 0.18 : -0.18;
    b.s(x, y, t + d > 0.5 ? c2 : c1);
  }
}
// pixel art: rows of characters, pal maps a character to a colour; anything else is transparent
function lArt(b, rows, x0, y0, pal, flip) {
  for (let y = 0; y < rows.length; y++) { const r = rows[y], n = r.length;
    for (let x = 0; x < n; x++) { const ch = r[x], c = pal[ch]; if (c === undefined || c === null) continue; b.s(x0 + (flip ? n - 1 - x : x), y0 + y, hx(c)); } }
}
function lArtMask(rows, x0, y0, flip) { return LM(m => rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] !== '.' && r[x] !== ' ') m.s(x0 + (flip ? r.length - 1 - x : x), y0 + y); })); }
// outlined text, centred on cx
function lText(b, s, cx, y, fill, edge, sc, shadow) {
  sc = sc || 1; const w = textW(s, sc), x = Math.round(cx - w / 2);
  if (shadow !== undefined) text(b, s, x + sc, y + sc, hx(shadow), sc);
  if (edge !== undefined) [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(d => text(b, s, x + d[0], y + d[1], hx(edge), sc));
  text(b, s, x, y, hx(fill), sc);
}
// a ribbon banner with folded tails: body from x0 to x1, h tall at y
function lRibbon(b, x0, x1, y, h, c, dark, tails) {
  c = hx(c); dark = hx(dark === undefined ? mix(c, SHADOW, 0.45) : dark);
  if (tails !== false) {
    const tw = 5;
    const L = LM(m => poly(m, [x0 - tw, y + 2, x0 + 1, y + 2, x0 + 1, y + h + 2, x0 - tw, y + h + 2, x0 - tw + 2, y + 2 + h / 2])),
      R = LM(m => poly(m, [x1 + tw, y + 2, x1 - 1, y + 2, x1 - 1, y + h + 2, x1 + tw, y + h + 2, x1 + tw - 2, y + 2 + h / 2]));
    lFill(b, L, dark); lFill(b, R, dark);
  }
  const body = LM(m => rect(m, x0, y, x1 - x0, h));
  lFill(b, body, c); rect(col(b, mix(c, GLOW, 0.35)), x0, y, x1 - x0, 1); rect(col(b, mix(c, SHADOW, 0.25)), x0, y + h - 1, x1 - x0, 1);
}
function lRot(m, cx, cy, rx, ry, ang, f) {   // filled ellipse, rotated (radians)
  const ca = Math.cos(ang), sa = Math.sin(ang), R = Math.max(rx, ry) + 1;
  for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = (dx * ca + dy * sa) / rx, v = (-dx * sa + dy * ca) / ry;
    if (u * u + v * v <= 1 && (!f || f(x, y, u, v))) m.s(x, y);
  }
}
function lStars(b, pts, c) { pts.forEach(p => b.s(p[0], p[1], hx(c))); }
const L_ROUND = m => disc(m, 24, 24, 22.6);
const L_SHIELD = m => poly(m, [3, 2, 45, 2, 45, 23, 41, 34, 24, 46, 7, 34, 3, 23]);
const L_HEX = m => poly(m, [24, 1, 44, 12.5, 44, 35.5, 24, 47, 4, 35.5, 4, 12.5]);
const L_DIAMOND = m => poly(m, [24, 0.5, 47.5, 24, 24, 47.5, 0.5, 24]);
const L_ROUNDSQ = m => { rect(m, 4, 2, 40, 44); rect(m, 2, 4, 44, 40); rect(m, 3, 3, 42, 42); };
const L_PENTA = m => poly(m, [24, 1, 46, 14, 41, 46, 7, 46, 2, 14]);
// skyline silhouette along the bottom of a mask
function lSkyline(b, clipM, base, cols, seed, winC, top) {
  const r = rng(seed), m = new Mask(LS, LS); let x = 0; top = top || 18;
  const tops = [];
  while (x < LS) { const w = 3 + Math.floor(r() * 4), h = 6 + Math.floor(r() * top); for (let i = 0; i < w && x + i < LS; i++) tops[x + i] = base - h; rect(m, x, base - h, w, h + 30); if (r() < 0.25) rect(m, x + Math.floor(w / 2), base - h - 3, 1, 3); x += w + (r() < 0.3 ? 1 : 0); }
  const k = lClip(m, clipM); lFill(b, k, cols[0]);
  for (let y = 0; y < LS; y++) for (let x2 = 0; x2 < LS; x2++) if (k.g(x2, y) && !k.g(x2 - 1, y) && cols[1]) b.s(x2, y, hx(cols[1]));
  if (winC) for (let y = 0; y < LS; y++) for (let x2 = 0; x2 < LS; x2++) if (k.g(x2, y) && k.g(x2 - 1, y) && k.g(x2 + 1, y) && y % 3 === 1 && x2 % 2 === 0 && r() < 0.45) b.s(x2, y, hx(winC));
  return k;
}
// v25.1 lettering: block letters from the pixel font, any scale, optional italic lean; painted with an edge and a drop shadow
const LWIDE = { P: ['1110', '1001', '1001', '1110', '1000'], K: ['1001', '1010', '1100', '1010', '1001'], N: ['10001', '11001', '10101', '10011', '10001'], M: ['10001', '11011', '10101', '10001', '10001'], W: ['10001', '10001', '10101', '11011', '10001'] };
function lGlyph(ch) { if (LWIDE[ch]) return LWIDE[ch]; const g = FONT[ch] || FONT['?']; return g.split('').map(d => (parseInt(d, 8) | 8).toString(2).slice(1)); }
function lWord(s, x, y, sc, lean) {
  s = String(s).toUpperCase(); sc = sc || 1; lean = lean || 0;
  const H = 5 * sc, m = new Mask(LS, LS); let cx = 0;
  for (let i = 0; i < s.length; i++) { const g = lGlyph(s[i]);
    for (let r = 0; r < 5; r++) for (let k = 0; k < g[r].length; k++) if (g[r][k] === '1')
      for (let dy = 0; dy < sc; dy++) { const yy = r * sc + dy, off = Math.round((H - 1 - yy) * lean); rect(m, x + (cx + k) * sc + off, y + yy, sc, 1); }
    cx += g[0].length + 1; }
  return m;
}
const lWordW = (s, sc, lean) => (String(s).toUpperCase().split('').reduce((t, ch) => t + lGlyph(ch)[0].length + 1, 0) - 1) * (sc || 1) + Math.round(5 * (sc || 1) * (lean || 0));
function lWordC(s, cx, y, sc, lean) { return lWord(s, Math.round(cx - lWordW(s, sc, lean) / 2), y, sc, lean); }
function lDilate(m, n) { let cur = m; for (let k = 0; k < (n || 1); k++) { const o = new Mask(LS, LS); for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (cur.g(x, y) || cur.g(x + 1, y) || cur.g(x - 1, y) || cur.g(x, y + 1) || cur.g(x, y - 1)) o.s(x, y); cur = o; } return cur; }
function lShift(m, dx, dy) { const o = new Mask(LS, LS); for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (m.g(x, y)) o.s(x + dx, y + dy); return o; }
function lPaintWord(b, m, fill, edge, shadow, hi) {
  if (shadow !== undefined) lFill(b, lShift(lDilate(m, edge !== undefined ? 1 : 0), 1, 1), shadow);
  if (edge !== undefined) lFill(b, lDilate(m, 1), edge);
  lFill(b, m, fill);
  if (hi !== undefined) for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (m.g(x, y) && !m.g(x, y - 1)) b.s(x, y, hx(hi));
}
function lStar(b, cx, cy, R, r, c) { lFill(b, LM(m => poly(m, starPts(cx, cy, R, r))), c); }
function lBall(b, cx, cy, r) {   // a basketball
  const m = LM(mm => disc(mm, cx, cy, r)); lFill(b, m, 0xe8742c);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (m.g(x, y)) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    if (Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6 || Math.abs(Math.hypot(dx + r * 0.95, dy) - r * 0.75) < 0.6 || Math.abs(Math.hypot(dx - r * 0.95, dy) - r * 0.75) < 0.6) b.s(x, y, 0x3a1a08);
    else if (dx + dy < -r * 0.9) b.s(x, y, 0xff9a4a);
  }
}
const TEAM_LOGOS = {};
const mir = half => half.map(r => r + r.split('').reverse().join(''));
const OB = { s: () => {} };
// ---- big markets
TEAM_LOGOS.irn = b => {   // Imperial Bay Anchors: an "IB" monogram in gold, the I is an anchor, a crown on top
  const NAVY = 0x14213d, GOLD = 0xd4af37, DGOLD = 0x8f6f12, LGOLD = 0xf7dc84;
  const A = LM(m => {
    rect(m, 13, 12, 4, 23); rect(m, 8, 15, 14, 3); disc(m, 15, 10, 3.3);
    for (let a = 0.12; a <= Math.PI - 0.12; a += 0.04) disc(m, 15 + Math.cos(a) * 11, 28 + Math.sin(a) * 9, 1.6);
    poly(m, [1.5, 25, 7, 29, 2, 32]); poly(m, [28.5, 25, 23, 29, 28, 32]);
  });
  const hole = LM(m => disc(m, 15, 10, 1.4)), AA = lMinus(A, hole);
  const B = LM(m => { rect(m, 22, 12, 6, 24); rect(m, 22, 12, 15, 5); rect(m, 22, 22, 14, 4); rect(m, 22, 31, 16, 5); disc(m, 36, 17, 5); disc(m, 37, 30, 6); });
  const Bh = LM(m => { rect(m, 28, 17, 5, 5); rect(m, 28, 26, 6, 5); disc(m, 33, 19, 2.6); disc(m, 34, 28.5, 2.6); });
  const BB = lMinus(B, Bh);
  const both = LM(m => { for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (AA.g(x, y) || BB.g(x, y)) m.s(x, y); });
  lFill(b, lShift(lDilate(both, 1), 1, 1), 0x0a1020); lFill(b, lDilate(BB, 1), NAVY); lFill(b, BB, GOLD); lEdge(b, BB, DGOLD, 1);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (BB.g(x, y) && !BB.g(x, y - 1)) b.s(x, y, LGOLD);
  lFill(b, lDilate(AA, 1), NAVY); lFill(b, AA, GOLD); lEdge(b, AA, DGOLD, 1);
  rect(col(b, LGOLD), 14, 13, 1, 20); rect(col(b, LGOLD), 9, 16, 12, 1);
  const cr = LM(m => poly(m, [19, 7, 19, 2, 21.5, 4.5, 24, 1, 26.5, 4.5, 29, 2, 29, 7]));
  lFill(b, lDilate(cr, 1), NAVY); lFill(b, cr, LGOLD); rect(col(b, DGOLD), 19, 6, 11, 1); b.s(24, 4, 0xc0392b);
};
TEAM_LOGOS.red = b => {   // Sunset Coast Rattlers: a rattlesnake coiled into an S over a striped retro sun
  const SN = 0xe8b04a, SND = 0x6b3b12, BELLY = 0xf7e3a1;
  const sun = LM(m => disc(m, 24, 25, 19, (x, y) => y < 25 || (y - 25) % 4 < 2 + Math.floor((y - 25) / 6) * 0 && (y - 25) % 4 !== 3));
  lBands(b, sun, [0xffe45c, 0xffc23a, 0xff9a3c, 0xff6f5a, 0xff4f8b, 0xd62f8f, 0x8a2bb8], 7, 43);
  const path = [[11, 37], [18, 40], [27, 39], [33, 34], [31, 28], [24, 25], [17, 22], [14, 16], [18, 10], [26, 8], [32, 10]];
  const S = LM(m => { for (let i = 1; i < path.length; i++) capsule(m, path[i - 1], path[i], 3); });
  lFill(b, lShift(S, 1, 1), 0x2b0f4c); lFill(b, S, SN);
  for (let i = 1; i < path.length; i++) { const p = path[i], q = path[i - 1], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; lFill(b, LM(m => poly(m, [mx - 2, my, mx, my - 2, mx + 2, my, mx, my + 2])), SND); }
  lEdge(b, S, 0x9a6420, 1);
  [[8, 36], [6, 35], [4, 34]].forEach((p, i) => lFill(b, LM(m => ellipse(m, p[0], p[1], 1.8, 1.6)), i % 2 ? BELLY : 0xd9c48a));
  const head = LM(m => poly(m, [29, 7, 33, 4.5, 40, 7.5, 40, 10, 33, 13, 29, 12]));
  lFill(b, head, SN); lEdge(b, head, 0x9a6420, 1); rect(col(b, SND), 31, 6, 5, 1);
  b.s(35, 8, 0x111111); b.s(34, 8, 0xffe45c);
  line(col(b, 0xe8203a), 40, 10, 44, 12); b.s(45, 11, 0xe8203a); b.s(45, 13, 0xe8203a);
  b.s(38, 11, 0xffffff); b.s(36, 12, 0xffffff);
};
TEAM_LOGOS.nor = b => {   // North Cape City Narwhals: a narwhal breaching a frozen moon, tusk out past the frame, NCC
  const NAVY = 0x0b2a5b, ICE = 0xcdeeff, ICED = 0x5d9fd8, WHITE = 0xf4f8ff;
  const moon = LM(m => disc(m, 22, 21, 17)); lDither(b, moon, 0x163a78, NAVY, 4, 36);
  lStars(b, [[14, 10], [28, 8], [10, 20], [33, 15]], WHITE);
  lSkyline(b, moon, 40, [0x27569a, 0x3a6fb8], 11, 0xffd23f, 12);
  const ang = -0.6, ca = Math.cos(ang), sa = Math.sin(ang), cx = 20, cy = 24;
  const P = (t, n) => [cx + ca * t - sa * n, cy + sa * t + ca * n];
  const tail = P(-12, 0), t1 = P(-17, -5), t2 = P(-17, 5), nt = P(-14.5, 0);
  const fl = LM(m => poly(m, [tail[0], tail[1], t1[0], t1[1], nt[0], nt[1], t2[0], t2[1]]));
  const body = LM(m => lRot(m, cx, cy, 13, 6, ang));
  const all = LM(m => { for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (body.g(x, y) || fl.g(x, y)) m.s(x, y); });
  lFill(b, lShift(all, 1, 1), 0x061a3c);
  lFill(b, fl, ICE);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (body.g(x, y)) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, v = (-dx * sa + dy * ca) / 6; b.s(x, y, v < -0.3 ? 0x8cc4ef : v > 0.45 ? WHITE : ICE); }
  lEdge(b, all, 0x2b5d96, 1);
  [P(-4, -3.5), P(0, -4), P(3, -3.5), P(-7, -3), P(-1, -2.5), P(5, -2.8)].forEach(p => b.s(p[0], p[1], 0x5d9fd8));
  const e = P(8.5, -1.5); b.s(e[0], e[1], 0x0b0b18);
  const h = P(12.5, -0.8), tip = P(32, -0.8);
  const tusk = LM(m => line(m, h[0], h[1], tip[0], tip[1], 2));
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (tusk.g(x, y)) b.s(x, y, (x + y) % 3 ? 0xfff4d6 : 0xb9a676);
  const w = lWord('NCC', 15, 38, 1, 0.3); lPaintWord(b, w, WHITE, NAVY, 0x061a3c);
};
TEAM_LOGOS.rav = b => {   // Neon Heights Wraiths: a neon "NH" sign with a wraith peeking over the top, claws on the edge
  const BOARD = 0x12061f, PINK = 0xff2bd6, PINKD = 0x8a1272, CYAN = 0x21e6ff, VIO = 0x7b2cff, HOOD = 0x2c0c52;
  const hood = LM(m => poly(m, [24, 1, 31, 5, 34, 13, 36, 18, 12, 18, 14, 13, 17, 5]));
  lFill(b, hood, HOOD); for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (hood.g(x, y) && x < 20 && (x + y) % 2) b.s(x, y, 0x461680);
  lEdge(b, hood, VIO, 1);
  lFill(b, LM(m => ellipse(m, 24, 11, 5, 5.5)), 0x05010c);
  [[21, 10], [22, 10], [26, 10], [27, 10]].forEach(p => b.s(p[0], p[1], CYAN)); b.s(21, 9, 0xbafcff); b.s(26, 9, 0xbafcff);
  const sign = LM(m => { rect(m, 3, 16, 42, 26); rect(m, 2, 17, 44, 24); });
  lFill(b, sign, BOARD); lEdge(b, sign, 0x3a1a5c, 1);
  [[2, 41, 4, 46], [44, 41, 42, 46]].forEach(l => line(col(b, 0x3a1a5c), l[0], l[1], l[2], l[3], 2));
  const w = lWordC('NH', 23, 20, 4, 0.08);
  lFill(b, lDilate(w, 1), PINKD); lFill(b, w, PINK); lFill(b, erode(w, 1), 0xffb8f2);
  for (let y = 18; y < 41; y++) for (let x = 4; x < 44; x++) if (!lDilate(w, 1).g(x, y) && lDilate(w, 2).g(x, y) && (x + y) % 2 === 0) b.s(x, y, 0x5a0f50);
  rect(col(b, CYAN), 5, 38, 38, 1); rect(col(b, 0x0a7f8f), 5, 39, 38, 1);
  [[14, 17], [17, 17], [31, 17], [34, 17]].forEach(p => { rect(col(b, 0xd8d0ff), p[0], p[1] - 2, 1, 3); b.s(p[0], p[1] + 1, 0xd8d0ff); });
  [[13, 16, 18, 16], [30, 16, 35, 16]].forEach(l => rect(col(b, HOOD), l[0], l[1] - 1, l[2] - l[0] + 1, 2));
};
TEAM_LOGOS.mos = b => {   // Monte Sol Monarchs: a royal monarch butterfly wearing a little crown, gold and purple
  const OR = 0xff9a1f, ORL = 0xffc04a, DK = 0x2a0d58, WHITE = 0xfff6e0, GOLD = 0xf2c14e;
  const wings = LM(m => { poly(m, [24, 18, 16, 8, 8, 4, 3, 7, 3, 15, 8, 22, 24, 24]); poly(m, [24, 18, 32, 8, 40, 4, 45, 7, 45, 15, 40, 22, 24, 24]);
    poly(m, [24, 23, 12, 25, 7, 31, 9, 39, 15, 41, 24, 31]); poly(m, [24, 23, 36, 25, 41, 31, 39, 39, 33, 41, 24, 31]); });
  lFill(b, lShift(wings, 1, 1), 0x14062e); lFill(b, wings, DK);
  const inner = erode(wings, 2); lDither(b, inner, ORL, OR, 6, 36);
  [[24, 20, 6, 6], [24, 20, 4, 12], [24, 20, 12, 18], [24, 26, 12, 34], [24, 26, 18, 38], [24, 20, 42, 6], [24, 20, 44, 12], [24, 20, 36, 18], [24, 26, 36, 34], [24, 26, 30, 38]].forEach(l => {
    const ln = LM(m => line(m, l[0], l[1], l[2], l[3])); lFill(b, lClip(ln, inner), DK); });
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (wings.g(x, y) && !inner.g(x, y) && (x * 3 + y) % 4 === 0) b.s(x, y, WHITE);
  const body = LM(m => { ellipse(m, 24, 25, 1.8, 10); disc(m, 24, 14, 2.2); }); lFill(b, body, 0x14062e);
  line(col(b, 0x14062e), 23, 13, 20, 8); line(col(b, 0x14062e), 25, 13, 28, 8);
  lFill(b, LM(m => poly(m, [21, 12, 21, 8, 22.5, 10, 24, 7, 25.5, 10, 27, 8, 27, 12])), GOLD); b.s(24, 10, 0xe0245e);
};
TEAM_LOGOS.zep = b => {   // Skyline City Kites: a kite with the whole skyline inside it, tail ribbons flying
  const MAG = 0xff3e7f, YEL = 0xffd23f, NIGHT = 0x0d1f4f, WHITE = 0xf4f8ff;
  const tail = [[26, 37], [24, 40], [20, 41], [16, 39], [12, 40], [8, 43], [5, 46]];
  for (let i = 1; i < tail.length; i++) lFill(b, LM(m => capsule(m, tail[i - 1], tail[i], 0.7)), WHITE);
  [[20, 41, MAG], [12, 40, YEL], [6, 45, MAG]].forEach(p => { lFill(b, LM(m => poly(m, [p[0] - 3, p[1] - 2, p[0], p[1], p[0] - 3, p[1] + 2])), p[2]); lFill(b, LM(m => poly(m, [p[0] + 3, p[1] - 2, p[0], p[1], p[0] + 3, p[1] + 2])), p[2]); });
  const K = LM(m => poly(m, [26, 1, 44, 17, 26, 38, 8, 17]));
  lFill(b, lShift(K, 1, 1), 0x061233); lFill(b, K, MAG);
  const I = erode(K, 2); lBands(b, I, [0xff7aa8, 0xff9a6b, 0x8a5cd6, 0x3a3aa8, NIGHT], 4, 26);
  lFill(b, LM(m => disc(m, 30, 12, 3)), YEL);
  lSkyline(b, I, 40, [0x0a1638, 0x24408a], 5, YEL, 16);
  line(col(b, YEL), 26, 3, 26, 36); line(col(b, YEL), 10, 17, 42, 17);
};
// ---- small markets
TEAM_LOGOS.ash = b => {   // Redwood Valley Foxes: a sly fox head on a big maple leaf
  const MAPLE = 0xb5301f, MAPLED = 0x7a1e12, STEM = 0x6b3e1f;
  const leaf = LM(m => poly(m, [24, 1, 27, 8, 31, 6, 30, 13, 37, 9, 36, 14, 45, 15, 40, 21, 43, 24, 34, 28, 35, 33, 26, 31, 25, 40, 23, 40, 22, 31, 13, 33, 14, 28, 5, 24, 8, 21, 3, 15, 12, 14, 11, 9, 18, 13, 17, 6, 21, 8]));
  lFill(b, lShift(leaf, 1, 1), 0x3a0d06); lFill(b, leaf, MAPLE); lEdge(b, leaf, MAPLED, 1);
  rect(col(b, STEM), 23, 38, 2, 9);
  const F = { o: 0xe8702a, d: 0x8a3010, e: 0x3a1608, w: 0xfff6e8, k: 0x1a0d06, h: 0xffb27a, g: 0x6fd36b };
  lArt(b, mir(['.d..........', '.dd.........', '.ded........', '.deed.......', '.deeed......', '.deeeoddddd.', 'doooooohhhhh', 'dooohooooooo',
    'doodddoooooo', 'dowgkkdooooo', 'wddooooooooo', 'wwwdoooooooo', '.wwwwdoooooo', '..wwwwwdoooo', '...wwwwwwooo', '....wwwwwwwk', '.....wwwwwwk', '......wwwwww', '........wwww']), 12, 11, F);
};
TEAM_LOGOS.tal = b => {   // Prairie Hollow Bison: a bison bursting out of a prairie sunset, wheat crossed below
  const BR = 0x5a3a1a, BRD = 0x2e1c0c, WHEAT = 0xe9c46a, WHEATD = 0xa8792a, HORN = 0xe9dcc0;
  [[[12, 46], [22, 34]], [[36, 46], [26, 34]]].forEach(s => { line(col(b, WHEATD), s[0][0], s[0][1], s[1][0], s[1][1]); for (let k = 0; k < 4; k++) { const t = k / 4, x = s[1][0] + (s[0][0] - s[1][0]) * t * 0.5, y = s[1][1] + (s[0][1] - s[1][1]) * t * 0.5; lFill(b, LM(m => ellipse(m, x, y, 1.3, 1.6)), WHEAT); } });
  const sun = LM(m => disc(m, 24, 22, 17)); lBands(b, sun, [0xffe07a, 0xf6b84a, 0xe8853a, 0xc8642e, 0x8a4a2a], 5, 37);
  const body = LM(m => poly(m, [2, 27, 3, 21, 7, 17, 11, 11, 19, 7.5, 27, 9, 34, 11, 40, 14, 44, 19, 44, 26, 41, 27.5, 41, 36, 37, 36, 36.5, 29.5, 30, 30.5, 29, 36, 25.5, 36, 25, 30.5, 19, 31, 17.5, 36, 13.5, 36, 13.5, 30.5, 8.5, 31, 5, 30, 3.5, 29]));
  lFill(b, lShift(body, 1, 1), 0x1a0f06); lFill(b, body, BR);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (body.g(x, y) && x < 24 - (y - 8) * 0.25 && (x * 3 + y * 5) % 7 < 5) b.s(x, y, BRD);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (body.g(x, y) && !body.g(x, y - 1) && x > 12) b.s(x, y, 0x8a5a2b);
  line(col(b, BRD), 44, 20, 46, 27);
  lFill(b, LM(m => poly(m, [7, 18, 5.5, 13.5, 8, 11, 8.5, 15, 9.5, 17])), HORN);
  b.s(6, 21, 0xfff1c9); b.s(3, 25, 0x0d0804);
};
TEAM_LOGOS.gra = b => {   // Millstone Golems: a huge "M" built from mill stones, with a golem's eyes glowing in it
  const ST = 0x8d939b, STD = 0x5c636e, STL = 0xb7bcc3, MOSS = 0x6a8f3a, EYE = 0xffa62b;
  const M = LM(m => poly(m, [3, 42, 3, 6, 13, 6, 24, 20, 35, 6, 45, 6, 45, 42, 35, 42, 35, 22, 24, 35, 13, 22, 13, 42]));
  lFill(b, lShift(M, 2, 2), 0x2a2d33); lFill(b, M, ST);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (M.g(x, y)) { const row = Math.floor((y - 6) / 5), bx = (x + (row % 2) * 4) % 8; if ((y - 6) % 5 === 4 || bx === 0) b.s(x, y, STD); else if ((y - 6) % 5 === 0) b.s(x, y, STL); }
  lEdge(b, M, 0x4a4f57, 1);
  [[3, 6, 10], [35, 6, 10]].forEach(r => { rect(col(b, MOSS), r[0], r[1], r[2], 1); [1, 4, 7].forEach(k => b.s(r[0] + k, r[1] + 1, MOSS)); });
  [[19, 25], [28, 25]].forEach(p => { rect(col(b, 0x1b1d21), p[0] - 1, p[1] - 1, 4, 3); rect(col(b, EYE), p[0], p[1], 2, 1); b.s(p[0], p[1] - 1, 0xffe08a); });
  [[9, 30, 11, 34], [40, 14, 38, 18], [29, 9, 31, 12]].forEach(l => line(col(b, 0x3a3e45), l[0], l[1], l[2], l[3]));
};
TEAM_LOGOS.cpl = b => {   // Tumbleweed Junction Coyotes: a coyote howling inside a horseshoe set with turquoise
  const IRON = 0xb8bec6, IROND = 0x6c737c, TURQ = 0x2aa198, MOON = 0xfff1c9, NIGHT = 0x2b1a3a;
  const sky = LM(m => disc(m, 24, 22, 15)); lBands(b, sky, [NIGHT, 0x4a2347, 0x7a3346, 0xb2513a], 8, 36);
  lFill(b, LM(m => disc(m, 29, 15, 6)), MOON); b.s(27, 14, 0xe8d6a6); b.s(31, 17, 0xe8d6a6);
  lStars(b, [[16, 11], [20, 8], [13, 18]], MOON);
  const rock = lClip(sky, LM(m => poly(m, [0, 48, 0, 32, 10, 31, 14, 29, 30, 29, 34, 32, 48, 33, 48, 48]))); lFill(b, rock, 0x9c4a1f);
  const coy = LM(m => poly(m, [14, 30, 15.5, 27, 18, 25, 20, 22, 21, 18, 21, 15, 20, 11.5, 22.5, 13.5, 23, 11, 24.3, 13.3, 26.3, 11.3, 30, 8, 30.5, 9.2, 27.6, 12.8, 25.8, 15.3, 25, 18.5, 25, 22.5, 26, 27.5, 27, 30, 29, 30.5, 22, 30.5, 21.5, 28, 19.5, 29.5, 17.5, 30.5]));
  lFill(b, coy, 0x1a0c06); line(col(b, 0x1a0c06), 15, 29, 11, 27, 2); b.s(25, 13, 0xffd23f);
  const shoe = LM(m => { disc(m, 24, 24, 22, (x, y, d) => d > 16.5 && y < 39 || (d > 16.5 && Math.abs(x + 0.5 - 24) > 9)); });
  const S = lMinus(shoe, LM(m => rect(m, 16, 38, 16, 10)));
  lFill(b, lShift(S, 1, 1), 0x2a2d33); lFill(b, S, IRON); lEdge(b, S, IROND, 1);
  for (let a = 0; a < 9; a++) { const t = Math.PI * (0.8 + a * 0.175); const x = 24 + Math.cos(t) * 19.3, y = 24 + Math.sin(t) * 19.3; if (y < 40) { const tq = a % 2 === 0; if (tq) { lFill(b, LM(m => disc(m, x, y, 1.6)), TURQ); b.s(x - 0.5, y - 0.5, 0x8ff0e0); } else rect(col(b, IROND), x - 0.5, y - 0.5, 1, 1); } }
};
TEAM_LOGOS.lum = b => {   // Firefly Meadows Volts: the firefly over a crackling VOLTS wordmark
  const GLOW = 0xffe74c, GLOW2 = 0xfff7b0, BODY = 0x26222e, HEAD = 0xe0533a;
  const halo = LM(m => disc(m, 24, 15, 13)); for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (halo.g(x, y) && (x + y) % 2 === 0) b.s(x, y, 0x3f7a3a);
  const FF = { k: BODY, K: 0x4a4458, w: 0xe6f7ff, W: 0x8cc6e0, y: GLOW, Y: GLOW2, e: 0xffffff, p: 0x111111, r: HEAD, o: 0xe0b81f };
  lArt(b, mir(['..k.........', '...k........', '....k.......', '.....k.rrrrr', '......rrrrrr', '......kkkkkk', 'WWW..kkeekkk', 'WwwW.kepekkk', 'WwwwWkeekkkk', 'WwwwwWkkkKkk',
    '.WwwwwWkkkkk', '..WwwwwWkkkk', '...WWWWWoooo', '.....oyyyyyy', '....oyyYYyyy', '....oyYYYyyy', '....oyyYyyyy', '.....oyyyyyy', '......ooyyyy', '........oooo']), 12, 1, FF);
  const w = lWord('VOLTS', 5, 28, 2, 0.25); lPaintWord(b, w, GLOW, 0x123a2a, 0x0a1f16, GLOW2);
  poly(col(b, 0xffffff), [41, 22, 44, 22, 42, 25, 45, 25, 39, 31, 41, 26, 38, 26]);
};
TEAM_LOGOS.ves = b => {   // Whispering Pines Phantoms: a haunted pine tree, hollow eyes and a ghostly tail
  const PINE = 0x1b4332, PINEL = 0x2d6a4f, LAV = 0xc8b6ff, MIST = 0xe9e2ff, NIGHT = 0x150f26;
  const tree = LM(m => { [[2, 14, 9], [10, 18, 13], [18, 21, 17], [27, 23, 20]].forEach(t => poly(m, [24, t[0], 24 + t[2], t[0] + t[1] * 0 + 12 + (t[1] - 14), 24 - t[2], t[0] + 12 + (t[1] - 14)])); });
  const trunkGhost = LM(m => { rect(m, 18, 33, 12, 6); poly(m, [18, 38, 18, 44, 21, 41, 24, 45, 27, 41, 30, 44, 30, 38]); });
  const all = LM(m => { for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (tree.g(x, y) || trunkGhost.g(x, y)) m.s(x, y); });
  lFill(b, lDilate(all, 1), LAV);
  lFill(b, tree, PINE); for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (tree.g(x, y) && x < 24 && (x + y) % 3 === 0) b.s(x, y, PINEL);
  lFill(b, trunkGhost, MIST); for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (trunkGhost.g(x, y) && x > 25 && (x + y) % 2) b.s(x, y, LAV);
  [[18, 21], [27, 21]].forEach(p => { lFill(b, LM(m => ellipse(m, p[0] + 1.5, p[1] + 2, 2.6, 3.2)), NIGHT); b.s(p[0] + 1, p[1] + 1, MIST); });
  lFill(b, LM(m => ellipse(m, 24, 29, 2.4, 2)), NIGHT);
};
// ---- mid-size markets
TEAM_LOGOS.kes = b => {   // Kestrel Point Comets: italic "KP" in gold with a comet blazing past
  const BL = 0x3a6df0, BLD = 0x14286e, GOLD = 0xffd23f, OR = 0xff8c2a, W = 0xfff7cf;
  [[[37, 9], [3, 30], 2.6, OR], [[37, 9], [6, 22], 1.6, GOLD], [[37, 9], [10, 36], 1.3, GOLD], [[37, 9], [2, 26], 0.8, W]].forEach(t => lFill(b, LM(m => capsule(m, t[0], t[1], t[2])), t[3]));
  const w = lWordC('KP', 22, 16, 4, 0.12); lPaintWord(b, w, GOLD, BLD, 0x0a1438, W);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (w.g(x, y) && y > 30) b.s(x, y, 0xf2b01e);
  lFill(b, LM(m => disc(m, 37, 9, 6.5)), OR); lFill(b, LM(m => disc(m, 37.5, 8.5, 5)), GOLD); lFill(b, LM(m => disc(m, 39, 7, 2)), W);
  lStars(b, [[42, 18], [30, 3], [44, 12]], W);
};
TEAM_LOGOS.gln = b => {   // Glenhaven Owls: a night owl's face, teal eyes wide open, crescent moon behind
  const PUR = 0x6b4fa0, PURD = 0x3e2a66, TEAL = 0x2ec4b6;
  lFill(b, lMinus(LM(m => disc(m, 37, 9, 7)), LM(m => disc(m, 40, 7, 6))), 0xfff3c0);
  const OW = { d: PURD, p: PUR, w: 0xe9e2ff, t: TEAL, k: 0x0d0a1a, o: 0xff9a1f, c: 0x9f86d0, B: 0x2a1a48, h: 0xbaf7f0 };
  const owl = mir(['..dd............', '..dpd...........', '..dppd..........', '..dpppdddddddddd', '.dpppppppppppppp', 'dpppBBBBBBpppppp', 'dppwwwwwwwBBpppp', 'dpwwwttttwwwpppp', 'dpwwthttttwwpppp',
    'dpwwttkkttwwpppo', 'dpwwttkkttwwppoo', 'dpwwttttttwwpppo', 'dpwwwttttwwwpppp', 'dppwwwwwwwwppppp', '.dppwwwwwwpppppp', '.dpppppppppcpcpc', '..dppppcpcpcpccc', '...ddppppppppppp', '.....ddddddddddd']);
  lFill(b, lShift(lArtMask(owl, 8, 12), 1, 1), 0x0d0a1a);
  lArt(b, owl, 8, 12, OW);
  lArt(b, ['oo.oo', 'o..o.'], 16, 31, { o: 0xff9a1f }); lArt(b, ['oo.oo', '.o..o'], 27, 31, { o: 0xff9a1f });
};
TEAM_LOGOS.cal = b => {   // Calder Bay Gulls: a harbour roundel, "CB" with a gull overhead
  const NAVY = 0x123a63, SKY = 0x4fa3e0, WHITE = 0xf8fbff;
  const O = LM(L_ROUND); lFill(b, O, SKY); const I = LM(m => disc(m, 24, 24, 20)); lFill(b, I, WHITE); const I2 = LM(m => disc(m, 24, 24, 18.5)); lDither(b, I2, 0x1c4f86, NAVY, 10, 40);
  const sea = lClip(I2, LM(m => rect(m, 0, 36, 48, 12))); lFill(b, sea, 0x0c2846); for (let x = 0; x < 48; x += 3) if (sea.g(x, 37)) rect(col(b, SKY), x, 37, 2, 1);
  const w = lWordC('CB', 24, 17, 3, 0); lPaintWord(b, w, WHITE, 0x0a1d33, undefined);
  const g = LM(m => { poly(m, [12, 10, 17, 7, 22, 10, 24, 12, 26, 10, 31, 7, 36, 10, 31, 9, 26, 13, 24, 14, 22, 13, 17, 9]); });
  lFill(b, g, WHITE); b.s(24, 13, 0xffb627);
};
TEAM_LOGOS.fro = b => {   // Frostvale Yetis: a yeti's snarl on a giant snowflake
  const SNOW = 0xcfe6ff, SNOWD = 0x7fa8d6, WHITE = 0xf8fbff, NAVY = 0x2a2650;
  const fl = LM(m => { for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 - Math.PI / 2, ex = 24 + Math.cos(a) * 22, ey = 24 + Math.sin(a) * 22; capsule(m, [24, 24], [ex, ey], 1.8);
    [0.55, 0.78].forEach(t => { const px = 24 + Math.cos(a) * 22 * t, py = 24 + Math.sin(a) * 22 * t; [-0.7, 0.7].forEach(d => capsule(m, [px, py], [px + Math.cos(a + d) * 6, py + Math.sin(a + d) * 6], 1)); }); } disc(m, 24, 24, 6); });
  lFill(b, lShift(fl, 1, 1), NAVY); lFill(b, fl, SNOW); lEdge(b, fl, SNOWD, 1);
  const Y = { f: WHITE, F: 0xc9d6e6, s: 0x6aa6e0, B: 0x1d2c5a, k: 0x111111, w: 0xffffff, r: 0xd94a6a };
  const yeti = mir(['....ffffffff', '..ffffffffff', '.fffFffffFff', 'ffffffffffff', 'fffsssssssss', 'ffsBBBssssss', 'ffssBBBsssss', 'ffsskwssssss', 'ffssssssssss', 'fffssssssssk', 'ffsskkkkkkkk', 'ffsskwkkrrrr', 'fffsssssssss', '.fffffffffff', '..ffFfffFfff', '....ffffffff']);
  lFill(b, lDilate(lArtMask(yeti, 12, 16), 1), NAVY); lArt(b, yeti, 12, 16, Y);
};
TEAM_LOGOS.dun = b => {   // Dunmore Lanterns: an old iron lantern with a glowing "D" inside, light spilling out
  const GOLD = 0xffb627, GOLDL = 0xffe28a, IRON = 0x241f3d, IRONL = 0x4a4270, IND = 0x3d2c8d;
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; if (Math.abs(Math.sin(a)) > 0.97) continue; const r0 = 14, r1 = 21 + (k % 2) * 2; lFill(b, LM(m => capsule(m, [24 + Math.cos(a) * r0, 25 + Math.sin(a) * r0], [24 + Math.cos(a) * r1, 25 + Math.sin(a) * r1], 1)), k % 2 ? GOLD : GOLDL); }
  const fr = LM(m => { disc(m, 24, 4, 2.6); poly(m, [15, 13, 24, 5, 33, 13]); rect(m, 14, 13, 20, 3); poly(m, [15, 16, 33, 16, 31, 37, 17, 37]); rect(m, 15, 37, 18, 3); poly(m, [18, 40, 30, 40, 27, 45, 21, 45]); });
  const hole = LM(m => disc(m, 24, 4, 1.1));
  lFill(b, lShift(lMinus(fr, hole), 1, 1), 0x0d0a1a); lFill(b, lMinus(fr, hole), IRON); lEdge(b, lMinus(fr, hole), IRONL, 1);
  const gl = LM(m => poly(m, [17, 17.5, 31, 17.5, 29.5, 35.5, 18.5, 35.5])); lDither(b, gl, GOLDL, GOLD, 18, 36);
  const d = lWordC('D', 24, 19, 3, 0); lFill(b, lDilate(d, 1), 0xc4631a); lFill(b, d, 0xfff7d6);
  rect(col(b, IRONL), 14, 13, 20, 1);
};
TEAM_LOGOS.brw = b => {   // Brightwater Herons: a heron standing against a big pale sun, reeds at its feet
  const GR = 0x0f5c40, GRL = 0x1f9e6e, CREAM = 0xf9e79f, WATER = 0x3fb7c9;
  const sun = LM(m => disc(m, 25, 21, 17)); lFill(b, sun, CREAM); lFill(b, lClip(sun, LM(m => { for (let y = 26; y < 40; y += 3) rect(m, 0, y, 48, 1); })), 0xf2d27a);
  const rip = LM(m => { rect(m, 8, 39, 32, 2); rect(m, 13, 42, 22, 1); }); lFill(b, rip, WATER);
  [[11, 22], [14, 28], [37, 25], [40, 30]].forEach(r => { line(col(b, GR), r[0], 40, r[0], r[1]); lFill(b, LM(m => ellipse(m, r[0], r[1], 1, 2.6)), 0x6b4a2a); });
  const H = LM(m => {
    lRot(m, 22, 24, 8, 4.5, -0.45); poly(m, [15, 26, 8, 32, 17, 28]);
    [[27, 21], [29, 16], [27, 12], [28, 8]].forEach((p, i, a) => { if (i) capsule(m, a[i - 1], p, 1.4); });
    disc(m, 29, 7, 2.3); poly(m, [30, 6, 40, 8, 30, 8.5]); poly(m, [27, 6, 23, 4, 27, 5]);
    line(m, 21, 28, 21, 40); line(m, 24, 28, 25, 40); line(m, 25, 40, 28, 40);
  });
  lFill(b, lShift(H, 1, 1), 0x062a1d); lFill(b, H, GR); for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (H.g(x, y) && !H.g(x, y - 1)) b.s(x, y, GRL);
  b.s(29, 6, CREAM); lFill(b, LM(m => poly(m, [31, 7, 40, 8, 31, 8.5])), 0xffb627);
};
TEAM_LOGOS.emb = b => {   // Emberfall Rhinos: a rhino charging out of the fire, horn first, sparks flying
  const FIRE = 0xff7a1a, FIRE2 = 0xffd23f, RED = 0x8e3b2f;
  const fl = LM(m => { poly(m, [47, 38, 40, 14, 37, 22, 33, 8, 29, 20, 26, 12, 23, 26, 30, 38]); });
  lFill(b, fl, RED); lFill(b, lClip(fl, LM(m => poly(m, [46, 38, 41, 22, 38, 28, 34, 16, 31, 27, 28, 22, 27, 34]))), FIRE); lFill(b, lClip(fl, LM(m => poly(m, [44, 38, 41, 30, 38, 33, 35, 26, 32, 34]))), FIRE2);
  [[[10, 41], [1, 41]], [[12, 44], [4, 45]], [[38, 41], [46, 42]]].forEach(sg => lFill(b, LM(m => capsule(m, sg[0], sg[1], 0.8)), 0xc9a98a));
  const R = { g: 0x8a8f99, d: 0x4e535c, l: 0xb5bac4, h: 0xf2e3c6, k: 0x111111, e: 0xffd23f };
  const rh = ['...h......................', '...hh.....................', '...hhh....................', '...hhh.........dd.........', '..hhhh...h....dggd........', '..hhhhg.hhgggdgggdd.......', '..hhhgggggggggggggggddd...',
    '.hhgggglggggggggggggggggd.', '.ggggkeggggggggggggggggggd', 'gggggggggggggggggggggggggd', 'ggggggggggggggggggggggggd.', '.ggglggggggggggggggggggd..', '..ggggggdddgggggggddgggd..', '...gggd...dggggd...dggd...', '....ggd....dggd....dggd...', '....ddd....ddd.....ddd....'];
  const RM = lArtMask(rh, 8, 22); lFill(b, lShift(lDilate(RM, 1), 1, 1), 0x1a0806); lFill(b, lDilate(RM, 1), 0x111111); lArt(b, rh, 8, 22, R);
  lStars(b, [[30, 6], [20, 14], [44, 8], [26, 4]], FIRE2); lStars(b, [[36, 4], [16, 18]], FIRE);
};
TEAM_LOGOS.jun = b => {   // Juniper Flats Sundogs: a happy dog's face in the middle of a blazing sun
  const SUN = 0xffc23a, SUND = 0xe07a1a, PUR = 0x7a3e9d;
  const rays = LM(m => { for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r = k % 2 ? 19 : 23, w = 0.17; poly(m, [24 + Math.cos(a - w) * 12, 24 + Math.sin(a - w) * 12, 24 + Math.cos(a) * r, 24 + Math.sin(a) * r, 24 + Math.cos(a + w) * 12, 24 + Math.sin(a + w) * 12]); } disc(m, 24, 24, 14); });
  lFill(b, lShift(rays, 1, 1), 0x3a1a4a); lFill(b, rays, SUND); lFill(b, LM(m => disc(m, 24, 24, 14)), SUN); lEdge(b, LM(m => disc(m, 24, 24, 14)), PUR, 1);
  const D = { o: 0xd08a3c, d: 0x6a3a12, w: 0xfff4d6, k: 0x111111, t: 0xff6f91, e: 0xffffff };
  const face = mir(['dd........', 'ddd.......', 'dddd......', 'ddddoooooo', 'dddooooooo', 'ddoooooooo', 'ddookeoooo', 'ddookkoooo', '.dooooooow', '..ooooowww', '..oooowwwk', '...oowwwww', '....wwwwtt', '.....wwwtt', '........tt']);
  lFill(b, lDilate(lArtMask(face, 14, 15), 1), 0x3a1a08); lArt(b, face, 14, 15, D);
};
TEAM_LOGOS.sal = b => {   // Saltmarsh Krakens: a kraken wrapped around a basketball
  const LIME = 0x9be564, LIMED = 0x4f8f2e, TEAL = 0x0f5e63;
  const T = (pts, r) => LM(m => { for (let i = 1; i < pts.length; i++) capsule(m, pts[i - 1], pts[i], r); });
  const back = [T([[16, 18], [8, 16], [4, 21], [6, 27], [10, 26]], 2), T([[32, 18], [40, 16], [44, 21], [42, 27], [38, 26]], 2)];
  back.forEach(t => { lFill(b, lShift(t, 1, 1), 0x062a24); lFill(b, t, LIME); lEdge(b, t, LIMED, 1); });
  const head = LM(m => { ellipse(m, 24, 12, 8, 9); }); lFill(b, lShift(head, 1, 1), 0x062a24); lFill(b, head, LIME);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (head.g(x, y) && x > 27) b.s(x, y, 0x7cc84a);
  lEdge(b, head, LIMED, 1); [[21, 6], [27, 5], [24, 3]].forEach(p => b.s(p[0], p[1], 0xd6ff9e));
  [[20, 12], [28, 12]].forEach(p => { lFill(b, LM(m => disc(m, p[0], p[1], 2.4)), 0xffe74c); rect(col(b, 0x111111), p[0], p[1] - 1.5, 1, 3); });
  lFill(b, lShift(LM(m => disc(m, 24, 30, 12)), 1, 1), 0x2a0f04); lBall(b, 24, 30, 12);
  const front = [T([[14, 22], [12, 30], [16, 37], [23, 39], [28, 36]], 1.8), T([[34, 22], [37, 31], [35, 39], [31, 43], [27, 44]], 1.8)];
  front.forEach(t => { lFill(b, t, LIME); lEdge(b, t, LIMED, 1); });
  [[13, 27], [15, 34], [20, 38], [36, 30], [35, 37], [31, 41]].forEach(p => b.s(p[0], p[1], 0xd6ff9e));
};
TEAM_LOGOS.cob = b => {   // Cobalt Harbor Tides: a curling wave that makes a big "C"
  const COB = 0x1d3fa8, COBD = 0x10246a, AQ = 0x7fdbff, WHITE = 0xf4fbff;
  const C = LM(m => disc(m, 24, 24, 21, (x, y, d) => { const dx = x + 0.5 - 27, dy = y + 0.5 - 26; return Math.hypot(dx, dy) > 10.5 && !(x > 30 && y > 14 && y < 34); }));
  lFill(b, lShift(C, 1, 1), 0x061233); lFill(b, C, COB);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (C.g(x, y)) { const d = Math.hypot(x + 0.5 - 24, y + 0.5 - 24); if (d > 17 && y < 24) b.s(x, y, 0x3a66d6); if (y > 30 && (y % 3 === 0) && (x + y) % 5 < 3) b.s(x, y, COBD); }
  const foam = LM(m => { for (let a = -Math.PI * 0.75; a < Math.PI * 0.05; a += 0.03) disc(m, 27 + Math.cos(a - Math.PI * 0.5) * 11, 26 + Math.sin(a - Math.PI * 0.5) * 11, 1.3); });
  lFill(b, lClip(lDilate(foam, 0), C), WHITE);
  const crest = LM(m => { for (let a = -Math.PI * 0.95; a < -Math.PI * 0.05; a += 0.03) disc(m, 24 + Math.cos(a) * 20.5, 24 + Math.sin(a) * 20.5, 1.2); });
  lFill(b, lClip(crest, C), WHITE);
  lFill(b, LM(m => { disc(m, 40, 13, 2.6); disc(m, 43, 16, 1.6); disc(m, 37, 10, 1.4); }), WHITE);
  lFill(b, LM(m => disc(m, 33, 26, 3.5)), AQ);
};
TEAM_LOGOS.sol = b => {   // Port Solace Corsairs: an eye-patched skull in a red bandana over crossed cutlasses
  const RED = 0xe63946, REDD = 0x9a1f2a, BONE = 0xf2ead8, BONED = 0xc2b79c, STEEL = 0xd5dde6, HILT = 0xe0b04a;
  [[[6, 41], [38, 7]], [[42, 41], [10, 7]]].forEach(s => { const bl = LM(m => capsule(m, s[0], s[1], 1.7)); lFill(b, lShift(bl, 1, 1), 0x0b1e3f); lFill(b, bl, STEEL); lEdge(b, bl, 0x8a95a3, 1); });
  [[7, 40], [41, 40]].forEach(p => { lFill(b, LM(m => disc(m, p[0], p[1], 3)), HILT); b.s(p[0] - 1, p[1] - 1, 0xfff0b0); });
  const K = { r: RED, R: REDD, w: BONE, s: BONED, k: 0x111111, d: 0xffffff, p: 0x1a1a1a };
  const sk = mir(['....rrrr', '..rrrrrr', '.rrdrrrr', 'rrrrrrRR', 'swwwwwww', 'wwwwwwww', 'wwkkkwww', 'wkkkkkww', 'wkkkkkww', 'wwkkkwww', 'swwwwwwk', '.swwwwww', '..wkwkwk', '..wwwwww']);
  lFill(b, lShift(lDilate(lArtMask(sk, 16, 10), 1), 1, 1), 0x0b1e3f); lFill(b, lDilate(lArtMask(sk, 16, 10), 1), 0x111111); lArt(b, sk, 16, 10, K);
  rect(col(b, 0x111111), 25, 16, 6, 5); line(col(b, 0x111111), 16, 15, 31, 19);
  lFill(b, LM(m => poly(m, [32, 13, 38, 11, 36, 15])), RED); lFill(b, LM(m => poly(m, [32, 14, 37, 17, 34, 17])), REDD);
  lFill(b, LM(m => disc(m, 15.5, 20, 1.3)), HILT);
};
TEAM_LOGOS.thw = b => {   // Thornwick Stags: a proud stag's head inside a ring of thorns
  const GR = 0x2d6a4f, GRD = 0x173d2c, WHITE = 0xf1faee, THORN = 0x6b4a2a;
  const O = LM(m => disc(m, 24, 25, 19)); lFill(b, O, GRD); const I = LM(m => disc(m, 24, 25, 15.5)); lDither(b, I, GR, 0x24563f, 10, 40);
  for (let k = 0; k < 18; k++) { const a = k * Math.PI / 9, x = 24 + Math.cos(a) * 17.2, y = 25 + Math.sin(a) * 17.2; lFill(b, LM(m => poly(m, [x - 1.5, y, x + Math.cos(a + 1.2) * 4.5, y + Math.sin(a + 1.2) * 4.5, x + 1.5, y])), THORN); }
  lFill(b, lMinus(O, I), GRD); for (let a = 0; a < 60; a++) { const t = a / 60 * Math.PI * 2; b.s(24 + Math.cos(t) * 17.2, 25 + Math.sin(t) * 17.2, THORN); }
  const S = { c: 0xe8d6a6, C: 0xb8a070, b: 0x8a5a2b, B: 0x5e3a18, w: WHITE, k: 0x111111 };
  const st = mir(['c...c.......', 'c..c........', 'cc.c...c....', '.ccc..c.....', '..cc.c......', '...ccc......', '....cc......', 'bbb...cbbbbb', '.bbbBbbbbbbb', '...bbbbbbbbb', '....bkbbbbbb', '.....bbbbbbb', '.....bbbbbbb', '......bbbbbb', '......bbwwww', '......bwwwkk', '.......wwwkk', '........wwww']);
  lFill(b, lDilate(lArtMask(st, 12, 9), 1), 0x111111); lArt(b, st, 12, 9, S);
};
TEAM_LOGOS.stf = b => {   // Starfall Meteors: a burning star diving out of the sky
  const OR = 0xff9f1c, FIRE = 0xff5a2e, YEL = 0xffe45c, W = 0xfff7d6;
  [[[32, 15], [5, 43], 7, FIRE], [[32, 15], [8, 40], 5, OR], [[32, 15], [12, 36], 2.8, YEL]].forEach(t => { const m = LM(mm => capsule(mm, t[0], t[1], t[2])); for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (m.g(x, y) && (Math.hypot(x - t[1][0], y - t[1][1]) > 6 || (x + y) % 2)) b.s(x, y, t[3]); });
  const st = LM(m => poly(m, starPts(32, 15, 12, 5.2))); lFill(b, lShift(st, 1, 1), 0x14122b); lFill(b, st, YEL); lEdge(b, st, OR, 1);
  lFill(b, LM(m => poly(m, starPts(31, 14, 5, 2.2))), W);
  lStars(b, [[43, 30], [40, 36], [12, 10], [18, 5], [45, 4]], W);
};
TEAM_LOGOS.hic = b => {   // Highcrest Condors: a condor's bald head and white ruff in front of a red peak
  const RED = 0x9d0208, GOLD = 0xffba08, BLK = 0x1b1b22, WHITE = 0xf2f2f2, SKIN = 0xd9603a, SKIND = 0x8a2a14;
  const mt = LM(m => poly(m, [2, 44, 24, 3, 46, 44])); lFill(b, lShift(mt, 1, 1), 0x3a0002); lFill(b, mt, RED);
  lFill(b, lClip(mt, LM(m => poly(m, [24, 3, 31, 16, 27, 14, 24, 17, 21, 14, 17, 16]))), WHITE);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (mt.g(x, y) && x > 24 && !mt.g(x + 1, y)) b.s(x, y, 0x6a0004);
  const body = LM(m => { ellipse(m, 27, 41, 14, 8); }); lFill(b, lClip(body, LM(m => rect(m, 0, 0, 48, 46))), BLK);
  const ruff = LM(m => { for (let k = 0; k < 9; k++) disc(m, 17 + k * 2.4, 31 + Math.sin(k) * 1, 3); }); lFill(b, ruff, WHITE); lEdge(b, ruff, 0xbfbfc8, 1);
  const head = LM(m => { ellipse(m, 27, 19, 7, 7); rect(m, 25, 22, 6, 9); }); lFill(b, head, SKIN); lEdge(b, head, SKIND, 1);
  [[23, 12], [26, 11], [29, 12]].forEach(p => lFill(b, LM(m => disc(m, p[0], p[1], 1.6)), SKIND));
  const beak = LM(m => poly(m, [21, 16, 13, 18, 10, 22, 12, 24, 13, 21, 21, 22])); lFill(b, beak, 0xf2e3c6); lEdge(b, beak, 0x9a8a6a, 1); b.s(10, 23, 0x333333); b.s(11, 24, 0x333333);
  lFill(b, LM(m => disc(m, 25, 17, 1.7)), 0xffd23f); b.s(25, 17, 0x111111);
};
TEAM_LOGOS.blm = b => {   // Blue Mesa Scorpions: a gold scorpion, tail cocked, crawling over a blue butte
  const BL = 0x3a86ff, BLD = 0x1d4fa8, GOLD = 0xffbe0b, GOLDD = 0x8a6200;
  const mesa = LM(m => poly(m, [1, 46, 8, 30, 12, 27, 36, 27, 40, 30, 47, 46])); lFill(b, mesa, BLD);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (mesa.g(x, y)) { if (y < 30) b.s(x, y, BL); else if (y % 4 === 0) b.s(x, y, 0x173f88); }
  const sc = LM(m => {
    ellipse(m, 22, 30, 4, 7); disc(m, 22, 22, 3.2);
    [[22, 36], [24, 40], [29, 42], [34, 39], [36, 33], [35, 27], [32, 23]].forEach((p, i, a) => { if (i) capsule(m, a[i - 1], p, 2 - i * 0.12); });
    capsule(m, [20, 20], [13, 14], 1.4); capsule(m, [24, 20], [29, 12], 1.4); ellipse(m, 11, 11, 3.2, 2.5); ellipse(m, 30, 9, 3.2, 2.5);
    [[18, 26, 11, 23], [18, 30, 11, 30], [18, 34, 12, 38], [26, 26, 31, 22], [26, 30, 31, 30], [26, 33, 30, 37]].forEach(l => line(m, l[0], l[1], l[2], l[3]));
  });
  lFill(b, lShift(sc, 1, 1), 0x2a1a00); lFill(b, sc, GOLD); lEdge(b, sc, GOLDD, 1);
  [[9, 11], [31, 8]].forEach(p => b.s(p[0], p[1], GOLDD));
  lFill(b, LM(m => poly(m, [32, 23, 29, 19, 33, 20])), 0xff5a4e);
  [[21, 21], [23, 21]].forEach(p => b.s(p[0], p[1], 0x111111)); [26, 29, 32].forEach(y => rect(col(b, GOLDD), 19, y, 7, 1));
};
TEAM_LOGOS.slv = b => {   // Silverlake Stingrays: a stingray banking hard, silver over violet
  const SIL = 0xc4cbd3, SILL = 0xe9edf1, SILD = 0x6c757d, VIO = 0x7209b7, VIOL = 0xb15cff;
  const ang = -0.35, ca = Math.cos(ang), sa = Math.sin(ang), P = (x, y) => [24 + (x - 24) * ca - (y - 20) * sa, 21 + (x - 24) * sa + (y - 20) * ca];
  const pts = [[24, 7], [26, 4], [28, 7], [34, 10], [42, 13], [46, 17], [41, 20], [33, 24], [27, 29], [24, 31], [21, 29], [15, 24], [7, 20], [2, 17], [6, 13], [14, 10], [20, 7], [22, 4]].map(p => P(p[0], p[1]));
  const ray = LM(m => poly(m, [].concat(...pts)));
  const tail = LM(m => { const a = P(24, 30), c = P(25, 37), d = P(30, 43), e = P(37, 45); capsule(m, a, c, 1.3); capsule(m, c, d, 1); capsule(m, d, e, 0.7); });
  lFill(b, lDilate(ray, 2), VIO); lFill(b, lDilate(ray, 1), VIOL);
  lFill(b, lShift(tail, 1, 1), 0x2a0450); lFill(b, tail, SILD); const bb = P(30, 43); lFill(b, LM(m => poly(m, [bb[0] - 1, bb[1] - 3, bb[0] + 3, bb[1] - 1, bb[0], bb[1]])), SILD);
  lFill(b, ray, SIL);
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (ray.g(x, y)) { const c = [x + 0.5, y + 0.5], dx = (c[0] - 24) * ca + (c[1] - 21) * sa; if (Math.abs(dx) < 5) b.s(x, y, SILL); else if (Math.abs(dx) > 15) b.s(x, y, 0x9aa3ad); }
  lEdge(b, ray, SILD, 1);
  [P(21, 11), P(27, 11)].forEach(p => { rect(col(b, 0x111111), p[0], p[1], 2, 2); b.s(p[0], p[1], 0xffffff); });
  [P(17, 16), P(31, 16), P(13, 19), P(35, 19), P(20, 22), P(28, 22), P(10, 16), P(38, 16)].forEach(p => rect(col(b, VIO), p[0], p[1], 1, 1));
};
TEAM_LOGOS.oak = b => {   // Oakhollow Boars: a mean boar's head with tusks, crossed oak leaves and acorns behind
  const LEAF = 0x7a8a3a, LEAFD = 0x3a4220, TAN = 0xdda15e;
  [[-0.7, 11, 12], [0.7, 37, 12]].forEach(l => { const m = LM(mm => lRot(mm, l[1], l[2], 11, 5, l[0], (x, y, u, v) => Math.abs(v) < 1 - Math.abs(Math.sin(u * 7)) * 0.18)); lFill(b, lShift(m, 1, 1), 0x1a1e0c); lFill(b, m, LEAF); lEdge(b, m, LEAFD, 1); });
  [[9, 30], [39, 30]].forEach(p => { lFill(b, LM(m => ellipse(m, p[0], p[1] + 1, 3, 3.6)), 0xa86e2e); lFill(b, LM(m => ellipse(m, p[0], p[1] - 2, 3.6, 2)), 0x5a3a1a); });
  const B = { b: 0x7a4a2a, d: 0x3a200c, t: 0xfff1c9, T: 0xd8c8a0, k: 0x111111, p: 0xe89a8a, P: 0x8a3a3a, h: 0x2a1a0c, r: 0xff3a2a, B: 0x1a0c04 };
  const bo = mir(['.dd...........', '.ddd.......hhh', '.dbdd...hhhhhh', '..dbbbbbbbbbbb', '..dbbbbbbbbbbb', '.dbbBBBbbbbbbb', 'dbbbbbBBbbbbbb', 'dbbbbbrkbbbbbb', 'dbbbbbbbbbbbbb', 'dbbbbbbbbbpppp', '.dbbbbbbbppppp', '.tdbbbbbbpPppp', '.ttdbbbbbppppp', '..ttdbbbbbbbbb', '...ttdbbbbbbbb', '.....ddddddddd']);
  lFill(b, lShift(lDilate(lArtMask(bo, 10, 12), 1), 1, 1), 0x1a0c04); lFill(b, lDilate(lArtMask(bo, 10, 12), 1), 0x111111); lArt(b, bo, 10, 12, B);
};
TEAM_LOGOS.cyp = b => {   // Cypress Delta Crocs: a croc with its jaws wide open around the word CROCS
  const G = 0x4f9a52, GD = 0x2c5e30, GL = 0x7cc47a, Y = 0xffd23f, OR = 0xe76f51;
  const up = LM(m => poly(m, [4, 14, 9, 6, 16, 4, 44, 9, 45, 13, 40, 16, 8, 18]));
  const lo = LM(m => poly(m, [6, 32, 42, 33, 44, 36, 40, 39, 10, 41, 4, 38]));
  [up, lo].forEach(j => { lFill(b, lShift(j, 1, 1), 0x0d2a12); lFill(b, j, G); lEdge(b, j, GD, 1); });
  for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) if (up.g(x, y) && !up.g(x, y - 1) && x % 3 === 0) b.s(x, y - 1, GD);
  for (let x = 12; x < 42; x += 3) { lFill(b, LM(m => poly(m, [x, 16.5, x + 2, 16.5, x + 1, 20])), 0xffffff); lFill(b, LM(m => poly(m, [x + 1, 33, x + 3, 33, x + 2, 29.5])), 0xffffff); }
  lFill(b, LM(m => disc(m, 12, 5, 3)), G); lFill(b, LM(m => disc(m, 12, 5, 1.8)), Y); rect(col(b, 0x111111), 12, 4, 1, 3);
  b.s(42, 10, 0x111111); rect(col(b, GL), 18, 7, 20, 1);
    const w = lWordC('CROCS', 25, 20, 2, 0); lPaintWord(b, w, Y, 0x0d3a33, 0x061a12, 0xfff3b0);
};
const LOGO_ABBR = { IMB: 'irn', SUN: 'red', NCC: 'nor', NEO: 'rav', MTS: 'mos', SKY: 'zep', RWV: 'ash', TWJ: 'cpl', MIL: 'gra', FFM: 'lum', PRH: 'tal', WSP: 'ves' };
function logo(team) {
  team = team || {};
  const ab = String(team.abbr || '').toUpperCase(), id = String(team.id || LOGO_ABBR[ab] || ab).toLowerCase(), f = TEAM_LOGOS[id];
  if (!f) return badgeLogo(team);
  return cached('logo2:' + id, LS, LS, () => { const b = new Buf(LS, LS); f(b); outline(b, OL); return b; });
}

// ---------------------------------------------------------------- textures
function planks(base, dark, seed, contrast) {
  const W = 64, H = 64, b = new Buf(W, H), r = rng(seed); base = hx(base); dark = hx(dark); contrast = contrast || 1;
  for (let j = 0; j < H / 4; j++) {
    const off = Math.floor(r() * 64), joints = [];
    const n = 2 + Math.floor(r() * 2); let p = off;
    for (let q = 0; q < n; q++) { joints.push(p % 64); p += q === n - 1 ? 0 : Math.floor(64 / n) + Math.floor((r() - 0.5) * 10); }
    let tint = 0;
    for (let i = 0; i < 64; i++) {
      const x = (off + i) % 64;
      if (joints.indexOf(x) >= 0) tint = (r() - 0.5) * 0.28 * contrast;
      for (let k = 0; k < 4; k++) {
        let c = tint > 0 ? mix(base, GLOW, tint * 0.6) : mix(base, dark, -tint);
        if (k === 0) c = mix(c, GLOW, 0.08);
        if (k === 3) c = mix(c, dark, 0.55 * contrast);
        if (joints.indexOf(x) >= 0 && k < 3) c = mix(c, dark, 0.6 * contrast);
        b.s(x, j * 4 + k, c);
      }
    }
    for (let g = 0; g < 7; g++) {                          // grain streaks
      const gx = Math.floor(r() * 64), gy = j * 4 + Math.floor(r() * 3), len = 3 + Math.floor(r() * 8), d = r() < 0.6;
      for (let i = 0; i < len; i++) { const c = b.gw(gx + i, gy); b.sw(gx + i, gy, mix(c, d ? dark : GLOW, 0.16 * contrast)); }
    }
  }
  return b;
}
const TEX = {
  hardwood: () => planks(0xd9893b, 0xa8622a, 3),
  paint: (o) => { const c = hx(o.color, 0x2a6fd6); return planks(c, mix(c, SHADOW, 0.35), 9, 0.7); },
  lockerWall: () => {
    const b = new Buf(64, 64), r = rng(4), base = 0x7d8fb3, grout = 0x3d3870;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const row = y >> 3, tx = (x + (row % 2) * 8) % 16, ty = y % 8;
      let c = base;
      if (ty === 7 || tx === 15) c = grout; else if (ty === 0 || tx === 0) c = mix(base, GLOW, 0.3); else if (ty === 6 || tx === 14) c = mix(base, SHADOW, 0.22);
      else if (r() < 0.06) c = mix(base, r() < 0.5 ? GLOW : SHADOW, 0.1);
      b.s(x, y, c);
    }
    return b;
  },
  locker: (o) => {
    const b = new Buf(32, 64), c = hx(o.color, 0x3a6df0), R = ramp(c), frame = mix(c, SHADOW, 0.6);
    b.fill(R[1]);
    for (let y = 0; y < 64; y++) { b.s(0, y, frame); b.s(31, y, frame); b.s(1, y, R[2]); b.s(30, y, R[0]); b.s(2, y, mix(R[1], GLOW, 0.12)); }
    for (let x = 0; x < 32; x++) { b.s(x, 0, frame); b.s(x, 63, frame); b.s(x, 1, R[2]); b.s(x, 62, R[0]); }
    for (let y = 3; y < 61; y++) { b.s(28, y, mix(R[1], SHADOW, 0.12)); b.s(4, y, mix(R[1], GLOW, 0.08)); }
    const vent = (y0) => { for (let i = 0; i < 4; i++) { const y = y0 + i * 3; rect(col(b, mix(c, 0x05030a, 0.7)), 7, y, 18, 1); rect(col(b, R[2]), 7, y + 1, 18, 1); b.s(6, y, R[0]); b.s(25, y, R[2]); } };
    vent(5); vent(48);
    rect(col(b, 0xdcd8e8), 9, 20, 14, 9); rect(col(b, 0x8f8aa8), 9, 28, 14, 1); rect(col(b, 0xffffff), 9, 20, 14, 1);
    b.s(10, 21, 0x8f8aa8); b.s(21, 21, 0x8f8aa8);
    const n = o.number === undefined || o.number === null ? '' : String(o.number).slice(0, 3);
    if (n) text(b, n, 16 - Math.ceil(textW(n) / 2), 22, 0x1f1c3d);
    rect(col(b, 0x2a2340), 23, 33, 3, 8); rect(col(b, 0xd8d4e4), 24, 34, 1, 6); b.s(25, 34, 0x9e99b4); b.s(24, 39, 0xffffff);
    [12, 52].forEach(y => { rect(col(b, 0x9e99b4), 2, y, 2, 3); b.s(2, y, 0xe8e4f4); });
    for (let y = 30; y < 46; y++) b.s(8 + ((y - 30) >> 2), y, mix(R[1], GLOW, 0.1));
    return b;
  },
  carpet: () => {
    const b = new Buf(32, 32), r = rng(5), base = 0x2f2a5c;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const dx = Math.abs(((x + 8) % 16) - 8), dy = Math.abs(((y + 8) % 16) - 8);
      let c = (dx + dy === 6) ? 0x463f84 : (dx + dy < 2 ? 0x8a3a5c : base);
      if ((x + y * 3) % 5 === 0 && c === base) c = 0x29244f;
      if (r() < 0.05) c = mix(c, GLOW, 0.08);
      b.s(x, y, c);
    }
    return b;
  },
  officeWall: () => {
    const b = new Buf(64, 64), r = rng(6), w = ramp(0x6a4026);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const px = x % 16; let c = w[1];
      const g = Math.sin((x * 1.7) + Math.sin(y * 0.15 + x) * 2.2); if (g > 0.75) c = mix(c, SHADOW, 0.18); else if (g < -0.85) c = mix(c, GLOW, 0.07);
      if (px === 0) c = 0x2b1810; else if (px === 1) c = w[2];
      else if (px >= 3 && px <= 13 && y >= 4 && y <= 59) {
        if (y === 4 || px === 3) c = mix(w[0], SHADOW, 0.2); else if (y === 59 || px === 13) c = w[2]; else c = mix(c, w[2], 0.06);
      } else if (px === 15) c = w[0];
      b.s(x, y, c);
    }
    for (let x = 0; x < 64; x++) { b.s(x, 0, 0x8a5634); b.s(x, 1, 0x4a2a18); }
    return b;
  },
  crowd: () => {
    const W = 128, H = 64, b = new Buf(W, H), r = rng(77);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) b.s(x, y, mix(0x24204a, 0x0d0b1c, 1 - y / H));
    for (let row = 0; row < 7; row++) {
      const y0 = row * 9 - 3, depth = (6 - row) / 6 * 0.5, off = (row % 2) * 4, fb = new Buf(W, H);
      for (let x = 0; x < W; x++) { b.sw(x, y0 + 8, mix(0x4a4488, SHADOW, depth)); b.sw(x, y0 + 9, mix(0x2a2650, SHADOW, depth)); }
      for (let i = 0; i < 16; i++) {
        const x0 = i * 8 + off + Math.floor(r() * 2), S = (x, y, c) => fb.sw(x, y, c), R_ = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) S(x + k, y + j, c); };
        if (r() < 0.08) { R_(x0 + 1, y0 + 4, 5, 4, mix(0x8a2f3c, SHADOW, depth)); R_(x0 + 1, y0 + 4, 5, 1, mix(0xb8485a, SHADOW, depth)); continue; }
        const skin = mix(SK(Math.floor(r() * 6)), SHADOW, depth), sh = ramp(mix(hx(pick(r, TEE_COLORS)), SHADOW, depth)), hair = mix(hx(pick(r, HAIR_COLORS.slice(0, 6))), SHADOW, depth);
        const dy = r() < 0.35 ? -1 : 0, y = y0 + dy, hs = Math.floor(r() * 4), up = r();
        R_(x0 + 1, y + 4, 5, 5, sh[1]); R_(x0 + 2, y + 3, 3, 1, sh[1]);
        R_(x0 + 1, y + 4, 1, 5, sh[2]); R_(x0 + 5, y + 4, 1, 5, sh[0]); S(x0 + 2, y + 3, sh[2]);
        R_(x0 + 2, y, 3, 3, skin); S(x0 + 4, y + 2, mix(skin, SHADOW, 0.3));
        if (hs === 0) R_(x0 + 2, y, 3, 1, hair);
        else if (hs === 1) { R_(x0 + 1, y - 1, 5, 2, hair); S(x0 + 1, y + 1, hair); S(x0 + 5, y + 1, hair); }
        else if (hs === 2) { R_(x0 + 2, y - 1, 3, 2, sh[1]); S(x0 + 5, y, sh[1]); }
        S(x0 + 2, y + 1, mix(skin, OL, 0.55)); S(x0 + 4, y + 1, mix(skin, OL, 0.55));
        if (up < 0.3) { const ax = up < 0.15 ? x0 : x0 + 6; R_(ax, y, 1, 4, skin); S(ax, y + 3, sh[1]); }
        if (up < 0.1) { R_(x0 + 6, y, 1, 4, skin); S(x0 + 6, y + 3, sh[1]); }
      }
      const add = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fb.gw(x, y) === -1 && (fb.gw(x + 1, y) !== -1 || fb.gw(x - 1, y) !== -1 || fb.gw(x, y + 1) !== -1 || fb.gw(x, y - 1) !== -1)) add.push(x, y);
      for (let k = 0; k < add.length; k += 2) fb.sw(add[k], add[k + 1], mix(OL, SHADOW, 0.2));
      for (let k = 0; k < fb.a.length; k++) if (fb.a[k] !== -1) b.a[k] = fb.a[k];
    }
    return b;
  },
  banner: (o) => {
    const b = new Buf(32, 64), c = hx(o.color, 0xff5a4e), R = ramp(c), m = new Mask(32, 64), tr = readable(0xffd23f, c);
    poly(m, [2, 3, 30, 3, 30, 55, 16, 62.5, 2, 55]);
    paint(b, m, R, { bot: 1 });
    const inn = erode(m, 2); for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) if (m.g(x, y) && !inn.g(x, y) && erode(m, 1).g(x, y)) b.s(x, y, tr);
    rect(col(b, 0x3a3550), 1, 1, 30, 2); rect(col(b, 0x9e99b4), 1, 1, 30, 1); b.s(0, 2, OL); b.s(31, 2, OL);
    const st = new Mask(32, 64); poly(st, starPts(16, 13, 5.5, 2.3)); paint(b, st, ramp(tr), { top: 1, bot: 1 });
    const words = String(o.text || 'CHAMPS').toUpperCase().split(/\s+/).slice(0, 5);
    words.forEach((w, i) => { w = w.slice(0, 6); const tw = textW(w); text(b, w, Math.round(16 - tw / 2), 22 + i * 7, i === 0 ? 0xf4f1ff : tr, 1, R[0]); });
    outline(b, OL);
    return b;
  },
  scoreboard: () => {
    const b = new Buf(64, 32), fr = ramp(0x3d3870);
    b.fill(0x0d0b1c);
    for (let x = 0; x < 64; x++) { b.s(x, 0, fr[2]); b.s(x, 1, fr[1]); b.s(x, 30, fr[1]); b.s(x, 31, fr[0]); }
    for (let y = 0; y < 32; y++) { b.s(0, y, fr[2]); b.s(1, y, fr[1]); b.s(62, y, fr[1]); b.s(63, y, fr[0]); }
    for (let y = 3; y < 29; y++) for (let x = 3; x < 61; x++) if ((x + y) % 2 === 0) b.s(x, y, 0x161330);
    text(b, 'HOME', 5, 4, 0x2ec4b6); text(b, 'AWAY', 44, 4, 0xff5a4e);
    const led = (s, x, y, c) => { text(b, s, x, y, mix(c, 0x0d0b1c, 0.75), 2); text(b, s, x, y, c, 2); };
    rect(col(b, 0x1a1636), 4, 11, 17, 13); rect(col(b, 0x1a1636), 43, 11, 17, 13);
    led('00', 5, 12, 0xffd23f); led('00', 44, 12, 0xffd23f);
    rect(col(b, 0x1a1636), 24, 6, 16, 9); text(b, '12:00', 23, 8, 0xff5a4e);
    text(b, 'Q1', 28, 19, 0x2ec4b6); for (let i = 0; i < 4; i++) b.s(26 + i * 4, 26, i ? 0x3d3870 : 0xffd23f);
    return b;
  },
  window: () => {
    const b = new Buf(64, 64), r = rng(8);
    const sky = [0x1a1440, 0x2a1d5c, 0x4a2a78, 0x7a3a7a, 0xc0567a];
    const bay = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const t = Math.min(0.999, y / 52) * (sky.length - 1), i = Math.floor(t), f = t - i;
      b.s(x, y, sky[Math.min(sky.length - 1, i + (f * 16 > bay[y % 4][x % 4] + 0.5 ? 1 : 0))]);
    }
    for (let i = 0; i < 24; i++) { const x = Math.floor(r() * 64), y = Math.floor(r() * 30); b.s(x, y, r() < 0.3 ? 0xffffff : 0xb8b0e8); }
    disc(col(b, 0xfff0c8), 46, 12, 5); disc(col(b, 0x2a1d5c), 48, 10.5, 4.2);
    let x = -2;
    while (x < 64) {
      const w = 6 + Math.floor(r() * 7), h = 14 + Math.floor(r() * 30), top = 64 - h, bc = pick(r, [0x16122e, 0x1d1838, 0x120f26]);
      for (let yy = top; yy < 64; yy++) for (let xx = x; xx < x + w; xx++) b.s(xx, yy, xx === x ? mix(bc, 0x7a3a7a, 0.35) : bc);
      if (r() < 0.35) { rect(col(b, bc), x + (w >> 1), top - 4, 1, 4); b.s(x + (w >> 1), top - 5, 0xff4a4a); }
      for (let yy = top + 2; yy < 62; yy += 3) for (let xx = x + 1; xx < x + w - 1; xx += 2) if (r() < 0.42) b.s(xx, yy, pick(r, [0xffd36a, 0xffe9a8, 0x8fe0ff]));
      x += w + Math.floor(r() * 2);
    }
    const f = ramp(0x2b1810);
    for (let i = 0; i < 64; i++) for (let k = 0; k < 3; k++) { b.s(i, k, f[k === 2 ? 0 : 1]); b.s(i, 63 - k, f[k === 0 ? 0 : 1]); b.s(k, i, f[1]); b.s(63 - k, i, f[k === 2 ? 0 : 1]); }
    for (let i = 3; i < 61; i++) { b.s(31, i, f[1]); b.s(32, i, f[0]); b.s(i, 31, f[1]); b.s(i, 32, f[0]); }
    return b;
  },
  concrete: () => {
    const b = new Buf(64, 64), r = rng(10), base = 0x5d5a72;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const v = r(); b.s(x, y, v < 0.12 ? mix(base, SHADOW, 0.18) : v > 0.92 ? mix(base, GLOW, 0.12) : mix(base, (x * 13 + y * 7) % 5 ? base : 0x56536a, 0.5)); }
    for (let k = 0; k < 9; k++) { const x = Math.floor(r() * 64), y = Math.floor(r() * 64); b.sw(x, y, 0x4a4760); b.sw(x + 1, y, 0x4a4760); b.sw(x, y + 1, 0x4f4c66); }
    let cx = 10, cy = 40; for (let i = 0; i < 30; i++) { b.sw(cx, cy, 0x3e3b52); cx += 1; cy += Math.floor(r() * 3) - 1; }
    return b;
  },
  bench: () => {
    const b = new Buf(64, 16), w = ramp(0xa8622a), metal = ramp(0x8f8aa8);
    for (let x = 0; x < 64; x++) {
      b.s(x, 1, w[2]); b.s(x, 2, w[1]); b.s(x, 3, w[0]);
      b.s(x, 6, w[2]); b.s(x, 7, w[1]); b.s(x, 8, w[1]); b.s(x, 9, w[0]);
      if (x % 9 === 3) { b.s(x, 2, mix(w[1], SHADOW, 0.2)); b.s(x, 7, mix(w[1], SHADOW, 0.2)); }
    }
    [6, 38].forEach(x0 => {
      for (let y = 0; y < 16; y++) { if (y === 0 || (y > 3 && y < 6) || y > 9) { b.s(x0, y, metal[2]); b.s(x0 + 1, y, metal[0]); } }
      for (let y = 4; y < 6; y++) { b.s(x0 + 20, y, metal[2]); b.s(x0 + 21, y, metal[0]); }
      b.s(x0 - 1, 15, metal[1]); b.s(x0 + 2, 15, metal[0]);
    });
    for (let x = 0; x < 64; x++) { b.s(x, 0, b.g(x, 0) === -1 ? -1 : b.g(x, 0)); }
    return b;
  },
  net: () => {
    const b = new Buf(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const a = (x + y) % 8 === 0, c = (x - y + 16) % 8 === 0;
      if (a || c) b.s(x, y, a && c ? 0xffffff : (a ? 0xe8e6f0 : 0xb9b4cc));
    }
    return b;
  }
};
const TEX_SIZE = { hardwood: [64, 64], paint: [64, 64], lockerWall: [64, 64], locker: [32, 64], carpet: [32, 32], officeWall: [64, 64], crowd: [128, 64], banner: [32, 64], scoreboard: [64, 32], window: [64, 64], concrete: [64, 64], bench: [64, 16], net: [16, 16] };
function texture(name, opts) {
  opts = opts || {};
  const sz = TEX_SIZE[name] || [64, 64];
  if (!TEX[name]) return cached('tex?' + name, sz[0], sz[1], () => null);
  return cached('tex' + name + JSON.stringify(opts), sz[0], sz[1], () => TEX[name](opts));
}

// ---------------------------------------------------------------- debug sheet
function sheet() {
  return cached('sheet', 1000, 900, () => {
    const Wd = 1000, Hd = 900, c = document.createElement('canvas'); c.width = Wd; c.height = Hd;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#20202a'; g.fillRect(0, 0, Wd, Hd);
    const lab = (s, x, y) => { const b = new Buf(textW(s) + 1, 6); text(b, s, 0, 0, 0xc0bcd8); g.drawImage(toCanvas(b), x, y); };
    const kits = [{ primary: '#d8352a', secondary: '#ffffff', number: 23 }, { primary: '#2ec4b6', secondary: '#14122b', number: 7 }, { primary: '#f0c84a', secondary: '#1d6e4a', number: 11 }, { primary: '#3d3870', secondary: '#ffd23f', number: 0 }];
    const looks = [68, 74, 80, 84, 88].map((h, i) => randomLook(i * 5 + 1, { heightIn: h }));
    let y = 4;
    Object.keys(POSES).forEach((p, pi) => {
      lab(p.toUpperCase(), 4, y);
      for (let f = 0; f < POSES[p]; f++) for (let k = 0; k < 2; k++) { const cv = player(looks[(pi + k * 2) % 5], kits[(pi + k) % 4], p, f); g.drawImage(cv, 4 + (f * 2 + k) * (W + 2), y + 8 + 74 - cv.height); }
      y += 86;
    });
    lab('FIGURES', 530, 4); ['coach', 'agent', 'fan', 'ref'].forEach((k, i) => { [1, 2].forEach((s, j) => { const cv = figure(k, s); g.drawImage(cv, 530 + i * 2 * (W + 2) + j * (W + 2), 12 + 74 - cv.height); }); });
    lab('PORTRAITS', 530, 100); looks.forEach((l, i) => g.drawImage(portrait(l, kits[i % 4]), 530 + i * 42, 108)); g.drawImage(ball(), 530, 152);
    lab('ICONS', 530, 170); Object.keys(ICONS).forEach((n, i) => g.drawImage(icon(n), 530 + (i % 18) * 20, 178 + Math.floor(i / 18) * 20));
    lab('LOGOS', 530, 250);
    const tc = [['#ff5a4e', '#ffd23f'], ['#2ec4b6', '#14122b'], ['#3a6df0', '#f4f1ff'], ['#8e4bc7', '#ffd23f'], ['#1f1c3d', '#ff5a4e'], ['#2fae63', '#f4f1ff'], ['#ef8a2e', '#1f1c3d'], ['#f4f1ff', '#c4302b']];
    ['BAY', 'NRT', 'PKS', 'VLT', 'RDG', 'HRB', 'SUN', 'CRW'].forEach((a, i) => g.drawImage(badgeLogo({ abbr: a, primary: tc[i][0], secondary: tc[i][1], emblem: i }), 530 + i * 36, 258));
    let x = 530; y = 300; lab('TEXTURES', x, y); y += 8;
    [['hardwood'], ['paint', { color: '#2a6fd6' }], ['lockerWall'], ['locker', { color: '#3a6df0', number: 23 }], ['carpet'], ['officeWall'], ['crowd'], ['banner', { color: '#ff5a4e', text: 'CHAMPS 2025' }], ['scoreboard'], ['window'], ['concrete'], ['bench'], ['net']].forEach(t => {
      const cv = texture(t[0], t[1]); if (x + cv.width > Wd) { x = 530; y += 70; } g.drawImage(cv, x, y); x += cv.width + 4;
    });
    return c;
  });
}

// v47 (Shine: "you struggle with making the characters look like they're sitting ... the legs blend into each other so it
// just looks like you have short legs"). A seated figure seen from the front, built from the standing sprite: the thighs
// fold toward us into a short lit band (the lap) that gets wider toward the knees, the knee caps catch the light, the
// shins keep their full length under a shadow from the lap, and the two legs part so there is daylight between them.
// k = 1 seated .. 0 standing (the rise in the locker room). Returns a canvas 6 px wider than the sprite, bottom-aligned.
const seatCache = new WeakMap();
function seated(look, kit, pose, frame, k, opt) {
  k = k == null ? 1 : clamp(+k || 0, 0, 1); opt = opt || {};
  const side = opt.side ? (opt.side < 0 ? -1 : 1) : 0;   // her: knees together, both shins slanted off to one side
  const src = opt.src || player(look, kit, pose, frame); if (!src || k <= 0 || !src.getContext) return src;   // v95 src: any front view of this look, drawn already
  let byK = seatCache.get(src); if (!byK) { byK = new Map(); seatCache.set(src, byK); }
  const kk = Math.round(k * 8), ck = kk * 3 + side + 1; if (byK.has(ck)) return byK.get(ck);
  let out = src;
  try {
    const D = dims(normLook(look)), Wd = src.width, H = src.height, sd = src.getContext('2d').getImageData(0, 0, Wd, H).data;
    const hip = Math.min(H - 8, D.hipY + 2), knee = Math.min(H - 6, D.hipY + D.thighLen + 1), tr = knee - hip;
    const band = Math.max(2, Math.round(tr + (Math.max(3, Math.round(D.thighLen * 0.42)) - tr) * kk / 8)), sp = side ? 0 : Math.round((normLook(look).heightIn > 74 ? 3 : 2) * kk / 8), pad = side ? 6 : 4;
    const OW = Wd + pad * 2, OH = H - (tr - band), half = Wd >> 1, cx = pad + half;
    const c = document.createElement('canvas'); c.width = OW; c.height = OH;
    const g = c.getContext('2d'), id = g.createImageData(OW, OH), od = id.data;
    const put = (x, y, sx, sy, f) => {
      if (x < 0 || x >= OW || y < 0 || y >= OH) return;
      const si = (sy * Wd + sx) * 4; if (sd[si + 3] < 8) return;
      const di = (y * OW + x) * 4; let r = sd[si], gg = sd[si + 1], b = sd[si + 2];
      if (f !== 1 && r + gg + b > 110) { if (f > 1) { r += (255 - r) * (f - 1); gg += (255 - gg) * (f - 1); b += (255 - b) * (f - 1); } else { r *= f; gg *= f; b *= f; } }
      od[di] = r; od[di + 1] = gg; od[di + 2] = b; od[di + 3] = sd[si + 3];
    };
    const row = (dy, sy, o, f) => { for (let x = 0; x < Wd; x++) put(x + pad + (x < half ? -o : o), dy, x, sy, f); };
    const opq = (x, y) => od[(y * OW + x) * 4 + 3] > 8;
    for (let y = 0; y < hip; y++) row(y, y, 0, 1);
    const sk = kk / 8;
    for (let j = 0; j < band; j++) {
      const t = (j + 1) / band, sy = hip + Math.floor(j * tr / band), o = Math.round(sp * t), dy = hip + j;
      row(dy, sy, o, 1 + sk * (j === band - 1 ? 0.2 : 0.04 + 0.08 * t));
      // the dark between the thighs
      let a = -1, b = -1; for (let x = cx - 1; x >= cx - 7; x--) if (opq(x, dy)) { a = x; break; }
      for (let x = cx; x <= cx + 7; x++) if (opq(x, dy)) { b = x; break; }
      if (a >= 0 && b >= 0 && sk > 0.4) for (let x = a + 1; x < b; x++) { const di = (dy * OW + x) * 4; od[di] = 30; od[di + 1] = 24; od[di + 2] = 38; od[di + 3] = 255; }
    }
    const sl = H - knee;
    for (let sy = knee; sy < H; sy++) {
      const r = sy - knee, f = r === 0 ? 1 - 0.36 * sk : r === 1 ? 1 - 0.24 * sk : r === 2 ? 1 - 0.12 * sk : 1, dy = hip + band + r;
      if (side) { const o = Math.round(side * r / sl * 5 * sk); for (let x = 0; x < Wd; x++) put(x + pad + o, dy, x, sy, f); }
      else { const o = sp + Math.round(r / sl * 1.6 * sk); row(dy, sy, o, f); }   // the feet a touch wider than the knees
    }
    g.putImageData(id, 0, 0); out = c;
  } catch (e) { out = src; }
  byK.set(ck, out); return out;
}
// v47 where things are on a front sprite of this look (the date view puts her hands on the table and a blush on her face)
function bodyDims(look) { const D = dims(normLook(look)); return { H: D.H, W: 40, cx: CX, hipY: D.hipY, shY: D.shY, headTop: D.headTop, headX: CX - 7, sx: D.sx, armW: D.armW, tw: D.tw, thighLen: D.thighLen }; }
// v47 the date view: her face, one frame each, arms hanging (the table hides them)
// v48 the stream: at the desk, both hands in front on the controller, the face doing the talking
const PADH = [[-0.3, 0.6, 'f'], [-0.3, 0.6, 'f']];
Object.assign(POSE, { st_flat: [{ f: 'flat', h: PADH }, { y: 1, f: 'flat', h: PADH }], st_open: [{ f: 'open', h: PADH }, { f: 'flat_open', h: PADH }], st_smile: [{ f: 'smile', h: PADH }, { y: 1, f: 'smile', h: PADH }],
  st_laugh: [{ f: 'laugh', h: PADH }, { y: 1, hd: -1, f: 'laugh', h: PADH }], st_shock: [{ f: 'shock', h: PADH }, { y: -1, f: 'shock', h: [[0.3, -0.5], [0.3, -0.5]] }],
  st_mad: [{ f: 'mad', h: PADH }, { y: 1, f: 'mad_open', h: PADH }], st_smirk: [{ f: 'smirk', h: PADH }, { f: 'smirk_open', h: PADH }], st_hype: [{ f: 'open', h: [[0.35, -0.9], [0.35, -0.9]] }, { y: -1, f: 'laugh', h: [[0.45, -0.8], [0.45, -0.8]] }] });
Object.assign(POSE, { dt_smile: [{ f: 'smile' }], dt_open: [{ f: 'open' }], dt_laugh: [{ f: 'laugh' }], dt_fond: [{ f: 'fond' }], dt_fondo: [{ f: 'fond_open' }], dt_moved: [{ f: 'moved' }], dt_movedo: [{ f: 'moved_open' }], dt_sorry: [{ f: 'sorry' }], dt_mad: [{ f: 'mad' }], dt_mado: [{ f: 'mad_open' }], dt_shock: [{ f: 'shock' }], dt_smirk: [{ f: 'smirk' }], dt_flat: [{ f: 'flat' }], dt_frown: [{ f: 'frown' }] });
// v126 the and-one: what he does with it once he is on his feet. Always to the crowd (drawn from the front).
Object.assign(POSE, {
  // both arms up and squeezed, twice
  flex: [
    { c: 1, kn: 0.6, fx: [2, 2], f: 'mad', h: [[0.75, 0.25], [0.75, 0.25]] },
    { c: 2, kn: 0.7, fx: [3, 3], f: 'mad_open', h: [[0.52, -0.55], [0.52, -0.55]] },
    { c: 3, tl: 1, kn: 0.8, fx: [3, 3], f: 'mad_open', h: [[0.44, -0.46], [0.44, -0.46]] },
    { c: 2, kn: 0.7, fx: [3, 3], f: 'mad_open', h: [[0.52, -0.58], [0.52, -0.58]] }
  ],
  // one arm up, the other hand slapping it
  flexone: [
    { c: 1, kn: 0.5, fx: [2, 2], f: 'smirk', h: [[0.2, 0.6, 'f'], [0.7, 0.1]] },
    { c: 1, kn: 0.5, fx: [2, 3], f: 'mad_open', h: [[-0.55, 0.12, 'f'], [0.52, -0.58]] },
    { c: 2, tl: 1, kn: 0.6, fx: [2, 3], f: 'mad_open', h: [[-0.95, -0.05, 'f'], [0.48, -0.52]] },
    { c: 1, kn: 0.5, fx: [2, 3], f: 'mad_open', h: [[-0.55, 0.12, 'f'], [0.52, -0.6]] }
  ],
  // fists down by his hips, everything he has got coming out of his mouth
  roar: [
    { c: 2, kn: 0.6, fx: [2, 2], hd: 1, f: 'mad', h: [[0.1, 0.55, 'f'], [0.1, 0.55, 'f']] },
    { c: 4, tl: 1, kn: 0.8, fx: [4, 4], hd: -1, f: 'mad_open', h: [[0.5, 0.78], [0.5, 0.78]] },
    { c: 5, tl: 2, kn: 0.9, fx: [4, 4], hd: 0, f: 'mad_open', h: [[0.42, 0.82], [0.42, 0.82]] },
    { c: 4, tl: 1, kn: 0.8, fx: [4, 4], hd: -1, f: 'mad_open', h: [[0.55, 0.74], [0.55, 0.74]] }
  ],
  // the fist pump
  pump: [
    { c: 3, kn: 0.7, fx: [2, 3], f: 'mad', h: [[0.45, 0.5], [0.35, 0.65, 'f']] },
    { c: 1, kn: 0.5, lift: [0, 2], fx: [2, 2], f: 'mad_open', h: [[0.45, 0.45], [0.35, -0.2, 'f']] },
    { y: -1, lift: [2, 5], kn: 0.6, fx: [1, 2], f: 'mad_open', h: [[0.5, 0.4], [0.22, -0.88]] },
    { c: 3, kn: 0.7, fx: [2, 3], f: 'mad_open', h: [[0.45, 0.5], [0.38, 0.3, 'f']] }
  ]
});
Object.keys(POSE).forEach(k => { POSES[k] = POSE[k].length; });

// ---------------------------------------------------------------- v48 the team gym (Shine: "make the gym a 3D team gym with
// good lighting and actual animation 2d 8 bit animations of the workout"). Lifts drawn on the same rig as everything else,
// with the iron drawn around the hands so the bar is always where the hands are.
//   workout(look, kit, kind, frame): kind
//     squat   0 standing tall .. 3 the hole, 4 the grind (shaking at the bottom)          front view, bar on the back
//     bench   0 locked out .. 3 the bar on the chest, 4 the grind, 5 racked               side view, on the bench
//     curl    0 hanging .. 2 out at shoulder height (a lateral raise)                     front view, dumbbells
//     spot    0 hands ready .. 1 hands on the bar                                         side view, behind the bench
//     plank   0..1 the breath                                                             side view, on the floor
// Returns a canvas, feet (or the floor under the bench) on the bottom row, the body centred.
const WK = { steel: 0xc4c8d4, steelD: 0x7a7e8a, steelL: 0xeef0f6, plate: 0x24222c, plateL: 0x46444f, plateD: 0x121018, pad: 0x1c1a24, padL: 0x3a3646, frame: 0x55586a, frameL: 0x8a8ea0 };
function wkUnder(b, x, y, c) { if (b.g(x, y) === -1) b.s(x, y, c); }
function wkShoulders(D, P) { const oyS = (P.y || 0) + (P.c || 0) + (P.tl || 0), y = D.shY + oyS + 0.5 + D.armW / 2; return [[CX + (P.x || 0) - D.sx, y], [CX + (P.x || 0) + D.sx, y]]; }
// a plate seen edge-on (front view): tall, thin, shaded, a coloured stripe on its rim
function wkPlateEdge(b, x, y, w, h, stripe, behind) {
  const put = behind ? (px, py, c) => wkUnder(b, px, py, c) : (px, py, c) => b.s(px, py, c);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const px = x + i, py = Math.round(y - h / 2) + j, edge = i === 0 || i === w - 1 || j === 0 || j === h - 1;
    put(px, py, edge ? OL : j === 1 ? WK.plateL : i === 1 && stripe != null ? stripe : WK.plate);
  }
}
// a plate face-on (side view): a disc with a lip, a hub and the stripe
function wkPlateFace(b, cx, cy, r, stripe) {
  disc(col(b, OL), cx, cy, r + 1);
  disc(col(b, WK.plate), cx, cy, r);
  disc(col(b, WK.plateL), cx - 0.6, cy - 0.6, r - 1.2, (x, y, d) => d > r - 2.6);
  if (stripe != null) disc(col(b, stripe), cx, cy, r - 2.4, (x, y, d) => d > r - 3.4);
  disc(col(b, WK.plateD), cx, cy, 2.2);
  disc(col(b, WK.steel), cx, cy, 1.2);
}
function wkBar(b, x0, x1, y, behind) {
  for (let x = Math.round(x0); x <= Math.round(x1); x++) {
    if (behind) { wkUnder(b, x, y - 1, OL); wkUnder(b, x, y, WK.steelL); wkUnder(b, x, y + 1, WK.steelD); wkUnder(b, x, y + 2, OL); }
    else { b.s(x, y - 1, OL); b.s(x, y, WK.steelL); b.s(x, y + 1, WK.steelD); b.s(x, y + 2, OL); }
  }
}
function wkSquat(L, fit, frame, stripe) {
  const k = frame >= 100 ? (frame % 50) / 12 : [0, 0.34, 0.7, 1, 1][frame], grind = frame === 4 || frame >= 150;   // v169 100 + depth in twelfths, 150 + when he's fighting it
  let hands = null;
  const P = D => {
    const c = Math.round(D.legLen * 0.42 * k), q = { c, tl: Math.round(k * 2), kn: 1, fx: [2 + Math.round(k * 4), 2 + Math.round(k * 4)], f: k > 0.6 ? (grind ? 'shock' : 'focus') : 'flat', x: grind ? 1 : 0, hd: Math.round(k) };
    const sh = wkShoulders(D, q);
    hands = [[sh[0][0] - 4, sh[0][1] - 3], [sh[1][0] + 4, sh[1][1] - 3]];
    q.h = [{ p: hands[0], l: 'f' }, { p: hands[1], l: 'f' }];
    return q;
  };
  W = 72; CX = 36; TOP = 6;
  let b;
  try { b = person(L, fit, P, null); } finally { W = 40; CX = 20; TOP = 0; }
  // the bar sits across the traps, behind the neck; the plates hang out past the hands
  const y = Math.round(hands[0][1]) - 1, cx = 36 + (grind ? 1 : 0);
  wkBar(b, cx - 33, cx + 33, y, true);
  [-1, 1].forEach(s => {
    wkPlateEdge(b, s < 0 ? cx - 30 : cx + 25, y + 1, 5, 19, stripe, true);
    wkPlateEdge(b, s < 0 ? cx - 33 : cx + 30, y + 1, 3, 15, null, true);
    for (let j = -2; j <= 3; j++) wkUnder(b, s < 0 ? cx - 24 : cx + 23, y + j, j === -2 || j === 3 ? OL : WK.steelD);   // the collar
  });
  return b;
}
// side view, then laid on its back: the standing profile (facing screen-right) is turned a quarter turn so the chest
// faces the ceiling, the head is on the left and the arms that were reaching forward now press straight up
function wkBench(L, fit, frame, stripe) {
  const ext = frame >= 100 ? 0.98 - 0.68 * (frame % 50) / 12 : [0.98, 0.74, 0.5, 0.3, 0.6, 0.98][frame], grind = frame === 4 || frame >= 150, racked = frame === 5;
  const D = dims(L), lean = 0, cx = 18;
  const thigh = D.thighLen, shin = D.shinLen;
  const P = { lean, y: 0, c: 0, hd: 0, hdx: 0, kp: [[-2, thigh], [-1, thigh]], ft: [[-shin - 2, D.ankleY - (D.hipY + thigh) - 1], [-shin - 1, D.ankleY - (D.hipY + thigh)]], ah: [[ext, grind ? 0.12 : 0.04], [ext, grind ? 0.1 : 0]] };
  const src = personSide(L, fit, P, {});
  // where the near hand ended up (personSide's own arithmetic)
  const shY = D.shY, A = [cx + lean, shY + 0.5 + D.armW / 2];
  let hxS = A[0] + P.ah[1][0] * D.armLen, hyS = A[1] + P.ah[1][1] * D.armLen; const dd = Math.hypot(hxS - A[0], hyS - A[1]); if (dd > D.armLen) { hxS = A[0] + (hxS - A[0]) / dd * D.armLen; hyS = A[1] + (hyS - A[1]) / dd * D.armLen; }
  hxS = clamp(hxS, 3, src.w - 3);
  // turn it: out x = src y, out y = (src.w - 1 - src x)
  let x0 = src.w, x1 = -1, y0 = src.h, y1 = -1;
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.g(x, y) !== -1) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const padL = 10, padT = 12, OW = (y1 - y0 + 1) + padL + 8, bodyH = x1 - x0 + 1;
  const rot = (sx, sy) => [sy - y0 + padL, (x1 - sx) + padT];
  const tws = Math.max(9, Math.round(D.tw * 0.7)), backX = cx - Math.floor(tws / 2) - 1;   // the back of the torso in the source
  const benchTop = rot(backX, 0)[1] + 1, headX = rot(0, D.headTop + 2)[0], hipX = rot(0, D.hipY + 2)[0];
  let footY = 0; for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.g(x, y) !== -1) footY = Math.max(footY, rot(x, y)[1]);
  const floor = Math.max(footY, benchTop + 6), OH = floor + 1;
  const b = new Buf(OW, OH);
  // the uprights behind the head (behind everything)
  const upX = rot(0, A[1])[0] - 1, hook = rot(A[0] + D.armLen * 0.98, 0)[1];
  for (let y = hook - 3; y <= floor; y++) { b.s(upX - 1, y, OL); b.s(upX, y, WK.frameL); b.s(upX + 1, y, WK.frame); b.s(upX + 2, y, OL); }
  for (let i = -2; i <= 3; i++) { b.s(upX + i, hook + 1, OL); b.s(upX + i, hook + 2, WK.frame); b.s(upX + i, hook + 3, OL); }
  for (let i = -3; i <= 4; i++) b.s(upX + i, floor, OL);
  // the bench: the pad under the back, a post down to the floor at each end
  const bx0 = headX - 3, bx1 = hipX + 4;
  for (let x = bx0; x <= bx1; x++) for (let j = 0; j < 4; j++) b.s(x, benchTop + j, j === 0 || j === 3 || x === bx0 || x === bx1 ? OL : j === 1 ? WK.padL : WK.pad);
  [bx0 + 3, bx1 - 3].forEach(px => { for (let y = benchTop + 4; y <= floor; y++) { b.s(px - 1, y, OL); b.s(px, y, WK.frameL); b.s(px + 1, y, WK.frame); b.s(px + 2, y, OL); } for (let i = -3; i <= 4; i++) { b.s(px + i, floor, OL); b.s(px + i, floor - 1, i === -3 || i === 4 ? OL : WK.frame); } });
  // him, laid on it
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const c = src.g(x, y); if (c !== -1) { const p = rot(x, y); b.s(p[0], p[1], c); } }
  // the bar end on: a plate face-on, in the near hand (on the hooks when racked)
  const hp = racked ? [upX + 1, hook - 1] : rot(Math.round(hxS), Math.round(hyS));
  wkPlateFace(b, hp[0] + 0.5, hp[1] - 1.5 + (grind ? 1 : 0), 8, stripe);
  return b;
}
function wkCurl(L, fit, frame) {
  const u = [0, 0.55, 1][frame];
  let hands = null;
  const P = D => {
    const q = { f: u > 0.9 ? 'focus' : 'flat', y: frame === 2 ? 0 : 0 };
    // a lateral raise: straight arms swing out to shoulder height
    const sh = wkShoulders(D, q), th = u * Math.PI * 0.47, r = D.armLen * 0.92;
    hands = [[sh[0][0] - 1 - Math.sin(th) * r, sh[0][1] + Math.cos(th) * r], [sh[1][0] + 1 + Math.sin(th) * r, sh[1][1] + Math.cos(th) * r]];
    q.h = [{ p: hands[0], l: 'f' }, { p: hands[1], l: 'f' }];
    return q;
  };
  W = 64; CX = 32; TOP = 0;
  let b; try { b = person(L, fit, P, null); } finally { W = 40; CX = 20; TOP = 0; }
  hands.forEach(h => { const x = Math.round(h[0]), y = Math.round(h[1]); for (let i = -4; i <= 4; i++) { b.s(x + i, y - 1, OL); b.s(x + i, y + 1, OL); b.s(x + i, y, Math.abs(i) >= 3 ? WK.plateL : WK.steel); } [-4, 4].forEach(e => { for (let j = -3; j <= 3; j++) { b.s(x + e - (e < 0 ? 1 : 0), y + j, OL); b.s(x + e + (e < 0 ? 0 : 1), y + j, j === -3 || j === 3 ? OL : WK.plate); } }); });
  return b;
}
function wkSpot(L, fit, frame) {
  const P = { lean: frame ? 4 : 2, tl: frame ? 2 : 1, hd: 1, ft: [[-2, 0], [2, 0]], ah: frame ? [[0.62, -0.52], [0.66, -0.5]] : [[0.5, 0.2], [0.55, 0.15]] };
  return personSide(L, fit, P, {});
}
function wkPlank(L, fit, frame) {
  const D = dims(L), P = { lean: 0, y: frame ? 1 : 0, ft: [[-1, 0], [1, 0]], ah: [[0.5, -0.1], [0.55, -0.12]] };
  const src = personSide(L, fit, P, {});
  let x0 = src.w, x1 = -1, y0 = src.h, y1 = -1;
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.g(x, y) !== -1) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  // face down: out x = (src.h - 1 - src y) (head to the right), out y = src x
  const OW = y1 - y0 + 3, OH = x1 - x0 + 3, b = new Buf(OW, OH);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const c = src.g(x, y); if (c !== -1) b.s(y1 - y + 1, x - x0 + 1, c); }
  void D; return b;
}
function workout(look, kit, kind, frame) {
  const L = normLook(look), K = normKit(kit), fit = fitFor(L, K), N = { squat: 5, bench: 6, curl: 3, spot: 2, plank: 2 }[kind] || 1;
  const f = frame >= 100 ? frame | 0 : ((frame | 0) % N + N) % N, stripe = hx(K.primary);
  return cached('wk' + JSON.stringify([L, K, kind, f]), 72, 72, () => {
    if (kind === 'squat') return wkSquat(L, fit, f, stripe);
    if (kind === 'bench') return wkBench(L, fit, f, stripe);
    if (kind === 'curl') return wkCurl(L, fit, f);
    if (kind === 'spot') return wkSpot(L, fit, f);
    if (kind === 'plank') return wkPlank(L, fit, f);
    return person(L, fit, POSE.idle[0], null);
  });
}

// ---------------------------------------------------------------- v169 any pose, worked out by whoever asks (the off-day
// activities: a punch, a golf swing, a bowler's slide). view: 's' side on facing right (P as in SIDE), 'f' front, 'b' back
// (P as in POSE). key names the pose for the cache. item(put, hands, D): what's in the hands; put(x, y, '#colour', w, h).
// Wide: 64 pixels across with the body's centre on 32, so a long arm or a kick has room.
function posed(look, kit, view, P, key, item) {
  const L = normLook(look), K = normKit(kit);
  return cached('ps' + JSON.stringify([L, K, view, key]), 64, L.heightIn - HPX, () => {
    const it = item ? (b, R, D) => item((x, y, c, w, h) => { const q = hx(c); for (let j = 0; j < (h || 1); j++) for (let i = 0; i < (w || 1); i++) b.s(Math.round(x) + i, Math.round(y) + j, q); }, R.arms.map(a => a.h), D) : null;
    W = 64; CX = 32; TOP = 0;
    try { return view === 's' ? personSide(L, fitFor(L, K), Object.assign({ cx: 30 }, P), { item: it }) : person(L, fitFor(L, K), P, { back: view === 'b', item: view === 'b' ? null : it }); } finally { W = 40; CX = 20; TOP = 0; }
  });
}

HR.Sprites = {
  posed, stride, finish, jumper, move, MOVES, tumble, gait, gaitLen, gaitStat, actor8, normLook, officialLook, W, SKINS, HAIRS, HAIR_COLORS, BEARDS, HEADS: HEADS.map(h => h.id), GEARS, POSES, SHOE_COLORS, SIDE_POSES: Object.keys(SIDE),
  HPX, heightPx, randomLook, player, JEWELS: Object.keys(JEWELS).map(id => Object.assign({ id }, JEWELS[id])), handle, official, npc, figure, draftFig, analyst, analystDims, ANALYSTS: Object.keys(ANALYSTS), rep, REPS: Object.keys(REPS), portrait, seated, bodyDims, workout, ball, icon, logo, texture, sheet, bust,
  ICONS: Object.keys(ICONS)
};
})();
