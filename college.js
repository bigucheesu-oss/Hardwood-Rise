// Hardwood Rivals — HR.College (v103, Shine): a living college basketball league next to the pro league.
// 64 programs, about 830 players and a new nationwide high school class every year. They play 30 games, conference
// tournaments and a 32-team national tournament; recruits choose schools, players transfer, declare or stay, and every
// prospect in the pro draft comes from here. All of it is rules on ratings, money and personality, never on names, and it
// all lives in `st.col` with its own random stream (`rng`), so the pro league's results never depend on it.
//
// What the player may see: STARS. A star rating is what people think of a prospect today. Attributes, the overall and the
// true ceiling (T, X) are fixed facts of the simulation and stay hidden until he is a pro (sim.js shows POT for pros).
// Plain JS, no DOM: also require()-able in Node.
//
// A college player is stored small (there are about 1,100 of them in every save):
//   id · f, l first/last name · p position · a age · y 0 high school senior, 1-4 freshman-senior · u school (index, -1 none)
//   no number · A attributes as 26 digits · K the same at his peak · o overall · T, X ceiling and its hidden part · lk look
//   og origin · fl flavour · sd seed · tr intangibles · pe personality (10 digits, see PE) · ct [state, city] · hs high school
//   h high school stars x2 · hr his national rank · hl, ha high school line and honours · r reputation (stars, moving slowly)
//   s2 the stars shown x2 · S this season's totals · L finished seasons · aw honours · nl NIL ($K) · ev events · fm family
//   cm committed to · tc when he announces · of offers
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined';
  var D = isBrowser ? window.HR.CollegeData : require('./collegedata.js');
  var H = null;                                   // sim.js binds its helpers here
  function bind(h) { H = h; }
  var KEYS = ['layup', 'dunk', 'inside', 'mid', 'three', 'ft', 'dribble', 'pass', 'reb', 'perD', 'intD', 'steal', 'block'];
  var POS = ['PG', 'SG', 'SF', 'PF', 'C'], PI = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 };
  var N = D.LIST.length, ROSTER = 13, CLASS_N = 240, MODEL = 1;
  var REG = 30, CT = 3, NT = 5, STEPS = REG + CT + NT;   // the calendar: 30 rounds, 3 conference tournament rounds, 5 national ones
  var CLS = ['High school senior', 'Freshman', 'Sophomore', 'Junior', 'Senior'], CLS_S = ['HS', 'Fr', 'So', 'Jr', 'Sr'];
  var NT_NAMES = ['Round of 32', 'Round of 16', 'Quarterfinals', 'National Semifinals', 'National Championship'];
  var REGIONS = ['East', 'South', 'Midwest', 'West'];
  // season totals
  var K_ = { gp: 0, gs: 1, min: 2, pts: 3, reb: 4, ast: 5, stl: 6, blk: 7, tov: 8, fgm: 9, fga: 10, tpm: 11, tpa: 12, ftm: 13, fta: 14, sc: 15, sc2: 16, eg: 17, esc: 18, hi: 19 }, KN = 20;
  // personality: money, ambition (big names), titles, home, loyalty, confidence, patience, ego, work ethic, wants to play now
  var PE = { money: 0, amb: 1, title: 2, home: 3, loyal: 4, conf: 5, patient: 6, ego: 7, work: 8, play: 9 };

  // ------------------------------------------------------------------ small helpers (the college's own random stream)
  function rnd(C) { var t = (C.rng = (C.rng + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function ri(C, a, b) { return a + Math.floor(rnd(C) * (b - a + 1)); }
  function pick(C, a) { return a[Math.floor(rnd(C) * a.length)]; }
  function chance(C, p) { return rnd(C) < p; }
  function gauss(C) { return (rnd(C) + rnd(C) + rnd(C) - 1.5) * 2; }
  function shuffle(C, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(C) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function wpick(C, a, wf) { var w = a.map(function (x) { return Math.max(0, wf(x)); }), tot = 0, i; for (i = 0; i < w.length; i++) tot += w[i]; var r = rnd(C) * tot; for (i = 0; i < a.length; i++) { r -= w[i]; if (r <= 0 && w[i] > 0) return a[i]; } return a[a.length - 1]; }
  // v107: Athleticism, IQ and Build (tools.js). A college player the way that file reads anybody
  var TL = isBrowser ? window.HR.Tools : require('./tools.js');
  var LY = isBrowser ? window.HR.Loyalty : require('./loyalty.js');
  function CM() { return isBrowser ? window.HR.Compare : require('./compare.js'); }   // v145: who he reminds people of
  function HL() { return isBrowser ? window.HR.Hall : require('./hall.js'); }   // v162: who the greats are
  function CS() { return isBrowser ? window.HR.CollegeStory : require('./collegestory.js'); }   // v146: what the scouts wrote about him
  function asP(k) { return { kid: 1, id: k.id, seed: k.sd, pos: k.p, age: k.a, look: decLook(k.lk), ovr: k.o, pot: k.T, ath: k.ath, iq: k.iq }; }
  function gift(k) { if (k.ath == null || k.iq == null) { var p = asP(k); p.attrs = dec(k.A); p.peak = dec(k.K); p.traits = { composure: k.tr[0] }; TL.set(p); k.ath = p.ath; k.iq = p.iq; } return k; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var hash = D.hash;
  function u01(s) { var h = hash(s); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
  function g01(s) { return (u01(s + '~a') + u01(s + '~b') + u01(s + '~c') - 1.5) * 2; }   // a fixed bell-curve number for a key
  function sig(x) { return 1 / (1 + Math.exp(-x)); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function enc(at) { var s = ''; for (var i = 0; i < 13; i++) { var v = clamp(Math.round(at[KEYS[i]]), 10, 99); s += v; } return s; }
  function dec(s) { var o = {}; for (var i = 0; i < 13; i++) o[KEYS[i]] = +s.substr(i * 2, 2); return o; }
  function name(k) { return k.f + ' ' + k.l; }
  function pe(k, t) { return (k.pe.charCodeAt(PE[t]) - 48) / 9; }   // 0..1
  function L_(u) { return D.LIST[u]; }
  function starTxt(s2) { return s2 ? (s2 % 2 ? (s2 - 1) / 2 + '.5' : s2 / 2) + '-star' : 'unranked'; }
  var LK = isBrowser ? window.HR.Looks : require('./looks.js');
  var LOOK = ['skin', 'hair', 'wingspanIn', 'hairColor', 'headband', 'shoes', 'heightIn', 'weightLb', 'beard', 'head', 'nose', 'fh', 'tat', 'gear', 'hbs', 'hbT', 'hc0'];   // v115: from head on
  function encLook(l) { var a = LOOK.map(function (k) { return k === 'beard' ? (l[k] ? 1 : 0) : l[k] == null ? 0 : l[k]; }); while (a.length > (l.head == null ? 9 : 10) && !a[a.length - 1]) a.pop(); return a; }
  function decLook(a) { var o = {}; LOOK.forEach(function (k, i) { o[k] = k === 'beard' ? !!a[i] : k === 'headband' ? (a[i] || null) : a[i]; if (i > 8 && !a[i] && !(k === 'head' && a.length > 9)) delete o[k]; }); return o; }
  // v115: his face, and a new haircut some summers (looks.js)
  function style(k, yr) { if (!LK) return; var p = { id: k.id, name: name(k), age: k.a, look: decLook(k.lk) }; if (yr) LK.year(p, false); else LK.deal(p); ['age', 'grey', 'line'].forEach(function (f) { delete p.look[f]; }); k.lk = encLook(p.look); }
  function ht(k) { return k.lk[6]; }
  function ape(k) { return k.lk[2] - k.lk[6]; }
  function town(ct) { return !ct ? '' : ct[0] < 0 ? D.ABROAD[ct[1]][0] + ', ' + D.ABROAD[ct[1]][1] : D.STATES[ct[0]][5][ct[1]] === D.STATES[ct[0]][1] ? D.STATES[ct[0]][1] : D.STATES[ct[0]][5][ct[1]] + ', ' + D.STATES[ct[0]][1]; }

  // the save keeps every player as a plain list in this order (no field names a thousand times over)
  var FLD = ['id', 'f', 'l', 'p', 'a', 'y', 'u', 'no', 'A', 'K', 'o', 'T', 'X', 'lk', 'og', 'fl', 'sd', 'tr', 'pe', 'ct', 'hs', 'h', 'hr', 'hl', 'ha', 'r', 's2', 'S', 'L', 'aw', 'ev', 'nl', 'fm', 'gr', 'tn', 'inj', 'rise', 'lv', 'nl2', 'pj', 'cm', 'tc', 'cw', 'why', 'of', 'pt', 'gen', 'ath', 'iq', 'gw', 'o0', 'sp', 'cp', 'wy', 'lt', 'fav', 'tw'];   // saved by position: add to the end
  function pack(k) { var a = FLD.map(function (n) { var v = k[n]; return v === undefined ? null : n === 'S' && !v[0] ? 0 : v; }); while (a.length && a[a.length - 1] === null) a.pop(); return a; }
  function unpack(a) { var k = {}; for (var i = 0; i < a.length; i++) if (a[i] !== null) k[FLD[i]] = a[i]; if (k.S === 0) k.S = blank(); return k; }
  function packed() { var o = {}; for (var n in this) if (n !== 'toJSON' && n !== '_quiet') o[n] = n === 'pl' || n === 'hs' ? this[n].map(pack) : this[n]; o.pk = 1; return o; }
  function wake(C) {   // a world fresh from a save
    if (C.pk) { C.pl = C.pl.map(unpack); C.hs = C.hs.map(unpack); delete C.pk; }
    C.pl.concat(C.hs).forEach(function (k) { if (k.lk.length < 10) style(k); });   // v115
    C.pl.concat(C.hs).forEach(gift);   // v107: a class from before Athleticism and IQ
    C.pl.concat(C.hs).forEach(function (k) { if (k.wy) { delete k.wy; rounded(k); } });   // v150: v149's star types are gone
    if (C.jobs !== 1) { C.pl.concat(C.hs).forEach(rounded); C.jobs = 1; }   // v109
    if (!C.toJSON) C.toJSON = packed;
    return C;
  }
  // v109: a player from before the six-job OVR is rounded out like the pros (sim.js roundOut): the same overall, the same
  // ceiling, a more complete game. Nothing else about him moves
  function rounded(k) {
    var key = 'p' + k.id.slice(1) + ':' + k.sd, lk = decLook(k.lk);
    k.A = enc(H.roundOut(dec(k.A), k.p, lk, k.og, k.o, key)); k.K = enc(H.roundOut(dec(k.K), k.p, lk, k.og, k.T, key));
    k.o = Math.min(H.ovrFor(dec(k.A), k.p), k.T);
  }
  // runtime-only tables, never saved
  var RT = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function rt(C) {
    var x = RT.get(C);
    if (!x) { x = { ix: null, ros: null, rate: new WeakMap(), pow: null }; RT.set(C, x); }
    return x;
  }
  function dirty(C) { var x = rt(C); x.ros = null; x.ix = null; x.next = null; x.stock = null; }
  function rosters(C) {
    var x = rt(C); if (x.ros) return x.ros;
    var r = []; for (var i = 0; i < N; i++) r.push([]);
    C.pl.forEach(function (k) { if (k.u >= 0) r[k.u].push(k); });
    return (x.ros = r);
  }
  function index(C) {
    var x = rt(C); if (x.ix) return x.ix;
    var m = {}; C.pl.forEach(function (k) { m[k.id] = k; }); C.hs.forEach(function (k) { m[k.id] = k; }); (C.out || []).forEach(function (k) { if (!m[k.id]) m[k.id] = k; });
    return (x.ix = m);
  }
  function tier(C, u) { return D.CONFS[C.sc[u].c].tier; }
  function news(st, C, t, o) {
    o = o || {};
    C.news.unshift({ s: C.s, w: C.w, t: t, k: o.k || 'news', id: o.id || null, u: o.u == null ? null : o.u });
    if (C.news.length > 70) C.news.length = 70;
    if (o.big && H.addNews && !C._quiet) H.addNews(st, 'COLLEGE: ' + t);
  }

  // ------------------------------------------------------------------ growing up
  // How far below his ceiling a typical player is at each age. The gap is smaller for lower ceilings.
  var GAP = { 17: 24, 18: 21.5, 19: 18.5, 20: 15.5, 21: 12, 22: 8.5, 23: 6.2, 24: 4.4 };
  function gapF(pot) { return 0.4 + 0.6 * clamp((pot - 35) / 55, 0.2, 1.1); }
  function gapAt(age, pot) { return GAP[clamp(age, 17, 24)] * gapF(pot); }
  function potFrom(now, age) { var A = clamp(age, 17, 24), a0 = Math.floor(A), B = GAP[a0] + ((GAP[a0 + 1] || GAP[24]) - GAP[a0]) * (A - a0); return (now + B * (0.4 - 0.6 * 35 / 55)) / (1 - 0.6 * B / 55); }   // the ceiling a typical player of this age and ability would have
  // one year older: he closes part of the gap to his own ceiling. Minutes, coaching, work ethic and luck decide how much.
  // A few are slow: their bodies or their heads catch up in the pros, years later. Nobody can see it, and it is why a star is
  // sometimes picked fortieth. (Read from his id, so it is the same all his life.)
  function slow(k) { if (k.gen || k.lt === 1) return 1; if (k.lt === 2) return 0.4 + u01(k.id + 'slow') * 0.4; var u = u01(k.id + 'slow'); return u < 0.13 ? 0.12 + u * 3 : u < 0.2 ? 0.7 : 1; }
  // v111 (Shine: "instead of in the summer getting it, gradually throughout the season"): the same year of growth, in twelve
  // small steps while the season is played, one after every third round. Between seasons he only gets older (and sometimes
  // taller). C.gd is how much of this year's growth has been handed out: a save from the middle of an older season gets the
  // rest in the summer, the way it used to. k.gw is the part of a point he is working on, k.o0 what he was on opening night.
  var GROW_N = 12;
  function develop(C) {
    if ((C.gd || 0) >= 0.999) return;
    C.pl.forEach(function (k) {
      if (k.o0 == null) k.o0 = k.o;
      var a0 = clamp(k.a, 17, 23), gap = k.T - k.o0, hurt = k.inj > C.w, S = k.S, mp = S[0] ? S[2] / S[0] : 0, s = C.sc[k.u], roll = rnd(C);
      if (gap <= 0 || k.o >= k.T) return;
      var m = 0.62 + (s.co.d * 0.55 + s.dv * 0.45) / 100 * 0.5 + pe(k, 'work') * 0.42 + clamp(mp / 30, 0, 1) * 0.3 + g01(k.id + 'up' + C.s) * 0.3 - 0.27 + (u01(k.id + 'click' + C.s) < 0.07 ? 0.9 : 0);   // some years it all clicks
      m = clamp(m * slow(k) * TL.learn(asP(k)), 0.1, 2.3) * (hurt ? 0.3 : 1);
      k.gw = Math.round(((k.gw || 0) + (gap * (1 - GAP[a0 + 1] / GAP[a0]) * m + (k.y === 1 ? 0.35 : 0.05)) / GROW_N * (0.4 + roll * 1.2)) * 1000) / 1000;   // the first year in a college gym helps everybody a little
      if (k.gw >= 1) { k.gw = Math.round((k.gw - 1) * 1000) / 1000; setOvr(k, Math.min(k.o + 1, k.T)); rt(C).rate.delete(k); }
    });
    C.gd = Math.round(((C.gd || 0) + 1 / GROW_N) * 1000) / 1000;
  }
  function grow(C, k, dev, played, rest) {   // rest: how much of the year's growth is still to come (all of it, if nobody says)
    var a0 = clamp(k.a, 17, 23), base = (1 - GAP[a0 + 1] / GAP[a0]) * (rest == null ? 1 : rest), gap = k.T - k.o;
    k.a++;
    if (gap > 0 && base > 0.002) {
      var m = 0.62 + (dev || 0.5) * 0.5 + pe(k, 'work') * 0.42 + (played == null ? 0.1 : clamp(played / 30, 0, 1) * 0.3) + gauss(C) * 0.3 - 0.27; if (chance(C, 0.07)) m += 0.9;   // some summers it all clicks
      m *= slow(k) * TL.learn(asP(k));
      var d = Math.round(gap * base * clamp(m, 0.1, 2.3) + gauss(C) * 0.5);
      if (d > 0) setOvr(k, Math.min(k.o + d, k.T));
    }
    if (k.a <= 20 && chance(C, k.a <= 18 ? 0.22 : 0.1) && ht(k) < 87) { k.lk[6]++; if (k.lk[2] < k.lk[6] + 9 && chance(C, 0.8)) k.lk[2]++; k.gr = (k.gr || 0) + 1; }
    k.lk[7] = clamp(k.lk[7] + ri(C, 0, 5), 150, 300);
    var ty = { ath: k.ath, iq: k.iq, age: k.a }; TL.year(ty, false, function () { return rnd(C); }); k.ath = ty.ath; k.iq = ty.iq;
    style(k, 1);
    rt(C).rate.delete(k);
  }
  function left(C) { return clamp(1 - (C.gd || 0), 0, 1); }
  function setOvr(k, tgt) {
    if (tgt <= k.o) return;
    var at = dec(k.A), pk = dec(k.K), p = { attrs: at, peak: pk, pos: k.p, ovr: k.o, pot: k.T, ath: k.ath, iq: k.iq, look: decLook(k.lk), age: k.a, origin: k.og };
    var p0 = at.pass, A0; H.growTo(p, tgt); A0 = enc(p.attrs);
    p.attrs.pass = clamp(p.attrs.pass + TL.feel(p, p.attrs.pass - p0), p0, Math.max(p.attrs.pass, 95));   // v116: Passing follows how he reads the game
    k.A = enc(p.attrs); if (H.ovrFor(dec(k.A), k.p) > k.T) k.A = A0; k.o = H.ovrFor(dec(k.A), k.p);
  }

  // ------------------------------------------------------------------ making people
  var NOT_YET = { liga: 1, college4: 1, oneanddone: 1, juco: 1, undrafted: 1, tournament: 1, themiss: 1 };   // stories that need a career first
  function proxy(st, C) { return { rng: C.rng, league: { nextId: C.nid, _names: H.names(st), teams: [] }, player: null }; }
  function makeKid(st, C, pos, pot, age, o, opt) {
    opt = opt || {};
    var g = proxy(st, C), p = H.genProspect(g, pos, o, age, pot, pot < 86);
    C.rng = g.rng; C.nid = g.league.nextId;
    if (NOT_YET[p.origin]) p.origin = 'normal';
    var tr = H.makeTraits(p.origin, { composure: 47 + gauss(C) * 8, hustle: 50 + gauss(C) * 8, compassion: 51 + gauss(C) * 8 });
    var s = ''; for (var i = 0; i < 10; i++) s += clamp(Math.round(4.5 + gauss(C) * 2.3), 0, 9);
    return { id: 'k' + p.id.slice(1), f: p.first, l: p.last, p: p.pos, a: age, y: 0, u: -1, no: 0, A: enc(p.attrs), K: enc(p.peak), o: p.ovr, T: p.pot, X: p.potX,
      lk: encLook(p.look), og: p.origin, fl: p.flavor, sd: p.seed, tr: [tr.composure, tr.hustle, tr.compassion], pe: s, r: 0, s2: 0, aw: [], ev: [], ath: p.ath, iq: p.iq };
  }
  // the ceilings of a nationwide class: some years none, most years one or two franchise talents, sometimes three
  function classPots(C, n) {
    var u = rnd(C), stars = u < 0.2 ? 0 : u < 0.7 ? 1 : u < 0.96 ? 2 : 3, out = [], i;
    for (i = 0; i < stars; i++) out.push(Math.min(99, 90 + Math.abs(gauss(C)) * 1.6 + rnd(C) * 1.5 + (chance(C, 0.06) ? 3 : 0)));
    for (i = 0; out.length < n; i++) {
      var b = i < 74 ? 87 - 30 * Math.pow(i / 74, 0.56) : 57 - 6 * Math.pow((i - 74) / (n - 74), 0.9);
      out.push(clamp(b + gauss(C) * 1.8, 46, 89.4));
    }
    return out;
  }
  function pickHome(C) {
    if (chance(C, 0.05)) return [-1, ri(C, 0, D.ABROAD.length - 1)];
    var s = wpick(C, D.STATES, function (x) { return x[4]; }), i = D.STATES.indexOf(s);
    return [i, Math.min(s[5].length - 1, Math.floor(Math.pow(rnd(C), 1.3) * s[5].length))];
  }
  var POWER = D.HIGH.filter(function (h) { return h[3]; }).length;
  function pickSchoolHS(C, k, good) {
    if (k.ct[0] < 0 || chance(C, 0.02 + clamp(good, 0, 1.5) * 0.17)) {   // the national powerhouses recruit too, mostly nearby
      return wpick(C, D.HIGH.slice(0, POWER).map(function (h, i) { return i; }), function (i) { return k.ct[0] < 0 ? 1 : 0.15 + Math.exp(-D.miles(D.HIGH[i][2], k.ct[0]) / 500); });
    }
    var list = D.BY_STATE[k.ct[0]], city = D.STATES[k.ct[0]][5][k.ct[1]], near = list.filter(function (i) { return D.HIGH[i][1] === city; });
    return near.length && chance(C, 0.6) ? pick(C, near) : pick(C, list);
  }
  // what the recruiting services see: ability today, a nose for upside (not a good one), the platform he plays on, and luck
  function hsPerceived(C, k) {
    var big = k.ct[0] >= 0 ? D.STATES[k.ct[0]][4] : 5;
    return k.o + (seenT(k) - potFrom(k.o, 17)) * 0.13 + tools(k) * 0.35 + (D.HIGH[k.hs][3] ? 1.3 : 0) + (big >= 6 ? 0.5 : big <= 1 ? -1.6 : 0) + gauss(C) * 3 + (k.gen ? 30 : 0);
  }
  // half stars by standing in the class, nudged by how strong the class is
  var HS_CUT = [[10, 0.055], [9, 0.135], [8, 0.29], [7, 0.465], [6, 0.61], [5, 0.735], [4, 0.84], [3, 0.905], [2, 0.955]];
  function rankClass(C, cls) {
    cls.forEach(function (k) { k._v = hsPerceived(C, k); });
    cls.sort(function (a, b) { return b._v - a._v; });
    var top = 0; for (var i = 0; i < 12; i++) top += cls[i]._v / 12;
    var lift = clamp((top - 65) * 0.004, -0.02, 0.02);
    cls.forEach(function (k, i) {
      k.hr = i + 1; k.h = 0;
      for (var j = 0; j < HS_CUT.length; j++) if ((i + 0.5) / cls.length <= HS_CUT[j][1] + lift * (j < 3 ? 1 : 0)) { k.h = HS_CUT[j][0]; break; }
      k.r = k.h / 2; k.s2 = k.h; delete k._v;
    });
    return cls;
  }
  // his high school numbers and honours, from what he can do and who he played with
  function hsLine(C, k, mates) {
    var a = dec(k.A), lv = clamp((k.o - 38) / 30, 0, 1), sc = (Math.max(a.three, a.mid) * 0.45 + Math.max(a.layup, a.inside, a.dunk) * 0.55 - 45) / 35, pi = PI[k.p];
    var pts = clamp(9 + lv * 12 + clamp(sc, 0, 1) * 7 + gauss(C) * 2.2 - (mates > 1 ? 2 : 0), 6, 36);
    var reb = clamp([3.5, 4.2, 6, 8, 9.5][pi] * (0.55 + a.reb / 90) + gauss(C) * 0.9 + (ht(k) - 78) * 0.15, 1.5, 17);
    var ast = clamp([6, 3.4, 2.7, 1.9, 1.5][pi] * (0.35 + a.pass / 75) + gauss(C) * 0.6, 0.4, 12);
    k.hl = [r1(pts), r1(reb), r1(ast), r1(clamp(a.steal / 40 + gauss(C) * 0.3, 0.3, 4)), r1(clamp([0.2, 0.3, 0.7, 1.4, 2.3][pi] * a.block / 50 + gauss(C) * 0.2, 0, 5.5)), Math.round(clamp(44 + (k.o - 50) * 0.4 + pi * 1.8 + gauss(C) * 3, 34, 68))];
    var q = lv * 0.7 + (D.HIGH[k.hs][3] ? 0.3 : 0), ha = {};
    var t = (chance(C, q * 0.55) ? 1 : 0) + (chance(C, q * 0.35) ? 1 : 0) + (chance(C, q * 0.12) ? 1 : 0); if (t) ha.t = t;   // state titles
    if (k.hr <= 26) ha.aa = 1;                                                // national high school all-star game
    if (k.hr <= 60 && chance(C, 0.22) || k.hr <= 8 && chance(C, 0.5)) ha.poy = 1;   // player of the year in his state
    if (k.hl[0] >= 25 && chance(C, 0.35)) ha.sc = 1;                          // the school's all-time scorer
    if (k.a >= 17 && k.hr > 90 && chance(C, 0.1)) ha.late = 1;                // only started playing late
    k.ha = ha;
  }
  // Once in a while (about one class in eight) a player comes along whom everybody can see: far ahead of his age, built for the
  // position, the No. 1 recruit in the country from the first day. Four times in five the ceiling is as high as it looks.
  // `gen`: 1 while the country believes it, 2 once his college seasons have cooled the talk. Never two at a time.
  var GEN_ODDS = 0.12;
  function genOn(k) { return k.gen === 1; }
  // v139 (Shine: "the top 5 ovrs are all pgs"): kids grow up playing what gets you noticed, and that is what the league is short
  // of. A prospect with a star's ceiling (84 and up) is more likely to play a position with few stars, counting the
  // league's own (sim.js posStars) and the ones already in school. So no position runs the league for
  // good, whatever happened to it. Everybody else plays anything, as before.
  function posPull(st, C) {
    var s = H.posStars(st); C.pl.concat(C.hs).forEach(function (k) { if (k.T > H.POS_AT) s[PI[k.p]] += (k.T - H.POS_AT) * 0.8; });
    return s;
  }
  function starPos(C, Q, pot) {   // one roll of the dice, like any other prospect; Q counts him for the next one
    var w = H.posLack(Q), r = rnd(C), tot = 0, i; for (i = 0; i < 5; i++) tot += w[i];
    r *= tot; for (i = 0; i < 4; i++) { r -= w[i]; if (r <= 0) break; }
    Q[i] += (pot - H.POS_AT) * 0.8; return POS[i];
  }
  // v155 (Shine: "All of these superstars and hof are number 1 out of hs and drafted top three, i want Jokic and Shai type players"): a star's
  // ceiling does not always show at seventeen. OVERLOOKED of the kids who have one (84 and up) are far behind it: k.lt 2 is years away and grows
  // slowly in school too, so nobody ranks him and he goes late in the draft or not at all; k.lt 1 is a year or two behind, the mid-ranked recruit
  // who is suddenly a lottery pick. The recruiting services, the scouts and the front offices are not told, and neither is the player of the game.
  var OVERLOOKED = [0.24, 0.24];
  function seenT(k) { return k.lt ? Math.min(k.T, potFrom(clamp(k.o, 38, 80), k.a) + 3) : k.T; }   // the part of the truth that gets through to people who watch players for a living
  function hidden(C) { var u = rnd(C); return u < OVERLOOKED[0] ? 2 : u < OVERLOOKED[0] + OVERLOOKED[1] ? 1 : 0; }
  function makeClass(st, C, n, older) {
    var G = !older && !C.pl.concat(C.hs).some(genOn) && chance(C, GEN_ODDS), pots = classPots(C, n);
    if (G) { pots.sort(function (a, b) { return b - a; }); pots[0] = chance(C, 0.8) ? 96 + rnd(C) * 3 : 86 + rnd(C) * 6; }
    var Q = posPull(st, C), cls = pots.map(function (pot, i) {
      if (G && i === 0) {
        var ps = starPos(C, Q, pot), o = 70 + ri(C, 0, 3), g = null, q;
        for (var t = 0; t < 10 && (!g || g.T < Math.round(pot) - 1); t++) { q = makeKid(st, C, ps, Math.round(pot), 17, o); if (!g || q.T > g.T) g = q; }   // a body that can carry a ceiling like this
        g.gen = 1; g.X = pot >= 95 ? ri(C, 2, 4) : -ri(C, 0, 2);
        var up = ri(C, 1, 2); g.lk[6] = Math.min(88, g.lk[6] + up); g.lk[2] = Math.min(g.lk[6] + 9, g.lk[2] + up + 2); return g;
      }
      var pos = pot > H.POS_AT ? starPos(C, Q, pot) : POS[ri(C, 0, 4)], early = gauss(C), late0 = 0, late = chance(C, 0.055) ? 14 + rnd(C) * 9 : chance(C, 0.08) ? 5 + rnd(C) * 7 : chance(C, 0.1) ? -5 - rnd(C) * 5 : 0;   // a few nobody has noticed yet, some bloom late, some early
      if (slow({ id: 'k' + C.nid }) < 0.6) late0 = 6 + rnd(C) * 7;
      var lt = pot > H.POS_AT ? hidden(C) : 0; if (lt) { early = Math.min(early, 0.5); late = lt === 2 ? 20 + rnd(C) * 11 : 8 + rnd(C) * 7; late0 = 0; }   // v155
      var o = clamp(pot - gapAt(17, pot) - early * 4 - late - late0, 34, Math.min(pot - 4, 71)), k = makeKid(st, C, pos, pot, 17, o);
      if (lt) k.lt = lt; return k;
    });
    var by = cls.slice().sort(function (a, b) { return b.o - a.o; });
    cls.forEach(function (k) { k.ct = pickHome(C); k.a = chance(C, 0.12) ? 18 : 17; });
    by.forEach(function (k, i) { k.hs = pickSchoolHS(C, k, 1 - i / n); });
    // a friend who moved schools to play with him: two ranked kids, one locker room
    by.slice(0, 90).forEach(function (k) { if (chance(C, 0.05)) { var q = pick(C, by.slice(0, 140)); if (q !== k && q.ct[0] >= 0 && k.ct[0] >= 0) { q.hs = k.hs; if (chance(C, 0.6)) q.ct = k.ct.slice(); } } });
    cls.forEach(function (k) { family(st, C, k); });
    rankClass(C, cls);
    var at = {}; cls.forEach(function (k) { if (k.hr <= 150) at[k.hs] = (at[k.hs] || 0) + 1; });
    cls.forEach(function (k) { hsLine(C, k, at[k.hs] || 1); });
    return cls;
  }
  // family ties: a parent who played somewhere, an older brother in college or in the pros, and (years in) the sons of retired pros
  function family(st, C, k) {
    if (k.ct[0] < 0) return;
    var u = rnd(C);
    if (u < 0.018 && C.pl.length) {   // the younger brother of a college player
      var b = pick(C, C.pl); if (b.ct[0] < 0 || b.fm) return;
      rename(st, k, b.l); k.ct = b.ct.slice(); k.hs = b.hs; k.lk[0] = b.lk[0]; k.fm = ['bro', b.id, name(b), b.u]; b.fm = ['bro', k.id, name(k), -1];
    } else if (u < 0.03 && C.s >= 16) {   // the son of a retired pro
      var L = (st.league.ret || []).filter(function (r) { return r.out && C.s - r.out <= 14 && C.s - r.out + (r.age || 34) - 18 >= 20 && (r.yrs || 0) >= 5; });
      if (!L.length) return; var d = pick(C, L), cu = lastSchool(d.col || C.ar[d.id]);
      rename(st, k, d.last || d.name.split(' ').pop()); k.og = 'legacy'; k.fm = ['dad', d.id, d.name, cu]; if (d.look && d.look.skin != null) k.lk[0] = d.look.skin;
    } else if (u < 0.075 || k.og === 'legacy' || k.og === 'hoopfamily') {   // a parent who wore the jersey
      var near = D.LIST.map(function (s) { return s.i; });
      k.fm = [chance(C, 0.62) ? 'pa' : 'ma', null, null, wpick(C, near, function (i) { return Math.exp(-D.miles(L_(i).state, k.ct[0]) / 600) + 0.05; })];
    }
  }
  // v162 (Shine: "Some highschool recruits have favorite players which are usually one of the goats or a legend he plays like that influences
  // his college choice based off where they went and it will slightly effect the team they want to be on in the league"). About a third of a class
  // grew up watching somebody: k.fav = [his id, his name, the college he went to (-1 none), the team he is known for]. It is somebody he plays
  // like (compare.js, his senior year next to that player's best seasons), and the bigger the career (the Hall of Fame's points) the more kids
  // it reaches. Most of them pick a great: 15 points and up, the Hall's own bar, retired or still playing. A few pick a star of today. You count too.
  // No league dice, so nothing else about a class changes.
  // v163 (Shine: "also a goat, like one of the top 3 players in the hof rating, their goat, meaning a pf who rebounds and plays defense's idol can still
  // be Dash"): GOAT of them simply love one of the three greatest careers there are, whatever they play themselves. fav[4] is 1 for those
  var GOAT = 0.4; function goatKid(k) { return u01(k.id + ':' + k.sd + 'favtop') < GOAT; }
  var FAV = 0.38, FAV_GREAT = 15, FAV_LIKE = 0.6;
  function knownFor(st, p, me) {   // the team he played the most games for
    if (!me && p.legendOf) return p.legendOf; var n = {}, top = null;
    if (me) (p.career && p.career.seasons || []).forEach(function (s) { n[s.teamId] = (n[s.teamId] || 0) + 1; });
    else (p.cx || []).concat(p.sx && p.sx.r ? [p.sx] : []).forEach(function (x) { if (x.t && x.r) n[x.t] = (n[x.t] || 0) + (x.r[0] || 0); });
    for (var t in n) if (top == null || n[t] > n[top]) top = t; return top || p.tid || p.teamId || (st.league.teams.filter(function (q) { return q.roster.indexOf(p) >= 0; })[0] || {}).id || null;
  }
  function idols(st, C) {   // gives a function that hands one kid his favorite player, if he has one
    var by = {}, fame = {}, pts = {}, Cm = CM(), Hl = HL();
    var put = function (p, g, out) { by[p.id] = p; pts[p.id] = g; fame[p.id] = g * Math.pow(0.97, out || 0); };
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { put(p, Hl.points(p)); }); }); ((st.fo && st.fo.pool) || []).forEach(function (p) { put(p, Hl.points(p)); });
    (st.league.ret || []).forEach(function (r) { if (r.id !== 'me') put(r, r.pts || 0, Math.max(0, C.s - (r.out || C.s))); });   // the further back, the fewer kids saw him
    if (st.player && !st.commish) { by.me = st.player; fame.me = pts.me = Hl.myCase(st).pts || 0; }
    var top = Object.keys(pts).filter(function (id) { return pts[id] >= FAV_GREAT; }).sort(function (a, b) { return pts[b] - pts[a] || (a < b ? -1 : 1); }).slice(0, 3);
    return function (k) {
      if (k.fav || u01(k.id + ':' + k.sd + 'fav') >= FAV) return;
      if (top.length && goatKid(k)) return give(k, roll(k, top, function (id) { return Math.pow(pts[id], 0.7); }), 1);
      if (!Cm || !k.hl) return;
      var A0 = Cm.alikes(st, k, 'hs').filter(function (x) { return x.v >= 0.4; }), G = A0.filter(function (x) { return fame[x.e.id] >= FAV_GREAT; }), L = A0.filter(function (x) { return x.v >= FAV_LIKE && fame[x.e.id] >= 3; });   // a great reaches kids who are only something like him
      var lot = u01(k.id + ':' + k.sd + 'favg');
      if (G.length ? !L.length || lot < 0.88 : lot < 0.7) L = G; if (!L.length) return;   // a young league has no great at every position yet: most of those kids have nobody
      give(k, roll(k, L, function (x) { return Math.pow(fame[x.e.id], 0.7) * Math.exp((x.v - 0.6) * 9); }).e.id);
    };
    function roll(k, L, f) { var tot = 0, w = L.map(function (x) { var v = f(x); tot += v; return v; }), r = u01(k.id + ':' + k.sd + 'favw') * tot, i = 0; while (i < L.length - 1 && (r -= w[i]) >= 0) i++; return L[i]; }
    function give(k, id, goat) {
      var p = by[id], me = id === 'me', sch = me && p.draft && D.BY_NAME[p.draft.school], A = C.ar[id];
      k.fav = [id, p.name, me ? (sch ? sch.i : -1) : lastSchool(p.col || A && A.c), knownFor(st, p, me)]; if (goat) k.fav.push(1);
    }
  }
  // for the screens: who he is today, or nothing if that player is not in this world any more
  function favOf(st, c) {
    var f = c && c.fav, C = st.col; if (!f) return null; var me = f[0] === 'me', p = me ? (st.commish ? null : st.player) : H.findAny(st, f[0]) || (st.league.ret || []).filter(function (r) { return r.id === f[0]; })[0], A = C && C.ar[f[0]];
    if (!p && !A) return null; var t = function (id) { return st.league.teams.filter(function (x) { return x.id === id; })[0] || null; };
    return { id: f[0], goat: !!f[4], me: me, name: p ? p.name : A.n, pos: p ? p.pos || p.position : A.p, no: p ? p.number : A.no, look: p ? p.look : A.lk ? decLook(A.lk) : null, u: f[2], team: t(f[3]), hof: !!(p && p.hof), out: me ? !p : !p || !!p.retired, pro: !!p };
  }
  // once: the kids who were here before v162, and the GOAT kids v162 gave somebody else (not one who already followed him to school)
  function grewUp(st, C) { var A = C.hs.concat(C.pl); if (C.fv) A.forEach(function (k) { if (k.fav && goatKid(k) && k.why !== 'idol') delete k.fav; }); C.fv = 2; A.forEach(idols(st, C)); }
  function rename(st, k, last) { var S = H.names(st), n0 = name(k); if (S[k.f + ' ' + last]) return; delete S[n0]; k.l = last; S[name(k)] = 1; }
  function lastSchool(col) { var L = col && col.L; return L && L.length ? L[L.length - 1][1] : -1; }

  // ------------------------------------------------------------------ coaches and programs
  var CO_F = ['Walt', 'Gene', 'Mick', 'Tubby', 'Rollie', 'Frank', 'Dana', 'Kim', 'Bobby', 'Lou', 'Hank', 'Skip', 'Ray', 'Dawn', 'Nolan', 'Gil', 'Curtis', 'Marv', 'Leon', 'Tara', 'Eddie', 'Clyde', 'Norm', 'Pat', 'Rick', 'Vic', 'Sonny', 'Cal', 'Buzz', 'Earl', 'Nell', 'Otis', 'Chet', 'Archie', 'Mo', 'Lefty', 'Dale', 'Iris', 'Jud', 'Wes'];
  var STYLES = ['balanced', 'run and gun', 'lockdown defense', 'let it fly', 'pound it inside'];
  function makeCoach(C, q, first) {
    var l = pick(C, H.LAST), f = pick(C, CO_F), v = function (m) { return Math.round(clamp(q * 0.6 + 22 + m + gauss(C) * 13, 20, 98)); };
    return { n: f + ' ' + l, d: v(0), r: v(0), t: v(0), a: ri(C, 38, 62), h: C.s - (first ? ri(C, 0, 9) : 0), st: ri(C, 0, 4), hot: 0, w: 0, l: 0 };
  }
  function pullOf(C, u) { var s = C.sc[u]; return (s.pr * 0.5 + s.rc * 0.3 + nilIdx(s.nil) * 0.2) / 100; }   // how hard this program is to turn down, 0..1
  function nilIdx(v) { return clamp(Math.log(Math.max(60, v) / 100) / Math.log(150) * 100, 0, 100); }
  function standard(C, u) { return clamp(0.15 + pullOf(C, u) * 4.45, 0.8, 4.6); }   // the stars this program is used to
  var MV = [3, 5, 8, 15, 30, 60, 120, 220, 420, 750, 1400];   // NIL value ($K a year) by half star
  function recruitValue(k) { return MV[k.h] * (genOn(k) ? 1.7 : 1) * (k.hr <= 25 ? 1 + (26 - k.hr) * 0.045 : 1); }
  function playerValue(k) {   // a returning player or a transfer: his reputation now, and what he just did
    var i = clamp(Math.round(k.r * 2), 0, 10), S = lastLine(k), pp = S ? S.pts / Math.max(1, S.gp) : 0;
    return MV[i] * (genOn(k) ? 1.7 : 1) * (0.85 + clamp(pp / 20, 0, 1.2) * 0.8);
  }
  function lastLine(k) {   // this season's (or his last season's) line as an object
    var S = k.S && k.S[0] ? k.S : null; if (S) return tot(S);
    var l = k.L && k.L[k.L.length - 1]; return l ? lineObj(l) : null;
  }
  function tot(S) { var o = {}; for (var n in K_) o[n] = S[K_[n]] || 0; return o; }
  var LN = ['s', 'u', 'y', 'gp', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta'];
  function lineObj(l) { var o = {}; LN.forEach(function (n, i) { o[n] = l[i] || 0; }); return o; }
  function lineOf(C, k) { var S = k.S; return [C.s, k.u, k.y].concat([0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(function (i) { return S[i]; })); }

  // the board before there is anything to watch: last season's names, the freshmen and what the scouts already know
  function opening(C) { if (C.ph === 'season' && !C.mock.length && C.pl.length) C.mock = mockDraft(C); }
  function genWatch(st, C) {
    C.hs.concat(C.pl).filter(genOn).forEach(function (k) {
      if (!k.y) news(st, C, 'GENERATIONAL: ' + name(k) + ', a ' + H.fmtHeight(ht(k)) + ' ' + k.p + ' from ' + town(k.ct) + ', is being called the best prospect in a generation. He picks a college this season.', { k: 'gen', id: k.id, big: 1 });
      else news(st, C, 'GENERATIONAL: ' + name(k) + ' ' + (k.y === 1 ? 'opens his freshman season' : 'is back') + ' at ' + L_(k.u).name + '. Pro scouts already see the next face of the league.', { k: 'gen', id: k.id, u: k.u, big: 1 });
    });
  }

  // ------------------------------------------------------------------ a new world
  function ensure(st) {
    if (!H || !st || !st.league) return null;
    var C = st.col;
    if (C && C.v === MODEL) { wake(C); catchUp(st, C); opening(C); if (!C.rp) reports(st, C); if (!C.ho) oldPros(st, C); if (!C.dc) openBook(st, C); if (C.fv !== 2) grewUp(st, C); if (!C.tw) twists(st, C); return C; }
    var S = st.season || 1, done = st.phase === 'offseason' && st.fo && st.fo.lastDraft && st.fo.lastDraft.s === S;   // an older save past its draft gets next season's world
    C = st.col = { v: MODEL, rng: hash('college:' + (st.player && st.player.name || '') + ':' + (st.rng >>> 0) + ':' + S), nid: 1, s: done ? S + 1 : S, s0: done ? S + 1 : S, w: 0, ph: 'season',
      sc: [], pl: [], hs: [], out: [], news: [], hist: [], rec: {}, ar: {}, sch: [], gm: [], por: [], mock: [], tr: null };
    C._quiet = 1; wake(C);
    D.LIST.forEach(function (s) {
      C.sc.push({ c: s.conf, pr: s.pr, b: s.pr, nil: s.nil, fan: s.fan, hi: s.hist, rc: s.rec, dv: s.dev, co: null, ti: [], ff: [], ap: [], hs: [], rec: {}, re: [], cl: [], w: 0, l: 0, cw: 0, cl2: 0, rk: 0 });
    });
    C.sc.forEach(function (s) { s.co = makeCoach(C, s.pr, true); });
    firstRosters(st, C);
    backgrounds(st, C);
    oldHistory(st, C);
    seniors(st, C);
    startSeason(st, C, true);
    if (done) C.wait = 1;            // it tips off with the next pro season
    genWatch(st, C);
    delete C._quiet;
    catchUp(st, C); opening(C); reports(st, C); oldPros(st, C); openBook(st, C); grewUp(st, C); twists(st, C);
    return C;
  }
  // ------------------------------------------------------------------ v152: the draft book
  // Every draft class stays on file, whatever happens to its players: C.dc[season] = [[pick, player id, name, position, team id,
  // school (-1 none), stars x2 (null unknown), once he is gone: [seasons, All-Star picks, MVPs, titles]]], in the order they were called.
  function everyPro(st, C) { var F = st.fo || {}, o = []; st.league.teams.map(function (t) { return t.roster; }).concat([F.pool || [], F.adds || [], C.ov || []]).forEach(function (L) { L.forEach(function (p) { if (p && p.id && !p.isMe) o.push(p); }); }); return o; }
  function openBook(st, C) {   // once: a new league's young pros, or everything an older save still knows
    var F = st.fo || {}, by = {}, seen = {}; C.dc = {};
    var put = function (s, e) { if (seen[e[1]]) return; seen[e[1]] = 1; (by[s] = by[s] || []).push(e); };
    if (F.lastDraft) F.lastDraft.picks.forEach(function (d) { put(F.lastDraft.s, bookLine(d)); });
    var P = everyPro(st, C).filter(function (p) { return p.draft && p.draft.pick && p.draft.s != null; }), cls = {};
    P.forEach(function (p) { (cls[p.draft.s] = cls[p.draft.s] || []).push(p); });
    Object.keys(cls).forEach(function (s) { oneEach(st, +s, cls[s]); });
    P.forEach(function (p) { if (p.draft.pick) put(p.draft.s, [p.draft.pick, p.id, p.name, p.pos, p.draft.team, lastSchool(p.col), p.col && p.col.s2 != null ? p.col.s2 : null]); });
    (F.log || []).forEach(function (e) {   // picks who are out of the league already, as long as the transactions remember them
      var m = e.k === 'draft' && e.pid && /^#(\d+) .*?: (.+) \(([A-Z]+), \d+ OVR/.exec(e.txt || ''); if (!m || seen[e.pid]) return;
      var A = C.ar[e.pid]; put(e.s, [+m[1], e.pid, m[2], m[3], e.t[0], A ? lastSchool(A.c) : -1, A && A.c && A.c.s2 != null ? A.c.s2 : null]);
    });
    Object.keys(by).forEach(function (s) { C.dc[s] = by[s].sort(function (a, b) { return a[0] - b[0]; }); });
  }
  // The young pros a league starts with were each given a likely draft spot on their own, so several could share one. Nobody shares:
  // the better player keeps the higher spot. Picks from a draft that was really held (they have a round), and yours, never move.
  function oneEach(st, s, L) {
    var used = {}, me = myPick(st, s), free = L.filter(function (p) { return !p.draft.round; }), best = function (p) { return Math.max(p.ovr || 0, p.pot || 0); }, at = 0, i;
    if (me) used[me] = 1; L.forEach(function (p) { if (p.draft.round) used[p.draft.pick] = 1; });
    free.sort(function (a, b) { return a.draft.pick - b.draft.pick || best(b) - best(a) || (a.id < b.id ? -1 : 1); });
    var spots = free.map(function (p) { at = Math.max(at + 1, p.draft.pick); while (used[at]) at++; return at; });
    for (i = spots.length - 1, at = 61; i >= 0; i--) { at = Math.min(at - 1, spots[i]); while (used[at]) at--; spots[i] = at; }   // a crowded class still ends at 60
    free.forEach(function (p, j) { p.draft.pick = Math.max(0, spots[j]); if (!p.draft.pick) p.undrafted = 1; });
  }
  function myPick(st, s) { var d = !st.commish && st.player && st.player.draft; return s === 0 && d && d.pick ? d.pick : 0; }   // your class came in the summer before the first season
  function bookLine(d) { return [d.pick, d.pid, d.name, d.pos, d.tid, d.u == null ? -1 : d.u, d.s2 == null ? null : d.s2]; }
  function bookDraft(st, LD) { var C = st.col; if (C && C.dc) C.dc[LD.s] = LD.picks.map(bookLine); }
  function bookFind(C, id) { for (var s in C.dc || {}) for (var i = 0; i < C.dc[s].length; i++) if (C.dc[s][i][1] === id) return { s: +s, e: C.dc[s][i] }; return null; }
  // v146: the pros who left college before their scouting report was kept get one, once: a new league's, and an older save's
  function reports(st, C) {
    if (!CS()) return; C.rp = 1;
    st.league.teams.map(function (t) { return t.roster; }).concat([(st.fo && st.fo.pool) || [], (st.fo && st.fo.adds) || [], C.ov || []]).forEach(function (L) { L.forEach(function (p) { if (p) report(st, p); }); });
  }
  function report(st, p) { if (p.attrs && p.col && !p.col.rp && p.col.L && p.col.L.length) p.col.rp = CS().pastReport(st, p); return p.col; }
  // v165: "X with a jetpack" (compare.js nick). Out of high school it is said the day his class is; in college when there are ten games to go by, twice
  // more during the season and at the end. It goes with him to the pros. A new league and an older save get theirs once, the pros' from men older than they are
  function nick(st, C, m) { if (!CM()) return; CM().fresh(); CM().nick(st, m === 'hs' ? C.hs : C.pl, m); CM().fresh(); }
  function twists(st, C) {
    if (!CM() || !CS()) return; C.tw = 1; nick(st, C, 'hs'); CM().nick(st, C.pl, 'hs'); nick(st, C, 'col');
    var L = everyPro(st, C).filter(function (p) { return p.attrs && p.col && !p.col.tw && !p.col.pro && p.col.L && p.col.L.length; }).map(function (p) { var k = CS().pastKid(p); k.p0 = p; k.hl = p.col.hl; k.s2 = p.col.s2; k.L = p.col.L; return k; }), old = function (k) { return k.p0.age + 4; };
    ['hs', 'col'].forEach(function (m) { CM().nick(st, L, m, old); }); L.forEach(function (k) { if (k.tw) k.p0.col.tw = k.tw; });
  }
  // four years of classes that have already chosen: the best of the older ones are gone to the pros
  function firstRosters(st, C) {
    var need = C.sc.map(function () { return ROSTER; }), have = C.sc.map(function () { return [0, 0, 0, 0, 0]; });
    for (var y = 1; y <= 4; y++) {
      var S1 = C.s; C.s = S1 - y;                                // he picked a school y years ago
      var cls = makeClass(st, C, [0, 238, 226, 218, 212][y], y > 1);
      for (var i = 1; i < y; i++) cls.forEach(function (k) { grow(C, k, 0.5, 16); });
      cls.forEach(function (k) { k.a = 17 + y + (k.a > 17 + y - 1 ? 1 : 0); });
      cls = cls.filter(function (k) {
        if (y === 1) return true;
        var v = stockRaw(k); if (k.T >= 85 && chance(C, [0, 0, 0.55, 0.8, 0.9][y])) return false; return !(v > 84.5 && chance(C, 0.55 + 0.12 * y) || v > 80 && chance(C, 0.16 * (y - 1)) || chance(C, 0.03 * (y - 1)));
      });
      C.s = S1;
      cls.sort(function (a, b) { return a.hr - b.hr; });
      cls.forEach(function (k) {
        var pi = PI[k.p], opts = [];
        for (var u = 0; u < N; u++) if (need[u] > (4 - y) * 3.1 && have[u][pi] < 4) opts.push(u);
        if (!opts.length) return;
        var std = k.h / 2, w = wpick(C, opts, function (u) { var g = standard(C, u) - std; return Math.exp(-g * g * 1.6) * (L_(u).state === k.ct[0] ? 2.4 : 1) * Math.exp(-D.miles(L_(u).state, Math.max(0, k.ct[0])) / 2600) * (4 - have[u][pi]); });
        need[w]--; have[w][pi]++;
        k.y = y; enroll(C, k, w); C.pl.push(k);
        k.nl = Math.round(playerValue(k)); k.ev.push([C.s - y, 'C', w]);
        k.L = []; for (var j = 1; j < y; j++) k.L.push(guessLine(C, k, C.s - y + j, j));
        if (y > 1) { var g2 = (k.o - (gapFree(k))) * 0.12 + gauss(C) * 0.5; k.r = clamp(k.r + g2, 0.4, 5); k.s2 = Math.round(k.r * 2); }
      });
    }
    fillRosters(st, C);
  }
  function gapFree(k) { return 46 + k.h * 1.9; }   // about what a player with these high school stars is after a year or two
  function enroll(C, k, u) {
    k.u = u; delete k.of; delete k.tc; delete k.cm;
    var used = {}; C.pl.forEach(function (q) { if (q.u === u && q !== k) used[q.no] = 1; });
    (C.sc[u].re || []).forEach(function (r) { used[r[2]] = 1; });
    var n = k.no || ri(C, 0, 35), t = 0; while (used[n] && t++ < 200) n = t < 60 ? ri(C, 0, 35) : ri(C, 0, 99); k.no = n;
    k.S = blank(); dirty(C);
  }
  function blank() { var a = []; for (var i = 0; i < KN; i++) a.push(0); return a; }
  // a believable season from before this world was simulated
  function guessLine(C, k, s, y, u) {
    var a = dec(k.A), pi = PI[k.p], back = clamp((k.y || 4) - y, 0, 3), lv = clamp((k.o - back * 3.4 - (44 + (tier(C, u == null ? k.u : u)) * 5.5)) / 18, 0, 1), gp = ri(C, 28, 36), mn = clamp(9 + lv * 26 + gauss(C) * 3, 5, 37), f = mn / 36;
    var pts = f * (7 + lv * 13 + gauss(C) * 1.5), fga = pts / 1.27, tpa = fga * clamp(0.36 + (a.three - 58) * 0.012 - pi * 0.05, 0.01, 0.6), tpp = clamp(0.34 + (a.three - 58) * 0.0035, 0.2, 0.45), fta = fga * 0.3, ftp = clamp(0.7 + (a.ft - 58) * 0.005, 0.45, 0.92);
    var tpm = tpa * tpp, ftm = fta * ftp, fgm = Math.min(fga * 0.66, (pts - tpm - ftm) / 2); pts = 2 * fgm + tpm + ftm;
    var R = function (x) { return Math.max(0, Math.round(x * gp)); };
    return [s, u == null ? k.u : u, y, gp, R(mn), R(pts), R(f * [3.4, 4.2, 5.8, 8, 9.2][pi] * (0.5 + a.reb / 110)), R(f * [5.6, 3, 2.4, 1.7, 1.4][pi] * (0.35 + a.pass / 95)), R(f * a.steal / 48), R(f * [0.2, 0.3, 0.7, 1.3, 2.1][pi] * a.block / 58), R(f * 2.4), R(fgm), R(fga), R(tpm), R(tpa), R(ftm), R(fta)];
  }
  // programs that come up short add a local walk-on or a late bloomer nobody else wanted
  function fillRosters(st, C) {
    var ros = rosters(C).map(function (r) { return r.length; }), cnt = rosters(C).map(function (r) { var c = [0, 0, 0, 0, 0]; r.forEach(function (k) { c[PI[k.p]]++; }); return c; });
    for (var u = 0; u < N; u++) while (ros[u] < ROSTER) {
      var c = cnt[u], p = c.indexOf(Math.min.apply(null, c)), base = 47 + tier(C, u) * 3;
      var k = makeKid(st, C, POS[p], clamp(base + 9 + gauss(C) * 4, 48, 74), 18, base - 3 + gauss(C) * 2.5);
      k.ct = chance(C, 0.6) ? [L_(u).state, ri(C, 0, D.STATES[L_(u).state][5].length - 1)] : pickHome(C); k.hs = pickSchoolHS(C, k, 0);
      k.h = k.s2 = chance(C, 0.35) ? 2 : 0; k.r = k.h / 2; k.hr = 0; hsLine(C, k, 1); k.y = 1; k.L = [];
      enroll(C, k, u); C.pl.push(k); k.nl = 3; k.ev.push([C.s - 1, 'W', u]);
      ros[u]++; c[p]++;
    }
    dirty(C);
  }

  // ------------------------------------------------------------------ the schedule
  // 16 games outside the conference (two of them in midseason), then 14 inside it, everybody twice.
  function startSeason(st, C, first) {
    C.w = 0; C.ph = 'season'; C.gm = []; C.tr = null; C.por = []; C.mock = []; C.mk0 = null; C.ct = null; C.awd = null; C.dec = [];
    var x = rt(C); x.pow = null; dirty(C);
    C.sc.forEach(function (s) { s.w = s.l = s.cw = s.cl2 = 0; s.rk = 0; s.sk = 0; });
    C.gd = 0; C.pl.forEach(function (k) { if (!k.S) k.S = blank(); k.o0 = k.o; delete k.sp; });
    var confs = D.CONFS.map(function () { return []; }); C.sc.forEach(function (s, u) { confs[s.c].push(u); });
    var conf = [], r, i;
    confs.forEach(function (T) {
      T = shuffle(C, T.slice());
      for (r = 0; r < 7; r++) {
        for (i = 0; i < 4; i++) { var a = T[i], b = T[7 - i], h = (r + i) % 2; (conf[r] = conf[r] || []).push(h ? a : b, h ? b : a); (conf[r + 7] = conf[r + 7] || []).push(h ? b : a, h ? a : b); }
        T.splice(1, 0, T.pop());
      }
    });
    var met = {}, non = [];
    for (r = 0; r < 16; r++) non.push(nonConf(C, met, r % 3 === 0));
    C.sch = non.slice(0, 11).concat(conf.slice(0, 3), non.slice(11, 13), conf.slice(3, 7), [non[13]], conf.slice(7, 10), [non[14]], conf.slice(10, 12), [non[15]], conf.slice(12));
    power(C);
    C.pre = ranks(C).slice(0, 25);
    if (!first) news(st, C, 'PRESEASON: ' + L_(C.pre[0]).name + ' opens the year at No. 1, ahead of ' + L_(C.pre[1]).short + ' and ' + L_(C.pre[2]).short + '.', { k: 'rank', u: C.pre[0] });
  }
  function nonConf(C, met, marquee) {
    var ord = D.LIST.map(function (s) { return s.i; }), out = [], used = {}, key = {}, i;
    ord.forEach(function (u) { key[u] = marquee ? -C.sc[u].pr + gauss(C) * 7 : rnd(C); });   // some nights the big names find each other
    ord.sort(function (a, b) { return key[a] - key[b]; });
    for (i = 0; i < ord.length; i++) {
      var a = ord[i]; if (used[a]) continue; used[a] = 1;
      var b = null, soft = null;
      for (var j = i + 1; j < ord.length; j++) { var q = ord[j]; if (used[q]) continue; if (soft == null) soft = q; if (C.sc[q].c !== C.sc[a].c && !met[Math.min(a, q) + ':' + Math.max(a, q)]) { b = q; break; } }
      if (b == null) b = soft; if (b == null) break;
      used[b] = 1; met[Math.min(a, b) + ':' + Math.max(a, b)] = 1;
      var ha = chance(C, clamp(0.5 + (C.sc[a].pr - C.sc[b].pr) * 0.012, 0.12, 0.88)); out.push(ha ? a : b, ha ? b : a);
    }
    return out;
  }

  // ------------------------------------------------------------------ how a player plays (worked out from his attributes once)
  // v109 (Shine: "so many college players who was 5 stars are averaging 25 3 and like 4, or just stupidly low assists or
  // rebounds"): the position decides less and the player more. Guards get to more of the long rebounds, and the man with the
  // ball finds people: assists follow his Passing and how much of the offense runs through him (AST_USE), whatever he is listed as
  var AST_USE = 0.75, W_REB = [0.82, 0.9, 1.06, 1.27, 1.4], W_AST = [2.0, 1.3, 1.08, 0.86, 0.66], W_STL = [1.25, 1.1, 0.95, 0.7, 0.55], W_BLK = [0.22, 0.32, 0.6, 1.25, 2.3], P3_POS = [0.05, 0.09, 0.03, -0.08, -0.24];
  var OWN = [0, 0, 0.32, 0.24, 0], LEAD = 0.8;   // v156
  function rate(C, k) {
    var m = rt(C).rate, x = m.get(k); if (x) return x;
    var a = dec(k.A), i = PI[k.p], F = i === 2 || i === 3, wing = a.layup * 0.4 + a.dunk * 0.25 + a.inside * 0.15 + a.mid * 0.2;
    // v156: what a forward does with the ball goes by his skills, next to how good he is, not by his listed position. out (0..1): he plays
    // facing the basket. lead (0..1): the offense runs through him. own (0..1): he makes his own shot, so he gets more of them
    var out = i === 3 ? clamp((a.dribble - k.o + 14) / 9, 0, 1) : 0, lead = F ? clamp((a.dribble * 0.45 + a.pass * 0.55 - k.o + (i === 2 ? 2 : 6)) / (i === 2 ? 7 : 9), 0, 1) : 0, own = F ? clamp((a.dribble * 0.5 + Math.max(a.mid, a.three, wing) * 0.5 - k.o + (i === 2 ? 3 : 10)) / 8, 0, 1) : 0;
    var fin = i <= 1 ? a.layup * 0.6 + a.dunk * 0.15 + a.inside * 0.05 + a.mid * 0.2 : i === 2 ? wing : a.layup * 0.15 + a.dunk * 0.3 + a.inside * 0.45 + a.mid * 0.1;
    if (out) fin += (wing - fin) * out;
    var score = Math.max(fin, a.three) * 0.65 + Math.min(fin, a.three) * 0.35;
    var T = TL.off(asP(k));   // v107
    x = { use: Math.exp((k.o - 55) * 0.024 + (score - 54) * 0.014 + (pe(k, 'ego') - 0.5) * 0.35 + own * OWN[i]), s3: clamp(0.35 + (a.three - fin) * 0.009 + P3_POS[i] + out * 0.11, 0.01, 0.68), p3: clamp(0.332 + (a.three - 55) * 0.003 + T.iq * 0.012, 0.14, 0.44),
      p2: clamp(0.492 + (fin - 55) * 0.0029 + T.ath * 0.03 + T.iq * 0.012 + T.build * 0.012 + (i >= 3 ? 0.03 : 0), 0.33, 0.68), ft: clamp(0.725 + (a.ft - 56) * 0.0055, 0.42, 0.94), fr: clamp(0.25 + (fin - 55) * 0.005 + T.build * 0.05 + T.ath * 0.03 + (i >= 3 ? 0.03 : 0), 0.12, 0.5),
      to: clamp(0.15 - (a.dribble - 52) * 0.0016 - (k.tr[0] - 50) * 0.0006 + (k.y === 1 ? 0.012 : 0) - T.iq * 0.03, 0.05, 0.25), ast: Math.exp((a.pass - 55) * 0.036) * W_AST[i] * (1 + lead * LEAD) * (1 + 0.2 * TL.mind(asP(k))), reb: Math.exp((a.reb - 55) * 0.021) * W_REB[i], stl: Math.exp((a.steal - 52) * 0.03) * W_STL[i],
      blk: Math.exp((a.block - 50) * 0.038) * W_BLK[i], d: i <= 1 ? a.perD * 0.72 + a.steal * 0.18 + a.intD * 0.1 : i === 2 ? a.perD * 0.5 + a.intD * 0.3 + a.steal * 0.1 + a.block * 0.1 : a.intD * 0.6 + a.block * 0.22 + a.perD * 0.18, pass: a.pass, ps: a.reb, val: k.o };
    x.ast *= Math.pow(clamp(x.use, 0.4, 3), AST_USE);
    m.set(k, x); return x;
  }
  // the rotation: the coach trusts ability first, then experience and reputation; five positions, then the best of the bench
  // a college game is 40 minutes (two 20-minute halves), so a team shares 200; overtime is 5 more, so 25 more to share
  var GAME_MIN = 40, OT_MIN = 5;
  var MINS = [32.5, 31.5, 30, 28.5, 26, 20, 15, 10, 6.5];
  function lineup(C, u) {
    var x = rt(C); x.lu = x.lu || {}; var key = C.w; if (x.lu[u] && x.lu[u].k === key) return x.lu[u].v;
    var L = rosters(C)[u].filter(function (k) { return !(k.inj > C.w); }), v = function (k) { return k.o + k.r * 0.7 + (k.y - 1) * 0.55 + g01(k.id + 'tr' + C.s) * 0.8; };
    L.sort(function (a, b) { return v(b) - v(a); });
    var st5 = [], left = L.slice();
    for (var p = 0; p < 5; p++) { var c = -1; for (var i = 0; i < left.length; i++) if (PI[left[i].p] === p) { c = i; break; } if (c >= 0) st5.push(left.splice(c, 1)[0]); }
    while (st5.length < 5 && left.length) st5.push(left.shift());
    // a much better player at a crowded spot starts anyway
    st5.sort(function (a, b) { return v(b) - v(a); });
    for (var t = 0; t < 2; t++) if (left.length && v(left[0]) > v(st5[4]) + 4 && Math.abs(PI[left[0].p] - PI[st5[4].p]) <= 2) { var o = st5[4]; st5[4] = left.shift(); left.push(o); st5.sort(function (a, b) { return v(b) - v(a); }); left.sort(function (a, b) { return v(b) - v(a); }); }
    var rot = st5.concat(left).slice(0, 9), m = rot.map(function (k, i) { return MINS[i] * (1 + clamp((v(k) - v(rot[0])) * 0.006, -0.12, 0.05)); }), s = 0, w = 0; m.forEach(function (q) { s += q; });
    m = m.map(function (q) { return q * GAME_MIN * 5 / s; });
    var R = { p: rot, m: m, d: 0, ps: 0, rb: 0 };
    rot.forEach(function (k, i) { var r = rate(C, k); w = m[i] / (GAME_MIN * 5); R.d += r.d * w; R.ps += r.pass * w; R.rb += Math.log(r.reb) * w; });
    x.lu[u] = { k: key, v: R }; return R;
  }
  function cum(L, f) { var a = [], t = 0; for (var i = 0; i < L.p.length; i++) { t += f(i); a.push(t); } return a; }
  function draw(C, a) { var r = rnd(C) * a[a.length - 1]; for (var i = 0; i < a.length; i++) if (r < a[i]) return i; return a.length - 1; }

  // whole minutes for the box score that add up to exactly the length of the game
  function boxMins(m, ot) {
    var len = GAME_MIN + OT_MIN * ot, f = m.map(function (q) { return Math.min(len, q * len / GAME_MIN); }), out = f.map(Math.floor), left = len * 5; out.forEach(function (q) { left -= q; });
    f.map(function (q, i) { return i; }).sort(function (a, b) { return (f[b] - out[b]) - (f[a] - out[a]) || a - b; }).forEach(function (i) { if (left > 0 && out[i] < len) { out[i]++; left--; } });
    return out;
  }
  // one game, possession by possession. neu: neutral floor. Returns [home, away] points.
  function play(st, C, h, a, neu, kind) {
    var T = [h, a], LU = [lineup(C, h), lineup(C, a)], box = [], pace = 68.5 + gauss(C) * 3, X = [], e, i;
    for (e = 0; e < 2; e++) {
      var L = LU[e], co = C.sc[T[e]].co, R = L.p.map(function (k) { return rate(C, k); });
      pace += co.st === 1 ? 2.5 : co.st === 2 ? -2 : 0;
      var night = L.p.map(function (k) { return gauss(C) * (0.05 - (k.tr[0] - 50) * 0.0004); });
      X.push({ R: R, night: night, team: gauss(C) * 0.045 + (neu ? 0 : e === 0 ? 0.013 : -0.006) + (co.t - 55) * 0.00042 + (L.ps - 52) * 0.0009, three: co.st === 3 ? 0.07 : co.st === 4 ? -0.07 : 0,
        use: cum(L, function (j) { return R[j].use * L.m[j]; }), ast: cum(L, function (j) { return R[j].ast * L.m[j]; }), reb: cum(L, function (j) { return R[j].reb * L.m[j]; }), stl: cum(L, function (j) { return R[j].stl * L.m[j]; }), blk: cum(L, function (j) { return R[j].blk * L.m[j]; }) });
      box.push(L.p.map(function () { return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; }));   // pts reb ast stl blk tov fgm fga tpm tpa ftm fta
    }
    var sc = [0, 0], ot = 0, n = Math.round(pace);
    var run = function (cnt) {
      for (var q = 0; q < cnt * 2; q++) {
        var o = q & 1, d = 1 - o, A = X[o], B = X[d], bo = box[o], bd = box[d], sh = (LU[d].d - 52) * 0.003 + (C.sc[T[d]].co.st === 2 ? 0.008 : 0), again = 0;
        while (again < 3) {
          var j = draw(C, A.use), r = A.R[j], b = bo[j], u = rnd(C);
          if (u < r.to + sh * 0.35) { b[5]++; if (rnd(C) < 0.52) bd[draw(C, B.stl)][3]++; break; }
          var is3 = rnd(C) < r.s3 + A.three, f = A.team + A.night[j] - sh, blk = 0;
          if (!is3 && rnd(C) < r.fr * 0.62) {   // two at the line
            b[11] += 2; var m = (rnd(C) < r.ft ? 1 : 0), m2 = (rnd(C) < r.ft ? 1 : 0); b[10] += m + m2; b[0] += m + m2; sc[o] += m + m2;
            if (m2 || rnd(C) < 0.86) { if (!m2) bd[draw(C, B.reb)][1]++; break; }
            bo[draw(C, A.reb)][1]++; again++; continue;
          }
          b[7]++; if (is3) b[9]++;
          if (rnd(C) < (is3 ? r.p3 + f * 0.85 : r.p2 + f)) {
            var p = is3 ? 3 : 2; b[6]++; if (is3) b[8]++; b[0] += p; sc[o] += p;
            if (rnd(C) < 0.61) { var g = draw(C, A.ast); if (g !== j) bo[g][2]++; }
            if (!is3 && rnd(C) < r.fr * 0.16) { b[11]++; if (rnd(C) < r.ft) { b[10]++; b[0]++; sc[o]++; } }
            break;
          }
          if (!is3 && rnd(C) < 0.115 * (1 + (LU[d].d - 52) * 0.012)) { bd[draw(C, B.blk)][4]++; }
          if (rnd(C) < 0.725 + (LU[d].rb - LU[o].rb) * 0.12) { bd[draw(C, B.reb)][1]++; break; }
          bo[draw(C, A.reb)][1]++; again++;
        }
      }
    };
    run(n); while (sc[0] === sc[1] && ot < 6) { ot++; run(9); } if (sc[0] === sc[1]) sc[chance(C, 0.5) ? 0 : 1]++;
    var x = rt(C), post = kind > 0;
    for (e = 0; e < 2; e++) for (var bm = boxMins(LU[e].m, ot), i = 0; i < LU[e].p.length; i++) {
      var k = LU[e].p[i], z = box[e][i], S = k.S, mn = bm[i], g2 = gameScore(z), el = x.rank[T[1 - e]] <= 25;
      S[0]++; if (i < 5) S[1]++; S[2] += mn; S[3] += z[0]; S[4] += z[1]; S[5] += z[2]; S[6] += z[3]; S[7] += z[4]; S[8] += z[5]; S[9] += z[6]; S[10] += z[7]; S[11] += z[8]; S[12] += z[9]; S[13] += z[10]; S[14] += z[11];
      S[15] = r1(S[15] + g2); S[16] = Math.round(S[16] + g2 * g2); if (el) { S[17]++; S[18] = r1(S[18] + g2); } if (z[0] > S[19]) S[19] = z[0];
      if (post) { k.pt = k.pt || [0, 0]; k.pt[0]++; k.pt[1] = r1(k.pt[1] + g2 + (sc[e] > sc[1 - e] ? 3 : 0)); }
      if (g2 > (x.wk ? x.wk.g : 15)) x.wk = { g: g2, k: k, z: z, o: T[1 - e] };
      if (z[0] >= 25) gameRecord(st, C, k, z, T[1 - e]);
      if (k.a < 30 && rnd(C) < 0.0032) { k.inj = C.w + ri(C, 3, 13); if (k.s2 >= 9 || C.mock.indexOf(k.id) >= 0 && C.mock.indexOf(k.id) < 14) news(st, C, 'INJURY: ' + name(k) + ' (' + L_(k.u).short + ') is out for about ' + Math.max(1, Math.round((k.inj - C.w) / 3)) + ' week' + (k.inj - C.w > 4 ? 's' : '') + '.', { k: 'inj', id: k.id, u: k.u }); }
    }
    return [sc[0], sc[1], ot];
  }
  function gameScore(z) { return z[0] + 0.4 * z[6] - 0.7 * z[7] - 0.4 * (z[11] - z[10]) + 0.55 * z[1] + 0.7 * z[2] + z[3] + 0.7 * z[4] - z[5]; }

  // ------------------------------------------------------------------ rankings: results, margins and who they came against
  function power(C) {
    var P = [], i, u, ros = rosters(C), base = [];
    for (u = 0; u < N; u++) {   // what people expect before the ball goes up: the returning names, the recruits, the brand
      var s2 = ros[u].map(function (k) { return k.r; }).sort(function (a, b) { return b - a; }), q = 0; for (i = 0; i < 8; i++) q += (s2[i] || 0) * (i < 5 ? 1 : 0.5);
      base.push((q - 19) * 1.5 + (C.sc[u].pr - 60) * 0.09 + (C.sc[u].co.t - 60) * 0.04);
    }
    var n = C.sc.map(function () { return 0; }), G = C.sc.map(function () { return []; });
    C.gm.forEach(function (g) { for (i = 0; i < g.length; i += 4) { var m = clamp(g[i + 2] - g[i + 3], -20, 20), w = m > 0 ? 3 : -3; G[g[i]].push([g[i + 1], m + w - 2.5]); G[g[i + 1]].push([g[i], -m - w + 2.5]); n[g[i]]++; n[g[i + 1]]++; } });
    P = base.slice();
    for (var it = 0; it < 12; it++) {
      var Q = P.map(function (v, t) { var s = base[t] * 5; G[t].forEach(function (g) { s += g[1] + P[g[0]]; }); return s / (5 + n[t]); });
      P = Q;
    }
    var x = rt(C), sos = G.map(function (g, t) { var s = 0; g.forEach(function (q) { s += P[q[0]]; }); return g.length ? s / g.length : 0; });
    x.pow = P; x.sos = sos;
    var ord = P.map(function (v, t) { return t; }).sort(function (a, b) { return P[b] - P[a]; }); x.rank = {}; x.ord = ord; ord.forEach(function (t, j) { x.rank[t] = j + 1; });
    var mean = 0, sd = 0; P.forEach(function (v) { mean += v / N; }); P.forEach(function (v) { sd += (v - mean) * (v - mean) / N; }); x.mean = mean; x.sd = Math.sqrt(sd) || 1;
    return P;
  }
  function pow(C) { var x = rt(C); if (!x.pow) power(C); return x.pow; }
  function ranks(C) { pow(C); return rt(C).ord; }
  function rankOf(C, u) { pow(C); return rt(C).rank[u]; }
  // strength of a player's surroundings, about -1.7 (a weak low-major) to +1.4
  function level(C, u) { pow(C); var x = rt(C); if (!C.gm.length) return clamp((x.pow[u] - x.mean) / x.sd, -1.8, 1.8); var s = 0, m = 0; x.sos.forEach(function (v) { m += v / N; }); s = (x.sos[u] - m) / (x.sd * 0.62); return clamp(s * 0.8 + (x.pow[u] - x.mean) / x.sd * 0.2, -1.8, 1.8); }

  // ------------------------------------------------------------------ STARS
  // What a season says about him, in stars: production per game, how well he shot, turnovers and defence (all in the game
  // score), who it came against, how the team did, how steady he was, and what he did to ranked opponents. His reputation
  // then moves part of the way there, seven times a season: about half the distance over a full year
  // (a little more when he outplays his name), never after one night.
  // v: in stars, which stop at five. u: the same season with no upper limit, for the scouts (v154): a season for the ages is
  // worth more to them than a very good one.
  function form(C, k) {
    var S = k.S; if (!S || S[0] < 4) return null;
    var gp = S[0], g = S[15] / gp, mp = S[2] / gp, z = level(C, k.u), s = C.sc[k.u], w = s.w + s.l ? s.w / (s.w + s.l) : 0.5, sd = Math.sqrt(Math.max(0, S[16] / gp - g * g));
    var v = 1.22 + (g - 7.5) * 0.32 + z * (z > 0 ? 0.68 : 0.48) + (rate(C, k).d - 53) * 0.028 * clamp(mp / 30, 0, 1.1) + (w - 0.5) * 0.7 + (sd > 7 ? -0.12 : sd < 4.5 && g > 9 ? 0.12 : 0) + (S[17] >= 3 ? clamp(S[18] / S[17] - g, -4, 4) * 0.05 : 0) + (k.y === 1 ? 0.2 : k.y === 4 ? -0.08 : 0);
    if (mp >= 26 && z > 0.6) v += 0.15;   // a starter in a real league
    return { v: clamp(v, 0, 5.3), u: Math.max(0, v), w: clamp(mp / 20, 0.6, 1) * clamp(gp / 12, 0.4, 1), g: g, z: z };
  }
  function moveStars(st, C) {
    var x = rt(C); x.stock = null;
    C.pl.forEach(function (k) {
      var f = form(C, k); if (!f || k.inj > C.w) return;
      k.r = clamp(Math.round((k.r + (f.v - k.r) * (f.v > k.r ? 0.128 : 0.092) * f.w) * 1000) / 1000, 0, 5);
      if (genOn(k) && k.r < 4.1) { k.gen = 2; news(st, C, 'HYPE COOLS: ' + name(k) + ' (' + L_(k.u).short + ') was called the best prospect in a generation. ' + line(k) + ' has the scouts asking questions.', { k: 'gen', id: k.id, u: k.u, big: 1 }); }
      var was = k.s2, now = k.r * 2;
      if (Math.abs(now - was) > 0.72) { k.s2 = clamp(Math.round(now), 0, 10); if (k.s2 > was && k.h <= 5 && k.s2 >= 8 && was < 8) news(st, C, 'BREAKOUT: ' + name(k) + ', a ' + starTxt(k.h) + ' recruit out of ' + D.HIGH[k.hs][0] + ', is now one of the best players in the country at ' + L_(k.u).short + ' (' + line(k) + ').', { k: 'star', id: k.id, u: k.u, big: k.h <= 4 }); }
    });
  }
  function line(k) { var S = k.S, g = Math.max(1, S[0]); return r1(S[3] / g) + ' pts, ' + r1(S[4] / g) + ' reb, ' + r1(S[5] / g) + ' ast'; }

  // ------------------------------------------------------------------ SCOUTS: what the pros think he can become
  // v111 (Shine: "scouts cant really see development ... he genuinely didnt underperform"). They go by what anybody could
  // see: what he produced and against whom, his skills on film, whether his numbers are getting better, his body and his
  // athleticism, his age, and the name he arrived with, which fades a little every year. A small part of the truth gets
  // through (good scouting), and each scout is wrong in his own way. How fast he learns (IQ) is close to invisible.
  function tools(k) {   // next to what a player this good usually has. Rare size counts extra: it cannot be taught
    var a = dec(k.A), i = PI[k.p], p = asP(k), o = potFrom(clamp(k.o, 38, 80), k.a + (k.y ? 0 : 1)), b = TL.build(p), g = TL.ath(p) - TL.athPar(o);
    if (g < 0) g *= 1 - clamp(b - 66, 0, 26) / 40;   // a giant does not have to run and jump like a guard
    return clamp(g * 0.21 + (b - TL.BUILD_PAR) * 0.05 + clamp(b - 70, 0, 29) * 0.09 + (TL.iq(p) - TL.iqPar(o, k.a)) * 0.012 + (Math.min(a.perD, a.intD + (i <= 1 ? 8 : 0)) - k.o + 6) * 0.03, -4, 4.5);
  }
  // what a recruit with this name usually is once he is in college, and what is usually still in him
  function nameO(k) { return clamp(75.4 - 6.2 * Math.log(k.hr || 240) + ((k.y || 1) - 1) * 0.8, 44, 76); }
  function nameT(k) { return clamp(97.6 - 8.2 * Math.log(k.hr || 240), 52, 94); }   // a little better than they really turn out: that is what a name does
  function nameV(k) { return clamp(6.4 - 1.42 * Math.log(k.hr || 240) + ((k.y || 1) - 1) * 0.12, 0, 5); }   // the season, in stars, everybody expects from him
  // how much his name still counts: all of it while he plays the way everybody expected, less and less once he falls short
  // of it (or leaves it far behind)
  function nameHolds(k, v) { var d = v - nameV(k); return d >= 0 ? 1 - clamp((d - 0.7) * 0.4, 0, 0.85) : 1 - clamp((-d - 0.3) * 0.5, 0, 0.85); }
  // how high school numbers carry over: the points, rebounds and assists of a usual freshman with his high school line,
  // his ranking and his kind of league (measured over many simulated classes). Only for the first 60 names
  function carry(C, k) {
    if (!k.hl || !k.hr || k.hr > 60) return null; var l = Math.log(k.hr + 4), t = tier(C, k.u);
    return [clamp(16.4 + 0.53 * k.hl[0] - 3.62 * l - 2.06 * t, 1.5, 27), clamp(8 + 0.435 * k.hl[1] - 1.6 * l - 0.84 * t, 0.8, 14), clamp(3.5 + 0.48 * k.hl[2] - 0.81 * l - 0.38 * t, 0.3, 9)];
  }
  function lineScore(l) { var o = lineObj(l); return o.gp ? (o.pts + 0.4 * o.fgm - 0.7 * o.fga - 0.4 * (o.fta - o.ftm) + 0.55 * o.reb + 0.7 * o.ast + o.stl + 0.7 * o.blk - o.tov) / o.gp : 0; }
  // is he getting better? What the numbers say (since the first ten games, since last season, next to what was expected of a
  // recruit like him) and, less, what the film says. In points of overall, 0 = about what everybody expected
  function trend(C, k, f) {
    var S = k.S, y = { now: null, last: null, exp: null, film: null, v: 0 }, gd = C.gd || 0, sp = k.sp, L = k.L && k.L.length ? k.L[k.L.length - 1] : null;
    if (sp && sp[0] && sp[0][0] >= 5 && S[0] - sp[0][0] >= 5) { y.now = (S[15] - sp[0][5]) / (S[0] - sp[0][0]) - sp[0][5] / sp[0][0]; y.nowP = (S[3] - sp[0][2]) / (S[0] - sp[0][0]) - sp[0][2] / sp[0][0]; }
    if (f && k.y > 1 && L && L[3] >= 8 && L[0] >= C.s0) { var q = lineObj(L), was = lineScore(L); y.last = f.g - was; y.more = y.last - clamp(3.4 - 0.28 * was, 0.9, 3.4);   // more: next to the step up most players take (s0: only seasons that were really played)
      y.lastP = S[3] / S[0] - q.pts / q.gp; }
    else if (!f && k.y > 2 && L && L[3] >= 8 && k.L[k.L.length - 2][3] >= 8 && k.L[k.L.length - 2][0] >= C.s0) { var a = lineObj(L), b = lineObj(k.L[k.L.length - 2]); y.last = lineScore(L) - lineScore(b); y.more = y.last - clamp(3.4 - 0.28 * lineScore(b), 0.9, 3.4); y.lastP = a.pts / a.gp - b.pts / b.gp; y.old = 1; }
    if (f && k.y === 1 && k.hr && k.hr <= 60) y.exp = f.v + POS_V[PI[k.p]] - nameV(k);
    if (gd >= 0.3 && k.o0 != null) { var a0 = clamp(k.a, 17, 23); y.film = k.o - k.o0 - (potFrom(clamp(k.o0, 38, 80), k.a) - k.o0) * (1 - GAP[a0 + 1] / GAP[a0]) * 0.9 * gd; }
    y.v = clamp((y.now == null ? 0 : clamp((y.now - 0.8) * 0.22, -1, 1)) + (y.last == null ? 0 : clamp(y.more * 0.3, -1.2, 1.4)) + (y.exp == null ? 0 : clamp(y.exp * 0.7, -1.4, 1.4)) + (y.film == null ? 0 : clamp(y.film * 0.32, -0.9, 1.1)), -3, 3);
    return y;
  }
  var POS_V = [-0.34, 0.06, 0.33, -0.15, -0.35];   // the ball and the glass fill a box score: the same line says more about a wing than about a point guard or a center
  function starO(v) { return v >= 2.5 ? 44.7 + v * 4.48 : 47.3 + v * 3.43; }   // the overall that usually goes with a season like that
  function scout(C, k) {
    var x = rt(C); x.stock = x.stock || {}; if (x.stock[k.id]) return x.stock[k.id];
    var f = form(C, k), n = g01(k.id + 'sc') * 2.6 / (1 + (k.y - 1) * 0.22), y = clamp(k.y || 1, 1, 4), a = k.a + (k.y ? C.gd || 0 : 2);
    var S = k.S && k.S[0] ? tot(k.S) : null, adj = 0, tov = 0, eff = 0, rel = f && S ? f.w * clamp(S.gp / 22, 0, 1) : 0, tr = trend(C, k, f);
    if (f && S) {
      tov = S.tov / Math.max(1, S.fga + 0.44 * S.fta + S.tov); eff = S.pts / Math.max(1, 2 * (S.fga + 0.44 * S.fta));
      adj = (clamp((0.13 - tov) * 12, -1, 0.8) + clamp((eff - 0.53) * 9, -1, 1)) * clamp(S.gp / 12, 0, 1);
      var us = S.fga / Math.max(1, S.min) * 40; if (us > 17 && f.z < -0.4) adj -= 0.9;   // big numbers because somebody has to shoot
    }
    // how good he is: the season he is having (before that, the player he has shown himself to be), his name, his film
    var shown = y === 1 ? (f ? f.u : 0) : (f ? f.u * rel : 0) + k.r * (1 - rel); shown += POS_V[PI[k.p]]; var hold = y === 1 ? 1 + (nameHolds(k, shown) - 1) * rel : nameHolds(k, shown);
    var wP = y === 1 ? 0.44 * rel : 0.44, wN = [0, 0.36, 0.34, 0.24, 0.1][y] * hold;
    var now = wP * starO(shown) + wN * nameO(k) + (1 - wP - wN) * (k.o + n * 0.6) + adj * 0.45;
    // how good he can get: what players this good at this age usually become, his name, his body, and whether he is improving
    var base = potFrom(clamp(now, 38, 80), a), t = tools(k), wC = [0, 0.42, 0.42, 0.32, 0.14][y] * hold, wT = 0.12;
    var c = base * (1 - wC - wT) + nameT(k) * wC + (seenT(k) + k.X * 0.3) * wT + t * 0.85 + tr.v * 0.8 + adj * 0.25 + n * 0.5;
    if (a >= 23) c -= 0.8;
    if (genOn(k)) c = Math.max(c, 94.5);   // everybody has seen it, and everybody says it
    c = clamp(c, 45, 96.5);
    var v = now * 0.4 + c * 0.6 + Math.pow(Math.max(0, c - 84), 1.4) * 0.35 + (genOn(k) ? 4 : 0);
    return (x.stock[k.id] = { now: now, c: Math.round(c * 10) / 10, v: v, t: t, adj: adj, tov: tov, eff: eff, form: f, tr: tr });
  }
  function stockRaw(k) { return potFrom(k.o, k.a) * 0.6 + k.T * 0.4; }   // before there are any games to watch
  // the consensus board: everybody with a chance to be picked, best first
  function board(C) { var L = C.pl.filter(function (k) { return k.y >= 1; }); L.forEach(function (k) { scout(C, k); }); var s = rt(C).stock; return L.sort(function (a, b) { return genOn(b) - genOn(a) || s[b.id].v - s[a.id].v; }); }   // nobody goes ahead of the prospect of a generation while the scouts still call him that
  // who would really be in it: seniors have to go, most underclassmen outside the first forty do not
  function mockDraft(C) {
    var out = [], early = 0;
    board(C).some(function (k) { var pj = out.length + 1; if (k.y < 4 && pj > (k.y === 1 ? 32 : k.y === 2 ? 40 : 50)) return false; if (k.y < 4) early++; out.push(k.id); return out.length >= 60; });
    return out;
  }

  // ------------------------------------------------------------------ RECRUITING
  function seniors(st, C) {   // this year's nationwide high school class, with everybody's first offers
    C.hs = makeClass(st, C, CLASS_N); dirty(C); C.hs.forEach(idols(st, C));
    C.hs.forEach(function (k) {
      k.tc = k.hr <= 60 ? ri(C, 3, 40) : k.hr <= 140 ? ri(C, 11, 42) : ri(C, 20, 44);   // past step 38: he waits for the summer
      k.of = offers(C, k);
    });
  }
  // next year's roster as the coaches see it: who is back at each position, and how many scholarships are open
  function nextYear(C) {
    var x = rt(C); if (x.next) return x.next;
    var N2 = []; for (var u = 0; u < N; u++) N2.push({ n: 0, c: [0, 0, 0, 0, 0], b: [[], [], [], [], []], pay: 0 });
    var gone = {}; (C.mock || []).slice(0, 26).forEach(function (id) { gone[id] = 1; });
    C.pl.forEach(function (k) {
      if (k.u < 0 || k.lv || (C.ph === 'season' && (k.y >= 4 || gone[k.id]))) return;
      if (C.ph !== 'season' && k.y >= 4) return;
      add(N2[k.u], k, k.nl || 0);
    });
    C.hs.forEach(function (k) { if (k.cm != null) add(N2[k.cm], k, k.nl || 0); });
    (C.por || []).forEach(function (p) { var k = p.to != null && index(C)[p.id]; if (k) add(N2[p.to], k, k.nl2 || 0); });
    function add(T, k, pay) { var i = PI[k.p]; T.n++; T.c[i]++; T.b[i].push(k.o + (k.y ? 2.6 : 0)); T.pay += pay; }
    return (x.next = N2);
  }
  // a coach signs one or two more than he has room for: somebody always leaves in the spring
  function cap(C, u) { return C.ph === 'season' ? ROSTER + (tier(C, u) === 2 ? 2 : 1) : ROSTER; }
  function startOdds(C, k, u) {   // how likely he starts there next year
    var T = nextYear(C)[u], i = PI[k.p], me = k.o + (k.y ? 2.6 : 0), best = 40, n2 = 40;
    [i, i - 1, i + 1].forEach(function (j, w) { (T.b[j] || []).forEach(function (v) { v -= w ? 3 : 0; if (v > best) { n2 = best; best = v; } else if (v > n2) n2 = v; }); });
    return clamp(sig((me - best) / 3) * 0.75 + sig((me - n2) / 3) * 0.25, 0, 1);
  }
  function mates(C, k) {   // people he shared a high school locker room with, and where they are
    var out = [], me = k.y ? C.s - k.y : C.s, x = rt(C);
    if (!x.byhs) { x.byhs = {}; C.pl.concat(C.hs).forEach(function (q) { (x.byhs[q.hs] = x.byhs[q.hs] || []).push(q); }); }
    (x.byhs[k.hs] || []).forEach(function (q) { if (q === k) return; var o = q.y ? C.s - q.y : C.s; if (Math.abs(o - me) <= 2 && (q.h >= 5 || k.h >= 5)) out.push({ k: q, d: Math.abs(o - me), u: q.y ? q.u : q.cm != null ? q.cm : -1 }); });
    return out;
  }
  // how much he likes a program, on his own scale. Every weight is his personality.
  function appeal(C, k, u, nil, val) {
    var s = C.sc[u], L = L_(u), far = k.ct[0] < 0 ? 1400 : D.miles(k.ct[0], L.state), w = 0, tr = k.y > 0;
    w += (0.9 + pe(k, 'amb') * 2.3) * (s.pr / 100) * 1.5;
    w += (0.35 + pe(k, 'money') * 1.7) * clamp(Math.log((nil + 3) / (val + 3)) / Math.LN2, -2.2, 2) * 0.8;
    w += (tr ? 1.7 : 0.8) * (0.4 + pe(k, 'play') * 1.5) * startOdds(C, k, u);
    w += (0.3 + pe(k, 'title')) * clamp((26 - rankOf(C, u)) / 25, -0.6, 1) * 0.9;
    w += (0.2 + pe(k, 'home') * 1.6) * (1 - clamp(far / 1300, 0, 1.4)) * 0.95;
    if (L.state === k.ct[0]) w += 0.25 + pe(k, 'loyal') * 0.75;
    if (k.ct[0] >= 0 && L.state === k.ct[0] && D.STATES[k.ct[0]][5][k.ct[1]] === L.town) w += 0.3 + pe(k, 'loyal') * 0.6;
    w += (s.dv * 0.6 + s.co.d * 0.4 - 60) / 100 * (0.7 + pe(k, 'work') * 0.9) + (s.co.r - 55) / 100 * 0.9;
    if (k.fm && k.fm[3] === u) w += 1.3;
    if (k.fav && k.fav[2] === u) w += (tr ? 0.5 : 0.85) + pe(k, 'amb') * 0.6;   // v162: where his favorite player went
    mates(C, k).forEach(function (m) { if (m.u === u) w += m.d === 0 ? 0.85 : 0.4; });
    return w + g01(k.id + ':' + u) * 0.62;   // and a feeling nobody can explain
  }
  function money(C, u) { return Math.max(0, C.sc[u].nil - nextYear(C)[u].pay); }
  // the programs that offer him a scholarship: he has to fit their level, their roster and their budget
  function offers(C, k, salt) {
    var sv = k.y ? k.r : k.h / 2, val = k.y ? playerValue(k) : recruitValue(k), NY = nextYear(C), out = [], i = PI[k.p], ms = {}; salt = salt || '';
    mates(C, k).forEach(function (m) { if (m.u >= 0) ms[m.u] = 1; });
    for (var u = 0; u < N; u++) {
      if (u === k.u || NY[u].n >= cap(C, u)) continue;
      var g = sv - standard(C, u), T = NY[u], tie = (L_(u).state === k.ct[0] ? 1.7 : 1) * (k.fm && k.fm[3] === u ? 5 : 1) * (ms[u] ? 3 : 1) * (k.fav && k.fav[2] === u ? 4 : 1);
      var p = (g < 0 ? Math.exp(g * 2.6) : Math.exp(-g * 0.95)) * 0.62 * tie * (T.c[i] >= 4 ? 0.15 : T.c[i] === 3 ? 0.55 : T.c[i] <= 1 ? 1.5 : 1) * clamp((cap(C, u) - T.n) / 3, 0.35, 1.2);
      if (u01(k.id + 'of' + u + salt) > p) continue;
      var room = money(C, u), slot = room / Math.max(1, cap(C, u) - T.n), rich = clamp(slot / Math.max(4, val), 0.12, 2.4);
      var n = Math.min(room * 0.55, val * Math.pow(rich, 0.55) * (0.65 + u01(k.id + 'ni' + u + salt) * 0.7));
      out.push([u, Math.max(1, Math.round(n))]);
    }
    out.forEach(function (o) { o[2] = Math.round(appeal(C, k, o[0], o[1], val) * 100) / 100; });
    out.sort(function (a, b) { return b[2] - a[2]; });
    return out.slice(0, 6);
  }
  function decide(st, C, k, last) {
    var NY = nextYear(C), val = recruitValue(k), of = (k.of || []).filter(function (o) { return NY[o[0]].n < cap(C, o[0]); });
    // anywhere a teammate has committed since, that program calls too
    mates(C, k).forEach(function (m) { if (m.d === 0 && m.u >= 0 && NY[m.u].n < cap(C, m.u) && !of.some(function (o) { return o[0] === m.u; }) && standard(C, m.u) - k.h / 2 < 1.2) of.push([m.u, Math.max(1, Math.round(Math.min(money(C, m.u) * 0.5, val * 0.8)))]); });
    if (of.length < 3) offers(C, k, 'b' + C.w).forEach(function (o) { if (!of.some(function (q) { return q[0] === o[0]; })) of.push(o); });
    if (!of.length) return false;
    var best = null; of.forEach(function (o) { o[1] = Math.min(o[1], Math.max(1, Math.round(money(C, o[0]) * 0.7))); o[2] = Math.round(appeal(C, k, o[0], o[1], val) * 100) / 100; var v = o[2] + gauss(C) * 0.34; if (!best || v > best.v) best = { v: v, o: o }; });
    of.sort(function (a, b) { return b[2] - a[2]; });
    var u = best.o[0]; k.cm = u; k.nl = best.o[1]; k.cw = C.w;
    k.of = [best.o].concat(of.filter(function (o) { return o !== best.o; }).slice(0, 4)).map(function (o) { return [o[0], o[1], o[2]]; });
    var T = NY[u], i = PI[k.p]; T.n++; T.c[i]++; T.b[i].push(k.o); T.pay += k.nl;
    var why = whyHere(C, k, u, best.o[1], val); k.why = why.k;
    if (k.hr <= 12 || k.h >= 7 && tier(C, u) < 2) {   // the rest are on the recruiting pages
      var beat = k.of.slice(1, 3).map(function (o) { return L_(o[0]).short; }), t = tier(C, u), nm = name(k), hs = D.HIGH[k.hs][0], big = k.h >= 9 && t < 2 || k.hr <= 3;
      var tx = genOn(k) ? 'GENERATIONAL: ' + nm + ', the best prospect in a generation, chooses ' + L_(u).name + (beat.length ? ' over ' + beat.join(' and ') : '') + '.'
        : k.h >= 9 && t < 2 && L_(u).state === k.ct[0] ? 'STUNNER: No. ' + k.hr + ' recruit ' + nm + ' shocks the nation and stays home with ' + L_(u).name + (beat.length ? ' over ' + beat.join(' and ') : '') + '.'
        : k.h >= 9 && t < 2 ? 'STUNNER: No. ' + k.hr + ' recruit ' + nm + ' picks ' + D.TIERS[t].toLowerCase() + ' ' + L_(u).name + (beat.length ? ' over ' + beat.join(' and ') : '') + '.'
        : 'COMMITMENT: ' + starTxt(k.h) + ' ' + k.p + ' ' + nm + ' of ' + hs + ' (No. ' + k.hr + ') chooses ' + L_(u).name + (beat.length ? ' over ' + beat.join(' and ') : '') + '.';
      news(st, C, tx + (why.t ? ' ' + why.t : ''), { k: 'commit', id: k.id, u: u, big: big });
    }
    return true;
  }
  // the reason he gives at the press conference: the part of the pitch that mattered most to him
  function whyHere(C, k, u, nil, val) {
    var s = C.sc[u], L = L_(u), R = [], m = mates(C, k).filter(function (q) { return q.u === u; })[0], far = k.ct[0] < 0 ? 3000 : D.miles(k.ct[0], L.state);
    if (m) R.push([0.95 + (m.d === 0 ? 0.55 : 0) + (m.k.h >= 8 ? 0.25 : 0), 'mate', 'He reunites with high school teammate ' + name(m.k) + '.']);
    if (k.fm && k.fm[3] === u) R.push([1.7, 'fam', k.fm[0] === 'bro' ? 'His brother ' + k.fm[2] + ' plays there.' : k.fm[0] === 'dad' ? 'His father, ' + k.fm[2] + ', played there.' : 'His ' + (k.fm[0] === 'pa' ? 'father' : 'mother') + ' played there.']);
    if (k.fav && k.fav[2] === u) R.push([0.75 + pe(k, 'amb') * 0.6, 'idol', 'His favorite player, ' + k.fav[1] + ', played there.']);   // v162
    if (L.state === k.ct[0]) R.push([0.4 + pe(k, 'home') * 0.7 + pe(k, 'loyal') * 0.7, 'home', 'He wanted to play for his home state.']); else if (far < 350) R.push([pe(k, 'home'), 'near', 'He stays close to home.']);
    if (nil > val * 1.25) R.push([(0.3 + pe(k, 'money') * 1.4) * Math.min(1.4, nil / val / 1.6), 'nil', 'The NIL offer, about $' + fmtK(nil) + ', was the biggest on the table.']);
    R.push([pe(k, 'play') * 1.3 * startOdds(C, k, u), 'play', 'He expects to play right away.']);
    R.push([pe(k, 'amb') * s.pr / 85, 'name', 'He grew up wanting to wear that jersey.']);
    R.push([pe(k, 'title') * clamp((20 - rankOf(C, u)) / 16, 0, 1.2), 'title', 'He says he is going there to win a championship.']);
    R.push([pe(k, 'work') * (s.co.d + s.dv) / 210, 'dev', 'Coach ' + s.co.n + ' sold him on getting better.']);
    R.sort(function (a, b) { return b[0] - a[0]; });
    return { k: R[0][1], t: R[0][2] };
  }
  function fmtK(v) { return v >= 1000 ? (Math.round(v / 100) / 10) + 'M' : Math.round(v) + 'K'; }
  function wave(st, C) {
    var due = C.hs.filter(function (k) { return k.cm == null && k.tc <= C.w; });
    if (!due.length) return;
    rt(C).next = null; due.sort(function (a, b) { return a.tc - b.tc || a.hr - b.hr; });
    due.forEach(function (k) { if (!decide(st, C, k)) k.tc += 5; });
  }
  var CLS_PTS = [0.2, 0.5, 1, 2, 3.5, 6, 10, 16, 25, 38, 60];
  function classRanks(C) {   // the best incoming classes, high school recruits and transfers
    var S = C.sc.map(function (s, u) { return { u: u, v: 0, n: 0, five: 0, four: 0, tr: 0, top: null, list: [] }; });
    C.hs.forEach(function (k) { if (k.cm == null) return; var x = S[k.cm]; x.list.push([CLS_PTS[k.h] + (k.hr <= 10 ? 14 - k.hr : 0), k]); x.n++; if (k.h >= 10) x.five++; else if (k.h >= 8) x.four++; });
    (C.por || []).forEach(function (p) { if (p.to == null) return; var k = index(C)[p.id]; if (k) { S[p.to].list.push([CLS_PTS[clamp(k.s2, 0, 10)] * 0.6, k]); S[p.to].tr++; } });
    S.forEach(function (x) { x.list.sort(function (a, b) { return b[0] - a[0]; }); x.list.slice(0, 6).forEach(function (q, i) { x.v += q[0] * [1, 0.9, 0.75, 0.55, 0.35, 0.2][i]; }); x.top = x.list[0] ? x.list[0][1].id : null; });
    S.sort(function (a, b) { return b.v - a.v; });
    return S;
  }

  // ------------------------------------------------------------------ the calendar
  // f: how far the pro regular season is (0..1). The college season runs from a few days in to just before the playoffs.
  function target(f) { return f < 0.05 ? 0 : f < 0.78 ? Math.floor((f - 0.05) / 0.73 * REG) + 1 : f < 0.84 ? REG + Math.floor((f - 0.78) / 0.02) + 1 : f < 0.985 ? REG + CT + clamp(Math.floor((f - 0.85) / 0.027) + (f >= 0.85 ? 1 : 0), 0, NT) : STEPS; }
  function progress(st) {
    if (st.phase !== 'regular') return 1;
    var S = st.schedule || [], n = 0; for (var i = 0; i < S.length; i++) if (S[i].played) n++;
    return S.length ? n / S.length : 0;
  }
  function catchUp(st, C) {
    if (C.wait || C.s !== st.season) return;
    if (C.ph !== 'season') return;
    var t = Math.min(STEPS, target(progress(st))); if (st.phase !== 'regular') t = STEPS;
    while (C.w < t) step(st, C);
    if (st.phase !== 'regular') close(st, C);
  }
  function tick(st) { try { return ensure(st); } catch (e) { if (typeof console !== 'undefined') console.warn('college', e); if (!isBrowser) throw e; return null; } }
  function step(st, C) {
    var i, x = rt(C), g = [], w = C.w; pow(C); x.wk = null;
    if (w < REG) {
      var R = C.sch[w];
      for (i = 0; i < R.length; i += 2) game(st, C, g, R[i], R[i + 1], false, 0);
      C.gm.push(g); weekStar(st, C, x.wk);
    } else if (w < REG + CT) confTourney(st, C, w - REG);
    else national(st, C, w - REG - CT);
    C.w++;
    power(C); x.stock = null;
    if (C.w % 3 === 0 && C.w <= GROW_N * 3) develop(C);
    if (C.w === 10 || C.w === 20) C.pl.forEach(function (k) { var S = k.S; (k.sp = k.sp || []).push([S[0], S[2], S[3], S[4], S[5], Math.round(S[15])]); });   // where his numbers stood, for the scouts to compare
    if (C.w <= REG && C.w % 5 === 0 || C.w === REG + CT || C.w === STEPS) { moveStars(st, C); power(C); }   // the caches are always what this very week says, so a reloaded save plays on the same
    if (C.w <= REG && C.w % 3 === 0 || C.w === REG || C.w === STEPS) mockNews(st, C);
    if (C.w === 10 || C.w === 20 || C.w === STEPS) nick(st, C, 'col');   // v165
    if (C.w === 20 || C.w === 29) riser(st, C);
    if (C.w === 8 || C.w === 16 || C.w === 24) numberOne(st, C);
    wave(st, C);
    x.byhs = null;
  }
  function game(st, C, g, h, a, neu, kind) {
    var rh = rankOf(C, h), ra = rankOf(C, a), r = play(st, C, h, a, neu, kind), hw = r[0] > r[1], A = C.sc[h], B = C.sc[a];
    g.push(h, a, r[0], r[1]);
    var W = hw ? A : B, L = hw ? B : A; W.w++; L.l++; W.sk = Math.max(0, W.sk || 0) + 1; L.sk = Math.min(0, L.sk || 0) - 1;
    if (A.c === B.c && kind === 0) { W.cw++; L.cl2++; }
    if (kind === 0 && C.w >= 8) {
      var wr = hw ? rh : ra, lr = hw ? ra : rh, wu = hw ? h : a, lu = hw ? a : h;
      if (lr <= 5 && wr > 32) news(st, C, 'UPSET: ' + L_(wu).name + ' knocks off No. ' + lr + ' ' + L_(lu).short + ', ' + Math.max(r[0], r[1]) + '-' + Math.min(r[0], r[1]) + (r[2] ? ' in overtime' : '') + (hw ? ' and the students storm the floor' : ' on the road') + '.', { k: 'game', u: wu });
    }
    return hw ? h : a;
  }
  // the best single performance of the round, told once
  function weekStar(st, C, b) {
    if (!b || C.w % 2) return; var k = b.k, z = b.z, n = z[0] + ' points' + (z[1] >= 7 ? ', ' + z[1] + ' rebounds' : '') + (z[2] >= 6 ? ', ' + z[2] + ' assists' : '') + (z[4] >= 4 ? ', ' + z[4] + ' blocks' : ''), i = n.lastIndexOf(', '); if (i > 0) n = n.slice(0, i) + ' and' + n.slice(i + 1);
    news(st, C, 'STAR OF THE NIGHT: ' + name(k) + ' (' + CLS[k.y] + ', ' + L_(k.u).short + ') has ' + n + ' against ' + L_(b.o).short + '.', { k: 'game', id: k.id, u: k.u });
  }
  // whose numbers have grown the most since the first ten games
  function riser(st, C) {
    var best = null, bv = 4.5; C.pl.forEach(function (k) { if (k.inj > C.w || !k.S || k.S[0] < 16) return; var t = trend(C, k, null); if (t.nowP != null && t.nowP > bv && t.now > 3 && k.S[3] / k.S[0] >= 9) { bv = t.nowP; best = k; } });
    if (!best) return; var a = best.sp[0], g = best.S[0] - a[0];
    news(st, C, 'GETTING BETTER: ' + name(best) + ' (' + CLS[best.y] + ', ' + L_(best.u).short + ') averaged ' + r1(a[2] / a[0]) + ' points over his first ' + a[0] + ' games and ' + r1((best.S[3] - a[2]) / g) + ' since.', { k: 'star', id: best.id, u: best.u });
  }
  function numberOne(st, C) { var u = ranks(C)[0], s = C.sc[u], t = topMan(C, u); if (C.n1 === u) return; C.n1 = u; news(st, C, 'NEW NO. 1: ' + L_(u).name + ' (' + s.w + '-' + s.l + ') takes over the top spot' + (t ? ' behind ' + name(t) + ' (' + line(t) + ')' : '') + '.', { k: 'rank', u: u }); }
  function topMan(C, u) { return rosters(C)[u].slice().sort(function (a, b) { return (b.S[0] ? b.S[15] / b.S[0] : 0) - (a.S[0] ? a.S[15] / a.S[0] : 0); })[0]; }
  function mockNews(st, C) {
    rt(C).stock = null; var old = C.mock || [], m = C.mock = mockDraft(C); C.mk0 = old; var ix = index(C); rt(C).next = null;
    var top = ix[m[0]]; if (top && m[0] !== old[0]) news(st, C, 'MOCK DRAFT: ' + name(top) + ' (' + CLS[top.y] + ', ' + L_(top.u).short + ') is the new projected No. 1 pick.', { k: 'mock', id: top.id, u: top.u });
    m.slice(0, 14).forEach(function (id, i) { var k = ix[id]; if (k.h <= 4 && !k.rise && C.w >= 6 && old.slice(0, 14).indexOf(id) < 0) { k.rise = 1; news(st, C, 'RISER: ' + (k.h ? 'Former ' + starTxt(k.h) : 'Former unranked') + ' recruit ' + name(k) + ' (' + L_(k.u).short + ') has played his way into the lottery conversation, projected No. ' + (i + 1) + '.', { k: 'mock', id: k.id, u: k.u, big: k.h <= 2 }); } });
  }
  // conference tournaments: eight teams, three nights, the winner is in the national tournament
  function confTourney(st, C, r) {
    if (!C.ct) { C.ct = D.CONFS.map(function (c, i) { return { q: standings(C, i).map(function (x) { return x.u; }), g: [] }; }); }
    C.ct.forEach(function (T, c) {
      var q = r === 0 ? [0, 7, 3, 4, 2, 5, 1, 6].map(function (i) { return T.q[i]; }) : T.a, nx = [], g = [];
      for (var i = 0; i < q.length; i += 2) nx.push(game(st, C, g, q[i], q[i + 1], true, 1));
      T.g.push(g); T.a = nx;
      if (r === 2) { T.w = nx[0]; if (T.q.indexOf(T.w) >= 4) news(st, C, 'BID STEALER: ' + L_(T.w).name + ', the ' + (T.q.indexOf(T.w) + 1) + ' seed, wins the ' + D.CONFS[c].name + ' tournament and goes dancing.', { k: 'game', u: T.w }); }
    });
  }
  function resume(C, u) { var s = C.sc[u]; pow(C); return rt(C).pow[u] + s.w * 0.35 - s.l * 0.35; }
  function national(st, C, r) {
    if (!C.tr) {
      var auto = C.ct.map(function (T) { return T.w; }), rest = D.LIST.map(function (s) { return s.i; }).filter(function (u) { return auto.indexOf(u) < 0; }).sort(function (a, b) { return resume(C, b) - resume(C, a); });
      var f = auto.concat(rest.slice(0, 32 - auto.length)).sort(function (a, b) { return resume(C, b) - resume(C, a); });
      var reg = [[], [], [], []]; f.forEach(function (u, i) { var row = Math.floor(i / 4), k = i % 4; reg[row % 2 ? 3 - k : k].push(u); });   // S-curve
      C.tr = { reg: reg, sd: {}, r: [], auto: auto, out: rest.slice(32 - auto.length, 36 - auto.length) };
      reg.forEach(function (t) { t.forEach(function (u, i) { C.tr.sd[u] = i + 1; }); });
      news(st, C, 'SELECTION NIGHT: ' + reg.map(function (t) { return L_(t[0]).short; }).join(', ') + ' are the No. 1 seeds. First team left out: ' + L_(C.tr.out[0]).name + '.', { k: 'tour', u: f[0], big: 1 });
    }
    var T = C.tr, q = [], g = [], nx = [], i;
    if (r === 0) T.reg.forEach(function (t) { [0, 7, 3, 4, 2, 5, 1, 6].forEach(function (j) { q.push(t[j]); }); }); else q = r === 3 ? [T.a[0], T.a[1], T.a[2], T.a[3]] : T.a;
    for (i = 0; i < q.length; i += 2) nx.push(game(st, C, g, q[i], q[i + 1], true, 2));
    T.r.push(g); T.a = nx;
    if (r < 4) nx.forEach(function (u) {
      var sd = T.sd[u], t = tier(C, u); if (r >= 1 && r <= 3 && (sd >= 6 || t === 0 && sd >= 3)) news(st, C, 'CINDERELLA: ' + (t < 2 ? D.TIERS[t] + ' ' : 'No. ' + sd + ' seed ') + L_(u).name + (t < 2 ? ', a No. ' + sd + ' seed,' : '') + ' is into the ' + ['', 'quarterfinals', 'national semifinals', 'national championship game'][r] + (topMan(C, u) ? ' behind ' + name(topMan(C, u)) : '') + '.', { k: 'tour', u: u, big: r >= 2 });
    });
    if (r === 0) for (i = 0; i < g.length; i += 4) { var w = g[i + 2] > g[i + 3] ? g[i] : g[i + 1], l = w === g[i] ? g[i + 1] : g[i]; if (T.sd[w] - T.sd[l] >= 6) news(st, C, 'BRACKET BUSTER: No. ' + T.sd[w] + ' seed ' + L_(w).name + ' sends No. ' + T.sd[l] + ' seed ' + L_(l).short + ' home on opening night.', { k: 'tour', u: w }); }
    if (r === 4) champion(st, C, nx[0], nx[0] === g[0] ? g[1] : g[0], g);
  }
  function champion(st, C, u, v, g) {
    var T = C.tr, s = C.sc[u], best = null; T.ch = u; T.ru = v; T.sc = [Math.max(g[2], g[3]), Math.min(g[2], g[3])];
    rosters(C)[u].forEach(function (k) { if (k.pt && (!best || k.pt[1] / Math.max(4, k.pt[0]) > best.pt[1] / Math.max(4, best.pt[0]))) best = k; });
    T.mvp = best.id; best.aw.push([C.s, 'TMVP']);
    rosters(C)[u].forEach(function (k) { if (k.S[0] >= 5) k.aw.push([C.s, 'NC']); });
    s.ti.push(C.s);
    var n = titles(C, u);
    news(st, C, 'NATIONAL CHAMPIONS: ' + L_(u).name + ' beats ' + L_(v).name + ' ' + T.sc[0] + '-' + T.sc[1] + (n === 1 ? ' for the first title in school history' : ' for title No. ' + n) + '. ' + name(best) + ' is the tournament MVP.', { k: 'tour', u: u, id: best.id, big: 1 });
  }
  function titles(C, u) { return L_(u).titles + C.sc[u].ti.length; }
  function standings(C, c) {
    var L = []; C.sc.forEach(function (s, u) { if (s.c === c) L.push({ u: u, w: s.w, l: s.l, cw: s.cw, cl: s.cl2 }); });
    pow(C); var P = rt(C).pow;
    return L.sort(function (a, b) { var x = a.cw - a.cl, y = b.cw - b.cl; return y - x || (b.w - b.l) - (a.w - a.l) || P[b.u] - P[a.u]; });
  }

  // ------------------------------------------------------------------ records
  function gameRecord(st, C, k, z, opp) {
    var a = [z[0], name(k), k.id, C.s, k.u, opp], s = C.sc[k.u], big = 0;
    if (!s.rec.g || z[0] > s.rec.g[0]) { s.rec.g = a.slice(0, 4); big = z[0] >= 38; }
    if (!C.rec.g || z[0] > C.rec.g[0]) { C.rec.g = a.slice(0, 5); if (C.s > C.s0 || C.w > 12) news(st, C, 'RECORD: ' + name(k) + ' (' + L_(k.u).short + ') scores ' + z[0] + ' against ' + L_(opp).short + ', the most in a college game on record.', { k: 'rec', id: k.id, u: k.u, big: 1 }); return; }
    if (big && (C.s > C.s0 || C.w > 12)) news(st, C, 'SCHOOL RECORD: ' + name(k) + ' pours in ' + z[0] + ' for ' + L_(k.u).name + ' against ' + L_(opp).short + '.', { k: 'rec', id: k.id, u: k.u });
    else if (z[0] >= 40) news(st, C, 'BIG NIGHT: ' + name(k) + ' (' + L_(k.u).short + ') scores ' + z[0] + ' against ' + L_(opp).short + '.', { k: 'game', id: k.id, u: k.u });
  }
  var REC = [['p', 'Points per game', 5], ['r', 'Rebounds per game', 6], ['a', 'Assists per game', 7], ['b', 'Blocks per game', 9], ['s', 'Steals per game', 8]];
  function seasonRecords(st, C) {
    C.pl.forEach(function (k) {
      if (k.S[0] < 20) return; var l = lineOf(C, k), s = C.sc[k.u];
      REC.forEach(function (R) { var v = r1(l[R[2]] / l[3]); [s.rec, C.rec].forEach(function (T, i) { if (!T[R[0]] || v > T[R[0]][0]) T[R[0]] = [v, name(k), k.id, C.s].concat(i ? [k.u] : []); }); });
      var car = l[5]; (k.L || []).forEach(function (q) { if (q[1] === k.u) car += q[5]; }); if (!s.rec.cp || car > s.rec.cp[0]) s.rec.cp = [car, name(k), k.id, C.s];
      var all = l[5]; (k.L || []).forEach(function (q) { all += q[5]; }); if (!C.rec.cp || all > C.rec.cp[0]) C.rec.cp = [all, name(k), k.id, C.s, k.u];
    });
    C.sc.forEach(function (s, u) { if (!s.rec.w || s.w > s.rec.w[0]) s.rec.w = [s.w, s.l, C.s]; if (!C.rec.w || s.w > C.rec.w[0] || s.w === C.rec.w[0] && s.l < C.rec.w[1]) C.rec.w = [s.w, s.l, C.s, u]; });
  }

  // ------------------------------------------------------------------ the season ends: awards, history, decisions
  var AWARD = { POY: 'National Player of the Year', FOY: 'Freshman of the Year', DPOY: 'Defensive Player of the Year', TMVP: 'National Tournament MVP', AA1: 'First Team All-American', AA2: 'Second Team All-American', NC: 'National Champion', COY: 'Coach of the Year' };
  function close(st, C) {
    if (C.ph !== 'season') return;
    var P = C.pl.filter(function (k) { return k.S[0] >= 18; }), sc = {}, df = {};
    P.forEach(function (k) {
      var f = form(C, k), rk = rankOf(C, k.u); sc[k.id] = f.g + f.z * 2.1 + clamp((30 - rk) / 30, -0.5, 1) * 2.2 + k.r * 0.35 + (k.y - 1) * 0.3 + g01(k.id + 'v' + C.s) * 0.5;
      var S = tot(k.S), R = rate(C, k); df[k.id] = (R.d - 50) * 0.22 + S.blk / S.gp * 1.5 + S.stl / S.gp * 1.7 + S.reb / S.gp * 0.12 + f.z * 1.1 + clamp((30 - rk) / 30, -0.5, 1) * 1.4 + S.min / S.gp * 0.05;
    });
    var by = P.slice().sort(function (a, b) { return sc[b.id] - sc[a.id]; }), poy = by[0], fr = by.filter(function (k) { return k.y === 1; })[0], dp = P.slice().sort(function (a, b) { return df[b.id] - df[a.id]; })[0];
    var give = function (k, c) { if (k) k.aw.push([C.s, c]); }, ref = function (k) { return k ? [k.id, name(k), k.u, k.y] : null; };
    give(poy, 'POY'); give(fr, 'FOY'); give(dp, 'DPOY'); by.slice(0, 5).forEach(function (k) { give(k, 'AA1'); }); by.slice(5, 10).forEach(function (k) { give(k, 'AA2'); });
    var T = C.tr, ord = ranks(C), exp = function (u) { return (C.sc[u].b * 0.4 + C.sc[u].pr * 0.6) / 100; }, coy = D.LIST.map(function (s) { return s.i; }).sort(function (a, b) { return over(b) - over(a); })[0];
    function over(u) { var s = C.sc[u]; return s.w / Math.max(1, s.w + s.l) - 0.25 - exp(u) * 0.55 + clamp((40 - rankOf(C, u)) / 60, 0, 0.6); }
    C.sc[coy].co.coy = (C.sc[coy].co.coy || 0) + 1;
    C.awd = { POY: ref(poy), FOY: ref(fr), DPOY: ref(dp), AA1: by.slice(0, 5).map(ref), AA2: by.slice(5, 10).map(ref), TMVP: ref(index(C)[T.mvp]), COY: [C.sc[coy].co.n, coy] };
    seasonRecords(st, C);
    // how far everybody went
    var rd = {}; T.r.forEach(function (g, r) { for (var i = 0; i < g.length; i += 4) { rd[g[i]] = r + 1; rd[g[i + 1]] = r + 1; } }); rd[T.ch] = 6;
    C.sc.forEach(function (s, u) { s.co.w += s.w; s.co.l += s.l; if (rd[u]) s.ap.push(C.s); if (rd[u] >= 4) s.ff.push(C.s); s.hs.push([C.s, s.w, s.l, rankOf(C, u), rd[u] || 0]); if (s.hs.length > 40) s.hs.shift(); });
    C.pl.forEach(function (k) { if (rd[k.u] >= 4 && k.S[0] >= 5 && rd[k.u] < 6) k.aw.push([C.s, 'FF']); delete k.pt; });
    C.hist.push({ s: C.s, ch: T.ch, ru: T.ru, sc: T.sc, ff: T.r[3].filter(function (v, i) { return i % 4 < 2; }), aw: C.awd, top: ord.slice(0, 10), sd: T.sd[T.ch] });
    if (C.hist.length > 80) C.hist.shift();
    news(st, C, 'AWARDS: ' + name(poy) + ' (' + L_(poy.u).short + ', ' + line(poy) + ') is the National Player of the Year' + (fr === poy ? ' as a freshman' : '. ' + (fr ? name(fr) + ' (' + L_(fr.u).short + ') is the Freshman of the Year' : '')) + '.', { k: 'award', id: poy.id, u: poy.u, big: 1 });
    C.ph = 'closed'; rt(C).stock = null; C.mk0 = C.mock; C.mock = mockDraft(C); rt(C).next = null;
    declare(st, C); portal(st, C); dirty(C);
  }
  // stay or go. He weighs where he would be picked against what he has here and who he is.
  function declare(st, C) {
    var B = board(C), room = 0; C.dec = [];
    B.forEach(function (k, i) {
      if (k.y === 4) { k.lv = 'S'; return; }
      var pj = clamp(i + 1 - room, 1, 200); if (pj > 95) return;
      var hope = k.h / 2 >= 4.5 && k.r < 4, base = pj <= 5 ? 2.7 : pj <= 14 ? 1.9 : pj <= 22 ? 0.9 : pj <= 30 ? 0.1 : pj <= 40 ? -1 : pj <= 60 ? -2.1 : -4.1;
      base += (pe(k, 'conf') - 0.5) * 1.9 + (pe(k, 'money') - 0.5) * 0.9 - (pe(k, 'loyal') - 0.5) * 1.3 - (pe(k, 'patient') - 0.5) * 1.5 + (k.a - 20) * 0.28;
      var pay = rookiePay(pj), nil = k.nl || 0; base += clamp(Math.log((pay + 50) / (nil + 50)) * 0.42 - 0.55, -1.3, 0.8);
      if (rankOf(C, k.u) <= 12 && !has(k, 'NC')) base -= pe(k, 'title') * 0.8;             // unfinished business
      if (hope && pj > 14) base += pe(k, 'conf') > 0.55 ? 0.7 : -0.9;                         // a famous name with a bad year: cash in or start over
      if (k.lv === 'P') return;
      if (chance(C, sig(base))) {
        k.lv = 'D'; k.pj = pj; k.ev.push([C.s, 'D', pj]); C.dec.push([k.id, 1, pj]);
        if (genOn(k)) news(st, C, 'GENERATIONAL: ' + name(k) + ' enters the draft after ' + (k.y === 1 ? 'one season' : k.y + ' seasons') + ' at ' + L_(k.u).name + '. Every front office in the league wants that No. 1 pick.', { k: 'gen', id: k.id, u: k.u, big: 1 });
        else if (pj <= 12 || k.h >= 10 && k.y === 1 && pj <= 45) news(st, C, 'DECLARES: ' + name(k) + ' (' + CLS[k.y] + ', ' + L_(k.u).short + ') enters the draft' + (pj <= 14 ? ', projected No. ' + pj : hope ? ' after a season below the hype' : '') + '.', { k: 'dec', id: k.id, u: k.u });
      } else {
        room++; k.ev.push([C.s, 'R', pj]); C.dec.push([k.id, 0, pj]);
        if (pj <= 14) news(st, C, 'STAYING: ' + (pj <= 3 ? 'Projected No. ' + pj + ' pick ' : '') + name(k) + ' turns down the draft and returns to ' + L_(k.u).name + ' for ' + (k.y === 3 ? 'a senior season' : 'another year') + (pj > 3 ? ' (projected No. ' + pj + ')' : '') + '.', { k: 'dec', id: k.id, u: k.u, big: pj <= 3 });
        else if (hope && k.h >= 10 && k.y === 1 && k.r < 3.6) news(st, C, 'STAYING: Former five-star ' + name(k) + ' returns to ' + L_(k.u).short + ' to rebuild his draft stock.', { k: 'dec', id: k.id, u: k.u });
      }
    });
  }
  function rookiePay(pj) { return pj <= 30 ? 13500 * Math.pow(0.93, pj - 1) : pj <= 60 ? 1400 : 300; }
  function has(k, c) { return k.aw.some(function (x) { return x[1] === c; }); }
  // the portal: he compares what he has with what he thinks he should have
  var WHY_TR = { play: 'more playing time', nil: 'a better NIL deal', coach: 'a coaching change', ring: 'a real shot at a championship', role: 'a bigger role', home: 'a move closer to home', big: 'a bigger stage', cut: 'a new home after a roster crunch' };
  function portal(st, C) {
    coaches(st, C);
    C.pl.forEach(function (k) {
      if (k.lv || k.y >= 4) return;
      var S = k.S, mp = S[0] ? S[2] / S[0] : 0, s = C.sc[k.u], std = standard(C, k.u), far = k.ct[0] < 0 ? 0 : D.miles(k.ct[0], L_(k.u).state), R = [], val = playerValue(k);
      R.push([mp < 14 ? (14 - mp) / 14 * (0.5 + pe(k, 'play')) * (0.55 + k.h / 10) * 1.5 : 0, 'play']);
      R.push([(0.2 + pe(k, 'money')) * clamp(Math.log((val + 5) / ((k.nl || 1) + 5)) - 0.35, 0, 2) * 0.95, 'nil']);
      R.push([s.nc ? 0.55 + (1 - pe(k, 'loyal')) * 0.7 : 0, 'coach']);
      R.push([k.r - std > 0.7 ? (k.r - std - 0.7) * (0.4 + pe(k, 'amb') * 1.3) * 1.15 : 0, 'big']);
      R.push([k.r >= 3 && rankOf(C, k.u) > 36 ? (0.2 + pe(k, 'title')) * 0.75 : 0, 'ring']);
      R.push([mp >= 14 && mp < 25 && k.s2 >= 7 ? pe(k, 'ego') * 0.8 : 0, 'role']);
      R.push([far > 900 ? pe(k, 'home') * clamp(far / 2200, 0, 1) * 0.6 : 0, 'home']);
      R.sort(function (a, b) { return b[0] - a[0]; });
      var x = -3.15 + R[0][0] * 2.1 + R[1][0] * 1 - pe(k, 'loyal') * 1.3 - pe(k, 'patient') * 0.7 - (k.tn || 0) * 1.1;
      if (chance(C, sig(x))) enter(st, C, k, R[0][1]);
    });
    squeeze(st, C);
  }
  function squeeze(st, C) {
    rt(C).next = null; var NY = nextYear(C), R = rosters(C);
    for (var u = 0; u < N; u++) {
      var over = NY[u].n - ROSTER; if (over <= 0) continue;
      R[u].filter(function (k) { return !k.lv && k.y < 4; }).sort(function (a, b) { return (a.S[2] + a.o * 8 + a.r * 40) - (b.S[2] + b.o * 8 + b.r * 40); }).slice(0, over).forEach(function (k) { enter(st, C, k, 'cut'); });
    }
    rt(C).next = null;
  }
  function enter(st, C, k, why) {
    k.lv = 'P'; C.por.push({ id: k.id, fr: k.u, why: why, to: null, s2: k.s2 });
    if (k.s2 >= 9 || k.h >= 10 && k.y <= 2) news(st, C, 'PORTAL: ' + (k.h >= 10 && k.s2 <= 7 ? 'Former five-star ' : starTxt(k.s2) + ' ') + k.p + ' ' + name(k) + ' leaves ' + L_(k.u).name + ' looking for ' + WHY_TR[why] + '.', { k: 'portal', id: k.id, u: k.u, big: k.s2 >= 9 });
  }
  // coaches: fired for losing more than the program accepts, hired away for winning more than it expected
  function coaches(st, C) {
    var open = [];
    C.sc.forEach(function (s, u) {
      s.nc = 0; var c = s.co, wp = s.w / Math.max(1, s.w + s.l), want = 0.28 + (s.pr * 0.6 + s.b * 0.4) / 100 * 0.42; c.a++;
      c.hot = clamp((c.hot || 0) * 0.55 + (want - wp) * 6 - (s.ff.indexOf(C.s) >= 0 ? 1.5 : 0) - (s.ti.indexOf(C.s) >= 0 ? 2 : 0), -4, 4);
      if (c.a >= 66 && chance(C, 0.18 + (c.a - 66) * 0.12)) { open.push([u, 'retires']); return; }
      if (C.s - c.h >= 2 && c.hot > 1.25 - s.pr * 0.004 && chance(C, 0.55)) open.push([u, 'fired']);
    });
    open.sort(function (a, b) { return C.sc[b[0]].pr - C.sc[a[0]].pr; });
    for (var i = 0; i < open.length && i < 24; i++) {
      var u = open[i][0], s = C.sc[u], old = s.co, cand = null, bv = -1e9;
      C.sc.forEach(function (q, v) { if (v === u || q.nc || s.pr - q.pr < 9 || q.co.a > 60 || C.s - q.co.h < 1) return; var x = -(q.co.hot || 0) * 1.4 + (q.co.d + q.co.r + q.co.t) / 60 + g01(u + ':' + v + ':' + C.s) * 1.4; if (x > bv && q.co.hot < -0.7) { bv = x; cand = v; } });
      var nw; if (cand != null && chance(C, 0.72)) { nw = C.sc[cand].co; open.push([cand, 'left']); } else { cand = null; nw = makeCoach(C, s.pr * 0.85 + 8); }
      s.co = nw; nw.h = C.s + 1; nw.hot = 0; nw.w = 0; nw.l = 0; s.nc = 1;
      if (s.pr >= 70 || cand != null && s.pr >= 60) news(st, C, 'COACHING: ' + L_(u).name + (open[i][1] === 'fired' ? ' fires ' + old.n + ' after a ' + s.w + '-' + s.l + ' season' : open[i][1] === 'retires' ? ' says goodbye to ' + old.n + ', who retires' : ' loses ' + old.n) + ' and hires ' + nw.n + (cand != null ? ' away from ' + L_(cand).name : '') + '.', { k: 'coach', u: u });
    }
  }

  // ------------------------------------------------------------------ THE DRAFT: the college world is the draft class
  // A pro version of him: the same person, the ratings he really has, and the ceiling he always had. p.pc is the ceiling the
  // scouts agree on; the front offices draft on that (frontoffice.js), and the real one only shows once he is a pro.
  function toPro(st, C, k) {
    var x = scout(C, k), p = { id: k.id, name: name(k), first: k.f, last: k.l, nickname: null, pos: k.p, number: k.no, age: k.a, look: decLook(k.lk), attrs: dec(k.A), ovr: k.o, archetype: null, potential: null, star: false, superstar: false,
      seed: k.sd, flavor: k.fl, yrs: 0, as: 0, rings: 0, origin: proOrigin(C, k), traits: { composure: k.tr[0], hustle: k.tr[1], compassion: k.tr[2] }, pot: k.T, peak: dec(k.K), potX: k.X, exp: 0 };
    if (k.o >= k.T) delete p.peak;
    if (p.origin !== k.og) { var t = H.makeTraits(p.origin, p.traits); p.traits = t; }
    LY.fromCollege(p, pe(k, 'loyal'));   // v117
    p.wn = ['money', 'play', 'title', 'home'].map(function (x) { return Math.round(pe(k, x) * 100); });   // v161: what he wanted as a recruit (wants.js)
    p.ath = k.ath; p.iq = k.iq; p.pc = Math.round(clamp(x.c, k.o, 97)); p.now = Math.round(x.now); p.tl = r1(x.t); p.pf = x.form ? r1(x.form.v) : 0; p.eff = Math.round(x.eff * 1000) / 10; p.tov = Math.round(x.tov * 1000) / 10;
    p.flag = k.a <= 19 && p.pc - k.o >= 19 ? 'raw' : k.tr[0] <= 34 ? 'question' : k.a >= 22 ? 'polished' : null;
    p.col = colOf(C, k, true); H.setArch(p, p.pos);
    if (k.cp) p.col.cp = k.cp; var cc = CM() && CM().line(k, 'col') ? CM().freeze(st, k, 'col') : null; if (cc) p.col.cc = cc;   // v145
    return p;
  }
  // four years, one year, a title run, a miss that never leaves him: some stories are earned in college
  function proOrigin(C, k) {
    if (k.og !== 'normal') return k.og;
    if (has(k, 'TMVP')) return 'tournament';
    if (k.y === 1) return 'oneanddone';
    if (k.y === 4 && k.S && k.S[0] > 15 && rate(C, k)) return chance(C, 0.6) ? 'college4' : 'normal';
    return 'normal';
  }
  // the part of his past that follows him for the rest of his life
  function colOf(C, k, fin) {
    var o = { h: k.h, hr: k.hr || 0, hs: k.hs, ct: k.ct, s2: k.s2, hl: k.hl, ha: k.ha, L: (k.L || []).slice(), aw: k.aw.slice(), ev: k.ev.slice(), e: C.s };
    if (k.S && k.u >= 0 && (C.ph !== 'season' || fin)) o.L.push(lineOf(C, k));   // a season on the bench counts: gp 0
    if (k.gen) o.gen = k.gen; if (k.fm) o.fm = k.fm; if (k.fav) o.fav = k.fav; if (k.tw) o.tw = k.tw.slice(); if (k.gr) o.gr = k.gr; if (k.of && k.of.length) o.of = k.of.slice(0, 4).map(function (q) { return q[0]; });
    var m = mates(C, k).filter(function (q) { return q.d <= 1 && (q.k.h >= 6 || k.h >= 6); }).sort(function (a, b) { return b.k.h - a.k.h; }).slice(0, 3).map(function (q) { return [q.k.id, name(q.k), q.k.p, q.k.h]; });
    if (m.length) o.m = m;
    return o;
  }
  // everybody the scouts have on a list: the early entries, and the seniors worth a look
  function draftClass(st, n) {
    var C = tick(st); if (!C) return [];
    if (C.wait || C.ph === 'season' && C.s === st.season) { if (C.wait) return []; while (C.w < STEPS) step(st, C); close(st, C); }
    if (C.ph !== 'closed') return [];
    if (CM()) CM().fresh();
    var B = board(C), early = B.filter(function (k) { return k.lv === 'D'; }), sen = B.filter(function (k) { return k.lv === 'S'; }).slice(0, Math.max(n - early.length, 34));
    var cls = early.concat(sen), out = [];
    cls.forEach(function (k) {   // the months between his last game and draft night, in a gym with pro trainers
      scout(C, k); var x = rt(C).stock[k.id], rp = CS().report(st, k); grow(C, k, 0.55 + C.sc[k.u].co.d / 400, k.S[0] ? k.S[2] / k.S[0] : 10, left(C)); rt(C).stock[k.id] = x;
      var p = toPro(st, C, k); p.col.rp = rp; out.push(p);   // v146: the report as it read before the draft stays on his college page
    });
    C.cls = cls.map(function (k) { return k.id; });
    return out;
  }
  // v161: the top of the board as the front offices see it during the season: { id, name, pos, pc (the ceiling the scouts agree on), gen }
  function prospects(st, n) {
    var C = tick(st); if (!C || C.ph !== 'season' && C.ph !== 'closed') return [];
    return board(C).slice(0, n || 3).map(function (k) { return { id: k.id, name: name(k), pos: k.p, pc: Math.round(scout(C, k).c), gen: genOn(k) ? 1 : 0 }; });
  }
  // after the draft: who went where goes into the books, and the summer starts
  function drafted(st, picks) {
    var C = st.col; if (!C || C.ph !== 'closed') return;
    var ix = index(C), by = {}, first = null;
    picks.forEach(function (d) { var k = ix[d.pid]; if (!k) return; by[k.u] = (by[k.u] || 0) + 1; C.sc[k.u].dr = (C.sc[k.u].dr || 0) + 1; if (d.round === 1) C.sc[k.u].d1 = (C.sc[k.u].d1 || 0) + 1; if (d.pick === 1) { first = k; C.sc[k.u].n1 = (C.sc[k.u].n1 || 0) + 1; } });
    var h = C.hist[C.hist.length - 1]; if (h && h.s === C.s && first) h.d1 = [first.id, name(first), first.u, first.y];
    var top = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; })[0]; if (top != null && by[top] >= 3) news(st, C, 'PIPELINE: ' + L_(top).name + ' sends ' + by[top] + ' players to the draft in one night.', { k: 'dec', u: +top });
    summer(st, C);
  }

  // ------------------------------------------------------------------ THE SUMMER
  function summer(st, C) {
    C.out = [];
    var gone = C.pl.filter(function (k) { return k.lv === 'S' || k.lv === 'D'; });
    gone.forEach(function (k) { jersey(st, C, k); if ((C.cls || []).indexOf(k.id) < 0) keepLegend(st, C, k); });
    C.pl = C.pl.filter(function (k) { return k.lv !== 'S' && k.lv !== 'D'; }); delete C.cls;
    C.ph = 'summer'; dirty(C); C.w = STEPS;
    renew(st, C);
    // transfers and the last high school recruits choose in order of reputation
    var L = C.por.filter(function (p) { return p.to == null; }).map(function (p) { return { p: p, k: index(C)[p.id] }; }).filter(function (x) { return x.k; });
    L.sort(function (a, b) { return b.k.r + g01(b.k.id + 'o') * 0.5 - a.k.r - g01(a.k.id + 'o') * 0.5; });
    var hs = C.hs.filter(function (k) { return k.cm == null; }).sort(function (a, b) { return a.hr - b.hr; });
    hs.filter(function (k) { return k.hr <= 100; }).forEach(function (k) { decide(st, C, k, true); });
    L.forEach(function (x) { land(st, C, x.p, x.k); });
    hs.forEach(function (k) { if (k.cm == null) decide(st, C, k, true); });
    var cr = classRanks(C); cr.forEach(function (x, i) { C.sc[x.u].cl.push(i + 1); if (C.sc[x.u].cl.length > 6) C.sc[x.u].cl.shift(); });
    C.cr = cr.slice(0, 25).map(function (x) { return [x.u, Math.round(x.v), x.n, x.five, x.four, x.tr, x.top]; });
    var h = C.hist[C.hist.length - 1]; if (h && h.s === C.s) h.rc = cr[0].u;
    news(st, C, 'SIGNING DAY: ' + L_(cr[0].u).name + ' lands the No. 1 class in the country, ahead of ' + L_(cr[1].u).short + ' and ' + L_(cr[2].u).short + '.', { k: 'commit', u: cr[0].u, big: tier(C, cr[0].u) < 2 });
    evolve(st, C);
  }
  function land(st, C, p, k) {
    var of = offers(C, k, 'p'), val = playerValue(k), NY = nextYear(C);
    if (!of.length) of = offers(C, k, 'q'); if (!of.length) of = offers(C, k, 'r');
    if (!of.length) { for (var u = 0; u < N && of.length < 4; u++) { var v = (u + hash(k.id)) % N; if (v !== k.u && NY[v].n < ROSTER && standard(C, v) < k.r + 0.8) of.push([v, Math.max(1, Math.round(Math.min(val, money(C, v) * 0.4)))]); } }
    // leaving for a reason: what he left for counts double
    var best = null; of.forEach(function (o) {
      var a = appeal(C, k, o[0], o[1], val), s = C.sc[o[0]];
      if (p.why === 'play' || p.why === 'role') a += startOdds(C, k, o[0]) * 1.8; if (p.why === 'nil') a += clamp(Math.log((o[1] + 3) / (val + 3)), -1, 1); if (p.why === 'big' || p.why === 'ring') a += (s.pr - C.sc[k.u].pr) / 40; if (p.why === 'home') a += (1 - clamp(D.miles(Math.max(0, k.ct[0]), L_(o[0]).state) / 900, 0, 1.5)) * 1.3;
      a += gauss(C) * 0.3; if (!best || a > best.a) best = { a: a, o: o };
    });
    if (!best) { p.to = null; p.no = 1; k.lv = 'X'; return; }
    p.to = best.o[0]; k.nl2 = best.o[1]; p.nil = best.o[1]; p.of = of.slice(0, 4).map(function (o) { return o[0]; });
    var T = NY[p.to], i = PI[k.p]; T.n++; T.c[i]++; T.b[i].push(k.o + 2.6); T.pay += k.nl2;
    var m = mates(C, k).filter(function (q) { return q.u === p.to && q.d <= 1; })[0], up = C.sc[p.to].pr - C.sc[p.fr].pr;
    if (m) p.mate = m.k.id;
    var loud = k.s2 >= 9 || m && k.s2 >= 7 && m.k.s2 >= 7 || k.h >= 10 && k.y <= 2 || up > 20 && k.s2 >= 8; if (loud) news(st, C, m ? 'REUNITED: ' + name(k) + ' transfers from ' + L_(p.fr).short + ' to ' + L_(p.to).name + ' and joins his high school teammate ' + name(m.k) + '.' :
      k.h >= 10 && k.s2 <= 7 && up < -10 ? 'FRESH START: Former five-star ' + name(k) + ' leaves ' + L_(p.fr).short + ' to be the main man at ' + L_(p.to).name + '.' :
        up > 20 ? 'STEPPING UP: ' + name(k) + ', a star at ' + L_(p.fr).short + ', transfers to ' + D.TIERS[tier(C, p.to)].toLowerCase() + ' ' + L_(p.to).name + '.' : 'TRANSFER: ' + starTxt(k.s2) + ' ' + k.p + ' ' + name(k) + ' moves from ' + L_(p.fr).short + ' to ' + L_(p.to).name + ' for ' + WHY_TR[p.why] + '.', { k: 'portal', id: k.id, u: p.to, big: k.s2 >= 9 && !!m });
  }
  // the returning players' new deals: the best ones first, as far as the collective's money goes
  function renew(st, C) {
    rosters(C).forEach(function (R, u) {
      var L = R.filter(function (k) { return !k.lv; }).sort(function (a, b) { return b.r - a.r; }), left = C.sc[u].nil * 0.78, inc = 0; C.hs.forEach(function (k) { if (k.cm === u) inc += k.nl || 0; }); left = Math.max(left - inc * 0.6, C.sc[u].nil * 0.35);
      L.forEach(function (k) { var v = playerValue(k) * (1.05 - pe(k, 'loyal') * 0.25), n = Math.min(v, left * 0.45); k.nl = Math.max(2, Math.round(n)); left -= k.nl; });
    });
    dirty(C);
  }
  function jersey(st, C, k) {
    var n = 0; k.aw.forEach(function (a) { n += { POY: 3, AA1: 2, AA2: 1, TMVP: 2.5, DPOY: 1.5, FOY: 1, NC: 1 }[a[1]] || 0; }); var yrs = 0; (k.L || []).forEach(function (l) { if (l[1] === k.u) yrs++; }); yrs++;
    if (n + (yrs - 1) * 0.6 < 5) return;
    var s = C.sc[k.u]; if (s.re.length >= 24) return; s.re.push([k.id, name(k), k.no, C.s]);
    news(st, C, 'RETIRED NUMBER: ' + L_(k.u).name + ' will never hand out No. ' + k.no + ' again. It belongs to ' + name(k) + '.', { k: 'legacy', id: k.id, u: k.u });
  }
  // college greats who never play pro ball still have a page
  function keepLegend(st, C, k) {
    var w = fame(k); if (w < 2) return;
    C.ar[k.id] = { n: name(k), p: k.p, c: colOf(C, k, true), w: w, no: k.no, lk: k.lk }; C.ar[k.id].c.rp = CS().report(st, k); trim(C);
  }
  function fame(k) { var n = 0; (k.aw || []).forEach(function (a) { n += { POY: 5, AA1: 3, AA2: 2, TMVP: 4, DPOY: 2.5, FOY: 2.5, NC: 0.5, FF: 0.2 }[a[1]] || 0; }); return n; }
  function trim(C) { var ids = Object.keys(C.ar); if (ids.length <= 700) return; ids.sort(function (a, b) { return C.ar[a].w - C.ar[b].w; }).slice(0, ids.length - 660).forEach(function (id) { delete C.ar[id]; }); }
  // called when a pro leaves the league (hall.js): his college story stays in the archive
  function proLeft(st, p, why) {
    var C = st.col, bk = C && bookFind(C, p.id); if (bk) bk.e[7] = [seasons(p), p.as || 0, p.mvp || 0, p.rings || 0];
    if (!C || !p.col || why === 'overseas' && canReturn(p)) return;
    var hon = (p.as || 0) + (p.mvp || 0) * 6 + (p.alg || 0) * 2 + (p.rings || 0) * 0.7, w = fame({ aw: p.col.aw }) + Math.min(12, hon) + (p.yrs || 0) * 0.15; if (w < 1.6) return;
    C.ar[p.id] = { n: p.name, p: p.pos, c: p.col, w: r1(w), no: p.number, pro: proLine(p, st.season).concat(why === 'overseas' && (p.age || 25) < 33 ? [1] : []) }; trim(C);
    var u = lastSchool(p.col); if (u >= 0 && hon >= 14 && C.sc[u].re.length < 30 && !C.sc[u].re.some(function (r) { return r[0] === p.id; })) { C.sc[u].re.push([p.id, p.name, p.number, st.season]); news(st, C, 'RETIRED NUMBER: ' + L_(u).name + ' honors ' + p.name + ' after a legendary pro career.', { k: 'legacy', id: p.id, u: u }); }
  }
  // v153: a Hall of Famer's college years are never cleared out of the archive (hall.js calls this when he is inducted)
  function honor(st, p) {
    var C = st.col; if (!C) return; var A = C.ar[p.id]; if (!A) { if (!p.col) return; A = C.ar[p.id] = { n: p.name, p: p.pos, c: p.col, no: p.number, pro: proLine(p, st.season) }; }
    A.w = Math.max(A.w || 0, 99);
  }
  // v168: every season he played, not only the ones with his last team (p.yrs starts over when he moves)
  function seasons(p) { return Math.max(p.exp || 0, p.yrs || 0); }
  function proLine(p, out) { return [seasons(p), p.as || 0, p.mvp || 0, p.rings || 0, out]; }
  // Greats who retired before this save had college basketball, or whose college years were cleared out: once, each gets one that fits the
  // player he was, the way the pros who were already here did (past). No league dice.
  var TILT = { PG: { pass: 6, dribble: 6, three: 3, reb: -14, intD: -12, block: -16, inside: -10 }, SG: { three: 5, mid: 4, reb: -10, block: -12 }, SF: { block: -6 }, PF: { reb: 7, intD: 5, inside: 5, pass: -8, three: -6 }, C: { reb: 12, intD: 9, block: 9, inside: 8, three: -20, pass: -10, dribble: -14 } };
  function oldPros(st, C) {
    C.ho = 1;
    (st.league.ret || []).forEach(function (r) {
      if (C.ar[r.id]) { if (r.hof) honor(st, r); return; }
      if (r.id === 'me' || !(r.hof || r.pts > 0) || !PI.hasOwnProperty(r.pos)) return;
      var q = {}, yrs = r.yrs || 1, i; for (i in r) q[i] = r[i];
      if (!q.attrs) { q.attrs = {}; KEYS.forEach(function (a) { q.attrs[a] = clamp((r.ovr || 75) + ((TILT[r.pos] || {})[a] || 0), 25, 99); }); }
      var e = (r.out || st.season) - yrs, in0 = clamp((r.age || 20 + yrs) - yrs, 18, 23); q.draft = { s: e }; q.age = in0 + st.season - e - (st.phase === 'offseason' ? 0 : 1);   // the age he came in at, put the way past() counts it
      q.col = past(st, C, q); q.age = r.age || in0 + yrs; if (r.attrs && CS()) try { report(st, q); } catch (x) { /* no report on file */ }
      C.ar[r.id] = { n: r.name, p: r.pos, c: q.col, no: r.number, w: r1(1.6 + (r.pts || 0) * 0.3), pro: proLine(r, r.out) }; if (r.hof) honor(st, r);
    });
    trim(C);
  }
  // young and unsigned: up to three summers of trying again. v168: drafted or not, and whether he has played here yet or not. Nobody that age retires
  var ABROAD = 60;
  function canReturn(p) { return (p.age || 25) <= 25 && (p.tries || 0) < 3; }
  function overseas(st, p) {   // the front office sends the unsigned ones here; they keep playing somewhere
    var C = st.col; if (!C || !canReturn(p)) return false;
    p.tries = (p.tries || 0) + 1; C.ov = (C.ov || []).concat([p]).sort(function (a, b) { return hope(b) - hope(a); }); C.ov.splice(ABROAD).forEach(function (q) { settle(st, q); }); return true;
  }
  function hope(p) { return p.ovr + Math.max(0, (p.pot || p.ovr) - p.ovr) * 0.4; }   // what he is, and some of what he could still be
  function settle(st, p) { p.tries = 3; if (H.leaveLeague) H.leaveLeague(st, p, null, 'overseas'); else proLeft(st, p, 'overseas'); }   // he stays over there for good
  function comeBack(st) {   // next summer: a year older, and the good ones get another look
    var C = st.col; if (!C || !C.ov) return [];
    var L = C.ov; C.ov = []; L.forEach(function (p) { H.agePro(st, p); });
    var back = L.filter(function (p) { return p.ovr >= 60; }).sort(function (a, b) { return b.ovr - a.ovr; }).slice(0, 12);
    L.forEach(function (p) { if (back.indexOf(p) < 0 && !overseas(st, p)) settle(st, p); });   // v168: the others play another year over there, or stay
    return back;
  }

  // programs change slowly: winning, recruiting and the pros they produce pull a school up; losing lets it slide
  function evolve(st, C) {
    var pros = C.sc.map(function () { return 0; }), top = function (p) { var u = lastSchool(p.col); if (u >= 0) pros[u] += Math.max(0, p.ovr - 74) / 8 + (p.superstar ? 1.2 : 0); };
    st.league.teams.forEach(function (t) { t.roster.forEach(top); });
    // where each program is heading, on the scale the college game always had: for one to rise, another has to slip
    var raw = C.sc.map(function (s, u) {
      var h = s.hs.slice(-6), q = 0, w = 0; h.forEach(function (x, i) { var f = 1 + i * 0.25, v = clamp((66 - x[3]) / 65, 0, 1) * 62 + [0, 6, 12, 19, 27, 32, 40][x[4]]; q += v * f; w += f; });
      q = w ? q / w : s.pr; var c = s.cl.slice(-4), cr = c.length ? c.reduce(function (a, b) { return a + b; }, 0) / c.length : 32;
      return { q: q, t: s.b * 0.42 + clamp(q, 5, 100) * 0.38 + clamp(100 - cr * 1.4, 8, 99) * 0.1 + clamp(30 + pros[u] * 9, 20, 100) * 0.1 + Math.min(9, titles(C, u)) * 0.5 };
    });
    var scale = function (v) { var m = 0, d = 0; v.forEach(function (x) { m += x / N; }); v.forEach(function (x) { d += (x - m) * (x - m) / N; }); return [m, Math.sqrt(d) || 1]; };
    var S0 = scale(D.LIST.map(function (l) { return l.pr; })), S1 = scale(raw.map(function (x) { return x.t; }));
    C.sc.forEach(function (s, u) {
      var q = raw[u].q, tgt = Math.min(97, S0[0] + (raw[u].t - S1[0]) / S1[1] * S0[1]);
      s.pr = r1(clamp(s.pr + (tgt - s.pr) * 0.14 + (s.ti.indexOf(C.s) >= 0 ? 2.5 : s.ff.indexOf(C.s) >= 0 ? 1.2 : 0) + gauss(C) * 0.5, 12, 99)); s.b = r1(clamp(s.b + (s.pr - s.b) * 0.05, 12, 99));
      var hot = clamp((q - s.pr) / 60, -0.3, 0.45); s.fan = r1(clamp(s.fan + hot * 5 + gauss(C) * 0.6 + (s.b - s.fan) * 0.03, 12, 100));
      s.rc = r1(clamp(s.rc + (s.pr * 0.6 + s.co.r * 0.4 - s.rc) * 0.12, 10, 99)); s.dv = r1(clamp(s.dv + (s.co.d * 0.6 + clamp(35 + pros[u] * 10, 20, 98) * 0.4 - s.dv) * 0.07, 20, 98));
      s.hi = r1(clamp(s.hi + (s.ti.indexOf(C.s) >= 0 ? 3 : 0) + (s.ff.indexOf(C.s) >= 0 ? 0.8 : 0), 10, 100));
      var tg = L_(u).nil * Math.exp((s.pr - L_(u).pr) * 0.045 + (s.fan - L_(u).fan) * 0.012); s.nil = Math.round(clamp(s.nil * (1 + clamp((tg / s.nil - 1) * 0.1, -0.1, 0.15)), 80, 24000));   // money follows winning and a full building, slowly, from where it started
      if (chance(C, 0.012)) { var up = 1.5 + rnd(C) * 1.1; s.nil = Math.round(Math.min(22000, s.nil * up)); news(st, C, 'BOOSTER: A new donor changes everything at ' + L_(u).name + '. The NIL budget jumps to about $' + fmtK(s.nil) + ' a year.', { k: 'prog', u: u, big: tier(C, u) < 2 && s.nil > 4000 }); }
      else if (chance(C, 0.01)) { s.nil = Math.round(s.nil * 0.6); news(st, C, 'TROUBLE: ' + L_(u).name + ' loses its biggest NIL backer. The budget shrinks to about $' + fmtK(s.nil) + '.', { k: 'prog', u: u }); }
    });
    var m1 = scale(C.sc.map(function (s) { return s.pr; }))[0]; C.sc.forEach(function (s) { s.pr = r1(clamp(s.pr + S0[0] - m1, 12, 99)); });
    if ((C.s - (C.ra || C.s0 - 3)) >= 4 && chance(C, 0.45)) realign(st, C);
  }
  // conferences are not forever: now and then a rising program takes the place of a fading one in a better league
  function realign(st, C) {
    var best = null; [1, 2].forEach(function (t) {
      var lo = [], hi = []; C.sc.forEach(function (s, u) { if (D.CONFS[s.c].tier === t - 1) lo.push(u); else if (D.CONFS[s.c].tier === t) hi.push(u); });
      lo.sort(function (a, b) { return C.sc[b].pr - C.sc[a].pr; }); hi.sort(function (a, b) { return C.sc[a].pr - C.sc[b].pr; });
      lo.slice(0, 4).forEach(function (a) { hi.slice(0, 4).forEach(function (b) { var v = C.sc[a].pr - C.sc[b].pr - D.miles(L_(a).state, homeState(C, C.sc[b].c)) / 400; if (C.sc[a].pr - C.sc[b].pr > 4 && (!best || v > best.v)) best = { v: v, a: a, b: b }; }); });
    });
    if (!best) return; C.ra = C.s;
    var A = C.sc[best.a], B = C.sc[best.b], c = A.c; A.c = B.c; B.c = c;
    news(st, C, 'REALIGNMENT: ' + L_(best.a).name + ' is moving up to the ' + D.CONFS[A.c].name + '. ' + L_(best.b).name + ' drops to the ' + D.CONFS[B.c].name + '.', { k: 'prog', u: best.a, big: 1 });
  }
  function homeState(C, c) { for (var u = 0; u < N; u++) if (C.sc[u].c === c && L_(u).conf === c) return L_(u).state; return 0; }

  // the new school year (sim.js calls it when the next pro season starts)
  function newYear(st) {
    var C = st.col; if (!C) return null;
    if (C.wait) { delete C.wait; C.s = st.season; return C; }
    if (C.s >= st.season) return C;
    if (C.ph === 'season') { while (C.w < STEPS) step(st, C); close(st, C); }
    if (C.ph === 'closed') { C.cls = []; drafted(st, []); }
    if (CM()) { CM().fresh(); C.hs.forEach(function (k) { var c = k.cm != null && CM().freeze(st, k, 'hs'); if (c) k.cp = c; }); }   // v145: his comparison out of high school stays his
    var ix = index(C), out = [];
    C.pl.forEach(function (k) {
      if (k.lv === 'X') { out.push(k); return; }
      var S = k.S, mp = S[0] ? S[2] / S[0] : 0, dev = (C.sc[k.u].co.d * 0.55 + C.sc[k.u].dv * 0.45) / 100; (k.L = k.L || []).push(lineOf(C, k));
      grow(C, k, dev, mp, left(C)); k.y++; delete k.inj; delete k.rise; delete k.pj; delete k.lv;
    });
    C.pl = C.pl.filter(function (k) { return out.indexOf(k) < 0; });
    C.por.forEach(function (p) { var k = ix[p.id]; if (!k || p.to == null) return; k.ev.push([C.s, 'T', p.fr, p.to, p.why]); k.tn = (k.tn || 0) + 1; k.nl = k.nl2 || k.nl; delete k.nl2; });
    C.pl.forEach(function (k) { k.S = blank(); });
    C.por.forEach(function (p) { var k = ix[p.id]; if (k && p.to != null) enroll(C, k, p.to); });
    C.hs.forEach(function (k) {
      if (k.cm == null) return; var u = k.cm, of = k.of; k.ev.push([C.s, 'C', u, (of || []).slice(1, 4).map(function (o) { return o[0]; }), k.why || '']); grow(C, k, 0.55, 20); k.y = 1; k.L = []; enroll(C, k, u); C.pl.push(k);
    });
    // a program over the limit lets its last man go
    dirty(C); rosters(C).forEach(function (R) { if (R.length > ROSTER) { R.sort(function (a, b) { return b.o - a.o; }).slice(ROSTER).forEach(function (k) { out.push(k); k.u = -1; }); } });
    C.pl = C.pl.filter(function (k) { return k.u >= 0 && out.indexOf(k) < 0; });
    C.s = st.season; C.out = []; dirty(C);
    fillRosters(st, C); seniorsReset(C); startSeason(st, C); seniors(st, C); opening(C);
    var t = C.hs[0]; if (!genOn(t)) news(st, C, 'HIGH SCHOOL WATCH: ' + name(t) + ', a ' + H.fmtHeight(ht(t)) + ' ' + t.p + ' from ' + town(t.ct) + ', opens the year as the No. 1 recruit in the country.', { k: 'commit', id: t.id });
    var o = index(C)[C.mock[0]]; if (o && !genOn(o)) news(st, C, 'DRAFT BOARD: ' + name(o) + ' (' + CLS[o.y] + ', ' + L_(o.u).short + ') opens the season as the projected No. 1 pick.', { k: 'mock', id: o.id, u: o.u });
    genWatch(st, C); nick(st, C, 'hs');
    return C;
  }
  function seniorsReset(C) { C.hs = []; C.cr = null; }

  // ------------------------------------------------------------------ the pros who were here before this world began
  // Everybody in the league came from somewhere. A pro without a college record gets one that fits who he is: his origin, his age
  // when he came in, how good he became and what he does well. It is written once and never changes.
  function backgrounds(st, C) {
    var g = { rng: 0 };
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (!p.col) p.col = past(st, C, p, g); }); });
    ((st.fo && st.fo.pool) || []).concat((st.fo && st.fo.adds) || []).forEach(function (p) { if (p && p.attrs && !p.col) p.col = past(st, C, p, g); });
  }
  function past(st, C, p, g) {
    g = g || { rng: 0 }; g.rng = hash('past:' + p.id + ':' + p.name);
    var e = (p.draft && p.draft.s != null ? p.draft.s : st.season - (p.exp != null ? p.exp : Math.max(0, p.age - 21)) - (st.phase === 'offseason' && p.exp != null ? 0 : 1)), ageIn = clamp(p.age - (st.season - e) + (st.phase === 'offseason' ? 0 : 1), 18, 23), og = p.origin || 'normal';
    var best = Math.max(p.ovr, p.pot || 0), q = clamp((best - 62) / 32, 0, 1), k = { id: p.id, p: p.pos, A: enc(p.attrs), o: p.ovr, y: 4, u: 0 };
    var o = { h: 0, hr: 0, hs: 0, ct: null, L: [], aw: [], ev: [], e: e, syn: 1 };
    if (og === 'liga') { o.ct = [-1, [2, 5, 7, 8, 13][Math.floor(rnd(g) * 5)]]; o.hs = -1; o.pro = 1; return o; }   // a professional at sixteen
    o.ct = chance(g, 0.07) ? [-1, ri(g, 0, D.ABROAD.length - 1)] : pickHome(g); if (og === 'smalltown' && o.ct[0] >= 0) o.ct = [wpick(g, D.STATES.map(function (s, i) { return i; }), function (i) { return 1 / (1 + D.STATES[i][4]); }), 0];
    var hv = q * 0.36 + (og === 'prodigy' || og === 'chosen' || og === 'prep' || og === 'mixtape' ? 0.3 : og === 'latebloomer' || og === 'undrafted' || og === 'dirtcourt' || og === 'juco' ? -0.4 : best >= 84 && u01(p.id + ':' + p.name + 'under') < 0.35 ? -0.4 : 0) + gauss(g) * 0.23 + 0.62;   // v155: and some of the best were nobody's idea of a star at seventeen
    o.h = clamp(Math.round(hv * 10), 0, 10); o.hr = o.h >= 10 ? ri(g, 1, 18) : o.h ? Math.round(250 * Math.pow(1 - o.h / 10.5, 1.15)) + ri(g, 1, 14) : 0;
    o.hs = pickSchoolHS(g, { ct: o.ct }, og === 'prep' ? 3 : o.h / 10);
    var yrs = og === 'oneanddone' || og === 'prodigy' || og === 'chosen' ? 1 : og === 'college4' || og === 'undrafted' ? 4 : og === 'latebloomer' || og === 'tournament' ? ri(g, 3, 4) : clamp(ageIn - 18, 1, 4);
    var u = wpick(g, D.LIST, function (s) { var z = (0.15 + (s.pr * 0.5 + s.rec * 0.3 + nilIdx(s.nil) * 0.2) / 100 * 4.45) - o.h / 2; return Math.exp(-z * z * 0.8) * (0.4 + s.hist / 100) * (o.ct[0] === s.state ? 2.2 : 1); }).i, u2 = yrs >= 3 && chance(g, 0.22) ? wpick(g, D.LIST, function (s) { return s.i === u ? 0 : Math.exp(-Math.abs(s.pr - 50 - q * 40) / 15); }).i : -1;
    for (var y = 1; y <= yrs; y++) { var cu = u2 >= 0 && y > yrs - 2 ? u2 : u, sc = { sc: C.sc, rng: g.rng }; k.u = cu; k.y = yrs; k.o = clamp(56 + q * 16 + (yrs - 1) * 0.8, 48, 78); var l = guessLine(sc, k, e - yrs + y, og === 'juco' && y <= 2 && yrs > 2 ? y : y, cu); g.rng = sc.rng; o.L.push(l); }
    o.ev.push([e - yrs, 'C', u]); if (u2 >= 0) o.ev.push([e - 2, 'T', u, u2, pick(g, ['play', 'big', 'ring', 'home'])]);
    if (og === 'juco') o.jc = 1;
    if (og === 'hoopfamily' || og === 'legacy') o.fm = [chance(g, 0.6) ? 'pa' : 'ma', null, null, chance(g, 0.4) ? u : -1];
    o.s2 = clamp(Math.round((2.3 + q * 2.6 + gauss(g) * 0.5) * 2), 2, 10);
    var ha = {}; if (chance(g, 0.35)) ha.t = ri(g, 1, 2); if (o.hr && o.hr <= 24) ha.aa = 1; if (o.hr && o.hr <= 40 && chance(g, 0.4)) ha.poy = 1; if (og === 'latebloomer') ha.late = 1; o.ha = ha;
    return o;
  }
  // the honours of the last dozen seasons, given to the pros who were in school then
  function oldHistory(st, C) {
    var P = []; st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.col && p.col.L.length) P.push(p); }); });
    var g = { rng: hash('hist:' + P.length + ':' + (P[0] ? P[0].name : '')) }, S0 = C.s;
    for (var s = S0 - 14; s < S0; s++) {
      var on = P.map(function (p) { var l = p.col.L.filter(function (x) { return x[0] === s; })[0]; return l ? { p: p, l: l, v: l[5] / l[3] + l[6] / l[3] * 0.5 + l[7] / l[3] * 0.7 + D.LIST[l[1]].pr * 0.06 + Math.max(p.ovr, p.pot || 0) * 0.09 + gauss(g) * 2.4 } : null; }).filter(Boolean).sort(function (a, b) { return b.v - a.v; });
      if (!on.length) continue;
      var give = function (x, c) { if (x) x.p.col.aw.push([s, c]); }, ref = function (x) { return x ? [x.p.id, x.p.name, x.l[1], x.l[2]] : null; };
      var team = {}; on.slice(0, 40).forEach(function (x, i) { team[x.l[1]] = (team[x.l[1]] || 0) + 8 / (i + 3); });
      var must = on.filter(function (x) { return x.p.origin === 'tournament' && !x.p.col.aw.some(function (a) { return a[1] === 'NC'; }) && x.l[2] >= 2; })[0];
      var ch = must ? must.l[1] : wpick(g, D.LIST, function (d) { return Math.pow(d.pr / 60, 5) * (0.5 + (team[d.i] || 0)); }).i, ru = wpick(g, D.LIST, function (d) { return d.i === ch ? 0 : Math.pow(d.pr / 60, 4) * (0.5 + (team[d.i] || 0)); }).i, f3 = wpick(g, D.LIST, function (d) { return d.i === ch || d.i === ru ? 0 : Math.pow(d.pr / 60, 3); }).i, f4 = wpick(g, D.LIST, function (d) { return d.i === ch || d.i === ru || d.i === f3 ? 0 : Math.pow(d.pr / 60, 2); }).i;
      var fr = on.filter(function (x) { return x.l[2] === 1; })[0], dp = on.slice(0, 40).sort(function (a, b) { return (b.p.attrs.perD + b.p.attrs.intD + b.p.attrs.block) - (a.p.attrs.perD + a.p.attrs.intD + a.p.attrs.block); })[0], mv = must || on.filter(function (x) { return x.l[1] === ch; })[0];
      var a1 = on.slice(0, 5), a2 = on.slice(5, 10); give(on[0], 'POY'); give(fr, 'FOY'); give(dp, 'DPOY'); a1.forEach(function (x) { give(x, 'AA1'); }); a2.forEach(function (x) { give(x, 'AA2'); }); give(mv, 'TMVP');
      on.forEach(function (x) { if (x.l[1] === ch) give(x, 'NC'); else if ([ru, f3, f4].indexOf(x.l[1]) >= 0) give(x, 'FF'); });
      C.sc[ch].ti.push(s); [ch, ru, f3, f4].forEach(function (u) { C.sc[u].ff.push(s); });
      D.LIST.map(function (d) { return [d.i, [ch, ru, f3, f4].indexOf(d.i) >= 0 ? 999 : d.pr + (D.CONFS[d.conf].tier < 2 ? 6 : 0) + gauss(g) * 14]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 32).forEach(function (x) { C.sc[x[0]].ap.push(s); });
      var a = ri(g, 66, 88); C.hist.push({ s: s, ch: ch, ru: ru, sc: [a, a - ri(g, 1, 14)], ff: [ch, ru, f3, f4], aw: { POY: ref(on[0]), FOY: ref(fr), DPOY: ref(dp), TMVP: ref(mv), AA1: a1.map(ref), AA2: a2.map(ref) }, old: 1 });
    }
    // the record book so far
    P.forEach(function (p) { p.col.L.forEach(function (l) { var s2 = C.sc[l[1]]; REC.forEach(function (R) { var v = r1(l[R[2]] / l[3]); [s2.rec, C.rec].forEach(function (T, i) { if (!T[R[0]] || v > T[R[0]][0]) T[R[0]] = [v, p.name, p.id, l[0]].concat(i ? [l[1]] : []); }); }); }); });
  }

  var College = { D: D, favOf: favOf, bind: bind, ensure: ensure, tick: tick, draftClass: draftClass, prospects: prospects, drafted: drafted, bookDraft: bookDraft, honor: honor, newYear: newYear, proLeft: proLeft, overseas: overseas, comeBack: comeBack, abroad: function (st, id) { return !!(st.col && st.col.ov || []).some(function (p) { return p.id === id; }); }, past: function (st, p) { var C = st.col; if (!C) return null; p.col = past(st, C, p); return report(st, p); },
    STEPS: STEPS, REG: REG, CT: CT, CLS: CLS, CLS_S: CLS_S, NT_NAMES: NT_NAMES, REGIONS: REGIONS, AWARD: AWARD, WHY_TR: WHY_TR, REC: REC, STYLES: STYLES, KEYS: KEYS, PI: PI, LN: LN,
    GAME_MIN: GAME_MIN, OT_MIN: OT_MIN,
    _: { knownFor: knownFor, rosters: rosters, lineup: lineup, boxMins: boxMins, index: index, rankOf: rankOf, ranks: ranks, standings: standings, scout: scout, board: board, mates: mates, tier: tier, titles: titles, tot: tot, lineObj: lineObj, lineOf: lineOf, dec: dec, enc: enc, encLook: encLook, decLook: decLook, town: town, name: name, starTxt: starTxt, fmtK: fmtK, form: form, rate: rate,
      rt: rt, genOn: genOn, classRanks: classRanks, standard: standard, tools: tools, carry: carry, trend: trend, asP: asP, TL: TL, ht: ht, ape: ape, colOf: colOf, lastSchool: lastSchool, everyPro: everyPro, myPick: myPick, bookFind: bookFind, pow: pow, step: step, close: close, level: level, pe: pe, topMan: topMan, has: has, playerValue: playerValue, recruitValue: recruitValue, u01: u01, g01: g01, r1: r1, startOdds: startOdds, gapAt: gapAt, lineup: lineup } };
  if (isBrowser) { window.HR = window.HR || {}; window.HR.College = College; }
  if (typeof module !== 'undefined' && module.exports) module.exports = College;
})();
