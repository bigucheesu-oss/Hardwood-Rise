// homes.js v40 (Shine): what Skyline Estates (the city's house market) sells. Six homes, one for each step up:
//   $1M  The Cornerstone       SIGNATURE HOME      a craftsman on a tree-lined street, a hoop over the garage
//   $5M  Glasshouse Heights    LUXURY RESIDENCE    a glass and concrete house on a hill over the city lights
//   $10M Ivory Gate Manor      GRAND MANSION       a white stone manor, columns, a fountain in the drive
//   $15M Villa Marbella        PRESTIGE MANSION    a clifftop villa over the sea, an infinity pool
//   $40M Crown Hill Estate     CELEBRITY ESTATE    gates, a cypress drive, tennis and a full court in your colours
//   $80M The Pinnacle          MEGA MANSION        a palace on a headland: helipad, terraced pools, an indoor arena
// Every home costs $26K a year per $1M it cost (property tax and upkeep). money.js charges it at payday with the
// jewelry insurance, and the bank's default rules cover it (what you can't pay goes on your debt; a house can be taken).
// Buying one plays its own 3D cinematic (HR.Arrival.home / runHome, arrival-src/11-home.js).
//   HR.Homes.items(st)     the listings ({ id, name, price, cat, desc, img, data: { home: id } })
//   HR.Homes.get(id)       one home's full sheet (tier, tag, beds, baths, sqft, feats, fee)
//   HR.Homes.fee(price)    a home's yearly fee in dollars
//   HR.Homes.img(id)       its listing photo (a data URL)
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var FEE = 26000;   // dollars a year for every $1,000,000 of price
  var LIST = [
    { id: 'h_cornerstone', tier: 1, name: 'The Cornerstone', tag: 'SIGNATURE HOME', cat: 'home', price: 1000000, beds: 4, baths: 3, sqft: 3200,
      feats: ['Wraparound porch', 'Hoop over the garage', 'Two-car garage', 'Tree-lined street'],
      desc: 'A four-bedroom craftsman on a quiet, tree-lined street. A wraparound porch, a big backyard and a hoop over the garage.' },
    { id: 'h_glasshouse', tier: 2, name: 'Glasshouse Heights', tag: 'LUXURY RESIDENCE', cat: 'home', price: 5000000, beds: 5, baths: 6, sqft: 6800,
      feats: ['Floor-to-ceiling glass', 'Heated pool', 'City-light views', 'Home gym'],
      desc: 'Glass, concrete and warm wood on a hill above the city. Every room looks out over the lights.' },
    { id: 'h_ivorygate', tier: 3, name: 'Ivory Gate Manor', tag: 'GRAND MANSION', cat: 'mansion', price: 10000000, beds: 7, baths: 9, sqft: 14000,
      feats: ['Columned portico', 'Fountain courtyard', 'Grand staircase', 'Wine cellar'],
      desc: 'A white stone manor with a columned entrance, two wings and a fountain at the top of the drive.' },
    { id: 'h_marbella', tier: 4, name: 'Villa Marbella', tag: 'PRESTIGE MANSION', cat: 'mansion', price: 15000000, beds: 8, baths: 10, sqft: 18500,
      feats: ['Infinity pool', 'Clifftop sea views', 'Arched loggia', 'Guest villa'],
      desc: 'A Mediterranean villa on the cliffs. Terracotta roofs, palms, and an infinity pool that runs into the sunset.' },
    { id: 'h_crownhill', tier: 5, name: 'Crown Hill Estate', tag: 'CELEBRITY ESTATE', cat: 'estate', price: 40000000, beds: 10, baths: 14, sqft: 32000,
      feats: ['Private gates', 'Full outdoor court', 'Tennis court', '10-car garage', 'Screening room'],
      desc: 'Behind its own gates at the end of a cypress drive. A full court painted in your colours, tennis, a pool house and a ten-car garage.' },
    { id: 'h_pinnacle', tier: 6, name: 'The Pinnacle', tag: 'MEGA MANSION', cat: 'estate', price: 80000000, beds: 16, baths: 22, sqft: 65000,
      feats: ['Helipad', 'Terraced pools', 'Indoor arena', 'Private beach', '20-car garage', 'Grand ballroom'],
      desc: 'A palace on its own headland over the ocean. A helipad, three terraced pools, a private beach and a full-size indoor arena.' }
  ];
  var BY = {}; LIST.forEach(function (h) { BY[h.id] = h; });
  function fee(price) { return Math.round((+price || 0) / 1e6 * FEE); }
  function money(v) { v = Math.round(v); return v >= 1e6 ? '$' + (Math.round(v / 1e4) / 100) + 'M' : v >= 1e3 ? '$' + (Math.round(v / 10) / 100) + 'K' : '$' + v; }
  function get(id) { var h = BY[id]; return h ? Object.assign({ fee: fee(h.price) }, h) : null; }
  function items(st) {
    return LIST.map(function (h) {
      return { id: h.id, name: h.name, price: h.price, cat: h.cat, cats: [h.cat === 'home' ? 'homes' : h.cat === 'mansion' ? 'mansions' : 'estates'],
        desc: h.tag + ' · ' + h.beds + ' beds · ' + h.baths + ' baths · ' + h.sqft.toLocaleString('en-US') + ' sq ft. ' + h.desc + ' Property tax and upkeep: ' + money(fee(h.price)) + ' a year.',
        img: img(h.id), data: { home: h.id }, tier: h.tier, tag: h.tag };
    });
  }

  // ------------------------------------------------------------------ the listing photos (256 x 144, drawn once)
  var PICS = {};
  function mixHex(a, b, t) {
    var A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), o = '#';
    [16, 8, 0].forEach(function (s) { var v = Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t); o += (v < 16 ? '0' : '') + v.toString(16); });
    return o;
  }
  function rng(seed) { var a = seed >>> 0 || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function lg(g, x0, y0, x1, y1, st) { var G = g.createLinearGradient(x0, y0, x1, y1); st.forEach(function (s) { G.addColorStop(s[0], s[1]); }); return G; }
  function rg(g, x, y, r0, r1, st) { var G = g.createRadialGradient(x, y, r0, x, y, r1); st.forEach(function (s) { G.addColorStop(s[0], s[1]); }); return G; }
  function sky(g, W, H, stops, sun) {
    g.fillStyle = lg(g, 0, 0, 0, H, stops); g.fillRect(0, 0, W, H);
    if (sun) { g.fillStyle = rg(g, sun[0], sun[1], 2, sun[2] * 7, [[0, 'rgba(255,236,200,0.95)'], [0.12, 'rgba(255,190,120,0.45)'], [1, 'rgba(255,170,110,0)']]); g.fillRect(0, 0, W, H); g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(sun[0], sun[1], sun[2], 0, 7); g.fill(); }
  }
  function hills(g, W, y, amp, colr, r, n) { g.fillStyle = colr; g.beginPath(); g.moveTo(0, 144); for (var x = 0; x <= W; x += 8) g.lineTo(x, y - Math.abs(Math.sin(x / (n || 40) + r * 9)) * amp - Math.sin(x / 13 + r) * amp * 0.2); g.lineTo(W, 144); g.closePath(); g.fill(); }
  function tree(g, x, y, s, c, kind) {
    if (kind === 'palm') { g.strokeStyle = '#7a5a3a'; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 4 * s, y - 14 * s, x + 2 * s, y - 26 * s); g.stroke(); g.fillStyle = c; for (var i = 0; i < 6; i++) { var a = i / 6 * Math.PI * 2; g.beginPath(); g.ellipse(x + 2 * s + Math.cos(a) * 6 * s, y - 26 * s + Math.sin(a) * 2.5 * s, 7 * s, 1.8 * s, a, 0, 7); g.fill(); } return; }
    if (kind === 'cypress') { g.fillStyle = '#4a3a2a'; g.fillRect(x - 0.8 * s, y - 3 * s, 1.6 * s, 3 * s); g.fillStyle = c; g.beginPath(); g.ellipse(x, y - 13 * s, 3.2 * s, 11 * s, 0, 0, 7); g.fill(); return; }
    g.fillStyle = '#5a3e2a'; g.fillRect(x - 1 * s, y - 7 * s, 2 * s, 7 * s);
    g.fillStyle = c; g.beginPath(); g.arc(x, y - 12 * s, 7 * s, 0, 7); g.arc(x - 5 * s, y - 9 * s, 5 * s, 0, 7); g.arc(x + 5 * s, y - 9 * s, 5 * s, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,240,180,0.18)'; g.beginPath(); g.arc(x - 2 * s, y - 15 * s, 4 * s, 0, 7); g.fill();
  }
  function wins(g, x, y, w, h, cols, rows, lit, fr) {
    var cw = w / cols, ch = h / rows;
    for (var i = 0; i < cols; i++) for (var j = 0; j < rows; j++) {
      var X = x + i * cw + cw * 0.2, Y = y + j * ch + ch * 0.18, ww = cw * 0.6, hh = ch * 0.64;
      g.fillStyle = fr || '#ffffff'; g.fillRect(X - 1, Y - 1, ww + 2, hh + 2);
      g.fillStyle = lg(g, 0, Y, 0, Y + hh, lit ? [[0, '#ffe2a0'], [1, '#ffb860']] : [[0, '#9ac4e4'], [1, '#4a6a8a']]); g.fillRect(X, Y, ww, hh);
    }
  }
  function roof(g, x0, x1, y, h, c, over) { over = over || 4; g.fillStyle = c; g.beginPath(); g.moveTo(x0 - over, y); g.lineTo((x0 + x1) / 2, y - h); g.lineTo(x1 + over, y); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x0 - over, y, x1 - x0 + over * 2, 2); }
  function hip(g, x0, x1, y, h, c) { var w = x1 - x0; g.fillStyle = c; g.beginPath(); g.moveTo(x0 - 4, y); g.lineTo(x0 + w * 0.22, y - h); g.lineTo(x1 - w * 0.22, y - h); g.lineTo(x1 + 4, y); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(x0 - 4, y); g.lineTo(x0 + w * 0.22, y - h); g.lineTo(x0 + w * 0.3, y - h); g.lineTo(x0 + 6, y); g.fill(); }
  function pool(g, x, y, w, h) { g.fillStyle = lg(g, x, y, x + w, y + h, [[0, '#7ae0f4'], [0.5, '#2aa8d8'], [1, '#1a78b8']]); g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,0.45)'; for (var i = 0; i < 6; i++) g.fillRect(x + 4 + i * w / 6, y + 2 + (i % 2) * 2, w / 10, 1); }
  var DRAW = {
    1: function (g, W, H, r) {   // the craftsman at golden hour
      sky(g, W, H, [[0, '#6a9ae0'], [0.65, '#ffd8a0'], [1, '#ffc080']], [40, 74, 7]);
      hills(g, W, 96, 10, '#7a9a6a', r(), 30);
      tree(g, 20, 110, 1.6, '#4a7a34'); tree(g, 236, 112, 1.8, '#3f6e30'); tree(g, 214, 108, 1.2, '#5a8a3a');
      g.fillStyle = '#6aa04a'; g.fillRect(0, 108, W, 36); g.fillStyle = '#5a9040'; for (var i = 0; i < 40; i++) g.fillRect(r() * W, 110 + r() * 30, 3, 1);
      g.fillStyle = '#8a8a8e'; g.fillRect(0, 132, W, 12); g.fillStyle = '#c8c4bc'; g.fillRect(0, 128, W, 4);
      // the house: two storeys, a gable, a porch, the garage with a hoop
      g.fillStyle = '#5a7a9a'; g.fillRect(70, 62, 92, 48); g.fillStyle = '#e8e0d0'; for (var y = 64; y < 110; y += 4) g.fillRect(70, y, 92, 1);
      roof(g, 70, 162, 64, 30, '#5a3a32', 6);
      wins(g, 78, 70, 76, 16, 4, 1, 0); wins(g, 112, 90, 40, 14, 2, 1, 0);
      g.fillStyle = '#7a3a2a'; g.fillRect(90, 90, 10, 18); g.fillStyle = '#ffd27a'; g.fillRect(97, 99, 1, 1);
      g.fillStyle = '#f4efe4'; g.fillRect(74, 86, 84, 3); for (var p = 76; p < 160; p += 14) g.fillRect(p, 88, 2, 20);
      g.fillStyle = '#6a8aa8'; g.fillRect(162, 78, 44, 32); roof(g, 162, 206, 80, 14, '#5a3a32', 3);
      g.fillStyle = '#e8e4dc'; g.fillRect(168, 86, 32, 24); g.fillStyle = 'rgba(0,0,0,0.12)'; for (var q = 88; q < 110; q += 4) g.fillRect(168, q, 32, 1);
      g.fillStyle = '#ffffff'; g.fillRect(178, 68, 12, 8); g.strokeStyle = '#ff6a1a'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(184, 78, 3, 1, 0, 0, 7); g.stroke();
      g.fillStyle = '#b8b0a4'; g.beginPath(); g.moveTo(168, 110); g.lineTo(200, 110); g.lineTo(214, 128); g.lineTo(160, 128); g.fill();
      g.fillStyle = '#ffffff'; for (var f = 4; f < 64; f += 5) g.fillRect(f, 112, 2, 9); g.fillRect(2, 114, 62, 2);
      tree(g, 50, 116, 1.1, '#4f8a3a');
    },
    2: function (g, W, H, r) {   // glass on a hill at sunset, the city lights below
      sky(g, W, H, [[0, '#2a3a7a'], [0.55, '#e88a7a'], [1, '#ffb070']], [196, 84, 6]);
      g.fillStyle = '#3a2a4a'; for (var b = 0; b < 40; b++) { var bx = r() * W, bh = 6 + r() * 22; g.fillRect(bx, 100 - bh, 4 + r() * 6, bh); }
      g.fillStyle = '#2a1e34'; g.fillRect(0, 96, W, 48);
      for (var l = 0; l < 160; l++) { g.fillStyle = r() < 0.7 ? 'rgba(255,214,140,0.9)' : 'rgba(255,255,255,0.8)'; g.fillRect(r() * W, 96 + r() * 14, 1, 1); }
      g.fillStyle = '#3a4a34'; g.beginPath(); g.moveTo(0, 144); g.lineTo(0, 112); g.quadraticCurveTo(110, 100, 256, 108); g.lineTo(256, 144); g.fill();
      // the lower box, the cantilevered upper box, the glass
      g.fillStyle = '#e8e6e2'; g.fillRect(50, 88, 120, 26); g.fillStyle = '#f4f2ee'; g.fillRect(88, 62, 128, 24); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(88, 86, 128, 2);
      g.fillStyle = lg(g, 0, 66, 0, 84, [[0, '#ffe0a8'], [1, '#ffa860']]); g.fillRect(96, 66, 112, 17);
      g.fillStyle = lg(g, 0, 92, 0, 112, [[0, '#ffd898'], [1, '#e89048']]); g.fillRect(58, 92, 70, 20);
      g.fillStyle = 'rgba(30,30,40,0.9)'; for (var m = 96; m < 210; m += 14) g.fillRect(m, 66, 1, 17); for (var n = 58; n < 128; n += 12) g.fillRect(n, 92, 1, 20);
      g.fillStyle = '#9a6a42'; g.fillRect(132, 90, 34, 24); g.fillStyle = 'rgba(0,0,0,0.25)'; for (var s = 134; s < 166; s += 3) g.fillRect(s, 90, 1, 24);
      g.fillStyle = '#d8d0c4'; g.fillRect(30, 114, 180, 6); pool(g, 60, 120, 120, 9);
      g.fillStyle = '#26301f'; tree(g, 26, 118, 1.2, '#2e4a2a'); tree(g, 230, 112, 1.4, '#2a4228');
    },
    3: function (g, W, H, r) {   // the white manor, columns, fountain
      sky(g, W, H, [[0, '#6aa0e8'], [0.7, '#cfe2f4'], [1, '#f4e8d0']], null);
      hills(g, W, 92, 8, '#7aa070', r(), 36);
      tree(g, 14, 104, 1.8, '#3f6e30'); tree(g, 244, 104, 1.8, '#3f6e30'); tree(g, 34, 102, 1.3, '#4a7a34'); tree(g, 222, 102, 1.3, '#4a7a34');
      g.fillStyle = '#6aa04a'; g.fillRect(0, 100, W, 44);
      g.fillStyle = '#f2eee4'; g.fillRect(40, 70, 48, 32); g.fillRect(168, 70, 48, 32); g.fillRect(84, 52, 88, 50);
      hip(g, 40, 88, 72, 10, '#4a5260'); hip(g, 168, 216, 72, 10, '#4a5260'); hip(g, 84, 172, 54, 14, '#4a5260');
      g.fillStyle = '#e8e2d4'; g.fillRect(100, 34, 5, 8); g.fillRect(152, 34, 5, 8);
      wins(g, 44, 74, 40, 26, 3, 2, 0); wins(g, 172, 74, 40, 26, 3, 2, 0); wins(g, 88, 56, 80, 22, 6, 2, 0);
      g.fillStyle = '#f8f6f0'; g.beginPath(); g.moveTo(104, 66); g.lineTo(128, 52); g.lineTo(152, 66); g.fill();
      g.fillStyle = '#ffffff'; for (var c = 106; c <= 148; c += 8.4) g.fillRect(c, 66, 3, 34);
      g.fillStyle = '#5a3a2a'; g.fillRect(122, 84, 12, 18);
      g.fillStyle = '#d8d2c4'; g.beginPath(); g.ellipse(128, 124, 70, 12, 0, 0, 7); g.fill(); g.fillStyle = '#6aa04a'; g.beginPath(); g.ellipse(128, 124, 38, 6, 0, 0, 7); g.fill();
      g.fillStyle = '#eae6dc'; g.fillRect(122, 112, 12, 10); g.fillStyle = 'rgba(160,220,255,0.9)'; g.fillRect(126, 104, 4, 8); g.fillRect(120, 110, 16, 2);
      g.fillStyle = '#3a6a30'; for (var hgx = 6; hgx < 250; hgx += 12) if (hgx < 90 || hgx > 166) g.fillRect(hgx, 104, 10, 5);
    },
    4: function (g, W, H, r) {   // the villa on the cliff at sunset
      sky(g, W, H, [[0, '#3a4a9a'], [0.55, '#ff9a72'], [1, '#ffc488']], [214, 78, 8]);
      g.fillStyle = lg(g, 0, 80, 0, 144, [[0, '#4a6aa0'], [1, '#1a3a68']]); g.fillRect(120, 80, 136, 64);
      g.fillStyle = 'rgba(255,200,140,0.7)'; for (var s = 0; s < 20; s++) g.fillRect(200 + r() * 30, 82 + s * 3, 6 + r() * 10, 1);
      g.fillStyle = '#8a6a50'; g.beginPath(); g.moveTo(0, 144); g.lineTo(0, 98); g.lineTo(170, 98); g.lineTo(180, 120); g.lineTo(168, 144); g.fill();
      g.fillStyle = '#6a8a4a'; g.fillRect(0, 96, 172, 4);
      g.fillStyle = '#f4e8d4'; g.fillRect(24, 64, 60, 34); g.fillRect(80, 54, 56, 44); g.fillRect(132, 74, 34, 24);
      hip(g, 24, 84, 66, 10, '#c8643a'); hip(g, 80, 136, 56, 14, '#c8643a'); hip(g, 132, 166, 76, 8, '#c8643a');
      g.fillStyle = '#3a2a22'; for (var a = 86; a < 132; a += 12) { g.beginPath(); g.moveTo(a, 98); g.lineTo(a, 82); g.arc(a + 4.5, 82, 4.5, Math.PI, 0); g.lineTo(a + 9, 98); g.fill(); }
      wins(g, 28, 70, 52, 12, 4, 1, 1, '#f4e8d4'); wins(g, 84, 60, 48, 14, 4, 1, 1, '#f4e8d4');
      pool(g, 100, 98, 70, 6);
      tree(g, 14, 98, 1.5, '#4a7a3a', 'palm'); tree(g, 186, 114, 1.0, '#2a3a2a', 'cypress'); tree(g, 70, 98, 1.0, '#2e4a2a', 'cypress');
    },
    5: function (g, W, H, r) {   // the gates, the cypress drive, the big house at dusk
      sky(g, W, H, [[0, '#1a2050'], [0.6, '#8a5a8a'], [1, '#ff9a6a']], null);
      hills(g, W, 84, 12, '#2a2a3e', r(), 34);
      g.fillStyle = '#2a3a2a'; g.fillRect(0, 84, W, 60);
      g.fillStyle = '#e8e4dc'; g.fillRect(56, 56, 144, 30); g.fillRect(96, 44, 64, 42);
      g.fillStyle = '#3a3a44'; g.fillRect(52, 54, 152, 3); g.fillRect(92, 42, 72, 3);
      wins(g, 60, 60, 136, 24, 10, 2, 1, '#e8e4dc'); g.fillStyle = lg(g, 0, 48, 0, 84, [[0, '#ffe4a8'], [1, '#ffb060']]); g.fillRect(108, 48, 40, 36);
      g.fillStyle = 'rgba(40,40,50,0.9)'; for (var m = 108; m < 150; m += 8) g.fillRect(m, 48, 1, 36);
      g.fillStyle = '#c8c0b0'; g.beginPath(); g.moveTo(122, 86); g.lineTo(134, 86); g.lineTo(150, 144); g.lineTo(106, 144); g.fill();
      for (var c = 0; c < 6; c++) { var t = c / 6, yy = 92 + t * t * 52; tree(g, 116 - 12 - t * 40, yy, 0.6 + t * 1.2, '#1e2e1e', 'cypress'); tree(g, 140 + 12 + t * 40, yy, 0.6 + t * 1.2, '#1e2e1e', 'cypress'); }
      g.fillStyle = '#d8d2c4'; g.fillRect(70, 112, 10, 32); g.fillRect(176, 112, 10, 32); g.fillStyle = '#ffd27a'; g.fillRect(72, 108, 6, 4); g.fillRect(178, 108, 6, 4);
      g.strokeStyle = '#1a1a1a'; g.lineWidth = 1.4; for (var i = 80; i < 104; i += 4) { g.beginPath(); g.moveTo(i, 144); g.lineTo(i, 118); g.stroke(); } for (var j = 152; j < 176; j += 4) { g.beginPath(); g.moveTo(j, 144); g.lineTo(j, 118); g.stroke(); }
      g.strokeStyle = '#d8b050'; g.lineWidth = 1.2; g.beginPath(); g.arc(91, 128, 6, 0, 7); g.stroke(); g.beginPath(); g.arc(164, 128, 6, 0, 7); g.stroke();
      g.fillStyle = 'rgba(255,220,150,0.25)'; g.beginPath(); g.arc(75, 110, 10, 0, 7); g.arc(181, 110, 10, 0, 7); g.fill();
    },
    6: function (g, W, H, r) {   // the palace on the headland at night, fireworks
      sky(g, W, H, [[0, '#080c24'], [0.7, '#2a2a5a'], [1, '#6a3a6a']], null);
      g.fillStyle = '#ffffff'; for (var s = 0; s < 50; s++) g.fillRect(r() * W, r() * 60, 1, 1);
      [[46, 30, '#ffd23f'], [212, 24, '#ff5aa0'], [178, 44, '#6ad0ff']].forEach(function (f) { for (var i = 0; i < 18; i++) { var a = i / 18 * Math.PI * 2; g.fillStyle = f[2]; g.fillRect(f[0] + Math.cos(a) * 12, f[1] + Math.sin(a) * 12, 1.6, 1.6); g.globalAlpha = 0.5; g.fillRect(f[0] + Math.cos(a) * 7, f[1] + Math.sin(a) * 7, 1, 1); g.globalAlpha = 1; } });
      g.fillStyle = lg(g, 0, 100, 0, 144, [[0, '#1a2a5a'], [1, '#0a1430']]); g.fillRect(0, 100, W, 44);
      g.fillStyle = '#1a1a24'; g.beginPath(); g.moveTo(10, 144); g.lineTo(30, 104); g.lineTo(226, 104); g.lineTo(246, 144); g.fill();
      g.fillStyle = '#ece6d8'; g.fillRect(40, 70, 176, 34); g.fillRect(96, 56, 64, 48);
      g.fillStyle = '#ece6d8'; g.beginPath(); g.arc(128, 56, 18, Math.PI, 0); g.fill(); g.fillStyle = '#d8b050'; g.fillRect(127, 32, 2, 8);
      g.fillStyle = '#c8a040'; g.fillRect(38, 68, 180, 3); g.fillRect(94, 54, 68, 3);
      wins(g, 44, 74, 168, 26, 14, 2, 1, '#ece6d8'); g.fillStyle = '#ece6d8'; for (var c = 100; c < 160; c += 8) g.fillRect(c, 62, 3, 42);
      g.fillStyle = 'rgba(80,200,255,0.9)'; g.fillRect(56, 106, 40, 4); g.fillRect(70, 112, 40, 4); g.fillRect(150, 108, 46, 4);
      g.strokeStyle = '#ffd23f'; g.lineWidth = 1; g.beginPath(); g.arc(220, 100, 7, 0, 7); g.stroke(); g.fillStyle = '#ffd23f'; g.font = 'bold 8px sans-serif'; g.fillText('H', 217, 103);
      g.fillStyle = 'rgba(255,220,150,0.18)'; g.fillRect(40, 60, 176, 46);
    }
  };
  function img(id) {
    if (PICS[id]) return PICS[id];
    var h = BY[id]; if (!h || typeof document === 'undefined') return '';
    var c = document.createElement('canvas'); c.width = 256; c.height = 144;
    var g = c.getContext('2d'), r = rng(h.tier * 7919 + 13);
    try { DRAW[h.tier](g, 256, 144, r); } catch (e) { g.fillStyle = '#1a2a3a'; g.fillRect(0, 0, 256, 144); }
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, 256, 15); g.font = '700 10px "Barlow Condensed", Arial, sans-serif'; g.fillStyle = '#ffd98a'; g.textBaseline = 'middle';
    g.fillText(h.tag, 6, 8); g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.fillText(h.beds + ' BD · ' + h.baths + ' BA', 250, 8);
    return (PICS[id] = c.toDataURL());
  }

  // ------------------------------------------------------------------ the cinematic: the home you just bought (or one you own)
  function play(st, id, ctx) {
    var A = HR.Arrival; if (!A || !A.homeView || !A.runHome) return null;
    var v = null; try { v = A.homeView(st, get(id)); } catch (e) { if (window.console) console.warn('home view', e); }
    if (!v) return null;
    try { return A.runHome(v, ctx || {}); } catch (e) { if (window.console) console.warn('home cinematic', e); return null; }
  }

  HR.Homes = { LIST: LIST, FEE: FEE, items: items, get: get, fee: fee, img: img, play: play, money: money };
  if (typeof module !== 'undefined') module.exports = HR.Homes;
})();
