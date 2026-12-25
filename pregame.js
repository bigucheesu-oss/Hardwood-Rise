/* Hardwood Rise — game day (v95, v96, Shine: "a fully alive stadium environment pre game").
   Before tip-off you live the hour in front of it, in a 3D arena with the game's own 8-bit people:
     walk       the players' parking lot in your pregame fit, a cameraman backing up in front of you, in at the back entrance and
                free to roam that club's own back of house (backstage.js: halls, rooms, crews at work), then the dark tunnel
                with the arena a glare at the end of it, and the bowl with the lights on and nobody in it yet
     locker     teammates on their phones, talking, getting dressed. Your locker is the one with the light on it
     runout     the mouth of the tunnel in the team's warm-ups, the crowd and the music, hands over the rail
     shoot      the shootaround (nothing in it counts)
     intro      first person on the bench, the house lights down, the announcer calls your number, down the line of teammates
   HR.Pregame.run(o) -> Promise, resolved when it is time for the jump ball (or it was skipped).
     o: { app, Snd, my, opp, home, playoff, label, me: { look, name, number, pos, fame, id }, us: [starters], roster: [my team],
          kit, oppKit, themRoster, fast }
   Nothing here touches the save or the game's result. Everything is built from the two teams it is given and thrown away at the end.
   Units are metres. The bowl never moves: the mouth of the tunnel is z -46, the floor is centred on z -75.8.
   Everything behind the mouth comes from HR.Backstage.plan(host) and is different in every building: ask W.plan and W.nav, never a
   coordinate. */
