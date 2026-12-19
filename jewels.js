// jewels.js v39 (Shine): what Aurelia (the city's jewelry store) sells, made to go with Shine's casual redesign.
// Chains, necklaces, earrings and rings. Each piece is drawn on the player sprite by sprites.js (JEWELS, drawJewels):
// buy one and you put it on, and the MY JEWELRY tab lets you swap or take pieces off. One piece per slot.
//   HR.Jewels.items(st)        what is in the cases ({ id, name, price, cat, desc, img, data: { jewel: slot } })
//   HR.Jewels.wear(st, id)     put a piece on (replaces whatever is in its slot)
//   HR.Jewels.takeOff(st, id)  take it off
//   HR.Jewels.worn(st, id)     is it on?
//   HR.Jewels.img(id)          its picture in the case (a close-up of a player wearing it, on velvet), a data URL
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var CATS = { chain: 'chain', necklace: 'necklace', ears: 'earrings', ring: 'ring' };
  var LIST = [
    { id: 'j_cuban_gold', name: 'Gold Cuban Link', price: 112500, desc: 'A heavy 14k gold Cuban link that sits right on the collar.' },
    { id: 'j_rope_white', name: 'White Gold Rope', price: 70000, desc: 'A twisted white gold rope chain. Clean with a plain tee.' },
    { id: 'j_cuban_iced', name: 'Iced Cuban Link', price: 625000, desc: 'The gold Cuban, set with diamonds on every other link.' },
    { id: 'j_franco_rose', name: 'Rose Gold Franco', price: 80000, desc: 'A slim rose gold Franco chain. Warm and quiet.' },
    { id: 'j_franco_canary', name: 'Canary Diamond Franco', price: 1100000, desc: 'Gold Franco links set with yellow canary diamonds.', vault: 1 },
    { id: 'j_cuban_full', name: 'Fully Iced Cuban', price: 1400000, desc: 'A custom gold Cuban with diamonds on every single link. Over 100 carats.', vault: 1 },
    { id: 'j_crown', name: 'Crown Pendant', price: 150000, desc: 'A gold crown with a ruby in the middle, on a long gold chain.' },
    { id: 'j_ball_iced', name: 'Iced Ball Pendant', price: 300000, desc: 'A basketball in orange sapphires and diamonds, on white gold.' },
    { id: 'j_tennis', name: 'Diamond Tennis Necklace', price: 450000, desc: 'A full line of diamonds. It catches every camera flash.' },
    { id: 'j_onyx_beads', name: 'Onyx Bead Necklace', price: 23750, desc: 'Black onyx beads. Low key, goes with everything.' },
    { id: 'j_riviera', name: 'Emerald Riviera', price: 6500000, desc: 'Colombian emeralds and white diamonds in a full circle. An estate piece.', vault: 1 },
    { id: 'j_medallion', name: 'The Rise Medallion', price: 12000000, desc: 'One of one. A double strand of diamonds and a gold medallion around a rare blue diamond.', vault: 1 },
    { id: 'j_studs', name: 'Diamond Studs', price: 100000, desc: 'A one carat diamond in each ear.' },
    { id: 'j_hoops_gold', name: 'Gold Hoops', price: 30000, desc: 'Small gold hoops, one in each ear.' },
    { id: 'j_onyx_studs', name: 'Black Onyx Studs', price: 15000, desc: 'Black onyx studs. The quiet option.' },
    { id: 'j_huggies_iced', name: 'Iced Huggies', price: 187500, desc: 'Small hoops that hug the lobe, set with diamonds.' },
    { id: 'j_canary_studs', name: 'Canary Diamond Studs', price: 1200000, desc: 'Five carats of yellow canary diamond in each ear.', vault: 1 },
    { id: 'j_blue_studs', name: 'Blue Diamond Studs', price: 7500000, desc: 'A pair of rare blue diamonds. There are maybe a handful like them.', vault: 1 },
    { id: 'j_signet', name: 'Gold Signet Ring', price: 37500, desc: 'A classic gold signet for the shooting hand.' },
    { id: 'j_pinky_iced', name: 'Diamond Pinky Ring', price: 225000, desc: 'A white gold pinky ring with a diamond on top.' },
    { id: 'j_band_black', name: 'Black Titanium Band', price: 11250, desc: 'A plain black titanium band.' },
    { id: 'j_ring_iced', name: 'Iced Out Ring', price: 550000, desc: 'Big, gold and covered in diamonds. Championship energy.' },
    { id: 'j_emerald_ring', name: 'Emerald Cut Ring', price: 1300000, desc: 'A ten carat emerald cut stone on a platinum band.', vault: 1 },
    { id: 'j_pink_ring', name: 'Pink Diamond Ring', price: 9500000, desc: 'A vivid pink diamond. The rarest colour there is.', vault: 1 }
  ];
  var INSURE = 0.35;   // v39.4 (Shine): insurance, 35% of the price every payday (money.js charges it)
  function money(v) { v = Math.round(v); return v >= 1e6 ? '$' + (Math.round(v / 1e4) / 100) + 'M' : v >= 1e3 ? '$' + (Math.round(v / 10) / 100) + 'K' : '$' + v; }
  function S() { return HR.Sprites; }
  function piece(id) { var J = S() && S().JEWELS; return J ? J.filter(function (q) { return q.id === id; })[0] || null : null; }

  // ------------------------------------------------------------------ the case picture: the regular casual guy, close up
  var MODEL = { heightIn: 72, weightLb: 200, skin: 2, hair: 'buzz', hairColor: '#1a1a1a', shoes: '#f4f1ff', beard: false, casual: true };
  var KIT = { primary: '#3a6df0', secondary: '#ffffff', number: '' };
  var VIEW = { chain: [20, 16, 3], necklace: [20, 16, 3], ears: [20, 16, 3], ring: [16, 12, 4] };   // crop w, h, zoom
  var PICS = {};
  function img(id) {
    if (PICS[id]) return PICS[id];
    var q = piece(id); if (!q || typeof document === 'undefined') return '';
    var look = Object.assign({}, MODEL, { jewel: {} }); look.jewel[q.slot] = id;
    var a = S().player(look, KIT, 'idle', 0), b0 = S().player(MODEL, KIT, 'idle', 0);
    var w = a.width, h = a.height, da = a.getContext('2d').getImageData(0, 0, w, h).data, db = b0.getContext('2d').getImageData(0, 0, w, h).data;
    var x0 = w, y0 = h, x1 = -1, y1 = -1;   // where the piece is: the pixels it changed
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var i = (y * w + x) * 4; if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2] || da[i + 3] !== db[i + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    if (x1 < 0) { x0 = x1 = w / 2; y0 = y1 = h / 3; }
    var V = VIEW[q.slot], cw = V[0], ch = V[1], z = V[2];
    var cx = Math.round((x0 + x1) / 2 - cw / 2), cy = Math.round((y0 + y1) / 2 - ch / 2);
    if (q.slot === 'ears') cy = Math.round(y0 - ch / 2 + 1);   // the whole head, both ears
    if (q.slot === 'chain' || q.slot === 'necklace') cy = Math.max(cy + 3, y0 - 5);   // less face, more chest
    var c = document.createElement('canvas'); c.width = 64; c.height = 48;
    var g = c.getContext('2d'), G = g.createRadialGradient(32, 20, 2, 32, 24, 44);
    G.addColorStop(0, '#5a1a4e'); G.addColorStop(0.7, '#2a0a24'); G.addColorStop(1, '#12040e'); g.fillStyle = G; g.fillRect(0, 0, 64, 48);
    g.imageSmoothingEnabled = false;
    g.drawImage(a, cx, cy, cw, ch, (64 - cw * z) / 2, (48 - ch * z) / 2, cw * z, ch * z);
    return (PICS[id] = c.toDataURL());
  }

  function items(st) {
    return LIST.filter(function (it) { return piece(it.id); }).map(function (it) {
      var q = piece(it.id);
      return { id: it.id, name: it.name, price: it.price, cat: CATS[q.slot], cats: it.vault ? [CATS[q.slot], 'vault'] : [CATS[q.slot]], desc: it.desc + ' Insurance: ' + money(it.price * INSURE) + ' a year.', img: img(it.id), data: { jewel: q.slot } };
    });
  }
  function look(st) { var p = st && st.player; if (!p) return null; p.look = p.look || {}; return p.look; }
  function wear(st, id) {
    var q = piece(id), L = look(st); if (!q || !L) return false;
    L.jewel = Object.assign({}, L.jewel || {}); L.jewel[q.slot] = id; return true;
  }
  function takeOff(st, id) {
    var q = piece(id), L = look(st); if (!q || !L || !L.jewel || L.jewel[q.slot] !== id) return false;
    L.jewel = Object.assign({}, L.jewel); delete L.jewel[q.slot]; if (!Object.keys(L.jewel).length) delete L.jewel; return true;
  }
  function worn(st, id) { var q = piece(id), L = st && st.player && st.player.look; return !!(q && L && L.jewel && L.jewel[q.slot] === id); }

  HR.Jewels = { LIST: LIST, items: items, img: img, wear: wear, takeOff: takeOff, worn: worn };
  if (typeof module !== 'undefined') module.exports = HR.Jewels;
})();
