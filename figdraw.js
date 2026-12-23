// Hardwood Rise — HR.Fig, part 2 (v72): the drawing of a woman from her build, her outfit and a pose (see figure.js).
// Order: the hair behind her, legs, the skirt, the torso, the head, the hair that falls in front, jewelry, arms, hands.
(function () {
  'use strict';
  var HR = window.HR = window.HR || {}, F = HR.Fig, limb = F.limb, spline = F.spline, curve = F.curve, tone = F.tone, mix = F.mix, hx = F.hx, n1 = F.n1, clamp = F.clamp, lerp = F.lerp, ramp = F.ramp;
  var LX = F.L[0], LY = F.L[1], LZ = F.L[2];
  var P_BACK = 2, P_LEG = 10, P_SKIRT = 24, P_TORSO = 30, P_TOP = 32, P_BOT = 31, P_NECKSH = 30, P_HEAD = 40, P_HAIR = 44, P_LOCK = 46, P_ARM = 60;
  // parts that melt into each other: skin into skin at the neck, the cap into the locks
  var soft = F.Buf.prototype.soft; [P_LEG + 1, P_LEG + 6].forEach(function (a) { [P_BOT, P_TOP, P_TORSO].forEach(function (z) { if (z !== P_TOP) { soft[a * 256 + z] = 1; } }); }); function sf(a, b) { soft[a * 256 + b] = 1; soft[b * 256 + a] = 1; }
  sf(P_HAIR, P_LOCK); sf(P_BACK, P_LOCK); sf(P_BACK, P_HAIR);

  // ------------------------------------------------------------------ the torso
  function bodyCurve(f, O) {
    var B = f.B, sh = B.sh, wa = B.wa + (B.be || 0) * 1.5, hi = B.hi, bw = 21.5 + B.bu * 3.6 + (sh - 28) * 0.5, P = [[3, 7.0], [9, 7.3], [13, 10], [16, 16], [19, sh - 6.5], [23, sh - 2], [31, sh - 2.6], [38, Math.max(bw, sh - 5)], [47, bw + 0.6], [58, lerp(wa, bw, 0.55)], [70, lerp(wa, bw, 0.16)], [83, wa], [98, lerp(wa, hi, 0.55)], [116, hi], [128, hi * 1.0], [140, hi * 0.95]];
    if (O && O.big) P = P.map(function (p) { if (p[0] < 23) return p; var box = lerp(sh - 1, hi + O.big * 0.8, clamp((p[0] - 23) / 100, 0, 1)) + O.big * 0.6; return [p[0], Math.max(p[1], box)]; });
    return curve(P);
  }
  function center(p) { return function (y) { var k = clamp((y - 30) / 92, 0, 1); k = k * k * (3 - 2 * k); return p.lean * (1 - clamp(y, -60, 125) / 125) + p.hip * k; }; }
  // which material sits at (x, y): 0 skin, 1 the top, 2 the bottom half, 3 trim, 4 what's under a jacket, 5 the jacket
  function material(O, B) {
    var neck = O.neck, wb = O.bot === 'dress' ? 0 : 88, sh = B.sh;
    function line(ax, x) {   // where the neckline is at this distance from the middle
      if (neck === 'cowl') return ax < 17 ? 32 + 5.5 * (1 - (ax / 17) * (ax / 17)) : 32 + (ax - 17) * 0.5;
      if (neck === 'sweet') return 37.5 - 4.6 * Math.sin(clamp(ax / 20, 0, 1) * Math.PI * 0.72) + (ax > 18 ? (ax - 18) * 0.5 : 0);
      if (neck === 'off') return 27.5 + 1.4 * (1 - ax / 28);
      if (neck === 'vneck') return ax < 10.5 ? 37 - ax * 2.05 : 14;
      if (neck === 'crew') return ax < 10 ? 14.5 + 3.5 * (1 - ax * ax / 100) : 12;
      if (neck === 'scoop' || neck === 'jersey') return ax < 13 ? 17 + 13 * (1 - ax * ax / 169) : 12;
      if (neck === 'sport') return ax < 13 ? 20 + 12 * (1 - ax * ax / 169) : 12;
      if (neck === 'slouch') return 19 + x * 0.24 + 3 * (1 - clamp(ax / 14, 0, 1));
      if (neck === 'hood') return ax < 9 ? 16 + 3 * (1 - ax * ax / 81) : 12;
      return 0;
    }
    return function (x, y) {
      var ax = Math.abs(x), end = O.hemT || O.crop || 90;
      if (wb && y >= wb && y > end) return O.crop && y < wb ? 0 : 2;
      if (O.crop && y > O.crop) return y >= wb ? 2 : 0;
      if (!O.hemT && !O.crop && wb && y >= wb) return y < wb + 3 ? 3 : 2;
      if (neck === 'turtle') return 1;
      if (neck === 'halter') { if (y < 11) return 0; return ax < 7.5 + (y - 11) * 0.56 && !(y > 13 && y < 33 && ax < (33 - y) * 0.26) ? 1 : y > 40 ? 1 : 0; }
      if (neck === 'blazer' || neck === 'coat') { if (y < 13) return ax > 8.4 ? 1 : 0; var o = neck === 'coat' ? 40 : 66, w = (o - y) * (neck === 'coat' ? 0.38 : 0.21); if (ax < w) return neck === 'coat' ? (y > 18 ? 4 : 0) : (y > 35 - ax * 0.15 ? 4 : 0); if (y < o && ax < w + 5.2 - (y < 24 ? 0 : (y - 24) * 0.05)) return 3; return 1; }
      if (neck === 'jacket') { if (y < 13) return 0; var jw = 8.5 + (y - 14) * 0.055; if (y < 86 && ax > jw) return ax < jw + (y < 44 ? 4 : 1.2) ? 6 : 5; return y > line2(ax) ? 1 : 0; }
      var L = line(ax, x); if (y >= L) {
        if ((neck === 'scoop' || neck === 'sport') && y < 34 && ax > 17.5) return 0;
        if (neck === 'jersey') { if (y < 40 && ax > 20.5) return 0; if (y < L + 2.2 || (y < 40 && ax > 18.8)) return 3; }
        if (O.bones && y > 40 && (Math.abs(ax - 7) < 0.6 || Math.abs(ax - 14) < 0.6)) return 3;
        return 1;
      }
      if ((neck === 'cowl' || (neck === 'sweet' && O.strap)) && Math.abs(ax - (14.5 + (32 - y) * 0.13)) < 0.9 && y > 14) return 1;
      return 0;
    };
    function line2(ax) { return 36 - 3 * Math.sin(clamp(ax / 14, 0, 1) * Math.PI); }
  }
  function torso(b, f, O, p, ox, oy, cx) {
    var B = f.B, hwS = bodyCurve(f, null), hw = bodyCurve(f, O), mat = material(O, B), y0 = 3, y1 = O.bot === 'dress' || O.bot === 'skirt' ? 128 : Math.max(136, O.hemT || 0), wM = 48, W = wM * 2 + 1, n = y1 - y0 + 3, H = new Float32Array(W * n), M = new Uint8Array(W * n);
    var bx = 10.4 + B.sh * 0.03 + B.bu * 1.1, by = 45 + B.bu * 2.2, brx = 9.4 + B.bu * 3.0, bup = 15 + B.bu * 2, bdn = 7.4 + B.bu * 3.4, bh = 3.4 + B.bu * 5.0, y, x, i, br = p.breath || 0;
    if (O.big) { bh *= 0.6; bdn *= 1.5; }
    if (O.neck === 'sport') bh *= 0.8;
    for (y = y0 - 1; y <= y1 + 1; y++) {
      var yy = y + (y < 90 ? br * (1 - y / 90) : 0), a = hwS(yy), ab = hw(yy), row = (y - y0 + 1) * W;
      for (x = -wM; x <= wM; x++) {
        i = row + x + wM; var m = mat(x, yy), lim = m === 0 ? a : m === 5 || m === 6 ? ab + 1.6 : ab; if (m && !O.big && m !== 5) lim = a + 0.5; if (m === 2 && yy > 121) lim *= Math.max(0, 1 - (yy - 121) / 15);
        if (Math.abs(x) > lim) { H[i] = -99; M[i] = 255; continue; }
        var u = x / (lim + 0.6), h = 19 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.3)));
        for (var s = -1; s <= 1; s += 2) { var dx = (x - s * bx) / brx, dy = (yy - by) / (yy < by ? bup : bdn), q = 1 - dx * dx - dy * dy; if (q > 0) h += bh * Math.pow(q, 1.15); }
        if (B.be) { var e = 1 - (x * x) / 400 - ((yy - 100) * (yy - 100)) / 360; if (e > 0) h += B.be * 6 * e; }
        if (m === 0) {
          var ax = Math.abs(x), cl = 22.6 - ax * 0.17; if (ax > 2.4 && ax < B.sh - 7) h += 1.5 * Math.exp(-(yy - cl) * (yy - cl) / 1.7);
          if (yy > 12 && yy < 23 && ax < 9) h += 1.2 * clamp((23 - yy) / 6, 0, 1) * Math.exp(-Math.pow(ax - (22 - yy) * 0.62 - 1.6, 2) / 1.6);
          if (yy > 62) { h -= 0.9 * Math.exp(-x * x / 2) * (yy < 97 ? 1 : 0); if (B.abs && yy < 96) h -= 0.8 * Math.exp(-Math.pow(ax - 9, 2) / 3); if (Math.abs(yy - 96) < 1.2 && ax < 1.2) h -= 3; }
        } else if (O.big || m === 5) h += Math.sin(yy * 0.13 + x * 0.09) * 0.9 + Math.sin(x * 0.30 + yy * 0.04) * 0.5;
        else if (O.neck === 'cowl' && yy < 46) h += Math.sin((yy - Math.pow(x / 17, 2) * -7) * 0.95) * 0.9;
        else if (m === 1 && O.fab !== 'sequin') h += 0.55 * Math.sin((yy + Math.abs(x) * 0.5) * 0.5) * clamp(1 - Math.abs(yy - 80) / 24, 0, 1);
        if (O.fab === 'knit' && m === 1) h += (x + 100) % 3 === 0 ? -0.55 : 0;
        H[i] = h; M[i] = m;
      }
    }
    for (y = y0; y <= y1; y++) {
      var c = cx(y); row = (y - y0 + 1) * W;
      for (x = -wM + 1; x < wM; x++) {
        i = row + x + wM; m = M[i]; if (m === 255) continue;
        var hl = H[i - 1] < -50 ? H[i] - 4 : H[i - 1], hr = H[i + 1] < -50 ? H[i] - 4 : H[i + 1], hu = H[i - W] < -50 ? H[i] : H[i - W], hd = H[i + W] < -50 ? H[i] : H[i + W];
        var nx = -(hr - hl) * 0.5, ny = -(hd - hu) * 0.5, nl = 1 / Math.sqrt(nx * nx + ny * ny + 1), l = (nx * LX + ny * LY + LZ) * nl + 0.13;
        var rp = f.skin, T = null, part = P_TORSO;
        if (m === 1) { rp = O.r; T = O.T; part = P_TOP; } else if (m === 2) { rp = O.r2; T = O.T2; part = P_BOT; } else if (m === 3) { rp = O.neck === 'blazer' || O.neck === 'coat' ? O.r : O.trim; T = O.T; part = P_TOP + 1; } else if (m === 4) { rp = O.inner; T = null; part = P_TOP - 1; } else if (m === 5 || m === 6) { rp = O.rj; T = O.Tj; part = P_TOP + (m === 6 ? 2 : 1); }
        if (m === 3 && (O.neck === 'blazer' || O.neck === 'coat')) l += 0.06;
        // the head's shadow on the neck
        if (m === 0 && y < 15) { var ns = y - (2 + (1 - (x * x) / 70) * 8); if (ns < 0) l = Math.min(l, 0.42); else if (ns < 2.5) l = Math.min(l, 0.54); }
        if (m === 1 && O.neck === 'turtle' && y < 14) l -= y < 8 ? 0.3 : 0.05;
        var t = tone(l, T || undefined), col = rp[t];
        if (O.fab === 'sequin' && m === 1) { var z = n1(x * 7.3 + y * 31.7 + 400); if (z > 0.86) col = mix(rp[5], 0xffffff, 0.5); else if (z < 0.2) col = rp[Math.max(0, t - 1)]; }
        if (O.print && m === 1) { var pz = ((x + 200) % 9) + ((y * 3 + Math.floor((x + 200) / 9) * 4) % 9) * 9; if (pz === 30 || pz === 31 || pz === 40) col = O.trim[Math.min(4, t)]; }
        b.part = part; b.s(ox + x + c, oy + y, col);
      }
    }
    // zips, buttons, a waistband, a number
    b.part = P_TOP;
    var on = function (xx, yy2, c2) { b.on(ox + xx + cx(yy2), oy + yy2, c2); };
    if (O.neck === 'blazer') { on(1, 72, O.trim[4]); on(1, 73, O.trim[2]); for (i = 0; i < 9; i++) { on(-17 + i, 104 - i * 0.2, O.r[1]); on(9 + i, 102 + i * 0.2, O.r[1]); } }
    if (O.neck === 'hood') { [-4, 4].forEach(function (d) { for (var q2 = 20; q2 < 38; q2++) on(d + (q2 > 32 ? d * 0.05 * (q2 - 32) : 0), q2, q2 > 35 ? O.trim[3] : O.trim[5]); }); for (i = 0; i < 24; i++) on(-12 + i, 100 + (i < 4 ? 4 - i : i > 19 ? i - 19 : 0) * 1.5, O.r[1]); }
    if (O.neck === 'jersey' && f.team && f.team.number != null) digits(String(f.team.number), 0, 52, 3, O.trim[4], on);
    if (O.bot !== 'dress' && O.bot !== 'skirt' && !O.hemT) for (x = -30; x <= 30; x++) { if (Math.abs(x) < hwS(90)) { on(x, 91, O.r2[1]); } }
    if (O.bot === 'jeans' && !O.hemT) { on(0, 89, 0xd8b060); for (y = 92; y < 108; y++) on(1, y, O.r2[1]); }
    if (O.bot === 'pants' && !O.hemT) { for (x = -4; x < 5; x++) { on(x, 89, 0xd8b060); on(x, 87.6, 0xd8b060); } on(-4, 88, 0xd8b060); on(4, 88, 0xd8b060); }
  }
  var DIG = { 0: '757557', 1: '262227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717' };
  DIG[0] = '75557'; DIG[1] = '26227';
  function digits(s, cx, cy, k, c, on) { var w = s.length * 4 * k - k, x0 = cx - w / 2; for (var i = 0; i < s.length; i++) { var g = DIG[s[i]]; if (!g) continue; for (var r = 0; r < 5; r++) for (var q = 0; q < 3; q++) if (+g[r] & (4 >> q)) for (var a = 0; a < k; a++) for (var e = 0; e < k + 1; e++) on(Math.round(x0 + (i * 4 + q) * k + a), Math.round(cy - 8 + r * (k + 1) + e), c); } }

  // ------------------------------------------------------------------ legs, skirts, shoes
  function legs(b, f, O, p, ox, oy, cx) {
    var B = f.B, hi = B.hi, th = B.th, st = p.step || 0, order = st > 0 ? [-1, 1] : [1, -1];
    order.forEach(function (s, k) {
      var c = cx(125), fwd = s === 1 ? st : -st, lift = Math.max(0, fwd), back = Math.max(0, -fwd), cross = (p.legs || 0);
      var hipX = c + s * hi * 0.475, kx = c + s * (hi * 0.36 - lift * 3) - (cross && s === 1 ? 5 * cross : 0), ky = 210 - lift * 7 - back * 3, axx = c + s * (hi * 0.27 - lift * 4 + back * 1) - (cross && s === 1 ? 13 * cross : 0), ay = 286 - lift * 3 - back * 13;
      var R = [hi * 0.515, 15.4 * Math.sqrt(th) * (hi / 29), 8.4 * th, 8.9 * th, 4.7 * Math.sqrt(th)], bot = O.bot, big = bot === 'pants' || bot === 'cargo' ? 1 : 0;
      var pts = [[hipX, 124, R[0]], [lerp(hipX, kx, 0.45), 166, R[1]], [kx, ky, R[2]], [lerp(kx, axx, 0.36) + s * 0.8, lerp(ky, ay, 0.36), R[3]], [axx, ay, R[4]]].map(function (q) { return [ox + q[0], oy + q[1], q[2]]; });
      b.part = P_LEG + k * 5;
      limb(b, spline(pts, 26), function (t) { return f.skin; });
      // the knee
      b.on(ox + kx - 2, oy + ky + 1, f.skin[4]); b.on(ox + kx - 1, oy + ky, f.skin[4]); for (var i = -3; i < 4; i++) b.on(ox + kx + i, oy + ky + 6, f.skin[2]);
      if (bot === 'jeans' || bot === 'leggings' || big || bot === 'shorts') {
        b.part = P_LEG + k * 5 + 1; var cut = bot === 'shorts' ? 0.24 : bot === 'cargo' ? 0.97 : 1, w = big ? [1.0, 1.08, 1.45, 1.5, 2.3] : [1.02, 1.04, 1.06, 1.05, 1.14];
        limb(b, spline(pts.map(function (q, j) { return [q[0], q[1] - (j === 4 ? 4 : 0), q[2] * w[j]]; }), 26), function (t, u, x, y) { if (t > cut) return null; if (big && Math.abs(u + 0.05) < 0.06 && bot === 'pants') return [O.r2[1], O.r2[1], O.r2[1], O.r2[2], O.r2[2], O.r2[2]]; return O.r2; }, { T: O.T2 });
        if (bot === 'cargo') { b.next(P_LEG + k * 5 + 2); for (var yy = 0; yy < 18; yy++) for (var xx = 0; xx < 9; xx++) b.on(ox + lerp(hipX, kx, 0.72) + s * 6 + xx - 4, oy + 180 + yy, O.r2[yy < 4 ? (yy === 3 ? 1 : 3) : xx < 1 || xx > 7 || yy > 16 ? 1 : 3]); }
      }
      // shoes: heels with a dress, sneakers with jeans
      b.part = P_LEG + k * 5 + 3; var X = ox + axx, Y = oy + ay, dressy = O.dressy >= 1;
      if (O.k !== 'patient' && O.bot !== 'nothing') {
        if (dressy) { var sc = ramp(O.dressy >= 2 ? mix(O.c, 0x14101c, 0.35) : 0x1a1620); limb(b, spline([[X, Y + 2, 4.4], [X + s * 1.5, Y + 8, 5.0], [X + s * 2.2, Y + 14, 3.6]], 6), function (t) { return t < 0.34 ? f.skin : sc; }); for (i = 4; i < 15; i++) b.s(X - s * 3.4, Y + i, sc[1]); }
        else { var wr = ramp(0xf4f0ea); limb(b, [[X - 1, Y + 5, 5.6], [X + s * 2, Y + 11, 6.4]], wr); for (i = -6; i < 7; i++) { b.on(X + s * 2 + i, Y + 16, O.r[3]); b.on(X + s * 2 + i, Y + 17, O.r[2]); } b.on(X + s, Y + 6, 0x9a94a8); b.on(X + s, Y + 9, 0x9a94a8); }
      }
    });
  }
  function skirt(b, f, O, p, ox, oy, cx, t0) {
    if (O.bot !== 'dress' && O.bot !== 'skirt') return;
    var body = bodyCurve(f, O.big ? O : null), hem = O.hem, fl = O.flare || 0, hi = f.B.hi, sw = (p.hairX || 0) * 0.5 + (p.step || 0) * 2.2, y0 = 118, prev = null, x, y;
    var th = f.B.th, thigh = function (y) { var k = clamp((y - 124) / 42, 0, 1); return y < 170 ? lerp(hi * 0.99, hi * 0.42 + 15.4 * Math.sqrt(th) * (hi / 29), k) + 1 : lerp(hi * 0.42 + 15.4 * Math.sqrt(th) * (hi / 29), hi * 0.36 + 8.4 * th, clamp((y - 166) / 44, 0, 1)) + 1; }, hwA = function (y) { return Math.max(hwB(y), thigh(y)); }, hwB = function (y) { if (y < 126) return body(y) + 0.5; var k = (y - 126) / Math.max(1, hem - 126); return fl >= 6 ? hi + fl * Math.pow(k, 1.1) + (hem > 220 ? 0 : 1) : hem > 220 ? hi + 0.5 - 7 * Math.sin(k * Math.PI * 0.9) + fl * k * k * 1.5 : hi + 0.5 + (fl - 3.2) * k; };
    var H = function (x, y, w) { var u = x / (w + 0.8), k = clamp((y - 116) / 70, 0, 1), h = 21 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.2))); h += Math.sin(u * (fl > 10 ? 15 : 8) + y * 0.012 + 1) * k * (fl > 4 ? 2.0 : 0.7); if (fl < 5) { h += 2.4 * (Math.exp(-Math.pow(u - 0.5, 2) * 9) + Math.exp(-Math.pow(u + 0.5, 2) * 9)) * k; } return h; };
    for (y = y0; y <= hem; y++) {
      var w = hwA(y), w2 = hwA(y + 1), k = clamp((y - 126) / 170, 0, 1), c = cx(Math.min(y, 125)) + sw * k * k * 1.6, wob = y > hem - 2 && fl > 4 ? 1 : 0;
      for (x = -Math.floor(w); x <= Math.floor(w); x++) {
        if (O.slit && y > 158) { var sl = (y - 158) * 0.12 + 1.5, sx = -hi * 0.42 - (y - 158) * 0.02; if (Math.abs(x - sx) < Math.min(sl, 9)) continue; }
        if (wob && Math.sin(x * 0.7) > 0.5 && y === hem) continue;
        var h0 = H(x, y, w), nx = -(H(x + 1, y, w) - H(x - 1, y, w)) * 0.5, ny = -(H(x, y + 1, w2) - h0) * 0.6, nl = 1 / Math.sqrt(nx * nx + ny * ny + 1), l = (nx * LX + ny * LY + LZ) * nl + 0.05 - k * 0.05;
        var t = tone(l, O.T2), col = O.r2[t];
        if (O.fab === 'sequin') { var z = n1(x * 7.3 + y * 31.7 + 400); if (z > 0.86) col = mix(O.r2[5], 0xffffff, 0.5); else if (z < 0.2) col = O.r2[Math.max(0, t - 1)]; }
        if (O.print) { var pz = ((x + 200) % 9) + ((y * 3 + Math.floor((x + 200) / 9) * 4) % 9) * 9; if (pz === 30 || pz === 31 || pz === 40) col = O.trim[Math.min(4, t)]; }
        if (y > hem - 2) col = O.r2[Math.max(0, t - 1)];
        b.part = O.bot === 'dress' ? P_TOP : P_BOT; b.s(ox + x + c, oy + y, col);
      }
    }
  }

  // ------------------------------------------------------------------ the head
  var FACE = {
    oval: [[1, 2.5], [-1, 5.0], [-4, 8.6], [-8, 11.6], [-13, 14.0], [-19, 15.5], [-26, 16.0], [-33, 15.8], [-39, 14.0], [-43, 10.5], [-46, 4]],
    heart: [[1, 2.0], [-1, 4.2], [-4, 7.6], [-8, 10.9], [-13, 13.9], [-19, 15.9], [-26, 16.5], [-33, 16.2], [-39, 14.2], [-43, 10.5], [-46, 4]],
    round: [[1, 3.2], [-1, 6.2], [-4, 9.9], [-8, 12.9], [-13, 15.0], [-19, 16.1], [-26, 16.3], [-33, 15.8], [-39, 13.8], [-43, 10.2], [-46, 4]],
    square: [[1, 3.8], [-1, 6.4], [-4, 9.8], [-8, 12.8], [-13, 14.6], [-19, 15.6], [-26, 15.9], [-33, 15.7], [-39, 14.0], [-43, 10.5], [-46, 4]],
    long: [[1.5, 2.6], [-1, 5.2], [-4, 8.4], [-8, 11.2], [-13, 13.4], [-19, 14.8], [-26, 15.3], [-33, 15.1], [-39, 13.5], [-43, 10.2], [-46, 4]]
  };
  function flipC(P) { return curve(P.slice().sort(function (a, b) { return a[0] - b[0]; })); }
  var FC = {}; Object.keys(FACE).forEach(function (k) { FC[k] = flipC(FACE[k]); });
  // where a point of the head lands (it tilts as a shear, so the pixels stay clean)
  function headMap(p, ox, oy, cx) { var hx0 = ox + cx(0) + p.turn * 1.2, hy0 = oy + p.nod - (p.breath > 0.5 ? 1 : 0), tl = p.tilt; return function (x, y) { var X = Math.round(x) + Math.round(-(y + 2) * tl * 0.11); return [hx0 + X, hy0 + y + Math.round(X * tl * 0.045)]; }; }
  function head(b, f, p, M) {
    var hw = FC[f.face], sk = f.skin, S = function (x, y, c) { var q = M(x, y); b.s(q[0], q[1], c); }, On = function (x, y, c) { var q = M(x, y); b.on(q[0], q[1], c); }, Ti = function (x, y, c, k) { var q = M(Math.round(x), Math.round(y)); b.tint(q[0], q[1], c, k); };
    var tr = p.turn * 2.6, x, y, i, t;
    // ears
    b.part = P_HEAD - 1; [-1, 1].forEach(function (s) { for (y = -25; y <= -15; y++) for (x = 0; x < 4; x++) { var e = 1 - Math.pow((y + 20) / 5.6, 2) - Math.pow((x - 0.6) / 3, 2); if (e > 0) S(s * (hw(-20) - 0.5 + x), y, sk[s < 0 ? 3 : 2]); } });
    b.part = P_HEAD;
    for (y = -46; y <= 1; y++) { var w = hw(y); for (x = -Math.floor(w + 0.3); x <= Math.floor(w + 0.3); x++) {
      var u = x / (w + 0.8), v = (y + 24) / 27, z = Math.sqrt(Math.max(0.02, 1 - u * u * 0.80 - v * v * 0.46)), l = (u * 0.80 * LX + v * 0.42 * LY + z * LZ) * 1.02 + 0.125 - (u > -0.62 && v < 0.2 ? 0.02 : 0);
      // cheekbones catch it, the jaw under them turns away
      [-1, 1].forEach(function (s) { var d = Math.pow((x - s * 9.6 - tr * 0.6) / 4.6, 2) + Math.pow((y + 15.5) / 3.2, 2); if (d < 1) l += 0.09 * (1 - d); });
      if (y > -10 && Math.abs(u) > 0.70) l -= 0.10;
      S(x, y, sk[clamp(tone(l), 1, 5)]);
    } }
    // blush
    var bl = 0.16 + p.blush * 0.34; [-1, 1].forEach(function (s) { for (y = -17; y <= -11; y++) for (x = -5; x <= 5; x++) { var d = (x * x) / 24 + Math.pow(y + 14, 2) / 9; if (d < 1) Ti(s * 10.2 + tr * 0.7 + x, y, f.sk >= 4 ? 0xc0304a : 0xff5a70, bl * (1 - d * 0.7)); } });
    // eyes
    var EY = -21, eh = f.eyeH, ec = hx({ brown: '#6a3c1c', dark: '#3a2114', hazel: '#8a7030', green: '#3f8a56', blue: '#3c78c0', gray: '#74889c', amber: '#b0701e' }[f.lk.eye] || '#6a3c1c'), ln = 0x1c0f1a, W = f.eyeW;
    [-1, 1].forEach(function (s) {
      var ex = s * 8.1 + tr + (s * tr < 0 ? s * -0.3 : 0), op = clamp(p.open, 0, 1.35), sq = p.squint, cat = f.cat + 0.5;
      var up = function (t) { return -eh * op * (1 - Math.pow(Math.abs(t), 2.1)) - cat * Math.max(-0.15, t * s) * 1.0; }, lo = function (t) { return (1.9 - sq * 1.7) * (1 - t * t) - cat * Math.max(0, t * s) * 0.8; };
      var gx = p.gx * 2.0, gy = p.gy * 1.1;
      if (op < 0.2) {   // shut: a soft lash line, up when she's laughing, down when she isn't
        var cu = sq > 0.5 ? -2.4 : 1.5; for (i = -W; i <= W; i++) { var t = i / W, yy = cu * (1 - t * t) + 0.4; S(ex + i, EY + yy, ln); if (Math.abs(t) < 0.75) S(ex + i, EY + yy + (sq > 0.5 ? 0 : -1), mix(sk[2], ln, sq > 0.5 ? 1 : 0.35)); }
        S(ex + s * (W + 1), EY + (sq > 0.5 ? 0 : -0.4), ln); S(ex + s * (W + 2), EY + (sq > 0.5 ? -1 : -1), ln); if (sq <= 0.5) [-3, 0, 3].forEach(function (d) { S(ex + d, EY + 3, mix(ln, sk[2], 0.3)); });
      } else {
        for (i = -W; i <= W; i++) {
          var t2 = i / (W + 0.4), a = Math.round(up(t2)), c = Math.round(lo(t2));
          for (y = a; y <= c; y++) {
            var ix = i - gx, iy = y - gy + 0.7, d2 = ix * ix + iy * iy * 0.92, col = y === a ? 0xd8c8cc : 0xfaf5f0;
            if (d2 < 12.4) { col = d2 < 2.9 ? 0x120810 : d2 > 8.6 ? mix(ec, 0x100810, 0.62) : iy > 0.4 ? mix(ec, 0xffffff, 0.24) : ec; if (y <= a + 1) col = mix(col, 0x100810, 0.42); }
            S(ex + i, EY + y, col);
          }
          // lashes on top, a wing at the outer corner, a thin line below at the outer half
          S(ex + i, EY + a - 1, ln); if (Math.abs(t2) < 0.86) S(ex + i, EY + a - 2, t2 * s > -0.35 ? ln : mix(ln, sk[2], 0.45));
          On(ex + i, EY + c + 1, mix(sk[2], ln, t2 * s > 0.1 ? 0.34 : 0.08));
          if (Math.abs(t2) < 0.9 && op > 0.6) On(ex + i, EY + a - 4 - (t2 * s > 0.2 ? 0 : 0), mix(sk[2], f.lk.shadowC ? hx(f.lk.shadowC) : 0x6a2840, 0.22));
          if (f.lk.liner && Math.abs(t2) < 0.8 && op > 0.6) Ti(ex + i, EY + a - 3, f.lk.shadowC ? hx(f.lk.shadowC) : 0x7a3048, 0.4);
        }
        var oy2 = Math.round(up(1)); S(ex + s * (W + 1), EY + oy2 - 1, ln); S(ex + s * (W + 1), EY + oy2 - 2, ln); S(ex + s * (W + 2), EY + oy2 - 2, ln); if (f.lk.liner) S(ex + s * (W + 3), EY + oy2 - 3, ln);
        if (op > 0.45) { S(ex + gx - 1, EY + Math.max(Math.round(up(0)), Math.round(-1.6 + gy)), 0xffffff); S(ex + gx, EY + Math.max(Math.round(up(0)), Math.round(-1.6 + gy)), 0xffffff); S(ex + gx + 1, EY + Math.min(1, Math.round(0.6 + gy)), mix(ec, 0xffffff, 0.55)); }
      }
      // brows
      var bc = mix(hx(f.lk.hc && F.lum(hx(f.lk.hc)) > 0.62 ? mix(hx(f.lk.hc), 0x5a3a1a, 0.55) : f.lk.hc || '#2a1a12'), 0x1a0e12, 0.42), by = EY - 9 - p.browY * 1.8;
      for (i = -5; i <= 6; i++) { var bt = i / 5.5, arch = -f.brow * 2.0 * (1 - Math.pow(bt - 0.3, 2) * (bt < 0.3 ? 0.85 : 1.5)), yb = by + arch * 0.8 - p.browA * bt * -2.1 + 1.2, xx = ex + s * i; S(xx, yb, bc); if (i < 3 + f.browT && i > -5) S(xx, yb + 1, i < -3 ? mix(bc, sk[3], 0.5) : bc); else if (i <= 5) On(xx, yb + 1, mix(bc, sk[3], 0.6)); }
    });
    // the nose: hardly there. Its shadow side, the tip, two nostrils
    var nx = tr * 1.3; for (y = -19; y < -13; y++) On(nx + 1.6 + (y + 19) * 0.12, y, mix(sk[3], sk[2], y < -16 ? 0.45 : 0.8));
    On(nx - 0.6, -14, sk[5]); On(nx - 0.6, -15, sk[4]); On(nx - 0.6, -13, sk[4]);
    for (i = -f.nose; i <= f.nose; i++) On(nx + i, -11, sk[2]); On(nx - f.nose, -11, sk[1]); On(nx + f.nose, -11, sk[1]); On(nx - f.nose - 1, -12, sk[2]); On(nx + f.nose + 1, -12, sk[2]); On(nx + f.nose + 1, -13, sk[2]);
    // the mouth: two lips from curves; it opens, it smiles, one corner can go up on its own
    var lip = hx(f.lk.lip || '#c43a5a'); if (f.sk >= 4) lip = mix(lip, 0x7a1a30, 0.25); var lr = ramp(lip), mo = p.mouth, sm = p.smile, mw = f.lipW + sm * 1.7 - p.pout * 1.2 - (mo > 0.6 && sm < 0.3 ? 1.4 : 0), my = -5.6 + (mo > 0.5 ? -0.4 : 0), mxx = tr * 1.1, full = f.lipF;
    var n = Math.ceil(mw); for (i = -n; i <= n; i++) {
      t = clamp(i / mw, -1, 1); if (Math.abs(i) > mw + 0.35) continue; var k = 1 - t * t, lift = -(sm * 2.9 + (t > 0 ? p.smirk * 2.3 : -p.smirk * 0.5)) * Math.pow(Math.abs(t), 1.7) + (sm < 0 ? 0 : 0), mid = my + lift, gap = mo * 4.6 * Math.pow(k, 0.6), cup = Math.exp(-t * t * 26) * 0.8, ut = full * (1.75 * Math.pow(k, 0.9) - cup), lt = full * 2.5 * Math.pow(k, 0.8);
      var yT = Math.round(mid - gap * 0.3 - ut), yM = Math.round(mid - gap * 0.3), yN = Math.round(mid + gap * 0.7), yB = Math.round(mid + gap * 0.7 + lt);
      for (y = yT; y < yM; y++) On(mxx + i, y, t < 0.15 ? lr[2] : mix(lr[2], lr[1], 0.5));
      if (gap > 0.9) { for (y = yM; y <= yN; y++) On(mxx + i, y, p.teeth && y < yM + (sm > 0.3 ? 2 : 1) && Math.abs(t) < 0.86 ? 0xfbf6f0 : y > yN - 1 && gap > 3 ? 0xb8404e : 0x4a1220); } else On(mxx + i, yM, Math.abs(t) > 0.92 ? mix(sk[1], lr[1], 0.5) : lr[0]);
      for (y = Math.max(yN + (gap > 0.9 ? 1 : 1), yM + 1); y <= yB; y++) On(mxx + i, y, y === yB ? lr[2] : t < 0.35 && t > -0.55 && y === yN + 1 ? lr[5] : lr[3]);
      if (Math.abs(t) < 0.6) On(mxx + i, yB + 1, sk[2]);
    }
    if (sm > 0.35) { [-1, 1].forEach(function (s) { On(mxx + s * (mw + 1.2), my - sm * 3.3 - (s > 0 ? p.smirk * 2 : 0), sk[1]); if (f.dimple || sm > 0.8) On(mxx + s * (mw + 2.4), my - sm * 3.3 - 1, sk[2]); }); } else if (sm < -0.2) [-1, 1].forEach(function (s) { On(mxx + s * (mw + 0.8), my - sm * 2.4, sk[1]); });
    if (f.lk.mole) On(8 + tr, -8, sk[0]); if (f.lk.freck) for (i = 0; i < 12; i++) On(tr + (i % 2 ? 1 : -1) * (4 + (i * 5) % 8), -16 + (i * 3) % 4, mix(sk[2], 0x8a4a2a, 0.4));
    if (p.tear > 0) [-1, 1].forEach(function (s) { var q = (p.tear * 17 + (s > 0 ? 6 : 0)) % 15; for (i = 0; i < 3; i++) On(s * 9 + tr, EY + 3 + q + i, i === 1 ? 0xe4f8ff : 0x9ad4f4); });
  }

  // ------------------------------------------------------------------ hair
  // the tone of a strand: which strand it is (s), how far round the head (u), and the shine
  function strand(f, s, u, sh) { var l = 0.60 + (n1(s + 50) - 0.5) * 0.62 + (n1(s * 2.7 + 9) - 0.5) * 0.24 - u * u * 0.24 - u * 0.06 + (sh || 0); return f.hair[tone(l, [0.24, 0.42, 0.60, 0.88, 1.02])]; }
  function curlTone(f, x, y, u, big) { var a = Math.sin(x * 0.95 * big + Math.sin(y * 0.8 * big) * 1.7 + f.seed % 7) + Math.sin(y * 1.05 * big + Math.sin(x * 0.7 * big) * 1.9), l = 0.60 + a * 0.17 - Math.abs(u) * 0.12 - u * 0.1; return f.hair[tone(l, [0.28, 0.45, 0.62, 0.86, 1.0])]; }
  var LONG = { long: 1, wavy: 1, bangs: 1, braids: 1 };
  function hairLen(f) { return (f.style === 'braids' ? 74 : f.style === 'curly' ? 34 : f.style === 'bob' ? 5 : 62) * (f.style === 'bob' ? 1 : f.len); }
  function hairBack(b, f, p, M, st) {
    var L = hairLen(f), x, y; b.part = P_BACK;
    var sway = function (y) { var k = clamp((y + 10) / 70, 0, 1.3); return p.hairX * k * k * 3; };
    var put = function (x, y, c) { var q = y < 0 ? M(x, y) : null; if (!q) { var z = M(x, -1); q = [z[0] + sway(y), z[1] + y + 1]; } b.s(q[0], q[1], c); };
    if (LONG[st] || st === 'bob') {
      var C = st === 'bob' ? [[-50, 3], [-47, 12], [-41, 19], [-32, 21.5], [-18, 22.5], [-6, 23.5], [L, 22]] : [[-50, 3], [-47, 12], [-41, 18.5], [-32, 21], [-18, 21.5], [0, 22.5], [18, 25], [L - 14, 24], [L, 14]], hw = curve(C);
      for (y = -49; y <= L; y++) { var w = hw(y) + (st === 'wavy' ? Math.sin(y * 0.20 + 1) * 2.6 + 1.5 : 0); for (x = -Math.floor(w); x <= Math.floor(w); x++) { var u = x / w; if (y > L - 7 && n1(x * 0.8 + 3) * 7 < y - (L - 7)) continue; if (st === 'braids') { put(x, y, braid(f, x + 60, y, u)); continue; } put(x, y, mix(strand(f, (u * 13 + (st === 'wavy' ? Math.sin(y * 0.2) * 1.1 : 0)) * 0.9, u, -0.10), 0x140a18, 0.14)); } }
    } else if (st === 'curly' || st === 'afro') {
      var cyy = st === 'afro' ? -31 : -20, rx = st === 'afro' ? 33 : 29, ry = st === 'afro' ? 31 : 36;
      for (y = Math.floor(cyy - ry - 5); y <= cyy + ry + 5; y++) for (x = -rx - 6; x <= rx + 6; x++) { var an = Math.atan2(y - cyy, x), rr = 1 + 0.055 * Math.sin(an * 13 + f.seed % 5) + 0.04 * Math.sin(an * 23), d = Math.pow(x / (rx * rr), 2) + Math.pow((y - cyy) / (ry * rr), 2); if (d < 1) put(x, y, curlTone(f, x, y, x / rx, st === 'afro' ? 1.25 : 0.8)); }
    } else if (st === 'pony') {
      var X = 15, q = [[6, -47, 5], [18, -48, 6.5], [26 + p.hairX, -32, 7.5], [27 + p.hairX * 2, -8, 8.5], [24 + p.hairX * 3.4, 18, 7], [27 + p.hairX * 4.4, 40 * f.len, 2]].map(function (a) { var m = M(a[0], a[1]); return [m[0], m[1], a[2]]; });
      limb(b, spline(q, 26), function (t, u) { return flat(strand(f, u * 6 + t * 0.8, u, t < 0.35 ? 0.1 : 0)); }); void X;
    } else if (st === 'bun' || st === 'updo') { ball(b, f, M, 0, -51, 10.5, 9); } else if (st === 'buns2') { ball(b, f, M, -15, -47, 8, 7.5); ball(b, f, M, 15, -47, 8, 7.5); }
  }
  function flat(c) { return [c, c, c, c, c, c]; }
  function braid(f, x, y, u) { var col = Math.floor(x / 4), k = x % 4, yy = (y + 100 + (col % 2) * 3) % 6, l = 0.66 - u * u * 0.2 - u * 0.08 + (k === 0 ? -0.42 : 0) + (yy === 0 ? -0.2 : yy === 2 ? 0.2 : 0) + (k === 1 ? 0.05 : 0); return f.hair[tone(l, [0.28, 0.45, 0.62, 0.80, 0.95])]; }
  function ball(b, f, M, cx, cy, rx, ry) { for (var y = -Math.ceil(ry); y <= ry; y++) for (var x = -Math.ceil(rx); x <= rx; x++) { var d = x * x / (rx * rx) + y * y / (ry * ry); if (d > 1) continue; var q = M(cx + x, cy + y), a = Math.atan2(y, x); b.s(q[0], q[1], strand(f, a * 2.2 + Math.sqrt(d) * 5, x / rx * 0.9, -y / ry * 0.22)); } }
  function hairFront(b, f, p, M, st) {
    var hw = FC[f.face], x, y, h, part = f.part, S = function (x, y, c) { var q = M(x, y); b.s(q[0], q[1], c); }; b.part = P_HAIR;
    var fringe = st === 'bangs' || st === 'bob', slick = st === 'pony' || st === 'bun' || st === 'buns2' || st === 'updo', cur = st === 'curly' || st === 'afro', vol = slick ? 1.6 : st === 'pixie' ? 3 : cur ? 6 : 3.6;
    var cap = curve([[-52, 0], [-50, 6 + vol], [-47, 11 + vol], [-42, 15 + vol * 0.9], [-36, 16.3 + vol * 0.8], [-28, 16.6 + vol * 0.8], [-18, 16.2 + vol * 0.8], [-8, 15.5 + vol * 0.8]]), topY = -46 - vol;
    // the hairline
    var HL = function (x) {
      var ax = Math.abs(x);
      if (fringe) return ax < 13 ? -28.6 + (n1(x * 0.9 + 5) - 0.5) * 2.2 + ax * ax * 0.012 : -26 + (ax - 13) * 6.5;
      if (slick) return -38.6 + Math.pow(ax / 16, 3.2) * 15;
      if (cur) return -36 + Math.sin(x * 1.1 + f.seed % 4) * 1.4 + Math.pow(ax / 15.5, 4) * 20;
      if (st === 'pixie') return x < 8 ? -33.5 + (8 - x) * 0.30 + (n1(x * 0.8) - 0.5) * 2 + Math.pow(Math.max(0, -x - 9) / 6, 2) * 8 : -36 + Math.pow((x - 8) / 8, 2) * 15;
      var d = x - part, side = d < 0 ? 16 + part : 16 - part, q = clamp(Math.abs(d) / side, 0, 1.3); return -41 + 14 * Math.pow(q, 1.5) + (q > 0.8 ? (q - 0.8) * 60 : 0);
    };
    for (y = Math.floor(topY); y <= -9; y++) { var w = cap(y + (vol - 4) * -0 ); for (x = -Math.floor(w); x <= Math.floor(w); x++) {
      var h = HL(x); if (y > h) continue; var u = x / w;
      if (cur) { S(x, y, curlTone(f, x, y, u, st === 'afro' ? 1.25 : 0.8)); continue; }
      if (st === 'braids') { var bx = (x - part) / (y + 74) * 30; S(x, y, braid(f, bx + 100, Math.hypot(x - part, (y + 52) * 1.2), u)); continue; }
      var s, sh;
      if (fringe) { s = x * 0.62 + (y < -44 ? 0 : 0); sh = Math.abs(y + 41 + x * x * 0.012) < 2.2 ? 0.26 : 0; }
      else if (slick) { s = Math.atan2(x, y + 72) * 26; sh = Math.abs(y + 42 + x * x * 0.02) < 1.8 ? 0.22 : 0; }
      else { var dx = x - part; s = Math.atan2(dx, (y + 51) * 0.9 + 6) * 7 * (dx < 0 ? 1 : 1.03) + (dx < 0 ? 20 : 0); sh = Math.abs(Math.hypot(dx * 0.8, y + 50) - 11) < 2 ? 0.24 : 0; if (Math.abs(dx) < 0.8 && y < -39 && y > topY + 1) sh = -0.5; }
      S(x, y, strand(f, s, u, sh));
    } }
    // its shadow on the forehead and down the temples
    for (x = -15; x <= 15; x++) { h = HL(x); for (var k = 1; k <= 2; k++) { var q = M(x, Math.floor(h) + k); if (Math.abs(x) < hw(h + k)) b.tint(q[0], q[1], f.skin[1], k === 1 ? 0.62 : 0.3); } }
    // what hangs down the sides of the face
    if (st === 'bob' || st === 'bangs' || st === 'long' || st === 'wavy' || st === 'braids') [-1, 1].forEach(function (s) {
      var end = st === 'bob' ? 4 : 0; for (y = -30; y <= end; y++) { var e = hw(clamp(y, -46, -9)), a = st === 'bob' ? e - 2.2 : e - (y > -14 ? 0.8 : 1.6), z = 22 + (y > -20 ? 0.6 : 0) + (st === 'wavy' ? Math.sin(y * 0.24 + 1) * 1.6 : 0); if (st === 'bob' && y > -2) z -= (y + 2) * 0.4; for (x = Math.round(a); x <= z; x++) { if (st === 'braids') S(s * x, y, braid(f, s * x + 100, y, s * 0.6)); else S(s * x, y, strand(f, s * x * 0.62 + (st === 'wavy' ? Math.sin(y * 0.24) * 0.9 : 0), s * 0.55 + (x < a + 1 ? 0.5 : 0), Math.abs(y + 27) < 2 ? 0.16 : 0)); } }
    });
    if (st === 'pixie') [-1, 1].forEach(function (s) { for (y = -30; y <= -17; y++) for (x = 14; x < 18 - (y + 30) * 0.12; x++) S(s * x, y, strand(f, s * x, s * 0.6, 0)); });
    if (slick) [-1, 1].forEach(function (s) { if (st === 'updo' || st === 'bun') { var t = spline([[s * 13.5, -33, 1.1], [s * 15.6, -22, 1.2], [s * 14.6, -10, 1], [s * 16.6 + p.hairX, -1, 0.7]].map(function (a) { var q = M(a[0], a[1]); return [q[0], q[1], a[2]]; }), 14); limb(b, t, flat(f.hair[2])); } });
  }
  // the lengths that fall over her shoulders, in front
  function locks(b, f, p, M, st) {
    if (!LONG[st]) return; var L = hairLen(f), base = M(0, -1), sides = f.seed % 3 === 0 ? [-1] : f.seed % 3 === 1 ? [1] : [-1, 1]; b.part = P_LOCK;
    sides.forEach(function (s, k) {
      var sw = function (y) { return p.hairX * Math.pow(clamp((y + 10) / 70, 0, 1.3), 2) * 3.4; }, n = [[17.5, -24, 3.6], [18.6, -8, 4.6], [18.8, 8, 5.6], [17.6, 24, 6.8], [15.6, 40, 6.6], [14.8, L - 6, 5], [14, L + 5, 1.2]].filter(function (a, i) { return i !== 4 || L > 50; });
      var q = n.map(function (a) { if (a[1] < 0) { var m = M(s * a[0], a[1]); return [m[0], m[1], a[2]]; } return [base[0] + s * a[0] + sw(a[1]) + (st === 'wavy' ? Math.sin(a[1] * 0.17 + k) * 2.6 : 0), base[1] + a[1] + 1, a[2] * (st === 'braids' ? 1.05 : 1)]; });
      limb(b, spline(q, 34), function (t, u, x, y) { return flat(st === 'braids' ? braid(f, Math.round(u * 6 + 60), Math.round(t * 110), u * 0.5) : strand(f, u * 4.6 + s * 9 + (st === 'wavy' ? Math.sin(t * 16) * 0.8 : 0), u * 0.7 * s, Math.abs(t - 0.36) < 0.05 ? 0.2 : 0)); });
    });
  }
  function jewelry(b, f, O, p, M, ox, oy, cx) {
    var lk = f.lk, g = lk.metal === '#d8d8e0' || lk.metal === 'silver' ? [0x8a90a0, 0xd4dae6, 0xffffff] : [0xa8781e, 0xf0c040, 0xfff0b0], hw = FC[f.face](-15), i, y; b.part = P_LOCK + 2;
    var bare = ['turtle', 'hood', 'crew', 'jersey'].indexOf(O.neck) < 0;
    [-1, 1].forEach(function (s) { var X = s * (hw + 1.6), S = function (x, y, c) { var q = M(X + x, y); b.s(q[0] + (y > -10 ? p.hairX * 0.6 : 0), q[1], c); }; if (f.style === 'bob' || LONG[f.style]) X = s * (hw + 0.2);
      if (lk.acc === 'hoops') for (i = 0; i < 26; i++) { var a = i / 26 * 6.283; S(Math.cos(a) * 3.4, -9 + Math.sin(a) * 4.2, g[a > 3.4 && a < 5 ? 2 : i % 9 ? 1 : 0]); }
      else if (lk.acc === 'studs') { S(0, -14, 0xffffff); S(s, -14, 0xbfe8ff); S(0, -13, 0xa8c8e0); } else if (lk.acc === 'drops') { for (i = 0; i < 6; i++) S(0, -14 + i, g[i % 2]); S(0, -8, 0xffffff); S(-1, -7, 0xbfe0f8); S(0, -7, 0xffffff); S(1, -7, 0xa0c8e8); S(0, -6, 0xbfe0f8); } });
    if (!bare) return; var C = cx(20), N = function (x, y, c) { b.on(ox + C + x, oy + y, c); };
    if (lk.neck === 'choker') for (i = -7; i <= 7; i++) { N(i, 11 + (1 - i * i / 49) * 1.6, 0x1a1018); N(i, 12 + (1 - i * i / 49) * 1.6, 0x1a1018); }
    else if (lk.neck && lk.neck !== 'none') { for (i = -10; i <= 10; i++) { y = 15.5 + (1 - i * i / 100) * (lk.neck === 'pendant' ? 10 : 6.5) - (Math.abs(i) > 8 ? 1 : 0); if (lk.neck === 'pearls') { N(i, y, i % 2 ? 0xfffaf0 : 0xc8bcb4); N(i, y + 1, i % 2 ? 0xe0d4cc : 0xb0a4a0); } else N(i, y, g[(i + 20) % 3 ? 1 : 2]); } if (lk.neck === 'pendant') { N(0, 27, 0xffffff); N(-1, 27, 0xbfe0f8); N(1, 27, 0xa0c8e8); N(0, 28, 0xbfe0f8); } }
  }

  // ------------------------------------------------------------------ all of her
  // opt: { w, h, cx, cy (her chin), outfit, legs: draw below the waist, style: another hairstyle, buf: reuse, into: a canvas, ring, veil }
  function render(f, pose, o) {
    o = o || {}; var p = Object.assign({}, F.REST, pose), O = o.outfit || F.outfit(f), w = o.w || 180, h = o.h || 200, b = o.buf || new F.Buf(w, h), ox = o.cx == null ? w / 2 : o.cx, oy = o.cy == null ? 56 : o.cy, cx = center(p), M = headMap(p, ox, oy, cx), st = o.style || f.style, k = f.B.ar; oy -= 3;
    b.clear();
    if (O.neck === 'hood') { b.part = 1; F.ell(b, ox + cx(10), oy + 12, 25, 12, [O.r[0], O.r[1], O.r[1], O.r[2], O.r[2], O.r[3]]); }
    hairBack(b, f, p, M, st);
    if (o.veil) veil(b, M, ox, oy);
    if (o.legs !== false) { legs(b, f, O, p, ox, oy, cx); }
    // arms that are behind her back come first
    var sh = function (s) { return [ox + cx(22) + s * (f.B.sh - 7.4 * k * 0.86 - 1.2), oy + 25.6 - p.shrug * 3 - (p.breath > 0.5 ? 1 : 0)]; };
    var sleeve = O.sl, big = O.big || 0, armPart = P_ARM;
    var drawArm = function (s) {
      var fo = s < 0 ? p.fL : p.fR, W = s < 0 ? [p.hLx, p.hLy] : [p.hRx, p.hRy], S0 = sh(s), w1 = [ox + cx(Math.min(W[1], 60)) + W[0], oy + W[1]], E = F.joint(S0[0], S0[1], w1[0], w1[1], 50, 45 * fo, s < 0 ? (p.eL >= 0 ? 1 : -1) : (p.eR >= 0 ? -1 : 1)), dw = Math.hypot(w1[0] - S0[0], w1[1] - S0[1]); var mx = 49.6 + 45 * fo; if (dw > mx) w1 = [S0[0] + (w1[0] - S0[0]) * mx / dw, S0[1] + (w1[1] - S0[1]) * mx / dw];
      var ek = s < 0 ? p.kL : p.kR; if (ek > 0) { var ex = ox + cx(40) + (s < 0 ? p.eLx : p.eRx), ey = oy + (s < 0 ? p.eLy : p.eRy); E = [lerp(E[0], ex, ek), lerp(E[1], ey, ek)]; w1 = [lerp(w1[0], ox + cx(Math.min(W[1], 60)) + W[0], ek), lerp(w1[1], oy + W[1], ek)]; }
      b.part = armPart; var a0 = armPart, lim = oy + 48;
      F.arm(b, S0, E, w1, k, f.skin);
      if (O.neck === 'jacket') { b.part = armPart + 1; F.arm(b, S0, E, w1, k * 1.24, function (t) { return t < 0.93 ? O.rj : null; }, { T: O.Tj }); }
      else if (sleeve) { b.part = armPart + 1; var c0 = sleeve === 'long' ? 0.94 : sleeve === 'short' ? 0.30 : 0.27; F.arm(b, S0, E, w1, k * (1.10 + big * 0.085) + (sleeve === 'short' ? 0.1 : 0), function (t, u, x, y) { if (t > c0 || (sleeve === 'off' && t < 0.13)) return null; if (sleeve === 'lace') return (Math.round(x) + Math.round(y)) % 3 === 0 || Math.sin(x * 0.9) * Math.sin(y * 0.7) > 0.45 ? O.r : null; if (O.fab === 'knit' && Math.round(u * 5) % 2 === 0) return [O.r[0], O.r[1], O.r[1], O.r[2], O.r[3], O.r[4]]; return O.r; }, { T: O.T }); }
      // the shoulder belongs to the body: no line between them above the armpit
      var X0 = Math.floor(S0[0] - 12), X1 = Math.ceil(S0[0] + 12), top = sleeve && sleeve !== 'off' && sleeve !== 'lace' || O.neck === 'jacket' ? (O.neck === 'jacket' ? P_TOP + 1 : P_TOP) : P_TORSO;
      for (var y = Math.max(0, Math.floor(oy + 10)); y < lim && y < b.h; y++) for (var x = Math.max(0, X0); x <= X1 && x < b.w; x++) { if ((x - S0[0]) * -s < (y - oy - (top === P_TORSO ? 45 : 27)) * 0.9) continue; var i = y * b.w + x; if (b.p[i] === a0 || b.p[i] === a0 + 1) b.p[i] = b.p[i] === a0 && top === P_TORSO ? P_TORSO : top; }
      b.part = armPart + 3; var ang = s < 0 ? p.aL : p.aR; F.hand(b, w1[0], w1[1], ang, 1.0 * Math.sqrt(k), s, s < 0 ? p.gL : p.gR, f.skin, { nail: f.nail, ring: o.ring && s > 0 });
      armPart = b.part + 2;
    };
    if (p.frontL < 0) drawArm(-1); if (p.frontR < 0) drawArm(1);
    if (o.legs !== false) skirt(b, f, O, p, ox, oy, cx);
    torso(b, f, O, p, ox, oy, cx);
    head(b, f, p, M);
    if (p.frontL === 0) { var ap = armPart; drawArm(-1); void ap; } if (p.frontR === 0) drawArm(1);
    hairFront(b, f, p, M, st); locks(b, f, p, M, st); jewelry(b, f, O, p, M, ox, oy, cx);
    if (o.prop) o.prop(b, { ox: ox, oy: oy, M: M, cx: cx });
    b.part = Math.max(armPart, 120); armPart = b.part;
    if (p.frontL > 0) drawArm(-1); if (p.frontR > 0) drawArm(1);
    if (o.prop2) o.prop2(b, { ox: ox, oy: oy, M: M, cx: cx });
    b.finish();
    return o.noCanvas ? b : b.canvas(o.into);
  }
  function veil(b, M, ox, oy) { b.part = 1; for (var y = -50; y < 90; y++) { var w = 20 + (y + 50) * 0.24; for (var x = -w; x <= w; x++) if ((Math.round(x) + y) % 2 === 0 || Math.abs(x) > w - 1.5) { var q = M(x, Math.min(y, -1)); b.s(q[0], oy + y, Math.abs(x) > w - 1.5 ? 0xffffff : 0xe8e4f0); } } }

  // her pictures. n: 0 the profile photo (waist up, where she works), 1 the whole outfit out somewhere, 2 a selfie
  var PLACE1 = ['rooftop', 'beach', 'gallery', 'paris', 'cafe', 'yacht', 'club', 'fair', 'museum', 'court'], PCACHE = {}, PKEYS = [];
  function photo(f, o) {
    o = o || {}; var n = o.n || 0, w = o.w || 168, h = o.h || 210, key = [f.seed, f.style, f.lk.hc, n, w, h, o.v || '', o.mood || '', o.bg === false ? 1 : 0].join(':'); if (PCACHE[key]) return PCACHE[key];
    var c = document.createElement('canvas'); c.width = w; c.height = h; var g = c.getContext('2d'), r = F.rng(f.seed + n * 77), PL = HR.Places, LG = HR.LoveGfx, sm = [0.6, 0.75, 0.5][Math.floor(r() * 3)];
    var pose = [{ hip: 5, tilt: 2, hLx: -25, hLy: 82, aL: 0.6, gL: 'fist', hRx: 31, hRy: 118, smile: sm }, { hip: -4, tilt: -2, hLx: -5, hLy: 104, hRx: 6, hRy: 105, aL: 1.15, aR: 2.0, smile: sm }, { tilt: 3, frontR: 1, kR: 1, eRx: 32, eRy: 72, hRx: 13, hRy: 14, aR: -2.1, gR: 'cup', smile: sm }, { tilt: -2, frontR: 1, kR: 1, eRx: 40, eRy: 52, hRx: 28, hRy: -3, aR: -2, gR: 'soft', smile: 0.6 }, { hip: 5, smile: 0.25, smirk: 0.8, open: 0.8, hLx: 18, hLy: 66, hRx: -18, hRy: 71, fL: 0.96, fR: 0.96, aL: -0.25, aR: 3.35 }][n === 2 ? 0 : Math.floor(r() * 5)];
    if (n === 2) pose = { tilt: 4, frontR: 1, kR: 1, eRx: 38, eRy: 54, hRx: 36, hRy: -2, aR: -1.4, gR: 'peace', smile: 1, mouth: 0.25 };
    if (o.mood === 'mad') pose = { hLx: 18, hLy: 66, hRx: -18, hRy: 71, fL: 0.96, fR: 0.96, aL: -0.25, aR: 3.35, browA: 1, smile: -0.5, open: 0.85 };
    if (n === 0 && !o.v) {   // the backdrop of her job, out of focus
      if (o.bg !== false && LG && LG.backdrop) { g.imageSmoothingEnabled = true; g.drawImage(LG.backdrop(f.lk), 0, 0, w, h); g.fillStyle = 'rgba(12,8,28,0.18)'; g.fillRect(0, 0, w, h); }
      g.imageSmoothingEnabled = false; g.drawImage(render(f, pose, { w: w, h: h, cx: w / 2, cy: Math.round(h * 0.42), outfit: F.outfit(f, null, 0) }), 0, 0);
    } else if (n === 1) {
      var v = o.v || PLACE1[Math.floor(r() * PLACE1.length)], s = h / 400; if (PL) PL.draw(g, v, 1, -(PL.W * h / PL.H - w) / 2, 0, h / PL.H);
      var fc = render(f, pose, { w: 220, h: 372, cx: 110, cy: 66, outfit: F.outfit(f, v, 1) }); g.imageSmoothingEnabled = true; g.fillStyle = 'rgba(10,6,20,0.3)'; g.beginPath(); g.ellipse(w / 2, h - 11, 30, 5, 0, 0, 7); g.fill(); g.drawImage(fc, w / 2 - 110 * s, h - 372 * s - 4, 220 * s, 372 * s);
    } else {
      v = o.v || ['home', 'beach', 'kitchen', 'court', 'drive', 'cafe', 'studio'][Math.floor(r() * 7)]; if (PL) PL.draw(g, v, 1, -(PL.W * 1.1 - w) / 2, -20, 1.1);
      g.imageSmoothingEnabled = false; g.drawImage(render(f, pose, { w: w, h: h, cx: w / 2, cy: Math.round(h * 0.46), outfit: F.outfit(f, v, 2) }), 0, 0);
    }
    PCACHE[key] = c; PKEYS.push(key); if (PKEYS.length > 90) delete PCACHE[PKEYS.shift()]; return c;
  }
  // her face in a square (a chat, Tweeter)
  function avatar(f, size, mood) { var k = 'av' + f.seed + f.style + f.lk.hc + size + (mood || ''); if (PCACHE[k]) return PCACHE[k]; var c = document.createElement('canvas'); c.width = c.height = 72; var g = c.getContext('2d'), G2 = g.createLinearGradient(0, 0, 0, 72), a = hx(f.lk.tc || '#c8304a'); G2.addColorStop(0, F.css(mix(a, 0xffffff, 0.35))); G2.addColorStop(1, F.css(mix(a, 0x14102a, 0.55))); g.fillStyle = G2; g.fillRect(0, 0, 72, 72); g.drawImage(render(f, mood === 'mad' ? { browA: 1, smile: -0.5, open: 0.85 } : { smile: 0.65, tilt: 1 }, { w: 72, h: 72, cx: 36, cy: 56, outfit: F.outfit(f, null, 0), legs: false }), 0, 0); PCACHE[k] = c; PKEYS.push(k); return c; }

  F.render = render; F.photo = photo; F.avatar = avatar; F.FC = FC; F.digits = digits;
})();
