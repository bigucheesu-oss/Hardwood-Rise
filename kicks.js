// kicks.js v37 (Shine): Kick Vault sells the three brands' shoes from Shine's own designs (art/shoe-bases.json, made in
// the Shoe Lab), plus signature colorways built on the same shoes. Each design is split into parts (upper, overlays, laces,
// tongue, collar, midsole, outsole, logo; the dark outline stays as drawn), so a colorway recolors a part and keeps
// Shine's shading, and can add a design on the upper (a crown, a lightning bolt, flames...). The colorways are set here,
// by us: players buy them as they are ("the player shouldn't be able to customize the players' signature shoes").
//   HR.Kicks.items(st)          what is on the wall now (the small-market star's shoe follows the league)
//   HR.Kicks.img(base, cfg)     a data URL of a shoe (cached)
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var W = 40, H = 24;
  var BASES_RAW = {
    boxis: {
      pal: ["#f4f1ea", "#c4cbd3", "#3d5d87", "#4b7cb1", "#e8e4da", "#6c757d", "#5fa8ee", "#334769", "#1f4f96"],
      px: [
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "...................aaa..................",
        "...................aaa..................",
        "........bbbbbbbbbbbaaa..................",
        ".......bbbbbbbbbbbbaaa..................",
        "........cccccddddddeaf..................",
        "........ccddddddgddafafa................",
        "........ccdddddggddgfafaab..............",
        "........cddddgggggdfafaabbaab...........",
        "........hdddggggggdfffaabaabbd..........",
        "........cddddggggggggggbbgbaadcggga.....",
        "........dcddggggggggggggggggggddgggdddd.",
        "........ddddgggggggggaggggggggggdgggggdd",
        ".......adddddggggggggggggggggggggggggggg",
        ".......adddddddddddaidddddcdddddddddaddd",
        ".......aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        ".......aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "........................................",
      ],
      parts: [
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "...................ttt..................",
        "...................ttt..................",
        "........cccccccccccttt..................",
        ".......ccccccccccccttt..................",
        "........aaaaaaaaaaattt..................",
        "........aaaaaaaauaalllll................",
        "........aaaaaaauuaaullllll..............",
        "........aaaaauuuuuallllllllll...........",
        "........aaaauuuuuualllllllllla..........",
        "........aaaaauuuuuuuuuullulllaauuuu.....",
        "........aaaauuuuuuuuuuuuuuuuuuaauuuaaaa.",
        "........aaaauuuuuuuuuuuuuuuuuuuuauuuuuaa",
        ".......saaaaauuuuuuuuuuuuuuuuuuuuuuuuuuu",
        ".......smmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm",
        ".......sssssssssssssssssssssssssssssssss",
        ".......sssssssssssssssssssssssssssssssss",
        "........................................",
      ]
    },
    swish: {
      pal: ["#111111", "#141217", "#bbb9bd", "#ffffff", "#6c757d", "#f4f1ea", "#16131b", "#bb9937", "#8b7131", "#ffd23f", "#8b888f"],
      px: [
        "........................................",
        "........................................",
        "....................aaaaaaaa............",
        "....................baaaaaa.............",
        "....................acccba..............",
        "...................abcdda...............",
        "...................bcddaa...............",
        ".......aaa........abddaa................",
        ".......aaaa.......aacaaa................",
        ".......aaaaaaaaaaaaadaa.................",
        ".......aaaaaaaaaaaeeeeeeee..............",
        ".......aaabaaaaaeeeefe...e..............",
        ".......aaagaaaaeeaaeefea.e..............",
        ".......ahhiaaaaeaaaefeefeea.............",
        ".......ahjjiaaeaaaeeeeefefeea...........",
        ".......ahjjhaaeeeeeaaaeeeeeaaaaaaaaaaa..",
        ".......aahjhaaaaaaaaaaaaaaaaaaaaaaabaa..",
        ".......aaaahhhhibabaaaaaaaaaaaaaaabaaa..",
        ".......aaaaabaaiihjjjjjjjaaaaaaaaabaaa..",
        ".....aaaaaaaaaaaaaaaaaaaaaaaaaaaaabbaa..",
        ".....aacdaaaaaaaaaaaaaaaaabaaaaaaaabba..",
        "......acdddddddddddda...ackdddddddddca..",
        "......ackccccccckcccb...akkcccccccckka..",
        "......aabbbbbbbaaaaaa...abbaaaaaabbbba..",
      ],
      parts: [
        "........................................",
        "........................................",
        "....................oooooooo............",
        "....................ottttto.............",
        "....................otttto..............",
        "...................otttto...............",
        "...................otttto...............",
        ".......ooo........otttto................",
        ".......ouuo.......otttto................",
        ".......ouuuoooooootttto.................",
        ".......ouuuuuuuuuullllllll..............",
        ".......ouuuuuuuullllll...l..............",
        ".......ouuuuuuulluullllo.l..............",
        ".......oaaauuuuluuulllllllo.............",
        ".......oaaaauuluuullllllllllo...........",
        ".......oaaaauullllluuullllluuooooooooo..",
        ".......ouaaauuuuuuuuuuuuuuuuuuuuuuuuuo..",
        ".......ouuuaaaaauuuuuuuuuuuuuuuuuuuuuo..",
        ".......ouuuuuuuaaaaaaaaaauuuuuuuuuuuuo..",
        ".....oouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuo..",
        ".....oummuuuuuuuuuuuuooouuuuuuuuuuuuuo..",
        "......ommmmmmmmmmmmmo...ommmmmmmmmmmmo..",
        "......ossssssssssssso...osssssssssssso..",
        "......ooooooooooooooo...oooooooooooooo..",
      ]
    },
    vest: {
      pal: ["#111111", "#656068", "#b3afaf", "#f4f1ea", "#141217", "#ffffff", "#545862", "#6c757d", "#3a6df0", "#c4cbd3", "#858185"],
      px: [
        "........................................",
        "........................................",
        "....................aaaaa...............",
        "....................baacda..............",
        "...................aaccddda.............",
        "..................aaccddddaa............",
        "..................accdddddce............",
        "..................ecddddddca............",
        ".................aaccddddcea............",
        ".................acccddccea.............",
        "......aeeeeeaaaaaaaccccaa...............",
        ".....aeaafaaaaaaaaaacda.................",
        ".....aeaafaaaaaaaaaghhh.................",
        "......affeeaaaaaiaggafhjjd..............",
        "......afaaaeeeeeiaghahhjddjjj...........",
        "......aaaaiiiaaaiagaahhjddjddjdaaaaa....",
        "......aaaaaaiaaaiagggghjadjddjaaaafafff.",
        ".....aaaaaaaaiaiaaaaaahaaajaaaaaaaaaaaf.",
        ".....aaaaaaaaaiaaaaaahhaaaaaaaaaaaaaaaa.",
        ".....aaaaaaaaaaaaaaaaaahaaaaaaaaaaaaaaa.",
        "....aacccccccccccaaaaahaaaaaaaaaaaaaaaa.",
        "....accdddddddddddaaaaakdddddddddddddda.",
        "....ccddddddddddddda....kkcccccccdddd...",
        "........................................",
      ],
      parts: [
        "........................................",
        "........................................",
        "....................ooooo...............",
        "....................ttttto..............",
        "...................otttttto.............",
        "..................otttttttto............",
        "..................otttttttto............",
        "..................otttttttto............",
        ".................ottttttttto............",
        ".................otttttttoo.............",
        "......ooooooooooouuuuuuoo...............",
        ".....ouuuhuuuuuuuuuuulo.................",
        ".....ouuuhuuuuuuuuullll.................",
        "......ohhuuuuuuuaullulllll..............",
        "......ohuuuuuuuuaullullllllll...........",
        "......ouuuaaauuuauluullllllllllooooo....",
        "......ouuuuuauuuaullllllullllluuuuhuhhh.",
        ".....ouuuuuuuauauuuuuuluuuluuuuuuuuuuuh.",
        ".....ouuuuuuuuauuuuuuuuuuuuuuuuuuuuuuuo.",
        ".....ouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuo.",
        "....oummmmmmmmmmmuuuuumuuuuuuuuuuuuuuuo.",
        "....ommmmmmmmmmmmmuuooommmmmmmmmmmmmmmo.",
        "....ssssssssssssssso....sssssssssssss...",
        "........................................",
      ]
    },
  };

  // ------------------------------------------------------------------ the bases: pixels, parts, each part's own color
  var BASES = {};
  Object.keys(BASES_RAW).forEach(function (id) {
    var R = BASES_RAW[id], px = [], pt = [], cnt = {};
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var ch = R.px[y][x], c = ch === '.' ? '' : R.pal[ch.charCodeAt(0) - 97], p = R.parts[y][x];
      px.push(c); pt.push(p);
      if (c && p !== 'o' && p !== '.') { cnt[p] = cnt[p] || {}; cnt[p][c] = (cnt[p][c] || 0) + 1; }
    }
    var base = {}; Object.keys(cnt).forEach(function (p) { var best = null; Object.keys(cnt[p]).forEach(function (c) { if (!best || cnt[p][c] > cnt[p][best]) best = c; }); base[p] = best; });
    // the upper's extent in each column (for designs that follow the shoe's shape)
    var top = [], bot = [], x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (var cx = 0; cx < W; cx++) { top[cx] = -1; bot[cx] = -1; for (var cy = 0; cy < H; cy++) if (pt[cy * W + cx] === 'u') { if (top[cx] < 0) top[cx] = cy; bot[cx] = cy; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); } }
    BASES[id] = { px: px, pt: pt, base: base, top: top, bot: bot, box: [x0, y0, x1, y1] };
  });

  // ------------------------------------------------------------------ color
  function rgb(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function hex(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function lum(h) { var c = rgb(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function mix(a, b, t) { var A = rgb(a), B = rgb(b); return hex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]); }
  // the new color, lighter or darker by as much as the drawn pixel was next to its part's main color (keeps the shading)
  function shade(c, d) { return d > 0.004 ? mix(c, '#ffffff', Math.min(0.85, d * 1.4)) : d < -0.004 ? mix(c, '#000000', Math.min(0.85, -d * 1.4)) : c; }

  // ------------------------------------------------------------------ designs on the upper: 0 none, 1 the design color, 2 its light core
  function hsh(x, y) { var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return (h ^ (h >>> 16)) >>> 0; }
  function segDist(px, py, ax, ay, bx, by) { var dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))); var qx = ax + t * dx - px, qy = ay + t * dy - py; return Math.sqrt(qx * qx + qy * qy); }
  function polyDist(px, py, P) { var m = 99; for (var i = 0; i < P.length - 1; i++) m = Math.min(m, segDist(px, py, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1])); return m; }
  var CROWN = ['x...x...x', 'xx.xox.xx', 'xxxxxxxxx', 'xoxxoxxox', '.xxxxxxx.'];
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function pattern(B, id, x, y, opt) {
    var bx = B.box, X0 = bx[0], Y0 = bx[1], X1 = bx[2], Y1 = bx[3], wd = X1 - X0, ht = Y1 - Y0, t0 = B.top[x], b0 = B.bot[x];
    var fx = function (f) { return X0 + f * wd; }, fy = function (f) { return Y0 + f * ht; };
    switch (id) {
      case 'stripes': return (x + y) % 4 === 0 ? 1 : 0;
      case 'speed': {   // dashes streaming back from the toe
        var back = (X1 - x) / wd; if (back < 0.25) return 0;
        return (y % 3 === 1 && (x + y * 5) % 9 < 5 + Math.round(back * 3)) ? 1 : 0;
      }
      case 'flames': {
        var rel = (x - X0) / wd, h = (2.2 + 2.6 * Math.abs(Math.sin(x * 0.8)) + 2 * Math.abs(Math.sin(x * 0.31 + 1.3))) * (1.15 - rel * 0.55);
        return y > b0 - h ? (y > b0 - h * 0.45 ? 2 : 1) : 0;
      }
      case 'bolt': {
        var P = opt && opt.P || [[fx(0.04), fy(0.2)], [fx(0.4), fy(0.42)], [fx(0.33), fy(0.6)], [fx(0.92), fy(0.86)]];
        var d = polyDist(x, y, P); return d < 0.75 ? 2 : d < 1.45 ? 1 : 0;
      }
      case 'stars': {
        var cxS = x - (x % 7), cyS = y - (y % 5), hh = hsh(cxS, cyS), sx = cxS + 2 + hh % 3, sy = cyS + 1 + (hh >> 3) % 3;
        if ((hh >> 6) % 3 === 0) return 0;
        return (x === sx && y === sy) ? 2 : ((x === sx && Math.abs(y - sy) === 1) || (y === sy && Math.abs(x - sx) === 1)) ? 1 : 0;
      }
      case 'crown': {
        var ccx = Math.round(fx(opt && opt.cx != null ? opt.cx : 0.42)), cxc = Math.max(0, ccx), ccy = Math.round((B.top[cxc] + B.bot[cxc]) / 2) - 2 + (opt && opt.dy || 0);
        var rx = x - (ccx - 4), ry = y - ccy; if (rx < 0 || rx > 8 || ry < 0 || ry > 4) return 0;
        var ch = CROWN[ry][rx]; return ch === 'x' ? 1 : ch === 'o' ? 2 : 0;
      }
      case 'drip': { var len = 1 + hsh(x, 7) % 5 + (hsh(x, 3) % 4 === 0 ? 3 : 0); return y <= t0 + 1 ? 1 : y <= t0 + len ? (y === t0 + len ? 2 : 1) : 0; }
      case 'speckle': return hsh(x, y) % 9 === 0 ? 1 : 0;
      case 'wave': { var wv = (y + Math.round(1.3 * Math.sin(x * 0.6)) + 40) % 5; return wv === 0 ? 1 : 0; }   // a side-to-side shake
      case 'checker': return ((x >> 1) + (y >> 1)) & 1 ? 1 : 0;
      case 'fade': { var tt = (y - t0) / Math.max(1, b0 - t0 + 1); return tt * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 1 ? 1 : 0; }
      case 'camo': { var n = Math.sin(x * 0.7) + Math.sin(y * 0.9 + x * 0.3) + Math.sin((x + y) * 0.45 + 2); return n > 1.0 ? 1 : n < -1.2 ? 2 : 0; }
      case 'slash': { var dd = segDist(x, y, fx(0.05), fy(1.05), fx(0.95), fy(-0.05)); return dd < 0.8 ? 2 : dd < 1.5 ? 1 : (Math.abs(dd - 3.2) < 0.5 ? 1 : 0); }
    }
    return 0;
  }

  // ------------------------------------------------------------------ drawing
  function paint(baseId, cfg) {   // the 40x24 colors
    var B = BASES[baseId], C = (cfg && cfg.c) || {}, D = cfg && cfg.d, out = [];
    for (var i = 0; i < W * H; i++) {
      var o = B.px[i], p = B.pt[i]; if (!o) { out.push(''); continue; }
      var col = o, x = i % W, y = (i / W) | 0;
      if (p !== 'o' && C[p]) col = shade(C[p], lum(o) - lum(B.base[p]));
      if (p === 'u' && D && D.id && D.id !== 'none') {
        var v = pattern(B, D.id, x, y, D);
        if (v) col = shade(v === 2 ? (D.c2 || mix(D.c, '#ffffff', 0.45)) : D.c, (lum(o) - lum(B.base.u)) * 0.8);
      }
      out.push(col);
    }
    return out;
  }
  var CACHE = {};
  function img(baseId, cfg, scale) {
    scale = scale || 8;
    var key = baseId + '|' + scale + '|' + JSON.stringify(cfg || {});
    if (CACHE[key]) return CACHE[key];
    var cv = document.createElement('canvas'); cv.width = W * scale; cv.height = H * scale;
    var g = cv.getContext('2d'), cols = paint(baseId, cfg);
    for (var i = 0; i < cols.length; i++) if (cols[i]) { g.fillStyle = cols[i]; g.fillRect((i % W) * scale, ((i / W) | 0) * scale, scale, scale); }
    return (CACHE[key] = cv.toDataURL());
  }

  // ------------------------------------------------------------------ what Kick Vault sells
  var BRAND = { swish: 'SWISH', vest: 'THE VEST', boxis: 'BOXI\'S' };
  var MODELS = [
    { id: 'k-swish1', base: 'swish', name: 'Swish 1', price: 220, desc: 'Swish. The original: black, gold and loud. Be Seen.' },
    { id: 'k-vestproto', base: 'vest', name: 'The Vest Proto', price: 180, desc: 'The Vest. Lab-built for players who show up every night.' },
    { id: 'k-boxisfirst', base: 'boxis', name: 'Boxi\'s First', price: 110, desc: 'Boxi\'s. The classic from the garage, still lacing up since 1964.' },
    { id: 'k-king1', base: 'swish', name: 'King 1\'s', price: 275, who: 'Kingston Blaze', desc: 'Kingston "Kingpin" Blaze. Royal purple with a gold crown on the toe.',
      cfg: { c: { u: '#3a1670', a: '#ffd23f', l: '#f4f1ea', t: '#5a2a9a', m: '#f4f1ea', s: '#ffd23f' }, d: { id: 'crown', c: '#ffd23f', c2: '#ff4a5a', cx: 0.8 } } },
    { id: 'k-dash1', base: 'vest', name: 'The Dashes', price: 230, who: 'Dashiell Quintero', desc: 'Dash Quintero. Coral and teal with a lightning bolt for the fastest first step in the league.',
      cfg: { c: { u: '#ff5a4e', a: '#2ec4b6', h: '#ffffff', l: '#f4f1ea', t: '#2ec4b6', m: '#ffffff', s: '#1e8c84' }, d: { id: 'bolt', c: '#2ec4b6', c2: '#e8fffb', P: [[37, 16.5], [30, 18], [32.5, 18.6], [24.5, 20]] } } }
  ];
  // the small-market star: the highest OVR on a small-market team, on Boxi's (the small markets' brand), in his own colors
  var VIBE = {
    'The Verdict': { c: { u: '#1c1d30', a: '#c8a868', l: '#f4f1ea', t: '#1c1d30', c: '#c8a868', m: '#f4f1ea', s: '#3a3d44' }, d: { id: 'stripes', c: '#4a4d6a' }, line: 'Navy pinstripes, gold trim. Case closed.' },
    'Kingpin': { c: { u: '#3a1670', a: '#ffd23f', l: '#ffd23f', t: '#3a1670', c: '#ffd23f', m: '#f4f1ea', s: '#3a1670' }, d: { id: 'crown', c: '#ffd23f', c2: '#ff4a5a' }, line: 'Purple and gold with the crown.' },
    'The Titan': { c: { u: '#6a6e78', a: '#3a6df0', l: '#f4f1ea', t: '#6a6e78', c: '#3a6df0', m: '#f4f1ea', s: '#2a2c32' }, d: { id: 'camo', c: '#4a4e58', c2: '#8a8e98' }, line: 'Stone camo and blue. Built like he is.' },
    'Dash': null,
    'Starboy': { c: { u: '#1c1a4a', a: '#34307a', l: '#ffd23f', t: '#f4f1ea', c: '#ffd23f', m: '#f4f1ea', s: '#1c1a4a' }, d: { id: 'stars', c: '#ffd23f', c2: '#ffffff' }, line: 'A night sky full of gold stars.' },
    'Big Zeke': { c: { u: '#f4f1ff', a: '#111111', l: '#111111', t: '#f4f1ff', c: '#111111', m: '#f4f1ea', s: '#111111' }, d: { id: 'speckle', c: '#111111' }, line: 'White and black, splattered. Bully ball.' },
    'Silk': { c: { u: '#8e44ad', a: '#5a2a7a', l: '#f4f1ea', t: '#e0c8f0', c: '#5a2a7a', m: '#f4f1ea', s: '#5a2a7a' }, d: { id: 'fade', c: '#e0c8f0' }, line: 'A smooth purple fade.' },
    'Thunderclap': { c: { u: '#3a6df0', a: '#ffd23f', l: '#ffd23f', t: '#3a6df0', c: '#ffd23f', m: '#f4f1ea', s: '#17223f' }, d: { id: 'bolt', c: '#ffd23f', c2: '#ffffff' }, line: 'Electric blue with a yellow bolt.' },
    'Jetpack': { c: { u: '#2a2a30', a: '#e8702a', l: '#e8702a', t: '#2a2a30', c: '#e8702a', m: '#f4f1ea', s: '#e8702a' }, d: { id: 'flames', c: '#e8702a', c2: '#ffd23f' }, line: 'Black with afterburner flames.' },
    'The Glacier': { c: { u: '#e8f6fa', a: '#2ec4b6', l: '#ffffff', t: '#e8f6fa', c: '#2ec4b6', m: '#ffffff', s: '#9ad8f0' }, d: { id: 'drip', c: '#9ad8f0', c2: '#2ec4b6' }, line: 'Ice white with a melting blue drip.' },
    'Midnight': { c: { u: '#14122b', a: '#3a3d5a', l: '#c4cbd3', t: '#14122b', c: '#3a3d5a', m: '#2a2c40', s: '#14122b' }, d: { id: 'stars', c: '#c4cbd3', c2: '#ffffff' }, line: 'All black with silver stars.' },
    'Ghost': { c: { u: '#f4f1ff', a: '#c4cbd3', l: '#ffffff', t: '#f4f1ff', c: '#c4cbd3', m: '#ffffff', s: '#c4cbd3' }, d: { id: 'fade', c: '#b8bec8' }, line: 'White fading to gray. Now you see him.' },
    'Wrecking Ball': { c: { u: '#ff5a4e', a: '#111111', l: '#f4f1ea', t: '#ff5a4e', c: '#111111', m: '#f4f1ea', s: '#111111' }, d: { id: 'checker', c: '#c8342c' }, line: 'Red and black checks. Hard hat required.' },
    'Katana': { c: { u: '#14122b', a: '#ff5a4e', l: '#f4f1ea', t: '#14122b', c: '#ff5a4e', m: '#f4f1ea', s: '#14122b' }, d: { id: 'slash', c: '#ff5a4e', c2: '#ffffff' }, line: 'Black with one red slash.' },
    'Rise': { c: { u: '#c2452d', a: '#ffd23f', l: '#ffd23f', t: '#c2452d', c: '#ffd23f', m: '#f4f1ea', s: '#7a2418' }, d: { id: 'flames', c: '#ffd23f', c2: '#ffffff' }, line: 'Phoenix red with rising gold flames.' }
  };
  var NICK_DESIGN = { 'Shimmy': ['wave', 'Wavy lines for the shake that makes defenders fall.'] };
  function smallStar(st) {
    var best = null;
    (st && st.league && st.league.teams || []).forEach(function (t) {
      if (!t || !t.fo || t.fo.market !== 'small') return;
      (t.roster || []).forEach(function (p) { if (p && !p.isMe && p.id != null && (!best || (p.ovr || 0) > (best.p.ovr || 0))) best = { p: p, t: t }; });
    });
    return best;
  }
  function plural(w) { return /s$/i.test(w) ? w + 'es' : w + 's'; }
  function starModel(st) {
    var S = smallStar(st); if (!S) return null;
    var p = S.p, t = S.t, nick = p.nickname || p.nick || '', full = p.name || ((p.first || '') + ' ' + (p.last || '')).trim();
    if (nick === 'Dash' || /Quintero/.test(full) || nick === 'Kingpin' || /Kingston Blaze/.test(full)) return null;   // they already have shoes on the wall
    // the brand he is signed with (the league's shoe deals), Boxi's if he has none
    var L = st.end && st.end.lg && st.end.lg.s && st.end.lg.s[p.id], brand = L && BRAND[L[0]] && (L[3] == null || L[3] >= st.season) ? L[0] : 'boxis';
    var V = VIBE[nick], sur = (full.split(' ').slice(-1)[0] || 'Star');
    var word = nick ? nick.replace(/^the\s+/i, '') : sur;
    // anyone else: his team's colors, with a design from his nickname when one fits
    var ND = NICK_DESIGN[nick] || null;
    var cfg = V ? { c: V.c, d: V.d } : { c: { u: t.primary || '#3a6df0', a: t.secondary || '#f4f1ea', l: '#f4f1ea', t: t.primary || '#3a6df0', c: t.secondary || '#f4f1ea', m: '#f4f1ea', s: t.primary || '#3a6df0' }, d: { id: ND ? ND[0] : 'speckle', c: t.secondary || '#f4f1ea' } };
    var team = t.city ? t.city + ' ' + (t.name || '') : (t.name || 'his team');
    return { id: 'k-star-' + p.id, base: brand, name: 'The ' + plural(word), price: 140, who: full,
      desc: full + (nick ? ' "' + nick + '"' : '') + ', the best player in the small markets (' + team.trim() + '). ' + (V ? V.line : ND ? 'His team\'s colors. ' + ND[1] : 'His team\'s colors.'), cfg: cfg };
  }
  // v37.3 (Shine): the wall is fixed: the three originals, King 1's, The Dashes and Orion "Starboy" Castellanos's Starboys
  // (starModel, the small-market star's shoe that followed the league, is no longer on the wall)
  MODELS.push({ id: 'k-starboys', base: 'boxis', name: 'The Starboys', price: 160, who: 'Orion Castellanos',
    desc: 'Orion "Starboy" Castellanos. A night sky of navy with gold stars.', cfg: { c: VIBE.Starboy.c, d: VIBE.Starboy.d } });
  function models(st) { return MODELS.slice(); }
  function items(st) {
    return models(st).map(function (M) {
      var cfg = M.cfg || null;
      var bc = BRAND[M.base].toLowerCase();   // v37.4: a signature shoe sits in its brand's tab as well as SIGNATURE
      return { id: M.id, name: M.name, price: M.price, cat: bc, cats: M.who ? [bc, 'signature'] : [bc], desc: M.desc, img: img(M.base, cfg),
        data: { kick: { base: M.base, cfg: cfg, who: M.who || null } } };
    });
  }
  // v52 (Shine): who wears a brand (the league's real shoe deals, biggest names first; you on top when it's yours)
  function catBrand(cat) { for (var k in BRAND) if (BRAND[k].toLowerCase() === String(cat || '').toLowerCase()) return k; return null; }
  function signed(st, b) {
    var EN = HR.Endorse, out = { you: false, list: [] }; if (!EN || !st) return out;
    try { var d = EN.activeShoe(st); out.you = !!(d && d.b === b); } catch (e) { /* */ }
    try { out.list = EN.brandRoster(st, b, 999) || []; } catch (e) { out.list = []; }
    return out;
  }
  // v52 (Shine): "use the actual shoes". The shoe a player wears: his own colorway when the wall sells one (King 1's, The
  // Dashes, The Starboys), the colors his nickname calls for (VIBE), or his team's colors on his brand's shoe; with no
  // player, the brand's own shoe as Kick Vault sells it. Returns { base, cfg } for img()/paint().
  function stock(b) { for (var i = 0; i < MODELS.length; i++) if (MODELS[i].base === b && !MODELS[i].who) return { base: b, cfg: MODELS[i].cfg || null }; return { base: BASES[b] ? b : 'swish', cfg: null }; }
  function shoeFor(b, p, t) {
    if (!BASES[b]) b = 'swish';
    if (!p) return stock(b);
    var full = p.name || ((p.first || '') + ' ' + (p.last || '')).trim(), nick = p.nickname || p.nick || '';
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].who && MODELS[i].who === full) return { base: b, cfg: MODELS[i].cfg || null };
    var V = VIBE[nick]; if (V) return { base: b, cfg: { c: V.c, d: V.d } };
    var c1 = (t && t.primary) || '#3a6df0', c2 = (t && t.secondary) || '#f4f1ea', ND = NICK_DESIGN[nick];
    return { base: b, cfg: { c: { u: c1, a: c2, l: '#f4f1ea', t: c1, c: c2, m: '#f4f1ea', s: c1 }, d: { id: ND ? ND[0] : 'speckle', c: c2 } } };
  }
  HR.Kicks = { BASES: BASES, BRAND: BRAND, MODELS: MODELS, VIBE: VIBE, items: items, models: models, img: img, paint: paint, smallStar: smallStar, catBrand: catBrand, signed: signed, shoeFor: shoeFor, stock: stock, W: W, H: H };
})();
