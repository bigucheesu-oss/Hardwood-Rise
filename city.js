// Hardwood Rise — v35 HR.City (Shine): the CITY tab's two places, the bank and the agency.
// Each is a small 3D room of its own (the way draft night, DYNAMITE and the arrival cinematic have theirs), seen from your
// own eyes: the camera stands at YOUR eye height (a 5'9" guard barely sees over the bank counter, a seven-footer looks
// down at the teller). The game's pixel sprites stand in the rooms as billboards.
//   THE BANK    First Hardwood Trust: green-and-cream marble floor that mirrors the room, gold trim, columns, a coffered
//               ceiling, chandeliers, brass teller windows, green banker's lamps, the vault glowing behind the teller.
//               The teller gives you a loan (money.js terms, shown in full before you sign), shows you your contract as
//               you know it, and takes repayments.
//   THE AGENCY  A glass-walled sports management office: oak floor, a skyline behind floor-to-ceiling windows, a meeting
//               room behind glass, an open office of people at their screens, a receptionist in a suit with her hair in a
//               bun. The agency explains what an agent does and lists every agent: portrait, Contracts and Negotiation out
//               of 10, the annual fee. Hiring one changes what you know about your contract (never the contract itself).
// First visits have their own lines: shorter than 6'0" and The Chosen One (st.player.origin === 'c_chosen') get theirs.
// Nothing about money is decided here: every number comes from money.js (HR.Money) and every change goes through it.
//
// HR.City.open(kind, ctx) -> { promise }   kind 'bank' | 'agency'; ctx = { app, Snd, state, save, toast, music }
// HR.City.thumb(kind, team) -> data URL    the pixel-art pictures on the CITY tab ('skyline', 'bank', 'agency')
// HR.City.lines(st, kind) -> the first-visit dialogue a player would get (for tests)
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  function TH() { return window.THREE; }
  function SP() { return HR.Sprites; }
  function MN() { return HR.Money; }

  // ------------------------------------------------------------------ small helpers
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function smoother(t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function usd(n) { return MN() ? MN().usd(n) : '$' + Math.round(n || 0).toLocaleString('en-US'); }
  function usdS(n) { return MN() ? MN().usdShort(n) : usd(n); }
  function hexN(h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ''); return m ? parseInt(m[1], 16) : 0x888888; }
  function rgbOf(h) { var n = hexN(h); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mixHex(a, b, t) { var A = rgbOf(a), B = rgbOf(b); return '#' + [0, 1, 2].map(function (i) { var v = Math.round(lerp(A[i], B[i], t)); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }

  // ------------------------------------------------------------------ the renderer and its post pass
  // The room is drawn into a multisampled target, then one pass adds bloom (the chandeliers and lamps glow), a soft
  // highlight shoulder, the place's grade, a vignette and a little grain. A fade to black/white for the doors.
  var R = null;
  var FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function gfxInit(canvas) {
    var T = TH(); if (!T) return null;
    var rd;
    try { rd = new T.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { return null; }
    if (!rd || !rd.getContext()) return null;
    rd.setPixelRatio(1);
    rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFSoftShadowMap;
    R = { rd: rd, w: 0, h: 0, pr: 1, gl2: !!(rd.capabilities && rd.capabilities.isWebGL2) };
    R.fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    R.fsScene = new T.Scene(); R.fsQuad = new T.Mesh(new T.PlaneGeometry(2, 2), null); R.fsQuad.frustumCulled = false; R.fsScene.add(R.fsQuad);
    R.bright = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: null }, th: { value: 0.7 } }, vertexShader: FS_VERT,
      fragmentShader: 'uniform sampler2D tD; uniform float th; varying vec2 vUv; void main(){ vec3 c = texture2D(tD, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(th, th + 0.3, l), 1.0); }' });
    R.blur = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: null }, dir: { value: new T.Vector2() } }, vertexShader: FS_VERT,
      fragmentShader: 'uniform sampler2D tD; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 c = texture2D(tD, vUv).rgb * 0.2270;' +
        ' c += texture2D(tD, vUv + dir * 1.3846).rgb * 0.3162; c += texture2D(tD, vUv - dir * 1.3846).rgb * 0.3162;' +
        ' c += texture2D(tD, vUv + dir * 3.2308).rgb * 0.0703; c += texture2D(tD, vUv - dir * 3.2308).rgb * 0.0703; gl_FragColor = vec4(c, 1.0); }' });
    R.comp = new T.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { tA: { value: null }, tBl: { value: null }, bloom: { value: 0.6 }, lift: { value: new T.Vector3() }, gain: { value: new T.Vector3(1, 1, 1) }, sat: { value: 1.06 },
        exposure: { value: 1 }, vig: { value: 0.34 }, grain: { value: 0.03 }, time: { value: 0 }, fade: { value: 1 }, fadeCol: { value: new T.Vector3() }, res: { value: new T.Vector2(1, 1) }, blurK: { value: 0 } },
      vertexShader: FS_VERT,
      fragmentShader: [
        'uniform sampler2D tA, tBl; uniform float bloom, sat, exposure, vig, grain, time, fade, blurK; uniform vec3 lift, gain, fadeCol; uniform vec2 res; varying vec2 vUv;',
        'vec3 shoulder(vec3 x){ vec3 t = max(x - 0.76, 0.0); return min(x, vec3(0.76)) + t / (1.0 + t * 2.2); }',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
        'void main(){',
        '  vec2 d = vUv - 0.5; float r2 = dot(d, d); vec2 off = d * r2 * 0.005;',
        '  vec3 c = vec3(texture2D(tA, vUv - off).r, texture2D(tA, vUv).g, texture2D(tA, vUv + off).b);',
        '  vec3 bl = texture2D(tBl, vUv).rgb; c = mix(c, bl * 1.6, blurK);',      // the room goes soft behind a menu
        '  c += bl * bloom;',
        '  c = shoulder(c * exposure);',
        '  c = c * gain + lift * (1.0 - c); float y = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(y), c, sat);',
        '  vec2 q = d; q.x *= res.x / res.y; float v = smoothstep(0.95, 0.25, length(q) * 1.05); c *= mix(1.0 - vig, 1.0, v);',
        '  c += (hash(vUv * res + fract(time * 13.7) * 100.0) - 0.5) * grain;',
        '  c = mix(c, fadeCol, fade);',
        '  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }'
      ].join('\n') });
    return R;
  }
  function rtMake(w, h, msaa) {
    var T = TH(), o = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, depthBuffer: true, stencilBuffer: false };
    if (R.gl2 && T.WebGLMultisampleRenderTarget && msaa) { var m = new T.WebGLMultisampleRenderTarget(w, h, o); m.samples = 4; return m; }
    return new T.WebGLRenderTarget(w, h, o);
  }
  function gfxSize(w, h, pr) {
    if (!R || (w === R.w && h === R.h && pr === R.pr)) return;
    R.w = w; R.h = h; R.pr = pr;
    R.rd.setSize(w, h, false);
    var W = Math.max(8, Math.round(w * pr)), H = Math.max(8, Math.round(h * pr));
    ['rtA', 'bA', 'bB'].forEach(function (k) { if (R[k]) R[k].dispose(); });
    R.rtA = rtMake(W, H, true);
    var bw = Math.max(8, Math.round(W / 4)), bh = Math.max(8, Math.round(H / 4));
    R.bA = rtMake(bw, bh, false); R.bB = rtMake(bw, bh, false);
    R.comp.uniforms.res.value.set(W, H);
  }
  function fsPass(mat, dst) { R.fsQuad.material = mat; R.rd.setRenderTarget(dst); R.rd.render(R.fsScene, R.fsCam); }
  function bloomOf(src, a, b) {
    var u = R.blur.uniforms;
    R.bright.uniforms.tD.value = src.texture; fsPass(R.bright, a);
    u.tD.value = a.texture; u.dir.value.set(1.2 / a.width, 0); fsPass(R.blur, b);
    u.tD.value = b.texture; u.dir.value.set(0, 1.2 / a.height); fsPass(R.blur, a);
    u.tD.value = a.texture; u.dir.value.set(3.0 / a.width, 0); fsPass(R.blur, b);
    u.tD.value = b.texture; u.dir.value.set(0, 3.0 / a.height); fsPass(R.blur, a);
    return a;
  }
  // a soft copy of the whole frame (for the menu backdrop): the bright pass with no threshold, blurred
  function softOf(src, a, b) {
    var th = R.bright.uniforms.th.value; R.bright.uniforms.th.value = -1;
    var r = bloomOf(src, a, b); R.bright.uniforms.th.value = th; return r;
  }
  function gfxFrame(S, fx) {
    var rd = R.rd, U = R.comp.uniforms;
    rd.setRenderTarget(R.rtA); rd.clear(); rd.render(S.scene, S.cam);
    var bl = fx.blurK > 0.01 ? softOf(R.rtA, R.bA, R.bB) : bloomOf(R.rtA, R.bA, R.bB);
    U.tA.value = R.rtA.texture; U.tBl.value = bl.texture;
    var g = S.grade; U.lift.value.set(g.lift[0], g.lift[1], g.lift[2]); U.gain.value.set(g.gain[0], g.gain[1], g.gain[2]); U.sat.value = g.sat; U.exposure.value = g.exp;
    U.bloom.value = fx.blurK > 0.01 ? g.bloom * 0.4 : g.bloom; U.blurK.value = fx.blurK || 0;
    U.time.value = fx.t; U.fade.value = fx.fade || 0; U.fadeCol.value.set(fx.fc ? fx.fc[0] : 0, fx.fc ? fx.fc[1] : 0, fx.fc ? fx.fc[2] : 0); U.vig.value = g.vig;
    fsPass(R.comp, null);
  }
  function gfxDispose() {
    if (!R) return;
    ['rtA', 'bA', 'bB'].forEach(function (k) { if (R[k]) R[k].dispose(); });
    [R.bright, R.blur, R.comp].forEach(function (m) { m.dispose(); });
    try { R.rd.dispose(); if (R.rd.forceContextLoss) R.rd.forceContextLoss(); } catch (e) { /* ignore */ }
    R = null;
  }

  // ------------------------------------------------------------------ materials, meshes, textures
  function col(h) { return new (TH().Color)(h); }
  function std(o) { var T = TH(), m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 }); for (var k in o) { if (k === 'color' || k === 'emissive') m[k].set(o[k]); else m[k] = o[k]; } return m; }
  function bas(o) { var T = TH(), m = new T.MeshBasicMaterial({ color: 0xffffff }); for (var k in o) { if (k === 'color') m[k].set(o[k]); else m[k] = o[k]; } return m; }
  function mesh(geo, mat, x, y, z, parent, cast, recv) {
    var m = new (TH().Mesh)(geo, mat); m.position.set(x || 0, y || 0, z || 0);
    if (cast) m.castShadow = true; if (recv !== false) m.receiveShadow = true;
    if (parent) parent.add(m); return m;
  }
  function boxG(w, h, d) { var g = new (TH().BoxGeometry)(w, h, d); g.translate(0, h / 2, 0); return g; }   // standing on y = 0
  function cylG(r0, r1, h, s) { var g = new (TH().CylinderGeometry)(r0, r1, h, s || 24); g.translate(0, h / 2, 0); return g; }
  function cvTex(c, rep, px) {
    var T = TH(), t = new T.CanvasTexture(c);
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    if (px) { t.magFilter = T.NearestFilter; t.minFilter = T.NearestFilter; t.generateMipmaps = false; }
    else { t.anisotropy = 4; }
    return t;
  }
  var GLOW = null;
  function glowTex() {
    if (GLOW) return GLOW;
    var c = mk(64, 64), g = c.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.25, 'rgba(255,255,255,0.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64); GLOW = cvTex(c); GLOW.userData = { keep: 1 }; return GLOW;
  }
  function glow(parent, color, size, op, x, y, z) {
    var T = TH(), m = new T.SpriteMaterial({ map: glowTex(), color: col(color), transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending });
    var s = new T.Sprite(m); s.scale.set(size, size, 1); s.position.set(x, y, z); parent.add(s); return s;
  }
  // marble: a base colour, soft clouds and a few long veins (drawn once on a canvas, tiled)
  function marbleCanvas(base, cloud, vein, seed, size) {
    size = size || 512;
    var c = mk(size, size), g = c.getContext('2d'), r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, size, size);
    for (var i = 0; i < 60; i++) {
      var x = r() * size, y = r() * size, rad = size * (0.08 + r() * 0.3), rg = g.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, cloud); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.08 + r() * 0.12; g.fillStyle = rg; g.fillRect(0, 0, size, size);
    }
    g.globalAlpha = 1;
    g.strokeStyle = vein; g.lineCap = 'round';
    for (var v = 0; v < 9; v++) {
      var px = r() * size, py = r() * size, ang = r() * Math.PI * 2, w = 0.6 + r() * 1.8;
      g.globalAlpha = 0.25 + r() * 0.45; g.lineWidth = w; g.beginPath(); g.moveTo(px, py);
      for (var k = 0; k < 40; k++) { ang += (r() - 0.5) * 0.7; px += Math.cos(ang) * size * 0.025; py += Math.sin(ang) * size * 0.025; g.lineTo(px, py);
        if (r() < 0.06) { g.stroke(); g.lineWidth = Math.max(0.4, w * (0.4 + r() * 0.6)); g.beginPath(); g.moveTo(px, py); } }
      g.stroke();
    }
    g.globalAlpha = 1;
    return c;
  }
  // the bank floor: big cream marble squares and a dark green marble diamond at every corner, gold lines between
  function bankFloorTex() {
    var S = 1024, c = mk(S, S), g = c.getContext('2d');
    var cream = marbleCanvas('#e9e1cf', 'rgba(205,190,160,1)', 'rgba(150,130,100,1)', 11, 512);
    var green = marbleCanvas('#123326', 'rgba(40,90,70,1)', 'rgba(200,220,200,1)', 23, 256);
    g.drawImage(cream, 0, 0, S / 2, S / 2); g.drawImage(cream, S / 2, 0, S / 2, S / 2); g.drawImage(cream, 0, S / 2, S / 2, S / 2); g.drawImage(cream, S / 2, S / 2, S / 2, S / 2);
    // the green diamonds on the tile corners
    [[0, 0], [S / 2, 0], [S, 0], [0, S / 2], [S / 2, S / 2], [S, S / 2], [0, S], [S / 2, S], [S, S]].forEach(function (p) {
      g.save(); g.translate(p[0], p[1]); g.rotate(Math.PI / 4); g.beginPath(); g.rect(-S * 0.075, -S * 0.075, S * 0.15, S * 0.15); g.clip();
      g.drawImage(green, -S * 0.075, -S * 0.075, S * 0.15, S * 0.15); g.restore();
      g.save(); g.translate(p[0], p[1]); g.rotate(Math.PI / 4); g.strokeStyle = '#c9a24a'; g.lineWidth = 5; g.strokeRect(-S * 0.075, -S * 0.075, S * 0.15, S * 0.15); g.restore();
    });
    g.strokeStyle = '#c9a24a'; g.lineWidth = 4;
    [0, S / 2, S].forEach(function (v) { g.beginPath(); g.moveTo(v, 0); g.lineTo(v, S); g.stroke(); g.beginPath(); g.moveTo(0, v); g.lineTo(S, v); g.stroke(); });
    return c;
  }
  function woodCanvas(base, dark, w, h, seed, planks) {
    var c = mk(w, h), g = c.getContext('2d'), r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    var rows = planks || 1;
    for (var p = 0; p < rows; p++) {
      var y0 = p * h / rows, ph = h / rows, sh = (r() - 0.5) * 0.12;
      g.fillStyle = sh > 0 ? 'rgba(255,255,255,' + sh + ')' : 'rgba(0,0,0,' + (-sh) + ')'; g.fillRect(0, y0, w, ph);
      for (var i = 0; i < 26; i++) { g.strokeStyle = dark; g.globalAlpha = 0.08 + r() * 0.16; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); var yy = y0 + r() * ph; g.moveTo(0, yy);
        for (var x = 0; x <= w; x += w / 12) g.lineTo(x, yy + Math.sin(x * 0.02 + i) * ph * 0.04 + (r() - 0.5) * 2); g.stroke(); }
      g.globalAlpha = 1;
      if (rows > 1) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y0, w, 1.5); var cut = r() * w; g.fillRect(cut, y0, 1.5, ph); }
    }
    return c;
  }
  // big flat words (a sign): gold or plain, any font
  function wordsCanvas(text, o) {
    o = o || {};
    var font = o.font || '700 120px Georgia, "Times New Roman", serif', c = mk(8, 8), g = c.getContext('2d');
    g.font = font; if (o.ls) { try { g.letterSpacing = o.ls; } catch (e) { /* ignore */ } }
    var w = Math.ceil(g.measureText(text).width) + 40 + (o.ls ? parseFloat(o.ls) || 0 : 0), h = o.h || 170;
    c = mk(w, h); g = c.getContext('2d'); g.font = font; g.textBaseline = 'middle'; g.textAlign = 'center';
    if (o.ls) { try { g.letterSpacing = o.ls; } catch (e) { /* ignore */ } }
    if (o.gold) {
      var gr = g.createLinearGradient(0, h * 0.2, 0, h * 0.8);
      gr.addColorStop(0, '#fff3c4'); gr.addColorStop(0.45, '#e2b94a'); gr.addColorStop(0.55, '#b8862a'); gr.addColorStop(1, '#f2d27a');
      g.fillStyle = '#4a3410'; g.fillText(text, w / 2 + 2, h / 2 + 3);
      g.fillStyle = gr;
    } else g.fillStyle = o.color || '#ffffff';
    g.fillText(text, w / 2, h / 2);
    return c;
  }
  function signMesh(text, o, width, parent, x, y, z) {
    var T = TH(), c = wordsCanvas(text, o), t = cvTex(c), hgt = width * c.height / c.width;
    var mt = o.emissive ? bas({ map: t, transparent: true, depthWrite: false, toneMapped: false }) : std({ map: t, transparent: true, metalness: o.gold ? 0.6 : 0, roughness: 0.35, emissive: o.gold ? '#3a2a08' : '#000000' });
    if (o.emissive && o.color) mt.color.set('#ffffff');
    var m = mesh(new T.PlaneGeometry(width, hgt), mt, x, y, z, parent); m.receiveShadow = false; return m;
  }
  // a canvas painted with a city skyline (for windows): daylight or dusk
  function skylineCanvas(w, h, o) {
    o = o || {};
    var c = mk(w, h), g = c.getContext('2d'), r = rng(o.seed || 7);
    var sky = g.createLinearGradient(0, 0, 0, h);
    (o.stops || [[0, '#7fb2e6'], [0.6, '#cfe3f2'], [1, '#f3ead8']]).forEach(function (s) { sky.addColorStop(s[0], s[1]); });
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    if (o.sun) { var sg = g.createRadialGradient(w * o.sun[0], h * o.sun[1], 0, w * o.sun[0], h * o.sun[1], h * 0.5); sg.addColorStop(0, 'rgba(255,240,200,0.9)'); sg.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = sg; g.fillRect(0, 0, w, h); }
    [[0.55, o.far || '#9fb4c8', 0.35], [0.7, o.mid || '#7890a8', 0.55], [0.86, o.near || '#4a5a70', 0.8]].forEach(function (L, li) {
      var x = 0;
      while (x < w) {
        var bw = 20 + r() * 70 * (1 + li * 0.3), bh = h * (0.12 + r() * L[2] * 0.55);
        g.fillStyle = L[1]; g.fillRect(x, h * L[0] - bh + h * 0.2, bw, bh + h);
        if (li === 2) for (var wy = h * L[0] - bh + h * 0.2 + 6; wy < h; wy += 7) for (var wx = x + 4; wx < x + bw - 4; wx += 6) if (r() < (o.lit || 0.25)) { g.fillStyle = o.win || 'rgba(255,240,200,0.5)'; g.fillRect(wx, wy, 3, 3); }
        x += bw + r() * 6;
      }
    });
    if (o.haze) { var hz = g.createLinearGradient(0, h * 0.4, 0, h); hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(1, o.haze); g.fillStyle = hz; g.fillRect(0, 0, w, h); }
    return c;
  }
  function disposeTree(o) {
    var seen = new Set();
    o.traverse(function (x) {
      if (x.geometry) x.geometry.dispose();
      var m = x.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(function (mt) {
        ['map', 'emissiveMap', 'roughnessMap', 'alphaMap'].forEach(function (k) { var t = mt[k]; if (t && !seen.has(t) && !(t.userData && t.userData.keep)) { seen.add(t); t.dispose(); } });
        mt.dispose();
      });
    });
  }
  // the room upside down under a glossy floor (arrival.js does the same for its gym)
  function mirrorOf(world) {
    var m = world.clone(true), cache = new Map(), a = [], b = [];
    m.scale.y = -1;
    world.traverse(function (o) { a.push(o); }); m.traverse(function (o) { b.push(o); });
    b.forEach(function (o, i) {
      o.castShadow = false; o.receiveShadow = false; a[i].userData.twin = o;
      if (!o.material || o.isSprite || o.isPoints) return;
      var mt = o.material; if (Array.isArray(mt)) return;
      var c = cache.get(mt); if (!c) { c = mt.clone(); cache.set(mt, c); }
      o.material = c;
    });
    return m;
  }

  // ------------------------------------------------------------------ the people: the game's sprites as billboards
  var PX = 1.98 / 64;   // metres per sprite pixel (the arena's scale: a 6'6" player stands 1.98 m)
  var BLOB = null;
  function blobTex() {
    if (BLOB) return BLOB;
    var c = mk(64, 64), g = c.getContext('2d'), rg = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    rg.addColorStop(0, 'rgba(0,0,0,0.85)'); rg.addColorStop(0.6, 'rgba(0,0,0,0.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64); BLOB = cvTex(c); BLOB.userData = { keep: 1 }; return BLOB;
  }
  // draw(key) -> canvas. A.key is the current look (pose, face, mouth); textures are cached per key.
  function actor(parent, draw, o) {
    var T = TH(); o = o || {};
    var A = { x: 0, y: 0, z: 0, key: o.key || 'idle', vis: true, tex: {}, draw: draw, sx: 1, sy: 1, rz: 0, face: o.face !== false, ry: 0, tint: col(o.tint || '#ffffff') };
    A.mat = new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, side: T.DoubleSide });
    var g = new T.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    A.m = new T.Mesh(g, A.mat); A.m.renderOrder = 3; A.m.castShadow = !!o.shadow; parent.add(A.m);
    if (o.shadow) A.m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, alphaTest: 0.5 });
    if (o.blob !== false) {
      A.blob = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: o.blobOp || 0.45 }));
      A.blob.rotation.x = -Math.PI / 2; A.blob.renderOrder = 2; parent.add(A.blob);
    }
    if (o.mirror) { A.mm = new T.Mesh(g, A.mat); A.mm.renderOrder = 1; o.mirror.add(A.mm); }
    A.texOf = function (k) {
      var t = A.tex[k];
      if (!t) { var c = null; try { c = A.draw(k); } catch (e) { c = null; } if (!c) return null; t = A.tex[k] = { t: cvTex(c, null, true), w: c.width, h: c.height }; }
      return t;
    };
    A.upd = function (cam) {
      var t = A.texOf(A.key);
      A.m.visible = !!t && A.vis; if (A.mm) A.mm.visible = A.m.visible; if (A.blob) A.blob.visible = A.m.visible && A.y < 0.3;
      if (!t) return;
      if (A.mat.map !== t.t) { A.mat.map = t.t; A.mat.needsUpdate = true; if (A.m.customDepthMaterial) { A.m.customDepthMaterial.map = t.t; A.m.customDepthMaterial.needsUpdate = true; } }
      A.mat.color.copy(A.tint);
      var sw = t.w * PX * A.sx, sh = t.h * PX * A.sy;
      A.m.scale.set(sw, sh, 1); A.m.position.set(A.x, A.y, A.z);
      A.m.rotation.set(0, A.face ? Math.atan2(cam.position.x - A.x, cam.position.z - A.z) : A.ry, A.rz);
      if (A.mm) { A.mm.scale.copy(A.m.scale); A.mm.position.copy(A.m.position); A.mm.rotation.copy(A.m.rotation); }
      if (A.blob) { A.blob.position.set(A.x, 0.012, A.z); A.blob.scale.set(sw * 1.1, sw * 0.5, 1); }
    };
    A.dispose = function () { for (var k in A.tex) A.tex[k].t.dispose(); A.tex = {}; };
    return A;
  }
  // a front-facing NPC who talks: the rep() sprites (sprites.js): key = gesture|mood|talk|frame
  function repDraw(id) { return function (k) { var p = k.split('|'); return SP().rep(id, { g: p[0], mood: p[1], talk: p[2] === '1', f: +p[3] || 0 }); }; }
  function figDraw(kind, look, kit) { return function (k) { var p = k.split('|'); return SP().draftFig(kind, look, kit, p[0], +p[1] || 0, p[2] || undefined); }; }
  function staffLook(seed, o) { var S = SP(); return S && S.randomLook ? S.randomLook(seed % 9973 + 11, Object.assign({ heightIn: 64 + (seed % 12) }, o || {})) : {}; }

  // the person you talk to: idles (breath, a little sway, blinks, small gestures), talks while the text types
  function npcBrain(A, o) {
    var B = { A: A, g: o.g || 'clasp', mood: o.mood || 'smile', talk: false, t: 0, blinkAt: 1.5 + Math.random() * 2, blink: 0, gest: 0, gestAt: 4 + Math.random() * 4, idleG: o.idleG || [], flap: 0, baseX: A.x, baseY: A.y, lean: 0, hop: 0 };
    B.set = function (mood, g) { if (mood) B.mood = mood; if (g) B.g = g; };
    B.tick = function (dt) {
      B.t += dt;
      // the mouth: open/closed while talking, on a slightly uneven beat
      var talkOpen = false;
      if (B.talk) { B.flap += dt; var per = 0.11 + 0.03 * Math.sin(B.t * 7.3); if (B.flap > per * 2) B.flap = 0; talkOpen = B.flap < per; }
      // blinks (not while talking)
      B.blinkAt -= dt; if (B.blinkAt <= 0 && !B.talk) { B.blink = 0.12; B.blinkAt = 2.2 + Math.random() * 3.5; }
      if (B.blink > 0) B.blink -= dt;
      // idle gestures: a short hand movement now and then
      var g = B.g, f = 0;
      if (!B.talk && B.idleG.length) { B.gestAt -= dt; if (B.gestAt <= 0) { B.gest = 1.4 + Math.random(); B.gestG = B.idleG[Math.floor(Math.random() * B.idleG.length)]; B.gestAt = 5 + Math.random() * 6; } }
      if (B.gest > 0) { B.gest -= dt; g = B.gestG; f = Math.floor(B.t * 3) % 2; }
      else if (B.talk && (B.g === 'gesture' || B.g === 'point' || B.g === 'spread')) f = Math.floor(B.t * 2.6) % 2;
      var mood = B.blink > 0 ? 'sleep' : B.mood;
      A.key = g + '|' + mood + '|' + (talkOpen && B.blink <= 0 ? 1 : 0) + '|' + f;
      // the body: breath, a slow weight shift, a lean toward you when talking, a little hop when surprised
      var breath = Math.sin(B.t * 1.9) * 0.006;
      A.sy = 1 + breath; A.sx = 1 - breath * 0.4;
      B.lean = lerp(B.lean, B.talk ? 1 : 0, Math.min(1, dt * 3));
      A.x = B.baseX + Math.sin(B.t * 0.45) * 0.025;
      A.rz = Math.sin(B.t * 0.6) * 0.008 + B.lean * 0.012 * Math.sin(B.t * 1.3);
      if (B.hop > 0) { B.hop = Math.max(0, B.hop - dt); var hp = B.hop / 0.45; A.y = B.baseY + Math.sin(hp * Math.PI) * 0.09; A.sy *= 1 + Math.sin(hp * Math.PI) * 0.04; } else A.y = B.baseY;
    };
    return B;
  }

  // ------------------------------------------------------------------ THE BANK
  function buildBank(ctx) {
    var T = TH(), S = { kind: 'bank', anim: [], actors: [], brains: [] };
    var sc = new T.Scene(); S.scene = sc; sc.background = col('#0c0806'); sc.fog = new T.Fog('#1a120a', 14, 34);
    var room = new T.Group(); sc.add(room);
    var WX = 9, ZB = -8, ZF = 9, H = 7.2;
    // ---- materials
    var cream = std({ map: cvTex(marbleCanvas('#efe7d6', 'rgba(210,196,168,1)', 'rgba(160,140,110,1)', 31), [2, 1.4]), roughness: 0.3, metalness: 0.02 });
    var greenM = std({ map: cvTex(marbleCanvas('#0f2a20', 'rgba(36,84,64,1)', 'rgba(190,214,196,1)', 41), [1, 1]), roughness: 0.3, metalness: 0.05 });
    var gold = std({ color: '#d6a640', roughness: 0.28, metalness: 0.85, emissive: '#2a1a04' });
    var goldDim = std({ color: '#b08530', roughness: 0.4, metalness: 0.7, emissive: '#1a1004' });
    var mahog = std({ map: cvTex(woodCanvas('#5a2216', '#1e0806', 512, 256, 5, 1), [2, 1]), roughness: 0.38, metalness: 0.02 });
    var darkWood = std({ map: cvTex(woodCanvas('#2e1a10', '#0c0604', 256, 256, 9, 1), [1, 1]), roughness: 0.55 });
    var steel = std({ color: '#9aa0a8', roughness: 0.25, metalness: 0.9, emissive: '#101214' });
    var velvet = std({ color: '#7a0c18', roughness: 0.65, emissive: '#1a0204' });
    S.mats = [gold, goldDim, steel];
    // ---- floor: transparent marble over the mirrored room
    var floorT = cvTex(bankFloorTex(), [WX * 2 / 4, (ZF - ZB) / 4]);
    var floor = mesh(new T.PlaneGeometry(WX * 2, ZF - ZB), std({ map: floorT, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.86 }), 0, 0, (ZF + ZB) / 2, sc);
    floor.rotation.x = -Math.PI / 2; floor.renderOrder = 2;
    // ---- walls
    var back = mesh(new T.PlaneGeometry(WX * 2, H), cream, 0, H / 2, ZB, room);
    [-1, 1].forEach(function (s) {
      var w = mesh(new T.PlaneGeometry(ZF - ZB, H), cream, s * WX, H / 2, (ZF + ZB) / 2, room); w.rotation.y = -s * Math.PI / 2;
      // tall arched windows on the side walls: warm afternoon light coming in
      for (var i = 0; i < 3; i++) {
        var z = -4.5 + i * 4.6, win = new T.Group(); win.position.set(s * (WX - 0.02), 0, z); win.rotation.y = -s * Math.PI / 2; room.add(win);
        var glass = mesh(new T.PlaneGeometry(1.6, 3.4), bas({ color: '#ffe2a8', toneMapped: false }), 0, 3.6, 0.01, win); glass.receiveShadow = false;
        var arch = mesh(new T.CircleGeometry(0.8, 24, 0, Math.PI), bas({ color: '#ffe8b8' }), 0, 5.3, 0.01, win); arch.receiveShadow = false;
        mesh(boxG(1.84, 0.12, 0.12), gold, 0, 1.82, 0.06, win); mesh(boxG(0.06, 3.5, 0.06), goldDim, 0, 1.9, 0.05, win); mesh(boxG(1.6, 0.05, 0.05), goldDim, 0, 3.6, 0.05, win);
        var shaft = new T.Mesh(new T.PlaneGeometry(2.2, 6.5), bas({ color: '#ffd89a', transparent: true, opacity: 0.07, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
        shaft.position.set(-s * 1.6, 2.4, 0.6); shaft.rotation.set(-0.5, s * 0.25, 0); win.add(shaft); S.anim.push({ k: 'shaft', o: shaft, ph: i });
      }
      // pilasters between the windows
      for (var j = 0; j < 4; j++) {
        var pz = -6.8 + j * 4.6, p = new T.Group(); p.position.set(s * (WX - 0.2), 0, pz); room.add(p);
        mesh(boxG(0.5, H - 0.6, 0.4), cream, 0, 0.3, 0, p, true); mesh(boxG(0.66, 0.3, 0.5), gold, 0, 0, 0, p); mesh(boxG(0.66, 0.34, 0.5), gold, 0, H - 0.64, 0, p);
      }
    });
    // wainscot: dark green marble along the bottom of every wall, a gold rail on top
    mesh(boxG(WX * 2, 1.0, 0.06), greenM, 0, 0, ZB + 0.03, room); mesh(boxG(WX * 2, 0.06, 0.1), gold, 0, 1.0, ZB + 0.05, room);
    [-1, 1].forEach(function (s) { var w = mesh(boxG(ZF - ZB, 1.0, 0.06), greenM, s * (WX - 0.03), 0, (ZF + ZB) / 2, room); w.rotation.y = Math.PI / 2; var r2 = mesh(boxG(ZF - ZB, 0.06, 0.1), gold, s * (WX - 0.05), 1.0, (ZF + ZB) / 2, room); r2.rotation.y = Math.PI / 2; });
    // ---- the coffered ceiling with gold beams
    var ceil = mesh(new T.PlaneGeometry(WX * 2, ZF - ZB), std({ color: '#3a2414', roughness: 0.7 }), 0, H, (ZF + ZB) / 2, room); ceil.rotation.x = Math.PI / 2;
    for (var bx = -WX + 2; bx < WX; bx += 2.25) mesh(new T.BoxGeometry(0.22, 0.28, ZF - ZB), goldDim, bx, H - 0.14, (ZF + ZB) / 2, room);
    for (var bz = ZB + 1.5; bz < ZF; bz += 2.25) mesh(new T.BoxGeometry(WX * 2, 0.28, 0.22), goldDim, 0, H - 0.14, bz, room);
    mesh(new T.BoxGeometry(WX * 2, 0.4, 0.3), gold, 0, H - 0.2, ZB + 0.15, room);   // crown moulding
    // ---- the vault behind the teller: a huge round door, slightly open, gold light inside
    var vault = new T.Group(); vault.position.set(0, 0, ZB + 0.05); room.add(vault);
    mesh(new T.CylinderGeometry(2.35, 2.35, 0.3, 48).rotateX(Math.PI / 2), steel, 0, 2.75, 0.1, vault);   // the frame
    var inside = mesh(new T.CircleGeometry(2.05, 48), bas({ color: '#c9963e' }), 0, 2.75, 0.26, vault); inside.receiveShadow = false;
    var door = new T.Group(); door.position.set(2.05, 2.75, 0.3); door.rotation.y = -0.62; vault.add(door);   // hinged on the right, swung open
    var dg = new T.Group(); dg.position.set(-2.05, 0, 0); door.add(dg);
    mesh(new T.CylinderGeometry(2.0, 2.0, 0.42, 48).rotateX(Math.PI / 2), steel, 0, 0, 0.21, dg, true);
    mesh(new T.TorusGeometry(1.55, 0.06, 8, 48), gold, 0, 0, 0.44, dg); mesh(new T.TorusGeometry(0.9, 0.05, 8, 40), gold, 0, 0, 0.44, dg);
    for (var sp = 0; sp < 3; sp++) { var spoke = mesh(new T.CylinderGeometry(0.045, 0.045, 1.5, 8), gold, 0, 0, 0.6, dg); spoke.rotation.z = sp * Math.PI / 3; }
    mesh(new T.CylinderGeometry(0.22, 0.22, 0.2, 24).rotateX(Math.PI / 2), gold, 0, 0, 0.55, dg);
    for (var bo = 0; bo < 16; bo++) { var a = bo / 16 * Math.PI * 2; mesh(new T.SphereGeometry(0.07, 10, 8), gold, Math.cos(a) * 1.82, Math.sin(a) * 1.82, 0.44, dg); }
    // gold bars stacked inside, catching the glow
    var barM = std({ color: '#e8b84a', roughness: 0.22, metalness: 0.9, emissive: '#5a3a08' });
    for (var gb = 0; gb < 9; gb++) mesh(new T.BoxGeometry(0.42, 0.14, 0.22), barM, -0.9 + (gb % 3) * 0.46 + (Math.floor(gb / 3) % 2) * 0.2, 1.0 + Math.floor(gb / 3) * 0.15, 0.2, vault);
    glow(vault, '#ffc860', 6.0, 0.14, 0, 2.75, 0.5);
    var vl = new T.PointLight('#ffbe5a', 0.9, 4.2, 2); vl.position.set(0, 2.6, 0.45); vault.add(vl); S.vaultLight = vl;
    // safe-deposit walls either side of the vault
    var boxesC = mk(256, 256), bg = boxesC.getContext('2d'); bg.fillStyle = '#6a5028'; bg.fillRect(0, 0, 256, 256);
    for (var yy = 0; yy < 8; yy++) for (var xx = 0; xx < 8; xx++) { var gx = xx * 32, gy = yy * 32, grd = bg.createLinearGradient(gx, gy, gx + 32, gy + 32); grd.addColorStop(0, '#e8c070'); grd.addColorStop(1, '#9a7430'); bg.fillStyle = grd; bg.fillRect(gx + 2, gy + 2, 28, 28); bg.fillStyle = '#3a2a10'; bg.fillRect(gx + 13, gy + 14, 6, 3); bg.fillStyle = '#fff0c0'; bg.fillRect(gx + 3, gy + 3, 26, 2); }
    var depM = std({ map: cvTex(boxesC, [3, 2]), roughness: 0.3, metalness: 0.6, emissive: '#1a1206' });
    [-1, 1].forEach(function (s) { mesh(new T.BoxGeometry(3.4, 3.0, 0.12), depM, s * 5.0, 2.6, ZB + 0.08, room, false); mesh(boxG(3.6, 0.1, 0.2), gold, s * 5.0, 1.05, ZB + 0.12, room); mesh(boxG(3.6, 0.1, 0.2), gold, s * 5.0, 4.1, ZB + 0.12, room); });
    // the name over the vault
    signMesh('FIRST HARDWOOD TRUST', { gold: true, font: '700 110px Georgia, "Times New Roman", serif' }, 7.2, room, 0, 6.05, ZB + 0.12);
    signMesh('EST. 1911', { gold: true, font: '600 70px Georgia, serif' }, 1.4, room, 0, 5.5, ZB + 0.12);
    // ---- the counter: mahogany, a green marble top, brass teller windows
    var CZ = -2.7, CW = 13.2, CH = 0.98, TY = 0.45;   // TY: the tellers stand on a raised floor behind the counter, like real banks
    mesh(boxG(CW, CH - 0.06, 0.9), mahog, 0, 0, CZ, room, true);
    mesh(boxG(CW, TY, ZB - (CZ - 0.45) < 0 ? (CZ - 0.45) - ZB : 1), darkWood, 0, 0, ((CZ - 0.45) + ZB) / 2, room, true);   // the tellers' raised floor
    mesh(boxG(CW + 0.3, 0.08, 1.12), greenM, 0, CH - 0.06, CZ - 0.05, room, true);
    mesh(boxG(CW + 0.32, 0.05, 0.05), gold, 0, CH - 0.08, CZ + 0.52, room);
    mesh(boxG(CW, 0.12, 0.06), gold, 0, 0.1, CZ + 0.46, room);
    for (var pn = -CW / 2 + 0.6; pn < CW / 2; pn += 1.1) mesh(boxG(0.8, 0.62, 0.03), darkWood, pn, 0.28, CZ + 0.46, room);   // raised panels
    // the windows: brass posts and a top rail, glass between them, the middle one (yours) open
    var glassM = std({ color: '#cfe6e0', transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.3, depthWrite: false });
    var winX = [-5.5, -2.75, 0, 2.75, 5.5];
    winX.forEach(function (x, i) {
      [-1.3, 1.3].forEach(function (dx) { mesh(boxG(0.07, 1.55, 0.07), gold, x + dx, CH + 0.02, CZ - 0.05, room, true); mesh(new T.SphereGeometry(0.07, 12, 10), gold, x + dx, CH + 1.6, CZ - 0.05, room); });
      mesh(boxG(2.67, 0.08, 0.1), gold, x, CH + 1.5, CZ - 0.05, room);
      var arch = mesh(new T.TorusGeometry(0.55, 0.035, 6, 24, Math.PI), gold, x, CH + 1.58, CZ - 0.05, room);
      if (i !== 2) { var gp = mesh(new T.PlaneGeometry(2.5, 1.45), glassM, x, CH + 0.77, CZ - 0.05, room); gp.receiveShadow = false; gp.renderOrder = 4; }
      // a little plaque over each window
      signMesh(['TELLER 1', 'TELLER 2', 'TELLER 3', 'TELLER 4', 'TELLER 5'][i], { gold: true, font: '700 64px Georgia, serif' }, 0.7, room, x, CH + 1.72, CZ - 0.02);
      // a green banker's lamp at each window
      var lamp = new T.Group(); lamp.position.set(x + 0.85, CH + 0.02, CZ - 0.18); room.add(lamp);
      mesh(cylG(0.11, 0.13, 0.04, 16), gold, 0, 0, 0, lamp); mesh(cylG(0.015, 0.015, 0.3, 6), gold, 0, 0.04, 0, lamp);
      var shade = mesh(new T.CylinderGeometry(0.05, 0.16, 0.1, 18, 1, true, 0, Math.PI), std({ color: '#0f5a34', roughness: 0.25, metalness: 0.2, emissive: '#0a3a20', side: T.DoubleSide }), 0, 0.36, 0, lamp);
      shade.rotation.z = Math.PI / 2; shade.rotation.y = Math.PI / 2;
      glow(lamp, '#ffe0a0', 0.7, 0.5, 0, 0.3, 0.05);
      // stacks of cash and a pen stand on the counter
      if (i % 2 === 0) { for (var cs = 0; cs < 3; cs++) mesh(boxG(0.16, 0.05, 0.07), std({ color: '#5aa870', roughness: 0.7 }), x - 0.7 + cs * 0.02, CH + 0.02 + cs * 0.05, CZ - 0.25, room); }
      mesh(cylG(0.04, 0.05, 0.07, 10), gold, x - 0.35, CH + 0.02, CZ - 0.35, room);
      var pen = mesh(cylG(0.006, 0.006, 0.16, 6), std({ color: '#111' }), x - 0.35, CH + 0.08, CZ - 0.35, room); pen.rotation.z = 0.4;
    });
    // ---- the free-standing columns
    var colM = std({ map: cvTex(marbleCanvas('#f2ecdf', 'rgba(214,200,176,1)', 'rgba(170,150,120,1)', 77, 256), [1, 3]), roughness: 0.25 });
    [[-5.6, 1.2], [5.6, 1.2], [-5.6, 6.0], [5.6, 6.0]].forEach(function (p) {
      var c = new T.Group(); c.position.set(p[0], 0, p[1]); room.add(c);
      mesh(boxG(1.0, 0.3, 1.0), greenM, 0, 0, 0, c, true); mesh(new T.TorusGeometry(0.4, 0.07, 10, 32).rotateX(Math.PI / 2), gold, 0, 0.36, 0, c);
      mesh(cylG(0.36, 0.4, H - 1.0, 28), colM, 0, 0.36, 0, c, true);
      mesh(new T.TorusGeometry(0.38, 0.07, 10, 32).rotateX(Math.PI / 2), gold, 0, H - 0.72, 0, c); mesh(boxG(0.95, 0.36, 0.95), gold, 0, H - 0.66, 0, c);
    });
    // ---- the velvet ropes of the line to your window
    function stanchion(x, z) { var g = new T.Group(); g.position.set(x, 0, z); room.add(g); mesh(cylG(0.17, 0.19, 0.04, 20), gold, 0, 0, 0, g, true); mesh(cylG(0.025, 0.03, 0.92, 10), gold, 0, 0.04, 0, g, true); mesh(new T.SphereGeometry(0.055, 12, 10), gold, 0, 0.98, 0, g); return [x, 0.92, z]; }
    function rope(a, b) { var mid = new T.Vector3((a[0] + b[0]) / 2, a[1] - 0.22, (a[2] + b[2]) / 2); var cv = new T.CatmullRomCurve3([new T.Vector3(a[0], a[1], a[2]), mid, new T.Vector3(b[0], b[1], b[2])]); mesh(new T.TubeGeometry(cv, 20, 0.022, 8), velvet, 0, 0, 0, room, true); }
    [-1.35, 1.35].forEach(function (x) { var p0 = stanchion(x, -1.3), p1 = stanchion(x, 1.2), p2 = stanchion(x, 3.7); rope(p0, p1); rope(p1, p2); });
    // ---- plants in gold pots, a bench, a carpet runner
    [[-7.8, -1.6], [7.8, -1.6], [-7.8, 7.5], [7.8, 7.5]].forEach(function (p, i) {
      var g = new T.Group(); g.position.set(p[0], 0, p[1]); room.add(g);
      mesh(cylG(0.32, 0.24, 0.62, 20), gold, 0, 0, 0, g, true);
      var leafM = std({ color: '#1f5a2a', roughness: 0.7 }), r = rng(50 + i);
      for (var l = 0; l < 14; l++) { var lf = mesh(new T.SphereGeometry(0.2 + r() * 0.16, 7, 6), leafM, (r() - 0.5) * 0.6, 0.85 + r() * 1.2, (r() - 0.5) * 0.6, g, true); lf.scale.y = 1.4; }
    });
    [-1, 1].forEach(function (s) { var b = new T.Group(); b.position.set(s * 7.4, 0, 3.6); b.rotation.y = s * Math.PI / 2; room.add(b); mesh(boxG(2.2, 0.08, 0.6), mahog, 0, 0.45, 0, b, true); mesh(boxG(2.2, 0.6, 0.08), mahog, 0, 0.5, -0.28, b, true); [-1, 1].forEach(function (q) { mesh(boxG(0.08, 0.45, 0.5), gold, q * 1.0, 0, 0, b); }); });
    var runner = mesh(new T.PlaneGeometry(2.2, 10), std({ color: '#6a0a14', roughness: 0.9 }), 0, 0.004, 4.2, room); runner.rotation.x = -Math.PI / 2;
    mesh(new T.BoxGeometry(0.04, 0.006, 10), gold, -1.08, 0.005, 4.2, room); mesh(new T.BoxGeometry(0.04, 0.006, 10), gold, 1.08, 0.005, 4.2, room);
    // ---- chandeliers
    S.chand = [];
    [[-3.6, 1.5], [3.6, 1.5], [0, 6.2]].forEach(function (p, ci) {
      var c = new T.Group(); c.position.set(p[0], H - 1.7, p[1]); room.add(c); S.chand.push(c);
      mesh(cylG(0.012, 0.012, 1.4, 6), gold, 0, 0.3, 0, c);
      mesh(new T.TorusGeometry(0.75, 0.035, 8, 40).rotateX(Math.PI / 2), gold, 0, 0, 0, c); mesh(new T.TorusGeometry(0.45, 0.03, 8, 32).rotateX(Math.PI / 2), gold, 0, 0.35, 0, c);
      mesh(new T.SphereGeometry(0.16, 16, 12), gold, 0, -0.12, 0, c);
      var bulbM = bas({ color: '#fff2cc', toneMapped: false });
      for (var bi = 0; bi < 12; bi++) { var a = bi / 12 * Math.PI * 2, rr = bi % 2 ? 0.75 : 0.45, yy = bi % 2 ? 0.08 : 0.43; mesh(new T.SphereGeometry(0.045, 8, 6), bulbM, Math.cos(a) * rr, yy, Math.sin(a) * rr, c).receiveShadow = false; }
      for (var cr = 0; cr < 24; cr++) { var a2 = cr / 24 * Math.PI * 2; var cry = mesh(new T.OctahedronGeometry(0.035), std({ color: '#ffffff', roughness: 0.05, metalness: 0.4, emissive: '#3a3020', transparent: true, opacity: 0.9 }), Math.cos(a2) * 0.75, -0.12 - (cr % 3) * 0.07, Math.sin(a2) * 0.75, c); cry.scale.y = 1.8; }
      glow(c, '#ffdca0', 2.6, 0.45, 0, 0.15, 0);
      var pl = new T.PointLight('#ffd49a', ci === 2 ? 0.8 : 1.0, 13, 2); pl.position.set(0, -0.2, 0); c.add(pl);
    });
    // ---- light: warm and expensive. A hemisphere fill, the chandeliers, one big soft key light with shadows
    sc.add(new T.HemisphereLight('#ffe8c8', '#3a2412', 0.42));
    var key = new T.SpotLight('#ffe2b0', 1.25, 30, 0.85, 0.6, 1.4); key.position.set(2.5, H - 0.3, 3.0); key.target.position.set(0, 0.8, -3.2);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.radius = 3; sc.add(key); sc.add(key.target);
    var rim = new T.SpotLight('#ffcf8a', 0.9, 16, 0.6, 0.7, 1.5); rim.position.set(0, H - 0.4, -6.5); rim.target.position.set(0, 1.2, -3.6); sc.add(rim); sc.add(rim.target);
    // ---- the mirror (everything in the room, upside down under the glossy floor)
    S.mirror = mirrorOf(room); sc.add(S.mirror);
    var people = new T.Group(); sc.add(people);
    function person(draw, o) { var A = actor(people, draw, Object.assign({ mirror: S.mirror, shadow: true }, o || {})); S.actors.push(A); return A; }
    // ---- the teller at the middle window, and the bank around you
    var teller = person(repDraw('teller')); teller.x = 0; teller.y = TY; teller.z = CZ - 0.75; teller.key = 'clasp|smile|0|0';
    S.npc = teller; S.brain = npcBrain(teller, { g: 'clasp', mood: 'smile', idleG: ['gesture'] }); S.brains.push(S.brain);
    S.npcHead = function () { return new T.Vector3(teller.x, teller.y + 1.72, teller.z); };
    // another teller at window 2, a customer at window 4 (seen from behind), a guard by the door, someone waiting
    var r = rng(hash('bank-people'));
    var t2 = person(figDraw('exec', staffLook(1771, { skin: 3, hair: 'puffs', hairColor: '#2a1a10' }), { primary: '#163a2c', secondary: '#ffd23f' })); t2.x = -2.75; t2.y = TY; t2.z = CZ - 0.75; t2.key = 'read|0';
    S.anim.push({ k: 'loop', a: t2, keys: ['read|0', 'read|1', 'idle|0', 'talk|0', 'talk|1'], dt: 1.6, t: 0 });
    var t3 = person(figDraw('exec', staffLook(4402, { skin: 0, hair: 'buzz', hairColor: '#8a6a4a' }), { primary: '#163a2c', secondary: '#ffd23f' })); t3.x = 5.5; t3.y = TY; t3.z = CZ - 0.75; t3.key = 'talk|0';
    S.anim.push({ k: 'loop', a: t3, keys: ['talk|0', 'talk|1', 'idle|0', 'talk|1'], dt: 0.5, t: 0 });
    var cust = person(figDraw('crewback', {}, {})); cust.x = 5.4; cust.z = CZ + 0.85; cust.key = 'idle|0';
    var cust2 = person(figDraw('exec', staffLook(919, { skin: 4 }), { primary: '#6a3a8a', secondary: '#f4f1ff' })); cust2.x = -7.0; cust2.z = 3.6; cust2.key = 'read|0';
    S.anim.push({ k: 'loop', a: cust2, keys: ['read|0', 'read|1'], dt: 2.2, t: 0.7 });
    var guard = person(repDraw('guard')); guard.x = 7.6; guard.z = 0.2; guard.key = 'clasp|flat|0|0';
    S.anim.push({ k: 'guard', a: guard, t: 0 });
    // a customer walking out across the lobby now and then
    var walker = person(figDraw('exec', staffLook(3131, { skin: 1, hair: 'long', hairColor: '#6a4020' }), { primary: '#2a2a3a', secondary: '#c3cad8' })); walker.z = 5.2; walker.vis = false;
    S.anim.push({ k: 'walker', a: walker, t: 6, x0: -10, x1: 10, z: 5.2, sp: 1.2 });
    // ---- the camera: your eyes. You walk in through the doors and up the red carpet to the middle window.
    S.cam = new T.PerspectiveCamera(48, 1, 0.05, 80);
    S.eye = ctx.eye;
    S.path = { from: new T.Vector3(0, S.eye, 8.4), to: new T.Vector3(0, S.eye, 1.4), look0: new T.Vector3(0, 4.6, -8), look: new T.Vector3(0, 1.75, CZ - 0.75), close: new T.Vector3(0.05, S.eye, -1.05) };
    S.grade = { lift: [0.01, 0.006, 0.0], gain: [1.03, 1.0, 0.93], sat: 1.08, exp: 0.98, bloom: 0.48, vig: 0.4 };
    S.panelLook = new T.Vector3(0, 0.62, CZ - 0.75);   // looking low puts the teller's face in the strip above the menu
    S.counterTop = CH;
    // a stack of cash that slides across the counter to you when a loan goes through
    var stack = new T.Group(); stack.visible = false; room.add(stack);
    var billM = std({ color: '#7ac08e', roughness: 0.6 }), bandM = std({ color: '#ffd23f', roughness: 0.4, metalness: 0.4 });
    for (var st = 0; st < 5; st++) { mesh(boxG(0.17, 0.045, 0.075), billM, (st % 2) * 0.2 - 0.1, st > 1 ? 0.046 * Math.floor(st / 2) : 0, (st % 3) * 0.02, stack); mesh(boxG(0.03, 0.047, 0.077), bandM, (st % 2) * 0.2 - 0.1, st > 1 ? 0.046 * Math.floor(st / 2) : 0, (st % 3) * 0.02, stack); }
    S.cashStack = stack; S.cashFrom = new T.Vector3(0, CH + 0.02, CZ - 0.35); S.cashTo = new T.Vector3(0.05, CH + 0.02, CZ + 0.4);
    return S;
  }

  // ------------------------------------------------------------------ THE AGENCY
  function buildAgency(ctx) {
    var T = TH(), S = { kind: 'agency', anim: [], actors: [], brains: [] };
    var sc = new T.Scene(); S.scene = sc; sc.background = col('#cfdbe6'); sc.fog = new T.Fog('#dfe7ee', 18, 40);
    var room = new T.Group(); sc.add(room);
    var WX = 9.5, ZB = -8, ZF = 9, H = 4.2;
    var white = std({ color: '#f2f3f5', roughness: 0.85 });
    var offWhite = std({ color: '#e6e8ec', roughness: 0.8 });
    var black = std({ color: '#16181d', roughness: 0.5, metalness: 0.3 });
    var oak = std({ map: cvTex(woodCanvas('#c89a66', '#6a4424', 512, 512, 13, 8), [6, 8]), roughness: 0.32 });
    var walnut = std({ map: cvTex(woodCanvas('#5a3a24', '#22140a', 256, 512, 17, 1), [1, 1]), roughness: 0.5 });
    var glassM = std({ color: '#d8eef6', transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.5, depthWrite: false });
    var frost = std({ color: '#ffffff', transparent: true, opacity: 0.55, roughness: 0.6, depthWrite: false });
    var accent = '#3a6df0';
    // ---- floor: oak planks, a soft reflection
    var floor = mesh(new T.PlaneGeometry(WX * 2, ZF - ZB), std({ map: cvTex(woodCanvas('#c89a66', '#6a4424', 512, 512, 13, 8), [WX * 2 / 3, (ZF - ZB) / 3]), roughness: 0.25, transparent: true, opacity: 0.9 }), 0, 0, (ZF + ZB) / 2, sc);
    floor.rotation.x = -Math.PI / 2; floor.renderOrder = 2;
    // ---- the windows: the whole back wall is glass, the city outside in the afternoon sun
    var city = skylineCanvas(1600, 500, { seed: hash(ctx.city || 'city'), stops: [[0, '#6ea4dc'], [0.55, '#b9d4ec'], [1, '#f1e6cf']], sun: [0.78, 0.35], far: '#a6b8cc', mid: '#7f97b0', near: '#55657c', lit: 0.12, win: 'rgba(220,235,255,0.55)', haze: 'rgba(240,235,225,0.55)' });
    var cityM = bas({ map: cvTex(city), fog: false, toneMapped: false });
    var cityP = mesh(new T.PlaneGeometry(46, 14.4), cityM, 0, 4.6, ZB - 9, sc); cityP.receiveShadow = false;
    for (var mx = -WX; mx <= WX + 0.01; mx += 2.375) mesh(boxG(0.08, H, 0.14), black, mx, 0, ZB, room, true);
    mesh(boxG(WX * 2, 0.1, 0.16), black, 0, 0, ZB, room); mesh(boxG(WX * 2, 0.1, 0.16), black, 0, H - 0.1, ZB, room); mesh(boxG(WX * 2, 0.05, 0.12), black, 0, 2.6, ZB, room);
    var winGlass = mesh(new T.PlaneGeometry(WX * 2, H), glassM, 0, H / 2, ZB, room); winGlass.renderOrder = 5; winGlass.receiveShadow = false;
    // ---- side walls and the ceiling with its light lines
    [-1, 1].forEach(function (s) { var w = mesh(new T.PlaneGeometry(ZF - ZB, H), white, s * WX, H / 2, (ZF + ZB) / 2, room); w.rotation.y = -s * Math.PI / 2; });
    var ceil = mesh(new T.PlaneGeometry(WX * 2, ZF - ZB), offWhite, 0, H, (ZF + ZB) / 2, room); ceil.rotation.x = Math.PI / 2;
    var ledM = bas({ color: '#ffffff', toneMapped: false });
    for (var lz = ZB + 2; lz < ZF; lz += 3) [-5.5, 0, 5.5].forEach(function (lx) { mesh(new T.BoxGeometry(3.6, 0.03, 0.08), ledM, lx, H - 0.02, lz, room).receiveShadow = false; });
    // ---- the feature wall behind reception: walnut slats, the agency's name lit from behind
    var FZ = -4.6;
    // (it stands left of the desk, so from where you stand the open office and the city show past her on the right)
    var FX = -1.5;
    mesh(boxG(4.6, H, 0.2), std({ color: '#2a1c14', roughness: 0.7 }), FX, 0, FZ, room);
    for (var sl = FX - 2.2; sl <= FX + 2.2; sl += 0.18) mesh(boxG(0.1, H - 0.2, 0.08), walnut, sl, 0.1, FZ + 0.14, room, true);
    var logo = signMesh('THE AGENCY', { emissive: true, color: '#ffffff', font: '800 120px "Barlow Condensed", "Arial Narrow", sans-serif', ls: '18px' }, 3.4, room, FX, 2.75, FZ + 0.22);
    logo.material.color.set('#f4f8ff');
    glow(room, '#bcd4ff', 3.8, 0.18, FX, 2.75, FZ + 0.4);
    signMesh('SPORTS MANAGEMENT · EST. 1998', { emissive: true, color: '#ffffff', font: '600 60px "Barlow Condensed", sans-serif', ls: '10px' }, 2.1, room, FX, 2.28, FZ + 0.22).material.opacity = 0.75;
    // ---- reception: a white desk with an oak top and a light line along its front
    var DZ = -2.35;
    var desk = new T.Group(); desk.position.set(0, 0, DZ); room.add(desk);
    mesh(boxG(4.4, 0.74, 0.8), white, 0, 0, 0, desk, true);
    mesh(boxG(4.6, 0.06, 0.95), oak, 0, 0.74, -0.05, desk, true);
    mesh(new T.BoxGeometry(4.2, 0.03, 0.02), bas({ color: accent, toneMapped: false }), 0, 0.12, 0.41, desk);
    signMesh('THE AGENCY', { color: '#16181d', font: '800 100px "Barlow Condensed", sans-serif', ls: '12px' }, 1.3, desk, 0, 0.44, 0.41);
    // on the desk: a monitor (back to you), a phone, a small plant, a stack of contracts
    var mon = new T.Group(); mon.position.set(-1.1, 0.80, -0.25); desk.add(mon);
    mesh(boxG(0.7, 0.42, 0.03), black, 0, 0.18, 0, mon, true); mesh(boxG(0.05, 0.18, 0.05), black, 0, 0, 0, mon);
    mesh(boxG(0.22, 0.04, 0.3), std({ color: '#eef0f4' }), 1.6, 0.80, -0.2, desk, true);
    var pot = mesh(cylG(0.09, 0.07, 0.16, 14), std({ color: '#f4f4f4' }), 1.35, 0.80, 0.1, desk, true);
    var lfM = std({ color: '#2f7a3a', roughness: 0.7 });
    for (var pl = 0; pl < 7; pl++) { var lf = mesh(new T.SphereGeometry(0.06, 6, 5), lfM, 1.35 + Math.cos(pl) * 0.06, 1.01 + (pl % 3) * 0.04, 0.1 + Math.sin(pl) * 0.06, desk); lf.scale.y = 2; }
    for (var pp = 0; pp < 4; pp++) mesh(boxG(0.3, 0.012, 0.22), std({ color: '#fbfbf6' }), 0.6 + pp * 0.004, 0.80 + pp * 0.012, 0.1, desk);
    // ---- the meeting room on the left, behind glass
    var MX0 = -WX, MX1 = -4.4, MZ0 = -7.9, MZ1 = -0.8;
    var gw = mesh(new T.PlaneGeometry(MZ1 - MZ0, H), glassM, MX1, H / 2, (MZ0 + MZ1) / 2, room); gw.rotation.y = Math.PI / 2; gw.renderOrder = 5; gw.receiveShadow = false;
    var gw2 = mesh(new T.PlaneGeometry(MX1 - MX0, H), glassM, (MX0 + MX1) / 2, H / 2, MZ1, room); gw2.renderOrder = 5; gw2.receiveShadow = false;
    var fr = mesh(new T.PlaneGeometry(MZ1 - MZ0, 0.42), frost, MX1 + 0.01, 1.25, (MZ0 + MZ1) / 2, room); fr.rotation.y = Math.PI / 2; fr.renderOrder = 6;
    var fr2 = mesh(new T.PlaneGeometry(MX1 - MX0, 0.42), frost, (MX0 + MX1) / 2, 1.25, MZ1 + 0.01, room); fr2.renderOrder = 6;
    [[MX1, MZ1], [MX1, MZ0 + 0.1], [MX0 + 0.1, MZ1]].forEach(function (p) { mesh(boxG(0.06, H, 0.06), black, p[0], 0, p[1], room); });
    mesh(new T.BoxGeometry(0.06, 0.06, MZ1 - MZ0), black, MX1, H - 0.03, (MZ0 + MZ1) / 2, room); mesh(new T.BoxGeometry(MX1 - MX0, 0.06, 0.06), black, (MX0 + MX1) / 2, H - 0.03, MZ1, room);
    var mt = mesh(boxG(3.0, 0.06, 1.3), walnut, -6.8, 0.74, -4.2, room, true); mesh(boxG(0.1, 0.74, 0.8), black, -6.8, 0, -4.2, room);
    var screen = mesh(new T.PlaneGeometry(2.4, 1.35), bas({ map: cvTex(screenCanvas('deal')), toneMapped: false }), -WX + 0.05, 2.1, -4.2, room); screen.rotation.y = Math.PI / 2; screen.receiveShadow = false;
    // ---- the open office on the right: desks, screens, people working
    var deskM = std({ color: '#f6f6f4', roughness: 0.6 });
    var people = new T.Group(); sc.add(people);
    S.mirror = null;
    var deskSpots = [[4.4, -6.2], [7.0, -6.2], [4.4, -3.6], [7.0, -3.6], [4.4, -1.0], [7.0, -1.0], [4.4, 1.6], [7.0, 1.6]];
    S.workers = [];
    deskSpots.forEach(function (d, i) {
      var g = new T.Group(); g.position.set(d[0], 0, d[1]); room.add(g);
      mesh(boxG(2.0, 0.05, 0.85), deskM, 0, 0.74, 0, g, true); [-0.9, 0.9].forEach(function (q) { mesh(boxG(0.05, 0.74, 0.7), black, q, 0, 0, g); });
      var m = new T.Group(); m.position.set(0.62, 0.79, -0.22); m.rotation.y = -0.35; g.add(m);   // off to one side, so you see their face
      mesh(boxG(0.62, 0.38, 0.03), black, 0, 0.12, 0, m, true); mesh(boxG(0.05, 0.12, 0.05), black, 0, 0, 0, m);
      var scr = mesh(new T.PlaneGeometry(0.58, 0.34), bas({ map: cvTex(screenCanvas(['stats', 'mail', 'deal', 'chart'][i % 4], i)), toneMapped: false }), 0, 0.31, 0.017, m); scr.receiveShadow = false;
      glow(m, '#cfe0ff', 0.9, 0.12, 0, 0.31, 0.05);
      mesh(boxG(0.5, 0.06, 0.5), std({ color: '#2a2c34', roughness: 0.6 }), 0.1, 0.46, 0.55, g, true);
      mesh(boxG(0.5, 0.55, 0.06), std({ color: '#2a2c34', roughness: 0.6 }), 0.1, 0.5, 0.82, g, true);
      // the person at it (sitting: only the top of them shows over the desk), facing you
      if (i !== 3 && i !== 6) {
        var look = staffLook(900 + i * 77, { skin: i % 6, hair: ['buzz', 'long', 'flat', 'puffs', 'braids', 'bald'][i % 6] });
        var A = actor(people, figDraw('exec', look, { primary: ['#2a3a5a', '#3a2a2a', '#1d1c2b', '#2a4a3a', '#4a3a5a', '#3a3a40'][i % 6], secondary: '#f4f1ff' }), { shadow: false, blob: false });
        A.x = d[0] + 0.1; A.z = d[1] - 0.62; A.y = -0.45; A.key = 'read|0'; S.actors.push(A);
        S.anim.push({ k: 'loop', a: A, keys: i % 3 === 0 ? ['read|0', 'read|1', 'talk|0', 'read|0'] : i % 3 === 1 ? ['idle|0', 'read|0', 'read|1'] : ['talk|0', 'talk|1', 'read|0', 'idle|0'], dt: 1.1 + (i % 4) * 0.35, t: i * 0.4 });
      }
    });
    // two people talking by the meeting room, and someone walking through
    var p1 = actor(people, figDraw('exec', staffLook(5151, { skin: 2, hair: 'long' }), { primary: '#1d1c2b', secondary: accent }), { shadow: true }); p1.x = -3.4; p1.z = 1.6; p1.key = 'talk|0'; S.actors.push(p1);
    var p2 = actor(people, figDraw('exec', staffLook(6262, { skin: 5, hair: 'buzz' }), { primary: '#3a2a2a', secondary: '#f4f1ff' }), { shadow: true }); p2.x = -2.6; p2.z = 1.2; p2.key = 'laugh|0'; S.actors.push(p2);
    S.anim.push({ k: 'loop', a: p1, keys: ['talk|0', 'talk|1', 'talk|0', 'idle|0'], dt: 0.42, t: 0 });
    S.anim.push({ k: 'loop', a: p2, keys: ['laugh|0', 'laugh|1', 'idle|0', 'idle|0', 'talk|0'], dt: 0.6, t: 0.3 });
    var wk = actor(people, figDraw('exec', staffLook(7373, { skin: 1, hair: 'flat' }), { primary: '#2a3a5a', secondary: '#f4f1ff' }), { shadow: true }); wk.z = 3.4; wk.vis = false; S.actors.push(wk);
    S.anim.push({ k: 'walker', a: wk, t: 3, x0: -10, x1: 3.2, z: 3.4, sp: 1.3 });
    var mtg = [[-7.6, -3.4, 'talk'], [-6.0, -3.4, 'read'], [-6.8, -5.1, 'idle']];
    mtg.forEach(function (m, i) { var A = actor(people, figDraw('exec', staffLook(8000 + i * 13, { skin: (i * 2 + 1) % 6 }), { primary: '#1d1c2b', secondary: '#c3cad8' }), { shadow: false, blob: false }); A.x = m[0]; A.z = m[1]; A.y = -0.42; A.key = m[2] + '|0'; S.actors.push(A); S.anim.push({ k: 'loop', a: A, keys: [m[2] + '|0', m[2] + '|1', 'idle|0'], dt: 0.9 + i * 0.3, t: i }); });
    // tall plants, a lounge with a sofa and a TV wall showing the league
    [[-8.4, 5.6], [8.6, 6.4], [-4.0, -0.4], [2.6, -7.3]].forEach(function (p, i) {
      var g = new T.Group(); g.position.set(p[0], 0, p[1]); room.add(g);
      mesh(cylG(0.28, 0.22, 0.55, 18), std({ color: i % 2 ? '#2a2c30' : '#e8e4dc', roughness: 0.6 }), 0, 0, 0, g, true);
      var r = rng(90 + i), lm = std({ color: '#2f6a32', roughness: 0.7 });
      for (var l = 0; l < 16; l++) { var lf = mesh(new T.SphereGeometry(0.12 + r() * 0.1, 6, 5), lm, (r() - 0.5) * 0.7, 0.7 + r() * 1.4, (r() - 0.5) * 0.7, g, true); lf.scale.set(0.7, 2.2, 0.7); lf.rotation.z = (r() - 0.5) * 0.8; }
    });
    var sofa = new T.Group(); sofa.position.set(-6.6, 0, 6.0); sofa.rotation.y = Math.PI / 2; room.add(sofa);
    var sofM = std({ color: '#3a4a6a', roughness: 0.85 });
    mesh(boxG(2.6, 0.42, 0.9), sofM, 0, 0, 0, sofa, true); mesh(boxG(2.6, 0.8, 0.22), sofM, 0, 0, -0.36, sofa, true); [-1, 1].forEach(function (q) { mesh(boxG(0.22, 0.6, 0.9), sofM, q * 1.3, 0, 0, sofa, true); });
    var tv = mesh(new T.PlaneGeometry(2.6, 1.46), bas({ map: cvTex(screenCanvas('tv')), toneMapped: false }), -WX + 0.05, 2.0, 6.0, room); tv.rotation.y = Math.PI / 2; tv.receiveShadow = false;
    mesh(new T.BoxGeometry(0.04, 1.56, 2.7), black, -WX + 0.02, 2.0, 6.0, room);
    // ---- light: clean daylight from the windows, cool fill, the LED lines
    sc.add(new T.HemisphereLight('#f4f8ff', '#b8a890', 0.62));
    var sun = new T.DirectionalLight('#fff4e0', 0.85); sun.position.set(-6, 9, -14); sun.target.position.set(0, 0, 0);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -12; sun.shadow.camera.right = 12; sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -12; sun.shadow.camera.far = 40; sun.shadow.bias = -0.0006; sun.shadow.radius = 4;
    sc.add(sun); sc.add(sun.target);
    var fill = new T.DirectionalLight('#dde8ff', 0.35); fill.position.set(4, 6, 10); sc.add(fill);
    var deskLight = new T.SpotLight('#ffffff', 0.7, 12, 0.6, 0.8, 1.5); deskLight.position.set(0, H - 0.1, -0.5); deskLight.target.position.set(0, 1.2, -3.0); sc.add(deskLight); sc.add(deskLight.target);
    // ---- the mirror: the oak floor's soft reflection of the room and the people
    S.mirror = mirrorOf(room); sc.add(S.mirror);
    var mp = new T.Group(); S.mirror.add(mp);
    // ---- the receptionist
    var rcp = actor(people, repDraw('recep'), { shadow: true, mirror: S.mirror }); rcp.x = 0; rcp.y = 0.16; rcp.z = DZ - 0.62; rcp.key = 'clasp|smile|0|0'; S.actors.push(rcp);
    S.npc = rcp; S.brain = npcBrain(rcp, { g: 'clasp', mood: 'smile', idleG: ['gesture'] }); S.brains.push(S.brain);
    S.npcHead = function () { return new T.Vector3(rcp.x, rcp.y + 1.6, rcp.z); };
    S.cam = new T.PerspectiveCamera(50, 1, 0.05, 90);
    S.eye = ctx.eye;
    // you come in looking at the open office, then turn to the front desk; you stand a little to her left
    S.path = { from: new T.Vector3(-2.8, S.eye, 8.2), to: new T.Vector3(-1.9, S.eye, 1.7), look0: new T.Vector3(5.6, 1.2, -2.6), look: new T.Vector3(0.35, 1.3, DZ - 0.65), close: new T.Vector3(-0.8, S.eye, -0.4) };
    S.grade = { lift: [0.0, 0.006, 0.014], gain: [0.98, 1.0, 1.03], sat: 1.03, exp: 1.02, bloom: 0.5, vig: 0.28 };
    S.panelLook = new T.Vector3(0.1, 0.42, DZ - 0.65);
    return S;
  }
  // what's on the screens around the agency
  function screenCanvas(kind, seed) {
    var c = mk(256, 150), g = c.getContext('2d'), r = rng(hash(kind + (seed || 0)));
    g.fillStyle = kind === 'tv' ? '#0a1430' : '#f4f6fa'; g.fillRect(0, 0, 256, 150);
    if (kind === 'tv') {
      var gr = g.createLinearGradient(0, 0, 256, 150); gr.addColorStop(0, '#1a3a8a'); gr.addColorStop(1, '#0a1430'); g.fillStyle = gr; g.fillRect(0, 0, 256, 150);
      g.fillStyle = '#d8a060'; g.fillRect(20, 70, 216, 60); g.fillStyle = '#ffffff'; g.fillRect(20, 98, 216, 2); g.fillStyle = '#ff5a4e'; g.fillRect(0, 120, 256, 30);
      g.fillStyle = '#ffffff'; g.font = '700 16px sans-serif'; g.fillText('HTV · LIVE', 10, 141); g.font = '800 22px sans-serif'; g.fillText('FREE AGENCY TRACKER', 10, 34);
      for (var i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#2ec4b6' : '#ffd23f'; g.fillRect(30 + i * 34, 76 + (i % 3) * 8, 6, 14); }
      return c;
    }
    g.fillStyle = '#16181d'; g.fillRect(0, 0, 256, 16); g.fillStyle = '#3a6df0'; g.fillRect(6, 5, 40, 6);
    if (kind === 'deal') {
      g.fillStyle = '#16181d'; g.font = '700 14px sans-serif'; g.fillText('TERM SHEET', 12, 36);
      for (var k = 0; k < 7; k++) { g.fillStyle = '#c8ccd4'; g.fillRect(12, 46 + k * 13, 140 + r() * 80, 5); }
      g.fillStyle = '#2ec4b6'; g.fillRect(180, 120, 60, 18);
    } else if (kind === 'chart' || kind === 'stats') {
      g.strokeStyle = '#3a6df0'; g.lineWidth = 3; g.beginPath(); for (var x = 0; x < 9; x++) { var y = 120 - x * 8 - r() * 26; if (x) g.lineTo(14 + x * 28, y); else g.moveTo(14, y); } g.stroke();
      for (var b = 0; b < 6; b++) { g.fillStyle = b % 2 ? '#2ec4b6' : '#ffb14a'; var h = 20 + r() * 50; g.fillRect(150 + b * 16, 140 - h, 10, h); }
    } else {
      for (var m = 0; m < 8; m++) { g.fillStyle = m === 1 ? '#dfe8ff' : '#ffffff'; g.fillRect(6, 22 + m * 15, 244, 13); g.fillStyle = '#16181d'; g.fillRect(12, 26 + m * 15, 40 + r() * 30, 4); g.fillStyle = '#9aa0ac'; g.fillRect(70, 26 + m * 15, 90 + r() * 60, 4); }
    }
    return c;
  }

  // ------------------------------------------------------------------ who you are (for the camera and the lines)
  function who(st) {
    var p = st.player || {}, h = (p.look && p.look.heightIn) || 78;
    return { h: h, short: h < 72, chosen: p.origin === 'c_chosen', name: p.name || 'Rookie', last: String(p.name || 'Rookie').split(' ').slice(-1)[0] };
  }
  function eyeOf(h) { return clamp(h * 0.0254 * 0.935, 1.45, 2.15); }

  // ------------------------------------------------------------------ the lines
  // A line: { t: text ({WORD} glows gold), mood, g (gesture), pause (s, before the next), hop (a surprised jump), voice }
  // v36: more places plug in here (stores.js): PLACES[kind] = { label, name, npc, pitch, theme, build(ctx), lines(st, W, first),
  // html(api), wire(api), tab, thumb(g, px, r, W, H) }
  var PLACES = {};
  function lines(st, kind) {
    var W = who(st), M = MN(), first = !M || !M.met(st, kind), A = M && M.agentOf(st);
    if (PLACES[kind]) return PLACES[kind].lines(st, W, first);
    if (kind === 'bank') {
      var welcome = [
        { t: 'Hello! Welcome to the bank!', mood: 'smile', g: 'gesture' },
        { t: 'You must be that new basketball player I\'ve been seeing around!', mood: 'open', g: 'point' },
        { t: 'We get a lot of those!', mood: 'laugh', g: 'clasp', pause: 0.2 },
        { t: 'Here to take out a {LOAN}?', mood: 'smile', g: 'gesture' }
      ];
      if (!first) {
        var debt = M ? M.loanView(st).debt : 0;
        return [debt > 0 ? { t: 'Welcome back! Don\'t worry about that {LOAN}. Payday takes care of it.', mood: 'smile', g: 'gesture' }
          : pickLine(st, 'bankback', [{ t: 'Welcome back! Another {LOAN}, or just checking on that contract?', mood: 'smile', g: 'gesture' }, { t: 'Ah, my favourite customer! What can First Hardwood do for you today?', mood: 'open', g: 'spread' }])];
      }
      if (W.short && W.chosen) return [
        { t: 'Oh, I almost didn\'t see you there, little guy!', mood: 'laugh', g: 'point', pause: 0.6 },
        { t: 'Wait, no way… You\'re the Chosen One?!', mood: 'shock', g: 'spread', hop: 1, voice: 1.25, pause: 0.5 },
        { t: 'Sorry! Sorry. I am SO sorry. Welcome to the bank!', mood: 'open', g: 'gesture' },
        { t: 'Here to take out a {LOAN}? For you? Anything.', mood: 'smile', g: 'gesture' }
      ];
      if (W.short) return [{ t: 'Oh, I almost didn\'t see you there, little guy!', mood: 'laugh', g: 'point', pause: 0.45 }].concat(welcome);
      if (W.chosen) return [
        { t: 'Hello! Welcome to the ba—', mood: 'smile', g: 'gesture', cut: 1 },
        { t: 'Hold on. Is that… It IS. The Chosen One. In MY bank.', mood: 'shock', g: 'spread', hop: 1, voice: 1.2, pause: 0.5 },
        { t: 'My son has your poster over his bed! We do NOT get a lot of those.', mood: 'laugh', g: 'point' },
        { t: 'Here to take out a {LOAN}? For you? Anything.', mood: 'smile', g: 'gesture' }
      ];
      return welcome;
    }
    // the agency
    var ask = { t: 'Here for an agent?', mood: 'smile', g: 'gesture' };
    if (!first) return [A ? { t: 'Welcome back! ' + A.name.split(' ')[0] + ' says hi. Want to look at the roster again?', mood: 'smile', g: 'gesture' } : { t: 'Welcome back! Still looking for an agent?', mood: 'smile', g: 'gesture' }];
    if (W.short) {
      var L = [
        { t: 'Security, you let a fan get in…', mood: 'flat', g: 'point', pause: 0.7 },
        { t: 'Wait, you\'re part of the league?', mood: 'shock', g: 'clasp', hop: 1, voice: 1.15, pause: 0.5 }
      ];
      if (W.chosen) L.push({ t: 'Wait, oh my… You\'re THE Chosen One?!', mood: 'shock', g: 'spread', hop: 1, voice: 1.3, pause: 0.6 }, { t: 'I am so, so sorry. Welcome to The Agency!', mood: 'open', g: 'gesture' });
      else L.push({ t: 'Oh! Sorry about that. Hello, welcome to The Agency!', mood: 'laugh', g: 'gesture' });
      L.push(ask);
      return L;
    }
    if (W.chosen) return [
      { t: 'Hello, welcome to The Ag—', mood: 'smile', g: 'gesture', cut: 1 },
      { t: 'Oh. Oh my. Everyone in this building has been trying to sign you since high school.', mood: 'shock', g: 'spread', hop: 1, voice: 1.15, pause: 0.4 },
      { t: 'Please pretend I didn\'t just say that.', mood: 'laugh', g: 'clasp', pause: 0.3 },
      { t: 'Welcome to The Agency. Here for an agent?', mood: 'smile', g: 'gesture' }
    ];
    return [{ t: 'Hello, welcome to The Agency!', mood: 'smile', g: 'gesture', pause: 0.25 }, ask];
  }
  function pickLine(st, k, list) { return list[hash(k + (st.season || 0) + ((st.player && st.player.name) || '')) % list.length]; }

  // ------------------------------------------------------------------ styles (injected once; cy- classes)
  var CSS_DONE = false;
  function css() {
    if (CSS_DONE) return; CSS_DONE = true;
    var s = document.createElement('style'); s.id = 'cy-css';
    s.textContent = [
      '.cy{position:fixed;inset:0;z-index:60;background:#000;overflow:hidden;font-family:"Pixelify Sans",system-ui,sans-serif;color:#f4f1ff;-webkit-user-select:none;user-select:none;touch-action:manipulation}',
      '.cy canvas.cy-cv{position:absolute;inset:0;width:100%;height:100%;display:block}',
      '.cy-fb{position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 30%,#4a3418,#0c0806)}.cy.agency .cy-fb{background:radial-gradient(120% 80% at 50% 30%,#dfe9f4,#8a9cb0)}',
      '.cy-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;background:linear-gradient(#000a,#0000);z-index:5;transition:opacity .4s}',
      '.cy-back{font:700 13px "Press Start 2P",monospace;color:#fff;background:#0008;border:2px solid #fff5;border-radius:10px;padding:9px 12px;cursor:pointer}',
      '.cy.bank .cy-back{border-color:#e2bd5c88;color:#ffe9a8}.cy-back:active{transform:scale(.95)}',
      '.cy-place{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.05}.cy-place small{font:700 9px "Press Start 2P",monospace;opacity:.7;letter-spacing:.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cy.store .cy-place small{letter-spacing:0}.cy-place b{font:800 21px "Barlow Condensed",sans-serif;letter-spacing:.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.cy.bank .cy-place b{color:#ffe29a;font-family:Georgia,"Times New Roman",serif;font-weight:700;letter-spacing:.01em;font-size:17px}',
      '.cy-cash{font:800 19px "Barlow Condensed",sans-serif;background:#0009;border:2px solid #4bd66f88;color:#8af0a8;border-radius:10px;padding:6px 10px;transition:transform .2s}.cy-cash.bump{animation:cyBump .7s ease}',
      '@keyframes cyBump{0%{transform:scale(1)}30%{transform:scale(1.18);box-shadow:0 0 22px #4bd66f}100%{transform:scale(1)}}',
      '.cy-title{position:absolute;left:0;right:0;top:34%;text-align:center;pointer-events:none;opacity:0;transition:opacity 1s,transform 1.6s;transform:translateY(8px);z-index:4}',
      '.cy-title.on{opacity:1;transform:none}.cy-title small{display:block;font:700 10px "Press Start 2P",monospace;letter-spacing:.3em;color:#fff;opacity:.8;margin-bottom:10px}',
      '.cy-title b{display:block;font:700 34px Georgia,"Times New Roman",serif;letter-spacing:.08em;background:linear-gradient(#fff6d0,#e6bb4c 48%,#a8781e 52%,#f6d888);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #3a2608) drop-shadow(0 0 18px #ffcc6655)}',
      '.cy.agency .cy-title b{font:800 42px "Barlow Condensed",sans-serif;letter-spacing:.3em;background:none;color:#fff;-webkit-text-fill-color:#fff;filter:drop-shadow(0 2px 14px #0006)}',
      '.cy-tap{position:absolute;z-index:3;transform:translate(-50%,-100%);font:700 10px "Press Start 2P",monospace;letter-spacing:.14em;color:#fff;text-shadow:0 0 8px #000,0 1px 0 #000;pointer-events:none;opacity:0;white-space:nowrap;transition:opacity .5s}',
      '.cy-tap.on{animation:cyBlink 2.4s ease-in-out infinite}.cy.bank .cy-tap{color:#ffe7a6}',
      '@keyframes cyBlink{0%,100%{opacity:.12}50%{opacity:.62}}',
      '.cy-tap i{display:block;width:8px;height:8px;margin:6px auto 0;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg)}',
      '.cy-dlg{position:absolute;left:10px;right:10px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:6;min-height:112px;padding:16px 16px 22px;border-radius:14px;transform:translateY(130%);transition:transform .45s cubic-bezier(.2,.9,.25,1.1);cursor:pointer}',
      '.cy-dlg.on{transform:none}.cy-dlg .nm{position:absolute;top:-13px;left:14px;font:700 10px "Press Start 2P",monospace;padding:6px 9px;border-radius:7px;letter-spacing:.06em}',
      '.cy-dlg p{margin:4px 0 0;font:600 19px/1.28 "Pixelify Sans",sans-serif;min-height:50px}.cy-dlg .nx{position:absolute;right:14px;bottom:8px;font:700 9px "Press Start 2P",monospace;opacity:0}.cy-dlg.done .nx{animation:cyBlink 1.4s infinite}',
      '.cy.bank .cy-dlg{background:linear-gradient(#1c1509f2,#0e0a05f2);border:2px solid #c9a24a;box-shadow:0 0 0 4px #00000066,inset 0 0 0 1px #ffe8a833,0 12px 40px #000a}',
      '.cy.bank .cy-dlg .nm{background:#c9a24a;color:#1c1408}.cy.agency .cy-dlg{background:#fbfcfef4;color:#16181d;border:1px solid #fff;box-shadow:0 14px 40px #0004;backdrop-filter:blur(8px)}.cy.agency .cy-dlg .nm{background:#16181d;color:#fff}',
      '.cy-gold{color:#ffd23f;text-shadow:0 0 6px #ffc400,0 0 16px #ffb000aa;animation:cyGold 1.6s ease-in-out infinite}',
      '@keyframes cyGold{0%,100%{text-shadow:0 0 6px #ffc400,0 0 14px #ffb00088}50%{text-shadow:0 0 10px #ffd84a,0 0 26px #ffb000}}',
      '.cy-panel{position:absolute;left:0;right:0;bottom:0;z-index:7;max-height:70%;display:flex;flex-direction:column;transform:translateY(105%);transition:transform .55s cubic-bezier(.18,.9,.22,1);border-radius:20px 20px 0 0;padding-bottom:env(safe-area-inset-bottom)}',
      '.cy-panel.on{transform:none}.cy-pscroll{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:4px 14px 16px;flex:1 1 auto;min-height:0;max-height:calc(70vh - 84px);max-height:calc(70dvh - 84px);overscroll-behavior:contain;touch-action:pan-y}',
      // v35.3: the menu body is the panel's flex child, so the list scrolls inside it (before, it just ran off the bottom of a phone)
      '.cy-pin{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}',
      '.cy-grab{width:44px;height:5px;border-radius:3px;margin:9px auto 6px;opacity:.4;background:currentColor}',
      '.cy.bank .cy-panel{background:linear-gradient(#17110af8,#0b0805fb);border-top:2px solid #c9a24a;color:#f6ecd0;box-shadow:0 -10px 40px #000c}',
      '.cy.agency .cy-panel{background:#f7f8faf8;color:#16181d;border-top:1px solid #fff;box-shadow:0 -10px 40px #0003}',
      '.cy-tabs{display:flex;gap:6px;padding:0 14px 8px}.cy-tabs button{flex:1;font:700 9px "Press Start 2P",monospace;letter-spacing:.04em;padding:10px 4px;border-radius:9px;border:1.5px solid #c9a24a66;background:#0000;color:#e8d6a6;cursor:pointer}',
      '.cy-tabs button.on{background:linear-gradient(#f2d27a,#c9962e);color:#1c1408;border-color:#ffe8a8}',
      '.cy-h2{font:800 13px "Barlow Condensed",sans-serif;letter-spacing:.2em;opacity:.7;margin:12px 0 6px}',
      '.ln-lim{font:600 15px "Pixelify Sans";opacity:.9;margin:4px 0 10px;text-align:center}.ln-lim b{color:#ffd23f}',
      '.ln-amt{display:flex;align-items:stretch;gap:8px}.ln-arw{width:54px;border-radius:12px;border:2px solid #c9a24a;background:linear-gradient(#3a2c12,#1a1208);color:#ffd23f;font:700 26px sans-serif;cursor:pointer;transition:transform .08s,box-shadow .2s}',
      '.ln-arw:active,.ln-arw.held{transform:scale(.92);box-shadow:0 0 16px #ffc40088}',
      '.ln-disp{flex:1;border-radius:14px;padding:8px 6px 6px;text-align:center;background:radial-gradient(120% 120% at 50% 0,#2e2410,#0d0905);border:2px solid #e2bd5c;box-shadow:inset 0 0 22px #00000099,0 0 24px #ffc4002a}',
      '.ln-disp small{display:block;font:700 8px "Press Start 2P",monospace;letter-spacing:.14em;color:#c9a24a}',
      '.ln-disp input{width:100%;background:transparent;border:0;outline:0;text-align:center;font:800 34px "Barlow Condensed",sans-serif;color:#ffe29a;letter-spacing:.02em;padding:2px 0;text-shadow:0 0 14px #ffb40055}',
      '.ln-disp input:focus{color:#fff}.ln-disp.bump input{animation:cyNum .25s ease}@keyframes cyNum{0%{transform:scale(1)}40%{transform:scale(1.06)}100%{transform:scale(1)}}',
      '.ln-steps{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:6px;margin:10px 0 4px}.ln-steps button{font:800 18px "Barlow Condensed",sans-serif;padding:9px 0;border-radius:10px;cursor:pointer;border:1.5px solid #c9a24a99;background:#1e1609;color:#f2dca0;transition:transform .08s}',
      '.ln-steps button.big{font-size:20px;border-color:#e2bd5c;background:linear-gradient(#3a2c12,#1e1609);color:#ffd23f}.ln-steps button:active{transform:scale(.93)}.ln-steps button.off,.ln-arw.off{opacity:.35}',
      '.ln-terms{margin:10px 0;border:1px solid #c9a24a55;border-radius:12px;padding:8px 12px;background:#0006}.ln-terms div{display:flex;justify-content:space-between;gap:10px;padding:4px 0;font:600 14px "Pixelify Sans"}.ln-terms div b{font:800 17px "Barlow Condensed";color:#ffe29a;white-space:nowrap}',
      '.ln-terms div.tot{border-top:1px solid #c9a24a44;margin-top:3px;padding-top:7px}.ln-terms div.tot b{color:#ffd23f;font-size:20px}.ln-terms p{margin:6px 0 2px;font:500 12.5px/1.35 "Pixelify Sans";opacity:.78}',
      '.cy-go{width:100%;margin-top:6px;padding:14px;border-radius:14px;cursor:pointer;font:700 12px "Press Start 2P",monospace;letter-spacing:.06em;border:2px solid #ffe8a8;background:linear-gradient(#f6da86,#c9962e);color:#1c1408;box-shadow:0 4px 0 #6a4a10,0 0 26px #ffc40044;transition:transform .1s}',
      '.cy-go:active{transform:translateY(3px);box-shadow:0 1px 0 #6a4a10}.cy-go.off{filter:grayscale(.7);opacity:.5}.cy-go.conf{background:linear-gradient(#8af0a8,#2fae63);border-color:#c8ffd8;box-shadow:0 4px 0 #1d6e3a,0 0 26px #4bd66f66}',
      '.cy-done{display:block;margin:10px auto 4px;font:700 9px "Press Start 2P",monospace;background:none;border:0;color:inherit;opacity:.6;padding:8px;cursor:pointer}',
      '.ct-card{position:relative;border-radius:16px;padding:16px 14px;margin-top:4px;text-align:center;background:linear-gradient(160deg,#f8f1dc,#e6d6a8);color:#24190a;box-shadow:inset 0 0 0 2px #c9a24a,inset 0 0 0 5px #f8f1dc,inset 0 0 0 6px #c9a24a88,0 8px 26px #0009}',
      '.ct-card small{display:block;font:700 8px "Press Start 2P",monospace;letter-spacing:.14em;color:#8a6a2a}.ct-team{font:800 16px "Barlow Condensed";letter-spacing:.12em;margin-bottom:10px}',
      '.ct-big{display:block;font:800 40px/1 "Barlow Condensed",sans-serif;margin:8px 0 2px}.ct-big i{font-style:normal;font-size:17px;opacity:.6;margin-left:4px}',
      '.ct-sub{font:600 15px "Pixelify Sans";font-style:italic;opacity:.72;margin:4px 0}.ct-tag{display:inline-block;margin:6px 0 2px;font:700 9px "Press Start 2P",monospace;letter-spacing:.12em;padding:5px 8px;border-radius:6px;background:#24190a;color:#ffd23f}',
      '.ct-cap{font:800 15px "Barlow Condensed";letter-spacing:.06em;margin-top:6px;color:#6a1a1a}.ct-ok{font:700 13px "Pixelify Sans";color:#1d6e3a;margin-top:4px}',
      '.ct-held{font:500 13px/1.35 "Pixelify Sans";opacity:.82;margin:12px 4px 0;text-align:left}.ct-held b{font-weight:700}',
      '.ct-card.reveal .ct-big{animation:ctIn .9s cubic-bezier(.2,.9,.3,1.2)}@keyframes ctIn{0%{opacity:0;transform:scale(.7);filter:blur(6px)}100%{opacity:1;transform:none;filter:none}}',
      '.rp-debt{text-align:center;margin:6px 0}.rp-debt b{display:block;font:800 38px "Barlow Condensed";color:#ff8a7a}.rp-debt small{font:700 8px "Press Start 2P";letter-spacing:.14em;opacity:.7}',
      // the agency
      '.ag-intro{border-radius:16px;padding:14px;background:#16181d;color:#fff;margin-top:2px}.ag-intro b{font:800 22px "Barlow Condensed";letter-spacing:.28em}.ag-intro p{margin:6px 0 10px;font:500 15px/1.38 "Pixelify Sans";opacity:.92}',
      '.ag-keys{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ag-keys div{background:#ffffff12;border-radius:10px;padding:8px;font:500 12px/1.3 "Pixelify Sans"}.ag-keys div b{display:block;font:800 14px "Barlow Condensed";letter-spacing:.14em;margin-bottom:2px}',
      '.ag-keys .kc b{color:#8ab8ff}.ag-keys .kn b{color:#ffd27a}',
      '.ag-sort{display:flex;gap:6px;margin:12px 0 8px;align-items:center}.ag-sort small{font:700 8px "Press Start 2P";opacity:.55;margin-right:2px}.ag-sort button{font:800 13px "Barlow Condensed";letter-spacing:.08em;padding:6px 10px;border-radius:20px;border:1px solid #16181d33;background:#fff;color:#16181d;cursor:pointer}.ag-sort button.on{background:#16181d;color:#fff}',
      '.ag-card{display:grid;grid-template-columns:64px 1fr;gap:10px;background:#fff;border-radius:16px;padding:12px;margin-bottom:9px;box-shadow:0 2px 10px #0000000f,inset 0 0 0 1px #16181d10;transition:transform .2s,box-shadow .2s}',
      '.ag-card.sel{box-shadow:0 6px 22px #3a6df033,inset 0 0 0 2px #3a6df0}.ag-card.mine{box-shadow:inset 0 0 0 2px #2fae63,0 4px 16px #2fae6322}',
      '.ag-pic{width:64px;height:64px;border-radius:12px;background:linear-gradient(#e8edf6,#c8d2e2);overflow:hidden;position:relative}.ag-pic img{position:absolute;left:50%;top:2px;width:72px;transform:translateX(-50%);image-rendering:pixelated}',
      '.ag-nm{font:800 19px/1 "Barlow Condensed";letter-spacing:.02em}.ag-nm i{font-style:normal;font-weight:600;opacity:.55;font-size:15px}.ag-ds{font:500 13px/1.3 "Pixelify Sans";opacity:.78;margin:3px 0 7px}',
      '.ag-bar{display:grid;grid-template-columns:96px 1fr 34px;align-items:center;gap:6px;margin:3px 0}.ag-bar small{font:800 11px "Barlow Condensed";letter-spacing:.12em;opacity:.7}.ag-bar b{font:800 15px "Barlow Condensed";text-align:right}',
      '.ag-seg{display:flex;gap:2px}.ag-seg i{flex:1;height:8px;border-radius:2px;background:#16181d14}.ag-seg.c i.f{background:linear-gradient(#6aa0ff,#3a6df0)}.ag-seg.n i.f{background:linear-gradient(#ffd27a,#f0a020)}',
      '.ag-cmp{font:700 11px "Barlow Condensed";letter-spacing:.06em;margin-left:4px}.ag-cmp.up{color:#1d8a4a}.ag-cmp.dn{color:#c0392b}',
      '.ag-foot{grid-column:1/3;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;border-top:1px dashed #16181d22;padding-top:9px}',
      '.ag-fee b{display:block;font:800 22px/1 "Barlow Condensed"}.ag-fee small{font:700 7px "Press Start 2P";letter-spacing:.12em;opacity:.55}',
      '.ag-hire{font:700 10px "Press Start 2P";letter-spacing:.04em;padding:11px 12px;border-radius:11px;border:0;background:#16181d;color:#fff;cursor:pointer;transition:transform .1s;white-space:nowrap}.ag-hire:active{transform:scale(.95)}',
      '.ag-hire.conf{background:#2fae63}.ag-hire.off{background:#d8dce4;color:#6a7080}.ag-hire.fire{background:#fff;color:#c0392b;box-shadow:inset 0 0 0 2px #c0392b}',
      '.ag-need{font:600 12px "Pixelify Sans";color:#c0392b;text-align:right}.ag-need button{font:inherit;color:#3a6df0;background:none;border:0;padding:0;text-decoration:underline;cursor:pointer}',
      '.ag-mine{border-radius:16px;padding:12px;margin:12px 0 4px;background:linear-gradient(135deg,#e9f8ef,#fff);box-shadow:inset 0 0 0 1px #2fae6355}.ag-mine small{font:700 8px "Press Start 2P";letter-spacing:.12em;color:#1d8a4a}',
      '.ag-know{margin-top:8px;border-radius:12px;background:#16181d;color:#fff;padding:10px 12px}.ag-know small{color:#8ab8ff}.ag-know b{display:block;font:800 26px "Barlow Condensed"}.ag-know p{margin:2px 0 0;font:600 12px "Pixelify Sans";opacity:.85}',
      '.ag-know .cap{font:800 13px "Barlow Condensed";letter-spacing:.06em;color:#ffb4a8;margin-top:3px}',
      '.cy.agency .cy-done{color:#16181d}',
      '.cy-toast{position:absolute;left:50%;top:66%;z-index:9;transform:translate(-50%,calc(-100% + 10px));opacity:0;transition:all .4s;padding:12px 16px;border-radius:12px;font:700 15px "Pixelify Sans";text-align:center;max-width:86%;pointer-events:none}',
      '.cy-toast.on{opacity:1;transform:translate(-50%,-100%)}.cy-toast::after{content:"";position:absolute;left:50%;top:-9px;margin-left:-8px;border:8px solid transparent;border-top:0;border-bottom:9px solid;border-bottom-color:inherit}.cy.bank .cy-toast::after{color:#c9a24a;border-bottom-color:#c9a24a}.cy.agency .cy-toast::after{border-bottom-color:#16181df0}.cy.bank .cy-toast{background:#1c1509f0;border:2px solid #c9a24a;color:#ffe9a8}.cy.agency .cy-toast{background:#16181df0;color:#fff}',
      '.cy-coins{position:absolute;inset:0;pointer-events:none;z-index:8;overflow:hidden}.cy-coins i{position:absolute;width:14px;height:8px;border-radius:2px;background:linear-gradient(#a8f0b8,#3aa860);box-shadow:0 0 0 1px #1d6e3a;animation:cyFall 1.6s ease-in forwards}',
      '@keyframes cyFall{0%{transform:translateY(-20px) rotate(0)}100%{transform:translateY(105vh) rotate(720deg);opacity:.2}}',
      '.cy-skip{position:absolute;right:10px;bottom:calc(140px + env(safe-area-inset-bottom));z-index:6;font:700 8px "Press Start 2P";background:#0007;color:#fff;border:1px solid #fff4;border-radius:8px;padding:7px 9px;opacity:0;pointer-events:none;transition:opacity .3s}.cy-skip.on{opacity:.75;pointer-events:auto}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ open a place
  function open(kind, ctx) {
    ctx = ctx || {};
    kind = PLACES[kind] || kind === 'agency' ? kind : 'bank';
    var PL = PLACES[kind] || null;
    var st = ctx.state, M = MN(), app = ctx.app || document.getElementById('app') || document.body;
    var Snd = ctx.Snd || { play: function () {}, tone: function () {}, muted: true };
    if (!st || !M) return null;
    M.ensure(st);
    css();
    var W = who(st), eye = eyeOf(W.h), team = null;
    try { team = HR.Sim && HR.Sim.myTeam ? HR.Sim.myTeam(st) : null; } catch (e) { team = null; }
    var root = el('div', 'cy ' + kind + (PL ? ' store ' + (PL.theme || '') : ''));
    var cv = el('canvas', 'cy-cv'); root.appendChild(cv);
    var npcName = PL ? PL.npc : kind === 'bank' ? 'TELLER' : 'RECEPTION';
    var plSmall = PL ? (PL.top || PL.label) : kind === 'bank' ? 'THE BANK' : 'SPORTS MANAGEMENT', plName = PL ? PL.name : kind === 'bank' ? 'First Hardwood Trust' : 'THE AGENCY';
    root.insertAdjacentHTML('beforeend',
      '<div class="cy-top"><button class="cy-back" type="button">‹ CITY</button><div class="cy-place"><small>' + esc(plSmall) + '</small><b>' + esc(plName) + '</b></div><div class="cy-cash">' + esc(usd(st.player.cash)) + '</div></div>' +
      '<div class="cy-title"><small>WELCOME TO</small><b>' + esc(PL ? PL.name.toUpperCase() : kind === 'bank' ? 'FIRST HARDWOOD TRUST' : 'THE AGENCY') + '</b></div>' +
      '<div class="cy-tap">TAP TO INTERACT<i></i></div>' +
      '<div class="cy-dlg"><span class="nm">' + npcName + '</span><p></p><span class="nx">▼</span></div>' +
      '<div class="cy-panel"><div class="cy-grab"></div><div class="cy-pin"></div></div>' +
      '<div class="cy-toast"></div><div class="cy-coins"></div>');
    app.appendChild(root);
    var $ = function (q) { return root.querySelector(q); };
    var dlg = $('.cy-dlg'), dlgP = $('.cy-dlg p'), tap = $('.cy-tap'), panel = $('.cy-panel'), pin = $('.cy-pin'), cashEl = $('.cy-cash'), titleEl = $('.cy-title'), toastEl = $('.cy-toast');
    var alive = true, resolveRun, timers = [];
    var later = function (ms, fn) { var id = setTimeout(function () { if (alive) { try { fn(); } catch (e) { console.warn('city', e); } } }, ms); timers.push(id); return id; };
    var promise = new Promise(function (res) { resolveRun = res; });

    // ---- the 3D room
    var S = null, gl = null;
    try { gl = gfxInit(cv); } catch (e) { gl = null; }
    if (gl) {
      try { S = PL ? PL.build({ eye: eye, team: team, city: team ? team.city : '', st: st }) : kind === 'bank' ? buildBank({ eye: eye, team: team }) : buildAgency({ eye: eye, team: team, city: team ? team.city : '' }); }
      catch (e) { console.warn('city scene', e); S = null; }
    }
    if (!S) { cv.style.display = 'none'; root.insertBefore(el('div', 'cy-fb'), cv.nextSibling); gfxDispose(); gl = null; }
    // the gold and glass get a reflection of the room around them (one cube snapshot when the room is built)
    if (S && TH().WebGLCubeRenderTarget) {
      try {
        var T = TH(), crt = new T.WebGLCubeRenderTarget(128, { format: T.RGBFormat, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
        var cc = new T.CubeCamera(0.1, 60, crt); cc.position.set(0, 2.2, 0.5); S.scene.add(cc); cc.update(R.rd, S.scene); S.env = crt;
        S.scene.traverse(function (o) { var m = o.material; if (m && m.isMeshStandardMaterial && (m.metalness > 0.3 || m.roughness < 0.3)) { m.envMap = crt.texture; m.envMapIntensity = m.metalness > 0.5 ? 1.1 : 0.5; m.needsUpdate = true; } });
      } catch (e) { console.warn('city env', e); }
    }

    // ---- the camera: in through the door (about 3 s), then your eyes settle on the teller / receptionist
    var t0 = performance.now(), last = t0, T0 = 0, phase = 'enter', camK = 0, interactK = 0, panelK = 0, blurK = 0, fade = 1, fadeTo = 0;
    var camPos = S ? S.path.from.clone() : null, camLook = S ? (S.path.look0 || S.path.look).clone() : null;
    var shake = 0, snap = false;
    // with a menu up, aim the camera low enough that the face sits in the middle of the strip left above the menu
    function panelLookNow(base) {
      var T = TH(), h = root.clientHeight || 640, rr = root.getBoundingClientRect(), pr = panel.getBoundingClientRect();
      var top = clamp(pr.top - rr.top, h * 0.2, h), want = Math.max(96, (64 + top) / 2);
      var face = S.npcHead().clone(); face.y -= 0.32;
      var dx = face.x - base.x, dz = face.z - base.z, dist = Math.sqrt(dx * dx + dz * dz);
      var ndc = 1 - 2 * want / h, ang = Math.atan(ndc * Math.tan(S.cam.fov * Math.PI / 360));
      var pitch = Math.atan2(face.y - base.y, dist) - ang;
      return new T.Vector3(face.x, base.y + Math.tan(pitch) * dist, face.z);
    }
    function camUpdate(t, dt) {
      if (!S) return;
      var T = TH(), P = S.path;
      var walk = smoother(clamp(T0 / 3.2, 0, 1));
      var base = P.from.clone().lerp(P.to, walk);
      var bob = Math.sin(T0 * 7.6) * 0.025 * (1 - walk) * (walk > 0 ? 1 : 0);
      base.y += bob;
      var iK = smoother(interactK), pK = smoother(panelK);
      base.lerp(P.close, iK * 0.42);
      var look = P.look0 ? P.look0.clone().lerp(P.look, smoother(clamp((T0 - 0.2) / 3.0, 0, 1))) : P.look.clone();
      // when a menu is up, the view lifts a little so the person stays in the top part of the screen
      if (pK > 0) look.lerp(panelLookNow(base), pK); base.y += pK * 0.05;
      look.y += pK * -0.05; base.z += pK * 0.25;
      // breathing / handheld
      base.x += Math.sin(t * 0.37) * 0.012 + Math.sin(t * 0.91) * 0.005; base.y += Math.sin(t * 0.53) * 0.008;
      look.x += Math.sin(t * 0.29) * 0.02;
      if (shake > 0) { shake = Math.max(0, shake - dt); base.x += (Math.random() - 0.5) * shake * 0.05; base.y += (Math.random() - 0.5) * shake * 0.04; }
      camPos.lerp(base, snap ? 1 : Math.min(1, dt * 6)); camLook.lerp(look, snap ? 1 : Math.min(1, dt * 5)); snap = false;
      S.cam.position.copy(camPos); S.cam.lookAt(camLook);
      // a portrait phone sees less across: widen the lens a touch so the teller and the counter both fit
      var asp = S.cam.aspect, fov = asp < 0.7 ? 62 : asp < 1 ? 56 : 48;
      fov -= iK * 3; if (Math.abs(S.cam.fov - fov) > 0.01) { S.cam.fov = fov; S.cam.updateProjectionMatrix(); }
    }
    function animUpdate(t, dt) {
      if (!S) return;
      S.brains.forEach(function (B) { B.tick(dt); });
      S.anim.forEach(function (a) {
        if (a.k === 'loop') { a.t += dt; var i = Math.floor(a.t / a.dt) % a.keys.length; a.a.key = a.keys[i]; }
        else if (a.k === 'shaft') { a.o.material.opacity = 0.055 + Math.sin(t * 0.4 + a.ph) * 0.02; }
        else if (a.k === 'guard') { a.t += dt; a.a.key = 'clasp|' + (Math.floor(a.t / 3.1) % 5 === 4 ? 'sleep' : 'flat') + '|0|0'; a.a.sy = 1 + Math.sin(a.t * 1.6) * 0.005; }
        else if (a.k === 'fn') a.fn(t, dt);   // v36: a place's own little animation (stores.js)
        else if (a.k === 'walker') {
          a.t -= dt;
          if (a.t <= 0 && !a.on) { a.on = true; a.x = a.x0; a.dir = 1; a.a.vis = true; }
          if (a.on) {
            a.x += a.sp * dt; a.a.x = a.x; a.a.z = a.z;
            a.a.key = 'walk|' + (Math.floor(a.x * 2.2) % 4 + 4) % 4 + '|' + (a.dir > 0 ? 'r' : 'l');
            a.a.y = Math.abs(Math.sin(a.x * 2.2 * Math.PI / 2)) * 0.02;
            if (a.x > a.x1) { a.on = false; a.a.vis = false; a.t = 9 + Math.random() * 8; }
          }
        }
      });
      if (S.chand) S.chand.forEach(function (c, i) { c.rotation.y = Math.sin(t * 0.15 + i) * 0.04; });
      if (S.vaultLight) S.vaultLight.intensity = 0.85 + Math.sin(t * 1.3) * 0.06;
      if (S.cash) { var k = clamp((t - S.cash.t0) / 0.9, 0, 1), e = easeOut(k); S.cashStack.visible = k < 1.6; S.cashStack.position.copy(S.cashFrom).lerp(S.cashTo, e); S.cashStack.position.y += Math.sin(k * Math.PI) * 0.04; if (t - S.cash.t0 > 3.2) { S.cashStack.visible = false; S.cash = null; } }
      S.actors.forEach(function (A) { A.upd(S.cam); });
    }
    // where the person's head is on screen (for TAP TO INTERACT)
    function headOnScreen() {
      if (!S) return { x: root.clientWidth / 2, y: root.clientHeight * 0.38 };
      var v = S.npcHead().clone(); v.y += 0.14; v.project(S.cam);
      return { x: (v.x * 0.5 + 0.5) * root.clientWidth, y: (-v.y * 0.5 + 0.5) * root.clientHeight };
    }
    var raf = 0, slowN = 0, pr = Math.min(1.5, window.devicePixelRatio || 1);
    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      var t = (now - t0) / 1000;
      if (phase !== 'enter' || T0 < 3.4) T0 += dt;
      interactK = clamp(interactK + (phase === 'talk' || phase === 'panel' ? dt / 1.1 : -dt / 0.9), 0, 1);
      panelK = clamp(panelK + (phase === 'panel' ? dt / 0.7 : -dt / 0.6), 0, 1);
      blurK = lerp(blurK, phase === 'panel' ? 0.0 : 0, Math.min(1, dt * 4));
      fade = lerp(fade, fadeTo, Math.min(1, dt * (fadeTo > fade ? 3.2 : 1.6)));
      if (S && gl) {
        var w = root.clientWidth || 360, h = root.clientHeight || 640;
        S.cam.aspect = w / h;
        gfxSize(w, h, pr);
        camUpdate(t, dt); animUpdate(t, dt);
        gfxFrame(S, { t: t, fade: fade, fc: [0, 0, 0], blurK: blurK });
        if (dt > 0.045) { if (++slowN > 40 && pr > 0.75) { pr = Math.max(0.75, pr - 0.25); slowN = 0; } } else slowN = Math.max(0, slowN - 1);
      }
      if (phase === 'idle') { var hp = headOnScreen(); tap.style.left = hp.x + 'px'; tap.style.top = hp.y + 'px'; }
    }
    raf = requestAnimationFrame(frame);

    // ---- arriving
    try { Snd.play('whoosh'); } catch (e) { /* ignore */ }
    later(250, function () { titleEl.classList.add('on'); });
    later(2600, function () { titleEl.classList.remove('on'); });
    later(3300, function () { if (phase === 'enter') toIdle(); });
    function toIdle() {
      phase = 'idle'; tap.classList.add('on'); tap.style.opacity = '';
      if (S) { S.brain.talk = false; S.brain.set('smile', 'clasp'); }
    }
    // the menus scroll inside themselves; the scene itself never scrolls (a focused input or scrollIntoView could nudge it)
    root.addEventListener('scroll', function () { if (root.scrollTop || root.scrollLeft) { root.scrollTop = 0; root.scrollLeft = 0; } });
    root.addEventListener('pointerdown', function (e) {
      if (!alive) return;
      if (e.target.closest('.cy-top,.cy-panel,.cy-dlg')) return;
      if (phase === 'enter') { T0 = Math.max(T0, 3.1); titleEl.classList.remove('on'); later(200, function () { if (phase === 'enter') toIdle(); }); return; }
      if (phase === 'idle') interact();
    });

    // ---- the conversation
    var lineQ = [], typing = null;
    function interact() {
      tap.classList.remove('on'); tap.style.opacity = '0';
      phase = 'talk';
      var L = lines(st, kind);
      var firstVisit = !M.met(st, kind);
      M.meet(st, kind); if (ctx.save) try { ctx.save(); } catch (e) { /* ignore */ }
      try { Snd.play('tap'); } catch (e) { /* ignore */ }
      later(firstVisit ? 700 : 450, function () { say(L, openPanel); });
    }
    function say(L, then) {
      lineQ = L.slice(); dlg.classList.add('on');
      next();
      function next() {
        var ln = lineQ.shift();
        if (!ln) { dlg.classList.remove('on'); dlg.classList.remove('done'); if (S) S.brain.talk = false; later(380, then); return; }
        typeLine(ln, function () {
          if (ln.cut) { later(260, next); return; }
          dlg.classList.add('done');
          // v45: a spoken line has been heard as it typed, so it waits less before the next one
          var auto = later((ln.spoken ? Math.max(900, 500 + ln.t.length * 14) : Math.max(1400, ln.t.length * 45)) + (ln.pause || 0) * 1000, function () { dlg.onclick = null; dlg.classList.remove('done'); next(); });
          dlg.onclick = function () { clearTimeout(auto); dlg.onclick = null; dlg.classList.remove('done'); next(); };
        });
      }
    }
    // the typewriter: a voice blip per few letters, pauses on punctuation, the mouth moves while letters appear.
    // v45: a line with a recording (cityvoice.js) plays it instead, and each word's letters come up while that word is said.
    function typeLine(ln, done) {
      var segs = [], re = /\{([^}]+)\}/g, m, i = 0, txt = ln.t;
      while ((m = re.exec(txt))) { if (m.index > i) segs.push({ t: txt.slice(i, m.index) }); segs.push({ t: m[1], gold: 1 }); i = m.index + m[0].length; }
      if (i < txt.length) segs.push({ t: txt.slice(i) });
      var total = segs.reduce(function (s, x) { return s + x.t.length; }, 0), shown = 0, acc = 0, lastT = performance.now();
      if (S) { S.brain.set(ln.mood, ln.g); S.brain.talk = true; if (ln.hop) { S.brain.hop = 0.45; shake = 0.25; try { Snd.play('whoosh'); } catch (e) { /* ignore */ } } }
      var pitch = (PL ? PL.pitch || 200 : kind === 'bank' ? 150 : 230) * (ln.voice || 1);
      var vh = speak(CV ? CV.id(kind, txt) : null), words = null;
      ln.spoken = !!vh;
      if (vh) {   // where each word starts in the typed text, to line up with the clip's word times
        words = []; var flat0 = segs.map(function (s) { return s.t; }).join(''), wre = /\S+/g, wm;
        while ((wm = wre.exec(flat0))) words.push([wm.index, wm.index + wm[0].length]);
        if (words.length * 2 !== vh.clip.t.length) words = null;   // the text no longer matches the recording: pace it by the clip's length
      }
      function voiced() {   // how many letters the voice has reached, and whether a word is being said right now
        var T = vh.time(), tt = vh.clip.t, at = 0, talk = false;
        if (!words) return { n: Math.round(total * clamp(T / Math.max(0.3, vh.clip.dur - 0.15), 0, 1)), talk: T < vh.clip.dur - 0.1 };
        for (var w = 0; w < words.length; w++) {
          var a = tt[w * 2], b = tt[w * 2 + 1];
          if (T >= b) at = w + 1 < words.length ? words[w + 1][0] : total;
          else { if (T >= a) { at = words[w][0] + Math.ceil((words[w][1] - words[w][0]) * (T - a) / Math.max(0.01, b - a)); talk = true; } break; }
        }
        return { n: at, talk: talk };
      }
      function render() {
        var left = shown, h = '';
        segs.forEach(function (s) { if (left <= 0) return; var part = s.t.slice(0, left); left -= part.length; h += s.gold ? '<span class="cy-gold">' + esc(part) + '</span>' : esc(part); });
        dlgP.innerHTML = h;
      }
      var skip = false;
      dlg.onclick = function () { skip = true; };
      function step() {
        if (!alive) return;
        var now = performance.now(), d = (now - lastT) / 1000; lastT = now; acc += d;
        var flat = segs.map(function (s) { return s.t; }).join('');
        if (vh) { var vv = voiced(); shown = Math.max(shown, Math.min(total, vv.n)); if (S) S.brain.talk = vv.talk; acc = 0; }
        while (!vh && acc > 0 && shown < total) {
          var ch = flat.charAt(shown), per = 0.034;
          if (/[.!?…]/.test(ch) && flat.charAt(shown + 1) === ' ') per = 0.28; else if (ch === ',') per = 0.14; else if (ch === '—') per = 0.05;
          acc -= per; shown++;
          if (shown % 2 === 0 && /[a-z0-9]/i.test(ch) && !Snd.muted) { try { Snd.tone(pitch * (0.92 + Math.random() * 0.16) * (/[aeiou]/i.test(ch) ? 1.08 : 1), 0.035, 'square', 0.012); } catch (e) { /* ignore */ } }
          if (S) S.brain.talk = !/[.!?…,]/.test(ch);
        }
        if (skip) shown = total;
        render();
        if (shown >= total) { if (S) S.brain.talk = false; dlg.onclick = null; typing = null; done(); return; }
        typing = requestAnimationFrame(step);
      }
      dlgP.innerHTML = ''; typing = requestAnimationFrame(step);
    }
    // v45: the place's recorded voice (cityvoice.js through HR.Voice). speak(id) -> a playing handle or null (no recording, muted,
    // not loaded yet: the caller falls back to blips); every new line cuts off the one before it.
    var VO = HR.Voice || null, CV = HR.CityVoice || null;
    if (CV && VO) { try { if (Snd.init) Snd.init(); } catch (e) { /* ignore */ } if (Snd.ctx) CV.preload(kind, Snd.ctx); }
    function speak(id) {
      if (VO) VO.stop(60);
      if (!id || !VO || Snd.muted || !VO.has(id)) return null;
      VO.level(1); return VO.play(id);
    }
    // a quick line while a menu is open (after a loan, a hire)
    function quip(text, mood, g) {
      if (!S) return;
      S.brain.set(mood || 'smile', g || 'gesture'); S.brain.talk = true;
      var qh = speak(CV ? CV.quip(kind, text) : null);
      later(qh ? Math.max(700, qh.clip.dur * 1000 - 100) : Math.min(2600, 500 + text.length * 40), function () { if (S) { S.brain.talk = false; S.brain.set('smile', 'clasp'); } });
      toast(text);
    }
    function toast(text) {
      // a speech bubble just above the menu (or low on screen), so it never covers the face
      var pr = panel.classList.contains('on') ? panel.getBoundingClientRect() : null, rr = root.getBoundingClientRect();
      toastEl.style.top = Math.round((pr && pr.top > rr.top + 120 ? pr.top - rr.top - 14 : rr.height * 0.66)) + 'px';
      toastEl.textContent = text; toastEl.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }
    function cashBump(from) {
      var to = st.player.cash, t1 = performance.now(), dur = 900;
      cashEl.classList.remove('bump'); void cashEl.offsetWidth; cashEl.classList.add('bump');
      (function cnt() { var k = clamp((performance.now() - t1) / dur, 0, 1), e = easeOut(k); cashEl.textContent = usd(from + (to - from) * e); if (k < 1 && alive) requestAnimationFrame(cnt); })();
    }
    function billsRain(n) {
      var box = $('.cy-coins');
      for (var i = 0; i < n; i++) { var b = document.createElement('i'); b.style.left = (Math.random() * 100) + '%'; b.style.top = (-10 - Math.random() * 30) + 'px'; b.style.animationDelay = (Math.random() * 0.6) + 's'; box.appendChild(b); }
      later(2400, function () { box.innerHTML = ''; });
    }

    // ---- the menus
    var tabNow = PL ? PL.tab || 'shop' : kind === 'bank' ? 'loan' : 'list';
    function openPanel() {
      phase = 'panel'; tap.classList.remove('on');
      renderPanel(true);
      panel.classList.add('on');
      try { Snd.play('whoosh'); } catch (e) { /* ignore */ }
    }
    function closePanel() {
      panel.classList.remove('on');
      later(350, function () { toIdle(); });
    }
    function renderPanel(fresh) {
      var sc = $('.cy-pscroll'), keep = sc && !fresh ? sc.scrollTop : 0;
      pin.innerHTML = PL ? PL.html(api) : kind === 'bank' ? bankHTML() : agencyHTML();
      var sc2 = $('.cy-pscroll'); if (sc2) sc2.scrollTop = keep;
      if (PL) PL.wire(api); else (kind === 'bank' ? wireBank : wireAgency)();
    }

    // ------------------------------------------------ the bank's menu: LOAN · MY CONTRACT · REPAY
    var loanAmt = null, loanConf = false;
    function bankHTML() {
      var lv = M.loanView(st);
      if (loanAmt == null) loanAmt = Math.min(lv.limit, Math.max(lv.min, Math.round(lv.limit / 2 / 100000) * 100000));
      var tabs = '<div class="cy-tabs">' + [['loan', 'LOAN'], ['contract', 'MY CONTRACT'], ['repay', 'REPAY']].map(function (x) { return '<button data-t="' + x[0] + '" class="' + (tabNow === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>';
      var body = '';
      if (tabNow === 'loan') {
        if (!lv.can) body = '<div class="ln-lim">' + (lv.debt ? 'You already owe <b>' + esc(usd(lv.debt)) + '</b>. The bank lends up to ' + esc(usd(M.LOAN.max)) + ' in total. Pay some back to borrow more.' : 'The bank can\'t lend you anything right now.') + '</div>';
        else {
          var q = M.loanQuote(st, loanAmt);
          body = '<div class="ln-lim">The bank will lend you up to <b>' + esc(usd(lv.limit)) + '</b><br><span style="opacity:.7;font-size:12px">up to ' + esc(usdS(M.LOAN.max)) + ' in total' + (lv.debt ? ', minus what you already owe' : '') + '</span></div>' +
            '<div class="ln-amt"><button class="ln-arw" data-d="-1" aria-label="Less">‹</button><div class="ln-disp"><small>LOAN AMOUNT</small><input id="ln-in" inputmode="numeric" autocomplete="off" value="' + esc(usd(loanAmt)) + '"></div><button class="ln-arw" data-d="1" aria-label="More">›</button></div>' +
            '<div class="ln-steps"><button class="big" data-s="-10000000">−10M</button><button data-s="-5000000">−5M</button><button data-s="5000000">+5M</button><button class="big" data-s="10000000">+10M</button></div>' +
            '<div class="ln-terms">' +
              '<div><span>You get now</span><b>' + esc(usd(q.amt)) + '</b></div>' +
              '<div><span>One-time fee (' + Math.round(lv.fee * 100) + '%)</span><b>' + esc(usd(q.fee)) + '</b></div>' +
              '<div class="tot"><span>You\'ll owe the bank</span><b>' + esc(usd(q.owe)) + '</b></div>' +
              (lv.debt ? '<div><span>Total owed after this</span><b>' + esc(usd(q.totalDebt)) + '</b></div>' : '') +
            '</div>' +
            // the button sits right under the numbers, so it's on screen on a phone without scrolling; the fine print follows
            '<button class="cy-go ' + (loanConf ? 'conf' : '') + '" data-go="loan">' + (loanConf ? 'TAP TO SIGN · OWE ' + esc(usdS(q.owe)) : 'BORROW ' + esc(usdS(q.amt))) + '</button>' +
            '<div class="ln-terms ln-fine">' +
              '<p><b>Repayment:</b> taken automatically from your end-of-season payday, before anything else.</p>' +
              '<p><b>If payday falls short:</b> the bank takes your savings too. If that still isn\'t enough, your public image takes a hit and the bank takes things you bought in the city (at what you paid) to cover the rest. Whatever they can\'t cover grows ' + Math.round(lv.late * 100) + '% and hurts your image even more.</p>' +
              '<p><b>Paying early:</b> any time, here at the bank. No penalty.</p>' +
            '</div>';
        }
      } else if (tabNow === 'contract') {
        body = contractHTML(false);
      } else {
        var most = Math.min(st.player.cash, lv.debt);
        body = '<div class="rp-debt"><small>YOU OWE THE BANK</small><b>' + esc(usd(lv.debt)) + '</b></div>' +
          (lv.debt ? '<div class="ln-lim">' + (most > 0 ? 'Pay it back early with the cash you have. No penalty.' : 'You don\'t have any cash to pay with. Payday will take care of it.') + '</div>' +
            (most > 0 ? '<div class="ln-amt"><button class="ln-arw" data-d="-1">‹</button><div class="ln-disp"><small>REPAY</small><input id="rp-in" inputmode="numeric" value="' + esc(usd(Math.min(most, repayAmt == null ? most : repayAmt))) + '"></div><button class="ln-arw" data-d="1">›</button></div>' +
              '<button class="cy-go" data-go="repay">REPAY ' + esc(usdS(Math.min(most, repayAmt == null ? most : repayAmt))) + '</button>' : '')
            : '<div class="ln-lim">You\'re all square with First Hardwood.</div>');
      }
      return tabs + '<div class="cy-pscroll">' + body + '<button class="cy-done" data-go="done">DONE</button></div>';
    }
    var repayAmt = null;
    // your contract as you know it (the bank's MY CONTRACT, and the agency after a hire)
    function contractHTML(reveal) {
      var k = M.knowMine(st), c = st.player.contract || {}, A = M.agentOf(st), h = M.held(st);
      if (!k) return '<div class="ct-card"><small>NO CONTRACT</small><p class="ct-sub">You aren\'t signed to a team right now.</p></div>';
      var t = null; try { t = HR.Sim && HR.Sim.team ? HR.Sim.team(st, c.team || st.player.teamId) : team; } catch (e) { t = team; }
      var big = k.exact ? esc(usd(k.amt)) : k.lo != null ? esc(usdS(k.lo)) + '–' + esc(usdS(k.hi)) : esc(usd(k.est));
      var under = k.exact ? '<div class="ct-ok">✓ ' + (A ? esc(A.name) + ' read every page. That\'s the exact number.' : 'Exact.') + '</div>'
        : k.lo != null ? '<p class="ct-sub">You don\'t really remember.</p>'
        : '<div class="ct-tag">' + esc(k.sub) + '</div><div class="ct-cap">' + esc(k.cap) + '</div>';
      return '<div class="ct-card ' + (reveal ? 'reveal' : '') + '"><small>YOUR CONTRACT</small><div class="ct-team">' + esc(t ? (t.city + ' ' + t.name).toUpperCase() : '') + (c.rookie ? ' · ROOKIE DEAL' : '') + '</div>' +
        '<small>' + (k.yrs || 0) + ' SEASON' + (k.yrs === 1 ? '' : 'S') + ' LEFT</small><b class="ct-big">' + big + '<i>/ YEAR</i></b>' + under +
        '<div class="ct-held">' + (st.phase === 'offseason' ? 'Your next salary starts building up when the season tips off.' : 'Held for you until the season ends: your salary for <b>' + h.games + ' of ' + h.of + '</b> games so far' + (h.extra ? ', plus <b>' + esc(usd(h.extra)) + '</b> in bonuses, merch and endorsements' : '') + '.') + '</div></div>' +
        (!A && !reveal ? '<p class="ct-sub" style="text-align:center;margin-top:10px">An agent at The Agency could tell you more.</p>' : '');
    }
    function clampLoan(v) { var lv = M.loanView(st); return clamp(Math.round(v / 1000) * 1000, lv.min, Math.max(lv.min, lv.limit)); }
    function setLoan(v, bump) {
      var lv = M.loanView(st); var nv = clamp(Math.round(v), lv.min, Math.max(lv.min, lv.limit));
      var changed = nv !== loanAmt; loanAmt = nv; loanConf = false;
      var inp = $('#ln-in'); if (inp && document.activeElement !== inp) inp.value = usd(loanAmt);
      var q = M.loanQuote(st, loanAmt), terms = $('.ln-terms');
      if (terms) { var bs = terms.querySelectorAll('b'); bs[0].textContent = usd(q.amt); bs[1].textContent = usd(q.fee); bs[2].textContent = usd(q.owe); if (bs[3] && lv.debt) bs[3].textContent = usd(q.totalDebt); }
      var go = $('.cy-go[data-go="loan"]'); if (go) { go.classList.remove('conf'); go.textContent = 'BORROW ' + usdS(q.amt); }
      root.querySelectorAll('.ln-steps button').forEach(function (b) { var d = +b.dataset.s; b.classList.toggle('off', (d < 0 && loanAmt <= lv.min) || (d > 0 && loanAmt >= lv.limit)); });
      root.querySelectorAll('.ln-arw').forEach(function (b) { var d = +b.dataset.d; b.classList.toggle('off', (d < 0 && loanAmt <= lv.min) || (d > 0 && loanAmt >= lv.limit)); });
      if (changed && bump !== false) { var dp = $('.ln-disp'); if (dp) { dp.classList.remove('bump'); void dp.offsetWidth; dp.classList.add('bump'); } try { Snd.tone(changed && v > loanAmt ? 660 : 520, 0.03, 'square', 0.02); } catch (e) { /* ignore */ } }
      else if (!changed && bump !== false) { try { Snd.play('bad'); } catch (e) { /* ignore */ } }
    }
    function wireBank() {
      root.querySelectorAll('.cy-tabs button').forEach(function (b) { b.onclick = function () { tabNow = b.dataset.t; loanConf = false; try { Snd.play('tap'); } catch (e) { /* ignore */ } renderPanel(true); }; });
      var inp = $('#ln-in'), rin = $('#rp-in');
      function numIn(input, onSet) {
        if (!input) return;
        input.addEventListener('focus', function () { var v = String(input.value).replace(/[^0-9]/g, ''); input.value = v; setTimeout(function () { try { input.select(); } catch (e) { /* ignore */ } }, 0); });
        input.addEventListener('input', function () { var v = String(input.value).replace(/[^0-9]/g, '').slice(0, 11); input.value = v; });
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') input.blur(); });
        input.addEventListener('blur', function () { var v = +String(input.value).replace(/[^0-9]/g, '') || 0; onSet(v); });
      }
      numIn(inp, function (v) { setLoan(v); var i2 = $('#ln-in'); if (i2) i2.value = usd(loanAmt); });
      numIn(rin, function (v) { var lv = M.loanView(st); repayAmt = clamp(Math.round(v), 1, Math.max(1, Math.min(st.player.cash, lv.debt))); renderPanel(); });
      // the arrows: a tap steps $100K; hold and it repeats, faster and in bigger steps the longer you hold
      root.querySelectorAll('.ln-arw').forEach(function (b) {
        var hold = null, n = 0;
        function stepOnce() {
          var d = +b.dataset.d, big = n > 14 ? 1000000 : n > 6 ? 500000 : 100000;
          if (tabNow === 'repay') { var lv = M.loanView(st), most = Math.min(st.player.cash, lv.debt); repayAmt = clamp((repayAmt == null ? most : repayAmt) + d * big, 1, Math.max(1, most)); var ri = $('#rp-in'); if (ri) ri.value = usd(repayAmt); var g2 = $('.cy-go[data-go="repay"]'); if (g2) g2.textContent = 'REPAY ' + usdS(repayAmt); try { Snd.tone(d > 0 ? 660 : 520, 0.03, 'square', 0.02); } catch (e) { /* ignore */ } }
          else setLoan(loanAmt + d * big);
          n++;
        }
        function stop() { clearTimeout(hold); hold = null; b.classList.remove('held'); }
        b.addEventListener('pointerdown', function (e) { e.preventDefault(); n = 0; b.classList.add('held'); stepOnce(); var delay = 380; (function rep() { hold = setTimeout(function () { stepOnce(); delay = Math.max(45, delay * 0.78); rep(); }, delay); })(); });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, stop); });
      });
      root.querySelectorAll('.ln-steps button').forEach(function (b) { b.onclick = function () { setLoan(loanAmt + (+b.dataset.s)); }; });
      setLoan(loanAmt || 0, false);
      var go = $('.cy-go[data-go="loan"]');
      if (go) go.onclick = function () {
        if (!loanConf) { loanConf = true; go.classList.add('conf'); go.textContent = 'TAP TO SIGN · OWE ' + usdS(M.loanQuote(st, loanAmt).owe); try { Snd.play('tap'); } catch (e) { /* ignore */ } later(4000, function () { if (loanConf) { loanConf = false; var g = $('.cy-go[data-go="loan"]'); if (g) { g.classList.remove('conf'); g.textContent = 'BORROW ' + usdS(loanAmt); } } }); return; }
        var from = st.player.cash, r = M.borrow(st, loanAmt);
        loanConf = false;
        if (!r.ok) { try { Snd.play('bad'); } catch (e) { /* ignore */ } toast(r.why); renderPanel(); return; }
        if (ctx.save) try { ctx.save(); } catch (e) { /* ignore */ }
        try { Snd.play('coin'); later(180, function () { Snd.play('perfect'); }); } catch (e) { /* ignore */ }
        cashBump(from); billsRain(26);
        if (S) S.cash = { t0: (performance.now() - t0) / 1000 };
        quip(pickLine(st, 'loanok' + r.amt, ['Pleasure doing business! Payday pays it back.', 'There you go! Don\'t spend it all in one place.', 'Signed, sealed, deposited. Payday takes it from here.']));
        loanAmt = null; renderPanel();
      };
      var rp = $('.cy-go[data-go="repay"]');
      if (rp) rp.onclick = function () {
        var lv = M.loanView(st), amt = Math.min(st.player.cash, lv.debt, repayAmt == null ? Infinity : repayAmt), from = st.player.cash, r = M.repay(st, amt);
        if (!r.ok) { toast(r.why); return; }
        if (ctx.save) try { ctx.save(); } catch (e) { /* ignore */ }
        try { Snd.play('coin'); } catch (e) { /* ignore */ }
        cashBump(from); repayAmt = null;
        quip(r.debt ? 'Thank you! That\'s ' + usd(r.amt) + ' off.' : 'Paid in full! A pleasure, as always.', 'laugh', 'spread');
        renderPanel();
      };
      var dn = root.querySelector('[data-go="done"]'); if (dn) dn.onclick = closePanel;
    }

    // ------------------------------------------------ the agency's menu: what an agent does, and the roster
    var sortBy = 'fee', sel = null, conf = null, justHired = null;
    function bars(v, k, cur) {
      var seg = ''; for (var i = 0; i < 10; i++) seg += '<i class="' + (i < v ? 'f' : '') + '"></i>';
      var cmp = cur != null && cur !== v ? '<span class="ag-cmp ' + (v > cur ? 'up' : 'dn') + '">' + (v > cur ? '+' : '−') + Math.abs(v - cur) + '</span>' : '';
      return '<div class="ag-bar"><small>' + (k === 'c' ? 'CONTRACTS' : 'NEGOTIATION') + '</small><div class="ag-seg ' + k + '">' + seg + '</div><b>' + v + '/10' + cmp + '</b></div>';
    }
    var faces = {};
    function face(A) {
      if (faces[A.id]) return faces[A.id];
      var src = ''; try { src = SP().bust(A.look, { primary: A.suit, secondary: '#f4f1ff' }, A.face || 'smile').toDataURL(); } catch (e) { src = ''; }
      return (faces[A.id] = src);
    }
    function agencyHTML() {
      var cur = M.agentOf(st), cash = st.player.cash;
      var list = M.AGENTS.slice().sort(function (a, b) { return sortBy === 'c' ? b.c - a.c || b.n - a.n : sortBy === 'n' ? b.n - a.n || b.c - a.c : b.fee - a.fee; });
      var mine = '';
      if (cur) {
        var k = M.knowMine(st);
        mine = '<div class="ag-mine"><small>YOUR AGENT</small><div class="ag-card mine" style="margin:8px 0 0">' + card(cur, true) + '</div>' +
          '<div class="ag-know"><small>' + esc(cur.name.split(' ')[0].toUpperCase()) + ' ON YOUR CONTRACT</small>' + knowLine(k) + '</div></div>';
      }
      return '<div class="cy-pscroll">' +
        '<div class="ag-intro"><b>THE AGENCY</b><p>Professional athletes don\'t always know exactly what they\'re worth. Our agents help you understand your contracts, identify your value, and negotiate better deals on your behalf. Hire the right agent and make sure you\'re getting what you\'re worth.</p>' +
          '<div class="ag-keys"><div class="kc"><b>CONTRACTS</b>How accurately your agent reads your actual contract. A 10/10 knows it to the dollar.</div><div class="kn"><b>NEGOTIATION</b>How well your agent gets you paid: better offers, better counters, rival offers used as leverage.</div></div></div>' +
        mine +
        '<div class="ag-sort"><small>SORT</small>' + [['fee', 'PRICE'], ['c', 'CONTRACTS'], ['n', 'NEGOTIATION']].map(function (x) { return '<button data-sort="' + x[0] + '" class="' + (sortBy === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        list.filter(function (a) { return !cur || a.id !== cur.id; }).map(function (a) { return '<div class="ag-card ' + (sel === a.id ? 'sel' : '') + '" data-ag="' + a.id + '">' + card(a, false, cur, cash) + '</div>'; }).join('') +
        '<p class="ct-sub" style="text-align:center;font-size:12px">Fees are per year: the first year is paid when you hire, then it renews out of each end-of-season payday. If payday can\'t cover it, your agent moves on.</p>' +
        '<button class="cy-done" data-go="done">DONE</button></div>';
    }
    function knowLine(k) {
      if (!k) return '<p>No contract to read.</p>';
      if (k.exact) return '<b>' + esc(usd(k.amt)) + ' / YEAR</b><p>Exact. No guessing.</p>';
      if (k.lo != null) return '<b>' + esc(usdS(k.lo)) + '–' + esc(usdS(k.hi)) + ' / YEAR</b><p>You don\'t really remember.</p>';
      return '<b>' + esc(usd(k.est)) + ' / YEAR</b><p>' + esc(k.sub) + '</p><div class="cap">' + esc(k.cap) + '</div>';
    }
    function card(a, isMine, cur, cash) {
      var foot;
      if (isMine) foot = '<div class="ag-fee"><b>' + esc(usd(a.fee)) + '</b><small>PER YEAR</small></div><button class="ag-hire fire" data-fire="1">' + (conf === 'fire' ? 'TAP TO CONFIRM' : 'LET GO') + '</button>';
      else {
        var can = cash >= a.fee, c2 = conf === a.id;
        foot = '<div class="ag-fee"><b>' + esc(usd(a.fee)) + '</b><small>PER YEAR</small></div>' +
          (can ? '<button class="ag-hire ' + (c2 ? 'conf' : '') + '" data-hire="' + a.id + '">' + (c2 ? 'CONFIRM · PAY ' + esc(usdS(a.fee)) : 'HIRE') + '</button>'
            : '<div class="ag-need">Need ' + esc(usdS(a.fee - cash)) + ' more.<br><button data-bank="1">The bank lends money ›</button></div>');
      }
      return '<div class="ag-pic">' + (face(a) ? '<img src="' + face(a) + '" alt="">' : '') + '</div>' +
        '<div><div class="ag-nm">' + esc(a.name) + (a.nick ? ' <i>“' + esc(a.nick) + '”</i>' : '') + '</div><div class="ag-ds">' + esc(a.desc) + '</div>' +
        bars(a.c, 'c', cur && !isMine ? cur.c : null) + bars(a.n, 'n', cur && !isMine ? cur.n : null) + '</div>' +
        '<div class="ag-foot">' + foot + '</div>';
    }
    function wireAgency() {
      root.querySelectorAll('[data-sort]').forEach(function (b) { b.onclick = function () { sortBy = b.dataset.sort; try { Snd.play('tap'); } catch (e) { /* ignore */ } renderPanel(); }; });
      root.querySelectorAll('.ag-card[data-ag]').forEach(function (c) { c.onclick = function (e) { if (e.target.closest('button')) return; sel = sel === c.dataset.ag ? null : c.dataset.ag; conf = null; renderPanel(); }; });
      root.querySelectorAll('[data-hire]').forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.hire;
          if (conf !== id) { conf = id; sel = id; try { Snd.play('tap'); } catch (e) { /* ignore */ } renderPanel(); later(4500, function () { if (conf === id) { conf = null; renderPanel(); } }); return; }
          conf = null;
          var from = st.player.cash, r = M.hire(st, id);
          if (!r.ok) { try { Snd.play('bad'); } catch (e) { /* ignore */ } toast(r.why); renderPanel(); return; }
          if (ctx.save) try { ctx.save(); } catch (e) { /* ignore */ }
          try { Snd.play('perfect'); } catch (e) { /* ignore */ }
          cashBump(from); justHired = r.agent;
          quip('Excellent choice. ' + r.agent.name + ' will take it from here.', 'smile', 'gesture');
          sel = null; renderPanel(true);
          later(500, function () { var k = $('.ag-know'); if (k) { k.scrollIntoView({ behavior: 'smooth', block: 'center' }); k.animate && k.animate([{ transform: 'scale(.92)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2,.9,.3,1.2)' }); } });
        };
      });
      var fb = root.querySelector('[data-fire]');
      if (fb) fb.onclick = function () {
        if (conf !== 'fire') { conf = 'fire'; renderPanel(); later(4000, function () { if (conf === 'fire') { conf = null; renderPanel(); } }); return; }
        conf = null; var r = M.fire(st); if (r.ok) { if (ctx.save) try { ctx.save(); } catch (e) { /* ignore */ } quip('Understood. We\'ll let ' + r.agent.name.split(' ')[0] + ' know.', 'flat', 'clasp'); }
        renderPanel();
      };
      root.querySelectorAll('[data-bank]').forEach(function (b) { b.onclick = function () { leave('bank'); }; });
      var dn = root.querySelector('[data-go="done"]'); if (dn) dn.onclick = closePanel;
    }

    // ---- leaving
    var leaving = false;
    function leave(nextKind) {
      if (leaving) return; leaving = true;
      panel.classList.remove('on'); dlg.classList.remove('on'); tap.classList.remove('on'); tap.style.opacity = '0';
      fadeTo = 1; try { Snd.play('whoosh'); } catch (e) { /* ignore */ }
      later(S ? 700 : 150, function () {
        close();
        if (nextKind) { var r2 = open(nextKind, ctx); if (r2) r2.promise.then(resolveRun); else resolveRun({ cash: st.player.cash }); }
        else resolveRun({ cash: st.player.cash });
      });
    }
    function close() {
      alive = false; cancelAnimationFrame(raf); if (typing) cancelAnimationFrame(typing);
      if (VO) VO.stop(120);
      timers.forEach(clearTimeout);
      if (S) { S.actors.forEach(function (A) { A.dispose(); }); disposeTree(S.scene); if (S.env) S.env.dispose(); }
      gfxDispose();
      if (root.parentNode) root.parentNode.removeChild(root);
    }
    // what a place's menu (stores.js) can use
    var api = { st: st, M: M, root: root, ctx: ctx, kind: kind, get tab() { return tabNow; }, set tab(v) { tabNow = v; },
      render: function (fresh) { renderPanel(fresh); }, close: closePanel, leave: leave, later: later, toast: toast, quip: quip,
      cashBump: cashBump, billsRain: function (n) { billsRain(n); }, shake: function (v) { shake = v || 0.4; },
      snd: function (n) { try { Snd.play(n); } catch (e) { /* ignore */ } },
      save: function () { if (ctx.save) try { ctx.save(); } catch (e) { /* ignore */ } }, get S() { return S; } };
    $('.cy-back').onclick = function () { leave(); };
    return (HR.City._last = { promise: promise, close: function () { leave(); }, _debug: { get S() { return S; }, skip: function () { T0 = 3.4; titleEl.classList.remove('on'); if (phase === 'enter') toIdle(); snap = true; }, snap: function (ik, pk) { if (ik != null) interactK = ik; if (pk != null) panelK = pk; snap = true; }, interact: function () { if (phase === 'enter') { T0 = 3.2; toIdle(); } interact(); }, openPanel: function (t) { if (t) tabNow = t; T0 = 3.2; titleEl.classList.remove('on'); interactK = 1; openPanel(); }, phase: function () { return phase; }, skipLines: function () { lineQ = []; } } });
  }

  // ------------------------------------------------------------------ the CITY tab's pictures (pixel art, drawn once)
  var THUMBS = {};
  function thumb(kind, team) {
    var key = kind + ':' + (team ? team.id + team.primary : '');
    if (THUMBS[key]) return THUMBS[key];
    if (PLACES[kind] && PLACES[kind].thumb) {
      // a place can ask for a bigger, finer canvas (tw/th, drawn at a scale of ts) instead of the 96x64 pixel card
      var P0 = PLACES[kind], TW0 = P0.tw || 96, TH0 = P0.th || 64, TS0 = P0.ts || 1;
      var c0 = mk(Math.round(TW0 * TS0), Math.round(TH0 * TS0)), g0 = c0.getContext('2d'), r0 = rng(hash(key));
      if (TS0 !== 1) g0.scale(TS0, TS0);
      P0.thumb(g0, function (x, y, w, h, colr) { g0.fillStyle = colr; g0.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }, r0, TW0, TH0);
      return (THUMBS[key] = c0.toDataURL());
    }
    var W2 = kind === 'skyline' ? 200 : 96, H2 = kind === 'skyline' ? 70 : 64, c = mk(W2, H2), g = c.getContext('2d'), r = rng(hash(key));
    var px = function (x, y, w, h, colr) { g.fillStyle = colr; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    if (kind === 'skyline') {
      var tc = (team && team.primary) || '#3a6df0';
      for (var y = 0; y < H2; y++) px(0, y, W2, 1, mixHex(mixHex('#1a1840', tc, 0.25), '#ffb070', clamp((y - 10) / 60, 0, 1) * 0.85));
      px(150, 18, 10, 10, '#ffe2a8'); px(148, 20, 14, 6, '#ffe2a8');
      [['#3a3466', 0.45, 0.3], ['#262248', 0.62, 0.55], ['#14122b', 0.82, 0.8]].forEach(function (L) {
        var x = 0; while (x < W2) { var bw = 6 + Math.floor(r() * 14), bh = 8 + Math.floor(r() * 40 * L[2]); px(x, H2 * L[1] - bh + 12, bw, bh + 40, L[0]);
          if (L[2] > 0.5) for (var wy = H2 * L[1] - bh + 14; wy < H2; wy += 3) for (var wx = x + 1; wx < x + bw - 1; wx += 2) if (r() < 0.3) px(wx, wy, 1, 1, r() < 0.5 ? '#ffd23f' : '#fff2c0');
          x += bw + 1; }
      });
    } else if (kind === 'bank') {
      for (var y2 = 0; y2 < H2; y2++) px(0, y2, W2, 1, mixHex('#2a1a0a', '#6a4418', y2 / H2));
      px(10, 18, 76, 4, '#e8d8b0'); px(14, 14, 68, 4, '#d8c49a');
      g.fillStyle = '#f2e6c4'; g.beginPath(); g.moveTo(8, 18); g.lineTo(48, 4); g.lineTo(88, 18); g.fill();
      px(44, 9, 8, 5, '#ffd23f');
      for (var i = 0; i < 5; i++) { px(15 + i * 15, 22, 6, 30, '#f2e8d0'); px(15 + i * 15, 22, 2, 30, '#ffffff'); px(19 + i * 15, 22, 2, 30, '#c8b890'); px(13 + i * 15, 21, 10, 2, '#ffd23f'); }
      for (var j = 0; j < 4; j++) px(22 + j * 15, 30, 7, 14, j === 1 || j === 2 ? '#ffcf6a' : '#ffe2a8');
      px(6, 52, 84, 3, '#e8dcc0'); px(4, 55, 88, 3, '#d8c8a8'); px(2, 58, 92, 6, '#c8b894');
      px(30, 18.5, 36, 2, '#8a6a2a');
    } else {
      for (var y3 = 0; y3 < H2; y3++) px(0, y3, W2, 1, mixHex('#8ab8e8', '#e8f0f8', y3 / H2));
      px(26, 4, 44, 60, '#1a2a44');
      for (var fl = 0; fl < 14; fl++) for (var cl = 0; cl < 6; cl++) px(28 + cl * 7, 6 + fl * 4, 6, 3, r() < 0.7 ? mixHex('#5a8ac8', '#c8e0ff', r()) : '#ffe8b0');
      px(26, 4, 2, 60, '#0a1424'); px(68, 4, 2, 60, '#0a1424');
      px(40, 50, 16, 14, '#e8f2ff'); px(47, 50, 2, 14, '#1a2a44');
      px(34, 44, 28, 4, '#16181d'); g.fillStyle = '#ffffff'; g.font = 'bold 4px sans-serif'; px(36, 45, 24, 2, '#f4f8ff');
      px(6, 30, 18, 34, '#6a7a90'); px(72, 22, 20, 42, '#5a6a84');
      for (var q = 0; q < 8; q++) { px(8 + (q % 2) * 8, 33 + Math.floor(q / 2) * 7, 5, 4, '#c8dcf0'); px(75 + (q % 2) * 9, 26 + Math.floor(q / 2) * 9, 6, 5, '#d0e2f4'); }
    }
    THUMBS[key] = c.toDataURL();
    return THUMBS[key];
  }

  // the building blocks, for the places in stores.js
  var KIT = { TH: TH, SP: SP, MN: MN, clamp: clamp, lerp: lerp, smooth: smooth, hash: hash, rng: rng, esc: esc, mk: mk, usd: usd, usdS: usdS, mixHex: mixHex,
    col: col, std: std, bas: bas, mesh: mesh, boxG: boxG, cylG: cylG, cvTex: cvTex, glow: glow, marbleCanvas: marbleCanvas, woodCanvas: woodCanvas,
    wordsCanvas: wordsCanvas, signMesh: signMesh, skylineCanvas: skylineCanvas, mirrorOf: mirrorOf, actor: actor, repDraw: repDraw, figDraw: figDraw,
    staffLook: staffLook, npcBrain: npcBrain, pickLine: pickLine, PX: PX,
    gfxInit: gfxInit, gfxSize: gfxSize, gfxFrame: gfxFrame, gfxDispose: gfxDispose };   // v95 the renderer and its post pass, for pregame.js
  HR.City = { open: open, thumb: thumb, lines: lines, eyeOf: eyeOf, PLACES: PLACES, KIT: KIT };
})();
