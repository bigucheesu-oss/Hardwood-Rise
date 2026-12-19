// Hardwood Rise — HR.Love (v46, Shine: "love will open Findr which is a celebrity dating app, that works like tinder").
// FINDR: a deck of fictional celebrities (every name, face and career here is invented), each with a photo, a bio, what
// she does, a fame meter and a money meter. Swipe right (or ⭐ super like) and she might swipe back: the more fans you
// have the further up the fame meter you can match. A match closes Findr, and on off days LOVE in your activities
// becomes "TAKE ___ ON A DATE?". Every date is a scene with choices: a first date, the paparazzi (go public or not),
// a date in her world, asking her to be your girlfriend, a rumor, the kids talk, her parents, a trip and moving in,
// then the question each date: "Is this the date you want to propose?". Then the prenup, the wedding, a baby.
// Rumors and her own posts go on Tweeter. Plain JS, state in st.love (the cast itself is rebuilt from a seed).
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  function Dy() { return HR.Days; }
  function S() { return HR.Sim; }
  function G() { return HR.LoveGfx; }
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
  function cast(st) {
    var L = ensure(st); if (!L) return [];
    if (CACHE[L.seed]) return CACHE[L.seed];
    var r = rng(L.seed), out = [], fi = FIRST.slice(), la = LAST.slice(), sn = STAGE.slice();
    function rp(a) { return a[Math.floor(r() * a.length)]; }
    function take(a) { return a.splice(Math.floor(r() * a.length), 1)[0]; }
    for (var i = 0; i < 52; i++) {
      var J = JOBS[i % JOBS.length], f = take(fi), l = take(la), vibe = rp(VIBES);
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
      var c = { id: 'c' + i, first: f, last: l, name: stage || f + ' ' + l, real: f + ' ' + l, stage: stage, job: J[0], arc: J[1], fame: fame, worth: worth, fol: fol,
        age: 22 + Math.floor(r() * 13), from: rp(CITIES), vibe: vibe, kids: kids, likes: TASTE[vibe][0], hates: TASTE[vibe][1], lk: lk, h: 62 + Math.floor(r() * 12) };
      if (stage) c.first = stage.split(' ')[0];
      var mp = { n: 1 + Math.floor(r() * 6), f: bigN(fol) };
      c.bio = [fill(rp(JOB_LINE[J[1]]), mp), rp(VIBE_LINE[vibe]), rp(KIDS_LINE[kids])].filter(Boolean).join(' ');
      c.handle = handleOf(stage || f + l);
      out.push(c);
    }
    CACHE[L.seed] = out; return out;
  }
  function byId(st, id) { var a = cast(st); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }

  // ------------------------------------------------------------------ state
  function ensure(st) {
    if (!st || !st.player) return null;
    var L = st.love;
    if (!L || L.v !== 1) {
      var sd = hash((st.player.name || '') + ':findr:' + (st.rng || 0));
      L = st.love = { v: 1, seed: sd, r: sd ^ 0x9e37, seen: {}, liked: {}, spark: {}, sw: 0, swDay: -1, sup: 0, gold: 0, rel: null, ex: [], deck: 0, texted: -1, hist: [], kids: [], stat: { sw: 0, m: 0, d: 0 } };
    }
    return L;
  }
  function dayN(st) { var D = Dy() && Dy().ensure(st); return D ? D.day : 0; }
  function offN(st) { var D = Dy() && Dy().ensure(st); return D ? (D.n || 0) : 0; }

  // how far up the fame meter you can match: your fans (log scale) and your own fame
  function power(st) { var P = st.player, f = Math.max(+P.fans || 0, 1000); return clamp((Math.log(f) / Math.LN10 - 4) * 28 + (+P.fame || 0) * 0.35, 0, 100); }
  function oddsOf(st, c) {
    var L = ensure(st), p = power(st), o = 0.5 + (p - c.fame) * 0.018;
    if (L.spark[c.id]) o += 0.35;
    return clamp(o, 0.03, 0.95);
  }
  function oddsWord(o) { return o >= 0.8 ? 'She\'d swipe right' : o >= 0.55 ? 'Good odds' : o >= 0.3 ? 'Maybe' : o >= 0.12 ? 'Long shot' : 'Out of your league'; }
  // whether she already likes you: fixed for the day so Findr Gold can show it and a swipe can't be re-rolled
  function likesYou(st, c, sup) { var L = ensure(st), r = (hash(L.seed + ':' + c.id + ':' + offN(st)) % 10000) / 10000; return r < Math.min(0.97, oddsOf(st, c) + (sup ? 0.15 : 0)); }
  function swipesMax(st) { return ensure(st).gold ? 40 : 15; }
  function refresh(st) { var L = ensure(st), n = offN(st); if (L.swDay !== n) { L.swDay = n; L.sw = 0; L.sup = 0; } }

  // ------------------------------------------------------------------ FINDR
  function deck(st, n) {
    var L = ensure(st); refresh(st);
    var d = dayN(st), all = cast(st), r = rng(L.seed ^ (offN(st) * 7919)), out = [];
    var avail = all.filter(function (c) {
      if (L.rel && L.rel.id === c.id) return false;
      if (L.ex.indexOf(c.id) >= 0) return false;
      if (L.liked[c.id] != null && d - L.liked[c.id] < 16) return false;
      if (L.seen[c.id] != null && d - L.seen[c.id] < 10) return false;
      return true;
    });
    avail.sort(function (a, b) { return (L.spark[b.id] ? 1 : 0) - (L.spark[a.id] ? 1 : 0) || (hash(a.id + L.seed + offN(st)) % 997) - (hash(b.id + L.seed + offN(st)) % 997); });
    avail.slice(0, n || 6).forEach(function (c) { var o = oddsOf(st, c); out.push({ c: c, odds: o, word: oddsWord(o), likes: L.gold ? likesYou(st, c) : null, met: L.spark[c.id] || null }); });
    return { cards: out, left: Math.max(0, swipesMax(st) - L.sw), max: swipesMax(st), sup: L.sup ? 0 : 1, gold: !!L.gold, locked: L.rel ? relView(st) : null, power: Math.round(power(st)), empty: !avail.length };
  }
  // dir: 'r' | 'l' | 's' (super like)
  function swipe(st, id, dir) {
    var L = ensure(st); refresh(st);
    if (L.rel) return { err: 'Findr is closed. You\'re seeing ' + byId(st, L.rel.id).name + '.' };
    if (L.sw >= swipesMax(st)) return { err: 'Out of swipes until your next off day.' };
    var c = byId(st, id); if (!c) return { err: 'Gone.' };
    L.sw++; L.stat.sw++;
    var d = dayN(st);
    if (dir === 'l') { L.seen[id] = d; return { ok: 1, match: false }; }
    if (dir === 's') { if (L.sup) return { err: 'One super like a day.' }; L.sup = 1; }
    var m = likesYou(st, c, dir === 's');
    if (!m) { L.liked[id] = d; return { ok: 1, match: false }; }
    L.stat.m++;
    L.rel = { id: id, since: d, sinceN: offN(st), chem: 32 + (L.spark[id] ? 10 : 0) + (dir === 's' ? 4 : 0), n: 0, f: {}, last: d, lastN: offN(st), step: 'match', ch: {}, hist: [] };
    delete L.spark[id];
    return { ok: 1, match: true, c: c, line: pick(L, ['I was hoping you\'d swipe 👀', 'Okay, a pro hooper. Impress me.', 'My friends dared me to swipe on you. Glad I did.', 'Finally someone tall enough.', 'You\'re funnier in your interviews than you look.']) };
  }
  function buyGold(st) {
    var L = ensure(st), P = st.player; if (L.gold) return { err: 'You already have Findr Gold.' };
    if ((P.cash || 0) < 25000) return { err: 'Findr Gold is $25K.' };
    P.cash -= 25000; L.gold = 1; return { ok: 1 };
  }

  // ------------------------------------------------------------------ the relationship
  var STAGES = { match: 'Matched', talking: 'Talking', dating: 'Dating', gf: 'Girlfriend', engaged: 'Engaged', married: 'Wife' };
  function relView(st) {
    var L = ensure(st), r = L.rel; if (!r) return null;
    var c = byId(st, r.id); if (!c) { L.rel = null; return null; }
    return { id: c.id, c: c, name: c.name, first: c.first, job: c.job, stage: r.step, label: r.f.married ? 'Wife' : r.f.engaged ? 'Fiancée' : STAGES[r.step] || 'Dating', chem: Math.round(r.chem), dates: r.n,
      days: dayN(st) - r.since, public: !!r.f.pub, gf: !!r.f.gf, engaged: !!r.f.engaged, married: !!r.f.married, moved: !!r.f.moved, kids: L.kids.slice(), preg: !!r.f.preg,
      serious: !!(r.f.gf || r.f.engaged || r.f.married), heart: r.chem >= 85 ? 'In love' : r.chem >= 65 ? 'Falling for you' : r.chem >= 45 ? 'Into you' : r.chem >= 25 ? 'Interested' : 'Cooling off',
      textedToday: L.texted === offN(st) };
  }
  function status(st) { var v = relView(st); return v ? { id: v.id, name: v.name, first: v.first, serious: v.serious, public: v.public, label: v.label } : null; }
  function tagD(c, tag, L) {
    if (tag === 'cold') return -8 - Math.floor(R(L) * 4);
    var base = c.likes.indexOf(tag) >= 0 ? 8 : tag === c.hates ? -9 : 3;
    return base + Math.floor(R(L) * 4) - 1;
  }
  var POS = ['She laughs, really laughs.', 'She looks at you a second longer than she needs to.', 'She grabs your hand across the table.', '"Okay," she says, smiling. "Okay."', 'You can tell that one landed.'];
  var NEG = ['She smiles, but it doesn\'t reach her eyes.', 'She checks her phone.', '"Hm," she says. Just "hm."', 'An awkward silence. A long one.'];
  var NEU = ['She nods. You can\'t tell what she\'s thinking.', 'She seems to like that.', 'Fair enough, her face says.'];
  function react(L, d) { return d >= 9 ? pick(L, POS) : d <= -4 ? pick(L, NEG) : pick(L, NEU); }

  // the date venues: what they cost you
  var COST = { rooftop: 3500, sushi: 2400, bowling: 300, gallery: 800, beach: 0, arcade: 250, premiere: 0, studio: 0, runway: 0, kitchen: 0, court: 0, track: 0, yacht: 45000, paris: 70000, home: 0, gala: 0, chapel: 0, hospital: 0, courtside: 0, family: 600, museum: 120 };
  var FIRST_V = { romantic: 'rooftop', party: 'arcade', ambitious: 'sushi', homebody: 'bowling', adventure: 'beach' };
  var ARC_V = { star: 'studio', screen: 'premiere', runway: 'runway', social: 'home', athlete: 'track', quiet: 'kitchen' };
  var FREE_V = ['rooftop', 'sushi', 'bowling', 'gallery', 'beach', 'arcade', 'museum', 'court', 'home', 'kitchen'];
  var WORK = { star: 'her tour', screen: 'a role she really wants', runway: 'fashion week', social: 'her brand launch', athlete: 'a meet next month', quiet: 'a deadline' };
  var MEN = { rhett: 'Rhett Calloway', jaxon: 'Jaxon Reign', monarch: 'King Monarch', mateo: 'Mateo Sol', luca: 'Luca Ferraro', theo: 'Theo Ashgrove' };

  // pick tonight's date. opt.propose: undefined (ask first if she could be proposed to), -1 (not tonight), or a ring index
  var RINGS = [{ n: 'A simple band', p: 18000, b: -4 }, { n: 'A classic 2-carat', p: 120000, b: 4 }, { n: 'The Iceberg (6 carats)', p: 900000, b: 10 }];
  function canPropose(st) { var L = ensure(st), r = L.rel; return !!(r && r.f.gf && !r.f.engaged && !r.f.married && r.n >= 9 && r.chem >= 55 && (r.noProp || 0) <= offN(st)); }
  function planDate(st, opt) {
    var L = ensure(st), r = L.rel; opt = opt || {};
    if (!r) return null;
    var c = byId(st, r.id), P = st.player, me = first(P.name), nm = { her: c.first, me: me, job: c.job.toLowerCase(), work: WORK[c.arc] };
    if (canPropose(st) && opt.propose == null) return { ask: 'propose', rings: RINGS.map(function (x, i) { return { i: i, n: x.n, p: x.p, ok: (P.cash || 0) >= x.p }; }), name: c.first };
    var sc = null;
    if (opt.propose != null && opt.propose >= 0) sc = chProposal(st, L, r, c, nm, RINGS[opt.propose]);
    else {
      if (opt.propose === -1) r.noProp = offN(st) + 1;
      sc = chapter(st, L, r, c, nm);
    }
    sc.cid = c.id; sc.cost = sc.cost != null ? sc.cost : (COST[sc.v] || 0);
    if (sc.cost && (P.cash || 0) < sc.cost) { sc.v = 'home'; sc.cost = 0; sc.title = sc.title + ' (at your place: you\'re short on cash)'; }
    L.cur = sc;
    return sc;
  }
  function step(lines, ch) { return { lines: lines, ch: ch }; }
  function opt(L, c, t, tag, res, extra) { var o = { t: t, tag: tag, d: tagD(c, tag, L), res: res || [] }; if (extra) for (var k in extra) o[k] = extra[k]; o.res = o.res.concat([['nar', react(L, o.d)]]); return o; }

  function chapter(st, L, r, c, nm) {
    var n = r.n, f = r.f, P = st.player;
    if (f.caught && !r.ch.caught) return chCaught(L, r, c, nm);
    if (r.born) return chBorn(L, r, c, nm);
    if (n === 0) return chFirst(L, r, c, nm);
    if (n === 1) return chPaps(L, r, c, nm);
    if (n === 2) return chArc(L, r, c, nm);
    if (!f.gf && n >= 3 && (!r.askN || offN(st) >= r.askN)) return chAsk(L, r, c, nm);
    if (f.gf && !r.ch.drama && n >= 5) return chDrama(L, r, c, nm);
    if (f.gf && !r.ch.kids && n >= 6) return chKids(L, r, c, nm);
    if (f.gf && !r.ch.family && n >= 7) return chFamily(L, r, c, nm);
    if (f.gf && !r.ch.trip && n >= 8) return chTrip(st, L, r, c, nm);
    if (f.engaged && !f.married && n - (r.engN || 0) >= 2) return chWedding(st, L, r, c, nm);
    if (f.married && !f.preg && L.kids.length < 3 && c.kids !== 'no' && f.meKids !== 'no' && n - (r.wedN || 0) >= 2 && n - (r.bornN || -99) >= 6 && chance(L, 0.45)) return chBaby(L, r, c, nm);
    return chFree(L, r, c, nm);
  }
  function chFirst(L, r, c, nm) {
    var v = FIRST_V[c.vibe];
    return { k: 'first', v: v, title: 'First date: ' + G().VENUES[v].name, steps: [
      step([['nar', fill('{her} shows up ten minutes late in sunglasses and a hoodie. Nobody recognizes her. Then everybody does.', nm)], ['her', fill('So. A real basketball player. Do you always look this nervous?', nm)]].concat(v === 'sushi' || v === 'rooftop' ? [['do', v === 'sushi' ? 'The chef sends out the first pieces.' : 'The waiter brings the first course.', 'food']] : []), [
        opt(L, c, 'Ask about her work', 'deep', [['me', fill('Tell me about being a {job}. The real version.', nm)], ['her', 'Nobody ever asks me that. Okay. Get comfortable.']]),
        opt(L, c, 'Tell the rookie hazing story', 'funny', [['me', 'My first week, the vets made me carry everyone\'s bags. In a pink backpack.'], ['her', 'Stop. Was there a photo?']]),
        opt(L, c, 'Tell her she looks amazing', 'sweet', [['me', 'For the record, you look incredible.'], ['do', 'You raise your glass to her.', 'cheers'], ['her', 'For the record, I know. But thank you.']]),
        opt(L, c, 'Talk about your stats', 'flashy', [['me', 'I\'m averaging ' + (Math.round((L.r % 15) + 8)) + ' a game, by the way.'], ['her', 'Oh. Wow. Numbers.']])]),
      step([['do', 'The waiter sets the check down between you.', 'check']], [
        opt(L, c, 'Pay for everything', 'sweet', [['do', 'You grab the check before she can reach for it.', 'pay'], ['her', 'Smooth.']]),
        opt(L, c, 'Split it', 'humble', [['me', 'Split it?'], ['her', 'A man with a budget. Interesting.']]),
        opt(L, c, 'Tip the waiter $1,000', 'flashy', [['do', 'You leave the waiter a $1,000 tip.', 'tip'], ['nar', 'The waiter almost faints. Everyone in the place is watching.'], ['her', 'Was that for me or for them?']], { cost: 1000 })])],
      outro: [['nar', fill('Later, a text from {her}: "that was fun. don\'t be weird about it 🙂"', nm)]] };
  }
  function chPaps(L, r, c, nm) {
    var v = c.arc === 'screen' || c.arc === 'runway' ? 'gallery' : c.arc === 'athlete' ? 'bowling' : pick(L, ['sushi', 'rooftop', 'arcade']);
    return { k: 'paps', v: v, title: 'Second date: ' + G().VENUES[v].name, steps: [
      step([['nar', 'The date is great. Then you see them through the window: photographers. A lot of them.'], ['her', 'Somebody tipped them off. So. Do we give them the picture or not?']], [
        opt(L, c, 'Hold her hand. Let them get the shot', 'bold', [['do', 'You take her hand.', 'hand'], ['nar', 'You walk out together, her hand in yours. The flashes go off like a lightning storm.']], { set: { pub: 1 } }),
        opt(L, c, 'Back door. Keep it private', 'humble', [['nar', 'You go out through the kitchen. A dishwasher gives you a thumbs up.']]),
        opt(L, c, 'Ask her what she wants', 'sweet', [['me', 'Your call. I\'m good either way.'], ['her', c.vibe === 'party' || c.vibe === 'ambitious' ? 'Let them look.' : 'Not yet. I want this to be ours for a little while.']], { set: c.vibe === 'party' || c.vibe === 'ambitious' ? { pub: 1 } : null })])],
      outro: [['nar', 'By the morning, half the internet is asking who she was with.']] };
  }
  function chArc(L, r, c, nm) {
    var v = ARC_V[c.arc], S1;
    if (c.arc === 'star') S1 = step([['nar', fill('{her} brings you to the studio at midnight and plays you a song nobody has heard.', nm)], ['her', 'Be honest. It\'s the first single.'], ['nar', 'It is... not great.']], [
      opt(L, c, 'Be honest: the chorus is weak', 'deep', [['me', 'The verses are crazy. The chorus doesn\'t hit yet.'], ['her', '...Everyone else said it was perfect. You\'re right. Ugh.']]),
      opt(L, c, '"It\'s a hit. Song of the year."', 'sweet', [['me', 'Song of the year. Easy.'], ['her', 'You\'re sweet. You\'re a liar, but you\'re sweet.']]),
      opt(L, c, 'Ask to get on the track', 'flashy', [['me', 'What if I did a verse?'], ['her', 'Please don\'t ever say that again.']])]);
    else if (c.arc === 'screen') S1 = step([['nar', fill('{her} takes you to the premiere of her new movie. Red carpet, then three hours in the dark.', nm)], ['nar', 'Her co-star, a very handsome man, keeps touching her arm.']], [
      opt(L, c, 'Clap the loudest at the end', 'sweet', [['nar', 'You start the standing ovation. She sees it.']]),
      opt(L, c, 'Introduce yourself to the co-star. Firmly.', 'bold', [['me', 'Big fan of your work. I\'m with her.'], ['nar', 'He gets the message.']]),
      opt(L, c, 'Take selfies with fans on the carpet', 'flashy', [['nar', 'You spend twenty minutes taking selfies. On her night.']])]);
    else if (c.arc === 'runway') S1 = step([['nar', fill('Front row at {her}\'s show. Backstage, she holds up a look she wants you to wear to the after-party: a skirt.', nm)]], [
      opt(L, c, 'Wear the skirt. Own it.', 'bold', [['nar', 'You walk into the after-party in the skirt. Fashion Twitter loses its mind (in a good way).']], { fx: { fansP: 0.01 } }),
      opt(L, c, 'Laugh and wear it as a cape', 'funny', [['her', 'That is somehow worse. And better.']]),
      opt(L, c, '"I\'ll stick with my suit"', 'humble', [['her', 'Coward. A handsome coward.']])]);
    else if (c.arc === 'social') S1 = step([['nar', fill('{her} wants to film a video with you for her {f} followers.', { her: c.first, f: bigN(c.fol) })]], [
      opt(L, c, 'Prank your teammate on camera', 'funny', [['nar', 'You fill your teammate\'s car with balloons. It gets 9 million views.']], { fx: { fansP: 0.012 } }),
      opt(L, c, 'A couples Q&A', 'sweet', [['her', 'What\'s my favorite food?'], ['me', 'Mango. And fries. But only other people\'s fries.']], { fx: { fansP: 0.008 } }),
      opt(L, c, '"No cameras tonight. Just us."', 'deep', [['her', '...Okay. I like that, actually.']])]);
    else if (c.arc === 'athlete') S1 = step([['nar', fill('{her} takes you to her training track. "Race me. 100 meters."', nm)]], [
      opt(L, c, 'Let her win', 'sweet', [['nar', 'You "trip." She knows. She is furious and charmed.']]),
      opt(L, c, 'Go all out', 'bold', [['nar', 'She beats you by four meters and doesn\'t let you forget it.']]),
      opt(L, c, 'Trash talk the whole way', 'funny', [['me', 'I\'m saving my legs for the season.'], ['her', 'You\'re saving them for the hospital.']])]);
    else S1 = step([['nar', fill('{her} invites you to her place and cooks. Something with saffron. You burn the bread.', nm)]], [
      opt(L, c, 'Do the dishes without being asked', 'humble', [['nar', 'You do every dish. She leans on the counter and watches.']]),
      opt(L, c, 'Ask about her favorite book', 'deep', [['her', 'Nobody asks me about me. Okay. Sit down.']]),
      opt(L, c, 'Order a $400 dessert to the door', 'flashy', [['her', 'I made dessert.']])]);
    return { k: 'arc', v: v, title: 'Her world: ' + G().VENUES[v].name, steps: [S1], outro: [['nar', 'You walk her home. She doesn\'t go in right away.']] };
  }
  function chAsk(L, r, c, nm) {
    var ok = r.chem >= 55, v = pick(L, ['beach', 'rooftop', 'museum']);
    return { k: 'ask', v: v, title: 'The talk: ' + G().VENUES[v].name, steps: [
      step([['nar', fill('Three dates in. {her} gets quiet halfway through dinner.', nm)], ['her', 'So what are we doing? Like, actually.']], [
        { t: fill('Ask {her} to be your girlfriend', nm), tag: 'ask', d: ok ? 12 : -4, set: ok ? { gf: 1 } : null, ask: ok ? 'yes' : 'no',
          res: ok ? [['me', 'I don\'t want to see anybody else. Be my girlfriend.'], ['her', 'I thought you\'d never ask. Yes. Obviously yes.'], ['do', 'She reaches across and takes your hand.', 'hand']] : [['me', 'Be my girlfriend.'], ['her', 'I like you. A lot. But I\'m not there yet. Ask me again?']] },
        opt(L, c, '"Let\'s keep it fun for now"', 'humble', [['her', 'Fun. Okay. Fun.']]),
        opt(L, c, '"I\'m seeing where it goes"', 'cold', [['her', 'Right. Me too, I guess.']])])],
      outro: ok ? [['nar', 'You leave holding hands. It feels different.']] : [['nar', 'Not yet. But not no.']] };
  }
  function chDrama(L, r, c, nm) {
    var man = pick(L, Object.keys(MEN)); r.dramaMan = man; nm.man = MEN[man];
    return { k: 'drama', v: 'home', title: 'The rumor', man: man, steps: [
      step([['nar', fill('StarWatch Live posted photos of {her} at dinner with {man}. Everyone has sent you the link. Twice.', nm)], ['her', 'I know you saw it. Do you want to talk about it?']], [
        opt(L, c, '"I trust you. You don\'t owe me an explanation"', 'sweet', [['her', 'It was a work dinner. His label wants a duet. That\'s all. Thank you for not making me say it.']], { d2: 6 }),
        opt(L, c, '"What was that?"', 'bold', [['her', 'It was a WORK dinner. I can\'t believe I have to explain this.']]),
        opt(L, c, 'Post a petty subtweet first', 'flashy', [['nar', 'You post "some people move different 🤔". The internet does the rest.'], ['her', 'Seriously? You put us on blast?']], { d2: -10, fx: { haters: 1 }, post: 'petty' })])],
      outro: [['nar', 'You fall asleep on the couch with the TV on.']] };
  }
  function chKids(L, r, c, nm) {
    var her = c.kids === 'yes' ? 'I want kids. Like, three. Maybe four.' : c.kids === 'no' ? 'Honestly? I don\'t want kids. I never have.' : 'I don\'t know yet. Someday, maybe?';
    var mk = function (me) { var d = me === 'maybe' ? 2 : c.kids === 'maybe' ? 4 : me === c.kids ? 14 : -15; return d; };
    return { k: 'kids', v: 'kitchen', title: 'The kids talk', steps: [
      step([['nar', fill('{her} is holding her friend\'s baby in a photo she sends you. Then, at dinner:', nm)], ['her', 'Can I ask you something big?']], [
        { t: 'Ask her if she wants kids', tag: 'ask', d: 3, res: [['me', 'Do you want kids?'], ['her', her]], set: { askedKids: 1 } },
        { t: 'Tell her you don\'t want kids', tag: 'nokids', d: mk('no'), set: { meKids: 'no' }, res: [['me', 'Before you ask: I don\'t want kids. I want you to know that now.'], ['her', c.kids === 'yes' ? '...Oh. Okay. That\'s a lot to think about.' : c.kids === 'no' ? 'Oh thank God. Me neither.' : 'Okay. I respect that you said it.']] }])],
      // the second step only matters if you asked her first
      steps2: [['I want kids too', 'yes'], ['I don\'t want kids', 'no'], ['Someday. Not yet.', 'maybe']].map(function (x) {
        return { t: x[0], tag: 'kids', d: mk(x[1]), set: { meKids: x[1] }, res: [['me', x[0] + '.'], ['her', x[1] === c.kids ? 'Then we\'re on the same page.' : x[1] === 'maybe' || c.kids === 'maybe' ? 'We\'ve got time to figure it out.' : 'Oh. Okay. We should talk about that more.']] };
      }),
      outro: [['nar', 'A big conversation. You\'re glad you had it.']] };
  }
  function chFamily(L, r, c, nm) {
    var bless = r.chem >= 70;
    return { k: 'family', v: 'family', title: 'Meet her parents', steps: [
      step([['nar', fill('{her} brings you home to {from}. Her dad is short and does not care about basketball. Her mom has questions.', { her: c.first, from: c.from })]], [
        opt(L, c, 'Bring flowers for her mom', 'sweet', [['nar', 'Her mom puts them in the good vase. That means something.']]),
        opt(L, c, 'Help her dad grill', 'humble', [['nar', 'You burn the first batch. He laughs for the first time all day.']]),
        { t: 'Ask her dad for his blessing', tag: 'bold', d: bless ? 12 : -6, set: bless ? { bless: 1 } : null, res: bless ? [['nar', 'Out by the grill, you ask him. He shakes your hand for a long time.'], ['nar', 'He says yes.']] : [['nar', 'Her dad stares at you. "It\'s been a few months, son." Ouch.']] }])],
      outro: [['nar', fill('{her} squeezes your hand in the car. "They liked you. My dad never likes anyone."', nm)]] };
  }
  function chTrip(st, L, r, c, nm) {
    var v = (st.player.cash || 0) > 300000 ? 'paris' : 'beach', ok = r.chem >= 62;
    return { k: 'trip', v: v, title: v === 'paris' ? 'A night in Paris' : 'A weekend away', steps: [
      step([['nar', v === 'paris' ? 'A private flight, dinner by the river, the tower lighting up at midnight.' : 'Two days at the beach. No phones. Well, fewer phones.'], ['her', 'I could get used to this. To you.']], [
        { t: 'Ask her to move in with you', tag: 'ask', d: ok ? 12 : -3, set: ok ? { moved: 1 } : null, res: ok ? [['me', 'Move in with me.'], ['her', 'I already have a drawer. I want the whole closet.']] : [['me', 'Move in with me.'], ['her', 'Slow down, superstar. Not yet.']] },
        opt(L, c, 'Just enjoy the moment', 'sweet', [['do', 'You take her hand and watch the lights.', 'hand'], ['nar', 'You don\'t say anything. You don\'t need to.']])])],
      outro: [['nar', 'Best trip of your life. Your teammates are sick of hearing about it.']] };
  }
  function chProposal(st, L, r, c, nm, ring) {
    var v = c.vibe === 'romantic' ? 'paris' : c.vibe === 'adventure' ? 'beach' : c.vibe === 'homebody' ? 'home' : c.arc === 'athlete' ? 'court' : 'rooftop';
    var base = r.chem + ring.b + (r.f.bless ? 6 : 0) - (r.f.kidsRift ? 25 : 0) + (c.worth > 50e6 && ring.p < 100000 ? -8 : 0);
    var mk = function (t, tag, lines) { var d = tagD(c, tag, L), yes = base + d >= 72; return { t: t, tag: tag, d: yes ? 20 : -14, set: yes ? { engaged: 1 } : null, prop: yes ? 'yes' : 'no', ring: ring.p,
      res: lines.concat(yes ? [['nar', 'She\'s crying. She\'s nodding. She can\'t talk.'], ['her', 'YES. Yes. Get up, everyone is looking. YES.'], ['do', 'You slide the ring onto her finger.', 'ringon']] : [['nar', 'She looks at the ring for a long time.'], ['her', 'I love you. I\'m not ready. I\'m so sorry.']]) }; };
    return { k: 'propose', v: v, title: 'The proposal (' + ring.n + ')', cost: (COST[v] || 0), steps: [
      step([['nar', fill('The ring has been in your pocket all night. Your hands are shaking more than at the free throw line.', nm)], ['do', 'You get down on one knee and open the box.', 'ring']], [
        mk('"You\'re my best friend. Marry me."', 'sweet', [['me', fill('{her}, you\'re my best friend. Marry me.', nm)]]),
        mk('"I\'ve never been scared of anything until you."', 'deep', [['me', 'I\'ve never been scared of anything until I met you. Marry me.']]),
        mk('"Will you be the Mrs. to my MVP?"', 'funny', [['me', 'Will you be the Mrs. to my MVP?']])])],
      outro: [] };
  }
  function chWedding(st, L, r, c, nm) {
    var cost = clamp(Math.round((80000 + c.fame * 12000) / 10000) * 10000, 100000, 1500000), P = st.player, afford = (P.cash || 0) >= cost;
    return { k: 'wedding', v: 'chapel', title: 'The wedding', cost: afford ? cost : 0, steps: [
      step([['nar', 'A week before the wedding, her lawyer sends over a prenup.']], [
        opt(L, c, 'Sign it, no questions', 'humble', [['nar', 'You sign it at the kitchen table.'], ['do', 'She kisses the top of your head.', 'kiss']]),
        opt(L, c, 'Add a clause: she gets your sneaker collection', 'funny', [['her', 'I\'m going to sell every single pair.']]),
        opt(L, c, 'Refuse to sign', 'bold', [['her', 'Wow. Okay. We\'ll talk about this later.']], { d2: -8 })]),
      step([['nar', afford ? 'The wedding costs ' + usd(cost) + '. You pay for all of it. It is worth every cent.' : 'You can\'t cover the whole wedding. She pays for most of it. She says it doesn\'t matter.'], ['nar', 'The vows.']], [
        opt(L, c, 'Write them yourself. Cry halfway through.', 'sweet', [['nar', 'You make it two lines in before you lose it. So does everyone else.']]),
        opt(L, c, 'Make everyone laugh', 'funny', [['nar', 'The whole room laughs. Then you say the last line, and nobody does.']]),
        opt(L, c, 'Keep it short and true', 'deep', [['me', 'I promise to show up. Every day. Like it\'s game day.']])])],
      outro: [['do', 'You kiss the bride.', 'kiss'], ['nar', fill('Mr. and Mrs. {last}. Or Mr. and Mrs. {hl}. You\'ll figure it out.', { last: st.player.name.split(' ').slice(-1)[0], hl: c.last })]], fx: { fansP: 0.06, fame: 2 } };
  }
  function chBaby(L, r, c, nm) {
    return { k: 'baby', v: 'home', title: 'Big news', steps: [
      step([['nar', fill('{her} hands you a small box after dinner. Inside: a tiny pair of basketball shoes.', nm)], ['her', 'So... I\'m pregnant.']], [
        opt(L, c, 'Pick her up and spin her around', 'sweet', [['do', 'You pick her up and spin her around.', 'spin'], ['nar', 'You almost hit the ceiling fan. Neither of you cares.']]),
        opt(L, c, 'Cry. Immediately.', 'deep', [['nar', 'You sit on the kitchen floor and cry. She sits down with you.']]),
        opt(L, c, '"Is it a point guard?"', 'funny', [['her', 'It\'s the size of a blueberry, babe.']])])],
      outro: [['nar', 'The due date is a few weeks away. You tell nobody. (You tell your mom.)']], preg: 1 };
  }
  var BABY = [['Kai', 'Nova', 'Jordan'], ['Zion', 'Luna', 'Rio'], ['Miles', 'Aaliyah', 'Ezra'], ['Sage', 'Theo', 'Amani']];
  function chBorn(L, r, c, nm) {
    var names = BABY[L.kids.length % BABY.length];
    return { k: 'born', v: 'hospital', title: 'Welcome to the world', steps: [
      step([['nar', 'You got the call at 4 AM. You made it with twenty minutes to spare.'], ['her', 'Say hi to your kid.'], ['nar', 'What do you name them?']], names.map(function (n) {
        return { t: n, tag: 'name', d: 10, baby: n, res: [['me', n + '.'], ['her', 'Hi, ' + n + '. We\'ve been waiting for you.']] };
      }))],
      outro: [['do', 'You hold your kid for the first time.', 'holdbaby'], ['nar', 'Nothing has ever weighed less or meant more.']], fx: { fansP: 0.02 } };
  }
  function chCaught(L, r, c, nm) {
    return { k: 'caught', v: 'home', title: 'She saw the photos', steps: [
      step([['nar', 'The club photos. You in VIP. She has them up on her phone when you walk in.'], ['her', 'Explain.']], [
        opt(L, c, 'Apologize. No excuses.', 'humble', [['me', 'I shouldn\'t have been there. I\'m sorry.'], ['her', '...Thank you for not lying to me.']], { d2: 6 }),
        opt(L, c, '"It was nothing. You\'re overreacting."', 'cold', [['her', 'Get out. Sleep on the couch. Actually, go home. Wait, this is your home. I\'m going home.']]),
        opt(L, c, 'Make it a joke', 'funny', [['her', 'This is not the time.']], { d2: -6 })])],
      outro: [['nar', 'A long night.']] };
  }
  // the dates in between: small moments
  var FREE = [
    function (L, c, nm) { return step([['nar', 'A kid comes up to the table and asks for a photo.']], [
      opt(L, c, 'Take it, and invite his family to a game', 'sweet', [['nar', 'The kid shakes. His dad shakes harder.']]),
      opt(L, c, 'Make it a group selfie with her', 'flashy', [['nar', 'She photobombs it. It\'s everywhere by morning.']], { fx: { fansP: 0.004 } }),
      opt(L, c, '"Not right now, buddy"', 'cold', [['nar', 'The kid walks away. She watches him go.']])]); },
    function (L, c, nm) { return step([['nar', fill('{her} steals a fry off your plate. Then another. Then four.', nm)]], [
      opt(L, c, 'Steal her dessert in revenge', 'funny', [['her', 'This is war.']]),
      opt(L, c, 'Slide her the whole plate', 'sweet', [['do', 'You slide her the whole plate.', 'fry'], ['her', 'You\'re a good man.']]),
      opt(L, c, 'Order her her own fries', 'humble', [['her', 'They don\'t taste as good when they\'re mine.']])]); },
    function (L, c, nm) { return step([['her', 'If you didn\'t play basketball, what would you be doing?']], [
      opt(L, c, 'The honest answer', 'deep', [['me', 'Probably still in my hometown. Working. Wondering what if.'], ['do', 'She takes your hand.', 'hand']]),
      opt(L, c, '"A dentist"', 'funny', [['her', 'A seven-foot dentist. Your patients would be terrified.']]),
      opt(L, c, '"I\'d be great at anything"', 'flashy', [['her', 'Humble too.']])]); },
    function (L, c, nm) { return step([['nar', 'Her phone buzzes. Her ex. She flips it face down.']], [
      opt(L, c, 'Say nothing', 'humble', [['nar', 'You let it go. She notices that you did.']]),
      opt(L, c, '"Tell him I said hi"', 'funny', [['her', 'I\'m going to. He\'s going to hate it.']]),
      opt(L, c, 'Ask what he wants', 'bold', [['her', 'Attention. He wants attention.']])]); },
    function (L, c, nm) { return step([['nar', 'The band starts a slow song.']], [
      opt(L, c, 'Ask her to dance', 'sweet', [['do', 'You take her hand and pull her close.', 'dance'], ['nar', 'You\'re a foot and a half taller. You make it work.']]),
      opt(L, c, 'Dance terribly on purpose', 'funny', [['nar', 'She laughs so hard she has to sit down.']]),
      opt(L, c, '"I don\'t dance"', 'cold', [['her', 'Noted.']])]); },
    function (L, c, nm) { return step([['nar', fill('Someone recognizes {her}. Not you. They have no idea who you are.', nm)]], [
      opt(L, c, 'Offer to take the photo for them', 'humble', [['nar', 'You take the photo. You\'re a great photographer.']]),
      opt(L, c, '"I\'m kind of famous too"', 'flashy', [['nar', '"Are you her bodyguard?"']]),
      opt(L, c, 'Pretend to be her bodyguard', 'funny', [['nar', 'You stay in character all night. She loves it.']])]); },
    function (L, c, nm) { return step([['her', fill('I\'m so stressed about {work}.', nm)]], [
      opt(L, c, 'Just listen', 'deep', [['nar', 'You let her talk for an hour. You don\'t try to fix it.']]),
      opt(L, c, 'Make her forget about it', 'funny', [['nar', 'By the end of the night she\'s forgotten what she was stressed about.']]),
      opt(L, c, 'Offer to throw money at it', 'flashy', [['her', 'I have money. I wanted you.']])]); },
    function (L, c, nm) { return step([['nar', 'It starts pouring on the way back to the car.']], [
      opt(L, c, 'Give her your jacket', 'sweet', [['do', 'You put your jacket around her shoulders.', 'hug'], ['nar', 'It goes down to her knees.']]),
      opt(L, c, 'Race her to the car', 'bold', [['nar', 'She wins. You\'re both soaked and laughing.']]),
      opt(L, c, 'Dance in the rain', 'funny', [['nar', 'A stranger films it. It\'s kind of beautiful.']])]); },
    function (L, c, nm) { return step([['her', 'Okay, explain the pick-and-roll to me. Like I\'m five.']], [
      opt(L, c, 'Use the salt and pepper shakers', 'humble', [['nar', 'The pepper shaker sets a great screen. She gets it.']]),
      opt(L, c, 'Run it on her in the parking lot', 'funny', [['nar', 'She screens you so hard you fall into a bush.']]),
      opt(L, c, '"It\'s complicated"', 'cold', [['her', 'I went to college, babe.']])]); },
    function (L, c, nm) { return step([['her', 'Tell me something nobody knows about you.']], [
      opt(L, c, 'That you\'re scared of not being enough', 'deep', [['do', 'She doesn\'t say anything. She just moves closer.', 'lean']]),
      opt(L, c, 'That you can\'t swim', 'funny', [['her', 'You\'re seven feet tall. Just stand up.']]),
      opt(L, c, 'That you\'ve never lost at Uno', 'flashy', [['her', 'Challenge accepted.']])]); }
  ];
  function chFree(L, r, c, nm) {
    var v = pick(L, FREE_V), i = Math.floor(R(L) * FREE.length);
    if (r.lastFree === i) i = (i + 1) % FREE.length; r.lastFree = i;
    var ask = !r.f.gf && r.n >= 3;
    var s1 = FREE[i](L, c, nm);
    return { k: 'free', v: v, title: G().VENUES[v].name, steps: [s1], outro: [['nar', pick(L, ['Another good night.', 'You don\'t want it to end.', 'She falls asleep on your shoulder in the car.', 'You walk her to the door. Then you walk around the block again.'])]], ask: ask };
  }

  // ------------------------------------------------------------------ after the date
  // picks: the choice index at each step; for the kids talk, picks[1] is the follow-up (when you asked her)
  function endDate(st, picks) {
    var L = ensure(st), r = L.rel, sc = L.cur; if (!r || !sc) return null;
    var c = byId(st, r.id), P = st.player, D = Dy(), DD = D.ensure(st), chem0 = r.chem, d = 0, fx = { energy: -6 }, ev = [], posts = [], nm = { me: P.name, her: c.name, hf: c.first, hh: c.handle, mh: handleOf(P.name) };
    picks = picks || [];
    var chosen = [];
    sc.steps.forEach(function (s, i) { var o = s.ch[picks[i] || 0] || s.ch[0]; chosen.push(o); });
    if (sc.k === 'kids' && chosen[0] && chosen[0].set && chosen[0].set.askedKids && sc.steps2) chosen.push(sc.steps2[picks[1] || 0] || sc.steps2[0]);
    chosen.forEach(function (o) {
      d += o.d + (o.d2 || 0);
      if (o.set) for (var k in o.set) r.f[k] = o.set[k];
      if (o.fx) for (var k2 in o.fx) fx[k2] = (fx[k2] || 0) + o.fx[k2];
      if (o.cost) fx.cash = (fx.cash || 0) - o.cost;
      if (o.baby) { L.kids.push({ n: o.baby, d: DD.day, s: st.season }); r.born = 0; r.f.preg = 0; r.bornN = r.n + 1; ev.push('baby'); posts.push({ a: 'c:' + c.id, c: 'news', t: fill('welcome to the world, ' + o.baby + ' 🤍 our whole heart. @{mh}', nm), k: 'fan', ab: ['me'], mag: 2.5 }); }
      if (o.post === 'petty') posts.push({ a: 'me', c: 'news', t: 'some people move different 🤔', k: 'fan', ab: ['me'] });
      if (o.ring) { fx.cash = (fx.cash || 0) - o.ring; }
    });
    if (sc.k === 'kids') {
      var mine = r.f.meKids;
      if (mine && c.kids !== 'maybe' && mine !== 'maybe' && mine !== c.kids) { r.f.kidsRift = 1; ev.push('rift'); } else if (mine) r.f.kidsRift = 0;
    }
    if (sc.k === 'drama') { r.ch.drama = 1; }
    if (sc.k === 'caught') { r.ch.caught = 1; r.f.caught = 0; }
    if (sc.k === 'kids') r.ch.kids = 1;
    if (sc.k === 'family') r.ch.family = 1;
    if (sc.k === 'trip') r.ch.trip = 1;
    if (sc.k === 'ask' && !r.f.gf) r.askN = offN(st) + 2;
    if (sc.k === 'propose') { var o0 = chosen[0]; if (o0 && o0.prop === 'yes') { r.engN = r.n + 1; ev.push('engaged'); } else { ev.push('declined'); r.noProp = offN(st) + 3; } }
    if (sc.k === 'wedding') { r.f.married = 1; r.f.moved = 1; r.wedN = r.n + 1; ev.push('married'); }
    if (sc.k === 'baby') { r.f.preg = 1; r.due = offN(st) + 5; ev.push('preg'); }
    if (sc.fx) for (var k3 in sc.fx) fx[k3] = (fx[k3] || 0) + sc.fx[k3];
    if (sc.cost) fx.cash = (fx.cash || 0) - sc.cost;
    // dating someone famous, in public, is a lot of attention
    if (r.f.pub) fx.fansP = (fx.fansP || 0) + 0.002 + c.fame / 100 * 0.008;
    r.chem = clamp(r.chem + d, 0, 100);
    r.n++; r.last = DD.day; r.lastN = offN(st); L.stat.d++; DD.dated = 1; DD.st.dates++;
    r.step = r.f.married ? 'married' : r.f.engaged ? 'engaged' : r.f.gf ? 'gf' : r.n >= 2 ? 'dating' : 'talking';
    if (fx.haters) fx.haters = Math.round(Math.max(60, (+P.fans || 0) * 0.004));
    D.useSlot(st, 'night');
    var chips = D.apply(st, fx);
    chips.unshift({ k: 'chem', v: r.chem - chem0, t: (r.chem - chem0 >= 0 ? '+' : '') + Math.round(r.chem - chem0) + ' ❤' });
    // the internet finds out
    var img = { m: 'ext', x: 'date', v: sc.v, c: c.id };
    if (sc.k === 'paps' && r.f.pub) posts.push({ a: 'tea', c: 'rum', t: fill('EXCLUSIVE 📸 {me} and {her} leaving dinner together tonight. Hand in hand. Findr really works 👀', nm), k: 'rumor', ab: ['me'], img: img, mag: 1.8 });
    else if (sc.k === 'paps') posts.push({ a: 'starwatch', c: 'rum', t: fill('Blind item: which {job} snuck out the back of a restaurant last night with a pro basketball player? 👀', { job: c.job.toLowerCase() }), k: 'rumor', ab: ['me'] });
    if (ev.indexOf('baby') < 0 && sc.k === 'ask' && r.f.gf) {
      posts.push({ a: 'c:' + c.id, c: 'news', t: fill('it\'s official 🤍 @{mh}', nm), k: 'fan', ab: ['me'], img: img, mag: 2 });
      posts.push({ a: 'tea', c: 'rum', t: fill('IT\'S OFFICIAL: {her} just posted {me}. The internet is not okay. 💕', nm), k: 'rumor', ab: ['me'], mag: 1.6 });
      r.f.pub = 1;
    }
    if (sc.k === 'drama') posts.unshift({ a: 'starwatch', c: 'rum', t: fill('👀 {her} spotted at a late dinner with {man} in West Hollow. Where\'s {me}?', { her: c.name, man: MEN[sc.man] || 'a mystery man', me: P.name }), k: 'rumor', ab: ['me'], mag: 1.5 });
    if (ev.indexOf('engaged') >= 0) { posts.push({ a: 'c:' + c.id, c: 'news', t: 'I SAID YES 💍🤍', k: 'fan', ab: ['me'], img: img, mag: 3 }); posts.push({ a: 'tea', c: 'rum', t: fill('ENGAGED!!! {me} proposed to {her} tonight. The ring is visible from space 💍', nm), k: 'rumor', ab: ['me'], mag: 2 }); r.f.pub = 1; }
    if (ev.indexOf('declined') >= 0 && r.f.pub) posts.push({ a: 'starwatch', c: 'rum', t: fill('Sources say {me} proposed to {her}... and she said NOT YET. 😬', nm), k: 'rumor', ab: ['me'], mag: 2 });
    if (ev.indexOf('married') >= 0) {
      var T = S().myTeam(st);
      posts.push({ a: 'c:' + c.id, c: 'news', t: fill('Mr. & Mrs. 🤍 forever starts today. @{mh}', nm), k: 'fan', ab: ['me'], img: { m: 'ext', x: 'date', v: 'chapel', c: c.id }, mag: 3 });
      if (T) posts.push({ a: 't:' + T.id, c: 'news', t: fill('Congratulations to {me} and {her} on their wedding! 🤍', nm), k: 'team', ab: ['me'] });
    }
    if (ev.indexOf('baby') >= 0) { var T2 = S().myTeam(st); if (T2) posts.push({ a: 't:' + T2.id, c: 'news', t: fill('Welcome to the family, little one! Congratulations {me} and {her}! 🍼', nm), k: 'team', ab: ['me'] }); }
    if (posts.length) D.twPost(st, 'love:' + r.id + ':' + r.n, posts);
    var text = sc.k === 'propose' ? (ev.indexOf('engaged') >= 0 ? 'You\'re engaged.' : 'She said not yet.') : sc.k === 'ask' ? (r.f.gf ? c.first + ' is your girlfriend.' : 'Not yet.') : null;
    var res = { chem0: Math.round(chem0), chem: Math.round(r.chem), d: Math.round(r.chem - chem0), fx: chips, ev: ev, text: text, rel: relView(st) };
    L.cur = null;
    return res;
  }
  // bring her to the game you go watch from courtside: a date, and everybody sees it
  function courtsideDate(st) {
    var L = ensure(st), r = L.rel; if (!r) return null;
    var c = byId(st, r.id), d = tagD(c, 'bold', L) + 2;
    r.chem = clamp(r.chem + d, 0, 100); r.n++; r.last = dayN(st); r.lastN = offN(st); if (!r.f.pub) r.f.pub = 1;
    r.step = r.f.married ? 'married' : r.f.engaged ? 'engaged' : r.f.gf ? 'gf' : r.n >= 2 ? 'dating' : 'talking';
    var DD = Dy().ensure(st); DD.dated = 1; DD.dateAtt = 1;
    return { d: d, name: c.first };
  }
  // a text, once an off day
  var TEXTS = {
    early: [['her', 'what are you doing'], ['me', 'thinking about what to text you'], ['her', 'this is a good start']],
    early2: [['her', 'my driver just asked if "the tall one" is coming over'], ['me', 'tell him the tall one says hi'], ['her', '🙄 he says hi back']],
    gf: [['her', 'come over after practice?'], ['me', 'say less'], ['her', 'bring snacks. the good ones']],
    gf2: [['her', 'I miss you and I saw you this morning'], ['me', 'that\'s crazy because same']],
    wife: [['her', 'the dog ate your shoe. the expensive one'], ['me', 'which one'], ['her', 'you know which one'], ['me', '💔']],
    wife2: [['her', 'proud of you. that\'s it. that\'s the text 🤍']]
  };
  function text(st) {
    var L = ensure(st), r = L.rel; if (!r) return null;
    if (L.texted === offN(st)) return { err: 'You already texted today. Don\'t be weird about it.' };
    L.texted = offN(st);
    var c = byId(st, r.id), k = r.f.married ? (chance(L, 0.5) ? 'wife' : 'wife2') : r.f.gf ? (chance(L, 0.5) ? 'gf' : 'gf2') : (chance(L, 0.5) ? 'early' : 'early2');
    var d = 2 + Math.floor(R(L) * 3); r.chem = clamp(r.chem + d, 0, 100);
    return { msgs: TEXTS[k], d: d, name: c.first };
  }
  function breakUp(st, why) {
    var L = ensure(st), r = L.rel; if (!r) return null;
    var c = byId(st, r.id), P = st.player, nm = { me: P.name, her: c.name };
    L.ex.push(r.id); L.hist.unshift({ id: r.id, n: r.n, s: st.season, why: why || 'you' }); L.rel = null; L.cur = null;
    var posts = [];
    if (r.f.pub) {
      posts.push({ a: 'tea', c: 'rum', t: fill(why === 'her' ? '💔 {her} and {me} are DONE. She unfollowed him at 3 AM. Sources say she ended it.' : '💔 {me} and {her} have split. Sources close to the couple say it was his call.', nm), k: 'rumor', ab: ['me'], mag: 1.8 });
      posts.push({ a: 'c:' + c.id, c: 'news', t: pick(L, ['new chapter. 🕊️', 'protect your peace.', 'some things just run their course. grateful for all of it.']), k: 'fan' });
    }
    if (posts.length) Dy().twPost(st, 'split:' + r.id + ':' + r.n, posts);
    if (r.f.married) { var half = Math.round((P.cash || 0) * 0.15); P.cash = (P.cash || 0) - half; }
    return { name: c.name };
  }

  // ------------------------------------------------------------------ the days going by
  function onDay(st) {
    var L = ensure(st); refresh(st);
    var r = L.rel; if (!r) return;
    if (r.f.preg && r.due != null && offN(st) >= r.due) r.born = 1;
  }
  // the end of an off day: a relationship you don't show up for cools off. Returns what happened (for the morning).
  function endDay(st, D) {
    var L = ensure(st), r = L.rel; if (!r) return null;
    var c = byId(st, r.id), out = null;
    if (!D.dated) {
      var dec = r.f.married ? 1 : r.f.engaged ? 2 : r.f.gf ? 3 : r.n === 0 ? 9 : 5;
      if (L.texted === offN(st)) dec = Math.max(0, dec - 2);
      r.chem = clamp(r.chem - dec, r.f.married ? 20 : 0, 100);
    }
    if (r.n === 0 && offN(st) - r.sinceN >= 3) { out = { k: 'unmatch', t: c.name + ' unmatched you. You never asked her out.' }; L.ex.push(r.id); L.rel = null; return out; }
    if (!r.f.married && r.chem <= 8) { breakUp(st, 'her'); out = { k: 'split', t: c.name + ' ended it. "You\'re never around."' }; }
    return out;
  }
  // something you did at night reached her (Days: the club)
  function event(st, k) {
    var L = ensure(st), r = L.rel; if (!r) return;
    if (k === 'club') { r.f.caught = 1; r.ch.caught = 0; r.chem = clamp(r.chem - 10, 0, 100); }
  }
  // you met someone (a gala, the club, a music video): she's at the top of your Findr deck with better odds
  function spark(st) {
    var L = ensure(st), d = dayN(st), all = cast(st).filter(function (c) { return !(L.rel && L.rel.id === c.id) && L.ex.indexOf(c.id) < 0 && !L.spark[c.id]; });
    if (!all.length) return null;
    var p = power(st), near = all.filter(function (c) { return Math.abs(c.fame - p) < 30; }), c = pick(L, near.length ? near : all);
    L.spark[c.id] = d; delete L.seen[c.id]; delete L.liked[c.id];
    return { id: c.id, name: c.name, job: c.job };
  }
  function pickSinger(st) {
    var L = ensure(st), all = cast(st).filter(function (c) { return c.arc === 'star' && !(L.rel && L.rel.id === c.id) && L.ex.indexOf(c.id) < 0; });
    if (!all.length) return null; var c = pick(L, all);
    return { id: c.id, name: c.name, job: c.job, fol: c.fol };
  }
  function boost(st, id, why) { var L = ensure(st); if (L.rel && L.rel.id === id) { L.rel.chem = clamp(L.rel.chem + 8, 0, 100); return; } L.spark[id] = dayN(st); delete L.seen[id]; delete L.liked[id]; }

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
    none: ['Who is the most eligible bachelor in the Hardwood League right now? We\'ll wait 👀', '{me} spotted alone at a steakhouse. Again. Ladies? 👀'],
    early: ['Blind item: which rookie point guard has been seen leaving a {job}\'s building at 1 AM? 👀', 'Somebody\'s been liking a lot of {her}\'s photos at 2 AM... 👀 @{mh}'],
    pub: ['{me} and {her} spotted at a farmers market. Matching hats. We\'re sick 🤢💕', 'Is {her} at the game tonight? Asking for {f} people.', 'Sources: {me} and {her} are already talking about moving in 🏡'],
    gf: ['{her} wearing {me}\'s jersey to brunch. Power couple behavior.', 'Sources say {me} has been ring shopping 💍👀', '{her} posted a photo from {me}\'s couch. We see the trophy case, ma\'am.'],
    engaged: ['Wedding planners are reportedly FIGHTING to plan {her} and {me}\'s wedding 💒', 'Spotted: {her} trying on wedding dresses. Allegedly. 👰'],
    married: ['{me} and {her} out for date night. Married and still disgustingly cute.', 'Is {her} PREGNANT? Fans think she\'s hiding something in her latest post 👀']
  };
  function tweetDay(st, D) {
    var L = ensure(st), P = st.player, r = L.rel, c = r ? byId(st, r.id) : null, all = cast(st), posts = [], k = offN(st), rr = rng(L.seed + k * 31);
    // two celebrities post about their lives
    for (var i = 0; i < 2; i++) { var x = all[Math.floor(rr() * all.length)], pl = CPOST[x.job] || CPOST[x.arc] || CPOST.star; posts.push({ a: 'c:' + x.id, c: 'news', t: pl[Math.floor(rr() * pl.length)], k: 'fan', mag: 0.8 }); }
    var mk = Object.keys(MPOST), m = mk[Math.floor(rr() * mk.length)];
    if (rr() < 0.5) posts.push({ a: m, c: 'news', t: MPOST[m][Math.floor(rr() * MPOST[m].length)], k: 'fan', mag: 0.8 });
    var nm = { me: P.name, mh: handleOf(P.name), her: c ? c.name : '', job: c ? c.job.toLowerCase() : '', f: c ? bigN(c.fol) : '' };
    var tier = !r ? 'none' : r.f.married ? 'married' : r.f.engaged ? 'engaged' : r.f.gf && r.f.pub ? 'gf' : r.f.pub ? 'pub' : 'early';
    if (rr() < (r ? 0.6 : 0.25)) posts.push({ a: rr() < 0.5 ? 'tea' : 'starwatch', c: 'rum', t: fill(GOSSIP[tier][Math.floor(rr() * GOSSIP[tier].length)], nm), k: 'rumor', ab: ['me'] });
    // her own posts about you once it's public
    if (r && r.f.pub && rr() < 0.4) posts.push({ a: 'c:' + c.id, c: 'news', t: fill(r.f.married ? ['home 🤍', 'my husband made breakfast. it was cereal. I\'m proud of him'][Math.floor(rr() * 2)] : ['🤍', 'him. @{mh}', 'date night 🍷'][Math.floor(rr() * 3)], nm), k: 'fan', ab: ['me'], img: rr() < 0.6 ? { m: 'ext', x: 'date', v: FREE_V[Math.floor(rr() * FREE_V.length)], c: c.id } : null });
    Dy().twPost(st, 'cel:' + k, posts.filter(function (p) { if (!p.img) delete p.img; return true; }));
  }
  // after your game: she posts about it (once you're public)
  function afterGame(st, night) {
    var L = ensure(st), r = L.rel; if (!r || !r.f.pub || !night || !night.my || night.my.sat) return;
    var c = byId(st, r.id), won = night.my.sa > night.my.sb, pts = night.my.line ? night.my.line.pts : 0, mh = handleOf(st.player.name), rr = rng(L.seed + (night.key ? hash(night.key) : 1));
    if (rr() > (pts >= 25 || !won ? 0.6 : 0.35)) return;
    var t = pts >= 30 ? ['THAT\'S MY MAN 🔥🔥 ' + pts + ' PIECE @' + mh, 'he really did that. ' + pts + ' points. I\'m screaming'] : won ? ['W 🤍 @' + mh, 'so proud of you', 'my favorite player 🏀🤍'] : ['proud of you always. next one 🤍', 'rough night. still my MVP'];
    Dy().twPost(st, 'her:' + (night.key || dayN(st)), [{ a: 'c:' + c.id, c: 'news', t: t[Math.floor(rr() * t.length)], k: 'fan', ab: ['me'] }]);
  }
  function acct(st, id) {
    var c = byId(st, id); if (!c) return null;
    return { id: 'c:' + id, name: c.name + (c.fame >= 80 ? ' ✨' : ''), handle: c.handle, tier: 'celeb', ver: c.fame >= 25 ? 'blue' : null, fol: c.fol, av: { k: 'celeb', id: id }, color: G().css(c.lk.tc),
      title: c.job.toUpperCase(), bio: c.job + ' · ' + c.from + '. ' + c.bio.split('. ')[0].replace(/\.$/, '') + '.' };
  }
  function dirIds(st) { return cast(st).map(function (c) { return 'c:' + c.id; }); }
  // her Findr photo, cropped to a square for Tweeter
  var AV = {};
  function avatar(st, id) {
    var c = byId(st, id); if (!c) return null;
    var k = c.id + ':' + JSON.stringify(c.lk); if (AV[k]) return AV[k];
    var src = G().portrait(c.lk), cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    var g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(src, 14, 10, 68, 68, 0, 0, 64, 64);
    AV[k] = cv; return cv;
  }
  // a photo of the two of you (Tweeter img { m: 'ext', x: 'date', v: venue, c: id }), 320x200
  function photo(st, m) {
    var c = byId(st, m.c); if (!c) return null;
    var cv = document.createElement('canvas'); cv.width = 320; cv.height = 200;
    var g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(G().venue(m.v || 'rooftop', hash(m.c)), 0, 0, 320, 200);
    var sp = HR.Sprites, T = S().myTeam(st), kit = { primary: T ? T.primary : '#c00', secondary: T ? T.secondary : '#fff', number: '' };
    try {
      var her = sp.player(G().bodyLook(c.lk, c.h), kit, 'idle', 0), myL = HR.Designer && HR.Designer.street ? HR.Designer.street(st.player.look) : Object.assign({}, st.player.look, { casual: true });
      var me = sp.player(myL, kit, 'idle', 0), k = 2.2;
      g.drawImage(me, 130 - me.width * k / 2, 196 - me.height * k, me.width * k, me.height * k);
      g.drawImage(her, 190 - her.width * k / 2, 196 - her.height * k, her.width * k, her.height * k);
    } catch (e) { warn(e); }
    return cv;
  }
  function look(st, id) { var c = byId(st, id); return c ? c.lk : null; }
  // her body in the 3D house (the couch) once she's moved in
  function house(st) { var L = ensure(st), r = L.rel; if (!r || !(r.f.moved || r.f.married)) return null; var c = byId(st, r.id); return { look: G().bodyLook(c.lk, c.h), name: c.first, kids: L.kids.length }; }

  HR.Love = { ensure: ensure, cast: cast, byId: byId, power: power, odds: oddsOf, oddsWord: oddsWord, deck: deck, swipe: swipe, buyGold: buyGold,
    rel: relView, status: status, planDate: planDate, endDate: endDate, courtsideDate: courtsideDate, text: text, breakUp: breakUp, canPropose: canPropose, RINGS: RINGS,
    onDay: onDay, endDay: endDay, event: event, spark: spark, pickSinger: pickSinger, boost: boost, tweetDay: tweetDay, afterGame: afterGame,
    acct: acct, dirIds: dirIds, avatar: avatar, photo: photo, look: look, house: house, MEN: MEN };
})();
