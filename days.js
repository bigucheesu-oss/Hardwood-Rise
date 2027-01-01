// Hardwood Rise — HR.Days (v46, Shine: "make a actual schedule for games, players play like every other day").
// The season's calendar. Your team plays every other day: the day after a game (or a game you sat out) is an OFF DAY,
// spent at your house. v77 (Shine: "every off day you can only train ... or practice, and every off day there will be a
// extra option"): an off day is one block of work (the gym or practice, slots.day) and one invite (slots.night): a run at
// the park with a teammate, a date, your agent, a game to watch. Then you go to sleep and the next day is a game day. Half of the next night's league slate is
// played on the off day instead (sim.js playSlateGame), so there are real games to go and watch from courtside seats.
// Plain JS, no DOM (offday.js draws it). State: st.days, saved with the career.
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined';
  var HR = isBrowser ? (window.HR = window.HR || {}) : {};
  function S() { return isBrowser ? HR.Sim : null; }
  function En() { return isBrowser ? HR.Endorse : null; }
  function Mo() { return isBrowser ? HR.Money : null; }
  function Lv() { return isBrowser ? HR.Love : null; }
  function TW() { return isBrowser ? HR.Tweeter : null; }
  function FO() { var s = S(); return (s && s.FO) || (isBrowser ? HR.FO : null); }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function R(D) { var x = (D.r = (D.r + 0x6D2B79F5) >>> 0), t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function ri(D, a, b) { return a + Math.floor(R(D) * (b - a + 1)); }
  function pick(D, a) { return a[Math.floor(R(D) * a.length)]; }
  function chance(D, p) { return R(D) < p; }
  function CH() { return (typeof HR !== 'undefined' && HR && HR.Challenge) || null; }   // v170 a run with somebody off another team
  function Mu() { return (typeof HR !== 'undefined' && HR && HR.Songs) || null; }   // v87 the music career
  function pace(st) { var s = S(); return s && s.seasonPace ? s.seasonPace(st) : 1; }
  function first(n) { return String(n || '').split(' ')[0]; }
  function sur(n) { var p = String(n || '').split(' '); return p[p.length - 1]; }
  function usd(n) { n = Math.round(+n || 0); var a = Math.abs(n), s = n < 0 ? '−$' : '$'; if (a >= 1e6) return s + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M'; if (a >= 1e4) return s + Math.round(a / 1e3) + 'K'; if (a >= 1e3) return s + (a / 1e3).toFixed(1).replace(/\.0$/, '') + 'K'; return s + a; }
  function bigN(n) { n = Math.round(+n || 0); var a = Math.abs(n); return a >= 1e6 ? (n / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M' : a >= 1e3 ? (n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n); }
  function fill(t, m) { return String(t).replace(/\{(\w+)\}/g, function (a, k) { return m && m[k] != null ? m[k] : a; }); }

  // ------------------------------------------------------------------ state
  function ensure(st) {
    if (!st || !st.player) return null;
    var D = st.days;
    if (!D || D.v !== 1) {
      D = st.days = { v: 1, r: hash((st.player.name || '') + ':days:' + (st.rng || 0)), s: st.season, day: 1, off: 0, slots: null, games: [], tips: [],
        used: {}, cd: {}, log: [], ag: null, agSeen: 0, agLast: -99, bh: {}, chem: {}, st: { att: 0, hang: 0, expo: 0, give: 0, dates: 0 }, last: null, risk: [] };
      var played = (st.schedule || []).filter(function (g) { return g.played; }).length;
      D.day = st.phase === 'regular' ? played * 2 + 1 : 1;
    }
    if (D.s !== st.season) { D.s = st.season; D.day = 1; D.off = 0; D.games = []; D.ag = null; D.used = {}; D.slots = null; }
    if (st.phase === 'offseason') { D.off = 0; D.ag = null; }
    if (D.ln == null) {   // v77: a save from before the two-part off day (your love life's own clock starts where it was)
      D.ln = D.n || 0; D.lx = LOVE_EVERY - 1; D.ex = null;
      D.lday = D.off && st.love && (st.love.book || []).some(function (b) { return b.n === D.ln; }) ? 1 : 0;
      if (D.slots) D.slots.day = Math.min(1, D.slots.day);
      if (D.ag && D.ag.when === 'day') D.ag.when = 'night';
    }
    return D;
  }
  // v77: one off day in this many is a date night. Nothing about your love life moves on the others
  var LOVE_EVERY = 4;
  function phaseOK(st) { return st && (st.phase === 'regular' || st.phase === 'playoffs'); }
  function nextG(st) { var s = S(); try { return s ? s.nextGame(st) : null; } catch (e) { return null; } }
  function isOff(st) { var D = ensure(st); return !!(D && D.off && phaseOK(st) && nextG(st)); }

  // ------------------------------------------------------------------ the day after a game: an off day begins
  var TIPS = ['7:00 PM', '7:00 PM', '7:30 PM', '7:30 PM', '8:00 PM', '8:30 PM', '9:00 PM', '10:00 PM', '10:30 PM'];
  function afterGame(st, night, result) {
    try { if (Mu()) Mu().afterGame(st, night); } catch (e) { warn(e); }
    var D = ensure(st); if (!D) return;
    try { var LV = Lv(); if (LV && LV.afterGame) LV.afterGame(st, night); } catch (e) { warn(e); }
    D.last = night && night.my ? { us: night.my.sa, them: night.my.sb, opp: night.my.b, sat: !!night.my.sat, po: !!night.po, label: night.label || '', pts: night.my.line ? night.my.line.pts : null,
      line: night.my.line || null, rep: night.my.rep || null } : null;   // v77 what went right and wrong, for practice (practice.js)
    if (!phaseOK(st) || !nextG(st)) { D.off = 0; return; }
    D.day++;
    startOff(st);
  }
  function startOff(st) {
    var D = ensure(st), s = S();
    D.off = 1; D.slots = { day: 1, night: 1 }; D.used = {}; D.dated = 0; D.dateAtt = 0; D.watched = null; D.games = []; D.tips = []; D.res = {}; D.n = (D.n || 0) + 1; D.ex = null; D.ag = null; D.prac = null; D.work = null;
    D.lx = (D.lx == null ? LOVE_EVERY : D.lx) - 1; D.lday = D.lx <= 0 ? 1 : 0; if (D.lday) { D.lx = LOVE_EVERY; D.ln++; }
    // half of tomorrow's league slate is played tonight
    if (st.phase === 'regular' && s && s.weekSlate) {
      var sl = null; try { sl = s.weekSlate(st); } catch (e) { sl = null; }
      if (sl && sl.games) {
        var hold = {}; try { hold = CH() ? CH().holds(st, D.n) : {}; } catch (e) { warn(e); }   // v170 a man you have plans with is off today too
        sl.games.forEach(function (gm, i) { if (i % 2 === 0 && !gm[3] && !hold[gm[0]] && !hold[gm[1]]) { gm[5] = 1; D.games.push(i); } });
        D.key = sl.key;
        D.tips = D.games.map(function (x, i) { return TIPS[Math.min(TIPS.length - 1, Math.floor(i * TIPS.length / Math.max(1, D.games.length)))]; });
      }
    }
    // the cooldowns tick
    Object.keys(D.cd).forEach(function (k) { D.cd[k] = Math.max(0, D.cd[k] - 1); if (!D.cd[k]) delete D.cd[k]; });
    var L = Lv(), dn = null;
    if (D.lday) { try { if (L && L.onDay) L.onDay(st); dn = L && L.nightOf ? L.nightOf(st) : null; } catch (e) { warn(e); } }
    var bk = null; try { if (Mu()) { Mu().onDay(st); bk = Mu().tonight(st); } } catch (e) { warn(e); }
    try { if (CH()) CH().onDay(st, !!(dn && dn.plan) || !!bk); } catch (e) { warn(e); }
    if (!(dn && dn.plan) && !bk && !(CH() && CH().due(st))) D.ag = rollAgent(st);   // a promise to her comes first; your agent can call another day
    D.ex = rollExtra(st);
  }
  // what's left of today
  function slotsLeft(st) { var D = ensure(st); return D && D.off && D.slots ? { day: D.slots.day, night: D.slots.night } : { day: 0, night: 0 }; }
  function canUse(st, when) {
    var L = slotsLeft(st);
    if (when === 'free') return true;
    if (when === 'night') return L.night > 0;
    return L.day > 0;
  }
  function useSlot(st, when) {
    var D = ensure(st); if (!D || !D.slots || when === 'free') return true;
    if (when === 'night') { if (D.slots.night <= 0) return false; D.slots.night--; return true; }
    if (D.slots.day <= 0) return false; D.slots.day--; return true;
  }
  // GO TO SLEEP: the rest of tonight's games are played, you get your energy back, tomorrow is a game day
  function sleep(st) {
    var D = ensure(st), s = S(), out = { results: [], energy: 0 };
    if (!D || !D.off) return out;
    (D.games || []).forEach(function (idx) {
      var r = null; try { r = s.playSlateGame(st, idx); } catch (e) { warn(e); }
      var sl = st.slate && st.slate.games && st.slate.games[idx];
      if (sl && sl[4]) out.results.push({ a: sl[0], b: sl[1], sa: sl[4].sa, sb: sl[4].sb, home: sl[2] });
    });
    var P = st.player, e0 = P.energy, gain = 22 + D.slots.day * 18 + D.slots.night * 6;
    P.energy = clamp(Math.round(P.energy + gain), 0, 100); out.energy = P.energy - e0;
    // an agent request left unanswered just lapses
    if (D.ag && !D.ag.done) { D.ag = null; }
    try { var L = Lv(); if (D.lday && L && L.endDay) out.love = L.endDay(st, D); } catch (e) { warn(e); }
    try { var L2 = Lv(); if (D.lday && L2 && L2.tweetDay) L2.tweetDay(st, D); } catch (e) { warn(e); }
    try { if (Mu()) out.laz = Mu().endDay(st); } catch (e) { warn(e); }
    try { if (CH()) out.chal = CH().endDay(st); } catch (e) { warn(e); }
    riskCheck(st, out);
    D.off = 0; D.day++; D.slots = null; D.ex = null; D.lday = 0;
    D.log.unshift({ d: D.day - 1, k: 'sleep', e: out.energy }); if (D.log.length > 30) D.log.length = 30;
    return out;
  }
  function warn(e) { if (typeof console !== 'undefined') console.warn('days', e); }

  // ------------------------------------------------------------------ effects
  // fx: { cash, fansP (a share of your fans), fans (flat), haters, image (goodwill), coach, gm, energy, xp, fame, brand: {key, d, b}, chem: {pid: d} }
  // v74: an 82-game season has 3.4 times the off days, so what one of them does for your fans, name and standing is scaled to
  // match (Sim.seasonPace). full: things that come round as often as ever in a season (your agent's calls) count in full
  function apply(st, fx, why, full) {
    var P = st.player, out = [];
    if (!fx) return out;
    var K = full ? 1 : pace(st);
    if (K !== 1) {
      fx = Object.assign({}, fx);
      ['fansP', 'fans', 'image'].forEach(function (k) { if (fx[k]) fx[k] *= K; });
      if (fx.haters) fx.haters = fx.haters > 0 ? Math.ceil(fx.haters * K) : Math.floor(fx.haters * K);
      if (fx.fame) fx.fame = chance(ensure(st), Math.abs(fx.fame) * K) ? (fx.fame > 0 ? 1 : -1) : 0;
    }
    if (fx.cash) { var c = Math.round(fx.cash); P.cash = Math.round((+P.cash || 0) + c); out.push({ k: 'cash', v: c, t: (c >= 0 ? '+' : '') + usd(c) }); }
    var df = 0;
    if (fx.fansP) df += Math.round((+P.fans || 0) * fx.fansP);
    if (fx.fans) df += Math.round(fx.fans);
    if (df) { P.fans = Math.max(0, Math.min(25000000, Math.round((+P.fans || 0) + df))); out.push({ k: 'fans', v: df, t: (df >= 0 ? '+' : '−') + bigN(Math.abs(df)) + ' fans' }); }
    if (fx.haters) { var h = Math.round(fx.haters); P.haters = Math.max(0, Math.round((+P.haters || 0) + h)); out.push({ k: 'haters', v: h, t: (h >= 0 ? '+' : '−') + bigN(Math.abs(h)) + ' haters' }); }
    if (fx.fame) { P.fame = clamp((+P.fame || 0) + fx.fame, 0, 100); }
    if (fx.image) { var E = En(); if (E) { var EE = E.ensure(st); EE.gw = clamp((EE.gw || 0) + fx.image, -10, 14); } out.push({ k: 'image', v: fx.image, t: (fx.image > 0 ? 'Image ▲' : 'Image ▼') }); }
    if (fx.energy) { var e0 = P.energy; P.energy = clamp(Math.round(P.energy + fx.energy), 0, 100); var de = P.energy - e0; if (de) out.push({ k: 'energy', v: de, t: (de > 0 ? '+' : '') + de + ' energy' }); }
    if (fx.xp) { var s = S(); try { var xv = s.xpAmt ? s.xpAmt(st, fx.xp) : fx.xp, lv = s.addXP(st, xv); out.push({ k: 'xp', v: xv, t: '+' + xv + ' XP' }); if (lv) out.push({ k: 'lv', v: lv, t: 'LEVEL ' + lv + '!' }); } catch (e) { warn(e); } }
    var F = FO();
    ['coach', 'gm'].forEach(function (w) {
      if (!fx[w] || !F || !st.fo || !F.relAdj) return;
      var r = 0; try { r = F.relAdj(st, w, fx[w], why || null, !why, K); } catch (e) { r = 0; }
      if (Math.abs(r) >= 0.3 * K) out.push({ k: w, v: r, t: (w === 'gm' ? 'GM ' : 'Coach ') + (r > 0 ? '▲' : '▼') });
    });
    if (fx.brand) {
      var D = ensure(st), k = fx.brand.key, b0 = D.bh[k] == null ? 70 : D.bh[k];
      D.bh[k] = clamp(b0 + fx.brand.d, 0, 100);
      var E2 = En(); if (E2 && fx.brand.b) { try { var EE2 = E2.ensure(st); if (EE2.rel[fx.brand.b]) EE2.rel[fx.brand.b].v = clamp((EE2.rel[fx.brand.b].v || 0) + fx.brand.d * 0.6, -100, 100); } catch (e) { warn(e); } }
      out.push({ k: 'brand', v: fx.brand.d, t: (fx.brand.name || 'Brand') + ' health ' + (fx.brand.d > 0 ? '▲' : '▼') + ' ' + Math.round(D.bh[k]) });
    }
    if (fx.chem) { var D2 = ensure(st); Object.keys(fx.chem).forEach(function (pid) { D2.chem[pid] = clamp((D2.chem[pid] || 20) + fx.chem[pid], 0, 100); }); }
    return out;
  }

  // ------------------------------------------------------------------ the people around you
  function mates(st, n) {
    var s = S(), t = s && s.myTeam(st); if (!t) return [];
    var D = ensure(st);
    return t.roster.slice().sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); }).slice(0, n || 6).map(function (p) {
      return { id: p.id, name: p.name, first: first(p.name), last: p.last || sur(p.name), look: p.look, number: p.number, pos: p.pos, chem: Math.round(D.chem[p.id] == null ? 20 : D.chem[p.id]), star: !!(p.star || p.superstar) };
    });
  }
  function chemWord(v) { return v >= 85 ? 'BROTHERS' : v >= 65 ? 'TIGHT' : v >= 45 ? 'COOL' : v >= 25 ? 'TEAMMATES' : 'STRANGERS'; }
  function teamChem(st) { var m = mates(st, 8); if (!m.length) return 0; return Math.round(m.reduce(function (a, x) { return a + x.chem; }, 0) / m.length); }

  // ------------------------------------------------------------------ activities
  // when: 'day' (the work: gym or practice), 'night' (the day's one invite), 'free' (no block). en: energy it costs. cd: off days before it can be done again.
  var HANGS = {
    games: { name: 'Video games at your place', ico: '🎮', lines: ['{M} talks trash for two straight hours and still loses the last game.', 'You and {M} run it back until 3 AM. Nobody admits who won.', '{M} brings his own controller. "It\'s lucky," he says. It is not.'] },
    bowl: { name: 'Bowling night', ico: '🎳', lines: ['{M} bowls a 71 and blames the shoes. You frame the score sheet.', 'Two seven-footers in rental shoes. The whole alley is filming.', '{M} gets a strike, then celebrates like it was a game-winner.'] },
    park: { name: '1v1 at the park', ico: '🏀', lines: ['You and {M} go one on one at the park, first to 11. Half the neighbourhood shows up to watch.', 'Two pros on the blacktop. The crowd round the fence never stops talking.', '{M} talked trash the whole way there. The court sorted it out.'] },   // v48 a real 1v1 (actscene -> ui startStreet)
    food: { name: 'Late-night food run', ico: '🍔', lines: ['{M} knows a spot. It is, honestly, the best burger in the city.', 'You and {M} talk about everything except basketball. Feels good.', '{M} orders for the table. Nobody asked him to. He nailed it.'] },
    barber: { name: 'Barbershop', ico: '💈', lines: ['The barbershop debate: {M} says he\'s top ten. The whole shop disagrees.', 'Fresh cuts. {M} tips the barber more than you. It becomes a whole thing.', 'The old heads at the shop roast you both for an hour. Worth it.'] }
  };
  var ACTS = [
    { id: 'mates', ico: '🤝', name: 'Hang out with teammates', sub: 'Chemistry, fans', when: 'night', en: 8, need: 'mate' },
    { id: 'train', ico: '🏋️', name: 'Workout', sub: 'XP, a chance to raise a rating', when: 'day', en: 20, ui: 'train' },
    { id: 'chal', ico: '🏀', name: '1-on-1 at the park', sub: 'A player off another team', when: 'night', en: 8, need: 'chal' },   // v170 challenge.js
    { id: 'film', ico: '📼', name: 'Film room', sub: 'Study tomorrow\'s opponent. XP', when: 'night', en: 4 },
    { id: 'spa', ico: '🧖', name: 'Recovery spa', sub: 'Ice bath, massage. Energy', when: 'night', en: 0, cost: 2500 },
    { id: 'stream', ico: '🕹️', name: 'Stream video games', sub: 'Fans, a little money. Risky mouth', when: 'night', en: 5 },
    { id: 'volunteer', ico: '🧑‍🏫', name: 'Volunteer at the rec center', sub: 'Image, fans', when: 'night', en: 8 },
    { id: 'golf', ico: '⛳', name: 'Golf with the GM', sub: 'Your GM relationship', when: 'night', en: 6, cd: 3, fo: 1 },
    { id: 'coach', ico: '🍝', name: 'Dinner with Coach', sub: 'Your coach relationship', when: 'night', en: 4, cd: 3, fo: 1 },
    { id: 'club', ico: '🪩', name: 'Night out', sub: 'Fans. You might meet someone (or get caught)', when: 'night', en: 15, cost: 8000 },
    { id: 'mom', ico: '📞', name: 'Call home', sub: 'Free. Once a day', when: 'free', en: -4, once: 1 },
    { id: 'shop', ico: '🛍️', name: 'Go shopping', sub: 'The city: kicks, fits, ice, homes', when: 'free', en: 0, ui: 'city' }
  ];
  function actById(id) { for (var i = 0; i < ACTS.length; i++) if (ACTS[i].id === id) return ACTS[i]; return null; }
  function actView(st) {
    var D = ensure(st), P = st.player;
    return ACTS.map(function (a) {
      var why = null;
      if (a.fo && !st.fo) why = 'Not available';
      else if (a.once && D.used[a.id]) why = 'Done today';
      else if (a.cd && D.cd[a.id]) why = 'Again in ' + D.cd[a.id] + ' day' + (D.cd[a.id] === 1 ? '' : 's');
      else if (!canUse(st, a.when)) why = a.when === 'night' ? 'Your day is full' : 'You already got your work in';
      else if (a.en > 0 && P.energy < a.en) why = 'Too tired';
      else if (a.cost && (P.cash || 0) < a.cost) why = 'Need ' + usd(a.cost);
      return { id: a.id, ico: a.ico, name: a.name, sub: a.sub, when: a.when, en: a.en, cost: a.cost || 0, why: why, ui: a.ui || null, need: a.need || null };
    });
  }
  // run an activity. arg: for 'mates' { pid, kind }. Returns { ok, title, text, fx: [chips], ico } or { ok:false, why }
  // v47 perf (from the activity's own scene, actscene.js): { q 0..1 how well it went, fx (added), text (replaces the line),
  //   safe (the night out: you left early), noGaffe (the stream: chat picked your words for you) }
  function doAct(st, id, arg, perf) {
    var D = ensure(st), a = actById(id), P = st.player, s = S();
    if (!D || !D.off) return { ok: false, why: 'Activities are for off days.' };
    if (!a) return { ok: false, why: 'Unknown activity' };
    var v = actView(st).filter(function (x) { return x.id === id; })[0];
    if (v && v.why) return { ok: false, why: v.why };
    var fx = { energy: -a.en }, text = '', title = a.name, ico = a.ico, extra = null, nm = { me: first(P.name) };
    if (a.cost) fx.cash = -a.cost;
    if (id === 'mates') {
      var m = mates(st, 8).filter(function (x) { return arg && x.id === arg.pid; })[0] || mates(st, 1)[0];
      if (!m) return { ok: false, why: 'Nobody is around.' };
      var H = HANGS[arg && arg.kind] || HANGS.games, c0 = D.chem[m.id] == null ? 20 : D.chem[m.id];
      nm.M = m.first; text = fill(pick(D, H.lines), nm); title = H.name; ico = H.ico;
      var dc = ri(D, 9, 16) + (c0 < 40 ? 4 : 0); fx.chem = {}; fx.chem[m.id] = dc; fx.coach = 0.5; fx.fansP = 0.002 + R(D) * 0.002;
      D.st.hang++;
      extra = { mate: m.id, chem: clamp(c0 + dc, 0, 100), word: chemWord(clamp(c0 + dc, 0, 100)) };
      if (chance(D, 0.55)) twPost(st, 'hang:' + D.day + m.id, [{ a: 'p:' + m.id, c: 'news', t: fill(pick(D, ['{H} with {me} today {e}', 'me and {me} 🤝 {e}', 'off day. {H}. {me} still owes me $20 {e}', 'team bonding {e} @{hd}', '{me} said he was nice at this. he lied {e}']), { H: H.name.toLowerCase(), me: P.name, e: H.ico, hd: handle(P.name) }), k: 'fan', ab: ['me', 'p:' + m.id], img: { m: 'snap', pid: 'me', s: { games: 'game', bowl: 'bowl', park: 'city', food: 'food', barber: 'fit' }[arg && arg.kind] || 'city' } }]);
    } else if (id === 'chal') {   // v170 you and somebody off another team: what it was worth is challenge.js's call
      var ch = CH(), hp = ch && arg && ch.who(st, arg.pid), no = hp ? ch.canPlay(st, hp.id) : 'Nobody is there.'; if (no) return { ok: false, why: no };
      var rs = arg.res || { won: false, us: 0, them: 0 }, Z = ch.settle(st, hp.id, rs), sc = Math.max(rs.us, rs.them) + '-' + Math.min(rs.us, rs.them), ht = ch.teamOf(st, hp.id);
      Object.keys(Z.fx).forEach(function (k) { fx[k] = (fx[k] || 0) + Z.fx[k]; }); title = 'You vs ' + hp.name; text = '';
      extra = { rec: Z.rec.slice(), name: hp.name };
      if (!rs.quit) twPost(st, 'chal:' + D.day, [{ a: 'f:party', c: 'news', t: fill(pick(D, rs.won ? ['{me} just beat {him} {sc} at the park. I was THERE 😭🔥', '{me} {sc} over {him}. one on one. no refs. somebody check on {him}', 'the {T} are not going to like this video. {me} beat {him} {sc}'] :
        ['{him} beat {me} {sc} at the park tonight. respect for pulling up though', '{me} called out {him} and lost {sc} 💀 park footage is everywhere', '{him} vs {me} at the park. {sc}. best thing I have seen all year and it was free']), { me: P.name, him: hp.name, sc: sc, T: ht ? ht.name : 'other guys' }), k: rs.won ? 'fan' : 'meme', ab: ['me', 'p:' + hp.id] },
        { a: 'p:' + hp.id, c: 'news', t: fill(pick(D, rs.won ? ['{me} got me today. run it back', 'good run @{hd}. next one is mine', 'no excuses. {me} can hoop'] : ['light work at the park 🏀', '@{hd} good run. get home safe', 'the park stays undefeated. me too']), { me: P.name, hd: handle(P.name) }), k: 'fan', ab: ['me', 'p:' + hp.id] }]);
    } else if (id === 'film') {
      var ng = nextG(st), op = ng && ng.opp, star = op && op.roster ? op.roster.slice().sort(function (x, y) { return (y.ovr || 0) - (x.ovr || 0); })[0] : null;
      text = op ? pick(D, ['Three hours of {T} tape. {S} goes left off the catch almost every time.', 'You break down {T}\'s pick-and-roll coverage. They drop their bigs. That mid-range is open.', 'Film on {S}. He hates being picked up full court.']).replace('{T}', op.name).replace('{S}', star ? star.name : 'their star') : 'You rewatch your last game. You see things you didn\'t feel.';
      fx.xp = ri(D, 16, 28); fx.coach = 0.4;
    } else if (id === 'spa') {
      text = pick(D, ['Cold tub, hot tub, massage, nap. Your legs feel brand new.', 'A cryo chamber at -200°F. You will never complain about the weather again.']);
      fx.energy = 35;
    } else if (id === 'stream') {
      var f = +P.fans || 0, viewers = Math.round(200 + Math.sqrt(f) * (4 + R(D) * 6));
      fx.cash = Math.round(Math.sqrt(f) * (2 + R(D) * 4) / 10) * 10; fx.fansP = 0.004 + R(D) * 0.008;
      text = viewers.toLocaleString('en-US') + ' people watched you play for three hours. ';
      if (!(perf && perf.noGaffe) && chance(D, 0.16)) {
        fx.haters = Math.round(Math.max(40, f * (0.002 + R(D) * 0.004)));
        var gaffe = pick(D, ['You said the league\'s best center "can\'t guard a mailbox." With your mic on.', 'You rage-quit live and threw a controller. The clip has a remix.', 'You lost to a 12-year-old and called him a bot. He is now famous.']);
        text += gaffe; twPost(st, 'strm:' + D.day, [{ a: 'f:hater', c: 'meme', t: fill(pick(D, ['{me} streaming is the funniest thing on the internet rn 😭😭', 'bro really said that ON STREAM 💀 {me} delete your account', 'not {me} losing his mind on stream at a game for children']), { me: P.name }), k: 'meme', ab: ['me'] }]);
      } else text += pick(D, ['Chat was good to you. Somebody donated $500 for you to do a dance. You did the dance.', 'You hit a trick shot on stream. It\'s already a meme, the good kind.', 'Chill stream. You answered questions, played some ranked, plugged nothing.']);
    } else if (id === 'volunteer') {
      text = pick(D, ['You run a clinic for forty kids at the rec center. One of them crosses you over. You let him have it. (You didn\'t let him.)', 'You serve lunch at the shelter downtown. Nobody films it. That\'s the point.', 'You read to a second-grade class. They ask how tall you are 41 times.']);
      fx.image = 1.2; fx.fansP = 0.003; fx.coach = 0.3; D.st.give++;
    } else if (id === 'golf') {
      D.cd.golf = a.cd; var t = s.myTeam(st), gm = t && t.gm ? t.gm.name : 'the GM';
      text = pick(D, ['18 holes with ' + gm + '. You let him win. He knows. He respects it.', gm + ' talks roster plans on the back nine. You nod a lot.', 'You out-drive ' + gm + ' by 80 yards. He laughs. Mostly.']);
      fx.gm = 2.5;
    } else if (id === 'coach') {
      D.cd.coach = a.cd; var t2 = s.myTeam(st), cn = t2 && t2.coach ? t2.coach.name : 'Coach';
      text = pick(D, ['Dinner with ' + cn + '. Two hours, one napkin covered in plays.', cn + ' tells stories about his playing days. Some of them might be true.', cn + ' asks what you want from this season. Really asks.']);
      fx.coach = 2.5;
    } else if (id === 'club') {
      var L = Lv(), rel = L && L.status ? L.status(st) : null, f3 = +P.fans || 0;
      fx.fansP = 0.004 + R(D) * 0.004;
      if (perf && perf.safe) { text = 'You stay an hour, take some photos, and leave before anything happens. Mature.'; fx.fansP *= 0.5; }
      else if (rel && rel.serious && (perf && perf.caught != null ? perf.caught > 0 : chance(D, perf && perf.vip ? 0.55 : 0.4))) {   // v169 what happens is what you did in there
        text = 'A photo of you in VIP with a group of models is all over Tweeter by 2 AM. ' + rel.first + ' has seen it.';
        try { L.event(st, 'club'); } catch (e) { warn(e); }
      } else if (!rel || !rel.serious) {
        if ((perf && perf.met != null ? perf.met : chance(D, 0.3)) && L && L.spark) { var sp = L.spark(st); text = sp ? 'You end up talking to ' + sp.name + ' (' + sp.job + ') for an hour. She follows you on Tweeter before you leave. She might be on Findr…' : 'Big night. You get home at 4 AM.'; }
        else text = pick(D, ['Bottle service, a DJ shout-out, a photo with every person in the building. Big night.', 'You get home at 4 AM. The club played your name in a song. Somebody else\'s song. Still.']);
      } else text = 'You stay an hour, take some photos, and leave before anything happens. Mature.';
      if (perf && perf.caught != null ? perf.caught > 0 : !(perf && perf.safe) && chance(D, 0.15)) { fx.haters = Math.round(Math.max(30, f3 * 0.003)); text += ' Also: a blurry photo of you mid-dance is a meme now.'; }
      if (perf && perf.vip) fx.fansP *= 1.5;
      if (!(perf && perf.safe)) D.risk.push({ k: 'club', d: D.day });
    } else if (id === 'mom') {
      var o = P.origin || 'normal';
      text = pick(D, o === 'c_chosen' ? ['Your mom answers on the first ring. "Did you eat? Don\'t lie to me."', 'Your mom saw your last game. She has notes. Many notes.', 'Your mom tells you she\'s proud of you. Then asks when you\'re getting married.'] :
        ['You call home. Your family has watched every game. Twice.', 'Your little cousin wants your shoes. All of them.', 'Your grandma says you need to "pass the ball more." She\'s not wrong.']);
      D.used.mom = 1; fx.energy = 4;
    } else return { ok: false, why: 'That one opens elsewhere.' };
    if (perf) {   // v47 how it went: the good parts scale with it (x0.45 for a bad session .. x1.45 for a perfect one)
      var mq = 0.45 + clamp(perf.q == null ? 0.55 : +perf.q, 0, 1);
      ['xp', 'fansP', 'image', 'coach', 'gm'].forEach(function (k) { if (fx[k] > 0) fx[k] = Math.round(fx[k] * mq * 10000) / 10000; });
      if (fx.xp) fx.xp = Math.round(fx.xp);
      if (id === 'spa' && fx.energy > 0) fx.energy = Math.round(fx.energy * (0.55 + 0.6 * clamp(perf.q == null ? 0.6 : perf.q, 0, 1)));
      if (id === 'stream' && fx.cash > 0) fx.cash = Math.round(fx.cash * mq / 10) * 10;
      if (fx.chem) Object.keys(fx.chem).forEach(function (k) { fx.chem[k] = Math.round(fx.chem[k] * mq); if (extra && extra.mate === k) { extra.chem = clamp(c0 + fx.chem[k], 0, 100); extra.word = chemWord(extra.chem); } });
      if (perf.fx) Object.keys(perf.fx).forEach(function (k) { fx[k] = (fx[k] || 0) + perf.fx[k]; });
      if (perf.text) text = perf.text + (text && !perf.only && id !== 'film' && id !== 'mates' && id !== 'golf' && id !== 'spa' ? ' ' + text : '');
    }
    if (!useSlot(st, a.when)) return { ok: false, why: 'No time left today.' };
    D.used[id] = (D.used[id] || 0) + 1; if (a.when === 'night') exDone(st);
    var chips = apply(st, fx, id === 'coach' ? 'Dinner, just the two of you' : id === 'golf' ? 'A round of golf' : null);
    return { ok: true, title: title, ico: ico, text: text, fx: chips, extra: extra };
  }

  // ------------------------------------------------------------------ v77 the day's one invite
  // Every off day somebody wants something from you: { k, id, done } with k 'park' | 'hang' | 'watch' | 'date' | 'agent' |
  // 'act'. A date you promised comes first, then your agent on the phone, then (on a date night) whoever wants to see you.
  // Otherwise it's the team and the game: a run at the park more often than anything else.
  var ASK = { games: '{M} wants you over for video games', bowl: '{M} got a lane at the bowling alley', food: '{M} knows a burger spot', barber: '{M} is headed to the barbershop' };
  function rollExtra(st) {
    var D = ensure(st), L = Lv(), P = st.player, dn = null, ms = mates(st, 8), cash = +P.cash || 0, sw = 0;
    try { dn = D.lday && L && L.nightOf ? L.nightOf(st) : null; } catch (e) { warn(e); }
    if (dn && dn.plan) return { k: 'date', id: dn.id };
    try { if (Mu() && Mu().tonight(st)) return { k: 'studio', b: 1 }; sw = Mu() ? Mu().inviteW(st) : 0; } catch (e) { warn(e); }
    try { var cd = CH() && CH().due(st); if (cd) return { k: 'chal', id: cd.id }; } catch (e) { warn(e); }   // v170 the run you two agreed on
    if (D.ag && !D.ag.done) return { k: 'agent' };
    if (dn) return { k: 'date', id: dn.id };
    var ok = {}, gt = gamesToday(st).filter(function (g) { return !g.done; });
    actView(st).forEach(function (a) { ok[a.id] = !a.why; });
    if (P.energy < 38 && ok.spa && chance(D, 0.6)) return { k: 'act', id: 'spa' };
    var pool = [['park', ms.length ? 6 : 0], ['hang', ms.length ? 2.2 : 0], ['watch', gt.length ? 2.2 : 0], ['film', ok.film ? 1.6 : 0], ['coach', ok.coach ? 1.2 : 0], ['golf', ok.golf ? 0.7 : 0], ['spa', ok.spa ? 0.8 : 0], ['volunteer', ok.volunteer ? 0.8 : 0],
      ['stream', ok.stream ? 1.2 : 0], ['studio', canUse(st, 'night') ? sw : 0], ['club', ms.length && ok.club && cash > 40000 ? 0.4 : 0]];
    // v87 the producer: your night if you booked it, and he asks now and then (songs.js says how much he wants you up there)
    pool.forEach(function (x) { if (x[0] === D.exL && x[0] !== 'studio') x[1] *= x[0] === 'park' ? 0.45 : 0; });
    var tot = pool.reduce(function (a, x) { return a + x[1]; }, 0); if (!tot) return { k: 'act', id: 'mom' };
    var v = R(D) * tot, k = pool[0][0]; for (var i = 0; i < pool.length; i++) { v -= pool[i][1]; if (v <= 0) { k = pool[i][0]; break; } }
    D.exL = k;
    if (k === 'park' || k === 'hang' || k === 'club') {   // the ones you're close to ask more often, and not the same man twice running
      var c = ms.filter(function (m) { return m.id !== D.exM; }); if (!c.length) c = ms;
      var a1 = pick(D, c), b1 = pick(D, c), m = b1.chem > a1.chem ? b1 : a1; D.exM = m.id;
      return k === 'club' ? { k: 'act', id: 'club', pid: m.id } : { k: k, pid: m.id, kind: k === 'park' ? 'park' : pick(D, Object.keys(ASK)) };
    }
    if (k === 'studio') return { k: 'studio' };
    if (k === 'watch') {
      var s = S(), str = function (t) { return (t.roster || []).slice(0, 8).reduce(function (a, p) { return a + (p.ovr || 60); }, 0); }; void s;
      gt.sort(function (a, b) { return str(b.home) + str(b.away) - str(a.home) - str(a.away); });
      return { k: 'watch', idx: gt[chance(D, 0.7) ? 0 : ri(D, 0, gt.length - 1)].idx };
    }
    return { k: 'act', id: k };
  }
  function P0(st) { return +st.player.energy || 0; }
  function exDone(st) { var D = ensure(st); if (D && D.ex) D.ex.done = 1; }
  // what it says on the card: { k, ico, title, sub, look / c (whose face), why (why not now), done, ... }
  function extra(st) {
    var D = ensure(st); if (!D || !D.off) return null;
    if (!D.ex) D.ex = rollExtra(st);
    if (D.ex.k === 'act' && D.ex.id === 'studio') D.ex = { k: 'studio' };   // a save from before v87
    var X = D.ex, s = S(), t = s.myTeam(st), out = Object.assign({}, X), a, m, L = Lv();
    var av = function (id) { return actView(st).filter(function (q) { return q.id === id; })[0] || {}; };
    if (X.pid) { m = mates(st, 8).filter(function (q) { return q.id === X.pid; })[0]; if (!m) { D.ex = rollExtra(st); if (D.ex.pid === X.pid) return null; return extra(st); } out.mate = m; out.look = m.look; out.number = m.number; }   // (he was traded)
    if (X.k === 'park') { out.ico = '🏀'; out.title = m.name + ' wants to run 1s at the park'; out.sub = 'One on one, first to 11. Chemistry: ' + chemWord(m.chem).toLowerCase() + '.'; out.why = av('mates').why; }
    else if (X.k === 'hang') { out.ico = HANGS[X.kind].ico; out.title = fill(ASK[X.kind], { M: m.name }); out.sub = HANGS[X.kind].name + '. Builds chemistry.'; out.why = av('mates').why; }
    else if (X.k === 'watch') {
      var g = gamesToday(st).filter(function (q) { return q.idx === X.idx; })[0]; if (!g) { D.ex = null; D.games = []; return extra(st); }
      out.ico = '🎟️'; out.title = 'Courtside seats: ' + g.away.name + ' at ' + g.home.name; out.sub = 'Tonight, ' + g.tip + '. The best game on the slate.'; out.game = g; if (g.done) out.done = 1; out.why = canUse(st, 'night') ? null : 'Your day is full';
    }
    else if (X.k === 'date') {
      var v = L && L.view ? L.view(st, X.id) : null; if (!v) { D.ex = null; D.lday = 0; return extra(st); }
      out.ico = '💘'; out.c = v.c; out.title = v.plan ? 'Date night with ' + v.first : v.first + ' wants to go on a date'; out.sub = v.plan && v.plan.vn ? 'You promised her ' + v.plan.vn + '.' : v.label + '. Tonight.'; out.why = canUse(st, 'night') ? null : 'Your day is full'; if (v.dated) out.done = 1;
    }
    else if (X.k === 'chal') {   // v170
      var hm = CH() && CH().who(st, X.id), tm = hm && CH().teamOf(st, X.id); if (!hm && !X.done) { D.ex = null; return extra(st); }
      out.ico = '🏀'; out.title = '1-on-1 with ' + (hm ? hm.name : 'him') + ' at the park'; out.sub = 'You two said tonight. First to 11.'; out.look = hm && hm.look; out.number = hm && hm.number; out.team = tm; out.why = canUse(st, 'night') ? (P0(st) < 8 ? 'Too tired' : null) : 'Your day is full';
    }
    else if (X.k === 'studio') { var I = Mu().invite(st, X.b); out.ico = '🎙️'; out.title = I.t; out.sub = I.s; out.laz = 1; out.why = I.why; }
    else if (X.k === 'agent') { var q = D.ag; if (!q) { D.ex = null; return extra(st); } out.ico = '📞'; out.ag = q; out.title = (q.who ? q.who.name : 'Your agent') + ' is calling'; out.sub = q.title; if (q.done) out.done = 1; }
    else {
      a = av(X.id); var gm = t && t.gm ? t.gm.name : 'The GM', co = t && t.coach ? t.coach.name : 'Coach', ng = nextG(st), op = ng && ng.opp && ng.opp.name;
      var W = { film: ['The coaches cut film on ' + (op ? 'the ' + op : 'your last game'), 'Watch it with them.'], spa: ['The trainers want you in the ice bath', 'Get your legs back.'], coach: ['Coach ' + sur(co) + ' wants to get dinner', 'Just the two of you.'], golf: [gm + ' wants to play a round of golf', 'Good for your standing upstairs.'],
        volunteer: ['The rec center is short a coach for the kids', 'Help them out for a couple of hours.'], stream: ['Your chat is asking you to go live', 'Video games, fans, a little money.'], club: [(m ? m.name : 'The guys') + ' wants to go out tonight', 'Fans, photos, and a late night.'], mom: ['Your family wants to hear from you', 'Give them a call.'] }[X.id] || [a.name, a.sub];
      out.ico = a.ico; out.title = W[0]; out.sub = W[1]; out.why = a.why; out.en = a.en; out.cost = a.cost;
    }
    if (out.done) out.why = null;
    return out;
  }

  // ------------------------------------------------------------------ your agent calls (one request at most per off day)
  // Random brands for the quick sponsored-post deals. sketch: the chance it comes back to bite you.
  var BRANDS = [
    ['VoltZ Energy', 'energy drink', 0], ['Glacier Crunch', 'cereal', 0], ['BlockParty Burger', 'fast food', 0], ['Sonic Bloom', 'headphones', 0],
    ['NightOwl Mattress', 'mattresses', 0], ['Drip Water', 'sparkling water', 0], ['PixelForge', 'a video game', 0], ['Carbon Cologne', 'cologne', 0],
    ['LinkUp Wireless', 'a phone carrier', 0], ['FreshKicks Spray', 'sneaker cleaner', 0], ['Gridiron Gummies', 'vitamin gummies', 0.05], ['SnackStack', 'protein bars', 0],
    ['Overtime Insurance', 'car insurance', 0], ['MoonDoge Exchange', 'a crypto app', 0.45], ['FlexFit Pro', 'a fitness app', 0], ['Baller Bites', 'dog treats', 0],
    ['Lucky Lane Sportsbook', 'a betting app', 0.3], ['Velvet Vape Co.', 'vapes', 0.5], ['ClutchCola', 'soda', 0], ['TrueGrind Coffee', 'coffee', 0],
    ['NovaRide', 'electric scooters', 0.05], ['SkinMint', 'skincare', 0], ['HyperSleep Pods', 'nap pods', 0.1], ['Gold Rush Gold Bars', 'investment gold', 0.35]
  ];
  var CHARITY = [
    ['Youth clinic at the rec center', 'Run a two-hour clinic for 60 kids. Cameras optional.', 'day'],
    ['Children\'s hospital visit', 'Visit the kids\' ward. Sign some casts, watch some cartoons.', 'day'],
    ['Food bank shift', 'Pack and hand out holiday boxes with the team\'s foundation.', 'day'],
    ['Court makeover', 'Help unveil a rebuilt neighborhood court. You paid for the paint.', 'day'],
    ['Reading day at an elementary school', 'Read to a third-grade class. They will ask how tall you are.', 'day'],
    ['Habitat build', 'Swing a hammer on a home build for a local family.', 'day']
  ];
  function agentOf(st) { var M = Mo(); try { return M && M.agentOf ? M.agentOf(st) : null; } catch (e) { return null; } }
  function deals(st) { var E = En(); if (!E) return []; try { return E.view(st).deals.filter(function (d) { return !d.future; }); } catch (e) { return []; } }
  function dealName(d) { return d.brand ? d.brand.full || d.brand.name : d.co ? d.co.name : 'your sponsor'; }
  function dealKey(d) { return d.kind === 'shoe' ? 'shoe:' + d.b : 'loc:' + (d.co ? d.co.id : d.id); }
  function bh(st, key) { var D = ensure(st), v = D.bh[key]; return Math.round(v == null ? 70 : v); }
  function rollAgent(st) {
    var D = ensure(st), A = agentOf(st), P = st.player;
    // v47 (Shine): no agent, no calls. How often they ring, and how good the offer is, is their negotiation (2..10)
    if (!A) return null;
    var q = negQ(A), p = 0.12 + 0.55 * q;
    if (D.day - D.agLast < 3) p *= 0.5;
    if (!chance(D, p * pace(st))) return null;   // v74: as many calls a season as before
    var f = Math.max(+P.fans || 0, 5000), fame = +P.fame || 0, ds = deals(st), out = null, tries = 0;
    var pool = [['post', 6], ['charity', 4], ['pod', 3], ['gala', 1.5], ['clubapp', 1.5], ['merch', f > 200000 ? 1.5 : 0], ['talk', fame >= 30 ? 1.5 : 0], ['cameo', fame >= 45 ? 1 : 0],
      ['cover', fame >= 60 ? 0.8 : 0], ['mv', 1.2], ['wish', 1], ['dealer', 1.4], ['shoot', ds.length ? 4 : 0], ['expo', ds.length ? 4 : 0.8]];
    // a weak agent gets the car-dealership ads and the club gigs; a strong one gets the talk shows and the movie cameos
    var TOP = { talk: 1, cameo: 1, cover: 1, mv: 1, merch: 1, gala: 1, shoot: 1 }, LOW = { dealer: 1, post: 1, clubapp: 1 };
    pool.forEach(function (x) { if (TOP[x[0]]) x[1] *= 0.2 + 1.2 * q; else if (LOW[x[0]]) x[1] *= 1.7 - q; });
    while (!out && tries++ < 10) {
      var tot = pool.reduce(function (a, x) { return a + x[1]; }, 0), r = R(D) * tot, k = null;
      for (var i = 0; i < pool.length; i++) { r -= pool[i][1]; if (r <= 0) { k = pool[i][0]; break; } }
      out = makeReq(st, k || 'post', ds, f);
    }
    if (out) { if (out.when === 'day') out.when = 'night'; D.agLast = D.day; out.id = D.day + ':' + out.k; out.who = A ? { id: A.id, name: A.name, look: A.look, suit: A.suit, face: A.face, n: A.n } : null; }
    return out;
  }
  // v47 how good your agent is at getting you paid: 0.2 (Cousin Dre) .. 1 (Marcus Bell)
  function negQ(A) { return A ? clamp((+A.n || 5) / 10, 0.2, 1) : 0.5; }
  // a request: { k, title, text, when, en, give: { cash, fansP, ... } (accept), no: { ... } (decline), chips (what's on offer), mini: 'sign' }
  // v47: what is on offer scales with the agent's negotiation (x0.4 for a 2 .. x1.25 for a 10); the time and energy do not
  function makeReq(st, k, ds, f) {
    var r = makeReq0(st, k, ds, f); if (!r) return r;
    var A = agentOf(st), q = negQ(A), m = 0.25 + q;
    if (Math.abs(m - 1) < 0.02) return r;
    var G = r.give || {}, sc = function (v, step) { return Math.max(step, Math.round(v * m / step) * step); };
    if (G.cash > 0) { var c0 = G.cash; G.cash = sc(c0, c0 >= 20000 ? 1000 : 500); r.chips = (r.chips || []).map(function (c) { return c === '+' + usd(c0) ? '+' + usd(G.cash) : c; }); }
    if (G.fansP) G.fansP = Math.round(G.fansP * m * 10000) / 10000;
    if (G.fame) G.fame = m >= 0.7 ? G.fame : 0;
    if (G.image > 0) G.image = Math.round(G.image * (0.5 + 0.5 * m) * 10) / 10;
    if (r.per) { var p0 = r.per; r.per = sc(p0, 50); r.chips = (r.chips || []).map(function (c) { return c === usd(p0) + ' a jersey' ? usd(r.per) + ' a jersey' : c; }); }
    if (r.sold) { r.sold = Math.max(10, Math.round(r.sold * m)); G.cash = r.sold * 35; r.chips = ['~' + bigN(r.sold) + ' sold?', '+ money']; }
    if (k === 'talk' || k === 'cover' || k === 'cameo') r.chips = r.chips.map(function (c) { return /^\+\d+% fans$/.test(c) ? '+' + Math.max(1, Math.round(G.fansP * 100)) + '% fans' : c; });
    r.negQ = q;
    return r;
  }
  function makeReq0(st, k, ds, f) {
    var D = ensure(st), P = st.player, sq = Math.sqrt(f), sal = 0; try { sal = (Mo().salaryK(st) || 0) * 1000; } catch (e) { sal = 0; }
    var r = { k: k, when: 'day', en: 6 };
    if (k === 'post') {
      var b = pick(D, BRANDS), pay = Math.round((2000 + sq * (18 + R(D) * 20)) / 500) * 500;
      r.title = b[0] + ' wants a post'; r.brand = b[0]; r.sketch = b[2];
      r.text = 'One sponsored post on Tweeter for ' + b[0] + ' (' + b[1] + '). Ten minutes of work.' + (b[2] >= 0.3 ? ' Their reviews are… mixed.' : '');
      r.when = 'free'; r.en = 0; r.give = { cash: pay, fansP: 0.001 }; r.no = {};
      r.chips = ['+' + usd(pay), 'No time needed'];
    } else if (k === 'shoot' || k === 'expo') {
      var d = ds.length ? pick(D, ds) : null;
      if (k === 'expo') {
        var nm = d ? dealName(d) : 'Hardwood Card & Collectibles Show';
        r.title = d ? nm + ' expo: signing booth' : 'Card show: signing booth'; r.deal = d ? dealKey(d) : null; r.dname = nm; r.b = d && d.kind === 'shoe' ? d.b : null;
        r.text = (d ? nm + ' has a booth at the expo downtown. They need you at the table signing jerseys for fans. ' : 'A memorabilia show wants you at a table signing jerseys. ') + 'Paid per jersey. Every fan you get to counts.';
        r.per = Math.round((150 + sq * 0.9) / 50) * 50; r.mini = 'sign'; r.en = 10;
        r.give = { fansP: 0.002 }; if (d) r.give.brand = { key: r.deal, d: 8, b: r.b, name: nm };
        r.no = d ? { brand: { key: r.deal, d: -10, b: r.b, name: nm } } : {};
        r.chips = [usd(r.per) + ' a jersey', '+ fans'].concat(d ? ['Brand health ' + bh(st, r.deal)] : []);
      } else {
        var nm2 = dealName(d), pay2 = Math.round(Math.max(15000, (d.amt || 500) * 1000 * (0.03 + R(D) * 0.03)) / 1000) * 1000;
        r.title = nm2 + ' needs you on set'; r.deal = dealKey(d); r.dname = nm2; r.b = d.kind === 'shoe' ? d.b : null;
        r.text = pick(D, [nm2 + ' is shooting a new commercial. Six hours on set, a lot of takes of you looking serious.', nm2 + ' wants a photoshoot for the new campaign. Bring your angles.', nm2 + ' has a content day: product shots, a behind-the-scenes video, a few posts.']);
        r.en = 12; r.give = { cash: pay2, fansP: 0.006, brand: { key: r.deal, d: 10, b: r.b, name: nm2 } };
        r.no = { brand: { key: r.deal, d: -12, b: r.b, name: nm2 } };
        r.chips = ['+' + usd(pay2), '+ fans', 'Brand health ' + bh(st, r.deal)];
      }
    } else if (k === 'charity') {
      var c = pick(D, CHARITY);
      r.title = c[0]; r.text = c[1] + ' The team\'s community office set it up.'; r.en = 8;
      r.give = { image: 1.5, fansP: 0.004, coach: 0.6 }; r.no = { coach: -0.6, fansP: -0.002 };
      r.chips = ['+ image', '+ fans', 'Coach likes this'];
    } else if (k === 'gala') {
      var don = Math.round(Math.max(25000, sal * 0.01 + 25000) / 5000) * 5000;
      r.title = 'Charity gala tonight'; r.when = 'night'; r.en = 6; r.don = don;
      r.text = 'Black tie. A table costs ' + usd(don) + ', all of it to the children\'s hospital. Half of the city\'s famous people will be there.';
      r.give = { cash: -don, image: 3, fansP: 0.008, fame: 1 }; r.no = {};
      r.chips = ['−' + usd(don) + ' donation', '+ image', '+ fans', 'Celebrities there'];
      r.meet = 1;
    } else if (k === 'pod') {
      var shows = ['Full Court Press', 'The Pick & Pop', 'Bench Mob Radio', 'Off the Glass', 'No Layups Allowed'], sh = pick(D, shows);
      r.title = sh + ' wants you on'; r.text = 'A two-hour podcast. They will ask about your contract. They will ask about your love life.'; r.en = 4;
      r.give = { fansP: 0.01, cash: Math.round(sq * 4 / 100) * 100 }; r.no = {}; r.risk = 0.25;
      r.chips = ['+ fans', '+' + usd(r.give.cash), 'Say the wrong thing?'];
    } else if (k === 'talk') {
      r.title = 'Late-night TV: "Tonight with Marcy Vale"'; r.when = 'night'; r.en = 8;
      r.text = 'They fly you out for a sit-down and a bit where you shoot paper balls at a trash can. Huge audience.';
      r.give = { fansP: 0.03, fame: 1, cash: 25000 }; r.no = {}; r.chips = ['+3% fans', '+$25K', 'A late night'];
    } else if (k === 'cameo') {
      var films = ['Fast Break 4', 'Overtime: The Movie', 'Slam Dunk Heist', 'Court Kings'];
      var fm = pick(D, films), pay3 = Math.round((100000 + sq * 60) / 5000) * 5000;
      r.title = 'A cameo in "' + fm + '"'; r.en = 14; r.text = 'One line. "That\'s my ball." Three hours of hair and makeup for it.';
      r.give = { cash: pay3, fansP: 0.02, fame: 1 }; r.no = {}; r.chips = ['+' + usd(pay3), '+2% fans'];
    } else if (k === 'cover') {
      r.title = 'Magazine cover: SLAM HOUSE'; r.en = 8; r.text = 'The cover of the biggest basketball magazine there is. The photographer wants you on a throne.';
      r.give = { fansP: 0.04, fame: 2, image: 1 }; r.no = {}; r.chips = ['+4% fans', '+ fame', 'Iconic'];
    } else if (k === 'mv') {
      var L = Lv(), cel = L && L.pickSinger ? L.pickSinger(st) : null; if (!cel) return null;
      r.title = cel.name + ' wants you in her music video'; r.cel = cel.id; r.en = 10;
      r.text = cel.name + ' (' + cel.job + ', ' + bigN(cel.fol) + ' followers) is shooting a video for her new single and wants a basketball player in it. You. She asked for you.';
      r.give = { fansP: 0.02, cash: 20000 }; r.no = {}; r.chips = ['+2% fans', '+$20K', 'She asked for you 👀'];
    } else if (k === 'clubapp') {
      var city = pick(D, ['Las Palmas', 'Miami Shores', 'Vegas', 'Atlantica', 'Neon Bay']), pay4 = Math.round((20000 + sq * 30) / 5000) * 5000;
      r.title = 'Club appearance in ' + city; r.when = 'night'; r.en = 20; r.text = 'Fly in, wave from a balcony for two hours, fly out. The night before a game day.';
      r.give = { cash: pay4, fansP: 0.003, coach: -1.5 }; r.no = {}; r.chips = ['+' + usd(pay4), '−20 energy', 'Coach won\'t love it'];
    } else if (k === 'merch') {
      r.title = 'Drop your own hoodie'; r.en = 4; r.text = 'Your agent found a manufacturer. One limited run with your number on it. How many sell depends on your fans.';
      var sold = Math.round(Math.sqrt(f) * (2 + R(D) * 4)); r.sold = sold;
      r.give = { cash: sold * 35, fansP: 0.003 }; r.no = {}; r.chips = ['~' + bigN(sold) + ' sold?', '+ money'];
    } else if (k === 'wish') {
      r.title = 'A wish to grant'; r.en = 6; r.text = 'A 9-year-old named Mateo is fighting leukemia. His wish is to shoot around with you. No cameras, if you want.';
      r.give = { image: 2.5, fansP: 0.006 }; r.no = { image: -0.5, fansP: -0.003 }; r.chips = ['A kid\'s wish', '+ image'];
    } else if (k === 'dealer') {
      var pay5 = Math.round((8000 + sq * 8) / 1000) * 1000;
      r.title = 'Big Rick\'s Auto Mall commercial'; r.en = 8; r.text = '"COME ON DOWN!" A local car dealership commercial. You will wear a cowboy hat. It will air during every game.';
      r.give = { cash: pay5, fansP: 0.004 }; r.no = {}; r.chips = ['+' + usd(pay5), 'It will be a meme'];
    }
    return r.title ? r : null;
  }
  // debug / tests: put a request of kind k on today's phone
  function forceAgent(st, k) { var D = ensure(st), A = agentOf(st), q = makeReq(st, k, deals(st), Math.max(+st.player.fans || 0, 5000)); if (!q) return null; q.id = D.day + ':' + q.k; q.who = A ? { id: A.id, name: A.name, look: A.look, suit: A.suit, face: A.face, n: A.n } : null; D.ag = q; return q; }
  function agentView(st) { var D = ensure(st); return D && D.off && D.ag && !D.ag.done ? D.ag : null; }
  // answer: 'yes' | 'no'. For a signing booth, the mini-game's count comes back with it (n jerseys signed, miss = fans who left)
  function agentAnswer(st, yes, res) {
    var D = ensure(st), q = D.ag; if (!q || q.done) return null;
    var P = st.player, out = { k: q.k, yes: !!yes };
    if (yes) {
      if (q.when !== 'free' && !canUse(st, q.when)) return { err: 'Your day is already full.' };
      if (q.en && P.energy < q.en) return { err: 'Too tired for this one.' };
      if (q.give && q.give.cash < 0 && (P.cash || 0) < -q.give.cash) return { err: 'You need ' + usd(-q.give.cash) + ' for this.' };
      useSlot(st, q.when);
      var fx = Object.assign({}, q.give || {}); fx.energy = (fx.energy || 0) - (q.en || 0);
      var text = '';
      if (q.k === 'post') { text = 'Posted. ' + q.brand + ' paid on time.'; twPost(st, 'ad:' + D.day, [{ a: 'me', c: 'news', t: pick(D, ['Big things with ' + q.brand + ' 🙌 #ad', 'Can\'t start my day without ' + q.brand + '. #ad #partner', 'Proud partner of ' + q.brand + ' 🤝 #sponsored']), k: 'fan', ab: ['me'] }]); if (q.sketch && chance(D, q.sketch)) D.risk.push({ k: 'brand', brand: q.brand, d: D.day + ri(D, 2, 6) }); }
      else if (q.k === 'expo') {
        var n = res && res.n != null ? res.n : 12, miss = res && res.miss || 0;
        fx.cash = (fx.cash || 0) + n * q.per; fx.fans = (fx.fans || 0) + n * ri(D, 30, 60); if (miss) fx.haters = (fx.haters || 0) + miss * 8;
        if (fx.brand) fx.brand = Object.assign({}, fx.brand, { d: n >= 15 ? 12 : n >= 9 ? 8 : 3 });
        text = 'You signed ' + n + ' jersey' + (n === 1 ? '' : 's') + '. ' + (n >= 15 ? 'The line wrapped around the building and you got to everybody you could.' : n >= 8 ? 'Solid day at the booth.' : 'Slow hands today. Some fans left without one.');
        D.st.expo++;
      }
      else if (q.k === 'shoot') text = pick(D, ['Forty takes of you saying the slogan. Take 41 is the one.', 'The shoot runs long. The photos are incredible.', 'They love the footage. Your sponsor sends a gift basket the size of a car.']);
      else if (q.k === 'charity') { text = pick(D, ['You stay an hour longer than you were supposed to. Nobody minds.', 'A kid asks if you\'re famous. You say "a little." He says "I\'ve never heard of you." Fair.', 'The local news runs it. You come off well.']); D.st.give++; }
      else if (q.k === 'gala') { text = 'Black tie looks good on you. The auction raises a fortune.'; var L = Lv(); if (L && L.spark) { var sp = L.spark(st); if (sp) text += ' You end up seated next to ' + sp.name + ' (' + sp.job + '). She laughs at your jokes. She might be on Findr…'; } D.st.give++; }
      else if (q.k === 'pod') {
        if (chance(D, q.risk || 0.25)) { fx.haters = Math.round(Math.max(80, (+P.fans || 0) * 0.005)); text = 'Two hours in, they ask who\'s the most overrated player in the league. You answer. With a name. It\'s everywhere.'; twPost(st, 'pod:' + D.day, [{ a: 'steele', c: 'ana', t: fill('{me} on a podcast today: named names. I respect it. The league will not.', { me: P.name }), k: 'take', ab: ['me'] }]); }
        else text = 'Great episode. You were funny, you were humble, you plugged nothing. Clips do numbers.';
      }
      else if (q.k === 'mv') { text = 'You play the love interest. You are not a good actor. Nobody cares, the video is a hit.'; var L2 = Lv(); if (L2 && L2.boost) L2.boost(st, q.cel, 'mv'); }
      else if (q.k === 'merch') text = 'Sold out in ' + ri(D, 3, 40) + ' minutes. ' + bigN(q.sold) + ' hoodies.';
      else if (q.k === 'wish') { text = 'You shoot around with Mateo for an hour. He beats you at H-O-R-S-E. You did not let him. You will remember this one.'; D.st.give++; }
      else if (q.k === 'dealer') { text = '"COME ON DOWN TO BIG RICK\'S!" It airs during every game. It\'s a meme within a day.'; twPost(st, 'car:' + D.day, [{ a: 'f:party', c: 'meme', t: fill('{me} in a cowboy hat yelling COME ON DOWN is the funniest thing on television', { me: P.name }), k: 'meme', ab: ['me'], mag: 1.6 }]); }
      else if (q.k === 'clubapp') text = 'You wave from a balcony for two hours. They pay in cash. You get home at 5 AM.';
      else if (q.k === 'talk') text = 'You hit 7 of 10 paper balls into the trash can. The host gives you a standing ovation.';
      else if (q.k === 'cameo') text = '"That\'s my ball." Nailed it on take 14.';
      else if (q.k === 'cover') text = 'The throne photo is ridiculous. It\'s on every newsstand.';
      out.text = text; out.fx = apply(st, fx, q.k === 'charity' ? 'Showed up for the community' : null, true);
    } else {
      out.text = q.k === 'shoot' || q.k === 'expo' ? (q.dname || 'Your sponsor') + ' is not happy about it.' : q.k === 'wish' ? 'Your agent sounds disappointed. Somebody else will go.' : q.k === 'charity' ? 'The community office says they understand. The coach heard about it.' : 'Your agent passes.';
      out.fx = apply(st, q.no || {}, q.k === 'charity' ? 'Skipped a team community event' : null, true);
    }
    q.done = 1; D.agSeen++; exDone(st);
    D.log.unshift({ d: D.day, k: 'ag', q: q.k, yes: !!yes }); if (D.log.length > 30) D.log.length = 30;
    return out;
  }
  // a sketchy brand you posted for (or a night at the club) can come back days later
  function riskCheck(st, out) {
    var D = ensure(st), P = st.player, keep = [];
    D.risk.forEach(function (x) {
      if (x.k === 'brand' && D.day >= x.d) {
        var h = Math.round(Math.max(150, (+P.fans || 0) * 0.01));
        apply(st, { haters: h, image: -2 }, null, true);
        out.scandal = x.brand + ' collapsed. Everyone who promoted it is getting dragged, you included.';
        twPost(st, 'scam:' + D.day, [{ a: 'leaks', c: 'rum', t: x.brand + ' is under investigation after customers lost millions. Athletes who promoted it, including ' + P.name + ', are catching heat.', k: 'rumor', ab: ['me'], mag: 1.5 }]);
      } else if (x.k !== 'club') keep.push(x);
    });
    D.risk = keep;
  }

  // ------------------------------------------------------------------ the schedule screen
  function gamesToday(st) {
    var D = ensure(st), s = S(), sl = st.slate, out = [];
    if (!D || !D.off || !sl || !sl.games) return out;
    (D.games || []).forEach(function (idx, i) {
      var gm = sl.games[idx]; if (!gm) return;
      var home = s.team(st, gm[2] ? gm[0] : gm[1]), away = s.team(st, gm[2] ? gm[1] : gm[0]);
      if (!home || !away) return;
      var odds = 0.5; try { odds = s.simOdds(st, home.id, away.id, true); } catch (e) { odds = 0.5; }
      var cap = gm[4] || null, res = cap ? { home: gm[2] ? cap.sa : cap.sb, away: gm[2] ? cap.sb : cap.sa } : null;
      out.push({ idx: idx, tip: D.tips[i] || '7:30 PM', home: home, away: away, odds: odds, done: !!gm[3], res: res, watched: D.watched === idx });
    });
    return out;
  }
  // after the courtside game: the score you saw becomes the real result
  function attendDone(st, idx, homeScore, awayScore, early, box) {
    var D = ensure(st), s = S(), sl = st.slate, gm = sl && sl.games && sl.games[idx]; if (!gm) return null;
    var sc = early ? null : (gm[2] ? { a: homeScore, b: awayScore } : { a: awayScore, b: homeScore });
    var r = null; try { r = s.playSlateGame(st, idx, sc, box); } catch (e) { warn(e); }
    D.watched = idx; D.st.att++; exDone(st);
    var P = st.player, fx = { fansP: 0.006 + R(D) * 0.006, energy: -4 };
    var chips = apply(st, fx);
    var home = s.team(st, gm[2] ? gm[0] : gm[1]), away = s.team(st, gm[2] ? gm[1] : gm[0]);
    var L = Lv(), rel = L && L.status ? L.status(st) : null;
    var posts = [{ a: 'f:party', c: 'news', t: fill(pick(D, ['{me} courtside at {H} vs {A} tonight 👀🔥', 'look who\'s courtside for {A} at {H}. {me} in the building!', 'not {me} pulling up courtside on his off day 😭 scouting or what']), { me: P.name, H: home.name, A: away.name }), k: 'fan', ab: ['me'], img: gm[4] ? { m: 'arena', a: gm[0], b: gm[1], sa: gm[4].sa, sb: gm[4].sb, fin: 1 } : { m: 'arena', a: gm[0], b: gm[1] } }];
    if (rel && rel.public && D.dateAtt) posts.push({ a: 'tea', c: 'rum', t: fill('{me} and {her} courtside together at the {H} game. Hand in hand. We see you 👀💕', { me: P.name, her: rel.name, H: home.name }), k: 'rumor', ab: ['me'] });
    twPost(st, 'att:' + D.day, posts);
    return { r: r, fx: chips };
  }

  // ------------------------------------------------------------------ what day it is
  // v88 (Shine: "it says date set wednesday or next tuesday and i have no idea what day it is"): one calendar for the whole
  // game. A season starts on a Monday; a day is a day (game, off, game, off). Everything that names a day asks here
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function weekday(st, ahead) { var D = ensure(st); return WD[((((D ? D.day : 1) + (ahead || 0)) % 7) + 7) % 7]; }
  function offIn(st, k) { var D = ensure(st); return k <= 0 ? 0 : k * 2 - (D.off ? 0 : 1); }   // days until the kth off day from now
  function nightIn(st, n) { var D = ensure(st), k = n - (D.ln || 0), lx = D.lx || LOVE_EVERY; return k <= 0 ? (D.off && D.lday ? 0 : offIn(st, lx)) : offIn(st, lx + (k - 1) * LOVE_EVERY); }   // days until date night n
  function dayWord(st, d) { var w = weekday(st, d); return d <= 0 ? 'today' : d === 1 ? 'tomorrow' : d >= 14 ? w + ' after next' : d >= 7 ? 'next ' + w : w; }
  function inDays(d) { return d <= 0 ? 'tonight' : d === 1 ? 'tomorrow' : 'in ' + d + ' days'; }
  // today and the days after it: { d, wd, today, off, opp, home, dn (a date night), date (who you promised), studio }
  function week(st, n) {
    var D = ensure(st), out = []; if (!D || !phaseOK(st)) return out;
    var reg = st.phase === 'regular', left = reg ? (st.schedule || []).filter(function (g) { return !g.played; }) : [], ng = nextG(st), s = S(), L = Lv(), pl = [], bk = null, gi = 0;
    try { pl = L ? L.plans(st) : []; } catch (e) { warn(e); } try { bk = Mu() ? Mu().ensure(st).book : null; } catch (e) { warn(e); }
    for (var d = 0; d < (n || 9); d++) {
      var off = (d % 2 === 0) === !!D.off, x = { d: d, wd: weekday(st, d), today: d === 0, off: off };
      if (!off) { var g = reg ? left[gi] : gi === 0 ? ng : null; gi++; if (reg && !g) break; if (g) { x.opp = g.opp && g.opp.id ? g.opp : s.team(st, g.opp); x.home = g.home; } }
      else {
        var k = Math.ceil(d / 2), ln = d === 0 ? (D.lday ? D.ln : null) : k >= (D.lx || LOVE_EVERY) && (k - (D.lx || LOVE_EVERY)) % LOVE_EVERY === 0 ? D.ln + 1 + (k - (D.lx || LOVE_EVERY)) / LOVE_EVERY : null;
        if (ln != null) { x.dn = ln; x.date = pl.filter(function (p) { return p.n === ln; })[0] || null; }
        if (bk && bk.n === (D.n || 0) + k) x.studio = 1;
        try { if (CH()) x.chal = CH().plansOn(st, (D.n || 0) + k)[0] || null; } catch (e) { warn(e); }
      }
      out.push(x);
    }
    return out;
  }

  function handle(n) { return String(n || '').replace(/[^A-Za-z0-9]/g, '') || 'me'; }
  function twPost(st, key, posts) { var T = TW(); if (T && T.extPosts) { try { T.extPosts(st, 'od:' + st.season + ':' + key, posts); } catch (e) { warn(e); } } }

  var Days = { LOVE_EVERY: LOVE_EVERY, weekday: weekday, offIn: offIn, nightIn: nightIn, dayWord: dayWord, inDays: inDays, week: week, extra: extra, exDone: exDone, ensure: ensure, isOff: isOff, afterGame: afterGame, startOff: startOff, sleep: sleep, slotsLeft: slotsLeft, canUse: canUse, useSlot: useSlot,
    ACTS: ACTS, HANGS: HANGS, actView: actView, doAct: doAct, mates: mates, chemWord: chemWord, teamChem: teamChem, apply: apply,
    agentView: agentView, agentAnswer: agentAnswer, forceAgent: forceAgent, agentOf: agentOf, gamesToday: gamesToday, attendDone: attendDone, bh: bh, usd: usd, bigN: bigN, twPost: twPost };
  HR.Days = Days;
  if (typeof module !== 'undefined' && module.exports) module.exports = Days;
})();
