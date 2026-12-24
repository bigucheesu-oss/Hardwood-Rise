// Hardwood Rise — HR.DateView (v72): a date through your eyes, rebuilt. It replaces the old date picture for everyone you
// meet on Findr: she is a whole woman now (HR.Fig), in an outfit for the place, and she moves. She walks in and sits
// down, breathes, blinks, looks away, plays with her hair, talks with her hands, laughs into her palm, crosses her arms,
// drinks, dances, cries, storms off. Your own hands are at the bottom of the picture, with real fingers.
//
//   HR.DateView.mount(host, { v, k, her: { f: a Fig, name, outfit }, me: { look }, second: { f, outfit } }) -> view
//   view.line([who, text, beat?])  who: 'nar' | 'her' | 'me' | 'do' | 'two' (the other woman). Plays the beat, or reads one off the words
//   view.act(name) / view.mood(m) / view.beat(name) / view.react(d, tag) / view.stop()
//   view.tick(dt), view.draw()     for tests: step the clock by hand
(function () {
  'use strict';
  var HR = window.HR = window.HR || {}, F = HR.Fig, clamp = F.clamp, lerp = F.lerp, W = 240, H = 264, TY = 162;
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function bell(u) { return u < 0 || u > 1 ? 0 : Math.min(1, Math.sin(u * Math.PI) * 1.7); }
  var LAY = { rooftop: 't', sushi: 't', paris: 't', gala: 't', home: 't', family: 't', kitchen: 't', cafe: 't', drive: 'sit', couch: 'sit', hospital: 'bed', phone: 'phone' };
  var TOPC = { rooftop: [0xf4f0ea, 1], gala: [0xf8f4ee, 1], paris: [0xf0e4d0, 1], family: [0x9a6238, 0], home: [0x6e4a30, 0], sushi: [0xdab07a, 0], kitchen: [0xe8e4dc, 0], cafe: [0xb88050, 0] };
  var DISH = { sushi: 'sushi', rooftop: 'steak', gala: 'steak', paris: 'steak', family: 'roast', home: 'pasta', kitchen: 'pasta', cafe: 'cake' };
  // ------------------------------------------------------------------ what she does. Each is a set of pose numbers she eases into.
  // hands at the face or in the air give the elbow a place too (k: 1), so the arm folds the way an arm does
  var TABLE = { hLx: -23, hLy: 101, hRx: 23, hRy: 102, fL: 0.80, fR: 0.80, aL: 0.95, aR: 2.2, gL: 'rest', gR: 'soft' };
  var STAND = { hip: 5, tilt: 1, hLx: -25, hLy: 82, aL: 0.6, gL: 'fist', hRx: 31, hRy: 118, aR: 1.5, gR: 'rest' };
  var STAND2 = { hip: -4, tilt: -1, hLx: -5, hLy: 104, hRx: 6, hRy: 105, aL: 1.15, aR: 2.0, gL: 'soft', gR: 'soft' };
  var MOOD = {
    smile: { smile: 0.62, browY: 0.15 }, calm: { smile: 0.28 }, laugh: { smile: 1, mouth: 0.8, open: 0, squint: 1, browY: 0.5 }, fond: { smile: 0.66, open: 0.86, tilt: 2, blush: 0.55, browY: 0.2 }, smirk: { smile: 0.25, smirk: 1, open: 0.8, browY: 0.3, tilt: 1 },
    flirt: { smile: 0.4, smirk: 0.6, open: 0.72, tilt: 3, nod: 1, gy: -0.3, blush: 0.3 }, shy: { smile: 0.5, open: 0.7, gy: 0.9, gx: -0.5, tilt: 3, nod: 2, blush: 0.8 }, shock: { smile: -0.1, open: 1.32, mouth: 0.9, browY: 1.4, teeth: 0 }, flat: { smile: -0.12, open: 0.82, browY: -0.1 },
    mad: { smile: -0.6, open: 0.82, browA: 1, browY: -0.3, nod: 1 }, sad: { smile: -0.5, open: 0.74, gy: 0.8, browA: -1.1, nod: 2, tilt: -2 }, moved: { smile: 0.35, open: 0.85, browA: -0.9, browY: 0.4, blush: 0.5 }, closed: { open: 0, smile: 0.4, blush: 0.4 }, bored: { smile: -0.15, open: 0.6, gx: 0.9, gy: -0.2, browY: 0.2 }
  };
  var RAISE = { frontR: 1, kR: 1, eRx: 33, eRy: 62 };
  var ACT = {
    tuck: { d: 1.9, p: Object.assign({}, RAISE, { hRx: 28, hRy: -3, aR: -2.0, gR: 'soft', eRx: 40, eRy: 52, tilt: -2, gx: -0.6, gy: 0.3, smile: 0.6 }) },
    chin: { d: 4.2, p: Object.assign({}, RAISE, { hRx: 12, hRy: 13, aR: -2.1, gR: 'cup', eRx: 30, eRy: 74, tilt: -2, smile: 0.55, lean: 2 }) },
    giggle: { d: 1.8, p: Object.assign({}, RAISE, { hRx: 13, hRy: 5, aR: -2.6, gR: 'soft', eRx: 33, eRy: 58, smile: 1, open: 0, squint: 1, mouth: 0.5, shrug: 0.7 }), wob: 1 },
    laugh: { d: 1.7, p: { smile: 1, open: 0, squint: 1, mouth: 0.95, tilt: -2, nod: -2, shrug: 0.5 }, wob: 1 },
    cross: { d: 5, p: { hLx: 18, hLy: 66, hRx: -18, hRy: 71, fL: 0.96, fR: 0.96, kL: 0, kR: 0, aL: -0.25, aR: 3.35, gL: 'rest', gR: 'rest', shrug: 0.3 } },
    talk1: { d: 1.5, p: { frontR: 1, kR: 1, eRx: 34, eRy: 72, hRx: 44, hRy: 46, aR: -1.05, gR: 'open' } },
    talk2: { d: 1.6, p: { frontR: 1, frontL: 1, kR: 1, kL: 1, eRx: 32, eRy: 74, eLx: -32, eLy: 74, hRx: 40, hRy: 54, hLx: -40, hLy: 54, aR: -0.9, aL: -2.25, gR: 'open', gL: 'open' } },
    talk3: { d: 1.4, p: { frontL: 1, kL: 1, eLx: -33, eLy: 72, hLx: -38, hLy: 44, aL: -1.9, gL: 'pinch' } },
    shrug: { d: 1.5, p: { frontR: 1, frontL: 1, kR: 1, kL: 1, eRx: 31, eRy: 72, eLx: -31, eLy: 72, hRx: 50, hRy: 62, hLx: -50, hLy: 62, aR: -0.5, aL: -2.64, gR: 'open', gL: 'open', shrug: 1.2, browY: 0.9, tilt: 2 } },
    point: { d: 1.5, p: Object.assign({}, RAISE, { hRx: 24, hRy: 44, aR: -1.7, gR: 'point', eRx: 38, eRy: 72, lean: 3 }) },
    heart: { d: 2.2, p: { frontR: 1, kR: 1, eRx: 36, eRy: 66, hRx: 9, hRy: 44, aR: -2.8, gR: 'flat', tilt: 2 } },
    gasp: { d: 2.2, p: { frontR: 1, frontL: 1, kR: 1, kL: 1, eRx: 31, eRy: 58, eLx: -31, eLy: 58, hRx: 11, hRy: 8, hLx: -11, hLy: 8, aR: -2.2, aL: -0.95, gR: 'soft', gL: 'soft', open: 1.32, browY: 1.4 } },
    palm: { d: 2.0, p: Object.assign({}, RAISE, { hRx: 14, hRy: -14, aR: -2.6, gR: 'flat', eRx: 35, eRy: 50, open: 0, smile: -0.2, nod: 3 }) },
    wipe: { d: 1.8, p: Object.assign({}, RAISE, { hRx: 17, hRy: -4, aR: -2.45, gR: 'soft', eRx: 35, eRy: 56, open: 0.5, gy: 0.7 }) },
    wave: { d: 1.9, p: Object.assign({}, RAISE, { hRx: 42, hRy: 6, aR: -1.5, gR: 'open', eRx: 38, eRy: 54, smile: 0.9 }), wave: 1 },
    nails: { d: 2.4, p: { frontR: 1, kR: 1, eRx: 34, eRy: 74, hRx: 22, hRy: 40, aR: -1.75, gR: 'soft', gx: 0.7, gy: 0.9, open: 0.65, smile: -0.1 } },
    sip: { d: 2.4, p: Object.assign({}, RAISE, { hRx: 11, hRy: 17, aR: -2.3, gR: 'hold', eRx: 36, eRy: 62, open: 0.5, gy: 0.4 }), hold: 'glass' },
    toast: { d: 2.2, p: { frontR: 1, kR: 1, eRx: 32, eRy: 72, hRx: 20, hRy: 44, aR: -1.8, gR: 'hold', smile: 0.9 }, hold: 'glass' },
    eat: { d: 2.2, p: Object.assign({}, RAISE, { hRx: 12, hRy: 13, aR: -2.4, gR: 'pinch', eRx: 36, eRy: 62, open: 0.7, gy: 0.5, mouth: 0.4 }), hold: 'fork' },
    phone: { d: 3.0, p: { frontR: 1, frontL: 1, kR: 1, kL: 1, eRx: 29, eRy: 74, eLx: -29, eLy: 74, hRx: 8, hRy: 66, hLx: -8, hLy: 66, aR: -2.2, aL: -0.94, gR: 'hold', gL: 'hold', gy: 1, open: 0.62, nod: 3 }, hold: 'phone' },
    selfie: { d: 2.2, p: Object.assign({}, RAISE, { hRx: 36, hRy: -2, aR: -1.4, gR: 'peace', eRx: 38, eRy: 54, smile: 1, tilt: 4 }) },
    look: { d: 1.8, p: { gx: 0.95, turn: 0.7, smile: 0.2 } }, look2: { d: 1.8, p: { gx: -0.95, turn: -0.7, smile: 0.25 } }, down: { d: 1.6, p: { gy: 1, nod: 3, open: 0.62, smile: 0.4 } },
    nod: { d: 1.0, p: {}, nodd: 1 }, no: { d: 1.2, p: { smile: -0.2 }, shake: 1 }, roll: { d: 1.3, p: { gy: -1.2, gx: 0.5, open: 1, smile: -0.1, tilt: 2 } },
    leanin: { d: 2.6, p: { lean: 0, nod: 2, smile: 0.6, hLy: 98 }, zoom: 0.16 }, hair: { d: 1.5, p: Object.assign({}, RAISE, { hRx: 27, hRy: 14, aR: -0.9, gR: 'soft', eRx: 40, eRy: 58, tilt: -4, turn: -0.4, smile: 0.4 }), flip: 1 },
    dance: { d: 4, p: { hLx: -34, hLy: 40, kL: 1, eLx: -40, eLy: 62, frontL: 1, aL: -1.9, gL: 'soft', hRx: 36, hRy: 20, kR: 1, eRx: 41, eRy: 56, frontR: 1, aR: -1.3, gR: 'soft', smile: 0.95, mouth: 0.3 }, dance: 1 },
    slow: { d: 4.5, p: { smile: 0.55, open: 0.5, tilt: 3, hRx: 38, hRy: 58, kR: 1, eRx: 36, eRy: 74, frontR: 1, aR: -1.2, gR: 'cup', hLx: -38, hLy: 58, kL: 1, eLx: -36, eLy: 74, frontL: 1, aL: -1.95, gL: 'cup' }, slow: 1 },
    sing: { d: 5, p: Object.assign({}, RAISE, { hRx: 12, hRy: 20, aR: -2.2, gR: 'hold', eRx: 38, eRy: 64, open: 0, mouth: 0.75, smile: 0.35, browA: -0.6, tilt: -3 }), hold: 'mic', wob: 1 },
    handR: { d: 3, p: {} }
  };
  var PM = { smile: ['tuck', 'chin', 'look', 'look2', 'sip', 'down', 'nod'], calm: ['look', 'look2', 'chin', 'sip'], fond: ['chin', 'tuck', 'down', 'sip'], flirt: ['tuck', 'chin', 'sip', 'hair'], shy: ['tuck', 'down', 'look2'], laugh: ['giggle'], smirk: ['nails', 'hair', 'sip', 'chin'], mad: ['cross', 'look', 'nails', 'cross'], sad: ['down', 'wipe', 'look2'], flat: ['look', 'nails', 'down', 'phone'], bored: ['phone', 'nails', 'look'], moved: ['heart', 'wipe', 'down'], shock: ['gasp'], closed: [] };
  var BEATS = ['arrive', 'leave', 'hand', 'release', 'waiter', 'food', 'wine', 'check', 'pay', 'tip', 'cheers', 'laugh', 'cry', 'blush', 'kiss', 'lean', 'hug', 'spin', 'paps', 'myphone', 'herphone', 'selfie', 'dance', 'slow', 'rain', 'race', 'music', 'ring', 'ringon', 'gift', 'fry', 'baby', 'holdbaby', 'mad', 'storm', 'flowers', 'splash'];
  var DUR = { hand: 1, release: 0.6, waiter: 3.2, food: 3.2, wine: 3.2, check: 3, pay: 1.8, tip: 3.2, cheers: 2.2, laugh: 1.7, cry: 3, blush: 2.4, kiss: 3.2, lean: 2.8, hug: 2.8, spin: 2, paps: 2.6, myphone: 3.2, herphone: 3, selfie: 2.4, dance: 4, slow: 4.6, rain: 5, race: 2.8, music: 3.6, ring: 1e9, ringon: 2.6, gift: 1e9, flowers: 4, fry: 2.2, baby: 1e9, holdbaby: 1e9, mad: 3, storm: 2.6, arrive: 1, leave: 1, splash: 2 };
  var CUES = [[/slide the ring|ring onto/i, 'ringon'], [/one knee|open the box/i, 'ring'], [/storms? (off|out)|walks out|grabs her (bag|coat)|gets up and leaves/i, 'storm'], [/kisses? /i, 'kiss'], [/hand in yours|takes your hand|take her hand|squeezes your hand|hold(s|ing)? (her|your) hand|holding hands/i, 'hand'],
    [/\$1,000|tip the waiter/i, 'tip'], [/the check\b|the bill\b/i, 'check'], [/waiter (brings|comes)|first course|plates (land|arrive)/i, 'food'], [/photographers|flashes|paparazzi/i, 'paps'], [/your phone (buzzes|lights)/i, 'myphone'], [/her phone (buzzes|lights)|on her phone/i, 'herphone'], [/selfie|takes? a (photo|picture)/i, 'selfie'], [/slow song|slow dance/i, 'slow'], [/\bdanc(e|es|ing)\b/i, 'dance'], [/pouring|\brain(s|ing)?\b/i, 'rain'], [/hold your kid/i, 'holdbaby'], [/spin her/i, 'spin'], [/tears|crying|\bcries\b/i, 'cry'], [/laugh/i, 'laugh'],
    [/head on your shoulder|leans (in|on|against)|moves closer|falls asleep/i, 'lean'], [/\bhugs?\b/i, 'hug'], [/steals? (a|your) fr/i, 'fry'], [/flowers|bouquet|tulips|peonies|roses/i, 'flowers'], [/small box/i, 'gift'], [/race you|races you/i, 'race'], [/hits play|plays you/i, 'music'], [/raise your glass|toast|clink/i, 'cheers']];

  // v88: when a night goes late. Still through your eyes (Shine): your place with the lamp going out, and her at the window
  // in what she wore tonight, all of her, dark against the city. Then black, and after that it's morning.
  var ROOM = null;
  function room() {   // your place at night: a window from floor to ceiling
    if (ROOM) return ROOM; ROOM = document.createElement('canvas'); ROOM.width = W; ROOM.height = H; var g = ROOM.getContext('2d'), r = F.rng(91), P = HR.Places.P(g, r), i;
    P.rect(0, 0, W, H, 0x100c1c); P.grad(30, 10, 180, 214, [0x1a1c52, 0x3c3486, 0x8a5a9a, 0xd8887a]); for (i = 0; i < 46; i++) P.rect(30 + r() * 180, 10 + r() * 80, 1, 1, 0xd8d8ff); P.ell(178, 42, 11, 11, 0xf4f0ff); P.glow(178, 42, 44, 0xe8e4ff, 0.3);
    [[0x3a2e70, 92], [0x241c4c, 62]].forEach(function (L) { var x = 26; while (x < 212) { var w = 12 + r() * 16, h = 20 + r() * L[1]; P.rect(x, 224 - h, w, h, L[0]); for (var y = 224 - h + 4; y < 220; y += 6) for (var q = x + 2; q < x + w - 2; q += 4) if (r() < 0.36) P.rect(q, y, 2, 2, r() < 0.3 ? 0xfff0c0 : 0xf0b860); x += w + 1; } });
    P.rect(0, 0, 30, H, 0x100c1c); P.rect(210, 0, 30, H, 0x100c1c); P.rect(0, 0, W, 10, 0x100c1c); [30, 89, 148, 207].forEach(function (x) { P.rect(x, 10, 3, 214, 0x0c0916); }); P.rect(30, 10, 180, 3, 0x0c0916);
    P.rect(0, 224, W, 40, 0x1c1428); P.poly([[30, 224], [210, 224], [236, 264], [4, 264]], 0x3a2a4a); [89, 148].forEach(function (x) { P.poly([[x, 224], [x + 3, 224], [120 + (x + 3 - 120) * 1.3, 264], [120 + (x - 120) * 1.3, 264]], 0x1c1428); });
    for (i = 0; i < 5; i++) { P.rect(12 + i * 6, 6, 4, 218, i % 2 ? 0x3a2c4e : 0x2a2040); P.rect(202 + i * 6, 6, 4, 218, i % 2 ? 0x2a2040 : 0x3a2c4e); } P.rect(6, 4, 228, 3, 0x5a4a6a);
    return ROOM;
  }
  // the morning after: she's asleep on her side with her back to you, drawn with the same shapes, light and outlines as
  // the rest of her (HR.Fig), so she looks like the woman you were out with. Sports bra, the blanket up to her waist.
  var BED = null, BEDCV = null;
  function asleep(P, g, f, t, top) {
    var b = BED || (BED = new F.Buf(W, H)), B = f.B, br = Math.sin(t * 1.3), r = F.rng(f.seed % 997), T = F.ramp(top), S = f.skin, HA = f.dark ? f.hair.map(function (c) { return F.mix(c, 0x9a86a0, 0.13); }) : f.hair, i, x, y, tone = F.tone;
    // the room: morning in the window, a nightstand on the far side
    P.grad(0, 0, W, 142, [0xf2dccc, 0xe8ccc2, 0xd4b2b4]); P.rect(0, 134, W, 12, 0xf0e4dc); P.rect(0, 134, W, 1, 0xc8a8a4);
    P.rect(128, 8, 92, 96, 0xfaf4ec); P.grad(132, 12, 84, 88, [0x9cc8ee, 0xf8dcb8, 0xffc890]); P.rect(172, 12, 3, 88, 0xfaf4ec); P.rect(132, 54, 84, 3, 0xfaf4ec); P.rect(124, 104, 100, 4, 0xe4d4cc); P.glow(174, 62, 100, 0xffe0a0, 0.45);
    for (i = 0; i < 4; i++) { P.rect(110 + i * 5, 4, 5, 116 - i, i % 2 ? 0xeee4ea : 0xdccfda); P.rect(218 + i * 5, 4, 5, 113 + i, i % 2 ? 0xdccfda : 0xeee4ea); }
    P.rect(52, 26, 40, 32, 0x6a4a5a); P.rect(55, 29, 34, 26, 0xd88a6a); P.ell(72, 45, 8, 8, 0xf8e0a0);
    P.rect(4, 116, 46, 34, 0x8a5a44); P.rect(2, 113, 50, 4, 0xa87458); P.rect(8, 122, 38, 1, 0x6a4030); P.rect(25, 126, 4, 2, 0xe0b878); P.rect(17, 98, 4, 15, 0xc89a60); P.rect(12, 111, 14, 2, 0xc89a60); for (i = 0; i < 18; i++) P.rect(12 - i * 0.28, 80 + i, 14 + i * 0.56, 1, i % 6 === 5 ? 0xe8d8c4 : 0xf6ead8); P.rect(36, 104, 7, 9, 0xc4dcea); P.rect(36, 107, 7, 6, 0xa4c8e0);
    // the bed
    P.rect(0, 146, W, 118, 0xdcd6e8); P.rect(0, 146, W, 2, 0xf4f0fa); for (i = 0; i < 9; i++) { var wx = r() * 150, wy = 234 + r() * 28; P.rect(wx, wy, 16 + r() * 34, 1, 0xc6bed8); P.rect(wx + 3, wy + 1, 12, 1, 0xeae6f2); }
    b.clear();
    function put(x, y, R, l) { b.s(x, y, R[tone(l)]); }
    // two pillows: his edge in front, hers under her head
    function pillow(cx, cy, rx, ry, part) { var WP = [0x9a90b4, 0xb8b0cc, 0xd2cce0, 0xe8e4f0, 0xf6f4fa, 0xffffff]; b.part = part; for (var j = -ry; j <= ry; j++) for (var q = -rx; q <= rx; q++) { var a = Math.abs(q / rx), c = Math.abs(j / ry), d = Math.pow(a, 3.2) + Math.pow(c, 2.4); if (d > 1) continue; var dent = Math.exp(-(Math.pow((cx + q - 58) / 34, 2) + Math.pow((cy + j - 222) / 9, 2))); put(cx + q, cy + j, WP, 0.86 - j / ry * 0.26 - Math.pow(d, 3) * 0.2 - dent * 0.42 + Math.sin(q * 0.16 + j * 0.3) * Math.pow(d, 1.5) * 0.12); } }
    pillow(42, 208, 66, 32, 1);
    // her outline lying down: [x, how high she is there]
    var base = 238, dh = clamp(B.hi - 28, -3, 9), dw = clamp(B.wa - 17, -3, 7), ds = B.sh * 0.5;
    var top0 = F.curve([[78, 43], [88, 47 + ds * 0.4], [99, 58 + ds], [108, 61 + ds], [114, 62.5 + ds], [120, 60.5 + ds], [131, 55 + ds * 0.7 + dw * 0.4], [150, 45 + dw * 1.5], [166, 51 + dw + dh * 0.8], [184, 59 + dh * 1.5], [202, 58 + dh * 1.4], [222, 50 + dh], [246, 42 + dh * 0.7]]);
    function topAt(x) { return base - top0(x) - br * 0.9 * clamp(1 - Math.abs(x - 122) / 46, 0, 1); }
    function lit(x, y) { var y0 = topAt(x), h = base - y0, u = clamp((y - y0) / h * 2 - 1, -1, 1), sl = (topAt(x + 2) - topAt(x - 2)) / 4, nz = Math.sqrt(Math.max(0, 1 - u * u * 0.94)); return 0.17 - u * 0.44 + nz * 0.66 - clamp(sl, -1, 1) * 0.10 * (1 - u) / 2; }
    // neck
    b.part = 3; F.limb(b, F.spline([[64, 200, 13], [76, 203, 13], [88, 206, 17], [102, 208, 24]], 14), S, { flat: 0.3, bias: 0.02 }); F.ell(b, 73, 191, 9, 8, S);   // and the corner of her jaw
    // her back
    function bra(x, v) {   // racerback: straps over both shoulders, together between the blades, out to the band
      var c = 0.49, d = Math.abs(v - c); if (x >= 127 && x <= 139) return 1; if (x >= 112 && x < 127) return d < 0.10 + Math.pow((x - 112) / 15, 2.2) * 0.42 ? 1 : 0; if (x < 112) { var u = (112 - x) / 22; return Math.abs(d - 0.035 - Math.pow(u, 1.15) * 0.47) < 0.07 + u * 0.015 ? 1 : 0; } return 0;
    }
    for (x = 84; x < 176; x++) { var y0 = Math.round(topAt(x)), h = base - y0; for (y = y0; y <= base; y++) {
      var v = (y - y0) / h; if (x < 86 + Math.pow(Math.abs(v - 0.42) / 0.58, 1.8) * 15) continue;
      var bow = Math.round((1 - Math.pow(v * 2 - 1, 2)) * 3), xx = x + bow, on = bra(xx, v), l = lit(x, y);
      if (on) { var ed = !bra(xx - 1, v) || !bra(xx + 1, v) || !bra(xx, v - 1.2 / h) || !bra(xx, v + 1.2 / h); b.part = 4; put(x, y, T, ed ? l - 0.34 : xx === 130 ? l - 0.2 : l); }
      else { b.part = 3; var sp = Math.abs(v - 0.50 - Math.sin((x - 90) * 0.03) * 0.03) * h; if (x > 140 && sp < 1.6) l -= 0.20; var bl = Math.abs(Math.hypot((x - 108) / 13, (v - 0.27) / 0.16) - 1); if (x > 108 && bl < 0.10) l -= 0.12; put(x, y, S, l); }
    } }
    // the blanket: over her, and over the bed on your side
    var Q = F.ramp(0x7684c4), WS = [0x9a90b4, 0xb8b0cc, 0xd2cce0, 0xe8e4f0, 0xf6f4fa, 0xffffff]; b.part = 6;
    function hem(y) { var v = (y - topAt(152)) / (base - topAt(152)); return 153 + Math.sin(v * 2.6 + 0.3) * 7 - (v > 1 ? (v - 1) * 26 : 0) + Math.sin(v * 9) * 1.3; }
    for (x = 120; x < W; x++) for (y = Math.round(topAt(x)) - 3; y < H; y++) {
      var e = hem(y); if (x < e) continue; var over = y <= base, L = over ? lit(x, Math.max(y, topAt(x))) : 0.62 + (y - base) * 0.012, k = clamp((x - e) / 50, 0, 1);
      if (!over) L -= Math.exp(-(y - base) / 5) * 0.1; else L = L * 0.52 + 0.34 + clamp((y - base + 12) / 12, 0, 1) * 0.04;
      var fo = Math.sin((x - 150) * 0.085 + (y - 180) * 0.052 + Math.sin(y * 0.05) * 1.2), f2 = Math.sin((x - 150) * 0.15 - (y - 180) * 0.09);
      L += (Math.pow(Math.abs(fo), 3) * (fo > 0 ? 1 : -1) * 0.15 + Math.pow(Math.max(0, f2), 6) * 0.09) * (0.35 + k * 0.65);
      if (x < e + 10) { b.part = 7; put(x, y, WS, (over ? L + 0.14 : L + 0.2) - (x > e + 8 ? 0.3 : 0)); } else { b.part = 6; put(x, y, Q, L); }
    }
    // the back of her head: hair from the crown, an ear, the nape
    var st = f.style, curl = st === 'afro' || st === 'curly', long = st === 'long' || st === 'wavy' || st === 'bangs' || st === 'curtain', hx = 55, hy = 198, TT = [0.24, 0.42, 0.62, 0.88, 1.04], hmax = f.dark ? 4 : 5;
    function hair(x, y, l) { b.s(x, y, HA[Math.min(hmax, tone(l, TT))]); }
    function lock(pts, seed, part) { b.part = part || 9; F.limb(b, F.spline(pts, 16), function (tt, u, x, y) { var l = 0.72 - u * u * 0.26 + (F.n1(Math.round(u * 4) * 3.7 + seed * 11) - 0.5) * 0.30 - tt * 0.12; return [0, 0, 0, 0, 0, 0].fill(HA[Math.min(hmax, tone(l, TT))]); }); }
    function mass(pts) { b.part = 10; F.limb(b, F.spline(pts, 18), function (tt, u, x, y) { return [0, 0, 0, 0, 0, 0].fill(HA[Math.min(hmax, tone(0.72 - u * u * 0.24 - (y - hy) * 0.003 + (F.n1(Math.round(u * 9) * 2.9 + f.seed % 40) - 0.5) * 0.30 + Math.sin(tt * 7 + u * 2) * 0.05, TT))]); }); }
    function skull(rx, ry) { b.part = 10; for (var j = -ry; j <= ry; j++) for (var q = -rx; q <= rx; q++) { var d = q * q / rx / rx + j * j / ry / ry; if (d > 1) continue; var cx = q + rx * 0.62, cy = j + 3, an = Math.atan2(cy, cx), rr = Math.hypot(cx, cy); hair(hx + q, hy + j, 0.74 - j / ry * 0.20 - d * d * 0.30 + (F.n1(Math.round(an * 13) * 2.3 + f.seed % 50) - 0.5) * 0.30 + Math.exp(-Math.pow((rr - rx * 0.75) / 5, 2)) * 0.12); } }
    function puff(cx, cy, rx, ry, n, part) { b.part = part || 10; var q = F.rng(f.seed % 613 + n), L = [], j; for (j = 0; j < n; j++) { var a = q() * 6.283, d = Math.sqrt(q()); L.push([cx + Math.cos(a) * d * rx, cy + Math.sin(a) * d * ry, d]); } F.ell(b, cx, cy, rx, ry, HA[1]); L.sort(function (m, n) { return n[2] - m[2]; }); L.forEach(function (c) { var R = 3.6 + q() * 1.6, bs = 0.60 - (c[1] - cy) / ry * 0.18; for (var j = -5; j <= 5; j++) for (var i = -5; i <= 5; i++) { var d = (i * i + j * j) / R / R; if (d <= 1) hair(c[0] + i, c[1] + j, bs - (i + j) / R * 0.17 - d * 0.22); } }); }
    if (curl) { if (st === 'curly') puff(58, 220, 25, 14, 70, 9); puff(hx - 4, hy - 1, st === 'afro' ? 35 : 30, st === 'afro' ? 32 : 27, 170); }
    else {
      if (long) {
        var wv = st === 'wavy' ? 5 : 0; mass([[hx - 3, hy + 4, 20], [hx - 7, hy + 20, 18], [hx - 3 + wv, hy + 33, 13], [hx + 12 - wv, hy + 43, 7], [hx + 30, hy + 45, 1.5]]);
        for (i = 0; i < 3; i++) lock([[hx - 14 + i * 9, hy + 18, 6], [hx - 18 + i * 12 - wv, hy + 33, 4.6], [hx - 10 + i * 15 + wv, hy + 44 + (i % 2) * 2, 1.2]], i, 9);
      }
      if (st === 'bob') mass([[hx, hy + 6, 19], [hx + 6, hy + 16, 15], [hx + 14, hy + 24, 7], [hx + 20, hy + 27, 2]]);
      mass([[hx - 1, hy - 1, 23], [hx + 7, hy + 1, 20], [hx + 15, hy + 5, 13], [hx + 21, hy + 8, 6]]); skull(25, 23);
      if (st === 'braids') for (i = 0; i < 8; i++) { var q = F.spline([[hx - 12 + i * 4, hy + 12, 3.2], [hx - 14 + i * 4.2, hy + 27, 3.2], [hx - 4 + i * 4.6, hy + 40 - i * 0.6, 3], [hx + 14 + i * 3.4, hy + 47 - i * 1.5, 2.2]], 14); for (var z = 0; z < q.length; z++) { b.part = 11 + i; F.ell(b, q[z][0], q[z][1], q[z][2], q[z][2] * 0.8, [HA[0], HA[0], HA[1], HA[2], HA[3], HA[4]]); b.on(q[z][0] - 2, q[z][1] + 1.6, HA[0]); b.on(q[z][0] + 2, q[z][1] + 1.6, HA[0]); } }
      if (st === 'pony') { lock([[hx - 2, hy + 4, 5], [hx - 6, hy + 20, 9], [hx - 2, hy + 34, 8], [hx + 14, hy + 44, 2]], 3, 12); lock([[hx + 1, hy + 6, 4], [hx + 3, hy + 22, 7], [hx + 10, hy + 34, 5], [hx + 26, hy + 41, 1.4]], 5, 12); b.part = 13; F.ell(b, hx - 2, hy + 4, 5, 3.4, T); }
      function knot(cx, cy, R) { b.part = 14; for (var j = -R; j <= R; j++) for (var i = -R; i <= R; i++) { var d = (i * i + j * j) / R / R; if (d > 1) continue; var a = Math.atan2(j, i), rr = Math.sqrt(d); hair(cx + i, cy + j, 0.80 - j / R * 0.18 - d * 0.20 + Math.sin(rr * 9 - a * 2) * 0.2); } }
      if (st === 'bun' || st === 'updo') knot(hx - 22, hy - 11, 13); if (st === 'buns2') { knot(hx - 21, hy - 16, 10); knot(hx - 24, hy + 9, 10); }
    }
    if (st !== 'afro') { b.part = 15; F.ell(b, hx + 21, hy - 9, 3.6, 5, S, { bias: 0.04 }); F.ell(b, hx + 20.5, hy - 9, 1.2, 2.6, S[1]); b.s(hx + 23, hy - 5, 0xf4d890); b.s(hx + 23, hy - 4, 0xf4d890); }
    b.finish();
    BEDCV = b.canvas(BEDCV || undefined); g.drawImage(BEDCV, 0, 0);
    for (y = 0; y < 5; y++) for (x = 96; x < hem(base + 2 + y) - 1; x++) { g.fillStyle = 'rgba(70,52,104,' + (0.42 - y * 0.08) + ')'; if (b.g(x, base + 2 + y) === -1) g.fillRect(x, base + 2 + y, 1, 1); }   // where she meets the mattress
    g.fillStyle = 'rgba(255,220,160,0.10)'; for (i = 0; i < 60; i++) g.fillRect(150 - i, 148 + i * 2, 70, 2);   // sun across the bed
  }
  function mount(host, o) {
    o = o || {}; if (!o.her || !o.her.f) return null;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.className = 'dpov'; host.appendChild(cv);
    var g = cv.getContext('2d'); g.imageSmoothingEnabled = false; var P = HR.Places.P(g), seed = F.hash((o.her.name || '') + o.v + (o.seed || '')), rnd = F.rng(seed);
    var f = o.her.f, lay = LAY[o.v] || 's', O = o.her.outfit || F.outfit(f, o.k === 'wedding' ? 'chapel' : o.v, o.seed), FW = 200, FH = lay === 't' ? 184 : lay === 'bed' || lay === 'phone' ? 190 : 250, FC = 58;
    var buf = new F.Buf(FW, FH), fcv = document.createElement('canvas'), full = null, fullCv = null, buf2 = o.second ? new F.Buf(FW, 250) : null, cv2 = o.second ? document.createElement('canvas') : null;
    var style = (O.dressy >= 3 && (f.style === 'long' || f.style === 'wavy') && f.seed % 5 < 2) ? 'updo' : f.style;
    var ml = (o.me && o.me.look) || {}, SK = (HR.Sprites && HR.Sprites.SKINS) || ['#f6d3b3', '#e6b48c', '#c98d5f', '#a1683f', '#78482b', '#4f2e1c'], mySk = F.ramp(SK[clamp(ml.skin | 0, 0, 5)], 'skin'), cas = ml.casual || {}, dressy = O.dressy >= 2, slv = dressy ? 0x1c1b28 : cas.sleeve || (cas.top === 'hoodie' || cas.top === 'jacket' || cas.top === 'coat' ? cas.tee || '#2a2a34' : null), mySl = slv != null ? F.ramp(slv) : null, cuff = dressy ? F.ramp(0xf4f0ea) : null;
    var hbuf = new F.Buf(W, 150), hcv = document.createElement('canvas'), HY = H - 150;
    var base = Object.assign({}, F.REST, lay === 't' ? TABLE : lay === 's' ? (seed % 2 || f.lk.sure ? STAND : STAND2) : TABLE, { smile: 0.6 }, f.lk.sure ? { smirk: 0.35, hip: lay === 's' ? 7 : 0 } : null), C = Object.assign({}, base), C2 = Object.assign({}, F.REST, STAND2, { hip: 4 });
    var Z = { t: 0, mood: 'smile', moodT: 0, talk: 0, act: null, actT: 0, next: 1.6 + rnd() * 2, blink: 1 + rnd() * 3, enter: o.k === 'phone' || lay === 'phone' || lay === 'bed' || o.enter === false ? 1 : 0, gone: 0, zoom: 0, zoomT: 0, beats: [], hold: 0, holdT: 0, food: 0, wine: lay === 't' && o.v !== 'kitchen' && o.v !== 'family' && o.v !== 'cafe', check: 0, card: 0, cash: 0, ring: 0, ringOn: o.ring ? 1 : 0, gift: 0, flowers: 0, baby: lay === 'bed' ? 1 : 0, mine: 0, tear: 0, blush: 0, shake: 0, pops: [], drops: [], waiter: { x: 300, tray: null, jump: 0 }, flash: 0, pink: 0, eyes: 0, me: { L: [66, 104], R: [174, 104], gL: 'rest', gR: 'rest' }, mood2: 'flat', act2: 'cross', talk2: 0, both: !!o.second && o.second.now !== false, in2: 0 };
    var acc = 0;

    function on(k) { for (var i = Z.beats.length - 1; i >= 0; i--) if (Z.beats[i].k === k) { var u = (Z.t - Z.beats[i].t) / Z.beats[i].d; return u <= 1 ? u : -1; } return -1; }
    function act(n) { if (!ACT[n]) return; Z.act = n; Z.actT = 0; Z.next = Z.t + ACT[n].d + 1.4 + rnd() * 2.6; }
    function mood(m, t) { Z.mood = MOOD[m] ? m : 'smile'; Z.moodT = t || 0; }
    function burst(x, y, n, kind, c) { for (var i = 0; i < n; i++) Z.pops.push({ x: x + (rnd() - 0.5) * 26, y: y + (rnd() - 0.5) * 12, vx: (rnd() - 0.5) * 34, vy: -12 - rnd() * 26, t: 0, life: 1 + rnd() * 0.9, kind: kind || 'heart', c: c }); }
    function beat(k) {
      if (k === 'dark' || k === 'asleep' || k === 'morning') { Z.cut = k; Z.cutT = 0; Z.beats = []; Z.pops = []; Z.holdT = 0; Z.pink = Z.eyes = 0; act(null); Z.act = null; mood('fond'); return; }
      if (DUR[k] == null) { if (ACT[k]) act(k); return; }
      var last = Z.beats[Z.beats.length - 1]; if (last && last.k === k && Z.t - last.t < 1) return;
      Z.beats.push({ k: k, t: Z.t, d: DUR[k] });
      var letgo = { cheers: 1, tip: 1, pay: 1, selfie: 1, storm: 1, leave: 1, release: 1, ring: 1, flowers: 1, dance: 1, hug: 1, race: 1 }; if (letgo[k]) Z.holdT = 0;
      if (k === 'hand') { Z.holdT = 1; mood('fond'); } else if (k === 'waiter' || k === 'food') Z.waiter.tray = k === 'food' || !Z.food ? 'food' : null; else if (k === 'wine') Z.waiter.tray = 'wine'; else if (k === 'check') Z.waiter.tray = 'check'; else if (k === 'tip') Z.waiter.tray = null;
      else if (k === 'cheers') act('toast'); else if (k === 'laugh') { act(rnd() < 0.5 ? 'laugh' : 'giggle'); if (Z.mood === 'flat' || Z.mood === 'calm') mood('smile'); } else if (k === 'cry') { Z.tear = 4; mood('moved'); act('wipe'); } else if (k === 'blush') { Z.blush = 3; act('tuck'); }
      else if (k === 'kiss' || k === 'lean' || k === 'hug') { act(null); Z.act = null; Z.next = Z.t + 4; if (k !== 'kiss') mood('fond'); } else if (k === 'paps') { Z.flash = 2.4; act('look'); } else if (k === 'herphone') act('phone'); else if (k === 'selfie') act('selfie'); else if (k === 'dance') act('dance'); else if (k === 'slow') { act('slow'); mood('fond'); }
      else if (k === 'ring') { act('gasp'); mood('shock'); Z.ring = 0.001; } else if (k === 'ringon') { Z.ringOn = 1; mood('moved'); Z.tear = 3; act('heart'); burst(120, 150, 12, 'star', '#fff4c0'); Z.ring = 0; } else if (k === 'gift') { Z.gift = 0.001; } else if (k === 'flowers') { Z.flowers = 0.001; mood('moved', 3); act('gasp'); } else if (k === 'baby') Z.baby = 1; else if (k === 'holdbaby') { Z.mine = 0.001; mood('moved'); }
      else if (k === 'mad') { mood('mad'); act('cross'); Z.shake = 0.4; } else if (k === 'storm') { mood('mad'); Z.gone = 0.001; Z.act = null; } else if (k === 'leave') Z.gone = 0.001; else if (k === 'arrive') Z.enter = 0; else if (k === 'fry') act('eat'); else if (k === 'spin') { mood('laugh', 2); }
      else if (k === 'splash') { act('gasp'); mood('laugh', 2); }
    }

    // ---------------------------------------------------------------- the clock
    function tick(dt) {
      Z.t += dt; var t = Z.t, me = Z.me; if (Z.cut) Z.cutT += dt;
      Z.talk = Math.max(0, Z.talk - dt); Z.talk2 = Math.max(0, Z.talk2 - dt); Z.tear = Math.max(0, Z.tear - dt); Z.blush = Math.max(0, Z.blush - dt); Z.shake = Math.max(0, Z.shake - dt); Z.flash = Math.max(0, Z.flash - dt);
      if (Z.moodT > 0) { Z.moodT -= dt; if (Z.moodT <= 0) Z.mood = 'smile'; }
      if (Z.enter < 1) Z.enter = Math.min(1, Z.enter + dt / 2.6); if (Z.gone) Z.gone = Math.min(1, Z.gone + dt / 1.6); if (Z.both) Z.in2 = Math.min(1, Z.in2 + dt / 1.2); else if (Z.in2 > 0) Z.in2 = Math.max(0, Z.in2 - dt / 1.2);
      Z.blink -= dt; if (Z.blink < -0.13) Z.blink = 1.6 + rnd() * 3.4;
      if (Z.act) { Z.actT += dt; if (Z.actT > ACT[Z.act].d) Z.act = null; }
      if (!Z.act && t > Z.next && Z.enter >= 1 && Z.talk <= 0 && !Z.ring) { var a = PM[Z.mood] || PM.smile, n = a[Math.floor(rnd() * a.length)]; if (n === 'sip' && !(Z.wine && lay === 't')) n = 'look2'; if (n && !(Z.holdT && ACT[n].p.hRx != null)) act(n); else Z.next = t + 2; }
      // the pose she is easing into
      var T = Object.assign({}, base, MOOD[Z.mood]), A = Z.act ? ACT[Z.act] : null;
      if (Z.mood === 'mad' && lay !== 'phone' && !A) Object.assign(T, ACT.cross.p, MOOD.mad);
      if (A) { var AP = Object.assign({}, A.p); if (lay === 's' && A === ACT.leanin) delete AP.hLy; Object.assign(T, AP); if (Z.mood === 'mad' || Z.mood === 'sad') { T.smile = Math.min(T.smile, MOOD[Z.mood].smile); T.browA = MOOD[Z.mood].browA; } }
      if (A && A.wob) { T.shrug += Math.abs(Math.sin(t * 13)) * 0.8; T.nod += Math.sin(t * 13) * 1.2; }
      if (A && A.wave) T.aR += Math.sin(t * 13) * 0.35; if (A && A.nodd) T.nod += Math.sin(t * 11) * 3; if (A && A.shake) T.turn = Math.sin(t * 12) * 0.9; if (A && A.flip) T.hairX = Math.sin(Z.actT * 5) * 2.4;
      if (A && A.dance) { T.hip = Math.sin(t * 6) * 8; T.lean = -Math.sin(t * 6) * 4; T.hRy += Math.sin(t * 6) * 10; T.hLy += Math.cos(t * 6) * 10; T.tilt = Math.sin(t * 6) * 3; T.hairX = -Math.cos(t * 6) * 1.6; }
      if (A && A.slow) { T.lean = Math.sin(t * 1.8) * 4; T.hip = Math.sin(t * 1.8 + 0.6) * 5; }
      if (Z.hold > 0.02 && lay === 't') { T.hRx = lerp(T.hRx, 16, 1); T.hRy = 106; T.kR = 0; T.frontR = 0; T.gR = 'soft'; } else if (Z.hold > 0.02 && lay !== 'phone') { T.hRx = 34; T.hRy = 104; T.kR = 0; T.frontR = 0; T.gR = 'cup'; T.aR = 1.2; }
      if (Z.baby && lay === 'bed' && !Z.mine) Object.assign(T, { hLx: 6, hLy: 82, hRx: -8, hRy: 86, fL: 0.8, fR: 0.8, aL: -0.1, aR: 3.1, gL: 'cup', gR: 'cup', gy: 0.9, nod: 2, frontL: 0, frontR: 0, kL: 0, kR: 0 });
      if (Z.ring) { T.open = 1.25; }
      var ku = on('kiss'); if (ku >= 0) { T.open = 0; T.smile = 0.3; T.pout = 1; T.tilt = 3; T.mouth = 0; T.blush = 1; }
      Z.zoomT = ku >= 0 && ku < 0.8 ? 0.95 : on('lean') >= 0 && on('lean') < 0.85 ? 0.42 : on('hug') >= 0 && on('hug') < 0.8 ? 0.6 : A && A.zoom ? A.zoom : 0; Z.zoom += (Z.zoomT - Z.zoom) * Math.min(1, dt * 3.4);
      var r8 = Math.min(1, dt * (A && (A.dance || A.wave || A.wob || A.nodd || A.shake) ? 14 : 7));
      for (var k in T) { if (typeof T[k] === 'number') { C[k] = C[k] == null || typeof C[k] !== 'number' ? T[k] : C[k] + (T[k] - C[k]) * (k === 'open' || k === 'mouth' ? Math.min(1, dt * 16) : r8); } }
      C.frontL = T.frontL || (C.kL > 0.3 ? 1 : 0); C.frontR = T.frontR || (C.kR > 0.3 ? 1 : 0); if (C.kL <= 0.02) C.kL = 0; if (C.kR <= 0.02) C.kR = 0;
      if (Math.abs(C.hLy - T.hLy) + Math.abs(C.hLx - T.hLx) < 24) C.gL = T.gL; if (Math.abs(C.hRy - T.hRy) + Math.abs(C.hRx - T.hRx) < 24) C.gR = T.gR;
      C.breath = 0.5 + 0.5 * Math.sin(t * 2.1); C.hairX += (Math.sin(t * 1.1) * 0.3 - C.hairX) * (A && (A.flip || A.dance) ? 0 : 0.2);
      Z.D = Object.assign({}, C); if (Z.blink < 0 && Z.D.open > 0.3) Z.D.open = 0; if (Z.talk > 0) { var m = Math.abs(Math.sin(t * 11)) * Math.abs(Math.sin(t * 4.3 + 1)); Z.D.mouth = 0.14 + m * 0.7; Z.D.nod += Math.sin(t * 5) * 0.5; if (Z.D.smile > 0.8) Z.D.smile = 0.8; } if (Z.tear > 0) Z.D.tear = Z.tear; if (Z.blush > 0) Z.D.blush = 1;
      // the other woman
      if (o.second) { var T2 = Object.assign({}, F.REST, STAND2, { hip: 4 }, MOOD[Z.mood2] || MOOD.flat, Z.act2 ? ACT[Z.act2].p : null, MOOD[Z.mood2] || {}); for (k in T2) if (typeof T2[k] === 'number') C2[k] = (C2[k] == null ? T2[k] : C2[k]) + (T2[k] - (C2[k] == null ? T2[k] : C2[k])) * r8; C2.gL = T2.gL || 'rest'; C2.gR = T2.gR || 'rest'; C2.frontL = T2.frontL || 0; C2.frontR = T2.frontR || 0; C2.breath = 0.5 + 0.5 * Math.sin(t * 1.9 + 2); Z.D2 = Object.assign({}, C2); if ((t * 0.31 + 0.4) % 1 < 0.04) Z.D2.open = 0; if (Z.talk2 > 0) Z.D2.mouth = 0.2 + Math.abs(Math.sin(t * 11)) * 0.6; }
      // your hands
      Z.hold += ((Z.holdT ? 1 : 0) - Z.hold) * Math.min(1, dt * 3.2); if (Z.hold > 0.9 && !Z.hp) { Z.hp = 1; burst(150, 176, 5, 'heart', '#ff7ab8'); } if (Z.hold < 0.4) Z.hp = 0;
      var L = [66, 104], R = [174, 104], gL = 'rest', gR = 'rest'; if (lay !== 't') { L = [40, 128]; R = [200, 128]; }
      if (lay === 'phone') { R = [196, 74]; gR = 'hold'; L = [30, 170]; }
      if (Z.holdT) { R = lay === 't' ? [156, 62] : [166, 92]; gR = 'soft'; }
      var c = on('cheers'); if (c >= 0) { var cu = bell(c); R = [lerp(R[0], 166, cu), lerp(R[1], 12, cu)]; gR = 'hold'; if (c > 0.42 && !Z.ck) { Z.ck = 1; burst(150, 96, 7, 'star', '#fff4c0'); try { if (HR.Sfx && HR.Sfx.play) HR.Sfx.play('coin'); } catch (e) { /* no sound */ } } } else Z.ck = 0;
      var tp = on('tip'), py = on('pay'), ph = on('myphone'), sf = on('selfie'), dn = Math.max(on('dance'), on('slow')), hg = on('hug'), sp = on('spin');
      if (tp >= 0) { R = [lerp(R[0], 170, bell(tp * 1.6)), lerp(R[1], 40, bell(tp * 1.6))]; gR = 'pinch'; if (tp > 0.3) Z.cash = 1; if (tp > 0.42 && !Z.waiter.bang) { Z.waiter.bang = 1; Z.waiter.jump = 1; burst(196, 60, 8, 'cash'); } }
      if (py >= 0) { R = [lerp(R[0], 158, bell(py)), lerp(R[1], 62, bell(py))]; gR = 'pinch'; if (py > 0.45) Z.card = 1; }
      if (ph >= 0) { L = [lerp(L[0], 70, bell(ph)), lerp(L[1], 62, bell(ph))]; gL = 'hold'; } if (sf >= 0) { R = [lerp(R[0], 206, bell(sf)), lerp(R[1], 10, bell(sf))]; gR = 'hold'; if (sf > 0.5 && !Z.sn) { Z.sn = 1; Z.flash = 0.25; } } else Z.sn = 0;
      if (dn >= 0 || sp >= 0) { var dk = bell(Math.max(dn, sp)); L = [lerp(L[0], 78, dk), lerp(L[1], 96, dk)]; R = [lerp(R[0], 162, dk), lerp(R[1], 96, dk)]; gL = gR = 'cup'; }
      if (hg >= 0) { L = [lerp(L[0], 66, bell(hg)), lerp(L[1], 60, bell(hg))]; R = [lerp(R[0], 174, bell(hg)), lerp(R[1], 60, bell(hg))]; gL = gR = 'flat'; }
      if (Z.ring) { Z.ring = Math.min(1, Z.ring + dt / 0.8); L = [lerp(L[0], 104, ease(Z.ring)), lerp(L[1], 78, ease(Z.ring))]; R = [lerp(R[0], 136, ease(Z.ring)), lerp(R[1], 78, ease(Z.ring))]; gL = gR = 'cup'; }
      if (on('ringon') >= 0) { R = [150, 50]; gR = 'pinch'; } if (Z.gift) Z.gift = Math.min(1, Z.gift + dt); if (Z.flowers) { Z.flowers = Math.min(1, Z.flowers + dt); if (on('flowers') >= 0 && on('flowers') < 0.6) { R = [150, 70]; gR = 'hold'; } }
      if (Z.mine) { Z.mine = Math.min(1, Z.mine + dt); L = [96, 92]; R = [146, 92]; gL = gR = 'cup'; }
      var idle = Math.sin(t * 0.9) * 1.2; if (Z.tapMe > 0) { Z.tapMe -= dt; R = [R[0] + Math.sin(t * 9) * 2, R[1] - 9]; gR = 'open'; }
      ['L', 'R'].forEach(function (s) { var q = s === 'L' ? L : R; me[s][0] += (q[0] - me[s][0]) * Math.min(1, dt * 6); me[s][1] += (q[1] + idle - me[s][1]) * Math.min(1, dt * 6); }); me.gL = gL; me.gR = gR;
      // the waiter
      var w = Z.waiter, wu = Math.max(on('waiter'), on('food'), on('wine'), on('check'), on('tip')); w.x += ((wu >= 0 && wu < 0.76 ? 200 : 310) - w.x) * Math.min(1, dt * 3.6); w.jump = Math.max(0, w.jump - dt * 2); if (wu > 0.42 && w.tray) { if (w.tray === 'food') Z.food = 1; if (w.tray === 'check') Z.check = 1; if (w.tray === 'wine') Z.wine = true; w.tray = null; } if (wu < 0) w.bang = 0;
      // the air
      Z.pink = ku >= 0 ? Math.sin(ku * Math.PI) : hg >= 0 ? Math.sin(hg * Math.PI) * 0.5 : 0; Z.eyes = ku > 0.34 && ku < 0.74 ? Math.min(1, (ku - 0.34) * 9, (0.74 - ku) * 9) : 0; if (ku > 0.5 && !Z.kp) { Z.kp = 1; burst(120, 120, 10, 'heart', '#ff5aa8'); } if (ku < 0) Z.kp = 0;
      if ((on('music') >= 0 || dn >= 0) && rnd() < dt * 3) Z.pops.push({ x: 30 + rnd() * 180, y: 90, vx: (rnd() - 0.5) * 12, vy: -18, t: 0, life: 1.7, kind: 'note' });
      if (on('rain') >= 0) for (k = 0; k < 4; k++) Z.drops.push({ x: rnd() * 290, y: -6, v: 260 + rnd() * 120 });
      Z.pops = Z.pops.filter(function (q) { q.t += dt; return q.t < q.life; }); Z.drops = Z.drops.filter(function (q) { q.y += q.v * dt; q.x -= q.v * dt * 0.2; return q.y < H; });
    }

    // ---------------------------------------------------------------- the picture
    function prop(b, at) {   // what she's holding, drawn behind her fingers
      var A = Z.act && ACT[Z.act]; if (!A || !A.hold || C.kR < 0.55) return; var s = Math.max(0.0, C.kR), x = at.ox + at.cx(Math.min(C.hRy, 60)) + C.hRx - 7 * s, y = at.oy + C.hRy - 8; b.part = 110;
      if (A.hold === 'glass') { var gx = x - 1, gy = y - 2; for (var i = 0; i < 13; i++) b.s(gx, gy + i, 0xdcecf4); F.ell(b, gx, gy - 5, 5, 6, [0xb8d0dc, 0xb8d0dc, 0xcfe4ee, 0xcfe4ee, 0xffffff, 0xffffff]); F.ell(b, gx, gy - 3, 4, 3.4, [0x5a0c20, 0x5a0c20, 0x7a1830, 0x8a1c38, 0xa82848, 0xd85a70]); for (i = -3; i < 4; i++) b.s(gx + i, gy + 13, 0xcfe4ee); }
      else if (A.hold === 'fork') { for (i = 0; i < 14; i++) b.s(x + 3 - i * 0.5, y + 4 - i * 0.8, 0xd8dce8); b.s(x - 5, y - 8, 0xd8dce8); b.s(x - 3, y - 9, 0xd8dce8); }
      else if (A.hold === 'mic') { for (i = 0; i < 11; i++) for (var mx = -1; mx < 2; mx++) b.s(x + 3 + mx - i * 0.2, y + 4 + i, 0x22222c); F.ell(b, x + 3, y + 1, 3, 3.4, [0x5a5a6a, 0x6a6a7a, 0x8a8a9a, 0xa8a8b8, 0xc8c8d8, 0xe8e8f4]); }
      else if (A.hold === 'phone') { var c = at.ox + at.cx(60); for (var yy = 0; yy < 28; yy++) for (var xx = -8; xx <= 8; xx++) b.s(c + xx, at.oy + 40 + yy, yy < 1 || yy > 26 || Math.abs(xx) > 7 ? 0x3a3a48 : 0x1a1a24); F.ell(b, c - 4, at.oy + 45, 2, 2, 0x5a5a6a); }
    }
    function fx() { return lay === 't' ? { cy: 72, s: 1 } : lay === 'bed' ? { cy: 84, s: 1 } : lay === 'phone' ? { cy: 98, s: 1 } : lay === 'sit' ? { cy: 92, s: 1 } : { cy: 70, s: 1 }; }
    function herAt() { var L = fx(); return { x: 120 + (Z.in2 > 0 ? lerp(0, -54, ease(Z.in2)) : 0), y: L.cy }; }
    function drawHer(walk) {
      var at = herAt(), z = 1 + Z.zoom, sh = Z.shake > 0 ? Math.sin(Z.t * 50) * 1.5 : 0;
      if (walk != null) {   // the whole of her, crossing the room
        if (!full) { full = new F.Buf(220, 366); fullCv = document.createElement('canvas'); }
        var st = Math.sin(Z.t * 7.5), D = Object.assign({}, F.REST, { step: st, hip: st * (f.lk.sure ? 6.5 : 4.5), lean: -st * 1.2, smile: Z.gone ? -0.4 : 0.6, open: 0.95, hLx: -31 - st * 3, hLy: 112 - Math.abs(st) * 3, hRx: 31 - st * 3, hRy: 112, hairX: Math.cos(Z.t * 7.5) * 0.9, aL: 1.6 + st * 0.2, aR: 1.5 + st * 0.2, tilt: st });
        if (Z.gone) Object.assign(D, { browA: 1 }); F.render(f, D, { buf: full, into: fullCv, w: 220, h: 366, cx: 110, cy: 62, outfit: O, style: style, veil: o.v === 'chapel', ring: Z.ringOn });
        var s = walk.s, w = Math.round(220 * s), h = Math.round(366 * s); g.imageSmoothingEnabled = s < 0.98; g.globalAlpha = walk.a; g.drawImage(fullCv, Math.round(walk.x - w / 2), Math.round(walk.y - h + 8 * s), w, h); g.globalAlpha = 1; g.imageSmoothingEnabled = false; return;
      }
      F.render(f, Z.D || C, { buf: buf, into: fcv, w: FW, h: FH, cx: FW / 2, cy: FC, outfit: O, style: style, legs: lay === 's', prop: prop, ring: Z.ringOn, veil: o.v === 'chapel' });
      var X = at.x - FW / 2 * z + sh, Y = at.y - (FC - 20) * z - 20 + Z.zoom * 22 + (on('spin') >= 0 ? -bell(on('spin')) * 26 : 0); g.drawImage(fcv, Math.round(X), Math.round(Y), Math.round(FW * z), Math.round(FH * z));
    }
    function cutaway(t) {   // 'dark', 'asleep', then 'morning'
      var a = clamp(Z.cutT / 0.7, 0, 1);
      if (Z.cut === 'dark') {
        var lamp = clamp(1 - (Z.cutT - 1.5) / 0.25, 0, 1), out = clamp((Z.cutT - 5) / 1.2, 0, 1), sw = Math.sin(t * 1.1);
        g.drawImage(room(), 0, 0); if (!Z.nt) { Z.nt = document.createElement('canvas'); Z.ntB = new F.Buf(220, 366); Z.ntO = O.big ? F.dress('turtle', f.lk.tc || '#8a1a2c', 0x1d1c2b) : O; }
        F.render(f, Object.assign({}, F.REST, STAND, { hip: 5 + sw * 1.5, lean: sw * 0.8, tilt: 3 + sw, smile: 0.6, open: 0.8, breath: C.breath, hairX: sw * 0.5 }), { buf: Z.ntB, into: Z.nt, w: 220, h: 366, cx: 110, cy: 62, outfit: Z.ntO, style: style, ring: Z.ringOn });
        var ng = Z.nt.getContext('2d'); ng.save(); ng.globalCompositeOperation = 'source-atop'; ng.fillStyle = 'rgba(14,8,26,' + (0.985 - lamp * 0.585) + ')'; ng.fillRect(0, 0, 220, 366); ng.restore();
        P.ell(120, 250, 40, 5, 0x120c1e); g.imageSmoothingEnabled = true; g.drawImage(Z.nt, 120 - 110 * 0.69, 250 - 338 * 0.69, 220 * 0.69, 366 * 0.69); g.imageSmoothingEnabled = false;
        if (lamp > 0) { g.globalAlpha = lamp; P.glow(6, 150, 150, 0xffb860, 0.5); g.globalAlpha = 1; } if (out > 0) { g.fillStyle = 'rgba(6,4,12,' + out + ')'; g.fillRect(-4, 0, W + 8, H); }
      }
      else if (Z.cut === 'asleep') asleep(P, g, f, t, [0x3a3a4c, 0x4a5c9a, 0xc05070, 0x2f7a6a][f.seed % 4]);
      else {
        HR.Places.draw(g, 'kitchen', t, 0, 0); P.glow(120, 40, 150, 0xffe0a0, 0.28); if (!Z.amO) Z.amO = F.dress(['sweater', 'hoodie'][f.seed % 2], ['#e8d8c0', '#c8b0d8', '#b8d0c0'][f.seed % 3], 0x3a4a68);
        var D = Object.assign({}, F.REST, STAND2, { smile: C.smile, mouth: (Z.D || C).mouth, open: (Z.D || C).open, blush: 0.25, nod: C.nod, tilt: C.tilt, breath: C.breath, hairX: C.hairX, hip: Math.sin(t * 1.2) * 3 - 2 });
        if (!Z.am) { Z.am = new F.Buf(FW, 250); Z.amC = document.createElement('canvas'); } F.render(f, D, { buf: Z.am, into: Z.amC, w: FW, h: 250, cx: FW / 2, cy: FC, outfit: Z.amO, style: f.style, legs: true, ring: Z.ringOn }); g.drawImage(Z.amC, 120 - FW / 2, 14);
      }
      if (a < 1) { g.fillStyle = 'rgba(6,4,12,' + (1 - a) + ')'; g.fillRect(-4, 0, W + 8, H); } air();
    }
    function draw() {
      if (Z.cut) { g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; cutaway(Z.t); return; }
      var t = Z.t, dx = Z.shake > 0 ? Math.round(Math.sin(t * 60) * 1.5) : 0; g.setTransform(1, 0, 0, 1, dx, 0); g.imageSmoothingEnabled = false;
      var sp = on('spin'), pan = sp >= 0 ? Math.sin(sp * Math.PI * 4) * 60 : 0, walking = Z.enter < 1 && lay !== 'phone' && lay !== 'bed', wu = walking ? Z.enter : 0, bz = 1 + Z.zoom * 0.18;
      if (lay === 'phone') { g.fillStyle = '#0c0a16'; g.fillRect(-4, 0, W + 8, H); P.rect(34, 6, 172, 254, 0x08080c); P.rect(38, 10, 164, 246, 0x1a1428); g.save(); g.beginPath(); g.rect(38, 10, 164, 246); g.clip(); HR.Places.draw(g, o.place || 'home', t, 0, 0); g.fillStyle = 'rgba(16,10,30,0.25)'; g.fillRect(0, 0, W, H); drawHer(); g.restore(); P.rect(100, 14, 40, 7, 0x08080c); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(38, 236, 164, 20); P.ell(120, 246, 7, 7, 0xe03a4a); P.ell(96, 246, 6, 6, 0x4a4660); P.ell(144, 246, 6, 6, 0x4a4660); }
      else {
        HR.Places.draw(g, o.v, t, -(W * (bz - 1)) / 2 + pan, -20 * (bz - 1), bz); if (pan) HR.Places.draw(g, o.v, t, pan > 0 ? pan - W : pan + W, 0);
        g.fillStyle = 'rgba(12,8,28,' + (0.16 + Z.zoom * 0.12) + ')'; g.fillRect(-4, 0, W + 8, H);
        if (o.v === 'family') folks();
        waiter();
        if (walking) { var e = ease(wu), s = lerp(0.36, lay === 't' ? 0.84 : 0.96, e), sway = Math.sin(t * 7.5) * 1.5; if (wu < 0.93 || lay !== 't') drawHer({ x: lerp(168, 120, e) + sway, y: lerp(196, lay === 't' ? 330 : 372, e), s: s, a: clamp(wu * 8, 0, 1) }); }
        else if (Z.gone) { var ge = ease(Z.gone); if (Z.gone < 1) drawHer({ x: lerp(herAt().x, 268, ge) + Math.sin(t * 9) * 2, y: lerp(lay === 't' ? 300 : 356, 268, ge), s: lerp(0.9, 0.62, ge), a: 1 }); }
        else { if (lay === 'bed') bed(0); drawHer(); if (lay === 'bed') bed(1); }
        if (o.second && Z.in2 > 0) { F.render(o.second.f, Z.D2 || C2, { buf: buf2, into: cv2, w: FW, h: 250, cx: FW / 2, cy: FC, outfit: o.second.outfit || F.outfit(o.second.f, o.v, 7) }); g.drawImage(cv2, Math.round(lerp(260, 174, ease(Z.in2)) - FW / 2), 16); }
        if (lay === 't') { table(); if (!walking && !Z.gone) forearms(); }
        if (lay === 'sit') seat();
      }
      hands(); air(); g.setTransform(1, 0, 0, 1, 0, 0);
    }
    // her forearms and hands lie on the table: the same drawing again, only the arms, only below the edge
    function forearms() { if (Z.zoom > 0.02) return; var at = herAt(), y0 = TY - (at.y - (FC - 20) - 20), d = buf.d, q = buf.p, w = FW, im = Z.fim || (Z.fim = document.createElement('canvas')), n = FH - y0; if (n <= 0) return; im.width = w; im.height = n; var ig = im.getContext('2d'), D = ig.createImageData(w, n), A = new Uint32Array(D.data.buffer); for (var y = Math.max(1, y0); y < FH - 1; y++) for (var x = 1; x < w - 1; x++) { var i = y * w + x, v = d[i]; if (v === -1) continue; if (q[i] >= 60 || (q[i] === 0 && (q[i - 1] >= 60 || q[i + 1] >= 60 || q[i - w] >= 60 || q[i + w] >= 60))) A[(y - y0) * w + x] = (0xff000000 | ((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255)) >>> 0; } ig.putImageData(D, 0, 0); g.drawImage(im, Math.round(at.x - w / 2), TY); }
    function folks() { if (!Z.fk) { Z.fk = [F.make({ skin: f.sk, hair: 'bob', hc: '#8a8088', eye: 'brown', lip: '#a83040', acc: 'studs', neck: 'pearls', body: 'curvy' }, f.seed + 'mom')]; Z.fkO = [F.dress('wrap', '#6a8a5a', 0x3a3440)]; Z.fkc = []; } if (!Z.fkc[0]) Z.fkc[0] = F.render(Z.fk[0], { smile: 0.8, hLx: -12, hLy: 100, hRx: 12, hRy: 100, fL: 0.8, fR: 0.8 }, { w: 130, h: 150, cx: 65, cy: 58, outfit: Z.fkO[0], legs: false }); g.imageSmoothingEnabled = true; g.drawImage(Z.fkc[0], -18, 34, 112, 129); g.imageSmoothingEnabled = false; dad(); }
    function dad() { var x = 204, y = 74, S = F.ramp(F.SKIN[f.sk], 'skin'); P.ell(x, y, 15, 18, S[2]); P.ell(x - 1, y - 1, 14, 17, S[3]); P.poly([[x - 24, 104], [x - 12, 96], [x + 12, 96], [x + 26, 104], [x + 30, TY + 4], [x - 30, TY + 4]], 0x7a4636); P.poly([[x - 24, 104], [x - 12, 96], [x - 6, 96], [x - 12, TY + 4], [x - 30, TY + 4]], 0x8e5644); P.poly([[x - 6, 94], [x + 6, 94], [x, 106]], 0xf0ebe2); P.rect(x - 5, 90, 10, 6, S[2]); P.poly([[x - 15, y - 6], [x - 14, y - 15], [x - 6, y - 19], [x + 8, y - 19], [x + 15, y - 10], [x + 15, y - 4], [x + 12, y - 11], [x - 11, y - 12]], 0x9a94a0); P.rect(x - 9, y - 7, 6, 2, 0x6a6470); P.rect(x + 3, y - 7, 6, 2, 0x6a6470); var bl = (Z.t * 0.23) % 1 < 0.03; P.rect(x - 7, y - 3, 3, bl ? 1 : 2, 0x1a1016); P.rect(x + 4, y - 3, 3, bl ? 1 : 2, 0x1a1016); P.rect(x, y, 1, 5, S[1]); P.rect(x - 7, y + 6, 14, 3, 0x9a94a0); P.rect(x - 4, y + 10, 8, 1, S[0]); }
    function waiter() { var w = Z.waiter; if (w.x > 292) return; var x = w.x, y = 74 - Math.sin(w.jump * Math.PI) * 14, S = F.ramp(F.SKIN[(seed >>> 3) % 6], 'skin'); P.poly([[x - 22, y + 34], [x - 10, y + 26], [x + 10, y + 26], [x + 24, y + 34], [x + 27, 210], [x - 26, 210]], 0x18161f); P.poly([[x - 7, y + 25], [x + 7, y + 25], [x + 5, 150], [x - 5, 150]], 0xf4f0ea); P.poly([[x - 5, y + 29], [x + 5, y + 33], [x + 5, y + 29], [x - 5, y + 33]], 0x8a1a2c); P.rect(x - 5, y + 16, 10, 11, S[2]); P.ell(x, y, 14, 18, S[2]); P.ell(x - 1, y, 13, 17, S[3]); P.poly([[x - 14, y - 3], [x - 13, y - 14], [x - 3, y - 19], [x + 9, y - 18], [x + 15, y - 7], [x + 14, y - 3], [x + 10, y - 11], [x - 8, y - 10]], 0x1c1418); P.rect(x - 7, y - 3, 3, w.jump > 0 ? 4 : 2, 0x1a1016); P.rect(x + 4, y - 3, 3, w.jump > 0 ? 4 : 2, 0x1a1016); P.rect(x - 3, y + 8, 7, w.jump > 0 ? 4 : 1, 0x5a1a22); P.rect(x - 1, y + 3, 2, 1, S[1]);
      if (w.tray) { var ty = y + 52; P.ell(x - 26, ty, 25, 5, 0x8a90a0); P.ell(x - 26, ty - 1, 25, 4, 0xe0e4ee); if (w.tray === 'food') { [-38, -16].forEach(function (d) { P.ell(x + d, ty - 3, 9, 3, 0xffffff); P.ell(x + d, ty - 5, 5, 2.5, 0x9a5230); }); } else if (w.tray === 'wine') { P.rect(x - 28, ty - 26, 7, 24, 0x3a0c1c); P.rect(x - 26, ty - 34, 3, 9, 0x3a0c1c); P.rect(x - 28, ty - 18, 7, 8, 0xf0e4c8); } else P.rect(x - 36, ty - 5, 20, 4, 0x18141e); P.rect(x - 16, ty - 2, 10, 7, S[3]); } }
    function bed(front) { if (!front) { P.rect(18, 40, 204, 6, 0xb8ccd6); P.rect(18, 46, 5, 150, 0xb8ccd6); P.rect(217, 46, 5, 150, 0xb8ccd6); P.poly([[26, 120], [214, 120], [220, 190], [20, 190]], 0xf0f6fa); P.ell(120, 98, 80, 46, 0xdce8f0); P.ell(120, 92, 72, 38, 0xffffff); return; } P.poly([[-10, 186], [250, 186], [270, H], [-30, H]], 0xe4eef4); P.rect(-4, 184, W + 8, 5, 0xffffff); for (var i = 0; i < 6; i++) P.rect(20 + i * 38, 196 + (i % 2) * 20, 26, 1, 0xc4d4de); if (Z.baby && !Z.mine) baby(118, 168); }
    function baby(x, y) { var S = F.ramp(F.SKIN[f.sk], 'skin'); P.ell(x, y, 25, 12, 0xf0c8d4); P.ell(x + 1, y - 1, 23, 10, 0xfce0e8); P.ell(x - 13, y - 3, 9.5, 8.5, 0xfff0f4); P.ell(x - 13, y - 2, 7.5, 6.8, S[3]); P.rect(x - 17, y - 2, 3, 1, 0x3a1a20); P.rect(x - 11, y - 2, 3, 1, 0x3a1a20); P.rect(x - 14, y + 2, 2, 1, 0xa84a58); }
    function seat() { if (o.v === 'drive') { P.rect(0, 214, W, 50, 0x16121c); P.ell(40, 250, 46, 40, 0x0a0810); P.ell(40, 250, 39, 33, 0x16121c); P.rect(20, 244, 40, 6, 0x0a0810); P.rect(180, 220, 46, 24, 0x2a3a5a); P.rect(183, 223, 40, 18, 0x3a6a9a); return; } P.ell(120, 252, 122, 46, 0x6a4a5e); P.ell(120, 250, 118, 42, 0x86607a); for (var i = 0; i < 12; i++) P.rect(20 + i * 18, 224 + (i % 3) * 9, 9, 1, 0x9a7490); }
    function glass(x, y, s, wine) { P.ell(x, y, 5 * s, 1.6 * s, 0xb8ccd8); P.rect(x - s * 0.5, y - 12 * s, Math.max(1, s), 12 * s, 0xd4e4ee); P.ell(x, y - 18 * s, 5.5 * s, 7 * s, 'rgba(214,234,246,0.55)'); if (wine) { P.ell(x, y - 16 * s, 4.6 * s, 4.4 * s, 0x7a1430); P.rect(x - 4.4 * s, y - 18 * s, 8.8 * s, 1, 0xb84058); } P.rect(x - 3.6 * s, y - 22 * s, Math.max(1, s), 7 * s, 'rgba(255,255,255,0.85)'); }
    function plate(x, y, s) { P.ell(x, y + 2 * s, 22 * s, 6 * s, 'rgba(30,14,30,0.3)'); P.ell(x, y, 22 * s, 6 * s, 0xd8d4ce); P.ell(x, y - 1, 21 * s, 5.4 * s, 0xffffff); P.ell(x, y - 0.5, 14 * s, 3.4 * s, 0xf0ece6); if (!Z.food) return; var d = DISH[o.v];
      if (d === 'sushi') [-9, 0, 9].forEach(function (q, i) { P.rect(x + (q - 4) * s, y - 4 * s, 8 * s, 4 * s, 0xf8f4ec); P.rect(x + (q - 4) * s, y - 6 * s, 8 * s, 3 * s, [0xf0855a, 0xd8404a, 0xf6b48a][i]); P.rect(x + (q - 2) * s, y - 6 * s, s, 2 * s, 0xffd8c0); }); else if (d === 'pasta') { P.ell(x, y - 3 * s, 11 * s, 4 * s, 0xe8bc58); for (var i = 0; i < 8; i++) P.rect(x + (i - 4) * 2.4 * s, y - (4 + i % 3) * s, 4 * s, 1, 0xf8dc90); P.ell(x + 1, y - 6 * s, 5 * s, 2 * s, 0xb83020); P.rect(x + 2 * s, y - 8 * s, 2 * s, 2 * s, 0x4a9a3a); } else if (d === 'cake') { P.poly([[x - 8 * s, y - 1], [x + 9 * s, y - 1], [x + 9 * s, y - 9 * s], [x - 8 * s, y - 7 * s]], 0xf4dcb0); P.rect(x - 8 * s, y - 5 * s, 17 * s, 1.5 * s, 0xd84a5a); P.rect(x - 8 * s, y - 9 * s, 17 * s, 2.5 * s, 0xfff4ec); P.ell(x + 1, y - 10 * s, 2 * s, 2 * s, 0xd82a3a); } else { P.ell(x - 4 * s, y - 2.6 * s, 9 * s, 3.4 * s, 0x6a2c18); P.ell(x - 4.6 * s, y - 3.6 * s, 8 * s, 2.6 * s, 0x9a4c2a); P.rect(x - 9 * s, y - 4 * s, 8 * s, 1, 0x4a1c10); [6, 9, 12].forEach(function (q, i) { P.ell(x + q * s, y - (2 + i % 2) * s, 2.6 * s, 2 * s, i % 2 ? 0x74b04a : 0x4a8a34); }); } }
    function table() {
      var T = TOPC[o.v] || TOPC.rooftop, c = T[0], y; P.poly([[14, TY], [226, TY], [276, H], [-36, H]], c); for (y = TY; y < H; y++) { var k = (y - TY) / (H - TY), hw = 106 + k * 50; if (k < 0.5) { g.fillStyle = 'rgba(20,8,30,' + (0.26 * (1 - k * 2)) + ')'; g.fillRect(Math.round(120 - hw), y, Math.round(hw * 2), 1); } } P.rect(14, TY, 212, 1, F.mix(c, 0xffffff, 0.4)); P.rect(14, TY + 1, 212, 1, F.mix(c, 0x000000, 0.18));
      if (!T[1]) for (var i = -4; i <= 4; i++) for (y = TY + 3; y < H; y += 1) if ((y * 7 + i * 13) % 23 < 18) P.rect(120 + i * (24 + (y - TY) * 0.13), y, 1, 1, F.mix(c, 0x000000, 0.16)); if (T[1]) { for (i = 0; i < 7; i++) P.poly([[20 + i * 34, TY + 2], [24 + i * 34, TY + 2], [i * 44 - 14, H], [i * 44 - 24, H]], 'rgba(160,140,170,0.10)'); }
      // her forearms rest on the far edge: they were drawn with her, so the plates go in front of them
      if (o.v !== 'cafe') { var fl = Math.sin(Z.t * 17) * 0.5 + Math.sin(Z.t * 7.3) * 0.5, cx = 66; P.glow(cx, TY + 2, 42, 0xffb050, 0.30 + fl * 0.04); P.ell(cx, TY + 16, 7, 2, 0xc8a040); P.rect(cx - 3, TY + 2, 7, 14, 0xf8f0e0); P.rect(cx + 2, TY + 2, 2, 14, 0xd8c8b0); P.ell(cx, TY - 3 - fl, 1.8, 4 + fl, 0xffa030); P.ell(cx, TY - 2, 1, 2.6, 0xfff0a0); } else { P.rect(60, TY + 4, 12, 12, 0x5a8ab0); P.ell(66, TY + 4, 6, 1.6, 0x8ab0d0); [[62, -3], [67, -6], [71, -2]].forEach(function (q, i) { P.rect(q[0], TY + q[1], 1, 8, 0x4a8a3a); P.ell(q[0], TY + q[1], 3, 3, [0xf4a0b8, 0xffffff, 0xf0c850][i]); }); }
      plate(120, TY + 25, 0.82); plate(120, TY + 70, 1.5);
      if (o.v === 'cafe') { [[158, TY + 18, 0.8], [178, TY + 58, 1.3]].forEach(function (q) { P.ell(q[0], q[1], 11 * q[2], 3.4 * q[2], 0xffffff); P.rect(q[0] - 6 * q[2], q[1] - 9 * q[2], 12 * q[2], 9 * q[2], 0xffffff); P.ell(q[0], q[1] - 9 * q[2], 6 * q[2], 2 * q[2], 0x7a4a2a); P.ell(q[0] - 1, q[1] - 9 * q[2], 3 * q[2], 1, 0xf0dcc0); }); }
      if (Z.wine && !(Z.act && ACT[Z.act].hold === 'glass' && C.kR > 0.5)) glass(166, TY + 18, 0.9, 1); if (Z.wine && on('cheers') < 0) glass(214, TY + 58, 1.4, 1);
      if (on('fry') >= 0) for (i = 0; i < 9; i++) P.rect(104 + i * 4, TY + 60 + (i * 5) % 4, 2, 9, i % 2 ? 0xf4c848 : 0xe8b030);
      if (Z.check) { P.poly([[136, TY + 40], [172, TY + 40], [178, TY + 58], [138, TY + 58]], 0x18141e); P.rect(140, TY + 42, 30, 1, 0xc9a040); if (Z.card) { P.poly([[146, TY + 34], [168, TY + 34], [170, TY + 46], [147, TY + 46]], 0x2a2a3a); P.rect(148, TY + 37, 20, 2, 0xc9a040); } } if (Z.cash) for (i = 0; i < 5; i++) { P.rect(186, TY + 44 - i * 2, 26, 6, i % 2 ? 0x3a8a4a : 0x5aa868); P.rect(196, TY + 45 - i * 2, 6, 3, 0xe0f0d8); }
      if (Z.gift) { var gy = TY + 36 - ease(Z.gift) * 8; P.rect(100, gy, 40, 22, o.k === 'baby' ? 0xf8f4ee : 0x1f6a5a); P.rect(100, gy, 40, 4, o.k === 'baby' ? 0xffffff : 0x2f8a76); P.rect(117, gy, 6, 22, 0xffd23f); P.ell(114, gy - 3, 5, 3, 0xffd23f); P.ell(126, gy - 3, 5, 3, 0xffd23f); }
      if (Z.flowers && !(on('flowers') >= 0 && on('flowers') < 0.6)) bouquet(178, TY + 14);
    }
    function bouquet(x, y) { P.poly([[x - 3, y + 26], [x + 5, y + 26], [x + 16, y - 2], [x - 14, y - 2]], 0xf4e8d8); P.poly([[x - 3, y + 26], [x + 1, y + 26], [x - 2, y - 2], [x - 14, y - 2]], 0xffffff); var c = F.hx(o.flower || '#f48aa8'); [[-11, -7], [-3, -12], [6, -11], [13, -6], [1, -4], [-6, -2], [9, -2]].forEach(function (q, i) { P.ell(x + q[0], y + q[1], 5.4, 5, F.mix(c, i % 2 ? 0xffffff : 0x000000, i % 2 ? 0.25 : 0.08)); P.ell(x + q[0] - 1, y + q[1] - 1, 2, 2, F.mix(c, 0xffffff, 0.6)); }); }
    function myArm(b, s, w, shp) { var sx = s < 0 ? 8 : W - 8, x0 = lerp(sx, w[0], 0.12), y0 = 172, a = Math.atan2(w[1] - y0, w[0] - x0) - s * clamp((w[1] - 70) / 60, 0, 0.55) * (shp === 'rest' ? 1 : 0.4), L = Math.hypot(w[0] - x0, w[1] - y0); b.next(); var pts = F.spline([[x0, y0, 19], [lerp(x0, w[0], 0.5) + s * L * 0.05, lerp(y0, w[1], 0.5), 16], [w[0], w[1], 8.2]], 18); F.limb(b, pts, mySk, { bias: 0.02 }); if (mySl) { b.next(); F.limb(b, F.spline([[x0, y0, 21.5], [lerp(x0, w[0], 0.5) + s * L * 0.05, lerp(y0, w[1], 0.5), 18.4], [w[0], w[1], 11]], 18), function (t) { return t < 0.82 ? mySl : cuff && t < 0.9 ? cuff : null; }); } b.next(); F.hand(b, w[0], w[1], a, 2.05, s, shp, mySk, { nail: F.mix(mySk[4], 0xffd8d0, 0.35) }); }
    function hands() {
      if (o.hands === false) return; var me = Z.me, hidden = lay !== 't' && Z.me.L[1] > 118 && Z.me.R[1] > 118; if (!hidden) {
        hbuf.clear(); hbuf.part = 1; var ph = on('myphone'), sf = on('selfie'), c = on('cheers');
        var hy = function (y) { return y; };
        if (lay !== 't' || true) { myArm(hbuf, -1, [me.L[0], hy(me.L[1])], me.gL); if (lay !== 'phone') myArm(hbuf, 1, [me.R[0], hy(me.R[1])], me.gR); }
        hbuf.finish(); hbuf.canvas(hcv);
        if (c >= 0) glass(me.R[0] - 13, HY + me.R[1] + 14, 1.5, Z.wine);
        if (ph >= 0 && bell(ph) > 0.2) { var px = me.L[0] + 2, py = HY + me.L[1] - 62; P.rect(px - 2, py - 2, 44, 74, 0x0a0a10); P.rect(px, py, 40, 70, 0xf4f1ff); P.rect(px, py, 40, 12, 0xff5aa8); P.rect(px + 4, py + 18, 26, 8, 0xe0dcec); P.rect(px + 10, py + 30, 26, 8, 0x5a9af0); P.rect(px + 4, py + 42, 20, 8, 0xe0dcec); }
        if (sf >= 0 && bell(sf) > 0.2) { P.rect(me.R[0] - 34, HY + me.R[1] - 58, 36, 62, 0x0a0a10); P.rect(me.R[0] - 32, HY + me.R[1] - 56, 32, 58, 0x2a2a36); P.ell(me.R[0] - 25, HY + me.R[1] - 49, 4, 4, 0x6ab0e0); }
        if (on('flowers') >= 0 && on('flowers') < 0.6) bouquet(me.R[0] - 12, HY + me.R[1] - 34);
        g.drawImage(hcv, 0, HY);
        if (Z.ring) { var rx = 120, ry = HY + me.L[1] - 26; P.rect(rx - 17, ry, 34, 17, 0x7a0a1e); P.rect(rx - 17, ry, 34, 2, 0xa81a34); P.poly([[rx - 17, ry], [rx + 17, ry], [rx + 14, ry - 13], [rx - 14, ry - 13]], 0x5a0616); P.rect(rx - 12, ry - 10, 24, 8, 0x2a0208); P.ell(rx, ry, 5, 5, 0xffd23f); P.ell(rx, ry, 3, 3, 0x7a0a1e); P.poly([[rx - 4, ry - 7], [rx + 4, ry - 7], [rx, ry - 2]], 0xe8fcff); if (Math.floor(Z.t * 5) % 2) star(rx + 3, ry - 9, 5, '#ffffff'); }
        if (Z.mine) baby(124, HY + 86);
      }
    }
    function star(x, y, n, c) { P.rect(x - n, y, n * 2 + 1, 1, c); P.rect(x, y - n, 1, n * 2 + 1, c); }
    function heart(x, y, c) { ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'].forEach(function (r, j) { for (var i = 0; i < 7; i++) if (r[i] === '#') P.rect(x + i - 3, y + j, 1, 1, c); }); P.rect(x - 2, y + 1, 1, 1, '#ffffff'); }
    function air() {
      Z.pops.forEach(function (q) { var x = q.x + q.vx * q.t, y = q.y + q.vy * q.t + (q.kind === 'cash' ? 40 * q.t * q.t : 0); g.globalAlpha = clamp(1.4 - 1.4 * q.t / q.life, 0, 1); if (q.kind === 'heart') heart(x, y, q.c || '#ff5aa8'); else if (q.kind === 'star') star(x, y, 3, q.c || '#fff'); else if (q.kind === 'cash') { P.rect(x - 5, y - 3, 11, 6, 0x4aa85a); P.rect(x - 2, y - 1, 4, 2, 0xe8f4e0); } else { P.rect(x, y - 9, 1, 10, '#fff4c0'); P.rect(x - 3, y, 4, 3, '#fff4c0'); P.rect(x + 1, y - 9, 4, 2, '#fff4c0'); } g.globalAlpha = 1; });
      if (Z.drops.length) { g.fillStyle = 'rgba(190,216,255,0.55)'; Z.drops.forEach(function (d) { g.fillRect(Math.round(d.x), Math.round(d.y), 1, 7); }); }
      if (Z.flash > 0 && Math.sin(Z.t * 31) > 0.5) { g.fillStyle = 'rgba(255,255,255,0.34)'; g.fillRect(-4, 0, W + 8, H); star(30 + (Z.t * 733) % 180, 20 + (Z.t * 411) % 60, 9, '#ffffff'); }
      if (Z.pink > 0) { g.fillStyle = 'rgba(255,90,168,' + Z.pink * 0.2 + ')'; g.fillRect(-4, 0, W + 8, H); } if (Z.eyes > 0) { var e = Math.round(Z.eyes * H / 2); g.fillStyle = '#0a0610'; g.fillRect(-4, 0, W + 8, e); g.fillRect(-4, H - e, W + 8, e); }
      for (var i = 0; i < 5; i++) { g.fillStyle = 'rgba(8,4,20,' + (0.10 - i * 0.018) + ')'; g.fillRect(-4, i * 3, W + 8, 3); g.fillRect(-4, H - 3 - i * 3, W + 8, 3); }
    }

    var raf = 0, last = 0, alive = true, cost = 0;
    function loop(ts) { if (!alive) return; raf = requestAnimationFrame(loop); if (!cv.isConnected) { if (ts - (last || ts) > 2000) stop(); return; } var dt = last ? Math.min(0.12, (ts - last) / 1000) : 1 / 15; if (dt < (cost > 26 ? 1 / 11 : 1 / 19)) return; last = ts; var c0 = performance.now(); try { tick(dt); draw(); } catch (e) { if (window.console) console.warn('dateview', e); stop(); } cost = cost * 0.8 + (performance.now() - c0) * 0.2; }
    function stop() { alive = false; cancelAnimationFrame(raf); }
    if (!o.manual) { raf = requestAnimationFrame(loop); } tick(1 / 30); draw(); void acc;
    var api = {
      el: cv, BEATS: BEATS, beat: beat, act: act, tick: tick, draw: draw, stop: stop, Z: Z, mood: mood,
      done: function () { Z.enter = 1; },
      two: function (m, a) { Z.both = true; if (m) Z.mood2 = m; if (a !== undefined) Z.act2 = a; },
      leave: function (who) { if (who !== 'two') beat('leave'); if (who !== 'her') Z.both = false; },   // one of them (or both) walks out
      line: function (l) {
        if (!l) return; var who = l[0], tx = String(l[1] || ''), b = l[2] || null; if (Z.enter < 1 && Z.enter > 0.5) Z.enter = 1;
        if (b && b.indexOf(':') > 0) { var q = b.split(':'); if (q[0] === 'm') mood(q[1]); if (q[2]) { if (DUR[q[2]] != null) beat(q[2]); else act(q[2]); } b = q[2] || q[0] !== 'm' ? null : 'none'; }
        if (!b && who !== 'me') for (var i = 0; i < CUES.length; i++) if (CUES[i][0].test(tx)) { b = CUES[i][1]; break; }
        if (b === 'ring' && o.k !== 'propose') b = null; if (b === 'hand' && Z.holdT) b = null; if ((b === 'food' || b === 'check' || b === 'tip' || b === 'wine') && lay !== 't') b = null; if (lay === 'phone' && b && b !== 'laugh' && b !== 'cry' && b !== 'mad') b = null;
        if (who === 'her') { Z.talk = clamp(tx.length * 0.048, 0.9, 3.2); if (!b && !Z.act && rnd() < 0.62 && Z.mood !== 'mad') act(['talk1', 'talk2', 'talk3', 'shrug', 'leanin', 'chin'][Math.floor(rnd() * 6)]); if (/haha|😂|\bstop\b.*!/i.test(tx) && !b) b = 'laugh'; }
        if (who === 'two') { Z.both = true; Z.talk2 = clamp(tx.length * 0.048, 0.9, 3); } if (who === 'me') Z.tapMe = 0.9;
        if (b && b !== 'none') beat(b);
      },
      react: function (d, tag) { d = +d || 0; if (d >= 9) { if (tag === 'funny') { mood('laugh', 1.8); act('giggle'); } else { mood(rnd() < 0.5 ? 'fond' : 'flirt'); act(['tuck', 'chin', 'heart'][Math.floor(rnd() * 3)]); Z.blush = 2; } burst(120, 60, 4, 'heart', '#ff7ab8'); } else if (d >= 4) { mood('smile'); act('nod'); } else if (d >= 0) mood('calm'); else if (d <= -8) { mood('mad'); act('cross'); } else { mood('flat'); act(rnd() < 0.5 ? 'roll' : 'look'); } }
    };
    return api;
  }
  HR.DateView = { mount: mount, BEATS: BEATS, ACTS: Object.keys(ACT), MOODS: Object.keys(MOOD), ACT: ACT, MOOD: MOOD, LAY: LAY, W: W, H: H };
})();
