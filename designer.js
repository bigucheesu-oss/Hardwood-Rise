// designer.js v40 (Shine): what Maison Élan (the city's designer boutique) sells, made for the casual redesign: tees,
// hoodies, jackets, pants and sunglasses. v42: textured, baggy pieces (fur coats, puffers, shearling, knits, camo, baggy denim). Buy a piece and you put it on; MY WARDROBE lets you swap or take pieces off.
// One piece per slot (top, bottom, shades). You wear your street clothes off the court (the office in the offseason,
// the mirror in the store); on the court it's still the team's kit.
//   HR.Designer.items(st)        what is on the rails ({ id, name, price, cat, desc, img, data: { wear: slot } })
//   HR.Designer.wear(st, id)     put a piece on (replaces whatever is in its slot)
//   HR.Designer.takeOff(st, id)  take it off
//   HR.Designer.worn(st, id)     is it on?
//   HR.Designer.street(look)     the player's look in his street clothes (a white tee and jeans under what he hasn't replaced)
//   HR.Designer.mirror(st)       a picture of him in his street clothes and jewelry, a data URL
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  // slot: top | bottom | shades | hat (v44). fit: what sprites.js draws (see normLook's casual)
  var LIST = [
    // tees
    { id: 'd_logo_tee', slot: 'top', cat: 'tee', name: 'Maison Logo Tee', price: 650, fit: { tee: '#f2f0ea', print: '#1a1a22' }, desc: 'Heavy white cotton with the black Élan logo on the chest.' },
    { id: 'd_box_tee', slot: 'top', cat: 'tee', name: 'Black Box Logo Tee', price: 780, fit: { tee: '#1d1d24', print: '#d8352a' }, desc: 'Black tee, red box logo. Sells out every drop.' },
    { id: 'd_sand_tee', slot: 'top', cat: 'tee', name: 'Sand Heavyweight Tee', price: 420, fit: { tee: '#d9c7a4' }, desc: 'A boxy, heavyweight tee in sand. No logo.' },
    // hoodies
    { id: 'd_grey_hood', slot: 'top', cat: 'hoodie', name: 'Grey Heavyweight Hoodie', price: 1200, fit: { top: 'hoodie', tee: '#8a8f9c', c2: '#a9aebb' }, desc: 'Brushed fleece, oversized hood. The off-day uniform.' },
    { id: 'd_mono_hood', slot: 'top', cat: 'hoodie', name: 'Black Monogram Hoodie', price: 1850, fit: { top: 'hoodie', tee: '#1d1d24', c2: '#c9a040' }, desc: 'Black, with a gold monogram trim round the hood.' },
    { id: 'd_pink_hood', slot: 'top', cat: 'hoodie', name: 'Pink Cashmere Hoodie', price: 3900, fit: { top: 'hoodie', tee: '#f2a7c3', c2: '#f9d3e2' }, desc: 'Pure cashmere in soft pink. Confidence required.' },
    // jackets
    { id: 'd_varsity', slot: 'top', cat: 'jacket', name: 'Varsity Jacket', price: 4500, fit: { top: 'jacket', tee: '#1f2d5a', sleeve: '#efe6d2', c2: '#f2f0ea', print: '#c9a040' }, desc: 'Navy wool body, cream leather sleeves, a gold chenille patch.' },
    { id: 'd_leather', slot: 'top', cat: 'jacket', name: 'Black Leather Jacket', price: 6800, fit: { top: 'jacket', tee: '#1a1a20', sleeve: '#1a1a20', c2: '#f2f0ea' }, desc: 'Buttery lambskin, cut close. Goes over everything.' },
    { id: 'd_croc', slot: 'top', cat: 'jacket', name: 'Crocodile Leather Jacket', price: 95000, fit: { top: 'jacket', tee: '#2f4a32', sleeve: '#2f4a32', c2: '#1d1d24' }, desc: 'Hand-cut crocodile skin in deep green. Made to order.', vault: 1 },
    { id: 'd_ice_denim', slot: 'top', cat: 'jacket', name: 'Diamond Stud Denim Jacket', price: 350000, fit: { top: 'jacket', tee: '#5c7fb8', sleeve: '#5c7fb8', c2: '#f2f0ea', studs: 1 }, desc: 'Vintage denim set with hundreds of real diamonds. One of one.', vault: 1 },
    // v42 (Shine: "clothes that aren't just a coloured body"): textured cloth and a baggy cut. tex: the cloth (sprites.js
    // clothC), t2/t3 its light and dark tones, bag 1-2 how oversized, long a coat's length, fhood a fur hood worn up
    { id: 'd_box_heavy', slot: 'top', cat: 'tee', name: 'Oversized Heavyweight Tee', price: 520, fit: { tee: '#2a2a33', tex: 'fleece', bag: 2 }, desc: 'Thick brushed cotton, dropped shoulders, sleeves past the elbow.' },
    { id: 'd_camo_hood', slot: 'top', cat: 'hoodie', name: 'Camo Oversized Hoodie', price: 1400, fit: { top: 'hoodie', tee: '#6b7046', t2: '#a39a6a', t3: '#3a3a26', c2: '#a39a6a', tex: 'camo', bag: 2 }, desc: 'Woodland camo fleece, cut huge. Hood up, head down.' },
    { id: 'd_cable_knit', slot: 'top', cat: 'knit', name: 'Cream Cable-Knit Sweater', price: 2200, fit: { tee: '#e6dcc6', tex: 'knit', bag: 1, ls: 1 }, desc: 'Chunky hand-knit cables in undyed wool. Cosy, roomy, old money.' },
    { id: 'd_green_knit', slot: 'top', cat: 'knit', name: 'Forest Cable-Knit Sweater', price: 2200, fit: { tee: '#3d5a40', tex: 'knit', bag: 1, ls: 1 }, desc: 'The same chunky cables in deep forest green.' },
    { id: 'd_flannel', slot: 'top', cat: 'jacket', name: 'Oversized Plaid Flannel', price: 380, fit: { top: 'jacket', tee: '#b5302a', t2: '#6e1a18', t3: '#1d1d24', tex: 'plaid', bag: 2, c2: '#f2f0ea' }, desc: 'Red and black buffalo check, worn open over a white tee, two sizes up.' },
    { id: 'd_puffer_black', slot: 'top', cat: 'coat', name: 'Black Gloss Puffer', price: 2400, fit: { top: 'coat', tee: '#1d1d24', tex: 'puffer', bag: 2, long: 2, neck: 'zip' }, desc: 'Glossy black down, puffed up to twice your size, zipped to the chin.' },
    { id: 'd_puffer_orange', slot: 'top', cat: 'coat', name: 'Sunset Orange Puffer', price: 2100, fit: { top: 'coat', tee: '#e8742c', tex: 'puffer', bag: 2, long: 1, neck: 'zip' }, desc: 'Fat baffles in loud orange. You will be seen from the upper deck.' },
    { id: 'd_shearling', slot: 'top', cat: 'coat', name: 'Shearling Aviator Jacket', price: 8900, fit: { top: 'coat', tee: '#7a4a2a', tex: 'suede', trim: '#efe4cc', bag: 1, long: 1 }, desc: 'Brushed brown suede lined with thick cream shearling at the collar, front and cuffs.' },
    { id: 'd_fox_parka', slot: 'top', cat: 'fur', name: 'Fox Fur Hooded Parka', price: 85000, fit: { top: 'coat', tee: '#a8804e', t2: '#efe3c8', t3: '#4a3220', tex: 'fur', bag: 2, long: 6, fhood: 1 }, desc: 'Full-length streaked fox fur, the hood up round your face. Walk into the arena like it is 1991.', vault: 1 },
    { id: 'd_chinchilla', slot: 'top', cat: 'fur', name: 'Silver Chinchilla Coat', price: 140000, fit: { top: 'coat', tee: '#8e9099', t2: '#ecedf2', t3: '#45474f', tex: 'fur', bag: 2, long: 8 }, desc: 'Floor-sweeping chinchilla in silver grey, open over a white tee.', vault: 1 },
    { id: 'd_mink', slot: 'top', cat: 'fur', name: 'Black Mink Hooded Coat', price: 220000, fit: { top: 'coat', tee: '#2e2527', t2: '#7a6866', t3: '#0e0a0c', tex: 'fur', bag: 2, long: 7, fhood: 1 }, desc: 'Midnight mink, hood up. The only thing darker is the tint on the Maybach.', vault: 1 },
    { id: 'd_white_fox', slot: 'top', cat: 'fur', name: 'White Fox Bomber', price: 60000, fit: { top: 'coat', tee: '#e6e1d6', t2: '#ffffff', t3: '#9c9484', tex: 'fur', bag: 1, neck: 'zip' }, desc: 'A cropped bomber in snow-white fox, zipped to the chin.', vault: 1 },
    // v44 (Shine's references: an oversized pink cable knit with a white beanie; cream fox cocoon coats over an all-white fit)
    { id: 'd_pink_knit', slot: 'top', cat: 'knit', name: 'Oversized Pink Cable Knit', price: 1950, fit: { tee: '#ee78a8', tex: 'knit', bag: 3, long: 5, ls: 1, cover: 4, ragged: 1, neck: 'boat' }, desc: 'Bubblegum cable knit, three sizes too big: a wide boat neck, a hem down to the thighs and sleeves that swallow your hands.' },
    { id: 'd_beanie_white', slot: 'hat', cat: 'hat', name: 'White Rib Beanie', price: 290, fit: { hat: 'beanie', hatC: '#f2f0ea' }, desc: 'A chunky white rib knit, worn high on the head.' },
    { id: 'd_beanie_black', slot: 'hat', cat: 'hat', name: 'Black Rib Beanie', price: 290, fit: { hat: 'beanie', hatC: '#22222a' }, desc: 'The same rib beanie in black. Goes with everything.' },
    { id: 'd_beanie_cream', slot: 'hat', cat: 'hat', name: 'Cream Cashmere Beanie', price: 650, fit: { hat: 'beanie', hatC: '#e9dcc0' }, desc: 'Soft cream cashmere. Made for a fur coat.' },
    { id: 'd_beanie_pink', slot: 'hat', cat: 'hat', name: 'Pink Rib Beanie', price: 290, fit: { hat: 'beanie', hatC: '#ee78a8' }, desc: 'Bubblegum pink rib knit.' },
    { id: 'd_white_trousers', slot: 'bottom', cat: 'pants', name: 'White Wide-Leg Trousers', price: 650, fit: { pants: '#ece8e0', ptex: 'fleece', pbag: 2 }, desc: 'Cream-white twill, wide and long. The base of an all-white fit.' },
    { id: 'd_cocoon_cream', slot: 'top', cat: 'fur', name: 'Cream Fox Cocoon Coat', price: 95000, fit: { top: 'coat', tee: '#efe4d0', t2: '#ffffff', t3: '#b39a72', tex: 'fur', bag: 3, long: 1, shawl: 1, balloon: 1, lining: '#f2d65a' }, desc: 'Huge cream fox with balloon sleeves and a giant shawl collar, worn open on a canary-yellow shearling lining.', vault: 1 },
    { id: 'd_tiered_fox', slot: 'top', cat: 'fur', name: 'Tiered Fox Fur Coat', price: 120000, fit: { top: 'coat', tee: '#f1e6d2', t2: '#d9b88a', t3: '#8a6a44', tex: 'tiered', bag: 2, long: 9, shawl: 1 }, desc: 'Full-length fox in tiers of cream and golden tan, a shawl collar down the front.', vault: 1 },
    { id: 'd_pink_fox', slot: 'top', cat: 'fur', name: 'Pink Fox Cocoon Coat', price: 88000, fit: { top: 'coat', tee: '#f3a6c4', t2: '#ffe2ee', t3: '#b8607e', tex: 'fur', bag: 3, long: 1, shawl: 1, balloon: 1 }, desc: 'Fox dyed candy pink, cut into a giant cocoon with balloon sleeves.', vault: 1 },
    { id: 'd_black_fox', slot: 'top', cat: 'fur', name: 'Black Fox Cocoon Coat', price: 90000, fit: { top: 'coat', tee: '#25222a', t2: '#6c6874', t3: '#0b0a0e', tex: 'fur', bag: 3, long: 1, shawl: 1, balloon: 1, lining: '#b5302a' }, desc: 'Inky black fox, balloon sleeves, open on a blood-red shearling lining.', vault: 1 },
    { id: 'd_blue_fox', slot: 'top', cat: 'fur', name: 'Silver Blue Fox Shawl Coat', price: 72000, fit: { top: 'coat', tee: '#a9b6c8', t2: '#eef3fa', t3: '#56657c', tex: 'fur', bag: 2, long: 7, shawl: 1 }, desc: 'Icy silver-blue fox to the knee, a shawl collar you can hide in.', vault: 1 },
    { id: 'd_coyote', slot: 'top', cat: 'fur', name: 'Coyote Fur Hooded Coat', price: 45000, fit: { top: 'coat', tee: '#9a7a58', t2: '#e2d2b8', t3: '#3c2c1e', tex: 'fur', bag: 2, long: 5, fhood: 1 }, desc: 'Grizzled coyote in tan and grey, the hood up. Mountain-man money.', vault: 1 },
    { id: 'd_yellow_shag', slot: 'top', cat: 'fur', name: 'Canary Shearling Coat', price: 18000, fit: { top: 'coat', tee: '#f2d65a', tex: 'shearling', bag: 3, long: 2, shawl: 1 }, desc: 'Shaggy canary-yellow shearling, the same wool as the cocoon coat lining, as a whole coat.' },
    // v43 couture (Shine: "make expensive ones, 1 million+"): one of one, made to order in the atelier. gems: diamonds set in it
    { id: 'd_gold_puffer', slot: 'top', cat: 'couture', name: '24K Gold Leaf Puffer', price: 1200000, fit: { top: 'coat', tee: '#d4a537', tex: 'goldpuff', bag: 2, long: 2, neck: 'zip' }, desc: 'Every baffle hand-laid in real 24-karat gold leaf. It catches the light from the nosebleeds.', vault: 1 },
    { id: 'd_gold_croc', slot: 'top', cat: 'couture', name: 'Gold Crocodile Trench', price: 1650000, fit: { top: 'coat', tee: '#c99a2e', tex: 'croc', bag: 1, long: 9, gems: 1 }, desc: 'Floor-length crocodile dyed gold, a diamond set in every tenth scale.', vault: 1 },
    { id: 'd_lynx_parka', slot: 'top', cat: 'couture', name: 'Lynx Fur Hooded Parka', price: 1800000, fit: { top: 'coat', tee: '#d6bf98', t2: '#f7eedc', t3: '#3e2a1a', tex: 'lynx', bag: 2, long: 7, fhood: 1 }, desc: 'Spotted Canadian lynx, belly fur only, hood up. Forty pelts. One coat.', vault: 1 },
    { id: 'd_ermine', slot: 'top', cat: 'couture', name: 'Royal Ermine Coat', price: 2500000, fit: { top: 'coat', tee: '#f2efe8', t2: '#ffffff', t3: '#141216', tex: 'ermine', bag: 2, long: 9, fhood: 1 }, desc: 'Snow-white ermine with the black tail tips, the way kings wore it. Coronation not included.', vault: 1 },
    { id: 'd_diamond_sable', slot: 'top', cat: 'couture', name: 'Diamond-Set Sable Coat', price: 4500000, fit: { top: 'coat', tee: '#2c201b', t2: '#76594a', t3: '#0c0806', tex: 'fur', bag: 2, long: 9, gems: 2 }, desc: 'Russian sable to the ankle, with over a thousand diamonds sewn into the fur.', vault: 1 },
    { id: 'd_pave_hoodie', slot: 'top', cat: 'couture', name: 'Diamond Pavé Hoodie', price: 7500000, fit: { top: 'hoodie', tee: '#c9d2e0', c2: '#e2eaf6', tex: 'pave', bag: 2 }, desc: 'A hoodie set solid in white gold and 40,000 diamonds. It weighs as much as a dumbbell.', vault: 1 },
    { id: 'd_ice_baggy', slot: 'bottom', cat: 'couture', name: 'Diamond Baggy Denim', price: 1250000, fit: { pants: '#3d5f95', ptex: 'denim', p2: '#a9c3e4', pbag: 2, pgems: 2 }, desc: 'Baggy stacked jeans studded with diamonds from the waist to the hem.', vault: 1 },
    { id: 'd_gold_pants', slot: 'bottom', cat: 'couture', name: 'Liquid Gold Baggy Pants', price: 1400000, fit: { pants: '#d4a537', ptex: 'lame', pbag: 2 }, desc: 'Woven gold thread, cut wide. They pour over your sneakers like molten metal.', vault: 1 },
    // pants
    { id: 'd_baggy_denim', slot: 'bottom', cat: 'pants', name: 'Baggy Stacked Jeans', price: 680, fit: { pants: '#4a6fa8', ptex: 'denim', p2: '#a9c3e4', pbag: 2 }, desc: 'Mid-wash denim cut wide and long, so it stacks on your sneakers.' },
    { id: 'd_baggy_black', slot: 'bottom', cat: 'pants', name: 'Washed Black Baggy Denim', price: 720, fit: { pants: '#2c2d36', ptex: 'denim', p2: '#6a6c78', pbag: 2 }, desc: 'Faded black denim, loose all the way down.' },
    { id: 'd_camo_cargo', slot: 'bottom', cat: 'pants', name: 'Camo Cargo Pants', price: 1300, fit: { pants: '#6b7046', p2: '#a39a6a', p3: '#3a3a26', ptex: 'camo', pbag: 2, cargo: 1 }, desc: 'Woodland camo ripstop, big pockets on the thighs, baggy to the floor.' },
    { id: 'd_cord', slot: 'bottom', cat: 'pants', name: 'Brown Corduroy Wide-Legs', price: 890, fit: { pants: '#7a4f2e', ptex: 'cord', pbag: 1 }, desc: 'Chunky-wale corduroy with a wide, straight leg.' },
    { id: 'd_leather_baggy', slot: 'bottom', cat: 'pants', name: 'Black Leather Baggy Pants', price: 5800, fit: { pants: '#1f1f25', ptex: 'leather', pbag: 1 }, desc: 'Soft black leather with a relaxed, slouchy leg.' },
    { id: 'd_black_jeans', slot: 'bottom', cat: 'pants', name: 'Black Slim Jeans', price: 590, fit: { pants: '#22232b' }, desc: 'Raw black denim, slim through the leg.' },
    { id: 'd_light_jeans', slot: 'bottom', cat: 'pants', name: 'Washed Blue Jeans', price: 480, fit: { pants: '#7f9fcc' }, desc: 'A light vintage wash. Easy with any tee.' },
    { id: 'd_track', slot: 'bottom', cat: 'pants', name: 'Black Track Pants', price: 950, fit: { pants: '#1d1d24', track: 1 }, desc: 'Black track pants with the white side stripe.' },
    { id: 'd_cargo', slot: 'bottom', cat: 'pants', name: 'Olive Cargo Pants', price: 1100, fit: { pants: '#5a6140' }, desc: 'Relaxed cargos in olive twill.' },
    { id: 'd_leather_pants', slot: 'bottom', cat: 'pants', name: 'Brown Leather Pants', price: 5200, fit: { pants: '#5a3522' }, desc: 'Soft brown leather, cut straight.' },
    // sunglasses
    { id: 'd_black_shades', slot: 'shades', cat: 'shades', name: 'Black Shades', price: 450, fit: { shades: 1, frame: '#141418', lens: '#1c1c28' }, desc: 'Classic black acetate frames.' },
    { id: 'd_aviators', slot: 'shades', cat: 'shades', name: 'Gold Aviators', price: 1200, fit: { shades: 1, frame: '#e8c060', lens: '#6a3d1e' }, desc: 'Thin gold frames, brown gradient lenses.' },
    { id: 'd_white_shades', slot: 'shades', cat: 'shades', name: 'White Frame Shades', price: 650, fit: { shades: 1, frame: '#f2f0ea', lens: '#1c1c28' }, desc: 'Chunky white frames, black lenses.' },
    { id: 'd_ice_shades', slot: 'shades', cat: 'shades', name: 'Diamond Frame Shades', price: 48000, fit: { shades: 1, frame: '#d0d6e0', lens: '#1c1c28', ice: 1 }, desc: 'A white gold frame set with diamonds.', vault: 1 }
  ];
  var BY = {}; LIST.forEach(function (it) { BY[it.id] = it; });
  var SLOTS = ['top', 'bottom', 'shades', 'hat'];   // v44 hats
  var BASE = { tee: '#f2f0ea', pants: '#3d5f95' };   // the white tee and blue jeans of Shine's casual redesign

  function S() { return HR.Sprites; }
  // the look in street clothes: the base outfit, then whatever is worn in each slot
  function street(look) {
    look = look || {};
    var W = look.wear || {}, c = Object.assign({}, BASE), out = Object.assign({}, look);
    SLOTS.forEach(function (sl) { var it = BY[W[sl]]; if (it && it.slot === sl) Object.assign(c, it.fit); });
    out.casual = c; delete out.headband;
    return out;
  }

  // ------------------------------------------------------------------ pictures
  var MODEL = { heightIn: 72, weightLb: 200, skin: 2, hair: 'buzz', hairColor: '#1a1a1a', shoes: '#f4f1ff', beard: false };
  var KIT = { primary: '#3a6df0', secondary: '#ffffff', number: '' };
  var VIEW = { top: [4, 14, 32, 24, 2], bottom: [4, 34, 32, 24, 2], shades: [9, 2, 21, 16, 3], hood: [4, 3, 32, 24, 2], hat: [10, 0, 20, 13, 3] };   // x, y, w, h, zoom on the 40x58 sprite (v42 hood: a fur hood is up round the face)
  var PICS = {};
  function bg(g, w, h) {
    var G = g.createLinearGradient(0, 0, 0, h); G.addColorStop(0, '#efe9e1'); G.addColorStop(1, '#cfc6ba'); g.fillStyle = G; g.fillRect(0, 0, w, h);
  }
  function img(id) {
    if (PICS[id]) return PICS[id];
    var it = BY[id]; if (!it || !S() || typeof document === 'undefined') return '';
    var w = {}; w[it.slot] = id;
    var a = S().player(street(Object.assign({}, MODEL, { wear: w })), KIT, 'idle', 0), V = VIEW[it.fit.fhood ? 'hood' : it.slot];
    var c = document.createElement('canvas'); c.width = 64; c.height = 48;
    var g = c.getContext('2d'); bg(g, 64, 48); g.imageSmoothingEnabled = false;
    g.drawImage(a, V[0], V[1], V[2], V[3], (64 - V[2] * V[4]) / 2, (48 - V[3] * V[4]) / 2, V[2] * V[4], V[3] * V[4]);
    return (PICS[id] = c.toDataURL());
  }
  // the store mirror: him, head to toe, in his street clothes and jewelry
  function mirror(st) {
    var p = st && st.player; if (!p || !S() || typeof document === 'undefined') return '';
    var a = S().player(street(p.look), KIT, 'idle', 0), z = 3;
    var c = document.createElement('canvas'); c.width = a.width * z + 24; c.height = a.height * z + 12;
    var g = c.getContext('2d'); bg(g, c.width, c.height); g.imageSmoothingEnabled = false;
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(c.width / 2, c.height - 9, a.width * z * 0.36, 4, 0, 0, 7); g.fill();
    g.drawImage(a, 12, 4, a.width * z, a.height * z);
    return c.toDataURL();
  }

  function items(st) {
    return LIST.map(function (it) {
      return { id: it.id, name: it.name, price: it.price, cat: it.cat, cats: it.vault ? [it.cat, 'atelier'] : [it.cat], desc: it.desc, img: img(it.id), data: { wear: it.slot } };
    });
  }
  function look(st) { var p = st && st.player; if (!p) return null; p.look = p.look || {}; return p.look; }
  function wear(st, id) {
    var it = BY[id], L = look(st); if (!it || !L) return false;
    L.wear = Object.assign({}, L.wear || {}); L.wear[it.slot] = id; return true;
  }
  function takeOff(st, id) {
    var it = BY[id], L = look(st); if (!it || !L || !L.wear || L.wear[it.slot] !== id) return false;
    L.wear = Object.assign({}, L.wear); delete L.wear[it.slot]; if (!Object.keys(L.wear).length) delete L.wear; return true;
  }
  function worn(st, id) { var it = BY[id], L = st && st.player && st.player.look; return !!(it && L && L.wear && L.wear[it.slot] === id); }

  HR.Designer = { LIST: LIST, items: items, img: img, mirror: mirror, street: street, wear: wear, takeOff: takeOff, worn: worn };
})();
