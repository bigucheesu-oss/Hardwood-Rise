// Hardwood Rise — HR.DynShow (v21): puts an episode of DYNAMITE on the air.
// dynamite.js writes the script (who says what, to whom, with what face, and the graphics); studio.js is the set and
// the camera; this file is the director: it flies the camera in, cuts to whoever is talking, types the dialogue with
// each analyst's own voice blips, lets the others react, and runs the on-screen graphics.
//   HR.DynShow.play(episode, { host, Snd, fast }) -> Promise (resolves when the show is over or skipped)
if (typeof window !== 'undefined') { window.HR = window.HR || {}; }

(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  var X = null;   // the show on air

  function ST() { var s = window.HR && window.HR.Studio; return s && s.mounted && s.mounted() ? s : null; }
  function cast() { return (window.HR.Dynamite && window.HR.Dynamite.CAST) || {}; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function $(q) { return X && X.root ? X.root.querySelector(q) : null; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function lumOf(h) { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; var n = parseInt(h, 16) || 0; return 0.3 * (n >> 16 & 255) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255); }
  function ink(h) { return lumOf(h) > 150 ? '#0a0b10' : '#ffffff'; }
  function chipCol(h) { return lumOf(h) < 46 ? '#3b4260' : h; }     // a near-black team colour still has to read on a dark card

  // ---- a face for the lower third and the pick boards: the analyst's own sprite, cropped to the head
  var faces = {};
  function face(w, mood) {
    var k = w + ':' + (mood || 'smile'); if (faces[k]) return faces[k];
    try {
      var SP = window.HR.Sprites, cv = SP.analyst(w, { mood: mood || 'smile' }), d = SP.analystDims(w), s = 24, c = document.createElement('canvas'); c.width = s; c.height = s;
      var g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(cv, d.cx - 12, d.h - d.headUp - 7, s, s, 0, 0, s, s);
      faces[k] = c.toDataURL();
    } catch (e) { faces[k] = ''; }
    return faces[k];
  }
  function faceImg(w, mood, cls) { var u = face(w, mood); return u ? '<img class="dy-face ' + (cls || '') + '" src="' + u + '" alt="">' : ''; }

  // v23 (Shine): Big Tone and Duke laugh out loud, each in his own voice, one "ha" every time his mouth pops open in the
  // laugh animation (studio onLaugh), so the sound rides the bounce. Tone: deep and breathy from the chest; Duke: high,
  // raspy and quick, and when he runs out of air he wheezes back in. sfx/laugh_*.mp3 are rows of 0.6 s slots, eight
  // syllables then the tail, rendered by music-src/laughs.py.
  var LAUGH = { tone: { src: 'sfx/laugh_tone.mp3', n: 8, max: 7, gain: 0.55 }, duke: { src: 'sfx/laugh_duke.mp3', n: 8, max: 9, gain: 0.5 } }, LBUF = {}, lLoad = null, lPrev = {};
  function loadLaughs(ctx) {
    if (lLoad || !ctx || !window.fetch) return;
    lLoad = Object.keys(LAUGH).map(function (w) {
      return fetch(LAUGH[w].src).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(function (ab) { return new Promise(function (res, rej) { var q = ctx.decodeAudioData(ab, res, rej); if (q && q.catch) q.catch(rej); }); })
        .then(function (b) { LBUF[w] = b; }).catch(function (e) { if (window.console) console.warn('laugh', w, e && e.message || e); });
    });
  }
  function laughSyl(w, n) {
    var L = LAUGH[w], S = X && X.Snd, ctx = S && S.ctx;
    if (!L || !ctx || S.muted || X.fast || !LBUF[w] || n > L.max) return;
    var slot;
    if (n === L.max) slot = L.n;                                  // the tail: out of breath
    else { do { slot = Math.floor(Math.random() * L.n); } while (slot === lPrev[w] && L.n > 1); }
    lPrev[w] = slot;
    try {
      var src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = LBUF[w];
      src.playbackRate.value = n === L.max ? 1 : (n === 0 ? 1.05 : 1 - 0.01 * n) * (0.98 + Math.random() * 0.04);
      g.gain.value = L.gain * (n === 0 ? 1.15 : n === L.max ? 0.8 : Math.max(0.5, Math.pow(0.94, n)));
      src.connect(g); g.connect(ctx.destination); src.start(ctx.currentTime, slot * 0.6, 0.58);
    } catch (e) { /* sound is optional */ }
  }

  // ---- sound: the voices are the game's own letter blips, pitched per analyst; a few studio noises on top
  function sfx(n) {
    var S = X && X.Snd; if (!S || !S.tone || S.muted) return;
    try {
      if (n === 'laugh') { for (var i = 0; i < 7; i++) S.tone(300 + Math.random() * 260, 0.07, 'triangle', 0.022, -60, 0.06 + i * 0.085 + Math.random() * 0.03); if (S.noise) S.noise(0.6, 0.03, 1400); }
      else if (n === 'slam') { S.tone(90, 0.18, 'sine', 0.16, -40); if (S.noise) S.noise(0.08, 0.08, 240); }
      else if (n === 'ding') { S.tone(1319, 0.08, 'square', 0.035); S.tone(1760, 0.2, 'square', 0.035, 0, 0.08); }
      else if (n === 'whoosh') { if (S.noise) S.noise(0.35, 0.06, 1000); }
      else if (n === 'card') { S.tone(660, 0.05, 'square', 0.025); S.tone(990, 0.07, 'square', 0.025, 0, 0.05); }
      else if (n === 'theme') { [196, 247, 294, 392, 494, 587].forEach(function (f, i) { S.tone(f, 0.22, 'sawtooth', 0.03, 0, i * 0.11); S.tone(f * 2, 0.2, 'square', 0.014, 0, i * 0.11); }); S.tone(784, 0.9, 'triangle', 0.05, 0, 0.7); S.tone(98, 1.2, 'sawtooth', 0.03, 0, 0.7); if (S.noise) S.noise(0.5, 0.04, 3000); }
      // v27 the rare moments: a snore (and a softer one while he sleeps on), a phone, Tone's ringtone (his own highlight)
      else if (n === 'snore') { if (S.noise) S.noise(1.0, 0.05, 240); S.tone(64, 0.95, 'sawtooth', 0.05, 16); S.tone(128, 0.8, 'square', 0.01, 10, 0.06); }
      else if (n === 'snore2') { if (S.noise) S.noise(0.8, 0.022, 220); S.tone(60, 0.7, 'sawtooth', 0.022, 10); }
      else if (n === 'ring') { for (var r = 0; r < 2; r++) for (var q = 0; q < 8; q++) S.tone(q % 2 ? 1318 : 1760, 0.045, 'square', 0.028, 0, r * 0.62 + q * 0.05); }
      else if (n === 'tonering') { if (S.noise) S.noise(1.1, 0.06, 900); S.tone(88, 0.32, 'sine', 0.16, -40, 0.12); [392, 494, 587, 784].forEach(function (f, i) { S.tone(f, 0.13, 'sawtooth', 0.03, 0, 0.3 + i * 0.09); }); S.tone(784, 0.5, 'square', 0.02, 0, 0.66); }
      else if (n === 'out') { [587, 494, 392].forEach(function (f, i) { S.tone(f, 0.2, 'triangle', 0.035, 0, i * 0.12); }); }
    } catch (e) { /* audio is optional */ }
  }
  function blip(w, bold) { var S = X && X.Snd, c = cast()[w]; if (!S || !S.voice || !c) return; try { S.voice(bold, c.pitch, w === 'duke' ? 0.2 : w === 'tripp' ? 0.16 : 0.1); } catch (e) {} }

  // ------------------------------------------------------------------ graphics
  function teamCell(t, score, win) {
    return '<div class="dy-tm' + (win ? ' win' : '') + '"><i style="background:' + chipCol(t.color) + ';color:' + ink(chipCol(t.color)) + '">' + esc(t.abbr) + '</i><b>' + esc(t.name) + '</b>' +
      (score != null ? '<strong>' + score + '</strong>' : '<small>' + esc(t.rec || '') + '</small>') + '</div>';
  }
  function cardHTML(g) {
    var C = cast(), h = '';
    if (g.type === 'topic') return '<div class="dy-card t-topic"><em>' + esc(g.kicker) + '</em><h2>' + esc(g.title) + '</h2>' + (g.sub ? '<p>' + esc(g.sub) + '</p>' : '') + '</div>';
    if (g.type === 'game') return '<div class="dy-card t-game"><em>' + esc(g.kicker) + '</em><div class="dy-vs">' + teamCell(g.a) + '<span>AT</span>' + teamCell(g.h) + '</div>' + (g.city ? '<p>' + esc(g.city.toUpperCase()) + '</p>' : '') + '</div>';
    if (g.type === 'final') { var aw = g.a.s > g.h.s; return '<div class="dy-card t-final"><em>' + esc(g.kicker) + (g.ot ? ' · OT' : '') + '</em><div class="dy-vs">' + teamCell(g.a, g.a.s, aw) + '<span>–</span>' + teamCell(g.h, g.h.s, !aw) + '</div></div>'; }
    if (g.type === 'picks') {
      h = '<div class="dy-card t-picks"><em>' + esc(g.title) + '</em><div class="dy-picks">';
      g.rows.forEach(function (r) { var c = C[r.who] || {}, cc = chipCol(r.color);
        h += '<div class="dy-pk' + (r.ok === true ? ' ok' : r.ok === false ? ' no' : '') + '" style="--ac:' + c.color + '">' + faceImg(r.who, r.ok === false ? 'flat' : r.ok === true ? 'smirk' : 'smile') + '<small>' + esc((c.short || r.who).toUpperCase()) + '</small><i style="background:' + cc + ';color:' + ink(cc) + '">' + esc(r.abbr) + '</i>' + (r.ok === true ? '<u class="y">✓</u>' : r.ok === false ? '<u class="n">✗</u>' : '') + '</div>'; });
      return h + '</div></div>';
    }
    if (g.type === 'stat') {
      h = '<div class="dy-card t-stat" style="--tc:' + chipCol(g.color) + '"><em>' + esc(g.label) + '</em><h3>' + esc(g.name) + ' <small>' + esc(g.team || '') + '</small></h3><div class="dy-cells">';
      (g.cells || []).forEach(function (c) { h += '<div><b>' + esc(c[1]) + '</b><small>' + esc(c[0]) + '</small></div>'; });
      return h + '</div></div>';
    }
    if (g.type === 'versus') {
      var side = function (p) { return '<div class="dy-vp' + (p.win === true ? ' win' : p.win === false ? ' lose' : '') + '" style="--tc:' + chipCol(p.color || '#55607a') + '"><b>' + esc(p.name) + '</b>' + (p.team ? '<small>' + esc(p.team) + ' · ' + esc(p.pos || '') + (p.ht ? ' · ' + esc(p.ht) : '') + '</small>' : '') + '<span>' + esc(p.line || '') + '</span>' + (p.win === true ? '<u>WON IT</u>' : '') + '</div>'; };
      return '<div class="dy-card t-versus"><em>' + esc(g.kicker) + '</em><div class="dy-vsp">' + side(g.a) + '<i>VS</i>' + side(g.b) + '</div></div>';
    }
    if (g.type === 'list') {
      h = '<div class="dy-card t-list"><em>' + esc(g.kicker) + '</em><h3>' + esc(g.title) + '</h3><ol>';
      (g.rows || []).forEach(function (r) { var cc = chipCol(r.color); h += '<li class="' + (r.isMe ? 'me' : '') + '"><span>' + r.n + '</span><b>' + esc(r.name) + '</b><i style="background:' + cc + ';color:' + ink(cc) + '">' + esc(r.team) + '</i><strong>' + esc(r.val) + '</strong></li>'; });
      return h + '</ol></div>';
    }
    if (g.type === 'board') {
      h = '<div class="dy-card t-board"><em>' + esc(g.title) + '</em><ol>';
      (g.rows || []).forEach(function (r, i) { var c = C[r.who] || {}; h += '<li style="--ac:' + c.color + '"><span>' + (i + 1) + '</span>' + faceImg(r.who, i === 0 ? 'smirk' : i === g.rows.length - 1 ? 'flat' : 'smile') + '<b>' + esc(c.name || r.who) + '</b><strong>' + r.w + '-' + r.l + '</strong>' + (r.run ? '<small class="' + (r.run > 0 ? 'up' : 'dn') + '">' + (r.run > 0 ? 'W' : 'L') + Math.abs(r.run) + '</small>' : '<small></small>') + '</li>'; });
      return h + '</ol></div>';
    }
    return '';
  }
  // ------------------------------------------------------------------ v21d: the back TV and the KEY MATCHUP screen
  var BC = '"Barlow Condensed", "Arial Narrow", sans-serif';
  var tvFontAsked = false;
  function tvFonts() {
    if (tvFontAsked || !document.fonts || !document.fonts.load) return; tvFontAsked = true;
    Promise.all(['italic 800 60px', '700 30px', '600 24px'].map(function (f) { return document.fonts.load(f + ' "Barlow Condensed"'); }))
      .then(function () { var st = ST(); if (st && st.tvRepaint) st.tvRepaint(); }, function () {});
  }
  function SPR() { return window.HR && window.HR.Sprites; }
  function logoCv(lg) { try { return lg && SPR() && SPR().logo ? SPR().logo(lg) : null; } catch (e) { return null; } }
  function portraitCv(p) { try { return p && p.look && SPR() && SPR().portrait ? SPR().portrait(p.look, p.kit) : null; } catch (e) { return null; } }
  function cvURL(cv) { try { return cv ? cv.toDataURL() : ''; } catch (e) { return ''; } }
  function fit(g, s, x, y, size, maxW, o) {
    o = o || {}; s = String(s == null ? '' : s);
    var w = o.w || 800, it = o.italic === false ? '' : 'italic ', px = size;
    g.font = it + w + ' ' + px + 'px ' + BC;
    while (px > 10 && g.measureText(s).width > maxW) { px -= 2; g.font = it + w + ' ' + px + 'px ' + BC; }
    g.textAlign = o.align || 'center'; g.textBaseline = 'alphabetic';
    if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = 18; }
    g.fillStyle = o.col || '#ffffff'; g.fillText(s, x, y); g.shadowBlur = 0;
    return g.measureText(s).width;
  }
  function px(g, cv, x, y, w, h) { if (!cv) return; g.imageSmoothingEnabled = false; g.drawImage(cv, x, y, w, h); g.imageSmoothingEnabled = true; }
  function rgba(hex, a) { var h = String(hex || '#555').replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; var n = parseInt(h, 16) || 0; return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
  // the frame every graphic sits in: two team-tinted halves, a header with the kicker, the HTV bug, a ticker line
  function tvFrame(g, W, H, kicker, cA, cB, t) {
    g.fillStyle = '#07070c'; g.fillRect(0, 0, W, H);
    var la = g.createLinearGradient(0, 0, W / 2, 0); la.addColorStop(0, rgba(cA, 0.55)); la.addColorStop(1, rgba(cA, 0.08)); g.fillStyle = la; g.fillRect(0, 0, W / 2, H);
    var lb = g.createLinearGradient(W, 0, W / 2, 0); lb.addColorStop(0, rgba(cB, 0.55)); lb.addColorStop(1, rgba(cB, 0.08)); g.fillStyle = lb; g.fillRect(W / 2, 0, W / 2, H);
    var sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,0.06)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.45)'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
    // scan lines, faint
    g.fillStyle = 'rgba(0,0,0,0.13)'; for (var y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    g.fillStyle = 'rgba(6,6,10,0.92)'; g.fillRect(0, 0, W, 58);
    g.fillStyle = '#ff7a1a'; g.fillRect(0, 56, W, 4);
    fit(g, kicker || '', W / 2, 44, 38, W - 320, { col: '#ffd23f' });
    fit(g, 'HTV', 30, 42, 30, 80, { align: 'left', col: '#ff7a1a' });
    g.fillStyle = '#e3262e'; g.beginPath(); g.arc(W - 106, 31, 8, 0, Math.PI * 2); g.fill();
    fit(g, 'DYNAMITE', W - 22, 42, 30, 140, { align: 'right', col: '#fff3d6' });
    g.strokeStyle = 'rgba(255,122,26,0.9)'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
    void t;
  }
  function tvGame(gx) {
    var d = function (g, W, H, t) {
      var A = gx.a, Hm = gx.h;
      tvFrame(g, W, H, gx.kicker, chipCol(A.color), chipCol(Hm.color), t);
      [[A, W / 4], [Hm, W * 3 / 4]].forEach(function (p) {
        var T = p[0], cx = p[1];
        px(g, logoCv(T.lg), cx - 54, 70, 108, 108);
        fit(g, T.abbr, cx, 230, 60, 220, { glow: rgba(chipCol(T.color), 0.9) });
        fit(g, (T.name || '').toUpperCase() + (T.rec ? '  ·  ' + T.rec : ''), cx, 262, 26, 400, { w: 700, italic: false, col: '#ffd9b0' });
        (T.board || []).slice(0, 3).forEach(function (r, i) {
          var y = 282 + i * 50, x0 = cx - 222, x1 = cx + 222;
          g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x0, y, x1 - x0, 42);
          g.fillStyle = chipCol(T.color); g.fillRect(x0, y, 86, 42);
          fit(g, r.rk, x0 + 43, y + 32, 28, 78, { col: ink(chipCol(T.color)) });
          fit(g, r.lab, x0 + 98, y + 32, 26, 150, { align: 'left', w: 700, italic: false, col: '#ffe3c4' });
          var uw = fit(g, r.unit, x1 - 10, y + 31, 18, 92, { align: 'right', w: 700, italic: false, col: '#ffb37a' });
          fit(g, r.val, x1 - 18 - uw, y + 34, 34, 120, { align: 'right' });
        });
      });
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(W / 2 - 1, 72, 2, 340);
      g.fillStyle = '#07070c'; g.beginPath(); g.arc(W / 2, 150, 34, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#ff7a1a'; g.lineWidth = 3; g.stroke();
      fit(g, 'AT', W / 2, 162, 34, 50, { col: '#ffd23f' });
    };
    return d;
  }
  function tvFinal(gx) {
    return function (g, W, H, t) {
      var A = gx.a, Hm = gx.h, aw = A.s > Hm.s;
      tvFrame(g, W, H, gx.kicker + (gx.ot ? ' · OT' : ''), chipCol(A.color), chipCol(Hm.color), t);
      [[A, W / 4, aw], [Hm, W * 3 / 4, !aw]].forEach(function (p) {
        var T = p[0], cx = p[1], win = p[2];
        g.globalAlpha = win ? 1 : 0.55;
        px(g, logoCv(T.lg), cx - 50, 74, 100, 100);
        fit(g, T.abbr, cx, 226, 54, 220, {});
        fit(g, String(T.s), cx, 380, 150, 300, { glow: win ? 'rgba(255,170,60,0.9)' : null, col: win ? '#ffffff' : '#c9c2b0' });
        g.globalAlpha = 1;
        if (win) { g.fillStyle = '#ffd23f'; g.fillRect(cx - 40, 398, 80, 6); }
      });
      fit(g, '–', W / 2, 330, 80, 60, { col: '#ffd23f' });
    };
  }
  function tvTopic(gx) {
    return function (g, W, H, t) {
      tvFrame(g, W, H, 'TONIGHT ON THE SHOW', '#ff7a1a', '#e3262e', t);
      fit(g, gx.kicker || '', W / 2, 150, 40, W - 140, { w: 700, italic: false, col: '#ff9a3c' });
      fit(g, gx.title || '', W / 2, 262, 110, W - 120, { glow: 'rgba(255,120,30,0.9)', col: '#fff7dc' });
      if (gx.sub) fit(g, gx.sub, W / 2, 330, 40, W - 160, { w: 700, italic: false, col: '#ffe3c4' });
    };
  }
  function muPick(rows) {   // the three rows the small TV version has room for
    var want = ['POINTS', 'REBOUNDS', 'ASSISTS'], out = [];
    want.forEach(function (k) { (rows || []).forEach(function (r) { if (r[0] === k) out.push(r); }); });
    return out.length >= 3 ? out : (rows || []).slice(0, 3);
  }
  function better(a, b) {   // 1 when the left value is better, -1 the right, 0 even
    var n = function (v) { var s = String(v); if (s.indexOf('/') > 0) { var q = s.split('/'); return +q[0] + (+q[1] ? +q[0] / +q[1] : 0) * 0.01; } return parseFloat(s); };
    var x = n(a), y = n(b); if (isNaN(x) || isNaN(y) || x === y) return 0; return x > y ? 1 : -1;
  }
  function tvVersus(gx) {
    return function (g, W, H, t) {
      var A = gx.pa, B = gx.pb;
      tvFrame(g, W, H, gx.kicker, chipCol(A.color), chipCol(B.color), t);
      var rows = muPick(gx.rows);
      [[A, W / 4, 0], [B, W * 3 / 4, 1]].forEach(function (p) {
        var P = p[0], cx = p[1], side = p[2], won = gx.win ? (gx.win === 'a') === (side === 0) : null;
        g.globalAlpha = won === false ? 0.6 : 1;
        px(g, portraitCv(P), cx - 66, 66, 132, 132);
        px(g, logoCv(P.lg), cx + 50, 70, 56, 56);
        fit(g, (P.first || '').toUpperCase(), cx, 228, 24, 300, { w: 700, italic: false, col: '#ffd9b0' });
        fit(g, (P.last || '').toUpperCase(), cx, 274, 54, 360, { glow: rgba(chipCol(P.color), 0.8) });
        fit(g, [P.team, P.pos, P.ht].filter(Boolean).join(' · '), cx, 304, 24, 300, { w: 700, italic: false, col: '#ffb37a' });
        rows.forEach(function (r, i) {
          var x = cx - 150 + i * 100, v = r[side + 1], b = better(r[1], r[2]) * (side ? -1 : 1);
          g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x - 46, 318, 92, 84);
          fit(g, v, x, 368, 42, 86, { col: b > 0 ? '#ffd23f' : '#ffffff' });
          fit(g, r[0] === 'FIELD GOALS' ? 'FG' : r[0].slice(0, 3), x, 392, 18, 86, { w: 700, italic: false, col: '#ffb37a' });
        });
        g.globalAlpha = 1;
        if (won) { fit(g, 'WON IT', cx, 438, 26, 120, { col: '#4be08a' }); }
      });
      g.fillStyle = '#07070c'; g.beginPath(); g.arc(W / 2, 170, 36, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#ff7a1a'; g.lineWidth = 3; g.stroke();
      fit(g, 'VS', W / 2, 183, 38, 56, { col: '#ffd23f' });
    };
  }
  var TV_LIFE = { game: 9, versus: 8, final: 5, topic: 4, post: 5 };
  function tvShow(draw, kind) { var st = ST(); if (!st || !st.tv) return false; tvFonts(); st.tv(draw); X.tvOn = !!draw; X.tvKind = draw ? kind || 'tv' : null; X.tvLife = draw ? TV_LIFE[kind] || 6 : 0; if (draw) sfx('card'); return true; }
  // the full-screen KEY MATCHUP card: up while the host introduces it, then it goes up on the back TV
  function muHTML(g) {
    var A = g.pa, B = g.pb, rows = g.rows || [];
    var side = function (P, cls) {
      return '<div class="mu-pic ' + cls + '" style="--tc:' + chipCol(P.color) + '"><img class="mu-por" src="' + cvURL(portraitCv(P)) + '" alt=""><img class="mu-lg" src="' + cvURL(logoCv(P.lg)) + '" alt=""><i>' + esc(P.team) + '</i></div>';
    };
    var name = function (P, cls) { return '<div class="mu-nm ' + cls + '"><small>' + esc(P.first) + '</small><b>' + esc(P.last) + '</b><i>' + esc([P.team, P.pos, P.ht].filter(Boolean).join(' · ')) + '</i></div>'; };
    var h = '<div class="dy-mu' + (g.win ? ' mu-res' : '') + '" style="--ca:' + chipCol(A.color) + ';--cb:' + chipCol(B.color) + '">' +
      '<div class="mu-hd"><b>' + esc(g.win ? 'THE MATCHUP' : 'KEY MATCHUP') + '</b><em>HTV<span>SPORTS</span></em></div>' +
      '<div class="mu-sub">' + esc(g.sub || 'TONIGHT') + '</div>' +
      '<div class="mu-pics">' + side(A, 'a') + side(B, 'b') + '</div>' +
      '<div class="mu-names">' + name(A, 'a') + '<span></span>' + name(B, 'b') + '</div><div class="mu-rows">';
    rows.forEach(function (r) { var b = better(r[1], r[2]); h += '<div class="mu-r"><b class="' + (b > 0 ? 'hi' : '') + '">' + esc(r[1]) + '</b><span>' + esc(r[0]) + '</span><b class="' + (b < 0 ? 'hi' : '') + '">' + esc(r[2]) + '</b></div>'; });
    if (g.win) h += '<div class="mu-won ' + g.win + '">WON THE MATCHUP</div>';
    return h + '</div></div>';
  }
  function muOpen(g) {
    var root = X.root, el = document.createElement('div'); el.innerHTML = muHTML(g); el = el.firstChild;
    root.insertBefore(el, root.querySelector('.dy-low'));
    void el.offsetWidth; el.classList.add('on');
    X.mu = { g: g, el: el, n: 0, who: null, max: g.hold || 1 };
    sfx('whoosh'); sfx('card');
  }
  function muClose() {
    var mu = X.mu; if (!mu) return; X.mu = null;
    var el = mu.el; el.classList.remove('on'); el.classList.add('out');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, X.fast ? 0 : 420);
    var st = ST(); if (st) { st.shot('wide', true); tvShow(tvVersus(mu.g), 'versus'); X.forceWide = 1; }
  }
  function showCard(g) {
    var box = $('.dy-gfx'); if (!box) return;
    if (!g || g.type === 'clear') { box.classList.remove('on'); X.cardLife = 0; if (X.tvOn) tvShow(null); return; }
    if (g.type === 'post') { box.classList.remove('on'); X.cardLife = 0; if (X.tvOn) tvShow(null); postOpen(g); return; }   // v27 a viewer's 'sighting'
    // v21d: the game, the final and the topic go up on the back TV; the matchup gets the full screen first
    if (ST() && ST().tv) {
      var d = g.type === 'game' && g.tv && g.h.board ? tvGame(g) : g.type === 'final' && g.tv && g.h.lg ? tvFinal(g) : g.type === 'topic' ? tvTopic(g) : null;
      if (g.type === 'versus' && g.tv && g.pa && g.pb) { box.classList.remove('on'); X.cardLife = 0; muOpen(g); return; }
      if (d) { box.classList.remove('on'); X.cardLife = 0; tvShow(d, g.type); X.forceWide = 1; return; }
    }
    var html = cardHTML(g); if (!html) return;
    box.innerHTML = html; box.classList.remove('on'); void box.offsetWidth; box.classList.add('on');
    X.cardLife = g.type === 'topic' ? 2 : g.type === 'picks' || g.type === 'board' || g.type === 'list' ? 3 : 3;
    sfx('card');
  }

  // ------------------------------------------------------------------ v27 (Shine): the rare moments on screen
  // somebody dozing off at the desk: the studio shuts his eyes and drops his head, a little "Z z z" floats over him and
  // a soft snore comes round every few seconds until somebody wakes him up
  function applyState(s) {
    if (!X || !s || !('sleep' in s)) return;
    var st = ST(), who = s.sleep || null, el = X.root.querySelector('.dy-zzz');
    if (st && st.sleep) st.sleep(who);
    X.zz = who;
    if (who && !el) { el = document.createElement('div'); el.className = 'dy-zzz'; el.innerHTML = '<i>Z</i><i>z</i><i>z</i>'; X.root.insertBefore(el, X.root.querySelector('.dy-low')); }
    if (!who && el && el.parentNode) el.parentNode.removeChild(el);
    if (who && !X.zzT) X.zzT = setInterval(zzTick, 100);
    if (!who && X.zzT) { clearInterval(X.zzT); X.zzT = 0; }
    if (who) zzTick();
  }
  function zzTick() {
    if (!X || !X.zz) return;
    var st = ST(), el = X.root.querySelector('.dy-zzz'), p = st && st.screenOf ? st.screenOf(X.zz) : null;
    if (el) { if (p && p.x > -0.05 && p.x < 1.05 && p.y > -0.05 && p.y < 1) { el.style.display = ''; el.style.left = (p.x * 100).toFixed(2) + '%'; el.style.top = (p.y * 100).toFixed(2) + '%'; } else el.style.display = 'none'; }
    if (!X.fast && Date.now() - (X.zzLast || 0) > 2700) { X.zzLast = Date.now(); sfx('snore2'); }
  }

  // a viewer's "sighting" of one of them: a post on Tweeter with the worst photo edit in the history of the internet.
  // The pictures are drawn here, in the game's own pixels: the host's real head, cut out and pasted on something else.
  var memes = {};
  function headCv(w, mood) {
    var SP = SPR(); if (!SP || !SP.analyst) return null;
    var cv = SP.analyst(w, { mood: mood }), d = SP.analystDims(w), c = document.createElement('canvas'); c.width = 20; c.height = 19;
    var g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(cv, d.cx - 10, d.h - d.headUp - 4, 20, 19, 0, 0, 20, 19);   // the head and not a pixel of collar
    return c;
  }
  function pe(g, cx, cy, rx, ry, col) {   // a pixel ellipse
    g.fillStyle = col;
    for (var y = -ry; y <= ry; y++) { var hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); if (hw > 0) g.fillRect(Math.round(cx - hw), Math.round(cy + y), hw * 2, 1); }
  }
  function limb(g, x0, y0, x1, y1, r, col) { for (var i = 0; i <= 12; i++) { var t = i / 12; pe(g, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, col); } }
  function pasteHead(g, w, mood, x, y, sc, rot) {   // cut out a little crooked, a little too big: the classic
    var h = headCv(w, mood); if (!h) return;
    g.save(); g.imageSmoothingEnabled = false; g.translate(x, y); g.rotate(rot || 0);
    g.drawImage(h, -10 * sc, -9.5 * sc, 20 * sc, 19 * sc); g.restore();
  }
  function memeCv(art, who) {
    if (memes[art]) return memes[art];
    var W = 160, H = 120, c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'), R = (function () { var x = 9; return function () { x = (x * 16807) % 2147483647; return x / 2147483647; }; })();
    try {
      if (art === 'gorilla') {
        g.fillStyle = '#4f8a36'; g.fillRect(0, 0, W, H);
        for (var i = 0; i < 70; i++) pe(g, R() * W, R() * 60, 4 + R() * 7, 3 + R() * 5, ['#3d7230', '#64a043', '#2f5e27'][i % 3]);
        g.fillStyle = '#7d6e5e'; g.fillRect(0, 54, W, 30);
        for (var j = 0; j < 22; j++) { g.fillStyle = j % 2 ? '#6b5d4f' : '#8d7e6c'; g.fillRect((j * 23 + (j % 3) * 7) % W, 56 + (j % 4) * 7, 14, 5); }
        g.fillStyle = '#8a6a3c'; g.fillRect(0, 84, W, H - 84);
        for (var k = 0; k < 40; k++) { g.fillStyle = '#c9a24a'; g.fillRect(R() * W, 86 + R() * 32, 5, 1); }
        pe(g, 80, 114, 44, 5, 'rgba(0,0,0,0.3)');
        limb(g, 66, 96, 62, 112, 7, '#222227'); limb(g, 94, 96, 98, 112, 7, '#222227');
        pe(g, 80, 80, 31, 26, '#2a2a30'); pe(g, 80, 60, 38, 13, '#2a2a30');
        limb(g, 48, 60, 38, 106, 8, '#2a2a30'); limb(g, 112, 60, 122, 106, 8, '#2a2a30');
        pe(g, 38, 108, 9, 6, '#1b1b20'); pe(g, 122, 108, 9, 6, '#1b1b20');
        pe(g, 80, 86, 16, 15, '#4a4a54'); pe(g, 73, 70, 7, 5, '#3a3a43'); pe(g, 87, 70, 7, 5, '#3a3a43');
        g.fillStyle = '#ffd23f'; for (var b = 0; b < 9; b++) g.fillRect(126 + b, 96 - Math.round(Math.sin(b / 8 * Math.PI) * 4) - b, 3, 3);
        g.fillStyle = '#7a5a10'; g.fillRect(134, 86, 2, 2);
        pasteHead(g, 'duke', 'flat', 81, 34, 2.5, -0.14);
      } else if (art === 'cart') {
        g.fillStyle = '#e9e4d8'; g.fillRect(0, 0, W, H);
        for (var r2 = 0; r2 < 4; r2++) { g.fillStyle = '#b9b2a2'; g.fillRect(0, 10 + r2 * 20, W, 3); for (var bx = 0; bx < W; bx += 9) { g.fillStyle = ['#e3262e', '#2f7bff', '#ffd23f', '#3fae5a', '#ff7a1a', '#9b5bff'][(bx / 9 + r2 * 2) % 6 | 0]; g.fillRect(bx + 1, r2 * 20 - 1, 7, 11); } }
        g.fillStyle = '#cfcac0'; g.fillRect(0, 88, W, H - 88); g.fillStyle = '#bdb7ab'; for (var t = 0; t < W; t += 20) g.fillRect(t, 88, 1, H - 88);
        g.strokeStyle = '#8f98a6'; g.lineWidth = 1;
        for (var gx2 = 0; gx2 <= 8; gx2++) { g.beginPath(); g.moveTo(40 + gx2 * 10, 66); g.lineTo(46 + gx2 * 9, 98); g.stroke(); }
        for (var gy = 0; gy <= 4; gy++) { g.beginPath(); g.moveTo(40 + gy * 1.5, 66 + gy * 8); g.lineTo(120 - gy * 0.5, 66 + gy * 8); g.stroke(); }
        g.fillStyle = '#6d7684'; g.fillRect(36, 64, 92, 3); g.fillRect(124, 40, 3, 28); g.fillRect(118, 40, 18, 3);
        g.fillStyle = '#e3262e'; g.fillRect(118, 40, 18, 3);
        g.fillStyle = '#6d7684'; g.fillRect(48, 98, 3, 12); g.fillRect(112, 98, 3, 12); pe(g, 50, 112, 3, 3, '#24262c'); pe(g, 113, 112, 3, 3, '#24262c');
        pe(g, 104, 60, 11, 10, '#8fd0ff'); limb(g, 99, 66, 96, 80, 2, '#4f2e1c'); limb(g, 108, 66, 111, 80, 2, '#4f2e1c');
        pe(g, 96, 82, 3, 2, '#f4f1ff'); pe(g, 111, 82, 3, 2, '#f4f1ff');
        g.fillStyle = '#ff7a1a'; g.fillRect(82, 46, 16, 22); g.fillStyle = '#ffd23f'; g.fillRect(84, 48, 12, 4); pe(g, 88, 58, 3, 3, '#ffe9a8'); pe(g, 93, 62, 2, 2, '#ffe9a8');
        limb(g, 96, 56, 92, 56, 2, '#8fd0ff');
        pasteHead(g, 'tone', 'frown', 104, 34, 2.3, 0.1);
        g.fillStyle = '#5ab8ff'; g.fillRect(96, 38, 2, 4); g.fillRect(110, 37, 2, 5); g.fillRect(96, 44, 2, 3);
      } else if (art === 'chihuahua') {
        g.fillStyle = '#8fd0ff'; g.fillRect(0, 0, W, 60); pe(g, 30, 16, 14, 5, '#f4f9ff'); pe(g, 124, 22, 18, 5, '#f4f9ff');
        g.fillStyle = '#a0703c'; for (var f2 = 0; f2 < W; f2 += 12) g.fillRect(f2, 44, 6, 26); g.fillRect(0, 50, W, 4); g.fillRect(0, 62, W, 4);
        g.fillStyle = '#5fae4a'; g.fillRect(0, 70, W, H - 70); for (var q2 = 0; q2 < 60; q2++) { g.fillStyle = '#4a9a3a'; g.fillRect(R() * W, 72 + R() * 46, 1, 3); }
        pe(g, 34, 100, 16, 10, '#e8c06a'); pe(g, 24, 92, 6, 6, '#e8c06a'); g.fillStyle = '#c99a3a'; g.fillRect(48, 98, 6, 2);
        pe(g, 84, 112, 22, 3, 'rgba(0,0,0,0.25)');
        g.fillStyle = '#d9a86a'; g.fillRect(70, 96, 3, 15); g.fillRect(78, 96, 3, 15); g.fillRect(90, 96, 3, 15); g.fillRect(98, 96, 3, 15);
        pe(g, 85, 92, 20, 9, '#e0b27a'); pe(g, 85, 95, 12, 5, '#f0caa0');
        limb(g, 104, 88, 112, 78, 2, '#e0b27a');
        g.fillStyle = '#e3262e'; g.fillRect(70, 80, 10, 3);
        g.fillStyle = '#ffffff'; for (var s2 = 0; s2 < 3; s2++) { g.fillRect(54 - s2 * 2, 64 + s2 * 8, 5, 1); g.fillRect(116 + s2 * 2, 64 + s2 * 8, 5, 1); }
        g.fillStyle = '#e0b27a'; g.beginPath(); g.moveTo(58, 52); g.lineTo(52, 30); g.lineTo(66, 46); g.fill(); g.beginPath(); g.moveTo(92, 46); g.lineTo(104, 30); g.lineTo(100, 52); g.fill();
        pasteHead(g, 'deac', 'mad', 76, 54, 2.3, -0.08);
        g.fillStyle = '#ffffff'; g.font = 'bold 13px monospace'; g.fillText('!!', 104, 50);
      } else if (art === 'pigeon') {
        g.fillStyle = '#9a4a3a'; g.fillRect(0, 0, W, 70);
        for (var by = 0; by < 70; by += 6) for (var bx2 = (by / 6) % 2 ? 0 : -6; bx2 < W; bx2 += 12) { g.fillStyle = '#7d3a2e'; g.fillRect(bx2, by + 5, 12, 1); g.fillRect(bx2, by, 1, 6); }
        g.fillStyle = '#b9b6ae'; g.fillRect(0, 70, W, H - 70); g.fillStyle = '#a19e96'; for (var sx = 0; sx < W; sx += 32) g.fillRect(sx, 70, 1, H - 70); g.fillRect(0, 96, W, 1);
        pe(g, 86, 110, 26, 3, 'rgba(0,0,0,0.25)');
        g.fillStyle = '#ff8a5a'; g.fillRect(78, 98, 2, 12); g.fillRect(90, 98, 2, 12); g.fillRect(75, 109, 7, 2); g.fillRect(88, 109, 7, 2);
        pe(g, 86, 88, 24, 14, '#8c919e'); pe(g, 96, 86, 14, 9, '#6c7180'); g.fillStyle = '#3c3f48'; g.fillRect(100, 84, 12, 2); g.fillRect(102, 89, 9, 2);
        limb(g, 108, 90, 120, 96, 4, '#6c7180');
        pe(g, 76, 74, 10, 8, '#5f9a7c'); pe(g, 74, 78, 8, 5, '#8a6aa8');
        g.fillStyle = '#ffd23f'; g.fillRect(46, 104, 14, 3); g.fillStyle = '#e8a93a'; g.fillRect(46, 106, 14, 1);
        pasteHead(g, 'tripp', 'smirk', 72, 56, 2.2, 0.12);
      }
    } catch (e) { if (window.console) console.warn('meme', e); }
    memes[art] = c; void who; return c;
  }
  function postHTML(g) {
    var m = g.art ? memeCv(g.art, g.who) : null, u = m ? cvURL(m) : null;
    return '<div class="dy-post"><div class="po-app"><i></i><b>Tweeter</b><span>' + esc(g.lab || 'VIEWER SUBMITTED') + '</span></div>' +
      '<div class="po-card"><div class="po-hd"><span class="po-av">' + esc(String(g.name || '?').charAt(0)) + '</span><div><b>' + esc(g.name) + '</b><small>' + esc(g.handle) + ' · 2h</small></div></div>' +
      '<p class="po-tx">' + esc(g.text) + '</p>' + (u ? '<img class="po-img" src="' + u + '" alt="">' : '') +
      '<div class="po-ft"><span>↩ ' + esc(g.rp || '3.1K') + '</span><span>⟲ ' + esc(g.rt || '') + '</span><span class="lk">♥ ' + esc(g.likes || '') + '</span></div></div></div>';
  }
  function postOpen(g) {
    var el = document.createElement('div'); el.innerHTML = postHTML(g); el = el.firstChild;
    X.root.insertBefore(el, X.root.querySelector('.dy-low'));
    void el.offsetWidth; el.classList.add('on');
    X.post = { g: g, el: el, n: 0, max: g.hold || 3 };
    sfx('whoosh'); sfx('card');
  }
  // the phone goes away and the picture stays up on the back TV behind the desk while they keep laughing
  function postClose(quiet) {
    var p = X.post; if (!p) return; X.post = null;
    var el = p.el; el.classList.remove('on'); el.classList.add('out');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, X.fast ? 0 : 420);
    if (quiet) return;
    var st = ST(); if (st && st.tv) { st.shot('wide', true); tvShow(tvPost(p.g), 'post'); X.forceWide = 1; }
  }
  function tvPost(gx) {
    return function (g, W, H) {
      tvFrame(g, W, H, gx.lab || 'VIEWER SUBMITTED', '#1d9bf0', '#ff7a1a');
      if (!gx.art) {   // v29d: a text post (your hot take): the words, big, on a white card
        g.fillStyle = '#ffffff'; g.fillRect(60, 70, W - 120, H - 150);
        var words = String(gx.text || '').split(' '), ln = [], cur = '';
        g.font = '700 30px ' + BC;
        words.forEach(function (wd) { var t = cur ? cur + ' ' + wd : wd; if (g.measureText(t).width > W - 170 && cur) { ln.push(cur); cur = wd; } else cur = t; });
        if (cur) ln.push(cur);
        ln = ln.slice(0, 5); g.fillStyle = '#0f1419'; g.textAlign = 'left'; g.textBaseline = 'top';
        ln.forEach(function (t, i) { g.fillText(t, 85, 92 + i * 38); });
        fit(g, (gx.handle || '') + '  ♥ ' + (gx.likes || ''), W / 2, H - 26, 32, W - 120, { w: 700, italic: false, col: '#cfe9ff' });
        return;
      }
      var m = memeCv(gx.art, gx.who), mh = H - 140, mw = mh * 4 / 3;
      g.fillStyle = '#ffffff'; g.fillRect(W / 2 - mw / 2 - 6, 70, mw + 12, mh + 12);
      if (m) px(g, m, W / 2 - mw / 2, 76, mw, mh);
      fit(g, gx.handle || '', W / 2, H - 26, 32, W - 120, { w: 700, italic: false, col: '#cfe9ff' });
    };
  }

  // ---- the hosts' names, and the ink each one is printed in (the suit colours, lifted a little to read on the dark box)
  var NAME_INK = { tone: '#b48fff', deac: '#ff6a5a', tripp: '#3fe0d0', duke: '#ff9426' };
  var NAME_OF = { 'antoine "big tone" mabry': 'tone', 'big tone': 'tone', tone: 'tone', antoine: 'tone', mabry: 'tone',
    'deacon shaw': 'deac', deacon: 'deac', shaw: 'deac', 'tripp langley': 'tripp', tripp: 'tripp', langley: 'tripp',
    'duke pruitt': 'duke', duke: 'duke', pruitt: 'duke' };
  // Title Case or ALL CAPS only, so an ordinary word ("tone of voice") is left alone
  var NAME_RX = (function () {
    var ks = Object.keys(NAME_OF).sort(function (a, b) { return b.length - a.length; }), alt = [];
    ks.forEach(function (k) {
      var t = k.replace(/(^|[\s"])([a-z])/g, function (_, p, c) { return p + c.toUpperCase(); });
      alt.push(t, k.toUpperCase());
    });
    return new RegExp('(^|[^A-Za-z])(' + alt.map(function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')(?![A-Za-z])', 'g');
  })();

  // ------------------------------------------------------------------ one line of dialogue
  // *word* is a word he leans on. Resolves when the line has been read (a tap, or the auto timer).
  function line(b) {
    return new Promise(function (res) {
      var el = $('#dy-txt'), box = $('.dy-say'), nx = $('.dy-next'), C = cast()[b.w] || { name: b.w, sub: '', color: '#888', ms: 30, stop: 190 };
      if (!el) { res(); return; }
      var who = $('.dy-who');
      var sub = (X.ep && X.ep.subs && X.ep.subs[b.w]) || C.sub;   // v27 once Duke has had a word upstairs, his plate loses the "0 RINGS"
      if (X.who !== b.w) { X.who = b.w; who.innerHTML = faceImg(b.w, b.m) + '<b>' + esc(C.name) + '</b><span>' + esc(sub) + '</span>'; box.style.setProperty('--spk', C.color); who.classList.remove('swap'); void who.offsetWidth; who.classList.add('swap'); }
      else { var im = who.querySelector('img'), u = face(b.w, b.m); if (im && u) im.src = u; }
      box.classList.add('on'); el.innerHTML = ''; nx.classList.remove('on');
      var ops = [], word = null, bold = false, chars = [];
      String(b.t).split(/(\*)/).forEach(function (part) {
        if (part === '*') { bold = !bold; return; }
        for (var i = 0; i < part.length; i++) chars.push({ ch: part[i], bold: bold, nc: null });
      });
      // when the hosts name each other, the name is printed in that host's colour (the colour of his suit and his name plate)
      var plain = chars.map(function (x) { return x.ch; }).join(''), mm;
      NAME_RX.lastIndex = 0;
      while ((mm = NAME_RX.exec(plain))) {
        var who = NAME_OF[mm[2].toLowerCase()], at = mm.index + mm[1].length;
        for (var j = at; j < at + mm[2].length; j++) chars[j].nc = who;
        NAME_RX.lastIndex = at + mm[2].length;
      }
      chars.forEach(function (x) {
        if (x.ch === ' ') { el.appendChild(document.createTextNode(' ')); word = null; return; }
        if (!word) { word = document.createElement('span'); word.className = 'w'; el.appendChild(word); }
        var c = document.createElement('span'); c.className = 'c' + (x.bold ? ' dy-b' : '') + (x.nc ? ' nm' : ''); c.textContent = x.ch;
        if (x.nc) c.style.setProperty('--nc', NAME_INK[x.nc]);
        word.appendChild(c); ops.push({ c: c, bold: x.bold });
      });
      var i = 0, n = 0, t = 0, fast = !!X.fast, reacted = false, st = ST(), total = ops.length;
      if (st && st.onLaugh) st.onLaugh(laughSyl);
      var react = function () {
        if (reacted || !st) return; reacted = true;
        var lol = 0;
        if (b.rx) Object.keys(b.rx).forEach(function (w) { st.react(w, b.rx[w], 2.6); if (b.rx[w] === 'laugh' && LAUGH[w] && LBUF[w]) lol++; });
        if (b.sfx && !(b.sfx === 'laugh' && lol)) sfx(b.sfx);   // Tone or Duke laughing out loud is the laugh
      };
      var end = function () {
        if (!X) return;   // the show was stopped mid-line
        X.typing = null; if (st) st.talk(null); react();
        var done = function () { clearTimeout(t); X.next = null; nx.classList.remove('on'); res(); };
        var quick = !!X.fast;     // (not the local `fast`: a tap that finishes the typing must not also skip the line)
        if (b.cut) { t = setTimeout(done, quick ? 0 : 90); X.next = done; return; }     // cut off mid-sentence: the next voice is already talking
        nx.classList.add('on'); X.next = done;
        if (X.auto || quick) t = setTimeout(done, quick ? 0 : Math.max(750, 380 + b.t.length * 15));
      };
      var step = function () {
        if (!X) return;
        while (i < total) {
          var op = ops[i++]; op.c.classList.add('in');
          if (!reacted && i > total * 0.72) react();
          if (!fast) {
            var ch = op.c.textContent, stop = /[.,!?…—:;]/.test(ch);
            if (st) st.talk(stop ? null : b.w);
            if (!stop && !b.snore && (n++ & 1) === 0) blip(b.w, op.bold);
            t = setTimeout(step, stop ? (ch === ',' ? C.stop * 0.6 : C.stop) : C.ms * (op.bold ? 1.25 : 1)); return;
          }
        }
        end();
      };
      X.typing = function () { fast = true; clearTimeout(t); step(); fast = !!X.fast; };
      if (b.sfx0) sfx(b.sfx0);           // v27 a sound before the line (a phone going off)
      if (b.snore) { sfx('snore'); X.zzLast = Date.now(); }
      if (st) st.talk(b.w);
      step();
    });
  }

  // ------------------------------------------------------------------ the director
  var PAIR = { 'tone:deac': 'left', 'deac:tone': 'left', 'deac:tripp': 'mid', 'tripp:deac': 'mid', 'tripp:duke': 'right', 'duke:tripp': 'right' };
  function direct(b, k) {
    var st = ST(); if (!st) return;
    var laughs = 0; if (b.rx) Object.keys(b.rx).forEach(function (w) { if (b.rx[w] === 'laugh') laughs++; });
    var shot = b.w, pair = b.to ? PAIR[b.w + ':' + b.to] : null, r = (X.seed = (X.seed * 16807) % 2147483647) / 2147483647;
    if (X.forceWide > 0) { X.forceWide--; shot = 'wide'; }
    else if (b.cam && b.cam !== 'wide' && /^(left|mid|right|tone|deac|tripp|duke)$/.test(b.cam)) shot = b.cam;   // v27
    else if (b.cam === 'wide' || laughs >= 2 || b.g === 'wide' && r < 0.5) shot = 'wide';
    else if (pair && (X.lastPair === pair ? r < 0.3 : r < 0.5)) shot = pair;
    else if (X.sinceWide > 7 && r < 0.5) shot = 'wide';
    X.sinceWide = shot === 'wide' ? 0 : X.sinceWide + 1; X.lastPair = pair || null;
    st.shot(shot, true);
    // hands back on the desk for everybody but the speaker; the speaker gets his face and gesture
    st.SEATS.forEach(function (w) { if (w !== b.w) st.rest(w); });
    st.set(b.w, { mood: b.m || 'smile', g: b.g || 'rest', to: b.to, hold: 0 });
    if (b.to && (!b.rx || !b.rx[b.to])) st.react(b.to, b.m === 'mad' ? 'flat' : b.m === 'laugh' ? 'flat' : 'smile', 1.5);
    void k;
  }
  function run() {
    var ep = X.ep, beats = ep.beats, st = ST(), k = 0, alive = X;
    var next = function () {
      if (X !== alive || X.over) return Promise.resolve();
      if (k >= beats.length) return Promise.resolve();
      var b = beats[k++];
      if (b.state) applyState(b.state);   // v27 somebody dozes off / wakes up
      if (X.post && (b.gfx || X.post.n >= X.post.max)) postClose();
      if (X.post && !b.gfx) X.post.n++;
      if (b.gfx) {
        if (X.mu) muClose();
        showCard(b.gfx);
        if (X.mu) return sleep(X.fast ? 0 : 900).then(next);
        if (st && b.gfx.type !== 'clear' && !X.inIntro && !X.forceWide) st.shot('wide', false, 2.4);
        if (X.forceWide && st && !X.inIntro) st.shot('wide', true);
        return sleep(X.fast ? 0 : b.gfx.type === 'clear' ? 150 : X.forceWide ? 700 : 520).then(next);
      }
      if (X.mu && (X.mu.n >= X.mu.max || (X.mu.who && X.mu.who !== b.w))) muClose();
      if (X.tvLife > 0 && !X.mu) { X.tvLife--; if (X.tvLife === 0 && X.tvOn) tvShow(null); }   // a graphic stays up for its segment, then the sign comes back
      if (X.cardLife > 0) { X.cardLife--; if (X.cardLife === 0) showCard(null); }
      if (X.mu) { X.mu.who = b.w; X.mu.n++; if (st) { st.set(b.w, { mood: b.m || 'smile', g: b.g || 'rest', to: b.to }); } }
      else if (!X.inIntro) direct(b, k); else if (st) { st.set(b.w, { mood: b.m || 'smile', g: b.g || 'rest', to: b.to }); }
      // v23g `hold`: a beat of silence on the speaker before he talks (a comic pause)
      if (b.hold && !X.fast) return sleep(b.hold).then(function () { if (X !== alive || X.over) return; return line(b).then(next); });
      return line(b).then(next);
    };
    // the open: titles over the camera move. A line flagged `early` is said while the camera is still on its way in.
    var early = beats.length && beats[0].early;
    X.inIntro = true;
    var title = $('.dy-title'); title.classList.add('on');
    sfx('theme');
    var introDur = X.fast ? 0.05 : 8.5, landed = (st ? st.intro(introDur) : sleep(introDur * 1000)).then(function () { X.inIntro = false; });
    var startAt = X.fast ? 0 : early ? introDur * 1000 * 0.46 : introDur * 1000 - 600;
    return Promise.race([sleep(startAt), landed]).then(function () {
      if (X !== alive || X.over) return;
      title.classList.remove('on'); $('.dy-top').classList.add('on');
      if (!early) return landed.then(next);
      return next();
    }).then(function () {
      if (X !== alive || X.over) return;
      // sign-off: one last look at the whole desk
      if (X.mu) muClose();
      if (X.post) postClose(true);
      applyState({ sleep: null });
      showCard(null); if (X.tvOn) tvShow(null); if (st) { st.shot('wide', false, 1.2); st.SEATS.forEach(function (w) { st.rest(w); st.react(w, 'smile', 3); }); st.talk(null); }
      var say = $('.dy-say'); if (say) say.classList.remove('on');
      sfx('out');
      return sleep(X.fast ? 0 : 1300);
    });
  }

  function tap(e) {
    if (!X || X.over) return;
    if (e && e.target && e.target.closest && e.target.closest('.dy-btn')) return;
    if (X.inIntro && !X.typing && !X.next) { var st = ST(); if (st) st.skipIntro(); return; }
    if (X.typing) { X.typing(); return; }
    if (X.next) { if (X.Snd && X.Snd.play) { try { X.Snd.play('tap'); } catch (err) {} } X.next(); }
  }
  function finish() {
    if (!X || X.over) return; X.over = true;
    var x = X, root = x.root;
    if (x.zzT) { clearInterval(x.zzT); x.zzT = 0; }
    root.classList.add('out');
    setTimeout(function () {
      try { if (window.HR.Studio) window.HR.Studio.unmount(); } catch (e) {}
      if (root.parentNode) root.parentNode.removeChild(root);
      document.body.classList.remove('dyn-on');
      if (X === x) X = null;
      x.res();
    }, x.fast ? 0 : 420);
  }

  var api = {
    onAir: function () { return !!X; },
    autoOn: function () { return store('hr_dyn_auto') !== '0'; },
    // ep: an episode from HR.Dynamite.pre() / .post(). o: { host: element to cover, Snd: the game's sound object, fast: no waits (tests) }
    play: function (ep, o) {
      o = o || {};
      if (X) finish();
      return new Promise(function (res) {
        if (!ep || !ep.beats || !ep.beats.length) { res(); return; }
        var host = o.host || document.body, root = document.createElement('div');
        root.id = 'dyn'; root.className = 'k-' + (ep.kind || 'pre');
        var head = ep.head || {};
        root.innerHTML =
          '<div class="dy-stage"></div><div class="dy-vig"></div>' +
          '<div class="dy-top"><div class="dy-bug"><em>LIVE</em><b>DYNAMITE</b><span>' + esc(ep.sub || '') + '</span></div>' +
          '<button class="dy-btn dy-auto' + (api.autoOn() ? ' on' : '') + '" type="button">AUTO</button><button class="dy-btn dy-skip" type="button">SKIP ▸▸</button></div>' +
          '<div class="dy-title"><small>HTV SPORTS PRESENTS</small><h1>DYNAMITE</h1><em>' + esc(ep.sub || '') + '</em>' + (head.title ? '<b>' + esc(head.title) + '</b>' : '') + (head.line ? '<p>' + esc(head.line) + '</p>' : '') + '</div>' +
          '<div class="dy-low"><div class="dy-gfx"></div>' +
          '<div class="dy-say"><div class="dy-who"></div><p id="dy-txt"></p><i class="dy-next"></i></div></div>';
        host.appendChild(root); document.body.classList.add('dyn-on');
        X = { ep: ep, root: root, res: res, Snd: o.Snd || null, fast: !!o.fast, auto: api.autoOn(), over: false, who: null, typing: null, next: null, cardLife: 0, sinceWide: 0, lastPair: null, inIntro: false,
          seed: (function (s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 2147483647; return h || 7; })(String(ep.key || 'x') + ep.kind) };
        if (o.Snd && o.Snd.ctx) loadLaughs(o.Snd.ctx);   // v23
        root.addEventListener('click', tap);
        root.querySelector('.dy-skip').addEventListener('click', function (e) { e.stopPropagation(); finish(); });
        root.querySelector('.dy-auto').addEventListener('click', function (e) { e.stopPropagation(); X.auto = !X.auto; store('hr_dyn_auto', X.auto ? '1' : '0'); e.currentTarget.classList.toggle('on', X.auto); if (X.auto && X.next && !X.typing) X.next(); });
        var S = window.HR.Studio;
        try { if (S && window.THREE) S.mount(root.querySelector('.dy-stage'), { sub: ep.sub, cone: ep.cone || null, shades: ep.shades || null, pose: ep.pose || null, jersey: ep.jersey || null }); } catch (e) { if (typeof console !== 'undefined') console.warn('studio', e); }
        try { var st0 = ST(); if (st0 && st0.onLaugh) st0.onLaugh(laughSyl); } catch (e) { /* a host laughing through the open is heard too (v23g) */ }
        if (!ST()) root.classList.add('flat');     // no 3D available: the show still runs, over a painted backdrop
        var mine = X;
        run().then(function () { if (X === mine) finish(); }, function (e) { if (typeof console !== 'undefined') console.warn('dynamite show', e); if (X === mine) finish(); });
      });
    },
    stop: function () { finish(); },
    face: face,
    _x: function () { return X; }, _card: cardHTML, _meme: memeCv, _tap: function () { tap(null); }
  };
  window.HR.DynShow = api;
})();
