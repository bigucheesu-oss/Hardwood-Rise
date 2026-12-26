// Hardwood Rivals — HR.Looks (v115, Shine: "make players change their look up a bit throughout the years and look older as they
// regress"). Who has which haircut, beard, jaw and gear, and what the years do to all of it. sprites.js only draws it.
//
//   deal(p)            the first time anybody sees him: the haircut he was generated with turns into one of its family (a buzz
//                      is a fade, waves, a caesar...), and he gets a jaw, a nose, a beard or none, ink, and what he wears.
//   year(p, down)      every summer: maybe a new haircut (hair only grows so fast), a beard, ink, gear, a headband.
//   aged(p, down)      the face for his age: 1 tired eyes .. 4 an old pro, grey hair, a hairline going back. The decline adds
//                      years to it, so a player visibly gets old when his ratings start to drop, whatever age that is.
//   staff(c)           the same for coaches and GMs, on an office scale.
//
// Rules on ages and numbers only, never on names, and nothing here draws from the league's random stream: every choice is read
// from the player's own id and name, so a save, a seed or a class generated ten seasons from now is the same people it was.
// What it writes into look: head, nose, fh (facial hair; beard stays true/false for older code), hbs / hbT (headband style, team
// colour), tat, gear (a short string, see sprites.js), age, grey, line, hc0 (his own hair colour under a dye).
// Plain JS, no DOM: also require()-able in Node.
(function () {
  'use strict';
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; }
  function key(p) { return (p.id || '') + ':' + (p.name || p.last || ''); }
  function U(p, k) { return hash(key(p) + '|' + k) / 4294967296; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function wpick(u, w) { var s = 0, k; for (k in w) s += w[k]; u *= s; for (k in w) { u -= w[k]; if (u < 0) return k; } return k; }

  // how long each cut is (what a year can grow), and who tends to wear it: [length, straight hair, coiled hair]
  var CUTS = {
    bald: [0, 2, 3], thinning: [1, 0, 0], buzz: [1, 5, 6], waves: [1, 0, 7], fade: [1.5, 7, 8], caesar: [1.5, 6, 4],
    part: [2, 6, 0.4], slick: [2.5, 5, 0.4], quiff: [2.5, 6, 0.4], curls: [2.5, 4, 6], twists: [2.5, 0.2, 7], flat: [3, 1, 3], mohawk: [2, 1, 1],
    frohawk: [3, 0.2, 4], shag: [3, 5, 0.4], puffs: [4, 0.1, 0.8], afro: [4, 0.5, 4], cornrows: [4, 0.4, 5], topknot: [4, 0.3, 4], bun: [5, 4, 1], long: [5, 4, 0.6], mullet: [4, 2, 0.1], braids: [5, 0.4, 4], locs: [5, 0.4, 5]
  };
  // what each of the eight original cuts can turn out to be when you look closer
  var FAMILY = {
    buzz: ['buzz', 'fade', 'waves', 'caesar', 'part'], flat: ['flat', 'curls', 'twists', 'quiff', 'fade'], afro: ['afro', 'curls', 'frohawk'], braids: ['braids', 'cornrows', 'locs', 'topknot'],
    mohawk: ['mohawk', 'frohawk', 'fade'], bald: ['bald'], long: ['long', 'bun', 'shag', 'slick', 'mullet', 'locs'], puffs: ['puffs', 'twists', 'topknot', 'curls']
  };
  function wear(cut, skin) { var c = CUTS[cut], k = clamp((skin | 0) / 4, 0, 1); return c[1] * (1 - k) + c[2] * k; }
  function cutFrom(u, list, skin, f) { var w = {}; list.forEach(function (h) { w[h] = Math.max(0.05, wear(h, skin)) * (f ? f(h) : 1); }); return wpick(u, w); }

  // beards by age: [until 20, 21-25, 26-31, 32 and up]
  var FACE = { none: [74, 40, 27, 22], stubble: [14, 14, 13, 12], mustache: [5, 6, 5, 4], chin: [5, 6, 4, 3], horseshoe: [0, 1, 1.5, 2], goatee: [2, 9, 11, 11], chinstrap: [2, 7, 6, 3], sideburns: [0, 1.5, 1.5, 1], short: [1, 10, 16, 19], full: [0, 6, 12, 16], long: [0, 2, 7, 9] };
  var BEARDY = { goatee: 1, chinstrap: 1, short: 1, full: 1, long: 1 };
  function faceFor(u, age, only) { var i = age <= 20 ? 0 : age <= 25 ? 1 : age <= 31 ? 2 : 3, w = {}; for (var k in FACE) if (!only || only(k)) w[k] = FACE[k][i]; return wpick(u, w); }
  function setFace(l, fh) { l.fh = fh; l.beard = !!BEARDY[fh]; }

  // the gear: how many wear it, and which arm or leg (3: both)
  var GEAR = { sl: 0.17, wr: 0.17, tp: 0.08, el: 0.05, ls: 0.08, kn: 0.07, hs: 0.10, gg: 0.02 }, GK = ['sl', 'el', 'wr', 'tp', 'ls', 'kn', 'hs', 'gg'];
  function gearItem(p, k, tag) {
    var s = U(p, tag + k + 's'), side = k === 'hs' || k === 'gg' ? 3 : k === 'wr' ? (s < 0.5 ? 3 : s < 0.8 ? 2 : 1) : k === 'kn' || k === 'ls' ? (s < 0.35 ? 3 : s < 0.68 ? 1 : 2) : s < 0.6 ? 1 : s < 0.9 ? 2 : 3;
    return k + side + (k === 'hs' || k === 'tp' ? 'w' : wpick(U(p, tag + k + 'c'), { w: 40, k: 38, p: 18, s: 4 }));
  }
  function parse(g) { var o = {}; String(g || '').split(' ').forEach(function (q) { if (/^[a-z]{2}[123][wkps]$/.test(q)) o[q.slice(0, 2)] = q; }); return o; }
  function join(o) {   // one thing on a joint at a time, three things at most
    if (o.sl && o.el) delete o.el; if (o.ls && o.kn) delete o.kn;
    return GK.filter(function (k) { return o[k]; }).slice(0, 3).map(function (k) { return o[k]; }).join(' ');
  }
  function setGear(l, o) { var s = join(o); if (s) l.gear = s; else delete l.gear; }
  var NEUTRAL = { '#f4f1ff': 1, '#ffffff': 1, '#14122b': 1, '#23232e': 1 };

  // opt.keep: a look somebody chose (a signature star, a commissioner, you): only what is missing is filled in
  function deal(p, opt) {
    var l = p && p.look; if (!l || l.head != null) return p;
    opt = opt || {}; var age = p.age || 22, skin = l.skin | 0, u = U(p, 'dress');
    l.head = +wpick(U(p, 'head'), { 0: 26, 1: 17, 2: 16, 3: 14, 4: 14, 5: 13 }); l.nose = +wpick(U(p, 'nose'), { 0: 40, 1: 24, 2: 18, 3: 18 });
    if (opt.keep) setFace(l, l.fh || (l.beard ? 'full' : 'none'));
    else {
      if (FAMILY[l.hair]) l.hair = cutFrom(U(p, 'cut'), FAMILY[l.hair], skin);
      setFace(l, faceFor(U(p, 'face'), age, l.beard ? function (k) { return BEARDY[k]; } : function (k) { return !BEARDY[k] || age > 20; }));
      if (l.headband && !NEUTRAL[String(l.headband).toLowerCase()]) l.hbT = 1;   // a coloured one is his team's colour
      if (l.headband) l.hbs = +wpick(U(p, 'hbs'), { 0: 60, 1: 14, 2: 16, 3: 10 });
    }
    if (!opt.me) {
      var g = {}; GK.forEach(function (k) { if (U(p, 'g' + k) < GEAR[k] * (age < 20 ? 0.6 : 1)) g[k] = gearItem(p, k, 'g'); }); setGear(l, g);
      var t = u < 0.38 ? 0 : clamp((age - 17) * 0.055 + 0.1, 0, 0.75); if (U(p, 'ink') < t) l.tat = U(p, 'ink2') < 0.6 ? 1 + (U(p, 'ink3') < 0.5 ? 1 : 0) : age > 23 ? 3 : 1;
    }
    if (!opt.keep && !opt.me) natural(p);
    aged(p); return p;
  }
  // blue, silver and (on darker skin) blond come out of a bottle: his own colour is kept under it (hc0), his beard stays that
  // colour, and one summer he lets it grow out
  function natural(p) {
    var l = p.look, c = String(l.hairColor || '').toLowerCase(); if (l.hc0) return;
    if (c === '#3a5fcd' || c === '#e8e4da' || (c === '#d9a441' && (l.skin | 0) > 1) || (c === '#c2452d' && (l.skin | 0) > 2)) l.hc0 = ['#1a1a1a', '#1a1a1a', '#3b2416', '#3b2416', '#5a3a22'][Math.floor(U(p, 'own') * 5)];
  }

  // the years. down: his decline has started (p.declAt); every summer of it counts for more than a birthday
  function aged(p, down) {
    var l = p && p.look; if (!l) return p;
    var a = p.age || 22, D = p.declSet || p.declAt, d = D && a >= D ? a - D + 1 : down ? 1 : 0, e = a + d * 1.4;
    set(l, 'age', d ? Math.min(4, 1 + d) : a >= 34 ? 2 : a >= 30 ? 1 : 0);
    var g = 32.5 + U(p, 'grey') * 11, grey = e < g ? 0 : e < g + 3.5 ? 1 : e < g + 7 ? 2 : 3;
    set(l, 'grey', l.dye || U(p, 'dyes') < 0.12 ? 0 : grey);   // some never let it show
    if (!p.isMe && !l.own) { var b = U(p, 'line'), at = 27 + b * 26; set(l, 'line', b > 0.46 || e < at ? 0 : e < at + 3.5 ? 1 : 2); }
    return p;
  }
  function set(l, k, v) { if (v) l[k] = v; else delete l[k]; }

  // a summer. Returns the haircut he came back with when it is a real change, for the news; restyle rolls are his own.
  function year(p, down) {
    var l = p && p.look; if (!l) return null;
    deal(p); aged(p, down); if (l.own || p.isMe) return null;   // somebody else decides how he looks
    var age = p.age || 22, skin = l.skin | 0, T = 'y' + age, was = l.hair, R = 0.12 + U(p, 'restless') * 0.38, out = null;   // some never change, some every other year
    var cur = CUTS[was] ? CUTS[was][0] : 1, old = age >= 32 ? 0.45 : age >= 28 ? 0.75 : 1;
    if ((l.line | 0) > 1 && was !== 'bald' && was !== 'thinning') { if (U(p, T + 'shave') < 0.7) l.hair = wpick(U(p, T + 'bare'), { bald: 58, buzz: 20, thinning: 22 }); }
    else if (was === 'thinning') { if (U(p, T + 'shave') < 0.4) l.hair = 'bald'; }
    else if (!(was === 'bald' && (l.line || U(p, 'shaved') < 0.6)) && U(p, T + 'cut') < R) {
      l.hair = cutFrom(U(p, T + 'which'), Object.keys(CUTS).filter(function (h) { return h !== was && h !== 'thinning' && CUTS[h][0] <= cur + 2.6 && !(l.line && CUTS[h][0] > 3); }), skin,
        function (h) { return (h === 'bald' ? (l.line ? 1.6 : 0.3) : 1) * (CUTS[h][0] > 2.5 ? old : 1) * (CUTS[h][0] < cur - 3 ? 0.6 : 1); });
    }
    if (l.hair !== was) out = l.hair;
    // a dye, and back
    if (l.hc0) { if (U(p, T + 'back') < 0.6 || age > 30) { l.hairColor = l.hc0; delete l.hc0; } }
    else if (age < 30 && l.hair !== 'bald' && U(p, T + 'dye') < 0.035) { l.hc0 = l.hairColor; l.hairColor = ['#d9a441', '#e8e4da', '#c2452d', '#3a5fcd', '#d9a441'][Math.floor(U(p, T + 'dyec') * 5)]; }
    // the face
    if (U(p, T + 'shape') < R * 0.8 + (age === 21 || age === 26 ? 0.15 : 0)) { var fh = faceFor(U(p, T + 'face'), age); if (fh === 'long' && !BEARDY[l.fh]) fh = 'full'; setFace(l, fh); }
    // ink only ever gets added
    if (age < 33 && U(p, 'inked') > 0.38 && U(p, T + 'ink') < 0.15) l.tat = !l.tat ? 1 + (U(p, 'ink3') < 0.5 ? 1 : 0) : Math.min(4, Math.max(3, l.tat + 1));
    // what he puts on: one thing a summer comes or goes; old knees get a pad or a sleeve
    if (U(p, T + 'gear') < 0.24) {
      var o = parse(l.gear), k = wpick(U(p, T + 'what'), { sl: 17, wr: 16, tp: 7, el: 5, ls: down ? 20 : 7, kn: down ? 20 : 7, hs: 9, gg: 0.8 });
      var on = Object.keys(o);
      if (o[k]) delete o[k]; else if (!on.length || U(p, T + 'more') < (on.length > 1 ? 0.2 : 0.4)) o[k] = gearItem(p, k, T); else delete o[on[Math.floor(U(p, T + 'off') * on.length)]];
      setGear(l, o);
    }
    if (U(p, T + 'band') < 0.12) {
      if (l.headband) { l.headband = null; delete l.hbT; delete l.hbs; }
      else if (U(p, T + 'on') < 0.45) { var c = U(p, T + 'bc'); l.headband = c < 0.42 || c >= 0.75 ? '#f4f1ff' : '#14122b'; set(l, 'hbT', c >= 0.75 ? 1 : 0); set(l, 'hbs', +wpick(U(p, T + 'bs'), { 0: 60, 1: 14, 2: 16, 3: 10 })); }
    }
    return out;
  }

  // coaches and GMs: a jaw, a beard for the ones who have one, and an office worker's years
  function staff(c) {
    var l = c && c.look; if (!l) return c;
    if (l.head == null) {
      l.head = Math.floor(U(c, 'head') * 6); l.nose = Math.floor(U(c, 'nose') * 4);
      if (l.hair === 'flat') l.hair = cutFrom(U(c, 'cut'), ['part', 'slick', 'caesar', 'fade'], l.skin); else if (l.hair === 'buzz') l.hair = cutFrom(U(c, 'cut'), ['buzz', 'caesar', 'waves', 'thinning'], l.skin);
      if (l.hair === 'puffs' || l.hair === 'mohawk' || l.hair === 'frohawk') l.hair = cutFrom(U(c, 'cut'), ['curls', 'caesar', 'afro', 'part'], l.skin);   // not with a suit
      setFace(l, l.beard ? wpick(U(c, 'face'), { goatee: 25, short: 35, full: 30, chinstrap: 4, long: 6 }) : 'none');
    }
    staffAge(c); return c;
  }
  function staffAge(c) {
    var l = c.look, a = (c.age || 50) + (l.yr || 0), g = 40 + U(c, 'grey') * 22;
    set(l, 'age', a < 42 ? 1 : a < 50 ? 2 : a < 60 ? 3 : 4); set(l, 'grey', a < g ? 0 : a < g + 6 ? 1 : a < g + 12 ? 2 : 3);
  }

  // every player in a save (sim.js load, and a new career): whoever has no face yet gets one
  function ensure(st) {
    if (!st || !st.league) return;
    (st.league.teams || []).forEach(function (t) { (t.roster || []).forEach(function (p) { deal(p, { keep: !!p.superstar }); aged(p); }); if (t.coach) staff(t.coach); if (t.gm) staff(t.gm); });
    if (st.fo) { (st.fo.pool || []).concat(st.fo.adds || []).forEach(function (p) { if (p) { deal(p); aged(p); } }); var G = st.fo.gms; if (G) Object.keys(G).forEach(function (k) { if (G[k] && G[k].look) staff(G[k]); }); }
    if (st.player) mine(st.player);
  }
  // the summer passes for the coaches too (GMs have their own birthday); a coach's age was never counted before v115
  function staffYear(st) {
    (st.league.teams || []).forEach(function (t) { if (t.coach) { staff(t.coach); var l = t.coach.look; if (l) { l.yr = (l.yr || 0) + 1; staffAge(t.coach); } } if (t.gm) staff(t.gm); });
  }
  // you: only your age shows by itself; the rest is yours to pick (the barber on the PLAYER tab)
  function mine(p) {
    var l = p && p.look; if (!l) return;
    if (l.head == null) l.head = 0; if (l.fh == null) setFace(l, l.beard ? 'full' : 'none');
    aged({ id: 'me', name: p.name, isMe: true, age: p.age, declAt: p.declAt, declSet: p.declSet, look: l });
  }

  var FACES = ['none', 'stubble', 'mustache', 'horseshoe', 'goatee', 'chin', 'chinstrap', 'sideburns', 'short', 'full', 'long'];
  // a change somebody picked by hand; ch: any of the look's own fields, with gear items as { sl: 'sl1w' or '' }
  function restyle(l, ch) {
    if (!l || !ch) return l;
    if (CUTS[ch.hair]) l.hair = ch.hair;
    if (FACES.indexOf(ch.fh) >= 0) setFace(l, ch.fh);
    ['hairColor', 'headband'].forEach(function (k) { if (/^#[0-9a-f]{6}$/i.test(ch[k])) { l[k] = ch[k]; if (k === 'hairColor') delete l.hc0; else delete l.hbT; } });
    if (ch.headband === null || ch.headband === 'none') { l.headband = null; delete l.hbs; delete l.hbT; }
    if (ch.head != null) l.head = clamp(Math.round(+ch.head) || 0, 0, 5); if (ch.nose != null) l.nose = clamp(Math.round(+ch.nose) || 0, 0, 3);
    if (ch.hbs != null) set(l, 'hbs', clamp(Math.round(+ch.hbs) || 0, 0, 3)); if (ch.tat != null) set(l, 'tat', clamp(Math.round(+ch.tat) || 0, 0, 4)); if (ch.dye != null) set(l, 'dye', +ch.dye ? 1 : 0);
    if (ch.gear) { var o = parse(l.gear); GK.forEach(function (k) { if (ch.gear[k] === '' || ch.gear[k] === 'none') delete o[k]; else if (ch.gear[k]) { var q = parse(ch.gear[k])[k]; if (q) { o[k] = q; if (k === 'sl') delete o.el; if (k === 'el') delete o.sl; if (k === 'ls') delete o.kn; if (k === 'kn') delete o.ls; } } }); setGear(l, o); }
    return l;
  }
  var NAMES = {
    hair: { buzz: 'Buzz cut', afro: 'Afro', flat: 'High top', braids: 'Box braids', mohawk: 'Mohawk', bald: 'Bald', long: 'Long', puffs: 'Puffs', waves: '360 waves', fade: 'Fade', caesar: 'Caesar', curls: 'Curls', twists: 'Twists', locs: 'Locs', topknot: 'Tied-up locs', cornrows: 'Cornrows', frohawk: 'Frohawk', bun: 'Man bun', quiff: 'Quiff', slick: 'Slicked back', part: 'Side part', shag: 'Shag', mullet: 'Mullet', thinning: 'Thinning' },
    fh: { none: 'Clean shaven', stubble: 'Stubble', mustache: 'Mustache', horseshoe: 'Horseshoe', goatee: 'Goatee', chin: 'Chin patch', chinstrap: 'Chinstrap', sideburns: 'Sideburns', short: 'Short beard', full: 'Full beard', long: 'Long beard' },
    head: ['Classic', 'Narrow', 'Square', 'Round', 'Long', 'Strong chin'], nose: ['Regular', 'Wide', 'Small', 'Long'], hbs: ['Regular', 'Thin', 'Tied', 'Wide'], tat: ['None', 'Right arm', 'Left arm', 'Both forearms', 'Full sleeves'],
    gear: { sl: 'Arm sleeve', el: 'Elbow pad', wr: 'Wristbands', tp: 'Finger tape', ls: 'Leg sleeve', kn: 'Knee pad', hs: 'High socks', gg: 'Goggles' }
  };
  // "shows up to camp with ..."
  var SAYS = { bald: 'a clean shaved head', buzz: 'a fresh buzz cut', fade: 'a fresh fade', part: 'a side part', slick: 'his hair slicked back', long: 'his hair grown out', shag: 'his hair grown out', curls: 'curls', braids: 'braids', twists: 'twists', locs: 'locs', topknot: 'his locs tied up', cornrows: 'cornrows', waves: '360 waves', puffs: 'puffs' };
  function says(h) { return SAYS[h] || 'a ' + String(NAMES.hair[h] || h).toLowerCase(); }

  var api = { deal: deal, year: year, aged: aged, staff: staff, ensure: ensure, staffYear: staffYear, mine: mine, restyle: restyle, parse: parse, says: says, CUTS: CUTS, FACES: FACES, GK: GK, NAMES: NAMES };
  if (typeof window !== 'undefined') (window.HR = window.HR || {}).Looks = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
