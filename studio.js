// Hardwood Rise — HR.Studio (v21): the DYNAMITE set, a small broadcast studio in 3D.
// A long curved anchor desk with LED panels in its face and a round show badge at its centre, four analysts seated
// behind it (the game's own sprites, as billboards), a dark slatted back wall with the lit show sign, city-skyline
// windows at the wings and a glossy floor that mirrors all of it. The camera flies in the way the draft-night camera
// does (high on the left, orbiting right and down), then cuts between a wide, two-shots and singles like a TV director.
// dynshow.js runs the script; this module only stages it.
if (typeof window !== 'undefined') { window.HR = window.HR || {}; }

(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  var S = null;
  var PX = 0.036;                                   // metres per sprite pixel (the same as draft night)
  var R = 6.5, ZC = -5.6, HALF = 0.42;              // the desk is a slice of a ring: radius, centre z, half-angle
  var TOP = 0.84, DEPTH = 0.8;                      // desk-top height and depth
  var SEATS = ['tone', 'deac', 'tripp', 'duke'], ANG = { tone: -0.318, deac: -0.106, tripp: 0.106, duke: 0.318 }, SEAT_R = R - DEPTH - 0.12;
  var WALL_Z = -3.4;
  var ORANGE = '#ff7a1a', GOLD = '#ffd23f', RED = '#e3262e', INK = '#0a0b10';

  function T() { return window.THREE; }
  function spr() { return window.HR && window.HR.Sprites; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function arc(theta, r) { return [r * Math.sin(theta), ZC + r * Math.cos(theta)]; }
  function seatOf(w) { var p = arc(ANG[w], SEAT_R); return { x: p[0], z: p[1] }; }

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
  // the spark at the end of the fuse
  function spark(g, x, y, r, t) {
    g.save(); g.translate(x, y); g.globalCompositeOperation = 'lighter';
    var rg = g.createRadialGradient(0, 0, 0, 0, 0, r * 2.2); rg.addColorStop(0, 'rgba(255,240,190,0.95)'); rg.addColorStop(0.35, 'rgba(255,160,40,0.55)'); rg.addColorStop(1, 'rgba(255,90,0,0)');
    g.fillStyle = rg; g.fillRect(-r * 2.4, -r * 2.4, r * 4.8, r * 4.8);
    g.strokeStyle = '#fff6d0'; g.lineCap = 'round';
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4 + (t || 0), l = r * (i % 2 ? 0.75 : 1.25); g.lineWidth = r * 0.16; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke(); }
    g.restore();
  }
  // the show's wordmark: DYNAMITE with a lit fuse running off the last letter
  function wordmark(g, cx, cy, px, t, maxW) {
    g.save();
    txt(g, 'DYNAMITE', cx, cy, px, null, { stroke: 'rgba(255,90,0,0.55)', lw: px * 0.16, glow: 'rgba(255,90,0,0.9)', blur: px * 0.5, sq: 1.08, max: maxW });
    var gr = g.createLinearGradient(0, cy - px * 0.5, 0, cy + px * 0.5); gr.addColorStop(0, '#fff7dc'); gr.addColorStop(0.45, GOLD); gr.addColorStop(1, ORANGE);
    txt(g, 'DYNAMITE', cx, cy, px, gr, { sq: 1.08, max: maxW });
    g.font = 'italic 800 ' + px + 'px "Barlow Condensed","Arial Narrow","Helvetica Neue",Helvetica,Arial,sans-serif';
    var w = Math.min(maxW || 1e9, g.measureText('DYNAMITE').width * (hasBC ? 1 : 0.8) * 1.08), x0 = cx + w / 2 + px * 0.02, y0 = cy - px * 0.3;
    g.strokeStyle = '#c9c2b0'; g.lineWidth = px * 0.05; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.bezierCurveTo(x0 + px * 0.2, y0 - px * 0.05, x0 + px * 0.12, y0 - px * 0.34, x0 + px * 0.34, y0 - px * 0.3); g.stroke();
    spark(g, x0 + px * 0.36, y0 - px * 0.3, px * 0.13, t);
    g.restore();
  }
  function htvMark(g, cx, cy, w, h) {   // the network's oval mark
    g.save();
    g.beginPath(); g.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2); g.fillStyle = '#fbfcff'; g.shadowColor = 'rgba(255,255,255,0.8)'; g.shadowBlur = 24; g.fill(); g.shadowBlur = 0;
    g.lineWidth = h * 0.05; g.strokeStyle = RED; g.beginPath(); g.ellipse(cx, cy, w / 2 - h * 0.07, h / 2 - h * 0.07, 0, 0, Math.PI * 2); g.stroke();
    txt(g, 'HTV', cx - w * 0.07, cy - h * 0.02, h * 0.56, RED, { sq: 1.15 });
    txt(g, 'SPORTS', cx + w * 0.24, cy + h * 0.02, h * 0.17, '#141824', { italic: false, w: 700 });
    g.restore();
  }

  // ------------------------------------------------------------------ canvases for the set
  function deskFaceCanvas() {
    var W = 2048, H = 288, c = mk(W, H), g = c.getContext('2d'), i;
    var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#171a26'); gr.addColorStop(0.5, '#0c0e16'); gr.addColorStop(1, '#06070c');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.035)'; for (i = 0; i < W; i += 32) g.fillRect(i, 0, 2, H);
    // two LED panels, one each side of the centre badge
    [[150, 760], [W - 910, 760]].forEach(function (p) {
      var x = p[0], w = p[1], y = 40, h = H - 84;
      var lg = g.createLinearGradient(x, y, x + w, y + h); lg.addColorStop(0, '#ffe2b8'); lg.addColorStop(0.5, '#fff6e6'); lg.addColorStop(1, '#ffd0a0');
      g.fillStyle = '#000'; g.fillRect(x - 8, y - 8, w + 16, h + 16);
      g.fillStyle = lg; g.fillRect(x, y, w, h);
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.globalAlpha = 0.5; for (i = -2; i < 12; i++) { g.fillStyle = i % 2 ? 'rgba(255,122,26,0.5)' : 'rgba(227,38,46,0.35)'; g.beginPath(); g.moveTo(x + i * 90, y + h); g.lineTo(x + i * 90 + 46, y + h); g.lineTo(x + i * 90 + 150, y); g.lineTo(x + i * 90 + 104, y); g.closePath(); g.fill(); }
      g.globalAlpha = 1; g.restore();
      htvMark(g, x + w / 2, y + h / 2, w * 0.56, h * 0.86);
    });
    // light lines along the top and bottom of the face
    g.fillStyle = '#fff1d6'; g.fillRect(0, 0, W, 7); g.fillStyle = ORANGE; g.fillRect(0, 7, W, 4);
    g.fillStyle = ORANGE; g.fillRect(0, H - 22, W, 5); g.fillStyle = 'rgba(255,122,26,0.25)'; g.fillRect(0, H - 40, W, 18);
    return c;
  }
  function badgeCanvas() {
    var c = mk(512, 512), g = c.getContext('2d');
    g.beginPath(); g.arc(256, 256, 250, 0, Math.PI * 2); g.fillStyle = '#05060a'; g.fill();
    var rg = g.createRadialGradient(256, 220, 20, 256, 256, 250); rg.addColorStop(0, '#3a1206'); rg.addColorStop(0.7, '#150a08'); rg.addColorStop(1, '#07070b');
    g.beginPath(); g.arc(256, 256, 232, 0, Math.PI * 2); g.fillStyle = rg; g.fill();
    g.lineWidth = 12; g.strokeStyle = ORANGE; g.shadowColor = ORANGE; g.shadowBlur = 26; g.beginPath(); g.arc(256, 256, 226, 0, Math.PI * 2); g.stroke(); g.shadowBlur = 0;
    g.lineWidth = 4; g.strokeStyle = GOLD; g.beginPath(); g.arc(256, 256, 206, 0, Math.PI * 2); g.stroke();
    var gr = g.createLinearGradient(0, 120, 0, 360); gr.addColorStop(0, '#fff7dc'); gr.addColorStop(0.5, GOLD); gr.addColorStop(1, ORANGE);
    txt(g, 'D', 236, 246, 300, null, { stroke: 'rgba(255,90,0,0.6)', lw: 26, glow: 'rgba(255,90,0,0.9)', blur: 40 });
    txt(g, 'D', 236, 246, 300, gr);
    g.strokeStyle = '#c9c2b0'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(318, 150); g.bezierCurveTo(350, 140, 340, 96, 378, 100); g.stroke();
    spark(g, 384, 100, 30, 0.3);
    txt(g, 'DYNAMITE', 256, 404, 58, '#fff3d6', { sq: 1.1, max: 300 });
    txt(g, 'ON HTV', 256, 448, 26, ORANGE, { italic: false, w: 700 });
    return c;
  }
  function wallCanvas() {   // dark vertical slats with a warm light washing down them
    var W = 1024, H = 512, c = mk(W, H), g = c.getContext('2d'), x = 0, i = 0;
    g.fillStyle = '#07080c'; g.fillRect(0, 0, W, H);
    while (x < W) {
      var w = 10 + ((i * 7) % 9), sh = 16 + ((i * 13) % 14);
      var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgb(' + (sh + 34) + ',' + (sh + 20) + ',' + (sh + 10) + ')'); gr.addColorStop(0.45, 'rgb(' + (sh + 8) + ',' + (sh + 4) + ',' + (sh + 4) + ')'); gr.addColorStop(1, 'rgb(' + (sh - 4) + ',' + (sh - 5) + ',' + sh + ')');
      g.fillStyle = gr; g.fillRect(x, 0, w, H);
      g.fillStyle = 'rgba(255,200,150,0.06)'; g.fillRect(x, 0, 1, H);
      x += w + 4; i++;
    }
    var wash = g.createRadialGradient(W / 2, H * 0.3, 20, W / 2, H * 0.3, W * 0.55); wash.addColorStop(0, 'rgba(255,120,30,0.34)'); wash.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = wash; g.fillRect(0, 0, W, H);
    return c;
  }
  function skylineCanvas(seed) {   // the city at dusk through the studio windows
    var W = 512, H = 512, c = mk(W, H), g = c.getContext('2d'), s = seed || 1, r = function () { s = (s * 16807) % 2147483647; return (s & 0xffff) / 0xffff; }, i, j;
    var sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0a1230'); sky.addColorStop(0.5, '#27407e'); sky.addColorStop(0.78, '#c7683c'); sky.addColorStop(1, '#f0a050');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (var layer = 0; layer < 3; layer++) {
      var base = ['#1a2750', '#101a38', '#070b1a'][layer], x = -10;
      while (x < W) {
        var bw = 26 + r() * 46, bh = (layer === 0 ? 120 : layer === 1 ? 190 : 250) * (0.45 + r() * 0.75);
        g.fillStyle = base; g.fillRect(x, H - bh, bw, bh);
        if (r() < 0.3) g.fillRect(x + bw * 0.4, H - bh - 18, 3, 18);
        for (i = x + 4; i < x + bw - 4; i += 7) for (j = H - bh + 6; j < H - 6; j += 9) if (r() < (layer === 2 ? 0.42 : 0.28)) { g.fillStyle = r() < 0.75 ? 'rgba(255,214,140,' + (0.45 + r() * 0.5) + ')' : 'rgba(170,215,255,0.8)'; g.fillRect(i, j, 3, 4); }
        x += bw + 2 + r() * 8;
      }
    }
    // mullions
    g.fillStyle = '#05060a'; g.fillRect(0, 0, W, 12); g.fillRect(0, H - 12, W, 12); g.fillRect(0, 0, 12, H); g.fillRect(W - 12, 0, 12, H);
    for (i = 1; i < 3; i++) g.fillRect(i * W / 3 - 5, 0, 10, H);
    g.fillRect(0, H * 0.34, W, 8);
    return c;
  }
  function glowTex(col) {
    var c = mk(128, 128), g = c.getContext('2d'), rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, col); rg.addColorStop(0.3, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.9; g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    var t = new (T().CanvasTexture)(c); return t;
  }
  function drawSign(t) {
    var g = S.sg, W = 1024, H = 320;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(6,6,10,0.92)'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,122,26,0.9)'; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16);
    wordmark(g, W / 2 - 30, 128, 190, t * 1.4, 800);
    // the edition, under a hairline
    g.fillStyle = 'rgba(255,210,63,0.7)'; g.fillRect(170, 226, W - 340, 3);
    txt(g, S.sub || 'ON HTV', W / 2, 270, 48, '#fff3d6', { italic: false, w: 700, sq: 1.15, max: 640 });
    S.signTex.needsUpdate = true;
  }

  // ------------------------------------------------------------------ the set
  function build() {
    var TH = T(), sc = new TH.Scene(), i;
    sc.background = new TH.Color(0x030305);
    sc.fog = new TH.FogExp2(0x050408, 0.02);
    S.scene = sc;
    var basic = function (o) { return new TH.MeshBasicMaterial(o); };
    var amb = new TH.AmbientLight(0xffe6cc, 0.95); sc.add(amb);
    var key = new TH.DirectionalLight(0xffffff, 0.75); key.position.set(1.5, 7, 8); sc.add(key);
    var mirror = new TH.Group(); mirror.scale.y = -1; S.mirror = mirror;
    var both = function (m) { sc.add(m); var c = m.clone(); mirror.add(c); return m; };
    var lin = function (tex) { tex.minFilter = TH.LinearFilter; tex.generateMipmaps = false; return tex; };

    // -- the back wall, its sign and the wings
    var wallT = lin(new TH.CanvasTexture(wallCanvas())); wallT.wrapS = TH.RepeatWrapping; wallT.repeat.x = 2;
    both(new TH.Mesh(new TH.PlaneGeometry(15, 6.4), basic({ map: wallT }))).position.set(0, 3.2, WALL_Z);
    mirror.children[mirror.children.length - 1].position.set(0, 3.2, WALL_Z);
    S.sc2 = mk(1024, 320); S.sg = S.sc2.getContext('2d'); S.signTex = lin(new TH.CanvasTexture(S.sc2));
    var sign = new TH.Mesh(new TH.PlaneGeometry(5.6, 1.75), basic({ map: S.signTex, fog: false })); sign.position.set(0, 3.55, WALL_Z + 0.08); sc.add(sign);
    var sign2 = sign.clone(); mirror.add(sign2); S.sign = sign; S.sign2 = sign2;
    // v21d: the back TV. A bigger screen over the sign that the show's graphics go up on (the sign comes back after)
    S.tvC = mk(1024, 488); S.tvT = lin(new TH.CanvasTexture(S.tvC));
    var tv = new TH.Mesh(new TH.PlaneGeometry(6.3, 3.0), basic({ map: S.tvT, fog: false, transparent: true, opacity: 1 })); tv.position.set(0, 3.88, WALL_Z + 0.12); tv.visible = false; sc.add(tv);
    var tv2 = tv.clone(); tv2.visible = false; mirror.add(tv2); S.tv = tv; S.tv2 = tv2; S.tvK = 0; S.tvOn = false;
    var halo = new TH.Sprite(new TH.SpriteMaterial({ map: glowTex('rgba(255,110,20,0.55)'), blending: TH.AdditiveBlending, depthWrite: false, fog: false })); halo.scale.set(9, 4.2, 1); halo.position.set(0, 3.5, WALL_Z + 0.04); sc.add(halo); S.halo = halo;
    // skyline windows, angled in at the wings
    [-1, 1].forEach(function (s) {
      var wt = lin(new TH.CanvasTexture(skylineCanvas(s < 0 ? 11 : 37)));
      var w = new TH.Mesh(new TH.PlaneGeometry(4.6, 4.6), basic({ map: wt, fog: false })); w.position.set(s * 5.25, 2.55, WALL_Z + 1.3); w.rotation.y = -s * 0.6; sc.add(w); mirror.add(w.clone());
      var frame = new TH.Mesh(new TH.BoxGeometry(5.0, 6.4, 0.2), basic({ color: 0x08090d })); frame.position.set(s * 5.32, 3.2, WALL_Z + 1.21); frame.rotation.y = -s * 0.6; sc.add(frame);
      // a column with a light strip between the wall and each window
      var colm = new TH.Mesh(new TH.BoxGeometry(0.5, 6.4, 0.5), basic({ color: 0x0b0c12 })); colm.position.set(s * 3.45, 3.2, WALL_Z + 0.3); sc.add(colm);
      var strip = new TH.Mesh(new TH.PlaneGeometry(0.07, 5.6), basic({ color: 0xff8a2a, fog: false })); strip.position.set(s * 3.45, 3.0, WALL_Z + 0.56); sc.add(strip); mirror.add(strip.clone());
      // outer returns, so the set closes at the sides
      var ret = new TH.Mesh(new TH.PlaneGeometry(5, 6.4), basic({ map: wallT })); ret.position.set(s * 8.1, 3.2, 1.4); ret.rotation.y = -s * 1.25; sc.add(ret);
    });
    // header and the lights hung from it
    var head = new TH.Mesh(new TH.BoxGeometry(17, 0.5, 1.2), basic({ color: 0x060609 })); head.position.set(0, 5.6, WALL_Z + 0.9); sc.add(head);
    S.glowW = glowTex('rgba(255,236,200,1)');
    S.cans = [];
    for (i = 0; i < 9; i++) {
      var lx = -5.6 + i * 1.4, can = new TH.Mesh(new TH.CylinderGeometry(0.09, 0.12, 0.22, 10), basic({ color: 0x15161c })); can.position.set(lx, 5.3, WALL_Z + 1.3); sc.add(can);
      var gl = new TH.Sprite(new TH.SpriteMaterial({ map: S.glowW, color: i % 2 ? 0xffd9a8 : 0xffffff, blending: TH.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.8 })); gl.scale.set(0.9, 0.9, 1); gl.position.set(lx, 5.16, WALL_Z + 1.34); sc.add(gl); S.cans.push(gl);
    }

    // -- the floor: glossy black, with the set mirrored under it and light lines following the desk
    sc.add(mirror);
    var floor = new TH.Mesh(new TH.PlaneGeometry(60, 60), basic({ color: 0x06060a, transparent: true, opacity: 0.87 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 4); floor.renderOrder = 2; sc.add(floor);
    var ringLine = function (r, w, col, op) { var m = new TH.Mesh(new TH.RingGeometry(r, r + w, 96, 1, Math.PI / 2 - 0.62, 1.24), basic({ color: col, transparent: true, opacity: op, blending: TH.AdditiveBlending, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI; m.position.set(0, 0.012, ZC); m.renderOrder = 3; sc.add(m); return m; };
    // RingGeometry lies in XY; turned flat, its angle 90deg points down the +z axis after the half turn below
    S.lines = [ringLine(R + 0.5, 0.05, 0xffb060, 0.9), ringLine(R + 1.5, 0.035, 0xff7a1a, 0.5), ringLine(R + 2.7, 0.03, 0xff7a1a, 0.28)];
    var pool = new TH.Mesh(new TH.PlaneGeometry(9, 4), basic({ map: glowTex('rgba(255,150,60,0.5)'), transparent: true, opacity: 0.5, blending: TH.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.014, 1.9); pool.renderOrder = 3; sc.add(pool);
    // a riser under the desk
    var riser = new TH.Mesh(new TH.CylinderGeometry(R + 0.35, R + 0.35, 0.1, 64, 1, false, -HALF - 0.1, 2 * HALF + 0.2), basic({ color: 0x0c0d13 })); riser.position.set(0, 0.05, ZC); sc.add(riser);

    // -- the desk
    var desk = new TH.Group(); desk.position.set(0, 0.1, ZC);
    var faceT = lin(new TH.CanvasTexture(deskFaceCanvas()));
    var face = new TH.Mesh(new TH.CylinderGeometry(R, R, TOP - 0.06, 64, 1, true, -HALF, 2 * HALF), basic({ map: faceT, fog: false })); face.position.y = (TOP - 0.06) / 2; desk.add(face);
    var topM = basic({ color: 0xf1f3f8 });
    var top = new TH.Mesh(new TH.RingGeometry(R - DEPTH, R + 0.07, 64, 1, Math.PI / 2 - HALF - 0.012, 2 * HALF + 0.024), topM); top.rotation.x = -Math.PI / 2; top.rotation.z = Math.PI; top.position.y = TOP; desk.add(top);
    var lip = new TH.Mesh(new TH.CylinderGeometry(R + 0.07, R + 0.07, 0.07, 64, 1, true, -HALF - 0.012, 2 * HALF + 0.024), basic({ color: 0xd9dde8 })); lip.position.y = TOP - 0.035; desk.add(lip);
    var inner = new TH.Mesh(new TH.CylinderGeometry(R - DEPTH, R - DEPTH, TOP, 64, 1, true, -HALF, 2 * HALF), basic({ color: 0x0b0c12, side: TH.DoubleSide })); inner.position.y = TOP / 2; desk.add(inner);
    [-1, 1].forEach(function (s) {   // end caps
      var cap = new TH.Mesh(new TH.PlaneGeometry(DEPTH + 0.07, TOP), basic({ color: 0x10121a, side: TH.DoubleSide })); var p = arc(s * HALF, R - DEPTH / 2 + 0.035);
      cap.position.set(p[0], TOP / 2, p[1] - ZC); cap.rotation.y = s * HALF + Math.PI / 2; desk.add(cap);
    });
    sc.add(desk);
    var dm = new TH.Group(); dm.position.set(0, -0.1, ZC); dm.scale.y = -1; dm.add(face.clone()); sc.add(dm); S.deskMirror = dm;
    // the round show badge at the centre of the face
    var badgeT = lin(new TH.CanvasTexture(badgeCanvas()));
    var badge = new TH.Mesh(new TH.CircleGeometry(0.5, 48), basic({ map: badgeT, transparent: true, fog: false })); badge.position.set(0, 0.6, ZC + R + 0.09); sc.add(badge);
    var badgeBack = new TH.Mesh(new TH.CylinderGeometry(0.52, 0.52, 0.08, 40), basic({ color: 0x050507 })); badgeBack.rotation.x = Math.PI / 2; badgeBack.position.set(0, 0.6, ZC + R + 0.04); sc.add(badgeBack);
    var b2 = badge.clone(); b2.position.y = -0.6; b2.scale.y = -1; sc.add(b2);
    // things on the desk: a laptop, mugs, papers, slim mics
    var lam = function (c) { return new TH.MeshLambertMaterial({ color: c }); };
    var put = function (m, theta, r, y, ry) { var p = arc(theta, r); m.position.set(p[0], 0.1 + TOP + y, p[1]); m.rotation.y = theta + (ry || 0); sc.add(m); return m; };
    SEATS.forEach(function (w, k) {
      var a = ANG[w];
      put(new TH.Mesh(new TH.CylinderGeometry(0.045, 0.04, 0.1, 12), lam(0xf4f1ea)), a + 0.055, R - 0.3, 0.05);
      put(new TH.Mesh(new TH.CylinderGeometry(0.047, 0.047, 0.03, 12), lam(k % 2 ? 0xe3262e : 0xff7a1a)), a + 0.055, R - 0.3, 0.05);
      var paper = put(new TH.Mesh(new TH.BoxGeometry(0.24, 0.008, 0.32), lam(0xfafafa)), a - 0.03, R - 0.36, 0.006, (k - 1.5) * 0.12);
      if (k !== 1) put(new TH.Mesh(new TH.BoxGeometry(0.22, 0.006, 0.3), lam(0xe9ecf4)), a - 0.05, R - 0.33, 0.014, 0.3 - k * 0.2);
      // a slim gooseneck mic
      var mic = put(new TH.Mesh(new TH.CylinderGeometry(0.008, 0.008, 0.2, 6), lam(0x16171d)), a, R - 0.52, 0.1); mic.rotation.x = -0.5;
      put(new TH.Mesh(new TH.SphereGeometry(0.022, 8, 6), lam(0x0c0c10)), a, R - 0.57, 0.19);
      void paper;
    });
    // Deacon's laptop, open toward him
    var LA = -HALF + 0.035, lapBase = put(new TH.Mesh(new TH.BoxGeometry(0.34, 0.016, 0.24), lam(0x2a2d38)), LA, R - 0.4, 0.01, 0.5);
    var lid = new TH.Mesh(new TH.BoxGeometry(0.34, 0.23, 0.012), lam(0x23252f)); var lp = arc(LA + 0.012, R - 0.29); lid.position.set(lp[0], 0.1 + TOP + 0.12, lp[1]); lid.rotation.order = 'YXZ'; lid.rotation.y = LA + 0.5; lid.rotation.x = 0.28; sc.add(lid);
    var lgT = lin(new TH.CanvasTexture((function () { var c = mk(128, 128), g = c.getContext('2d'); g.clearRect(0, 0, 128, 128); spark(g, 64, 64, 26, 0.2); return c; })()));
    var lg = new TH.Mesh(new TH.PlaneGeometry(0.12, 0.12), basic({ map: lgT, transparent: true, fog: false })); var lq = arc(LA + 0.0135, R - 0.283); lg.position.set(lq[0], 0.1 + TOP + 0.125, lq[1]); lg.rotation.order = 'YXZ'; lg.rotation.y = LA + 0.5; lg.rotation.x = 0.28; sc.add(lg);
    void lapBase;

    // -- the studio floor in front of the set: two cameras on pedestals with their tally lights
    S.tallies = [];
    [[-3.9, 7.6], [4.3, 7.0]].forEach(function (cp, k) {
      var rig = new TH.Group(), gear = basic({ color: 0x101116 }), gearD = basic({ color: 0x08080b });
      var ped = new TH.Mesh(new TH.CylinderGeometry(0.09, 0.3, 1.25, 10), gearD); ped.position.y = 0.62; rig.add(ped);
      var body = new TH.Mesh(new TH.BoxGeometry(0.42, 0.4, 0.8), gear); body.position.set(0, 1.5, 0); rig.add(body);
      var lens = new TH.Mesh(new TH.CylinderGeometry(0.13, 0.16, 0.36, 12), gearD); lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.5, -0.56); rig.add(lens);
      var prom = new TH.Mesh(new TH.BoxGeometry(0.62, 0.46, 0.05), gearD); prom.position.set(0, 1.56, -0.74); rig.add(prom);
      var tl = new TH.Sprite(new TH.SpriteMaterial({ map: glowTex('rgba(255,40,40,1)'), blending: TH.AdditiveBlending, depthWrite: false, fog: false })); tl.scale.set(0.26, 0.26, 1); tl.position.set(0, 1.78, 0.38); rig.add(tl); S.tallies.push(tl);
      rig.position.set(cp[0], 0, cp[1]); rig.rotation.y = Math.atan2(cp[0], cp[1] + 0.4) ; sc.add(rig);
      void k;
    });

    // -- the four analysts (the game's own sprites, cropped at the desk)
    S.texOf = new Map();
    S.H = {};
    SEATS.forEach(function (w) {
      var st = seatOf(w), mat = basic({ transparent: true, alphaTest: 0.5, side: TH.DoubleSide, fog: false });
      var gm = new TH.PlaneGeometry(1, 1); gm.translate(0, 0.5, 0);
      var m = new TH.Mesh(gm, mat); m.renderOrder = 1; sc.add(m);
      // the chair back behind him
      var ch = new TH.Mesh(new TH.BoxGeometry(0.62, 0.95, 0.1), basic({ color: 0x0d0e14 })); ch.position.set(st.x, 0.95, st.z - 0.22); ch.rotation.y = ANG[w]; sc.add(ch);
      S.H[w] = { id: w, m: m, x: st.x, z: st.z, mood: 'smile', g: 'rest', side: 'r', talk: false, cone: false, shades: false, gf: 0, gft: 0, mouth: 0, mt: 0, rx: null, rxT: 0, gT: 0, bob: rnd(0, 6), dims: null };
    });
  }

  // ------------------------------------------------------------------ camera
  // a shot: where the camera sits (p), the point that should sit a little above the middle of the frame (t), the
  // narrowest the frame may be at that point (w) and the least height it must show (h).
  function headY(w) { var H = S.H[w]; return 0.1 + TOP - 4 * PX + (H.dims ? (H.dims.headUp - H.dims.hipUp - 8) * PX : 1.1); }
  function shotSpec(name) {
    var a, b;
    // a landscape frame is short: while the back TV is up, tilt up and back out so the TV and the desk both fit
    if (name === 'wide' && S.tvOn && S.aspect > 1.15) return { p: [0.25, 2.5, 9.4], t: [0, 2.95, -0.2], w: 6.3, h: 6.1 };
    if (name === 'wide') return { p: [0.25, 1.9, 8.6], t: [0, 1.45, -0.2], w: 6.3, h: 4.2 };
    if (S.H[name]) { a = S.H[name]; return { p: [a.x * 0.55, headY(name) + 0.12, a.z + 4.4], t: [a.x, headY(name) - 0.1, a.z], w: 2.0, h: 1.55 }; }
    var pair = { left: ['tone', 'deac'], mid: ['deac', 'tripp'], right: ['tripp', 'duke'], tall: ['tone', 'duke'] }[name];
    if (pair && name !== 'tall') { a = S.H[pair[0]]; b = S.H[pair[1]]; var cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2; return { p: [cx * 0.5, 1.72, cz + 5.2], t: [cx, 1.42, cz], w: 2.75, h: 2.0 }; }
    return { p: [0.25, 1.9, 8.6], t: [0, 1.45, -0.2], w: 6.3, h: 4.2 };
  }
  function shotGoal(name) {
    var s = shotSpec(name), w = Math.max(s.w, s.h * S.aspect), fh = w / S.aspect;
    // on a tall (phone) frame the subject rides above the middle: the dialogue sits over the bottom of the picture
    var drop = fh * clamp(0.16 - 0.07 * S.aspect, 0.02, 0.13);
    return { px: s.p[0], py: s.p[1], pz: s.p[2], tx: s.t[0], ty: s.t[1] - drop, tz: s.t[2], w: w };
  }
  function applyCam(c) {
    var cam = S.cam, d = Math.sqrt((c.px - c.tx) * (c.px - c.tx) + (c.py - c.ty) * (c.py - c.ty) + (c.pz - c.tz) * (c.pz - c.tz));
    var h = 2 * Math.atan(c.w / 2 / Math.max(0.5, d)), v = 2 * Math.atan(Math.tan(h / 2) / S.aspect);
    cam.fov = clamp(v * 180 / Math.PI, 8, 100); cam.aspect = S.aspect; cam.updateProjectionMatrix();
    cam.position.set(c.px, c.py, c.pz); cam.lookAt(c.tx, c.ty, c.tz);
  }
  // the opening move, as on draft night: high on the left, orbiting right and down, settling on the wide shot
  function introCam(u) {
    var g = shotGoal('wide'), e = smooth(u), e2 = 1 - Math.pow(1 - u, 2.2);
    var az1 = Math.atan2(g.px - g.tx, g.pz - g.tz), d1 = Math.sqrt(Math.pow(g.px - g.tx, 2) + Math.pow(g.pz - g.tz, 2)), el1 = Math.atan2(g.py - g.ty, d1), r1 = Math.sqrt(d1 * d1 + Math.pow(g.py - g.ty, 2));
    var az = lerp(-0.98, az1, e), el = lerp(0.56, el1, e2), r = lerp(15.5, r1, e2);
    var tx = lerp(0.3, g.tx, e), ty = lerp(1.5, g.ty, e), tz = lerp(-0.6, g.tz, e);
    return { px: tx + r * Math.sin(az) * Math.cos(el), py: Math.max(0.5, ty + r * Math.sin(el)), pz: tz + r * Math.cos(az) * Math.cos(el), tx: tx, ty: ty, tz: tz, w: lerp(Math.max(11, g.w * 1.5), g.w, Math.pow(e2, 0.8)) };
  }

  // ------------------------------------------------------------------ mount / loop
  function mount(host, o) {
    unmount();
    var TH = T(); if (!TH || !TH.WebGLRenderer) return api;
    o = o || {};
    var cv = document.createElement('canvas'); cv.className = 'dy-cv'; host.appendChild(cv);
    var rd;
    try { rd = new TH.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { host.removeChild(cv); return api; }
    S = { cv: cv, host: host, rd: rd, t: 0, last: 0, raf: 0, aspect: 1, w: 0, h: 0, sub: o.sub || '', camC: null, shot: 'wide', intro: null, camRate: 1.6, signT: 9, creep: 0, manual: !!o.manual };
    checkFont();
    rd.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    S.cam = new TH.PerspectiveCamera(40, 1, 0.1, 200);
    build();
    var SP = spr(); SEATS.forEach(function (w) { try { S.H[w].dims = SP.analystDims(w); } catch (e) { S.H[w].dims = null; } });
    if (o.cone && S.H[o.cone]) S.H[o.cone].cone = true;
    // v23g a host can start the show already in a state: Tripp in shades, leaned back; Duke mid-laugh
    if (o.shades && S.H[o.shades]) S.H[o.shades].shades = true;
    if (o.jersey) Object.keys(o.jersey).forEach(function (w) { if (S.H[w]) S.H[w].jersey = o.jersey[w]; });   // v27 Duke in his old jersey
    if (o.pose) Object.keys(o.pose).forEach(function (w) { var a = S.H[w], q = o.pose[w]; if (!a) return; if (q.g) a.g = q.g; if (q.mood) a.mood = q.mood; if (q.rx) { a.rx = q.rx; a.rxT = q.rxT || 6; } });
    resize();
    S.camC = o.still ? shotGoal('wide') : introCam(0);
    drawSign(0);
    if (!S.manual) { var loop = function (ts) { if (!S || S.cv !== cv) return; S.raf = requestAnimationFrame(loop); tick(ts); }; S.raf = requestAnimationFrame(loop); }
    return api;
  }
  function unmount() {
    if (!S) return;
    cancelAnimationFrame(S.raf);
    try { S.scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); var m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(function (x) { if (x.map) x.map.dispose(); x.dispose(); }); }); S.texOf.forEach(function (t) { t.dispose(); }); S.rd.dispose(); } catch (e) {}
    if (S.cv && S.cv.parentNode) S.cv.parentNode.removeChild(S.cv);
    S = null;
  }
  function resize() {
    var w = S.host.clientWidth | 0, h = S.host.clientHeight | 0;
    if (w < 2 || h < 2 || (w === S.w && h === S.h)) return;
    S.w = w; S.h = h; S.aspect = w / h; S.rd.setSize(w, h, false);
  }
  var LAUGH_T = { tone: 0.15, duke: 0.105 };   // v23: half a bounce: Tone booms slow, Duke cackles fast
  var G_RATE = { point: 0.34, count: 0.3, chop: 0.22, wide: 0.4, shrug: 0.5, up: 0.24, palm: 0.4, slam: 0.2, wave: 0.24 };
  function tick(ts, fixedDt) {
    var TH = T(), dt = fixedDt != null ? fixedDt : (S.last ? Math.min(0.05, (ts - S.last) / 1000) : 0.016); S.last = ts; S.t += dt;
    resize();
    // camera
    if (S.intro) {
      var I = S.intro; I.u = Math.min(1, I.u + dt / I.dur);
      S.camC = introCam(I.u);
      if (I.u >= 1) { S.intro = null; S.creep = 0; I.done(); }
    } else {
      var G = shotGoal(S.shot), C = S.camC, k = 1 - Math.exp(-dt * S.camRate);
      S.creep = Math.min(1, S.creep + dt / 9);
      G.w *= 1 - 0.055 * S.creep;     // every shot pushes in very slowly, so the picture is never dead still
      ['px', 'py', 'pz', 'tx', 'ty', 'tz', 'w'].forEach(function (key) { C[key] += (G[key] - C[key]) * k; });
    }
    var c = S.camC, sway = S.intro ? 0 : clamp(c.w / 6, 0.15, 1);
    applyCam({ px: c.px + Math.sin(S.t * 0.29) * 0.05 * sway, py: c.py + Math.sin(S.t * 0.21 + 1) * 0.025 * sway, pz: c.pz, tx: c.tx, ty: c.ty, tz: c.tz, w: c.w });
    // the analysts
    var SP = spr();
    SEATS.forEach(function (w) {
      var a = S.H[w];
      var rate = G_RATE[a.g]; if (rate) { a.gft += dt; if (a.gft >= rate) { a.gft = 0; a.gf ^= 1; } } else a.gf = 0;
      if (a.gT > 0) { a.gT -= dt; if (a.gT <= 0) { a.g = 'rest'; a.gf = 0; } }
      if (a.rxT > 0) { a.rxT -= dt; if (a.rxT <= 0) a.rx = null; }
      var mood = a.sleep ? 'sleep' : a.talk ? a.mood : (a.rx || a.mood), open = 0;   // v27 a man asleep stays asleep, whatever the desk is doing
      if (a.sleep) { a.lOn = false; a.mt -= dt; if (a.mt <= 0) { a.mouth ^= 1; a.mt = a.mouth ? (a.talk ? 0.7 : 1.3) : (a.talk ? 0.5 : 1.1); } open = a.mouth; }   // v27 slow, heavy breathing (a snore is a longer one)
      else if (a.talk) { a.lOn = false; a.mt -= dt; if (a.mt <= 0) { a.mouth ^= 1; a.mt = a.mouth ? rnd(0.07, 0.13) : rnd(0.05, 0.11); } open = a.mouth; }
      else if (mood === 'laugh') {
        // v23: each time the mouth pops open is one "ha", and the show plays it (onLaugh) right then
        if (!a.lOn) { a.lOn = true; a.lN = 0; a.mouth = 0; a.mt = 0; }
        a.mt -= dt; if (a.mt <= 0) { a.mouth ^= 1; a.mt = LAUGH_T[w] || 0.13; if (a.mouth && S.onLaugh) { try { S.onLaugh(w, a.lN++); } catch (e) { /* sound is optional */ } } }
        open = a.mouth;
      }
      else { a.mouth = 0; a.lOn = false; }
      var cv = null;
      if (SP && SP.analyst) { try { cv = SP.analyst(w, { mood: mood, g: a.g, f: a.gf, talk: !!open, side: a.side, cone: a.cone, shades: a.shades, jersey: a.jersey || null }); } catch (e) { cv = null; } }
      a.m.visible = !!cv; if (!cv) return;
      var d = a.dims || { w: cv.width, h: cv.height, hipUp: 24 };
      var keep = Math.min(cv.height, cv.height - d.hipUp + 9), tx = S.texOf.get(cv);     // rows of the sprite that show: from the top to just under the desk top
      if (!tx) { tx = new TH.CanvasTexture(cv); tx.magFilter = TH.NearestFilter; tx.minFilter = TH.LinearFilter; tx.generateMipmaps = false; tx.repeat.set(1, keep / cv.height); tx.offset.set(0, 1 - keep / cv.height); S.texOf.set(cv, tx); }
      if (a.m.material.map !== tx) { a.m.material.map = tx; a.m.material.needsUpdate = true; }
      var bob = Math.sin(S.t * 1.1 + a.bob) * 0.006;
      a.m.scale.set(cv.width * PX, keep * PX, 1);
      a.m.position.set(a.x, 0.1 + TOP - 4 * PX - 9 * PX + bob, a.z);
      a.m.rotation.y = Math.atan2(S.cam.position.x - a.x, S.cam.position.z - a.z) * 0.85;
    });
    // lights
    S.tallies.forEach(function (tl, i) { tl.material.opacity = 0.55 + 0.45 * Math.sin(S.t * 4 + i * 2); });
    S.cans.forEach(function (gl, i) { gl.material.opacity = 0.72 + 0.1 * Math.sin(S.t * 0.7 + i); });
    S.halo.material.opacity = 0.75 + 0.2 * Math.sin(S.t * 1.3);
    S.lines.forEach(function (m, i) { m.material.opacity = [0.9, 0.5, 0.28][i] * (0.8 + 0.2 * Math.sin(S.t * 1.1 - i * 0.9)); });
    // the back TV switching on and off (a quick vertical open, like an old set)
    var tvGoal = S.tvOn ? 1 : 0;
    if (S.tvK !== tvGoal) {
      S.tvK = tvGoal > S.tvK ? Math.min(1, S.tvK + dt / 0.24) : Math.max(0, S.tvK - dt / 0.18);
      var e = S.tvK * S.tvK * (3 - 2 * S.tvK);
      S.tv.visible = S.tv2.visible = S.tvK > 0.001; S.tv.scale.set(1, Math.max(0.02, e), 1); S.tv2.scale.copy(S.tv.scale);
      S.sign.visible = S.sign2.visible = S.tvK < 0.6;
    }
    if (S.tvOn && S.tvDraw && S.tvDraw.live) { S.tvLT = (S.tvLT || 0) + dt; if (S.tvLT > 0.1) { S.tvLT = 0; paintTV(); } }
    S.signT += dt; if (S.signT > 0.12) { S.signT = 0; if (!hasBC && (S.t | 0) % 2 === 0) checkFont(); drawSign(S.t); }
    S.rd.render(S.scene, S.cam);
  }

  function paintTV() {
    var g = S.tvC.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S.tvC.width, S.tvC.height);
    try { S.tvDraw(g, S.tvC.width, S.tvC.height, S.t || 0); } catch (e) { if (window.console) console.warn('studio tv', e); }
    S.tvT.needsUpdate = true;
  }
  // ------------------------------------------------------------------ the API dynshow.js drives
  var api = {
    SEATS: SEATS,
    mount: mount, unmount: unmount,
    mounted: function () { return !!S; },
    // the opening camera move. Resolves when the camera has settled (or at once when skipped).
    intro: function (dur) { return new Promise(function (res) { if (!S) return res(); S.shot = 'wide'; S.intro = { u: 0, dur: dur || 9, done: res }; }); },
    skipIntro: function () { if (S && S.intro) S.intro.u = Math.max(S.intro.u, 0.985); },
    introLeft: function () { return S && S.intro ? (1 - S.intro.u) * S.intro.dur : 0; },
    // name: wide | left | mid | right | tone | deac | tripp | duke. cut: jump there like a TV cut (otherwise the camera travels)
    shot: function (name, cut, rate) { if (!S) return; var same = S.shot === name; S.shot = name; S.camRate = rate || 1.6; if (!same) S.creep = 0; if (cut && !S.intro && !same) S.camC = shotGoal(name); },
    shotName: function () { return S ? S.shot : null; },
    // who is speaking (their mouth moves); null for nobody
    talk: function (who) { if (!S) return; SEATS.forEach(function (w) { S.H[w].talk = w === who; }); },
    // set an analyst's face and gesture. o = { mood, g, to: the co-host he turns the gesture toward, hold: seconds before the hands go back to the desk }
    set: function (who, o) {
      if (!S || !S.H[who]) return; var a = S.H[who]; o = o || {};
      if (o.mood) a.mood = o.mood;
      if (o.g) { if (a.g !== o.g) { a.gf = 0; a.gft = 0; } a.g = o.g; a.gT = o.hold || 0; }
      if (o.to && S.H[o.to]) a.side = SEATS.indexOf(o.to) < SEATS.indexOf(who) ? 'l' : 'r';
      else if (o.g) a.side = SEATS.indexOf(who) < 2 ? 'r' : 'l';
    },
    // a passing reaction on a listener's face
    react: function (who, mood, secs) { if (!S || !S.H[who]) return; var a = S.H[who]; if (a.sleep) return; if (mood === 'laugh' && a.rx !== 'laugh') a.lOn = false; a.rx = mood; a.rxT = secs || 2.2; },
    // v23: fn(who, n) on every "ha" of a laugh (n counts from 0 for each new laugh)
    onLaugh: function (fn) { if (S) S.onLaugh = fn || null; },
    rest: function (who) { if (!S) return; (who ? [who] : SEATS).forEach(function (w) { var a = S.H[w]; a.g = a.sleep ? 'lean' : a.shades ? 'chill' : 'rest'; a.gf = 0; a.gT = 0; }); },
    // v27 dozing off at the desk (head down, eyes shut, breathing through his mouth); null wakes everybody
    sleep: function (who) { if (!S) return; SEATS.forEach(function (w) { var a = S.H[w], on = w === who; if (a.sleep && !on) { a.g = 'rest'; a.mouth = 0; } a.sleep = on; if (on) { a.g = 'lean'; a.rx = null; a.rxT = 0; } }); },
    asleep: function () { if (!S) return null; var z = null; SEATS.forEach(function (w) { if (S.H[w].sleep) z = w; }); return z; },
    jersey: function (who, j) { if (S && S.H[who]) S.H[who].jersey = j || null; },   // v23g the man in shades stays leaned back
    shades: function (who) { if (!S) return; SEATS.forEach(function (w) { S.H[w].shades = w === who; }); },
    cone: function (who) { if (!S) return; SEATS.forEach(function (w) { S.H[w].cone = w === who; }); },
    sub: function (s) { if (S) { S.sub = s || ''; S.signT = 9; } },
    // the back TV: draw(g, W, H, t) paints it (draw.live = repaint ten times a second); null puts the sign back
    tv: function (draw) {
      if (!S) return;
      if (!draw) { S.tvOn = false; S.tvDraw = null; return; }
      S.tvDraw = draw; paintTV();
      if (S.tvOn) { S.tvK = Math.min(S.tvK, 0.35); }   // a new graphic: a quick flicker through
      S.tvOn = true;
    },
    tvRepaint: function () { if (S && S.tvDraw) paintTV(); },
    // where an analyst's head is on screen (0..1 of the host), for anything the page wants to pin to him
    screenOf: function (who) { if (!S || !S.H[who]) return null; var a = S.H[who], v = new (T().Vector3)(a.x, headY(who), a.z); v.project(S.cam); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 }; },
    // test hooks: step the clock by hand and draw one frame
    _step: function (dt) { if (S) tick(S.last + dt * 1000, dt); },
    _debug: function () { return S; }
  };
  window.HR.Studio = api;
})();
