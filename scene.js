window.HR = window.HR || {};
/* HR.Scene — Three.js (r128) 3D stage with pixel-art billboard sprites.
   Low internal resolution (~240px tall, integer device-pixel upscale) + nearest-neighbour => chunky pixels
   inside real 3D rooms with coloured lights, fog and glow. */
(function () {
  'use strict';
  var Scene = (window.HR.Scene = window.HR.Scene || {});
  var T = window.THREE;
  function soon() { return new Promise(function (r) { setTimeout(r, 40); }); }
  function noop() {}
  if (!T || !T.WebGLRenderer) {
    Scene.init = Scene.setScene = Scene.update = Scene.setPose = Scene.setFocus = Scene.setCamMode = Scene.onCue = Scene.stopMatch = Scene.pauseMatch = Scene.matchEvent = Scene.setMatchSpeed = Scene.setSimView = Scene.sleep = Scene.setLift = Scene.cine = Scene.outfits = Scene.simView = Scene.simMark = Scene.courtside = Scene.crowd = Scene.fx = Scene.marker = noop; Scene.simQuad = Scene.camBasis = Scene.project = Scene.car = Scene.grab = function () { return null; };
    Scene.startMatch = function () { return false; };
    Scene.getCamMode = function () { return 'behind'; };
    Scene.playAction = soon;
    return;
  }

  // ------------------------------------------------------------------ constants
  // ONE world size per sprite pixel for every character billboard (players, coaches, refs...):
  // the crown of his head is heightIn - 14 px up (his canvas has 4 more for the hair: HR.Sprites.HPX), so a 6'6" (64px) player stands 1.98m.
  var PXW = 1.98 / 64;                  // = 0.0309375 m per sprite pixel
  var LEGACY_H = 50;                    // canvases shorter than this are v1-style 24x40 sprites -> rescaled to the look's height
  var HX = 12.725, RIM = 3.05;          // hoop x, rim height (v118 the NBA floor, 28.65 x 15.24 m: match.js)
  var BALL_S = 10 * PXW, BR = BALL_S / 2;   // ball billboard size (10px ball sprite at character scale), radius
  var TARGET_W = 288;                   // v58.2 and never narrower than ~288px (what the short stage gets on a phone)
  var TARGET_H = 300;                   // internal render height (~300px: keeps the detailed v2 sprites crisp)
  var DEF_POSES = { idle: 4, run: 6, dribble: 4, shoot: 4, dunk: 4, celebrate: 4, defend: 2, signal: 4, sizeup: 6, triple: 2, post: 4 };
  var BALL_POSES = { dribble: 1, shoot: 1, dunk: 1, dunkweak: 1, signal: 1, sizeup: 1, triple: 1, post: 1 };
  var FACE_HOOP = { shoot: 1, dunk: 1, dunkweak: 1, signal: 1, sizeup: 1, triple: 1, dribble: 1 };   // v10: poses that face the rim (back view from behind)
  function baseP(p) { return String(p || '').replace(/@b$/, ''); }
  var FLIP_POSES = { run: 1 };   // run is drawn 3/4 facing right; other poses are frontal (keep jersey numbers readable)
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var DEF = {
    look: { skin: 2, hair: 'afro', hairColor: '#1a1a1a', headband: null, shoes: '#f4f1ff', heightIn: 78, weightLb: 210 },
    kit: { primary: '#ff5a4e', secondary: '#ffd23f', number: 23 },
    team: { abbr: 'HWR', primary: '#ff5a4e', secondary: '#ffd23f', emblem: 0 },
    opp: { abbr: 'OPP', primary: '#2ec4b6', secondary: '#f4f1ff', emblem: 3 }
  };
  var V3 = T.Vector3, CANCEL = { cancelled: true };

  // ------------------------------------------------------------------ state
  var R = null, cam = null, cvs = null, stage = null, room = null, curName = null;
  var opts = {}, heroPose = null, inited = false, lastTs = 0, now = 0, fade = 1, fadeMesh = null;
  var timers = [], curAct = null, errLogged = false, aspect = 1, focusKind = 'neutral', simSpeed = 1;
  var camPref = 'behind', cueFn = null;   // v10: 'behind' (follow the ball) | 'side' (classic broadcast angles)
  function cue(type, o) { if (cueFn) { try { cueFn(type, o || {}); } catch (e) {} } }
  var POS_I = { PG: 0, SG: 1, SF: 2, G: 0.5, F: 2.5, GF: 1.5, FC: 3.5, PF: 3, C: 4 };

  // ------------------------------------------------------------------ helpers
  function S() { return window.HR && window.HR.Sprites; }
  function sp(fn, args) {
    var s = S();
    if (!s || typeof s[fn] !== 'function') return null;
    try { var c = s[fn].apply(s, args || []); return c && c.width ? c : null; } catch (e) { return null; }
  }
  function spritesOK() { var s = S(); return !!(s && typeof s.player === 'function'); }
  function nFrames(p) { p = baseP(p); var s = S(), P = (s && s.POSES) || DEF_POSES, n = P[p] || DEF_POSES[p]; return n > 0 ? n : 1; }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function ctx(c) { var g = c.getContext('2d'); g.imageSmoothingEnabled = false; return g; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function irnd(n) { return Math.floor(Math.random() * n); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function col(h, d) { var c = new T.Color(d || '#888888'); try { if (h) c.set(h); } catch (e) {} return c; }
  function hex(c) { return '#' + c.getHexString(); }
  function shade(h, k) { var c = col(h); c.multiplyScalar(k); return hex(c); }
  function toTex(c, rx, ry) {
    var t = new T.CanvasTexture(c);
    t.magFilter = T.NearestFilter; t.minFilter = T.LinearFilter; t.generateMipmaps = false;
    if (rx || ry) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); }
    return t;
  }
  var envTex = {};
  function etex(key, make, rx, ry) {
    var k = key + '|' + (rx || 0) + 'x' + (ry || 0);
    if (envTex[k]) return envTex[k];
    var c = null;
    try { c = make(); } catch (e) { c = null; }
    if (!c) return null;
    var t = toTex(c, rx, ry); t.userData = { shared: true };
    return (envTex[k] = t);
  }
  function stex(name, o, rx, ry) {
    return etex('t:' + name + ':' + JSON.stringify(o || {}), function () { return sp('texture', [name, o || {}]); }, rx, ry);
  }
  function hardAlpha(c) {
    var g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for (var i = 3; i < a.length; i += 4) a[i] = a[i] > 110 ? 255 : 0;
    g.putImageData(d, 0, 0);
  }
  // dithered radial glow / vertical fade (pixel-look gradients)
  function glowTex() {
    return etex('glow', function () {
      var n = 32, c = mk(n, n), g = c.getContext('2d'), d = g.createImageData(n, n);
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
        var dx = (x + 0.5 - n / 2) / (n / 2), dy = (y + 0.5 - n / 2) / (n / 2), a = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy));
        a = a * a; var lv = Math.ceil(a * 6) / 6, i = (y * n + x) * 4;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = Math.min(255, lv * 255);
      }
      g.putImageData(d, 0, 0); return c;
    });
  }
  function fadeTex() {
    return etex('vfade', function () {
      var w = 8, h = 32, c = mk(w, h), g = c.getContext('2d'), d = g.createImageData(w, h);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var a = 1 - y / (h - 1), th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16, lv = Math.floor(a * a * 4 + th) / 4, i = (y * w + x) * 4;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = Math.min(255, lv * 255);
      }
      g.putImageData(d, 0, 0); return c;
    });
  }
  function shadowTex() {
    return etex('blob', function () {
      var c = mk(16, 8), g = ctx(c);
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(3, 1, 10, 6); g.fillRect(1, 2, 14, 4);
      g.fillStyle = '#000'; g.fillRect(4, 2, 8, 4); g.fillRect(3, 3, 10, 2);
      return c;
    });
  }
  function arrowTex() {
    return etex('arrow2', function () {
      var rows = ['WWWWWWWWWWW', 'WKKKKKKKKKW', 'WKHHHHHHHKW', 'WKGGGGGGGKW', '.WKGGGGGKW.', '..WKGGGKW..', '...WKGKW...', '....WKW....', '.....W.....', '...........'];
      var c = mk(11, 10), g = ctx(c);
      for (var y = 0; y < 10; y++) for (var x = 0; x < 11; x++) {
        var ch = rows[y][x]; if (ch === '.') continue;
        g.fillStyle = ch === 'K' ? '#14122b' : ch === 'W' ? '#ffffff' : ch === 'H' ? '#fff3a8' : '#ffd23f'; g.fillRect(x, y, 1, 1);
      }
      return c;
    });
  }
  // sprite height in px for a look (v2: heightIn - HPX); prefers HR.Sprites.heightPx when present
  function hpx(look) {
    var s = S();
    if (s && typeof s.heightPx === 'function') { try { var v = +s.heightPx(look || {}); if (v > 8) return Math.round(v); } catch (e) {} }
    var h = look && +look.heightIn; return clamp(Math.round(h || 78), 68, 88) - 10;
  }
  function wpx() { var s = S(), w = s && +s.W; return w > 8 ? Math.round(w) : 38; }
  // fallback figure when HR.Sprites is missing (v2 proportions: variable height, weight widens)
  function fbPerson(kit, look, pose, frame) {
    var H = hpx(look), Wd = wpx(), c = mk(Wd, H), g = ctx(c), k = kit || DEF.kit, s = S(), skins = (s && s.SKINS) || ['#f3d2b3', '#e0b089', '#c68a5e', '#9c6440', '#6e4428', '#4a2c1a'];
    var sk = skins[(look && look.skin) | 0] || '#c68a5e', up = pose === 'shoot' || pose === 'dunk' || pose === 'dunkweak' || pose === 'celebrate', lo = pose === 'run' ? (frame % 2 ? 2 : -2) : 0;
    var cx = Wd >> 1, wb = clamp(Math.round((((look && look.weightLb) || 205) - 160) / 35), 0, 4), tw = 8 + wb, head = 16, rest = H - head - 4, to = Math.round(rest * 0.42), ty = head + 1, ly = ty + to;
    function r(cl, x, y, w, h) { g.fillStyle = cl; g.fillRect(x, y, w, h); }
    r('#111', cx - 7, 0, 14, head + 1); r(sk, cx - 6, 1, 12, head - 1); r((look && look.hairColor) || '#1a1a1a', cx - 6, 1, 12, 4);
    r('#111', cx - 3, 8, 1, 2); r('#111', cx + 2, 8, 1, 2);
    r('#111', cx - tw - 1, ty, tw * 2 + 2, to + 9); r(k.primary || '#888', cx - tw, ty + 1, tw * 2, to); r(k.secondary || '#444', cx - tw, ty + 1 + to, tw * 2, 7);
    var ay = up ? 2 : ty + 1, al = to + 2;
    r('#111', cx - tw - 4, ay, 4, al); r('#111', cx + tw, ay, 4, al); r(sk, cx - tw - 3, ay + 1, 2, al - 2); r(sk, cx + tw + 1, ay + 1, 2, al - 2);
    var ll = H - ly - 9;
    r('#111', cx - 6 + lo, ly + 8, 5, ll + 1); r('#111', cx + 1 - lo, ly + 8, 5, ll + 1); r(sk, cx - 5 + lo, ly + 8, 3, ll - 3); r(sk, cx + 2 - lo, ly + 8, 3, ll - 3);
    r((look && look.shoes) || '#f4f1ff', cx - 7 + lo, H - 3, 6, 3); r((look && look.shoes) || '#f4f1ff', cx + 1 - lo, H - 3, 6, 3);
    return c;
  }
  function playerSrc(look, kit) {
    var f = function (p, f) { return sp('player', [look, kit, p, f]) || sp('player', [look, kit, 'idle', 0]) || fbPerson(kit, look, p, f); };
    f.look = look; f.kit = kit;   // v13: the live handle pose is drawn from numbers, so the actor needs who he is
    // v18.1: the same player with his number written backwards, for the frames the scene mirrors (a 5 used to read as a 2)
    var mk_ = mirKit(kit); f.mir = function (p, fr) { return sp('player', [look, mk_, p, fr]) || f(p, fr); };
    return f;
  }
  function mirKit(kit) { var k = {}, i; for (i in (kit || {})) k[i] = kit[i]; k.mir = 1; return k; }
  function npcSrc(seed, kit) {
    var fl = { skin: seed % 6, heightIn: 72 + (seed * 7) % 13, weightLb: 175 + (seed * 13) % 90 };
    var f = function (p, f) { return sp('npc', [seed, kit, p, f]) || sp('npc', [seed, kit, 'idle', 0]) || fbPerson(kit, fl, p, f); };
    var mk_ = mirKit(kit); f.mir = function (p, fr) { return sp('npc', [seed, mk_, p, fr]) || f(p, fr); };
    return f;
  }
  // seedOrLook: int seed or a look object (v2 figure() accepts both)
  // v11.5 a ref who walks, runs and signals (falls back to the still figure)
  function officialSrc(seed) {
    var f = function (p, f) { return sp('official', [seed, p, f]) || sp('figure', ['ref', seed]) || fbPerson({ primary: '#e8e8e8', secondary: '#222' }, { heightIn: 74 }, 'idle', 0); };
    var o = S() && S().officialLook ? S().officialLook(seed) : null; if (o) { f.look = o.look; f.kit = o.kit; f.mkit = o.kit; }   // v93 he runs the floor with the same legs the players do
    return f;
  }
  function figSrc(kind, seedOrLook) {
    var kits = { coach: { primary: '#2a2650', secondary: '#1f1c3d' }, agent: { primary: '#14122b', secondary: '#14122b' }, ref: { primary: '#e8e8e8', secondary: '#222' } };
    var isLook = seedOrLook && typeof seedOrLook === 'object', fl = isLook ? seedOrLook : { skin: (seedOrLook | 0) % 6, heightIn: 74 };
    return function () {
      return sp('figure', [kind, seedOrLook]) || (isLook ? sp('figure', [kind, 0]) : null) || fbPerson(kits[kind] || DEF.kit, fl, 'idle', 0);
    };
  }

  // ------------------------------------------------------------------ shared geometry
  var G = {};
  function shared(o) { o.userData = o.userData || {}; o.userData.shared = true; return o; }
  function bbGeo() {
    if (G.bb) return G.bb;
    var g = new T.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);   // unit quad anchored at the feet; scaled per frame to canvas px * PXW
    var n = g.attributes.normal; for (var i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.55, 0.835); // tilt up: catch overhead light
    return (G.bb = shared(g));
  }
  function shadowGeo() { if (!G.sh) { G.sh = new T.PlaneGeometry(1, 0.5); G.sh.rotateX(-Math.PI / 2); shared(G.sh); } return G.sh; }
  function shadowMat() {
    if (!G.shm) G.shm = shared(new T.MeshBasicMaterial({ color: 0x000000, map: shadowTex(), transparent: true, opacity: 0.6, depthWrite: false }));
    return G.shm;
  }

  // ------------------------------------------------------------------ room scaffolding
  function newRoom(name, bg, fogC, fogN, fogF) {
    var sc = new T.Scene();
    sc.background = new T.Color(bg);
    if (fogC != null) sc.fog = new T.Fog(fogC, fogN, fogF);
    return {
      name: name, scene: sc, bbs: [], actors: [], tickers: [], hero: null, reflect: false,
      cam: { x: 0, y: 1, z: 0, d: 6, h: 1, yaw: 0 }, goal: { x: 0, y: 1, z: 0, d: 6, h: 1, yaw: 0 },
      camK: 3, sway: 0.02, fov: 50, hfov: 56, shake: 0, camDir: new V3(0, 0, 1), camYaw: 0, camUp: new V3(0, 1, 0), camRight: new V3(1, 0, 0)
    };
  }
  function setCam(rm, x, y, z, d, h, yaw, snap) {
    var g = rm.goal; g.x = x; g.y = y; g.z = z; g.d = d; g.h = h; g.yaw = yaw || 0;
    if (snap) { var c = rm.cam; c.x = x; c.y = y; c.z = z; c.d = d; c.h = h; c.yaw = g.yaw; rm.camV = null; }
  }
  function add(rm, o, x, y, z) { if (x != null) o.position.set(x, y, z); rm.scene.add(o); return o; }
  function box(rm, w, h, d, mat, x, y, z) { return add(rm, new T.Mesh(new T.BoxGeometry(w, h, d), mat), x, y, z); }
  function plane(rm, w, h, mat, x, y, z, rx, ry) {
    var m = add(rm, new T.Mesh(new T.PlaneGeometry(w, h), mat), x, y, z);
    if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; return m;
  }
  function setm(m, o) {
    for (var k in o) { var v = o[k]; if (v == null) continue; if (m[k] && m[k].isColor) m[k].set(v); else m[k] = v; }
    return m;
  }
  function phong(o) { return setm(new T.MeshPhongMaterial({ color: 0xffffff, shininess: 12, specular: 0x222222 }), o); }
  // per-pixel (Phong) even for matte surfaces: at ~240p the fragment cost is tiny and big planes light correctly
  function lambert(o) { return setm(new T.MeshPhongMaterial({ color: 0xffffff, shininess: 0, specular: 0x000000 }), o); }
  function basic(o) { return setm(new T.MeshBasicMaterial({ color: 0xffffff }), o); }
  function texMat(tex, fallbackColor, extra, kind) {
    var o = extra || {}; o.map = tex || null; if (!tex) o.color = col(fallbackColor); else if (o.color == null) o.color = 0xffffff;
    return (kind || phong)(o);
  }
  function glow(rm, color, size, x, y, z, op) {
    var m = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: col(color), transparent: true, opacity: op == null ? 0.8 : op, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    m.scale.set(size, size, 1); return add(rm, m, x, y, z);
  }
  function cone(rm, color, rTop, rBot, h, x, y, z, op) {
    var g = new T.CylinderGeometry(rTop, rBot, h, 14, 1, true); g.translate(0, -h / 2, 0);
    var m = new T.Mesh(g, basic({ color: col(color), map: fadeTex(), transparent: true, opacity: op || 0.12, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
    return add(rm, m, x, y, z);
  }
  function dust(rm, n, cx, cy, cz, sx, sy, sz, color, size) {
    var pos = new Float32Array(n * 3), g = new T.BufferGeometry();
    for (var i = 0; i < n; i++) { pos[i * 3] = cx + rnd(-sx, sx); pos[i * 3 + 1] = cy + rnd(0, sy); pos[i * 3 + 2] = cz + rnd(-sz, sz); }
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    var p = add(rm, new T.Points(g, new T.PointsMaterial({ color: col(color), size: size || 1, sizeAttenuation: false, transparent: true, opacity: 0.7, blending: T.AdditiveBlending, depthWrite: false, fog: false })));
    rm.tickers.push(function (dt) {
      for (var i = 0; i < n; i++) {
        var k = i * 3; pos[k + 1] += dt * (0.05 + (i % 5) * 0.02); pos[k] += Math.sin(now * 0.5 + i) * dt * 0.05;
        if (pos[k + 1] > cy + sy) pos[k + 1] = cy;
      }
      g.attributes.position.needsUpdate = true;
    });
    return p;
  }
  function blob(rm, size) {
    var m = add(rm, new T.Mesh(shadowGeo(), shadowMat()));
    m.scale.set(size, 1, size); m.renderOrder = 2; return m;
  }
  function logoPlane(rm, team, size, x, y, z, ry, emissive) {
    var c = sp('logo', [team]), t = c ? etex('logo:' + JSON.stringify(team), function () { return c; }) : null;
    var m = t ? basic({ map: t, transparent: true, alphaTest: 0.5, color: col(emissive || '#ffffff') }) : basic({ color: col(team.primary) });
    return plane(rm, size, size, m, x, y, z, 0, ry || 0);
  }

  // ------------------------------------------------------------------ actors (billboards)
  // Every character uses the same metres-per-pixel (PXW), so a taller canvas stands taller in the world.
  // o.look (optional) = the look behind the sprite, only used to rescale legacy (v1, 40px) canvases to the right height.
  function starTex() {
    return etex('star', function () {
      var c = mk(9, 9), g = ctx(c), rows = ['....K....', '...KYK...', 'KKKKYKKKK', 'KYYYYYYYK', '.KYYWYYK.', '..KYYYK..', '.KYYKYYK.', '.KYK.KYK.', '.KK...KK.'];
      for (var y = 0; y < 9; y++) for (var x = 0; x < 9; x++) {
        var ch = rows[y][x]; if (ch === '.') continue;
        g.fillStyle = ch === 'K' ? '#14122b' : ch === 'W' ? '#fff8d0' : '#ffd23f'; g.fillRect(x, y, 1, 1);
      }
      return c;
    });
  }
  function Actor(rm, src, o) {
    o = o || {};
    this.rm = rm; this.src = src; this.byKey = {}; this.byCanvas = new Map(); this.look = o.look || null;
    this.mat = new T.MeshPhongMaterial({ alphaTest: 0.5, side: T.DoubleSide, shininess: 0, specular: 0x000000, emissive: col(o.emissive || '#4c4660') });
    var t0 = this.tex('idle', 0); this.mat.map = t0; this.mat.emissiveMap = t0;
    this.measure(t0);
    this.mesh = add(rm, new T.Mesh(bbGeo(), this.mat)); rm.bbs.push(this.mesh);
    this.shadow = blob(rm, this.w * 0.72);
    if (rm.reflect) { this.refl = add(rm, new T.Mesh(bbGeo(), this.mat)); rm.bbs.push(this.refl); }
    if (o.badge) {
      this.badge = add(rm, new T.Mesh(new T.PlaneGeometry(9 * PXW * 1.6, 9 * PXW * 1.6), basic({ map: starTex(), alphaTest: 0.5, fog: false, color: 0xffffff })));
      this.badge.renderOrder = 9; rm.bbs.push(this.badge);
    }
    this.x = this.tx = o.x || 0; this.z = this.tz = o.z || 0; this.y = 0; this.vy = 0;
    this.speed = 6.5; this.face = o.face || 1; this.lookX = null; this.idle = o.idle || 'idle'; this.ov = null;
    this.t = Math.random() * 4; this.pose = 'idle'; this.frame = 0; this.noFlip = !!o.noFlip;
    rm.actors.push(this);
  }
  // pixel size + standing height/width (metres) from the idle canvas
  Actor.prototype.measure = function (t) {
    var c = t && t.image, cw = (c && c.width) || 38, ch = (c && c.height) || 64;
    // v2 canvases are already heightIn-10 px tall -> exactly PXW. Legacy short canvases get scaled up to the look's height.
    this.px = ch >= LEGACY_H ? PXW : PXW * hpx(this.look) / ch;
    this.h = ch * this.px; this.w = cw * this.px; this.k = this.px / PXW;
  };
  Actor.prototype.tex = function (p, f, mir) {
    mir = mir && typeof this.src.mir === 'function';
    var k = p + ':' + f + (mir ? ':m' : ''), t = this.byKey[k];
    if (t) return t;
    var c = null; try { c = mir ? this.src.mir(p, f) : this.src(p, f); } catch (e) { c = null; }
    if (!c || !c.width || !c.height) c = fbPerson(DEF.kit, this.look, p, f);
    t = this.byCanvas.get(c);
    if (!t) { t = toTex(c); this.byCanvas.set(c, t); }
    return (this.byKey[k] = t);
  };
  Actor.prototype.setSrc = function (src, look) {
    var old = this.byCanvas; this.src = src; this.byKey = {}; this.byCanvas = new Map();
    if (look !== undefined) this.look = look;
    this.measure(this.tex('idle', 0));
    var t = this.tex(this.pose, this.frame); this.mat.map = t; this.mat.emissiveMap = t;
    old.forEach(function (tx) { tx.dispose(); });
  };
  Actor.prototype.goto = function (x, z, fast) {
    this.tx = x; this.tz = z;
    var d = Math.sqrt((x - this.x) * (x - this.x) + (z - this.z) * (z - this.z));
    this.speed = fast === 'snap' ? 99 : fast ? clamp(d / 0.6, 7, 30) : 6.5;
    if (fast === 'snap') { this.x = x; this.z = z; }
    return d / this.speed;
  };
  Actor.prototype.stop = function () { this.tx = this.x; this.tz = this.z; };
  Actor.prototype.play = function (pose, dur, hold) { this.ov = { pose: pose, t0: now, dur: dur, hold: !!hold, loop: false }; };
  Actor.prototype.loop = function (pose, dur, fps) { this.ov = { pose: pose, t0: now, dur: dur, hold: false, loop: true, fps: fps || 8 }; };
  Actor.prototype.free = function () { this.ov = null; };
  Actor.prototype.dist = function (x, z) { return Math.sqrt((x - this.x) * (x - this.x) + (z - this.z) * (z - this.z)); };
  Actor.prototype.update = function (dt) {
    if (this.drv) { this.updDrv(dt); return; }
    var dx = this.tx - this.x, dz = this.tz - this.z, d = Math.sqrt(dx * dx + dz * dz), moving = false;
    if (d > 0.02) {
      var st = Math.min(d, this.speed * dt); this.x += dx / d * st; this.z += dz / d * st;
      moving = d > 0.12; if (Math.abs(dx) > 0.08) this.face = dx > 0 ? 1 : -1;
    } else if (this.lookX != null && Math.abs(this.lookX - this.x) > 0.2) this.face = this.lookX > this.x ? 1 : -1;
    if (this.y > 0 || this.vy > 0) { this.vy -= 22 * dt; this.y += this.vy * dt; if (this.y <= 0) { this.y = 0; this.vy = 0; } }
    var hasBall = this.rm.ball && this.rm.ball.holder === this, p = null, f = 0, n, ov = this.ov;
    if (ov) {
      var e = (now - ov.t0) / ov.dur; n = nFrames(ov.pose);
      if (ov.loop) { if (e >= 1) this.ov = null; else { p = ov.pose; f = Math.floor((now - ov.t0) * ov.fps) % n; } }
      else if (e >= 1 && !ov.hold) this.ov = null;
      else { p = ov.pose; f = Math.min(n - 1, Math.floor(e * n)); }
    }
    if (!p) {
      this.t += dt;
      p = hasBall ? 'dribble' : moving ? 'run' : this.idle;
      var fps = moving ? clamp(this.speed * 1.3, 8, 16) : p === 'dribble' ? 6 : p === 'celebrate' ? 7 : 4;
      f = Math.floor(this.t * fps) % nFrames(p);
    }
    // v10 behind-the-ball camera: a player facing away from the camera (heading for the rim with the ball, shooting,
    // running away up the floor) is drawn from behind. Hysteresis keeps it from flickering.
    if (this.canBack && p !== 'defend' && p !== 'celebrate' && p !== 'post') {
      var fx = 0, fz = 0, cd = this.rm.camDir;
      if (moving) { fx = dx / d; fz = dz / d; }
      else if ((hasBall || FACE_HOOP[p]) && this.lookX != null) { var lx = this.lookX - this.x, lz = (this.lookZ || 0) - this.z, ll = Math.sqrt(lx * lx + lz * lz) || 1; fx = lx / ll; fz = lz / ll; }
      if (this.faceAway) { fx = -fx; fz = -fz; }
      var dot = fx * cd.x + fz * cd.z;
      if (fx || fz) this.isBack = this.isBack ? dot < -0.2 : dot < -0.45; else this.isBack = false;
      if (this.isBack) p += '@b';
    } else this.isBack = false;
    this.pose = p; this.frame = f;
    var fl = (this.noFlip || this.isBack || !FLIP_POSES[p]) ? 1 : this.face;
    var tx = this.tex(p, f, fl < 0);   // v18.1: a mirrored frame keeps a readable number
    if (this.mat.map !== tx) { this.mat.map = tx; this.mat.emissiveMap = tx; }
    var im = tx.image, sw = ((im && im.width) || 38) * this.px, sh = ((im && im.height) || 64) * this.px;
    this.mesh.position.set(this.x, this.y, this.z); this.mesh.scale.set(fl * sw, sh, 1);
    this.shadow.position.set(this.x, 0.015, this.z);
    var k = clamp(1 - this.y * 0.3, 0.4, 1), bs = this.w * 0.72 * k; this.shadow.scale.set(bs, 1, bs);
    if (this.refl) { this.refl.position.set(this.x, -this.y, this.z); this.refl.scale.set(fl * sw, -sh, 1); }
    if (this.badge) { this.badge.position.set(this.x, this.y + this.h + 0.2 + Math.sin(now * 3 + this.t) * 0.03, this.z); this.badge.visible = this.mesh.visible; }
  };
  // v11 live game: the match engine drives position, pose, frame and facing; the actor only picks the view.
  // Facing the camera -> front, facing away -> back ('@b'), side-on -> profile ('@s', mirrored to face its way)
  var SIDE_OK = null;
  function sideOK(p) {
    if (!SIDE_OK) { var s = S(); SIDE_OK = {}; ((s && s.SIDE_POSES) || []).forEach(function (k) { SIDE_OK[k] = 1; }); }
    return !!SIDE_OK[p];
  }
  var DRV_FLIP = { scoop: 1, revlay: 1, euro: 1, swipe: 1, slide: 1, cross: 1, drive: 1, stumble: 1, fall: 1, frozen: 1, unc_wind: 1, unc_shove: 1, unc_miss: 1, unc_down: 1, shoved: 1, tumble: 1 };   // v19: the La Liga flashback's own poses
  var TO_US = { celebrate: 1, flex: 1, flexone: 1, roar: 1, pump: 1 };   // always drawn from the front (v126)
  Actor.prototype.updDrv = function (dt) {
    var D = this.drv, cd = this.rm.camDir, cr = this.rm.camRight;
    this.x = this.tx = D.x; this.z = this.tz = D.z; this.y = D.y; this.vy = 0;
    var p = D.pose, f = D.frame, fx = D.fx, fz = D.fz;
    var dot = fx * cd.x + fz * cd.z, rt = fx * cr.x + fz * cr.z, view = this.view || 'f', vw0 = view;
    // hysteresis between views so a player turning doesn't flicker
    var side = !D.noSide && sideOK(p) && Math.abs(dot) < (view === 's' ? 0.66 : 0.5);
    if (side) view = 's';
    else if (dot < (view === 'b' ? -0.15 : -0.35)) view = 'b';
    else view = 'f';
    this.view = view; this.isBack = view === 'b';
    var key = view === 's' ? p + '@s' : view === 'b' && !TO_US[p] ? p + '@b' : p;
    var fl = 1, tq0 = D.tq;
    if (view === 's') fl = rt >= 0 ? 1 : -1;
    else if (DRV_FLIP[p]) {
      // drawn heading screen-right (front view): mirror by the way the move is going (v11.2: the match says, else the velocity)
      var pd = D.pdir, lat = pd ? (pd[0] * cr.x + pd[1] * cr.z) / (Math.hypot(pd[0], pd[1]) || 1) * 3 : D.vx * cr.x + D.vz * cr.z;
      fl = (lat >= 0 ? 1 : -1) * (view === 'b' ? -1 : 1); if (Math.abs(lat) < 0.2 && this.dflip) fl = this.dflip; this.dflip = fl;
    } else if (p === 'drivef') fl = (D.hand || 1) < 0 ? 1 : -1;   // drawn with the ball in his left hand
    var str = STRIDE_N[p] && !(p === 'dribrun' && D.acting), gt = !str && GAIT_P[p] && !D.acting; if (str || gt) view = this.view = vw0;   // v91 strideTex picks its own view (v93: so does gaitTex)
    var fn = D.fq || D.jq || D.mq; if (fn) { str = gt = false; view = this.view = vw0; } else { this.fv = null; this.fvl = 0; }   // v94 finTex picks its own view too
    if (!gt) { if (!D.mq || tq0 || D.fq || D.jq) this.gx = null; this.gg = ''; }
    this.pose = key; this.frame = f; this.near = 0;
    var tq = D.tq || null; if (tq) { str = gt = false; view = this.view = vw0; } else this.tv = null;   // v126 a man going down
    var fd = tq ? this.tumbleTex(D, tq) : D.fq ? this.finTex(D, fn) : D.jq ? this.jumpTex(D, fn) : fn ? this.moveTex(D, fn, dt) : null;
    var tx = fd ? fd.t : p === 'handle' ? (this.handleTex(D.hdl, view === 'b') || this.tex(view === 'b' ? 'dribble@b' : 'dribble', 0)) : this.tex(key, f, fl < 0 && view !== 's');   // v18.1: mirrored frames keep a readable number
    if (fd) { fl = fd.fl; this.pose = p + (this.view === 's' ? '@s' : this.isBack ? '@b' : ''); }   // v94
    else if (p === 'handle') fl = 1;
    else if (gt) { var gd = this.gaitTex(D, dt); if (gd) { tx = gd.t; fl = gd.fl; this.pose = p + (this.view === 's' ? '@s' : this.isBack ? '@b' : ''); } }   // v93
    else if (str) { var sd = this.strideTex(D); if (sd) { tx = sd.t; fl = sd.fl; this.pose = p + (this.view === 's' ? '@s' : this.isBack ? '@b' : ''); } }   // v91
    if (this.mat.map !== tx) { this.mat.map = tx; this.mat.emissiveMap = tx; }
    var im = tx.image, sw = ((im && im.width) || 38) * this.px, sh = ((im && im.height) || 64) * this.px;
    this.mesh.position.set(this.x + cd.x * this.near, this.y, this.z + cd.z * this.near);   // v91 a long step: the back foot really is that much nearer the camera
    this.mesh.scale.set(fl * sw, sh, 1);
    this.shadow.position.set(this.x, 0.015, this.z);
    var k = clamp(1 - this.y * 0.3, 0.4, 1), bs = this.w * 0.72 * k; this.shadow.scale.set(bs, 1, bs);
    if (this.refl) { this.refl.position.set(this.x + cd.x * this.near, -this.y, this.z + cd.z * this.near); this.refl.scale.set(fl * sw, -sh, 1); }
    if (this.badge) { this.badge.position.set(this.x, this.y + this.h + 0.2 + Math.sin(now * 3 + this.t) * 0.03, this.z); this.badge.visible = this.mesh.visible; }
  };
  // v13 (Shine's dribble circle): the live handle. The engine gives the lean and the ball as numbers in screen terms
  // (right / up the screen); HR.Sprites.handle draws that body. One texture per actor, repainted when the picture changes.
  Actor.prototype.handleTex = function (q, back) {
    var s = S(), src = this.src;
    if (!q || !s || typeof s.handle !== 'function' || !src || !src.look) return null;
    var Q = q, c = null;
    // v14: a computer player's handle comes in his own terms (his right, toward the rim). Turn it into the screen's
    // first, so the lean you see goes the way he is really moving, from either camera.
    if (q.B) {
      var cb = Scene.camBasis(), B = q.B;
      if (cb) {
        var m00 = B.rx * cb.rx + B.rz * cb.rz, m01 = B.fx * cb.rx + B.fz * cb.rz, m10 = B.rx * cb.fx + B.rz * cb.fz, m11 = B.fx * cb.fx + B.fz * cb.fz;
        var bl = m00 * q.bl + m01 * q.bf;
        // from the side the ball on his far or near hip would sit in front of his chest: keep it out on one side of the drawing
        if (Math.abs(bl) > 0.08) this.hbs = bl > 0 ? 1 : -1;
        if (Math.abs(q.bl) > 0.3 && Math.abs(bl) < 0.34) bl = (this.hbs || 1) * 0.34;
        Q = q = { lat: m00 * q.lat + m01 * q.fwd, fwd: m10 * q.lat + m11 * q.fwd, hl: m00 * q.hl + m01 * q.fwd * 0.7, bl: bl, bf: m10 * q.bl + m11 * q.bf,
          bh: q.bh, dep: q.dep, low: q.low, rise: q.rise, snap: q.snap, push: q.push, st: q.st, sv: q.sv, go: q.go, dx: m00 * q.dx + m01 * q.dy, dy: m10 * q.dx + m11 * q.dy };
      }
    }
    // seen from the front his right is on the left of the screen, and "up the screen" is behind him
    if (!back) Q = { lat: -q.lat, fwd: -q.fwd, hl: -q.hl, bl: -q.bl, bf: -q.bf, bh: q.bh, dep: q.dep, low: q.low, rise: q.rise, snap: q.snap, push: q.push, st: q.st, sv: q.sv, go: q.go, dx: -q.dx, dy: -q.dy };
    try { c = s.handle(src.look, src.kit, Q, back); } catch (e) { c = null; }
    return this.dynTex(c);
  };
  // v91 (Shine): a man on the drive is drawn striding the way he is really going, tipped into his turn, from wherever the
  // camera is. The engine gives the step, the way he's going and the lean; HR.Sprites.stride draws that body.
  var STRIDE_N = { drive: 6, drivef: 8, dribrun: 8 };   // the run up the floor with the ball too (but not a spin move, which turns on the spot)
  Actor.prototype.strideTex = function (D) {
    var s = S(), src = this.src, n = STRIDE_N[D.pose], cd = this.rm.camDir, cr = this.rm.camRight, c = null;
    if (!s || typeof s.stride !== 'function' || !src || !src.look) return null;
    var v = D.pdir, gx = v ? v[0] : D.vx, gz = v ? v[1] : D.vz, gl = Math.hypot(gx, gz); if (gl < 0.3) { gx = D.fx; gz = D.fz; gl = Math.hypot(gx, gz) || 1; }
    gx /= gl; gz /= gl;
    var rt = gx * cr.x + gz * cr.z, dot = gx * cd.x + gz * cd.z, view = this.view;     // the way he is GOING picks the view
    if (view !== 'f' && view !== 'b' && view !== 's') view = 'f';
    if (!D.noSide && Math.abs(dot) < (view === 's' ? 0.5 : 0.34)) view = 's';
    else if (view === 's' || Math.abs(dot) > 0.2) view = dot < 0 ? 'b' : 'f';
    this.view = view; this.isBack = view === 'b';
    // the picture he is on: the engine's own step when it is driving the pose, else the frame it asked for
    var ph = D.phase != null ? ((D.phase % 1) + 1) % 1 : -1; if (Math.floor(ph * n) !== D.frame) ph = ((D.frame || 0) + 0.5) / n;
    var hand = (D.out || D.hand || 1) < 0 ? -1 : 1, q = { ph: ph, hand: hand, amp: v || !D.vx ? 1 : clamp(0.55 + Math.hypot(D.vx, D.vz) * 0.1, 0.7, 1) }, fl = 1;
    if (view === 's') { fl = rt >= 0 ? 1 : -1; q.dx = 1; q.dy = 0; q.far = hand * fl < 0; }
    else {
      // own right is the screen's right from behind, its left from in front; the lean tips him toward the right of his line
      var k = view === 'b' ? 1 : -1; q.dx = rt * k; q.dy = Math.abs(dot); q.lean = (D.lean || 0) * Math.abs(dot);
    }
    try { c = s.stride(src.look, src.kit, q, view); } catch (e) { c = null; }
    var t = this.dynTex(c); return t ? { t: t, fl: fl } : null;
  };
  // v94 (Shine: "it should match, go from the drive to him in momentum taking the two steps"): a man finishing is drawn from the
  // moment the engine says he is in (his steps, going up, the ball leaving his hand, on the rim, landing), seen from the way
  // he is facing. The view he came in on is kept unless he has really turned.
  var FIN_TURN = { dunkrev: 1, spin360: 1, spinmill: 1 };   // v113 he turns in the air: drawn from the way he faces right now
  Actor.prototype.finTex = function (D, q) {
    var s = S(), src = this.src, cd = this.rm.camDir, cr = this.rm.camRight, c = null;
    if (!s || typeof s.finish !== 'function' || !src || !src.look) return null;
    var gx = D.fx, gz = D.fz, v = Math.hypot(D.vx, D.vz); if (q.st === 0 && !q.two && v > 1) { gx = D.vx / v; gz = D.vz / v; }
    var rt = gx * cr.x + gz * cr.z, dot = gx * cd.x + gz * cd.z, view = this.view;
    if (view !== 'f' && view !== 'b' && view !== 's') view = 'f';
    if (!D.noSide && Math.abs(dot) < (view === 's' ? 0.62 : 0.42)) view = 's';
    else if (view === 's' || Math.abs(dot) > 0.2) view = dot < 0 ? 'b' : 'f';
    if (q.st >= 1 && this.fv && !FIN_TURN[q.k]) view = this.fv; else this.fv = view;   // off the floor he is seen from where he took off
    this.view = view; this.isBack = view === 'b';
    var Q = { k: q.k, st: q.st, ph: q.ph, s: q.s, r: q.r, hand: q.hand, two: q.two, lean: 0 }, fl = 1;
    if (view === 's') { fl = q.st >= 1 && this.fvl && !FIN_TURN[q.k] ? this.fvl : rt >= 0 ? 1 : -1; this.fvl = fl; Q.dx = 1; Q.dy = 0; Q.near = q.hand * fl > 0; }
    else { Q.dx = rt * (view === 'b' ? 1 : -1); Q.dy = Math.abs(dot); Q.lean = q.lean * Math.abs(dot); }
    try { c = s.finish(src.look, src.kit, Q, view); } catch (e) { c = null; }
    var t = this.dynTex(c); return t ? { t: t, fl: fl } : null;
  };
  // v128 (Shine: "smoother more realistic jumpshot animation ... when shooting off the run"): a man shooting a jumper, drawn from
  // the moment the engine says he is in. The way he faces and the way he is travelling are both turned to the screen, so his
  // shoulders are at the rim while his legs still go where he was running.
  Actor.prototype.jumpTex = function (D, q) {
    var s = S(), src = this.src, cd = this.rm.camDir, cr = this.rm.camRight, c = null;
    if (!s || typeof s.jumper !== 'function' || !src || !src.look) return null;
    var fx = q.face ? q.face[0] : D.fx, fz = q.face ? q.face[1] : D.fz, rt = fx * cr.x + fz * cr.z, dot = fx * cd.x + fz * cd.z, view = this.view, fl = 1;
    if (view !== 'f' && view !== 'b' && view !== 's') view = 'f';
    if (!D.noSide && Math.abs(dot) < (view === 's' ? 0.62 : 0.42)) view = 's';
    else if (view === 's' || Math.abs(dot) > 0.2) view = dot < 0 ? 'b' : 'f';
    var h = this.fv; if (q.tl > 0.2 && h && (h === 's' ? Math.abs(dot) < 0.75 : h === 'b' ? dot < -0.3 : dot > 0.3)) view = h;   // squared up: he is seen from there until he is down again, unless he is still turning (a fade out of the post)
    if (view !== h) { this.fv = view; this.fvl = 0; }
    this.view = view; this.isBack = view === 'b';
    if (view === 's') { fl = q.tl > 0.2 && this.fvl ? this.fvl : rt >= 0 ? 1 : -1; this.fvl = fl; }
    var g = q.go, Q = { tl: q.tl, ta: q.ta, run: q.run, back: q.back, ft: q.ft, drib: q.drib, first: q.first, ball: q.ball, fl: fl, face: Math.atan2(rt, -dot), go: g ? Math.atan2(g[0] * cr.x + g[1] * cr.z, -(g[0] * cd.x + g[1] * cd.z)) : 0 };
    try { c = s.jumper(src.look, src.kit, Q, view); } catch (e) { c = null; }
    var t = this.dynTex(c); return t ? { t: t, fl: fl } : null;
  };
  // v134 (Shine: "fancy passes ... no looks behind the backs and one hand passes"): a man in the middle of a move, drawn from the moment
  // the engine says he is in (HR.Sprites.move). His legs keep running under it: the step goes round by the floor he really covers.
  Actor.prototype.moveTex = function (D, q, dt) {
    var s = S(), src = this.src, cd = this.rm.camDir, cr = this.rm.camRight, c = null; if (!s || typeof s.move !== 'function' || !src || !src.look) return null;
    var fx = q.face ? q.face[0] : D.fx, fz = q.face ? q.face[1] : D.fz, rt = fx * cr.x + fz * cr.z, dot = fx * cd.x + fz * cd.z, view = this.view, fl = 1, sp = Math.hypot(D.vx, D.vz);
    if (view !== 'f' && view !== 'b' && view !== 's') view = 'f';
    if (!D.noSide && Math.abs(dot) < (view === 's' ? 0.62 : 0.42)) view = 's';
    else if (view === 's' || Math.abs(dot) > 0.2) view = dot < 0 ? 'b' : 'f';
    if (view !== this.fv) { this.fv = view; this.fvl = 0; }
    this.view = view; this.isBack = view === 'b'; if (view === 's') { fl = Math.abs(rt) < 0.3 && this.fvl ? this.fvl : rt >= 0 ? 1 : -1; this.fvl = fl; }
    var md = this.gx == null ? 0 : Math.hypot(D.x - this.gx, D.z - this.gz); this.gx = D.x; this.gz = D.z; if (md > 0.8) md = 0;
    if (this.gph == null) this.gph = Math.random();
    var g = sp > 4.2 ? 2 : 1, m = q.air || D.y > 0.04 ? 0 : clamp((sp - 0.7) / 1.5, 0, 1), look = 0; this.gph = (this.gph + md / s.gaitLen(src.look, g === 2 ? 'run' : 'jog')) % 1;
    if (q.eye) {
      var er = q.eye[0] * cr.x + q.eye[1] * cr.z, ed = q.eye[0] * cd.x + q.eye[1] * cd.z;
      look = view === 's' ? (er * fl > 0.35 ? 0 : ed > 0 ? 1 : -1) : Math.abs(er) < 0.45 ? 0 : er > 0 ? 1 : -1; this.hl = look; this.hlv = view;
    } else if (q.watch) look = this.headLook(D, view, rt, dt);
    var Q = { k: q.k, t: q.t, hand: q.hand, aim: q.aim, f: q.f, look: look, m: m, g: g, ph: this.gph, fl: fl, lazy: q.lazy, face: Math.atan2(rt, -dot), go: sp > 0.3 ? Math.atan2(D.vx * cr.x + D.vz * cr.z, -(D.vx * cd.x + D.vz * cd.z)) : 0 };
    try { c = s.move(src.look, src.kit, Q, view); } catch (e) { c = null; }
    if (!c && q.lazy) { if (this.gpc && this.gpv === view) { c = this.gpc; fl = this.gpf; } else { Q.lazy = 0; c = s.move(src.look, src.kit, Q, view); } }
    if (!c) return null; this.gpc = c; this.gpv = view; this.gpf = fl;
    return { t: this.dynTex(c), fl: fl };
  };
  // v126 (Shine: "make players fall the way they got fouled"): a man knocked down, drawn from the moment the engine says he is in.
  // He is seen from the side he had to the camera when he was hit, and goes over to the side of the screen the bump
  // came from. When that is straight at the camera or away from it, the way he was travelling picks the side.
  Actor.prototype.tumbleTex = function (D, q) {
    var s = S(), src = this.src, cd = this.rm.camDir, cr = this.rm.camRight, c = null, kit = src && src.kit;
    if (!s || typeof s.tumble !== 'function' || !src || !src.look) return null;
    if (!this.tv) {
      this.tv = D.fx * cd.x + D.fz * cd.z < -0.15 ? 'b' : 'f';
      var d = q.dir, g = q.go || d, lt = d[0] * cr.x + d[1] * cr.z, lg = g[0] * cr.x + g[1] * cr.z; if (q.from) lt = lt * 0.4 + q.from[0] * cr.x + q.from[1] * cr.z;
      if (Math.abs(lt) < 0.2) lt += lg * 0.6;
      this.tfl = lt >= 0 ? 1 : -1;
    }
    this.view = q.st >= 4 ? 'f' : this.tv; this.isBack = this.view === 'b';
    try { c = s.tumble(src.look, kit, q, this.tv, this.tfl); } catch (e) { c = null; }   // v135 drawn the way he goes down
    var t = this.dynTex(c); return t ? { t: t, fl: 1 } : null;
  };
  // v93 (Shine: "they all look like they're ice skating"): everyone without the ball, and the walk up with it, on legs that
  // hold the floor. The step goes round by the ground he really covered since the last picture, so a foot that is down stays
  // down. Going the way he faces he walks, jogs, runs or sprints; square to somebody and moving sideways he slides; backing
  // off he backpedals. His head stays on the ball while his body runs.
  var GAIT_P = { walk: 1, run: 1, sprint: 1, slide: 1, dribwalk: 1 }, GAIT_UP = [['walk', 0, 2.3], ['jog', 1.9, 4.0], ['run', 3.6, 5.7], ['sprint', 5.3, 99]];
  Actor.prototype.gaitTex = function (D, dt) {
    var s = S(), src = this.src, cd = this.rm.camDir, cr = this.rm.camRight;
    if (!s || typeof s.gait !== 'function' || !src || !src.look) return null;
    var sp = Math.hypot(D.vx, D.vz), wb = D.pose === 'dribwalk', fx = D.fx, fz = D.fz, vx = sp > 0.15 ? D.vx / sp : fx, vz = sp > 0.15 ? D.vz / sp : fz;
    var c = fx * vx + fz * vz, g0 = this.gg, g = '', i;
    if (D.pose === 'slide') g = c < -0.86 ? 'back' : 'slide';
    else if (!wb && sp < 4.6 && c < (g0 === 'back' ? -0.5 : -0.64)) g = 'back';
    else if (!wb && sp < 4.6 && c < (g0 === 'step' || g0 === 'slide' ? 0.76 : 0.6)) g = D.def ? 'slide' : 'step';
    else { for (i = 0; i < 4; i++) if (GAIT_UP[i][0] === g0 && sp > GAIT_UP[i][1] && sp < GAIT_UP[i][2]) g = g0; if (!g) g = sp < 2.1 ? 'walk' : sp < 3.8 ? 'jog' : sp < 5.5 ? 'run' : 'sprint'; if (wb && g !== 'walk') g = 'jog'; }
    if (g !== g0) { this.gT = (this.gT || 0) + dt; if (g0 && this.gT < 0.07) g = g0; else this.gT = 0; } else this.gT = 0;   // a gait he would only be in for a frame isn't shown
    this.gg = g;
    var md = this.gx == null ? 0 : Math.hypot(D.x - this.gx, D.z - this.gz); this.gx = D.x; this.gz = D.z; if (md > 0.8) md = 0;
    if (this.gph == null) this.gph = Math.random();
    this.gph = (this.gph + md / s.gaitLen(src.look, g)) % 1;
    // the view: the way he is going when he runs, the way he is squared up when he slides or backs off
    var sq = g === 'slide' || g === 'step' || g === 'back', wx = sq ? fx : vx, wz = sq ? fz : vz, rt = wx * cr.x + wz * cr.z, dot = wx * cd.x + wz * cd.z, view = this.view;
    if (view !== 'f' && view !== 'b' && view !== 's') view = 'f';
    if (!D.noSide && Math.abs(dot) < (view === 's' ? 0.52 : 0.36)) view = 's';
    else if (view === 's' || Math.abs(dot) > 0.2) view = dot < 0 ? 'b' : 'f';
    this.view = view; this.isBack = view === 'b';
    var fl = 1, kit = src.kit, q = { g: g, ph: this.gph, dx: 0, dy: 1 };
    if (view === 's') fl = rt >= 0 ? 1 : -1;
    else if (g === 'slide' || g === 'step') {   // drawn going to the right of the picture
      var lat = vx * cr.x + vz * cr.z; fl = (Math.abs(lat) < 0.15 && this.gfl ? this.gfl : lat >= 0 ? 1 : -1); this.gfl = fl; if (view === 'b') fl = -fl;
      if (fl < 0) kit = src.mkit || (src.mkit = mirKit(src.kit));
    } else { q.dx = rt * (view === 'b' ? 1 : -1); q.dy = Math.abs(dot); if (g === 'back') { q.dx = (vx * cr.x + vz * cr.z) * (view === 'b' ? 1 : -1); q.dy = Math.max(0.5, Math.abs(vx * cd.x + vz * cd.z)); } }
    if (wb) { var hand = (D.out || D.hand || 1) < 0 ? -1 : 1; q.ball = 1; q.hand = hand; q.far = view === 's' && hand * fl < 0; }
    else q.look = this.headLook(D, view, rt, dt) * (view === 's' ? 1 : fl);
    var pc = s.gait(src.look, kit, q, view);
    if (!pc) { if (this.gpc && this.gpv === view) { pc = this.gpc; fl = this.gpf; } else { s.gaitStat.left = 1; pc = s.gait(src.look, kit, q, view); } }   // too many new pictures this frame: the last one stands a frame longer
    if (!pc) return null;
    this.gpc = pc; this.gpv = view; this.gpf = fl;
    return { t: this.dynTex(pc), fl: fl };
  };
  // which way his head is turned from his body, to keep his eyes on what he is watching. It takes a moment to turn, and
  // never flicks back and forth.
  Actor.prototype.headLook = function (D, view, rt, dt) {
    var cur = this.hl || 0, want = 0, W = D.watch;
    if (view !== this.hlv) { this.hlv = view; this.hl = cur = 0; this.hlT = 0.12; }
    if (W) {
      var cd = this.rm.camDir, cr = this.rm.camRight, x = W.x - D.x, z = W.z - D.z, l = Math.hypot(x, z);
      if (l > 0.8) {
        var tr = (x * cr.x + z * cr.z) / l, td = (x * cd.x + z * cd.z) / l, sd = Math.abs(td) < 0.6;
        if (view === 's') want = sd ? (tr * rt >= 0 ? 0 : 1) : td > 0 ? 1 : -1;
        else if (sd || (td > 0) !== (view === 'f')) want = Math.abs(tr) > 0.2 ? (tr > 0 ? 1 : -1) : cur;
      }
    }
    if (want === cur) this.hlT = 0; else { this.hlT = (this.hlT || 0) + dt; if (this.hlT > 0.22) { this.hl = cur = want; this.hlT = 0; } }
    return cur;
  };
  Actor.prototype.dynTex = function (c) {
    var cw = c && (c.width || c.w), ch = c && (c.height || c.h);
    if (!cw) return null;
    this.near = (c.near || 0) * this.px;
    var d = this.dyn;
    if (!d || d.cv.width !== cw || d.cv.height !== ch) {
      if (d) d.tex.dispose();
      var cv = mk(cw, ch); d = this.dyn = { cv: cv, g: ctx(cv), tex: toTex(cv), src: null };
    }
    if (d.src !== c) { d.src = c; if (c.img) d.g.putImageData(c.img, 0, 0); else { d.g.clearRect(0, 0, d.cv.width, d.cv.height); d.g.drawImage(c, 0, 0); } d.tex.needsUpdate = true; }
    return d.tex;
  };
  Actor.prototype.dispose = function () { this.byCanvas.forEach(function (t) { t.dispose(); }); this.byCanvas.clear(); if (this.dyn) { this.dyn.tex.dispose(); this.dyn = null; } };

  function heroActor(rm, o) {
    o = o || {}; o.look = opts.look || DEF.look;
    var a = new Actor(rm, playerSrc(o.look, opts.kit || DEF.kit), o);
    a.canBack = true; rm.hero = a; return a;
  }
  function kitFor(base, number) { return { primary: base.primary, secondary: base.secondary, number: number == null ? base.number : number, bot: base.bot }; }

  // ------------------------------------------------------------------ TITLE
  function buildTitle() {
    var rm = newRoom('title', 0x06050d, 0x0b0918, 8, 24);
    rm.fov = 42; rm.hfov = 32; rm.sway = 0.12; rm.defPose = 'dribble';
    var team = opts.team || DEF.team;
    var floorT = stex('hardwood', {}, 8, 8);
    var floor = plane(rm, 24, 24, texMat(floorT, '#a8622a', { shininess: 60, specular: 0x3a3028, color: 0x8a7a70 }), 0, 0, 0, -Math.PI / 2);
    floor.renderOrder = -1;
    // circle of light on the floor + key spotlight
    var spot = new T.SpotLight(0xffe7c4, 2.2, 16, 0.42, 0.55, 1.2); spot.position.set(0, 7.5, 1.2); spot.target.position.set(0, 0, 0);
    rm.scene.add(spot); rm.scene.add(spot.target);
    rm.scene.add(new T.HemisphereLight(0x3b3a7a, 0x120a10, 0.55));
    var pl1 = add(rm, new T.PointLight(0xff5a4e, 1.6, 9, 1.4), -3.2, 1.4, -1.6);
    var pl2 = add(rm, new T.PointLight(0x2ec4b6, 1.6, 9, 1.4), 3.2, 1.4, -1.6);
    cone(rm, '#ffe2b0', 0.25, 1.9, 7.5, 0, 7.5, 0.3, 0.075);
    glow(rm, '#fff2d0', 1.4, 0, 7.3, 0.3, 0.9);
    var pool = plane(rm, 4.6, 4.6, basic({ map: glowTex(), color: col('#ffcf8a'), transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false }), 0, 0.02, 0.1, -Math.PI / 2);
    pool.renderOrder = 1;
    // backdrop: dark stands, sweeping coloured beams, distant bokeh lights
    var crowd = stex('crowd', {}, 6, 2);
    var st = plane(rm, 40, 7, texMat(crowd, '#1f1c3d', { color: 0x2c2848 }, basic), 0, 3.2, -13);
    st.rotation.x = -0.3;
    var c2 = ['#ff5a4e', '#ffd23f', '#2ec4b6', '#f4f1ff', '#6b5bd6'];
    for (var i = 0; i < 11; i++) glow(rm, c2[i % 5], rnd(0.6, 1.3), -11 + i * 2.2 + rnd(-0.5, 0.5), rnd(5.5, 8), -11.5, 0.45);
    var beams = [['#2ec4b6', -5], ['#ff5a4e', 5], ['#6b5bd6', 0]].map(function (b, k) {
      var c = cone(rm, b[0], 0.2, 2.6, 13, b[1], 9, -8, 0.09); c.userData.k = k; return c;
    });
    rm.tickers.push(function () { beams.forEach(function (c) { var k = c.userData.k; c.rotation.z = Math.sin(now * 0.4 + k * 2.1) * 0.45; c.rotation.x = 0.25 + Math.cos(now * 0.33 + k) * 0.12; }); });
    // low rim of light behind the player (court edge)
    glow(rm, team.primary, 3, 0, 0.1, -3.3, 0.35);
    dust(rm, 70, 0, 0.2, 0.3, 1.6, 6.5, 1.6, '#ffe7c4', 1);
    heroActor(rm, { x: 0, z: 0.3, idle: 'dribble' });
    setCam(rm, 0, 1.12, 0.2, 4.9, 0.3, 0, true);
    rm.tickers.push(function () { pl1.intensity = 1.4 + Math.sin(now * 1.3) * 0.3; pl2.intensity = 1.4 + Math.cos(now * 1.1) * 0.3; rm.goal.yaw = Math.sin(now * 0.18) * 0.22; });
    return rm;
  }

  // ------------------------------------------------------------------ LOCKER ROOM
  function boardCanvas() {
    var c = mk(64, 32), g = ctx(c);
    function r(cl, x, y, w, h) { g.fillStyle = cl; g.fillRect(x, y, w, h); }
    r('#9a96b8', 0, 0, 64, 32); r('#eeeaf8', 1, 1, 62, 29); r('#9a96b8', 0, 30, 64, 2);
    r('#c9c4e0', 32, 3, 1, 24); r('#c9c4e0', 4, 15, 56, 1);
    function X(x, y) { for (var i = 0; i < 4; i++) { r('#d23b33', x + i, y + i, 1, 1); r('#d23b33', x + 3 - i, y + i, 1, 1); } }
    function O(x, y) { r('#2a52c9', x + 1, y, 2, 1); r('#2a52c9', x + 1, y + 3, 2, 1); r('#2a52c9', x, y + 1, 1, 2); r('#2a52c9', x + 3, y + 1, 1, 2); }
    O(8, 6); O(20, 21); O(42, 8); O(50, 20); O(36, 22); X(12, 10); X(24, 17); X(45, 13); X(54, 24); X(31, 6);
    for (var i = 0; i < 10; i++) r('#2a52c9', 12 + i, 8 + (i >> 1), 1, 1);
    for (i = 0; i < 9; i++) r('#2a52c9', 44 - i, 11 + i, 1, 1);
    r('#ff5a4e', 2, 31, 6, 1); r('#2ec4b6', 9, 31, 4, 1);
    return c;
  }
  function buildLocker() {
    var rm = newRoom('locker', 0x0c0a16, 0x160f1c, 6, 16);
    rm.fov = 50; rm.hfov = 64; rm.sway = 0.05;
    var team = opts.team || DEF.team, kit = opts.kit || DEF.kit, tp = team.primary || kit.primary, ts = team.secondary || kit.secondary;
    var W = 4.4, D = 2.9, H = 3.3;
    var floor = plane(rm, W * 2, 9, texMat(stex('concrete', {}, 4, 4.5), '#4a4860', { shininess: 40, specular: 0x262230 }), 0, 0, 1.6, -Math.PI / 2);
    var wallT = stex('lockerWall', {}, 5.5, 2);
    plane(rm, W * 2, H, texMat(wallT, '#c9c6d8', { color: 0xb0aac8 }), 0, H / 2, -D);
    var sw = stex('lockerWall', {}, 5, 2);
    plane(rm, 8, H, texMat(sw, '#c9c6d8', { color: 0xa8a2c0 }), -W, H / 2, 1, 0, Math.PI / 2);
    plane(rm, 8, H, texMat(sw, '#c9c6d8', { color: 0xa8a2c0 }), W, H / 2, 1, 0, -Math.PI / 2);
    plane(rm, W * 2, 9, texMat(stex('lockerWall', {}, 4, 4), '#8a86a0', { color: 0xa8a4bc }, lambert), 0, H, 1, Math.PI / 2);
    // lockers
    var n = 9, lw = 0.82, side = phong({ color: col(shade(tp, 0.55)), shininess: 30 }), num = kit.number == null ? 23 : kit.number;
    for (var i = 0; i < n; i++) {
      var no = i === 4 ? num : (i * 7 + 3) % 99;
      var lt = stex('locker', { color: tp, number: no });
      var front = texMat(lt, tp, { shininess: 50, specular: 0x555555 });
      var mats = [side, side, side, side, front, side];
      box(rm, lw - 0.04, 2.25, 0.45, mats, (i - (n - 1) / 2) * lw, 1.125, -D + 0.24);
    }
    // header strip with logo
    box(rm, n * lw, 0.32, 0.5, phong({ color: col(shade(ts, 0.8)), emissive: col(shade(ts, 0.25)) }), 0, 2.42, -D + 0.25);
    logoPlane(rm, team, 0.7, 0, 2.95, -D + 0.02);
    // bench
    var bt = stex('bench', {}, 2, 1);
    box(rm, 4.6, 0.12, 0.5, [lambert({ color: 0x5a3a1e }), lambert({ color: 0x5a3a1e }), texMat(bt, '#b07a3a', {}, lambert), lambert({ color: 0x3a2412 }), lambert({ color: 0x7a4f26 }), lambert({ color: 0x5a3a1e })], 0, 0.46, -1.55);
    var leg = lambert({ color: 0x2a2838 });
    box(rm, 0.08, 0.42, 0.4, leg, -2, 0.21, -1.55); box(rm, 0.08, 0.42, 0.4, leg, 2, 0.21, -1.55);
    // towel + ball on bench for detail
    box(rm, 0.5, 0.06, 0.35, lambert({ color: col(ts) }), -1.2, 0.55, -1.55);
    var bc = sp('ball', []), btx = bc ? etex('ballTex', function () { return bc; }) : null;
    var ball = add(rm, new T.Mesh(new T.PlaneGeometry(BALL_S, BALL_S), btx ? basic({ map: btx, alphaTest: 0.5 }) : basic({ color: 0xe8772e })), 1.75, 0.68, -1.45);
    rm.bbs.push(ball);
    // rolling whiteboard (tactics) in the front-left corner, angled toward the camera; the coach stands by it
    var wb = etex('board', boardCanvas), wbG = new T.Group(); wbG.position.set(-2.75, 0, -0.75); wbG.rotation.y = 0.42; rm.scene.add(wbG);
    var face = new T.Mesh(new T.PlaneGeometry(1.7, 0.85), texMat(wb, '#eeeaf8', { color: 0xe8e4f4, emissive: col('#34304a') }, lambert)); face.position.set(0, 1.55, 0.03); wbG.add(face);
    var fr = lambert({ color: 0x2a2838 });
    [[0, 1.995, 1.8, 0.05], [0, 1.105, 1.8, 0.05]].forEach(function (b) { var m = new T.Mesh(new T.BoxGeometry(b[2], b[3], 0.06), fr); m.position.set(b[0], b[1], 0); wbG.add(m); });
    [-0.88, 0.88].forEach(function (x) { var m = new T.Mesh(new T.BoxGeometry(0.05, 2.0, 0.06), fr); m.position.set(x, 1.0, 0); wbG.add(m); var f = new T.Mesh(new T.BoxGeometry(0.08, 0.04, 0.5), fr); f.position.set(x, 0.04, 0); wbG.add(f); });
    var tray = new T.Mesh(new T.BoxGeometry(1.5, 0.03, 0.1), lambert({ color: 0x8a86a0 })); tray.position.set(0, 1.11, 0.07); wbG.add(tray);
    add(rm, new T.PointLight(0xfff0d8, 0.5, 3, 1.6), -2.3, 2.1, 0.1);
    // tunnel door on right wall (bright)
    plane(rm, 1.3, 2.3, basic({ color: col('#bfe8ff') }), W - 0.03, 1.15, 0.9, 0, -Math.PI / 2);
    glow(rm, '#9fdcff', 3.2, W - 0.4, 1.3, 0.9, 0.55);
    // ceiling strip lights
    var strip = basic({ color: col('#fff1d6') });
    [-1.1, 1.1].forEach(function (z) {
      box(rm, 3.6, 0.06, 0.16, strip, 0, H - 0.05, z - 0.4);
      for (var k = -1; k <= 1; k++) glow(rm, '#ffd9a0', 0.9, k * 1.2, H - 0.12, z - 0.4, 0.5);
      add(rm, new T.PointLight(0xffd59a, 1.25, 7, 1.4), 0, H - 0.35, z - 0.4);
    });
    add(rm, new T.PointLight(col(tp).getHex(), 0.9, 5, 1.6), 0, 0.4, -1.9);
    add(rm, new T.PointLight(0x7fd0ff, 0.8, 6, 1.5), W - 0.7, 1.4, 0.9);
    rm.scene.add(new T.HemisphereLight(0x8a86c0, 0x2a1e22, 0.5));
    cone(rm, '#ffe2b0', 0.4, 1.6, 3.2, 0, H, -0.3, 0.06);
    dust(rm, 40, 0, 0.3, 0, 3, 2.6, 2, '#ffe7c4', 1);
    if (opts.hub && opts.hub.k === 'mine') { mineDress(rm, team, kit, D); return rm; }   // v147
    // teammates (opts.teammates: up to 4 roster players {look, number}) hanging around the lockers + the coach by the board
    var mates = Array.isArray(opts.teammates) ? opts.teammates.filter(function (m) { return m && typeof m === 'object'; }).slice(0, 4) : null;
    var SLOTS = [[-1.5, -2.2], [1.0, -2.25], [2.1, 0.3], [2.5, -2.3]];
    if (mates && mates.length) {
      mates.forEach(function (m, i) {
        var mk_ = kitFor(kit, m.number == null ? (i * 17 + 5) % 99 : m.number), sl = SLOTS[i];
        new Actor(rm, m.look ? playerSrc(m.look, mk_) : npcSrc(11 + i * 16, mk_), { x: sl[0], z: sl[1], emissive: '#2e2a40', look: m.look });
      });
    } else {
      new Actor(rm, npcSrc(11, kitFor(kit, 7)), { x: SLOTS[0][0], z: SLOTS[0][1], emissive: '#2e2a40' });
      new Actor(rm, npcSrc(27, kitFor(kit, 32)), { x: SLOTS[2][0], z: SLOTS[2][1], emissive: '#2e2a40' });
    }
    var cl = opts.coach && opts.coach.look;
    rm.coach = new Actor(rm, figSrc('coach', cl || 3), { x: -2.2, z: -0.2, emissive: '#2e2a40', noFlip: true, look: cl || null });
    heroActor(rm, { x: -0.25, z: 0.75 });
    setCam(rm, -0.1, 1.2, -0.4, 5.2, 0.3, 0, true);
    rm.tickers.push(function () { rm.goal.yaw = Math.sin(now * 0.22) * 0.06; });
    return rm;
  }


  // ------------------------------------------------------------------ v147 (Shine): THE PLACES IN THE MENU
  // "make it feel like you're in each tab, in the locker room, in the city". Every tile on the home screen goes somewhere:
  // PLAYER is your own locker, TEAM the practice gym with the team in it, LEAGUE an arena with the best players in the
  // league at centre court, CITY a street with the shops on it, PARK the street court. They are the rooms the game already
  // has, dressed for standing around in: opts.hub = { k, people: [{ look, kit, coach }], shops: [{ img, name, c }] }.
  // The picture is lifted by hubLift of its height (Scene.setLift), because the tiles cover the bottom of the screen.
  var hubLift = 0;
  Scene.setLift = function (v) { hubLift = clamp(+v || 0, -0.12, 0.4); };
  function hubPeople(rm, list, spots, em) {
    return (list || []).slice(0, spots.length).map(function (p, i) {
      var s = spots[i], a = new Actor(rm, p.coach ? figSrc('coach', p.look || 3) : playerSrc(p.look, p.kit || opts.kit || DEF.kit), { x: s[0], z: s[1], emissive: em || '#4c4660', look: p.look || null, noFlip: !!p.coach });
      a.t = i * 1.7; return a;
    });
  }
  function hubDress(rm, H) {
    rm.hub = H.k; rm.sway = 0.05; rm.camK = 2.2;
    if (rm.name !== 'arena') return;
    // the ten players, the ball and the markers of a game are put away
    rm.actors.forEach(function (a) { a.hidden = true; a.mesh.visible = a.shadow.visible = false; if (a.refl) a.refl.visible = false; if (a.badge) a.badge.visible = false; });
    var off = [rm.ball && rm.ball.mesh, rm.ball && rm.ball.shadow, rm.ball && rm.ball.refl, rm.marker, rm.ring].filter(Boolean);
    rm.tickers.push(function () { off.forEach(function (o) { o.visible = false; }); });
    if (H.k === 'gym') {
      hubPeople(rm, H.people, [[8.3, 0.05], [9.0, -1.45], [9.4, 1.5], [11.0, -0.7], [11.3, 2.5], [11.2, -2.6], [11.0, 0.85]], '#57525e');
      rm.hfov = 42; setCam(rm, 9.2, 1.35, 0, 6.4, 0.55, -Math.PI / 2 + 0.1, true);
      rm.tickers.push(function () { rm.goal.yaw = -Math.PI / 2 + 0.1 + Math.sin(now * 0.2) * 0.09; });
    } else if (H.k === 'park') {
      hubPeople(rm, H.people, [[9.0, 0.25], [10.4, -1.7]], '#3a3046');
      rm.hfov = 46; setCam(rm, 9.6, 1.5, 0, 6.6, 0.6, -Math.PI / 2 + 0.24, true);
      rm.tickers.push(function () { rm.goal.yaw = -Math.PI / 2 + 0.24 + Math.sin(now * 0.18) * 0.1; });
    } else {
      hubPeople(rm, H.people, [[0, 0.9], [-1.35, 0.1], [1.35, 0.1]]);
      cone(rm, '#fff2d0', 0.5, 2.8, 9, 0, 9, 0.4, 0.09);
      rm.hfov = 44; setCam(rm, 0, 1.5, 0, 6.2, 0.7, 0, true);
      rm.tickers.push(function () { rm.goal.yaw = Math.sin(now * 0.16) * 0.2; });
    }
  }
  // your own locker, close up: your name over the door, your number, your shoes, and you
  function mineDress(rm, team, kit, D) {
    var P1 = team.primary || kit.primary, H = opts.hub, z = -D + 0.48;
    plane(rm, 0.82, 0.17, basic({ map: toTex(textCanvas(96, 20, '#0e0c1c', '#ffd23f', String(H.name || '').toUpperCase().slice(0, 14), { size: 13, edge: '#ffd23f' })) }), 0, 2.42, z + 0.04);
    var sole = lambert({ color: 0xf4f1ff }), up = lambert({ color: col(P1) });
    [-0.18, 0.12].forEach(function (x) { box(rm, 0.14, 0.04, 0.34, sole, x + 0.9, 0.54, -1.5); box(rm, 0.13, 0.1, 0.3, up, x + 0.9, 0.61, -1.52); });
    add(rm, new T.PointLight(0xffe2b0, 0.35, 3.4, 1.4), 0.1, 2.5, -1.7);
    heroActor(rm, { x: -0.72, z: -0.7 });
    rm.hfov = 34; setCam(rm, -0.72, 1.36, -1.2, 5.6, 0.12, 0.05, true);
    rm.tickers.push(function () { rm.goal.yaw = 0.05 + Math.sin(now * 0.22) * 0.07; });
  }
  // the city: a street at dusk with the shops you can walk into, traffic, people, and you on the pavement
  function buildCity() {
    var rm = newRoom('city', 0x241a44, 0x4a3358, 24, 90), H = opts.hub || {}, team = opts.team || DEF.team, seed = 11, S0 = S(), i, R0 = srand(seed);
    String(team.abbr || '').split('').forEach(function (c) { seed = seed * 31 + c.charCodeAt(0) & 4095; }); R0 = srand(seed + 1);
    var sky = new T.Mesh(new T.SphereGeometry(100, 16, 12), basic({ map: etex('streetsky', skyCanvas), side: T.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -5; add(rm, sky, 0, -6, 0);
    var ring = new T.Mesh(new T.CylinderGeometry(70, 70, 30, 24, 1, true), basic({ map: etex('skyline:' + seed, function () { return skylineCanvas(seed); }, 3, 1), transparent: true, alphaTest: 0.1, side: T.BackSide, fog: false })); add(rm, ring, 0, 14, 0);
    // the ground: pavement, a kerb, the road with its lines, the far pavement
    plane(rm, 80, 9, lambert({ map: stex('concrete', {}, 30, 4), color: 0xb8b0c8 }), 0, 0, 3.2, -Math.PI / 2);
    box(rm, 80, 0.14, 0.24, lambert({ color: 0x9a96b0 }), 0, 0.0, -1.4); box(rm, 80, 0.14, 0.24, lambert({ color: 0x9a96b0 }), 0, 0.0, -7.0);
    plane(rm, 80, 5.6, lambert({ color: 0x3a3848 }), 0, -0.06, -4.2, -Math.PI / 2); plane(rm, 80, 2.4, lambert({ map: stex('concrete', {}, 30, 1), color: 0xa8a0b8 }), 0, 0, -8.2, -Math.PI / 2);
    for (i = -9; i <= 9; i++) plane(rm, 1.5, 0.12, basic({ color: 0xc8a848 }), i * 3.4, -0.04, -4.2, -Math.PI / 2);
    // the row: one storefront per shop, a floor or five of lit windows over each
    var shops = (H.shops || []).slice(0, 8), n = Math.max(6, shops.length), W = 3.7, z = -9;
    var wins = [0, 1, 2].map(function (q) { return etex('citywin:' + seed + q, function () {
      var c = mk(32, 64), g = ctx(c), Q = srand(seed + q * 7), x, y; g.fillStyle = ['#4a3246', '#33344e', '#54402e'][q]; g.fillRect(0, 0, 32, 64);
      for (y = 3; y < 62; y += 8) for (x = 3; x < 30; x += 7) { g.fillStyle = Q() < 0.45 ? (Q() < 0.8 ? '#ffc46a' : '#9cd0ff') : '#1c1a30'; g.fillRect(x, y, 4, 5); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y + 5, 4, 1); }
      return c; }); });
    for (i = -2; i < n + 2; i++) {
      var sh = shops[i], x = (i - (n - 1) / 2) * W, h = 5 + R0() * 9, q = (i + 9) % 3;
      box(rm, W - 0.06, h, 3, lambert({ map: wins[q], emissive: col('#5a4a50'), emissiveMap: wins[q] }), x, 3.1 + h / 2, z - 1.5);
      box(rm, W - 0.04, 3.1, 3, lambert({ color: [0x2e2a3a, 0x3a2c30, 0x262c3c][q] }), x, 1.55, z - 1.52);
      box(rm, W - 0.3, 0.12, 0.8, lambert({ color: col(sh ? sh.c : '#5a5478') }), x, 2.62, z + 0.4);
      if (!sh) { plane(rm, 1.6, 1.7, basic({ color: 0x5a4a34 }), x, 1.3, z + 0.02); continue; }
      (function (sh, x) {
        var m = basic({ color: 0x201c30 }), im = new Image();
        im.onload = function () { if (!room || room !== rm) return; var t = new T.Texture(im); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; m.map = t; m.color.set(0xffffff); m.needsUpdate = true; };
        if (sh.img) im.src = sh.img;
        plane(rm, W - 0.5, 2.0, m, x, 1.42, z + 0.03);
        plane(rm, W - 0.5, 0.5, basic({ map: toTex(textCanvas(120, 20, '#0e0c1c', sh.c || '#ffd23f', sh.name || '', { size: 13, edge: sh.c })) }), x, 2.98, z + 0.06);
        glow(rm, sh.c || '#ffd23f', 3.4, x, 2.6, z + 0.5, 0.28);
      })(sh, x);
    }
    // street lamps, people on both pavements, and the traffic going by behind you
    var post = phong({ color: 0x3a3850, shininess: 50 });
    for (i = -2; i <= 2; i++) { box(rm, 0.1, 4.2, 0.1, post, i * 5.6 + 2.8, 2.1, -1.8); box(rm, 0.5, 0.1, 0.24, post, i * 5.6 + 2.6, 4.2, -1.8); glow(rm, '#ffdca0', 2.2, i * 5.6 + 2.5, 4.05, -1.8, 0.8); }
    [-8, 0, 8].forEach(function (x) { add(rm, new T.PointLight(0xffd59a, 1.0, 12, 1.3), x, 3.4, -6.4); }); add(rm, new T.PointLight(0xffe2c0, 0.8, 9, 1.4), 0, 3.2, 2.4);
    rm.scene.add(new T.HemisphereLight(0xa08ad8, 0x3a2a34, 0.85));
    if (S0 && S0.randomLook) for (i = 0; i < 9; i++) {
      var gy = null; try { gy = crowdGuy(rm, S0, streetLook(S0, seed * 13 + i * 17, R0), -9.5 + i * 2.4 + R0() * 0.6 + (i === 4 ? 1.9 : 0), i % 3 === 1 ? -0.6 + R0() * 0.3 : -7.9 + R0() * 0.4, i * 7 + seed); } catch (e) { gy = null; }
      if (gy) (function (gy) { gy.set(0); rm.tickers.push(function () { gy.set(Math.sin(now * (1.2 + gy.k) + gy.ph) > 0.3 ? 1 : 0); }); })(gy);
    }
    var cars = [['#c4302b', 1, -4.7], ['#ffd23f', -1, -6.1], [team.primary || '#3a6df0', 1, -4.7]].map(function (q, k) {
      var G0 = new T.Group(), b = lambert({ color: col(q[0]) }), gl = lambert({ color: 0x8ab8d8, emissive: col('#22303a') }), bk = lambert({ color: 0x101018 });
      var part = function (w, h, d, m, x, y) { var e = new T.Mesh(new T.BoxGeometry(w, h, d), m); e.position.set(x, y, 0); G0.add(e); };
      part(3.9, 0.55, 1.6, b, 0, 0.55); part(2.0, 0.5, 1.4, gl, -0.1, 1.05); part(1.7, 0.08, 1.45, b, -0.1, 1.33); part(0.5, 0.42, 1.64, bk, -1.2, 0.2); part(0.5, 0.42, 1.64, bk, 1.2, 0.2);
      part(0.08, 0.16, 1.3, basic({ color: 0xfff2c8 }), 1.96 * q[1], 0.62); part(0.08, 0.14, 1.3, basic({ color: 0xff3a3a }), -1.96 * q[1], 0.62);
      G0.scale.setScalar(0.82); G0.position.set(-40 + k * 17, 0, q[2]); rm.scene.add(G0); return { g: G0, v: q[1] * (5.5 + k * 1.2) };
    });
    rm.tickers.push(function (dt) { cars.forEach(function (c) { c.g.position.x += c.v * dt; if (Math.abs(c.g.position.x) > 42) c.g.position.x = -41 * Math.sign(c.v); }); });
    heroActor(rm, { x: -0.55, z: 0.35 });
    rm.fov = 50; rm.hfov = 44; setCam(rm, 0, 1.7, -0.6, 6.4, 0.55, 0, true);
    // a slow look down the street and back, so every shop goes by
    rm.tickers.push(function () { var u = Math.sin(now * 0.13); rm.goal.x = u * 2.6; rm.goal.yaw = -u * 0.12; if (rm.hero) rm.hero.x = rm.hero.tx = -0.55 + u * 2.3; });
    return rm;
  }

  // ------------------------------------------------------------------ OFFICE
  function buildOffice() {
    var rm = newRoom('office', 0x06060e, 0x0d0b1c, 6, 15);
    rm.fov = 50; rm.hfov = 64; rm.sway = 0.04;
    var team = opts.team || DEF.team, W = 4.2, D = 3, H = 3.3;
    plane(rm, W * 2, 8, texMat(stex('carpet', {}, 8, 8), '#3a3560', { color: 0x9a90b8 }, lambert), 0, 0, 1, -Math.PI / 2);
    var ow = stex('officeWall', {}, 4, 1.6);
    plane(rm, W * 2, H, texMat(ow, '#6a3f22', { color: 0x9a8a9a, shininess: 20 }), 0, H / 2, -D);
    var ows = stex('officeWall', {}, 4, 1.6);
    plane(rm, 8, H, texMat(ows, '#6a3f22', { color: 0x8a7a8a }), -W, H / 2, 1, 0, Math.PI / 2);
    plane(rm, 8, H, texMat(ows, '#6a3f22', { color: 0x8a7a8a }), W, H / 2, 1, 0, -Math.PI / 2);
    plane(rm, W * 2, 8, texMat(stex('officeWall', {}, 4, 3), '#3a2010', { color: 0x6a5a6a }, lambert), 0, H, 1, Math.PI / 2);
    add(rm, new T.PointLight(0xffb070, 0.9, 5, 1.5), 0, H - 0.6, 0.5);
    var pend = new T.Mesh(new T.CylinderGeometry(0.12, 0.32, 0.22, 10, 1, true), basic({ color: col('#ffcf8a'), side: T.DoubleSide })); add(rm, pend, -0.2, H - 0.55, 0.3);
    box(rm, 0.02, 0.45, 0.02, basic({ color: 0x111111 }), -0.2, H - 0.22, 0.3);
    glow(rm, '#ffcf8a', 1.4, -0.2, H - 0.68, 0.3, 0.6);
    // big skyline window
    var wt = stex('window', {}, 2, 1);
    plane(rm, 4.6, 2.1, texMat(wt, '#1a1a48', {}, basic), 0, 1.75, -D + 0.02);
    var frame = lambert({ color: 0x1a1220 });
    box(rm, 4.8, 0.1, 0.12, frame, 0, 2.82, -D + 0.05); box(rm, 4.8, 0.12, 0.2, frame, 0, 0.68, -D + 0.08);
    for (var i = -2; i <= 2; i++) box(rm, 0.07, 2.2, 0.1, frame, i * 1.17, 1.75, -D + 0.05);
    glow(rm, '#5a6cff', 5.5, 0, 1.9, -D + 0.3, 0.35);
    glow(rm, '#ff5a9e', 2.5, 1.4, 1.3, -D + 0.25, 0.25);
    add(rm, new T.PointLight(0x6a78ff, 1.5, 8, 1.3), 0, 1.8, -D + 0.8);
    // moonlight pool on the floor
    var pool = plane(rm, 4.6, 3.2, basic({ map: glowTex(), color: col('#4a5cff'), transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false }), 0, 0.02, -1.1, -Math.PI / 2);
    pool.renderOrder = 1;
    // desk + lamp
    var wood = phong({ color: 0x4a2a18, shininess: 40, specular: 0x403028 });
    box(rm, 2.4, 0.1, 1, wood, 0, 0.8, -1.2);
    box(rm, 2.3, 0.72, 0.08, lambert({ color: 0x3a2014 }), 0, 0.38, -0.74);
    box(rm, 0.1, 0.72, 0.9, lambert({ color: 0x2e1a10 }), -1.1, 0.38, -1.2); box(rm, 0.1, 0.72, 0.9, lambert({ color: 0x2e1a10 }), 1.1, 0.38, -1.2);
    box(rm, 0.7, 0.03, 0.45, lambert({ color: 0xe8e4f4, emissive: col('#302c40') }), 0.25, 0.86, -1.1).rotation.y = 0.15; // contract papers
    box(rm, 0.05, 0.4, 0.05, lambert({ color: 0x222222 }), -0.85, 1.05, -1.35);
    var shadeM = new T.Mesh(new T.CylinderGeometry(0.08, 0.17, 0.16, 8, 1, true), basic({ color: col('#ffcf6a'), side: T.DoubleSide }));
    add(rm, shadeM, -0.85, 1.28, -1.35);
    glow(rm, '#ffcf6a', 1.2, -0.85, 1.22, -1.3, 0.8);
    var lamp = add(rm, new T.PointLight(0xffc469, 1.8, 6, 1.5), -0.85, 1.15, -1.1);
    // shelf with trophies on the left wall
    box(rm, 0.35, 0.06, 2, lambert({ color: 0x3a2014 }), -W + 0.18, 1.6, -0.8);
    box(rm, 0.35, 0.06, 2, lambert({ color: 0x3a2014 }), -W + 0.18, 2.3, -0.8);
    var gold = phong({ color: 0xffd23f, emissive: col('#5a4010'), shininess: 80, specular: 0xffffff });
    [-1.5, -1.0, -0.4, 0].forEach(function (z, j) { box(rm, 0.12, 0.25 + (j % 2) * 0.1, 0.12, gold, -W + 0.2, 1.75 + (j % 2) * 0.05, z); });
    [-1.3, -0.6].forEach(function (z) { box(rm, 0.14, 0.3, 0.14, gold, -W + 0.2, 2.48, z); });
    glow(rm, '#ffd23f', 1.2, -W + 0.4, 1.9, -0.8, 0.25);
    // framed team logo + plant
    box(rm, 0.95, 0.95, 0.05, lambert({ color: 0x1a1220 }), 3.15, 2.1, -D + 0.04);
    logoPlane(rm, team, 0.8, 3.15, 2.1, -D + 0.08, 0, '#c8c0e0');
    box(rm, 0.35, 0.4, 0.35, lambert({ color: 0x3a2a40 }), -3.4, 0.2, -2.4);
    var leaf = lambert({ color: 0x2e7a4a });
    for (i = 0; i < 5; i++) { var lf = box(rm, 0.16, 0.7, 0.04, leaf, -3.4 + rnd(-0.15, 0.15), 0.75, -2.4 + rnd(-0.1, 0.1)); lf.rotation.z = rnd(-0.6, 0.6); }
    rm.scene.add(new T.HemisphereLight(0x7a78d0, 0x2e1e20, 0.75));
    add(rm, new T.PointLight(0xff8a5a, 0.6, 6, 1.5), 2.5, 2.6, 1.5);
    dust(rm, 30, 0, 0.3, -1.5, 2.2, 2.5, 1.2, '#9aa8ff', 1);
    // people
    new Actor(rm, figSrc('coach', 3), { x: 0.35, z: -1.75, emissive: '#2a2640', noFlip: true });
    new Actor(rm, figSrc('agent', 5), { x: 2.0, z: -0.15, emissive: '#2a2640', noFlip: true });
    heroActor(rm, { x: -1.05, z: 0.45 });
    setCam(rm, 0, 1.25, -0.6, 5.2, 0.4, 0, true);
    rm.tickers.push(function () { lamp.intensity = 1.7 + Math.sin(now * 7) * 0.03; rm.goal.yaw = Math.sin(now * 0.2) * 0.05; });
    return rm;
  }

  // ------------------------------------------------------------------ ARENA
  function courtCanvas(team) { return window.HR.Bowl.court(team); }   // v118 (bowl.js)
  function ledCanvas(a, b) {
    var c = mk(64, 8), g = ctx(c);
    g.fillStyle = '#0a0814'; g.fillRect(0, 0, 64, 8);
    for (var x = 0; x < 64; x++) for (var y = 1; y < 7; y++) {
      var ch = ((x + Math.abs(y - 3.5)) | 0) % 16;
      g.fillStyle = ch < 6 ? a : ch < 8 ? '#f4f1ff' : (x % 32 < 16 ? b : shade(a, 0.45));
      if ((x + y) % 2 === 0 || ch < 8) g.fillRect(x, y, 1, 1);
    }
    return c;
  }
  function netFallback() {
    var c = mk(16, 16), g = ctx(c); g.fillStyle = '#f4f1ff';
    for (var i = 0; i < 16; i++) { g.fillRect(i, i, 1, 1); g.fillRect(15 - i, i, 1, 1); }
    return c;
  }
  function buildHoop(rm, s, team) {
    var grp = new T.Group(); grp.position.set(s * HX, 0, 0); rm.scene.add(grp);
    var pad = phong({ color: col(team.primary), shininess: 30 }), steel = phong({ color: 0x2a2840, shininess: 60 });
    var base = new T.Mesh(new T.BoxGeometry(1.0, 1.0, 1.4), pad); base.position.set(s * 2.8, 0.5, 0); grp.add(base);
    var pole = new T.Mesh(new T.BoxGeometry(0.25, 3.6, 0.25), steel); pole.position.set(s * 2.75, 2.8, 0); grp.add(pole);
    var arm = new T.Mesh(new T.BoxGeometry(2.4, 0.18, 0.18), steel); arm.position.set(s * 1.65, 3.55, 0); arm.rotation.z = s * -0.08; grp.add(arm);
    var bc = mk(32, 16), bg = ctx(bc);
    bg.fillStyle = 'rgba(200,230,255,0.25)'; bg.fillRect(0, 0, 32, 16); bg.fillStyle = '#f4f1ff';
    bg.fillRect(0, 0, 32, 1); bg.fillRect(0, 15, 32, 1); bg.fillRect(0, 0, 1, 16); bg.fillRect(31, 0, 1, 16);
    bg.fillRect(11, 8, 10, 1); bg.fillRect(11, 8, 1, 7); bg.fillRect(20, 8, 1, 7);
    var bt = etex('backboard', function () { return bc; });
    var board = new T.Mesh(new T.PlaneGeometry(1.8, 1.05), basic({ map: bt, transparent: true, side: T.DoubleSide, depthWrite: false }));
    board.rotation.y = -s * Math.PI / 2; board.position.set(s * 0.38, 3.45, 0); grp.add(board);
    var rimG = new T.Group(); rimG.position.set(0, RIM, 0); grp.add(rimG);
    var rim = new T.Mesh(new T.TorusGeometry(0.26, 0.035, 4, 14), basic({ color: 0xff5a4e })); rim.rotation.x = Math.PI / 2; rimG.add(rim);
    var nt = stex('net', {}, 4, 1) || etex('netfb', netFallback, 4, 1);
    var ng = new T.CylinderGeometry(0.26, 0.16, 0.5, 10, 1, true); ng.translate(0, -0.25, 0);
    var net = new T.Mesh(ng, basic({ map: nt, transparent: true, alphaTest: 0.4, side: T.DoubleSide, color: 0xf4f1ff }));
    rimG.add(net);
    var gl = glow(rm, '#ff5a4e', 0.8, s * HX, RIM, 0, 0.35);
    return { g: grp, rimG: rimG, net: net, s: s, swT: -9, wbT: -9, wbA: 0, hgT: -9, hgD: 0, glow: gl };
  }
  // v47 (Shine: "courtside makes it look like im the only dude there ... add player benches and more courtside seats").
  // The far sideline fills up: both teams' benches (five in warmups on each, chairs in the team colour), and two rows
  // of courtside seats behind them, nearly every one taken by somebody dressed for a night out. Each row is one picture
  // on one plane (seated sprites drawn into a canvas, cached per matchup), so it costs next to nothing to draw.
  var ROWS = {};
  function hashS(t) { var h = 2166136261; t = String(t); for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 100000; }
  function mulb(a) { a = a | 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function seatRow(key, w, list) {
    if (ROWS[key]) return ROWS[key];
    var S0 = S(); if (!S0 || !S0.seated) return null;
    var pw = Math.round(w / PXW), ph = 76, c = document.createElement('canvas'); c.width = pw; c.height = ph;
    var g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    list.forEach(function (o) {
      var x = Math.round((o.x + w / 2) / PXW);
      // the chair: a low back behind the sitter, the seat, two legs
      g.fillStyle = o.chair; g.fillRect(x - 10, ph - 40, 20, 22); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x - 10, ph - 40, 20, 2);
      g.fillStyle = '#0c0a14'; g.fillRect(x - 10, ph - 19, 20, 3); g.fillRect(x - 9, ph - 16, 2, 16); g.fillRect(x + 7, ph - 16, 2, 16);
      if (!o.look) return;
      var sc = null; try { sc = S0.seated(o.look, o.kit, o.pose || 'co_sit', o.f || 0, 1, o.side ? { side: o.side } : null); } catch (e) { sc = null; }
      if (sc) g.drawImage(sc, x - Math.round(sc.width / 2), ph - sc.height);
    });
    return (ROWS[key] = c);
  }
  function rowPlane(rm, c, x, z, w) {
    var t = toTex(c), m = new T.MeshPhongMaterial({ map: t, emissiveMap: t, alphaTest: 0.5, side: T.DoubleSide, shininess: 0, specular: 0x000000, emissive: col('#3a3450') });
    var p = add(rm, new T.Mesh(new T.PlaneGeometry(w, c.height * PXW), m), x, c.height * PXW / 2, z);
    return p;
  }
  function courtRows(rm, team, kit, okit) {
    try {
      var S0 = S(); if (!S0 || !S0.seated || !S0.randomLook) return;
      var seed = hashS((team.id || team.abbr || team.name || 'h') + ':' + (opts.opp && (opts.opp.id || opts.opp.abbr) || 'a'));
      var r = mulb(seed), TEES = ['#f2f0ea', '#18181e', '#c4302b', '#3a6df0', '#e8c070', '#5b2a6e', '#2fae63', '#ef8a2e', '#8a8a94', '#f4d8e0'], PANTS = ['#1a1a22', '#3d5f95', '#5a4632', '#e8e4da', '#2a2a3a'];
      var fan = function (i) {
        var lk = S0.randomLook(seed + i * 31 + 7, { heightIn: 66 + Math.floor(r() * 12) });
        if (r() < 0.42) { lk.mom = { top: TEES[Math.floor(r() * TEES.length)], bot: PANTS[Math.floor(r() * PANTS.length)] }; lk.hair = ['long', 'puffs', 'braids', 'long', 'afro'][Math.floor(r() * 5)]; lk.beard = false; lk.heightIn = 64 + Math.floor(r() * 8); lk.weightLb = 130 + Math.floor(r() * 30); return { look: lk, kit: { primary: '#fff', secondary: '#fff', number: '' }, side: r() < 0.5 ? -1 : 1 }; }
        lk.casual = { tee: TEES[Math.floor(r() * TEES.length)], pants: PANTS[Math.floor(r() * PANTS.length)], hat: r() < 0.15 ? TEES[Math.floor(r() * TEES.length)] : null, shades: r() < 0.12 };
        if (!lk.casual.hat) delete lk.casual.hat; if (!lk.casual.shades) delete lk.casual.shades;
        return { look: lk, kit: { primary: '#fff', secondary: '#fff', number: '' } };
      };
      // the benches: chairs in the team colour, the five who aren't on the floor
      [[-1, team, kit, 0], [1, opts.opp || DEF.opp, okit, 1]].forEach(function (B) {
        var list = [], n = 6, w = 5.2;
        for (var i = 0; i < n; i++) {
          var o = { x: (i - (n - 1) / 2) * (w / n), chair: B[1].primary || '#333' };
          if (i !== (B[3] ? 0 : n - 1)) { o.look = S0.randomLook(seed + 500 + B[3] * 50 + i * 13); o.kit = { primary: B[2].primary, secondary: B[2].secondary, number: (seed + i * 7 + B[3] * 3) % 50 }; o.f = i % 2; }
          list.push(o);
        }
        var c = seatRow('bench:' + seed + ':' + B[3], w, list); if (c) rowPlane(rm, c, B[0] * 7.4, -8.75, w);
      });
      // two rows of courtside seats, wall to wall
      [[-9.45, 0], [-9.85, 1]].forEach(function (R0) {
        var list = [], w = 30, n = 42;
        for (var i = 0; i < n; i++) { var o = { x: (i - (n - 1) / 2) * (w / n) + (R0[1] ? 0.35 : 0), chair: R0[1] ? '#22203a' : '#2c2a48' }; if (r() > 0.06) { var f = fan(i + R0[1] * 100); o.look = f.look; o.kit = f.kit; o.side = f.side; o.f = Math.floor(r() * 2); } list.push(o); }
        var c = seatRow('row:' + seed + ':' + R0[1], w, list); if (c) { var p = rowPlane(rm, c, 0, R0[0], w); if (R0[1]) p.position.y += 0.12; }
      });
    } catch (e) { if (window.console) console.warn('courtRows', e); }
  }
  function buildStand(rm, w, x, z, ry, crowdTex, mats, fans) {
    var grp = new T.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry; rm.scene.add(grp);
    var th = 0.75, L = 13.5, rise = Math.sin(th) * L, run = Math.cos(th) * L;
    var cm = basic({ map: crowdTex || null, vertexColors: true });
    cm.userData.base = fans ? 0.22 : crowdTex ? 1 : 0.2;   // v18: under real fans the old crowd picture is only the dark between them
    mats.crowd.push(cm);
    var pg = new T.PlaneGeometry(w, L, 1, 6), pa = pg.attributes.position, cl = new Float32Array(pa.count * 3);
    for (var i = 0; i < pa.count; i++) { var k = 1 - (pa.getY(i) / L + 0.5) * 0.75; cl[i * 3] = k * 0.95; cl[i * 3 + 1] = k * 0.9; cl[i * 3 + 2] = k * 1.1; }
    pg.setAttribute('color', new T.BufferAttribute(cl, 3));
    var p = new T.Mesh(pg, cm);
    p.rotation.x = -(Math.PI / 2 - th); p.position.set(0, 1.3 + rise / 2, -run / 2); grp.add(p);
    var wall = new T.Mesh(new T.PlaneGeometry(w, 1.3), lambert({ color: 0x15122a })); wall.position.set(0, 0.65, 0); grp.add(wall);
    var led = new T.Mesh(new T.PlaneGeometry(w, 0.55), mats.led); led.position.set(0, 0.75, 0.02); grp.add(led);
    var top = new T.Mesh(new T.PlaneGeometry(w, 0.18), mats.strip); top.position.set(0, 1.3 + rise + 0.3, -run + 0.05); grp.add(top);
    if (fans) {
      buildFans(rm, grp, w, L, th, fans);
      if (fans.title) {   // the tournament's name along the top of the stand
        var tb = new T.Mesh(new T.PlaneGeometry(w, 1.15), basic({ map: fans.title, side: T.DoubleSide })); tb.position.set(0, 1.3 + rise + 1.0, -run + 0.08); grp.add(tb);
      }
    }
    return grp;
  }
  // ------------------------------------------------------------------ v18 the college arena (Shine's tutorial flashback)
  // opts.college = { home: { name, abbr, primary, secondary }, away: { ... }, title }. The stands are filled with standing
  // fans, each a small billboard in one merged mesh per stand, wearing a school's colours by section: the student section
  // behind the basket you attack, the visitors' end, both sides mixed. They bounce to the chant, throw their arms up, and
  // go off when Scene.crowd({ burst }) says so. Scene.crowd({ rate }) slows them down with the picture.
  var FAN_W = 10, FAN_H = 16, FAN_ROWS = 3;
  function fanAtlas(C) {
    var shirts = [C.home.primary, C.home.secondary || '#f4f1ff', C.away.primary, C.away.secondary || '#f4f1ff', '#3d3a58', '#cfcbe0', '#7a5642'];
    var skins = ['#f1c7a0', '#d9a273', '#a8703f', '#6b4423'], hairs = ['#1a1a1a', '#3a2412', '#7a4a1e', '#c9a13a'];
    var cols = shirts.length * 4, c = mk(cols * FAN_W, FAN_ROWS * FAN_H), g = ctx(c);
    for (var si = 0; si < shirts.length; si++) for (var k = 0; k < 4; k++) for (var pz = 0; pz < FAN_ROWS; pz++) {
      var ox = (si * 4 + k) * FAN_W, oy = pz * FAN_H, sh = shirts[si], sk = skins[(k + si) % 4], hr = hairs[(k * 3 + si) % 4];
      var acc = si < 2 ? shirts[1 - si] : si < 4 ? shirts[5 - si] : '#f4f1ff', dk = shade(sh, 0.7);
      var r = function (cl, x, y, w, h) { g.fillStyle = cl; g.fillRect(ox + x, oy + y, w, h); };
      r('#17152a', 3, 12, 2, 4); r('#17152a', 5, 12, 2, 4);
      r(sh, 2, 6, 6, 6); r(dk, 2, 6, 1, 6); r(dk, 2, 11, 6, 1);
      if (k === 2 && si < 4) r(acc, 4, 8, 2, 2);                       // a letter on the chest
      r(sk, 3, 2, 4, 4); r(shade(sk, 0.75), 3, 5, 4, 1); r(hr, 3, 1, 4, 2); if (k === 1) r(sh, 3, 1, 4, 1);   // (a cap in the colours)
      var up = pz === 1 ? [1, 1] : pz === 2 ? [0, 1] : [0, 0];
      [1, 8].forEach(function (ax, i) {
        if (up[i]) { r(sh, ax, 5, 1, 2); r(sk, ax, 1, 1, 4); if (k === 3 && si < 4) { r(acc, ax - (i ? 0 : 1), 0, 2, 2); } }   // (some shake pom-poms)
        else { r(sh, ax, 6, 1, 2); r(sk, ax, 8, 1, 3); }
      });
    }
    var t = toTex(c); t.minFilter = T.NearestFilter;
    return { tex: t, cols: cols };
  }
  function buildFans(rm, grp, w, L, th, o) {
    var A = o.atlas, pitch = 0.6, rows = 15, fw = 0.66, fh = FAN_H / FAN_W * fw, list = [], r, i;
    for (r = 0; r < rows; r++) {
      var sl = 0.5 + r * (L - 1.2) / (rows - 1), n = Math.floor((w - 0.6) / pitch), x0 = -(n - 1) * pitch / 2 + (r % 2 ? pitch * 0.25 : -pitch * 0.25);
      for (i = 0; i < n; i++) if (Math.random() > 0.025) list.push([x0 + i * pitch + rnd(-0.07, 0.07), 1.3 + Math.sin(th) * sl - 0.12, -Math.cos(th) * sl, r]);
    }
    var N = list.length, pos = new Float32Array(N * 12), uv = new Float32Array(N * 8), cl = new Float32Array(N * 12), idx = new Uint16Array(N * 6);
    var F = { N: N, fh: fh, pos: pos, uv: uv, by: new Float32Array(N), ph: new Float32Array(N), fq: new Float32Array(N), en: new Float32Array(N), kind: new Uint8Array(N), pose: new Uint8Array(N), cols: A.cols };
    var pickShirt = function (kind) {
      var q = Math.random();
      if (kind === 0) return q < 0.78 ? 0 : 1;                                   // the student section: all in
      if (kind === 1) return q < 0.5 ? 0 : q < 0.7 ? 1 : 4 + irnd(3);
      if (kind === 2) return q < 0.58 ? 2 : q < 0.8 ? 3 : 4 + irnd(3);
      return q < 0.26 ? 0 : q < 0.44 ? 2 : q < 0.5 ? 1 : 4 + irnd(3);
    };
    for (i = 0; i < N; i++) {
      var f = list[i], kind = o.sect(f[0], f[3]), col = pickShirt(kind) * 4 + irnd(4), x = f[0], y = f[1], z = f[2], p = i * 12, u0 = col / A.cols, u1 = (col + 1) / A.cols;
      F.by[i] = y; F.ph[i] = Math.random() * Math.PI * 2; F.fq[i] = rnd(5.5, 9); F.kind[i] = kind; F.en[i] = (kind === 0 ? 1 : kind === 1 ? 0.62 : kind === 2 ? 0.34 : 0.42) * rnd(0.75, 1.1);
      pos[p] = x - fw / 2; pos[p + 1] = y; pos[p + 2] = z; pos[p + 3] = x + fw / 2; pos[p + 4] = y; pos[p + 5] = z;
      pos[p + 6] = x + fw / 2; pos[p + 7] = y + fh; pos[p + 8] = z; pos[p + 9] = x - fw / 2; pos[p + 10] = y + fh; pos[p + 11] = z;
      var q8 = i * 8; uv[q8] = u0; uv[q8 + 2] = u1; uv[q8 + 4] = u1; uv[q8 + 6] = u0;
      uv[q8 + 1] = uv[q8 + 3] = 1 - 1 / FAN_ROWS; uv[q8 + 5] = uv[q8 + 7] = 1;
      var k = (1 - f[3] / rows * 0.4) * rnd(0.86, 1.06);
      for (var c4 = 0; c4 < 4; c4++) { cl[p + c4 * 3] = k; cl[p + c4 * 3 + 1] = k; cl[p + c4 * 3 + 2] = k; }
      var v = i * 4, t6 = i * 6; idx[t6] = v; idx[t6 + 1] = v + 1; idx[t6 + 2] = v + 2; idx[t6 + 3] = v; idx[t6 + 4] = v + 2; idx[t6 + 5] = v + 3;
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setAttribute('color', new T.BufferAttribute(cl, 3));
    geo.setIndex(new T.BufferAttribute(idx, 1));
    var mat = basic({ map: A.tex, alphaTest: 0.5, vertexColors: true, side: T.DoubleSide }); mat.userData.base = 1.55;
    o.mats.crowd.push(mat);
    var mesh = new T.Mesh(geo, mat); mesh.frustumCulled = false; grp.add(mesh);
    F.geo = geo; rm.fanSets.push(F);
    // home-made signs held up in the student section; they ride the same bounce
    (o.signs || []).forEach(function (tx, si) {
      var rr = 2 + (si * 3) % 9, sl2 = 0.5 + rr * (L - 1.2) / (rows - 1), sx = -w / 2 + 2.2 + (si + 0.5) * (w - 4.4) / o.signs.length + rnd(-0.6, 0.6);
      var m = new T.Mesh(new T.PlaneGeometry(1.7, 0.85), basic({ map: tx, side: T.DoubleSide })); m.userData.base = 1.4;
      m.position.set(sx, 1.3 + Math.sin(th) * sl2 + fh + 0.35, -Math.cos(th) * sl2 + 0.06); grp.add(m);
      rm.fanSigns.push({ m: m, y: m.position.y, ph: si * 1.3 });
    });
  }
  function textCanvas(w, h, bg, fg, txt, o) {
    o = o || {};
    var c = mk(w, h), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (o.edge) { g.fillStyle = o.edge; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2); if (o.box) { g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h); } }
    var size = o.size || Math.floor(h * 0.62), lines = String(txt).split('\n');
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 ' + size + 'px "Arial Narrow", "Barlow Condensed", Arial, sans-serif';
    var n = o.repeat || 1;
    for (var k = 0; k < n; k++) lines.forEach(function (ln, li) { g.fillText(ln, (k + 0.5) * w / n, h / 2 + (li - (lines.length - 1) / 2) * size * 1.02 + 1, w / n - 6); });
    return c;
  }
  function fansTick(rm, dt) {
    var K = rm.crowdCtl; dt *= K.rate; K.t += dt; K.burst = Math.max(0, K.burst - dt * 0.28); K.hs += (K.hype - K.hs) * (1 - Math.exp(-dt * 2.2));
    var t = K.t, beat = t * Math.PI * 2 * 2.05, hs = K.hs, bu = K.burst, V0 = 1 - 1 / FAN_ROWS;
    rm.fanSets.forEach(function (F) {
      var pos = F.pos, uv = F.uv, dirty = false, by = F.by, ph = F.ph, fq = F.fq, en = F.en, kd = F.kind, ps = F.pose, fh = F.fh;
      for (var i = 0; i < F.N; i++) {
        var kind = kd[i], e = en[i] * hs + bu * (kind === 2 ? 0.12 : kind === 0 ? 1.1 : 0.85);
        var s = kind === 0 ? Math.sin(beat + ph[i] * 0.22) : Math.sin(t * fq[i] + ph[i]);
        var y = by[i] + (s > 0 ? s * s * 0.3 * Math.min(1.5, e) : 0), o = i * 12;
        pos[o + 1] = y; pos[o + 4] = y; pos[o + 7] = y + fh; pos[o + 10] = y + fh;
        var a = Math.sin(t * (0.9 + fq[i] * 0.11) + ph[i] * 1.7) * 0.5 + 0.5;
        var up = a < e * 0.5 + bu * 0.45 || (kind === 0 && hs > 0.45 && s > 0.35 && ph[i] > 1.6) ? (ph[i] > 4.4 && bu < 0.5 ? 2 : 1) : 0;
        if (up !== ps[i]) { ps[i] = up; var q = i * 8, v0 = V0 - up / FAN_ROWS, v1 = v0 + 1 / FAN_ROWS; uv[q + 1] = uv[q + 3] = v0; uv[q + 5] = uv[q + 7] = v1; dirty = true; }
      }
      F.geo.attributes.position.needsUpdate = true; if (dirty) F.geo.attributes.uv.needsUpdate = true;
    });
    rm.fanSigns.forEach(function (S) { var s = Math.sin(beat + S.ph * 0.22); S.m.position.y = S.y + (s > 0 ? s * s * 0.3 * Math.min(1.5, hs + bu) : 0); S.m.rotation.z = Math.sin(t * 2.3 + S.ph) * 0.07; });
    rm.fanFlags.forEach(function (Fg) {
      var pa = Fg.geo.attributes.position, n = pa.count;
      for (var i = 0; i < n; i++) { var u = Fg.u[i]; pa.setZ(i, Math.sin(u * 5.2 - t * 7 + Fg.ph) * 0.2 * u); }
      pa.needsUpdate = true; Fg.grp.rotation.z = Math.sin(t * 1.9 + Fg.ph) * 0.32 * (0.5 + 0.5 * Math.min(1.2, hs + bu));
    });
  }
  // ------------------------------------------------------------------ v19 the old school gym (Shine's La Liga flashback)
  // Scene.setScene('arena', { gym: {} }) builds the arena as usual (same court, hoops, players, ball, cameras: the match
  // engine does not know the difference) and then dresses it as a small, worn European school gymnasium: everything of
  // the arena that is not the floor, the rims, the ten players and the ball is switched off, and four walls, a ceiling,
  // high windows, wall bars, benches, wooden backboards and one broken side basket are put up in its place.
  var GYM = { X: 15.4, Z: 9.3, H: 7.6, broken: { x: 2.75, y: 3.05, z: -9.3 } };
  function srand(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function gymFloorCanvas() {
    var P = 20, W = 36, H = 22, c = mk(W * P, H * P), g = ctx(c), R = srand(1962), x, y, i;
    var tones = ['#a8834c', '#9f7a45', '#b08b54', '#96713f', '#a47f4a', '#ab8650', '#8f6b3b'];
    for (y = 0; y < c.height; y += 5) {           // old boards: short lengths, no two the same colour, dark gaps between
      x = -Math.floor(R() * 40);
      while (x < c.width) { var len = 30 + Math.floor(R() * 50); g.fillStyle = tones[Math.floor(R() * tones.length)]; g.fillRect(x, y, len, 5); g.fillStyle = '#7a5a30'; g.fillRect(x + len - 1, y, 1, 5); x += len; }
      g.fillStyle = 'rgba(70,48,22,0.55)'; g.fillRect(0, y + 4, c.width, 1);
    }
    var x0 = (W - 28.65) / 2 * P, z0 = (H - 15.24) / 2 * P, cw = 28.65 * P, ch = 15.24 * P, mx = x0 + cw / 2, mz = z0 + ch / 2, kl = 5.8 * P, kw = 4.9 * P;
    // the varnish is gone where forty years of feet went: pale patches under the baskets and through the middle
    var worn = function (cx, cy, rx, ry, a) { g.fillStyle = 'rgba(214,196,150,' + a + ')'; for (var k = 0; k < 26; k++) { var ax = cx + (R() - 0.5) * rx * 1.6, ay = cy + (R() - 0.5) * ry * 1.6; g.fillRect(Math.round(ax - rx * 0.3), Math.round(ay / 5) * 5, Math.round(rx * (0.3 + R() * 0.5)), 5); } };
    worn(x0 + kl * 0.6, mz, 90, 60, 0.16); worn(x0 + cw - kl * 0.6, mz, 90, 60, 0.16); worn(mx, mz, 150, 70, 0.1); worn(x0 + cw - 150, mz, 120, 110, 0.09);
    for (i = 0; i < 26; i++) { g.fillStyle = 'rgba(52,36,18,' + (0.1 + R() * 0.14) + ')'; g.fillRect(Math.floor(R() * c.width), Math.floor(R() * c.height / 5) * 5, 14 + Math.floor(R() * 40), 5); }   // stains
    // lines, on their own layer so they can wear away: basketball in white, handball in yellow, volleyball in blue
    var L = mk(c.width, c.height), lg = L.getContext('2d');
    lg.lineWidth = 2;
    lg.strokeStyle = '#3f6fa8'; lg.strokeRect(mx - 9 * P, mz - 4.5 * P, 18 * P, 9 * P);
    lg.beginPath(); lg.moveTo(mx - 3 * P, mz - 4.5 * P); lg.lineTo(mx - 3 * P, mz + 4.5 * P); lg.moveTo(mx + 3 * P, mz - 4.5 * P); lg.lineTo(mx + 3 * P, mz + 4.5 * P); lg.stroke();
    lg.strokeStyle = '#d6b23a';
    [1, -1].forEach(function (s) {
      var bx = s > 0 ? x0 - 12 : x0 + cw + 12;
      lg.beginPath(); lg.arc(bx, mz - 1.5 * P, 6 * P, s > 0 ? -Math.PI / 2 : Math.PI, s > 0 ? 0 : Math.PI * 1.5); lg.stroke();
      lg.beginPath(); lg.arc(bx, mz + 1.5 * P, 6 * P, s > 0 ? 0 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI); lg.stroke();
      lg.beginPath(); lg.moveTo(bx + s * 6 * P, mz - 1.5 * P); lg.lineTo(bx + s * 6 * P, mz + 1.5 * P); lg.stroke();
    });
    lg.strokeStyle = '#efe9d6';
    lg.strokeRect(x0 + 1, z0 + 1, cw - 2, ch - 2);
    lg.beginPath(); lg.moveTo(mx, z0); lg.lineTo(mx, z0 + ch); lg.stroke();
    lg.beginPath(); lg.arc(mx, mz, 1.8 * P, 0, Math.PI * 2); lg.stroke();
    [1, -1].forEach(function (s) {
      var bx = s > 0 ? x0 : x0 + cw, rx = bx + s * 1.6 * P, ft = bx + s * kl;
      lg.strokeRect(Math.min(bx, ft), mz - kw / 2, kl, kw);
      lg.beginPath(); lg.arc(ft, mz, 1.8 * P, 0, Math.PI * 2); lg.stroke();
      var r3 = 6.75 * P, cz = 6.2 * P, ang = Math.asin(cz / r3), cxx = rx + s * Math.cos(ang) * r3;
      lg.beginPath(); lg.moveTo(bx, mz - cz); lg.lineTo(cxx, mz - cz); lg.stroke();
      lg.beginPath(); lg.moveTo(bx, mz + cz); lg.lineTo(cxx, mz + cz); lg.stroke();
      lg.beginPath(); if (s > 0) lg.arc(rx, mz, r3, -ang, ang); else lg.arc(rx, mz, r3, Math.PI - ang, Math.PI + ang); lg.stroke();
    });
    hardAlpha(L);
    lg.globalCompositeOperation = 'destination-out';   // worn through: most where the play is
    for (i = 0; i < 900; i++) { var wx = Math.floor(R() * c.width), wy = Math.floor(R() * c.height / 5) * 5, hot = Math.abs(wy - mz) < 80 ? 1.6 : 1; lg.fillRect(wx, wy, Math.floor((3 + R() * 16) * hot), 5); }
    g.globalAlpha = 0.86; g.drawImage(L, 0, 0); g.globalAlpha = 1;
    return c;
  }
  function gymWallCanvas() {
    var w = 128, h = 122, c = mk(w, h), g = ctx(c), R = srand(77), i;
    g.fillStyle = '#c4b998'; g.fillRect(0, 0, w, h);
    for (i = 0; i < 90; i++) { g.fillStyle = ['#bcb08e', '#cdc3a3', '#b7ab89', '#c9be9c'][i % 4]; g.fillRect(Math.floor(R() * w), Math.floor(R() * 92), 4 + Math.floor(R() * 14), 2 + Math.floor(R() * 5)); }
    for (i = 0; i < 9; i++) { var dx = Math.floor(R() * w), dl = 10 + Math.floor(R() * 40); g.fillStyle = 'rgba(120,104,70,0.35)'; g.fillRect(dx, 4, 1 + (i % 2), dl); g.fillStyle = 'rgba(120,104,70,0.18)'; g.fillRect(dx - 1, 4, 4, Math.floor(dl * 0.6)); }   // damp running down from the roof
    g.fillStyle = '#8f8464'; var cx2 = 20, cy2 = 30; for (i = 0; i < 26; i++) { g.fillRect(cx2, cy2, 1, 1); cx2 += R() < 0.6 ? 1 : 0; cy2 += R() < 0.75 ? 1 : -1; }   // a crack
    cx2 = 96; cy2 = 12; for (i = 0; i < 34; i++) { g.fillRect(cx2, cy2, 1, 1); cx2 += R() < 0.35 ? -1 : 0; cy2 += 1; }
    g.fillStyle = '#9c9070'; g.fillRect(0, 0, w, 4); g.fillStyle = '#857a5c'; g.fillRect(0, 4, w, 1);
    // the painted dado: institutional green, chipped
    g.fillStyle = '#56705f'; g.fillRect(0, 96, w, 26);
    for (i = 0; i < 40; i++) { g.fillStyle = i % 3 ? '#4c6555' : '#5f7a68'; g.fillRect(Math.floor(R() * w), 97 + Math.floor(R() * 22), 3 + Math.floor(R() * 9), 1 + Math.floor(R() * 3)); }
    for (i = 0; i < 12; i++) { g.fillStyle = '#c4b998'; g.fillRect(Math.floor(R() * w), 98 + Math.floor(R() * 20), 1 + Math.floor(R() * 3), 1 + Math.floor(R() * 2)); }
    g.fillStyle = '#3c5145'; g.fillRect(0, 95, w, 2); g.fillStyle = '#2f2a22'; g.fillRect(0, 119, w, 3);
    for (i = 0; i < 10; i++) { g.fillStyle = 'rgba(30,26,20,0.5)'; g.fillRect(Math.floor(R() * w), 112 + Math.floor(R() * 6), 4 + Math.floor(R() * 8), 1); }   // scuffs from balls and shoes
    return c;
  }
  function gymWindowCanvas(k) {
    var w = 36, h = 52, c = mk(w, h), g = ctx(c), R = srand(31 + k * 7), x, y;
    g.fillStyle = '#3f3a2e'; g.fillRect(0, 0, w, h);
    for (y = 0; y < 4; y++) for (x = 0; x < 3; x++) {
      var px = 2 + x * 11, py = 2 + y * 12, r = R();
      g.fillStyle = r < 0.08 ? '#6b5a3c' : r < 0.3 ? '#d9d3b0' : r < 0.6 ? '#ece6c6' : '#f7f2d8'; g.fillRect(px, py, 10, 11);
      if (r >= 0.08) { g.fillStyle = 'rgba(150,140,100,0.35)'; g.fillRect(px, py + 8, 10, 3); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(px + 1, py + 1, 3, 2); }
      else { g.fillStyle = '#57482f'; g.fillRect(px, py + 3, 10, 1); g.fillRect(px, py + 7, 10, 1); }   // one pane boarded up
    }
    return c;
  }
  function gymBarsCanvas() {
    var w = 26, h = 46, c = mk(w, h), g = ctx(c), y;
    g.fillStyle = '#7d5f35'; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h); g.fillRect(12, 0, 2, h);
    for (y = 2; y < h - 2; y += 3) { g.fillStyle = '#a98650'; g.fillRect(1, y, w - 2, 1); g.fillStyle = '#6a4f2a'; g.fillRect(1, y + 1, w - 2, 1); }
    g.fillStyle = '#5e4625'; g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h);
    return c;
  }
  function gymBoardCanvas(broken) {
    var w = 36, h = 21, c = mk(w, h), g = ctx(c), R = srand(broken ? 9 : 5), i;
    g.fillStyle = '#d6cfb6'; g.fillRect(0, 0, w, h);
    for (i = 0; i < 30; i++) { g.fillStyle = i % 2 ? '#c8c0a4' : '#b9b092'; g.fillRect(Math.floor(R() * w), Math.floor(R() * h), 1 + Math.floor(R() * 4), 1); }
    g.fillStyle = '#8a7a52'; for (i = 6; i < w; i += 7) g.fillRect(i, 0, 1, h);   // boards
    g.fillStyle = '#2c2a26'; g.fillRect(0, 0, w, 1); g.fillRect(0, h - 1, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h);
    g.fillRect(12, 9, 12, 1); g.fillRect(12, 9, 1, 9); g.fillRect(23, 9, 1, 9);
    if (broken) {
      g.fillStyle = '#3a3226'; var x = 27, y = 0; for (i = 0; i < 24; i++) { g.fillRect(x, y, 1, 1); if (R() < 0.5) x--; y++; if (y >= h) break; }
      x = 8; y = 20; for (i = 0; i < 12; i++) { g.fillRect(x, y, 1, 1); x += R() < 0.6 ? 1 : 0; y--; }
      g.clearRect(0, 0, 7, 3); g.clearRect(0, 3, 4, 3); g.clearRect(0, 6, 2, 2); g.clearRect(31, 17, 5, 4); g.clearRect(33, 14, 3, 3);   // corners gone
      g.fillStyle = '#6e6046'; g.fillRect(7, 0, 1, 3); g.fillRect(4, 3, 1, 3); g.fillRect(30, 17, 1, 4);
    }
    return c;
  }
  function gymDress(rm, floor) {
    var G = GYM, X = G.X, Z = G.Z, H = G.H, i;
    rm.gym = G;
    // 1. switch the arena off
    var keep = [floor, rm.ball.mesh, rm.ball.refl, rm.ball.shadow, rm.marker, rm.ring, rm.hoops[1].g, rm.hoops[-1].g];
    rm.us.concat(rm.them).forEach(function (a) { keep.push(a.mesh, a.shadow); if (a.refl) keep.push(a.refl); if (a.badge) keep.push(a.badge); a.mat.emissive.set('#4b453d'); });
    rm.actors.forEach(function (a) { if (rm.us.indexOf(a) < 0 && rm.them.indexOf(a) < 0) a.hidden = true; });
    rm.scene.children.slice().forEach(function (o) { if (keep.indexOf(o) < 0) o.visible = false; });
    rm.scene.background.set(0x1b1814); if (rm.scene.fog) { rm.scene.fog.color.set(0x4f493c); rm.scene.fog.near = 24; rm.scene.fog.far = 80; }
    // 2. the floor: old boards, lines worn thin, hardly any shine left
    var ft = etex('gymfloor', gymFloorCanvas);
    floor.material.map = ft; floor.material.color.set(0xffffff); floor.material.shininess = 16; floor.material.specular.set(0x100c08); floor.material.opacity = 0.94; floor.material.needsUpdate = true;
    // 3. light: daylight through dirty glass from one side, not much of it
    rm.scene.add(new T.HemisphereLight(0xd8cfb8, 0x6a5a44, 0.86));
    var sun = new T.DirectionalLight(0xfff0cc, 0.42); sun.position.set(2, 9, -12); rm.scene.add(sun); rm.scene.add(sun.target);
    add(rm, new T.PointLight(0xffe2a8, 0.35, 22, 1), 6, 5.6, 2);
    // 4. walls and ceiling (single-sided, facing in: a camera outside looks straight through)
    var wt = function (r) { return etex('gymwall', gymWallCanvas, r, 1); };
    var wallL = lambert({ map: wt(3.85) }), wallS = lambert({ map: wt(2.33) });
    plane(rm, X * 2, H, wallL, 0, H / 2, -Z); plane(rm, X * 2, H, wallL, 0, H / 2, Z, 0, Math.PI);
    plane(rm, Z * 2, H, wallS, X, H / 2, 0, 0, -Math.PI / 2); plane(rm, Z * 2, H, wallS, -X, H / 2, 0, 0, Math.PI / 2);
    var ceilT = etex('gymceil', function () {
      var c = mk(64, 64), g = ctx(c), R = srand(5), k;
      g.fillStyle = '#5a5142'; g.fillRect(0, 0, 64, 64);
      for (k = 0; k < 64; k += 8) { g.fillStyle = '#4a4236'; g.fillRect(0, k, 64, 1); }
      for (k = 0; k < 30; k++) { g.fillStyle = k % 2 ? '#51493b' : '#625847'; g.fillRect(Math.floor(R() * 64), Math.floor(R() * 8) * 8 + 1, 6 + Math.floor(R() * 14), 7); }
      for (k = 0; k < 5; k++) { var sx = Math.floor(R() * 50), sy = Math.floor(R() * 50); g.fillStyle = 'rgba(40,34,26,0.5)'; g.fillRect(sx, sy, 9, 6); g.fillRect(sx + 2, sy - 2, 6, 10); g.fillStyle = 'rgba(120,108,80,0.35)'; g.fillRect(sx + 3, sy + 1, 4, 3); }   // where the roof leaks
      return c;
    }, 7, 4);
    plane(rm, X * 2, Z * 2, lambert({ map: ceilT, color: 0xe8e0d0 }), 0, H, 0, Math.PI / 2);
    var steel = lambert({ color: 0x35403a }), steelD = lambert({ color: 0x29322d });
    [-10.3, -5.15, 0, 5.15, 10.3].forEach(function (x) {
      box(rm, 0.2, 0.2, Z * 2, steel, x, H - 0.75, 0); box(rm, 0.16, 0.16, Z * 2, steelD, x, H - 0.1, 0);
      for (var k = -4; k <= 4; k++) { var st = box(rm, 0.08, 0.92, 0.08, steelD, x, H - 0.42, k * 2.05 + 1.02); st.rotation.x = (k % 2 ? 1 : -1) * 0.95; }
    });
    [-6, 0, 6].forEach(function (z) { box(rm, X * 2, 0.12, 0.12, steelD, 0, H - 0.2, z); });
    // hanging lamps: tin shades, two of the bulbs long dead, one that cannot make up its mind
    var shade = lambert({ color: 0x2c3630, side: T.DoubleSide }), lamps = [];
    [[-7.7, -3.4, 1], [-2.55, -3.4, 0], [2.55, -3.4, 1], [7.7, -3.4, 2], [-7.7, 3.4, 0], [-2.55, 3.4, 1], [2.55, 3.4, 1], [7.7, 3.4, 1]].forEach(function (l) {
      box(rm, 0.04, 1.0, 0.04, steelD, l[0], H - 0.5, l[1]);
      var sh = add(rm, new T.Mesh(new T.CylinderGeometry(0.1, 0.42, 0.3, 8, 1, true), shade), l[0], H - 1.1, l[1]); void sh;
      if (l[2]) { var gl = glow(rm, '#ffe6ad', 1.5, l[0], H - 1.3, l[1], 0.5); lamps.push({ g: gl, flick: l[2] === 2 }); box(rm, 0.16, 0.1, 0.16, basic({ color: 0xfff1c4, fog: false }), l[0], H - 1.22, l[1]); }
      else box(rm, 0.16, 0.1, 0.16, lambert({ color: 0x4a473c }), l[0], H - 1.22, l[1]);
    });
    rm.tickers.push(function () { lamps.forEach(function (l) { if (l.flick) { var n = Math.sin(now * 31) + Math.sin(now * 7.3) + Math.sin(now * 2.1); l.g.material.opacity = n > 1.2 ? 0.1 : 0.42; } }); });
    // 5. tall windows down the far wall, the light they throw, the dust in it
    var winX = [-11, -5.5, 0, 5.5, 11];
    winX.forEach(function (x, k) {
      var wtex = etex('gymwin' + k, function () { return gymWindowCanvas(k); });
      plane(rm, 2.2, 3.2, basic({ map: wtex, fog: false }), x, 4.85, -Z + 0.03);
      box(rm, 2.5, 0.12, 0.22, lambert({ color: 0x9a8f72 }), x, 3.2, -Z + 0.1);
      glow(rm, '#fff4cf', 5.2, x, 4.9, -Z + 0.3, 0.2);
      var L = 7.6, th = 0.87;
      var sh = plane(rm, 2.0, L, basic({ map: fadeTex(), color: 0xfff0c2, transparent: true, opacity: 0.085, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }), x + 0.5, 4.85 - Math.cos(th) * L / 2, -Z + 0.15 + Math.sin(th) * L / 2);
      sh.rotation.x = -th; sh.rotation.z = -0.07;
      var fp = plane(rm, 2.0, 3.4, basic({ color: 0xffe9b0, transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false, fog: false }), x + 0.9, 0.022, -3.4, -Math.PI / 2); fp.renderOrder = 1;
      box(rm, 1.9, 0.75, 0.16, lambert({ color: 0xa39a84 }), x, 0.55, -Z + 0.12);   // a radiator under each
      for (var r = -4; r <= 4; r++) box(rm, 0.05, 0.75, 0.18, lambert({ color: 0x7d7562 }), x + r * 0.21, 0.55, -Z + 0.125);
    });
    dust(rm, 46, 0, 0.6, -4.5, 13, 5, 3.5, '#fff0c8', 1);
    // 6. wall bars, benches, the corner where the apparatus is left
    var bars = etex('gymbars', gymBarsCanvas), barM = lambert({ map: bars, transparent: true, alphaTest: 0.5, side: T.DoubleSide });
    [-8.25, -2.75, 8.25].forEach(function (x) { plane(rm, 1.6, 2.85, barM, x, 1.45, -Z + 0.09); });
    [-9.5, -7.8, -6.1, 3.2, 4.9, 6.6].forEach(function (x) { plane(rm, 1.6, 2.85, barM, x, 1.45, Z - 0.09, 0, Math.PI); });
    [-6.2, -4.5, 4.5, 6.2].forEach(function (z) { plane(rm, 1.6, 2.85, barM, X - 0.09, 1.45, z, 0, -Math.PI / 2); });
    var wood = lambert({ color: 0x9a7642 }), woodD = lambert({ color: 0x6e5330 });
    [[-5.4, -Z + 0.75], [6.2, -Z + 0.75], [-1.5, Z - 0.6]].forEach(function (b) {
      box(rm, 3.6, 0.07, 0.3, wood, b[0], 0.36, b[1]); box(rm, 3.2, 0.08, 0.1, woodD, b[0], 0.14, b[1]);
      box(rm, 0.08, 0.34, 0.28, woodD, b[0] - 1.6, 0.17, b[1]); box(rm, 0.08, 0.34, 0.28, woodD, b[0] + 1.6, 0.17, b[1]);
    });
    var matA = lambert({ color: 0x3f6f86 }), matB = lambert({ color: 0x8a4038 }), matC = lambert({ color: 0x35607a });
    box(rm, 2.0, 0.16, 1.2, matA, 13.6, 0.08, 8.0); box(rm, 2.0, 0.16, 1.2, matB, 13.55, 0.24, 8.05); box(rm, 2.0, 0.16, 1.2, matC, 13.65, 0.40, 7.95); box(rm, 2.0, 0.16, 1.2, matA, 13.6, 0.56, 8.02);
    var lean = box(rm, 2.0, 0.14, 1.2, matB, 11.9, 0.62, 8.95); lean.rotation.x = -1.32;
    var horse = lambert({ color: 0x70482c });   // a vaulting horse nobody has vaulted since
    box(rm, 1.5, 0.36, 0.42, horse, -13.3, 1.12, 7.7); box(rm, 1.3, 0.1, 0.36, lambert({ color: 0x5a3a22 }), -13.3, 0.9, 7.7);
    [[-0.55, -0.14], [0.55, -0.14], [-0.55, 0.14], [0.55, 0.14]].forEach(function (l) { box(rm, 0.07, 0.9, 0.07, steelD, -13.3 + l[0], 0.45, 7.7 + l[1]); });
    [9.4, 10.3].forEach(function (x, k) {   // climbing ropes
      box(rm, 0.05, H - 1.1 - k * 0.2, 0.05, lambert({ color: 0xb39a68 }), x, (H + 1.1 + k * 0.2) / 2, 7.6); box(rm, 0.11, 0.14, 0.11, lambert({ color: 0x8d774c }), x, 1.1 + k * 0.2, 7.6);
    });
    // a clock that stopped, a door, a noticeboard
    var clk = etex('gymclock', function () {
      var c = mk(16, 16), g = ctx(c); g.fillStyle = '#2d2a24'; g.beginPath(); g.arc(8, 8, 8, 0, 7); g.fill(); g.fillStyle = '#e9e3cc'; g.beginPath(); g.arc(8, 8, 6.4, 0, 7); g.fill();
      g.fillStyle = '#2d2a24'; g.fillRect(7, 3, 2, 1); g.fillRect(7, 12, 2, 1); g.fillRect(3, 7, 1, 2); g.fillRect(12, 7, 1, 2); g.fillRect(8, 4, 1, 5); g.fillRect(8, 8, 3, 1); return c;
    });
    plane(rm, 0.8, 0.8, basic({ map: clk, transparent: true, alphaTest: 0.5, color: 0xd8d0bc }), X - 0.05, 5.6, 3.4, 0, -Math.PI / 2);
    var door = etex('gymdoor', function () {
      var c = mk(22, 34), g = ctx(c); g.fillStyle = '#3a3329'; g.fillRect(0, 0, 22, 34); g.fillStyle = '#6f5a3a'; g.fillRect(1, 1, 10, 33); g.fillRect(12, 1, 9, 33);
      g.fillStyle = '#5c4a2f'; g.fillRect(2, 3, 8, 12); g.fillRect(13, 3, 7, 12); g.fillRect(2, 18, 8, 14); g.fillRect(13, 18, 7, 14); g.fillStyle = '#c9c2a0'; g.fillRect(9, 17, 1, 2); g.fillRect(13, 17, 1, 2);
      g.fillStyle = '#9fb0a0'; g.fillRect(3, 4, 6, 6); g.fillRect(14, 4, 5, 6); return c;
    });
    plane(rm, 1.7, 2.6, lambert({ map: door }), X - 0.04, 1.3, -6.9, 0, -Math.PI / 2);
    plane(rm, 1.7, 2.6, lambert({ map: door }), -X + 0.04, 1.3, 6.4, 0, Math.PI / 2);
    // 7. the baskets: the same rims, hung on wooden boards off the end walls
    var bt = etex('gymboard', function () { return gymBoardCanvas(false); });
    [1, -1].forEach(function (s) {
      var h = rm.hoops[s], grp = h.g;
      grp.children.forEach(function (o) { if (o !== h.rimG) o.visible = false; });
      var bd = new T.Mesh(new T.PlaneGeometry(1.8, 1.05), lambert({ map: bt, side: T.DoubleSide })); bd.rotation.y = -s * Math.PI / 2; bd.position.set(s * 0.38, 3.45, 0); grp.add(bd);
      var back = new T.Mesh(new T.BoxGeometry(0.06, 1.05, 1.8), woodD); back.position.set(s * 0.42, 3.45, 0); grp.add(back);
      var len = X - HX - 0.42;
      [-0.6, 0.6].forEach(function (z) {
        var a1 = new T.Mesh(new T.BoxGeometry(len, 0.07, 0.07), steelD); a1.position.set(s * (0.42 + len / 2), 3.85, z); grp.add(a1);
        var a2 = new T.Mesh(new T.BoxGeometry(len * 1.12, 0.06, 0.06), steelD); a2.position.set(s * (0.42 + len / 2), 3.5, z); a2.rotation.z = s * 0.42; grp.add(a2);
      });
      var pad = new T.Mesh(new T.BoxGeometry(0.1, 1.9, 2.6), lambert({ color: s > 0 ? 0x7a3d34 : 0x3d5f76 })); pad.position.set(s * (X - HX - 0.06), 1.0, 0); grp.add(pad);   // a crash mat strapped to the wall
      h.rimG.children[0].material.color.set(0xc9502f);
    });
    // 8. the broken one: a practice basket on the far wall that came off its bracket years ago and was never fixed
    var B = G.broken, bg = new T.Group(); bg.position.set(B.x, 0, -Z); rm.scene.add(bg);
    var bbt = etex('gymboardB', function () { return gymBoardCanvas(true); });
    var bb = new T.Mesh(new T.PlaneGeometry(1.8, 1.05), lambert({ map: bbt, side: T.DoubleSide, transparent: true, alphaTest: 0.5 }));
    bb.position.set(0.05, 3.42, 0.62); bb.rotation.set(0.16, 0, -0.13); bg.add(bb);
    [-0.5, 0.5].forEach(function (x, k) { var a = new T.Mesh(new T.BoxGeometry(0.07, 0.07, 0.66), steelD); a.position.set(x, 3.8 - k * 0.1, 0.3); a.rotation.x = k ? 0.2 : 0; bg.add(a); });
    var brace = new T.Mesh(new T.BoxGeometry(0.06, 0.06, 0.9), steelD); brace.position.set(0.62, 3.2, 0.38); brace.rotation.set(0.9, 0.3, 0); bg.add(brace);   // one stay hangs loose
    var brim = new T.Group(); brim.position.set(-0.02, 3.0, 0.66); brim.rotation.set(0.95, 0, -0.5); bg.add(brim);   // the rim, bent down and round, held by one bolt
    var bring = new T.Mesh(new T.TorusGeometry(0.26, 0.035, 4, 14), basic({ color: 0xa8482c })); bring.rotation.x = Math.PI / 2; bring.position.z = 0.27; brim.add(bring);
    var nt = stex('net', {}, 4, 1) || etex('netfb', netFallback, 4, 1), ng = new T.CylinderGeometry(0.26, 0.2, 0.42, 10, 1, true, 0, Math.PI * 1.1); ng.translate(0, -0.21, 0);
    var bnet = new T.Mesh(ng, basic({ map: nt, transparent: true, alphaTest: 0.4, side: T.DoubleSide, color: 0xcfc8b4 })); bnet.position.z = 0.27; brim.add(bnet);   // what is left of the net
    var strand = new T.Mesh(new T.BoxGeometry(0.025, 0.7, 0.025), basic({ color: 0xcfc8b4 })); strand.position.set(0.1, 2.5, 0.95); strand.rotation.z = 0.08; bg.add(strand);
    // somebody's ball, up in the roof since before you were born
    var bc2 = sp('ball', []), lost = bc2 ? add(rm, new T.Mesh(new T.PlaneGeometry(BALL_S * 0.95, BALL_S * 0.95), basic({ map: etex('ballTex', function () { return bc2; }), alphaTest: 0.5, side: T.DoubleSide, color: 0x9a8f7c })), 0.14, H - 0.52, -6.05) : null;
    if (lost) rm.bbs.push(lost);
  }

  // ------------------------------------------------------------------ v20 the car (Shine's Chosen One flashback)
  // Scene.setScene('arena', { car: { kid: look, mom: look } }) also builds, deep under the arena floor and shut in its own
  // black box, a street at night with a long black car on it: you in the back seat with the paper, your mother beside
  // you, and photographers on every side. It is all unlit (the colours are set here, by hand, every frame), so a flash
  // can be a flash: the paint takes it, the cabin takes a little, and the people inside are shapes until one goes off.
  // Scene.car() hands the flashback its controls: the two figures, the paper, the burst, the light and the flashes.
  // Everything is in the car's own metres (x toward the bonnet, z toward the kerb side, y up); add ctl.O for the world.
  var CAR_O = [0, -40, 0];
  function carPaperCanvas(skin, hair) {
    var c = mk(12, 15), g = ctx(c);
    g.fillStyle = '#14122b'; g.fillRect(0, 0, 12, 15); g.fillStyle = '#e9e6dc'; g.fillRect(1, 1, 10, 13);
    g.fillStyle = '#c4302b'; g.fillRect(1, 1, 10, 3); g.fillStyle = '#f6f4ee'; g.fillRect(3, 2, 6, 1);
    g.fillStyle = '#1c2540'; g.fillRect(2, 5, 5, 6); g.fillStyle = skin; g.fillRect(3, 7, 3, 3); g.fillStyle = hair; g.fillRect(3, 6, 3, 1);
    g.fillStyle = '#3a3846'; g.fillRect(8, 5, 2, 1); g.fillRect(8, 7, 2, 1); g.fillRect(8, 9, 2, 1); g.fillRect(2, 12, 8, 1);
    return c;
  }
  function carBurstCanvas() {
    var rows = ['......K....K......', '.....KYK..KYK.....', '.K...KYYKKYYK...K.', 'KYKK.KYYYYYYK.KKYK', '.KYYKKYWWWWYKKYYK.', '..KYYYWWWWWWYYYK..', '...KYWWWWWWWWYK...', '.KKYYWWWWWWWWYYKK.', 'KYYYWWWWWWWWWWYYYK',
      '.KKYYWWWWWWWWYYKK.', '...KYWWWWWWWWYK...', '..KYYYWWWWWWYYYK..', '.KYYKKYWWWWYKKYYK.', 'KYKK.KYYYYYYK.KKYK', '.K...KYYKKYYK...K.', '.....KYK..KYK.....', '......K....K......'];
    var c = mk(18, 17), g = ctx(c);
    rows.forEach(function (r, y) { for (var x = 0; x < r.length; x++) { var ch = r[x]; if (ch === '.') continue; g.fillStyle = ch === 'K' ? '#14122b' : ch === 'W' ? '#fffbe6' : '#ffd23f'; g.fillRect(x, y, 1, 1); } });
    return c;
  }
  function carCityCanvas(seed) {
    var c = mk(128, 64), g = ctx(c), r = srand(seed), x, y, i;
    g.fillStyle = '#05060d'; g.fillRect(0, 0, 128, 64);
    for (i = 0; i < 9; i++) {           // the blocks across the street, and what is still lit in them
      var bx = Math.floor(r() * 120), bw = 10 + Math.floor(r() * 18), bh = 18 + Math.floor(r() * 40);
      g.fillStyle = i % 2 ? '#090b16' : '#0b0e1c'; g.fillRect(bx, 64 - bh, bw, bh);
      for (y = 64 - bh + 3; y < 60; y += 4) for (x = bx + 2; x < bx + bw - 2; x += 3) if (r() < 0.3) { g.fillStyle = r() < 0.7 ? '#e9b860' : '#9fc0ff'; g.globalAlpha = 0.35 + r() * 0.5; g.fillRect(x, y, 1, 2); g.globalAlpha = 1; }
    }
    for (y = 40; y < 64; y++) { g.fillStyle = '#3a56a8'; g.globalAlpha = Math.min(1, (y - 40) / 18); g.fillRect(0, y, 128, 1); } g.globalAlpha = 1;
    for (i = 0; i < 7; i++) { g.fillStyle = ['#ffb469', '#ff5a9e', '#8fb4ff', '#ffe08a'][i % 4]; g.globalAlpha = 0.5; var lx = Math.floor(r() * 124), ly = 46 + Math.floor(r() * 12); g.fillRect(lx, ly, 3, 3); g.globalAlpha = 0.25; g.fillRect(lx - 1, ly - 1, 5, 5); g.globalAlpha = 1; }
    return c;
  }
  function carGlassCanvas() {
    var c = mk(32, 32), g = ctx(c), x, y;
    for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) { var d = (x + y * 1.4) % 32; if (d < 5 || (d > 10 && d < 12)) { g.fillStyle = 'rgba(214,226,255,' + (d < 5 ? ((x + y) & 1 ? 0.75 : 0.5) : 0.4) + ')'; g.fillRect(x, y, 1, 1); } }
    return c;
  }
  function carSil(src) {              // the same drawing, all one colour: the light caught round the edge of somebody
    var c = mk(src.width, src.height), g = ctx(c); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); return c;
  }
  function carFig(rm, grp, look, kit, seed) {
    var F = { tex: {}, x: 0, y: 0, z: 0, dx: 0, dy: 0, flip: 1, pose: 'idle', frame: 0, level: 1, rimK: 0, dark: new T.Color(0x0c0f1a), vis: true, look: look };
    var draw = function (p, f) { return look ? sp('player', [look, kit, p, f]) : sp('npc', [seed, kit, p, f]); };
    var texOf = function (p, f) {
      var k = p + ':' + f, t = F.tex[k];
      if (!t) { var c = draw(p, f) || draw('idle', 0) || fbPerson(kit, look, p, f); t = F.tex[k] = { a: toTex(c), b: toTex(carSil(c)), w: c.width, h: c.height }; }
      return t;
    };
    F.mat = new T.MeshBasicMaterial({ alphaTest: 0.5, side: T.DoubleSide, fog: false });
    F.rimMat = new T.MeshBasicMaterial({ alphaTest: 0.5, side: T.DoubleSide, fog: false, color: 0xdfe8ff });
    F.mesh = new T.Mesh(bbGeo(), F.mat); F.rim = new T.Mesh(bbGeo(), F.rimMat); grp.add(F.rim); grp.add(F.mesh); rm.bbs.push(F.mesh); rm.bbs.push(F.rim);
    F.hip = (21 + Math.round((hpx(look || { heightIn: 74 }) - 54) * 0.6)) * PXW;   // how far his hips are above his feet
    F.set = function (p, f, flip) { F.pose = p; F.frame = f | 0; if (flip != null) F.flip = flip < 0 ? -1 : 1; };
    F.upd = function () {
      var t = texOf(F.pose, F.frame);
      if (F.mat.map !== t.a) { F.mat.map = t.a; F.mat.needsUpdate = true; F.rimMat.map = t.b; F.rimMat.needsUpdate = true; }
      var sw = t.w * PXW * F.flip, sh = t.h * PXW, x = F.x + F.dx, y = F.y + F.dy, cd = rm.camDir, cr = rm.camRight;
      F.mesh.position.set(x, y, F.z); F.mesh.scale.set(sw, sh, 1); F.mesh.visible = F.vis;
      F.mat.color.copy(F.dark).lerp(WHITE_C, clamp(F.level, 0, 1));
      // the rim: the same shape in white, a pixel up and across, just behind him
      var on = F.vis && F.rimK > 0.04, sd = F.rimSide || 1;
      F.rim.visible = on;
      if (on) { F.rim.position.set(x - cd.x * 0.04 + cr.x * PXW * sd, y + PXW, F.z - cd.z * 0.04 + cr.z * PXW * sd); F.rim.scale.set(sw, sh, 1); F.rimMat.color.setRGB(0.87 * F.rimK, 0.91 * F.rimK, F.rimK); }
    };
    F.dispose = function () { for (var k in F.tex) { F.tex[k].a.dispose(); F.tex[k].b.dispose(); } F.tex = {}; };
    return F;
  }
  var WHITE_C = null;
  function carDress(rm) {
    WHITE_C = WHITE_C || new T.Color(0xffffff);
    var CO = opts.car || {}, G0 = new T.Group(), lit = [], figs = [], srcs = { near: [], far: [], rear: [] }, r = srand(77), i;
    G0.position.set(CAR_O[0], CAR_O[1], CAR_O[2]); rm.scene.add(G0);
    var C = rm.car = { O: CAR_O, mode: 'ext', amb: 0.06, rate: { near: 1.3, far: 1.1, rear: 0.9 }, lvl: { near: 0, far: 0, rear: 0 }, onPop: null, t: 0 };
    // mats: grp 'paint' takes the flash on the kerb side; 'in' is the cabin (dark until told otherwise); 'fix' never changes
    var M_ = function (color, grp, hot) { var m = new T.MeshBasicMaterial({ color: color, fog: false }); if (grp !== 'fix') lit.push({ m: m, base: new T.Color(color), hot: new T.Color(hot == null ? 0xffffff : hot), grp: grp }); return m; };
    var span = function (x0, x1, y0, y1, z0, z1, mat, tag) { var m = new T.Mesh(new T.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); G0.add(m); if (tag) (C[tag] = C[tag] || []).push(m); return m; };
    var flat = function (w, h, mat, x, y, z, rx, ry) { var m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; G0.add(m); return m; };
    // the box it all sits in, the road, the city
    var shell = new T.Mesh(new T.BoxGeometry(70, 36, 70), new T.MeshBasicMaterial({ color: 0x020308, side: T.BackSide, fog: false })); shell.position.set(0, 12, 0); G0.add(shell);
    flat(70, 70, M_(0x06070c, 'fix'), 0, 0, 0, -Math.PI / 2);
    var city = function (seed) { return new T.MeshBasicMaterial({ map: toTex(carCityCanvas(seed)), fog: false }); };
    flat(60, 30, city(5), 0, 14.5, -12, 0, 0); flat(60, 30, city(9), 0, 14.5, 12, 0, Math.PI); flat(60, 30, city(12), -12, 14.5, 0, 0, Math.PI / 2);
    // ---- the car: paint
    var ZW = 1.0, yF = 0.25, yS = 0.62, yB = 0.95, yW = 1.75, yR = 1.87, xR = -1.75, xD = 1.1;
    var paint = M_(0x0e1019, 'paint', 0x39415c), paint2 = M_(0x161a28, 'paint', 0x55608a), chrome = M_(0x3d4560, 'paint', 0xdfe8ff), dark = M_(0x040508, 'fix'), tyre = M_(0x050507, 'fix'), hub = M_(0x1c2030, 'paint', 0x9aa6c8);
    [1, -1].forEach(function (sd) {
      var z0 = sd * (ZW - 0.06), z1 = sd * ZW, tag = sd > 0 ? 'kerb' : null, zo = sd * (ZW + 0.012), zi = sd * (ZW + 0.03);
      span(-2.9, 2.9, yF, yB, z0, z1, paint, tag);                                   // the doors and wings
      span(xR, xR + 0.33, yB, yW, z0, z1, paint, tag); span(-0.04, 0.08, yB, yW, z0, z1, paint, tag); span(1.02, xD + 0.06, yB, yW, z0, z1, paint, tag);   // the pillars
      span(0.08, 1.02, yB, yW, sd * (ZW - 0.04), sd * (ZW - 0.02), dark, tag);       // the front window: black glass
      span(xR, xD + 0.06, yW, yR, z0, z1, paint, tag);
      span(-2.9, 2.9, yB - 0.035, yB, z1, zi, chrome, tag); span(xR + 0.33, 1.02, yW, yW + 0.03, z1, zi, chrome, tag);   // the bright strips
      span(-2.9, 2.9, 0.74, 0.77, z1, zo, paint2, tag); span(-2.9, 2.9, yF, yF + 0.07, z1, zi, paint2, tag);                // the crease, the sill
      [-1.43, 0.02, 1.07].forEach(function (x) { span(x - 0.012, x + 0.012, yF + 0.07, yB - 0.04, z1, zo, dark, tag); });   // the shut lines
      span(-1.34, -1.1, 0.82, 0.87, z1, zi, chrome, tag); span(0.12, 0.36, 0.82, 0.87, z1, zi, chrome, tag);                 // the handles
      [-1.95, 1.95].forEach(function (x) {
        var w = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.26, 14), tyre); w.rotation.x = Math.PI / 2; w.position.set(x, 0.42, sd * (ZW - 0.12)); G0.add(w);
        var h = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.28, 8), hub); h.rotation.x = Math.PI / 2; h.position.set(x, 0.42, sd * (ZW - 0.115)); G0.add(h);
        var arch = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.05, 14), dark); arch.rotation.x = Math.PI / 2; arch.position.set(x, 0.42, sd * (ZW + 0.005)); G0.add(arch);
      });
    });
    span(xR, xD, yR - 0.04, yR, -ZW, ZW, paint, 'roof');
    span(-2.9, xR, yF, 1.0, -ZW + 0.06, ZW - 0.06, paint, 'tail'); span(xD, 2.9, yF, 1.0, -ZW + 0.06, ZW - 0.06, paint, 'front');
    span(xD, xD + 0.06, 1.0, yW, -ZW + 0.06, ZW - 0.06, dark, 'front');                 // the windscreen, from outside: black
    span(xR - 0.02, xR, yW - 0.12, yW, -ZW + 0.06, ZW - 0.06, paint, 'tail');
    // ---- the cabin
    var leather = M_(0x3a2e42, 'in'), leather2 = M_(0x2b2232, 'in'), seam = M_(0x1b1520, 'in'), liner = M_(0x3a3c50, 'in'), trim = M_(0x2a2632, 'in'), trim2 = M_(0x3b3646, 'in'), carpet = M_(0x14131a, 'in'), wood = M_(0x5a3a22, 'in'), metal = M_(0x6c7288, 'in');
    span(xR, xD, yF, yF + 0.04, -ZW + 0.06, ZW - 0.06, carpet);
    span(xR, xD, yR - 0.1, yR - 0.04, -ZW + 0.06, ZW - 0.06, liner);                                    // the roof lining
    span(-1.42, -0.72, yF + 0.04, yS, -ZW + 0.06, ZW - 0.06, leather);                                  // the bench
    span(-1.44, -0.7, yS - 0.05, yS, -0.02, 0.02, seam); span(-0.74, -0.7, yF + 0.04, yS, -ZW + 0.06, ZW - 0.06, leather2);
    span(-1.66, -1.42, yS - 0.1, 1.34, -ZW + 0.06, ZW - 0.06, leather2);                                // its back
    [-0.72, -0.22, 0.22, 0.72].forEach(function (z) { span(-1.425, -1.41, yS, 1.32, z - 0.012, z + 0.012, seam); });
    [0.44, -0.44].forEach(function (z) { span(-1.62, -1.46, 1.33, 1.56, z - 0.19, z + 0.19, leather); span(-1.47, -1.455, 1.36, 1.53, z - 0.15, z + 0.15, leather2); });   // the headrests
    span(xR, -1.6, 1.0, 1.06, -ZW + 0.06, ZW - 0.06, trim);                                              // the shelf under the back window
    [1, -1].forEach(function (sd) {                                                                      // inside of the doors
      var zi = sd * (ZW - 0.06), zj = sd * (ZW - 0.1);
      span(xR, xD, yF, yB, zi, zj, trim); span(-1.4, -0.1, 0.66, 0.74, zj, sd * (ZW - 0.2), trim2); span(-1.4, 0.9, yB - 0.03, yB, zi, sd * (ZW - 0.13), wood);
      span(xR, xR + 0.33, yB, yW, zi, zj, trim); span(-0.04, 0.08, yB, yW, zi, zj, trim); span(xR, xD, yW, yR - 0.1, zi, zj, liner);
    });
    [0.47, -0.47].forEach(function (z) {                                                                 // the front seats, backs to us
      span(0.34, 0.52, yF + 0.04, 1.3, z - 0.27, z + 0.27, leather2, 'fseat'); span(0.36, 0.5, 1.32, 1.56, z - 0.17, z + 0.17, leather2, 'fseat');
      span(0.325, 0.34, 0.7, 1.2, z - 0.2, z + 0.2, seam, 'fseat'); span(0.41, 0.45, 1.28, 1.34, z - 0.03, z + 0.03, metal, 'fseat');
    });
    span(-0.3, 0.9, yF + 0.04, 0.6, -0.17, 0.17, trim, 'fseat'); span(-0.26, 0.3, 0.6, 0.63, -0.14, 0.14, wood, 'fseat');   // the console between them
    var cup = new T.Mesh(new T.CylinderGeometry(0.045, 0.04, 0.16, 8), M_(0x8a2f2a, 'in')); cup.position.set(-0.12, 0.71, 0.06); G0.add(cup);
    var cup2 = new T.Mesh(new T.CylinderGeometry(0.047, 0.047, 0.03, 8), M_(0x20242f, 'in')); cup2.position.set(-0.12, 0.8, 0.06); G0.add(cup2);
    span(0.9, xD, yF, yW, -ZW + 0.06, ZW - 0.06, dark, 'front');
    // the roof lining: two ribs across it and the lamp between them
    var lamp = M_(0xc9bb98, 'in'), rib = M_(0x191a22, 'in');
    span(-0.62, -0.58, yR - 0.108, yR - 0.1, -ZW + 0.1, ZW - 0.1, rib); span(0.2, 0.24, yR - 0.108, yR - 0.1, -ZW + 0.1, ZW - 0.1, rib);
    span(-0.36, -0.06, yR - 0.125, yR - 0.1, -0.16, 0.16, trim2); span(-0.33, -0.09, yR - 0.132, yR - 0.124, -0.12, 0.12, lamp);
    [1, -1].forEach(function (sd) { span(-0.95, -0.6, yR - 0.2, yR - 0.16, sd * (ZW - 0.2), sd * (ZW - 0.16), trim2); });   // the grab handles
    // ---- glass: the two back doors and the back window
    var gtex = toTex(carGlassCanvas(), 1, 1), glassMs = [];
    var glass = function (w, h, x, y, z, ry, k) {
      var tint = new T.MeshBasicMaterial({ color: 0x0c1428, transparent: true, opacity: 0.3, depthWrite: false, fog: false, side: T.DoubleSide });
      flat(w, h, tint, x, y, z, 0, ry).renderOrder = 5;
      var sh = new T.MeshBasicMaterial({ map: gtex, transparent: true, opacity: 0.1, depthWrite: false, fog: false, blending: T.AdditiveBlending, side: T.DoubleSide });
      var m = flat(w, h, sh, x, y, z + (ry ? 0 : (z > 0 ? 0.004 : -0.004)), 0, ry); m.renderOrder = 6; glassMs.push({ m: sh, k: k, tint: tint });
    };
    glass(1.38, yW - yB, -0.73, (yB + yW) / 2, ZW - 0.03, 0, 'near'); glass(1.38, yW - yB, -0.73, (yB + yW) / 2, -ZW + 0.03, 0, 'far');
    glass(2 * ZW - 0.12, yW - 0.12 - 1.06, xR - 0.01, (yW - 0.12 + 1.06) / 2, 0, Math.PI / 2, 'rear');
    // ---- the people in the back
    var kidL = CO.kid || opts.look || DEF.look, momL = CO.mom || { mom: 1, skin: kidL.skin, heightIn: 66 }, K0 = opts.kit || DEF.kit;
    var kid = C.kid = carFig(rm, G0, kidL, K0), mom = C.mom = carFig(rm, G0, momL, K0);
    kid.x = -1.12; kid.z = 0.44; kid.y = yS - kid.hip; mom.x = -1.12; mom.z = -0.44; mom.y = yS - mom.hip; kid.set('co_read@s', 0); mom.set('mom_sit@s', 0);
    figs.push(kid, mom);
    // their knees: the sprites stop at the seat, so the legs that come forward off it are built
    var pk = M_(0x23263a, 'in'), pm = M_(0x1d1c2b, 'in'), shoeK = M_(0x8d8fa0, 'in'), shoeM = M_(0x101014, 'in');
    [[0.44, pk, shoeK, 0.1], [-0.44, pm, shoeM, 0.085]].forEach(function (q) {
      [-1, 1].forEach(function (sd) { var z = q[0] + sd * 0.11; span(-1.1, -0.62, yS, yS + 0.1, z - q[3] / 2 - 0.02, z + q[3] / 2 + 0.02, q[1], 'laps'); span(-0.7, -0.6, yF + 0.1, yS + 0.08, z - q[3] / 2, z + q[3] / 2, q[1], 'laps'); span(-0.72, -0.5, yF + 0.04, yF + 0.13, z - q[3] / 2 - 0.01, z + q[3] / 2 + 0.01, q[2], 'laps'); });
    });
    // the paper, and the burst where her hand lands
    var skins = (S() && S().SKINS) || ['#c68a5e'], ptex = toTex(carPaperCanvas(skins[(kidL.skin | 0) % skins.length] || '#c68a5e', kidL.hairColor || '#1a1a1a'));
    var pmat = new T.MeshBasicMaterial({ map: ptex, alphaTest: 0.5, side: T.DoubleSide, fog: false });
    var paper = C.paper = { mesh: new T.Mesh(new T.PlaneGeometry(12 * PXW, 15 * PXW), pmat), x: 0, y: 0, z: 0, rot: 0, vis: true };
    G0.add(paper.mesh); rm.bbs.push(paper.mesh);
    var bmat = new T.MeshBasicMaterial({ map: toTex(carBurstCanvas()), alphaTest: 0.5, side: T.DoubleSide, fog: false });
    var burst = C.burst = { mesh: new T.Mesh(new T.PlaneGeometry(18 * PXW, 17 * PXW), bmat), t: 9, x: 0, y: 0, z: 0 };
    burst.mesh.renderOrder = 8; burst.mesh.visible = false; G0.add(burst.mesh); rm.bbs.push(burst.mesh);
    burst.fire = function (x, y, z) { burst.x = x; burst.y = y; burst.z = z; burst.t = 0; };
    // ---- the photographers, and the bulb each one carries
    var PK = [{ primary: '#1c2030', secondary: '#0c0e16', number: '' }, { primary: '#2a2230', secondary: '#101018', number: '' }, { primary: '#18242a', secondary: '#0c1014', number: '' }];
    var HA = ['buzz', 'flat', 'afro', 'long', 'bald', 'braids'];
    var pap = function (grp, x, z, sink, back, seed) {
      var f = carFig(rm, G0, { hood: 1, skin: seed % 6, hair: HA[(seed * 5) % 6], hairColor: '#1a1a1a', heightIn: 69 + (seed * 3) % 9, weightLb: 170 + (seed * 13) % 70 }, PK[seed % 3], 100 + seed * 7); f.x = x; f.z = z; f.y = -sink; f.y0 = f.y; f.level = 0.1; f.dark = new T.Color(0x05060b); f.back = back; f.seed = seed; f.grp = grp; f.set(back ? 'co_pap@b' : 'co_pap', 0);
      var g = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xeaf0ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
      G0.add(g); f.glow = g; f.ft = 9; f.gy = 1.5; figs.push(f); srcs[grp].push(f); return f;
    };
    for (i = 0; i < 7; i++) pap('far', -3.3 + i * 0.82 + (r() - 0.5) * 0.3, -2.3 - r() * 0.7, r() * 0.12, false, i);
    for (i = 0; i < 6; i++) pap('near', -3.0 + i * 0.9 + (r() - 0.5) * 0.3, 2.9 + r() * 0.6, r() * 0.12, false, 10 + i);
    for (i = 0; i < 6; i++) pap('rear', -3.5 - r() * 0.8, -1.6 + i * 0.64 + (r() - 0.5) * 0.2, r() * 0.1, false, 20 + i);
    C.low = [pap('near', -1.58, 1.62, 0.8, true, 31), pap('near', 0.02, 1.7, 0.9, true, 32)];   // two down on one knee by the door, right under the lens
    C.low.forEach(function (f) { f.low = 1; });
    // ---- what the script can ask for
    C.show = function (mode) {
      C.mode = mode; var inn = mode === 'int';
      (C.front || []).forEach(function (m) { m.visible = !inn; }); (C.fseat || []).forEach(function (m, i) { m.visible = !inn || i >= 8; });   // inside, the lens is where the front seats are
      C.low.forEach(function (f) { f.vis = !inn; });
    };
    C.pop = function (grp, who) {
      var L = srcs[grp] || [], f = who || L[Math.floor(Math.random() * L.length)]; if (!f) return;
      f.ft = 0; f.set(f.back ? 'co_pap@b' : 'co_pap', Math.random() < 0.25 ? 2 : Math.random() < 0.5 ? 1 : 0);
      if (C.onPop) { try { C.onPop(grp, f); } catch (e) {} }
    };
    C.dispose = function () { figs.forEach(function (f) { f.dispose(); }); };
    var next = { near: 0.4, far: 0.7, rear: 1.0 };
    var env = function (t) { return t < 0.045 ? 1 : Math.max(0, 1 - (t - 0.045) / 0.21); };
    rm.tickers.push(function (dt) {
      var k, L = C.lvl; C.t += dt;
      for (k in next) { next[k] -= dt * (C.rate[k] || 0); if (next[k] <= 0 && C.rate[k] > 0) { C.pop(k); next[k] = Math.random() < 0.28 ? 0.1 : 0.45 + Math.random() * 1.1; } }
      L.near = L.far = L.rear = 0;
      for (k in srcs) srcs[k].forEach(function (f) {
        f.ft += dt; var e = env(f.ft); if (e > L[k]) L[k] = e;
        f.y = f.y0 + Math.sin(C.t * 2.2 + f.seed) * 0.012;
        var gy = f.y + (f.low ? 1.86 : 1.62), o = f.glow;
        o.position.set(f.x + (f.low ? 0 : 0.02), gy, f.z + (f.grp === 'near' ? (f.low ? -0.06 : -0.1) : f.grp === 'far' ? 0.1 : 0)); if (f.grp === 'rear') o.position.x += 0.1;
        o.material.opacity = e; var sz = (f.low ? 0.9 : 1.3) * (0.5 + e); o.scale.set(sz, sz, 1); o.visible = e > 0.01 && f.vis;
      });
      var inn = C.mode === 'int', key = inn ? Math.max(L.near, L.far) * 0.45 : L.near, rim = inn ? L.rear : Math.max(L.far, L.rear * 0.6);
      C.key = key; C.rim = rim;
      lit.forEach(function (q) {
        if (q.grp === 'paint') q.m.color.copy(q.base).lerp(q.hot, (inn ? Math.max(L.near, L.far) : L.near) * 0.8);
        else { var lv = clamp(C.amb + key * 0.75 + rim * 0.12, 0, 1.2); q.m.color.copy(q.base).multiplyScalar(0.05 + 0.95 * lv); }
      });
      glassMs.forEach(function (q) { q.m.opacity = 0.06 + L[q.k] * 0.2; });
      [kid, mom].forEach(function (f) { f.level = clamp(C.amb * 1.05 + key * 0.95, 0, 1); f.rimK = clamp(Math.max(rim * 1.1, C.rimBase || 0) - C.amb * 0.25, 0, 1); f.rimSide = inn ? 1 : -1; });
      figs.forEach(function (f) { f.upd(); });
      var pm_ = paper.mesh; pm_.visible = paper.vis; pm_.position.set(paper.x, paper.y, paper.z); pm_.userData.spin = paper.rot || 0;
      pmat.color.copy(kid.dark).lerp(WHITE_C, clamp(kid.level * 0.9 + 0.1 + key * 0.5, 0, 1));
      if (burst.t < 0.34) { burst.t += dt; var u = burst.t / 0.34, bs = 0.55 + 0.5 * Math.min(1, u * 3); burst.mesh.visible = true; burst.mesh.position.set(burst.x, burst.y, burst.z); burst.mesh.scale.set(bs, bs, 1); burst.mesh.userData.spin = (burst.t * 14 | 0) % 2 ? 0.2 : -0.1; }
      else burst.mesh.visible = false;
    });
    C.show('ext');
    return C;
  }

  // ------------------------------------------------------------------ v48 (Shine): THE STREET COURT
  // "1v1ing your teammate will make it a actual 1v1 on a concrete court with a crowd around you guys". Scene.setScene('arena',
  // { street: { seed } }) builds the arena as usual (court maths, hoops, ball, cameras: the match engine can't tell) and then
  // turns it into an outdoor court at dusk: cracked asphalt with a painted half court, one street hoop with a chain net, a
  // chain-link cage, four floodlight towers, a mural wall, the city behind it, aluminium bleachers, and the neighbourhood
  // standing three deep round the lines. They bounce while it's quiet and lose it when somebody scores or gets cooked.
  var STREET = { X0: -1.6, X1: 16.2, Z: 10.4, H: 3.9 };
  function streetFloorCanvas(seed) {
    var P = 16, W = 36, H = 22, c = mk(W * P, H * P), g = ctx(c), R = srand(seed || 7), i, x, y;
    var X = function (wx) { return (wx + 18) * P; }, Z = function (wz) { return (wz + 11) * P; };
    // asphalt: dark, speckled, patched, cracked
    g.fillStyle = '#33353c'; g.fillRect(0, 0, c.width, c.height);
    for (i = 0; i < 9000; i++) { g.fillStyle = ['#2a2c32', '#3d3f47', '#45474f', '#26272c', '#4c4a48'][i % 5]; g.fillRect(Math.floor(R() * c.width), Math.floor(R() * c.height), 1, 1); }
    for (i = 0; i < 7; i++) { g.fillStyle = R() < 0.5 ? 'rgba(20,20,24,0.35)' : 'rgba(90,90,96,0.18)'; g.fillRect(Math.floor(R() * c.width), Math.floor(R() * c.height), 20 + Math.floor(R() * 60), 14 + Math.floor(R() * 40)); }
    // the painted court: x from the half line (0) to the baseline (14.325), sidelines at z = +-7.62
    var cx0 = X(0), cx1 = X(14.325), cz0 = Z(-7.62), cz1 = Z(7.62);
    g.fillStyle = '#2d5866'; g.fillRect(cx0, cz0, cx1 - cx0, cz1 - cz0);
    g.fillStyle = '#5a3a6a'; g.fillRect(X(-1.2), cz0 - 16, cx0 - X(-1.2), cz1 - cz0 + 32);   // a strip of the other half
    for (i = 0; i < 2600; i++) { var px = cx0 + R() * (cx1 - cx0), py = cz0 + R() * (cz1 - cz0); g.fillStyle = R() < 0.6 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)'; g.fillRect(Math.floor(px), Math.floor(py), 1 + Math.floor(R() * 2), 1); }
    // the key, painted red and faded where everybody stands
    var kl = 5.8 * P, kw = 4.9 * P, mz = Z(0);
    g.fillStyle = '#b8453a'; g.fillRect(cx1 - kl, mz - kw / 2, kl, kw);
    for (i = 0; i < 700; i++) { g.fillStyle = 'rgba(70,40,40,0.35)'; g.fillRect(Math.floor(cx1 - kl + R() * kl), Math.floor(mz - kw / 2 + R() * kw), 2, 1); }
    g.beginPath(); g.arc(cx1 - kl, mz, 1.8 * P, Math.PI / 2, Math.PI * 1.5); g.fill();
    // a centre circle at the half line with the court's name
    g.fillStyle = '#d8a03a'; g.beginPath(); g.arc(cx0, mz, 1.8 * P, -Math.PI / 2, Math.PI / 2); g.fill();
    // lines: white, worn thin
    var L = mk(c.width, c.height), lg = ctx(L);
    lg.strokeStyle = '#f2efe6'; lg.lineWidth = 2;
    lg.strokeRect(cx0 + 1, cz0 + 1, cx1 - cx0 - 2, cz1 - cz0 - 2);
    lg.strokeRect(cx1 - kl, mz - kw / 2, kl, kw);
    lg.beginPath(); lg.arc(cx1 - kl, mz, 1.8 * P, 0, Math.PI * 2); lg.stroke();
    lg.beginPath(); lg.arc(cx0, mz, 1.8 * P, -Math.PI / 2, Math.PI / 2); lg.stroke();
    var rx = X(HX), r3 = 7.24 * P, cz = 6.706 * P, ang = Math.asin(cz / r3), ax = rx - Math.cos(ang) * r3;
    lg.beginPath(); lg.moveTo(cx1, mz - cz); lg.lineTo(ax, mz - cz); lg.stroke();
    lg.beginPath(); lg.moveTo(cx1, mz + cz); lg.lineTo(ax, mz + cz); lg.stroke();
    lg.beginPath(); lg.arc(rx, mz, r3, Math.PI - ang, Math.PI + ang); lg.stroke();
    var ld = lg.getImageData(0, 0, L.width, L.height), la = ld.data;
    for (i = 3; i < la.length; i += 4) { if (la[i] > 0) la[i] = (la[i] > 100 && R() > 0.16) ? 255 : 0; }
    lg.putImageData(ld, 0, 0); g.drawImage(L, 0, 0);
    // KING OF THE COURT across the half line, and tags
    g.save(); g.translate(cx0 + 0.9 * P, mz); g.rotate(Math.PI / 2); g.fillStyle = 'rgba(255,214,90,0.8)'; g.font = 'bold 15px monospace'; g.textAlign = 'center'; g.fillText('KING OF THE COURT', 0, 0); g.restore();
    // cracks
    g.strokeStyle = 'rgba(16,16,20,0.7)'; g.lineWidth = 1;
    for (i = 0; i < 26; i++) { x = R() * c.width; y = R() * c.height; g.beginPath(); g.moveTo(x, y); for (var k = 0; k < 6; k++) { x += (R() - 0.5) * 30; y += (R() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
    return c;
  }
  // the chain link: a diamond lattice with holes (alpha-tested)
  function chainCanvas() {
    var c = mk(32, 32), g = ctx(c), x, y;
    for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) {
      var a = (x + y) % 16, b = (x - y + 64) % 16;
      if (a === 0 || b === 0 || a === 1 || b === 1) { g.fillStyle = (a + b) % 3 ? '#b8bcc4' : '#8a8e98'; g.fillRect(x, y, 1, 1); }
    }
    return c;
  }
  function skylineCanvas(seed) {
    var c = mk(512, 96), g = ctx(c), R = srand(seed || 11), i, x, y;
    for (i = 0; i < 46; i++) {
      var bx = Math.floor(R() * 512), bw = 12 + Math.floor(R() * 34), bh = 20 + Math.floor(R() * 70);
      g.fillStyle = ['#1b1830', '#221d3a', '#161428', '#2a2244'][i % 4]; g.fillRect(bx, 96 - bh, bw, bh);
      if (R() < 0.25) { g.fillRect(bx + bw / 2 - 1, 96 - bh - 8, 2, 8); g.fillStyle = '#ff4a4a'; g.fillRect(bx + bw / 2 - 1, 96 - bh - 9, 2, 2); }
      for (y = 96 - bh + 3; y < 94; y += 4) for (x = bx + 2; x < bx + bw - 2; x += 3) if (R() < 0.33) { g.fillStyle = R() < 0.75 ? '#ffc46a' : '#9cc4ff'; g.globalAlpha = 0.45 + R() * 0.5; g.fillRect(x, y, 1, 2); g.globalAlpha = 1; }
    }
    return c;
  }
  function skyCanvas() {
    var c = mk(4, 128), g = ctx(c), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#120c2e'); gr.addColorStop(0.35, '#2b1f5c'); gr.addColorStop(0.62, '#8a3f6e'); gr.addColorStop(0.8, '#f08a4e'); gr.addColorStop(0.9, '#ffc47a'); gr.addColorStop(1, '#3a2a40');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128); return c;
  }
  // the mural on the wall behind the hoop
  function muralCanvas(seed, team) {
    var c = mk(256, 64), g = ctx(c), R = srand(seed || 3), i, x, y;
    for (y = 0; y < 64; y += 4) for (x = (y / 4 % 2) * 6; x < 256; x += 12) { g.fillStyle = ['#7a3a2e', '#6a3226', '#84402f'][(x + y) % 3]; g.fillRect(x, y, 11, 3); g.fillStyle = '#4a2a22'; g.fillRect(x, y + 3, 12, 1); }
    // big paint: a sunset, a ball, the words
    g.globalAlpha = 0.92;
    g.fillStyle = '#ff8a3a'; g.beginPath(); g.arc(70, 64, 46, Math.PI, 0); g.fill();
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(70, 64, 30, Math.PI, 0); g.fill();
    g.fillStyle = (team && team.primary) || '#2ec4b6'; g.fillRect(120, 10, 128, 40);
    g.fillStyle = '#e8772e'; g.beginPath(); g.arc(214, 30, 16, 0, 7); g.fill(); g.strokeStyle = '#3a1a0a'; g.lineWidth = 2; g.beginPath(); g.moveTo(198, 30); g.lineTo(230, 30); g.moveTo(214, 14); g.lineTo(214, 46); g.stroke();
    g.globalAlpha = 1;
    g.font = 'bold 15px monospace'; g.fillStyle = '#14101c'; g.fillText('BALL IS LIFE', 127, 36); g.fillStyle = '#ffffff'; g.fillText('BALL IS LIFE', 126, 35);
    for (i = 0; i < 9; i++) { g.fillStyle = ['#ff5aa8', '#7af0a8', '#ffffff', '#3a6df0'][i % 4]; g.font = 'bold ' + (7 + Math.floor(R() * 5)) + 'px monospace'; g.fillText(['RIP', 'KJ', '23', 'ACE', 'NO1', 'DREAM', '718', 'ZAY', 'BEST'][i], Math.floor(R() * 230), 12 + Math.floor(R() * 50)); }
    return c;
  }
  function streetLook(S0, seed, r) {
    var TEES = ['#f2f0ea', '#18181e', '#c4302b', '#3a6df0', '#e8c070', '#5b2a6e', '#2fae63', '#ef8a2e', '#8a8a94', '#f4d8e0', '#ffd23f', '#2ec4b6'], PANTS = ['#1a1a22', '#3d5f95', '#5a4632', '#e8e4da', '#2a2a3a', '#4a5a3a'];
    var lk = S0.randomLook(seed, { heightIn: 64 + Math.floor(r() * 14) });
    if (r() < 0.35) { lk.mom = { top: TEES[Math.floor(r() * TEES.length)], bot: PANTS[Math.floor(r() * PANTS.length)] }; lk.hair = ['long', 'puffs', 'braids', 'long', 'afro'][Math.floor(r() * 5)]; lk.beard = false; lk.heightIn = 62 + Math.floor(r() * 8); lk.weightLb = 125 + Math.floor(r() * 35); return lk; }
    lk.casual = { tee: TEES[Math.floor(r() * TEES.length)], pants: PANTS[Math.floor(r() * PANTS.length)] };
    if (r() < 0.3) lk.casual.hat = TEES[Math.floor(r() * TEES.length)]; if (r() < 0.12) lk.casual.shades = true;
    if (r() < 0.18) { lk.heightIn = 54 + Math.floor(r() * 8); lk.weightLb = 90 + Math.floor(r() * 30); lk.beard = false; }   // kids
    return lk;
  }
  // one person in the crowd: a screen-aligned billboard with a calm frame pair and a hype frame pair
  function crowdGuy(rm, S0, lk, x, z, seed) {
    var kit = { primary: '#ffffff', secondary: '#ffffff', number: '' }, fr = [];
    [['idle', 0], ['idle', 2], ['celebrate', 1], ['celebrate', 0]].forEach(function (pf) { var cv = null; try { cv = S0.player(lk, kit, pf[0], pf[1]); } catch (e) { cv = null; } fr.push(cv); });
    if (!fr[0]) return null;
    var tx = fr.map(function (cv) { return cv ? toTex(cv) : null; });
    var m = new T.MeshPhongMaterial({ map: tx[0], emissiveMap: tx[0], alphaTest: 0.5, side: T.DoubleSide, shininess: 0, specular: 0x000000, emissive: col('#4a3a58') });
    var mesh = add(rm, new T.Mesh(bbGeo(), m), x, 0, z); rm.bbs.push(mesh);
    var sh = blob(rm, fr[0].width * PXW * 0.7); sh.position.set(x, 0.015, z);
    var G0 = { mesh: mesh, m: m, tx: tx, fr: fr, x: x, z: z, ph: (seed % 97) / 97 * 6.28, k: 0.5 + (seed % 13) / 26, cur: -1 };
    G0.set = function (i) { if (i === G0.cur) return; var t = tx[i] || tx[0], c = fr[i] || fr[0]; G0.cur = i; m.map = t; m.emissiveMap = t; m.needsUpdate = true; mesh.scale.set(c.width * PXW, c.height * PXW, 1); };
    G0.set(0);
    return G0;
  }
  function streetDress(rm, floor) {
    var ST = opts.street || {}, seed = (ST.seed | 0) || 7, R = srand(seed), team = opts.team || DEF.team, S0 = S(), i;
    rm.street = { crowd: [], hype: 0.4, burst: 0, t: 0, lights: [] };
    // 1. the arena goes away: only the court maths, the two of you, the ball and one hoop stay
    var keep = [floor, rm.ball.mesh, rm.ball.shadow, rm.marker, rm.ring, rm.hoops[1].g, cam];
    [rm.us[0], rm.them[0]].forEach(function (a) { keep.push(a.mesh, a.shadow); if (a.badge) keep.push(a.badge); a.mat.emissive.set('#3a3046'); });
    rm.actors.forEach(function (a) { if (a !== rm.us[0] && a !== rm.them[0]) { a.hidden = true; a.mesh.visible = false; a.shadow.visible = false; if (a.refl) a.refl.visible = false; } });
    rm.scene.children.slice().forEach(function (o) { if (keep.indexOf(o) < 0) o.visible = false; });
    rm.reflect = false;
    [rm.us[0], rm.them[0]].forEach(function (a) { if (a.refl) { rm.scene.remove(a.refl); a.refl = null; } });
    if (rm.ball.refl) { rm.scene.remove(rm.ball.refl); rm.ball.refl = { visible: false, position: new V3(), userData: {} }; }
    rm.scene.background = col('#241a44');
    if (rm.scene.fog) { rm.scene.fog.color.set(0x3a2a50); rm.scene.fog.near = 28; rm.scene.fog.far = 95; }
    // 2. the floor: asphalt, the painted half court
    var ft = etex('streetfloor:' + seed, function () { return streetFloorCanvas(seed); });
    floor.material = lambert({ map: ft, color: 0xffffff }); floor.material.transparent = false; floor.renderOrder = 0;
    plane(rm, 160, 160, lambert({ color: 0x23222a }), 0, -0.01, 0, -Math.PI / 2);   // the rest of the block
    // 3. the sky, the city, the wall
    var sky = new T.Mesh(new T.SphereGeometry(140, 16, 12), basic({ map: etex('streetsky', skyCanvas), side: T.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -5; add(rm, sky, 0, 0, 0);
    var skyT = etex('skyline:' + seed, function () { return skylineCanvas(seed); }, 3, 1);
    var ring = new T.Mesh(new T.CylinderGeometry(80, 80, 26, 24, 1, true), basic({ map: skyT, transparent: true, alphaTest: 0.1, side: T.BackSide, fog: false }));
    add(rm, ring, 0, 11, 0);
    var murT = etex('mural:' + seed + (team.primary || ''), function () { return muralCanvas(seed, team); });
    plane(rm, 22, 5.5, lambert({ map: murT }), 21.5, 2.75, 0, 0, -Math.PI / 2);
    plane(rm, 22, 5.5, lambert({ map: murT }), -9, 2.75, -15, 0, 0);
    // 4. the cage: posts, rails and chain link round the half court
    var chT = etex('chain', chainCanvas, 1, 1), postM = phong({ color: 0x5a5e68, shininess: 50 });
    var fence = function (x0, z0, x1, z1) {
      var len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0), t = chT ? chT.clone() : null;
      if (t) { t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(len / 0.6, STREET.H / 0.6); }
      var mm = new T.Mesh(new T.PlaneGeometry(len, STREET.H), lambert({ map: t, transparent: true, alphaTest: 0.4, side: T.DoubleSide, color: 0xc8ccd6 }));
      mm.position.set((x0 + x1) / 2, STREET.H / 2, (z0 + z1) / 2); mm.rotation.y = -ang; rm.scene.add(mm);
      var n = Math.max(1, Math.round(len / 3));
      for (var k = 0; k <= n; k++) { var u = k / n; box(rm, 0.08, STREET.H + 0.1, 0.08, postM, lerp(x0, x1, u), (STREET.H + 0.1) / 2, lerp(z0, z1, u)); }
      var rail = box(rm, len, 0.06, 0.06, postM, (x0 + x1) / 2, STREET.H, (z0 + z1) / 2); rail.rotation.y = -ang;
    };
    var X0 = STREET.X0, X1 = STREET.X1, ZZ = STREET.Z;
    fence(X0, -ZZ, X1, -ZZ); fence(X1, -ZZ, X1, ZZ); fence(X0, -ZZ, X0, -3); fence(X0, 3, X0, ZZ); fence(-6, ZZ, X1, ZZ);
    // 5. the hoop: a street pole, a gooseneck, a steel board, a chain net
    var H1 = rm.hoops[1];
    H1.g.children.forEach(function (ch) { if (ch !== H1.rimG) ch.visible = false; });
    var steel = phong({ color: 0x2e4a3e, shininess: 40 });
    var pole = new T.Mesh(new T.CylinderGeometry(0.09, 0.11, 3.9, 8), steel); pole.position.set(1.55, 1.95, 0); H1.g.add(pole);
    var arm1 = new T.Mesh(new T.BoxGeometry(1.2, 0.1, 0.1), steel); arm1.position.set(0.98, 3.72, 0); arm1.rotation.z = 0.22; H1.g.add(arm1);
    var bbc = mk(36, 24), bgc = ctx(bbc); bgc.fillStyle = '#e8e6de'; bgc.fillRect(0, 0, 36, 24); bgc.fillStyle = '#14101c'; bgc.fillRect(0, 0, 36, 1); bgc.fillRect(0, 23, 36, 1); bgc.fillRect(0, 0, 1, 24); bgc.fillRect(35, 0, 1, 24);
    bgc.fillStyle = '#d8632a'; bgc.fillRect(12, 11, 12, 1); bgc.fillRect(12, 11, 1, 9); bgc.fillRect(23, 11, 1, 9); bgc.fillRect(12, 19, 12, 1);
    bgc.fillStyle = 'rgba(90,80,70,0.3)'; for (i = 0; i < 40; i++) bgc.fillRect(Math.floor(R() * 36), Math.floor(R() * 24), 1, 1);
    bgc.fillStyle = '#3a6df0'; bgc.font = 'bold 5px monospace'; bgc.fillText('NO DUNKING', 3, 7);
    var brd = new T.Mesh(new T.BoxGeometry(0.05, 1.05, 1.6), [phong({ color: 0xd8d6ce }), phong({ map: toTex(bbc) }), phong({ color: 0xd8d6ce }), phong({ color: 0xd8d6ce }), phong({ color: 0xd8d6ce }), phong({ color: 0xd8d6ce })]);
    brd.position.set(0.4, 3.45, 0); H1.g.add(brd);
    H1.rimG.children.forEach(function (ch) { if (ch.material && ch.material.color) { if (ch === H1.net) ch.material.color.set(0xb8bcc8); else ch.material.color.set(0xe8632a); } });
    if (H1.glow) H1.glow.visible = false;
    // 6. light: a dusk sky, four floodlight towers, warm spill
    rm.scene.add(new T.HemisphereLight(0x8a7ac8, 0x3a2a30, 0.62));
    [[X0 + 0.4, -ZZ + 0.4], [X1 - 0.4, -ZZ + 0.4], [X0 + 0.4, ZZ - 0.4], [X1 - 0.4, ZZ - 0.4]].forEach(function (p, k) {
      box(rm, 0.18, 9, 0.18, postM, p[0], 4.5, p[1]);
      var head = box(rm, 1.4, 0.5, 0.35, phong({ color: 0x2a2a30, emissive: col('#fff2c8'), emissiveIntensity: 0.9 }), p[0], 9.1, p[1]);
      head.lookAt(6, 0, 0);
      glow(rm, '#fff0c8', 4.2, p[0], 9.1, p[1], 0.95); glow(rm, '#ffd890', 11, p[0], 9.1, p[1], 0.18);
      var sl = new T.SpotLight(0xffeccc, 0.9, 42, 0.75, 0.6, 1.2); sl.position.set(p[0], 9.1, p[1]); sl.target.position.set(lerp(p[0], 7, 0.75), 0, p[1] * 0.25);
      rm.scene.add(sl); rm.scene.add(sl.target);
      var cn = cone(rm, '#ffe8b8', 0.3, 3.2, 9, p[0], 9.1, p[1], 0.045); cn.lookAt(7, -9, 0); cn.rotateX(Math.PI / 2);
    });
    add(rm, new T.PointLight(0xff9a5a, 0.55, 40, 1.4), 22, 6, 0);
    add(rm, new T.PointLight(0x7a6aff, 0.4, 30, 1.4), -6, 5, 8);
    // bugs round the lights
    dust(rm, 60, 7, 6.5, 0, 9, 3, 9, '#ffe9b0', 1);
    // 7. bleachers on the far side, filled
    var blM = phong({ color: 0xa8acb6, shininess: 60 });
    for (i = 0; i < 3; i++) { box(rm, 9, 0.06, 0.45, blM, 7, 0.42 + i * 0.42, -8.7 - i * 0.48); box(rm, 9, 0.42 + i * 0.42, 0.04, phong({ color: 0x5a5e68 }), 7, (0.42 + i * 0.42) / 2, -8.5 - i * 0.48); }
    if (S0 && S0.seated && S0.randomLook) {
      var rr = mulb(seed * 7 + 3);
      for (i = 0; i < 3; i++) {
        var list = [], n = 13, w = 8.6;
        for (var j = 0; j < n; j++) { var o = { x: (j - (n - 1) / 2) * (w / n) + (i % 2 ? 0.25 : 0), chair: 'rgba(0,0,0,0)' }; if (rr() < 0.86) { o.look = streetLook(S0, seed * 31 + i * 101 + j * 7, rr); o.kit = { primary: '#fff', secondary: '#fff', number: '' }; o.f = j % 2; if (o.look.mom) o.side = rr() < 0.5 ? -1 : 1; } list.push(o); }
        var cv = seatRow('bleach:' + seed + ':' + i, w, list);
        if (cv) { var rp = rowPlane(rm, cv, 7, -8.62 - i * 0.48, w); rp.position.y += 0.44 + i * 0.42 - 0.62; rm.street.rows = (rm.street.rows || []).concat([{ m: rp, y0: rp.position.y, ph: i * 1.3 }]); }
      }
      // 8. the people standing round the lines: behind the hoop, along the near side, at the half line
      var spots = [];
      for (i = 0; i < 16; i++) spots.push([15.0 + (i % 2) * 0.65 + R() * 0.2, -8.6 + i * 1.12 + R() * 0.3]);
      for (i = 0; i < 12; i++) spots.push([0.8 + i * 1.15 + R() * 0.3, 8.35 + (i % 2) * 0.7]);
      for (i = 0; i < 5; i++) spots.push([1.5 + i * 2.6 + R() * 0.4, -7.9 - R() * 0.25]);
      for (i = 0; i < 7; i++) spots.push([-0.9 - (i % 2) * 0.5, -7 + i * 2.2 + R() * 0.3]);
      spots.forEach(function (p, k) {
        var lk = streetLook(S0, seed * 13 + k * 17 + 5, R), gy = crowdGuy(rm, S0, lk, p[0], p[1], k * 7 + seed);
        if (gy) rm.street.crowd.push(gy);
      });
    }
    // 9. props: a speaker, a cooler, a bike on the fence
    box(rm, 0.45, 0.7, 0.4, phong({ color: 0x18181e }), 15.6, 0.35, 9.5); glow(rm, '#7af0ff', 0.5, 15.6, 0.55, 9.28, 0.7);
    box(rm, 0.6, 0.4, 0.4, phong({ color: 0x3a6df0 }), 1.2, 0.2, 9.6); box(rm, 0.62, 0.06, 0.42, phong({ color: 0xf4f4f4 }), 1.2, 0.42, 9.6);
    // the crowd's life: a nod to the beat, a roar for a bucket, a groan or an "OHHH" for a move
    rm.tickers.push(function (dt) {
      var K = rm.street; K.t += dt; K.burst = Math.max(0, K.burst - dt * 0.55);
      var hype = Math.min(1, K.hype + K.burst);
      var cp = cam ? cam.position : null;
      K.crowd.forEach(function (gy) {
        if (cp) { var ddx = gy.x - cp.x, ddz = gy.z - cp.z; gy.mesh.visible = ddx * ddx + ddz * ddz > 5.5; }
        var up = K.burst > 0.25 && Math.sin(K.t * 9 + gy.ph) > -0.2;
        var f = up ? (Math.sin(K.t * 11 + gy.ph) > 0 ? 2 : 3) : (Math.sin(K.t * (2.2 + gy.k) + gy.ph) > 0.2 ? 1 : 0);
        gy.set(f);
        gy.mesh.position.y = up ? Math.max(0, Math.sin(K.t * 11 + gy.ph)) * 0.16 * hype : 0;
      });
      (K.rows || []).forEach(function (r) { r.m.position.y = r.y0 + (K.burst > 0.25 ? Math.max(0, Math.sin(K.t * 10 + r.ph)) * 0.07 : 0); });
    });
    rm.camMode = 'behind';
  }

  // ------------------------------------------------------------------ v77 the team's practice gym (HR.Match practice mode)
  // "it brings you to a regular 3d practice court in a practice jersey": Scene.setScene('arena', { practice: { stick } })
  // builds the arena, clears the building out, and leaves a bright team gym: the hardwood in your team's colours, padded
  // walls, a mirror-bright row of high windows, side hoops, ball racks, a whiteboard, nobody in the seats because there are
  // none. Just you, the coach and one ball. stick: he wears the long arm pads.
  var PG = { X: 17.4, Z: 10.6, H: 8.6 };
  function practiceWallCanvas(team) {
    var w = 128, h = 86, c = mk(w, h), g = ctx(c), R = srand(41), i, p = team.primary || '#ff5a4e', s2 = team.secondary || '#ffd23f';
    g.fillStyle = '#e4e2ea'; g.fillRect(0, 0, w, h);
    for (i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#dedce6' : '#eae8ef'; g.fillRect(Math.floor(R() * 8) * 16, Math.floor(R() * 7) * 8, 16, 8); }   // painted block
    g.fillStyle = '#d2cfdc'; for (i = 0; i < 60; i += 8) g.fillRect(0, i, w, 1);
    g.fillStyle = p; g.fillRect(0, 50, w, 5); g.fillStyle = s2; g.fillRect(0, 56, w, 1);
    for (i = 0; i < 8; i++) {                        // the wall pads
      g.fillStyle = p; g.fillRect(i * 16, 62, 16, 22); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(i * 16 + 1, 63, 14, 1); g.fillRect(i * 16 + 1, 63, 1, 20);
      g.fillStyle = 'rgba(0,0,0,0.34)'; g.fillRect(i * 16 + 15, 62, 1, 22); g.fillRect(i * 16, 83, 16, 1);
    }
    g.fillStyle = '#2a2836'; g.fillRect(0, 84, w, 2);
    return c;
  }
  function practiceBoardCanvas() {   // the coach's whiteboard: last night's play, half rubbed out
    var c = mk(64, 40), g = ctx(c); g.fillStyle = '#9a9cab'; g.fillRect(0, 0, 64, 40); g.fillStyle = '#f7f8fb'; g.fillRect(2, 2, 60, 36);
    g.strokeStyle = '#2f5fd0'; g.lineWidth = 1; g.strokeRect(24.5, 3.5, 15, 12); g.beginPath(); g.arc(32, 9, 18, 0.1, Math.PI - 0.1); g.stroke();
    g.fillStyle = '#d8352a'; [[12, 26], [30, 30], [50, 24]].forEach(function (q) { g.fillRect(q[0], q[1], 1, 1); g.fillRect(q[0] + 2, q[1], 1, 1); g.fillRect(q[0] + 1, q[1] + 1, 1, 1); g.fillRect(q[0], q[1] + 2, 1, 1); g.fillRect(q[0] + 2, q[1] + 2, 1, 1); });
    g.fillStyle = '#1c1b26'; [[20, 18], [44, 19]].forEach(function (q) { g.fillRect(q[0], q[1], 3, 1); g.fillRect(q[0], q[1] + 2, 3, 1); g.fillRect(q[0], q[1] + 1, 1, 1); g.fillRect(q[0] + 2, q[1] + 1, 1, 1); });
    g.strokeStyle = '#1c1b26'; g.beginPath(); g.moveTo(31, 29); g.lineTo(26, 21); g.lineTo(31, 14); g.stroke();
    return c;
  }
  function practiceDress(rm, floor) {
    var PR = opts.practice || {}, team = opts.team || DEF.team, X = PG.X, Z = PG.Z, H = PG.H, i, me = rm.us[0], co = rm.them[0];
    var P1 = team.primary || '#ff5a4e', P2 = team.secondary || '#ffd23f';
    rm.practice = { stick: !!PR.stick };
    // 1. out with the arena
    var keep = [floor, rm.ball.mesh, rm.ball.refl, rm.ball.shadow, rm.marker, rm.ring, rm.hoops[1].g, rm.hoops[-1].g];
    [me, co].forEach(function (a) { keep.push(a.mesh, a.shadow); if (a.refl) keep.push(a.refl); if (a.badge) a.badge.visible = false; a.mat.emissive.set('#57525e'); });
    rm.actors.forEach(function (a) { if (a !== me && a !== co) { a.hidden = true; a.mesh.visible = false; a.shadow.visible = false; if (a.refl) a.refl.visible = false; } });
    rm.scene.children.slice().forEach(function (o) { if (keep.indexOf(o) < 0) o.visible = false; });
    rm.scene.background.set(0x24222e); if (rm.scene.fog) { rm.scene.fog.color.set(0xb9b6c6); rm.scene.fog.near = 34; rm.scene.fog.far = 120; }
    floor.material.color.set(0xffffff); floor.material.needsUpdate = true;
    // 2. the light: even, white, all of it from the ceiling
    rm.scene.add(new T.HemisphereLight(0xffffff, 0xc49a6c, 0.92));
    var key = new T.DirectionalLight(0xfffaf0, 0.3); key.position.set(3, 10, 5); rm.scene.add(key); rm.scene.add(key.target);
    // 3. walls and roof (they face in: a camera outside looks straight through)
    var wk = 'pracwall:' + P1 + P2, wt = function (r) { return etex(wk, function () { return practiceWallCanvas(team); }, r, 1); };
    var wL = lambert({ map: wt(3), emissive: col('#2e2c34') }), wS = lambert({ map: wt(2), emissive: col('#2e2c34') });
    plane(rm, X * 2, H, wL, 0, H / 2, -Z); plane(rm, X * 2, H, wL, 0, H / 2, Z, 0, Math.PI);
    plane(rm, Z * 2, H, wS, X, H / 2, 0, 0, -Math.PI / 2); plane(rm, Z * 2, H, wS, -X, H / 2, 0, 0, Math.PI / 2);
    plane(rm, X * 2, Z * 2, lambert({ color: 0xa9a7b6, emissive: col('#26252e') }), 0, H, 0, Math.PI / 2);
    var steel = lambert({ color: 0x6d6b7c }), lampM = basic({ color: 0xffffff, fog: false });
    [-13, -6.5, 0, 6.5, 13].forEach(function (x) { box(rm, 0.18, 0.34, Z * 2, steel, x, H - 0.2, 0); });
    [-9.7, -3.2, 3.2, 9.7].forEach(function (x) { [-5.4, 0, 5.4].forEach(function (z) { box(rm, 2.2, 0.1, 0.5, lampM, x, H - 0.55, z); glow(rm, '#ffffff', 3.4, x, H - 0.6, z, 0.2); }); });
    // 4. high windows down the far side and the morning in them
    var wn = etex('pracwin', function () {
      var c = mk(60, 24), g = ctx(c), k; g.fillStyle = '#5b5968'; g.fillRect(0, 0, 60, 24);
      for (k = 0; k < 4; k++) { g.fillStyle = '#bfe2f7'; g.fillRect(2 + k * 14.5 | 0, 2, 13, 20); g.fillStyle = '#e6f5fd'; g.fillRect(2 + k * 14.5 | 0, 2, 13, 8); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect((4 + k * 14.5) | 0, 12 + k % 2 * 3, 7, 2); }
      return c;
    });
    [-11.6, -5.8, 5.8, 11.6].forEach(function (x) { plane(rm, 4.6, 1.8, basic({ map: wn, fog: false }), x, 6.5, -Z + 0.03); glow(rm, '#eaf6ff', 5, x, 6.4, -Z + 0.3, 0.16); });
    // 5. your team, everywhere you look
    logoPlane(rm, team, 2.7, 0, 5.7, -Z + 0.05, 0); logoPlane(rm, team, 3.0, X - 0.05, 5.9, 0, -Math.PI / 2, '#f0eef4');
    var word = function (txt) { return toTex(textCanvas(192, 20, P1, P2, txt, { size: 14 })); };
    var name = String(team.name || team.abbr || 'TEAM').toUpperCase();
    [[6.6, 'EVERY REP COUNTS'], [-6.6, name]].forEach(function (q) { var m = plane(rm, 5.6, 0.62, basic({ map: word(q[1]) }), X - 0.06, 5.1, q[0], 0, -Math.PI / 2); void m; });
    plane(rm, 7.4, 0.72, basic({ map: word(name + ' BASKETBALL') }), -6.0, 4.75, -Z + 0.05);
    plane(rm, 7.4, 0.72, basic({ map: word('EVERY REP COUNTS') }), 6.6, 4.75, -Z + 0.05);
    // 6. the baskets: glass boards on ceiling frames, no crowd padding in the way
    [1, -1].forEach(function (s) {
      var h = rm.hoops[s]; h.g.children.slice(0, 2).forEach(function (o) { o.visible = false; });
      h.g.children[2].visible = false; if (h.glow) h.glow.visible = false;
      [-0.62, 0.62].forEach(function (z) {
        var d1 = new T.Mesh(new T.BoxGeometry(0.09, H - 3.9, 0.09), steel); d1.position.set(s * 0.62, 3.9 + (H - 3.9) / 2, z); h.g.add(d1);
        var d2 = new T.Mesh(new T.BoxGeometry(3.6, 0.07, 0.07), steel); d2.position.set(s * 2.1, 5.3, z); d2.rotation.z = s * 0.82; h.g.add(d2);
      });
      var bar = new T.Mesh(new T.BoxGeometry(0.09, 0.09, 1.34), steel); bar.position.set(s * 0.55, 3.62, 0); h.g.add(bar);
      var pd = new T.Mesh(new T.BoxGeometry(0.08, 0.1, 1.84), lambert({ color: col(P1) })); pd.position.set(s * 0.38, 2.9, 0); h.g.add(pd);
    });
    // side baskets along both long walls: what makes it a practice gym and not a small arena
    var bt = etex('backboard', boardCanvas);
    [[-7.4, -1], [7.4, -1], [-7.4, 1], [7.4, 1]].forEach(function (q) {
      var n0 = rm.scene.children.length, z = q[1] * (Z - 0.75), b = plane(rm, 1.8, 1.05, basic({ map: bt, transparent: true, side: T.DoubleSide, color: 0xdfe6ee }), q[0], 3.45, z);
      if (q[1] > 0) b.rotation.y = Math.PI;
      box(rm, 0.1, 0.1, 0.75, steel, q[0], 3.7, q[1] * (Z - 0.38)); box(rm, 1.84, 0.1, 0.08, lambert({ color: col(P1) }), q[0], 2.9, z);
      var rg = new T.Mesh(new T.TorusGeometry(0.24, 0.03, 4, 12), basic({ color: 0xff6a3a })); rg.rotation.x = Math.PI / 2; add(rm, rg, q[0], RIM, z - q[1] * 0.3);
      var mine = rm.scene.children.slice(n0);   // out of the picture when the camera is right under it
      rm.tickers.push(function () { var ax = cam.position.x - q[0], az = cam.position.z - z, far = ax * ax + az * az > 30; mine.forEach(function (o) { o.visible = far; }); });
    });
    // 7. ball racks, a whiteboard, cones, water, a bench: the working end of a team
    var ballM = lambert({ color: 0xd8702a }), ballD = lambert({ color: 0xb4561c }), rack = lambert({ color: 0x33313f });
    [[9.2, -Z + 1.25], [-9.2, -Z + 1.25], [3.2, Z - 1.1]].forEach(function (q) {
      [-0.95, 0.95].forEach(function (d) { box(rm, 0.07, 1.25, 0.5, rack, q[0] + d, 0.62, q[1]); });
      [0.32, 0.72, 1.12].forEach(function (y, k) { box(rm, 1.9, 0.05, 0.46, rack, q[0], y - 0.12, q[1]); for (var j = 0; j < 6; j++) if ((j * 5 + k * 3 + (q[0] | 0)) % 7) add(rm, new T.Mesh(new T.SphereGeometry(0.135, 7, 6), (j + k) % 3 ? ballM : ballD), q[0] - 0.75 + j * 0.3, y + 0.04, q[1]); });
    });
    plane(rm, 2.5, 1.55, lambert({ map: etex('pracboard', practiceBoardCanvas), emissive: col('#2a2a30') }), 13.2, 1.75, -Z + 0.9);
    [-1.1, 1.1].forEach(function (d) { box(rm, 0.06, 2.5, 0.06, rack, 13.2 + d, 1.25, -Z + 0.86); });
    var coneM = lambert({ color: 0xff7a1a });
    [[4.2, -8.6], [5.0, -8.6], [5.8, -8.6], [15.4, 7.6], [15.4, 8.3]].forEach(function (q) { add(rm, new T.Mesh(new T.ConeGeometry(0.14, 0.34, 7), coneM), q[0], 0.17, q[1]); });
    box(rm, 4.2, 0.08, 0.42, lambert({ color: col(P1) }), -1.2, 0.46, -Z + 1.0); [-1.9, 1.9].forEach(function (d) { box(rm, 0.08, 0.44, 0.36, rack, -1.2 + d, 0.22, -Z + 1.0); });
    box(rm, 0.42, 0.52, 0.42, lambert({ color: 0xf08a2a }), 1.6, 0.72, -Z + 1.0); box(rm, 0.5, 0.46, 0.5, rack, 1.6, 0.23, -Z + 1.0); box(rm, 0.44, 0.08, 0.44, lambert({ color: 0xf4f4f6 }), 1.6, 1.02, -Z + 1.0);
    // 8. the arm pads (Shine's picture of a real workout): a long flat pad strapped over each forearm, white down the middle,
    // black round the edge, a black cuff at the wrist. One is up in your face, the other hangs low; both go up on a shot
    if (PR.stick) {
      var pdT = etex('armpad', function () {
        var c = mk(12, 48), g = ctx(c); g.fillStyle = '#16151c'; g.fillRect(0, 0, 12, 48);
        g.fillStyle = '#d6d8e0'; g.fillRect(2, 2, 8, 37); g.fillStyle = '#f6f6fa'; g.fillRect(3, 2, 3, 37); g.fillStyle = '#a9acba'; g.fillRect(9, 3, 1, 36);
        g.fillStyle = '#16151c'; g.fillRect(3, 13, 6, 2); g.fillRect(3, 24, 6, 2); g.fillStyle = P1; g.fillRect(3, 17, 6, 5);
        g.fillStyle = '#2a2933'; g.fillRect(1, 40, 10, 3); return c;
      });
      var padM = lambert({ map: pdT, emissive: col('#2c2b32') }), blk = lambert({ color: 0x16151c }), pads = [1, -1].map(function (sd) {
        var g = new T.Group(), m = new T.Mesh(new T.BoxGeometry(0.21, 1.02, 0.09), [blk, blk, blk, blk, padM, padM]); m.position.y = 0.6; g.add(m);
        var tip = new T.Mesh(new T.CylinderGeometry(0.105, 0.105, 0.09, 10), blk); tip.rotation.x = Math.PI / 2; tip.position.y = 1.11; g.add(tip);
        var cuff = new T.Mesh(new T.CylinderGeometry(0.075, 0.09, 0.22, 7), blk); g.add(cuff);
        rm.scene.add(g); return { g: g, sd: sd, a: new V3(), d: new V3(0, 1, 0) };
      });
      rm.practice.pads = pads;
      var up_ = new V3(), fw = new V3(), X_ = new V3(), M4 = new T.Matrix4(), kk = 0;
      rm.tickers.push(function (dt) {
        pads.forEach(function (q) { q.g.visible = !co.hidden && !!rm.match; }); if (co.hidden || !rm.match) return;
        var hi = /block|contest|shoot|jump/.test(String(co.pose || '')) || co.y > 0.05 ? 1 : 0, dx = me.x - co.x, dz = me.z - co.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
        kk += (hi - kk) * Math.min(1, dt * 12); dx /= d; dz /= d;
        pads.forEach(function (q) {
          var hiArm = q.sd > 0, sw = Math.sin(now * 4.4 + (hiArm ? 0 : 2)) * 0.09 * (1 - kk), sx = -dz * q.sd, sz = dx * q.sd;   // out to his side
          var f = hiArm ? lerp(0.62, 0.3, kk) : lerp(0.34, 0.34, kk), o = hiArm ? 0.12 + sw : lerp(0.62, 0.22, kk) + sw, u = hiArm ? lerp(0.78, 0.95, kk) : lerp(-0.62, 0.92, kk);
          q.d.set(dx * f + sx * o, u, dz * f + sz * o).normalize();
          q.a.set(co.x + sx * 0.3 + dx * 0.2, co.y + (hiArm ? lerp(1.2, 1.36, kk) : lerp(0.96, 1.34, kk)), co.z + sz * 0.3 + dz * 0.2);
          fw.set(dx, 0, dz).addScaledVector(q.d, -(dx * q.d.x + dz * q.d.z)).normalize(); X_.crossVectors(q.d, fw).normalize(); up_.copy(q.d);
          M4.makeBasis(X_, up_, fw); q.g.quaternion.setFromRotationMatrix(M4); q.g.position.copy(q.a);
        });
      });
    }
    rm.camMode = 'behind';
  }

  function buildArena() {
    var rm = newRoom('arena', 0x07060f, 0x120e26, 16, 42);
    rm.fov = 40; rm.hfov = 56; rm.sway = 0; rm.reflect = true; rm.camK = 3.2; rm.flash = 0;
    var team = opts.host || opts.team || DEF.team, opp = opts.opp || DEF.opp, kit = opts.kit || DEF.kit;   // v98 host: whose building it is, when it isn't yours (the floor, the lights, the banners)
    var okit = opts.oppKit || { primary: opp.primary, secondary: opp.secondary, number: 0 };
    var CG = opts.college && opts.college.home && opts.college.away ? opts.college : null;   // v18: a college championship crowd
    rm.fanSets = []; rm.fanSigns = []; rm.fanFlags = []; rm.crowdCtl = { t: 0, hype: 0.6, hs: 0.6, burst: 0, rate: 1 };
    rm.renderer = { clear: 0x05040b };
    // floor: glossy, slightly transparent so the mirrored billboards below read as reflections
    var plain = opts.gym || opts.street || opts.practice, BW = !CG && !plain && window.HR.Bowl && window.HR.Pregame && window.HR.Pregame.crowd;   // v118 the walk-in's building round the court; the flashbacks and the gyms bring their own
    var ct = etex('court:' + JSON.stringify([team.abbr, team.city, team.name, team.primary, team.secondary, team.emblem]), function () { return courtCanvas(team); });
    if (ct && !ct.generateMipmaps) { ct.generateMipmaps = true; ct.minFilter = T.LinearMipmapLinearFilter; ct.magFilter = T.LinearFilter; ct.anisotropy = 4; ct.needsUpdate = true; }   // inch-wide boards: they have to melt together far away, not shimmer
    var floor = plane(rm, 36, 22, phong({ map: ct, color: BW ? 0xc8bfb8 : ct ? 0xe6dcd8 : col('#d9893b'), shininess: 90, specular: BW ? 0x100d0a : 0x1c1712, transparent: true, opacity: 0.82 }), 0, 0, 0, -Math.PI / 2);
    floor.renderOrder = -1;
    if (!BW) plane(rm, 120, 40, phong({ color: 0x17122a, shininess: 30 }), 0, 0, 31, -Math.PI / 2);
    var ledT2 = etex('led2:' + team.primary, function () { return ledCanvas(team.secondary || '#ffd23f', team.primary || '#ff5a4e'); }, 10, 1);
    var tbl = box(rm, 16, 0.8, 0.7, [lambert({ color: 0x1a1630 }), lambert({ color: 0x1a1630 }), lambert({ color: 0x2a2650 }), lambert({ color: 0x1a1630 }), basic({ map: ledT2, color: ledT2 ? 0xffffff : col(team.primary) }), lambert({ color: 0x1a1630 })], 0, 0.43, 9.6);
    logoPlane(rm, team, 0.7, 0, 0.45, 9.96, 0);
    // stands
    var crowdT = stex('crowd', {}, 7, 4), crowdT2 = stex('crowd', {}, 4, 4);
    var ledT = etex('led:' + team.primary + opp.primary, function () { return ledCanvas(team.primary || '#ff5a4e', team.secondary || '#ffd23f'); }, 12, 1);
    var mats = { crowd: [], led: basic({ map: ledT, color: ledT ? 0xffffff : col(team.primary) }), strip: basic({ color: col(team.secondary || '#ffd23f') }) };
    if (CG) {
      var FA = fanAtlas(CG), hm = CG.home, aw = CG.away, hs2 = hm.secondary || '#f4f1ff';
      var ttl = toTex(textCanvas(512, 24, '#0a0f24', '#ffe27a', String(CG.title || 'NATIONAL CHAMPIONSHIP').toUpperCase(), { repeat: 3, edge: '#c9a13a', size: 17 }));
      var sign = function (tx, bg, fg) { return toTex(textCanvas(48, 24, bg, fg, tx, { size: tx.indexOf('\n') >= 0 ? 10 : 13, edge: fg, box: true })); };
      var signs = [sign('GO\n' + hm.abbr, '#f4f1ff', hm.primary), sign('BEAT\n' + aw.abbr, hm.primary, hs2), sign(hm.abbr + ' #1', hs2, hm.primary), sign('OUR\nYEAR', '#f4f1ff', '#1a1630'),
        sign('WE\nBELIEVE', hm.primary, '#f4f1ff'), sign('HI MOM', '#ffd23f', '#1a1630')];
      buildStand(rm, 46, 0, -10, 0, crowdT, mats, { atlas: FA, mats: mats, title: ttl, sect: function (x) { return x > 6 ? 1 : x < -9 ? 2 : 3; } });
      buildStand(rm, 26, 17.5, 0, -Math.PI / 2, crowdT2, mats, { atlas: FA, mats: mats, title: ttl, signs: signs, sect: function () { return 0; } });   // behind your basket: the student section
      buildStand(rm, 26, -17.5, 0, Math.PI / 2, crowdT2, mats, { atlas: FA, mats: mats, title: ttl, sect: function () { return 2; } });
      buildStand(rm, 46, 0, 13.4, Math.PI, crowdT, mats, { atlas: FA, mats: mats, sect: function (x) { return x < -4 ? 1 : x > 10 ? 2 : 3; } });       // the near side (behind the broadcast angle)
      // two big flags at the front of the student section
      var flagT = toTex((function () { var c = textCanvas(64, 40, hm.primary, hs2, hm.abbr, { size: 22 }), g = c.getContext('2d'); g.fillStyle = hs2; g.fillRect(0, 0, 64, 4); g.fillRect(0, 36, 64, 4); return c; })());
      [-8.5, 8.5].forEach(function (fz, fi) {
        var grp = new T.Group(); grp.position.set(16.9, 1.2, fz); rm.scene.add(grp);
        var pole = new T.Mesh(new T.BoxGeometry(0.07, 4.6, 0.07), basic({ color: 0xd8d4e8 })); pole.position.y = 2.3; grp.add(pole);
        var fg = new T.PlaneGeometry(2.8, 1.75, 10, 1); fg.translate(1.4, 0, 0);
        var fm = new T.Mesh(fg, basic({ map: flagT, side: T.DoubleSide })); fm.position.y = 3.7; fm.rotation.y = Math.PI / 2 * (fi ? 1 : -1) + Math.PI / 2; grp.add(fm);
        var u = []; for (var q = 0; q < fg.attributes.position.count; q++) u.push(fg.attributes.position.getX(q) / 2.8);
        rm.fanFlags.push({ geo: fg, u: u, grp: grp, ph: fi * 2.1 });
      });
      // a building you can see the top of: thinner haze, end walls, a light rig and the tournament's banners over each end
      rm.scene.fog.near = 24; rm.scene.fog.far = 84;
      [1, -1].forEach(function (sx) {
        plane(rm, 60, 34, basic({ color: 0x0b0920, side: T.DoubleSide }), sx * 30, 15, 0, 0, -sx * Math.PI / 2);
        [-10, -5, 0, 5, 10].forEach(function (z) { glow(rm, '#fff3dc', 2.6, sx * 23.5, 16.2, z, 0.85); glow(rm, '#fff3dc', 6.5, sx * 23.5, 16.2, z, 0.1); });
        var bt = [[sx > 0 ? hm.primary : aw.primary, (sx > 0 ? hm.abbr : aw.abbr)], ['#c9a13a', CG.endText || 'NATIONAL FINAL'], [sx > 0 ? hm.primary : aw.primary, 'CHAMPIONS?']];
        bt.forEach(function (b, i) {
          var t = stex('banner', { color: b[0], text: b[1] });
          var m = plane(rm, 2.5, 5, t ? basic({ map: t, alphaTest: 0.5, side: T.DoubleSide, color: 0xc8c0e4 }) : basic({ color: col(b[0]), side: T.DoubleSide }), sx * 28.6, 15.4, (i - 1) * 7.5, 0, -sx * Math.PI / 2);
        });
      });
      plane(rm, 80, 34, basic({ color: 0x0b0920, side: T.DoubleSide }), 0, 15, 25.5, 0, Math.PI);
      [-15, -5, 5, 15].forEach(function (x) { glow(rm, '#fff3dc', 2.4, x, 16.2, 19.5, 0.8); });
    } else if (BW) {   // v118 (Shine: "make the crowd look like how it looks in the walkout"): the same stands and people, bowl.js
      rm.scene.fog.near = 60; rm.scene.fog.far = 160;
      rm.homeSide = opts.host && opts.team && opts.host.abbr !== opts.team.abbr ? 1 : 0;   // whose building: 0 yours, 1 theirs
      rm.bowl = window.HR.Bowl.build({ host: team, guest: rm.homeSide ? opts.team : opp }); add(rm, rm.bowl.g);
    } else if (!plain) {
    buildStand(rm, 46, 0, -10, 0, crowdT, mats);
    buildStand(rm, 26, 17.5, 0, -Math.PI / 2, crowdT2, mats);
    buildStand(rm, 26, -17.5, 0, Math.PI / 2, crowdT2, mats);
    }
    rm.crowdTex = [crowdT, crowdT2]; rm.crowdMats = mats.crowd;
    // far wall, rafters, banners
    if (!BW) plane(rm, 80, 30, basic({ color: 0x0a0818 }), 0, 15, -24);
    var bn = [['#ff5a4e', '1998'], [team.primary, 'CHAMP'], ['#ffd23f', '2009'], [team.secondary, '2016'], ['#2ec4b6', '2021'], [team.primary, 'RETIRED']];
    if (CG && CG.banners) bn = CG.banners;   // v20: a flashback can hang its own (the high school state final)
    else if (CG) bn = [[CG.home.primary, CG.home.abbr + ' CONF CHAMPS'], [CG.away.primary, CG.away.abbr + ' CONF CHAMPS'], ['#1a2a6b', 'FINAL FOUR'], ['#c9a13a', 'TITLE GAME'], [CG.home.primary, 'SWEET 16 ' + CG.home.abbr], [CG.away.primary, 'ELITE EIGHT ' + CG.away.abbr]];
    bn.forEach(function (b, i) {
      var t = stex('banner', { color: b[0], text: b[1] });
      var m = plane(rm, 1.8, 3.6, t ? basic({ map: t, alphaTest: 0.5, side: T.DoubleSide, color: 0xb8b0d8 }) : basic({ color: col(b[0]) }), -11 + i * 4.4, 14.3, -18.5);
      m.rotation.y = Math.sin(i) * 0.05;
    });
    if (!BW) {
    // scoreboard
    var sbT = stex('scoreboard', {});
    var sbFace = sbT ? basic({ map: sbT }) : basic({ color: 0x223 });
    var sbDark = lambert({ color: 0x15122a });
    var sb = box(rm, 3.2, 1.8, 3.2, [sbFace, sbFace, sbDark, sbDark, sbFace, sbFace], 0, 11.00, -1);
    box(rm, 3.5, 0.2, 3.5, basic({ color: col(team.primary) }), 0, 10.00, -1);
    box(rm, 3.5, 0.14, 3.5, basic({ color: col(team.secondary || '#ffd23f') }), 0, 11.95, -1);
    box(rm, 2.2, 0.7, 2.2, sbDark, 0, 12.40, -1);
    glow(rm, team.primary, 6, 0, 10.80, -1, 0.3);
    var lineG = new T.BufferGeometry().setFromPoints([new V3(-1, 12.7, -2), new V3(-2.5, 20, -3.5), new V3(1, 12.7, -2), new V3(2.5, 20, -3.5), new V3(-1, 12.7, 0), new V3(-2.5, 20, 1.5), new V3(1, 12.7, 0), new V3(2.5, 20, 1.5)]);
    add(rm, new T.LineSegments(lineG, new T.LineBasicMaterial({ color: 0x2a2650 })));
    }
    // lights: ceiling fixtures with beams, real spotlights, coloured rims
    rm.scene.add(new T.HemisphereLight(0x6a64b0, 0x1a1020, 0.65));
    [-8, 0, 8].forEach(function (x) {
      var sl = new T.SpotLight(0xfff2e6, 1.25, 40, 0.55, 0.7, 1); sl.position.set(x, 16, 5); sl.target.position.set(x * 0.9, 0, 0);
      rm.scene.add(sl); rm.scene.add(sl.target);
    });
    var fixtures = [-12, -6, 6, 12];
    if (!BW) fixtures.forEach(function (x) {
      glow(rm, '#fff3dc', 2.2, x, 15.5, -3, 0.9); glow(rm, '#fff3dc', 2.2, x, 15.5, 4, 0.9);
      var c1 = cone(rm, '#ffeccc', 0.4, 3.4, 15.5, x, 15.5, -3, 0.05); c1.rotation.x = 0.15;
    });
    // mirror glows in the glossy floor
    fixtures.forEach(function (x) { glow(rm, '#fff3dc', 2.6, x, -15.5, -3, 0.5); });
    glow(rm, team.primary, 5, 0, -9.2, -1, 0.25);
    add(rm, new T.PointLight(col(team.primary).getHex(), BW ? 0.5 : 1.6, 26, 1), -15, 5, -6);
    add(rm, new T.PointLight(col(opp.primary).getHex(), BW ? 0.5 : 1.6, 26, 1), 15, 5, -6);
    // camera flash sparkles in the stands
    var N = BW ? 0 : 110, fp = new Float32Array(N * 3), fc = new Float32Array(N * 3);
    for (var i = 0; i < N; i++) {
      var t = Math.random(), side = i % 4;
      if (side < 2) { fp[i * 3] = rnd(-21, 21); fp[i * 3 + 1] = 1.6 + t * 8.6; fp[i * 3 + 2] = -10.2 - t * 9.2; }
      else { var sx = side === 2 ? 1 : -1; fp[i * 3] = sx * (17.7 + t * 9.2); fp[i * 3 + 1] = 1.6 + t * 8.6; fp[i * 3 + 2] = rnd(-11, 11); }
    }
    var fgeo = new T.BufferGeometry(); fgeo.setAttribute('position', new T.BufferAttribute(fp, 3)); fgeo.setAttribute('color', new T.BufferAttribute(fc, 3));
    add(rm, new T.Points(fgeo, new T.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })));
    // hoops
    rm.hoops = { 1: buildHoop(rm, 1, team), '-1': buildHoop(rm, -1, team) };
    // sideline people: coaches + ref
    new Actor(rm, figSrc('coach', 2), { x: 3.5, z: -8.6, emissive: '#2a2640', noFlip: true });
    var hc = opts.coach && opts.coach.look && typeof opts.coach.look === 'object' ? opts.coach.look : null;   // your coach on the home bench when known
    new Actor(rm, figSrc('coach', hc || 9), { x: -3.5, z: -8.6, emissive: '#2a2640', noFlip: true, look: hc });
    rm.ref = new Actor(rm, figSrc('ref', 1), { x: 0, z: -7.9, noFlip: true });
    if (!CG) courtRows(rm, opts.team || DEF.team, kit, okit);   // v47 the benches and the courtside rows
    // players: exact lineups (session.lineups) when given, npc() fallback per missing slot.
    // us[0] = YOU; them[i] is matched to us[i] by position (formation() puts them[i] on us[i]).
    rm.us = []; rm.them = [];
    var nums = [4, 11, 15, 34, 8, 1, 21, 33, 9, 12], LU = lineupsFor(opts.lineups);
    rm.noMe = !!LU.noMe;
    if (rm.noMe) rm.us.push(lineupActor(rm, LU.us[0], kit, 100, nums[0]));
    else { rm.us.push(heroActor(rm, { x: -2, z: 2 })); rm.us[0].entry = LU.us[0] || { id: 'me', isMe: true }; }
    for (i = 1; i < 5; i++) rm.us.push(lineupActor(rm, LU.us[i], kit, 100 + i * 7, nums[i]));
    for (i = 0; i < 5; i++) rm.them.push(lineupActor(rm, LU.them[i], okit, 300 + i * 13, nums[5 + i]));
    // ball
    var bc = sp('ball', []), btx = bc ? etex('ballTex', function () { return bc; }) : null;
    var bmat = btx ? basic({ map: btx, alphaTest: 0.5, side: T.DoubleSide }) : basic({ color: 0xe8772e, side: T.DoubleSide });
    var bg = new T.PlaneGeometry(BALL_S, BALL_S);
    var ball = rm.ball = { p: new V3(0, BR, 0), v: new V3(), holder: null, fl: null, loose: false, spin: 0 };
    ball.mesh = add(rm, new T.Mesh(bg, bmat)); ball.refl = add(rm, new T.Mesh(bg, bmat)); rm.bbs.push(ball.mesh, ball.refl);
    ball.shadow = blob(rm, 0.45);
    // YOU marker: bobbing arrow + floor ring
    var mk1 = rm.marker = add(rm, new T.Mesh(new T.PlaneGeometry(0.55, 0.5), basic({ map: arrowTex(), alphaTest: 0.5, depthTest: false, fog: false })));
    mk1.renderOrder = 10; rm.bbs.push(mk1);
    var ring = rm.ring = add(rm, new T.Mesh(new T.RingGeometry(0.42, 0.52, 16), basic({ color: 0xffd23f, transparent: true, opacity: 0.7, depthWrite: false })));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 3;
    // v50 MyCareer play: the man you're guarding (a red ring), and the flames when you're on fire
    var mring = rm.manRing = add(rm, new T.Mesh(new T.RingGeometry(0.4, 0.5, 16), basic({ color: 0xff5a4e, transparent: true, opacity: 0.6, depthWrite: false })));
    mring.rotation.x = -Math.PI / 2; mring.renderOrder = 3; mring.visible = false;
    // v68 the ball in your hands: a white ring round your feet, and a red patch of floor where the man guarding you is on you
    var hring = rm.handRing = add(rm, new T.Mesh(new T.RingGeometry(0.66, 0.74, 28), basic({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false })));
    hring.rotation.x = -Math.PI / 2; hring.renderOrder = 3; hring.visible = false;
    var gpatch = rm.guardPatch = new T.Group(); add(rm, gpatch); gpatch.visible = false;
    var gpA = new T.Mesh(new T.CircleGeometry(0.56, 24), basic({ color: 0xff5a5f, transparent: true, opacity: 0.45, depthWrite: false })), gpB = new T.Mesh(new T.RingGeometry(0.54, 0.61, 24), basic({ color: 0xe5313d, transparent: true, opacity: 0.9, depthWrite: false }));
    [gpA, gpB].forEach(function (q) { q.rotation.x = -Math.PI / 2; q.renderOrder = 3; gpatch.add(q); });
    var fireG = rm.fireGlow = glow(rm, '#ff7a1a', 1.6, 0, 0.6, 0, 0); fireG.visible = false;
    // v54 the play: an arrow on the floor from you to where the play wants you, and a circle on the spot
    var PG_C = 0x3ff0dc, pgMat = basic({ color: PG_C, transparent: true, opacity: 0.95, depthWrite: false }), pgOut = basic({ color: 0x0a0918, transparent: true, opacity: 0.75, depthWrite: false });
    var pga = rm.playArrow = new T.Group(); add(rm, pga); pga.visible = false;
    var pgPart = function (geo, mat, ro) { var me = new T.Mesh(geo, mat); me.renderOrder = ro; pga.add(me); return me; };
    var shaftG = function (w) { var q = new T.PlaneGeometry(1, w); q.rotateX(-Math.PI / 2); q.translate(0.5, 0, 0); return q; };
    var headG = function (L, w, o) { var hs = new T.Shape(); hs.moveTo(-o, w + o); hs.lineTo(L + o * 1.6, 0); hs.lineTo(-o, -w - o); hs.lineTo(-o, w + o); var q = new T.ShapeGeometry(hs); q.rotateX(-Math.PI / 2); return q; };
    var pgSo = pgPart(shaftG(0.46), pgOut, 4), pgHo = pgPart(headG(1, 0.62, 0.1), pgOut, 4);   // a dark edge so it reads on any floor
    var pgS = pgPart(shaftG(0.3), pgMat, 5), pgH = pgPart(headG(1, 0.62, 0), pgMat, 5);
    var pgr = rm.playRing = add(rm, new T.Mesh(new T.RingGeometry(0.6, 0.86, 28), basic({ color: PG_C, transparent: true, opacity: 0.9, depthWrite: false })));
    pgr.rotation.x = -Math.PI / 2; pgr.renderOrder = 5; pgr.visible = false;
    var pgd = add(rm, new T.Mesh(new T.CircleGeometry(0.95, 28), basic({ color: 0x0a0918, transparent: true, opacity: 0.45, depthWrite: false })));
    pgd.rotation.x = -Math.PI / 2; pgd.renderOrder = 3; pgd.visible = false;
    // per-frame arena life
    rm.jobs = [];
    rm.tickers.push(function (dt) {
      if (rm.jobs.length) { var due = rm.jobs.filter(function (j) { return j.t <= now; }); rm.jobs = rm.jobs.filter(function (j) { return j.t > now; }); due.forEach(function (j) { j.fn(); }); }
      // crowd + LED + sparkles
      rm.flash = Math.max(0, rm.flash - dt * 0.9);
      var f = rm.flash, b = 0.5 + f * 0.8;
      rm.crowdMats.forEach(function (m) { var k = b * m.userData.base; m.color.setRGB(k, k, k * (m.userData.base > 1.2 ? 1.12 : 1.4)); });
      if (rm.fanSets.length) fansTick(rm, dt);
      var hop = f > 0.15 ? (Math.floor(now * 10) % 2) / 64 : 0;
      rm.crowdTex.forEach(function (t) { if (t) t.offset.y = hop; });
      if (ledT) ledT.offset.x = (ledT.offset.x + dt * (0.15 + f * 1.2)) % 1;
      if (ledT2) ledT2.offset.x = (ledT2.offset.x - dt * (0.1 + f)) % 1;
      var rate = 0.006 + f * 0.22;
      for (var k = 0; k < N; k++) { var on = Math.random() < rate ? 1 : 0; fc[k * 3] = fc[k * 3 + 1] = fc[k * 3 + 2] = on; }
      if (N) fgeo.attributes.color.needsUpdate = true;
      if (rm.bowl) bowlTick(rm, dt);
      // hoops: net swish + rim wobble
      [1, -1].forEach(function (s) {
        var h = rm.hoops[s], e = now - h.swT, w = now - h.wbT;
        h.net.scale.set(1, 1, 1);
        if (e < 0.6) { var a = Math.exp(-e * 6); h.net.scale.set(1 - 0.25 * a, 1 + 0.45 * a * Math.abs(Math.cos(e * 18)), 1 - 0.25 * a); }
        h.rimG.rotation.z = w < 0.8 ? h.wbA * Math.sin(w * 38) * Math.exp(-w * 5) : 0;
        // v94 a man hanging on it: the front of the rim gives under him, bobs as his legs swing, and springs back when he drops
        var hg = now - h.hgT, hd = h.hgD || 0.4, hb = 0;
        if (hg < hd) hb = Math.min(1, hg / 0.09) * (0.17 + 0.035 * Math.cos(hg * 12)); else if (hg < hd + 0.7) hb = -0.12 * Math.sin((hg - hd) * 34) * Math.exp(-(hg - hd) * 7) + 0.17 * Math.exp(-(hg - hd) * 26);
        if (hb) h.rimG.rotation.z = (hg < hd ? h.rimG.rotation.z * 0.35 : h.rimG.rotation.z) + s * hb;
        h.rimG.position.y = RIM - Math.max(0, hb) * 0.26;
        h.glow.material.opacity = 0.3 + (e < 0.6 ? Math.exp(-e * 5) * 0.8 : 0);
      });
      // ball
      var you = rm.us[0];
      if (rm.match) {
        var MB = rm.match.ball, MH = MB.holder;
        ball.holder = null; ball.fl = null; ball.loose = false;
        var MP_ = rm.mBall || MB; ball.p.set(MP_.x, Math.max(BR, MP_.y), MP_.z);
        ball.mesh.visible = ball.refl.visible = !(MH && rm.match.ballInSprite(MH) && spritesOK()) && !rm.mBallIn && !(rm.match.contest && !MH);   // v65 the contest draws its own balls
        if (MB.st === 'shot' || MB.st === 'pass') ball.spin += dt * 12; else if (MB.st === 'loose') ball.spin += dt * 6;
        if (rm.haloK || rm.halo) {   // v18: a light caught behind the ball (the shot that hangs in the tutorial flashback)
          var hl = rm.halo || (rm.halo = glow(rm, '#ffe9c4', 1, 0, 0, 0, 0)), hk = rm.haloK || 0;
          hl.material.opacity += (hk * 0.5 - hl.material.opacity) * 0.07; hl.visible = hl.material.opacity > 0.01;
          var hv = ball.p.clone().sub(cam.position).normalize(), hsz = 1.5 + 0.12 * Math.sin(now * 2.3);
          hl.position.copy(ball.p).addScaledVector(hv, 0.5); hl.scale.set(hsz, hsz, 1);
        }
      } else if (ball.holder) {
        var hp = handPos(rm, ball.holder); ball.p.copy(hp);
        var hidden = spritesOK() && BALL_POSES[baseP(ball.holder.pose)];
        ball.mesh.visible = ball.refl.visible = !hidden;
      } else {
        ball.mesh.visible = ball.refl.visible = true;
        if (ball.fl) {
          var fl = ball.fl, e2 = (now - fl.t0) / fl.T;
          if (e2 >= 1) { ball.p.copy(fl.b); ball.fl = null; }
          else {
            ball.p.lerpVectors(fl.a, fl.b, e2);
            ball.p.y = lerp(fl.a.y, fl.b.y, e2) + 4 * e2 * (1 - e2) * Math.max(0, fl.h - (fl.a.y + fl.b.y) / 2);
          }
          ball.spin += dt * 12;
        } else if (ball.loose) {
          ball.v.y -= 14 * dt; ball.p.addScaledVector(ball.v, dt);
          if (ball.p.y < BR) { ball.p.y = BR; ball.v.y = Math.abs(ball.v.y) * 0.6; ball.v.x *= 0.85; ball.v.z *= 0.85; if (ball.v.y < 0.7) ball.v.y = 0; }
          if (Math.abs(ball.p.x) > 16) { ball.p.x = 16 * Math.sign(ball.p.x); ball.v.x *= -0.5; }
          if (Math.abs(ball.p.z) > 9) { ball.p.z = 9 * Math.sign(ball.p.z); ball.v.z *= -0.5; }
          ball.spin += dt * ball.v.length() * 3;
        }
      }
      ball.mesh.position.copy(ball.p); ball.mesh.userData.spin = ball.spin;
      ball.refl.position.set(ball.p.x, -ball.p.y, ball.p.z); ball.refl.userData.spin = -ball.spin;
      ball.shadow.position.set(ball.p.x, 0.016, ball.p.z);
      var bk = clamp(1 - ball.p.y * 0.12, 0.3, 1); ball.shadow.scale.set(0.45 * bk, 1, 0.45 * bk);
      ball.shadow.visible = ball.mesh.visible;
      // v10: defenders shadow their man (between him and the rim) while the ball is brought up
      if (rm.markOn && rm.marks) rm.marks.forEach(function (m) {
        var a = m.a, d = m.d; if (!a || !d || (d.ov && d.ov.pose !== 'defend')) return;
        var hx = m.s * HX, vx = hx - a.x, vz = -a.z, L = Math.sqrt(vx * vx + vz * vz) || 1, g = Math.min(m.gap, L * 0.6);
        d.tx = a.x + vx / L * g; d.tz = a.z + vz / L * g + 0.1; d.speed = m.sp || 7.5; d.lookX = a.x; d.idle = 'defend';
      });
      // ref drifts with play, YOU marker
      rm.ref.tx = clamp(ball.p.x * 0.7, -11, 11); rm.ref.speed = 4;
      mk1.visible = ring.visible = !rm.noMe && !rm.hideMark && !(rm.match && rm.foulCam && !rm.foulCam.isMe);
      mk1.position.set(you.x, you.y, you.z).addScaledVector(rm.camUp, you.h + 0.3 + Math.abs(Math.sin(now * 4)) * 0.12);
      ring.position.set(you.x, 0.02, you.z); ring.material.opacity = 0.45 + Math.sin(now * 5) * 0.2;
      var MC = rm.match && rm.match.mc ? rm.match.mcView() : null, onF = !!(MC && MC.on);
      ring.material.color.setHex(onF ? 0xff6a1a : 0xffd23f);
      if (onF) { var fs = 1.5 + Math.sin(now * 9) * 0.18 + Math.sin(now * 23) * 0.08; fireG.position.set(you.x, 0.75 + you.y, you.z); fireG.scale.set(fs, fs * 1.5, 1); fireG.material.opacity = 0.42 + Math.sin(now * 13) * 0.1; }
      fireG.visible = onF && !rm.hideMark;
      var mm = MC && MC.man && rm.match.off && rm.match.off.team !== rm.match.me.team && (rm.match.phase === 'live' || rm.match.phase === 'inbound') ? MC.man : null;
      mring.visible = !!mm && !rm.hideMark;
      if (mm) { mring.position.set(mm.x, 0.021, mm.z); mring.material.opacity = 0.4 + Math.sin(now * 6) * 0.15; }
      var GV = MC && rm.match.guardView && !rm.hideMark ? rm.match.guardView() : null;
      hring.visible = !!GV; if (GV) { ring.visible = false; hring.position.set(you.x, 0.022, you.z); hring.material.color.setHex(onF ? 0xff6a1a : 0xffffff); }
      gpatch.visible = !!(GV && GV.d && !GV.free);
      if (gpatch.visible) {                                               // on the floor between you, and bigger the tighter he is
        var gx = GV.d.x - you.x, gz = GV.d.z - you.z, gl = Math.sqrt(gx * gx + gz * gz) || 1, gk = clamp((3 - gl) / 1.8, 0, 1), gs = 0.7 + 0.45 * gk;
        gpatch.position.set(you.x + gx / gl * Math.max(0.85, gl - 0.35), 0.024, you.z + gz / gl * Math.max(0.85, gl - 0.35)); gpatch.scale.set(gs, 1, gs);
        gpA.material.opacity = 0.25 + 0.3 * gk;
      }
      var PG = MC && rm.match.playGuide && !rm.hideMark ? rm.match.playGuide() : null;
      pga.visible = pgr.visible = pgd.visible = !!PG;
      if (PG) {
        var pdx = PG.x - you.x, pdz = PG.z - you.z, pL = Math.sqrt(pdx * pdx + pdz * pdz) || 1, gap = 0.62, end = Math.max(gap + 0.1, pL - 0.7);
        pga.position.set(you.x, 0.03, you.z); pga.rotation.y = Math.atan2(-pdz, pdx);
        var hl = Math.min(0.95, (end - gap) * 0.6), sl = Math.max(0.01, end - gap - hl);
        pgS.position.x = pgSo.position.x = gap; pgS.scale.x = sl; pgSo.scale.x = sl + 0.05;
        pgH.position.x = pgHo.position.x = end - hl; pgH.scale.set(hl, 1, Math.min(1, hl / 0.6)); pgHo.scale.copy(pgH.scale);
        var pulse = 1 + Math.sin(now * 6) * 0.08;
        pgr.position.set(PG.x, 0.031, PG.z); pgr.scale.set(pulse, pulse, 1); pgd.position.set(PG.x, 0.029, PG.z);
        pgMat.opacity = 0.7 + Math.sin(now * 6) * 0.15;
      }
    });
    if (opts.gym) gymDress(rm, floor);   // v19: the La Liga flashback's school gym
    if (opts.street) { try { streetDress(rm, floor); } catch (e) { if (window.console) console.warn('HR.Scene street', e); } }   // v48: the 1v1 at the park
    if (opts.practice) { try { practiceDress(rm, floor); } catch (e) { if (window.console) console.warn('HR.Scene practice', e); } }   // v77: the practice gym
    if (opts.car) { try { carDress(rm); } catch (e) { rm.car = null; if (window.console) console.warn('HR.Scene car', e); } }   // v20: the Chosen One flashback's car
    rm.actions = arenaActions(rm);
    rm.camMode = camPref; rm.atk = 1; rm.marks = []; rm.markOn = false;
    formation(rm, 'us', 1, 'snap', 0);
    give(rm, rm.us[1]);
    camWide(rm, 1, true);
    if (rm.camMode === 'behind') { followGoal(rm, true); }
    return rm;
  }

  // v118 the building follows the game: who has the ball, how close it is, how late it is. Then it settles
  function bowlTick(rm, dt) {
    var M = rm.match, k = 0.1, W = rm.homeSide || 0;
    if (M && M.score && !M.warm && !M.contest) {
      var q = M.quarter || 1, late = q >= 4 ? clamp(1 - (M.clock || 0) / ((M.qlen || 720) * 0.3), 0, 1) : 0, close = clamp(1 - Math.abs(M.score[0] - M.score[1]) / 12, 0, 1);
      k = 0.1 + 0.16 * close * (q / 4) + 0.6 * late * close + (M.off && M.phase === 'live' && M.off.team !== W ? 0.05 + 0.12 * late : 0);
      rm.bowl.score(M.score[W] || 0, M.score[1 - W] || 0, q > 4 ? 'OT' : 'Q' + q);
    }
    if (rm.crowdCtl.burst > 0) { rm.bowl.cheer(Math.min(1, rm.crowdCtl.burst), 1); rm.crowdCtl.burst = 0; }
    rm.bowl.idle(k); rm.bowl.tick(dt, cam);
  }
  function bowlEvent(rm, type, o) {
    var B = rm.bowl, W = rm.homeSide || 0, ours = o.team === W, M = rm.match, late = M && M.quarter >= 4 && M.clock < (M.qlen || 720) * 0.2 ? 0.2 : 0;
    if (type === 'score') {
      var big = o.poster ? 1 : o.kind === 'dunk' ? 0.8 : o.three ? 0.72 : o.and1 ? 0.7 : o.kind === 'ft' ? 0.18 : 0.42;
      if (M && M.contest) { B.cheer(o.pts > 1 ? 0.7 : 0.4, 0); return; }   // the three-point contest: a make every other second
      B.cheer(ours ? big + late : big * 0.16, ours && big > 0.6 ? big : 0);
      if (ours && big > 0.65) B.say(o.poster ? ['POSTER!', 'OH MY!'] : o.kind === 'dunk' ? ['SLAM DUNK', 'BOOM!'] : o.three ? ['FOR THREE!', 'SPLASH'] : ['AND ONE!', 'COUNT IT'], 3.2);
    } else if (type === 'block' || type === 'steal' || type === 'ankles') B.cheer(ours ? (type === 'steal' ? 0.45 : 0.72) + late : 0.1, ours && type !== 'steal' ? 0.6 : 0);
    else if (type === 'buzzer') B.cheer(o.final ? 1 : 0.4, 1);
  }
  function posIdx(e) { var v = e && POS_I[String(e.pos || '').toUpperCase()]; return v == null ? 2 : v; }
  // -> { us:[5], them:[5] } entries or null; us[0] is the isMe entry (or null), them ordered to match us by position
  function lineupsFor(lu) {
    var out = { us: [null, null, null, null, null], them: [null, null, null, null, null] };
    try {
      if (!lu || typeof lu !== 'object') return out;
      var us = (Array.isArray(lu.us) ? lu.us : []).filter(function (e) { return e && typeof e === 'object'; });
      var th = (Array.isArray(lu.them) ? lu.them : []).filter(function (e) { return e && typeof e === 'object'; }).slice(0, 5);
      var me = us.filter(function (e) { return e.isMe; })[0] || null;
      var mates = us.filter(function (e) { return e !== me; }).slice(0, me ? 4 : 5);
      out.us = me ? [me].concat(mates) : mates; while (out.us.length < 5) out.us.push(null);
      out.noMe = !me && us.length >= 5;      // v11 exhibition: two AI teams, no YOU on the floor
      var left = th.slice();
      out.us.forEach(function (u, i) {
        if (!left.length) return;
        var want = u ? posIdx(u) : i, best = 0, bd = 1e9;
        left.forEach(function (e, j) { var d = Math.abs(posIdx(e) - want) - (e.superstar && i === 0 ? 0.01 : 0); if (d < bd) { bd = d; best = j; } });
        out.them[i] = left.splice(best, 1)[0];
      });
    } catch (e) {}
    return out;
  }
  function lineupActor(rm, e, baseKit, seed, num) {
    if (e && e.kit && e.kit.primary) baseKit = e.kit;   // v65: a contestant in his own team's colours, an All-Star in the game's
    var k = kitFor(baseKit, e && e.number != null ? e.number : num), look = e && e.look && typeof e.look === 'object' ? e.look : null;
    var a = new Actor(rm, look ? playerSrc(look, k) : npcSrc(seed, k), { look: look, badge: !!(e && e.superstar) });
    a.entry = e || null; a.canBack = true; a.kitBase = baseKit; return a;
  }

  // ------------------------------------------------------------------ arena choreography
  var SPOTS = [[6.4, 3.9], [7.6, -0.6], [5.0, -4.6], [0.9, -6.3], [1.8, -2.3]];   // near side kept clear for camera
  // point on a billboard: `right` in metres at character scale, `up` as a fraction of the actor's standing height
  function relPos(rm, a, right, up) {
    var p = new V3(a.x, a.y, a.z);
    return p.addScaledVector(rm.camUp, up * a.h).addScaledVector(rm.camRight, right * a.k).addScaledVector(rm.camDir, 0.15);
  }
  // the ball sits under the left hand: screen-right from the front, screen-left from behind
  function handPos(rm, a) { return relPos(rm, a, a.isBack ? -0.4 : 0.4, 0.4); }
  function give(rm, a) { var b = rm.ball; b.holder = a; b.fl = null; b.loose = false; }
  function fly(rm, to, T_, apex) { var b = rm.ball; b.holder = null; b.loose = false; b.fl = { a: b.p.clone(), b: to.clone(), t0: now, T: Math.max(0.05, T_), h: apex || 0 }; }
  function later(rm, t, fn) { rm.jobs.push({ t: now + t, fn: fn }); }
  function loose(rm, vx, vy, vz) { var b = rm.ball; b.holder = null; b.fl = null; b.loose = true; b.v.set(vx, vy, vz); }
  function formation(rm, side, hi, fast, rot) {
    var s = side === 'us' ? 1 : -1, off = side === 'us' ? rm.us : rm.them, def = side === 'us' ? rm.them : rm.us, hx = s * HX, tmax = 0;
    rm.poss = side; rm.markOn = false; rm.staged = null; rm.sideFollow = false;
    off.concat(def).forEach(function (a) { a.faceAway = false; });
    for (var i = 0; i < 5; i++) {
      var sp = SPOTS[(i - hi + 5 + (rot || 0)) % 5], a = off[i], d = def[i];
      tmax = Math.max(tmax, a.goto(hx - s * sp[0] + rnd(-0.2, 0.2), sp[1] + rnd(-0.2, 0.2), fast));
      a.lookX = hx; a.idle = 'idle'; a.free();
      var dx = hx - a.tx, dz = -a.tz, L = Math.sqrt(dx * dx + dz * dz) || 1;
      tmax = Math.max(tmax, d.goto(a.tx + dx / L * 1.25, a.tz + dz / L * 1.25 + 0.15, fast));
      d.lookX = a.tx; d.idle = 'defend'; d.free();
    }
    return tmax;
  }
  // framing tuned for real-scale (1.8-2.3m) sprites on a phone: half-court wide, tight on the ball for plays
  function camWide(rm, s, snap) { setCam(rm, s * 8.0, 1.1, -0.7, 10.8, 4.0, -s * 0.22, snap); rm.camK = 2.6; }
  function camClose(rm, a, s) { setCam(rm, lerp(a.tx, s * HX, s > 0 ? 0.38 : 0.26), 1.2, a.tz * 0.55, 7.4, 2.4, -s * 0.4); rm.camK = 2.4; }
  function camShot(rm, a, s) { setCam(rm, lerp(a.x, s * HX, 0.5), 2.1, a.z * 0.4, 9.0, 2.0, -s * 0.28); rm.camK = 3.4; }
  function camRim(rm, s, k) { setCam(rm, s * (HX - 1.2), 2.4, 0, 5.9, 0.8, -s * 0.14); rm.camK = k || 2.4; }
  function camAct(rm, x, z, s, d) { setCam(rm, x, 1.3, z, d || 10, 3.6, -s * 0.18); rm.camK = 3; }
  // v10 behind-the-ball camera: low behind whoever has the ball, looking at the rim he attacks. Shots keep the camera
  // behind the shooter; a pass slides it to the receiver; a change of possession swings it round to the other end.
  function atHoop(p) { return Math.abs(Math.abs(p.x) - HX) < 1.6 && Math.abs(p.z) < 1.4 && p.y > 1.4; }
  // v11 live game camera: behind the ball (or the shooter while it's in the air); wide from the side for the tip,
  // breaks and the final buzzer; free throws from behind the shooter
  function matchCam(rm, snap) {
    if (rm.match.contest) { contestCam(rm, rm.match, snap); return; }   // v65
    var M = rm.match, mb = M.ball, ph = M.phase, h = mb.holder || (mb.shot && mb.shot.by) || (mb.pass && mb.pass.to) || null;
    if (M.warm && M.me) h = M.me;   // v98 the shootaround: everybody has a ball, the camera is on you
    if (rm.practice && M.street && ph === 'final') { var q0 = M.me || M.teams[0].p[0]; setCam(rm, q0.x, 1.1, q0.z, 4.6, 0.9, Math.atan2(5 - q0.x, -q0.z * 0.6 + 0.8), snap); rm.camK = 1.3; return; }   // v77
    if ((rm.street || rm.practice) && M.street) {   // v48: at the check the camera is behind the man with the ball coming; at the end it finds the winner
      if (ph === 'check' && M.off) h = M.teams[M.off.team].p[0];
      if (ph === 'final') { var wt = M.score[0] >= M.score[1] ? 0 : 1, wp = M.teams[wt].p[0]; setCam(rm, wp.x, 1.05, wp.z, 4.2, 0.8, Math.atan2(5 - wp.x, -wp.z * 0.6 + 0.8), snap); rm.camK = 1.3; return; }
    }
    if (ph === 'intro' || ph === 'jump' || ph === 'break' || ph === 'final') {
      setCam(rm, 0, 1.3, 0, 13.5, 4.6, 0, snap); rm.camK = 1.6; return;
    }
    var s = M.off ? M.teams[M.off.team].s : 1, fx = h ? h.x : mb.x, fz = h ? h.z : mb.z;
    // v126 he went down, or he has something to say about it: in on him, from the side he came from
    var hm = rm.foulCam = M.phase !== 'live' ? (M.all || []).filter(function (p) { return p.hit && p.hit.on && p.act && (p.act.type === 'down' || p.act.type === 'hype' || p.act.type === 'stagger'); })[0] || null : null;
    if (hm) { setCam(rm, hm.x, 0.95, hm.z, 5.2, 1.5, Math.atan2(-s * 0.9, -hm.z * 0.08 + 0.32), snap); rm.atk = s; rm.camK = 3.2; return; }
    if (ph === 'inbound' && M.inb) { s = M.teams[M.off.team].s; fx = M.inb.to.x; fz = M.inb.to.z; }
    rm.atk = s;
    // v50 MyCareer play: you are always in the picture. The camera looks between the ball and you, and backs off as you
    // get further apart
    var sep = 0, me_ = M.mc && M.me && !M.autoMe && (ph === 'live' || ph === 'inbound') ? M.me : null;
    if (me_ && h !== me_) { sep = Math.sqrt((me_.x - fx) * (me_.x - fx) + (me_.z - fz) * (me_.z - fz)); var wm = clamp(sep / 14, 0, 0.42); fx = lerp(fx, me_.x, wm); fz = lerp(fz, me_.z, wm); }
    var hx = s * HX, vx = fx - hx, vz = fz, dist = Math.sqrt(vx * vx + vz * vz) || 1;
    if (rm.camMode !== 'behind') { setCam(rm, lerp(fx, hx, 0.3), 1.2, fz * 0.4, 11.2 + clamp(sep - 6, 0, 8) * 0.25, 4.0, -s * 0.22, snap); rm.camK = 2.4; return; }
    var ux = vx / dist * 0.45 - s * 0.55, uz = vz / dist * 0.45 + 0.18, ul = Math.sqrt(ux * ux + uz * uz) || 1;
    ux /= ul; uz /= ul;
    var la = clamp(dist * 0.42, 1.6, 4.4), tx = fx - ux * la, tz = fz - uz * la;
    // v13: while the game plays itself the camera sits higher and wider (a broadcast look that doesn't lurch at speed);
    // when the play comes to you it pushes back in behind the ball
    var zk = rm.simK || 0;
    var sk = clamp(sep - 5, 0, 9) * 0.32, mcK = M.mc ? 1 : 0;   // v50: room for you too, and a steeper look so the full-screen court is floor, not stands
    if (mcK) { tx += ux * 0.8; tz += uz * 0.8; }   // closer in and a little higher: bigger players, more floor
    setCam(rm, tx, 1.5 - mcK * 0.3, tz, 7.6 + la * 0.55 + zk * 4.2 + sk - mcK * 1.8, 3.6 + zk * 2.4 + sk * 0.35 + mcK * 1.5, Math.atan2(ux, uz), snap);
    rm.camK = (mb.st === 'loose' ? 2.2 : 2.8) * (1 + zk * 0.8);
  }
  function followGoal(rm, snap) {
    if (rm.match) { matchCam(rm, snap); return; }
    var b = rm.ball, h = b.holder, fx, fz;
    if (h) { rm.camLast = h; rm.atk = rm.us.indexOf(h) >= 0 ? 1 : -1; fx = h.x; fz = h.z; }
    else if (b.fl && atHoop(b.fl.b) && rm.camLast) { fx = rm.camLast.x; fz = rm.camLast.z; }   // shot in the air: stay behind the shooter
    else { fx = b.p.x; fz = b.p.z; }
    var s = rm.atk || 1, hx = s * HX, vx = fx - hx, vz = fz, dist = Math.sqrt(vx * vx + vz * vz) || 1;
    if (rm.camMode !== 'behind') {   // classic sideline angle, tracking the ball up the floor
      setCam(rm, lerp(fx, hx, 0.3), 1.2, fz * 0.4, 10.4, 3.8, -s * 0.22, snap); rm.camK = snap ? rm.camK : 2.8; return;
    }
    var ux = vx / dist * 0.45 - s * 0.55, uz = vz / dist * 0.45 + 0.18, ul = Math.sqrt(ux * ux + uz * uz) || 1;
    ux /= ul; uz /= ul;
    var la = clamp(dist * 0.42, 1.6, 4.2), tx = fx - ux * la, tz = fz - uz * la;
    setCam(rm, tx, 1.5, tz, 7.2 + la * 0.5, 3.4, Math.atan2(ux, uz), snap);
    rm.camK = snap ? rm.camK : 3.4;
  }
  function shake(rm, a) { rm.shake = Math.max(rm.shake, a); }
  function flash(rm, a) { rm.flash = Math.max(rm.flash, a); }
  function nearest(list, x, z, skip) {
    var best = null, bd = 1e9;
    list.forEach(function (a) { if (a === skip) return; var d = a.dist(x, z); if (d < bd) { bd = d; best = a; } });
    return best;
  }
  function arenaActions(rm) {
    var ball = rm.ball;
    function rimV(s, make) { return make ? new V3(s * HX, RIM + 0.12, 0) : new V3(s * HX + s * 0.25, RIM + 0.08, 0.05); }
    // hand ball to `a` (quick pass if nearby, teleport otherwise)
    async function getBall(w, a) {
      if (ball.holder === a) return;
      var h = handPos(rm, a), d = ball.p.distanceTo(h);
      if (d < 13 && !ball.loose) { fly(rm, h, clamp(d / 22, 0.15, 0.4), Math.max(ball.p.y, h.y) + 0.3); await w(clamp(d / 22, 0.15, 0.4)); }
      give(rm, a);
    }
    async function setup(w, side, hi, rot, maxWait, quick) {
      var off = side === 'us' ? rm.us : rm.them, a = off[hi], s = side === 'us' ? 1 : -1;
      // v10: the bring-up already put the ball where the moment happens: play it from there
      var stg = rm.staged; rm.staged = null; rm.markOn = false; rm.sideFollow = false;
      if (stg && stg.side === side && stg.a === a && ball.holder === a) { a.free(); a.faceAway = false; a.lookX = s * HX; return a; }
      var far = rm.poss !== side || a.dist(s * HX - s * SPOTS[rot || 0][0], SPOTS[rot || 0][1]) > 2.5;
      var t = far ? formation(rm, side, hi, true, rot) : 0;
      if (far) camWide(rm, s);
      if (quick && ball.holder !== a) {   // pass overlaps the repositioning
        var hp = handPos(rm, a), dd = ball.p.distanceTo(hp), tp = clamp(dd / 30, 0.12, 0.25);
        if (dd > 14 || ball.loose) give(rm, a); else { fly(rm, hp, tp, Math.max(ball.p.y, hp.y) + 0.3); later(rm, tp, function () { give(rm, a); }); }
      } else await getBall(w, a);
      if (far) await w(clamp(t, 0.1, maxWait || 0.6));
      return a;
    }
    async function jumpShot(w, sh, s, make, quick, apexAdd) {
      var hx = s * HX; sh.stop(); sh.lookX = hx; sh.face = hx > sh.x ? 1 : -1;
      var wind = quick ? 0.2 : 0.36;
      sh.play('shoot', wind + 0.2, true);
      await w(wind * 0.5); sh.vy = 5.4;
      await w(wind * 0.5);
      var p0 = relPos(rm, sh, 0.1, 1.02); ball.holder = null; ball.p.copy(p0);
      var d = sh.dist(hx, 0), Tf = (quick ? 0.34 : 0.5) + d * (quick ? 0.03 : 0.04);
      fly(rm, rimV(s, make), Tf, RIM + 1.0 + d * 0.22 + (apexAdd || 0));
      return Tf;
    }
    // swish / rim-out finish on room jobs, so quick plays can resolve while the ball is still dropping
    async function swish(w, s, crowd, quick) {
      var h = rm.hoops[s]; h.swT = now;
      fly(rm, new V3(s * HX, 1.75, 0), 0.2, 0);
      if (crowd) flash(rm, crowd);
      later(rm, 0.2, function () { if (!ball.holder) loose(rm, -s * rnd(0.6, 1.4), 0.5, rnd(-0.8, 0.8)); });
      await w(quick ? 0.08 : 0.2);
    }
    async function rimOut(w, s, reb, big, quick) {
      var h = rm.hoops[s]; h.wbT = now; h.wbA = big ? 0.12 : 0.06;
      reb.stop(); var tgt = relPos(rm, reb, 0.2, 0.95), Tf = 0.55; tgt.y += 0.8;
      fly(rm, tgt, Tf, RIM + 1.4);
      later(rm, Tf - 0.27, function () { reb.vy = 6; });
      later(rm, Tf, function () { give(rm, reb); });
      await w(quick ? 0.2 : Tf);
    }
    async function layup(w, a, s, make, quick) {
      var hx = s * HX; a.goto(hx - s * 1.7, a.z > 0 ? 1.0 : -1.0); a.speed = quick ? 13 : 10;
      for (var i = 0; i < (quick ? 6 : 12) && a.dist(a.tx, a.tz) > 0.3; i++) await w(0.05);
      a.goto(hx - s * 0.8, a.z * 0.5); a.speed = 4; a.vy = 6.4; a.play('shoot', 0.42, false);
      await w(0.22);
      var p0 = relPos(rm, a, 0.1, 1.02); ball.holder = null; ball.p.copy(p0);
      fly(rm, rimV(s, make), 0.36, RIM + 0.75);
      await w(0.36);
    }
    async function dunk(w, a, s) {
      var hx = s * HX; a.goto(hx - s * 2.2, a.z > 0 ? 0.7 : -0.7); a.speed = 11;
      for (var i = 0; i < 16 && a.dist(a.tx, a.tz) > 0.3; i++) await w(0.05);
      camRim(rm, s, 3);
      a.goto(hx - s * 0.5, 0.1); a.speed = 5.5; a.vy = 7.8; a.play('dunk', 0.5, true);
      await w(0.34);
      ball.holder = null; ball.p.set(hx, RIM + 0.25, 0.05);
      var h = rm.hoops[s]; h.wbT = now; h.wbA = 0.22; shake(rm, 0.45); flash(rm, 1);
      await swish(w, s, 0);
      await w(0.15); a.free();
    }
    function celebrate(list, dur) { list.forEach(function (a) { a.stop(); a.loop('celebrate', dur); }); }
    // ---- YOU on offense
    async function youShot(w, kind, make) {
      var you = await setup(w, 'us', 0, 0, 0.7);
      if (kind === 'make2') { you.goto(lerp(you.x, HX, 0.4), you.z * 0.6); you.speed = 9; camShot(rm, you, 1); await w(0.25); }
      camShot(rm, you, 1);
      var Tf = await jumpShot(w, you, 1, make);
      later(rm, Tf * 0.45, function () { camRim(rm, 1, 2.2); });
      rm.them[0].vy = 4; rm.them[0].play('defend', 0.4, false);
      await w(Tf);
      if (make) { await swish(w, 1, kind === 'make3' ? 1 : 0.8); celebrate([you], 1.0); if (kind === 'make3') shake(rm, 0.12); await w(0.5); }
      else { await rimOut(w, 1, nearest(rm.them, HX - 1.5, 0), false); await w(0.2); }
    }
    // ---------------------------------------------------------------- v10 bring-up
    // catch spots: [metres out from the baseline, |z|]
    var CATCH = { top: [7.6, 0.3], wing: [6.2, 4.4], corner: [0.9, 6.5], elbow: [4.7, 2.4], block: [1.9, 1.8], lane: [3.6, 1.0], arc: [7.1, 2.9] };
    var CLEAR = [[0.9, 6.5], [0.9, -6.5], [5.6, -5.6], [2.6, -6.9]];   // iso clear-out: corners and the weak side
    function spot(s, name, zs) { var c = CATCH[name] || CATCH.wing; return [s * HX - s * c[0], c[1] * zs]; }
    function find(list, id, pos) {
      if (id == null) return null;
      var i, a;
      for (i = 0; i < list.length; i++) { a = list[i]; if (a.entry && a.entry.id === id) return a; }
      if (id === 'me' && list === rm.us) return rm.us[0];
      if (pos) for (i = 0; i < list.length; i++) { a = list[i]; if (a.entry && a.entry.pos === pos && !(a.entry.isMe && id !== 'me')) return a; }
      return null;
    }
    function bigOf(list, skip) {
      var best = null, bh = -1; list.forEach(function (a) { if (a === skip || (skip && skip.indexOf && skip.indexOf(a) >= 0)) return; if (a.h > bh) { bh = a.h; best = a; } }); return best;
    }
    async function walkTo(w, a, x, z, sp, maxT) {
      a.goto(x, z); a.speed = sp;
      var t = Math.min(maxT || 3, a.dist(x, z) / sp);
      await w(t);
      return t;
    }
    function passTo(w, from, to, lead) {
      var h = handPos(rm, to); if (lead) { h.x = lerp(h.x, to.tx, 0.5); h.z = lerp(h.z, to.tz, 0.5); }
      var d = ball.p.distanceTo(h), T_ = clamp(d / 18, 0.2, 0.45);
      from.free(); from.play('shoot', 0.22, false);
      fly(rm, h, T_, Math.max(ball.p.y, h.y) + (d > 6 ? 0.9 : 0.4));
      return w(T_).then(function () { give(rm, to); to.lookX = rm.atk * HX; });
    }
    // B: { h, sh, to, how, spot, call, callName, iso, screen, press, sign } from coach.bringUp.
    // o: { kind (background outcome), moment: 'us'|'them' }. Resolves with the actor holding the ball at the end.
    async function bringUp(w, side, B, o) {
      o = o || {};
      var s = side === 'us' ? 1 : -1, off = side === 'us' ? rm.us : rm.them, def = side === 'us' ? rm.them : rm.us, hx = s * HX;
      var H = find(off, B.h) || off[side === 'us' ? 1 : 0];
      var Rc = B.to != null ? find(off, B.to, o.pos) : null;
      if (Rc === H) Rc = null;
      var how = B.how || 'call', push = how === 'push', press = !!B.press && !push, zs = Math.random() < 0.5 ? 1 : -1;
      rm.poss = side; rm.atk = s; rm.staged = null; rm.sideFollow = true;
      off.concat(def).forEach(function (a) { a.free(); a.faceAway = false; a.vy = 0; a.y = 0; a.idle = off.indexOf(a) >= 0 ? 'idle' : 'defend'; });
      // the receiver's spot: from the situation (moments) or from how the play ends (background plays)
      var k = o.kind || '', sp = B.spot || (how === 'post' ? 'block' : /three|miss3/.test(k) ? (Math.random() < 0.35 ? 'corner' : 'wing')
        : /jumper|miss2/.test(k) ? 'elbow' : /lay|dunk|ft|block/.test(k) ? 'wing' : 'wing');
      // ---- 1. cut to the bring-up: offense in the backcourt / near half court, defense back
      var hx0 = push ? -s * 3.5 : press ? -s * 8.6 : -s * 0.5, hz0 = rnd(-1.4, 1.4);
      fade = Math.max(fade, 0.55);
      var others = off.filter(function (a) { return a !== H; });
      var slots = [[6.4, 3.9], [1.2, -6.2], [1.2, 6.2], [2.2, -2.4], [6.2, -4.2]].slice();
      var tgt = {};
      // receivers go where they catch it; the rest fill the floor
      if (Rc) { tgt[off.indexOf(Rc)] = spot(s, how === 'post' ? (sp === 'elbow' ? 'elbow' : 'block') : sp, zs); }
      others.forEach(function (a, i) {
        var idx = off.indexOf(a);
        if (!tgt[idx]) {
          var sl = slots[i % slots.length], t0 = [hx - s * sl[0] + rnd(-0.3, 0.3), sl[1] + rnd(-0.3, 0.3)], rt = Rc && tgt[off.indexOf(Rc)];
          if (rt && Math.abs(rt[0] - t0[0]) + Math.abs(rt[1] - t0[1]) < 2.5) t0[1] = -t0[1];
          tgt[idx] = t0;
        }
        var t = tgt[idx], back = push ? 6 : press ? 7 : 3.4;
        a.goto(t[0] - s * back, t[1] * 0.85, 'snap'); a.lookX = hx;
      });
      H.goto(hx0, hz0, 'snap'); H.lookX = hx; give(rm, H);
      rm.marks = [];
      off.forEach(function (a, i) {
        var d = def[i]; if (!d) return;
        var t = a === H ? [hx0, hz0] : [a.x, a.z], vx = hx - t[0], vz = -t[1], L = Math.sqrt(vx * vx + vz * vz) || 1;
        var g = a === H ? (press ? 0.95 : push ? 3.2 : 1.7) : 1.4;
        d.goto(t[0] + vx / L * g, t[1] + vz / L * g, 'snap'); d.idle = 'defend'; d.lookX = t[0];
        rm.marks.push({ a: a, d: d, s: s, gap: g, sp: push ? 8.5 : 7.5 });
      });
      rm.markOn = true;
      followGoal(rm, true);
      // ---- 2. walk it up (left hand, hand signal) / push it / beat the press
      var top = spot(s, how === 'post' || how === 'triple' ? 'wing' : 'top', how === 'post' || how === 'triple' ? zs : 1);
      if (how === 'post' || how === 'triple') top = [lerp(top[0], hx - s * 7.6, 0.5), top[1] * 0.6];
      var hsp = push ? 8.4 : press ? 5.2 : 4.8;
      others.forEach(function (a) { var t = tgt[off.indexOf(a)]; a.goto(t[0], t[1]); a.speed = push ? 8.8 : 5.6; });
      if (push) {
        cue('push', { side: side });
        if (Rc) {   // outlet: the big hits a guard, or the handler hits the runner ahead
          var lane = spot(s, 'lane', zs);
          Rc.goto(lane[0], lane[1]); Rc.speed = 9;
          H.goto(H.x + s * 4, H.z * 0.5); H.speed = hsp;
          await w(0.55);
          await passTo(w, H, Rc, true);
          return Rc;
        }
        var lane2 = spot(s, 'lane', zs);
        await walkTo(w, H, lane2[0] - s * 1.5, lane2[1] * 0.6, hsp, 1.6);
        return H;
      }
      if (press) {
        cue('press', { side: side });
        // the defender picks him up full court: a crossover to shake him
        H.goto(H.x + s * 2.4, H.z + 1.6); H.speed = 4.2; await w(0.5);
        H.loop('sizeup', 0.35, 10); flash(rm, 0.05);
        await w(0.3);
      }
      H.goto(top[0], top[1]); H.speed = hsp;
      var walkT = H.dist(top[0], top[1]) / hsp;
      var calls = how !== 'iso';
      await w(Math.min(walkT * 0.3, 0.45));
      if (calls) {
        H.loop('signal', Math.min(1.1, walkT * 0.6 + 0.3), 6);
        cue('call', { side: side, name: B.callName || 'Motion', sign: B.sign });
      }
      await w(Math.max(0.1, walkT - Math.min(walkT * 0.3, 0.45)));
      H.stop(); H.free();
      // ---- 3. initiate
      if (how === 'iso') {
        cue('iso', { side: side });
        others.forEach(function (a, i) { var c = CLEAR[i % CLEAR.length]; a.goto(hx - s * c[0], c[1] * (H.z > 0 ? -1 : 1) * (i === 1 ? -1 : 1)); a.speed = 5.5; });
        var hd = def[off.indexOf(H)]; if (hd) { rm.marks.forEach(function (m) { if (m.a === H) m.gap = 1.15; }); }
        H.loop('sizeup', o.hold ? 60 : 1.1, 5); H.lookX = hx;
        if (o.hold) { rm.markOn = true; return H; }
        await w(1.05);
        H.free();
        return H;
      }
      if (B.screen && (how === 'call' || !Rc) && !(o.hold && Rc)) {
        // a big comes up to set the screen on the handler's man
        var scr = (Rc && Rc.h > 2.0 && (B.call === 'roll' || B.call === 'pop')) ? Rc : bigOf(others);
        var hdf = def[off.indexOf(H)];
        if (scr && hdf) {
          var side_ = H.z > 0 ? -1 : 1;
          scr.goto(hdf.x - s * 0.1, hdf.z + side_ * 0.55); scr.speed = 7;
          await w(0.38);
          rm.marks.forEach(function (m) { if (m.a === H) m.gap = 2.4; });
          H.goto(H.x + s * 1.8, H.z + side_ * 1.3); H.speed = 5.5;
          if (B.call === 'roll' || scr === Rc) { var r1 = B.call === 'pop' ? spot(s, 'arc', -side_) : spot(s, 'lane', side_); scr.goto(r1[0], r1[1]); scr.speed = 7.5; if (scr === Rc) tgt[off.indexOf(Rc)] = r1; }
          await w(0.35);
        }
      }
      if (how === 'relay' && Rc) {
        // the iso scorer gives it up to the point guard and gets it back coming off a screen
        Rc.goto(hx - s * 7.4, -H.z - zs * 2.2); Rc.speed = 6;
        await w(0.2);
        await passTo(w, H, Rc);
        var wing = spot(s, sp === 'corner' ? 'corner' : 'wing', zs);
        H.goto(wing[0], wing[1]); H.speed = 7;
        var scr2 = bigOf(others, [Rc]); if (scr2) { scr2.goto(lerp(H.x, wing[0], 0.5), lerp(H.z, wing[1], 0.5) * 0.9); scr2.speed = 7; }
        await w(0.6);
        await passTo(w, Rc, H, true);
        return H;
      }
      if (!Rc) return H;
      // get it to the receiver where he operates
      var ct = tgt[off.indexOf(Rc)];
      if (Rc.dist(ct[0], ct[1]) > 0.4) { Rc.goto(ct[0], ct[1]); Rc.speed = 7.5; await w(Math.min(0.5, Rc.dist(ct[0], ct[1]) / 7.5)); }
      if (how === 'post') {
        // post entry: the guard gets to the wing angle, the big seals with his man behind him
        rm.marks.forEach(function (m) { if (m.a === Rc) m.gap = 0.75; });
        Rc.faceAway = true; Rc.lookX = hx;
        await walkTo(w, H, hx - s * 6.0, Math.sign(ct[1] || zs) * 3.8, 5.0, 0.5);
        cue('feed', { side: side, name: sp === 'elbow' ? 'Elbow' : 'Post' });
        await passTo(w, H, Rc);
        Rc.faceAway = true; Rc.loop('post', o.hold ? 60 : 0.9, 5);
        if (!o.hold) { await w(0.6); Rc.free(); Rc.faceAway = false; }
        return Rc;
      }
      await passTo(w, H, Rc, !B.iso && how !== 'triple');
      if (o.hold && B.screen && how === 'call') {   // your pick and roll: the big comes up to screen your man
        var scrY = bigOf(others, [Rc]), rdf = def[off.indexOf(Rc)];
        if (scrY && rdf) { scrY.goto(rdf.x - s * 0.15, rdf.z + (Rc.z > 0 ? -0.6 : 0.6)); scrY.speed = 7; }
      }
      if (how === 'triple') { Rc.loop('triple', o.hold ? 60 : 0.65, 3); if (!o.hold) { await w(0.6); Rc.free(); } }
      else if (B.iso) { cue('iso', { side: side }); Rc.loop('sizeup', o.hold ? 60 : 0.9, 5); if (!o.hold) { await w(0.85); Rc.free(); } }
      return Rc;
    }
    // finish a background trip with the outcome the play-by-play already decided
    async function finishTrip(w, side, sh, kind, make) {
      var s = side === 'us' ? 1 : -1, def = side === 'us' ? rm.them : rm.us, off = side === 'us' ? rm.us : rm.them, hx = s * HX;
      rm.markOn = false; sh.free(); sh.faceAway = false; sh.lookX = hx;
      if (ball.holder !== sh) give(rm, sh);
      var md = nearest(def, sh.x, sh.z);
      if (md) { md.goto(lerp(sh.x, hx, 0.15), sh.z * 0.9); md.speed = 7; }
      cue('release', { side: side });
      if (kind === 'tov') {
        var mate = nearest(off, sh.x, sh.z, sh), thief = md || def[0];
        var mid = new V3(lerp(sh.x, mate.x, 0.55), 1.1, lerp(sh.z, mate.z, 0.55));
        thief.goto(mid.x, mid.z); thief.speed = 12; sh.play('shoot', 0.22, false);
        fly(rm, mid, 0.32, 1.5); await w(0.32); give(rm, thief);
        thief.goto(thief.x - s * 8, thief.z * 0.4); thief.speed = 9;
        def.forEach(function (d) { if (d !== thief) { d.goto(d.x - s * 6, d.z); d.speed = 8; } });
        await w(0.8); return;
      }
      if (kind === 'dunk') { await dunk(w, sh, s); if (side === 'us') sh.loop('celebrate', 0.6); await w(0.3); return; }
      if (kind === 'lay' || /^ft/.test(kind) || (kind === 'miss2' && sh.dist(hx, 0) < 3.5) || kind === 'block') {
        if (kind === 'block' && md) {
          sh.goto(lerp(sh.x, hx, 0.5), sh.z * 0.5); sh.speed = 9; await w(0.35);
          jumpShot(w, sh, s, true, true).catch(noop);
          await w(0.14); md.goto(sh.x + s * 0.5, sh.z); md.vy = 7.2; md.play('defend', 0.6, false); await w(0.2);
          loose(rm, -s * 3.2, 3.6, rnd(-3, 3)); shake(rm, 0.3); flash(rm, 0.25); await w(0.6);
          var rr = nearest(def, ball.p.x, ball.p.z); rr.goto(ball.p.x, ball.p.z); rr.speed = 9; await w(0.35); give(rm, rr); return;
        }
        var ok = kind === 'lay' || (/^ft/.test(kind) && make);
        await layup(w, sh, s, ok, false);
        if (/^ft/.test(kind)) { shake(rm, 0.12); flash(rm, 0.2); cue('foul', { side: side }); }
        if (ok) { await swish(w, s, side === 'us' ? 0.7 : 0.1); if (side === 'us') sh.loop('celebrate', 0.6); }
        else { await rimOut(w, s, nearest(def, hx - s * 1.5, 0), false); }
        await w(0.25); return;
      }
      if (kind === 'post') {   // drop step / hook over the shoulder
        sh.goto(lerp(sh.x, hx, 0.4), sh.z * 0.6); sh.speed = 5; await w(0.3);
      }
      var Tf = await jumpShot(w, sh, s, make, false);
      if (md) { md.vy = 4.2; md.play('defend', 0.4, false); }
      await w(Tf);
      if (make) { await swish(w, s, side === 'us' ? (kind === 'three' ? 1 : 0.7) : 0.1); if (side === 'us') sh.loop('celebrate', 0.7); if (kind === 'three') shake(rm, 0.1); await w(0.2); }
      else { await rimOut(w, s, nearest(def, hx - s * 1.5, 0), false); await w(0.2); }
    }
    async function trip(w, side, F, make) {
      var off = side === 'us' ? rm.us : rm.them;
      var holder = await bringUp(w, side, F.bring, { kind: F.kind, pos: F.pos });
      var sh = find(off, F.sh, F.pos) || holder;
      if (sh !== holder) {   // one more pass to whoever finishes it
        if (sh.dist(holder.x, holder.z) < 1.2) { var c = spot(side === 'us' ? 1 : -1, /three/.test(F.kind) ? 'corner' : 'lane', sh.z > 0 ? 1 : -1); sh.goto(c[0], c[1]); sh.speed = 8; await w(0.3); }
        await passTo(w, holder, sh, true);
      }
      await finishTrip(w, side, sh, F.kind || (make ? 'jumper' : 'miss2'), make);
    }
    rm.bringUp = bringUp;

    var A = {};
    A.make3 = function (w) { return youShot(w, 'make3', true); };
    A.make2 = function (w) { return youShot(w, 'make2', true); };
    A.miss = function (w) { return youShot(w, 'miss', false); };
    A.dunk = async function (w) {
      var you = await setup(w, 'us', 0, 0, 0.6); camClose(rm, you, 1);
      await dunk(w, you, 1); celebrate([you], 1); await w(0.55);
    };
    A.layup = async function (w) {
      var you = await setup(w, 'us', 0, 0, 0.6); camShot(rm, you, 1); later(rm, 0.25, function () { camRim(rm, 1, 2.6); });
      await layup(w, you, 1, true); await swish(w, 1, 0.8); celebrate([you], 0.9); await w(0.55);
    };
    A.block_by_opp = async function (w) {
      var you = await setup(w, 'us', 0, 0, 0.6), d = rm.them[0]; camClose(rm, you, 1);
      you.goto(lerp(you.x, HX, 0.45), you.z * 0.5); you.speed = 8;
      d.goto(lerp(you.tx, HX, 0.2), you.tz * 0.85 + 0.2); d.speed = 8;
      await w(0.4);
      jumpShot(w, you, 1, true, true).catch(noop);
      await w(0.16); d.vy = 7.2; d.play('defend', 0.6, false);
      await w(0.2);
      loose(rm, -3.2, 3.6, 4.2); shake(rm, 0.3); flash(rm, 0.25);
      camAct(rm, you.x - 1.5, 1.6, 1, 9);
      await w(0.5);
      var r = nearest(rm.them, ball.p.x, ball.p.z); r.goto(ball.p.x, ball.p.z); r.speed = 9;
      await w(0.35); give(rm, r);
    };
    A.assist = async function (w) {
      var you = await setup(w, 'us', 0, 0, 0.6), t = rm.us[4]; camClose(rm, you, 1);
      t.goto(HX - 2.4, -1.2); t.speed = 9;
      await w(0.35);
      you.play('shoot', 0.25, false);
      var h = handPos(rm, t); h.x = lerp(h.x, t.tx, 0.6); h.z = lerp(h.z, t.tz, 0.6);
      fly(rm, h, 0.3, 1.7); await w(0.3); give(rm, t);
      camRim(rm, 1, 2.6);
      await layup(w, t, 1, true); await swish(w, 1, 0.9);
      celebrate([you, t], 0.9); await w(0.6);
    };
    A.turnover = async function (w) {
      var you = await setup(w, 'us', 0, 0, 0.6), mate = rm.us[1], thief = rm.them[1]; camClose(rm, you, 1);
      you.play('shoot', 0.22, false);
      var mid = new V3(lerp(you.x, mate.x, 0.55), 1.1, lerp(you.z, mate.z, 0.55));
      thief.goto(mid.x, mid.z); thief.speed = 12;
      fly(rm, mid, 0.32, 1.5); await w(0.32); give(rm, thief);
      thief.goto(thief.x - 7, thief.z * 0.4); thief.speed = 9;
      camAct(rm, thief.x - 3.5, 0, -1, 9.2);
      rm.them.forEach(function (o) { if (o !== thief) { o.goto(o.x - 5, o.z); o.speed = 8; } });
      await w(0.25); you.goto(you.x - 3, you.z); you.speed = 7;
      await w(0.65);
    };
    // ---- YOU on defense
    async function defSetup(w) {
      var h = await setup(w, 'them', 0, 0, 0.7); camClose(rm, rm.us[0], -1); return h;
    }
    A.steal = async function (w) {
      var h = await defSetup(w), you = rm.us[0];
      await w(0.15);
      you.goto(h.x + 0.35, h.z + 0.35); you.speed = 12; await w(0.16);
      fly(rm, handPos(rm, you), 0.2, 1.6); await w(0.2); give(rm, you);
      h.play('defend', 0.5, false); flash(rm, 0.45); shake(rm, 0.1);
      you.goto(you.x + 8, you.z * 0.5); you.speed = 9.5;
      camAct(rm, you.x + 4, 0.5, 1, 9);
      await w(0.3); rm.us.forEach(function (m) { if (m !== you) { m.goto(m.x + 6, m.z); m.speed = 8; } });
      await w(0.6); rm.poss = 'none';
    };
    A.block = async function (w) {
      var h = await defSetup(w), you = rm.us[0], s = -1;
      you.goto(lerp(h.x, s * HX, 0.18), h.z * 0.9); you.speed = 6;
      await w(0.15);
      jumpShot(w, h, s, true, true).catch(noop);
      await w(0.12); you.vy = 7.4; you.play('defend', 0.6, false);
      await w(0.22);
      loose(rm, 3.4, 3.2, 4.4); shake(rm, 0.4); flash(rm, 0.9);
      await w(0.45); you.loop('celebrate', 0.8);
      var r = nearest(rm.us, ball.p.x, ball.p.z, you); r.goto(ball.p.x, ball.p.z); r.speed = 9;
      await w(0.5); give(rm, r);
    };
    A.stop = async function (w) {
      var h = await defSetup(w), you = rm.us[0], s = -1;
      you.goto(lerp(h.x, s * HX, 0.15), h.z * 0.92); you.speed = 6;
      await w(0.15);
      var Tf = await jumpShot(w, h, s, false, true);
      you.vy = 5.5; you.play('defend', 0.5, false);
      camShot(rm, h, s);
      await w(Tf);
      await rimOut(w, s, nearest(rm.us, s * HX + 1.6, 0, you), true);
      flash(rm, 0.4); await w(0.35);
    };
    A.scored_on = async function (w) {
      var h = await defSetup(w), you = rm.us[0], s = -1;
      await w(0.1);
      var Tf = await jumpShot(w, h, s, true, true);
      await w(0.1); you.vy = 4.5; you.play('defend', 0.4, false);
      camShot(rm, h, s);
      await w(Tf - 0.1); await swish(w, s, 0.12); celebrate([h], 0.8); await w(0.55);
    };
    A.rebound = async function (w) {
      var off = focusKind === 'offense', s = off ? 1 : -1, you = rm.us[0];
      var shooter = off ? await setup(w, 'us', 1, 2, 0.3) : await setup(w, 'them', 1, 2, 0.3);
      you.goto(s * (HX - 2.2), 1.2); you.speed = 11;
      setCam(rm, s * (HX - 2.6), 1.5, 0.9, 8.2, 3.0, s * 0.3); rm.camK = 3;   // from the baseline corner: the crash to the rim isn't hidden by the wings
      var Tf = await jumpShot(w, shooter, s, false, true);
      await w(Tf);
      await rimOut(w, s, you, true);
      flash(rm, off ? 0.5 : 0.35); shake(rm, 0.08); you.loop('celebrate', 0.7); await w(0.35);
    };
    // ---- AI plays (quick)
    async function ai(w, side, make) {
      var s = side === 'us' ? 1 : -1, off = side === 'us' ? rm.us : rm.them, def = side === 'us' ? rm.them : rm.us;
      var hi = side === 'us' ? 1 + irnd(4) : irnd(5), rot = irnd(5);
      var sh = await setup(w, side, hi, rot, 0.25, true);
      camAct(rm, lerp(sh.tx, s * HX, 0.38), sh.tz * 0.5, s, 9.4); rm.camK = 5.5;
      var drive = Math.random() < 0.35 || sh.dist(s * HX, 0) > 8.5;
      if (drive) await layup(w, sh, s, make, true);
      else { var Tf = await jumpShot(w, sh, s, make, true); camAct(rm, s * (HX - 3.4), sh.z * 0.25, s, 8.4); rm.camK = 4; await w(Tf); }
      if (make) { await swish(w, s, side === 'us' ? 0.7 : 0.1, true); if (side === 'us') sh.loop('celebrate', 0.6); }
      else { var r = nearest(def, s * HX - s * 1.5, 0); await rimOut(w, s, r, false, true); }
    }
    function aiOrTrip(w, side, make, o) {
      var F = o && o.feat;
      if (F && F.bring && F.side === side) return trip(w, side, F, make);
      return ai(w, side, make);
    }
    A.team_score = function (w, o) { return aiOrTrip(w, 'us', true, o); };
    A.opp_score = function (w, o) { return aiOrTrip(w, 'them', true, o); };
    A.team_miss = function (w, o) { return aiOrTrip(w, 'us', false, o); };
    A.opp_miss = function (w, o) { return aiOrTrip(w, 'them', false, o); };
    A._default = async function (w) { await w(0.6); };
    return A;
  }

  // ------------------------------------------------------------------ timers / actions
  function waiter(act) {
    return function (sec) {
      return new Promise(function (res, rej) {
        if (!act.alive) { rej(CANCEL); return; }
        timers.push({ t: now + Math.max(0, sec || 0), res: res, rej: rej, act: act });
      });
    };
  }
  function cancelAct() {
    simSpeed = 1;
    if (!curAct) return;
    var a = curAct; a.alive = false; curAct = null;
    timers = timers.filter(function (t) { if (t.act === a) { t.rej(CANCEL); return false; } return true; });
  }
  function runTimers() {
    if (!timers.length) return;
    var due = [];
    timers = timers.filter(function (t) { if (t.t <= now) { due.push(t); return false; } return true; });
    due.forEach(function (t) { t.res(); });
  }

  // ------------------------------------------------------------------ renderer / loop
  function stageEl() { return (cvs && cvs.parentElement) || document.getElementById('stage'); }
  function resize() {
    if (!R) return;
    var el = stageEl(), r = el ? el.getBoundingClientRect() : { width: 390, height: 380 };
    var w = r.width || (cvs.clientWidth || 390), h = r.height || (cvs.clientHeight || 380);
    if (w < 2 || h < 2) return;
    var dpr = window.devicePixelRatio || 1, dw = w * dpr, dh = h * dpr;
    var sc = Math.max(1, Math.round(dh / TARGET_H));          // integer device-pixel scale => even pixels
    if (sc > 1 && dh / sc < TARGET_H * 0.9) sc--;             // never drop far below ~300px tall (sprite detail)
    // v58.2 (Shine: the full-screen career court looked blurry next to exhibition): a tall stage used to get the same
    // ~300 pixel height as the short one, so it was drawn half as wide and every sprite came out twice as chunky.
    // Keep at least the short stage's width too: the same sharpness at any height (sprites stay pixel art, nearest filter).
    sc = Math.min(sc, Math.max(1, Math.floor(dw / TARGET_W)));
    var ih = Math.max(48, Math.round(dh / sc)), iw = Math.max(48, Math.round(dw / sc));
    var cur = R.getSize(new T.Vector2());
    var resized = cur.x !== iw || cur.y !== ih;
    if (resized) R.setSize(iw, ih, false);
    aspect = iw / ih; if (room) room._vs = null; applyFov();
    if (resized && room && cam) { try { R.render(room.scene, cam); } catch (e) {} }   // v19: resizing clears the picture, so draw it again at once (the stage changing height used to flash black)
  }
  function applyFov() {
    if (!cam) return;
    var f = room ? room.fov : 50, hf = room ? room.hfov : 56;
    var need = 2 * Math.atan(Math.tan(hf * Math.PI / 360) / aspect) * 180 / Math.PI;
    cam.fov = clamp(Math.max(f, need), 20, 95); cam.aspect = aspect; cam.updateProjectionMatrix();
  }
  function updateCamera(dt) {
    var rm = room;
    if (rm.cine) {   // v18: a directed shot (the tutorial flashback)
      var ci = rm.cine, cm = ci.run && rm.match && rm.match.me, cx = 0, cz = 0;
      if (cm) { if (!ci.m0) ci.m0 = { x: cm.x, z: cm.z }; cx = cm.x - ci.m0.x; cz = cm.z - ci.m0.z; }   // v98 run: it keeps up with you (the walk out of the tunnel turning into the game's camera)
      setCam(rm, ci.x + cx, ci.y, ci.z + cz, ci.d, ci.h, ci.yaw, ci.snap); ci.snap = false; rm.camK = ci.k || 3;
    }
    else if (rm.name === 'arena' && (rm.camMode === 'behind' || rm.sideFollow || rm.match) && rm.ball && !rm.hub) followGoal(rm);
    var c = rm.cam, g = rm.goal, k = 1 - Math.exp(-dt * rm.camK);
    if (rm.match && !rm.cine && dt < 0.5) {
      // v67: in a live game the camera has weight. It follows as closely as before, but it eases into a move as well as out
      // of one, so a pass, a cut or a change of ends no longer starts with a jerk
      var V = rm.camV || (rm.camV = { x: 0, y: 0, z: 0, d: 0, h: 0, yaw: 0 }), om = 2 * rm.camK, q = om * dt, ex = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q);
      ['x', 'y', 'z', 'd', 'h', 'yaw'].forEach(function (p) { var e = c[p] - g[p], w = (V[p] + om * e) * dt; V[p] = (V[p] - om * w) * ex; c[p] = g[p] + (e + w) * ex; });
    } else { rm.camV = null; ['x', 'y', 'z', 'd', 'h', 'yaw'].forEach(function (p) { c[p] += (g[p] - c[p]) * k; }); }
    var yaw = c.yaw + Math.sin(now * 0.31) * rm.sway * 0.3;
    var px = c.x + Math.sin(yaw) * c.d, pz = c.z + Math.cos(yaw) * c.d, py = c.y + c.h;
    var sh = rm.shake; rm.shake = Math.max(0, sh - dt * 1.6);
    var j = sh * sh * 0.9;
    cam.position.set(px + rnd(-j, j), py + rnd(-j, j), pz);
    cam.lookAt(c.x + rnd(-j, j) * 0.5, c.y, c.z);
    // v50 MyCareer play: the controls cover the bottom of the full-screen court, so the picture is lifted to keep the
    // play in the open part of the screen
    var vs = rm.match && rm.match.mc ? 0.06 : rm.hub || rm.name === 'title' && hubLift < 0 ? hubLift : 0;
    if (rm.match && rm.match.warm) { rm.vsK = rm.cine && rm.cine.run ? 0 : Math.min(1, (rm.vsK == null ? 1 : rm.vsK) + dt * 1.4); vs *= rm.vsK * rm.vsK * (3 - 2 * rm.vsK); } else rm.vsK = null;   // v98 eased in, coming out of the tunnel
    if (vs !== rm._vs) { rm._vs = vs; var vz2 = R.getSize(new T.Vector2()); if (vs) cam.setViewOffset(vz2.x, vz2.y, 0, Math.round(vz2.y * vs), vz2.x, vz2.y); else cam.clearViewOffset(); }
    rm.camYaw = Math.atan2(px - c.x, pz - c.z);
    rm.camDir.set(Math.sin(rm.camYaw), 0, Math.cos(rm.camYaw));
    rm.camRight.set(Math.cos(rm.camYaw), 0, -Math.sin(rm.camYaw));
    rm.camUp.set(0, 1, 0).applyQuaternion(cam.quaternion);
  }
  var asleep = false;
  Scene.sleep = function (on) { asleep = !!on; };   // v12.2: the draft stage has its own renderer; don't draw both
  function frame(ts) {
    requestAnimationFrame(frame);
    if (asleep) { lastTs = 0; return; }
    var t = ts / 1000, dt = lastTs ? clamp(t - lastTs, 0, 0.1) : 1 / 60; lastTs = t;
    dt *= simSpeed; now += dt;     // playAction(anim, {speed:2}) runs the whole stage (actors, ball, camera, waits) faster
    runTimers();
    if (!room || !R) return;
    try {
      if (room.match) { var gs = S() && S().gaitStat; if (gs) gs.left = 4; matchStep(room, dt); }
      room.actors.forEach(function (a) { a.update(dt); });
      room.tickers.forEach(function (f) { f(dt); });
      updateCamera(dt);
      // v10: a player right in front of the lens (the ref, a defender behind the ball) steps out of the shot
      // v126 while the camera is in on a man who was fouled, nobody stands between it and him; the ball goes with whoever is carrying it
      var fm = room.match && room.foulCam, fk = room.foulK = clamp((room.foulK || 0) + (fm ? 4 : -1.6) * dt, 0, 1), fa = null, fx = 0, fz = 0, fd = 0;
      if (fm) (room.mMap || []).forEach(function (pr) { if (pr[0] === fm) fa = pr[1]; });
      if (fa) { fx = fa.x - cam.position.x; fz = fa.z - cam.position.z; fd = Math.sqrt(fx * fx + fz * fz) || 1; fx /= fd; fz /= fd; }
      if (room.name === 'arena') room.actors.forEach(function (a) {
        var dx = a.x - cam.position.x, dz = a.z - cam.position.z, near = dx * dx + dz * dz < (room.cine && room.cine.near != null ? room.cine.near : fm && a.drv && fa === a ? 0 : 4.4 + 6.6 * fk);   // v20: a directed close-up may let him stay
        if (fa && a !== fa && !near) { var fo = dx * fx + dz * fz; if (fo > 0 && fo < fd - 0.25 && Math.abs(dx * fz - dz * fx) < 0.62) near = true; }
        if (fk && near && !a.hidden) { var bx = room.ball.p.x - a.x, bz = room.ball.p.z - a.z; if (bx * bx + bz * bz < 0.8 && room.ball.p.y > 0.6) room.ball.mesh.visible = room.ball.refl.visible = room.ball.shadow.visible = false; }
        if (a.hidden || a.simOff || (room.gym && room.us.indexOf(a) < 0 && room.them.indexOf(a) < 0)) near = true;   // v19
        a.mesh.visible = !near; if (a.refl) a.refl.visible = !near; a.shadow.visible = !near;
      });
      // screen-aligned billboards: pixel rows stay horizontal, columns vertical (no shear)
      var q = cam.quaternion; room.bbs.forEach(function (m) { m.quaternion.copy(q); if (m.userData.spin) m.rotateZ(m.userData.spin); });
      if (fade > 0) { fade = Math.max(0, fade - dt * 3); fadeMesh.material.opacity = fade; fadeMesh.visible = fade > 0.01; }
      R.render(room.scene, cam);
    } catch (e) { if (!errLogged) { errLogged = true; if (window.console) console.warn('HR.Scene frame error', e); } }
  }
  function disposeRoom(rm) {
    if (!rm) return;
    rm.actors.forEach(function (a) { a.dispose(); });
    if (rm.bowl) rm.bowl.dispose();
    if (rm.car && rm.car.dispose) { try { rm.car.dispose(); } catch (e) {} }
    rm.scene.traverse(function (o) {
      if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose();
      var ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach(function (m) { if (!(m.userData && m.userData.shared)) m.dispose(); });
    });
  }

  // ------------------------------------------------------------------ public API
  function mergeOpts(o) {
    if (!o) return;
    ['look', 'kit', 'oppKit', 'team', 'opp', 'lineups', 'teammates', 'coach'].forEach(function (k) { if (o[k]) opts[k] = o[k]; });
  }
  Scene.init = function (canvas) {
    if (inited) return;
    cvs = canvas || document.getElementById('scene');
    if (!cvs) return;
    try {
      R = new T.WebGLRenderer({ canvas: cvs, antialias: false, alpha: false, powerPreference: 'high-performance' });
    } catch (e) { R = null; inited = true; return; }
    inited = true;
    R.setPixelRatio(1); R.setClearColor(0x05040b, 1);
    var st = cvs.style; st.width = '100%'; st.height = '100%'; st.display = 'block';
    st.imageRendering = 'pixelated';
    if (!st.imageRendering) st.imageRendering = 'crisp-edges';
    cam = new T.PerspectiveCamera(50, 1, 0.1, 120);
    fadeMesh = new T.Mesh(new T.PlaneGeometry(4, 4), new T.MeshBasicMaterial({ color: 0x05040b, transparent: true, opacity: 1, depthTest: false, depthWrite: false, fog: false }));
    fadeMesh.position.z = -0.2; fadeMesh.renderOrder = 999; cam.add(fadeMesh);
    stage = stageEl();
    if (window.ResizeObserver && stage) { try { new ResizeObserver(resize).observe(stage); } catch (e) {} }
    window.addEventListener('resize', resize);
    resize();
    requestAnimationFrame(frame);
    if (curName) build(curName, true);
  };
  var BUILDERS = { title: buildTitle, locker: buildLocker, arena: buildArena, office: buildOffice, city: buildCity };
  function build(name, doFade) {
    if (!R) return;
    cancelAct();
    var b = BUILDERS[name] || buildTitle, rm;
    try { rm = b(); } catch (e) { if (window.console) console.warn('HR.Scene build failed', e); return; }
    if (opts.hub) { try { hubDress(rm, opts.hub); } catch (e) { if (window.console) console.warn('HR.Scene hub', e); } }
    var old = room; room = rm; rm.scene.add(cam);
    if (old && old !== rm) disposeRoom(old);
    if (rm.hero) rm.hero.idle = heroPose || rm.defPose || 'idle';
    if (doFade) fade = 1;
    applyFov(); updateCamera(1);
  }
  Scene.setScene = function (name, o) {
    mergeOpts(o);
    opts.college = (o && o.college) || null;   // v18: only the scene that asks for it gets the college crowd
    opts.host = (o && o.host) || null;         // v98: an away game is on their floor
    opts.gym = (o && o.gym) || null;           // v19: likewise the old school gym
    opts.street = (o && o.street) || null;     // v48: and the street court
    opts.practice = (o && o.practice) || null; // v77: the practice gym
    opts.car = (o && o.car) || null;           // v20: and the car
    opts.hub = (o && o.hub) || null;           // v147: a place in the menu (see THE PLACES IN THE MENU)
    if (!inited) { curName = name; Scene.init(); return; }
    curName = name; heroPose = null; focusKind = 'neutral';
    build(name, true);
  };
  function envKey() {
    try {
      var n = room && room.name;
      return JSON.stringify([opts.team, opts.host, opts.opp, opts.oppKit, opts.kit && opts.kit.primary, opts.kit && opts.kit.secondary,
        n === 'arena' ? opts.lineups : null, n === 'locker' ? [opts.teammates, opts.coach] : null]);
    } catch (e) { return String(Math.random()); }
  }
  Scene.update = function (o) {
    if (!o) return;
    var teamKey = envKey();
    mergeOpts(o);
    if (!room) return;
    var nk = envKey();
    if (nk !== teamKey && room.name !== 'title') {
      // environment colours changed: rebuild (keep camera, no fade)
      var keep = room.cam; build(curName, false); if (room && keep) { room.cam = keep; }
      return;
    }
    if (room.hero) room.hero.setSrc(playerSrc(opts.look || DEF.look, opts.kit || DEF.kit), opts.look || DEF.look);
  };
  Scene.setPose = function (p) {
    heroPose = p || 'idle';
    if (room && room.hero && room.name !== 'arena') { room.hero.idle = heroPose; room.hero.free(); room.hero.t = 0; }
  };
  Scene.setFocus = function (kind, info) {
    focusKind = kind || 'neutral';
    if (!room || room.name !== 'arena') return Promise.resolve();
    cancelAct(); if (room.jobs) room.jobs.length = 0;
    var rm = room, you = rm.us[0];
    // v10: your moment starts with the trip up the floor: who brings it up, the play call, the pass to where it happens
    var B = info && info.bring;
    if (B && (kind === 'offense' || kind === 'defense') && rm.bringUp) {
      var side = kind === 'offense' ? 'us' : 'them';
      if (side === 'them') {   // the attacker becomes them[0], so you (us[0]) are the one guarding him
        var att = null; rm.them.forEach(function (a) { if (a.entry && a.entry.id === B.sh) att = a; });
        var k = att ? rm.them.indexOf(att) : 0;
        if (k > 0) { var t = rm.them[0]; rm.them[0] = rm.them[k]; rm.them[k] = t; }
      }
      var B2 = Object.assign({}, B);
      var tgtA = side === 'us' ? you : rm.them[0];
      // whoever the moment is for ends up with it
      if (side === 'us') { if (B2.h !== 'me') B2.to = 'me'; else B2.to = null; }
      else { var hid = rm.them[0].entry && rm.them[0].entry.id; if (B2.h === hid) B2.to = null; else B2.to = hid; }
      var act = curAct = { alive: true }, w = waiter(act);
      return new Promise(function (res) {
        var safety = setTimeout(res, 6000);
        Promise.resolve().then(function () { return rm.bringUp(w, side, B2, { hold: true, pos: tgtA.entry && tgtA.entry.pos }); })
          .then(function (holder) {
            if (room !== rm) return;
            if (holder && ball_(rm) === holder) rm.staged = { side: side, a: holder };
            if (holder && holder !== tgtA && ball_(rm) === holder) {   // safety net: hand it to the moment's player
              give(rm, tgtA);
              rm.staged = { side: side, a: tgtA };
            }
          })
          .catch(function (e) { if (e !== CANCEL && window.console) console.warn('HR.Scene bring-up', e); })
          .then(function () { if (curAct === act) curAct = null; clearTimeout(safety); res(); });
      });
    }
    try {
      if (kind === 'offense') {
        formation(rm, 'us', 0, false, 0);
        var b = rm.ball, h = handPos(rm, you);
        if (b.holder !== you) { if (b.p.distanceTo(h) < 14) fly(rm, h, 0.35, Math.max(b.p.y, 1.2) + 0.6); setTimeout(function () { if (room === rm && focusKind === 'offense') give(rm, you); }, 360); }
        camClose(rm, you, 1);
      } else if (kind === 'defense') {
        formation(rm, 'them', 0, false, 0);
        var hd = rm.them[0];
        if (rm.ball.holder !== hd) give(rm, hd);
        camClose(rm, you, -1);
      } else camWide(rm, rm.poss === 'them' ? -1 : 1);
    } catch (e) {}
    return Promise.resolve();
  };
  function ball_(rm) { return rm.ball && rm.ball.holder; }
  // v10 camera: 'behind' (follows the ball handler) or 'side' (classic angles)
  Scene.setCamMode = function (m) {
    camPref = m === 'side' ? 'side' : 'behind';
    if (room && room.name === 'arena') { room.camMode = camPref; if (camPref === 'side') camWide(room, room.poss === 'them' ? -1 : 1); }
  };
  Scene.getCamMode = function () { return camPref; };
  Scene.onCue = function (fn) { cueFn = typeof fn === 'function' ? fn : null; };
  // ------------------------------------------------------------------ v11 live game
  function matchStep(rm, dt) {
    var M = rm.match;
    // v67 (smoother live play): the engine always steps in sixtieths of a second, whatever the screen does, and the picture
    // is drawn between the last two steps when they don't line up (a 120 Hz screen, a dropped frame). It used to split
    // uneven frames into uneven steps, which made players' feet and defenders' reactions depend on the phone.
    var k = rm.mSpeed || 1, tot = dt * k, H = 1 / 60, n, step = H, al = 1, i;
    if (k < 0.95) { n = Math.max(1, Math.ceil(tot / H - 0.01)); step = tot / n; rm.mAhead = 0; }   // slow motion: every frame gets its own step
    else {
      // mAhead: how far the engine is past the moment being drawn (0 on a 60 Hz screen: one frame, one step, no added delay)
      var ah = rm.mAhead || 0, even = Math.abs(dt - H) < 0.003; if (even) { tot = H * k; ah *= 0.9; }
      n = clamp(Math.ceil((tot - ah) / H - 1e-4), 0, 16); ah = clamp(ah + n * H - tot, 0, H); if (ah < 1e-4) ah = 0;
      rm.mAhead = ah; al = 1 - ah / H;
    }
    var pv = rm.mPrev || (rm.mPrev = new Map()), keep = function (p) { var v = pv.get(p); if (!v) pv.set(p, v = {}); v.x = p.x; v.y = p.y || 0; v.z = p.z; };
    var mid = function (p, q) { var v = pv.get(p); if (al >= 1 || !v || Math.abs(v.x - p.x) + Math.abs(v.z - p.z) + Math.abs(v.y - (p.y || 0)) > 1.2) { q.x = p.x; q.y = p.y || 0; q.z = p.z; } else { q.x = lerp(v.x, p.x, al); q.y = lerp(v.y, p.y || 0, al); q.z = lerp(v.z, p.z, al); } return q; };
    if (!rm.matchPaused) {
      try {
        for (i = 0; i < n; i++) { if (i === n - 1) { (M.all || []).forEach(keep); (M.refs || []).forEach(keep); keep(M.ball); if (rm.wd) rm.wd.balls.forEach(function (w) { keep(w.b); }); } M.tick(step); }
      } catch (e) { if (!rm.matchErr) { rm.matchErr = true; if (window.console) console.warn('HR.Match tick', e); } }
    } else { rm.mAhead = 0; al = 1; }
    rm.mBall = mid(M.ball, rm.mBall || {});
    var MS = M.ball.st === 'shot' && M.ball.shot, mo = MS && MS.off; if (mo) { var mk1 = 1 - clamp(MS.t / (MS.T || 1), 0, 1); rm.mBall.x += mo[0] * mk1; rm.mBall.y += mo[1] * mk1; rm.mBall.z += mo[2] * mk1; }   // v128 a jumper leaves from his fingertips
    var PV = M.passView ? M.passView((1 - al) * H) : null; if (PV) { rm.mBall.x = PV.x; rm.mBall.y = PV.y; rm.mBall.z = PV.z; } rm.mBallIn = !!(PV && PV.hid);   // v134 a pass leaves from the hand that throws it and gets to the hands that catch it
    if (rm.wd) rm.wd.balls.forEach(function (w) { mid(w.b, w.at); });
    (rm.mMap || []).forEach(function (pr) {
      var p = pr[0], a = pr[1], D = a.drv || (a.drv = {});
      mid(p, D); D.vx = p.vx; D.vz = p.vz; D.fx = p.fx; D.fz = p.fz; D.pose = p.pose; D.frame = p.frame;
      var A = p.act; if (A && A.lat) { D.lx = A.lat[0]; D.lz = A.lat[1]; }
      D.pdir = p.pdir || null; D.hand = p.hand || 1; D.out = p.out || D.hand; D.phase = p.phase; D.acting = !!(p.act || p.co); D.lean = p.lean || 0; D.hdl = p.pose === 'handle' ? p.hdl : null;
      D.fq = p.fq || null; D.jq = p.jq || null; D.mq = p.mq || null; D.tq = p.tq || null; D.def = !!p.def; D.watch = p === M.ball.holder ? null : p.watch || p.lookAt || null;   // v93
      D.noSide = !!p.noSide; a.hidden = !!p.hidden;   // v19: a player the scene is told not to draw, or never to draw in profile
    });
    (rm.refMap || []).forEach(function (pr) {
      var r = pr[0], a = pr[1], D = a.drv || (a.drv = {});
      mid(r, D); D.y = 0; D.fq = D.jq = D.tq = D.mq = null; D.vx = r.vx; D.vz = r.vz; D.fx = r.fx; D.fz = r.fz; D.pose = r.pose; D.frame = r.frame; D.pdir = null; D.hand = 1;
    });
  }
  Scene.startMatch = function (M) {
    if (!room || room.name !== 'arena' || !M) return false;
    cancelAct(); if (room.jobs) room.jobs.length = 0;
    var rm = room, used = [];
    rm.staged = null; rm.markOn = false; rm.sideFollow = false;
    // pair each engine player with his actor (by lineup id, YOU = us[0])
    var find = function (list, p) {
      var a = null;
      if (p.isMe) a = rm.us[0];
      else list.forEach(function (x) { if (!a && used.indexOf(x) < 0 && x.entry && x.entry.id === p.id) a = x; });
      if (!a) list.forEach(function (x) { if (!a && used.indexOf(x) < 0 && (x !== rm.us[0] || rm.noMe)) a = x; });
      used.push(a); return a;
    };
    rm.mMap = [];
    M.teams[0].p.forEach(function (p) { var a = find(rm.us, p); if (a) rm.mMap.push([p, a]); });
    M.teams[1].p.forEach(function (p) { var a = find(rm.them, p); if (a) rm.mMap.push([p, a]); });
    rm.mMap.forEach(function (pr) { pr[1].free(); pr[1].faceAway = false; pr[1].view = 'f'; pr[1].drv = null; });
    // v11.5 the two refs are driven by the engine like the players
    rm.refMap = [];
    if (M.refs && rm.ref) {
      if (!rm.ref2) { rm.ref.setSrc(officialSrc(M.refs[0].seed)); rm.ref2 = new Actor(rm, officialSrc(M.refs[1].seed), { x: M.refs[1].x, z: M.refs[1].z, noFlip: true }); }
      rm.refMap = [[M.refs[0], rm.ref], [M.refs[1], rm.ref2]];
      rm.refMap.forEach(function (pr) { pr[1].view = 'f'; pr[1].drv = null; });
    }
    rm.match = M; rm.mPrev = null; rm.mAhead = 0; rm.matchErr = false; rm.matchPaused = false;
    if (M.contest) {   // v65: the three-point contest
      var mapped = rm.mMap.map(function (pr) { return pr[1]; });
      rm.us.concat(rm.them).forEach(function (a) { if (mapped.indexOf(a) < 0) a.hidden = true; });
      try { contestDress(rm, M); } catch (e) { if (window.console) console.warn('HR.Scene contest', e); }
    } else contestClear(rm);
    warmDress(rm, M);
    matchStep(rm, 0.0001);
    followGoal(rm, true);
    return true;
  };
  Scene.stopMatch = function () {
    if (!room) return;
    room.match = null; warmClear(room);
    (room.mMap || []).forEach(function (pr) { pr[1].drv = null; pr[1].stop(); });
    (room.refMap || []).forEach(function (pr) { pr[1].drv = null; pr[1].stop(); });
    room.mMap = null; room.refMap = null;
  };
  // ------------------------------------------------------------------ v65 (Shine): ALL-STAR WEEKEND on the arena floor
  // The All-Star Game's line changes: the engine swapped who stands in a slot, the actor in that slot changes face and number
  Scene.matchSubs = function (M) {
    var rm = room; if (!rm || rm.match !== M || !rm.mMap) return;
    rm.mMap.forEach(function (pr) {
      var old = pr[0], T = M.teams[old.team], np = T && T.p[old.i];
      if (!np || np === old) return;
      pr[0] = np; var a = pr[1]; if (np.isMe || a === rm.us[0] && !rm.noMe) return;
      var pl = np.pl || {}, look = pl.look && typeof pl.look === 'object' ? pl.look : null;
      a.entry = pl; a.setSrc(look ? playerSrc(look, kitFor(a.kitBase || DEF.kit, pl.number)) : npcSrc(300 + old.i * 13, kitFor(a.kitBase || DEF.kit, pl.number)), look);
    });
  };
  // ------------------------------------------------------------------ v98 the shootaround: a ball for everybody
  // The match has the balls (M.warmBalls()); each one is drawn like the game's own, and not at all while the man who has it
  // is in a pose with the ball painted in. The officials aren't out yet.
  function warmClear(rm) {
    var W = rm && rm.wd; if (!W) return; rm.wd = null;
    W.balls.forEach(function (w) { [w.m, w.r].forEach(function (o) { rm.scene.remove(o); var i = rm.bbs.indexOf(o); if (i >= 0) rm.bbs.splice(i, 1); }); rm.scene.remove(w.sh); });
    [rm.ref, rm.ref2].forEach(function (a) { if (a) a.hidden = false; });
  }
  function warmDress(rm, M) {
    warmClear(rm); if (!M.warm) return;
    var bm = rm.ball.mesh, W = rm.wd = { balls: M.warmBalls().map(function (b) {
      var m = add(rm, new T.Mesh(bm.geometry, bm.material)), r = add(rm, new T.Mesh(bm.geometry, bm.material)); rm.bbs.push(m, r); m.userData.spin = Math.random() * 6;
      return { b: b, at: {}, m: m, r: r, sh: blob(rm, 0.45) };
    }) };
    [rm.ref, rm.ref2].forEach(function (a) { if (a) a.hidden = true; });
    if (rm.wdTick) return; rm.wdTick = true;
    rm.tickers.push(function (dt) {
      W = rm.wd; var C = rm.match; if (!W || !C) return;
      W.balls.forEach(function (w) {
        var H = w.b.holder, on = !(H && C.ballInSprite(H) && spritesOK()), y = Math.max(BR, w.at.y), k = clamp(1 - y * 0.12, 0.3, 1);
        w.m.visible = w.r.visible = w.sh.visible = on; if (!on) return;
        w.m.userData.spin += dt * (w.b.st === 'shot' ? 12 : w.b.st === 'loose' ? 6 : 0); w.r.userData.spin = -w.m.userData.spin;
        w.m.position.set(w.at.x, y, w.at.z); w.r.position.set(w.at.x, -y, w.at.z); w.sh.position.set(w.at.x, 0.016, w.at.z); w.sh.scale.set(0.45 * k, 1, 0.45 * k);
      });
    });
  }
  // what the ten men are wearing: outfits(fn) puts fn(look, 'us' | 'them', number) on each of them, outfits(null) puts the
  // uniforms back
  Scene.outfits = function (fn) {
    var rm = room; if (!rm || rm.name !== 'arena' || !rm.us) return false;
    ['us', 'them'].forEach(function (side) {
      rm[side].forEach(function (a) {
        var S0 = a.src0; if (!fn) { if (S0) { a.src0 = null; a.setSrc(S0[0], S0[1]); } return; }
        S0 = S0 || (a.src0 = [a.src, a.look]); var kit = S0[0].kit, l = S0[1]; if (!l || !kit) { a.src0 = null; return; }
        var q = fn(l, side, kit.number); a.setSrc(playerSrc(q, kit), q);
      });
    });
    return true;
  };
  // The three-point contest (contest.js): the racks round the arc, the money balls, the balls in the air, the camera
  function moneyBallCanvas(bc) {
    var c = mk(bc.width, bc.height), g = ctx(c); g.drawImage(bc, 0, 0);
    var d = g.getImageData(0, 0, c.width, c.height), px = d.data, C3 = [[226, 46, 58], [244, 244, 250], [44, 86, 224]];
    for (var y = 0; y < c.height; y++) for (var x = 0; x < c.width; x++) {
      var i = (y * c.width + x) * 4; if (px[i + 3] < 128) continue;
      var lum = (px[i] + px[i + 1] + px[i + 2]) / 3; if (lum < 70) continue;
      var cc = C3[Math.floor((x + y) / 3) % 3], k = clamp(lum / 140, 0.6, 1.1);
      px[i] = Math.min(255, cc[0] * k); px[i + 1] = Math.min(255, cc[1] * k); px[i + 2] = Math.min(255, cc[2] * k);
    }
    g.putImageData(d, 0, 0); return c;
  }
  function contestClear(rm) {
    var cd = rm && rm.cd; if (!cd) return;
    rm.scene.remove(cd.grp);
    cd.bbs.forEach(function (m) { rm.scene.remove(m); var i = rm.bbs.indexOf(m); if (i >= 0) rm.bbs.splice(i, 1); });
    rm.cd = null;
  }
  function contestDress(rm, M) {
    contestClear(rm);
    var grp = new T.Group(); rm.scene.add(grp);
    var bc = sp('ball', []), btx = bc ? etex('ballTex', function () { return bc; }) : null, mtx = bc ? etex('ballTexMoney', function () { return moneyBallCanvas(bc); }) : null;
    var mat = btx ? basic({ map: btx, alphaTest: 0.5, side: T.DoubleSide }) : basic({ color: 0xe8772e, side: T.DoubleSide });
    var mmat = mtx ? basic({ map: mtx, alphaTest: 0.5, side: T.DoubleSide }) : basic({ color: 0x3a5ae0, side: T.DoubleSide });
    var geo = new T.PlaneGeometry(BALL_S, BALL_S), cd = rm.cd = { grp: grp, mat: mat, mmat: mmat, bbs: [], racks: [], fly: [] };
    var frame = phong({ color: 0x2b2a3a }), shelf = phong({ color: 0x9a98b4 }), star = phong({ color: 0xffd23f, emissive: 0x5a4400 });
    var ballMesh = function () { var b = new T.Mesh(geo, mat); rm.scene.add(b); rm.bbs.push(b); cd.bbs.push(b); var sh = blob(rm, 0.32); rm.scene.remove(sh); grp.add(sh); b.userData.sh = sh; return b; };
    M.stations().forEach(function (s) {
      var g = new T.Group(); grp.add(g);
      var ux = s.x - HX, uz = s.z, L = Math.sqrt(ux * ux + uz * uz) || 1; ux /= L; uz /= L;
      g.position.set(s.rx, 0, s.rz); g.rotation.y = -Math.atan2(uz, ux);
      var balls = [];
      if (s.kind === 'deep') {   // the deep ball sits on a gold pedestal
        var pd = new T.Mesh(new T.CylinderGeometry(0.2, 0.26, 0.82, 12), star); pd.position.set(0, 0.41, 0); g.add(pd);
        var b0 = ballMesh(); b0.userData.p = new V3(s.rx, 0.82 + BR, s.rz); balls.push(b0);
      } else {
        var top = new T.Mesh(new T.BoxGeometry(1.2, 0.06, 0.32), shelf); top.position.set(0, 0.78, 0); g.add(top);
        var low = new T.Mesh(new T.BoxGeometry(1.2, 0.05, 0.32), frame); low.position.set(0, 0.24, 0); g.add(low);
        [[-0.56, -0.13], [-0.56, 0.13], [0.56, -0.13], [0.56, 0.13]].forEach(function (q) { var lg = new T.Mesh(new T.BoxGeometry(0.05, 0.8, 0.05), frame); lg.position.set(q[0], 0.4, q[1]); g.add(lg); });
        for (var k = 0; k < 5; k++) {   // ball 0 nearest the shooter, the money ball at the far end
          var off = -0.46 + k * 0.23, b = ballMesh();
          b.userData.p = new V3(s.rx + ux * off, 0.81 + BR, s.rz + uz * off); balls.push(b);
        }
      }
      balls.forEach(function (b) { b.position.copy(b.userData.p); b.userData.sh.position.set(b.userData.p.x, 0.79, b.userData.p.z); b.userData.sh.visible = false; });
      cd.racks.push(balls);
    });
    for (var f = 0; f < 6; f++) { var fb = ballMesh(); fb.visible = false; cd.fly.push(fb); }
    if (!rm.cdTick) {
      rm.cdTick = true;
      rm.tickers.push(function (dt) {
        var C = rm.match, cd2 = rm.cd; if (!cd2 || !C || !C.contest) { if (cd2 && !C) contestClear(rm); return; }
        var R = C.racksView();
        cd2.racks.forEach(function (balls, si) { var rk = R[si] || []; balls.forEach(function (b, k) { var x = rk[k]; b.visible = !!(x && x.on); b.material = x && x.money ? cd2.mmat : cd2.mat; }); });
        var F = C.balls || [];
        cd2.fly.forEach(function (b, i) {
          var x = F[i]; b.visible = !!x; b.userData.sh.visible = !!x;
          if (!x) return;
          b.position.set(x.x, Math.max(BR, x.y), x.z); b.material = x.money ? cd2.mmat : cd2.mat;
          b.userData.spin = (b.userData.spin || 0) + dt * (x.st === 'fly' ? 11 : 5);
          var sk = clamp(1 - x.y * 0.12, 0.3, 1); b.userData.sh.position.set(x.x, 0.016, x.z); b.userData.sh.scale.set(0.45 * sk, 1, 0.45 * sk);
        });
      });
    }
  }
  function contestCam(rm, M, snap) {
    var T = M.turn, p = T ? T.p : null; rm.atk = 1;
    if (!p || M.done || (T.st === 'over' && T.t > 0.9)) { setCam(rm, HX - 5.5, 1.4, 0, 12.5, 4.6, -0.5, snap); rm.camK = 1.4; return; }
    var vx = p.x - HX, vz = p.z, dd = Math.sqrt(vx * vx + vz * vz) || 1;
    var ux = vx / dd * 0.65 - 0.35, uz = vz / dd * 0.65 + 0.12, ul = Math.sqrt(ux * ux + uz * uz) || 1; ux /= ul; uz /= ul;
    var la = T.st === 'move' ? 1.4 : 2.1, tx = p.x - ux * la, tz = p.z - uz * la, intro = T.st === 'intro';
    setCam(rm, tx, 1.5, tz, intro ? 5.2 : 6.6, intro ? 1.6 : 2.7, Math.atan2(ux, uz), snap);
    rm.camK = intro ? 1.6 : 2.4;
  }
  Scene.pauseMatch = function (on) { if (room) room.matchPaused = !!on; };
  Scene.setMatchSpeed = function (k) { if (room) room.mSpeed = clamp(+k || 1, 0.02, 8); };
  // v18 (the tutorial flashback): a directed camera, the crowd's mood, and a nudge for the picture
  //   cine({ x, y, z, d, h, yaw, k, snap }): look at (x, y, z) from d metres away, h above it, round by yaw; null hands the camera back
  //   crowd({ hype 0..1, burst 0..1, rate }): how hard the stands bounce, an eruption on top (it fades by itself), their time scale
  //   fx({ shake, flash, halo 0..1 }): halo is a light caught behind the ball; marker(on): the YOU arrow and ring
  Scene.cine = function (o) {
    if (!room) return; if (!o) { room.cine = null; return; }
    var c = room.cine || (room.cine = { x: room.cam.x, y: room.cam.y, z: room.cam.z, d: room.cam.d, h: room.cam.h, yaw: room.cam.yaw, k: 3 });
    for (var k in o) c[k] = o[k];
  };
  // ------------------------------------------------------------------ v85 (Shine): PLAY BY MOMENTS, the arena while the game sims
  // The empty floor from high on the sideline, a giant board standing behind the far one (the page draws it: simQuad says
  // where its corners are on the screen) and a coloured mark on the floor for every play, its white edge toward the rim.
  //   simView({ side: 1 | -1 }) turns it on / leans it to that end; simView(null) gives the arena back to the match
  //   simMark({ x, z, s, color, from }): the play just made. from = true draws it from the spot to the rim (a shot); null clears
  var SIM_N = 9;
  function simCam(rm, snap) {
    var V = rm.simV, tall = clamp((1.15 - aspect) / 0.65, 0, 1), s = V.side;
    V.w = lerp(21, 24.5, tall); V.h = lerp(6.6, 13.2, tall); V.y0 = 1.75; V.z = -9.7; V.cx = s * lerp(1.6, 0.7, tall);
    Scene.cine({ x: s * lerp(2.2, 2.5, tall), y: lerp(2.2, 3.4, tall), z: lerp(-2.5, -1.2, tall), d: lerp(21, 19.5, tall), h: lerp(8.6, 10.5, tall), yaw: s * lerp(0.2, 0.2, tall), k: 2.2, snap: !!snap, near: 0 });
  }
  Scene.simView = function (o) {
    var rm = room; if (!rm || !rm.hoops) return false;
    if (!o) {
      if (!rm.simV) return false;
      rm.simV.g.visible = false; rm.simV = null; rm.cine = null; rm.hideMark = false;
      rm.actors.forEach(function (a) { a.simOff = false; });
      if (rm.match) { fade = Math.max(fade, 0.9); followGoal(rm, true); updateCamera(1); }
      return true;
    }
    var first = !rm.simV, V = rm.simV;
    if (first) {
      var g = rm.simG;
      if (!g) {
        g = rm.simG = new T.Group(); g.userData.m = []; add(rm, g);
        var sq = function (mat, ro) { var q = new T.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2); q.translate(0.5, 0, 0); var m = new T.Mesh(q, mat); m.renderOrder = ro; return m; };
        for (var i = 0; i < SIM_N; i++) {
          var k = { on: false, g: new T.Group(), c: basic({ transparent: true, depthWrite: false, fog: false }), e: basic({ color: 0xffffff, transparent: true, depthWrite: false, fog: false }), o: basic({ color: 0x0a0918, transparent: true, depthWrite: false, fog: false }) };
          k.back = sq(k.o, 2); k.fill = sq(k.c, 2); k.edge = sq(k.e, 2); k.g.add(k.back); k.g.add(k.fill); k.g.add(k.edge); k.g.visible = false; g.add(k.g); g.userData.m.push(k);
        }
        rm.tickers.push(function (dt) { if (rm.simV) simMarks(rm, dt); });
      }
      g.visible = true; V = rm.simV = { side: 1, g: g };
      rm.hideMark = true;
      (rm.us || []).concat(rm.them || []).forEach(function (a) { a.simOff = true; }); (rm.refMap || []).forEach(function (pr) { pr[1].simOff = true; }); if (rm.ref) rm.ref.simOff = true;
      fade = Math.max(fade, 0.9);
    }
    if (o.side) V.side = o.side < 0 ? -1 : 1;
    simCam(rm, first); if (first) updateCamera(1);
    return true;
  };
  Scene.simMark = function (o) {
    var rm = room, V = rm && rm.simV; if (!V) return; var L = V.g.userData.m;
    if (!o) { L.forEach(function (k) { k.on = false; k.g.visible = false; }); return; }
    var k = L.pop(); L.unshift(k);
    var hx = (o.s < 0 ? -1 : 1) * HX, dx = hx - o.x, dz = -o.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
    k.on = true; k.t = 0; k.x = o.x; k.z = o.z; k.rot = Math.atan2(-dz, dx); k.len = o.from ? Math.max(2.1, d) : 2.1; k.cur = 0.2; k.c.color.set(o.color || '#ff5a4e'); k.g.visible = true;
  };
  function simMarks(rm, dt) {
    rm.ball.mesh.visible = rm.ball.refl.visible = rm.ball.shadow.visible = false;
    rm.simG.userData.m.forEach(function (k, i) {
      if (!k.on) return; k.t += dt;
      var want = i === 0 ? k.len : 2.1; k.cur += (want - k.cur) * (1 - Math.exp(-dt * (i ? 9 : 13)));
      var w = 1.6, a = i === 0 ? 0.97 : clamp(0.9 - i * 0.085, 0.2, 1), y = 0.03 + (SIM_N - i) * 0.002, e = Math.min(0.26, k.cur * 0.3);
      k.g.position.set(k.x, y, k.z); k.g.rotation.y = k.rot;
      k.back.position.set(-0.1, 0, 0); k.back.scale.set(k.cur + 0.2, 1, w + 0.2); k.fill.scale.set(k.cur - e, 1, w); k.edge.position.set(k.cur - e, 0.001, 0); k.edge.scale.set(e, 1, w);
      k.c.opacity = a; k.e.opacity = a; k.o.opacity = a * 0.55;
      var ro = 2 + (SIM_N - i) * 0.01; k.back.renderOrder = ro; k.fill.renderOrder = ro + 0.002; k.edge.renderOrder = ro + 0.004;
    });
  }
  // the board's corners on the screen (0..1 across and down the canvas), top left, top right, bottom right, bottom left
  Scene.simQuad = function () {
    var rm = room, V = rm && rm.simV; if (!V) return null;
    if (V.asp !== aspect) { V.asp = aspect; simCam(rm); }
    var x0 = V.cx - V.w / 2, x1 = V.cx + V.w / 2, y1 = V.y0 + V.h;
    var q = [[x0, y1], [x1, y1], [x1, V.y0], [x0, V.y0]].map(function (c) { return Scene.project(c[0], c[1], V.z); });
    return q[0] && q[1] && q[2] && q[3] ? { q: q, w: V.w, h: V.h } : null;
  };
  // v46 (Shine): "it will show you courtside with your outside fit before letting you spectate the game". Two courtside
  // chairs at the far sideline between the benches, you in your street clothes (and her, when you brought her), seated.
  //   courtside({ look, her: { look } }) -> { x, y, z } the spot to aim a cine() at; courtside(null) takes them away
  function seatedSrc(look, kit, opt) {
    return function (p, f) {
      if (p !== 'celebrate') { var sc = sp('seated', [look, kit, 'co_sit', f, 1, opt]); if (sc) return sc; }   // v47 the real sit (sprites.js)
      var src = sp('player', [look, kit, (p === 'celebrate' ? 'celebrate' : 'co_sit'), f]) || sp('player', [look, kit, 'idle', 0]); if (!src || p === 'celebrate') return src;
      var H = src.height, Wd = src.width, hipB = Math.round(21 + (H - 54) * 0.6), kneeB = Math.round(hipB * 0.5), cut = hipB - kneeB;
      var c = mk(Wd, H - cut), g = c.getContext('2d'), split = H - hipB + 3, sh = 4, y2 = split + cut, ww = Wd * 1.14;
      g.drawImage(src, 0, 0, Wd, split, 0, 0, Wd, split); g.drawImage(src, 0, y2, Wd, sh, (Wd - ww) / 2, split, ww, sh);
      g.drawImage(src, 0, y2 + sh, Wd / 2, H - y2 - sh, -2, split + sh, Wd / 2, H - y2 - sh); g.drawImage(src, Wd / 2, y2 + sh, Wd / 2, H - y2 - sh, Wd / 2 + 2, split + sh, Wd / 2, H - y2 - sh);
      return c;
    };
  }
  Scene.courtside = function (o) {
    var rm = room; if (!rm || rm.name !== 'arena') return null;
    if (rm.cs) { rm.cs.forEach(function (x) { if (x.mesh) { rm.scene.remove(x.mesh); if (x.shadow) rm.scene.remove(x.shadow); if (x.refl) rm.scene.remove(x.refl); var i = rm.actors.indexOf(x); if (i >= 0) rm.actors.splice(i, 1); } else rm.scene.remove(x); }); rm.cs = null; }
    if (!o || !o.look) return null;
    rm.cs = [];
    var z = -9.05, xs = o.her ? [0.15, 0.95] : [0.55], kit = { primary: '#ffffff', secondary: '#ffffff', number: '' };
    var seatM = phong({ color: 0x1a1a24 }), legM = phong({ color: 0x8a8a94 });
    xs.forEach(function (x) { rm.cs.push(box(rm, 0.62, 0.08, 0.55, seatM, x, 0.46, z - 0.05), box(rm, 0.62, 0.6, 0.08, seatM, x, 0.78, z - 0.32), box(rm, 0.05, 0.46, 0.05, legM, x - 0.26, 0.23, z + 0.18), box(rm, 0.05, 0.46, 0.05, legM, x + 0.26, 0.23, z + 0.18)); });
    var me = new Actor(rm, seatedSrc(o.look, kit), { x: xs[0], z: z + 0.22, emissive: '#3a3450', noFlip: true, look: o.look }); rm.cs.push(me);
    if (o.her && o.her.look) rm.cs.push(new Actor(rm, seatedSrc(o.her.look, kit), { x: xs[1], z: z + 0.22, emissive: '#3a3450', noFlip: true, look: o.her.look }));
    return { x: (xs[0] + xs[xs.length - 1]) / 2, y: 0.85, z: z };
  };
  Scene.camState = function () { return room ? { x: room.cam.x, y: room.cam.y, z: room.cam.z, d: room.cam.d, h: room.cam.h, yaw: room.cam.yaw, gx: room.goal.x, gy: room.goal.y, gz: room.goal.z, gd: room.goal.d, gh: room.goal.h, gyaw: room.goal.yaw } : null; };
  Scene.crowd = function (o) {
    var K = room && room.crowdCtl; if (!K || !o) return;
    if (o.hype != null) K.hype = clamp(+o.hype, 0, 1.2); if (o.burst != null) K.burst = Math.max(K.burst, clamp(+o.burst, 0, 1)); if (o.rate != null) K.rate = clamp(+o.rate, 0, 2);
  };
  Scene.fx = function (o) { if (!room || !o) return; if (o.shake) shake(room, o.shake); if (o.flash && room.flash != null) flash(room, o.flash); if (o.halo != null) room.haloK = clamp(+o.halo || 0, 0, 1); };
  Scene.marker = function (on) { if (room) room.hideMark = !on; };
  // v20: the car's controls (null when this arena was built without one), and the picture as it is right now on a canvas of
  // its own (the flashback lays it over the next shot and lets it go, so one memory can dissolve into another)
  Scene.car = function () { return (room && room.car) || null; };
  Scene.grab = function () {
    if (!R || !room || !cam || !cvs) return null;
    try { R.render(room.scene, cam); var c = mk(cvs.width, cvs.height); c.getContext('2d').drawImage(cvs, 0, 0); return c; } catch (e) { return null; }
  };
  // v13: 0 = you're in the play (camera in behind the ball), 1 = the game is simulating (higher and wider)
  Scene.setSimView = function (k) { if (room) room.simK = clamp(+k || 0, 0, 1); };
  // v13: which way "right" and "up" on the screen point on the floor, for the dribble circle
  Scene.camBasis = function () {
    if (!room || !room.camDir) return null;
    return { rx: room.camRight.x, rz: room.camRight.z, fx: -room.camDir.x, fz: -room.camDir.z };
  };
  // v13.1: where a point of the court is on the screen (0..1 across and down the canvas), for the shot meter beside your player
  var projV = null;
  Scene.project = function (x, y, z) {
    if (!room || !cam || typeof THREE === 'undefined') return null;
    projV = projV || new THREE.Vector3();
    projV.set(x, y, z).project(cam);
    return projV.z > 1 ? null : { x: (projV.x + 1) / 2, y: (1 - projV.y) / 2 };
  };
  // the engine's moments that the arena reacts to: nets, rims, the crowd, the camera
  Scene.matchEvent = function (type, o) {
    var rm = room; if (!rm || !rm.match || !rm.hoops) return;
    o = o || {};
    var side = function (team) { return rm.match.teams[team].s; };
    if (rm.bowl) bowlEvent(rm, type, o);   // v118
    if (rm.street) {   // v48 the park reacts
      var K = rm.street;
      if (type === 'score') K.burst = Math.max(K.burst, o.poster ? 3.0 : o.show ? 2.4 : o.kind === 'dunk' ? 1.6 : o.three ? 1.3 : 0.9);
      else if (type === 'ankles' || type === 'block') K.burst = Math.max(K.burst, type === 'ankles' && !o.fall ? 0.6 : 1.4);
      else if (type === 'steal') K.burst = Math.max(K.burst, 1.0);
      else if (type === 'beat') K.burst = Math.max(K.burst, 0.5);
      else if (type === 'buzzer' && o.final) K.burst = 3.0;
      if (type === 'check') { fade = Math.max(fade, 0.85); followGoal(rm, true); updateCamera(1); }
    }
    if (rm.practice) {   // v77 a quiet gym: the net and the rim, a cut back to the top between reps
      if (type === 'repstart' && o.mode !== 'spot') { fade = Math.max(fade, 0.85); followGoal(rm, true); updateCamera(1); return; }
    }
    if (type === 'warmnet') { var hw = rm.hoops[side(o.team)]; if (hw) { if (o.make) hw.swT = now; if (!o.make || o.kind === 'dunk') { hw.wbT = now; hw.wbA = o.kind === 'dunk' ? 0.3 : 0.08; } } return; }   // v98 somebody else's shot
    if (type === 'score') {
      var h = rm.hoops[side(o.team)]; if (h) { h.swT = now; }
      if (o.poster) { if (h) { h.wbT = now; h.wbA = 0.6; } shake(rm, 0.95); flash(rm, 1); if (rm.crowdCtl) rm.crowdCtl.burst = Math.max(rm.crowdCtl.burst, 2.5); }   // v59 the poster rocks the building
      else if (o.kind === 'dunk') { if (h) { h.wbT = now; h.wbA = o.show ? 0.45 : 0.35; } shake(rm, o.show ? 0.7 : 0.55); flash(rm, o.show ? 1 : 0.8); if (o.show && rm.crowdCtl) rm.crowdCtl.burst = Math.max(rm.crowdCtl.burst, 2); }   // v113 showtime gets them up
      else if (o.three || o.and1) flash(rm, o.team === 0 ? 0.7 : 0.3);
      else flash(rm, o.team === 0 ? 0.35 : 0.12);
    } else if (type === 'miss') { var h2 = rm.hoops[side(o.team)]; if (h2) { h2.wbT = now; h2.wbA = 0.12; } }
    else if (type === 'hang') { var h3 = rm.hoops[side(o.team)]; if (h3) { h3.hgT = now; h3.hgD = o.T; } }   // v94
    else if (type === 'block') { var bg = o.how && o.how !== 'swat'; shake(rm, bg ? 0.6 : 0.4); flash(rm, bg ? 0.75 : 0.5); if (o.how === 'pin') { var hb = rm.hoops[rm.match.teams[1 - o.team].s]; if (hb) { hb.wbT = now; hb.wbA = 0.4; } } if (rm.crowdCtl) rm.crowdCtl.burst = Math.max(rm.crowdCtl.burst, o.team === 0 ? (bg ? 2 : 1.4) : 0.5); }   // v134
    else if (type === 'ankles') { if (o.fall) { shake(rm, 0.4); flash(rm, o.team === 0 ? 0.5 : 0.25); } else if (o.byMe) shake(rm, 0.12); }   // v51
    else if (type === 'buzzer') flash(rm, 0.5);
    else if (type === 'knock') { if (o.fall || o.me || o.byMe) shake(rm, o.fall ? 0.14 + 0.16 * o.hard : 0.08); }   // v126
    else if (type === 'down') shake(rm, 0.16 + 0.24 * o.hard);
    else if (type === 'hype') { flash(rm, o.team === 0 ? 0.35 : 0.15); if (rm.crowdCtl && !o.floor) rm.crowdCtl.burst = Math.max(rm.crowdCtl.burst, o.team === 0 ? 0.9 : 0.25); if (rm.street) rm.street.burst = Math.max(rm.street.burst, 1.1); }
    else if (type === 'bump' && (o.me || o.byMe) && !o.post) shake(rm, 0.1);
    else if (type === 'reachteach') { if (o.byMe) shake(rm, 0.15); if (rm.street) rm.street.burst = Math.max(rm.street.burst, 0.9); }   // v56   // v55 contact on the drive
  };
  Scene._debug = function () { return { room: room, cam: cam, R: R, now: now }; };
  Scene.playAction = function (anim, o) {
    return new Promise(function (resolve) {
      var done = false, safety, act = null;
      function fin() { if (!done) { done = true; clearTimeout(safety); if (!curAct || curAct === act) simSpeed = 1; resolve(); } }
      try {
        if (!room || room.name !== 'arena' || !room.actions) { setTimeout(fin, 30); return; }
        cancelAct(); if (room.jobs) room.jobs.length = 0;
        var sp_ = +(o && o.speed); sp_ = sp_ > 0 ? clamp(sp_, 0.25, 4) : 1;
        act = curAct = { alive: true }; simSpeed = sp_;
        var rm = room, fn = rm.actions[anim] || rm.actions._default;
        safety = setTimeout(fin, (o && o.feat ? 9000 : 3200) / Math.min(1, sp_));
        Promise.resolve().then(function () { return fn(waiter(act), o || {}); })
          .catch(function (e) { if (e !== CANCEL && window.console) console.warn('HR.Scene action', anim, e); })
          .then(function () { if (curAct === act) curAct = null; fin(); });
      } catch (e) { setTimeout(fin, 30); }
    });
  };
})();
