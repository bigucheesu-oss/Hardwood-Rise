/* Hardwood Rise — the building round the game court (v113, Shine: "make the crowd look like how it looks in the walkout").
   The floor to NBA size and the same stands, people, ribbons and lamps the walk-in has (pregame.js), turned to lie along the
   game's court (the long way is x) and cheap enough for a phone: the people are one mesh that moves in its shader, everything
   still is a few more, nothing is lit live and nothing is worked out per fan per frame.
     HR.Bowl.court(team)  -> canvas: the hardwood, FW x FH metres. The walk-in lays the same one (pregame.js)
     HR.Bowl.build(o)     -> { g, tick(dt, cam), cheer(k), say(words, s), score(a, b, q), dispose() }   o: { host, guest }
   Everything comes from the two teams it is handed. A quad whose seats look away from the camera isn't drawn, so the camera can
   stand in the near rows and see the floor. */
(function () {
  'use strict';
  const HR = window.HR = window.HR || {}, TH = () => window.THREE, SP = () => HR.Sprites;
  const FW = 36, FH = 22;                                     // the floor picture, metres
  const L = 28.65, W = 15.24, RIM = 1.6, R3 = 7.24, C3 = 6.706, KL = 5.79, KW = 4.88;   // NBA: 94 x 50 ft
  const X0 = 19.4, Z0 = 10.7, ROW = { d: 0.85, h: 0.42 }, LOW = 14, UP = 11;             // the front row, a step, how many rows (the walk-in's)
  const FONT = '"Barlow Condensed","Arial Narrow",Arial,sans-serif', TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const rng = seed => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rgb = h => { const n = parseInt(String(h || '#888888').replace('#', ''), 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex([0, 1, 2].map(i => lerp(A[i], B[i], t))); };
  const lum = h => { const c = rgb(h); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; }, ink = h => lum(h) > 0.55 ? '#14141a' : '#ffffff';
  const words = (g, t, x, y, px, c, max) => { g.font = '900 ' + px + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width, k = max && w > max ? max / w : 1; g.save(); g.translate(x, y); g.scale(k, 1); g.fillStyle = c; g.fillText(t, 0, 0); g.restore(); };

  // ------------------------------------------------------------------ the floor
  // Narrow maple strips laid the length of the court in 4 x 8 ft panels, 2 inch lines, the lane, the marks and the painted border
  function court(team) {
    const P = 40, c = mk(FW * P, FH * P), g = c.getContext('2d'), m = v => v * P, r = rng(hash((team.abbr || '') + 'floor')), P1 = team.primary || '#ff5a4e';
    const cx = m(FW / 2), cy = m(FH / 2), x0 = cx - m(L / 2), y0 = cy - m(W / 2), cw = m(L), ch = m(W), bx = m(1.0), by = m(1.18);
    g.fillStyle = '#30333e'; g.fillRect(0, 0, c.width, c.height);
    g.save(); g.beginPath(); g.rect(x0, y0, cw, ch); g.clip(); g.fillStyle = '#dca765'; g.fillRect(x0, y0, cw, ch);
    for (let py = 0, k = 0; py < W; py += 1.22, k++) for (let px = -(k % 2) * 1.22; px < L; px += 2.44) { const q = (r() - 0.5) * 0.09; g.fillStyle = q > 0 ? 'rgba(255,232,190,' + q + ')' : 'rgba(96,48,12,' + -q + ')'; g.fillRect(x0 + m(px), y0 + m(py), m(2.44), m(1.22)); }
    for (let y = 0; y < ch; y += 3) for (let x = -r() * 60; x < cw;) { const l = 30 + r() * 70, q = (r() - 0.5) * 0.2; g.fillStyle = q > 0 ? 'rgba(255,236,200,' + q.toFixed(3) + ')' : 'rgba(90,45,10,' + (-q).toFixed(3) + ')'; g.fillRect(x0 + x, y0 + y, l, 3); g.fillStyle = 'rgba(74,36,10,.2)'; g.fillRect(x0 + x, y0 + y, 1, 3); x += l; }
    g.restore();
    // the painted border, with the name of the place on it
    g.fillStyle = P1; g.fillRect(x0 - bx, y0 - by, cw + 2 * bx, by); g.fillRect(x0 - bx, y0 + ch, cw + 2 * bx, by); g.fillRect(x0 - bx, y0, bx, ch); g.fillRect(x0 + cw, y0, bx, ch);
    const city = String(team.city || team.abbr || '').toUpperCase(), nick = String(team.name || '').toUpperCase(), I = ink(P1);
    words(g, (city + ' ' + nick).trim(), cx, y0 + ch + by * 0.54, by * 0.72, I, cw * 0.42);
    [[x0 - bx / 2, -1, city], [x0 + cw + bx / 2, 1, nick || city]].forEach(e => { g.save(); g.translate(e[0], cy); g.rotate(e[1] * Math.PI / 2); words(g, e[2], 0, m(0.03), bx * 0.74, I, ch * 0.7); g.restore(); });
    let lo = null; try { lo = SP().logo(team); } catch (e) {} if (lo) { const s = m(5.4); g.imageSmoothingEnabled = false; g.globalAlpha = 0.96; g.drawImage(lo, cx - s / 2, cy - s / 2, s, s); g.globalAlpha = 1; }
    // the lines: white, or the club's dark colour where the lane is too pale to read white on
    const pale = lum(P1) > 0.6, LN = '#ffffff', LK = pale ? mix(team.secondary && lum(team.secondary) < 0.5 ? team.secondary : '#2a3350', '#101420', 0.25) : LN, lw = m(0.065);
    [0, 1].forEach(e => {
      g.save(); g.translate(cx, cy); if (e) g.rotate(Math.PI); g.translate(-cw / 2, 0); g.lineWidth = lw;   // from here x is metres off the baseline, y across
      g.fillStyle = P1; g.globalAlpha = 0.93; g.fillRect(0, -m(KW / 2), m(KL), m(KW)); g.globalAlpha = 1; g.strokeStyle = LK;
      g.strokeRect(lw / 2, -m(KW / 2), m(KL), m(KW)); g.strokeStyle = LN; g.beginPath(); g.arc(m(KL), 0, m(1.83), -Math.PI / 2, Math.PI / 2); g.stroke();
      g.strokeStyle = LK; g.setLineDash([m(0.39), m(0.36)]); g.beginPath(); g.arc(m(KL), 0, m(1.83), Math.PI / 2, Math.PI * 1.5); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.moveTo(m(1.22), -m(1.22)); g.lineTo(m(RIM), -m(1.22)); g.arc(m(RIM), 0, m(1.22), -Math.PI / 2, Math.PI / 2); g.lineTo(m(1.22), m(1.22)); g.stroke();
      g.fillStyle = LN; [-1, 1].forEach(s => { [2.13, 3.05, 3.96, 4.88].forEach((x, i) => g.fillRect(m(x), s > 0 ? m(KW / 2) : -m(KW / 2) - m(0.2), i ? lw : m(0.18), m(0.2))); g.fillRect(m(8.53), s > 0 ? m(W / 2) - m(0.92) : -m(W / 2), lw, m(0.92)); });   // where they line up for free throws; the coaching box
      g.strokeStyle = LN; const xb = RIM + Math.sqrt(R3 * R3 - C3 * C3), a = Math.asin(C3 / R3), oc = C3 - 0.032, or = R3 - 0.032;
      g.beginPath(); g.moveTo(0, -m(oc)); g.lineTo(m(xb), -m(oc)); g.arc(m(RIM), 0, m(or), -a, a); g.lineTo(0, m(oc)); g.stroke(); g.restore();
    });
    g.strokeStyle = LN; g.lineWidth = lw; g.strokeRect(x0 - lw / 2, y0 - lw / 2, cw + lw, ch + lw); g.beginPath(); g.moveTo(cx, y0); g.lineTo(cx, y0 + ch); g.stroke();
    g.beginPath(); g.arc(cx, cy, m(1.83), 0, 7); g.stroke(); g.beginPath(); g.arc(cx, cy, m(0.61), 0, 7); g.stroke();
    return c;
  }

  // ------------------------------------------------------------------ the stands
  const light = (x, y, z, nx, ny, nz) => {   // the rig over the floor: hot on the court, falling off up the stands
    const dx = Math.max(0, Math.abs(x) - 13), dz = Math.max(0, Math.abs(z) - 7), d = Math.hypot(dx, dz), f = ny === undefined ? 0.9 : clamp(0.62 + ny * 0.42 + ((z > 0 ? -1 : 1) * nz + (x > 0 ? -1 : 1) * nx) * 0.1, 0.2, 1.1), v = (0.34 + 0.86 / (1 + d * d * 0.006)) * f * (1 - 0.35 * smooth((y - 8) / 12)); return [v, v, v * 1.02];
  };
  const VS = 'attribute vec4 side; attribute vec3 tint; uniform vec3 cp; uniform vec2 off; varying vec2 vU; varying vec3 vC; void main(){ vU = uv + off; vC = tint; gl_Position = dot(cp.xz - side.xy, side.zw) < -0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const FS = 'uniform sampler2D map; uniform float mul; varying vec2 vU; varying vec3 vC; void main(){ vec4 c = texture2D(map, vU); gl_FragColor = vec4(c.rgb * vC * mul, c.a); }';

  function build(o) {
    const T = TH(), H = o.host, A = o.guest, P1 = H.primary || '#ff5a4e', P2 = H.secondary || '#ffffff', acc = lum(P2) > 0.18 ? P2 : '#ffffff', deep = mix(P1, '#0c0e14', 0.35), r = rng(hash((H.abbr || '') + 'arena'));
    const g = new T.Group(), tx = [], mats = {}, B = {}, cp = { value: new T.Vector3() }, seats = [];
    const tex = (c, px) => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; if (px) t.magFilter = T.NearestFilter; tx.push(t); return t; }, paint = (w, h, f) => { const c = mk(w, h); f(c.getContext('2d'), w, h); return c; };
    const add = (k, c, q) => { q = q || {}; mats[k] = { lit: q.lit !== false, m: new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { map: { value: q.tex || tex(c) }, cp, off: { value: new T.Vector2() }, mul: { value: 1 } }, transparent: !!q.add, depthWrite: !q.add, blending: q.add ? T.AdditiveBlending : T.NormalBlending, side: q.two ? T.DoubleSide : T.FrontSide }) }; };
    const white = paint(4, 4, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); });
    add('flat', white); add('glow', white, { lit: false });
    add('seat', paint(64, 64, (c) => { const s = mix(P1, '#101218', 0.12), R = (x, y, w, h, q) => { c.fillStyle = q; c.fillRect(x, y, w, h); }; R(0, 0, 64, 64, '#15161c'); R(5, 8, 54, 56, '#0a0b0f'); R(8, 10, 48, 50, s); R(8, 10, 48, 5, mix(s, '#ffffff', 0.22)); R(8, 46, 48, 14, mix(s, '#000000', 0.35)); R(30, 15, 4, 30, mix(s, '#000000', 0.18)); }));
    add('suite', paint(256, 128, (c, w, h) => { c.fillStyle = '#0d0f16'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2; i++) { const q = c.createLinearGradient(0, 14, 0, 100); q.addColorStop(0, '#ffe2ac'); q.addColorStop(0.5, '#a8743c'); q.addColorStop(1, '#2a1c14'); c.fillStyle = q; c.fillRect(8 + i * 128, 14, 112, 86); c.fillStyle = '#14100e'; for (let k = 0; k < 5; k++) { const x = 16 + i * 128 + r() * 90, b = 24 + r() * 18; c.fillRect(x, 100 - b, 9, b); c.fillRect(x + 1, 92 - b, 7, 8); } c.fillStyle = '#0d0f16'; c.fillRect(63 + i * 128, 14, 3, 86); } }), { lit: false });
    add('halo', paint(64, 64, (c) => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.4, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }), { lit: false, add: 1, two: 1 });
    const rc = mk(1024, 32), rt = tex(rc), bc = mk(384, 216), bt = tex(bc); bt.wrapS = bt.wrapT = T.ClampToEdgeWrapping; add('ribbon', null, { lit: false, tex: rt }); add('board', null, { lit: false, tex: bt });
    // a b c d: bottom left, bottom right, top right, top left as you look at it. n: the way in to the court from here (0,0: always drawn)
    const quad = (k, a, b, c, d, n, q) => {
      q = q || {}; const Q = B[k] || (B[k] = { p: [], u: [], c: [], s: [], i: [] }), i0 = Q.p.length / 3, ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ad = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], N = [ab[1] * ad[2] - ab[2] * ad[1], ab[2] * ad[0] - ab[0] * ad[2], ab[0] * ad[1] - ab[1] * ad[0]], nl = Math.hypot(N[0], N[1], N[2]) || 1, uv = q.uv || [0, 0, 1, 1], c1 = rgb(q.c || '#ffffff'), c2 = q.c2 ? rgb(q.c2) : c1, mx = (a[0] + c[0]) / 2, mz = (a[2] + c[2]) / 2;
      [a, b, c, d].forEach((v, j) => { const e = mats[k].lit ? light(v[0], v[1], v[2], N[0] / nl, N[1] / nl, N[2] / nl) : [1, 1, 1], w = j < 2 ? c1 : c2; Q.p.push(v[0], v[1], v[2]); Q.u.push(uv[j === 0 || j === 3 ? 0 : 2], uv[j < 2 ? 1 : 3]); Q.c.push(w[0] * e[0], w[1] * e[1], w[2] * e[2]); Q.s.push(mx, mz, n ? n[0] : 0, n ? n[1] : 0); });
      Q.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    };
    const box = (k, x, y, z, w, h, d, c) => { const a = w / 2, b = d / 2, q = { c }, p = (i, j, l) => [x + i * a, y + (j ? h : 0), z + l * b]; quad(k, p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1), 0, q); quad(k, p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1), 0, q); quad(k, p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1), 0, q); quad(k, p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), 0, q); quad(k, p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1), 0, q); };
    const loop = (d, step) => {   // points round the bowl, d back from the front row, each with the way in
      const hx = X0 + d, hz = Z0 + d, rr = 3.2 + d, out = [], ix = hx - rr, iz = hz - rr;
      const run = (x0, z0, x1, z1, nx, nz) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let i = 0; i < n; i++) out.push([lerp(x0, x1, i / n), lerp(z0, z1, i / n), nx, nz]); }, arc = (cx, cz, a) => { const n = Math.max(3, Math.round(rr * Math.PI / 2 / step)); for (let i = 0; i < n; i++) { const q = a + i / n * Math.PI / 2; out.push([cx + Math.cos(q) * rr, cz + Math.sin(q) * rr, -Math.cos(q), -Math.sin(q)]); } };
      run(hx, -iz, hx, iz, -1, 0); arc(ix, iz, 0); run(ix, hz, -ix, hz, 0, -1); arc(-ix, iz, Math.PI / 2); run(-hx, iz, -hx, -iz, 1, 0); arc(-ix, -iz, Math.PI); run(-ix, -hz, ix, -hz, 0, 1); arc(ix, -iz, Math.PI * 1.5); return out;
    };
    const way = (p, q) => { const x = p[2] + q[2], z = p[3] + q[3], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
    const stand = (d0, y0, rows, rise, depth, deck) => {
      for (let i = 0; i < rows; i++) {
        const d = d0 + i * depth, y = y0 + i * rise, a = loop(d, 2.2), n = a.length, back = (p, k) => [p[0] - p[2] * k, p[1] - p[3] * k];
        for (let j = 0; j < n; j++) {
          const p = a[j], q = a[(j + 1) % n], w = way(p, q), P = back(p, depth), Q = back(q, depth), S1 = back(p, depth * 0.62), S2 = back(q, depth * 0.62), len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          quad('flat', [p[0], y - rise, p[1]], [q[0], y - rise, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], w, { c: i === 0 ? (deck ? '#20232c' : P1) : '#5a5e6a' });
          quad('flat', [p[0], y, p[1]], [q[0], y, q[1]], [Q[0], y, Q[1]], [P[0], y, P[1]], w, { c: '#3f424e' });
          quad('seat', [S1[0], y, S1[1]], [S2[0], y, S2[1]], [S2[0], y + 0.8, S2[1]], [S1[0], y + 0.8, S1[1]], w, { uv: [0, 0, Math.max(1, Math.round(len / 0.55)), 1] });
        }
        loop(d + depth * 0.55, 0.62).forEach((p, j) => { if (j % 22 > 1) seats.push([p[0] + (r() - 0.5) * 0.1, y, p[1] + (r() - 0.5) * 0.06, p[2], p[3], i, deck]); });
      }
    };
    const band = (d, y0, y1, k, q, step) => { const a = loop(d, step || 3.1); let u = 0; a.forEach((p, i) => { const s = a[(i + 1) % a.length], l = Math.hypot(s[0] - p[0], s[1] - p[1]) / 20; quad(k, [p[0], y0, p[1]], [s[0], y0, s[1]], [s[0], y1, s[1]], [p[0], y1, p[1]], way(p, s), q && q.run ? { uv: [u, 0, u + l, 1] } : q); u += l; }); };
    const U0 = LOW * ROW.d + 1.2, top = 1.0 + (LOW - 1) * ROW.h, wall = U0 - 1.3 + UP * 0.86, wy = top + 3.5 + UP * 0.62;
    stand(0, 1.0, LOW, ROW.h, ROW.d, 0); band(0, 0, 0.58, 'flat', { c: P1 }); band(-0.03, 0.3, 0.92, 'ribbon', { run: 1 }, 2.4);
    band(U0 - 0.9, top, top + 0.7, 'flat', { c: '#14161d' }); band(U0 - 0.9, top + 0.7, top + 2.6, 'suite'); band(U0 - 1.3, top + 2.6, top + 3.5, 'flat', { c: deep }); band(U0 - 1.33, top + 2.75, top + 3.4, 'ribbon', { run: 1 }, 2.4);
    stand(U0 - 1.3, top + 3.85, UP, 0.62, 0.86, 1); band(wall, wy - 0.4, wy + 6, 'flat', { c: '#1a1c25', c2: '#0b0c11' });
    // the floor of the building outside the court's own picture, and its roof
    const X = 60, Y = -0.012, fl = (a, b, c, d) => quad('flat', [a, Y, d], [c, Y, d], [c, Y, b], [a, Y, b], 0, { c: '#30333e' }); fl(-X, -X, X, -FH / 2); fl(-X, FH / 2, X, X); fl(-X, -FH / 2, -FW / 2, FH / 2); fl(FW / 2, -FH / 2, X, FH / 2);
    quad('glow', [-X, wy + 6, -X], [X, wy + 6, -X], [X, wy + 6, X], [-X, wy + 6, X], 0, { c: '#07080c' });
    // overhead: trusses, lamps with their glow, the board
    [-9, 9].forEach(z => { box('flat', 0, 17.4, z, 40, 0.5, 0.5, '#3a3d48'); for (let i = -4; i <= 4; i++) { const x = i * 4.6; box('flat', x, 16.9, z, 0.8, 0.4, 1.4, '#17181d'); quad('glow', [x - 0.3, 16.88, z - 0.6], [x + 0.3, 16.88, z - 0.6], [x + 0.3, 16.88, z + 0.6], [x - 0.3, 16.88, z + 0.6], 0, { c: '#ffffff' }); quad('halo', [x - 1.6, 15.4, z], [x + 1.6, 15.4, z], [x + 1.6, 18.4, z], [x - 1.6, 18.4, z], 0, { c: '#8a90a8' }); } }); [-15, 15].forEach(x => box('flat', x, 17.4, 0, 0.5, 0.5, 26, '#3a3d48'));
    { const y = 9.35, w = 4.4, h = 2.48, e = w / 2 + 0.16, a = w / 2; box('glow', 0, y - 0.25, 0, w + 0.3, h + 0.5, w + 0.3, '#0c0d12');
      const face = (k, y0, y1, a2, e2, q) => { quad(k, [-a2, y0, e2], [a2, y0, e2], [a2, y1, e2], [-a2, y1, e2], 0, q); quad(k, [a2, y0, -e2], [-a2, y0, -e2], [-a2, y1, -e2], [a2, y1, -e2], 0, q); quad(k, [e2, y0, a2], [e2, y0, -a2], [e2, y1, -a2], [e2, y1, a2], 0, q); quad(k, [-e2, y0, -a2], [-e2, y0, a2], [-e2, y1, a2], [-e2, y1, -a2], 0, q); };
      face('board', y, y + h, a, e); box('glow', 0, y - 0.8, 0, 4, 0.6, 4, '#0c0d12'); face('ribbon', y - 0.72, y - 0.3, 2, 2.02, { uv: [0, 0, 0.3, 1] }); }
    Object.keys(B).forEach(k => {
      const Q = B[k], geo = new T.BufferGeometry(), at = (n, a, s) => geo.setAttribute(n, new T.BufferAttribute(new Float32Array(a), s)); at('position', Q.p, 3); at('uv', Q.u, 2); at('tint', Q.c, 3); at('side', Q.s, 4);
      geo.setIndex(new T.BufferAttribute(Q.p.length / 3 > 65535 ? new Uint32Array(Q.i) : new Uint16Array(Q.i), 1)); const me = new T.Mesh(geo, mats[k].m); me.frustumCulled = false; me.name = 'bowl-' + k; me.renderOrder = k === 'halo' ? 6 : -2; g.add(me);
    });
    // the people: the walk-in's own (pregame.js), in these seats
    const cw = { seats, zones: { bowl: { g, at: light } } }; HR.Pregame.crowd(cw, { host: H, guest: A, guestPart: 0.09, cull: 1 }); const U = cw.crowdMat.uniforms; U.cp = U.cp || cp; U.cp.value = cp.value; U.fill.value = 1; cw.crowd.renderOrder = -2; tx.push(cw.crowdTex);

    const city = String(H.city || H.abbr || '').toUpperCase(), nick = String(H.name || '').toUpperCase();
    const strip = (list, bg, fg) => { const c = rc.getContext('2d'); c.fillStyle = bg || P1; c.fillRect(0, 0, 1024, 32); const q = c.createLinearGradient(0, 0, 0, 32); q.addColorStop(0, 'rgba(255,255,255,.18)'); q.addColorStop(1, 'rgba(0,0,0,.25)'); c.fillStyle = q; c.fillRect(0, 0, 1024, 32); for (let i = 0; i < 4; i++) { words(c, list[i % list.length], 128 + i * 256, 17.5, 23, fg || ink(bg || P1), 220); c.fillStyle = acc; c.fillRect(i * 256 - 2, 7, 4, 18); } rt.needsUpdate = true; };
    const base = [city, nick, "LET'S GO", nick]; strip(base);
    let lh = null, la = null; try { lh = SP().logo(H); la = SP().logo(A); } catch (e) {}
    let last = ''; const score = (a, b, q) => {   // a: the building's team
      const k = a + '|' + b + '|' + q; if (k === last) return; last = k; const c = bc.getContext('2d'), w = 384, h = 216, q1 = c.createLinearGradient(0, 0, w, h); q1.addColorStop(0, mix(P1, '#0a0b14', 0.35)); q1.addColorStop(0.5, '#0a0b14'); q1.addColorStop(1, mix(A.primary || '#888888', '#0a0b14', 0.35)); c.fillStyle = q1; c.fillRect(0, 0, w, h); c.imageSmoothingEnabled = false;
      [[lh, 88, H, a], [la, 296, A, b]].forEach(e => { if (e[0]) c.drawImage(e[0], e[1] - 46, 12, 92, 92); words(c, String(e[3]), e[1], 144, 84, '#ffffff', 130); words(c, String(e[2].abbr || '').toUpperCase(), e[1], 198, 26, '#c8ccd8', 130); }); words(c, q, 192, 110, 40, '#ffd23f', 70); bt.needsUpdate = true; bt.wrapS = bt.wrapT = T.ClampToEdgeWrapping;
    };
    score(0, 0, '');
    let t = r() * 40, up = 0.1, to = 0.1, hot = 0, say = 0, fl2 = 0; const ax = new T.Vector3();
    return {
      g, seats: seats.length, score,
      // k 0..1: how much of the building is on its feet. It sits back down by itself
      cheer(k, flash) { hot = Math.max(hot, clamp(k, 0, 1)); if (flash) fl2 = Math.max(fl2, flash); },
      idle(k) { to = clamp(k, 0, 1); },
      say(list, s, bg, fg) { strip([].concat(list), bg, fg); say = s || 3; },
      tick(dt, cam) {
        t += dt; hot = Math.max(0, hot - dt * 0.16); fl2 = Math.max(0, fl2 - dt * 0.5); const w = Math.max(to, smooth(hot * 1.15)); up += (w - up) * (1 - Math.exp(-dt * (w > up ? 4.5 : 1.1)));
        if (say > 0 && (say -= dt) <= 0) strip(base);
        U.t.value = t; U.cheer.value = up; U.fl.value = Math.min(1, 0.35 + fl2); const b = 0.82 + Math.min(0.3, fl2 * 0.25); U.mul.value.set(b, b, b * 1.02); mats.flat.m.uniforms.mul.value = mats.seat.m.uniforms.mul.value = b;
        cp.value.copy(cam.position); ax.set(1, 0, 0).applyQuaternion(cam.quaternion); ax.y = 0; U.rt.value.copy(ax.normalize()); mats.ribbon.m.uniforms.off.value.x = t * 0.028 % 1;
      },
      dispose() { tx.forEach(q => q.dispose()); }
    };
  }
  HR.Bowl = { build, court, FW, FH };
})();
