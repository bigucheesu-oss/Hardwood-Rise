// Hardwood Rise — HR.Love (v72, Shine: "a full revamp... they should all have their own personalities... match with
// multiple girls and take them on dates, one each, and they get upset if you don't... then you decide which one you want
// as your girlfriend and which ones you want to cut off (or keep 👀) and even with a girlfriend Findr should be available").
//
// This file is the life around the dates: the cast (every name, face and career is invented), Findr, everybody's text
// threads, the date book, jealousy, getting caught, girlfriends, breakups, exes who come back. Who she is comes from
// lovetext.js (12 personalities) and lovearcs.js (23 storylines, two per woman); the dates are lovedates.js; the screens
// are loveui.js. The cast is rebuilt from a seed: 52 women, and ten new ones join Findr every season.
//
// st.love (v2): { rels: { id: r }, main: id of your girlfriend / fiancee / wife, book: [planned dates], th: { id: messages },
//   ex: { id: how it ended }, exq: an ex who texted, kids, seen / liked / spark / sw (Findr), sn (season last seen) }
// r: { chem 0-100, n dates, f flags, q the text waiting for your answer, next the off day she wants to see you by,
//   sus how close she is to catching you, str strikes, arc { j, p } her two storylines }
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  function Dy() { return HR.Days; }
  function S() { return HR.Sim; }
  function G() { return HR.LoveGfx; }
  function TX() { return HR.LoveText; }
  function AR() { return HR.LoveArcs; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function R(L) { var x = (L.r = (L.r + 0x6D2B79F5) >>> 0), t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function pick(L, a) { return a[Math.floor(R(L) * a.length)]; }
  function chance(L, p) { return R(L) < p; }
  function fill(t, m) { return String(t).replace(/\{(\w+)\}/g, function (a, k) { return m && m[k] != null ? m[k] : a; }); }
  function first(n) { return String(n || '').split(' ')[0]; }
  function usd(n) { var D = Dy(); return D ? D.usd(n) : '$' + Math.round(n); }
  function bigN(n) { var D = Dy(); return D ? D.bigN(n) : String(Math.round(n)); }
  function handleOf(n) { return String(n || '').replace(/[^A-Za-z0-9]/g, '') || 'me'; }
  function warn(e) { if (typeof console !== 'undefined') console.warn('love', e); }

  // ------------------------------------------------------------------ the cast (all invented)
  var FIRST = ['Aria', 'Selene', 'Nova', 'Imani', 'Zuri', 'Talia', 'Kenzie', 'Lyra', 'Mila', 'Sienna', 'Jada', 'Amara', 'Celeste', 'Valentina', 'Noor', 'Priya',
    'Yuna', 'Mei', 'Rosalind', 'Dahlia', 'Esme', 'Freya', 'Gia', 'Harlow', 'Ivy', 'Juniper', 'Kira', 'Leilani', 'Marisol', 'Nadia', 'Ophelia', 'Paloma',
    'Quinn', 'Raven', 'Saoirse', 'Tamsin', 'Vesper', 'Winter', 'Xiomara', 'Yara', 'Zola', 'Bianca', 'Camila', 'Delphine', 'Elodie', 'Fatima', 'Giselle', 'Anouk',
    'Brielle', 'Coco', 'Dior', 'Emberly', 'Farrah', 'Inès', 'Keziah', 'Lux', 'Mireille', 'Nell', 'Odessa', 'Pilar', 'Rumi', 'Solenne', 'Tatum', 'Wren'];
  var LAST = ['Starling', 'Ashby', 'Delacroix', 'Okonjo', 'Reyes-Vance', 'Castellane', 'Hartwell', 'Satori', 'Lindqvist', 'Abara', 'Moreau', 'Kingsley', 'Fairchild',
    'Navarro', 'Bellamy', 'Thorne', 'Everly', 'Quillon', 'Marchetti', 'Duval', 'Rourke', 'Halloway', 'Petrova', 'Nakashima', 'Solis', 'Blackwood', 'Winslow',
    'Amaro', 'Kaine', 'Rosewood', 'Devereaux', 'Mbeki-Ross', 'Lark', 'Okafor-Bell', 'Valery', 'Sorensen', 'Achterberg', 'Ilori', 'Castile', 'Monteverde', 'Paz',
    'Vantablack', 'Wilder', 'Yoon-Ashe', 'Zephyr', 'Belrose', 'Carrow', 'Dumont', 'Elkhart', 'Faraday'];
  var STAGE = ['Nova Rae', 'Saint Rosalie', 'Kiki Volt', 'Luxe', 'Moonchild', 'Velvet', 'Diora', 'Blaq Orchid', 'Sugar Halo', 'Prism'];
  // job: [title, arc, backgrounds, fame range, tops]
  var JOBS = [
    ['Pop star', 'star', ['stage', 'mic'], [35, 99], ['sequin', 'off', 'corset']],
    ['R&B singer', 'star', ['studio', 'mic'], [25, 95], ['strap', 'off', 'vneck']],
    ['Rapper', 'star', ['graffiti', 'club'], [25, 95], ['hoodie', 'corset', 'blazer']],
    ['DJ & producer', 'star', ['club', 'studio'], [15, 80], ['hoodie', 'strap']],
    ['Movie star', 'screen', ['carpet', 'skyline'], [40, 99], ['strap', 'off', 'blazer']],
    ['TV actress', 'screen', ['tvset', 'carpet'], [20, 80], ['vneck', 'blazer', 'turtle']],
    ['Talk show host', 'screen', ['tvset'], [30, 90], ['blazer', 'turtle']],
    ['Stand-up comedian', 'screen', ['mic'], [15, 75], ['hoodie', 'vneck', 'blazer']],
    ['Supermodel', 'runway', ['runway', 'carpet'], [30, 95], ['corset', 'strap', 'off']],
    ['Fashion designer', 'runway', ['atelier'], [20, 85], ['turtle', 'blazer', 'corset']],
    ['Influencer', 'social', ['ringlight', 'pool'], [10, 70], ['strap', 'off', 'vneck']],
    ['Beauty mogul', 'social', ['ringlight', 'skyline'], [25, 90], ['blazer', 'strap']],
    ['Streamer', 'social', ['gamer'], [10, 70], ['hoodie', 'vneck']],
    ['Olympic sprinter', 'athlete', ['track'], [20, 80], ['hoodie', 'vneck']],
    ['Tennis champion', 'athlete', ['tennis'], [30, 90], ['vneck', 'hoodie']],
    ['Pro hooper', 'athlete', ['court'], [15, 75], ['hoodie', 'vneck']],
    ['Olympic swimmer', 'athlete', ['pool'], [20, 75], ['vneck', 'hoodie']],
    ['Celebrity chef', 'quiet', ['kitchen'], [15, 70], ['turtle', 'vneck']],
    ['Bestselling novelist', 'quiet', ['books'], [10, 65], ['turtle', 'blazer']],
    ['Prima ballerina', 'quiet', ['ballet'], [10, 60], ['off', 'strap']],
    ['Tech founder', 'quiet', ['skyline'], [15, 75], ['turtle', 'blazer']]
  ];
  var VIBES = ['romantic', 'party', 'ambitious', 'homebody', 'adventure'];
  // what wins her over (tags on the choices you make on dates)
  var TASTE = { romantic: [['sweet', 'deep'], 'flashy'], party: [['funny', 'flashy'], 'deep'], ambitious: [['bold', 'deep'], 'humble'], homebody: [['sweet', 'humble'], 'flashy'], adventure: [['bold', 'funny'], 'humble'] };
  var VIBE_LINE = {
    romantic: ['Looking for a slow dance in the kitchen at 2 AM.', 'Hopeless romantic. Handwritten notes > texts.', 'I still believe in flowers on a random Tuesday.'],
    party: ['If you can\'t dance, don\'t swipe.', 'Last one to leave the party, every time.', 'Bottle service and bad decisions (the fun kind).'],
    ambitious: ['Building an empire. Bring your own.', 'My calendar is full. Make it worth it.', 'Up at 5 AM. Unbothered by 5 PM.'],
    homebody: ['Sunday = couch, candles, true crime.', 'I will cook for you. I will not go clubbing with you.', 'Big sweatshirt energy. Small circle.'],
    adventure: ['Passport > everything. Let\'s get lost.', 'Skydived twice. Scared of commitment once.', 'Last-minute flights are my love language.']
  };
  var JOB_LINE = {
    star: ['{n} platinum records, zero chill.', 'On tour 200 days a year. Keep up.', 'I write songs about my exes. Swipe accordingly 😇', 'Yes, that song. No, I won\'t sing it on our date.'],
    screen: ['You\'ve seen my face on a bus. Probably several buses.', 'Two Starlight Award nominations. One very jealous co-star.', 'I play a detective on TV. I will figure out your red flags.', 'Filming in town for three months 🎬'],
    runway: ['Walked {n} shows last fashion week. My feet hate me.', 'I will judge your shoes. Lovingly.', 'Vogue-adjacent. Pizza-dependent.'],
    social: ['{f} followers and still can\'t parallel park.', 'If we date, you\'re going in a video. Sorry in advance.', 'My skincare line sold out in 4 minutes. Ask me anything.'],
    athlete: ['{n} gold medals. I\'m faster than you. Sorry.', 'I train twice a day. You\'d better be able to keep up.', 'An athlete dating an athlete? Bold. I like bold.'],
    quiet: ['My restaurant has a 6-month waitlist. You\'d skip it.', 'Wrote a bestseller. Can\'t write a dating bio, apparently.', 'Ask me about my startup (please don\'t).', 'Ballet at 9, opera at 7, you at 10?']
  };
  var KIDS_LINE = { yes: ['Want a big loud family one day.', 'Future soccer mom (of point guards).'], no: ['Dog mom. Only dog mom.', 'Not looking for kids, ever. Just so you know.'], maybe: ['Kids? Ask me in five years.', ''] };
  var HAIR = ['long', 'long', 'wavy', 'bangs', 'braids', 'curly', 'afro', 'bob', 'pony', 'bun', 'buns2', 'pixie'];
  var HC_NAT = ['#120c0c', '#1e120c', '#3a2012', '#5a3418', '#8a5a2a', '#d8b068', '#e8cc88', '#8a3018', '#a8462a'];
  var HC_FUN = ['#e86aa8', '#8a5ad8', '#d8d4e4', '#3ab0c8', '#d83a4a', '#f4e4b0'];
  var TC = ['#c8304a', '#1a1a24', '#f4f0ea', '#3a6ab0', '#e8a0c0', '#2a7a5a', '#d8a020', '#6a3a8a', '#e85a2a', '#101418', '#8ad0e0', '#b8b0c8', '#7a1a2a', '#f8d8e0'];
  var CITIES = ['Atlanta', 'Lagos', 'Seoul', 'Miami', 'London', 'Toronto', 'Paris', 'Houston', 'São Paulo', 'Chicago', 'Oakland', 'Manila', 'Brooklyn', 'New Orleans', 'Stockholm', 'Mexico City', 'Accra', 'Sydney'];

  var CACHE = {};
  // n women from one seed. `pre` names them (c0, c1... are the first 52; s1_0... joined in your second season on Findr)
  function build(seed, n, pre) {
    var r = rng(seed), out = [], fi = FIRST.slice(), la = LAST.slice(), sn = STAGE.slice();
    function rp(a) { return a[Math.floor(r() * a.length)]; }
    function take(a) { return a.splice(Math.floor(r() * a.length), 1)[0]; }
    for (var i = 0; i < n; i++) {
      var J = JOBS[(pre === 'c' ? i : Math.floor(r() * JOBS.length)) % JOBS.length], f = take(fi), l = take(la) || LAST[(i * 7) % LAST.length], vibe = rp(VIBES);
      var fame = Math.round(J[3][0] + Math.pow(r(), 1.35) * (J[3][1] - J[3][0]));
      var stage = (J[1] === 'star' && sn.length && r() < 0.45) ? take(sn) : null;
      var worth = Math.round(Math.pow(10, 5.4 + fame / 100 * 3.3 + (r() - 0.5) * 0.5) / 10000) * 10000;
      if (J[0] === 'Tech founder') worth *= 4;
      var fol = Math.round(Math.pow(10, 4.4 + fame / 100 * 3.5 + (r() - 0.5) * 0.3) / 100) * 100;
      var kids = r() < 0.5 ? 'yes' : r() < 0.5 ? 'maybe' : 'no';
      var fun = J[1] === 'star' || J[1] === 'social' || J[0] === 'Supermodel';
      var hair = rp(HAIR), skin = Math.floor(r() * 6);
      if (hair === 'afro' || hair === 'curly') skin = Math.max(skin, 2 + Math.floor(r() * 4));
      var lk = { skin: Math.min(5, skin), hair: hair, hc: fun && r() < 0.3 ? rp(HC_FUN) : rp(HC_NAT), eye: rp(['brown', 'brown', 'dark', 'hazel', 'green', 'blue', 'gray', 'amber']),
        lip: rp(['#c83a5a', '#a83040', '#d86a7a', '#8a2a3a', '#c85a5a', '#6a1a2a']), top: rp(J[4]), tc: rp(TC), acc: rp(['hoops', 'studs', 'drops', 'none', 'hoops']),
        neck: rp(['chain', 'pearls', 'choker', 'none', 'pendant']), metal: r() < 0.6 ? '#e8c050' : '#d8d8e0', shades: J[1] === 'star' && r() < 0.15, mole: r() < 0.15, freck: r() < 0.15,
        liner: r() < 0.7, bg: rp(J[2]), mood: rp(['smile', 'smirk', 'smile', 'open', 'laugh']) };
      var c = { id: pre + i, first: f, last: l, name: stage || f + ' ' + l, real: f + ' ' + l, stage: stage, job: J[0], arc: J[1], fame: fame, worth: worth, fol: fol,
        age: 22 + Math.floor(r() * 13), from: rp(CITIES), vibe: vibe, kids: kids, likes: TASTE[vibe][0], hates: TASTE[vibe][1], lk: lk, h: 62 + Math.floor(r() * 12) };
      if (stage) c.first = stage.split(' ')[0];
      var mp = { n: Math.max(2, 1 + Math.floor(r() * 6)), f: bigN(fol) };
      c.bio = [fill(rp(JOB_LINE[J[1]]), mp), rp(VIBE_LINE[vibe]), rp(KIDS_LINE[kids])];
      c.handle = handleOf(stage || f + l);
      out.push(c);
    }
    return out;
  }
  // who she is underneath: her personality, her two storylines, the small facts. A separate seed, so the women in saves
  // from before v72 keep their names, faces and careers. Personalities and storylines are dealt out like cards, so the
  // whole deck of twelve goes round before one comes up twice.
  var BOLD = { diva: 1, boss: 1, tease: 1, wild: 1, hoop: 1, sunny: 1 };
  function shuffled(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // v88 (Shine: "there isn't much reason to have another girl"): what being with her does for you. The famous ones bring
  // status (fans, a name, somebody else paying). The curviest are usually less known, and it's the late nights with them
  // that carry over into your next game (spark). Her fame moves inside her job's own range; one in eight is the exception.
  var KNOWN = { petite: [0.7, 1], slim: [0.65, 1], athletic: [0.8, 1], hourglass: [1.15, 0.95], curvy: [2.1, 0.7], plus: [2.5, 0.6] };
  function standing(L, c) {
    var J = JOBS.filter(function (j) { return j[0] === c.job; })[0], k = KNOWN[c.lk.body]; if (!J || !k || hash(L.seed + ':rare:' + c.id) % 8 === 0) return;
    var lo = J[3][0], hi = J[3][1], f0 = c.fame, n0 = bigN(c.fol), t = clamp((f0 - lo) / (hi - lo), 0, 1);
    c.fame = Math.round(lo * k[1] + Math.pow(t, k[0]) * (hi - lo) * (0.4 + 0.6 * k[1])); var d = (c.fame - f0) / 100;
    c.worth = Math.max(10000, Math.round(c.worth * Math.pow(10, d * 3.3) / 10000) * 10000); c.fol = Math.max(1000, Math.round(c.fol * Math.pow(10, d * 3.5) / 100) * 100);
    c.bio = c.bio.map(function (b) { return b.split(n0).join(bigN(c.fol)); });
  }
  var SPARK = { petite: [4, 2, 1], slim: [4, 2, 1], athletic: [7, 4, 2], hourglass: [10, 6, 3], curvy: [15, 9, 4], plus: [17, 10, 5] };
  // what a late night with her is worth in your next game: energy, composure, and a 1 to 5 for the profile
  function sparkOf(c, chem) { var k = SPARK[c.lk.body] || SPARK.athletic, m = (c.sure ? 1.15 : 1) * (chem == null ? 1 : 0.85 + clamp((chem - LATE_AT) / (100 - LATE_AT), 0, 1) * 0.3); return { e: Math.round(k[0] * m), c: Math.round(k[1] * m), lv: k[2] }; }
  function statusOf(c) { return { v: c.fame, n: c.fame >= 75 ? 'A-list' : c.fame >= 50 ? 'Big name' : c.fame >= 28 ? 'Known' : 'Low key', pays: c.fame >= 45 && c.worth >= 3e6 }; }
  // a night that could go late: a drive or a movie at yours, with somebody who's falling for you. Adults only, and not two nights running with her
  var LATE_AT = 68, LATE_V = { drive: 1, couch: 1 };
  function lateOk(st, id, v) {
    var L = ensure(st), r = L.rels[id], c = byId(st, id), P = st.player; if (!r || !c || (v && !LATE_V[v])) return false;
    return c.age >= 21 && (P.age == null || +P.age >= 18) && r.n >= 3 && r.chem >= LATE_AT && !r.mad && !r.away && !r.f.caught && !r.f.preg && (r.late == null || offN(st) - r.late >= 2);
  }
  // it carries into the next game only (sim.js reads st.glow when that game starts)
  function glow(st, id) {
    var r = ensure(st).rels[id], c = byId(st, id), s = sparkOf(c, r.chem), g = S() && S().nextGame ? S().nextGame(st) : null; r.late = offN(st); r.lateN = (r.lateN || 0) + 1;
    if (!g) return null; st.glow = { k: (st.season || 0) + ':' + st.phase + ':' + g.week, e: s.e, c: s.c, n: c.first }; return s;
  }
  function traits(L, list, tag) {
    var T = TX(), A = AR(), r = rng(hash(L.seed + ':traits:' + tag)), bag = [], pbag = [], jbag = {}, r2 = rng(hash(L.seed + ':build:' + tag)), bbag = [], sbag = [], per = A.KEYS.filter(function (k) { return A.A[k].per; });
    list.forEach(function (c) {
      if (!bag.length) bag = shuffled(T.KEYS, r);
      c.pk = bag.pop(); var P = T.P[c.pk]; c.type = P.n; c.likes = P.like; c.hates = P.hate;
      var q = rng(hash(L.seed + ':w:' + c.id)); function rp(a) { return a[Math.floor(q() * a.length)]; }
      var jk = A.KEYS.filter(function (k) { var o = A.A[k].on; return o && (o.job ? o.job.indexOf(c.job) >= 0 : o.arc === c.arc); });
      if (!jk.length) jk = ['masters'];
      if (!jbag[c.job] || !jbag[c.job].length) jbag[c.job] = shuffled(jk, r);
      c.aj = jbag[c.job].pop();
      if (!pbag.length) pbag = shuffled(per, r);
      c.ap = pbag.pop();
      if (A.A[c.ap].mom && (c.kids === 'no' || c.age0 < 26)) { var alt = per.filter(function (k) { return !A.A[k].mom; }); c.ap = alt[Math.floor(q() * alt.length)]; }
      c.mom = !!A.A[c.ap].mom;
      var F = A.FACTS, pet = rp(F.pet);
      c.facts = { flower: rp(F.flower), food: rp(F.food), drink: rp(F.drink), pet: pet[1], petKind: pet[0], fear: rp(F.fear), dream: rp(F.dream) };
      c.fav = shuffled(P.fav, q);
      // her build, and whether she knows it: a curvy woman with a big personality does
      var FG = HR.Fig, bw = FG && FG.BODY_W[c.job]; if (FG) { if (!bbag.length) bbag = shuffled(FG.DEAL, r2); c.lk.body = bw ? FG.BTYPES[FG.wpick(r2, bw)] : bbag.pop(); c.sure = !!FG.CURVES[c.lk.body] && (BOLD[c.pk] || r2() < 0.35) ? 1 : 0; c.lk.sure = c.sure; standing(L, c); }
      c.bio = [c.sure ? (sbag.length ? sbag : (sbag = shuffled(T.SURE.bio, r2))).pop() : rp(P.bio), JOB_OWN[c.job] ? rp(JOB_OWN[c.job]) : c.bio[0], c.kids === 'maybe' ? '' : c.bio[2]].filter(Boolean).map(function (t) { return /[.!?)😇🎬😈]$/.test(t) ? t : t + '.'; }).join(' ');
    });
    return list;
  }
  // everyone on Findr this season: the first 52, plus ten new faces for every season since you joined
  var JOB_OWN = {
    'Celebrity chef': ['My restaurant has a 6-month waitlist. You\'d skip it.', 'I judge people by how they hold a knife.'], 'Bestselling novelist': ['Wrote a bestseller. Can\'t write a dating bio, apparently.', 'Everyone I date ends up in chapter four.'],
    'Prima ballerina': ['Ballet at 9, ice bath at 5, you at 7?', 'My feet are insured and hideous.'], 'Tech founder': ['Ask me about my startup (please don\'t).', 'I built an app 80 million people use. I still print directions.'],
    'Stand-up comedian': ['If this goes badly it\'s going in the act.', 'I\'m funnier on stage. I\'m sadder in the car.'], 'Talk show host': ['I ask questions for a living. Come prepared.', 'On air at 11. Asleep by 11:45.'], 'Fashion designer': ['I will judge your shoes. Lovingly.', 'I can guess your inseam from here.'], 'Streamer': ['Live six nights a week. Free on the seventh.', 'I will beat you at every video game and I won\'t be gracious.']
  };
  var NEWPER = 10;
  function cast(st) {
    var L = ensure(st); if (!L) return [];
    var k = clamp((st.season || 0) - L.s0, 0, 60), key = L.seed + ':' + k;
    if (CACHE.key === key) return CACHE.list;
    if (CACHE.seed !== L.seed) { CACHE = { seed: L.seed, co: [] }; }
    for (var i = CACHE.co.length; i <= k; i++) {
      var a = i ? build(hash(L.seed + ':co:' + i), NEWPER, 's' + i + '_') : build(L.seed, 52, 'c'), used = {};
      CACHE.co.forEach(function (b) { b.forEach(function (c) { used[c.name] = 1; used[c.real] = 1; }); });
      a.forEach(function (c) {
        c.age0 = c.age; c.co = i;
        if (used[c.name]) { c.stage = null; c.name = c.real; c.first = first(c.real); }
        for (var z = 0; used[c.name] && z < 40; z++) { c.last = LAST[(LAST.indexOf(c.last) + 1 + z) % LAST.length]; c.name = c.real = first(c.real) + ' ' + c.last; }
        used[c.name] = 1; c.handle = handleOf(c.name);
      });
      CACHE.co.push(traits(L, a, i));
    }
    var out = [], idx = {};
    for (i = 0; i <= k; i++) CACHE.co[i].forEach(function (c) { c.age = c.age0 + (k - i); out.push(c); idx[c.id] = c; });
    CACHE.key = key; CACHE.list = out; CACHE.idx = idx;
    return out;
  }
  function byId(st, id) { cast(st); return (CACHE.idx && CACHE.idx[id]) || null; }
  // women leave the app after five seasons (unless you know her)
  function onApp(st, c) { return clamp((st.season || 0) - ensure(st).s0, 0, 60) - c.co < 5; }
  var FIGS = {};
  function fig(st, id) {
    var c = typeof id === 'string' ? byId(st, id) : id; if (!c || !HR.Fig) return null;
    var k = c.id + ':' + ensure(st).seed; if (!FIGS[k]) FIGS[k] = HR.Fig.make(c.lk, hash(ensure(st).seed + c.id), c.job);
    var T = S() && S().myTeam ? S().myTeam(st) : null; if (T) FIGS[k].team = { primary: T.primary, secondary: T.secondary, number: st.player.number };
    return FIGS[k];
  }

  // ------------------------------------------------------------------ state
  function ensure(st) {
    if (!st || !st.player) return null;
    var L = st.love;
    if (L && L.v === 2) { if (!L.v77) nights(L); return L; }
    var old = L && L.v === 1 ? L : null, sd = old ? old.seed : hash((st.player.name || '') + ':findr:' + (st.rng || 0));
    L = st.love = { v: 2, seed: sd, r: old ? old.r : sd ^ 0x9e37, s0: st.season || 0, sn: st.season || 0, seen: old ? old.seen : {}, liked: old ? old.liked : {}, spark: old ? old.spark : {}, sw: old ? old.sw : 0, swDay: old ? old.swDay : -1, sup: old ? old.sup : 0, gold: old ? old.gold : 0,
      rels: {}, main: null, ex: {}, exq: {}, book: [], th: {}, un: {}, used: {}, hist: old ? old.hist || [] : [], kids: old ? old.kids || [] : [], stat: old ? old.stat || { sw: 0, m: 0, d: 0 } : { sw: 0, m: 0, d: 0 } };
    if (old) {
      (old.ex || []).forEach(function (id) { L.ex[id] = { n: offN(st), why: 'old', chem: 20 }; });
      if (old.rel) {
        var r = L.rels[old.rel.id] = Object.assign(newRel(st, old.rel.chem), old.rel, { f: old.rel.f || {}, ch: old.rel.ch || {} });
        r.next = offN(st) + 3;
        if (r.f.gf || r.f.engaged || r.f.married) L.main = r.id;
        r.f.caught = 0;
        // you never got her opening line, so the thread starts where you two are now
        L.fresh = r.id;
      }
    }
    nights(L);
    return L;
  }
  function nights(L) { var k = {}; L.v77 = 1; L.book = (L.book || []).filter(function (b) { b.w = 'night'; if (k[b.n]) return false; return k[b.n] = 1; }); }   // v77 one date to a night: an older date book had afternoons too
  function newRel(st, chem) {
    var N = offN(st);
    return { id: null, since: dayN(st), sinceN: N, chem: chem, n: 0, f: {}, ch: {}, last: dayN(st), lastN: N, next: N + 2, step: 'match', sus: 0, str: 0, tx: -1, know: {}, used: {}, gifts: {}, bd: N + 7 + Math.floor(R(st.love && st.love.v === 2 ? st.love : { r: hash(String(chem) + N) }) * 22), arc: {} };
  }
  function dayN(st) { var D = Dy() && Dy().ensure(st); return D ? D.day : 0; }
  // v77 (Shine: "dating has taken up too much"): your love life runs on its own clock. It moves on a date night only (one
  // off day in HR.Days.LOVE_EVERY), so every "in two days" and "you haven't called" below is counted in date nights, and
  // nobody expects anything of you on the off days in between. realN is the off day itself: one text and one round of swipes each
  function offN(st) { var D = Dy() && Dy().ensure(st); return D ? (D.ln || 0) : 0; }
  function realN(st) { var D = Dy() && Dy().ensure(st); return D ? (D.n || 0) : 0; }
  function isNight(st) { var D = Dy() && Dy().ensure(st); return !!(D && D.off && D.lday); }
  function ids(L) { return Object.keys(L.rels); }
  function persona(c) { return TX().P[c.pk]; }
  // off days are every other day of the calendar, so a plan `k` off days from now has a weekday
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function dayName(st, n) {
    var DD = Dy().ensure(st), k = n - offN(st), e = Dy().LOVE_EVERY || 4, d = k <= 0 ? (isNight(st) ? 0 : (DD.lx || e)) : (DD.lx || e) + (k - 1) * e, w = WD[(dayN(st) + d * 2 + 7000) % 7];
    return d === 0 ? 'today' : d * 2 >= 14 ? w + ' after next' : d * 2 >= 7 ? 'next ' + w : w;
  }
  function nightName(st, n) { var t = dayName(st, n); return t === 'today' ? 'tonight' : / after next$/.test(t) ? t.replace(' after next', ' night, two weeks out') : t + ' night'; }
  function cap1(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function dayLabel(st, n) { return cap1(nightName(st, n)); }

  // ------------------------------------------------------------------ how she types
  // the lines a storyline shares between women are written plainly; this is her keyboard
  var LOWER = { sunny: 1, dry: 1, wild: 1, shy: 1 }, NODOT = { sunny: 1, wild: 1, shy: 1, tease: 1, hoop: 1 }, PROPER = /^(I|I'm|I'll|I've|I'd|Nana|Poppy|Doris|King|Findr|Mister|Princess|Kevin|Biscuit|Turbo|Speedy|Champagne|Meatball|Gerald|Iceland|Milan|Texas|God|Sundays|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)$/;
  function voice(pk, s) {
    s = String(s);
    if (LOWER[pk]) s = s.replace(/(^|[.!?…]\s+)([A-Z][a-z']*)(?![A-Za-z])/g, function (a, p, w) { return p + (PROPER.test(w) ? w : w.charAt(0).toLowerCase() + w.slice(1)); });
    if (NODOT[pk] && !/\.\.\.$/.test(s)) s = s.replace(/\.$/, '');
    if (pk === 'sunny') s = s.replace(/([a-z])$/, '$1!');
    return s;
  }
  function names(st, id, more) {
    var L = ensure(st), c = byId(st, id), f = c.facts, m = { her: c.first, me: first(st.player.name), job: c.job.toLowerCase(), work: WORK[c.arc], from: c.from, flower: f.flower, food: f.food, drink: f.drink, pet: f.pet, gf: L.main && byId(st, L.main) ? byId(st, L.main).first : 'her' };
    if (more) for (var k in more) m[k] = more[k];
    return m;
  }
  var WORK = { star: 'the tour', screen: 'the shoot', runway: 'fashion week', social: 'the launch', athlete: 'the championship', quiet: 'the deadline' };

  // ------------------------------------------------------------------ the threads
  // m: { f: 'h' her | 'm' me | 's' a note, t, n: off day, p: a photo she sent }
  function push(st, id, from, t, extra) {
    var L = ensure(st), a = L.th[id] || (L.th[id] = []), m = { f: from, t: t, n: offN(st) };
    if (extra) for (var k in extra) m[k] = extra[k];
    a.push(m); if (a.length > 36) a.splice(0, a.length - 36);
    if (from === 'h') L.un[id] = (L.un[id] || 0) + 1;
    L.tn = (L.tn || 0) + 1; st.msq = (st.msq || 0) + 1; if (L.rels[id]) { L.rels[id].tn = L.tn; L.rels[id].at = st.msq; }   // st.msq: the order everybody's texts came in (messages.js)
    return m;
  }
  function herText(st, id, lines, more, plain, cap) { var c = byId(st, id), m = names(st, id, more); (Array.isArray(lines) ? lines : [lines]).forEach(function (t) { t = fill(t, m); if (cap && !LOWER[c.pk]) t = sentence(t); push(st, id, 'h', plain ? t : voice(c.pk, t)); }); }
  // a text that wants an answer. opts: [what you say, tag, [her answer], extra]
  function ask(st, id, kind, opts, more, plain) {
    var r = ensure(st).rels[id], m = names(st, id, more);
    var q = { k: kind, n: offN(st), p: plain ? 1 : 0, o: opts.map(function (o) { return { t: fill(o[0], m), g: o[1], a: (o[2] || []).map(function (x) { return fill(x, m); }), x: o[3] || null }; }) };
    if (r) r.q = q; else ensure(st).exq[id] = q;
    return q;
  }
  function rx(st, id, k) { var c = byId(st, id); return fill(fresh(ensure(st), 'rx:' + c.pk + k, persona(c).rx[k]), names(st, id)); }
  // pick a line nobody else has used yet, so two of them never send you the same text
  function fresh(L, key, arr) {
    var u = L.used, a = arr.map(function (x, i) { return i; }).filter(function (i) { return !u[key + i]; });
    if (!a.length) { arr.forEach(function (x, i) { delete u[key + i]; }); a = arr.map(function (x, i) { return i; }); }
    var i = a[Math.floor(R(L) * a.length)]; u[key + i] = 1; return arr[i];
  }

  // ------------------------------------------------------------------ FINDR
  // how far up the fame meter you can match: your fans (log scale) and your own fame
  function power(st) { var P = st.player, f = Math.max(+P.fans || 0, 1000); return clamp((Math.log(f) / Math.LN10 - 4) * 28 + (+P.fame || 0) * 0.35, 0, 100); }
  function oddsOf(st, c) {
    var L = ensure(st), p = power(st), o = 0.5 + (p - c.fame) * 0.018;
    if (L.spark[c.id]) o += 0.35;
    if (L.main && L.rels[L.main] && L.rels[L.main].f.pub) o -= 0.12;   // everyone knows you're taken. Some of them swipe anyway
    return clamp(o, 0.03, 0.95);
  }
  function oddsWord(o) { return o >= 0.8 ? 'She\'d swipe right' : o >= 0.55 ? 'Good odds' : o >= 0.3 ? 'Maybe' : o >= 0.12 ? 'Long shot' : 'Out of your league'; }
  // whether she already likes you: fixed for the day so Findr Gold can show it and a swipe can't be re-rolled
  function likesYou(st, c, sup) { var L = ensure(st), r = (hash(L.seed + ':' + c.id + ':' + realN(st)) % 10000) / 10000; return r < Math.min(0.97, oddsOf(st, c) + (sup ? 0.15 : 0)); }
  function swipesMax(st) { return ensure(st).gold ? 40 : 15; }
  function refresh(st) { var L = ensure(st), n = realN(st); if (L.swDay !== n) { L.swDay = n; L.sw = 0; L.sup = 0; } }
  var MAXR = 4;   // v77 (8 before): anybody past it from an older save stays
  function deck(st, n) {
    var L = ensure(st); refresh(st);
    var N = offN(st), d = dayN(st), all = cast(st), out = [], have = {};
    ids(L).forEach(function (id) { var c = byId(st, id); if (c) have[c.pk] = 1; });
    function ago(x) { return x == null ? 999 : x > d ? 999 : d - x; }   // the calendar starts over each season
    var avail = all.filter(function (c) { return !L.rels[c.id] && (!L.ex[c.id] || (!L.ex[c.id].d && N - L.ex[c.id].n >= 24)) && onApp(st, c) && ago(L.liked[c.id]) >= 16 && ago(L.seen[c.id]) >= 10; });
    function rank(c) { return (L.spark[c.id] ? -1e6 : 0) + (have[c.pk] ? 500 : 0) + hash(c.id + L.seed + N) % 997; }
    avail.sort(function (a, b) { return rank(a) - rank(b); });
    avail.slice(0, n || 6).forEach(function (c) { var o = oddsOf(st, c); out.push({ c: c, odds: o, word: oddsWord(o), likes: L.gold ? likesYou(st, c) : null, met: L.spark[c.id] || null }); });
    return { cards: out, left: Math.max(0, swipesMax(st) - L.sw), max: swipesMax(st), sup: L.sup ? 0 : 1, gold: !!L.gold, main: L.main ? view(st, L.main) : null, active: ids(L).length, cap: MAXR, power: Math.round(power(st)), empty: !avail.length };
  }
  // dir: 'r' | 'l' | 's' (super like)
  function swipe(st, id, dir) {
    var L = ensure(st); refresh(st);
    if (L.sw >= swipesMax(st)) return { err: 'Out of swipes until your next off day.' };
    var c = byId(st, id); if (!c || L.rels[id]) return { err: 'Gone.' };
    if (dir !== 'l' && ids(L).length >= MAXR) return { err: 'You\'re already talking to ' + MAXR + ' women. Cut somebody off first.' };
    L.sw++; L.stat.sw++;
    var d = dayN(st);
    if (dir === 'l') { L.seen[id] = d; return { ok: 1, match: false }; }
    if (dir === 's') { if (L.sup) return { err: 'One super like a day.' }; L.sup = 1; }
    // a friend of your girlfriend's is on here too
    var M = L.main && L.rels[L.main]; if (M && !M.findr && !M.f.openrel) { M.sus = clamp(M.sus + 2, 0, 100); if (chance(L, 0.05)) M.findr = 1; }
    var m = likesYou(st, c, dir === 's');
    if (!m) { L.liked[id] = d; return { ok: 1, match: false }; }
    L.stat.m++;
    var r = L.rels[id] = newRel(st, 32 + (L.spark[id] ? 10 : 0) + (dir === 's' ? 4 : 0)); r.id = id;
    if (M) r.f[M.f.pub ? 'side' : 'dark'] = 1;
    delete L.spark[id]; delete L.ex[id];
    var op = fresh(L, 'op:' + c.pk + ':', persona(c).open);
    if (M && M.f.pub) { if (persona(c).side || R(L) < 0.5) push(st, id, 's', c.first + ' knows about ' + byId(st, L.main).first + '. She swiped anyway.'); else { r.f.side = 0; r.f.dark = 1; push(st, id, 's', c.first + ' hasn\'t heard about ' + byId(st, L.main).first + '. Yet.'); } }
    herText(st, id, op.m, null, 1); ask(st, id, 'open', op.r, null, 1);
    return { ok: 1, match: true, c: c, line: L.th[id].filter(function (x) { return x.f === 'h'; })[0].t };
  }
  function buyGold(st) {
    var L = ensure(st), P = st.player; if (L.gold) return { err: 'You already have Findr Gold.' };
    if ((P.cash || 0) < 25000) return { err: 'Findr Gold is $25K.' };
    P.cash -= 25000; L.gold = 1; return { ok: 1 };
  }

  // ------------------------------------------------------------------ how it's going
  function label(L, r) {
    if (r.f.married) return 'Wife'; if (r.f.engaged) return 'Fiancée'; if (L.main === r.id) return 'Girlfriend';
    if (r.f.side) return 'On the side 👀'; if (r.f.dark) return 'Doesn\'t know';
    return r.n >= 2 ? 'Dating' : r.n === 1 ? 'Talking' : 'Matched';
  }
  function view(st, id) {
    var L = ensure(st), r = L.rels[id]; if (!r) return null;
    var c = byId(st, id); if (!c) { delete L.rels[id]; if (L.main === id) L.main = null; return null; }
    var N = offN(st), mine = L.main === id, pl = L.book.filter(function (b) { return b.id === id && b.n >= N; })[0] || null;
    return { id: id, c: c, name: c.name, first: c.first, job: c.job, type: c.type, stage: r.step, label: label(L, r), chem: Math.round(r.chem), dates: r.n, days: Math.max(0, (N - r.sinceN) * 2),
      public: !!r.f.pub, gf: mine, engaged: !!r.f.engaged, married: !!r.f.married, moved: !!r.f.moved, side: !!r.f.side, dark: !!r.f.dark, kids: L.kids.filter(function (k) { return !k.m || k.m === id; }), preg: !!r.f.preg, away: r.away || 0,
      serious: mine, heart: r.mad ? 'Mad at you' : r.chem >= 85 ? 'In love' : r.chem >= 65 ? 'Falling for you' : r.chem >= 45 ? 'Into you' : r.chem >= 25 ? 'Interested' : 'Cooling off', mad: !!r.mad,
      sus: mine ? Math.round(r.sus) : 0, susWord: !mine ? null : r.sus >= 60 ? 'She knows something' : r.sus >= 35 ? 'Suspicious' : r.sus >= 15 ? 'A little curious' : 'Trusts you',
      unread: L.un[id] || 0, waiting: !!r.q, textedToday: r.tx === realN(st), dated: r.lastN === N && r.n > 0 && !!r.dt, plan: pl, planText: pl ? cap1(nightName(st, pl.n)) + (pl.vn ? ' · ' + pl.vn : '') : null,
      due: r.next, dueText: pl ? null : (r.next <= N || L.tn === id) && isNight(st) ? 'Wants to see you tonight' : r.next <= N + 1 ? 'Wants to see you ' + dayName(st, Math.max(r.next, isNight(st) ? N : N + 1)) : null, late: !pl && r.next < N,
      know: Object.keys(c.facts).filter(function (k) { return r.know[k]; }).map(function (k) { return { k: k, v: c.facts[k] }; }), likes: r.n >= 2 ? c.likes : null, birthday: r.bd === N && isNight(st) ? 'today' : r.bd === N + 1 ? dayName(st, r.bd) : null,
      arcs: ['j', 'p'].map(function (w) { var a = r.arc[w], X = arcOf(c, w, r); return a && a.i > 0 ? { n: X.n, i: Math.min(3, a.i), end: a.end || null } : null; }).filter(Boolean) };
  }
  // everyone you're seeing: your girlfriend first, then whoever wrote last
  function list(st) {
    var L = ensure(st);
    return ids(L).map(function (id) { return view(st, id); }).filter(Boolean).sort(function (a, b) { return (b.gf ? 1 : 0) - (a.gf ? 1 : 0) || (L.rels[b.id].tn || 0) - (L.rels[a.id].tn || 0); });
  }
  function exes(st) { var L = ensure(st); return Object.keys(L.exq).map(function (id) { var c = byId(st, id); return c ? { id: id, c: c, name: c.name, first: c.first, ex: true, unread: L.un[id] || 0, waiting: true } : null; }).filter(Boolean); }
  function thread(st, id) { var L = ensure(st); return { msgs: (L.th[id] || []).slice(), q: (L.rels[id] ? L.rels[id].q : L.exq[id]) || null }; }
  function read(st, id) { var L = ensure(st); delete L.un[id]; }
  function unread(st) { var L = ensure(st), n = 0; Object.keys(L.un).forEach(function (k) { if (L.rels[k] || L.exq[k]) n++; }); return n; }
  // the person the rest of the game asks about: your girlfriend, or whoever you like most
  function top(st) { var L = ensure(st); if (L.main && L.rels[L.main]) return L.main; var a = ids(L).sort(function (x, y) { return L.rels[y].chem - L.rels[x].chem; }); return a[0] || null; }
  function rel(st) { var L = ensure(st), id = L.with && L.rels[L.with] ? L.with : top(st); return id ? view(st, id) : null; }
  function status(st) { var v = rel(st); return v ? { id: v.id, name: v.name, first: v.first, serious: v.serious, public: v.public, label: v.label } : null; }
  function tagD(c, tag, L) {
    if (tag === 'cold') return -8 - Math.floor(R(L) * 4);
    var base = c.likes.indexOf(tag) >= 0 ? 8 : tag === c.hates ? -8 : 3;
    return base + Math.floor(R(L) * 4) - 1;
  }
  function bump(r, d) { var c0 = r.chem; if (d > 0 && r.chem > 80) d *= 0.6; r.chem = clamp(r.chem + d, r.f.married ? 5 : 0, 100); return r.chem - c0; }
  function restep(L, r) { r.step = r.f.married ? 'married' : r.f.engaged ? 'engaged' : L.main === r.id ? 'gf' : r.n >= 2 ? 'dating' : r.n ? 'talking' : 'match'; }

  // ------------------------------------------------------------------ answering her
  // extras on a choice: fx (Days effects), cost, set (flags), s (her storyline), sus, d (more or less love), and the
  // things a text can do: book a night, own up, lie, end it, come back
  function extra(st, id, x, out) {
    var L = ensure(st), r = L.rels[id], k; if (!x) return;
    var fx = {}; if (x.fx) for (k in x.fx) fx[k] = x.fx[k]; if (x.cost) fx.cash = (fx.cash || 0) - x.cost;
    if (fx.haters) fx.haters = Math.max(fx.haters, Math.round((+st.player.fans || 0) * 0.002));
    if (Object.keys(fx).length) out.fx = (out.fx || []).concat(Dy().apply(st, fx));
    if (r && x.set) { for (k in x.set) if (k === 'away') r.away = x.set.away; else if (k === 'pub') goPublic(st, id); else r.f[k] = x.set[k]; }
    if (r && x.s && x.arc && r.arc[x.arc]) r.arc[x.arc].s += x.s;
    var M = L.main && L.rels[L.main]; if (x.sus && M && L.main !== id) M.sus = clamp(M.sus + x.sus, 0, 100);
    if (r && x.d) out.d += bump(r, x.d);
    if (r && x.book) { var b = x.book, at = L.book.filter(function (q) { return q.n === b.n && q.w === b.w && q.id !== id; })[0]; addPlan(st, id, b.n, b.w, b.v, 1); if (at) out.clash = byId(st, at.id).first; }
    if (r && x.later) { r.next = offN(st) + 2; }
    if (r && x.calm) r.mad = 0;
    if (r && x.lie) { r.lied = 1; r.jeal = null; }
    if (r && x.own) { r.jeal = null; r.lied = 0; r.f.open = 1; r.sus = 0; }
    if (r && x.caught) { r.f.caught = 1; r.ch.caught = 0; r.next = Math.min(r.next, offN(st) + 1); }
    if (x.leave && r) out.left = leave(st, id, x.leave === 1 ? 'her' : x.leave);
    if (x.back) { comeBack(st, id); out.back = 1; }
    if (x.nope) { delete L.exq[id]; delete L.un[id]; if (L.ex[id]) L.ex[id].shut = 1; }
    if (x.pickMe && r) { r.f.open = 1; r.chem = Math.max(r.chem, 60); r.askN = 0; r.ult = 2; r.next = offN(st) + 1; }
  }
  function reply(st, id, i) {
    var L = ensure(st), r = L.rels[id], q = r ? r.q : L.exq[id]; if (!q || !q.o[i]) return null;
    var o = q.o[i], c = byId(st, id), out = { d: 0, fx: [] };
    if (o.x && o.x.cost && (st.player.cash || 0) < o.x.cost) return { err: 'You can\'t afford that.' };
    push(st, id, 'm', o.t);
    if (r) { r.q = null; r.tx = realN(st); r.txl = offN(st); if (o.g && o.g !== 'none') out.d += bump(r, tagD(c, o.g, L) * 0.55); }
    o.a.forEach(function (t) { push(st, id, 'h', q.p ? t : voice(c.pk, t)); });
    extra(st, id, o.x, out);
    delete L.un[id];
    out.tag = o.g;
    return out;
  }
  // you text first: one a day each. How she takes it depends on who she is
  var HEY = {
    flirt: { l: 'Flirt', tag: 'bold', em: '😏', t: ['I had a dream about you. It was mostly you being better looking than me.', 'I keep checking my phone and it keeps not being you.', 'You owe me sleep. I was up thinking about you.', 'Whoever invented you was showing off.'] },
    care: { l: 'Check on her', tag: 'sweet', em: '🤍', t: ['How\'s today really going? Not the short version.', 'You were on my mind. That\'s the whole text.', 'Did anybody ask how you\'re doing today? I\'m asking.', 'Proud of you. I don\'t say it enough.'] },
    joke: { l: 'Make her laugh', tag: 'funny', em: '😂', t: ['I just held the door for a man who was a full parking lot away. We both suffered.', 'Coach drew a play today and it looked like a duck. We ran the duck. It worked.', 'I called the ref "mom" by accident. In front of everyone.', 'My knee predicted rain. I\'m that old now.'] },
    pic: { l: 'Send a pic', tag: 'flashy', em: '📸', t: ['📸 (you, post-practice, great lighting)', '📸 (you in the tunnel fit)', '📸 (you, pretending not to pose)'] }
  };
  function hey(st, id, k) {
    var L = ensure(st), r = L.rels[id], H = HEY[k]; if (!r || !H) return null;
    if (r.q) return { err: 'She\'s waiting for an answer first.' };
    if (r.tx === realN(st)) return { err: 'You already texted today. Don\'t be weird about it.' };
    var c = byId(st, id), P = persona(c), hate = c.hates === H.tag;
    r.tx = realN(st); r.txl = offN(st); push(st, id, 'm', fresh(L, 'hey:' + k + ':', H.t));
    if (r.mad) { herText(st, id, ['...', 'I\'m not ready to be normal with you yet.']); return { d: Math.round(bump(r, 1)) }; }
    herText(st, id, rx(st, id, k), null, 1);
    if (k === 'pic' && !hate) push(st, id, 'h', '', { p: r.n >= 2 && R(L) < 0.4 ? 1 : 2, pv: pick(L, c.fav) });
    return { d: Math.round(bump(r, hate ? -2 : c.likes.indexOf(H.tag) >= 0 ? 5 : 3)) };
  }
  function gifts(st, id) {
    var L = ensure(st), r = L.rels[id], c = byId(st, id), N = offN(st); if (!r) return [];
    return AR().GIFTS.map(function (g) {
      var known = !g.fact || r.know[g.fact], why = (st.player.cash || 0) < g.p ? 'Can\'t afford it' : r.gifts.n === N ? 'One gift a day' : g.once && r.gifts[g.k] != null ? 'She has it' : r.gifts[g.k] != null && N - r.gifts[g.k] < (g.cd || 2) ? 'Too soon' : null;
      return { k: g.k, em: g.em, p: g.p, why: why, n: g.k === 'flowers' ? (known ? c.facts.flower.charAt(0).toUpperCase() + c.facts.flower.slice(1) : 'Some flowers') : g.k === 'food' ? (known ? 'Late-night ' + c.facts.food : 'Late-night takeout') : g.n, hint: g.fact ? (known ? 'Her favorite' : 'You don\'t know her favorite') : '' };
    });
  }
  function gift(st, id, k) {
    var L = ensure(st), r = L.rels[id], g = AR().GIFTS.filter(function (x) { return x.k === k; })[0], v = gifts(st, id).filter(function (x) { return x.k === k; })[0]; if (!r || !g || !v) return null;
    if (v.why) return { err: v.why };
    var c = byId(st, id), d = g.d, known = !g.fact || r.know[g.fact];
    st.player.cash -= g.p; r.gifts.n = offN(st); r.gifts[k] = offN(st);
    if (g.fact) d = known ? d + 4 : 2;
    if (g.tag && c.hates === g.tag) d = -1; else if (g.tag && c.likes.indexOf(g.tag) >= 0) d += 3;
    if (r.bd === offN(st)) { d += 5; r.bdDone = 1; }
    push(st, id, 's', 'You sent ' + (g.k === 'jersey' ? 'your game-worn jersey' : g.k === 'letter' ? 'a handwritten letter' : g.k === 'chain' ? 'a necklace' : g.k === 'bag' ? 'the bag' : v.n.toLowerCase()) + ' ' + g.em);
    if (d < 0) herText(st, id, 'It\'s beautiful. It\'s also a lot. You know you don\'t have to buy me, right?');
    else herText(st, id, fresh(L, 'gift:' + c.pk + ':', persona(c).rx.gift), null, 1);
    if (g.fact && !known) herText(st, id, g.fact === 'flower' ? 'For next time, it\'s ' + c.facts.flower + '. Those are my favorite.' : 'For next time? ' + c.facts.food.charAt(0).toUpperCase() + c.facts.food.slice(1) + '.'), r.know[g.fact] = 1;
    if (g.k === 'jersey') push(st, id, 'h', '', { p: 1, pj: 1 });
    var M = L.main && L.main !== id && L.rels[L.main]; if (M && g.p >= 5000) M.sus = clamp(M.sus + 8, 0, 100);   // the card statement
    if (r.mad && d >= 5) r.mad = 0;
    return { d: Math.round(bump(r, d)) };
  }

  // ------------------------------------------------------------------ the date book
  function addPlan(st, id, n, w, v, hers) {
    var L = ensure(st), V = G() && G().VENUES;
    L.book = L.book.filter(function (b) { return b.id !== id; });
    var b = { id: id, n: n, w: w, v: v || null, vn: v ? placeName(v) : null }; if (hers) b.hers = 1; L.book.push(b); void V;
    var r = L.rels[id]; if (r) { r.next = Math.max(r.next, n); r.neg = 0; }
    return b;
  }
  function placeName(v) { return (HR.Places && HR.Places.name && HR.Places.name(v)) || (G() && G().VENUES && G().VENUES[v] && G().VENUES[v].name) || v; }
  // the place in the middle of a sentence: "take me to {place}"
  var SAY = { rooftop: 'the rooftop', sushi: 'the sushi counter', paris: 'Paris', gala: 'the gala', bowling: 'the bowling alley', arcade: 'the arcade', beach: 'the beach', gallery: 'the gallery', museum: 'the museum', cafe: 'the corner café', couch: 'movie night', court: 'the empty gym', track: 'the track', yacht: 'the yacht', club: 'the club', drive: 'the lookout', fair: 'the fair', family: 'my parents\' house', courtside: 'the game' };
  function placeSay(v, hers) { return v === 'home' ? (hers ? 'your place' : 'my place') : v === 'kitchen' ? (hers ? 'my kitchen' : 'your kitchen') : SAY[v] || placeName(v); }
  function sentence(t) { return t.replace(/(^|[.!?]\s+)([a-z])/g, function (a, p, c) { return p + c.toUpperCase(); }); }
  function plans(st) { var L = ensure(st), N = offN(st), c = {}; L.book.forEach(function (b) { var k = b.n + b.w; c[k] = (c[k] || 0) + 1; }); return L.book.filter(function (b) { return b.n >= N && L.rels[b.id]; }).sort(function (a, b) { return a.n - b.n || (a.w === 'day' ? -1 : 1); }).map(function (b) { return { id: b.id, c: byId(st, b.id), n: b.n, w: b.w, v: b.v, vn: b.vn, today: b.n === N && isNight(st), day: dayLabel(st, b.n), clash: c[b.n + b.w] > 1 }; }); }
  // ask her out for a later off day. She might be busy; she might be mad
  function invite(st, id, n, w, v) {
    var L = ensure(st), r = L.rels[id]; if (!r) return null;
    var c = byId(st, id), P = persona(c);
    push(st, id, 'm', sentence(fill(pick(L, ['You free {day}? {place}?', '{day}. Me, you, {place}.', '{place} on {day}? Say yes.', 'I\'ve got {day} open. I was thinking {place}. And you.']), { day: nightName(st, n), place: placeSay(v) })));
    if (r.away) { herText(st, id, 'I\'m still out of town. Call me instead?'); return { no: 1 }; }
    if (r.mad && R(L) < 0.5) { herText(st, id, 'I don\'t know. I\'m still upset. Ask me later.'); return { no: 1 }; }
    if (r.busy !== n && hash(L.seed + id + n) % 100 < 14) { r.busy = n; herText(st, id, rx(st, id, 'busy'), null, 1); return { no: 1 }; }
    herText(st, id, rx(st, id, 'yes'), null, 1); addPlan(st, id, n, w, v); bump(r, 2);
    return { ok: 1 };
  }
  function cancelPlan(st, id) {
    var L = ensure(st), r = L.rels[id], b = L.book.filter(function (x) { return x.id === id; })[0]; if (!b) return null;
    L.book = L.book.filter(function (x) { return x !== b; });
    if (!r) return null;
    var same = b.n <= offN(st), P = persona(byId(st, id));
    push(st, id, 'm', same ? 'I\'m so sorry, I have to cancel today.' : 'Something came up for ' + dayName(st, b.n) + '. Can we move it?');
    herText(st, id, P.cancel, null, 1); r.next = offN(st) + 1; r.canc = (r.canc || 0) + 1;
    return { d: Math.round(bump(r, same ? -6 - P.jl * 4 : -2 - Math.min(4, r.canc))) };
  }

  // ------------------------------------------------------------------ jealousy, and getting caught
  // you were out with `id` tonight: who else hears about it? how: 'pub' (hand in hand, posted), 'seen' (a public place), 'home'
  function seenWith(st, id, how) {
    var L = ensure(st), c = byId(st, id), out = [];
    ids(L).forEach(function (oid) {
      if (oid === id) return;
      var o = L.rels[oid], oc = byId(st, oid), P = persona(oc), p = how === 'pub' ? 0.95 : how === 'home' ? 0.05 : 0.16 + c.fame * 0.0025;
      if (o.f.openrel) return;
      if (L.main === oid) {
        var hit = chance(L, p); o.sus = clamp(o.sus + (hit ? 48 + P.jl * 22 : how === 'home' ? 4 : 9), 0, 100);
        if (hit) { o.who = id; out.push(oid); }
      } else if (!o.f.side && !o.jeal && o.n >= 1 && o.chem >= 30 && offN(st) - (o.jn == null ? -99 : o.jn) >= 4 && chance(L, p * (0.45 + P.jl * 0.6) * (o.f.open ? 0.5 : 1))) { o.jeal = id; out.push(oid); }
    });
    return out;
  }
  function goPublic(st, id) {
    var L = ensure(st), r = L.rels[id];
    if (L.main && L.main !== id && L.rels[L.main]) { var M = L.rels[L.main]; M.sus = 100; M.who = id; r.f.scandal = 1; return; }
    r.f.pub = 1;
  }
  // the one you kept finds out you have a girlfriend: some of them are fine with it, most of them aren't
  function findsOut(st, id) {
    var L = ensure(st), r = L.rels[id]; if (!r || !L.main || L.main === id) return null;
    var c = byId(st, id), P = persona(c); r.f.dark = 0;
    herText(st, id, P.secret, { other: byId(st, L.main).first }, 1);
    if (P.side || (r.chem >= 78 && chance(L, 0.35))) { r.f.side = 1; bump(r, P.side ? -4 : -14); return 'stays'; }
    leave(st, id, 'side', 1); return 'leaves';
  }

  // ------------------------------------------------------------------ endings
  function gone(st, id, why) {
    var L = ensure(st), r = L.rels[id]; if (!r) return;
    L.ex[id] = { n: offN(st), why: why, chem: Math.round(r.chem), d: r.n, f: r.f.pub ? 1 : 0, sv: { n: r.n, know: r.know, used: r.used, arc: r.arc, bd: r.bd } };
    L.hist.unshift({ id: id, n: r.n, s: st.season, why: why }); if (L.hist.length > 40) L.hist.length = 40;
    delete L.rels[id]; delete L.exq[id]; L.book = L.book.filter(function (b) { return b.id !== id; }); if (L.with === id) L.with = null;
    if (L.main === id) { L.main = null; ids(L).forEach(function (o) { L.rels[o].f.side = 0; L.rels[o].f.dark = 0; }); }
  }
  // it's over. why: 'you' (cut her off), 'ghost', 'her' (she'd had enough), 'side' (she won't be a secret), 'cheat'
  function breakUp(st, id, why, quiet) {
    var L = ensure(st); if (typeof id !== 'string' || !L.rels[id]) { why = id || why; id = top(st); }   // the old call was breakUp(st, why)
    var r = L.rels[id]; if (!r) return null; why = why || 'you';
    var c = byId(st, id), P = persona(c), PL = st.player, nm = { me: PL.name, her: c.name, mh: handleOf(PL.name) }, posts = [], was = L.main === id, pub = r.f.pub;
    if (why === 'you') { push(st, id, 'm', pick(L, ['I don\'t want to waste your time. I think we should stop here.', 'You deserve a straight answer. This isn\'t working for me.', 'I think this is where it ends for us. I\'m sorry.'])); herText(st, id, P.cut, null, 1); }
    else if (why === 'her' && !quiet) herText(st, id, P.out, null, 1);
    else if (why === 'cheat' && !quiet) herText(st, id, ['Don\'t call. Don\'t send flowers.'].concat(P.out.slice(-1)), null, 1);
    push(st, id, 's', why === 'you' ? 'You ended it.' : why === 'ghost' ? 'You stopped answering.' : c.first + ' ended it.');
    delete L.un[id];
    if (pub || was) {
      if (why === 'cheat') posts.push({ a: 'tea', c: 'rum', t: fill('💔 {her} and {me} are OVER, and sources say there was somebody else. Several somebodies. 👀', nm), k: 'rumor', ab: ['me'], mag: 2.2 });
      else if (pub) posts.push({ a: 'tea', c: 'rum', t: fill(why === 'her' ? '💔 {her} and {me} are DONE. She unfollowed him at 3 AM. Sources say she ended it.' : '💔 {me} and {her} have split. Sources close to the couple say it was his call.', nm), k: 'rumor', ab: ['me'], mag: 1.8 });
      if (pub) posts.push({ a: 'c:' + c.id, c: 'news', t: why === 'cheat' ? pick(L, ['he fumbled. anyway 💅', 'imagine having all of this and still losing the ball', 'I hope the group chat was worth it 🤍']) : pick(L, ['new chapter. 🕊️', 'protect your peace.', 'some things just run their course. grateful for all of it.']), k: 'fan' });
    }
    if (posts.length) Dy().twPost(st, 'split:' + id + ':' + r.n, posts);
    var half = 0; if (r.f.married) { half = Math.round((PL.cash || 0) * (why === 'cheat' ? 0.3 : 0.15)); PL.cash = (PL.cash || 0) - half; }
    if (why === 'cheat') { try { Dy().apply(st, { haters: Math.max(80, Math.round((+PL.fans || 0) * 0.006)), image: pub ? -2 : 0 }); } catch (e) { warn(e); } }
    gone(st, id, why);
    return { name: c.name, first: c.first, half: half };
  }
  function leave(st, id, why, quiet) { var c = byId(st, id); breakUp(st, id, why, quiet); return { id: id, name: c.name, first: c.first, why: why }; }
  function comeBack(st, id) {
    var L = ensure(st), x = L.ex[id]; if (!x) return; delete L.ex[id]; delete L.exq[id];
    var r = L.rels[id] = newRel(st, 42); r.id = id; r.ret = 1;
    if (x.sv) { r.n = x.sv.n; r.know = x.sv.know || {}; r.used = x.sv.used || {}; r.arc = x.sv.arc || {}; r.bd = Math.max(offN(st) + 3, x.sv.bd || 0); }
    var M = L.main && L.rels[L.main]; if (M) r.f[M.f.pub ? 'side' : 'dark'] = 1;
    r.askN = offN(st) + 2; r.next = offN(st) + 1; restep(L, r);
  }

  // ------------------------------------------------------------------ making it official (the end of The Talk, lovedates.js)
  // o: { post: tell the world, keep: { id: true } } everybody not kept is cut off, properly, by you
  function official(st, id) { var L = ensure(st), r = L.rels[id]; L.main = id; r.f.gf = 1; r.f.side = 0; r.f.dark = 0; r.sus = 0; r.ult = 0; r.jeal = null; restep(L, r); return ids(L).filter(function (x) { return x !== id; }).map(function (x) { return view(st, x); }); }
  function decide(st, o) {
    var L = ensure(st), id = L.main, r = L.rels[id], out = { cut: [], kept: [], left: [] }; if (!r) return out; o = o || {};
    var c = byId(st, id), nm = { me: st.player.name, her: c.name, mh: handleOf(st.player.name) };
    ids(L).forEach(function (x) {
      if (x === id) return; var xc = byId(st, x), xr = L.rels[x];
      if (!(o.keep && o.keep[x])) { breakUp(st, x, 'you'); out.cut.push(xc.first); return; }
      if (o.post) { if (findsOut(st, x) === 'stays') out.kept.push(xc.first); else out.left.push(xc.first); }
      else { xr.f.dark = 1; out.kept.push(xc.first); }
    });
    if (o.post) {
      r.f.pub = 1;
      Dy().twPost(st, 'off:' + id + ':' + r.n, [{ a: 'c:' + id, c: 'news', t: fill(OFFICIAL[c.pk] || 'it\'s official 🤍 @{mh}', nm), k: 'fan', ab: ['me'], img: { m: 'ext', x: 'date', v: r.lv || 'rooftop', c: id }, mag: 2 },
        { a: 'tea', c: 'rum', t: fill('IT\'S OFFICIAL: {her} just posted {me}. The internet is not okay. 💕', nm), k: 'rumor', ab: ['me'], mag: 1.6 }]);
    } else r.f.quiet = 1;
    return out;
  }
  var OFFICIAL = { sunny: 'I HAVE A BOYFRIEND!!! he\'s so tall!!! @{mh} 🌞🌞', dry: 'this is him. he\'s fine. @{mh}', diva: 'You may congratulate me. @{mh}', poet: 'I wrote this down so I\'d remember the exact day. @{mh} 🤍', boss: 'Acquisition complete. @{mh}', wild: 'he said yes to the boat so I said yes to him 🛥️ @{mh}', shy: 'um. hi. this is him 🤍', tease: 'He begged. (He did not beg. I begged.) @{mh} 😏', guarded: 'One photo. That\'s all you get. 🤍', mama: 'He cleaned his plate. I\'m keeping him. @{mh}', nerd: 'Results are in. Statistically significant. @{mh} 🤓', hoop: 'Signed a long-term deal. No trade clause. @{mh} 🏀' };
  // tell the world later on
  function announce(st) { var L = ensure(st), r = L.main && L.rels[L.main]; if (!r || r.f.pub) return null; var keep = {}; ids(L).forEach(function (x) { keep[x] = 1; }); r.f.quiet = 0; return decide(st, { post: 1, keep: keep }); }
  // leave your girlfriend for one of the others
  function switchTo(st, id) { var L = ensure(st), r = L.rels[id], old = L.main; if (!r || !old || old === id) return null; var o = breakUp(st, old, 'you'); r.askN = 0; r.ult = 2; r.chem = clamp(r.chem + 6, 0, 100); return o; }

  // ------------------------------------------------------------------ the morning of an off day: who texts you
  function rollover(st) {
    var L = ensure(st); if (L.sn === st.season) return; L.sn = st.season; L.book = [];
    var N = offN(st);
    ids(L).forEach(function (id) {
      var r = L.rels[id], c = byId(st, id); if (!c) { delete L.rels[id]; return; }
      if (r.n === 0) { gone(st, id, 'old'); return; }
      r.q = null; r.mad = 0; r.neg = 0; r.jeal = null; r.away = 0; r.str = Math.max(0, r.str - 1); r.sus = Math.round(r.sus * 0.5); r.next = N + 1; r.lastN = N; if (r.f.preg) r.due = Math.min(r.due == null ? N + 1 : r.due, N + 1);
      if (L.main !== id) r.chem = Math.max(20, r.chem - 10); else if (!r.f.married) r.chem = Math.max(40, r.chem - 4);
      push(st, id, 's', 'A summer went by.');
      herText(st, id, L.main === id ? pick(L, ['New season. I missed you having an actual schedule.', 'Okay. Season\'s starting. I bought new earplugs for the arena.']) : pick(L, ['You survived the summer. Do I get to see you now?', 'New season, same you? Let\'s find out.']));
    });
    Object.keys(L.th).forEach(function (id) { if (!L.rels[id] && !L.exq[id]) { if (L.ex[id] && N - L.ex[id].n < 30) { if (L.th[id].length > 10) L.th[id] = L.th[id].slice(-10); } else delete L.th[id]; } });
    L.used = {};
  }
  var MADQ = [['I messed up. No excuse. I\'m sorry', 'humble', null, { d: 5, calm: 1 }], ['Let me make it up to you. Tomorrow. Anywhere', 'sweet', null, { d: 3, calm: 1, later: 1 }], ['I had a lot going on', 'cold', ['So did I.']]];
  function booked(L, n, w) { return L.book.filter(function (b) { return b.n === n && b.w === w; })[0]; }
  function seesOther(L, r) { return r.jeal && L.rels[r.jeal] ? r.jeal : null; }
  var JEAL2 = [['{other} again?', 'I\'m not going to make a thing of it. I\'m making a small thing of it.'], ['You two looked cozy. You and {other}.', 'I zoomed in. I wish I hadn\'t.'], ['So how was dinner with {other}?', 'Don\'t look surprised. The whole city was there.'], ['I keep telling myself I\'m fine with this.', 'Then I see you with {other} and I\'m not.'], ['Someone sent me a video of you and {other}.', 'You held the door for her. You never hold the door.'], ['Is {other} funnier than me?', 'You don\'t have to answer that. Actually, answer it.'], ['I had a dream you were with {other}.', 'Then I opened my phone and it wasn\'t a dream.']];
  var STOOD2 = [['I\'m not even surprised this time.', 'I brought a book.'], ['Again. You did it again.', 'I told the waiter you were stuck in traffic. He gave me a look. He remembers me from last time.'], ['I sat in the car for a while so I wouldn\'t be the first one there.', 'I didn\'t need to worry about that.'], ['The table next to me asked if I wanted to join them.', 'I said yes. They were lovely. They showed up.']];
  function incoming(st, L, r, c) {   // returns how loud it was: 2 needs an answer, 1 just a text, 0 nothing
    var N = offN(st), P = persona(c), id = r.id, mine = L.main === id, D = Dy().ensure(st), A = AR();
    if (r.q) return 0;
    if (L.fresh === id) { L.fresh = null; }
    // 1. she's angry
    if (r.mad === 1) { r.mad = 2; }
    // 2. she's worked it out
    if (mine && (r.sus >= 60 || r.findr) && !r.f.caught) {
      var who = r.who && byId(st, r.who) ? byId(st, r.who).first : null;
      if (r.findr && !(r.sus >= 60)) {
        r.findr = 0; herText(st, id, ['My friend just sent me a screenshot.', 'It\'s your Findr profile. It says "active today."']);
        ask(st, id, 'findr', [['It\'s old. I\'m deleting it right now', 'sweet', ['Okay. Send me a video of you deleting it.', 'Thank you.'], { lie: 1, sus: 0, d: 2 }], ['You\'re right. I was on it. I\'m sorry', 'deep', ['...', 'I hate that. But you told me the truth.'], { d: -6, own: 1 }], ['Tell your friend to mind her business', 'cold', ['She IS minding her business. Her business is me.'], { d: -6 }]]);
        r.sus = clamp(r.sus + 15, 0, 100); return 2;
      }
      r.f.caught = 1; r.ch.caught = 0; r.cn = N; r.next = N + 1;
      if (who) herText(st, id, P.jeal.m, { other: who }, 1); else herText(st, id, ['I\'m not stupid, you know.', 'You keep turning your phone over.']);
      herText(st, id, 'We need to talk. Not over text.');
      ask(st, id, 'caught', [['I\'ll come over. I\'ll tell you everything', 'deep', ['Okay.'], { d: 2 }], ['It\'s not what you think', 'cold', P.jeal.l, { lie: 1, d: -4 }], ['Can we do this later?', 'cold', P.jeal.d, { d: -6 }]], { other: who || 'her' }, 1);
      return 2;
    }
    // 3. somebody saw you with somebody
    var j = seesOther(L, r);
    if (j) {
      var oj = byId(st, j).first, again = r.lied; r.jeal = null; r.jn = N; r.jk = (r.jk || 0) + 1;
      if (r.jk === 1) herText(st, id, P.jeal.m, { other: oj }, 1); else herText(st, id, fresh(L, 'jl:', JEAL2), { other: oj });
      if (again) herText(st, id, 'And you already lied to me about this once.');
      ask(st, id, 'jeal', [['Yes. I\'m seeing her too. I should have told you', 'none', P.jeal.h, { own: 1, d: again ? -10 : -3 - P.jl * 4 }], ['She\'s just a friend', 'none', P.jeal.l, { lie: 1, d: again ? -16 : 0 }], ['Are we doing this right now?', 'none', P.jeal.d, { d: -6 - P.jl * 5 }]], { other: oj }, 1);
      return 2;
    }
    // 4. her or me
    if (!L.main && r.f.open && r.n >= 4 && r.chem >= 62 && !r.ult && ids(L).length > 1 && P.jl >= 0.35 && chance(L, 0.5)) {
      r.ult = 1; herText(st, id, rx(st, id, 'ult'), null, 1);
      ask(st, id, 'ult', [['You. It\'s you. Let me ask you properly', 'bold', ['Then take me out and ask me.'], { d: 5, pickMe: 1 }], ['I need a little more time', 'humble', ['How much is a little?', 'Okay. A little.'], { d: -6 }], ['I\'m not ready to pick', 'cold', ['Then I\'ll make it easy for you.'], { leave: 1 }]]);
      return 2;
    }
    // 5. it's her birthday
    if (r.bd === N) { push(st, id, 's', 'It\'s ' + c.first + '\'s birthday today 🎂'); }
    // 6. her storylines
    var a = arcText(st, L, r, c); if (a) return a;
    // 7. she wants to see you
    var pl = L.book.filter(function (b) { return b.id === id && b.n >= N; })[0];
    if (!pl && !r.away && !r.f.caught && r.next <= N + 1 && r.lastN !== N && r.n + (N - r.sinceN) >= 1) {
      if (L.tn === id) { herText(st, id, fresh(L, 'ask:' + c.pk + ':', P.ask), { day: 'tonight', place: placeSay(r.n ? pick(L, c.fav) : c.fav[0], 1) }, 1, 1); return 2; }   // v77 tonight's invite is hers
      var w = 'night', n = N + (booked(L, N + 1, 'night') && !chance(L, 0.35) ? 2 : 1), v = r.n === 0 ? c.fav[0] : pick(L, c.fav), dn = nightName(st, n), cl = booked(L, n, w);
      if (!r.n) r.fv = v;
      herText(st, id, fresh(L, 'ask:' + c.pk + ':', P.ask), { day: dn, place: placeSay(v, 1) }, 1, 1);
      ask(st, id, 'date', [['It\'s a date', 'none', [rx(st, id, 'yes')], { d: 3, book: { n: n, w: w, v: v } }], ['Can\'t that day. Soon, I promise', 'none', [voice(c.pk, pick(L, ['Soon. Okay. I\'ll hold you to it.', 'You\'d better.', 'You say that.', 'All right. Soon, then.']))], { d: -2, later: 1 }], ['I\'m really busy right now', 'cold', [voice(c.pk, pick(L, ['Right.', 'You always are.', 'Okay. Sorry I asked.']))]]], null, 1);
      if (cl && L.rels[cl.id]) r.q.o[0].w = 'You have a date with ' + byId(st, cl.id).first + ' then'; r.q.at = { n: n, w: w, v: v };
      return 2;
    }
    // 8. the two of you, or the two of you in secret
    if (mine && r.n >= 4 && chance(L, 0.45)) { var g = pickNew(L, r, 'g', TX().GF, function (x) { return !(x.k === 'tour' && r.away); }); if (g) { herText(st, id, g.m); ask(st, id, 'gf', g.r); return 2; } }
    if (r.f.side && L.main && r.n >= 1 && chance(L, 0.5)) { var s = pickNew(L, r, 's', TX().SIDE); if (s) { herText(st, id, s.m); ask(st, id, 'side', s.r); return 2; } }
    // 9. just talking
    if (chance(L, 0.75)) {
      var ch = P.chat.filter(function (x, i) { return !r.used['c' + i] && (x.s !== 'g' || mine); });
      if (ch.length && r.n >= 1 && chance(L, 0.6)) { var x = ch[Math.floor(R(L) * ch.length)]; r.used['c' + P.chat.indexOf(x)] = 1; herText(st, id, x.m, null, 1); ask(st, id, 'chat', x.r, null, 1); return 2; }
      var un = Object.keys(A.TELL).filter(function (k) { return !r.know[k]; });
      if (un.length && chance(L, 0.7)) {
        var k = un[Math.floor(R(L) * un.length)]; r.know[k] = 1;
        herText(st, id, pick(L, A.TELL[k]), { x: k === 'pet' ? c.facts.pet : c.facts[k], y: c.facts.petKind });
        if (k === 'pet' || chance(L, 0.3)) push(st, id, 'h', '', { p: 2, pv: 'home' });
        return 1;
      }
      if (D.last && !D.last.sat && D.last.us != null && r.n >= 1) { var w2 = D.last.us > D.last.them, ln = (w2 ? P.win : P.loss).filter(function (t) { return t.indexOf('{pts}') < 0 || (D.last.pts || 0) >= 18; }); herText(st, id, pick(L, ln), { pts: D.last.pts }, 1); return 1; }
      if (r.n >= 2 && chance(L, 0.5)) { push(st, id, 'h', '', { p: chance(L, 0.5) ? 1 : 2, pv: pick(L, c.fav) }); herText(st, id, pick(L, ['Thinking of you.', 'Wish you were here.', 'Does this go with your shoes?'])); return 1; }
    }
    return 0;
  }
  // something from a list this woman hasn't sent you, and nobody else has this season
  function pickNew(L, r, pre, arr, ok) { var a = arr.filter(function (x) { return !r.used[pre + x.k] && !L.used[pre + x.k] && (!ok || ok(x)); }); if (!a.length) return null; var x = a[Math.floor(R(L) * a.length)]; r.used[pre + x.k] = 1; L.used[pre + x.k] = 1; return x; }

  // ------------------------------------------------------------------ her storylines
  // arc.j starts once you've been out twice, arc.p once she trusts you. A beat is either texts (here) or a date (lovedates.js)
  // two women never tell you the same story: if hers is already somebody else's, she has another one
  function arcOf(c, w, r) { return AR().A[(r && r.arc[w] && r.arc[w].k) || (w === 'j' ? c.aj : c.ap)]; }
  function arcKey(st, r, w) {
    var L = ensure(st), A = AR(), c = byId(st, r.id), u = L.arcs || (L.arcs = {}), want = w === 'j' ? c.aj : c.ap, N = offN(st);
    var fits = function (k) { var a = A.A[k], o = a.on; if (r.arc.j && r.arc.j.k === k || r.arc.p && r.arc.p.k === k) return false; if (a.mom && (c.kids === 'no' || c.age < 26)) return false; return w === 'j' ? (o ? (o.job ? o.job.indexOf(c.job) >= 0 : o.arc === c.arc) : false) : !!a.per; };
    var a = [want].concat(A.KEYS.filter(function (k) { return k !== want && fits(k); }), w === 'j' ? A.KEYS.filter(function (k) { return A.A[k].per && !A.A[k].mom && k !== c.ap; }) : []);
    var free = a.filter(function (k) { return u[k] == null; }), k = free[0] || a.sort(function (x, y) { return u[x] - u[y]; })[0];
    if (!free.length && N - u[k] < 12) return null;   // everybody's in the middle of theirs: hers can wait
    u[k] = N; return k;
  }
  function arcTick(st, r) {
    var N = offN(st), k;
    if (r.n >= 2 && !r.arc.j) { k = arcKey(st, r, 'j'); if (k) r.arc.j = { k: k, i: 0, s: 0, nx: N }; }
    if (r.n >= 4 && r.chem >= 45 && !r.arc.p) { k = arcKey(st, r, 'p'); if (k) r.arc.p = { k: k, i: 0, s: 0, nx: N + 1 }; }
  }
  function arcText(st, L, r, c) {
    arcTick(st, r); var N = offN(st);
    for (var k = 0; k < 2; k++) {
      var w = 'jp'[k], a = r.arc[w]; if (!a || a.end || a.nx > N) continue;
      var X = arcOf(c, w, r), b = X.b[a.i];
      if (!b) { arcEnd(st, L, r, c, w); return 1; }
      if (b.x !== 't') continue;
      a.i++; a.nx = N + 2;
      herText(st, r.id, b.m); ask(st, r.id, 'arc', b.r.map(function (o) { var x = Object.assign({}, o[3] || {}); if (x.s) x.arc = w; return [o[0], o[1], o[2], x]; }));
      return 2;
    }
    return 0;
  }
  function arcEnd(st, L, r, c, w) {
    var a = r.arc[w], X = arcOf(c, w, r), won = a.s >= 2, E = won ? X.win : X.lose, nm = { me: st.player.name, her: c.name, mh: handleOf(st.player.name) };
    a.end = won ? 'w' : 'l'; a.i = 3;
    herText(st, r.id, E.m); push(st, r.id, 's', (won ? '★ ' : '') + X.n + ': ' + (won ? 'you were there for it.' : 'it didn\'t work out.'));
    bump(r, won ? 12 : -9); if (E.fx && L.main === r.id) Dy().apply(st, E.fx);
    var tw = (E.tw || []).map(function (t) { var hers = !/\{her\}|Sources|Critics|Fans are|The |Three|Ouch|Whatever|People are|Everybody|After a|Another final|A 14|"I\'m fine"/.test(t); return hers ? { a: 'c:' + c.id, c: 'news', t: fill(t, nm), k: 'fan', mag: 1.4 } : { a: 'starwatch', c: 'rum', t: fill(t, nm), k: 'rumor', mag: 1.4 }; });
    if (tw.length) Dy().twPost(st, 'arc:' + c.id + ':' + w, tw);
    if (won && c.fame < 97) L.up = (L.up || 0) + 1;
  }

  // whose night it is: the one you have a date with, or the one who has waited longest (your girlfriend first)
  function tonight(st) {
    var L = ensure(st), N = offN(st), b = L.book.filter(function (x) { return x.n === N && L.rels[x.id]; })[0]; if (b) return b.id;
    var a = ids(L).filter(function (id) { var r = L.rels[id]; return byId(st, id) && !r.away && r.mad !== 1; });
    a.sort(function (x, y) { var X = L.rels[x], Y = L.rels[y]; return (Y.f.caught ? 9 : 0) - (X.f.caught ? 9 : 0) || (X.next - (L.main === x ? 2.5 : 0)) - (Y.next - (L.main === y ? 2.5 : 0)) || Y.chem - X.chem; });
    return a[0] || null;
  }
  // the off day's one invite, when it's a date night (HR.Days asks): { id, name, plan } or null
  function nightOf(st) {
    var L = ensure(st); if (!isNight(st)) return null;
    var id = L.tn && L.rels[L.tn] ? L.tn : tonight(st), c = id && byId(st, id); if (!c) return null;
    return { id: id, first: c.first, name: c.name, c: c, plan: L.book.filter(function (b) { return b.id === id && b.n === offN(st); })[0] || null };
  }
  function onDay(st) {
    var L = ensure(st); rollover(st); refresh(st); L.with = null; L.tn = tonight(st);
    var N = offN(st), order = ids(L).sort(function (a, b) { return (L.main === b ? 200 : 0) + L.rels[b].chem - (L.main === a ? 200 : 0) - L.rels[a].chem; });
    // rotate the ones who aren't your girlfriend, so the quiet ones get a turn
    var loud = 0, soft = 0, today = L.book.filter(function (b) { return b.n === N; });
    order.forEach(function (id) {
      var r = L.rels[id]; if (!r) return; var c = byId(st, id); if (!c) { delete L.rels[id]; return; }
      r.dt = 0;
      if (r.f.preg && r.due != null && N >= r.due) r.born = 1;
      if (r.away > 0) { r.away--; if (!r.away) herText(st, id, 'I\'m home. I\'m HOME. When do I see you?'); r.next = N + 1; }
      if (r.bd < N) r.bd = N + 22 + Math.floor(R(L) * 4);
      // left on read
      if (r.q && N - r.q.n >= 2) { var k = r.q.k; r.q = null; push(st, id, 's', 'You left her on read.'); bump(r, k === 'arc' ? -9 : k === 'open' ? -8 : -4); if (k === 'caught') { r.cn = r.cn || N; } }
      var pl = today.filter(function (b) { return b.id === id; })[0];
      if (pl) { herText(st, id, fresh(L, 'wt:' + c.pk + ':', persona(c).wait), { place: pl.v ? placeSay(pl.v, 1) : 'wherever you want' }, 1, 1); return; }
      if (loud >= 4 || (loud + soft) >= 5) return;
      var x = incoming(st, L, r, c); if (x === 2) loud++; else if (x) soft++;
    });
    // an ex, late at night
    if (ids(L).length < MAXR && !Object.keys(L.exq).length && chance(L, 0.16)) {
      var E = Object.keys(L.ex).filter(function (id) { var x = L.ex[id]; return !x.shut && !x.tried && (x.d || 0) >= 2 && x.why !== 'cheat' && N - x.n >= 5 && N - x.n <= 60 && byId(st, id); });
      if (E.length) {
        var e = pick(L, E), ec = byId(st, e); L.ex[e].tried = 1; push(st, e, 's', 'It\'s been a while.');
        herText(st, e, persona(ec).back, null, 1);
        ask(st, e, 'ex', [['I\'ve been thinking about you too', 'sweet', ['Then take me out.'], { back: 1 }], ['I hope you\'re doing well. Take care', 'humble', ['You too. I mean it.'], { nope: 1 }], ['Leave it on read', 'cold', [], { nope: 1 }]]);
      }
    }
  }
  // the end of an off day: who you stood up, who's tired of waiting. Returns the lines for the morning
  function endDay(st, D) {
    var L = ensure(st), N = offN(st), notes = [], lost = null; void D;
    ids(L).forEach(function (id) {
      var r = L.rels[id]; if (!r) return; var c = byId(st, id), P = persona(c), mine = L.main === id;
      var pl = L.book.filter(function (b) { return b.id === id && b.n <= N; })[0];
      if (pl) {
        L.book = L.book.filter(function (b) { return b !== pl; });
        if (!r.dt) {   // you never came
          r.str++; r.mad = 1; bump(r, -11 - P.jl * 8); if ((r.st2 = (r.st2 || 0) + 1) === 1) herText(st, id, pick(L, P.stood), null, 1); else herText(st, id, fresh(L, 'st:', STOOD2));
          notes.push({ k: 'stood', id: id, t: 'You stood ' + c.first + ' up. She waited for you.' });
          if (r.str >= (mine ? 4 : P.pat <= 2 ? 2 : 3) || (!mine && r.chem <= 12)) { lost = leave(st, id, 'her'); notes.push({ k: 'split', id: id, t: c.name + ' is done with you.' }); return; }
          r.next = N + 2; ask(st, id, 'mad', MADQ.map(function (o) { return [o[0], o[1], o[2] || [rx(st, id, 'forg')], o[3]]; }), null, 0);
          return;
        }
      }
      if (r.bd === N && !r.dt && !r.bdDone && r.n >= 2) { bump(r, mine ? -14 : -8); herText(st, id, ['It was my birthday today.', 'I just wanted to see if you\'d remember.']); r.mad = 1; notes.push({ k: 'bday', id: id, t: 'You forgot ' + c.first + '\'s birthday.' }); }
      r.bdDone = 0;
      if (r.f.caught && r.cn != null && N - r.cn >= 3) { lost = leave(st, id, 'cheat'); notes.push({ k: 'split', id: id, t: c.name + ' got tired of waiting for the truth.' }); return; }
      if (r.dt) { r.neg = 0; return; }
      // nobody waits forever
      var dec = r.f.married ? 0.7 : r.f.engaged ? 1 : mine ? 1.5 : r.n === 0 ? 4 : 2; if (r.txl === N) dec = Math.max(0, dec - 2); if (r.away) dec = 0; bump(r, -dec);
      if (r.n === 0 && N - r.sinceN >= 5) { gone(st, id, 'old'); delete L.un[id]; notes.push({ k: 'unmatch', id: id, t: c.name + ' unmatched you. You never took her out.' }); return; }
      if (!r.away && N > r.next && !L.book.some(function (b) { return b.id === id; })) {
        r.neg = (r.neg || 0) + 1; r.next = N + Math.max(2, P.pat - 1 + (mine ? 1 : 0)); bump(r, -5 - P.jl * 3);
        if (r.neg >= 3 && !r.f.married) { lost = leave(st, id, 'her'); notes.push({ k: 'split', id: id, t: c.name + ' ended it. "You\'re never around."' }); return; }
        if (!r.q) herText(st, id, fresh(L, 'neg:' + c.pk + ':', P.neglect), null, 1);
      }
      if (!r.f.married && r.chem <= 8) { lost = leave(st, id, 'her'); notes.push({ k: 'split', id: id, t: c.name + ' ended it.' }); }
      else if (r.f.married && r.chem <= 6) { lost = leave(st, id, 'her'); notes.push({ k: 'split', id: id, t: c.name + ' filed for divorce.' }); }
    });
    L.book = L.book.filter(function (b) { return b.n > N && L.rels[b.id]; });
    if (!notes.length) return null;
    return { k: notes[0].k, t: notes.map(function (x) { return x.t; }).join(' '), list: notes, lost: lost };
  }
  // something you did at night reached her (Days: the club)
  function event(st, k) {
    var L = ensure(st), r = L.main && L.rels[L.main]; if (!r) return;
    if (k === 'club') { r.who = null; r.club = 1; r.sus = clamp(r.sus + 65, 0, 100); bump(r, -8); }
  }
  // you met someone (a gala, the club, a music video): she's at the top of your Findr deck with better odds
  function spark(st) {
    var L = ensure(st), all = cast(st).filter(function (c) { return !L.rels[c.id] && !L.ex[c.id] && !L.spark[c.id] && onApp(st, c); });
    if (!all.length) return null;
    var p = power(st), near = all.filter(function (c) { return Math.abs(c.fame - p) < 30; }), c = pick(L, near.length ? near : all);
    L.spark[c.id] = dayN(st) || 1; delete L.seen[c.id]; delete L.liked[c.id];
    return { id: c.id, name: c.name, job: c.job };
  }
  function pickSinger(st) {
    var L = ensure(st), all = cast(st).filter(function (c) { return c.arc === 'star' && !L.rels[c.id] && !L.ex[c.id] && onApp(st, c); });
    if (!all.length) return null; var c = pick(L, all);
    return { id: c.id, name: c.name, job: c.job, fol: c.fol };
  }
  function boost(st, id) { var L = ensure(st); if (L.rels[id]) { bump(L.rels[id], 8); return; } L.spark[id] = dayN(st) || 1; delete L.seen[id]; delete L.liked[id]; }
  // bring her to the game you go watch from courtside: a date, and everybody sees it
  function courtsideDate(st, id) {
    var L = ensure(st); id = id && L.rels[id] ? id : top(st); var r = L.rels[id]; if (!r) return null;
    var c = byId(st, id), d = tagD(c, 'bold', L) + 2;
    L.with = id; went(st, id, 'courtside'); bump(r, d); goPublic(st, id); seenWith(st, id, 'pub');
    var DD = Dy().ensure(st); DD.dateAtt = 1;
    return { d: d, name: c.first };
  }
  // the bookkeeping of having been out with her today
  function went(st, id, v) {
    var L = ensure(st), r = L.rels[id], c = byId(st, id), P = persona(c), N = offN(st), DD = Dy().ensure(st);
    r.n++; r.dt = 1; r.last = dayN(st); r.lastN = N; r.neg = 0; r.lv = v; r.next = N + P.pat + (r.f.married ? 2 : 0); r.str = Math.max(0, r.str - 0.34); if (r.bd === N) r.bdDone = 1;
    L.stat.d++; DD.dated = 1; DD.st.dates++; L.book = L.book.filter(function (b) { return !(b.id === id && b.n <= N); }); arcTick(st, r); restep(L, r);
  }

  var MEN = { rhett: 'Rhett Calloway', jaxon: 'Jaxon Reign', monarch: 'King Monarch', mateo: 'Mateo Sol', luca: 'Luca Ferraro', theo: 'Theo Ashgrove' };
  // ------------------------------------------------------------------ Tweeter: the celebrities post, the gossip accounts talk
  var CPOST = {
    star: ['new single friday. I\'m not okay about it 🎤', 'tour rehearsals day 3. my voice is gone. my spirit is not', 'studio till 5am. worth it', 'thank you for 1 billion streams. I\'m going to cry in the car'],
    screen: ['wrapped! 🎬 I will miss this cast so much', 'reading scripts in bed like a nerd', 'the trailer drops tomorrow. act surprised', 'red carpet look tonight. thoughts? (be nice)'],
    runway: ['fashion week survival kit: snacks, flats, therapy', 'new collection is live 🖤', 'walked 6 shows today. my feet have filed a complaint'],
    social: ['GRWM: date night edition 💄', 'the skincare drop sold out in 4 minutes. restocking friday 🫶', 'live in 10. bring questions. not about my love life'],
    athlete: ['5am session done. who else is up', 'new PR today 🏃‍♀️ we move', 'qualified!!! see you at the championships'],
    'Celebrity chef': ['my restaurant just got its second star. I\'m sitting on the kitchen floor', 'new menu tonight. pray for my line cooks', 'if you put pineapple on it I will find you'],
    'Bestselling novelist': ['chapter 22 done. 8 to go. send coffee', 'the book tour starts monday. come say hi 📚', 'my editor says "kill your darlings". I said no'],
    'Prima ballerina': ['opening night tonight 🩰', 'ten hours of rehearsal. my toes are a crime scene', 'swan lake, sold out. thank you 🦢'],
    'Tech founder': ['we just shipped. sleeping for a week', 'hiring engineers who aren\'t afraid of hard problems', 'board meeting in a hoodie. growth.']
  };
  var MPOST = { rhett: ['on set in the rain for 14 hours. the glamorous life', 'new movie trailer tomorrow 🎬'], jaxon: ['album done. I mean it this time', 'tonight\'s show was crazy. thank you'], monarch: ['THE KING IS BACK. album friday.', 'courtside tonight. somebody tell the refs'],
    mateo: ['gracias por todo. 20 sold-out nights 🌴', 'summer song is coming 🔥'], luca: ['P2 today. the car was flying 🏎️', 'quali tomorrow. sleep now'], theo: ['we just raised another round. back to work', 'my rocket company is hiring'] };
  var GOSSIP = {
    multi: ['{me} seen with a DIFFERENT woman tonight. That\'s three this month. We\'re making a chart 📊👀', 'Findr\'s busiest man in the Hardwood League? Sources say {me}. Sources say it\'s not close.', 'Somebody tell {her} to check {me}\'s other DMs 👀'],
    none: ['Who is the most eligible bachelor in the Hardwood League right now? We\'ll wait 👀', '{me} spotted alone at a steakhouse. Again. Ladies? 👀'],
    early: ['Blind item: which rookie point guard has been seen leaving a {job}\'s building at 1 AM? 👀', 'Somebody\'s been liking a lot of {her}\'s photos at 2 AM... 👀 @{mh}'],
    pub: ['{me} and {her} spotted at a farmers market. Matching hats. We\'re sick 🤢💕', 'Is {her} at the game tonight? Asking for {f} people.', 'Sources: {me} and {her} are already talking about moving in 🏡'],
    gf: ['{her} wearing {me}\'s jersey to brunch. Power couple behavior.', 'Sources say {me} has been ring shopping 💍👀', '{her} posted a photo from {me}\'s couch. We see the trophy case, ma\'am.'],
    engaged: ['Wedding planners are reportedly FIGHTING to plan {her} and {me}\'s wedding 💒', 'Spotted: {her} trying on wedding dresses. Allegedly. 👰'],
    married: ['{me} and {her} out for date night. Married and still disgustingly cute.', 'Is {her} PREGNANT? Fans think she\'s hiding something in her latest post 👀']
  };
  function tweetDay(st, D) {
    var L = ensure(st), P = st.player, id = top(st), r = id ? L.rels[id] : null, c = r ? byId(st, id) : null, all = cast(st).filter(function (x) { return onApp(st, x) || L.rels[x.id]; }), posts = [], k = offN(st), rr = rng(L.seed + k * 31), mine = L.main === id; void D;
    if (!all.length) return;
    // two celebrities post about their lives
    for (var i = 0; i < 2; i++) { var x = all[Math.floor(rr() * all.length)], pl = x.sure && rr() < 0.4 ? TX().SURE.post : CPOST[x.job] || CPOST[x.arc] || CPOST.star; posts.push({ a: 'c:' + x.id, c: 'news', t: pl[Math.floor(rr() * pl.length)], k: 'fan', mag: 0.8 }); }
    var mk = Object.keys(MPOST), m = mk[Math.floor(rr() * mk.length)];
    if (rr() < 0.5) posts.push({ a: m, c: 'news', t: MPOST[m][Math.floor(rr() * MPOST[m].length)], k: 'fan', mag: 0.8 });
    var nm = { me: P.name, mh: handleOf(P.name), her: c ? c.name : '', job: c ? c.job.toLowerCase() : '', f: c ? bigN(c.fol) : '' };
    var out = ids(L).filter(function (q) { return L.rels[q].f.pub; }).length;
    var tier = !r ? 'none' : r.f.married ? 'married' : r.f.engaged ? 'engaged' : out >= 2 || (!mine && ids(L).length >= 3) ? 'multi' : mine && r.f.pub ? 'gf' : r.f.pub ? 'pub' : 'early';
    if (rr() < (r ? 0.6 : 0.25)) posts.push({ a: rr() < 0.5 ? 'tea' : 'starwatch', c: 'rum', t: fill(GOSSIP[tier][Math.floor(rr() * GOSSIP[tier].length)], nm), k: 'rumor', ab: ['me'] });
    // her own posts about you once it's public
    if (r && mine && r.f.pub && rr() < 0.4) posts.push({ a: 'c:' + c.id, c: 'news', t: fill(r.f.married ? ['home 🤍', 'my husband made breakfast. it was cereal. I\'m proud of him'][Math.floor(rr() * 2)] : ['🤍', 'him. @{mh}', 'date night 🍷'][Math.floor(rr() * 3)], nm), k: 'fan', ab: ['me'], img: rr() < 0.6 ? { m: 'ext', x: 'date', v: c.fav[Math.floor(rr() * c.fav.length)], c: c.id } : null });
    Dy().twPost(st, 'cel:' + k, posts.filter(function (p) { if (!p.img) delete p.img; return true; }));
  }
  // after your game: she posts about it (once you're public)
  function afterGame(st, night) {
    var L = ensure(st), r = L.main && L.rels[L.main]; if (!r || !r.f.pub || !night || !night.my || night.my.sat) return;
    var c = byId(st, L.main); if (!c) return;
    var won = night.my.sa > night.my.sb, pts = night.my.line ? night.my.line.pts : 0, mh = handleOf(st.player.name), rr = rng(L.seed + (night.key ? hash(night.key) : 1));
    if (rr() > (pts >= 25 || !won ? 0.3 : 0.15)) return;   // v77 half as often
    var t = pts >= 30 ? ['THAT\'S MY MAN 🔥🔥 ' + pts + ' PIECE @' + mh, 'he really did that. ' + pts + ' points. I\'m screaming'] : won ? ['W 🤍 @' + mh, 'so proud of you', 'my favorite player 🏀🤍'] : ['proud of you always. next one 🤍', 'rough night. still my MVP'];
    Dy().twPost(st, 'her:' + (night.key || dayN(st)), [{ a: 'c:' + c.id, c: 'news', t: t[Math.floor(rr() * t.length)], k: 'fan', ab: ['me'] }]);
  }
  function acct(st, id) {
    var c = byId(st, id); if (!c) return null;
    return { id: 'c:' + id, name: c.name + (c.fame >= 80 ? ' ✨' : ''), handle: c.handle, tier: 'celeb', ver: c.fame >= 25 ? 'blue' : null, fol: c.fol, av: { k: 'celeb', id: id }, color: G().css(c.lk.tc),
      title: c.job.toUpperCase(), bio: c.job + ' · ' + c.from + '. ' + c.bio.split('. ')[0].replace(/\.$/, '') + '.' };
  }
  function dirIds(st) { var L = ensure(st); return cast(st).filter(function (c) { return onApp(st, c) || L.rels[c.id]; }).map(function (c) { return 'c:' + c.id; }); }
  // her face for Tweeter and the chats
  function avatar(st, id, mood) { var f = fig(st, id); return f ? HR.Fig.avatar(f, 72, mood) : null; }
  // her Findr photos: 0 her profile, 1 head to toe somewhere, 2 a selfie
  function pic(st, id, o) { var f = fig(st, id); return f ? HR.Fig.photo(f, o || {}) : null; }
  // a photo of the two of you (Tweeter img { m: 'ext', x: 'date', v: venue, c: id }), 320x200
  function photo(st, m) {
    var c = byId(st, m.c); if (!c) return null;
    var cv = document.createElement('canvas'), F = HR.Fig, f = fig(st, c.id); cv.width = 320; cv.height = 200;
    var g = cv.getContext('2d'), v = m.v || 'rooftop'; g.imageSmoothingEnabled = false;
    try {
      if (HR.Places && F) { var z = 320 / HR.Places.W; HR.Places.draw(g, v, 1, 0, -Math.round(HR.Places.H * z * 0.22), z); } else g.drawImage(G().venue(v, hash(m.c)), 0, 0, 320, 200);
      var T = S().myTeam(st), kit = { primary: T ? T.primary : '#c00', secondary: T ? T.secondary : '#fff', number: '' }, myL = HR.Designer && HR.Designer.street ? HR.Designer.street(st.player.look) : Object.assign({}, st.player.look, { casual: true });
      var me = HR.Sprites.player(myL, kit, 'idle', 0), k = 5.2; g.drawImage(me, 96 - me.width * k / 2, 8, me.width * k, me.height * k);
      if (f) { var h = F.render(f, { tilt: -3, hip: -4, smile: 0.9, hRx: 31, hRy: 118, hLx: -25, hLy: 82, aL: 0.6, gL: 'fist' }, { w: 200, h: 180, cx: 100, cy: 66, outfit: F.outfit(f, v, 3) }); g.drawImage(h, 112, 20); }
    } catch (e) { warn(e); }
    return cv;
  }
  function look(st, id) { var c = byId(st, id); return c ? c.lk : null; }
  // her body in the arena and in the 3D house: the same build as her pictures
  function body(st, id) { var c = byId(st, id), f = fig(st, id), b = G().bodyLook(c.lk, c.h); if (f && f.B && f.B.w) b.weightLb = f.B.w; return b; }
  // she's on the couch once she's moved in
  function house(st) { var L = ensure(st), r = L.main && L.rels[L.main]; if (!r || !(r.f.moved || r.f.married)) return null; var c = byId(st, L.main); return { look: body(st, c.id), name: c.first, kids: L.kids.length }; }

  HR.Love = { ensure: ensure, cast: cast, byId: byId, onApp: onApp, power: power, odds: oddsOf, oddsWord: oddsWord, deck: deck, swipe: swipe, buyGold: buyGold,
    list: list, view: view, exes: exes, thread: thread, read: read, unread: unread, reply: reply, HEY: HEY, hey: hey, gifts: gifts, gift: gift,
    plans: plans, invite: invite, cancelPlan: cancelPlan, placeName: placeName, dayName: dayName, dayLabel: dayLabel, official: official, decide: decide, announce: announce, switchTo: switchTo,
    rel: rel, status: status, top: top, courtsideDate: courtsideDate, breakUp: breakUp, onDay: onDay, endDay: endDay, event: event, spark: spark, pickSinger: pickSinger, boost: boost, tweetDay: tweetDay, afterGame: afterGame, nightOf: nightOf, isNight: isNight, max: MAXR, sparkOf: sparkOf, statusOf: statusOf, lateOk: lateOk, glow: glow,
    acct: acct, dirIds: dirIds, avatar: avatar, photo: photo, pic: pic, fig: fig, look: look, body: body, house: house, MEN: MEN,
    // for lovedates.js
    _: { R: R, pick: pick, chance: chance, fill: fill, clamp: clamp, hash: hash, usd: usd, names: names, persona: persona, tagD: tagD, bump: bump, went: went, seenWith: seenWith, goPublic: goPublic, leave: leave, push: push, herText: herText, extra: extra, arcOf: arcOf, arcTick: arcTick, offN: offN, realN: realN, isNight: isNight, dayN: dayN, ids: ids, restep: restep, handleOf: handleOf, first: first, findsOut: findsOut, booked: booked } };
})();
