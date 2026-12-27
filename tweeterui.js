// Hardwood Rise — HR.TweeterUI (v29, Shine): the Tweeter app screen. A full-screen overlay inside #app that reads the
// posts tweeter.js wrote (st.tw) and draws a modern feed: Home + four filter tabs, trending topics, post threads,
// profiles, memes drawn from the game's own sprites, and your likes, replies and posts (which have consequences).
// ui.js calls HR.TweeterUI.open(state, { onClose, save }) and HR.TweeterUI.badge(state) for the unread count.
(function () {
  'use strict';
  const HR = window.HR = window.HR || {};
  const TW = () => HR.Tweeter, SP = () => HR.Sprites, SIM = () => HR.Sim;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TABS = [['home', 'Home'], ['fol', 'Following'], ['news', 'League News'], ['ana', 'Analytics'], ['meme', 'Memes'], ['rum', 'Rumors']];
  const CAT = { news: ['NEWS', '#2f7bff'], ana: ['ANALYSIS', '#2ec4b6'], meme: ['MEME', '#ffb02e'], rum: ['RUMOR', '#ff5a8a'] };
  const RS = { o: ['UNCONFIRMED', 'unc'], y: ['CONFIRMED', 'yes'], n: ['DIDN\'T HAPPEN', 'no'], h: ['PARTLY RIGHT', 'half'], x: ['NOTHING CAME OF IT', 'gone'] };
  let S = null, root = null, opts = {}, view = null, stack = [], seen0 = 0, shown = 25, imgCache = new Map();

  // ------------------------------------------------------------------ pictures
  function cv(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; fn(g, c); return c; }
  function url(key, make) {
    if (imgCache.has(key)) return imgCache.get(key);
    let u = ''; try { const c = make(); u = c ? (c.toDataURL ? c.toDataURL() : String(c)) : ''; } catch (e) { u = ''; }
    if (imgCache.size > 500) imgCache.clear();
    imgCache.set(key, u); return u;
  }
  function teamOf(id) { const s = SIM(); return s && id ? s.team(S, id) : null; }
  function kitFor(t, num) { return { primary: t ? t.primary : '#3d3870', secondary: t ? t.secondary : '#ffffff', number: num == null ? '' : num }; }
  function mono(t, c1, c2) {
    return cv(64, 64, g => {
      g.fillStyle = c1; g.fillRect(0, 0, 64, 64);
      g.fillStyle = c2; g.textAlign = 'center'; g.textBaseline = 'middle';
      const n = [...String(t)].length; g.font = `800 ${n >= 4 ? 20 : n >= 3 ? 24 : n === 2 ? 28 : 34}px "Barlow Condensed", Arial, sans-serif`;
      g.fillText(t, 32, 34);
    });
  }
  function avatar(a) {
    const v = (a && a.av) || {}, sp = SP();
    if (v.k === 'league') return url('av:league', () => cv(64, 64, g => {
      g.fillStyle = '#14122b'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(32, 32, 22, 0, 7); g.fill();
      g.strokeStyle = '#14122b'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 22, 0, 7); g.moveTo(10, 32); g.lineTo(54, 32); g.moveTo(32, 10); g.lineTo(32, 54); g.stroke();
      g.beginPath(); g.arc(14, 32, 14, -1.1, 1.1); g.stroke(); g.beginPath(); g.arc(50, 32, 14, 2.04, 4.24); g.stroke();
    }));
    if (v.k === 'dyn') return url('av:dyn', () => cv(64, 64, g => {
      g.fillStyle = '#ff4a3d'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#14122b'; g.font = 'italic 800 15px "Barlow Condensed", Arial'; g.textAlign = 'center'; g.fillText('DYNAMITE', 32, 38);
      g.fillStyle = '#ffd23f'; g.fillRect(44, 12, 3, 8); g.fillRect(41, 15, 9, 2);
    }));
    if (v.k === 'mono') return url('av:m:' + v.t + v.c1, () => mono(v.t, v.c1, v.c2));
    if (v.k === 'logo') { const t = teamOf(v.tid); return url('av:l:' + v.tid, () => t && sp ? sp.logo(t) : mono(t ? t.abbr : '?', t ? t.primary : '#333', '#fff')); }
    if (v.k === 'host') return url('av:h:' + v.w + v.mood, () => { const D = HR.DynShow; return D && D.face ? D.face(v.w, v.mood) : mono(v.w.charAt(0).toUpperCase(), '#ff4a3d', '#fff'); });
    if (v.k === 'face') return url('av:f:' + v.seed + v.kit + (v.fem || '') + (v.older || ''), () => {
      if (!sp) return mono('?', '#333', '#fff');
      const look = sp.randomLook(v.seed, v.fem ? { hair: ['puffs', 'long', 'braids', 'afro'][v.seed % 4] } : v.older ? { hairColor: '#b8b8b8' } : undefined);
      return sp.portrait(look, { primary: v.kit || '#3d3870', secondary: '#ffffff', number: '' });
    });
    if (v.k === 'player') {
      // v37: a retired player keeps his face, in his last team's colours
      const s = SIM(), p0 = s && s.findPlayer ? s.findPlayer(S, v.pid) : null, p = p0 || (s && s.findRetired ? s.findRetired(S, v.pid) : null), t = p0 ? teamOfPlayer(p0.id) : p && v.kt ? teamOf(v.kt) : null;
      if (!p || !sp) return url('av:m:' + (a.name || '?').charAt(0), () => mono((a.name || '?').charAt(0), '#3d3870', '#fff'));
      return url('av:p:' + p.id + (t ? t.id : ''), () => sp.portrait(p.look, kitFor(t, p.number)));
    }
    if (v.k === 'celeb') return url('av:c:' + v.id, () => { const Lv = HR.Love, c = Lv && Lv.avatar ? sprite(() => Lv.avatar(S, v.id)) : null; return c || mono((a && a.name || '?').charAt(0), '#e86aa8', '#fff'); });   // v46 a Findr celebrity: her Findr photo
    if (v.k === 'me') {
      const P = S.player, t = SIM() ? SIM().myTeam(S) : null;
      return url('av:me:' + JSON.stringify(P.look) + (t ? t.id : '') + P.number, () => sp ? sp.portrait(P.look, kitFor(t, P.number)) : mono(P.name.charAt(0), '#ff5a4e', '#fff'));
    }
    return url('av:m:' + (a && a.name ? a.name.charAt(0) : '?'), () => mono(a && a.name ? a.name.charAt(0) : '?', '#3d3870', '#fff'));
  }
  function teamOfPlayer(pid) {
    const T = S.league.teams;
    for (let i = 0; i < T.length; i++) for (let j = 0; j < T[i].roster.length; j++) if (T[i].roster[j].id === pid) return T[i];
    return null;
  }

  // ---- memes: drawn from the game's sprites, captioned like the real internet
  function caption(g, W, H, t1, t2) {
    g.textAlign = 'center'; g.lineJoin = 'round';
    const put = (t, y, base) => {
      if (!t) return; let sz = 30; g.font = `800 ${sz}px "Barlow Condensed", Impact, Arial, sans-serif`;
      while (g.measureText(t).width > W - 16 && sz > 14) { sz -= 2; g.font = `800 ${sz}px "Barlow Condensed", Impact, Arial, sans-serif`; }
      g.textBaseline = base; g.lineWidth = 5; g.strokeStyle = '#000'; g.strokeText(t, W / 2, y); g.fillStyle = '#fff'; g.fillText(t, W / 2, y);
    };
    put(t1, 8, 'top'); put(t2, H - 8, 'bottom');
  }
  function sprite(fn) { try { return fn(); } catch (e) { return null; } }
  function drawSp(g, c, x, y, sc) { if (!c) return; g.drawImage(c, Math.round(x - c.width * sc / 2), Math.round(y - c.height * sc), c.width * sc, c.height * sc); }
  // ---- v32 photos (Shine): "the fans actually attached images, not just talking about it" and "they should be made
  // how everything was made". Pictures people take, drawn as pixel art like the rest of the game: every picture is
  // painted at half size (160x100) in flat colours, then snapped to exactly the colours it used (no blur, no soft
  // edges), objects get the game's black outline and its one shade step underneath, skies and lights are dithered, the
  // game's own sprites go in pixel for pixel, words use the sprites' 3x5 font, and the whole thing is blown up 2x.
  // tweeter.js says what is in the picture (post.img = { m: 'tv' | 'snap' | 'locker' | 'court' | 'arena' | 'shoe' |
  // 'ad' | 'bill', ... }); the scenes below are written in 320x200 coordinates and drawn at half size.
  const OLC = [17, 17, 17], SHD = [27, 20, 36];
  let REC = null;   // the colours the layer being painted used: it is snapped to exactly these
  const pcv = document.createElement('canvas').getContext('2d');
  function rgbOf(c) {
    pcv.fillStyle = '#000'; pcv.fillStyle = c; const s = pcv.fillStyle;
    if (s[0] === '#') return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 1];
    const m = s.match(/[\d.]+/g) || [0, 0, 0, 1]; return [+m[0], +m[1], +m[2], m[3] == null ? 1 : +m[3]];
  }
  const u = c => { if (REC && typeof c === 'string') { const k = rgbOf(c); if (k[3] >= 0.99) REC.push(k.slice(0, 3)); } return c; };
  const fr = (g, c, x, y, w, h) => { g.fillStyle = u(c); g.fillRect(x, y, w, h); };
  const ci = (g, c, x, y, r) => { g.fillStyle = u(c); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const el = (g, c, x, y, rx, ry, a) => { g.fillStyle = u(c); g.beginPath(); g.ellipse(x, y, rx, ry, a || 0, 0, 7); g.fill(); };
  const pg = (g, c, p) => { g.fillStyle = u(c); g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const ln = (g, c, w, p) => { g.strokeStyle = u(c); g.lineWidth = Math.max(2, w); g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const mixc = (a, b, t) => { const A = rgbOf(a), B = rgbOf(b); return 'rgb(' + [0, 1, 2].map(i => Math.round(A[i] + (B[i] - A[i]) * t)).join(',') + ')'; };
  // a gradient, as bands the dither blends: its stops and the colours between them all count as the layer's colours
  function gr(g, x0, y0, x1, y1, a, b) { const G = g.createLinearGradient(x0, y0, x1, y1); G.addColorStop(0, a); G.addColorStop(1, b); [0, 0.25, 0.5, 0.75, 1].forEach(t => u(mixc(a, b, t))); return G; }
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function crisp(cv0, pal, o) {
    const W = cv0.width, H = cv0.height, g = cv0.getContext('2d'), im = g.getImageData(0, 0, W, H), d = im.data, P = [], seen = {};
    pal.forEach(c => { const k = c.join(); if (!seen[k]) { seen[k] = 1; P.push(c); } });
    if (!P.length) return;
    const memo = new Map(), near = (r, gg, b) => {
      const key = (r >> 2) << 12 | (gg >> 2) << 6 | (b >> 2); let v = memo.get(key); if (v) return v;
      let bd = 1e9; for (let i = 0; i < P.length; i++) { const p = P[i], e = (p[0] - r) * (p[0] - r) * 3 + (p[1] - gg) * (p[1] - gg) * 4 + (p[2] - b) * (p[2] - b) * 2; if (e < bd) { bd = e; v = p; } }
      memo.set(key, v); return v;
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4; if (d[i + 3] < 120) { d[i + 3] = 0; continue; }
      const off = o.d ? (BAY[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * o.d : 0, p = near(d[i] + off, d[i + 1] + off, d[i + 2] + off);
      d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = 255;
    }
    const same = (i, j) => d[i] === d[j] && d[i + 1] === d[j + 1] && d[i + 2] === d[j + 2] && d[j + 3] === 255;
    if (o.sh) {   // the one shade step: the bottom row of every patch of colour (2 pixels tall or more)
      const src = new Uint8ClampedArray(d);
      for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4; if (src[i + 3] !== 255) continue;
        const up = i - W * 4, dn = i + W * 4, sUp = src[up] === src[i] && src[up + 1] === src[i + 1] && src[up + 2] === src[i + 2] && src[up + 3] === 255;
        const sDn = y < H - 1 && src[dn] === src[i] && src[dn + 1] === src[i + 1] && src[dn + 2] === src[i + 2] && src[dn + 3] === 255;
        if (sUp && !sDn) for (let k = 0; k < 3; k++) d[i + k] = Math.round(src[i + k] + (SHD[k] - src[i + k]) * 0.3);
      }
    }
    if (o.ol) {   // the black outline round everything in the layer
      const src = new Uint8ClampedArray(d);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4; if (src[i + 3]) continue;
        if ((x > 0 && src[i - 1]) || (x < W - 1 && src[i + 7]) || (y > 0 && src[i + 3 - W * 4]) || (y < H - 1 && src[i + 3 + W * 4])) { d[i] = OLC[0]; d[i + 1] = OLC[1]; d[i + 2] = OLC[2]; d[i + 3] = 255; }
      }
    }
    void same; g.putImageData(im, 0, 0);
  }
  // the sprites' own 3x5 font (sprites.js FONT), drawn on the half-size canvas
  const FONT3 = { '0': '75557', '1': '26227', '2': '71747', '3': '71317', '4': '55711', '5': '74717', '6': '74757', '7': '71122', '8': '75757', '9': '75717',
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755',
    N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
    '-': '00700', '.': '00002', '!': '22202', '+': '02720', '?': '71202', ' ': '00000', ':': '02020', '/': '11244', '#': '57575', "'": '22000', '&': '25363', ',': '00024',
    '"': '55000', '(': '12221', ')': '42224', '%': '51245', '$': '37676' };
  const ptW = (s, sc) => (String(s).length * 4 - 1) * (sc || 1);
  function ptClean(s) { return String(s || '').toUpperCase().replace(/[·•—–]/g, '-').replace(/[^0-9A-Z\-.!+?:\/#'&,"()%$ ]/g, '').replace(/ {2,}/g, ' ').trim(); }
  function ptx(L, s, x, y, c, sc, al, sh) {   // al: 'c' centred, 'r' right; sh: a 1px drop shadow colour
    s = ptClean(s); sc = sc || 1; const w = ptW(s, sc); if (al === 'c') x -= Math.floor(w / 2); else if (al === 'r') x -= w;
    for (let i = 0; i < s.length; i++) { const gl = FONT3[s[i]] || FONT3[' ']; for (let r = 0; r < 5; r++) { const bits = parseInt(gl[r], 8); for (let k = 0; k < 3; k++) if (bits & (4 >> k)) {
      if (sh) { L.fillStyle = sh; L.fillRect(x + (i * 4 + k) * sc + 1, y + r * sc + 1, sc, sc); }
      L.fillStyle = c; L.fillRect(x + (i * 4 + k) * sc, y + r * sc, sc, sc);
    } } }
    return w;
  }
  function ptFit(s, max) { s = ptClean(s); while (s.length > 3 && ptW(s) > max) s = s.slice(0, -1); return s.length < ptClean(arguments[0]).length ? s.replace(/\s*\S{0,2}$/, '') + '..' : s; }
  // paint a picture: steps of vector layers (snapped, maybe outlined/shaded/dithered), sprites and finishing touches
  function pix(steps) {
    const lo = document.createElement('canvas'); lo.width = 160; lo.height = 100; const L = lo.getContext('2d'); L.imageSmoothingEnabled = false;
    steps.forEach(s => {
      if (!s) return;
      if (s.s) { try { s.s(L); } catch (e) { /* a sprite that won't draw */ } return; }
      if (s.p) { try { s.p(L); } catch (e) { /* */ } return; }
      const c = document.createElement('canvas'); c.width = 160; c.height = 100; const g = c.getContext('2d'); g.scale(0.5, 0.5);
      REC = []; try { s.v(g); } catch (e) { /* */ } const pal = REC; REC = null;
      crisp(c, pal, s); L.drawImage(c, 0, 0);
    });
    return lo;
  }
  // a sprite on the half-size canvas: (x, y) is where its feet go, in 320x200 coordinates; k = whole-pixel scale
  function dsp(L, c, x, y, k) { if (!c || !c.width) return; k = Math.max(1, k | 0); L.drawImage(c, Math.round(x / 2 - c.width * k / 2), Math.round(y / 2 - c.height * k), c.width * k, c.height * k); }
  function tile(L, img, x, y, w, h, k) {   // a texture, tiled on the half-size canvas (coordinates in 320x200)
    if (!img || !img.width) return; x = Math.round(x / 2); y = Math.round(y / 2); w = Math.round(w / 2); h = Math.round(h / 2);
    L.save(); L.beginPath(); L.rect(x, y, w, h); L.clip();
    for (let yy = y; yy < y + h; yy += img.height * k) for (let xx = x; xx < x + w; xx += img.width * k) L.drawImage(img, xx, yy, img.width * k, img.height * k);
    L.restore();
  }
  // the phone's own touch: dithered dark corners
  const corners = { p: L => { L.fillStyle = '#111'; for (let y = 0; y < 100; y++) for (let x = 0; x < 160; x++) { const dx = (x - 80) / 80, dy = (y - 50) / 50, r = dx * dx * 0.8 + dy * dy * 0.9; if (r > 1.05 && BAY[(y & 3) * 4 + (x & 3)] / 16 < (r - 1.05) * 2.2) L.fillRect(x, y, 1, 1); } } };
  const wall = (c1, c2, y) => ({ v: g => { fr(g, c1, 0, 0, 320, y || 118); fr(g, c2, 0, y || 118, 320, 200 - (y || 118)); for (let i = 0; i < 9; i++) fr(g, mixc(c2, '#000', 0.14), 0, (y || 118) + 8 + i * 10, 320, 2); } });
  function sneaker(g, x, y, s, c1, c2, c3) {   // side view, toe to the right; (x, y) is the back of the sole
    pg(g, '#f4f1ea', [x, y, x + 96 * s, y, x + 104 * s, y - 6 * s, x + 100 * s, y - 12 * s, x, y - 12 * s]);
    pg(g, c1, [x + 2 * s, y - 12 * s, x + 4 * s, y - 44 * s, x + 26 * s, y - 50 * s, x + 44 * s, y - 40 * s, x + 66 * s, y - 30 * s, x + 92 * s, y - 24 * s, x + 101 * s, y - 13 * s]);
    pg(g, c2, [x + 30 * s, y - 14 * s, x + 50 * s, y - 34 * s, x + 76 * s, y - 26 * s, x + 64 * s, y - 20 * s, x + 46 * s, y - 14 * s]);
    pg(g, c3 || '#ffffff', [x + 4 * s, y - 40 * s, x + 14 * s, y - 46 * s, x + 16 * s, y - 14 * s, x + 4 * s, y - 14 * s]);
    for (let i = 0; i < 4; i++) fr(g, '#ffffff', x + (40 + i * 7) * s, y - (40 - i * 3) * s, Math.max(3, 4 * s), Math.max(2, 2 * s));
  }
  // v52 (Shine): "use the actual shoes". The brands' real shoes from Kick Vault (kicks.js, Shine's Shoe Lab designs and
  // the signature colorways), put in pixel for pixel like the game's sprites. m.kb = the brand's shoe, m.kc = the colorway;
  // posts saved before v52 only know the brand's name, so that picks the brand's own shoe.
  const KB_OF = { 'SWISH': 'swish', 'THE VEST': 'vest', "BOXI'S": 'boxis' };
  function kickOf(m) { const KX = window.HR && window.HR.Kicks; if (!KX) return null; const b = m.kb || KB_OF[String(m.bn || '').toUpperCase()]; return b && KX.BASES[b] ? { b, cfg: m.kc || null } : null; }
  function kickPx(L, base, cfg, x, y, k) {   // (x, y) in 320x200: the middle of the sole; k = whole-pixel scale on the half-size canvas
    const KX = window.HR && window.HR.Kicks; if (!KX) return false;
    const cols = KX.paint(base, cfg), W = KX.W || 40, H = KX.H || 24; if (!cols) return false;
    let x0 = W, x1 = -1, y1 = -1; for (let i = 0; i < cols.length; i++) if (cols[i]) { const xx = i % W, yy = (i / W) | 0; if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy > y1) y1 = yy; }
    if (x1 < 0) return false;
    const ox = Math.round(x / 2 - (x0 + x1 + 1) * k / 2), oy = Math.round(y / 2 - (y1 + 1) * k);
    for (let i = 0; i < cols.length; i++) if (cols[i]) { L.fillStyle = cols[i]; L.fillRect(ox + (i % W) * k, oy + ((i / W) | 0) * k, k, k); }
    return true;
  }
  // ---- the off-day scenes: [background, the thing in the picture (outlined), optional sprite/front]
  const SCN = {
    ramen: () => [wall('#5a3e2c', '#7a5634', 100),
      { v: g => { for (let i = 0; i < 3; i++) ln(g, '#d8d2c8', 3, [130 + i * 30, 94, 124 + i * 30, 74, 134 + i * 30, 56]); } },
      { ol: 1, sh: 1, v: g => { el(g, '#b8462e', 160, 136, 104, 40); el(g, '#d9a35c', 160, 128, 90, 30);
        for (let i = 0; i < 8; i++) ln(g, '#f3d98a', 3, [100 + i * 14, 118, 108 + i * 14, 130, 102 + i * 14, 140]);
        el(g, '#fff6e6', 196, 118, 16, 12); el(g, '#f5b62c', 196, 118, 8, 6); el(g, '#fff6e6', 222, 128, 14, 10); el(g, '#f5b62c', 222, 128, 7, 5);
        fr(g, '#1f3322', 110, 104, 24, 30); for (let i = 0; i < 5; i++) ci(g, '#5fae4a', 140 + i * 6, 112 + (i % 2) * 4, 3); } },
      { ol: 1, v: g => { ln(g, '#c8a06a', 5, [214, 80, 300, 150]); ln(g, '#c8a06a', 5, [228, 74, 308, 140]); } }],
    coffee: () => [wall('#cbb89a', '#5a3d28', 110),
      { ol: 1, sh: 1, v: g => { el(g, '#e9e4da', 160, 158, 72, 18); fr(g, '#f7f3ec', 108, 120, 104, 38); el(g, '#f7f3ec', 160, 158, 52, 10); el(g, '#f7f3ec', 160, 120, 52, 14);
        ln(g, '#f7f3ec', 8, [212, 128, 236, 132, 234, 148, 210, 150]); el(g, '#7a4a28', 160, 120, 44, 10); pg(g, '#f2e6d4', [160, 128, 146, 118, 150, 112, 160, 117, 170, 112, 174, 118]); } },
      { ol: 1, v: g => { for (let i = 0; i < 6; i++) el(g, '#3a2414', 40 + i * 12, 172 + (i % 3) * 6, 4, 3, 0.6); } }],
    chess: () => [wall('#2b2a33', '#4a3324', 90),
      { ol: 1, v: g => { g.save(); g.translate(160, 140); g.scale(1, 0.5); g.rotate(Math.PI / 4); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) fr(g, (x + y) % 2 ? '#6b4428' : '#e8d3a6', -88 + x * 22, -88 + y * 22, 22, 22); g.restore(); } },
      { ol: 1, sh: 1, v: g => { const pc = (x, y, c, k) => { fr(g, c, x - 5, y - 16, 10, 16); ci(g, c, x, y - 18, 6); if (k) { fr(g, c, x - 2, y - 32, 4, 10); fr(g, c, x - 5, y - 28, 10, 3); } el(g, c, x, y, 9, 4); };
        pc(120, 134, '#f4f1ea', 1); pc(196, 120, '#2a2630', 1); pc(150, 152, '#f4f1ea'); pc(178, 146, '#2a2630'); pc(216, 140, '#2a2630'); pc(100, 150, '#f4f1ea'); } }],
    stars: (c) => [{ d: 40, v: g => { g.fillStyle = gr(g, 0, 0, 0, 200, '#070a1f', '#34346a'); g.fillRect(0, 0, 320, 200); } },
      { p: L => { L.fillStyle = '#fff6c8'; for (let i = 0; i < 40; i++) L.fillRect((c.R() * 160) | 0, (c.R() * 70) | 0, 1, 1); } },
      { ol: 1, v: g => { ci(g, '#f6f1d8', 262, 38, 16); } }, { v: g => { ci(g, '#070a1f', 272, 33, 14); } },
      { ol: 1, sh: 1, v: g => { fr(g, '#2a2a46', 0, 150, 320, 6); for (let i = 0; i < 16; i++) fr(g, '#2a2a46', i * 20, 150, 6, 50);
        g.save(); g.translate(128, 112); g.rotate(-0.55); fr(g, '#d8dbe6', -42, -9, 84, 18); fr(g, '#9aa0b8', 36, -11, 10, 22); fr(g, '#555a70', -48, -6, 8, 12); g.restore();
        ln(g, '#9aa0b8', 4, [128, 118, 106, 168]); ln(g, '#9aa0b8', 4, [128, 118, 150, 168]); ln(g, '#9aa0b8', 4, [128, 118, 128, 170]); } }],
    wood: () => [{ v: g => { fr(g, '#b08a5a', 0, 0, 320, 200); for (let y = 10; y < 90; y += 14) for (let x = 10; x < 320; x += 14) fr(g, '#8a6a42', x - 2, y - 2, 4, 4); fr(g, '#6e5236', 0, 180, 320, 20); } },
      { ol: 1, sh: 1, v: g => { fr(g, '#6b6f78', 36, 20, 8, 40); fr(g, '#8a4a2a', 32, 56, 16, 22); ln(g, '#6b6f78', 5, [262, 24, 300, 60]);
        fr(g, '#5c3a22', 40, 104, 240, 18); fr(g, '#3a2414', 56, 122, 12, 62); fr(g, '#3a2414', 252, 122, 12, 62); for (let i = 0; i < 9; i++) fr(g, '#4a2e1c', 50 + i * 26, 110, 14, 2); } },
      { ol: 1, v: g => { for (let i = 0; i < 12; i++) el(g, '#e8c48a', 80 + (i * 37) % 170, 188 + (i % 3) * 3, 6, 2, i); } }],
    shoes: (c) => (window.HR && window.HR.Kicks ? [{ v: g => { fr(g, '#e9e6ef', 0, 0, 320, 200); for (let r = 0; r < 3; r++) fr(g, '#bdb7c9', 0, 62 + r * 66, 320, 6); } },
      { s: L => { const MD = window.HR.Kicks.MODELS, o = (c.R() * MD.length) | 0; for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) { const M = MD[(o + r * 3 + i) % MD.length]; kickPx(L, M.base, M.cfg || null, 56 + i * 104, 62 + r * 66, 1); } } }]
      : null) || [{ v: g => { fr(g, '#e9e6ef', 0, 0, 320, 200); } },
      { ol: 1, sh: 1, v: g => { const cols = [['#ff5a4e', '#ffffff', '#222222'], ['#2f7bff', '#ffd23f', '#ffffff'], ['#222222', '#ff7ac8', '#ffffff'], ['#f4f1ea', '#2ec4b6', '#222222'], ['#6a2bb8', '#ffd23f', '#ff7ac8'], ['#2a6b3a', '#ffffff', '#c3a25a']];
        for (let r = 0; r < 3; r++) { fr(g, '#bdb7c9', 0, 62 + r * 66, 320, 6); for (let i = 0; i < 3; i++) { const k = cols[(r * 3 + i + (c.R() * 6 | 0)) % cols.length]; sneaker(g, 16 + i * 104, 60 + r * 66, 0.76, k[0], k[1], k[2]); } } } }],
    food: () => [wall('#4a3626', '#8a5a34', 96), { v: g => { for (let i = 0; i < 3; i++) ln(g, '#c8beb0', 3, [130 + i * 30, 100, 124 + i * 30, 80, 134 + i * 30, 60]); } },
      { ol: 1, sh: 1, v: g => { el(g, '#e4e0d8', 160, 146, 116, 40); el(g, '#b8321e', 160, 140, 86, 27);
        for (let i = 0; i < 10; i++) { const x = 104 + (i * 29) % 112, y = 132 + (i * 13) % 20; ci(g, '#6a321c', x, y, 9); ci(g, '#8a4a2a', x - 3, y - 3, 4); }
        for (let i = 0; i < 10; i++) fr(g, '#4a9a3a', 106 + i * 10, 124 + (i % 3) * 8, 4, 4); } },
      { ol: 1, v: g => { ln(g, '#c9c9d1', 5, [272, 108, 302, 180]); } }],
    pie: () => [{ v: g => { fr(g, '#d9c9a6', 0, 0, 320, 92); fr(g, '#f4efe4', 0, 92, 320, 108); for (let i = 0; i < 12; i++) fr(g, '#c34a4a', i * 28, 92, 14, 108); for (let i = 0; i < 6; i++) fr(g, '#e8a0a0', 0, 100 + i * 18, 320, 6); } },
      { ol: 1, sh: 1, v: g => { el(g, '#b9b4aa', 160, 150, 98, 34); el(g, '#d98c3c', 160, 144, 90, 30); el(g, '#7a2234', 160, 142, 78, 24); } },
      { ol: 1, v: g => { g.save(); g.beginPath(); g.ellipse(160, 142, 78, 24, 0, 0, 7); g.clip(); for (let i = -4; i <= 4; i++) { ln(g, '#e8a95a', 7, [160 + i * 20, 110, 180 + i * 20, 176]); ln(g, '#e8a95a', 7, [160 + i * 20, 110, 140 + i * 20, 176]); } g.restore(); } }],
    vinyl: () => [wall('#2b2440', '#3a2e24', 70),
      { ol: 1, sh: 1, v: g => { fr(g, '#2a2830', 40, 92, 240, 96); fr(g, '#3a3842', 40, 92, 240, 6); fr(g, '#2f7bff', 210, 26, 72, 72); ci(g, '#ffd23f', 246, 62, 22); fr(g, '#14122b', 228, 58, 36, 10); } },
      { ol: 1, v: g => { ci(g, '#0e0d10', 140, 140, 42); for (let r = 16; r < 42; r += 8) { g.strokeStyle = u('#26242c'); g.lineWidth = 2; g.beginPath(); g.arc(140, 140, r, 0, 7); g.stroke(); } ci(g, '#ffb02e', 140, 140, 12); ci(g, '#0e0d10', 140, 140, 3); } },
      { ol: 1, v: g => { ln(g, '#c9c9d1', 5, [250, 104, 246, 150, 198, 154]); ci(g, '#8a8a94', 250, 104, 8); } }],
    music: () => [{ v: g => { fr(g, '#2a2338', 0, 0, 320, 150); fr(g, '#3a2e48', 0, 150, 320, 50); } },
      { ol: 1, sh: 1, v: g => { g.save(); g.translate(170, 120); g.rotate(-0.5); el(g, '#c8742e', -40, 10, 40, 34); el(g, '#c8742e', 14, 4, 30, 26); ci(g, '#2a1610', -14, 6, 12); fr(g, '#5a3420', 30, -3, 112, 12); fr(g, '#3a2214', 136, -7, 26, 20); fr(g, '#e8e1d2', -60, 2, 198, 2); g.restore(); } },
      { p: L => { [[26, 18], [40, 26], [54, 16], [68, 24]].forEach(([x, y]) => { L.fillStyle = '#c8c0e0'; L.fillRect(x, y, 1, 6); L.fillRect(x - 3, y + 5, 3, 2); L.fillRect(x + 1, y, 2, 1); }); } }],
    book: () => [wall('#3d3a48', '#7a5a3c', 90),
      { ol: 1, sh: 1, v: g => { pg(g, '#f2ede0', [60, 130, 158, 118, 158, 182, 60, 190]); pg(g, '#fbf8ef', [158, 118, 256, 130, 256, 190, 158, 182]); for (let i = 0; i < 7; i++) { fr(g, '#b8b2a2', 72, 136 + i * 7, 74, 2); fr(g, '#b8b2a2', 170, 136 + i * 7, 74, 2); }
        fr(g, '#f4f1ea', 260, 112, 40, 28); el(g, '#7a4a28', 280, 114, 16, 4); } }],
    plants: (c) => [{ v: g => { fr(g, '#e6e0d0', 0, 0, 320, 200); } },
      { ol: 1, sh: 1, v: g => { for (let r = 0; r < 2; r++) { fr(g, '#a8835a', 0, 92 + r * 74, 320, 8); for (let i = 0; i < 5; i++) { const x = 34 + i * 64, y = 92 + r * 74; fr(g, ['#c8643c', '#f4f1ea', '#3a6df0', '#3a3a3a'][(i + r) % 4], x - 14, y - 26, 28, 26); } } } },
      { ol: 1, v: g => { for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) { const x = 34 + i * 64, y = 92 + r * 74; for (let k = 0; k < 6; k++) el(g, k % 2 ? '#3f9a4a' : '#6fce5a', x + (c.R() - 0.5) * 30, y - 36 - c.R() * 24, 9, 5, c.R() * 3); } } }],
    dog: () => [{ v: g => { fr(g, '#7fb6e6', 0, 0, 320, 80); fr(g, '#5a9a4a', 0, 80, 320, 120); fr(g, '#4a8a3c', 0, 80, 320, 4); } },
      { ol: 1, sh: 1, v: g => { const x = 150, y = 170, c = '#c8964a'; el(g, c, x, y - 18, 30, 14); fr(g, c, x - 24, y - 10, 8, 14); fr(g, c, x + 16, y - 10, 8, 14); el(g, c, x + 30, y - 32, 14, 12);
        el(g, '#6a4422', x + 26, y - 40, 5, 9, 0.4); fr(g, '#111111', x + 32, y - 36, 4, 4); fr(g, '#111111', x + 42, y - 32, 4, 4); ln(g, c, 6, [x - 28, y - 22, x - 40, y - 36]); } },
      { ol: 1, v: g => { ln(g, '#d33a3a', 3, [186, 146, 300, 60]); } }],
    cat: () => [wall('#cfc3b0', '#8a6a4a', 120),
      { ol: 1, sh: 1, v: g => { const x = 160, y = 170, c = '#4a4552'; el(g, c, x, y - 16, 26, 14); el(g, c, x + 22, y - 32, 12, 11); pg(g, c, [x + 12, y - 38, x + 15, y - 52, x + 22, y - 41]); pg(g, c, [x + 24, y - 41, x + 30, y - 52, x + 33, y - 37]);
        fr(g, '#9be36b', x + 15, y - 35, 4, 4); fr(g, '#9be36b', x + 25, y - 35, 4, 4); ln(g, c, 6, [x - 24, y - 14, x - 38, y - 30, x - 34, y - 42]); fr(g, '#8fc2ec', 238, 150, 24, 26); el(g, '#8fc2ec', 250, 178, 20, 5); } }],
    lake: () => [{ d: 40, v: g => { g.fillStyle = gr(g, 0, 0, 0, 100, '#f39a5b', '#fbe2a8'); g.fillRect(0, 0, 320, 100); fr(g, '#5a7fa8', 0, 100, 320, 100); for (let i = 0; i < 10; i++) fr(g, '#f2d8a0', 186 + (i % 3) * 12, 106 + i * 8, 36 - i * 2, 2); } },
      { ol: 1, v: g => { ci(g, '#fff1c8', 220, 96, 22); } }, { v: g => { pg(g, '#3e5a4a', [0, 100, 60, 70, 120, 100]); pg(g, '#4a6a54', [80, 100, 170, 60, 260, 100]); } },
      { ol: 1, sh: 1, v: g => { fr(g, '#7a5634', 0, 148, 140, 12); for (let i = 0; i < 5; i++) fr(g, '#4a3220', 10 + i * 28, 160, 8, 40); ln(g, '#2a2a2a', 4, [100, 150, 230, 40]); ln(g, '#f4f1ea', 2, [230, 40, 250, 130]); } }],
    golf: () => [{ v: g => { fr(g, '#8fd0f0', 0, 0, 320, 90); fr(g, '#5fae4a', 0, 90, 320, 110); el(g, '#7cc85a', 200, 140, 110, 34); for (let i = 0; i < 4; i++) el(g, '#f4f8ff', 60 + i * 70, 30 + (i % 2) * 12, 22, 9); } },
      { ol: 1, sh: 1, v: g => { el(g, '#1a1a1a', 216, 140, 8, 3); fr(g, '#eeeeee', 214, 70, 4, 70); pg(g, '#ff4a3d', [218, 70, 248, 78, 218, 88]); ci(g, '#ffffff', 120, 170, 6); } }],
    bowl: () => [{ v: g => { fr(g, '#1c1a2c', 0, 0, 320, 200); pg(g, '#d9a35c', [118, 200, 202, 200, 172, 60, 148, 60]); for (let i = 0; i < 5; i++) fr(g, '#c08a48', 150 + i * 4, 60, 2, 140); } },
      { ol: 1, sh: 1, v: g => { for (let i = 0; i < 4; i++) for (let k = 0; k <= i; k++) { const x = 160 - i * 9 + k * 18, y = 62 + i * 8; el(g, '#f4f1ea', x, y - 8, 5, 10); fr(g, '#d33a3a', x - 4, y - 12, 8, 2); } ci(g, '#2f7bff', 160, 170, 20); } }],
    car: () => [{ v: g => { fr(g, '#4a4a52', 0, 0, 320, 150); fr(g, '#2f2f36', 0, 150, 320, 50); for (let i = 0; i < 5; i++) fr(g, '#5a5a64', i * 70, 20, 50, 4); } },
      { ol: 1, sh: 1, v: g => { pg(g, '#c0302a', [40, 150, 50, 116, 110, 112, 140, 84, 220, 84, 250, 112, 290, 120, 292, 150]); fr(g, '#9fd3f0', 150, 90, 30, 22); fr(g, '#9fd3f0', 186, 90, 30, 22); fr(g, '#f4f1ea', 40, 130, 252, 4); } },
      { ol: 1, v: g => { ci(g, '#1a1a1a', 90, 152, 20); ci(g, '#bbbbbb', 90, 152, 8); ci(g, '#1a1a1a', 246, 152, 20); ci(g, '#bbbbbb', 246, 152, 8); } }],
    plane: () => [{ v: g => { fr(g, '#d9d6de', 0, 0, 320, 200); el(g, '#a8a4b2', 160, 100, 78, 92); } },
      { d: 40, v: g => { g.save(); g.beginPath(); g.ellipse(160, 100, 64, 80, 0, 0, 7); g.clip(); g.fillStyle = gr(g, 0, 20, 0, 180, '#3a7ad8', '#bfe0ff'); g.fillRect(0, 0, 320, 200); g.restore(); } },
      { ol: 1, v: g => { g.save(); g.beginPath(); g.ellipse(160, 100, 64, 80, 0, 0, 7); g.clip(); for (let i = 0; i < 5; i++) el(g, '#ffffff', 100 + i * 30, 146 + (i % 2) * 10, 30, 10); pg(g, '#c9ccd6', [96, 128, 230, 96, 236, 104, 110, 140]); g.restore(); } }],
    city: (c) => [{ d: 40, v: g => { g.fillStyle = gr(g, 0, 0, 0, 200, '#f8b47a', '#f6e6c8'); g.fillRect(0, 0, 320, 200); } }, { ol: 1, v: g => { ci(g, '#fff2cc', 60, 60, 20); } },
      { ol: 1, sh: 1, v: g => { for (let i = 0; i < 11; i++) { const h = 50 + c.R() * 90, x = i * 30; fr(g, i % 2 ? '#5a5a78' : '#6b6b8a', x, 200 - h, 26, h); for (let k = 0; k < h / 14 - 1; k++) fr(g, '#f0d890', x + 6, 200 - h + 8 + k * 14, 4, 4); } } }],
    trail: () => [{ v: g => { fr(g, '#a8d0ec', 0, 0, 320, 200); pg(g, '#7a8aa8', [0, 120, 80, 40, 160, 120]); pg(g, '#8a9ab8', [110, 120, 210, 30, 320, 120]); pg(g, '#f4f1ff', [192, 50, 210, 30, 226, 50]); fr(g, '#4f8a4a', 0, 120, 320, 80); pg(g, '#b89a6a', [140, 200, 200, 200, 168, 120, 160, 120]); } },
      { ol: 1, sh: 1, v: g => { for (let i = 0; i < 6; i++) { const x = 20 + i * 54; pg(g, '#2f6a3a', [x, 152, x + 14, 104, x + 28, 152]); fr(g, '#5a3a22', x + 12, 152, 4, 8); } } }],
    bird: () => [{ v: g => { fr(g, '#bfe0f6', 0, 0, 320, 200); fr(g, '#f4f4f4', 0, 0, 320, 8); fr(g, '#f4f4f4', 0, 0, 8, 200); } },
      { ol: 1, sh: 1, v: g => { ln(g, '#5a3a22', 9, [0, 150, 230, 118]); el(g, '#8a5a32', 170, 96, 18, 26); ci(g, '#8a5a32', 176, 66, 12); pg(g, '#e8b23a', [186, 62, 198, 68, 186, 72]); fr(g, '#111111', 178, 62, 4, 4); el(g, '#c8643c', 166, 118, 10, 6); } }],
    paint: () => [{ v: g => { fr(g, '#e8e2d6', 0, 0, 320, 200); } },
      { ol: 1, sh: 1, v: g => { fr(g, '#8a6a42', 150, 150, 10, 50); fr(g, '#8a6a42', 100, 170, 120, 8); fr(g, '#ffffff', 90, 20, 140, 140); } },
      { v: g => { el(g, '#2f7bff', 130, 70, 30, 24); el(g, '#ff5a4e', 180, 110, 36, 18, 0.5); ln(g, '#ffd23f', 7, [100, 140, 220, 40]); ci(g, '#111111', 190, 60, 8); } }],
    puzzle: () => [wall('#3a3448', '#6b4a32', 40),
      { ol: 1, v: g => { for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) if (!(x === 6 && y === 2)) fr(g, `hsl(${(x * 20 + y * 30 + 180) % 360},45%,${45 + ((x + y) % 3) * 8}%)`, 30 + x * 29, 52 + y * 22, 28, 21); ci(g, '#c86a3a', 264, 178, 9); } }],
    icecream: () => [{ v: g => { fr(g, '#ffd6e6', 0, 0, 320, 200); for (let i = 0; i < 8; i++) fr(g, '#ffc4da', i * 44, 0, 22, 200); } },
      { ol: 1, sh: 1, v: g => { pg(g, '#d9a35c', [138, 110, 182, 110, 160, 192]); for (let i = 0; i < 5; i++) ln(g, '#a8783a', 2, [144 + i * 8, 112, 160, 186]); ci(g, '#fff1d6', 160, 100, 24); ci(g, '#ff8ab0', 160, 72, 22); ci(g, '#7a4a28', 160, 48, 18); ci(g, '#d33a3a', 160, 28, 6); } }],
    watch: () => [{ v: g => { fr(g, '#1c1a26', 0, 0, 320, 200); el(g, '#2e2c3c', 160, 124, 140, 60); } },
      { ol: 1, sh: 1, v: g => { fr(g, '#4a3a24', 136, 20, 48, 160); ci(g, '#c9a24a', 160, 100, 44); ci(g, '#111a2a', 160, 100, 36); ln(g, '#ffffff', 4, [160, 100, 160, 74]); ln(g, '#ffffff', 4, [160, 100, 178, 106]); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; fr(g, '#c9a24a', 158 + Math.cos(a) * 30, 98 + Math.sin(a) * 30, 4, 4); } } }],
    game: () => [{ v: g => { fr(g, '#1a1830', 0, 0, 320, 200); fr(g, '#26223e', 0, 150, 320, 50); } },
      { ol: 1, sh: 1, v: g => { fr(g, '#16161c', 50, 20, 220, 120); fr(g, '#2f7bff', 58, 28, 204, 104); fr(g, '#ffd23f', 72, 110, 176, 10); fr(g, '#2e2e36', 120, 158, 80, 26); ci(g, '#2e2e36', 120, 171, 15); ci(g, '#2e2e36', 200, 171, 15); fr(g, '#ff5a4e', 194, 164, 5, 5); fr(g, '#2ec4b6', 202, 172, 5, 5); } },
      { p: L => ptx(L, 'VICTORY', 80, 28, '#ffffff', 2, 'c', '#14122b') }],
    fit: (c) => [{ v: g => { fr(g, '#4a4c56', 0, 0, 320, 150); fr(g, c.t ? c.t.primary : '#3d3870', 0, 60, 320, 10); for (let i = 0; i < 6; i++) ci(g, '#f2e6c0', 30 + i * 54, 14, 6); } },
      { s: L => tile(L, c.sp && sprite(() => c.sp.texture('concrete')), 0, 150, 320, 50, 1) }, { s: L => dsp(L, c.me('idle', 0), 160, 192, 1) }],
    kids: (c) => [{ v: g => { fr(g, '#2a2444', 0, 0, 320, 140); } }, { s: L => tile(L, c.sp && sprite(() => c.sp.texture('hardwood')), 0, 140, 320, 60, 1) },
      { ol: 1, v: g => { fr(g, '#ffd23f', 40, 16, 240, 30); } }, { p: L => ptx(L, 'COMMUNITY CAMP', 80, 11, '#14122b', 1, 'c') },
      { s: L => { for (let i = 0; i < 5; i++) dsp(L, c.sp ? sprite(() => c.sp.figure('fan', 900 + i)) : null, 40 + i * 60, 198, 1); dsp(L, c.me('celebrate', 0), 160, 198, 1); } }],
    plate: () => [wall('#33303e', '#5a4a3a', 100),
      { ol: 1, sh: 1, v: g => { el(g, '#e8e4da', 160, 150, 110, 40); el(g, '#f4f1ea', 160, 146, 94, 32); el(g, '#e8b23a', 140, 144, 40, 16); el(g, '#8a3a1a', 186, 140, 30, 16); for (let i = 0; i < 7; i++) fr(g, '#4a9a3a', 148 + i * 7, 156, 5, 5); } }],
    gym: (c) => [{ v: g => { fr(g, '#14122b', 0, 0, 320, 140); pg(g, '#3a3460', [140, 0, 180, 0, 260, 140, 60, 140]); } },
      { s: L => tile(L, c.sp && sprite(() => c.sp.texture('hardwood')), 0, 130, 320, 70, 1) },
      { ol: 1, sh: 1, v: g => { fr(g, '#dddddd', 252, 30, 8, 100); fr(g, '#ffffff', 234, 22, 50, 32); fr(g, '#ff6a1a', 224, 54, 32, 4); } },
      { s: L => dsp(L, c.me('shoot', 1), 120, 190, 1) }]
  };
  const TVP = {   // props on the DYNAMITE set: [vector (outlined), text]
    zzz: (X, Y, xs) => [null, L => { ptx(L, 'Z', (xs[0] + 26) / 2, (Y + 28) / 2, '#ffffff', 2); ptx(L, 'Z', (xs[0] + 40) / 2, (Y + 18) / 2, '#ffffff', 1); ptx(L, 'Z', (xs[0] + 48) / 2, (Y + 10) / 2, '#ffffff', 1); }],
    duck: (X, Y, xs, SW) => [g => { const bx = X + SW - 80; fr(g, '#8a6a40', bx - 4, Y + 52, 72, 54); fr(g, '#1f3a2e', bx, Y + 56, 64, 46); g.strokeStyle = u('#f4f1ea'); g.lineWidth = 3; g.beginPath(); g.ellipse(bx + 30, Y + 84, 16, 9, 0, 0, 7); g.moveTo(bx + 50, Y + 70); g.arc(bx + 44, Y + 70, 6, 0, 7); g.moveTo(bx + 50, Y + 70); g.lineTo(bx + 58, Y + 72); g.stroke(); }, null],
    phone: (X, Y, xs) => [g => { fr(g, '#222222', xs[0] + 18, Y + 76, 12, 20); fr(g, '#7fdbff', xs[0] + 20, Y + 78, 8, 14); }, L => { [[xs[0] + 40, Y + 54], [xs[0] + 54, Y + 44]].forEach(([x, y]) => { x = Math.round(x / 2); y = Math.round(y / 2); L.fillStyle = '#ffffff'; L.fillRect(x, y, 1, 6); L.fillRect(x - 3, y + 5, 3, 2); L.fillRect(x + 1, y, 2, 1); }); }],
    sandwich: (X, Y, xs) => [g => { const x = (xs[1] || xs[0]) + 22; el(g, '#f4f1ea', x, Y + 114, 20, 5); pg(g, '#e8c48a', [x - 14, Y + 112, x + 14, Y + 112, x + 4, Y + 98]); fr(g, '#5fae4a', x - 10, Y + 106, 16, 3); }, null],
    pic: (X, Y, xs, SW) => [g => { const bx = X + SW - 92; fr(g, '#ffffff', bx, Y + 20, 84, 64); fr(g, '#3a3552', bx + 5, Y + 25, 74, 44); fr(g, '#2a2a2a', bx + 5, Y + 58, 74, 11); el(g, '#7a6a5a', bx + 42, Y + 52, 10, 14); ci(g, '#7a6a5a', bx + 42, Y + 36, 7); }, L => ptx(L, 'FAN PHOTO', (X + SW - 50) / 2, (Y + 73) / 2, '#14122b', 1, 'c')],
    mom: (X, Y, xs, SW) => [g => { const bx = X + SW - 100; fr(g, '#14122b', bx, Y + 56, 92, 40); fr(g, '#2ec4b6', bx, Y + 56, 92, 14); }, L => { const bx = (X + SW - 54) / 2; ptx(L, 'ON THE LINE', bx, (Y + 60) / 2, '#14122b', 1, 'c'); ptx(L, 'TRIPPS MOM', bx, (Y + 78) / 2, '#ffffff', 1, 'c'); }],
    plate: (X, Y, xs, SW, m) => [g => { const x = xs[0]; fr(g, '#14122b', x - 44, Y + 102, 88, 16); fr(g, '#ffd23f', x - 44, Y + 102, 88, 2); }, L => ptx(L, ptFit(m.plate || '', 40), xs[0] / 2, (Y + 107) / 2, '#ffd23f', 1, 'c')],
    clock: (X, Y, xs, SW) => [g => { const bx = X + SW - 70; fr(g, '#111111', bx, Y + 14, 54, 32); }, L => ptx(L, '24', (X + SW - 43) / 2, (Y + 20) / 2, '#ff4a3d', 2, 'c')],
    popcorn: (X, Y, xs) => [g => { const x = (xs[1] || xs[0]) + 20; pg(g, '#d33a3a', [x - 10, Y + 112, x + 10, Y + 112, x + 13, Y + 92, x - 13, Y + 92]); for (let i = 0; i < 6; i++) ci(g, '#fff6c8', x - 10 + i * 4, Y + 90 - (i % 2) * 3, 4); }, null]
  };
  const PH = {
    tv(m, c) {
      const sp = c.sp, X = 20, Y = 12, SW = 280, SH = 156;
      const hosts = [m.w || 'duke'].concat(m.w2 ? [m.w2] : []), xs = hosts.length > 1 ? [X + SW * 0.33, X + SW * 0.68] : [X + SW / 2];
      const props = (m.prop ? [].concat(m.prop) : []).map(k => TVP[k] ? TVP[k](X, Y, xs, SW, m) : null).filter(Boolean);
      const clip = (g, fn) => { g.save(); g.beginPath(); g.rect(X, Y, SW, SH); g.clip(); fn(); g.restore(); };
      return [
        { v: g => { fr(g, m.wall || '#3b3352', 0, 0, 320, 200); fr(g, '#2a2238', 0, 176, 320, 24); } },
        { ol: 1, v: g => { fr(g, '#1c1a24', 12, 6, 296, 168); } },
        { d: 30, v: g => clip(g, () => { g.fillStyle = gr(g, 0, Y, 0, Y + SH, '#2c2058', '#120e26'); g.fillRect(X, Y, SW, SH); for (let i = 0; i < 5; i++) fr(g, i % 2 ? '#3a2e74' : '#30276a', X + 6 + i * 56, Y + 12, 50, 30); fr(g, '#ff4a3d', X, Y + 48, SW, 4); }) },
        { p: L => ptx(L, 'DYNAMITE', 80, (Y + 20) / 2, '#ff6a5a', 1, 'c', '#14122b') },
        { s: L => { L.save(); L.beginPath(); L.rect(X / 2, Y / 2, SW / 2, SH / 2); L.clip(); hosts.forEach((h, i) => {
          const o = i ? { mood: m.mood2 || 'laugh', g: m.g2 && m.g2 !== 'lead' ? m.g2 : 'rest', side: 'l' } : { mood: m.mood || 'flat', g: m.g || 'rest', cone: !!m.cone, shades: !!m.shades, jersey: m.jersey || null, side: 'r' };
          dsp(L, sp ? sprite(() => sp.analyst(h, o)) : null, xs[i], Y + 152, 1); }); L.restore(); } },
        { ol: 1, sh: 1, v: g => clip(g, () => { fr(g, '#ff4a3d', X, Y + 118, SW, 22); fr(g, '#c8302a', X, Y + 140, SW, 18); fr(g, '#ff8a7e', X, Y + 118, SW, 4); }) },
        { ol: 1, sh: 1, v: g => clip(g, () => props.forEach(p => p[0] && p[0](g))) },
        { p: L => {
          props.forEach(p => p[1] && p[1](L));
          if (m.ch) {   // the chyron: a white bar with a red DYNAMITE tab on its right end, two lines when it needs them
            const x0 = (X + 8) / 2, w = (SW - 16) / 2, words = ptClean(m.ch).split(' '), rows = [''];
            words.forEach(wd => { const r = rows[rows.length - 1], t = r ? r + ' ' + wd : wd; if (ptW(t) <= w - 4 || !r) rows[rows.length - 1] = t; else if (rows.length < (m.prop === 'plate' ? 1 : 2)) rows.push(wd); else rows[rows.length - 1] = ptFit(rows[rows.length - 1] + ' ' + wd, w - 4); });
            const h = rows.length * 7 + 3, y0 = (Y + SH) / 2 - 3 - h;
            L.fillStyle = '#ff4a3d'; L.fillRect(x0 + w - 35, y0 - 7, 35, 7); ptx(L, 'DYNAMITE', x0 + w - 33, y0 - 6, '#ffffff');
            L.fillStyle = '#f4f1ff'; L.fillRect(x0, y0, w, h); rows.forEach((r, i) => ptx(L, r, x0 + 2, y0 + 2 + i * 7, '#14122b'));
          }
          L.fillStyle = '#e02020'; L.fillRect((X + 8) / 2, (Y + 6) / 2, 19, 8); ptx(L, 'LIVE', (X + 10) / 2 + 1, (Y + 6) / 2 + 1, '#ffffff'); ptx(L, 'HTV', (X + SW - 8) / 2, (Y + 8) / 2, '#c8c0e0', 1, 'r');
          L.fillStyle = '#0006'; for (let y = Y / 2; y < (Y + SH) / 2; y += 2) L.fillRect(X / 2, y, SW / 2, 1);   // the screen's lines
        } },
        corners];
    },
    snap(m, c) { return (SCN[m.s] || SCN.city)(c).concat([corners]); },
    locker(m, c) {
      const L0 = c.sp && sprite(() => c.sp.texture('locker', { color: c.t ? c.t.primary : '#3a6df0' }));
      return [{ v: g => { fr(g, c.t ? c.t.primary : '#3a6df0', 0, 0, 320, 150); fr(g, '#5a4632', 0, 150, 320, 50); fr(g, '#6e5640', 0, 150, 320, 6); } },
        { s: L => tile(L, L0, 0, 0, 320, 150, 1) }, { s: L => dsp(L, c.me(m.pose || 'celebrate', m.f || 0), 160, 262, 2) }, corners];
    },
    court(m, c) {
      return [{ s: L => tile(L, c.sp && sprite(() => c.sp.texture('crowd')), 0, 0, 320, 112, 1) },
        { ol: 1, v: g => { fr(g, c.t ? c.t.primary : '#2f7bff', 0, 100, 320, 14); } },
        { s: L => tile(L, c.sp && sprite(() => c.sp.texture('hardwood')), 0, 116, 320, 84, 1) },
        { p: L => { L.fillStyle = '#ffffff'; for (let i = 0; i < 10; i++) L.fillRect((i * 47 + 13) % 160, 6 + (i * 23) % 36, 1, 1); } },
        { s: L => dsp(L, c.me(m.pose || 'dunk', m.f == null ? 1 : m.f), 170, 194, 1) }, corners];
    },
    arena(m, c) {
      const A = teamOf(m.a), B = teamOf(m.b);
      return [{ s: L => tile(L, c.sp && sprite(() => c.sp.texture('crowd')), 0, 0, 320, 110, 1) },
        { s: L => tile(L, c.sp && sprite(() => c.sp.texture('hardwood')), 0, 110, 320, 60, 1) },
        { v: g => { fr(g, '#f4f1ea', 0, 128, 320, 2); fr(g, '#f4f1ea', 158, 110, 2, 60); } },
        { ol: 1, v: g => { fr(g, '#0b0a14', 100, 6, 120, 56); fr(g, '#2a2846', 100, 6, 120, 4); } },
        { p: L => { ptx(L, m.fin ? 'FINAL' : 'Q4', 80, 7, '#ffffff', 1, 'c'); ptx(L, A ? A.abbr : 'HOME', 64, 14, '#ffd23f', 1, 'c'); ptx(L, B ? B.abbr : 'AWAY', 96, 14, '#ffd23f', 1, 'c');
          if (m.sa != null) { ptx(L, String(m.sa), 64, 21, '#ff5a4e', 1, 'c'); ptx(L, String(m.sb), 96, 21, '#ff5a4e', 1, 'c'); } } },
        { ol: 1, v: g => { for (let i = 0; i < 9; i++) ci(g, '#1c1a2a', (i * 41 + 10) % 340 - 10, 198, 24 + (i % 3) * 4); fr(g, '#d8d8e0', 250, 148, 30, 48); fr(g, '#1a1a1a', 254, 152, 22, 38); } }, corners];
    },
    shoe(m) {
      return [{ d: 40, v: g => { g.fillStyle = gr(g, 0, 0, 320, 200, m.c1 || '#2f7bff', '#0b0a14'); g.fillRect(0, 0, 320, 200); } },
        { v: g => { el(g, mixc(m.c1 || '#2f7bff', '#ffffff', 0.25), 160, 168, 112, 14); } },
        kickOf(m) ? { s: L => kickPx(L, kickOf(m).b, kickOf(m).cfg, 160, 174, 3) } : { ol: 1, sh: 1, v: g => sneaker(g, 64, 160, 1.9, m.c1 || '#2f7bff', m.c2 || '#ffffff', m.c3 || '#222222') },
        { p: L => { if (m.n) ptx(L, ptFit(m.n, 150), 80, 6, '#ffffff', ptW(ptClean(m.n), 2) <= 150 ? 2 : 1, 'c', '#14122b'); if (m.bn) ptx(L, m.bn, 154, 90, m.c2 || '#ffffff', 1, 'r', '#14122b'); } }];
    },
    ad(m, c) {
      return [{ v: g => { fr(g, m.c1 || '#14122b', 0, 0, 320, 200); for (let i = 0; i < 8; i++) pg(g, mixc(m.c1 || '#14122b', '#ffffff', 0.08), [i * 60 - 40, 200, i * 60, 200, i * 60 + 100, 0, i * 60 + 60, 0]); } },
        { s: L => dsp(L, c.me('celebrate', 0), 96, 198, 1) },
        kickOf(m) ? { s: L => kickPx(L, kickOf(m).b, kickOf(m).cfg, 236, 192, 2) } : { ol: 1, sh: 1, v: g => sneaker(g, 190, 170, 0.95, m.c2 || '#ffffff', m.c3 || '#222222', m.c1 || '#2f7bff') },
        { p: L => { ptx(L, ptFit(m.bn || '', 70), 118, 22, m.c2 || '#ffffff', ptW(ptClean(m.bn || ''), 2) <= 72 ? 2 : 1, 'c', '#111111'); if (m.tag) ptx(L, ptFit(m.tag, 72), 118, 40, '#ffffff', 1, 'c', '#111111'); } }];
    },
    bill(m, c) {
      return [{ d: 30, v: g => { g.fillStyle = gr(g, 0, 0, 0, 200, '#6fa8e0', '#d9ecf8'); g.fillRect(0, 0, 320, 200); } },
        { ol: 1, sh: 1, v: g => { for (let i = 0; i < 10; i++) { const h = 40 + ((i * 37) % 60); fr(g, '#8a94a8', i * 34, 200 - h, 30, h); } } },
        { ol: 1, v: g => { fr(g, '#3a3a44', 70, 130, 8, 70); fr(g, '#3a3a44', 242, 130, 8, 70); fr(g, '#22222a', 26, 18, 268, 118); fr(g, m.c1 || '#c8302a', 32, 24, 256, 106); } },
        { s: L => dsp(L, c.me('idle', 0), 84, 128, 1) },
        { p: L => { ptx(L, ptFit(m.co || '', 76), 100, 26, m.c2 || '#ffffff', ptW(ptClean(m.co || ''), 2) <= 78 ? 2 : 1, 'c', '#111111'); if (m.tag) ptx(L, ptFit(m.tag, 78), 100, 44, '#ffffff', 1, 'c', '#111111'); } }, corners];
    }
  };
  function memeURL(m) {
    return url('meme:' + JSON.stringify(m), () => cv(320, 200, g => {
      const W = 320, H = 200, sp = SP(), t = teamOf(m.tid), kit = kitFor(t, m.num), t2 = teamOf(m.tid2);
      const R = (() => { let x = 7 + (m.sd | 0); return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; })();
      const floor = (c1, c2) => { g.fillStyle = c1; g.fillRect(0, 0, W, H); g.fillStyle = c2; g.fillRect(0, 140, W, 60); for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.05)'; g.fillRect(i * 28, 140, 14, 60); } };
      const crowd = (y, n) => { for (let i = 0; i < n; i++) { g.fillStyle = ['#2a2650', '#3d3870', '#1f1c3d', '#4a2f5e'][i % 4]; g.beginPath(); g.arc((i * 37 + 11) % W, y + (i % 3) * 7, 9, 0, 7); g.fill(); } };
      const me = () => sp && m.look ? sp.player(m.look, kit, 'shoot', 1) : null;
      if (m.m === 'clank' || m.m === 'brick') {
        floor('#1d1a38', '#b07a42'); crowd(30, 22);
        if (m.m === 'brick') { for (let y = 0; y < 140; y += 14) for (let x = (y / 14) % 2 ? -14 : 0; x < W; x += 28) { g.fillStyle = (x + y) % 3 ? '#9c4a32' : '#b8573a'; g.fillRect(x + 1, y + 1, 26, 12); } }
        g.fillStyle = '#ddd'; g.fillRect(232, 40, 6, 100); g.fillStyle = '#fff'; g.fillRect(214, 34, 50, 32); g.strokeStyle = '#ff5a4e'; g.lineWidth = 2; g.strokeRect(228, 46, 20, 14);
        g.fillStyle = '#ff6a1a'; g.fillRect(206, 66, 34, 3);
        if (m.m === 'brick') { g.fillStyle = '#b8573a'; g.fillRect(180, 52, 22, 12); g.fillStyle = '#7a3322'; g.fillRect(180, 60, 22, 4); }
        else { g.fillStyle = '#e8742a'; g.beginPath(); g.arc(196, 52, 8, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '800 16px "Barlow Condensed", Arial'; g.fillText('CLANK', 168, 40); }
        drawSp(g, me(), 110, 182, 3);
      } else if (m.m === 'him' || m.m === 'money') {
        g.fillStyle = m.m === 'him' ? '#1a1530' : '#0f3a24'; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 16; i++) { g.fillStyle = m.m === 'him' ? (i % 2 ? 'rgba(255,210,63,.18)' : 'rgba(255,255,255,.05)') : 'rgba(255,255,255,.04)'; g.beginPath(); g.moveTo(160, 120); const a = i / 16 * Math.PI * 2, b = (i + 0.5) / 16 * Math.PI * 2; g.lineTo(160 + Math.cos(a) * 400, 120 + Math.sin(a) * 400); g.lineTo(160 + Math.cos(b) * 400, 120 + Math.sin(b) * 400); g.fill(); }
        if (m.m === 'money') for (let i = 0; i < 26; i++) { g.save(); g.translate(R() * W, R() * 150); g.rotate(R() * 3); g.fillStyle = '#7bc96f'; g.fillRect(-9, -5, 18, 10); g.fillStyle = '#3e8a39'; g.fillRect(-3, -3, 6, 6); g.restore(); }
        drawSp(g, sp && m.look ? sp.player(m.look, kit, m.m === 'him' ? 'celebrate' : 'idle', 0) : null, 160, 190, 3);
      } else if (m.m === 'move') {
        floor('#7fb6e6', '#6b6f78'); g.fillStyle = '#5c8fc0'; for (let i = 0; i < 6; i++) g.fillRect(i * 58, 60 + (i % 3) * 14, 44, 80 - (i % 3) * 14);
        g.fillStyle = '#f4f1ff'; g.fillRect(18, 74, 120, 66); g.fillStyle = t2 ? t2.primary : '#ff5a4e'; g.fillRect(18, 74, 120, 14); g.fillStyle = '#222'; g.beginPath(); g.arc(44, 142, 10, 0, 7); g.arc(112, 142, 10, 0, 7); g.fill();
        if (t2 && sp) { const L = sprite(() => sp.logo(t2)); if (L) g.drawImage(L, 60, 92, 36, 36); }
        for (let i = 0; i < 3; i++) { g.fillStyle = '#c9965a'; g.fillRect(170 + i * 22, 150 - i * 6, 20, 16); g.fillStyle = '#a87a44'; g.fillRect(170 + i * 22, 156 - i * 6, 20, 2); }
        drawSp(g, sp && m.look ? sp.player(m.look, kitFor(t2, m.num), 'idle', 0) : null, 250, 186, 3);
      } else if (m.m === 'board') {
        g.fillStyle = '#0c0b1c'; g.fillRect(0, 0, W, H); crowd(150, 30);
        g.fillStyle = '#111'; g.fillRect(70, 20, 180, 80); g.strokeStyle = '#444'; g.lineWidth = 3; g.strokeRect(70, 20, 180, 80);
        const A = teamOf(m.a), B = teamOf(m.b);
        g.font = '800 18px "Barlow Condensed", Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillStyle = '#ffd23f'; g.fillText(A ? A.abbr : 'HOME', 84, 46); g.fillText(B ? B.abbr : 'AWAY', 84, 76);
        g.textAlign = 'right'; g.fillStyle = '#ff5a4e'; g.font = '800 26px "Barlow Condensed", Arial'; g.fillText(String(m.sa), 236, 46); g.fillText(String(m.sb), 236, 76);
        for (let i = 0; i < 5; i++) drawSp(g, sp ? sprite(() => sp.figure('fan', 300 + i)) : null, 40 + i * 62, 200, 2);
      } else if (m.m === 'cry') {
        floor('#26224a', '#3a3366'); crowd(40, 20);
        drawSp(g, sp ? sprite(() => sp.figure('fan', 77)) : null, 160, 196, 3);
        g.fillStyle = '#7fdbff'; for (let i = 0; i < 6; i++) { g.fillRect(146 + (i % 2) * 24, 70 + i * 9, 4, 7); }
        if (t) { g.fillStyle = t.primary; g.fillRect(0, 0, 8, H); g.fillRect(W - 8, 0, 8, H); }
      } else if (m.m === 'gm') {
        g.fillStyle = '#3a2f26'; g.fillRect(0, 0, W, H); g.fillStyle = '#6e5440'; g.fillRect(0, 130, W, 70);
        g.fillStyle = '#f4f1ff'; for (let i = 0; i < 6; i++) { g.save(); g.translate(60 + i * 42, 150 + (i % 2) * 8); g.rotate((i - 3) * 0.12); g.fillRect(-12, -8, 24, 16); g.restore(); }
        drawSp(g, sp ? sprite(() => sp.figure('agent', m.look || 404)) : null, 160, 170, 3);
        if (t && sp) { const L = sprite(() => sp.logo(t)); if (L) g.drawImage(L, 262, 20, 40, 40); }
      } else if (m.m === 'host' || m.m === 'cone') {
        g.fillStyle = '#1a1530'; g.fillRect(0, 0, W, H); g.fillStyle = '#ff4a3d'; g.fillRect(0, 150, W, 50);
        const c = sp ? sprite(() => sp.analyst(m.w, { mood: m.mood || (m.m === 'cone' ? 'mad' : 'flat'), cone: m.m === 'cone' })) : null;
        drawSp(g, c, 160, 196, 2);
      } else if (m.m === 'ext') {   // v46 a photo of you and her (HR.Love)
        const c = HR.Love && HR.Love.photo ? sprite(() => HR.Love.photo(S, m)) : null;
        if (c) { g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, W, H); } else { g.fillStyle = '#26224a'; g.fillRect(0, 0, W, H); }
      } else if (PH[m.m]) {   // v32 a photo, painted as pixel art (above)
        const c = { sp, t, kit, R, me: (pose, f) => sp && m.look ? sprite(() => sp.player(m.look, kit, pose, f)) : null };
        g.imageSmoothingEnabled = false; g.drawImage(pix(PH[m.m](m, c)), 0, 0, W, H);
      } else {
        g.fillStyle = '#26224a'; g.fillRect(0, 0, W, H);
      }
      caption(g, W, H, m.t1, m.t2);
    }));
  }

  // ------------------------------------------------------------------ text
  function rich(t) {
    return esc(t).replace(/(^|[\s(])@([A-Za-z0-9_]{2,30})/g, '$1<b class="tw-at" data-tw="at" data-h="$2">@$2</b>')
      .replace(/(^|[\s(])#([A-Za-z_][A-Za-z0-9_]{1,39})/g, '$1<b class="tw-tag" data-tw="tag" data-t="#$2">#$2</b>').replace(/\n/g, '<br>');
  }
  const badge = a => a && a.ver ? `<i class="tw-ver ${a.ver}" title="${a.ver === 'gold' ? 'Official' : 'Verified'}"></i>` : '';
  function acct(id, hint) { try { return TW().acct(S, id, hint) || { id, name: (hint && hint.n) || 'Unknown', handle: (hint && hint.h) || 'unknown', av: {} }; } catch (e) { return { id, name: '?', handle: '?', av: {} }; } }
  const num = n => TW().bigNum(n || 0);
  const ago = at => TW().ago(at, TW().mem(S).now);

  // ------------------------------------------------------------------ cards attached to posts
  function scoreCard(c) {
    const A = teamOf(c.a), B = teamOf(c.b); if (!A || !B) return '';
    const row = (t, s, w) => `<div class="tw-sr ${w ? 'w' : ''}"><img src="${avatar({ av: { k: 'logo', tid: t.id } })}" alt=""><span>${esc(t.city)} <b>${esc(t.name)}</b></span><em>${s}</em></div>`;
    return `<div class="tw-card tw-score"><small>${c.po ? 'PLAYOFFS · ' : ''}FINAL</small>${row(A, c.sa, c.sa > c.sb)}${row(B, c.sb, c.sb > c.sa)}</div>`;
  }
  function tradeCard(c) {
    const A = teamOf(c.a), B = teamOf(c.b); if (!A || !B) return '';
    const side = (t, got) => `<div class="tw-ts" style="--tc:${t.primary}"><div class="tw-tsh"><img src="${avatar({ av: { k: 'logo', tid: t.id } })}" alt=""><b>${esc(t.name)}</b> <small>GET</small></div>${(got || []).map(x => `<p>${esc(x)}</p>`).join('')}</div>`;
    return `<div class="tw-card tw-trade"><small>OFFICIAL TRADE</small><div class="tw-tsx">${side(A, c.ag)}${side(B, c.bg)}</div></div>`;
  }
  function ctCard(c) {
    const t = c.tid ? teamOf(c.tid) : null, M = TW().money;
    // v31: shoe deals, local endorsements and signature shoes use the same card in the brand's color
    const kick = { rookie: 'ROOKIE CONTRACT', shoe: '👟 SHOE DEAL', local: 'ENDORSEMENT', sig: '👟 SIGNATURE SHOE' }[c.k] || 'CONTRACT';
    const nums = c.amt != null && c.yrs ? `<div class="tw-ctn"><span><em>${c.yrs}</em> YRS</span><span><em>${M(c.amt)}</em> / YR</span><span><em>${M(c.amt * c.yrs)}</em> TOTAL</span></div>` : '';
    const foot = c.sub ? `<p>${esc(c.sub)}</p>` : t ? `<p>${esc(t.city)} ${esc(t.name)}</p>` : '';
    return `<div class="tw-card tw-ct" style="--tc:${c.c1 || (t ? t.primary : '#2f7bff')}"><small>${kick}</small><b>${esc(c.n)}</b>${nums}${foot}</div>`;
  }
  function lnCard(c) {
    const t = teamOf(c.tid), cells = [['PTS', c.pts], ['REB', c.reb], ['AST', c.ast], ['FG', c.fgm + '/' + c.fga]].concat(c.tpa ? [['3PT', c.tpm + '/' + c.tpa]] : []).concat(c.stl + c.blk >= 4 ? [['STL', c.stl], ['BLK', c.blk]] : []);
    return `<div class="tw-card tw-ln" style="--tc:${t ? t.primary : '#2f7bff'}"><small>STAT LINE · ${esc(c.n)}</small><div class="tw-lnr">${cells.map(x => `<span><em>${x[1]}</em>${x[0]}</span>`).join('')}</div></div>`;
  }
  function drCard(c) {
    const t = teamOf(c.tid);
    return `<div class="tw-card tw-dr" style="--tc:${t ? t.primary : '#2f7bff'}"><small>${c.y ? c.y + ' ' : ''}DRAFT</small><div class="tw-drr"><em>#${c.pick}</em><div><b>${esc(c.n)}</b><p>${esc(c.pos || '')} · ${t ? esc(t.city + ' ' + t.name) : ''}</p></div>${t ? `<img src="${avatar({ av: { k: 'logo', tid: t.id } })}" alt="">` : ''}</div></div>`;
  }
  function awCard(c) {
    const t = teamOf(c.tid);
    return `<div class="tw-card tw-aw"><small>🏆 ${esc(c.a)}</small><b>${esc(c.n)}</b>${t ? `<p>${esc(t.city + ' ' + t.name)}</p>` : ''}</div>`;
  }
  function quoteHTML(id) {
    const q = TW().get(S, id); if (!q) return '<div class="tw-quote gone">This post is no longer available.</div>';
    const a = acct(q.a, q.hint);
    return `<div class="tw-quote" data-tw="open" data-id="${q.id}"><div class="tw-qh"><img src="${avatar(a)}" alt=""><b>${esc(a.name)}</b>${badge(a)}<span>@${esc(a.handle)} · ${ago(q.at)}</span></div><p>${rich(q.t)}</p>${q.img ? `<img class="tw-qimg" src="${memeURL(q.img)}" alt="">` : ''}</div>`;
  }

  // ------------------------------------------------------------------ a post
  function sourceLine(p, a) {
    if (p.c !== 'rum') return '';
    const st = RS[p.rs || 'o'] || RS.o, kind = p.k === 'spec' ? 'SPECULATION' : a.tier === 'insider' ? 'REPORT · SOURCED' : a.tier === 'rumor' ? 'UNVERIFIED ACCOUNT' : 'SPECULATION';
    return `<div class="tw-rum"><span class="tw-rs ${st[1]}">${st[0]}</span><span class="tw-src ${a.tier === 'insider' ? 'ins' : 'unv'}">${kind}</span></div>`;
  }
  // v32 the Follow button next to a name (tap again to unfollow)
  function folBtn(aid) {
    if (!aid || aid === 'me') return '';
    const on = TW().follows && TW().follows(S, aid);
    return `<button class="tw-fb ${on ? 'on' : ''}" data-tw="fol" data-a="${esc(aid)}">${on ? 'Following' : 'Follow'}</button>`;
  }
  // The commercials. A post carries only the short key (p.video); the feed loads a still, and a tap opens the portrait
  // film without losing feed position. `crop` frames the tall still inside the feed tile.
  const FILMS = {
    swish: { brand: 'Swish', title: 'We Do It Different', len: '0:39', secs: 39, src: 'video/swish-we-do-it-different.mp4', poster: 'video/swish-poster.jpg', cast: 'Kingston Blaze and Atlas Brandvold' },
    vest: { brand: 'The Vest', title: 'Eyes Up Here', len: '0:23', secs: 23, src: 'video/vest-eyes-up-here.mp4', poster: 'video/vest-poster.jpg', cast: 'Dashiell Quintero', crop: 'aspect-ratio:1/1;--fp:50% 18%' },
    boxis: { brand: 'Boxi\'s', title: 'Do Your Thing', len: '0:45', secs: 45, src: 'video/bloxi-do-your-thing.mp4', poster: 'video/bloxi-poster.jpg', cast: 'Orion Castellanos, Bogdan Tangitau and Hakim Ozuna', crop: 'aspect-ratio:1/1;--fp:50% 74%' }
  };
  function filmHTML(key) {
    const f = FILMS[key]; if (!f) return '';
    return `<button class="tw-film" data-tw="film" data-f="${key}"${f.crop ? ` style="${f.crop}"` : ''} aria-label="Play ${esc(f.brand)} commercial, ${f.secs} seconds"><img src="${f.poster}" alt=""><span>${f.len}</span></button>`;
  }
  function playFilm(key) {
    const f = FILMS[key];
    if (!f || root.querySelector('.tw-player')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'tw-player';
    dialog.setAttribute('aria-label', `${f.brand} · ${f.title}`);
    dialog.innerHTML = `<button class="tw-x" aria-label="Close video" autofocus>✕</button>
      <video controls playsinline poster="${f.poster}" src="${f.src}" aria-label="${esc(f.title)} with ${esc(f.cast)}"></video>`;
    root.appendChild(dialog);
    const video = dialog.querySelector('video'), music = HR.Music;
    video.muted = !!opts.muted;
    const track = music && music.now();
    if (track) music.want(null);
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclose = () => {
      video.pause();
      dialog.remove();
      if (track) music.want(track);
    };
    video.onerror = () => { dialog.close(); if (root) note('Video unavailable. Reconnect and try again.'); };
    dialog.showModal();
    video.play().catch(() => {}); // native controls remain available if autoplay is blocked
  }
  function postHTML(p, big) {
    const a = acct(p.a, p.hint), lk = TW().mem(S).my.lk[p.id], isNew = p.id > seen0 && !big;
    const cat = p.c === 'ana' && a.tier === 'fan' ? ['FAN TAKE', '#c77dff'] : p.c === 'ana' && (a.tier === 'player' || a.tier === 'me') ? ['PLAYER', '#5ee08a'] : CAT[p.c] || CAT.ana;
    const tier = a.tier === 'official' || a.tier === 'team' ? 'off' : a.tier;
    return `<article class="tw-post t-${tier} ${p.bk ? 'bk' : ''} ${big ? 'big' : ''} ${p.mine || p.a === 'me' ? 'mine' : ''}" data-tw="${big ? '' : 'open'}" data-id="${p.id}">
      ${p.bk ? '<div class="tw-bkbar">BREAKING</div>' : ''}
      ${isNew ? '<i class="tw-new"></i>' : ''}
      <img class="tw-av" src="${avatar(a)}" alt="" data-tw="prof" data-a="${esc(p.a)}">
      <div class="tw-main">
        <div class="tw-head"><b class="tw-nm" data-tw="prof" data-a="${esc(p.a)}">${esc(a.name)}</b>${badge(a)}<span class="tw-h">@${esc(a.handle)}${big ? '' : ' · ' + ago(p.at)}</span>${folBtn(p.a)}</div>
        ${a.title || tier === 'off' ? `<div class="tw-ttl">${tier === 'off' ? (a.tier === 'team' ? 'OFFICIAL TEAM ACCOUNT' : 'OFFICIAL') : esc(a.title)}<span class="tw-cat" style="--cc:${cat[1]}">${cat[0]}</span></div>` : `<div class="tw-ttl"><span class="tw-cat" style="--cc:${cat[1]}">${cat[0]}</span></div>`}
        ${sourceLine(p, a)}
        <div class="tw-txt">${rich(p.t)}</div>
        ${p.sc ? scoreCard(p.sc) : ''}${p.tr ? tradeCard(p.tr) : ''}${p.ct ? ctCard(p.ct) : ''}${p.ln ? lnCard(p.ln) : ''}${p.dr ? drCard(p.dr) : ''}${p.aw ? awCard(p.aw) : ''}
        ${p.img ? `<img class="tw-img" src="${memeURL(p.img)}" alt="meme">` : ''}
        ${p.video ? filmHTML(p.video) : ''}
        ${p.q ? quoteHTML(p.q) : ''}
        ${big ? `<div class="tw-stamp">${esc(TW().stamp(p.at))}</div>` : ''}
        <div class="tw-act">
          <button data-tw="${big ? (S.commish ? '' : 'reply') : 'open'}" ${big && S.commish ? 'disabled' : ''} data-id="${p.id}"><i class="ic-rp"></i>${num(p.rp)}</button>
          <span><i class="ic-rt"></i>${num(p.rt)}</span>
          <button class="tw-like ${lk ? 'on' : ''}" data-tw="like" data-id="${p.id}"><i class="ic-lk"></i><span>${num(p.l)}</span></button>
          ${big ? '' : (p.rep && p.rep.length ? `<em class="tw-more">${p.rep.length} in thread</em>` : '')}
        </div>
      </div>
    </article>`;
  }
  function replyHTML(r) {
    const a = r.a === 'me' ? acct('me') : acct(r.a, r.hint);
    return `<div class="tw-rep ${r.a === 'me' ? 'mine' : ''}"><img class="tw-av sm" src="${avatar(a)}" alt="" data-tw="prof" data-a="${esc(r.a)}"><div class="tw-main"><div class="tw-head"><b class="tw-nm" data-tw="prof" data-a="${esc(r.a)}">${esc(a.name)}</b>${badge(a)}<span class="tw-h">@${esc(a.handle)} · ${ago(r.at)}</span></div><div class="tw-txt">${rich(r.t)}</div><div class="tw-act sm"><span><i class="ic-lk"></i>${num(r.l || 0)}</span></div></div></div>`;
  }

  // ------------------------------------------------------------------ screens
  function frame(inner, title, back) {
    const P = S.player;
    return `<div class="tw-hd">
        ${back ? '<button class="tw-x" data-tw="back" aria-label="Back">‹</button>' : '<button class="tw-x" data-tw="close" aria-label="Close">✕</button>'}
        <div class="tw-brand">${title ? `<b class="tw-vt">${esc(title)}</b>` : '<i class="tw-logo"></i><b>Tweeter</b>'}</div>
        ${S.commish ? '<span class="tw-me"></span>' : `<button class="tw-me" data-tw="compose" aria-label="Post"><img src="${avatar(acct('me'))}" alt=""><i>+</i></button>`}
      </div>${inner}`;
  }
  // v32 the top of the Following tab: who you follow, and people to follow when it's empty
  function folRow(a, sub) {
    return `<div class="tw-frow"><img class="tw-av sm" src="${avatar(a)}" alt="" data-tw="prof" data-a="${esc(a.id)}"><span class="tw-rw" data-tw="prof" data-a="${esc(a.id)}"><span class="tw-rn"><b>${esc(a.name)}</b>${badge(a)}</span><span class="tw-rsub">${sub ? esc(sub) : '@' + esc(a.handle)}</span></span>${folBtn(a.id)}</div>`;
  }
  function folTop(n) {
    const fl = TW().followList ? TW().followList(S) : [];
    if (fl.length && n) return `<div class="tw-folbar">Following ${fl.length} ${fl.length === 1 ? 'account' : 'accounts'}</div>`;
    const sg = TW().suggest(S), seen = {}, rows = [];
    const add = (a, sub) => { if (a && !seen[a.id] && a.id !== 'me') { seen[a.id] = 1; rows.push(folRow(a, sub)); } };
    add(sg.team, 'Your team'); (sg.mates || []).forEach(a => add(a, 'Teammate'));
    (S.commish ? ['league', 'swish'] : ['dyn', 'deac', 'tripp', 'htv', 'memes']).forEach(id => { try { add(TW().acct(S, id)); } catch (e) { /* not on this app */ } });
    return `<div class="tw-empty sm">${fl.length ? 'The accounts you follow haven\'t posted yet.' : 'You\'re not following anyone yet. Tap Follow next to a name and their posts show up here.'}</div><div class="tw-sh2">Who to follow</div>${rows.join('')}`;
  }
  function renderFeed() {
    const tab = view.tab || 'home', list = TW().feed(S, tab, shown), w = TW().mem(S);
    const available = S.commish ? TABS.slice(0, 3) : TABS;
    const tabs = `<nav class="tw-tabs">${available.map(([id, lab]) => `<button class="${id === tab ? 'on' : ''}" data-tw="tab" data-t="${id}">${lab}</button>`).join('')}</nav>`;
    let top = '';
    if (tab === 'home') {
      const tr = TW().trending(S, 3);
      if (tr.length) top += `<div class="tw-trend"><small>Trending in the Hardwood League</small>${tr.map((x, i) => `<button data-tw="tag" data-t="${esc(x.tag)}"><span>${i + 1}</span><b>${esc(x.tag)}</b><em>${x.posts} posts</em></button>`).join('')}</div>`;
    }
    if (tab === 'home' && !S.commish) {
      const pr = TW().prompts(S);
      top += `<button class="tw-whats" data-tw="compose"><img src="${avatar(acct('me'))}" alt=""><span>${pr.length ? 'What\'s on your mind, ' + esc(S.player.name.split(' ')[0]) + '?' : 'Nothing to post right now'}</span>${pr.length ? `<em>${pr.length}</em>` : ''}</button>`;
    }
    if (tab === 'fol') top += folTop(list.length);
    const n0 = list.filter(p => p.id > seen0).length;
    const body = list.length ? list.map(p => postHTML(p)).join('') : tab === 'fol' ? '' : `<div class="tw-empty">Nothing here yet. Play a game and the league will have something to say.</div>`;
    const more = list.length >= shown ? '<button class="tw-load" data-tw="more">Show more</button>' : (list.length ? '<div class="tw-end">You\'re all caught up</div>' : '');
    const sbar = '<button class="tw-sbar fake" data-tw="search"><i class="tw-mag"></i><span>Search Tweeter</span></button>';
    root.innerHTML = frame(tabs + `<div class="tw-scroll" id="tw-sc">${sbar}${n0 && tab === 'home' ? `<div class="tw-newline"><i></i>${n0 >= shown ? shown + '+' : n0} new since you last looked</div>` : ''}${top}${body}${more}</div>`);
    const sc = root.querySelector('#tw-sc'); if (sc && view.y) sc.scrollTop = view.y;
    if (sc) sc.addEventListener('scroll', () => { view.y = sc.scrollTop; if (sc.scrollTop + sc.clientHeight > sc.scrollHeight - 300 && list.length >= shown && !view.loading) { view.loading = 1; setTimeout(() => { shown += 25; view.loading = 0; render(); }, 30); } }, { passive: true });
    void w;
  }
  function renderPost() {
    const p = TW().get(S, view.id); if (!p) { goBack(); return; }
    const reps = (p.rep || []).map(replyHTML).join('');
    root.innerHTML = frame(`<div class="tw-scroll">${postHTML(p, true)}${S.commish ? '' : `<button class="tw-replybar" data-tw="reply" data-id="${p.id}"><img src="${avatar(acct('me'))}" alt=""><span>Post your reply</span></button>`}<div class="tw-reps">${reps || '<div class="tw-empty sm">No replies yet.</div>'}</div></div>`, 'Post', true);
  }
  function renderProfile() {
    const pf = TW().profile(S, view.a); if (!pf) { goBack(); return; }
    if (!view.sub) view.sub = !pf.posts.length && pf.ment.length ? 'ment' : 'posts';
    const a = pf.a, list = view.sub === 'ment' ? pf.ment : pf.posts;
    root.innerHTML = frame(`<div class="tw-scroll"><div class="tw-prof" style="--pc:${a.color || '#2f7bff'}">
        <div class="tw-ban"></div><img class="tw-pav" src="${avatar(a)}" alt="">
        <b class="tw-pnm">${esc(a.name)}${badge(a)}</b><span class="tw-h">@${esc(a.handle)}</span>${a.id !== 'me' ? `<div class="tw-pfb">${folBtn(a.id)}</div>` : ''}
        ${a.title ? `<div class="tw-ttl">${esc(a.title)}</div>` : ''}
        <p class="tw-bio">${rich(a.bio || '')}</p>
        <div class="tw-fol"><b>${num(a.fol)}</b> Followers${a.id === 'me' ? ` <span class="tw-hcnt"><i class="tw-hate"></i><b>${num(a.haters || 0)}</b> Haters</span>` : ''}</div>
        ${pf.stats.length ? `<div class="tw-stats">${pf.stats.map(s => `<div><small>${esc(s[0])}</small><b>${esc(s[1])}</b></div>`).join('')}</div>` : ''}
      </div>
      <nav class="tw-tabs sub"><button class="${view.sub !== 'ment' ? 'on' : ''}" data-tw="psub" data-t="posts">Posts</button><button class="${view.sub === 'ment' ? 'on' : ''}" data-tw="psub" data-t="ment">Mentions</button></nav>
      ${list.length ? list.slice(0, 40).map(p => postHTML(p)).join('') : '<div class="tw-empty">Nothing yet.</div>'}</div>`, a.name, true);
  }
  function renderTag() {
    const list = TW().byTag(S, view.tag, 40);
    root.innerHTML = frame(`<div class="tw-scroll">${list.length ? list.map(p => postHTML(p)).join('') : '<div class="tw-empty">No posts.</div>'}</div>`, view.tag, true);
  }
  // ------------------------------------------------------------------ search
  // Tap the bar: your team and its three best players come up first, then two pages (every team, the league's top 25).
  // Type anything and it searches every account on the app.
  let dir = null;
  const folTxt = a => num(a.fol) + (a.fol === 1 ? ' follower' : ' followers');
  function rowHTML(a, o) {
    o = o || {};
    const sq = a.tier === 'team' || a.tier === 'official' || a.tier === 'meme';
    return `<button class="tw-row" data-tw="prof" data-a="${esc(a.id)}">${o.rank != null ? `<span class="tw-rk">${o.rank}</span>` : ''}<img class="tw-av ${sq ? 'sq' : ''}" src="${avatar(a)}" alt="">
      <span class="tw-rw"><span class="tw-rn"><b>${esc(a.name)}</b>${badge(a)}${o.box ? `<em class="tw-box ${o.boxc || ''}">${esc(o.box)}</em>` : ''}</span><span class="tw-rsub">${o.sub != null ? o.sub : '@' + esc(a.handle) + ' · ' + folTxt(a)}</span></span>${o.ovr != null ? `<span class="tw-ovrc"><b>${o.ovr}</b><small>OVR</small></span>` : ''}</button>`;
  }
  function glassRow(k, label, sub) {
    return `<button class="tw-row" data-tw="dir" data-k="${k}"><i class="tw-glass"><i class="tw-mag"></i></i><span class="tw-rw"><span class="tw-rn"><b>${esc(label)}</b></span><span class="tw-rsub">${esc(sub)}</span></span><i class="tw-chev">›</i></button>`;
  }
  function searchBody(q) {
    if (!String(q || '').trim()) {
      const sg = TW().suggest(S), n = S.league.teams.length;
      return `<div class="tw-sh2">Suggested</div>${S.commish ? rowHTML(acct('league')) + rowHTML(acct('swish')) : ''}${sg.team ? rowHTML(sg.team, { box: 'YOUR TEAM', boxc: 'team' }) : ''}${sg.mates.map(a => rowHTML(a, { box: 'TEAMMATE' })).join('')}
        ${glassRow('teams', 'Teams', 'All ' + n + ' team accounts')}${glassRow('top', 'Top 25 players', 'The players who win the most')}`;
    }
    if (!dir) dir = TW().directory(S);
    const T = !S.commish && S.league.teams.find(t => t.id === S.player.teamId), res = TW().search(S, q, 40, dir);
    if (!res.length) return `<div class="tw-empty">No accounts match "${esc(q)}".</div>`;
    return res.map(a => rowHTML(a, a.id === 'me' ? { box: 'YOU', boxc: 'me' } : T && a.tid === T.id && a.tier === 'team' ? { box: 'YOUR TEAM', boxc: 'team' } : T && a.tid === T.id && a.tier === 'player' && !a.gone ? { box: 'TEAMMATE' } : null)).join('');
  }
  function renderSearch() {
    const q = view.q || '';
    root.innerHTML = `<div class="tw-hd tw-shd"><button class="tw-x" data-tw="back" aria-label="Back">‹</button>
        <label class="tw-sbar"><i class="tw-mag"></i><input type="search" class="tw-sin" placeholder="Search Tweeter" value="${esc(q)}" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Search Tweeter"><button class="tw-clr ${q ? 'on' : ''}" data-tw="sclr" aria-label="Clear">✕</button></label>
      </div><div class="tw-scroll" id="tw-sr">${searchBody(q)}</div>`;
    const inp = root.querySelector('.tw-sin'), sr = root.querySelector('#tw-sr'), clr = root.querySelector('.tw-clr');
    let tm = 0;
    inp.addEventListener('input', () => { view.q = inp.value; clr.classList.toggle('on', !!inp.value); clearTimeout(tm); tm = setTimeout(() => { if (root && root.contains(sr)) { sr.innerHTML = searchBody(view.q); sr.scrollTop = 0; } }, 60); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); else if (e.key === 'Escape') { e.preventDefault(); if (inp.value) { inp.value = ''; inp.dispatchEvent(new Event('input')); } else goBack(); } });
    sr.addEventListener('scroll', () => { view.y = sr.scrollTop; if (document.activeElement === inp) inp.blur(); }, { passive: true });
    if (view.y) sr.scrollTop = view.y;
    if (view.f) { view.f = 0; setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }, 30); }
  }
  function renderDir() {
    let body = '', title = '';
    if (view.k === 'teams') {
      title = 'Teams';
      body = TW().teamsList(S).map(a => rowHTML(a, { box: a.mine ? 'YOUR TEAM' : '', boxc: 'team', sub: '@' + esc(a.handle) + ' · ' + esc(a.rec) + ' · ' + folTxt(a) })).join('');
    } else {
      title = 'Top 25 players';
      body = `<p class="tw-dnote">Ranked by how much they help a team win, updated every game.</p>` + TW().top25(S).map(a => rowHTML(a, { rank: a.rank, box: a.me ? 'YOU' : a.mate ? 'TEAMMATE' : '', boxc: a.me ? 'me' : '', ovr: a.ovr, sub: '@' + esc(a.handle) + ' · ' + esc(a.abbr) + (a.pos ? ' ' + esc(a.pos) : '') })).join('');
    }
    root.innerHTML = frame(`<div class="tw-scroll" id="tw-dr">${body}</div>`, title, true);
    const sc = root.querySelector('#tw-dr'); if (sc) { if (view.y) sc.scrollTop = view.y; sc.addEventListener('scroll', () => { view.y = sc.scrollTop; }, { passive: true }); }
  }
  function render() {
    if (!root) return;
    if (view.v === 'post') renderPost(); else if (view.v === 'prof') renderProfile(); else if (view.v === 'tag') renderTag();
    else if (view.v === 'search') renderSearch(); else if (view.v === 'dir') renderDir(); else renderFeed();
  }
  function go(v) { stack.push(view); view = v; render(); const sc = root.querySelector('.tw-scroll'); if (sc && !v.y) sc.scrollTop = 0; }
  function goBack() { view = stack.pop() || { v: 'feed', tab: 'home' }; render(); }

  // ------------------------------------------------------------------ sheets (reply, compose)
  function sheet(html) {
    const s = document.createElement('div'); s.className = 'tw-sheet-bg';
    s.innerHTML = `<div class="tw-sheet">${html}<button class="tw-cancel" data-tw="sclose">Cancel</button></div>`;
    root.appendChild(s);
    return s;
  }
  function closeSheet() { const s = root.querySelector('.tw-sheet-bg'); if (s) s.remove(); }
  function replySheet(id) {
    const o = TW().replyOpts(S, id);
    if (!o.opts.length) { note(o.why || 'Nothing to say here.'); return; }
    sheet(`<div class="tw-sh">Reply as ${esc(S.player.name)}</div><p class="tw-shn">Everything you post is public. Your coach, your GM and the desk at DYNAMITE all read this app.</p>${o.opts.map(x => `<button class="tw-opt" data-tw="doreply" data-id="${id}" data-k="${x.k}"><b>${esc(x.lab)}</b><span>${esc(x.txt)}</span></button>`).join('')}`);
  }
  const KLAB = { humble: ['Humble', ''], bloat: ['Talk your talk', 'More followers. More haters.'], onme: ['Take it on you', 'Your coach respects it'], quiet: ['Own the quiet night', ''],
    moveon: ['Move on', ''], laugh: ['Laugh', 'Followers love it. Your GM, less so.'], mood: ['#mood', 'Somebody might call you a millionaire'], hot: ['Hot take', 'Big reach, some haters. DYNAMITE might read it on air.'],
    support: ['Support', 'Get the fans out'], hype: ['HYPE', 'Win and it pays off. Lose and you get clowned.'], myst: ['Mysterious', 'People will talk. So will the rumor accounts.'],
    thanks: ['Say goodbye', ''], newcity: ['Hello, new city', ''], signed: ['After signing', ''], summer: ['Summer', ''] };
  const GRP = [['post', 'After the game'], ['free', 'Say something'], ['pre', 'Before tip-off'], ['life', 'Big moments']];
  function composeSheet() {
    const pr = TW().prompts(S), ax = TW().mem(S).my.ax.filter(x => x.fx).slice(0, 3), me = acct('me');
    const opt = x => `<button class="tw-opt" data-tw="post" data-k="${esc(x.id)}"><b>${esc((KLAB[x.k] || [''])[0])}</b><span class="big">${esc(x.txt)}</span>${(KLAB[x.k] || [])[1] ? `<em>${esc(KLAB[x.k][1])}</em>` : ''}</button>`;
    const body = GRP.map(([g, lab]) => { const xs = pr.filter(x => x.grp === g); return xs.length ? `<div class="tw-sh sm">${lab}</div>${xs.map(opt).join('')}` : ''; }).join('');
    sheet(`<div class="tw-sh">New post</div><p class="tw-shn tw-cnt"><b>${num(me.fol)}</b> followers <span class="tw-hcnt"><i class="tw-hate"></i><b>${num(me.haters || 0)}</b> haters</span></p>${body || '<p class="tw-shn">Nothing to post right now. Something will happen soon.</p>'}
      ${ax.length ? `<div class="tw-sh sm">What your last moves did</div>${ax.map(x => `<p class="tw-ax">${x.k === 'like' ? '♥ Like' : x.k === 'reply' ? '↩ Reply' : '✎ Post'}: ${fxHTML(x.fx)}</p>`).join('')}` : ''}`);
  }
  function fxHTML(t) { return esc(t || '').replace(/([+-]?\d+) haters/g, '<span class="tw-hred"><i class="tw-hate"></i>$1 haters</span>'); }
  function note(t) {
    const old = root.querySelector('.tw-toast'); if (old) old.remove();
    const n = document.createElement('div'); n.className = 'tw-toast'; n.innerHTML = fxHTML(t); root.appendChild(n); setTimeout(() => n.remove(), Math.max(2800, String(t).length * 45));
  }
  function saveNow() { try { if (opts.save) opts.save(); } catch (e) { console.warn('tweeter save', e); } }

  // ------------------------------------------------------------------ taps
  function onTap(e) {
    const b = e.target.closest('[data-tw]'); if (!b || !root.contains(b)) return;
    const k = b.dataset.tw; if (!k) return;
    e.stopPropagation();
    if (k === 'film') { playFilm(b.dataset.f); return; }
    if (k === 'close') { close(); return; }
    if (k === 'back') { goBack(); return; }
    if (k === 'tab') { view.tab = b.dataset.t; view.y = 0; shown = 25; render(); const sc = root.querySelector('.tw-scroll'); if (sc) sc.scrollTop = 0; return; }
    if (k === 'top') { view.y = 0; seen0 = TW().mem(S).seen; render(); return; }
    if (k === 'more') { shown += 25; render(); return; }
    if (k === 'open') { if (e.target.closest('[data-tw="like"],[data-tw="prof"],[data-tw="at"],[data-tw="tag"]')) return; go({ v: 'post', id: +b.dataset.id }); return; }
    if (k === 'prof') { go({ v: 'prof', a: b.dataset.a }); return; }
    if (k === 'psub') { view.sub = b.dataset.t; render(); return; }
    if (k === 'at') { const id = handleId(b.dataset.h); if (id) go({ v: 'prof', a: id }); return; }
    if (k === 'tag') { go({ v: 'tag', tag: b.dataset.t }); return; }
    if (k === 'fol') {   // v32 follow / unfollow, everywhere that name shows on screen
      const aid = b.dataset.a, on = TW().follow(S, aid); saveNow();
      root.querySelectorAll('.tw-fb').forEach(x => { if (x.dataset.a === aid) { x.classList.toggle('on', on); x.textContent = on ? 'Following' : 'Follow'; } });
      if (view.v === 'feed' && view.tab === 'fol') render();
      return;
    }
    if (k === 'like') {
      const r = TW().like(S, +b.dataset.id); if (!r) return;
      b.classList.toggle('on', r.on); const s = b.querySelector('span'); if (s) s.textContent = num(r.l);
      if (r.on) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
      if (r.fx) note(r.fx);
      saveNow(); return;
    }
    if (k === 'reply') { replySheet(+b.dataset.id); return; }
    if (k === 'doreply') { const r = TW().reply(S, +b.dataset.id, b.dataset.k); closeSheet(); if (r) { saveNow(); render(); if (r.fx) note(r.fx); } return; }
    if (k === 'compose') { composeSheet(); return; }
    if (k === 'post') {
      const r = TW().compose(S, b.dataset.k); closeSheet();
      if (!r) { note('That one didn\'t go through.'); return; }
      if (r.blocked) { note(r.blocked); return; }
      saveNow(); stack = []; view = { v: 'feed', tab: 'home' }; shown = 25; render(); if (r.fx) note('Posted · ' + r.fx); return;
    }
    if (k === 'sclose') { closeSheet(); return; }
    if (k === 'search') { dir = null; go({ v: 'search', q: '', f: 1 }); return; }
    if (k === 'sclr') { e.preventDefault(); const inp = root.querySelector('.tw-sin'); if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input')); inp.focus(); } return; }
    if (k === 'dir') { go({ v: 'dir', k: b.dataset.k }); return; }
  }
  function handleId(h) {
    const w = TW().mem(S), seen = {};
    const ids = ['me'].concat(Object.keys(TW().CAST)).concat(S.league.teams.map(t => 't:' + t.id));
    for (const id of ids) { const a = acct(id); if (a && a.handle && a.handle.toLowerCase() === String(h).toLowerCase()) return id; }
    for (const p of w.posts) { if (seen[p.a]) continue; seen[p.a] = 1; const a = acct(p.a, p.hint); if (a && a.handle && a.handle.toLowerCase() === String(h).toLowerCase()) return p.a; }
    ['opt', 'panic', 'gripe', 'ruth', 'party', 'rivA', 'rivB', 'stan', 'mestan', 'hater'].forEach(f => { const a = acct('f:' + f); if (!seen.x && a && a.handle && a.handle.toLowerCase() === String(h).toLowerCase()) seen.x = 'f:' + f; });
    return seen.x || null;
  }

  // ------------------------------------------------------------------ open / close
  function open(st, o) {
    if (!TW() || !st) return;
    S = st; opts = o || {}; stack = []; shown = 25; dir = null;
    try { TW().sync(S); } catch (e) { console.warn('tweeter', e); }
    const w = TW().mem(S); seen0 = w.seen; TW().markSeen(S); saveNow();
    view = { v: 'feed', tab: 'home', y: 0 };
    if (opts.profile) { stack = [view]; view = { v: 'prof', a: opts.profile, y: 0 }; }   // v37: straight to an account (the Hall of Fame taps here)
    const app = document.getElementById('app'); if (!app) return;
    close(true);
    root = document.createElement('div'); root.className = 'tw-app'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Tweeter');
    root.addEventListener('click', onTap);
    app.appendChild(root);
    render();
    const nt = TW().notice ? TW().notice(S) : null;   // e.g. the quiet follower bump after a GAME DAY post and a win
    if (nt) { saveNow(); setTimeout(() => { if (root) note(nt); }, 350); }
  }
  function close(quiet) {
    if (root) {
      const player = root.querySelector('.tw-player');
      if (player) player.close();
      root.remove(); root = null;
    }
    if (!quiet && opts.onClose) { const f = opts.onClose; opts = {}; f(); }
  }
  function badgeCount(st) { try { return TW() ? TW().unread(st) : 0; } catch (e) { return 0; } }
  // a small preview for the TODAY tab: the loudest recent posts about you or that broke news
  function preview(st, n) {
    if (!TW()) return [];
    S = st;
    const w = TW().mem(st), now = w.now, out = [];
    const sc = p => (p.l || 0) + (p.rt || 0) * 3 + (p.bk ? 1e6 : 0) + (p.ab && p.ab.indexOf('me') >= 0 ? 5e5 : 0);
    w.posts.filter(p => now - p.at < 3 * 1440 && p.a !== 'me').sort((a, b) => sc(b) - sc(a)).slice(0, n || 2).forEach(p => {
      const a = acct(p.a, p.hint); out.push({ id: p.id, name: a.name, handle: a.handle, av: avatar(a), ver: a.ver, t: p.t, ago: ago(p.at), c: p.c, l: num(p.l) });
    });
    return out;
  }
  HR.TweeterUI = { open, close, badge: badgeCount, preview, isOpen: () => !!root, _meme: memeURL };
})();
