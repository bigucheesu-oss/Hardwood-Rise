// Hardwood Rise — v33 HR.Arrival (Shine): "WELCOME TO [CITY]!", the cinematic that plays when you join a new team.
// Seven scenes in one 3D stage of its own (the way draft night and DYNAMITE have theirs): the city, the training facility
// outside, the practice court inside (the three best players), the team's direction, the front-office hallway (your
// coach, then your GM) and your new locker. Every scene is built from the destination team's own data:
//   city + nickname + colours + logo (sim.js TEAM_DEFS), market size (frontoffice.js makeFinance), brand deals
//   (endorse.js companies, with the city's own vibe line and company names), the roster's top three by OVR with their
//   archetypes (sim.js teamRoster), Contending / Developing / Rebuilding (frontoffice.js ctx.strat, the same tag the
//   team screen shows), the head coach's style and the offense he runs (coach.js teamIdentity), the GM's type, risk /
//   ego / business and reputation (frontoffice.js gmView), title banners (sim.js teamHistory) and your name and number.
// The places are what changes from team to team: each city has its own geography, weather, light, architecture and
// landmarks (PLACES below, read from the city's vibe in endorse.js), and the facility, hallway and locker room are built
// in the style its market and its city call for. Nothing here touches the save; ui.js decides when it plays.
//
// HR.Arrival.view(st, o) -> everything the cinematic shows, from the save (o: { tid, from, how })
// HR.Arrival.run(v, ctx) -> Promise that resolves when the cinematic ends (ctx: { app, Snd, music })
// HR.Arrival.place(id)   -> the place profile of a team (for tests)
// Built from arrival-src/ (sh arrival-src/build.sh).
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined';
  var HR = isBrowser ? (window.HR = window.HR || {}) : {};
  function TH() { return isBrowser ? window.THREE : null; }
  function SP() { return isBrowser && window.HR && window.HR.Sprites; }

  // ------------------------------------------------------------------ small helpers
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function smoother(t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }
  function ease(t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pick(r, a) { return a[Math.floor(r() * a.length) % a.length]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hexN(h, d) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ''); return m ? parseInt(m[1], 16) : (d == null ? 0x888888 : d); }
  function rgbOf(h) { var n = hexN(h); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mixHex(a, b, t) { var A = rgbOf(a), B = rgbOf(b); return '#' + [0, 1, 2].map(function (i) { var v = Math.round(lerp(A[i], B[i], t)); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function lum(h) { var c = rgbOf(h); return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; }
  function onColor(h) { return lum(h) > 150 ? '#14122b' : '#f4f1ff'; }
  // a colour that reads on a dark screen: very dark team colours are lifted toward their own hue
  function bright(h) { var L = lum(h); return L < 70 ? mixHex(h, '#ffffff', 0.45) : L < 100 ? mixHex(h, '#ffffff', 0.25) : h; }

  // value noise (2D), fbm and ridged noise for the terrain
  var NP = (function () { var r = rng(7731), p = [], i; for (i = 0; i < 256; i++) p[i] = i; for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; } var q = new Float32Array(512); for (i = 0; i < 512; i++) q[i] = p[i & 255] / 255; return { p: p.concat(p), v: q }; })();
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, P = NP.p, V = NP.v;
    var a = V[P[(P[xi & 255] + yi) & 511]], b = V[P[(P[(xi + 1) & 255] + yi) & 511]], c = V[P[(P[xi & 255] + yi + 1) & 511]], d = V[P[(P[(xi + 1) & 255] + yi + 1) & 511]];
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
  }
  function fbm(x, y, oct) { var s = 0, a = 0.5, f = 1, n = 0; for (var i = 0; i < (oct || 4); i++) { s += a * vnoise(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= 0.5; f *= 2.03; } return s / n; }
  function ridged(x, y, oct) { var s = 0, a = 0.5, f = 1, n = 0; for (var i = 0; i < (oct || 5); i++) { var v = 1 - Math.abs(vnoise(x * f + i * 31.7, y * f + i * 11.3)); s += a * v * v; n += a; a *= 0.5; f *= 2.1; } return s / n; }

  // ------------------------------------------------------------------ the places
  // One entry per team id, read from that city's vibe (endorse.js CITY) and its name. These only decide how a place
  // LOOKS; nothing in the game reads them.
  //   tod   light: dawn | morning | noon | afternoon | golden | sunset | dusk | night | overcast
  //   wx    air: clear | haze | mist | fog | snow | smog | heat | dust | fireflies
  //   water sea | bay | lake | river | marsh | none      relief: flat | hills | mountains | alps | cliffs | mesas | valley
  //   ground green | autumn | dry | desert | redrock | snow | marsh | wheat | meadow | forest | tropic
  //   arch  the city's buildings      trees  the trees around it (and how many)
  //   lm    landmarks                 fac    the training facility's style (its interior follows)
  var PLACES = {
    irn: { tod: 'golden', wx: 'haze', water: 'bay', relief: 'hills', ground: 'green', arch: 'classic', trees: ['oak', 0.5], lm: ['marina', 'lighthouse', 'clocktower', 'yachts'], fac: 'glass', line: 'Old money on the harbor.' },
    red: { tod: 'sunset', wx: 'haze', water: 'sea', relief: 'hills', ground: 'dry', arch: 'stucco', trees: ['palm', 0.7], lm: ['pier', 'ferris', 'beach', 'surf'], fac: 'coastal', line: 'Sunset everything.' },
    rav: { tod: 'night', wx: 'mist', water: 'river', relief: 'flat', ground: 'green', arch: 'neon', trees: ['oak', 0.15], lm: ['bridge', 'neonsigns', 'searchlights'], fac: 'glass', line: 'The city that never sleeps.' },
    nor: { tod: 'overcast', wx: 'snow', water: 'sea', relief: 'mountains', ground: 'snow', arch: 'port', trees: ['pine', 0.6], lm: ['cranes', 'fishboats', 'lighthouse'], fac: 'port', line: 'A cold northern port.' },
    zep: { tod: 'noon', wx: 'clear', water: 'river', relief: 'flat', ground: 'green', arch: 'glass', trees: ['oak', 0.3], lm: ['spire', 'suspension', 'helis'], fac: 'glass', line: 'Skyscrapers all the way up.' },
    mos: { tod: 'golden', wx: 'haze', water: 'sea', relief: 'hills', ground: 'tropic', arch: 'resort', trees: ['palm', 0.8], lm: ['palace', 'yachts', 'beach'], fac: 'coastal', line: 'Sun, palm trees and royalty.' },
    kes: { tod: 'morning', wx: 'clear', water: 'sea', relief: 'cliffs', ground: 'green', arch: 'shingle', trees: ['windswept', 0.3], lm: ['lighthouse', 'airshow', 'hangar'], fac: 'shingle', line: 'Windy cliffs and an air show every summer.' },
    gln: { tod: 'afternoon', wx: 'haze', water: 'none', relief: 'hills', ground: 'autumn', arch: 'college', trees: ['autumn', 1.0], lm: ['belltower', 'quad'], fac: 'brick', line: 'A leafy college town.' },
    cal: { tod: 'morning', wx: 'fog', water: 'bay', relief: 'hills', ground: 'green', arch: 'shingle', trees: ['pine', 0.6], lm: ['sailboats', 'ferry', 'pier'], fac: 'shingle', line: 'A working fishing bay.' },
    fro: { tod: 'overcast', wx: 'snow', water: 'none', relief: 'alps', ground: 'snow', arch: 'chalet', trees: ['snowpine', 1.0], lm: ['skilift', 'chalets'], fac: 'lodge', line: 'Snow nine months a year.' },
    dun: { tod: 'dusk', wx: 'smog', water: 'river', relief: 'hills', ground: 'dry', arch: 'factory', trees: ['oak', 0.3], lm: ['smokestacks', 'glassworks', 'watertower', 'truss'], fac: 'brick', line: 'The old factory town that made the lanterns.' },
    brw: { tod: 'morning', wx: 'clear', water: 'lake', relief: 'hills', ground: 'green', arch: 'modern', trees: ['oak', 0.8], lm: ['kayaks', 'parks', 'sailboats'], fac: 'clean', line: 'Clear lakes and green parks.' },
    emb: { tod: 'sunset', wx: 'smog', water: 'river', relief: 'hills', ground: 'dry', arch: 'factory', trees: ['oak', 0.2], lm: ['steelmill', 'smokestacks', 'truss'], fac: 'brick', line: 'A steel city built around a forge.' },
    jun: { tod: 'afternoon', wx: 'heat', water: 'none', relief: 'mountains', ground: 'desert', arch: 'adobe', trees: ['juniper', 0.6], lm: ['solar', 'adobemission'], fac: 'adobe', line: 'High desert, turquoise and chiles.' },
    sal: { tod: 'sunset', wx: 'haze', water: 'marsh', relief: 'flat', ground: 'marsh', arch: 'stilts', trees: ['cypress', 0.4], lm: ['airboats', 'stilthouses', 'shrimpboats'], fac: 'bayou', line: 'Salt marshes and the gulf.' },
    cob: { tod: 'dusk', wx: 'clear', water: 'sea', relief: 'flat', ground: 'green', arch: 'tech', trees: ['oak', 0.25], lm: ['cranes', 'containers', 'mills'], fac: 'brick', line: 'A shipping harbor turned tech hub.' },
    sol: { tod: 'noon', wx: 'clear', water: 'sea', relief: 'hills', ground: 'tropic', arch: 'colonial', trees: ['palm', 0.8], lm: ['fort', 'pirateship', 'beach'], fac: 'shingle', line: 'An old pirate port turned beach town.' },
    thw: { tod: 'morning', wx: 'mist', water: 'river', relief: 'hills', ground: 'meadow', arch: 'oldworld', trees: ['oak', 0.7], lm: ['cathedral', 'racecourse', 'roses'], fac: 'stone', line: 'Rose gardens, tea rooms and the spring horse race.' },
    stf: { tod: 'night', wx: 'clear', water: 'none', relief: 'hills', ground: 'dry', arch: 'modern', trees: ['juniper', 0.3], lm: ['observatory', 'rocket', 'diner'], fac: 'clean', line: 'Home of the big observatory.' },
    hic: { tod: 'morning', wx: 'clear', water: 'lake', relief: 'alps', ground: 'green', arch: 'mountain', trees: ['pine', 0.9], lm: ['turbines', 'gondola'], fac: 'lodge', line: 'A mountain city with wind turbines on the ridge.' },
    blm: { tod: 'golden', wx: 'dust', water: 'none', relief: 'mesas', ground: 'redrock', arch: 'western', trees: ['juniper', 0.3], lm: ['rodeo', 'solar', 'windmill'], fac: 'adobe', line: 'Mesas and rodeos.' },
    slv: { tod: 'afternoon', wx: 'haze', water: 'lake', relief: 'hills', ground: 'dry', arch: 'artsy', trees: ['palm', 0.5], lm: ['skatepark', 'murals', 'reservoirdam'], fac: 'clean', line: 'The artsy side of the league.' },
    oak: { tod: 'morning', wx: 'mist', water: 'river', relief: 'valley', ground: 'forest', arch: 'timber', trees: ['pine', 1.2], lm: ['lumbermill', 'logs'], fac: 'lodge', line: 'Deep forests and lumber yards.' },
    cyp: { tod: 'dusk', wx: 'haze', water: 'river', relief: 'flat', ground: 'marsh', arch: 'creole', trees: ['cypress', 0.9], lm: ['riverboat', 'lanterns', 'jazzhall'], fac: 'bayou', line: 'Bayou and brass bands.' },
    lum: { tod: 'dusk', wx: 'fireflies', water: 'none', relief: 'hills', ground: 'meadow', arch: 'farm', trees: ['oak', 0.5], lm: ['fair', 'barns', 'hives'], fac: 'barn', line: 'Rural meadows and fireflies in June.' },
    ash: { tod: 'morning', wx: 'mist', water: 'river', relief: 'valley', ground: 'forest', arch: 'cabin', trees: ['redwood', 1.3], lm: ['cabins', 'creamery'], fac: 'lodge', line: 'Giant trees and quiet roads.' },
    tal: { tod: 'golden', wx: 'clear', water: 'none', relief: 'flat', ground: 'wheat', arch: 'farm', trees: ['oak', 0.12], lm: ['elevator', 'silos', 'tractor'], fac: 'barn', line: 'Wheat fields to the horizon.' },
    ves: { tod: 'night', wx: 'mist', water: 'lake', relief: 'hills', ground: 'forest', arch: 'victorian', trees: ['darkpine', 1.2], lm: ['hauntedhouse', 'lanterns'], fac: 'lodge', line: 'Pine woods and ghost stories.' },
    gra: { tod: 'morning', wx: 'haze', water: 'river', relief: 'hills', ground: 'green', arch: 'mill', trees: ['oak', 0.7], lm: ['watermill', 'stonebridge'], fac: 'mill', line: 'A mill town on the river.' },
    cpl: { tod: 'sunset', wx: 'dust', water: 'none', relief: 'mesas', ground: 'desert', arch: 'western', trees: ['juniper', 0.2], lm: ['railroad', 'watertower', 'depot'], fac: 'adobe', line: 'An old railroad stop.' }
  };
  var DEF_PLACE = { tod: 'afternoon', wx: 'haze', water: 'none', relief: 'hills', ground: 'green', arch: 'modern', trees: ['oak', 0.5], lm: [], fac: 'clean', line: '' };
  function place(id) { var p = PLACES[String(id || '').toLowerCase()] || DEF_PLACE, o = {}; for (var k in p) o[k] = p[k]; o.id = String(id || ''); return o; }

  // ------------------------------------------------------------------ the view: everything the cinematic shows, from the save
  var MKT_WORD = { big: 'BIG', mid: 'MID-SIZE', small: 'SMALL' };
  var STRAT_WORD = { contend: 'CONTENDING', middle: 'DEVELOPING', rebuild: 'REBUILDING' };
  // v80 the part of a view the city is built from: the team, its place, its market and the names on its signs. A draft
  // night knows the team long before the career exists, so the city can be made ahead (10-show.js, prepare).
  function brandNamesOf(cos) { return (cos || []).map(function (x) { return { name: x.name, c1: x.c1 || x.color || null, c2: x.c2 || null, shoe: !!x.shoe }; }); }
  function teamOfView(t) { return { id: t.id, city: t.city, name: t.name, abbr: t.abbr, primary: t.primary, secondary: t.secondary, emblem: t.emblem }; }
  function cityView(t) {
    if (!t || !t.id) return null;
    var FO = isBrowser ? window.HR.FO : null, E = isBrowser ? window.HR.Endorse : null, market = 'mid', cos = [];
    try { market = (t.fo && t.fo.market) || (FO && FO.marketFor ? FO.marketFor(t.id) : 'mid'); } catch (e) { market = 'mid'; }
    try { cos = E && E.companiesFor ? E.companiesFor(t, market) : []; } catch (e) { cos = []; }
    return { team: teamOfView(t), place: place(t.id), market: market, brandNames: brandNamesOf(cos), cityOnly: true };
  }
  // two views build the same city when this matches
  function cityKey(v) { try { return JSON.stringify([v.team, v.place, v.market, v.brandNames]); } catch (e) { return ''; } }
  function view(st, o) {
    o = o || {};
    var S = isBrowser ? window.HR.Sim : null, E = isBrowser ? window.HR.Endorse : null;
    if (!isBrowser) { try { S = require('./sim.js'); E = require('./endorse.js'); } catch (e) { /* tests only */ } }
    if (!S || !st || !st.player) return null;
    var call = function (fn) { try { return typeof S[fn] === 'function' ? S[fn].apply(S, [].slice.call(arguments, 1)) : null; } catch (e) { return null; } };
    var tid = o.tid || st.player.teamId, t = call('team', st, tid) || (st.league.teams || []).filter(function (x) { return x.id === tid; })[0];
    if (!t) return null;
    var fin = call('financeView', st, t.id) || {}, market = fin.market || (t.fo && t.fo.market) || 'mid';
    var cos = [];
    try { cos = E && E.companies ? E.companies(st, t.id) : []; } catch (e) { cos = []; }
    var vibe = (E && E.CITY && E.CITY[t.id] && E.CITY[t.id].vibe) || '';
    var roster = call('teamRoster', st, t.id) || t.roster || [];
    var mates = roster.filter(function (p) { return p && !p.isMe; }).sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); });
    var top = mates.slice(0, 3).map(function (p) {
      return { name: p.name, first: p.first, last: p.last, ovr: Math.round(p.ovr || 0), pos: p.pos || p.position || '', number: p.number, look: p.look || {},
        arch: (p.archetype && (p.archetype.name || p.archetype)) || '', superstar: !!p.superstar, nick: p.nickname || null };
    });
    var idn = call('teamIdentity', st, t.id), gm = call('gmView', st, t.id), hist = call('teamHistory', st, t.id) || {};
    var c = t.coach || {};
    var P = st.player, from = o.from ? (call('team', st, o.from) || null) : null;
    var pl = place(t.id);
    return {
      team: teamOfView(t),
      place: pl, vibe: vibe,
      market: market, marketWord: MKT_WORD[market] || 'MID-SIZE', brands: cos.length, brandNames: brandNamesOf(cos),
      strat: fin.strat || 'middle', stratWord: STRAT_WORD[fin.strat] || 'DEVELOPING', champ: fin.champ || 0,
      top: top,
      mates: mates.slice(0, 13).map(function (p) { return { name: p.name, last: p.last || String(p.name || '').split(' ').pop(), number: p.number, look: p.look || {}, pos: p.pos || p.position || '' }; }),
      coach: { name: c.name || 'Head Coach', look: c.look || {}, style: c.style || '', desc: c.desc || '', rating: c.rating, scheme: (idn && idn.scheme) || '', schemeDesc: (idn && idn.desc) || '' },
      gm: gm ? { name: gm.name, look: gm.look || {}, type: gm.type, typeDesc: gm.typeDesc, risk: gm.risk, ego: gm.ego, biz: gm.biz, repWord: gm.repWord, tags: gm.tags || [], traits: gm.traits || [] } : null,
      titles: (hist.titles || []).slice(-8).map(function (s) { return call('yearOf', s) || s; }), legend: hist.legend ? { name: hist.legend.name, nick: hist.legend.nick, number: hist.legend.number } : null,
      me: { name: P.name, last: String(P.name || '').split(' ').pop(), number: P.number, look: P.look || {}, pos: P.position },
      how: o.how || 'signed', from: from ? { id: from.id, city: from.city, name: from.name } : null,
      year: call('yearOf', st.season) || st.season
    };
  }

  // ------------------------------------------------------------------ light: one preset per time of day
  // el/az: the sun (or the moon at night) in degrees; az is measured from the direction the city is seen from, so the
  // low suns of golden hour and sunset sit in the picture. zen/hor: the sky. fog: the far air. lights: windows and
  // street lights (0..1). Colours are the scene's own (no gamma step): the post pass grades them.
  var LIGHT = {
    dawn:      { el: 5,   az: 35,  sun: '#ffb08a', sunI: 1.5, sky: '#8fa3d8', gnd: '#5a4a50', hemiI: 0.62, zen: '#2c4f8e', hor: '#f3b494', fog: '#d4a49a', lights: 0.45, stars: 0.05, cloud: 0.35, exp: 1.0, disc: 1, glow: 1.0 },
    morning:   { el: 24,  az: 50,  sun: '#fff1da', sunI: 2.1, sky: '#b4cff7', gnd: '#6a6450', hemiI: 0.72, zen: '#3c72c6', hor: '#cfe1f3', fog: '#c6d6e6', lights: 0, stars: 0, cloud: 0.3, exp: 1.0, disc: 0.5, glow: 0.5 },
    noon:      { el: 64,  az: 70,  sun: '#fffaf0', sunI: 1.75, sky: '#c4daff', gnd: '#7a7260', hemiI: 0.7, zen: '#2e69d6', hor: '#bcd7f3', fog: '#c2d4e8', lights: 0, stars: 0, cloud: 0.32, exp: 0.9, disc: 0, glow: 0.25 },
    afternoon: { el: 36,  az: 60,  sun: '#fff0d8', sunI: 2.2, sky: '#bed3fa', gnd: '#7a6a58', hemiI: 0.72, zen: '#3871cd', hor: '#d6e2ee', fog: '#ccd8e2', lights: 0, stars: 0, cloud: 0.35, exp: 1.0, disc: 0.3, glow: 0.45 },
    golden:    { el: 9,   az: 28,  sun: '#ffbd6a', sunI: 2.2, sky: '#a3b5df', gnd: '#6a5040', hemiI: 0.58, zen: '#3a60b5', hor: '#ffd096', fog: '#e6c296', lights: 0.25, stars: 0, cloud: 0.3, exp: 1.0, disc: 1, glow: 1.2 },
    sunset:    { el: 2.5, az: 22,  sun: '#ff8746', sunI: 1.9, sky: '#8a88c6', gnd: '#5a3a3a', hemiI: 0.55, zen: '#29398a', hor: '#ff9658', fog: '#e09070', lights: 0.65, stars: 0.02, cloud: 0.4, exp: 1.02, disc: 1, glow: 1.6 },
    dusk:      { el: -4,  az: 25,  sun: '#ff9a6a', sunI: 0.6, sky: '#6070b0', gnd: '#3a3040', hemiI: 0.9, zen: '#0f1b47', hor: '#dc7c66', fog: '#5e5272', lights: 1, stars: 0.3, cloud: 0.3, exp: 1.08, disc: 0, glow: 1.4 },
    night:     { el: 34,  az: -40, sun: '#9cb2ff', sunI: 0.85, sky: '#3a4a80', gnd: '#1c1a26', hemiI: 0.75, zen: '#040a1d', hor: '#1b2650', fog: '#182040', lights: 1, stars: 1, cloud: 0.18, exp: 1.12, disc: 0, glow: 0.3, moon: 1 },
    overcast:  { el: 26,  az: 40,  sun: '#e6ecf4', sunI: 1.0, sky: '#c6ced9', gnd: '#6a6c70', hemiI: 1.0, zen: '#8894a6', hor: '#c6ccd4', fog: '#bec4cc', lights: 0.35, stars: 0, cloud: 1, exp: 1.0, disc: 0, glow: 0.1 }
  };
  // the air: how thick the far fog is (FogExp2 density) and what it adds
  var AIR = { clear: { d: 0.00042 }, haze: { d: 0.00078 }, mist: { d: 0.0011, mist: 1 }, fog: { d: 0.0019, mist: 1 }, snow: { d: 0.0015, snow: 1 },
    smog: { d: 0.0011, tint: '#9a7a64' }, heat: { d: 0.00045, tint: '#e8c8a0' }, dust: { d: 0.00095, tint: '#d49a6a' }, fireflies: { d: 0.0007, flies: 1 } };

  // ------------------------------------------------------------------ the renderer and its post pass
  // Scenes are drawn into a multisampled target, then one full-screen pass adds bloom, a soft highlight shoulder,
  // the scene's grade, a vignette, a breath of chromatic fringe and film grain, and dissolves between two scenes.
  var R = null;
  var FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function gfxInit(canvas) {
    var T = TH(); if (!T) return null;
    var rd;
    try { rd = new T.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { return null; }
    rd.setPixelRatio(1);
    rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFSoftShadowMap; rd.shadowMap.autoUpdate = true;
    rd.localClippingEnabled = true;
    rd.autoClear = true;
    R = { rd: rd, w: 0, h: 0, pr: 1, gl2: !!(rd.capabilities && rd.capabilities.isWebGL2) };
    var fsGeo = new T.PlaneGeometry(2, 2);
    R.fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    R.fsScene = new T.Scene(); R.fsQuad = new T.Mesh(fsGeo, null); R.fsQuad.frustumCulled = false; R.fsScene.add(R.fsQuad);
    R.bright = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: null }, th: { value: 0.72 } }, vertexShader: FS_VERT,
      fragmentShader: 'uniform sampler2D tD; uniform float th; varying vec2 vUv; void main(){ vec3 c = texture2D(tD, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(th, th + 0.35, l), 1.0); }' });
    R.blur = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: null }, dir: { value: new T.Vector2() } }, vertexShader: FS_VERT,
      fragmentShader: 'uniform sampler2D tD; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 c = texture2D(tD, vUv).rgb * 0.2270;' +
        ' c += texture2D(tD, vUv + dir * 1.3846).rgb * 0.3162; c += texture2D(tD, vUv - dir * 1.3846).rgb * 0.3162;' +
        ' c += texture2D(tD, vUv + dir * 3.2308).rgb * 0.0703; c += texture2D(tD, vUv - dir * 3.2308).rgb * 0.0703; gl_FragColor = vec4(c, 1.0); }' });
    R.comp = new T.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { tA: { value: null }, tB: { value: null }, tBl: { value: null }, tBl2: { value: null }, mixK: { value: 0 }, bloom: { value: 0.55 }, bloomB: { value: 0.55 },
        lift: { value: new T.Vector3(0, 0, 0) }, gain: { value: new T.Vector3(1, 1, 1) }, sat: { value: 1.05 }, liftB: { value: new T.Vector3(0, 0, 0) }, gainB: { value: new T.Vector3(1, 1, 1) }, satB: { value: 1.05 },
        exposure: { value: 1 }, exposureB: { value: 1 }, vig: { value: 0.32 }, grain: { value: 0.035 }, time: { value: 0 }, fade: { value: 0 }, fadeCol: { value: new T.Vector3(0, 0, 0) }, res: { value: new T.Vector2(1, 1) }, ca: { value: 1 } },
      vertexShader: FS_VERT,
      fragmentShader: [
        'uniform sampler2D tA, tB, tBl, tBl2; uniform float mixK, bloom, bloomB, sat, satB, exposure, exposureB, vig, grain, time, fade, ca; uniform vec3 lift, gain, liftB, gainB, fadeCol; uniform vec2 res; varying vec2 vUv;',
        'vec3 shoulder(vec3 x){ vec3 t = max(x - 0.74, 0.0); return min(x, vec3(0.74)) + t / (1.0 + t * 2.0); }',
        'vec3 grade(vec3 c, vec3 l, vec3 g, float s){ c = c * g + l * (1.0 - c); float y = dot(c, vec3(0.299, 0.587, 0.114)); return mix(vec3(y), c, s); }',
        'vec3 look(sampler2D t, sampler2D bl, vec2 uv, float bk, float ex, vec3 l, vec3 g, float s){',
        '  vec2 d = (uv - 0.5); float r2 = dot(d, d); vec2 off = d * r2 * 0.006 * ca;',
        '  vec3 c = vec3(texture2D(t, uv - off).r, texture2D(t, uv).g, texture2D(t, uv + off).b);',
        '  c += texture2D(bl, uv).rgb * bk;',
        '  c = shoulder(c * ex);',
        '  return grade(c, l, g, s); }',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
        'void main(){',
        '  vec3 a = look(tA, tBl, vUv, bloom, exposure, lift, gain, sat);',
        '  vec3 c = a;',
        '  if (mixK > 0.001) { vec3 b = look(tB, tBl2, vUv, bloomB, exposureB, liftB, gainB, satB); c = mix(a, b, smoothstep(0.0, 1.0, mixK)); }',
        '  vec2 d = vUv - 0.5; d.x *= res.x / res.y; float v = smoothstep(0.95, 0.25, length(d) * 1.05); c *= mix(1.0 - vig, 1.0, v);',
        '  c += (hash(vUv * res + fract(time * 13.7) * 100.0) - 0.5) * grain;',
        '  c = mix(c, fadeCol, fade);',
        '  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }'
      ].join('\n') });
    return R;
  }
  function rtMake(w, h, msaa) {
    var T = TH(), o = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, depthBuffer: true, stencilBuffer: false };
    if (R.gl2 && T.WebGLMultisampleRenderTarget && msaa) { var m = new T.WebGLMultisampleRenderTarget(w, h, o); m.samples = 4; return m; }
    return new T.WebGLRenderTarget(w, h, o);
  }
  function gfxSize(w, h, pr) {
    if (!R || (w === R.w && h === R.h && pr === R.pr)) return;
    R.w = w; R.h = h; R.pr = pr;
    R.rd.setSize(w, h, false);
    var W = Math.max(8, Math.round(w * pr)), H = Math.max(8, Math.round(h * pr));
    ['rtA', 'rtB', 'bA', 'bB', 'bC', 'bD'].forEach(function (k) { if (R[k]) R[k].dispose(); });
    R.rtA = rtMake(W, H, true); R.rtB = rtMake(W, H, true);
    var bw = Math.max(8, Math.round(W / 4)), bh = Math.max(8, Math.round(H / 4));
    R.bA = rtMake(bw, bh, false); R.bB = rtMake(bw, bh, false); R.bC = rtMake(bw, bh, false); R.bD = rtMake(bw, bh, false);
    R.comp.uniforms.res.value.set(W, H);
  }
  function fsPass(mat, dst) { R.fsQuad.material = mat; R.rd.setRenderTarget(dst); R.rd.render(R.fsScene, R.fsCam); }
  function bloomOf(src, a, b) {
    var u = R.blur.uniforms;
    R.bright.uniforms.tD.value = src.texture; fsPass(R.bright, a);
    u.tD.value = a.texture; u.dir.value.set(1.2 / a.width, 0); fsPass(R.blur, b);
    u.tD.value = b.texture; u.dir.value.set(0, 1.2 / a.height); fsPass(R.blur, a);
    u.tD.value = a.texture; u.dir.value.set(3.0 / a.width, 0); fsPass(R.blur, b);
    u.tD.value = b.texture; u.dir.value.set(0, 3.0 / a.height); fsPass(R.blur, a);
    return a;
  }
  function setLook(U, k, g) {
    var s = k ? 'B' : '';
    U['lift' + s].value.set(g.lift[0], g.lift[1], g.lift[2]); U['gain' + s].value.set(g.gain[0], g.gain[1], g.gain[2]);
    U['sat' + s].value = g.sat; U[(k ? 'exposureB' : 'exposure')].value = g.exp; U[(k ? 'bloomB' : 'bloom')].value = g.bloom;
  }
  // draw one frame: shot A (and shot B dissolving in over it when mixK > 0)
  function gfxFrame(A, B, mixK, fx) {
    var rd = R.rd, U = R.comp.uniforms;
    if (A.pre) A.pre();
    rd.setRenderTarget(R.rtA); rd.clear(); rd.render(A.scene, A.cam);
    var blA = bloomOf(R.rtA, R.bA, R.bB);
    U.tA.value = R.rtA.texture; U.tBl.value = blA.texture; setLook(U, 0, A.grade);
    U.mixK.value = 0;
    if (B && mixK > 0.001) {
      if (B.pre) B.pre();
      rd.setRenderTarget(R.rtB); rd.clear(); rd.render(B.scene, B.cam);
      var blB = bloomOf(R.rtB, R.bC, R.bD);
      U.tB.value = R.rtB.texture; U.tBl2.value = blB.texture; setLook(U, 1, B.grade); U.mixK.value = mixK;
    }
    U.time.value = fx.t; U.fade.value = fx.fade || 0; U.fadeCol.value.set(fx.fc ? fx.fc[0] : 0, fx.fc ? fx.fc[1] : 0, fx.fc ? fx.fc[2] : 0);
    U.vig.value = fx.vig == null ? 0.34 : fx.vig;
    fsPass(R.comp, null);
  }
  function gfxDispose() {
    if (!R) return;
    ['rtA', 'rtB', 'bA', 'bB', 'bC', 'bD'].forEach(function (k) { if (R[k]) R[k].dispose(); });
    [R.bright, R.blur, R.comp].forEach(function (m) { m.dispose(); });
    try { R.rd.dispose(); if (R.rd.forceContextLoss) R.rd.forceContextLoss(); } catch (e) {}
    R = null;
  }
  // the grade of a scene from its light: a warm low sun warms the picture, night cools it, overcast flattens it
  function gradeFor(L, extra) {
    var g = { lift: [0.0, 0.0, 0.0], gain: [1, 1, 1], sat: 1.06, exp: L.exp || 1, bloom: 0.5 };
    var w = rgbOf(L.sun), k = 0.05;
    g.gain = [1 + (w[0] / 255 - 0.85) * k * 2, 1 + (w[1] / 255 - 0.85) * k, 1 + (w[2] / 255 - 0.85) * k * 2];
    if (L === LIGHT.night || L === LIGHT.dusk) { g.lift = [0.01, 0.012, 0.03]; g.bloom = 0.85; g.sat = 1.1; }
    if (L === LIGHT.golden || L === LIGHT.sunset) { g.lift = [0.03, 0.012, 0.0]; g.bloom = 0.65; g.sat = 1.1; }
    if (L === LIGHT.overcast) { g.sat = 0.9; g.lift = [0.015, 0.018, 0.024]; }
    if (extra) for (var key in extra) g[key] = extra[key];
    return g;
  }

  // ------------------------------------------------------------------ materials and meshes
  function col(h) { return new (TH().Color)(h); }
  function std(o) { var T = TH(); var m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.0 }); for (var k in o) { if (k === 'color' || k === 'emissive') m[k].set(o[k]); else m[k] = o[k]; } return m; }
  function lam(o) { var T = TH(); var m = new T.MeshLambertMaterial({ color: 0xffffff }); for (var k in o) { if (k === 'color' || k === 'emissive') m[k].set(o[k]); else m[k] = o[k]; } return m; }
  function bas(o) { var T = TH(); var m = new T.MeshBasicMaterial({ color: 0xffffff }); for (var k in o) { if (k === 'color') m[k].set(o[k]); else m[k] = o[k]; } return m; }
  function mesh(geo, mat, x, y, z, parent, shadow) {
    var m = new (TH().Mesh)(geo, mat); if (x != null) m.position.set(x, y, z);
    if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; }
    if (parent) parent.add(m); return m;
  }
  function boxG(w, h, d) { var g = new (TH().BoxGeometry)(w, h, d); g.translate(0, h / 2, 0); return g; }   // a box standing on y = 0
  function cvTex(c, rep, lin) {
    var T = TH(), t = new T.CanvasTexture(c);
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; if (rep.length) t.repeat.set(rep[0], rep[1]); }
    if (lin === 'px') { t.magFilter = T.NearestFilter; t.minFilter = T.LinearFilter; t.generateMipmaps = false; }
    else { t.anisotropy = 4; }
    return t;
  }
  var GLOW = null;
  function glowTex() {
    if (GLOW) return GLOW;
    var c = mk(128, 128), g = c.getContext('2d'), rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.18, 'rgba(255,255,255,0.75)'); rg.addColorStop(0.45, 'rgba(255,255,255,0.18)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    GLOW = cvTex(c); GLOW.userData = { keep: 1 }; return GLOW;
  }
  function glowSprite(color, size, op, parent, x, y, z) {
    var T = TH(), s = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: col(color), blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: op == null ? 1 : op, fog: false }));
    s.scale.set(size, size, 1); if (x != null) s.position.set(x, y, z); if (parent) parent.add(s); return s;
  }
  // a cloud of glowing points (street lights, windows far away, fireflies, snow): one draw call
  function pointCloud(pts, colors, size, o) {
    var T = TH(), g = new T.BufferGeometry(), n = pts.length / 3;
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    var m = new T.PointsMaterial({ size: size, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, fog: !!(o && o.fog), opacity: (o && o.op) || 1 });
    var p = new T.Points(g, m); p.frustumCulled = false; p.userData.n = n; return p;
  }

  // ------------------------------------------------------------------ the sky
  var SKY_FRAG = [
    'uniform vec3 zen, hor, gnd, sunCol, sunDir, cloudCol, cloudShade; uniform float cloud, stars, time, disc, glow, milky, moon; varying vec3 vDir;',
    'float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }',
    'float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * n3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }',
    'void main(){',
    '  vec3 d = normalize(vDir); float y = d.y; vec3 sd = normalize(sunDir); float mu = dot(d, sd);',
    '  float t = pow(1.0 - clamp(y, 0.0, 1.0), 3.2);',
    '  vec3 c = mix(zen, hor, t);',
    '  if (y < 0.0) c = mix(hor, gnd, smoothstep(0.0, 0.3, -y));',
    '  vec2 hd = normalize(d.xz + 1e-5), s2 = normalize(sd.xz + 1e-5); float az = max(dot(hd, s2), 0.0);',
    '  c += sunCol * pow(az, 5.0) * exp(-abs(y) * 7.0) * 0.55 * glow;',
    '  c += sunCol * (pow(max(mu, 0.0), 10.0) * 0.4 + pow(max(mu, 0.0), 90.0) * 0.8) * glow;',
    '  c += sunCol * smoothstep(0.99935, 0.99965, mu) * 4.0 * disc;',
    '  if (moon > 0.0) { c += vec3(0.85, 0.9, 1.0) * smoothstep(0.99955, 0.99975, mu) * 1.6 * moon; c += vec3(0.4, 0.5, 0.8) * pow(max(mu, 0.0), 60.0) * 0.5 * moon; }',
    '  if (stars > 0.0 && y > 0.0) {',
    '    vec3 sp = d * 330.0; vec3 cell = floor(sp); float s = h3(cell); vec3 fp = fract(sp) - 0.5;',
    '    float star = step(0.993, s) * smoothstep(0.32, 0.0, length(fp)) * (0.55 + 0.45 * sin(time * (2.0 + s * 5.0) + s * 60.0));',
    '    float band = 0.0;',
    '    if (milky > 0.0) { vec3 ax = normalize(vec3(0.35, 0.55, -0.76)); float g = 1.0 - abs(dot(d, ax)); band = pow(g, 7.0) * (0.35 + 0.9 * fbm(d * 9.0)); star += step(0.985, s) * smoothstep(0.32, 0.0, length(fp)) * band * 1.5; }',
    '    c += vec3(star) * stars * smoothstep(0.0, 0.25, y) * vec3(0.9, 0.95, 1.0);',
    '    c += vec3(0.32, 0.36, 0.55) * band * milky * 0.35 * smoothstep(0.0, 0.3, y);',
    '  }',
    '  if (y > 0.0 && cloud > 0.0) {',
    '    vec2 uv = d.xz / (y + 0.09) * 0.9 + vec2(time * 0.004, time * 0.0015);',
    '    float n = fbm(vec3(uv * 1.35, time * 0.006));',
    '    float lo = 1.0 - cloud * 0.62 - 0.18;',
    '    float cov = smoothstep(lo, lo + 0.22, n);',
    '    float lit = clamp((n - lo) * 1.8 + pow(max(mu, 0.0), 5.0) * 0.8, 0.0, 1.0);',
    '    vec3 cc = mix(cloudCol, cloudShade, lit * 0.85);',
    '    cc += sunCol * pow(max(mu, 0.0), 8.0) * (1.0 - cov) * 0.9 * glow;',
    '    c = mix(c, cc, cov * smoothstep(0.0, 0.14, y) * 0.92);',
    '  }',
    '  gl_FragColor = vec4(c, 1.0); }'
  ].join('\n');
  function sunVec(L, viewAz) {
    var el = L.el * Math.PI / 180, az = (L.az * Math.PI / 180) + (viewAz || 0);
    return new (TH().Vector3)(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  }
  function makeSky(L, sunDir, o) {
    var T = TH(); o = o || {};
    var cloudCol = L === LIGHT.night ? '#1c2440' : L === LIGHT.dusk ? '#3a3654' : L === LIGHT.sunset ? '#ffb27e' : L === LIGHT.golden ? '#ffe1b8' : L === LIGHT.overcast ? '#9aa2b0' : '#f6f8fc';
    var cloudShade = L === LIGHT.night ? '#0c1224' : L === LIGHT.dusk ? '#c07070' : L === LIGHT.sunset ? '#6a4a78' : L === LIGHT.golden ? '#9a8aa0' : L === LIGHT.overcast ? '#d6dbe2' : '#aab6c8';
    var mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { zen: { value: col(L.zen) }, hor: { value: col(o.hor || L.hor) }, gnd: { value: col(o.gnd || L.fog) }, sunCol: { value: col(L.sun) }, sunDir: { value: sunDir.clone() },
        cloudCol: { value: col(cloudCol) }, cloudShade: { value: col(cloudShade) }, cloud: { value: o.cloud != null ? o.cloud : L.cloud }, stars: { value: L.stars || 0 }, time: { value: 0 },
        disc: { value: L.disc || 0 }, glow: { value: L.glow || 0.5 }, milky: { value: o.milky || 0 }, moon: { value: L.moon || 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: SKY_FRAG });
    var m = new T.Mesh(new T.SphereGeometry(1, 48, 24), mat); m.scale.setScalar(5000); m.renderOrder = -10; m.frustumCulled = false;
    m.onBeforeRender = function (r, s, cam) { m.position.copy(cam.position); };
    return m;
  }

  // ------------------------------------------------------------------ water: waves, fresnel sky, sun glitter; the world mirrored under it
  var WATER_VERT = '#include <fog_pars_vertex>\nvarying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}';
  var WATER_FRAG = [
    'uniform vec3 deep, skyZ, skyH, sunCol, sunDir; uniform float time, glitter, alpha, chop; varying vec3 vW;',
    '#include <fog_pars_fragment>',
    'float wv(vec2 p){ return sin(p.x * 0.11 + time * 0.9) * 0.5 + sin(p.y * 0.13 - time * 0.7 + p.x * 0.05) * 0.5 + sin((p.x + p.y) * 0.37 + time * 1.7) * 0.22 + sin((p.x * 0.8 - p.y) * 0.71 - time * 2.3) * 0.12 + sin((p.y * 1.3 + p.x * 0.4) * 1.21 + time * 2.9) * 0.06; }',
    'void main(){',
    '  vec3 V = normalize(cameraPosition - vW); vec2 p = vW.xz; float e = 0.35;',
    '  float h0 = wv(p); vec3 N = normalize(vec3(-(wv(p + vec2(e, 0.0)) - h0) * chop, e, -(wv(p + vec2(0.0, e)) - h0) * chop));',
    '  float dist = length(cameraPosition - vW); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), clamp(dist / 2600.0, 0.0, 0.85)));',
    '  float fres = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0);',
    '  vec3 Rf = reflect(-V, N); vec3 sky = mix(skyH, skyZ, pow(clamp(Rf.y, 0.0, 1.0), 0.55));',
    '  vec3 c = mix(deep, sky, clamp(fres * 0.9, 0.0, 1.0));',
    '  float sp = pow(max(dot(Rf, normalize(sunDir)), 0.0), 260.0); c += sunCol * sp * glitter * 5.0;',
    '  c += sunCol * pow(max(dot(Rf, normalize(sunDir)), 0.0), 18.0) * glitter * 0.12;',
    '  gl_FragColor = vec4(c, clamp(alpha + fres * 0.25, 0.0, 1.0));',
    '#include <fog_fragment>',
    '}'
  ].join('\n');
  function makeWater(L, sunDir, size, deepCol, o) {
    var T = TH(); o = o || {};
    var U = T.UniformsUtils.merge([T.UniformsLib.fog, { deep: { value: col(deepCol) }, skyZ: { value: col(L.zen) }, skyH: { value: col(L.hor) }, sunCol: { value: col(L.sun) },
      sunDir: { value: sunDir.clone() }, time: { value: 0 }, glitter: { value: o.glitter != null ? o.glitter : 1 }, alpha: { value: o.alpha != null ? o.alpha : 0.62 }, chop: { value: o.chop || 1.0 } }]);
    var m = new T.ShaderMaterial({ uniforms: U, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, fog: true, transparent: true, depthWrite: true });
    var w = new T.Mesh(new T.PlaneGeometry(size, size, 1, 1), m); w.rotation.x = -Math.PI / 2; w.position.y = 0; w.renderOrder = 2; w.receiveShadow = false;
    return w;
  }

  // ------------------------------------------------------------------ the game's own sprites, standing in the 3D world
  var PX = 1.98 / 64;   // metres per sprite pixel: the same scale as the arena (a 6'6" player stands 1.98 m)
  // an actor: a camera-facing billboard whose canvas is asked for every frame (cached textures). draw(pose, frame) -> canvas
  function actor(parent, draw, o) {
    var T = TH(); o = o || {};
    var A = { x: 0, y: 0, z: 0, pose: o.pose || 'idle', frame: 0, ft: 0, fps: 6, flip: 1, vis: true, tint: col(o.tint || '#ffffff'), tex: {}, draw: draw, h: 1, w: 1, face: o.face != null ? o.face : 1, crop: 0 };
    A.mat = new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, side: T.DoubleSide, fog: o.fog !== false });
    var g = new T.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    A.m = new T.Mesh(g, A.mat); A.m.renderOrder = 3; A.m.castShadow = !!o.shadow; parent.add(A.m);
    if (o.shadow) { A.m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: null, alphaTest: 0.5 }); }
    if (o.blob !== false) {
      var bm = new T.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: o.blobOp || 0.5, fog: false });
      A.blob = new T.Mesh(new T.PlaneGeometry(1, 1), bm); A.blob.rotation.x = -Math.PI / 2; A.blob.renderOrder = 2; parent.add(A.blob);
    }
    if (o.mirror) { A.mm = new T.Mesh(g, A.mat); A.mm.renderOrder = 1; o.mirror.add(A.mm); }
    A.texOf = function (p, f) {
      var k = p + ':' + f, t = A.tex[k];
      if (!t) { var c = null; try { c = A.draw(p, f); } catch (e) { c = null; } if (!c) return null; t = A.tex[k] = { t: cvTex(c, null, 'px'), w: c.width, h: c.height }; }
      return t;
    };
    A.set = function (p, f) { if (p !== A.pose) { A.pose = p; A.ft = 0; A.frame = f || 0; } else if (f != null) A.frame = f; };
    A.upd = function (dt, cam, n) {
      if (n && !A.hold) { A.ft += dt; var per = 1 / A.fps; while (A.ft >= per) { A.ft -= per; A.frame = (A.frame + 1) % n; } }
      var t = A.texOf(A.pose, A.frame);
      A.m.visible = !!t && A.vis; if (A.mm) A.mm.visible = A.m.visible; if (A.blob) A.blob.visible = A.m.visible;
      if (!t) return;
      if (A.mat.map !== t.t) { A.mat.map = t.t; A.mat.needsUpdate = true; if (A.m.customDepthMaterial) { A.m.customDepthMaterial.map = t.t; A.m.customDepthMaterial.needsUpdate = true; } }
      A.mat.color.copy(A.tint);
      var sw = t.w * PX, sh = t.h * PX; A.w = sw; A.h = sh;
      A.m.scale.set(sw * A.flip, sh, 1); A.m.position.set(A.x, A.y, A.z);
      var ry = Math.atan2(cam.position.x - A.x, cam.position.z - A.z); A.m.rotation.y = A.face ? ry : A.ry || 0;
      if (A.mm) { A.mm.scale.set(sw * A.flip, sh, 1); A.mm.position.set(A.x, A.y, A.z); A.mm.rotation.y = A.m.rotation.y; }
      if (A.blob) { A.blob.position.set(A.x, 0.012, A.z); A.blob.scale.set(sw * 1.15, sw * 0.55, 1); A.blob.material.opacity = (A.blobOp || 0.5) * clamp(1 - A.y * 1.5, 0, 1); }
    };
    A.dispose = function () { for (var k in A.tex) A.tex[k].t.dispose(); A.tex = {}; };
    return A;
  }
  var BLOB = null;
  function blobTex() {
    if (BLOB) return BLOB;
    var c = mk(64, 64), g = c.getContext('2d'), rg = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    rg.addColorStop(0, 'rgba(0,0,0,0.85)'); rg.addColorStop(0.6, 'rgba(0,0,0,0.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64); BLOB = cvTex(c); BLOB.userData = { keep: 1 }; return BLOB;
  }
  // dispose a scene graph (geometries, materials, textures we made), keeping shared textures
  function disposeTree(o) {
    var seen = new Set();
    o.traverse(function (x) {
      if (x.geometry && !seen.has(x.geometry)) { seen.add(x.geometry); x.geometry.dispose(); }
      var m = x.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(function (mt) {
        if (seen.has(mt)) return; seen.add(mt);
        ['map', 'emissiveMap', 'roughnessMap', 'normalMap', 'bumpMap', 'alphaMap'].forEach(function (k) { var t = mt[k]; if (t && !seen.has(t) && !(t.userData && t.userData.keep)) { seen.add(t); t.dispose(); } });
        if (mt.uniforms) for (var u in mt.uniforms) { var v = mt.uniforms[u].value; if (v && v.isTexture && !seen.has(v) && !(v.userData && v.userData.keep)) { seen.add(v); v.dispose(); } }
        mt.dispose();
      });
    });
  }

  // ------------------------------------------------------------------ the land: one height function per place
  // The city sits at the origin and is first seen from +z (the "front"). Water, when there is water, lies in front of
  // it, so the skyline is seen across it; mountains rise behind it. The training facility gets a flat pad off to the side.
  var GROUND = {
    green:  { low: '#cdb98c', g1: '#5f8a3c', g2: '#476f2e', rock: '#7a7266', snow: '#f1f4f8', snowAt: 420, city: '#8c867c' },
    autumn: { low: '#c8b48a', g1: '#7d8a3a', g2: '#8a6a2e', rock: '#7a6e62', snow: '#f1f4f8', snowAt: 9e9, city: '#8a8278' },
    dry:    { low: '#d6c292', g1: '#9a9162', g2: '#7d7a4e', rock: '#857864', snow: '#f1f4f8', snowAt: 9e9, city: '#8e877a' },
    desert: { low: '#dcc49a', g1: '#cba878', g2: '#b48e62', rock: '#a26c4a', snow: '#f1f4f8', snowAt: 9e9, city: '#b09a7e' },
    redrock:{ low: '#d8a272', g1: '#bf7a50', g2: '#a65e3c', rock: '#8e4a32', snow: '#f1f4f8', snowAt: 9e9, city: '#a88a70' },
    snow:   { low: '#d8dee6', g1: '#eef2f6', g2: '#dfe6ee', rock: '#6c6e76', snow: '#f6f8fb', snowAt: -9e9, city: '#9aa0aa' },
    marsh:  { low: '#8e8c5c', g1: '#6f7f45', g2: '#56683a', rock: '#6e6a58', snow: '#f1f4f8', snowAt: 9e9, city: '#868276' },
    wheat:  { low: '#b8a060', g1: '#d8b45c', g2: '#c49c44', rock: '#8a7a5a', snow: '#f1f4f8', snowAt: 9e9, city: '#8e877a' },
    meadow: { low: '#c8b88c', g1: '#6c9a3e', g2: '#8aa84a', rock: '#7a7266', snow: '#f1f4f8', snowAt: 9e9, city: '#8a847a' },
    forest: { low: '#9a8a62', g1: '#3f6630', g2: '#2f5226', rock: '#6a665c', snow: '#f1f4f8', snowAt: 9e9, city: '#7e7a70' },
    tropic: { low: '#f0dfb0', g1: '#5f9a3a', g2: '#4a8a34', rock: '#8a7a62', snow: '#f1f4f8', snowAt: 9e9, city: '#a8a090' }
  };
  var DEEP = { sea: '#173a55', bay: '#1f4659', lake: '#24505e', river: '#2e4a48', marsh: '#33432e' };
  function landFn(pl, R, F) {
    var cd = R * 0.95 + 45, water = pl.water, rel = pl.relief;
    var hillA = { flat: 3, hills: 26, mountains: 30, alps: 34, cliffs: 10, mesas: 6, valley: 22 }[rel] || 16;
    var mtnA = { flat: 30, hills: 120, mountains: 420, alps: 620, cliffs: 60, mesas: 0, valley: 260 }[rel] || 100;
    var flatK = { flat: 1, hills: 0.82, mountains: 0.9, alps: 0.85, cliffs: 1, mesas: 1, valley: 0.9 }[rel] || 0.85;
    // 0 on land, 1 in open water; also how far the shore is (for beaches)
    function wet(x, z) {
      if (water === 'sea') return smooth((z - (cd + 26 * fbm(x / 300, 3.1, 3))) / 30);
      if (water === 'bay') return smooth((z - (cd + x * x / 1500 + 20 * fbm(x / 260, 7.7, 3))) / 30);
      if (water === 'lake') { var lx = x / 560, lz = (z - (cd + 250)) / 230; return smooth((1 - Math.sqrt(lx * lx + lz * lz)) * 6 + fbm(x / 120, z / 120, 2) * 0.6); }
      if (water === 'river') { var rz = R * 1.02 + 30 + 30 * Math.sin(x / 260) + 20 * fbm(x / 400, 1.3, 2); return smooth((R * 0.1 + 16 - Math.abs(z - rz)) / 10); }
      if (water === 'marsh') { var s = smooth((z - (cd + 520)) / 40); var pools = z > cd * 0.55 ? smooth((fbm(x / 90, z / 90, 3) + 0.04 + (z - cd) / 1600) * 9) : 0; return Math.max(s, pools); }
      return 0;
    }
    function h(x, z) {
      var d = Math.sqrt(x * x + z * z), back = smooth((-z / (d + 1) + 0.25) / 0.9);
      var base = fbm(x / 420 + 3, z / 420 - 2, 4) * hillA + fbm(x / 90, z / 90, 2) * hillA * 0.12;
      var far = smooth((d - R * 1.25) / 600);
      var m = 0;
      if (rel === 'mesas') {
        var mz = fbm(x / 380 + 9, z / 380 - 4, 3), lay = smooth((mz - 0.05) / 0.035) * 70 + smooth((mz - 0.2) / 0.03) * 45;
        m = lay * smooth((d - R * 1.2) / 120) + ridged(x / 900, z / 900, 3) * 120 * smooth((d - 1600) / 800);
      } else if (rel === 'valley') {
        m = (ridged(x / 620, z / 620, 5) * 0.55 + 0.45) * mtnA * smooth((Math.abs(x) - R * 0.9) / 520) * (0.6 + 0.4 * back) + ridged(x / 900, z / 900, 4) * mtnA * 0.6 * far * back;
      } else {
        m = ridged(x / 720, z / 720, 5) * mtnA * far * (rel === 'flat' ? 0.4 : (0.28 + 0.72 * back));
      }
      var y = base + m;
      if (rel === 'cliffs') y = 34 + base * 0.6 + m;
      // the city: flattened (hill towns keep some of their slope)
      var cK = smooth((R * 1.12 - d) / (R * 0.4)) * flatK;
      y = lerp(y, (rel === 'cliffs' ? 34 : 1.5) + base * (1 - flatK) * 0.5, cK);
      if (cK > 0.02) y = Math.max(y, 1.4 * Math.min(1, cK / 0.45));   // the town stands on dry ground
      // the facility's pad
      if (F) { var fd = Math.sqrt((x - F.x) * (x - F.x) + (z - F.z) * (z - F.z)), fk = smooth((110 - fd) / 50); y = lerp(y, F.y, fk); }
      // water carves its basin; cliffs drop straight into the sea
      var w = wet(x, z);
      if (F) { var fd2 = Math.sqrt((x - F.x) * (x - F.x) + (z - F.z) * (z - F.z)); w *= smooth((fd2 - 120) / 40); }
      if (d < R * 0.75 && water !== 'river') w *= smooth((d - R * 0.6) / (R * 0.15));
      if (w > 0) y = rel === 'cliffs' ? lerp(y, -14, smooth(w * 3)) : lerp(y, -7 - w * 4, smooth(w * 1.4));
      else if (y < 0.6) y = 0.6;   // dry land never dips under the water line (the water is one plane)
      return y;
    }
    return { h: h, wet: wet, cd: cd };
  }
  // the ground's colour at a point (height, slope, wetness, a little noise)
  function groundCol(G, pl, x, y, z, slope, w, cityK, out) {
    var c = new (TH().Color)(G.g1), n = fbm(x / 70, z / 70, 3);
    c.lerp(col(G.g2), clamp(0.5 + n * 1.4, 0, 1));
    if (pl.ground === 'wheat') { var stripe = (Math.floor((x * 0.7 + z * 0.3) / 38) & 1) ? 0.18 : 0; c.lerp(col(stripe ? '#e4c46a' : '#b99a42'), stripe ? 0.5 : 0.25); }
    if (pl.ground === 'meadow' && fbm(x / 14, z / 14, 2) > 0.38) c.lerp(col(n > 0 ? '#e8d24a' : '#d878b8'), 0.45);
    if (pl.relief === 'mesas' || pl.ground === 'redrock') { var band = Math.sin(y * 0.22) * 0.5 + 0.5; c.lerp(col(band > 0.5 ? G.rock : G.low), slope * 0.85); }
    c.lerp(col(G.rock), smooth((slope - 0.45) / 0.3));
    if (y > G.snowAt + n * 60) c.lerp(col(G.snow), smooth((y - G.snowAt - n * 60) / 50) * (1 - smooth((slope - 0.75) / 0.2) * 0.6));
    if (pl.water !== 'none' && (w > 0.001 || y < 0.7) && y > -2) c.lerp(col(G.low), smooth((Math.max(w * 4, 0.7 - y)) / 0.6) * (pl.water === 'marsh' ? 0.5 : 0.9));
    if (y <= -1) c.lerp(col('#3a4a48'), 0.7);
    if (cityK > 0) c.lerp(col(G.city), cityK * 0.85);
    out.push(c.r, c.g, c.b);
  }
  function terrainMesh(land, pl, size, segs, R, F, dropIn) {
    var T = TH(), geo = new T.PlaneGeometry(size, size, segs, segs); geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position, n = pos.count, i;
    for (i = 0; i < n; i++) { var x = pos.getX(i), z = pos.getZ(i), y = land.h(x, z); if (dropIn && Math.abs(x) < dropIn && Math.abs(z) < dropIn) y -= 6; pos.setY(i, y); }
    geo.computeVertexNormals();
    var nr = geo.attributes.normal, G = GROUND[pl.ground] || GROUND.green, cols = [];
    for (i = 0; i < n; i++) {
      var X = pos.getX(i), Y = pos.getY(i), Z = pos.getZ(i), d = Math.sqrt(X * X + Z * Z);
      var cityK = smooth((R * 0.92 - d) / (R * 0.3)) * (0.55 + 0.45 * smooth(fbm(X / 50, Z / 50, 2) * 3 + 0.3));
      if (F) { var fd = Math.sqrt((X - F.x) * (X - F.x) + (Z - F.z) * (Z - F.z)); cityK = Math.max(cityK, smooth((70 - fd) / 20) * 0.9); }
      groundCol(G, pl, X, Y, Z, 1 - nr.getY(i), 0, cityK, cols);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    var m = new T.Mesh(geo, lam({ vertexColors: true }));
    m.receiveShadow = true; m.castShadow = false;
    return m;
  }

  // ------------------------------------------------------------------ buildings: instanced boxes with a procedural facade
  // style 0 glass curtain wall, 1 punched windows (brick, stone, stucco), 2 small house windows, 3 industrial bands,
  // 4 dark tower with neon stripes. Windows light up by the time of day (aFac.z), and the city lights show in them.
  var ARCH = {
    glass:     { maxH: 300, minH: 30, cols: ['#5d7b97', '#7c95aa', '#3e5a74', '#8fa7b9', '#2f4a63', '#9bb2c2'], st: [0, 0, 0, 1], cell: 46, crown: 0.15, spire: 0.12, wallC: ['#c9c6be', '#a8a49a'] },
    classic:   { maxH: 190, minH: 22, cols: ['#cdbca0', '#b9a98d', '#d8ccb2', '#9c8c76', '#6f8399', '#7f95a8'], st: [1, 1, 1, 0], cell: 44, crown: 0.4, fl: 3.9 },
    neon:      { maxH: 260, minH: 30, cols: ['#2a2838', '#34304a', '#1f2433', '#3b3650', '#262b3c'], st: [4, 4, 4, 0], cell: 42, crown: 0.2, spire: 0.15 },
    port:      { maxH: 140, minH: 14, cols: ['#8a4a3a', '#6a6f78', '#9a5a44', '#4f5a68', '#b0a89a'], st: [1, 1, 0], cell: 42, crown: 0.1 },
    resort:    { maxH: 70, minH: 9, cols: ['#f3ede2', '#efe2cc', '#f7f2ea', '#e9d7bd', '#f5e8d0'], st: [1], cell: 34, roof: 'tile', roofP: 0.55, roofC: ['#c8643a', '#b4562e', '#d0744a'] },
    stucco:    { maxH: 110, minH: 8, cols: ['#f2d6b8', '#f4c4ae', '#cfe3df', '#f1e2a8', '#e8b8c8', '#fff1dc'], st: [1], cell: 36, roof: 'tile', roofP: 0.3, roofC: ['#c8643a', '#b8583a'] },
    shingle:   { maxH: 13, minH: 6, cols: ['#e8eef2', '#9fb0bf', '#c8c1b4', '#617482', '#d9d2c4', '#b8c8d2'], st: [2], houses: 1, roof: 'gable', roofP: 1, roofC: ['#3a3f48', '#5a4a44', '#2f3a46', '#6a6a6a'] },
    college:   { maxH: 30, minH: 10, cols: ['#9a4a36', '#8a3e2e', '#a85a42', '#cfc2a8'], st: [1], cell: 30, roof: 'gable', roofP: 0.8, roofC: ['#3b3f46', '#4a3a36', '#2e4a3a'] },
    chalet:    { maxH: 20, minH: 6, cols: ['#8a5a3a', '#6e4a32', '#a0704a', '#e8e0d0'], st: [2], houses: 1, roof: 'steep', roofP: 1, roofC: ['#eef2f6', '#e4eaf0'] },
    factory:   { maxH: 60, minH: 8, cols: ['#8a4632', '#7a3c2a', '#6a5a4e', '#9a5640', '#5a4a44'], st: [3, 1, 3], cell: 40, roof: 'saw', roofP: 0.35, roofC: ['#4a4440', '#3a3634'] },
    modern:    { maxH: 75, minH: 10, cols: ['#d8dde2', '#b8c4cc', '#e6e2da', '#9aa8b4', '#c8d4dc'], st: [1, 0, 1], cell: 38 },
    adobe:     { maxH: 13, minH: 4, cols: ['#c98e62', '#d4a072', '#b87a50', '#e0b088', '#cc9a70'], st: [2], houses: 1, vigas: 1 },
    stilts:    { maxH: 9, minH: 5, cols: ['#e8e0cc', '#b8d0d4', '#e0c8a8', '#c8d8b8', '#f0e8d8'], st: [2], houses: 1, stilts: 1, roof: 'gable', roofP: 1, roofC: ['#5a5a5a', '#7a3a2a', '#3a4a5a'] },
    tech:      { maxH: 170, minH: 14, cols: ['#3f6a8a', '#5a7f9a', '#2f5070', '#8a5040', '#7a4636'], st: [0, 0, 1], cell: 42, crown: 0.1 },
    colonial:  { maxH: 15, minH: 6, cols: ['#f2c94c', '#e86f5a', '#5ab0c8', '#f4f1e8', '#8ac46a', '#e89ac0'], st: [2], houses: 1, roof: 'tile', roofP: 0.9, roofC: ['#c8643a', '#b4562e'] },
    oldworld:  { maxH: 24, minH: 8, cols: ['#cfc2a8', '#bfb096', '#d8ccb4', '#e0d6c0'], st: [1], cell: 28, roof: 'steep', roofP: 0.95, roofC: ['#4a4f5a', '#5a4a44', '#3e4652'] },
    mountain:  { maxH: 38, minH: 7, cols: ['#8a6a4e', '#a8a49c', '#6e5a48', '#c8c0b0'], st: [1, 2], cell: 30, roof: 'steep', roofP: 0.85, roofC: ['#3a3a40', '#5a3a2a', '#2e3a30'] },
    western:   { maxH: 11, minH: 4, cols: ['#b0855a', '#c49a6a', '#8a6a4a', '#d4b48a', '#9a5a3a', '#c8b090'], st: [2], houses: 1, front: 1 },
    artsy:     { maxH: 24, minH: 6, cols: ['#e86f5a', '#f2c94c', '#5ab0c8', '#9a6ac8', '#6ac49a', '#f4f1e8', '#ff8a6a'], st: [1, 2], cell: 28 },
    timber:    { maxH: 15, minH: 5, cols: ['#7a5236', '#8a6040', '#6a4a32', '#9a7050'], st: [2], houses: 1, roof: 'gable', roofP: 1, roofC: ['#3a3f36', '#4a3a30', '#2e3a2e'] },
    creole:    { maxH: 48, minH: 8, cols: ['#e8b8a0', '#f2d8a0', '#b8d0c0', '#d8a8b8', '#f4eadc', '#a8c8e0'], st: [1], cell: 30, roof: 'gable', roofP: 0.5, roofC: ['#4a4a4a', '#5a3a30'] },
    farm:      { maxH: 9, minH: 5, cols: ['#f4f1e8', '#b8342a', '#e8e0c8', '#a8302a'], st: [2], houses: 1, sparse: 1, roof: 'gable', roofP: 1, roofC: ['#4a4a4a', '#7a2a22', '#5a5a58'] },
    cabin:     { maxH: 7, minH: 4, cols: ['#6a4a32', '#7a5638', '#5a3e2a'], st: [2], houses: 1, sparse: 1, roof: 'gable', roofP: 1, roofC: ['#3a3a30', '#4a3a2a'] },
    victorian: { maxH: 14, minH: 8, cols: ['#4a4a5a', '#5a3a4a', '#3a4a4a', '#6a5a4a', '#5a5a6a'], st: [2], houses: 1, roof: 'steep', roofP: 1, roofC: ['#2a2a30', '#32282e'] },
    mill:      { maxH: 20, minH: 6, cols: ['#9a5040', '#8a4636', '#b8a88a', '#a85a44'], st: [1, 2], cell: 30, roof: 'gable', roofP: 0.9, roofC: ['#3a3a3a', '#4a3a34'] }
  };
  function facadeMat(o) {
    var T = TH(), U = { uLights: { value: o.lights || 0 }, uSky: { value: col(o.sky || '#9ab0c8') }, uTime: { value: 0 }, uNeon: { value: o.neon ? 1 : 0 } };
    var m = std({ roughness: 0.78, metalness: 0.0 });
    m.onBeforeCompile = function (sh) {
      for (var k in U) sh.uniforms[k] = U[k];
      sh.vertexShader = 'attribute vec3 aDim; attribute vec4 aFac; attribute vec3 aCol; varying vec3 vLp; varying vec3 vNo; varying vec4 vFac; varying vec3 vCol;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLp = vec3(position.x * aDim.x, position.y * aDim.y, position.z * aDim.z); vNo = normal; vFac = aFac; vCol = aCol;');
      sh.fragmentShader = 'uniform float uLights; uniform vec3 uSky; uniform float uTime; uniform float uNeon; varying vec3 vLp; varying vec3 vNo; varying vec4 vFac; varying vec3 vCol;\n' +
        'float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
        sh.fragmentShader.replace('#include <color_fragment>', [
          '#include <color_fragment>',
          'vec3 facE = vec3(0.0); float facR = 0.78;',
          '{ float sty = vFac.x; float seed = vFac.y; float fl = vFac.w; vec3 wc = vCol;',
          '  bool roof = vNo.y > 0.5; bool down = vNo.y < -0.5; float u = abs(vNo.x) > 0.5 ? vLp.z : vLp.x; float v = vLp.y;',
          '  if (roof || down) { diffuseColor.rgb = wc * 0.62; }',
          '  else {',
          '    float bay = sty < 0.5 ? 1.6 : sty < 1.5 ? 3.2 : sty < 2.5 ? 4.0 : sty < 3.5 ? 3.0 : 2.4;',
          '    float fy = fract(v / fl), fu = fract(u / bay); vec2 cell = vec2(floor(u / bay), floor(v / fl)) + seed * 37.0;',
          '    float win; vec3 glassC = mix(vec3(0.12, 0.15, 0.2), uSky, 0.45);',
          '    if (sty < 0.5) { win = 1.0 - step(0.9, fu) * 1.0; float mull = step(0.93, fy); win *= 1.0 - mull;',
          '      vec3 g = mix(wc * 0.55, uSky * 1.05, smoothstep(-20.0, 140.0, v) * 0.7 + 0.15); diffuseColor.rgb = mix(wc * 0.45, g, win); facR = 0.32; }',
          '    else if (sty < 3.5) {',
          '      float wx = sty < 1.5 ? 0.22 : sty < 2.5 ? 0.3 : 0.08; float wy0 = sty < 2.5 ? 0.28 : 0.55; float wy1 = sty < 2.5 ? 0.78 : 0.88;',
          '      win = step(wx, fu) * step(fu, 1.0 - wx) * step(wy0, fy) * step(fy, wy1);',
          '      if (v < 0.6) win = 0.0;',
          '      diffuseColor.rgb = mix(wc, glassC, win);',
          '      diffuseColor.rgb *= 0.92 + 0.08 * step(0.5, fract(v / fl * 0.5));',
          '    } else {',
          '      win = step(0.12, fu) * step(fu, 0.88) * step(0.3, fy) * step(fy, 0.8);',
          '      diffuseColor.rgb = mix(wc, glassC * 0.6, win);',
          '      float stripe = step(0.96, fract(v / (fl * 6.0) + seed));',
          '      vec3 nc = mix(vec3(1.0, 0.18, 0.78), vec3(0.1, 0.9, 1.0), step(0.5, fract(seed * 7.3)));',
          '      facE += nc * stripe * 1.6 * uNeon;',
          '    }',
          '    float lit = step(hh(cell), vFac.z) * win;',
          '    float warm = hh(cell + 3.1);',
          '    vec3 lc = mix(vec3(1.0, 0.78, 0.48), vec3(0.78, 0.86, 1.0), step(0.75, warm));',
          '    facE += lc * lit * uLights * (0.55 + 0.45 * hh(cell + 9.7));',
          '  }',
          '}'
        ].join('\n'))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += facE;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = facR;');
    };
    m.customProgramCacheKey = function () { return 'arrFacade'; };
    m.userData.U = U;
    return m;
  }
  // a set of instanced boxes: specs = [{ x, y, z, w, h, d, ry, col, st, seed, lit, fl }]
  function boxes(specs, mat) {
    var T = TH(), n = specs.length; if (!n) return null;
    var g = new T.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0);
    var im = new T.InstancedMesh(g, mat, n), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), P = new T.Vector3();
    var dim = new Float32Array(n * 3), fac = new Float32Array(n * 4), cl = new Float32Array(n * 3);
    specs.forEach(function (b, i) {
      E.set(0, b.ry || 0, 0); Q.setFromEuler(E); S.set(b.w, b.h, b.d); P.set(b.x, b.y, b.z); M.compose(P, Q, S); im.setMatrixAt(i, M);
      dim[i * 3] = b.w; dim[i * 3 + 1] = b.h; dim[i * 3 + 2] = b.d;
      fac[i * 4] = b.st || 0; fac[i * 4 + 1] = b.seed || 0; fac[i * 4 + 2] = b.lit || 0; fac[i * 4 + 3] = b.fl || 3.6;
      var c = col(b.col || '#999999'); cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b;
    });
    g.setAttribute('aDim', new T.InstancedBufferAttribute(dim, 3)); g.setAttribute('aFac', new T.InstancedBufferAttribute(fac, 4)); g.setAttribute('aCol', new T.InstancedBufferAttribute(cl, 3));
    im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true;
    return im;
  }
  // plain instanced pieces (roofs, crowns, trees...): one geometry, many transforms and colours
  function inst(geo, mat, list) {
    var T = TH(), n = list.length; if (!n) return null;
    var im = new T.InstancedMesh(geo, mat, n), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), P = new T.Vector3();
    list.forEach(function (b, i) {
      E.set(b.rx || 0, b.ry || 0, b.rz || 0); Q.setFromEuler(E); S.set(b.sx || 1, b.sy || 1, b.sz || 1); P.set(b.x, b.y, b.z); M.compose(P, Q, S); im.setMatrixAt(i, M);
      if (b.col) im.setColorAt(i, col(b.col));
    });
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = true; im.receiveShadow = true;
    return im;
  }
  // a gable prism standing on y = 0, ridge along x
  function prismG() { var T = TH(), s = new T.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.lineTo(-0.5, 0); var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); g.rotateY(Math.PI / 2); return g; }
  function sawG() { var T = TH(), s = new T.Shape(); s.moveTo(-0.5, 0); for (var i = 0; i < 4; i++) { var x = -0.5 + i * 0.25; s.lineTo(x, 1); s.lineTo(x + 0.25, 0); } s.lineTo(-0.5, 0); var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g; }
  // merge simple geometries (each made non-indexed) into one, with a flat colour per part: [[geo, '#hex'], ...]
  function merge(parts) {
    var T = TH(), P = [], N = [], C = [];
    parts.forEach(function (pp) {
      var g = pp[0].index ? pp[0].toNonIndexed() : pp[0]; g.computeVertexNormals();
      var p = g.attributes.position, n = g.attributes.normal, c = col(pp[1]);
      for (var i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); }
    });
    var out = new T.BufferGeometry(); out.setAttribute('position', new T.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); out.setAttribute('color', new T.Float32BufferAttribute(C, 3));
    return out;
  }
  function tg(g, x, y, z, rx, ry, rz, s) { if (s) g.scale(s[0], s[1], s[2]); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x || 0, y || 0, z || 0); return g; }

  // ------------------------------------------------------------------ trees
  function treeGeo(kind) {
    var T = TH(), cyl = function (r0, r1, h, s) { return new T.CylinderGeometry(r0, r1, h, s || 6); }, cone = function (r, h, s) { return new T.ConeGeometry(r, h, s || 7); }, ico = function (r, d) { return new T.IcosahedronGeometry(r, d || 0); };
    if (kind === 'pine' || kind === 'snowpine' || kind === 'darkpine') {
      var leaf = kind === 'darkpine' ? '#1e3324' : '#2f5a34', tip = kind === 'snowpine' ? '#eef2f6' : kind === 'darkpine' ? '#24402c' : '#3a6a3c';
      return merge([[tg(cyl(0.25, 0.35, 3), 0, 1.5, 0), '#5a3e2a'], [tg(cone(2.6, 4.5), 0, 4.2, 0), leaf], [tg(cone(2.0, 3.8), 0, 6.4, 0), leaf], [tg(cone(1.3, 3.2), 0, 8.5, 0), tip]]);
    }
    if (kind === 'redwood') return merge([[tg(cyl(0.9, 1.6, 34, 8), 0, 17, 0), '#7a3e28'], [tg(cone(4.2, 16, 8), 0, 30, 0), '#2a4a2a'], [tg(cone(3.4, 14, 8), 0, 38, 0), '#2f5530'], [tg(cone(2.2, 10, 8), 0, 46, 0), '#36603a']]);
    if (kind === 'palm') {
      var parts = [[tg(cyl(0.18, 0.3, 11, 6), 0.4, 5.5, 0, 0, 0, -0.07), '#8a7050']];
      for (var i = 0; i < 7; i++) { var a = i / 7 * Math.PI * 2; parts.push([tg(new T.BoxGeometry(3.8, 0.12, 0.7), 2.0, 0, 0, 0, 0, -0.45, null).rotateY(a).translate(0.8, 11.0, 0), i % 2 ? '#3f7a34' : '#4f8a3a']); }
      return merge(parts);
    }
    if (kind === 'cypress') return merge([[tg(cyl(0.35, 0.9, 7, 6), 0, 3.5, 0), '#5a4a3a'], [tg(ico(3.4, 1), 0, 8.2, 0, 0, 0, 0, [1.3, 0.55, 1.3]), '#3a5230'], [tg(ico(2.6, 0), 0, 6.4, 0, 0, 0, 0, [1.4, 0.8, 1.4]), '#8a9478']]);
    if (kind === 'juniper') return merge([[tg(cyl(0.15, 0.25, 1), 0, 0.5, 0), '#5a4a3a'], [tg(ico(1.4, 0), 0, 1.6, 0, 0, 0, 0, [1, 0.8, 1]), '#5e6e4a']]);
    if (kind === 'windswept') return merge([[tg(cyl(0.18, 0.3, 3), 0, 1.5, 0, 0, 0, 0.25), '#5a4a3a'], [tg(ico(2.2, 0), 0.9, 3.4, 0, 0, 0, 0, [1.6, 0.6, 1]), '#4f7a3a']]);
    // oak / autumn (coloured per instance)
    return merge([[tg(cyl(0.25, 0.4, 3.2), 0, 1.6, 0), '#5a3e2a'], [tg(ico(2.8, 1), 0, 5.2, 0, 0, 0, 0, [1, 0.85, 1]), '#ffffff'], [tg(ico(1.8, 0), 1.3, 4.4, 0.6), '#ffffff']]);
  }
  var TREE_COLS = { oak: ['#5a8a3a', '#4a7a32', '#6a9a42'], autumn: ['#d86a2a', '#e8a032', '#c84a2a', '#e8c040', '#9a8a3a'], meadow: ['#5a8a3a'] };

  // ------------------------------------------------------------------ signs (company names from endorse.js on the city's walls)
  function signCanvas(text, c1, c2, o) {
    o = o || {};
    var W = o.w || 512, H = o.h || 128, c = mk(W, H), g = c.getContext('2d');
    g.fillStyle = o.bg || c1 || '#14122b'; g.fillRect(0, 0, W, H);
    if (o.border !== false) { g.strokeStyle = c2 || '#ffffff'; g.lineWidth = H * 0.06; g.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12); }
    var px = H * (o.size || 0.5);
    g.font = (o.italic === false ? '' : 'italic ') + '800 ' + px + 'px "Barlow Condensed","Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var w = g.measureText(text).width, sq = Math.min(1, (W * 0.88) / (w || 1));
    g.save(); g.translate(W / 2, H / 2 + px * 0.04); g.scale(sq, 1);
    if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = H * 0.25; }
    g.fillStyle = c2 || '#ffffff'; g.fillText(text, 0, 0); g.restore();
    return c;
  }

  // ------------------------------------------------------------------ the city
  // Lays out the buildings of a place: towers on a street grid for the big markets (tallest at the heart, falling
  // away toward the edge), a smaller grid for the mid-size ones, and houses along the roads for small towns.
  function layoutCity(W, v) {
    var pl = v.place, A = ARCH[pl.arch] || ARCH.modern, mk = v.market, r = rng(hash(v.team.id + ':city'));
    var R = W.R, land = W.land, out = [], roofs = [], saws = [], crowns = [], spires = [], stilts = [];
    var hk = { big: 1, mid: 0.72, small: 0.45 }[mk] || 0.7, maxH = A.maxH * (A.houses ? 1 : hk), minH = A.minH;
    var lit = W.L.lights;
    var ang = (r() - 0.5) * 0.5, ca = Math.cos(ang), sa = Math.sin(ang);
    var ok = function (x, z, rad) {
      if (land.wet(x, z) > 0.02 || land.wet(x + rad, z) > 0.02 || land.wet(x - rad, z) > 0.02 || land.wet(x, z + rad) > 0.02 || land.wet(x, z - rad) > 0.02) return false;
      var y0 = land.h(x - rad, z), y1 = land.h(x + rad, z), y2 = land.h(x, z - rad), y3 = land.h(x, z + rad);
      if (Math.max(y0, y1, y2, y3) - Math.min(y0, y1, y2, y3) > rad * 0.9) return false;
      if (W.F && Math.hypot(x - W.F.x, z - W.F.z) < 140) return false;
      return true;
    };
    // the roads: polylines of [x, z] points, sampled every 10 m, broken where they would run into water
    var roads = [], radial = [];
    var line = function (fx, w, maxR, from, to) {   // fx(t) -> [x, z]; t from 'from' to 'to' (metres)
      var cur = [];
      for (var t = from; t <= to + 0.01; t += 10) {
        var q = fx(t), dq = Math.sqrt(q[0] * q[0] + q[1] * q[1]);
        var good = dq < maxR && land.wet(q[0], q[1]) < 0.02 && !(W.F && Math.hypot(q[0] - W.F.x, q[1] - W.F.z) < 120);
        if (good) cur.push(q); else { if (cur.length > 2) roads.push({ p: cur, w: w }); cur = []; }
      }
      if (cur.length > 2) roads.push({ p: cur, w: w });
    };
    var nearRoad = function (x, z, m) {
      for (var i = 0; i < radial.length; i++) { var a = radial[i], al = x * Math.sin(a) + z * Math.cos(a), pd = Math.abs(x * Math.cos(a) - z * Math.sin(a)); if (al > -m && pd < m) return true; }
      return false;
    };
    var add = function (x, z, w, d, h, ry, b) {
      var y = Math.min(land.h(x - w / 2, z - d / 2), land.h(x + w / 2, z + d / 2), land.h(x, z)) - 4;
      var top = land.h(x, z) + h;
      var colr = pick(r, A.cols), st = pick(r, A.st);
      var spec = { x: x, y: y, z: z, w: w, d: d, h: top - y, ry: ry, col: colr, st: st, seed: r(), lit: lit * (0.35 + r() * 0.45), fl: A.fl || (st === 0 ? 3.8 : 3.4) };
      if (b && b.stilt) { spec.y = land.h(x, z) + 2.4; spec.h = h; for (var k = 0; k < 4; k++) stilts.push({ x: x + (k & 1 ? 1 : -1) * w * 0.4, y: land.h(x, z) - 3, z: z + (k & 2 ? 1 : -1) * d * 0.4, sx: 0.35, sy: 5.6, sz: 0.35, col: '#5a4a3a' }); top = spec.y + h; }
      out.push(spec);
      var rf = A.roof && r() < (A.roofP || 0);
      if (rf && (A.roof === 'gable' || A.roof === 'tile' || A.roof === 'steep')) {
        var rh = (A.roof === 'steep' ? 0.75 : A.roof === 'tile' ? 0.28 : 0.45) * Math.min(w, d);
        var along = w >= d ? 0 : Math.PI / 2;
        roofs.push({ x: x, y: top, z: z, sx: (w >= d ? w : d) * 1.04, sy: rh, sz: (w >= d ? d : w) * 1.08, ry: ry + along, col: pick(r, A.roofC) });
      } else if (rf && A.roof === 'saw') saws.push({ x: x, y: top, z: z, sx: w, sy: 3.5, sz: d, ry: ry, col: pick(r, A.roofC) });
      else if (!A.houses && h > maxH * 0.45 && r() < (A.crown || 0)) crowns.push({ x: x, y: top, z: z, sx: w * 0.72, sy: Math.min(w, d) * (0.5 + r() * 0.5), sz: d * 0.72, ry: ry + Math.PI / 4, col: st === 0 ? '#8ea6b8' : '#5a6470' });
      if (!A.houses && h > maxH * 0.6 && r() < (A.spire || 0.06)) spires.push({ x: x, y: top, z: z, h: 12 + r() * 30 });
      // a smaller tier on top of the tall ones (setbacks)
      if (!A.houses && h > 60 && r() < 0.5) {
        var w2 = w * (0.55 + r() * 0.25), d2 = d * (0.55 + r() * 0.25), h2 = h * (0.12 + r() * 0.2);
        out.push({ x: x, y: top - 0.5, z: z, w: w2, d: d2, h: h2, ry: ry, col: spec.col, st: spec.st, seed: r(), lit: spec.lit, fl: spec.fl });
      }
      return top;
    };
    if (A.houses) {
      // houses: along a few roads out of the centre, plus a little main street
      var nHouse = { big: 520, mid: 360, small: 210 }[mk] * (A.sparse ? 0.55 : 1), nRoads = 5 + Math.floor(r() * 3), span = R * (A.sparse ? 1.9 : 1.15);
      for (var rk = 0; rk < nRoads; rk++) (function (a) { radial.push(a); line(function (t) { return [Math.sin(a) * t, Math.cos(a) * t]; }, 9, span + 400, 0, span + 400); })(rk / nRoads * Math.PI * 2 + ang);
      // a ring road round the middle of town and a little grid downtown
      var rr = R * 0.38; line(function (t) { var aa = t / rr; return [Math.sin(aa) * rr, Math.cos(aa) * rr]; }, 8, rr + 1, 0, Math.PI * 2 * rr);
      for (var i = 0; i < nHouse; i++) {
        var rd = Math.floor(r() * nRoads), a = rd / nRoads * Math.PI * 2 + ang + (r() - 0.5) * 0.03, dd = Math.pow(r(), A.sparse ? 0.9 : 0.6) * span;
        var side = r() < 0.5 ? -1 : 1, off = 12 + r() * 9;
        var x = Math.sin(a) * dd + Math.cos(a) * off * side, z = Math.cos(a) * dd - Math.sin(a) * off * side;
        if (A.sparse && r() < 0.5) { x += (r() - 0.5) * 120; z += (r() - 0.5) * 120; }
        var w = 7 + r() * 7, d = 6 + r() * 6;
        if (!ok(x, z, Math.max(w, d) * 0.6)) { if (!(A.stilts && land.wet(x, z) < 0.8 && land.h(x, z) > -5)) continue; }
        if (Math.abs(Math.sqrt(x * x + z * z) - rr) < 11) continue;   // not on the ring road
        var hh = minH + Math.pow(r(), 1.6) * (maxH - minH) * (1 - dd / span * 0.5);
        add(x, z, w, d, hh, a + (r() < 0.1 ? 0.3 : 0), { stilt: A.stilts && (land.wet(x, z) > 0.02 || r() < 0.5) });
        if (A.front && r() < 0.8) out.push({ x: x + Math.sin(a + Math.PI / 2) * 0, y: land.h(x, z) + hh - 1, z: z, w: w * 1.02, d: 0.4, h: 2.6, ry: a, col: pick(r, A.cols), st: 2, seed: r(), lit: 0, fl: 9 });
      }
      // a short downtown of 2-4 storey blocks
      var core = { big: 34, mid: 22, small: 12 }[mk];
      for (var j = 0; j < core; j++) {
        var cx = (r() - 0.5) * R * 0.5, cz = (r() - 0.5) * R * 0.5, cw = 10 + r() * 10, cd2 = 10 + r() * 8;
        if (!ok(cx, cz, 8) || nearRoad(cx * ca - cz * sa, cx * sa + cz * ca, 12) || Math.abs(Math.hypot(cx, cz) - rr) < 14) continue;
        add(cx * ca - cz * sa, cx * sa + cz * ca, cw, cd2, (A.maxH * 0.8) + r() * A.maxH * (mk === 'big' ? 3 : mk === 'mid' ? 1.4 : 0.6), ang, null);
      }
    } else {
      var cell = (A.cell || 40) * (mk === 'small' ? 0.85 : 1), N = Math.ceil(R * 1.1 / cell);
      // the street grid runs between the blocks; avenues out of town go on into the country
      for (var k0 = -N - 1; k0 <= N; k0++) {
        var off0 = (k0 + 0.5) * cell;
        line(function (t) { return [t * ca - off0 * sa, t * sa + off0 * ca]; }, 11, R * 1.04, -R * 1.2, R * 1.2);
        line(function (t) { return [off0 * ca - t * sa, off0 * sa + t * ca]; }, 11, R * 1.04, -R * 1.2, R * 1.2);
      }
      for (var k1 = 0; k1 < 8; k1++) (function (a) { radial.push(a); line(function (t) { return [Math.sin(a) * t, Math.cos(a) * t]; }, 12, R * 2.6, R * 0.95, R * 2.5); })(k1 / 8 * Math.PI * 2 + ang + Math.PI / 8);
      for (var gx = -N; gx <= N; gx++) for (var gz = -N; gz <= N; gz++) {
        var lx = gx * cell, lz = gz * cell, X = lx * ca - lz * sa, Z = lx * sa + lz * ca, dist = Math.sqrt(X * X + Z * Z);
        if (dist > R * (0.95 + r() * 0.2)) continue;
        var core2 = Math.exp(-Math.pow(dist / (R * (mk === 'big' ? 0.42 : 0.5)), 2));
        if (r() < 0.08 + (1 - core2) * 0.12) continue;   // a plaza or a park
        // a block is one tower or two or three lower buildings
        var nb = core2 > 0.55 && r() < 0.7 ? 1 : 1 + Math.floor(r() * 3), bw = (cell - 12) / (nb > 1 ? 2 : 1);
        for (var b = 0; b < nb; b++) {
          var ox = nb > 1 ? ((b & 1) - 0.5) * bw : 0, oz = nb > 2 ? ((b >> 1) - 0.5) * bw : 0;
          var X2 = X + ox * ca - oz * sa, Z2 = Z + ox * sa + oz * ca, w2 = (nb > 1 ? bw : cell - 12) * (0.7 + r() * 0.28), d2 = (nb > 2 ? bw : cell - 12) * (0.7 + r() * 0.28);
          if (!ok(X2, Z2, Math.max(w2, d2) * 0.55)) continue;
          var hgt = minH + (maxH - minH) * Math.pow(core2, 1.25) * (0.35 + Math.pow(r(), 1.7) * 0.9);
          if (core2 > 0.75 && r() < 0.25 && mk === 'big') hgt = maxH * (0.75 + r() * 0.3);
          add(X2, Z2, w2, d2, Math.max(minH, hgt), ang + (r() < 0.06 ? 0.4 : 0), null);
        }
      }
      // low neighbourhoods around the edge
      var ring = { big: 260, mid: 180, small: 110 }[mk];
      for (var k2 = 0; k2 < ring; k2++) {
        var a2 = r() * Math.PI * 2, d3 = R * (0.9 + r() * 0.6), x3 = Math.sin(a2) * d3, z3 = Math.cos(a2) * d3, w3 = 8 + r() * 10, dd3 = 8 + r() * 8;
        if (!ok(x3, z3, 8) || nearRoad(x3, z3, 14)) continue;
        add(x3, z3, w3, dd3, 5 + r() * 9, ang, null);
        if (r() < 0.6) roofs.push({ x: x3, y: land.h(x3, z3) + 5, z: z3, sx: w3, sy: 0.01, sz: dd3, ry: ang, col: '#555' });
      }
    }
    // the road out to the training facility
    if (W.F) { var fx0 = W.F.x, fz0 = W.F.z, fl = Math.hypot(fx0, fz0), cur = []; for (var t2 = R * 0.7; t2 < fl - 60; t2 += 10) { var px = fx0 * t2 / fl, pz = fz0 * t2 / fl; if (land.wet(px, pz) < 0.02) cur.push([px, pz]); } if (cur.length > 2) roads.push({ p: cur, w: 10 }); }
    return { out: out, roofs: roofs, saws: saws, crowns: crowns, spires: spires, stilts: stilts, ang: ang, roads: roads };
  }

  // the trees of a place: forests on the hills, street trees in town, none in the water or on rock
  function plantTrees(W, v) {
    var pl = v.place, kind = pl.trees[0], dens = pl.trees[1], r = rng(hash(v.team.id + ':trees')), land = W.land, R = W.R;
    var n = Math.round(2600 * dens), list = [], tries = 0, cols = TREE_COLS[kind] || null;
    var forest = { forest: 1, snow: 1 }[pl.ground] || kind === 'redwood' || kind === 'darkpine';
    while (list.length < n && tries++ < n * 6) {
      var a = r() * Math.PI * 2, d = R * 0.25 + Math.pow(r(), 0.8) * 1500, x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (land.wet(x, z) > 0.01) continue;
      var y = land.h(x, z), sl = Math.abs(land.h(x + 4, z) - y) + Math.abs(land.h(x, z + 4) - y);
      if (sl > 5.5) continue;
      if (y > (GROUND[pl.ground] || GROUND.green).snowAt + 40 && kind !== 'snowpine') continue;
      var inCity = d < R * 0.95;
      if (inCity && r() < (forest ? 0.75 : 0.9)) continue;
      if (W.F && Math.hypot(x - W.F.x, z - W.F.z) < 75) continue;
      var clump = fbm(x / 160, z / 160, 3);
      if (!forest && clump < -0.05 && r() < 0.8) continue;
      var s = (kind === 'redwood' ? 0.7 : 0.8) + r() * 0.6;
      list.push({ x: x, y: y - 0.3, z: z, sx: s, sy: s * (0.85 + r() * 0.4), sz: s, ry: r() * 6.28, col: cols ? pick(r, cols) : '#ffffff' });
    }
    if (!list.length) return null;
    var m = inst(treeGeo(kind), lam({ vertexColors: true }), list);
    return m;
  }

  // the asphalt: one draped ribbon per road (lanes, dashed centre line, kerbs and pavements), one draw call for them all
  function roadTex(night) {
    var c = mk(128, 512), g = c.getContext('2d'), r = rng(911);
    g.fillStyle = '#3a3c40'; g.fillRect(0, 0, 128, 512);
    for (var i = 0; i < 2600; i++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (r() * 0.07) + ')'; g.fillRect(r() * 128, r() * 512, 2, 2); }
    g.fillStyle = '#9c9a94'; g.fillRect(0, 0, 14, 512); g.fillRect(114, 0, 14, 512);          // pavements
    g.fillStyle = '#c8c6c0'; g.fillRect(13, 0, 3, 512); g.fillRect(112, 0, 3, 512);          // kerbs
    g.fillStyle = 'rgba(0,0,0,0.25)'; for (var y = 0; y < 512; y += 32) { g.fillRect(0, y, 14, 1); g.fillRect(114, y, 14, 1); }
    g.fillStyle = '#e8e6de'; g.fillRect(20, 0, 2, 512); g.fillRect(106, 0, 2, 512);           // edge lines
    g.fillStyle = '#e8c23a'; for (var d = 0; d < 512; d += 128) g.fillRect(62, d, 4, 70);      // the dashed centre line
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(34, 0, 10, 512); g.fillRect(84, 0, 10, 512); // the wear of the wheels
    var t = cvTex(c, [1, 1]); t.wrapS = TH().ClampToEdgeWrapping; return t;
  }
  // the height of the terrain mesh as drawn (a 15 m grid of triangles, not the smooth land function), and the height of
  // a road over it: the highest point of the mesh within a few metres, so the asphalt never sinks under a bump
  function meshH(land, x, z) {
    var S = 15, o = 2100, gx = (x + o) / S, gz = (z + o) / S, ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
    var X0 = ix * S - o, Z0 = iz * S - o, a = land.h(X0, Z0), b = land.h(X0, Z0 + S), c = land.h(X0 + S, Z0 + S), d = land.h(X0 + S, Z0);
    // PlaneGeometry splits each cell from (x0, z0 + S) to (x0 + S, z0)
    return fx + fz < 1 ? a + (d - a) * fx + (b - a) * fz : c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
  }
  function roadY(land, x, z) {
    var y = meshH(land, x, z);
    for (var k = 0; k < 6; k++) { var a = k / 6 * Math.PI * 2; y = Math.max(y, meshH(land, x + Math.sin(a) * 6, z + Math.cos(a) * 6)); }
    return y;
  }
  function streetMesh(W, roads) {
    var T = TH(), land = W.land, pos = [], uv = [], idx = [], n = 0;
    roads.forEach(function (rd, ri) {
      var p = rd.p, hw = rd.w / 2, v = 0, lift = 0.22 + (ri % 3) * 0.03;
      for (var i = 0; i < p.length; i++) {
        var a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1;
        var nx = -dz / l * hw, nz = dx / l * hw;
        if (i > 0) v += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / 14;
        var x1 = p[i][0] + nx, z1 = p[i][1] + nz, x2 = p[i][0] - nx, z2 = p[i][1] - nz;
        var yc = roadY(land, p[i][0], p[i][1]); rd.y = rd.y || []; rd.y[i] = yc;
        pos.push(x1, Math.max(yc, meshH(land, x1, z1)) + lift, z1, x2, Math.max(yc, meshH(land, x2, z2)) + lift, z2);
        uv.push(0, v, 1, v);
        if (i > 0) { var k = n + i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
      }
      n += p.length * 2;
    });
    if (!n) return null;
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    var m = std({ map: roadTex(), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.map.wrapT = T.RepeatWrapping;
    var me = new T.Mesh(g, m); me.receiveShadow = true; me.castShadow = false; return me;
  }
  // a point along a road: s metres from its start -> { x, z, dx, dz }
  function roadAt(rd, s) {
    var p = rd.p, L = rd.len; s = ((s % L) + L) % L;
    var i = Math.min(p.length - 2, Math.floor(s / 10)), f = clamp(s / 10 - i, 0, 1), a = p[i], b = p[i + 1];
    var dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1;
    return { x: lerp(a[0], b[0], f), z: lerp(a[1], b[1], f), y: rd.y ? lerp(rd.y[i], rd.y[i + 1], f) : null, dx: dx / l, dz: dz / l };
  }
  // traffic: cars on their side of the road, both ways; headlights and tail lights after dark
  function traffic(W, v, roads) {
    var T = TH(), land = W.land, r = rng(hash(v.team.id + ':cars'));
    var rs = roads.filter(function (rd) { rd.len = (rd.p.length - 1) * 10; return rd.len > 60; });
    if (!rs.length) return null;
    var n = { big: 260, mid: 150, small: 70 }[v.market] || 120, cars = [];
    var tot = rs.reduce(function (a, rd) { return a + rd.len; }, 0);
    for (var i = 0; i < n; i++) {
      var k = r() * tot, rd = rs[0]; for (var j = 0; j < rs.length; j++) { if (k < rs[j].len) { rd = rs[j]; break; } k -= rs[j].len; }
      var dir = r() < 0.5 ? 1 : -1;
      cars.push({ rd: rd, s: r() * rd.len, dir: dir, sp: (7 + r() * 7) * dir, lane: dir * (rd.w * 0.22), col: pick(r, ['#d8dce2', '#1a1a1e', '#9a1c1c', '#f4f4f2', '#2a3a5a', '#5a5e66', '#c8a040', '#2a5a3a', v.team.primary]) });
    }
    var g = new T.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0);
    var im = new T.InstancedMesh(g, std({ roughness: 0.35, metalness: 0.5 }), n); im.castShadow = true; im.receiveShadow = true;
    cars.forEach(function (c, i) { im.setColorAt(i, col(c.col)); }); im.instanceColor.needsUpdate = true;
    im.frustumCulled = false;
    var night = W.L.lights > 0.5, lp = night ? pointCloud(new Array(n * 6).fill(0), [].concat.apply([], cars.map(function () { return [1, 0.95, 0.8, 1, 0.15, 0.1]; })), 4, { op: 0.9 }) : null;
    var M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(1.9, 1.45, 4.3), P = new T.Vector3();
    var o = { mesh: im, lights: lp };
    o.tick = function (dt) {
      var la = lp ? lp.geometry.attributes.position.array : null;
      cars.forEach(function (c, i) {
        c.s += c.sp * dt; var q = roadAt(c.rd, c.s), fx = q.dx * c.dir, fz = q.dz * c.dir;
        var x = q.x - q.dz * c.lane, z = q.z + q.dx * c.lane, y = (q.y != null ? q.y + 0.25 : land.h(x, z) + 0.35);
        // a car that runs off either end of its road starts again at the other end
        E.set(0, Math.atan2(fx, fz), 0); Q.setFromEuler(E); P.set(x, y, z); M.compose(P, Q, S); im.setMatrixAt(i, M);
        if (la) { la[i * 6] = x + fx * 2.3; la[i * 6 + 1] = y + 0.7; la[i * 6 + 2] = z + fz * 2.3; la[i * 6 + 3] = x - fx * 2.3; la[i * 6 + 4] = y + 0.8; la[i * 6 + 5] = z - fz * 2.3; }
      });
      im.instanceMatrix.needsUpdate = true;
      var tw = im.userData.twin; if (tw) { tw.instanceMatrix.array.set(im.instanceMatrix.array); tw.instanceMatrix.needsUpdate = true; }
      if (la) lp.geometry.attributes.position.needsUpdate = true;
    };
    o.tick(0);
    return o;
  }
  // street lights along the roads, both sides (dusk and night), and the glow of the windows' streets
  function cityLights(W, v, lay) {
    if (W.L.lights < 0.2) return null;
    var r = rng(hash(v.team.id + ':lights')), land = W.land, P = [], C = [];
    (lay.roads || []).forEach(function (rd) {
      var p = rd.p, hw = rd.w / 2 + 0.6;
      for (var i = 0; i < p.length - 1; i += 3) {
        var a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1, sd = (i / 3) % 2 ? 1 : -1;
        var x = a[0] - dz / l * hw * sd, z = a[1] + dx / l * hw * sd;
        P.push(x, land.h(x, z) + 6, z);
        var c = r() < 0.12 ? [0.9, 0.95, 1.0] : [1.0, 0.72 + r() * 0.08, 0.4];
        C.push(c[0], c[1], c[2]);
      }
    });
    if (!P.length) return null;
    return pointCloud(P, C, (v.market === 'small' ? 5 : 6.5), { op: W.L.lights });
  }

  // ------------------------------------------------------------------ the whole place
  // The world is built in steps (W.steps, run in order): preparing a city ahead of time (10-show.js, prepare) runs one
  // step at a time between frames of whatever is on screen, so no single pause is long. buildWorld runs them all at once.
  function buildWorld(v) { var W = buildWorldSteps(v); while (W.steps.length) W.steps.shift()(); return W; }
  function buildWorldSteps(v) {
    var T = TH(), pl = v.place, L = LIGHT[pl.tod] || LIGHT.afternoon, air = AIR[pl.wx] || AIR.haze;
    var R = { big: 380, mid: 270, small: 190 }[v.market] || 270;
    var W = { v: v, pl: pl, L: L, air: air, R: R, anim: [], tick: [], lmCams: [] };
    var r = rng(hash(v.team.id + ':world'));
    // the facility's pad: off to the side, on dry land
    var fx = (R + 150) * (r() < 0.5 ? -1 : 1), fz = R * 0.12;
    W.land = landFn(pl, R, null);
    for (var tries = 0; tries < 12 && (W.land.wet(fx, fz) > 0 || W.land.wet(fx * 1.2, fz) > 0); tries++) { fz -= 60; }
    W.F = { x: fx, z: fz, y: Math.max(1.5, W.land.h(fx, fz)), side: Math.sign(fx) };
    W.land = landFn(pl, R, W.F);
    var low = L.el < 16 || L === LIGHT.night || L === LIGHT.dusk;
    var sunAz = low ? Math.PI + (L.az * Math.PI / 180) : (L.az * Math.PI / 180);
    W.sunDir = new T.Vector3(Math.sin(sunAz) * Math.cos(L.el * Math.PI / 180), Math.sin(L.el * Math.PI / 180), Math.cos(sunAz) * Math.cos(L.el * Math.PI / 180));
    var sc = new T.Scene(); W.scene = sc;
    var fogC = air.tint ? mixHex(L.fog, air.tint, 0.35) : L.fog;
    sc.fog = new T.FogExp2(col(fogC), air.d * (v.market === 'small' ? 1.1 : 1));
    sc.background = col(fogC);
    W.sky = makeSky(L, W.sunDir, { hor: air.tint ? mixHex(L.hor, air.tint, 0.3) : L.hor, gnd: fogC, milky: pl.lm.indexOf('observatory') >= 0 ? 1 : 0, cloud: pl.wx === 'snow' || pl.wx === 'fog' ? 1 : L.cloud });
    sc.add(W.sky);
    // light
    var hemi = new T.HemisphereLight(col(L.sky), col(L.gnd), L.hemiI); sc.add(hemi);
    var sun = new T.DirectionalLight(col(L.sun), L.sunI); W.sun = sun;
    var ld = W.sunDir.clone(); if (ld.y < 0.1) { ld.y = 0.1; ld.normalize(); }
    sun.position.copy(ld.multiplyScalar(1600)); sun.target.position.set(0, 0, 0); sc.add(sun); sc.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    var sb = R * 1.5; sun.shadow.camera.left = -sb; sun.shadow.camera.right = sb; sun.shadow.camera.top = sb; sun.shadow.camera.bottom = -sb; sun.shadow.camera.near = 100; sun.shadow.camera.far = 3600; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
    // the world (everything the water mirrors)
    var world = new T.Group(); W.world = world; sc.add(world);
    var terr, outer, lay, fm, steps = W.steps = [];
    steps.push(function () {
      terr = terrainMesh(W.land, pl, 4200, 280, R, W.F, 0); world.add(terr); W.terrain = terr;
    });
    steps.push(function () {
      outer = terrainMesh(W.land, pl, 14000, 100, R, W.F, 2100); outer.position.y = -0.5; world.add(outer);
    });
    steps.push(function () {
      lay = layoutCity(W, v); W.lay = lay;
      fm = facadeMat({ lights: L.lights, sky: L.hor, neon: pl.arch === 'neon' }); W.facade = fm;
      var bm = boxes(lay.out, fm); if (bm) world.add(bm);
      var roofMat = lam({}), rm = inst(prismG(), roofMat, lay.roofs.filter(function (x) { return x.sy > 0.05; })); if (rm) world.add(rm);
      var sm = inst(sawG(), lam({}), lay.saws); if (sm) world.add(sm);
      var cm = inst(new T.ConeGeometry(0.71, 1, 4).translate(0, 0.5, 0), std({ roughness: 0.5, metalness: 0.2 }), lay.crowns); if (cm) world.add(cm);
      var stm = inst(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), lam({}), lay.stilts); if (stm) world.add(stm);
      if (lay.spires.length) {
        var spm = inst(new T.CylinderGeometry(0.05, 0.6, 1, 6).translate(0, 0.5, 0), std({ color: '#c8ccd4', roughness: 0.4, metalness: 0.5 }), lay.spires.map(function (s) { return { x: s.x, y: s.y, z: s.z, sx: 1, sy: s.h, sz: 1 }; }));
        if (spm) world.add(spm);
        if (L.lights > 0.2) lay.spires.forEach(function (s) { var gl = glowSprite('#ff4a3a', 9, 0.9, world, s.x, s.y + s.h, s.z); W.anim.push({ o: gl, blink: 1 }); });
      }
    });
    steps.push(function () {
      var trees = plantTrees(W, v); if (trees) world.add(trees);
      var lights = cityLights(W, v, lay); if (lights) world.add(lights);
    });
    steps.push(function () {
      var streets = streetMesh(W, lay.roads || []); if (streets) world.add(streets); W.streets = streets;
      W.traffic = traffic(W, v, lay.roads || []); if (W.traffic) { world.add(W.traffic.mesh); if (W.traffic.lights) world.add(W.traffic.lights); }
    });
    // landmarks
    W.lmGroup = new T.Group(); world.add(W.lmGroup);
    pl.lm.forEach(function (k) { var f = LM[k]; if (f) steps.push(function () { try { f(W, W.lmGroup, rng(hash(v.team.id + ':' + k))); } catch (e) { if (window.console) console.warn('arrival landmark ' + k, e); } }); });
    steps.push(function () {
      try { buildFacility(W); } catch (e) { if (window.console) console.warn('arrival facility', e); }
    });
    steps.push(function () {
      // shadows: the sun's shadow box follows what the camera is looking at
      W.shadowAt = function (x, z, size) {
        var cam = sun.shadow.camera, dir = W.sunDir.clone(); if (dir.y < 0.1) { dir.y = 0.1; dir.normalize(); }
        sun.target.position.set(x, 0, z); sun.position.set(x, 0, z).add(dir.multiplyScalar(1600));
        cam.left = -size; cam.right = size; cam.top = size; cam.bottom = -size; cam.updateProjectionMatrix(); sun.target.updateMatrixWorld();
      };
      // the water, and the world upside down under it
      if (pl.water !== 'none') {
        var deep = DEEP[pl.water] || DEEP.sea; if (pl.ground === 'tropic') deep = '#14607a'; if (pl.ground === 'snow') deep = '#22384a';
        var wt = makeWater(L, W.sunDir, 12000, deep, { glitter: L === LIGHT.overcast ? 0.15 : L === LIGHT.night ? 0.35 : 1, alpha: pl.water === 'marsh' ? 0.7 : 0.58, chop: pl.water === 'sea' ? 1.2 : pl.water === 'bay' ? 0.9 : 0.6 });
        sc.add(wt); W.water = wt;
        var clipUp = [new T.Plane(new T.Vector3(0, 1, 0), 0.4)], clipDn = [new T.Plane(new T.Vector3(0, -1, 0), 0.4)];
        terr.material.clippingPlanes = clipUp; outer.material.clippingPlanes = clipUp;
        W.mirror = mirrorOf(world, clipDn); sc.add(W.mirror);
      }
    });
    steps.push(function () {
      // the air
      if (air.snow) W.snow = snowfall(sc, 4000, 900);
      if (air.flies) W.flies = fireflies(sc, W, 900);
      if (air.mist) W.mist = mistLayer(sc, L, R);
      W.update = function (dt, t) {
        W.sky.material.uniforms.time.value = t;
        if (W.water) W.water.material.uniforms.time.value = t;
        fm.userData.U.uTime.value = t;
        W.anim.forEach(function (a) {
          if (a.spin) { a.o.rotation[a.axis || 'z'] += a.spin * dt; var tw = a.o.userData.twin; if (tw) tw.rotation[a.axis || 'z'] = a.o.rotation[a.axis || 'z']; }
          if (a.blink) a.o.material.opacity = (Math.sin(t * 3 + (a.ph || 0)) > 0.3) ? 0.95 : 0.1;
          if (a.fn) a.fn(dt, t);
        });
        if (W.snow) W.snow.tick(dt);
        if (W.traffic) W.traffic.tick(Math.min(dt, 0.1));
        if (W.flies) W.flies.tick(dt, t);
      };
    });
    return W;
  }
  // the world turned upside down for the water to show (same geometry, clipped above the waterline)
  function mirrorOf(world, clip) {
    var T = TH(), m = world.clone(true), cache = new Map(), a = [], b = [];
    m.scale.y = -1;
    world.traverse(function (o) { a.push(o); }); m.traverse(function (o) { b.push(o); });
    b.forEach(function (o, i) {
      o.castShadow = false; o.receiveShadow = false; a[i].userData.twin = o;
      if (!o.material || o.isSprite || o.isPoints) return;
      var mt = o.material; if (Array.isArray(mt)) return;
      var c = cache.get(mt);
      if (!c) { c = mt.clone(); c.clippingPlanes = clip; if (mt.onBeforeCompile) { c.onBeforeCompile = mt.onBeforeCompile; c.customProgramCacheKey = function () { return 'arrFacadeM'; }; } cache.set(mt, c); }
      o.material = c;
    });
    return m;
  }
  // falling snow, fireflies, a low mist: particles around the camera
  function snowfall(sc, n, span) {
    var T = TH(), P = new Float32Array(n * 3), C = [], r = rng(99);
    for (var i = 0; i < n; i++) { P[i * 3] = (r() - 0.5) * span; P[i * 3 + 1] = r() * 300; P[i * 3 + 2] = (r() - 0.5) * span; C.push(1, 1, 1); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3));
    var m = new T.PointsMaterial({ color: 0xffffff, size: 1.6, map: glowTex(), transparent: true, depthWrite: false, opacity: 0.85, fog: true });
    var p = new T.Points(g, m); p.frustumCulled = false; sc.add(p);
    var S = { p: p, center: new T.Vector3() };
    S.tick = function (dt) {
      var a = g.attributes.position.array;
      for (var i = 0; i < n; i++) { a[i * 3 + 1] -= dt * (4 + (i % 7)); a[i * 3] += Math.sin(i + a[i * 3 + 1] * 0.05) * dt * 1.5; if (a[i * 3 + 1] < S.center.y - 60) a[i * 3 + 1] += 300; }
      g.attributes.position.needsUpdate = true;
    };
    S.follow = function (cam) { S.center.copy(cam.position); p.position.set(cam.position.x, cam.position.y - 150, cam.position.z); };
    return S;
  }
  function fireflies(sc, W, n) {
    var T = TH(), r = rng(31), P = [], C = [];
    for (var i = 0; i < n; i++) { var a = r() * 6.28, d = 60 + r() * 900, x = Math.sin(a) * d, z = Math.cos(a) * d; P.push(x, W.land.h(x, z) + 0.6 + r() * 5, z); C.push(1.0, 0.92, 0.35); }
    var p = pointCloud(P, C, 2.4, { op: 0.9 }); sc.add(p);
    var base = Float32Array.from(P);
    return { p: p, tick: function (dt, t) { var a = p.geometry.attributes.position.array; for (var i = 0; i < a.length; i += 3) { a[i] = base[i] + Math.sin(t * 0.5 + i) * 1.4; a[i + 1] = base[i + 1] + Math.sin(t * 0.8 + i * 1.3) * 0.8; } p.geometry.attributes.position.needsUpdate = true; p.material.opacity = 0.65 + 0.35 * Math.sin(t * 2.1); } };
  }
  function mistLayer(sc, L, R) {
    var T = TH(), c = mk(256, 256), g = c.getContext('2d');
    for (var i = 0; i < 90; i++) { var x = Math.random() * 256, y = Math.random() * 256, rr = 20 + Math.random() * 50, rg = g.createRadialGradient(x, y, 0, x, y, rr); rg.addColorStop(0, 'rgba(255,255,255,0.22)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 256, 256); }
    var t = cvTex(c, [3, 3]), grp = new T.Group();
    [4, 14, 28].forEach(function (y, k) {
      var m = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.MeshBasicMaterial({ map: t, color: col(L.fog), transparent: true, opacity: 0.5 - k * 0.12, depthWrite: false, fog: true }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 4; grp.add(m);
    });
    sc.add(grp); return grp;
  }

  // ------------------------------------------------------------------ landmarks: what makes each place itself
  // Each builder puts its piece where it belongs (on the shore, the hill behind town, the river) and registers anything
  // that moves. Positions come from the land, so they follow each city's own coastline and hills.
  function sh(o) { o.traverse(function (x) { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } }); return o; }
  function G() { return new (TH().Group)(); }
  function cylG(r0, r1, h, s) { var g = new (TH().CylinderGeometry)(r0, r1, h, s || 12); g.translate(0, h / 2, 0); return g; }
  function at(o, x, y, z, ry) { o.position.set(x, y, z); if (ry) o.rotation.y = ry; return o; }
  function shoreZ(W, x) { for (var z = 0; z < 2400; z += 6) if (W.land.wet(x, z) > 0.5) return z; return W.land.cd; }
  function waterPts(W, r, n, near, far, xs) { var out = [], k = 0; while (out.length < n && k++ < n * 40) { var x = (r() - 0.5) * (xs || W.R * 2.4), z0 = shoreZ(W, x), z = z0 + near + r() * (far - near); if (W.land.wet(x, z) > 0.95 && W.land.h(x, z) < -3) out.push([x, z]); } return out; }
  function hillSpot(W, r, ax, minD) { var best = null, bh = -1e9; for (var i = 0; i < 40; i++) { var a = ax + (r() - 0.5) * 1.2, d = (minD || W.R * 1.05) + r() * 300, x = Math.sin(a) * d, z = Math.cos(a) * d; if (W.land.wet(x, z) > 0) continue; var y = W.land.h(x, z); if (y > bh) { bh = y; best = { x: x, z: z, y: y }; } } return best || { x: 0, z: -W.R, y: W.land.h(0, -W.R) }; }
  function landSpot(W, x, z) { return { x: x, z: z, y: W.land.h(x, z) }; }
  function spin(W, o, speed, axis) { W.anim.push({ o: o, spin: speed, axis: axis || 'z' }); }
  function mover(W, o, fn) { W.anim.push({ fn: function (dt, t) { fn(dt, t); var tw = o.userData.twin; if (tw) { tw.position.copy(o.position); tw.rotation.copy(o.rotation); } } }); }
  function signMesh(text, c1, c2, w, h, o) { var T = TH(), c = signCanvas(text, c1, c2, o); var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: cvTex(c), toneMapped: false, fog: true, side: T.DoubleSide })); return m; }
  function boatHull(len, wid, colr, deck) {
    var T = TH(), g = G(), s = new T.Shape(); s.moveTo(-len / 2, 0); s.lineTo(len / 2 - wid * 0.6, 0); s.quadraticCurveTo(len / 2 + wid * 0.2, wid * 0.0, len / 2 + wid * 0.25, wid * 0.5); s.lineTo(-len / 2, wid * 0.5); s.lineTo(-len / 2, 0);
    var hull = new T.Mesh(new T.ExtrudeGeometry(s, { depth: wid, bevelEnabled: false }), std({ color: colr, roughness: 0.5 })); hull.rotation.x = -Math.PI / 2; hull.position.set(0, -wid * 0.2, wid / 2); g.add(hull);
    if (deck) { var dk = new T.Mesh(boxG(len * 0.45, wid * 0.55, wid * 0.7), std({ color: deck, roughness: 0.6 })); dk.position.set(-len * 0.05, wid * 0.3, 0); g.add(dk); }
    return sh(g);
  }
  var LM = {
    lighthouse: function (W, g, r) {
      var x = W.R * (0.55 + r() * 0.3) * (r() < 0.5 ? -1 : 1), z = shoreZ(W, x) + 30, y = W.land.h(x, z - 40);
      if (W.pl.relief === 'cliffs') { z -= 40; y = W.land.h(x, z); }
      var t = G(), white = std({ color: '#f4f1ea', roughness: 0.6 }), red = std({ color: '#c8352a', roughness: 0.6 });
      if (W.pl.relief !== 'cliffs') { var rock = new (TH().Mesh)(new (TH().CylinderGeometry)(14, 20, 12, 10), lam({ color: '#6a6660' })); rock.position.y = -4; t.add(rock); y = 0; }
      for (var i = 0; i < 6; i++) { var seg = new (TH().Mesh)(cylG(4.2 - i * 0.35, 4.5 - i * 0.35, 5.2), i % 2 ? red : white); seg.position.y = 2 + i * 5.2; t.add(seg); }
      var lamp = new (TH().Mesh)(cylG(2.4, 2.4, 3.2), std({ color: '#fff3c0', emissive: '#ffd27a', emissiveIntensity: W.L.lights > 0.2 ? 1.6 : 0.4 })); lamp.position.y = 33.2; t.add(lamp);
      var cap = new (TH().Mesh)(new (TH().ConeGeometry)(3.0, 3, 10), red); cap.position.y = 37.9; t.add(cap);
      sh(at(t, x, y, z)); g.add(t);
      if (W.L.lights > 0.2) {
        glowSprite('#ffe6a0', 22, 0.9, t, 0, 34.8, 0);
        var beam = new (TH().Mesh)(new (TH().ConeGeometry)(14, 220, 16, 1, true), new (TH().MeshBasicMaterial)({ color: 0xfff0c0, transparent: true, opacity: 0.09, blending: TH().AdditiveBlending, depthWrite: false, side: TH().DoubleSide }));
        beam.geometry.translate(0, -110, 0); beam.rotation.z = Math.PI / 2; var piv = G(); piv.position.y = 34.8; piv.add(beam); t.add(piv); spin(W, piv, 0.7, 'y');
      }
    },
    marina: function (W, g, r) {
      var T = TH(), wood = lam({ color: '#8a7050' });
      for (var i = 0; i < 7; i++) { var x = -W.R * 0.6 + i * W.R * 0.2, z = shoreZ(W, x); var pier = new T.Mesh(boxG(4, 1.2, 80), wood); at(pier, x, -0.4, z + 38); g.add(sh(pier)); }
      LM.yachts(W, g, r, 26);
    },
    yachts: function (W, g, r, n) {
      waterPts(W, r, n || 18, 15, 260).forEach(function (p) { var b = boatHull(14 + r() * 16, 4 + r() * 2, '#f6f6f2', '#e8eef4'); at(b, p[0], 0, p[1], r() * 6.28); g.add(b); var m = new (TH().Mesh)(cylG(0.15, 0.15, 14 + r() * 8, 4), lam({ color: '#d8d8d8' })); m.position.y = 1; b.add(m); });
    },
    clocktower: function (W, g, r) {
      var T = TH(), t = G(), x = -W.R * 0.12, z = -W.R * 0.05, y = W.land.h(x, z), stone = std({ color: '#cbbb9c', roughness: 0.9 });
      t.add(new T.Mesh(boxG(16, 90, 16), stone));
      var c = mk(256, 256), gg = c.getContext('2d'); gg.fillStyle = '#f4efe0'; gg.beginPath(); gg.arc(128, 128, 120, 0, 6.28); gg.fill(); gg.strokeStyle = '#2a2a2a'; gg.lineWidth = 10; gg.stroke(); for (var i = 0; i < 12; i++) { var a = i / 12 * 6.28; gg.fillStyle = '#2a2a2a'; gg.fillRect(128 + Math.sin(a) * 100 - 4, 128 - Math.cos(a) * 100 - 8, 8, 16); } gg.lineWidth = 9; gg.beginPath(); gg.moveTo(128, 128); gg.lineTo(128, 50); gg.moveTo(128, 128); gg.lineTo(185, 150); gg.stroke();
      var ct = cvTex(c); [0, 1, 2, 3].forEach(function (k) { var f = new T.Mesh(new T.CircleGeometry(6, 24), std({ map: ct, emissive: '#fff0c8', emissiveIntensity: W.L.lights > 0.3 ? 0.8 : 0.05, emissiveMap: ct })); f.position.set(Math.sin(k * Math.PI / 2) * 8.05, 78, Math.cos(k * Math.PI / 2) * 8.05); f.rotation.y = k * Math.PI / 2; t.add(f); });
      var top = new T.Mesh(new T.ConeGeometry(12, 26, 4), std({ color: '#4a6a5a', roughness: 0.5, metalness: 0.3 })); top.position.y = 103; top.rotation.y = Math.PI / 4; t.add(top);
      g.add(sh(at(t, x, y, z)));
    },
    pier: function (W, g, r) {
      var T = TH(), x = W.R * (0.2 + r() * 0.3) * (r() < 0.5 ? -1 : 1), z0 = shoreZ(W, x) - 10, wood = lam({ color: '#9a7a58' }), p = G();
      p.add(new T.Mesh(boxG(16, 1.5, 240), wood)); p.children[0].position.set(0, 4, 120);
      for (var i = 0; i < 24; i++) { var pl = new T.Mesh(boxG(0.8, 12, 0.8), wood); pl.position.set(i % 2 ? 7 : -7, -8, i * 10); p.add(pl); }
      g.add(sh(at(p, x, 0, z0)));
      W.pierAt = { x: x, z: z0 + 170 };
      if (W.pl.lm.indexOf('ferris') >= 0) LM._wheel(W, g, x + 0, 5.5, z0 + 190, 26, Math.PI / 2, r);
      if (W.L.lights > 0.2) { var P = [], C = []; for (var k = 0; k < 40; k++) { P.push(x + (k % 2 ? 7.5 : -7.5), 8.5, z0 + k * 6); C.push(1, 0.82, 0.5); } p.parent.add(pointCloud(P, C, 3.2)); }
    },
    ferris: function (W, g, r) { if (W.pl.lm.indexOf('pier') >= 0) return; var s = hillSpot(W, r, Math.PI * 0.75, W.R * 0.6); LM._wheel(W, g, s.x, s.y, s.z, 22, r() * 3, r); },
    _wheel: function (W, g, x, y, z, rad, ry, r) {
      var T = TH(), wh = G(), rim = std({ color: '#f4f1ea', roughness: 0.4, metalness: 0.3, emissive: W.L.lights > 0.2 ? '#ff7ac0' : '#000000', emissiveIntensity: 0.6 }), rot = G();
      rot.add(new T.Mesh(new T.TorusGeometry(rad, 0.5, 6, 48), rim));
      for (var i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2, sp = new T.Mesh(new T.BoxGeometry(0.3, rad, 0.3), rim); sp.position.set(Math.cos(a) * rad / 2, Math.sin(a) * rad / 2, 0); sp.rotation.z = a + Math.PI / 2; rot.add(sp);
        var cab = new T.Mesh(new T.BoxGeometry(2.4, 2.4, 2.4), std({ color: ['#ff5a4e', '#ffd23f', '#2ec4b6', '#3a6df0'][i % 4] })); cab.position.set(Math.cos(a) * rad, Math.sin(a) * rad, 0); rot.add(cab); }
      rot.position.y = rad + 4; wh.add(rot);
      [-1, 1].forEach(function (s) { var leg = new T.Mesh(new T.BoxGeometry(0.8, rad + 6, 0.8), rim); leg.position.set(s * rad * 0.45, (rad + 4) / 2, 2); leg.rotation.z = s * 0.4; wh.add(leg); });
      g.add(sh(at(wh, x, y, z, ry))); spin(W, rot, 0.12, 'z');
      if (W.L.lights > 0.2) glowSprite('#ff9ad0', rad * 3.2, 0.35, wh, 0, rad + 4, 0);
    },
    beach: function (W, g, r) {
      var T = TH(), list = [];
      for (var i = 0; i < 70; i++) { var x = (r() - 0.5) * W.R * 2.6, z = shoreZ(W, x) - 8 - r() * 22; if (W.land.h(x, z) > 4 || W.land.h(x, z) < 0.2) continue; list.push({ x: x, y: W.land.h(x, z) + 2.2, z: z, sx: 1, sy: 1, sz: 1, col: pick(r, ['#ff5a4e', '#ffd23f', '#2ec4b6', '#f4f1ea', '#3a6df0']) }); }
      var um = inst(new T.ConeGeometry(2.2, 1.2, 8), lam({}), list); if (um) g.add(um);
    },
    surf: function () {},
    clocks: function () {},
    bridge: function (W, g, r) { LM.truss(W, g, r, true); },
    truss: function (W, g, r, modern) {
      if (W.pl.water !== 'river') return;
      var T = TH(), x = W.R * (0.15 + r() * 0.25) * (r() < 0.5 ? -1 : 1), z0 = shoreZ(W, x) - 20, z1 = z0; for (var z = z0 + 6; z < z0 + 400; z += 4) if (W.land.wet(x, z) < 0.3) { z1 = z + 20; break; }
      var len = z1 - z0, b = G(), steel = std({ color: modern ? '#c8ccd4' : '#5a6a7a', roughness: 0.5, metalness: 0.5 });
      b.add(at(new T.Mesh(boxG(14, 1.4, len), steel), 0, 9, len / 2));
      if (!modern) for (var i = 0; i <= len / 12; i++) { [-1, 1].forEach(function (s) { var p = new T.Mesh(new T.BoxGeometry(0.6, 10, 0.6), steel); p.position.set(s * 7, 15, i * 12); b.add(p); var d = new T.Mesh(new T.BoxGeometry(0.4, 15, 0.4), steel); d.position.set(s * 7, 15, i * 12 + 6); d.rotation.x = (i % 2 ? 0.75 : -0.75); b.add(d); }); }
      if (!modern) [-1, 1].forEach(function (s) { b.add(at(new T.Mesh(boxG(0.8, 0.8, len), steel), s * 7, 19.6, len / 2)); });
      for (var k = 1; k < len / 50; k++) b.add(at(new T.Mesh(boxG(3, 10, 3), lam({ color: '#8a8680' })), 0, -2, k * 50));
      g.add(sh(at(b, x, 0, z0)));
      if (W.L.lights > 0.2) { var P = [], C = []; for (var q = 0; q < len; q += 8) { P.push(x - 7, 12, z0 + q, x + 7, 12, z0 + q); C.push(1, 0.85, 0.55, 1, 0.85, 0.55); } g.add(pointCloud(P, C, 3.5)); }
    },
    suspension: function (W, g, r) {
      if (W.pl.water !== 'river') return;
      var T = TH(), x = -W.R * 0.45, z0 = shoreZ(W, x) - 60, len = 260, b = G(), red = std({ color: '#c8c8cc', roughness: 0.5, metalness: 0.4 });
      b.add(at(new T.Mesh(boxG(18, 2, len), red), 0, 14, len / 2));
      [len * 0.28, len * 0.72].forEach(function (zz) { [-1, 1].forEach(function (s) { b.add(at(new T.Mesh(boxG(3, 70, 3), red), s * 8, 0, zz)); }); b.add(at(new T.Mesh(boxG(19, 3, 3), red), 0, 62, zz)); });
      [-1, 1].forEach(function (s) { var pts = []; for (var i = 0; i <= 40; i++) { var z = i / 40 * len, yy; if (z < len * 0.28) yy = 16 + (z / (len * 0.28)) * 54; else if (z > len * 0.72) yy = 16 + ((len - z) / (len * 0.28)) * 54; else { var u = (z - len * 0.5) / (len * 0.22); yy = 20 + 50 * u * u; } pts.push(new T.Vector3(s * 8, yy, z)); }
        b.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0xd8d8dc }))); });
      g.add(sh(at(b, x, 0, z0)));
    },
    neonsigns: function (W, g, r) {
      var T = TH(), names = (W.v.brandNames || []).filter(function (b) { return !b.shoe; }).map(function (b) { return b.name; }); if (!names.length) names = [W.v.team.city.toUpperCase()];
      var tall = W.lay.out.filter(function (b) { return b.h > 60; }).sort(function () { return r() - 0.5; }).slice(0, 8);
      tall.forEach(function (b, i) {
        var cc = ['#ff2bd6', '#21e6ff', '#ffd23f', '#7dff6a'][i % 4], txt = names[i % names.length].toUpperCase();
        var m = signMesh(txt, '#0a0612', cc, b.w * 0.9, b.w * 0.22, { glow: cc, border: false, size: 0.6 });
        m.position.set(b.x + Math.sin(b.ry) * (b.d / 2 + 0.3), b.y + b.h * (0.55 + r() * 0.35), b.z + Math.cos(b.ry) * (b.d / 2 + 0.3)); m.rotation.y = b.ry; g.add(m);
      });
    },
    searchlights: function (W, g, r) {
      var T = TH();
      for (var i = 0; i < 3; i++) { var beam = new T.Mesh(new T.ConeGeometry(18, 900, 16, 1, true), new T.MeshBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.07, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
        beam.geometry.translate(0, 450, 0); var piv = G(); piv.position.set((i - 1) * W.R * 0.5, 0, -W.R * 0.3); piv.add(beam); g.add(piv); (function (pv, ph) { W.anim.push({ fn: function (dt, t) { pv.rotation.z = Math.sin(t * 0.3 + ph) * 0.45; pv.rotation.x = Math.cos(t * 0.23 + ph) * 0.25; } }); })(piv, i * 2); }
    },
    cranes: function (W, g, r) {
      var T = TH(), x0 = W.R * 0.35 * (r() < 0.5 ? -1 : 1);
      for (var i = 0; i < 4; i++) {
        var x = x0 + i * 42, z = shoreZ(W, x) - 6, c = G(), m = std({ color: i % 2 ? '#c8352a' : '#3a6df0', roughness: 0.6, metalness: 0.3 });
        [-1, 1].forEach(function (s) { [-1, 1].forEach(function (q) { c.add(at(new T.Mesh(boxG(1.4, 42, 1.4), m), s * 9, 0, q * 7)); }); });
        c.add(at(new T.Mesh(boxG(4, 4, 90), m), 0, 42, 22)); c.add(at(new T.Mesh(boxG(5, 6, 8), m), 0, 46, 0));
        g.add(sh(at(c, x, W.land.h(x, z - 10), z - 10)));
      }
      LM.containers(W, g, r, x0);
      waterPts(W, r, 3, 40, 160).forEach(function (p) { var s = boatHull(120, 22, '#2a3444', null); for (var k = 0; k < 14; k++) s.add(at(new T.Mesh(boxG(6, 5, 19), lam({ color: pick(r, ['#c8352a', '#3a6df0', '#f2c94c', '#2a9d8f', '#e86f5a']) })), -48 + k * 7, 4, 0)); s.add(at(new T.Mesh(boxG(10, 16, 18), lam({ color: '#f4f1ea' })), 52, 4, 0)); at(s, p[0], 0, p[1], Math.PI / 2 + (r() - 0.5) * 0.3); g.add(sh(s)); });
    },
    containers: function (W, g, r, x0) {
      var T = TH(), list = []; x0 = x0 == null ? W.R * 0.4 : x0;
      for (var i = 0; i < 180; i++) { var x = x0 - 40 + (i % 12) * 7, zr = Math.floor(i / 12), z = shoreZ(W, x) - 40 - zr * 7; if (W.land.wet(x, z) > 0) continue; var st = 1 + Math.floor(r() * 3); for (var s = 0; s < st; s++) list.push({ x: x, y: W.land.h(x, z) + s * 2.6, z: z, sx: 2.4, sy: 2.5, sz: 6, col: pick(r, ['#c8352a', '#3a6df0', '#f2c94c', '#2a9d8f', '#e86f5a', '#6a6f78']) }); }
      var m = inst(boxG(1, 1, 1), lam({}), list); if (m) g.add(m);
    },
    fishboats: function (W, g, r) { waterPts(W, r, 14, 20, 220).forEach(function (p) { var b = boatHull(16, 5, pick(r, ['#c8352a', '#2a5a8a', '#f4f1ea', '#2a6a4a']), '#f4f1ea'); b.add(at(new (TH().Mesh)(cylG(0.2, 0.2, 9), lam({ color: '#444' })), 2, 1, 0)); at(b, p[0], 0, p[1], r() * 6.28); g.add(b); }); },
    spire: function (W, g, r) {
      var T = TH(), t = G(), glass = std({ color: '#8fb0c8', roughness: 0.2, metalness: 0.6 });
      [[40, 220], [32, 120], [24, 70], [14, 40]].reduce(function (y, s) { t.add(at(new T.Mesh(boxG(s[0], s[1], s[0]), glass), 0, y, 0)); return y + s[1]; }, 0);
      t.add(at(new T.Mesh(cylG(0.4, 2.2, 90, 8), std({ color: '#e0e4ea', metalness: 0.6, roughness: 0.3 })), 0, 450, 0));
      g.add(sh(at(t, 20, W.land.h(20, -30), -30)));
      glowSprite('#ff3a2a', 16, 0.9, t, 0, 540, 0); W.anim.push({ o: t.children[t.children.length - 1], blink: 1 });
    },
    helis: function (W, g, r) {
      var T = TH(), h = G(); h.add(new T.Mesh(new T.SphereGeometry(2, 8, 6), lam({ color: '#2a2a3a' }))); h.add(at(new T.Mesh(new T.BoxGeometry(7, 0.4, 0.5), lam({ color: '#2a2a3a' })), -4, 0, 0));
      var rot = new T.Mesh(new T.BoxGeometry(14, 0.1, 0.5), lam({ color: '#111' })); rot.position.y = 2.2; h.add(rot); spin(W, rot, 30, 'y');
      g.add(h); mover(W, h, function (dt, t) { h.position.set(-600 + ((t * 18) % 1200), 220 + Math.sin(t * 0.5) * 6, W.R * 0.6); });
    },
    palace: function (W, g, r) {
      var T = TH(), s = hillSpot(W, r, Math.PI, W.R * 0.55), p = G(), white = std({ color: '#f6f1e6', roughness: 0.7 }), gold = std({ color: '#e8b84a', roughness: 0.3, metalness: 0.7 });
      p.add(new T.Mesh(boxG(90, 22, 50), white)); p.add(at(new T.Mesh(boxG(40, 34, 40), white), 0, 0, 0));
      var dome = new T.Mesh(new T.SphereGeometry(16, 24, 12, 0, 6.28, 0, Math.PI / 2), gold); dome.position.y = 34; p.add(dome);
      p.add(at(new T.Mesh(cylG(1, 0.2, 14, 6), gold), 0, 50, 0));
      [-1, 1].forEach(function (k) { p.add(at(new T.Mesh(cylG(5, 5, 30, 12), white), k * 40, 0, 20)); var d2 = new T.Mesh(new T.SphereGeometry(6, 16, 8, 0, 6.28, 0, Math.PI / 2), gold); d2.position.set(k * 40, 30, 20); p.add(d2); });
      g.add(sh(at(p, s.x, s.y - 1, s.z, Math.atan2(-s.x, -s.z) + Math.PI)));
    },
    airshow: function (W, g, r) {
      var T = TH(), jets = G(); g.add(jets);
      for (var i = 0; i < 4; i++) {
        var j = G(), bm = std({ color: i % 2 ? '#c8352a' : '#f4f1ea', roughness: 0.4, metalness: 0.4 });
        j.add(at(new T.Mesh(new T.ConeGeometry(1.2, 11, 8).rotateZ(-Math.PI / 2), bm), 0, 0, 0)); j.add(at(new T.Mesh(new T.BoxGeometry(3, 0.25, 10), bm), -1, 0, 0));
        var trail = new T.Mesh(new T.PlaneGeometry(260, 3.5), new T.MeshBasicMaterial({ color: [0xff5a4e, 0xffffff, 0x3a6df0, 0xffffff][i], transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide, fog: true }));
        trail.position.x = -135; trail.rotation.x = Math.PI / 2; j.add(trail);
        j.position.set(-i * 10, -Math.abs(i - 1.5) * 4, (i - 1.5) * 11); jets.add(j);
      }
      mover(W, jets, function (dt, t) { var u = (t * 0.05) % 1; jets.position.set(-900 + u * 1800, 240 + Math.sin(u * 6.28) * 40, -W.R * 0.4); jets.rotation.z = Math.cos(u * 6.28) * 0.2; });
    },
    hangar: function (W, g, r) {
      var T = TH(), s = landSpot(W, -W.R * 0.9, -W.R * 0.4), h = G(), geo = new T.CylinderGeometry(18, 18, 50, 16, 1, false, 0, Math.PI); geo.rotateZ(Math.PI / 2); geo.rotateY(Math.PI / 2);
      h.add(new T.Mesh(geo, std({ color: '#b8bec8', roughness: 0.5, metalness: 0.4 })));
      var nm = (W.v.brandNames.filter(function (b) { return /air/i.test(b.name); })[0] || {}).name || (W.v.team.city + ' Airfield');
      var sg = signMesh(nm.toUpperCase(), '#1a2a4a', '#ffffff', 30, 5); sg.position.set(0, 12, 25.2); h.add(sg);
      g.add(sh(at(h, s.x, s.y, s.z, 0.4)));
    },
    belltower: function (W, g, r) {
      var T = TH(), t = G(), brick = std({ color: '#9a4a36', roughness: 0.9 }), x = W.R * 0.1, z = -W.R * 0.15;
      t.add(new T.Mesh(boxG(12, 52, 12), brick)); t.add(at(new T.Mesh(boxG(13, 9, 13), std({ color: '#cfc2a8' })), 0, 52, 0));
      var sp = new T.Mesh(new T.ConeGeometry(8.5, 30, 4), std({ color: '#3a5a4a', roughness: 0.5, metalness: 0.3 })); sp.position.y = 76; sp.rotation.y = Math.PI / 4; t.add(sp);
      g.add(sh(at(t, x, W.land.h(x, z), z)));
      var lawn = new T.Mesh(new T.PlaneGeometry(140, 90), lam({ color: '#5f8a3a' })); lawn.rotation.x = -Math.PI / 2; lawn.position.set(x, W.land.h(x, z + 60) + 0.25, z + 60); g.add(lawn);
    },
    quad: function () {},
    sailboats: function (W, g, r) {
      var T = TH(), pts = waterPts(W, r, 22, 25, 420);
      pts.forEach(function (p, i) {
        var b = boatHull(9, 3, '#f4f1ea', null), sailM = new T.MeshLambertMaterial({ color: col(pick(r, ['#ffffff', '#ffffff', '#f4f1ea', W.v.team.primary, '#ff5a4e'])), side: T.DoubleSide });
        var s = new T.Shape(); s.moveTo(0, 0); s.lineTo(4.5, 0); s.lineTo(0, 12); var sail = new T.Mesh(new T.ShapeGeometry(s), sailM); sail.position.set(-1.5, 1.6, 0); b.add(sail);
        b.add(at(new T.Mesh(cylG(0.12, 0.12, 13, 4), lam({ color: '#ddd' })), -1.6, 1, 0));
        var a0 = r() * 6.28; at(b, p[0], 0, p[1], a0); g.add(sh(b));
        var sp = 0.6 + r() * 1.2; mover(W, b, function (dt, t) { b.position.x += Math.cos(a0) * sp * dt; b.position.z -= Math.sin(a0) * sp * dt; b.rotation.z = Math.sin(t * 0.9 + i) * 0.05; });
      });
    },
    ferry: function (W, g, r) {
      var T = TH(), f = boatHull(44, 12, '#f4f1ea', '#f4f1ea'); f.add(at(new T.Mesh(boxG(16, 4, 8), lam({ color: '#f4f1ea' })), -2, 8, 0)); f.add(at(new T.Mesh(cylG(1.4, 1.4, 6), lam({ color: '#c8352a' })), -4, 12, 0));
      var z = shoreZ(W, 0) + 150; at(f, 0, 0, z); g.add(sh(f));
      mover(W, f, function (dt, t) { f.position.x = -500 + ((t * 6) % 1000); f.rotation.y = 0; });
    },
    skilift: function (W, g, r) {
      var T = TH(), a = Math.PI + 0.35, base = { x: Math.sin(a) * W.R * 1.1, z: Math.cos(a) * W.R * 1.1 }, top = { x: Math.sin(a) * 1150, z: Math.cos(a) * 1150 };
      base.y = W.land.h(base.x, base.z); top.y = W.land.h(top.x, top.z);
      var n = 12, pts = [], steel = lam({ color: '#5a5a62' });
      for (var i = 0; i <= n; i++) { var u = i / n, x = lerp(base.x, top.x, u), z = lerp(base.z, top.z, u), y = W.land.h(x, z); g.add(sh(at(new T.Mesh(boxG(0.9, 14, 0.9), steel), x, y, z))); g.add(at(new T.Mesh(new T.BoxGeometry(6, 0.6, 0.6), steel), x, y + 14, z)); pts.push(new T.Vector3(x, y + 13.6, z)); }
      g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x222222 })));
      var chairs = []; for (var k = 0; k < 18; k++) { var c = new T.Mesh(new T.BoxGeometry(2.4, 1.6, 1.2), lam({ color: pick(r, ['#c8352a', '#3a6df0', '#f2c94c']) })); g.add(c); chairs.push(c); }
      W.anim.push({ fn: function (dt, t) { chairs.forEach(function (c, k) { var u = ((t * 0.01 + k / chairs.length) % 1), f = u * n, i = Math.floor(f), w = f - i, p0 = pts[Math.min(i, n)], p1 = pts[Math.min(i + 1, n)]; c.position.set(lerp(p0.x, p1.x, w) + 2.5, lerp(p0.y, p1.y, w) - 2, lerp(p0.z, p1.z, w)); }); } });
      // ski runs: white ribbons down the slope
      var lodge = G(); lodge.add(new T.Mesh(boxG(26, 9, 16), lam({ color: '#6e4a32' }))); var rf = new T.Mesh(prismG(), lam({ color: '#eef2f6' })); rf.scale.set(28, 9, 19); rf.position.y = 9; lodge.add(rf); g.add(sh(at(lodge, base.x + 20, base.y, base.z + 10)));
    },
    chalets: function () {},
    smokestacks: function (W, g, r) {
      var T = TH(), brick = std({ color: '#7a3c2a', roughness: 0.9 }), stacks = [];
      for (var i = 0; i < 5; i++) { var x = W.R * (-0.5 + r()) * 0.9, z = -W.R * (0.1 + r() * 0.5); if (W.land.wet(x, z) > 0) continue; var hgt = 55 + r() * 40, s = new T.Mesh(cylG(2.6, 4.4, hgt, 12), brick); g.add(sh(at(s, x, W.land.h(x, z), z))); stacks.push([x, W.land.h(x, z) + hgt, z]); }
      smoke(W, g, stacks, '#8a8078');
    },
    glassworks: function (W, g, r) {
      var T = TH(), x = -W.R * 0.35, z = -W.R * 0.05, y = W.land.h(x, z), k = G();
      k.add(new T.Mesh(boxG(60, 16, 34), std({ color: '#8a4632' })));
      var prof = []; for (var i = 0; i <= 10; i++) { var u = i / 10; prof.push(new T.Vector2(14 * (1 - u * 0.75) + Math.sin(u * 3.1) * 4, u * 38)); }
      var kiln = new T.Mesh(new T.LatheGeometry(prof, 20), std({ color: '#9a5640', roughness: 0.9 })); kiln.position.set(-38, 0, 0); k.add(kiln);
      [-20, -6, 8, 22].forEach(function (xx) { var win = new T.Mesh(new T.PlaneGeometry(6, 5), new T.MeshBasicMaterial({ color: 0xffa040 })); win.position.set(xx, 6, 17.1); k.add(win); });
      g.add(sh(at(k, x, y, z, 0.2))); glowSprite('#ff9a3a', 50, 0.5, g, x, y + 8, z + 22); glowSprite('#ff7a2a', 30, 0.6, g, x - 38, y + 40, z);
      smoke(W, g, [[x - 38 * Math.cos(0.2), y + 38, z + 38 * Math.sin(0.2)]], '#9a8a80');
      var nm = ((W.v.brandNames.filter(function (b) { return /glass/i.test(b.name); })[0]) || {}).name; if (nm) { var sg = signMesh(nm.toUpperCase(), '#2a1a14', '#ffb627', 40, 6, { glow: '#ffb627' }); sg.position.set(0, 19, 17.2); k.add(sg); }
    },
    watertower: function (W, g, r) {
      var T = TH(), x = W.R * (0.3 + r() * 0.3), z = -W.R * 0.2, y = W.land.h(x, z), t = G(), steel = std({ color: '#8a9098', roughness: 0.6, metalness: 0.3 });
      for (var i = 0; i < 4; i++) { var a = i / 4 * 6.28 + 0.78; t.add(at(new T.Mesh(boxG(0.8, 30, 0.8), steel), Math.cos(a) * 6, 0, Math.sin(a) * 6)); }
      var c = signCanvas(W.v.team.city.toUpperCase(), '#c8ccd2', '#1d2a3a', { w: 512, h: 128, border: false, italic: false, size: 0.42 });
      var tank = new T.Mesh(new T.CylinderGeometry(9, 9, 12, 24, 1, true), std({ map: cvTex(c), roughness: 0.5, metalness: 0.2 })); tank.position.y = 36; t.add(tank);
      t.add(at(new T.Mesh(new T.ConeGeometry(9.4, 5, 24), steel), 0, 44.5, 0)); t.add(at(new T.Mesh(new T.CircleGeometry(9, 24).rotateX(Math.PI / 2), steel), 0, 30, 0));
      g.add(sh(at(t, x, y, z, Math.atan2(-x, W.R * 2 - z) + Math.PI)));
    },
    kayaks: function (W, g, r) { waterPts(W, r, 26, 10, 300).forEach(function (p, i) { var k = new (TH().Mesh)(new (TH().BoxGeometry)(4.5, 0.4, 0.9), lam({ color: pick(r, ['#ff5a4e', '#ffd23f', '#2ec4b6', '#3a6df0']) })); at(k, p[0], 0.3, p[1], r() * 6.28); g.add(k); var a0 = r() * 6.28; mover(W, k, function (dt) { k.position.x += Math.cos(a0) * dt * 1.2; k.position.z += Math.sin(a0) * dt * 1.2; }); }); },
    parks: function () {},
    steelmill: function (W, g, r) {
      var T = TH(), x = W.R * 0.3, z = -W.R * 0.2, y = W.land.h(x, z), m = G(), steel = std({ color: '#4a4a52', roughness: 0.7, metalness: 0.4 }), rust = std({ color: '#7a4a32', roughness: 0.9 });
      m.add(new T.Mesh(boxG(90, 28, 40), rust));
      [[-30, 18, 60], [-10, 14, 70], [12, 16, 64]].forEach(function (f) { m.add(at(new T.Mesh(cylG(f[1] * 0.5, f[1] * 0.6, f[2], 14), steel), f[0], 0, -30)); m.add(at(new T.Mesh(cylG(2.5, 2.5, 30, 8), steel), f[0], f[2], -30)); });
      for (var i = 0; i < 5; i++) { var o = new T.Mesh(new T.PlaneGeometry(7, 9), new T.MeshBasicMaterial({ color: 0xff7a1a })); o.position.set(-36 + i * 17, 6, 20.1); m.add(o); }
      g.add(sh(at(m, x, y, z))); glowSprite('#ff6a1a', 90, 0.55, g, x, y + 10, z + 30); glowSprite('#ffae4a', 50, 0.5, g, x - 30, y + 64, z - 30);
      smoke(W, g, [[x - 30, y + 90, z - 30], [x - 10, y + 100, z - 30]], '#6a5a52');
      var P = [], C = []; for (var k = 0; k < 160; k++) { P.push(x - 40 + r() * 80, y + 2 + r() * 20, z + 20 + r() * 6); C.push(1, 0.6 + r() * 0.3, 0.2); } var sp = pointCloud(P, C, 1.4); g.add(sp); W.anim.push({ fn: function (dt, t) { sp.material.opacity = 0.5 + 0.5 * Math.sin(t * 9); } });
    },
    solar: function (W, g, r) {
      var T = TH(), list = [], ax = r() < 0.5 ? -1 : 1, cx = ax * W.R * 1.35, cz = -W.R * 0.4;
      for (var i = 0; i < 26; i++) for (var j = 0; j < 14; j++) { var x = cx + i * 9, z = cz + j * 7; if (W.land.wet(x, z) > 0) continue; list.push({ x: x, y: W.land.h(x, z) + 1.6, z: z, sx: 7.6, sy: 0.25, sz: 4, rx: -0.5 }); }
      var m = inst(new T.BoxGeometry(1, 1, 1), std({ color: '#1d2f55', roughness: 0.25, metalness: 0.6 }), list); if (m) g.add(m);
    },
    adobemission: function (W, g, r) {
      var T = TH(), x = -W.R * 0.1, z = W.R * 0.05, y = W.land.h(x, z), c = G(), ad = std({ color: '#e0b088', roughness: 1 });
      c.add(new T.Mesh(boxG(22, 12, 40), ad)); c.add(at(new T.Mesh(boxG(26, 20, 3), ad), 0, 0, 20));
      var s = new T.Shape(); s.moveTo(-13, 0); s.lineTo(13, 0); s.lineTo(13, 4); s.quadraticCurveTo(0, 14, -13, 4); s.lineTo(-13, 0); var cap = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false }), ad); cap.position.set(0, 20, 18.5); c.add(cap);
      c.add(at(new T.Mesh(boxG(3, 3, 0.5), lam({ color: '#5a3a2a' })), 0, 22, 21.6));
      g.add(sh(at(c, x, y, z, 0.15)));
    },
    airboats: function (W, g, r) { waterPts(W, r, 10, 10, 400).forEach(function (p, i) { var T = TH(), b = G(); b.add(new T.Mesh(boxG(6, 0.7, 3), lam({ color: pick(r, ['#5a6a3a', '#c8c8c0', '#3a4a5a']) }))); var cage = new T.Mesh(new T.TorusGeometry(1.4, 0.08, 4, 16), lam({ color: '#222' })); cage.position.set(-2.4, 2.2, 0); cage.rotation.y = Math.PI / 2; b.add(cage); at(b, p[0], 0, p[1], r() * 6.28); g.add(b); var a0 = r() * 6.28, sp = 4 + r() * 4; mover(W, b, function (dt) { b.position.x += Math.cos(a0) * sp * dt; b.position.z += Math.sin(a0) * sp * dt; }); }); },
    stilthouses: function () {},
    shrimpboats: function (W, g, r) { waterPts(W, r, 8, 30, 500).forEach(function (p) { var T = TH(), b = boatHull(18, 6, '#f4f1ea', '#f4f1ea'); [-1, 1].forEach(function (s) { var a = new T.Mesh(cylG(0.15, 0.15, 16, 4), lam({ color: '#444' })); a.rotation.z = s * 0.9; a.position.y = 3; b.add(a); }); at(b, p[0], 0, p[1], r() * 6.28); g.add(b); }); },
    mills: function (W, g, r) {
      var T = TH(); for (var i = 0; i < 4; i++) { var x = -W.R * 0.5 + i * 50, z = shoreZ(W, x) - 50; if (W.land.wet(x, z) > 0) continue; var m = G(); m.add(new T.Mesh(boxG(40, 16, 18), std({ color: '#8a4632' }))); var s = new T.Mesh(sawG(), lam({ color: '#4a4440' })); s.scale.set(40, 4, 18); s.position.y = 16; m.add(s); if (i === 1) m.add(at(new T.Mesh(cylG(2, 3, 50, 10), std({ color: '#7a3c2a' })), 14, 0, 0)); g.add(sh(at(m, x, W.land.h(x, z), z))); }
      var nm = ((W.v.brandNames.filter(function (b) { return /denim/i.test(b.name); })[0]) || {}).name; if (nm) { var sg = signMesh(nm.toUpperCase(), '#1d3fa8', '#f4f1ff', 34, 6); sg.position.set(-W.R * 0.5 + 50, W.land.h(-W.R * 0.5 + 50, 0) + 22, shoreZ(W, -W.R * 0.5 + 50) - 40); g.add(sg); }
    },
    fort: function (W, g, r) {
      var T = TH(), x = W.R * 0.75 * (r() < 0.5 ? -1 : 1), z = shoreZ(W, x) - 26, y = W.land.h(x, z), f = G(), stone = std({ color: '#b8a888', roughness: 1 });
      for (var i = 0; i < 5; i++) { var a = i / 5 * 6.28, b = (i + 1) / 5 * 6.28, x0 = Math.sin(a) * 32, z0 = Math.cos(a) * 32, x1 = Math.sin(b) * 32, z1 = Math.cos(b) * 32, len = Math.hypot(x1 - x0, z1 - z0);
        var wall = new T.Mesh(boxG(len, 9, 5), stone); wall.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); wall.rotation.y = Math.atan2(-(z1 - z0), x1 - x0); f.add(wall); f.add(at(new T.Mesh(cylG(5, 6, 12, 8), stone), x0, 0, z0)); }
      f.add(at(new T.Mesh(cylG(0.25, 0.25, 22, 4), lam({ color: '#444' })), 0, 0, 0));
      var flag = new T.Mesh(new T.PlaneGeometry(7, 4.5), new T.MeshLambertMaterial({ map: cvTex(signCanvas('\u2620', '#111111', '#f4f1ea', { w: 128, h: 82, border: false, italic: false, size: 0.8 })), side: T.DoubleSide })); flag.position.set(3.5, 19.5, 0); f.add(flag);
      g.add(sh(at(f, x, y, z)));
    },
    pirateship: function (W, g, r) {
      var T = TH(), p = waterPts(W, r, 1, 60, 160)[0] || [0, W.land.cd + 100], s = boatHull(46, 13, '#3a2418', null), sailM = new T.MeshLambertMaterial({ color: 0x14121a, side: T.DoubleSide });
      s.add(at(new T.Mesh(boxG(14, 6, 11), lam({ color: '#4a2e1e' })), -16, 3, 0));
      [-10, 2, 14].forEach(function (mx, i) { s.add(at(new T.Mesh(cylG(0.5, 0.6, 34 - i * 4, 6), lam({ color: '#3a2418' })), mx, 3, 0)); [12, 22].forEach(function (sy, k) { var sl = new T.Mesh(new T.PlaneGeometry(1, 1), sailM); sl.scale.set(12 - k * 3, 8 - k * 2, 1); sl.position.set(mx, sy - i * 1.5, 0); sl.rotation.y = Math.PI / 2; s.add(sl); }); });
      at(s, p[0], 0, p[1], 0.6); g.add(sh(s)); mover(W, s, function (dt, t) { s.rotation.z = Math.sin(t * 0.6) * 0.03; s.rotation.x = Math.sin(t * 0.45) * 0.02; });
    },
    cathedral: function (W, g, r) {
      var T = TH(), x = W.R * 0.05, z = -W.R * 0.1, y = W.land.h(x, z), c = G(), st = std({ color: '#cfc2a8', roughness: 0.95 }), slate = std({ color: '#4a4f5a', roughness: 0.6 });
      c.add(new T.Mesh(boxG(22, 24, 70), st)); var rf = new T.Mesh(prismG(), slate); rf.scale.set(70, 14, 23); rf.rotation.y = Math.PI / 2; rf.position.y = 24; c.add(rf);
      [-1, 1].forEach(function (s) { c.add(at(new T.Mesh(boxG(10, 50, 10), st), s * 8, 0, 34)); var sp = new T.Mesh(new T.ConeGeometry(6, 38, 8), slate); sp.position.set(s * 8, 69, 34); c.add(sp); });
      var rose = new T.Mesh(new T.CircleGeometry(4.5, 20), new T.MeshBasicMaterial({ color: W.L.lights > 0.2 ? 0xffc880 : 0x5a4a7a })); rose.position.set(0, 26, 35.2); c.add(rose);
      g.add(sh(at(c, x, y, z, 0.1)));
    },
    racecourse: function (W, g, r) {
      var T = TH(), cx = -W.R * 1.25, cz = W.R * 0.1, y = W.land.h(cx, cz) + 0.3, rc = G();
      var trk = new T.Mesh(new T.RingGeometry(1, 1.18, 64), lam({ color: '#9a7a52' })); trk.rotation.x = -Math.PI / 2; trk.scale.set(150, 80, 1); rc.add(trk);
      var rail = new T.Mesh(new T.TorusGeometry(1.2, 0.004, 3, 80), lam({ color: '#ffffff' })); rail.rotation.x = -Math.PI / 2; rail.scale.set(150, 80, 220); rail.position.y = 1; rc.add(rail);
      var stand = new T.Mesh(boxG(90, 14, 16), std({ color: '#f4f1ea' })); stand.position.set(0, 0, -100); rc.add(stand); var cv = new T.Mesh(prismG(), lam({ color: '#2e5a3a' })); cv.scale.set(94, 6, 20); cv.position.set(0, 14, -100); rc.add(cv);
      g.add(sh(at(rc, cx, y, cz)));
    },
    roses: function (W, g, r) { var list = []; for (var i = 0; i < 260; i++) { var x = W.R * (0.1 + r() * 0.5), z = W.R * (0.25 + r() * 0.3); if (W.land.wet(x, z) > 0) continue; list.push({ x: x, y: W.land.h(x, z) + 0.6, z: z, sx: 1.2, sy: 0.9, sz: 1.2, col: pick(r, ['#e84a6a', '#f2a0b8', '#c82a4a', '#f4f1ea']) }); } var m = inst(new (TH().IcosahedronGeometry)(1, 0), lam({}), list); if (m) g.add(m); },
    observatory: function (W, g, r) {
      var T = TH(), s = hillSpot(W, r, Math.PI + 0.3, W.R * 1.1), o = G(), white = std({ color: '#eef0f4', roughness: 0.5, metalness: 0.2 });
      o.add(new T.Mesh(cylG(16, 16, 14, 24), std({ color: '#cfd2d8' })));
      var dome = new T.Mesh(new T.SphereGeometry(16.5, 28, 14, 0, 6.28, 0, Math.PI / 2), white); dome.position.y = 14; o.add(dome);
      var slit = new T.Mesh(new T.BoxGeometry(4, 18, 30), new T.MeshBasicMaterial({ color: 0x0a0e1a })); slit.position.set(0, 22, 4); slit.rotation.x = -0.5; o.add(slit);
      o.add(at(new T.Mesh(boxG(30, 8, 18), std({ color: '#cfd2d8' })), 24, 0, 0));
      g.add(sh(at(o, s.x, s.y, s.z, Math.atan2(-s.x, -s.z))));
      glowSprite('#9ab8ff', 26, 0.4, g, s.x, s.y + 28, s.z);
      var beam = new T.Mesh(new T.CylinderGeometry(0.8, 3, 600, 8, 1, true), new T.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.09, blending: T.AdditiveBlending, depthWrite: false })); beam.geometry.translate(0, 300, 0); beam.position.set(s.x, s.y + 24, s.z); beam.rotation.z = 0.35; beam.rotation.x = -0.25; g.add(beam);
    },
    rocket: function (W, g, r) {
      var T = TH(), x = W.R * 0.55, z = W.R * 0.25, y = W.land.h(x, z), k = G(), white = std({ color: '#f4f4f6', roughness: 0.4, metalness: 0.2 });
      k.add(new T.Mesh(cylG(4, 4, 60, 20), white)); k.add(at(new T.Mesh(new T.ConeGeometry(4, 14, 20), std({ color: '#c8352a' })), 0, 67, 0));
      for (var i = 0; i < 4; i++) { var f = new T.Mesh(new T.BoxGeometry(0.6, 12, 7), std({ color: '#c8352a' })); f.position.set(Math.sin(i * 1.57) * 5.5, 6, Math.cos(i * 1.57) * 5.5); f.rotation.y = i * 1.57; k.add(f); }
      var band = new T.Mesh(new T.CylinderGeometry(4.05, 4.05, 3, 20), std({ color: '#14122b' })); band.position.y = 40; k.add(band);
      g.add(sh(at(k, x, y, z))); [-1, 1].forEach(function (s) { glowSprite('#cfe0ff', 30, 0.5, g, x + s * 10, y + 2, z + 10); });
    },
    diner: function (W, g, r) {
      var T = TH(), x = W.R * 0.35, z = W.R * 0.6, y = W.land.h(x, z), d = G();
      d.add(new T.Mesh(boxG(30, 7, 12), std({ color: '#d8dde2', roughness: 0.3, metalness: 0.6 })));
      var nm = ((W.v.brandNames.filter(function (b) { return /diner/i.test(b.name); })[0]) || {}).name || 'DINER';
      var sg = signMesh(nm.toUpperCase(), '#14122b', '#ff9f1c', 24, 5, { glow: '#ff9f1c', border: false }); sg.position.set(0, 10.5, 6.2); d.add(sg);
      g.add(sh(at(d, x, y, z, -0.4))); glowSprite('#ff9f1c', 30, 0.5, d, 0, 10, 8);
    },
    turbines: function (W, g, r) {
      var T = TH(), white = std({ color: '#f2f4f6', roughness: 0.5 });
      for (var i = 0; i < 9; i++) {
        var a = Math.PI - 0.9 + i * 0.22, d = 900 + r() * 80, x = Math.sin(a) * d, z = Math.cos(a) * d, best = { y: -1e9 };
        for (var k = 0; k < 8; k++) { var dd = d - 200 + k * 60, xx = Math.sin(a) * dd, zz = Math.cos(a) * dd, yy = W.land.h(xx, zz); if (yy > best.y) best = { x: xx, z: zz, y: yy }; }
        var t = G(); t.add(new T.Mesh(cylG(1.2, 2.2, 70, 10), white)); t.add(at(new T.Mesh(new T.BoxGeometry(3, 3, 8), white), 0, 71, 1));
        var rot = G(); rot.position.set(0, 71, 5.2); for (var b = 0; b < 3; b++) { var bl = new T.Mesh(new T.BoxGeometry(1.4, 36, 0.4), white); bl.geometry.translate(0, 18, 0); bl.rotation.z = b * 2.094; rot.add(bl); } t.add(rot);
        g.add(sh(at(t, best.x, best.y - 1, best.z, Math.atan2(-best.x, -best.z)))); spin(W, rot, 0.9 + r() * 0.3, 'z');
      }
    },
    gondola: function (W, g, r) {
      var T = TH(), a = Math.PI - 0.4, p0 = { x: Math.sin(a) * W.R * 0.6, z: Math.cos(a) * W.R * 0.6 }, p1 = { x: Math.sin(a) * 1000, z: Math.cos(a) * 1000 };
      p0.y = W.land.h(p0.x, p0.z) + 20; p1.y = W.land.h(p1.x, p1.z) + 20;
      g.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(p0.x, p0.y, p0.z), new T.Vector3(p1.x, p1.y, p1.z)]), new T.LineBasicMaterial({ color: 0x222222 })));
      var cabs = []; for (var i = 0; i < 6; i++) { var c = new T.Mesh(new T.BoxGeometry(4, 4, 4), std({ color: '#c8352a' })); g.add(c); cabs.push(c); }
      W.anim.push({ fn: function (dt, t) { cabs.forEach(function (c, i) { var u = (t * 0.02 + i / cabs.length) % 1; c.position.set(lerp(p0.x, p1.x, u), lerp(p0.y, p1.y, u) - 4, lerp(p0.z, p1.z, u)); }); } });
    },
    rodeo: function (W, g, r) {
      var T = TH(), x = W.R * 0.9, z = W.R * 0.3, y = W.land.h(x, z) + 0.2, a = G();
      var dirt = new T.Mesh(new T.CircleGeometry(1, 40), lam({ color: '#b88a5a' })); dirt.rotation.x = -Math.PI / 2; dirt.scale.set(40, 26, 1); dirt.position.y = 0.2; a.add(dirt);
      var fence = new T.Mesh(new T.CylinderGeometry(1, 1, 2, 40, 1, true), lam({ color: '#f4f1ea', side: T.DoubleSide })); fence.scale.set(40, 1, 26); fence.position.y = 1; a.add(fence);
      [-1, 1].forEach(function (s) { var st = new T.Mesh(boxG(50, 8, 10), lam({ color: '#8a6a4a' })); st.position.set(0, 0, s * 34); a.add(st); });
      for (var i = 0; i < 4; i++) { var p = new T.Mesh(boxG(0.8, 22, 0.8), lam({ color: '#444' })); p.position.set(i < 2 ? -46 : 46, 0, i % 2 ? -30 : 30); a.add(p); if (W.L.lights > 0.1 || W.L === LIGHT.golden) glowSprite('#fff0c8', 14, 0.7, a, p.position.x, 22, p.position.z); }
      g.add(sh(at(a, x, y, z)));
    },
    windmill: function (W, g, r) {
      for (var i = 0; i < 4; i++) {
        var T = TH(), x = W.R * (1.3 + r()) * (r() < 0.5 ? -1 : 1), z = (r() - 0.5) * W.R * 2, y = W.land.h(x, z), m = G(), st = lam({ color: '#6a6a70' });
        for (var k = 0; k < 4; k++) { var leg = new T.Mesh(boxG(0.4, 14, 0.4), st); leg.position.set(k & 1 ? 1.4 : -1.4, 0, k & 2 ? 1.4 : -1.4); leg.rotation.z = (k & 1 ? -1 : 1) * 0.08; m.add(leg); }
        var fan = G(); fan.position.set(0, 14, 1); for (var b = 0; b < 12; b++) { var bl = new T.Mesh(new T.BoxGeometry(0.6, 3.6, 0.1), st); bl.geometry.translate(0, 2.2, 0); bl.rotation.z = b / 12 * 6.28; fan.add(bl); } m.add(fan);
        g.add(sh(at(m, x, y, z, r() * 6.28))); spin(W, fan, 1.5, 'z');
      }
    },
    skatepark: function (W, g, r) {
      var T = TH(), x = W.R * 0.3, z = W.R * 0.45, y = W.land.h(x, z) + 0.15, s = G(), conc = lam({ color: '#c8c8c4' });
      var pad = new T.Mesh(new T.PlaneGeometry(60, 40), conc); pad.rotation.x = -Math.PI / 2; s.add(pad);
      for (var i = 0; i < 5; i++) { var sh2 = new T.Shape(); sh2.moveTo(0, 0); sh2.lineTo(8, 0); sh2.quadraticCurveTo(8, 3, 0, 4); sh2.lineTo(0, 0); var rp = new T.Mesh(new T.ExtrudeGeometry(sh2, { depth: 8, bevelEnabled: false }), lam({ color: pick(r, ['#e86f5a', '#5ab0c8', '#f2c94c', '#c8c8c4']) })); rp.position.set(-25 + i * 11, 0, -4); s.add(rp); }
      g.add(sh(at(s, x, y, z)));
    },
    murals: function (W, g, r) {
      var T = TH(), names = W.v.brandNames.filter(function (b) { return !b.shoe; });
      W.lay.out.filter(function (b) { return b.h > 10 && b.h < 40; }).slice(0, 10).forEach(function (b, i) {
        var c = mk(256, 256), gg = c.getContext('2d'); gg.fillStyle = pick(r, ['#e86f5a', '#f2c94c', '#5ab0c8', '#9a6ac8', '#6ac49a']); gg.fillRect(0, 0, 256, 256);
        for (var k = 0; k < 9; k++) { gg.fillStyle = pick(r, ['#14122b', '#f4f1ea', '#ff5a4e', '#2ec4b6', '#ffd23f']); gg.beginPath(); gg.arc(r() * 256, r() * 256, 20 + r() * 60, 0, 6.28); gg.fill(); }
        if (names[i % (names.length || 1)]) { gg.font = 'italic 800 34px "Barlow Condensed",Arial'; gg.fillStyle = '#f4f1ea'; gg.textAlign = 'center'; gg.fillText(names[i % names.length].name.toUpperCase(), 128, 230); }
        var m = new T.Mesh(new T.PlaneGeometry(b.w * 0.95, Math.min(b.h * 0.8, b.w)), lam({ map: cvTex(c) }));
        m.position.set(b.x + Math.sin(b.ry) * (b.d / 2 + 0.2), b.y + 4 + Math.min(b.h * 0.8, b.w) / 2, b.z + Math.cos(b.ry) * (b.d / 2 + 0.2)); m.rotation.y = b.ry; g.add(m);
      });
    },
    reservoirdam: function () {},
    lumbermill: function (W, g, r) {
      var T = TH(), x = W.R * 0.55, z = -W.R * 0.05, y = W.land.h(x, z), m = G(), wood = std({ color: '#7a5236' });
      m.add(new T.Mesh(boxG(60, 14, 24), wood)); var rf = new T.Mesh(prismG(), lam({ color: '#4a4a44' })); rf.scale.set(62, 7, 26); rf.position.y = 14; m.add(rf);
      var burner = new T.Mesh(new T.CylinderGeometry(3, 9, 26, 16, 1, true), std({ color: '#6a4a3a', side: T.DoubleSide })); burner.position.set(-40, 13, 0); m.add(burner);
      var conv = new T.Mesh(boxG(2, 2, 50), lam({ color: '#5a5a5a' })); conv.position.set(20, 12, 30); conv.rotation.x = 0.25; m.add(conv);
      g.add(sh(at(m, x, y, z, 0.3))); smoke(W, g, [[x - 40 * Math.cos(0.3), y + 27, z + 40 * Math.sin(0.3)]], '#9a948c');
      LM.logs(W, g, r, x, z);
      var nm = ((W.v.brandNames.filter(function (b) { return /furniture|timber|oak/i.test(b.name); })[0]) || {}).name; if (nm) { var sg = signMesh(nm.toUpperCase(), '#3a2a1a', '#e8c890', 34, 5); sg.position.set(0, 17, 12.2); m.add(sg); }
    },
    logs: function (W, g, r, x0, z0) {
      var T = TH(), list = []; x0 = x0 == null ? W.R * 0.55 : x0; z0 = z0 == null ? 0 : z0;
      for (var i = 0; i < 140; i++) { var x = x0 - 50 + (i % 10) * 3.2 + r(), z = z0 + 30 + Math.floor(i / 10) * 1.6 * 0 + (Math.floor(i / 30)) * 18, lay = Math.floor((i % 30) / 10); if (W.land.wet(x, z) > 0) continue; list.push({ x: x, y: W.land.h(x, z) + 1 + lay * 1.8, z: z, rx: Math.PI / 2, sx: 1, sy: 1, sz: 1, col: '#8a6040' }); }
      var m = inst(new T.CylinderGeometry(0.9, 0.9, 14, 8), lam({}), list); if (m) g.add(m);
    },
    riverboat: function (W, g, r) {
      var T = TH(), x = -W.R * 0.2, z = shoreZ(W, x) + 30, b = G(), white = std({ color: '#f4f1ea', roughness: 0.6 });
      b.add(new T.Mesh(boxG(60, 4, 16), white)); b.add(at(new T.Mesh(boxG(48, 5, 13), white), -2, 4, 0)); b.add(at(new T.Mesh(boxG(32, 4, 11), white), -4, 9, 0)); b.add(at(new T.Mesh(boxG(10, 3.5, 8), white), -4, 13, 0));
      [-1, 1].forEach(function (s) { b.add(at(new T.Mesh(cylG(1, 1.2, 14, 10), lam({ color: '#1a1a1e' })), 14, 13, s * 3)); });
      var wheel = new T.Mesh(new T.CylinderGeometry(6, 6, 12, 16, 1, false), lam({ color: '#c8352a' })); wheel.rotation.x = Math.PI / 2; var wp = G(); wp.position.set(-33, 4, 0); wp.add(wheel); b.add(wp);
      at(b, x, 0, z, 0.05); g.add(sh(b)); spin(W, wp, -1.2, 'z');
      if (W.L.lights > 0.2) { var P = [], C = []; for (var i = 0; i < 30; i++) { P.push(-28 + i * 2, 9 + (i % 3) * 4.4, 6.8); C.push(1, 0.8, 0.45); } b.add(pointCloud(P, C, 2.6)); glowSprite('#ffb060', 60, 0.25, b, 0, 10, 0); }
      mover(W, b, function (dt, t) { b.position.x = x + Math.sin(t * 0.05) * 60; });
    },
    lanterns: function (W, g, r) {
      var P = [], C = [];
      for (var s = 0; s < 26; s++) { var x0 = (r() - 0.5) * W.R * 1.2, z0 = (r() - 0.5) * W.R * 1.0, a = r() * 6.28, len = 30 + r() * 50, y0 = W.land.h(x0, z0) + 7;
        for (var i = 0; i <= 14; i++) { var u = i / 14; P.push(x0 + Math.cos(a) * len * u, y0 - Math.sin(u * Math.PI) * 2.2, z0 + Math.sin(a) * len * u); var w = r(); C.push(1, 0.7 + w * 0.2, 0.35); } }
      g.add(pointCloud(P, C, 2.8));
    },
    jazzhall: function (W, g, r) {
      var T = TH(), x = W.R * 0.1, z = W.R * 0.3, y = W.land.h(x, z), j = G();
      j.add(new T.Mesh(boxG(28, 16, 20), std({ color: '#e8b8a0' })));
      for (var i = 0; i < 3; i++) j.add(at(new T.Mesh(boxG(28, 0.4, 3), lam({ color: '#2a2a2a' })), 0, 5 + i * 5, 11.5));
      var nm = ((W.v.brandNames.filter(function (b) { return /jazz/i.test(b.name); })[0]) || {}).name || 'JAZZ HALL';
      var sg = signMesh(nm.toUpperCase(), '#2a0a14', '#ffd23f', 24, 4, { glow: '#ffd23f', border: false }); sg.position.set(0, 18, 10.3); j.add(sg);
      g.add(sh(at(j, x, y, z, 0.2))); glowSprite('#ffb040', 34, 0.45, j, 0, 18, 12);
    },
    fair: function (W, g, r) {
      var T = TH(), cx = -W.R * 0.9, cz = W.R * 0.35, y = W.land.h(cx, cz);
      LM._wheel(W, g, cx, y, cz, 16, 0.6, r);
      for (var i = 0; i < 8; i++) { var x = cx + 30 + (i % 4) * 16, z = cz - 20 + Math.floor(i / 4) * 22, tt = G(); tt.add(new T.Mesh(cylG(5, 5, 4, 12), lam({ color: '#f4f1ea' }))); tt.add(at(new T.Mesh(new T.ConeGeometry(6, 6, 12), lam({ color: i % 2 ? '#c8352a' : '#f2c94c' })), 0, 7, 0)); g.add(sh(at(tt, x, W.land.h(x, z), z))); }
      LM.lanterns(W, g, rng(5));
    },
    barns: function (W, g, r) {
      var T = TH();
      for (var i = 0; i < 9; i++) { var a = r() * 6.28, d = W.R * (1.1 + r() * 1.6), x = Math.sin(a) * d, z = Math.cos(a) * d; if (W.land.wet(x, z) > 0) continue; var y = W.land.h(x, z), b = G();
        b.add(new T.Mesh(boxG(22, 10, 14), std({ color: '#a8302a' }))); var rf = new T.Mesh(prismG(), lam({ color: '#5a5a58' })); rf.scale.set(23, 7, 15.5); rf.position.y = 10; b.add(rf);
        b.add(at(new T.Mesh(boxG(6, 7, 0.3), lam({ color: '#f4f1ea' })), 0, 0, 7.1));
        b.add(at(new T.Mesh(cylG(3.4, 3.4, 18, 14), std({ color: '#c8ccd2', metalness: 0.4, roughness: 0.5 })), 15, 0, 0)); var dm = new T.Mesh(new T.SphereGeometry(3.4, 14, 8, 0, 6.28, 0, Math.PI / 2), std({ color: '#c8ccd2', metalness: 0.5 })); dm.position.set(15, 18, 0); b.add(dm);
        g.add(sh(at(b, x, y, z, r() * 6.28))); }
    },
    hives: function () {},
    cabins: function (W, g, r) { var pts = W.lay.out.filter(function () { return r() < 0.25; }).map(function (b) { return [b.x, b.y + b.h + 3, b.z]; }); smoke(W, g, pts.slice(0, 10), '#c8c8c8', 0.5); },
    creamery: function () {},
    elevator: function (W, g, r) {
      var T = TH(), x = W.R * 0.3, z = -W.R * 0.1, y = W.land.h(x, z), e = G(), conc = std({ color: '#d8d2c4', roughness: 1 });
      for (var i = 0; i < 6; i++) e.add(at(new T.Mesh(cylG(5, 5, 42, 18), conc), -15 + i * 10, 0, 0));
      for (var k = 0; k < 6; k++) e.add(at(new T.Mesh(cylG(5, 5, 42, 18), conc), -15 + k * 10, 0, 10));
      e.add(at(new T.Mesh(boxG(14, 24, 14), conc), 22, 30, 5)); e.add(at(new T.Mesh(boxG(64, 4, 22), conc), 3, 42, 5));
      var nm = W.v.team.city.toUpperCase() + ' CO-OP'; var sg = signMesh(nm, '#d8d2c4', '#7a3a2a', 44, 6, { border: false, italic: false }); sg.position.set(3, 34, 15.2); e.add(sg);
      g.add(sh(at(e, x, y, z, 0.2))); LM.railroad(W, g, rng(77), true);
    },
    silos: function () {},
    tractor: function (W, g, r) {
      var T = TH(), t = G(); t.add(new T.Mesh(boxG(3, 2, 5), lam({ color: '#2a8a3a' }))); t.add(at(new T.Mesh(boxG(2.4, 2, 2), lam({ color: '#2a8a3a' })), 0, 2, -1));
      [[1.6, -1.6, 1.4], [-1.6, -1.6, 1.4], [1.4, 1.8, 0.9], [-1.4, 1.8, 0.9]].forEach(function (w) { var wh = new T.Mesh(new T.CylinderGeometry(w[2], w[2], 0.8, 12), lam({ color: '#222' })); wh.rotation.z = Math.PI / 2; wh.position.set(w[0], w[2] - 0.2, w[1]); t.add(wh); });
      var x0 = -W.R * 0.8, z0 = W.R * 0.6; g.add(sh(t)); mover(W, t, function (dt, tt) { var x = x0 + Math.sin(tt * 0.04) * 120, z = z0; t.position.set(x, W.land.h(x, z), z); t.rotation.y = Math.cos(tt * 0.04) > 0 ? Math.PI / 2 : -Math.PI / 2; });
    },
    hauntedhouse: function (W, g, r) {
      var T = TH(), s = hillSpot(W, r, Math.PI + 0.6, W.R * 0.7), h = G(), dark = std({ color: '#3a3440', roughness: 1 }), roof = std({ color: '#1e1a22' });
      h.add(new T.Mesh(boxG(26, 16, 18), dark)); var rf = new T.Mesh(prismG(), roof); rf.scale.set(27, 12, 19); rf.position.y = 16; h.add(rf);
      h.add(at(new T.Mesh(cylG(4, 4, 26, 10), dark), 12, 0, 8)); h.add(at(new T.Mesh(new T.ConeGeometry(5, 12, 10), roof), 12, 32, 8));
      var win = new T.Mesh(new T.PlaneGeometry(3, 4), new T.MeshBasicMaterial({ color: 0xffc860 })); win.position.set(12, 20, 12.05); h.add(win);
      g.add(sh(at(h, s.x, s.y, s.z, Math.atan2(-s.x, -s.z)))); glowSprite('#ffb850', 18, 0.8, h, 12, 20, 13);
      W.anim.push({ fn: function (dt, t) { win.material.color.setRGB(1, 0.78, 0.38).multiplyScalar(0.6 + 0.4 * Math.abs(Math.sin(t * 1.7) * Math.sin(t * 0.43))); } });
    },
    watermill: function (W, g, r) {
      if (W.pl.water !== 'river') return;
      var T = TH(), x = W.R * 0.25, z = shoreZ(W, x) - 14, y = W.land.h(x, z - 10), m = G(), brick = std({ color: '#9a5040' });
      m.add(new T.Mesh(boxG(30, 16, 16), brick)); var rf = new T.Mesh(prismG(), lam({ color: '#3a3a3a' })); rf.scale.set(31, 8, 17); rf.position.y = 16; m.add(rf);
      var wp = G(); wp.position.set(0, 4, 12); var wh = new T.Mesh(new T.CylinderGeometry(8, 8, 3, 20, 1), lam({ color: '#6a4a32' })); wh.rotation.x = Math.PI / 2; wp.add(wh);
      for (var i = 0; i < 12; i++) { var pd = new T.Mesh(new T.BoxGeometry(0.6, 3.4, 3.4), lam({ color: '#5a3a28' })); pd.position.set(Math.cos(i / 12 * 6.28) * 8.3, Math.sin(i / 12 * 6.28) * 8.3, 0); pd.rotation.z = i / 12 * 6.28; wp.add(pd); } m.add(wp);
      g.add(sh(at(m, x, y, z - 10))); spin(W, wp, 0.6, 'z');
      var nm = ((W.v.brandNames.filter(function (b) { return /bake|mill/i.test(b.name); })[0]) || {}).name; if (nm) { var sg = signMesh(nm.toUpperCase(), '#f4eadc', '#7a3a2a', 24, 3.6, { border: false }); sg.position.set(0, 12, 8.1); m.add(sg); }
    },
    stonebridge: function (W, g, r) {
      if (W.pl.water !== 'river') return;
      var T = TH(), x = -W.R * 0.15, z0 = shoreZ(W, x) - 12, z1 = z0; for (var z = z0 + 6; z < z0 + 300; z += 3) if (W.land.wet(x, z) < 0.3) { z1 = z + 12; break; }
      var len = z1 - z0, b = G(), st = std({ color: '#b8ac94', roughness: 1 });
      b.add(at(new T.Mesh(boxG(10, 3, len), st), 0, 9, len / 2));
      var n = Math.max(2, Math.round(len / 22)); for (var i = 0; i < n; i++) { var arch = new T.Mesh(new T.TorusGeometry(len / n / 2 - 1, 1.6, 6, 16, Math.PI), st); arch.rotation.y = Math.PI / 2; arch.position.set(0, 0, (i + 0.5) * len / n); arch.scale.set(1, 0.85, 1); b.add(arch); }
      g.add(sh(at(b, x, 0, z0)));
    },
    railroad: function (W, g, r, quiet) {
      if (W.rail) return; W.rail = 1;
      var T = TH(), z0 = -W.R * 0.35, track = new T.Mesh(new T.PlaneGeometry(3000, 4), lam({ color: '#5a4a3e' })); track.rotation.x = -Math.PI / 2; track.position.set(0, W.land.h(0, z0) + 0.4, z0); g.add(track);
      [-0.8, 0.8].forEach(function (s) { g.add(at(new T.Mesh(new T.BoxGeometry(3000, 0.25, 0.2), std({ color: '#8a8a8a', metalness: 0.6 })), 0, W.land.h(0, z0) + 0.6, z0 + s)); });
      var train = G(), loco = G(); loco.add(new T.Mesh(boxG(14, 4, 3.4), std({ color: '#1e1e22' }))); loco.add(at(new T.Mesh(boxG(4, 3, 3.4), std({ color: '#1e1e22' })), -5, 4, 0)); loco.add(at(new T.Mesh(cylG(0.8, 1, 3, 8), std({ color: '#1e1e22' })), 5, 4, 0)); train.add(loco);
      for (var i = 0; i < 12; i++) train.add(at(new T.Mesh(boxG(13, 4.2, 3.2), lam({ color: pick(r, ['#8a3a2a', '#6a5a4a', '#3a4a5a', '#c8a050']) })), -15 - i * 14.5, 0.2, 0));
      g.add(sh(train)); var hd = glowSprite('#fff0c0', 14, 0.9, loco, 7.2, 3, 0);
      mover(W, train, function (dt, t) { var x = -1300 + ((t * 14) % 2600); train.position.set(x, W.land.h(Math.max(-1400, Math.min(1400, x)), z0) + 0.6, z0); });
      if (W.L.lights < 0.2) hd.visible = false;
    },
    watertower2: function () {},
    depot: function (W, g, r) {
      var T = TH(), x = -W.R * 0.1, z = -W.R * 0.35 + 12, y = W.land.h(x, z), d = G();
      d.add(new T.Mesh(boxG(36, 7, 10), std({ color: '#b0855a' }))); var rf = new T.Mesh(prismG(), lam({ color: '#6a3a2a' })); rf.scale.set(40, 3.5, 16); rf.position.y = 7; d.add(rf);
      var sg = signMesh(W.v.team.city.toUpperCase(), '#2a1a10', '#f4eadc', 22, 2.6, { border: false, italic: false }); sg.position.set(0, 6, 5.2); d.add(sg);
      g.add(sh(at(d, x, y, z)));
    },
    tilesouth: function () {}
  };
  LM.watertower2 = LM.watertower;
  // smoke: soft sprites rising and fading above each point
  var SMOKE = null;
  function smoke(W, g, pts, colr, scale) {
    var T = TH(); if (!pts.length) return;
    if (!SMOKE) { var c = mk(128, 128), gg = c.getContext('2d'); for (var i = 0; i < 26; i++) { var x = 64 + (Math.random() - 0.5) * 50, y = 64 + (Math.random() - 0.5) * 50, rr = 16 + Math.random() * 26, rg = gg.createRadialGradient(x, y, 0, x, y, rr); rg.addColorStop(0, 'rgba(255,255,255,0.3)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); gg.fillStyle = rg; gg.fillRect(0, 0, 128, 128); } SMOKE = cvTex(c); SMOKE.userData = { keep: 1 }; }
    var puffs = [];
    pts.forEach(function (p) { for (var k = 0; k < 9; k++) { var s = new T.Sprite(new T.SpriteMaterial({ map: SMOKE, color: col(colr), transparent: true, depthWrite: false, opacity: 0, fog: true })); g.add(s); puffs.push({ s: s, b: p, ph: k / 9 }); } });
    var sc = scale || 1;
    W.anim.push({ fn: function (dt, t) { puffs.forEach(function (q) { var u = (t * 0.06 + q.ph) % 1; q.s.position.set(q.b[0] + u * 40 * sc, q.b[1] + u * 70 * sc, q.b[2] + Math.sin(u * 3 + q.ph * 9) * 6); var s = (10 + u * 46) * sc; q.s.scale.set(s, s, 1); q.s.material.opacity = Math.sin(u * Math.PI) * 0.55; }); } });
  }

  // ------------------------------------------------------------------ camera moves
  // vertical field of view that shows at least `wm` metres across and `hm` metres up at distance d
  function fovFit(d, wm, hm, aspect) { var v1 = 2 * Math.atan(hm / 2 / d), v2 = 2 * Math.atan(wm / 2 / d / aspect); return Math.max(v1, v2) * 180 / Math.PI; }
  // the city: a slow, high panorama that drifts across the skyline and settles
  function camCity(W, u, aspect) {
    var T = TH(), R = W.R, e = smoother(u), A = ARCH[W.pl.arch] || ARCH.modern;
    var hk = { big: 1, mid: 0.72, small: 0.45 }[W.v.market] || 0.7, sky = Math.min(A.maxH * (A.houses ? 1 : hk), 320);
    var dk = A.houses ? 0.8 : 1;
    var d = lerp(R * 2.25, R * 1.6, e) * dk, az = lerp(-0.5, 0.2, e);
    var px = Math.sin(az) * d, pz = Math.cos(az) * d, groundAt = Math.max(0, W.land.h(px, pz), W.land.h(px * 0.8, pz * 0.8), W.land.h(px * 0.6, pz * 0.6) - 10);
    var hgt = groundAt + lerp(sky * 0.45 + R * 0.26, sky * 0.3 + R * 0.13, e) + 10;
    var p = new T.Vector3(px, hgt, pz);
    var t = new T.Vector3(lerp(-R * 0.3, R * 0.18, e), sky * 0.26 + 4 + Math.max(0, W.land.h(0, 0)) * 0.6, -R * 0.12);
    var fov = clamp(fovFit(p.distanceTo(t), R * 0.95, sky * 1.25 + 40, aspect), 26, 66);
    return { p: p, t: t, fov: fov };
  }

  // ------------------------------------------------------------------ surfaces (canvas textures, tileable)
  function noiseFill(g, W, H, base, amt, n, r) { g.fillStyle = base; g.fillRect(0, 0, W, H); for (var i = 0; i < n; i++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (r() * amt) + ')'; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); } }
  var SURF = {
    brick: function (o, r) { var c = mk(256, 256), g = c.getContext('2d'); g.fillStyle = '#8a8076'; g.fillRect(0, 0, 256, 256); for (var y = 0; y < 32; y++) for (var x = -1; x < 9; x++) { var bx = x * 32 + (y % 2 ? 16 : 0); g.fillStyle = mixHex(o.c || '#9a4a36', r() < 0.5 ? '#5a2a1e' : '#c07050', r() * 0.35); g.fillRect(bx + 1, y * 8 + 1, 30, 6); } return c; },
    stone: function (o, r) { var c = mk(256, 256), g = c.getContext('2d'); g.fillStyle = '#8a8270'; g.fillRect(0, 0, 256, 256); for (var y = 0; y < 8; y++) { var x = -(r() * 40); while (x < 256) { var w = 36 + r() * 40; g.fillStyle = mixHex(o.c || '#cfc2a8', r() < 0.5 ? '#a89c84' : '#e8dcc4', r() * 0.5); g.fillRect(x + 2, y * 32 + 2, w - 3, 29); x += w; } } return c; },
    timber: function (o, r) { var c = mk(256, 256), g = c.getContext('2d'); for (var x = 0; x < 16; x++) { g.fillStyle = mixHex(o.c || '#6e4a32', r() < 0.5 ? '#3a2416' : '#a07050', r() * 0.4); g.fillRect(x * 16, 0, 15, 256); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x * 16 + 15, 0, 1, 256); for (var k = 0; k < 6; k++) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x * 16 + r() * 14, r() * 256, 1, 20 + r() * 40); } } return c; },
    clap: function (o, r) { var c = mk(256, 256), g = c.getContext('2d'); g.fillStyle = o.c || '#eef2f4'; g.fillRect(0, 0, 256, 256); for (var y = 0; y < 256; y += 16) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, y + 14, 256, 2); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, y, 256, 1); } return c; },
    shingle: function (o, r) { var c = mk(256, 256), g = c.getContext('2d'); g.fillStyle = '#4a5058'; g.fillRect(0, 0, 256, 256); for (var y = 0; y < 16; y++) for (var x = -1; x < 17; x++) { g.fillStyle = mixHex(o.c || '#8a9098', r() < 0.5 ? '#5a6068' : '#b0b6bc', r() * 0.4); g.fillRect(x * 16 + (y % 2 ? 8 : 0) + 1, y * 16, 14, 15); } return c; },
    metal: function (o, r) { var c = mk(256, 256), g = c.getContext('2d'); g.fillStyle = o.c || '#9aa2ac'; g.fillRect(0, 0, 256, 256); for (var x = 0; x < 256; x += 16) { var gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.0)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = gr; g.fillRect(x, 0, 16, 256); } return c; },
    stucco: function (o, r) { var c = mk(256, 256), g = c.getContext('2d'); noiseFill(g, 256, 256, o.c || '#f4efe6', 0.06, 1800, r); return c; },
    adobe: function (o, r) { var c = mk(256, 256), g = c.getContext('2d'); noiseFill(g, 256, 256, o.c || '#cc9a6e', 0.1, 2600, r); return c; },
    concrete: function (o, r) { var c = mk(256, 256), g = c.getContext('2d'); noiseFill(g, 256, 256, o.c || '#b8b4ac', 0.07, 2400, r); g.fillStyle = 'rgba(0,0,0,0.15)'; for (var i = 0; i < 256; i += 64) { g.fillRect(i, 0, 1, 256); g.fillRect(0, i, 256, 1); } return c; },
    glass: function (o, r) {
      var c = mk(256, 512), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
      gr.addColorStop(0, mixHex(o.sky || '#9ab8d8', '#30465c', 0.35)); gr.addColorStop(0.55, mixHex(o.sky || '#9ab8d8', '#1a2a3a', 0.45)); gr.addColorStop(1, '#16202c'); g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
      if (o.lit) { g.fillStyle = 'rgba(255,214,150,' + (0.25 + o.lit * 0.5) + ')'; g.fillRect(0, 260, 256, 252); }
      g.fillStyle = 'rgba(20,24,30,0.9)'; for (var x = 0; x < 256; x += 64) g.fillRect(x, 0, 4, 512); for (var y = 0; y < 512; y += 128) g.fillRect(0, y, 256, 5);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(40, 0); g.lineTo(110, 0); g.lineTo(20, 512); g.lineTo(-50, 512); g.fill();
      return c;
    }
  };
  function surf(kind, o, rep) { var r = rng(hash(kind + JSON.stringify(o || {}))), c = SURF[kind](o || {}, r); var t = cvTex(c, rep || [1, 1]); return t; }
  function surfMat(kind, o, rep, extra) { var m = std(Object.assign({ map: surf(kind, o, rep), roughness: kind === 'glass' ? 0.15 : kind === 'metal' ? 0.45 : 0.9, metalness: kind === 'metal' ? 0.35 : 0 }, extra || {})); return m; }
  // a box with world-scaled texture repeats (so bricks stay brick-sized whatever the wall)
  function wallBox(w, h, d, kind, o, size, parent, x, y, z, extra) {
    var T = TH(), m = surfMat(kind, o, [Math.max(1, w / size), Math.max(1, h / size)], extra);
    var b = mesh(boxG(w, h, d), m, x, y, z, parent); return b;
  }
  // the team's crest from the sprite sheet, blown up with hard pixels
  function crestTex(team, px) {
    var S = SP(), c = null; try { c = S && S.logo ? S.logo(team) : null; } catch (e) { c = null; }
    var n = px || 256, out = mk(n, n), g = out.getContext('2d'); g.imageSmoothingEnabled = false;
    if (c) g.drawImage(c, 0, 0, n, n); else { g.fillStyle = team.primary; g.beginPath(); g.arc(n / 2, n / 2, n * 0.45, 0, 6.28); g.fill(); g.fillStyle = team.secondary; g.font = '800 ' + (n * 0.3) + 'px "Barlow Condensed",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(team.abbr, n / 2, n / 2); }
    var t = cvTex(out, null, 'px'); return t;
  }
  function crestMesh(team, size, emissive) { var T = TH(), t = crestTex(team); return new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.3, fog: true, color: emissive ? 0xffffff : 0xe8e8e8 })); }
  function wordmark(text, sub, c1, c2, w, h, o) {
    o = o || {};
    var c = mk(1024, 256), g = c.getContext('2d'); g.clearRect(0, 0, 1024, 256);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'italic 800 132px "Barlow Condensed","Arial Narrow",Arial,sans-serif';
    var tw = g.measureText(text).width, sq = Math.min(1, 980 / (tw || 1));
    g.save(); g.translate(512, sub ? 100 : 128); g.scale(sq, 1); if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = 30; } g.fillStyle = c1; g.fillText(text, 0, 0); g.restore();
    if (sub) { g.font = '700 50px "Barlow Condensed","Arial Narrow",Arial,sans-serif'; g.fillStyle = c2; g.fillText(sub, 512, 205); }
    var T = TH(), m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: cvTex(c), transparent: true, depthWrite: false, fog: true }));
    return m;
  }

  // ------------------------------------------------------------------ the training facility, outside
  // fac: glass | coastal | port | brick | lodge | shingle | adobe | clean | bayou | barn | mill | stone
  var FAC = {
    glass:   { wall: 'glass', wing: 'metal', wingC: '#2a2e36', roof: 'cant', base: 'concrete', plaza: 1, fins: 1, led: 1 },
    coastal: { wall: 'stucco', wallC: '#f6f2ea', wing: 'glass', roof: 'cant', base: 'stucco', plaza: 1, curve: 1, palms: 1 },
    port:    { wall: 'timber', wallC: '#3a2c24', wing: 'brick', wingC: '#7a3a2a', roof: 'gable', base: 'concrete', plaza: 1, glassFront: 1 },
    brick:   { wall: 'brick', wallC: '#9a4a36', wing: 'glass', roof: 'barrel', base: 'concrete', glassFront: 1 },
    lodge:   { wall: 'timber', wallC: '#6e4a32', wing: 'stone', wingC: '#a8a090', roof: 'gable', base: 'stone', glassFront: 1 },
    shingle: { wall: 'shingle', wallC: '#8a9098', wing: 'clap', wingC: '#f2f4f4', roof: 'gable', base: 'concrete' },
    adobe:   { wall: 'adobe', wallC: '#cc9a6e', wing: 'adobe', wingC: '#d8a878', roof: 'flat', base: 'adobe', vigas: 1 },
    clean:   { wall: 'metal', wallC: '#d8dce2', wing: 'glass', roof: 'flat', base: 'concrete', glassFront: 1 },
    bayou:   { wall: 'stucco', wallC: '#e8c8a8', wing: 'stucco', wingC: '#d8b898', roof: 'gable', base: 'concrete', balcony: 1 },
    barn:    { wall: 'metal', wallC: '#8a2a24', wing: 'clap', wingC: '#f4f1e8', roof: 'gable', base: 'concrete', gravel: 1 },
    mill:    { wall: 'brick', wallC: '#9a5040', wing: 'brick', wingC: '#8a4636', roof: 'gable', base: 'stone', stack: 1 },
    stone:   { wall: 'stone', wallC: '#cfc2a8', wing: 'stone', wingC: '#bfb096', roof: 'gable', base: 'stone', glassFront: 1 }
  };
  var FAC_NAME = { big: 'PERFORMANCE CENTER', mid: 'TRAINING CENTER', small: 'PRACTICE FACILITY' };
  function buildFacility(W) {
    var T = TH(), v = W.v, F = W.F, team = v.team, sty = FAC[v.place.fac] || FAC.clean, r = rng(hash(team.id + ':fac'));
    var S = { big: 1, mid: 0.74, small: 0.52 }[v.market] || 0.74, lit = W.L.lights;
    var gW = 78 * S + 14, gD = 50 * S + 8, gH = 16 * S + 5, wingW = 58 * S, wingD = 22 * S + 4, wingH = gH * 0.66;
    var g = new T.Group(); g.position.set(F.x, F.y, F.z); W.world.add(g); W.fac = g;
    var face = (F.side < 0 ? 0.35 : -0.35); g.rotation.y = face;
    var wk = { glass: 6, brick: 3, stone: 4, timber: 4, clap: 4, shingle: 3, metal: 4, stucco: 6, adobe: 6, concrete: 8 };
    var skyC = W.L.hor;
    // the gym hall
    var hall = new T.Group(); hall.position.set(-gW * 0.18, 0, -gD * 0.1); g.add(hall);
    if (sty.wall === 'glass') {
      wallBox(gW, gH, gD, 'glass', { sky: skyC, lit: lit }, gH, hall, 0, 0, 0, { emissive: '#ffffff', emissiveIntensity: 0.0 });
      hall.children[0].material.emissiveMap = hall.children[0].material.map; hall.children[0].material.emissive.set(lit > 0.2 ? '#ffd8a0' : '#000000'); hall.children[0].material.emissiveIntensity = lit * 0.6;
    } else wallBox(gW, gH, gD, sty.wall, { c: sty.wallC }, wk[sty.wall] * 2, hall, 0, 0, 0);
    // a glass front (lobby window band) on the masonry halls
    if (sty.glassFront || sty.wall !== 'glass') {
      var gf = new T.Mesh(new T.PlaneGeometry(gW * 0.62, gH * 0.42), surfMat('glass', { sky: skyC, lit: lit }, [3, 1], { emissive: lit > 0.2 ? '#ffd8a0' : '#000000', emissiveIntensity: lit * 0.7 }));
      gf.material.emissiveMap = gf.material.map; gf.position.set(gW * 0.08, gH * 0.24, gD / 2 + 0.05); hall.add(gf);
    }
    // roof
    var roofM = std({ color: sty.wall === 'glass' ? '#2a2e36' : sty.roof === 'gable' ? (v.place.ground === 'snow' ? '#eef2f6' : '#3a3c40') : '#4a4c52', roughness: 0.7, metalness: 0.2 });
    if (sty.roof === 'barrel') { var bg = new T.CylinderGeometry(gD / 2 + 1, gD / 2 + 1, gW + 2, 24, 1, false, -Math.PI / 2, Math.PI); bg.rotateZ(Math.PI / 2); var bm = mesh(bg, roofM, 0, gH - 2, 0, hall); bm.scale.y = 0.32; }
    else if (sty.roof === 'gable') { var pr = mesh(prismG(), roofM, 0, gH, 0, hall); pr.scale.set(gW + 3, gD * 0.32, gD + 3); }
    else if (sty.roof === 'cant') { mesh(boxG(gW + 18, 1.4, gD + 14), std({ color: '#e8eaee', roughness: 0.5 }), 4, gH, 4, hall); }
    else mesh(boxG(gW + 1, 1.2, gD + 1), roofM, 0, gH, 0, hall);
    if (sty.curve) { var cv = new T.CylinderGeometry(gD * 0.5, gD * 0.5, gH, 32, 1, false, 0, Math.PI); mesh(cv.translate(0, gH / 2, 0), surfMat('stucco', { c: sty.wallC }, [6, 1]), gW / 2, 0, 0, hall); }
    // the office wing beside it
    var wing = new T.Group(); wing.position.set(gW * 0.32 + wingW * 0.5 - 4, 0, gD * 0.18); g.add(wing);
    if (sty.wing === 'glass') { var wm = wallBox(wingW, wingH, wingD, 'glass', { sky: skyC, lit: lit }, wingH, wing, 0, 0, 0); wm.material.emissiveMap = wm.material.map; wm.material.emissive.set(lit > 0.2 ? '#ffd8a0' : '#000'); wm.material.emissiveIntensity = lit * 0.7; }
    else wallBox(wingW, wingH, wingD, sty.wing, { c: sty.wingC }, (wk[sty.wing] || 4) * 2, wing, 0, 0, 0);
    if (sty.roof === 'gable' || sty.wing === 'clap') { var pr2 = mesh(prismG(), roofM, 0, wingH, 0, wing); pr2.scale.set(wingW + 2, wingD * 0.4, wingD + 2); }
    else mesh(boxG(wingW + 1, 0.9, wingD + 1), roofM, 0, wingH, 0, wing);
    // windows on the wing (rows)
    if (sty.wing !== 'glass') for (var fl = 0; fl < Math.max(1, Math.floor(wingH / 4)); fl++) for (var k = 0; k < Math.floor(wingW / 5); k++) {
      var wn = new T.Mesh(new T.PlaneGeometry(2.6, 1.8), std({ color: '#26323e', roughness: 0.2, emissive: lit > 0.2 && r() < 0.7 ? '#ffd29a' : '#000000', emissiveIntensity: 0.9 }));
      wn.position.set(-wingW / 2 + 3 + k * 5, 2.2 + fl * 4, wingD / 2 + 0.06); wing.add(wn);
    }
    // the front: a canopy, the crest and the name
    // the entry tower: the crest high on it, so it reads in a tall frame
    var cX = -gW * 0.1, cS = Math.min(gH * 0.5, 11 * S + 4), towH = Math.max(gH + 3.5, 12 + cS * 1.3);
    wallBox(cS * 1.5, towH, 5, sty.wall === 'glass' || sty.wall === 'metal' ? 'metal' : sty.wall, { c: sty.wall === 'glass' || sty.wall === 'metal' ? mixHex(team.primary, '#202228', 0.55) : sty.wallC }, 6, g, cX, 0, gD * 0.4 + 1.5);
    mesh(boxG(cS * 1.5 + 1, 0.8, 6), std({ color: '#2a2c32', roughness: 0.6 }), cX, towH, gD * 0.4 + 1.5, g);
    var crest = crestMesh(team, cS, true); crest.position.set(cX, towH - cS * 0.72, gD * 0.4 + 4.06); g.add(crest);
    if (lit > 0.2) glowSprite(team.primary, gH * 1.6, 0.35, g, crest.position.x, crest.position.y, crest.position.z + 1);
    var nmW = Math.min(gW * 0.46, 34), name = wordmark((team.city + ' ' + team.name).toUpperCase(), FAC_NAME[v.market] || 'TRAINING CENTER', sty.wall === 'glass' || lum(sty.wallC || '#888') < 120 ? '#ffffff' : '#1a1a22', bright(team.primary), nmW, nmW / 4, { glow: lit > 0.2 ? team.primary : null });
    name.position.set(cX, 5.8 + nmW / 8, gD * 0.4 + 6.6); g.add(name);
    var canopy = mesh(boxG(gW * 0.42, 0.6, 7), std({ color: team.primary, roughness: 0.6 }), cX, 5.2, gD * 0.4 + 3.5, g);
    [-1, 1].forEach(function (s) { mesh(boxG(0.5, 5.2, 0.5), std({ color: '#2a2a30' }), canopy.position.x + s * gW * 0.19, 0, gD * 0.4 + 6.4, g); });
    // fins in the team colour, an LED ribbon, flags, lights
    if (sty.fins) for (var i = 0; i < 14; i++) mesh(boxG(0.7, gH + 2, 2.2), std({ color: i % 2 ? team.primary : '#e8eaee', roughness: 0.5 }), -gW * 0.18 - gW / 2 + 3 + i * (gW / 14), 0, gD * 0.4 + 1.2, g);
    if (sty.led) { var led = new T.Mesh(new T.BoxGeometry(gW + 18, 0.5, 0.3), new T.MeshBasicMaterial({ color: col(bright(team.primary)) })); led.position.set(-gW * 0.18 + 4, gH - 0.6, gD * 0.4 + 7.2); g.add(led); }
    if (sty.vigas) for (var q = 0; q < 16; q++) mesh(new T.CylinderGeometry(0.3, 0.3, 3, 6).rotateX(Math.PI / 2), lam({ color: '#5a3a24' }), -gW * 0.18 - gW / 2 + 2 + q * gW / 16, gH - 1.6, gD / 2 - gD * 0.1 + 1.2, g);
    if (sty.balcony) { mesh(boxG(wingW, 0.4, 3), lam({ color: '#2a2a2a' }), wing.position.x, wingH * 0.5, wing.position.z + wingD / 2 + 1.5, g); for (var b2 = 0; b2 < wingW / 2; b2++) mesh(boxG(0.12, 1.2, 0.12), lam({ color: '#2a2a2a' }), wing.position.x - wingW / 2 + b2 * 2, wingH * 0.5 + 0.4, wing.position.z + wingD / 2 + 2.9, g, false); }
    if (sty.stack) mesh(cylG(1.8, 2.6, gH * 2.4, 12), std({ color: '#7a3c2a' }), -gW * 0.18 - gW * 0.4, 0, -gD * 0.3, g);
    var nFlag = v.market === 'big' ? 5 : v.market === 'mid' ? 3 : 1;
    for (var f = 0; f < nFlag; f++) {
      var px = cX + gW * 0.24 + f * 7, pz = gD * 0.4 + 18;
      mesh(cylG(0.15, 0.2, 13, 6), std({ color: '#d8dce2', metalness: 0.6, roughness: 0.3 }), px, 0, pz, g);
      var fc = mk(128, 80), fg = fc.getContext('2d'); fg.fillStyle = f % 2 ? team.secondary : team.primary; fg.fillRect(0, 0, 128, 80); fg.imageSmoothingEnabled = false; var lg = SP() && SP().logo ? SP().logo(team) : null; if (lg) fg.drawImage(lg, 40, 16, 48, 48);
      var flag = new T.Mesh(new T.PlaneGeometry(4.2, 2.6, 8, 1), new T.MeshLambertMaterial({ map: cvTex(fc), side: T.DoubleSide })); flag.position.set(px + 2.1, 11.6, pz); g.add(flag);
      (function (fl, ph) { var p0 = fl.geometry.attributes.position.array.slice(); W.anim.push({ fn: function (dt, t) { var a = fl.geometry.attributes.position.array; for (var i = 0; i < a.length; i += 3) { var u = (p0[i] + 2.1) / 4.2; a[i + 2] = Math.sin(t * 5 + u * 5 + ph) * 0.35 * u; } fl.geometry.attributes.position.needsUpdate = true; } }); })(flag, f);
    }
    // the plaza and the lot
    var sunK = clamp(0.8 / (W.L.sunI * Math.max(0, Math.sin(W.L.el * Math.PI / 180)) + W.L.hemiI * 0.5 + 0.05), 0.3, 1);
    var plz = new T.Mesh(new T.PlaneGeometry(gW * 1.9, 60), surfMat('concrete', { c: mixHex('#000000', sty.gravel ? '#a89c88' : '#c2beb6', sunK) }, [gW * 1.9 / 16, 60 / 16]));
    plz.rotation.x = -Math.PI / 2; plz.position.set(gW * 0.1, 0.12, gD * 0.4 + 26); plz.receiveShadow = true; g.add(plz);
    var court = new T.Mesh(new T.PlaneGeometry(gW * 0.55, 3), std({ color: team.primary, roughness: 0.8 })); court.rotation.x = -Math.PI / 2; court.position.set(-gW * 0.1, 0.16, gD * 0.4 + 12); g.add(court);
    var cars = [];
    for (var c2 = 0; c2 < (v.market === 'small' ? 10 : 22); c2++) cars.push({ x: gW * 0.45 + (c2 % 11) * 4.2, y: 0.1, z: gD * 0.4 + 16 + Math.floor(c2 / 11) * 9, sx: 2.1, sy: 1.5, sz: 4.4, col: pick(r, ['#c8ccd4', '#1a1a1e', '#8a1a1a', '#f4f4f4', '#2a3a5a', '#5a5a60', team.primary]) });
    var cm = inst(boxG(1, 1, 1), std({ roughness: 0.3, metalness: 0.5 }), cars); if (cm) g.add(cm);
    var poles = []; for (var lp = 0; lp < 6; lp++) { var lx = -gW * 0.5 + lp * gW * 0.3, lz = gD * 0.4 + 36; mesh(cylG(0.18, 0.22, 8, 6), std({ color: '#2a2a30' }), lx, 0, lz, g); if (lit > 0.2) glowSprite('#ffe8c0', 8, 0.9, g, lx, 8, lz); }
    // trees of the place around it
    var tk = v.place.trees[0], tl = [];
    for (var t2 = 0; t2 < 26; t2++) { var a = t2 / 26 * 6.28, d = gW * (0.85 + r() * 0.5), tx = Math.cos(a) * d, tz = Math.sin(a) * d * 0.8; if (tz > gD * 0.3 && Math.abs(tx) < gW * 0.7) continue; tl.push({ x: tx, y: 0, z: tz, sx: 1, sy: 1, sz: 1, ry: r() * 6, col: (TREE_COLS[tk] || ['#ffffff'])[t2 % (TREE_COLS[tk] || ['#fff']).length] }); }
    if (sty.palms && tk !== 'palm') tk = 'palm';
    // the walk to the door: a band of pavers in the team colour, planters with trees on both sides
    var walk = new T.Mesh(new T.PlaneGeometry(9, 46), std({ color: mixHex('#000000', mixHex(team.primary, '#808080', 0.35), sunK + 0.1), roughness: 0.85 })); walk.rotation.x = -Math.PI / 2; walk.position.set(cX, 0.15, gD * 0.4 + 30); walk.receiveShadow = true; g.add(walk);
    var pls = []; for (var pi = 0; pi < 4; pi++) [-1, 1].forEach(function (sd) { var x = cX + sd * 9.5, z = gD * 0.4 + 14 + pi * 11; pls.push({ x: x, y: 0, z: z, sx: 3.2, sy: 1.0, sz: 3.2 }); tl.push({ x: x, y: 0.9, z: z, sx: 0.5, sy: 0.5, sz: 0.5, ry: pi + sd, col: (TREE_COLS[tk] || ['#ffffff'])[0] }); });
    var plm = inst(boxG(1, 1, 1), std({ color: mixHex('#000000', '#b0aca4', sunK + 0.1), roughness: 0.9 }), pls); if (plm) g.add(plm);
    var tm = inst(treeGeo(tk), lam({ vertexColors: true }), tl); if (tm) g.add(tm);
    g.traverse(function (o) { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
    W.facDims = { gW: gW, gD: gD, gH: gH, face: face };
    // the sun's shadows follow the facility while it is on screen
    return g;
  }
  // scene 2: a crane shot that comes down over the plaza to the front door, ending low under the crest
  function camFacility(W, u, aspect) {
    var T = TH(), D = W.facDims, g = W.fac, e = smoother(u), gW = D.gW, gD = D.gD, gH = D.gH;
    var fz = gD * 0.4, cx = -gW * 0.1;
    var p = new T.Vector3(cx + lerp(-gW * 0.16, gW * 0.05, e), lerp(gH * 3.0, 3.2, e), fz + lerp(gW * 1.2, gW * 0.8, e));
    var t = new T.Vector3(cx + lerp(-gW * 0.04, 0, e), lerp(gH * 0.15, gH * 0.66, e), fz - lerp(gD * 0.45, 0, e));
    g.updateMatrixWorld(); g.localToWorld(p); g.localToWorld(t);
    return { p: p, t: t, fov: clamp(fovFit(p.distanceTo(t), gW * lerp(1.1, 0.6, e), gH * 1.6, aspect), 30, 64) };
  }
  // ------------------------------------------------------------------ inside the facility: shared pieces
  // The interiors follow the building's style (FAC): what the upper walls are made of, how the light comes in, what
  // holds the roof up and how warm the lamps are. A glass performance center reads cool and bright; a timber lodge
  // reads warm and low.
  var INT = {
    glass:   { up: 'concrete', upC: '#c4c8ce', win: 'curtain', truss: 'steel', trussC: '#262a32', ceil: '#1c2026', lamp: '#eef4ff', warm: 0.0, pad: 1 },
    coastal: { up: 'stucco', upC: '#efebe3', win: 'curtain', truss: 'steel', trussC: '#e2e2e4', ceil: '#cfcfd2', lamp: '#fff6e8', warm: 0.25, pad: 1 },
    port:    { up: 'metal', upC: '#59626d', win: 'clere', truss: 'steel', trussC: '#24282e', ceil: '#2a2e34', lamp: '#f4f0e6', warm: 0.2, pad: 1 },
    brick:   { up: 'brick', upC: '#94483a', win: 'tall', truss: 'steel', trussC: '#26262a', ceil: '#262222', lamp: '#ffe6c4', warm: 0.5, pad: 1 },
    lodge:   { up: 'timber', upC: '#7a5236', win: 'clere', truss: 'wood', trussC: '#6a4428', ceil: '#46301f', lamp: '#ffe0b4', warm: 0.7, pad: 1 },
    shingle: { up: 'clap', upC: '#e6eaec', win: 'tall', truss: 'wood', trussC: '#8a6a4a', ceil: '#c4c0b8', lamp: '#fff4e0', warm: 0.35, pad: 1 },
    adobe:   { up: 'adobe', upC: '#d2a47a', win: 'tall', truss: 'viga', trussC: '#5a3a24', ceil: '#c0946c', lamp: '#ffe6c4', warm: 0.6, pad: 1 },
    clean:   { up: 'concrete', upC: '#e4e6ea', win: 'curtain', truss: 'steel', trussC: '#eceef0', ceil: '#dcdee2', lamp: '#f4f8ff', warm: 0.0, pad: 1 },
    bayou:   { up: 'clap', upC: '#e6d6be', win: 'tall', truss: 'wood', trussC: '#6a4a30', ceil: '#56402e', lamp: '#ffdeae', warm: 0.6, pad: 1 },
    barn:    { up: 'timber', upC: '#94382a', win: 'clere', truss: 'wood', trussC: '#58381f', ceil: '#38281e', lamp: '#ffe2b8', warm: 0.7, pad: 1 },
    mill:    { up: 'brick', upC: '#874434', win: 'tall', truss: 'steel', trussC: '#36302c', ceil: '#28221e', lamp: '#ffe0ae', warm: 0.6, pad: 1 },
    stone:   { up: 'stone', upC: '#cbbea4', win: 'tall', truss: 'wood', trussC: '#5a4030', ceil: '#46382a', lamp: '#fff0d6', warm: 0.5, pad: 1 }
  };
  function intOf(v) { return INT[v.place.fac] || INT.clean; }
  // a canvas measured in metres: draw(g) works in metres, the canvas is ppm pixels a metre (capped at 2048)
  function cvm(wm, hm, ppm, draw) {
    var k = Math.min(ppm, 2048 / wm, 2048 / hm), c = mk(Math.max(2, Math.round(wm * k)), Math.max(2, Math.round(hm * k))), g = c.getContext('2d');
    g.save(); g.scale(c.width / wm, c.height / hm); draw(g, wm, hm); g.restore(); return c;
  }
  function planeAt(w, h, mat, parent, x, y, z, ry) { var T = TH(), m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry || 0; m.receiveShadow = true; parent.add(m); return m; }
  function fontOf(px, wt, it) { return (it ? 'italic ' : '') + (wt || 800) + ' ' + px + 'px "Barlow Condensed","Arial Narrow",Arial,sans-serif'; }
  // the view out of a window: this city's sky and light, its skyline or its trees, in silhouette
  function outsideTex(v, L, wide) {
    var pl = v.place, A = ARCH[pl.arch] || ARCH.modern, r = rng(hash(v.team.id + ':out'));
    var c = mk(1024, 512), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
    var air = AIR[pl.wx] || AIR.haze, hor = air.tint ? mixHex(L.hor, air.tint, 0.3) : L.hor;
    gr.addColorStop(0, L.zen); gr.addColorStop(0.62, hor); gr.addColorStop(1, mixHex(hor, L.fog, 0.5)); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    if (L.disc || L.glow > 0.8) { var sg = g.createRadialGradient(300, 330, 4, 300, 330, 260); sg.addColorStop(0, 'rgba(255,240,210,0.9)'); sg.addColorStop(0.15, 'rgba(255,200,140,0.35)'); sg.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = sg; g.fillRect(0, 0, 1024, 512); }
    if (L.stars) { g.fillStyle = 'rgba(255,255,255,0.8)'; for (var s = 0; s < 120; s++) g.fillRect(r() * 1024, r() * 260, 1.5, 1.5); }
    var far = mixHex(hor, L.zen, 0.15), mid = mixHex(mixHex(hor, '#1a1e28', 0.45), L.fog, 0.2), near = mixHex('#141820', L.zen, 0.15);
    if (pl.ground === 'snow') near = mixHex('#c8d0dc', L.fog, 0.3);
    // the land far off: mountains, mesas or rolling hills
    g.fillStyle = far; g.beginPath(); g.moveTo(0, 512);
    for (var x = 0; x <= 1024; x += 8) {
      var hgt = pl.relief === 'alps' || pl.relief === 'mountains' ? 170 + ridged(x / 260, 3.1) * 150 : pl.relief === 'mesas' ? 330 - (vnoise(x / 180, 1.7) > 0.1 ? 70 : 0) : pl.relief === 'flat' ? 380 : 330 + fbm(x / 300, 2.2) * 60;
      g.lineTo(x, hgt);
    }
    g.lineTo(1024, 512); g.fill();
    if (pl.relief === 'alps' || pl.ground === 'snow') { g.fillStyle = 'rgba(255,255,255,0.35)'; for (var xs = 0; xs < 1024; xs += 8) { var hs = 170 + ridged(xs / 260, 3.1) * 150; if (hs < 250) g.fillRect(xs, hs, 8, 16); } }
    // the town: towers, or roofs, in the middle distance
    var lit = L.lights > 0.3;
    var nB = A.houses ? 70 : 46;
    for (var b = 0; b < nB; b++) {
      var bx = r() * 1024, bw = A.houses ? 18 + r() * 26 : 24 + r() * 46, bh = A.houses ? 14 + r() * 26 : (30 + r() * 170) * ({ big: 1, mid: 0.7, small: 0.45 }[v.market] || 0.7);
      g.fillStyle = mixHex(mid, '#000000', r() * 0.15); g.fillRect(bx, 420 - bh, bw, bh + 92);
      if (A.houses) { g.beginPath(); g.moveTo(bx - 3, 420 - bh); g.lineTo(bx + bw / 2, 420 - bh - bw * 0.45); g.lineTo(bx + bw + 3, 420 - bh); g.fill(); }
      if (lit) { g.fillStyle = 'rgba(255,214,150,0.85)'; for (var wy = 420 - bh + 5; wy < 430; wy += 7) for (var wx = bx + 3; wx < bx + bw - 3; wx += 6) if (r() < 0.35) g.fillRect(wx, wy, 3, 3); }
    }
    // trees in front, of the kind that grows there
    var tk = pl.trees[0]; g.fillStyle = near;
    for (var t = 0; t < 60; t++) {
      var tx = r() * 1040 - 8, ty = 440 + r() * 40, ts = 26 + r() * 34;
      if (tk === 'palm') { g.fillRect(tx, ty - ts * 1.6, 3, ts * 1.6 + 60); for (var f = 0; f < 6; f++) { g.beginPath(); g.ellipse(tx + Math.cos(f) * 14, ty - ts * 1.6 + Math.sin(f * 2) * 4, 16, 4, f * 0.6, 0, 6.3); g.fill(); } }
      else if (/pine|redwood|cypress|juniper/.test(tk)) { g.beginPath(); g.moveTo(tx - ts * 0.35, ty + 60); g.lineTo(tx, ty - ts * (tk === 'redwood' ? 2.6 : 1.5)); g.lineTo(tx + ts * 0.35, ty + 60); g.fill(); }
      else { g.beginPath(); g.arc(tx, ty - ts * 0.4, ts * 0.6, 0, 6.3); g.fill(); g.fillRect(tx - 2, ty, 4, 70); }
    }
    g.fillRect(0, 470, 1024, 42);
    if (pl.wx === 'snow') { g.fillStyle = 'rgba(255,255,255,0.75)'; for (var sn = 0; sn < 260; sn++) g.fillRect(r() * 1024, r() * 512, 2, 2); }
    var tx2 = cvTex(c); return tx2;
  }
  // a hoop: base, padded arm, glass board, orange rim, white net (net returned so it can swish)
  function hoop(parent, x, dir, team, H) {
    var T = TH(), g = new T.Group(); g.position.set(x, 0, 0); g.rotation.y = dir > 0 ? 0 : Math.PI; parent.add(g);
    var pad = std({ color: team.primary, roughness: 0.75 }), dark = std({ color: '#1c1e24', roughness: 0.5, metalness: 0.4 });
    mesh(boxG(1.6, 1.0, 2.2), pad, 2.6, 0, 0, g);                     // the base, padded in the team colour
    mesh(boxG(0.5, 3.0, 0.5), dark, 2.4, 1.0, 0, g);                   // the post
    var arm = mesh(new T.BoxGeometry(2.0, 0.35, 0.35), dark, 1.5, 3.9, 0, g); arm.rotation.z = -0.38;
    mesh(new T.BoxGeometry(0.62, 0.9, 0.62), pad, 2.4, 1.6, 0, g);     // pad on the post
    var board = new T.Mesh(new T.BoxGeometry(0.05, 1.07, 1.83), new T.MeshStandardMaterial({ color: 0xd8e8f4, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.2, depthWrite: false }));
    board.position.set(0.4, 3.45, 0); g.add(board);
    var edge = new T.MeshBasicMaterial({ color: 0xf4f4f4 });
    [[0.4, 3.45 + 0.52, 0, 0.06, 0.04, 1.83], [0.4, 3.45 - 0.52, 0, 0.06, 0.04, 1.83], [0.4, 3.45, 0.9, 0.06, 1.07, 0.04], [0.4, 3.45, -0.9, 0.06, 1.07, 0.04],
     [0.38, 3.32, 0, 0.06, 0.04, 0.59], [0.38, 3.32 + 0.45, 0, 0.06, 0.04, 0.59], [0.38, 3.32 + 0.225, 0.29, 0.06, 0.45, 0.04], [0.38, 3.32 + 0.225, -0.29, 0.06, 0.45, 0.04]].forEach(function (e) {
      var m = new T.Mesh(new T.BoxGeometry(e[3], e[4], e[5]), edge); m.position.set(e[0], e[1], e[2]); g.add(m);
    });
    var padB = mesh(new T.BoxGeometry(0.12, 0.14, 1.9), pad, 0.44, 2.86, 0, g);
    var rim = new T.Mesh(new T.TorusGeometry(0.23, 0.018, 6, 24), std({ color: '#ff5a1e', roughness: 0.4, metalness: 0.3, emissive: '#3a1000' })); rim.rotation.x = Math.PI / 2; rim.position.set(-0.03, 3.05, 0); g.add(rim);
    mesh(new T.BoxGeometry(0.2, 0.03, 0.12), rim.material, 0.27, 3.05, 0, g);
    // the net: twelve cords, tapering down
    var pts = [], n = 12;
    for (var i = 0; i < n; i++) {
      var a = i / n * 6.283, a2 = (i + 0.5) / n * 6.283;
      pts.push(Math.cos(a) * 0.23 - 0.03, 3.05, Math.sin(a) * 0.23, Math.cos(a2) * 0.15 - 0.03, 2.62, Math.sin(a2) * 0.15);
      pts.push(Math.cos(a2) * 0.15 - 0.03, 2.62, Math.sin(a2) * 0.15, Math.cos(a + 6.283 / n) * 0.23 - 0.03, 3.05, Math.sin(a + 6.283 / n) * 0.23);
      pts.push(Math.cos(a2) * 0.15 - 0.03, 2.62, Math.sin(a2) * 0.15, Math.cos(a2) * 0.13 - 0.03, 2.6, Math.sin(a2) * 0.13);
    }
    var ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    var net = new T.LineSegments(ng, new T.LineBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.85 })); g.add(net);
    g.userData = { rim: new T.Vector3(x - dir * 0.03, 3.05, 0), net: net };
    return g;
  }
  // the people: the game's own sprites standing in the room
  function playerDraw(look, kit) { return function (p, f) { return SP().player(look, kit, p, f); }; }
  function nF(p) { var S = SP(), k = String(p).replace(/@[bs]$/, ''); return (S && S.POSES && S.POSES[k]) || 4; }

  // ------------------------------------------------------------------ scene 3 + 4: the practice court
  function buildGym(v, L) {
    var T = TH(), team = v.team, I = intOf(v), r = rng(hash(team.id + ':gym'));
    var big = v.market === 'big', small = v.market === 'small';
    var RX = big ? 22 : small ? 18 : 20, RZ = big ? 15 : small ? 11.5 : 13, H = big ? 13 : small ? 9.5 : 11;
    var G = { v: v, RX: RX, RZ: RZ, H: H, anim: [], actors: [], hoops: [], lamps: [] };
    var sc = new T.Scene(); G.scene = sc; sc.background = col('#0a0a0c');
    var room = new T.Group(); G.room = room; sc.add(room);
    var day = L.el > 4 && L !== LIGHT.dusk && L !== LIGHT.night, overcast = L === LIGHT.overcast;
    var lamp = I.lamp, kit = { primary: team.secondary, secondary: team.primary };
    if (lum(team.secondary) > 225 && lum(team.primary) > 170) kit = { primary: '#f4f4f4', secondary: mixHex(team.primary, '#000000', 0.4) };
    G.kit = kit;
    // ---- the floor: maple, the lines, the key in the team colour, the crest at centre court, the city on the apron
    var fw = RX * 2, fd = RZ * 2;
    var floorC = cvm(fw, fd, 48, function (g) {
      var wood = mixHex('#d39a58', '#e0b47a', I.warm * 0.5);
      g.fillStyle = wood; g.fillRect(0, 0, fw, fd);
      for (var y = 0; y < fd; y += 0.06) { var off = r() * 3; for (var x = -off; x < fw; x += 1.8 + r() * 1.4) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '90,50,20' : '255,235,200') + ',' + (0.04 + r() * 0.09) + ')'; g.fillRect(x, y, 1.8, 0.058); } }
      g.translate(fw / 2, fd / 2);
      // the apron outside the court, stained in the team colour
      g.fillStyle = mixHex(team.primary, '#000000', 0.15); g.globalAlpha = 0.82;
      g.fillRect(-fw / 2, -fd / 2, fw, fd / 2 - 7.62); g.fillRect(-fw / 2, 7.62, fw, fd / 2 - 7.62); g.fillRect(-fw / 2, -7.62, fw / 2 - 14.33, 15.24); g.fillRect(14.33, -7.62, fw / 2 - 14.33, 15.24);
      g.globalAlpha = 1;
      // the keys
      [-1, 1].forEach(function (s) {
        g.fillStyle = team.primary; g.globalAlpha = 0.88; g.fillRect(s > 0 ? 14.33 - 5.8 : -14.33, -2.44, 5.8, 4.88); g.globalAlpha = 1;
      });
      g.strokeStyle = '#f6f4ee'; g.lineWidth = 0.06;
      g.strokeRect(-14.33, -7.62, 28.66, 15.24);
      g.beginPath(); g.moveTo(0, -7.62); g.lineTo(0, 7.62); g.stroke();
      g.beginPath(); g.arc(0, 0, 1.83, 0, 6.29); g.stroke();
      [-1, 1].forEach(function (s) {
        var bx = s * 14.33, rx = s * (14.33 - 1.6);
        g.strokeRect(s > 0 ? bx - 5.8 : bx, -2.44, 5.8, 4.88);
        g.beginPath(); g.arc(s * (14.33 - 5.8), 0, 1.83, 0, 6.29); g.stroke();
        var ang = Math.asin(6.7 / 7.24), cx = rx - s * Math.cos(ang) * 7.24;
        g.beginPath(); g.moveTo(bx, -6.7); g.lineTo(cx, -6.7); g.stroke(); g.beginPath(); g.moveTo(bx, 6.7); g.lineTo(cx, 6.7); g.stroke();
        g.beginPath(); if (s > 0) g.arc(rx, 0, 7.24, Math.PI - ang, Math.PI + ang); else g.arc(rx, 0, 7.24, -ang, ang); g.stroke();
        g.beginPath(); g.arc(rx, 0, 1.22, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke();
      });
      // the crest at centre court, the city name on both aprons
      var lg = null; try { lg = SP().logo(team); } catch (e) { lg = null; }
      if (lg) { g.save(); g.imageSmoothingEnabled = false; g.globalAlpha = 0.92; g.drawImage(lg, -2.9, -2.9, 5.8, 5.8); g.restore(); }
      g.fillStyle = '#f6f4ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = fontOf(1.5, 800, 1);
      var word = String(team.city).toUpperCase();
      g.save(); g.translate(0, 7.62 + (RZ - 7.62) / 2); g.fillText(word, 0, 0); g.restore();
      g.save(); g.translate(0, -7.62 - (RZ - 7.62) / 2); g.rotate(Math.PI); g.fillText(String(team.name).toUpperCase(), 0, 0); g.restore();
      // a soft darkening towards the walls (the light falls off)
      var vg = g.createRadialGradient(0, 0, 6, 0, 0, fw * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)'); g.fillStyle = vg; g.fillRect(-fw / 2, -fd / 2, fw, fd);
    });
    var floorM = std({ map: cvTex(floorC), roughness: 0.32, metalness: 0.0, transparent: true, opacity: 0.84 });
    var floor = new T.Mesh(new T.PlaneGeometry(fw, fd), floorM); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = 1; sc.add(floor); G.floor = floor;
    // ---- the walls
    var upKind = I.up, upMat = surfMat(upKind, { c: I.upC }, [fw / 6, (H - 2.4) / 6]);
    var padC = cvm(8, 2.4, 40, function (g) { g.fillStyle = mixHex(team.primary, '#000000', 0.2); g.fillRect(0, 0, 8, 2.4); g.fillStyle = 'rgba(0,0,0,0.35)'; for (var x = 0; x < 8; x += 2) g.fillRect(x, 0, 0.04, 2.4); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0.05, 8, 0.1); g.fillStyle = team.secondary; g.fillRect(0, 2.2, 8, 0.12); });
    function padMat(len) { var t = cvTex(padC, [len / 8, 1]); return std({ map: t, roughness: 0.8 }); }
    function wallSet(len, x, z, ry, withUpper) {
      planeAt(len, 2.4, padMat(len), room, x, 1.2, z, ry);
      if (withUpper !== false) { var m = surfMat(upKind, { c: I.upC }, [len / 6, (H - 2.4) / 6]); planeAt(len, H - 2.4, m, room, x, 2.4 + (H - 2.4) / 2, z, ry); }
    }
    wallSet(fd, -RX, 0, Math.PI / 2);       // far wall (behind the far basket)
    wallSet(fd, RX, 0, -Math.PI / 2);        // near wall (behind the camera, mostly)
    wallSet(fw, 0, RZ, Math.PI);             // the scoreboard wall
    // the window wall (z = -RZ): piers between openings, so the sun throws real window shapes on the floor
    planeAt(fw, 2.4, padMat(fw), room, 0, 1.2, -RZ, 0);
    var winBot = I.win === 'curtain' ? 3.0 : I.win === 'clere' ? H - 3.6 : 3.4, winTop = I.win === 'curtain' ? H - 1.0 : I.win === 'clere' ? H - 0.9 : H - 1.6;
    var bay = I.win === 'tall' ? 5.0 : 4.0, ww = I.win === 'tall' ? 2.4 : I.win === 'clere' ? 3.2 : 3.6;
    var wallMatW = surfMat(upKind, { c: I.upC }, [1, 1]);
    var outT = outsideTex(v, L), outM = new T.MeshBasicMaterial({ map: outT, fog: false, color: col(day ? '#ffffff' : '#c8c8d0') });
    var outside = new T.Mesh(new T.PlaneGeometry(fw + 30, (H + 6)), outM); outside.position.set(0, H / 2 + 1, -RZ - 6); room.add(outside);
    mesh(boxG(fw, winBot - 2.4, 0.4), wallMatW, 0, 2.4, -RZ - 0.2, room);
    mesh(boxG(fw, H - winTop, 0.4), wallMatW, 0, winTop, -RZ - 0.2, room);
    var nb = Math.floor(fw / bay), x0 = -nb * bay / 2;
    for (var b = 0; b <= nb; b++) {
      var pw = (b === 0 || b === nb) ? (fw - nb * bay) / 2 + (bay - ww) / 2 : bay - ww, px = b === 0 ? -fw / 2 + pw / 2 : b === nb ? fw / 2 - pw / 2 : x0 + b * bay;
      if (pw > 0.05) mesh(boxG(pw, winTop - winBot, 0.4), wallMatW, px, winBot, -RZ - 0.2, room);
    }
    // mullions across the openings, and a whisper of glass
    var mull = std({ color: '#2a2c30', roughness: 0.5, metalness: 0.5 });
    mesh(boxG(fw, 0.12, 0.14), mull, 0, (winBot + winTop) / 2, -RZ - 0.1, room);
    var glass = new T.Mesh(new T.PlaneGeometry(fw, winTop - winBot), new T.MeshBasicMaterial({ color: col(day ? '#cfe2f4' : '#1a2440'), transparent: true, opacity: 0.08, depthWrite: false })); glass.position.set(0, (winBot + winTop) / 2, -RZ - 0.05); room.add(glass);
    // ---- the ceiling and what holds it up
    var ceil = new T.Mesh(new T.PlaneGeometry(fw, fd), lam({ color: I.ceil })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; room.add(ceil);
    var trussM = std({ color: I.trussC, roughness: I.truss === 'steel' ? 0.5 : 0.85, metalness: I.truss === 'steel' ? 0.4 : 0 });
    var tl = [];
    for (var tx = -RX + 4; tx < RX - 1; tx += 6) {
      if (I.truss === 'viga') { for (var vz = -RZ; vz < RZ; vz += 1.2) tl.push({ x: tx, y: H - 0.35, z: vz, sx: 0.3, sy: 0.3, sz: 0.3 }); tl.push({ x: tx, y: H - 0.5, z: 0, sx: 0.45, sy: 0.45, sz: fd }); continue; }
      var dpt = I.truss === 'wood' ? 1.0 : 1.6;
      tl.push({ x: tx, y: H - 0.25, z: 0, sx: 0.3, sy: 0.25, sz: fd });
      tl.push({ x: tx, y: H - dpt, z: 0, sx: 0.25, sy: 0.22, sz: fd - 1 });
      for (var k = -RZ + 1; k < RZ; k += 2) tl.push({ x: tx, y: H - dpt, z: k, sx: 0.12, sy: dpt - 0.2, sz: 0.12 });
    }
    var tm = inst(boxG(1, 1, 1), trussM, tl); if (tm) room.add(tm);
    // the lamps: rows of high-bay lights under the roof (glowing panels + soft halos; they are what the floor mirrors)
    var lampM = new T.MeshBasicMaterial({ color: col(lamp) });
    var lampRows = [];
    for (var lx = -RX + 4; lx < RX - 1; lx += 6) for (var lz = -RZ + 3.5; lz < RZ - 2; lz += 5) lampRows.push([lx + 3, H - 1.9, lz]);
    lampRows.forEach(function (p, i) {
      var m = new T.Mesh(new T.CylinderGeometry(0.55, 0.7, 0.35, 16), std({ color: '#2a2c30', metalness: 0.6, roughness: 0.4 })); m.position.set(p[0], p[1] + 0.2, p[2]); room.add(m);
      var d = new T.Mesh(new T.CircleGeometry(0.62, 16), lampM); d.rotation.x = Math.PI / 2; d.position.set(p[0], p[1] + 0.02, p[2]); room.add(d);
      var gs = glowSprite(lamp, 3.4, 0.55, room, p[0], p[1] - 0.2, p[2]); G.lamps.push({ disc: d, glow: gs, i: i });
    });
    // ---- light: the room's own, and the sun through the windows
    var hemi = new T.HemisphereLight(col(mixHex(lamp, '#9aa4b8', 0.2)), col(mixHex('#6a4a2a', team.primary, 0.15)), 0.62); sc.add(hemi); G.hemi = hemi;
    var top = new T.DirectionalLight(col(lamp), day ? 0.45 : 0.62); top.position.set(3, 30, 6); top.target.position.set(0, 0, 0); sc.add(top); sc.add(top.target); G.top = top;
    var amb = new T.AmbientLight(col(lamp), 0.12); sc.add(amb);
    if (day && !overcast) {
      var el = clamp(L.el, 22, 48) * Math.PI / 180, az = 0.5;
      var sun = new T.DirectionalLight(col(L.sun), L.sunI * 0.62); G.sun = sun;
      sun.position.set(Math.sin(az) * Math.cos(el) * 60, Math.sin(el) * 60, -Math.cos(el) * 60 * Math.cos(az)); sun.target.position.set(0, 0, 0);
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); var sb = Math.max(RX, RZ) + 6;
      sun.shadow.camera.left = -sb; sun.shadow.camera.right = sb; sun.shadow.camera.top = sb; sun.shadow.camera.bottom = -sb; sun.shadow.camera.near = 10; sun.shadow.camera.far = 140; sun.shadow.bias = -0.0008; sun.shadow.radius = 2;
      sc.add(sun); sc.add(sun.target);
      // the shafts: soft additive slabs from each opening, with dust turning in them
      var shM = new T.MeshBasicMaterial({ color: col(L.sun), transparent: true, opacity: 0.05, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
      var sdir = sun.position.clone().normalize().multiplyScalar(-1), dust = [], dcol = [];
      for (var sb2 = 0; sb2 < nb; sb2++) {
        var cxw = x0 + sb2 * bay + bay / 2, yC = (winBot + winTop) / 2, len = yC / Math.max(0.2, -sdir.y);
        var sh = new T.Mesh(new T.PlaneGeometry(ww * 0.9, len), shM);
        var mid = new T.Vector3(cxw, yC, -RZ).add(sdir.clone().multiplyScalar(len / 2)); sh.position.copy(mid);
        var xA = new T.Vector3().crossVectors(sdir, new T.Vector3(0, 1, 0)).normalize(), yA = sdir.clone().negate(), zA = new T.Vector3().crossVectors(xA, yA).normalize();
        sh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xA, yA, zA));
        sh.renderOrder = 6; room.add(sh);
        for (var dp = 0; dp < 26; dp++) { var tt = r(); var pnt = new T.Vector3(cxw + (r() - 0.5) * ww, yC, -RZ).add(sdir.clone().multiplyScalar(len * tt)); dust.push(pnt.x, pnt.y, pnt.z); var dk = 0.5 + r() * 0.5; dcol.push(dk, dk * 0.92, dk * 0.8); }
      }
      if (dust.length) { var dc = pointCloud(dust, dcol, 0.09, { op: 0.8 }); room.add(dc); var d0 = dust.slice(); G.anim.push(function (dt, t) { var a = dc.geometry.attributes.position.array; for (var i = 0; i < a.length; i += 3) { a[i] = d0[i] + Math.sin(t * 0.3 + i) * 0.25; a[i + 1] = d0[i + 1] + Math.sin(t * 0.21 + i * 0.7) * 0.3; } dc.geometry.attributes.position.needsUpdate = true; }); }
    }
    // ---- the far wall: the crest, the team's name, the banners (real titles; the legend's number)
    var mural = cvm(fd * 0.62, 4.2, 60, function (g, w, h) {
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = bright(team.primary); g.font = fontOf(2.3, 800, 1);
      var t1 = String(team.name).toUpperCase(), tw = g.measureText(t1).width, sq = Math.min(1, (w - 0.4) / tw); g.save(); g.translate(w / 2, 1.6); g.scale(sq, 1); g.fillText(t1, 0, 0); g.restore();
      g.fillStyle = lum(I.upC) > 140 ? '#1a1a22' : '#f4f1ea'; g.font = fontOf(0.62, 700); g.fillText((team.city + ' \u00b7 ' + (FAC_NAME[v.market] || 'TRAINING CENTER')).toUpperCase(), w / 2, 3.35);
    });
    var muralM = new T.MeshBasicMaterial({ map: cvTex(mural), transparent: true, depthWrite: false });
    var mw = fd * 0.62; planeAt(mw, 4.2, muralM, room, -RX + 0.06, 2.4 + (H - 2.4) * 0.36, 0, Math.PI / 2).receiveShadow = false;
    var cr = crestMesh(team, Math.min(3.4, (H - 2.4) * 0.34), true); cr.position.set(-RX + 0.08, 2.4 + (H - 2.4) * 0.72, 0); cr.rotation.y = Math.PI / 2; room.add(cr);
    var bans = (v.titles || []).slice(-6).map(function (y) { return { top: 'CHAMPIONS', big: String(y), c: team.primary }; });
    if (v.legend && v.legend.number != null) bans.push({ top: String(v.legend.name || '').split(' ').pop().toUpperCase(), big: String(v.legend.number), c: team.secondary, retired: 1 });
    if (!bans.length) bans = [{ top: String(team.city).toUpperCase(), big: team.abbr || '', c: team.primary, crest: 1 }, { top: 'EST.', big: String(v.year || ''), c: team.secondary, crest: 1 }];
    G.banners = [];
    bans.forEach(function (bn, i) {
      var bc = cvm(1.6, 2.6, 80, function (g) {
        g.fillStyle = bn.c; g.beginPath(); g.moveTo(0, 0); g.lineTo(1.6, 0); g.lineTo(1.6, 2.2); g.lineTo(0.8, 2.6); g.lineTo(0, 2.2); g.closePath(); g.fill();
        var tc = onColor(bn.c); g.strokeStyle = tc; g.lineWidth = 0.05; g.strokeRect(0.1, 0.1, 1.4, 2.0);
        g.fillStyle = tc; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = fontOf(0.24, 700); var w0 = g.measureText(bn.top).width; g.save(); g.translate(0.8, 0.42); g.scale(Math.min(1, 1.25 / w0), 1); g.fillText(bn.top, 0, 0); g.restore();
        g.font = fontOf(bn.retired ? 0.95 : 0.5, 800); var w1 = g.measureText(bn.big).width; g.save(); g.translate(0.8, bn.retired ? 1.25 : 1.05); g.scale(Math.min(1, 1.25 / w1), 1); g.fillText(bn.big, 0, 0); g.restore();
        var lg = null; try { lg = SP().logo(team); } catch (e) { lg = null; }
        if (lg) { g.imageSmoothingEnabled = false; g.drawImage(lg, 0.5, bn.retired ? 1.75 : 1.45, 0.6, 0.6); }
      });
      var bm = new T.Mesh(new T.PlaneGeometry(1.6, 2.6), lam({ map: cvTex(bc), transparent: true, alphaTest: 0.5, side: T.DoubleSide }));
      var bx = -RX + 1.0, bz = (i - (bans.length - 1) / 2) * 2.3, by = H - 1.9 - 1.3;
      bm.position.set(bx, by, bz); bm.rotation.y = Math.PI / 2; room.add(bm); G.banners.push(bm);
      (function (m, ph) { G.anim.push(function (dt, t) { m.rotation.y = Math.PI / 2 + Math.sin(t * 0.6 + ph) * 0.05; }); })(bm, i);
    });
    // ---- the scoreboard wall: a shot clock board and the team colour stripe
    var sbC = cvm(4, 1.8, 80, function (g) {
      g.fillStyle = '#121216'; g.fillRect(0, 0, 4, 1.8); g.strokeStyle = team.primary; g.lineWidth = 0.06; g.strokeRect(0.05, 0.05, 3.9, 1.7);
      g.fillStyle = '#ff4a2a'; g.font = fontOf(0.9, 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('24', 1.0, 0.95);
      g.fillStyle = '#ffd23f'; g.fillText('12:00', 2.75, 0.95);
      g.fillStyle = '#f4f1ea'; g.font = fontOf(0.2, 700); g.fillText('SHOT', 1.0, 0.3); g.fillText('PRACTICE', 2.75, 0.3);
    });
    var sbm = new T.Mesh(new T.PlaneGeometry(4, 1.8), new T.MeshBasicMaterial({ map: cvTex(sbC) })); sbm.position.set(4, H * 0.62, RZ - 0.06); sbm.rotation.y = Math.PI; room.add(sbm);
    glowSprite('#ff7a3a', 3.5, 0.25, room, 4, H * 0.62, RZ - 0.4);
    // ---- the hoops (side baskets in the big buildings)
    G.hoops.push(hoop(room, 12.76, 1, team, H), hoop(room, -12.76, -1, team, H));
    // ---- around the court: ball carts, a cooler, chairs, a training table
    var ballM = std({ color: '#d0642a', roughness: 0.75 }), ballG = new T.SphereGeometry(0.12, 12, 8);
    function cart(x, z) {
      var c = new T.Group(); c.position.set(x, 0, z); room.add(c);
      mesh(boxG(1.1, 0.06, 0.5), mull, 0, 0.5, 0, c); mesh(boxG(1.1, 0.06, 0.5), mull, 0, 0.95, 0, c);
      [[-0.5, -0.22], [0.5, -0.22], [-0.5, 0.22], [0.5, 0.22]].forEach(function (q) { mesh(boxG(0.04, 1.0, 0.04), mull, q[0], 0, q[1], c); });
      var bl = []; for (var i = 0; i < 4; i++) for (var j = 0; j < 2; j++) { bl.push({ x: -0.39 + i * 0.26, y: 0.62, z: -0.12 + j * 0.24, sx: 1, sy: 1, sz: 1 }); if (r() < 0.7) bl.push({ x: -0.39 + i * 0.26, y: 1.07, z: -0.12 + j * 0.24, sx: 1, sy: 1, sz: 1 }); }
      var im = inst(ballG, ballM, bl); if (im) c.add(im);
    }
    cart(15.6, RZ - 2.2); cart(-15.6, -RZ + 2.4); if (!small) cart(2.5, RZ - 1.6);
    var cool = mesh(new T.CylinderGeometry(0.32, 0.32, 0.6, 16).translate(0, 0.3, 0), std({ color: team.primary, roughness: 0.4 }), 11, 0.75, RZ - 1.1, room);
    mesh(boxG(0.8, 0.75, 0.6), lam({ color: '#2a2c30' }), 11, 0, RZ - 1.1, room);
    var chairs = []; for (var ch = 0; ch < (big ? 12 : 8); ch++) chairs.push({ x: -6 + ch * 1.0, y: 0, z: RZ - 1.0, sx: 0.5, sy: 0.9, sz: 0.5 });
    var chm = inst(boxG(1, 1, 1), std({ color: mixHex(team.primary, '#1a1a1e', 0.5), roughness: 0.6 }), chairs); if (chm) room.add(chm);
    if (big) { mesh(boxG(2.0, 0.8, 0.7), lam({ color: '#1e1e22' }), -8, 0, RZ - 1.2, room); mesh(boxG(2.0, 0.08, 0.72), lam({ color: team.secondary }), -8, 0.8, RZ - 1.2, room); }
    // the cones of a development drill
    G.cones = new T.Group(); room.add(G.cones);
    for (var cn = 0; cn < 6; cn++) mesh(new T.ConeGeometry(0.14, 0.32, 10).translate(0, 0.16, 0), std({ color: '#ff7a1a', roughness: 0.6 }), -8 + cn * 1.4, 0, -4.6 + (cn % 2) * 0.9, G.cones);
    G.cones.visible = false;
    // ---- the mirror: the room upside down under a glossy floor (the people get their own reflections)
    G.mirror = mirrorOf(room, null); sc.add(G.mirror);
    var people = new T.Group(); sc.add(people); G.people = people;
    function personActor(parent, draw, o) { return actor(people, draw, Object.assign({ blobOp: 0.55, mirror: G.mirror }, o || {})); }
    // ---- the people. Practice kits: the team's colours turned inside out (the game has no practice jerseys).
    var S = SP();
    var spots = [[6.4, -2.4], [4.4, 1.0], [7.8, 2.6]];   // the shooters, staggered so a tall frame catches all three
    var reb = [11.6, -0.9];
    G.shooters = v.top.map(function (p, i) {
      var A = personActor(room, playerDraw(p.look, Object.assign({ number: p.number }, kit)));
      A.x = spots[i][0]; A.z = spots[i][1]; A.set('idle', i); A.p = p; G.actors.push(A); return A;
    });
    var extra = v.mates.slice(3, 6), xs = [[-4.5, -3.0, 'dribble'], [-9.5, 2.8, 'cross'], [-2.0, 4.6, 'hesi']];
    G.extras = extra.map(function (p, i) { var A = personActor(room, playerDraw(p.look, Object.assign({ number: p.number }, kit))); A.x = xs[i][0]; A.z = xs[i][1]; A.base = xs[i][2]; A.set(xs[i][2], i); A.fps = 7 + i; G.actors.push(A); return A; });
    // the rebounder under the rim (a staff member in a team polo, seen from behind)
    var rbP = v.mates[6] || v.mates[v.mates.length - 1] || {}, rbLook = rbP.look || (S && S.randomLook ? S.randomLook(hash(team.id + 'reb') % 997, { heightIn: 78 }) : {});
    var R0 = personActor(room, function (p, f) { return S.player(rbLook, Object.assign({ number: rbP.number }, kit), 'idle@b', f); }); R0.x = reb[0]; R0.z = reb[1]; G.actors.push(R0); G.reb = R0;
    // an assistant coach on the sideline
    var ac = personActor(room, function () { return S.figure('coach', hash(team.id + 'ac') % 97); }); ac.x = 2.0; ac.z = -6.9; G.actors.push(ac); G.asst = ac;
    // the drill's ball
    var ballA = personActor(room, function () { return S.ball(); }, { blobOp: 0.4 }); ballA.vis = false; G.actors.push(ballA); G.ball = ballA;
    sc.fog = new T.Fog(col(mixHex(I.ceil, '#000000', 0.3)), 30, 120);
    // ---- the drill: a rebounder feeds three shooters in turn; makes swish, misses come off the rim
    var D = { i: 0, st: 'hold', t: 0, p0: new T.Vector3(), p1: new T.Vector3(), vel: new T.Vector3(), make: true, n: 0, bounces: 0 };
    var rim = G.hoops[0].userData.rim;
    function hands(A, up) { return new T.Vector3(A.x, (A.h || 1.9) * (up ? 1.08 : 0.55), A.z + 0.02); }
    G.snd = null;
    G.drill = function (dt) {
      D.t += dt; var B = G.ball, sh = G.shooters[D.i % G.shooters.length];
      if (!sh) return;
      if (D.st === 'hold') { B.vis = false; G.reb.set('idle'); if (D.t > 0.45) { D.st = 'pass'; D.t = 0; D.p0.copy(hands(G.reb)); D.p1.copy(hands(sh)); } }
      else if (D.st === 'pass') {
        var u = clamp(D.t / 0.55, 0, 1); B.vis = true; B.x = lerp(D.p0.x, D.p1.x, u); B.z = lerp(D.p0.z, D.p1.z, u); B.y = lerp(D.p0.y, D.p1.y, u) + Math.sin(u * Math.PI) * 0.35 - 0.15;
        if (u >= 1) { D.st = 'load'; D.t = 0; B.vis = false; }
      } else if (D.st === 'load') {
        sh.hold = true; sh.set('shoot', D.t < 0.25 ? 0 : D.t < 0.45 ? 1 : 2);
        if (D.t > 0.6) { sh.set('shoot', 3); D.st = 'fly'; D.t = 0; D.p0.copy(hands(sh, 1)); D.make = r() < 0.72; D.p1.copy(rim).add(new T.Vector3(D.make ? 0 : 0.2, 0.08, D.make ? 0 : (r() - 0.5) * 0.3)); }
      } else if (D.st === 'fly') {
        var u2 = clamp(D.t / 1.0, 0, 1); B.vis = true;
        B.x = lerp(D.p0.x, D.p1.x, u2); B.z = lerp(D.p0.z, D.p1.z, u2); B.y = lerp(D.p0.y, D.p1.y, u2) + Math.sin(u2 * Math.PI) * 1.5;
        if (D.t > 0.55) { sh.hold = false; sh.set('idle'); }
        if (u2 >= 1) {
          D.st = 'drop'; D.t = 0; D.bounces = 0;
          if (D.make) { D.vel.set((reb[0] - rim.x) * 0.5, -1.2, (reb[1] - rim.z) * 0.5); G.swish = 1; if (G.onSwish) G.onSwish(); }
          else { D.vel.set(-1.5 - r() * 1.5, 2.6, (r() - 0.5) * 3); if (G.onRim) G.onRim(); }
          B.x = D.p1.x; B.y = D.p1.y; B.z = D.p1.z;
        }
      } else if (D.st === 'drop') {
        D.vel.y -= 9.8 * dt; B.x += D.vel.x * dt; B.y += D.vel.y * dt; B.z += D.vel.z * dt;
        if (B.y < 0.12 && D.vel.y < 0) { B.y = 0.12; D.vel.y *= -0.62; D.vel.x *= 0.8; D.vel.z *= 0.8; D.bounces++; if (G.onBounce) G.onBounce(D.bounces); }
        if (D.bounces >= 2 || D.t > 1.6) { D.st = 'catch'; D.t = 0; D.p0.set(B.x, B.y, B.z); }
      } else if (D.st === 'catch') {
        var u3 = clamp(D.t / 0.35, 0, 1), hp = hands(G.reb); B.x = lerp(D.p0.x, hp.x, u3); B.y = lerp(D.p0.y, hp.y, u3); B.z = lerp(D.p0.z, hp.z, u3);
        if (u3 >= 1) { D.st = 'hold'; D.t = 0; D.i++; }
      }
      // the net: a little kick when the ball goes through
      if (G.swish) { G.swish = Math.max(0, G.swish - dt * 2.5); var ns = G.hoops[0].userData.net; ns.scale.y = 1 + Math.sin(G.swish * 18) * 0.12 * G.swish; }
    };
    // lights for the moods of scene 4: 1 = everything on, 0.35 = half the bays dark
    G.lights = function (k) {
      G.lamps.forEach(function (l) { var on = k > 0.9 || (l.i % 2 === 0); [l.disc, l.glow].forEach(function (o) { o.visible = on; if (o.userData.twin) o.userData.twin.visible = on; }); });
      G.hemi.intensity = 0.62 * (0.45 + 0.55 * k); G.top.intensity = (G.sun ? 0.45 : 0.62) * (0.4 + 0.6 * k);
    };
    // who is on the floor for the team's direction (scene 4)
    G.mood = function (strat) {
      G.strat = strat;
      if (strat === 'rebuild') { G.lights(0.35); G.extras.forEach(function (A) { A.vis = false; }); G.shooters.forEach(function (A, i) { if (i > 0) A.vis = false; }); G.asst.vis = false; }
      else if (strat === 'middle') { G.lights(1); G.cones.visible = true; if (G.cones.userData.twin) G.cones.userData.twin.visible = true; G.extras.forEach(function (A, i) { A.vis = true; }); }
      else { G.lights(1); }
    };
    G.update = function (dt, t, cam) {
      G.anim.forEach(function (f) { f(dt, t); });
      G.drill(dt);
      // the extras drill by themselves: their own pose on a loop, a little drift
      G.extras.forEach(function (A, i) { A.x += Math.sin(t * 0.5 + i) * dt * 0.3; });
      G.actors.forEach(function (A) { A.upd(dt, cam, A.hold ? 0 : (A === G.ball || A === G.asst || A === G.reb ? 0 : nF(A.pose))); });
    };
    G.grade = { lift: [0.012, 0.01, 0.012], gain: [1 + I.warm * 0.04, 1, 1 - I.warm * 0.05], sat: 1.08, exp: day ? 1.04 : 1.08, bloom: day ? 0.6 : 0.8 };
    return G;
  }
  // scene 3: low behind the rim, the camera drifts across and settles on each of the three in turn (k = 0..2)
  function camGymTop(G, u, k, aspect) {
    var T = TH(), A = G.shooters, ki = clamp(k, 0, A.length - 1), i0 = Math.floor(ki), i1 = Math.min(A.length - 1, i0 + 1), f = smoother(ki - i0);
    if (!A.length) return { p: new T.Vector3(14, 2, 0), t: new T.Vector3(0, 2, 0), fov: 50 };
    var a = A[i0], b = A[i1], tx = lerp(a.x, b.x, f), tz = lerp(a.z, b.z, f);
    var sway = lerp(-1.6, 1.6, smooth(u));
    var p = new T.Vector3(Math.min(15.4, G.RX - 1.8) - k * 0.4, 1.5 + k * 0.06, 3.4 + sway * 0.6);
    var t = new T.Vector3(tx, 1.0, tz);
    var d = p.distanceTo(t);
    return { p: p, t: t, fov: clamp(fovFit(d, 3.4, 5.6, aspect), 24, 62) };
  }
  // scene 4: a crane up from the court to the rafters and the banners, the whole floor below
  function camGymWide(G, u, aspect) {
    var T = TH(), e = smoother(u), RX = G.RX, RZ = G.RZ, H = G.H;
    var p = new T.Vector3(lerp(RX - 3, RX - 2.2, e), lerp(2.0, H - 2.4, e), lerp(RZ - 3.5, RZ - 2.4, e));
    var t = new T.Vector3(lerp(-2, -RX * 0.75, e), lerp(2.2, H * 0.48, e), lerp(0, -1, e));
    return { p: p, t: t, fov: clamp(lerp(58, 52, e) * (aspect < 0.7 ? 1.12 : 0.9), 34, 70) };
  }
  // ------------------------------------------------------------------ scenes 5 + 6: the front office
  // A hallway: glass offices on the right, the open office with its cubicles on the left (people at their desks,
  // people walking, two talking), the coach's film room at the end (the team's offense drawn up on the whiteboard) and the
  // GM's corner office, with the city outside its window.
  var OFFICE = {   // walls and floor by building style
    glass: { wall: '#e8eaee', accent: 'concrete', accC: '#9aa0a8', floor: '#2a2e36', ceil: '#f0f2f4', wood: '#3a3a40' },
    coastal: { wall: '#f6f3ee', accent: 'timber', accC: '#c8a47a', floor: '#c8bca8', ceil: '#fbfaf6', wood: '#b8946a' },
    port: { wall: '#dcdcd8', accent: 'brick', accC: '#7a3a2a', floor: '#3a3a3e', ceil: '#e8e8e6', wood: '#5a4030' },
    brick: { wall: '#ece6de', accent: 'brick', accC: '#9a4a36', floor: '#3a3230', ceil: '#f2eee8', wood: '#6a4a32' },
    lodge: { wall: '#e8dcc8', accent: 'timber', accC: '#7a5236', floor: '#4a3a2e', ceil: '#d8c8b0', wood: '#7a5236' },
    shingle: { wall: '#eef0f0', accent: 'clap', accC: '#d8dcdc', floor: '#5a6068', ceil: '#f6f6f4', wood: '#9a7a5a' },
    adobe: { wall: '#f2e6d4', accent: 'adobe', accC: '#c89a6e', floor: '#8a5a3a', ceil: '#f4ead8', wood: '#6a4428' },
    clean: { wall: '#f2f4f6', accent: 'concrete', accC: '#c8ccd2', floor: '#6a7078', ceil: '#fafbfc', wood: '#c8a87a' },
    bayou: { wall: '#efe4d2', accent: 'clap', accC: '#d8c4a6', floor: '#5a4232', ceil: '#f4ecdc', wood: '#6a4a30' },
    barn: { wall: '#eee6d6', accent: 'timber', accC: '#8a3a2a', floor: '#4a382a', ceil: '#e6dcc8', wood: '#6a4428' },
    mill: { wall: '#e8e0d4', accent: 'brick', accC: '#8a4636', floor: '#3a302a', ceil: '#eee6da', wood: '#5a4030' },
    stone: { wall: '#ece6da', accent: 'stone', accC: '#c8bca4', floor: '#4a4036', ceil: '#f2ece2', wood: '#5a4030' }
  };
  function staffLook(seed, o) { var S = SP(); return S && S.randomLook ? S.randomLook(seed % 9973 + 11, Object.assign({ heightIn: 64 + (seed % 13) }, o || {})) : {}; }
  function execDraw(look, team, pose) { return function (p, f) { return SP().draftFig('exec', look, { primary: team.primary, secondary: team.secondary }, p || pose || 'idle', f); }; }
  // a framed picture: a team photo, a court diagram or the crest
  function frameTex(kind, team, r, v) {
    return cvm(1.2, 0.9, 140, function (g, w, h) {
      g.fillStyle = '#1a1a1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f2ec'; g.fillRect(0.05, 0.05, w - 0.1, h - 0.1);
      if (kind === 'photo') {
        var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, mixHex(team.primary, '#000000', 0.35)); gr.addColorStop(1, '#14141a'); g.fillStyle = gr; g.fillRect(0.1, 0.1, w - 0.2, h - 0.2);
        for (var i = 0; i < 9; i++) { var x = 0.2 + i * 0.1, y = 0.42 + (i % 2) * 0.12; g.fillStyle = ['#8a5a3a', '#c89a6a', '#5a3a26', '#e0b088'][Math.floor(r() * 4)]; g.beginPath(); g.arc(x, y, 0.035, 0, 6.3); g.fill(); g.fillStyle = i % 3 ? team.primary : team.secondary; g.fillRect(x - 0.04, y + 0.04, 0.08, 0.22); }
        g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0.1, 0.1, w - 0.2, 0.08);
      } else if (kind === 'court') {
        g.fillStyle = '#d8a060'; g.fillRect(0.1, 0.1, w - 0.2, h - 0.2); g.strokeStyle = '#ffffff'; g.lineWidth = 0.012; g.strokeRect(0.15, 0.15, w - 0.3, h - 0.3);
        g.fillStyle = team.primary; g.fillRect(0.15, 0.33, 0.2, 0.24); g.fillRect(w - 0.35, 0.33, 0.2, 0.24); g.beginPath(); g.arc(w / 2, h / 2, 0.08, 0, 6.3); g.stroke();
      } else {
        g.fillStyle = team.primary; g.fillRect(0.1, 0.1, w - 0.2, h - 0.2);
        var lg = null; try { lg = SP().logo(team); } catch (e) { lg = null; } if (lg) { g.imageSmoothingEnabled = false; g.drawImage(lg, w / 2 - 0.28, h / 2 - 0.28, 0.56, 0.56); }
      }
    });
  }
  // the coach's whiteboard: the team's offense, drawn up in marker
  function boardTex(v) {
    var c = v.coach, team = v.team;
    return cvm(4.2, 1.8, 120, function (g, w, h) {
      g.fillStyle = '#f8f8f6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b8bcc2'; g.lineWidth = 0.05; g.strokeRect(0.02, 0.02, w - 0.04, h - 0.04);
      g.fillStyle = '#1c2a6a'; g.font = fontOf(0.22, 800); g.textBaseline = 'top'; g.fillText(String(c.scheme || 'OFFENSE').toUpperCase(), 0.2, 0.14);
      g.fillStyle = '#c42a2a'; g.font = fontOf(0.12, 700); g.fillText(String(c.style || '').toUpperCase(), 0.2, 0.42);
      // two half courts with X's, O's and arrows
      var rr = rng(hash(c.scheme + c.name));
      [1.6, 3.1].forEach(function (cx) {
        g.strokeStyle = '#2a2a30'; g.lineWidth = 0.018; g.beginPath(); g.arc(cx, 0.25, 0.62, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); g.strokeRect(cx - 0.2, 0.15, 0.4, 0.55);
        for (var i = 0; i < 5; i++) {
          var a = 0.15 * Math.PI + (i / 4) * 0.7 * Math.PI, x = cx + Math.cos(a) * 0.55, y = 0.25 + Math.sin(a) * 0.55 + rr() * 0.2;
          g.fillStyle = '#1c2a6a'; g.font = fontOf(0.16, 800); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(i % 2 ? 'O' : '' + (i + 1), x, y);
          g.strokeStyle = i % 2 ? '#c42a2a' : '#1c2a6a'; g.lineWidth = 0.014; g.beginPath(); g.moveTo(x, y - 0.08); var ex = cx + (rr() - 0.5) * 0.7, ey = 0.3 + rr() * 0.5; g.quadraticCurveTo((x + ex) / 2 + 0.15, (y + ey) / 2 - 0.2, ex, ey); g.stroke();
          g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex - 0.04, ey - 0.05); g.moveTo(ex, ey); g.lineTo(ex + 0.05, ey - 0.03); g.stroke();
        }
      });
      g.textAlign = 'left'; g.fillStyle = '#2a2a30'; g.font = fontOf(0.1, 600); g.textBaseline = 'top';
      var words = String(c.schemeDesc || c.desc || '').split(' '), line = '', y = 1.2;
      words.forEach(function (wd) { if (g.measureText(line + wd).width > 1.1) { g.fillText(line, 0.2, y); line = ''; y += 0.13; } line += wd + ' '; }); if (y < 1.7) g.fillText(line, 0.2, y);
    });
  }
  function buildOffice(v, L) {
    var T = TH(), team = v.team, O = OFFICE[v.place.fac] || OFFICE.clean, r = rng(hash(team.id + ':office')), S = SP();
    var day = L.el > 4 && L !== LIGHT.dusk && L !== LIGHT.night;
    var F = { anim: [], actors: [] };
    var sc = new T.Scene(); F.scene = sc; sc.background = col('#101014');
    var room = new T.Group(); sc.add(room);
    var LEN = 30, X0 = 6, X1 = -24, HW = 1.7, H = 3.2, OZ = 10, GZ = -6.5;
    // floor: a carpet runner down the hall in the team colour, darker carpet elsewhere
    var flC = cvm(LEN, OZ - GZ, 40, function (g, w, h) {
      g.fillStyle = O.floor; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 2200; i++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + r() * 0.06 + ')'; g.fillRect(r() * w, r() * h, 0.05, 0.05); }
      var z0 = -GZ - HW; g.fillStyle = mixHex(team.primary, '#000000', 0.35); g.fillRect(0, z0, w, HW * 2);
      g.fillStyle = team.secondary; g.fillRect(0, z0 + 0.12, w, 0.04); g.fillRect(0, z0 + HW * 2 - 0.16, w, 0.04);
    });
    var floor = new T.Mesh(new T.PlaneGeometry(LEN, OZ - GZ), std({ map: cvTex(flC), roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.position.set((X0 + X1) / 2, 0, (OZ + GZ) / 2); floor.receiveShadow = true; room.add(floor);
    var ceil = new T.Mesh(new T.PlaneGeometry(LEN, OZ - GZ), lam({ color: O.ceil })); ceil.rotation.x = Math.PI / 2; ceil.position.set((X0 + X1) / 2, H, (OZ + GZ) / 2); room.add(ceil);
    var wallM = lam({ color: O.wall });
    // light panels down the hall and over the desks
    var panM = new T.MeshBasicMaterial({ color: col('#fffaf0') });
    for (var px = X0 - 2; px > X1 + 1; px -= 3) { var pn = new T.Mesh(new T.PlaneGeometry(1.2, 0.6), panM); pn.rotation.x = Math.PI / 2; pn.position.set(px, H - 0.01, 0); room.add(pn); for (var pz = 3.5; pz < OZ - 1; pz += 3.5) { var p2 = pn.clone(); p2.position.set(px, H - 0.01, pz); room.add(p2); } }
    // the right side: glass offices (each a desk, a chair, a person at work), the GM's corner office the last of them
    var glassM = new T.MeshStandardMaterial({ color: 0xcfe0ea, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.3, depthWrite: false });
    var frameM = std({ color: '#2a2c30', roughness: 0.5, metalness: 0.5 }), woodM = std({ color: O.wood, roughness: 0.6 });
    var offW = 4.2, gmX = X1 + 6.5;
    for (var q = X0 - 1, best = 1e9; q > X1 + 1; q -= offW) if (Math.abs(q - offW / 2 - (X1 + 6.5)) < best) { best = Math.abs(q - offW / 2 - (X1 + 6.5)); gmX = q - offW / 2; }
    for (var ox = X0 - 1; ox > X1 + 1; ox -= offW) {
      var cx = ox - offW / 2, isGM = Math.abs(cx - gmX) < offW / 2 + 0.01;
      var gp = new T.Mesh(new T.PlaneGeometry(offW, H), glassM); gp.position.set(cx, H / 2, -HW); room.add(gp);
      mesh(boxG(0.08, H, 0.1), frameM, ox, 0, -HW, room); mesh(boxG(offW, 0.08, 0.1), frameM, cx, H - 0.08, -HW, room);
      mesh(boxG(0.12, H, Math.abs(GZ) - HW), wallM, ox, 0, (GZ - HW) / 2, room);
      // a band of frosted film with the team colour across the glass
      var band = new T.Mesh(new T.PlaneGeometry(offW, 0.1), new T.MeshBasicMaterial({ color: col(team.primary), transparent: true, opacity: 0.7 })); band.position.set(cx, 1.15, -HW + 0.01); room.add(band);
      // the desk and the chair
      mesh(boxG(1.8, 0.75, 0.8), woodM, cx, 0, GZ + 1.6, room);
      var mon = new T.Mesh(new T.PlaneGeometry(0.6, 0.36), new T.MeshBasicMaterial({ color: col(isGM ? '#9ac8ff' : pick(r, ['#9ac8ff', '#c8e8ff', '#ffe8c8'])) })); mon.position.set(cx - 0.3, 1.0, GZ + 1.45); mon.rotation.y = Math.PI; room.add(mon);
      if (!isGM && r() < 0.8) { var sl = staffLook(hash(team.id + 'o' + ox)); var A = actor(room, execDraw(sl, team, 'idle')); A.x = cx + 0.3; A.z = GZ + 2.4; A.y = -0.35; A.fps = 3; F.actors.push(A); }
      if (!isGM) { var fr = new T.Mesh(new T.PlaneGeometry(1.2, 0.9), lam({ map: cvTex(frameTex(pick(r, ['photo', 'court', 'crest']), team, r, v)) })); fr.position.set(cx, 1.75, GZ + 0.02); room.add(fr); }
    }
    // the back wall of the offices: windows (the city) in the GM's corner, wall elsewhere
    var out = outsideTex(v, L), outM = new T.MeshBasicMaterial({ map: out, fog: false });
    var back = new T.Mesh(new T.PlaneGeometry(LEN, H), wallM); back.position.set((X0 + X1) / 2 + 3, H / 2, GZ); room.add(back);
    var gmWin = new T.Mesh(new T.PlaneGeometry(offW * 2.2, H * 1.4), outM); gmWin.position.set(gmX, H / 2 + 0.3, GZ - 1.2); room.add(gmWin);
    back.scale.x = 1; back.position.x = (X0 + gmX + offW / 2) / 2; back.scale.x = (X0 - (gmX + offW / 2)) / LEN;
    for (var mw = 0; mw <= 3; mw++) mesh(boxG(0.08, H, 0.1), frameM, gmX - offW / 2 + mw * offW / 3, 0, GZ, room);
    mesh(boxG(offW, 0.9, 0.2), wallM, gmX, 0, GZ, room);
    // the GM's office: a long desk, two chairs, the crest, a shelf of the team's things
    mesh(boxG(2.4, 0.76, 1.0), std({ color: mixHex(O.wood, '#1a1a1a', 0.3), roughness: 0.4, metalness: 0.1 }), gmX - 0.2, 0, GZ + 2.4, room);
    var gcr = crestMesh(team, 0.9, true); gcr.position.set(gmX - offW / 2 + 0.08, 1.9, GZ + 2.2); gcr.rotation.y = Math.PI / 2; room.add(gcr);
    [-0.6, 0.6].forEach(function (d) { mesh(boxG(0.55, 0.9, 0.55), lam({ color: '#2a2a30' }), gmX - 0.2 + d, 0, GZ + 3.4, room); });
    var gm = v.gm || { name: 'General Manager', look: {} };
    var GA = actor(room, execDraw(gm.look || {}, team, 'idle')); GA.x = gmX + 0.9; GA.z = GZ + 1.3; GA.fps = 2; F.actors.push(GA); F.gmA = GA;
    F.gmAt = new T.Vector3(gmX + 0.9, 1.2, GZ + 1.3);
    // the left side: the open office, cubicles in rows, people at their desks; windows at the far wall
    var partM = std({ color: mixHex(O.wall, '#7a8088', 0.45), roughness: 0.9 }), deskM = std({ color: O.wood, roughness: 0.6 });
    var cubes = [], tops = [];
    for (var cxx = X0 - 2.5; cxx > X1 + 6; cxx -= 2.6) for (var row = 0; row < 3; row++) {
      var cz = HW + 1.6 + row * 2.6;
      cubes.push({ x: cxx, y: 0, z: cz - 0.9, sx: 2.4, sy: 1.25, sz: 0.06 }); cubes.push({ x: cxx - 1.2, y: 0, z: cz, sx: 0.06, sy: 1.25, sz: 1.8 });
      tops.push({ x: cxx, y: 0.72, z: cz - 0.55, sx: 2.2, sy: 0.04, sz: 0.65 });
      var mon2 = new T.Mesh(new T.PlaneGeometry(0.5, 0.3), new T.MeshBasicMaterial({ color: col(pick(r, ['#a8d0ff', '#d8ecff', '#ffe6c0', '#c8f0d8'])) })); mon2.position.set(cxx + (r() - 0.5) * 0.8, 1.02, cz - 0.62); room.add(mon2);
      if (r() < 0.62) { var sl2 = staffLook(hash(team.id + 'c' + cxx + ':' + row)); var B = actor(room, execDraw(sl2, team, r() < 0.5 ? 'idle' : 'read')); B.x = cxx + (r() - 0.5) * 0.6; B.z = cz - 0.1; B.y = -0.42; B.fps = 2 + r() * 2; F.actors.push(B); }
    }
    var cm = inst(boxG(1, 1, 1), partM, cubes); if (cm) room.add(cm);
    var dm = inst(boxG(1, 1, 1), deskM, tops); if (dm) room.add(dm);
    var owin = new T.Mesh(new T.PlaneGeometry(LEN, H - 0.8), outM); owin.position.set((X0 + X1) / 2, H / 2 + 0.2, OZ); owin.rotation.y = Math.PI; room.add(owin);
    for (var wx = X0; wx > X1; wx -= 2.5) mesh(boxG(0.1, H, 0.12), frameM, wx, 0, OZ - 0.05, room);
    mesh(boxG(LEN, 0.8, 0.2), wallM, (X0 + X1) / 2, 0, OZ, room);
    // people walking up the hall toward us, two talking by the cubicles
    var walkers = [];
    for (var wk = 0; wk < 3; wk++) {
      var wl = staffLook(hash(team.id + 'w' + wk)), W0 = actor(room, execDraw(wl, team, 'walk')); W0.set('walk', wk * 2); W0.fps = 8; W0.x = X1 + 7 + wk * 6; W0.z = (wk % 2 ? 0.55 : -0.6); W0.sp = 1.1 + wk * 0.12; F.actors.push(W0); walkers.push(W0);
    }
    var tA = actor(room, execDraw(staffLook(hash(team.id + 't1')), team, 'talk')); tA.set('talk', 0); tA.x = -4.2; tA.z = HW + 0.5; tA.fps = 3; F.actors.push(tA);
    var tB = actor(room, execDraw(staffLook(hash(team.id + 't2')), team, 'idle')); tB.x = -4.9; tB.z = HW + 0.45; F.actors.push(tB);
    // the end of the hall: the film room wall, the whiteboard with the offense, the crest; the coach in front of it
    var endW = new T.Mesh(new T.PlaneGeometry(OZ - GZ, H), surfMat(O.accent, { c: O.accC }, [(OZ - GZ) / 3, H / 3])); endW.position.set(X1, H / 2, (OZ + GZ) / 2); endW.rotation.y = Math.PI / 2; room.add(endW);
    var wb = new T.Mesh(new T.PlaneGeometry(4.2, 1.8), lam({ map: cvTex(boardTex(v)) })); wb.position.set(X1 + 0.05, 1.55, 0); wb.rotation.y = Math.PI / 2; room.add(wb);
    mesh(boxG(0.1, 0.06, 4.3), frameM, X1 + 0.06, 0.62, 0, room);
    var ecr = crestMesh(team, 1.2, true); ecr.position.set(X1 + 0.06, 1.55, -3.4); ecr.rotation.y = Math.PI / 2; room.add(ecr);
    var name = wordmark(String(team.name).toUpperCase(), 'BASKETBALL OPERATIONS', bright(team.primary), lum(O.accC) > 140 ? '#1a1a22' : '#f4f1ea', 3.2, 0.8); name.position.set(X1 + 0.06, 2.75, 0); name.rotation.y = Math.PI / 2; room.add(name);
    var c = v.coach, CA = actor(room, function () { return S.figure('coach', c.look || {}); }); CA.x = X1 + 2.2; CA.z = 0.6; F.actors.push(CA); F.coachA = CA;
    F.coachAt = new T.Vector3(X1 + 2.2, 1.2, 0.6);
    // light
    sc.add(new T.HemisphereLight(col('#fff8ee'), col(O.floor), 0.85));
    var key = new T.DirectionalLight(col(day ? L.sun : '#fff0dc'), day ? 0.55 : 0.35); key.position.set(-6, 12, 8); key.castShadow = false; sc.add(key);
    sc.add(new T.AmbientLight(0xffffff, 0.18));
    F.update = function (dt, t, cam) {
      walkers.forEach(function (W0) { W0.x += W0.sp * dt; if (W0.x > X0 - 0.5) W0.x = X1 + 4; W0.vis = !cam || cam.position.x - W0.x > 3.2; });
      F.actors.forEach(function (A) { A.upd(dt, cam, A.pose === 'walk' ? 8 : A.pose === 'talk' ? 4 : A.pose === 'shake' || A.pose === 'wave' || A.pose === 'laugh' ? 2 : 0); });
    };
    F.grade = { lift: [0.01, 0.01, 0.014], gain: [1.0, 1.0, 1.0], sat: 1.04, exp: 1.02, bloom: 0.45 };
    F.X0 = X0; F.X1 = X1; F.HW = HW; F.gmX = gmX; F.GZ = GZ;
    return F;
  }
  // scene 5: walking down the hall, the coach at the end of it in front of the whiteboard
  function camCoach(F, u, aspect) {
    var T = TH(), e = smoother(u);
    var p = new T.Vector3(lerp(F.X0 - 1, F.X1 + 5.8, e), 1.62, lerp(-0.4, 0.2, e));
    var t = new T.Vector3(F.X1 + 1.6, lerp(1.5, 1.1, e), lerp(0.2, 0.55, e));
    return { p: p, t: t, fov: clamp(lerp(62, 38, e) * (aspect < 0.7 ? 1.0 : 0.8), 30, 70) };
  }
  // scene 6: turn to the glass, into the GM's corner office
  function camGM(F, u, aspect) {
    var T = TH(), e = smoother(u);
    var p = new T.Vector3(lerp(F.gmX + 1.7, F.gmX + 1.3, e), 1.6, lerp(1.4, 0.7, e));
    var t = new T.Vector3(lerp(F.gmX + 0.4, F.gmAt.x - 0.2, e), lerp(1.35, 1.0, e), lerp(-2.6, F.GZ + 1.3, e));
    return { p: p, t: t, fov: clamp(fovFit(p.distanceTo(t), 2.4, lerp(3.8, 3.5, e), aspect), 30, 66) };
  }

  // v78 (Shine) the rookie's sit-down, only when the tutorial asks for it (ctx.hold): through the glass and up to the
  // desk, the GM on his feet behind it with the city at his back. The picture then holds there while he talks.
  function camGMSit(F, u, aspect) {
    var T = TH(), e = smoother(u);
    var p = new T.Vector3(lerp(F.gmX + 1.3, F.gmX + 0.55, e), lerp(1.6, 1.36, e), lerp(0.7, F.GZ + 4.25, e));
    var t = new T.Vector3(lerp(F.gmAt.x - 0.2, F.gmAt.x - 0.1, e), lerp(1.0, 0.86, e), F.GZ + 1.3);
    return { p: p, t: t, fov: clamp(fovFit(p.distanceTo(t), 2.2, lerp(3.5, 2.9, e), aspect), 30, 64) };
  }

  // ------------------------------------------------------------------ scene 7: the locker room
  var LOCKER = {   // what the lockers are made of
    glass: { wood: '#2a2c32', trim: '#8a929c', floor: 'carpet', wall: '#1c1e22' }, clean: { wood: '#e6e2da', trim: '#c8ccd2', floor: 'carpet', wall: '#d8dade' },
    coastal: { wood: '#e8dcc8', trim: '#c8b89a', floor: 'carpet', wall: '#efe9e0' }, port: { wood: '#4a4036', trim: '#2a2c30', floor: 'carpet', wall: '#3a3c40' },
    brick: { wood: '#6a4630', trim: '#2a2422', floor: 'carpet', wall: '#7a3a2c' }, lodge: { wood: '#8a5c36', trim: '#3a2a1c', floor: 'carpet', wall: '#5a3e28' },
    shingle: { wood: '#d6dadc', trim: '#8a929a', floor: 'carpet', wall: '#c8ccd0' }, adobe: { wood: '#a07048', trim: '#5a3a24', floor: 'carpet', wall: '#c89a70' },
    bayou: { wood: '#7a5438', trim: '#3a2a1c', floor: 'carpet', wall: '#5a4230' }, barn: { wood: '#7a4a2a', trim: '#3a2618', floor: 'carpet', wall: '#6a2a20' },
    mill: { wood: '#6a4630', trim: '#2a2422', floor: 'carpet', wall: '#7a4030' }, stone: { wood: '#7a5a3e', trim: '#3a2e24', floor: 'carpet', wall: '#a89c86' }
  };
  // a jersey on a hanger, seen from the back: the name across the shoulders, the number
  function jerseyTex(team, name, num) {
    return cvm(0.9, 1.0, 220, function (g, w, h) {
      var c1 = team.primary, c2 = team.secondary;
      g.fillStyle = c1; g.beginPath(); g.moveTo(0.2, 0.08); g.lineTo(0.33, 0.04); g.quadraticCurveTo(0.45, 0.12, 0.57, 0.04); g.lineTo(0.7, 0.08); g.lineTo(0.76, 0.3); g.lineTo(0.72, 0.32); g.lineTo(0.74, 0.98); g.lineTo(0.16, 0.98); g.lineTo(0.18, 0.32); g.lineTo(0.14, 0.3); g.closePath(); g.fill();
      g.strokeStyle = c2; g.lineWidth = 0.025; g.beginPath(); g.moveTo(0.33, 0.04); g.quadraticCurveTo(0.45, 0.12, 0.57, 0.04); g.stroke(); g.beginPath(); g.moveTo(0.76, 0.3); g.lineTo(0.7, 0.08); g.moveTo(0.14, 0.3); g.lineTo(0.2, 0.08); g.stroke();
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0.16, 0.9, 0.58, 0.08);
      g.fillStyle = c2; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = fontOf(0.1, 800); var nm = String(name || '').toUpperCase(), tw = g.measureText(nm).width; g.save(); g.translate(0.45, 0.24); g.scale(Math.min(1, 0.44 / (tw || 1)), 1); g.fillText(nm, 0, 0); g.restore();
      g.font = fontOf(0.42, 800); g.lineWidth = 0.02; g.strokeStyle = onColor(c2) === '#14122b' ? '#14122b' : '#ffffff'; g.strokeText(String(num == null ? '' : num), 0.45, 0.56); g.fillText(String(num == null ? '' : num), 0.45, 0.56);
      g.strokeStyle = '#2a2a2a'; g.lineWidth = 0.012; g.beginPath(); g.moveTo(0.45, 0.0); g.lineTo(0.45, 0.06); g.moveTo(0.2, 0.08); g.lineTo(0.45, 0.02); g.lineTo(0.7, 0.08); g.stroke();
    });
  }
  function plateTex(team, name, num, mine) {
    return cvm(0.86, 0.3, 300, function (g, w, h) {
      g.fillStyle = mine ? team.primary : '#16161a'; g.fillRect(0, 0, w, h); g.fillStyle = mine ? team.secondary : bright(team.primary); g.fillRect(0, h - 0.03, w, 0.03);
      g.fillStyle = mine ? onColor(team.primary) : '#f4f1ea'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = fontOf(0.14, 800); g.fillText(String(num == null ? '' : num), 0.13, 0.13);
      g.font = fontOf(0.1, 800); var nm = String(name || '').toUpperCase(), tw = g.measureText(nm).width; g.save(); g.translate(0.52, 0.14); g.scale(Math.min(1, 0.56 / (tw || 1)), 1); g.fillText(nm, 0, 0); g.restore();
    });
  }
  // the seated player: the player's own sprite with the thighs folded away (seen from the front, seated thighs point
  // at us), so the shorts sit on the knees. k = 1 seated, 0 standing; used for the rise.
  function seatedCanvas(look, kit, pose, frame, k, opt) {
    var S = SP(); if (S.seated) return S.seated(look, kit, pose, frame, k, opt);   // v47 the real sit (sprites.js)
    var src = S.player(look, kit, pose, frame); if (!src || k <= 0) return src;
    var H = src.height, Wd = src.width, hipB = Math.round(21 + (H - 54) * 0.6), kneeB = Math.round(hipB * 0.5), cut = Math.round((hipB - kneeB) * k);
    var c = mk(Wd, H - cut), g = c.getContext('2d'), split = H - hipB + 3, s = Math.round(2 * k), sh = 4, y2 = split + cut, ww = Wd * (1 + 0.14 * k);
    g.drawImage(src, 0, 0, Wd, split, 0, 0, Wd, split);
    g.drawImage(src, 0, y2, Wd, sh, (Wd - ww) / 2, split, ww, sh);                                   // the lap, a little wider
    g.drawImage(src, 0, y2 + sh, Wd / 2, H - y2 - sh, -s, split + sh, Wd / 2, H - y2 - sh);          // knees apart
    g.drawImage(src, Wd / 2, y2 + sh, Wd / 2, H - y2 - sh, Wd / 2 + s, split + sh, Wd / 2, H - y2 - sh);
    return c;
  }
  function buildLocker(v, L) {
    var T = TH(), team = v.team, K = LOCKER[v.place.fac] || LOCKER.clean, r = rng(hash(team.id + ':locker')), S = SP();
    var Z = { anim: [], actors: [] };
    var sc = new T.Scene(); Z.scene = sc; sc.background = col('#08080a');
    var room = new T.Group(); sc.add(room);
    var W = 16, D = 10, H = 3.6, LZ = -3.2;
    // the carpet with the crest in the middle
    var cpC = cvm(W, D, 60, function (g, w, h) {
      g.fillStyle = mixHex(team.primary, '#000000', 0.55); g.fillRect(0, 0, w, h);
      for (var i = 0; i < 5000; i++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + r() * 0.05 + ')'; g.fillRect(r() * w, r() * h, 0.03, 0.03); }
      g.strokeStyle = team.secondary; g.lineWidth = 0.06; g.beginPath(); g.arc(w / 2, h / 2 + 1.2, 2.0, 0, 6.3); g.stroke();
      var lg = null; try { lg = S.logo(team); } catch (e) { lg = null; } if (lg) { g.imageSmoothingEnabled = false; g.globalAlpha = 0.9; g.drawImage(lg, w / 2 - 1.4, h / 2 + 1.2 - 1.4, 2.8, 2.8); g.globalAlpha = 1; }
    });
    var floor = new T.Mesh(new T.PlaneGeometry(W, D), std({ map: cvTex(cpC), roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, LZ + D / 2); floor.receiveShadow = true; room.add(floor);
    var ceil = new T.Mesh(new T.PlaneGeometry(W, D), lam({ color: '#141418' })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, LZ + D / 2); room.add(ceil);
    var wallM = lam({ color: K.wall }); var bw = new T.Mesh(new T.PlaneGeometry(W, H), wallM); bw.position.set(0, H / 2, LZ - 0.65); room.add(bw);
    [-1, 1].forEach(function (s) { var sw = new T.Mesh(new T.PlaneGeometry(D, H), wallM); sw.position.set(s * W / 2, H / 2, LZ + D / 2); sw.rotation.y = -s * Math.PI / 2; room.add(sw); });
    // the lockers: open wooden stalls, a name plate and a number on each, a jersey hanging in it, shoes below
    var woodM = std({ color: K.wood, roughness: 0.55 }), trimM = std({ color: K.trim, roughness: 0.5, metalness: 0.3 });
    var names = v.mates.slice(0, 12), n = 11, lw = 1.05, mine = 5;
    Z.lockers = [];
    for (var i = 0; i < n; i++) {
      var x = (i - (n - 1) / 2) * lw, isMe = i === mine, p = isMe ? { last: v.me.last, number: v.me.number } : names[i < mine ? i : i - 1] || { last: '', number: '' };
      var g = new T.Group(); g.position.set(x, 0, LZ); room.add(g);
      mesh(boxG(0.06, 2.5, 0.6), woodM, -lw / 2 + 0.03, 0, -0.3, g); mesh(boxG(lw, 0.06, 0.6), woodM, 0, 2.44, -0.3, g); mesh(boxG(lw, 0.06, 0.6), woodM, 0, 0.42, -0.3, g); mesh(boxG(lw, 0.06, 0.6), woodM, 0, 1.95, -0.3, g);
      var backM = lam({ color: mixHex(K.wood, '#000000', 0.45) }); var bk = new T.Mesh(new T.PlaneGeometry(lw, 2.5), backM); bk.position.set(0, 1.25, -0.6); g.add(bk);
      var pl = new T.Mesh(new T.PlaneGeometry(0.86, 0.3), new T.MeshBasicMaterial({ map: cvTex(plateTex(team, p.last, p.number, isMe)) })); pl.position.set(0, 2.72, 0.01); g.add(pl);
      var js = new T.Mesh(new T.PlaneGeometry(0.72, 0.8), lam({ map: cvTex(jerseyTex(team, p.last, p.number)), transparent: true, alphaTest: 0.4 })); js.position.set(0, 1.42, -0.42); g.add(js);
      mesh(boxG(0.28, 0.1, 0.12), std({ color: pick(r, ['#f4f4f4', '#1a1a1e', team.primary]) }), -0.15, 0.48, -0.25, g); mesh(boxG(0.28, 0.1, 0.12), std({ color: '#f4f4f4' }), 0.16, 0.48, -0.25, g);
      if (isMe) { Z.myLocker = g; Z.myJersey = js; var spot = new T.SpotLight(col('#fff2dc'), 1.6, 8, 0.42, 0.6, 1.4); spot.position.set(x, H - 0.1, LZ + 1.6); spot.target.position.set(x, 1.2, LZ - 0.3); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); sc.add(spot); sc.add(spot.target); Z.spot = spot; }
      Z.lockers.push(g);
    }
    mesh(boxG(n * lw + 0.2, 0.2, 0.7), trimM, 0, 2.9, LZ - 0.3, room);
    // the team colour LED line along the top of the lockers, and the crest above the middle
    var led = new T.Mesh(new T.BoxGeometry(n * lw, 0.05, 0.05), new T.MeshBasicMaterial({ color: col(bright(team.primary)) })); led.position.set(0, 3.02, LZ + 0.06); room.add(led);
    var cr = crestMesh(team, 0.55, true); cr.position.set(0, 3.3, LZ - 0.6); room.add(cr);
    // the bench in front
    mesh(boxG(n * lw, 0.08, 0.5), woodM, 0, 0.54, LZ + 0.7, room);   // v47 seat height, so he sits on it
    for (var bl = -4; bl <= 4; bl += 2) mesh(boxG(0.08, 0.54, 0.44), trimM, bl, 0, LZ + 0.7, room);
    // the light: low and quiet, the spot on the player's locker, the ring of the ceiling cove
    sc.add(new T.HemisphereLight(col('#d8dcf0'), col(mixHex(team.primary, '#000000', 0.6)), 0.35));
    var key = new T.DirectionalLight(col('#fff0dc'), 0.32); key.position.set(3, 8, 6); sc.add(key);
    var cove = new T.Mesh(new T.PlaneGeometry(W - 1, 0.25), new T.MeshBasicMaterial({ color: col(mixHex(bright(team.primary), '#ffffff', 0.3)) })); cove.rotation.x = Math.PI / 2; cove.position.set(0, H - 0.02, LZ + 2.6); room.add(cove);
    glowSprite('#fff2dc', 2.6, 0.18, room, (mine - (n - 1) / 2) * lw, H - 0.3, LZ + 1.6);
    // the player: seated in front of the locker, head down, then up and out of the frame
    var me = v.me, kit = { primary: team.primary, secondary: team.secondary, number: me.number };
    var mx = (mine - (n - 1) / 2) * lw;
    var P = actor(room, function (pose, f) { var m = /^seat(\d)(.*)$/.exec(pose); if (m) return seatedCanvas(me.look, kit, m[2] || 'co_bow', f, (+m[1]) / 8); return S.player(me.look, kit, pose, f); }, { blobOp: 0.6 });
    P.x = mx; P.z = LZ + 0.9; P.set('seat8co_bow'); Z.me = P; Z.actors.push(P);
    Z.mx = mx; Z.LZ = LZ;
    // the walk: k(t) seated -> standing, then the side walk to the right, off the frame
    Z.play = function (t) {
      // 0..2.6 still, head down; 2.6..3.2 looks up; 3.2..4.0 rises; 4.0.. walks out
      if (t < 2.6) P.set('seat8co_bow');
      else if (t < 3.2) P.set('seat8co_sit');
      else if (t < 4.0) { var k = Math.round(8 * (1 - smooth((t - 3.2) / 0.8))); P.set(k > 0 ? 'seat' + k + 'co_sit' : 'idle', 0); }
      else { P.set('walk@s', Math.floor((t - 4.0) * 9) % 8); P.x = mx + (t - 4.0) * 1.35; }
      if (t < 4.0) P.x = mx;
    };
    Z.update = function (dt, t, cam) { Z.actors.forEach(function (A) { A.upd(dt, cam, 0); }); };
    Z.grade = { lift: [0.008, 0.008, 0.016], gain: [1.02, 1.0, 0.98], sat: 1.0, exp: 1.06, bloom: 0.7 };
    return Z;
  }
  // scene 7: a slow push toward the locker; the camera keeps on it after the player has gone
  function camLocker(Z, u, aspect) {
    var T = TH(), e = smooth(u);
    var p = new T.Vector3(Z.mx + lerp(0.5, 0.0, e), lerp(1.25, 1.55, e), Z.LZ + lerp(5.6, 3.4, e));
    var t = new T.Vector3(Z.mx, lerp(1.25, 1.75, e), Z.LZ);
    return { p: p, t: t, fov: clamp(fovFit(p.distanceTo(t), lerp(3.2, 1.7, e), lerp(3.8, 3.0, e), aspect), 26, 64) };
  }
  // ------------------------------------------------------------------ the show: seven scenes, their words, the cuts
  // Times are seconds from the first picture. Each shot dissolves into the next over XF seconds (the practice court's
  // two shots cut, so the mood of scene 4 lands on the cut). Words come in on cues; a cue runs once.
  var XF = 1.0;
  var CSS = [
    '.ar-root{position:absolute;inset:0;z-index:99;background:#000;overflow:hidden;color:#fff;--bc:"Barlow Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif;font-family:var(--bc);-webkit-font-smoothing:antialiased;font-smooth:auto;user-select:none;-webkit-user-select:none}',
    '.ar-cv{position:absolute;inset:0;width:100%;height:100%;image-rendering:auto;display:block}',
    '.ar-bar{position:absolute;left:0;right:0;height:5.2%;background:#000;z-index:2;pointer-events:none}.ar-bar.t{top:0}.ar-bar.b{bottom:0}',
    '.ar-ui{position:absolute;inset:0;z-index:3;pointer-events:none}',
    '.ar-fade{position:absolute;inset:0;z-index:6;background:#000;opacity:1;pointer-events:none;transition:opacity .9s ease}',
    '.ar-fade.off{opacity:0}',
    '.ar-skip{position:absolute;z-index:8;top:calc(env(safe-area-inset-top,0px) + 7%);right:12px;pointer-events:auto;font:700 13px/1 var(--bc);letter-spacing:2px;color:#fff;background:rgba(0,0,0,.42);border:1px solid rgba(255,255,255,.35);border-radius:3px;padding:7px 10px 6px;opacity:.75;cursor:pointer}',
    '.ar-skip:active{opacity:1;background:rgba(0,0,0,.7)}',
    // the kicker over the black and the scene titles
    '.ar-intro{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;z-index:7;text-align:center;transition:opacity .7s;background:radial-gradient(110% 70% at 50% 42%,var(--tc) 0%,#07060f 78%)}',
    '.ar-intro.off{opacity:0;pointer-events:none}',
    '.ar-intro .cr{width:120px;height:120px;image-rendering:pixelated;filter:drop-shadow(0 8px 20px rgba(0,0,0,.5));animation:arCr 1.6s ease-in-out infinite alternate;margin-bottom:6px}',
    '@keyframes arCr{from{transform:translateY(0) scale(1)}to{transform:translateY(-6px) scale(1.04)}}',
    '.ar-intro small{font:700 13px var(--bc);letter-spacing:5px;color:rgba(255,255,255,.75)}',
    '.ar-intro b{font:italic 800 34px/1 var(--bc);letter-spacing:1px;color:#fff;text-transform:uppercase;text-shadow:0 3px 14px rgba(0,0,0,.45);padding:0 16px}',
    '.ar-intro .ld{width:120px;height:3px;background:rgba(255,255,255,.18);margin-top:14px;overflow:hidden;border-radius:2px}',
    '.ar-intro .ld span{display:block;height:100%;width:0;background:#fff;transition:width .35s ease}',
    '.ar-intro i{font:700 15px var(--bc);letter-spacing:2px;color:#fff;font-style:normal;text-transform:uppercase}',
    '.ar-title{position:absolute;left:18px;right:18px;top:11%;}',
    '.ar-title .k{display:inline-block;font:700 12px/1 var(--bc);letter-spacing:4px;padding:5px 9px 4px;background:var(--tc);color:var(--on);margin-bottom:8px;clip-path:inset(0 100% 0 0);transition:clip-path .5s cubic-bezier(.2,.8,.2,1)}',
    '.ar-title .h{display:block;font:italic 800 clamp(40px,12.5vw,62px)/.88 var(--bc);text-transform:uppercase;letter-spacing:-.3px;text-shadow:0 4px 22px rgba(0,0,0,.55),0 1px 0 rgba(0,0,0,.4);clip-path:inset(0 100% 0 0);transform:translateX(-14px);transition:clip-path .75s cubic-bezier(.2,.8,.2,1),transform .9s cubic-bezier(.2,.8,.2,1)}',
    '.ar-title .h em{font-style:inherit;color:var(--tcb)}',
    '.ar-title .s{display:block;margin-top:10px;font:600 17px/1.2 var(--bc);letter-spacing:.4px;color:rgba(255,255,255,.88);text-shadow:0 2px 10px rgba(0,0,0,.7);opacity:0;transform:translateY(6px);transition:opacity .6s .35s,transform .6s .35s}',
    '.ar-title.on .k,.ar-title.on .h{clip-path:inset(0 0 0 0);transform:none}.ar-title.on .s{opacity:1;transform:none}',
    '.ar-title.out{opacity:0;transition:opacity .5s}',
    '.ar-title.low{top:auto;bottom:15%}',
    // the statement (market, direction) as a broadcast lower third
    '.ar-say{position:absolute;left:14px;right:14px;bottom:13%;}',
    '.ar-say .l{display:block;font:italic 800 clamp(24px,7.4vw,34px)/1.02 var(--bc);text-transform:uppercase;text-shadow:0 3px 16px rgba(0,0,0,.6);clip-path:inset(0 100% 0 0);transition:clip-path .8s cubic-bezier(.2,.8,.2,1)}',
    '.ar-say .l em{font-style:inherit;color:var(--tcb)}',
    '.ar-say .rule{display:block;height:4px;width:0;background:linear-gradient(90deg,var(--tcb),var(--tc2));margin:0 0 9px;transition:width .7s cubic-bezier(.2,.8,.2,1)}',
    '.ar-say.on .l{clip-path:inset(0 0 0 0)}.ar-say.on .rule{width:64px}',
    '.ar-say.out{opacity:0;transition:opacity .5s}',
    '.ar-say .sub{display:block;margin-top:8px;font:600 16px/1.2 var(--bc);color:rgba(255,255,255,.85);text-shadow:0 2px 10px rgba(0,0,0,.7);opacity:0;transition:opacity .6s .5s}',
    '.ar-say.on .sub{opacity:1}',
    '.ar-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px}',
    '.ar-chips i{font:700 12px/1 var(--bc);letter-spacing:1.5px;font-style:normal;padding:6px 8px 5px;border-radius:2px;background:rgba(10,10,16,.72);border-left:3px solid var(--c);text-transform:uppercase;opacity:0;transform:translateY(6px);transition:opacity .4s,transform .4s}',
    '.ar-chips i.on{opacity:1;transform:none}',
    // the three best players: broadcast rows, portrait left, name and archetype, OVR on the right
    // (scoped to the film's own layer: the menus have an .ar-top of their own, the header of the archetype and tendency cards)
    '.ar-ui>.ar-top{position:absolute;left:12px;right:12px;bottom:9%;display:flex;flex-direction:column;gap:6px}',
    '.ar-row{display:flex;align-items:center;height:66px;background:linear-gradient(90deg,rgba(8,8,14,.92),rgba(8,8,14,.72));border-left:5px solid var(--tc);box-shadow:0 6px 18px rgba(0,0,0,.35);opacity:0;transform:translateX(-30px);transition:opacity .45s,transform .55s cubic-bezier(.2,.8,.2,1);overflow:hidden;position:relative}',
    '.ar-row.on{opacity:1;transform:none}',
    '.ar-row .rk{width:22px;text-align:center;font:italic 800 18px var(--bc);color:rgba(255,255,255,.45)}',
    '.ar-row .pt{width:64px;height:66px;flex:none;background:linear-gradient(180deg,var(--tc),rgba(0,0,0,.2));position:relative;overflow:hidden}',
    '.ar-row .pt img{position:absolute;left:-3px;bottom:-6px;width:70px;image-rendering:pixelated}',
    '.ar-row .nm{flex:1;min-width:0;padding:0 10px}',
    '.ar-row .nm b{display:block;font:italic 800 23px/1 var(--bc);text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ar-row .nm small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;margin-top:4px;font:700 12px/1.08 var(--bc);letter-spacing:1px;color:var(--tcb);text-transform:uppercase;overflow:hidden}',
    '.ar-row .nm small u{text-decoration:none;color:rgba(255,255,255,.55);margin-left:6px}',
    '.ar-row .ov{width:64px;height:100%;flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--tc);color:var(--on)}',
    '.ar-row .ov small{font:700 10px/1 var(--bc);letter-spacing:2px;opacity:.85}',
    '.ar-row .ov b{font:800 30px/1 var(--bc)}',
    // the coach and the GM
    '.ar-per{position:absolute;left:12px;right:12px;bottom:9%;background:linear-gradient(180deg,rgba(8,8,14,.9),rgba(8,8,14,.8));border-top:4px solid var(--tc);padding:12px 12px 12px;display:flex;gap:12px;opacity:0;transform:translateY(20px);transition:opacity .5s,transform .6s cubic-bezier(.2,.8,.2,1);box-shadow:0 10px 30px rgba(0,0,0,.45)}',
    '.ar-per.on{opacity:1;transform:none}',
    '.ar-per .pt{width:84px;height:96px;flex:none;background:linear-gradient(180deg,var(--tc),rgba(0,0,0,.25));position:relative;overflow:hidden;border-radius:2px}',
    '.ar-per .pt img{position:absolute;left:50%;top:6px;width:150px;margin-left:-75px;image-rendering:pixelated}',
    '.ar-per .tx{flex:1;min-width:0}',
    '.ar-per .lab{font:700 11px/1 var(--bc);letter-spacing:3px;color:rgba(255,255,255,.6)}',
    '.ar-per .nm{font:italic 800 27px/1 var(--bc);text-transform:uppercase;margin:4px 0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ar-per .tg{display:inline-block;font:700 12px/1 var(--bc);letter-spacing:1.5px;text-transform:uppercase;padding:5px 7px 4px;background:#ffd23f;color:#14122b;border-radius:2px;margin:0 4px 4px 0}',
    '.ar-per .tg.s{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.4)}',
    '.ar-per .ds{font:600 13px/1.25 var(--bc);color:rgba(255,255,255,.78);margin-top:3px}',
    '.ar-per .ps{margin-top:7px;font:700 12px/1.1 var(--bc);letter-spacing:1px;text-transform:uppercase;color:var(--tcb)}',
    '.ar-per .ps b{display:block;font:italic 800 19px/1 var(--bc);color:#fff;letter-spacing:.3px;margin-top:2px}',
    '.ar-bars{margin-top:8px;display:flex;flex-direction:column;gap:4px}',
    '.ar-bars div{display:flex;align-items:center;gap:6px;font:700 11px/1 var(--bc);letter-spacing:1.5px}',
    '.ar-bars small{width:62px;color:rgba(255,255,255,.65)}',
    '.ar-bars span{flex:1;height:6px;background:rgba(255,255,255,.14);position:relative;border-radius:3px;overflow:hidden}',
    '.ar-bars span i{position:absolute;left:0;top:0;bottom:0;width:0;background:var(--c);border-radius:3px;transition:width 1s cubic-bezier(.2,.8,.2,1)}',
    '.ar-per.on .ar-bars span i{width:var(--w)}',
    '.ar-bars b{width:22px;text-align:right;font-size:13px}',
    '.ar-bars em{width:52px;font-style:normal;color:rgba(255,255,255,.55);text-transform:uppercase}',
    '.ar-rep{margin-top:6px;font:700 11px/1 var(--bc);letter-spacing:1.5px;color:rgba(255,255,255,.6)}',
    '.ar-rep b{color:#fff;font-size:14px;margin-left:4px;text-transform:uppercase}',
    // the end titles
    '.ar-end{position:absolute;left:16px;right:16px;top:50%;transform:translateY(-50%);text-align:center}',
    '.ar-end .a{display:block;font:700 15px/1 var(--bc);letter-spacing:6px;color:rgba(255,255,255,.75);opacity:0;transition:opacity .8s}',
    '.ar-end .b{display:block;margin-top:8px;font:italic 800 clamp(38px,12vw,60px)/.9 var(--bc);text-transform:uppercase;text-shadow:0 4px 26px rgba(0,0,0,.7);opacity:0;transform:scale(1.06);transition:opacity .9s,transform 1.4s cubic-bezier(.2,.8,.2,1)}',
    '.ar-end .b em{font-style:inherit;color:var(--tcb);display:block}',
    '.ar-end.on .a,.ar-end.on .b{opacity:1;transform:none}',
    '.ar-end.out{opacity:0;transition:opacity .6s}',
    '.ar-go{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;font:italic 800 clamp(54px,17vw,84px)/.9 var(--bc);text-transform:uppercase;color:#fff;text-shadow:0 0 28px var(--tcb),0 4px 30px rgba(0,0,0,.6);opacity:0;letter-spacing:8px;transition:opacity .7s,letter-spacing 1.6s cubic-bezier(.2,.8,.2,1)}',
    '.ar-go.on{opacity:1;letter-spacing:0}',
    '.ar-go em{font-style:inherit;color:var(--tcb);display:block}',
    // without WebGL the words play over the team colours
    '.ar-root.still *{transition:none!important}',
    '.ar-root.flat{background:radial-gradient(120% 80% at 50% 30%,var(--tc) 0%,#07060f 75%)}'
  ].join('\n');
  function injectCSS() {
    if (document.getElementById('ar-css')) return;
    var s = document.createElement('style'); s.id = 'ar-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  function imgOf(c) { try { return c ? c.toDataURL() : ''; } catch (e) { return ''; } }
  function crop(c, frac) { if (!c) return null; var h = Math.max(8, Math.round(c.height * frac)), o = mk(c.width, h); o.getContext('2d').drawImage(c, 0, 0, c.width, h, 0, 0, c.width, h); return o; }
  var HOW = { traded: 'TRADED', signed: 'SIGNED', draft: 'DRAFTED', drafted: 'DRAFTED', late: 'SIGNED', start: 'YOUR FIRST TEAM' };
  var STRAT_SUB = { contend: 'Built to win right now.', middle: 'Growing, one step at a time.', rebuild: 'Young, patient and starting over.' };
  function A_(s) { return /^[AEIOU]/i.test(String(s)) ? 'AN' : 'A'; }

  // the words of every scene, as cue lists (seconds into the shot)
  function wordsFor(v, ui) {
    var t = v.team, nick = String(t.name).toUpperCase(), city = String(t.city).toUpperCase(), S = SP();
    var kit = { primary: t.primary, secondary: t.secondary };
    var top = v.top.map(function (p, i) {
      var b = null; try { b = S.bust(p.look, Object.assign({ number: p.number }, kit)); } catch (e) { b = null; }
      return '<div class="ar-row"><span class="rk">' + (i + 1) + '</span><span class="pt"><img src="' + imgOf(b) + '" alt=""></span>' +
        '<span class="nm"><b>' + esc(p.name) + '</b><small>' + esc(p.arch || p.pos) + (p.pos ? '<u>' + esc(p.pos) + '</u>' : '') + '</small></span>' +
        '<span class="ov"><small>OVR</small><b>' + p.ovr + '</b></span></div>';
    }).join('');
    var c = v.coach, cImg = null; try { cImg = crop(S.figure('coach', c.look || {}), 0.5); } catch (e) { cImg = null; }
    var coach = '<span class="pt"><img src="' + imgOf(cImg) + '" alt=""></span><div class="tx"><div class="lab">HEAD COACH</div><div class="nm">' + esc(c.name) + '</div>' +
      (c.style ? '<span class="tg">' + esc(c.style) + '</span>' : '') +
      (c.scheme ? '<div class="ps">PLAYSTYLE<b>' + esc(c.scheme) + '</b></div>' : '') +
      (c.schemeDesc || c.desc ? '<div class="ds">' + esc(c.schemeDesc || c.desc) + '</div>' : '') + '</div>';
    var g = v.gm, gm = '';
    if (g) {
      var gImg = null; try { gImg = crop(S.draftFig('exec', g.look || {}, kit, 'idle', 0), 0.5); } catch (e) { gImg = null; }
      var bar = function (l, val, lo, hi) { val = Math.round(+val || 0); var cc = val >= 67 ? '#ff5a4e' : val <= 33 ? '#2ec4b6' : '#ffd23f'; return '<div><small>' + l + '</small><span><i style="--w:' + clamp(val, 3, 100) + '%;--c:' + cc + '"></i></span><b>' + val + '</b><em>' + (val >= 67 ? hi : val <= 33 ? lo : '') + '</em></div>'; };
      gm = '<span class="pt"><img src="' + imgOf(gImg) + '" alt=""></span><div class="tx"><div class="lab">GENERAL MANAGER</div><div class="nm">' + esc(g.name) + '</div>' +
        (g.type ? '<span class="tg">' + esc(g.type) + '</span>' : '') + (g.typeDesc ? '<div class="ds">' + esc(g.typeDesc) + '</div>' : '') +
        '<div class="ar-bars">' + bar('RISK', g.risk, 'cautious', 'gambler') + bar('EGO', g.ego, 'patient', 'proud') + bar('BUSINESS', g.biz, 'loyal', 'cold') + '</div>' +
        (g.repWord ? '<div class="ar-rep">REPUTATION<b>' + esc(g.repWord) + '</b></div>' : '') + '</div>';
    }
    var chips = v.brandNames.map(function (b) { return '<i style="--c:' + esc(b.c1 || t.primary) + '">' + esc(b.name) + (b.shoe ? ' \u00b7 SHOES' : '') + '</i>'; }).join('');
    return {
      city: [
        [0.6, function () { ui.title('YOUR NEW HOME', 'WELCOME TO <em>' + esc(city) + '</em>!', esc(v.vibe || v.place.line || '')); ui.snd('whoosh'); }],
        [7.0, function () { ui.out('title'); }]
      ],
      fac: [
        [0.9, function () { ui.say('THIS IS ' + A_(v.marketWord) + ' <em>' + esc(v.marketWord) + '</em> MARKET TEAM WITH <em>' + v.brands + '</em> BRAND DEAL OPPORTUNITIES.', '', chips); ui.snd('whoosh'); }],
        [2.4, function () { ui.chips(); }],
        [6.0, function () { ui.out('say'); }]
      ],
      top: [
        [0.4, function () { ui.title('', 'THE BEST PLAYERS ON THIS TEAM ARE\u2026', ''); ui.snd('whoosh'); }],
        [2.0, function () { ui.top(top); ui.row(0); ui.snd('tick'); }],
        [4.55, function () { ui.row(1); ui.snd('tick'); }],
        [7.1, function () { ui.row(2); ui.snd('tick'); }],
        [10.2, function () { ui.out('title'); ui.out('top'); }]
      ],
      strat: [
        [0.8, function () { ui.say('THIS TEAM IS <em>' + esc(v.stratWord) + '</em>.', STRAT_SUB[v.strat] || ''); ui.snd('whoosh'); }],
        [5.2, function () { ui.out('say'); }]
      ],
      coach: [
        [0.7, function () { ui.title('', 'YOUR COACH IS\u2026', ''); ui.snd('whoosh'); }],
        [2.8, function () { ui.per(coach); ui.snd('tick'); }],
        [6.6, function () { ui.out('title'); ui.out('per'); }]
      ],
      gm: [
        [0.5, function () { ui.title('', 'YOUR GM IS\u2026', ''); ui.snd('whoosh'); }],
        [2.2, function () { if (gm) ui.per(gm); ui.snd('tick'); }],
        [6.1, function () { ui.out('title'); ui.out('per'); }]
      ],
      locker: [
        [7.2, function () { ui.end('WELCOME TO THE', esc(city) + '<em>' + esc(nick) + '!</em>'); ui.snd('shimmer'); }],
        [10.0, function () { ui.out('end'); ui.go('GO <em>' + esc(nick) + '!</em>'); ui.snd('cheer'); }]
      ]
    };
  }

  // the overlay: the DOM the words live in
  function makeUI(root, v, ctx) {
    var t = v.team, ui = {}, el = {};
    root.style.setProperty('--tc', t.primary); root.style.setProperty('--tc2', t.secondary); root.style.setProperty('--tcb', lum(t.primary) < 80 && lum(t.secondary) > 90 ? t.secondary : bright(t.primary));   // a dark primary hands the accent to the secondary root.style.setProperty('--on', onColor(t.primary));
    var layer = document.createElement('div'); layer.className = 'ar-ui'; root.appendChild(layer);
    // words come in on the next frame, so their transition runs; stills for tests skip the transitions
    function on(d) { if (ctx.manual) d.classList.add('on'); else requestAnimationFrame(function () { requestAnimationFrame(function () { d.classList.add('on'); }); }); }
    if (ctx.manual) root.classList.add('still');
    function make(k, cls) { var d = document.createElement('div'); d.className = cls; layer.appendChild(d); el[k] = d; return d; }
    ui.title = function (k, h, s) { var d = make('title', 'ar-title' + (ui.low ? ' low' : '')); if (el.title0 && el.title0.parentNode) el.title0.remove(); el.title0 = d; d.innerHTML = (k ? '<span class="k">' + esc(k) + '</span>' : '') + '<span class="h">' + h + '</span>' + (s ? '<span class="s">' + s + '</span>' : ''); on(d); };
    ui.say = function (l, sub, chips) { var d = make('say', 'ar-say'); d.innerHTML = '<span class="rule"></span><span class="l">' + l + '</span>' + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + (chips ? '<div class="ar-chips">' + chips + '</div>' : ''); on(d); };
    ui.chips = function () { var cs = el.say ? el.say.querySelectorAll('.ar-chips i') : []; [].forEach.call(cs, function (c, i) { if (ctx.manual) c.classList.add('on'); else setTimeout(function () { c.classList.add('on'); }, i * 130); }); };
    ui.top = function (html) { var d = make('top', 'ar-top'); d.innerHTML = html; };
    ui.row = function (i) { var r = el.top && el.top.children[i]; if (r) r.classList.add('on'); };
    ui.per = function (html) { var d = make('per', 'ar-per'); d.innerHTML = html; on(d); };
    ui.end = function (a, b) { var d = make('end', 'ar-end'); d.innerHTML = '<span class="a">' + a + '</span><span class="b">' + b + '</span>'; on(d); };
    ui.go = function (h) { var d = make('go', 'ar-go'); d.innerHTML = h; on(d); };
    ui.out = function (k) { var d = k === 'title' ? el.title0 : el[k]; if (!d) return; d.classList.add('out'); if (ctx.manual) d.remove(); else setTimeout(function () { if (d.parentNode) d.remove(); }, 700); if (k === 'title') el.title0 = null; else el[k] = null; };
    ui.clear = function () { layer.innerHTML = ''; el = {}; };
    ui.snd = function (n) { try { if (ctx.Snd && ctx.Snd.play) ctx.Snd.play(n); } catch (e) {} };
    return ui;
  }

  // ------------------------------------------------------------------ run
  // HR.Arrival.run(v, ctx) -> Promise. ctx: { app (element to cover), Snd, music(name), manual (tests: no clock) }
  // v78 ctx.hold = { run(h) -> Promise }: the rookie's sit-down with the GM (tour.js). One more shot is added after "YOUR GM
  // IS": the camera goes into his office and the clock stops there (the room keeps moving) until the promise resolves.
  // h = { root, view, flat, gm(pose), snd(name) }. SKIP during the hold ends the whole cinematic as it always does.
  var LIVE = null;
  // v80 (Shine: no loading screen between the contract and the city). HR.Arrival.prepare(v, ctx) makes the city ahead of
  // time, off screen: its own renderer on a canvas that is not in the page yet, the world built one step at a time
  // (buildWorldSteps) with a gap between steps so whatever is on screen keeps moving, the shaders compiled and one frame
  // drawn so the textures are already on the card. v is a view or a cityView(team) (a draft night has the team but no
  // career yet). run() takes the prepared city when its own view builds the same one (cityKey): no title card, no bar,
  // the first picture is on the canvas before the page paints again. Anything else (another team, a lost context,
  // a build that threw) drops it and run() loads the old way. ctx: { app, gap (ms between steps), delay (ms before the first) }.
  var PREP = null;
  function prepDrop(P) {
    P = P || PREP; if (!P) return;
    if (PREP === P) PREP = null;
    P.dead = true; clearTimeout(P.timer); P.todo.length = 0;
    try { if (P.W && P.W.scene) disposeTree(P.W.scene); } catch (e) {}
    try { if (P.R) withR(P.R, function () { gfxDispose(); }); } catch (e) {}
    P.R = null; P.W = null;
  }
  function prepare(v, ctx) {
    ctx = ctx || {};
    if (!isBrowser || !v || !v.team || !TH()) return null;
    var key = cityKey(v);
    if (PREP && !PREP.dead && PREP.key === key) return PREP;
    prepDrop();
    var host = ctx.app || document.getElementById('app') || document.body;
    var cv = document.createElement('canvas'); cv.className = 'ar-cv';
    var todo = [], P = PREP = { key: key, v: v, cv: cv, R: null, W: null, ok: false, dead: false, taken: false, tb: [], timer: 0, todo: todo };
    cv.addEventListener('webglcontextlost', function () { if (!P.taken) prepDrop(P); });   // the phone took the context back: load the old way
    function sized() { var w = Math.max(64, host.clientWidth || 400), h = Math.max(64, host.clientHeight || 800); gfxSize(w, h, Math.min(window.devicePixelRatio || 1, 1.6)); return w / h; }
    function shotOf(W, c, a, sx, sz, sr) {
      var cam = new (TH().PerspectiveCamera)(50, a, 1.5, 9000);
      cam.position.copy(c.p); cam.lookAt(c.t); cam.fov = c.fov; cam.aspect = a; cam.updateProjectionMatrix();
      return { scene: W.scene, cam: cam, grade: gradeFor(W.L), pre: function () { W.shadowAt(sx, sz, sr); if (W.snow) W.snow.follow(cam); } };
    }
    var Wb = null;
    todo.push(function () { P.R = gfxInit(cv); if (!P.R) throw new Error('no webgl'); sized(); });
    todo.push(function () { Wb = buildWorldSteps(v); todo.unshift.apply(todo, Wb.steps.splice(0)); });   // the world's own steps come next
    todo.push(function () { var a = sized(), A = shotOf(Wb, camCity(Wb, 0, a), a, 0, 0, Wb.R * 1.5); R.rd.compile(Wb.scene, A.cam); });
    // one real frame of each city shot, never shown: the textures, the shadow map and the post pass are ready
    todo.push(function () { var a = sized(); Wb.update(0.0001, 0); gfxFrame(shotOf(Wb, camCity(Wb, 0, a), a, 0, 0, Wb.R * 1.5), null, 0, { t: 0, fade: 0 }); });
    todo.push(function () { var a = sized(); gfxFrame(shotOf(Wb, camFacility(Wb, 0, a), a, Wb.F.x, Wb.F.z, 160), null, 0, { t: 0, fade: 0 }); P.W = Wb; });
    function step() {
      var f = todo.shift(), tk = performance.now();
      try { withR(P.R, f); } catch (e) { if (window.console) console.warn('arrival prepare', e); prepDrop(P); return false; }
      P.tb.push(Math.round(performance.now() - tk));
      if (!todo.length) P.ok = true;
      return true;
    }
    function pump() { if (P.dead || P.taken || !todo.length) return; if (step() && todo.length) P.timer = setTimeout(pump, ctx.gap == null ? 50 : ctx.gap); }
    // whatever is left, right now (run() was called before the last step)
    P.finish = function () { clearTimeout(P.timer); while (!P.dead && todo.length) step(); return !P.dead && P.ok; };
    P.timer = setTimeout(pump, ctx.delay || 0);
    return P;
  }
  function prepTake(v) {
    var P = PREP; if (!P) return null;
    if (P.dead || P.key !== cityKey(v) || !P.finish()) { prepDrop(P); return null; }
    PREP = null; P.taken = true; clearTimeout(P.timer);
    return P;
  }
  function run(v, ctx) {
    ctx = ctx || {};
    if (LIVE) { try { LIVE.stop(true); } catch (e) {} }
    injectCSS();
    var pre = null; try { pre = prepTake(v); } catch (e) { pre = null; }
    var host = ctx.app || document.getElementById('app') || document.body;
    var root = document.createElement('div'); root.className = 'ar-root'; host.appendChild(root);
    var cv = pre ? pre.cv : document.createElement('canvas'); cv.className = 'ar-cv'; root.appendChild(cv);
    ['t', 'b'].forEach(function (k) { var b = document.createElement('div'); b.className = 'ar-bar ' + k; root.appendChild(b); });
    var fade = document.createElement('div'); fade.className = pre ? 'ar-fade off' : 'ar-fade'; root.appendChild(fade);   // a prepared city is simply there
    var intro = document.createElement('div'); intro.className = 'ar-intro';
    var how = HOW[v.how] || 'NEW TEAM', fromTxt = v.from && v.how === 'traded' ? 'FROM ' + v.from.city + ' ' + v.from.name : '';
    var crest = ''; try { var SPc = window.HR && window.HR.Sprites; crest = SPc && SPc.logo ? imgOf(SPc.logo(v.team)) : ''; } catch (e) { crest = ''; }
    intro.innerHTML = (crest ? '<img class="cr" src="' + crest + '" alt="">' : '') + '<small>' + esc(how) + '</small><b>' + esc(v.team.city + ' ' + v.team.name) + '</b>' + (fromTxt ? '<i>' + esc(fromTxt) + '</i>' : '') + '<div class="ld"><span></span></div>';
    if (!pre) root.appendChild(intro);   // the title card and its bar are only for a city that still has to be built
    var $ld = intro.querySelector('.ld span');
    var skip = document.createElement('button'); skip.className = 'ar-skip'; skip.type = 'button'; skip.textContent = 'SKIP \u203a'; root.appendChild(skip);
    var ui = makeUI(root, v, ctx), words = wordsFor(v, ui);
    var S = { t: 0, last: 0, raf: 0, done: false, shots: null, sets: {}, ok: {}, flat: false, q: 1, ft: 0, fn: 0 };
    var resolveP, P = new Promise(function (res) { resolveP = res; });
    function size() {
      var w = Math.max(64, root.clientWidth || 400), h = Math.max(64, root.clientHeight || 800);
      var pr = Math.min(window.devicePixelRatio || 1, ctx.manual ? 1 : 1.6) * S.q;
      if (R) gfxSize(w, h, pr); return w / h;
    }
    // the shot list
    function plan() {
      var W = S.sets.city, gs = function (k) { return function () { return S.sets[k]; }; };
      var G = { get grade() { return S.sets.gym.grade; } }, F = { get grade() { return S.sets.office.grade; } }, Z = { get grade() { return S.sets.locker.grade; } };
      var cg = gradeFor(W.L, /desert|snow|redrock/.test(v.place.ground) ? { exp: (W.L.exp || 1) * 0.88 } : null);   // bright ground: a touch less exposure
      var list = [
        { k: 'city', sk: 'city', dur: 8.2, pre: function () { W.shadowAt(0, 0, W.R * 1.5); }, cam: function (u, a) { return camCity(W, u, a); }, grade: cg },
        { k: 'fac', sk: 'city', dur: 7.4, pre: function () { W.shadowAt(W.F.x, W.F.z, 160); }, cam: function (u, a) { return camFacility(W, u, a); }, grade: cg },
        { k: 'top', sk: 'gym', dur: 11.0, cut: 1, cam: function (u, a, lt) { var k = clamp((lt - 3.2) / 1.5, 0, 1) + clamp((lt - 5.75) / 1.5, 0, 1); return camGymTop(S.sets.gym, u, k, a); } },
        { k: 'strat', sk: 'gym', dur: 6.4, enter: function () { S.sets.gym.mood(v.strat); }, cam: function (u, a) { return camGymWide(S.sets.gym, u, a); } },
        { k: 'coach', sk: 'office', dur: 7.6, cam: function (u, a) { return camCoach(S.sets.office, u, a); } },
        { k: 'gm', sk: 'office', dur: 7.0, cam: function (u, a) { return camGM(S.sets.office, u, a); } },
        { k: 'sit', sk: 'office', dur: 3.4, hold: 1, cam: function (u, a) { return camGMSit(S.sets.office, u, a); } },
        { k: 'locker', sk: 'locker', dur: 13.4, play: function (lt) { S.sets.locker.play(lt); }, cam: function (u, a) { return camLocker(S.sets.locker, u, a); }, last: 1 }
      ];
      if (!ctx.hold) list = list.filter(function (s) { return !s.hold; });
      // near planes: the city is kilometres deep (water and ground 1.4 m apart must not fight), the rooms are metres
      var at = 0; list.forEach(function (s, i) {
        Object.defineProperty(s, 'set', { get: gs(s.sk) });
        if (s.sk !== 'city') Object.defineProperty(s, 'grade', { get: function () { return S.sets[s.sk].grade; } });
        s.at = at; s.fired = {}; s.camO = s.sk === 'city' ? new (TH().PerspectiveCamera)(50, 1, 1.5, 9000) : new (TH().PerspectiveCamera)(50, 1, 0.05, 400); at += s.dur - (list[i + 1] && !s.cut ? XF : 0);
      });
      S.total = list[list.length - 1].at + list[list.length - 1].dur;
      list.forEach(function (s, i) { if (s.hold) S.holdAt = (list[i + 1] ? list[i + 1].at : s.at + s.dur) - 0.03; });
      return list;
    }
    // is everything the picture at time t needs built and compiled? (the rooms are made while the city plays)
    function readyAt(t) {
      if (!S.shots) return false;
      var i = shotAt(t), nx = S.shots[i + 1];
      if (!S.ok[S.shots[i].sk]) return false;
      return !(nx && t > nx.at - 0.5 && !S.ok[nx.sk]);
    }
    function warm(k) {   // compile a set's shaders off the clock, from each of its shots' first camera
      S.shots.forEach(function (s) { if (s.sk !== k) return; try { camApply(s.camO, s.cam(0, size(), 0), size()); R.rd.compile(s.set.scene, s.camO); } catch (e) {} });
      S.ok[k] = 1;
    }
    function camApply(cam, c, aspect) { cam.position.copy(c.p); cam.lookAt(c.t); cam.fov = c.fov; cam.aspect = aspect; cam.updateProjectionMatrix(); }
    function shotAt(t) { var i = 0; while (i < S.shots.length - 1 && t >= S.shots[i + 1].at) i++; return i; }
    // advance the world to time t (cues, players, balls) and, if asked, draw it
    function frame(t, dt, draw) {
      var aspect = size(), i = shotAt(t), sh = S.shots[i], nx = S.shots[i + 1];
      var lt = t - sh.at, u = clamp(lt / sh.dur, 0, 1);
      if (!sh.entered) { sh.entered = 1; if (sh.enter) sh.enter(); }
      for (var si = 0; si <= i; si++) { var s0 = S.shots[si]; (words[s0.k] || []).forEach(function (q, j) { if (!s0.fired[j] && t - s0.at >= q[0]) { s0.fired[j] = 1; q[1](); } }); }
      if (S.flat) return;
      if (sh.play) sh.play(lt);
      var mixK = (nx && !sh.cut && t > nx.at) ? clamp((t - nx.at) / XF, 0, 1) : 0, B = null;
      camApply(sh.camO, sh.cam(u, aspect, lt), aspect);
      sh.set.update(dt, t, sh.camO);
      var A = { scene: sh.set.scene, cam: sh.camO, grade: sh.grade, pre: function () { if (sh.pre) sh.pre(); if (sh.set.snow) sh.set.snow.follow(sh.camO); } };
      if (mixK > 0) {
        var lt2 = t - nx.at, u2 = clamp(lt2 / nx.dur, 0, 1);
        if (!nx.entered) { nx.entered = 1; if (nx.enter) nx.enter(); }
        camApply(nx.camO, nx.cam(u2, aspect, lt2), aspect);
        if (nx.set !== sh.set) nx.set.update(dt, t, nx.camO);
        if (nx.play) nx.play(lt2);
        B = { scene: nx.set.scene, cam: nx.camO, grade: nx.grade, pre: function () { if (nx.pre) nx.pre(); if (nx.set.snow) nx.set.snow.follow(nx.camO); } };
      }
      if (!draw) return;
      var fadeK = sh.last ? clamp((lt - (sh.dur - 1.6)) / 1.4, 0, 1) : 0;   // the last seconds go to black
      gfxFrame(A, B, mixK, { t: t, fade: fadeK });
    }
    function finish(skipped) {
      if (S.done) return; S.done = true;
      cancelAnimationFrame(S.raf);
      fade.classList.remove('off');
      setTimeout(function () { teardown(); resolveP({ skipped: !!skipped }); }, skipped ? 450 : 300);
    }
    function teardown() {
      window.removeEventListener('resize', onResize);
      try { ['city', 'gym', 'office', 'locker'].forEach(function (k) { var X = S.sets[k]; if (!X) return; (X.actors || []).forEach(function (a) { a.dispose(); }); if (X.scene) disposeTree(X.scene); }); } catch (e) {}
      try { gfxDispose(); } catch (e) {}
      if (root.parentNode) root.remove();
      if (LIVE === api) LIVE = null;
    }
    function onResize() { if (R) size(); }
    skip.addEventListener('click', function (e) { e.stopPropagation(); ui.snd('tap'); finish(true); });
    var api = {
      promise: P,
      stop: function (now) { if (now) { S.done = true; cancelAnimationFrame(S.raf); teardown(); resolveP({ skipped: true }); } else finish(true); },
      // tests: draw the frame at time t (the world is stepped up to it in 1/30 s steps)
      at: function (t) { if (!S.shots) return false; var dt = 1 / 30; while (S.t + dt <= t) { S.t += dt; frame(S.t, dt, false); } frame(t, 0.0001, true); return true; },
      total: function () { return S.total; }, holdAt: function () { return S.holdAt; }, _sets: function () { return S.sets; }, _timing: function () { return S.tb; },
      ready: null
    };
    LIVE = api;
    window.addEventListener('resize', onResize);
    // build (a breath between the sets so the black card stays smooth), then roll
    var L0 = LIGHT[v.place.tod] || LIGHT.afternoon;
    var steps = [
      function () { if (pre) { R = pre.R; size(); return; } if (!gfxInit(cv)) { S.flat = true; root.classList.add('flat'); return; } size(); },
      function () { if (pre) { pre.W.v = v; S.sets.city = pre.W; return; } if (!S.flat) S.sets.city = buildWorld(v); },
      function () { if (S.flat) { S.shots = flatPlan(); return; } S.shots = plan(); warm('city'); }
    ];
    // after the first picture, one of these per frame (the picture holds still while one runs, so nothing jumps)
    var later = [
      function () { S.sets.gym = buildGym(v, L0); }, function () { warm('gym'); },
      function () { S.sets.office = buildOffice(v, L0); }, function () { warm('office'); },
      function () { S.sets.locker = buildLocker(v, L0); }, function () { warm('locker'); }
    ];
    function buildNext() {
      var f = later.shift(); if (!f) return false;
      var tk = performance.now();
      try { f(); } catch (e) { if (window.console) console.warn('arrival build', e); S.broken = true; }
      S.tb = S.tb || []; S.tb.push(Math.round(performance.now() - tk));
      return true;
    }
    function flatPlan() { var list = [['city', 8.2], ['fac', 7.4], ['top', 11], ['strat', 6.4], ['coach', 7.6], ['gm', 7], ['locker', 13.4]], at = 0; S.total = 0; if (ctx.hold) list.splice(6, 0, ['sit', 1.2]); return list.map(function (x) { var s = { k: x[0], dur: x[1], at: at, fired: {}, cut: 1, last: x[0] === 'locker' }; at += x[1]; S.total = at; if (x[0] === 'sit') S.holdAt = at - 0.03; return s; }); }
    // v78 the sit-down: the clock stops at S.holdAt, the room keeps living, and tour.js has the screen until it is done
    function holdStart() {
      S.holding = true; skip.style.display = 'none'; root.classList.add('held');
      var F = S.sets.office, done = function () { if (S.holdDone) return; S.holdDone = true; S.holding = false; skip.style.display = ''; root.classList.remove('held'); if (F && F.gmA) { F.gmA.set('idle', 0); F.gmA.fps = 2; } S.last = performance.now(); };
      var h = { root: root, view: v, flat: !!S.flat, snd: ui.snd, gm: function (pose) { if (F && F.gmA) { F.gmA.set(pose || 'idle', 0); F.gmA.fps = pose === 'talk' ? 5 : pose && pose !== 'idle' ? 3 : 2; } } };
      var p = null; try { p = ctx.hold.run(h); } catch (e) { if (window.console) console.warn('arrival hold', e); }
      if (p && typeof p.then === 'function') p.then(done, done); else done();
    }
    var t0 = performance.now();
    api.ready = new Promise(function (res) {
      var k = 0;
      (function next() {
        if (S.done) return res(false);
        var tk = performance.now(); try { steps[k](); } catch (e) { if (window.console) console.warn('arrival build', e); S.flat = true; root.classList.add('flat'); if (!S.shots) { S.shots = flatPlan(); k = steps.length - 1; } }
        S.tb = S.tb || []; S.tb.push(Math.round(performance.now() - tk));
        k++; try { $ld.style.width = Math.round(k / steps.length * 100) + '%'; } catch (e) {}
        if (k < steps.length) return pre ? next() : setTimeout(next, ctx.manual ? 0 : 16);
        res(true);
      })();
    }).then(function (ok) {
      if (!ok || S.done) return false;
      if (ctx.manual && !S.flat) while (buildNext()) {}
      if (!ctx.manual && !S.flat) { try { frame(0, 0.0001, true); } catch (e) {} }   // the first picture's textures go up behind the card
      if (ctx.music) { try { ctx.music('title'); } catch (e) {} }
      var wait = ctx.manual || pre ? 0 : Math.max(0, 900 - (performance.now() - t0));
      return new Promise(function (res) { setTimeout(function () { intro.classList.add('off'); fade.classList.add('off'); res(true); }, wait); });
    }).then(function (ok) {
      if (!ok || ctx.manual) return ok;
      S.last = performance.now();
      var loop = function (ts) {
        if (S.done) return;
        S.raf = requestAnimationFrame(loop);
        // the clock keeps real time on a slow phone (the sims take small steps, the picture skips); a phone that
        // cannot keep up gets fewer pixels
        var raw = (ts - S.last) / 1000, dt = clamp(raw, 0, 0.25); S.last = ts;
        if (S.hold) { S.hold = false; dt = 1 / 60; raw = 1 / 60; }   // the last frame was a build: do not jump
        if (!S.flat && later.length) { if (buildNext()) S.hold = true; }
        if (S.broken) { finish(false); return; }
        if (!S.flat && !readyAt(S.t + dt)) { if (!later.length) { finish(false); return; } S.last = performance.now(); return; }
        S.ft += raw; S.fn++;
        if (S.fn >= 24) { if (S.ft / S.fn > 0.045 && S.q > 0.55) { S.q = Math.max(0.55, S.q * 0.8); size(); } S.ft = 0; S.fn = 0; }
        try {
          var n = Math.ceil(dt / 0.05), sub = dt / Math.max(1, n);
          if (S.holdAt != null && !S.holdDone && S.t + dt >= S.holdAt) {
            if (!S.holding) { for (var hk = 1; hk < n; hk++) { if (S.t + sub * hk < S.holdAt) frame(S.t + sub * hk, sub, false); } S.t = S.holdAt; holdStart(); }
            frame(S.t, dt, true); return;
          }
          for (var k = 1; k < n; k++) frame(S.t + sub * k, sub, false);
          S.t += dt;
          if (S.t >= S.total) { finish(false); return; }
          frame(S.t, sub, true);
        } catch (e) { if (window.console) console.warn('arrival frame', e); finish(false); }
      };
      S.raf = requestAnimationFrame(loop);
      return true;
    });
    return api;
  }
  // ------------------------------------------------------------------ v40 (Shine): THE KEYS. Buying a home at Skyline Estates
  // plays its own cinematic, made like the welcome to a new city and drawn by the same renderer: the estate from the air,
  // the walk up to the front door, the realtor hands over the keys, the first steps inside, and the lights coming on.
  // Six homes (homes.js), each its own place and light:
  //   1 The Cornerstone      a craftsman on a tree-lined street at golden hour, a hoop over the garage
  //   2 Glasshouse Heights   glass and concrete on a hill at sunset, the city lights in the valley below
  //   3 Ivory Gate Manor     a white stone manor, a portico of columns, a fountain in a round drive
  //   4 Villa Marbella       a clifftop villa, terracotta roofs and palms, an infinity pool over the sea at sunset
  //   5 Crown Hill Estate    gates that open, a cypress drive, a full court in your team's colours, tennis, fireworks
  //   6 The Pinnacle         a domed palace on a headland at night: helipad and helicopter, terraced pools, a glass
  //                          arena, a yacht in the bay, the biggest fireworks
  // HR.Arrival.homeView(st, home)  -> what it shows (home: HR.Homes.get(id))
  // HR.Arrival.runHome(v, ctx)     -> { promise, ready, stop, at(t), total() }  ctx: { app, Snd, music, manual }
  // All names here start with hm so nothing collides with the rest of the file.
  var HM_GOLD = { primary: '#c99a3a', secondary: '#f4dfa8' };
  function homeView(st, home) {
    if (!home || !st || !st.player) return null;
    var P = st.player, S = isBrowser ? window.HR.Sim : null, t = null;
    try { t = S && S.team ? S.team(st, P.teamId) : null; } catch (e) { t = null; }
    if (!t && st.league && st.league.teams) t = st.league.teams.filter(function (x) { return x.id === P.teamId; })[0] || null;
    var team = t ? { id: t.id, city: t.city, name: t.name, primary: t.primary, secondary: t.secondary } : { id: '', city: 'THE CITY', name: '', primary: '#2f7bff', secondary: '#ffffff' };
    var look = Object.assign({}, P.look || {}); if (!look.casual) look.casual = true;   // off the court: his own clothes
    return {
      home: home, tier: home.tier, team: { primary: HM_GOLD.primary, secondary: HM_GOLD.secondary }, club: team,
      me: { name: P.name, last: String(P.name || '').split(' ').pop(), number: P.number, look: look, kit: { primary: team.primary, secondary: team.secondary, number: P.number } },
      city: team.city || 'THE CITY'
    };
  }
  var HM_FX = 1.0;
  var HM_CSS = [
    '.ar-intro.hm{background:radial-gradient(110% 70% at 50% 42%,#3a2c14 0%,#07060f 78%)}',
    '.ar-intro.hm .ph{width:min(78vw,320px);aspect-ratio:16/9;border-radius:6px;box-shadow:0 14px 40px rgba(0,0,0,.6),0 0 0 1px rgba(244,223,168,.35);image-rendering:pixelated;margin-bottom:10px;animation:arCr 1.6s ease-in-out infinite alternate}',
    '.ar-intro.hm small{color:#f4dfa8}',
    '.ar-intro.hm .sold{display:inline-block;margin-top:4px;font:italic 800 18px/1 var(--bc);letter-spacing:3px;padding:6px 12px 5px;background:#c8352a;color:#fff;transform:rotate(-3deg);box-shadow:0 4px 14px rgba(0,0,0,.4)}',
    '.ar-root.hm .ar-title .h{font-size:clamp(38px,11.5vw,58px)}',
    '.ar-root.hm .ar-say .l{font-size:clamp(26px,8vw,38px)}',
    '.ar-root.hm .ar-end{top:23%}'
  ].join('\n');
  function hmCSS() { injectCSS(); if (document.getElementById('hm-css')) return; var s = document.createElement('style'); s.id = 'hm-css'; s.textContent = HM_CSS; document.head.appendChild(s); }

  // ------------------------------------------------------------------ small builders
  function hmV(a) { return new (TH().Vector3)(a[0], a[1], a[2]); }
  function hmBox(w, h, d, m, x, y, z, parent, ry) { var b = mesh(boxG(w, h, d), m, x, y, z, parent); if (ry) b.rotation.y = ry; return b; }
  function hmCyl(r0, r1, h, seg, m, x, y, z, parent) { var g = new (TH().CylinderGeometry)(r0, r1, h, seg || 14); g.translate(0, h / 2, 0); return mesh(g, m, x, y, z, parent); }
  // a hip roof (or a pyramid when it is square): w along x, d along z, h tall, standing on y = 0
  function hmHipG(w, d, h) {
    var T = TH(), swap = d > w, W = swap ? d : w, D = swap ? w : d, rx = Math.max(0, W / 2 - D / 2), a = W / 2, b = D / 2;
    var v = [-a, 0, b, a, 0, b, rx, h, 0, -a, 0, b, rx, h, 0, -rx, h, 0,
      a, 0, -b, -a, 0, -b, -rx, h, 0, a, 0, -b, -rx, h, 0, rx, h, 0,
      a, 0, b, a, 0, -b, rx, h, 0, -a, 0, -b, -a, 0, b, -rx, h, 0];
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    if (swap) g.rotateY(Math.PI / 2);
    return g;
  }
  function hmHip(w, d, h, m, x, y, z, parent) { return mesh(hmHipG(w, d, h), m, x, y, z, parent); }
  // a gable roof: ridge along x (or along z with alongZ)
  function hmGable(w, d, h, m, x, y, z, parent, alongZ) { var g = prismG(); g.scale(alongZ ? d : w, h, alongZ ? w : d); if (alongZ) g.rotateY(Math.PI / 2); return mesh(g, m, x, y, z, parent); }
  // a window: a plane with the shared lit-window material, its UVs repeated so the panes stay pane-sized
  function hmWin(E, w, h, x, y, z, ry, parent, cols, rows, mat) {
    var T = TH(), g = new T.PlaneGeometry(w, h), uv = g.attributes.uv, nx = cols || Math.max(1, Math.round(w / 1.1)), ny = rows || Math.max(1, Math.round(h / 1.6));
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * nx, uv.getY(i) * ny);
    var m = new T.Mesh(g, mat || E.winM); m.position.set(x, y + h / 2, z); m.rotation.y = ry || 0; (parent || E.root).add(m); return m;
  }
  // a row of windows along a facade that faces +z (or another way with ry): n windows, centred on cx
  function hmWinRow(E, n, cx, y, z, w, h, gap, ry, parent, mat) { for (var i = 0; i < n; i++) { var o = (i - (n - 1) / 2) * (w + gap); hmWin(E, w, h, cx + (ry ? 0 : o), y, z + (ry ? -o * Math.sign(ry) : 0), ry, parent, 1, Math.max(1, Math.round(h / 1.3)), mat); } }
  function hmWinTex(kind) {
    // map: the frame and the glass (reflects a little sky); emissive: only the glass
    var a = mk(64, 128), b = mk(64, 128), g = a.getContext('2d'), e = b.getContext('2d');
    var fr = kind === 'dark' ? '#22262c' : kind === 'gold' ? '#e8dcc0' : '#f4f2ec';
    g.fillStyle = fr; g.fillRect(0, 0, 64, 128);
    var gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#9ab4cc'); gr.addColorStop(0.5, '#4a5e74'); gr.addColorStop(1, '#2a3646'); g.fillStyle = gr;
    e.fillStyle = '#000'; e.fillRect(0, 0, 64, 128);
    var t = kind === 'dark' ? 2 : 5, mul = kind === 'dark' ? 2 : 4;
    g.fillRect(t, t, 64 - 2 * t, 128 - 2 * t);
    var eg = e.createLinearGradient(0, 0, 0, 128); eg.addColorStop(0, '#d8b880'); eg.addColorStop(0.55, '#ffe0a8'); eg.addColorStop(1, '#ffefcc'); e.fillStyle = eg; e.fillRect(t, t, 64 - 2 * t, 128 - 2 * t);
    g.fillStyle = fr; e.fillStyle = '#000';
    if (kind !== 'dark') { g.fillRect(31, 0, 2, 128); e.fillRect(31, 0, 2, 128); g.fillRect(0, 62, 64, mul); e.fillRect(0, 62, 64, mul); }
    else { g.fillRect(0, 0, 64, 2); e.fillRect(0, 0, 64, 2); }
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(12, t); g.lineTo(26, t); g.lineTo(t, 60); g.lineTo(t, 36); g.fill();
    return { map: cvTex(a, [1, 1]), em: cvTex(b, [1, 1]) };
  }
  function hmWinMat(kind, base) {
    var tx = hmWinTex(kind);
    var m = std({ map: tx.map, emissive: '#ffcf8e', emissiveMap: tx.em, emissiveIntensity: base, roughness: 0.25, metalness: 0.1 });
    m.userData.base = base; return m;
  }
  // a path or a drive: a flat slab a hair over the ground
  function hmSlab(w, d, m, x, z, y, parent, ry) { var T = TH(), p = new T.Mesh(new T.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; if (ry) p.rotation.z = ry; p.position.set(x, (y || 0) + 0.02, z); p.receiveShadow = true; parent.add(p); return p; }
  function hmNoiseTex(base, amt, n, size, lines) {
    var c = mk(size || 256, size || 256), g = c.getContext('2d'), r = rng(hash(base + amt + n)), S = size || 256;
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (var i = 0; i < n; i++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (r() * amt) + ')'; g.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3); }
    if (lines) { g.fillStyle = 'rgba(0,0,0,0.16)'; for (var k = 0; k < S; k += S / lines) { g.fillRect(k, 0, 1, S); g.fillRect(0, k, S, 1); } }
    return c;
  }
  function hmMat(base, amt, rep, o) { var t = cvTex(hmNoiseTex(base, amt, 2400, 256, o && o.lines), rep || [1, 1]); return std(Object.assign({ map: t, roughness: 0.9 }, o && o.m || {})); }
  function hmLamp(E, x, y, z, parent, size, colr) {   // a lamp: the post is drawn by the caller, this is the light (fades in with the lights)
    var s = glowSprite(colr || '#ffd9a0', size || 2.2, 0.0, parent || E.root, x, y, z); E.lamps.push(s); return s;
  }
  function hmPost(E, x, z, h, parent, dark) {
    var m = E.postM; hmCyl(0.06, 0.08, h, 6, m, x, 0, z, parent || E.root);
    var head = hmBox(0.32, 0.36, 0.32, E.lampM, x, h, z, parent || E.root); head.castShadow = false;
    hmLamp(E, x, h + 0.18, z, parent, 2.4);
  }
  function hmTrees(E, kind, list, colors) {
    var r = rng(hash(kind + list.length));
    var l = list.map(function (p) { var s = p[2] || (0.8 + r() * 0.5); return { x: p[0], y: p[3] != null ? p[3] : (E.land ? E.land(p[0], p[1]) : 0), z: p[1], sx: s, sy: s * (0.9 + r() * 0.25), sz: s, ry: r() * 6.28, col: colors ? colors[Math.floor(r() * colors.length)] : null }; });
    var m = inst(HM_TREE[kind] ? HM_TREE[kind]() : treeGeo(kind), lam({ vertexColors: true }), l); if (m) E.root.add(m); return m;
  }
  function hmBush(E, x, z, s, colr, parent) { var T = TH(), m = mesh(new T.IcosahedronGeometry(s, 1), E.bushM || lam({ color: colr || '#3f6e30' }), x, s * 0.55, z, parent || E.root); m.scale.y = 0.8; return m; }
  function hmHedge(E, w, d, h, x, z, parent) { return hmBox(w, h, d, E.hedgeM, x, 0, z, parent || E.root); }
  function hmColumn(x, z, h, r, m, parent, cap) {
    hmBox(r * 2.6, 0.3, r * 2.6, cap || m, x, 0, z, parent); hmCyl(r, r * 1.08, h - 0.6, 16, m, x, 0.3, z, parent); hmBox(r * 2.6, 0.3, r * 2.6, cap || m, x, h - 0.3, z, parent);
  }
  function hmStairs(parent, m, x, z, w, n, rise, run, dir, y0) {   // dir: +1 the steps climb toward -z (into the house), -1 toward +z
    for (var i = 0; i < n; i++) hmBox(w, rise * (i + 1), run, m, x, y0 || 0, z - dir * (i * run + run / 2) + dir * 0, parent).castShadow = false;
  }
  function hmPool(E, w, d, x, z, y, parent) {
    var T = TH(), c = mk(256, 256), g = c.getContext('2d');
    var pg = g.createRadialGradient(128, 128, 10, 128, 128, 190); pg.addColorStop(0, '#2ab8dc'); pg.addColorStop(1, '#1688b8'); g.fillStyle = pg; g.fillRect(0, 0, 256, 256);
    var r = rng(77); g.strokeStyle = 'rgba(200,250,255,0.3)'; g.lineWidth = 1.5;
    for (var i = 0; i < 40; i++) { g.beginPath(); var x0 = r() * 256, y0 = r() * 256; g.moveTo(x0, y0); g.bezierCurveTo(x0 + 20, y0 + r() * 20 - 10, x0 + 30, y0 + r() * 20 - 10, x0 + 50, y0 + r() * 20 - 10); g.stroke(); }
    var t = cvTex(c, [Math.max(1, w / 4), Math.max(1, d / 4)]);
    var m = std({ map: t, color: '#b8e8f4', emissive: '#0a6a8a', emissiveMap: t, emissiveIntensity: 0.38, roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0.94 });
    var p = new T.Mesh(new T.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, (y || 0) + 0.03, z); (parent || E.root).add(p);
    E.pools.push(t);
    // the coping and the walls
    var cp = E.copeM || std({ color: '#e8e2d6', roughness: 0.8 });
    hmBox(w + 0.8, 0.12, 0.4, cp, x, (y || 0), z - d / 2 - 0.2, parent || E.root); hmBox(w + 0.8, 0.12, 0.4, cp, x, (y || 0), z + d / 2 + 0.2, parent || E.root);
    hmBox(0.4, 0.12, d, cp, x - w / 2 - 0.2, (y || 0), z, parent || E.root); hmBox(0.4, 0.12, d, cp, x + w / 2 + 0.2, (y || 0), z, parent || E.root);
    var gl = glowSprite('#40d0ff', Math.max(w, d) * 1.1, 0.0, parent || E.root, x, (y || 0) + 0.3, z); E.poolGlow.push(gl);
    return p;
  }
  function hmFountain(E, x, z, s, parent) {
    var T = TH(), st = E.stoneM, p = parent || E.root;
    hmCyl(3.2 * s, 3.4 * s, 0.6 * s, 28, st, x, 0, z, p);
    var w = new T.Mesh(new T.CircleGeometry(3.0 * s, 28), std({ color: '#3ab0d8', emissive: '#0a5a7a', emissiveIntensity: 0.5, roughness: 0.05 })); w.rotation.x = -Math.PI / 2; w.position.set(x, 0.55 * s, z); p.add(w);
    hmCyl(0.35 * s, 0.5 * s, 1.8 * s, 12, st, x, 0, z, p); hmCyl(1.3 * s, 0.4 * s, 0.35 * s, 18, st, x, 1.8 * s, z, p); hmCyl(0.2 * s, 0.25 * s, 0.9 * s, 10, st, x, 2.1 * s, z, p); hmCyl(0.6 * s, 0.2 * s, 0.2 * s, 14, st, x, 3.0 * s, z, p);
    // the spray: droplets thrown up and out, falling back into the basin
    var n = 260, pts = new Float32Array(n * 3), cols = [], seeds = [];
    for (var i = 0; i < n; i++) { cols.push(0.75, 0.9, 1.0); seeds.push(Math.random(), Math.random(), Math.random()); }
    var pc = pointCloud(Array.prototype.slice.call(pts), cols, 0.22 * s, { op: 0.85, fog: true }); p.add(pc);
    E.sprays.push({ pc: pc, x: x, z: z, s: s, seeds: seeds, n: n });
    return pc;
  }
  function hmSprayUpd(sp, t) {
    var a = sp.pc.geometry.attributes.position, s = sp.s;
    for (var i = 0; i < sp.n; i++) {
      var k = sp.seeds[i * 3], ang = sp.seeds[i * 3 + 1] * 6.283, top = i % 3 === 0, life = top ? 1.1 : 0.9, u = ((t / life) + k) % 1;
      var r0 = top ? 0.1 : 0.9, sp0 = top ? 0.35 : 1.3, vy = top ? 4.4 : 1.6, y0 = top ? 3.4 : 2.0;
      var rr = (r0 + sp0 * u) * s, y = (y0 + vy * u * life - 4.9 * u * u * life * life) * s;
      a.setXYZ(i, sp.x + Math.cos(ang) * rr, Math.max(0.6 * s, y), sp.z + Math.sin(ang) * rr);
    }
    a.needsUpdate = true;
  }
  // fireworks: bursts of glowing points over the estate (the last shot of the two biggest homes)
  function hmFireworks(E, n, spot, span) {
    var T = TH(), r = rng(hash('fw' + n)), PAL = [[1, 0.82, 0.25], [1, 0.35, 0.6], [0.4, 0.8, 1], [0.6, 1, 0.5], [1, 1, 1], [1, 0.5, 0.2]];
    for (var b = 0; b < n; b++) {
      var m = 90, c = PAL[b % PAL.length], pts = [], cols = [], dirs = [];
      for (var i = 0; i < m; i++) {
        var u = r() * 2 - 1, th = r() * 6.283, s = Math.sqrt(1 - u * u); dirs.push(s * Math.cos(th), u, s * Math.sin(th));
        pts.push(0, -9999, 0); var w = 0.75 + r() * 0.25; cols.push(c[0] * w, c[1] * w, c[2] * w);
      }
      var pc = pointCloud(pts, cols, 2.2 * (span / 60), { op: 1 }); E.root.add(pc);
      E.fw.push({ pc: pc, dirs: dirs, m: m, at: 1.2 + b * 0.55 + r() * 0.4, x: spot[0] + (r() - 0.5) * span, y: spot[1] + r() * span * 0.35, z: spot[2] + (r() - 0.5) * span * 0.5, sp: span * (0.18 + r() * 0.08), on: false });
    }
  }
  function hmFwUpd(E, lt) {
    E.fw.forEach(function (f) {
      var a = lt - f.at, pos = f.pc.geometry.attributes.position;
      if (a < 0 || a > 2.6 || !E.fwOn) { if (f.on) { f.pc.visible = false; f.on = false; } return; }
      f.pc.visible = true; f.on = true;
      var k = 1 - Math.exp(-a * 2.2), drop = a * a * 1.6;
      for (var i = 0; i < f.m; i++) pos.setXYZ(i, f.x + f.dirs[i * 3] * f.sp * k, f.y + f.dirs[i * 3 + 1] * f.sp * k - drop, f.z + f.dirs[i * 3 + 2] * f.sp * k);
      pos.needsUpdate = true; f.pc.material.opacity = clamp(1.25 - a / 2.2, 0, 1);
    });
  }
  // the ground: a big grid, dense near the house, shaped by the home's land(x, z) and coloured by height and slope
  function hmGround(E, land, colors, size) {
    var T = TH(), N = 150, half = (size || 3200) / 2, pos = [], cl = [], idx = [];
    var wq = function (u) { return half * (0.2 * u + 0.8 * u * u * u); };
    var c1 = col(colors.grass), c2 = col(colors.grass2 || colors.grass), c3 = col(colors.rock || '#7a6a5a'), c4 = col(colors.sand || '#d8c8a0'), cc = new T.Color();
    for (var j = 0; j <= N; j++) for (var i = 0; i <= N; i++) {
      var x = wq(i / N * 2 - 1), z = wq(j / N * 2 - 1), y = land(x, z);
      pos.push(x, y, z);
      var sl = Math.abs(land(x + 1.5, z) - y) + Math.abs(land(x, z + 1.5) - y), nz = fbm(x * 0.02, z * 0.02, 3);
      cc.copy(c1).lerp(c2, clamp(0.5 + nz * 1.2, 0, 1));
      if (colors.sand && E.seaY != null && y < E.seaY + 2.5 && y > E.seaY - 3) cc.lerp(c4, 0.85);
      cc.lerp(c3, clamp((sl - 0.9) * 0.7, 0, 1));
      cl.push(cc.r, cc.g, cc.b);
    }
    for (var jj = 0; jj < N; jj++) for (var ii = 0; ii < N; ii++) { var a = jj * (N + 1) + ii, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals();
    var m = new T.Mesh(g, lam({ vertexColors: true })); m.receiveShadow = true; E.root.add(m); return m;
  }
  function hmSS(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  // a car, parked: body, cabin, glass, wheels
  function hmCar(parent, x, z, ry, colr) {
    var T = TH(), g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry || 0; parent.add(g);
    var body = std({ color: colr, roughness: 0.25, metalness: 0.6 }), dark = std({ color: '#141418', roughness: 0.4 }), glass = std({ color: '#1a2230', roughness: 0.1, metalness: 0.5 });
    hmBox(1.9, 0.62, 4.6, body, 0, 0.32, 0, g); hmBox(1.62, 0.5, 2.3, glass, 0, 0.94, -0.25, g); hmBox(1.5, 0.08, 2.0, body, 0, 1.43, -0.25, g);
    [[-0.9, 1.4], [0.9, 1.4], [-0.9, -1.45], [0.9, -1.45]].forEach(function (w) { var c = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.26, 14), dark); c.rotation.z = Math.PI / 2; c.position.set(w[0], 0.36, w[1]); g.add(c); });
    var hl = new T.MeshBasicMaterial({ color: 0xfff4dc }); [-0.62, 0.62].forEach(function (s) { var l = new T.Mesh(new T.BoxGeometry(0.36, 0.1, 0.04), hl); l.position.set(s, 0.7, 2.31); g.add(l); });
    return g;
  }

  // ------------------------------------------------------------------ the six homes (outside)
  // Each returns where the front door is, the path to it, where the realtor stands and the two camera moves it wants.
  // The house faces +z. Air and end moves: [from, to, look from, look to, fov (or width to fit)].
  var HM_HOME = {};
  HM_HOME[1] = function (E, v) {   // THE CORNERSTONE: a craftsman on a tree-lined street
    var root = E.root, r = rng(11);
    var siding = surfMat('clap', { c: '#5d7f9c' }, [4, 2]), trim = std({ color: '#f4f1ea', roughness: 0.7 }), roofM = surfMat('shingle', { c: '#5a4038' }, [6, 3]);
    var brick = surfMat('brick', { c: '#8a4a38' }, [2, 1]);
    // the house: two storeys, gable along x, a porch across the front
    wallBox(12, 6, 9, 'clap', { c: '#5d7f9c' }, 3, root, 0, 0, -4.5);
    hmBox(12.3, 0.25, 9.3, trim, 0, 2.95, -4.5, root);
    hmGable(13.2, 10.2, 3.3, roofM, 0, 6, -4.5, root);
    hmBox(0.9, 2.6, 0.9, brick, -4.6, 6.0, -6.5, root);   // the chimney
    hmBox(12.6, 0.35, 2.8, trim, 0, 0, 1.4, root);       // the porch floor
    hmBox(12.8, 0.25, 3.0, roofM, 0, 2.9, 1.45, root);   // the porch roof
    [-6.0, -4.0, 1.0, 3.5, 6.0].forEach(function (px) { hmBox(0.2, 2.6, 0.2, trim, px, 0.35, 2.6, root); });
    for (var rl = 0; rl < 44; rl++) { var rx = -6.2 + rl * 0.29; if (Math.abs(rx + 1.5) < 2.4) continue; hmBox(0.05, 0.8, 0.05, trim, rx, 0.35, 2.7, root).castShadow = false; }
    hmBox(3.4, 0.08, 0.12, trim, -5.2, 1.15, 2.7, root); hmBox(5.4, 0.08, 0.12, trim, 3.6, 1.15, 2.7, root);
    hmStairs(root, trim, -1.5, 4.0, 2.0, 2, 0.17, 0.4, 1, 0);
    var door = hmBox(1.1, 2.2, 0.1, std({ color: '#7a2e22', roughness: 0.6 }), -1.5, 0.35, 0.02, root); E.doorM = door;
    hmWinRow(E, 2, 2.6, 0.9, 0.03, 1.2, 1.5, 1.2); hmWin(E, 1.2, 1.5, -4.2, 0.9, 0.03);
    hmWinRow(E, 4, 0, 3.6, 0.03, 1.2, 1.5, 1.5);
    // the garage, its gable along z, a hoop over the door
    wallBox(6, 3.4, 7.5, 'clap', { c: '#5d7f9c' }, 3, root, 9.2, 0, -3.75);
    hmGable(6.8, 8.2, 2.0, roofM, 9.2, 3.4, -3.75, root, true);
    var gd = cvm(5, 2.6, 40, function (g) { g.fillStyle = '#f2efe8'; g.fillRect(0, 0, 5, 2.6); g.fillStyle = 'rgba(0,0,0,0.12)'; for (var y = 0.5; y < 2.6; y += 0.52) g.fillRect(0, y, 5, 0.04); for (var x = 0; x < 5; x += 1.25) g.fillRect(x, 0, 0.03, 2.6); g.fillStyle = '#9ab4cc'; for (var w = 0; w < 4; w++) g.fillRect(0.2 + w * 1.25, 0.2, 0.85, 0.25); });
    var gdm = new (TH().Mesh)(new (TH().PlaneGeometry)(5, 2.6), std({ map: cvTex(gd) })); gdm.position.set(9.2, 1.3, 0.02); root.add(gdm);
    hmBox(1.4, 0.9, 0.06, trim, 9.2, 2.75, 0.06, root); var rim = new (TH().Mesh)(new (TH().TorusGeometry)(0.23, 0.02, 6, 20), std({ color: '#ff5a1e' })); rim.rotation.x = Math.PI / 2; rim.position.set(9.2, 3.0, 0.32); root.add(rim);
    // the lot: the drive, the path, a white picket fence, bushes, the mailbox with your name
    var conc = hmMat('#c8c4bc', 0.08, [2, 6], { lines: 4 });
    hmSlab(5.4, 14.6, conc, 9.2, 7.3, 0, root); hmSlab(1.6, 9.5, conc, -1.5, 9.0, 0, root);
    hmStairs(root, conc, -1.5, 4.0, 1.6, 1, 0.08, 0.3, 1, 0);
    for (var f = 0; f < 30; f++) { var fx = -14 + f * 0.36; if (fx > -2.4 && fx < -0.6) continue; hmBox(0.08, 0.9, 0.04, trim, fx, 0, 14.2, root).castShadow = false; }
    hmBox(10.5, 0.07, 0.04, trim, -8.8, 0.6, 14.24, root); hmBox(10.5, 0.07, 0.04, trim, -8.8, 0.25, 14.24, root);
    [-5.6, -4.4, 4.4, 5.6].forEach(function (x) { hmBush(E, x, 3.4, 0.7); });
    hmCyl(0.05, 0.05, 1.1, 6, E.postM, 6.0, 0, 14.4, root); hmBox(0.3, 0.3, 0.55, std({ color: '#1a2230' }), 6.0, 1.05, 14.4, root);
    // the street: sidewalks, the road, the curb, street lamps; neighbours' houses either side and across
    var asph = hmMat('#3a3c42', 0.12, [30, 2]), walk = hmMat('#cfcbc2', 0.06, [60, 1], { lines: 6 });
    hmSlab(240, 2.2, walk, 0, 15.6, 0, root); hmSlab(240, 8, asph, 0, 20.8, -0.02, root); hmSlab(240, 2.2, walk, 0, 26.0, 0, root);
    var dash = std({ color: '#e8d070', roughness: 0.8 }); for (var d = -110; d < 110; d += 6) hmSlab(2.4, 0.15, dash, d, 20.8, 0.01, root);
    [-36, -12, 12, 36].forEach(function (x) { hmPost(E, x, 15.0, 4.2); });
    var neigh = [['#c8b48a', -26, 0, 0], ['#8aa07a', 28, 0, 0], ['#b8786a', -50, 0, 0], ['#d8d0c4', 52, 0, 0], ['#7a8aa8', -14, 40, Math.PI], ['#c8b48a', 14, 40, Math.PI], ['#a88a6a', 40, 40, Math.PI], ['#8a9aa0', -40, 40, Math.PI]];
    neigh.forEach(function (n, i) {
      var g = new (TH().Group)(); g.position.set(n[1], 0, n[2]); g.rotation.y = n[3]; root.add(g);
      var w = 10 + (i % 3), h = i % 2 ? 5.6 : 3.4;
      wallBox(w, h, 8, 'clap', { c: n[0] }, 3, g, 0, 0, -4);
      hmGable(w + 1, 9.2, 2.8, roofM, 0, h, -4, g);
      hmWinRow(E, 3, 0, 0.9, 0.03, 1.1, 1.4, 1.6, 0, g); if (h > 4) hmWinRow(E, 3, 0, 3.4, 0.03, 1.1, 1.3, 1.6, 0, g);
      hmBox(1.0, 2.1, 0.1, trim, w * 0.3, 0, 0.03, g);
      hmSlab(1.4, 14, conc, w * 0.3, 7, 0, g);
    });
    // trees: oaks on the lawns, a row along the street
    var oaks = [[-13, 10, 1.1], [-15, -6, 1.2], [16, 9, 1.0], [-6, -15, 1.3], [8, -16, 1.2], [20, -10, 1.1], [-22, 10, 0.9], [35, 8, 1.0], [-38, 7, 1.1]];
    for (var s = -100; s <= 100; s += 16) if (Math.abs(s) > 18) oaks.push([s + r() * 4, 28.6, 0.8 + r() * 0.3]);
    for (var b = 0; b < 60; b++) { var a = r() * 6.28, dd = 70 + r() * 160; oaks.push([Math.cos(a) * dd, Math.sin(a) * dd - 20, 0.9 + r() * 0.6]); }
    hmTrees(E, 'oak', oaks, ['#3e6a2a', '#365e26', '#4a7230', '#56702c']);
    E.door = { x: -1.5, y: 0.35, z: 0.4 }; E.walk = { x: -1.5, z0: 13.5, z1: 1.9, yAt: function (z) { return z < 4.4 ? 0.35 * hmSS(4.6, 3.0, z) : 0; } };
    E.rep = { x: -0.2, z: 1.2 };
    E.air = [[34, 22, 48], [13, 6.5, 21], [0, 2, 0], [0.5, 3.2, -2], 26];
    E.end = [[-4, 1.7, 22], [-14, 7, 40], [0, 5.5, 0], [1, 6.5, -2], 34];
    E.R = 30;
  };
  HM_HOME[2] = function (E, v) {   // GLASSHOUSE HEIGHTS: on a hill above the city at sunset
    var root = E.root, r = rng(22);
    var conc = surfMat('concrete', { c: '#e6e2da' }, [3, 1]), white = std({ color: '#f2f0ea', roughness: 0.6 }), dark = std({ color: '#2a2a2e', roughness: 0.5 }), wood = surfMat('timber', { c: '#8a5a38' }, [3, 1]);
    var glass = hmWinMat('dark', E.L.lights * 0.9 + 0.35); E.wins.push(glass);
    // the lower box, the upper box cantilevered out over the deck
    wallBox(18, 3.6, 10, 'concrete', { c: '#e6e2da' }, 4, root, -1, 0, -5);
    hmWin(E, 13, 3.0, -2.6, 0.3, 0.03, 0, root, 8, 1, glass);
    hmBox(4.4, 3.4, 0.25, wood, 6.4, 0.1, 0.08, root);
    hmBox(1.4, 3.0, 0.12, std({ color: '#5a3a24', roughness: 0.5 }), -9.4, 0, 0.06, root); hmBox(0.06, 1.2, 0.08, dark, -8.9, 0.9, 0.14, root);
    hmBox(19, 0.35, 11, white, -1, 3.6, -5, root);
    wallBox(18, 3.4, 9, 'concrete', { c: '#f2f0ea' }, 4, root, 5, 3.95, -5.5);
    hmWin(E, 17, 2.8, 5, 4.25, -0.97, 0, root, 10, 1, glass);
    hmWin(E, 8, 2.8, 14.03, 4.25, -5.5, Math.PI / 2, root, 5, 1, glass);
    hmBox(18.8, 0.3, 9.8, dark, 5, 7.35, -5.5, root);
    hmBox(0.3, 3.6, 0.3, dark, 13.8, 0, -1.2, root);
    // the deck, the pool, loungers
    var deck = surfMat('timber', { c: '#9a6a44' }, [8, 4]);
    hmBox(30, 0.2, 10, deck, 1, -0.2, 5, root).castShadow = false;
    hmPool(E, 16, 4.4, 4, 5.6, 0.0);
    for (var l = 0; l < 4; l++) { hmBox(0.8, 0.35, 2.0, white, -5.5 + l * 1.4, 0, 9.0, root); }
    // the drive from the left, the path, glass railing
    var pav = hmMat('#b8b2a8', 0.07, [3, 10], { lines: 8 });
    hmSlab(5, 26, pav, -16, 10, 0, root); hmSlab(8, 5, pav, -11, 2.5, 0, root);
    var rail = std({ color: '#a8c8d8', roughness: 0.05, transparent: true, opacity: 0.3 }); hmBox(30, 1.0, 0.06, rail, 1, 0, 10.0, root);
    E.root.add(hmCar(root, -16, 6, 0.1, '#1a1a1e'));
    [-12, -9.5, 13, 16].forEach(function (x) { hmPost(E, x, 9.6, 0.7); });
    // the land: the hilltop, the drop to the valley, the city
    var city = [], cc = [], bl = [];
    for (var i = 0; i < 1600; i++) {
      var x = (r() - 0.5) * 2400 * (0.5 + r() * 0.5), z = -520 - Math.pow(r(), 0.8) * 1100, y = E.land(x, z) + 0.5, core = Math.exp(-Math.pow(x / 500, 2) - Math.pow((z + 900) / 400, 2));
      city.push(x, y + r() * (4 + core * 60), z); var warm = r() < 0.72; cc.push(warm ? 1 : 0.9, warm ? 0.78 : 0.95, warm ? 0.5 : 1);
      if (i % 3 === 0) bl.push({ x: x, y: y - 1, z: z, w: 10 + r() * 20, h: 6 + r() * 10 + core * (40 + r() * 120), d: 10 + r() * 20 });
    }
    var pc = pointCloud(city, cc, 4, { op: 1 }); root.add(pc); E.cityLights = pc;
    var bm = inst(new (TH().BoxGeometry)(1, 1, 1).translate(0, 0.5, 0), lam({ color: '#2a2438' }), bl.map(function (b) { return { x: b.x, y: b.y, z: b.z, sx: b.w, sy: b.h, sz: b.d }; })); if (bm) { bm.castShadow = false; bm.receiveShadow = false; root.add(bm); }
    hmTrees(E, 'cypress', [[-22, 4, 0.5], [-21, -6, 0.55], [18, -12, 0.6], [22, 2, 0.5], [-26, 14, 0.5], [24, -4, 0.55]]);
    var scrub = []; for (var s = 0; s < 70; s++) { var a = r() * 6.28, dd = 30 + r() * 80; var sx = Math.cos(a) * dd, sz = Math.sin(a) * dd * 0.6 + 6; if (sz < -24) continue; scrub.push([sx, sz, 0.35 + r() * 0.3, E.land(sx, sz)]); }
    hmTrees(E, 'juniper', scrub);
    E.door = { x: -9.5, y: 0, z: 0.4 }; E.walk = { x: -10.5, z0: 13, z1: 1.6 };
    E.rep = { x: -9.1, z: 1.0 };
    E.air = [[34, 22, 52], [14, 7, 24], [-2, 2, -4], [0, 3, -8], 40];
    E.end = [[-10, 1.6, 15], [-28, 9, 34], [-2, 3, -4], [4, 0, -60], 46];
    E.R = 34;
  };
  // 3..6 are built from the kit in 13-estates.js (v41)
  // the land each home sits on (metres; the house sits on y = 0 near the origin)
  var HM_LAND = {
    1: function (x, z) { var d = Math.hypot(x, z - 10); return hmSS(140, 520, d) * (30 + fbm(x * 0.004, z * 0.004, 4) * 40); },
    2: function (x, z) {   // a hilltop: flat around the house, falling away behind into the valley, hills beyond
      var behind = hmSS(-25, -300, z), valley = -120 * behind + 200 * hmSS(-1650, -2100, z);
      var sides = hmSS(55, 320, Math.abs(x)) * 46 * (1 - behind * 0.4), front = -14 * hmSS(36, 220, z);
      return valley + sides * (1 - hmSS(-400, -600, z) * 0.8) + front + fbm(x * 0.006, z * 0.006, 4) * 24 * hmSS(48, 170, Math.hypot(x, z)) * (1 - hmSS(-380, -520, z) * 0.85);
    },
    3: function (x, z) { var d = Math.hypot(x, z - 30); return hmSS(180, 600, d) * (26 + fbm(x * 0.004, z * 0.004, 4) * 34); },
    4: function (x, z) {   // the cliff: land to the west, a drop into the sea to the east
      var edge = 38 + fbm(z * 0.02, 1.7, 3) * 8 + Math.max(0, Math.abs(z) - 60) * 0.25;
      var land = (edge - x), y = land > 0 ? hmSS(0, 260, -x) * (40 + fbm(x * 0.006, z * 0.006, 4) * 50) : 0;
      return land > 0 ? y : -22 + 22 * Math.exp(land / 6) - 0.0 * land;
    },
    5: function (x, z) { var d = Math.hypot(x, z - 20); return hmSS(200, 700, d) * (34 + fbm(x * 0.004, z * 0.004, 4) * 46); },
    6: function (x, z) {   // the headland: a plateau with the sea around it, the mainland to the west
      var hx = x + 10, hz = z + 5, rr = Math.hypot(hx * 0.85, hz * 0.95) + fbm(x * 0.02, z * 0.02, 3) * 14;
      var main = hmSS(-120, -420, x) * (90 + fbm(x * 0.005, z * 0.005, 4) * 70);
      var plateau = (rr < 118 ? 0 : -46 * hmSS(118, 165, rr) - 6 * hmSS(165, 260, rr)) - 6.5 * hmSS(42, 94, x) * hmSS(-34, -4, z) * (1 - hmSS(110, 130, rr));
      return Math.max(plateau, main * 0.9 + plateau * (1 - hmSS(-60, -200, x)));
    }
  };
  var HM_SKY = {   // light, the sun's direction (degrees from +z toward +x), fog, the sea
    1: { tod: 'golden', az: -38, ground: { grass: '#6aa04a', grass2: '#7aa850', rock: '#7a7060' }, fogD: 0.0016 },
    2: { tod: 'sunset', az: 168, ground: { grass: '#5a6a3a', grass2: '#6a6a42', rock: '#6a5a4a' }, fogD: 0.00062 },
    3: { tod: 'golden', az: 42, ground: { grass: '#5e9a42', grass2: '#72a84a', rock: '#7a7060' }, fogD: 0.0013, envK: 0.55, hemiK: 0.5 },
    4: { tod: 'sunset', az: 72, ground: { grass: '#8a8a52', grass2: '#9a8a5a', rock: '#9a7a5a', sand: '#d8c49a' }, fogD: 0.0007, sea: -14, deep: '#123a5c', envK: 0.9 },
    5: { tod: 'dusk', az: 150, ground: { grass: '#3e5e30', grass2: '#4a6a36', rock: '#5a5448' }, fogD: 0.0011, envK: 0.9, flood: { c: '#ffb878', i0: 0.35, i1: 0.6, d: [-30, 25, 100] } },
    6: { tod: 'night', az: -150, ground: { grass: '#3a5a32', grass2: '#46663a', rock: '#5a5048', sand: '#c8b48a' }, fogD: 0.00075, sea: -40, deep: '#0a1a34', sunK: 0.55, envK: 0.7, flood: { c: '#ffb46a', i0: 0.5, i1: 0.8, d: [40, 30, 100] } }
  };
  function hmSun(az, el) { var a = az * Math.PI / 180, e = el * Math.PI / 180; return new (TH().Vector3)(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); }

  function buildEstate(v) {
    var T = TH(), tier = v.tier, K = HM_SKY[tier], L = LIGHT[K.tod];
    var E = { tier: tier, L: L, K: K, actors: [], wins: [], lamps: [], pools: [], poolGlow: [], sprays: [], fw: [], gates: null, lightsK: 0, seaY: K.sea != null ? K.sea : null, glowMs: [], puds: [], washMs: [], ups: [] };
    var sc = new T.Scene(); E.scene = sc; var root = new T.Group(); sc.add(root); E.root = root;
    E.land = HM_LAND[tier];
    var sunEl = L.el < 4 ? Math.max(L.el, 3) : L.el, sd = hmSun(K.az, L.el);
    sc.fog = new T.FogExp2(col(L.fog), K.fogD);
    var sky = makeSky(L, sd, { cloud: L.cloud * 0.8, milky: tier === 6 ? 0.7 : 0 }); sc.add(sky); E.sky = sky;
    E.env = hmSkyEnv(L, sd, { k: K.envK || 1 }); if (E.env) sc.environment = E.env.texture;   // v41: everything shiny reflects this sky
    sc.add(new T.HemisphereLight(col(L.sky), col(L.gnd), L.hemiI * (tier === 6 ? 1.1 : 1) * (E.env ? (K.hemiK || 0.6) : 1)));
    var sun = new T.DirectionalLight(col(L.sun), L.sunI * (L.el < 0 ? 0.9 : 0.78) * (K.sunK || 1)), ld = hmSun(K.az, sunEl);
    sun.position.copy(ld.clone().multiplyScalar(400)); sun.target.position.set(0, 0, 0); sc.add(sun); sc.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    E.sun = sun;
    // shared materials
    E.postM = std({ color: '#1e1e22', roughness: 0.5, metalness: 0.4 }); E.lampM = std({ color: '#fff4d8', emissive: '#ffd08a', emissiveIntensity: 0.4 });
    E.stoneM = surfMat('stone', { c: '#e8e0d0' }, [2, 1]); E.hedgeM = lam({ color: '#2f5a28' }); E.bushM = lam({ color: '#3a6a30' });
    E.winM = hmWinMat('light', L.lights * 0.7 + 0.25); E.wins.push(E.winM);
    hmGround(E, E.land, K.ground);
    if (K.sea != null) { var w = makeWater(L, sd, 6000, K.deep, { alpha: 0.82, glitter: tier === 6 ? 0.4 : 1.2 }); w.position.y = K.sea; sc.add(w); E.water = w; }
    E.km = hmKitMats(E); E.kit = hmKit(E);
    if (K.flood) { var fl = new T.DirectionalLight(col(K.flood.c), K.flood.i0); fl.position.set(K.flood.d[0], K.flood.d[1], K.flood.d[2]); fl.target.position.set(0, 0, 0); sc.add(fl); sc.add(fl.target); E.flood = fl; }   // the floodlights on the facade
    HM_HOME[tier](E, v);
    E.kit.flush();
    var Rr = E.R || 40, sc0 = sun.shadow.camera; sc0.left = -Rr; sc0.right = Rr; sc0.top = Rr; sc0.bottom = -Rr; sc0.near = 50; sc0.far = 900; sc0.updateProjectionMatrix();
    // the people: you and the realtor
    var S = SP(), me = v.me;
    var P = actor(root, function (p, f) { return S.player(me.look, me.kit, p, f); }, { blobOp: 0.55, tint: '#bab6b2' }); P.vis = false; E.me = P; E.actors.push(P);
    var Q = actor(root, function (p, f) { var m = /^(\w+):(\w+)$/.exec(p) || [0, 'clasp', 'smile']; return S.rep('realtor', { g: m[1], mood: m[2], f: f, talk: m[2] === 'laugh' || m[2] === 'open' }); }, { blobOp: 0.5, tint: '#bab6b2' });
    Q.x = E.door.x + (E.rep.x - E.door.x); Q.z = E.rep.z; Q.y = E.door.y; Q.set('clasp:smile'); Q.fps = 3; E.rep_ = Q; E.actors.push(Q);
    // the keys: a gold ring and two keys, and a sparkle
    var kg = new T.Group(); kg.visible = false; root.add(kg);
    var km = std({ color: '#f0c860', emissive: '#a87a20', emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.7 });
    var ring = new T.Mesh(new T.TorusGeometry(0.035, 0.008, 6, 16), km); kg.add(ring);
    [-0.02, 0.025].forEach(function (o, i) { var k = new T.Mesh(new T.BoxGeometry(0.018, 0.09, 0.006), km); k.position.set(o, -0.07, 0); k.rotation.z = i ? -0.3 : 0.25; kg.add(k); });
    var spk = glowSprite('#fff0c0', 0.5, 0.0, kg, 0, -0.03, 0.02); E.keys = kg; E.keySpark = spk;
    if (E.fwAt) hmFireworks(E, E.fwN, E.fwAt, E.fwSpan);
    E.setLights = function (k) {
      E.lightsK = k;
      E.wins.forEach(function (m) { m.emissiveIntensity = lerp(m.userData.base, Math.max(m.userData.base, 1.35), k); });
      var lampBase = clamp(L.lights, 0, 1);
      E.lamps.forEach(function (s) { s.material.opacity = clamp(lerp(lampBase * 0.8, 1, k), 0, 1); });
      E.poolGlow.forEach(function (s) { s.material.opacity = clamp(lerp(lampBase * 0.35, 0.6, k), 0, 0.6); });
      hmLightsK(E, k); if (E.flood) E.flood.intensity = lerp(K.flood.i0, K.flood.i1, k);
    };
    E.setLights(0);
    E.update = function (dt, t, cam) {
      E.actors.forEach(function (A) { A.upd(dt, cam, A.n || 0); });
      if (E.sky) E.sky.material.uniforms.time.value = t;
      if (E.water) E.water.material.uniforms.time.value = t;
      E.pools.forEach(function (tx) { tx.offset.set(t * 0.02, t * 0.013); });
      E.sprays.forEach(function (sp) { hmSprayUpd(sp, t); });
      if (E.rotor) E.rotor.rotation.y = t * (E.rotorSp || 0.3);
      if (E.boat) { E.boat.position.y = (E.seaY || 0) + 0.2 + Math.sin(t * 0.8) * 0.15; E.boat.rotation.z = Math.sin(t * 0.6) * 0.02; }
      if (E.keys.visible) E.keySpark.material.opacity = 0.5 + Math.sin(t * 9) * 0.3;
      E.ups.forEach(function (f) { f(dt, t, cam); });
    };
    E.grade = gradeFor(L, ({ 1: { exp: 0.94 }, 2: null, 3: { exp: 0.84, bloom: 0.4 }, 4: { exp: 0.95 }, 5: { bloom: 0.9, exp: 1.12 }, 6: { bloom: 1.0, exp: 1.15 } })[tier]);
    return E;
  }

  // ------------------------------------------------------------------ inside: the first steps through the door
  var HM_IN = {
    1: { W: 11, D: 12, H: 3.2, floor: 'wood', wall: '#e4d6be', ceil: '#fbf6ec', trim: '#ffffff', light: '#ffd8a0', view: 'garden', fire: 1, stair: 'side', sofa: '#4a5a6e', rug: '#7a3e32', shelf: 1, lampI: 0.8, sun: 0.55 },
    2: { W: 16, D: 12, H: 4.0, floor: 'concrete', wall: '#f0ede8', ceil: '#f6f4f0', trim: '#2a2a2e', light: '#ffe2b8', view: 'city', glassBack: 1, sofa: '#d8d0c4', rug: '#4a4a52', island: 1, pend: 1, lampI: 0.8, sun: 0.6 },
    3: { W: 15, D: 14, H: 8.0, floor: 'checker', wall: '#ddd0b8', ceil: '#f8f4ec', trim: '#ffffff', light: '#ffe8c8', view: 'garden', stair: 'split', chand: 1, cols: 1, panel: 1, lampI: 1.0, sun: 0.8 },
    4: { W: 15, D: 12, H: 5.2, floor: 'terra', wall: '#f4e8d4', ceil: '#6a4a32', beams: 1, trim: '#f8eee0', light: '#ffc890', view: 'sea', arches: 1, sofa: '#e8dcc8', rug: '#3a5a7a', plants: 1, iron: 1, lampI: 0.9, sun: 1.0 },
    5: { W: 18, D: 15, H: 9.0, floor: 'stone', wall: '#e8e2d8', ceil: '#f4f0e8', trim: '#2a2a2e', woodWall: 1, light: '#ffe4c0', view: 'pool', glassBack: 1, stair: 'float', linear: 1, jersey: 1, lampI: 1.0, sun: 0.7 },
    6: { W: 26, D: 22, H: 12.0, floor: 'marble', wall: '#e4d8c0', ceil: '#f8f2e4', trim: '#e0b040', light: '#ffe6c0', view: 'nightsea', stair: 'imperial', chand: 2, cols: 2, gold: 1, jersey: 1, lampI: 1.2, sun: 0.5 }
  };
  function hmFloorTex(kind, W, D) {
    return cvm(W, D, 48, function (g, w, h) {
      var r = rng(hash(kind));
      if (kind === 'wood') { for (var y = 0; y < h; y += 0.2) { var x = -r() * 2; while (x < w) { var l = 1 + r() * 1.6; g.fillStyle = mixHex('#9a6a42', r() < 0.5 ? '#7a4e30' : '#b07a4e', r() * 0.6); g.fillRect(x, y, l - 0.01, 0.19); x += l; } } }
      else if (kind === 'concrete') { g.fillStyle = '#c8c4bc'; g.fillRect(0, 0, w, h); for (var i = 0; i < 4000; i++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + r() * 0.05 + ')'; g.fillRect(r() * w, r() * h, 0.05, 0.05); } g.fillStyle = 'rgba(0,0,0,0.12)'; for (var k = 0; k < w; k += 2) g.fillRect(k, 0, 0.02, h); }
      else if (kind === 'checker') { for (var a = 0; a < w; a += 1) for (var b = 0; b < h; b += 1) { g.fillStyle = (Math.floor(a) + Math.floor(b)) % 2 ? '#1c1c20' : '#f2efe8'; g.fillRect(a, b, 1, 1); } }
      else if (kind === 'terra') { for (var tx = 0; tx < w; tx += 0.5) for (var ty = 0; ty < h; ty += 0.5) { g.fillStyle = mixHex('#b8603a', r() < 0.5 ? '#9a4a2a' : '#d07a4a', r() * 0.5); g.fillRect(tx + 0.015, ty + 0.015, 0.47, 0.47); } }
      else if (kind === 'stone') { g.fillStyle = '#9a948a'; g.fillRect(0, 0, w, h); for (var sx = 0; sx < w; sx += 1.2) for (var sy = 0; sy < h; sy += 0.6) { g.fillStyle = mixHex('#e4ddd0', r() < 0.5 ? '#d4ccbc' : '#efe8dc', r()); g.fillRect(sx + 0.01 + (Math.floor(sy / 0.6) % 2) * 0.6, sy + 0.01, 1.18, 0.58); } }
      else { // marble: big pale slabs, veins, a gold-edged medallion in the middle
        g.fillStyle = '#f2ede4'; g.fillRect(0, 0, w, h);
        for (var mx = 0; mx < w; mx += 2) for (var my = 0; my < h; my += 2) { g.fillStyle = mixHex('#f4efe6', '#e2dace', r() * 0.6); g.fillRect(mx + 0.01, my + 0.01, 1.98, 1.98); }
        g.strokeStyle = 'rgba(120,110,100,0.25)'; g.lineWidth = 0.03; for (var vn = 0; vn < 60; vn++) { g.beginPath(); var vx = r() * w, vy = r() * h; g.moveTo(vx, vy); for (var q = 0; q < 5; q++) { vx += (r() - 0.3) * 1.2; vy += (r() - 0.5) * 1.2; g.lineTo(vx, vy); } g.stroke(); }
        g.fillStyle = '#5a1a20'; g.beginPath(); g.arc(w / 2, h / 2, 3.0, 0, 7); g.fill(); g.strokeStyle = '#c8a050'; g.lineWidth = 0.12; g.beginPath(); g.arc(w / 2, h / 2, 3.0, 0, 7); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 2.3, 0, 7); g.stroke();
        g.fillStyle = '#c8a050'; for (var st = 0; st < 8; st++) { var sa = st / 8 * 6.283; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(sa - 0.15) * 0.7, h / 2 + Math.sin(sa - 0.15) * 0.7); g.lineTo(w / 2 + Math.cos(sa) * 2.1, h / 2 + Math.sin(sa) * 2.1); g.lineTo(w / 2 + Math.cos(sa + 0.15) * 1.0, h / 2 + Math.sin(sa + 0.15) * 1.0); g.fill(); }
      }
    });
  }
  // the view out of the back windows
  function hmViewTex(kind) {
    var c = mk(1024, 512), g = c.getContext('2d'), r = rng(hash(kind)), gr = g.createLinearGradient(0, 0, 0, 512);
    var S = { garden: [['#7ab0e0', '#ffe0b0'], '#5a8a3a'], city: [['#1a2050', '#ff9a6a'], '#1a1628'], sea: [['#4a5aa0', '#ffb07a'], '#2a4a78'], pool: [['#24284a', '#c07a7a'], '#2a3a2a'], nightsea: [['#060a20', '#2a2a5a'], '#0a1430'] }[kind];
    gr.addColorStop(0, S[0][0]); gr.addColorStop(0.7, S[0][1]); gr.addColorStop(1, S[0][1]); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    if (kind === 'sea' || kind === 'city') { var sg = g.createRadialGradient(700, 330, 4, 700, 330, 240); sg.addColorStop(0, 'rgba(255,236,200,0.95)'); sg.addColorStop(0.2, 'rgba(255,170,110,0.4)'); sg.addColorStop(1, 'rgba(255,170,110,0)'); g.fillStyle = sg; g.fillRect(0, 0, 1024, 512); }
    if (kind === 'nightsea') { g.fillStyle = '#fff'; for (var s = 0; s < 160; s++) g.fillRect(r() * 1024, r() * 300, 1.5, 1.5); var mg = g.createRadialGradient(260, 120, 2, 260, 120, 80); mg.addColorStop(0, 'rgba(230,240,255,1)'); mg.addColorStop(0.15, 'rgba(200,220,255,0.4)'); mg.addColorStop(1, 'rgba(200,220,255,0)'); g.fillStyle = mg; g.fillRect(0, 0, 1024, 512); }
    if (kind === 'sea' || kind === 'nightsea') { g.fillStyle = S[1]; g.fillRect(0, 340, 1024, 172); g.fillStyle = kind === 'sea' ? 'rgba(255,200,140,0.6)' : 'rgba(220,230,255,0.4)'; for (var i = 0; i < 40; i++) g.fillRect((kind === 'sea' ? 640 : 220) + r() * 120, 346 + i * 4, 10 + r() * 40, 1.5); }
    else if (kind === 'city') { g.fillStyle = '#2a2240'; for (var b = 0; b < 90; b++) { var bx = r() * 1024, bh = 20 + r() * 120; g.fillRect(bx, 380 - bh, 10 + r() * 22, bh); } g.fillStyle = S[1]; g.fillRect(0, 372, 1024, 140); for (var l = 0; l < 700; l++) { g.fillStyle = r() < 0.7 ? 'rgba(255,214,140,0.95)' : 'rgba(255,255,255,0.9)'; g.fillRect(r() * 1024, 280 + r() * 160, 2, 2); } }
    else { g.fillStyle = S[1]; g.fillRect(0, 360, 1024, 152); g.fillStyle = mixHex(S[1], '#000000', 0.3); for (var t = 0; t < 26; t++) { var tx = r() * 1024, ts = 30 + r() * 60; g.beginPath(); g.arc(tx, 370 - ts * 0.5, ts * 0.6, 0, 7); g.fill(); } if (kind === 'pool') { g.fillStyle = '#2ab4d8'; g.fillRect(200, 420, 620, 40); } }
    return c;
  }
  function buildInside(v) {
    var T = TH(), tier = v.tier, K = HM_IN[tier], W = K.W, D = K.D, H = K.H, S = SP();
    var Z = { actors: [], lamps: [], tier: tier, glowMs: [], puds: [], washMs: [], ups: [] };
    var sc = new T.Scene(); Z.scene = sc; sc.background = col('#0a0a0c');
    var root = new T.Group(); sc.add(root); Z.root = root;
    Z.km = hmKitMats(Z); Z.kit = hmKit(Z); var KB = hmBr(Z.kit);   // v41: the furniture kit
    Z.env = hmRoomEnv(K.wall, K.light); if (Z.env) sc.environment = Z.env.texture;
    // the room: the floor, the walls, the ceiling; the door is in the front wall (z = D/2), the view is the back wall
    var fl = new T.Mesh(new T.PlaneGeometry(W, D), std({ map: cvTex(hmFloorTex(K.floor, W, D)), roughness: K.floor === 'marble' || K.floor === 'checker' ? 0.42 : K.floor === 'concrete' ? 0.55 : 0.75, metalness: 0.0 }));
    fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; root.add(fl);
    var ce = new T.Mesh(new T.PlaneGeometry(W, D), lam({ color: K.ceil })); ce.rotation.x = Math.PI / 2; ce.position.y = H; root.add(ce);
    var wallM = lam({ color: K.wall }), trimM = std({ color: K.trim, roughness: 0.4, metalness: K.gold ? 0.6 : 0.05, emissive: K.gold ? '#5a3a08' : '#000000', emissiveIntensity: K.gold ? 0.4 : 0 });
    var woodM = surfMat('timber', { c: '#7a4e30' }, [4, 2]);
    [-1, 1].forEach(function (s) { var sw = new T.Mesh(new T.PlaneGeometry(D, H), K.woodWall && s > 0 ? woodM : wallM); sw.position.set(s * W / 2, H / 2, 0); sw.rotation.y = -s * Math.PI / 2; sw.receiveShadow = true; root.add(sw); });
    var fw = new T.Mesh(new T.PlaneGeometry(W, H), wallM); fw.position.set(0, H / 2, D / 2); fw.rotation.y = Math.PI; root.add(fw);
    // the back wall: glass onto the view, arches, or a wall with windows
    var view = new T.Mesh(new T.PlaneGeometry(W * 1.6, H * 1.6), new T.MeshBasicMaterial({ map: cvTex(hmViewTex(K.view)) })); view.position.set(0, H * 0.55, -D / 2 - 3); root.add(view);
    if (K.glassBack) {
      for (var m = -W / 2; m <= W / 2 + 0.01; m += W / 6) hmBox(0.08, H, 0.08, trimM, m, 0, -D / 2, root);
      hmBox(W, 0.12, 0.1, trimM, 0, H - 0.12, -D / 2, root);
    } else if (K.arches) {
      var ac = cvm(W, H, 40, function (g, w, h) { g.fillStyle = K.wall; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; var n = 3, aw = w / (n + 0.6) * 0.8; for (var a = 0; a < n; a++) { var x = w / 2 + (a - 1) * (w / 3.2) - aw / 2; g.beginPath(); g.moveTo(x, h); g.lineTo(x, h * 0.45); g.arc(x + aw / 2, h * 0.45, aw / 2, Math.PI, 0); g.lineTo(x + aw, h); g.fill(); } });
      var am = new T.Mesh(new T.PlaneGeometry(W, H), lam({ map: cvTex(ac), transparent: true, alphaTest: 0.5 })); am.position.set(0, H / 2, -D / 2); root.add(am);
    } else {
      var wc = cvm(W, H, 40, function (g, w, h) {
        g.fillStyle = K.wall; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out';
        var n = tier === 1 ? 2 : 3, ww = tier === 1 ? 1.6 : 1.8, wh = tier === 1 ? 1.8 : h * 0.55;
        for (var i = 0; i < n; i++) { var x = w / 2 + (i - (n - 1) / 2) * (w / (n + 0.4)) - ww / 2, y = tier === 1 ? 0.8 : h * 0.12; g.fillRect(x, y, ww, wh); if (tier > 1) { g.beginPath(); g.arc(x + ww / 2, y, ww / 2, Math.PI, 0); g.fill(); } }
        g.globalCompositeOperation = 'source-over'; g.fillStyle = K.trim;
        for (var j = 0; j < n; j++) { var x2 = w / 2 + (j - (n - 1) / 2) * (w / (n + 0.4)) - ww / 2, y2 = tier === 1 ? 0.8 : h * 0.12; g.fillRect(x2 + ww / 2 - 0.03, y2, 0.06, wh); g.fillRect(x2, y2 + wh / 2, ww, 0.06); }
      });
      var wm2 = new T.Mesh(new T.PlaneGeometry(W, H), lam({ map: cvTex(wc), transparent: true, alphaTest: 0.5 })); wm2.position.set(0, H / 2, -D / 2); root.add(wm2);
    }
    if (K.beams) for (var bz = -D / 2 + 1; bz < D / 2; bz += 1.6) hmBox(W, 0.28, 0.24, woodM, 0, H - 0.28, bz, root).castShadow = false;
    if (K.panel) [-1, 1].forEach(function (s) { for (var pz = -D / 2 + 1.5; pz < D / 2 - 1; pz += 2.2) { var pn = hmBox(0.04, 1.6, 1.6, trimM, s * (W / 2 - 0.03), 0.4, pz, root); pn.castShadow = false; } });
    // the light: warm and soft, a key from the windows, a fill
    sc.add(new T.HemisphereLight(col('#fff4e0'), col(mixHex(K.wall, '#8a6a4a', 0.35)), Z.env ? (tier === 3 || tier === 6 ? 0.26 : 0.32) : 0.6));
    var key = new T.DirectionalLight(col(K.light), K.sun * 0.7); key.position.set(-W * 0.3, H * 1.4, -D); key.target.position.set(0, 0, D * 0.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    var kc = key.shadow.camera; kc.left = -W; kc.right = W; kc.top = D; kc.bottom = -D; kc.near = 0.5; kc.far = D * 4; sc.add(key); sc.add(key.target);
    var pl = new T.PointLight(col(K.light), K.lampI * 0.45, Math.max(W, D) * 1.4, 1.6); pl.position.set(0, H * 0.75, 0); sc.add(pl);
    // what's in the room
    var r = rng(hash('in' + tier));
    // paintings on the side walls, a cove of light along the ceiling
    var art = function (seed) { return cvm(1.2, 0.9, 60, function (g, w, h) { var q = rng(seed); g.fillStyle = K.gold ? '#c8a040' : '#2a2420'; g.fillRect(0, 0, w, h); var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, mixHex('#6a9ad0', '#ffb070', q())); gr.addColorStop(1, mixHex('#f4d8a0', '#3a5a3a', q())); g.fillStyle = gr; g.fillRect(0.06, 0.06, w - 0.12, h - 0.12); g.fillStyle = mixHex('#2a3a2a', '#5a4a3a', q()); g.beginPath(); g.moveTo(0.06, h - 0.06); for (var x = 0.06; x <= w - 0.06; x += 0.1) g.lineTo(x, h * (0.55 + q() * 0.2)); g.lineTo(w - 0.06, h - 0.06); g.fill(); }); };
    [-1, 1].forEach(function (s2) { for (var ai = 0; ai < 2; ai++) { var az = -D * 0.12 + ai * D * 0.3; if (K.jersey && s2 < 0 && ai === 0) continue; var pm = new T.Mesh(new T.PlaneGeometry(1.2 * (H > 5 ? 1.6 : 1), 0.9 * (H > 5 ? 1.6 : 1)), lam({ map: cvTex(art(hash(tier + ':' + s2 + ai))) })); pm.position.set(s2 * (W / 2 - 0.03), H > 5 ? 3.2 : 1.75, az); pm.rotation.y = -s2 * Math.PI / 2; root.add(pm); } });
    var cove = new T.Mesh(new T.PlaneGeometry(W - 0.6, D - 0.6), new T.MeshBasicMaterial({ color: col(mixHex(K.ceil, '#ffe8c0', 0.4)), transparent: true, opacity: 0.35 })); cove.rotation.x = Math.PI / 2; cove.position.y = H - 0.01; root.add(cove);
    if (K.shelf) {   // a bookshelf on the right wall, a floor lamp, a plant by the window
      var sh = new T.Group(); sh.position.set(W / 2 - 0.25, 0, -D * 0.28); root.add(sh); var shM = std({ color: '#6a4428', roughness: 0.6 });
      hmBox(0.4, 2.2, 2.0, shM, 0, 0, 0, sh); for (var sl = 0; sl < 5; sl++) { hmBox(0.38, 0.04, 1.9, std({ color: '#8a5a38' }), -0.02, 0.2 + sl * 0.45, 0, sh); for (var bk = 0; bk < 9; bk++) hmBox(0.24, 0.26 + r() * 0.1, 0.12, lam({ color: pick(r, ['#8a2a22', '#2a4a7a', '#d8c8a0', '#3a6a3a', '#c89a3a', '#5a3a5a']) }), -0.06, 0.24 + sl * 0.45, -0.85 + bk * 0.2, sh).castShadow = false; }
      hmCyl(0.03, 0.03, 1.5, 6, std({ color: '#2a2a2a' }), W / 2 - 1.0, 0, -D * 0.05, root); hmCyl(0.25, 0.18, 0.3, 12, std({ color: '#f4ead8', emissive: '#ffd8a0', emissiveIntensity: 0.8 }), W / 2 - 1.0, 1.5, -D * 0.05, root); Z.lamps.push(glowSprite('#ffd8a0', 1.2, 0.7, root, W / 2 - 1.0, 1.6, -D * 0.05));
      hmCyl(0.3, 0.24, 0.5, 10, std({ color: '#d8d0c4' }), -W / 2 + 1.2, 0, -D / 2 + 0.8, root); mesh(new T.IcosahedronGeometry(0.6, 1), lam({ color: '#3a6a30' }), -W / 2 + 1.2, 1.0, -D / 2 + 0.8, root);
    }
    if (K.fire) {   // a stone fireplace on the left wall with a fire
      hmBox(0.6, 1.2, 2.2, E0stone(), -W / 2 + 0.3, 0, -1.0, root); hmBox(0.4, H - 1.2, 1.6, E0stone(), -W / 2 + 0.2, 1.2, -1.0, root);
      var fire = glowSprite('#ff8a3a', 1.2, 0.9, root, -W / 2 + 0.45, 0.4, -1.0); Z.fire = fire; Z.lamps.push(fire);
      var fp = new T.PointLight(col('#ff9a4a'), 0.9, 6, 2); fp.position.set(-W / 2 + 1, 0.6, -1); sc.add(fp); Z.fireL = fp;
      var tv = cvm(1.6, 0.9, 60, function (g) { g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, 1.6, 0.9); g.fillStyle = v.club.primary; g.fillRect(0.06, 0.06, 1.48, 0.78); g.fillStyle = '#fff'; g.font = 'italic 800 0.2px "Barlow Condensed", Arial'; g.textAlign = 'center'; g.fillText(String(v.club.name || '').toUpperCase(), 0.8, 0.5); });
      var tvm = new T.Mesh(new T.PlaneGeometry(1.6, 0.9), new T.MeshBasicMaterial({ map: cvTex(tv) })); tvm.position.set(W / 2 - 0.05, 1.5, -0.5); tvm.rotation.y = -Math.PI / 2; root.add(tvm);
    }
    function E0stone() { return surfMat('stone', { c: '#b8ac98' }, [1, 1]); }
    if (K.island) { hmBox(3.6, 1.0, 1.2, std({ color: '#2a2a2e', roughness: 0.3 }), -W * 0.28, 0, 1.0, root); hmBox(3.8, 0.06, 1.3, std({ color: '#f4f2ee', roughness: 0.2 }), -W * 0.28, 1.0, 1.0, root); }
    if (K.pend) for (var pd = 0; pd < 3; pd++) { var px0 = -W * 0.28 - 1.2 + pd * 1.2; hmBox(0.01, H - 2.4, 0.01, trimM, px0, 2.4, 1.0, root); hmBox(0.3, 0.2, 0.3, trimM, px0, 2.2, 1.0, root); Z.lamps.push(glowSprite('#ffd8a0', 0.9, 0.8, root, px0, 2.15, 1.0)); }
    if (K.plants) [[-W / 2 + 1, -D / 2 + 1], [W / 2 - 1, -D / 2 + 1], [-W / 2 + 1, D / 2 - 1.5]].forEach(function (p) { hmCyl(0.35, 0.28, 0.6, 10, std({ color: '#b8603a' }), p[0], 0, p[1], root); mesh(new T.IcosahedronGeometry(0.7, 1), lam({ color: '#3a6a30' }), p[0], 1.1, p[1], root); });
    if (K.cols) {   // columns along the sides
      var colM = K.gold ? std({ color: '#f4eee2', roughness: 0.25 }) : trimM;
      var nC = K.cols === 2 ? 5 : 3;
      for (var ci = 0; ci < nC; ci++) { var cz = -D / 2 + 2 + ci * (D - 4) / (nC - 1); [-1, 1].forEach(function (s) { hmColumn(s * (W / 2 - 1.4), cz, H, K.cols === 2 ? 0.55 : 0.36, colM, root, K.gold ? trimM : null); }); }
    }
    // the stairs
    var stM = K.floor === 'marble' ? std({ color: '#f4efe6', roughness: 0.3 }) : K.floor === 'checker' ? std({ color: '#f2efe8', roughness: 0.3 }) : K.floor === 'stone' ? std({ color: '#3a3a40', roughness: 0.4 }) : woodM;
    var railM = K.gold ? trimM : std({ color: '#2a2a2e', roughness: 0.4, metalness: 0.4 });
    function flight(x, z, w, n, dir, y0, rx) {   // dir: the way the flight climbs (+1 toward -z)
      for (var i = 0; i < n; i++) { var b = hmBox(w, 0.18, 0.3, stM, x + (rx ? -dir * (i * 0.3 + 0.15) : 0), y0 + i * 0.18, z - (rx ? 0 : dir * (i * 0.3 + 0.15)), root); b.castShadow = false; if (K.stair !== 'float') { var sub = hmBox(w, y0 + i * 0.18, 0.3, stM, b.position.x, 0, b.position.z, root); sub.castShadow = false; } if (rx) b.rotation.y = Math.PI / 2; }
    }
    if (K.stair === 'side') { flight(-W / 2 + 0.6, D / 2 - 2.2, 1.0, 14, 1, 0); }
    else if (K.stair === 'split') {
      flight(0, -D / 2 + 5.4, 3.2, 9, 1, 0);
      hmBox(W - 2, 0.25, 2.2, stM, 0, 1.62, -D / 2 + 1.1, root);
      [-1, 1].forEach(function (s) { for (var i = 0; i < 12; i++) hmBox(1.8, 0.18, 0.3, stM, s * (W / 2 - 1.6), 1.8 + i * 0.18, -D / 2 + 2.4 + i * 0.3, root).castShadow = false; hmBox(1.8, 1.8 + 12 * 0.18, 3.8, stM, s * (W / 2 - 1.6), 0, -D / 2 + 4.2, root).castShadow = false; });
      hmBox(W - 2, 0.2, 1.8, stM, 0, H * 0.55, -D / 2 + 0.9, root); hmBalus(KB, Z.km.st, '#fbf8f2', W - 2, 0, H * 0.55 + 0.2, -D / 2 + 1.7, { h: 0.95, sp: 0.22, post: 2.6 });
    }
    else if (K.stair === 'float') { for (var fi = 0; fi < 22; fi++) { var fa = -0.6 + fi * 0.085, fr = 5.2; var tr = hmBox(1.6, 0.1, 0.5, std({ color: '#7a4e30', roughness: 0.5 }), W / 2 - 1.5 - Math.sin(fa) * 0.5 - 2.4 + Math.cos(fa) * 0.0, fi * 0.19, -D / 2 + 3 + fi * 0.32, root); tr.castShadow = false; } hmBox(0.04, 1.0, 7.2, std({ color: '#cfe4f0', transparent: true, opacity: 0.35 }), W / 2 - 4.7, 1.0, -D / 2 + 6.4, root).rotation.x = -0.52; }
    else if (K.stair === 'imperial') {
      flight(0, -D / 2 + 8.4, 6, 14, 1, 0);
      hmBox(14, 2.5, 4.2, stM, 0, 0, -D / 2 + 2.1, root);
      [-1, 1].forEach(function (s) { for (var i = 0; i < 16; i++) hmBox(3.2, 0.18, 0.4, stM, s * (4.5 + i * 0.4), 2.52 + i * 0.18, -D / 2 + 1.6, root).castShadow = false; });
      hmBox(W - 2, 0.4, 2.8, stM, 0, 5.4, -D / 2 + 1.4, root); hmBalus(KB, Z.km.mt, '#e0b040', W - 2, 0, 5.8, -D / 2 + 2.7, { h: 1.0, sp: 0.24, post: 3 });
      [-1, 1].forEach(function (s) { hmBox(0.12, 1.0, 4.2, trimM, s * 3.1, 2.5, -D / 2 + 6.3, root).rotation.x = 0.54; });
      // a banner in your colours over the landing, with your number
      var bn = cvm(3, 5, 60, function (g) { g.fillStyle = v.club.primary; g.fillRect(0, 0, 3, 5); g.fillStyle = v.club.secondary; g.fillRect(0, 0, 3, 0.25); g.font = '800 2.0px "Barlow Condensed", Arial'; g.textAlign = 'center'; g.fillText(String(v.me.number == null ? '' : v.me.number), 1.5, 3.3); g.font = '800 0.5px "Barlow Condensed", Arial'; g.fillText(String(v.me.last || '').toUpperCase(), 1.5, 4.2); });
      [-1, 1].forEach(function (s) { var b = new T.Mesh(new T.PlaneGeometry(3, 5), lam({ map: cvTex(bn) })); b.position.set(s * 6, H - 3.6, -D / 2 + 0.05); root.add(b); });
    }
    // chandeliers
    function chandelier(x, y, z, s) {
      var g = new T.Group(); g.position.set(x, y, z); root.add(g);
      hmBox(0.03, H - y, 0.03, trimM, 0, 0, 0, g);
      var cm = std({ color: '#fff8ec', emissive: '#ffe0b0', emissiveIntensity: 0.8, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.9 });
      for (var t = 0; t < 3; t++) { var rr = s * (1 - t * 0.28), n = 10 + (2 - t) * 6, yy = -t * s * 0.35;
        var ring = new T.Mesh(new T.TorusGeometry(rr, 0.03 * s, 6, 32), trimM); ring.rotation.x = Math.PI / 2; ring.position.y = yy; g.add(ring);
        for (var i = 0; i < n; i++) { var a = i / n * 6.283, cr = new T.Mesh(new T.OctahedronGeometry(0.09 * s, 0), cm); cr.position.set(Math.cos(a) * rr, yy - 0.18 * s, Math.sin(a) * rr); cr.scale.y = 1.8; g.add(cr); } }
      Z.lamps.push(glowSprite('#ffe8c0', s * 3.2, 0.9, g, 0, -0.4 * s, 0)); Z.lamps.push(glowSprite('#fff4e0', s * 1.4, 1, g, 0, -0.3 * s, 0));
      var cl = new T.PointLight(col('#ffe6c4'), 0.9, s * 14, 1.4); cl.position.set(0, -0.5 * s, 0); g.add(cl);
      Z.chand = g; return g;
    }
    if (K.chand === 1) chandelier(0, H - 2.4, -0.6, 1.1);
    if (K.chand === 2) chandelier(0, H - 4.2, 0.4, 2.2);
    if (K.iron) { var ig = new T.Group(); ig.position.set(0, H - 1.6, -0.5); root.add(ig); var ir = new T.Mesh(new T.TorusGeometry(0.9, 0.04, 6, 24), std({ color: '#1a1a1a' })); ir.rotation.x = Math.PI / 2; ig.add(ir); for (var ii = 0; ii < 6; ii++) { var ia = ii / 6 * 6.283; Z.lamps.push(glowSprite('#ffc880', 0.7, 0.9, ig, Math.cos(ia) * 0.9, 0.1, Math.sin(ia) * 0.9)); } hmBox(0.03, 1.6, 0.03, std({ color: '#1a1a1a' }), 0, 0, 0, ig); }
    if (K.linear) { for (var li = 0; li < 7; li++) { var ly = H - 1.5 - li * 0.35, lx = -1.8 + li * 0.6; hmBox(0.01, H - ly, 0.01, trimM, lx, ly, -1, root); Z.lamps.push(glowSprite('#ffe8c8', 0.9, 0.9, root, lx, ly, -1)); hmBox(0.08, 0.12, 0.08, std({ color: '#fff2dc', emissive: '#ffe0b0', emissiveIntensity: 1.2 }), lx, ly - 0.06, -1, root); } }
    if (K.jersey) {   // your jersey, framed on the wall
      var jc = cvm(1.4, 1.8, 80, function (g) { g.fillStyle = '#121216'; g.fillRect(0, 0, 1.4, 1.8); g.strokeStyle = '#c8a040'; g.lineWidth = 0.06; g.strokeRect(0.05, 0.05, 1.3, 1.7); var p = v.club; g.fillStyle = p.primary; g.beginPath(); g.moveTo(0.35, 0.3); g.lineTo(0.55, 0.25); g.quadraticCurveTo(0.7, 0.4, 0.85, 0.25); g.lineTo(1.05, 0.3); g.lineTo(1.1, 1.5); g.lineTo(0.3, 1.5); g.closePath(); g.fill(); g.fillStyle = p.secondary; g.font = '800 0.42px "Barlow Condensed", Arial'; g.textAlign = 'center'; g.fillText(String(v.me.number == null ? '' : v.me.number), 0.7, 1.0); g.font = '800 0.13px "Barlow Condensed", Arial'; g.fillText(String(v.me.last || '').toUpperCase(), 0.7, 0.55); });
      var jm = new T.Mesh(new T.PlaneGeometry(1.4, 1.8), new T.MeshBasicMaterial({ map: cvTex(jc), color: 0xe8e8e8 })); jm.position.set(-W / 2 + 0.04, 2.2, -D * 0.1); jm.rotation.y = Math.PI / 2; root.add(jm);
      Z.lamps.push(glowSprite('#fff0d0', 1.4, 0.35, root, -W / 2 + 0.3, 3.4, -D * 0.1));
    }
    if (K.stair === 'split') hmStairRail(Z, KB, 0, -D / 2 + 5.4, 3.2, 9, 0, '#fbf8f2', '#2a1a12');
    if (K.stair === 'imperial') hmStairRail(Z, KB, 0, -D / 2 + 8.4, 6, 14, 0, '#f4efe6', '#e0b040');
    Z.W = W; Z.D = D; Z.H = H; Z.K = K;
    if (HM_FURN[tier]) HM_FURN[tier](Z, v, KB, Z.kit);
    Z.kit.flush(); Z.km.wash.opacity = 0.75; Z.km.pud.opacity = 0.6; Z.km.gl.color.setScalar(1.1);
    // you, walking in; the camera follows you through the door
    var me = v.me, P = actor(root, function (p, f) { return S.player(me.look, me.kit, p, f); }, { blobOp: 0.5, tint: '#c4c0bc' });
    P.x = 0; P.z = D / 2 + 0.4; Z.me = P; Z.actors.push(P);
    Z.W = W; Z.D = D; Z.H = H; Z.K = K;
    Z.update = function (dt, t, cam) {
      Z.actors.forEach(function (A) { A.upd(dt, cam, A.n || 0); });
      Z.ups.forEach(function (f) { f(dt, t, cam); });
      if (Z.fire) { Z.fire.material.opacity = 0.75 + Math.sin(t * 13) * 0.1 + Math.sin(t * 7.3) * 0.08; Z.fireL.intensity = 0.8 + Math.sin(t * 11) * 0.15; }
    };
    Z.grade = { lift: [0.01, 0.006, 0.0], gain: [1.03, 1.0, 0.96], sat: 1.06, exp: tier === 6 ? 0.72 : tier === 3 ? 0.78 : 0.84, bloom: K.chand ? 0.6 : 0.45 };
    return Z;
  }

  // ------------------------------------------------------------------ the camera moves
  function hmFov(aspect, vf, wm, d) {   // a vertical fov, opened up on a tall phone so a width of wm metres at d still fits
    var f = vf; if (wm && d) f = Math.max(f, fovFit(d, wm, 0, aspect));
    return clamp(f, 24, 74);
  }
  function hmMove(M, u, aspect) {   // [from, to, look from, look to, width to fit]
    var T = TH(), e = smoother(u), p = hmV(M[0]).lerp(hmV(M[1]), e), t = hmV(M[2]).lerp(hmV(M[3]), e);
    return { p: p, t: t, fov: hmFov(aspect, 42, M[4] * lerp(1.25, 1, e), p.distanceTo(t)) };
  }
  function camHomeAir(E, u, a) { return hmMove(E.air, u, a); }
  function camHomeEnd(E, u, a) { return hmMove(E.end, u, a); }
  // the walk: behind you and a little low, following up the path
  function camHomeWalk(E, u, a, lt) {
    var T = TH(), w = E.walk, k = smooth(u), pz = lerp(w.z0, w.z1, clamp(lt / 5.0, 0, 1));
    var p = new T.Vector3(w.x + lerp(1.3, 0.8, k), lerp(1.1, 1.5, k) + E.door.y * k, pz + lerp(5.6, 4.6, k)), t = new T.Vector3(w.x + 0.15, lerp(1.9, 2.3, k) + E.door.y, pz - 4);
    return { p: p, t: t, fov: hmFov(a, 48, 3.4, p.distanceTo(t)) };
  }
  // the keys: you and the realtor at the door, side on
  function camHomeKeys(E, u, a) {
    var T = TH(), d = E.door, e = smooth(u), mx = (E.walk.x + E.rep.x) / 2;
    if (E.keyCam) { var kp = hmV(E.keyCam[0]), kt = hmV(E.keyCam[1]); kp.z += lerp(0.5, 0, e); return { p: kp, t: kt, fov: hmFov(a, 44, 4.3, kp.distanceTo(kt)) }; }
    var p = new T.Vector3(mx + lerp(3.4, 2.6, e), d.y + lerp(1.25, 1.35, e), E.walk.z1 + lerp(4.4, 3.4, e)), t = new T.Vector3(mx - 0.1, d.y + 1.05, E.walk.z1 - 0.3);
    return { p: p, t: t, fov: hmFov(a, 40, 2.9, p.distanceTo(t)) };
  }
  function camHomeIn(Z, u, a) {
    var T = TH(), e = smoother(u), D = Z.D, H = Z.H;
    var p = new T.Vector3(lerp(0.5, 0.2, e), lerp(1.6, Math.min(2.4, 1.5 + H * 0.07), e), D / 2 - 0.2 - e * Math.min(2.6, D * 0.2));
    var t = new T.Vector3(lerp(-Z.W * 0.22, 0, smooth(u / 0.6)), lerp(1.15, Z.K.chand ? H * 0.5 : 1.35, smooth((u - 0.4) / 0.6)), -D / 2 + 1);
    return { p: p, t: t, fov: a < 0.75 ? 56 : 48 };
  }

  // ------------------------------------------------------------------ the people's moves
  function playWalk(E, lt) {
    var P = E.me, w = E.walk, Q = E.rep_; P.vis = true;
    var k = clamp(lt / 5.0, 0, 1), z = lerp(w.z0, w.z1, k); P.x = w.x; P.z = z; P.y = w.yAt ? w.yAt(z) : 0;
    if (k < 1) { P.set('walk@b', Math.floor(lt * 8) % 8); P.n = 0; } else { P.set('idle@b', 0); }
    Q.set(lt > 3.6 ? 'spread:open' : 'clasp:smile', Math.floor(lt * 3) % 2);
  }
  function playKeys(E, lt) {
    var P = E.me, w = E.walk, Q = E.rep_; P.vis = true; P.x = w.x; P.z = w.z1; P.y = w.yAt ? w.yAt(w.z1) : 0;
    // 0..1.1 she holds them out; 1.1..1.7 they fly into your hand; then you hold them up and celebrate
    var kg = E.keys;
    if (lt < 1.1) { Q.set('gesture:open', Math.floor(lt * 4) % 2); P.set('idle', 0); }
    else if (lt < 1.8) { Q.set('gesture:smile', 0); P.set('idle', 0); }
    else { Q.set('spread:laugh', Math.floor(lt * 3) % 2); P.set('celebrate', Math.floor((lt - 1.8) * 6) % 4); }
    var from = new (TH().Vector3)(Q.x - 0.35, Q.y + 1.0, Q.z + 0.15), to = new (TH().Vector3)(P.x + 0.1, P.y + 1.05, P.z + 0.1), up = new (TH().Vector3)(P.x + 0.3, P.y + 2.3, P.z + 0.1);
    kg.visible = true;
    if (lt < 1.1) kg.position.copy(from);
    else if (lt < 1.7) { var k = smooth((lt - 1.1) / 0.6); kg.position.copy(from).lerp(to, k); kg.position.y += Math.sin(k * Math.PI) * 0.35; }
    else { var k2 = smooth((lt - 1.8) / 0.5); kg.position.copy(to).lerp(up, k2); kg.position.y += Math.sin(lt * 12) * 0.03 * k2; }
    kg.rotation.z = Math.sin(lt * 5) * 0.4;
  }
  function playIn(Z, lt) {
    var P = Z.me, D = Z.D, k = clamp(lt / 3.6, 0, 1);
    P.z = lerp(D / 2 - 1.8, D / 2 - Math.min(D * 0.62, 7.5), smooth(k) * 0.4 + k * 0.6); P.x = lerp(0.1, -0.3, k);
    if (lt < 3.6) P.set('walk@b', Math.floor(lt * 8) % 8);
    else if (lt < 4.9) P.set('idle@b', 0);
    else P.set('celebrate', Math.floor((lt - 4.9) * 5) % 4);
  }
  function playEnd(E, lt) {
    var P = E.me, w = E.walk; P.vis = true; E.keys.visible = false;
    P.x = E.door.x - 0.2; P.z = w.z1 + 0.3; P.y = w.yAt ? w.yAt(P.z) : E.door.y; P.set(lt < 2.4 ? 'wave' : 'idle', Math.floor(lt * 4) % 2);
    E.rep_.vis = false;
    E.setLights(Math.max(E.yard ? 0.45 : 0, smooth((lt - 0.6) / 2.6)));
    E.fwOn = !!E.fwAt; hmFwUpd(E, lt);
    if (E.gates) E.gates.forEach(function (gt) { gt.rotation.y = gt.userData.s * 1.3; });
  }
  function playYard(E, lt) {   // v41: the grounds, as the evening comes on
    var P = E.me, y = E.yardMe; E.keys.visible = false; E.rep_.vis = false; E.fwOn = false; hmFwUpd(E, -1);
    P.vis = !!y; if (y) { P.x = y[0]; P.y = y[1]; P.z = y[2]; P.set(lt < 3.4 ? 'idle@b' : 'idle', 0); }
    E.setLights(0.45 * smooth(lt / 5));
    if (E.gates) E.gates.forEach(function (gt) { gt.rotation.y = gt.userData.s * 1.3; });
  }
  function playAir(E, lt) {
    E.me.vis = false; E.keys.visible = false; E.rep_.vis = true; E.setLights(0); E.fwOn = false; hmFwUpd(E, -1);
    if (E.gates) { var g = smooth((lt - 1.5) / 3.0); E.gates.forEach(function (gt) { gt.rotation.y = gt.userData.s * 1.3 * g; }); }
  }

  // ------------------------------------------------------------------ run
  function homeWords(v, ui) {
    var h = v.home, M = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); }, short = function (n) { return n >= 1e6 ? '$' + (Math.round(n / 1e4) / 100) + 'M' : '$' + Math.round(n / 1e3) + 'K'; };
    var nm = String(h.name), parts = nm.split(' '), head = parts.length > 1 ? esc(parts.slice(0, -1).join(' ')) + ' <em>' + esc(parts[parts.length - 1]) + '</em>' : '<em>' + esc(nm) + '</em>';
    var chips = (h.feats || []).map(function (f) { return '<i style="--c:#e0b050">' + esc(f) + '</i>'; }).join('');
    return {
      air: [[0.6, function () { ui.title(h.tag, head, esc(v.city) + ' \u00b7 ' + h.beds + ' BEDROOMS \u00b7 ' + h.baths + ' BATHS'); ui.snd('whoosh'); }], [6.4, function () { ui.out('title'); }]],
      walk: [[0.7, function () { ui.say('SOLD FOR <em>' + M(h.price) + '</em>', 'Property tax and upkeep: ' + short(h.fee) + ' a year', chips); ui.snd('whoosh'); }], [2.0, function () { ui.chips(); }], [5.2, function () { ui.out('say'); }]],
      keys: [[1.5, function () { ui.snd('coin'); }], [1.9, function () { ui.low = true; ui.title('', 'THE KEYS ARE <em>YOURS</em>!', ''); ui.low = false; ui.snd('perfect'); }], [4.9, function () { ui.out('title'); }]],
      yard: [[0.8, function () { ui.say('THE <em>GROUNDS</em>', ({ 3: 'Formal gardens \u00b7 Oak drive \u00b7 Fountain court', 4: 'Infinity pool \u00b7 Lemon terraces \u00b7 Sea views', 5: 'Resort pool \u00b7 Full court \u00b7 Tennis', 6: 'Terraced pools \u00b7 Helipad \u00b7 Private beach' })[v.tier] || ''); ui.snd('whoosh'); }], [5.4, function () { ui.out('say'); }]],
      in: [[1.0, function () { ui.say('<em>' + Number(h.sqft).toLocaleString('en-US') + '</em> SQUARE FEET', (h.feats || []).slice(0, 3).join(' \u00b7 ')); ui.snd('whoosh'); }], [5.8, function () { ui.out('say'); }]],
      end: [[2.2, function () { ui.end('WELCOME HOME,', esc(String(v.me.last || v.me.name || '').toUpperCase()) + '<em>' + esc(nm) + '</em>'); ui.snd('shimmer'); }], [3.4, function () { if (v.tier >= 5) ui.snd('cheer'); }], [7.6, function () { ui.out('end'); }]]
    };
  }
  function runHome(v, ctx) {
    ctx = ctx || {};
    if (LIVE) { try { LIVE.stop(true); } catch (e) {} }
    hmCSS();
    var host = ctx.app || document.getElementById('app') || document.body;
    var root = document.createElement('div'); root.className = 'ar-root hm'; root.style.position = 'fixed'; root.style.zIndex = '200'; host.appendChild(root);
    var cv = document.createElement('canvas'); cv.className = 'ar-cv'; root.appendChild(cv);
    ['t', 'b'].forEach(function (k) { var b = document.createElement('div'); b.className = 'ar-bar ' + k; root.appendChild(b); });
    var fade = document.createElement('div'); fade.className = 'ar-fade'; root.appendChild(fade);
    var intro = document.createElement('div'); intro.className = 'ar-intro hm';
    var ph = ''; try { ph = window.HR.Homes && window.HR.Homes.img ? window.HR.Homes.img(v.home.id) : ''; } catch (e) { ph = ''; }
    intro.innerHTML = (ph ? '<img class="ph" src="' + ph + '" alt="">' : '') + '<small>SKYLINE ESTATES \u00b7 ' + esc(v.home.tag) + '</small><b>' + esc(v.home.name) + '</b><span class="sold">SOLD!</span><div class="ld"><span></span></div>';
    root.appendChild(intro); var $ld = intro.querySelector('.ld span');
    var skip = document.createElement('button'); skip.className = 'ar-skip'; skip.type = 'button'; skip.textContent = 'SKIP \u203a'; root.appendChild(skip);
    var ui = makeUI(root, v, ctx), words = homeWords(v, ui);
    var S = { t: 0, last: 0, raf: 0, done: false, shots: null, sets: {}, flat: false, q: 1, ft: 0, fn: 0 };
    var resolveP, P = new Promise(function (res) { resolveP = res; });
    function size() { var w = Math.max(64, root.clientWidth || 400), h = Math.max(64, root.clientHeight || 800), pr = Math.min(window.devicePixelRatio || 1, ctx.manual ? 1 : 1.6) * S.q; if (R) gfxSize(w, h, pr); return w / h; }
    function plan() {
      var Ex = S.sets.ext, In = S.sets.in;
      var list = [
        { k: 'air', set: Ex, dur: 7.6, play: function (lt) { playAir(Ex, lt); }, cam: function (u, a) { return camHomeAir(Ex, u, a); } },
        { k: 'walk', set: Ex, dur: 6.2, cut: 1, play: function (lt) { playWalk(Ex, lt); }, cam: function (u, a, lt) { return camHomeWalk(Ex, u, a, lt); } },
        { k: 'keys', set: Ex, dur: 5.8, play: function (lt) { playKeys(Ex, lt); }, cam: function (u, a) { return camHomeKeys(Ex, u, a); } },
        { k: 'in', set: In, dur: 7.2, play: function (lt) { playIn(In, lt); }, cam: function (u, a) { return camHomeIn(In, u, a); } },
        Ex.yard ? { k: 'yard', set: Ex, dur: 6.6, play: function (lt) { playYard(Ex, lt); }, cam: function (u, a) { return hmMove(Ex.yard, u, a); } } : null,
        { k: 'end', set: Ex, dur: 9.4, play: function (lt) { playEnd(Ex, lt); }, cam: function (u, a) { return camHomeEnd(Ex, u, a); }, last: 1 }
      ].filter(Boolean);
      var at = 0; list.forEach(function (s, i) {
        s.grade = s.set.grade; s.at = at; s.fired = {};
        s.camO = s.set === Ex ? new (TH().PerspectiveCamera)(45, 1, 0.3, 9000) : new (TH().PerspectiveCamera)(50, 1, 0.05, 300);
        at += s.dur - (list[i + 1] && !s.cut ? HM_FX : 0);
      });
      S.total = list[list.length - 1].at + list[list.length - 1].dur;
      return list;
    }
    function flatPlan() { var at = 0; S.total = 0; return [['air', 7.6], ['walk', 6.2], ['keys', 5.8], ['in', 7.2], v.tier >= 3 ? ['yard', 6.6] : null, ['end', 9.4]].filter(Boolean).map(function (x) { var s = { k: x[0], dur: x[1], at: at, fired: {}, cut: 1, last: x[0] === 'end' }; at += x[1]; S.total = at; return s; }); }
    function camApply(cam, c, aspect) { cam.position.copy(c.p); cam.lookAt(c.t); cam.fov = c.fov; cam.aspect = aspect; cam.updateProjectionMatrix(); }
    function shotAt(t) { var i = 0; while (i < S.shots.length - 1 && t >= S.shots[i + 1].at) i++; return i; }
    function warm() { S.shots.forEach(function (s) { try { if (s.play) s.play(0.001); camApply(s.camO, s.cam(0, size(), 0), size()); s.set.update(0.0001, 0, s.camO); R.rd.compile(s.set.scene, s.camO); } catch (e) {} }); }
    function frame(t, dt, draw) {
      var aspect = size(), i = shotAt(t), sh = S.shots[i], nx = S.shots[i + 1];
      var lt = t - sh.at, u = clamp(lt / sh.dur, 0, 1);
      for (var si = 0; si <= i; si++) { var s0 = S.shots[si]; (words[s0.k] || []).forEach(function (q, j) { if (!s0.fired[j] && t - s0.at >= q[0]) { s0.fired[j] = 1; q[1](); } }); }
      if (S.flat) return;
      var mixK = (nx && !sh.cut && t > nx.at) ? clamp((t - nx.at) / HM_FX, 0, 1) : 0, B = null;
      if (sh.play) sh.play(lt);
      camApply(sh.camO, sh.cam(u, aspect, lt), aspect);
      sh.set.update(dt, t, sh.camO);
      var A = { scene: sh.set.scene, cam: sh.camO, grade: sh.grade };
      if (mixK > 0) {
        var lt2 = t - nx.at, u2 = clamp(lt2 / nx.dur, 0, 1);
        if (nx.play) nx.play(lt2);
        camApply(nx.camO, nx.cam(u2, aspect, lt2), aspect);
        if (nx.set !== sh.set) nx.set.update(dt, t, nx.camO);
        B = { scene: nx.set.scene, cam: nx.camO, grade: nx.grade };
      }
      if (!draw) return;
      var fadeK = sh.last ? clamp((lt - (sh.dur - 1.6)) / 1.4, 0, 1) : 0;
      gfxFrame(A, B, mixK, { t: t, fade: fadeK });
    }
    function finish(skipped) {
      if (S.done) return; S.done = true; cancelAnimationFrame(S.raf); fade.classList.remove('off');
      setTimeout(function () { teardown(); resolveP({ skipped: !!skipped }); }, skipped ? 450 : 300);
    }
    function teardown() {
      window.removeEventListener('resize', onResize);
      try { ['ext', 'in'].forEach(function (k) { var X = S.sets[k]; if (!X) return; (X.actors || []).forEach(function (a) { a.dispose(); }); if (X.scene) disposeTree(X.scene); if (X.env) X.env.dispose(); }); } catch (e) {}
      try { gfxDispose(); } catch (e) {}
      if (root.parentNode) root.remove();
      if (LIVE === api) LIVE = null;
      if (ctx.music) { try { ctx.music(ctx.after || 'menu'); } catch (e) {} }
    }
    function onResize() { if (R) size(); }
    skip.addEventListener('click', function (e) { e.stopPropagation(); ui.snd('tap'); finish(true); });
    var api = {
      promise: P,
      stop: function (now) { if (now) { S.done = true; cancelAnimationFrame(S.raf); teardown(); resolveP({ skipped: true }); } else finish(true); },
      at: function (t) { if (!S.shots) return false; var dt = 1 / 30; while (S.t + dt <= t) { S.t += dt; frame(S.t, dt, false); } frame(t, 0.0001, true); return true; },
      total: function () { return S.total; }, _sets: function () { return S.sets; }, _timing: function () { return S.tb; }, ready: null
    };
    LIVE = api;
    window.addEventListener('resize', onResize);
    var steps = [
      function () { if (!gfxInit(cv)) { S.flat = true; root.classList.add('flat'); return; } size(); },
      function () { if (!S.flat) S.sets.ext = buildEstate(v); },
      function () { if (!S.flat) S.sets.in = buildInside(v); },
      function () { if (S.flat) { S.shots = flatPlan(); return; } S.shots = plan(); warm(); }
    ];
    var t0 = performance.now();
    api.ready = new Promise(function (res) {
      var k = 0;
      (function next() {
        if (S.done) return res(false);
        var tk = performance.now();
        try { steps[k](); } catch (e) { if (window.console) console.warn('home build', e); S.flat = true; root.classList.add('flat'); if (!S.shots) { S.shots = flatPlan(); k = steps.length - 1; } }
        S.tb = S.tb || []; S.tb.push(Math.round(performance.now() - tk));
        k++; try { $ld.style.width = Math.round(k / steps.length * 100) + '%'; } catch (e) {}
        if (k < steps.length) return setTimeout(next, ctx.manual ? 0 : 16);
        res(true);
      })();
    }).then(function (ok) {
      if (!ok || S.done) return false;
      if (!ctx.manual && !S.flat) { try { frame(0, 0.0001, true); } catch (e) {} }
      if (ctx.music) { try { ctx.music('chosen'); } catch (e) {} }
      var wait = ctx.manual ? 0 : Math.max(0, 1600 - (performance.now() - t0));   // the SOLD! card stays up a moment
      return new Promise(function (res) { setTimeout(function () { intro.classList.add('off'); fade.classList.add('off'); res(true); }, wait); });
    }).then(function (ok) {
      if (!ok || ctx.manual) return ok;
      S.last = performance.now();
      var loop = function (ts) {
        if (S.done) return;
        S.raf = requestAnimationFrame(loop);
        var raw = (ts - S.last) / 1000, dt = clamp(raw, 0, 0.25); S.last = ts;
        S.ft += raw; S.fn++;
        if (S.fn >= 24) { if (S.ft / S.fn > 0.045 && S.q > 0.55) { S.q = Math.max(0.55, S.q * 0.8); size(); } S.ft = 0; S.fn = 0; }
        try {
          var n = Math.ceil(dt / 0.05), sub = dt / Math.max(1, n);
          for (var k = 1; k < n; k++) frame(S.t + sub * k, sub, false);
          S.t += dt;
          if (S.t >= S.total) { finish(false); return; }
          frame(S.t, sub, true);
        } catch (e) { if (window.console) console.warn('home frame', e); finish(false); }
      };
      S.raf = requestAnimationFrame(loop);
      return true;
    });
    return api;
  }
  // ------------------------------------------------------------------ v41 (Shine: "the 3d renders are a bit lazy, especially on the more
  // expensive houses, it feels flat and boring"). A kit of real architecture for the big homes: columns with bases and capitals,
  // window surrounds with sills, hoods and pediments, cornices with dentils, balustrades with urns, panelled doors with fanlights,
  // lanterns, topiary, parterres; reflections from the sky (an environment map), light washing up the walls at night and pools of
  // lamplight on the ground. Thousands of small pieces are batched into one mesh per material, so they cost a few draw calls.

  // ---- the kit: pieces go into a bucket per material; flush() merges each bucket into one mesh
  function hmKit(E) {
    var T = TH(), K = { b: {}, E: E };
    K.put = function (m, g, c) { var b = K.b[m.uuid] || (K.b[m.uuid] = { m: m, parts: [] }); b.parts.push([g, c || '#ffffff']); return g; };
    K.flush = function (parent) {
      Object.keys(K.b).forEach(function (k) {
        var b = K.b[k]; if (!b.parts.length) return;
        var ms = new T.Mesh(hmMerge(b.parts), b.m); ms.castShadow = !b.m.userData.noCast; ms.receiveShadow = !b.m.userData.noRecv; if (b.m.userData.ro != null) ms.renderOrder = b.m.userData.ro;
        (parent || E.root).add(ms);
      });
      K.b = {};
    };
    return K;
  }
  function hmMerge(parts) {
    var T = TH(), n = 0, gs = parts.map(function (p) { var g = p[0].index ? p[0].toNonIndexed() : p[0]; if (!g.attributes.normal) g.computeVertexNormals(); n += g.attributes.position.count; return g; });
    var P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3), o = 0, c = new T.Color();
    gs.forEach(function (g, i) {
      var p = g.attributes.position, nm = g.attributes.normal, uv = g.attributes.uv; c.set(parts[i][1]);
      P.set(p.array, o * 3); N.set(nm.array, o * 3); if (uv) U.set(uv.array, o * 2);
      for (var k = 0; k < p.count; k++) { C[(o + k) * 3] = c.r; C[(o + k) * 3 + 1] = c.g; C[(o + k) * 3 + 2] = c.b; }
      o += p.count; g.dispose();
    });
    var out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3)); out.setAttribute('uv', new T.BufferAttribute(U, 2)); out.setAttribute('color', new T.BufferAttribute(C, 3));
    out.computeBoundingSphere(); return out;
  }
  // a brush puts pieces into the kit in a local frame {x, y, z, ry}: x runs along a facade, z comes out of it, y is up
  function hmBr(K, F) {
    F = F || {}; var T = TH(), a = F.ry || 0, cy = Math.cos(a), sy = Math.sin(a), fx = F.x || 0, fy = F.y || 0, fz = F.z || 0;
    function place(g, x, y, z, ry, rx, rz) { if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x || 0, y || 0, z || 0); if (a) g.rotateY(a); g.translate(fx, fy, fz); return g; }
    var B = {
      K: K,
      geo: function (m, c, g, x, y, z, ry, rx, rz) { return K.put(m, place(g, x, y, z, ry, rx, rz), c); },
      box: function (m, c, w, h, d, x, y, z, ry, rx, rz) { return B.geo(m, c, boxG(w, h, d), x, y, z, ry, rx, rz); },
      cyl: function (m, c, r0, r1, h, seg, x, y, z, flat) { var g = new T.CylinderGeometry(r0, r1, h, seg || 12, 1, false); g.translate(0, h / 2, 0); if (flat) { g = g.toNonIndexed(); g.computeVertexNormals(); } return B.geo(m, c, g, x, y, z); },
      sub: function (x, y, z, ry) { return hmBr(K, { x: fx + x * cy + (z || 0) * sy, y: fy + (y || 0), z: fz - x * sy + (z || 0) * cy, ry: a + (ry || 0) }); },
      pt: function (x, y, z) { return [fx + x * cy + z * sy, fy + y, fz - x * sy + z * cy]; },
      ry: a
    };
    return B;
  }
  // fit a flat piece's uvs to its own size, n by m repeats (panes)
  function hmUVFit(g, nx, ny, ax) {
    g.computeBoundingBox(); var bb = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv, A = ax || 'xy';
    var i0 = A[0] === 'x' ? 0 : A[0] === 'y' ? 1 : 2, i1 = A[1] === 'x' ? 0 : A[1] === 'y' ? 1 : 2, mn = [bb.min.x, bb.min.y, bb.min.z], sz = [bb.max.x - bb.min.x || 1, bb.max.y - bb.min.y || 1, bb.max.z - bb.min.z || 1];
    for (var i = 0; i < p.count; i++) { var v = [p.getX(i), p.getY(i), p.getZ(i)]; uv.setXY(i, (v[i0] - mn[i0]) / sz[i0] * nx, (v[i1] - mn[i1]) / sz[i1] * ny); }
    return g;
  }
  function hmArchG(w, h, seg) { var T = TH(), s = new T.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return new T.ShapeGeometry(s, seg || 10); }
  // a wall with arched openings cut through it (a loggia, an arcade), extruded to a real depth
  function hmArcadeG(w, h, d, n, aw, ah, sill) {
    var T = TH(), s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
    var step = w / n;
    for (var i = 0; i < n; i++) { var cx = -w / 2 + step * (i + 0.5), r = aw / 2, y0 = sill || 0, hp = new T.Path(); hp.moveTo(cx - r, y0); hp.lineTo(cx - r, ah - r); hp.absarc(cx, ah - r, r, Math.PI, 0, true); hp.lineTo(cx + r, y0); hp.lineTo(cx - r, y0); s.holes.push(hp); }
    var g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -d / 2); return g;
  }
  function hmPedG(w, h, d) { var g = prismG(); g.scale(d, h, w); g.rotateY(Math.PI / 2); return g; }   // a gable triangle facing +z: w wide, h tall, d deep
  function hmLathe(pts, seg, s) { var T = TH(); return new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0] * (s || 1), p[1] * (s || 1)); }), seg || 10); }

  // ---- textures
  function hmTileTex(base) {   // barrel roof tiles
    var c = mk(256, 256), g = c.getContext('2d'), r = rng(hash('tile' + base)); g.fillStyle = mixHex(base, '#000000', 0.35); g.fillRect(0, 0, 256, 256);
    for (var y = 0; y < 256; y += 32) for (var x = 0; x < 256; x += 32) {
      var cc = mixHex(base, r() < 0.5 ? '#ffd0a0' : '#7a2a10', r() * 0.35), gr = g.createLinearGradient(x, 0, x + 32, 0);
      gr.addColorStop(0, mixHex(cc, '#000000', 0.45)); gr.addColorStop(0.35, mixHex(cc, '#ffffff', 0.18)); gr.addColorStop(0.7, cc); gr.addColorStop(1, mixHex(cc, '#000000', 0.5));
      g.fillStyle = gr; g.fillRect(x + 1, y, 30, 30); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, y + 28, 32, 4);
    }
    return c;
  }
  function hmSlateTex(base) {
    var c = mk(256, 256), g = c.getContext('2d'), r = rng(hash('slate' + base)); g.fillStyle = mixHex(base, '#000000', 0.4); g.fillRect(0, 0, 256, 256);
    for (var y = 0; y < 256; y += 16) for (var x = (y / 16 % 2) * 12; x < 268; x += 24) { g.fillStyle = mixHex(base, r() < 0.5 ? '#ffffff' : '#000000', r() * 0.18); g.fillRect(x - 12 + 1, y + 1, 22, 15); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x - 11, y + 1, 20, 2); }
    return c;
  }
  function hmDoorTex(colr, glass) {   // a panelled door leaf (or one with glass panes)
    var c = mk(128, 320), g = c.getContext('2d'); g.fillStyle = colr; g.fillRect(0, 0, 128, 320);
    var dk = mixHex(colr, '#000000', 0.35), lt = mixHex(colr, '#ffffff', 0.22);
    var pans = glass ? [[16, 16, 96, 190, 1], [16, 222, 96, 82, 0]] : [[16, 16, 96, 82, 0], [16, 114, 96, 82, 0], [16, 212, 96, 92, 0]];
    pans.forEach(function (p) {
      g.fillStyle = dk; g.fillRect(p[0], p[1], p[2], p[3]); g.fillStyle = lt; g.fillRect(p[0] + 4, p[1] + 4, p[2] - 4, p[3] - 4);
      if (p[4]) { var gr = g.createLinearGradient(0, p[1], 0, p[1] + p[3]); gr.addColorStop(0, '#ffe8b8'); gr.addColorStop(1, '#ffc878'); g.fillStyle = gr; g.fillRect(p[0] + 8, p[1] + 8, p[2] - 16, p[3] - 16); g.fillStyle = colr; g.fillRect(62, p[1] + 8, 4, p[3] - 16); for (var k = 1; k < 4; k++) g.fillRect(p[0] + 8, p[1] + 8 + k * (p[3] - 16) / 4, p[2] - 16, 3); }
      else { g.fillStyle = colr; g.fillRect(p[0] + 10, p[1] + 10, p[2] - 20, p[3] - 20); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(p[0] + 10, p[1] + 10, p[2] - 20, 3); }
    });
    return c;
  }
  // a lit room seen through big glass: a warm back wall, downlights, a sofa, a lamp, a plant, a picture
  function hmRoomTex(seed, warm) {
    var c = mk(256, 160), g = c.getContext('2d'), r = rng(hash('room' + seed)), e = mk(256, 160), q = e.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, warm ? '#f8d8a8' : '#e8dcc8'); gr.addColorStop(0.75, warm ? '#c89a68' : '#b8a890'); gr.addColorStop(1, '#6a5040'); g.fillStyle = gr; g.fillRect(0, 0, 256, 160);
    g.fillStyle = 'rgba(255,250,235,0.9)'; for (var d = 0; d < 6; d++) { var dx = 20 + d * 44; var dg = g.createRadialGradient(dx, 6, 1, dx, 30, 40); dg.addColorStop(0, 'rgba(255,240,210,0.9)'); dg.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = dg; g.fillRect(dx - 40, 0, 80, 70); }
    for (var k = 0; k < 2; k++) {
      var ox = k * 128 + r() * 20;
      g.fillStyle = pick(r, ['#2a2a30', '#4a3a30', '#e8e0d0', '#3a4a5a']); g.fillRect(ox + 18, 104, 66, 22); g.fillRect(ox + 18, 92, 66, 14); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(ox + 18, 120, 66, 6);
      g.fillStyle = '#20180f'; g.fillRect(ox + 96, 70, 2, 56); g.fillStyle = '#fff0c8'; g.beginPath(); g.moveTo(ox + 89, 72); g.lineTo(ox + 105, 72); g.lineTo(ox + 101, 60); g.lineTo(ox + 93, 60); g.fill();
      g.fillStyle = pick(r, ['#2a5a6a', '#8a3a2a', '#c89a4a', '#3a3a6a']); g.fillRect(ox + 34, 40, 34, 26); g.strokeStyle = '#c8a860'; g.lineWidth = 2; g.strokeRect(ox + 34, 40, 34, 26);
      g.fillStyle = '#2f4a26'; g.beginPath(); g.arc(ox + 8, 96, 12, 0, 7); g.fill(); g.fillRect(ox + 4, 104, 8, 22);
    }
    g.fillStyle = '#3a2a20'; g.fillRect(0, 126, 256, 34);
    g.fillStyle = 'rgba(20,20,24,0.9)'; g.fillRect(0, 0, 256, 3); g.fillRect(126, 0, 4, 160); g.fillRect(0, 0, 3, 160); g.fillRect(253, 0, 3, 160);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(30, 0); g.lineTo(90, 0); g.lineTo(20, 160); g.lineTo(-40, 160); g.fill();
    q.drawImage(c, 0, 0); q.fillStyle = 'rgba(0,0,0,0.45)'; q.fillRect(0, 0, 256, 160);
    return { map: cvTex(c, [1, 1]), em: cvTex(e, [1, 1]) };
  }
  function hmRoomMat(seed, base, warm) { var tx = hmRoomTex(seed, warm); var m = std({ map: tx.map, emissive: '#ffffff', emissiveMap: tx.em, emissiveIntensity: base, roughness: 0.12, metalness: 0.2 }); m.userData.base = base; return m; }
  function hmWashTex() {
    var c = mk(64, 128), g = c.getContext('2d'), gr = g.createLinearGradient(0, 128, 0, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    g.globalCompositeOperation = 'destination-in'; var sg = g.createLinearGradient(0, 0, 64, 0); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.5, 'rgba(0,0,0,1)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(0, 0, 64, 128);
    return cvTex(c);
  }
  function hmLeafTex(base) {   // clipped foliage: clumps of light and dark leaves
    var c = mk(128, 128), g = c.getContext('2d'), r = rng(hash('leaf' + base)); g.fillStyle = base; g.fillRect(0, 0, 128, 128);
    for (var i = 0; i < 700; i++) { g.fillStyle = mixHex(base, r() < 0.55 ? '#000000' : '#d8f0a0', r() * 0.35); var x = r() * 128, y = r() * 128, s = 2 + r() * 4; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
    return cvTex(c, [1, 1]);
  }

  // ---- materials every estate shares (vertex-coloured, so one material serves many colours)
  function hmKitMats(E) {
    var T = TH(), M = {};
    M.st = std({ vertexColors: true, roughness: 0.72 });                           // stone and painted trim
    M.sm = std({ vertexColors: true, roughness: 0.32, metalness: 0.05 });          // polished: marble, lacquer
    M.mt = std({ vertexColors: true, roughness: 0.32, metalness: 0.85 });          // metal: iron, bronze, gold
    M.lf = std({ vertexColors: true, roughness: 0.95, map: hmLeafTex('#9aa890') }); // clipped hedges and topiary
    M.lf.userData.envOff = 1;
    M.car = E.carM = std({ vertexColors: true, roughness: 0.16, metalness: 0.55 });   // car paint
    M.fab = std({ vertexColors: true, roughness: 0.95 });                          // cushions, awnings
    M.gl = new T.MeshBasicMaterial({ vertexColors: true }); M.gl.userData.noCast = 1; M.gl.userData.base = 0.55; E.glowMs.push(M.gl);   // lantern glass, LED strips
    M.pud = new T.MeshBasicMaterial({ map: glowTex(), color: col('#ffcf8a'), transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false, fog: true, vertexColors: true });
    M.pud.userData.noCast = 1; M.pud.userData.noRecv = 1; M.pud.userData.ro = 1; E.puds.push(M.pud);   // pools of lamplight on the ground
    M.wash = new T.MeshBasicMaterial({ map: hmWashTex(), color: col('#ffffff'), transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false, fog: true, vertexColors: true, side: T.DoubleSide });
    M.wash.userData.noCast = 1; M.wash.userData.noRecv = 1; M.wash.userData.ro = 2; E.washMs.push(M.wash);   // light washing up a wall
    return M;
  }

  // ---- the environment: what shiny things reflect (the estate's own sky), and a warm room for the interiors
  function hmEnvFrom(scene) {
    var T = TH(); if (!R || !R.rd || !T.PMREMGenerator) return null;
    try { var pm = new T.PMREMGenerator(R.rd); var rt = pm.fromScene(scene, 0.035, 0.1, 200); pm.dispose(); R.rd.setRenderTarget(null); return rt; } catch (e) { return null; }
  }
  function hmSkyEnv(L, sd, o) {   // the sky as plain vertex colours (a ShaderMaterial would not survive PMREM's RGBE target)
    var T = TH(), es = new T.Scene(), g = new T.SphereGeometry(50, 48, 24), p = g.attributes.position, cl = [], v = new T.Vector3();
    var zen = col(L.zen), hor = col(L.hor), gnd = col(mixHex(L.gnd, L.fog, 0.4)), sun = col(L.sun), c = new T.Color(), sk = (o && o.k) || 1;
    for (var i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      if (v.y >= 0) c.copy(hor).lerp(zen, Math.pow(v.y, 0.45)); else c.copy(hor).lerp(gnd, clamp(-v.y * 4, 0, 1));
      var s = Math.max(0, v.dot(sd)); c.r += sun.r * (Math.pow(s, 6) * 0.9 + Math.pow(s, 60) * 2.5) * (L.glow || 0.5) * 0.6; c.g += sun.g * (Math.pow(s, 6) * 0.9 + Math.pow(s, 60) * 2.5) * (L.glow || 0.5) * 0.6; c.b += sun.b * (Math.pow(s, 6) * 0.9 + Math.pow(s, 60) * 2.5) * (L.glow || 0.5) * 0.6;
      cl.push(c.r * sk, c.g * sk, c.b * sk);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
    es.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    var rt = hmEnvFrom(es); disposeTree(es); return rt;
  }
  function hmRoomEnv(warm, bright) {
    var T = TH(), es = new T.Scene(), w = col(warm || '#d8c0a0').multiplyScalar(0.55);
    var box = new T.Mesh(new T.BoxGeometry(20, 10, 20), new T.MeshBasicMaterial({ color: w, side: T.BackSide })); box.position.y = 3; es.add(box);
    var fl = new T.Mesh(new T.PlaneGeometry(20, 20), new T.MeshBasicMaterial({ color: col(warm || '#d8c0a0').multiplyScalar(0.25) })); fl.rotation.x = -Math.PI / 2; fl.position.y = -1.9; es.add(fl);
    [[0, 7.9, 0, 6, 6, 1], [-9.9, 3, 0, 8, 4, 0], [6, 7.9, -6, 2, 2, 1], [-6, 7.9, 6, 2, 2, 1]].forEach(function (p) {
      var pl = new T.Mesh(new T.PlaneGeometry(p[3], p[4]), new T.MeshBasicMaterial({ color: col(bright || '#fff2dc').multiplyScalar(p[5] ? 2.2 : 1.4), side: T.DoubleSide }));
      pl.position.set(p[0], p[1], p[2]); if (p[5]) pl.rotation.x = Math.PI / 2; else pl.rotation.y = Math.PI / 2; es.add(pl);
    });
    var rt = hmEnvFrom(es); disposeTree(es); return rt;
  }

  // ---- architecture
  // a window: glass (with panes), a surround, a sill, and a hood: 'cornice' | 'ped' (a little pediment) | 'arch' | 'key' | 'none'
  // o: { glass, m, c, hood, shut (a material for louvred shutters), bal (iron balconette), mt, cols, rows, t, d }
  function hmWindow(B, x, y, w, h, o) {
    var T = TH(), m = o.m, c = o.c || '#fbf8f2', t = o.t || 0.16, d = o.d || 0.16, arch = o.hood === 'arch';
    var g = arch ? hmArchG(w, h) : new T.PlaneGeometry(w, h); if (!arch) g.translate(0, h / 2, 0);
    hmUVFit(g, o.cols || Math.max(1, Math.round(w / 0.85)), o.rows || Math.max(1, Math.round(h / 1.25)));
    B.geo(o.glass, '#ffffff', g, x, y, 0.04);
    if (o.bare) return;
    var sh = arch ? h - w / 2 : h;
    B.box(m, c, t, sh, d, x - w / 2 - t / 2, y, d / 2); B.box(m, c, t, sh, d, x + w / 2 + t / 2, y, d / 2);
    if (arch) { var tor = new T.TorusGeometry(w / 2 + t / 2, t * 0.6, 5, 16, Math.PI); tor.scale(1, 1, d / (t * 1.2)); B.geo(m, c, tor, x, y + sh, d / 2); B.box(m, c, 0.26, 0.42, d + 0.08, x, y + h - 0.1, (d + 0.08) / 2); }
    else B.box(m, c, w + 2 * t, t, d, x, y + h, d / 2);
    B.box(m, c, w + 2 * t + 0.28, 0.12, d + 0.16, x, y - 0.12, (d + 0.16) / 2);
    var top = y + h + (arch ? 0 : t);
    if (o.hood === 'cornice' || o.hood === 'ped') { B.box(m, c, w + 2 * t + 0.36, 0.16, d + 0.16, x, top, (d + 0.16) / 2); B.box(m, c, w + 2 * t + 0.5, 0.07, d + 0.24, x, top + 0.16, (d + 0.24) / 2); }
    if (o.hood === 'ped') B.geo(m, c, hmPedG(w + 2 * t + 0.5, 0.5 + w * 0.1, d + 0.18), x, top + 0.23, (d + 0.18) / 2);
    if (o.hood === 'key') { B.box(m, c, w + 2 * t + 0.2, 0.1, d + 0.06, x, top, (d + 0.06) / 2); B.box(m, c, 0.3, 0.5, d + 0.1, x, top - 0.36, (d + 0.1) / 2); }
    if (o.shut) [-1, 1].forEach(function (s) { B.geo(o.shut, '#ffffff', boxG(w * 0.52, sh, 0.06), x + s * (w / 2 + t + w * 0.26 + 0.04), y, 0.05); });
    if (o.bal) {
      var bm = o.mt, bc = o.balC || '#1c1c20', bw = w + 2 * t + 0.3;
      B.box(m, c, bw + 0.2, 0.12, 0.62, x, y - 0.12, 0.31);
      B.box(bm, bc, bw, 0.05, 0.05, x, y + 0.92, 0.58); B.box(bm, bc, 0.05, 0.92, 0.56, x - bw / 2, y, 0.3); B.box(bm, bc, 0.05, 0.92, 0.56, x + bw / 2, y, 0.3);
      for (var bx = -bw / 2 + 0.12; bx < bw / 2; bx += 0.13) B.box(bm, bc, 0.025, 0.92, 0.025, x + bx, y, 0.58);
    }
  }
  // a row of the same window, n of them, centred on cx, spaced sp apart
  function hmWinRow2(B, n, cx, y, w, h, sp, o) { for (var i = 0; i < n; i++) hmWindow(B, cx + (i - (n - 1) / 2) * sp, y, w, h, o); }
  // a cornice round a block w by d (centred at cx, cz in the brush's frame) at height y: three steps out and a row of dentils
  function hmCornice(B, m, c, cx, cz, w, d, y, s, dent) {
    s = s || 1;
    B.box(m, c, w + 0.16 * s, 0.32 * s, d + 0.16 * s, cx, y, cz);
    B.box(m, c, w + 0.5 * s, 0.14 * s, d + 0.5 * s, cx, y + 0.32 * s + 0.16 * s, cz);
    B.box(m, c, w + 0.8 * s, 0.24 * s, d + 0.8 * s, cx, y + 0.62 * s, cz);
    if (dent !== false) {
      var dy = y + 0.32 * s, dd = 0.16 * s, step = 0.3 * s;
      for (var x = -w / 2 - 0.1 * s; x <= w / 2 + 0.1 * s; x += step) B.box(m, c, 0.13 * s, dd, 0.13 * s, cx + x, dy, cz + d / 2 + 0.14 * s);
      for (var z = -d / 2; z <= d / 2 + 0.01; z += step) { B.box(m, c, 0.13 * s, dd, 0.13 * s, cx - w / 2 - 0.14 * s, dy, cz + z); B.box(m, c, 0.13 * s, dd, 0.13 * s, cx + w / 2 + 0.14 * s, dy, cz + z); }
    }
  }
  // a band round a block (a string course between floors)
  function hmBand(B, m, c, cx, cz, w, d, y, h, out) { B.box(m, c, w + (out || 0.16), h || 0.22, d + (out || 0.16), cx, y, cz); }
  // a balustrade along x from x - len/2 to x + len/2, at height y, out at z; posts every `post` metres, an urn on each post if urn
  function hmBalus(B, m, c, len, x, y, z, o) {
    o = o || {}; var T = TH(), h = o.h || 1.0, sp = o.sp || 0.3, post = o.post || 0, gap = o.gap || 0;
    B.box(m, c, len, 0.18, 0.46, x, y, z); B.box(m, c, len + 0.06, 0.14, 0.5, x, y + h - 0.14, z);
    var bal = function (bx) {
      if (gap && Math.abs(bx - x) < gap / 2) return;
      var lo = new T.CylinderGeometry(0.1, 0.05, (h - 0.32) * 0.55, 6, 1, true), hi = new T.CylinderGeometry(0.05, 0.1, (h - 0.32) * 0.45, 6, 1, true);
      lo.translate(0, (h - 0.32) * 0.275, 0); hi.translate(0, (h - 0.32) * (0.55 + 0.225), 0);
      B.geo(m, c, lo, bx, y + 0.18, z); B.geo(m, c, hi, bx, y + 0.18, z);
    };
    for (var bx = x - len / 2 + sp / 2; bx < x + len / 2; bx += sp) bal(bx);
    if (post) for (var px = x - len / 2; px <= x + len / 2 + 0.01; px += post) {
      if (gap && Math.abs(px - x) < gap / 2) continue;
      B.box(m, c, 0.46, h + 0.06, 0.56, px, y, z); B.box(m, c, 0.58, 0.1, 0.66, px, y + h, z);
      if (o.urn) hmUrn(B, m, c, px, y + h + 0.1, z, o.urn);
    }
    if (gap) [-1, 1].forEach(function (s) { B.box(m, c, 0.56, h + 0.1, 0.62, x + s * gap / 2, y, z); B.box(m, c, 0.66, 0.1, 0.72, x + s * gap / 2, y + h + 0.1, z); if (o.urn) hmUrn(B, m, c, x + s * gap / 2, y + h + 0.2, z, o.urn); });
  }
  function hmUrn(B, m, c, x, y, z, s) { B.geo(m, c, hmLathe([[0, 0], [0.16, 0], [0.16, 0.06], [0.08, 0.1], [0.07, 0.2], [0.2, 0.3], [0.25, 0.45], [0.2, 0.58], [0.26, 0.62], [0.24, 0.66], [0.08, 0.7], [0.05, 0.8], [0, 0.84]], 10, s || 1), x, y, z); }
  function hmFinial(B, m, c, x, y, z, s) { s = s || 1; var T = TH(); B.cyl(m, c, 0.12 * s, 0.16 * s, 0.3 * s, 8, x, y, z); var sp = new T.SphereGeometry(0.2 * s, 10, 8); sp.translate(0, 0.48 * s, 0); B.geo(m, c, sp, x, y, z); var cn = new T.ConeGeometry(0.06 * s, 0.5 * s, 8); cn.translate(0, 0.9 * s, 0); B.geo(m, c, cn, x, y, z); }
  // a column: plinth, base moulding, a fluted shaft, and a capital ('tus' plain, 'ion' ionic with volutes, 'cor' corinthian leaves)
  function hmCol(B, m, c, x, z, h, r, o) {
    o = o || {}; var T = TH(), cap = o.cap || 'ion', cm = o.capM || m, cc = o.capC || c, y = o.y || 0;
    B.box(m, c, r * 2.7, r * 0.5, r * 2.7, x, y, z);
    var tb = new T.TorusGeometry(r * 1.06, r * 0.16, 6, 18); tb.rotateX(Math.PI / 2); B.geo(m, c, tb, x, y + r * 0.62, z);
    var top = cap === 'cor' ? r * 2.1 : r * 0.9, sh = h - r * 0.75 - top;
    B.cyl(m, c, r * 0.86, r, sh, 18, x, y + r * 0.6, z, true);
    var ty = y + r * 0.6 + sh;
    var ring = new T.TorusGeometry(r * 0.9, r * 0.08, 5, 18); ring.rotateX(Math.PI / 2); B.geo(cm, cc, ring, x, ty + r * 0.02, z);
    if (cap === 'cor') {
      B.cyl(cm, cc, r * 1.3, r * 0.9, r * 1.6, 14, x, ty, z);
      for (var i = 0; i < 8; i++) { var a = i / 8 * 6.283, lf = new T.ConeGeometry(r * 0.32, r * 0.9, 4); lf.rotateZ(Math.PI); lf.rotateX(-0.5); lf.rotateY(-a + Math.PI / 2); lf.translate(Math.cos(a) * r * 1.0, r * 0.75, Math.sin(a) * r * 1.0); B.geo(cm, cc, lf, x, ty, z); }
      B.box(cm, cc, r * 2.9, r * 0.4, r * 2.9, x, ty + r * 1.6, z);
    } else if (cap === 'ion') {
      B.cyl(cm, cc, r * 1.15, r * 0.9, r * 0.36, 14, x, ty, z);
      [-1, 1].forEach(function (s) { var v = new T.CylinderGeometry(r * 0.3, r * 0.3, r * 2.5, 12); v.rotateX(Math.PI / 2); B.geo(cm, cc, v, x + s * r * 1.05, ty + r * 0.42, z); });
      B.box(cm, cc, r * 2.8, r * 0.22, r * 2.8, x, ty + r * 0.68, z);
    } else { B.cyl(cm, cc, r * 1.2, r * 0.9, r * 0.4, 14, x, ty, z); B.box(cm, cc, r * 2.6, r * 0.3, r * 2.6, x, ty + r * 0.4, z); }
  }
  // a pediment with its raking cornices, w wide, h tall, d deep, sitting on y, its face at z
  function hmPedi(B, m, c, w, h, d, x, y, z) {
    B.geo(m, c, hmPedG(w, h, d), x, y, z - d / 2 + d / 2);
    var L = Math.hypot(w / 2, h), ang = Math.atan2(h, w / 2);
    [-1, 1].forEach(function (s) { B.box(m, c, L + 0.5, 0.36, d + 0.5, x + s * w / 4, y + h / 2 - 0.18, z, 0, 0, -s * ang); });
    B.box(m, c, w + 0.5, 0.36, d + 0.5, x, y - 0.36, z);
  }
  // quoins: alternating blocks up a corner (dx: which way the corner faces)
  function hmQuoins(B, m, c, x, z, y0, h, s) { for (var y = y0, i = 0; y < y0 + h - 0.4; y += 0.62, i++) B.box(m, c, (i % 2 ? 0.7 : 1.0) * (s || 1), 0.56, (i % 2 ? 1.0 : 0.7) * (s || 1), x, y, z); }
  // a door: two panelled (or glazed) leaves, an architrave, a fanlight, brass handles, a lantern each side
  function hmDoor(E, B, x, y, w, h, o) {
    var T = TH(), Mk = E.km, c = o.c || '#fbf8f2', m = o.m || Mk.st;
    var dm = std({ map: cvTex(hmDoorTex(o.col || '#2a1a12', o.glazed)), roughness: 0.35, metalness: 0.1 });
    [-1, 1].forEach(function (s) { var g = new T.PlaneGeometry(w / 2, h); g.translate(0, h / 2, 0); B.geo(dm, '#ffffff', g, x + s * w / 4, y, 0.05); B.box(Mk.mt, '#d8b060', 0.05, 0.4, 0.07, x + s * 0.12, y + h * 0.45, 0.1); });
    B.box(m, c, 0.3, h, 0.3, x - w / 2 - 0.15, y, 0.15); B.box(m, c, 0.3, h, 0.3, x + w / 2 + 0.15, y, 0.15);
    if (o.fan) {
      var fg = new T.CircleGeometry(w / 2, 16, 0, Math.PI); hmUVFit(fg, 1, 1); B.geo(Mk.gl, '#ffd890', fg, x, y + h, 0.05);
      var ft = new T.TorusGeometry(w / 2 + 0.15, 0.17, 5, 16, Math.PI); ft.scale(1, 1, 1.6); B.geo(m, c, ft, x, y + h, 0.16);
      for (var i = 1; i < 6; i++) { var a = i / 6 * Math.PI; B.box(m, c, 0.04, w / 2, 0.04, x, y + h, 0.07, 0, 0, Math.PI / 2 - a); }
      B.box(m, c, 0.34, 0.5, 0.36, x, y + h + w / 2 - 0.16, 0.18);
    } else B.box(m, c, w + 0.7, 0.34, 0.36, x, y + h, 0.18);
    if (o.lanterns !== false) [-1, 1].forEach(function (s) { hmSconce(E, B, x + s * (w / 2 + (o.lx || 0.9)), y + h * 0.62); });
  }
  function hmSconce(E, B, x, y) {
    var Mk = E.km, p = B.pt(x, y + 0.35, 0.36);
    B.box(Mk.mt, '#1a1a1e', 0.08, 0.36, 0.3, x, y + 0.08, 0.15); B.box(Mk.gl, '#ffdca0', 0.26, 0.38, 0.26, x, y + 0.18, 0.36);
    var cap = new (TH().ConeGeometry)(0.24, 0.22, 4); cap.rotateY(Math.PI / 4); B.geo(Mk.mt, '#1a1a1e', cap, x, y + 0.67, 0.36);
    hmLamp(E, p[0], p[1], p[2], E.root, 1.4, '#ffd08a');
    hmWash2(E, B, x, y - 0.4, 0.4, 1.6, 2.6, '#ffc880', 0.5);
  }
  // a lamp post: a stone or iron base, a fluted post, a lantern; and the light it throws on the ground
  function hmLantern(E, B, x, z, h, o) {
    o = o || {}; var T = TH(), Mk = E.km, ic = o.c || '#18181c', y = o.y || 0;
    B.box(Mk.mt, ic, 0.42, 0.5, 0.42, x, y, z); B.cyl(Mk.mt, ic, 0.07, 0.11, h - 0.5, 8, x, y + 0.5, z, true);
    B.box(Mk.mt, ic, 0.4, 0.06, 0.4, x, y + h, z); B.box(Mk.gl, '#ffdca0', 0.32, 0.5, 0.32, x, y + h + 0.06, z);
    var cap = new T.ConeGeometry(0.3, 0.3, 4); cap.rotateY(Math.PI / 4); B.geo(Mk.mt, ic, cap, x, y + h + 0.71, z); hmFinial(B, Mk.mt, ic, x, y + h + 0.85, z, 0.4);
    var p = B.pt(x, y + h + 0.32, z); hmLamp(E, p[0], p[1], p[2], E.root, o.glow || 2.2, '#ffd29a');
    if (o.pud !== false) hmPud(E, B, x, z, o.pud || 4.2, y);
  }
  function hmPud(E, B, x, z, s, y) { var g = new (TH().PlaneGeometry)(s, s); g.rotateX(-Math.PI / 2); B.geo(E.km.pud, '#ffffff', g, x, (y || 0) + 0.04, z); }
  // a wash of light up a wall: a soft additive plane standing on y, w wide, h tall, z out from the wall (fades in with the lights)
  function hmWash2(E, B, x, y, z, w, h, colr, k) { var g = new (TH().PlaneGeometry)(w, h); g.translate(0, h / 2, 0); B.geo(E.km.wash, mixHex('#000000', colr || '#ffd8a0', k == null ? 1 : k), g, x, y, z); }
  // topiary: a pot and a clipped shape ('cone', 'ball', 'spiral', 'lollipop')
  function hmTopi(E, B, x, z, s, kind, o) {
    o = o || {}; var T = TH(), Mk = E.km, pc = o.pot || '#e8e2d6', lc = o.leaf || '#3a6630', y = o.y || 0;
    if (o.pot !== false) { B.geo(Mk.st, pc, hmLathe([[0, 0], [0.32, 0], [0.36, 0.08], [0.3, 0.12], [0.42, 0.62], [0.48, 0.66], [0.46, 0.72], [0, 0.72]], 12, s), x, y, z); y += 0.7 * s; }
    if (kind === 'cone') { var cn = new T.ConeGeometry(0.62 * s, 2.0 * s, 10); cn.translate(0, 1.0 * s, 0); B.geo(Mk.lf, lc, cn, x, y, z); }
    else if (kind === 'spiral') { for (var i = 0; i < 4; i++) { var sp = new T.IcosahedronGeometry(0.55 * s * (1 - i * 0.2), 1); sp.scale(1, 0.62, 1); B.geo(Mk.lf, lc, sp, x, y + (0.38 + i * 0.6) * s, z); } }
    else if (kind === 'lollipop') { B.cyl(Mk.st, '#5a4030', 0.04 * s, 0.05 * s, 1.0 * s, 6, x, y, z); var lb = new T.IcosahedronGeometry(0.55 * s, 1); lb.translate(0, 1.4 * s, 0); B.geo(Mk.lf, lc, lb, x, y, z); }
    else { var b = new T.IcosahedronGeometry(0.6 * s, 1); b.translate(0, 0.55 * s, 0); B.geo(Mk.lf, lc, b, x, y, z); }
  }
  function hmHedge2(E, B, w, h, d, x, z, c, y) { B.box(E.km.lf, c || '#2f5a28', w, h, d, x, y || 0, z); }
  // a bed of flowers: little coloured clumps scattered over w by d
  function hmFlowers(E, B, w, d, x, z, cols, n, y) {
    var T = TH(), r = rng(hash('fl' + x + ':' + z + ':' + w)); n = n || Math.round(w * d * 2.2);
    for (var i = 0; i < n; i++) { var g = new T.IcosahedronGeometry(0.16 + r() * 0.12, 0); g.scale(1, 0.7, 1); B.geo(E.km.lf, pick(r, cols), g, x + (r() - 0.5) * w, (y || 0) + 0.16, z + (r() - 0.5) * d); }
  }
  // a formal garden: a flat pattern (gravel, lawn and beds), hedges round it and through it, topiaries at the corners, an urn in the middle
  function hmParterre(E, B, w, d, x, z, o) {
    o = o || {}; var T = TH(), hc = o.hedge || '#2a5224';
    var cv = cvm(w, d, 24, function (g) {
      g.fillStyle = '#d8ccb0'; g.fillRect(0, 0, w, d);
      var r = rng(hash('pt' + w + d)); for (var i = 0; i < 1600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.12)'; g.fillRect(r() * w, r() * d, 0.06, 0.06); }
      var q = [[0.6, 0.6, w / 2 - 1.2, d / 2 - 1.2], [w / 2 + 0.6, 0.6, w / 2 - 1.2, d / 2 - 1.2], [0.6, d / 2 + 0.6, w / 2 - 1.2, d / 2 - 1.2], [w / 2 + 0.6, d / 2 + 0.6, w / 2 - 1.2, d / 2 - 1.2]];
      q.forEach(function (b, i) {
        g.fillStyle = '#4e8a3a'; g.fillRect(b[0], b[1], b[2], b[3]);
        g.fillStyle = (o.bed || ['#c84a6a', '#e8d070', '#8a5ac8', '#f0f0f0'])[i % (o.bed ? o.bed.length : 4)]; g.beginPath(); g.ellipse(b[0] + b[2] / 2, b[1] + b[3] / 2, b[2] * 0.3, b[3] * 0.3, 0, 0, 7); g.fill();
      });
    });
    var pl = new T.PlaneGeometry(w, d); pl.rotateX(-Math.PI / 2); var pm = std({ map: cvTex(cv), roughness: 0.95 });
    B.geo(pm, '#ffffff', pl, x, (o.y || 0) + 0.025, z);
    var y = o.y || 0;
    hmHedge2(E, B, w, 0.55, 0.4, x, z - d / 2, hc, y); hmHedge2(E, B, w, 0.55, 0.4, x, z + d / 2, hc, y); hmHedge2(E, B, 0.4, 0.55, d, x - w / 2, z, hc, y); hmHedge2(E, B, 0.4, 0.55, d, x + w / 2, z, hc, y);
    [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) {
      var cx = x + sx * w / 4, cz = z + sz * d / 4, rr = Math.min(w, d) * 0.15;
      for (var a = 0; a < 12; a++) { var an = a / 12 * 6.283; B.box(E.km.lf, hc, rr * 0.55, 0.42, 0.34, cx + Math.cos(an) * rr, y, cz + Math.sin(an) * rr, -an + Math.PI / 2); }
      hmTopi(E, B, x + sx * (w / 2), z + sz * (d / 2), 0.8, o.topi || 'cone', { pot: false, leaf: '#2e5a26', y: y });
    }); });
    if (o.mid !== false) { B.box(E.km.st, '#e8e2d6', 1.0, 0.8, 1.0, x, y, z); hmUrn(B, E.km.st, '#e8e2d6', x, y + 0.8, z, 1.3); }
  }
  // a parked car, a bit better than a box: a low body with a tapered cabin, wheels with rims, lamps that glow
  function hmCar2(E, B, x, z, ry, colr, kind) {
    var T = TH(), Mk = E.km, b = B.sub(x, 0, z, ry), low = kind === 'super';
    var bh = low ? 0.55 : 0.7, cw = low ? 1.5 : 1.6, L = low ? 4.5 : 4.9;
    var body = new T.Shape(); body.moveTo(-L / 2, 0.25); body.lineTo(L / 2 - 0.2, 0.25); body.quadraticCurveTo(L / 2 + 0.05, 0.3, L / 2, bh * 0.75); body.lineTo(L / 2 - 0.5, bh + 0.25); body.lineTo(-L / 2 + 0.3, bh + 0.3); body.quadraticCurveTo(-L / 2, bh + 0.2, -L / 2, 0.25);
    var bg = new T.ExtrudeGeometry(body, { depth: 1.9, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }); bg.translate(0, 0, -0.95); bg.rotateY(-Math.PI / 2);
    b.geo(E.carM || Mk.mt, colr, bg, 0, 0, 0);
    var cab = new T.Shape(), cy = bh + 0.25, ch = low ? 0.42 : 0.55, cl = low ? 1.9 : 2.4; cab.moveTo(-cl / 2 - 0.3, cy); cab.lineTo(cl / 2 + 0.6, cy); cab.lineTo(cl / 2 - 0.1, cy + ch); cab.lineTo(-cl / 2 + 0.2, cy + ch); cab.lineTo(-cl / 2 - 0.3, cy);
    var cg = new T.ExtrudeGeometry(cab, { depth: cw, bevelEnabled: false }); cg.translate(0, 0, -cw / 2); cg.rotateY(-Math.PI / 2); b.geo(Mk.sm, '#10141c', cg, 0, 0, -0.2);
    [[-0.98, 1.45], [0.98, 1.45], [-0.98, -1.45], [0.98, -1.45]].forEach(function (w) { var c = new T.CylinderGeometry(0.36, 0.36, 0.26, 16); c.rotateZ(Math.PI / 2); b.geo(Mk.sm, '#141418', c, w[0], 0.36, w[1]); var rm = new T.CylinderGeometry(0.22, 0.22, 0.28, 10); rm.rotateZ(Math.PI / 2); b.geo(Mk.mt, '#c8c8d0', rm, w[0], 0.36, w[1]); });
    [-0.62, 0.62].forEach(function (s) { b.box(Mk.gl, '#fff4dc', 0.4, 0.09, 0.05, s, bh * 0.75 - 0.02, L / 2 - 0.02); b.box(Mk.gl, '#ff2a2a', 0.42, 0.08, 0.05, s, bh * 0.8, -L / 2 - 0.06); });
  }
  // a sun lounger, an umbrella
  function hmLounger(E, B, x, z, ry, c) { var b = B.sub(x, 0, z, ry), Mk = E.km; b.box(Mk.st, '#e8e2d6', 0.7, 0.3, 1.9, 0, 0, 0); b.box(Mk.fab, c || '#f4f0e8', 0.66, 0.1, 1.3, 0, 0.3, 0.3); b.box(Mk.fab, c || '#f4f0e8', 0.66, 0.1, 0.7, 0, 0.4, -0.55, 0, 0.6); }
  function hmUmbrella(E, B, x, z, c, y) { var T = TH(), Mk = E.km; B.cyl(Mk.mt, '#d8d0c0', 0.04, 0.04, 2.4, 6, x, y || 0, z); var cn = new T.ConeGeometry(1.5, 0.6, 8, 1, true); cn.translate(0, 2.4, 0); B.geo(Mk.fab, c || '#f4ecd8', cn, x, y || 0, z); }

  // ---- the lights: windows, lamps, washes, lamplight pools, lantern glass (k: 0 how the sky leaves it, 1 every light on)
  function hmLightsK(E, k) {
    var L = E.L, lb = clamp(L.lights, 0, 1);
    E.glowMs.forEach(function (m) { m.color.setScalar(lerp(lerp(m.userData.base, 1, lb), 1.25, k)); });
    E.puds.forEach(function (m) { m.opacity = clamp(lerp(lb * 0.55, 0.85, k), 0, 1); });
    E.washMs.forEach(function (m) { m.opacity = clamp(lerp(lb * 0.7, 1, k), 0, 1); });
  }
  // trees the kit adds: a tall Italian cypress, a clipped olive, a lemon tree
  var HM_TREE = {
    tallcyp: function () { var T = TH(); return merge([[tg(new T.CylinderGeometry(0.18, 0.26, 1.4, 6), 0, 0.7, 0), '#4a3a2a'], [tg(new T.IcosahedronGeometry(1.0, 1), 0, 5.2, 0, 0, 0, 0, [1.15, 4.6, 1.15]), '#2c4a26'], [tg(new T.ConeGeometry(0.7, 2.4, 7), 0, 10.4, 0), '#30502a']]); },
    olive: function () { var T = TH(); return merge([[tg(new T.CylinderGeometry(0.16, 0.3, 2.2, 6), 0, 1.1, 0, 0, 0, 0.15), '#6a5a48'], [tg(new T.IcosahedronGeometry(1.7, 1), 0.3, 3.2, 0, 0, 0, 0, [1.3, 0.75, 1.2]), '#7a8a5a'], [tg(new T.IcosahedronGeometry(1.1, 0), -0.8, 2.8, 0.5), '#8a9868']]); }
  };
  // ------------------------------------------------------------------ v41: the big homes, rebuilt with the kit (12-kit.js)
  // a flight of steps in the kit: n steps of rise by run, w wide, climbing toward -z from z (the first step's front edge)
  function hmFlight(B, m, c, x, z, w, n, rise, run, y0) { for (var i = 0; i < n; i++) B.box(m, c, w, rise * (i + 1), run + 0.02, x, y0 || 0, z - i * run - run / 2); }
  // a dome on a drum: pilasters and arched windows round the drum, a cornice, ribs, a lantern with a finial; returns the top
  function hmDome(E, B, x, y, z, r, o) {
    var T = TH(), Mk = E.km, c = o.c || '#efe8da', rib = o.ribC || '#d8b050', dh = o.dh || 6, dk = o.dk || 1.1, n = o.n || 16;
    B.cyl(Mk.st, c, r, r, dh, 40, x, y, z);
    for (var i = 0; i < n; i++) {
      var a = i / n * 6.283, a2 = a + Math.PI / n;
      B.box(Mk.st, c, 0.7, dh, 0.6, x + Math.sin(a) * (r + 0.1), y, z + Math.cos(a) * (r + 0.1), a);
      var Bs = B.sub(x + Math.sin(a2) * (r + 0.02), y, z + Math.cos(a2) * (r + 0.02), a2);
      hmWindow(Bs, 0, 1.1, 1.3, dh - 2.6, { hood: 'arch', glass: o.glass, m: Mk.st, c: c, d: 0.12, t: 0.14 });
      if (o.wash) hmWash2(E, Bs, 0, 0, 0.6, 3.6, dh + r * 0.6, o.wash, 0.8);
    }
    B.cyl(Mk.st, c, r + 0.5, r + 0.2, 0.5, 40, x, y + dh, z); B.cyl(Mk.st, c, r + 0.75, r + 0.75, 0.28, 40, x, y + dh + 0.5, z);
    var y1 = y + dh + 0.78, dm = new T.SphereGeometry(r * 0.97, 48, 20, 0, 6.283, 0, Math.PI / 2); dm.scale(1, dk, 1);
    B.geo(o.domeM || Mk.sm, o.domeC || '#e8e0cc', dm, x, y1, z);
    for (var k = 0; k < n; k++) { var tr = new T.TorusGeometry(r * 0.975, 0.16, 4, 24, Math.PI / 2); tr.scale(1, dk, 1); tr.rotateY(k / n * 6.283); B.geo(Mk.mt, rib, tr, x, y1, z); }
    var yt = y1 + r * 0.97 * dk - 0.3;
    B.cyl(Mk.st, c, 2.0, 2.2, 0.7, 20, x, yt, z);
    for (var j = 0; j < 8; j++) { var aj = j / 8 * 6.283; B.cyl(Mk.st, c, 0.14, 0.16, 2.6, 8, x + Math.sin(aj) * 1.55, yt + 0.7, z + Math.cos(aj) * 1.55); }
    B.cyl(Mk.gl, '#ffd890', 1.25, 1.25, 2.4, 16, x, yt + 0.75, z);
    B.cyl(Mk.st, c, 1.95, 1.95, 0.32, 20, x, yt + 3.3, z);
    var ld = new T.SphereGeometry(1.7, 20, 8, 0, 6.283, 0, Math.PI / 2); ld.scale(1, 0.9, 1); B.geo(Mk.mt, rib, ld, x, yt + 3.62, z);
    hmFinial(B, Mk.mt, rib, x, yt + 5.1, z, 1.6);
    hmLamp(E, x, yt + 1.9, z, E.root, 7, '#ffe2a0');
    return yt + 6.5;
  }
  // a monogram in a laurel wreath (for the pediment and the gates)
  function hmCrestTex(ch, gold) {
    var c = mk(256, 256), g = c.getContext('2d'); g.clearRect(0, 0, 256, 256);
    g.strokeStyle = gold || '#e8c060'; g.fillStyle = gold || '#e8c060'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 96, 0, 7); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 82, 0, 7); g.stroke();
    for (var s = -1; s <= 1; s += 2) for (var i = 0; i < 9; i++) { var a = Math.PI / 2 + s * (0.5 + i * 0.27), x = 128 + Math.cos(a) * 112, y = 128 + Math.sin(a) * 112; g.save(); g.translate(x, y); g.rotate(a + s * 0.9); g.beginPath(); g.ellipse(0, 0, 13, 5, 0, 0, 7); g.fill(); g.restore(); }
    g.font = 'bold 120px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(ch || 'R').charAt(0).toUpperCase(), 128, 136);
    return c;
  }
  function hmCrest(E, size, ch, x, y, z, ry, parent) {
    var T = TH(), t = cvTex(hmCrestTex(ch)), m = new T.Mesh(new T.PlaneGeometry(size, size), std({ map: t, transparent: true, alphaTest: 0.35, emissive: '#c8902a', emissiveMap: t, emissiveIntensity: 0.55, metalness: 0.7, roughness: 0.3 }));
    m.position.set(x, y, z); m.rotation.y = ry || 0; (parent || E.root).add(m); return m;
  }
  // water jets arcing over a canal: one cloud of points
  function hmJets(E, list, n) {
    var pts = [], cols = []; n = n || 18; list.forEach(function () { for (var i = 0; i < n; i++) { pts.push(0, -999, 0); cols.push(0.75, 0.9, 1.0); } });
    var pc = pointCloud(pts, cols, 0.32, { op: 0.9, fog: true }); E.root.add(pc);
    E.ups.push(function (dt, t) {
      var a = pc.geometry.attributes.position;
      list.forEach(function (j, ji) { for (var i = 0; i < n; i++) { var u = ((t * 0.7 + i / n + ji * 0.13) % 1); a.setXYZ(ji * n + i, j[0] + j[3] * u * j[4], j[1] + Math.sin(u * Math.PI) * j[5], j[2] + j[6] * u * j[4]); } });
      a.needsUpdate = true;
    });
  }
  // a block of the house: textured walls, a band at each floor, a cornice, a roofline balustrade (with urns) or a roof
  function hmBlock(E, o) {
    var K = E.kit, B = hmBr(K), Mk = E.km, c = o.trim || '#fbf6ec';
    wallBox(o.w, o.h, o.d, o.wall || 'stone', { c: o.wc || '#efe8da' }, 4, E.root, o.x, o.y || 0, o.z);
    (o.bands || []).forEach(function (by) { hmBand(B, Mk.st, c, o.x, o.z, o.w, o.d, (o.y || 0) + by, 0.26, 0.2); });
    var top = (o.y || 0) + o.h;
    if (o.cornice !== false) hmCornice(B, Mk.st, c, o.x, o.z, o.w, o.d, top - 0.3, o.cs || 1, o.dent !== false);
    if (o.balus) { var by2 = top + 0.55 * (o.cs || 1); hmBalus(B, Mk.st, c, o.w, o.x, by2, o.z + o.d / 2 + 0.1, { post: o.post || 4, urn: o.urn, h: 1.0 }); [-1, 1].forEach(function (s) { hmBalus(B.sub(o.x + s * (o.w / 2 + 0.1), 0, o.z, s * Math.PI / 2), Mk.st, c, o.d, 0, by2, 0, { post: o.post || 4 }); }); }
    if (o.quoins) [-1, 1].forEach(function (s) { hmQuoins(B, Mk.st, c, o.x + s * (o.w / 2 + 0.05), o.z + o.d / 2 + 0.05, (o.y || 0), o.h - 0.4, 1); });
    if (o.pil) o.pil.forEach(function (px) { B.box(Mk.st, c, 0.8, o.h - 0.5, 0.3, o.x + px, o.y || 0, o.z + o.d / 2 + 0.15); });
    return top;
  }

  HM_HOME[6] = function (E, v) {   // THE PINNACLE: a domed palace on a headland at night
    var root = E.root, r = rng(66), team = v.club, T = TH(), K = E.kit, Mk = E.km, B = hmBr(K);
    var SC = '#efe8da', TC = '#fbf6ec', GOLD = '#e0b050', P0 = 1.2;
    var wm = hmWinMat('gold', 1.05); E.wins.push(wm); var wm2 = hmWinMat('gold', 0.62); E.wins.push(wm2); var gm = hmWinMat('dark', 1.1); E.wins.push(gm);
    var glass = function () { return r() < 0.72 ? wm : wm2; };
    var copper = std({ color: '#5a8a7a', roughness: 0.42, metalness: 0.55 });
    // the podium the palace stands on, its balustrade, the grand stairs
    wallBox(132, P0, 32, 'stone', { c: '#d8cfbe' }, 3, root, 0, 0, -9);
    B.box(Mk.st, TC, 132.4, 0.18, 32.4, 0, P0 - 0.18, -9);
    hmBalus(B, Mk.st, TC, 124, 0, P0, 6.75, { post: 4.2, urn: 1.0, gap: 17 });
    hmFlight(B, Mk.st, TC, 0, 10.2, 16, 6, 0.2, 0.55, 0);
    [-1, 1].forEach(function (s) { B.box(Mk.st, TC, 1.2, P0 + 0.3, 3.6, s * 8.6, 0, 8.4); hmUrn(B, Mk.st, TC, s * 8.6, P0 + 0.3, 7.6, 1.6); hmLantern(E, B, s * 8.6, 9.6, 3.2, { y: P0 + 0.3, pud: 5 }); });
    // the centre: three floors, arched windows below, pedimented windows with balconettes above, an attic; a cornice and balustrade
    var cW = 40, cD = 22, cH = 15.5;
    hmBlock(E, { x: 0, y: P0, z: -cD / 2, w: cW, d: cD, h: cH, wc: SC, trim: TC, bands: [4.6, 10.2], balus: 1, urn: 1.1, post: 4, quoins: 1, pil: [-14, -17.5, 14, 17.5] });
    var Bf = hmBr(K, { x: 0, y: P0, z: 0 });
    [-15.75, -19.0, 15.75, 19.0].forEach(function (x) { if (Math.abs(x) > 19.1) return; hmWindow(Bf, x, 0.8, 1.7, 3.2, { hood: 'arch', glass: glass(), m: Mk.st, c: TC }); hmWindow(Bf, x, 5.6, 1.7, 3.6, { hood: 'ped', glass: glass(), m: Mk.st, c: TC, bal: 1, mt: Mk.mt }); hmWindow(Bf, x, 11.2, 1.4, 1.7, { hood: 'none', glass: glass(), m: Mk.st, c: TC }); });
    [-9.2, -4.6, 4.6, 9.2].forEach(function (x) { hmWindow(Bf, x, 0.6, 2.0, 3.6, { hood: 'arch', glass: gm, m: Mk.st, c: TC, cols: 2, rows: 3 }); });
    [-9.2, -4.6, 0, 4.6, 9.2].forEach(function (x) { hmWindow(Bf, x, 5.8, 1.9, 3.8, { hood: x ? 'cornice' : 'ped', glass: glass(), m: Mk.st, c: TC, bal: 1, mt: Mk.mt }); hmWindow(Bf, x, 11.3, 1.5, 1.6, { hood: 'none', glass: glass(), m: Mk.st, c: TC }); });
    hmDoor(E, Bf, 0, 0, 2.8, 4.4, { col: '#3a2414', glazed: 1, fan: 1, c: TC, lx: 1.1 });
    // the giant portico: eight corinthian columns, the entablature, the pediment with your crest
    var pz = 5.6, ph = 13;
    for (var ci = 0; ci < 8; ci++) { var cx = -12.25 + ci * 3.5; hmCol(B, Mk.st, TC, cx, pz, ph, 0.62, { cap: 'cor', capM: Mk.mt, capC: GOLD, y: P0 }); hmWash2(E, B, cx, P0, pz + 0.8, 2.2, ph * 0.9, '#ffc070', 0.9); }
    [-1, 1].forEach(function (s) { hmCol(B, Mk.st, TC, s * 12.25, 1.2, ph, 0.55, { cap: 'cor', capM: Mk.mt, capC: GOLD, y: P0 }); });
    var ey = P0 + ph;
    B.box(Mk.st, TC, 28, 0.9, 7.6, 0, ey, 2.9); B.box(Mk.st, '#f4eee2', 27.6, 0.9, 7.2, 0, ey + 0.9, 2.9); B.box(Mk.mt, GOLD, 27.7, 0.12, 7.3, 0, ey + 1.0, 2.9);
    hmCornice(B, Mk.st, TC, 0, 2.9, 28, 7.6, ey + 1.8, 1.1, true);
    var pdy = ey + 2.6;
    hmPedi(B, Mk.st, TC, 28.4, 5.2, 7.6, 0, pdy, 2.9);
    hmCrest(E, 3.4, v.me.last, 0, pdy + 2.0, 6.75, 0);
    [-14.2, 0, 14.2].forEach(function (x, i) { hmFinial(B, Mk.mt, GOLD, x, i === 1 ? pdy + 5.3 : pdy + 0.2, 2.9, i === 1 ? 1.8 : 1.4); });
    // the dome, high over the centre
    var dTop = hmDome(E, B, 0, P0 + cH + 0.9, -11, 8.4, { c: SC, glass: wm, dh: 6.2, dk: 1.15, wash: '#ffc070', domeC: '#e8e2d2' });
    // the wings, set back, and the end pavilions with copper roofs
    [-1, 1].forEach(function (s) {
      var wx = s * 36, wD = 16, wH = 11.2;
      hmBlock(E, { x: wx, y: P0, z: -2 - wD / 2, w: 32, d: wD, h: wH, wc: SC, trim: TC, bands: [4.4], balus: 1, urn: 0.9, post: 4 });
      var Bw = hmBr(K, { x: wx, y: P0, z: -2 });
      for (var b = 0; b < 8; b++) {
        var bx = -14 + b * 4;
        hmWindow(Bw, bx, 0.8, 1.6, 3.0, { hood: 'arch', glass: glass(), m: Mk.st, c: TC });
        hmWindow(Bw, bx, 5.4, 1.6, 3.2, { hood: b % 2 ? 'cornice' : 'ped', glass: glass(), m: Mk.st, c: TC });
        if (b) Bw.box(Mk.st, TC, 0.7, wH - 0.6, 0.26, bx - 2, 0, 0.13);
        hmWash2(E, Bw, bx - 2, 0, 0.5, 2.4, 9, '#ffc070', 0.55);
      }
      var px = s * 58, pD = 26, pH = 14;
      hmBlock(E, { x: px, y: P0, z: 4 - pD / 2, w: 12, d: pD, h: pH, wc: SC, trim: TC, bands: [4.6, 9.4], quoins: 1 });
      var rf = hmHipG(12.8, 26.8, 5.2); var rm = new T.Mesh(rf, copper); rm.position.set(px, P0 + pH + 0.7, 4 - pD / 2); rm.castShadow = true; root.add(rm);
      hmFinial(B, Mk.mt, GOLD, px, P0 + pH + 5.8, 4 - pD / 2 - 7, 1.3); hmFinial(B, Mk.mt, GOLD, px, P0 + pH + 5.8, 4 - pD / 2 + 7, 1.3);
      var Bp = hmBr(K, { x: px, y: P0, z: 4 });
      [-3, 3].forEach(function (x) { hmWindow(Bp, x, 0.8, 1.6, 3.0, { hood: 'arch', glass: glass(), m: Mk.st, c: TC }); hmWindow(Bp, x, 5.6, 1.6, 3.0, { hood: 'ped', glass: glass(), m: Mk.st, c: TC, bal: 1, mt: Mk.mt }); hmWindow(Bp, x, 10.3, 1.4, 2.2, { hood: 'key', glass: glass(), m: Mk.st, c: TC }); hmWash2(E, Bp, x, 0, 0.7, 3.2, 12, '#ffc070', 0.7); });
      var Bs2 = hmBr(K, { x: px + s * 6, y: P0, z: -9, ry: s * Math.PI / 2 });
      for (var sb = 0; sb < 5; sb++) { var sx2 = -9 + sb * 4.5; hmWindow(Bs2, sx2, 0.8, 1.6, 3.0, { hood: 'arch', glass: glass(), m: Mk.st, c: TC }); hmWindow(Bs2, sx2, 5.6, 1.6, 3.0, { hood: 'ped', glass: glass(), m: Mk.st, c: TC }); }
    });
    // the forecourt: patterned paving, the grand fountain, parterres either side, lanterns
    var pav = cvm(84, 36, 10, function (g, w, h) {
      g.fillStyle = '#b4a892'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,0.1)'; for (var x = 0; x < w; x += 1.5) g.fillRect(x, 0, 0.06, h); for (var y = 0; y < h; y += 1.5) g.fillRect(0, y, w, 0.06);
      g.strokeStyle = '#b8ac98'; g.lineWidth = 0.6; [9, 11.5].forEach(function (rr) { g.beginPath(); g.arc(w / 2, 16, rr, 0, 7); g.stroke(); });
      g.fillStyle = '#c4b8a2'; g.fillRect(w / 2 - 4, 0, 8, h);
    });
    var pl = new T.Mesh(new T.PlaneGeometry(84, 36), std({ map: cvTex(pav), roughness: 0.7 })); pl.rotation.x = -Math.PI / 2; pl.position.set(0, 0.02, 28); pl.receiveShadow = true; root.add(pl);
    hmFountain(E, 0, 26, 1.8);
    for (var fl = 0; fl < 8; fl++) { var fa = (fl + 0.5) / 8 * 6.283; if (Math.sin(fa) < -0.5) continue; hmLantern(E, B, Math.cos(fa) * 9.5, 26 + Math.sin(fa) * 9.5, 3.4, { pud: 4 }); }
    var gl0 = glowSprite('#60c8ff', 12, 0.0, root, 0, 1.2, 26); E.poolGlow.push(gl0);
    [-1, 1].forEach(function (s) {
      hmParterre(E, B, 22, 14, s * 26, 27, { topi: 'cone' });
      for (var lz = 12; lz <= 44; lz += 8) hmLantern(E, B, s * 40, lz, 3.6, { pud: 5 });
      for (var tz = 12; tz <= 44; tz += 8) hmTopi(E, B, s * 14, tz, 1.0, 'spiral', { pot: '#e8e2d6' });
    });
    // the canal down to the sea, jets arcing over it, cypress and lanterns either side
    hmPool(E, 6, 70, 0, 81, 0);
    var jl = []; for (var jz = 52; jz <= 112; jz += 6) { jl.push([-3.2, 0.5, jz, 1, 6.4, 1.6, 0]); jl.push([3.2, 0.5, jz + 3, -1, 6.4, 1.6, 0]); }
    hmJets(E, jl, 14);
    var cyp = [];
    for (var cz = 50; cz <= 114; cz += 8) [-1, 1].forEach(function (s) { hmLantern(E, B, s * 5.5, cz + 4, 3.0, { pud: 4 }); cyp.push([s * 8, cz, 0.55]); });
    // the terraced pools to the east, stepping down toward the sea: loungers, umbrellas, a glow in the water
    var wf = new T.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.55 });
    [[50, 14, 0], [66, 18, -2.5], [82, 22, -5]].forEach(function (pp, i) {
      wallBox(22, 7, 16, 'stone', { c: '#e4dccb' }, 3, root, pp[0], pp[2] - 7, pp[1]);
      hmPool(E, 16, 10, pp[0], pp[1], pp[2]);
      if (i < 2) { var fall = new T.Mesh(new T.PlaneGeometry(10, 2.5), wf); fall.position.set(pp[0] + 8.2, pp[2] - 1.25, pp[1]); fall.rotation.y = Math.PI / 2; root.add(fall); }
      for (var lg = 0; lg < 4; lg++) hmLounger(E, B, pp[0] - 6 + lg * 1.6, pp[1] + 6.6, Math.PI, '#f4f0e8');
      hmUmbrella(E, B, pp[0] + 6.5, pp[1] + 6.6, '#f4ecd8', pp[2]);
      for (var pg = 0; pg < 3; pg++) hmPud(E, B, pp[0] - 5 + pg * 5, pp[1] + 6.5, 5, pp[2]);
    });
    // the helipad and the helicopter
    var hp = cvm(20, 20, 20, function (g) { g.fillStyle = '#3a3c42'; g.beginPath(); g.arc(10, 10, 10, 0, 7); g.fill(); g.strokeStyle = '#ffd23f'; g.lineWidth = 0.5; g.beginPath(); g.arc(10, 10, 8.4, 0, 7); g.stroke(); g.fillStyle = '#ffffff'; g.font = 'bold 9px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 10, 10.5); });
    var hpm = new T.Mesh(new T.PlaneGeometry(20, 20), std({ map: cvTex(hp), transparent: true, alphaTest: 0.5 })); hpm.rotation.x = -Math.PI / 2; hpm.position.set(-50, 0.06, 40); hpm.receiveShadow = true; root.add(hpm);
    for (var hl = 0; hl < 16; hl++) { var ha = hl / 16 * 6.283; hmLamp(E, -50 + Math.cos(ha) * 10, 0.2, 40 + Math.sin(ha) * 10, root, 1.0, '#7ad0ff'); }
    var heli = new T.Group(); heli.position.set(-50, 0, 40); heli.rotation.y = 0.6; root.add(heli);
    var HK = hmKit(E), HB = hmBr(HK), hb = '#1a1c24';
    var cab = new T.SphereGeometry(1.5, 20, 14); cab.scale(1, 0.85, 1.7); HB.geo(E.carM, hb, cab, 0, 1.7, 0);
    var wsg = new T.SphereGeometry(1.52, 16, 10, -1.0, 2.0, 0.6, 1.0); wsg.scale(1, 0.85, 1.7); HB.geo(Mk.sm, '#0a1420', wsg, 0, 1.72, 0.05);
    var tb = new T.CylinderGeometry(0.18, 0.42, 6.4, 10); tb.rotateX(Math.PI / 2); HB.geo(E.carM, hb, tb, 0, 2.0, -4.6);
    HB.box(E.carM, hb, 0.12, 1.5, 1.0, 0, 1.9, -7.6); HB.box(E.carM, GOLD, 0.14, 0.1, 6.0, 0.0, 1.5, -2.4);
    [-0.95, 0.95].forEach(function (s) { var sk = new T.CylinderGeometry(0.07, 0.07, 4.2, 6); sk.rotateX(Math.PI / 2); HB.geo(Mk.mt, '#c8c8d0', sk, s, 0.1, 0); HB.box(Mk.mt, '#c8c8d0', 0.06, 0.9, 0.06, s, 0.1, 1.0); HB.box(Mk.mt, '#c8c8d0', 0.06, 0.9, 0.06, s, 0.1, -1.0); });
    HB.cyl(Mk.mt, '#2a2a30', 0.18, 0.22, 0.7, 8, 0, 3.0, 0);
    HK.flush(heli);
    var rot = new T.Mesh(new T.BoxGeometry(12, 0.06, 0.4), std({ color: '#141418', roughness: 0.4 })); rot.position.set(0, 3.7, 0); heli.add(rot); E.rotor = rot;
    var rot2 = new T.Mesh(new T.BoxGeometry(12, 0.06, 0.4), rot.material); rot2.rotation.y = Math.PI / 2; rot.add(rot2);
    hmLamp(E, 0, 3.9, 0, heli, 0.8, '#ff3030'); hmLamp(E, 0, 1.2, 2.4, heli, 0.6, '#ffffff');
    // a superyacht in the bay: a sharp hull, three decks of lit glass, a hardtop
    var y = new T.Group(); y.position.set(150, E.seaY + 0.2, 120); y.rotation.y = -0.6; root.add(y);
    var YK = hmKit(E), YB = hmBr(YK);
    var hs = new T.Shape(); hs.moveTo(-17, 0); hs.lineTo(13, 0); hs.quadraticCurveTo(19, 0.4, 20, 3.4); hs.lineTo(-17, 3.4); hs.lineTo(-17, 0);
    var hg = new T.ExtrudeGeometry(hs, { depth: 7, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.6, bevelSegments: 2 }); hg.translate(0, -1.6, -3.5);
    YB.geo(Mk.sm, '#f4f4f6', hg, 0, 0, 0); YB.box(Mk.sm, '#1a2030', 37, 0.5, 7.4, 1.5, 0.3, 0);
    YB.box(Mk.sm, '#f4f4f6', 24, 2.4, 6.2, -2, 1.8, 0); YB.box(Mk.sm, '#f4f4f6', 16, 2.2, 5.2, -4, 4.2, 0); YB.box(Mk.sm, '#f4f4f6', 9, 0.3, 6.4, -5, 6.4, 0); YB.box(Mk.sm, '#f4f4f6', 0.5, 3.2, 0.5, -6, 6.7, 0);
    YK.flush(y);
    hmWin(E, 22, 1.1, -2, 2.4, 3.12, 0, y, 10, 1, gm); hmWin(E, 22, 1.1, -2, 2.4, -3.12, Math.PI, y, 10, 1, gm);
    hmWin(E, 14, 1.0, -4, 4.8, 2.62, 0, y, 7, 1, wm); hmWin(E, 14, 1.0, -4, 4.8, -2.62, Math.PI, y, 7, 1, wm);
    hmLamp(E, -6, 10.2, 0, y, 1.0, '#ffffff'); hmLamp(E, 19, 1.0, 0, y, 1.2, '#60c0ff');
    E.boat = y;
    // the glass arena behind the palace: a lit roof over a full court
    var ar = cvm(40, 26, 12, function (g) { g.fillStyle = team.primary; g.fillRect(0, 0, 40, 26); g.fillStyle = '#d8a868'; g.fillRect(2, 2, 36, 22); g.strokeStyle = '#ffffff'; g.lineWidth = 0.15; g.strokeRect(2, 2, 36, 22); g.beginPath(); g.moveTo(20, 2); g.lineTo(20, 24); g.stroke(); g.beginPath(); g.arc(20, 13, 2.4, 0, 7); g.stroke(); g.fillStyle = team.primary; g.fillRect(2, 10, 7, 6); g.fillRect(31, 10, 7, 6); });
    var arf = new T.Mesh(new T.PlaneGeometry(40, 26), new T.MeshBasicMaterial({ map: cvTex(ar), color: 0xb8b8b8 })); arf.rotation.x = -Math.PI / 2; arf.position.set(0, 0.05, -56); root.add(arf);
    var aglass = std({ color: '#9ac8e8', emissive: '#ffe0a8', emissiveIntensity: 0.25, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false });
    hmBox(44, 9, 30, aglass, 0, 0, -56, root).castShadow = false;
    for (var fr = -22; fr <= 22; fr += 4.4) B.box(Mk.mt, '#2a2a30', 0.25, 9.2, 30.2, fr, 0, -56);
    hmLamp(E, 0, 6, -56, root, 40, '#fff0d0');
    // the drive up from the mainland, lamps along it
    var drive = hmMat('#cfc6b4', 0.07, [4, 40]);
    hmSlab(8, 120, drive, -62, 40, 0, root, 0.9);
    // trees: palms round the forecourt and the beach, cypress lines, the dark mainland
    var palms = [[46, 30, 0.8], [-46, 34, 0.8], [44, 0, 0.9], [-44, 6, 0.9], [96, 30, 0.7], [104, 10, 0.75], [60, 40, 0.7], [-48, 52, 0.8], [48, 52, 0.8]];
    for (var pb = 0; pb < 60 && palms.length < 26; pb++) { var bx = 90 + r() * 60, bz = 40 + r() * 100, by = E.land(bx, bz); if (by > E.seaY + 0.6) palms.push([bx, bz, 0.6 + r() * 0.3, by]); }
    hmTrees(E, 'palm', palms);
    for (var cz2 = -80; cz2 < 60; cz2 += 9) cyp.push([-82, cz2, 0.6]);
    for (var b2 = 0; b2 < 70; b2++) { var a = Math.PI * (0.7 + r() * 0.8), dd = 180 + r() * 300, x0 = Math.cos(a) * dd, z0 = Math.sin(a) * dd; cyp.push([x0, z0, 0.6 + r() * 0.4, E.land(x0, z0)]); }
    hmTrees(E, 'cypress', cyp);
    E.door = { x: 0, y: P0, z: 0.6 }; E.walk = { x: 0, z0: 20, z1: 2.8, yAt: function (z) { return P0 * hmSS(10.3, 7.1, z); } };
    E.rep = { x: 1.3, z: 2.4 };
    E.keyCam = [[0.35, 2.7, 7.6], [0.6, 2.45, 2.4]];
    E.air = [[150, 46, 190], [30, 11, 56], [0, 8, 0], [0, 10, -6], 44];
    E.yard = [[96, 3.5, 52], [74, 5, 40], [52, 2, 12], [22, 8, -6], 30]; E.yardMe = [58, 0, 21.6];
    E.end = [[-15, 2.8, 17], [-56, 32, 124], [0, 15, -4], [0, 13, -10], 58];
    E.fwAt = [0, 56, -90]; E.fwN = 18; E.fwSpan = 100;
    E.R = 110;
  };

  // a modern roof: a thin slab with a deep overhang, a timber soffit with downlights in it
  function hmSlabRoof(E, B, w, d, x, y, z, o) {
    o = o || {}; var Mk = E.km, t = o.t || 0.5;
    B.box(Mk.st, o.c || '#f2f0ea', w, t, d, x, y, z); B.box(Mk.st, o.soffit || '#8a5a38', w - 0.1, 0.06, d - 0.1, x, y - 0.06, z);
    B.box(Mk.mt, '#26262c', w + 0.06, 0.1, d + 0.06, x, y + t, z);
    if (o.lights !== false) for (var lx = -w / 2 + 1; lx < w / 2; lx += 2) for (var lz = -d / 2 + 1; lz < d / 2; lz += o.ld || 3) { if (o.front && lz < d / 2 - o.front) continue; B.box(Mk.gl, '#ffe2b0', 0.24, 0.02, 0.24, x + lx, y - 0.08, z + lz); }
  }
  // a wall of floor-to-ceiling glass along x (rooms behind it), with slim dark mullions
  function hmGlassWall(E, B, w, h, x, y, z, mat, sp) {
    var T = TH(), Mk = E.km, g = new T.PlaneGeometry(w, h); g.translate(0, h / 2, 0); hmUVFit(g, Math.max(1, Math.round(w / 4.5)), 1); B.geo(mat, '#ffffff', g, x, y, z + 0.02);
    for (var mx = -w / 2; mx <= w / 2 + 0.01; mx += sp || 1.5) B.box(Mk.mt, '#202024', 0.08, h, 0.12, x + mx, y, z + 0.06);
    B.box(Mk.mt, '#202024', w, 0.1, 0.14, x, y, z + 0.07); B.box(Mk.mt, '#202024', w, 0.1, 0.14, x, y + h - 0.1, z + 0.07);
  }
  function hmFireBowl(E, B, x, z, y) {
    var T = TH(), Mk = E.km; B.geo(Mk.st, '#2a2a2e', hmLathe([[0, 0], [0.3, 0], [0.32, 0.5], [0.75, 0.85], [0.78, 0.95], [0, 0.9]], 16), x, y || 0, z);
    var p = B.pt(x, (y || 0) + 1.05, z), f = glowSprite('#ff8a2a', 1.6, 0.9, E.root, p[0], p[1], p[2]), f2 = glowSprite('#ffd060', 0.8, 1, E.root, p[0], p[1] - 0.1, p[2]);
    E.ups.push(function (dt, t) { var k = 0.85 + Math.sin(t * 13 + x) * 0.08 + Math.sin(t * 7.1 + z) * 0.07; f.material.opacity = k; f.scale.set(1.6 * k, 1.9 * k, 1); f2.material.opacity = k; });
    hmPud(E, B, x, z, 5, y);
  }

  HM_HOME[5] = function (E, v) {   // CROWN HILL ESTATE: a modern celebrity estate at dusk; gates, a lit drive, a court in your colours
    var root = E.root, r = rng(55), team = v.club, T = TH(), K = E.kit, Mk = E.km, B = hmBr(K);
    var P0 = 0.45, WHITE = '#f2f0ea', DK = '#26262c';
    var rm1 = hmRoomMat('c5a', 0.6, 1), rm2 = hmRoomMat('c5b', 0.5, 0), gm = hmWinMat('dark', 0.9); E.wins.push(rm1, rm2, gm);
    // the plinth, the entry steps
    wallBox(92, P0, 40, 'stone', { c: '#c8c0b2' }, 3, root, 0, 0, -14);
    B.box(Mk.st, '#d8d2c6', 92.2, 0.06, 40.2, 0, P0, -14);
    hmFlight(B, Mk.st, '#d8d2c6', 0, 6.9, 8, 2, 0.225, 0.5, 0);
    // the entrance pavilion: two storeys of glass between stone fins, under a floating roof
    hmGlassWall(E, B, 13, 8.2, 0, P0, -0.6, rm1, 1.6);
    wallBox(13, 8.2, 11, 'concrete', { c: '#e8e4dc' }, 4, root, 0, P0, -6.6);
    [-1, 1].forEach(function (s) { wallBox(1.4, 9.4, 15, 'stone', { c: '#b8ad9a' }, 2, root, s * 7.3, P0, -5.2); hmWash2(E, B, s * 7.3, P0, 2.4, 1.8, 9, '#ffc880', 0.8); B.box(Mk.gl, '#ffe2b0', 0.08, 7.6, 0.08, s * 1.7, P0 + 0.2, -0.4); });
    hmSlabRoof(E, B, 26, 21, 0, P0 + 8.8, -4.2, { soffit: '#8a5a38' });
    var dm = std({ map: cvTex(hmDoorTex('#2a1c14', 0)), roughness: 0.4 }); var dg = new T.PlaneGeometry(2.4, 4.4); dg.translate(0, 2.2, 0); B.geo(dm, '#ffffff', dg, 0, P0, -0.5); B.box(Mk.mt, '#d8b060', 0.06, 1.6, 0.1, 0.9, P0 + 1.4, -0.4);
    // the wings: stone below, white boxes above cantilevered out, glass full length, roof terraces
    [-1, 1].forEach(function (s) {
      var wx = s * 21;
      wallBox(22, 4.2, 15, 'stone', { c: '#b8ad9a' }, 2, root, wx, P0, -8.9);
      hmGlassWall(E, B, 18, 3.6, wx, P0 + 0.3, -1.4, s > 0 ? rm2 : rm1, 1.5);
      wallBox(24, 3.9, 13, 'stucco', { c: WHITE }, 4, root, wx + s * 1.5, P0 + 4.2, -6.4);
      hmGlassWall(E, B, 20, 3.1, wx + s * 1.5, P0 + 4.6, 0.1, s > 0 ? rm1 : rm2, 2);
      hmSlabRoof(E, B, 26, 15, wx + s * 1.5, P0 + 8.1, -6.2, { soffit: '#8a5a38', front: 2.5 });
      B.box(Mk.st, WHITE, 22, 0.3, 2.4, wx, P0 + 3.95, -0.3);
      var rail = std({ color: '#b8d8e8', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32 }); rail.userData.noCast = 1;
      B.geo(rail, '#ffffff', boxG(22, 1.0, 0.04), wx, P0 + 4.25, 0.85);
      for (var wl = -9; wl <= 9; wl += 4.5) hmWash2(E, B, wx + wl, P0, -1.0, 2.2, 4.2, '#ffc880', 0.6);
      hmTopi(E, B, wx + s * 10, 1.6, 0.9, 'ball', { pot: '#2a2a2e', y: P0 });
    });
    // the glass garage, with the cars inside
    wallBox(20, 4.0, 10, 'concrete', { c: '#e0dcd4' }, 4, root, -44, P0, -6);
    hmGlassWall(E, B, 18, 3.4, -44, P0 + 0.2, -0.95, gm, 3.6);
    hmSlabRoof(E, B, 22, 12, -44, P0 + 4.0, -5.6, { soffit: '#8a5a38', ld: 2 });
    [['#d01818', 'super'], ['#f2c80a', 'super'], ['#1a1a1e', 'super'], ['#e8e8ec', 'super']].forEach(function (cc, i) { hmCar2(E, B, -51 + i * 4.6, -5, 0, cc[0], cc[1]); });
    // the motor court: dark stone, two reflecting pools with fire bowls, a pair of supercars
    var pav = cvm(60, 26, 10, function (g, w, h) { g.fillStyle = '#5a5650'; g.fillRect(0, 0, w, h); var q = rng(5); for (var x = 0; x < w; x += 1.2) for (var y = 0; y < h; y += 0.6) { g.fillStyle = mixHex('#55514a', '#6a655c', q()); g.fillRect(x + 0.02, y + 0.02, 1.16, 0.56); } });
    var pl = new T.Mesh(new T.PlaneGeometry(60, 26), std({ map: cvTex(pav), roughness: 0.5 })); pl.rotation.x = -Math.PI / 2; pl.position.set(0, 0.02, 19); pl.receiveShadow = true; root.add(pl);
    [-1, 1].forEach(function (s) {
      hmPool(E, 3.2, 14, s * 4.4, 16, 0.0);
      hmFireBowl(E, B, s * 4.4, 7.6, 0.12); hmFireBowl(E, B, s * 4.4, 24.4, 0.12);
      for (var lz = 9; lz <= 23; lz += 2.8) hmTopi(E, B, s * 7.4, lz, 0.7, 'cone', { pot: '#2a2a2e', leaf: '#2e5228' });
    });
    hmCar2(E, B, -12, 17, 0.5, '#c81a1a', 'super'); hmCar2(E, B, 12.5, 19, -0.7, '#141416', 'super');
    // the drive: cypress, lit at their feet, LED lines along the edges; the gates
    var drv = hmMat('#4a4844', 0.06, [3, 30]); hmSlab(7, 66, drv, 0, 64, 0, root);
    var led = [], lc = []; for (var dz = 32; dz <= 97; dz += 0.8) { led.push(-3.6, 0.06, dz, 3.6, 0.06, dz); lc.push(1, 0.85, 0.6, 1, 0.85, 0.6); }
    var lp = pointCloud(led, lc, 0.45, { op: 0.9 }); root.add(lp);
    var cyp = []; for (var z = 34; z < 96; z += 6) { cyp.push([-5.6, z, 0.5]); cyp.push([5.6, z, 0.5]); hmPud(E, B, -5.6, z, 3.2); hmPud(E, B, 5.6, z, 3.2); }
    var gateS = '#cfc6b6';
    [-1, 1].forEach(function (s) {
      var px = s * 4.8; B.box(Mk.st, gateS, 1.8, 4.8, 1.8, px, 0, 97); B.box(Mk.st, '#e8e2d6', 2.2, 0.3, 2.2, px, 4.8, 97);
      hmLantern(E, B, px, 97, 0.6, { y: 5.1, pud: 6 });
      B.box(Mk.st, gateS, 40, 2.4, 0.7, s * 25.5, 0, 97); B.box(Mk.st, '#e8e2d6', 40.2, 0.16, 0.9, s * 25.5, 2.4, 97);
      for (var hx = 8; hx < 44; hx += 2) hmTopi(E, B, s * hx, 95.6, 0.6, 'ball', { pot: false, leaf: '#2a4a24' });
    });
    var gc = cvm(4, 3.8, 60, function (g) { g.strokeStyle = '#141414'; g.lineWidth = 0.07; for (var x = 0.1; x < 4; x += 0.22) { g.beginPath(); g.moveTo(x, 3.8); g.lineTo(x, 0.5); g.stroke(); g.fillStyle = '#d8a840'; g.beginPath(); g.moveTo(x - 0.06, 0.55); g.lineTo(x, 0.28); g.lineTo(x + 0.06, 0.55); g.fill(); } g.lineWidth = 0.12; g.beginPath(); g.moveTo(0, 3.4); g.lineTo(4, 3.4); g.moveTo(0, 1.0); g.lineTo(4, 1.0); g.stroke(); });
    var gmat = std({ map: cvTex(gc), transparent: true, alphaTest: 0.4, side: T.DoubleSide, metalness: 0.4, roughness: 0.45 });
    E.gates = [-1, 1].map(function (s) { var piv = new T.Group(); piv.position.set(s * 3.9, 0, 97); root.add(piv); var lf = new T.Mesh(new T.PlaneGeometry(3.9, 3.8), gmat); lf.position.set(-s * 1.95, 1.9, 0); lf.castShadow = true; piv.add(lf); hmCrest(E, 1.1, v.me.last, -s * 1.95, 2.2, 0.03, 0, piv); piv.userData.s = s; return piv; });
    // the court in your team's colours, lit, with your name; the tennis court
    var ct = cvm(28, 15, 30, function (g) {
      g.fillStyle = team.primary; g.fillRect(0, 0, 28, 15); g.fillStyle = mixHex(team.primary, '#000000', 0.25); g.fillRect(1, 1, 26, 13);
      g.fillStyle = team.secondary; g.globalAlpha = 0.85; [[0, 1], [22.2, 1]].forEach(function (k) { g.fillRect(k[0] + 1, 5.05, 4.8, 4.9); }); g.globalAlpha = 1;
      g.strokeStyle = '#ffffff'; g.lineWidth = 0.08; g.strokeRect(1, 1, 26, 13); g.beginPath(); g.moveTo(14, 1); g.lineTo(14, 14); g.stroke(); g.beginPath(); g.arc(14, 7.5, 1.8, 0, 7); g.stroke();
      g.beginPath(); g.arc(2.6, 7.5, 6.7, -1.36, 1.36); g.stroke(); g.beginPath(); g.arc(25.4, 7.5, 6.7, Math.PI - 1.36, Math.PI + 1.36); g.stroke();
      g.fillStyle = team.secondary; g.font = 'italic 800 1.6px "Barlow Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.fillText(String(v.me.last || '').toUpperCase(), 14, 3.4);
    });
    var court = new T.Mesh(new T.PlaneGeometry(28, 15), std({ map: cvTex(ct), roughness: 0.35 })); court.rotation.x = -Math.PI / 2; court.position.set(56, 0.03, 4); court.receiveShadow = true; root.add(court);
    var hg = new T.Group(); hg.position.set(56, 0, 4); root.add(hg);
    try { hoop(hg, -13.2, -1, team, 3.05); hoop(hg, 13.2, 1, team, 3.05); } catch (e) { /* hoops are decoration */ }
    [[41, -4.5], [71, -4.5], [41, 12.5], [71, 12.5]].forEach(function (p) { B.cyl(Mk.mt, DK, 0.12, 0.16, 8, 8, p[0], 0, p[1]); B.box(Mk.gl, '#ffffff', 1.2, 0.5, 0.3, p[0], 8, p[1]); var q = B.pt(p[0], 8.2, p[1]); hmLamp(E, q[0], q[1], q[2], root, 5, '#ffffff'); });
    hmPud(E, B, 56, 4, 30);
    var tn = cvm(18, 36, 20, function (g) { g.fillStyle = '#2a6a3a'; g.fillRect(0, 0, 18, 36); g.fillStyle = '#2a5a9a'; g.fillRect(2.5, 3, 13, 30); g.strokeStyle = '#fff'; g.lineWidth = 0.1; g.strokeRect(2.5, 3, 13, 30); g.strokeRect(4, 3, 10, 30); g.beginPath(); g.moveTo(4, 11); g.lineTo(14, 11); g.moveTo(4, 25); g.lineTo(14, 25); g.moveTo(9, 11); g.lineTo(9, 25); g.stroke(); });
    var tc = new T.Mesh(new T.PlaneGeometry(18, 36), std({ map: cvTex(tn), roughness: 0.8 })); tc.rotation.x = -Math.PI / 2; tc.rotation.z = Math.PI / 2; tc.position.set(58, 0.03, -28); tc.receiveShadow = true; root.add(tc);
    B.box(Mk.st, '#f0f0f0', 0.05, 1.0, 13, 58, 0, -28);
    var fence = std({ color: '#1e3a26', transparent: true, opacity: 0.55, roughness: 0.8 }); fence.userData.noCast = 1;
    [[58, -37.2, 37, 0], [58, -18.8, 37, 0]].forEach(function (f) { B.geo(fence, '#ffffff', boxG(f[2], 3.2, 0.05), f[0], 0, f[1]); });
    // the back: the resort pool, cabanas, a fire-pit lounge
    hmPool(E, 30, 10, 0, -38, 0.0);
    wallBox(44, 0.5, 22, 'stone', { c: '#d8d0c0' }, 3, root, 0, -0.5, -40).castShadow = false;
    for (var lg = 0; lg < 8; lg++) hmLounger(E, B, -12 + lg * 3.4, -31.4, Math.PI, '#f4f0e8');
    [-1, 1].forEach(function (s) { var cx = s * 19; B.box(Mk.st, WHITE, 4, 0.3, 4, cx, 3.0, -38); [-1.8, 1.8].forEach(function (a) { [-1.8, 1.8].forEach(function (b) { B.box(Mk.st, WHITE, 0.2, 3.0, 0.2, cx + a, 0, -38 + b); }); }); B.box(Mk.fab, '#f4ecd8', 3, 0.6, 2, cx, 0, -38); hmLamp(E, cx, 2.6, -38, root, 2.4, '#ffd8a0'); });
    hmFireBowl(E, B, 0, -48, 0);
    // trees
    var oaks = []; for (var b = 0; b < 90; b++) { var a = r() * 6.28, dd = 90 + r() * 220; oaks.push([Math.cos(a) * dd, Math.sin(a) * dd, 1.1 + r() * 0.6]); }
    oaks.push([-30, 24, 1.4], [30, 26, 1.3], [-70, -30, 1.5], [86, -10, 1.4], [28, -58, 1.4], [-30, -58, 1.4]);
    hmTrees(E, 'oak', oaks, ['#2e4a22', '#38542a', '#26401e']);
    hmTrees(E, 'tallcyp', cyp.concat([[-28, -2, 0.5], [28, -2, 0.5], [-34, -14, 0.55], [34, -14, 0.55]]));
    hmTrees(E, 'palm', [[-24, 8, 0.7], [24, 8, 0.7], [-24, -34, 0.75], [24, -34, 0.75]]);
    E.door = { x: 0, y: P0, z: 0.6 }; E.walk = { x: 0, z0: 15, z1: 1.9, yAt: function (z) { return P0 * hmSS(6.95, 5.95, z); } };
    E.rep = { x: 1.6, z: 1.5 };
    E.air = [[0, 34, 165], [26, 12, 46], [0, 2, 96], [0, 5, -4], 44];
    E.yard = [[-26, 3.2, -54], [-6, 4.2, -56], [0, 1, -36], [8, 5, -8], 34]; E.yardMe = [3, 0, -32.6];
    E.end = [[0, 1.9, 27], [24, 24, 96], [0, 4, 0], [0, 6, -10], 50];
    E.fwAt = [0, 55, -70]; E.fwN = 12; E.fwSpan = 70;
    E.R = 75;
  };

  function hmShutTex(colr) { var c = mk(64, 128), g = c.getContext('2d'); g.fillStyle = colr; g.fillRect(0, 0, 64, 128); g.fillStyle = mixHex(colr, '#000000', 0.35); for (var y = 6; y < 122; y += 7) g.fillRect(6, y, 52, 3); g.strokeStyle = mixHex(colr, '#000000', 0.45); g.lineWidth = 4; g.strokeRect(2, 2, 60, 124); return cvTex(c); }
  // a tiled roof (hip) with eaves: rafter tails under the overhang
  function hmTileRoof(E, B, w, d, h, x, y, z, tm) {
    var T = TH(), g = hmHipG(w, d, h), m = new T.Mesh(g, tm); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; E.root.add(m);
    var pos = g.attributes.position, uv = new Float32Array(pos.count * 2); for (var i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) + pos.getZ(i)) / 2.2; uv[i * 2 + 1] = pos.getY(i) / 1.1 + Math.abs(pos.getZ(i)) * 0.2; } g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    B.box(E.km.st, '#f4ead8', w - 0.4, 0.25, d - 0.4, x, y - 0.25, z);
    for (var rx = -w / 2 + 0.7; rx < w / 2 - 0.5; rx += 0.7) { B.box(E.km.st, '#6a4a32', 0.12, 0.14, 0.5, x + rx, y - 0.2, z + d / 2 - 0.45); B.box(E.km.st, '#6a4a32', 0.12, 0.14, 0.5, x + rx, y - 0.2, z - d / 2 + 0.45); }
  }
  // a pergola: posts, beams, slats, vines over it
  function hmPergola(E, B, w, d, x, z, y, o) {
    var Mk = E.km, h = 2.9, wc = '#7a5a40', T = TH(), r = rng(hash('pg' + x + z)); y = y || 0;
    [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { B.box(Mk.st, '#f4ead8', 0.34, h, 0.34, x + sx * w / 2, y, z + sz * d / 2); }); });
    [-1, 1].forEach(function (sz) { B.box(Mk.st, wc, w + 0.8, 0.26, 0.2, x, y + h, z + sz * d / 2); });
    for (var sx2 = -w / 2; sx2 <= w / 2 + 0.01; sx2 += 0.6) B.box(Mk.st, wc, 0.12, 0.16, d + 0.8, x + sx2, y + h + 0.26, z);
    for (var v = 0; v < (o && o.vines || 26); v++) { var g = new T.IcosahedronGeometry(0.35 + r() * 0.35, 0); g.scale(1, 0.5, 1); B.geo(Mk.lf, r() < 0.3 ? '#c83a8a' : '#4a7a34', g, x + (r() - 0.5) * w, y + h + 0.4, z + (r() - 0.5) * d); }
  }
  // bougainvillea climbing a wall: a cascade of magenta and green clumps
  function hmBougain(E, B, x, z, w, h, y) { var T = TH(), r = rng(hash('bg' + x + z)); for (var i = 0; i < 40; i++) { var g = new T.IcosahedronGeometry(0.28 + r() * 0.3, 0); var u = r(), yy = (y || 0) + h * Math.pow(r(), 0.7); B.geo(E.km.lf, r() < 0.62 ? '#d83a8e' : '#3e6e30', g, x + (u - 0.5) * w * (1 - (yy - (y || 0)) / h * 0.5), yy + 0.2, z + 0.25 + r() * 0.3); } }

  HM_HOME[4] = function (E, v) {   // VILLA MARBELLA: a clifftop villa over the sea at sunset
    var root = E.root, r = rng(44), T = TH(), K = E.kit, Mk = E.km, B = hmBr(K);
    var ST = { c: '#f2e2c8' }, TR = '#fbf1e2', IRON = '#1c1a1a';
    var tile = std({ map: cvTex(hmTileTex('#c4643a'), [1, 1]), roughness: 0.75 });
    var wm = hmWinMat('gold', E.L.lights * 0.6 + 0.25); E.wins.push(wm);
    var shut = std({ map: hmShutTex('#3e6e62'), roughness: 0.7 });
    var wo = function (o) { return Object.assign({ glass: wm, m: Mk.st, c: TR, shut: shut, mt: Mk.mt, d: 0.14, t: 0.14 }, o); };
    // the main house: two storeys, a deep tiled roof
    wallBox(22, 7.4, 12, 'stucco', ST, 4, root, -3, 0, -6);
    hmBand(B, Mk.st, TR, -3, -6, 22, 12, 3.6, 0.2, 0.14);
    hmTileRoof(E, B, 24, 14, 3.4, -3, 7.4, -6, tile);
    [-11.5, 5.5].forEach(function (cx) { B.box(Mk.st, '#f2e2c8', 1.0, 2.2, 1.0, cx, 9.4, -9); B.box(Mk.st, '#c4643a', 1.3, 0.3, 1.3, cx, 11.6, -9); });
    var Bf = hmBr(K, { x: -3, y: 0, z: 0 });
    [-8, -5, 5, 8].forEach(function (x) { hmWindow(Bf, x, 0.0, 1.3, 2.6, wo({ hood: 'arch', shut: null, cols: 2, rows: 3 })); });
    [-8, -5, 0, 5, 8].forEach(function (x) { hmWindow(Bf, x, 4.2, 1.1, 1.9, wo({ hood: 'none', bal: x === 0 || Math.abs(x) === 5, balC: IRON })); });
    hmDoor(E, Bf, 0, 0, 2.2, 3.0, { col: '#5a3a22', glazed: 0, fan: 1, c: TR, lx: 0.9 });
    hmBougain(E, Bf, -10.2, 0, 2.6, 6.4); hmBougain(E, Bf, 10.4, 0, 2.2, 5.2);
    // the loggia across the front: three wide arches, a tiled roof over them
    var lg = hmArcadeG(13, 4.6, 0.7, 3, 3.0, 3.9); B.geo(Mk.st, '#f2e2c8', lg, -3, 0, 3.4);
    B.box(Mk.st, TR, 13.4, 0.3, 4.2, -3, 4.6, 1.5);
    var lr = new T.Mesh(hmHipG(14.4, 4.8, 1.0), tile); lr.position.set(-3, 4.9, 1.5); lr.castShadow = true; root.add(lr);
    var tf = cvm(13, 3.4, 20, function (g, w, h) { for (var x = 0; x < w; x += 0.5) for (var y = 0; y < h; y += 0.5) { g.fillStyle = ((x + y) / 0.5) % 2 ? '#b8603a' : '#c87a4a'; g.fillRect(x, y, 0.49, 0.49); } });
    var tfl = new T.Mesh(new T.PlaneGeometry(13, 3.4), std({ map: cvTex(tf), roughness: 0.6 })); tfl.rotation.x = -Math.PI / 2; tfl.position.set(-3, 0.03, 1.5); tfl.receiveShadow = true; root.add(tfl);
    hmLamp(E, -3, 4.2, 1.6, root, 1.6, '#ffc880'); hmLamp(E, -7, 4.2, 1.6, root, 1.4, '#ffc880'); hmLamp(E, 1, 4.2, 1.6, root, 1.4, '#ffc880');
    [-7, -3, 1].forEach(function (x) { hmWash2(E, B, x, 0, 3.9, 2.4, 4.4, '#ffb060', 0.55); });
    [-1, 1].forEach(function (s) { hmTopi(E, B, -3 + s * 6.9, 4.6, 0.9, 'lollipop', { pot: '#b8603a', leaf: '#4e7a30' }); });
    // the tower: three storeys, an open belvedere of arches at the top, a pyramid roof
    wallBox(7, 9.6, 7, 'stucco', ST, 4, root, -12, 0, -8.6);
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(function (a) { var bt = B.sub(-12 + Math.sin(a) * 3.15, 0, -8.6 + Math.cos(a) * 3.15, a); bt.geo(Mk.st, '#f2e2c8', hmArcadeG(7.0, 3.0, 0.7, 3, 1.5, 2.5, 0.9), 0, 9.6, 0); hmBalus(bt, Mk.mt, IRON, 6.6, 0, 9.6, 0.3, { h: 0.9, sp: 0.16 }); });
    B.box(Mk.st, TR, 7.6, 0.3, 7.6, -12, 12.6, -8.6);
    hmTileRoof(E, B, 8.4, 8.4, 3.0, -12, 12.9, -8.6, tile); hmFinial(B, Mk.mt, '#c8a040', -12, 15.9, -8.6, 0.9);
    hmLamp(E, -12, 11, -8.6, root, 4, '#ffc880');
    var Bt = hmBr(K, { x: -12, y: 0, z: -5.1 }); hmWindow(Bt, 0, 5.2, 1.0, 1.6, wo({ hood: 'arch', shut: null }));
    // the east wing to the sea: one storey, a roof terrace with an iron rail and a pergola
    wallBox(12, 4.4, 9, 'stucco', ST, 4, root, 14, 0, -6.5);
    var Be = hmBr(K, { x: 14, y: 0, z: -2 }); [-3.6, 0, 3.6].forEach(function (x) { hmWindow(Be, x, 0, 1.6, 2.8, wo({ hood: 'arch', shut: null, cols: 2, rows: 3 })); });
    B.box(Mk.st, TR, 12.4, 0.3, 9.4, 14, 4.4, -6.5); hmBalus(B, Mk.mt, IRON, 12, 14, 4.7, -2.1, { h: 0.95, sp: 0.16 });
    hmPergola(E, B, 6, 5, 16, -6.5, 4.7, { vines: 20 });
    hmBougain(E, Be, -6.3, 0, 1.6, 4.2);
    // the guest villa to the west
    wallBox(14, 5, 8, 'stucco', ST, 4, root, -24, 0, -10); hmTileRoof(E, B, 15.6, 9.6, 2.6, -24, 5, -10, tile);
    var Bg = hmBr(K, { x: -24, y: 0, z: -6 }); [-4, 0, 4].forEach(function (x) { hmWindow(Bg, x, 0.6, 1.2, 2.2, wo({ hood: 'none' })); });
    // the terrace over the sea: stone, a balustrade along the cliff, the infinity pool, loungers and umbrellas, dinner under a pergola
    var stone = hmMat('#dccdb2', 0.08, [10, 6], { lines: 10 });
    hmBox(32, 0.4, 16, stone, 16, -0.4, 4.5, root).castShadow = false;
    hmPool(E, 18, 6, 19, 6.0, 0.0);
    hmBox(0.4, 0.6, 6.6, std({ color: '#d8c8b0' }), 28.3, -0.6, 6.0, root);
    hmBalus(B.sub(31.6, 0, 4.5, Math.PI / 2), Mk.st, '#f4ead8', 16, 0, 0, 0, { post: 4, urn: 0.8 });
    hmBalus(B, Mk.st, '#f4ead8', 30, 16.6, 0, 12.4, { post: 5, urn: 0.8 });
    for (var l = 0; l < 5; l++) hmLounger(E, B, 11 + l * 1.5, 10.6, Math.PI, '#f4f0e6');
    hmUmbrella(E, B, 19.5, 10.8, '#f4ecd8'); hmUmbrella(E, B, 25.5, 10.8, '#f4ecd8');
    hmPergola(E, B, 5, 4, 8, 3.6, 0, { vines: 30 });
    B.box(Mk.st, '#7a5a40', 3.0, 0.08, 1.1, 8, 0.74, 3.6); B.box(Mk.st, '#7a5a40', 0.12, 0.74, 0.8, 8, 0, 3.6);
    for (var ch = 0; ch < 6; ch++) { var cx = 8 + ((ch % 3) - 1) * 0.95, cz = 3.6 + (ch < 3 ? -0.9 : 0.9); B.box(Mk.fab, '#e8dcc8', 0.45, 0.45, 0.45, cx, 0, cz); B.box(Mk.st, '#7a5a40', 0.45, 0.5, 0.06, cx, 0.45, cz + (ch < 3 ? -0.2 : 0.2)); }
    hmLamp(E, 8, 2.6, 3.6, root, 1.6, '#ffd090'); hmPud(E, B, 8, 3.6, 5);
    for (var lp = 0; lp < 5; lp++) hmTopi(E, B, 3 + lp * 5.6, -1.2, 0.75, 'lollipop', { pot: '#b8603a', leaf: '#4e7a30' });
    // the stairs down the cliff to the dock, a speedboat
    for (var st = 0; st < 3; st++) { var sx = 33 + st * 2.6, sy = -st * 4.8; B.box(Mk.st, '#e8dcc4', 2.0, 0.5, 5.4, sx, sy - 0.5, -6 - (st % 2) * 4); hmFlight(B, Mk.st, '#e8dcc4', sx + 1.2, -6 - (st % 2) * 4, 1.4, 1, 0, 0.1, sy); }
    var dock = hmMat('#8a6a4a', 0.12, [4, 1], { lines: 8 }); hmBox(14, 0.4, 3, dock, 48, E.seaY + 0.3, -8, root);
    var sb = new T.Group(); sb.position.set(48, E.seaY + 0.2, -11.5); sb.rotation.y = 0.05; root.add(sb);
    var SK = hmKit(E), SB = hmBr(SK), hs = new T.Shape(); hs.moveTo(-4, 0); hs.lineTo(3, 0); hs.quadraticCurveTo(4.6, 0.2, 5, 1.1); hs.lineTo(-4, 1.1); hs.lineTo(-4, 0);
    var hgb = new T.ExtrudeGeometry(hs, { depth: 2.2, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.2, bevelSegments: 2 }); hgb.translate(0, -0.4, -1.1); SB.geo(Mk.sm, '#f8f8f8', hgb, 0, 0, 0); SB.box(Mk.sm, '#1a3a5a', 9.2, 0.18, 2.6, 0.5, 0.1, 0); SB.box(Mk.sm, '#10141c', 1.6, 0.6, 1.8, 0.6, 0.7, 0); SB.box(Mk.fab, '#e8dcc8', 2.4, 0.3, 1.9, -2.2, 0.7, 0);
    SK.flush(sb);
    // the front court: a tiled fountain, gravel, the drive between cypress and lavender, lemon trees in pots, lanterns
    var grav = hmMat('#d8c8a8', 0.1, [4, 14]);
    hmSlab(5, 40, grav, -3, 26, 0, root); hmSlab(16, 10, grav, -3, 9.6, 0, root);
    hmFountain(E, -14, 12, 0.7); hmPud(E, B, -14, 12, 6);
    for (var dz = 16; dz < 44; dz += 6) { hmLantern(E, B, -6.2, dz, 2.6, { pud: 3.6 }); hmLantern(E, B, 0.2, dz + 3, 2.6, { pud: 3.6 }); }
    [-1, 1].forEach(function (s) { hmFlowers(E, B, 1.3, 26, -3 + s * 3.4, 29, ['#8a6ac8', '#9a7ad8', '#7a5ab8', '#a88ae0'], 160); });
    hmTrees(E, 'palm', [[8, 13, 0.75], [10, -1, 0.7], [-16, 6, 0.8], [26, -4, 0.65], [-30, 2, 0.7]]);
    var cyp = []; for (var z2 = 16; z2 < 44; z2 += 6) { cyp.push([-7.6, z2, 0.42]); cyp.push([1.6, z2, 0.42]); }
    for (var b = 0; b < 40; b++) { var x0 = -40 - r() * 200, z0 = (r() - 0.5) * 300; cyp.push([x0, z0, 0.4 + r() * 0.3, E.land(x0, z0)]); }
    hmTrees(E, 'tallcyp', cyp);
    var oli = [[-14, 16, 0.8], [8, 20, 0.75], [-20, -20, 0.9], [4, -18, 0.8], [-34, 10, 0.8]]; for (var o = 0; o < 50; o++) { var ox = -50 - r() * 150, oz = (r() - 0.5) * 220; oli.push([ox, oz, 0.6 + r() * 0.3, E.land(ox, oz)]); }
    hmTrees(E, 'olive', oli);
    // a sailboat out at sea
    var sail = new T.Group(); sail.position.set(170, E.seaY, 60); root.add(sail);
    hmBox(6, 1, 2, std({ color: '#fbf8f0' }), 0, -0.3, 0, sail); var sm = new T.Mesh(new T.PlaneGeometry(4, 8), std({ color: '#fbf8f0', side: T.DoubleSide })); sm.position.set(0, 5, 0); sm.rotation.y = 0.4; sail.add(sm);
    E.boat = sail;
    E.door = { x: -3, y: 0, z: 3.6 }; E.walk = { x: -3, z0: 18, z1: 4.6 };
    E.rep = { x: -1.6, z: 4.1 };
    E.keyCam = [[-0.9, 1.75, 8.8], [-2.4, 1.4, 4.2]];
    E.air = [[80, 26, 64], [26, 9, 30], [0, 3, -4], [-3, 5, -5], 34];
    E.yard = [[36, 3.4, 18], [30, 2.6, 13], [18, 1.2, 4], [4, 4, -6], 26]; E.yardMe = [22, 0, 9.8];
    E.end = [[-10, 2.2, 27], [-34, 11, 46], [0, 4, -4], [20, 4, 0], 46];
    E.R = 46;
  };

  // a dormer on a roof slope facing +z: a little gabled box with a window
  function hmDormer(E, B, x, y, z, glass, slate) {
    var Mk = E.km; B.box(Mk.st, '#f2ece0', 1.8, 1.7, 2.6, x, y, z - 1.3);
    hmWindow(B.sub(x, y, z, 0), 0, 0.25, 0.9, 1.2, { glass: glass, m: Mk.st, c: '#fbf8f2', hood: 'none', t: 0.1, d: 0.08 });
    var g = hmGable(2.2, 3.0, 1.0, slate, 0, 0, 0, null, true); var p = B.pt(x, y + 1.7, z - 1.3); g.position.set(p[0], p[1], p[2]); g.castShadow = true; E.root.add(g);
  }
  // a little round temple: a ring of columns under a dome
  function hmTholos(E, B, x, z, r, h, c) {
    var T = TH(), Mk = E.km; B.cyl(Mk.st, c, r + 0.8, r + 1.0, 0.6, 24, x, 0, z); B.cyl(Mk.st, c, r + 0.4, r + 0.4, 0.3, 24, x, 0.6, z);
    for (var i = 0; i < 8; i++) { var a = i / 8 * 6.283; hmCol(B, Mk.st, c, x + Math.sin(a) * r, z + Math.cos(a) * r, h, 0.22, { cap: 'ion', y: 0.9 }); }
    B.cyl(Mk.st, c, r + 0.4, r + 0.4, 0.6, 24, x, 0.9 + h, z);
    var d = new T.SphereGeometry(r + 0.3, 24, 10, 0, 6.283, 0, Math.PI / 2); B.geo(Mk.sm, '#e8e2d4', d, x, 1.5 + h, z); hmFinial(B, Mk.mt, '#c8a040', x, 1.5 + h + r + 0.2, z, 0.8);
    hmUrn(B, Mk.st, c, x, 0.9, z, 1.2);
  }

  HM_HOME[3] = function (E, v) {   // IVORY GATE MANOR: white stone, a portico of columns, a fountain in a round drive, gardens behind
    var root = E.root, r = rng(33), T = TH(), K = E.kit, Mk = E.km, B = hmBr(K);
    var SO = { c: '#e6dccb' }, TC = '#efe8da', P0 = 0.75;
    var slate = std({ map: cvTex(hmSlateTex('#5a6270'), [6, 3]), roughness: 0.6, metalness: 0.1 });
    var wm = hmWinMat('light', E.L.lights * 0.6 + 0.2); E.wins.push(wm);
    var shut = std({ map: hmShutTex('#2a3a34'), roughness: 0.6 });
    var wo = function (o) { return Object.assign({ glass: wm, m: Mk.st, c: TC, mt: Mk.mt }, o); };
    // the main block: three floors, quoins, bands, a dentil cornice, a slate roof with dormers and chimneys
    hmBlock(E, { x: 0, y: 0, z: -7, w: 24, d: 14, h: 11, wc: SO.c, trim: TC, bands: [3.9, 7.5], quoins: 1, cs: 0.9 });
    var rf = new T.Mesh(hmHipG(25.4, 15.4, 4.6), slate); rf.position.set(0, 11.6, -7); rf.castShadow = true; rf.receiveShadow = true; root.add(rf);
    [-7, 7].forEach(function (x) { B.box(Mk.st, '#ece4d4', 1.4, 4.4, 1.0, x, 12.2, -9.5); B.box(Mk.st, TC, 1.7, 0.3, 1.3, x, 16.6, -9.5); [-0.35, 0.35].forEach(function (o) { B.cyl(Mk.st, '#b8603a', 0.14, 0.16, 0.6, 8, x + o, 16.9, -9.5); }); });
    [-6, 0, 6].forEach(function (x) { hmDormer(E, B, x, 12.0, -1.0, wm, slate); });
    var Bf = hmBr(K, { x: 0, y: 0, z: 0 });
    [-10, -6.8, 6.8, 10].forEach(function (x) { hmWindow(Bf, x, 0.9, 1.4, 2.5, wo({ hood: 'cornice', shut: shut })); hmWindow(Bf, x, 4.5, 1.4, 2.3, wo({ hood: 'ped', shut: shut })); hmWindow(Bf, x, 8.2, 1.2, 1.6, wo({ hood: 'key' })); });
    [-3.4, 3.4].forEach(function (x) { hmWindow(Bf, x, 0.9, 1.4, 2.7, wo({ hood: 'cornice' })); hmWindow(Bf, x, 4.5, 1.4, 2.3, wo({ hood: 'cornice', bal: 1, balC: '#1c1c20' })); hmWindow(Bf, x, 8.2, 1.2, 1.6, wo({ hood: 'key' })); });
    hmWindow(Bf, 0, 4.5, 1.6, 2.5, wo({ hood: 'arch' })); hmWindow(Bf, 0, 8.2, 1.2, 1.6, wo({ hood: 'key' }));
    hmDoor(E, Bf, 0, P0, 2.0, 3.0, { col: '#1e2a24', glazed: 0, fan: 1, c: TC, lx: 0.8 });
    // the rear facade: windows over the gardens, french doors onto the terrace
    var Bb = hmBr(K, { x: 0, y: 0, z: -14, ry: Math.PI });
    [-10, -6.8, -3.4, 3.4, 6.8, 10].forEach(function (x) { hmWindow(Bb, x, 0.6, 1.4, 2.9, wo({ hood: 'cornice', cols: 2, rows: 3 })); hmWindow(Bb, x, 4.5, 1.4, 2.3, wo({ hood: 'ped', shut: shut })); hmWindow(Bb, x, 8.2, 1.2, 1.6, wo({ hood: 'key' })); });
    hmWindow(Bb, 0, 0.6, 2.2, 3.2, wo({ hood: 'arch', cols: 2, rows: 3 })); hmWindow(Bb, 0, 4.5, 1.6, 2.5, wo({ hood: 'arch', bal: 1, balC: '#1c1c20' }));
    // the portico: a podium, six ionic columns, the entablature, a pediment with your crest, the steps
    wallBox(13.4, P0, 6.4, 'stone', { c: '#e4dccb' }, 3, root, 0, 0, 3.0); B.box(Mk.st, TC, 13.6, 0.1, 6.6, 0, P0 - 0.1, 3.0);
    for (var c = 0; c < 6; c++) hmCol(B, Mk.st, TC, -5.2 + c * 2.08, 5.3, 8.0, 0.36, { cap: 'ion', y: P0 });
    [-1, 1].forEach(function (s) { B.box(Mk.st, TC, 0.9, 8.0, 0.4, s * 5.2, P0, 0.2); });
    var ey = P0 + 8.0;
    B.box(Mk.st, TC, 12.6, 0.7, 6.0, 0, ey, 2.9); B.box(Mk.st, '#f4efe4', 12.4, 0.6, 5.8, 0, ey + 0.7, 2.9);
    hmCornice(B, Mk.st, TC, 0, 2.9, 12.6, 6.0, ey + 1.3, 0.7, true);
    hmPedi(B, Mk.st, TC, 13.2, 2.8, 6.0, 0, ey + 2.05, 2.9); hmCrest(E, 1.7, v.me.last, 0, ey + 3.05, 5.95, 0);
    hmFlight(B, Mk.st, TC, 0, 8.7, 9, 5, 0.15, 0.5, 0);
    [-1, 1].forEach(function (s) { B.box(Mk.st, TC, 0.9, 1.1, 2.6, s * 4.9, 0, 7.4); hmUrn(B, Mk.st, TC, s * 4.9, 1.1, 7.6, 1.2); hmTopi(E, B, s * 3.6, 4.6, 0.9, 'cone', { pot: '#e8e2d6', y: P0 }); hmLantern(E, B, s * 4.9, 6.6, 0.9, { y: 1.1, pud: 4 }); });
    hmLamp(E, 0, ey - 0.6, 2.8, root, 2.2, '#ffd8a0');
    // the wings: two storeys, hip roofs, pedimented windows
    [-1, 1].forEach(function (s) {
      var wx = s * 18.2;
      hmBlock(E, { x: wx, y: 0, z: -6, w: 12.4, d: 10, h: 7.6, wc: SO.c, trim: TC, bands: [3.9], quoins: 1, cs: 0.8 });
      var wr = new T.Mesh(hmHipG(13.6, 11.2, 3.4), slate); wr.position.set(wx, 8.1, -6); wr.castShadow = true; root.add(wr);
      var Bw = hmBr(K, { x: wx, y: 0, z: -1 });
      [-3.6, 0, 3.6].forEach(function (x) { hmWindow(Bw, x, 0.8, 1.4, 2.4, wo({ hood: x ? 'cornice' : 'ped', shut: shut })); hmWindow(Bw, x, 4.5, 1.3, 2.0, wo({ hood: 'cornice', shut: shut })); });
      hmHedge2(E, B, 11.4, 0.9, 0.9, wx, 0.2, '#2f5a28');
    });
    // the forecourt: the round drive and its fountain, a lawn inside, lanterns round it
    var grav = hmMat('#d8d0bc', 0.1, [8, 8]);
    var ring = new T.Mesh(new T.RingGeometry(7.5, 13, 56), grav); ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.02, 21); ring.receiveShadow = true; root.add(ring);
    var lawnIn = new T.Mesh(new T.CircleGeometry(7.5, 40), std({ color: '#5a9a40', roughness: 0.95 })); lawnIn.rotation.x = -Math.PI / 2; lawnIn.position.set(0, 0.025, 21); root.add(lawnIn);
    hmSlab(16, 8, grav, 0, 11, 0, root); hmSlab(6.5, 150, grav, 0, 108, 0, root);
    hmFountain(E, 0, 21, 1.15);
    var hd = 7.2; for (var a = 0; a < 20; a++) { var an = a / 20 * 6.283; if (Math.abs(Math.sin(an)) > 0.92 && Math.cos(an) > -2) { if (an > Math.PI) continue; } B.box(Mk.lf, '#2e5826', 2.2, 0.55, 0.5, Math.cos(an) * hd, 0, 21 + Math.sin(an) * hd, -an + Math.PI / 2); }
    for (var la = 0; la < 8; la++) { var lan = (la + 0.5) / 8 * 6.283; if (Math.sin(lan) < -0.7) continue; hmLantern(E, B, Math.cos(lan) * 13.8, 21 + Math.sin(lan) * 13.8, 3.2, { pud: 4.4 }); }
    for (var hz = 36; hz < 170; hz += 12) { hmLantern(E, B, -4.4, hz, 3.4, { pud: 4 }); hmLantern(E, B, 4.4, hz + 6, 3.4, { pud: 4 }); }
    // gate piers with urns at the end of the drive, iron gates thrown open
    [-1, 1].forEach(function (s) { B.box(Mk.st, '#ece4d4', 1.4, 3.6, 1.4, s * 4.4, 0, 80); B.box(Mk.st, TC, 1.7, 0.3, 1.7, s * 4.4, 3.6, 80); hmUrn(B, Mk.st, TC, s * 4.4, 3.9, 80, 1.4); B.box(Mk.st, '#ece4d4', 26, 1.6, 0.5, s * 17.8, 0, 80); });
    // the parterres either side, the hedges along the front
    [-1, 1].forEach(function (s) { hmParterre(E, B, 15, 11, s * 22, 15, { topi: 'cone', bed: ['#d84a6a', '#f0e0f0', '#e8c840', '#c84a8a'] }); hmHedge2(E, B, 7.4, 1.1, 1.0, s * 9.6, 1.0, '#2f5a28'); hmTopi(E, B, s * 13.4, 1.0, 0.9, 'ball', { pot: false, leaf: '#2e5826' }); });
    // the back: a terrace with a balustrade, steps down to a long canal, hedges and cones along it, a temple at the end
    wallBox(30, 0.8, 7, 'stone', { c: '#e4dccb' }, 3, root, 0, 0, -17.5); B.box(Mk.st, TC, 30.2, 0.1, 7.2, 0, 0.7, -17.5);
    hmBalus(B.sub(0, 0, -21.1, Math.PI), Mk.st, TC, 30, 0, 0.8, 0, { post: 3.75, urn: 0.9, gap: 6 });
    hmFlight(B.sub(0, 0, -21, Math.PI), Mk.st, TC, 0, 2.5, 6, 4, 0.2, 0.6, 0);
    hmPool(E, 5, 46, 0, -50, 0); var cb = std({ color: '#9ad0e0', roughness: 0.05, metalness: 0.3 });
    for (var cz = -28; cz > -74; cz -= 6) { [-1, 1].forEach(function (s) { hmTopi(E, B, s * 5.2, cz, 1.0, 'cone', { pot: false, leaf: '#2e5826' }); hmHedge2(E, B, 0.8, 1.0, 5, s * 8.4, cz - 3, '#2f5a28'); }); }
    hmTholos(E, B, 0, -80, 3.2, 4.6, TC);
    [-1, 1].forEach(function (s) { hmParterre(E, B, 14, 18, s * 19, -42, { topi: 'spiral', mid: true }); });
    // trees: the oak alley, oaks on the lawns, woods round it all
    var oaks = [[-30, 22, 1.5], [30, 20, 1.4], [-38, -4, 1.6], [38, -2, 1.5], [-26, -30, 1.4], [28, -30, 1.5], [-32, -64, 1.5], [32, -66, 1.5]];
    for (var oz = 34; oz < 170; oz += 11) { oaks.push([-8.5, oz, 1.0 + r() * 0.15]); oaks.push([8.5, oz + 4, 1.0 + r() * 0.15]); }
    for (var b = 0; b < 80; b++) { var ab = r() * 6.28, dd = 70 + r() * 180; oaks.push([Math.cos(ab) * dd, Math.sin(ab) * dd, 1.1 + r() * 0.6]); }
    hmTrees(E, 'oak', oaks, ['#355e26', '#3e6a2a', '#2f5622', '#4a7030']);
    E.door = { x: 0, y: P0, z: 0.6 }; E.walk = { x: 0, z0: 15, z1: 2.1, yAt: function (z) { return P0 * hmSS(8.75, 6.2, z); } };
    E.rep = { x: 1.3, z: 1.6 };
    E.keyCam = [[3.0, 2.4, 4.0], [0.5, 1.95, 1.6]];
    E.air = [[52, 36, 104], [22, 12, 42], [0, 3, 8], [0, 5, -4], 40];
    E.yard = [[-7, 2.6, -76], [-3, 3.4, -58], [0, 3, -40], [0, 6, -10], 30]; E.yardMe = [1.0, 0, -73.6];
    E.end = [[-3, 1.6, 34], [0, 15, 74], [0, 5, 0], [0, 6, -4], 46];
    E.R = 60;
  };
  // ------------------------------------------------------------------ v41: the rooms, furnished (the kit from 12-kit.js, indoors)
  function hmRugTex(W, D, c1, c2, c3) {   // a patterned rug: a border, a field, a medallion
    return cvm(W, D, 40, function (g, w, h) {
      g.fillStyle = c1; g.fillRect(0, 0, w, h); g.fillStyle = c2; g.fillRect(0.18, 0.18, w - 0.36, h - 0.36); g.fillStyle = c1; g.fillRect(0.34, 0.34, w - 0.68, h - 0.68);
      g.fillStyle = c3; for (var x = 0.5; x < w - 0.4; x += 0.32) { g.beginPath(); g.moveTo(x, 0.26); g.lineTo(x + 0.08, 0.18); g.lineTo(x + 0.16, 0.26); g.lineTo(x + 0.08, 0.34); g.fill(); g.beginPath(); g.moveTo(x, h - 0.26); g.lineTo(x + 0.08, h - 0.18); g.lineTo(x + 0.16, h - 0.26); g.lineTo(x + 0.08, h - 0.34); g.fill(); }
      g.fillStyle = c2; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.24, h * 0.24, 0, 0, 7); g.fill(); g.fillStyle = c3; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.12, h * 0.12, 0, 0, 7); g.fill();
      var r = rng(hash(c1 + c2)); for (var i = 0; i < 900; i++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',0.06)'; g.fillRect(r() * w, r() * h, 0.04, 0.04); }
    });
  }
  function hmRug(Z, x, z, w, d, cols) { var T = TH(), m = new T.Mesh(new T.PlaneGeometry(w, d), std({ map: cvTex(hmRugTex(w, d, cols[0], cols[1], cols[2])), roughness: 1 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); m.receiveShadow = true; Z.root.add(m); return m; }
  // a sofa w wide facing +z (turned by ry): a base, seat and back cushions, arms; an armchair is a short sofa
  function hmSofa(Z, B, x, z, ry, w, c, o) {
    o = o || {}; var Mk = Z.km, b = B.sub(x, 0, z, ry), n = Math.max(1, Math.round(w / 0.9)), cw = (w - 0.4) / n, dk = mixHex(c, '#000000', 0.18);
    b.box(Mk.st, o.leg || '#2a2420', w, 0.1, 0.9, 0, 0, 0); b.box(Mk.fab, dk, w, 0.28, 0.95, 0, 0.1, 0);
    for (var i = 0; i < n; i++) { var cx = -w / 2 + 0.2 + cw * (i + 0.5); b.box(Mk.fab, c, cw - 0.04, 0.16, 0.7, cx, 0.38, 0.08); b.box(Mk.fab, c, cw - 0.06, 0.5, 0.22, cx, 0.42, -0.3, 0, -0.12); }
    b.box(Mk.fab, dk, w, 0.5, 0.2, 0, 0.38, -0.4); [-1, 1].forEach(function (s) { b.box(Mk.fab, dk, 0.2, 0.38, 0.95, s * (w / 2 - 0.1), 0.38, 0); });
    if (o.pillows !== false) [-1, 1].forEach(function (s) { b.box(Mk.fab, o.pc || '#c8a060', 0.4, 0.36, 0.12, s * (w / 2 - 0.45), 0.52, -0.16, 0, 0, s * 0.12); });
  }
  function hmTable(Z, B, x, z, w, d, h, top, leg, round) {
    var T = TH(), Mk = Z.km;
    if (round) { B.cyl(Mk.sm, top, w / 2, w / 2, 0.06, 32, x, h - 0.06, z); B.cyl(Mk.mt, leg, 0.08, 0.12, h - 0.06, 10, x, 0, z); B.cyl(Mk.mt, leg, w * 0.25, w * 0.28, 0.06, 20, x, 0, z); return; }
    B.box(Mk.sm, top, w, 0.06, d, x, h - 0.06, z); [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { B.box(Mk.mt, leg, 0.05, h - 0.06, 0.05, x + a * (w / 2 - 0.08), 0, z + b * (d / 2 - 0.08)); }); });
  }
  // a big arrangement of flowers in a vase
  function hmBouquet(Z, B, x, y, z, s, cols) {
    var T = TH(), Mk = Z.km, r = rng(hash('bq' + x + z));
    B.geo(Mk.sm, '#f4f0ea', hmLathe([[0, 0], [0.12, 0], [0.16, 0.1], [0.1, 0.3], [0.14, 0.42], [0, 0.42]], 12, s), x, y, z);
    for (var i = 0; i < 70; i++) { var a = r() * 6.283, el = Math.acos(r() * 0.9), rr = 0.42 * s; var g = new T.IcosahedronGeometry(0.06 * s + r() * 0.04 * s, 0); B.geo(Mk.lf, r() < 0.25 ? '#3e6a30' : pick(r, cols || ['#f4d0dc', '#ffffff', '#e86a8a', '#f8e8f0']), g, x + Math.cos(a) * Math.sin(el) * rr, y + 0.5 * s + Math.cos(el) * rr * 0.9, z + Math.sin(a) * Math.sin(el) * rr); }
  }
  function hmPlant(Z, B, x, z, s, kind) {
    var T = TH(), Mk = Z.km, r = rng(hash('pl' + x + z));
    B.geo(Mk.sm, kind === 'terra' ? '#b8603a' : '#2a2a2e', hmLathe([[0, 0], [0.2, 0], [0.26, 0.5], [0.28, 0.52], [0, 0.52]], 12, s), x, 0, z);
    for (var i = 0; i < 26; i++) { var g = new T.IcosahedronGeometry(0.16 * s + r() * 0.08 * s, 0); g.scale(1.4, 0.4, 1); g.rotateZ((r() - 0.5) * 1.2); g.rotateY(r() * 6.28); var hh = 0.6 + r() * 1.3; B.geo(Mk.lf, r() < 0.5 ? '#3e7a34' : '#2e6228', g, x + (r() - 0.5) * 0.6 * s * hh, (0.5 + hh) * s, z + (r() - 0.5) * 0.6 * s * hh); }
    B.cyl(Mk.st, '#5a4030', 0.02 * s, 0.03 * s, 1.6 * s, 5, x, 0.5 * s, z);
  }
  // a console against a wall (facing +z in B's frame) with a mirror over it, two lamps and a bouquet
  function hmConsole(Z, B, x, y, w, o) {
    var T = TH(), Mk = Z.km; o = o || {};
    B.box(Mk.sm, o.top || '#f2ede4', w, 0.06, 0.45, x, 0.82, 0.24); [-1, 1].forEach(function (s) { B.box(Mk.mt, o.leg || '#c8a050', 0.06, 0.82, 0.06, x + s * (w / 2 - 0.1), 0, 0.4); B.box(Mk.mt, o.leg || '#c8a050', 0.06, 0.82, 0.06, x + s * (w / 2 - 0.1), 0, 0.08); });
    var mir = std({ color: '#d8e0e8', roughness: 0.02, metalness: 1.0 }); var mg = new T.PlaneGeometry(w * 0.7, 1.3); mg.translate(0, 0.65, 0); B.geo(mir, '#ffffff', mg, x, 1.3, 0.03);
    B.box(Mk.mt, o.leg || '#c8a050', w * 0.7 + 0.16, 0.08, 0.06, x, 1.22, 0.04); B.box(Mk.mt, o.leg || '#c8a050', w * 0.7 + 0.16, 0.08, 0.06, x, 2.6, 0.04); B.box(Mk.mt, o.leg || '#c8a050', 0.08, 1.46, 0.06, x - w * 0.35 - 0.04, 1.22, 0.04); B.box(Mk.mt, o.leg || '#c8a050', 0.08, 1.46, 0.06, x + w * 0.35 + 0.04, 1.22, 0.04);
    [-1, 1].forEach(function (s) { var lx = x + s * (w / 2 - 0.3); B.cyl(Mk.sm, '#f4f0ea', 0.08, 0.12, 0.4, 10, lx, 0.88, 0.24); B.cyl(Mk.gl, '#ffe8c0', 0.18, 0.13, 0.26, 12, lx, 1.28, 0.24); var p = B.pt(lx, 1.42, 0.3); Z.lamps.push(glowSprite('#ffd8a0', 1.0, 0.75, Z.root, p[0], p[1], p[2])); });
    hmBouquet(Z, B, x, 0.88, 0.24, 0.9);
  }
  function hmSconce2(Z, B, x, y) { var Mk = Z.km, p = B.pt(x, y + 0.2, 0.22); B.box(Mk.mt, '#c8a050', 0.12, 0.3, 0.06, x, y, 0.03); B.cyl(Mk.gl, '#ffe2b0', 0.09, 0.12, 0.22, 10, x, y + 0.1, 0.2); Z.lamps.push(glowSprite('#ffd8a0', 0.9, 0.8, Z.root, p[0], p[1], p[2])); hmWash2(Z, B, x, y - 0.4, 0.08, 1.0, 1.8, '#ffc880', 0.5); }
  // a door in a side wall (B faces into the room): a dark leaf, a casing, a little pediment for the grand rooms
  function hmInDoor(Z, B, x, w, h, c, ped, leaf) {
    var T = TH(), Mk = Z.km, dm = std({ map: cvTex(hmDoorTex(leaf || '#5a3a24', 0)), roughness: 0.4 }); [-1, 1].forEach(function (s) { var g = new T.PlaneGeometry(w / 2, h); g.translate(0, h / 2, 0); B.geo(dm, '#ffffff', g, x + s * w / 4, 0, 0.02); });
    B.box(Mk.st, c, 0.16, h, 0.08, x - w / 2 - 0.08, 0, 0.04); B.box(Mk.st, c, 0.16, h, 0.08, x + w / 2 + 0.08, 0, 0.04); B.box(Mk.st, c, w + 0.32, 0.16, 0.1, x, h, 0.05);
    if (ped) { B.box(Mk.st, c, w + 0.6, 0.1, 0.2, x, h + 0.2, 0.1); B.geo(Mk.st, c, hmPedG(w + 0.6, 0.4, 0.18), x, h + 0.3, 0.1); }
  }
  function hmPiano(Z, B, x, z, ry) {
    var T = TH(), Mk = Z.km, b = B.sub(x, 0, z, ry), s = new T.Shape(); s.moveTo(-0.75, 0); s.lineTo(0.75, 0); s.lineTo(0.75, 0.8); s.bezierCurveTo(0.75, 1.6, 0.2, 1.4, 0.1, 2.0); s.lineTo(-0.75, 2.0); s.lineTo(-0.75, 0);
    var g = new T.ExtrudeGeometry(s, { depth: 0.32, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, 1.0, 0); b.geo(Mk.sm, '#0c0c0e', g, 0, 0, -1.0);
    var lid = new T.ShapeGeometry(s); lid.rotateX(Math.PI / 2); lid.rotateZ(-0.5); lid.translate(0.75, 1.02, 0); b.geo(Mk.sm, '#0c0c0e', lid, 0, 0, -1.0);
    [[-0.6, -0.9], [0.6, -0.9], [0, 0.8]].forEach(function (l) { b.box(Mk.sm, '#0c0c0e', 0.1, 0.7, 0.1, l[0], 0, l[1]); });
    b.box(Mk.sm, '#f8f8f4', 1.4, 0.04, 0.16, 0, 0.72, -1.05); b.box(Mk.sm, '#0c0c0e', 0.8, 0.5, 0.35, 0, 0, -1.6);
  }
  // the room's finish: baseboards, a crown moulding, and (for the grand rooms) panels below a chair rail
  function hmFinish(Z, B, W, D, H, c, panel) {
    var Mk = Z.km;
    B.box(Mk.st, c, W, 0.18, 0.04, 0, 0, -D / 2 + 0.02); [-1, 1].forEach(function (s) { B.box(Mk.st, c, 0.04, 0.18, D, s * (W / 2 - 0.02), 0, 0); });
    B.box(Mk.st, c, W, 0.22, 0.14, 0, H - 0.22, -D / 2 + 0.07); B.box(Mk.st, c, W, 0.22, 0.14, 0, H - 0.22, D / 2 - 0.07); [-1, 1].forEach(function (s) { B.box(Mk.st, c, 0.14, 0.22, D, s * (W / 2 - 0.07), H - 0.22, 0); B.box(Mk.st, c, 0.24, 0.1, D, s * (W / 2 - 0.12), H - 0.32, 0); });
    if (panel) [-1, 1].forEach(function (s) {
      B.box(Mk.st, c, 0.06, 0.08, D, s * (W / 2 - 0.03), 0.95, 0);
      for (var pz = -D / 2 + 0.9; pz < D / 2 - 0.6; pz += 1.3) { [[0.3, 0.55], [0.3, 0.55]].slice(0, 1).forEach(function () { B.box(Mk.st, c, 0.04, 0.05, 1.0, s * (W / 2 - 0.02), 0.3, pz); B.box(Mk.st, c, 0.04, 0.05, 1.0, s * (W / 2 - 0.02), 0.8, pz); B.box(Mk.st, c, 0.04, 0.55, 0.05, s * (W / 2 - 0.02), 0.3, pz - 0.5); B.box(Mk.st, c, 0.04, 0.55, 0.05, s * (W / 2 - 0.02), 0.3, pz + 0.5); }); }
    });
  }
  // what each room holds
  var HM_FURN = {
    1: function (Z, v, B, K) {
      hmRug(Z, Z.W * 0.12, -1.4, 4.2, 3.0, ['#7a3e32', '#c8a070', '#2a3a4a']);
      hmSofa(Z, B, Z.W * 0.12, -2.9, 0, 3.0, '#4a5a6e'); hmSofa(Z, B, Z.W * 0.12 + 2.3, -0.9, -Math.PI / 2, 1.0, '#8a6a4a', { pillows: false });
      hmTable(Z, B, Z.W * 0.12, -1.3, 1.3, 0.7, 0.42, '#6a4428', '#3a2a1e');
      hmPlant(Z, B, -Z.W / 2 + 1.0, -Z.D / 2 + 1.0, 0.8);
      [-1, 1].forEach(function (s) { hmInDoor(Z, hmBr(K, { x: s * (Z.W / 2 - 0.01), y: 0, z: Z.D * 0.28, ry: -s * Math.PI / 2 }), 0, 0.9, 2.1, '#ffffff', 0, '#7a5a3a'); });
    },
    2: function (Z, v, B, K) {
      hmRug(Z, Z.W * 0.14, -1.6, 5.0, 3.4, ['#3a3a42', '#5a5a64', '#8a8a94']);
      var b = B; hmSofa(Z, b, Z.W * 0.14, -3.4, 0, 3.6, '#d8d0c4', { pc: '#2a3a5a' }); hmSofa(Z, b, Z.W * 0.14 + 2.6, -1.6, -Math.PI / 2, 2.2, '#d8d0c4', { pc: '#2a3a5a' });
      hmTable(Z, b, Z.W * 0.14, -1.5, 1.6, 0.9, 0.38, '#f2f0ea', '#1a1a1e');
      for (var st = 0; st < 3; st++) { b.cyl(Z.km.mt, '#2a2a2e', 0.03, 0.03, 0.75, 6, -Z.W * 0.28 - 1.2 + st * 1.2, 0, 1.9); b.cyl(Z.km.fab, '#3a3a40', 0.22, 0.2, 0.08, 12, -Z.W * 0.28 - 1.2 + st * 1.2, 0.75, 1.9); }
      hmPlant(Z, B, Z.W / 2 - 1.0, -Z.D / 2 + 1.0, 1.0); hmPlant(Z, B, -Z.W / 2 + 0.9, -Z.D / 2 + 1.0, 0.9);
      hmBouquet(Z, B, -Z.W * 0.28, 1.06, 1.0, 0.7, ['#ffffff', '#f4e8d8']);
    },
    3: function (Z, v, B, K) {
      hmFinish(Z, B, Z.W, Z.D, Z.H, '#fbf8f2', 1);
      hmTable(Z, B, 0, -2.4, 1.6, 0, 0.78, '#2a1e18', '#c8a050', true); hmBouquet(Z, B, 0, 0.78, -2.4, 1.5);
      [-1, 1].forEach(function (s) {
        var Bw = hmBr(K, { x: s * (Z.W / 2 - 0.01), y: 0, z: 0, ry: -s * Math.PI / 2 });
        hmConsole(Z, Bw, -s * 1.2, 0, 1.8); hmInDoor(Z, Bw, s * 3.6, 1.3, 2.6, '#fbf8f2', 1, '#3a2a20'); hmSconce2(Z, Bw, -s * 3.0, 2.0); hmSconce2(Z, Bw, s * 0.6, 2.0);
      });
      hmRug(Z, 0, 0.2, 2.4, 3.6, ['#5a2a2a', '#b89a70', '#2a3040']);
      hmPlant(Z, B, -Z.W / 2 + 1.2, Z.D / 2 - 1.4, 1.0); hmPlant(Z, B, Z.W / 2 - 1.2, Z.D / 2 - 1.4, 1.0);
    },
    4: function (Z, v, B, K) {
      hmRug(Z, Z.W * 0.14, -1.2, 4.4, 3.2, ['#3a5a7a', '#e8dcc8', '#b8603a']);
      hmSofa(Z, B, Z.W * 0.14, -3.0, 0, 3.2, '#e8dcc8', { pc: '#3a6a8a' }); [-1, 1].forEach(function (s) { hmSofa(Z, B, Z.W * 0.14 + s * 2.3, -0.9, -s * Math.PI / 2, 1.0, '#c8b498', { pillows: false }); });
      hmTable(Z, B, Z.W * 0.14, -1.2, 1.3, 0.8, 0.42, '#7a5a40', '#3a2a1e'); hmBouquet(Z, B, Z.W * 0.14, 0.42, -1.2, 0.6, ['#f8e070', '#ffffff', '#e8a040']);
      hmTable(Z, B, -Z.W * 0.3, -0.5, 1.0, 2.4, 0.76, '#7a5a40', '#3a2a1e');
      for (var c = 0; c < 6; c++) { var cz = -0.5 + ((c % 3) - 1) * 0.8, cx = -Z.W * 0.3 + (c < 3 ? -0.75 : 0.75); B.box(Z.km.fab, '#d8c8b0', 0.45, 0.46, 0.45, cx, 0, cz); B.box(Z.km.st, '#7a5a40', 0.06, 0.6, 0.45, cx + (c < 3 ? -0.22 : 0.22), 0.46, cz); }
      hmBouquet(Z, B, -Z.W * 0.3, 0.76, -0.5, 0.6, ['#f8e070', '#ffffff', '#c83a8a']);
      var sb = hmBr(K, { x: Z.W / 2 - 0.01, y: 0, z: 1.5, ry: -Math.PI / 2 }); sb.box(Z.km.st, '#6a4a32', 2.2, 0.9, 0.5, 0, 0, 0.25); hmBouquet(Z, sb, -0.6, 0.9, 0.25, 0.5); hmSconce2(Z, sb, -1.6, 1.9); hmSconce2(Z, sb, 1.6, 1.9);
    },
    5: function (Z, v, B, K) {
      hmRug(Z, Z.W * 0.06, -1.8, 6.0, 4.2, ['#2a2a30', '#4a4a52', '#c8a060']);
      hmSofa(Z, B, Z.W * 0.06, -4.2, 0, 4.6, '#ece6dc', { pc: v.club.primary }); hmSofa(Z, B, Z.W * 0.06 + 3.1, -2.0, -Math.PI / 2, 3.0, '#ece6dc', { pc: v.club.primary }); hmSofa(Z, B, Z.W * 0.06 - 3.0, -1.6, Math.PI / 2, 1.0, '#3a3a40', { pillows: false });
      hmTable(Z, B, Z.W * 0.06, -1.9, 2.0, 1.0, 0.36, '#f4f0ea', '#c8a050');
      hmPiano(Z, B, -3.4, -Z.D / 2 + 3.4, 0.5);
      var Bw = hmBr(K, { x: Z.W / 2 - 0.01, y: 0, z: 0, ry: -Math.PI / 2 });
      for (var wx = 0; wx < 6; wx++) for (var wy = 0; wy < 7; wy++) { Bw.box(Z.km.gl, (wx + wy) % 3 ? '#5a1a22' : '#7a2a30', 0.42, 0.06, 0.4, -4.4 + wx * 0.5, 0.4 + wy * 0.42, 0.2); }
      Bw.box(Z.km.mt, '#202024', 3.2, 3.4, 0.04, -3.15, 0.2, 0.42); Bw.box(Z.km.gl, '#ffe8c8', 3.0, 0.04, 0.4, -3.15, 3.4, 0.2);
      for (var ts = 0; ts < 4; ts++) { Bw.box(Z.km.gl, '#fff0d8', 1.8, 0.04, 0.4, 3.2, 0.6 + ts * 0.7, 0.22); Bw.geo(Z.km.mt, '#e8c060', hmLathe([[0, 0], [0.1, 0], [0.04, 0.06], [0.04, 0.16], [0.14, 0.3], [0.12, 0.4], [0, 0.36]], 10, 0.9), 2.7 + (ts % 2) * 0.9, 0.64 + ts * 0.7, 0.22); }
      hmPlant(Z, B, Z.W / 2 - 1.2, -Z.D / 2 + 1.2, 1.3); hmPlant(Z, B, -Z.W / 2 + 1.2, Z.D / 2 - 2.0, 1.1);
    },
    6: function (Z, v, B, K) {
      hmFinish(Z, B, Z.W, Z.D, Z.H, '#e8d8b0', 1);
      hmTable(Z, B, 0, -1.2, 2.2, 0, 0.82, '#1a1210', '#e0b040', true); hmBouquet(Z, B, 0, 0.82, -1.2, 2.2, ['#ffffff', '#f4d0dc', '#e8506a', '#f8e8f0']);
      [-1, 1].forEach(function (s) {
        var Bw = hmBr(K, { x: s * (Z.W / 2 - 0.01), y: 0, z: 0, ry: -s * Math.PI / 2 });
        hmConsole(Z, Bw, -s * 4.2, 0, 2.2, { top: '#2a1e18', leg: '#e0b040' }); hmInDoor(Z, Bw, s * 2.4, 1.8, 3.6, '#e8d8b0', 1, '#3a2414'); hmSconce2(Z, Bw, s * 0.2, 2.6); hmSconce2(Z, Bw, -s * 6.4, 2.6);
        B.box(Z.km.st, '#f4efe6', 1.1, 1.3, 1.1, s * 7.6, 0, 3.6); hmUrn(B, Z.km.mt, '#e0b040', s * 7.6, 1.3, 3.6, 1.6);
        hmPlant(Z, B, s * (Z.W / 2 - 1.4), Z.D / 2 - 1.6, 1.5);
      });
      hmRug(Z, 0, 6.2, 2.4, 8.0, ['#4a1418', '#b8904a', '#2a1a12']);
      // a red runner up the main flight
      var run = std({ color: '#8a1a22', roughness: 0.9 }); for (var i = 0; i < 14; i++) B.box(run, '#ffffff', 3.0, 0.02, 0.3, 0, i * 0.18 + 0.18, -Z.D / 2 + 8.4 - (i * 0.3 + 0.15));
      // a portrait of you over the landing, in a gold frame
      var S = SP(), pc = null; try { pc = S.player(v.me.look, v.me.kit, 'idle', 0); } catch (e) { pc = null; }
      if (pc) { var cv = cvm(2.4, 3.0, 80, function (g, w, h) { var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a2a40'); gr.addColorStop(1, '#1a1220'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.imageSmoothingEnabled = false; var k = Math.min(w * 0.8 / pc.width, h * 0.86 / pc.height); g.drawImage(pc, (w - pc.width * k) / 2, h - pc.height * k, pc.width * k, pc.height * k); });
        var pm = new (TH().Mesh)(new (TH().PlaneGeometry)(2.4, 3.0), new (TH().MeshBasicMaterial)({ map: cvTex(cv, null, 'px'), color: 0xd8d8d8 })); pm.position.set(0, 8.6, -Z.D / 2 + 0.06); Z.root.add(pm);
        B.box(Z.km.mt, '#e0b040', 2.8, 0.2, 0.1, 0, 7.0, -Z.D / 2 + 0.05); B.box(Z.km.mt, '#e0b040', 2.8, 0.2, 0.1, 0, 10.1, -Z.D / 2 + 0.05); B.box(Z.km.mt, '#e0b040', 0.2, 3.3, 0.1, -1.3, 7.0, -Z.D / 2 + 0.05); B.box(Z.km.mt, '#e0b040', 0.2, 3.3, 0.1, 1.3, 7.0, -Z.D / 2 + 0.05);
        Z.lamps.push(glowSprite('#fff0d0', 2.6, 0.35, Z.root, 0, 10.6, -Z.D / 2 + 0.6)); }
      // a coffered ceiling
      for (var cx = -Z.W / 2 + 2; cx < Z.W / 2 - 1; cx += 3) B.box(Z.km.st, '#f4ecd8', 0.4, 0.5, Z.D, cx, Z.H - 0.5, 0);
      for (var cz = -Z.D / 2 + 2; cz < Z.D / 2 - 1; cz += 3) B.box(Z.km.st, '#f4ecd8', Z.W, 0.5, 0.4, 0, Z.H - 0.5, cz);
    }
  };
  // balusters and a handrail along a flight (both sides), in the kit
  function hmStairRail(Z, B, x, z, w, n, y0, c, rail) {
    var Mk = Z.km;
    [-1, 1].forEach(function (s) {
      var sx = x + s * (w / 2 - 0.06);
      for (var i = 0; i < n; i++) B.box(Mk.st, c, 0.05, 0.9, 0.05, sx, y0 + (i + 1) * 0.18, z - (i * 0.3 + 0.15));
      var L = Math.hypot(n * 0.3, n * 0.18), a = Math.atan2(0.18, 0.3);
      B.box(Mk.mt, rail || '#2a1a12', 0.08, 0.08, L, sx, y0 + n * 0.09 + 1.04, z - n * 0.15, 0, a);
      B.box(Mk.st, c, 0.2, 1.2, 0.2, sx, y0, z + 0.1);
    });
  }

  // ------------------------------------------------------------------ v46 (Shine): OFF DAYS AT HOME
  // "on your days off where its usually you with your jersey in a locker room, make it instead in your house": the hub's
  // stage shows the inside of the home you own (the same rooms the keys cinematic walks into), lit and graded the same way,
  // with you on the couch in your own clothes, the camera drifting slowly. No home yet: a starter apartment (tier 0).
  // When she has moved in, she's on the couch next to you. It has its own renderer (the cinematics keep theirs) and
  // pauses while a cinematic plays.
  //   HR.Arrival.homeIdle(st, { host, her: { look }, kids })  -> true when the house is showing
  //   HR.Arrival.homeIdleStop()
  HM_IN[0] = { W: 9, D: 9, H: 3.0, floor: 'wood', wall: '#cdc4b6', ceil: '#f2eee6', trim: '#ffffff', light: '#ffd8a0', view: 'city', shelf: 1, lampI: 0.75, sun: 0.45 };
  // where each home's couch is [x as a share of W, z, width]; homes without one get one [x share, z, width, colour, pillows]
  var IDLE_SOFA = { 1: [0.12, -2.9, 3.0], 2: [0.14, -3.4, 3.6], 4: [0.14, -3.0, 3.2], 5: [0.06, -4.2, 4.6] };
  var IDLE_ADD = { 0: [0.06, -1.7, 2.6, '#3a4a5e', '#c8a060'], 3: [0, 1.6, 3.4, '#6a2a34', '#e8d8b0'], 6: [0, 3.0, 4.8, '#efe6d6', '#c8a040'] };
  var IDLE = null;
  function idleTier(st) {
    var M = window.HR.Money, H = window.HR.Homes, best = null;
    try { (M && M.owned ? M.owned(st, 'homes') : []).forEach(function (o) { var h = H && H.get ? H.get(o.id) : null; if (h && (!best || h.tier > best.tier)) best = h; }); } catch (e) { best = null; }
    return best;
  }
  function idleView(st, home) {
    if (home) { var v = homeView(st, home); if (v) return v; }
    var P = st.player, S = window.HR.Sim, t = null; try { t = S.team(st, P.teamId); } catch (e) { t = null; }
    var club = t ? { id: t.id, city: t.city, name: t.name, primary: t.primary, secondary: t.secondary } : { id: '', city: 'THE CITY', name: '', primary: '#2f7bff', secondary: '#ffffff' };
    var look = Object.assign({}, P.look || {}); if (!look.casual) look.casual = true;
    return { home: null, tier: 0, team: { primary: HM_GOLD.primary, secondary: HM_GOLD.secondary }, club: club, city: club.city,
      me: { name: P.name, last: String(P.name || '').split(' ').pop(), number: P.number, look: look, kit: { primary: club.primary, secondary: club.secondary, number: P.number } } };
  }
  function withR(r, fn) { var prev = R; R = r; try { return fn(); } finally { R = prev; } }
  function homeIdleStop() {
    var I = IDLE; IDLE = null; if (!I) return;
    I.done = true; cancelAnimationFrame(I.raf);
    try { (I.Z.actors || []).forEach(function (a) { a.dispose(); }); disposeTree(I.Z.scene); if (I.Z.env) I.Z.env.dispose(); } catch (e) {}
    try { withR(I.R, function () { gfxDispose(); }); } catch (e) {}
    if (I.cv && I.cv.parentNode) I.cv.remove();
  }
  function homeIdle(st, o) {
    o = o || {};
    if (!isBrowser || !st || !st.player || !TH()) return false;
    var host = o.host; if (!host) return false;
    var home = idleTier(st), tier = home ? home.tier : 0;
    var street = window.HR.Designer && window.HR.Designer.street ? window.HR.Designer.street(st.player.look) : null;
    var key = [tier, JSON.stringify(street || st.player.look), o.her ? JSON.stringify(o.her.look) : '', o.kids || 0, st.player.teamId].join('|');
    if (IDLE && IDLE.key === key && IDLE.cv.parentNode === host) { IDLE.cv.style.display = ''; IDLE.paused = false; return true; }
    homeIdleStop();
    var v = idleView(st, home); if (street) v.me.look = street;
    var cv = document.createElement('canvas'); cv.className = 'hm-idle'; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1';
    host.insertBefore(cv, host.firstChild ? host.firstChild.nextSibling : null);
    var myR = null; withR(null, function () { myR = gfxInit(cv); });
    if (!myR) { cv.remove(); return false; }
    var Z = null;
    try { Z = buildInside(v); } catch (e) { if (window.console) console.warn('home idle', e); withR(myR, function () { gfxDispose(); }); cv.remove(); return false; }
    Z.me.vis = false;
    // the couch
    var K = HM_IN[tier], sx, sz, sw, add = IDLE_ADD[tier], has = IDLE_SOFA[tier];
    if (has) { sx = Z.W * has[0]; sz = has[1]; sw = has[2]; }
    else { add = add || [0, -1.6, 3.0, '#4a5a6e', '#c8a060']; sx = Z.W * add[0]; sz = add[1]; sw = add[2]; var KB = hmBr(Z.kit); hmSofa(Z, KB, sx, sz, 0, sw, add[3], { pc: add[4] }); Z.kit.flush(); }
    if (tier === 0) {   // the starter apartment: a TV on a stand facing the couch, a rug, a lamp
      var Tt = TH(), tvc = cvm(1.4, 0.8, 60, function (g) { g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, 1.4, 0.8); g.fillStyle = v.club.primary; g.fillRect(0.05, 0.05, 1.3, 0.7); g.fillStyle = '#ffffff'; g.font = 'italic 800 0.16px "Barlow Condensed", Arial'; g.textAlign = 'center'; g.fillText('HTV SPORTS', 0.7, 0.45); });
      hmRug(Z, sx, sz + 1.6, sw + 0.6, 2.2, ['#5a3a4a', '#d8c8a8', '#3a2a34']);
      hmBox(1.6, 0.5, 0.45, std({ color: '#2a2420', roughness: 0.6 }), sx, 0, Z.D / 2 - 0.6, Z.root);
      var tvm = new Tt.Mesh(new Tt.PlaneGeometry(1.4, 0.8), new Tt.MeshBasicMaterial({ map: cvTex(tvc) })); tvm.position.set(sx, 0.95, Z.D / 2 - 0.62); tvm.rotation.y = Math.PI; Z.root.add(tvm);
    }
    var S = SP(), me = v.me, two = !!o.her, px = sx - (two ? 0.45 : 0.15), pz = sz + 0.5;
    var P = actor(Z.root, function (p, f) { return seatedCanvas(me.look, me.kit, p, f, 1); }, { blobOp: 0.35, tint: '#d8d4d0' });
    P.x = px; P.z = pz; P.set('co_sit', 0); Z.actors.push(P);
    if (two) {
      var herK = { primary: '#ffffff', secondary: '#ffffff', number: '' }, hl = o.her.look;
      var Hh = actor(Z.root, function (p, f) { return seatedCanvas(hl, herK, p, f, 1, { side: 1 }); }, { blobOp: 0.35, tint: '#d8d4d0' });
      Hh.x = sx + 0.45; Hh.z = pz; Hh.set('co_sit', 0); Z.actors.push(Hh);
    }
    Z.grade = Object.assign({}, Z.grade, { exp: Math.max(Z.grade.exp, tier === 0 ? 1.12 : 0.98) });
    var cam = new (TH().PerspectiveCamera)(42, 1, 0.05, 300), I = { key: key, cv: cv, R: myR, Z: Z, cam: cam, t: 0, last: 0, raf: 0, done: false, paused: false, fx: { t: 0, vig: 0.3 } };
    var cx = (P.x + (two ? sx + 0.45 : P.x)) / 2;
    function draw(dt) {
      var w = Math.max(64, cv.clientWidth || 400), h = Math.max(64, cv.clientHeight || 300), a = w / h, pr = Math.min(window.devicePixelRatio || 1, 1.5);
      gfxSize(w, h, pr);
      I.t += dt; var t = I.t, yaw = 0.18 + Math.sin(t * 0.06) * 0.3, d = Math.max(2.6, Math.min(Z.D / 2 - 0.35 - pz, two ? 5.0 : 4.3));
      cam.position.set(cx + Math.sin(yaw) * d, 1.75 + Math.sin(t * 0.09) * 0.08, pz + Math.cos(yaw) * d);
      cam.lookAt(cx, 0.9, pz - 0.6); cam.aspect = a; cam.fov = clamp(fovFit(d, two ? 4.4 : 3.8, 2.6, a), 30, 66); cam.updateProjectionMatrix();
      // you breathe, look at your phone now and then
      P.set(Math.floor(t / 6) % 3 === 2 ? 'co_bow' : 'co_sit', Math.floor(t * 1.2) % 2);
      Z.update(dt, t, cam);
      I.fx.t = t; gfxFrame({ scene: Z.scene, cam: cam, grade: Z.grade }, null, 0, I.fx);
    }
    function loop(ts) {
      if (I.done) return;
      I.raf = requestAnimationFrame(loop);
      if (I.paused || LIVE || document.querySelector('.od-ov.pl') || document.hidden || !cv.isConnected || cv.style.display === 'none') { I.last = ts; return; }
      if (!I.last) { I.last = ts; return; } var dt = (ts - I.last) / 1000; if (dt < 1 / 31) return; I.last = ts;
      try { withR(myR, function () { draw(Math.min(dt, 0.1)); }); } catch (e) { if (window.console) console.warn('home idle frame', e); homeIdleStop(); }
    }
    IDLE = I;
    try { withR(myR, function () { draw(0.0001); }); } catch (e) { if (window.console) console.warn('home idle first', e); homeIdleStop(); return false; }
    I.raf = requestAnimationFrame(loop);
    return true;
  }
  function homeIdleHide() { if (IDLE) { IDLE.paused = true; IDLE.cv.style.display = 'none'; } }

  // ------------------------------------------------------------------ v48 (Shine): THE TEAM GYM
  // "make the gym a 3D team gym with good lighting and actual animation 2d 8 bit animations of the workout": a weight room
  // and a practice court under one roof, in your team's colours, lit by LED strips and spots, with you (and the rest of
  // the team) as pixel sprites doing the actual lifts. The activity scene drives it rep by rep.
  //   var G = HR.Arrival.gym({ host, team, me: { look, kit }, mates: [{ look, kit }], coach: { look }, drill })
  //   G.drill(a)          'squat' | 'bench' | 'slide' | 'shoot' | 'drib' (moves you and the camera)
  //   G.rep(q) -> Promise one rep at quality q (1 perfect .. 0 a miss): the animation, resolved when it is done
  //   G.cheer()           the room reacts       G.stop()
  var GYM = null;
  function gymStop() {
    var I = GYM; GYM = null; if (!I) return;
    I.done = true; cancelAnimationFrame(I.raf);
    try { I.actors.forEach(function (a) { a.dispose(); }); disposeTree(I.scene); } catch (e) {}
    try { withR(I.R, function () { gfxDispose(); }); } catch (e) {}
    if (I.cv && I.cv.parentNode) I.cv.remove();
  }
  function gym(o) {
    o = o || {};
    if (!isBrowser || !TH() || !SP() || !SP().workout || !o.host) return null;
    gymStop();
    var T = TH(), S = SP(), team = o.team || { primary: '#c4302b', secondary: '#ffffff', city: 'THE CITY', name: '' };
    var P1 = team.primary || '#c4302b', P2 = team.secondary || '#ffffff', r = rng(hash((team.id || team.name || 'gym') + ':tg'));
    var accent = lum(P1) < 40 ? mixHex(P1, '#ffffff', 0.35) : P1;
    var cv = document.createElement('canvas'); cv.className = 'gym3d'; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1';
    o.host.appendChild(cv);
    var myR = null; withR(null, function () { myR = gfxInit(cv); });
    if (!myR) { cv.remove(); return null; }
    var I = { cv: cv, R: myR, actors: [], done: false, raf: 0, last: 0, t: 0, fx: { t: 0, vig: 0.34 }, shake: 0, flash: 0 };
    var sc = new T.Scene(); I.scene = sc; sc.background = col('#08080b'); sc.fog = new T.Fog(col('#0b0b10'), 16, 34);
    var room = new T.Group(); sc.add(room);
    var X0 = -12, X1 = 12.6, Z0 = -8, Z1 = 8, H = 6, CB = 1.4;   // CB: where the rubber ends and the maple starts
    // ---- the floor: black rubber tiles in the weight room, a lifting platform with the crest, a turf lane, the maple court
    var fw = X1 - X0, fd = Z1 - Z0;
    var lg = null; try { lg = S.logo(team); } catch (e) { lg = null; }
    var floorC = cvm(fw, fd, 40, function (g) {
      g.translate(-X0, -Z0);
      g.fillStyle = '#1a1a1e'; g.fillRect(X0, Z0, CB - X0, fd);
      for (var tx = X0; tx < CB; tx += 1) for (var tz = Z0; tz < Z1; tz += 1) { g.fillStyle = 'rgba(255,255,255,' + (0.012 + r() * 0.02) + ')'; g.fillRect(tx + 0.01, tz + 0.01, 0.98, 0.98); }
      for (var k = 0; k < 2600; k++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)'; g.fillRect(X0 + r() * (CB - X0), Z0 + r() * fd, 0.03, 0.03); }
      g.fillStyle = 'rgba(0,0,0,0.45)'; for (var lx = X0; lx < CB; lx += 1) g.fillRect(lx, Z0, 0.02, fd); for (var lz = Z0; lz < Z1; lz += 1) g.fillRect(X0, lz, CB - X0, 0.02);
      // the platforms under the racks: wood in the middle, rubber at the sides, the crest burned in
      [-7, -3].forEach(function (px, i) {
        g.fillStyle = '#111114'; g.fillRect(px - 1.5, -6.6, 3, 2.8);
        g.fillStyle = '#b07a44'; g.fillRect(px - 0.6, -6.6, 1.2, 2.8);
        for (var y = -6.6; y < -3.8; y += 0.07) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '70,40,10' : '255,230,190') + ',' + (0.05 + r() * 0.08) + ')'; g.fillRect(px - 0.6, y, 1.2, 0.05); }
        if (lg && i === 0) { g.save(); g.imageSmoothingEnabled = false; g.globalAlpha = 0.85; g.drawImage(lg, px - 0.5, -5.6, 1.0, 1.0); g.restore(); }
        g.strokeStyle = accent; g.lineWidth = 0.05; g.strokeRect(px - 1.5, -6.6, 3, 2.8);
      });
      // the turf lane along the front, yard lines and numbers
      g.fillStyle = '#1f5a2c'; g.fillRect(X0, 4.6, CB - X0 - 0.2, 2.6);
      for (var tk = 0; tk < 1800; tk++) { g.fillStyle = r() < 0.5 ? 'rgba(120,200,110,0.10)' : 'rgba(0,30,0,0.2)'; g.fillRect(X0 + r() * (CB - X0 - 0.2), 4.6 + r() * 2.6, 0.03, 0.08); }
      g.fillStyle = 'rgba(255,255,255,0.85)'; for (var yl = X0 + 1; yl < CB - 0.4; yl += 2) g.fillRect(yl, 4.6, 0.06, 2.6);
      g.font = fontOf(0.5, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
      for (var yn = 0, xx = X0 + 1; xx < CB - 0.4; xx += 4, yn++) { g.fillText(String((yn + 1) * 10), xx, 5.0); }
      // the court: maple, the key in the team colour, the lines
      var wood = '#c99258'; g.fillStyle = wood; g.fillRect(CB, Z0, X1 - CB, fd);
      for (var wy = Z0; wy < Z1; wy += 0.07) { var off = r() * 2; for (var wx = CB - off; wx < X1; wx += 1.6 + r() * 1.2) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '90,50,20' : '255,235,200') + ',' + (0.04 + r() * 0.08) + ')'; g.fillRect(wx, wy, 1.6, 0.066); } }
      var BL = 12.2, rimX = BL - 1.6;
      g.fillStyle = P1; g.globalAlpha = 0.9; g.fillRect(BL - 5.8, -2.44, 5.8, 4.88); g.globalAlpha = 1;
      g.strokeStyle = '#f6f4ee'; g.lineWidth = 0.06;
      g.beginPath(); g.moveTo(BL, Z0); g.lineTo(BL, Z1); g.stroke();
      g.strokeRect(BL - 5.8, -2.44, 5.8, 4.88);
      g.beginPath(); g.arc(BL - 5.8, 0, 1.83, 0, Math.PI * 2); g.stroke();
      var ang = Math.asin(6.7 / 7.24), ax = rimX - Math.cos(ang) * 7.24;
      g.beginPath(); g.moveTo(BL, -6.7); g.lineTo(ax, -6.7); g.stroke(); g.beginPath(); g.moveTo(BL, 6.7); g.lineTo(ax, 6.7); g.stroke();
      g.beginPath(); g.arc(rimX, 0, 7.24, Math.PI - ang, Math.PI + ang); g.stroke();
      g.beginPath(); g.moveTo(CB + 0.4, Z0); g.lineTo(CB + 0.4, Z1); g.stroke();
      if (lg) { g.save(); g.imageSmoothingEnabled = false; g.globalAlpha = 0.5; g.drawImage(lg, CB + 0.9, -1.4, 2.8, 2.8); g.restore(); }
      // the light falls off toward the walls
      var vg = g.createRadialGradient(0, 0, 4, 0, 0, fw * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = vg; g.fillRect(X0, Z0, fw, fd);
    });
    var floor = new T.Mesh(new T.PlaneGeometry(fw, fd), std({ map: cvTex(floorC), roughness: 0.62, metalness: 0.0 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set((X0 + X1) / 2, 0, 0); floor.receiveShadow = true; room.add(floor);
    // ---- the walls: dark concrete, a padded band in the team colour, the name painted big, an LED strip along the top
    var CITY = String(team.city || '').toUpperCase(), NAME = String(team.name || '').toUpperCase();
    function concrete(w, h, draw) {
      return cvm(w, h, 36, function (g) {
        g.fillStyle = '#25252b'; g.fillRect(0, 0, w, h);
        for (var k = 0; k < w * h * 30; k++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)'; g.fillRect(r() * w, r() * h, 0.04 + r() * 0.1, 0.04 + r() * 0.1); }
        g.fillStyle = 'rgba(0,0,0,0.35)'; for (var x = 0; x < w; x += 2.4) g.fillRect(x, 0, 0.02, h);
        // the padded band
        g.fillStyle = mixHex(P1, '#000000', 0.25); g.fillRect(0, h - 1.3, w, 1.3);
        g.fillStyle = 'rgba(0,0,0,0.35)'; for (var px = 0; px < w; px += 1.2) g.fillRect(px, h - 1.3, 0.03, 1.3);
        g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(0, h - 1.28, w, 0.06);
        g.fillStyle = P2; g.fillRect(0, h - 1.36, w, 0.06);
        if (draw) draw(g, w, h);
      });
    }
    var backC = concrete(fw, H, function (g, w, h) {
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      // over the weight room: the name, and what the room is for
      var cx = (-7 - X0) * 1 + 1.6;
      g.fillStyle = '#f2f0ea'; g.font = fontOf(1.05, 900, 1); g.fillText(CITY, cx, 1.75);
      g.fillStyle = accent; g.font = fontOf(1.5, 900, 1); g.fillText(NAME || 'TEAM', cx, 3.1);
      g.fillStyle = 'rgba(242,240,234,0.85)'; g.font = fontOf(0.42, 800); g.fillText('EARN EVERY REP', cx, 3.6);
      if (lg) { g.save(); g.imageSmoothingEnabled = false; g.drawImage(lg, cx + 4.3, 1.0, 2.4, 2.4); g.drawImage(lg, cx - 6.7, 1.0, 2.4, 2.4); g.restore(); }
      // over the court: the banners
      for (var b = 0; b < 4; b++) {
        var bx = (CB - X0) + 1.4 + b * 2.4; g.fillStyle = b % 2 ? P1 : mixHex(P1, '#000000', 0.35); g.fillRect(bx, 0.3, 1.6, 2.6);
        g.beginPath(); g.moveTo(bx, 2.9); g.lineTo(bx + 0.8, 3.3); g.lineTo(bx + 1.6, 2.9); g.fill();
        g.fillStyle = P2; g.font = fontOf(0.32, 800); g.fillText(['DEFENSE', 'TOUGHNESS', 'TOGETHER', 'NO DAYS OFF'][b], bx + 0.8, 1.2);
        g.font = fontOf(0.62, 900, 1); g.fillText(['D', 'T', 'WE', '24'][b], bx + 0.8, 2.3);
      }
    });
    planeAt(fw, H, std({ map: cvTex(backC), roughness: 0.9 }), room, (X0 + X1) / 2, H / 2, Z0, 0);
    var sideC = concrete(fd, H);
    planeAt(fd, H, std({ map: cvTex(sideC), roughness: 0.9 }), room, X0, H / 2, 0, Math.PI / 2);
    planeAt(fd, H, std({ map: cvTex(sideC), roughness: 0.9 }), room, X1, H / 2, 0, -Math.PI / 2);
    planeAt(fw, H, std({ map: cvTex(sideC), roughness: 0.9 }), room, (X0 + X1) / 2, H / 2, Z1, Math.PI);
    // the ceiling: black, open, ducts
    var ceil = new T.Mesh(new T.PlaneGeometry(fw, fd), std({ color: '#0e0e12', roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.set((X0 + X1) / 2, H, 0); room.add(ceil);
    var duct = std({ color: '#2a2c32', roughness: 0.5, metalness: 0.6 });
    [-5.5, 5.5].forEach(function (z) { var d = new T.Mesh(new T.CylinderGeometry(0.32, 0.32, fw, 14), duct); d.rotation.z = Math.PI / 2; d.position.set((X0 + X1) / 2, H - 0.55, z); room.add(d); });
    // ---- the light: LED strips across the ceiling (the bloom makes them glow), warm spots on the stations, the team's colour low on the walls
    var ledM = bas({ color: '#ffffff' }), ledH = bas({ color: '#f4f8ff' });
    [-5, -1.8, 1.4, 4.6].forEach(function (z) {
      for (var x = X0 + 1.2; x < X1 - 1; x += 3.2) { var s = new T.Mesh(new T.BoxGeometry(2.6, 0.05, 0.14), ledM); s.position.set(x + 1.3, H - 0.25, z); room.add(s); var hz = new T.Mesh(new T.BoxGeometry(2.7, 0.02, 0.3), bas({ color: '#2a2a34' })); hz.position.set(x + 1.3, H - 0.21, z); room.add(hz); }
    });
    var stripM = bas({ color: accent });
    [[(X0 + X1) / 2, Z0 + 0.06, fw, 0], [X0 + 0.06, 0, fd, Math.PI / 2], [X1 - 0.06, 0, fd, Math.PI / 2]].forEach(function (s) { var m = new T.Mesh(new T.BoxGeometry(s[2], 0.06, 0.04), stripM); m.position.set(s[0], 4.95, s[1]); m.rotation.y = s[3]; room.add(m); var m2 = m.clone(); m2.position.y = 0.04; room.add(m2); });
    sc.add(new T.HemisphereLight(col('#b4bed8'), col('#2a2420'), 0.5));
    sc.add(new T.AmbientLight(col('#ffffff'), 0.08));
    [[-8, -3], [-3, -3], [-8, 3], [-3, 3], [4, -3], [9, -3], [4, 3], [9, 3]].forEach(function (p) { var pl = new T.PointLight(col('#eef2ff'), 0.42, 11, 1.6); pl.position.set(p[0], H - 0.5, p[1]); sc.add(pl); });
    function spot(x, z, tx, tz, I0, sh) {
      var s = new T.SpotLight(col('#fff1dc'), I0, 13, 0.5, 0.65, 1.2); s.position.set(x, H - 0.3, z); s.target.position.set(tx, 0, tz);
      if (sh) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0015; s.shadow.camera.near = 1; s.shadow.camera.far = 14; }
      sc.add(s); sc.add(s.target); glowSprite('#fff4e0', 0.9, 0.9, room, x, H - 0.32, z); return s;
    }
    var key = spot(-6.6, -3.2, -7, -5.0, 1.7, true);
    spot(-6.5, 2.8, -6.5, 1.6, 1.3, false);
    spot(7.5, 2.5, 8.5, 0.2, 1.2, false);
    [[-11, -6], [-1, -7.4], [11.8, -6], [11.8, 6]].forEach(function (p) { var pl = new T.PointLight(col(accent), 0.6, 6, 2); pl.position.set(p[0], 0.6, p[1]); sc.add(pl); });
    // ---- the iron
    var steel = std({ color: '#2a2c34', roughness: 0.38, metalness: 0.7 }), paint = std({ color: P1, roughness: 0.45, metalness: 0.35 }), chrome = std({ color: '#c8ccd6', roughness: 0.22, metalness: 0.9 });
    var rubber = std({ color: '#141418', roughness: 0.75 }), padM = std({ color: '#1c1a22', roughness: 0.55 });
    function bx(w, h, d, m, x, y, z, ry) { var b = mesh(boxG(w, h, d), m, x, y, z, room); b.castShadow = true; b.receiveShadow = true; if (ry) b.rotation.y = ry; return b; }
    function cyl(rt, h, m, x, y, z, rz, rx, seg) { var c = new T.Mesh(new T.CylinderGeometry(rt, rt, h, seg || 16), m); c.position.set(x, y, z); if (rz) c.rotation.z = rz; if (rx) c.rotation.x = rx; c.castShadow = true; room.add(c); return c; }
    function rack(x, z) {
      [[-0.62, -0.5], [0.62, -0.5], [-0.62, -1.6], [0.62, -1.6]].forEach(function (p) { bx(0.08, 2.4, 0.08, paint, x + p[0], 0, z + p[1] + 0.5); });
      [[-0.5], [-1.6]].forEach(function (p) { bx(1.32, 0.08, 0.08, paint, x, 2.36, z + p[0] + 0.5); });
      bx(0.08, 0.08, 1.18, paint, x - 0.62, 2.36, z - 0.55); bx(0.08, 0.08, 1.18, paint, x + 0.62, 2.36, z - 0.55);
      [-1, 1].forEach(function (s) { bx(0.06, 0.06, 1.2, steel, x + s * 0.62, 0.62, z - 0.55); bx(0.07, 0.07, 0.12, steel, x + s * 0.62, 1.42, z + 0.05); });
      // the plates stored on the back posts
      [-1, 1].forEach(function (s) { [0.0, 0.05, 0.1].forEach(function (o2, i) { cyl(0.225 - i * 0.03, 0.045, rubber, x + s * (0.78 + o2), 0.55, z - 1.1, Math.PI / 2); }); });
    }
    rack(-7, -4.6); rack(-3, -4.6);
    // a bar loaded on the second rack's hooks
    cyl(0.016, 2.1, chrome, -3, 1.5, -4.48, Math.PI / 2);
    [-1, 1].forEach(function (s) { cyl(0.225, 0.05, rubber, -3 + s * 0.78, 1.5, -4.48, Math.PI / 2); var st = cyl(0.2, 0.012, paint, -3 + s * 0.81, 1.5, -4.48, Math.PI / 2); st.castShadow = false; });
    // the dumbbell rack along the mirrors
    var mirC = cvm(4, 2, 64, function (g) { var gr = g.createLinearGradient(0, 0, 4, 2); gr.addColorStop(0, '#5a6274'); gr.addColorStop(0.45, '#2a2e38'); gr.addColorStop(0.55, '#3a4050'); gr.addColorStop(1, '#1a1c22'); g.fillStyle = gr; g.fillRect(0, 0, 4, 2); g.fillStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.moveTo(0.6, 0); g.lineTo(1.1, 0); g.lineTo(0.3, 2); g.lineTo(-0.2, 2); g.fill(); });
    for (var mz = -6; mz < 6; mz += 4.1) { planeAt(4, 2.1, bas({ map: cvTex(mirC) }), room, X0 + 0.05, 2.35, mz + 2, Math.PI / 2); bx(0.06, 0.06, 4.1, steel, X0 + 0.07, 1.27, mz + 2); bx(0.06, 0.06, 4.1, steel, X0 + 0.07, 3.4, mz + 2); }
    bx(0.7, 0.05, 8.4, steel, X0 + 0.7, 0.42, 0); bx(0.7, 0.05, 8.4, steel, X0 + 0.7, 0.78, 0);
    [-4.1, 4.1].forEach(function (z) { bx(0.7, 0.8, 0.06, steel, X0 + 0.7, 0, z); });
    for (var di = 0; di < 14; di++) {
      var dz = -3.8 + di * 0.56, sz = 0.07 + di * 0.004, tier = di % 2 ? 0.86 : 0.5;
      [-0.13, 0.13].forEach(function (o2) { var hx2 = new T.Mesh(new T.CylinderGeometry(sz, sz, 0.09, 6), rubber); hx2.rotation.x = Math.PI / 2; hx2.position.set(X0 + 0.7, tier + sz, dz + o2); room.add(hx2); });
      cyl(0.014, 0.18, chrome, X0 + 0.7, tier + sz, dz, 0, Math.PI / 2, 8);
    }
    // benches, a cable column, kettlebells, med balls, boxes
    [[-3.6, 1.8, 0.4], [-9.4, 2.6, -0.3]].forEach(function (b) { bx(1.2, 0.1, 0.3, padM, b[0], 0.36, b[1], b[2]); bx(0.06, 0.36, 0.26, steel, b[0] - 0.45, 0, b[1], b[2]); bx(0.06, 0.36, 0.26, steel, b[0] + 0.45, 0, b[1], b[2]); });
    bx(0.5, 2.6, 0.5, steel, -0.4, 0, -7.2); bx(0.12, 2.0, 0.12, chrome, -0.4, 0.3, -6.9); bx(0.3, 0.6, 0.2, rubber, -0.4, 0.2, -6.85);
    [[-9.8, -2.3], [-9.6, -1.9], [-9.9, -1.5]].forEach(function (k2) { var kb = new T.Mesh(new T.SphereGeometry(0.13, 14, 10), rubber); kb.position.set(k2[0], 0.13, k2[1]); kb.castShadow = true; room.add(kb); var hd = new T.Mesh(new T.TorusGeometry(0.07, 0.018, 6, 14), steel); hd.position.set(k2[0], 0.3, k2[1]); room.add(hd); });
    [[0.2, 6.4, P1], [0.6, 6.2, '#2a2a30'], [0.3, 5.9, '#2a2a30']].forEach(function (m2) { var mb = new T.Mesh(new T.SphereGeometry(0.17, 16, 12), std({ color: m2[2], roughness: 0.6 })); mb.position.set(m2[0], 0.17, m2[1]); mb.castShadow = true; room.add(mb); });
    [[-1.3, 6.8], [-0.6, 6.8]].forEach(function (p) { bx(0.6, 0.6, 0.6, std({ color: '#3a2a20', roughness: 0.8 }), p[0], 0, p[1]); });
    // treadmills along the front, facing the room
    [[-10.4, 6.6], [-8.6, 6.6]].forEach(function (p) { bx(0.7, 0.18, 1.7, rubber, p[0], 0, p[1]); bx(0.06, 1.2, 0.06, steel, p[0] - 0.32, 0, p[1] - 0.8); bx(0.06, 1.2, 0.06, steel, p[0] + 0.32, 0, p[1] - 0.8); bx(0.74, 0.3, 0.12, steel, p[0], 1.1, p[1] - 0.82); var scr = new T.Mesh(new T.PlaneGeometry(0.4, 0.2), bas({ color: '#4ad0ff' })); scr.position.set(p[0], 1.32, p[1] - 0.75); scr.rotation.x = -0.4; room.add(scr); });
    // the hoop on the court wall
    var BL = 12.2, RIMX = BL - 1.6, RIMY = 3.05;
    bx(0.12, 0.12, 0.9, steel, BL + 0.2, 3.25, 0).rotation.set(0, 0, 0);
    bx(0.5, 0.08, 0.08, steel, BL - 0.1, 3.6, 0);
    var board = new T.Mesh(new T.BoxGeometry(0.04, 1.07, 1.83), new T.MeshStandardMaterial({ color: col('#dfe8f0'), roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32 }));
    board.position.set(BL - 1.22 + 0.02, RIMY + 0.45, 0); room.add(board);
    var bfr = std({ color: '#f4f4f4', roughness: 0.4 });
    [[0, 0.53, 1.83, 0.05], [0, -0.53, 1.83, 0.05]].forEach(function (b) { var m = new T.Mesh(new T.BoxGeometry(0.05, b[3], b[2]), bfr); m.position.set(BL - 1.2, RIMY + 0.45 + b[1], 0); room.add(m); });
    [-0.9, 0.9].forEach(function (z) { var m = new T.Mesh(new T.BoxGeometry(0.05, 1.07, 0.05), bfr); m.position.set(BL - 1.2, RIMY + 0.45, z); room.add(m); });
    var sq = new T.Mesh(new T.BoxGeometry(0.05, 0.45, 0.59), new T.MeshBasicMaterial({ color: col('#f4f4f4'), wireframe: true })); sq.position.set(BL - 1.21, RIMY + 0.33, 0); room.add(sq);
    var rim = new T.Mesh(new T.TorusGeometry(0.23, 0.014, 8, 28), std({ color: '#ff6a1a', roughness: 0.4, metalness: 0.4, emissive: '#3a1000' })); rim.rotation.x = Math.PI / 2; rim.position.set(RIMX, RIMY, 0); room.add(rim);
    var netC = cvm(1, 1, 64, function (g) { g.strokeStyle = 'rgba(245,245,245,0.9)'; g.lineWidth = 0.035; for (var i = -4; i <= 8; i++) { g.beginPath(); g.moveTo(i * 0.14, 0); g.lineTo(i * 0.14 + 0.6, 1); g.stroke(); g.beginPath(); g.moveTo(i * 0.14 + 0.6, 0); g.lineTo(i * 0.14, 1); g.stroke(); } });
    var net = new T.Mesh(new T.CylinderGeometry(0.23, 0.14, 0.42, 16, 1, true), new T.MeshBasicMaterial({ map: cvTex(netC), transparent: true, side: T.DoubleSide, depthWrite: false })); net.position.set(RIMX, RIMY - 0.21, 0); room.add(net);
    // cones on the court
    var coneM = std({ color: '#ff6a1a', roughness: 0.55 });
    var CONES_S = [3.4, 8.2], CONES_D = [3.2, 4.6, 6.0, 7.4, 8.8];
    function cone(x, z) { var c = new T.Mesh(new T.ConeGeometry(0.11, 0.3, 14), coneM); c.position.set(x, 0.15, z); c.castShadow = true; room.add(c); var b = new T.Mesh(new T.BoxGeometry(0.24, 0.02, 0.24), coneM); b.position.set(x, 0.01, z); room.add(b); }
    CONES_S.forEach(function (x) { cone(x, 2.4); }); CONES_D.forEach(function (x) { cone(x, -1.6); });
    // a ball rack by the court
    bx(1.1, 0.06, 0.4, steel, 2.4, 0.5, -6.6); bx(1.1, 0.06, 0.4, steel, 2.4, 0.95, -6.6);
    for (var bb = 0; bb < 8; bb++) { var ballM = new T.Mesh(new T.SphereGeometry(0.12, 14, 10), std({ color: '#d06a2a', roughness: 0.7 })); ballM.position.set(1.95 + (bb % 4) * 0.3, bb < 4 ? 0.66 : 1.11, -6.6); room.add(ballM); }
    // dust in the light
    var dust = []; for (var dk = 0; dk < 50; dk++) dust.push({ x: -9 + r() * 20, y: 0.3 + r() * 4.5, z: -6 + r() * 12 });
    var dustS = dust.map(function (d) { return glowSprite('#fff6e4', 0.045, 0.35, room, d.x, d.y, d.z); });
    // ---- the people
    var me = o.me || {}, mk2 = me.kit || { primary: P1, secondary: P2, number: '' };
    function who(look, kit) {
      return function (p, f) {
        if (p.indexOf('wk:') === 0) return S.workout(look, kit, p.slice(3), f);
        return S.player(look, kit, p, f);
      };
    }
    var ME = actor(room, who(me.look, mk2), { blobOp: 0.45, shadow: true }); ME.fps = 8; I.actors.push(ME);
    var mates = (o.mates || []).slice(0, 3), coachLook = (o.coach && o.coach.look) || S.randomLook(hash((team.id || '') + 'coach') % 100000, { heightIn: 72 });
    var coachKit = { primary: '#2a2c36', secondary: P1, number: '' };
    var SPOT = mates[0] ? actor(room, who(mates[0].look, mates[0].kit || mk2), { blobOp: 0.4 }) : null; if (SPOT) I.actors.push(SPOT);
    var BG = mates.slice(1).map(function (m) { var a = actor(room, who(m.look, m.kit || mk2), { blobOp: 0.4 }); I.actors.push(a); return a; });
    var COACH = actor(room, who(coachLook, coachKit), { blobOp: 0.4 }); I.actors.push(COACH);
    var BALL = actor(room, function () { return S.ball(); }, { blobOp: 0.3 }); BALL.vis = false; I.actors.push(BALL);
    // background: one mate doing raises at the dumbbells, one squatting in the other rack (they run on their own clocks)
    if (BG[0]) { BG[0].x = X0 + 1.7; BG[0].z = -1.2; }
    if (BG[1]) { BG[1].x = -3; BG[1].z = -4.75; }
    var cam = new T.PerspectiveCamera(40, 1, 0.05, 80);
    var A = { d: o.drill || 'squat', anim: null, ct: -9, camK: 0 };
    // where each drill happens and how the camera sees it: [x, z] of you, camera [x, y, z], look [x, y, z], width to fit
    var SET = {
      squat: { me: [-7, -5.0], cam: [-5.0, 1.2, -0.6], at: [-7, 1.0, -5.0], w: 3.5, coach: [-8.9, -3.7], spot: null },
      bench: { me: [-6.5, 1.6], cam: [-5.9, 0.95, 4.6], at: [-6.6, 0.7, 1.6], w: 3.4, coach: [-4.9, 1.1], spot: [-8.0, 1.45] },
      slide: { me: [CONES_S[0], 2.4], cam: [5.8, 1.4, 7.6], at: [5.8, 0.8, 2.2], w: 5.6, coach: [5.8, 0.4], spot: null },
      drib: { me: [2.4, -1.6], cam: [2.4, 1.6, 3.6], at: [3.2, 0.85, -1.6], w: 4.6, coach: [9.8, -3.2], spot: null },
      shoot: { me: [7.0, 0.5], cam: [7.8, 1.5, 5.8], at: [8.6, 1.75, 0.2], w: 5.0, coach: [5.0, -1.5], spot: null }
    };
    function place() {
      var s = SET[A.d] || SET.squat; ME.x = s.me[0]; ME.z = s.me[1]; ME.y = 0; ME.flip = 1; BALL.vis = false;
      COACH.x = s.coach[0]; COACH.z = s.coach[1]; COACH.set('unc_idle', 0);
      if (SPOT) { if (s.spot) { SPOT.x = s.spot[0]; SPOT.z = s.spot[1]; SPOT.vis = true; SPOT.set('wk:spot', 0); } else if (A.d === 'drib' || A.d === 'slide' || A.d === 'shoot') { SPOT.vis = true; SPOT.x = A.d === 'shoot' ? 10.9 : 1.9; SPOT.z = A.d === 'shoot' ? -2.0 : (A.d === 'slide' ? 0.9 : -3.4); SPOT.set('idle', 0); } else { SPOT.vis = true; SPOT.x = -8.6; SPOT.z = -3.4; SPOT.set('idle', 0); } }
      ME.set(A.d === 'squat' ? 'wk:squat' : A.d === 'bench' ? 'wk:bench' : A.d === 'slide' ? 'defend' : A.d === 'drib' ? 'dribble' : 'idle', A.d === 'bench' ? 5 : 0); ME.hold = true;
      if (A.d === 'drib' || A.d === 'shoot') { BALL.vis = A.d === 'shoot'; BALL.x = ME.x + 0.25; BALL.y = 0.9; BALL.z = ME.z + 0.05; }
    }
    A.drill = function (d) { A.d = SET[d] ? d : 'squat'; A.anim = null; place(); A.camK = 0; };
    // ---- one rep. q: 1 perfect, 0.65 good, 0.25 sloppy, 0 miss
    A.rep = function (q) {
      return new Promise(function (res) {
        var good = q >= 0.6, grind = q > 0 && q < 0.6, dur = A.d === 'shoot' ? 1.5 : A.d === 'slide' ? (good ? 0.75 : 1.15) : A.d === 'drib' ? (good ? 1.25 : 1.7) : good ? 0.95 : grind ? 1.6 : 1.9;
        A.anim = { t: 0, q: q, good: good, grind: grind, dur: dur, res: res, from: [ME.x, ME.z] };
        if (q >= 1) { I.flash = 0.35; I.shake = 0.12; }
      });
    };
    A.cheer = function () { A.ct = I.t; };
    A.stop = gymStop;
    function lerpA(a, b, t) { return a + (b - a) * t; }
    // v169 (Shine: "make them actual activities"): the gym with your hands on it. A.live = function (dt, X) runs every frame
    // in place of the rep animations; X is the room: who's in it, the ball, the lights on the floor, where the camera sits
    var podM = [0, 1, 2, 3, 4].map(function (i) { var m = new T.Mesh(new T.CircleGeometry(0.3, 20), bas({ color: '#2a2a34' })); m.rotation.x = -Math.PI / 2; m.position.set(CONES_S[0] + i * 1.2, 0.02, 2.4); m.visible = false; room.add(m); var g = glowSprite('#ffffff', 1.5, 0, room, CONES_S[0] + i * 1.2, 0.18, 2.4); return { m: m, g: g }; });
    var arrows = [1, -1].map(function (s0) { var m = new T.Mesh(new T.ConeGeometry(0.16, 0.34, 3), bas({ color: '#ffd23f' })); m.visible = false; room.add(m); void s0; return m; });
    var X = A.X = { me: ME, spot: SPOT, coach: COACH, ball: BALL, rim: { x: RIMX, y: RIMY }, slides: CONES_S, cones: CONES_D, conesZ: -1.6, cam: null, tilt: 0,
      pod: function (i, c, op) { var p = podM[i]; if (!p) return; p.m.visible = !!c; p.g.visible = !!c; if (c) { p.m.material.color.copy(col(c)); p.g.material.color.copy(col(c)); p.g.material.opacity = op == null ? 0.8 : op; } },
      mark: function (x, z) { arrows[0].visible = x != null; if (x != null) { arrows[0].position.set(x, 0.42 + Math.sin(I.t * 6) * 0.06, z); arrows[0].rotation.x = Math.PI; arrows[0].rotation.y = I.t * 2; } },
      net: function (k) { net.scale.set(1, 1 + k, 1); }, hit: function (sh, fl) { if (sh) I.shake = sh; if (fl) I.flash = fl; } };
    A.live = null;
    function animate(dt) {
      var t = I.t, a = A.anim, s = SET[A.d];
      // the background: raises, a squat on its own clock, the coach watching
      if (BG[0]) BG[0].set('wk:curl', [0, 1, 2, 2, 1, 0, 0, 0][Math.floor(t * 4) % 8]);
      if (BG[1]) { var ph = (t * 0.9) % 3; BG[1].set('wk:squat', ph < 1 ? [0, 1, 2, 3, 3, 2, 1, 0][Math.floor(ph * 8)] : 0); }
      var cheering = t - A.ct < 2.2;
      [BG[0], BG[1]].forEach(function (b, i) { if (b && cheering && i === 0) b.set('celebrate', Math.floor(t * 6) % 4); });
      COACH.set(cheering ? 'celebrate' : (a && !a.good ? 'unc_talk' : 'unc_idle'), Math.floor(t * (cheering ? 6 : 2)) % 4);
      if (A.live) { if (SPOT && s.spot && A.d === 'bench') SPOT.set('wk:spot', X.spotUp ? 1 : 0); A.live(dt, X); return; }
      if (!a) {
        // between reps: breathing, the ball in hand
        if (A.d === 'squat') ME.set('wk:squat', 0);
        else if (A.d === 'bench') ME.set('wk:bench', Math.floor(t) % 2 ? 0 : 0);
        else if (A.d === 'slide') ME.set('defend', Math.floor(t * 2) % 2);
        else if (A.d === 'drib') { ME.set('dribble', Math.floor(t * 6) % 4); }
        else { ME.set('idle', Math.floor(t * 2) % 4); BALL.vis = true; BALL.x = ME.x + 0.22; BALL.y = 0.95; BALL.z = ME.z + 0.05; }
        if (SPOT && s.spot) SPOT.set('wk:spot', 0);
        return;
      }
      a.t += dt; var u = a.t / a.dur;
      if (A.d === 'squat' || A.d === 'bench') {
        var kind = A.d === 'squat' ? 'wk:squat' : 'wk:bench', f;
        var dn = a.good ? 0.42 : 0.38, hold = a.good ? 0 : (a.grind ? 0.5 : 0.85), upT = 1 - dn - hold;
        if (u < dn) f = Math.min(3, Math.floor(u / dn * 4));
        else if (u < dn + hold) f = Math.floor(a.t * 14) % 2 ? 4 : 3;
        else f = Math.max(0, 3 - Math.floor((u - dn - hold) / Math.max(0.05, upT) * 4));
        ME.set(kind, f);
        ME.x = s.me[0] + (f === 4 ? (Math.floor(a.t * 20) % 2 ? 0.015 : -0.015) : 0);
        if (SPOT && s.spot) SPOT.set('wk:spot', !a.good && u > dn && u < dn + hold + upT * 0.8 ? 1 : 0);
      } else if (A.d === 'slide') {
        // cone to cone: low and quick on a good rep, upright and late on a bad one
        var x0 = a.from[0], x1 = x0 < 5.8 ? CONES_S[1] : CONES_S[0], k = ease(clamp(u, 0, 1));
        ME.x = lerpA(x0, x1, k); ME.flip = x1 > x0 ? 1 : -1;
        ME.set(a.good ? 'slide' : (u > 0.5 ? 'run' : 'slide'), Math.floor(a.t * (a.good ? 12 : 8)) % 4);
      } else if (A.d === 'drib') {
        // weave through the cones and back to the start
        var p = clamp(u, 0, 1), there = p < 0.55, k2 = there ? ease(p / 0.55) : 1 - ease((p - 0.55) / 0.45);
        ME.x = lerpA(2.4, 9.6, k2); ME.z = -1.6 + Math.sin(k2 * Math.PI * 5) * 0.42; ME.flip = there ? 1 : -1;
        if (!a.good && p > 0.25 && p < 0.55) { ME.set('run', Math.floor(a.t * 10) % 6); BALL.vis = true; BALL.x = ME.x + 0.6 + (p - 0.25) * 6; BALL.z = ME.z + 0.4; BALL.y = 0.12 + Math.abs(Math.sin(a.t * 9)) * 0.25 * (1 - p); }
        else { BALL.vis = false; ME.set('dribble', Math.floor(a.t * 10) % 4); }
      } else if (A.d === 'shoot') {
        // the jumper: gather, rise, release; the ball flies to the rim and drops (or rattles out)
        var rt = 0.42;
        if (a.t < rt) { ME.set('shoot', Math.min(2, Math.floor(a.t / rt * 3))); ME.y = a.t > rt * 0.55 ? Math.sin((a.t - rt * 0.55) / (rt * 0.45) * Math.PI / 2) * 0.12 : 0; BALL.vis = false; }
        else {
          ME.set(a.t < 0.8 ? 'shoot' : 'idle', a.t < 0.8 ? 3 : 0); ME.y = Math.max(0, 0.12 - (a.t - rt) * 0.5);
          var fl = (a.t - rt) / 0.72, sx = ME.x + 0.15, sy = 2.45, sz = ME.z, ex = a.good ? RIMX : RIMX - 0.26, ey = RIMY + 0.12, ez = 0;
          BALL.vis = true;
          if (fl < 1) { BALL.x = lerpA(sx, ex, fl); BALL.z = lerpA(sz, ez, fl); BALL.y = lerpA(sy, ey, fl) + Math.sin(fl * Math.PI) * 1.5 - 0.15; }
          else if (a.good) { var dd = fl - 1; BALL.x = RIMX; BALL.z = 0; BALL.y = Math.max(0.12, RIMY - dd * 3.2) + (dd > 0.9 ? Math.abs(Math.sin(dd * 8)) * 0.3 / (dd * 2) : 0); BALL.y -= 0.15; if (dd < 0.25) net.scale.set(1, 1 + Math.sin(dd * 40) * 0.12, 1); else net.scale.set(1, 1, 1); }
          else { var db = fl - 1; BALL.x = ex - db * 2.2; BALL.z = db * 0.8; BALL.y = Math.max(0.12, ey + 0.6 * db - 4.9 * db * db * 1.4) - 0.15; }
        }
      }
      if (u >= 1) {
        var done = a.res; A.anim = null;
        if (A.d === 'slide') { ME.x = a.from[0] < 5.8 ? CONES_S[1] : CONES_S[0]; }
        if (A.d === 'drib') { ME.x = 2.4; ME.z = -1.6; ME.flip = 1; }
        if (A.d === 'shoot') { ME.y = 0; }
        if (a.q >= 1) A.ct = I.t;
        done();
      }
    }
    function draw(dt) {
      var w = Math.max(64, cv.clientWidth || 390), h = Math.max(64, cv.clientHeight || 300), asp = w / h, pr = Math.min(window.devicePixelRatio || 1, 1.5);
      gfxSize(w, h, pr);
      I.t += dt; var t = I.t, s = SET[A.d];
      animate(dt);
      // the camera: a slow drift, it follows the dribble, a push-in on a big rep, a jolt on a perfect one
      A.camK = Math.min(1, A.camK + dt * 0.6);
      var drift = Math.sin(t * 0.18) * 0.35, ax = s.at[0], az = s.at[2], cx = s.cam[0] + drift, cz = s.cam[2];
      if (A.d === 'drib') { ax = ME.x + 0.8; cx = ME.x - 0.2 + drift * 0.5; }
      if (A.d === 'slide') { ax = lerp(s.at[0], ME.x, 0.25); }
      var push = A.anim ? Math.sin(clamp(A.anim.t / A.anim.dur, 0, 1) * Math.PI) * 0.06 : 0;
      I.shake = Math.max(0, I.shake - dt * 0.5); I.flash = Math.max(0, I.flash - dt * 1.4);
      var sh = I.shake * Math.sin(t * 60);
      var wide = s.w, ay = s.at[1], cy = s.cam[1]; if (X.cam) { ax = X.cam.at[0]; ay = X.cam.at[1]; az = X.cam.at[2]; cx = X.cam.pos[0]; cy = X.cam.pos[1]; cz = X.cam.pos[2]; wide = X.cam.w; }
      cam.position.set(lerp(cx, ax, push) + sh * 0.3, cy + sh * 0.2, lerp(cz, az, push));
      cam.lookAt(ax, ay + sh * 0.1, az);
      var d = Math.hypot(cam.position.x - ax, cam.position.z - az);
      cam.aspect = asp; cam.fov = clamp(fovFit(d, wide, wide * 0.75, asp), 24, 70); cam.updateProjectionMatrix();
      dust.forEach(function (p, i) { var ds = dustS[i]; ds.position.set(p.x + Math.sin(t * 0.2 + i) * 0.3, p.y + Math.sin(t * 0.13 + i * 1.7) * 0.25, p.z + Math.cos(t * 0.17 + i) * 0.3); });
      I.actors.forEach(function (a) { a.upd(dt, cam, 0); }); if (X.tilt) ME.m.rotation.z = X.tilt;
      I.fx.t = t; I.fx.fade = 0; if (I.flash > 0) { I.fx.fade = I.flash * 0.5; I.fx.fc = [1, 0.97, 0.88]; }
      gfxFrame({ scene: sc, cam: cam, grade: { lift: [0.012, 0.01, 0.02], gain: [1.02, 1.0, 0.98], sat: 1.12, exp: 1.08, bloom: 0.8 } }, null, 0, I.fx);
    }
    function loop(ts) {
      if (I.done) return;
      I.raf = requestAnimationFrame(loop);
      if (document.hidden || !cv.isConnected) { I.last = ts; if (!cv.isConnected) gymStop(); return; }
      if (!I.last) { I.last = ts; return; } var dt = (ts - I.last) / 1000; if (dt < 1 / 31) return; I.last = ts;
      try { withR(myR, function () { draw(Math.min(dt, 0.1)); }); } catch (e) { if (window.console) console.warn('gym frame', e); gymStop(); }
    }
    place();
    GYM = I; I.api = A;
    try { withR(myR, function () { draw(0.0001); }); } catch (e) { if (window.console) console.warn('gym first', e); gymStop(); return null; }
    I.raf = requestAnimationFrame(loop);
    void key; void T;
    return A;
  }

  // ------------------------------------------------------------------ v48 (Shine): THE STREAM
  // "the stream is okay but it should show half your player and a chat": the facecam. Your gaming corner at home, you
  // from the waist up in the chair with the headset on, lit by the monitor in front and the RGB behind, the chat running
  // down the side (the activity scene draws the chat; this is the picture).
  //   var S = HR.Arrival.stream({ host, look, kit, team, name, number, tier })
  //   S.react('good' | 'meh' | 'worst' | 'talk' | 'play' | 'shock')     S.stop()
  var STRM = null;
  function streamStop() {
    var I = STRM; STRM = null; if (!I) return;
    I.done = true; cancelAnimationFrame(I.raf);
    try { I.actors.forEach(function (a) { a.dispose(); }); disposeTree(I.scene); } catch (e) {}
    try { withR(I.R, function () { gfxDispose(); }); } catch (e) {}
    if (I.cv && I.cv.parentNode) I.cv.remove();
  }
  function stream(o) {
    o = o || {};
    if (!isBrowser || !TH() || !SP() || !o.host) return null;
    streamStop();
    var T = TH(), S = SP(), team = o.team || { primary: '#8e4bc7', secondary: '#ffffff' }, P1 = team.primary || '#8e4bc7', r = rng(hash((o.name || 'me') + ':strm'));
    var rich = (o.tier || 0) >= 3;
    var cv = document.createElement('canvas'); cv.className = 'st3d'; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1';
    o.host.appendChild(cv);
    var myR = null; withR(null, function () { myR = gfxInit(cv); });
    if (!myR) { cv.remove(); return null; }
    var I = { cv: cv, R: myR, actors: [], done: false, raf: 0, last: 0, t: 0, fx: { t: 0, vig: 0.42 }, shake: 0, flash: 0, fc: [1, 1, 1] };
    var sc = new T.Scene(); I.scene = sc; sc.background = col('#06050c');
    var room = new T.Group(); sc.add(room);
    var BZ = -1.25, WX = 2.6;
    // ---- the walls: dark paint, acoustic foam in the team colour, a neon sign, shelves, a framed jersey
    var wallC = cvm(WX * 2, 3, 80, function (g, w, h) {
      g.fillStyle = rich ? '#1c1a24' : '#26232c'; g.fillRect(0, 0, w, h);
      for (var k = 0; k < 900; k++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.1)'; g.fillRect(r() * w, r() * h, 0.03, 0.03); }
      // foam panels: hexagons behind the chair
      var fc = mixHex(P1, '#000000', 0.45), fl = mixHex(P1, '#000000', 0.2);
      for (var row = 0; row < 6; row++) for (var c = 0; c < 6; c++) {
        var cx = w / 2 - 1.05 + c * 0.42 + (row % 2) * 0.21, cy = 0.35 + row * 0.36, rr = 0.2;
        g.fillStyle = (row + c) % 3 ? fc : fl; g.beginPath();
        for (var a = 0; a < 6; a++) { var an = Math.PI / 6 + a * Math.PI / 3; g[a ? 'lineTo' : 'moveTo'](cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); }
        g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(cx - 0.12, cy - 0.15, 0.24, 0.03);
      }
      // the shelf on the left: sneaker boxes, a trophy, a ball
      g.fillStyle = '#3a3440'; g.fillRect(0.25, 1.05, 1.2, 0.05); g.fillRect(0.25, 1.65, 1.2, 0.05);
      ['#e8423a', '#f4f4f4', '#2a2a30'].forEach(function (cc, i) { g.fillStyle = cc; g.fillRect(0.3 + i * 0.38, 0.86, 0.34, 0.19); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0.3 + i * 0.38, 0.86, 0.34, 0.04); });
      g.fillStyle = '#e8b840'; g.fillRect(0.42, 1.36, 0.1, 0.29); g.fillRect(0.34, 1.6, 0.26, 0.05); g.beginPath(); g.arc(0.47, 1.33, 0.11, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d06a2a'; g.beginPath(); g.arc(1.05, 1.52, 0.13, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#2a1408'; g.lineWidth = 0.015; g.beginPath(); g.moveTo(0.92, 1.52); g.lineTo(1.18, 1.52); g.stroke();
      // the framed jersey on the right
      var jx = w - 1.35, jy = 0.55; g.fillStyle = '#0e0c12'; g.fillRect(jx - 0.05, jy - 0.05, 1.0, 1.15); g.fillStyle = '#f2efe6'; g.fillRect(jx, jy, 0.9, 1.05);
      g.fillStyle = P1; g.beginPath(); g.moveTo(jx + 0.22, jy + 0.12); g.lineTo(jx + 0.34, jy + 0.08); g.lineTo(jx + 0.56, jy + 0.08); g.lineTo(jx + 0.68, jy + 0.12); g.lineTo(jx + 0.66, jy + 0.92); g.lineTo(jx + 0.24, jy + 0.92); g.closePath(); g.fill();
      g.fillStyle = team.secondary || '#ffffff'; g.font = fontOf(0.34, 900); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(o.number == null ? '' : o.number), jx + 0.45, jy + 0.52);
    });
    planeAt(WX * 2, 3, std({ map: cvTex(wallC), roughness: 0.92 }), room, 0, 1.5, BZ, 0);
    planeAt(3, 3, std({ color: '#1e1c24', roughness: 0.9 }), room, -WX, 1.5, BZ + 1.5, Math.PI / 2);
    planeAt(3, 3, std({ color: '#1e1c24', roughness: 0.9 }), room, WX, 1.5, BZ + 1.5, -Math.PI / 2);
    var fl = new T.Mesh(new T.PlaneGeometry(WX * 2, 3), std({ color: '#2a2220', roughness: 0.7 })); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, BZ + 1.5); room.add(fl);
    // the neon: your name over the chair
    var word = String(o.name || 'LIVE').toUpperCase().slice(0, 10);
    var neonC = cvm(2.2, 0.5, 120, function (g, w, h) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = fontOf(0.36, 900, 1); g.shadowColor = '#ff4fd8'; g.shadowBlur = 0.12 * 120 / 4; g.fillStyle = '#ffd6f6'; g.fillText(word, w / 2, h / 2); });
    var neon = new T.Mesh(new T.PlaneGeometry(2.2, 0.5), new T.MeshBasicMaterial({ map: cvTex(neonC), transparent: true, depthWrite: false })); neon.position.set(0.15, 2.2, BZ + 0.02); room.add(neon);
    glowSprite('#ff4fd8', 1.8, 0.35, room, 0.15, 2.2, BZ + 0.1);
    // RGB strips: along the top of the wall, down the sides, under the desk
    var rgbM = new T.MeshBasicMaterial({ color: col('#ff00aa') }), rgbM2 = new T.MeshBasicMaterial({ color: col('#00c8ff') });
    [[0, 2.62, BZ + 0.03, WX * 2, 0.04], [-WX + 0.03, 1.3, BZ + 0.03, 0.04, 2.6], [WX - 0.03, 1.3, BZ + 0.03, 0.04, 2.6]].forEach(function (s2, i) { var m = new T.Mesh(new T.BoxGeometry(s2[3], s2[4], 0.02), i ? rgbM2 : rgbM); m.position.set(s2[0], s2[1], s2[2]); room.add(m); });
    // ---- the chair: a tall gaming chair in the team colour behind you
    var chairM = std({ color: P1, roughness: 0.5 }), blk = std({ color: '#16141a', roughness: 0.55 });
    var back = new T.Mesh(new T.BoxGeometry(0.72, 1.0, 0.14), blk); back.position.set(0, 1.0, -0.32); room.add(back);
    var mid = new T.Mesh(new T.BoxGeometry(0.42, 0.96, 0.15), chairM); mid.position.set(0, 1.0, -0.3); room.add(mid);
    [-0.33, 0.33].forEach(function (x) { var w2 = new T.Mesh(new T.BoxGeometry(0.1, 0.8, 0.2), blk); w2.position.set(x, 0.92, -0.27); room.add(w2); });
    var hr = new T.Mesh(new T.BoxGeometry(0.3, 0.14, 0.08), chairM); hr.position.set(0, 1.62, -0.2); room.add(hr);
    // ---- the desk in front of you (the bottom of the shot), keyboard with its glow, the mic on its arm, a can
    var desk = new T.Mesh(new T.BoxGeometry(2.4, 0.06, 0.7), std({ color: '#121016', roughness: 0.35, metalness: 0.2 })); desk.position.set(0, 0.74, 0.62); room.add(desk);
    var front = new T.Mesh(new T.BoxGeometry(2.4, 0.72, 0.03), std({ color: '#0c0b10', roughness: 0.6 })); front.position.set(0, 0.37, 0.96); room.add(front);
    var under = new T.Mesh(new T.BoxGeometry(2.3, 0.02, 0.02), rgbM2); under.position.set(0, 0.7, 0.98); room.add(under);
    var pad = new T.Mesh(new T.BoxGeometry(1.4, 0.005, 0.4), std({ color: '#1e1a28', roughness: 0.9 })); pad.position.set(0, 0.775, 0.52); room.add(pad);
    var kb = new T.Mesh(new T.BoxGeometry(0.5, 0.025, 0.16), std({ color: '#1a1a20', roughness: 0.5 })); kb.position.set(-0.1, 0.79, 0.5); room.add(kb);
    var kbM = new T.MeshBasicMaterial({ color: col('#802060') }), kbGlow = new T.Mesh(new T.BoxGeometry(0.48, 0.006, 0.14), kbM); kbGlow.position.set(-0.1, 0.805, 0.5); room.add(kbGlow);
    var can = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.13, 14), std({ color: '#3ae070', roughness: 0.3, metalness: 0.6 })); can.position.set(0.55, 0.84, 0.45); room.add(can);
    var armM = std({ color: '#222228', roughness: 0.4, metalness: 0.6 });
    var arm1 = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.7, 8), armM); arm1.position.set(-0.62, 1.1, 0.5); arm1.rotation.z = 0.5; room.add(arm1);
    var arm2 = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.42, 8), armM); arm2.position.set(-0.6, 1.42, 0.38); arm2.rotation.z = -1.1; arm2.rotation.y = 0.5; room.add(arm2);
    var mic = new T.Mesh(new T.CylinderGeometry(0.035, 0.03, 0.16, 12), std({ color: '#0e0e12', roughness: 0.35, metalness: 0.5 })); mic.position.set(-0.4, 1.42, 0.3); mic.rotation.z = 1.2; room.add(mic);
    var micM = new T.Mesh(new T.SphereGeometry(0.035, 12, 8), std({ color: '#3a3a44', roughness: 0.8 })); micM.position.set(-0.33, 1.45, 0.3); room.add(micM);
    // ---- the light: the monitor in front of you (it flickers with the game), the RGB behind, a warm practical
    sc.add(new T.HemisphereLight(col('#8890c0'), col('#201820'), 0.3));
    var mon = new T.PointLight(col('#bcd8ff'), 0.9, 4, 1.4); mon.position.set(0.05, 1.3, 1.15); sc.add(mon);
    var rimA = new T.PointLight(col('#ff3aa8'), 1.4, 3.2, 1.5); rimA.position.set(-0.9, 1.7, -0.75); sc.add(rimA);
    var rimB = new T.PointLight(col('#2ab8ff'), 1.2, 3.2, 1.5); rimB.position.set(0.9, 1.5, -0.75); sc.add(rimB);
    var warm = new T.PointLight(col('#ffc890'), 0.4, 5, 2); warm.position.set(-1.8, 2.2, 0.2); sc.add(warm);
    var key = new T.SpotLight(col('#ffffff'), 0.7, 5, 0.5, 0.8, 1.5); key.position.set(0.6, 2.4, 1.3); key.target.position.set(0, 1.2, 0); sc.add(key); sc.add(key.target);
    // ---- you: seated, the headset on, a controller in your hands
    var look = o.look, kit = o.kit || { primary: '#2a2a32', secondary: '#ffffff', number: '' }, bd = S.bodyDims ? S.bodyDims(look) : null;
    var hsC = mixHex(P1, '#000000', 0.15);
    function drawMe(p, f) {
      var src = S.seated ? S.seated(look, kit, p, f, 1) : S.player(look, kit, p, f); if (!src || !bd) return src;
      var c = mk(src.width, src.height), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(src, 0, 0);
      var off = (src.width - 40) / 2, hx = off + bd.headX, ht = bd.headTop + (p === 'st_hype' && f ? -1 : 0) + (/st_.*/.test(p) && f && p !== 'st_hype' && p !== 'st_open' && p !== 'st_smirk' ? 1 : 0);
      var px = function (x, y, w, h, cc) { g.fillStyle = cc; g.fillRect(Math.round(x), Math.round(y), w, h); };
      // the band over the top of the head, the cups over the ears, the boom to the mouth
      px(hx + 2, ht - 2, 10, 1, '#111111'); px(hx + 1, ht - 1, 1, 1, '#111111'); px(hx + 12, ht - 1, 1, 1, '#111111'); px(hx + 3, ht - 1, 8, 1, '#2a2a32');
      px(hx - 1, ht, 2, 5, '#111111'); px(hx + 13, ht, 2, 5, '#111111');
      px(hx - 2, ht + 5, 4, 6, '#111111'); px(hx - 1, ht + 6, 2, 4, hsC); px(hx + 12, ht + 5, 4, 6, '#111111'); px(hx + 13, ht + 6, 2, 4, hsC);
      px(hx + 1, ht + 10, 1, 1, '#111111'); px(hx + 2, ht + 11, 3, 1, '#111111');
      // the controller where the hands meet
      if (/^st_(flat|open|smile|laugh|mad|smirk)$/.test(p) || (p === 'st_shock' && !f)) {
        var cx = off + 20, cy = bd.shY + 0.5 + bd.armW / 2 + Math.round(0.6 * (bd.hipY - bd.shY + 1)) + 1 + (f && p !== 'st_open' && p !== 'st_smirk' ? 1 : 0);
        px(cx - 6, cy - 1, 12, 5, '#111111'); px(cx - 5, cy, 10, 3, '#2c2c36'); px(cx - 4, cy, 1, 1, '#7af0a8'); px(cx + 3, cy, 1, 1, '#ff5a5a');
      }
      return c;
    }
    var ME = actor(room, drawMe, { blobOp: 0, blob: false }); ME.x = 0; ME.z = 0; ME.y = 0; ME.set('st_flat', 0); I.actors.push(ME);
    var cam = new T.PerspectiveCamera(40, 1, 0.05, 30);
    var A = { mood: null, mt: -9, talkT: 0 };
    A.react = function (k) {
      A.mood = k; A.mt = I.t;
      if (k === 'worst') { I.shake = 0.35; I.flash = 0.5; I.fc = [1, 0.2, 0.5]; }
      if (k === 'good') { I.flash = 0.25; I.fc = [0.6, 1, 0.75]; }
    };
    A.talk = function (s) { A.talkT = I.t + (s || 2.2); };
    A.stop = streamStop;
    var hue = 0;
    function pose(t) {
      var since = t - A.mt, f2 = Math.floor(t * 4) % 2;
      if (A.mood && since < 2.6) {
        if (A.mood === 'good') return ['st_laugh', f2];
        if (A.mood === 'worst') return since < 1.6 ? ['st_hype', f2] : ['st_laugh', f2];
        if (A.mood === 'meh') return ['st_smirk', since < 1 ? 1 : 0];
        if (A.mood === 'shock') return ['st_shock', 0];
        if (A.mood === 'mad') return ['st_mad', f2];
      }
      if (A.talkT && t < A.talkT) return ['st_open', Math.floor(t * 7) % 2];
      // playing: focused, the odd reaction to the game
      var b = Math.floor(t / 3.7) % 7;
      if (b === 3) return ['st_shock', 0];
      if (b === 5) return ['st_smile', 0];
      return ['st_flat', Math.floor(t * 0.8) % 2];
    }
    function draw(dt) {
      var w = Math.max(64, cv.clientWidth || 390), h = Math.max(64, cv.clientHeight || 300), asp = w / h, pr = Math.min(window.devicePixelRatio || 1, 1.5);
      gfxSize(w, h, pr);
      I.t += dt; var t = I.t, ps = pose(t); ME.set(ps[0], ps[1]);
      // the RGB cycles; the monitor flickers with whatever is happening in the game
      hue = (hue + dt * 0.05) % 1;
      var cA = new T.Color().setHSL(hue, 1, 0.55), cB = new T.Color().setHSL((hue + 0.45) % 1, 1, 0.55);
      rgbM.color.copy(cA); rgbM2.color.copy(cB); kbM.color.copy(cA).multiplyScalar(0.45); rimA.color.copy(cA); rimB.color.copy(cB);
      mon.intensity = 0.8 + Math.sin(t * 7.3) * 0.08 + (Math.sin(t * 2.1) > 0.92 ? 0.35 : 0);
      I.shake = Math.max(0, I.shake - dt * 0.6); I.flash = Math.max(0, I.flash - dt * 1.2);
      var sh = I.shake * Math.sin(t * 55), bob = Math.sin(t * 0.4) * 0.015;
      // the webcam on the monitor: waist up, a touch above eye level, looking down at you
      var mh = (bd ? bd.H : 60) * PX;
      cam.position.set(0.62 + sh * 0.05, mh * 0.7 + bob, 2.35);
      cam.lookAt(0.42, mh * 0.6 + sh * 0.03, 0);
      cam.aspect = asp; cam.fov = clamp(fovFit(2.35, 1.9, mh * 0.78, asp), 26, 75); cam.updateProjectionMatrix();
      I.actors.forEach(function (a) { a.upd(dt, cam, 0); });
      I.fx.t = t; I.fx.fade = I.flash * 0.35; I.fx.fc = I.fc;
      gfxFrame({ scene: sc, cam: cam, grade: { lift: [0.015, 0.008, 0.03], gain: [1.02, 0.98, 1.04], sat: 1.15, exp: 1.12, bloom: 0.95 } }, null, 0, I.fx);
    }
    function loop(ts) {
      if (I.done) return;
      I.raf = requestAnimationFrame(loop);
      if (document.hidden || !cv.isConnected) { I.last = ts; if (!cv.isConnected) streamStop(); return; }
      if (!I.last) { I.last = ts; return; } var dt = (ts - I.last) / 1000; if (dt < 1 / 31) return; I.last = ts;
      try { withR(myR, function () { draw(Math.min(dt, 0.1)); }); } catch (e) { if (window.console) console.warn('stream frame', e); streamStop(); }
    }
    STRM = I; I.api = A;
    try { withR(myR, function () { draw(0.0001); }); } catch (e) { if (window.console) console.warn('stream first', e); streamStop(); return null; }
    I.raf = requestAnimationFrame(loop);
    void key;
    return A;
  }

  // ------------------------------------------------------------------ API
  HR.Arrival = { view: view, place: place, PLACES: PLACES, run: run, cityView: cityView, prepare: prepare, prepareDrop: function () { prepDrop(); }, _prep: function () { return PREP; }, homeView: homeView, runHome: runHome, playing: function () { return !!LIVE; }, homeIdle: homeIdle, homeIdleStop: homeIdleStop, homeIdleHide: homeIdleHide, gym: gym, gymStop: gymStop, stream: stream, streamStop: streamStop };   // v48 gym (16-gym.js)   // v46 homeIdle (15-homeidle.js)   // v40: homeView / runHome (11-home.js)
  if (!isBrowser && typeof module !== 'undefined' && module.exports) module.exports = HR.Arrival;
})();
