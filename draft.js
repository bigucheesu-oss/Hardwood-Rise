// Hardwood Rise — HR.Draft (v12.2, Shine): the draft-night stage, rebuilt as a modern televised draft in 3D.
// A real Three.js set: a huge curved LED wall with live league graphics, LED towers and ribbon, a lit podium, a glossy
// reflective stage, show lighting with moving beams, draft tables, a crowd and camera flashes. The camera flies in from
// high on the left, orbits down to the right and settles with the commissioner and his podium on the LEFT of the frame
// and the right of the stage open for the player's walk-out. ui.js runs the story; this module only stages it.
// Characters stay the game's own sprites (billboards); everything else is modern broadcast design.
if (typeof window !== 'undefined') { window.HR = window.HR || {}; }

(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  var S = null;
  var PX = 0.036;                        // metres per sprite pixel
  var CX = -1.5, CZ = 0.2;               // the commissioner, behind the podium (stage left)
  var WALL_W = 1024, WALL_H = 400, WK = 1.5;   // the wall is drawn in 1024x400 units on a sharper canvas
  var BLUE = '#0b46d8', NAVY = '#04102e', ICE = '#bfe0ff';
  // v12.3 the way down to the media: steps off the front of the stage (stage right) and the interview mark on the floor
  var STEP_X = 4.4, STEP_W = 2.2, STEP_Z = 3.32, TREAD = 0.42, NSTEP = 5, FLOOR = -1;
  var SPOT = { x: 4.7, z: 7.7 }, REP_X = 3.42;
  function ground(x, z) {
    if (z <= STEP_Z) return 0;
    if (Math.abs(x - STEP_X) <= STEP_W / 2 + 0.25 && z < STEP_Z + TREAD * NSTEP) return FLOOR * (Math.floor((z - STEP_Z) / TREAD) + 1) / NSTEP;
    return FLOOR;
  }

  function T() { return window.THREE; }
  function spr() { return window.HR && window.HR.Sprites; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hexRgb(h) { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; var n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mixC(a, b, t) { var A = hexRgb(a), B = hexRgb(b); return 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) + ',' + Math.round(lerp(A[2], B[2], t)) + ')'; }
  function rgba(h, a) { var c = hexRgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function lum(h) { var c = hexRgb(h); return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; }

  // ---- broadcast type on a canvas: heavy italic condensed sans (falls back to a squeezed system bold)
  var hasBC = false;
  function checkFont() { try { hasBC = !!(document.fonts && document.fonts.check('800 20px "Barlow Condensed"')); } catch (e) { hasBC = false; } }
  function txt(g, s, x, y, px, fill, o) {
    o = o || {};
    g.save(); g.translate(x, y);
    var sq = (hasBC ? 1 : 0.8) * (o.sq || 1);
    g.font = (o.italic === false ? '' : 'italic ') + (o.w || 800) + ' ' + px + 'px "Barlow Condensed","Arial Narrow","Helvetica Neue",Helvetica,Arial,sans-serif';
    g.textAlign = o.align || 'center'; g.textBaseline = o.base || 'middle';
    if (o.max) { var w = g.measureText(s).width * sq; if (w > o.max) sq *= o.max / w; }
    g.scale(sq, 1);
    if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = o.blur || 18; }
    if (o.stroke) { g.lineWidth = o.lw || 3; g.strokeStyle = o.stroke; g.strokeText(s, 0, 0); }
    if (fill) { g.fillStyle = fill; g.fillText(s, 0, 0); }
    g.restore();
  }
  // the league mark: a shield with a ball seam
  function mark(g, cx, cy, r, c1, c2) {
    g.save(); g.translate(cx, cy);
    g.beginPath(); g.moveTo(-r * 0.78, -r); g.lineTo(r * 0.78, -r); g.lineTo(r * 0.78, r * 0.25); g.quadraticCurveTo(r * 0.7, r * 0.85, 0, r * 1.12); g.quadraticCurveTo(-r * 0.7, r * 0.85, -r * 0.78, r * 0.25); g.closePath();
    g.fillStyle = c1; g.fill(); g.lineWidth = r * 0.1; g.strokeStyle = c2; g.stroke();
    g.save(); g.clip();
    g.strokeStyle = c2; g.lineWidth = r * 0.085;
    g.beginPath(); g.arc(0, -r * 0.1, r * 0.56, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(0, -r * 0.66); g.lineTo(0, r * 0.46); g.stroke();
    g.beginPath(); g.moveTo(-r * 0.56, -r * 0.1); g.lineTo(r * 0.56, -r * 0.1); g.stroke();
    g.beginPath(); g.arc(-r * 0.78, -r * 0.1, r * 0.5, -1, 1); g.stroke();
    g.beginPath(); g.arc(r * 0.78, -r * 0.1, r * 0.5, Math.PI - 1, Math.PI + 1); g.stroke();
    g.restore(); g.restore();
  }

  // ------------------------------------------------------------------ LED content
  function dots() {   // the LED pixel grid, laid over every screen
    var c = mk(4, 4), g = c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, 4, 4); g.clearRect(0, 0, 3, 3); return c;
  }
  function pattern() {   // step-and-repeat wordmarks
    var c = mk(256, 96), g = c.getContext('2d');
    txt(g, 'HARDWOOD', 64, 26, 22, '#ffffff'); txt(g, 'DRAFT', 190, 26, 22, null, { stroke: '#ffffff', lw: 1.2 });
    txt(g, 'DRAFT', 64, 72, 22, null, { stroke: '#ffffff', lw: 1.2 }); txt(g, 'HARDWOOD', 190, 72, 22, '#ffffff');
    return c;
  }
  function drawWall(t) {
    var g = S.wg, W = WALL_W, H = WALL_H, sc = S.screen, A = S.tintA, B = S.tintB, i, tall = S.aspect < 1.05;
    g.setTransform(WK, 0, 0, WK, 0, 0);
    var gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, mixC(A, '#000000', 0.72)); gr.addColorStop(0.5, mixC(A, '#000000', 0.2)); gr.addColorStop(1, mixC(A, '#000000', 0.55));
    g.globalAlpha = 1; g.fillStyle = gr; g.fillRect(0, 0, W, H);
    var gx = W * (0.54 + 0.3 * Math.sin(t * 0.21)), rg = g.createRadialGradient(gx, H * 0.6, 10, gx, H * 0.6, 430);
    rg.addColorStop(0, rgba(B, 0.42)); rg.addColorStop(1, rgba(B, 0));
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    // moving light blades
    g.save(); g.globalCompositeOperation = 'lighter';
    for (i = 0; i < 9; i++) {
      var x = ((t * (26 + i * 7) + i * 190) % (W + 500)) - 250, w = 26 + (i * 37) % 90;
      g.fillStyle = 'rgba(255,255,255,' + (0.025 + 0.02 * (i % 3)) + ')';
      g.beginPath(); g.moveTo(x, H); g.lineTo(x + w, H); g.lineTo(x + w + 190, 0); g.lineTo(x + 190, 0); g.closePath(); g.fill();
    }
    g.restore();
    // step-and-repeat (slow drift)
    g.globalAlpha = 0.085; var ox = (t * 9) % 256;
    for (var py = 0; py < H; py += 96) for (var pxx = -256; pxx < W + 256; pxx += 256) g.drawImage(S.pat, pxx + ox, py);
    g.globalAlpha = 1;
    // top band: big outline year
    txt(g, 'DRAFT ' + S.year, 512, 62, 96, null, { stroke: 'rgba(255,255,255,0.16)', lw: 2, sq: 1.6 });
    // the hero block sits right of the podium. On a phone the frame only shows a slice of the wall, so the
    // block stacks up tight in that slice; on a wide frame it spreads out.
    var hx = tall ? 548 : 552, hy = 262, f = clamp((t - (sc.t0 || 0)) / 0.5, 0, 1), e = 1 - Math.pow(1 - f, 3);
    g.save(); g.globalAlpha = e; g.translate(0, (1 - e) * 26);
    if (sc.mode === 'open') {
      /* nothing yet: the opening title is over the picture */
    } else if (sc.mode === 'origin') {
      txt(g, 'THE NEXT PICK', hx, hy - 54, tall ? 36 : 44, '#ffffff', { glow: rgba(B, 0.9) });
      txt(g, 'IS IN', hx, hy + 14, 92, '#ffffff', { glow: rgba(B, 0.9) });
      txt(g, 'HARDWOOD DRAFT ' + S.year, hx, hy + 84, 24, ICE);
    } else if (sc.mode === 'prospect') {
      drawProspect(g, sc, hx, hy, t, tall);
    } else if (sc.mode === 'clock' || sc.mode === 'pick') {
      var tm = sc.team || {}, nm = String((tm.city || '') + ' ' + (tm.name || '')).toUpperCase(), lab = sc.mode === 'clock' ? 'ON THE CLOCK' : 'THE PICK IS IN';
      if (tall) {
        teamLogo(g, tm, hx, hy - 62, 118);
        txt(g, lab, hx, hy + 18, 26, ICE);
        txt(g, '#' + (sc.pick || 1), hx, hy + 66, 76, '#ffffff', { glow: 'rgba(255,255,255,0.7)' });
        txt(g, nm, hx, hy + 116, 26, '#ffffff', { max: 250 });
      } else {
        teamLogo(g, tm, hx - 128, hy - 6, 150);
        txt(g, lab, hx + 70, hy - 66, 30, '#ffffff');
        txt(g, '#' + (sc.pick || 1), hx + 70, hy + 2, 112, '#ffffff', { glow: 'rgba(255,255,255,0.7)' });
        txt(g, nm, hx + 70, hy + 78, 28, '#ffffff', { max: 250 });
      }
    } else if (sc.mode === 'name') {
      var t2 = sc.team || {}, pk = 'PICK ' + (sc.pick || 1) + '  ·  ' + String(t2.abbr || '');
      if (tall) {
        teamLogo(g, t2, hx, hy - 78, 96);
        txt(g, pk, hx, hy - 8, 24, ICE);
        txt(g, String(sc.name || '').toUpperCase(), hx, hy + 44, 70, '#ffffff', { glow: 'rgba(255,255,255,0.8)', max: 262 });
        txt(g, String(sc.arch || '').toUpperCase(), hx, hy + 100, 24, '#ffe27a', { max: 262 });
      } else {
        teamLogo(g, t2, hx - 150, hy - 8, 120);
        txt(g, pk, hx + 40, hy - 74, 28, '#ffffff');
        txt(g, String(sc.name || '').toUpperCase(), hx + 40, hy - 4, 104, '#ffffff', { glow: 'rgba(255,255,255,0.8)', max: 300 });
        txt(g, String(sc.arch || '').toUpperCase(), hx + 40, hy + 70, 26, '#ffe27a', { max: 300 });
      }
    } else if (tall) {
      mark(g, hx, hy - 78, 44, '#ffffff', mixC(A, '#000000', 0.25));
      txt(g, 'HARDWOOD', hx, hy - 2, 38, '#ffffff', { glow: rgba(B, 0.9) });
      txt(g, 'DRAFT', hx, hy + 56, 96, '#ffffff', { glow: rgba(B, 0.9) });
      txt(g, String(S.year), hx, hy + 118, 40, null, { stroke: '#ffffff', lw: 1.6 });
    } else {
      mark(g, hx - 150, hy - 6, 62, '#ffffff', mixC(A, '#000000', 0.25));
      txt(g, 'HARDWOOD', hx + 44, hy - 66, 44, '#ffffff', { glow: rgba(B, 0.9) });
      txt(g, 'DRAFT', hx + 44, hy + 2, 112, '#ffffff', { glow: rgba(B, 0.9) });
      txt(g, String(S.year), hx + 44, hy + 82, 52, null, { stroke: '#ffffff', lw: 2 });
    }
    g.restore();
    // flanking marks on the wide wall
    [120, 920].forEach(function (mx) {
      mark(g, mx, 250, 44, 'rgba(255,255,255,0.9)', mixC(A, '#000000', 0.3));
      txt(g, 'HARDWOOD', mx, 328, 26, '#ffffff'); txt(g, 'DRAFT ' + S.year, mx, 356, 22, ICE);
    });
    if (S.wallFlash > 0) { g.fillStyle = 'rgba(255,255,255,' + Math.min(1, S.wallFlash) + ')'; g.fillRect(0, 0, W, H); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = S.dotPat; g.fillRect(0, 0, W * WK, H * WK);
    S.wallTex.needsUpdate = true;
  }
  function teamLogo(g, tm, cx, cy, size) {
    var SP = spr(), cv = null;
    try { cv = SP && SP.logo(tm); } catch (e) { cv = null; }
    g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 20;
    if (cv) { g.imageSmoothingEnabled = false; g.drawImage(cv, cx - size / 2, cy - size / 2, size, size); }
    else mark(g, cx, cy, size * 0.42, '#ffffff', '#0b46d8');
    g.restore();
  }
  function drawProspect(g, sc, hx, hy, t, tall) {
    var SP = spr(), cv = null, L = S.look;
    // the prospect, big, with a light halo
    var px = tall ? hx + 98 : hx + 118, base = WALL_H - 6, mw = tall ? 150 : 250;
    var halo = g.createRadialGradient(px, base - 150, 10, px, base - 150, 190);
    halo.addColorStop(0, 'rgba(255,255,255,0.55)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = halo; g.fillRect(px - 200, base - 350, 400, 360);
    var kit = sc.kit || { primary: '#f4f7ff', secondary: '#0b46d8', number: '' };
    try { cv = SP && L ? SP.player(L, kit, 'idle', Math.floor(t * 2) % 4) : null; } catch (e) { cv = null; }
    if (cv && sc.sil) {   // not revealed yet: a dark cut-out with a lit edge
      var sw = cv.width, sh = cv.height, tmp = S.silC || (S.silC = mk(sw + 4, 96)), tg = tmp.getContext('2d');
      tg.clearRect(0, 0, tmp.width, tmp.height);
      tg.globalCompositeOperation = 'source-over';
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { tg.drawImage(cv, 2 + d[0], 2 + d[1]); });
      tg.globalCompositeOperation = 'source-in'; tg.fillStyle = '#cfe6ff'; tg.fillRect(0, 0, tmp.width, tmp.height);
      var tm2 = S.silD || (S.silD = mk(sw, 96)), dg = tm2.getContext('2d');
      dg.clearRect(0, 0, tm2.width, tm2.height); dg.globalCompositeOperation = 'source-over'; dg.drawImage(cv, 0, 0);
      dg.globalCompositeOperation = 'source-in'; dg.fillStyle = '#030a22'; dg.fillRect(0, 0, tm2.width, tm2.height);
      tg.globalCompositeOperation = 'source-over'; tg.drawImage(tm2, 2, 2);
      var k2 = Math.min(tall ? 3.6 : 4.4, (tall ? 250 : 300) / sh);
      g.imageSmoothingEnabled = false;
      g.drawImage(tmp, 0, 0, sw + 4, sh + 4, Math.round(px - (sw + 4) * k2 / 2), Math.round(base - (sh + 2) * k2), Math.round((sw + 4) * k2), Math.round((sh + 4) * k2));
      txt(g, '?', px, base - sh * k2 * 0.52, 70, 'rgba(255,255,255,0.9)', { glow: 'rgba(120,180,255,0.9)' });
    } else if (cv) {
      var k = Math.min(tall ? 3.6 : 4.4, (tall ? 250 : 300) / cv.height), w = cv.width * k, h = cv.height * k;
      g.imageSmoothingEnabled = false;
      g.save(); g.shadowColor = 'rgba(3,10,40,0.7)'; g.shadowBlur = 0; g.shadowOffsetX = 8; g.shadowOffsetY = 0;
      g.drawImage(cv, Math.round(px - w / 2), Math.round(base - h), Math.round(w), Math.round(h)); g.restore();
    }
    var lx = tall ? hx - 62 : hx - 46;
    txt(g, sc.tag || 'THE PROSPECT', lx, hy - 92, 24, ICE, { max: mw });
    if (sc.from) txt(g, String(sc.from).toUpperCase(), lx, hy - 62, 26, '#ffffff', { max: mw });
    if (sc.stats) {
      txt(g, sc.stats.ht, lx, hy - 6, 84, '#ffffff', { glow: 'rgba(255,255,255,0.6)', max: mw });
      txt(g, sc.stats.wt + ' LB   ·   ' + sc.stats.ws + ' WS', lx, hy + 50, 26, '#ffffff', { max: mw });
      txt(g, sc.stats.pos || '', lx, hy + 84, 24, ICE);
    } else txt(g, sc.wait || 'MEASURING…', lx, hy + 6, 30, 'rgba(255,255,255,0.85)', { max: mw });
    if (sc.arch) txt(g, String(sc.arch).toUpperCase(), tall ? hx : lx, hy + 116, 26, '#ffe27a', { max: tall ? 262 : 250, glow: 'rgba(255,210,90,0.9)' });
  }
  function ribbonCanvas() {   // 17 m of ribbon at 120 px a metre
    var c = mk(2048, 84), g = c.getContext('2d');
    g.fillStyle = '#020714'; g.fillRect(0, 0, 2048, 84);
    for (var i = 0; i < 4; i++) {
      var x = i * 512;
      mark(g, x + 44, 39, 25, '#ffffff', '#0b46d8');
      txt(g, 'HARDWOOD DRAFT ' + S.year, x + 228, 44, 50, '#ffffff', { max: 290 });
      txt(g, 'LIVE', x + 440, 44, 50, null, { stroke: '#6fb1ff', lw: 1.6 });
    }
    g.fillStyle = S.dotPat; g.fillRect(0, 0, 2048, 84);
    return c;
  }
  function towerCanvas() {
    var c = mk(128, 512), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#03102f'); gr.addColorStop(0.5, '#0b46d8'); gr.addColorStop(1, '#03102f');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 512);
    g.save(); g.translate(64, 256); g.rotate(-Math.PI / 2);
    txt(g, 'HARDWOOD DRAFT', 0, 4, 62, '#ffffff');
    txt(g, 'HARDWOOD DRAFT', -512, 4, 62, '#ffffff'); txt(g, 'HARDWOOD DRAFT', 512, 4, 62, '#ffffff');
    g.restore();
    g.fillStyle = S.dotPat; g.fillRect(0, 0, 128, 512);
    return c;
  }
  function podiumCanvas() {
    var c = mk(256, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#0e52f0'); gr.addColorStop(1, '#04205f');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    mark(g, 128, 92, 54, '#ffffff', '#0b46d8');
    txt(g, 'HARDWOOD', 128, 186, 34, '#ffffff'); txt(g, 'DRAFT ' + S.year, 128, 222, 30, ICE);
    return c;
  }
  function glowTex(col) {
    var c = mk(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, rgba(col, 1)); r.addColorStop(0.25, rgba(col, 0.5)); r.addColorStop(1, rgba(col, 0));
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    var tx = new (T().CanvasTexture)(c); return tx;
  }
  function beamTex() {
    var c = mk(8, 128), g = c.getContext('2d'), r = g.createLinearGradient(0, 0, 0, 128);
    r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.4, 'rgba(255,255,255,0.3)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 8, 128);
    return new (T().CanvasTexture)(c);
  }
  function crowdRowTex() {
    var c = mk(1024, 64), g = c.getContext('2d');
    for (var x = -8, i = 0; x < 1030; i++, x += 26 + (i * 13) % 14) {
      var y = 20 + (i * 7) % 9, r = 10 + (i * 5) % 3;
      g.fillStyle = '#04060d';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(x, y + r + 24, r + 12, 26, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(120,170,255,0.22)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    }
    return new (T().CanvasTexture)(c);
  }
  function standsTex() {
    var c = mk(512, 256), g = c.getContext('2d');
    g.fillStyle = '#03050c'; g.fillRect(0, 0, 512, 256);
    for (var i = 0; i < 2600; i++) {
      var x = Math.random() * 512, y = Math.random() * 256, a = Math.random();
      g.fillStyle = a > 0.985 ? 'rgba(255,255,255,0.9)' : a > 0.9 ? 'rgba(110,150,255,0.35)' : 'rgba(40,55,100,0.5)';
      g.fillRect(x | 0, y | 0, a > 0.985 ? 2 : 3, a > 0.985 ? 2 : 3);
    }
    var tx = new (T().CanvasTexture)(c); tx.wrapS = tx.wrapT = T().RepeatWrapping; return tx;
  }

  // ------------------------------------------------------------------ the set
  function build() {
    var TH = T(), sc = new TH.Scene(), i;
    sc.background = new TH.Color(0x01030a);
    sc.fog = new TH.FogExp2(0x020511, 0.014);
    S.scene = sc;
    var refl = new TH.Group(); S.refl = refl;   // everything that shows up in the glossy floor
    var basic = function (o) { return new TH.MeshBasicMaterial(o); };
    var amb = new TH.AmbientLight(0x5a78c8, 0.9); sc.add(amb);
    var key = new TH.DirectionalLight(0xffffff, 0.9); key.position.set(2, 9, 8); sc.add(key);
    var rim = new TH.PointLight(0x2f7bff, 1.4, 30); rim.position.set(0, 5, -2); sc.add(rim);
    [amb, key, rim].forEach(function (l) { l.layers.enableAll(); });

    // -- the LED wall (curved, seen from inside the arc)
    S.wc = mk(WALL_W * WK, WALL_H * WK); S.wg = S.wc.getContext('2d');
    S.wallTex = new TH.CanvasTexture(S.wc); S.wallTex.wrapS = TH.RepeatWrapping; S.wallTex.repeat.x = -1; S.wallTex.offset.x = 1;
    S.wallTex.minFilter = TH.LinearFilter; S.wallTex.generateMipmaps = false;
    var R = 16, ARC = 1.06, wallH = 5.6;
    var wall = new TH.Mesh(new TH.CylinderGeometry(R, R, wallH, 56, 1, true, Math.PI - ARC / 2, ARC), basic({ map: S.wallTex, side: TH.BackSide, fog: false }));
    wall.position.set(0, 0.4 + wallH / 2, 12); refl.add(wall);
    // a dark frame and the scrolling ribbon above it
    var frame = new TH.Mesh(new TH.CylinderGeometry(R + 0.06, R + 0.06, wallH + 2.6, 56, 1, true, Math.PI - ARC / 2 - 0.03, ARC + 0.06), basic({ color: 0x03060e, side: TH.BackSide }));
    frame.position.set(0, 0.2 + (wallH + 2.6) / 2, 12); sc.add(frame);
    S.ribTex = new TH.CanvasTexture(ribbonCanvas()); S.ribTex.wrapS = TH.RepeatWrapping; S.ribTex.repeat.x = -1; S.ribTex.minFilter = TH.LinearFilter; S.ribTex.generateMipmaps = false;
    var rib = new TH.Mesh(new TH.CylinderGeometry(R - 0.05, R - 0.05, 0.7, 56, 1, true, Math.PI - ARC / 2, ARC), basic({ map: S.ribTex, side: TH.BackSide, fog: false }));
    rib.position.set(0, 0.4 + wallH + 0.75, 12); refl.add(rib);
    // LED towers at the wings
    S.towTex = new TH.CanvasTexture(towerCanvas()); S.towTex.wrapT = TH.RepeatWrapping; S.towTex.minFilter = TH.LinearFilter; S.towTex.generateMipmaps = false;
    [-1, 1].forEach(function (s) {
      var tw = new TH.Mesh(new TH.PlaneGeometry(2.2, 8.2), basic({ map: S.towTex, fog: false }));
      tw.position.set(s * 10.4, 4.3, -1.2); tw.rotation.y = -s * 0.62; refl.add(tw);
      var edge = new TH.Mesh(new TH.BoxGeometry(2.5, 8.5, 0.25), basic({ color: 0x05080f }));
      edge.position.set(s * 10.45, 4.3, -1.36); edge.rotation.y = -s * 0.62; sc.add(edge);
    });

    // -- the stage: a glossy black-blue deck that mirrors the set
    var deckTop = basic({ color: 0x030712, transparent: true, opacity: 0.8 });
    var side = basic({ color: 0x05070d }), none = basic({ visible: false });
    var deck = new TH.Mesh(new TH.BoxGeometry(21, 1, 8.4), [side, side, deckTop, none, side, side]);
    deck.position.set(0, -0.5, -0.9); deck.renderOrder = 2; sc.add(deck);
    // light lines set into the deck and along its front edge
    var strip = function (w, d, x, z, col, op) { var m = new TH.Mesh(new TH.PlaneGeometry(w, d), basic({ color: col, transparent: true, opacity: op, blending: TH.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); m.renderOrder = 3; sc.add(m); return m; };
    strip(21, 0.07, 0, 3.22, 0x8ec5ff, 1); strip(21, 0.05, 0, 2.3, 0x2f7bff, 0.55); strip(21, 0.04, 0, -2.4, 0x2f7bff, 0.4);
    S.edge = new TH.Mesh(new TH.BoxGeometry(21, 0.08, 0.05), basic({ color: 0xbfe0ff, fog: false })); S.edge.position.set(0, -0.06, 3.32); sc.add(S.edge);
    var edge2 = new TH.Mesh(new TH.BoxGeometry(21, 0.05, 0.05), basic({ color: 0x1f66ff, fog: false })); edge2.position.set(0, -0.62, 3.32); sc.add(edge2);
    // pools of light on the deck (commissioner + the open right side)
    S.glowW = glowTex('#ffffff'); S.glowB = glowTex('#3f8cff');
    var pool = function (x, z, r, tex, op) { var m = new TH.Mesh(new TH.PlaneGeometry(r, r * 0.55), basic({ map: tex, transparent: true, opacity: op, blending: TH.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.015, z); m.renderOrder = 3; sc.add(m); return m; };
    pool(CX, 0.5, 5, S.glowW, 0.22); S.poolR = pool(0.9, 0.7, 7, S.glowB, 0.3);
    // a big league mark laid into the floor, stage right
    var fm = mk(256, 256), fg = fm.getContext('2d'); mark(fg, 128, 116, 92, 'rgba(255,255,255,0.0)', '#6fb1ff');
    var floorMark = new TH.Mesh(new TH.PlaneGeometry(3.4, 3.4), basic({ map: new TH.CanvasTexture(fm), transparent: true, opacity: 0.22, blending: TH.AdditiveBlending, depthWrite: false }));
    floorMark.rotation.x = -Math.PI / 2; floorMark.position.set(2.6, 0.013, 0.2); floorMark.renderOrder = 3; sc.add(floorMark);

    // -- the podium: white body, lit blue face, black top, two slim mics
    var pod = new TH.Group();
    var body = new TH.Mesh(new TH.BoxGeometry(1.1, 1.0, 0.56), new TH.MeshLambertMaterial({ color: 0xf2f5fb }));
    body.position.y = 0.5; pod.add(body);
    var face = new TH.Mesh(new TH.PlaneGeometry(0.92, 0.84), basic({ map: new TH.CanvasTexture(podiumCanvas()), fog: false }));
    face.position.set(0, 0.52, 0.285); pod.add(face);
    var top = new TH.Mesh(new TH.BoxGeometry(1.26, 0.06, 0.7), new TH.MeshLambertMaterial({ color: 0x0a0d16 })); top.position.y = 1.03; pod.add(top);
    var trim = new TH.Mesh(new TH.BoxGeometry(1.12, 0.04, 0.58), basic({ color: 0x6fb1ff, fog: false })); trim.position.y = 0.02; pod.add(trim);
    [-0.14, 0.14].forEach(function (mx) { var mic = new TH.Mesh(new TH.CylinderGeometry(0.012, 0.012, 0.34, 6), basic({ color: 0x0a0a0f })); mic.position.set(mx, 1.2, 0.1); mic.rotation.x = -0.35; pod.add(mic); });
    pod.position.set(CX, 0, 0.8); refl.add(pod);

    // -- show lighting: a truss of fixtures with soft moving beams
    S.beams = [];
    var bt = beamTex();
    var truss = new TH.Mesh(new TH.BoxGeometry(20, 0.28, 0.28), basic({ color: 0x06080e })); truss.position.set(0, 9.2, 1.4); sc.add(truss);
    var truss2 = truss.clone(); truss2.position.set(0, 9.6, -2.6); sc.add(truss2);
    var addBeam = function (x, y, z, len, r, col, rx, rz, sw) {
      var gm = new TH.CylinderGeometry(0.06, r, len, 14, 1, true); gm.translate(0, -len / 2, 0);
      var m = new TH.Mesh(gm, basic({ map: bt, color: col, transparent: true, opacity: 0.2, blending: TH.AdditiveBlending, depthWrite: false, side: TH.DoubleSide, fog: false }));
      m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.renderOrder = 5; sc.add(m);
      var lamp = new TH.Sprite(new TH.SpriteMaterial({ map: S.glowW, color: col, blending: TH.AdditiveBlending, depthWrite: false, fog: false })); lamp.scale.set(0.9, 0.9, 1); lamp.position.set(x, y, z); sc.add(lamp);
      S.beams.push({ m: m, rx: rx, rz: rz, sw: sw, ph: Math.random() * 6, base: col, lamp: lamp });
    };
    for (i = 0; i < 9; i++) { var bx = -8 + i * 2; addBeam(bx, 9.05, 1.4, 11, 1.5, i % 2 ? 0x2f7bff : 0xdcecff, 0.1, (bx > 0 ? -1 : 1) * 0.08 * Math.abs(bx) / 4, 0.1 + (i % 3) * 0.04); }
    for (i = 0; i < 7; i++) { var ux = -7.5 + i * 2.5; addBeam(ux, 9.4, -2.6, 12, 1.9, i % 2 ? 0xbfe0ff : 0x1f66ff, 0.42, ux * -0.03, 0.16); }
    // floor cans firing up behind the stage
    for (i = 0; i < 8; i++) { var fx = -8.4 + i * 2.4, gm2 = new TH.CylinderGeometry(0.05, 1.1, 13, 12, 1, true); gm2.translate(0, -6.5, 0);
      var up = new TH.Mesh(gm2, basic({ map: bt, color: i % 2 ? 0x2f7bff : 0x9fd0ff, transparent: true, opacity: 0.13, blending: TH.AdditiveBlending, depthWrite: false, side: TH.DoubleSide, fog: false }));
      up.position.set(fx, 6.4, -4.6); up.rotation.set(Math.PI + 0.12, 0, (fx > 0 ? 1 : -1) * 0.25); up.renderOrder = 5; sc.add(up);
      S.beams.push({ m: up, rx: Math.PI + 0.12, rz: (fx > 0 ? 1 : -1) * 0.25, sw: 0.22, ph: i, base: i % 2 ? 0x2f7bff : 0x9fd0ff, up: true }); }

    // -- the house: arena floor, draft tables, crowd, stands
    var floor = new TH.Mesh(new TH.PlaneGeometry(90, 60), basic({ color: 0x03050b })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -1, 33.32); sc.add(floor);
    var sideL = new TH.Mesh(new TH.PlaneGeometry(40, 9), basic({ color: 0x03050b })); sideL.rotation.x = -Math.PI / 2; sideL.position.set(-30.5, -1, -1); sc.add(sideL);
    var sideR = sideL.clone(); sideR.position.x = 30.5; sc.add(sideR);
    var rowTex = crowdRowTex();
    for (i = 0; i < 6; i++) {
      // an aisle runs from the steps to the media area; the last rows open wider around the interview mark
      var gl = i >= 4 ? 1.2 : STEP_X - 1.9, gr = i >= 4 ? 8.4 : STEP_X + 1.9;
      [[-20, gl], [gr, 20]].forEach(function (sp, k) {
        var wdt = sp[1] - sp[0], row = new TH.Mesh(new TH.PlaneGeometry(wdt, 1.5), basic({ map: rowTex.clone(), transparent: true, alphaTest: 0.3 }));
        row.material.map.needsUpdate = true; row.material.map.wrapS = TH.RepeatWrapping; row.material.map.repeat.x = wdt / 40; row.material.map.offset.x = i * 0.37 + k * 0.5;
        row.position.set((sp[0] + sp[1]) / 2, -0.38 + i * 0.03, 4.3 + i * 0.75); sc.add(row);
      });
    }
    // round tables with a small lamp each, and the families around them
    var tableG = new TH.CylinderGeometry(0.85, 0.85, 0.05, 20), tableM = new TH.MeshLambertMaterial({ color: 0x8f9cc0 });
    var seatG = new TH.CylinderGeometry(0.2, 0.24, 0.62, 8), headG = new TH.SphereGeometry(0.15, 8, 6), dark = new TH.MeshLambertMaterial({ color: 0x0b0e18 });
    var seats = [], tb = [[-6, 10.5], [-2.2, 11.2], [3.4, 10.8], [7, 11.6], [-8, 14.5], [-3.8, 15.2], [0.6, 14.6], [5, 15.4], [9, 14.8], [-6, 19], [-1, 19.4], [4, 19], [8.5, 19.6]];
    tb.forEach(function (p) {
      var tm = new TH.Mesh(tableG, tableM); tm.position.set(p[0], -0.3, p[1]); sc.add(tm);
      var lamp = new TH.Sprite(new TH.SpriteMaterial({ map: S.glowW, color: 0x9fc4ff, blending: TH.AdditiveBlending, depthWrite: false, opacity: 0.7 })); lamp.scale.set(0.55, 0.55, 1); lamp.position.set(p[0], -0.1, p[1]); sc.add(lamp);
      for (var k = 0; k < 6; k++) { var a = k / 6 * Math.PI * 2 + p[0]; seats.push([p[0] + Math.cos(a) * 1.2, p[1] + Math.sin(a) * 1.2]); }
    });
    var bodies = new TH.InstancedMesh(seatG, dark, seats.length), heads = new TH.InstancedMesh(headG, dark, seats.length), M4 = new TH.Matrix4();
    seats.forEach(function (p, k) { M4.makeTranslation(p[0], -0.55, p[1]); bodies.setMatrixAt(k, M4); M4.makeTranslation(p[0], -0.1, p[1]); heads.setMatrixAt(k, M4); });
    sc.add(bodies); sc.add(heads);
    // the stands: three raked banks of seats full of tiny lights
    var st = standsTex();
    var bank = function (w, x, y, z, ry, rep) { var m = new TH.Mesh(new TH.PlaneGeometry(w, 16), basic({ map: st.clone() })); m.material.map.needsUpdate = true; m.material.map.wrapS = m.material.map.wrapT = TH.RepeatWrapping; m.material.map.repeat.set(rep, 2); m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.y = ry; m.rotation.x = -0.95; sc.add(m); };
    bank(70, 0, 4, 36, Math.PI, 8); bank(46, -30, 4, 14, Math.PI / 2, 5); bank(46, 30, 4, 14, -Math.PI / 2, 5);
    // phone lights in the house
    var n = 260, pos = new Float32Array(n * 3);
    for (i = 0; i < n; i++) { do { pos[i * 3] = rnd(-22, 22); pos[i * 3 + 2] = rnd(5, 30); } while (pos[i * 3] > 0 && pos[i * 3] < 10 && pos[i * 3 + 2] < 14);   // none in the aisle or the media area, where the camera travels
      pos[i * 3 + 1] = -0.2 + Math.max(0, pos[i * 3 + 2] - 22) * 0.6 + rnd(0, 0.5); }
    var pg = new TH.BufferGeometry(); pg.setAttribute('position', new TH.BufferAttribute(pos, 3));
    S.phones = new TH.Points(pg, new TH.PointsMaterial({ color: 0xcfe2ff, size: 0.3, map: S.glowW, transparent: true, opacity: 0.8, blending: TH.AdditiveBlending, depthWrite: false })); sc.add(S.phones);
    // camera flashes (a pool of sprites)
    S.flash = [];
    for (i = 0; i < 28; i++) { var fs = new TH.Sprite(new TH.SpriteMaterial({ map: S.glowW, blending: TH.AdditiveBlending, depthWrite: false, opacity: 0, fog: false })); fs.scale.set(1.6, 1.6, 1); sc.add(fs); S.flash.push({ s: fs, t: 9 }); }
    // confetti
    var cn = 260, cp = new Float32Array(cn * 3), cc = new Float32Array(cn * 3); S.confV = [];
    for (i = 0; i < cn; i++) { cp[i * 3 + 1] = -50; S.confV.push({ v: rnd(1.2, 2.6), ph: rnd(0, 6) }); }
    var cg = new TH.BufferGeometry(); cg.setAttribute('position', new TH.BufferAttribute(cp, 3)); cg.setAttribute('color', new TH.BufferAttribute(cc, 3));
    S.conf = new TH.Points(cg, new TH.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, fog: false })); S.conf.visible = false; S.conf.frustumCulled = false; sc.add(S.conf);

    // a ring of LED hung over the stage, and a soft wash of light on the house
    S.haloTex = new TH.CanvasTexture(ribbonCanvas()); S.haloTex.wrapS = TH.RepeatWrapping; S.haloTex.repeat.x = 3; S.haloTex.minFilter = TH.LinearFilter; S.haloTex.generateMipmaps = false;
    var haloG = new TH.CylinderGeometry(7.4, 7.4, 0.62, 64, 1, true);
    var halo = new TH.Mesh(haloG, basic({ map: S.haloTex, fog: false })); halo.position.set(0, 11.4, 0.4); sc.add(halo);
    S.haloTexIn = S.haloTex.clone(); S.haloTexIn.needsUpdate = true; S.haloTexIn.repeat.x = -3;   // readable from inside the ring too
    var haloIn = new TH.Mesh(haloG, basic({ map: S.haloTexIn, side: TH.BackSide, fog: false })); haloIn.position.copy(halo.position); sc.add(haloIn);
    var haloLip = new TH.Mesh(new TH.TorusGeometry(7.4, 0.05, 6, 64), basic({ color: 0x8ec5ff, fog: false })); haloLip.rotation.x = Math.PI / 2; haloLip.position.set(0, 11.06, 0.4); sc.add(haloLip);
    var wash = new TH.Mesh(new TH.PlaneGeometry(46, 30), basic({ map: S.glowB, transparent: true, opacity: 0.34, blending: TH.AdditiveBlending, depthWrite: false })); wash.rotation.x = -Math.PI / 2; wash.position.set(0, -0.96, 14); sc.add(wash);

    // -- v12.3 the steps down from the stage, with lit nosings and rails
    for (i = 0; i < NSTEP; i++) {
      var topY = FLOOR * (i + 1) / NSTEP, sh2 = topY - FLOOR + 0.001;
      var stp = new TH.Mesh(new TH.BoxGeometry(STEP_W, Math.max(0.02, sh2), TREAD), basic({ color: i % 2 ? 0x0a1226 : 0x0d1730 }));
      stp.position.set(STEP_X, FLOOR + sh2 / 2, STEP_Z + TREAD * (i + 0.5)); sc.add(stp);
      var nose = new TH.Mesh(new TH.BoxGeometry(STEP_W, 0.03, 0.04), basic({ color: 0x8ec5ff, fog: false }));
      nose.position.set(STEP_X, topY + 0.01, STEP_Z + TREAD * (i + 1) - 0.03); sc.add(nose);
    }
    [-1, 1].forEach(function (sd) {
      var len = Math.sqrt(Math.pow(TREAD * NSTEP, 2) + 1), rail = new TH.Mesh(new TH.BoxGeometry(0.05, 0.05, len), basic({ color: 0xdcecff, fog: false }));
      rail.position.set(STEP_X + sd * (STEP_W / 2 + 0.06), -0.5 + 0.95, STEP_Z + TREAD * NSTEP / 2); rail.rotation.x = Math.atan2(1, TREAD * NSTEP); sc.add(rail);
      [0, 1].forEach(function (e) { var post = new TH.Mesh(new TH.CylinderGeometry(0.025, 0.025, 0.95, 6), basic({ color: 0x1a2440 })); post.position.set(STEP_X + sd * (STEP_W / 2 + 0.06), (e ? FLOOR : 0) + 0.475, STEP_Z + (e ? TREAD * NSTEP : 0.02)); sc.add(post); });
    });
    // -- the media area on the floor, between the aisle and the tables: a lit mark, a broadcast camera, lights, cases
    var mx = SPOT.x - 0.6, mz = SPOT.z;
    var carpet = new TH.Mesh(new TH.PlaneGeometry(4.6, 3.2), basic({ color: 0x0b2f8f, transparent: true, opacity: 0.5 })); carpet.rotation.x = -Math.PI / 2; carpet.position.set(mx, FLOOR + 0.012, mz + 0.2); sc.add(carpet);
    [[4.6, 0.04, 0, -1.6], [4.6, 0.04, 0, 1.6], [0.04, 3.2, -2.3, 0], [0.04, 3.2, 2.3, 0]].forEach(function (b) { var ln = new TH.Mesh(new TH.PlaneGeometry(b[0], b[1]), basic({ color: 0x8ec5ff, fog: false })); ln.rotation.x = -Math.PI / 2; ln.position.set(mx + b[2], FLOOR + 0.016, mz + 0.2 + b[3]); sc.add(ln); });
    var poolM = new TH.Mesh(new TH.PlaneGeometry(5, 3.2), basic({ map: S.glowW, transparent: true, opacity: 0.3, blending: TH.AdditiveBlending, depthWrite: false })); poolM.rotation.x = -Math.PI / 2; poolM.position.set(mx, FLOOR + 0.02, mz); sc.add(poolM);
    var gear = new TH.MeshLambertMaterial({ color: 0x1a1d26 }), gearD = basic({ color: 0x07080c });
    // the broadcast camera on its tripod, pointed at the mark
    var camRig = new TH.Group(), cx0 = 6.15, cz0 = 9.55;
    [0, 2.1, 4.2].forEach(function (a) { var leg = new TH.Mesh(new TH.CylinderGeometry(0.02, 0.02, 1.5, 6), gearD); leg.position.set(Math.cos(a) * 0.26, 0.7, Math.sin(a) * 0.26); leg.rotation.z = Math.cos(a) * 0.35; leg.rotation.x = -Math.sin(a) * 0.35; camRig.add(leg); });
    var cbody = new TH.Mesh(new TH.BoxGeometry(0.3, 0.3, 0.62), gear); cbody.position.set(0, 1.6, 0); camRig.add(cbody);
    var lens = new TH.Mesh(new TH.CylinderGeometry(0.1, 0.12, 0.32, 14), gearD); lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.6, -0.46); camRig.add(lens);
    var hood = new TH.Mesh(new TH.BoxGeometry(0.3, 0.24, 0.12), gearD); hood.position.set(0, 1.6, -0.66); camRig.add(hood);
    var vf = new TH.Mesh(new TH.BoxGeometry(0.1, 0.1, 0.24), gear); vf.position.set(-0.2, 1.72, 0.22); camRig.add(vf);
    var topMic = new TH.Mesh(new TH.CylinderGeometry(0.025, 0.025, 0.4, 6), gearD); topMic.rotation.x = Math.PI / 2; topMic.position.set(0.08, 1.8, -0.2); camRig.add(topMic);
    var tallyTex = glowTex('#ff2a2a'), tally = new TH.Sprite(new TH.SpriteMaterial({ map: tallyTex, blending: TH.AdditiveBlending, depthWrite: false, fog: false })); tally.scale.set(0.3, 0.3, 1); tally.position.set(0, 1.8, -0.5); camRig.add(tally); S.tally = tally;
    camRig.position.set(cx0, FLOOR, cz0); camRig.rotation.y = Math.atan2(cx0 - SPOT.x, cz0 - SPOT.z); sc.add(camRig);
    // LED panel lights on stands, either side of the mark
    [[2.2, 8.7], [7.0, 8.2]].forEach(function (lp) {
      var st2 = new TH.Mesh(new TH.CylinderGeometry(0.02, 0.02, 2.3, 6), gearD); st2.position.set(lp[0], FLOOR + 1.15, lp[1]); sc.add(st2);
      var pn = new TH.Group(), back = new TH.Mesh(new TH.BoxGeometry(0.66, 0.46, 0.06), gearD), face2 = new TH.Mesh(new TH.PlaneGeometry(0.58, 0.38), basic({ color: 0xfff6e6, fog: false })); face2.position.z = 0.035;
      var gl2 = new TH.Sprite(new TH.SpriteMaterial({ map: S.glowW, color: 0xfff0d8, blending: TH.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.85 })); gl2.scale.set(1.5, 1.5, 1); gl2.position.z = 0.08;
      pn.add(back); pn.add(face2); pn.add(gl2); pn.position.set(lp[0], FLOOR + 2.35, lp[1]); pn.lookAt(SPOT.x, FLOOR + 1.6, SPOT.z); sc.add(pn);
    });
    [[7.3, 9.3, 0.7, 0.42, 0.45], [7.5, 8.8, 0.5, 0.3, 0.4], [1.9, 9.4, 0.6, 0.36, 0.4]].forEach(function (c) { var cs = new TH.Mesh(new TH.BoxGeometry(c[2], c[3], c[4]), gear); cs.position.set(c[0], FLOOR + c[3] / 2, c[1]); cs.rotation.y = c[0]; sc.add(cs); });
    // soft out-of-focus lights that only show once the lens goes shallow
    var bk = mk(64, 64), bg2 = bk.getContext('2d'), brg = bg2.createRadialGradient(32, 32, 0, 32, 32, 30); brg.addColorStop(0, 'rgba(255,255,255,0.55)'); brg.addColorStop(0.75, 'rgba(255,255,255,0.5)'); brg.addColorStop(0.9, 'rgba(255,255,255,0.75)'); brg.addColorStop(1, 'rgba(255,255,255,0)');
    bg2.fillStyle = brg; bg2.fillRect(0, 0, 64, 64);
    var bkT = new TH.CanvasTexture(bk); S.bokeh = [];
    for (i = 0; i < 34; i++) {
      var bs = new TH.Sprite(new TH.SpriteMaterial({ map: bkT, color: [0xffffff, 0x8ec5ff, 0x2f7bff, 0xffe9c4][i % 4], blending: TH.AdditiveBlending, depthWrite: false, fog: false, opacity: 0 }));
      var bsz = rnd(0.35, 0.95); bs.scale.set(bsz, bsz, 1); bs.position.set(rnd(-3, 12), rnd(-0.6, 4.6), rnd(-1.5, 6.5)); sc.add(bs); S.bokeh.push({ s: bs, o: rnd(0.25, 0.6), ph: rnd(0, 6) });
    }
    // the reporter's microphone for the close-up: a real 3D mic with a flag, held by an 8-bit hand
    var rig = new TH.Group(), mic3 = new TH.Group(), TILT = 0.5;
    var foam = new TH.Mesh(new TH.SphereGeometry(0.085, 18, 14), new TH.MeshPhongMaterial({ color: 0x23252d, shininess: 6 })); foam.scale.set(1, 1.18, 1); mic3.add(foam);
    var ring = new TH.Mesh(new TH.CylinderGeometry(0.05, 0.05, 0.03, 14), new TH.MeshPhongMaterial({ color: 0x9aa3b8, shininess: 80 })); ring.position.y = -0.1; mic3.add(ring);
    var fl = mk(128, 112), fg3 = fl.getContext('2d'); fg3.fillStyle = '#f7f9ff'; fg3.fillRect(0, 0, 128, 112); fg3.fillStyle = '#0b46d8'; fg3.fillRect(0, 0, 128, 22); fg3.fillRect(0, 100, 128, 12);
    mark(fg3, 34, 58, 24, '#0b46d8', '#ffffff'); txt(fg3, 'HTV', 88, 62, 46, '#e11d2e', { max: 62 });
    var flagM = new TH.MeshLambertMaterial({ map: new TH.CanvasTexture(fl) }), flagS = new TH.MeshLambertMaterial({ color: 0xe9eefc });
    var flag = new TH.Mesh(new TH.BoxGeometry(0.2, 0.17, 0.2), [flagM, flagM, flagS, flagS, flagM, flagM]); flag.position.y = -0.21; flag.rotation.y = -0.5; mic3.add(flag);
    var handle = new TH.Mesh(new TH.CylinderGeometry(0.032, 0.028, 0.5, 12), new TH.MeshPhongMaterial({ color: 0x14161c, shininess: 50 })); handle.position.y = -0.4; mic3.add(handle);
    mic3.rotation.z = -TILT; rig.add(mic3);
    // the hand: a pixel fist and a blazer sleeve running off the bottom-left of the frame
    var hc = mk(24, 24), hg = hc.getContext('2d'), sk1 = '#c98a5e', sk2 = '#a86e47', bz = '#c22a3a', bzd = '#8d1b28';
    for (i = 0; i < 16; i++) { hg.fillStyle = i < 2 ? '#f4f1ff' : (i % 5 === 4 ? bzd : bz); hg.fillRect(11 - i, 9 + i, 7, 3); hg.fillStyle = bzd; hg.fillRect(11 - i, 11 + i, 2, 1); }
    hg.fillStyle = '#2a1408'; hg.fillRect(11, 3, 8, 9); hg.fillRect(18, 5, 2, 4);
    hg.fillStyle = sk1; hg.fillRect(12, 4, 6, 7); hg.fillRect(18, 6, 1, 2);          // four fingers wrapped round the handle, thumb behind
    hg.fillStyle = sk2; hg.fillRect(12, 5, 6, 1); hg.fillRect(12, 7, 6, 1); hg.fillRect(12, 9, 6, 1);
    hg.fillStyle = '#f6f0ea'; hg.fillRect(17, 4, 1, 1); hg.fillRect(17, 6, 1, 1); hg.fillRect(17, 8, 1, 1); hg.fillRect(17, 10, 1, 1);
    var hT = new TH.CanvasTexture(hc); hT.magFilter = TH.NearestFilter; hT.minFilter = TH.NearestFilter; hT.generateMipmaps = false;
    var hand = new TH.Mesh(new TH.PlaneGeometry(24 * PX, 24 * PX), basic({ map: hT, transparent: true, alphaTest: 0.5, fog: false }));
    // the fist (canvas 15,7 from the top-left) sits on the handle, a little under the flag
    var hd0 = 0.4; hand.position.set(-Math.sin(TILT) * hd0 - (15 - 12) * PX, -Math.cos(TILT) * hd0 - (12 - 7.5) * PX, 0.06); rig.add(hand);
    rig.traverse(function (o) { o.layers.set(1); }); rig.visible = false; sc.add(rig);
    S.mic = { g: rig, mode: 'off', k: 0, x: 0, y: 0 };

    // -- the people on stage (the game's own sprites)
    S.texOf = new Map();
    var actor = function (kind, fg) {
      var mat = basic({ transparent: true, alphaTest: 0.5, side: TH.DoubleSide, fog: false });
      var gm = new TH.PlaneGeometry(1, 1); gm.translate(0, 0.5, 0);
      var m = new TH.Mesh(gm, mat), r = new TH.Mesh(gm, mat); r.scale.y = -1;
      var sh = new TH.Mesh(new TH.PlaneGeometry(1.2, 0.6), basic({ map: glowTex('#000000'), transparent: true, opacity: 0.6, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.renderOrder = 4;
      if (fg) m.layers.set(1);   // foreground people stay sharp when the background goes soft
      sc.add(m); refl.add(r); sc.add(sh);
      return { kind: kind, m: m, r: r, sh: sh, x: 0, y: 0, z: 0, h: 2, pose: 'idle', talkPose: null, frame: 0, ft: 0, side: 'r', vis: false, look: null, kit: null, walk: null, route: null };
    };
    S.A = { c: actor('commish'), y: actor('draftee', true), r: actor('reporter', true), k: actor('crewback'), p: actor('crewback') };
    S.A.c.x = CX; S.A.c.z = CZ; S.A.c.vis = true; S.A.c.pose = 'read';
    S.A.y.x = 8; S.A.y.z = 0.95;
    // the media are in place from the start: a reporter on the mark, a camera operator and a photographer by the tables
    S.A.r.look = {}; S.A.r.x = REP_X; S.A.r.z = SPOT.z + 0.05; S.A.r.y = FLOOR; S.A.r.vis = true; S.A.r.pose = 'hold'; S.A.r.side = 'r';
    S.A.k.look = {}; S.A.k.x = cx0 + 0.12; S.A.k.z = cz0 + 0.42; S.A.k.y = FLOOR; S.A.k.vis = true; S.A.k.pose = 'film';
    S.A.p.look = { heightIn: 69, skin: 1, hair: 'flat', hairColor: '#5a3a1a' }; S.A.p.x = 3.45; S.A.p.z = 9.5; S.A.p.y = FLOOR; S.A.p.vis = true; S.A.p.pose = 'film';

    // the mirror image of the set, under the deck
    sc.add(refl);
    var mirror = new TH.Group(); S.mirror = mirror; mirror.scale.y = -1; sc.add(mirror);
    [wall, rib, pod].forEach(function (o) { var c = o.clone(); mirror.add(c); });
    refl.children.forEach(function (o) { if (o.isMesh && o.geometry.type === 'PlaneGeometry' && o.material.map === S.towTex) mirror.add(o.clone()); });
    // actor reflections live in `refl` with their own flipped scale; keep them out of the mirrored group
  }

  // ------------------------------------------------------------------ camera
  // a shot = where the camera sits, what it looks at and how wide the frame is at the stage. Tall (phone) frames look
  // higher so the stage sits low in the picture with the LED wall above it; short frames hug the people.
  var SHOTS = {
    podium: { p: [1.35, 1.6, 7.7], t: [0.05, 1.3, 0], w: 5.4 },
    push: { p: [1.45, 1.55, 7.0], t: [0.18, 1.3, 0], w: 5.1 },
    walk: { p: [2.2, 1.6, 9], t: [1.0, 1.25, 0.4], w: 7.4 },
    shake: { p: [0.5, 1.45, 6.2], t: [-0.08, 1.2, 0.8], w: 4.3 },
    hero: { p: [-0.6, 1.0, 7.4], t: [-0.05, 1.5, 0.8], w: 5.6 },
    media: { p: [5.6, 1.0, 12.6], t: [4.2, 0.2, 7.7], w: 5.0, raw: true }
  };
  function aspectF() { return clamp((S.aspect - 0.55) / (1.7 - 0.55), 0, 1); }
  function shotGoal(name) {
    var s = SHOTS[name] || SHOTS.podium, f = aspectF();
    var g = { px: s.p[0], py: s.p[1], pz: s.p[2], tx: s.t[0], ty: s.t[1] + (s.raw ? 0 : lerp(1.15, 0, f)), tz: s.t[2], w: s.w * lerp(1, 1.12, f) };
    if (s.raw) return g;
    // a short, wide frame (the strip above a prompt panel) steps back so the whole LED wall reads, top to bottom
    var k = clamp((S.aspect - 1.0) / 0.4, 0, 1);
    if (k > 0) { g.w = lerp(g.w, Math.max(g.w, Math.min(9.6, 5.4 * S.aspect)), k); g.ty = lerp(g.ty, 2.45, k); g.py = lerp(g.py, 2.0, k); g.tx = lerp(g.tx, 0.6, k); g.px = lerp(g.px, 1.6, k); }
    return g;
  }
  // a camera that travels with someone: where it sits and what it looks at are offsets from that person.
  // off / toff y may be the string 'head+N' to measure from the top of their head instead of their feet.
  function followGoal(f, dt) {
    var a = S.A[f.who], hy = function (v) { return typeof v === 'string' ? a.y + a.h + parseFloat(v.slice(4)) : a.y + v; };
    if (f.creep) f.w = Math.max(f.minW || 0.5, f.w - f.creep * dt);
    return { px: a.x + f.off[0], py: hy(f.off[1]), pz: a.z + f.off[2], tx: a.x + f.toff[0], ty: hy(f.toff[1]), tz: a.z + f.toff[2], w: f.w };
  }
  function applyCam(c) {
    var cam = S.cam, d = Math.sqrt((c.px - c.tx) * (c.px - c.tx) + (c.py - c.ty) * (c.py - c.ty) + (c.pz - c.tz) * (c.pz - c.tz));
    var h = 2 * Math.atan(c.w / 2 / Math.max(0.5, d)), v = 2 * Math.atan(Math.tan(h / 2) / S.aspect);
    cam.fov = clamp(v * 180 / Math.PI, 8, 110); cam.aspect = S.aspect; cam.updateProjectionMatrix();
    cam.position.set(c.px, c.py, c.pz); cam.lookAt(c.tx, c.ty, c.tz);
  }
  // the opening move: high on the left, orbiting right and down, settling on the podium shot
  function introCam(u) {
    var g = shotGoal('podium'), e = smooth(u), e2 = 1 - Math.pow(1 - u, 2.2);
    var az1 = Math.atan2(g.px - g.tx, g.pz - g.tz), d1 = Math.sqrt(Math.pow(g.px - g.tx, 2) + Math.pow(g.pz - g.tz, 2)), el1 = Math.atan2(g.py - g.ty, d1), r1 = Math.sqrt(d1 * d1 + Math.pow(g.py - g.ty, 2));
    var az = lerp(-1.12, az1, e), el = lerp(0.8, el1, e2), r = lerp(27, r1, e2);
    var tx = lerp(0.4, g.tx, e), ty = lerp(2.2, g.ty, e), tz = lerp(-0.5, g.tz, e);
    return { px: tx + r * Math.sin(az) * Math.cos(el), py: ty + r * Math.sin(el), pz: tz + r * Math.cos(az) * Math.cos(el), tx: tx, ty: ty, tz: tz, w: lerp(22, g.w, Math.pow(e2, 0.8)) };
  }

  // ------------------------------------------------------------------ mount / loop
  function mount(host, o) {
    unmount();
    var TH = T(); if (!TH || !TH.WebGLRenderer) return api;
    o = o || {};
    var cv = document.createElement('canvas'); cv.className = 'dn-cv'; host.appendChild(cv);
    var rd;
    try { rd = new TH.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { host.removeChild(cv); return api; }
    S = { cv: cv, host: host, rd: rd, t: 0, last: 0, raf: 0, year: o.year || 2027, screen: { mode: 'title', t0: 0 }, look: null,
      tintA: BLUE, tintB: '#4f9bff', wallFlash: 0, white: 0, talk: false, flashRate: 0, aspect: 1, w: 0, h: 0, wallT: 0,
      camC: null, camG: null, shot: 'podium', intro: null, confOn: false };
    S.dotPat = null; var dp = dots(); S.dotPat = mk(1, 1).getContext('2d').createPattern(dp, 'repeat'); S.pat = pattern();
    checkFont();
    rd.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    S.cam = new TH.PerspectiveCamera(40, 1, 0.1, 200); S.cam.layers.enable(1);
    S.dof = 0; S.dofG = 0; S.follow = null; S.talkWho = 'c';
    build();
    resize();
    S.camC = introCam(0); S.camG = S.camC;
    var loop = function (ts) { if (!S || S.cv !== cv) return; S.raf = requestAnimationFrame(loop); tick(ts); };
    S.raf = requestAnimationFrame(loop);
    return api;
  }
  function unmount() {
    if (!S) return;
    cancelAnimationFrame(S.raf);
    try { if (S.rtA) { S.rtA.dispose(); S.rtB.dispose(); } S.scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); var m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(function (x) { if (x.map) x.map.dispose(); x.dispose(); }); }); S.rd.dispose(); } catch (e) {}
    if (S.cv && S.cv.parentNode) S.cv.parentNode.removeChild(S.cv);
    S = null;
  }
  function resize() {
    var w = S.host.clientWidth | 0, h = S.host.clientHeight | 0;
    if (w < 2 || h < 2 || (w === S.w && h === S.h)) return;
    S.w = w; S.h = h; S.aspect = w / h; S.rd.setSize(w, h, false);
    if (S.rtA) { var pr = S.rd.getPixelRatio(), rw = Math.max(8, Math.round(w * pr / 3)), rh = Math.max(8, Math.round(h * pr / 3)); S.rtA.setSize(rw, rh); S.rtB.setSize(rw, rh); }
  }
  var FR = { idle: [4, 0.5], walk: [8, 0.1], speak: [2, 0.2], read: [1, 1], cough: [2, 0.16], laugh: [2, 0.14], shake: [2, 0.3], wave: [2, 0.25],
    talk: [2, 0.15], talk_emo: [4, 0.17], talk_cool: [4, 0.21], talk_proud: [4, 0.15], sniff: [2, 0.28], ask: [2, 0.16] };
  // ---- shallow depth of field: the set is drawn small and blurred, then the foreground people and the mic go on top, sharp
  function dofInit() {
    var TH = T(), pr = S.rd.getPixelRatio(), rw = Math.max(8, Math.round(S.w * pr / 3)), rh = Math.max(8, Math.round(S.h * pr / 3));
    var o = { minFilter: TH.LinearFilter, magFilter: TH.LinearFilter, depthBuffer: true };
    S.rtA = new TH.WebGLRenderTarget(rw, rh, o); S.rtB = new TH.WebGLRenderTarget(rw, rh, o);
    S.blur = new TH.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { tD: { value: null }, dir: { value: new TH.Vector2() }, gain: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tD; uniform vec2 dir; uniform float gain; varying vec2 vUv; void main(){ vec4 c = texture2D(tD, vUv) * 0.227027;' +
        ' c += texture2D(tD, vUv + dir * 1.3846) * 0.316216; c += texture2D(tD, vUv - dir * 1.3846) * 0.316216;' +
        ' c += texture2D(tD, vUv + dir * 3.2308) * 0.070270; c += texture2D(tD, vUv - dir * 3.2308) * 0.070270;' +
        ' vec3 col = c.rgb * gain; col += pow(max(col - 0.55, 0.0), vec3(2.0)) * 0.9; gl_FragColor = vec4(col, 1.0); }' });
    S.fsScene = new TH.Scene(); S.fsCam = new TH.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var q = new TH.Mesh(new TH.PlaneGeometry(2, 2), S.blur); q.frustumCulled = false; S.fsScene.add(q);
  }
  function renderDof() {
    if (!S.rtA) dofInit();
    var rd = S.rd, cam = S.cam, k = S.dof, u = S.blur.uniforms;
    var tw = S.rtA.width, th = S.rtA.height, bg = S.scene.background;
    var pass = function (src, dst, dx, dy, gain) { u.tD.value = src.texture; u.dir.value.set(dx, dy); u.gain.value = gain; rd.setRenderTarget(dst); rd.render(S.fsScene, S.fsCam); };
    cam.layers.set(0); rd.setRenderTarget(S.rtA); rd.clear(); rd.render(S.scene, cam);
    pass(S.rtA, S.rtB, k * 1.1 / tw, 0, 1); pass(S.rtB, S.rtA, 0, k * 1.1 / th, 1);
    pass(S.rtA, S.rtB, k * 2.6 / tw, 0, 1); pass(S.rtB, null, 0, k * 2.6 / th, 1 - 0.14 * k);
    // the sharp layer on top
    rd.autoClear = false; S.scene.background = null; rd.clearDepth();
    cam.layers.set(1); rd.render(S.scene, cam);
    S.scene.background = bg; rd.autoClear = true; cam.layers.set(0); cam.layers.enable(1);
  }
  function tick(ts) {
    var TH = T(), dt = S.last ? Math.min(0.05, (ts - S.last) / 1000) : 0.016; S.last = ts; S.t += dt;
    resize();
    // camera
    if (S.intro) {
      var I = S.intro; I.u = Math.min(1, I.u + dt / I.dur);
      S.camC = introCam(I.u);
      if (I.u >= 1) { S.intro = null; S.camG = shotGoal(S.shot); I.done(); }
    } else {
      var G = S.follow ? followGoal(S.follow, dt) : shotGoal(S.shot), C = S.camC, k = 1 - Math.exp(-dt * (S.camRate || 1.6));
      ['px', 'py', 'pz', 'tx', 'ty', 'tz', 'w'].forEach(function (key) { C[key] += (G[key] - C[key]) * k; });
    }
    var c = S.camC, sway = S.intro ? 0 : clamp(c.w / 5.4, 0.12, 1);
    applyCam({ px: c.px + Math.sin(S.t * 0.31) * 0.07 * sway, py: c.py + Math.sin(S.t * 0.23 + 1) * 0.035 * sway, pz: c.pz, tx: c.tx, ty: c.ty, tz: c.tz, w: c.w });
    // actors
    var SP = spr();
    Object.keys(S.A).forEach(function (key) {
      var a = S.A[key];
      if (a.route && !a.walk) {   // a path is a chain of walks
        var nx = a.route.pts.shift();
        if (nx) a.walk = { x: nx[0], z: nx[1], v: a.route.v, then: a.route.pts.length ? 'walk' : a.route.then, done: a.route.pts.length ? function () {} : a.route.done };
        if (!a.route.pts.length) a.route = null;
      }
      if (a.walk) {
        var w = a.walk, dx = w.x - a.x, dz = w.z - a.z, d = Math.sqrt(dx * dx + dz * dz), step = w.v * dt;
        if (d <= step) { a.x = w.x; a.z = w.z; a.walk = null; a.pose = w.then || 'idle'; if (a.pose !== 'walk') a.frame = 0; w.done(); }
        else { a.x += dx / d * step; a.z += dz / d * step; a.pose = 'walk'; }
      }
      // feet follow the ground: the deck, each step on the way down, then the arena floor
      var gy = ground(a.x, a.z); a.y += (gy - a.y) * (1 - Math.exp(-dt * 16));
      var speaking = S.talk && S.talkWho === key;
      var pose = key === 'c' ? (a.pose === 'read' && speaking ? 'speak' : a.pose) : (speaking && a.talkPose && !a.walk ? a.talkPose : a.pose), fr = FR[pose] || [1, 1];
      a.ft += dt; if (a.ft >= fr[1]) { a.ft = 0; a.frame = (a.frame + 1) % fr[0]; }
      var cv = null;
      if (a.vis && SP && (key === 'c' || a.look)) { try { cv = SP.draftFig(a.kind, a.look, a.kit, pose, a.frame % fr[0], a.side); } catch (e) { cv = null; } }
      var onDeck = a.z <= STEP_Z && a.y > -0.05;
      a.m.visible = !!cv; a.r.visible = !!cv && onDeck; a.sh.visible = !!cv;
      if (!cv) return;
      var tx = S.texOf.get(cv);
      if (!tx) { tx = new TH.CanvasTexture(cv); tx.magFilter = TH.NearestFilter; tx.minFilter = TH.LinearFilter; tx.generateMipmaps = false; S.texOf.set(cv, tx); }
      if (a.m.material.map !== tx) { a.m.material.map = tx; a.m.material.needsUpdate = true; }
      var w2 = cv.width * PX, h2 = cv.height * PX, ya = Math.atan2(S.cam.position.x - a.x, S.cam.position.z - a.z);
      a.h = h2;
      a.m.scale.set(w2, h2, 1); a.m.position.set(a.x, a.y, a.z); a.m.rotation.y = ya;
      a.r.scale.set(w2, -h2, 1); a.r.position.set(a.x, 0, a.z); a.r.rotation.y = ya;
      a.sh.position.set(a.x, a.y + 0.02, a.z);
    });
    // the reporter's mic in the close-up: down by the reporter while they ask, up under your chin while you answer
    var M = S.mic, me = S.A.y;
    S.dof += ((S.dofG || 0) - S.dof) * (1 - Math.exp(-dt * 2.2));
    if (M.mode !== 'off' || M.k > 0.01) {
      var want = M.mode === 'answer' ? 1 : 0, inK = M.mode === 'off' ? 0 : 1;
      M.k += (inK - M.k) * (1 - Math.exp(-dt * 5)); M.a = (M.a || 0) + (want - (M.a || 0)) * (1 - Math.exp(-dt * 4.5));
      var bob = Math.sin(S.t * 2.1) * 0.012 + ((S.talk && ((S.talkWho === 'r' && M.a < 0.5) || (S.talkWho === 'y' && M.a >= 0.5))) ? Math.sin(S.t * 9) * 0.008 : 0);
      var ax = lerp(-0.52, -0.27, M.a), ay = lerp(-0.96, -0.66, M.a);
      M.g.position.set(me.x + ax - (1 - M.k) * 0.8, me.y + me.h + ay + bob - (1 - M.k) * 0.5, me.z + 0.34);
      M.g.rotation.y = Math.atan2(S.cam.position.x - M.g.position.x, S.cam.position.z - M.g.position.z);
      M.g.visible = true;
    } else M.g.visible = false;
    S.bokeh.forEach(function (b) { b.s.material.opacity = b.o * clamp(S.dof, 0, 1) * (0.7 + 0.3 * Math.sin(S.t * 1.3 + b.ph)); });
    S.tally.material.opacity = 0.6 + 0.4 * Math.sin(S.t * 5);
    // lighting
    S.beams.forEach(function (b, i) {
      b.m.rotation.z = b.rz + Math.sin(S.t * b.sw * 2 + b.ph) * (b.up ? 0.16 : 0.1);
      b.m.rotation.x = b.rx + Math.sin(S.t * b.sw * 1.3 + b.ph * 2) * 0.05;
      b.m.material.opacity = (b.up ? 0.11 : 0.17) + 0.05 * Math.sin(S.t * 0.9 + i);
    });
    S.ribTex.offset.x = (S.t * 0.02) % 1; S.haloTex.offset.x = (S.t * 0.03) % 1; S.haloTexIn.offset.x = -S.haloTex.offset.x;
    S.towTex.offset.y = (S.t * 0.03) % 1;
    S.phones.material.opacity = 0.55 + 0.25 * Math.sin(S.t * 1.7);
    // camera flashes
    if (S.flashRate && Math.random() < S.flashRate * dt) pop();
    S.flash.forEach(function (f) { f.t += dt; var a = f.t < 0 ? 0 : Math.max(0, 1 - f.t / 0.16); f.s.material.opacity = a; });
    // confetti
    if (S.confOn) {
      var P = S.conf.geometry.attributes.position, arr = P.array;
      for (var i = 0; i < S.confV.length; i++) {
        var v = S.confV[i]; arr[i * 3 + 1] -= v.v * dt; arr[i * 3] += Math.sin(S.t * 2 + v.ph) * 0.4 * dt;
        if (arr[i * 3 + 1] < 0.02) { arr[i * 3 + 1] = rnd(7, 9.5); arr[i * 3] = rnd(-6, 7); arr[i * 3 + 2] = rnd(-2.5, 3); }
      }
      P.needsUpdate = true;
    }
    // the wall (about 20 frames a second is plenty)
    if (S.wallFlash > 0) S.wallFlash = Math.max(0, S.wallFlash - dt * 1.6);
    S.wallT += dt;
    if (S.wallT > 0.05) { S.wallT = 0; if (!hasBC && (S.t | 0) % 2 === 0) checkFont(); drawWall(S.t); }
    if (S.dof > 0.03) renderDof(); else S.rd.render(S.scene, S.cam);
  }
  function pop(big) {
    var f = null; for (var i = 0; i < S.flash.length; i++) if (S.flash[i].t > 0.2) { f = S.flash[i]; break; }
    if (!f) return;
    var z = rnd(4.2, 20); f.s.position.set(rnd(-11, 11), -0.1 + rnd(0, 0.7) + Math.max(0, z - 16) * 0.5, z);
    var sz = (big ? 2.6 : 1.5) * rnd(0.7, 1.3); f.s.scale.set(sz, sz, 1); f.t = -Math.random() * 0.25;
  }

  // ------------------------------------------------------------------ the API ui.js drives
  var api = {
    mount: mount, unmount: unmount,
    mounted: function () { return !!S; },
    // the opening camera move. Resolves when the camera has settled (or at once when skipped).
    intro: function (dur) { return new Promise(function (res) { if (!S) return res(); S.shot = 'podium'; S.intro = { u: 0, dur: dur || 10, done: res }; }); },
    skipIntro: function () { if (S && S.intro) S.intro.u = Math.max(S.intro.u, 0.985); },
    shot: function (name, rate) { if (S) { S.shot = name; S.follow = null; S.camRate = rate || 1.6; } },
    // v12.3: travel with a person. spec = { who, off: [x, y, z], toff: [x, y, z], w, creep, minW }
    follow: function (spec, rate) { if (S) { S.follow = Object.assign({}, spec); S.camRate = rate || 1.6; } },
    // walk a chain of [x, z] points; resolves at the last one
    path: function (who, pts, v, then) { return new Promise(function (res) { if (!S) return res(); var a = S.A[who]; a.walk = null; a.route = { pts: pts.slice(), v: v || 1.3, then: then || 'idle', done: res }; }); },
    dof: function (v) { if (S) S.dofG = v || 0; },
    mic: function (mode) { if (S) S.mic.mode = mode || 'off'; },
    spot: function () { return { x: SPOT.x, z: SPOT.z, stepX: STEP_X, stepZ: STEP_Z, stepEnd: STEP_Z + TREAD * NSTEP }; },
    setLook: function (look) { if (!S) return; S.look = look ? JSON.parse(JSON.stringify(look)) : null; S.A.y.look = S.look; },
    setKit: function (kit) { if (S) S.A.y.kit = kit || null; },
    pose: function (who, pose, side, talkPose) { if (!S) return; var a = S.A[who]; a.pose = pose; a.frame = 0; a.ft = 0; if (side) a.side = side; a.talkPose = talkPose || null; },
    place: function (who, x, z) { if (!S) return; S.A[who].x = x; if (z != null) S.A[who].z = z; },
    show: function (who, on) { if (S) S.A[who].vis = !!on; },
    walk: function (who, x, v, then, z) {
      return new Promise(function (res) { if (!S) return res(); var a = S.A[who]; a.walk = { x: x, z: z == null ? a.z : z, v: v || 1.3, then: then || 'idle', done: res }; });
    },
    talk: function (on, who) { if (S) { S.talk = !!on; S.talkWho = who || 'c'; } },
    screen: function (o) { if (S) { var same = S.screen && S.screen.mode === o.mode; S.screen = Object.assign({}, o, { t0: same ? S.screen.t0 : S.t }); } },
    tint: function (a, b) { if (!S) return; S.tintA = a || BLUE; S.tintB = b || '#4f9bff'; if (lum(S.tintA) > 190) { var x = S.tintA; S.tintA = S.tintB; S.tintB = x; }
      var c = new (T().Color)(S.tintA).lerp(new (T().Color)(0xffffff), 0.35); S.beams.forEach(function (bm, i) { if (i % 2) bm.m.material.color.copy(c); }); },
    flashes: function (rate) { if (S) S.flashRate = rate || 0; },
    burst: function (n) { if (!S) return; for (var i = 0; i < (n || 6); i++) pop(true); },
    white: function (a) { if (S) S.wallFlash = a == null ? 1 : a; },
    confetti: function (cols) {
      if (!S) return; var C = S.conf.geometry.attributes.color, P = S.conf.geometry.attributes.position, TH = T(), col = new TH.Color();
      for (var i = 0; i < S.confV.length; i++) { col.set(cols[i % cols.length]); C.setXYZ(i, col.r, col.g, col.b); P.setXYZ(i, rnd(-6, 7), rnd(3, 16), rnd(-2.5, 3)); }
      C.needsUpdate = true; P.needsUpdate = true; S.conf.visible = true; S.confOn = true;
    },
    _debug: function () { return S; }
  };
  window.HR.Draft = api;
})();
