// Hardwood Rise — v28: the rookie contract (Shine)
// After the origin flashback the white lifts onto black, the way the Chosen One's memory opens. A contract is slid across
// to you: the team that drafted you on the letterhead, the fine print as little black bars, the deal itself in plain
// type (the real rookie-scale numbers from frontoffice.js, so what you sign is what the career pays), and an X______ line
// you sign with your own finger. Then the club's stamp, the paper is pulled away, and the same white takes the screen
// again so the draft can hand over to the career exactly as before.
//
// HR.Signing.run(ctx) -> Promise<{ sig }>   ctx = { white, team, name, pick, year, number, position, origin, app, Snd,
//   fast, logo }. `white` is the #dn-white overlay, fully white when this starts and fully white again when it resolves.
//   `sig` is a small PNG data URL of the signature (or null). Nothing here touches the save.
// HR.Signing.sig(gm) -> svg markup of that GM's signature; HR.Signing.sigStyle(gm) -> { chaos, kind: pro | loose | wild }
// HR.Signing.deal(pick) -> { amt, yrs, total }   the rookie-scale deal for a pick (amt in $K, as the front office keeps it)
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var PW = 360, PH = 540;                       // the paper, in its own pixels; it is scaled to fit the screen

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = seed >>> 0 || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function money(k) { return '$' + Math.round((+k || 0) * 1000).toLocaleString('en-US'); }
  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  // the deal: the same rookie scale newCareer uses (sim.js v24): drafted = 4 years at rookieScale(pick); undrafted = 2 at the minimum
  function deal(pick) {
    var FO = HR.FO, pk = parseInt(pick, 10) || 0;
    var amt = FO && FO.rookieScale ? (pk ? FO.rookieScale(pk) : 1500) : (pk ? Math.max(1800, Math.round(15000 * Math.pow(0.925, clamp(pk, 1, 60) - 1) / 50) * 50) : 1500);
    var yrs = pk ? 4 : 2;
    return { amt: amt, yrs: yrs, total: amt * yrs, pick: pk };
  }

  // a paragraph of fine print: rows of little black bars ("words"), the last row short
  function bars(R, rows, w) {
    var h = '';
    for (var r = 0; r < rows; r++) {
      var max = r === rows - 1 ? w * (0.3 + R() * 0.4) : w, x = 0, row = '';
      if (r === 0 && R() < 0.5) { row += '<i class="cs-ind"></i>'; x += 14; }
      while (true) {
        var ww = Math.round(5 + R() * R() * 34);
        if (x + ww > max) { if (r !== rows - 1 && max - x > 6) row += '<i style="width:' + Math.round(max - x - 3) + 'px"></i>'; break; }
        row += '<i style="width:' + ww + 'px"></i>'; x += ww + 3;
      }
      h += '<div class="cs-row">' + row + '</div>';
    }
    return '<div class="cs-para">' + h + '</div>';
  }
  // ---- v28c: the GM's own signature. Every GM signs differently, from who he is (frontoffice.js makeGM: risk, ego, biz):
  // business makes it professional (the whole name, level, legible, even size), risk makes it abstract (one huge
  // initial, then loops, spikes and zigzags instead of letters), ego makes it big (the capital, the underline, the
  // swoosh). The same GM always signs the same way (seeded by his name).
  var SIG_FONT = '"Mrs Saint Delafield", "Segoe Script", "Brush Script MT", cursive';
  function sigStyle(gm) {
    var risk = clamp(+(gm && gm.risk) || 50, 0, 100) / 100, biz = clamp(+(gm && gm.biz) || 50, 0, 100) / 100, ego = clamp(+(gm && gm.ego) || 50, 0, 100) / 100;
    var chaos = clamp(0.1 + risk * 0.95 - (biz - 0.5) * 0.5, 0, 1);       // 0 = boardroom, 1 = a seismograph
    return { risk: risk, biz: biz, ego: ego, chaos: chaos, kind: chaos < 0.38 ? 'pro' : chaos < 0.68 ? 'loose' : 'wild' };
  }
  // a smooth path through points (Catmull-Rom as cubic Béziers)
  function smooth(P) {
    if (P.length < 2) return '';
    var d = 'M' + P[0][0].toFixed(1) + ' ' + P[0][1].toFixed(1);
    for (var i = 0; i < P.length - 1; i++) {
      var p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }
  // the scrawl that stands in for letters: from (x, y) to x1, wilder with chaos
  function scrawl(R, x, y, x1, c) {
    var P = [[x, y]], base = y, ph = R() * 6;
    while (x < x1) {
      var r = R();
      if (c > 0.45 && r < c * 0.22) {                    // a loop: up, back over itself, down
        var h = 8 + c * 16 + R() * 6;
        P.push([x + 4, base - h * 0.7], [x - 2 - c * 4, base - h], [x - 4, base - h * 0.4], [x + 6, base + 2]); x += 9;
      } else if (c > 0.6 && r < c * 0.36) {              // a spike
        P.push([x + 3, base - 14 - c * 16 - R() * 8], [x + 6, base + 3]); x += 8;
      } else {                                           // a hump (a letter, more or less)
        ph += 1.3 + R() * (0.6 + c * 2.2);
        x += 4 + (1 - c) * 3 + R() * (3 + c * 6);
        P.push([x, base - Math.abs(Math.sin(ph)) * (3 + c * 12) * (0.6 + R() * 0.8)]);
      }
      base += (R() - 0.5) * c * 3; base = clamp(base, y - 6, y + 6);
    }
    return smooth(P);
  }
  // a hand-drawn signature from the GM signature lab (gmsigs.js): cropped to the ink, smoothed, width per segment
  function handSig(D) {
    var S = D && D.s; if (!S || !S.length) return '';
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, h = '', K = 1.6;
    S.forEach(function (s) { for (var i = 0; i + 2 < s.length; i += 3) { x0 = Math.min(x0, s[i]); y0 = Math.min(y0, s[i + 1]); x1 = Math.max(x1, s[i]); y1 = Math.max(y1, s[i + 1]); } });
    if (x0 > x1) return '';
    S.forEach(function (s) {
      var n = Math.floor(s.length / 3);
      if (n === 1) { h += '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + (s[2] * 0.6 * K).toFixed(1) + '"/>'; return; }
      for (var i = 0; i < n; i++) {
        var a = Math.max(0, i - 1) * 3, b = i * 3, c = Math.min(n - 1, i + 1) * 3;
        var mx0 = (s[a] + s[b]) / 2, my0 = (s[a + 1] + s[b + 1]) / 2, mx1 = (s[b] + s[c]) / 2, my1 = (s[b + 1] + s[c + 1]) / 2;
        if (mx0 === mx1 && my0 === my1) continue;
        h += '<path d="M' + mx0.toFixed(1) + ' ' + my0.toFixed(1) + 'Q' + s[b] + ' ' + s[b + 1] + ' ' + mx1.toFixed(1) + ' ' + my1.toFixed(1) + '" style="stroke-width:' + (s[b + 2] * K).toFixed(2) + '"/>';
      }
    });
    var pad = 8;
    return '<svg class="cs-gsig k-hand" viewBox="' + (x0 - pad).toFixed(0) + ' ' + (y0 - pad).toFixed(0) + ' ' + (x1 - x0 + pad * 2).toFixed(0) + ' ' + (y1 - y0 + pad * 2).toFixed(0) + '" preserveAspectRatio="xMinYMax meet" overflow="visible">' + h + '</svg>';
  }
  function gmSig(gm, R) {
    var own = gm && gm.name && HR.GM_SIGS && HR.GM_SIGS[gm.name];
    if (own) { var hs = handSig(own); if (hs) return hs; }
    var S = sigStyle(gm), c = S.chaos;
    var first = String((gm && gm.first) || (gm && gm.name ? String(gm.name).split(' ')[0] : 'G'));
    var last = String((gm && gm.last) || (gm && gm.name ? String(gm.name).split(' ').slice(1).join(' ') : 'Manager') || 'Manager');
    var tilt = -(2 + R() * 3) - c * 9 * (R() < 0.8 ? 1 : -0.6), ink = 'cs-gi';
    var h = '', W = 196, B = 33;
    if (S.kind === 'pro') {
      // the whole name, level and legible; a neat rule under it if he likes himself
      var txt = S.biz > 0.62 ? first + ' ' + last : first.charAt(0) + '. ' + last, fs = 31 + S.ego * 8, est = txt.length * fs * 0.3;
      var tl = Math.min(est, 168);
      h += '<text x="6" y="' + B + '" font-size="' + fs.toFixed(1) + '"' + (est > 168 ? ' textLength="' + tl.toFixed(0) + '" lengthAdjust="spacingAndGlyphs"' : '') + '>' + esc(txt) + '</text>';
      if (S.ego > 0.55) h += '<path d="M' + (10 + R() * 6).toFixed(1) + ' ' + (B + 5) + ' Q' + (tl * 0.5 + 10).toFixed(1) + ' ' + (B + 8 + S.ego * 3).toFixed(1) + ' ' + (tl + 14).toFixed(1) + ' ' + (B + 2).toFixed(1) + '"/>';
      if (S.ego > 0.8) h += '<path d="M' + (tl * 0.3 + 10).toFixed(1) + ' ' + (B + 10) + ' L' + (tl + 6).toFixed(1) + ' ' + (B + 7) + '"/>';
      tilt *= 0.5;
    } else if (S.kind === 'loose') {
      // a real capital and the start of the name, then it trails off into a scrawl
      var fs2 = 26 + S.ego * 10, keep = last.slice(0, 1 + Math.round((0.68 - c) / 0.3 * 2));
      h += '<text x="4" y="' + B + '" font-size="' + fs2.toFixed(1) + '">' + esc(first.charAt(0)) + '</text>';
      var x0 = 4 + fs2 * 0.42;
      h += '<text x="' + x0.toFixed(1) + '" y="' + B + '" font-size="' + (fs2 * 0.9).toFixed(1) + '">' + esc(keep) + '</text>';
      var x1 = x0 + keep.length * fs2 * 0.3 + 2;
      h += '<path d="' + scrawl(R, x1, B - 3, x1 + 40 + R() * 50 + S.ego * 20, c) + '"/>';
      if (S.ego > 0.5) h += '<path d="M2 ' + (B + 6) + ' C' + (W * 0.3) + ' ' + (B + 12) + ' ' + (W * 0.6) + ' ' + (B + 2) + ' ' + (W * 0.8 + S.ego * 20).toFixed(0) + ' ' + (B - 8 - S.ego * 6).toFixed(1) + '"/>';
    } else {
      // abstract: one giant initial (or two, crashed together), then a seismograph, then a slash through it all
      var fs3 = 40 + S.ego * 22 + c * 8;
      h += '<text x="0" y="' + (B + 4) + '" font-size="' + fs3.toFixed(1) + '">' + esc(first.charAt(0)) + '</text>';
      if (c > 0.85) h += '<text x="' + (fs3 * 0.3).toFixed(1) + '" y="' + (B + 2) + '" font-size="' + (fs3 * 0.8).toFixed(1) + '">' + esc(last.charAt(0)) + '</text>';
      var xs = fs3 * (c > 0.85 ? 0.62 : 0.42);
      h += '<path d="' + scrawl(R, xs, B - 4, Math.min(W - 6, xs + 70 + R() * 50 + c * 30), c) + '"/>';
      var sy = B - 12 - R() * 14, fl = R();
      if (fl < 0.45 + S.ego * 0.3)   // the slash up through it all
        h += '<path d="M' + (xs * 0.2).toFixed(1) + ' ' + (B + 9) + ' C' + (W * 0.35) + ' ' + (B + 4 + R() * 6).toFixed(1) + ' ' + (W * 0.7) + ' ' + (sy + 10).toFixed(1) + ' ' + (W - 2) + ' ' + sy.toFixed(1) + '"/>';
      else if (fl < 0.85)            // a lasso back under the name
        h += '<path d="M' + (W * 0.75).toFixed(0) + ' ' + (B - 2) + ' C' + (W * 0.9).toFixed(0) + ' ' + (B + 10) + ' ' + (W * 0.2).toFixed(0) + ' ' + (B + 12) + ' ' + (xs * 0.4).toFixed(1) + ' ' + (B + 4) + '"/>';
      else                           // two hard strokes through the middle
        h += '<path d="M' + (xs * 0.6).toFixed(1) + ' ' + (B - 10) + ' L' + (W * 0.7).toFixed(0) + ' ' + (B - 16) + ' M' + (xs * 0.8).toFixed(1) + ' ' + (B - 5) + ' L' + (W * 0.62).toFixed(0) + ' ' + (B - 11) + '"/>';
      if (S.ego > 0.6) h += '<circle cx="' + (W * 0.55 + R() * 30).toFixed(1) + '" cy="' + (B - 22 - R() * 6).toFixed(1) + '" r="1.6"/>';
    }
    return '<svg class="cs-gsig k-' + S.kind + '" viewBox="0 0 ' + W + ' 44" preserveAspectRatio="xMinYMax meet" overflow="visible" style="font-family:' + SIG_FONT.replace(/"/g, "'") + '">' +
      '<g transform="rotate(' + tilt.toFixed(1) + ' 10 ' + B + ')">' + h + '</g></svg>';
  }
  function gmLabel(gm) {
    var n = gm && (gm.name || ((gm.first || '') + ' ' + (gm.last || '')).trim());
    return n ? esc(String(n).toUpperCase()) + ', GENERAL MANAGER' : 'FOR THE CLUB · GENERAL MANAGER';
  }

  // the pen on paper: a looped scratch whose loudness and pitch follow the stroke speed
  function Scratch(Snd) {
    var c = Snd && Snd.ctx, nil = { set: function () {}, stop: function () {} };
    if (!c || Snd.muted) return nil;
    try {
      var b = c.createBuffer(1, Math.floor(c.sampleRate * 0.8), c.sampleRate), d = b.getChannelData(0), last = 0;
      for (var i = 0; i < d.length; i++) { var w = Math.random() * 2 - 1; last = last * 0.55 + w * 0.45; d[i] = last * (Math.random() < 0.02 ? 2.2 : 1); }
      var s = c.createBufferSource(), f = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain();
      s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.9; hp.type = 'highpass'; hp.frequency.value = 900;
      g.gain.value = 0; s.connect(f); f.connect(hp); hp.connect(g); g.connect(c.destination); s.start();
      return {
        set: function (v) { var t = c.currentTime; g.gain.setTargetAtTime(clamp(v, 0, 1) * 0.11, t, 0.03); f.frequency.setTargetAtTime(1800 + clamp(v, 0, 1) * 2600, t, 0.05); },
        stop: function () { try { g.gain.setTargetAtTime(0, c.currentTime, 0.04); setTimeout(function () { try { s.stop(); } catch (e) {} }, 300); } catch (e) {} }
      };
    } catch (e) { return nil; }
  }

  function run(ctx) {
    ctx = ctx || {};
    var app = ctx.app || document.getElementById('app'), white = ctx.white, Snd = ctx.Snd || { play: function () {}, tone: function () {}, noise: function () {} };
    var team = ctx.team || { city: 'Dunmore', name: 'Lanterns', primary: '#ff5a4e', secondary: '#f4f1ff', abbr: 'DUN' };
    var name = String(ctx.name || 'Rookie'), year = +ctx.year || 2027, D = deal(ctx.pick), fast = !!ctx.fast, sp = fast ? 0.45 : 1;
    var R = rng(hash(name + '|' + team.city + team.name + '|' + year));
    var timers = [], alive = true, resolveRun;
    var later = function (ms, fn) { var id = setTimeout(function () { if (!alive) return; try { fn(); } catch (e) { console.warn('signing', e); } }, ms * sp); timers.push(id); return id; };
    var ink = '#14163a';

    // ---------------------------------------------------------------- the page
    var club = team.city + ' ' + team.name;
    // v35 (Shine): you don't take in the exact numbers on draft night. The salary and total are what you'll remember: a
    // range around the real rookie-scale deal (money.js readContract, the same reading the bank shows until you hire an
    // agent). The real numbers are still what the career pays.
    var MN = HR.Money, K = null;
    try { if (MN) K = MN.readContract(D.amt, MN.ctKey({ team: team.id, start: 1, end: D.yrs, signed: 1 }), name, null); } catch (e) { K = null; }
    var salTxt = K && K.lo != null ? MN.usdShort(K.lo) + '–' + MN.usdShort(K.hi) : money(D.amt);
    var totTxt = K && K.lo != null ? MN.usdShort(K.lo * D.yrs) + '–' + MN.usdShort(K.hi * D.yrs) : money(D.total);
    var first = year, lastY = year + D.yrs - 1;
    var drafted = D.pick ? year + ' DRAFT · ROUND 1 · ' + ordinal(D.pick).toUpperCase() + ' OVERALL' : 'UNDRAFTED FREE AGENT';
    var terms = [
      ['PLAYER', esc(name.toUpperCase()) + (ctx.number != null && ctx.number !== '' ? ' <u>#' + esc(ctx.number) + '</u>' : '') + (ctx.position ? ' <u>' + esc(ctx.position) + '</u>' : '')],
      ['CLUB', esc(club.toUpperCase())],
      ['ACQUIRED', esc(drafted)],
      ['TERM', D.yrs + ' SEASONS <u>' + first + '–' + lastY + '</u>'],
      ['SALARY', esc(salTxt) + ' <u>PER SEASON</u>'],
      ['SCALE', D.pick ? 'ROOKIE SCALE · FULLY GUARANTEED' : 'LEAGUE MINIMUM'],
      ['EXTENSION', 'ELIGIBLE IN FINAL SEASON']
    ];
    var termsH = terms.map(function (t) { return '<div><dt>' + t[0] + '</dt><dd>' + t[1] + '</dd></div>'; }).join('');
    var root = el('div', 'cs');
    var logoImg = ctx.logo ? '<img class="cs-logo" src="' + ctx.logo + '" alt="">' : '<span class="cs-logo cs-logo-fb">' + esc(team.abbr || '') + '</span>';
    root.innerHTML =
      '<div class="cs-light"></div>' +
      '<div class="cs-paper" style="--tc:' + esc(team.primary) + ';--tc2:' + esc(team.secondary) + '">' +
        '<div class="cs-band"></div>' +
        '<header class="cs-hd">' + logoImg + '<div class="cs-hdt"><small>HARDWOOD LEAGUE · UNIFORM PLAYER CONTRACT</small><b style="--n:' + club.length + '">' + esc(club.toUpperCase()) + '</b></div>' +
          '<span class="cs-no">No. ' + year + '-' + (D.pick ? ('0' + D.pick).slice(-2) : 'UD') + '</span></header>' +
        '<div class="cs-intro"><span>THIS AGREEMENT</span>' + bars(R, 2, 300) + '</div>' +
        '<dl class="cs-terms">' + termsH + '</dl>' +
        '<div class="cs-total' + (K && K.lo != null ? ' rng' : '') + '"><small>TOTAL · PAID AT SEASON END</small><b><span>' + esc(totTxt) + '</span>/' + D.yrs + ' YRS</b></div>' +
        '<div class="cs-sec"><span>§ 1.</span>' + bars(R, 3, 280) + '</div>' +
        '<div class="cs-sec"><span>§ 2.</span>' + bars(R, 2, 280) + '</div>' +
        '<div class="cs-sec"><span>§ 3.</span>' + bars(R, 2, 280) + '</div>' +
        '<div class="cs-sigs"><div class="cs-club">' + gmSig(team.gm, rng(hash('gm|' + ((team.gm && team.gm.name) || team.city)))) + '<i></i><small>' + gmLabel(team.gm) + '</small></div>' +
          '<div class="cs-date"><b>JUNE 26, ' + year + '</b><i></i><small>DATE</small></div></div>' +
        '<div class="cs-sign"><span class="cs-x">X</span><canvas></canvas><i class="cs-line"></i><small>PLAYER · ' + esc(name.toUpperCase()) + '</small></div>' +
        '<div class="cs-foot">' + bars(R, 1, 200) + '<span>PAGE 1 OF 38</span></div>' +
        '<div class="cs-stamp"><small>HARDWOOD LEAGUE OFFICE</small><b>APPROVED</b><small>JUN 27 ' + year + '</small></div>' +
      '</div>' +
      '<div class="cs-pen"><i></i></div>' +
      '<div class="cs-hint"><b>SIGN ON THE LINE</b><small>Draw your signature · drag the page to read it</small></div>' +
      '<div class="cs-tap">TAP TO SIGN</div>' +
      '<div class="cs-sbar"><i></i></div>' +
      '<div class="cs-btns"><button type="button" class="cs-clr">CLEAR</button><button type="button" class="cs-ok off">SIGN IT</button></div>';
    app.appendChild(root);
    var paper = root.querySelector('.cs-paper'), cv = root.querySelector('.cs-sign canvas'), sigBox = root.querySelector('.cs-sign');
    var btnOk = root.querySelector('.cs-ok'), btnClr = root.querySelector('.cs-clr'), pen = root.querySelector('.cs-pen');

    // ---------------------------------------------------------------- where the paper sits
    var view = 'off', pose = { x: 0, y: 0, s: 1, r: 0 };
    function box() { return { w: root.clientWidth || app.clientWidth || 400, h: root.clientHeight || app.clientHeight || 800 }; }
    function fitScale() { var b = box(); return Math.min(b.w * 0.92 / PW, b.h * 0.9 / PH); }
    function sigRect() { return { x: sigBox.offsetLeft, y: sigBox.offsetTop, w: sigBox.offsetWidth, h: sigBox.offsetHeight }; }
    function poseFor(v) {
      var b = box(), s = fitScale();
      if (v === 'off') return { x: b.w * 0.06, y: -(b.h * 0.5 + PH * s * 0.75), s: s, r: 13 };
      if (v === 'land') return { x: 0, y: 0, s: s, r: -2.2 };
      if (v === 'fit') return { x: 0, y: 0, s: s, r: 0 };
      if (v === 'away') return { x: -b.w * 0.04, y: -(b.h * 0.5 + PH * s * 0.8), s: s * 0.96, r: -9 };
      // 'sign': push in on the X line; it sits a little above the middle so the buttons have room below
      var q = sigRect(), ss = Math.min(b.w * 0.95 / (q.w + 16), b.h * 0.42 / (q.h + 60), s * 2.6);
      ss = Math.max(ss, s);
      var cx = q.x + q.w / 2 - PW / 2, cy = q.y + q.h / 2 - PH / 2;
      return { x: -cx * ss, y: -cy * ss - b.h * 0.06, s: ss, r: 0 };
    }
    function place(v, ms, ease) {
      view = v; pose = poseFor(v);
      paper.style.transition = ms ? 'transform ' + Math.round(ms * sp) + 'ms ' + (ease || 'cubic-bezier(.2,.7,.25,1)') : 'none';
      apply();
      if (!ms) void paper.offsetWidth;
      bar();
    }
    function apply() { paper.style.transform = 'translate(-50%, -50%) translate(' + pose.x.toFixed(1) + 'px, ' + pose.y.toFixed(1) + 'px) scale(' + pose.s.toFixed(4) + ') rotate(' + pose.r + 'deg)'; }

    // ---------------------------------------------------------------- reading the rest of the page while zoomed in (v28b)
    // In the signing view the page can be dragged up and down (finger, mouse or wheel) from anywhere but the X line and
    // the buttons, from the top of the page down to its bottom edge resting just above the buttons. It glides a little.
    var pan = null, glide = 0;
    function panRange() {
      var b = box(), btns = root.querySelector('.cs-btns'), btTop = b.h - (btns.offsetHeight || 50) - b.h * 0.07, half = PH / 2 * pose.s;
      var hi = half - b.h / 2 + 14, lo = btTop - 14 - b.h / 2 - half, base = poseFor('sign').y;
      if (lo > hi) lo = hi = (lo + hi) / 2;
      return { lo: Math.min(lo, base), hi: Math.max(hi, base) };
    }
    function bar() {
      var sb = root.querySelector('.cs-sbar'); if (!sb) return;
      var rg = view === 'sign' ? panRange() : null, span = rg ? rg.hi - rg.lo : 0;
      sb.classList.toggle('on', span > 8);
      if (span <= 8) return;
      var b = box(), frac = clamp(b.h / (PH * pose.s), 0.12, 0.9), k = (rg.hi - pose.y) / span;
      sb.firstChild.style.height = (frac * 100).toFixed(1) + '%'; sb.firstChild.style.top = (k * (1 - frac) * 100).toFixed(1) + '%';
    }
    function panTo(y) {
      var rg = panRange(); pose.y = clamp(y, rg.lo, rg.hi);
      paper.style.transition = 'none'; apply(); bar();
      if (!root.classList.contains('panned') && Math.abs(pose.y - poseFor('sign').y) > 10) root.classList.add('panned');
    }
    function panStart(e) {
      if (view !== 'sign' || stage !== 'sign') return false;
      if (e.target && e.target.closest && (e.target.closest('.cs-btns') || e.target === cv)) return false;
      cancelAnimationFrame(glide);
      pan = { id: e.pointerId, y0: e.clientY, p0: pose.y, ly: e.clientY, lt: performance.now(), v: 0 };
      try { root.setPointerCapture(e.pointerId); } catch (er) {}
      root.classList.add('dragging');
      return true;
    }
    function panMove(e) {
      if (!pan || e.pointerId !== pan.id) return;
      e.preventDefault();
      var t = performance.now(), dt = Math.max(1, t - pan.lt);
      pan.v = pan.v * 0.6 + ((e.clientY - pan.ly) / dt) * 0.4; pan.ly = e.clientY; pan.lt = t;
      panTo(pan.p0 + e.clientY - pan.y0);
    }
    function panEnd(e) {
      if (!pan || (e && e.pointerId !== pan.id)) return;
      var v = performance.now() - pan.lt > 90 ? 0 : pan.v; pan = null;
      root.classList.remove('dragging');
      var last = performance.now();
      (function step() {
        var t = performance.now(), dt = Math.min(40, t - last); last = t;
        if (Math.abs(v) < 0.02 || view !== 'sign') return;
        var y0 = pose.y; panTo(pose.y + v * dt); if (pose.y === y0) return;
        v *= Math.pow(0.994, dt);
        glide = requestAnimationFrame(step);
      })();
    }
    root.addEventListener('pointermove', panMove);
    root.addEventListener('pointerup', panEnd); root.addEventListener('pointercancel', panEnd);
    root.addEventListener('wheel', function (e) {
      if (view !== 'sign' || stage !== 'sign') return;
      e.preventDefault(); cancelAnimationFrame(glide);
      panTo(pose.y - (e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
    }, { passive: false });
    // the pen lies beside the paper where there is room (landscape), else below it (portrait)
    function placePen() {
      var b = box(), s = fitScale(), side = (b.w - PW * s) / 2, under = (b.h - PH * s) / 2, x, y, r;
      if (side >= 64) { x = b.w / 2 + PW * s / 2 + side * 0.5; y = b.h / 2 + 30; r = 14; }
      else if (under >= 34) { x = b.w / 2 + PW * s * 0.12; y = b.h / 2 + PH * s / 2 + Math.min(under * 0.5, 46); r = 78; }
      else { pen.style.display = 'none'; return; }
      pen.style.display = ''; pen.style.left = x.toFixed(0) + 'px'; pen.style.top = y.toFixed(0) + 'px'; pen.style.setProperty('--pr', r + 'deg');
    }
    // the hint goes under the X line when there is room above the buttons, else above it
    function placeHint() {
      var hint = root.querySelector('.cs-hint'), btns = root.querySelector('.cs-btns'); if (!hint || view !== 'sign') return;
      var b = box(), q = sigRect(), top = b.h / 2 + pose.y + (q.y + q.h - PH / 2) * pose.s + 16, pb = b.h / 2 + pose.y + PH / 2 * pose.s + 18, btTop = b.h - (btns.offsetHeight || 50) - b.h * 0.07;
      var hh = hint.offsetHeight || 40;
      if (pb + hh <= btTop - 6) top = Math.max(top, pb);   // under the paper itself when it ends on the screen
      if (top + hh > btTop - 6) top = Math.max(6, b.h / 2 + pose.y + (q.y - PH / 2) * pose.s - hh - 14);
      hint.style.top = top.toFixed(0) + 'px';
    }
    function onSize() { place(view, 0); sizeCanvas(); placePen(); placeHint(); }
    window.addEventListener('resize', onSize);
    place('off', 0);

    // ---------------------------------------------------------------- the signature (strokes kept in paper pixels)
    var strokes = [], cur = null, inkLen = 0, signing = false, scratch = null, cw = 0, chh = 0;
    function sizeCanvas() {
      cw = cv.offsetWidth; chh = cv.offsetHeight;
      var k = Math.max(1, pose.s) * (window.devicePixelRatio || 1);
      cv.width = Math.round(cw * k); cv.height = Math.round(chh * k);
      redraw();
    }
    function seg(g, a, b, c2) {   // a quadratic through the midpoints, width from the pen speed
      g.lineWidth = b.w; g.beginPath();
      g.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2); g.quadraticCurveTo(b.x, b.y, (b.x + c2.x) / 2, (b.y + c2.y) / 2); g.stroke();
    }
    function drawStroke(g, s) {
      if (!s.length) return;
      if (s.length === 1) { g.beginPath(); g.arc(s[0].x, s[0].y, s[0].w * 0.6, 0, Math.PI * 2); g.fill(); return; }
      var p = [s[0]].concat(s, [s[s.length - 1]]);
      for (var i = 1; i < p.length - 1; i++) seg(g, p[i - 1], p[i], p[i + 1]);
    }
    function redraw() {
      var g = cv.getContext('2d'); if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(cv.width / (cw || 1), 0, 0, cv.height / (chh || 1), 0, 0);
      g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
      strokes.forEach(function (s) { drawStroke(g, s); });
    }
    function pt(e) {
      var r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * cw, y: (e.clientY - r.top) / r.height * chh, t: performance.now() };
    }
    function down(e) {
      if (!signing) return;
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
      if (Snd.init) try { Snd.init(); } catch (er) {}
      if (!scratch) scratch = Scratch(Snd);
      var p = pt(e); p.w = 1.9; cur = [p]; cur.sx = p.x; cur.sy = p.y; strokes.push(cur); redraw();
      root.classList.add('inking');
    }
    function move(e) {
      if (!cur) return;
      e.preventDefault();
      var list = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (!list || !list.length) list = [e];
      list.forEach(function (ev) {
        var p = pt(ev), q = cur[cur.length - 1];
        cur.sx += (p.x - cur.sx) * 0.6; cur.sy += (p.y - cur.sy) * 0.6; p.x = cur.sx; p.y = cur.sy;   // a light stabiliser
        var d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 0.8) return;
        var v = d / Math.max(4, p.t - q.t);   // paper px per ms
        p.w = q.w + (clamp(2.6 - v * 1.6, 1.05, 2.6) - q.w) * 0.35;
        cur.push(p); inkLen += d;
        if (scratch) scratch.set(clamp(v * 0.9, 0.15, 1));
      });
      var g = cv.getContext('2d'), n = cur.length;
      if (g && n >= 3) { seg(g, cur[n - 3], cur[n - 2], cur[n - 1]); }
      if (inkLen > 40 && btnOk.classList.contains('off')) { btnOk.classList.remove('off'); try { Snd.play('tick'); } catch (er) {} }
    }
    function up() {
      if (!cur) return;
      if (cur.length > 2) cur[cur.length - 1].w *= 0.6;   // a tapered end
      cur = null; if (scratch) scratch.set(0); redraw();
      root.classList.remove('inking');
    }
    ['touchstart', 'touchmove'].forEach(function (t) { cv.addEventListener(t, function (e) { if (signing) e.preventDefault(); }, { passive: false }); });   // iOS: no scrolling under the pen
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
    btnClr.addEventListener('click', function () { if (!signing) return; strokes = []; inkLen = 0; redraw(); btnOk.classList.add('off'); try { Snd.play('whoosh'); } catch (e) {} });
    btnOk.addEventListener('click', function () { if (!signing || btnOk.classList.contains('off')) return; signed(); });

    // ---------------------------------------------------------------- the scene
    var stage = 'black';
    function snd(fn) { try { fn(); } catch (e) {} }
    function liftWhite(secs) {
      if (!white || !white.isConnected) return;
      white.classList.remove('go', 'fade'); white.classList.add('full');
      white.style.transition = 'opacity ' + secs + 's cubic-bezier(.4, 0, .5, 1)';
      requestAnimationFrame(function () { requestAnimationFrame(function () { white.style.opacity = '0'; white.style.pointerEvents = 'none'; }); });
    }
    function slideIn() {
      stage = 'slide';
      root.classList.add('lit');
      snd(function () { Snd.noise(1.0, 0.05, 700); Snd.noise(0.7, 0.035, 2600); });
      place('land', 1250, 'cubic-bezier(.12,.72,.2,1)');
      later(1000, function () { snd(function () { Snd.tone(130, 0.14, 'sine', 0.07, -40); Snd.noise(0.08, 0.04, 400); }); });
      later(1350, function () { placePen(); pen.classList.add('in'); snd(function () { Snd.noise(0.35, 0.03, 1800); Snd.tone(900, 0.04, 'triangle', 0.02, 0, 0.32); }); });
      later(1900, function () { stage = 'read'; root.classList.add('read'); snd(function () { Snd.tone(1568, 0.3, 'triangle', 0.022); Snd.tone(2093, 0.4, 'triangle', 0.016, 0, 0.08); }); });
      later(3200, function () { if (stage === 'read') root.classList.add('tapme'); });
      later(6200, toSign);
    }
    function toSign() {
      if (stage !== 'read') return;
      stage = 'sign';
      root.classList.remove('tapme'); root.classList.add('signing');
      pen.classList.add('taken'); snd(function () { Snd.noise(0.25, 0.03, 1600); });
      place('sign', 900, 'cubic-bezier(.4,0,.2,1)'); placeHint();
      later(950, function () { sizeCanvas(); signing = true; root.classList.add('ready'); snd(function () { Snd.play('alert'); }); });
    }
    function signed() {
      signing = false; stage = 'done';
      if (scratch) { scratch.stop(); scratch = null; }
      pan = null; cancelAnimationFrame(glide); root.classList.remove('ready', 'signing', 'panned', 'dragging'); root.classList.add('signed');
      var sig = null;
      try { sig = exportSig(); } catch (e) { sig = null; }
      snd(function () { Snd.play('tap'); });
      later(250, function () { place('fit', 900, 'cubic-bezier(.4,0,.2,1)'); });
      later(1250, function () { root.classList.add('stamped'); snd(function () { Snd.play('thud'); Snd.noise(0.12, 0.06, 600); }); });
      later(1500, function () { pen.classList.remove('taken'); });
      // v78 (Shine): the stamped page stays a moment longer on a new career: the screen greys, the price is lit up and
      // you are told why it is a range ("you're gonna need an agent"). tour.js draws it; without it the page just leaves.
      var leave = function () { snd(function () { Snd.noise(0.9, 0.05, 800); }); place('away', 1100, 'cubic-bezier(.5,0,.75,.4)'); root.classList.add('gone'); later(300, function () { whiteOut(sig); }); };
      var T = HR.Tour, beat = !ctx.noTour && T && typeof T.contract === 'function' && K && K.lo != null;
      later(beat ? 2300 : 2700, function () {
        var p = null;
        if (beat) { try { p = T.contract({ root: root, app: app, Snd: Snd, fast: fast, salary: salTxt, total: totTxt, years: D.yrs }); } catch (e) { console.warn('tour', e); p = null; } }
        if (p && typeof p.then === 'function') p.then(function () { if (alive) leave(); }, function () { if (alive) leave(); }); else leave();
      });
    }
    function whiteOut(sig) {
      var ms = fast ? 900 : 2400;
      if (!white || !white.isConnected) { later(ms / sp, function () { done(sig); }); return; }
      white.classList.remove('fade', 'full', 'go'); white.style.transition = ''; white.style.opacity = ''; white.style.pointerEvents = '';
      void white.offsetWidth;
      white.style.setProperty('--wd', ms + 'ms'); white.classList.add('go');
      snd(function () { Snd.play('whiteout'); });
      setTimeout(function () { if (!alive) return; white.classList.add('full'); setTimeout(function () { done(sig); }, 500); }, ms);
    }
    // the signature, cropped to the ink, as a small PNG
    function exportSig() {
      if (!strokes.length) return null;
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      strokes.forEach(function (s) { s.forEach(function (p) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }); });
      var pad = 4, k = 2, w = Math.ceil(x1 - x0 + pad * 2), h = Math.ceil(y1 - y0 + pad * 2);
      var c = document.createElement('canvas'); c.width = w * k; c.height = h * k;
      var g = c.getContext('2d'); g.setTransform(k, 0, 0, k, (pad - x0) * k, (pad - y0) * k);
      g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
      strokes.forEach(function (s) { drawStroke(g, s); });
      return c.toDataURL('image/png');
    }
    function onTap(e) {
      if (panStart(e)) return;
      if (stage === 'read' && !(e.target && e.target.closest && e.target.closest('.cs-btns'))) toSign();
    }
    root.addEventListener('pointerdown', onTap);

    function done(sig) {
      if (!alive) return;
      cleanup();
      if (resolveRun) resolveRun({ sig: sig || null });
    }
    function cleanup() {
      alive = false;
      timers.forEach(clearTimeout); cancelAnimationFrame(glide);
      window.removeEventListener('resize', onSize);
      if (scratch) { scratch.stop(); scratch = null; }
      if (root.parentNode) root.remove();
    }

    var api = { root: root, deal: D, stage: function () { return stage; }, toSign: toSign, sign: function () { if (signing && inkLen > 40) signed(); }, abort: function () { done(null); },
      ink: function (pts) { strokes.push(pts.map(function (p) { return { x: p[0], y: p[1], w: p[2] || 2 }; })); inkLen += 100; redraw(); btnOk.classList.remove('off'); } };
    HR.Signing._live = api;
    return new Promise(function (resolve) {
      resolveRun = resolve;
      // the white lifts onto black; a beat of nothing; then the paper comes across the table
      liftWhite(fast ? 0.9 : 2.2);
      try { if (document.fonts && document.fonts.load) document.fonts.load('30px "Mrs Saint Delafield"'); } catch (e) {}
      later(fast ? 1100 : 2600, slideIn);
    });
  }

  HR.Signing = { run: run, deal: deal, money: money, sig: function (gm, seed) { return gmSig(gm, rng(hash('gm|' + (seed || (gm && gm.name) || '')))); }, sigStyle: sigStyle };
})();