(function () {
  'use strict';
  const HR = window.HR = window.HR || {};
  const TH = () => window.THREE, SP = () => HR.Sprites, K = () => HR.City && HR.City.KIT;
  const PX = 1.98 / 64, TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const rng = seed => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rgb = h => { if (Array.isArray(h)) return h; const n = typeof h === 'number' ? h : parseInt(String(h).replace('#', ''), 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex([0, 1, 2].map(i => lerp(A[i], B[i], t))); };
  const lum = h => { const c = rgb(h); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; };
  const ink = h => lum(h) > 0.55 ? '#14141a' : '#ffffff';
  const angd = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const FONT = '"Barlow Condensed","Arial Narrow",Arial,sans-serif';

  // ------------------------------------------------------------------ building: everything still is a handful of merged meshes
  // A zone (parking lot, tunnel, a room, the bowl) collects quads per material; bake() lights every corner from the zone's own
  // light panels, so the room has soft pools of light and dark corners without a single live light.
  function Zone(name, o) { this.name = name; this.b = {}; this.L = []; this.o = o || {}; this.amb = rgb(this.o.amb || '#8a8c94'); this.fn = this.o.light || null; }
  Zone.prototype = {
    light(x, y, z, I, c, dir) { this.L.push({ x, y, z, I, c: rgb(c || '#ffffff'), n: dir || [0, -1, 0] }); },
    at(x, y, z, nx, ny, nz) {   // the light that reaches a point (n: which way the surface faces; none = a person)
      if (this.fn) return this.fn(x, y, z, nx, ny, nz);
      const a = this.amb, out = [a[0], a[1], a[2]], man = nx === undefined;
      for (let i = 0; i < this.L.length; i++) {
        const l = this.L[i], dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 170) continue;
        const d = Math.sqrt(d2) + 0.01, e = -(dx * l.n[0] + dy * l.n[1] + dz * l.n[2]) / d, f = man ? 0.62 : Math.max(0, (dx * nx + dy * ny + dz * nz) / d * 0.85 + 0.15);
        const k = l.I * Math.max(0, e * 0.8 + 0.2) * f / (0.55 + d2 * 0.34); out[0] += k * l.c[0]; out[1] += k * l.c[1]; out[2] += k * l.c[2];
      }
      return out;
    },
    batch(m) { return this.b[m] || (this.b[m] = { p: [], n: [], u: [], c: [], i: [], ao: [] }); },
    // a b c d: bottom-left, bottom-right, top-right, top-left as you look at it. o.m [w, h]: metres one tile of the texture covers;
    // o.uv [u0, v0, u1, v1]: a piece of it instead. o.c colour, o.seg how finely the light is worked out
    quad(m, a, b, c, d, o) {
      o = o || {}; const B = this.batch(m), sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], ab = sub(b, a), ad = sub(d, a);
      const lw = Math.hypot(ab[0], ab[1], ab[2]), lh = Math.hypot(ad[0], ad[1], ad[2]); let n = [ab[1] * ad[2] - ab[2] * ad[1], ab[2] * ad[0] - ab[0] * ad[2], ab[0] * ad[1] - ab[1] * ad[0]]; const nl = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map(v => v / nl);
      const seg = o.seg || 0.9, nu = o.seg === 0 ? 1 : clamp(Math.ceil(lw / seg), 1, 60), nv = o.seg === 0 ? 1 : clamp(Math.ceil(lh / seg), 1, 60), uv = o.uv || (o.m ? [0, 0, lw / o.m[0], lh / o.m[1]] : [0, 0, 1, 1]), off = o.off || [0, 0], col = rgb(o.c || '#ffffff'), i0 = B.p.length / 3;
      const c2 = o.c2 ? rgb(o.c2) : null;   // c2: the colour it runs to at the top
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const s = i / nu, t = j / nv, P = [0, 1, 2].map(k => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t);
        B.p.push(P[0], P[1], P[2]); B.n.push(n[0], n[1], n[2]); B.u.push(lerp(uv[0], uv[2], s) + off[0], lerp(uv[1], uv[3], t) + off[1]);
        B.c.push(c2 ? lerp(col[0], c2[0], t) : col[0], c2 ? lerp(col[1], c2[1], t) : col[1], c2 ? lerp(col[2], c2[2], t) : col[2]); B.ao.push(o.ao == null ? 1 : o.ao);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const v = i0 + j * (nu + 1) + i; B.i.push(v, v + 1, v + nu + 2, v, v + nu + 2, v + nu + 1); }
    },
    // a flat panel facing a direction: centre x y z, width, height; f: 'l' faces +x (it is on the left wall), 'r' faces -x, 'n' faces -z, 's' faces +z, 'u' up, 'd' down
    panel(m, x, y, z, w, h, f, o) {
      const a = w / 2, b = h / 2;
      if (f === 'l') this.quad(m, [x, y - b, z + a], [x, y - b, z - a], [x, y + b, z - a], [x, y + b, z + a], o);
      else if (f === 'r') this.quad(m, [x, y - b, z - a], [x, y - b, z + a], [x, y + b, z + a], [x, y + b, z - a], o);
      else if (f === 's') this.quad(m, [x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z], o);
      else if (f === 'n') this.quad(m, [x + a, y - b, z], [x - a, y - b, z], [x - a, y + b, z], [x + a, y + b, z], o);
      else if (f === 'u') this.quad(m, [x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b], o);
      else this.quad(m, [x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], o);
    },
    // a box standing on y. o.ry turns it, o.m tiles, o.skip: faces left out (a string of l r n s u d), o.top another colour for the lid
    box(m, x, y, z, w, h, d, o) {
      o = o || {}; const r = o.ry || 0, C = Math.cos(r), S = Math.sin(r), a = w / 2, b = d / 2, tw = o.taper == null ? 1 : o.taper, P = (px, py, pz) => { const k = py ? tw : 1; return [x + px * k * C + pz * k * S, y + py, z - px * k * S + pz * k * C]; }, sk = o.skip || '', q = Object.assign({ seg: 1.6 }, o), T = o.top ? Object.assign({}, q, { c: o.top }) : q;
      if (sk.indexOf('s') < 0) this.quad(m, P(-a, 0, b), P(a, 0, b), P(a, h, b), P(-a, h, b), q);
      if (sk.indexOf('n') < 0) this.quad(m, P(a, 0, -b), P(-a, 0, -b), P(-a, h, -b), P(a, h, -b), q);
      if (sk.indexOf('l') < 0) this.quad(m, P(-a, 0, -b), P(-a, 0, b), P(-a, h, b), P(-a, h, -b), q);
      if (sk.indexOf('r') < 0) this.quad(m, P(a, 0, b), P(a, 0, -b), P(a, h, -b), P(a, h, b), q);
      if (sk.indexOf('u') < 0) this.quad(m, P(-a, h, b), P(a, h, b), P(a, h, -b), P(-a, h, -b), T);
      if (sk.indexOf('d') < 0 && y > 0.05) this.quad(m, P(-a, 0, -b), P(a, 0, -b), P(a, 0, b), P(-a, 0, b), q);
    },
    cyl(m, x, y, z, r0, r1, h, o) {
      o = o || {}; const n = o.n || 10, ax = o.axis || 'y', at = (a, t) => { const r = lerp(r0, r1, t), c = Math.cos(a) * r, s = Math.sin(a) * r; return ax === 'y' ? [x + c, y + h * t, z - s] : ax === 'z' ? [x + c, y + s, z + h * t] : [x + h * t, y + c, z + s]; }, q = Object.assign({ seg: 0 }, o), sg = o.seg ? Math.ceil(h / o.seg) : 1;
      for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; for (let k = 0; k < sg; k++) this.quad(m, at(a, k / sg), at(b, k / sg), at(b, (k + 1) / sg), at(a, (k + 1) / sg), Object.assign({}, q, { uv: [i / n, k / sg, (i + 1) / n, (k + 1) / sg] })); if (o.cap && ax === 'y') { const t = at(a, 1), u = at(b, 1), c = [x, y + h, z]; this.quad(m, c, t, u, c, q); } }
    },
    bake(M, parent) {
      const T = TH(), g = this.g = new T.Group(); g.name = this.name; this.mats = [];
      Object.keys(this.b).forEach(k => {
        const B = this.b[k], D = M.get(k), n = B.p.length / 3, c = new Float32Array(n * 3), H = this.o.h || 99;
        for (let i = 0; i < n; i++) {
          const q = i * 3, y = B.p[q + 1], ny = B.n[q + 1]; let e;
          if (D.lit === false) e = [1, 1, 1];
          else {
            e = this.at(B.p[q], y, B.p[q + 2], B.n[q], ny, B.n[q + 2]);
            const up = Math.abs(ny) > 0.7, ao = (up ? 1 : (0.72 + 0.28 * smooth(y / 0.55)) * (0.8 + 0.2 * smooth((H - y) / 0.6))) * B.ao[i]; e = [e[0] * ao, e[1] * ao, e[2] * ao];
          }
          c[q] = Math.min(1.6, B.c[q] * e[0]); c[q + 1] = Math.min(1.6, B.c[q + 1] * e[1]); c[q + 2] = Math.min(1.6, B.c[q + 2] * e[2]);
        }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(B.p), 3)); geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(B.u), 2)); geo.setAttribute('color', new T.BufferAttribute(c, 3));
        geo.setIndex(new T.BufferAttribute(n > 65535 ? new Uint32Array(B.i) : new Uint16Array(B.i), 1));
        const mt = D.make(); this.mats.push(mt); mt.userData.lit = D.lit !== false; mt.userData.k = k; const me = new T.Mesh(geo, mt); me.name = k; me.renderOrder = D.order || 0; g.add(me);
      });
      this.b = {}; if (this.xf) { g.position.set(this.xf.x, 0, this.xf.z); g.rotation.y = this.xf.a; } if (parent) parent.add(g); return g;
    },
    // turn the lights of a baked zone up or down (glow: the things that shine by themselves)
    dim(k, glow) { this.mats.forEach(m => { const q = glow && typeof glow === 'object' && !Array.isArray(glow) ? (glow[m.userData.k] == null ? glow.all : glow[m.userData.k]) : glow, v = m.userData.lit ? k : q == null ? 1 : q; if (Array.isArray(v)) m.color.setRGB(v[0], v[1], v[2]); else m.color.setRGB(v, v, v); }); }
  };

  // materials by name: a texture, whether the zone's lights fall on it, see-through or not
  function Mats() {
    const T = TH(), D = {}, tx = [];
    const tex = (c, o) => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (o && o.px) { t.magFilter = T.NearestFilter; t.minFilter = T.LinearMipmapLinearFilter; } t.anisotropy = 4; tx.push(t); return t; };
    return {
      add(k, c, o) { o = o || {}; const t = c ? tex(c, o) : null; D[k] = { lit: o.lit, order: o.order, tex: t, make: () => { const m = new T.MeshBasicMaterial({ map: t, vertexColors: true, side: o.two ? T.DoubleSide : T.FrontSide, transparent: !!o.op || !!o.add || !!o.blend, opacity: o.op || 1, depthWrite: !(o.add || o.blend) }); if (o.cut) m.alphaTest = 0.5; if (o.add) m.blending = T.AdditiveBlending; if (o.off) { m.polygonOffset = true; m.polygonOffsetFactor = -o.off; m.polygonOffsetUnits = -o.off * 2; } return m; } }; return D[k]; },
      get(k) { return D[k] || D.flat; }, tex, dispose() { tx.forEach(t => t.dispose()); }
    };
  }

  // signs, posters, plates and logos share one big sheet, so a hall full of them is one mesh
  function Sheet(size) {
    const c = mk(size, size), g = c.getContext('2d'); let x = 2, y = 2, rh = 0;
    return {
      c, put(w, h, draw) {   // -> uv rect of a w x h piece
        if (x + w + 2 > size) { x = 2; y += rh + 3; rh = 0; } if (y + h + 2 > size) { console.warn('HR.Pregame sheet full'); y = 2; }
        g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(g, w, h); g.restore();
        const r = [(x + 0.5) / size, 1 - (y + h - 0.5) / size, (x + w - 0.5) / size, 1 - (y + 0.5) / size]; r.asp = w / h; x += w + 3; rh = Math.max(rh, h); return r;
      }
    };
  }
  const words = (g, t, x, y, px, c, o) => { o = o || {}; g.font = (o.it ? 'italic ' : '') + (o.wt || 800) + ' ' + px + 'px ' + (o.font || FONT); g.textAlign = o.al || 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width, k = o.max && w > o.max ? o.max / w : 1; g.save(); g.translate(x, y); g.scale(k, 1); if (o.st) { g.lineWidth = o.sw || px * 0.1; g.strokeStyle = o.st; g.lineJoin = 'round'; g.strokeText(t, 0, 0); } g.fillStyle = c; g.fillText(t, 0, 0); g.restore(); };
  const pxImg = (g, im, x, y, w, h) => { if (!im) return; g.imageSmoothingEnabled = false; g.drawImage(im, x, y, w, h); g.imageSmoothingEnabled = true; };
  const speck = (g, w, h, r, n, a, b) => { for (let i = 0; i < n; i++) { g.fillStyle = (r() < 0.5 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + (a + r() * b).toFixed(3) + ')'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } };
  const blotch = (g, w, h, r, n, c, a) => { for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, q = w * (0.08 + r() * 0.25), gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a * r(); g.fillStyle = gr; g.fillRect(0, 0, w, h); } g.globalAlpha = 1; };

  // a pixel jersey on a hanger
  function jersey(g, w, h, c1, c2, num, back, name) {
    const u = w / 24, R = (x, y, a, b, c) => { g.fillStyle = c; g.fillRect(Math.round(x * u), Math.round(y * u), Math.ceil(a * u), Math.ceil(b * u)); };
    R(11, 0, 2, 2, '#3a3a40'); R(6, 2, 12, 1, '#3a3a40');
    R(3, 3, 18, 27, '#111'); R(2, 9, 20, 21, '#111'); R(4, 4, 16, 25, c1); R(3, 10, 18, 19, c1); R(9, 3, 6, 3, '#111'); R(10, 3, 4, 2, mix(c1, '#000000', 0.45));
    R(4, 4, 1, 7, c2); R(19, 4, 1, 7, c2); R(8, 3, 1, 3, c2); R(15, 3, 1, 3, c2); R(9, 6, 6, 1, c2); R(3, 27, 18, 1, c2); R(18, 11, 2, 16, mix(c1, '#000000', 0.18)); R(3, 11, 1, 16, c2); R(20, 11, 1, 16, c2);
    if (name) words(g, name, 12 * u, 10 * u, 4 * u, c2, { max: 13 * u });
    words(g, String(num == null ? '' : num), 12 * u, 18.5 * u, 13 * u, c2, { max: 13 * u, st: '#111', sw: u });
  }

  // ------------------------------------------------------------------ THE ARENA
  const CZ = -75.8, VOM = -56.4, ROW = { d: 0.85, h: 0.42 };
  function buildWorld(o) {
    const T = TH(), S = SP(), M = Mats(), H = o.host, r = rng(hash(H.abbr + 'arena')), P1 = H.primary, P2 = H.secondary;
    const deep = mix(P1, '#0c0e14', 0.35), dk = mix(P1, '#0a0b10', 0.62), pale = mix(P1, '#ffffff', 0.18), acc = lum(P2) > 0.18 ? P2 : '#ffffff', city = String(H.city || '').toUpperCase(), nick = String(H.name || '').toUpperCase();
    const W = { zones: {}, blk: [], doors: [], M, spots: {}, tick: [], group: new T.Group() };
    const zone = (n, q) => (W.zones[n] = new Zone(n, q)), block = (x0, z0, x1, z1, low) => W.blk.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), low ? 0 : 1]);
    const logo = S.logo(H);

    // ---- surfaces
    const cv = (w, h, f) => { const c = mk(w, h); f(c.getContext('2d'), w, h); return c; };
    M.add('flat', null); M.add('glow', null, { lit: false });
    M.add('conc', cv(512, 512, (g, w, h) => { g.fillStyle = '#a5a29c'; g.fillRect(0, 0, w, h); blotch(g, w, h, r, 26, '#55524c', 0.3); blotch(g, w, h, r, 16, '#d8d4ca', 0.3); speck(g, w, h, r, 2600, 0.02, 0.06); g.strokeStyle = 'rgba(40,38,34,.5)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); g.fillStyle = 'rgba(40,38,34,.45)';[[60, 60], [452, 60], [60, 452], [452, 452]].forEach(p => { g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); }); g.strokeStyle = 'rgba(50,46,40,.3)'; g.lineWidth = 1; for (let i = 0; i < 5; i++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 60; y += r() * 30; g.lineTo(x, y); } g.stroke(); } }));
    M.add('ramp', cv(512, 512, (g, w, h) => {   // the stamped concrete of an arena's truck ramp
      g.fillStyle = '#8f8b83'; g.fillRect(0, 0, w, h); blotch(g, w, h, r, 30, '#4a4640', 0.32); blotch(g, w, h, r, 14, '#c8c2b6', 0.25); speck(g, w, h, r, 3400, 0.02, 0.08);
      for (let y = 0; y < 16; y++) { const b = y % 2 ? 0 : 42; for (let x = -1; x < 7; x++) { g.fillStyle = 'rgba(30,27,24,' + (0.28 + r() * 0.18) + ')'; g.fillRect(x * 85 + b, y * 32, 2.5, 32); if (r() < 0.3) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,250,235') + ',.05)'; g.fillRect(x * 85 + b, y * 32, 85, 32); } } g.fillStyle = 'rgba(30,27,24,.38)'; g.fillRect(0, y * 32, w, 2.5); }
    }));
    M.add('floor', cv(512, 512, (g, w, h) => { g.fillStyle = '#9aa0ab'; g.fillRect(0, 0, w, h); blotch(g, w, h, r, 22, '#6d7480', 0.22); blotch(g, w, h, r, 16, '#cfd6e0', 0.22); speck(g, w, h, r, 5200, 0.02, 0.07); }), { op: 0.8, order: 1 });
    M.add('mark', null, { op: 0.86, order: 2, off: 1 });
    M.add('tile', cv(256, 256, (g, w, h) => { g.fillStyle = '#c9ccd4'; g.fillRect(0, 0, w, h); speck(g, w, h, r, 900, 0.02, 0.05); g.strokeStyle = 'rgba(60,64,76,.55)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); }));
    const blockTex = (c, line) => cv(512, 256, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = -1; x < 5; x++) { const X = x * 128 + (y % 2 ? 64 : 0), Y = y * 64, q = (r() - 0.5) * 0.09; g.fillStyle = q > 0 ? 'rgba(255,255,255,' + q + ')' : 'rgba(0,0,0,' + (-q) + ')'; g.fillRect(X, Y, 128, 64); g.fillStyle = line; g.fillRect(X, Y, 128, 3); g.fillRect(X, Y, 3, 64); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(X + 3, Y + 3, 125, 2); } speck(g, w, h, r, 900, 0.01, 0.04); });
    M.add('block', blockTex('#d9dce3', 'rgba(70,76,92,.42)')); M.add('blockd', blockTex('#ffffff', 'rgba(0,0,0,.28)'));
    M.add('panel', cv(256, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#ffffff'); q.addColorStop(1, '#d4d6dc'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, 3, h); g.fillRect(0, 0, w, 3); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(3, 3, 2, h); g.fillRect(3, 3, w, 2); }));
    M.add('wood', cv(256, 512, (g, w, h) => { g.fillStyle = '#7c4f2e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = r() * w; g.strokeStyle = r() < 0.5 ? 'rgba(40,20,8,' + (0.08 + r() * 0.2) + ')' : 'rgba(210,150,95,' + (0.05 + r() * 0.12) + ')'; g.lineWidth = 1 + r() * 2.4; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 32) g.lineTo(x + Math.sin(y * 0.012 + i) * 6, y); g.stroke(); } g.fillStyle = 'rgba(20,10,4,.55)'; g.fillRect(0, 0, 2, h); g.fillRect(0, 0, w, 2); }));
    M.add('carpet', cv(512, 512, (g, w, h) => {   // the locker room's hexagons
      const cs = ['#3f434d', '#525763', '#6a6f7b', '#7d828d', '#8f8a80', mix(P1, '#4a4e58', 0.55)]; g.fillStyle = cs[0]; g.fillRect(0, 0, w, h); const a = 32, hh = a * Math.sqrt(3), rows = Math.round(h / (hh)), sy = h / rows;
      for (let q = -1; q < 12; q++) for (let j = -1; j <= rows; j++) { const cx = q * 48 * (512 / 480) + 24, cy = (j + (q & 1 ? 0.5 : 0)) * sy, k = hash(((q % 10) + 10) % 10 + ':' + ((j % rows) + rows) % rows) % 23; g.fillStyle = cs[k % 6]; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(cx + Math.cos(i * TAU / 6) * 35, cy + Math.sin(i * TAU / 6) * sy * 0.58); g.fill(); } speck(g, w, h, r, 9000, 0.03, 0.09);
    }));
    M.add('drape', cv(256, 64, (g, w, h) => { for (let x = 0; x < w; x++) { const v = 0.5 + 0.5 * Math.sin(x / w * TAU * 8) * 0.8 + 0.12 * Math.sin(x / w * TAU * 19); g.fillStyle = hex([v * 0.9, v * 0.9, v * 0.95]); g.fillRect(x, 0, 1, h); } }));
    M.add('seat', cv(64, 64, (g, w, h) => { g.fillStyle = '#15161c'; g.fillRect(0, 0, w, h); const c = mix(P1, '#101218', 0.12); g.fillStyle = '#0a0b0f'; g.fillRect(5, 8, 54, 56); g.fillStyle = c; g.fillRect(8, 10, 48, 50); g.fillStyle = mix(c, '#ffffff', 0.22); g.fillRect(8, 10, 48, 5); g.fillStyle = mix(c, '#000000', 0.35); g.fillRect(8, 46, 48, 14); g.fillStyle = mix(c, '#000000', 0.18); g.fillRect(30, 15, 4, 30); }));
    M.add('suite', cv(256, 128, (g, w, h) => { g.fillStyle = '#0d0f16'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2; i++) { const q = g.createLinearGradient(0, 14, 0, 100); q.addColorStop(0, '#ffe2ac'); q.addColorStop(0.5, '#a8743c'); q.addColorStop(1, '#2a1c14'); g.fillStyle = q; g.fillRect(8 + i * 128, 14, 112, 86); g.fillStyle = '#14100e'; for (let k = 0; k < 5; k++) { const x = 16 + i * 128 + r() * 90, b = 24 + r() * 18; g.fillRect(x, 100 - b, 9, b); g.fillRect(x + 1, 100 - b - 8, 7, 8); } g.fillStyle = '#0d0f16'; g.fillRect(8 + i * 128 + 55, 14, 3, 86); } }), { lit: false });
    const cW = 768, cH = 1320, cm = v => v * cW / 17.6;   // the hardwood, 17.6 x 30.25 m with its painted border
    M.add('court', cv(cW, cH, (g, w, h) => {
      g.fillStyle = '#d9a566'; g.fillRect(0, 0, w, h); const pw = w / 44; for (let i = 0; i < 44; i++) { let y = -r() * 200; while (y < h) { const l = 90 + r() * 180, q = (r() - 0.5) * 0.16; g.fillStyle = q > 0 ? 'rgba(255,236,200,' + q + ')' : 'rgba(90,45,10,' + (-q) + ')'; g.fillRect(i * pw, y, pw, l); g.fillStyle = 'rgba(80,42,14,.3)'; g.fillRect(i * pw, y, pw, 1); y += l; } g.fillStyle = 'rgba(80,42,14,.16)'; g.fillRect(i * pw, 0, 1, h); }
      const X = (w - cm(15.24)) / 2, Y = (h - cm(28.65)) / 2, L = '#ffffff'; g.fillStyle = P1; g.fillRect(0, 0, w, Y); g.fillRect(0, h - Y, w, Y); g.fillRect(0, 0, X, h); g.fillRect(w - X, 0, X, h);
      const px2 = im => { const s = cm(5.6); g.globalAlpha = 0.95; pxImg(g, im, w / 2 - s / 2, h / 2 - s / 2, s, s); g.globalAlpha = 1; }; px2(logo);
      [0, 1].forEach(e => { g.save(); if (e) { g.translate(w, h); g.rotate(Math.PI); } const B = Y, kw = cm(4.88), kh = cm(5.79); g.fillStyle = P1; g.globalAlpha = 0.92; g.fillRect(w / 2 - kw / 2, B, kw, kh); g.globalAlpha = 1; g.strokeStyle = L; g.lineWidth = cm(0.06); g.strokeRect(w / 2 - kw / 2, B, kw, kh); g.beginPath(); g.arc(w / 2, B + kh, cm(1.83), 0, Math.PI); g.stroke(); g.beginPath(); g.arc(w / 2, B + cm(1.6), cm(1.22), 0, Math.PI); g.stroke(); const rr = cm(7.24), cx = cm(6.7), yb = B + cm(1.6) + Math.sqrt(rr * rr - cx * cx); g.beginPath(); g.moveTo(w / 2 - cx, B); g.lineTo(w / 2 - cx, yb); g.arc(w / 2, B + cm(1.6), rr, Math.PI - Math.acos(cx / rr), Math.acos(cx / rr), true); g.lineTo(w / 2 + cx, B); g.stroke(); words(g, e ? nick : city, w / 2, B / 2, B * 0.62, ink(P1), { max: w * 0.7, wt: 900 }); g.restore(); });
      g.strokeStyle = L; g.lineWidth = cm(0.06); g.strokeRect(X, Y, w - 2 * X, h - 2 * Y); g.beginPath(); g.moveTo(X, h / 2); g.lineTo(w - X, h / 2); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, cm(1.83), 0, 7); g.stroke();
      [1, -1].forEach(s => { g.save(); g.translate(s < 0 ? X / 2 : w - X / 2, h * 0.5); g.rotate(s * Math.PI / 2); words(g, city + ' ' + nick, 0, 0, X * 0.62, ink(P1), { max: h * 0.4, wt: 900 }); g.restore(); });
    }), { op: 0.86, order: 1 });
    M.add('pix', cv(16, 16, (g) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = 0.93 + r() * 0.07 - (r() < 0.12 ? 0.05 : 0); g.fillStyle = hex([v, v, v]); g.fillRect(x, y, 1, 1); } }), { px: 1 });
    M.add('net', cv(64, 64, (g, w, h) => { g.strokeStyle = '#ffffff'; g.lineWidth = 3; for (let i = -4; i < 9; i++) { g.beginPath(); g.moveTo(i * 13, 0); g.lineTo(i * 13 + 32, h); g.moveTo(i * 13, 0); g.lineTo(i * 13 - 32, h); g.stroke(); } }), { cut: 1, two: 1 });
    M.add('soft', cv(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.4, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), { lit: false, add: 1, order: 5 });
    M.add('shade', cv(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.75)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), { lit: false, blend: 1, order: 2, off: 1 });
    M.add('cove', cv(64, 8, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, '#8d8576'); q.addColorStop(0.28, '#fff4dc'); q.addColorStop(0.5, '#ffffff'); q.addColorStop(0.72, '#fff4dc'); q.addColorStop(1, '#8d8576'); g.fillStyle = q; g.fillRect(0, 0, w, h); }), { lit: false });
    M.add('dusk', cv(256, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#2b2f66'); q.addColorStop(0.45, '#8a5a8e'); q.addColorStop(0.72, '#f0955f'); q.addColorStop(0.85, '#ffc98a'); q.addColorStop(1, '#3a3344'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = r() * w, b = 40 + r() * 90, ww = 10 + r() * 22; g.fillStyle = mix('#2a2444', '#4a3a5c', r()); g.fillRect(x, h * 0.88 - b, ww, b + 40); for (let k = 0; k < 14; k++) if (r() < 0.6) { g.fillStyle = '#ffd98a'; g.fillRect(x + 2 + r() * (ww - 5), h * 0.88 - b + 4 + r() * (b - 8), 2, 3); } } }), { lit: false });

    // ---- the sign sheet
    const sh = Sheet(2048), U = {};
    const bar = (g, w, h, t, c, f, o) => { g.fillStyle = c; g.fillRect(0, 0, w, h); if (!o || o.edge !== 0) { g.strokeStyle = f; g.lineWidth = h * 0.05; g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14); } words(g, t, w / 2, h * 0.53, h * (o && o.s || 0.56), f, { max: w * 0.86 }); };
    U.enter = sh.put(620, 110, (g, w, h) => bar(g, w, h, 'PLAYERS ENTRANCE', P1, ink(P1)));
    U.lock = sh.put(420, 100, (g, w, h) => bar(g, w, h, (o.home ? nick + ' LOCKER ROOM' : 'VISITORS LOCKER ROOM'), o.home ? P1 : '#20242e', o.home ? ink(P1) : '#ffffff', { s: 0.46 }));
    [['press', 'INTERVIEW ROOM'], ['lounge', 'PLAYERS LOUNGE'], ['train', 'TRAINING ROOM'], ['visit', o.home ? 'VISITORS' : nick + ' ONLY'], ['equip', 'EQUIPMENT'], ['ops', 'ARENA OPERATIONS'], ['court', 'COURT  ▲'], ['media', 'MEDIA ONLY'], ['coach', 'COACHES'], ['lab', 'GAME PRESENTATION'], ['gym', 'WEIGHT ROOM'], ['cater', 'CATERING'], ['bay', 'RECEIVING'], ['refs', 'OFFICIALS'], ['laundry', 'LAUNDRY'], ['sec', 'SECURITY']].forEach(e => { U[e[0]] = sh.put(360, 84, (g, w, h) => bar(g, w, h, e[1], e[0] === 'court' ? P1 : '#1c1f28', e[0] === 'court' ? ink(P1) : '#f4f1ea', { s: 0.5, edge: 0 })); });
    U.logo = sh.put(300, 300, (g, w) => pxImg(g, logo, 0, 0, w, w));
    U.crest = sh.put(300, 300, (g, w) => { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 2, 0, 7); g.fill(); g.fillStyle = mix(P1, '#ffffff', 0.86); g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 14, 0, 7); g.fill(); pxImg(g, logo, w * 0.14, w * 0.14, w * 0.72, w * 0.72); });
    U.nick = sh.put(620, 95, (g, w, h) => { words(g, nick, w / 2, h * 0.55, h * 1.0, acc, { max: w * 0.97, wt: 900 }); });
    U.foot = sh.put(500, 90, (g, w, h) => { words(g, '▲  TO COURT  ▲', w / 2, h * 0.55, h * 0.7, '#ffffff', { max: w * 0.94 }); });
    U.up = sh.put(90, 110, (g, w, h) => { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(w / 2, 6); g.lineTo(w - 6, 56); g.lineTo(w / 2 + 18, 56); g.lineTo(w / 2 + 18, h - 6); g.lineTo(w / 2 - 18, h - 6); g.lineTo(w / 2 - 18, 56); g.lineTo(6, 56); g.fill(); });
    U.mat = sh.put(520, 380, (g, w, h) => { g.fillStyle = mix(P1, '#0c0e14', 0.5); g.fillRect(0, 0, w, h); g.strokeStyle = acc; g.lineWidth = 9; g.strokeRect(14, 14, w - 28, h - 28); pxImg(g, logo, w / 2 - 125, h / 2 - 150, 250, 250); words(g, nick, w / 2, h - 52, 58, '#ffffff', { max: w * 0.8, wt: 900 }); });
    U.back = sh.put(520, 330, (g, w, h) => { g.fillStyle = mix(P1, '#0a0b10', 0.25); g.fillRect(0, 0, w, h); for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { const X = x * 96 + (y % 2 ? 48 : 0) - 10, Y = y * 68 + 6; if ((x + y) % 2) pxImg(g, logo, X, Y, 52, 52); else { words(g, city, X + 28, Y + 20, 20, '#ffffff', { max: 74 }); words(g, nick, X + 28, Y + 38, 20, acc, { max: 74 }); } } });
    U.screen = sh.put(420, 236, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, mix(P1, '#0a0b14', 0.35)); q.addColorStop(1, mix(o.guest.primary, '#0a0b14', 0.35)); g.fillStyle = q; g.fillRect(0, 0, w, h); pxImg(g, logo, 22, 40, 140, 140); pxImg(g, S.logo(o.guest), w - 162, 40, 140, 140); words(g, 'VS', w / 2, 108, 56, '#ffffff'); words(g, 'TONIGHT', w / 2, 206, 34, '#ffd23f'); words(g, 'LIVE', 44, 22, 20, '#ff5a4e'); });
    U.board = sh.put(300, 200, (g, w, h) => { g.fillStyle = '#f6f7f9'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a8adb8'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); g.strokeStyle = '#26324a'; g.lineWidth = 3; g.strokeRect(30, 26, 110, 150); g.beginPath(); g.arc(85, 34, 44, 0, Math.PI); g.stroke(); g.strokeStyle = '#d8352a'; [[60, 120, 100, 80], [110, 140, 70, 60], [50, 60, 90, 130]].forEach(p => { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); words(g, 'x', p[0], p[1], 20, '#26324a'); }); words(g, 'KEYS TONIGHT', 220, 34, 22, '#d8352a'); ['1  RUN', '2  GUARD THE ARC', '3  OWN THE GLASS'].forEach((t, i) => words(g, t, 154, 74 + i * 34, 19, '#26324a', { al: 'left', max: 136 })); });
    U.exit = sh.put(120, 60, (g, w, h) => { g.fillStyle = '#0c1410'; g.fillRect(0, 0, w, h); words(g, 'EXIT', w / 2, h * 0.55, 46, '#4bff8a'); });
    U.sofa = sh.put(260, 60, (g, w, h) => { g.fillStyle = P1; g.fillRect(0, 0, w, h); words(g, nick, w / 2, h * 0.55, 44, ink(P1), { max: w * 0.9 }); });
    U.chair = sh.put(120, 120, (g, w, h) => { g.fillStyle = '#14151b'; g.fillRect(0, 0, w, h); g.fillStyle = '#23252e'; g.fillRect(8, 8, w - 16, h - 16); pxImg(g, logo, 26, 22, 68, 68); });
    U.fire = sh.put(70, 100, (g, w, h) => { g.fillStyle = '#c8281e'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9ecf2'; g.fillRect(10, 10, 50, 80); g.fillStyle = '#c8281e'; g.fillRect(26, 26, 18, 54); g.fillStyle = '#17181d'; g.fillRect(30, 16, 10, 12); });
    const act = ['idle', 'shoot', 'dunk', 'celebrate', 'dribble', 'defend', 'layup', 'signal'];
    U.pic = act.map((a, i) => sh.put(150, 196, (g, w, h) => {   // framed photos of the club's players, today's roster (whoever they are)
      const pl = o.photos[i % Math.max(1, o.photos.length)], im = S.player(pl && pl.look || S.randomLook(i + 3), { primary: P1, secondary: P2, number: pl ? pl.number : i }, a, 2 + i), q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, i % 2 ? '#e8ddc4' : mix(P1, '#ffffff', 0.5)); q.addColorStop(1, i % 2 ? '#8a6a44' : dk);
      g.fillStyle = '#17120e'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f1ea'; g.fillRect(6, 6, w - 12, h - 12); g.fillStyle = q; g.fillRect(16, 16, w - 32, h - 50); if (im) { const k = 2.2; pxImg(g, im, w / 2 - im.width * k / 2, h - 32 - im.height * k * 0.99, im.width * k, im.height * k); } g.fillStyle = '#f4f1ea'; g.fillRect(6, h - 34, w - 12, 28); words(g, pl ? String(pl.name || '').split(' ').slice(-1)[0].toUpperCase() : nick, w / 2, h - 19, 18, '#17120e', { max: w - 30 });
    }));
    // lockers: a jersey and a name plate each
    U.jer = []; U.plate = [];
    o.lockers.forEach((p, i) => {
      U.jer[i] = sh.put(110, 146, (g, w, h) => { g.clearRect(0, 0, w, h); jersey(g, w, h, o.kit.primary, o.kit.secondary, p.number, 0, ''); });
      U.plate[i] = sh.put(170, 44, (g, w, h) => { g.fillStyle = p.me ? '#ffd23f' : '#14151b'; g.fillRect(0, 0, w, h); words(g, String(p.number), 22, h * 0.54, 32, p.me ? '#14151b' : acc); words(g, String(p.name || '').split(' ').slice(-1)[0].toUpperCase(), 104, h * 0.54, 28, p.me ? '#14151b' : '#ffffff', { max: 118 }); });
    });
    M.add('sign', sh.c, { cut: 1, off: 1 }); M.add('signl', sh.c, { lit: false, cut: 1, off: 1 }); M.add('decal', sh.c, { blend: 1, op: 0.85, order: 2, off: 2 });
    const sign = (z, u, x, y, zz, h, f, lit) => z.panel(lit ? 'signl' : 'sign', x, y, zz, h * u.asp, h, f, { uv: u, seg: 0.8 });
    const lay = (z, u, x, zz, h, y, op) => z.panel('decal', x, y || 0.012, zz, h * u.asp, h, 'u', { uv: u, seg: 1.2, c: op });

    // ================================================================ behind the scenes (backstage.js): the lot, the halls, the rooms, the tunnel
    const plan = o.plan || HR.Backstage.plan(H); HR.Backstage.build({ T, o, S, M, U, H, P1, P2, acc, pale, deep, dk, city, nick, logo, cv, mk, words, pxImg, speck, blotch, mix, lum, ink, rgb, hex, sign, lay, zone, block }, W, plan);
    const rack = (Zz, x, z, ry, nb) => { [0.32, 0.72, 1.12].forEach((y, k) => { Zz.box('flat', x, y, z, ry ? 0.34 : 1.24, 0.03, ry ? 1.24 : 0.34, { c: '#d8dbe4' }); if (nb !== 0) for (let i = 0; i < 5; i++) Zz.cyl('flat', x + (ry ? 0 : (i - 2) * 0.245), y + 0.03, z + (ry ? (i - 2) * 0.245 : 0), 0.05, 0.119, 0.07, { c: '#c96a26', n: 8 }), Zz.cyl('flat', x + (ry ? 0 : (i - 2) * 0.245), y + 0.1, z + (ry ? (i - 2) * 0.245 : 0), 0.119, 0.08, 0.13, { c: '#e88a3a', n: 8, cap: 1 }); }); [-1, 1].forEach(s => Zz.box('flat', x + (ry ? 0 : s * 0.62), 0, z + (ry ? s * 0.62 : 0), 0.05, 1.3, 0.05, { c: '#30333e' })); block(x - (ry ? 0.2 : 0.64), z - (ry ? 0.64 : 0.2), x + (ry ? 0.2 : 0.64), z + (ry ? 0.64 : 0.2)); };
    const cooler = (Zz, x, z) => { Zz.box('flat', x, 0, z, 0.5, 0.74, 0.5, { c: '#e9ecf2' }); Zz.cyl('flat', x, 0.74, z, 0.2, 0.2, 0.5, { c: '#f28a1e', n: 10, cap: 1 }); Zz.cyl('flat', x, 1.24, z, 0.21, 0.21, 0.07, { c: '#ffffff', n: 10, cap: 1 }); block(x - 0.26, z - 0.26, x + 0.26, z + 0.26); };

    buildBowl(o, W, { zone, block, M, U, sign, lay, rack, P1, P2, acc, deep, dk, pale, city, nick, logo, r, cv, cooler });

    // ---- bake, then the hall and the court shine: the same world upside down under a floor you can half see through
    // (the halls only where the club has the money for a polished floor)
    const mir = W.mirror = new T.Group(), BS = HR.Backstage; mir.scale.y = -1; W.group.add(mir); W.mir = {};
    Object.keys(W.zones).forEach(k => { const z = W.zones[k], g = z.bake(M, W.group), sp = plan.get(k); if (k === 'bowl' || k === 'tun' || sp && sp.kind === 'hall' && W.style.shine) { const m = new T.Group(); g.children.forEach(c => { if (c.material.transparent && c.name !== 'soft') return; const q = new T.Mesh(c.geometry, c.material); q.name = c.name; m.add(q); }); m.position.copy(g.position); m.rotation.y = g.rotation.y; mir.add(m); W.mir[k] = m; } });
    // which part of the building a point is in (between two of them: the nearer one)
    W.zoneAt = (x, z) => { if (z < BS.MOUTH) return 'bowl'; const s = BS.spaceAt(plan, x, z); if (s) return s.id; let b = 'h1', bd = 1e9; plan.spaces.forEach(q => { const d = Math.max(q.x0 - x, 0, x - q.x1) + Math.max(q.z0 - z, 0, z - q.z1); if (d < bd) { bd = d; b = q.id; } }); return b; };
    W.kind = id => id === 'bowl' ? 'bowl' : plan.get(id).kind;
    W.lightAt = (x, z, y) => { const q = W.zones[W.zoneAt(x, z)], p = q.xf ? BS.into(q.xf, x, z) : [x, z]; return q.at(p[0], y || 1.2, p[1]); };
    W.nav = BS.nav(plan, W.blk); W.cam.push([2.5, VOM, 3.0, -46, 0, 3.7], [-3.0, VOM, -2.5, -46, 0, 3.7]);
    // how far you can see from a to b before a wall is in the way (0..1)
    W.sight = (ax, ay, az, bx, by, bz) => { let t = 1; const dx = bx - ax, dy = by - ay, dz = bz - az; for (let i = 0; i < W.cam.length; i++) { const b = W.cam[i]; let lo = 0, hi = t; const ax3 = (p, d, a, c) => { if (Math.abs(d) < 1e-6) { if (p < a || p > c) lo = 2; return; } const u = (a - p) / d, v = (c - p) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); }; ax3(ax, dx, b[0], b[2]); if (lo > hi) continue; ax3(az, dz, b[1], b[3]); if (lo > hi) continue; ax3(ay, dy, b[4], b[5]); if (lo <= hi && lo < t) t = lo; } return t; };
    // only what can be seen through the doorways from where the camera is gets drawn
    const links = {}; plan.doors.concat([{ a: 'bowl', b: 'tun', x: 0, z: BS.MOUTH, w: 5, h: 3, ax: 'x' }]).forEach(d => { (links[d.a] = links[d.a] || []).push([d, d.b]); (links[d.b] = links[d.b] || []).push([d, d.a]); });
    W.seen = {}; W.show = list => { Object.keys(W.zones).forEach(k => { const on = !list || list.indexOf(k) >= 0; W.seen[k] = on; W.zones[k].g.visible = on; if (W.mir[k]) W.mir[k].visible = on; }); W.fix = !!list; if (W.glare) W.glare.g.visible = !list; };
    W.look = (x, z, yaw, half, mx, mz) => {
      if (W.fix) return; const on = {}, go = (id, lo, hi, deep, from) => { on[id] = 1; if (deep > 6) return; (links[id] || []).forEach(e => { const d = e[0]; if (d === from) return; const vx = d.ax === 'x' ? d.w / 2 : 0, vz = d.ax === 'x' ? 0 : d.w / 2; if (Math.hypot(d.x - x, d.z - z) < d.w / 2 + 0.8) return go(e[1], lo, hi, deep + 1, d); const a = angd(Math.atan2(d.x - vx - x, d.z - vz - z), yaw), b = angd(Math.atan2(d.x + vx - x, d.z + vz - z), yaw); if (Math.abs(a - b) > Math.PI) return; const l = Math.max(lo, Math.min(a, b)), h2 = Math.min(hi, Math.max(a, b)); if (h2 > l) go(e[1], l, h2, deep + 1, d); }); }, A = W.zoneAt(x, z), B = W.zoneAt(mx, mz);
      go(A, -half, half, 0); if (B !== A) go(B, -half, half, 0); if (W.glare.k > 0.995 && B !== 'bowl') delete on.bowl; Object.keys(W.zones).forEach(k => { const v = !!on[k]; W.seen[k] = v; if (W.zones[k].g.visible !== v) { W.zones[k].g.visible = v; if (W.mir[k]) W.mir[k].visible = v; } }); W.glare.g.visible = W.glare.k > 0.005 && (!!on.tun || !!on.bowl);
    };
    return W;
  }

  // the bowl: the court, the stands all the way round, the scoreboard, the lights. o.ring() walks a rounded rectangle
  function buildBowl(o, W, k) {
    const { zone, block, M, U, sign, rack, P1, acc, deep, city, nick, r } = k;
    const HX = 10.7, HZ = VOM - CZ;   // the front row
    const B = zone('bowl', { h: 99, light: (x, y, z, nx, ny, nz) => {   // the rig over the floor: hot on the court, falling off up the stands
      const dx = Math.max(0, Math.abs(x) - 7), dz = Math.max(0, Math.abs(z - CZ) - 13), d = Math.hypot(dx, dz), f = ny === undefined ? 0.9 : clamp(0.62 + ny * 0.42 + (nx === undefined ? 0 : (-(x > 0 ? 1 : -1) * nx * 0.1 + (z > CZ ? -1 : 1) * nz * 0.1)), 0.2, 1.1);
      const v = (0.34 + 0.86 / (1 + d * d * 0.006)) * f * (1 - 0.35 * smooth((y - 8) / 12)); return [v * 1.0, v * 1.0, v * 1.02];
    } });
    B.quad('flat', [-HX - 2, -0.01, VOM + 11], [HX + 2, -0.01, VOM + 11], [HX + 2, -0.01, CZ - HZ - 1], [-HX - 2, -0.01, CZ - HZ - 1], { c: '#30333e', seg: 1.5 });
    B.quad('court', [-8.8, 0, CZ + 15.125], [8.8, 0, CZ + 15.125], [8.8, 0, CZ - 15.125], [-8.8, 0, CZ - 15.125], { seg: 1.6 });
    const loop = (d, step) => {   // points round the bowl (a rounded rectangle, d back from the front row), each with the way in to the court
      const hx = HX + d, hz = HZ + d, rr = 3.2 + d, out = [], push = (x, z, nx, nz) => out.push([x, CZ + z, nx, nz]);
      const run = (x0, z0, x1, z1, nx, nz) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let i = 0; i < n; i++) push(lerp(x0, x1, i / n), lerp(z0, z1, i / n), nx, nz); }, arc = (cx, cz, a) => { const n = Math.max(3, Math.round(rr * Math.PI / 2 / step)); for (let i = 0; i < n; i++) { const q = a + i / n * Math.PI / 2; push(cx + Math.cos(q) * rr, cz + Math.sin(q) * rr, -Math.cos(q), -Math.sin(q)); } };
      const ix = hx - rr, iz = hz - rr;
      run(hx, -iz, hx, iz, -1, 0); arc(ix, iz, 0); run(ix, hz, -ix, hz, 0, -1); arc(-ix, iz, Math.PI / 2); run(-hx, iz, -hx, -iz, 1, 0); arc(-ix, -iz, Math.PI); run(-ix, -hz, ix, -hz, 0, 1); arc(ix, -iz, Math.PI * 1.5);
      return out;
    };
    const gap = 2.5, inGap = (x, z, y) => z > CZ && Math.abs(x) < gap && y < 3.75;   // the way in from the tunnel is cut through the rows behind the near basket
    const seats = W.seats = [], lowN = 14, upN = 11, U0 = lowN * ROW.d + 1.2, stand = (d0, y0, rows, rise, depth) => {
      for (let i = 0; i < rows; i++) {
        const d = d0 + i * depth, y = y0 + i * rise, a = loop(d, 2.2), n = a.length;
        for (let j = 0; j < n; j++) {
          const p = a[j], q = a[(j + 1) % n], w = (x, z, nx, nz, dd) => [x - nx * dd, z - nz * dd], P = w(p[0], p[1], p[2], p[3], depth), Q2 = w(q[0], q[1], q[2], q[3], depth), S1 = w(p[0], p[1], p[2], p[3], depth * 0.62), S2 = w(q[0], q[1], q[2], q[3], depth * 0.62), len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; let x0 = p[0], x1 = q[0];
          if (z0Gap(p, q, y)) { if (Math.abs(mx) < gap) { x0 = null; } else { if (x0 * mx < 0 || Math.abs(x0) < gap) x0 = Math.sign(mx) * gap; if (x1 * mx < 0 || Math.abs(x1) < gap) x1 = Math.sign(mx) * gap; } }
          if (x0 === null) continue;
          const pa = [x0, p[1]], qa = [x1, q[1]], Pb = [P[0] + (x0 - p[0]), P[1]], Qb = [Q2[0] + (x1 - q[0]), Q2[1]], s1 = [S1[0] + (x0 - p[0]), S1[1]], s2 = [S2[0] + (x1 - q[0]), S2[1]];
          // seen from the court: q is on the left of p going round this way
          B.quad('flat', [pa[0], y - rise, pa[1]], [qa[0], y - rise, qa[1]], [qa[0], y, qa[1]], [pa[0], y, pa[1]], { c: i === 0 ? (d0 ? '#20232c' : P1) : '#5a5e6a', seg: 0 });
          B.quad('flat', [pa[0], y, pa[1]], [qa[0], y, qa[1]], [Qb[0], y, Qb[1]], [Pb[0], y, Pb[1]], { c: '#3f424e', seg: 0 });
          B.quad('seat', [s1[0], y, s1[1]], [s2[0], y, s2[1]], [s2[0], y + 0.8, s2[1]], [s1[0], y + 0.8, s1[1]], { uv: [0, 0, Math.max(1, Math.round(len / 0.55)), 1], seg: 0 });
        }
        loop(d + depth * 0.55, 0.62).forEach((p, j) => { if (inGap(p[0], p[1], y) || Math.abs(p[0]) < gap + 0.25 && inGap(gap - 0.1, p[1], y)) return; if (j % 22 === 0 || j % 22 === 1) return; seats.push([p[0] + (r() - 0.5) * 0.1, y + 0.0, p[1] + (r() - 0.5) * 0.06, p[2], p[3], i, d0 ? 1 : 0]); });
      }
    };
    const z0Gap = (p, q, y) => p[1] > CZ + 8 && Math.min(Math.abs(p[0]), Math.abs(q[0])) < gap + 0.01 && y < 3.75 && Math.abs(p[1] - q[1]) < 0.2;
    stand(0, 1.0, lowN, ROW.h, ROW.d); const topY = 1.0 + (lowN - 1) * ROW.h;
    // over the lower bowl: a wall with the lit suites, two bands of LED, then the upper deck
    const band = (d, y0, y1, m, o2) => { const a = loop(d, 3.1); a.forEach((p, i) => { const q = a[(i + 1) % a.length]; B.quad(m, [p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], Object.assign({ seg: 0 }, o2)); }); };
    band(U0 - 0.9, topY, topY + 0.7, 'flat', { c: '#14161d' }); band(U0 - 0.9, topY + 0.7, topY + 2.6, 'suite', { uv: [0, 0, 1, 1] }); band(U0 - 1.3, topY + 2.6, topY + 3.5, 'flat', { c: deep });
    { const a = loop(U0 - 0.9, 3.1), b = loop(U0 - 1.3, 3.1); a.forEach((p, i) => { const j = (i + 1) % a.length, q = a[j], s = b[Math.min(i, b.length - 1)], t = b[Math.min(j, b.length - 1)]; B.quad('flat', [s[0], topY + 2.6, s[1]], [p[0], topY + 2.6, p[1]], [q[0], topY + 2.6, q[1]], [t[0], topY + 2.6, t[1]], { c: '#0e1016', seg: 0 }); }); }
    stand(U0 - 1.3, topY + 3.5 + 0.35, upN, 0.62, 0.86);
    const wallD = U0 - 1.3 + upN * 0.86, wy = topY + 3.5 + upN * 0.62; band(wallD, wy - 0.4, wy + 6, 'flat', { c: '#1a1c25', c2: '#0b0c11' }); B.quad('flat', [-60, wy + 6, CZ - 60], [60, wy + 6, CZ - 60], [60, wy + 6, CZ + 60], [-60, wy + 6, CZ + 60], { c: '#0c0d12', seg: 0 });
    // the LED ribbon (its own canvas: it scrolls)
    const rc = W.ribbon = { c: k.cv(2048, 64, () => {}) }; M.add('ribbon', rc.c, { lit: false }); rc.t = M.get('ribbon').tex; rc.g = rc.c.getContext('2d');
    W.ribbonDraw = (t, bg, fg) => { const g = rc.g, w = 2048, h = 64; g.fillStyle = bg || P1; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,.18)'); q.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { words(g, t[i % t.length], 256 + i * 512, h * 0.55, 46, fg || ink(P1), { max: 440, wt: 900 }); g.fillStyle = acc; g.fillRect(i * 512 - 4, 14, 8, 36); } rc.t.needsUpdate = true; };
    let ru = 0; [[-0.03, 0.32, 0.92, 0], [U0 - 1.33, topY + 2.75, topY + 3.4, 1]].forEach(e => { const a = loop(e[0], 2.4); ru = 0; a.forEach((p, i) => { const q = a[(i + 1) % a.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) / 20; if (!e[3] && z0Gap(p, q, 0) || !e[3] && p[1] > CZ + 8 && Math.abs((p[0] + q[0]) / 2) < gap + 0.6) { ru += l; return; } B.quad('ribbon', [p[0], e[1], p[1]], [q[0], e[1], q[1]], [q[0], e[2], q[1]], [p[0], e[2], p[1]], { uv: [ru, 0, ru + l, 1], seg: 0 }); ru += l; }); });
    W.ribbonDraw([city, nick, 'TONIGHT', nick]);

    // ---- the way through the rows: from the drapes at the end of the tunnel to the floor, the stands on both sides
    const V0 = -46, V1 = VOM, yAt = z => 1.0 + Math.max(0, Math.floor((z - V1) / ROW.d)) * ROW.h;
    B.quad('floor', [-gap, 0.002, V0], [gap, 0.002, V0], [gap, 0.002, CZ + 15.1], [-gap, 0.002, CZ + 15.1], { m: [3, 3], c: '#c8ccd6', seg: 1 });
    [-1, 1].forEach(s => { for (let i = 0; i < 12; i++) { const z1 = V1 + i * ROW.d, z0 = Math.min(V0, z1 + ROW.d), y = Math.min(3.7, 1.0 + i * ROW.h); if (z1 >= V0) break; const a = s < 0 ? [[-gap, 0, z0], [-gap, 0, z1], [-gap, y, z1], [-gap, y, z0]] : [[gap, 0, z1], [gap, 0, z0], [gap, y, z0], [gap, y, z1]]; B.quad('flat', a[0], a[1], a[2], a[3], { c: deep, c2: P1, seg: 0.7 }); if (i < 7) { const zz = (z0 + z1) / 2; B.box('flat', s * gap, y, zz, 0.06, 0.34, ROW.d, { c: '#e2e5ec' }); B.box('flat', s * gap, y + 0.34, zz, 0.09, 0.07, ROW.d + 0.03, { c: P1 }); } }
      block(s * gap, V0, s * (gap + 0.5), V1); block(s * gap, V1, s * 14, V1 + 0.5);
      // tall drapes pulled back at the mouth, a shoulder of wall behind them
      for (let q = 0; q < 6; q++) { const x = s * (2.34 + (q % 2) * 0.12), z = -44.6 - q * 0.62; B.quad('drape', s < 0 ? [x, 0, z + 0.31] : [x, 0, z - 0.31], s < 0 ? [x, 0, z - 0.31] : [x, 0, z + 0.31], s < 0 ? [x, 3.5, z - 0.31] : [x, 3.5, z + 0.31], s < 0 ? [x, 3.5, z + 0.31] : [x, 3.5, z - 0.31], { c: mix('#3a3d48', P1, 0.18), uv: [q * 0.5, 0, q * 0.5 + 0.5, 1], seg: 0.8 }); } block(s * 2.36, -44.2, s * gap, -48.4); });
    B.quad('flat', [-gap, 3.7, -51.6], [gap, 3.7, -51.6], [gap, 3.7, V0], [-gap, 3.7, V0], { c: '#15171e', seg: 0.8 }); B.quad('flat', [-gap, 3.15, -46.02], [gap, 3.15, -46.02], [gap, 3.72, -46.02], [-gap, 3.72, -46.02], { c: '#15171e' }); B.quad('flat', [gap, 3.4, -51.62], [-gap, 3.4, -51.62], [-gap, 4.02, -51.62], [gap, 4.02, -51.62], { c: P1 }); sign(B, U.nick, 0, 3.71, -51.65, 0.44, 'n', 1); B.panel('glow', 0, 3.42, -51.6, 5.6, 0.05, 'n', { c: '#ffffff', seg: 0 });
    // the mat, the ropes on their silver posts
    B.panel('decal', 0, 0.02, -49.1, 2.7, 1.97, 'u', { uv: U.mat, seg: 1 }); W.ropes = [];
    [-1, 1].forEach(s => { const x = s * 1.72; let pz = null; for (let z = -46.8; z > -56.4; z -= 1.55) { B.cyl('flat', x, 0, z, 0.17, 0.15, 0.05, { c: '#c4c8d4', n: 12, cap: 1 }); B.cyl('flat', x, 0.05, z, 0.026, 0.026, 0.92, { c: '#e6e9f0', n: 7 }); B.cyl('flat', x, 0.95, z, 0.055, 0.03, 0.07, { c: '#ffffff', n: 8, cap: 1 }); B.panel('shade', x, 0.016, z, 0.5, 0.5, 'u', { seg: 0 });
      if (pz !== null) { const n = 7; for (let i = 0; i < n; i++) { const f = t => 0.88 - 0.24 * Math.sin(Math.PI * t), a = i / n, b = (i + 1) / n, za = lerp(pz, z, a), zb = lerp(pz, z, b), q = 0.034; [[0, q], [q, 0], [0, -q], [-q, 0]].forEach((c, e, all) => { const d = all[(e + 1) % 4]; B.quad('flat', [x + c[0], f(a) + c[1], za], [x + d[0], f(a) + d[1], za], [x + d[0], f(b) + d[1], zb], [x + c[0], f(b) + c[1], zb], { c: e < 2 ? '#e0313c' : '#a81824', seg: 0 }); }); } } pz = z; } block(x - 0.12, -46.6, x + 0.12, -56.2, 1); });

    // ---- on the floor: the baskets, the benches, the scorer's table, the ball racks, the cameras
    [1, -1].forEach(e => {
      const zb = CZ + e * (14.325 - 1.22), zr = CZ + e * (14.325 - 1.575), f = e > 0 ? 'n' : 's';
      B.box('flat', 0, 0.12, CZ + e * 16.6, 1.0, 0.9, 1.7, { c: P1, top: '#20232c' }); sign(B, U.crest, 0, 0.55, CZ + e * 15.74, 0.6, f); { const y0 = 0.9, y1 = 3.3, z0 = CZ + e * 16.3, z1 = zb + e * 0.1; for (const x of [-0.16, 0.16]) B.quad('flat', [x, y0, z0], [x, y0 + 0.3, z0], [x, y1 + 0.1, z1], [x, y1 - 0.12, z1], { c: '#d4d7de' }), B.quad('flat', [x, y1 - 0.12, z1], [x, y1 + 0.1, z1], [x, y0 + 0.3, z0], [x, y0, z0], { c: '#d4d7de' }); B.quad('flat', [-0.16, y0, z0], [0.16, y0, z0], [0.16, y1 - 0.12, z1], [-0.16, y1 - 0.12, z1], { c: '#8a8e9a' }); B.quad('flat', [0.16, y0, z0], [-0.16, y0, z0], [-0.16, y1 - 0.12, z1], [0.16, y1 - 0.12, z1], { c: '#8a8e9a' }); }
      const by = 3.43, bw = 1.83, bh = 1.07, G2 = 'glass'; if (e > 0) M.add('glass', null, { op: 0.24, two: 1, order: 3 }); B.panel(G2, 0, by, zb, bw, bh, 's', { c: '#dff0ff', seg: 0 }); [['s', 0.02], ['n', -0.02]].forEach(q => { const z = zb + q[1]; [[0, by - bh / 2, bw, 0.07], [0, by + bh / 2, bw, 0.05], [-bw / 2, by, 0.05, bh], [bw / 2, by, 0.05, bh], [0, by - 0.36, 0.61, 0.045], [0, by + 0.09, 0.61, 0.045], [-0.3, by - 0.135, 0.045, 0.45], [0.3, by - 0.135, 0.045, 0.45]].forEach(c => B.panel('flat', c[0], c[1], z, c[2], c[3], q[0], { c: '#ffffff', seg: 0 })); });
      B.panel('glow', 0, by + 0.6, zb, 1.2, 0.09, f, { c: '#ff4a3a', seg: 0 }); const n = 14; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, R1 = 0.24, R2 = 0.2, p = (t, R, y) => [Math.cos(t) * R, y, zr + Math.sin(t) * R]; B.quad('flat', p(b, R1, 3.03), p(a, R1, 3.03), p(a, R1, 3.07), p(b, R1, 3.07), { c: '#f2662a', seg: 0 }); B.quad('flat', p(a, R2, 3.03), p(b, R2, 3.03), p(b, R2, 3.07), p(a, R2, 3.07), { c: '#c84a18', seg: 0 }); B.quad('flat', p(a, R1, 3.07), p(b, R1, 3.07), p(b, R2, 3.07), p(a, R2, 3.07), { c: '#ff8a4a', seg: 0 }); B.quad('net', p(a, 0.13, 2.62), p(b, 0.13, 2.62), p(b, 0.22, 3.03), p(a, 0.22, 3.03), { uv: [i * 2 / n, 0, (i + 1) * 2 / n, 1], c: '#ffffff', seg: 0 }); }
      B.box('flat', 0, 2.98, zr + e * 0.29, 0.14, 0.1, 0.12, { c: '#f2662a' });
    });
    W.rim = [{ x: 0, z: CZ + 14.325 - 1.575, e: 1 }, { x: 0, z: CZ - 14.325 + 1.575, e: -1 }];
    W.bench = [];
    [[1, -1], [-1, -1]].forEach(q => { const z0 = CZ + q[0] * 3.4, x = -9.35; for (let i = 0; i < 13; i++) { const z = z0 + q[0] * i * 0.68; B.box('flat', x, 0, z, 0.5, 0.44, 0.6, { c: '#14151b', top: '#2a2c36' }); B.box('flat', x - 0.24, 0.44, z, 0.09, 0.56, 0.58, { c: '#14151b' }); sign(B, U.chair, x - 0.19, 0.74, z, 0.44, 'l'); if (q[0] > 0) W.bench.push([x, z]); } B.box('flat', x - 0.7, 0, z0 + q[0] * 4.1, 0.1, 0.6, 9, { c: P1 }); block(x - 0.8, z0 - q[0] * 0.4, x + 0.3, z0 + q[0] * 8.7); });
    B.box('flat', -9.3, 0, CZ, 0.7, 0.86, 5.2, { c: '#14151b', top: '#2a2c36' }); B.panel('ribbon', -8.94, 0.44, CZ, 5.2, 0.72, 'l', { uv: [0, 0, 0.32, 1], seg: 0 }); [-1.6, -0.5, 0.7, 1.7].forEach(z => B.box('flat', -9.4, 0.86, CZ + z, 0.05, 0.3, 0.44, { c: '#0a0b0f' })); block(-9.7, CZ - 2.7, -8.9, CZ + 2.7);
    rack(B, 6.9, CZ + 15.9, 0); rack(B, -6.9, CZ + 15.9, 0); k.cooler(B, -9.4, CZ + 13);
    [[9.6, 6], [9.6, -6]].forEach(p => { const x = p[0], z = CZ + p[1]; B.box('flat', x, 0, z, 0.6, 0.9, 0.6, { c: '#20232c' }); B.box('flat', x, 0.9, z, 0.5, 0.4, 0.8, { c: '#30333e' }); B.box('flat', x - 0.36, 1.0, z, 0.3, 0.22, 0.22, { c: '#0c0c10' }); });
    // ---- overhead: the scoreboard cube, the trusses and their lamps, banners
    const bc = W.board = { c: k.cv(512, 288, () => {}) }; M.add('board', bc.c, { lit: false }); bc.t = M.get('board').tex; bc.g = bc.c.getContext('2d'); W.boardDraw = f => { bc.g.save(); f(bc.g, 512, 288); bc.g.restore(); bc.t.needsUpdate = true; };
    { const y = 9.2, w = 6.6, h = 3.7; B.box('flat', 0, y - 0.25, CZ, w + 0.3, h + 0.5, w + 0.3, { c: '#0c0d12', seg: 0 }); ['s', 'n'].forEach((f, i) => B.panel('board', 0, y + h / 2, CZ + (i ? -1 : 1) * (w / 2 + 0.16), w, h, f, { seg: 0 })); ['r', 'l'].forEach((f, i) => B.panel('board', (i ? 1 : -1) * (w / 2 + 0.16), y + h / 2, CZ, w, h, f, { seg: 0 })); [[y - 0.95, 0.6], [y + h + 0.3, 0.5]].forEach(q => { ['s', 'n'].forEach((f, i) => B.panel('ribbon', 0, q[0] + q[1] / 2, CZ + (i ? -1 : 1) * 3.0, 6, q[1], f, { uv: [0, 0, 0.36, 1], seg: 0 })); ['r', 'l'].forEach((f, i) => B.panel('ribbon', (i ? 1 : -1) * 3.0, q[0] + q[1] / 2, CZ, 6, q[1], f, { uv: [0, 0, 0.36, 1], seg: 0 })); }); B.box('flat', 0, y - 1, CZ, 5.9, 0.8, 5.9, { c: '#0c0d12', seg: 0 }); for (const x of [-2.4, 2.4]) for (const z of [-2.4, 2.4]) B.cyl('flat', x, y + h, CZ + z, 0.03, 0.03, 8, { c: '#5a5e6a', n: 4 }); }
    W.lamps = []; [-9, 9].forEach(x => { B.box('flat', x, 17.4, CZ, 0.5, 0.5, 40, { c: '#3a3d48', seg: 0 }); for (let i = -4; i <= 4; i++) { const z = CZ + i * 4.6; B.box('flat', x, 16.9, z, 1.4, 0.4, 0.8, { c: '#17181d', seg: 0 }); B.panel('lamp', x, 16.88, z, 1.2, 0.6, 'd', { c: '#ffffff', seg: 0 }); B.quad('halo', [x - 1.6, 15.4, z], [x + 1.6, 15.4, z], [x + 1.6, 18.4, z], [x - 1.6, 18.4, z], { c: '#8a90a8', seg: 0 }); } }); [-15, 15].forEach(z => B.box('flat', 0, 17.4, CZ + z, 26, 0.5, 0.5, { c: '#3a3d48', seg: 0 }));
    M.add('lamp', null, { lit: false }); M.add('halo', M.get('soft').tex.image, { lit: false, add: 1, two: 1, order: 6 });
    for (let i = 0; i < 6; i++) { const x = -7.5 + i * 3, z = CZ - 21; B.panel('flat', x, 14.4, z, 1.7, 2.9, 's', { c: i % 2 ? P1 : '#f4f1ea' }); sign(B, U.logo, x, 14.9, z + 0.02, 1.2, 's'); }
  }

  // ------------------------------------------------------------------ THE PEOPLE
  const suitFit = (c, tie, pocket) => ({ fit: { top: 'suit', c1: rgbN(c), c2: rgbN(c), acc: rgbN(c), botC: rgbN(c), pants: 1, sleeve: 'long', sleeveC: rgbN(c), shoes: 0x141018, sole: 0x1a1a1e, shoeAcc: 0x1a1a1e, sock: 0x17181d, stripe: 0x17181d, tie: rgbN(tie || '#14151b'), pocket: pocket || '#f4f1ff' } });
  function rgbN(h) { return typeof h === 'number' ? h : parseInt(String(h).replace('#', ''), 16) || 0; }
  const SIDLE = { cx: 27, ft: [[-1, 0], [2, 0]], lean: 0, ah: [[0.02, 0.96], [0.06, 0.95]] };
  const POSES = {   // poses of the rig for the people in the building
    phone: [{ hd: 2, f: 'flat', h: [[0.02, 0.95], [-0.16, 0.42, 'f']] }, { y: 1, hd: 2, f: 'flat', h: [[0.02, 0.95], [-0.16, 0.42, 'f']] }],
    sphone: [{ hd: 2, f: 'flat', h: [[-0.12, 0.52, 'f'], [-0.12, 0.5, 'f']] }, { hd: 2, f: 'smirk', h: [[-0.12, 0.52, 'f'], [-0.12, 0.5, 'f']] }],
    clip: [{ hd: 1, f: 'flat', h: [[-0.1, 0.5, 'f'], [-0.1, 0.48, 'f']] }, { f: 'flat', h: [[-0.1, 0.5, 'f'], [-0.1, 0.48, 'f']] }],
    talk: [{ f: 'open', h: [[0.1, 0.9], [0.3, 0.42]] }, { f: 'smile', h: [[0.1, 0.9], [0.5, 0.3]] }, { y: 1, f: 'open', h: [[0.35, 0.45], [0.42, 0.3]] }, { f: 'smile', h: [[0.1, 0.92], [0.1, 0.9]] }],
    stalk: [{ f: 'open', h: [[-0.15, 0.8, 'f'], [0.35, 0.35]] }, { f: 'smile', h: [[-0.15, 0.8, 'f'], [0.55, 0.2]] }, { f: 'laugh', h: [[-0.15, 0.8, 'f'], [-0.15, 0.8, 'f']] }, { y: 1, f: 'smile', h: [[0.3, 0.4], [-0.15, 0.8, 'f']] }],
    listen: [{ f: 'smile', h: [[-0.42, 0.42, 'f'], [-0.42, 0.46, 'f']] }, { y: 1, f: 'smile', h: [[-0.42, 0.42, 'f'], [-0.42, 0.46, 'f']] }],
    sit: [{ hd: 1, f: 'flat', h: [[-0.15, 0.8, 'f'], [-0.15, 0.8, 'f']] }, { y: 1, hd: 1, f: 'smile', h: [[-0.15, 0.8, 'f'], [-0.15, 0.8, 'f']] }],
    lace: [{ tl: 7, hd: 5, f: 'focus', h: [[-0.05, 0.98, 'f'], [-0.05, 0.98, 'f']] }, { tl: 7, hd: 5, f: 'focus', h: [[0.05, 0.92, 'f'], [-0.1, 0.98, 'f']] }],
    guard: [{ f: 'flat', h: [[-0.38, 0.62, 'f'], [-0.38, 0.62, 'f']] }, { y: 1, f: 'flat', h: [[-0.38, 0.62, 'f'], [-0.38, 0.62, 'f']] }],
    wave: [{ f: 'laugh', h: [[0.08, 0.95], [0.4, -0.78]] }, { y: -1, f: 'open', h: [[0.08, 0.95], [0.62, -0.62]] }],
    hype: [{ f: 'laugh', h: [[0.35, -0.85], [0.35, -0.85]] }, { y: -2, f: 'open', h: [[0.5, -0.72], [0.5, -0.72]] }],
    reach: [{ x: 2, f: 'open', h: [[0.1, 0.5], [0.95, 0.16]] }, { x: 3, y: -1, f: 'laugh', h: [[0.35, -0.8], [0.98, 0.02]] }, { x: 2, f: 'laugh', h: [[0.1, 0.5], [0.94, 0.3]] }],
    film: [{ f: 'flat', h: [[-0.2, -0.2, 'f'], [-0.2, -0.2, 'f']] }],
    five: [{ f: 'laugh', h: [[0.08, 0.95], [0.62, -0.62]] }, { y: 1, f: 'open', h: [[0.08, 0.95], [0.7, -0.56]] }],
    clap: [{ f: 'open', h: [[-0.3, 0.3, 'f'], [-0.3, 0.3, 'f']] }, { f: 'smile', h: [[-0.18, 0.36, 'f'], [-0.18, 0.36, 'f']] }],
    boo: [{ f: 'mad_open', h: [[0.1, 0.9], [-0.3, -0.3, 'f']] }, { f: 'mad', h: [[0.35, 0.3], [0.35, 0.3]] }],
    over: [{ hd: 1, f: 'flat', h: [[0.12, -0.92], [0.12, -0.92]] }, { hd: 2, f: 'flat', h: [[0.2, -0.7], [0.2, -0.7]] }],
    broom: [{ hd: 1, f: 'flat', h: [[-0.2, 0.4, 'f'], [0.05, 0.62, 'f']] }, { hd: 1, x: 1, f: 'flat', h: [[-0.1, 0.44, 'f'], [0.15, 0.62, 'f']] }],
    bounce: [{ f: 'focus' }, { y: -2, c: 0, f: 'focus' }, { f: 'focus' }, { y: 1, f: 'focus' }]
  };
  let STATIC = null;   // canvas -> texture, shared by everybody standing in the same clothes and pose
  function stillTex(c) { if (!STATIC) STATIC = new Map(); let t = STATIC.get(c); if (!t) { t = new (TH().CanvasTexture)(c); t.magFilter = TH().NearestFilter; t.minFilter = TH().NearestFilter; t.generateMipmaps = false; STATIC.set(c, t); } return t; }
  let BLOB = null, QUAD = null;
  function Man(W, o) {
    const T = TH(); Object.assign(this, { W, x: 0, y: 0, z: 0, h: Math.PI, vx: 0, vz: 0, ph: Math.random(), pose: null, t: Math.random() * 3, five: 0, item: '', view: 'f', vis: true, seat: 0, cap: null, glasses: 0, lit: null, mul: 1, cloth: null, ball: 0, sc: 1 }, o);
    this.look = SP().normLook(this.look); if (this.kit && this.kit.fit) { this.kit = { fit: this.kit.fit, cap: this.cap, glasses: this.glasses }; }
    if (!QUAD) { QUAD = new T.PlaneGeometry(1, 1); QUAD.translate(0, 0.5, 0); }
    if (!BLOB) { const c = mk(64, 64), g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(0,0,0,.8)'); q.addColorStop(0.6, 'rgba(0,0,0,.35)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); BLOB = new T.CanvasTexture(c); }
    this.mat = new T.MeshBasicMaterial({ alphaTest: 0.5, side: T.DoubleSide }); this.m = new T.Mesh(QUAD, this.mat); this.m.renderOrder = 4; W.people.add(this.m); this.mm = new T.Mesh(QUAD, this.mat); W.peopleM.add(this.mm);
    this.b = new T.Mesh(QUAD2(), new T.MeshBasicMaterial({ map: BLOB, transparent: true, opacity: 0.5, depthWrite: false })); this.b.renderOrder = 3; W.people.add(this.b); this.lc = [1, 1, 1]; this.lx = 1e9;
    W.men.push(this);
  }
  let Q2 = null; function QUAD2() { if (!Q2) { Q2 = new (TH().PlaneGeometry)(1, 1); Q2.rotateX(-Math.PI / 2); } return Q2; }
  Man.prototype = {
    get tall() { return (this.look.heightIn - 14) * PX; },
    setLook(look, kit) { this.look = SP().normLook(look); this.kit = kit; },
    // walk the way he is going: dt, the speed he wants and the way (radians, 0 = +z)
    go(dir, sp, dt) { this.h = this.h + angd(dir, this.h) * Math.min(1, dt * 9); const v = this.spd = lerp(this.spd || 0, sp, Math.min(1, dt * 7)); this.vx = Math.sin(this.h) * v; this.vz = Math.cos(this.h) * v; this.x += this.vx * dt; this.z += this.vz * dt; },
    halt(dt) { this.spd = lerp(this.spd || 0, 0, Math.min(1, dt * 10)); this.x += Math.sin(this.h) * this.spd * dt; this.z += Math.cos(this.h) * this.spd * dt; },
    img(cam, dt) {
      const S = SP(), cx = cam.position.x - this.x, cz = cam.position.z - this.z, cl = Math.hypot(cx, cz) || 1, dx = cx / cl, dz = cz / cl, fx = Math.sin(this.h), fz = Math.cos(this.h), dot = fx * dx + fz * dz, rt = fx * dz - fz * dx;   // rt: how much he is going to the right of the picture
      let v = this.view; if (Math.abs(dot) < (v === 's' ? 0.52 : 0.38)) v = 's'; else if (v === 's' || Math.abs(dot) > 0.18) v = dot < 0 ? 'b' : 'f'; this.view = v;
      const fl = v === 's' ? (rt >= 0 ? 1 : -1) : 1, sp = this.gsp == null ? this.spd || 0 : this.gsp; this.t += dt;
      const P = this.pose;
      if (P && (P.still || sp < 0.25)) {
        const fr = P.f != null ? P.f : Math.floor(this.t * (P.r || 1.6)), L = POSES[P.n]; let c;
        if (L) { const q = L[((fr % L.length) + L.length) % L.length], bk = v === 'b' && !this.seat; c = v === 's' && !this.seat && P.side ? S.actor8(this.look, this.kit, P.side, 0, { side: 1, cap: this.cap }) : S.actor8(this.look, this.kit, q, 0, { back: bk, cap: this.cap, glasses: this.glasses, item: P.item, cloth: this.cloth, seat: this.seat, slant: P.slant }); }
        else c = S.player(this.look, this.kit, P.n + (v === 'b' ? '@b' : v === 's' ? '@s' : ''), fr);
        const ff = P.flip != null && v !== 's' ? P.flip * (v === 'b' ? -1 : 1) : v === 's' && (!P.side && L) ? 1 : fl;
        return { c, fl: ff };
      }
      if (sp < 0.25) {
        if (this.ball) return { c: S.player(this.look, this.kit, 'dribble' + (v === 'b' ? '@b' : v === 's' ? '@s' : ''), Math.floor(this.t * 5)), fl };
        const c = v === 's' ? S.actor8(this.look, this.kit, SIDLE, 0, { side: 1, cap: this.cap }) : S.actor8(this.look, this.kit, this.item && v === 'f' ? POSES[this.item === 'phone' ? 'phone' : 'clip'][Math.floor(this.t * 0.6) % 2] : { y: Math.floor(this.t * 1.4) % 2, f: this.face || 'smile' }, 0, { back: v === 'b', cap: this.cap, glasses: this.glasses, item: this.item });
        return { c, fl };
      }
      const g = this.gait || (sp < 2.2 ? 'walk' : sp < 3.7 ? 'jog' : sp < 5.4 ? 'run' : 'sprint'), sq = g === 'back';
      this.ph = (this.ph + sp * dt / S.gaitLen(this.look, g)) % 1;
      const q = { g, ph: this.ph, dx: v === 's' ? 0 : rt * (v === 'b' ? 1 : -1), dy: Math.max(0.3, Math.abs(dot)), look: this.hl || 0, five: this.five, item: this.item };
      if (sq) { q.dx = 0; q.dy = 1; } if (this.ball) { q.ball = 1; q.hand = 1; q.far = v === 's' && fl < 0; q.five = 0; }
      const c = S.gait(this.look, this.kit, q, v); return { c: c || null, fl };
    },
    draw(cam, dt) {
      if (this.zx == null || Math.abs(this.zx - this.x) + Math.abs(this.zz - this.z) > 0.4) { this.zx = this.x; this.zz = this.z; this.zn = this.W.zoneAt(this.x, this.z); } const on = this.vis && (this.always || this.W.seen[this.zn]) && (this.x - cam.position.x) ** 2 + (this.z - cam.position.z) ** 2 + (this.always ? Math.max(0, cam.position.y - 1.9) ** 2 : 0) > (this.always ? this.nearOK || 0.8 : Math.max(this.nearOK || 3.3, this.W.near || 0)); this.m.visible = this.mm.visible = this.b.visible = on; if (this.cart) this.cart.visible = on; if (!on) return;
      if (Math.abs(this.lx - this.x) + Math.abs(this.lz - this.z) > 0.25 || this.lk !== this.W.lightKey) { this.lx = this.x; this.lz = this.z; this.lk = this.W.lightKey; const l = this.W.lightAt(this.x, this.z); this.tc = l.map(v => clamp(0.24 + v * 0.8, 0.2, 1.12)); }
      const k = Math.min(1, dt * 6); for (let i = 0; i < 3; i++) this.lc[i] += (this.tc[i] - this.lc[i]) * k; const mu = this.W.manMul(this) * this.mul; this.mat.color.setRGB(Math.min(1.1, this.lc[0] * mu), Math.min(1.1, this.lc[1] * mu), Math.min(1.12, this.lc[2] * mu));
      const im = this.img(cam, dt), c = im.c || this.last; if (!c) { this.m.visible = false; return; }
      const cw = c.width || c.w, ch = c.height || c.h;
      if (c !== this.last) {
        this.last = c; let t;
        if (c.img) { if (!this.dyn || this.dyn.w !== cw || this.dyn.h !== ch) { if (this.dyn) this.dyn.t.dispose(); const cv = mk(cw, ch); t = new (TH().CanvasTexture)(cv); t.magFilter = t.minFilter = TH().NearestFilter; t.generateMipmaps = false; this.dyn = { t, g: cv.getContext('2d'), w: cw, h: ch }; } this.dyn.g.putImageData(c.img, 0, 0); this.dyn.t.needsUpdate = true; t = this.dyn.t; } else t = stillTex(c);
        if (this.mat.map !== t) { const first = !this.mat.map; this.mat.map = t; if (first) this.mat.needsUpdate = true; }
      }
      if (c.img && c.gap == null) { const d = c.img.data; let r = ch - 1; for (; r > ch - 14; r--) { let any = 0; for (let x = 3; x < cw * 4; x += 4) if (d[(r * cw * 4) + x]) { any = 1; break; } if (any) break; } c.gap = ch - 1 - r; }
      const dn = c.img ? c.gap * PX * ((this.gsp == null ? this.spd : this.gsp) > 3.7 ? 0.55 : 1) : 0, sw = cw * PX * this.sc, sh = ch * PX * this.sc, ry = Math.atan2(cam.position.x - this.x, cam.position.z - this.z); this.m.scale.set(sw * im.fl, sh, 1); this.m.position.set(this.x, this.y - dn, this.z); this.m.rotation.set(-(this.W.tilt || 0), ry, 0, 'YXZ');
      this.mm.scale.copy(this.m.scale); this.mm.position.copy(this.m.position); this.mm.rotation.y = ry; this.b.position.set(this.x, 0.02 + (this.floorY || 0), this.z); this.b.scale.set(0.95, 1, 0.55); this.b.rotation.y = ry; this.b.visible = this.y < 0.6 + (this.floorY || 0) && !this.noBlob; this.b.material.opacity = 0.5 * clamp(1 - (this.y - (this.floorY || 0)) * 1.4, 0, 1);
    },
    drop() { this.gone = true; this.W.people.remove(this.m); this.W.people.remove(this.b); this.W.peopleM.remove(this.mm); this.mat.dispose(); this.b.material.dispose(); if (this.dyn) this.dyn.t.dispose(); }
  };

  // the crowd: a picture sheet of real fans (sitting, on the phone, up and yelling), one quad each, all in one draw
  function buildCrowd(W, o) {
    const T = TH(), S = SP(), H = o.host, A = o.guest, CW = 48, CH = 74, cols = 21, c = mk(1024, 512), g = c.getContext('2d'), r = rng(hash(H.abbr + 'crowd')), P1 = H.primary, P2 = H.secondary; g.imageSmoothingEnabled = false;
    for (let i = 0; i < cols; i++) {
      const L = S.randomLook(700 + i * 13, { heightIn: 67 + i % 6 }); L.headband = null; const own = i < 13, away = i >= 19; let kit = { primary: P1, secondary: P2, number: 1 + i * 3 };
      if (away) kit = { primary: A.primary, secondary: A.secondary, number: 7 + i }; else if (i % 3 !== 0 || !own) { const cc = own ? [P1, mix(P1, '#ffffff', 0.15), lum(P2) > 0.75 ? '#f2f0ea' : P2, '#f2f0ea'][i % 4] : ['#e8e4da', '#3a3f4c', '#5a7fae', '#8a5a3a', '#c8ccd4', '#2f4a3a'][i % 6]; L.casual = i % 2 ? { tee: cc, print: own ? P2 : null, pants: ['#3d5f95', '#22232b', '#6b7046'][i % 3] } : { top: 'hoodie', tee: cc, c2: P2, pants: '#22232b' }; if (i % 5 === 1) Object.assign(L.casual, { hat: 'beanie', hatC: P1 }); }
      if (i % 4 === 2) L.mom = i % 8 === 2 ? { top: own ? P1 : '#c8ccd4', bot: '#22232b' } : { top: '#f2f0ea', bot: '#3d5f95' };
      [[POSES.sit[1], 1], [POSES.sphone[1], 1, 'phone'], [POSES.hype[0], 0], [POSES.hype[1], 0]].forEach((p, j) => { const im = S.actor8(L, kit, Object.assign({}, p[0], { y: j === 3 ? -1 : 0 }), 0, { seat: p[1], item: p[2] }); g.drawImage(im, i * CW + Math.round((CW - im.width) / 2), (j + 1) * CH - im.height); });
    }
    const tex = new T.CanvasTexture(c); tex.magFilter = T.NearestFilter; tex.minFilter = T.LinearMipmapLinearFilter;
    const N = W.seats.length, ctr = new Float32Array(N * 12), crn = new Float32Array(N * 8), a = new Float32Array(N * 16), sh = new Float32Array(N * 4), idx = new Uint32Array(N * 6);
    for (let i = 0; i < N; i++) { const s = W.seats[i], q = r(), col = q < o.guestPart ? 19 + (r() * 2 | 0) : q < 0.78 ? r() * 13 | 0 : 13 + (r() * 6 | 0), rank = r(), ph = r(), ld = r(), l = W.zones.bowl.at(s[0], s[1] + 0.6, s[2]), v = (0.3 + l[0] * 0.75) * (0.88 + r() * 0.2);
      for (let k = 0; k < 4; k++) { ctr[i * 12 + k * 3] = s[0]; ctr[i * 12 + k * 3 + 1] = s[1]; ctr[i * 12 + k * 3 + 2] = s[2]; crn[i * 8 + k * 2] = k === 0 || k === 3 ? -0.5 : 0.5; crn[i * 8 + k * 2 + 1] = k < 2 ? 0 : 1; a[i * 16 + k * 4] = col; a[i * 16 + k * 4 + 1] = rank; a[i * 16 + k * 4 + 2] = ph; a[i * 16 + k * 4 + 3] = ld; sh[i * 4 + k] = v; } idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(ctr, 3)); geo.setAttribute('crn', new T.BufferAttribute(crn, 2)); geo.setAttribute('fa', new T.BufferAttribute(a, 4)); geo.setAttribute('sh', new T.BufferAttribute(sh, 1)); geo.setIndex(new T.BufferAttribute(idx, 1));
    const mat = W.crowdMat = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { map: { value: tex }, t: { value: 0 }, fill: { value: 0 }, cheer: { value: 0 }, mul: { value: new T.Vector3(1, 1, 1) }, rt: { value: new T.Vector3(1, 0, 0) }, fl: { value: 0 } },
      vertexShader: ['attribute vec2 crn; attribute vec4 fa; attribute float sh; uniform float t, fill, cheer, fl; uniform vec3 rt; varying vec2 vU; varying float vS, vF;',
        'void main(){ float on = step(fa.y, fill), up = step(fa.w * 0.98 + 0.01, cheer * (0.82 + 0.18 * sin(t * 0.9 + fa.z * 40.0)));',
        ' float fr = up > 0.5 ? 2.0 + step(0.5, fract(t * (1.5 + fa.z * 0.9) + fa.z * 7.0)) : step(0.86, fract(t * 0.05 + fa.z * 9.0));',
        ' float hop = up * abs(sin(t * (6.0 + fa.z * 3.0) + fa.z * 30.0)) * 0.11;',
        ' vU = vec2((fa.x * 48.0 + 0.5 + (crn.x + 0.5) * 47.0) / 1024.0, 1.0 - ((fr + 1.0) * 74.0 - 0.5 - crn.y * 73.0) / 512.0); vS = sh;',
        ' vF = step(0.9965, fract(sin(floor(t * 5.0) * 12.98 + fa.z * 311.7 + fa.y * 97.3) * 4375.85)) * fl;',
        ' vec3 p = position + rt * crn.x * ' + (47 * PX).toFixed(4) + ' * on + vec3(0.0, crn.y * ' + (73 * PX).toFixed(4) + ' * on + hop, 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }'].join('\n'),
      fragmentShader: 'uniform sampler2D map; uniform vec3 mul; varying vec2 vU; varying float vS, vF; void main(){ vec4 c = texture2D(map, vU); if (c.a < 0.5) discard; gl_FragColor = vec4(c.rgb * vS * mul + vF * smoothstep(0.55, 0.75, fract(vU.y * 6.9)) * vec3(1.6), 1.0); }' });
    const m = W.crowd = new T.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 0; W.zones.bowl.g.add(m); W.crowdTex = tex;
  }

  // ------------------------------------------------------------------ THE SOUND
  // the arena's song and the crowd reach you through walls first (a low-pass that opens as you get close), the announcer comes
  // from the rafters (a long echo), everything else is a footstep, a palm, a ball
  const ARENA = { a: 0.5, len: 13.7143 };
  const PA = { home: 'center:5565 forward:5709 guard:5565 last:7581 n0:9885 n1:8013 n10:7725 n11:8301 n12:8589 n13:8589 n14:12045 n15:9885 n16:11901 n17:10317 n18:10893 n19:11325 n2:8877 n20:10029 n21:9453 n22:10893 n23:11325 n24:10893 n25:11325 n26:11469 n27:9885 n28:10461 n29:10893 n3:9021 n30:9885 n31:9453 n32:10893 n33:11469 n34:10893 n35:11325 n36:11325 n37:11469 n38:10461 n39:11469 n4:8301 n40:8877 n41:8733 n42:8445 n43:11901 n44:11325 n45:11901 n46:11901 n47:10317 n48:9021 n49:11325 n5:8301 n50:9885 n51:10893 n52:11757 n53:11901 n54:11613 n55:11901 n56:11757 n57:11469 n58:11181 n59:11901 n6:9165 n60:10605 n61:11901 n62:12045 n63:12333 n64:12621 n65:10893 n66:12765 n67:10893 n68:11469 n69:12333 n7:7581 n70:10029 n71:10461 n72:9309 n73:12477 n74:11325 n75:13053 n76:12909 n77:12477 n78:11613 n79:12621 n8:7005 n80:10173 n81:11181 n82:11613 n83:11757 n84:11613 n85:12045 n86:11757 n87:11469 n88:11037 n89:11757 n9:7725 n90:10173 n91:12045 n92:11901 n93:12189 n94:12189 n95:12765 n96:12045 n97:12045 n98:11613 n99:10893 now:15357 t_anchors:13485 t_bison:11901 t_boars:10461 t_comets:12621 t_condors:10749 t_corsairs:13341 t_coyotes:13485 t_crocs:11325 t_foxes:12765 t_golems:12189 t_gulls:11469 t_herons:11325 t_kites:11325 t_krakens:12621 t_lanterns:11325 t_meteors:12189 t_monarchs:12909 t_narwhals:12621 t_owls:11757 t_phantoms:14925 t_rattlers:14061 t_rhinos:12333 t_scorpions:13053 t_stags:11613 t_stingrays:12045 t_sundogs:13773 t_tides:12333 t_volts:12477 t_wraiths:11901 t_yetis:11613 your:16509', road: 'f0:7149 f1:5709 f10:6861 f11:6861 f12:6861 f13:7437 f14:7293 f15:7437 f16:7437 f17:7437 f18:7437 f19:7005 f2:4989 f20:6429 f21:7437 f22:7869 f23:7869 f24:8445 f25:8301 f26:8301 f27:8013 f28:7437 f29:8013 f3:6861 f30:6429 f31:8301 f32:7869 f33:8733 f34:8301 f35:9021 f36:8013 f37:8301 f38:7437 f39:8445 f4:6861 f40:7149 f41:8013 f42:8445 f43:8157 f44:8445 f45:8877 f46:8589 f47:8301 f48:7869 f49:7293 f5:7437 f50:7725 f51:8733 f52:8877 f53:8877 f54:8733 f55:8877 f56:8877 f57:8877 f58:8301 f59:8877 f6:7437 f60:7437 f61:8301 f62:8877 f63:8877 f64:9309 f65:9165 f66:9453 f67:8733 f68:8301 f69:8877 f7:6573 f70:7437 f71:9309 f72:8733 f73:9309 f74:8877 f75:9885 f76:9453 f77:9309 f78:8157 f79:8877 f8:4989 f80:7437 f81:8445 f82:8445 f83:8589 f84:8877 f85:8877 f86:9453 f87:8877 f88:8589 f89:8877 f9:6429 f90:8445 f91:8877 f92:9309 f93:9165 f94:9309 f95:9597 f96:9741 f97:9309 f98:8733 f99:8157 fcenter:4989 fforward:4845 fguard:4413 visit:14061' };   // each clip and its length in bytes, in order (papack.py)
  function Sound(Snd) {
    const c = Snd && Snd.ctx, A = { on: !!c, buf: {}, out: null }; const no = () => {};
    if (!c) return Object.assign(A, { load: () => Promise.resolve(false), voice: no, far: no, music: no, crowd: no, say: () => 0, step: no, start: no, slap: no, mute: no, rim: no, click: no, roar: no, boo: no, ball: no, net: no, stop: no, tick: no, squeak: no });
    try { if (c.state === 'suspended' && c.resume) c.resume(); } catch (e) { /* ignore */ }
    const G = v => { const g = c.createGain(); g.gain.value = v; return g; }, out = A.out = G(Snd.muted ? 0 : 0.9), lim = c.createDynamicsCompressor(); out.connect(lim); lim.connect(c.destination);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 0.6; const mus = G(0), cro = G(0), live = []; mus.connect(lp); cro.connect(lp); lp.connect(out);
    const ir = c.createBuffer(2, Math.floor(c.sampleRate * 2.4), c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 2.6) * (t < 0.02 ? 0.2 : 1); } [0.11, 0.19, 0.31].forEach((q, j) => { d[Math.floor((q + k * 0.013) * c.sampleRate)] += 6 / (j + 1.4); }); }
    const rv = c.createConvolver(); rv.buffer = ir; const wet = G(0.5), pa = G(1.25), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; pa.connect(hp); hp.connect(out); hp.connect(rv); rv.connect(wet); wet.connect(out);
    const nz = c.createBuffer(1, c.sampleRate, c.sampleRate); { const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const burst = (f, q, dur, vol, type) => { if (A.dead) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = nz; b.type = type || 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * 0.7, dur + 0.05); };
    const thump = (f0, f1, dur, vol) => { if (A.dead) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02); };
    const to = (p, v, s) => { const t = c.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + (s || 0.3)); };
    const dec = ab => new Promise((ok, no2) => { const p = c.decodeAudioData(ab, ok, no2); if (p && p.catch) p.catch(no2); });
    // the announcer: one file for home games and one for the road, and only the few clips tonight needs are taken out of it
    A.voice = (side, ids) => fetch('voice/pa_' + side + '.mp3?v=1').then(r => { if (!r.ok) throw new Error('announcer ' + r.status); return r.arrayBuffer(); }).then(ab => { let at = 0; return Promise.all(PA[side].split(' ').map(q => { const [id, n] = q.split(':'), a = at; at += +n; return ids.indexOf(id) < 0 ? null : dec(ab.slice(a, at)).then(b => { A.buf['pa_' + id] = b; }); })); }).catch(e => { console.warn('HR.Pregame sound', e && e.message || e); });
    A.load = (id, src) => A.buf[id] ? Promise.resolve(true) : fetch(src).then(r => { if (!r.ok) throw new Error(src + ' ' + r.status); return r.arrayBuffer(); }).then(dec).then(b => { A.buf[id] = b; return true; }).catch(e => { console.warn('HR.Pregame sound', e && e.message || e); return false; });
    const loop = (id, dst, a, b) => { if (!A.buf[id] || A.dead) return null; const s = c.createBufferSource(); s.buffer = A.buf[id]; s.loop = true; if (b) { s.loopStart = a; s.loopEnd = b; } s.connect(dst); s.start(0, a || 0); live.push(s); return s; };
    A.start = () => { if (!A.mu && A.buf.song) A.mu = loop('song', mus, ARENA.a, ARENA.a + ARENA.len); if (!A.cr && A.buf.bed) A.cr = loop('bed', cro, 0.02, A.buf.bed.duration - 0.03); };
    A.far = (hz, s) => to(lp.frequency, hz, s || 0.4); A.music = (v, s) => { A.start(); to(mus.gain, v, s); }; A.crowd = (v, s) => { A.start(); to(cro.gain, v, s); };
    A.roar = v => { if (!A.buf.cheer || A.dead) return; const s = c.createBufferSource(), g = G(v); s.buffer = A.buf.cheer; s.connect(g); g.connect(lp); s.start(); live.push(s); };
    A.boo = v => { if (A.dead) return; const t = c.currentTime; for (let i = 0; i < 9; i++) { const o = c.createOscillator(), g = c.createGain(), b = c.createBiquadFilter(), f = 105 + Math.random() * 75, d = Math.random() * 0.4; o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t + d); o.frequency.linearRampToValueAtTime(f * 0.86, t + d + 1.8); b.type = 'bandpass'; b.frequency.value = 380; b.Q.value = 1.4; g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(v * 0.05, t + d + 0.25); g.gain.linearRampToValueAtTime(0.0001, t + d + 1.7 + Math.random() * 0.5); o.connect(b); b.connect(g); g.connect(lp); o.start(t + d); o.stop(t + d + 2.4); } };
    A.say = (id, delay) => { const b = A.buf['pa_' + id]; if (!b || A.dead) return 0; const s = c.createBufferSource(); s.buffer = b; s.connect(pa); s.start(c.currentTime + (delay || 0)); live.push(s); return b.duration; };
    A.step = (hard, v) => { burst(hard ? 900 : 420, 0.8, 0.05, 0.10 * v); thump(hard ? 120 : 90, 50, 0.06, 0.10 * v); };
    A.squeak = () => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(1500 + Math.random() * 500, t); o.frequency.linearRampToValueAtTime(2300, t + 0.07); g.gain.setValueAtTime(0.018, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1); };
    A.slap = v => { burst(1900, 0.7, 0.07, 0.5 * (v || 1)); burst(700, 0.9, 0.09, 0.3 * (v || 1)); thump(210, 90, 0.07, 0.2 * (v || 1)); };
    A.ball = v => { thump(150, 62, 0.11, 0.34 * v); burst(520, 1.2, 0.04, 0.12 * v); }; A.net = () => { burst(3400, 0.7, 0.24, 0.22); }; A.rim = () => { thump(420, 300, 0.12, 0.12); burst(2600, 4, 0.1, 0.1); };
    A.click = () => burst(2600, 2, 0.02, 0.12); A.mute = m => to(out.gain, m ? 0 : 0.9, 0.1);
    A.stop = s => { if (A.dead) return; to(out.gain, 0, s || 0.5); setTimeout(() => { A.dead = true; live.forEach(q => { try { q.stop(); } catch (e) { /* over already */ } }); try { out.disconnect(); lim.disconnect(); } catch (e) { /* ignore */ } }, (s || 0.5) * 1000 + 120); };
    return A;
  }

  // ------------------------------------------------------------------ THE SCREEN
  const CSS = `
.pg{position:fixed;inset:0;z-index:70;background:#000;overflow:hidden;font-family:"Pixelify Sans",system-ui,sans-serif;color:#f4f1ff;-webkit-user-select:none;user-select:none;touch-action:none;-webkit-touch-callout:none}
.pg canvas.pg-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.pg-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:calc(10px + env(safe-area-inset-top)) 12px 0;z-index:6;pointer-events:none}
.pg-q{background:#0a0b12cc;border:2px solid var(--pc);border-radius:10px;padding:8px 11px;font-size:16px;line-height:1.15;max-width:58vw;transition:opacity .3s,transform .3s}.pg-q small{display:block;font:700 8px "Press Start 2P",monospace;letter-spacing:.08em;color:#ffd23f;margin-bottom:5px}.pg-q.off{opacity:0;transform:translateY(-10px)}
.pg-sk{display:flex;flex-direction:column;gap:6px;align-items:flex-end}.pg-sk button{pointer-events:auto;font:700 10px "Press Start 2P",monospace;color:#fff;background:#0a0b12cc;border:2px solid #ffffff55;border-radius:9px;padding:10px 11px;cursor:pointer}.pg-sk button:active{transform:scale(.95)}.pg-sk button.g{border-color:#ffd23f;color:#ffd23f}
.pg-tag{position:absolute;z-index:4;transform:translate(-50%,-100%);pointer-events:none;background:#f4f1ea;color:#17131f;border:2px solid #17131f;border-radius:7px;padding:4px 8px;font-size:15px;line-height:1.1;white-space:nowrap;transition:opacity .2s;box-shadow:0 2px 0 #17131f}.pg-tag:after{content:"";position:absolute;left:50%;bottom:-7px;width:8px;height:8px;background:#f4f1ea;border-right:2px solid #17131f;border-bottom:2px solid #17131f;transform:translateX(-50%) rotate(45deg) translate(-3px,-3px)}
.pg-tag.me{background:#ffd23f}
.pg-st{position:absolute;left:50%;top:50%;width:124px;height:124px;margin:-62px;border-radius:50%;background:#0a0b1255;border:3px solid #ffffff44;z-index:5;pointer-events:none;opacity:.55;transition:opacity .2s}.pg-st i{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px;border-radius:50%;background:#ffffffcc;box-shadow:0 3px 0 #0006}.pg-st.on{opacity:1}
.pg-btn{position:absolute;z-index:6;right:20px;bottom:calc(66px + env(safe-area-inset-bottom));min-width:104px;height:104px;border-radius:54px;border:4px solid #17131f;background:var(--pc);color:var(--pi);font:700 13px/1.35 "Press Start 2P",monospace;padding:0 14px;box-shadow:0 5px 0 #0009,inset 0 0 0 3px #ffffff66;cursor:pointer;touch-action:none}.pg-btn:active,.pg-btn.dn{transform:translateY(4px);box-shadow:0 1px 0 #0009,inset 0 0 0 3px #ffffff66}
.pg-btn.wide{right:50%;transform:translateX(50%);bottom:calc(200px + env(safe-area-inset-bottom));height:64px;min-width:210px;background:#ffd23f;color:#17131f;animation:pgP 1s ease-in-out infinite}.pg-btn.wide:active{transform:translateX(50%) translateY(4px)}@keyframes pgP{50%{box-shadow:0 5px 0 #0009,0 0 26px #ffd23f}}
.pg-big{position:absolute;left:0;right:0;top:30%;text-align:center;z-index:6;pointer-events:none;opacity:0;transition:opacity .35s}.pg-big.on{opacity:1}.pg-big.hint{top:calc(92px + env(safe-area-inset-top))}.pg-big b{display:inline-block;font:900 italic 46px/1 "Barlow Condensed",sans-serif;color:#fff;text-shadow:0 3px 0 #17131f,0 0 24px #000a;letter-spacing:.02em;padding:0 14px}.pg-big small{display:block;font:700 9px "Press Start 2P",monospace;color:#ffd23f;margin:10px auto 0;text-shadow:0 1px 3px #000}.pg-big small:not(:empty){display:table;background:#0a0b12d9;border-radius:7px;padding:8px 11px;line-height:1.5;max-width:92vw}
.pg-rec{position:absolute;inset:calc(96px + env(safe-area-inset-top)) 14px calc(20px + env(safe-area-inset-bottom));z-index:5;pointer-events:none;opacity:0;transition:opacity .35s}.pg-rec.on{opacity:1}.pg-rec i{position:absolute;width:34px;height:34px;border:3px solid #fff}.pg-rec i:nth-child(1){left:0;top:62px;border-right:0;border-bottom:0}.pg-rec i:nth-child(2){right:0;top:62px;border-left:0;border-bottom:0}.pg-rec i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}.pg-rec i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}
.pg-rec b{position:absolute;left:14px;top:78px;font:700 13px "Press Start 2P",monospace;color:#fff;text-shadow:0 1px 2px #000}.pg-rec b:before{content:"";display:inline-block;width:12px;height:12px;border-radius:50%;background:#ff2a2a;margin-right:8px;vertical-align:-1px;animation:pgB 1s steps(2) infinite}@keyframes pgB{50%{opacity:0}}.pg-rec em{position:absolute;right:14px;top:78px;font:700 11px "Press Start 2P",monospace;font-style:normal;text-shadow:0 1px 2px #000}
.pg-cap{position:absolute;left:0;right:0;bottom:calc(74px + env(safe-area-inset-bottom));z-index:5;pointer-events:none;opacity:0;transition:opacity .4s,transform .5s;transform:translateX(-14px);padding:0 22px}.pg-cap.on{opacity:1;transform:none}.pg-cap div{display:inline-block;background:var(--pc);color:var(--pi);font:900 italic 32px/1 "Barlow Condensed",sans-serif;padding:7px 14px 6px;border-left:6px solid #fff}.pg-cap p{display:table;margin:0;background:#0a0b12e8;color:#fff;font:700 16px/1.2 "Barlow Condensed",sans-serif;padding:6px 14px;letter-spacing:.05em}
.pg-ar{position:absolute;z-index:4;width:54px;height:54px;margin:-27px;pointer-events:none;opacity:0;transition:opacity .25s}.pg-ar.on{opacity:1}.pg-ar svg{width:100%;height:100%;filter:drop-shadow(0 2px 0 #0008)}
.pg-mt{position:absolute;z-index:5;left:50%;top:58%;width:16px;height:120px;margin-left:52px;background:#0a0b12dd;border:3px solid #fff;border-radius:9px;overflow:hidden;opacity:0;pointer-events:none}.pg-mt.on{opacity:1}.pg-mt u{position:absolute;left:0;right:0;background:#4bd66f}.pg-mt s{position:absolute;left:0;right:0;bottom:0;background:#ffd23f}
.pg-sc{position:absolute;z-index:5;left:12px;top:calc(76px + env(safe-area-inset-top));font:900 italic 24px/1 "Barlow Condensed",sans-serif;text-shadow:0 2px 0 #17131f;opacity:0;transition:opacity .3s}.pg-sc.on{opacity:1}
.pg-load{position:absolute;inset:0;z-index:9;background:#07080c;display:flex;flex-direction:column;align-items:center;justify-content:center;transition:opacity .6s}.pg-load.off{opacity:0;pointer-events:none}.pg-load img{width:120px;height:120px;image-rendering:pixelated}.pg-load b{font:900 italic 50px/1 "Barlow Condensed",sans-serif;margin-top:14px}.pg-load small{font:700 10px "Press Start 2P",monospace;color:#ffd23f;margin-top:12px;text-align:center;line-height:1.7}
.pg-load .r{display:flex;align-items:center;gap:20px}.pg-load .r span{font:700 13px "Press Start 2P",monospace;opacity:.6}`;
  let cssOn = false;
  function el(p, cls, html) { const e = document.createElement('div'); e.className = cls; if (html != null) e.innerHTML = html; p.appendChild(e); return e; }

  // ------------------------------------------------------------------ RUN
  const HI = ['Let’s get it, {n}!', 'My guy!', 'Go get 30 tonight!', 'Big one tonight, {n}!', 'Looking sharp, {n}!', 'There he is!', 'We ready?', 'Fit is crazy!', 'Lock in, {n}!', 'Good to see you, boss!'], AWAY = ['Evening.', 'Welcome in.', 'Follow the arrows, man.', 'Good luck. Not too much.', 'Sheesh, that fit.', 'Visitors this way.'],
    ROOM = ['You see that text?', 'We’re running all night.', 'Who’s got the aux?', 'I’m not missing tonight.', 'Man, I’m still full.', 'Watch the backdoor cut.', 'Turn that up!', 'My ankles need tape.', 'Dinner after this?', 'Nah, he said WHAT?'];
  function run(o) {
    return new Promise(done => {
      const T = TH(), k = K(), S = SP(); if (!T || !k || !S || !k.gfxInit || !S.actor8) return done('no');
      if (!cssOn) { cssOn = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
      const host = o.home ? o.my : o.opp, guest = o.home ? o.opp : o.my, me0 = o.me, fame = clamp(+me0.fame || 0, 0, 100), P1 = o.my.primary, love = o.home ? clamp(0.5 + fame / 180, 0, 1) : clamp((fame - 55) / 90, 0, 0.45);
      const first = String(me0.name || 'Rook').split(' ')[0], last = String(me0.name || '').split(' ').slice(-1)[0] || first, num = me0.number == null ? 0 : me0.number;
      const root = el(o.app || document.body, 'pg'); root.style.setProperty('--pc', P1); root.style.setProperty('--pi', ink(P1));
      const cvs = mk(8, 8); cvs.className = 'pg-cv'; root.appendChild(cvs);
      const lg = t => { const i = S.logo(t); return i && i.toDataURL ? i.toDataURL() : ''; };
      const load = el(root, 'pg-load', `<div class="r"><img src="${lg(guest)}" alt=""><span>AT</span><img src="${lg(host)}" alt=""></div><b>GAME DAY</b><small>${esc(String(host.city || '').toUpperCase())}${o.label ? '<br>' + esc(String(o.label).toUpperCase()) : ''}</small>`);
      const top = el(root, 'pg-top'), quest = el(top, 'pg-q off'), sk = el(top, 'pg-sk', '<button data-a="next">SKIP</button><button class="g" data-a="tip">TIP-OFF</button>');
      const big = el(root, 'pg-big', '<b></b><small></small>'), rec = el(root, 'pg-rec', '<i></i><i></i><i></i><i></i><b>REC</b><em>00:00:00</em>'), capt = el(root, 'pg-cap', '<div></div><p></p>'), stick = el(root, 'pg-st', '<i></i>'), knob = stick.firstChild, arrow = el(root, 'pg-ar', '<svg viewBox="0 0 54 54"><path d="M27 4 L48 27 H36 V50 H18 V27 H6 Z" fill="#ffd23f" stroke="#17131f" stroke-width="4" stroke-linejoin="round"/></svg>'), meter = el(root, 'pg-mt', '<u></u><s></s>'), score = el(root, 'pg-sc');
      const btn = document.createElement('button'); btn.className = 'pg-btn'; btn.style.display = 'none'; root.appendChild(btn); stick.style.display = 'none';
      let alive = true, W = null, raf = 0, lastT = 0, time = 0, fade = 1, fadeTo = 0, fadeSp = 1.6, fc = [0, 0, 0], phase = null, ph = '', busy = false, hold = 0, pr = Math.min(1.5, window.devicePixelRatio || 1), slow = 0, bad = 0;
      const gl = k.gfxInit(cvs); if (!gl) { root.remove(); return done('nogl'); }
      const scene = new T.Scene(); scene.background = new T.Color(0x07080c); const cam = new T.PerspectiveCamera(68, 0.5, 0.08, 160), view = { scene, cam, grade: { lift: [0.012, 0.012, 0.02], gain: [1.02, 1.0, 0.99], sat: 1.14, exp: 1.04, bloom: 0.5, vig: 0.26 } };
      const A = Sound(o.Snd), later = [], tags = [], after = (s, f) => { const e = { t: s, f, p: ph }; later.push(e); return e; };
      const inp = { x: 0, y: 0, m: 0, look: 0, id: null, bx: 0, by: 0, lid: null, lx: 0, ly: 0, keys: {}, moved: 0, shot: false };
      let me = null, C = null, bowl = { v: 1, to: 1, k: 1 }, crowd = { fill: 0.012, cheer: 0, to: 0 }, chev = [], bigArrow = null, slaps = 0;
      const nm = s => s.replace('{n}', first);

      // ---- little screen helpers
      const say = (m, t, s, mine) => { tags.filter(g => g.m === m).forEach(g => { g.t = 0; }); const e = el(root, 'pg-tag' + (mine ? ' me' : ''), esc(t)); tags.push({ m, e, t: s || 2.2 }); };
      const task = (s, t) => { if (!s) { quest.classList.add('off'); return; } quest.innerHTML = '<small>' + esc(t || 'GAME DAY') + '</small>' + esc(s); quest.classList.remove('off'); };
      let bigT = 0; const shout = (t, s2, secs) => { big.firstChild.textContent = t; big.lastChild.textContent = s2 || ''; big.classList.toggle('hint', !t); big.classList.add('on'); bigT = secs || 1.6; };
      const button = (t, wide, f) => { btn.style.display = t ? '' : 'none'; btn.className = 'pg-btn' + (wide ? ' wide' : ''); if (t && btn.textContent !== t) btn.textContent = t; btn.fn = f || null; };
      const hands = on => { stick.style.display = on ? '' : 'none'; if (!on) { inp.id = inp.lid = null; inp.x = inp.y = inp.m = 0; knob.style.transform = ''; stick.classList.remove('on'); } };
      const project = (x, y, z) => { const v = new T.Vector3(x, y, z).project(cam); return { x: (v.x * 0.5 + 0.5) * root.clientWidth, y: (-v.y * 0.5 + 0.5) * root.clientHeight, on: v.z < 1 && v.z > -1 }; };
      const stickHome = () => { stick.style.left = '92px'; stick.style.top = (root.clientHeight - 128) + 'px'; };

      // ---- fingers: the left thumb walks, the other one looks around
      const pt = e => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      root.addEventListener('pointerdown', e => {
        if (e.target.closest('button') || !C || !C.free) return; const p = pt(e); inp.moved = 0; inp.t0 = time; inp.p0 = p;
        if (inp.id == null && p[0] < root.clientWidth * 0.56 && p[1] > root.clientHeight * 0.34) { inp.id = e.pointerId; inp.bx = p[0]; inp.by = p[1]; stick.style.left = p[0] + 'px'; stick.style.top = p[1] + 'px'; stick.classList.add('on'); } else if (inp.lid == null) { inp.lid = e.pointerId; inp.lx = p[0]; inp.ly = p[1]; }
      });
      root.addEventListener('pointermove', e => {
        const p = pt(e);
        if (e.pointerId === inp.id) { let dx = (p[0] - inp.bx) / 50, dy = -(p[1] - inp.by) / 50; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; if (m > 1.5) { inp.bx += (p[0] - inp.bx) * (1 - 1.5 / m); inp.by += (p[1] - inp.by) * (1 - 1.5 / m); stick.style.left = inp.bx + 'px'; stick.style.top = inp.by + 'px'; } } inp.x = dx; inp.y = dy; inp.m = Math.min(1, m); inp.moved = Math.max(inp.moved, m * 50); knob.style.transform = `translate(${dx * 36}px,${-dy * 36}px)`; }
        else if (e.pointerId === inp.lid && C) { C.yaw -= (p[0] - inp.lx) * 0.0062; C.pitch = clamp(C.pitch + (p[1] - inp.ly) * 0.004, -0.42, 0.5); inp.moved += Math.abs(p[0] - inp.lx) + Math.abs(p[1] - inp.ly); inp.lx = p[0]; inp.ly = p[1]; inp.look = 1.4; }
      });
      const up = e => { const tap = inp.moved < 9 && time - inp.t0 < 0.35; if (e.pointerId === inp.id) { inp.id = null; inp.x = inp.y = inp.m = 0; knob.style.transform = ''; stick.classList.remove('on'); stickHome(); if (tap && phase && phase.tap) phase.tap(inp.p0); } else if (e.pointerId === inp.lid) { inp.lid = null; if (tap && phase && phase.tap) phase.tap(inp.p0); } };
      root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('contextmenu', e => e.preventDefault());
      btn.addEventListener('pointerdown', e => { e.preventDefault(); btn.classList.add('dn'); if (phase && phase.press) phase.press(); }); const rel = () => { if (!btn.classList.contains('dn')) return; btn.classList.remove('dn'); if (phase && phase.release) phase.release(); }; btn.addEventListener('pointerup', rel); btn.addEventListener('pointerleave', rel); btn.addEventListener('pointercancel', rel); btn.addEventListener('click', () => { if (btn.fn) btn.fn(); });
      const key = e => { const d = e.type === 'keydown', c = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }[e.code]; if (c) { inp.keys[c] = d; e.preventDefault(); } else if (e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); if (d && !e.repeat) { if (btn.fn && btn.style.display !== 'none') btn.fn(); else if (phase && phase.press) phase.press(); } else if (!d && phase && phase.release) phase.release(); } };
      window.addEventListener('keydown', key); window.addEventListener('keyup', key);
      sk.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || busy) return; if (o.Snd) o.Snd.play('tap'); if (b.dataset.a === 'tip') finish(); else skip(); });
      const ORDER = ['walk', 'runout', 'shoot', 'intro']; const skip = () => { const i = ORDER.indexOf(ph); if (i < 0 || i >= ORDER.length - 1) finish(); else cut(ORDER[i + 1]); };

      // ---- going from one part to the next
      function cut(name, white) { if (busy || !alive) return; busy = true; fc = white ? [1, 1, 1] : [0, 0, 0]; fadeTo = 1; fadeSp = 2.6; hold = 0.42; next = name; }
      let next = null; function enter(name) { if (phase && phase.leave) phase.leave(); later.length = 0; tags.forEach(g => { g.e.remove(); }); tags.length = 0; big.classList.remove('on'); rec.classList.remove('on'); capt.classList.remove('on'); arrow.classList.remove('on'); meter.classList.remove('on'); score.classList.remove('on'); button(null); ph = name; phase = PH[name]; time = 0; phase.enter(); fadeTo = 0; fadeSp = phase.fadeIn || 1.7; busy = false; }
      function finish() { if (!alive || next === '!') return; busy = true; next = '!'; fadeTo = 1; fadeSp = 3; hold = 0.4; fc = ph === 'intro' ? [1, 1, 1] : [0, 0, 0]; A.stop(0.45); }
      function end() {
        if (!alive) return; alive = false; cancelAnimationFrame(raf); window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); A.stop(0.1);
        try { if (W) { W.men.slice().forEach(m => m.drop()); scene.traverse(x => { if (x.geometry && x.geometry !== QUAD && x.geometry !== Q2) x.geometry.dispose(); const m = x.material; if (m) m.dispose(); }); W.M.dispose(); W.crowdTex.dispose(); } if (STATIC) { STATIC.forEach(t => t.dispose()); STATIC = null; } if (BLOB) { BLOB.dispose(); BLOB = null; } if (QUAD) { QUAD.dispose(); QUAD = null; } if (Q2) { Q2.dispose(); Q2 = null; } k.gfxDispose(); } catch (e) { console.warn('HR.Pregame end', e); }
        root.remove(); done('ok');
      }

      // ------------------------------------------------------------ the world and who is in it
      const kit = Object.assign({}, o.kit, { number: num });
      const warm = (l, n) => { const q = Object.assign({}, l); q.casual = { top: 'hoodie', tee: P1, c2: mix(P1, lum(P1) > 0.6 ? '#000000' : '#ffffff', 0.24), print: o.my.secondary, pants: P1, track: 1, back: n }; delete q.jewel; return q; };
      const shooting = (l, n) => { const q = Object.assign({}, l); q.casual = { tee: P1, print: o.my.secondary, ls: 1, pants: mix(P1, '#14151b', 0.55), track: 1, back: n }; delete q.jewel; return q; };
      const rnd = rng(hash(o.my.abbr + o.opp.abbr + (o.seed || 0))), pickR = a => a[Math.floor(rnd() * a.length)];
      const street = (l, i) => { const D = HR.Designer, L = D && D.LIST ? D.LIST.filter(x => x.price < 9000) : []; const q = Object.assign({}, l, { casual: { tee: ['#1d1d24', '#f2f0ea', '#8a8f9c'][i % 3], pants: ['#22232b', '#3d5f95', '#5a6140'][i % 3] } }); delete q.wear; delete q.headband; ['top', 'bottom', 'hat', 'shades'].forEach(sl => { const it = L.filter(x => x.slot === sl); if (it.length && rnd() < (sl === 'hat' ? 0.3 : sl === 'shades' ? 0.18 : 0.94)) Object.assign(q.casual, pickR(it).fit); }); return q; };
      // your tunnel fit: what is on you in the closet; with nothing picked out yet, the team's stylist finds you something
      const fitMe = (() => { const D = HR.Designer, w = me0.look && me0.look.wear, L = D && D.LIST ? D.LIST.filter(x => x.price < 9000) : []; if (!D || !D.street) return me0.look; const q = D.street(me0.look); if (w && (w.top || w.bottom) || !L.length) return q; const c = Object.assign({}, q, { casual: Object.assign({}, typeof q.casual === 'object' ? q.casual : {}) }), of = sl => { const A2 = L.filter(x => x.slot === sl), it = A2[Math.floor(rnd() * A2.length)]; if (it) Object.assign(c.casual, it.fit); }; of('top'); of('bottom'); if (!(w && w.shades) && rnd() < 0.4) of('shades'); return c; })();
      const mates = (o.roster || []).filter(p => p && p.look && p.id !== me0.id).slice(0, 12); while (mates.length < 8) mates.push({ id: 'x' + mates.length, name: 'Two Way', number: 40 + mates.length, look: S.randomLook(90 + mates.length) });
      const lockers = mates.slice(); lockers.splice(Math.floor(mates.length / 2), 0, { me: 1, id: me0.id, name: me0.name, number: num, look: me0.look });
      const staffKit = { polo: { tee: '#1b1c24', print: host.primary, pants: '#2a2d38' }, team: { tee: host.primary, print: lum(host.secondary) > 0.2 ? host.secondary : '#ffffff', pants: '#22232b' }, crew: { top: 'jacket', tee: '#17181f', sleeve: '#17181f', c2: '#2a2d38', pants: '#17181f' }, usher: { top: 'jacket', tee: host.primary, sleeve: host.primary, c2: '#f4f1ea', pants: '#17181f' }, vest: { top: 'jacket', tee: '#e8c21e', sleeve: '#2a2d38', c2: '#2a2d38', pants: '#2f3a52' }, clean: { tee: '#5f7f9a', pants: '#3a4452' }, train: { tee: '#f2f0ea', print: host.primary, pants: '#22232b' } };
      const staff = (seed, w, q) => { const l = S.randomLook(1000 + seed * 37, { heightIn: 66 + seed * 5 % 11 }); l.headband = null; l.shoes = '#1a1a20'; if (seed % 3 === 1) l.mom = { top: staffKit[w].tee, bot: staffKit[w].pants }; else l.casual = staffKit[w]; return new Man(W, Object.assign({ look: l, kit: { primary: host.primary, secondary: host.secondary, number: '' } }, q)); };
      const suit = (seed, q) => { const l = S.randomLook(2000 + seed * 41, { heightIn: 70 + seed * 3 % 8 }); l.headband = null; return new Man(W, Object.assign({ look: l, kit: suitFit(['#1d2030', '#4a1f2a', '#30333e', '#23304a'][seed % 4], host.primary) }, q)); };

      function build() {
        W = buildWorld({ host, guest, home: o.home, kit: o.kit, lockers, photos: (o.home ? o.roster : o.themRoster || o.roster || []).filter(p => p && p.look).slice(0, 8) });
        scene.add(W.group); W.people = new T.Group(); W.peopleM = new T.Group(); W.peopleM.scale.y = -1; scene.add(W.people); scene.add(W.peopleM); W.men = []; W.lightKey = 0; { const d = W.plan.doors.find(q => q.room === 'locker'), l = W.lock.find(q => q.me); W.goal = l.stand; W.lockDoor = { x: d.x - d.n[0] * 0.5, z: d.z - d.n[1] * 0.5, y: d.h + 1.25 }; } W.manMul = m => m.z < -45 ? bowl.men == null ? Math.min(1.22, bowl.v) : bowl.men : 1;
        buildCrowd(W, { host, guest, guestPart: o.playoff ? 0.04 : 0.09 }); W.boardDraw(boardVs); C = { yaw: W.start.h, pitch: 0, d: 7, w: null, e: 0.4, up: 0.4, free: false, tx: W.start.x, ty: 1.35, tz: W.start.z };
        // chevrons on the floor that run toward where you are going, and the big arrow over the door
        const cc = mk(64, 64), g = cc.getContext('2d'); g.strokeStyle = '#ffd23f'; g.lineWidth = 13; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(8, 48); g.lineTo(32, 20); g.lineTo(56, 48); g.stroke(); const ct = W.M.tex(cc);
        for (let i = 0; i < 8; i++) { const m = new T.Mesh(QUAD2(), new T.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); m.renderOrder = 3; m.scale.set(0.82, 1, 0.82); m.visible = false; scene.add(m); chev.push(m); }
        const ac = mk(64, 80), h = ac.getContext('2d'); h.fillStyle = '#17131f'; h.fillRect(14, 0, 36, 44); h.beginPath(); h.moveTo(0, 38); h.lineTo(64, 38); h.lineTo(32, 80); h.fill(); h.fillStyle = '#ffd23f'; h.fillRect(20, 5, 24, 38); h.beginPath(); h.moveTo(11, 43); h.lineTo(53, 43); h.lineTo(32, 71); h.fill(); h.fillStyle = '#fff0a8'; h.fillRect(20, 5, 7, 38); const at = W.M.tex(ac, { px: 1 });
        bigArrow = new T.Mesh(QUAD_(), new T.MeshBasicMaterial({ map: at, transparent: true, alphaTest: 0.4, side: T.DoubleSide })); bigArrow.scale.set(0.84, 1.05, 1); bigArrow.visible = false; bigArrow.renderOrder = 6; scene.add(bigArrow);
      }
      const QUAD_ = () => new T.PlaneGeometry(1, 1);
      const boardVs = (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, mix(host.primary, '#0a0b14', 0.3)); q.addColorStop(0.5, '#0a0b14'); q.addColorStop(1, mix(guest.primary, '#0a0b14', 0.3)); g.fillStyle = q; g.fillRect(0, 0, w, h); pxImg(g, S.logo(host), 26, 52, 150, 150); pxImg(g, S.logo(guest), w - 176, 52, 150, 150); words(g, 'VS', w / 2, 128, 70, '#ffffff', { it: 1 }); words(g, 'TONIGHT', w / 2, 246, 46, '#ffd23f', { wt: 900 }); };
      const clear = () => { W.men.slice().forEach(m => m.drop()); W.men.length = 0; walkers.length = 0; };

      // ------------------------------------------------------------ where you can stand
      function resolve(m, r) {
        r = r || 0.3; const L = W.LK;
        if (W.zoneAt(m.x, m.z) === 'locker') {   // the locker room is round, with a short way in. In its own coordinates
          const p = HR.Backstage.into(L.xf, m.x, m.z), dx = p[0] - L.lx, dz = p[1] - L.lz, d = Math.hypot(dx, dz), lim = L.r - 1.28;
          if (d > lim) { if (p[0] < L.lx - 2.6 && Math.abs(dz) < 1.3 && (p[0] < 5.9 || Math.abs(dz) < 0.95)) p[1] = clamp(p[1], L.lz - 0.68, L.lz + 0.68); else { p[0] = L.lx + dx / d * lim; p[1] = L.lz + dz / d * lim; } const q = L.out(p[0], p[1]); m.x = q[0]; m.z = q[1]; } if (p[0] > 3.4) return;
        }
        for (let n = 0; n < 2; n++) for (let i = 0; i < W.blk.length; i++) { const b = W.blk[i], cx = clamp(m.x, b[0], b[2]), cz = clamp(m.z, b[1], b[3]), dx = m.x - cx, dz = m.z - cz, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue;
          if (d2 > 1e-6) { const d = Math.sqrt(d2); m.x = cx + dx / d * r; m.z = cz + dz / d * r; } else { const a = [m.x - b[0], b[2] - m.x, m.z - b[1], b[3] - m.z], j = a.indexOf(Math.min(a[0], a[1], a[2], a[3])); if (j === 0) m.x = b[0] - r; else if (j === 1) m.x = b[2] + r; else if (j === 2) m.z = b[1] - r; else m.z = b[3] + r; } }
      }
      const solid = (x, z) => W.cam.some(b => !b[4] && x > b[0] - 0.05 && x < b[2] + 0.05 && z > b[1] - 0.05 && z < b[3] + 0.05);

      // ---- you
      function drive(dt, o2) {   // the stick -> where he goes. o2: { max, lock(m) }
        o2 = o2 || {}; let x = inp.x, y = inp.y, m = inp.m; const K2 = inp.keys; if (K2.u || K2.d || K2.l || K2.r) { x = (K2.r ? 1 : 0) - (K2.l ? 1 : 0); y = (K2.u ? 1 : 0) - (K2.d ? 1 : 0); m = Math.hypot(x, y) || 0; if (m) { x /= m; y /= m; m = 1; } }
        const px = me.x, pz = me.z;
        if (m > 0.14) { const back = Math.abs(angd(C.yaw - Math.atan2(x, y), C.yaw)); inp.rev = inp.fr == null && back > 2.2 ? (inp.rev || 0) + dt : 0; if (inp.rev > 0.4 && !o2.keep) inp.fr = C.yaw; const fy = inp.fr == null ? C.yaw : inp.fr, f = [Math.sin(fy), Math.cos(fy)], r = [-f[1], f[0]], dir = Math.atan2(f[0] * y + r[0] * x, f[1] * y + r[1] * x), sp = (m < 0.6 ? 1.75 : lerp(2.2, o2.max || 3.5, (m - 0.6) / 0.4)); me.go(dir, sp, dt); inp.idle = 0; if (inp.look <= 0) { const d = angd(dir, C.yaw); if (inp.fr != null) C.yaw += clamp(d * 3.4, -3.6, 3.6) * dt; else if (Math.abs(d) < 2.2) C.yaw += d * Math.min(1, dt * 1.15); } } else { inp.fr = null; me.halt(dt); inp.idle = (inp.idle || 0) + dt; }
        resolve(me); if (o2.lock) o2.lock(me); const mv = Math.hypot(me.x - px, me.z - pz) / Math.max(dt, 1e-3); me.gsp = Math.min(me.spd, mv + 0.05); inp.look = Math.max(0, inp.look - dt); steps(me, dt);
      }
      let stepN = 0; function steps(m) { const sp = m.gsp == null ? m.spd : m.gsp; if (sp < 0.4) return; const n = Math.floor(m.ph * 2); if (n !== stepN) { stepN = n; const zn = W.zoneAt(m.x, m.z); A.step(zn !== 'locker' && zn !== 'press' && zn !== 'lounge' && zn !== 'gym', 0.35 + sp * 0.12); if (ph === 'shoot' && Math.random() < 0.12) A.squeak(); } }

      // ---- the camera: up high behind you looking down (the way Football Legacy follows you through its city), lower where the
      // roof is low, over your shoulder in the dark tunnel. It ducks under a doorway or comes in closer when a wall is in the way
      const EYE = { lot: [7.2, 0.42], way: [6.6, 0.4], hall: [7.4, 0.5], tun: [4.5, 0.2], bowl: [4.2, 0.13], locker: [4.6, 0.4], room: [5.2, 0.5] };   // how far back, how steep
      function follow(dt, q) {
        q = q || {}; const kd = W.kind(W.zoneAt(me.x, me.z)), E = EYE[kd] || EYE.room, fx = Math.sin(C.yaw), fz = Math.cos(C.yaw), kx = 1 - Math.exp(-dt * 11), ty = 1.35, want = q.dist || E[0], wide = root.clientWidth > root.clientHeight;
        C.tx += (me.x - C.tx) * kx; C.tz += (me.z - C.tz) * kx; C.ty += (ty + (me.y || 0) - C.ty) * kx; if (C.w == null || q.now) { C.w = want; C.e = E[1]; C.d = want; C.up = E[1]; }
        C.w += (want - C.w) * (1 - Math.exp(-dt * 2.2)); C.e += ((q.up == null ? E[1] : q.up) - C.e) * (1 - Math.exp(-dt * 2.2));
        const cx0 = me.x - fx * C.w * 0.9, cz0 = me.z - fz * C.w * 0.9, zn = W.zoneAt(cx0, cz0), k2 = W.kind(zn), cap = Math.min(k2 === 'bowl' ? me.z > -51 ? 3.2 : 9 : k2 === 'tun' ? HR.Backstage.tunAt(W.plan, cz0).h - 0.3 : k2 === 'lot' ? W.plan.get('lot').h - 0.6 : W.plan.get(zn).h - 0.5, kd === 'lot' ? W.plan.get('lot').h - 0.6 : kd === 'bowl' ? 9 : kd === 'tun' ? 4.2 : W.plan.get(W.zoneAt(me.x, me.z)).h - 0.5);
        const e1 = clamp(C.e * (wide ? 0.8 : 1) + C.pitch, 0.04, 1.25), top = Math.asin(clamp((cap - C.ty) / C.w, 0.02, 1)), eW = Math.min(e1, top), clear = (e, D2) => { const c2 = D2 * Math.cos(e), y2 = C.ty + D2 * Math.sin(e); let t = 1; for (let k = -1; k < 2; k++) { const ox = -fz * k * 0.27, oz = fx * k * 0.27; t = Math.min(t, W.sight(me.x + ox, C.ty, me.z + oz, me.x + ox - fx * c2, y2, me.z + oz - fz * c2)); } return t; }, sees = e => clear(e, C.w);   // as wide as he is: a door frame does not cut him in half
        let bE = eW, bT = sees(eW); if (bT < 1) for (let i = 1; i <= 5; i++) { const e = lerp(eW, 0.06, i / 5), t = sees(e); if (t > bT + 0.04) { bT = t; bE = e; } if (t >= 1) break; }
        // his back is to a wall: rather than up against his neck, the camera goes up over him and looks down
        const over = (m0, more) => { if (kd === 'tun' || kd === 'bowl' || kd === 'locker' || ph !== 'walk') return; const hc = W.plan.get(W.zoneAt(me.x, me.z)).h - 0.55; let b0 = Math.min(C.w * bT, m0); for (let e = 0.7; e < 1.26; e += 0.11) { const D2 = Math.min(C.w, (hc - C.ty) / Math.sin(e)), u = D2 * clear(e, D2); if (u > b0 + more) { b0 = u; bT = u / C.w; bE = e; } } };
        if (C.w * bT < 3.2) over(3.2, 0.35);
        else if (kd === 'hall') { const q3 = W.kind(W.zoneAt(me.x - fx * C.w * bT * Math.cos(bE), me.z - fz * C.w * bT * Math.cos(bE))); if (q3 !== 'hall' && q3 !== 'way' && q3 !== 'tun' && q3 !== 'lot') over(2.4, 0); }   // and it does not stay behind in a room he has walked out of
        const L = W.LK; if (kd === 'locker') { const c0 = Math.cos(bE) * C.w; for (let i = 1; i <= 14; i++) { const p = HR.Backstage.into(L.xf, me.x - fx * c0 * i / 14, me.z - fz * c0 * i / 14); if (!(Math.hypot(p[0] - L.lx, p[1] - L.lz) < L.r - 0.12 || p[0] < L.lx - 3 && Math.abs(p[1] - L.lz) < 0.86)) { bT = Math.min(bT, (i - 1) / 14); break; } } }
        // stood back behind a doorway, the wall over the door would hang down across the hall he is looking into: come in closer until it is out of the picture
        let soft = 1; { const r0 = Math.max(0, 6 * W.sight(me.x, 1.35, me.z, me.x + fx * 6, 1.35, me.z + fz * 6) - 0.4), D0 = C.w * bT, e0 = bE, free = (e, D2) => { const c2 = Math.cos(e) * D2, y2 = C.ty + D2 * Math.sin(e); return W.sight(me.x + fx * r0, kd === 'hall' ? 2.9 : 2.15, me.z + fz * r0, me.x - fx * c2, y2, me.z - fz * c2) >= 1; }; let hit = 0; scan: for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { const e = lerp(e0, 0.12, j * 0.4); if (free(e, D0 * (1 - i * 0.09))) { soft = 1 - i * 0.09; bE = e; hit = 1; break scan; } } if (!hit && r0 > 2 && bE < 0.7) over(2.4, 0); }
        if (['lot', 'way', 'hall', 'tun', 'bowl', 'locker'].indexOf(kd) < 0) { const mz = W.zoneAt(me.x, me.z), D0 = C.w * bT, c2 = Math.cos(bE); if (W.zoneAt(me.x - fx * D0 * c2, me.z - fz * D0 * c2) !== mz) { let u = D0; while (u > 0.5 && W.zoneAt(me.x - fx * (u * c2 + 0.25), me.z - fz * (u * c2 + 0.25)) !== mz) u -= 0.15; if (u > 1.9) soft = Math.min(soft, u / D0); } }   // well inside a room, the camera comes in after him
        C.sf = C.sf == null || q.now ? soft : C.sf + (soft - C.sf) * (1 - Math.exp(-dt * (soft < C.sf ? 5 : 2.2)));
        const d = Math.max(1.0, C.w * bT * C.sf - (bT < 1 ? 0.3 : 0)); C.d += (d - C.d) * (d < C.d ? 1 - Math.exp(-dt * 22) : 1 - Math.exp(-dt * 2.6)); C.up += (bE - C.up) * (1 - Math.exp(-dt * (bE < C.up ? 8 : 4)));
        const cp = Math.cos(C.up), sp = Math.sin(C.up), sd = 0.3 * clamp((C.d - 1.2) / 2, 0, 1) * (kd === 'tun' || kd === 'bowl' ? 1 : 0.4), lk = clamp((C.up - 0.15) / 0.35, 0, 1), ah = lerp(1.4, 1.0, lk), yl = lerp(1.62, 1.12, lk);
        cam.position.set(C.tx - fx * C.d * cp - fz * sd, Math.max(0.35, C.ty + lerp(0.35, 0, lk) + sp * C.d), C.tz - fz * C.d * cp + fx * sd);
        // whatever the smoothing did, a wall never ends up between him and the lens
        { const q2 = cam.position, t = W.sight(me.x, C.ty, me.z, q2.x, q2.y, q2.z); if (t < 1) { const kt = Math.max(t * 0.94, Math.min(1, 0.9 / (C.d || 1))); q2.set(lerp(me.x, q2.x, kt), lerp(C.ty, q2.y, kt), lerp(me.z, q2.z, kt)); C.d = Math.max(1, C.d * kt); } }
        W.tilt = ph === 'walk' ? clamp((C.up - 0.6) * 0.8, 0, 0.5) : 0;   // seen from right above, people lean back a touch so they are not squashed flat
        W.near = (ph === 'walk' || ph === 'runout') && kd !== 'bowl' ? (C.d * 0.62) ** 2 : 0;   // nobody stands between the lens and you
        cam.lookAt(C.tx + fx * ah - fz * sd, C.ty - ty + yl, C.tz + fz * ah + fx * sd);
      }

      // ------------------------------------------------------------ everybody who walks the halls
      const walkers = [];
      function walker(m, path, o2) { m.path = path; m.i = 0; m.x = path[0][0]; m.z = path[0][1]; m.cr = (o2 && o2.sp) || 1.25 + rnd() * 0.35; m.wait = (o2 && o2.wait) || 0; m.will = rnd() < (o.home ? 0.85 : 0.2 + fame / 400); Object.assign(m, o2 || {}); walkers.push(m); return m; }
      function walkTick(m, dt) {
        const p = m.path[(m.i + 1) % m.path.length], ax = p[0], az = p[1]; if (m.wait > 0) { m.wait -= dt; m.halt(dt); m.vis = !m.off; if (m.wait <= 0) { m.off = false; m.vis = true; } return; }
        let dx = ax - m.x, dz = az - m.z; const d = Math.hypot(dx, dz), ox = me.x - m.x, oz = me.z - m.z, D = Math.hypot(ox, oz), ahead = (ox * Math.sin(m.h) + oz * Math.cos(m.h)) / (D || 1);
        if (d < 0.35) { m.i = (m.i + 1) % m.path.length; if (p[2]) { m.wait = p[2]; m.off = !!p[3]; m.vis = !p[3]; } return; }
        let sp = m.cr; if (D < 4 && ahead > 0.3) { const px = -dz / d, pz = dx / d, side = (ox * px + oz * pz) > 0 ? -1 : 1, w = clamp((4 - D) / 2.4, 0, 1) * (m.will && !m.done && !m.item && !m.cart ? 0.4 : 0.9); dx = dx / d + px * side * w; dz = dz / d + pz * side * w; if (D < 0.85) sp *= 0.35; } const wx = m.x, wz = m.z; m.go(Math.atan2(dx, dz), sp, dt); if (!W.nav.ok(m.x, m.z) && W.nav.ok(wx, wz)) { if (W.nav.ok(m.x, wz)) m.z = wz; else if (W.nav.ok(wx, m.z)) m.x = wx; else { const l = Math.hypot(ax - wx, az - wz) || 1; m.x = wx + (ax - wx) / l * sp * dt; m.z = wz + (az - wz) / l * sp * dt; } }
        greet(m, D, ahead);
        if (m.cart) { m.cart.position.set(m.x + Math.sin(m.h) * 0.95, 0, m.z + Math.cos(m.h) * 0.95); m.cart.rotation.y = m.h; }
      }
      // two people close the gap, an arm comes up on both sides, the hands meet as they pass
      function greet(m, D, ahead) {
        const fwd = ((m.x - me.x) * Math.sin(me.h) + (m.z - me.z) * Math.cos(me.h)) / (D || 1);
        if (m.will && !m.done && !m.item && !m.cart && D < 3.1 && (ahead > 0.1 || m.pose) && fwd > -0.1 && !me.with) { me.with = m; m.with = me; m.lvl = rnd() < 0.4 ? 3 : 2; if (rnd() < 0.75) say(m, nm(pickR(o.home ? HI : AWAY)), 2); }
        if (me.with === m) { const L = clamp((2.9 - D) / 1.1, 0, 1); me.five = m.five = Math.round(L * m.lvl); if (D < 1.4 && !m.done || (D > 3.3 && !m.done && m.done !== 0)) { if (D < 1.5) { A.slap(0.9); slaps++; spark((me.x + m.x) / 2, m.lvl > 2 ? 1.75 : 1.15, (me.z + m.z) / 2); m.face = 'laugh'; } m.done = 1; m.dt = 0.32; } if (m.done) { m.dt -= 1 / 60; if (m.dt <= 0) { me.with = m.with = null; me.five = m.five = 0; } } }
        else if (!m.will && !m.done && D < 2.6 && ahead > 0.2 && fwd > 0) { m.done = 1; if (rnd() < 0.5) say(m, nm(pickR(o.home ? HI : AWAY)), 1.9); }
      }
      const sparks = []; function spark(x, y, z) { const s = k.glow(scene, '#ffe9a0', 0.5, 0.95, x, y, z); s.renderOrder = 8; sparks.push({ s, t: 0 }); }
      const fiveSide = m => { if (!m.five || !m.with) return; const w = m.with, r = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), sd = (w.x - m.x) * r.x + (w.z - m.z) * r.z; m.five = (m.view === 's' ? 1 : sd > 0 ? -1 : 1) * Math.abs(m.five); };
      function cart(kind) { const Z2 = new Zone('cart', { light: () => [0.92, 0.92, 0.95] }), g = new T.Group(); if (kind === 'case') { Z2.box('flat', 0, 0.16, 0, 0.8, 0.9, 1.1, { c: '#1b1c22', top: '#2a2c36' }); [0.16, 1.02].forEach(y => Z2.box('flat', 0, y, 0, 0.82, 0.05, 1.12, { c: '#c4c8d4' })); } else if (kind === 'towel') { Z2.box('flat', 0, 0.24, 0, 0.72, 0.66, 0.95, { c: '#d8dce4' }); Z2.box('flat', 0, 0.9, 0, 0.62, 0.16, 0.85, { c: '#ffffff' }); } else if (kind === 'boxes') { Z2.box('flat', 0, 0.18, 0, 0.74, 0.06, 1.2, { c: '#8a8e9a' }); [[-0.28, 0.24, 0.56, 0.62], [0.28, 0.24, 0.5, 0.54], [-0.2, 0.86, 0.42, 0.5]].forEach((b, i) => { Z2.box('card', 0, b[1], b[0], 0.66 - i * 0.05, b[2], b[3], { c: i % 2 ? '#e6d4ba' : '#fff4e2' }); }); } else { Z2.box('flat', 0, 0.18, 0, 0.7, 0.05, 1.2, { c: '#8a8e9a' }); for (let i = 0; i < 4; i++) Z2.box('flat', (i % 2 - 0.5) * 0.3, 0.23 + Math.floor(i / 2) * 0.3, 0, 0.28, 0.28, 0.9, { c: i % 2 ? '#c8281e' : '#2f6fd0' }); } [[-0.3, -0.4], [0.3, -0.4], [-0.3, 0.4], [0.3, 0.4]].forEach(p => Z2.box('flat', p[0], 0, p[1], 0.08, 0.17, 0.12, { c: '#0c0c10' })); Z2.box('flat', 0, 0.98, -0.6, 0.7, 0.05, 0.05, { c: '#c4c8d4' }); Z2.bake(W.M, g); W.people.add(g); return g; }

      // the cameraman: a few steps in front of you, facing you, walking backwards, until the end of the tunnel in
      function filmTick(m, dt) {
        m.hs = m.hs == null ? me.h : m.hs + angd(me.h, m.hs) * Math.min(1, dt * (me.spd > 0.4 ? 2.2 : 0.7)); const inn = z => z === 'lot' || z === 'way'; let dd = 2.9; const sx = Math.sin(m.hs), sz = Math.cos(m.hs); let tx = me.x + sx * dd + sz * 0.6, tz = me.z + sz * dd - sx * 0.6;
        // he only has the arrivals: at the arena end of the tunnel in from the garage he steps aside, lets you by and films you walk away
        if (!m.post) { const d = W.plan.doors.find(q => q.a === 'way'), v = W.plan.v, out = (me.x - d.x) * v[0] + (me.z - d.z) * v[1]; if (!inn(W.zoneAt(me.x, me.z)) || out < 5.2) { const w = W.plan.get('way'), hw = Math.min(w.x1 - w.x0, w.z1 - w.z0) / 2, sd = (me.x - d.x) * v[1] - (me.z - d.z) * v[0] > 0 ? -1 : 1; for (let k = 0; k < 8 && !m.post; k++) { const a = (k % 2 ? -sd : sd) * (hw - 1.15), b = 1.5 + Math.floor(k / 2) * 0.6, px = d.x + v[1] * a + v[0] * b, pz = d.z - v[0] * a + v[1] * b; if (W.nav.ok(px, pz)) m.post = [px, pz]; } m.post = m.post || [m.x, m.z]; } }
        if (m.post) { tx = m.post[0]; tz = m.post[1]; if (!m.bye && !inn(W.zoneAt(me.x, me.z))) { m.bye = 1; say(m, 'That’s the shot. Good luck, ' + first + '!', 2.4); } }
        else for (let i = 0; i < 7 && !(W.nav.ok(tx, tz) && W.nav.clear(me.x, me.z, tx, tz)); i++) { dd -= 0.35; const o3 = 0.6 * (1 - i / 7); tx = me.x + sx * dd + sz * o3; tz = me.z + sz * dd - sx * o3; }
        const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz), sp = Math.min(4.6, d * 2.6), v = d > 0.06 ? sp : 0, face = Math.atan2(me.x - m.x, me.z - m.z); m.x += dx / (d || 1) * v * dt; m.z += dz / (d || 1) * v * dt; const mv = m.mv = lerp(m.mv || 0, v, Math.min(1, dt * 8)); resolve(m, 0.26); m.h += angd(face, m.h) * Math.min(1, dt * 8); m.spd = m.gsp = mv < 0.3 ? 0 : mv; const back = (dx * Math.sin(m.h) + dz * Math.cos(m.h)) <= d * 0.2; m.gait = back ? 'back' : null; m.pose = m.spd || m.bye && Math.hypot(me.x - m.x, me.z - m.z) > 9 ? null : { n: 'film', item: 'cam', f: 0, side: null };
      }

      // ------------------------------------------------------------ THE PARTS
      const PH = {};
      const setBowl = (v, s) => { bowl.to = v; bowl.k = s || 0; if (!s) bowl.v = v; };
      // the way to your locker, laid out on the floor in front of you: the next few metres of it, round every corner
      let way = null, wayT = 0;
      function trail(dt) {
        const g = W.goal; wayT -= dt; if (wayT <= 0 || !way) { wayT = 0.2; way = W.nav.path(me.x, me.z, g[0], g[1], 14) || [[me.x, me.z], g]; } const pts = way, at = s => { let l = s, x = me.x, z = me.z; for (let i = 1; i < pts.length; i++) { const dx = pts[i][0] - x, dz = pts[i][1] - z, d = Math.hypot(dx, dz); if (l <= d && d > 0) return [x + dx / d * l, z + dz / d * l, Math.atan2(dx, dz)]; l -= d; x = pts[i][0]; z = pts[i][1]; } return null; }, N = chev.length, gap = 0.95;
        chev.forEach((m, i) => { const s = 1.0 + ((i + time * 1.25) % N) * gap, p = at(s); m.visible = !!p; if (!p) return; m.position.set(p[0], 0.024, p[1]); m.rotation.y = p[2] + Math.PI; m.material.opacity = 0.9 * smooth((s - 0.9) / 0.9) * (1 - smooth((s - gap * N + 1.0) / 1.6)); });
        return at(6.5) || at(3) || [g[0], g[1]];
      }
      const noTrail = () => { chev.forEach(m => { m.visible = false; }); arrow.classList.remove('on'); bigArrow.visible = false; };
      function point(x, y, z) {   // the arrow on the edge of the screen when it is out of view
        const v = new T.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse), p = project(x, y, z), w = root.clientWidth, h = root.clientHeight, out = v.z > -0.2 || p.x < 34 || p.x > w - 34 || p.y < 60 || p.y > h - 60; arrow.classList.toggle('on', out); if (!out) return; let ax = v.x, ay = v.z > 0 ? -Math.abs(v.z) * 0.4 : v.y * 0.6; const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l; const kx = (w / 2 - 42) / Math.max(0.001, Math.abs(ax)), ky = (h * 0.3) / Math.max(0.001, Math.abs(ay)), q = Math.min(kx, ky); arrow.style.left = (w / 2 + ax * q) + 'px'; arrow.style.top = (h * 0.48 - ay * q) + 'px'; arrow.style.transform = `rotate(${Math.atan2(ax, ay)}rad)`;
      }
      const idler = (m, n, r, q) => { m.pose = Object.assign({ n, r: r || 0.7 }, q); return m; };
      const faceTo = (m, x, z) => { m.h = Math.atan2(x - m.x, z - m.z); return m; };

      // ================================================ 1. in from the parking lot, the tunnel, your locker
      PH.walk = {
        fadeIn: 0.9,
        enter() {
          clear(); setBowl(1.75); bowl.men = null; crowd.fill = 0.006; crowd.cheer = crowd.to = 0; slaps = 0; this.st = 'rec'; this.told = 0; this.seen = {}; this.adapt = 0; W.show(); W.glare.set(1, 0);
          const h0 = this.h0 = W.start.h; this.f = [Math.sin(h0), Math.cos(h0)];
          me = new Man(W, { look: fitMe, kit, x: W.start.x, z: W.start.z, h: h0, nearOK: 0.9, always: 1 }); me.spd = 0; C.yaw = h0; C.pitch = 0; C.free = false; C.w = null; C.tx = me.x; C.tz = me.z;
          this.film = new Man(W, { look: S.randomLook(77, { heightIn: 72, hair: 'buzz' }), kit: { primary: '#1b1c24', secondary: '#fff' }, cap: '#15171f', item: 'cam', nearOK: 0.3, x: me.x + this.f[0] * 3, z: me.z + this.f[1] * 3, h: h0 + Math.PI }); this.film.look = S.normLook(Object.assign({}, S.randomLook(77, { heightIn: 72 }), { headband: null, casual: staffKit.crew })); this.film.vis = false;
          this.people(); this.room();
          capt.firstChild.textContent = String(me0.name || '').toUpperCase(); capt.lastChild.textContent = ('#' + num + '  ·  ' + (me0.pos || '') + '  ·  ' + (o.home ? 'HOME VS ' + (o.opp.name || '') : 'AT ' + (o.opp.city || ''))).toUpperCase(); rec.classList.add('on'); after(0.7, () => capt.classList.add('on')); after(4.0, () => capt.classList.remove('on'));
          hands(false); task(null); A.far(210, 0.1); A.crowd(0.05, 1); A.music(0.05, 2); if (o.Snd && !o.fast) A.click();
        },
        // the staff of a building that opens its doors in an hour: how many depends on the size of the place, where they go on its floor plan
        people() {
          const P = W.plan, N = W.nav, g = P.g, BS = HR.Backstage, r2 = rng(hash('crew' + P.id + (o.seed || 0))), way = P.get('way'), pick2 = a => a[Math.floor(r2() * a.length)], turnTo = (m, x, z) => faceTo(m, x, z);
          // where people have a reason to be: outside every door, inside the working rooms, the far ends of the halls, the lot
          const poi = []; P.doors.forEach(d => { if (d.room) { poi.push([d.x - d.n[0] * 1.8, d.z - d.n[1] * 1.8]); if (['bay', 'store', 'train', 'cater', 'gym'].indexOf(d.room) >= 0) poi.push([d.x + d.n[0] * 1.6, d.z + d.n[1] * 1.6, 1]); } else if (d.a === 'tun') { poi.push([d.x, d.z + 2.2]); poi.push([0.7, d.z - 9]); } else if (d.b === 'way') poi.push([d.x + P.v[0] * 5, d.z + P.v[1] * 5]); });
          P.spaces.filter(q => q.kind === 'hall').forEach(q => { const x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2, a = q.ax === 'x' ? [q.x1 - q.x0, 0] : [0, q.z1 - q.z0]; [-0.36, -0.12, 0.12, 0.36].forEach(k => poi.push([x + a[0] * k, z + a[1] * k])); }); const ok = poi.filter(q => N.ok(q[0], q[1]) && isFinite(N.dist(q[0], q[1], W.goal[0], W.goal[1])));
          const trip = (a, lo, hi) => { const c2 = ok.map(b => [b, N.dist(a[0], a[1], b[0], b[1])]).filter(e => e[1] > lo && e[1] < hi); return c2.length ? pick2(c2)[0] : null; }, off = r2() < 0.5 ? 1 : -1;
          const legs = (a, b) => { const l = N.path(a[0], a[1], b[0], b[1]); if (!l) return null; return l.map((q, i) => { if (i === 0 || i === l.length - 1) return q.slice(); const u = l[i - 1], v = l[i + 1], dx = v[0] - u[0], dz = v[1] - u[1], d = Math.hypot(dx, dz) || 1, x = q[0] - dz / d * 0.6 * off, z = q[1] + dx / d * 0.6 * off; return N.ok(x, z) ? [x, z] : q.slice(); }); };
          const send = (m, q, far) => { const a = pick2(ok), b = trip(a, far ? 18 : 9, far ? 70 : 36); if (!b) { m.drop(); return null; } const l = legs(a, b); if (!l) { m.drop(); return null; } const e = l[l.length - 1]; e[2] = 1.5 + r2() * 5; const back = l.slice(1, -1).reverse().map(p => [p[0], p[1]]); l[0] = [l[0][0], l[0][1], 1 + r2() * 4]; const path = l.concat(back), k = Math.floor(r2() * path.length), roll = path.slice(k).concat(path.slice(0, k)).map(p => p.slice()); return walker(m, roll, q); };
          const J = ['polo', 'usher', 'polo', 'crew', 'team', 'usher', 'clean', 'polo', 'train', 'crew', 'usher', 'polo', 'team', 'crew', 'polo', 'usher']; for (let i = 0; i < [8, 11, 15][g]; i++) { const jb = J[i % J.length], cl = i % 5 === 4 ? { item: i % 2 ? 'clip' : 'phone' } : {}; if (i % 6 === 5) send(suit(i), Object.assign({ sp: 1.1 }, cl)); else send(staff(3 + i, jb), Object.assign({ sp: 1.1 + r2() * 0.5 }, cl)); }
          ['case', 'towel', 'drinks', 'case', 'boxes'].slice(0, [2, 3, 5][g]).forEach((k2, i) => { const m = send(staff(40 + i, i % 2 ? 'clean' : 'crew'), { sp: 1.0 + r2() * 0.25 }, 1); if (m) m.cart = cart(k2); });
          // standing about: security in a row by the wall, two talking, somebody on the phone, somebody counting boxes
          const spots = W.stands.slice().sort(() => r2() - 0.5); let n = 0; this.pair = [];
          spots.slice(0, [5, 8, 12][g]).forEach((q, i) => { const fx = Math.sin(q.h), fz = Math.cos(q.h), t = i % 5; if (t === 0 || t === 3) { const a = staff(60 + i, t ? 'crew' : 'usher', { x: q.x + fz * 0.42, z: q.z - fx * 0.42 }), b = t ? suit(8 + i, { x: q.x - fz * 0.46 + fx * 0.25, z: q.z + fx * 0.46 + fz * 0.25 }) : staff(80 + i, 'polo', { x: q.x - fz * 0.42, z: q.z + fx * 0.42 }); a.h = Math.atan2(b.x - a.x + fx * 1.2, b.z - a.z + fz * 1.2); b.h = Math.atan2(a.x - b.x + fx * 1.2, a.z - b.z + fz * 1.2); idler(a, 'talk', 1.1); idler(b, 'listen', 0.6); if (!t) this.pair.push(a, b); if (n++ < 2 && t) { const c2 = staff(90 + i, 'crew', { x: q.x + fx * 1.25, z: q.z + fz * 1.25, cap: '#17181f' }); c2.h = q.h + Math.PI; idler(c2, 'listen', 0.5); } } else if (t === 1) { const m = suit(3 + i, { x: q.x, z: q.z, h: q.h }); idler(m, 'phone', 0.5, { item: 'phone' }); } else if (t === 2) { const m = staff(70 + i, 'crew', { x: q.x, z: q.z, h: q.h, cap: '#17181f' }); idler(m, 'guard', 0.4); } else { const m = staff(75 + i, 'polo', { x: q.x, z: q.z, h: q.h }); idler(m, 'clip', 0.6, { item: 'clip' }); } });
          // the way in: a man waving you through, security at the desk
          const D = P.doors.find(d => d.a === 'lot'), v = P.v, lx = [v[1], -v[0]], L2 = (a, b) => [D.x + lx[0] * a + v[0] * b, D.z + lx[1] * a + v[1] * b]; let q = L2(-2.6, 5.2); const vest = idler(turnTo(staff(2, 'vest', { x: q[0], z: q[1] }), W.start.x, W.start.z), 'wave', 2.4); vest.greeter = 2; this.vest = vest; after(2.6, () => say(vest, nm(o.home ? 'Welcome home, {n}!' : 'Players this way!'), 2.6));
          const dk2 = W.desk; idler(turnTo(staff(1, 'crew', { x: dk2.at[0], z: dk2.at[1], cap: '#17181f' }), dk2.to[0], dk2.to[1]), 'guard', 0.4).greeter = 1;
          // the ones who wait behind the rail at the foot of the ramp for the players to pull in. More of them the more people know your name
          const nf = Math.round((o.home ? 3 : 1) + (o.home ? 7 : 4) * fame / 100); this.gate2 = []; for (let i = 0; i < nf; i++) { const sd = i % 2 ? 1 : -1; q = L2(sd * (5.4 + Math.floor(i / 2) * 0.95), W.lotZ - 1.75 + (i % 3) * 0.3); const l = S.randomLook(520 + i * 7, { heightIn: 65 + i * 3 % 10 }); l.headband = null; if (i % 3 !== 2) l.casual = { tee: o.home || i % 2 ? host.primary : o.my.primary, print: host.secondary, pants: '#3d5f95' }; const m = turnTo(new Man(W, { look: l, kit: { primary: host.primary, secondary: host.secondary, number: num }, x: q[0], z: q[1] }), W.start.x, W.start.z); m.pose = { n: i % 4 === 3 ? 'film' : 'hype', r: 2.4 + r2(), item: i % 4 === 3 ? 'phone' : '' }; this.gate2.push(m); } if (nf > 2) { after(1.0, () => say(this.gate2[2], '#' + num + '!!!', 2)); }
          // the dark tunnel: suits on their phones, a floor manager, security where the light starts
          [[suit(1, { x: -1.45, z: BS.MOUTH + 7.4 }), 'phone', 'phone'], [suit(2, { x: -1.5, z: BS.MOUTH + 5.2 }), 'phone', 'phone'], [staff(31, 'usher', { x: 1.72, z: BS.MOUTH + 4.4 }), 'guard']].forEach(e => idler(faceTo(e[0], 0, e[0].z + 1.4), e[1], 0.5, { item: e[2] }));
          this.sec = idler(faceTo(staff(16, 'crew', { x: 1.5, z: -57.7, cap: '#17181f' }), 0, -50), 'guard', 0.4); this.sec2 = idler(faceTo(staff(20, 'usher', { x: -4.6, z: -57.7 }), 0, -50), 'listen', 0.5);
          this.sweep = idler(staff(17, 'clean', { x: -5, z: CZ + 8 }), 'broom', 2); this.sweep.x0 = -5; const tv = idler(faceTo(staff(18, 'crew', { x: 8.9, z: CZ + 6, cap: '#17181f' }), 0, CZ), 'film', 1, { item: 'cam' }); tv.keep = 1; const bk = idler(faceTo(staff(19, 'team', { x: 6.2, z: CZ + 14.6 }), 0, CZ + 8), 'clip', 0.5, { item: 'clip' }); bk.keep = 1;
          // three fans who got in early
          this.fans = [[-3.3, 0], [-4.2, 0], [3.6, 0]].map((p, i) => { const l = S.randomLook(500 + i * 7, { heightIn: 66 + i * 2 }); l.headband = null; if (i !== 1) l.casual = { tee: o.my.primary, print: o.my.secondary, pants: '#3d5f95' }; const f = new Man(W, { look: l, kit: { primary: o.my.primary, secondary: o.my.secondary, number: num }, x: p[0], z: VOM + 0.42, y: 1.0, floorY: 1.0 }); f.pose = { n: 'sit', r: 0.6 }; f.seat = 1; faceTo(f, 0, -70); return f; });
        },
        // the team: on their phones, talking, one pulling on his uniform, one ready and bouncing
        room() {
          this.mates = []; const L = W.lock, mine = L.findIndex(l => l.me); let act = 0;
          L.forEach((l, i) => {
            if (l.me) return; const st = street(l.p.look, i), jersey2 = Object.assign({}, o.kit, { number: l.p.number }), m = new Man(W, { look: st, kit: jersey2, x: l.seat[0], z: l.seat[1], h: Math.atan2(l.nx, l.nz) }), kd = ['phone', 'talk', 'listen', 'change', 'phone', 'ready', 'lace', 'change', 'talk', 'listen', 'phone', 'ready'][act++ % 12];
            m.kd = kd; m.st = st; m.raw = l.p.look; m.p = l.p; m.lk2 = l; if (kd === 'phone') { m.seat = 1; m.y = 0.02; m.pose = { n: 'sphone', r: 0.35, item: 'phone' }; } else if (kd === 'lace') { m.setLook(l.p.look, jersey2); m.seat = 1; m.pose = { n: 'lace', r: 0.9 }; } else if (kd === 'talk' || kd === 'listen') { m.x = l.stand[0] - l.nx * 0.2; m.z = l.stand[1] - l.nz * 0.2; m.pose = { n: kd === 'talk' ? 'talk' : 'listen', r: kd === 'talk' ? 1.2 : 0.7 }; } else { m.x = l.stand[0] - l.nx * 0.1; m.z = l.stand[1] - l.nz * 0.1; if (kd === 'ready') { m.setLook(l.p.look, jersey2); m.pose = { n: 'bounce', r: 3 }; } else { m.tm = i * 1.7 % 6; m.pose = { n: 'bounce', r: 0.8 }; m.stage = -1; } }
            this.mates.push(m);
          });
          for (let i = 0; i < this.mates.length - 1; i++) if (this.mates[i].kd === 'talk' && this.mates[i + 1].kd === 'listen') { const a = this.mates[i], b = this.mates[i + 1]; a.x += (b.x - a.x) * 0.16; a.z += (b.z - a.z) * 0.16; b.x += (a.x - b.x) * 0.16; b.z += (a.z - b.z) * 0.16; const mx = (a.x + b.x) / 2 + (W.LK.x - a.x) * 0.5, mz = (a.z + b.z) / 2 + (W.LK.z - a.z) * 0.5; faceTo(a, (b.x + mx) / 2, (b.z + mz) / 2); faceTo(b, (a.x + mx) / 2, (a.z + mz) / 2); }
          const cp = W.LK.out(W.LK.lx - 2.5, W.LK.lz + 2.95), co = faceTo(suit(5, { x: cp[0], z: cp[1] }), W.LK.x, W.LK.z); idler(co, 'clip', 0.5, { item: 'clip' }); this.coach = co; this.mine = L[mine];
        },
        // casual top off, bare chest, uniform on
        dress(m, dt) {
          m.tm += dt; const t = m.tm % 11.5, sg = t < 3 ? 0 : t < 4 ? 1 : t < 6 ? 2 : t < 7 ? 3 : 4; if (sg === m.stage) return; m.stage = sg; const c = m.st.casual || {}, skin = S.SKINS ? S.SKINS[m.look.skin] : null, sk2 = skinOf(m.raw), bare = pants => ({ fit: Object.assign({ top: 'tank', c1: sk2, c2: sk2, acc: sk2, num: '', shoes: rgbN(m.raw.shoes || '#ffffff'), sole: 0xffffff, shoeAcc: 0xb8b8c0, sock: 0xffffff, stripe: 0xffffff }, pants) }); void skin;
          const street0 = { botC: rgbN(c.pants || '#22232b'), pants: 1, track: c.track ? 1 : 0, ptex: c.ptex, p2: c.p2, p3: c.p3, pbag: c.pbag }, plain = Object.assign({}, m.raw); delete plain.casual; delete plain.jewel;
          if (sg === 0) { m.setLook(m.st, Object.assign({}, o.kit, { number: m.p.number })); m.pose = { n: 'bounce', r: 0.7 }; } else if (sg === 1) { m.setLook(plain, bare(street0)); m.cloth = c.tee || '#8a8f9c'; m.pose = { n: 'over', r: 2.4, item: 'shirt' }; } else if (sg === 2) { m.setLook(plain, bare(street0)); m.pose = { n: 'bounce', r: 0.8 }; } else if (sg === 3) { m.setLook(plain, bare({ botC: rgbN(o.kit.primary), c2: rgbN(o.kit.secondary) })); m.look = Object.assign({}, m.look); m.cloth = o.kit.primary; m.pose = { n: 'over', r: 2.4, item: 'shirt' }; } else { m.setLook(plain, Object.assign({}, o.kit, { number: m.p.number })); m.pose = { n: 'bounce', r: 3.2 }; }
        },
        tick(dt) {
          const F = this.film;
          walkers.forEach(m => walkTick(m, dt)); this.mates.forEach(m => { if (m.kd === 'change') this.dress(m, dt); });
          if (this.sweep) { const s = this.sweep; s.z = CZ + 8 - ((time * 0.35) % 9); s.x = -5 + Math.sin(time * 0.5) * 0.4; s.h = Math.PI; }
          const mine = this.mine, dMine = Math.hypot(me.x - mine.stand[0], me.z - mine.stand[1]), zn = W.zoneAt(me.x, me.z);
          const f = this.f, rt = [-f[1], f[0]], bw = W.kind(zn) === 'bowl';
          if (this.st === 'rec') {   // what the cameraman sees: you, walking in
            F.vis = false; me.go(this.h0 + Math.sin(time * 0.5) * 0.04, 1.55, dt); steps(me, dt); const ah = 2.5 + Math.min(1.1, time * 0.12), sd = 0.35 + Math.sin(time * 1.1) * 0.05, bob = Math.sin(time * 5.4) * 0.018; cam.position.set(me.x + f[0] * ah - rt[0] * sd, 1.36 + bob + Math.max(0, 0.5 - time * 0.2) * -0.9, me.z + f[1] * ah - rt[1] * sd); cam.lookAt(me.x, me.tall * lerp(0.42, 0.62, smooth(time / 3)) + bob, me.z); cam.rotateZ(Math.sin(time * 0.9) * 0.012);
            const s = Math.floor(time), f2 = Math.floor((time - s) * 30); rec.lastChild.textContent = '00:0' + s + ':' + String(f2).padStart(2, '0'); if (time > 4.4) { this.st = 'swing'; this.t1 = time; rec.classList.remove('on'); F.vis = true; F.x = cam.position.x; F.z = cam.position.z; F.hs = this.h0; F.h = this.h0 + Math.PI; C.tx = me.x; C.tz = me.z; C.w = null; }
          } else if (this.st === 'swing') {   // round you and up
            me.go(this.h0, 1.5, dt); steps(me, dt); filmTick(F, dt); C.yaw = this.h0; follow(dt); const u = smooth((time - this.t1) / 1.7), q = cam.position.clone(), r = lerp(2.8, Math.hypot(q.x - me.x, q.z - me.z), u), a = this.h0 + Math.PI * u; cam.position.set(me.x + Math.sin(a) * r, lerp(1.36, q.y, u * u), me.z + Math.cos(a) * r); cam.lookAt(me.x + f[0] * u, lerp(me.tall * 0.62, 1.12, u), me.z + f[1] * u);
            if (u >= 1) { this.st = 'free'; C.free = true; hands(true); stickHome(); task('Head to the locker room', 'GAME DAY'); this.t2 = time; }
          } else {
            drive(dt, { lock: m => { if (m.z < -57.55) { m.z = -57.55; this.stop = (this.stop || 0) + dt; } m.x = bw ? clamp(m.x, m.z < VOM ? -7 : -1.4, m.z < VOM ? 7 : 1.4) : m.x; [this.sec, this.sec2].forEach(s => { const dx = m.x - s.x, dz = m.z - s.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 0.01) { m.x = s.x + dx / d * 0.6; m.z = Math.max(-57.55, s.z + dz / d * 0.6); } }); } }); filmTick(F, dt); follow(dt); W.glare.set(clamp((cam.position.z + 45.2) / 10, 0, 1), time);
            if (time - this.t2 > 1.2 && time - this.t2 < 1.25 && !this.told) { this.told = 1; shout('', 'LEFT THUMB WALKS  ·  DRAG TO LOOK', 3); }
            walkers.forEach(m => push(m)); [F].forEach(m => push(m, 0.5));
            // where the arrow points
            const inL = zn === 'locker', deep2 = inL && Math.hypot(me.x - W.LK.x, me.z - W.LK.z) < 4.4, rm = W.plan.get(zn) && W.plan.get(zn).room && !inL, bob = Math.sin(time * 4) * 0.07; if (!bw) { const n = trail(dt); if (time - this.t2 > 2 && !rm) point(n[0], 1.0, n[1]); else arrow.classList.remove('on'); } else noTrail();
            const tx = deep2 ? mine.x + mine.nx * 0.75 : W.lockDoor.x, tz = deep2 ? mine.z + mine.nz * 0.75 : W.lockDoor.z; bigArrow.visible = deep2 || !inL && !rm && !!W.seen.locker; bigArrow.position.set(tx, (deep2 ? 2.55 : W.lockDoor.y) + bob, tz); bigArrow.rotation.y = Math.atan2(cam.position.x - tx, cam.position.z - tz);
            if (deep2 && !this.seen.in) { this.seen.in = 1; task('Your locker. Suit up', 'LOCKER ROOM'); const m = pickR(this.mates); after(0.5, () => say(m, pickR(['There he is!', nm('{n}! Let’s work.'), 'Took you long enough.', 'Look at this fit!']), 2.4)); } else if (!inL && this.seen.in) { this.seen.in = 0; task('Head to the locker room', 'GAME DAY'); }
            if (dMine < 1.9 && inL) button('SUIT UP', 1, () => this.suit()); else button(null);
            // rooms along the way
            if (rm && this.inR !== zn) { const d = W.plan.doors.find(q => q.room === zn); if ((me.x - d.x) * d.n[0] + (me.z - d.z) * d.n[1] > 0.8) { this.inR = zn; const T2 = { press: ['INTERVIEW ROOM', 'YOU’LL BE UP HERE AFTER THE GAME'], lounge: ['PLAYERS LOUNGE', 'NOBODY’S SITTING TONIGHT'], train: ['TRAINING ROOM', 'TAPE, ICE, READY'], gym: ['WEIGHT ROOM', 'THE WORK HAPPENS HERE'], bay: ['RECEIVING', 'WATCH THE FORKLIFT'], store: ['EQUIPMENT ROOM', 'EVERY JERSEY, WASHED AND HUNG'], cater: ['CATERING', 'THE CREW EATS BEFORE DOORS'] }[zn]; if (T2) shout(T2[0], T2[1], 2.4); } } else if (!rm) this.inR = null;
            if (W.kind(zn) === 'hall' && !this.seen.hall) { this.seen.hall = 1; shout(String(host.city || '').toUpperCase(), 'BACK OF HOUSE  ·  DOORS OPEN IN AN HOUR', 2.6); }
            // out of the tunnel: the lights hit you, then your eyes catch up
            if (bw && me.z < -50) { if (!this.seen.bowl) { this.seen.bowl = 1; shout(String(o.home ? 'YOUR HOUSE' : 'THEIR HOUSE'), String(host.city || '').toUpperCase() + ' ' + String(host.name || '').toUpperCase(), 2.8); A.far(900, 2); setBowl(1.0, 0.55); this.fans.forEach((f, i) => after(0.7 + i * 0.35, () => { f.seat = 0; f.pose = { n: 'hype', r: 3.2 }; faceTo(f, me.x, me.z); say(f, pickR(o.home || fame > 60 ? ['YOOO IT’S ' + last.toUpperCase() + '!!', 'OVER HERE!', '#' + num + '!!!', 'WE LOVE YOU!'] : ['Who’s that?', 'You’re going DOWN tonight!', 'BOOO!']), 2.6); })); A.roar(0.05); } } else if (!bw && this.seen.bowl && me.z > -44) { this.seen.bowl = 0; setBowl(1.75, 0.5); A.far(260, 1.4); this.fans.forEach(f => { f.seat = 1; f.pose = { n: 'sit', r: 0.6 }; }); }
            if (me.z < -57.4 && (!this.gate || time - this.gate > 3.4)) { this.gate = time; shout('YOU GOTTA GET READY', 'THE LOCKER ROOM IS BACK UP THE TUNNEL', 2.4); say(this.sec, nm(o.home ? 'Not yet, {n}. Go get dressed.' : 'Floor opens for warm-ups.'), 2.6); if (o.Snd) o.Snd.play('bad'); }
            if (zn === 'locker' && Math.random() < dt * 0.28) say(pickR(this.mates.filter(m => m.kd !== 'lace')), pickR(ROOM), 2.2); if (this.vest) { const d = Math.hypot(me.x - this.vest.x, me.z - this.vest.z); if (d > 5) this.vest.pose.n = 'guard'; }
            [this.vest].concat(this.pair).forEach(m => { if (!m || m.done) return; const ox = me.x - m.x, oz = me.z - m.z, D = Math.hypot(ox, oz); if (o.home) { m.will = 1; if (D < 2.4) greet(m, D, 1); } });
            // the song gets louder toward the floor
            this.aT = (this.aT || 0) - dt; if (this.aT <= 0) { this.aT = 0.4; const dd = W.nav.dist(me.x, me.z, 0, -45), near = bw ? 1 : clamp(1 - (isFinite(dd) ? dd : 60) / 62, 0, 1); A.music(zn === 'locker' ? 0.12 : 0.05 + near * near * 0.24, 0.4); if (!bw) A.far(zn === 'locker' ? 700 : 190 + near * 260, 0.4); }
          }
        },
        tap(p) { if (this.st !== 'free' || !p) return; const m = this.mine, d = Math.hypot(me.x - m.x, me.z - m.z); if (d > 6 || W.zoneAt(me.x, me.z) !== 'locker') return; const q = project(m.x, 1.3, m.z); if (q.on && Math.abs(p[0] - q.x) < 90 && Math.abs(p[1] - q.y) < 150) this.suit(); },
        suit() { if (busy) return; button(null); A.click(); if (o.Snd) o.Snd.play('coin'); noTrail(); cut('runout'); },
        leave() { noTrail(); hands(false); walkers.forEach(m => { if (m.cart) { W.people.remove(m.cart); m.cart.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); }); } }); }
      };
      const skinOf = l => { const s = S.SKINS && S.SKINS[clamp(l.skin | 0, 0, 5)]; return s == null ? 0x8a5a3a : Array.isArray(s) ? rgbN(s[0]) : rgbN(s); };
      function push(m, r) { r = r || 0.52; const dx = m.x - me.x, dz = m.z - me.z, d = Math.hypot(dx, dz); if (d < r && d > 0.001) { const q = (r - d) * 0.6; m.x += dx / d * q; m.z += dz / d * q; } }

      // ================================================ 2. the mouth of the tunnel, in your warm-ups
      PH.runout = {
        fadeIn: 1.2,
        enter() {
          clear(); W.show(); W.glare.set(1, 0); setBowl(1.6); crowd.fill = o.home ? 0.93 : 0.9; crowd.cheer = 0.05; crowd.to = 0.1 + love * 0.2; slaps = 0; this.gone = 0; this.big = 0; W.boardDraw(boardVs); W.ribbonDraw([String(host.city).toUpperCase(), 'MAKE NOISE', String(host.name).toUpperCase(), 'LET’S GO']);
          me = new Man(W, { look: warm(me0.look, num), kit, x: 0, z: -35.4, h: Math.PI, nearOK: 0.8, always: 1 }); C.yaw = Math.PI; C.pitch = 0; C.w = null; C.tx = me.x; C.tz = me.z; C.free = true; hands(true); stickHome();
          // teammates: some already gone, the rest come past you
          this.run = mates.slice(0, 8).map((p, i) => { const m = new Man(W, { look: warm(p.look, p.number), kit: Object.assign({}, o.kit, { number: p.number }), x: (i % 2 ? 1 : -1) * (0.95 + (i % 3) * 0.12), z: i < 3 ? -42 - i * 3.1 : W.plan.ZT - 1.5 + (i - 3) * 0.2, h: Math.PI }); m.at = i < 3 ? 0 : 0.2 + (i - 3) * 1.15; m.sp0 = 3.7 + (i % 3) * 0.4; m.vis = i < 3; m.i = i; return m; });
          // along the way: suits on their phones, staff clapping, security
          const L = [[suit(1, { x: -1.5, z: -38.6 }), 'phone', 'phone'], [suit(2, { x: -1.55, z: -40.8 }), 'phone', 'phone'], [staff(4, 'usher', { x: 1.74, z: -37.6 }), 'clap'], [staff(16, 'crew', { x: 1.74, z: -40.2, cap: '#17181f' }), 'guard'], [staff(5, 'team', { x: 1.74, z: -42.0 }), 'clap'], [staff(7, 'team', { x: -1.62, z: -43.6 }), 'clap'], [staff(9, 'team', { x: -2.38, z: -48.6 }), 'clap'], [suit(3, { x: 2.4, z: -50.2 }), 'clap'], [staff(18, 'crew', { x: -2.38, z: -52.8, cap: '#17181f' }), 'film', 'cam'], [staff(21, 'usher', { x: 2.4, z: -54.6 }), 'guard']]; L.forEach(e => { idler(faceTo(e[0], 0, e[0].z + 1.2), e[1], e[1] === 'clap' ? 5 : 0.6, { item: e[2] }); });
          // the fans on the rail: hands out over it
          this.rail = []; [-1, 1].forEach(s => { for (let i = 0; i < 9; i++) { const row = Math.floor(i * 0.75), z = VOM + 0.45 + i * 0.72, y = 1.0 + Math.floor((z - VOM) / ROW.d) * ROW.h, l = S.randomLook(600 + i * 11 + (s > 0 ? 50 : 0), { heightIn: 66 + i % 5 }), f = new Man(W, { look: l, kit: { primary: host.primary, secondary: host.secondary, number: o.home ? num : (i * 7) % 40 }, x: s * 2.78, z, y, floorY: y }); f.look.headband = null; if (i % 3 === 1) f.look = S.normLook(Object.assign({}, l, { headband: null, casual: { tee: host.primary, print: host.secondary, pants: '#3d5f95' } })); f.s = s; f.h = s > 0 ? -Math.PI / 2 : Math.PI / 2; f.on = rnd() < (o.home ? 0.55 + love * 0.45 : love * 0.9); f.pose = { n: f.on ? 'reach' : o.home ? 'clap' : 'boo', r: 2.6 + rnd() * 2, flip: -s }; f.ph0 = rnd(); f.noBlob = 1; this.rail.push(f); } });
          A.far(330, 0.2); A.music(0.62, 0.8); A.crowd(0.5, 0.8); task('Run out', 'WARM-UPS'); after(1.6, () => say(this.run[3], pickR(['LET’S GO!', 'Right behind me!', 'Our house tonight!'].slice(0, o.home ? 3 : 2)), 1.8)); after(4.5, () => { if (me.z > -40) shout('', 'PUSH UP TO JOG OUT', 3); });
        },
        tick(dt) {
          drive(dt, { max: 4.2, keep: 1, lock: m => { m.x = clamp(m.x, -1.3, m.z > -45.5 ? 1.0 : 1.3); m.z = Math.min(m.z, -34.4); } });
          this.run.forEach(m => { if (time < m.at) return; m.vis = m.z > CZ + 5; const out = m.z < -57.5, dir = out ? Math.atan2((m.i % 2 ? 6 : -6) - m.x, -7) : Math.PI + clamp(((m.i % 2 ? 0.8 : -0.8) - m.x) * -0.5, -0.4, 0.4); if (m.z > me.z && m.z - me.z < 1.6 && Math.abs(m.x - me.x) < 0.75) m.x += (m.x >= me.x ? 1 : -1) * dt * 1.6; m.x = clamp(m.x, out ? -8 : -1.6, out ? 8 : 1.6); if (m.vis) m.go(dir, m.sp0, dt); });
          const u = clamp((-41 - me.z) / 14, 0, 1); follow(dt, { dist: 4.0, up: 0.13 }); W.glare.set(clamp((cam.position.z + 45.4) / 10.5, 0, 1), time);
          this.aT = (this.aT || 0) - dt; if (this.aT <= 0) { this.aT = 0.15; A.far(330 * Math.pow(30, u), 0.18); A.crowd(0.45 + (0.3 + love * 0.45) * u, 0.2); A.music(0.6 + 0.12 * u, 0.2); } crowd.to = lerp(0.1 + love * 0.2, 0.14 + love * 0.72, u); setBowlSoft(lerp(1.7, 1.04, smooth(u * 1.15)), dt);
          if (me.z < -47.4 && !this.big) { this.big = 1; if (love > 0.3) A.roar(0.25 + love * 0.6); else { A.boo(1); } task(null); }
          // hands: whoever you pass within reach of gets one
          let near = null, nd = 9; this.rail.forEach(f => { const d = Math.abs(f.z - me.z); if (f.on && d < 1.6) { const a = Math.abs(me.x - f.s * 1.3) + d * 0.6; if (a < nd) { nd = a; near = f; } } f.y = f.floorY + (f.on ? Math.abs(Math.sin(time * 5 + f.ph0 * 9)) * 0.05 * (0.4 + love) : 0); });
          me.with = near && near.s * me.x > 0.25 ? near : null; me.five = me.with ? 3 : 0; if (me.with && Math.abs(near.z - me.z) < 0.4 && !near.hit) { near.hit = 1; slaps++; A.slap(0.55); spark(me.x + near.s * 0.62, 1.95, near.z); near.pose = { n: 'hype', r: 4 }; }
          if (me.z < -57.4) { if (!this.out) { this.out = 1; shout(o.home ? 'LET’S GET TO WORK' : 'QUIET THEM DOWN', '', 1.4); cut('shoot', 1); } }
        },
        leave() { hands(false); this.out = 0; }
      };
      function setBowlSoft(v, dt) { bowl.k = 0; bowl.to = v; bowl.v += (v - bowl.v) * Math.min(1, dt * 1.7); }

      // ================================================ 3. the shootaround (for fun: none of it counts)
      const RIMY = 3.05;
      function ball() { const c = S.ball(), m = new T.Mesh(QUAD_(), new T.MeshBasicMaterial({ map: stillTex(c), alphaTest: 0.5 })); m.scale.set(0.29, 0.29, 1); m.renderOrder = 5; W.people.add(m); const sh = new T.Mesh(QUAD2(), new T.MeshBasicMaterial({ map: BLOB, transparent: true, opacity: 0.35, depthWrite: false })); sh.renderOrder = 3; W.people.add(sh); return { m, sh, st: 'held', t: 0, p: new T.Vector3(), v: new T.Vector3(), a: new T.Vector3(), b: new T.Vector3() }; }
      function fly(B, from, to, T0, hgt, st) { B.a.copy(from); B.b.copy(to); B.T = T0; B.h = hgt; B.t = 0; B.st = st; }
      function ballTick(B, dt, owner, rim) {
        B.t += dt; const p = B.p;
        if (B.st === 'held') { B.m.visible = B.sh.visible = false; return; } B.m.visible = B.sh.visible = true;
        if (B.st === 'shot' || B.st === 'pass') { const u = clamp(B.t / B.T, 0, 1); p.lerpVectors(B.a, B.b, u); p.y += 4 * B.h * u * (1 - u); if (B.st === 'pass') { B.b.set(owner.x, 1.2, owner.z); if (u >= 1) { B.st = 'held'; owner.has = 1; owner.ball = 1; if (owner === me) A.ball(0.4); } } else if (u >= 1) { B.st = 'free'; B.t = 0; if (B.good) { B.v.set((Math.random() - 0.5) * 0.3, -3.4, rim.e * -0.2); if (owner === me) A.net(); } else { const an = Math.random() * TAU; B.v.set(Math.cos(an) * 1.5, 2.4 + Math.random(), -rim.e * (0.8 + Math.random() * 1.4)); if (owner === me) A.rim(); } B.good = 0; } }
        else if (B.st === 'free') { B.v.y -= 9.8 * dt; p.addScaledVector(B.v, dt); if (p.y < 0.13 && B.v.y < 0) { p.y = 0.13; B.v.y *= -0.68; B.v.x *= 0.85; B.v.z *= 0.85; if (owner === me && Math.abs(B.v.y) > 0.7) A.ball(clamp(Math.abs(B.v.y) / 6, 0.1, 0.6)); } if (B.t > 1.25) fly(B, p.clone(), new T.Vector3(owner.x, 1.2, owner.z), 0.75, 0.9, 'pass'); }
        B.m.position.copy(p); B.m.quaternion.copy(cam.quaternion); const mu = bowl.v; B.m.material.color.setRGB(mu, mu, mu); B.sh.position.set(p.x, 0.02, p.z); B.sh.scale.set(0.42, 1, 0.3);
      }
      const release = m => new T.Vector3(m.x, m.tall * 1.12, m.z);
      PH.shoot = {
        fadeIn: 1.4,
        enter() {
          clear(); W.show(['bowl']); setBowl(1.35); setBowl(1.0, 0.7); crowd.fill = 0.55; crowd.cheer = crowd.to = 0.06 + love * 0.1; this.left = 45; this.made = 0; this.shots = 0; this.ch = null; this.balls = [];
          me = new Man(W, { look: shooting(me0.look, num), kit, x: 1.2, z: CZ + 6.8, h: 0, nearOK: 0.8 }); me.has = 1; me.ball = 1; C.yaw = 0; C.pitch = 0; C.w = null; C.tx = me.x; C.tz = me.z; C.free = true; hands(true); stickHome(); this.B = ball();
          const spot = [[-4.9, 7.4], [4.6, 11.1], [-3.2, 11.4], [3.9, 5.6], [-1.6, 3.6]].map(p => [p[0], CZ + p[1]]); this.team = []; const add = (p, team, look, x, z, rim, i) => { const m = new Man(W, { look, kit: { primary: team.primary, secondary: team.secondary, number: p.number }, x, z }); m.rim = rim; m.B = ball(); m.has = 1; m.ball = 1; m.cy = 0.8 + i * 0.83 % 3; m.hx = x; m.hz = z; faceTo(m, rim.x, rim.z); this.team.push(m); };
          mates.slice(0, 5).forEach((p, i) => add(p, o.my, shooting(p.look, p.number), spot[i][0], spot[i][1], W.rim[0], i)); (o.themRoster || []).filter(p => p && p.look).slice(0, 5).forEach((p, i) => add(p, o.opp, Object.assign({}, p.look, { casual: { tee: o.opp.primary, print: o.opp.secondary, ls: 1, pants: mix(o.opp.primary, '#14151b', 0.55), track: 1, back: p.number } }), -spot[i][0], 2 * CZ - spot[i][1], W.rim[1], i + 2));
          const bb = idler(faceTo(staff(23, 'team', { x: -1.6, z: CZ + 14.7 }), 0, CZ + 8), 'clap', 1.2); bb.keep = 1; idler(faceTo(suit(5, { x: 6.8, z: CZ + 9.5 }), 0, CZ + 8), 'listen', 0.5); idler(faceTo(staff(24, 'train', { x: -7.0, z: CZ + 10 }), 0, CZ + 8), 'clip', 0.5, { item: 'clip' });
          task('Get some shots up', 'SHOOTAROUND'); score.classList.add('on'); this.hud(); button('SHOOT'); A.far(9000, 0.6); A.music(0.42, 1.2); A.crowd(0.35, 1.2); W.ribbonDraw(['WELCOME TO ' + String(host.city).toUpperCase(), 'TIP-OFF SOON', String(host.name).toUpperCase(), 'TIP-OFF SOON']); after(1.2, () => shout('', 'HOLD SHOOT, LET GO IN THE GREEN', 3)); W.boardDraw(boardVs);
        },
        hud() { const s = Math.max(0, Math.ceil(this.left)); score.innerHTML = `${this.made} / ${this.shots}<div style="font:700 10px 'Press Start 2P',monospace;color:#ffd23f;margin-top:6px">0:${String(s).padStart(2, '0')}</div>`; },
        press() { if (!me.has || this.ch != null || busy) return; this.ch = 0; me.spd = 0; const r = W.rim[0]; this.far = Math.hypot(me.x - r.x, me.z - r.z); this.win = clamp(0.2 - this.far * 0.011, 0.07, 0.17); meter.firstChild.style.bottom = ((0.78 - this.win / 2) * 100) + '%'; meter.firstChild.style.height = this.win * 100 + '%'; meter.classList.add('on'); },
        release() {
          if (this.ch == null) return; const c = this.ch, off = Math.abs(c - 0.78), r = W.rim[0]; this.ch = null; me.rel = 0.55; me.has = 0; me.ball = 0; const B = this.B; B.good = off < this.win / 2 || off < this.win * 1.3 && Math.random() < 0.45 || Math.random() < 0.1; this.shots++; if (off < this.win / 2) { this.gr = 1; } const to = new T.Vector3(r.x + (B.good ? 0 : (Math.random() < 0.5 ? -1 : 1) * 0.22), RIMY + 0.12, r.z + (B.good ? 0 : (c < 0.78 ? -r.e : r.e) * 0.2)); fly(B, release(me), to, 0.62 + this.far * 0.05, 0.7 + this.far * 0.14, 'shot'); if (B.good) after(0.62 + this.far * 0.05, () => { this.made++; crowd.cheer = Math.min(0.5, crowd.cheer + 0.12); if (this.far > 7.2 && o.home) A.roar(0.14); this.hud(); }); after(0.4, () => meter.classList.remove('on')); this.hud();
        },
        tick(dt) {
          const r = W.rim[0];
          if (this.ch != null) { this.ch = Math.min(1, this.ch + dt / 0.78); meter.lastChild.style.height = this.ch * 100 + '%'; me.h += angd(Math.atan2(r.x - me.x, r.z - me.z), me.h) * Math.min(1, dt * 12); me.gsp = 0; me.pose = { n: 'shoot', f: this.ch < 0.35 ? 0 : 1, still: 1 }; if (this.ch >= 1) this.release(); }
          else if (me.rel > 0) { me.rel -= dt; me.gsp = 0; me.pose = { n: 'shoot', f: me.rel > 0.34 ? 2 : 3, still: 1 }; me.y = Math.sin(clamp(1 - me.rel / 0.55, 0, 1) * Math.PI) * 0.26; }
          else { me.pose = null; me.y = 0; drive(dt, { max: 4.4, keep: 1, lock: m => { m.x = clamp(m.x, -7.4, 7.4); m.z = clamp(m.z, CZ - 4, CZ + 14.6); } }); if (me.ball) { this.db = (this.db || 0) + dt * (me.gsp > 0.4 ? me.gsp / S.gaitLen(me.look, me.gsp < 2.2 ? 'walk' : me.gsp < 3.7 ? 'jog' : 'run') : 1.25); if (this.db >= 1) { this.db -= 1; A.ball(0.32); } } }
          ballTick(this.B, dt, me, r); const want = Math.atan2(r.x - me.x, r.z - me.z); if (inp.look <= 0) C.yaw += angd(want, C.yaw) * Math.min(1, dt * 1.6); follow(dt, { dist: 5.2, up: 0.24 });
          this.team.forEach(m => { m.cy -= dt; if (m.has && m.cy < 0) { m.cy = 9; m.rel = 0.9; } if (m.rel > 0) { const a = m.rel; m.rel -= dt; faceTo(m, m.rim.x, m.rim.z); m.pose = { n: 'shoot', f: m.rel > 0.68 ? 0 : m.rel > 0.5 ? 1 : m.rel > 0.25 ? 2 : 3, still: 1 }; m.y = m.rel < 0.6 && m.rel > 0.1 ? Math.sin((0.6 - m.rel) / 0.5 * Math.PI) * 0.24 : 0; if (a > 0.45 && m.rel <= 0.45) { const d = Math.hypot(m.x - m.rim.x, m.z - m.rim.z); m.has = 0; m.ball = 0; m.B.good = Math.random() < 0.6; fly(m.B, release(m), new T.Vector3(m.rim.x + (m.B.good ? 0 : 0.2), RIMY + 0.12, m.rim.z + (m.B.good ? 0 : -0.2 * m.rim.e)), 0.62 + d * 0.05, 0.7 + d * 0.14, 'shot'); } if (m.rel <= 0) { m.pose = null; m.y = 0; m.tx = m.hx + (Math.random() - 0.5) * 2.4; m.tz = m.hz + (Math.random() - 0.5) * 1.8; m.cy = 9; } } else { const dx = (m.tx == null ? m.hx : m.tx) - m.x, dz = (m.tz == null ? m.hz : m.tz) - m.z; if (dx * dx + dz * dz > 0.12) m.go(Math.atan2(dx, dz), 1.6, dt); else { m.halt(dt); m.h += angd(Math.atan2(m.rim.x - m.x, m.rim.z - m.z), m.h) * Math.min(1, dt * 6); } if (m.has && m.cy > 5) m.cy = 0.9 + Math.random() * 2; } ballTick(m.B, dt, m, m.rim); push(m, 0.6); });
          const s0 = Math.ceil(this.left); this.left -= dt; if (Math.ceil(this.left) !== s0) this.hud(); if (this.left <= 0 && this.ch == null && !busy) { if (o.Snd) o.Snd.play('buzzer'); this.left = 0; cut('intro'); }
        },
        leave() { hands(false); }
      };

      // ================================================ 4. the lights go down
      PH.intro = {
        fadeIn: 0.8,
        enter() {
          clear(); W.show(['bowl']); const dark = o.home; this.dark = dark; this.st = 'sit'; this.up = 0; crowd.fill = 1; crowd.cheer = crowd.to = 0.1 + love * 0.12; bowl.men = dark ? 0.66 : 0.92; bowl.dark = dark ? 1 : 0; setBowl(dark ? 0.13 : 0.62); A.far(9000, 0.1); A.music(dark ? 0.16 : 0.1, 1.4); A.crowd(0.42, 1);
          W.ribbonDraw([String(host.city).toUpperCase(), String(host.name).toUpperCase(), 'STARTING FIVE', String(host.name).toUpperCase()], '#07080c', lum(host.primary) > 0.2 ? host.primary : mix(host.primary, '#ffffff', 0.35)); W.boardDraw((g, w, h) => { g.fillStyle = '#050609'; g.fillRect(0, 0, w, h); pxImg(g, S.logo(o.my), w / 2 - 95, 24, 190, 190); words(g, 'STARTING FIVE', w / 2, 248, 44, '#ffffff', { it: 1 }); });
          this.seat = W.bench[2]; const sx = this.seat[0] + 0.05, sz = this.seat[1]; me = { x: sx, z: sz, h: Math.PI / 2, tall: (S.normLook(me0.look).heightIn - 14) * PX, spd: 0, ph: 0 };
          const starters = (o.us || []).filter(p => p && p.id !== me0.id).slice(0, 4).map(p => Object.assign({}, p, { look: p.look || (mates.find(m => m.id === p.id) || {}).look })).filter(p => p.look), ids = starters.map(p => p.id), line = mates.filter(m => ids.indexOf(m.id) < 0).slice(0, 6); this.st4 = starters;
          this.call = starters.slice(0, dark ? 2 : 1); const M2 = (p, x, z, pose, q) => { const m = new Man(W, Object.assign({ look: p.look, kit: Object.assign({}, o.kit, { number: p.number }), x, z }, q)); m.pose = pose; m.p = p; return m; };
          // on the bench beside you: the men still to be called. In two lines out to the floor: everybody else
          this.sit = this.call.map((p, i) => M2(p, W.bench[i ? 3 : 1][0] + 0.12, W.bench[i ? 3 : 1][1], { n: 'sit', r: 0.7 }, { seat: 1, h: Math.PI / 2 })); this.LZ = sz - 1.5; this.line = []; const all = line.concat(starters.slice(this.call.length)); all.forEach((p, i) => { const s = i % 2 ? 1 : -1, m = M2(p, -6.9 + Math.floor(i / 2) * 1.15 + (s > 0 ? 0.3 : 0), this.LZ + s * 0.92, { n: 'clap', r: 4.5 + rnd() }, { h: s > 0 ? Math.PI : 0, nearOK: 0.5 }); m.s = s; this.line.push(m); });
          const co = suit(5, { x: -8.0, z: sz + 4.6 }); co.h = Math.PI / 2; idler(co, 'clap', 4); for (let i = 5; i < 11; i++) { const s = staff(30 + i, 'team', { x: W.bench[i][0] + 0.1, z: W.bench[i][1], seat: 1, h: Math.PI / 2 }); idler(s, 'clap', 4 + rnd()); }
          this.body(sx, sz); this.beams(dark);
          cam.position.set(sx - 0.02, 1.3, sz); this.look = new T.Vector3(sx + 1.06, 0.1, sz + 0.02); this.lookTo = this.look.clone(); this.down = this.look.clone(); this.pos = cam.position.clone(); this.eye = 1.3; C.free = false; task(null);
          // the announcer
          const pk = p => { const s = String(p || '').toUpperCase(); return s === 'C' ? 'center' : /F/.test(s) ? 'forward' : 'guard'; }, spk = (at, id) => { const d = A.buf['pa_' + id] ? A.buf['pa_' + id].duration : 1.1; after(at, () => A.say(id)); return at + d; }; let t = dark ? 1.7 : 1.3;
          if (dark) { t = spk(t, 'now') + 0.35; const c0 = t; t = spk(t, 'your') + 0.05; t = spk(t, 't_' + String(host.name || '').toLowerCase().split(' ').pop()) + 0.5; after(c0 + 0.6, () => { A.roar(0.32); crowd.to = 0.55; }); after(t, () => { crowd.to = 0.2; }); } else t = spk(t, 'visit') + 0.45;
          this.call.forEach((p, i) => { const m = this.sit[i], at = t; t = spk(t, (dark ? '' : 'f') + pk(p.pos)) + 0.12; const tn = t; t = spk(t, (dark ? 'n' : 'f') + (p.number | 0)) + (dark ? 0.9 : 0.7); after(at - 0.1, () => { this.lookTo.set(sx + 2.2, 0.95, m.z + (m.z > sz ? 0.3 : -0.6)); }); after(tn, () => { this.name(p); m.seat = 0; m.pose = null; m.go5 = 1; m.nearOK = 0.4; if (dark) { A.roar(0.2); crowd.to = 0.5; } }); after(tn + 1.5, () => { this.lookTo.copy(this.down); crowd.to = 0.2; }); });
          if (dark) t = spk(t + 0.25, 'last') + 0.35; const tp = t; t = spk(t, (dark ? '' : 'f') + pk(me0.pos)) + 0.16; after(tp, () => { this.brea = 1; }); const tn = t; t = spk(t, (dark ? 'n' : 'f') + (num | 0));
          after(tn, () => { this.name({ name: me0.name, number: num, look: me0.look, pos: me0.pos }, 1); this.lookTo.set(-1.5, 9.6, CZ + 1.5); crowd.to = 0.2 + love * 0.8; if (love > 0.25) A.roar(0.35 + love * 0.75); else A.boo(0.9); A.music(dark ? 0.55 : 0.2, 0.8); A.crowd(0.5 + love * 0.4, 0.6); }); after(tn + 1.35, () => { this.st = 'up'; this.t0 = time; }); this.end = tn + 16;
        },
        name(p, mine) { W.boardDraw((g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, mix(o.my.primary, '#000000', 0.2)); q.addColorStop(1, '#050609'); g.fillStyle = q; g.fillRect(0, 0, w, h); words(g, String(p.number == null ? '' : p.number), w * 0.27, h * 0.44, 210, mix(o.my.primary, '#ffffff', 0.25), { wt: 900, it: 1 }); const im = S.player(p.look, Object.assign({}, o.kit, { number: p.number }), 'idle', 0); if (im) pxImg(g, im, w * 0.6, 14, im.width * 3.4, im.height * 3.4); g.fillStyle = 'rgba(5,6,9,.86)'; g.fillRect(0, h - 74, w, 74); words(g, String(p.name || '').toUpperCase(), w / 2, h - 36, 56, mine ? '#ffd23f' : '#ffffff', { max: w * 0.92, wt: 900, it: 1 }); }); W.ribbonDraw(['#' + p.number, String(p.name || '').split(' ').slice(-1)[0].toUpperCase(), '#' + p.number, String(p.name || '').split(' ').slice(-1)[0].toUpperCase()], this.dark ? '#0a0b10' : host.primary, this.dark ? (lum(host.primary) > 0.2 ? host.primary : '#ffffff') : null); this.flash = 1; if (mine) after(1.25, () => shout('#' + p.number, String(p.name || '').toUpperCase(), 1.9)); },
        // your own legs and hands, seen from your own eyes
        body(x, z) {
          const Zb = new Zone('you', { light: (px, y, pz, nx, ny) => { const v = 0.5 + (ny || 0) * 0.42 + (nx || 0) * 0.1; return [v, v, v * 1.05]; } }), L = S.normLook(me0.look), sk2 = hexN(skinOf(L)), g = this.legs = new T.Group(), sh = L.shoes || '#ffffff', kc = o.kit.primary, kt = o.kit.secondary;
          const pm = { m: [0.5, 0.5] }, X = (px, y, pz, w, h, d, c, o2) => Zb.box('pix', px, y, pz, w, h, d, Object.assign({ c }, pm, o2));
          [-1, 1].forEach(s => { const zz = s * 0.17, kx = 0.6;
            X(0.24, 0.44, zz * 0.92, 0.56, 0.15, 0.18, kc); X(0.24, 0.462, zz * 0.92 + s * 0.092, 0.56, 0.05, 0.008, kt); X(0.5, 0.434, zz * 0.95, 0.045, 0.165, 0.192, kt); X(kx, 0.45, zz, 0.16, 0.125, 0.13, sk2);
            for (let i = 0; i < 6; i++) { const t = i / 5; X(kx + 0.06 + t * 0.52, 0.39 - t * 0.28, zz + s * t * 0.03, 0.15, 0.1, 0.105, t < 0.45 ? sk2 : '#f4f1ea'); if (i === 3) X(kx + 0.06 + t * 0.52, 0.485 - t * 0.28, zz + s * t * 0.03, 0.05, 0.015, 0.11, kc); }
            const fx = kx + 0.72, fz = zz + s * 0.035; X(fx, 0.03, fz, 0.32, 0.085, 0.125, sh, { top: mix(sh, '#ffffff', 0.2) }); X(fx + 0.005, 0.0, fz, 0.34, 0.032, 0.135, lum(sh) > 0.7 ? kc : '#ffffff'); X(fx - 0.09, 0.1, fz, 0.13, 0.05, 0.105, sh); for (let i = 0; i < 3; i++) X(fx - 0.02 + i * 0.045, 0.115, fz, 0.018, 0.008, 0.075, lum(sh) > 0.7 ? '#b8bcc8' : '#ffffff');
            // forearms on the thighs, the hands folded between the knees
            X(0.36, 0.595, s * 0.115, 0.34, 0.06, 0.066, sk2, { ry: s * 0.3 }); X(0.43, 0.598, s * 0.092, 0.045, 0.066, 0.074, kc, { ry: s * 0.3 }); X(0.565, 0.585, s * 0.036, 0.1, 0.055, 0.07, sk2, { ry: s * 0.5 }); for (let f = 0; f < 4; f++) X(0.625 - f * 0.006, 0.575 + f * 0.013, (f - 1.5) * 0.017 * s, 0.062, 0.022, 0.018, mix(sk2, '#000000', 0.05 + 0.05 * (f % 2)), { ry: s * 1.0 }); });
          Zb.bake(W.M, g); g.position.set(x - 0.04, 0, z); scene.add(g); this.legMats = Zb.mats;
          // the hand that goes out to meet theirs
          const c = mk(26, 52), q = c.getContext('2d'), R = (a, b, w, h, cc) => { q.fillStyle = cc; q.fillRect(a, b, w, h); }, sd = mix(sk2, '#000000', 0.22), lt = mix(sk2, '#ffffff', 0.12); R(7, 18, 13, 34, '#111'); R(5, 8, 17, 14, '#111'); [6, 10, 14, 18].forEach((a, i) => { R(a - 1, [3, 0, 1, 4][i], 5, 10, '#111'); }); R(1, 11, 6, 9, '#111'); [6, 10, 14, 18].forEach((a, i) => { R(a, [4, 1, 2, 5][i], 3, 10, i % 2 ? lt : sk2); }); R(2, 12, 4, 6, sk2); R(6, 10, 15, 11, lt); R(8, 20, 11, 32, sk2); R(16, 20, 3, 32, sd); R(8, 30, 11, 5, kc); R(8, 30, 11, 1, kt); const t = W.M.tex(c, { px: 1 }); t.minFilter = T.NearestFilter; this.hand = [-1, 1].map(s => { const m = new T.Mesh(QUAD_(), new T.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: T.DoubleSide, depthTest: false })); m.renderOrder = 20; m.scale.set(0.12 * s, 0.24, 1); m.visible = false; cam.add(m); m.s = s; m.k = 0; return m; }); scene.add(cam);
        },
        beams(on) { this.bm = []; if (!on) return; const c = mk(64, 128), g = c.getContext('2d'), id = g.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const v = y / 127, u = Math.abs(x - 31.5) / 32, w = 0.1 + v * 0.9, e = clamp(1 - u / w, 0, 1), i = (y * 64 + x) * 4; id.data[i] = id.data[i + 1] = id.data[i + 2] = 255; id.data[i + 3] = 255 * Math.pow(smooth(e), 1.3) * (0.62 * Math.pow(1 - v, 1.2) + 0.16) * (0.35 + 0.65 * Math.min(1, 0.12 / w + 0.25)) * smooth((1 - v) / 0.22); } g.putImageData(id, 0, 0); const t = W.M.tex(c), sc = W.M.get('soft').tex; for (let i = 0; i < 5; i++) { const geo = new T.PlaneGeometry(1, 1); geo.translate(0, -0.5, 0); const cc = i === 0 ? '#ffffff' : i % 2 ? mix(host.primary, '#ffffff', 0.25) : '#cfe0ff', m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: t, color: new T.Color(cc), transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })), d = new T.Mesh(QUAD2(), new T.MeshBasicMaterial({ map: sc, color: new T.Color(cc), transparent: true, opacity: i ? 0.45 : 0.75, blending: T.AdditiveBlending, depthWrite: false })); m.renderOrder = 7; d.renderOrder = 3; m.position.set(i % 2 ? 9 : -5, 16.8, CZ - 12 + i * 6); scene.add(m); scene.add(d); this.bm.push({ m, d, x: 0, z: CZ, ph: i * 1.7, i }); } },
        aim(b, x, z) { const p = b.m.position, v = new T.Vector3(x - p.x, -p.y, z - p.z), l = v.length(); v.normalize(); const Y = v.clone().negate(), tc = new T.Vector3().subVectors(cam.position, p), Xa = new T.Vector3().crossVectors(Y, tc).normalize(), Za = new T.Vector3().crossVectors(Xa, Y); b.m.matrixAutoUpdate = false; b.m.matrix.makeBasis(Xa.multiplyScalar(3.4), Y.multiplyScalar(l), Za).setPosition(p.x, p.y, p.z); b.m.matrixWorldNeedsUpdate = true; b.d.position.set(x, 0.03, z); b.d.scale.set(4.4, 1, 4.4); },
        tick(dt) {
          const sx = this.seat[0] + 0.05, sz = this.seat[1], br = Math.sin(time * 1.5) * 0.006; let x = sx, z = sz;
          this.sit.forEach(m => { if (!m.go5) return; m.go5 += dt; const tx = m.go5 < 1.4 && m.x < -8 ? -7.7 : -2.2 + m.p.number % 3 * 0.6, tz = m.go5 < 1.4 && m.x < -8 ? this.LZ : this.LZ + (this.sit.indexOf(m) ? 0.95 : -0.95), dx = tx - m.x, dz = tz - m.z; if (dx * dx + dz * dz > 0.1 && !m.there) m.go(Math.atan2(dx, dz), 3.7, dt); else if (m.x > -4 && !m.there) { m.there = 1; m.halt(dt); m.spd = 0; m.s = this.sit.indexOf(m) ? 1 : -1; m.h = m.s > 0 ? Math.PI : 0; m.pose = { n: 'clap', r: 4.6 }; m.nearOK = 0.5; this.line.push(m); } });
          if (this.st === 'sit') { this.pos.set(sx - 0.02, this.eye + br, sz); }
          else {
            const u = time - this.t0, r = smooth(u / 0.75); if (this.legs.visible && r > 0.35) this.legs.visible = false;
            if (u < 0.95) { x = sx + 0.55 * r; z = sz - 0.5 * r; this.pos.set(x, lerp(1.3, me.tall * 0.93, r), z); this.lookTo.set(x + 2.5, 1.5, this.LZ); this.sp = 0; this.dist = 0; this.px = x; this.pz = z; }
            else { this.sp = Math.min(3.1, (this.sp || 0) + dt * 3.6); this.dist += this.sp * dt; const s = this.dist, a = smooth(s / 1.7); x = this.px + Math.max(0, s - 0.55) + 0.2 * a; z = lerp(this.pz, this.LZ, a); me.spd = this.sp; me.ph = (this.dist / 2.5) % 1; steps(me, dt); const b = me.ph * TAU * 2; this.pos.set(x, me.tall * 0.93 + Math.abs(Math.sin(b / 2 * 1)) * 0.05 - 0.02, z + Math.sin(b / 2) * 0.03); this.lookTo.set(x + 4, 1.62, lerp(this.LZ, CZ + 1.2, smooth((s - 6) / 3)));
              this.line.forEach(m => { const d = m.x - x; if (d < 2.6 && d > -0.3 && m.pose.n !== 'five' && !m.hit) { m.pose = { n: 'five', r: 3, flip: -m.s }; } if (d > -0.1 && d < 2.8) m.h += angd(Math.atan2(x - m.x, z - m.z), m.h) * Math.min(1, dt * 7); if (d < 0.62 && !m.hit && a > 0.7) { m.hit = 1; slaps++; A.slap(0.85); const h = this.hand[m.s > 0 ? 1 : 0]; h.k = 1; spark(m.x + 0.1, 1.42, m.z - m.s * 0.42); } if (d < -0.4 && m.hit === 1) { m.hit = 2; m.pose = { n: 'hype', r: 4 }; } });
              if (this.dark && s > 6.6 && !this.lights) { this.lights = 1; bowl.dark = 0; bowl.men = null; bowl.to = 1.1; bowl.k = 1.1; } if (s > 9.2 || x > 1.2) finish(); }
          }
          this.hand.forEach(h => { h.k = Math.max(0, h.k - dt * 2.6); const run = this.st !== 'sit' && this.dist > 0, e = Math.sin(clamp(h.k, 0, 1) * Math.PI); h.visible = run; const sw = run ? Math.sin(me.ph * TAU + (h.s > 0 ? 0 : Math.PI)) : 0; h.position.set(h.s * (0.155 + e * 0.05), -0.31 + sw * 0.045 + e * 0.2, -0.5 - e * 0.12); h.rotation.z = -h.s * (0.18 + e * 0.32); const v = bowl.dark ? 0.62 : 0.95; h.material.color.setRGB(v, v, v); });
          this.look.lerp(this.lookTo, 1 - Math.exp(-dt * (this.st === 'sit' ? 3.4 : 5))); cam.position.copy(this.pos); cam.lookAt(this.look.x + Math.sin(time * 0.7) * 0.01, this.look.y + br, this.look.z);
          this.flash = Math.max(0, (this.flash || 0) - dt * 1.4); const v = this.dark && bowl.dark ? 0.52 : 0.95; this.legMats.forEach(m => m.color.setRGB(v, v, v));
          this.bm.forEach(b => { const f = this.sit.find(m => m.go5 && !m.there); let tx = Math.sin(time * 0.6 + b.ph) * 7, tz = CZ + Math.cos(time * 0.45 + b.ph * 1.3) * 11; if (b.i === 0) { if (this.st !== 'sit') { tx = x + 1.2; tz = z; } else if (f) { tx = f.x; tz = f.z; } else { tx = -3; tz = this.LZ; } } const q = 1 - Math.exp(-dt * 3.2); b.x += (tx - b.x) * q; b.z += (tz - b.z) * q; this.aim(b, b.x, b.z); const on = bowl.dark ? 1 : Math.max(0, (b.f = (b.f == null ? 1 : b.f) - dt * 1.2)); b.m.material.opacity = (b.i ? 0.42 : 0.7) * on; b.d.material.opacity = (b.i ? 0.45 : 0.75) * on; });
          if (time > this.end) finish();
        }
      };
      const hexN = n => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);

      // ------------------------------------------------------------ the clock
      function step(dt) {
        time += dt; if (o.Snd && A.out && o.Snd.muted !== A.wasM) { A.wasM = o.Snd.muted; A.mute(A.wasM); }
        if (hold > 0 && fade > 0.985) { hold -= dt; if (hold <= 0) { if (next === '!') return end(); const n = next; next = null; enter(n); } }
        for (let i = 0; i < later.length; i++) if (later[i].t <= time) { const e = later.splice(i--, 1)[0]; if (e.p === ph) e.f(); }
        if (S.gaitStat) S.gaitStat.left = 5; phase.tick(dt); if (!alive) return;
        if (bowl.k) { bowl.v += (bowl.to - bowl.v) * Math.min(1, dt * bowl.k * 2.2); if (Math.abs(bowl.v - bowl.to) < 0.004) { bowl.v = bowl.to; bowl.k = 0; } }
        const dk2 = bowl.dark, fl = ph === 'intro' ? 0.75 + (phase.flash || 0) * 0.6 : 1; if (bowl.v !== bowl.lv || dk2 !== bowl.ld || fl !== bowl.lf) { bowl.lv = bowl.v; bowl.ld = dk2; bowl.lf = fl; const b = bowl.v; W.zones.bowl.dim(dk2 ? [b * 0.85, b * 0.9, b * 1.25] : b, dk2 ? { all: 0.5, ribbon: fl, board: fl, suite: 0.22, lamp: 0.05, halo: 0, signl: 0.5, glow: 0.35, soft: 1 } : Math.min(1.25, b)); W.crowdMat.uniforms.mul.value.set(dk2 ? 0.25 : b * 0.98, dk2 ? 0.26 : b * 0.98, dk2 ? 0.4 : b); }
        crowd.cheer += (crowd.to - crowd.cheer) * Math.min(1, dt * 1.6); const U = W.crowdMat.uniforms; U.t.value = time + 20; U.fill.value = crowd.fill; U.cheer.value = crowd.cheer; U.fl.value = dk2 ? 1 : crowd.fill > 0.5 ? 0.5 : 0; cam.updateMatrixWorld(); U.rt.value.set(1, 0, 0).applyQuaternion(cam.quaternion); U.rt.value.y = 0; U.rt.value.normalize(); W.ribbon.t.offset.x = (time * 0.028) % 1;
        { const cv = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), hf = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + 0.12; W.look(cam.position.x, cam.position.z, Math.atan2(cv.x, cv.z), hf * (1 + Math.abs(cv.y) * 0.7), me ? me.x : 0, me ? me.z : -60); } W.men.forEach(m => { if (m.five && m.with) fiveSide(m); m.draw(cam, dt); });
        for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t += dt; const u = s.t / 0.28; s.s.scale.set(0.3 + u * 0.7, 0.3 + u * 0.7, 1); s.s.material.opacity = Math.max(0, 0.9 * (1 - u)); if (u >= 1) { scene.remove(s.s); s.s.material.dispose(); sparks.splice(i, 1); } }
        for (let i = tags.length - 1; i >= 0; i--) { const g = tags[i]; g.t -= dt; const p = project(g.m.x, g.m.y + g.m.tall * (g.m.seat ? 0.78 : 1) + 0.16, g.m.z), d = Math.hypot(cam.position.x - g.m.x, cam.position.z - g.m.z); g.e.style.left = clamp(p.x, 70, root.clientWidth - 70) + 'px'; g.e.style.top = Math.max(110, p.y) + 'px'; g.e.style.opacity = !p.on || d > 16 || g.t < 0.15 || !g.m.vis ? 0 : 1; if (g.t <= 0) { g.e.remove(); tags.splice(i, 1); } }
        if (bigT > 0) { bigT -= dt; if (bigT <= 0) big.classList.remove('on'); }
        fade += clamp(fadeTo - fade, -dt * fadeSp, dt * fadeSp);
      }
      const place = () => { const w = root.clientWidth || 390, h = root.clientHeight || 700; cam.aspect = w / h; cam.fov = w > h ? 52 : ph === 'intro' ? 72 : ph === 'runout' ? 78 : 67; cam.updateProjectionMatrix(); k.gfxSize(w, h, pr); };
      function draw() { place(); k.gfxFrame(view, { t: time, fade, fc, blurK: 0 }); }
      function frame(now) {
        if (!alive) return; raf = requestAnimationFrame(frame); const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016), real = lastT ? now - lastT : 16; lastT = now;
        try { step(dt); if (alive) draw(); bad = 0; } catch (e) { console.warn('HR.Pregame', ph, e); if (++bad > 8) { end(); return; } }
        if (real > 42 && real < 400) { if (++slow > 30 && pr > 0.7) { pr = Math.max(0.7, pr - 0.2); slow = 0; } } else slow = Math.max(0, slow - 1);
      }
      const paWant = () => { const t = 't_' + String(host.name || '').toLowerCase().split(' ').pop(), ns = [num].concat((o.us || []).map(p => p && p.number | 0)); return (o.home ? ['now', 'your', 'last', 'guard', 'forward', 'center', t] : ['visit', 'fguard', 'fforward', 'fcenter']).concat(ns.map(v => (o.home ? 'n' : 'f') + v)); };
      setTimeout(() => {
        if (!alive) return; try {
          build(); ['song|music/arena.mp3?v=1', 'bed|music/crowd_bed.mp3?v=3', 'cheer|music/crowd_cheer.mp3?v=3'].forEach(e => { const p = e.split('|'); A.load(p[0], p[1]).then(() => { if (alive && p[0] !== 'cheer') A.start(); }); }); A.voice(o.home ? 'home' : 'road', paWant());
          enter(o.start || 'walk'); S.gaitStat && (S.gaitStat.left = 50); step(0.001); draw(); fade = 1; if (!o.manual) { setTimeout(() => { load.classList.add('off'); setTimeout(() => load.remove(), 700); raf = requestAnimationFrame(frame); }, o.fast ? 60 : 900); } else { load.remove(); }
          run.dbg = { W, C, inp, bowl, crowd, cam, view, step, draw, cut, enter, finish, PH, scene, get me() { return me; }, get ph() { return ph; }, get time() { return time; }, get fade() { return fade; }, set fade(v) { fade = v; }, get slaps() { return slaps; }, walkers, A, solid, sight: () => W.sight };
        } catch (e) { console.warn('HR.Pregame build', e); end(); }
      }, 60);
    });
  }
  HR.Pregame = { run };
})();
