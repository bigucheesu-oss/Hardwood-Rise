// Hardwood Rise — HR.FO: contracts, the salary cap and its aprons, and a front office for every team (contract v24).
// Every team has a General Manager with three personality attributes (Risk, Ego, Business), an owner's budget and a
// payroll. GMs value players for THEIR team (role, position, window, money, relationship), re-sign, draft, bid in free
// agency against each other, trade and waive. Your player has a separate relationship with the head coach (minutes,
// trust, the last shot) and with the GM (contracts, trades).
// Plain script, no DOM. sim.js binds its helpers with HR.FO.bind(H). Also runs in Node via require().
// Money is kept in thousands of dollars ($K): 200000 = $200M.
if (typeof window !== 'undefined') { window.HR = window.HR || {}; }

(function () {
  'use strict';

  var H = null;   // helpers from sim.js (rng, teams, player generation, news ...)
  // v35: your agent (money.js): Negotiation moves what GMs will pay you; Contracts only changes what you know
  var nodeMoney = null;
  function MN() {
    if (typeof window !== 'undefined') return (window.HR && window.HR.Money) || null;
    if (nodeMoney === null) { try { nodeMoney = require('./money.js'); } catch (e) { nodeMoney = false; } }
    return nodeMoney || null;
  }

  // v117: how loyal a player is, and what that does to his decisions (loyalty.js)
  var nodeLoy = null;
  function LY() {
    if (typeof window !== 'undefined' && window.HR && window.HR.Loyalty) return window.HR.Loyalty;
    if (nodeLoy === null) nodeLoy = require('./loyalty.js');
    return nodeLoy;
  }

  // v161: what each player looks for in a team (wants.js)
  var nodeWn = null;
  function WN() {
    if (typeof window !== 'undefined' && window.HR && window.HR.Wants) return window.HR.Wants;
    if (nodeWn === null) nodeWn = require('./wants.js');
    return nodeWn;
  }
  function wantsOf(st, p) { return isMe(p) ? WN().EVEN : WN().of(p, LY().of(p)); }

  // ------------------------------------------------------------------ league rules
  var CAP = 200000, APRON1 = 205000, APRON2 = 220000;
  var MAX_ROOKIE = 15000, MAX_STD = 40000, MAX_6 = 50000, MAX_10 = 60000, MIN_SAL = 1500, OVERCAP_FA = 20000;
  var ROSTER_MIN = 13, ROSTER_MAX = 15, FA_DAYS = 5, DRAFT_N = 30, APRON2_DROP = 10, DEADLINE_FRAC = 0.6, ASK_FRAC = 0.8;
  var FO_MODEL = 1;
  // apron tiers, judged on the payroll a move leaves behind (see CONTRACT-v24.md)
  var TIERS = [
    { id: 'under', name: 'Under the cap', short: 'UNDER THE CAP', rules: ['No restrictions.'] },
    { id: 'apron1', name: 'First apron', short: 'FIRST APRON', rules: ['Cannot take back more salary than they send out in a trade.', 'Cannot sign waived players.', 'Cannot sign a free agent for more than $20M a year.'] },
    { id: 'apron2', name: 'Second apron', short: 'SECOND APRON', rules: ['Every first-apron rule.', 'Cannot combine contracts in a trade to bring back a more expensive player.', 'First-round pick moves back 10 spots.'] },
    { id: 'beyond', name: 'Beyond the aprons', short: 'BEYOND THE APRONS', rules: ['Every second-apron rule.', 'Free agents only at the minimum salary.', 'Trades must cut payroll.', 'First-round pick drops to the end of the round.', 'The owner wants salary off the books.'] }
  ];

  // ------------------------------------------------------------------ small utils
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function R(st) { return H.rnd(st); }
  function ri(st, a, b) { return a + Math.floor(R(st) * (b - a + 1)); }
  function chance(st, p) { return R(st) < p; }
  function gauss(st) { return (R(st) + R(st) + R(st) - 1.5) * 2; }
  function shuffle(st, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(R(st) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function u01(s) { return (hash(s) % 100000) / 100000; }
  function a100(v) { return clamp(+v || 0, 0, 100) / 100; }
  function round50(v) { return Math.round(v / 50) * 50; }
  function fmtM(k) { k = +k || 0; var m = k / 1000; return '$' + (m >= 100 ? Math.round(m) : m >= 10 ? (Math.round(m * 10) / 10) : (Math.round(m * 100) / 100)).toString() + 'M'; }
  function sur(n) { var p = String(n || '').split(' '); return p[p.length - 1]; }

  // ------------------------------------------------------------------ seasons, contracts, payroll
  function fo(st) { return st.fo; }
  // the season a payroll is planned for: during the offseason after season S that is S + 1
  function curS(st) { return st.phase === 'offseason' ? st.season + 1 : st.season; }
  function isMe(p) { return !!(p && (p.isMe || p.id === 'me')); }
  function ctOf(st, p) { return isMe(p) ? st.player.contract : p && p.ct; }
  function yearsLeft(st, c) { return c && c.amt ? Math.max(0, c.end - curS(st) + 1) : 0; }
  function salOf(st, p) { var c = ctOf(st, p); return c && yearsLeft(st, c) > 0 ? c.amt : 0; }
  // seasons played in the league (completed)
  function expOf(st, p) {
    if (isMe(p)) return Math.max(0, st.season - (st.phase === 'offseason' ? 0 : 1));
    return p.exp || 0;
  }
  function maxFor(exp) { return exp >= 10 ? MAX_10 : exp >= 6 ? MAX_6 : MAX_STD; }
  function maxLabel(exp) { return exp >= 10 ? '10-year max' : exp >= 6 ? '6-year max' : 'standard max'; }
  function rookieScale(pick) { return Math.max(1800, round50(MAX_ROOKIE * Math.pow(0.925, clamp(pick, 1, 60) - 1))); }
  function meOn(st, t) { return st.player && !st.commish && st.player.teamId === t.id && !st.player._fa; }   // v66: a commissioner league has nobody of yours on a roster
  function payroll(st, t, S) {
    S = S || curS(st);
    var sum = 0;
    t.roster.forEach(function (p) { if (p.ct && p.ct.end >= S) sum += p.ct.amt; });
    if (meOn(st, t) && st.player.contract && st.player.contract.end >= S) sum += st.player.contract.amt;
    ((t.fo && t.fo.dead) || []).forEach(function (d) { if (d.end >= S) sum += d.amt; });
    return sum;
  }
  function deadOf(st, t, S) { S = S || curS(st); var s = 0; ((t.fo && t.fo.dead) || []).forEach(function (d) { if (d.end >= S) s += d.amt; }); return s; }
  function tierOf(pay) { return pay <= CAP ? 0 : pay <= APRON1 ? 1 : pay <= APRON2 ? 2 : 3; }
  function rosterN(st, t) { return t.roster.length + (meOn(st, t) ? 1 : 0); }

  // can team t sign this free agent for amt a year? (post-move payroll decides the tier)
  function canSignFA(st, t, amt, o) {
    o = o || {};
    if (rosterN(st, t) >= ROSTER_MAX + (o.extraSpot ? 1 : 0)) return { ok: false, why: 'roster full' };
    var after = payroll(st, t) + amt, tr = tierOf(after);
    if (o.waived && tr >= 1) return { ok: false, why: 'teams above the cap cannot sign waived players' };
    if (tr >= 3 && amt > MIN_SAL) return { ok: false, why: 'beyond the aprons: minimum deals only' };
    if (tr >= 1 && amt > OVERCAP_FA) return { ok: false, why: 'over the cap: free agents up to $20M a year' };
    return { ok: true, tier: tr };
  }
  // trade legality for one side: out/in are players (contracts for the season being planned)
  function tradeLegal(st, t, out, inn) {
    var so = 0, si = 0, maxOut = 0, maxIn = 0;
    out.forEach(function (p) { var s = salOf(st, p); so += s; maxOut = Math.max(maxOut, s); });
    inn.forEach(function (p) { var s = salOf(st, p); si += s; maxIn = Math.max(maxIn, s); });
    var after = payroll(st, t) - so + si, tr = tierOf(after);
    if (tr >= 1 && si > so) return { ok: false, why: 'over the cap: cannot take back more salary' };
    if (tr >= 2 && out.length > 1 && maxIn > maxOut) return { ok: false, why: 'second apron: cannot combine contracts for a bigger one' };
    if (tr >= 3 && si > so * 0.95 && si > 0) return { ok: false, why: 'beyond the aprons: trades must cut payroll' };
    var n = rosterN(st, t) - out.length + inn.length;
    if (n > ROSTER_MAX + 1 || n < ROSTER_MIN - 2) return { ok: false, why: 'roster size' };
    return { ok: true, after: after, tier: tr };
  }

  // ------------------------------------------------------------------ GMs
  // personality prototypes (risk, ego, business). A GM's label is the nearest one: a description, never a class.
  var GM_TYPES = [
    { id: 'gambler', name: 'The Gambler', r: 85, e: 50, b: 50, d: 'Swings big: aggressive trades and money for players he believes in.' },
    { id: 'traditional', name: 'The Traditionalist', r: 18, e: 20, b: 80, d: 'Predictable, sensible roster building. Rarely surprised, rarely surprising.' },
    { id: 'broker', name: 'The Power Broker', r: 82, e: 82, b: 82, d: 'Big moves, expects respect, and makes the hard calls without blinking.' },
    { id: 'loyalist', name: 'The Loyalist', r: 18, e: 18, b: 18, d: 'Values relationships, keeps his guys, avoids upheaval.' },
    { id: 'shark', name: 'The Shark', r: 80, e: 20, b: 85, d: 'Calm and cold. Treats every player as an asset and every deal as a chance.' },
    { id: 'showman', name: 'The Showman', r: 82, e: 82, b: 20, d: 'Loves a headline move, takes things personally, falls for his own players.' },
    { id: 'hardliner', name: 'The Hardliner', r: 20, e: 82, b: 80, d: 'Cautious and proud. Sets a price and dares you to walk.' },
    { id: 'oldguard', name: 'The Old Guard', r: 20, e: 80, b: 20, d: 'Old-school and stubborn. Rewards loyalty, never forgets a slight.' },
    { id: 'dreamer', name: 'The Dreamer', r: 80, e: 20, b: 20, d: 'Bets on potential and believes in his players, maybe too much.' },
    { id: 'steady', name: 'The Steady Hand', r: 50, e: 45, b: 55, d: 'Balanced and patient. Few mistakes, few miracles.' }
  ];
  function gmType(g) {
    var best = null, bd = 1e9;
    GM_TYPES.forEach(function (T) { var d = Math.pow(g.risk - T.r, 2) + Math.pow(g.ego - T.e, 2) + Math.pow(g.biz - T.b, 2); if (d < bd) { bd = d; best = T; } });
    return best;
  }
  function word(v, lo, mid, hi) { return v >= 67 ? hi : v <= 33 ? lo : mid; }
  function gmTraitText(g) {
    return [word(g.risk, 'Cautious with money and moves', 'Will gamble when the payoff is clear', 'Loves a gamble'),
      word(g.ego, 'Patient, never takes it personally', 'Proud but reasonable', 'Takes negotiations personally'),
      word(g.biz, 'Loyal to his players', 'Weighs loyalty against the bottom line', 'All business: everyone is an asset')];
  }
  function makeGM(st, seasonHired) {
    var c = H.makeCoach(st);   // a name, a body and a face from the coach generator
    var g = { id: 'gm' + (fo(st).nextGm++), name: c.name, first: c.first, last: c.last, look: c.look,
      age: clamp(Math.round(48 + gauss(st) * 7), 33, 70),
      risk: clamp(Math.round(50 + gauss(st) * 24), 4, 96), ego: clamp(Math.round(50 + gauss(st) * 24), 4, 96), biz: clamp(Math.round(50 + gauss(st) * 24), 4, 96),
      rep: clamp(Math.round(50 + gauss(st) * 9), 30, 70), hired: seasonHired,
      rec: { trades: 0, tradeScore: 0, overpays: 0, bargains: 0, titles: 0, finals: 0, playoffs: 0, seasons: 0, poor: 0 } };
    g.look.beard = g.look.beard && chance(st, 0.5); if (!g.look.beard) g.look.fh = 'none';
    return g;
  }
  var MARKETS = { small: 184000, mid: 199000, big: 214000 };
  // the market a club starts in comes from its id alone, so it is known before a league exists (the draft-night city preload)
  function marketFor(id) { var u = u01('mkt' + id); return u < 0.3 ? 'small' : u < 0.75 ? 'mid' : 'big'; }
  function makeFinance(st, t) {
    var m = marketFor(t.id);
    return { market: m, budget: round50(MARKETS[m] + (u01('bud' + t.id) - 0.5) * 12000), dead: [] };
  }
  // the owner's bill: seasons in a row a team ended beyond the second apron (seasonReview). It comes down a season at a time.
  function billOf(t) { return (t.fo && t.fo.bill) || 0; }
  // v161 (Shine: "gms should be conscious of the aprons and really only go over it when they believe they have a shot at the championship"):
  // the payroll this GM plans for. Without a real title shot that is his owner's budget and never past the first apron, because the next
  // line costs the first-round pick. A GM who believes in his team goes into the second apron, and the clear favourites go past it. Every
  // season in a row beyond it the owner pays less of that, and a team whose stars are getting old starts coming back down before
  // the bill is all that is left of it.
  function budgetOf(st, t) {
    var C = ctx(st, t), g = t.gm, b = Math.min(t.fo.budget, APRON1), shot = shotOf(C, g);
    if (C.strat === 'rebuild') return b - 8000;
    if (!shot) return b;
    var top = APRON1 + (APRON2 - APRON1) * clamp(shot * 2, 0, 1) + 26000 * clamp(shot * 2 - 1, 0, 1) / (1 + billOf(t));
    return Math.round(b + (Math.max(b, top) - b) * (1 - C.fade * (0.35 + a100(g.biz) * 0.65)));
  }
  // 0 no real chance at a title .. 0.5 a contender .. 1 the favourites, as this GM sees it (a gambler sees one sooner)
  function shotOf(C, g) { return clamp((C.champ * (0.75 + a100(g.risk) * 0.5) - 0.045) / 0.2, 0, 1); }

  // ------------------------------------------------------------------ valuation
  // the neutral market: what an average team pays a season of this OVR
  function ovrValue(o) { var x = clamp((o - 45) / 50, 0, 1.08); return MIN_SAL + 63000 * Math.pow(x, 2.3); }
  // v161: the cap stays where it is, so the league's whole pay bill has to as well. Ratings creep up over the years (about 60 players at
  // 80+ in a new league, about 90 ten seasons on) and pay used to creep up with them until nearly every team was over the aprons. What
  // a player is worth is now measured against the rest of the league: when all of them together would cost more than PAY_LEVEL a
  // club, prices come down until they don't. The stars keep theirs (TOP_PAY: none of it from 80, all of it at 94): there are never enough
  // of them, and a team that wants three should feel it. Worked out once a summer.
  var PAY_LEVEL = 215000;
  function topPay(o) { return clamp((o - 80) / 14, 0, 1); }
  function level(st) {
    var F = st.fo, S = curS(st); if (!F) return 1; if (F.px && F.px[0] === S) return F.px[1];
    var v = [], n = st.league.teams.length, add = function (p) { var o = H.skill(p); v.push([Math.min(maxFor(p.exp || 0), ovrValue(o)), topPay(o)]); };
    st.league.teams.forEach(function (t) { t.roster.forEach(add); }); (F.pool || []).forEach(add);
    var held = 0, rest = 0; v.sort(function (a, b) { return b[0] - a[0]; }).slice(0, n * ROSTER_MIN).forEach(function (x) { held += x[0] * x[1]; rest += x[0] * (1 - x[1]); });
    var k = Math.round(clamp((PAY_LEVEL * n - held) / Math.max(1, rest), 0.5, 1) * 1000) / 1000;
    F.px = [S, k]; return k;
  }
  // v75: the decline starts somewhere from 32 to 36 (sim.js, declineOdds), so the market prices in the odds: what a GM cannot see is
  // which year it is for this player
  function devStep(age) { return age <= 22 ? 3 : age <= 25 ? 1.2 : age <= 31 ? 0 : age <= 32 ? -0.5 : age <= 33 ? -1.2 : age <= 34 ? -2 : age <= 35 ? -2.5 : -3; }
  function projOvr(o, age, k) { for (var i = 0; i < k; i++) o = Math.min(99, o + devStep(age + i + 1)); return o; }
  // v138 (Shine: "make overall have less impact on coaches and gms opinions, and based on their impact on the team and stats"):
  // what a front office goes by is not the overall on the card. It is his ratings moved by his results: the stats he puts
  // up (counted twice), his team's record with him, his plus-minus, how steady he is (impact.js `eye`). Up to 10 points either way.
  function ovrOf(st, p) { return isMe(p) ? H.myEye(st) : H.eyeOvr(p); }
  function ageOf(st, p) { return isMe(p) ? st.player.age : p.age; }
  function posOf(st, p) { return isMe(p) ? st.player.position : p.pos; }
  // this season's production next to what the OVR promises (+-10%)
  function prodFactor(st, p) {
    var a = null;
    try { a = H.seasonAvg(st, isMe(p) ? { isMe: true } : p); } catch (e) { a = null; }
    if (!a || !a.g || a.g < 8) return 1;
    var o = ovrOf(st, p), score = (a.pts || 0) + 0.55 * (a.reb || 0) + 0.8 * (a.ast || 0) + 1.2 * ((a.stl || 0) + (a.blk || 0)), expd = Math.max(4, (o - 46) * 0.62);
    return clamp(1 + (score / expd - 1) * 0.18, 0.9, 1.1);
  }
  function hype(st, p) { return isMe(p) ? 1 + clamp((st.player.fame || 0) - 10, 0, 90) / 600 : 1; }
  // neutral annual value of a deal of `yrs` seasons
  function marketValue(st, p, yrs) {
    yrs = yrs || 3;
    var o = ovrOf(st, p), age = ageOf(st, p), s = 0;
    for (var k = 0; k < yrs; k++) s += ovrValue(projOvr(o, age, k)) * Math.pow(0.97, k);
    var v = s / (yrs - (yrs - 1) * 0.015 * yrs) * prodFactor(st, p) * hype(st, p), lv = level(st);
    v *= lv + (1 - lv) * topPay(o);
    return Math.max(MIN_SAL, Math.min(v, maxFor(expOf(st, p))));
  }

  // a team's situation, cached until something on any roster changes
  var CTX = {}, STAMP = 1, CTX_L = null;   // v162: of one league at a time, so a career and a commissioner's league never read each other's teams
  function bump() { STAMP++; CTX = {}; }
  function ctx(st, t) {
    if (CTX_L !== st.league) { CTX = {}; CTX_L = st.league; }
    var key = t.id + '#' + STAMP;
    if (CTX[key]) return CTX[key];
    var list = t.roster.map(function (p) { return { p: p, id: p.id, ovr: H.eyeOvr(p), pos: p.pos, age: p.age }; });
    if (meOn(st, t)) list.push({ p: { isMe: true, id: 'me' }, id: 'me', ovr: H.myEye(st), pos: st.player.position, age: st.player.age });
    list.sort(function (a, b) { return b.ovr - a.ovr; });
    var ratings = st.league.teams.map(function (x) { return x.rating; }).sort(function (a, b) { return b - a; });
    var rank = ratings.indexOf(t.rating) + 1, top = ratings[0];
    var den = 0; ratings.forEach(function (r) { den += Math.exp((r - top) / 2.2); });
    var champ = Math.exp((t.rating - top) / 2.2) / den;
    var top3 = list.slice(0, 3), coreAge = top3.reduce(function (s, x) { return s + x.age; }, 0) / Math.max(1, top3.length);
    var g = t.gm || { risk: 50 }, strat = 'middle';
    if (rank <= 7 || champ >= 0.07) strat = 'contend';
    else if (rank >= 21 || (rank >= 15 && coreAge >= 31)) strat = 'rebuild';
    else if (rank <= 12 && g.risk >= 65) strat = 'contend';   // a gambler pushes a fringe team in
    // v161: the window. fade: 0 until the three best men average 30, 1 at 34. A GM who runs a business sees the end coming and tears an old team
    // down while its players are still worth something; one who loves his people holds on longer
    var fade = clamp((coreAge - 30) / 4, 0, 1);
    if (strat !== 'rebuild' && fade >= 0.35 && champ < 0.05 && rank >= 13 - a100(g.biz) * 6) strat = 'rebuild';
    if (t.fo && t.fo.tank && t.fo.tank.s === st.season && st.phase === 'regular') strat = 'rebuild';
    var pay = payroll(st, t);
    var C = { t: t, list: list, rank: rank, champ: champ, strat: strat, pay: pay, tier: tierOf(pay), n: list.length, coreAge: coreAge, fade: fade };
    CTX[key] = C;
    return C;
  }
  var POS_NEAR = { PG: ['PG', 'SG'], SG: ['SG', 'PG', 'SF'], SF: ['SF', 'SG', 'PF'], PF: ['PF', 'SF', 'C'], C: ['C', 'PF'] };
  // where the player would land on this roster: slot (1 = best) and the gap to the best at his position
  function fitOf(st, C, p) {
    var o = ovrOf(st, p), pos = posOf(st, p), id = isMe(p) ? 'me' : p.id, slot = 1, bestPos = 0, better = 0, near = 0;
    C.list.forEach(function (x) {
      if (x.id === id) return;
      if (x.ovr > o + 0.5) slot++;
      if (x.pos === pos) { bestPos = Math.max(bestPos, x.ovr); if (x.ovr > o) better++; }
      if (POS_NEAR[pos].indexOf(x.pos) >= 0 && x.ovr >= o - 2) near++;
    });
    return { slot: slot, gap: o - (bestPos || 50), better: better, crowd: near };
  }
  function roleWord(slot) { return slot <= 2 ? 'Star' : slot <= 5 ? 'Starter' : slot <= 9 ? 'Rotation' : 'Bench'; }
  function gmNoise(g, p) { return u01((g && g.id) + '|' + (isMe(p) ? 'me' : p.id)) * 2 - 1; }

  // what THIS GM thinks the player is worth to THIS team, per season (W), and how far he would stretch (M)
  function worth(st, t, p, o) {
    o = o || {};
    var g = t.gm, C = ctx(st, t), yrs = o.yrs || 3, age = ageOf(st, p), ov = ovrOf(st, p);
    var why = [];
    var base = marketValue(st, p, yrs);
    var risk = a100(g.risk), ego = a100(g.ego), biz = a100(g.biz);
    var perc = 1 + gmNoise(g, p) * (0.04 + risk * 0.07);
    if (age <= 24) perc += (risk - 0.45) * 0.14 * clamp((26 - age) / 6, 0, 1);   // believers pay for upside, cautious GMs discount it
    if (age >= 32) perc -= (0.55 - risk) * 0.1;
    var F = fitOf(st, C, p);
    var roleM = F.slot <= 1 ? 1.12 : F.slot <= 2 ? 1.07 : F.slot <= 5 ? 1 : F.slot <= 8 ? 0.86 : F.slot <= 10 ? 0.68 : 0.5;
    var needM = F.gap >= 6 ? 1.13 : F.gap >= 2 ? 1.05 : F.better >= 2 ? 0.8 : F.gap <= -6 ? 0.9 : 1;
    if (needM > 1.1) why.push('fills a hole at ' + posOf(st, p));
    if (needM < 0.85) why.push('already deep at ' + posOf(st, p));
    var winM = 1;
    if (C.strat === 'contend') winM = age >= 30 ? 1.05 : (age <= 22 && ov < 72) ? 0.88 : 1.02;
    else if (C.strat === 'rebuild') winM = age <= 24 ? 1.12 : age >= 31 ? 0.7 : age >= 28 ? 0.85 : 1;
    if (C.fade && C.strat === 'contend') winM *= age >= 31 ? 1 - C.fade * biz * 0.18 : age <= 25 ? 1 + C.fade * biz * 0.12 : 1;   // v161: the next team, before this one is finished
    var own = isMe(p) ? (st.player.teamId === t.id) : (o.own || p._from === t.id || t.roster.indexOf(p) >= 0);
    var relM = 1;
    if (own) {
      var rel = relWithGM(st, p) / 100;
      relM += rel * (0.03 + ego * 0.1);                    // ego: feelings leak into the number
      relM += relWithCoach(st, p) / 100 * 0.05;             // the coach's word carries weight upstairs
      relM += Math.min(8, yrsWith(st, p)) * (1 - biz) * 0.009;   // low business: loyalty premium
      relM += LY().lean(who(st, p)) * (1 - biz) * 0.05;         // v117: and he pays it more gladly to a man who gives it back
      if (age >= 31) relM -= biz * 0.06;                    // high business: no paying for the past
    }
    else relM += Math.min(0, LY().lean(who(st, p))) * 0.05;   // v117: nobody builds around a man who never stays
    var W = base * perc * roleM * needM * winM * relM;
    var agB = isMe(p) && MN() && st.player ? MN().negBoost(st) : null;   // v35: your agent works the GM before any number is written down
    if (agB) W *= agB.w;
    var essential = F.slot <= 2 && (C.strat !== 'rebuild' || age <= 27);
    var stretch = 0.05 + risk * 0.17 + (essential ? 0.12 + (C.strat === 'contend' ? 0.1 : 0) : 0);
    var M = W * (1 + stretch);
    if (agB) M *= agB.m / agB.w;
    // the money: payroll after the deal next to the owner's budget
    var payNow = o.payBase != null ? o.payBase : C.pay - (own && !o.newDeal ? salOf(st, p) : 0);
    var after = payNow + W, budget = budgetOf(st, t), over = after - budget;
    if (over > 0) {
      // v161: the budget already says how much this team is worth going over for. Past it, only a star gets paid, and less and less
      var tol = (essential ? 46000 : 16000) * (1 + shotOf(C, g) * 0.6 / (1 + billOf(t)) + risk * 0.5) * (1.15 - biz * 0.3);
      var f = clamp(1 - over / tol, essential ? 0.45 : 0.1, 1);
      M *= f; W *= Math.sqrt(f);
      if (f < 0.8) why.push('tight budget');
    }
    if (tierOf(after) >= 3 && (C.strat !== 'contend' || (billOf(t) >= 1 && !essential))) { M *= 0.7; W *= 0.85; }
    var mx = o.rookie ? MAX_ROOKIE : maxFor(expOf(st, p));
    W = Math.min(W, mx); M = Math.min(Math.max(M, W), mx);
    return { W: Math.max(0, W), M: Math.max(0, M), slot: F.slot, role: roleWord(F.slot), essential: essential, why: why, base: base };
  }
  // the years a GM prefers to offer (risk: long bets on youth, short on age)
  function gmYears(st, t, p) {
    var age = ageOf(st, p), ov = ovrOf(st, p), risk = a100(t.gm.risk), y;
    if (age <= 25) y = ov >= 72 ? 4 + (risk > 0.6 ? 1 : 0) : 2 + (risk > 0.6 ? 1 : 0);
    else if (age <= 29) y = ov >= 75 ? 4 : 3;
    else if (age <= 32) y = risk > 0.6 ? 3 : 2;
    else y = risk > 0.7 && ov >= 80 ? 2 : 1;
    if (ov < 62) y = Math.min(y, 2);
    if (age >= 30 && ctx(st, t).fade * (0.4 + a100(t.gm.biz)) >= 0.35) y = Math.min(y, age >= 32 ? 1 : 2);   // v161: nothing on the books for the day this team is over
    return clamp(y, 1, 5);
  }
  function relWithGM(st, p) { return isMe(p) ? relV(st, 'gm') : (p.gr || 0); }
  function relWithCoach(st, p) { return isMe(p) ? relV(st, 'coach') : (p.cr || 0); }
  function who(st, p) { return isMe(p) ? st.player : p; }   // the man himself, for loyalty.js
  function yrsWith(st, p) { return isMe(p) ? ((H.myHonors(st) || {}).yrs || 0) : (p.yrs || 0); }

  // ------------------------------------------------------------------ the player's side of a negotiation
  function playerAsk(st, p, yrs) {
    var mv = marketValue(st, p, yrs || 3), mx = maxFor(expOf(st, p));
    var greed = isMe(p) ? 1.12 : 1.04 + u01('ask' + p.id) * 0.14;
    return Math.min(mx, round50(Math.max(MIN_SAL, mv * greed)));
  }
  function playerFloor(st, p, day) {
    var mv = marketValue(st, p, 3), f = (0.84 + u01('flr' + (isMe(p) ? 'me' : p.id)) * 0.1) * (1 - 0.055 * Math.max(0, (day || 1) - 1));
    if (ageOf(st, p) >= 33) f -= 0.08;
    return Math.max(MIN_SAL, mv * f);
  }
  function idealYears(st, p) { var age = ageOf(st, p), ov = ovrOf(st, p); return age <= 24 ? (ov >= 74 ? 4 : 3) : age <= 29 ? 4 : age <= 32 ? 3 : 2; }
  // v117: what he has with team t (loyalty.js bond)
  function tieTo(st, p, t) {
    var h = isMe(p) ? H.myHonors(st, t.id) : p;
    return { yrs: yrsWith(st, p), gr: relWithGM(st, p), cr: relWithCoach(st, p), rings: h.rings || 0, miss: (t.fo && t.fo.miss) || 0, drafted: !isMe(p) && !!(p.draft && p.draft.pick && p.draft.team === t.id) };
  }
  // v162 (Shine: "it will slightly effect the team they want to be on"): the team his favorite player is known for, and the one he plays for
  // now if he still does. About what being from the next state over is worth, so it settles close calls and nothing else
  function idolPull(st, p, t) {
    var f = !isMe(p) && p.col && p.col.fav; if (!f) return 0;
    return (f[3] === t.id ? 0.035 : 0) + (withIdol(st, p, t) ? 0.025 : 0);
  }
  function withIdol(st, p, t) { var f = p.col && p.col.fav; return !!f && (f[0] === 'me' ? !st.commish && H.myTeam(st) === t : t.roster.some(function (q) { return q.id === f[0]; })); }
  // the share of his price a player gives up to stay with his team (below 0: he wants more). Your own number is yours to choose.
  function stayShare(st, p, t) { return LY().stay(who(st, p), tieTo(st, p, t)); }
  // how good an offer looks to the player, in $K-per-season equivalents
  function offerUtility(st, p, off) {
    var t = H.team(st, off.tid), C = ctx(st, t), age = ageOf(st, p), adj = 0, notes = [];
    var ideal = idealYears(st, p), dy = off.yrs - ideal;
    if (dy < 0) adj += dy * (age >= 30 ? 0.06 : 0.035);
    else if (dy > 0 && age <= 25) adj -= dy * 0.015;
    var F = fitOf(st, C, p), role = roleWord(F.slot);
    var w = wantsOf(st, p);   // v161: what matters to him. An ordinary player weighs everything the way everybody did before
    adj += (role === 'Star' ? 0.06 : role === 'Starter' ? 0.025 : role === 'Rotation' ? -0.02 : -0.07) * WN().k(w.mins) + (F.slot > 5 ? -Math.max(0, w.mins - 0.55) * 0.12 : 0);
    adj += C.champ * (age >= 29 ? 0.9 : 0.35) * WN().k(w.win) / (1 + ringsOf(p) * 0.5);   // rings. The first one is the one he would do anything for
    adj -= ownTeam(st, p, F, w);
    if (C.strat === 'contend') adj += 0.02 * WN().k(w.win) + Math.max(0, w.win - 0.55) * 0.1;
    else if (C.strat === 'rebuild') adj -= Math.max(0, w.win - 0.55) * 0.16;
    adj += Math.max(0, w.fun - 0.5) * (t.fo.market === 'big' ? 0.16 : t.fo.market === 'small' ? -0.12 : 0);
    var cur = isMe(p) ? st.player.teamId === t.id || (st.fo.off && st.fo.off.fromTeam === t.id) : p._from === t.id;
    if (cur) {
      var tie = LY().ties(who(st, p));   // v117
      adj += relWithGM(st, p) / 100 * 0.07 * tie;
      adj += relWithCoach(st, p) / 100 * 0.06 * tie;
      adj += Math.min(6, yrsWith(st, p)) * 0.006 * tie;
      adj += stayShare(st, p, t);
      if (p.req) adj -= 0.12;   // he asked out and he is still here
    } else adj += LY().backPull(who(st, p), t.id);
    adj += LY().homePull(who(st, p), t.id) * WN().k(w.home);
    adj += idolPull(st, p, t);
    adj += ((t.gm.rep || 50) - 50) / 50 * 0.03;
    if (off.opt === 'P') adj += 0.03;
    if (off.opt === 'T') adj -= 0.03;
    return off.amt * (1 + adj * WN().rest(w) + cutShare(st, p, t));
  }
  // v161 (Shine: "compassionate players are more likely to take paycuts if they believe they can win"): the share of his price he gives up
  // for this team's shot at a title. Your own number is yours to choose
  function ringsOf(p) { return isMe(p) ? 0 : p.rings || 0; }
  // a star in his best years who is not the best man on his team. Sooner or later he wants to see what he can do with one of his own, the
  // more so once he has won something. It is why three great players rarely stay together for long
  function ownTeam(st, p, F, w) {
    var o = ovrOf(st, p), age = ageOf(st, p); if (isMe(p) || F.slot < 2 || o < 86 || age < 23 || age > 32) return 0;
    return clamp((o - 85) / 8, 0, 1) * (0.3 + w.mins * 0.9) * (0.08 + Math.min(3, ringsOf(p)) * 0.05);
  }
  function cutShare(st, p, t) { return isMe(p) ? 0 : WN().cut(p, wantsOf(st, p), clamp(ctx(st, t).champ / 0.22, 0, 1)); }

  // ------------------------------------------------------------------ the transaction log + news
  function logMove(st, kind, text, teams, extra) {
    var F = fo(st);
    var e = { s: st.season, ph: st.phase === 'offseason' ? 'off' : 'season', k: kind, txt: text, t: teams || [] };
    if (extra) for (var k in extra) e[k] = extra[k];
    F.log.unshift(e);
    if (F.log.length > 180) F.log.length = 180;
    return e;
  }
  function tn(st, t) { t = H.team(st, t); return t ? t.name : '?'; }
  function teamFull(st, t) { t = H.team(st, t); return t ? t.city + ' ' + t.name : '?'; }
  function myCtText(yrs) { return yrs + ' yr' + (yrs === 1 ? '' : 's') + ', terms undisclosed'; }   // v35: your own deals (you don't know the exact number)
  function ctText(amt, yrs) { return yrs + ' yr' + (yrs === 1 ? '' : 's') + ', ' + fmtM(amt) + '/yr'; }

  // ------------------------------------------------------------------ roster plumbing
  function addToTeam(st, t, p) {
    if (p._from !== t.id) {   // a new GM and a new coach: fresh starts
      p.yrs = 0; p.gr = clamp(Math.round(5 + (u01('gr' + p.id + t.id) - 0.5) * 20), -20, 30);
      p.cr = clamp(Math.round(5 + (u01('cr' + p.id + t.id) - 0.5) * 16), -15, 25);
    }
    delete p._from; delete p._waived; delete p._shun; delete p._shop; delete p.req;
    H.fitNumber(st, t, p);
    t.roster.push(p);
    H.refreshTeam(t); bump();
  }
  function removeFromTeam(st, t, p) {
    var i = t.roster.indexOf(p);
    if (i >= 0) t.roster.splice(i, 1);
    H.refreshTeam(t); bump();
  }
  function setContract(st, p, tid, amt, yrs, o) {
    o = o || {};
    var S = curS(st), c = { amt: round50(amt), start: S, end: S + yrs - 1, signed: st.season, team: tid };
    if (o.rookie) c.rookie = 1;
    if (o.opt) c.opt = o.opt;
    if (isMe(p)) { var old = st.player.contract || {}; c.role = o.role || old.role || 'Starter'; st.player.contract = c; }
    else p.ct = c;
    bump();
    return c;
  }
  function waive(st, t, p, why) {
    var c = p.ct, S = curS(st);
    if (c && c.end >= S && c.amt && !c.ng) t.fo.dead.push({ amt: c.amt, end: c.end, name: p.name });
    removeFromTeam(st, t, p);
    LY().leave(p, t.id, p.yrs); LY().move(p, -2);   // v117: they let him go
    p.ct = null; p._waived = st.season; p._from = t.id;
    fo(st).pool.push(p);
    logMove(st, 'waive', 'The ' + t.name + ' waive ' + p.name + (why ? ' (' + why + ')' : ''), [t.id], { pid: p.id });
    if (p.ovr >= 76) H.addNews(st, 'WAIVED: The ' + t.name + ' cut ' + p.name + (why ? '. ' + why.charAt(0).toUpperCase() + why.slice(1) : ''));
  }

  // ------------------------------------------------------------------ the player's two relationships (coach, GM)
  // stored on st.player.rel = { gm: { id, v }, coach: { id, v }, mem: { personId: v }, log: [...] }. -100 .. 100
  function relObj(st) {
    var p = st.player;
    if (!p.rel) p.rel = { gm: { id: null, v: 0 }, coach: { id: null, v: 0 }, mem: {}, log: [] };
    var t = H.myTeam(st), gid = t && t.gm ? t.gm.id : null, cid = t && t.coach ? 'c:' + t.id + ':' + t.coach.name : null, r = p.rel;
    if (r.gm.id !== gid) { if (r.gm.id) r.mem[r.gm.id] = r.gm.v; r.gm = { id: gid, v: r.mem[gid] != null ? r.mem[gid] : 5 }; }
    if (r.coach.id !== cid) { if (r.coach.id) r.mem[r.coach.id] = r.coach.v; r.coach = { id: cid, v: r.mem[cid] != null ? r.mem[cid] : 5 }; }
    return r;
  }
  function relV(st, who) { return relObj(st)[who].v; }
  // k (v74): the share of a full step this was, for things that happen every game (Sim.seasonPace): d is scaled by it
  function relAdj(st, who, d, why, quiet, k) {
    if (!d) return 0;
    k = k == null ? 1 : k; d *= k;
    var p = st.player, r = relObj(st), tr = p.traits || {};
    if (who === 'gm' && d < 0) d *= clamp(1.25 - (+tr.composure || 50) / 200, 0.75, 1.15);   // composure: shrugs off the noise
    if (who === 'coach' && d > 0) d *= clamp(0.9 + (+tr.compassion || 50) / 400, 0.9, 1.15); // heart: buys in
    var v0 = r[who].v;
    r[who].v = clamp(Math.round((v0 + d) * 100) / 100, -100, 100);
    var real = r[who].v - v0;
    if (!quiet && Math.abs(real) >= 0.95 * k && why) {
      r.log.unshift({ s: st.season, w: who, d: Math.abs(real) >= 0.95 ? Math.round(real) : Math.round(real * 10) / 10, why: why });
      if (r.log.length > 14) r.log.length = 14;
    }
    return real;
  }
  function relWord(v) { return v >= 60 ? 'Trusted' : v >= 30 ? 'Strong' : v >= 10 ? 'Good' : v > -10 ? 'Neutral' : v > -30 ? 'Strained' : v > -60 ? 'Poor' : 'Broken'; }

  // the coach decides your role: ability first, trust on top
  function myRole(st) {
    var t = H.myTeam(st); if (!t) return 'Starter';
    var C = ctx(st, t), F = fitOf(st, C, { isMe: true, id: 'me' }), trust = relV(st, 'coach'), o = H.myEye(st);
    var top = C.list[0] ? C.list[0].ovr : o, role = F.slot <= 1 || (F.slot <= 2 && o >= top - 3) ? 'Star' : F.slot <= 6 ? 'Starter' : 'Bench';
    if (role === 'Starter' && F.slot <= 3 && trust >= 40) role = 'Star';
    else if (role === 'Bench' && F.slot <= 8 && trust >= 25) role = 'Starter';
    else if (role === 'Star' && F.slot > 1 && trust <= -30) role = 'Starter';
    else if (role === 'Starter' && F.slot > 2 && trust <= -45) role = 'Bench';
    return role;
  }
  function minutesBonus(st) { return clamp(relV(st, 'coach') / 100 * 5, -5, 4); }
  function clutchCall(st) {   // does the coach draw up the last play for you?
    var trust = relV(st, 'coach'), role = myRole(st);
    if (role === 'Star' || trust >= 30) return 1;
    if (trust <= -40) return 0.45;
    if (trust <= -15) return 0.7;
    return role === 'Bench' ? 0.75 : 0.92;
  }
  // the coach's star read leans a little toward a player he trusts (coach.js reads me.trust)
  function coachTrust(st) { return clamp(relV(st, 'coach') / 100, -1, 1); }

  // after each of your games (called by sim.applyResult)
  var ROLE_KEYS = {
    star: function (L) { return L.pts >= 18; }, costar: function (L) { return L.pts >= 15; }, scorer: function (L) { return L.pts >= 13; },
    sixth: function (L) { return L.pts >= 11; }, creator: function (L) { return L.ast >= 6; }, sniper: function (L) { return L.tpm >= 2; },
    spacer: function (L) { return L.tpa >= 3; }, slasher: function (L) { return L.fga >= 8 && L.pts >= 10; }, roller: function (L) { return L.reb >= 6; },
    postb: function (L) { return L.pts >= 10; }, popper: function (L) { return L.tpa >= 2; }, stopper: function (L) { return (L.stl || 0) + (L.blk || 0) >= 2; },
    anchor: function (L) { return (L.blk || 0) >= 2 || L.reb >= 8; }, board: function (L) { return L.reb >= 8; }, glue: function (L) { return L.ast + L.reb + (L.stl || 0) >= 9; }
  };
  function pace(st) { return H && H.seasonPace ? H.seasonPace(st) : 1; }   // v74: one game of an 82-game season
  function afterMyGame(st, o) {
    if (!st.fo) return;
    var p = st.player, r = relObj(st), L = o.line || {}, d = 0, why = [];
    if (o.sat) { relAdj(st, 'coach', -1.2, 'Missed a game', false, pace(st)); return; }
    var gd = { 'A+': 2.2, A: 1.6, 'B+': 1, B: 0.5, 'C+': 0, C: -0.6, D: -1.6 }[o.grade] || 0;
    d += gd;
    r.grades = (r.grades || []).concat([o.grade]).slice(-6);
    var gv = r.grades.map(function (g) { return { 'A+': 6, A: 5, 'B+': 4, B: 3, 'C+': 2, C: 1, D: 0 }[g] || 0; });
    if (gv.length >= 5 && Math.min.apply(null, gv) >= 3) { d += 0.6; why.push('Consistent'); }
    else if (gv.length >= 5 && Math.max.apply(null, gv) - Math.min.apply(null, gv) >= 5) d -= 0.3;
    var rk = o.roleKey && ROLE_KEYS[o.roleKey];
    if (rk) { if (rk(L)) { d += 0.6; why.push('Did the job he asked for'); } else if (gd <= 0) d -= 0.5; }
    if ((L.ast || 0) >= 6) { d += 0.5; why.push('Moved the ball'); }
    if ((L.fga || 0) >= 22 && L.fgm / Math.max(1, L.fga) < 0.38) { d -= 1.1; why.push('Forced shots'); }
    if (o.gwMake) { d += 2; why.unshift('Delivered the game-winner'); }
    else if (o.cMake) d += 0.8;
    if (o.gwMiss) d -= 0.4;
    var on = clamp((o.pm || 0) / 14, -1, 1); d += on * 0.6;   // v138: the score while you were out there
    if (on >= 0.7) why.push('The team was better with you on the floor');
    if (o.playoff) d *= 1.4;
    if (+((p.traits || {}).hustle) >= 75) d += 0.25;
    var label = why[0] || (gd >= 1.5 ? 'Big game' : gd >= 1 ? 'Good game' : gd <= -1.5 ? 'Rough game' : gd < 0 ? 'Off night' : null);
    relAdj(st, 'coach', d, label, false, pace(st));
    // the GM watches too, from further away: only standout nights register
    if (gd >= 2 && o.win) relAdj(st, 'gm', 0.4, null, true, pace(st));
    var gmV = relV(st, 'gm'), gm = (gd * 0.06 + on * 0.1 + (o.win ? 0.1 : -0.1)) * (o.playoff ? 1.6 : 1);   // v138: stats, impact and winning, every night
    if (gm > 0 ? gmV < GR_HI : gmV > GR_LO) relAdj(st, 'gm', gm, null, true, pace(st));
  }
  // every league player's game, as his coach and his GM saw it (called from sim's box score). v138: half of what they expect is
  // what his ratings promise and half is what anybody owes them for the minutes, so real production earns trust whatever
  // the number on the card. Then the scoreboard while he was out there, and the result. win: his team won
  var OWED = 70, GR_LO = -25, GR_HI = 40;
  function leagueGame(st, p, a, po, win) {
    if (!a || !a[2]) return;
    var min = a[2], gsc = a[3] + 0.4 * a[5] + 0.7 * a[6] + a[7] + a[8] - a[9] - 0.4 * (a[11] - a[10]);
    var expd = min / 36 * Math.max(4, ((H.skill(p) + OWED) / 2 - 40) * 0.42), on = clamp((a[16] || 0) / 14, -1, 1), out = win ? 1 : -1;
    var d = (clamp((gsc - expd) / 9, -1, 1) * 0.38 + on * 0.12 + out * 0.04) * (po ? 1.4 : 1);
    var gr = p.gr || 0, g = (clamp((gsc - expd) / 12, -1, 1) * 0.12 + on * 0.08 + out * 0.08) * Math.min(1, min / 30) * (po ? 1.6 : 1);
    if (g > 0 ? gr < GR_HI : gr > GR_LO) p.gr = Math.round((gr + g * pace(st)) * 100) / 100;   // the GM's opinion moves slower, and results alone never break it
    if (((p.traits && p.traits.hustle) || 50) >= 75) d += 0.1;
    p.cr = clamp(Math.round(((p.cr || 0) + d * pace(st)) * 100) / 100, -100, 100);
  }
  // how the coach rates a league player as a share of his rotation decisions (-4 .. +4 OVR-equivalent)
  function trustEdge(p) { return p && !p.isMe && p.cr != null ? clamp(p.cr / 25, -4, 4) : 0; }
  function onTrain(st) { if (st.fo) relAdj(st, 'coach', 0.35, 'Works hard in practice', true, pace(st)); }
  function onRest(st) { /* rest days are the player's own business */ }

  // ------------------------------------------------------------------ league setup + old saves
  function ensure(st) {
    if (!H || !st || !st.league) return;
    if (st.fo && st.fo.v === FO_MODEL) { st.league.teams.forEach(function (t) { if (!t.gm || !t.fo) initTeam(st, t); }); return; }
    var F = st.fo = { v: FO_MODEL, nextGm: 1, log: [], pool: [], picks: {}, off: null, ext: null, notice: [], snap: null, deadline: null };
    st.league.teams.forEach(function (t) { initTeam(st, t); });
    // contracts for the league: rookies on the rookie scale, everybody else on a deal from their market
    var S = curS(st);
    st.league.teams.forEach(function (t) {
      t.roster.forEach(function (p) {
        if (p.exp == null) p.exp = clamp(p.age - 20 - (hash('x' + p.id) % 2), 0, 20);
        if (p.gr == null) p.gr = clamp(Math.round((u01('g0' + p.id) - 0.5) * 30 + Math.min(p.yrs || 0, 8) * 3), -40, 60);
        if (p.cr == null) p.cr = clamp(Math.round((u01('c0' + p.id) - 0.5) * 30 + Math.min(p.yrs || 0, 8) * 2 + (p.ovr - 65) * 0.4), -40, 60);
        if (p.ct) return;
        if (p.exp <= 2) {
          var pk = clamp(Math.round(32 - (p.ovr - 58) * 1.5 + (u01('pk' + p.id) - 0.5) * 10 + (p.ovr >= 78 && u01('under' + p.id + p.name) < 0.35 ? 10 + u01('far' + p.id) * 20 : 0)), 1, 30);   // v155: not every good young player was a high pick
          p.ct = { amt: rookieScale(pk), start: S - p.exp, end: S + 3 - p.exp, signed: st.season - p.exp, team: t.id, rookie: 1 };
          p.draft = p.draft || { s: st.season - p.exp - 1, pick: pk, team: t.id };
        } else {
          var yl = p.age >= 33 ? 1 + (hash('y' + p.id) % 2) : 1 + (hash('y' + p.id) % 5);
          var mv = marketValue(st, p, yl + 1) * (0.82 + u01('m' + p.id) * 0.36);
          p.ct = { amt: round50(clamp(mv, MIN_SAL, maxFor(p.exp))), start: S - 1, end: S + yl - 1, signed: st.season - 1, team: t.id };
        }
      });
    });
    // the books were written over years: rich teams signed some of those deals before their players broke out,
    // bad teams overpaid a few veterans. Pull every payroll into a believable band around its owner's budget.
    st.league.teams.forEach(function (t) {
      var pay = payroll(st, t), C = ctx(st, t), lo = t.fo.budget - 50000, hi = t.fo.budget + (C.strat === 'contend' ? 18000 : 4000);
      var vets = t.roster.filter(function (p) { return p.ct && !p.ct.rookie; }), vs = vets.reduce(function (s, p) { return s + p.ct.amt; }, 0);
      if (!vs) return;
      var f = pay > hi ? Math.max(0.55, 1 - (pay - hi) / vs) : pay < lo ? Math.min(2.4, 1 + (lo - pay) / vs) : 1;
      if (f !== 1) vets.forEach(function (p) { p.ct.amt = round50(clamp(p.ct.amt * f, MIN_SAL, Math.min(maxFor(p.exp), Math.max(p.ct.amt, ovrValue(p.ovr) * 2.2)))); });
      bump();
    });
    // your deal: rookies already have one; older saves paid coins, so they get a fresh one at today's value
    var me = st.player, c = me && me.attrs ? me.contract : { amt: 1 };
    if (!c || c.amt == null) {
      var left = c && c.years != null ? c.years : 1;
      var amt = round50(clamp(marketValue(st, { isMe: true, id: 'me' }, Math.max(1, left)) * 0.9, MIN_SAL, maxFor(expOf(st, { isMe: true }))));
      me.contract = { amt: amt, start: Math.max(1, S - 1), end: S + left - 1, signed: st.season, team: me.teamId, role: (c && c.role) || 'Starter' };
    }
    // the next two drafts: every team owns its own first-round pick
    [st.season, st.season + 1].forEach(function (s) { ensurePicks(st, s); });
    bump();
  }
  function initTeam(st, t) {
    if (!t.fo) t.fo = makeFinance(st, t);
    if (!t.gm) t.gm = makeGM(st, st.season);
  }
  function ensurePicks(st, s) {
    var P = fo(st).picks;
    if (!P[s]) { P[s] = {}; st.league.teams.forEach(function (t) { P[s][t.id] = t.id; }); }
    return P[s];
  }

  // ------------------------------------------------------------------ the season: trade deadline + your extension
  function deadlineWeek(st) { return Math.max(2, Math.round((st.schedule || []).length * DEADLINE_FRAC)); }
  // v161 (Shine: "make it so teams can tank if there's a really good player in the draft, especially if they need it or if they're
  // generational, but they also keep in mind the bottom team rules"). From the middle of the season a front office that is going nowhere looks at
  // what is waiting in the draft. The better the prize, the more it needs a player like him and the further it is from the playoffs, the likelier
  // it stops trying to win: veterans are for sale at the deadline and take nights off after that. It takes a GM who can stomach it
  // (Business and Risk say yes, Ego says no) and a pick worth losing for: his own, not banned from the top five, with balls in the drum.
  // The three worst records get fewer balls than the teams above them, so nobody wants to be down there: a team that falls that far plays
  // everybody again until it is out. All of it reads records, ratings and the scouts' board, so it works in any season.
  var TANK_FROM = 0.5, TANK_AT = 0.62, TANK_MAX = 6;
  function lossesBack(a, b) { return ((b.w - a.w) + (a.l - b.l)) / 2; }   // how many games a is behind b
  // X: { table (best first), seed: { team id: seed in its conference }, conf: { conference: rows }, top: the scouts' top prospects }
  function tankWill(st, t, X) {
    if (!t.gm || meOn(st, t) || ensurePicks(st, st.season)[t.id] !== t.id || tierOf(payroll(st, t)) >= 2) return null;   // your own team plays for you
    var C = ctx(st, t), g = t.gm, sd = X.seed[t.id], ban = X.ban, need = null, best = null;
    if (sd <= 6 || C.champ > 0.03 || ban.five.indexOf(t.id) >= 0) return null;
    X.top.forEach(function (k, i) {
      if (i === 0 && ban.one === t.id) return;
      need = need || posNeeds(st, t); var nd = need[k.pos] || { adj: 0 };
      var v = k.gen ? 1.15 + clamp(nd.adj * 0.04, -0.15, 0.1) : clamp((k.pc - 86) / 7.5, 0, 1) * clamp(1 + nd.adj * 0.14, 0.35, 1.35) * (1 - i * 0.12);
      if (!best || v > best.v) best = { v: v, k: k };
    });
    if (!best) return null;
    var row = X.row[t.id], ten = X.conf[H.confOf(t.id)][9], back = ten ? lossesBack(row, ten) : 0;
    var lost = sd > 10 ? 0.7 + clamp(back / 10, 0, 0.45) : sd >= 9 ? 0.4 : 0.15;
    var now = C.list[0] && C.list[0].ovr >= 88 && C.list[0].age >= 27 ? 0.6 : 1;   // a star in his prime does not have years to give away
    return { x: best.v * lost * now * (0.7 + a100(g.biz) * 0.45 + a100(g.risk) * 0.25 - a100(g.ego) * 0.4), k: best.k };
  }
  function tankNight(st, week) {
    var F = fo(st), n = (st.schedule || []).length, S = st.season; if (week < Math.round(n * TANK_FROM) || week >= n) return;
    var on = st.league.teams.filter(function (t) { return t.fo.tank && t.fo.tank.s === S; }), look = (week - Math.round(n * TANK_FROM)) % 5 === 0 || week === deadlineWeek(st) - 1;
    if (!look) return;
    var X = { table: H.standings(st), seed: {}, conf: {}, row: {}, ban: lotteryBans(st), top: [] };
    X.table.forEach(function (r) { var c = H.confOf(r.team.id), L = X.conf[c] = X.conf[c] || []; L.push(r); X.seed[r.team.id] = L.length; X.row[r.team.id] = r; });
    if (CO() && CO().prospects) {
      X.top = CO().prospects(st, 3);
      var want = st.league.teams.map(function (t) { return { t: t, w: tankWill(st, t, X) }; }).filter(function (q) { return q.w; }).sort(function (a, b) { return b.w.x - a.w.x; });
      on.forEach(function (t) { var q = want.filter(function (z) { return z.t === t; })[0]; if (!q || q.w.x < TANK_AT * 0.7) { delete t.fo.tank; bump(); } });   // back in the race, or nothing left to lose for
      want.forEach(function (q) {
        if (q.w.x < TANK_AT || q.t.fo.tank && q.t.fo.tank.s === S || st.league.teams.filter(function (t) { return t.fo.tank && t.fo.tank.s === S; }).length >= TANK_MAX) return;
        q.t.fo.tank = { s: S, lv: Math.round(clamp((q.w.x - TANK_AT) / 0.6 + 0.35, 0.35, 1) * 100) / 100, k: q.w.k.id, out: [] }; bump();
        F.tanks = (F.tanks || []).filter(function (z) { return z[0] > S - 6; }).concat([[S, q.t.id, week]]);
        H.addNews(st, 'TANK WATCH: The ' + q.t.name + ' (' + q.t.w + '-' + q.t.l + ') look ready to give their veterans nights off. ' + q.w.k.name + ' (' + q.w.k.pos + ') ' + (q.w.k.gen ? 'is the prospect everybody is losing for' : 'is waiting in the draft'));
      });
    }
  }
  // who sits the next night out (after the night's trades, so it is about the players a team still has)
  function tankSits(st, week) {
    st.league.teams.forEach(function (t) { if (t.fo.tank && meOn(st, t)) delete t.fo.tank; });   // you were traded there: it is over
    var S = st.season, on = st.league.teams.filter(function (t) { return t.fo.tank && t.fo.tank.s === S; }); if (!on.length) return;
    var table = H.standings(st), N = table.length;
    on.forEach(function (t) {
      var T = t.fo.tank, at = N - 1 - table.map(function (r) { return r.team; }).indexOf(t), safe = table[N - 1 - LOT_WORST];   // the team just above the bottom three
      // in the bottom three, or half a night from it: everybody plays
      T.hold = at < LOT_WORST || at === LOT_WORST && lossesBack(table[N - LOT_WORST], safe) < 1.5 ? 1 : 0;
      if (T.hold || t.roster.length < 11) { T.out = []; return; }
      var men = t.roster.slice().sort(function (a, b) { return H.skill(b) - H.skill(a); }).slice(0, 8), old = men.filter(function (p) { return p.age >= 26; }); if (old.length < 2) old = men.slice(0, 3);
      T.out = old.slice(0, Math.min(t.roster.length - 10, 1 + Math.round(T.lv * 2))).filter(function (p) { return u01('sit' + p.id + ':' + S + ':' + week) < 0.4 + T.lv * 0.45; }).map(function (p) { return p.id; });
    });
  }
  // the players a team is keeping out tonight (regular season only)
  function sitters(st, t) { var T = t && t.fo && t.fo.tank; return T && T.s === st.season && st.phase === 'regular' && !meOn(st, t) && T.out && T.out.length ? T.out : null; }
  function afterWeek(st, week) {
    if (!st.fo || st.phase !== 'regular') return;
    var F = fo(st);
    tankNight(st, week);
    if (week >= Math.round(deadlineWeek(st) * ASK_FRAC) && F.asked !== st.season) { F.asked = st.season; askOuts(st); }   // v117: unhappy players go public before the deadline
    if (week === deadlineWeek(st) && F.deadline !== st.season) {
      F.deadline = st.season;
      var n = tradeWindow(st, { deadline: true, max: 5 });
      if (n) H.addNews(st, 'TRADE DEADLINE: ' + n + ' trade' + (n === 1 ? '' : 's') + ' around the league. Rosters are set for the stretch run');
      extensionTalk(st);
    }
    tankSits(st, week);
  }
  // your GM may offer an extension in the last year of your deal (rookie deals too)
  function extensionTalk(st) {
    var p = st.player, c = p.contract, t = H.myTeam(st), F = fo(st);
    if (!c || c.end !== st.season || F.ext) return;
    var me = { isMe: true, id: 'me' }, yrs = gmYears(st, t, me), w = worth(st, t, me, { yrs: yrs, newDeal: true, payBase: payroll(st, t, st.season + 1) });
    var rel = relV(st, 'gm');
    if (w.W < MIN_SAL * 1.5 || (rel <= -40 && t.gm.ego >= 60) || (w.slot > 8 && t.gm.biz >= 55)) {
      F.ext = { tid: t.id, none: 1, s: st.season, why: rel <= -40 ? 'The relationship is too far gone.' : 'They want to see more before committing.' };
      return;
    }
    var start = 0.9 - a100(t.gm.ego) * 0.06 + (rel > 30 ? 0.04 : 0);
    var amt = round50(clamp(w.W * start, MIN_SAL, maxFor(expOf(st, me) + 1)));
    F.ext = { tid: t.id, amt: amt, yrs: yrs, s: st.season, n: 0, W: round50(w.W), M: round50(w.M) };
    H.addNews(st, 'EXTENSION TALKS: The ' + t.name + ' offer ' + p.name + ' a ' + yrs + '-year deal to stay');   // v35: your numbers stay private
  }
  function extensionView(st) {
    var F = st.fo, e = F && F.ext;
    if (!e || e.s !== st.season || e.done || st.phase === 'offseason') return null;
    var t = H.team(st, e.tid);
    if (e.none) return { none: true, team: t, why: e.why, gm: gmView(st, t) };
    return { team: t, amt: e.amt, yrs: e.yrs, total: e.amt * e.yrs, start: st.season + 1, end: st.season + e.yrs, gm: gmView(st, t), max: maxFor(expOf(st, { isMe: true }) + 1), tries: e.n || 0, mood: e.mood || null };
  }
  function extensionAct(st, act, ask, yrs) {
    var F = fo(st), e = F.ext, t = e && H.team(st, e.tid), g = t && t.gm;
    if (!e || e.none || e.done) return { ok: false };
    if (act === 'accept') {
      var S = st.season + 1, prev = st.player.contract;
      st.player.contract = { amt: e.amt, start: S, end: S + e.yrs - 1, signed: st.season, team: t.id, role: prev.role, ext: 1 };
      e.done = 1; bump();
      relAdj(st, 'gm', 8, 'Signed an extension'); loyMe(st, 7, 'Signed an extension');
      logMove(st, 'ext', st.player.name + ' signs an extension with the ' + t.name + ': ' + myCtText(e.yrs), [t.id], { pid: 'me' });
      H.addNews(st, 'EXTENSION: ' + st.player.name + ' commits to the ' + t.name + ' (' + myCtText(e.yrs) + ')');
      return { ok: true, signed: true };
    }
    if (act === 'decline') {
      e.done = 1;
      relAdj(st, 'gm', -(2 + a100(g.ego) * 6), 'Turned down an extension'); loyMe(st, -2, 'Turned down an extension');
      return { ok: true, declined: true };
    }
    // counter
    yrs = clamp(yrs || e.yrs, 1, 5);
    if (ask === 'agent') {   // v35: your agent picks the number
      var aa = MN() ? MN().agentAsk(st, { tid: t.id, amt: e.amt, M: e.M * (MN().negBoost(st).m), n: e.n || 0, max: maxFor(expOf(st, { isMe: true }) + 1) }) : null;
      if (aa == null) return { ok: true, res: { kind: 'advice', line: 'already at their limit' }, noAsk: true };
      ask = aa;
    }
    if (typeof ask === 'string' && /^p\d+$/.test(ask)) ask = e.amt * (1 + parseInt(ask.slice(1), 10) / 100);
    ask = round50(clamp(ask, MIN_SAL, maxFor(expOf(st, { isMe: true }) + 1)));
    e.n = (e.n || 0) + 1;
    var res = gmAnswer(st, t, ask, e, { tries: e.n, M: e.M, W: e.W, yrs: yrs, isMe: true, rel: relV(st, 'gm') });
    relAdj(st, 'gm', res.relD, res.relD < 0 ? 'Pushed back in extension talks' : null);
    e.mood = res.mood;
    if (res.kind === 'agree') { e.amt = ask; e.yrs = yrs; return extensionAct(st, 'accept'); }
    if (res.kind === 'meet') { e.amt = res.amt; e.yrs = yrs; }
    if (res.kind === 'pull') { e.done = 1; e.pulled = 1; }
    return { ok: true, res: res };
  }
  // how a GM answers a counter (ego: patience, pride; business: keeps talking if the number works)
  function gmAnswer(st, t, ask, offer, o) {
    var g = t.gm, ego = a100(g.ego), biz = a100(g.biz), risk = a100(g.risk), tries = o.tries || 1, rel = (o.rel || 0) / 100;
    var frus = 1 - ego * 0.045 * (tries - 1) * (rel < 0 ? 1.5 : 1);
    var M = o.M * clamp(frus, 0.75, 1), gap = (ask - offer.amt) / Math.max(1, offer.amt);
    var patience = Math.round(1 + (1 - ego) * 3 + Math.max(0, rel) * 2 + biz * (ask <= M ? 1 : 0));
    var relD = -(0.5 + ego * 3.5) * (gap > 0.25 ? 1.6 : 1) * (tries > 2 ? 1.4 : 1);
    if (ask <= M * 0.985) return { kind: 'agree', amt: ask, relD: relD * 0.3, mood: 'deal', line: pickLine(st, g, 'agree') };
    if (tries > patience && ego > 0.55 && biz < 0.75) return { kind: 'pull', relD: relD * 2, mood: 'angry', line: pickLine(st, g, 'pull') };
    var room = M - offer.amt;
    if (room > MIN_SAL * 0.3) {
      var step = room * (0.45 + risk * 0.25 - ego * 0.15);
      return { kind: 'meet', amt: round50(offer.amt + Math.max(250, step)), relD: relD, mood: ego > 0.6 ? 'annoyed' : 'open', line: pickLine(st, g, 'meet') };
    }
    return { kind: 'firm', relD: relD, mood: ego > 0.6 ? 'annoyed' : 'firm', line: pickLine(st, g, 'firm') };
  }
  var GM_LINES = {
    agree: { hiEgo: ['"Fine. You\'ve earned it. Don\'t make me regret it."'], loEgo: ['"That works for us. Welcome to the next chapter."', '"Fair enough. Let\'s get it done."'] },
    meet: { hiEgo: ['"I\'ll move a little. Don\'t mistake that for weakness."', '"This is generous. Remember that."'], loEgo: ['"Let\'s meet somewhere in the middle."', '"We can do a bit better. Here\'s where we land."'] },
    firm: { hiEgo: ['"That number is an insult. The offer stands."', '"We\'ve made our offer. Take it or don\'t."'], loEgo: ['"We hear you, but that\'s as far as we can go right now."', '"I understand. The numbers just don\'t work above this."'] },
    pull: { hiEgo: ['"We\'re done talking. Good luck out there."', '"I\'ve had enough of this. The offer is off the table."'], loEgo: ['"We\'ll step back for now."'] }
  };
  function pickLine(st, g, kind) { var L = GM_LINES[kind][g.ego >= 55 ? 'hiEgo' : 'loEgo']; return L[ri(st, 0, L.length - 1)]; }

  // the trade request: the GM's ego and business decide how he takes it
  // v28.1: you have to finish a full season with your current team before you can ask out
  function seasonsWithTeam(st) {
    var p = st.player, ss = (p.career && p.career.seasons) || [], n = 0;
    for (var i = ss.length - 1; i >= 0; i--) { var e = ss[i]; if (e.season >= st.season) continue; if (e.teamId !== p.teamId) break; n++; }
    return n;
  }
  function tradeLocked(st) { return seasonsWithTeam(st) < 1; }
  function requestTrade(st) {
    var p = st.player, t = H.myTeam(st), g = t.gm, F = fo(st);
    if (p.tradeReq && p.tradeReq.s === st.season) return { ok: false, why: 'You already asked.' };
    if (tradeLocked(st)) return { ok: false, why: 'Play a full season with the ' + t.name + ' before you ask for a trade.' };
    var ego = a100(g.ego), biz = a100(g.biz), rel = relV(st, 'gm');
    relAdj(st, 'gm', -(8 + ego * 16), 'Requested a trade'); loyMe(st, -12, 'Asked for a trade');
    var honor = biz * 0.5 + ego * 0.35 + (rel < 0 ? 0.25 : 0) - (1 - biz) * 0.25 + 0.15;
    var line = ego >= 0.6 ? (biz >= 0.5 ? '"If that\'s how you feel, we\'ll find you a new home. On our terms."' : '"After everything we did for you? Fine. We\'ll see who wants you."')
      : biz >= 0.6 ? '"We\'ll listen to offers. We won\'t give you away."' : '"We want you here. Let\'s talk before anybody does anything rash."';
    p.tradeReq = { s: st.season, tid: t.id, honor: honor >= 0.5 ? 1 : 0, line: line };
    logMove(st, 'req', p.name + ' asks the ' + t.name + ' for a trade', [t.id], { pid: 'me' });
    H.addNews(st, 'TRADE REQUEST: ' + p.name + ' wants out of ' + t.city);
    return { ok: true, honor: !!p.tradeReq.honor, line: line, when: st.phase === 'offseason' ? 'this offseason' : 'this summer' };
  }

  // ------------------------------------------------------------------ v117: loyalty (loyalty.js has the rules)
  // your own loyalty moves with what you do. st.player.loyLog keeps the last few reasons
  function loyMe(st, d, why) {
    var p = st.player; if (st.commish || !d) return;
    var v = LY().of(p), real = LY().move(p, d) - v;
    if (real) { p.loyLog = [{ s: st.season, d: real, why: why }].concat(p.loyLog || []).slice(0, 6); }
  }
  // league players who want out: too much losing, a broken relationship, a buried role, or a veteran still without a ring.
  // At most one a team and ASK_MAX a window. A request stands until he is moved, signs again, or things get better.
  var ASK_MAX = 4;
  var ASK_WHY = { lose: 'He is tired of losing', gm: 'He and the front office are done with each other', coach: 'He and the coach no longer see eye to eye', role: 'He wants a bigger role', ring: 'He wants a real shot at a ring' };
  function askOuts(st) {
    var S = curS(st), list = [], n = st.league.teams.length;
    st.league.teams.forEach(function (t) {
      var C = ctx(st, t), best = null;
      t.roster.forEach(function (p) {
        if (p.req) {   // still waiting: a season later, a team that turned it around wins him back
          if (p.req.s < st.season && (C.rank <= n * 0.35 || p.req.s < st.season - 1)) {
            delete p.req;
            if (p.ovr >= 82) H.addNews(st, 'STAYING PUT: ' + p.name + ' takes back his trade request and recommits to the ' + t.name);
          }
          return;
        }
        if (!p.ct || p.ct.end < S || (p.yrs || 0) < 1 || p.asked === st.season || H.legendChase(p)) return;
        var F = fitOf(st, C, p); if (p.ovr < 72 || F.slot > 9) return;
        var c = tieTo(st, p, t); c.rank = C.rank; c.n = n; c.q = clamp((p.ovr - 78) / 12, 0, 1); c.buried = p.ovr >= 75 && F.slot > 5; c.age = p.age; c.first = p.ct.rookie;
        var w = LY().wantOut(p, c), x = w.x * R(st);
        if (chance(st, w.x) && (!best || x > best.x)) best = { p: p, t: t, x: x, why: w.why };
      });
      if (best) list.push(best);
    });
    list.sort(function (a, b) { return b.x - a.x; }).slice(0, ASK_MAX).forEach(function (a) {
      var p = a.p, t = a.t;
      p.req = { s: st.season, why: a.why }; p.asked = st.season;
      p.gr = clamp((p.gr || 0) - (6 + a100(t.gm.ego) * 12), -100, 100);
      LY().move(p, -3);
      logMove(st, 'req', p.name + ' asks the ' + t.name + ' for a trade. ' + ASK_WHY[a.why], [t.id], { pid: p.id });
      H.addNews(st, 'TRADE REQUEST: ' + p.name + ' wants out of ' + t.city + '. ' + ASK_WHY[a.why]);
    });
    return list.length;
  }
  // for the screens: how loyal he is and what it means right now. Yours included (id 'me')
  function loyaltyView(st, id) {
    var me = id === 'me', p = me ? { isMe: true, id: 'me' } : H.findAny(st, id); if (!p || (!me && !p.attrs) || (me && st.commish)) return null;
    var w = who(st, p), v = LY().of(w), t = me ? H.myTeam(st) : st.league.teams.filter(function (x) { return x.roster.indexOf(p) >= 0; })[0] || null;
    var share = t ? stayShare(st, p, t) : 0, pc = Math.round(Math.abs(share) * 100), c = ctOf(st, p), home = null, line;
    st.league.teams.forEach(function (x) { if (LY().home(w, x.id) === 2) (home = home || []).push(x); });
    if (me) line = v >= 68 ? 'The city trusts you. A GM who cares about his people pays you a little more and is slower to trade you.' : v < 46 ? 'Teams wonder how long you will stay, and offers from new teams come in a little lower.' : 'Nobody is sure yet whether you are here for good.';
    else if (p.req) line = 'He has asked for a trade. ' + ASK_WHY[p.req.why] + '.';
    else if (!t) line = v >= 68 ? 'Once he picks a team, he means it.' : v < 46 ? 'Goes where the best offer is.' : 'Open to anybody with a fair offer.';
    else if (share >= 0.04) line = 'Would take about ' + pc + '% less to stay with the ' + t.name + '.';
    else if (v >= 60) line = (t.fo.miss || 0) >= 2 || (p.gr || 0) < -15 ? 'A loyal man, but the ' + t.name + ' are testing him.' : 'Gives the ' + t.name + ' the first word on his next deal.';
    else if (v >= 46) line = 'Will stay with the ' + t.name + ' if the offer is fair.';
    else line = 'Goes where the best offer is.' + (v < 34 ? ' Staying would cost the ' + t.name + ' extra.' : '');
    var wants = me ? [] : WN().top(wantsOf(st, p), 2).map(function (k) { return WN().WORD[k]; });   // v161
    return { v: v, word: LY().word(v), line: line, wants: wants, idol: !me && CO() && CO().favOf ? CO().favOf(st, p.col) : null, cut: c && c.cut && yearsLeft(st, c) > 0 ? c.cut : null, share: share, req: !!p.req, disc: c && c.disc && yearsLeft(st, c) > 0 ? c.disc : null, home: home, about: LY().ABOUT, log: me ? st.player.loyLog || [] : [] };
  }

  // ------------------------------------------------------------------ OFFSEASON
  // stages: resign -> fa (days 1..5) -> done. openOffseason runs the league's season-end work once.
  function openOffseason(st) {
    ensure(st);
    var F = fo(st), S = st.season;
    if (F.off && F.off.s === S) return F.off;
    F.off = { s: S, stage: 'resign', day: 0, offers: {}, talk: {}, signed: [], fromTeam: st.player.teamId };
    F.pool = st.commish ? F.pool.slice() : [];   // v66: a commissioner league keeps its free agents on the market (see finishOffseason)
    F.ext = null;
    F.snap = { s: S, pay: {}, order: H.standings(st).map(function (r) { return r.team.id; }) };
    st.league.teams.forEach(function (t) { F.snap.pay[t.id] = payroll(st, t, S); });
    seasonReview(st);
    // age, develop, retire (sim.js), and one more season in the league for everybody still in it
    H.ageLeague(st);
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { p.exp = (p.exp || 0) + 1; }); });
    delete F.px;   // v161: this summer's prices, from the players as they are now
    bump();
    options(st);
    egoWaivers(st);
    // contracts that just ended: each GM decides who to bring back
    st.league.teams.forEach(function (t) {
      var expiring = t.roster.filter(function (p) { return !p.ct || p.ct.end < S + 1; });
      expiring.forEach(function (p) { reSignLeague(st, t, p); });
    });
    // your deal
    var c = st.player.contract;
    if (!st.commish && (!c || c.end < S + 1)) myResignStart(st); else F.off.mine = { under: 1 };
    draft(st);
    askOuts(st);
    tradeWindow(st, { max: 6 });
    if (!(F.off.offers.me && F.off.offers.me.length && F.off.offers.me[0].own && F.off.stage === 'resign')) startFA(st);   // free agency opens unless you are in talks with your own team
    bump();
    return F.off;
  }
  // GM reputations, GM hot seats, and how your two relationships end the year
  function seasonReview(st) {
    var F = fo(st), S = st.season, champ = st.playoff && st.playoff.bracket && st.playoff.bracket.champion;
    var fin = st.playoff && st.playoff.bracket && st.playoff.bracket.final, seeds = (st.playoff && st.playoff.seeds) || [];
    var table = H.standings(st), rankOf = {}; table.forEach(function (r, i) { rankOf[r.team.id] = i + 1; });
    st.league.teams.forEach(function (t) {
      var g = t.gm, rec = g.rec, d = 0;
      rec.seasons++;
      if (champ === t.id) { rec.titles++; d += 7; }
      else if (fin && (fin.a === t.id || fin.b === t.id)) { rec.finals++; d += 3; }
      if (seeds.indexOf(t.id) >= 0) { rec.playoffs++; d += 1.5; }
      var rk = rankOf[t.id] || 15, pay = F.snap.pay[t.id] || 0;
      if (rk >= 21) d -= 1.5;
      if (rk >= 21 && pay > CAP) { d -= 2; rec.poor++; }
      if (rk <= 8 && pay < CAP - 15000) d += 1.5;   // winning on a budget
      g.rep = clamp(Math.round(g.rep + d), 0, 100);
      t.fo.miss = seeds.indexOf(t.id) >= 0 ? 0 : (t.fo.miss || 0) + 1;
      t.fo.bill = pay > APRON2 ? Math.min(4, (t.fo.bill || 0) + 1) : Math.max(0, (t.fo.bill || 0) - 1);
    });
    // trades from a year ago, judged with today's ratings
    (F.trades || []).forEach(function (x) {
      if (x.s !== S - 1 && !(x.s === S && x.ph === 'season')) return;
      // v164: by what they are and what they are turning into, and by the picks that went along
      var sum = function (l, pk) { return l.reduce(function (s, pid) { var q = pid === 'me' ? (st.commish ? null : { isMe: true, id: 'me' }) : H.findAny(st, pid); return s + (q && (q.isMe || q.attrs) ? road(st, null, q, 3).reduce(function (a, o) { return a + talent(o) / 3; }, 0) : 0); }, (pk || 0) / 3); };
      [['a', 'aGot', 'aGave', 'aPk', 'bPk'], ['b', 'bGot', 'bGave', 'bPk', 'aPk']].forEach(function (k) {
        var t = H.team(st, x[k[0]]); if (!t) return;
        var got = sum(x[k[1]], x[k[4]]), gave = sum(x[k[2]], x[k[3]]), sc = clamp((got - gave) / 14000, -3, 3);
        t.gm.rec.tradeScore = Math.round((t.gm.rec.tradeScore + sc) * 10) / 10; t.gm.rep = clamp(Math.round(t.gm.rep + sc), 0, 100);
      });
      x.judged = 1;
    });
    F.trades = (F.trades || []).filter(function (x) { return !x.judged; });
    // the owner's patience
    st.league.teams.forEach(function (t) {
      var g = t.gm, ten = S - g.hired + 1;
      if (ten >= 3 && t.fo.miss >= 2 && (g.rep <= 32 || (t.fo.miss >= 4 && g.rep <= 45))) {
        var old = g; t.gm = makeGM(st, S + 1);
        logMove(st, 'fire', 'The ' + t.name + ' fire GM ' + old.name + ' and hire ' + t.gm.name, [t.id]);
        H.addNews(st, 'FRONT OFFICE: The ' + t.name + ' fire general manager ' + old.name + ' after ' + ten + ' seasons. ' + t.gm.name + ' (' + gmType(t.gm).name + ') takes over');
        if (t.id === st.player.teamId) F.notice.push({ kind: 'newgm', tid: t.id, old: old.name, gm: t.gm.name });
        t.roster.forEach(function (p) { p.gr = clamp(Math.round(p.gr * 0.3), -20, 20); });
      }
    });
    // you: the GM weighs production against pay; both relationships remember the season
    var me = { isMe: true, id: 'me' }, t0 = H.myTeam(st), c = st.player.contract;
    if (t0 && c && c.amt) {
      var val = marketValue(st, me, 1), ratio = val / c.amt;
      relAdj(st, 'gm', ratio >= 1.4 ? 7 : ratio >= 1.1 ? 4 : ratio >= 0.85 ? 1 : ratio >= 0.65 ? -3 : -6, ratio >= 1.1 ? 'Outplayed his contract' : ratio < 0.65 ? 'Not worth the money' : null);
      if (champ === t0.id) { relAdj(st, 'gm', 8, 'Won a title'); relAdj(st, 'coach', 6, 'Won a title'); }
      else if (seeds.indexOf(t0.id) >= 0) relAdj(st, 'gm', 2, 'Made the playoffs');
      relAdj(st, 'gm', 1 + (1 - a100(t0.gm.biz)) * 2, 'Another season with the team', true);
      loyMe(st, yrsWith(st, me) >= 5 ? 3 : 2, 'Another season with the ' + t0.name);
      if (champ === t0.id) loyMe(st, 3, 'Won a title together');
      var aw = (st.awards || []);
      if (aw.indexOf('All-Star') >= 0 || aw.indexOf('MVP') >= 0) relAdj(st, 'gm', 3, aw.indexOf('MVP') >= 0 ? 'MVP season' : 'All-Star season');
    }
    // league players: production against pay, felt more by proud GMs
    st.league.teams.forEach(function (t) {
      var ego = a100(t.gm.ego);
      t.roster.forEach(function (p) {
        if (!p.ct || !p.ct.amt) return;
        var r = ovrValue(H.eyeOvr(p)) / p.ct.amt;
        p.gr = clamp(Math.round((p.gr || 0) + (r >= 1.2 ? 3 : r <= 0.7 ? -3 * (0.5 + ego) : 0.5)), -100, 100);
        LY().year(p, { s: S, yrs: p.yrs || 0, champ: champ === t.id, miss: t.fo.miss || 0 });   // v117
      });
    });
  }
  // player options (the player opts out if the market pays more) and team options (the team declines a bad year)
  function options(st) {
    var S = st.season + 1;
    st.league.teams.forEach(function (t) {
      t.roster.slice().forEach(function (p) {
        var c = p.ct; if (!c || !c.opt || c.end !== S) return;
        if (c.opt === 'P' && marketValue(st, p, 3) > c.amt * (1.12 + stayShare(st, p, t) * 1.2)) { c.end = S - 1; logMove(st, 'opt', p.name + ' opts out of his deal with the ' + t.name, [t.id], { pid: p.id }); }
        else if (c.opt === 'T' && worth(st, t, p, { yrs: 1, own: true }).W < c.amt * 0.8) { c.end = S - 1; logMove(st, 'opt', 'The ' + t.name + ' decline their option on ' + p.name, [t.id], { pid: p.id }); }
        delete c.opt;
      });
    });
    var c = st.player.contract;
    if (c && c.opt === 'T' && c.end === S) {
      var t = H.myTeam(st), w = worth(st, t, { isMe: true, id: 'me' }, { yrs: 1 });
      if (w.W < c.amt * 0.8) { c.end = S - 1; fo(st).notice.push({ kind: 'teamopt', tid: t.id }); H.addNews(st, 'The ' + t.name + ' decline their option on ' + st.player.name + '. He is a free agent'); }
      delete c.opt;
    }
  }
  // a proud GM with no use for a player he can't stand may simply cut him
  function egoWaivers(st) {
    st.league.teams.forEach(function (t) {
      var g = t.gm; if (g.ego < 70 || g.biz > 65) return;
      t.roster.slice().forEach(function (p) {
        if ((p.gr || 0) > -60 || !p.ct || p.ct.end < st.season + 1) return;
        var w = worth(st, t, p, { yrs: 1, own: true });
        if (w.slot <= 5) return;   // even he knows not to cut a starter
        if (chance(st, 0.5 + a100(g.ego) * 0.3 - a100(g.biz) * 0.4)) waive(st, t, p, 'the GM wanted him gone');
      });
    });
  }
  // re-signing a league player before free agency: an offer, counters, ego, and sometimes a player who walks
  function reSignLeague(st, t, p) {
    var g = t.gm, S = st.season;
    removeFromTeam(st, t, p);
    p._from = t.id;
    var yrs = gmYears(st, t, p), w = worth(st, t, p, { yrs: yrs, own: true, newDeal: true });
    var ask = playerAsk(st, p, yrs), legend = H.legendChase(p);
    var want = w.W >= MIN_SAL * 1.2 && (w.slot <= ROSTER_MAX - 1) && !((p.gr || 0) <= -55 && g.ego >= 60 && w.slot > 2);
    if (legend) want = true;   // one last ride with the team
    var shop = want && !legend && p.ovr >= 70 && chance(st, clamp(LY().tests(p, tieTo(st, p, t)) + restless(st, t, p, w.slot), 0, 0.95));   // v117: his team's offer has to wait for the others
    if (!want) { fo(st).pool.push(p); if (p.ovr >= 78) H.addNews(st, 'FREE AGENCY: The ' + t.name + ' let ' + p.name + ' walk'); return; }
    var share = stayShare(st, p, t);   // v117: a cold GM knows a loyal man will take less, and starts there
    var less = cutShare(st, p, t);   // v161: a contender's GM asks him to help keep the team together
    var offer = { tid: t.id, amt: round50(Math.max(MIN_SAL, w.W * (0.92 - a100(g.ego) * 0.05) * (1 - Math.max(0, share) * a100(g.biz) * 0.5) * (1 - less * 0.8))), yrs: yrs }, tries = 0, giveIn = false;
    while (tries < 5 && !shop) {
      var u = offerUtility(st, p, offer);
      // he takes it if it is close to his ask, or if his market will not do better and he likes it here
      // (v117: loyalty is part of u. yes: would he take it if staying meant nothing special to him?)
      var bar = ask * (0.97 - (p.gr || 0) / 1000), flr = playerFloor(st, p, 3), yes = function (x) { return x >= bar || (x >= flr && (p.gr || 0) >= 25); };
      if (giveIn || yes(u)) {
        var ct = setContract(st, p, t.id, offer.amt, offer.yrs), cut = offer.amt * share;
        addToTeam(st, t, p);
        if (share >= 0.04 && !yes(u - cut)) {   // the hometown discount
          ct.disc = Math.round(share * 100); LY().move(p, 1);
          if (p.ovr >= 78) H.addNews(st, 'HOMETOWN DISCOUNT: ' + p.name + ' gives the ' + t.name + ' about ' + fmtM(round50(cut)) + ' a year to stay');
        }
        else if (less >= 0.05 && offer.amt < ask * 0.95) payCut(st, t, p, ct, Math.min(less, 1 - offer.amt / ask), ask);
        p.gr = clamp((p.gr || 0) + 4, -100, 100);
        logMove(st, 'resign', 'The ' + t.name + ' re-sign ' + p.name + ': ' + ctText(offer.amt, offer.yrs), [t.id], { pid: p.id, amt: offer.amt });
        if (offer.amt >= 25000) H.addNews(st, 'RE-SIGNED: ' + p.name + ' stays with the ' + t.name + ' (' + ctText(offer.amt, offer.yrs) + ')');
        repForSigning(st, t, p, offer.amt);
        fo(st).off.signed.push(p.id);   // nobody trades a man the summer he signs
        return;
      }
      if (++tries > 4) break;
      p.gr = clamp((p.gr || 0) - (1.5 + a100(g.ego) * 5), -100, 100);
      var res = gmAnswer(st, t, ask, offer, { tries: tries, M: w.M, W: w.W, rel: p.gr });
      if (res.kind === 'agree') { offer.amt = ask; continue; }
      if (res.kind === 'meet') { offer.amt = res.amt; continue; }
      if (res.kind === 'pull') {
        if (u >= flr * 0.92 && chance(st, LY().lean(p) * 1.5)) { giveIn = true; continue; }   // v117: a loyal man does not let it end like this. He takes what is on the table
        if (p.ovr >= 76) H.addNews(st, 'FALLOUT: Talks between ' + p.name + ' and the ' + t.name + ' blow up. ' + g.name + ' pulls the offer');
        logMove(st, 'talks', g.name + ' (' + t.name + ') pulls his offer to ' + p.name + ' after ' + tries + ' rejections', [t.id], { pid: p.id });
        p._shun = {}; p._shun[t.id] = 1;
        fo(st).pool.push(p);
        return;
      }
      break;
    }
    if (shop) p._shop = 1;
    p._offer = { tid: t.id, amt: offer.amt, yrs: offer.yrs, own: 1 };   // his old team keeps its offer into free agency
    fo(st).pool.push(p);
  }
  function payCut(st, t, p, ct, part, ask) {
    ct.cut = Math.round(part * 100);
    if (p.ovr >= 78 && part >= 0.05) H.addNews(st, 'PAY CUT: ' + p.name + ' takes about ' + fmtM(round50(part * ask)) + ' a year less to chase a title with the ' + t.name);
  }
  // v161: the reasons besides loyalty to hear what other teams have to say: he wants to win and this team doesn't, he wants minutes and
  // sits behind people, he wants a big city and plays in a small one
  function restless(st, t, p, slot) {
    var w = wantsOf(st, p), C = ctx(st, t), n = st.league.teams.length;
    return ownTeam(st, p, { slot: slot }, w) * 4 + Math.max(0, w.win - 0.55) * (C.rank > n * 0.6 ? 1.3 : 0) + Math.max(0, w.mins - 0.55) * (slot > 5 && p.ovr >= 74 ? 1.5 : 0) + Math.max(0, w.fun - 0.6) * (t.fo.market === 'small' ? 0.9 : 0);
  }
  function repForSigning(st, t, p, amt) {
    var r = amt / Math.max(MIN_SAL, ovrValue(ovrOf(st, p)));
    if (amt >= 10000 && r >= 1.35) { t.gm.rec.overpays++; t.gm.rep = clamp(t.gm.rep - 1, 0, 100); }
    else if (amt >= 6000 && r <= 0.78) { t.gm.rec.bargains++; t.gm.rep = clamp(t.gm.rep + 1, 0, 100); }
  }

  // your expiring deal: your team talks to you first (or tells you it's over)
  function myResignStart(st) {
    var F = fo(st), t = H.myTeam(st), me = { isMe: true, id: 'me' }, g = t.gm;
    var yrs = gmYears(st, t, me), w = worth(st, t, me, { yrs: yrs, newDeal: true, payBase: payroll(st, t) - salOf(st, me) });
    var rel = relV(st, 'gm'), want = w.W >= MIN_SAL * 1.2 && !(rel <= -45 && g.ego >= 60) && !(rel <= -70);
    F.off.mine = { fa: 1, ask: playerAsk(st, me, yrs) };
    if (!want) {
      F.off.mine.cut = rel <= -45 ? 'rel' : 'value';
      F.off.stage = 'fa';
      F.off.offers.me = [];
      return;
    }
    var amt = round50(clamp(w.W * (0.9 - a100(g.ego) * 0.05 + (rel > 30 ? 0.04 : 0)), MIN_SAL, maxFor(expOf(st, me))));
    F.off.offers.me = [{ tid: t.id, amt: amt, yrs: yrs, day: 0, own: 1, W: round50(w.W), M: round50(w.M), n: 0 }];
  }
  function startFA(st) {
    var F = fo(st);
    if (F.off.stage === 'fa' && F.off.day >= 1) return;
    F.off.stage = 'fa'; F.off.day = 1;
    // your old team keeps its offer on the table into free agency
    F.pool.forEach(function (p) { if (p._offer) { addOffer(st, p, p._offer); delete p._offer; } });
    var mo = F.off.offers.me;
    if (mo) mo.forEach(function (o) { if (o.tid === F.off.fromTeam) o.own = 1; });
    gmBids(st);
  }
  function offersFor(st, pid) { var O = fo(st).off.offers; return O[pid] || (O[pid] = []); }
  function addOffer(st, p, o) {
    var list = offersFor(st, isMe(p) ? 'me' : p.id), prev = null;
    list.forEach(function (x) { if (x.tid === o.tid) prev = x; });
    if (prev) { if (o.amt > prev.amt) { prev.prev = prev.amt; prev.raised = fo(st).off.day; } prev.amt = o.amt; prev.yrs = o.yrs; if (o.opt !== undefined) prev.opt = o.opt; return prev; }
    o.day = fo(st).off.day; list.push(o); return o;
  }
  // a GM who walks away does not come back; your board remembers why the offer went away
  function dropOffer(st, pid, tid, why) {
    var off = fo(st).off, O = off.offers;
    if (O[pid]) O[pid] = O[pid].filter(function (x) { return x.tid !== tid; });
    off.walked = off.walked || {}; (off.walked[pid] = off.walked[pid] || {})[tid] = 1;
    if (pid === 'me' && why) { off.gone = off.gone || []; off.gone.unshift({ tid: tid, why: why, day: off.day }); if (off.gone.length > 8) off.gone.length = 8; }
  }
  function poolPlayers(st) {
    var F = fo(st), list = F.pool.slice();
    if (F.off && F.off.mine && F.off.mine.fa && !F.off.mine.signed) list.push({ isMe: true, id: 'me' });
    return list;
  }
  // a team's open offers add up; it must be able to afford them all
  function committed(st, t) {
    var O = fo(st).off.offers, s = 0, n = 0;
    for (var pid in O) O[pid].forEach(function (x) { if (x.tid === t.id) { s += x.amt; n++; } });
    return { amt: s, n: n };
  }
  // one free-agency day for every GM: answer the market on his targets, then look for new ones
  function gmBids(st) {
    var F = fo(st), day = F.off.day, pool = poolPlayers(st);
    if (!pool.length) return;
    shuffle(st, st.league.teams.slice()).forEach(function (t) {
      var g = t.gm, risk = a100(g.risk), ego = a100(g.ego);
      // 1. offers already out: outbid? raise, rework the years, or walk away
      pool.forEach(function (p) {
        var pid = isMe(p) ? 'me' : p.id, list = offersFor(st, pid), mine = null;
        list.forEach(function (x) { if (x.tid === t.id) mine = x; });
        if (!mine) return;
        var best = null, bu = -1, mu = offerUtility(st, p, mine);
        list.forEach(function (x) { if (x.tid === t.id) return; var u = offerUtility(st, p, x); if (u > bu) { bu = u; best = x; } });
        var legal = canSignFA(st, t, 0, { waived: p._waived === st.season });
        if (!legal.ok && !(mine.own && legal.why === 'roster full')) { dropOffer(st, pid, t.id, legal.why === 'roster full' ? 'filled their roster' : 'no longer fit it under the rules (' + legal.why + ')'); return; }
        if (!best || mu >= bu) return;
        var w = worth(st, t, p, { yrs: mine.yrs, own: mine.own, newDeal: true });
        var need = bu / Math.max(0.5, mu / mine.amt);   // the salary that would top the best rival
        var target = round50(need * (1.02 + risk * 0.05));
        var legalT = canSignFA(st, t, target, { waived: p._waived === st.season });
        if (!mine.own && !legalT.ok) { dropOffer(st, pid, t.id, 'could not go higher under the rules (' + legalT.why + ')'); return; }
        var cap = w.M * (risk < 0.35 && target > w.W * 1.06 ? 0.97 : 1);   // a cautious GM walks earlier
        if (target <= cap) {
          var yrs = mine.yrs;
          if (ageOf(st, p) >= 30 && risk > 0.5 && yrs < 4 && chance(st, 0.5)) yrs++;   // security instead of cash
          addOffer(st, p, { tid: t.id, amt: target, yrs: yrs });
          if (pid === 'me' || ovrOf(st, p) >= 78) mine.why = 'raised to beat ' + tn(st, best.tid);
        } else if (risk > 0.6 && w.essential && !mine.opt && chance(st, 0.35)) {
          addOffer(st, p, { tid: t.id, amt: round50(cap), yrs: Math.min(5, mine.yrs + 1), opt: 'P' });   // a creative last push
          mine.why = 'added a player option';
        } else if (mine.amt < cap * 0.97 && !mine.final) {
          addOffer(st, p, { tid: t.id, amt: round50(cap), yrs: mine.yrs });   // up to their limit, once
          mine.final = 1; mine.why = 'best and final offer';
        } else if (chance(st, 0.3 + (1 - risk) * 0.25 - (w.essential ? 0.2 : 0))) {
          dropOffer(st, pid, t.id, 'walked away when the bidding passed what they think you are worth');
        } else { mine.final = 1; mine.why = mine.why || 'best and final offer'; }   // leave it on the table and hope
      });
      // 2. new targets
      var C = ctx(st, t), cm = committed(st, t), spots = ROSTER_MAX - rosterN(st, t) - cm.n;
      if (spots <= 0) return;
      var room = budgetOf(st, t) - C.pay - cm.amt;
      var cands = [];
      pool.forEach(function (p) {
        var pid = isMe(p) ? 'me' : p.id, list = offersFor(st, pid);
        if (list.some(function (x) { return x.tid === t.id; })) return;
        if (isMe(p) ? (F.off.shun && F.off.shun[t.id]) : (p._shun && p._shun[t.id])) return;
        if (F.off.walked && F.off.walked[pid] && F.off.walked[pid][t.id]) return;
        var yrs = gmYears(st, t, p), w = worth(st, t, p, { yrs: yrs, newDeal: true, payBase: C.pay + cm.amt });
        if (w.W < MIN_SAL) return;
        var ask = isMe(p) ? (F.off.mine.ask || playerAsk(st, p, yrs)) : playerAsk(st, p, yrs);
        var score = (w.W - Math.min(ask, w.M)) / 1000 + (w.slot <= 5 ? 6 : w.slot <= 8 ? 2 : 0) + (w.why.length && /hole/.test(w.why[0]) ? 4 : 0) + gmNoise(g, p) * 2;
        cands.push({ p: p, w: w, yrs: yrs, ask: ask, score: score });
      });
      cands.sort(function (a, b) { return b.score - a.score; });
      var tries = Math.min(cands.length, Math.max(1, Math.min(spots + 1, 3 + (day === 1 ? 2 : 0))));
      for (var i = 0, made = 0; i < cands.length && made < tries; i++) {
        var c = cands[i], p = c.p, pid = isMe(p) ? 'me' : p.id;
        if (c.w.slot > 10 && rosterN(st, t) + committed(st, t).n >= ROSTER_MIN && day < FA_DAYS) continue;   // fringe guys can wait
        // opening number: personality shows here
        var start = 0.9 - ego * 0.05;
        if (risk > 0.65) start = c.w.slot <= 2 && chance(st, 0.4) ? 0.8 : chance(st, 0.35) ? 1.04 : start;   // lowball a star or win a role player outright
        if (risk < 0.35) start = 0.93;
        var less = cutShare(st, p, t);   // v161
        var amt = round50(clamp(c.w.W * start * (1 - less * 0.7), MIN_SAL, c.w.M));
        if (amt < c.ask * 0.72 && c.w.M >= c.ask) amt = round50(Math.min(c.w.M, c.ask * 0.85));
        var leg = canSignFA(st, t, amt, { waived: p._waived === st.season });
        if (!leg.ok) {
          if (/20M/.test(leg.why) && c.w.M >= OVERCAP_FA && ovrOf(st, p) >= 74) amt = OVERCAP_FA;   // the most an over-cap team can offer
          else if (/minimum/.test(leg.why) && c.w.W < MIN_SAL * 3) amt = MIN_SAL;
          else continue;
          if (!canSignFA(st, t, amt, { waived: p._waived === st.season }).ok) continue;
        }
        // v117: an owner stretches for a man who can really be had. v161: the budget has the aprons in it, so it is not stretched far
        if (amt > room + (c.w.essential ? 6000 : 1500) + (p._shop && c.w.essential ? 6000 : 0) && amt > MIN_SAL * 2) continue;
        var opt = null;
        if (risk < 0.3 && ageOf(st, p) >= 31 && c.yrs >= 2) opt = 'T';
        addOffer(st, p, { tid: t.id, amt: amt, yrs: c.yrs, opt: opt, why: c.w.why[0] || null });
        room -= amt; made++;
      }
    });
  }
  // free agents decide (best players first). Not always the most money.
  function playersDecide(st) {
    var F = fo(st), day = F.off.day, last = day >= FA_DAYS;
    var list = F.pool.slice().sort(function (a, b) { return H.eyeOvr(b) - H.eyeOvr(a); });
    list.forEach(function (p) {
      var offs = offersFor(st, p.id); if (!offs.length) return;
      var ask = playerAsk(st, p, 3), floor = playerFloor(st, p, day), best = null, bu = -1;
      offs.forEach(function (o) {
        var t = H.team(st, o.tid), leg = canSignFA(st, t, o.amt, { waived: p._waived === st.season });
        // his old team keeps a spot for him; for one of its best eight it makes one (v117: a star used to be left without a team because two rookies had filled the bench)
        if (!leg.ok && !(o.own && (rosterN(st, t) < ROSTER_MAX + 1 || leg.why === 'roster full' && fitOf(st, ctx(st, t), p).slot <= 8))) return;
        var u = offerUtility(st, p, o);
        if (u > bu) { bu = u; best = o; }
      });
      if (!best) return;
      var go = bu >= ask * 0.97 || (bu >= floor && (day >= 3 || offs.length === 1 && day >= 2)) || last;
      if (go) signFA(st, p, best);
    });
  }
  var AUDIT = null;   // tests: FO.audit([]) collects every signing and trade with the payroll it left
  function audit(e) { if (AUDIT) AUDIT.push(e); }
  function signFA(st, p, o) {
    var F = fo(st), t = H.team(st, o.tid);
    audit({ k: 'fa', tid: t.id, amt: o.amt, own: !!(o.own || p._from === t.id), waived: p._waived === st.season, before: payroll(st, t), n: rosterN(st, t) });
    F.pool.splice(F.pool.indexOf(p), 1);
    delete F.off.offers[p.id];
    var back = p._from === t.id, top = null;
    if (back) (F.off.offers[p.id] || []).forEach(function (x) { if (x.tid !== t.id && (!top || x.amt > top.amt)) top = x; });
    var home = !back && LY().home(p, t.id) === 2, again = !back && p.exT && p.exT[t.id], idol = !back && idolPull(st, p, t) ? p.col.fav : null, beside = idol && withIdol(st, p, t);   // v117, v162
    if (!back) LY().leave(p, p._from, p.yrs);
    addToTeam(st, t, p);
    if (back) p.gr = clamp((p.gr || 0) - 2, -100, 100);
    var ct = setContract(st, p, t.id, o.amt, o.yrs, { opt: o.opt });
    if (back && top && top.amt >= o.amt * 1.04 && stayShare(st, p, t) >= 0.04) {   // he left money on the table
      ct.disc = Math.round((1 - o.amt / top.amt) * 100); LY().move(p, 1);
      if (p.ovr >= 78) H.addNews(st, 'HOMETOWN DISCOUNT: ' + p.name + ' turns down ' + fmtM(top.amt) + ' a year from the ' + tn(st, top.tid) + ' to stay with the ' + t.name);
    }
    else if (cutShare(st, p, t) >= 0.05 && o.amt < playerAsk(st, p, 3) * 0.93) payCut(st, t, p, ct, Math.min(cutShare(st, p, t), 1 - o.amt / playerAsk(st, p, 3)), playerAsk(st, p, 3));
    else if (p.ovr >= 78 && (home || again)) H.addNews(st, again ? 'REUNION: ' + p.name + ' returns to the ' + t.name + ', where he once spent ' + again + ' seasons' : 'COMING HOME: ' + p.name + ' signs with the ' + t.name + ', the team of his home state');
    else if (p.ovr >= 78 && idol) H.addNews(st, 'CHILDHOOD TEAM: ' + p.name + ' signs with the ' + t.name + (beside ? ' and joins his favorite player growing up, ' : ', the team of his favorite player growing up, ') + idol[1]);
    repForSigning(st, t, p, o.amt);
    var txt = back ? 'The ' + t.name + ' bring back ' + p.name + ': ' + ctText(o.amt, o.yrs) : p.name + ' signs with the ' + t.name + ': ' + ctText(o.amt, o.yrs) + (o.opt === 'P' ? ' (player option)' : o.opt === 'T' ? ' (team option)' : '');
    logMove(st, 'sign', txt, [t.id], { pid: p.id, amt: o.amt, from: back ? null : p._fromSaved || null });
    if (o.amt >= 20000 || p.ovr >= 80) H.addNews(st, 'FREE AGENCY: ' + txt);
    F.off.signed.push(p.id);
  }
  // the next free-agency day (the UI calls this when you wait a day)
  function nextDay(st) {
    var F = fo(st);
    if (!F.off || F.off.stage !== 'fa') return F.off;
    playersDecide(st);
    if (F.off.day >= FA_DAYS) { closeFA(st); return F.off; }
    F.off.day++;
    if (F.off.day === 3) tradeWindow(st, { max: 3 });
    gmBids(st);
    return F.off;
  }
  function closeFA(st) {
    var F = fo(st);
    if (F.off.stage === 'done') return;
    var mine = F.off.mine;
    if (mine && mine.fa && !mine.signed) forceMySigning(st);
    F.off.stage = 'done';
    F.pool.forEach(function (p) { delete p._offer; });
    lateMarket(st);
    fillRosters(st);
  }
  // v117: a real player never goes home without a team. When the money has dried up he takes a one-year deal: whatever the
  // rules still allow, wherever he likes it best among the teams that would play him
  function lateMarket(st) {
    var F = fo(st);
    F.pool.filter(function (p) { return p.ovr >= 74; }).sort(function (a, b) { return b.ovr - a.ovr; }).forEach(function (p) {
      var best = null, bu = -1, want = playerFloor(st, p, FA_DAYS);
      st.league.teams.forEach(function (t) {
        if (rosterN(st, t) > ROSTER_MAX || (p._shun && p._shun[t.id]) || fitOf(st, ctx(st, t), p).slot > 8) return;
        var amt = [want, OVERCAP_FA, MIN_SAL].map(round50).filter(function (a) { return a <= round50(want) && canSignFA(st, t, a, { waived: p._waived === st.season, extraSpot: true }).ok; })[0];
        if (!amt) return;
        var o = { tid: t.id, amt: amt, yrs: 1 }, u = offerUtility(st, p, o);
        if (u > bu) { bu = u; best = o; }
      });
      if (best) signFA(st, p, best);
    });
  }
  // roster minimums: the best leftovers on minimum deals, then (rarely) a call-up; roster maximums: waive the least useful
  // v168 (Shine: "players are retiring as soon as they get drafted"): nobody is cut the summer he is drafted, and a first-round pick gets two
  // seasons to show something. The 16th man goes instead, whoever he is
  function newPick(st, p) { var d = p.draft; return !!(d && d.pick && d.s != null && p.ct && p.ct.rookie && st.season - d.s < (d.pick <= DRAFT_N ? 2 : 1)); }
  function fillRosters(st) {
    var F = fo(st);
    st.league.teams.forEach(function (t) {
      var guard = 0;
      while (rosterN(st, t) < ROSTER_MIN && guard++ < 10) {
        var C = ctx(st, t), best = null, bw = -1;
        F.pool.forEach(function (p) {
          if (!canSignFA(st, t, MIN_SAL, { waived: p._waived === st.season }).ok) return;
          var w = worth(st, t, p, { yrs: 1, newDeal: true }).W; if (w > bw) { bw = w; best = p; }
        });
        if (best && best.ovr >= 52) { F.pool.splice(F.pool.indexOf(best), 1); addToTeam(st, t, best); setContract(st, best, t.id, MIN_SAL, 1); logMove(st, 'sign', best.name + ' signs a minimum deal with the ' + t.name, [t.id], { pid: best.id, amt: MIN_SAL }); continue; }
        var need = {}; H.POSITIONS.forEach(function (ps) { need[ps] = 0; }); C.list.forEach(function (x) { need[x.pos] = (need[x.pos] || 0) + 1; });
        var pos = H.POSITIONS.slice().sort(function (a, b) { return need[a] - need[b]; })[0];
        var r = H.genFringe(st, t, pos);
        r.exp = clamp(r.age - 21, 0, 10); if (CO()) { r.draft = { s: st.season - r.exp, pick: 0 }; r.undrafted = 1; r.col = CO().past(st, r); }   // v103: he came from somewhere too
        addToTeam(st, t, r); setContract(st, r, t.id, MIN_SAL, ri(st, 1, 2));
        logMove(st, 'sign', 'The ' + t.name + ' sign ' + r.name + ' (' + pos + ') to a minimum deal', [t.id], { pid: r.id, amt: MIN_SAL });
      }
      guard = 0;
      while (rosterN(st, t) > ROSTER_MAX && guard++ < 6) {
        var low = null, lv = 1e12, open = t.roster.filter(function (p) { return !newPick(st, p); });
        (open.length ? open : t.roster).forEach(function (p) {
          if (H.legendChase(p)) return;   // v161: his money is owed whether he stays or not, so the payroll has no say in who goes
          // v164: nor may it speak against him, as it did. Who goes is whoever brings the least over the next three seasons, and a young man is what he can become
          var v = road(st, t.gm, p, 3).reduce(function (s, o, k) { return s + Math.exp((o - 75) / TALENT_K) * Math.pow(0.85, k); }, 0);
          if (v < lv) { lv = v; low = p; }
        });
        if (!low) break;
        waive(st, t, low, 'roster crunch');
      }
    });
  }
  // nobody can start a season without a deal: the best offer left, or a minimum deal somewhere
  function forceMySigning(st) {
    var F = fo(st), offs = (F.off.offers.me || []).slice(), me = { isMe: true, id: 'me' };
    var best = null, bu = -1;
    offs.forEach(function (o) { var u = offerUtility(st, me, o); if (u > bu) { bu = u; best = o; } });
    if (!best) {
      var t = H.myTeam(st);
      if (rosterN(st, t) >= ROSTER_MAX + 1) t = st.league.teams.filter(function (x) { return rosterN(st, x) < ROSTER_MAX; })[0] || t;
      best = { tid: t.id, amt: MIN_SAL, yrs: 1 };
    }
    return mySign(st, best, true);
  }

  // ------------------------------------------------------------------ the draft
  // v102 (Shine): the draft lottery, with the NBA's current rules. 16 teams, 37 balls, and every one of the 16 picks is
  // drawn: the 3 worst records get 2 balls each (and can fall no further than 12th), the other 7 teams that missed the
  // play-in get 3, the 9 and 10 seeds get 2, the losers of the 7-8 play-in games get 1. A team's pick can't be #1 two
  // years in a row or top five three years in a row (the pick carries that with it when it is traded). It reads records
  // and seeds only, so it works for any season.
  var LOT = [{ k: 'worst', balls: 2, floor: 12, label: '3 worst records' }, { k: 'missed', balls: 3, label: 'Missed the play-in' },
    { k: 'nine', balls: 2, label: '9 and 10 seeds' }, { k: 'lost78', balls: 1, label: 'Lost the 7-8 game' }], LOT_WORST = 3;
  // the final table, as it stood when the season ended (ties are broken by rating, and the summer changes ratings)
  function finalTable(st) {
    var T = H.standings(st), sn = fo(st).snap; if (st.phase !== 'offseason' || !sn || sn.s !== st.season || !sn.order) return T;
    return T.sort(function (a, b) { return sn.order.indexOf(a.team.id) - sn.order.indexOf(b.team.id); });
  }
  // who is in it, worst record first. Before the play-in is played the 8 seeds stand in for the 7-8 losers.
  function lotteryField(st) {
    var table = finalTable(st), pf = st.playoff, pi = (pf && pf.pi) || {}, rows = [], worst = 0;
    var confs = {}; table.forEach(function (r) { var c = H.confOf(r.team.id); (confs[c] = confs[c] || []).push(r.team.id); });
    var grp = {};
    Object.keys(confs).forEach(function (c) {
      var ids = confs[c], g = pi[c] && pi[c].s78, lost = g && g.winner ? (g.winner === g.a ? g.b : g.a) : ids[7];
      var seeds = g ? pf.cseeds[c] : ids.slice(0, 10), n = pi[c] && pi[c].s910;
      grp[lost] = 3; grp[n ? n.a : ids[8]] = grp[n ? n.b : ids[9]] = 2;
      ids.forEach(function (id) { if (seeds.indexOf(id) < 0) grp[id] = 1; });
    });
    table.slice().reverse().forEach(function (r) {
      var id = r.team.id, g = grp[id]; if (g == null) return;
      if (g === 1 && worst < LOT_WORST) { g = 0; worst++; }
      rows.push({ id: id, g: g, w: r.w, l: r.l });
    });
    return rows;
  }
  // exact odds: P[g][k] = the chance one team of group g gets pick k+1, for a field with n[g] teams in each group
  var lotMemo = {};
  function lotteryOdds(n) {
    var key = n.join(); if (lotMemo[key]) return lotMemo[key];
    var N = n.reduce(function (a, b) { return a + b; }, 0), P = n.map(function () { return []; }), cur = {}; cur[key] = 1;
    for (var k = 1; k <= N; k++) {
      var next = {}; P.forEach(function (row) { row.push(0); });
      Object.keys(cur).forEach(function (s) {
        var left = s.split(',').map(Number), must = mustDraw(left[0], k), tot = 0;
        LOT.forEach(function (G, g) { if (!must || g === 0) tot += left[g] * G.balls; });
        LOT.forEach(function (G, g) {
          if (!left[g] || (must && g)) return;
          var pr = cur[s] * left[g] * G.balls / tot, to = left.slice(); to[g]--;
          P[g][k - 1] += pr / n[g]; next[to.join()] = (next[to.join()] || 0) + pr;
        });
      });
      cur = next;
    }
    return (lotMemo[key] = P);
  }
  // the floor: when the picks left down to 12 are only enough for the worst teams still waiting, they are next
  function mustDraw(worstLeft, pick) { return worstLeft > 0 && LOT[0].floor - pick + 1 <= worstLeft; }
  function fieldCounts(rows) { return LOT.map(function (G, g) { return rows.filter(function (r) { return r.g === g && !r.out; }).length; }); }
  function lotteryBans(st) {   // from the last two lotteries: who can't pick first, and who can't pick in the top five
    var L = (fo(st).lotHist || []).filter(function (h) { return h.s < st.season; }), a = L[L.length - 1], b = L[L.length - 2], S = st.season;
    a = a && a.s === S - 1 ? a : null; b = b && b.s === S - 2 ? b : null;
    return { one: a ? a.top[0] : null, five: a && b ? a.top.filter(function (id) { return b.top.indexOf(id) >= 0; }) : [] };
  }
  function drawLottery(st, rows) {
    var left = rows.filter(function (r) { return !r.out; }), out = [], ban = lotteryBans(st);
    for (var k = 1; left.length; k++) {
      var must = mustDraw(left.filter(function (r) { return r.g === 0; }).length, k);
      var can = left.filter(function (r) { return !(must && r.g) && !(k === 1 && r.id === ban.one) && !(k <= 5 && ban.five.indexOf(r.id) >= 0); });
      if (!can.length) can = left;
      var x = R(st) * can.reduce(function (s, r) { return s + LOT[r.g].balls; }, 0), i = 0;
      while (i < can.length - 1 && (x -= LOT[can[i].g].balls) >= 0) i++;
      can[i].pick = k; out.push(can[i]); left.splice(left.indexOf(can[i]), 1);
    }
    return out;
  }
  // The first round. A team above the second apron has no balls: its pick goes in behind the lottery, 10 spots back (or to
  // the end of the round). Everybody outside the lottery picks after it, worst record first.
  function draftOrder(st) {
    var F = fo(st), S = st.season, P = ensurePicks(st, S), snap = F.snap || { pay: {} };
    var field = lotteryField(st), ban = lotteryBans(st), tr = function (id) { return tierOf(snap.pay[id] || 0); };
    field.forEach(function (r, i) { r.seed = i + 1; if (tr(r.id) >= 2) r.out = 1; });
    var odds = lotteryOdds(fieldCounts(field)), drawn = drawLottery(st, field), inIt = {};
    drawn.forEach(function (r) { inIt[r.id] = 1; });
    var table = finalTable(st).reverse().map(function (r) { return r.team.id; });
    var base = field.map(function (r) { return r.id; }); base = base.concat(table.filter(function (id) { return base.indexOf(id) < 0; }));
    var rest = base.map(function (id, i) { var k = tr(id); return { id: id, key: k >= 3 ? 100 + i : k === 2 ? i + APRON2_DROP + 0.5 : i, tr: k }; })
      .filter(function (x) { return !inIt[x.id]; }).sort(function (a, b) { return a.key - b.key; });
    var order = drawn.map(function (r) { return { id: r.id, tr: 0 }; }).concat(rest)
      .map(function (x, i) { return { pick: i + 1, orig: x.id, owner: P[x.id] || x.id, moved: x.tr >= 2 ? (x.tr >= 3 ? 'end' : 10) : 0 }; });
    var pickOf = {}; order.forEach(function (o) { pickOf[o.orig] = o.pick; });
    F.lottery = { s: S, n: drawn.length, rows: field.map(function (r) {
      return { id: r.id, own: P[r.id] || r.id, g: r.g, seed: r.seed, w: r.w, l: r.l, pick: pickOf[r.id], balls: r.out ? 0 : LOT[r.g].balls, p1: r.out || r.id === ban.one || ban.five.indexOf(r.id) >= 0 ? 0 : round4(odds[r.g][0]), out: r.out || 0,
        no1: r.id === ban.one ? 1 : 0, no5: ban.five.indexOf(r.id) >= 0 ? 1 : 0 };
    }).sort(function (a, b) { return a.pick - b.pick; }) };
    F.lotHist = (F.lotHist || []).filter(function (h) { return h.s < S; }).slice(-2).concat({ s: S, top: drawn.slice(0, 5).map(function (r) { return r.id; }) });
    return order;
  }
  function round4(x) { return Math.round(x * 1e4) / 1e4; }
  function pct1(x) { return (Math.round(x * 1000) / 10).toFixed(1) + '%'; }
  function lotteryNews(st) {
    var L = fo(st).lottery, win = L.rows[0], own = win && H.team(st, win.own); if (!own || win.pick !== 1) return;
    H.addNews(st, 'DRAFT LOTTERY: The ' + own.name + ' win the #1 pick' + (win.own !== win.id ? ' (from the ' + tn(st, win.id) + ')' : '') + ' on a ' + pct1(win.p1) + ' chance. Top five: ' +
      L.rows.slice(0, 5).map(function (r) { return r.pick + '. ' + tn(st, r.own); }).join(', '));
  }
  // for the screens: the odds if the season ended today, or the result (this summer's; with `last`, the latest one held)
  function lotteryView(st, last) {
    var F = fo(st), L = F.lottery, S = st.season, live = !(L && (last || L.s === S)), rows, n;
    if (live && last) return null;
    if (live) {
      var ban = lotteryBans(st), P = ensurePicks(st, S); rows = lotteryField(st);
      rows.forEach(function (r) { if (tierOf(payroll(st, H.team(st, r.id))) >= 2) r.out = 1; });
      var odds = lotteryOdds(fieldCounts(rows)); n = rows.length;
      rows = rows.map(function (r, i) {
        var o = r.out ? null : odds[r.g], no5 = ban.five.indexOf(r.id) >= 0 ? 1 : 0, no1 = r.id === ban.one ? 1 : 0;
        return { id: r.id, own: P[r.id] || r.id, g: r.g, seed: i + 1, w: r.w, l: r.l, balls: o ? LOT[r.g].balls : 0, out: r.out || 0, p1: o && !no1 && !no5 ? o[0] : 0, p5: o && !no5 ? o.slice(0, 5).reduce(function (a, b) { return a + b; }, 0) : 0,
          no1: no1, no5: no5, tank: H.team(st, r.id).fo.tank && H.team(st, r.id).fo.tank.s === S ? 1 : 0 };
      });
    } else { rows = L.rows; n = L.n; }
    var D = F.lastDraft, top = !live && D && D.s === L.s ? D.picks.filter(function (d) { return d.board === 1; })[0] : null;
    return { live: live, season: live ? S : L.s, rows: rows, n: n, groups: LOT, seen: !live && !!L.seen, prize: top ? { name: top.name, pos: top.pos, from: top.from || null, h: top.h, s2: top.s2, age: top.age, gen: top.gen } : null };
  }
  function lotterySeen(st) { var L = fo(st).lottery; if (L) L.seen = 1; }
  // v63 (Shine): two rounds, 60 picks. Every class is generated around potential (pot, the ceiling the scouts project):
  // most years one or two franchise talents (POT 90+), sometimes three, rarely none. The class is the same for everyone;
  // each GM reads it his own way (his scouts' noise, his Risk) and drafts for his team (needs, an elite starter already
  // signed at the spot, contending or rebuilding). All of it is rules on ratings, never on names, so it keeps working
  // with the generated players of every future season.
  var DRAFT_ROUNDS = 2, DRAFT_EXTRA = 24;
  // v103 (Shine): the class is the college game (college.js): the underclassmen who declared and the seniors on the scouts'
  // lists. A prospect carries `pc`, the ceiling the scouts agree on, and `now`, how good they think he is. His real POT is
  // the same number he was born with, but no front office sees it before he is a pro.
  function draftClass(st, n) {
    var Co = CO(), cls = Co ? Co.draftClass(st, n) : [];
    cls.forEach(function (r) { r.exp = 0; });
    return rankBoard(cls);
  }
  function rankBoard(cls) {   // the consensus big board (no team, no scout noise), for the broadcast and the reach / steal labels
    cls.sort(function (a, b) { return boardValue(b) - boardValue(a); });
    cls.forEach(function (r, k) { r.board = k + 1; });
    return cls;
  }
  function CO() { return (typeof window !== 'undefined' && window.HR && window.HR.College) || nodeCo(); }
  var _co; function nodeCo() { if (_co === undefined) { try { _co = require('./college.js'); } catch (e) { _co = null; } } return _co; }
  // what a front office believes in, whoever is available. It never changes for a GM.
  var PHIL = [
    { id: 'tools', name: 'Athletes with a pro build', f: function (r) { return (r.tl || 0) * 0.55; } },   // tl: v107, his Athleticism, Build and IQ next to what a player this good usually has
    { id: 'skill', name: 'Skill and basketball IQ', f: function (r) { return (r.iq != null ? clamp((r.iq - 50) * 0.07, -1.6, 1.8) : 0) + (r.eff ? clamp((r.eff - 54) * 0.1, -1.2, 1.2) - clamp((r.tov - 13) * 0.12, -0.9, 1) : 0); } },
    { id: 'prod', name: 'College production', f: function (r) { return r.pf ? clamp((r.pf - 3.6) * 0.95, -2, 1.8) : 0; } },
    { id: 'def', name: 'Defense first', f: function (r) { var a = r.attrs; return clamp((Math.max(a.perD, a.intD) * 0.65 + Math.min(a.perD, a.intD) * 0.35 - r.ovr + 2) * 0.13, -1.8, 2.2); } },
    { id: 'ready', name: 'Ready-made players', f: function (r) { return clamp((r.age - 20.3) * 0.9, -1.4, 1.8); } },
    { id: 'name', name: 'Pedigree', f: function (r) { return r.col ? clamp((r.col.h / 2 - 3.6) * 0.75, -2, 1.3) : 0; } }
  ];
  function philOf(g) { return PHIL[hash('phil' + g.id + g.name) % PHIL.length]; }
  // a prospect's talent in OVR points: today's rating next to the ceiling, and a star premium (a real shot at a 90+
  // player is the prize of any draft). w = how much the ceiling counts; risk = the GM's appetite for it.
  function talentValue(ovr, pot, w, risk) {
    var star = Math.max(0, pot - 85);
    return ovr * (1 - w) + pot * w + Math.pow(star, 1.5) * 0.36 * (0.75 + risk * 0.5) - Math.max(0, pot - ovr - 12) * (0.5 - risk) * 0.3;
  }
  function pcOf(r) { return r.pc || r.pot || r.ovr; }
  function boardValue(r) { return talentValue(r.now || r.ovr, pcOf(r), 0.55, 0.5); }
  // what each position looks like to this team: the starter (young players with a ceiling count for part of it), the
  // depth, and an elite starter locked in (85+, 30 or younger, signed past next season)
  function posNeeds(st, t) {
    var C = ctx(st, t), ref = C.list[Math.min(4, C.list.length - 1)], refO = ref ? ref.ovr : 70, out = {};
    H.POSITIONS.forEach(function (pos) {
      var best = refO - 10, depth = 0, lock = 0;
      C.list.forEach(function (x) {
        if (x.pos !== pos) return;
        var p = x.p, o = x.ovr, fut = !isMe(p) && p.pot && x.age <= 24 ? Math.max(o, (o + p.pot) / 2) : o;
        best = Math.max(best, fut);
        if (o >= refO - 8) depth++;
        var c = ctOf(st, p), yl = c ? yearsLeft(st, c) : 0;
        if (o >= 85 && x.age <= 30 && yl >= 2) lock = Math.max(lock, o);
      });
      var gap = refO - best, adj = gap > 0 ? Math.min(3.5, gap * 0.4) : Math.max(-1.5, gap * 0.15);   // a hole, or a solid starter
      if (depth === 0) adj += 1; else if (depth >= 3) adj -= 0.5;
      if (lock) adj -= 3 + (lock - 85) * 0.8;   // an elite starter signed long-term: look elsewhere unless the gap is huge
      out[pos] = { adj: adj * (C.strat === 'contend' ? 1.15 : C.strat === 'rebuild' ? 0.85 : 1), lock: lock, best: Math.round(best) };
    });
    return out;
  }
  // this GM's number for this prospect on this team (OVR points; need is worth a few, a franchise talent a lot more)
  function draftValue(st, t, C, need, r) {
    var g = t.gm, risk = a100(g.risk);
    var potG = pcOf(r) + gmNoise(g, r) * (1 + risk * 1.2);   // his scouts' read on the ceiling
    var w = clamp(0.5 + (risk - 0.5) * 0.5 + (C.strat === 'contend' ? -0.12 : C.strat === 'rebuild' ? 0.08 : 0), 0.2, 0.85);
    var v = talentValue(r.now || r.ovr, potG, w, risk) + gmNoise(g, { id: 'tst' + r.id }) * (0.3 + risk * 0.8) + philOf(g).f(r);   // his own taste, and what he believes wins
    if (r.flag === 'question') v += risk > 0.6 ? 1 : -2.5;   // the controversial pick
    if (r.flag === 'raw') v += (risk - 0.5) * 3;
    if (r.flag === 'polished') v += (0.5 - risk) * 1.5 + (C.strat === 'contend' ? 1 : 0);
    var nd = need[r.pos] || { adj: 0 };
    return { v: v + nd.adj, talent: v, need: nd.adj, potG: potG };
  }
  function draftOrder2(st, first) {   // round 2: the lottery picks turned around (#1 picks last of them), then the standings; every team keeps its own
    var n = first.length, lot = fo(st).lottery.rows.filter(function (r) { return !r.out; }).map(function (r) { return r.id; }).reverse();
    var ids = lot.concat(finalTable(st).reverse().map(function (r) { return r.team.id; }).filter(function (id) { return lot.indexOf(id) < 0; }));
    return ids.map(function (id, i) { return { pick: n + i + 1, orig: id, owner: id, moved: 0, round: 2 }; });
  }
  function fromTxt(r, pre) { var Co = CO(), L = r.col && r.col.L, u = L && L.length ? L[L.length - 1] : null; return u && Co ? pre + (Co.CLS_S[u[2]] || '') + ' ' + Co.D.LIST[u[1]].short : ''; }
  function draft(st) {
    var F = fo(st), S = st.season, order = draftOrder(st);
    order.forEach(function (o) { o.round = 1; });
    order = order.concat(draftOrder2(st, order));
    lotteryNews(st);
    var cls = draftClass(st, order.length + DRAFT_EXTRA);
    if (F.adds && F.adds.length) {   // v66: prospects the commissioner added join the class and the big board
      cls = rankBoard(cls.concat(F.adds.filter(function (r) { return r && r.attrs; }))); F.adds = [];
    }
    var stars = cls.filter(function (r) { return pcOf(r) >= 88; }).sort(function (a, b) { return a.board - b.board; }).slice(0, 4);
    F.lastDraft = { s: S, picks: [], stars: stars.length };
    if (stars.length) H.addNews(st, 'DRAFT CLASS: The scouts see ' + (stars.length === 1 ? 'one possible franchise player' : stars.length + ' possible franchise players') + ' this year: ' +
      stars.map(function (r) { return r.name + ' (' + r.pos + fromTxt(r, ', ') + ')'; }).join(', '));
    else H.addNews(st, 'DRAFT CLASS: No sure-fire franchise player in this class, the scouts say. Plenty of starters and role players');
    order.forEach(function (slot) {
      var t = H.team(st, slot.owner); if (!t || !cls.length) return;
      var C = ctx(st, t), need = posNeeds(st, t), best = null, bv = -1e9, bt = -1e9, bestTalent = null, x = null;
      cls.forEach(function (r) {
        var y = draftValue(st, t, C, need, r);
        if (y.v > bv) { bv = y.v; best = r; x = y; }
        if (y.talent > bt) { bt = y.talent; bestTalent = r; }
      });
      var why = best !== bestTalent ? 'need' : x.potG >= 90 ? 'star' : best.board > slot.pick + 12 ? 'reach' : best.board + 12 < slot.pick ? 'steal' : 'bpa';
      cls.splice(cls.indexOf(best), 1);
      addToTeam(st, t, best);
      var r1 = slot.round === 1;
      // first round: the rookie scale, 4 years. Second round: 2 years, not guaranteed (no dead money if he is cut)
      var c = setContract(st, best, t.id, rookieScale(slot.pick), r1 ? 4 : 2, { rookie: true });
      if (!r1) c.ng = 1;
      best.draft = { s: S, pick: slot.pick, team: t.id, round: slot.round };
      F.lastDraft.picks.push({ pick: slot.pick, round: slot.round, tid: t.id, orig: slot.orig, pid: best.id, name: best.name, pos: best.pos, ovr: best.ovr, pot: best.pot, age: best.age, board: best.board, flag: best.flag || null, why: why, moved: slot.moved, h: best.col ? best.col.h : null, s2: best.col ? best.col.s2 : null, from: fromTxt(best, '').trim() || null, gen: best.col && best.col.gen === 1 ? 1 : undefined, u: best.col && best.col.L.length ? best.col.L[best.col.L.length - 1][1] : null });
      var trd = slot.owner !== slot.orig ? ' (from the ' + tn(st, slot.orig) + ')' : '';
      if (best.col && best.col.gen === 1) H.addNews(st, 'FACE OF THE LEAGUE: The ' + t.name + ' take generational prospect ' + best.name + ' at #' + slot.pick + trd + '. The scouts expect him to change the league');
      if (slot.pick <= 5 || pcOf(best) >= 88 || best.flag === 'question' && slot.pick <= 15) H.addNews(st, 'DRAFT: With the #' + slot.pick + ' pick' + trd + ', the ' + t.name + ' select ' + best.name + ' (' + best.pos + ', ' + best.age + fromTxt(best, ', ') +
        (best.flag === 'question' ? ', a controversial pick' : best.flag === 'raw' ? ', a raw teenager' : '') + (why === 'need' ? ', filling a need' : best.board + 5 < slot.pick ? ', a steal at #' + slot.pick : '') + ')');
      logMove(st, 'draft', '#' + slot.pick + ' ' + t.name + trd + ': ' + best.name + ' (' + best.pos + ', ' + best.ovr + ' OVR, POT ' + best.pot + ')' + (slot.moved ? ' · pick moved by the apron' : ''), [t.id], { pid: best.id });
    });
    cls.forEach(function (r) { r.undrafted = 1; r.draft = { s: S, pick: 0 }; F.pool.push(r); });   // nobody called their names: free agents, like every veteran on the market
    var Co = CO();
    if (Co) {
      Co.bookDraft(st, F.lastDraft);                           // v152: the class stays on file for good
      Co.drafted(st, F.lastDraft.picks);                       // the college summer: transfers, the last recruits, coaches
      Co.comeBack(st).forEach(function (r) { F.pool.push(r); });   // undrafted in the last three years, better now, trying again
    }
    order.forEach(function (slot) { if (slot.moved) { var t = H.team(st, slot.orig); H.addNews(st, 'APRON PENALTY: The ' + t.name + "' pick drops " + (slot.moved === 'end' ? 'to the end of the round' : '10 spots') + ' for a payroll above $205M'); } });
    delete F.picks[S];
    ensurePicks(st, S + 1); ensurePicks(st, S + 2);
  }

  // ------------------------------------------------------------------ trades
  // what a pick is worth before anyone knows where it lands: a team headed for the lottery is priced on its odds at every spot
  var LOT_FIELD = [3, 7, 4, 2], slotMemo = {}, worthMemo = {};
  // v164: measured on the players those picks turned into, in the same money as everybody else in a trade (assetValue): a #1 is a franchise,
  // the rest of the lottery is a good young player, a late first is a man for the bench
  function slotWorth(k) { return slotMemo[k] || (slotMemo[k] = 3500 + 26000 * Math.exp(-k * k / 121) + 85000 * Math.exp(-(k - 1) / 1.5)); }
  function pickWorth(est) {
    if (worthMemo[est] != null) return worthMemo[est];
    var g = 0, n = 0; while (g < LOT_FIELD.length && est > (n += LOT_FIELD[g])) g++;
    return (worthMemo[est] = g === LOT_FIELD.length ? slotWorth(est) : lotteryOdds(LOT_FIELD)[g].reduce(function (s, p, k) { return s + p * slotWorth(k + 1); }, 0));
  }
  function pickValue(st, T, s, orig) {
    var est = s > st.season + 1 ? 15 : clamp(31 - ctx(st, H.team(st, orig)).rank, 1, 30), v = pickWorth(est), g = T.gm;
    var CT = ctx(st, T), own = 1 + (u01(g.id + '|pick' + orig) * 2 - 1) * (1 - a100(g.biz)) * 0.45 - (a100(g.risk) - 0.5) * 0.3;   // v164: his own idea of what a pick is worth; a gambler wants the player now
    return v * own * (CT.strat === 'rebuild' ? 1.3 : CT.strat === 'contend' ? 0.7 : 1);
  }
  // ---- v164 (Shine: "fix trades ... gm attributes still decide how often they get fleeced"): WHAT A MAN IS WORTH IN A TRADE.
  // It used to be the salary he deserves less the salary he gets. Nobody can deserve more than the maximum, so a superstar on a full
  // contract was worth nothing at all, or less, and a GM gave him away for a bench player and called it even. Nobody looked at what a 21-year-old
  // could become either. Now a man is worth what he brings: every 9 points of OVR are worth 2.7 times as much (the way the ratings win games: one
  // great player beats two good ones), over the seasons left on his deal and the first ones of the next, along the road he is on: up to his
  // potential or down with age. His pay is a price tag on that, not the thing itself. It reads ratings, ages and contracts only.
  // What is different from GM to GM is what he SEES (road) and how he deals (findDeal, buildDeal):
  //   BUSINESS  does his homework. A poor one is off by up to 4 or 5 points of OVR about a player, always the same way about the same man, calls
  //             three or four teams instead of twenty, and is talked down
  //   RISK      believes in the ceiling, and that he gets there. Takes a deal that is only just good enough
  //   EGO       sells a man he can't stand for less than he is worth
  // So a poor GM gets fleeced more often and a sharp one now and then, and nobody decides when.
  var TALENT = 21000, TALENT_K = 9, BENCH = 5500, PAY_K = 0.7, AFTER = 2, STAYS = 0.5, GROW = [0.3, 0.3, 0.33, 0.36, 0.4, 0.45, 0.5, 0.55];
  function talent(o) { return Math.max(0, TALENT * Math.exp((Math.min(o, 99) - 75) / TALENT_K) - BENCH); }
  function misread(g, p) { return gmNoise(g, p) * (0.6 + (1 - a100(g.biz)) * 4); }
  // his next seasons, as this GM sees them (g null: as they look to somebody with no stake in it). Numbers put up on one team don't all come along to
  // the next one: a sharp GM counts less of a player's results and more of the player
  function road(st, g, p, n) {
    var o = ovrOf(st, p) - (isMe(p) ? st.player.eye || 0 : p.eye || 0) * (g ? 0.2 + a100(g.biz) * 0.4 : 0.6), age = ageOf(st, p), off = g ? misread(g, p) : 0, top = isMe(p) || !p.pot ? 0 : p.pot + (g ? (a100(g.risk) - 0.5) * 6 : 0), out = [];
    for (var k = 0; k < n; k++) { out.push(o + off); age++; o = Math.min(99, o + (top && age <= 28 ? Math.max(0, top - o) * GROW[clamp(age - 21, 0, 7)] : devStep(age))); }
    return out;
  }
  // what having this player is worth to team T. o.own: he is theirs (feelings come into it). o.fair: what anybody would say, for the books
  function assetValue(st, T, p, o) {
    o = o || {};
    var CT = ctx(st, T), g = o.fair ? null : T.gm, c = ctOf(st, p), yl = Math.max(1, yearsLeft(st, c)), sal = c ? c.amt : MIN_SAL, own = isMe(p) ? st.player.teamId === T.id : o.own;
    var S = o.fair ? 'middle' : CT.strat, live = st.phase !== 'offseason', now = S === 'contend' ? 1.3 : S === 'rebuild' ? (live ? 0.25 : 0.5) : live ? 0.8 : 1, keep = S === 'contend' ? 0.8 : S === 'rebuild' ? 0.97 : 0.88;
    var tag = PAY_K + (o.fair ? 0 : 0.4 * clamp((CT.pay - budgetOf(st, T)) / 20000, 0, 1)), stays = clamp(STAYS + LY().lean(who(st, p)) * 0.2 + (own ? relWithGM(st, p) / 1000 : 0), 0.2, 0.8);
    var F = fitOf(st, CT, p), fit = o.fair ? 1 : F.slot <= 2 ? 1.05 : F.slot <= 5 && F.gap >= 4 ? 1.1 : F.better >= 2 ? 0.82 : 1, R = road(st, g, p, yl + AFTER), v = 0, hi = 0, mx = maxFor(expOf(st, p)) * tag;
    R.forEach(function (r, k) {
      var t = talent(r) * fit * hype(st, p), w = (k ? 1 : now) * Math.pow(keep, k), x = k < yl ? t - sal * tag * (k ? 1 : Math.min(1, now)) / (k ? 1 : now) : Math.max(0, t - Math.min(mx, t + BENCH * tag)) * stays;
      v += x * w; hi += (k < yl ? t : 0) * w;
    });
    if (own && g) {   // feelings about our own players (ego and business)
      var rel = relWithGM(st, p) / 100, ego = a100(g.ego), biz = a100(g.biz);
      if (rel < -0.3) v -= hi * 0.45 * ego * (-rel) * (1 - biz * 0.6);   // wants him gone
      if (rel > 0.3) v += hi * (1 - biz) * rel * 0.3;               // can't let him go
      v += hi * (1 - biz) * Math.max(0, LY().lean(who(st, p))) * Math.min(1, yrsWith(st, p) / 8) * 0.4;   // v117: the ones who stayed
      if (H.legendChase(p) || p.legendOf === T.id) v += 30000 * (1 - biz);
    }
    return v;
  }
  function tradeable(st, p, o) {
    if (isMe(p)) return !!o.withMe;
    if (H.legendChase(p)) return false;
    if (p.ct && p.ct.signed === st.season && st.phase === 'offseason' && fo(st).off && fo(st).off.signed.indexOf(p.id) >= 0) return false;   // just signed
    return true;
  }
  function tradeWindow(st, o) {
    o = o || {};
    var F = fo(st), done = 0, busy = {}, max = o.max || 5;
    var withMe = !o.deadline && st.phase === 'offseason';
    var teams = shuffle(st, st.league.teams.slice());
    for (var i = 0; i < teams.length && done < max; i++) {
      var A = teams[i];
      if (busy[A.id]) continue;
      var g = A.gm, act = 0.22 + a100(g.risk) * 0.45 + (ctx(st, A).tier >= 3 || ducks(st, A) ? 0.4 : 0);
      if (A.roster.some(function (p) { return p.req; })) act += 0.6;   // v117: somebody wants out, and everybody knows it
      if (!chance(st, act)) continue;
      var deal = findDeal(st, A, { withMe: withMe, busy: busy, deadline: o.deadline });
      if (deal) { doTrade(st, deal); busy[deal.a.id] = busy[deal.b.id] = 1; done++; }
    }
    return done;
  }
  function rosterOf(st, t) {
    var l = t.roster.slice();
    if (meOn(st, t)) l.push({ isMe: true, id: 'me', ovr: H.ovr(st.player), pos: st.player.position, age: st.player.age });
    return l;
  }
  // the GM looks for a deal that matches his team's situation
  function findDeal(st, A, o) {
    var C = ctx(st, A), g = A.gm, ideas = [], biz = a100(g.biz);
    var mine = rosterOf(st, A).filter(function (p) { return tradeable(st, p, o); });
    var others = st.league.teams.filter(function (t) { return t !== A && !o.busy[t.id]; });
    var budget = budgetOf(st, A);
    // what to get
    if (C.strat === 'contend' || C.strat === 'middle') {
      others.forEach(function (B) {
        rosterOf(st, B).forEach(function (y) {
          if (!tradeable(st, y, o) || ageOf(st, y) >= 34) return;
          var F2 = fitOf(st, C, y); if (F2.slot > 5 || F2.gap < 1) return;
          ideas.push({ B: B, get: y, w: ovrOf(st, y) + F2.gap * 0.5 + misread(g, y) - (ctx(st, B).strat === 'rebuild' && ageOf(st, y) >= 27 ? 0 : 5) + R(st) * 3 });   // v164: he asks where he might hear a yes
        });
      });
    }
    // what to sell: rebuilding vets, salary above the budget, the player he can't stand, your trade request
    var sell = [], duck = ducks(st, A), star = C.list[0] && C.list[0].id;
    mine.forEach(function (p) {
      var age = ageOf(st, p), rel = relWithGM(st, p), ov = ovrOf(st, p), sal = salOf(st, p);
      if (p.req) sell.push({ p: p, why: 'request' });   // v117
      else if (C.strat === 'rebuild' && age >= 28 && ov >= 70 && yearsLeft(st, ctOf(st, p)) >= 1) sell.push({ p: p, why: 'rebuild' });
      // v164: a team that has to save sells the men who are not worth their money, not the ones who are worth more
      else if ((C.pay > budget + 8000 || C.tier >= 3 || duck) && sal >= (duck ? 4000 : 8000) && p.id !== star && talent(Math.max(ov, road(st, g, p, 3)[2])) < sal * 1.25) sell.push({ p: p, why: 'money' });
      else if (rel <= -40 && g.ego >= 60) sell.push({ p: p, why: 'ego' });
      else if (isMe(p) && st.player.tradeReq && st.player.tradeReq.honor && st.player.tradeReq.tid === A.id) sell.push({ p: p, why: 'request' });
      else if (g.biz >= 70 && age >= 31 && ov >= 80 && yearsLeft(st, ctOf(st, p)) >= 2 && C.strat !== 'contend') sell.push({ p: p, why: 'sell-high' });
      else if (C.fade * biz >= 0.25 && !shotOf(C, g) && age >= 30 && ov >= 74 && yearsLeft(st, ctOf(st, p)) >= 1) sell.push({ p: p, why: 'sell-high' });   // v161: an old team without a real shot starts over
    });
    shuffle(st, sell);
    sell = sell.filter(function (s) { return s.p.req; }).concat(sell.filter(function (s) { return !s.p.req; })).slice(0, 5);
    ideas.sort(function (a, b) { return b.w - a.w; });
    // v164: he used to take the first offer that would do. Now he calls around, as many teams as his Business makes him call, and takes the best one
    var calls = 3 + Math.round(biz * 17), best = null, take = function (d, gain) { if (d && (!best || d[gain] > best[gain])) best = d; };
    for (var s = 0; s < sell.length && !best; s++) {
      var asked = !!sell[s].p.req;
      shuffle(st, others.slice()).slice(0, calls + (asked ? 6 : 0)).forEach(function (B) { take(buildDeal(st, B, A, sell[s].p, o, sell[s].why), 'gS'); });
    }
    if (!best) ideas.slice(0, 2 + Math.round(calls / 2)).forEach(function (x) { take(buildDeal(st, A, x.B, x.get, o, 'upgrade'), 'gT'); });
    return best;
  }
  // v161: over a line that costs the first-round pick, and no title to show for it: he wants to be under it before the season ends
  function ducks(st, t) { var C = ctx(st, t); return C.tier >= 2 && !shotOf(C, t.gm) && C.pay > budgetOf(st, t); }
  function picksOf(st, T, S) {
    var out = [], s0 = st.season + (st.phase === 'offseason' ? 1 : 0);
    [s0, s0 + 1].forEach(function (s) { var P = ensurePicks(st, s); for (var orig in P) if (P[orig] === T.id) out.push({ s: s, orig: orig, vT: pickValue(st, T, s, orig), vS: pickValue(st, S, s, orig) }); });
    return out;
  }
  // buyer T gets player y from seller S, sending a package back that both sides accept and the rules allow
  function buildDeal(st, T, S, y, o, why) {
    var sy = salOf(st, y), CT = ctx(st, T), CS = ctx(st, S), rT = a100(T.gm.risk), rS = a100(S.gm.risk);
    var linT = Math.max(CT.pay, budgetOf(st, T) + 1500), linS = Math.max(CS.pay, budgetOf(st, S) + 1500);   // v161: no trade takes a payroll past what its GM plans for
    var vT = assetValue(st, T, y, { own: false }), vS = assetValue(st, S, y, { own: true }), dump = why === 'money' && CS.pay > budgetOf(st, S);
    if (vT <= 0 && !dump) return null;
    if (y.req || why === 'request') vS *= 0.85;   // v117: nobody gets full price for a man who wants out
    else if (why === 'upgrade') vS += Math.abs(vS) * 0.08;   // he was not for sale
    // what each of them wants to come out ahead by, in his own eyes. A careful man wants more of a margin
    var thT = 800 + (1 - rT) * 2500 + Math.max(0, vT) * (0.02 + (1 - rT) * 0.06), thS = dump ? -2500 : 800 + (1 - rS) * 2500 + Math.max(0, vS) * (0.02 + (1 - rS) * 0.06);
    if (why === 'ego' || why === 'request') thS = Math.min(thS, 0);
    // T keeps its two best unless it is rebuilding, or the man coming in is better than they are
    var oy = ovrOf(st, y) + misread(T.gm, y), keep = CT.list.slice(0, CT.strat === 'rebuild' ? 0 : 2).filter(function (x) { return x.ovr > oy - 2; }).map(function (x) { return x.id; });
    var pool = rosterOf(st, T).filter(function (p) { return tradeable(st, p, o) && !isMe(p) && p.id !== y.id && keep.indexOf(p.id) < 0; }).map(function (p) {
      return { p: p, sal: salOf(st, p), vT: assetValue(st, T, p, { own: true }), vS: assetValue(st, S, p, { own: false }) };
    });
    pool.sort(function (a, b) { return b.sal - a.sal; });
    var picks = picksOf(st, T, S).sort(function (a, b) { return b.vS - a.vS; }).slice(0, 4), sets = [[]], best = null, wT = 0.35 + a100(T.gm.biz), wS = 0.35 + a100(S.gm.biz), i, j, k;
    picks.forEach(function (x) { sets.slice().forEach(function (l) { sets.push(l.concat([x])); }); });
    var packs = sets.map(function (l) { return { l: l, vT: l.reduce(function (a, x) { return a + x.vT; }, 0), vS: l.reduce(function (a, x) { return a + x.vS; }, 0) }; }), none = { l: [], vT: 0, vS: 0 };
    var consider = function (out, back) {
      var cT = 0, cS = 0, pay = 0; out.forEach(function (x) { cT += x.vT; cS += x.vS; pay += x.sal; });
      var legal = null; back = back || none;
      packs.forEach(function (pk) {
        if (back.l.length && pk.l.length) return;
        var gT = vT + back.vT - cT - pk.vT, gS = cS + pk.vS - vS - back.vS; if (gT < thT || gS < thS) return;
        // where between their two limits they meet: the better businessman gets more of it
        var sc = wT * Math.log(gT - thT + 1500) + wS * Math.log(gS - thS + 1500); if (best && sc <= best.sc) return;
        if (legal === null) {
          var ps = out.map(function (x) { return x.p; }), a = tradeLegal(st, T, ps, [y]), b = tradeLegal(st, S, [y], ps);
          legal = a.ok && b.ok && a.after <= linT && b.after <= linS && (!dump || pay < sy);
        }
        if (legal) best = { a: T, b: S, aOut: out.map(function (x) { return x.p; }), bOut: [y], aPicks: pk.l, bPicks: back.l, sc: sc, gT: gT, gS: gS, why: why };
      });
    };
    consider([]);
    var big = vS > 40000;   // a star costs a package: three players, if that is what it takes
    for (i = 0; i < pool.length; i++) {
      consider([pool[i]]);
      for (j = i + 1; j < pool.length; j++) { consider([pool[i], pool[j]]); if (big) for (k = j + 1; k < pool.length; k++) if (pool[k].vS > 4000) consider([pool[i], pool[j], pool[k]]); }
    }
    // a contract nobody wants moves with a pick on top of it
    if (dump && !best) picksOf(st, S, T).map(function (x) { return { l: [x], vT: x.vS, vS: x.vT }; }).forEach(function (bk) { consider([], bk); pool.forEach(function (x) { consider([x], bk); }); });
    return best;
  }
  function doTrade(st, d) {
    var F = fo(st), A = d.a, B = d.b, meMoved = null;
    audit({ k: 'trade', a: A.id, b: B.id, aOut: d.aOut.map(function (p) { return salOf(st, p); }), bOut: d.bOut.map(function (p) { return salOf(st, p); }), aPay: payroll(st, A), bPay: payroll(st, B) });
    var move = function (p, from, to) {
      if (isMe(p)) { meMoved = { from: from.id, to: to.id }; return; }
      var yrs = p.yrs || 0, asked = !!p.req;
      if (!asked) LY().traded(p, tieTo(st, p, from));   // v117
      LY().leave(p, from.id, yrs);
      if (yrs >= 8 && p.ovr >= 76) H.addNews(st, 'END OF AN ERA: After ' + yrs + ' seasons, ' + p.name + ' is no longer with the ' + from.name);
      removeFromTeam(st, from, p);
      if (st.phase !== 'offseason') H.splitSeason(st, p);
      addToTeam(st, to, p);
    };
    d.aOut.forEach(function (p) { move(p, A, B); });
    d.bOut.forEach(function (p) { move(p, B, A); });
    d.aPicks.forEach(function (pk) { ensurePicks(st, pk.s)[pk.orig] = B.id; });
    d.bPicks.forEach(function (pk) { ensurePicks(st, pk.s)[pk.orig] = A.id; });
    if (meMoved) moveMe(st, meMoved.from, meMoved.to, d);
    var nm = function (l) { return l.map(function (p) { return isMe(p) ? st.player.name : p.name; }); };
    var pkTxt = function (l, from) { return l.map(function (pk) { return (pk.s) + ' 1st' + (pk.orig !== from ? ' (via ' + tn(st, pk.orig) + ')' : ''); }); };
    var aGets = nm(d.bOut).concat(pkTxt(d.bPicks, B.id)), bGets = nm(d.aOut).concat(pkTxt(d.aPicks, A.id));
    var txt = 'TRADE: The ' + A.name + ' get ' + (aGets.join(', ') || 'cap space') + '; the ' + B.name + ' get ' + (bGets.join(', ') || 'cap space');
    logMove(st, 'trade', txt, [A.id, B.id], { why: d.why });
    var pkSum = function (l) { return Math.round(l.reduce(function (s, pk) { return s + pickWorth(clamp(31 - ctx(st, H.team(st, pk.orig)).rank, 1, 30)); }, 0)); };
    F.trades = F.trades || [];
    F.trades.push({ s: st.season, ph: st.phase === 'offseason' ? 'off' : 'season', a: A.id, b: B.id, aGot: d.bOut.map(function (p) { return isMe(p) ? 'me' : p.id; }), aGave: d.aOut.map(function (p) { return isMe(p) ? 'me' : p.id; }), bGot: d.aOut.map(function (p) { return isMe(p) ? 'me' : p.id; }), bGave: d.bOut.map(function (p) { return isMe(p) ? 'me' : p.id; }),
      aPk: pkSum(d.aPicks), bPk: pkSum(d.bPicks) });   // v164: what the picks each of them gave up were worth
    A.gm.rec.trades++; B.gm.rec.trades++;
    var star = d.aOut.concat(d.bOut).some(function (p) { return ovrOf(st, p) >= 78 || isMe(p); });
    if (star) H.addNews(st, txt);
  }
  function moveMe(st, fromId, toId, d) {
    var p = st.player, F = fo(st), from = H.team(st, fromId), to = H.team(st, toId);
    var old = relObj(st);
    p.teamId = to.id;
    if (p.contract) p.contract.team = to.id;
    H.fitNumber(st, to, null);
    relObj(st);
    p.tradeReq = null;
    F.notice.push({ kind: 'traded', from: from.id, to: to.id, why: d.why, s: st.season });
    H.addNews(st, 'BLOCKBUSTER: ' + p.name + ' is traded from the ' + from.name + ' to the ' + to.name);
    if (F.off) F.off.fromTeam = to.id;
    bump();
  }

  // ------------------------------------------------------------------ your free agency (UI API)
  function mySign(st, o, forced) {
    var F = fo(st), t = H.team(st, o.tid), me = st.player, from = me.teamId, moved = t.id !== from;
    var hadOwn = (F.off.offers.me || []).some(function (x) { return x.tid === from; }), yrs0 = yrsWith(st, { isMe: true });   // v117: leaving is only disloyal if they wanted you back
    me.teamId = t.id;
    var role = roleWord(fitOf(st, ctx(st, t), { isMe: true, id: 'me' }).slot);
    setContract(st, { isMe: true }, t.id, o.amt, o.yrs, { opt: o.opt, role: role === 'Rotation' ? 'Starter' : role });
    me._fa = false;
    F.off.mine.signed = 1;
    delete F.off.offers.me;
    if (moved) { H.fitNumber(st, t, null); me.tradeReq = null; }
    relObj(st);
    if (!moved) { relAdj(st, 'gm', 4, 'Re-signed'); loyMe(st, 6, 'Re-signed with the ' + t.name); }
    else { relAdj(st, 'gm', 3, 'Chose this team'); if (hadOwn) loyMe(st, -8, 'Left the ' + tn(st, from)); LY().leave(me, from, yrs0); }
    repForSigning(st, t, { isMe: true }, o.amt);
    var txt = (moved ? me.name + ' signs with the ' : me.name + ' re-signs with the ') + t.name + ': ' + myCtText(o.yrs) + (o.opt === 'P' ? ' (player option)' : '');
    logMove(st, 'sign', txt, [t.id], { pid: 'me', amt: o.amt });
    H.addNews(st, (forced ? 'LATE SIGNING: ' : 'SIGNED: ') + txt);
    st.signed = st.season;
    bump();
    if (F.off.stage === 'resign') startFA(st);
    return { ok: true, team: t, moved: moved };
  }
  function myAct(st, act, a, b, c) {
    var F = fo(st), off = F.off; if (!off) return { ok: false };
    if (act === 'sign') {
      var o = (off.offers.me || []).filter(function (x) { return x.tid === a; })[0];
      if (!o) return { ok: false, why: 'That offer is gone.' };
      var t = H.team(st, o.tid), leg = canSignFA(st, t, o.amt, {});
      if (!o.own && !leg.ok) { dropOffer(st, 'me', t.id, 'could not fit the deal anymore (' + leg.why + ')'); return { ok: false, why: 'The ' + t.name + ' can\'t fit that deal anymore (' + leg.why + ').' }; }
      return mySign(st, o);
    }
    if (act === 'testfa') {   // turn down the exclusive window and go to the market
      var own = (off.offers.me || [])[0], g = H.myTeam(st).gm;
      relAdj(st, 'gm', -(2 + a100(g.ego) * 7), 'Turned down his re-sign offer'); loyMe(st, -3, 'Tested the market');
      if (own) { own.own = 1; if (a100(g.ego) > 0.7 && chance(st, 0.5)) { own.amt = round50(own.amt * 0.96); own.why = 'lowered after you tested the market'; } }
      startFA(st);
      return { ok: true };
    }
    if (act === 'counter') {
      var o2 = (off.offers.me || []).filter(function (x) { return x.tid === a; })[0];
      if (!o2) return { ok: false, why: 'That offer is gone.' };
      if (o2.cday === off.day && off.stage === 'fa') return { ok: false, why: 'One counter per team per day.' };
      var t2 = H.team(st, o2.tid), me = { isMe: true, id: 'me' }, yrs = clamp(c || o2.yrs, 1, 5);
      var w = worth(st, t2, me, { yrs: yrs, newDeal: true, own: !!o2.own }), Mx = w.M;
      // v35: an agent uses the best rival offer as leverage, and picks the number to ask for (b === 'agent')
      var rival = 0; (off.offers.me || []).forEach(function (x) { if (x.tid !== o2.tid && x.amt > rival) rival = x.amt; });
      if (MN() && MN().agentOf(st)) Mx = MN().leverage(st, Mx, rival);
      if (b === 'agent') {
        var aa = MN() ? MN().agentAsk(st, { tid: o2.tid, amt: o2.amt, M: Mx, n: o2.n || 0, max: maxFor(expOf(st, me)) }) : null;
        if (aa == null) return { ok: true, res: { kind: 'advice', line: 'already at their limit' }, offer: o2, noAsk: true };
        b = aa;
      }
      // v35: no agent, no exact numbers: you ask for a share more than what they offered (b = 'p10' / 'p25')
      if (typeof b === 'string' && /^p\d+$/.test(b)) b = o2.amt * (1 + parseInt(b.slice(1), 10) / 100);
      var ask = round50(clamp(b, MIN_SAL, maxFor(expOf(st, me))));
      o2.n = (o2.n || 0) + 1; o2.cday = off.day;
      var res = gmAnswer(st, t2, ask, o2, { tries: o2.n, M: Mx, W: w.W, rel: t2.id === st.player.teamId ? relV(st, 'gm') : 0 });
      if (t2.id === st.player.teamId) relAdj(st, 'gm', res.relD, res.relD <= -1 ? 'Pushed back in contract talks' : null);
      if (res.kind === 'agree' || res.kind === 'meet') {
        var amt = res.kind === 'agree' ? ask : res.amt;
        if (!o2.own && !canSignFA(st, t2, amt, {}).ok) { res = { kind: 'firm', line: '"The rules won\'t let us go there."', mood: 'firm' }; }
        else { o2.prev = o2.amt; o2.amt = amt; o2.yrs = yrs; o2.raised = off.day; }
      }
      if (res.kind === 'pull') { dropOffer(st, 'me', t2.id, 'pulled their offer after your counter'); off.shun = off.shun || {}; off.shun[t2.id] = 1; }
      o2.mood = res.mood; o2.line = res.line;
      return { ok: true, res: res, offer: o2 };
    }
    if (act === 'wait') { nextDay(st); return { ok: true, day: off.day, stage: off.stage }; }
    return { ok: false };
  }
  // finish whatever is left of the offseason (called by sim.startNextSeason)
  function finishOffseason(st) {
    ensure(st);
    var F = fo(st);
    if (!F.off || F.off.s !== st.season) openOffseason(st);
    if (F.off.stage === 'resign') startFA(st);
    var guard = 0;
    while (F.off.stage !== 'done' && guard++ < 10) nextDay(st);
    tradeWindow(st, { max: 3 });
    fillRosters(st);
    // leftovers leave the league (overseas, retirement)
    // v66: in a commissioner league the free agents the commissioner placed wait for a team, and so do the 20 best
    // leftovers (a pool he can sign from during the season); the rest leave as usual
    var keep = st.commish ? F.pool.filter(function (p) { return p._cm; }).concat(F.pool.filter(function (p) { return !p._cm; }).sort(function (a, b) { return b.ovr - a.ovr; }).slice(0, 20)) : [];
    var left = F.pool.filter(function (p) { return keep.indexOf(p) < 0; });
    var gone = left.filter(function (p) { return p.ovr >= 74; }).slice(0, 3);
    gone.forEach(function (p) { H.addNews(st, 'UNSIGNED: ' + p.name + ' (' + p.ovr + ' OVR) finds no deal and heads overseas'); });
    var Co = CO(); if (Co) left = left.filter(function (p) { return !Co.overseas(st, p); });   // v103: undrafted kids keep playing and get another look next summer
    if (H.leaveLeague) left.forEach(function (p) { H.leaveLeague(st, p, null, 'overseas'); });   // v37: their Tweeter accounts stay
    F.pool = keep;
    st.league.teams.forEach(function (t) {
      t.fo.dead = t.fo.dead.filter(function (d) { return d.end >= st.season + 1; });
    });
    F.off.stage = 'done'; F.off.closed = 1;
    bump();
  }

  // ------------------------------------------------------------------ views for the UI
  function gmView(st, t) {
    t = H.team(st, t); if (!t || !t.gm) return null;
    var g = t.gm, T = gmType(g), r = g.rec, tags = [];
    if (r.titles) tags.push('Champion builder');
    if (r.tradeScore >= 4) tags.push('Shrewd trader'); else if (r.tradeScore <= -4) tags.push('Gets fleeced');
    if (r.overpays >= 3 && r.overpays > r.bargains) tags.push('Overpays'); else if (r.bargains >= 3) tags.push('Bargain hunter');
    if (r.poor >= 2) tags.push('Expensive and losing');
    if (r.trades >= 6) tags.push('Always dealing');
    var mine = t.id === st.player.teamId;
    return { id: g.id, name: g.name, look: g.look, age: g.age, risk: g.risk, ego: g.ego, biz: g.biz, rep: g.rep, repWord: g.rep >= 75 ? 'Elite' : g.rep >= 60 ? 'Respected' : g.rep >= 40 ? 'Average' : g.rep >= 25 ? 'Shaky' : 'On the hot seat',
      type: T.name, typeDesc: T.d, drafts: philOf(g).name, traits: gmTraitText(g), tags: tags.slice(0, 3), seasons: st.season - g.hired + (st.phase === 'offseason' ? 1 : 0), rec: r,
      rel: mine ? relV(st, 'gm') : null, relWord: mine ? relWord(relV(st, 'gm')) : null };
  }
  function financeView(st, teamId) {
    var t = H.team(st, teamId || st.player.teamId); if (!t) return null;
    ensure(st);
    var S = curS(st), pay = payroll(st, t), tr = tierOf(pay), list = [];
    t.roster.forEach(function (p) { if (p.ct) list.push({ id: p.id, name: p.name, pos: p.pos, ovr: p.ovr, age: p.age, amt: p.ct.amt, yrs: yearsLeft(st, p.ct), end: p.ct.end, rookie: !!p.ct.rookie, opt: p.ct.opt || null, req: p.req ? 1 : 0 }); });
    if (meOn(st, t) && st.player.contract) { var c = st.player.contract; list.push({ id: 'me', isMe: true, name: st.player.name, pos: st.player.position, ovr: H.ovr(st.player), age: st.player.age, amt: c.amt, yrs: yearsLeft(st, c), end: c.end, rookie: !!c.rookie, opt: c.opt || null }); }
    list = list.filter(function (x) { return x.yrs > 0; }).sort(function (a, b) { return b.amt - a.amt; });
    var dead = (t.fo.dead || []).filter(function (d) { return d.end >= S; }).map(function (d) { return { name: d.name, amt: d.amt, end: d.end }; });
    var next = payroll(st, t, S + 1), exp = list.filter(function (x) { return x.end === S; });
    exp.forEach(function (x) { if (!x.isMe) { var q = H.findAny(st, x.id), sh = stayShare(st, q, t); x.stay = q.req ? 'wants out' : sh >= 0.05 ? 'wants to stay' : sh < -0.015 ? 'will test the market' : null; } });   // v117
    var C = ctx(st, t), picks = [];
    [S, S + 1].forEach(function (s) { var P = fo(st).picks[s]; if (P) for (var o in P) if (P[o] === t.id) picks.push({ s: s, orig: o, own: o === t.id }); });
    var gone = []; [S, S + 1].forEach(function (s) { var P = fo(st).picks[s]; if (P && P[t.id] !== t.id) gone.push({ s: s, to: P[t.id] }); });
    return { team: t, season: S, payroll: pay, cap: CAP, apron1: APRON1, apron2: APRON2, space: CAP - pay, tier: tr, tierInfo: TIERS[tr], tiers: TIERS,
      contracts: list, dead: dead, deadTotal: dead.reduce(function (s, d) { return s + d.amt; }, 0), nextPayroll: next, expiring: exp,
      big: list.slice(0, 3), budget: t.fo.budget, spend: budgetOf(st, t), market: t.fo.market, strat: C.strat, champ: C.champ, picks: picks, picksOut: gone, roster: rosterN(st, t), rosterMax: ROSTER_MAX, rosterMin: ROSTER_MIN };
  }
  function myContractView(st) {
    var c = st.player.contract; if (!c) return null;
    var me = { isMe: true, id: 'me' }, yl = yearsLeft(st, c), exp = expOf(st, me);
    return { amt: c.amt, start: c.start, end: c.end, yrs: yl, total: c.amt * Math.max(1, c.end - c.start + 1), rookie: !!c.rookie, opt: c.opt || null, team: H.team(st, c.team || st.player.teamId),
      exp: exp, max: maxFor(exp), maxLabel: maxLabel(exp), next6: Math.max(0, 6 - exp), next10: Math.max(0, 10 - exp),
      coins: coinsPerGame(st), role: myRole(st), market: round50(marketValue(st, me, 3)), expiring: yl <= 1 && st.phase !== 'offseason', tradeLock: tradeLocked(st) };
  }
  function relView(st) {
    if (!st.fo) return null;
    var r = relObj(st), t = H.myTeam(st);
    return { coach: { v: Math.round(r.coach.v), word: relWord(r.coach.v), name: t.coach && t.coach.name }, gm: { v: Math.round(r.gm.v), word: relWord(r.gm.v), name: t.gm && t.gm.name },
      log: r.log.slice(0, 8), role: myRole(st), clutch: clutchCall(st), minutes: Math.round(minutesBonus(st)), tradeReq: st.player.tradeReq || null };
  }
  function offseasonView(st) {
    var F = fo(st); if (!F || !F.off) return null;
    var off = F.off, me = { isMe: true, id: 'me' }, mine = off.mine || {};
    var offs = (off.offers.me || []).map(function (o) {
      var t = H.team(st, o.tid), C = ctx(st, t), F2 = fitOf(st, C, me);
      return { tid: o.tid, team: t, amt: o.amt, yrs: o.yrs, total: o.amt * o.yrs, opt: o.opt || null, own: !!o.own, raised: o.raised || null, prev: o.prev || null, why: o.why || null,
        role: roleWord(F2.slot), slot: F2.slot, champ: C.champ, strat: C.strat, rank: C.rank, gm: gmView(st, t), mood: o.mood || null, line: o.line || null, n: o.n || 0, canCounter: !(o.cday === off.day && off.stage === 'fa'),
        util: Math.round(offerUtility(st, me, o)), tier: TIERS[tierOf(C.pay + o.amt)].short };
    }).sort(function (a, b) { return b.amt - a.amt; });
    var market = F.pool.slice().sort(function (a, b) { return b.ovr - a.ovr; }).slice(0, 8).map(function (p) {
      var os = (off.offers[p.id] || []).slice().sort(function (a, b) { return b.amt - a.amt; });
      return { id: p.id, name: p.name, pos: p.pos, ovr: p.ovr, age: p.age, loy: LY().word(LY().of(p)), offers: os.length, top: os[0] ? { tid: os[0].tid, amt: os[0].amt, yrs: os[0].yrs } : null };
    });
    var today = F.log.filter(function (e) { return e.s === st.season && e.ph === 'off'; }).slice(0, 40);
    var gone = (off.gone || []).map(function (g) { return { team: H.team(st, g.tid), why: g.why, day: g.day }; });
    return { stage: off.stage, day: off.day, days: FA_DAYS, gone: gone, mine: { fa: !!mine.fa, signed: !!mine.signed, under: !!mine.under, cut: mine.cut || null, ask: mine.ask || null },
      offers: offs, market: market, moves: today, draft: F.lastDraft && F.lastDraft.s === st.season ? F.lastDraft.picks : [], contract: myContractView(st),
      max: maxFor(expOf(st, me)), maxLabel: maxLabel(expOf(st, me)), exp: expOf(st, me), marketValue: round50(marketValue(st, me, 3)), notice: F.notice.slice(), team: H.myTeam(st), gm: gmView(st, H.myTeam(st)) };
  }
  function takeNotices(st) { var F = st.fo; if (!F) return []; var n = F.notice.slice(); F.notice = []; return n; }
  function movesView(st, n) { var F = st.fo; return F ? F.log.slice(0, n || 60) : []; }
  function playerContract(st, id) {
    var p = id === 'me' ? { isMe: true, id: 'me' } : H.findAny(st, id); if (!p) return null;
    var c = ctOf(st, p); if (!c) return null;
    return { amt: c.amt, yrs: yearsLeft(st, c), end: c.end, rookie: !!c.rookie, opt: c.opt || null };
  }
  // coins you are paid per game: tied to the real salary so the shop economy keeps its feel
  function coinsPerGame(st) { var c = st.player.contract; var m = (c && c.amt ? c.amt : MIN_SAL) / 1000; return Math.round(28 + m * 1.4); }
  function leagueFinance(st) {
    ensure(st);
    return st.league.teams.map(function (t) { var p = payroll(st, t); return { team: t, payroll: p, tier: tierOf(p), gm: gmType(t.gm).name }; }).sort(function (a, b) { return b.payroll - a.payroll; });
  }

  var FO = {
    MODEL: FO_MODEL, CAP: CAP, APRON1: APRON1, APRON2: APRON2, MAX_ROOKIE: MAX_ROOKIE, MAX_STD: MAX_STD, MAX_6: MAX_6, MAX_10: MAX_10,
    MIN_SAL: MIN_SAL, OVERCAP_FA: OVERCAP_FA, ROSTER_MIN: ROSTER_MIN, ROSTER_MAX: ROSTER_MAX, FA_DAYS: FA_DAYS, TIERS: TIERS, GM_TYPES: GM_TYPES,
    bind: function (h) { H = h; },
    ensure: ensure, curS: curS, payroll: payroll, tierOf: tierOf, maxFor: maxFor, rookieScale: rookieScale, _draftValue: draftValue, _posNeeds: posNeeds, _ctx: ctx, yearsLeft: yearsLeft,
    sitters: sitters, _utility: offerUtility, budgetOf: budgetOf, _shot: function (st, t) { return shotOf(ctx(st, t), t.gm); }, _level: level, _wants: wantsOf, _cut: cutShare,
    marketFor: marketFor, canSignFA: canSignFA, tradeLegal: tradeLegal, marketValue: marketValue, worth: worth, ovrValue: ovrValue, gmType: gmType,
    myRole: myRole, minutesBonus: minutesBonus, clutchCall: clutchCall, coachTrust: coachTrust, coinsPerGame: coinsPerGame,
    afterMyGame: afterMyGame, onTrain: onTrain, leagueGame: leagueGame, trustEdge: trustEdge, onRest: onRest, afterWeek: afterWeek, deadlineWeek: deadlineWeek,
    openOffseason: openOffseason, nextDay: nextDay, finishOffseason: finishOffseason, myAct: myAct,
    extensionView: extensionView, extensionAct: extensionAct, requestTrade: requestTrade, tradeLocked: tradeLocked, seasonsWithTeam: seasonsWithTeam,
    gmView: gmView, financeView: financeView, myContractView: myContractView, relView: relView, offseasonView: offseasonView,
    lotteryView: lotteryView, lotterySeen: lotterySeen, _lotteryOdds: lotteryOdds, _draftOrder: draftOrder, _pickWorth: pickWorth,
    loyaltyView: loyaltyView, _askOuts: askOuts, _stayShare: stayShare,
    takeNotices: takeNotices, movesView: movesView, playerContract: playerContract, leagueFinance: leagueFinance, fmtM: fmtM, relWord: relWord, relAdj: relAdj, offerUtility: offerUtility,
    _tradeWindow: tradeWindow, _ctxBump: bump, _addToTeam: addToTeam, _removeFromTeam: removeFromTeam, _setContract: setContract, _boardValue: boardValue, audit: function (a) { AUDIT = a; }
  };
  if (typeof window !== 'undefined') window.HR.FO = FO;
  if (typeof module !== 'undefined' && module.exports) module.exports = FO;
})();
