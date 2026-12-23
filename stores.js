// Hardwood Rise — v36 the city's stores (Shine): a sneaker store, a jewelry store, a designer boutique and a house market.
// Each is a first-person 3D room like the bank and the agency (city.js draws it, this file says what is in it), with its own
// clerk, first-visit lines (short players and The Chosen One get theirs), and a shop menu.
//
// What's for sale is HR.Stores.CATALOG[store]: a list of { id, name, price (dollars), cat, desc, color, img }. It starts
// EMPTY: Shine will say what each store sells. A store with nothing in it shows its "new stock on the way" shelf.
//   cat   shoes: 'sneaker' | 'boot' | 'slide'        jewelry: 'chain' | 'necklace' | 'ring' | 'watch' | 'earrings' | 'grill'
//         designer: 'jacket' | 'hoodie' | 'tee' | 'pants' | 'shades' | 'bag'   homes: 'condo' | 'house' | 'villa' | 'mansion' | 'penthouse'
//   color the main colour of the item's picture; img: a picture URL instead of the drawn one
// Buying is cash only (HR.Money.purchase); what you own is st.player.fin.owned.
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var CATALOG = { shoes: [], jewelry: [], designer: [], homes: [] };

  function K() { return HR.City && HR.City.KIT; }

  // ------------------------------------------------------------------ the four stores
  var STORES = {
    shoes: { label: 'SNEAKER STORE', name: 'Kick Vault', npc: 'KICK VAULT', rep: 'sneak', pitch: 240, theme: 'sh', mine: 'MY KICKS',
      intro: 'Every pair on the wall is fresh. Find your size, find your colour, walk out a different player.',
      empty: 'The wall is being restocked. New drops are on the way.', unit: 'pair' },
    jewelry: { label: 'FINE JEWELRY', name: 'Aurelia', npc: 'AURELIA', rep: 'jewel', pitch: 260, theme: 'jw', mine: 'MY JEWELRY',
      intro: 'Hand-set stones, solid gold, one-of-a-kind pieces. Something to catch the light every time you lift the trophy.',
      empty: 'The cases are being prepared. New pieces arrive soon.', unit: 'piece' },
    designer: { label: 'DESIGNER BOUTIQUE', top: 'BOUTIQUE', name: 'Maison Élan', npc: 'MAISON ÉLAN', rep: 'stylist', pitch: 210, theme: 'ds', mine: 'MY WARDROBE',
      intro: 'The tunnel walk is a runway. Dress like the cameras are already on you, because they are.',
      empty: 'This season\'s collection is still on its way from the atelier.', unit: 'piece' },
    homes: { label: 'HOUSE MARKET', name: 'Skyline Estates', npc: 'SKYLINE ESTATES', rep: 'realtor', pitch: 230, theme: 'hm', mine: 'MY HOMES',
      intro: 'From a craftsman on a tree-lined street to a palace on its own headland. Every home has property tax and upkeep: $26K a year for every $1M it costs.',
      empty: 'New listings are coming to market soon.', unit: 'home' }
  };

  // ------------------------------------------------------------------ the lines ({WORD} glows in the store's colour)
  function storeLines(kind) {
    return function (st, W, first) {
      var M = HR.Money, n = M ? M.owned(st, kind).length : 0;
      if (kind === 'shoes') {
        if (!first) return [n ? { t: 'My guy! How are the new kicks treating you? The wall\'s been restocked.', mood: 'smile', g: 'gesture' } : { t: 'Back again! Ready to grab some {KICKS} this time?', mood: 'smile', g: 'point' }];
        var hi = [{ t: 'Yo! Welcome to Kick Vault!', mood: 'smile', g: 'spread' }, { t: 'Every pair on that wall is fresh. Looking for some {KICKS}?', mood: 'open', g: 'point' }];
        if (W.short && W.chosen) return [{ t: 'Kids\' sizes are in the back, little m—', mood: 'smile', g: 'point', cut: 1 }, { t: 'WAIT. No way. You\'re the Chosen One?!', mood: 'shock', g: 'spread', hop: 1, voice: 1.25, pause: 0.5 }, { t: 'Forget the kids\' section. The whole wall is yours. Pick some {KICKS}.', mood: 'laugh', g: 'point' }];
        if (W.short) return [{ t: 'Kids\' sizes are in the back, little m—', mood: 'smile', g: 'point', cut: 1 }, { t: 'Hold up, you\'re in the league? My bad, my bad!', mood: 'shock', g: 'clasp', hop: 1, voice: 1.15, pause: 0.4 }].concat(hi);
        if (W.chosen) return [{ t: 'Yo, welcome to Kick Va—', mood: 'smile', g: 'spread', cut: 1 }, { t: 'NO WAY. The Chosen One? In MY store?!', mood: 'shock', g: 'spread', hop: 1, voice: 1.2, pause: 0.5 }, { t: 'Anything on the wall. Name it. Let\'s get you some {KICKS}.', mood: 'laugh', g: 'point' }];
        return hi;
      }
      if (kind === 'jewelry') {
        if (!first) return [{ t: n ? 'Welcome back. That piece suits you. Something new has arrived in the cases.' : 'Welcome back. Shall I open the cases for you?', mood: 'smile', g: 'gesture' }];
        var hj = [{ t: 'Good afternoon, and welcome to Aurelia.', mood: 'smile', g: 'clasp', pause: 0.2 }, { t: 'Every piece here is one of a kind. May I show you something that {SPARKLES}?', mood: 'open', g: 'gesture' }];
        if (W.short && W.chosen) return [{ t: 'Oh! Are you lost, sweetie? Your parents must be—', mood: 'smile', g: 'gesture', cut: 1 }, { t: 'Oh my word. You\'re the Chosen One.', mood: 'shock', g: 'spread', hop: 1, voice: 1.2, pause: 0.6 }, { t: 'Forgive me. For you, the private collection. Something that {SPARKLES}?', mood: 'open', g: 'gesture' }];
        if (W.short) return [{ t: 'Oh! Are you lost, sweetie?', mood: 'smile', g: 'gesture', pause: 0.5 }, { t: 'Oh, you play in the league. My apologies.', mood: 'shock', g: 'clasp', hop: 1, pause: 0.3 }].concat(hj);
        if (W.chosen) return [{ t: 'Good afternoon, and welcome to Aure—', mood: 'smile', g: 'clasp', cut: 1 }, { t: 'Oh my. You\'re the Chosen One.', mood: 'shock', g: 'spread', hop: 1, voice: 1.15, pause: 0.5 }, { t: 'Please, take your time. For you, only pieces that truly {SPARKLE}.', mood: 'open', g: 'gesture' }];
        return hj;
      }
      if (kind === 'designer') {
        if (!first) return [{ t: n ? 'There they are! Looking expensive. The new season just came in.' : 'You\'re back! Let\'s see what\'s new this season.', mood: 'smirk', g: 'gesture' }];
        var hd = [{ t: 'Bienvenue to Maison Élan.', mood: 'smirk', g: 'clasp', pause: 0.3 }, { t: 'Darling. That outfit. We have work to do. Let\'s find you something {ICONIC}.', mood: 'open', g: 'point' }];
        if (W.short && W.chosen) return [{ t: 'Our petite collection is just over th—', mood: 'smirk', g: 'point', cut: 1 }, { t: 'Wait. Is that... the Chosen One?!', mood: 'shock', g: 'spread', hop: 1, voice: 1.2, pause: 0.5 }, { t: 'In last season\'s sneakers? No no no. Come. We make you {ICONIC}.', mood: 'laugh', g: 'gesture' }];
        if (W.short) return [{ t: 'Our petite collection is just over there, darling.', mood: 'smirk', g: 'point', pause: 0.5 }, { t: 'Oh, you play basketball? Fascinating.', mood: 'open', g: 'clasp', hop: 1, pause: 0.3 }].concat(hd);
        if (W.chosen) return [{ t: 'Bienvenue to Maison É—', mood: 'smirk', g: 'clasp', cut: 1 }, { t: 'Is that... the Chosen One? In last season\'s sneakers?', mood: 'shock', g: 'spread', hop: 1, voice: 1.15, pause: 0.5 }, { t: 'No no no. Come. We fix this. Now. Something {ICONIC}.', mood: 'open', g: 'point' }];
        return hd;
      }
      // homes
      if (!first) return [{ t: n ? 'Welcome back! How\'s the new place? New listings just hit the market.' : 'Welcome back! New listings just hit the market.', mood: 'smile', g: 'gesture' }];
      var hh = [{ t: 'Welcome to Skyline Estates!', mood: 'smile', g: 'spread' }, { t: 'A pro needs a place to come home to. Ready to look at some {HOMES}?', mood: 'open', g: 'gesture' }];
      if (W.short && W.chosen) return [{ t: 'Starter homes are on the left w—', mood: 'smile', g: 'point', cut: 1 }, { t: 'Hold on. THE Chosen One is house hunting? With ME?!', mood: 'shock', g: 'spread', hop: 1, voice: 1.2, pause: 0.5 }, { t: 'Please, sit, sit. I have just the {HOMES} for you.', mood: 'laugh', g: 'gesture' }];
      if (W.short) return [{ t: 'Starter homes are on the left wall, kiddo—', mood: 'smile', g: 'point', cut: 1 }, { t: 'Oh! You\'re a pro? So sorry. Right this way!', mood: 'shock', g: 'clasp', hop: 1, pause: 0.3 }].concat(hh);
      if (W.chosen) return [{ t: 'Welcome to Skyline Est—', mood: 'smile', g: 'spread', cut: 1 }, { t: 'Hold on. The Chosen One is house hunting? With ME?', mood: 'shock', g: 'spread', hop: 1, voice: 1.15, pause: 0.5 }, { t: 'I have just the {HOMES}. Please, sit, sit.', mood: 'open', g: 'gesture' }];
      return hh;
    };
  }

  // ------------------------------------------------------------------ the rooms
  // the shared shell: floor (over its mirror), walls, ceiling, the counter with the clerk behind it, the camera's walk in
  function shell(c, o) {
    var k = K(), T = k.TH(), S = { kind: o.kind, anim: [], actors: [], brains: [] };
    var sc = new T.Scene(); S.scene = sc; sc.background = k.col(o.bg); sc.fog = new T.Fog(o.fog, o.fogN || 14, o.fogF || 34);
    var room = new T.Group(); sc.add(room);
    var WX = o.WX || 8, ZB = o.ZB || -7, ZF = o.ZF || 8, H = o.H || 4.6;
    var floor = k.mesh(new T.PlaneGeometry(WX * 2, ZF - ZB), o.floor, 0, 0, (ZF + ZB) / 2, sc); floor.rotation.x = -Math.PI / 2; floor.renderOrder = 2;
    var back = k.mesh(new T.PlaneGeometry(WX * 2, H), o.wall, 0, H / 2, ZB, room);
    [-1, 1].forEach(function (s) { var w = k.mesh(new T.PlaneGeometry(ZF - ZB, H), o.side || o.wall, s * WX, H / 2, (ZF + ZB) / 2, room); w.rotation.y = -s * Math.PI / 2; });
    var front = k.mesh(new T.PlaneGeometry(WX * 2, H), o.side || o.wall, 0, H / 2, ZF, room); front.rotation.y = Math.PI;
    var ceil = k.mesh(new T.PlaneGeometry(WX * 2, ZF - ZB), o.ceil, 0, H, (ZF + ZB) / 2, room); ceil.rotation.x = Math.PI / 2;
    var people = new T.Group(); sc.add(people);
    S.cam = new T.PerspectiveCamera(50, 1, 0.05, 80); S.eye = c.eye;
    return { k: k, T: T, S: S, sc: sc, room: room, people: people, WX: WX, ZB: ZB, ZF: ZF, H: H, back: back };
  }
  // the clerk behind the counter (stands on a low step so a chibi clerk clears the counter), and the camera path to them
  function clerk(R, rep, CZ, o) {
    var k = R.k, T = R.T, S = R.S; o = o || {};
    var A = k.actor(R.people, k.repDraw(rep), { shadow: true, mirror: S.mirror });
    A.x = o.x || 0; A.y = o.y != null ? o.y : 0.3; A.z = CZ - (o.back || 0.7); A.key = 'clasp|smile|0|0'; S.actors.push(A);
    S.npc = A; S.brain = k.npcBrain(A, { g: 'clasp', mood: o.mood || 'smile', idleG: o.idle || ['gesture'] }); S.brains.push(S.brain);
    S.npcHead = function () { return new T.Vector3(A.x, A.y + (o.head || 1.62), A.z); };
    var fz = R.ZF - 1.2;
    S.path = { from: new T.Vector3(o.fromX || 0, S.eye, fz), to: new T.Vector3(o.toX || 0, S.eye, CZ + (o.dist || 3.9)),
      look0: o.look0 || null, look: new T.Vector3(A.x + (o.lookX || 0), o.lookY || 1.35, A.z), close: new T.Vector3((o.toX || 0) * 0.5 + 0.05, S.eye, CZ + (o.close || 2.4)) };
    return A;
  }
  function person(R, draw, x, z, key, o) {
    var A = R.k.actor(R.people, draw, Object.assign({ shadow: true, mirror: R.S.mirror }, o || {})); A.x = x; A.z = z; A.key = key; R.S.actors.push(A); return A;
  }
  function spin(S, obj, speed, bob) {   // a slow turn (and a float), the mirror's copy with it
    var y0 = obj.position.y, ph = Math.random() * 6;
    S.anim.push({ k: 'fn', fn: function (t) {
      obj.rotation.y = t * speed + ph; if (bob) obj.position.y = y0 + Math.sin(t * 1.3 + ph) * bob;
      var tw = obj.userData.twin; if (tw) { tw.rotation.y = obj.rotation.y; tw.position.y = obj.position.y; }
    } });
  }
  // a low-poly sneaker (about 30 cm long), facing +x
  function sneaker(k, T, parent, colr, acc, x, y, z, ry, s) {
    var g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0; g.scale.setScalar(s || 1); parent.add(g);
    var up = k.std({ color: colr, roughness: 0.55 }), sole = k.std({ color: '#f4f2ee', roughness: 0.6 }), ac = k.std({ color: acc, roughness: 0.45 });
    k.mesh(k.boxG(0.3, 0.035, 0.11), sole, 0, 0, 0, g, true);
    k.mesh(k.boxG(0.17, 0.085, 0.1), up, -0.055, 0.035, 0, g, true);
    var toe = k.mesh(k.boxG(0.14, 0.05, 0.098), up, 0.08, 0.035, 0, g, true); toe.rotation.z = -0.12;
    k.mesh(k.boxG(0.07, 0.04, 0.104), ac, -0.11, 0.09, 0, g);   // the collar
    k.mesh(k.boxG(0.16, 0.018, 0.112), ac, -0.01, 0.06, 0, g);   // the side stripe
    k.mesh(k.boxG(0.3, 0.012, 0.114), ac, 0, 0.034, 0, g);   // the midsole line
    return g;
  }

  // ---- KICK VAULT: black and concrete, an illuminated wall of sneakers, display plinths under spotlights, orange neon
  function buildShoes(c) {
    var R = shell(c, { kind: 'shoes', bg: '#0b0b0d', fog: '#121214', fogN: 12, fogF: 30, WX: 7.5, ZB: -6.5, ZF: 8, H: 4.4,
      floor: K().std({ map: K().cvTex(concreteCanvas('#3a3b3e', 7), [5, 5]), roughness: 0.55, metalness: 0.05, transparent: true, opacity: 0.84 }),
      wall: K().std({ color: '#141416', roughness: 0.85 }), ceil: K().std({ color: '#0d0d0f', roughness: 0.9 }) });
    var k = R.k, T = R.T, S = R.S, room = R.room, ZB = R.ZB, H = R.H, WX = R.WX;
    var orange = '#ff7a1a', black = k.std({ color: '#18191c', roughness: 0.5, metalness: 0.2 }), white = k.std({ color: '#f2f2f0', roughness: 0.6 });
    var rr = k.rng(k.hash('kickvault'));
    var COLS = ['#f4f2ee', '#17181c', '#ff7a1a', '#2f7bff', '#e8343c', '#2ec4b6', '#ffd23f', '#8a5cf6', '#3a8a4a', '#c9c3b6', '#ff7ac8', '#5a3a24'];
    // the sneaker wall: lit cubbies across the back wall
    var cols = 9, rows = 5, cw = 1.35, ch = 0.62, x0 = -(cols - 1) / 2 * cw, y0 = 0.75;
    k.mesh(k.boxG(cols * cw + 0.3, rows * ch + 0.3, 0.42), black, 0, y0 - 0.25, ZB + 0.21, room);
    var lit = k.bas({ color: '#d8cdbf', toneMapped: false });
    for (var r = 0; r < rows; r++) for (var cI = 0; cI < cols; cI++) {
      var cx = x0 + cI * cw, cy = y0 + r * ch;
      k.mesh(new T.PlaneGeometry(cw - 0.1, ch - 0.1), lit, cx, cy + ch / 2 - 0.15, ZB + 0.43, room).receiveShadow = false;
      k.mesh(k.boxG(cw - 0.06, 0.03, 0.34), white, cx, cy - 0.17, ZB + 0.43, room);
      var a = COLS[Math.floor(rr() * COLS.length)], b = COLS[Math.floor(rr() * COLS.length)];
      sneaker(k, T, room, a, b === a ? orange : b, cx - 0.17, cy - 0.14, ZB + 0.55, 0.25 + rr() * 0.2, 0.95);
      sneaker(k, T, room, a, b === a ? orange : b, cx + 0.17, cy - 0.14, ZB + 0.5, -0.25 - rr() * 0.2, 0.95);
    }
    // the neon sign over the wall
    var sign = k.signMesh('KICK VAULT', { emissive: true, color: '#ffb36a', font: 'italic 800 130px "Barlow Condensed", sans-serif', ls: '6px' }, 4.2, room, 0, y0 + rows * ch + 0.35, ZB + 0.46);
    k.glow(room, orange, 6, 0.22, 0, y0 + rows * ch + 0.35, ZB + 0.8);
    // orange light strips along the side walls and the floor edge
    [-1, 1].forEach(function (s) {
      var st = k.mesh(new T.BoxGeometry(0.04, 0.04, 13), k.bas({ color: orange, toneMapped: false }), s * (WX - 0.05), 0.08, 0.7, room); st.receiveShadow = false;
      var st2 = k.mesh(new T.BoxGeometry(0.04, 0.04, 13), k.bas({ color: orange, toneMapped: false }), s * (WX - 0.05), H - 0.12, 0.7, room); st2.receiveShadow = false;
      // side wall shelves: floating boards with shoes
      for (var sz = -4.5; sz <= 4.5; sz += 1.5) for (var sy = 0; sy < 3; sy++) {
        k.mesh(k.boxG(0.36, 0.035, 0.9), white, s * (WX - 0.2), 1.0 + sy * 0.75, sz, room);
        sneaker(k, T, room, COLS[Math.floor(rr() * COLS.length)], orange, s * (WX - 0.22), 1.04 + sy * 0.75, sz, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0.95);
      }
    });
    // display plinths in the middle: one hero pair each, turning slowly under a spotlight
    [[-3.2, 1.4], [3.2, 1.4], [-3.2, 4.2], [3.2, 4.2]].forEach(function (p, i) {
      var pl = new T.Group(); pl.position.set(p[0], 0, p[1]); room.add(pl);
      k.mesh(k.cylG(0.45, 0.5, 0.9, 32), white, 0, 0, 0, pl, true);
      k.mesh(k.cylG(0.47, 0.47, 0.03, 32), k.bas({ color: orange, toneMapped: false }), 0, 0.9, 0, pl);
      var hero = new T.Group(); hero.position.set(0, 0.96, 0); pl.add(hero);
      sneaker(k, T, hero, COLS[(i * 3 + 2) % COLS.length], orange, -0.02, 0, 0.07, 0.3, 1.25);
      sneaker(k, T, hero, COLS[(i * 3 + 2) % COLS.length], orange, 0.02, 0, -0.09, -0.2, 1.25);
      spin(S, hero, 0.45, 0.012);
      var spot = new T.SpotLight('#fff2e0', 0.9, 6, 0.32, 0.6, 1.6); spot.position.set(p[0], H - 0.1, p[1]); spot.target.position.set(p[0], 0.9, p[1]); S.scene.add(spot); S.scene.add(spot.target);
    });
    // try-on benches
    [[-1.6, 3.0], [1.6, 3.0]].forEach(function (p) { k.mesh(k.boxG(1.6, 0.42, 0.5), k.std({ color: '#26272b', roughness: 0.4 }), p[0], 0, p[1], room, true); k.mesh(k.boxG(1.64, 0.05, 0.54), k.std({ color: '#ff7a1a', roughness: 0.5 }), p[0], 0.42, p[1], room); });
    // the counter: white with an orange edge, a register, stacks of orange shoe boxes
    var CZ = -1.9;
    k.mesh(k.boxG(4.2, 0.9, 0.75), white, 0, 0, CZ, room, true);
    k.mesh(k.boxG(4.3, 0.05, 0.85), black, 0, 0.9, CZ, room, true);
    k.mesh(new T.BoxGeometry(4.2, 0.05, 0.02), k.bas({ color: orange, toneMapped: false }), 0, 0.7, CZ + 0.38, room);
    k.signMesh('KICK VAULT', { color: '#17181c', font: 'italic 800 100px "Barlow Condensed", sans-serif', ls: '4px' }, 1.4, room, 0, 0.38, CZ + 0.38);
    var reg = new T.Group(); reg.position.set(-1.3, 0.95, CZ - 0.05); room.add(reg);
    k.mesh(k.boxG(0.4, 0.05, 0.3), black, 0, 0, 0, reg); var scr = k.mesh(k.boxG(0.36, 0.26, 0.03), black, 0, 0.05, -0.08, reg); scr.rotation.x = -0.25;
    k.mesh(new T.PlaneGeometry(0.32, 0.2), k.bas({ color: '#ffb36a', toneMapped: false }), 0, 0.19, -0.06, reg).rotation.x = -0.25;
    var boxM = k.std({ color: orange, roughness: 0.6 }), lidM = k.std({ color: '#d85e08', roughness: 0.6 });
    for (var bI = 0; bI < 5; bI++) { k.mesh(k.boxG(0.34, 0.13, 0.22), boxM, 1.35 + (bI % 2) * 0.03, 0.95 + bI * 0.14, CZ - 0.1, room, true); k.mesh(k.boxG(0.35, 0.02, 0.23), lidM, 1.35 + (bI % 2) * 0.03, 0.95 + bI * 0.14 + 0.12, CZ - 0.1, room); }
    for (var bJ = 0; bJ < 8; bJ++) { k.mesh(k.boxG(0.34, 0.13, 0.22), boxM, -5.6 + (bJ % 2) * 0.4, 0.13 * Math.floor(bJ / 2), -4.5, room, true); }
    // lights
    S.scene.add(new T.HemisphereLight('#e8e4ff', '#2a2018', 0.38));
    var key = new T.SpotLight('#fff0dc', 1.1, 16, 0.7, 0.6, 1.4); key.position.set(1.6, H - 0.15, 1.6); key.target.position.set(0, 0.9, CZ - 0.7);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.radius = 3; S.scene.add(key); S.scene.add(key.target);
    var wallL = new T.PointLight('#fff2e2', 0.8, 9, 2); wallL.position.set(0, 2.2, ZB + 2.2); S.scene.add(wallL);
    var orL = new T.PointLight(orange, 0.6, 8, 2); orL.position.set(0, 3.8, ZB + 1.2); S.scene.add(orL);
    S.mirror = k.mirrorOf(room); S.scene.add(S.mirror);
    // people: the clerk, a customer looking at the wall (from behind), one trying a pair on, someone walking through
    clerk(R, 'sneak', CZ, { look0: new T.Vector3(0, 2.4, ZB), back: 0.62, head: 1.6 });
    person(R, k.figDraw('crewback', {}, {}), -2.3, ZB + 1.6, 'idle|0');
    var sitter = person(R, k.figDraw('exec', k.staffLook(2211, { skin: 4, hair: 'afro' }), { primary: '#2f7bff', secondary: '#f4f1ff' }), 1.9, 3.0, 'read|0');
    S.anim.push({ k: 'loop', a: sitter, keys: ['read|0', 'read|1', 'idle|0'], dt: 1.4, t: 0 });
    var wk = person(R, k.figDraw('exec', k.staffLook(808, { skin: 2, hair: 'puffs' }), { primary: '#e8343c', secondary: '#f4f1ff' }), 0, 5.6, 'idle|0'); wk.vis = false;
    S.anim.push({ k: 'walker', a: wk, t: 4, x0: -8, x1: 8, z: 5.6, sp: 1.25 });
    S.grade = { lift: [0.0, 0.0, 0.01], gain: [1.03, 1.0, 0.97], sat: 1.1, exp: 0.98, bloom: 0.4, vig: 0.42 };
    return S;
  }

  // ---- AURELIA: plum velvet walls, a black marble floor, glass cases of gems, a crystal chandelier, a guard at the door
  function buildJewelry(c) {
    var R = shell(c, { kind: 'jewelry', bg: '#08040a', fog: '#140a12', fogN: 12, fogF: 30, WX: 7, ZB: -6.5, ZF: 8, H: 4.8,
      floor: K().std({ map: K().cvTex(K().marbleCanvas('#0e0c10', 'rgba(40,34,44,1)', 'rgba(200,180,200,1)', 61), [3, 3]), roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.8 }),
      wall: K().std({ map: K().cvTex(velvetCanvas('#3a1030'), [4, 2]), roughness: 0.9 }), ceil: K().std({ color: '#140a12', roughness: 0.9 }) });
    var k = R.k, T = R.T, S = R.S, room = R.room, ZB = R.ZB, H = R.H, WX = R.WX;
    var rose = k.std({ color: '#e9b99a', roughness: 0.25, metalness: 0.9, emissive: '#2a1408' }), gold = k.std({ color: '#d6a640', roughness: 0.25, metalness: 0.9, emissive: '#2a1a04' });
    var black = k.std({ color: '#0e0b10', roughness: 0.3, metalness: 0.2 }), pad = k.std({ color: '#1c0a1a', roughness: 0.95 });
    var glassM = k.std({ color: '#e6eef6', transparent: true, opacity: 0.14, roughness: 0.02, metalness: 0.4, depthWrite: false });
    var GEMS = ['#ffffff', '#e8343c', '#2ecc71', '#3a7bff', '#c86bff', '#ffd23f'];
    function gemMat(h) { return k.std({ color: h, roughness: 0.05, metalness: 0.6, emissive: k.mixHex(h, '#000000', 0.55), transparent: true, opacity: 0.92 }); }
    var twinkles = [];
    // a display case: a black plinth, a velvet pad, a glass box, gems and rings, a light inside
    function showcase(x, z, w, d, seed, bh, gh) {
      bh = bh || 0.95; gh = gh || 0.42;   // base height, glass height (the counter is lower so the clerk shows)
      var g = new T.Group(); g.position.set(x, 0, z); room.add(g);
      k.mesh(k.boxG(w, bh, d), black, 0, 0, 0, g, true);
      k.mesh(k.boxG(w + 0.04, 0.03, d + 0.04), rose, 0, bh, 0, g);
      k.mesh(k.boxG(w - 0.1, 0.03, d - 0.1), pad, 0, bh + 0.03, 0, g);
      var gl = k.mesh(k.boxG(w, gh, d), glassM, 0, bh + 0.03, 0, g); gl.renderOrder = 5; gl.receiveShadow = false;
      k.mesh(k.boxG(w + 0.03, 0.02, d + 0.03), rose, 0, bh + 0.03 + gh, 0, g);
      var r = k.rng(seed), n = Math.round(w * 3);
      for (var i = 0; i < n; i++) {
        var gx = -w / 2 + 0.2 + (i + 0.5) * (w - 0.4) / n, gz = (r() - 0.5) * (d - 0.3), item = new T.Group(); item.position.set(gx, bh + 0.11, gz); g.add(item);
        var gc = GEMS[Math.floor(r() * GEMS.length)];
        if (r() < 0.5) { var ring = k.mesh(new T.TorusGeometry(0.045, 0.009, 8, 20), r() < 0.5 ? gold : rose, 0, 0, 0, item); var gem = k.mesh(new T.OctahedronGeometry(0.022), gemMat(gc), 0, 0.05, 0, item); }
        else { var gm = k.mesh(new T.OctahedronGeometry(0.035 + r() * 0.02), gemMat(gc), 0, 0.02, 0, item); gm.scale.y = 1.3; k.mesh(k.cylG(0.03, 0.04, 0.03, 12), gold, 0, -0.06, 0, item); }
        spin(S, item, 0.6 + r() * 0.5, 0.008);
        twinkles.push(k.glow(g, gc === '#ffffff' ? '#ffffff' : gc, 0.14, 0, gx, bh + 0.17, gz));
      }
      var cl = new T.PointLight('#fff0f4', 0.35, 1.8, 2); cl.position.set(0, bh + 0.35, 0); g.add(cl);
      return g;
    }
    showcase(-4.6, -1.0, 1.6, 0.8, 11); showcase(4.6, -1.0, 1.6, 0.8, 12); showcase(-4.6, 2.2, 1.6, 0.8, 13); showcase(4.6, 2.2, 1.6, 0.8, 14);
    showcase(-1.9, 3.6, 1.2, 0.7, 15); showcase(1.9, 3.6, 1.2, 0.7, 16);
    // the long counter: also a case, with the clerk behind it
    var CZ = -2.6;
    showcase(0, CZ, 3.6, 0.8, 21, 0.66, 0.28);
    // the back wall: rose-gold frames with mirrors, the name in gold, wall vitrines with necklaces
    k.mesh(k.boxG(WX * 2, 0.08, 0.1), rose, 0, 1.05, ZB + 0.05, room); k.mesh(k.boxG(WX * 2, 0.08, 0.1), rose, 0, H - 0.4, ZB + 0.05, room);
    for (var px = -6; px <= 6; px += 1.5) if (Math.abs(px) > 2.5) k.mesh(k.boxG(0.05, H - 1.45, 0.08), rose, px, 1.05, ZB + 0.05, room);
    k.signMesh('AURELIA', { gold: true, font: '400 130px Georgia, "Times New Roman", serif', ls: '30px' }, 3.6, room, 0, 3.35, ZB + 0.12);
    k.signMesh('FINE JEWELRY · EST. 1962', { gold: true, font: '400 60px Georgia, serif', ls: '12px' }, 2.0, room, 0, 2.8, ZB + 0.12);
    k.glow(room, '#ffd8c0', 4.6, 0.12, 0, 3.2, ZB + 0.5);
    [-4.2, 4.2].forEach(function (vx, i) {
      var v = new T.Group(); v.position.set(vx, 1.5, ZB + 0.15); room.add(v);
      k.mesh(k.boxG(1.8, 1.3, 0.25), black, 0, 0, 0, v); k.mesh(new T.PlaneGeometry(1.6, 1.1), pad, 0, 0.65, 0.13, v);
      var gq = k.mesh(new T.PlaneGeometry(1.7, 1.2), glassM, 0, 0.65, 0.14, v); gq.renderOrder = 5;
      for (var nI = 0; nI < 3; nI++) {   // necklaces: half-torus chains with a pendant
        var ch = k.mesh(new T.TorusGeometry(0.2, 0.008, 6, 24, Math.PI), nI === 1 ? rose : gold, -0.5 + nI * 0.5, 1.0, 0.14, v); ch.rotation.z = Math.PI;
        k.mesh(new T.OctahedronGeometry(0.035), gemMat(GEMS[(i * 3 + nI + 1) % GEMS.length]), -0.5 + nI * 0.5, 0.76, 0.15, v);
      }
      var vl = new T.PointLight('#fff0f4', 0.4, 2.2, 2); vl.position.set(0, 0.9, 0.5); v.add(vl);
    });
    // the chandelier: a cluster of crystals and a warm light
    var chand = new T.Group(); chand.position.set(0, H - 1.0, 0.6); room.add(chand);
    var crys = k.std({ color: '#ffffff', roughness: 0.02, metalness: 0.5, emissive: '#6a5a6a', transparent: true, opacity: 0.85 });
    for (var ring2 = 0; ring2 < 3; ring2++) for (var cI = 0; cI < 10 + ring2 * 4; cI++) {
      var ang = cI / (10 + ring2 * 4) * Math.PI * 2, rad = 0.3 + ring2 * 0.25;
      var cr = k.mesh(new T.OctahedronGeometry(0.05), crys, Math.cos(ang) * rad, -ring2 * 0.18 - (cI % 2) * 0.08, Math.sin(ang) * rad, chand); cr.scale.y = 2.2;
    }
    k.mesh(k.cylG(0.01, 0.01, 1.0, 6), gold, 0, 0, 0, chand); k.glow(chand, '#fff0dc', 2.2, 0.35, 0, -0.2, 0);
    var chL = new T.PointLight('#ffe8d4', 0.9, 10, 2); chL.position.set(0, -0.3, 0); chand.add(chL);
    spin(S, chand, 0.08, 0);
    // twinkles: the gems catch the light now and then
    S.anim.push({ k: 'fn', fn: function (t) { twinkles.forEach(function (s, i) { var p = (t * 0.7 + i * 0.37) % 3.1; s.material.opacity = p < 0.35 ? Math.sin(p / 0.35 * Math.PI) * 0.9 : 0; s.scale.setScalar(0.08 + (p < 0.35 ? Math.sin(p / 0.35 * Math.PI) * 0.12 : 0)); }); } });
    // lights
    S.scene.add(new T.HemisphereLight('#ffe8f0', '#1a0a14', 0.32));
    var key = new T.SpotLight('#ffe6d8', 0.8, 16, 0.6, 0.6, 1.4); key.position.set(-1.4, H - 0.15, 1.2); key.target.position.set(0, 1.0, CZ - 0.7);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.radius = 3; S.scene.add(key); S.scene.add(key.target);
    [-4.6, 4.6].forEach(function (x) { var sp = new T.SpotLight('#fff4ec', 0.6, 7, 0.4, 0.6, 1.6); sp.position.set(x, H - 0.1, 0.6); sp.target.position.set(x, 1.0, 0.6); S.scene.add(sp); S.scene.add(sp.target); });
    S.mirror = k.mirrorOf(room); S.scene.add(S.mirror);
    clerk(R, 'jewel', CZ, { y: 0.42, look0: new T.Vector3(0, 3.3, -4), back: 0.62, head: 1.55, lookY: 1.45 });
    var guard = person(R, k.repDraw('guard'), 5.6, 6.2, 'clasp|flat|0|0');
    S.anim.push({ k: 'loop', a: guard, keys: ['clasp|flat|0|0', 'clasp|flat|0|0', 'clasp|flat|0|0', 'clasp|sleep|0|0'], dt: 1.1, t: 0 });
    var cust = person(R, k.figDraw('exec', k.staffLook(5531, { skin: 1, hair: 'long', hairColor: '#e8c87a' }), { primary: '#5a1030', secondary: '#f4f1ff' }), -4.6, 0.0, 'read|0');
    S.anim.push({ k: 'loop', a: cust, keys: ['read|0', 'read|1', 'idle|0', 'read|0'], dt: 1.6, t: 0.3 });
    S.grade = { lift: [0.012, 0.0, 0.01], gain: [1.04, 0.98, 1.0], sat: 1.08, exp: 0.98, bloom: 0.45, vig: 0.48 };
    return S;
  }

  // ---- MAISON ÉLAN: travertine and cream, tall arches, brass rails of clothes, mannequins, a skylight, a black logo
  function buildDesigner(c) {
    var R = shell(c, { kind: 'designer', bg: '#efe8dc', fog: '#efe8dc', fogN: 16, fogF: 38, WX: 7.5, ZB: -7, ZF: 8, H: 5.2,
      floor: K().std({ map: K().cvTex(K().marbleCanvas('#e8dfcf', 'rgba(214,200,176,1)', 'rgba(190,170,140,1)', 71), [4, 4]), roughness: 0.22, transparent: true, opacity: 0.9 }),
      wall: K().std({ color: '#eee7da', roughness: 0.9 }), ceil: K().std({ color: '#f4efe6', roughness: 0.9 }) });
    var k = R.k, T = R.T, S = R.S, room = R.room, ZB = R.ZB, H = R.H, WX = R.WX;
    var brass = k.std({ color: '#c8a868', roughness: 0.3, metalness: 0.85, emissive: '#1a1206' }), ink = k.std({ color: '#141414', roughness: 0.45, metalness: 0.1 });
    var stone = k.std({ map: k.cvTex(k.marbleCanvas('#ddd2bf', 'rgba(200,186,160,1)', 'rgba(170,150,120,1)', 73), [1, 2]), roughness: 0.5 });
    var cloth = function (h) { return k.std({ color: h, roughness: 0.95 }); };
    var PAL = ['#141414', '#c8a878', '#f4efe6', '#5a6040', '#7a2a2a', '#2a3a5a', '#d8c8b0', '#3a3a3a'];
    // arched niches along the side walls, each with a rail of clothes
    [-1, 1].forEach(function (s) {
      for (var z = -4.5; z <= 4.5; z += 3) {
        var g = new T.Group(); g.position.set(s * (WX - 0.02), 0, z); g.rotation.y = -s * Math.PI / 2; room.add(g);
        k.mesh(new T.PlaneGeometry(2.2, 3.4), k.std({ color: '#e2d8c6', roughness: 0.9 }), 0, 1.7, 0.01, g);
        var arch = k.mesh(new T.CircleGeometry(1.1, 32, 0, Math.PI), k.std({ color: '#e2d8c6', roughness: 0.9 }), 0, 3.4, 0.01, g);
        k.mesh(k.cylG(0.015, 0.015, 2.0, 8).rotateZ(Math.PI / 2), brass, 1.0, 1.75, 0.35, g);
        [-0.95, 0.95].forEach(function (dx) { k.mesh(k.cylG(0.015, 0.015, 1.75, 8), brass, dx, 0, 0.35, g); });
        var r = k.rng(k.hash('rail' + s + z));
        for (var hI = 0; hI < 7; hI++) {   // hangers with garments: coats long, shirts short
          var hx = -0.75 + hI * 0.25, long = r() < 0.5, gc = PAL[Math.floor(r() * PAL.length)];
          k.mesh(new T.TorusGeometry(0.05, 0.004, 4, 10, Math.PI), brass, hx, 1.72, 0.35, g);
          var gar = k.mesh(k.boxG(0.06, long ? 1.0 : 0.62, 0.42), cloth(gc), hx, 1.7 - (long ? 1.0 : 0.62), 0.35, g, true);
          k.mesh(k.boxG(0.065, 0.12, 0.44), cloth(k.mixHex(gc, '#000000', 0.15)), hx, 1.58, 0.35, g);   // the shoulders
        }
        k.mesh(k.boxG(1.6, 0.04, 0.4), stone, 0, 0.3, 0.3, g);   // folded things on a low shelf
        for (var fI = 0; fI < 3; fI++) k.mesh(k.boxG(0.32, 0.12, 0.26), cloth(PAL[(fI * 3 + (z > 0 ? 1 : 0)) % PAL.length]), -0.5 + fI * 0.5, 0.34, 0.3, g);
      }
    });
    // mannequins: abstract white figures in this season's looks
    [[-2.6, 1.8, '#141414', '#c8a878'], [2.6, 1.8, '#c8a878', '#141414'], [-2.6, -3.6, '#5a6040', '#f4efe6'], [2.6, -3.6, '#7a2a2a', '#141414']].forEach(function (m) {
      var g = new T.Group(); g.position.set(m[0], 0, m[1]); room.add(g);
      k.mesh(k.cylG(0.25, 0.28, 0.12, 24), stone, 0, 0, 0, g, true); k.mesh(k.cylG(0.02, 0.02, 0.9, 8), brass, 0, 0.12, 0, g);
      var body = k.std({ color: '#f6f2ea', roughness: 0.4 });
      k.mesh(k.cylG(0.17, 0.12, 0.65, 16), cloth(m[2]), 0, 1.0, 0, g, true);    // the jacket
      k.mesh(k.cylG(0.12, 0.16, 0.3, 16), cloth(m[2]), 0, 0.72, 0, g, true);
      k.mesh(k.cylG(0.06, 0.06, 0.12, 10), body, 0, 1.64, 0, g); k.mesh(new T.SphereGeometry(0.11, 16, 12), body, 0, 1.84, 0, g, true);
      k.mesh(k.boxG(0.3, 0.06, 0.22), cloth(m[3]), 0, 1.55, 0.02, g);   // a scarf
      [-1, 1].forEach(function (s) { var a = k.mesh(k.cylG(0.045, 0.04, 0.6, 8), cloth(m[2]), s * 0.2, 1.0, 0, g); a.rotation.z = s * 0.12; });
      spin(S, g, 0.12, 0);
    });
    // the round table in the middle: folded knits, a few bags
    var tbl = new T.Group(); tbl.position.set(0, 0, 2.4); room.add(tbl);
    k.mesh(k.cylG(0.9, 0.9, 0.06, 40), stone, 0, 0.78, 0, tbl, true); k.mesh(k.cylG(0.35, 0.45, 0.78, 24), ink, 0, 0, 0, tbl, true);
    [['#c8a878', -0.4, 0.1], ['#141414', 0.3, -0.3], ['#f4efe6', 0.25, 0.35]].forEach(function (b) {
      var bag = new T.Group(); bag.position.set(b[1], 0.84, b[2]); tbl.add(bag);
      k.mesh(k.boxG(0.32, 0.22, 0.12), k.std({ color: b[0], roughness: 0.4 }), 0, 0, 0, bag, true);
      k.mesh(new T.TorusGeometry(0.09, 0.008, 6, 16, Math.PI), brass, 0, 0.22, 0, bag);
    });
    // the back wall: a tall black logo, two big arches, the counter in front
    k.signMesh('MAISON ÉLAN', { color: '#141414', font: '400 120px "Didot", "Bodoni 72", Georgia, serif', ls: '26px' }, 4.6, room, 0, 3.7, ZB + 0.02);
    k.signMesh('PARIS · NEW YORK · DUNMORE', { color: '#6a6052', font: '400 50px Georgia, serif', ls: '14px' }, 2.4, room, 0, 3.15, ZB + 0.02);
    [-4.2, 4.2].forEach(function (x) { k.mesh(new T.PlaneGeometry(2.4, 2.6), k.std({ color: '#e0d5c2', roughness: 0.9 }), x, 1.3, ZB + 0.01, room); k.mesh(new T.CircleGeometry(1.2, 32, 0, Math.PI), k.std({ color: '#e0d5c2', roughness: 0.9 }), x, 2.6, ZB + 0.01, room); });
    var CZ = -2.9;
    k.mesh(k.boxG(3.6, 0.92, 0.7), ink, 0, 0, CZ, room, true);
    k.mesh(k.boxG(3.7, 0.04, 0.8), stone, 0, 0.92, CZ, room, true);
    k.mesh(k.boxG(0.22, 0.05, 0.3), k.std({ color: '#f4efe6', roughness: 0.6 }), 1.1, 0.96, CZ - 0.05, room);   // tissue paper
    var bagC = new T.Group(); bagC.position.set(-1.1, 0.96, CZ - 0.05); room.add(bagC);
    k.mesh(k.boxG(0.34, 0.3, 0.14), k.std({ color: '#141414', roughness: 0.4 }), 0, 0, 0, bagC, true); k.mesh(new T.TorusGeometry(0.1, 0.008, 6, 16, Math.PI), brass, 0, 0.3, 0, bagC);
    // the skylight: a bright panel and a soft shaft of daylight
    k.mesh(new T.PlaneGeometry(6, 3), k.bas({ color: '#ffffff', toneMapped: false }), 0, H - 0.01, 0.5, room).rotation.x = Math.PI / 2;
    var shaft = k.mesh(new T.CylinderGeometry(2.6, 3.4, H, 24, 1, true), k.bas({ color: '#fffaf0', transparent: true, opacity: 0.05, depthWrite: false, side: T.DoubleSide }), 0, H / 2, 0.5, room); shaft.receiveShadow = false;
    S.scene.add(new T.HemisphereLight('#fffaf2', '#d8ccb8', 0.6));
    var sun = new T.DirectionalLight('#fff6e8', 0.75); sun.position.set(2, 12, 3); sun.target.position.set(0, 0, -1);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -9; sun.shadow.camera.right = 9; sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9; sun.shadow.bias = -0.0006; sun.shadow.radius = 4;
    S.scene.add(sun); S.scene.add(sun.target);
    var fill = new T.SpotLight('#fff4e6', 0.55, 14, 0.7, 0.7, 1.4); fill.position.set(0, H - 0.2, 1.2); fill.target.position.set(0, 1.0, CZ - 0.7); S.scene.add(fill); S.scene.add(fill.target);
    S.mirror = k.mirrorOf(room); S.scene.add(S.mirror);
    clerk(R, 'stylist', CZ, { look0: new T.Vector3(-4, 1.6, 0), back: 0.62, head: 1.68, mood: 'smirk', idle: ['gesture', 'point'] });
    var shopper = person(R, k.figDraw('exec', k.staffLook(4545, { skin: 0, hair: 'long', hairColor: '#2a1a10' }), { primary: '#c8a878', secondary: '#141414' }), 4.6, 0.8, 'read|0');
    S.anim.push({ k: 'loop', a: shopper, keys: ['read|0', 'idle|0', 'read|1'], dt: 1.7, t: 0 });
    var wk = person(R, k.figDraw('exec', k.staffLook(6161, { skin: 3, hair: 'flat' }), { primary: '#141414', secondary: '#c8a878' }), 0, 5.0, 'idle|0'); wk.vis = false;
    S.anim.push({ k: 'walker', a: wk, t: 5, x0: -8, x1: 8, z: 5.0, sp: 1.0 });
    S.grade = { lift: [0.01, 0.008, 0.0], gain: [1.02, 1.0, 0.96], sat: 0.98, exp: 0.93, bloom: 0.3, vig: 0.28 };
    return S;
  }

  // ---- SKYLINE ESTATES: walnut and navy, a wall of listings, a scale model of a house turning under glass, the city outside
  function buildHomes(c) {
    var R = shell(c, { kind: 'homes', bg: '#0c1620', fog: '#16222c', fogN: 14, fogF: 34, WX: 7.5, ZB: -6.8, ZF: 8, H: 4.2,
      floor: K().std({ map: K().cvTex(K().woodCanvas('#6a4426', '#2a160a', 512, 512, 23, 8), [5, 6]), roughness: 0.3, transparent: true, opacity: 0.9 }),
      wall: K().std({ color: '#1a2a3a', roughness: 0.85 }), side: K().std({ color: '#203244', roughness: 0.85 }), ceil: K().std({ color: '#eef0f2', roughness: 0.9 }) });
    var k = R.k, T = R.T, S = R.S, room = R.room, ZB = R.ZB, H = R.H, WX = R.WX;
    var walnut = k.std({ map: k.cvTex(k.woodCanvas('#5a3a24', '#22140a', 256, 512, 29, 1), [1, 1]), roughness: 0.45 });
    var brass = k.std({ color: '#d6b060', roughness: 0.3, metalness: 0.85, emissive: '#1a1206' }), white = k.std({ color: '#f4f4f2', roughness: 0.6 });
    var green = '#3ec99a';
    // the window wall on the right: the city
    var city = k.skylineCanvas(1200, 500, { seed: k.hash('estates'), stops: [[0, '#1a2a4a'], [0.5, '#ff9a6a'], [1, '#ffd2a0']], sun: [0.3, 0.55], far: '#6a5a7a', mid: '#4a3a5a', near: '#2a2238', lit: 0.4, win: 'rgba(255,220,150,0.9)' });
    var cp = k.mesh(new T.PlaneGeometry(30, 12.5), k.bas({ map: k.cvTex(city), fog: false, toneMapped: false }), WX + 8, 3.5, 0, S.scene); cp.rotation.y = -Math.PI / 2; cp.receiveShadow = false;
    var winW = k.mesh(new T.PlaneGeometry(12, H - 0.6), k.std({ color: '#cfe6f6', transparent: true, opacity: 0.12, roughness: 0.04, metalness: 0.4, depthWrite: false }), WX - 0.02, H / 2, 0, room); winW.rotation.y = -Math.PI / 2; winW.renderOrder = 5;
    R.room.children.forEach(function (m) { if (m.geometry && m.geometry.parameters && Math.abs(m.position.x - WX) < 0.01 && m.position.y === H / 2) m.visible = false; });   // the solid right wall makes way for glass
    for (var mz = -6; mz <= 6; mz += 2) k.mesh(k.boxG(0.12, H, 0.1), k.std({ color: '#101820', roughness: 0.5 }), WX - 0.05, 0, mz, room);
    // the listings wall: framed pictures of homes with little SOLD / NEW banners
    var LIST = ['villa', 'modern', 'cottage', 'mansion', 'penthouse', 'beach', 'ranch', 'modern'];
    LIST.forEach(function (kind, i) {
      var x = -5.1 + (i % 4) * 2.2, y = 1.35 + Math.floor(i / 4) * 1.35;
      k.mesh(k.boxG(1.86, 1.12, 0.05), brass, x, y - 0.56, ZB + 0.03, room);
      k.mesh(new T.PlaneGeometry(1.74, 1.0), k.bas({ map: k.cvTex(listingCanvas(kind, i), null, true) }), x, y, ZB + 0.065, room).receiveShadow = false;
      if (i % 3 === 0) k.signMesh(i % 2 ? 'SOLD' : 'NEW', { color: '#ffffff', font: '800 90px "Barlow Condensed", sans-serif' }, 0.42, room, x + 0.62, y + 0.38, ZB + 0.08);
    });
    k.signMesh('SKYLINE ESTATES', { color: '#f4f6f8', font: '600 110px "Barlow Condensed", sans-serif', ls: '22px' }, 4.2, room, 0, 3.6, ZB + 0.04);
    k.mesh(new T.BoxGeometry(4.6, 0.03, 0.02), k.bas({ color: green, toneMapped: false }), 0, 3.28, ZB + 0.05, room);
    // the scale model: a white modern house with glass and little trees, turning under a glass dome
    var mdl = new T.Group(); mdl.position.set(-3.0, 0, 1.8); room.add(mdl);
    k.mesh(k.boxG(1.5, 0.85, 1.1), walnut, 0, 0, 0, mdl, true);
    var model = new T.Group(); model.position.set(0, 0.86, 0); mdl.add(model);
    k.mesh(k.boxG(1.3, 0.02, 0.9), k.std({ color: '#6aa86a', roughness: 0.9 }), 0, 0, 0, model);
    k.mesh(k.boxG(0.7, 0.2, 0.45), white, -0.1, 0.02, -0.05, model, true); k.mesh(k.boxG(0.5, 0.18, 0.4), white, 0.15, 0.22, 0.0, model, true);
    k.mesh(k.boxG(0.5, 0.15, 0.01), k.bas({ color: '#ffd8a0', toneMapped: false }), 0.15, 0.24, 0.205, model);
    k.mesh(k.boxG(0.4, 0.01, 0.25), k.std({ color: '#4ab8e8', roughness: 0.1, metalness: 0.3 }), 0.25, 0.02, 0.3, model);   // the pool
    [[-0.5, 0.3], [0.5, -0.3], [-0.45, -0.32]].forEach(function (p) { k.mesh(new T.SphereGeometry(0.06, 8, 6), k.std({ color: '#3a7a3a', roughness: 0.8 }), p[0], 0.1, p[1], model); });
    var dome = k.mesh(new T.SphereGeometry(0.75, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), k.std({ color: '#e6f2fa', transparent: true, opacity: 0.12, roughness: 0.03, metalness: 0.4, depthWrite: false }), 0, 0.86, 0, mdl); dome.scale.y = 0.6; dome.renderOrder = 5;
    spin(S, model, 0.25, 0);
    var ml = new T.SpotLight('#fff2dc', 0.8, 5, 0.4, 0.5, 1.6); ml.position.set(-3.0, H - 0.1, 1.8); ml.target.position.set(-3.0, 0.9, 1.8); S.scene.add(ml); S.scene.add(ml.target);
    // a lounge: two chairs and a coffee table with brochures, a plant, the key board
    [[2.2, 2.6], [3.6, 2.6]].forEach(function (p) { var ch = new T.Group(); ch.position.set(p[0], 0, p[1]); room.add(ch); var cm = k.std({ color: '#c8b49a', roughness: 0.85 }); k.mesh(k.boxG(0.8, 0.42, 0.75), cm, 0, 0, 0, ch, true); k.mesh(k.boxG(0.8, 0.5, 0.16), cm, 0, 0.42, -0.3, ch, true); });
    k.mesh(k.cylG(0.4, 0.4, 0.04, 28), walnut, 2.9, 0.38, 3.6, room, true); k.mesh(k.cylG(0.05, 0.05, 0.38, 8), brass, 2.9, 0, 3.6, room);
    for (var bI = 0; bI < 3; bI++) k.mesh(k.boxG(0.22, 0.01, 0.3), k.std({ color: ['#3ec99a', '#f4f4f2', '#1a2a3a'][bI] }), 2.8 + bI * 0.08, 0.43 + bI * 0.01, 3.55, room);
    var plant = new T.Group(); plant.position.set(-6.4, 0, -5.6); room.add(plant); k.mesh(k.cylG(0.3, 0.24, 0.6, 18), k.std({ color: '#e8e4dc' }), 0, 0, 0, plant, true);
    for (var lI = 0; lI < 14; lI++) { var lf = k.mesh(new T.SphereGeometry(0.14, 6, 5), k.std({ color: '#2f6a32', roughness: 0.7 }), Math.cos(lI) * 0.25, 0.8 + (lI % 5) * 0.28, Math.sin(lI) * 0.25, plant, true); lf.scale.set(0.7, 2.0, 0.7); }
    var kb = new T.Group(); kb.position.set(-WX + 0.03, 1.6, -1.2); kb.rotation.y = Math.PI / 2; room.add(kb);
    k.mesh(k.boxG(1.4, 0.8, 0.04), walnut, 0, 0, 0, kb);
    for (var kI = 0; kI < 10; kI++) { var kx = -0.55 + (kI % 5) * 0.27, ky = 0.55 - Math.floor(kI / 5) * 0.35; k.mesh(k.cylG(0.008, 0.008, 0.04, 6).rotateX(Math.PI / 2), brass, kx, ky, 0.04, kb); var key = k.mesh(new T.TorusGeometry(0.03, 0.007, 6, 12), brass, kx, ky - 0.07, 0.05, kb); }
    // the desk: walnut, a monitor, the realtor behind it, two chairs for you
    var CZ = -2.6;
    k.mesh(k.boxG(3.0, 0.85, 0.9), walnut, 0, 0, CZ, room, true);
    k.mesh(k.boxG(3.1, 0.04, 1.0), white, 0, 0.85, CZ, room, true);
    k.mesh(new T.BoxGeometry(3.0, 0.03, 0.02), k.bas({ color: green, toneMapped: false }), 0, 0.12, CZ + 0.46, room);
    var mon = new T.Group(); mon.position.set(-0.95, 0.89, CZ - 0.15); mon.rotation.y = 0.35; room.add(mon);
    k.mesh(k.boxG(0.6, 0.36, 0.03), k.std({ color: '#101418' }), 0, 0.12, 0, mon, true); k.mesh(k.boxG(0.05, 0.12, 0.05), k.std({ color: '#101418' }), 0, 0, 0, mon);
    k.mesh(new T.PlaneGeometry(0.56, 0.32), k.bas({ map: k.cvTex(listingCanvas('modern', 9), null, true), toneMapped: false }), 0, 0.3, 0.017, mon);
    k.mesh(k.boxG(0.3, 0.01, 0.22), k.std({ color: '#fbfbf6' }), 0.7, 0.88, CZ + 0.15, room);
    var keyset = k.mesh(new T.TorusGeometry(0.04, 0.008, 6, 14), brass, 1.05, 0.9, CZ + 0.2, room); keyset.rotation.x = Math.PI / 2;
    S.scene.add(new T.HemisphereLight('#f0f4ff', '#3a2a1a', 0.5));
    var sunset = new T.DirectionalLight('#ffb88a', 0.75); sunset.position.set(14, 4, -2); sunset.target.position.set(0, 0, 0);
    sunset.castShadow = true; sunset.shadow.mapSize.set(1024, 1024); sunset.shadow.camera.left = -9; sunset.shadow.camera.right = 9; sunset.shadow.camera.top = 6; sunset.shadow.camera.bottom = -3; sunset.shadow.bias = -0.0006; sunset.shadow.radius = 4;
    S.scene.add(sunset); S.scene.add(sunset.target);
    var key2 = new T.SpotLight('#fff0dc', 0.8, 14, 0.6, 0.6, 1.4); key2.position.set(-1.2, H - 0.1, 1.0); key2.target.position.set(0, 1.0, CZ - 0.7); S.scene.add(key2); S.scene.add(key2.target);
    for (var dl = -4; dl <= 4; dl += 4) { var p2 = new T.PointLight('#fff2e0', 0.35, 6, 2); p2.position.set(dl, H - 0.3, 0.5); S.scene.add(p2); k.mesh(k.cylG(0.12, 0.12, 0.02, 16), k.bas({ color: '#fff6e8', toneMapped: false }), dl, H - 0.02, 0.5, room); }
    S.mirror = k.mirrorOf(room); S.scene.add(S.mirror);
    clerk(R, 'realtor', CZ, { look0: new T.Vector3(5, 1.6, -1), back: 0.62, head: 1.56 });
    var cpl = person(R, k.figDraw('exec', k.staffLook(7272, { skin: 4, hair: 'buzz' }), { primary: '#2a3a5a', secondary: '#f4f1ff' }), 2.2, 2.4, 'read|0');
    var cpl2 = person(R, k.figDraw('exec', k.staffLook(7373, { skin: 1, hair: 'long', hairColor: '#6a4020' }), { primary: '#5a3a5a', secondary: '#f4f1ff' }), 3.6, 2.4, 'talk|0');
    S.anim.push({ k: 'loop', a: cpl, keys: ['read|0', 'read|1', 'talk|0', 'read|0'], dt: 1.3, t: 0 }, { k: 'loop', a: cpl2, keys: ['talk|0', 'talk|1', 'laugh|0', 'idle|0'], dt: 0.7, t: 0.4 });
    S.grade = { lift: [0.0, 0.004, 0.012], gain: [1.04, 1.0, 0.96], sat: 1.06, exp: 1.02, bloom: 0.5, vig: 0.38 };
    return S;
  }

  // ---- little canvases
  function concreteCanvas(base, seed) {
    var k = K(), c = k.mk(256, 256), g = c.getContext('2d'), r = k.rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 1600; i++) { var v = Math.floor(40 + r() * 30); g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 2) + ',' + (0.15 + r() * 0.2) + ')'; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256);
    return c;
  }
  function velvetCanvas(base) {
    var k = K(), c = k.mk(128, 128), g = c.getContext('2d');
    for (var x = 0; x < 128; x++) { var t = 0.5 + 0.5 * Math.sin(x / 128 * Math.PI * 8); g.fillStyle = k.mixHex(base, '#000000', 0.15 + t * 0.25); g.fillRect(x, 0, 1, 128); }
    return c;
  }
  // a listing photo: a home in pixel art against a sky
  function listingCanvas(kind, seed) {
    var k = K(), c = k.mk(96, 56), g = c.getContext('2d'), r = k.rng(seed * 31 + 7);
    var px = function (x, y, w, h, cl) { g.fillStyle = cl; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    for (var y = 0; y < 56; y++) px(0, y, 96, 1, k.mixHex(kind === 'penthouse' ? '#1a2a5a' : '#7ab8e8', kind === 'penthouse' ? '#ff9a6a' : '#e8f4fa', y / 56));
    px(0, 44, 96, 12, kind === 'beach' ? '#f2dca8' : '#5aa04a');
    if (kind === 'beach') px(0, 40, 96, 4, '#4ab8e8');
    drawHome(px, kind, 48, 44, 1, r);
    return c;
  }
  // a home standing on (cx, by), scale s
  function drawHome(px, kind, cx, by, s, r) {
    var W = function (v) { return v * s; };
    if (kind === 'penthouse' || kind === 'condo' || kind === 'apartment' || kind === 'loft') {
      px(cx - W(16), by - W(40), W(32), W(40), '#2a3448');
      for (var fy = 0; fy < 9; fy++) for (var fx = 0; fx < 5; fx++) px(cx - W(14) + fx * W(6), by - W(38) + fy * W(4), W(4), W(2), fy === 0 ? '#ffd27a' : r() < 0.5 ? '#ffe2a8' : '#5a6a88');
      px(cx - W(18), by - W(42), W(36), W(3), '#e8eef4');
    } else if (kind === 'mansion') {
      px(cx - W(34), by - W(20), W(68), W(20), '#f2ece0'); px(cx - W(12), by - W(28), W(24), W(28), '#f8f2e6');
      px(cx - W(36), by - W(22), W(72), W(3), '#8a5a3a'); px(cx - W(14), by - W(30), W(28), W(3), '#8a5a3a');
      for (var c1 = 0; c1 < 4; c1++) px(cx - W(10) + c1 * W(6), by - W(26), W(2), W(26), '#ffffff');
      for (var w1 = 0; w1 < 6; w1++) px(cx - W(31) + w1 * W(11) + (w1 > 2 ? W(14) : 0), by - W(15), W(5), W(7), '#ffe2a8');
      px(cx - W(3), by - W(10), W(6), W(10), '#6a3a2a');
    } else if (kind === 'modern' || kind === 'villa') {
      px(cx - W(28), by - W(14), W(40), W(14), '#f4f4f2'); px(cx - W(10), by - W(24), W(36), W(10), '#e8e8e6');
      px(cx - W(26), by - W(12), W(14), W(9), '#9ad0f0'); px(cx - W(6), by - W(22), W(26), W(6), '#ffd8a0');
      px(cx - W(30), by - W(15), W(44), W(2), '#2a2a2a'); px(cx - W(12), by - W(25), W(40), W(2), '#2a2a2a');
      if (kind === 'villa') { px(cx + W(14), by - W(3), W(18), W(3), '#4ab8e8'); px(cx - W(34), by - W(18), W(3), W(18), '#3a7a3a'); }
    } else if (kind === 'ranch') {
      px(cx - W(32), by - W(12), W(64), W(12), '#c88a5a'); px(cx - W(34), by - W(16), W(68), W(4), '#6a3a2a');
      for (var w2 = 0; w2 < 5; w2++) px(cx - W(28) + w2 * W(12), by - W(9), W(6), W(5), '#ffe2a8');
    } else {   // cottage, beach, condo: a pitched roof
      px(cx - W(18), by - W(16), W(36), W(16), kind === 'beach' ? '#f4f0e8' : '#e8d8b8');
      for (var rr = 0; rr < W(12); rr++) px(cx - W(21) + rr, by - W(16) - rr, W(42) - rr * 2, 1, kind === 'beach' ? '#4a8ab8' : '#a84a3a');
      px(cx - W(13), by - W(12), W(7), W(6), '#ffe2a8'); px(cx + W(6), by - W(12), W(7), W(6), '#ffe2a8'); px(cx - W(3), by - W(9), W(6), W(9), '#6a3a2a');
    }
  }

  // ------------------------------------------------------------------ an item's picture (64 x 48 pixel art), unless it has an img
  var PICS = {};
  function itemPic(store, it) {
    var key = store + '|' + it.id + '|' + (it.color || '') + '|' + (it.cat || '');
    if (PICS[key]) return PICS[key];
    var k = K(), c = k.mk(64, 48), g = c.getContext('2d'), r = k.rng(k.hash(key)), cl = it.color || ['#ff7a1a', '#2f7bff', '#e8343c', '#2ec4b6', '#ffd23f', '#8a5cf6'][Math.floor(r() * 6)];
    var px = function (x, y, w, h, colr) { g.fillStyle = colr; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    var dk = k.mixHex(cl, '#000000', 0.35), lt = k.mixHex(cl, '#ffffff', 0.35), cat = it.cat || '';
    if (store === 'shoes') {
      px(8, 34, 48, 5, '#f4f2ee'); px(8, 38, 48, 2, '#c8c4bc');
      if (cat === 'boot') { px(12, 10, 20, 25, cl); px(30, 24, 22, 11, cl); px(12, 10, 20, 3, dk); }
      else if (cat === 'slide') { px(14, 28, 38, 6, cl); px(10, 32, 46, 2, dk); }
      else { px(12, 22, 22, 13, cl); px(30, 26, 22, 9, cl); px(46, 28, 8, 7, cl); px(12, 20, 10, 4, dk); px(18, 28, 26, 3, lt); px(52, 30, 3, 4, lt); for (var lI = 0; lI < 4; lI++) px(32 + lI * 4, 25, 2, 2, '#ffffff'); }
    } else if (store === 'jewelry') {
      var gold = cl === '#c0c0c8' ? '#d8dce4' : (it.metal || '#e8c060');
      if (cat === 'chain') { for (var a = 0; a < 18; a++) { var t = a / 17, x = 12 + t * 40, y = 8 + Math.sin(t * Math.PI) * 26; px(x, y, 3, 3, a % 2 ? gold : k.mixHex(gold, '#000000', 0.25)); } px(29, 36, 6, 7, cl); px(30, 37, 2, 2, '#ffffff'); }
      else if (cat === 'watch') { px(26, 2, 12, 44, '#2a2a30'); px(20, 12, 24, 24, gold); px(23, 15, 18, 18, cl); px(31, 17, 2, 8, '#ffffff'); px(31, 24, 6, 2, '#ffffff'); }
      else if (cat === 'earrings') { [20, 40].forEach(function (x) { px(x, 14, 6, 6, gold); px(x + 1, 20, 4, 8, cl); px(x + 2, 21, 1, 2, '#ffffff'); }); }
      else if (cat === 'grill') { px(12, 16, 40, 16, '#2a1010'); for (var tI = 0; tI < 8; tI++) px(14 + tI * 4.6, 18, 4, 12, tI % 3 === 1 ? cl : gold); }
      else { g.strokeStyle = gold; g.lineWidth = 4; g.beginPath(); g.arc(32, 30, 12, 0, Math.PI * 2); g.stroke(); px(26, 8, 12, 10, cl); px(28, 9, 3, 3, '#ffffff'); }
    } else if (store === 'designer') {
      if (cat === 'pants') { px(20, 6, 24, 8, cl); px(20, 14, 11, 30, cl); px(33, 14, 11, 30, cl); px(20, 6, 24, 2, dk); }
      else if (cat === 'shades') { px(10, 20, 18, 10, '#141414'); px(36, 20, 18, 10, '#141414'); px(28, 22, 8, 2, cl); px(6, 20, 4, 2, cl); px(54, 20, 4, 2, cl); px(12, 22, 4, 2, '#ffffff'); px(38, 22, 4, 2, '#ffffff'); }
      else if (cat === 'bag') { px(16, 18, 32, 24, cl); px(16, 18, 32, 3, dk); g.strokeStyle = dk; g.lineWidth = 3; g.beginPath(); g.arc(32, 18, 9, Math.PI, 0); g.stroke(); px(30, 26, 4, 4, '#e8c060'); }
      else { var long = cat === 'jacket'; px(18, 8, 28, long ? 36 : 28, cl); px(8, 10, 10, long ? 28 : 20, cl); px(46, 10, 10, long ? 28 : 20, cl); px(26, 8, 12, 5, dk); if (cat === 'hoodie') { px(24, 3, 16, 7, cl); px(28, 26, 8, 6, dk); } if (long) { px(31, 12, 2, 32, dk); px(28, 18, 2, 2, '#e8c060'); px(28, 26, 2, 2, '#e8c060'); } }
    } else {
      for (var y = 0; y < 48; y++) px(0, y, 64, 1, k.mixHex('#7ab8e8', '#e8f4fa', y / 48));
      px(0, 38, 64, 10, '#5aa04a');
      drawHome(px, ({ condo: 'cottage', house: 'cottage', villa: 'villa', mansion: 'mansion', penthouse: 'penthouse' })[cat] || 'modern', 32, 40, cat === 'penthouse' ? 0.85 : 0.7, r);
    }
    return (PICS[key] = c.toDataURL());
  }

  // ------------------------------------------------------------------ the menu
  var STATE = {};   // per store: { cat, conf, sel }
  function html(kind) {
    return function (api) {
      var k = K(), esc = k.esc, usd = k.usd, usdS = k.usdS, D = STORES[kind], st = api.st, M = api.M, cash = st.player.cash;
      var S0 = STATE[kind] || (STATE[kind] = { cat: 'all', conf: null }), items = stockOf(kind, st);
      var mine = M.owned(st, kind), tab = api.tab === 'mine' ? 'mine' : 'shop';
      var tabs = '<div class="cy-tabs st-tabs"><button data-st="shop" class="' + (tab === 'shop' ? 'on' : '') + '">SHOP</button><button data-st="mine" class="' + (tab === 'mine' ? 'on' : '') + '">' + esc(D.mine) + (mine.length ? ' · ' + mine.length : '') + '</button></div>';
      var body = '';
      if (tab === 'shop') {
        var catsOf = function (it) { return it.cats || (it.cat ? [it.cat] : []); }, cats = [];
        items.forEach(function (it) { catsOf(it).forEach(function (c) { if (cats.indexOf(c) < 0) cats.push(c); }); });
        var shown = items.filter(function (it) { return S0.cat === 'all' || catsOf(it).indexOf(S0.cat) >= 0; });
        body = '<div class="st-intro"><small>' + esc(D.label) + '</small><b>' + esc(D.name) + '</b><p>' + esc(D.intro) + '</p></div>' +
          (cats.length > 1 ? '<div class="st-cats">' + ['all'].concat(cats).map(function (c) { return '<button data-cat="' + esc(c) + '" class="' + (S0.cat === c ? 'on' : '') + '">' + esc(c === 'all' ? 'ALL' : c.toUpperCase()) + '</button>'; }).join('') + '</div>' : '') +
          (kind === 'shoes' ? signedPanel(st, S0.cat, esc) : '') +
          (shown.length ? '<div class="st-grid ' + (kind === 'homes' ? 'one' : '') + '">' + shown.map(function (it) { return card(kind, it, st, M, S0, cash); }).join('') + '</div>'
            : '<div class="st-empty"><div class="st-shelf"><i></i><i></i><i></i></div><b>COMING SOON</b><p>' + esc(D.empty) + '</p></div>');
      } else {
        body = mine.length ? '<div class="st-grid ' + (kind === 'homes' ? 'one' : '') + '">' + mine.slice().reverse().map(function (o) {
          var it = findItem(kind, o.id, st) || { id: o.id, name: o.name, cat: o.cat };
          if (o.data && o.data.kick && window.HR.Kicks) it = { id: o.id, name: o.name, cat: o.cat, img: window.HR.Kicks.img(o.data.kick.base, o.data.kick.cfg) };
          var wr = '', WM = wearMod(kind), on = false;   // v39: jewelry (v40: and clothes) you own can be put on and taken off
          if (WM) { on = WM.worn(st, o.id); wr = '<button class="st-buy st-wear ' + (on ? 'on' : '') + '" data-wear="' + esc(o.id) + '">' + (on ? 'TAKE OFF' : 'WEAR') + '</button>'; }
          if (kind === 'homes' && window.HR.Homes && window.HR.Homes.get(o.id)) wr = '<div class="st-ds">Property tax and upkeep: ' + esc(usd(window.HR.Homes.fee(o.price))) + ' a year, paid at payday.</div><button class="st-buy" data-tour="' + esc(o.id) + '">WATCH THE KEYS AGAIN</button>';   // v40
          return '<div class="st-card own"><div class="st-pic">' + pic(kind, it) + '</div><div class="st-nm">' + esc(o.name) + '</div><div class="st-own">' + (on ? '<b style="color:var(--acc)">WEARING</b> · ' : '') + 'Bought season ' + o.s + ' · ' + esc(usd(o.price)) + '</div>' + wr + '</div>';
        }).join('') + '</div>' : '<div class="st-empty"><b>NOTHING YET</b><p>What you buy here shows up in this tab.</p></div>';
        // v40: the mirror: you, in your street clothes and jewelry
        var mir = wearMod(kind) && window.HR.Designer ? window.HR.Designer.mirror(st) : '';
        if (mir) body = '<div class="st-mirror"><img src="' + esc(mir) + '" alt="You in your street clothes"><small>' + (kind === 'designer' ? 'What you wear off the court' : 'How it looks on you') + '</small></div>' + body;
      }
      return tabs + '<div class="cy-pscroll">' + body + '<button class="cy-done" data-go="done">DONE</button></div>';
    };
  }
  // v52 (Shine): pick a brand at Kick Vault and it tells you who's signed to it (the league's real shoe deals)
  function signedPanel(st, cat, esc) {
    var KX = window.HR.Kicks, b = KX && KX.catBrand ? KX.catBrand(cat) : null; if (!b) return '';
    var S = KX.signed(st, b), rows = [];
    if (S.you) rows.push('<li class="me"><b>' + esc(st.player.name || 'You') + '</b><small>YOU</small></li>');
    S.list.forEach(function (a) { rows.push('<li><b>' + esc(a.name) + (a.sig ? ' <i>★</i>' : '') + '</b><small>' + esc([a.abbr, a.ovr ? a.ovr + ' OVR' : ''].filter(Boolean).join(' · ')) + '</small></li>'); });
    return '<div class="st-signed"><small>SIGNED TO ' + esc(KX.BRAND[b]) + ' · ' + rows.length + (rows.length === 1 ? ' PLAYER' : ' PLAYERS') + '</small>'
      + (rows.length ? '<ul>' + rows.join('') + '</ul>' + (S.list.some(function (a) { return a.sig; }) ? '<p>★ has his own signature shoe</p>' : '') : '<p>Nobody in the league wears them right now.</p>') + '</div>';
  }
  // v37: Kick Vault's wall comes from kicks.js (Shine's shoe designs and the signature colorways)
  // v39: Aurelia's cases come from jewels.js (chains, necklaces, earrings and rings drawn on the player)
  function wearMod(kind) { return kind === 'jewelry' ? window.HR.Jewels || null : kind === 'designer' ? window.HR.Designer || null : null; }   // v40
  function stockOf(kind, st) {
    if (kind === 'designer' && window.HR.Designer && !(CATALOG.designer || []).length) return window.HR.Designer.items(st);   // v40: Maison Élan's rails
    if (kind === 'shoes' && window.HR.Kicks) return window.HR.Kicks.items(st);
    if (kind === 'homes' && window.HR.Homes && !(CATALOG.homes || []).length) return window.HR.Homes.items(st);   // v40: Skyline Estates' six listings (homes.js)
    if (kind === 'jewelry' && window.HR.Jewels && !(CATALOG.jewelry || []).length) return window.HR.Jewels.items(st);
    return CATALOG[kind] || [];
  }
  function findItem(kind, id, st) { return stockOf(kind, st || (window.HR.UI && window.HR.UI.state)).filter(function (x) { return x.id === id; })[0] || null; }
  function pic(kind, it) { var src = it.img || itemPic(kind, it); return '<img src="' + K().esc(src) + '" alt="">'; }
  function card(kind, it, st, M, S0, cash) {
    var k = K(), esc = k.esc, have = M.owns(st, kind, it.id) && it.once !== false, can = cash >= it.price, conf = S0.conf === it.id;
    var foot = have ? '<div class="st-owned">OWNED</div>'
      : can ? '<button class="st-buy ' + (conf ? 'conf' : '') + '" data-buy="' + esc(it.id) + '">' + (conf ? 'CONFIRM · ' + esc(k.usdS(it.price)) : 'BUY') + '</button>'
      : '<div class="st-need">Need ' + esc(k.usdS(it.price - cash)) + ' more<button data-bank="1">The bank lends money ›</button></div>';
    return '<div class="st-card ' + (have ? 'own' : '') + '"><div class="st-pic">' + pic(kind, it) + '</div>' +
      '<div class="st-nm">' + esc(it.name) + '</div>' + (it.desc ? '<div class="st-ds">' + esc(it.desc) + '</div>' : '') +
      '<div class="st-pr">' + esc(k.usd(it.price)) + '</div>' + foot + '</div>';
  }
  function wire(kind) {
    return function (api) {
      var root = api.root, S0 = STATE[kind] || (STATE[kind] = { cat: 'all', conf: null });
      root.querySelectorAll('[data-st]').forEach(function (b) { b.onclick = function () { api.tab = b.dataset.st; S0.conf = null; api.snd('tap'); api.render(true); }; });
      root.querySelectorAll('[data-cat]').forEach(function (b) { b.onclick = function () { S0.cat = b.dataset.cat; S0.conf = null; api.snd('tap'); api.render(); }; });
      root.querySelectorAll('[data-buy]').forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.buy, it = findItem(kind, id, api.st); if (!it) return;
          if (S0.conf !== id) { S0.conf = id; api.snd('tap'); api.render(); api.later(4500, function () { if (S0.conf === id) { S0.conf = null; api.render(); } }); return; }
          S0.conf = null;
          var from = api.st.player.cash, r = api.M.purchase(api.st, kind, it);
          if (!r.ok) { api.snd('bad'); api.toast(r.why); api.render(); return; }
          if (wearMod(kind)) wearMod(kind).wear(api.st, it.id);   // v39: you walk out wearing it (v40: clothes too)
          api.save(); api.snd('perfect'); api.cashBump(from);
          api.quip(pickThanks(kind, it), 'laugh', 'spread');
          api.render();
          if (kind === 'homes') api.later(1100, function () { playHome(api, it.id); });   // v40: the keys cinematic
        };
      });
      root.querySelectorAll('[data-tour]').forEach(function (b) { b.onclick = function () { api.snd('tap'); playHome(api, b.dataset.tour); }; });
      root.querySelectorAll('[data-wear]').forEach(function (b) {
        b.onclick = function () {
          var J = wearMod(kind), id = b.dataset.wear; if (!J) return;
          if (J.worn(api.st, id)) J.takeOff(api.st, id); else J.wear(api.st, id);
          api.save(); api.snd('tap'); api.render();
        };
      });
      root.querySelectorAll('[data-bank]').forEach(function (b) { b.onclick = function () { api.leave('bank'); }; });
      var dn = root.querySelector('[data-go="done"]'); if (dn) dn.onclick = api.close;
    };
  }
  // v40: buying a home plays its own 3D cinematic (homes.js -> arrival.js runHome)
  function playHome(api, id) {
    var H = window.HR.Homes, c = api.ctx || {}; if (!H || !H.play) return;
    try { H.play(api.st, id, { app: c.app, Snd: c.Snd, music: c.music }); } catch (e) { if (window.console) console.warn('home cinematic', e); }
  }
  function pickThanks(kind, it) {
    var n = it.name || 'it';
    return ({ shoes: 'Fire pick! Those ' + n + ' are going to look crazy on court.', jewelry: 'A beautiful choice. The ' + n + ' suits you.',
      designer: 'Iconic. The cameras will love the ' + n + '.', homes: 'Congratulations! The ' + n + ' is yours. Here are the keys!' })[kind];
  }

  // ------------------------------------------------------------------ the CITY tab's storefront pictures (96 x 64)
  // v36.2 (Shine): the store cards on the City tab: the same scenes as before, drawn finer (224x240, at 1.5x)
  function lg(g, x0, y0, x1, y1, stops) { var G = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { G.addColorStop(s[0], s[1]); }); return G; }
  function rg(g, x, y, r0, r1, stops) { var G = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(function (s) { G.addColorStop(s[0], s[1]); }); return G; }
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
  function spaced(g, txt, cx, y, sp) {   // centred text with letter spacing (canvas letterSpacing is not everywhere)
    var w = 0, i; for (i = 0; i < txt.length; i++) w += g.measureText(txt[i]).width + (i ? sp : 0);
    var x = cx - w / 2; g.textAlign = 'left';
    for (i = 0; i < txt.length; i++) { g.fillText(txt[i], x, y); x += g.measureText(txt[i]).width + sp; }
  }
  function sparkle(g, x, y, s, a) {
    g.save(); g.globalAlpha = a == null ? 1 : a; g.fillStyle = rg(g, x, y, 0, s * 1.6, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]); g.beginPath(); g.arc(x, y, s * 1.6, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.18, y - s * 0.18); g.lineTo(x + s, y); g.lineTo(x + s * 0.18, y + s * 0.18); g.lineTo(x, y + s); g.lineTo(x - s * 0.18, y + s * 0.18); g.lineTo(x - s, y); g.lineTo(x - s * 0.18, y - s * 0.18); g.closePath(); g.fill(); g.restore();
  }
  // a side-on sneaker, x,y = the bottom-left of the sole, w = its length
  function kick(g, x, y, w, upper, acc) {
    var u = w / 30, k = K();
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(15 * u, 0.6 * u, 15 * u, 1.4 * u, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(1 * u, -3.6 * u); g.lineTo(0.8 * u, -10.5 * u); g.quadraticCurveTo(1.2 * u, -13 * u, 4 * u, -13.2 * u); g.lineTo(8.5 * u, -12.4 * u);
    g.quadraticCurveTo(10 * u, -10.4 * u, 12.5 * u, -10.6 * u); g.lineTo(19 * u, -9.4 * u); g.quadraticCurveTo(26 * u, -8 * u, 28.6 * u, -5.6 * u); g.quadraticCurveTo(30 * u, -4.4 * u, 29.4 * u, -3.6 * u); g.closePath();
    g.fillStyle = lg(g, 0, -13 * u, 0, -3 * u, [[0, k.mixHex(upper, '#ffffff', 0.22)], [1, k.mixHex(upper, '#000000', 0.18)]]); g.fill();
    g.strokeStyle = k.mixHex(upper, '#000000', 0.45); g.lineWidth = 0.5 * u; g.stroke();
    g.fillStyle = k.mixHex(upper, '#000000', 0.3); g.beginPath(); g.ellipse(5.6 * u, -12.4 * u, 2.6 * u, 0.9 * u, -0.1, 0, 7); g.fill();   // the collar opening
    g.fillStyle = acc; g.beginPath(); g.moveTo(6.5 * u, -5 * u); g.quadraticCurveTo(16 * u, -4.6 * u, 25.5 * u, -9.4 * u); g.lineTo(24.4 * u, -7.4 * u); g.quadraticCurveTo(15 * u, -6.4 * u, 6.5 * u, -5 * u); g.fill();
    g.fillRect(0.8 * u, -10 * u, 2.2 * u, 5 * u);   // the heel tab
    g.fillStyle = '#ffffff'; for (var i = 0; i < 4; i++) g.fillRect((12.6 + i * 1.7) * u, (-10.3 + i * 0.3) * u, 1 * u, 0.7 * u);   // laces
    rrect(g, 0, -3.8 * u, 30 * u, 3.8 * u, 1.4 * u); g.fillStyle = lg(g, 0, -3.8 * u, 0, 0, [[0, '#ffffff'], [1, '#d6d0c6']]); g.fill();
    g.fillStyle = acc; g.globalAlpha = 0.85; g.fillRect(1 * u, -2.4 * u, 28 * u, 0.6 * u); g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(20 * u, -8.4 * u, 4 * u, 0.8 * u, -0.25, 0, 7); g.fill();
    g.restore();
  }
  function gemAt(g, x, y, s, colr) {   // a cut stone, table up
    var k = K();
    g.fillStyle = rg(g, x, y, 0, s * 2.4, [[0, k.mixHex(colr, '#ffffff', 0.2) + '66'], [1, colr + '00']]); g.beginPath(); g.arc(x, y, s * 2.4, 0, 7); g.fill();
    g.beginPath(); g.moveTo(x - s, y - s * 0.3); g.lineTo(x - s * 0.55, y - s * 0.85); g.lineTo(x + s * 0.55, y - s * 0.85); g.lineTo(x + s, y - s * 0.3); g.lineTo(x, y + s); g.closePath();
    g.fillStyle = lg(g, x - s, y - s, x + s, y + s, [[0, k.mixHex(colr, '#ffffff', 0.55)], [0.5, colr], [1, k.mixHex(colr, '#000000', 0.45)]]); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x - s, y - s * 0.3); g.lineTo(x + s, y - s * 0.3); g.moveTo(x - s * 0.55, y - s * 0.3); g.lineTo(x, y + s); g.lineTo(x + s * 0.55, y - s * 0.3); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.moveTo(x - s * 0.45, y - s * 0.75); g.lineTo(x - s * 0.05, y - s * 0.75); g.lineTo(x - s * 0.3, y - s * 0.4); g.closePath(); g.fill();
  }
  function thumbOf(kind) {
    return function (g, px, r, W, H) {
      var k = K();
      g.save();
      if (kind === 'shoes') {
        // KICK VAULT: a neon sign over a lit wall of sneakers, a shiny dark floor
        g.fillStyle = lg(g, 0, 0, 0, H, [[0, '#16161a'], [1, '#09090b']]); g.fillRect(0, 0, W, H);
        g.fillStyle = rg(g, W / 2, 34, 4, 120, [[0, 'rgba(255,122,26,0.35)'], [1, 'rgba(255,122,26,0)']]); g.fillRect(0, 0, W, 110);
        g.font = 'italic 900 27px "Arial Black", "Helvetica Neue", Arial, sans-serif'; g.textBaseline = 'alphabetic';
        g.shadowColor = '#ff7a1a'; g.shadowBlur = 16; g.fillStyle = '#ffd2a6'; spaced(g, 'KICK VAULT', W / 2, 44, 1); g.shadowBlur = 6; spaced(g, 'KICK VAULT', W / 2, 44, 1); g.shadowBlur = 0;
        g.fillStyle = '#ff7a1a'; g.shadowColor = '#ff7a1a'; g.shadowBlur = 10; g.fillRect(12, 54, W - 24, 3); g.shadowBlur = 0;
        var x0 = 14, y0 = 64, cols = 4, rows = 4, cw = (W - 28) / cols, ch = 32;
        g.fillStyle = '#1d1e22'; rrect(g, x0 - 4, y0 - 4, W - 20, rows * ch + 8, 3); g.fill();
        var CC = [['#f4f2ee', '#ff7a1a'], ['#17181c', '#ff7a1a'], ['#2f7bff', '#f4f2ee'], ['#e8343c', '#17181c'], ['#2ec4b6', '#f4f2ee'], ['#ffd23f', '#17181c'], ['#8a5cf6', '#ffd23f'], ['#f4f2ee', '#2f7bff'], ['#ff7ac8', '#f4f2ee'], ['#3a8a4a', '#f4f2ee'], ['#ff7a1a', '#17181c'], ['#c9c3b6', '#e8343c'], ['#17181c', '#e8343c'], ['#5a3a24', '#ffd23f'], ['#f4f2ee', '#2ec4b6'], ['#2f7bff', '#ff7a1a']];
        for (var ry = 0; ry < rows; ry++) for (var cx = 0; cx < cols; cx++) {
          var X = x0 + cx * cw, Y = y0 + ry * ch;
          g.fillStyle = lg(g, 0, Y, 0, Y + ch, [[0, '#fff6ea'], [1, '#e2d4c0']]); g.fillRect(X + 1.5, Y + 1.5, cw - 3, ch - 3);
          g.fillStyle = rg(g, X + cw / 2, Y + 4, 1, cw * 0.7, [[0, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(X + 1.5, Y + 1.5, cw - 3, ch - 3);
          g.fillStyle = '#f8f8f6'; g.fillRect(X + 1.5, Y + ch - 5, cw - 3, 2.5); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(X + 1.5, Y + ch - 2.5, cw - 3, 1);
          var cc = CC[(ry * cols + cx) % CC.length]; kick(g, X + 7, Y + ch - 5.2, cw - 14, cc[0], cc[1]);
        }
        var fy = y0 + rows * ch + 6;
        g.fillStyle = lg(g, 0, fy, 0, H, [[0, '#2c2d31'], [1, '#0e0e10']]); g.fillRect(0, fy, W, H - fy);
        g.save(); g.beginPath(); g.rect(0, fy, W, H - fy); g.clip(); g.globalAlpha = 0.16; g.translate(0, 2 * fy); g.scale(1, -1);
        g.drawImage(g.canvas, 0, (fy - 60) * 1.5, W * 1.5, 60 * 1.5, 0, fy - 60, W, 60); g.restore();
        g.fillStyle = '#ff7a1a'; g.shadowColor = '#ff7a1a'; g.shadowBlur = 8; g.fillRect(0, fy, W, 2); g.shadowBlur = 0;
        g.fillStyle = lg(g, 0, 0, W, 0, [[0, 'rgba(0,0,0,0.55)'], [0.18, 'rgba(0,0,0,0)'], [0.82, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.55)']]); g.fillRect(0, 0, W, H);
      } else if (kind === 'jewelry') {
        // AURELIA: plum velvet, a crystal chandelier, the name in gold, a lit glass case of stones
        g.fillStyle = lg(g, 0, 0, 0, H, [[0, '#4c1442'], [0.6, '#2a0a24'], [1, '#12040e']]); g.fillRect(0, 0, W, H);
        for (var fx = 0; fx < W; fx += 16) { g.fillStyle = lg(g, fx, 0, fx + 16, 0, [[0, 'rgba(0,0,0,0.22)'], [0.5, 'rgba(255,200,240,0.07)'], [1, 'rgba(0,0,0,0.22)']]); g.fillRect(fx, 0, 16, H); }
        g.fillStyle = rg(g, W / 2, 60, 4, 110, [[0, 'rgba(255,232,210,0.45)'], [1, 'rgba(255,232,210,0)']]); g.fillRect(0, 0, W, 170);
        var gold = lg(g, 0, 40, 0, 80, [[0, '#fff0c0'], [0.5, '#d6a640'], [1, '#8a6420']]);
        g.strokeStyle = '#c99a40'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, 28); g.stroke();
        [[46, 9, 36], [34, 7, 52], [22, 5, 66]].forEach(function (T, ti) {   // three tiers of hanging crystals
          var cy = T[2];
          g.strokeStyle = gold; g.lineWidth = 2; g.beginPath(); g.ellipse(W / 2, cy, T[0], T[1], 0, 0, 7); g.stroke();
          var n = 9 + (2 - ti) * 3;
          for (var i = 0; i < n; i++) {
            var a = i / n * Math.PI * 2, x = W / 2 + Math.cos(a) * T[0], y = cy + Math.sin(a) * T[1], len = 9 + (i % 2) * 5, front = Math.sin(a) > -0.2;
            g.globalAlpha = front ? 1 : 0.55;
            g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + len - 5); g.stroke();
            g.fillStyle = lg(g, x - 2, y + len - 6, x + 2, y + len + 2, [[0, '#ffffff'], [0.5, '#e8dcf6'], [1, '#a890c0']]);
            g.beginPath(); g.moveTo(x, y + len - 6); g.lineTo(x + 2.2, y + len - 1); g.lineTo(x, y + len + 3); g.lineTo(x - 2.2, y + len - 1); g.closePath(); g.fill();
          }
          g.globalAlpha = 1;
        });
        sparkle(g, W / 2 - 30, 60, 4, 0.9); sparkle(g, W / 2 + 24, 76, 3, 0.8); sparkle(g, W / 2 + 4, 88, 2.5, 0.8);
        g.font = '400 25px Georgia, "Times New Roman", serif'; g.fillStyle = lg(g, 0, 104, 0, 128, [[0, '#fff2c8'], [0.55, '#e2b55a'], [1, '#a07428']]);
        g.shadowColor = 'rgba(255,200,120,0.6)'; g.shadowBlur = 8; spaced(g, 'AURELIA', W / 2, 128, 6); g.shadowBlur = 0;
        g.font = '400 7.5px Georgia, serif'; g.fillStyle = '#e9c9a8'; spaced(g, 'FINE JEWELRY · EST. 1962', W / 2, 140, 1.6);
        // the case
        var cx0 = 16, cw2 = W - 32, gy = 152, gh = 46, by = gy + gh;
        var rose = lg(g, 0, 0, W, 0, [[0, '#b8806a'], [0.5, '#ffd8c0'], [1, '#b8806a']]);
        g.fillStyle = lg(g, 0, gy, 0, by, [[0, 'rgba(255,240,250,0.10)'], [1, 'rgba(255,240,250,0.22)']]); g.fillRect(cx0, gy, cw2, gh);
        g.fillStyle = rose; g.fillRect(cx0 - 1, gy - 2, cw2 + 2, 2); g.fillRect(cx0, gy, 1.5, gh); g.fillRect(cx0 + cw2 - 1.5, gy, 1.5, gh);
        g.fillStyle = lg(g, 0, by - 8, 0, by, [[0, '#3a1030'], [1, '#22081c']]); g.fillRect(cx0 + 2, by - 8, cw2 - 4, 8);
        var GC = ['#ffffff', '#e8343c', '#2ecc71', '#3a7bff', '#c86bff', '#ffd23f'];
        // a ring, a necklace on a bust, loose stones
        g.strokeStyle = '#e0b050'; g.lineWidth = 2.2; g.beginPath(); g.ellipse(46, by - 17, 9, 8, 0, 0, 7); g.stroke(); gemAt(g, 46, by - 28, 5, '#e8343c');
        g.fillStyle = lg(g, 0, by - 30, 0, by - 8, [[0, '#2a0a24'], [1, '#14040e']]); g.beginPath(); g.moveTo(W / 2 - 15, by - 8); g.quadraticCurveTo(W / 2 - 14, by - 28, W / 2 - 5, by - 30); g.lineTo(W / 2 + 5, by - 30); g.quadraticCurveTo(W / 2 + 14, by - 28, W / 2 + 15, by - 8); g.closePath(); g.fill();
        g.fillStyle = '#e8c060'; for (var ni = 0; ni <= 10; ni++) { var t = ni / 10, nx = W / 2 - 9 + t * 18, ny = by - 27 + Math.sin(t * Math.PI) * 9; g.beginPath(); g.arc(nx, ny, 1.1, 0, 7); g.fill(); }
        gemAt(g, W / 2, by - 15, 4.6, '#2ecc71');
        [[148, '#3a7bff', 6], [170, '#ffffff', 5], [191, '#c86bff', 5.6], [76, '#ffd23f', 5]].forEach(function (s) { gemAt(g, s[0], by - 17, s[2], s[1]); });
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(cx0 + 20, gy); g.lineTo(cx0 + 34, gy); g.lineTo(cx0 + 12, by - 8); g.lineTo(cx0 + 2, by - 8); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(cx0 + 140, gy); g.lineTo(cx0 + 146, gy); g.lineTo(cx0 + 128, by - 8); g.lineTo(cx0 + 122, by - 8); g.closePath(); g.fill();
        sparkle(g, 148, by - 22, 6, 1); sparkle(g, 46, by - 32, 4.5, 0.9); sparkle(g, 191, by - 21, 4, 0.8); sparkle(g, 76, by - 20, 3, 0.7);
        g.fillStyle = rose; g.fillRect(cx0 - 1, by, cw2 + 2, 2.5);
        g.fillStyle = lg(g, 0, by + 2, 0, H, [[0, '#17101a'], [1, '#08050a']]); g.fillRect(cx0, by + 2, cw2, H - by - 2);
        g.fillStyle = rose; g.globalAlpha = 0.6; g.fillRect(cx0 + 8, by + 14, cw2 - 16, 1); g.globalAlpha = 1;
        g.fillStyle = rg(g, W / 2, H / 2, W * 0.3, W * 0.85, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.6)']]); g.fillRect(0, 0, W, H);
      } else if (kind === 'designer') {
        // MAISON ÉLAN: cream travertine, two arches, a rail of coats and a mannequin, light from a skylight
        g.fillStyle = lg(g, 0, 0, 0, H, [[0, '#f8f3ea'], [1, '#e4d9c6']]); g.fillRect(0, 0, W, H);
        g.fillStyle = lg(g, W / 2 - 40, 0, W / 2 + 10, H, [[0, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]); g.beginPath(); g.moveTo(W / 2 - 40, 0); g.lineTo(W / 2 + 40, 0); g.lineTo(W / 2 + 90, H); g.lineTo(W / 2 - 10, H); g.closePath(); g.fill();
        g.font = '400 16px Didot, "Bodoni 72", Georgia, serif'; g.fillStyle = '#161514'; spaced(g, 'MAISON ÉLAN', W / 2, 30, 3.5);
        g.font = '400 6px Georgia, serif'; g.fillStyle = '#8a7a5a'; spaced(g, 'PARIS · NEW YORK · DUNMORE', W / 2, 41, 1.4);
        var fl = 204;
        function arch(x, w, top) {
          var rr2 = w / 2;
          g.beginPath(); g.moveTo(x, fl); g.lineTo(x, top + rr2); g.arc(x + rr2, top + rr2, rr2, Math.PI, 0); g.lineTo(x + w, fl); g.closePath();
          g.fillStyle = lg(g, 0, top, 0, fl, [[0, '#d3c5ae'], [0.35, '#e2d6c2'], [1, '#ebe1d0']]); g.fill();
          g.strokeStyle = 'rgba(120,100,70,0.25)'; g.lineWidth = 1; g.stroke();
          g.save(); g.clip(); g.fillStyle = lg(g, x, 0, x + 10, 0, [[0, 'rgba(90,70,40,0.18)'], [1, 'rgba(90,70,40,0)']]); g.fillRect(x, top, 10, fl - top); g.restore();
        }
        arch(12, 96, 52); arch(116, 96, 52);
        // the rail and the coats
        var brass = lg(g, 0, 0, 0, 4, [[0, '#f0d898'], [1, '#a88440']]);
        g.fillStyle = '#b8944a'; g.fillRect(20, 96, 80, 2); g.fillRect(21, 96, 1.6, fl - 96); g.fillRect(97.4, 96, 1.6, fl - 96);
        var PAL = [['#c8a878', 60], ['#141414', 86], ['#7a2a2a', 52], ['#f4efe6', 74], ['#2a3a5a', 64], ['#5a6040', 80]];
        PAL.forEach(function (P, i) {
          var hx = 30 + i * 12.6, top = 100, len = P[1], c = P[0], wdt = 15;
          g.strokeStyle = '#8a7048'; g.lineWidth = 0.9; g.beginPath(); g.arc(hx, 98.5, 2, Math.PI, 0.2); g.stroke();
          g.beginPath(); g.moveTo(hx - 6, top + 3); g.lineTo(hx, top); g.lineTo(hx + 6, top + 3); g.lineTo(hx + wdt / 2, top + 7); g.lineTo(hx + wdt / 2 + 0.5, top + len); g.lineTo(hx - wdt / 2 - 0.5, top + len); g.lineTo(hx - wdt / 2, top + 7); g.closePath();
          g.fillStyle = lg(g, hx - wdt / 2, 0, hx + wdt / 2, 0, [[0, k.mixHex(c, '#000000', 0.25)], [0.45, k.mixHex(c, '#ffffff', 0.12)], [1, k.mixHex(c, '#000000', 0.35)]]); g.fill();
          g.strokeStyle = k.mixHex(c, '#000000', 0.45); g.lineWidth = 0.5; g.stroke();
          g.beginPath(); g.moveTo(hx, top + 1); g.lineTo(hx - 3, top + 12); g.moveTo(hx, top + 1); g.lineTo(hx + 3, top + 12); g.moveTo(hx, top + 10); g.lineTo(hx, top + len - 2); g.stroke();
        });
        // the mannequin in a black dress, a bag on a plinth
        var mx = 164;
        g.fillStyle = '#d9cdb8'; g.beginPath(); g.ellipse(mx, fl - 2, 15, 3.5, 0, 0, 7); g.fill();
        g.fillStyle = '#b8944a'; g.fillRect(mx - 0.9, 150, 1.8, fl - 152);
        g.fillStyle = lg(g, mx - 8, 0, mx + 8, 0, [[0, '#e6dccb'], [0.5, '#fffaf0'], [1, '#cbbfa8']]); g.beginPath(); g.ellipse(mx, 76, 6.2, 7.5, 0, 0, 7); g.fill();
        g.fillRect(mx - 2.2, 82, 4.4, 6);
        g.beginPath(); g.moveTo(mx - 12, 92); g.quadraticCurveTo(mx, 86, mx + 12, 92); g.lineTo(mx + 10, 116); g.quadraticCurveTo(mx + 9, 122, mx + 7, 124); g.lineTo(mx + 22, 160); g.quadraticCurveTo(mx, 166, mx - 22, 160); g.lineTo(mx - 7, 124); g.quadraticCurveTo(mx - 9, 122, mx - 10, 116); g.closePath();
        g.fillStyle = lg(g, mx - 22, 0, mx + 22, 0, [[0, '#050505'], [0.45, '#2c2c2c'], [1, '#050505']]); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(mx - 3, 126); g.lineTo(mx - 9, 160); g.moveTo(mx + 4, 126); g.lineTo(mx + 10, 160); g.stroke();
        g.fillStyle = '#c8a868'; g.fillRect(mx - 9, 122, 18, 1.6);
        g.fillStyle = lg(g, 0, 176, 0, fl, [[0, '#fbf6ee'], [1, '#d9cdb8']]); g.fillRect(186, 180, 22, fl - 180);
        g.fillStyle = lg(g, 188, 0, 206, 0, [[0, '#5a1c1c'], [0.5, '#8a3030'], [1, '#4a1414']]); rrect(g, 189, 166, 16, 14, 2); g.fill();
        g.strokeStyle = '#c8a868'; g.lineWidth = 1.2; g.beginPath(); g.arc(197, 166, 5, Math.PI, 0); g.stroke();
        // the floor, with a soft reflection
        g.fillStyle = lg(g, 0, fl, 0, H, [[0, '#e2d6c0'], [1, '#cfc0a6']]); g.fillRect(0, fl, W, H - fl);
        g.save(); g.beginPath(); g.rect(0, fl, W, H - fl); g.clip(); g.globalAlpha = 0.18; g.translate(0, 2 * fl); g.scale(1, -1);
        g.drawImage(g.canvas, 0, (fl - 50) * 1.5, W * 1.5, 50 * 1.5, 0, fl - 50, W, 50); g.restore();
        g.strokeStyle = 'rgba(150,130,100,0.25)'; g.lineWidth = 0.6; for (var tx = -40; tx < W + 40; tx += 28) { g.beginPath(); g.moveTo(W / 2 + (tx - W / 2) * 0.5, fl); g.lineTo(tx, H); g.stroke(); }
        g.fillStyle = rg(g, W / 2, H / 2, W * 0.4, W * 0.9, [[0, 'rgba(60,40,20,0)'], [1, 'rgba(60,40,20,0.22)']]); g.fillRect(0, 0, W, H);
      } else {
        // SKYLINE ESTATES: a sunset over the city, a modern house with a pool, a FOR SALE sign
        g.fillStyle = lg(g, 0, 0, 0, 170, [[0, '#18244a'], [0.35, '#4a3a6e'], [0.65, '#d8708a'], [0.85, '#ffa070'], [1, '#ffd49a']]); g.fillRect(0, 0, W, 170);
        g.fillStyle = rg(g, 150, 96, 6, 90, [[0, 'rgba(255,236,190,0.95)'], [0.2, 'rgba(255,200,140,0.5)'], [1, 'rgba(255,170,120,0)']]); g.fillRect(0, 0, W, 170);
        g.fillStyle = '#fff2d0'; g.beginPath(); g.arc(150, 96, 11, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.8)'; [[30, 22], [60, 40], [110, 16], [190, 30], [140, 54], [14, 64], [84, 10]].forEach(function (s) { g.fillRect(s[0], s[1], 1, 1); });
        var rr3 = k.rng(k.hash('skyline-estates'));
        [['#5a4a7e', 0.75, 72], ['#3a2f5e', 0.9, 54], ['#221c40', 1, 36]].forEach(function (L, li) {
          var x = -4;
          while (x < W) {
            var bw = 10 + Math.floor(rr3() * 16), bh = 20 + Math.floor(rr3() * L[2]), top = 168 - bh;
            g.fillStyle = L[0]; g.fillRect(x, top, bw, bh + 4);
            if (rr3() < 0.3) g.fillRect(x + bw / 2 - 0.5, top - 8, 1, 8);
            if (li > 0) for (var wy = top + 4; wy < 164; wy += 5) for (var wx = x + 2; wx < x + bw - 2; wx += 4) if (rr3() < (li === 2 ? 0.35 : 0.2)) { g.fillStyle = rr3() < 0.5 ? '#ffe2a8' : '#ffd07a'; g.fillRect(wx, wy, 2, 2); }
            x += bw + 1;
          }
        });
        // the lawn
        g.fillStyle = lg(g, 0, 166, 0, H, [[0, '#3a6a3a'], [1, '#1a3a22']]); g.fillRect(0, 166, W, H - 166);
        // the house: two white boxes, the upper one cantilevered, big lit windows, wood slats
        var hy = 196;
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(112, hy + 2, 96, 6, 0, 0, 7); g.fill();
        g.fillStyle = lg(g, 0, 150, 0, hy, [[0, '#f6f4ee'], [1, '#d8d4ca']]); g.fillRect(22, 152, 132, hy - 152);
        g.fillStyle = lg(g, 0, 112, 0, 152, [[0, '#ffffff'], [1, '#e2ded4']]); g.fillRect(70, 114, 138, 38);
        g.fillStyle = '#2a2a30'; g.fillRect(66, 110, 146, 4); g.fillRect(18, 148, 52, 4);
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(70, 152, 84, 4);
        function win(x, y, w, h) {
          g.fillStyle = lg(g, 0, y, 0, y + h, [[0, '#ffe8b0'], [1, '#ffb860']]); g.fillRect(x, y, w, h);
          g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.moveTo(x + w * 0.15, y); g.lineTo(x + w * 0.35, y); g.lineTo(x + w * 0.1, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h * 0.6); g.closePath(); g.fill();
          g.fillStyle = '#3a3a40'; for (var m = 1; m < Math.round(w / 14); m++) g.fillRect(x + m * w / Math.round(w / 14) - 0.6, y, 1.2, h);
          g.strokeStyle = '#3a3a40'; g.lineWidth = 1.2; g.strokeRect(x, y, w, h);
        }
        win(80, 120, 84, 24); win(30, 160, 60, 30); win(118, 160, 30, 30);
        g.fillStyle = lg(g, 172, 0, 206, 0, [[0, '#8a5a34'], [1, '#6a4024']]); g.fillRect(172, 118, 32, 30);
        g.fillStyle = 'rgba(0,0,0,0.25)'; for (var sl = 174; sl < 204; sl += 3) g.fillRect(sl, 118, 1, 30);
        g.fillStyle = '#4a3020'; g.fillRect(96, 166, 14, 30); g.fillStyle = '#e8c060'; g.fillRect(106, 180, 1.5, 3);
        // the pool
        g.fillStyle = '#e8e4da'; g.fillRect(14, hy + 6, 120, 16);
        g.fillStyle = lg(g, 0, hy + 8, 0, hy + 20, [[0, '#7ad8f0'], [1, '#2a90c8']]); g.fillRect(17, hy + 8, 114, 11);
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 0.8; for (var pw = 0; pw < 5; pw++) { g.beginPath(); g.moveTo(24 + pw * 22, hy + 12 + (pw % 2) * 3); g.quadraticCurveTo(30 + pw * 22, hy + 10 + (pw % 2) * 3, 36 + pw * 22, hy + 12 + (pw % 2) * 3); g.stroke(); }
        // a palm and the sign
        g.strokeStyle = '#5a3a22'; g.lineWidth = 3; g.beginPath(); g.moveTo(8, hy + 2); g.quadraticCurveTo(4, 150, 14, 120); g.stroke();
        g.fillStyle = '#2a5a32'; [[-1.2, 22], [-0.4, 20], [0.4, 18], [1.4, 20], [2.4, 16], [3.2, 14]].forEach(function (f) { g.save(); g.translate(14, 120); g.rotate(f[0] - 1.2); g.beginPath(); g.ellipse(f[1] / 2, 0, f[1] / 2, 3, 0, 0, 7); g.fill(); g.restore(); });
        g.fillStyle = '#ffffff'; g.fillRect(176, 168, 1.6, 54); g.fillRect(176, 170, 38, 2);
        g.fillStyle = '#ffffff'; rrect(g, 180, 174, 32, 22, 2); g.fill(); g.strokeStyle = '#3ec99a'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = '#1a8a64'; g.font = '900 7px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('FOR', 196, 183); g.fillText('SALE', 196, 192);
        g.fillStyle = rg(g, W / 2, H / 2, W * 0.35, W * 0.85, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.35)']]); g.fillRect(0, 0, W, H);
      }
      g.restore();
    };
  }

  // ------------------------------------------------------------------ styles: one look per store
  var CSS_DONE = false;
  function css() {
    if (CSS_DONE) return; CSS_DONE = true;
    var s = document.createElement('style'); s.id = 'st-css';
    s.textContent = [
      '.cy.store{--pbg:#121316f6;--ink:#f4f1ff;--acc:#ff7a1a;--acc-ink:#1a0c02;--card:#1d1f24;--line:#ffffff1f;--dlg:#121316f2;--dim:#f4f1ff99}',
      '.cy.store.jw{--pbg:#12060ef6;--ink:#f8ecf2;--acc:#e9b99a;--acc-ink:#24100a;--card:#1e0d18;--line:#e9b99a33;--dlg:#14070ff2;--dim:#f8ecf2a0}',
      '.cy.store.ds{--pbg:#f6f1e8f8;--ink:#141414;--acc:#141414;--acc-ink:#f6f1e8;--card:#fffdf8;--line:#14141418;--dlg:#fbf8f2f4;--dim:#14141499}',
      '.cy.store.hm{--pbg:#0e1a24f6;--ink:#eef4f8;--acc:#3ec99a;--acc-ink:#04140e;--card:#16242f;--line:#3ec99a33;--dlg:#0e1a24f2;--dim:#eef4f8a0}',
      '.cy.store .cy-fb{background:radial-gradient(120% 80% at 50% 30%,var(--card),#000)}',
      '.cy.store .cy-back{border-color:var(--line);color:var(--ink)}.cy.store.ds .cy-back{background:#fffc;color:#141414}.cy.store.ds .cy-place,.cy.store.ds .cy-place small{color:#141414}',
      '.cy.store .cy-place b{font:italic 800 22px "Barlow Condensed",sans-serif;letter-spacing:.04em}',
      '.cy.store.jw .cy-place b{font:400 19px Georgia,"Times New Roman",serif;letter-spacing:.12em;color:#f2d2c0}.cy.store.ds .cy-place b{font:400 19px "Didot","Bodoni 72",Georgia,serif;letter-spacing:.14em;color:#141414}',
      '.cy.store .cy-tap{color:var(--ink)}.cy.store.ds .cy-tap{color:#141414;text-shadow:0 1px 0 #fff8}',
      '.cy.store .cy-dlg{background:var(--dlg);color:var(--ink);border:2px solid var(--acc);box-shadow:0 0 0 4px #00000055,0 12px 40px #0009}.cy.store .cy-dlg .nm{background:var(--acc);color:var(--acc-ink)}',
      '.cy.store.ds .cy-dlg{border:1px solid #14141433;box-shadow:0 14px 40px #0003}',
      '.cy.store .cy-gold{color:var(--acc);text-shadow:0 0 12px color-mix(in srgb,var(--acc) 60%,transparent)}.cy.store.ds .cy-gold{color:#a07a3a;text-shadow:none}',
      '.cy.store .cy-panel{background:var(--pbg);color:var(--ink);border-top:2px solid var(--acc);box-shadow:0 -10px 40px #000a}.cy.store.ds .cy-panel{border-top:1px solid #14141422;box-shadow:0 -10px 40px #0002}',
      '.cy.store .cy-tabs button{border-color:var(--line);color:var(--ink);font-family:"Press Start 2P",monospace}.cy.store .cy-tabs button.on{background:var(--acc);color:var(--acc-ink);border-color:var(--acc)}',
      '.cy.store .cy-done{color:var(--ink)}',
      '.cy.store .cy-toast{background:var(--dlg);color:var(--ink);border:2px solid var(--acc)}.cy.store .cy-toast::after{border-bottom-color:var(--acc)}',
      '.st-intro{padding:12px 14px;border-radius:14px;background:var(--card);border:1px solid var(--line);margin:4px 0 12px}.st-intro small{font:700 8px "Press Start 2P",monospace;color:var(--acc);letter-spacing:.08em}',
      '.st-intro b{display:block;font:italic 800 30px/1.05 "Barlow Condensed",sans-serif;margin:6px 0 4px;letter-spacing:.02em}.st-intro p{margin:0;font:500 14px/1.4 "Pixelify Sans",sans-serif;color:var(--dim)}',
      '.cy.store.jw .st-intro b{font:400 30px/1.1 Georgia,serif;letter-spacing:.14em;color:#f2d2c0}.cy.store.ds .st-intro b{font:400 30px/1.1 "Didot","Bodoni 72",Georgia,serif;letter-spacing:.12em}.cy.store.ds .st-intro small{color:#8a7a5a}',
      '.st-cats{display:flex;gap:6px;overflow-x:auto;padding:0 0 10px;-webkit-overflow-scrolling:touch}.st-cats button{flex:none;padding:7px 12px;border-radius:99px;border:1.5px solid var(--line);background:none;color:var(--ink);font:700 13px "Barlow Condensed",sans-serif;letter-spacing:.06em;cursor:pointer}.st-cats button.on{background:var(--acc);color:var(--acc-ink);border-color:var(--acc)}',
      '.st-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.st-grid.one{grid-template-columns:1fr}',
      '.st-signed{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 12px;margin:0 0 12px}.st-signed>small{display:block;font:700 8px "Press Start 2P",monospace;color:var(--acc);letter-spacing:.08em;margin-bottom:8px}',
      '.st-signed ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;max-height:190px;overflow-y:auto;-webkit-overflow-scrolling:touch}.st-signed li{display:flex;flex-direction:column;min-width:0}',
      '.st-signed li b{font:700 15px/1.1 "Barlow Condensed",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.st-signed li b i{font-style:normal;color:var(--acc)}.st-signed li small{font:500 11px "Pixelify Sans",sans-serif;color:var(--dim)}',
      '.st-signed li.me b,.st-signed li.me small{color:var(--acc)}.st-signed p{margin:8px 0 0;font:500 11px "Pixelify Sans",sans-serif;color:var(--dim)}',
      '.st-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:5px}.st-card.own{border-color:var(--acc)}',
      '.st-pic{aspect-ratio:4/3;border-radius:10px;background:radial-gradient(90% 90% at 50% 40%,color-mix(in srgb,var(--acc) 18%,transparent),transparent);display:flex;align-items:center;justify-content:center;overflow:hidden}.st-grid.one .st-pic{aspect-ratio:16/9}',
      '.st-pic img{width:100%;height:100%;object-fit:contain;image-rendering:pixelated}.st-grid.one .st-pic img{object-fit:cover}',
      '.st-nm{font:800 18px/1.1 "Barlow Condensed",sans-serif;letter-spacing:.02em}.st-ds{font:500 12px/1.35 "Pixelify Sans",sans-serif;color:var(--dim)}.st-pr{font:800 20px "Barlow Condensed",sans-serif;color:var(--acc)}.cy.store.ds .st-pr{color:#141414}',
      '.st-buy{margin-top:auto;padding:11px 6px;border-radius:10px;border:0;background:var(--acc);color:var(--acc-ink);font:700 10px "Press Start 2P",monospace;letter-spacing:.04em;cursor:pointer;box-shadow:0 3px 0 #0006}.st-buy:active{transform:translateY(2px);box-shadow:0 1px 0 #0006}',
      '.st-mirror{display:flex;flex-direction:column;align-items:center;gap:6px;margin:0 0 14px}.st-mirror img{image-rendering:pixelated;width:144px;border-radius:12px;border:1.5px solid var(--line)}.st-mirror small{font:700 12px "Barlow Condensed",sans-serif;letter-spacing:.06em;color:var(--dim,#aaa);text-transform:uppercase}',
      '.st-wear{margin-top:8px;font-size:9px;line-height:1.4}.st-wear.on{background:none;color:var(--acc);border:1.5px solid var(--acc);box-shadow:none}',
      '.st-buy.conf{background:linear-gradient(#8af0a8,#2fae63);color:#06200f}.st-owned{margin-top:auto;text-align:center;padding:10px;border-radius:10px;border:1.5px dashed var(--acc);color:var(--acc);font:700 9px "Press Start 2P",monospace}',
      '.st-need{margin-top:auto;font:600 12px "Pixelify Sans",sans-serif;color:#ff8a7a;text-align:center}.st-need button{display:block;margin:4px auto 0;background:none;border:0;color:var(--acc);text-decoration:underline;font:600 12px "Pixelify Sans",sans-serif;cursor:pointer}',
      '.st-own{font:500 12px "Pixelify Sans",sans-serif;color:var(--dim)}',
      '.cy.store .st-empty{text-align:center;padding:22px 14px 14px;border-radius:14px;border:1.5px dashed var(--line);margin-top:4px}.cy.store .st-empty b{display:block;font:700 12px "Press Start 2P",monospace;color:var(--acc);margin:12px 0 8px;letter-spacing:.06em}.cy.store .st-empty p{margin:0;font:500 14px/1.4 "Pixelify Sans",sans-serif;color:var(--dim)}',
      '.st-shelf{display:flex;gap:8px;justify-content:center}.st-shelf i{width:54px;height:40px;border-radius:8px;border:1.5px solid var(--line);background:linear-gradient(transparent 70%,color-mix(in srgb,var(--acc) 35%,transparent) 70% 76%,transparent 76%);animation:stPulse 2.4s ease-in-out infinite}.st-shelf i:nth-child(2){animation-delay:.3s}.st-shelf i:nth-child(3){animation-delay:.6s}',
      '@keyframes stPulse{50%{opacity:.45}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ register with the city
  var BUILD = { shoes: buildShoes, jewelry: buildJewelry, designer: buildDesigner, homes: buildHomes };
  function register() {
    if (!HR.City || !HR.City.PLACES) return false;
    Object.keys(STORES).forEach(function (kind) {
      var D = STORES[kind];
      HR.City.PLACES[kind] = { label: D.label, name: D.name, npc: D.npc, pitch: D.pitch, theme: D.theme, tab: 'shop',
        build: function (c) { css(); return BUILD[kind](c); }, lines: storeLines(kind), html: html(kind), wire: wire(kind), thumb: thumbOf(kind), tw: 224, th: 240, ts: 1.5 };
    });
    return true;
  }
  register();

  HR.Stores = {
    CATALOG: CATALOG, STORES: STORES, LIST: ['shoes', 'jewelry', 'designer', 'homes'], itemPic: itemPic,
    count: function (store, st) { return stockOf(store, st).length; },
    // set what a store sells: HR.Stores.stock('shoes', [{ id, name, price, cat, desc, color }])
    stock: function (store, items) { if (CATALOG[store]) { CATALOG[store].length = 0; (items || []).forEach(function (it) { CATALOG[store].push(it); }); } }
  };
})();
