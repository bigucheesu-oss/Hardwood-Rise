// Hardwood Rise — v31 HR.EndorseUI (Shine): the shoe company at the door, the negotiation, the local companies, the
// signature shoe, and the BUSINESS screen. endorse.js decides everything (offers, money, memory); this file only shows it.
//
// HR.EndorseUI.play(ctx) -> Promise   plays whatever is waiting (Endorse.pending): a shoe brand's door-knock reveal and
//   its three choices (and the negotiation if you pick it), a local company's short visit, or a signature shoe reveal.
// HR.EndorseUI.negotiate(ctx, id) -> Promise<'signed' | 'table' | 'declined' | 'walked'>
// HR.EndorseUI.business(ctx) -> opens the BUSINESS screen (deals, offers, the city's companies, the shoe brands)
// ctx = { app, Snd, st, fast, me: { look, kit, name }, act(id, a, arg), offer(id), view(), pending(), promo(a), save, onChange }
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var EN = function () { return HR.Endorse; }, SP = function () { return HR.Sprites; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function M(k) { return EN().money(k); }
  function MK(k) { return EN().moneyK(k); }
  function fansTxt(n) { n = Math.round(+n || 0); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n); }
  var reduced = false; try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { reduced = false; }

  // ------------------------------------------------------------------ timing: every wait can be skipped by a tap
  function Ctl(fast) { return { k: fast ? 0.3 : 1, skip: false, timers: [] }; }
  function wait(ms, c) {
    return new Promise(function (res) {
      if (c && c.skip) return res();
      var t = setTimeout(function () { res(); }, ms * (c ? c.k : 1));
      if (c) c.timers.push([t, res]);
    });
  }
  function skipAll(c) { if (c.skip) return; c.skip = true; c.timers.forEach(function (x) { clearTimeout(x[0]); x[1](); }); c.timers = []; }

  // ------------------------------------------------------------------ sound (synthesized with the game's own Snd)
  function sfx(Snd, n, b) {
    if (!Snd || !Snd.tone) return;
    try {
      if (n === 'knock') [0, 0.24, 0.48].forEach(function (d) { Snd.tone(120, 0.11, 'sine', 0.22, -50, d); Snd.tone(70, 0.09, 'triangle', 0.12, -20, d); if (Snd.ctx) setTimeout(function () { Snd.noise(0.05, 0.12, 380); }, d * 1000); });
      else if (n === 'creak') { Snd.tone(150, 0.9, 'sawtooth', 0.018, 90); Snd.tone(210, 0.7, 'sawtooth', 0.012, -40, 0.25); Snd.noise(0.5, 0.025, 600); }
      else if (n === 'hum') { Snd.tone(55, 2.2, 'sine', 0.05, 8); Snd.tone(110, 2.2, 'sine', 0.02, 4); }
      else if (n === 'reveal') {
        var base = b === 'vest' ? [784, 988, 1175, 1568, 1976] : b === 'boxis' ? [659, 880, 1047, 1319, 1760, 2093] : [1047, 1319, 1568, 2093, 2637, 3136, 4186];
        base.forEach(function (f, i) { Snd.tone(f, 0.5, b === 'vest' ? 'sine' : 'triangle', 0.035, 0, i * (b === 'swish' ? 0.045 : 0.07)); Snd.tone(f * 2, 0.25, 'sine', 0.012, 0, i * 0.05 + 0.02); });
        var pad = b === 'vest' ? [196, 294, 392] : b === 'boxis' ? [262, 330, 392, 494] : [262, 330, 392, 523];
        pad.forEach(function (f) { Snd.tone(f, 1.8, 'sine', 0.03, 0, 0.12); });
        if (b === 'swish') { Snd.noise(0.6, 0.07, 5200); [2637, 3136, 3520, 4186, 4699].forEach(function (f, i) { Snd.tone(f, 0.18, 'square', 0.012, 0, 0.45 + i * 0.06); }); }
        if (b === 'vest') { Snd.tone(1568, 1.6, 'sine', 0.03, 0, 0.35); }
        if (b === 'boxis') { Snd.tone(1319, 1.2, 'sine', 0.025, 0, 0.5); Snd.tone(1760, 1.2, 'sine', 0.02, 0, 0.62); }
      }
      else if (n === 'tw') [1568, 2093, 2637].forEach(function (f, i) { Snd.tone(f, 0.25, 'sine', 0.02, 0, i * 0.04 + Math.random() * 0.03); });
      else if (n === 'stamp') { Snd.tone(90, 0.25, 'sine', 0.2, -40); Snd.noise(0.12, 0.12, 300); }
      else if (n === 'ring') [0, 0.5].forEach(function (d) { for (var i = 0; i < 6; i++) Snd.tone(i % 2 ? 1320 : 1180, 0.05, 'square', 0.025, 0, d + i * 0.055); });
      else if (n === 'paper') Snd.noise(0.35, 0.06, 2600);
      else if (Snd.play) Snd.play(n);
    } catch (e) { /* sound is optional */ }
  }
  // a typed line, one blip a letter in the speaker's pitch
  function typeLine(node, text, c, Snd, pitch) {
    return new Promise(function (res) {
      if (!node) return res();
      if (c.skip || reduced) { node.textContent = text; return res(); }
      var i = 0, tick = function () {
        if (c.skip) { node.textContent = text; return res(); }
        i++; node.textContent = text.slice(0, i);
        var ch = text.charAt(i - 1);
        if (Snd && Snd.voice && /[a-z0-9]/i.test(ch) && i % 2) Snd.voice(false, 200 * (pitch || 1), 0.12);
        if (i >= text.length) return res();
        setTimeout(tick, (/[.,!?]/.test(ch) ? 120 : 24) * c.k);
      };
      tick();
    });
  }

  // v31.1: what each shoe brand needs before it will knock (fans for your market, and the public image it wants)
  function shoeNeeds(N, P) {
    if (!N || !N.needs) return 'No shoe deal yet.';
    var rows = N.needs.map(function (n) {
      var ok = n.fansOk && n.imgOk;
      return '<span class="en-need' + (ok ? ' ok' : '') + '"><b>' + esc(n.name) + '</b> ' + (n.fansOk ? '✓ ' : '') + fansTxt(n.fans) + ' fans' + (n.img ? ' · ' + (n.imgOk ? '✓ ' : '') + n.imgWord + ' image or better' : ' · any image') + '</span>';
    }).join('');
    return 'No shoe deal yet. ' + (N.ready.length ? esc(N.ready.join(' and ')) + (N.ready.length > 1 ? ' are' : ' is') + ' watching you: after any game there\'s a 40% chance one knocks.' : 'What each brand needs before it knocks (you have ' + fansTxt(P.fans) + ' fans and a ' + esc(N.image) + ' image):') + '<span class="en-needs">' + rows + '</span>';
  }
  // ------------------------------------------------------------------ logos (SVG, crisp at any size)
  function brandLogo(b, size) {
    size = size || 40;
    var B = EN().SHOES[b]; if (!B) return '';
    if (b === 'swish') return '<svg class="en-logo" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-label="Swish"><rect x="2" y="2" width="60" height="60" rx="14" fill="' + B.c1 + '"/>'
      + '<path d="M9 44 C20 46 34 38 55 14" stroke="' + B.c2 + '" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M12 50 C26 51 40 44 52 31" stroke="#ff7ac8" stroke-width="3" fill="none" stroke-linecap="round"/>'
      + '<circle cx="50" cy="15" r="6" fill="' + B.c2 + '"/><path d="M48 9 l2-5 2 5 5 2-5 2-2 5-2-5-5-2z" fill="#fff" transform="translate(-30 2) scale(.7)"/></svg>';
    if (b === 'vest') return '<svg class="en-logo" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-label="The Vest"><rect x="2" y="2" width="60" height="60" rx="4" fill="' + B.c1 + '"/>'
      + '<path d="M13 13 H24 L32 33 L40 13 H51 L32 53 Z" fill="' + B.c2 + '"/><path d="M24 13 L32 33 L40 13 H36 L32 23 L28 13 Z" fill="' + B.c1 + '"/><rect x="13" y="13" width="38" height="3" fill="#fff" opacity=".85"/></svg>';
    return '<svg class="en-logo" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-label="Boxi\'s"><rect x="2" y="2" width="60" height="60" rx="18" fill="' + B.c1 + '"/>'
      + '<rect x="14" y="14" width="36" height="36" rx="6" fill="none" stroke="#fff" stroke-width="4"/><text x="32" y="43" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, Arial" font-weight="800" font-style="italic" font-size="30" fill="#fff">B</text>'
      + '<path d="M48 8 l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#ffd23f"/></svg>';
  }
  function coLogo(co, size) {
    size = size || 40;
    if (!co) return '';
    if (co.shoe) return brandLogo(co.id, size);
    var c1 = co.c1, c2 = co.c2, t = esc(co.mono || '?'), fs = t.length > 3 ? 15 : t.length > 2 ? 19 : t.length > 1 ? 24 : 32, sh = '';
    if (co.shape === 'circle') sh = '<circle cx="32" cy="32" r="29" fill="' + c1 + '" stroke="' + c2 + '" stroke-width="3"/>';
    else if (co.shape === 'diamond') sh = '<path d="M32 2 L62 32 L32 62 L2 32 Z" fill="' + c1 + '" stroke="' + c2 + '" stroke-width="3"/>';
    else if (co.shape === 'hex') sh = '<path d="M17 4 H47 L62 32 L47 60 H17 L2 32 Z" fill="' + c1 + '" stroke="' + c2 + '" stroke-width="3"/>';
    else if (co.shape === 'shield') sh = '<path d="M6 6 H58 V30 C58 46 46 56 32 61 C18 56 6 46 6 30 Z" fill="' + c1 + '" stroke="' + c2 + '" stroke-width="3"/>';
    else if (co.shape === 'pill') sh = '<rect x="2" y="14" width="60" height="36" rx="18" fill="' + c1 + '" stroke="' + c2 + '" stroke-width="3"/>';
    else sh = '<rect x="4" y="4" width="56" height="56" rx="3" fill="' + c1 + '" stroke="' + c2 + '" stroke-width="3"/>';
    return '<svg class="en-logo" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-label="' + esc(co.name) + '">' + sh
      + '<text x="32" y="' + (32 + fs * 0.36) + '" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, Arial" font-weight="800" font-size="' + fs + '" fill="' + c2 + '">' + t + '</text></svg>';
  }

  // ------------------------------------------------------------------ a pixel sneaker (the signature shoe, the promo cards)
  var SHOE_ROWS = [
    '.............................',
    '.......OOOOOO................',
    '......OAAAAAAO...............',
    '......OAUUUUAO...............',
    '.....OAUULUUUAO..............',
    '.....OAUUULUUUAOO............',
    '....OAUUUUULUUUUUOO..........',
    '....OAUUUUUULUUUUUUOOO.......',
    '...OAUUUUUUUUUUUSSSUUUOO.....',
    '...OAUUUSSSSSSSSSUUUUUUUOO...',
    '..OAUUSSSUUUUUUUUUUUUUUUUUO..',
    '..OAUUUUUUUUUUUUUUUUUUUUUUUO.',
    '..OWWWWWWWWWWWWWWWWWWWWWWWWO.',
    '..OWGGWGGWGGWGGWGGWGGWGGWWWO.',
    '...OOOOOOOOOOOOOOOOOOOOOOOO..'
  ];
  function shoeCanvas(c1, c2, scale) {
    var s = scale || 6, cv = document.createElement('canvas'); cv.width = SHOE_ROWS[0].length * s; cv.height = SHOE_ROWS.length * s;
    var g = cv.getContext('2d'), col = { O: '#111111', A: shade(c1, -0.25), U: c1, L: '#f4f1ff', S: c2, W: '#f4f1ff', G: '#c9c6d8' };
    SHOE_ROWS.forEach(function (r, y) { for (var x = 0; x < r.length; x++) { var k = r.charAt(x); if (col[k]) { g.fillStyle = col[k]; g.fillRect(x * s, y * s, s, s); } } });
    return cv;
  }
  function shade(hex, k) {
    var v = parseInt(String(hex).replace('#', ''), 16), r = v >> 16 & 255, g = v >> 8 & 255, b = v & 255;
    var f = function (c) { return Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k); };
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }

  // ------------------------------------------------------------------ sparkles: a canvas of little pixel stars
  function Sparks(cv, kind) {
    var g = cv.getContext('2d'), P = [], raf = 0, on = true;
    var pal = kind === 'swish' ? ['#ffd23f', '#ffffff', '#c28bff', '#ff7ac8'] : kind === 'vest' ? ['#ffffff', '#c3cad8', '#9fd8ff'] : ['#ffffff', '#bfe2ff', '#ffe7a3'];
    function burst(x, y, n, spd) {
      for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = (0.4 + Math.random()) * (spd || 3); P.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === 'boxis' ? 0.6 : 0), life: 40 + Math.random() * 50, t: 0, c: pal[i % pal.length], s: 1 + Math.floor(Math.random() * 3), tw: Math.random() < 0.5 }); }
    }
    function drift(x, y, w, h, n) { for (var i = 0; i < n; i++) P.push({ x: x + Math.random() * w, y: y + Math.random() * h, vx: (Math.random() - 0.5) * 0.3, vy: -0.2 - Math.random() * 0.5, life: 60 + Math.random() * 80, t: 0, c: pal[i % pal.length], s: 1 + Math.floor(Math.random() * 2), tw: true, slow: 1 }); }
    function star(x, y, s, c, a) {
      g.globalAlpha = a; g.fillStyle = c; var p = Math.max(2, s * 2);
      g.fillRect(Math.round(x - p / 2), Math.round(y - p * 1.5), p, p * 3); g.fillRect(Math.round(x - p * 1.5), Math.round(y - p / 2), p * 3, p);
      if (s > 2) { g.fillStyle = '#fff'; g.fillRect(Math.round(x - p / 2), Math.round(y - p / 2), p, p); }
    }
    function frame() {
      if (!on) return;
      g.clearRect(0, 0, cv.width, cv.height);
      for (var i = P.length - 1; i >= 0; i--) {
        var p = P[i]; p.t++; p.x += p.vx; p.y += p.vy; if (!p.slow) { p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.03; }
        var a = clamp(1 - p.t / p.life, 0, 1) * (p.tw ? (0.55 + 0.45 * Math.sin(p.t * 0.5)) : 1);
        if (p.t > p.life) { P.splice(i, 1); continue; }
        star(p.x, p.y, p.s, p.c, a);
      }
      g.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { burst: burst, drift: drift, stop: function () { on = false; cancelAnimationFrame(raf); } };
  }

  // ------------------------------------------------------------------ the scene: a dark room, a knock, a door
  // returns the built scene: { root, cam, layout, door, reps, guards, me, fx, sparks, card }
  function buildScene(ctx, b, opt) {
    var B = EN().SHOES[b], Sp = SP(), rep = B.rep;
    var root = el('div', 'en-cine en-' + b + (opt.sig ? ' en-sigmode' : ''));
    root.innerHTML = '<div class="en-cam"><div class="en-room">'
      + '<div class="en-wall"></div><div class="en-frame-pic"></div><div class="en-floor"></div><div class="en-lamp"></div><div class="en-bench"></div><div class="en-bag"></div>'
      + '<div class="en-door"><div class="en-way"><div class="en-glow"></div><div class="en-rays"></div><div class="en-sweep"></div></div><div class="en-figs"></div><div class="en-crack"><i></i><i></i></div><div class="en-leaf"><i></i><b></b></div><div class="en-jamb"></div></div>'
      + '<div class="en-spill"></div><div class="en-mebox"></div></div></div>'
      + '<canvas class="en-fx"></canvas><div class="en-flash"></div><div class="en-knock">KNOCK  KNOCK</div><div class="en-card"></div>'
      + '<button class="en-skip" type="button">SKIP ▸▸</button>';
    ctx.app.appendChild(root);
    var W = root.clientWidth || 400, H = root.clientHeight || 800, port = H > W * 1.05;
    var figs = $('.en-figs', root), room = $('.en-room', root), cam = $('.en-cam', root);
    // the representative (and The Vest's two bodyguards), as tall as the door
    var g0 = b === 'swish' ? 'spread' : b === 'vest' ? 'clasp' : 'pockets';
    var c0 = Sp.rep(rep.id, { g: g0, f: 0 }), sh = c0.height;
    var s = Math.max(2, Math.floor((port ? Math.min(H * 0.4, W * 0.92 * sh / 64) : H * 0.58) / sh));
    var dw = (b === 'swish' ? 50 : b === 'vest' ? 56 : 46) * s, dh = (sh - 8) * s, ww = W * (port ? 2.2 : 1.9), wh = H * 1.5, fy = wh - Math.min(H * 0.2, 140);
    var dx = ww - (port ? W * 0.7 : W * 0.75), dTop = fy - dh;
    room.style.width = ww + 'px'; room.style.height = wh + 'px'; room.style.setProperty('--fy', fy + 'px'); room.style.setProperty('--px', s + 'px');
    var door = $('.en-door', root);
    Object.assign(door.style, { left: (dx - dw / 2) + 'px', top: dTop + 'px', width: dw + 'px', height: dh + 'px' });
    Object.assign($('.en-spill', root).style, { left: (dx - dw / 2) + 'px', top: fy + 'px', width: dw + 'px' });
    var mk = function (cv, cls, z) { var i = el('img', 'en-fig ' + (cls || '')); i.src = cv.toDataURL(); i.style.width = cv.width * s + 'px'; i.style.height = cv.height * s + 'px'; i.style.zIndex = z || 2; figs.appendChild(i); return i; };
    var guards = [];
    if (b === 'vest') { var ga = mk(Sp.rep('guard', {}), 'en-guard l', 1), gb = mk(Sp.rep('guard2', {}), 'en-guard r', 1); ga.style.marginLeft = (-22 * s) + 'px'; gb.style.marginLeft = (22 * s) + 'px'; guards = [ga, gb]; }
    var repImg = mk(c0, 'en-rep', 3), frames = [c0.toDataURL(), Sp.rep(rep.id, { g: g0, f: 1 }).toDataURL()];
    // you, in the corner of a dark room after the game
    var me = null;
    try { if (ctx.me && ctx.me.look) { var pc = Sp.player(ctx.me.look, ctx.me.kit || {}, 'idle', 0); me = el('img', 'en-me'); me.src = pc.toDataURL(); me.style.width = pc.width * s + 'px'; me.style.height = pc.height * s + 'px'; me.style.left = (W * (port ? 0.42 : 0.3) - pc.width * s / 2) + 'px'; me.style.top = (fy - pc.height * s + 2 * s) + 'px'; $('.en-mebox', root).appendChild(me); } } catch (e) { me = null; }
    Object.assign($('.en-lamp', root).style, { left: (W * (port ? 0.42 : 0.3)) + 'px', top: (fy - dh * 0.55) + 'px', width: dh * 1.3 + 'px', height: dh * 1.3 + 'px' });
    Object.assign($('.en-bench', root).style, { left: (W * (port ? 0.62 : 0.5)) + 'px', top: (fy - 14 * s) + 'px', width: 34 * s + 'px', height: 14 * s + 'px' });
    Object.assign($('.en-bag', root).style, { left: (W * (port ? 0.12 : 0.14)) + 'px', top: (fy - 9 * s) + 'px', width: 22 * s + 'px', height: 9 * s + 'px', background: (ctx.me && ctx.me.kit && ctx.me.kit.primary) || '#3d3870' });
    Object.assign($('.en-frame-pic', root).style, { left: (dx - dw / 2 - 40 * s) + 'px', top: (dTop + 10 * s) + 'px', width: 22 * s + 'px', height: 16 * s + 'px' });
    // the camera: starts low and left on you, ends with the door in frame
    var start = { x: 0, y: -(wh - H) }, tx = port ? W * 0.56 : W * 0.24, ty = port ? H * 0.31 : H * 0.48;
    var end = { x: clamp(tx - dx, W - ww, 0), y: clamp(ty - (fy - dh / 2), H - wh, 0) };
    cam.style.transform = 'translate(' + start.x + 'px,' + start.y + 'px)';
    var fx = $('.en-fx', root); fx.width = W; fx.height = H;
    var doorScreen = { x: dx + end.x, y: fy - dh / 2 + end.y, w: dw, h: dh, top: dTop + end.y, bottom: fy + end.y };
    return { root: root, cam: cam, door: door, rep: repImg, frames: frames, guards: guards, me: me, fx: fx, sparks: null, card: $('.en-card', root), start: start, end: end,
      ds: doorScreen, port: port, s: s, W: W, H: H, B: B, dx: dx, fy: fy, dw: dw, dh: dh };
  }
  // portrait: once the card is up, settle the camera so the door and whoever is in it sit above the card
  function reframe(S, ms) {
    if (!S.port) return;
    var top = 44, bot = S.H - S.card.offsetHeight + 34;
    if (bot - top < 120) return;
    var z = Math.min(1, (bot - top) / (S.dh * 1.06)), p = { x: S.W * 0.5 - z * S.dx, y: bot - z * S.fy, z: z };
    camTo(S, p, ms == null ? 900 : ms);
    S.ds = { x: S.W * 0.5, y: bot - z * S.dh / 2, w: S.dw * z, h: S.dh * z, top: bot - z * S.dh, bottom: bot };
  }
  // size the card for its final text before typing starts, so nothing jumps
  function holdLine(line, text) { line.textContent = text; line.style.minHeight = line.offsetHeight + 'px'; line.textContent = ''; }
  function camTo(S, p, ms, ease) { S.cam.style.transition = 'transform ' + ms + 'ms ' + (ease || 'cubic-bezier(.45,.05,.25,1)'); S.cam.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)' + (p.z ? ' scale(' + p.z + ')' : ''); }

  // the shared reveal: knock, camera up and right, the door opens, a silhouette, then the light
  async function doorReveal(ctx, b, c, opt) {
    var S = buildScene(ctx, b, opt || {}), root = S.root, Snd = ctx.Snd;
    $('.en-skip', root).addEventListener('click', function (e) { e.stopPropagation(); skipAll(c); });
    root.addEventListener('click', function () { if (!root.classList.contains('en-cardup')) skipAll(c); });
    await wait(60, c);
    root.classList.add('en-in');                       // from black
    await wait(900, c);
    root.classList.add('en-lit');                      // a lamp comes up on you
    sfx(Snd, 'hum');
    await wait(1300, c);
    root.classList.add('en-knocking'); sfx(Snd, 'knock');   // knock knock knock
    await wait(1100, c);
    root.classList.remove('en-knocking');
    await wait(250, c);
    camTo(S, S.end, c.skip ? 0 : 2600 * c.k);              // the camera drifts up and to the right: there's a door
    await wait(2500, c);
    root.classList.add('en-shadow');                   // feet in the light under the door
    await wait(700, c);
    root.classList.add('en-open'); sfx(Snd, 'creak');   // it opens
    await wait(1000, c);
    root.classList.add('en-sil');                      // someone is standing there
    await wait(1000, c);
    // the reveal
    S.sparks = Sparks(S.fx, b);
    root.classList.add('en-reveal'); sfx(Snd, 'reveal', b);
    if (!reduced) {
      S.sparks.burst(S.ds.x, S.ds.y - S.ds.h * 0.15, b === 'swish' ? 70 : b === 'vest' ? 18 : 34, b === 'swish' ? 5 : 3);
      S.sparks.drift(S.ds.x - S.ds.w, S.ds.top, S.ds.w * 2, S.ds.h, b === 'swish' ? 30 : 14);
    }
    var bob = 0, iv = setInterval(function () { bob ^= 1; S.rep.src = S.frames[bob]; if (S.sparks && !reduced && Math.random() < (b === 'swish' ? 0.9 : 0.4)) S.sparks.drift(S.ds.x - S.ds.w * 0.8, S.ds.top, S.ds.w * 1.6, S.ds.h * 0.9, b === 'swish' ? 3 : 1); }, b === 'swish' ? 420 : 700);
    S.stop = function () { clearInterval(iv); if (S.sparks) S.sparks.stop(); };
    await wait(900, c);
    return S;
  }
  function closeScene(S) { return new Promise(function (res) { S.root.classList.add('en-out'); setTimeout(function () { if (S.stop) S.stop(); S.root.remove(); res(); }, 450); }); }

  // the branding under him and the three choices
  function brandCard(o, ctx, kind) {
    var B = o.brand, rep = B.rep;
    return '<small class="en-kick">' + (kind === 'sig' ? 'SIGNATURE SHOE' : 'ENDORSEMENT') + '</small>'
      + '<div class="en-bbox"><b>' + esc(kind === 'sig' ? o.sigName : B.name) + '</b></div>'
      + '<div class="en-tag"><span>' + (kind === 'sig' ? esc(B.full.toUpperCase()) + ' × YOU' : 'SHOE BRAND') + '</span></div>'
      + '<div class="en-who">' + brandLogo(B.id, 22) + '<span><b>' + esc(rep.name) + '</b> · ' + esc(rep.title) + '</span></div>'
      + '<p class="en-line"></p>'
      + (kind === 'sig' ? '' : '<div class="en-teaser"><span>OPENING OFFER</span><b>' + M(o.amt) + '</b><small>A YEAR · ' + o.yrs + ' YEARS · ' + M(o.total) + ' TOTAL</small></div>');
  }
  function threeBtns() {
    return '<div class="en-btns"><button class="en-b g" data-c="neg" type="button">NEGOTIATE CONTRACT</button><button class="en-b u" data-c="table" type="button">LEAVE ON THE TABLE</button><button class="en-b r" data-c="decline" type="button">DECLINE ENDORSEMENT</button></div>';
  }
  function choose(root) {
    return new Promise(function (res) {
      $$('.en-b', root).forEach(function (bt) { bt.addEventListener('click', function (e) { e.stopPropagation(); if (root._chose) return; root._chose = 1; bt.classList.add('down'); res(bt.dataset.c); }); });
    });
  }

  // ------------------------------------------------------------------ a shoe brand at the door
  async function shoeVisit(ctx, pv) {
    var o = pv.offer, b = o.b, c = Ctl(ctx.fast);
    var S = await doorReveal(ctx, b, c, {});
    var card = S.card; card.innerHTML = brandCard(o, ctx) + threeBtns();
    var line = $('.en-line', card); holdLine(line, o.intro); $('.en-btns', card).classList.add('en-pre');
    S.root.classList.add('en-cardup'); reframe(S);
    c.skip = false; c.timers = [];
    await wait(350, c);
    line.addEventListener('click', function () { skipAll(c); });
    await typeLine(line, o.intro, c, ctx.Snd, o.brand.rep.pitch);
    $('.en-btns', card).classList.remove('en-pre');
    var ch = await choose(S.root);
    ctx.Snd && ctx.Snd.play && ctx.Snd.play('tap');
    if (ch === 'neg') { ctx.act(o.id, 'open'); await closeScene(S); return negotiate(ctx, o.id); }
    var r = ctx.act(o.id, ch === 'table' ? 'table' : 'decline');
    line.textContent = ''; $('.en-btns', card).classList.add('en-pre'); $('.en-teaser', card) && $('.en-teaser', card).remove();
    c.skip = false;
    await typeLine(line, r && r.line ? r.line : '', c, ctx.Snd, o.brand.rep.pitch);
    if (ch === 'decline') S.root.classList.add('en-declined');
    await wait(1300, Ctl(ctx.fast));
    await closeScene(S);
    if (ctx.toast) ctx.toast(ch === 'table' ? 'Offer saved. Find it in BUSINESS (Office tab).' : o.brand.full + ' will remember that.', ch === 'table' ? 'good' : '');
    return ch === 'table' ? 'table' : 'declined';
  }

  // ------------------------------------------------------------------ the signature shoe
  async function sigVisit(ctx, pv) {
    var d = pv.deal, b = d.b, c = Ctl(ctx.fast), B = d.brand;
    var S = await doorReveal(ctx, b, c, { sig: 1 });
    var shoe = shoeCanvas(B.c1, B.c2, Math.max(4, S.s + 2)), box = el('div', 'en-shoe'); box.appendChild(shoe);
    box.style.left = S.ds.x + 'px'; box.style.top = (S.ds.y + S.ds.h * 0.12) + 'px'; S.root.appendChild(box);
    await wait(200, c);
    box.classList.add('on'); sfx(ctx.Snd, 'reveal', b);
    if (S.sparks && !reduced) S.sparks.burst(S.ds.x, S.ds.y + S.ds.h * 0.15, 60, 5);
    var card = S.card; card.innerHTML = brandCard({ brand: B, sigName: pv.name.name }, ctx, 'sig')
      + '<div class="en-btns en-pre"><button class="en-b g" data-c="ok" type="button">LACE THEM UP</button></div><p class="en-fine en-pre">' + esc(pv.name.full) + '. Your deal pays 20% more from now on, and a new model drops every season.</p>';
    holdLine($('.en-line', card), pv.line);
    S.root.classList.add('en-cardup'); c.skip = false; c.timers = [];
    reframe(S); if (S.port) { box.style.left = S.ds.x + 'px'; box.style.top = (S.ds.y + S.ds.h * 0.12) + 'px'; }
    await wait(400, c);
    await typeLine($('.en-line', card), pv.line, c, ctx.Snd, B.rep.pitch);
    $$('.en-pre', card).forEach(function (n) { n.classList.remove('en-pre'); });
    await choose(S.root);
    ctx.act(d.id, 'sig');
    sfx(ctx.Snd, 'perfect');
    await wait(300, Ctl(ctx.fast));
    await closeScene(S);
    if (ctx.toast) ctx.toast('Your signature shoe is coming: ' + pv.name.full + '. Fans +4%, fame +3', 'good');
    return 'sig';
  }

  // ------------------------------------------------------------------ a local company: a call, a letter, or a visit
  async function localVisit(ctx, pv) {
    var o = pv.offer, co = o.co, c = Ctl(ctx.fast), pres = o.pres || 'call';
    var root = el('div', 'en-loc en-p-' + pres); root.style.setProperty('--c1', co.c1); root.style.setProperty('--c2', co.c2);
    var lead = pres === 'call' ? '<div class="en-phone"><div class="en-ph-scr"><small>INCOMING CALL</small>' + coLogo(co, 54) + '<b>' + esc(co.name) + '</b><span>' + esc(co.indLab) + '</span></div><div class="en-ph-btns"><i></i><i></i></div></div>'
      : pres === 'letter' ? '<div class="en-env"><div class="en-env-flap"></div><div class="en-env-body"><span>TO: ' + esc(ctx.me && ctx.me.name ? ctx.me.name.toUpperCase() : 'YOU') + '</span>' + coLogo(co, 36) + '</div></div>'
        : '<div class="en-visit"><img alt="" class="en-vfig"><div class="en-sign">' + coLogo(co, 40) + '</div></div>';
    root.innerHTML = '<div class="en-loc-bg"></div><div class="en-loc-lead">' + lead + '</div><div class="en-loc-card"></div>';
    ctx.app.appendChild(root);
    if (pres === 'visit') { try { var f = SP().figure('agent', 4100 + (co.name.length * 37)); $('.en-vfig', root).src = f.toDataURL(); $('.en-vfig', root).style.width = f.width * 4 + 'px'; } catch (e) { /* no sprite */ } }
    root.addEventListener('click', function () { skipAll(c); });
    await wait(60, c); root.classList.add('on');
    sfx(ctx.Snd, pres === 'call' ? 'ring' : pres === 'letter' ? 'paper' : 'knock');
    await wait(pres === 'call' ? 1600 : 1300, c);
    root.classList.add('open'); if (pres === 'call') sfx(ctx.Snd, 'tap');
    await wait(500, c);
    var card = $('.en-loc-card', root);
    card.innerHTML = '<div class="en-lc-hd">' + coLogo(co, 52) + '<div><small>LOCAL ENDORSEMENT · ' + esc(co.indLab.toUpperCase()) + '</small><b>' + esc(co.name) + '</b><span>' + esc(co.product) + '</span></div></div>'
      + '<p class="en-line"></p><div class="en-lc-why"><small>WHO BUYS IT</small><span>' + esc(co.aud) + '</span></div>'
      + '<div class="en-teaser"><span>THEIR OFFER</span><b>' + MK(o.amt) + '</b><small>A YEAR · ' + o.yrs + (o.yrs === 1 ? ' YEAR' : ' YEARS') + '</small></div>'
      + '<div class="en-btns sm"><button class="en-b g" data-c="neg" type="button">NEGOTIATE</button><button class="en-b u" data-c="table" type="button">LEAVE ON THE TABLE</button><button class="en-b r" data-c="decline" type="button">DECLINE</button></div>';
    card.classList.add('on'); c.skip = false; c.timers = [];
    await typeLine($('.en-line', card), o.intro, c, ctx.Snd, 1.05);
    var ch = await choose(root);
    var fin = function () { return new Promise(function (res) { root.classList.add('out'); setTimeout(function () { root.remove(); res(); }, 300); }); };
    if (ch === 'neg') { ctx.act(o.id, 'open'); await fin(); return negotiate(ctx, o.id); }
    ctx.act(o.id, ch === 'table' ? 'table' : 'decline');
    await fin();
    if (ctx.toast && ch === 'table') ctx.toast('Saved in BUSINESS (Office tab).', 'good');
    return ch;
  }

  // ------------------------------------------------------------------ the negotiation table
  function step(v) { return v >= 10000 ? 250 : v >= 2000 ? 100 : 50; }
  function snap(v) { var s = step(v); return Math.max(50, Math.round(v / s) * s); }
  function negotiate(ctx, id) {
    return new Promise(function (resolve) {
      var v = ctx.offer(id); if (!v) return resolve('gone');
      var shoe = v.kind === 'shoe', B = v.brand, co = v.co, ask = { amt: snap(v.amt * 1.15), yrs: v.yrs }, done = false, c = Ctl(ctx.fast);
      var root = el('div', 'en-neg ' + (shoe ? 'en-' + v.b : 'en-local'));
      if (!shoe) { root.style.setProperty('--c1', co.c1); root.style.setProperty('--c2', co.c2); }
      root.innerHTML = '<div class="en-nh">' + coLogo(co, 34) + '<div><small>' + (shoe ? 'SHOE ENDORSEMENT' : 'LOCAL ENDORSEMENT') + ' · NEGOTIATION</small><b>' + esc(shoe ? B.full : co.name) + '</b></div></div>'
        + '<div class="en-nrep"><div class="en-bust"></div><div class="en-bub"><small></small><p></p></div></div>'
        + '<div class="en-noff"></div><div class="en-ask"></div><div class="en-nbtns"></div>';
      ctx.app.appendChild(root);
      // the person across the table
      try {
        var bust = $('.en-bust', root), cv = shoe ? SP().rep(B.rep.id, { g: v.b === 'swish' ? 'point' : v.b === 'vest' ? 'gesture' : 'pockets' }) : SP().figure('agent', 4100 + (co.name.length * 37));
        var im = el('img'); im.src = cv.toDataURL(); im.style.width = cv.width * 3 + 'px'; bust.appendChild(im);
      } catch (e) { /* no sprite */ }
      $('.en-bub small', root).textContent = shoe ? B.rep.name.toUpperCase() : co.name.toUpperCase();
      var say = function (t) { c.skip = false; return typeLine($('.en-bub p', root), t || '', c, ctx.Snd, shoe ? B.rep.pitch : 1.05); };
      $('.en-bub', root).addEventListener('click', function () { skipAll(c); });
      function offerHTML() {
        var t = [];
        if (shoe) t.push('<li><b>Exclusive.</b> No other shoe brand while it runs.</li>');
        else t.push('<li><b>Category exclusive.</b> No other ' + esc(co.indLab.toLowerCase()) + ' company while it runs.</li>');
        if (v.esc) t.push('<li><b>Raises built in:</b> +' + Math.round(v.esc * 100) + '% every season.</li>');
        v.bonus.forEach(function (x) { t.push('<li><b>Bonus:</b> ' + esc(x.lab) + ' <em>+' + M(x.amt) + '</em></li>'); });
        if (v.sigClause) t.push('<li><b>Signature shoe clause:</b> your own shoe once you\'re a star.</li>');
        t.push('<li><b>Starts:</b> ' + (v.thisSeason ? 'now (paid every game)' : 'next season') + '</li>');
        var pat = ''; for (var i = 0; i < v.patMax; i++) pat += '<i class="' + (i < v.pat ? 'on' : '') + '"></i>';
        return '<div class="en-nrow"><div><small>PER YEAR</small><b class="en-amt">' + (shoe ? M(v.amt) : MK(v.amt)) + '</b></div><div><small>YEARS</small><b>' + v.yrs + '</b></div><div><small>TOTAL</small><b>' + (shoe ? M(v.total) : MK(v.total)) + '</b></div></div>'
          + '<ul class="en-terms">' + t.join('') + '</ul>'
          + '<div class="en-meta"><span class="en-pat"><small>' + (v.final ? 'FINAL OFFER' : 'PATIENCE') + '</small>' + pat + '</span>'
          + (v.war.length ? '<span class="en-war">Also bidding: ' + esc(v.war.join(', ')) + '</span>' : v.rival ? '<span class="en-war">Your best other offer: ' + M(v.rival) + '/yr</span>' : '') + '</div>';
      }
      function askHTML() {
        var pref = v.yrsPref[0] === v.yrsPref[1] ? v.yrsPref[0] + ' years' : v.yrsPref[0] + ' to ' + v.yrsPref[1] + ' years';
        return '<small class="en-ask-h">YOUR ASK</small><div class="en-askrow"><button class="en-pm" data-d="-1" type="button" aria-label="Less">−</button><b>' + (shoe ? M(ask.amt) : MK(ask.amt)) + '<small> / YR</small></b><button class="en-pm" data-d="1" type="button" aria-label="More">+</button></div>'
          + '<input class="en-rng" type="range" min="' + v.askMin + '" max="' + v.askMax + '" step="' + step(v.amt) + '" value="' + clamp(ask.amt, v.askMin, v.askMax) + '" aria-label="Your ask">'
          + '<div class="en-yrs"><button class="en-ym" data-d="-1" type="button" aria-label="Fewer years">−</button><b>' + ask.yrs + (ask.yrs === 1 ? ' YEAR' : ' YEARS') + '</b><button class="en-ym" data-d="1" type="button" aria-label="More years">+</button><small>They like ' + pref + '</small></div>';
      }
      function btnHTML(st) {
        if (st === 'signed') return '<button class="en-b g" data-n="done" type="button">DONE</button>';
        if (st === 'walked') return '<button class="en-b u" data-n="done" type="button">CLOSE</button>';
        return '<button class="en-b g" data-n="accept" type="button">ACCEPT ' + (shoe ? M(v.amt) : MK(v.amt)) + '</button><button class="en-b y" data-n="counter" type="button">COUNTER</button>'
          + '<div class="en-b2"><button class="en-b u" data-n="table" type="button">LEAVE ON THE TABLE</button><button class="en-b r" data-n="decline" type="button">DECLINE</button></div>';
      }
      function render(st) {
        $('.en-noff', root).innerHTML = offerHTML();
        if (st) { $('.en-ask', root).innerHTML = ''; $('.en-ask', root).classList.add('gone'); } else $('.en-ask', root).innerHTML = askHTML();
        $('.en-nbtns', root).innerHTML = btnHTML(st);
        if (v.agreedHint) $('.en-nbtns .en-b.g', root) && $('.en-nbtns .en-b.g', root).classList.add('pulse');
      }
      render();
      say(v.rounds ? (v.line || 'Where were we?') : shoe ? (v.b === 'swish' ? 'Okay. Numbers. My favorite part.' : v.b === 'vest' ? 'Here are our terms. Read them carefully.' : 'Here\'s what we were thinking. Tell me what you think.') : 'Here\'s what we can do.');
      root.addEventListener('input', function (e) { if (e.target.classList.contains('en-rng')) { ask.amt = snap(+e.target.value); $('.en-askrow b', root).innerHTML = (shoe ? M(ask.amt) : MK(ask.amt)) + '<small> / YR</small>'; } });
      var finish = function (res) { if (done) return; done = true; root.classList.add('out'); setTimeout(function () { root.remove(); resolve(res); }, 260); };
      root.addEventListener('click', async function (e) {
        var bt = e.target.closest('button'); if (!bt || done) return;
        if (bt.classList.contains('en-pm')) { ask.amt = snap(clamp(ask.amt + (+bt.dataset.d) * step(ask.amt) * (ask.amt >= 2000 ? 2.5 : 2), v.askMin, v.askMax)); render(); ctx.Snd && ctx.Snd.play && ctx.Snd.play('tick'); return; }
        if (bt.classList.contains('en-ym')) { ask.yrs = clamp(ask.yrs + (+bt.dataset.d), 1, v.maxYrs); render(); ctx.Snd && ctx.Snd.play && ctx.Snd.play('tick'); return; }
        var n = bt.dataset.n; if (!n) return;
        ctx.Snd && ctx.Snd.play && ctx.Snd.play('tap');
        if (n === 'done') return finish(root._res || 'signed');
        if (n === 'counter') {
          var r = ctx.act(id, 'counter', { amt: ask.amt, yrs: ask.yrs }) || {};
          if (r.r === 'walk') { root.classList.add('en-walked'); v.line = r.line; render('walked'); root._res = 'walked'; await say(r.line); return; }
          v = ctx.offer(id) || v; v.agreedHint = r.agreed;
          if (r.agreed) { ask.amt = v.amt; ask.yrs = v.yrs; }
          render(); root.classList.remove('en-bump'); void root.offsetWidth; root.classList.add('en-bump');
          await say(r.line + (r.agreed ? '' : ''));
          return;
        }
        if (n === 'accept') {
          var s2 = ctx.act(id, 'accept') || {};
          if (!s2.ok) return finish('gone');
          root.classList.add('en-signed'); sfx(ctx.Snd, 'stamp'); setTimeout(function () { sfx(ctx.Snd, 'reveal', shoe ? v.b : 'boxis'); }, 250);
          render('signed'); root._res = 'signed';
          $('.en-noff', root).insertAdjacentHTML('beforeend', '<div class="en-stamp">SIGNED</div>');
          await say(s2.line);
          return;
        }
        if (n === 'table') { var t = ctx.act(id, 'table') || {}; await say(t.line); setTimeout(function () { finish('table'); }, 700 * c.k); if (ctx.toast) ctx.toast('Offer saved. It stays open for a while.', 'good'); return; }
        if (n === 'decline') {
          if (!root._sure) { root._sure = 1; bt.textContent = 'SURE? TAP AGAIN'; return; }
          var d = ctx.act(id, 'decline') || {}; root.classList.add('en-walked'); render('walked'); root._res = 'declined'; await say(d.line); return;
        }
      });
    });
  }

  // ------------------------------------------------------------------ BUSINESS: everything about your endorsements
  function business(ctx) {
    var root = el('div', 'en-biz'), open = {};
    ctx.app.appendChild(root);
    function sec(t, r) { return '<div class="en-sec">' + t + (r ? '<small>' + r + '</small>' : '') + '</div>'; }
    // v52 (Shine): everyone wearing a brand, from the league's real deals (biggest names first), you on top if it's yours
    function rosterHtml(x) {
      if (!x) return '';
      var R = x.roster || [], P = ctx.st.player, rows = [];
      if (x.you) rows.push('<li class="me"><b>' + esc(P.name || 'You') + '</b><small>YOU</small></li>');
      R.forEach(function (a) {
        rows.push('<li><b>' + esc(a.name) + (a.nick ? ' <small>"' + esc(a.nick) + '"</small>' : '') + '</b><small>' + esc([a.abbr, a.pos, a.ovr ? a.ovr + ' OVR' : ''].filter(Boolean).join(' · ')) + (a.amt ? ' · ' + M(a.amt) + '/yr' : '') + '</small>'
          + (a.sig ? '<em>★ ' + esc(a.sig) + '</em>' : '') + '</li>');
      });
      return '<section class="en-roster"><small>SIGNED TO ' + esc(x.brand.name) + ' · ' + rows.length + (rows.length === 1 ? ' PLAYER' : ' PLAYERS') + '</small>'
        + (rows.length ? '<ol>' + rows.join('') + '</ol>' : '<p>Nobody in the league wears them right now.</p>') + '</section>';
    }
    function dealCard(d) {
      var co = d.co, shoe = d.kind === 'shoe';
      return '<div class="en-deal ' + (shoe ? 'shoe en-' + d.b : '') + '" style="--c1:' + co.c1 + ';--c2:' + co.c2 + '">' + coLogo(co, 44)
        + '<div class="en-dm"><small>' + (shoe ? 'SHOE DEAL' : esc(co.indLab.toUpperCase())) + (d.future ? ' · STARTS NEXT SEASON' : d.final ? ' · FINAL SEASON' : '') + '</small><b>' + esc(co.name) + '</b>'
        + '<span>' + (shoe ? M(d.amt) : MK(d.amt)) + ' a year · ' + d.left + (d.left === 1 ? ' season' : ' seasons') + ' left' + (d.esc ? ' · +' + Math.round(d.esc * 100) + '%/yr' : '') + '</span>'
        + (d.sig ? '<span class="en-sigl">★ ' + esc(d.sig.full) + (d.sig.model > 1 ? ' (model ' + d.sig.model + ' out now)' : '') + '</span>' : '')
        + (d.bonus.length ? '<em>Bonuses: ' + d.bonus.map(function (x) { return esc(x.lab) + ' +' + M(x.amt); }).join(' · ') + '</em>' : '') + '</div></div>';
    }
    function render() {
      var V = ctx.view(), P = V.pr, st = ctx.st;
      var head = '<div class="en-bh"><button class="en-x" data-z="close" type="button" aria-label="Close">✕</button><div><small>BUSINESS</small><b>ENDORSEMENTS</b></div><span class="en-earn"><small>THIS SEASON</small><b>' + M(V.earnS) + '</b></span></div>';
      var pop = '<div class="en-pop"><div><small>POPULARITY</small><b>' + esc(V.buzzWord) + '</b><i class="en-bar"><u style="width:' + P.buzz + '%"></u></i></div>'
        + '<div><small>FANS</small><b>' + fansTxt(P.fans) + '</b></div><div><small>PUBLIC IMAGE</small><b class="img-' + esc(V.imageWord.toLowerCase()) + '">' + esc(V.imageWord) + '</b></div>'
        + '<div><small>CAREER EARNED</small><b>' + M(V.earn) + '</b></div></div>';
      var promo = V.promo ? '<div class="en-promo">' + coLogo(V.promo.deal.co, 36) + '<div><small>' + esc(V.promo.deal.co.name.toUpperCase()) + ' WANTS YOU</small><b>' + esc(V.promo.lab) + '</b><span>' + esc(V.promo.txt) + '</span></div>'
        + '<div class="en-pb"><button class="btn sm teal" data-z="promo" data-a="do" type="button">DO IT <small>-15 ENERGY</small></button><button class="btn sm" data-z="promo" data-a="skip" type="button">SKIP</button></div></div>' : '';
      var shoe = V.shoe ? dealCard(V.shoe) + (V.next ? dealCard(V.next) : '') : '<div class="en-none">' + shoeNeeds(V.nextLine, P) + '</div>';
      var offers = V.offers.length ? V.offers.map(function (o) {
        var co = o.co;
        return '<button class="en-off" data-z="neg" data-id="' + o.id + '" type="button" style="--c1:' + co.c1 + ';--c2:' + co.c2 + '">' + coLogo(co, 40) + '<div><small>' + (o.kind === 'shoe' ? 'SHOE DEAL' : esc(co.indLab.toUpperCase())) + ' · ' + o.left + (o.left === 1 ? ' GAME' : ' GAMES') + ' LEFT</small><b>' + esc(co.name) + '</b><span>' + (o.kind === 'shoe' ? M(o.amt) : MK(o.amt)) + ' a year × ' + o.yrs + (o.note ? ' · ' + esc(o.note) : '') + '</span></div><i>›</i></button>';
      }).join('') : '<div class="en-none">Nothing on the table.</div>';
      var locals = V.deals.filter(function (d) { return d.kind === 'local'; });
      var cos = V.companies.map(function (cx, i) {
        var o = open[cx.id];
        return '<button class="en-co ' + (o ? 'open' : '') + '" data-z="co" data-id="' + esc(cx.id) + '" type="button">' + coLogo(cx, 34) + '<div><b>' + esc(cx.name) + '</b><small>' + esc(cx.shoe ? 'Shoe brand · ' + (EN().SHOES[cx.id].tier.toUpperCase()) + ' MARKET' : cx.indLab + ' · ' + cx.product) + '</small></div><span class="en-int i-' + esc(cx.interest.split(' ')[0].toLowerCase()) + '">' + esc(cx.interest) + '</span>'
          + (o ? '<div class="en-cod"><p><b>Who buys it:</b> ' + esc(cx.aud) + '</p><p><b>What they look for:</b> ' + esc(cx.why) + '</p>' + (cx.shoe ? '<p><b>Shows up at:</b> ' + fansTxt(cx.need) + ' fans</p>' : '') + (cx.faces && cx.faces.length ? '<p><b>On their posters now:</b> ' + cx.faces.map(esc).join(', ') + '</p>' : '') + '</div>' + (cx.shoe ? rosterHtml(V.shoes.filter(function (x) { return x.id === cx.id; })[0]) : '') : '') + '</button>';
      }).join('');
      var brands = V.shoes.map(function (x) {
        var B = x.brand, ath = x.athletes.map(function (a) { return esc(a.name) + (a.sig ? ' ★' : ''); }).join(', ');   // v32: real deals; ★ = his own signature shoe
        var on = open['brand:' + x.id], n = (x.roster || []).length + (x.you ? 1 : 0);   // v52 (Shine): tap a brand to see everyone signed to it
        return '<button class="en-brand en-' + x.id + (on ? ' open' : '') + '" data-z="brand" data-id="' + esc(x.id) + '" type="button">' + brandLogo(x.id, 40) + '<div><b>' + esc(B.full) + '</b><small>' + esc(B.slogan) + ' · ' + esc(B.tier.toUpperCase()) + '-MARKET BRAND' + (x.home ? ' · YOUR CITY' : '') + '</small>'
          + '<span>' + esc(B.rep.name) + ', ' + esc(B.rep.title) + '</span>' + (ath && !on ? '<em>Wears it: ' + ath + '</em>' : '') + '<i class="en-tapr">' + (on ? 'HIDE' : 'SEE ALL ' + n + ' SIGNED') + ' ' + (on ? '▴' : '▾') + '</i></div><span class="en-rel r-' + esc(x.relWord.toLowerCase()) + '">' + esc(x.relWord) + (x.decl ? '<small>declined ×' + x.decl + '</small>' : '') + '</span>'
          + (on ? rosterHtml(x) : '') + '</button>';
      }).join('');
      var hist = V.hist.length ? '<div class="en-hist">' + V.hist.map(function (h) {
        var nm = h.b ? EN().SHOES[h.b].full : (EN().coById(st, h.co) || {}).name || '';
        var t = h.k === 'sign' ? (h.ext ? 'Extended with ' : 'Signed with ') + nm + ', ' + M(h.amt) + '/yr × ' + h.yrs : h.k === 'lsign' ? 'Signed with ' + nm + ', ' + MK(h.amt) + '/yr' : h.k === 'decline' ? 'Declined ' + nm : h.k === 'sig' ? 'Signature shoe: ' + h.name : h.k === 'end' ? 'Deal with ' + nm + ' ended' : '';
        return '<p><small>' + h.s + '</small>' + esc(t) + '</p>';
      }).join('') + '</div>' : '';
      var sigs = V.sigs.length ? sec('LEGACY') + '<div class="en-legacy">' + V.sigs.map(function (s) { return '<p>★ <b>' + esc(s.name) + '</b> <small>season ' + s.s + '</small></p>'; }).join('') + '</div>' : '';
      var t = V.team;
      root.innerHTML = head + '<div class="en-bbody">' + pop + promo
        + sec('SHOE DEAL') + shoe
        + sec('ON THE TABLE', V.offers.length ? 'TAP TO NEGOTIATE' : '') + offers
        + (locals.length ? sec('LOCAL DEALS') + locals.map(dealCard).join('') : '')
        + sec((t ? esc(t.city.toUpperCase()) : 'CITY') + ' COMPANIES', esc(V.market.toUpperCase()) + ' MARKET · ' + V.companies.length) + '<p class="en-vibe">' + esc(V.vibe) + '</p><div class="en-cos">' + cos + '</div>'
        + sec('SHOE BRANDS') + brands + sigs + (hist ? sec('HISTORY') + hist : '') + '<p class="en-foot">Companies call after games. They look at your fans, how you play, your awards, your image and whether you fit. Turn one down and it remembers, but it can come back.</p></div>';
    }
    render();
    return new Promise(function (resolve) {
      root.addEventListener('click', async function (e) {
        var bt = e.target.closest('[data-z]'); if (!bt) return;
        var z = bt.dataset.z;
        if (z === 'close') { root.classList.add('out'); setTimeout(function () { root.remove(); resolve(); }, 200); if (ctx.Snd && ctx.Snd.play) ctx.Snd.play('tap'); return; }
        if (z === 'co') { open[bt.dataset.id] = !open[bt.dataset.id]; render(); return; }
        if (z === 'brand') { open['brand:' + bt.dataset.id] = !open['brand:' + bt.dataset.id]; render(); if (ctx.Snd && ctx.Snd.play) ctx.Snd.play('tap'); return; }
        if (z === 'neg') { ctx.act(bt.dataset.id, 'open'); await negotiate(ctx, bt.dataset.id); render(); if (ctx.onChange) ctx.onChange(); return; }
        if (z === 'promo') { var r = ctx.promo(bt.dataset.a) || {}; if (ctx.toast && r.text) ctx.toast(r.text, r.ok && bt.dataset.a === 'do' ? 'good' : ''); render(); if (ctx.onChange) ctx.onChange(); return; }
      });
    });
  }

  // ------------------------------------------------------------------ what's waiting
  async function play(ctx) {
    var pv = ctx.pending ? ctx.pending() : null; if (!pv) return null;
    if (pv.k === 'sig') return sigVisit(ctx, pv);
    if (pv.k === 'shoe') return shoeVisit(ctx, pv);
    return localVisit(ctx, pv);
  }

  HR.EndorseUI = { play: play, negotiate: negotiate, business: business, brandLogo: brandLogo, coLogo: coLogo, shoeCanvas: shoeCanvas };
})();
