// Hardwood Rise — HR.Dynamite (v21, Shine): the brain of DYNAMITE, the league's nightly studio show.
// Four analysts sit at the desk before and after every one of your games and argue about the league you are playing in:
//   DEACON SHAW  ("The Final Word")  blunt, loud, exact numbers, never backs down
//   TRIPP LANGLEY ("The Contrarian") never played, impossible to predict, real stats in the wrong context, strange metaphors
//   BIG TONE     (four rings)        sensible takes, the funniest man at the desk, food-based one-liners
//   DUKE PRUITT  (zero rings)        loud, loose with words, easy to make fun of, gives as good as he gets
// Plain JS, no DOM: also require()-able in Node. This module only WRITES the episode (a list of beats) from the real
// state of the career (standings, box scores, season averages, the night's slate) and keeps the show's memory in
// `st.dyn` (picks, records, running jokes, grudges, receipts). studio.js stages it and ui.js plays it.
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined';
  if (isBrowser) window.HR = window.HR || {};
  var nodeSim = null;
  function SimMod() {
    if (isBrowser) return window.HR.Sim || null;
    if (nodeSim === null) { try { nodeSim = require('./sim.js'); } catch (e) { nodeSim = false; } }
    return nodeSim || null;
  }

  // ------------------------------------------------------------------ small tools
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function strHash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mkRng(seed) {
    var x = (seed >>> 0) || 1;
    var f = function () { x = (x + 0x6D2B79F5) >>> 0; var t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return {
      f: f,
      int: function (a, b) { return a + Math.floor(f() * (b - a + 1)); },
      pick: function (a) { return a[Math.floor(f() * a.length)]; },
      chance: function (p) { return f() < p; },
      gauss: function () { return (f() + f() + f() - 1.5) * 2; },
      shuffle: function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(f() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    };
  }
  function r1(x) { return Math.round(x * 10) / 10; }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  var NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
  function numW(n) { return n >= 0 && n <= 20 ? NUMW[n] : String(n); }
  function cap1(s) { s = String(s); return s.charAt(0).toUpperCase() + s.slice(1); }
  function ordW(n) { return ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n] || (n + 'th'); }
  function ord(n) { var v = n % 100, s = (v >= 11 && v <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); return n + s; }
  function posWord(p) { return { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' }[p] || 'player'; }
  function htStr(inches) { inches = Math.round(inches || 78); return Math.floor(inches / 12) + "'" + (inches % 12) + '"'; }
  function htSay(inches) { inches = Math.round(inches || 78); var f = Math.floor(inches / 12), i = inches % 12; return i ? numW(f) + '-' + numW(i) : numW(f) + ' feet'; }

  // ------------------------------------------------------------------ the desk
  // Seats run left to right as the wide shot sees them. Looks are original 8-bit characters (sprites.js `analyst`).
  var CAST = {
    tone: { id: 'tone', seat: 0, name: 'BIG TONE', full: 'Antoine "Big Tone" Mabry', short: 'Tone', sub: '4X CHAMPION · CENTER', color: '#8f5bff', pitch: 96, ms: 36, stop: 220 },
    deac: { id: 'deac', seat: 1, name: 'DEACON SHAW', full: 'Deacon Shaw', short: 'Deacon', sub: 'THE FINAL WORD', color: '#ff4a3d', pitch: 172, ms: 26, stop: 170 },
    tripp: { id: 'tripp', seat: 2, name: 'TRIPP LANGLEY', full: 'Tripp Langley', short: 'Tripp', sub: 'THE CONTRARIAN', color: '#2ec4b6', pitch: 262, ms: 28, stop: 180 },
    duke: { id: 'duke', seat: 3, name: 'DUKE PRUITT', full: 'Duke Pruitt', short: 'Duke', sub: 'HALL OF FAMER · 0 RINGS', color: '#ffb02e', pitch: 124, ms: 34, stop: 210 }
  };
  var WHO = ['deac', 'tripp', 'tone', 'duke'];
  function nm(w) { return CAST[w].short; }

  // ------------------------------------------------------------------ memory (st.dyn, saved with the career)
  var MEM_V = 1;
  function memOf(st) {
    var m = st.dyn;
    if (!m || m.v !== MEM_V) m = st.dyn = { v: MEM_V };
    m.eps = m.eps || 0;                    // episodes written so far
    m.rec = m.rec || {}; m.all = m.all || {}; m.run = m.run || {};   // picks: this season [w, l], all time [w, l], current run (+ right / - wrong)
    WHO.forEach(function (w) { m.rec[w] = m.rec[w] || [0, 0]; m.all[w] = m.all[w] || [0, 0]; m.run[w] = m.run[w] || 0; });
    m.used = m.used || {};                 // line hash -> episode it was last said in
    m.seg = m.seg || {};                   // rotating segment -> episode it last ran in
    m.tl = m.tl || {};                     // team -> this season's results [opp, home, us, them]
    m.tlS = m.tlS || 0;                    // the season those results belong to
    m.bias = m.bias || {};                 // who loves and hates whom (set once, see biasOf)
    m.me = m.me || null;                   // each analyst's opinion of you, -2 .. +2
    m.takes = m.takes || [];               // statements on the record, to be thrown back later
    m.gag = m.gag || {};                   // running jokes: counters and the last strange noun Tripp used
    m.big = m.big || [];                   // the season's biggest nights [pid, name, pts, week, teamId]
    m.cone = m.cone || null;               // who has to wear the cone on the next show, and why
    m.seen = m.seen || {};                 // episode keys already watched (pre / post)
    return m;
  }
  function resetSeason(st, m) {
    if (m.tlS === st.season) return;
    m.tlS = st.season; m.tl = {}; m.big = [];
    if (m.sRec !== st.season) { m.last = m.sRec ? { season: m.sRec, rec: JSON.parse(JSON.stringify(m.rec)) } : m.last || null; WHO.forEach(function (w) { m.rec[w] = [0, 0]; m.run[w] = 0; }); m.sRec = st.season; }
    m.takes = (m.takes || []).filter(function (t) { return t.keep; });
    m.pre = null; m.post = null; m.title = null; m.mid = 0;
  }

  // ------------------------------------------------------------------ facts: everything the desk can know tonight
  function lineOf(arr) {   // a stats array in STAT_KEYS order -> a small object
    if (!arr) return null;
    return { min: arr[2], pts: arr[3], oreb: arr[4], reb: arr[5], ast: arr[6], stl: arr[7], blk: arr[8], tov: arr[9], fgm: arr[10], fga: arr[11], tpm: arr[12], tpa: arr[13], ftm: arr[14], fta: arr[15] };
  }
  function Facts(st, S, m) {
    var F = { st: st, S: S, T: {}, order: [], P: {} };
    var table = S.standings(st), me = st.player, myT = me.teamId;
    var cut = 99; try { cut = S.superCut(st); } catch (e) { cut = 99; }
    F.week = (function () { var g = S.nextGame(st); return g ? g.week : (st.schedule ? st.schedule.length : 82); })();
    F.gmax = 0; table.forEach(function (r) { F.gmax = Math.max(F.gmax, r.w + r.l); });
    F.early = F.gmax < 3;                  // the season has barely started: talk about last year and reputations
    // players
    function pf(p, t, isMe) {
      var src = isMe ? me : p, id = isMe ? 'me' : p.id;
      if (F.P[id]) return F.P[id];
      var cur = S.seasonAvg(st, src), prev = null;
      if (src.cx && src.cx.length) { var row = src.cx[src.cx.length - 1]; if (row && row.r && row.r[0]) prev = S.lineAvg(row.r); }
      var parts = String(src.name || '').split(' ');
      var o = { id: id, isMe: !!isMe, p: src, t: t, name: src.name, first: src.first || parts[0], last: src.last || (parts.length > 1 ? parts[parts.length - 1] : src.name),
        nick: src.nickname || null, pos: src.pos || src.position || 'SF', ovr: isMe ? S.ovr(me) : (p.ovr || 60), ht: (src.look && src.look.heightIn) || 78, wt: (src.look && src.look.weightLb) || 210,
        age: src.age || 25, sup: isMe ? S.ovr(me) >= cut : !!p.superstar, as: src.as || 0, rings: src.rings || 0, yrs: src.yrs || 0,
        a: cur, prev: prev, g: cur ? cur.g : 0, arch: (src.archetype && (src.archetype.base || src.archetype.name)) || '', origin: src.origin || 'normal' };
      if (isMe) { try { var h = S.myHonors(st); o.as = h.asAll || 0; o.rings = h.ringsAll || 0; o.yrs = h.yrs || 0; } catch (e) { /* optional */ } }
      // recent games, latest first
      var rec = [];
      if (isMe) { (st.gameLog || []).forEach(function (g) { if (g.s === st.season && g.line && !g.sat) rec.unshift({ win: g.us > g.them, opp: g.opp, L: lineOf(g.line) }); }); rec = rec.slice(0, 5); }
      else (src.gl || []).forEach(function (g) { if (g[0] === st.season) rec.push({ win: !!g[4], opp: g[2], L: lineOf(g.slice(7)) }); });
      o.rec = rec; o.lastG = rec[0] || null;
      o.l3 = rec.length >= 3 ? (rec[0].L.pts + rec[1].L.pts + rec[2].L.pts) / 3 : null;
      o.ppg = cur ? cur.pts : prev ? prev.pts : null;
      o.say = o.last;
      F.P[id] = o; return o;
    }
    F.pf = pf;
    table.forEach(function (r, i) {
      var t = r.team, log = (m.tl && m.tl[t.id]) || null, g = t.w + t.l;
      if (!log || !log.length) {   // an older save: rebuild the last few results from the best player's game log
        log = [];
        var src = t.roster[0];
        (src && src.gl || []).forEach(function (x) { if (x[0] === st.season && !x[1]) log.unshift([x[2], x[3], x[5], x[6]]); });
      }
      var pfS = 0, paS = 0, hw = 0, hl = 0, aw = 0, al = 0, streak = 0, l5 = 0, n5 = 0, h2h = {};
      log.forEach(function (x, k) {
        var w = x[2] > x[3]; pfS += x[2]; paS += x[3];
        if (x[1]) { if (w) hw++; else hl++; } else { if (w) aw++; else al++; }
        streak = w ? (streak > 0 ? streak + 1 : 1) : (streak < 0 ? streak - 1 : -1);
        if (k >= log.length - 5) { n5++; if (w) l5++; }
        (h2h[x[0]] = h2h[x[0]] || []).push([x[2], x[3], x[1], k]);
      });
      var n = log.length;
      var tf = { t: t, id: t.id, name: t.name, city: t.city, abbr: t.abbr, full: t.city + ' ' + t.name, color: t.primary, w: t.w, l: t.l, g: g, pct: g ? t.w / g : 0.5, rank: i + 1,
        rating: t.rating, log: log, n: n, pf: n ? pfS / n : null, pa: n ? paS / n : null, diff: n ? (pfS - paS) / n : 0, hw: hw, hl: hl, aw: aw, al: al, streak: streak, l5: l5, n5: n5, h2h: h2h,
        rec: t.w + '-' + t.l, coach: t.coach || null, mine: t.id === myT, titles: (t.titles || []).length, conf: t.conf || (S.confOf ? S.confOf(t.id) : '') };
      // the roster, biggest names first: scorers once there are numbers, ratings before that
      var ps = t.roster.map(function (p) { return pf(p, tf, false); });
      if (tf.mine) ps.push(pf(null, tf, true));
      var w8 = function (x) { return (x.a && x.g >= Math.max(1, Math.floor(g / 3)) ? x.a.pts * 2.2 + 30 : x.prev ? x.prev.pts * 1.6 + 20 : 0) + x.ovr * 0.9 + (x.sup ? 6 : 0); };
      ps.sort(function (a, b) { return w8(b) - w8(a); });
      tf.ps = ps; tf.star = ps[0]; tf.second = ps[1] || ps[0]; tf.third = ps[2] || ps[1] || ps[0];
      tf.sups = ps.filter(function (x) { return x.sup; });
      tf.byPos = {}; ps.slice().sort(function (a, b) { return b.ovr - a.ovr; }).forEach(function (x) { if (!tf.byPos[x.pos]) tf.byPos[x.pos] = x; });
      tf.big = ps.filter(function (x) { return x.pos === 'C' || x.pos === 'PF'; }).sort(function (a, b) { return b.ovr - a.ovr; })[0] || tf.star;
      tf.reb = 0; tf.ast = 0; ps.slice(0, 8).forEach(function (x) { if (x.a) { tf.reb += x.a.reb || 0; tf.ast += x.a.ast || 0; } });
      F.T[t.id] = tf; F.order.push(tf);
    });
    // v64: place in the conference (seeds 1-6 in, 7-10 play-in)
    var cn = {}; F.order.forEach(function (tf) { cn[tf.conf] = (cn[tf.conf] || 0) + 1; tf.crank = cn[tf.conf]; });
    // strength of schedule: the combined record of everyone they have played
    F.order.forEach(function (tf) {
      var ow = 0, ol = 0; tf.log.forEach(function (x) { var o = F.T[x[0]]; if (o) { ow += o.w; ol += o.l; } });
      tf.ow = ow; tf.ol = ol; tf.sos = ow + ol ? ow / (ow + ol) : 0.5;
    });
    F.my = F.T[myT]; F.me = F.P.me || pf(null, F.my, true);
    // league-wide ranks for offence / defence
    var byPf = F.order.filter(function (x) { return x.pf != null; }).slice().sort(function (a, b) { return b.pf - a.pf; });
    var byPa = F.order.filter(function (x) { return x.pa != null; }).slice().sort(function (a, b) { return a.pa - b.pa; });
    byPf.forEach(function (x, i) { x.offRank = i + 1; }); byPa.forEach(function (x, i) { x.defRank = i + 1; });
    var all = []; Object.keys(F.P).forEach(function (k) { all.push(F.P[k]); });
    F.best = all.slice().sort(function (a, b) { return b.ovr - a.ovr; });
    F.scorers = all.filter(function (x) { return x.a && x.g >= Math.max(1, Math.floor(F.gmax / 2)); }).sort(function (a, b) { return b.a.pts - a.a.pts; });
    return F;
  }

  // ------------------------------------------------------------------ the writer's tools
  function Ctx(st, S, kind, key) {
    var m = memOf(st); resetSeason(st, m);
    var c = { st: st, S: S, m: m, kind: kind, key: key, R: mkRng(strHash('dyn:' + kind + ':' + key + ':' + (st.player.name || ''))), beats: [], ep: m.eps, usedNow: [], fx: [], said: {}, saidN: {} };
    c.F = Facts(st, S, m);
    return c;
  }
  function fill(t, v) { return String(t).replace(/\{(\w+)\}/g, function (_, k) { return v && v[k] != null ? v[k] : '{' + k + '}'; }); }
  // one line out of a pool: of three drawn at random, the one this desk has gone longest without saying
  function choose(c, pool) {
    if (typeof pool === 'string') return pool;
    if (pool.length === 1) return pool[0];
    var best = null, bestAge = -1;
    for (var i = 0; i < 4; i++) {
      var t = pool[Math.floor(c.R.f() * pool.length)], h = strHash(t).toString(36), last = c.m.used[h];
      var age = c.said[h] ? -1 : last == null ? 1e6 + c.R.f() : c.ep - last + c.R.f();
      if (age > bestAge) { bestAge = age; best = t; }
    }
    c.said[strHash(best).toString(36)] = 1;
    return best;
  }
  // small grammar repairs after the blanks are filled: a/an, plural possessives, "1 assists"
  function tidy(t) {
    return t.replace(/\b([Aa]) (\*?)(?=(?:[aeioAEIO]|8|11\b|18\b|u(?!ni|se|su))(?!one\b|once\b|one-))/g, function (_, a, s) { return a + 'n ' + s; })
      .replace(/([a-z])s's\b/g, "$1s'")
      .replace(/(^|[^0-9.])(1|[Oo]ne) (assists|rebounds|points|threes|turnovers|wins|losses|games|steals|blocks|stops|boards|dimes)\b/g, function (_, p, n, w) { return p + n + ' ' + (w === 'losses' ? 'loss' : w.slice(0, -1)); });
  }
  // say(c, who, pool, vars, opts): opts = { to, m: mood, g: gesture, cut, rx, gfx, cam, sfx }
  function say(c, who, pool, vars, o) {
    var t = fill(choose(c, pool), vars || {});
    t = tidy(t);
    t = t.replace(/(^|[.!?…] |— )([a-z])/g, function (_, a, b) { return a + b.toUpperCase(); });
    var b = { w: who, t: t };
    if (o) for (var k in o) if (o[k] != null) b[k] = o[k];
    c.beats.push(b); c.last = b; return b;
  }
  function gfx(c, g) { c.beats.push({ gfx: g }); }
  function others(w) { return WHO.filter(function (x) { return x !== w; }); }
  // numbers, the way each of them would say them
  function ppgSay(who, v) {
    if (v == null) return 'plenty';
    if (who === 'tone') return 'like ' + Math.round(v);
    if (who === 'duke') return v >= 28 ? 'about thirty' : v >= 23 ? "twenty-somethin'" : v >= 18 ? 'around twenty' : v >= 13 ? 'fifteen or so' : 'a few';
    return f1(v);
  }
  function recSay(tf) { return tf.w + '-' + tf.l; }
  function recW(w, l) { return w + '-and-' + l; }
  function dukeName(c, x) {   // Duke and names: long ones lose
    var n = x.last;
    if (x.isMe) return x.first;
    if (n.length >= 8 || /[^A-Za-z]/.test(n)) { var h = strHash(n) % 4; return h === 0 ? 'that ' + x.first + ' fella' : h === 1 ? n.slice(0, 3) + "-somethin'" : h === 2 ? 'ol\' number ' + (x.p.number != null ? x.p.number : 'whatever') : x.first; }
    return n;
  }
  function callOf(c, x) { return x.sup && x.nick && c.R.chance(0.3) ? x.nick : x.last; }

  // ------------------------------------------------------------------ who loves and hates whom (set once, then kept)
  function biasOf(c) {
    var b = c.m.bias, F = c.F, R = mkRng(strHash('bias:' + (c.st.player.name || '') + ':' + (c.m.tlS || 1)));
    var league = F.best.filter(function (x) { return !x.isMe; });
    var ok = function (id) { return id && F.P[id] && !F.P[id].isMe; };
    if (!ok(b.nemesis)) b.nemesis = league[0] ? league[0].id : null;                               // Tripp's target: the best player alive
    if (!ok(b.boy)) { var top = league.slice(1, 6); b.boy = top.length ? R.pick(top).id : null; }   // Deacon's golden boy
    if (!ok(b.guy)) {                                                                               // Tripp's guy: a perfectly ordinary starter
      var mid = league.filter(function (x) { return x.ovr >= 66 && x.ovr <= 75 && x.t.ps.indexOf(x) < 6 && !x.t.mine && !x.sup; });
      b.guy = mid.length ? R.pick(mid).id : (league[40] || league[league.length - 1] || {}).id || null;
    }
    if (!ok(b.big)) { var bigs = league.filter(function (x) { return x.pos === 'C'; }); b.big = bigs.length ? bigs[0].id : null; }   // Tone's favourite big man
    if (!b.old || !F.T[b.old]) { var ts = F.order.filter(function (t) { return !t.mine; }); b.old = R.pick(ts).id; }                 // Duke's old team
    if (!c.m.me) {
      var o = c.st.player.origin || 'normal';
      c.m.me = o === 'c_chosen' ? { deac: 1, tripp: -2, tone: 0, duke: 1 } : o === 'c_liga' ? { deac: -1, tripp: 2, tone: 0, duke: -1 } : { deac: 0, tripp: R.chance(0.5) ? -1 : 1, tone: 1, duke: 0 };
    }
    return b;
  }

  // ------------------------------------------------------------------ games and picks
  function Game(c, hId, aId, mine) {
    var F = c.F, h = F.T[hId], a = F.T[aId]; if (!h || !a) return null;
    var po = c.st.phase === 'playoffs', p = 0.5; try { p = c.S.simOdds(c.st, h.t, a.t, true, po); } catch (e) { p = 0.5; }
    var G = { id: h.id + '-' + a.id, h: h, a: a, p: p, logit: Math.log(p / (1 - p)), mine: !!mine, po: po };
    G.fav = p >= 0.5 ? h : a; G.dog = p >= 0.5 ? a : h;
    var sups = h.sups.length + a.sups.length;
    G.big = (h.pct + a.pct) * 22 + (h.rating + a.rating) / 4 - Math.abs(G.logit) * 5 + sups * 3 + (h.rank <= 8 && a.rank <= 8 ? 6 : 0) + (h.h2h[a.id] ? 2 : 0);
    return G;
  }
  function other(G, tf) { return tf === G.h ? G.a : G.h; }
  function pickGame(c, who, G) {
    var R = mkRng(strHash('pick:' + c.key + ':' + G.id + ':' + who)), b = c.m.bias, e = G.logit, v;
    var form = (G.h.n5 ? G.h.l5 / G.h.n5 : 0.5) - (G.a.n5 ? G.a.l5 / G.a.n5 : 0.5), rec = G.h.pct - G.a.pct;
    var has = function (tf, id) { return id && c.F.P[id] && c.F.P[id].t === tf; }, side = function (id, k) { return has(G.h, id) ? k : has(G.a, id) ? -k : 0; };
    if (who === 'deac') v = e + form * 0.3 + R.gauss() * 0.42 + side(b.boy, 0.35) + (b.fraud === G.h.id ? -0.5 : b.fraud === G.a.id ? 0.5 : 0);
    else if (who === 'tone') v = e * 0.8 + R.gauss() * 0.66 + clamp((G.h.big.ovr - G.a.big.ovr) / 22, -0.5, 0.5) + side(b.big, 0.3);
    else if (who === 'duke') v = e * 0.45 + rec * 1.6 + R.gauss() * 0.9 + (b.old === G.h.id ? 0.8 : b.old === G.a.id ? -0.8 : 0) + 0.15;
    else v = -e * 0.35 + R.gauss() * 0.95 + side(b.guy, 1.6) - side(b.nemesis, 1.6);
    if (G.mine && c.m.me) v += (c.m.me[who] || 0) * 0.32 * (G.h.mine ? 1 : -1);
    return { t: v >= 0 ? G.h : G.a, conf: Math.abs(v) };
  }

  // ------------------------------------------------------------------ arguments: why X beats Y tonight, from the numbers
  function argsFor(c, G, X, Y) {
    var A = [], xs = X.star, ys = Y.star, F = c.F, n3 = X.n >= 3 && Y.n >= 3;
    if (X.g >= 3 && X.pct - Y.pct >= 0.1) A.push({ k: 'record', s: 0.3 + (X.pct - Y.pct) * 1.8 });
    if (X.streak >= 3) A.push({ k: 'streakW', s: 0.3 + X.streak * 0.1, n: X.streak });
    if (Y.streak <= -3) A.push({ k: 'streakL', s: 0.3 - Y.streak * 0.1, n: -Y.streak });
    if (xs.a && xs.g >= 2 && (!ys.a || xs.a.pts - ys.a.pts >= 2.5 || (xs.sup && !ys.sup))) A.push({ k: 'star', s: 0.4 + (xs.sup ? 0.25 : 0) + clamp((xs.a.pts - (ys.a ? ys.a.pts : 18)) / 20, 0, 0.4), p: xs });
    else if (!xs.a && xs.ovr - ys.ovr >= 3) A.push({ k: 'starRep', s: 0.45 + (xs.sup ? 0.2 : 0), p: xs });
    if (G.h === X) A.push(X.hw + X.hl >= 3 && X.hw > X.hl ? { k: 'home', s: 0.3 + (X.hw / (X.hw + X.hl) - 0.5) } : { k: 'home0', s: 0.22 });
    if (n3 && X.diff - Y.diff >= 4 && X.diff > 1) A.push({ k: 'diff', s: 0.3 + clamp((X.diff - Y.diff) / 20, 0, 0.5) });
    if (X.n >= 4 && X.defRank && X.defRank <= 5) A.push({ k: 'def', s: 0.5 - X.defRank * 0.04 });
    if (X.n >= 4 && X.offRank && X.offRank <= 5) A.push({ k: 'off', s: 0.5 - X.offRank * 0.04 });
    var h = X.h2h[Y.id]; if (h && h.length) { var lastM = h[h.length - 1]; if (lastM[0] > lastM[1]) A.push({ k: 'h2h', s: 0.5, m: lastM[0] - lastM[1] }); }
    if (xs.a && X.second.a && X.third.a && Y.second.a && Y.third.a && X.second !== xs && X.third !== X.second && X.second.a.pts + X.third.a.pts - Y.second.a.pts - Y.third.a.pts >= 5) A.push({ k: 'depth', s: 0.38 });
    if (X.big.ovr - Y.big.ovr >= 5 || (n3 && X.reb - Y.reb >= 4)) A.push({ k: 'size', s: 0.36 + clamp((X.big.ovr - Y.big.ovr) / 40, 0, 0.3), p: X.big });
    if (xs.l3 != null && xs.a && xs.l3 - xs.a.pts >= 3.5) A.push({ k: 'hot', s: 0.42, p: xs });
    if (G.a === X && X.aw + X.al >= 3 && X.aw > X.al) A.push({ k: 'road', s: 0.3 });
    if (X.rating - Y.rating >= 2) A.push({ k: 'talent', s: F.early ? 0.5 : 0.24 });
    A.push({ k: 'gut', s: 0.12 });
    return A;
  }
  var ARG_W = {
    deac: { record: 1.2, streakW: 1, streakL: 1, star: 1.3, starRep: 1.1, home: 0.9, home0: 0.5, diff: 1.3, def: 1.1, off: 1.1, h2h: 1.2, depth: 1, size: 0.8, hot: 1.1, road: 1, talent: 0.9, gut: 0.6 },
    tone: { record: 0.8, streakW: 0.9, streakL: 0.9, star: 1.1, starRep: 1, home: 0.9, home0: 0.8, diff: 0.7, def: 1, off: 0.8, h2h: 1, depth: 1, size: 1.7, hot: 1, road: 0.8, talent: 1, gut: 1 },
    duke: { record: 1.3, streakW: 1.2, streakL: 1.1, star: 1, starRep: 1, home: 1.1, home0: 1.1, diff: 0.4, def: 0.9, off: 0.9, h2h: 1.1, depth: 0.9, size: 1.3, hot: 1, road: 0.6, talent: 0.9, gut: 1.5 },
    tripp: {}
  };
  function pickArg(c, who, G, X, Y, used) {
    var A = argsFor(c, G, X, Y), W = ARG_W[who] || {}, best = null, bs = -1;
    A.forEach(function (a) { if (used && used[a.k]) return; var s = a.s * (W[a.k] == null ? 1 : W[a.k]) * (0.65 + c.R.f() * 0.7); if (s > bs) { bs = s; best = a; } });
    return best || { k: 'gut', s: 0.1 };
  }
  function argVars(c, who, G, X, Y, a) {
    var xs = (a && a.p) || X.star, ys = Y.star, n = (a && a.n) || 0;
    var v = { X: X.name, Y: Y.name, xr: recSay(X), yr: recSay(Y), xw: X.w, yw: Y.w, xwW: numW(X.w), H: G.h.name, A: G.a.name, city: G.h.city, week: numW(c.F.week),
      star: xs.isMe ? xs.last : callOf(c, xs), dstar: dukeName(c, xs), ystar: ys.last, ostar: xs.last, n: n, nW: numW(n),
      sppg: xs.a ? f1(xs.a.pts) : '', sppgR: xs.a ? Math.round(xs.a.pts) : '', sppgV: ppgSay('duke', xs.a ? xs.a.pts : null), sfg: xs.a && xs.a.fgp != null ? Math.round(xs.a.fgp) : '',
      srpg: xs.a ? f1(xs.a.reb || 0) : '', sapg: xs.a ? f1(xs.a.ast || 0) : '', l3: xs.l3 != null ? f1(xs.l3) : '', l3R: xs.l3 != null ? Math.round(xs.l3) : '',
      hrec: X.hw + '-' + X.hl, arec: X.aw + '-' + X.al, diff: f1(Math.abs(X.diff)), diffR: Math.round(Math.abs(X.diff)), pa: X.pa != null ? f1(X.pa) : '', pfv: X.pf != null ? f1(X.pf) : '', pfR: X.pf != null ? Math.round(X.pf) : '',
      defO: X.defRank ? cap1(ordW(X.defRank)) : '', offO: X.offRank ? cap1(ordW(X.offRank)) : '', hm: (a && a.m) || 0, hmR: (a && a.m) || 0,
      second: X.second.last, third: X.third.last, s2ppg: X.second.a ? f1(X.second.a.pts) : '', s3ppg: X.third.a ? f1(X.third.a.pts) : '',
      big: X.big.last, dbig: dukeName(c, X.big), bht: htSay(X.big.ht), pos: posWord(xs.pos), supN: numW(Math.max(3, Math.min(15, c.F.best.indexOf(xs) + 2))),
      sosrec: X.ow + '-' + X.ol };
    return v;
  }

  // ---- why X: the claim, in each voice
  var CLAIM = {
    record: {
      deac: ["The {X} are {xr}. The {Y} are {yr}. I don't need a telescope to see the difference. I need you to *look at the standings*.",
        "*{xr}*. That is not a hot start, that is an *identity*. The {X} know who they are. The {Y}, at {yr}, are still filling out the form.",
        "Number one: the {X} are {xr}. Number two: the {Y} are {yr}. There is no number three. I'm *done*."],
      tone: ["Yeah, the {X} got {xwW} wins. You don't trip and fall into {xwW} wins, nephew. I'm bein' real.",
        "Look at the record. {xr}. That's grown-man ball. The {Y}? {yr}. Uh-uh. That's a *learner's permit*."],
      duke: ["The {X} done won more games. Now I ain't no mathematician, but more is *more*.",
        "{xr} against {yr}. I done the math on a napkin. Napkin say {X}."] },
    streakW: {
      deac: ["The {X} have won {nW} in a row. *{nW}*. You do not bet against a team that has forgotten how to lose.",
        "{nW} straight for the {X}. That's not luck. Luck gets you two. *{nW}* is a problem for everybody else."],
      tone: ["The {X} won {nW} straight. When that train rollin', unc ain't finna be standin' on the tracks.",
        "{nW} in a row, baby. The {X} on that *all-you-can-eat* schedule right now, no cap."],
      duke: ["They done won {nW} in a row! You know how hard that is? I once lost {nW} straight at *bingo*.",
        "{nW} straight wins. I don't care if y'all playin' checkers, that's a whole lotta straight."] },
    streakL: {
      deac: ["The {Y} have dropped {nW} straight. That locker room is *leaking*, and nobody over there owns a bucket.",
        "{nW} losses in a row for the {Y}. At some point it's not a slump. It's a *lifestyle*."],
      tone: ["The {Y} lost {nW} in a row. That plane ride home? *Quiet*. I been on that plane. Nobody touchin' the snacks.",
        "{nW} straight L's for the {Y}. They walkin' in the gym like it's a dentist appointment, for real."],
      duke: ["The {Y} done lost {nW} straight. Them boys couldn't win a raffle if they bought every ticket.",
        "{nW} losses in a row! Lord. The {Y} colder than my ex-wife's lawyer."] },
    star: {
      deac: ["{star} is giving you {sppg} a night on {sfg} percent shooting. Who on the {Y} is guarding that? *Name him.* I'll wait.",
        "I have one question, and it's {star}. {sppg} points a game. The {Y} do not have an answer. They have a *prayer*.",
        "{sppg} points. {srpg} rebounds. {sapg} assists. That's {star} on an *average* night. His average night is their best night."],
      tone: ["{star} gettin' {sppgR} a night, somethin' like that. And he not even sweatin'. I watched him. Dry as toast.",
        "The {X} got {star}. The {Y} got… a *plan*. Yeah nah, I'm takin' the dude over the plan every time."],
      duke: ["{dstar} the best player on that floor. He score a bunch. Like, {sppgV}. That's my whole argument and I'm proud of it.",
        "You gotta have you a *guy*. The {X} got a guy. {dstar}! That's the guy, I'm tellin' you!"] },
    starRep: {
      deac: ["{star} is one of the {supN} best players alive. In week {week}, with nothing else to go on, I am taking the proven commodity.",
        "We haven't seen enough basketball to trust a number yet. So I'll trust my eyes. And my eyes say *{star}*."],
      tone: ["It's early. Nobody know nothin'. But I know {star} can hoop, and that travels. That's facts.",
        "Ain't no stats yet, so I'm ridin' with the best dude in the gym. That's {star}. Easy."],
      duke: ["It's too early for numbers, which is fine by me, 'cause I don't fool with numbers. I like {dstar}.",
        "{dstar}! I seen him over the summer. He looked *hungry*. Not like me hungry. Basketball hungry."] },
    home: {
      deac: ["And it's in {city}. The {X} are {hrec} in that building. You walk in there, you leave with a *loss* and a parking ticket.",
        "Home floor. Their crowd, their rims, their beds. The {X} are {hrec} at home, and that is not a coincidence."],
      tone: ["They {hrec} at home. Sleepin' in they own bed, eatin' they own cereal. That matters, I'm bein' real.",
        "It's in {city}. The {X} don't lose in {city} like that. {hrec}. That gym got *bad manners*."],
      duke: ["It's a home game! They {hrec} at home! Fans loud, popcorn fresh. Home team. Ain't nothin' to it.",
        "{city} a tough place to play. They booed me there once just for stretchin'. The {X} at home, all day long."] },
    home0: {
      deac: ["It's in {city}. Home floor still means something in this league, whether the analytics people like it or not."],
      tone: ["They at home. Own bed, own cereal, own rims. I'm takin' the home team. Say less."],
      duke: ["Home team! When in doubt, home team. First rule my daddy ever taught me. Second one was 'bout buffets."] },
    diff: {
      deac: ["The {X} are outscoring people by {diff} a night. That's not winning. That's *evictions*.",
        "Point differential: plus {diff}. That number does not lie, does not flatter, and does not care about your feelings."],
      tone: ["The {X} beatin' folks by like {diffR}. Starters got they feet in ice 'fore the fourth even start.",
        "They winnin' by {diffR} a night. That's garbage time by dessert. It's light work."],
      duke: ["When the {X} win, it ain't close. And when it ain't close, I ain't nervous. And when I ain't nervous, I eat good."] },
    def: {
      deac: ["The {X} give up {pa} points a game. {defO} in the league. You want to score on them? Bring a *lawyer*.",
        "{defO} in points allowed. {pa} a night. The {X} don't defend you, they *audit* you."],
      tone: ["That {X} defense nasty. Scorin' on them like tryin' to eat soup with a fork. It's not happenin'.",
        "The {X} guard you from the parkin' lot. Me? I'd have fouled out by the anthem."],
      duke: ["Defense win championships. I heard that somewhere. Never done it myself, but I heard it.",
        "The {X} play that sticky defense. Like when you sit in some gum. You ain't goin' nowhere."] },
    off: {
      deac: ["The {X} are putting up {pfv} a night, {offO} in this league. The {Y} would need a calculator and a *miracle* to keep up.",
        "{pfv} points a game. You are not out-scoring the {X}. You're just *attending*."],
      tone: ["The {X} put up like {pfR} a game. That scoreboard operator need a *raise*.",
        "They get {pfR} a night without even tryin'. With tryin'? Call the fire department."],
      duke: ["They score a whole lotta points. And whoever got the most points win. Look it up. That's in the rulebook.",
        "The {X} can flat-out score. Buckets on buckets. A bucket *store*, I tell you what."] },
    h2h: {
      deac: ["These teams have *met*. The {X} won by {hm}. Same players. Same coaches. You think the {Y} found {hm} points in the couch cushions?",
        "I watched the first one. {X} by {hm}. I don't need the sequel explained to me."],
      tone: ["They already played. {X} won by {hmR}. I don't need to see the sequel to know how the movie end.",
        "The {X} cooked 'em by {hmR} last time. The {Y} still got the bruise, on everything."],
      duke: ["They done whupped 'em once already! What changed? Nothin' changed. Maybe a haircut.",
        "The {X} beat 'em before and they gon' beat 'em again. That's what you call a *pattern*. I know one when I see one."] },
    depth: {
      deac: ["It's not just {star}. {second} is giving you {s2ppg}, {third} is giving you {s3ppg}. The {Y} have one man and a *rumor*.",
        "{star}, {second}, {third}. Three men who can hurt you. The {Y} run out of answers before the {X} run out of questions."],
      tone: ["The {X} come at you in waves. {star}, then {second}, then {third}. It's a buffet that fight back.",
        "You stop {star}, here come {second}. You stop {second}, here come {third}. You only got so many hands, bro."],
      duke: ["The {X} got a whole bunch of fellas. The {Y} got one fella. A bunch of fellas beat one fella. That's just a headcount."] },
    size: {
      deac: ["{big} is {bht}, and the {Y} have nobody, and I mean *nobody*, who can keep him off the glass.",
        "This game gets decided in the paint, and the paint belongs to {big}. The {Y} are renting."],
      tone: ["I look at {big}, then I look at who the {Y} got inside, and I see a grown man at a *daycare*.",
        "{big} down low against that front line? He finna eat. And unc know eatin'."],
      duke: ["You gotta rebound! The {X} got the big fella, {dbig}. Big fellas win. I was a big fella. Well. A *wide* fella.",
        "{dbig} gon' get every rebound. Both teams' rebounds. Rebounds from *other games*."] },
    hot: {
      deac: ["{star}, last three games: {l3} a night. He is not hot. He is *on fire and refusing water*.",
        "{l3} a game over his last three. When a great player gets like this, you don't analyze it. You *evacuate*."],
      tone: ["{star} been cookin' lately. {l3R} a night his last few. You don't walk up in the kitchen when the chef got the knives out.",
        "{star} in one of them zones right now. Rim lookin' like a hula hoop to him. He different."],
      duke: ["{dstar} hot right now. When you hot, you hot. When you not, you Tone at the free-throw line.",
        "{dstar} can't miss lately! Shoot, I'd let him do my taxes."] },
    road: {
      deac: ["And don't hand me home court. The {X} are {arec} on the road. They *travel*.",
        "{arec} away from home. The {X} pack their defense in the carry-on."],
      tone: ["The {X} win on the road. {arec}. That's a real team. Fake teams only win at home. Like me at dominoes."],
      duke: ["The {X} win everywhere. Home, away, the parkin' lot. Don't make no difference."] },
    talent: {
      deac: ["On paper, and I have *read* the paper, the {X} have more talent at every spot that matters.",
        "Strip away the noise. Line them up, man for man. The {X} win that lineup card, and it isn't close."],
      tone: ["The {X} just got more dudes. I walked past both locker rooms. One of 'em look like a team. The other one look like a *bus stop*.",
        "Man for man, I like the {X}. More size, more shooters, better snacks on the bench probably. I'm bein' real."],
      duke: ["I like the {X}. They look good gettin' off the bus. That matters! You can tell a lot from a bus.",
        "The {X} just better. Don't ask me why. I looked at 'em and I *knew*."] },
    gut: {
      deac: ["I've watched both of these teams, and my eyes work. The {X} are *better*. I don't need a chart.",
        "Call it instinct. Call it twenty-two years of doing this. It's the {X}."],
      tone: ["I just like the {X} tonight. Sometimes you smell the cookin' before you see the plate, feel me?",
        "Somethin' tellin' me {X}. And I don't argue with the somethin'."],
      duke: ["My gut say {X}. And look at this gut. This gut got *experience*.",
        "I got a feelin' 'bout the {X}. Last time I had this feelin' I was right. Or I was hungry. One of the two."] }
  };

  // ---- "that proves nothing": the answer to each kind of claim. {O} is the team that was just argued for.
  var COUNTER = {
    record: {
      deac: ["The record? It's week {week}. Call me when that record has beaten somebody with a *pulse*.",
        "Wins against *who*? I've seen that schedule. It reads like a list of apologies."],
      tone: ["Record don't guard nobody, {to}. Unc seen plenty of pretty records get punched in the mouth.",
        "Uh-uh. Yeah nah. The standings don't check into the game, young fella."],
      duke: ["Wins is wins, but who they done played? My cousin's church team?",
        "Records is made to be broke. That's a sayin'. I'm pretty sure it apply here."] },
    recordSos: {
      deac: ["Wins against *who*? The teams the {O} have played are a combined {sosrec}. They've been beating up on the *junior varsity*."],
      tone: ["You seen who the {O} been playin'? Combined record {sosrec}. That's not a schedule, that's a *spa day*."],
      duke: ["The {O} ain't played nobody! {sosrec}, them other teams. I could go five hundred against that, and I'm fifty-eight."] },
    streakW: {
      deac: ["Streaks end. That's why we call them streaks and not *eternities*.", "A winning streak is just a loss that hasn't happened yet."],
      tone: ["Every streak I ever been on ended the night somebody said 'they can't lose.' You just jinxed 'em, {to}. That's on you."],
      duke: ["They *due* to lose. That's the law of averages. Learned that at the dog track."] },
    streakL: {
      deac: ["A team that has lost {nW} straight is a *desperate* team. And desperate is dangerous."],
      tone: ["Losin' streaks end too. Usually right when you start countin' on 'em."],
      duke: ["They can't lose forever! Shoot, even I won a playoff series once. *Once.*"] },
    star: {
      deac: ["One man. You're giving me *one man*. Last I checked, they let five of them on the floor.",
        "{ostar} is going to get his. He always gets his. And the {O} are going to *lose* while he gets it."],
      tone: ["{ostar} nice, I'm not gon' lie. But he gotta guard somebody too, and that's when the bill come due.",
        "One dude can't beat a team. I had help all four times. Don't tell nobody I said that."],
      duke: ["One fella can't do it all. I tried. Look at my trophy case. It's a *shelf*."] },
    home: {
      deac: ["Home court? The rim is ten feet in every building in America. I've measured."],
      tone: ["The crowd ain't got one rebound all season. I checked the box score. Yeah nah."],
      duke: ["I loved playin' on the road. Everybody boo you. Felt just like Thanksgivin' at my auntie's."] },
    diff: {
      deac: ["Point differential is what you brag about when you've been blowing out *bad teams*. Blowouts don't hang banners."],
      tone: ["They been beatin' up on tomato cans. This not a tomato can. This a whole *tomato*."],
      duke: ["Differential? I don't trust no stat I can't spell."] },
    def: {
      deac: ["Good defense. Against who? You hold a bad offense to ninety, congratulations. So does *traffic*."],
      tone: ["Defense cool till somebody start hittin' everything. Then it's just cardio."],
      duke: ["Defense is just offense you ain't enjoyin'."] },
    off: {
      deac: ["They score. Wonderful. They also give it right back. That's not a basketball team. That's a *toll booth*."],
      tone: ["Everybody score in this league. In my era you had to *earn* twelve. Can you get a stop, though, bro?"],
      duke: ["Scorin' easy. I scored plenty. Ask me how many rings it got me. Matter of fact, don't."] },
    h2h: {
      deac: ["That was then. Teams change. People heal. *Adjustments* get made. That's why they play it again."],
      tone: ["You beat a man once, he remember. He been thinkin' 'bout that one at red lights."],
      duke: ["It's hard to beat a team twice. Or is it three times? Whatever the number is, it's hard, I know that much."] },
    depth: {
      deac: ["Depth is for swimming pools. In the last two minutes I need a *closer*, not a committee."],
      tone: ["Depth is nice in the first half. In the fourth quarter, your eighth man holdin' a towel."],
      duke: ["A bunch of okay fellas still just okay. I done been to that barbecue."] },
    size: {
      deac: ["Size? Nobody is winning a game tonight by standing near the basket and being *tall*."],
      tone: ["Big don't mean good. I seen plenty of tall dudes who shoulda been lighthouses."],
      duke: ["Big fellas get tired. I know. I got tired walkin' out here."] },
    hot: {
      deac: ["He's hot? Good. Nobody stays hot. That's not basketball, that's *thermodynamics*."],
      tone: ["Hot streaks cool off. That's why unc never trusted a microwave."],
      duke: ["He due for a stinker. Everybody got a stinker in 'em. I had mine on national TV."] },
    soft: {
      deac: ["That's not an argument, {to}. That's a *feeling*. I deal in what I can see.", "I asked for a reason and you handed me a *mood*."],
      tone: ["That's a vibe, not a reason. But I respect the vibe.", "You ain't say nothin' just now, {to}. Sounded nice though."],
      duke: ["That don't even make sense, and I say stuff that don't make sense *for a livin'*."] },
    tripp: ["That's exactly what they *want* you to think, {to}.",
      "You're reading the stat sheet, {to}. I'm reading the *room*.",
      "Records. Streaks. Averages. {to}, you sound like a *thermostat*.",
      "Everything you just said is true, {to}, and that's what makes it so misleading.",
      "{to}, that's conventional wisdom. You know what else was conventional wisdom? *Leeches.*",
      "I've heard that argument before, {to}. From people who were wrong."]
  };
  var SOFT = { road: 1, talent: 1, gut: 1, home0: 1, starRep: 1 };
  function claim(c, who, G, X, Y, a, o) {
    var pool = (CLAIM[a.k] || CLAIM.gut)[who] || CLAIM.gut[who];
    var mood = who === 'deac' ? 'mad' : who === 'tone' ? 'smirk' : 'open';
    return say(c, who, pool, argVars(c, who, G, X, Y, a), Object.assign({ m: mood, g: who === 'deac' ? c.R.pick(['point', 'count', 'chop']) : who === 'duke' ? c.R.pick(['wide', 'shrug', 'up']) : c.R.pick(['lean', 'palm', 'point']) }, o || {}));
  }
  function counter(c, who, G, O, a, to, o) {
    var k = SOFT[a.k] ? 'soft' : a.k === 'home0' ? 'home' : a.k, v = argVars(c, who, G, O, other(G, O), a); v.O = O.name; v.to = nm(to);
    if (who === 'tripp') return say(c, who, COUNTER.tripp, v, Object.assign({ to: to, m: 'smirk', g: 'palm' }, o || {}));
    if (k === 'record' && O.n >= 4 && O.sos < 0.47) k = 'recordSos';
    var pool = (COUNTER[k] || COUNTER.soft)[who] || COUNTER.soft[who];
    return say(c, who, pool, v, Object.assign({ to: to, m: who === 'deac' ? 'mad' : 'flat', g: who === 'deac' ? 'chop' : 'palm' }, o || {}));
  }

  // ------------------------------------------------------------------ Tripp: real numbers, wrong context
  function signed(v) { return (v >= 0 ? 'plus ' : 'minus ') + f1(Math.abs(v)); }
  var TRIPP_STAT = {
    tiny: function (c, G, X, Y) {
      var s = X.star, g = s.lastG, y = Y.star, yg = y.lastG;
      if (g && g.L.fga >= 8 && g.L.fgm / g.L.fga >= 0.52) return fill("Last game, {star} shot {m}-for-{a}. That's {p} percent. Do that for an entire career and you are the greatest shooter who ever lived. I'm just reading the *trend*.", { star: s.last, m: g.L.fgm, a: g.L.fga, p: Math.round(100 * g.L.fgm / g.L.fga) });
      if (yg && yg.L.fga >= 8 && yg.L.fgm / yg.L.fga <= 0.4) return fill("{star} shot {p} percent in his last game. *{p}.* My mailman shoots {p} percent, and my mailman *delivers*.", { star: y.last, p: Math.round(100 * yg.L.fgm / yg.L.fga) });
      return null;
    },
    exact: function (c, G, X) {
      var s = X.star, win = null; s.rec.forEach(function (r) { if (r.win && !win) win = r; });
      if (!win) return null;
      var v = win.L.pts, w = 0, l = 0; s.rec.forEach(function (r) { if (r.L.pts === v) { if (r.win) w++; else l++; } });
      if (l) return null;
      return fill("The {X} are {w}-and-0 this season when {star} scores exactly {v}. *Exactly* {v}. You cannot argue with undefeated.", { X: X.name, w: w, star: s.last, v: v });
    },
    twins: function (c, G, X, Y) {
      if (X.n < 3 || Y.n < 3 || Y.diff <= X.diff) return null;
      var gap = Y.diff - X.diff, unit = gap <= 3.5 ? 'One *possession*' : gap <= 7 ? 'Two possessions and a free throw' : 'One bad quarter';
      return fill("The {Y} are {yd} a night. The {X} are {xd}. That's a gap of {gap} points. {unit}. These teams are *twins*, and one of the twins is being disrespected.", { X: X.name, Y: Y.name, yd: signed(Y.diff), xd: signed(X.diff), gap: f1(gap), unit: unit });
    },
    incomp: function (c, G, X, Y) {
      var p1 = X.third, p2 = Y.star, pairs = [['reb', 'stl', 'rebounds', 'steals'], ['ast', 'blk', 'assists', 'blocks'], ['reb', 'blk', 'rebounds', 'blocked shots']];
      if (!p1.a || !p2.a || p1 === X.star) return null;
      for (var i = 0; i < pairs.length; i++) {
        var q = pairs[(i + c.ep) % pairs.length], t1 = Math.round((p1.a[q[0]] || 0) * p1.g), t2 = Math.round((p2.a[q[1]] || 0) * p2.g);
        if (t1 > t2 && t1 >= 4) return fill("{p1} has more {s1} this season than {p2} has {s2}. {t1} to {t2}. *Think* about that. Really sit with it.", { p1: p1.name, p2: p2.name, s1: q[2], s2: q[3], t1: t1, t2: t2 });
      }
      return null;
    },
    hotel: function (c, G, X) {
      if (G.a !== X || X.aw + X.al < 2) return null;
      return X.aw >= X.al ? fill("The {X} are {r} on the road. You know what's on the road? *Hotels.* The {X} are a hotel team. Great pillows. Great focus.", { X: X.name, r: X.aw + '-' + X.al })
        : fill("The {X} are {r} on the road. Which means the road *owes* them. Hotels remember, {to}. Hotels keep score.", { X: X.name, r: X.aw + '-' + X.al, to: '{to}' });
    },
    never: function (c, G, X, Y) {
      if (X.h2h[Y.id] || c.F.early) return null;
      return fill("The {Y} have *never* beaten the {X} this season. Not once. Zero wins. Go look it up.", { X: X.name, Y: Y.name });
    },
    alpha: function (c, G, X, Y) {
      var L1 = X.name.charAt(0), L2 = Y.name.charAt(0); if (L1 === L2 || c.F.gmax < 3) return null;
      var a = [0, 0], b = [0, 0]; c.F.order.forEach(function (t) { var ch = t.name.charAt(0); if (ch === L1) { a[0] += t.w; a[1] += t.l; } if (ch === L2) { b[0] += t.w; b[1] += t.l; } });
      if (a[0] * (b[0] + b[1]) <= b[0] * (a[0] + a[1])) return null;
      return fill("Teams that start with the letter {L1} are a combined {a} this season. The letter {L2}? {b}. It's right there in the *alphabet*.", { L1: L1, L2: L2, a: a[0] + '-' + a[1], b: b[0] + '-' + b[1] });
    },
    jersey: function (c, G, X) {
      var s = X.star, num = s.p.number; if (num == null || !s.a) return null;
      var sum = 0, n = 0; Object.keys(c.F.P).forEach(function (k) { var x = c.F.P[k]; if (x.p.number === num && x.a && x.g >= 2) { sum += x.a.pts; n++; } });
      if (n < 3) return null;
      return fill("{star} wears number {num}. There are {n} players in this league wearing {num}, and they average {avg} points a game. The number *itself* is in rhythm.", { star: s.last, num: num, n: numW(n), avg: f1(sum / n) });
    },
    height: function (c, G, X) {
      var s = X.star, m = 0, a = 0, n = 0; if (!s.a) return null;
      Object.keys(c.F.P).forEach(function (k) { var x = c.F.P[k]; if (x.ht === s.ht && x.a && x.g >= 2) { m += (x.a.fgm || 0) * x.g; a += (x.a.fga || 0) * x.g; n++; } });
      if (n < 4 || !a) return null;
      return fill("{star} is {ht}. Players who are exactly {ht} are shooting {p} percent in this league. *Exactly* {ht}. Half an inch taller and the whole thing collapses.", { star: s.last, ht: htSay(s.ht), p: f1(100 * m / a) });
    },
    age: function (c, G, X, Y) {
      var sum = function (t) { var s = 0; t.ps.slice(0, 5).forEach(function (x) { s += x.age; }); return s; }, a = sum(X), b = sum(Y);
      if (a === b) return null;
      return a > b ? fill("The {X}'s top five are a combined {a} years old. The {Y}? {b}. That is {d} extra years of *knowing things*.", { X: X.name, Y: Y.name, a: a, b: b, d: numW(a - b) })
        : fill("The {X}'s top five are a combined {a} years old. The {Y}? {b}. That's {d} fewer years of *bad habits*.", { X: X.name, Y: Y.name, a: a, b: b, d: numW(b - a) });
    }
  };
  var TRIPP_META = [
    { n: 'lasagna', food: 1, t: "The {X} are a *lasagna*, {to}. Layers. You cannot beat layers with a fork. You need a spatula, and the {Y} do not own a spatula." },
    { n: 'canoe', t: "I had a dream last night. I was a *canoe*. And in the dream, the {X} won by nineteen. I don't question the canoe." },
    { n: 'sprinkler', t: "You know what {ystar} reminds me of? My neighbor's *sprinkler*. Starts strong, hits everything, then just… rotates away from the problem." },
    { n: 'petting zoo', t: "This league is a *petting zoo*, and the {X} are the one goat that bites. Nobody wants to say it. I'll say it." },
    { n: 'boat', t: "The {Y} are my uncle Gary's *boat*. Gorgeous in the driveway. Has never, not once, touched water." },
    { n: 'parked car', t: "{ystar} couldn't guard a *parked car*. In a one-car garage. If the car was also tired." },
    { n: 'soup', food: 1, t: "The {Y} are *soup*, {to}. And the {X} are a fork. I know that sounds bad for the fork. But ask yourself who leaves the table hungry." },
    { n: 'elevator', t: "The {X} are an *elevator* with one button. Everybody laughs at the one button. But you always know where you're going." },
    { n: 'haunted waterbed', t: "Playing the {X} is like sleeping on a *haunted waterbed*. Nothing technically happens to you. But you wake up different." },
    { n: 'raccoon', t: "{star} plays like a *raccoon* in a garage. You don't know how he got in, you can't get him out, and somehow he's got your sandwich." },
    { n: 'umbrella', t: "The {Y} are an *umbrella* in a hurricane. Technically the right equipment. Look at them go." },
    { n: 'casserole', food: 1, t: "A basketball team is a *casserole*. Nobody knows what's in the {X}, and that's exactly why you can't stop eating it." },
    { n: 'lighthouse', t: "{ystar} is a *lighthouse*. Tall. Bright. Famous. Hasn't moved sideways since the day it was built." },
    { n: 'trampoline', t: "The {X} are a *trampoline* at a funeral. Is it appropriate? No. Is everybody watching? Yes." },
    { n: 'goose', t: "I watched a *goose* chase a man across a parking lot this morning. Total commitment. No plan. That's the {X}. I'm taking the goose." },
    { n: 'ceiling fan', t: "The {Y} are a *ceiling fan*. Lots of motion. Same spot. Stare long enough, you get dizzy and call it offense." },
    { n: 'burrito', food: 1, t: "The {X} are a gas station *burrito*, {to}. You know it's a bad idea. You know it. And three hours later, it has *won*." },
    { n: 'escalator', t: "When the {X} break down, they're still stairs. When the {Y} break down, they're an *escalator* that thinks it's an elevator. You're just stuck." },
    { n: 'pigeon', t: "{star} is a *pigeon*, and I mean that with love. You can't scare him, you can't feed him enough, and he will ruin your afternoon." },
    { n: 'scarecrow', t: "That {Y} defense is a *scarecrow*. It works until one crow figures it out. {star} is the crow." },
    { n: 'waffle', food: 1, t: "The {Y} are a *waffle*. All those little squares, and every single one of them is a hole." },
    { n: 'accordion', t: "The {X} play like an *accordion*. Is it beautiful? No. Does it get louder the harder you squeeze it? Every time." },
    { n: 'vending machine', t: "The {Y} are a *vending machine* that takes your dollar. The lights are on. The snacks are right there. And you are leaving with nothing." },
    { n: 'bagpipes', t: "{star} is *bagpipes*. You hear him before you see him, nobody asked for it, and by the end you're weirdly emotional." }
  ];
  var TRIPP_ANEC = [
    "My dentist, great hands by the way, told me this morning the {X} win tonight. He has been right about my *molars* for eleven years.",
    "I flipped a coin for this game. It landed on its *edge*. I'm taking that as the {X}.",
    "I asked my cab driver who wins tonight. He said he doesn't follow basketball. That is the unbiased analysis this desk is *missing*. He leaned {X}.",
    "I watched the {X} warm up from the hallway. Three of them were *stretching*. You can't teach that.",
    "I've been charting the {Y}'s body language during the anthem. It's *bad*, {to}. Slouching. Real slouching.",
    "My horoscope said 'trust the visitor.' Are the {X} the visitor? Spiritually, tonight, *everyone* is the visitor. So: the {X}.",
    "I called the hotel where the {Y} are staying. I asked how the ice machine was. They said 'fine.' *Fine.* Not great. The {X} by double digits.",
    "A child at the airport looked at me and said '{X}.' I had not asked. You don't ignore that."
  ];
  var VS_TRIPP = {
    stat: {
      deac: ["That is not a statistic. That is a *coincidence* wearing a necktie.",
        "I have been doing this for twenty-two years, and that is the single worst use of a number I have ever witnessed.",
        "You went and *found* that. You sat in a dark room, and you went looking for that, and you were *proud*.",
        "Tripp. Sir. That number is true, and it means *nothing*. You have weaponized arithmetic against the public.",
        "Who gave him the stat sheet? Who? I want *names*."],
      tone: ["Tripp, that's not a stat. That's a *riddle*.", "Man did all that homework just to fail the class. Crazy.",
        "Tripp lookin' at the stat sheet like it's one of them magic-eye posters."],
      duke: ["I ain't understand that, and for once it ain't my fault.", "Is that true? …It's true?! Well, it ain't got no business bein' true!",
        "See, that's why I don't read. You end up like *him*."] },
    meta: {
      deac: ["Did this man just say *{noun}*? On television? My mother watches this show.",
        "A {noun}. He said a *{noun}*. I prepared for this. I read. I watched film. And I get a *{noun}*.",
        "I don't know what a {noun} has to do with basketball, and I refuse to learn.",
        "Every night. Every single night, I come to work, and this man hits me with *{noun}*."],
      tone: ["Man said {noun}. Somebody check his coffee.", "Tripp out here talkin' like a fortune cookie that got wet.",
        "This why they don't let him near the players. He'd try to explain the {noun} thing and somebody'd get hurt.",
        "A {noun}. Tripp, you ever touched a basketball? I'm askin' for real. With your *hands*."],
      duke: ["I done been hit in the head a lot and that *still* didn't make no sense.", "Tripp, I ain't the smartest fella up here, but brother. *Come on, now.*",
        "A {noun}? I had me one of those once. Didn't help me win nothin' neither."],
      dukeFood: ["Now I want {noun}. Thanks a lot, Tripp.", "Don't bring up {noun} unless you brought enough for the whole desk.",
        "Tripp said {noun} and I ain't heard a word since."] },
    anec: {
      deac: ["That is not a source! That is a *man you met*!", "We have scouts. We have film. We have forty years of data. And he's got *that*.",
        "I'd like the record to show I am at the same desk as this by contract, not by choice."],
      tone: ["That's the most Tripp thing Tripp ever said.", "And y'all pay him for that. Real money."],
      duke: ["See, I *like* that one. That's how I pick 'em too.", "Hey, that's 'bout as good as how I do it."] },
    never: { deac: ["They haven't *played* each other yet, Tripp! Zero wins? *Everybody* has zero wins!", "Because the game is *tonight*! That's what a schedule IS!"],
      tripp: ["And yet the stat stands.", "I notice you didn't dispute the number."] }
  };
  // Tripp makes his case for X. Returns what kind of thing he said.
  function trippCase(c, G, X, Y, to, o) {
    var R = c.R, gag = c.m.gag, v = { X: X.name, Y: Y.name, star: X.star.last, ystar: Y.star.last, to: nm(to || 'deac') }, kind, text, noun = null, food = 0;
    var roll = R.f();
    if (roll < 0.5) {
      var keys = R.shuffle(Object.keys(TRIPP_STAT)), recent = gag.ts || [];
      for (var i = 0; i < keys.length && !text; i++) { if (recent.indexOf(keys[i]) >= 0) continue; var t = null; try { t = TRIPP_STAT[keys[i]](c, G, X, Y); } catch (e) { t = null; } if (t) { text = t; kind = keys[i] === 'never' ? 'never' : 'stat'; c.fx.push(function (k) { return function (m) { m.gag.ts = (m.gag.ts || []).concat([k]).slice(-4); }; }(keys[i])); } }
    }
    if (!text && roll < 0.86) {
      var best = null, age = -1, said = gag.meta || {};
      for (var j = 0; j < 4; j++) { var mt = R.pick(TRIPP_META), a = c.saidN[mt.n] ? -1 : said[mt.n] == null ? 1e6 + R.f() : c.ep - said[mt.n] + R.f(); if (a > age) { age = a; best = mt; } }
      c.saidN[best.n] = 1; text = best.t; kind = 'meta'; noun = best.n; food = best.food || 0;
      c.fx.push(function (m) { m.gag.meta = m.gag.meta || {}; m.gag.meta[noun] = m.eps; m.gag.noun = noun; });
    }
    if (!text) { text = choose(c, TRIPP_ANEC); kind = 'anec'; }
    say(c, 'tripp', text, v, Object.assign({ to: to, m: kind === 'meta' ? 'smirk' : 'open', g: R.pick(['palm', 'point', 'lean', 'wide']) }, o || {}));
    return { kind: kind, noun: noun, food: food };
  }
  function vsTripp(c, who, tc) {
    var bank = VS_TRIPP[tc.kind === 'never' ? 'never' : tc.kind] || VS_TRIPP.stat, pool = bank[who];
    if (tc.kind === 'meta' && who === 'duke' && tc.food) pool = VS_TRIPP.meta.dukeFood;
    if (!pool) pool = VS_TRIPP.stat[who];
    say(c, who, pool, { noun: tc.noun || 'thing' }, { to: 'tripp', m: who === 'deac' ? 'mad' : who === 'tone' ? 'laugh' : 'shock', g: who === 'deac' ? c.R.pick(['wide', 'face', 'point']) : who === 'tone' ? 'lean' : 'shrug', rx: who === 'deac' ? { tone: 'laugh', duke: 'laugh' } : null });
    if (tc.kind === 'never' && who === 'deac') say(c, 'tripp', VS_TRIPP.never.tripp, {}, { to: 'deac', m: 'smirk', g: 'palm' });
  }

  // ------------------------------------------------------------------ the jokes they make about each other
  var ROAST = {
    'tone>duke': ["Duke, you got as many rings as a *bagel*. Just the one, and it's empty.",
      "Duke been makin' guarantees since before the three-point line. Still waitin' on one to cash.",
      "Don't listen to Duke. Duke thought the salary cap was a *hat*.",
      "Duke played sixteen years and the only thing he ever won was a hot dog eatin' contest. And he's *proud* of it.",
      "I got four rings, Duke. You want one? I got a spare. I use it to hold my napkins.",
      "Duke's scoutin' report on every team is the same word. 'Hungry.' And he ain't talkin' about them."],
    'duke>tone': ["Tone, you shot free throws like you was throwin' a microwave off a roof.",
      "Tone, the only thing you ever read was a menu.",
      "At least I could make a free throw. You shot fifty-two percent, Tone. *Coin flips* was embarrassed for you.",
      "Tone talkin' about defense. This man guarded the *buffet*.",
      "Four rings, and he needed a Hall of Famer next to him for every one. I could win four standin' next to a *bank*.",
      "Tone's so big, when he sits down the desk gets a new area code."],
    'deac>duke': ["Duke, I love you. I do. But listening to you break down a game is like watching a man parallel park a *boat*.",
      "Duke, did you watch the game, or did you watch the *halftime show*?",
      "Duke. My friend. That was not analysis. That was a *noise*."],
    'deac>tone': ["Tone, with all the respect four championships have earned you: *no*.",
      "You're a legend, Tone. Legends can be wrong. You are being a legend right now."],
    'tone>deac': ["Deacon, breathe. Your vein is doin' that thing again.",
      "Deacon yellin' like the {Y} owe him money.",
      "Somebody get Deacon some water. And a *hobby*.",
      "Deacon ain't blinked since the first segment. I been countin'."],
    'duke>deac': ["Deacon, you never set a screen in your life. You'd get knocked into next *Tuesday*.",
      "Calm down, Deacon, it's a basketball game, not a custody hearin'.",
      "Deacon talks so loud my *ancestors* got the take."],
    'tripp>deac': ["You're *emotional*, Deacon. I deal in facts. Uncomfortable ones.",
      "Deacon gets loud when he's losing. Listen to how loud he is.",
      "Volume is not an argument, Deacon. If it were, a leaf blower would host this show."],
    'tripp>tone': ["With respect to the former athletes at the desk: playing the game is the *worst* way to understand it.",
      "Tone *played* basketball. I've *thought* about it. One of those takes longer."],
    'tripp>duke': ["Duke, you're closer to my position than you know. You just got there by accident.",
      "Duke has the right answer and the wrong reasons. I prefer it the other way around."],
    'tone>tripp': ["Tripp, the closest you ever got to a locker room was a *storage unit*.",
      "Tripp got cut from his high school team. As the *mascot*.",
      "Tripp, I've had sneezes with more hoop knowledge than that.",
      "Y'all know Tripp's vertical leap? Me neither. Nobody ever seen him leave the ground."],
    'duke>tripp': ["Tripp never played a minute of nothin'. He got picked last for *jury duty*.",
      "Tripp, you ever been dunked on? No? Hang around after the show.",
      "Tripp's the only man I know who could lose a game of solitaire and blame the refs."],
    'deac>tripp': ["Tripp, I keep a list of every time you've been right. It fits on a *grain of rice*.",
      "I want everyone at home to know: I do not choose where I sit.",
      "Tripp, you are the reason people mute the television."]
  };
  function roast(c, from, to, vars) {
    var pool = ROAST[from + '>' + to]; if (!pool) return null;
    var lol = {}; others(from).forEach(function (w) { if (w !== to) lol[w] = 'laugh'; }); lol[to] = to === 'deac' ? 'mad' : to === 'tripp' ? 'flat' : 'shock';
    return say(c, from, pool, vars || {}, { to: to, m: from === 'deac' ? 'flat' : 'laugh', g: from === 'tone' ? 'lean' : 'point', rx: lol, sfx: 'laugh' });
  }
  // the standings of the desk itself
  function recOf(c, w) { var r = c.m.rec[w]; return { w: r[0], l: r[1], n: r[0] + r[1], pct: r[0] + r[1] ? r[0] / (r[0] + r[1]) : 0.5 }; }
  function deskOrder(c) { return WHO.slice().sort(function (a, b) { var A = recOf(c, a), B = recOf(c, b); return (B.pct - A.pct) || (B.w - A.w); }); }
  var REC_JAB = ["{to}, you are {w}-and-{l} on the season. A *coin* is doing better than you, and the coin doesn't get a suit allowance.",
    "This from the man who is {w}-and-{l}. *{w}-and-{l}.* I'd trust a weather forecast from a shoe before I trust that pick.",
    "{to}'s {w}-and-{l} this year, folks. If he tells you it's sunny, bring a canoe."];
  var RUN_JAB = ["That's {n} wrong in a row, {to}. At this point just tell us who you like so the rest of us can go the other way.",
    "{to} has missed {n} straight. He's not picking games anymore. He's *donating*."];
  var REC_BRAG = {
    deac: ["I'm {w}-and-{l}. Best record at this desk. I'm not bragging. I'm *reporting*."],
    tone: ["Who in first place? Oh. *Me.* {w}-and-{l}. Y'all want an autograph?"],
    duke: ["{w}-and-{l}, baby! First place! I don't even know how I'm doin' it!"],
    tripp: ["{w}-and-{l}. First place. The system works. I don't have a system. *That's* the system."] };
  function recordJab(c, from, to) {
    var r = recOf(c, to), run = c.m.run[to];
    if (run <= -3) return say(c, from, RUN_JAB, { to: nm(to), n: numW(-run) }, { to: to, m: 'smirk', g: 'point', rx: mapAll(others(from), to, 'laugh', 'flat') });
    if (r.n >= 4 && r.pct < 0.47) return say(c, from, REC_JAB, { to: nm(to), w: r.w, l: r.l }, { to: to, m: 'smirk', g: 'point', rx: mapAll(others(from), to, 'laugh', 'flat') });
    return null;
  }
  function mapAll(list, except, a, b) { var o = {}; list.forEach(function (w) { o[w] = w === except ? b : a; }); return o; }

  // ------------------------------------------------------------------ one game, argued out
  var INTRO = {
    deac: ["{A} at {H}. {ar} against {hr}. This is the one I circled.", "The {A}. The {H}. {city}. Everybody at this desk has an opinion, and three of them are *wrong*.",
      "Let's get into it. The {A}, {ar}, walk into {city} to see the {H}, {hr}."],
    tone: ["Aight. {A} and {H}. {ar} against {hr}. Let me tell y'all how this gon' go.", "{A} at {H} tonight. Back in the day I played in {city}. Bad hotels. Good game though."],
    duke: ["Okay, okay. {A} at the {H}. I been studyin' on this one since lunch. Both lunches.", "The {A} against the {H}! Now *this* a ball game. Lemme tell you somethin'."],
    tripp: ["{A} at {H}. And I already know what everyone here is going to say, which is how I know it's *wrong*.", "The {A} and the {H}. Everybody thinks they understand this game. Nobody does. Except one person. Hi."]
  };
  var INTRO0 = ["{A} at {H}. Nobody has a record yet, and everybody has an opinion.", "The {A} and the {H}, and it's so early the standings are still wet paint."];
  var SIDE = {
    deac: ["I'm with {ally}. And it pains me to say that out loud. {X}.", "{ally} is right. Don't let it go to his head. It's the {X}."],
    tone: ["I gotta ride with {ally} on this one. {X}.", "{ally} said it. I'm just here to make it sound better. {X}, all day."],
    duke: ["I'm with {ally}! {X}! See there, {ally}, we *do* got somethin' in common.", "What {ally} said. But louder. *{X}!*"],
    tripp: ["For once, {ally} has stumbled into the truth. The {X}. For completely different reasons.", "I'm taking the {X}. {ally} and I agree, which makes me want to re-check my work."]
  };
  var SIDE_TRIPP = {
    deac: ["I am on the same side as *Tripp*. I need to sit down. I *am* sitting down. I need to sit down *more*."],
    tone: ["I'm with Tripp?! Nah. Somebody check my temperature. But yeah. {X}."],
    duke: ["Me and Tripp agree! Somebody take a picture. Then burn it."] };
  var UNAN = {
    duke: ["Hold on now. All four of us got the {X}? When this desk agree, that's when I get *nervous*."],
    tone: ["Four-for-four on the {X}. That's the kiss of death right there. My bad, {Xcity}."],
    deac: ["It's unanimous. The {X}. Mark the date, because it will not happen again."],
    tripp: ["I don't love being part of a consensus. It's like wearing someone else's shoes. But it's the {X}."] };
  var FLIP = ["You know what? No. If all three of you like the {X}, I'm taking the {Y}. Somebody at this desk has to have *courage*.",
    "Three people agree at this desk, and that's my cue. Give me the {Y}.", "The {X}, the {X}, the {X}. Listen to yourselves. It's the *{Y}*."];
  var FLIP_RX = { deac: ["You don't even believe that! You just want to be *different*!", "He changed his pick because we *agreed*. That's not analysis. That's a *toddler*."],
    tone: ["Man switched sides just to be lonely.", "He do this at restaurants too. 'What's everybody havin'? I'll have the other thing.'"],
    duke: ["You can't do that! Can he do that?", "That's cheatin'. I don't know how, but it is."] };
  var LOCK = { deac: ["Put it on the board.", "Lock it in. Receipts *will* be kept.", "Picks are in. Somebody at this desk is about to be very quiet after this game."],
    tone: ["Put it on the board so I can laugh at it later.", "Lock it in. I'll be right here when it go wrong for y'all."],
    duke: ["Write it down! In pen!", "Put it up there! I ain't scared!"], tripp: ["Put it on the board. Frame it.", "On the board. History will want to know who was first."] };
  var CUT_A = { deac: ["And if you had actually *watched* the—", "Let me finish. The reason the {X} are going to—", "I'm going to say this slowly, so that even—"],
    tripp: ["What people at this desk refuse to understand is—", "If you'd just let me explain the—", "The data, when you really look at—"],
    tone: ["See, when I was playin', we would've—", "All I'm sayin' is—"], duke: ["Now, back in my day, we used to—", "Lemme tell y'all a story 'bout—"] };
  var CUT_B = { deac: ["No. No, no, *no*. I'm not letting that go.", "Stop. *Stop.* I can't let you finish that sentence. For your own good."],
    tripp: ["Wrong. Sorry. Keep going. But: wrong.", "I'll stop you there, because I already disagree with where this is headed."],
    tone: ["Here he go.", "Uh-uh. Nah, nah, nah. We not doin' the speech tonight."], duke: ["Aw, here we go again!", "Wrap it up! We got us a game to watch!"] };
  var CUT_C = { deac: ["LET. ME. *FINISH.*", "I had the floor! I *have* the floor!"], tripp: ["This is what they did to every great thinker.", "I'll wait. I'm very patient. Ask my ex-wives."],
    tone: ["Don't cut me off, young fella.", "I'm seven-one. You can't interrupt a man you gotta look *up* to."], duke: ["Y'all never let me finish! That's why I ain't got no rings! Wait. No. That ain't why."] };
  var BET_ASK = ["{to}. You and me. This game. Loser wears *the cone*.", "You that sure, {to}? Then put the cone on it.", "Talk is free, {to}. *Cone.* You in or you out?"];
  var BET_YES = { deac: ["Done. And I want it on *straight* when you wear it."], tripp: ["I accept. I look good in orange. I won't need to."],
    tone: ["Bet. I hope they make it in my size, 'cause it's goin' on *your* head."], duke: ["Deal! I ain't scared of no cone. I done wore worse in the eighties."] };

  // v23g one man alone on a pick: the other three get on him, each in his own way, and he answers back in his
  var LONE_AT = {
    deac: { tone: ["Tone. Big man. You are out on an *island* with the {Y}. Population: *you*.", "Seven-foot-one and you still can't see what the rest of us see, Tone? It's the {X}."],
      tripp: ["Of course. Of *course* Tripp is on the other side. The sun came up, so Tripp disagreed.", "Three of us looked at this game and saw the {X}. Tripp looked at it and saw a *spreadsheet*."],
      duke: ["Duke. Duke. *Duke.* Did you pick the {Y}, or did the {Y} just happen to you?", "Duke, I have to ask. Have you watched *either* of these teams this year?"] },
    tone: { deac: ["Deacon, you out here by yourself, bro. Me, Tripp *and* Duke on the other side. That's a sign.", "Look at Deacon. All them numbers and he still the only one on the {Y}. That's crazy."],
      tripp: ["Tripp on the {Y}. Of course. He do this at restaurants too. Order the one thing nobody want.", "Man got the whole desk on one side and still went and found the other one. Yeah nah."],
      duke: ["Duke, unc love you, but you by yourself on this one. Ain't nobody on that {Y} boat but you and the life jacket.", "Duke picked the {Y}. I'm bein' real, I think he just liked the colors."] },
    duke: { deac: ["Deacon all by his lonesome! Look at him! Lord, he look like the last kid picked for kickball.", "Deacon, I done agreed with *Tripp* tonight. You know how wrong you gotta be for that?"],
      tripp: ["Tripp, why you always gotta be the one fella? Just once, come sit with the rest of us!", "There he go. Tripp done found the one team nobody picked, and he fixin' to marry it."],
      tone: ["Tone, you out there by yourself, big fella! Who you think you is, *me*?", "Tone done went rogue! I ain't never seen him away from the buffet line, and now this!"] },
    tripp: { deac: ["Deacon, alone. Fascinating. The loudest man at the desk, and nobody followed him.", "Three of us on the {X}, Deacon. Your famous numbers must be on vacation."],
      tone: ["Tone's out there on the {Y}. I respect a contrarian. I just don't respect *this* one.", "For once I'm in the majority, and it's because of Tone. I'm not sure how I feel about it."],
      duke: ["Duke, on the {Y}, alone. I've built a model for most things. I have never been able to build one for Duke.", "Duke went solo. I didn't think anyone at this desk could out-contrarian me. I'm almost proud."] } };
  var LONE_BACK = {
    deac: ["Y'all can gang up all you want! I'd rather be right *by myself* than wrong in a *group*! The {Y}! Write it down!", "Three against one? *Good!* When the {Y} win, I don't have to share the credit with *any* of you!"],
    tone: ["Y'all can stay on the bandwagon. Unc walkin'. The {Y}, and I'm bein' real.", "Three of y'all and one of me. Sound about right. Been me against the world since high school, nephew. The {Y}."],
    tripp: ["When everyone agrees, someone isn't thinking. Tonight it's three someones. The {Y}.", "I'm comfortable alone. I've been alone at this desk since the day I got here. The {Y}."],
    duke: ["Y'all can laugh! I done been laughed at by better! I'm stickin' with the {Y}, and I ain't gon' worry 'bout it!", "I don't need y'all! I got my gut, and my gut done said the {Y}! My gut ain't never lied to me! …Well. Not *lately*."] };
  function loneBit(c, G, picks, loner, X, Y, short) {
    var R = c.R, gang = R.shuffle(others(loner)), n = short ? 1 : 2, v = { to: nm(loner), X: X.name, Y: Y.name };
    for (var i = 0; i < n; i++) {
      var w = gang[i], rx = {}; gang.forEach(function (x) { if (x !== w) rx[x] = x === 'deac' ? 'smirk' : 'laugh'; }); rx[loner] = 'flat';
      say(c, w, LONE_AT[w][loner], v, { to: loner, m: w === 'deac' ? 'flat' : 'laugh', g: i ? 'point' : 'wide', rx: rx, cam: i ? null : 'wide' });
    }
    say(c, loner, LONE_BACK[loner], v, { m: loner === 'deac' ? 'mad' : loner === 'tripp' ? 'smirk' : 'open', g: loner === 'deac' ? 'slam' : loner === 'duke' ? 'wide' : 'palm', sfx: loner === 'deac' ? 'slam' : null });
  }
  function wpick(R, pairs) { var s = 0; pairs.forEach(function (p) { s += p[1]; }); var x = R.f() * s; for (var i = 0; i < pairs.length; i++) { x -= pairs[i][1]; if (x <= 0) return pairs[i][0]; } return pairs[0][0]; }
  function gameCard(c, G, kicker) {
    return { type: 'game', kicker: kicker || 'TONIGHT', h: tvTeam(c, G.h), a: tvTeam(c, G.a), city: G.h.city, tv: 1 };
  }
  function picksCard(c, G, picks, title) {
    return { type: 'picks', title: title || (G.a.abbr + ' @ ' + G.h.abbr), rows: ['tone', 'deac', 'tripp', 'duke'].map(function (w) { return { who: w, abbr: picks[w].abbr, color: picks[w].color, id: picks[w].id }; }) };
  }
  function statCard(c, x, label) {
    if (!x || !x.a) return null;
    return { type: 'stat', name: x.name, team: x.t.abbr, color: x.t.color, pid: x.id, label: label || 'THIS SEASON', cells: [['PPG', f1(x.a.pts)], ['RPG', f1(x.a.reb || 0)], ['APG', f1(x.a.ast || 0)], ['FG%', x.a.fgp != null ? f1(x.a.fgp) : '-']] };
  }
  function debateGame(c, G, o) {
    o = o || {};
    var R = c.R, picks = {}, used = {}, FR = mkRng(strHash('flip:' + c.key + ':' + G.id));
    WHO.forEach(function (w) { picks[w] = pickGame(c, w, G).t; });
    var lead = o.lead || wpick(R, [['deac', 5], ['tone', 2], ['duke', 2], ['tripp', 1.2]]);
    var X = picks[lead], Y = other(G, X), flipped = false;
    var dis = WHO.filter(function (w) { return picks[w] !== X; });
    if (!dis.length && lead !== 'tripp' && FR.chance(0.62)) { picks.tripp = Y; dis = ['tripp']; flipped = true; }
    var vars = { A: G.a.name, H: G.h.name, ar: recSay(G.a), hr: recSay(G.h), city: G.h.city, X: X.name, Y: Y.name, Xcity: X.city };
    gfx(c, gameCard(c, G, o.kicker));
    if (!o.noIntro) say(c, lead, G.h.g + G.a.g === 0 ? INTRO0 : INTRO[lead], vars, { m: lead === 'deac' ? 'flat' : 'smile', g: 'lean', cam: 'wide' });
    // the opening case
    var a1 = null, tc = null;
    if (lead === 'tripp') tc = trippCase(c, G, X, Y, 'deac');
    else { a1 = pickArg(c, lead, G, X, Y, used); used[a1.k] = 1; claim(c, lead, G, X, Y, a1); if ((a1.k === 'star' || a1.k === 'hot') && lead === 'deac') { var sc = statCard(c, a1.p); if (sc) gfx(c, sc); } }
    if (!dis.length) {   // nobody disagrees: rare enough to be a moment of its own
      if (tc) vsTripp(c, 'deac', tc);
      var rest0 = R.shuffle(others(lead)), w2 = rest0[0];
      if (lead === 'tripp') say(c, w2, SIDE_TRIPP[w2] || SIDE[w2], { ally: nm(lead), X: X.name }, { to: lead, m: 'shock', g: 'face' });
      else { var a0 = pickArg(c, w2, G, X, Y, used); used[a0.k] = 1; if (w2 === 'tripp') trippCase(c, G, X, Y, lead); else claim(c, w2, G, X, Y, a0); }
      var u = rest0[1]; say(c, u, UNAN[u], vars, { m: u === 'duke' ? 'shock' : 'smirk', g: 'wide', cam: 'wide' });
      var u2 = rest0[2]; say(c, u2, UNAN[u2], vars, { m: 'smile', g: 'shrug' });
      gfx(c, picksCard(c, G, picks, o.board));
      return { picks: picks, lead: lead, dis: null, unanimous: true };
    }
    var pref = { deac: ['tripp', 'tone', 'duke'], tripp: ['deac', 'tone', 'duke'], tone: ['duke', 'deac', 'tripp'], duke: ['tone', 'deac', 'tripp'] }[lead];
    var d = pref.filter(function (w) { return dis.indexOf(w) >= 0; })[0];
    if (lead === 'tripp' && tc) {
      vsTripp(c, d, tc);
      var a2 = pickArg(c, d, G, Y, X, used); used[a2.k] = 1; claim(c, d, G, Y, X, a2, { to: 'tripp' });
      counter(c, 'tripp', G, Y, a2, d);
    } else if (d === 'tripp') {
      if (flipped) { say(c, 'tripp', FLIP, vars, { to: lead, m: 'smirk', g: 'palm' }); var fr = R.pick(others('tripp')); say(c, fr, FLIP_RX[fr], vars, { to: 'tripp', m: fr === 'deac' ? 'mad' : 'laugh', g: fr === 'deac' ? 'wide' : 'point' }); }
      else counter(c, 'tripp', G, X, a1, lead);
      tc = trippCase(c, G, Y, X, lead);
      vsTripp(c, lead === 'deac' || R.chance(0.6) ? lead : R.pick(others('tripp')), tc);
      if (R.chance(0.45)) { var w3 = R.pick(others('tripp').filter(function (w) { return w !== lead; })); vsTripp(c, w3, tc); }
    } else {
      counter(c, d, G, X, a1, lead);
      var a3 = pickArg(c, d, G, Y, X, used); used[a3.k] = 1; claim(c, d, G, Y, X, a3, { to: lead });
      counter(c, lead, G, Y, a3, d);
    }
    // the other two pick a side
    var rest = others(lead).filter(function (w) { return w !== d; });
    if (rest.indexOf('tone') > 0) rest.reverse();
    rest.forEach(function (w, i) {
      var mine = picks[w], ally = mine === X ? lead : d, foe = mine === X ? d : lead, opp = other(G, mine);
      if (ally === 'tripp' && SIDE_TRIPP[w]) say(c, w, SIDE_TRIPP[w], { ally: nm(ally), X: mine.name }, { to: ally, m: 'shock', g: 'face' });
      else say(c, w, SIDE[w], { ally: nm(ally), X: mine.name }, { to: ally, m: 'smile', g: 'lean' });
      if (w === 'tripp') { var t2 = trippCase(c, G, mine, opp, foe); if (R.chance(0.7)) vsTripp(c, foe, t2); }
      else if (i === 0 || R.chance(0.55)) { var a4 = pickArg(c, w, G, mine, opp, used); used[a4.k] = 1; claim(c, w, G, mine, opp, a4, { to: foe }); }
      if (R.chance(o.short ? 0.25 : 0.5)) { var from = R.chance(0.5) ? foe : w, tgt = from === w ? foe : w; if (!recordJab(c, from, tgt) || R.chance(0.3)) roast(c, from, tgt, { Y: opp.name }); }
    });
    // v23g a lone dissenter hears about it from the other three (the picks themselves are not changed by this)
    if (dis.length === 1 && !flipped) loneBit(c, G, picks, d, X, Y, o.short);
    else if (dis.length === 3) loneBit(c, G, picks, lead, Y, X, o.short);
    // it boils over
    if (!o.short) {
      var esc = wpick(R, [['cut', 3], ['bet', c.m.cone || c.bet ? 0 : 2.2], ['jab', 2], ['none', 1.5]]);
      if (esc === 'cut') {
        var a = R.chance(0.6) ? lead : d, b2 = a === lead ? d : lead;
        say(c, a, CUT_A[a], { X: picks[a].name }, { to: b2, m: a === 'deac' ? 'mad' : 'open', g: 'point', cut: true });
        say(c, b2, CUT_B[b2], {}, { to: a, m: b2 === 'deac' ? 'mad' : 'smirk', g: 'palm' });
        say(c, a, CUT_C[a], {}, { to: b2, m: a === 'tripp' ? 'flat' : 'mad', g: a === 'deac' ? 'slam' : 'wide', sfx: a === 'deac' ? 'slam' : null, rx: mapAll(others(a), b2, 'laugh', 'smirk') });
      } else if (esc === 'bet') {
        var ba = R.chance(0.5) ? lead : d, bb = ba === lead ? d : lead;
        if (!c.m.gag.cone) {
          say(c, 'tone', "Aight, check it. Y'all so sure? Loser of this one wear *the cone*.", {}, { m: 'smirk', g: 'lean', cam: 'wide' });
          say(c, 'duke', "The *what* now?", {}, { to: 'tone', m: 'shock', g: 'shrug' });
          say(c, 'tone', "The cone. Orange. Traffic. On your head. The *whole* next show, unc.", {}, { to: 'duke', m: 'laugh', g: 'up' });
          c.fx.push(function (m) { m.gag.cone = 1; });
        }
        say(c, ba, BET_ASK, { to: nm(bb) }, { to: bb, m: 'smirk', g: 'point' });
        say(c, bb, BET_YES[bb], {}, { to: ba, m: bb === 'deac' ? 'flat' : 'smirk', g: 'chop', sfx: 'ding' });
        c.bet = { a: ba, b: bb, g: G.id, pa: picks[ba].id, pb: picks[bb].id };
      } else if (esc === 'jab') {
        var jf = R.pick([lead, d]), jt = jf === lead ? d : lead;
        if (!recordJab(c, jf, jt)) roast(c, jf, jt, { Y: picks[jt].name });
      }
    }
    say(c, o.locker || lead, LOCK[o.locker || lead], vars, { m: 'flat', g: 'chop', cam: 'wide' });
    gfx(c, picksCard(c, G, picks, o.board));
    return { picks: picks, lead: lead, dis: d };
  }

  // ------------------------------------------------------------------ you
  function meVars(c) {
    var x = c.F.me, a = x.a, lg = x.lastG, my = c.F.my;
    return { me: x.last === x.first ? x.name : x.last, mefull: x.name, mefirst: x.first, nick: x.nick || x.first, pos: posWord(x.pos), my: my.name,
      mppg: a ? f1(a.pts) : '', mppgR: a ? Math.round(a.pts) : '', mppgV: ppgSay('duke', a ? a.pts : null), mrpg: a ? f1(a.reb || 0) : '', mapg: a ? f1(a.ast || 0) : '', mfg: a && a.fgp != null ? Math.round(a.fgp) : '',
      g: a ? numW(a.g) : 'zero', yr: numW(Math.max(1, c.st.season)), lpts: lg ? lg.L.pts : '', lreb: lg ? lg.L.reb : '', last_ast: lg ? lg.L.ast : '', lfg: lg ? lg.L.fgm + '-for-' + lg.L.fga : '',
      lopp: lg && c.F.T[lg.opp] ? c.F.T[lg.opp].name : 'them', age: x.age };
  }
  var YOU_UP = {
    deac: ["{me} is giving you {mppg} a night. In year {yr}. That is not a prospect anymore. That is a *problem* for this league.",
      "I've seen enough. {mppg} points, {mapg} assists, and he plays like the rent is due. {me} is *real*.",
      "I don't hand out compliments, I hand out *verdicts*. And the verdict on {me} is: the kid can play."],
    tone: ["I like the kid. {mppgR} a night, and he got that look. Remind me of me, if I was smaller and could shoot.",
      "{me} can hoop. I don't need no spreadsheet. I got eyes, and my eyes had to go get a *plate*.",
      "The young fella got game. And he not scared. You can't teach not-scared."],
    duke: ["That {mefirst} can *play*! I don't know his numbers, I don't know his birthday, but I know hoop when I see hoop!",
      "{mefirst} my guy! I done told everybody! I told the valet! I told the lady at the gas station! That boy a star!",
      "I'd pay to watch {mefirst}. Now I don't, 'cause I get in free. But I *would*, I tell you what."],
    tripp: ["I said it in the summer and I'll say it now. {me} is a top-five player in this league. *Today.* The numbers say {mppg} a game. The numbers are *shy*.",
      "{me} is the future, the present, and frankly some of the past. I have never been more sure of anything.",
      "When they build the statue of {me}, I want it noted on the plaque who said it first."] };
  var YOU_DOWN = {
    deac: ["{mppg} points a game on {mfg} percent. I'm supposed to be impressed? I've seen more efficient *vending machines*.",
      "Everybody wants to crown {me}. I need to see it when it *matters*. {mppg} a night doesn't get you a statue. It gets you a *locker*.",
      "I'm not there on {me}. Not yet. Show me twenty good nights in a row, then come find me."],
    tone: ["The kid aight. {mppgR} a night. But he ain't been *hit* yet, bro. Wait till somebody put him on the floor.",
      "{me} cool. But cool don't win in this league, nephew. I need him *mean*."],
    duke: ["I ain't sold on {mefirst}. {mppgV} a game is nice, but I done seen nice. I *was* nice.",
      "{mefirst} fine. He *fine*. You know what else is fine? Motel soap."],
    tripp: ["{me} is the most overrated {pos} of my lifetime, and I've lived through several lifetimes' worth of overrated {pos}s.",
      "{mppg} a game. You know who else has averaged {mppg} a game? *Lots* of people. That's my entire point.",
      "I watch {me} and I feel nothing. I felt more watching my neighbor reverse a trailer."] };
  var YOU_DEBUT = {
    c_chosen: { deac: ["They put this young man on magazine covers at *fifteen*. Tonight there is no cover. There's a scoreboard."],
      tripp: ["Magazine covers don't play defense. I've seen this movie. It ends at a car dealership opening in four years."],
      tone: ["First pick in the draft. Unc was a first pick. My first night, a grown man elbowed me in the throat. Welcome to the league, young fella."],
      duke: ["Y'all leave that child alone! He eighteen! When I was eighteen I couldn't find my own shoes!"] },
    c_liga: { deac: ["{mefull}. Came up in Europe. Nobody in this building has seen him play a real minute. Including me, and I see *everything*."],
      tripp: ["I *have* seen him. I watched {me} in a gym that smelled like onions, and I wept. Best player in that draft, and it's not close."],
      tone: ["He been playin' grown men since he was sixteen. That count. Them dudes over there got mortgages *and* elbows, no cap."],
      duke: ["I can't say where he played at, so I ain't gon' have no opinion on it. That's only fair."] },
    normal: { deac: ["{mefull}. Four years of college. Nobody handed him a thing, and nobody is handing him anything tonight."],
      trippUp: ["Sleeper. *Sleeper.* I had {me} number one on my board. I was the only one. I'm used to that."],
      trippDown: ["Four-year college player. You know who stays four years? People who weren't good enough to leave in three."],
      tone: ["College kid. Good. Mean he can read a playbook. Duke still can't, I'm bein' real."],
      duke: ["I liked him in college! I reckon. I watched a whole lotta games. Some of 'em was prob'ly his."] } };
  var YOU_LAST_GOOD = { deac: ["Last time out: {lpts} points on {lfg}. Against the {lopp}. That's not a fluke, that's a *statement*."],
    tone: ["{lpts} last game, on {lfg}. Young bull was cookin' with the good pans."], duke: ["He had {lpts} last game! I seen it! Well, I seen the highlights. The good parts!"],
    tripp: ["{lpts} points last game. Fine. Against the {lopp}. I could get eleven on the {lopp}, and I have a *knee*."] };
  var YOU_LAST_BAD = { deac: ["Last game: {lpts} points. {lfg} from the field. I've seen better shooting at a carnival."],
    tone: ["{lpts} points last time, on {lfg}. That ain't a slump yet. But I can see a slump from here, bro."], duke: ["He had {lpts}. *{lpts}.* Shoot, I get {lpts} at the buffet 'fore I even sit down."],
    tripp: ["{lfg}. {lpts} points. And *this* is the player you all want me to get excited about."] };
  var YOU_TIRED = ["And I'm told {me} is running on *fumes*. My sources say the legs are heavy. You can't play this game tired.",
    "One more thing. People around the {my} are telling me {me} looks worn down. Somebody get that young man a day off."];
  var YOU_TIRED_RX = ["I played tired for sixteen years. It's called *Tuesday*.", "Tired? At his age? I was tired once. It was 1994 and I'd just ate."];
  var YOU_NICK = ["They've started calling him '{nick}'. *{nick}.* You don't get a nickname in this league unless you've done something to somebody."];
  var YOU_NICK_RX = ["Ain't nobody ever gave Tripp a nickname. Well. Not one we can say on TV.", "I had me a nickname. 'Hey, you.' Coach used it all the time."];
  // v23h where you went in the draft decides how the debut show brings you up. Top five: the debut talk above.
  // Lower picks need a reason to be on the show at all, so each range gets its own way in. (The Chosen One always goes first.)
  var DEBUT_MID = {
    normal: { open: ['tone', "Out of all these openers tonight? Unc more excited for {mefull}'s debut. The kid a *dawg*. Four years in college and a championship on his belt. He gon' shine."],
      deac: ["…I'll give you that one, Tone. He went {ord}, and he plays like nobody told him.", "Fine. I'm with Tone. That's a grown man's résumé for the {ord} pick."],
      more: { duke: ["Now see, I like a kid who stayed in school. Shoot, I'd *still* be in school if they'd let me.", "Four years? That boy done seen some things. I'm with Tone on this one."],
        tripp: ["Slight agreement from me. Which, for me, is a *parade*. Should've gone higher than {ord}.", "I'll allow it. Seniors don't scare. They've already been yelled at by everyone."] } },
    c_liga: { open: ['tripp', "Out of all the openers tonight, the one I'm looking forward to is the debut of that European kid, {mefull}. I'm telling you, La Liga is a tough league. I'd argue even better than this—"],
      deac: ["Tripp. Could you *try* to remember that we have two Hall of Fame co-hosts from *this* league sitting right here, that you were about to diss?"],
      more: { tone: ["Go 'head, Tripp. Finish that sentence. Unc'll wait.", "Better than this league? Bro. I got four rings in *this* league."],
        duke: ["Naw, let him finish! I wanna see how he get out of it!", "Better than this? I done played sixteen years in this league! Lord have mercy."] },
      back: ["I said I'd *argue* it. I didn't say I'd *win*. Anyway. {me}. Went {ord}. Watch him tonight."] } };
  var DEBUT_STEAL = {
    open: { normal: ["A player a lot of people are calling the steal of the draft is, surprisingly, {mefull}."], c_liga: ["A player a lot of people are calling the steal of the draft is, surprisingly, {mefull}. The kid from La Liga."] },
    tripp: { normal: ["*Surprisingly?* I had {me} in my top ten. {before} picks went before him. That's not a draft, that's a *group project*.", "Four years of film, a championship, and he goes {ord}. Teams were scared of how *old* he is. He's twenty-two."],
      c_liga: ["It's the route. Teams can't scout what they won't fly to. He was guarding grown men in Europe while these kids were guarding *traffic cones* in college.", "{before} picks before him, and I guarantee you half those front offices never watched one full game of his. Not one."] },
    tone: { normal: ["Nah, nah. He went where he went. You wanna be a steal, go out there and *steal*. Unc went first and I *still* had to prove it.", "Steal? Let's see it in a game first. Draft night just a party in suits, bro."],
      c_liga: ["Over there they play a different game. More passin', less bully ball. Teams wasn't sure it'd translate, so he slid. That's just facts.", "Unc respect the route. But the league ain't a passport, nephew. You gotta show it *here*."] },
    duke: { normal: ["I'd have took him higher! 'Course, I'd have took my nephew higher too, and he can't dribble.", "He went {ord}! I went eleventh! Look how I turned out! …Don't nobody answer that."],
      c_liga: ["I don't know nothin' 'bout over there, so I ain't gon' say he shoulda went higher. But I ain't gon' say he *shouldn't*, neither!", "They ain't draft him higher 'cause can't nobody pronounce where he played at. That's the whole reason, I tell you what."] },
    close: ["Both things can be true. He should've gone higher, and *tonight* he starts sending the bill to everybody who passed.", "Here's what I know. Every team that passed on him is on that schedule. *Every one.*"] };
  var DEBUT_LATE = {
    duke: ["Y'all always sayin' I don't know ball. Well, I bet y'all ain't know the game I'm lookin' forward to most is, uh, uh, uh… *{mangled}*!"],
    deac: { normal: ["You mean *{mefull}*? You big doof, you can't even *pretend* to know ball!"], c_liga: ["You mean *{mefull}*? The kid from La Liga? You big doof, you can't even *pretend* to know ball!"] },
    duke2: ["That's what I said!", "I been sayin' it like that since the draft! Y'all the ones sayin' it wrong!"],
    tone: ["He been holdin' that paper upside down, too. I seen it.", "Unc watched him write that name on his hand before the show. Still got it wrong."],
    tripp: ["In fairness to Duke, the kid {went}. Duke might be the only one at this desk who even *looked him up*."],
    close: ["Now. For real. {mefull} {went}, and he's got a whole league to prove wrong. That starts tonight.", "All jokes aside, {mefull} {went}. Nobody's building a statue for that. So he's going to have to build it himself."] };
  // Duke reads a name off his paper with one vowel wrong (Theo comes out Thao); a name with no vowels gets one it never had
  function mangle(R, name) {
    var parts = String(name || '').split(' '), w = parts[0] || '', swap = { a: 'o', e: 'a', i: 'e', o: 'a', u: 'o', A: 'O', E: 'A', I: 'E', O: 'A', U: 'O' }, at = [];
    for (var i = 0; i < w.length; i++) if (swap[w[i]]) at.push(i);
    if (at.length) { var k = at[Math.floor(R.f() * at.length)]; w = w.slice(0, k) + swap[w[k]] + w.slice(k + 1); }
    else if (/[yY]/.test(w)) w = w.replace(/[yY]/, function (y) { return y === 'Y' ? 'Ee' : 'ee'; });
    else if (w.length) w = w[0] + 'a' + w.slice(1);
    parts[0] = w; return parts.join(' ');
  }
  function cntW(n) { var T = ['', '', 'twenty', 'thirty', 'forty', 'fifty']; return n <= 20 ? numW(n) : n < 60 ? T[Math.floor(n / 10)] + (n % 10 ? '-' + numW(n % 10) : '') : String(n); }
  function ordN(n) { var t = n % 100, u = n % 10; return n <= 10 ? ordW(n) : n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); }
  function debutBit(c, x, v) {
    var R = c.R, o = x.origin === 'c_liga' ? 'c_liga' : 'normal', dr = c.st.player.draft || {}, pk = dr.pick || 0;
    v.ord = pk ? ordN(pk) : 'undrafted'; v.before = cntW(Math.max(0, pk - 1)); v.went = pk ? 'went ' + ordN(pk) : 'went undrafted';
    if (pk >= 6 && pk <= 14) {
      var M = DEBUT_MID[o], ow = M.open[0];
      say(c, ow, [M.open[1]], v, { m: ow === 'tripp' ? 'open' : 'smile', g: 'lean', cut: o === 'c_liga' ? true : null });
      say(c, 'deac', M.deac, v, { to: ow, m: o === 'c_liga' ? 'mad' : 'flat', g: o === 'c_liga' ? 'point' : 'palm', rx: o === 'c_liga' ? { tone: 'smirk', duke: 'laugh' } : null });
      var mw = R.pick(Object.keys(M.more)); say(c, mw, M.more[mw], v, { to: ow, m: mw === 'tripp' ? 'smirk' : 'laugh', g: mw === 'duke' ? 'wide' : 'lean' });
      if (M.back) say(c, 'tripp', M.back, v, { m: 'smirk', g: 'palm', rx: { tone: 'flat', duke: 'flat' } });
      return true;
    }
    if (pk >= 15 && pk <= 24) {
      say(c, 'deac', DEBUT_STEAL.open[o], v, { m: 'open', g: 'point', cam: 'wide' });
      say(c, 'tripp', DEBUT_STEAL.tripp[o], v, { to: 'deac', m: 'smirk', g: 'wide' });
      say(c, 'tone', DEBUT_STEAL.tone[o], v, { to: 'tripp', m: 'flat', g: 'palm' });
      if (R.chance(0.65)) say(c, 'duke', DEBUT_STEAL.duke[o], v, { m: 'open', g: 'shrug', rx: { tone: 'laugh' } });
      say(c, 'deac', DEBUT_STEAL.close, v, { m: 'flat', g: 'chop' });
      return true;
    }
    if (pk >= 25 || !pk) {
      v.mangled = mangle(R, x.name);
      say(c, 'duke', DEBUT_LATE.duke, v, { m: 'open', g: 'read', cam: 'wide' });
      say(c, 'deac', DEBUT_LATE.deac[o], v, { to: 'duke', m: 'mad', g: 'point', rx: { tone: 'laugh', tripp: 'laugh', duke: 'shock' }, sfx: 'laugh' });
      say(c, 'duke', DEBUT_LATE.duke2, v, { to: 'deac', m: 'laugh', g: 'shrug', rx: { tone: 'laugh', tripp: 'smirk' } });
      var lw = R.chance(0.5) ? 'tone' : 'tripp'; say(c, lw, DEBUT_LATE[lw], v, { to: 'duke', m: lw === 'tone' ? 'laugh' : 'smirk', g: 'point', rx: { duke: 'flat' } });
      say(c, 'deac', DEBUT_LATE.close, v, { m: 'flat', g: 'chop' });
      return true;
    }
    return false;   // a top-five pick: the usual debut talk
  }
  // the conversation about you before your game: one believer, one doubter, and the numbers in between
  function youTalk(c, G) {
    var R = c.R, x = c.F.me, v = meVars(c), st = c.m.me, opp = other(G, c.F.my);
    v.opp = opp.name; v.oppstar = opp.star.last;
    var debut = !x.a && c.st.season === 1;
    gfx(c, x.a ? statCard(c, x, x.name.toUpperCase() + ' · THIS SEASON') : { type: 'topic', kicker: 'TONIGHT', title: x.name.toUpperCase(), sub: debut ? 'FIRST GAME IN THE LEAGUE' + (x.origin === 'c_chosen' ? '' : c.st.player.draft && c.st.player.draft.pick ? ' · PICK ' + c.st.player.draft.pick : ' · UNDRAFTED') : posWord(x.pos).toUpperCase() + ' · ' + c.F.my.full.toUpperCase() });
    if (debut) {
      if (x.origin !== 'c_chosen' && debutBit(c, x, v)) return;
      var D = YOU_DEBUT[x.origin] || YOU_DEBUT.normal;
      say(c, 'deac', D.deac, v, { m: 'flat', g: 'point' });
      say(c, 'tripp', D.tripp || (st.tripp > 0 ? D.trippUp : D.trippDown), v, { to: 'deac', m: 'smirk', g: 'palm' });
      var w = R.chance(0.5) ? 'tone' : 'duke'; say(c, w, D[w], v, { m: 'smile', g: 'lean', rx: w === 'tone' && x.origin === 'normal' ? { duke: 'shock', deac: 'laugh' } : null });
      if (R.chance(0.6)) { var w2 = w === 'tone' ? 'duke' : 'tone'; say(c, w2, D[w2], v, { m: 'open', g: 'wide' }); }
      return;
    }
    if (!x.a) {   // a new season, a known player
      say(c, 'deac', ["New season, same question: what is {me} going to be *this* year? Because year {yr} is when we find out.", "{me}. Year {yr}. The excuses from last season do not carry over."], v, { m: 'flat', g: 'point' });
      var w0 = R.pick(['tone', 'duke']); say(c, w0, st[w0] >= 0 ? YOU_UP[w0].slice(1) : YOU_DOWN[w0].slice(-1), v, { m: 'smile', g: 'lean' });
      return;
    }
    var ups = WHO.filter(function (w) { return st[w] > 0; }), downs = WHO.filter(function (w) { return st[w] < 0; });
    var up = ups.length ? R.pick(ups) : null, down = downs.length ? R.pick(downs) : null;
    if (!up && !down) { up = R.pick(['tone', 'duke']); down = 'deac'; }
    var lg = x.lastG, good = lg && (lg.L.pts >= Math.max(20, x.a.pts + 5)), bad = lg && lg.L.fga >= 6 && (lg.L.pts <= Math.min(9, x.a.pts - 5) || lg.L.fgm / lg.L.fga < 0.28);
    var first = up && down ? (R.chance(0.5) ? up : down) : (up || down), second = first === up ? down : up;
    say(c, first, first === up ? YOU_UP[first] : YOU_DOWN[first], v, { m: first === up ? 'smile' : 'flat', g: first === 'deac' ? 'point' : 'lean' });
    if (second) say(c, second, second === up ? YOU_UP[second] : YOU_DOWN[second], v, { to: first, m: second === up ? 'open' : 'smirk', g: 'palm' });
    if (good || bad) { var w3 = R.pick(others(first)); say(c, w3, (good ? YOU_LAST_GOOD : YOU_LAST_BAD)[w3], v, { m: good ? 'smile' : 'flat', g: 'point' }); }
    if (c.st.player.energy < 45 && R.chance(0.7)) { say(c, 'deac', YOU_TIRED, v, { m: 'flat', g: 'lean' }); say(c, R.pick(['tone', 'duke']), YOU_TIRED_RX, v, { m: 'laugh', g: 'shrug' }); }
    else if (x.nick && !c.m.gag.nick) { say(c, 'deac', YOU_NICK, v, { m: 'smile', g: 'point' }); var w4 = R.pick(['tone', 'duke']); say(c, w4, [YOU_NICK_RX[w4 === 'tone' ? 0 : 1]], v, { to: w4 === 'tone' ? 'tripp' : null, m: 'laugh', g: 'lean', rx: w4 === 'tone' ? { tripp: 'flat', duke: 'laugh', deac: 'laugh' } : null }); c.fx.push(function (m) { m.gag.nick = 1; }); }
  }

  // ------------------------------------------------------------------ the matchup inside the game
  function findMatchup(c, games, myG) {
    var best = null, bs = 0, F = c.F;
    var consider = function (G, a, b, same, mine) {
      if (!a || !b || a === b) return;
      var s = (a.ovr + b.ovr) / 2 + (a.sup ? 4 : 0) + (b.sup ? 4 : 0) + (same ? 5 : 0) + (mine ? 7 : 0) - 78;
      if ((a.sup && b.sup) || (same && a.ovr >= 82 && b.ovr >= 82) || (mine && (b.sup || b.ovr >= 80 || a.ovr >= 80 || G.po))) { if (s > bs) { bs = s; best = { G: G, a: a, b: b, same: same, mine: !!mine }; } }
    };
    if (myG) { var me = F.me, opp = other(myG, F.my); consider(myG, me, opp.byPos[me.pos] || opp.star, !!opp.byPos[me.pos], true); }
    games.concat(myG ? [myG] : []).forEach(function (G) {
      G.h.sups.forEach(function (a) { G.a.sups.forEach(function (b) { if (!a.isMe && !b.isMe) consider(G, a, b, a.pos === b.pos, false); }); });
      ['PG', 'SG', 'SF', 'PF', 'C'].forEach(function (p) { var a = G.h.byPos[p], b = G.a.byPos[p]; if (a && b && !a.isMe && !b.isMe) consider(G, a, b, true, false); });
    });
    return best;
  }
  var MU_INTRO_SAME = ["Now the game *inside* the game. {p1} against {p2}. Two of the best {posP} alive, and tonight they are guarding *each other*.",
    "{p1}. {p2}. Same position, same floor, forty-eight minutes. One of them is going to have a very long night."];
  var MU_INTRO_DIFF = ["Two superstars, one floor. {p1} and {p2}. {G} is worth watching for that alone.", "{p1} is in that building tonight. So is {p2}. That's two of the best players alive, in one gym."];
  var MU_INTRO_ME = ["And here's the part I care about. {p1} draws {p2} tonight. {p2line} Standing right across from him. All night.",
    "{p1} against {p2}. That's the assignment. {p2line} This is how we find out what {p1} is."];
  var MU_PICK = {
    deac: ["Give me {p}. {line} He's the more complete player. This is not complicated.", "{p}. And I'll tell you why: {line} That travels."],
    tone: ["I'm takin' {p}. He gon' be in that man's jersey all night. Say less.", "{p}. He gon' make the other fella *work*, and that fella don't look like he enjoy work."],
    duke: ["{dp}! He bigger! Or faster! One of them two!", "Gimme {dp}. I like the cut of his jib. Don't know what no jib is. But I like how it's cut."],
    tripp: ["{p}. And not just tonight. Historically. Spiritually.", "It's {p}, and it's not close, and the fact that nobody else sees it is exactly why I'm right."] };
  var MU_JAB = {
    deac: ["{to}. You're taking {q} over {p}? {pppg} a night. Have you *watched* {p} play? With your eyes *open*?", "{q}. Over {p}. {to}, I need you to hear how that sounds outside your own head.",
      "I've seen {q}. He's good. {p} does everything {q} does, and then he does it *again* in the fourth quarter.", "{to}, when {p} has thirty at the end of the third, I'm going to turn this chair and just *look* at you."],
    tone: ["{to}, you takin' {q}? Yeah nah. {p} gon' put him in a *lunchbox*.", "{q}? Over {p}? {to}, who hurt you, bro?", "Back in my day I guarded dudes like {q}. They real nice till you bump 'em. {p} gon' bump him.", "{to} got {q}. Aight. I'ma let the game tell you, 'cause you don't listen to unc."],
    duke: ["{to}, you got {dq}? Over {dp}? And they say *I* don't watch the games!", "{dq} good, but {dp} *good* good. It's levels to it, {to}!", "I played against fellas like {dp}. You don't sleep the night before. {dq} ain't gon' sleep tonight.", "{to}! {dq}?! Lord have mercy. I'd take {dp} with a twisted ankle and a head cold!"],
    tripp: ["{to}, {q} is the *safe* answer. {p} is the correct one. Those are never the same.", "Everyone who takes {q} tonight is going to pretend tomorrow that they didn't. I'm writing your name down, {to}.", "{q} has the numbers. {p} has the *moment*. {to}, you're betting on a spreadsheet.", "{to}, I've seen {q}'s ceiling. It has water damage."] };
  var MU_BACK = {
    deac: ["{qppg} a night, {to}. That's what {q} gives you. I didn't make it up. It's *printed*.", "I'm not arguing with you, {to}. I'm *informing* you. It's {q}.", "{to}, I have forgotten more about this matchup than you looked up this afternoon. {q}."],
    tone: ["I'm good with my pick, {to}. {q} built for this. Write it down, I'm bein' real.", "{to}, I been in that matchup. You been in a *chair*. It's {q}.", "Keep talkin', {to}. {q} don't hear you. He busy."],
    duke: ["I said what I said! {dq}! I don't know why, but I done *said* it!", "{to}, don't be hollerin' at me. Holler at {dp} when he lose!", "I got {dq} and I'm stickin'! I don't switch! I ain't even switch *positions* when coach asked me to!"],
    tripp: ["That's fine, {to}. You'll have the consensus. I'll have {q}, and the *truth*.", "{to}, you've made a very convincing case for the wrong man.", "I hear you, {to}. I just don't *believe* you. {q}."] };
  var MU_REF = {
    deac: ["I've heard enough. Put the picks up before this becomes a custody dispute.", "Neither of you made a point. But one of you was *louder*, so."],
    tone: ["Y'all fightin' over two dudes who don't know your names. That's crazy.", "I love when they argue. It's like watchin' two pigeons fight over a napkin."],
    duke: ["Can't they both win? No? Aight then. I was just askin'.", "This why I just pick the tall one."],
    tripp: ["You're both wrong, but I'm enjoying it.", "Notice that neither of them asked what *I* think."] };
  var KIDS_FIRST = ["You know what that matchup is? That's *kids' menu*. Small portions. Come with crayons. {loser} gettin' the chicken fingers, I'm bein' real."];
  var KIDS = ["*KIDS' MENU!* Somebody get {loser} some crayons.", "That's kids' menu, baby! {loser} can color on the placemat.", "Kids' menu! {loser} gon' need a booster seat for this one, bro."];
  var KIDS_RX = { duke: ["Here he go with the kids' menu again.", "Every week with the kids' menu! I'm fixin' to think he just miss the kids' menu."], deac: ["Every. Single. Week.", "One day he'll explain what that means. Today is not that day."] };
  function plLine(x) { return x.a ? f1(x.a.pts) + ' a game.' : x.prev ? f1(x.prev.pts) + ' a game last year.' : (x.sup ? 'One of the best in the league.' : 'A real player.'); }
  function matchupSeg(c, mu) {
    var R = c.R, a = mu.a, b = mu.b, v = { p1: a.isMe ? a.name : a.last, p2: b.last, posP: posWord(a.pos) + 's', G: 'The ' + mu.G.a.name + ' and the ' + mu.G.h.name, p2line: cap1(plLine(b)) };
    var mr = tvMuRows(a, b);
    gfx(c, { type: 'versus', kicker: mu.same ? 'KEY MATCHUP' : 'STAR WATCH', a: vsCell(a), b: vsCell(b), tv: 1, hold: 2, pa: tvPlayer(a), pb: tvPlayer(b), sub: mr.sub, rows: mr.rows });
    say(c, 'deac', MU_OPEN, v, { m: 'flat', g: 'palm', cam: 'wide' });
    say(c, 'deac', mu.mine ? MU_INTRO_ME : mu.same ? MU_INTRO_SAME : MU_INTRO_DIFF, v, { m: 'flat', g: 'point', cam: 'wide' });
    var picks = {}, edge = (a.ovr - b.ovr) / 6 + ((a.a ? a.a.pts : a.ovr / 4) - (b.a ? b.a.pts : b.ovr / 4)) / 8;
    WHO.forEach(function (w) {
      var r = mkRng(strHash('mu:' + c.key + ':' + w)), e = w === 'tripp' ? -edge * 0.4 + r.gauss() : edge + r.gauss() * (w === 'deac' ? 0.5 : 0.9);
      if (mu.mine && c.m.me) e += c.m.me[w] * 0.5;
      if (w === 'tripp') { if (a.id === c.m.bias.nemesis) e -= 2; if (b.id === c.m.bias.nemesis) e += 2; if (a.id === c.m.bias.guy) e += 2; if (b.id === c.m.bias.guy) e -= 2; }
      picks[w] = e >= 0 ? a : b;
    });
    var order = R.shuffle(WHO), spoke = 0;
    order.forEach(function (w) {
      if (spoke >= 3 && R.chance(0.5)) return;
      var p = picks[w]; say(c, w, MU_PICK[w], { p: p.isMe ? p.first : p.last, dp: dukeName(c, p), line: cap1(plLine(p)) }, { m: w === 'deac' ? 'flat' : 'smile', g: w === 'duke' ? 'wide' : 'point' }); spoke++;
    });
    var sideA = WHO.filter(function (w) { return picks[w] === a; }), sideB = WHO.filter(function (w) { return picks[w] === b; });
    if (sideA.length && sideB.length && R.chance(0.8)) {
      var minor = sideA.length <= sideB.length ? sideA : sideB, major = minor === sideA ? sideB : sideA, w1 = R.pick(major), w2 = R.pick(minor), pm = picks[w1], pn = picks[w2];
      var mv2 = { to: nm(w2), p: pm.isMe ? pm.first : pm.last, q: pn.isMe ? pn.first : pn.last, dq: dukeName(c, pn), dp: dukeName(c, pm), qppg: pn.a ? f1(pn.a.pts) : 'plenty', pppg: pm.a ? f1(pm.a.pts) : 'plenty' };
      say(c, w1, MU_JAB[w1], mv2, { to: w2, m: w1 === 'deac' ? 'mad' : 'smirk', g: 'point' });
      mv2.to = nm(w1);
      say(c, w2, MU_BACK[w2], mv2, { to: w1, m: w2 === 'deac' ? 'mad' : w2 === 'tripp' ? 'smirk' : 'open', g: w2 === 'tripp' ? 'palm' : 'chop' });
      if (R.chance(0.45)) { var w3 = R.pick(WHO.filter(function (w) { return w !== w1 && w !== w2; })); say(c, w3, MU_REF[w3], mv2, { m: w3 === 'deac' ? 'flat' : 'laugh', g: 'lean' }); }
    }
    var gap = Math.abs(a.ovr - b.ovr), loser = picks.tone === a ? b : a;
    if (gap >= 5 && R.chance(0.75)) {
      say(c, 'tone', c.m.gag.kids ? KIDS : KIDS_FIRST, { loser: loser.isMe ? loser.first : loser.last }, { m: 'laugh', g: 'up', sfx: 'laugh', rx: { duke: 'laugh', tripp: 'flat', deac: 'flat' } });
      if (c.m.gag.kids && R.chance(0.6)) { var kw = R.pick(['duke', 'deac']); say(c, kw, KIDS_RX[kw], {}, { to: 'tone', m: kw === 'deac' ? 'flat' : 'laugh', g: 'face' }); }
      c.fx.push(function (m) { m.gag.kids = (m.gag.kids || 0) + 1; });
    } else if (picks.deac !== picks.tripp && R.chance(0.6)) roast(c, R.pick(['tone', 'duke']), 'tripp');
    c.out.mu = { g: mu.G.id, a: a.id, b: b.id, an: a.name, bn: b.name, p: {} };
    WHO.forEach(function (w) { c.out.mu.p[w] = picks[w].id; });
    gfx(c, { type: 'picks', title: (a.isMe ? a.first : a.last).toUpperCase() + ' vs ' + b.last.toUpperCase(), rows: ['tone', 'deac', 'tripp', 'duke'].map(function (w) { return { who: w, abbr: (picks[w].isMe ? picks[w].first : picks[w].last).toUpperCase().slice(0, 9), color: picks[w].t.color, id: picks[w].t.id }; }) });
  }
  function vsCell(x) { return { name: x.name, pid: x.id, team: x.t.abbr, color: x.t.color, pos: x.pos, ht: htStr(x.ht), line: x.a ? f1(x.a.pts) + ' PPG · ' + f1(x.a.reb || 0) + ' RPG · ' + f1(x.a.ast || 0) + ' APG' : x.prev ? f1(x.prev.pts) + ' PPG LAST YEAR' : 'OVR ' + x.ovr, sup: x.sup, isMe: x.isMe }; }

  // ------------------------------------------------------------------ the rest of the rundown: segments that rotate
  function topic(c, kicker, title, sub) { gfx(c, { type: 'topic', kicker: kicker, title: title, sub: sub || '' }); }
  function tonight(c) { return c.games.concat(c.myG ? [c.myG] : []); }
  function playsTonight(c, id) { var x = c.F.P[id]; if (!x) return null; var g = null; tonight(c).forEach(function (G) { if (G.h === x.t || G.a === x.t) g = G; }); return g ? { x: x, G: g } : null; }
  function titlePick(c, w) {
    var F = c.F, b = c.m.bias, R = mkRng(strHash('title:' + (c.st.season) + w + (c.st.player.name || ''))), byR = F.order.slice().sort(function (x, y) { return y.rating - x.rating; });
    if (w === 'deac') return (b.boy && F.P[b.boy] && R.chance(0.5) ? F.P[b.boy].t : byR[R.int(0, 1)]);
    if (w === 'tone') return (b.big && F.P[b.big] ? F.P[b.big].t : byR[R.int(0, 3)]);
    if (w === 'duke') return F.T[b.old] || byR[R.int(0, 5)];
    return (b.guy && F.P[b.guy] && R.chance(0.6) ? F.P[b.guy].t : byR[R.int(14, Math.min(26, byR.length - 1))]);
  }
  var MAIL = [
    function (c, q) {
      q("Who at the desk wins a game of one-on-one?");
      say(c, 'tone', "Me. Next question.", {}, { m: 'flat', g: 'palm' });
      say(c, 'duke', "In my prime? Me. Right now? Still me, 'cause Tone can't get up out that chair.", {}, { to: 'tone', m: 'laugh', g: 'point', rx: { deac: 'laugh' } });
      say(c, 'tripp', "I'd win. I'd refuse to play. You can't beat a man who isn't there.", {}, { m: 'smirk', g: 'palm' });
      say(c, 'deac', "I'd officiate. *Somebody* at this desk needs to be held to a standard.", {}, { m: 'flat', g: 'chop' });
    },
    function (c, q) {
      q("Tone, is it true you once ate an entire team dinner by yourself?");
      say(c, 'tone', "That's cap. It was a team *lunch*. And I left the salad.", {}, { m: 'flat', g: 'palm' });
      say(c, 'duke', "I was there! He ate the salad too! He done ate the *bowl*!", {}, { to: 'tone', m: 'laugh', g: 'point', rx: { deac: 'laugh', tripp: 'laugh', tone: 'smirk' }, sfx: 'laugh' });
      say(c, 'tone', "It was a bread bowl, Duke. That's what it's *for*, bro.", {}, { to: 'duke', m: 'smirk', g: 'shrug' });
    },
    function (c, q) {
      q("Duke, how many rings would you win if you played today?");
      say(c, 'duke', "Today? With these rules? Five. Maybe six. Can't nobody touch you no more!", {}, { m: 'open', g: 'wide' });
      say(c, 'tone', "Zero. Same as before. Some things just *consistent*.", {}, { to: 'duke', m: 'laugh', g: 'lean', rx: { deac: 'laugh', tripp: 'laugh', duke: 'shock' }, sfx: 'laugh' });
      say(c, 'deac', "The math on zero is undefeated, Duke.", {}, { to: 'duke', m: 'smirk', g: 'point' });
    },
    function (c, q) {
      q("Tripp, have you ever dunked a basketball?");
      say(c, 'tripp', "I've dunked in ways you can't see.", {}, { m: 'smirk', g: 'palm' });
      say(c, 'tone', "…What that even *mean*?", {}, { to: 'tripp', m: 'shock', g: 'shrug' });
      say(c, 'tripp', "Emotionally. Intellectually. And once on a lowered rim, at a cousin's wedding.", {}, { to: 'tone', m: 'flat', g: 'count' });
      say(c, 'duke', "They had a rim at the weddin'?", {}, { to: 'tripp', m: 'shock', g: 'lean' });
      say(c, 'tripp', "It was a good wedding.", {}, { to: 'duke', m: 'smile', g: 'palm', rx: { tone: 'laugh', deac: 'flat' } });
    },
    function (c, q) {
      q("Deacon, have you ever admitted you were wrong?");
      say(c, 'deac', "Once. I thought I had made a mistake. I hadn't. So I was wrong about being wrong. That is the only time.", {}, { m: 'flat', g: 'count' });
      say(c, 'tone', "That's the most Deacon answer I ever heard in my life, I'm bein' real.", {}, { to: 'deac', m: 'laugh', g: 'lean', rx: { duke: 'laugh', tripp: 'smirk' } });
    },
    function (c, q) {
      var top = c.F.order.filter(function (t) { return t.hw + t.hl >= 3; }).sort(function (a, b) { return b.hw / (b.hw + b.hl) - a.hw / (a.hw + a.hl); })[0], any = c.R.pick(c.F.order);
      q("What's the hardest arena in the league to play in?");
      if (top) say(c, 'deac', "{city}. The {T} are {r} in that building. It takes years off your life.", { city: top.city, T: top.name, r: top.hw + '-' + top.hl }, { m: 'flat', g: 'point' });
      say(c, 'tone', "{city}. The rims hate you and the hotel got *one* elevator.", { city: any.city }, { m: 'smile', g: 'lean' });
      say(c, 'duke', "Anywhere with stairs, Lord.", {}, { m: 'flat', g: 'shrug', rx: { tone: 'laugh' } });
      say(c, 'tripp', "My high school gym. I never played there. *That's* how hard it was.", {}, { m: 'smirk', g: 'palm' });
    },
    function (c, q) {
      q("Who's the best dressed at the desk?");
      say(c, 'tripp', "Me. This suit is *seafoam*.", {}, { m: 'smirk', g: 'tie' });
      say(c, 'deac', "You look like a mint that fell on the floor.", {}, { to: 'tripp', m: 'flat', g: 'point', rx: { tone: 'laugh', duke: 'laugh' }, sfx: 'laugh' });
      say(c, 'tone', "My suit took two sheep. I'm the best dressed by *volume*.", {}, { m: 'smile', g: 'wide' });
      say(c, 'duke', "I got this jacket in 1996 and it still mostly button.", {}, { m: 'open', g: 'tie' });
    },
    function (c, q) {
      q("If you could add one rule to basketball, what would it be?");
      say(c, 'duke', "Four-pointers. From the parkin' lot.", {}, { m: 'open', g: 'up' });
      say(c, 'tone', "Free throws don't count. For or against. Just skip 'em. Unc approved.", {}, { m: 'flat', g: 'palm', rx: { duke: 'laugh' } });
      say(c, 'deac', "A technical foul for every excuse in a press conference.", {}, { m: 'flat', g: 'chop' });
      say(c, 'tripp', "The team that's losing gets a goat. I haven't worked out what the goat does.", {}, { m: 'smirk', g: 'palm', rx: { deac: 'flat', tone: 'laugh' } });
    },
    function (c, q) {
      q("Tone and Duke: who won when you two played each other?");
      say(c, 'tone', "Me. Every time. I got the jewelry to prove it.", {}, { m: 'smirk', g: 'lean' });
      say(c, 'duke', "I dunked on him in '93! It's on *tape*!", {}, { to: 'tone', m: 'open', g: 'up' });
      say(c, 'tone', "One time! He been livin' in that dunk for thirty years. He get *mail* there.", {}, { to: 'duke', m: 'laugh', g: 'point', rx: { deac: 'laugh', tripp: 'laugh', duke: 'smirk' }, sfx: 'laugh' });
    },
    function (c, q) {
      q("Do any of you actually watch the games?");
      say(c, 'deac', "Every minute. With a legal pad.", {}, { m: 'flat', g: 'chop' });
      say(c, 'tone', "I watch till the snacks run out.", {}, { m: 'smile', g: 'shrug' });
      say(c, 'duke', "First quarter and the last two minutes. That's where they keep the basketball at.", {}, { m: 'open', g: 'count' });
      say(c, 'tripp', "I prefer not to. Watching the game *biases* you.", {}, { m: 'smirk', g: 'palm', rx: { deac: 'mad' } });
    },
    function (c, q) {
      var v = meVars(c), st = c.m.me;
      q("Big " + v.mefirst + " fan here. What's his ceiling?");
      say(c, 'deac', st.deac >= 0 ? "All-League. I'm not being generous. I'm being *early*." : "A good starter. There's no shame in that, although I'm about to say it like there is.", v, { m: 'flat', g: 'point' });
      say(c, 'tone', "Kid got no ceiling. He got a *sunroof*.", v, { m: 'smile', g: 'up' });
      say(c, 'duke', "His ceilin' is the roof! …Hold on.", v, { m: 'shock', g: 'shrug', rx: { tone: 'laugh' } });
      say(c, 'tripp', st.tripp >= 0 ? "There is no ceiling. There is no building. {me} is *weather*." : "His ceiling is a very nice floor.", v, { m: 'smirk', g: 'palm' });
    }
  ];
  var STAT_CATS = { reb: ['rebounds', "Rebounds is just shots that didn't want to go in. Somebody's got to adopt 'em.", "I averaged thirteen boards a night for a decade. And the ones I didn't get, I didn't *want*."],
    ast: ['assists', "An assist is when you let somebody else have the fun. I never understood it.", "I had an assist once. Felt weird. Didn't do it again."],
    stl: ['steals', "Steals! That's the only crime you get cheered for.", "I never got steals. I was too tall to bend down."],
    blk: ['blocks', "A block is just sayin' 'no' with your whole arm.", "I blocked a shot so hard one time the ball filed a *complaint*."],
    tpm: ['made threes', "Threes. In my day that was a bad shot. Now it's the only shot. I blame computers.", "I shot one three my whole career. It's still up there."] };
  var SEGS = [
    { id: 'title', w: function (c) { return !c.m.title && c.kind === 'pre' && c.st.phase === 'regular' ? 50 : 0; }, run: function (c) {
      var T = {}; WHO.forEach(function (w) { T[w] = titlePick(c, w); });
      topic(c, 'ON THE RECORD', 'TITLE PICKS', 'WHO WINS IT ALL');
      say(c, 'deac', ["Before this season gets any older, I want everyone at this desk *on the record*. Who wins the championship? I'll start.", "It's early, and that's the point. Title picks. On the record. No take-backs."], {}, { m: 'flat', g: 'point', cam: 'wide' });
      say(c, 'deac', "The {T}. {star} is the best player on the best roster. Write it down.", { T: T.deac.name, star: T.deac.star.last }, { m: 'flat', g: 'chop' });
      say(c, 'tone', "{T}. They got {big}, and in the playoffs, the big fella eat.", { T: T.tone.name, big: T.tone.big.last }, { m: 'smile', g: 'lean' });
      say(c, 'duke', "My {T}! Every year I pick 'em, and one of these years I'm gon' be right!", { T: T.duke.name }, { m: 'open', g: 'up' });
      say(c, 'tone', "Duke been pickin' the {T} since he played for 'em. They ain't win *then* neither.", { T: T.duke.name }, { to: 'duke', m: 'laugh', g: 'point', rx: { deac: 'laugh', tripp: 'smirk', duke: 'flat' }, sfx: 'laugh' });
      say(c, 'tripp', "The {T}.", { T: T.tripp.name }, { m: 'smirk', g: 'palm' });
      say(c, 'deac', "The *{T}*?! Based on *what*?", { T: T.tripp.name }, { to: 'tripp', m: 'mad', g: 'wide' });
      var guy = c.F.P[c.m.bias.guy];
      say(c, 'tripp', guy && guy.t === T.tripp ? "{guy}. That's the whole answer. *{guy}.*" : "A feeling. And when have my feelings ever been wrong? Don't answer that.", { guy: guy ? guy.name : '' }, { to: 'deac', m: 'flat', g: 'palm' });
      gfx(c, { type: 'picks', title: 'TITLE PICKS', rows: ['tone', 'deac', 'tripp', 'duke'].map(function (w) { return { who: w, abbr: T[w].abbr, color: T[w].color, id: T[w].id }; }) });
      c.fx.push(function (m) { m.title = { deac: T.deac.id, tone: T.tone.id, duke: T.duke.id, tripp: T.tripp.id }; });
    } },
    { id: 'fraud', w: function (c) { var t = fraudTeam(c); return t && !c.m.bias.fraud ? 9 : 0; }, run: function (c) {
      var T = fraudTeam(c), soft = T.sos < 0.47, v = { T: T.name, rec: recSay(T), sosrec: T.ow + '-' + T.ol, diff: f1(Math.max(0, T.diff)), city: T.city };
      topic(c, 'CONTENDER OR PRETENDER', T.full.toUpperCase(), recSay(T) + ' · ' + ord(T.rank) + ' IN THE LEAGUE');
      say(c, 'deac', "The {T} are {rec}. And I don't believe a *single* win of it.", v, { m: 'mad', g: 'point', cam: 'wide' });
      say(c, 'deac', soft ? "The teams they've played are a combined {sosrec}. That's not a schedule. That's a *welcome basket*." : "They're winning by {diff} a night. That's not dominance. That's a coin with a favorite side.", v, { m: 'flat', g: 'count' });
      var d = c.R.pick(['tone', 'duke']);
      say(c, d, d === 'tone' ? "Deacon, they're {rec}. You can only beat who they put in front of you. Nobody hands the wins back." : "A win's a win! They don't put an asterisk in the standings! …Do they?", v, { to: 'deac', m: d === 'tone' ? 'flat' : 'shock', g: 'palm' });
      say(c, 'tripp', "Pretenders? The {T} are the only *honest* team in the league. They've never claimed to be good. They just keep winning by accident.", v, { m: 'smirk', g: 'palm' });
      say(c, 'deac', "Put it on the record. *Pretenders.* Come find me in a month.", v, { m: 'mad', g: 'slam', sfx: 'slam' });
      c.fx.push(function (m) { m.bias.fraud = T.id; m.takes.push({ who: 'deac', k: 'fraud', t: T.id, wk: c.F.week, w: T.w, l: T.l }); });
    } },
    { id: 'receipts', w: function (c) { return dueTake(c) ? 30 : 0; }, run: function (c) {
      var d = dueTake(c), T = c.F.T[d.t], sw = T.w - d.w, sl = T.l - d.l, good = sw / Math.max(1, sw + sl) >= 0.6, v = { T: T.name, wk: numW(d.wk), s: recW(sw, sl), city: T.city, rec: recSay(T) };
      topic(c, 'RECEIPTS', T.full.toUpperCase(), 'WEEK ' + d.wk + ': "PRETENDERS" · ' + sw + '-' + sl + ' SINCE');
      if (good) {
        say(c, 'tone', "Deacon. Week {wk}. You called the {T} pretenders. They {s} since. You wanna tell the people somethin'?", v, { to: 'deac', m: 'smirk', g: 'lean', cam: 'wide' });
        say(c, 'duke', "Say it, Deacon! Say the words! 'I. Was. Wrong.'", v, { to: 'deac', m: 'laugh', g: 'point' });
        say(c, 'deac', "They have improved. *Because* I said it. That locker room heard me. You're welcome, {city}.", v, { m: 'flat', g: 'palm', rx: { tone: 'laugh', duke: 'laugh', tripp: 'smirk' }, sfx: 'laugh' });
        say(c, 'tripp', "I'd like it noted that I defended them. By accident. But it counts.", v, { m: 'smirk', g: 'count' });
      } else {
        say(c, 'deac', "Week {wk}. I sat in this chair and I told you the {T} were pretenders. They are {s} since. I don't guess. I *diagnose*.", v, { m: 'smirk', g: 'point', cam: 'wide' });
        say(c, 'tone', "He right. I hate it. He right.", v, { m: 'flat', g: 'face' });
        say(c, 'duke', "Aw, don't go tellin' him that. Now he gon' bring it up at supper.", v, { to: 'tone', m: 'laugh', g: 'shrug' });
      }
      c.fx.push(function (m) { m.takes = m.takes.filter(function (t) { return !(t.k === 'fraud' && t.t === d.t); }); m.bias.fraud = null; });
    } },
    { id: 'hotseat', w: function (c) { return coldTeam(c) ? 8 : 0; }, run: function (c) {
      var T = coldTeam(c), v = { T: T.name, n: numW(-T.streak), rec: recSay(T), star: T.star.last, coach: T.coach ? T.coach.last || T.coach.name : 'the coach', city: T.city };
      topic(c, 'THE HOT SEAT', T.full.toUpperCase(), numW(-T.streak).toUpperCase() + ' STRAIGHT LOSSES · ' + recSay(T));
      say(c, 'deac', "The {T} have lost {n} straight. They're {rec}. Somebody has to answer for this. *Who?*", v, { m: 'mad', g: 'point', cam: 'wide' });
      say(c, 'tone', ["That's on {star}. He the guy. When it's good you get the shoe deal. When it's bad you get the blame.", "It ain't the coach missin' them shots. It's {star}. Big dogs got to bark. That's facts."], v, { m: 'flat', g: 'lean' });
      say(c, 'duke', ["Fire the coach! Fire the trainer! Fire the fella who do the popcorn! Clean house!", "Trade everybody. Trade the mascot. I done seen the mascot. He ain't tryin' neither."], v, { m: 'open', g: 'wide', rx: { tone: 'laugh' } });
      say(c, 'tripp', ["The {T} aren't losing. They're *composting*. Give it time. Something's going to grow.", "Everyone sees {n} losses. I see {n} lessons. The {T} are the best-educated team in basketball."], v, { m: 'smirk', g: 'palm' });
      say(c, 'deac', ["Coach {coach} should be checking the locks on that office.", "If I'm in {city}, I'm not buying a house right now. I'm *renting*."], v, { m: 'flat', g: 'chop' });
    } },
    { id: 'power', w: function (c) { return c.F.gmax >= 5 && c.st.phase === 'regular' ? 7 : 0; }, run: function (c) {
      var top = c.F.order.slice(0, 3), R = c.R, byDiff = c.F.order.slice().sort(function (a, b) { return b.diff - a.diff; })[0], low = c.F.order[R.int(12, Math.min(22, c.F.order.length - 1))];
      gfx(c, { type: 'list', kicker: 'THE TABLE', title: 'BEST IN THE LEAGUE', rows: top.map(function (t, i) { return { n: i + 1, name: t.full, team: t.abbr, color: t.color, val: recSay(t) }; }) });
      say(c, 'deac', "Simple question, and I want simple answers. Who is the best team in basketball *right now*?", {}, { m: 'flat', g: 'point', cam: 'wide' });
      say(c, 'deac', "It's the {T}. {d} a night. Nobody else is doing that.", { T: byDiff.name, d: cap1(signed(byDiff.diff)) }, { m: 'flat', g: 'chop' });
      say(c, 'tone', "I got the {T}. {rec}. And {big} a problem down low.", { T: top[0].name, rec: recSay(top[0]), big: top[0].big.last }, { m: 'smile', g: 'lean' });
      say(c, 'duke', "Whoever in first! That's why they *call* it first!", {}, { m: 'open', g: 'shrug' });
      say(c, 'tripp', "The {T}. Yes, they're {rec}. That's what makes them dangerous. Nobody's watching them. *I'm* watching them.", { T: low.name, rec: recSay(low) }, { m: 'smirk', g: 'palm' });
      roast(c, R.pick(['tone', 'duke', 'deac']), 'tripp');
    } },
    { id: 'heater', w: function (c) { return hotPlayer(c) ? 9 : 0; }, run: function (c) {
      var x = hotPlayer(c), r = x.rec, v = { p: x.name, last: x.isMe ? x.first : x.last, a: r[2].L.pts, b: r[1].L.pts, c: r[0].L.pts, T: x.t.name };
      gfx(c, { type: 'stat', name: x.name, team: x.t.abbr, color: x.t.color, pid: x.id, label: 'LAST THREE GAMES', cells: [['', r[2].L.pts], ['', r[1].L.pts], ['', r[0].L.pts], ['AVG', f1(x.l3)]] });
      say(c, 'deac', "{p}. Last three games: {a}, {b}, {c}. I want to talk about it, because we are watching something.", v, { m: 'flat', g: 'count', cam: 'wide' });
      say(c, 'tone', ["Put some *gravy* on it! That man feedin' families right now.", "{a}, {b}, {c}? Put some *gravy* on that! That's Sunday dinner numbers."], v, { m: 'laugh', g: 'up', sfx: 'laugh' });
      say(c, 'tripp', x.id === c.m.bias.guy ? "I *told* you. I told every one of you. Apologies can be submitted in writing." : ["Empty calories. Who were those games against? I looked it up. *Teams.*", "Three games. Call me when it's three *years*."], v, { m: 'smirk', g: 'palm' });
      say(c, 'duke', ["I had three games like that one time. Not in a row. Not in the same year. But I had 'em.", "{last} hotter than a car seat in July, I tell you what."], v, { m: 'open', g: 'shrug' });
    } },
    { id: 'leaders', w: function (c) { return c.F.gmax >= 4 ? 6 : 0; }, run: function (c) {
      var key = c.R.pick(Object.keys(STAT_CATS)), L = null; try { L = c.S.statLeaders(c.st, key, 2); } catch (e) { L = null; }
      if (!L || L.length < 2) { key = 'reb'; try { L = c.S.statLeaders(c.st, key, 2); } catch (e2) { L = null; } }
      if (!L || L.length < 2) return false;
      var C = STAT_CATS[key], v = { p: L[0].name, cat: C[0], v: f1(L[0].val), gap: f1(L[0].val - L[1].val), p2: L[1].name };
      gfx(c, { type: 'list', kicker: 'STAT OF THE NIGHT', title: C[0].toUpperCase() + ' PER GAME', rows: L.map(function (x, i) { return { n: i + 1, name: x.name, team: x.abbr, val: f1(x.val), isMe: x.isMe }; }) });
      say(c, 'deac', L[0].isMe ? "Stat of the night, and look at the name. {p} leads this entire league in {cat}. {v} a game." : "Stat of the night. {p} leads this league in {cat}: {v} a game. {p2} is second, {gap} back.", v, { m: 'flat', g: 'point', cam: 'wide' });
      say(c, 'duke', C[1], v, { m: 'open', g: 'shrug' });
      say(c, 'tone', C[2], v, { m: 'smirk', g: 'lean', rx: { duke: 'laugh' } });
      say(c, 'tripp', ["I don't trust any stat with a leaderboard. The moment you rank it, it stops being true.", "{cat} are the most *selfish* stat in basketball, if you think about it. I have. For hours."], v, { m: 'smirk', g: 'palm' });
    } },
    { id: 'mail', w: function () { return 6; }, run: function (c) {
      var bit = null, seen = c.m.gag.mail || [], idx = -1;
      for (var i = 0; i < 6 && idx < 0; i++) { var k = c.R.int(0, MAIL.length - 1); if (seen.indexOf(k) < 0) idx = k; }
      if (idx < 0) idx = c.R.int(0, MAIL.length - 1);
      bit = MAIL[idx];
      var names = ['Marcy', 'Big Lou', 'Priya', 'Coach Dan', 'Tasha', 'Old Pete', 'Renzo', 'Grandma June', 'DeAndre', 'Wendell'], city = c.R.pick(c.F.order).city, name = c.R.pick(names);
      bit(c, function (text) {
        topic(c, 'VIEWER MAIL', '"' + text + '"', name.toUpperCase() + ' · ' + city.toUpperCase());
        say(c, 'deac', "Viewer mail. {name}, from {city}, writes: '{q}'", { name: name, city: city, q: text }, { m: 'smile', g: 'read', cam: 'wide' });
      });
      c.fx.push(function (m) { m.gag.mail = (m.gag.mail || []).concat([idx]).slice(-7); });
    } },
    { id: 'oldschool', w: function (c) { return c.F.gmax >= 3 ? 5 : 0; }, run: function (c) {
      var ts = c.F.order.filter(function (t) { return t.pf != null; }), avg = 0; ts.forEach(function (t) { avg += t.pf; }); avg /= Math.max(1, ts.length);
      var top = ts.slice().sort(function (a, b) { return b.pf - a.pf; })[0];
      topic(c, 'BACK IN MY DAY', 'COULD THEY PLAY TODAY?', 'LEAGUE AVERAGE: ' + f1(avg) + ' POINTS A GAME');
      say(c, 'deac', "Teams in this league are averaging {avg} points a night. The {T} are putting up {top}. Tone. Duke. Could you two have *survived* in this era?", { avg: f1(avg), T: top.name, top: f1(top.pf) }, { m: 'smile', g: 'point', cam: 'wide' });
      say(c, 'tone', "Survived? I'd average forty. Ain't nobody allowed to touch nobody. I'd be in the paint with a *lawn chair*.", {}, { m: 'laugh', g: 'wide' });
      say(c, 'duke', "They'd have to change the rules back just to stop me. And then I'd foul out. But a *fun* foul out.", {}, { m: 'open', g: 'up' });
      say(c, 'tripp', "The best basketball ever played was the two-handed set shot. Everything since has been *decoration*.", {}, { m: 'smirk', g: 'palm' });
      say(c, 'tone', c.m.gag.noun ? "This from the man who brought us the {noun}." : "Tripp wasn't alive for that. Tripp ain't hardly alive for *this*.", { noun: c.m.gag.noun }, { to: 'tripp', m: 'laugh', g: 'point', rx: { duke: 'laugh', deac: 'laugh', tripp: 'flat' }, sfx: 'laugh' });
    } },
    { id: 'race', w: function (c) { return c.st.phase === 'regular' && c.F.week >= seasonAt(c.st, 0.62) && c.F.order.length >= 12 && c.F.my && c.F.my.conf ? 11 : 0; }, run: function (c) {
      // v64: the race is inside a conference: six get in, seven through ten play in, eleven goes home
      var my = c.F.my, cf = my.conf, O = c.F.order.filter(function (t) { return t.conf === cf; });
      var t6 = O[5], t7 = O[6], t10 = O[9], t11 = O[10], far = O[c.R.int(11, Math.min(13, O.length - 1))], left = Math.max(1, (c.st.schedule ? c.st.schedule.length : 82) - c.F.week + 1);
      gfx(c, { type: 'list', kicker: cf.toUpperCase() + ' · TOP 6 IN, 7-10 PLAY-IN', title: 'PLAYOFF RACE', rows: O.slice(4, 11).map(function (t, i) { return { n: i + 5, name: t.full, team: t.abbr, color: t.color, val: recSay(t), isMe: t.mine, cut: i === 1 || i === 5 }; }) });
      say(c, 'deac', "{left} to play in the {cf}. Six teams get in clean. The {a} hold the sixth spot at {ar}, the {b} are seventh at {br}, and seventh means the play-in. One bad week and you're playing for your life.", { left: cap1(numW(left)), cf: cf, a: t6.name, ar: recSay(t6), b: t7.name, br: recSay(t7) }, { m: 'flat', g: 'count', cam: 'wide' });
      var pk = c.R.chance(0.5) ? t6 : t7;
      say(c, 'tone', "Give me the {T}. You don't want no play-in. One game, anything happen. I seen a fifty-win team go home in one night.", { T: pk.name }, { m: 'smile', g: 'lean' });
      say(c, 'duke', "The {T} hangin' on to tenth! Tenth gets you in the door! I'd take tenth! I *was* tenth!", { T: t10.name }, { m: 'open', g: 'point' });
      if (t11) say(c, 'deac', "And the {T} are eleventh at {rec}. Eleventh gets you a tee time.", { T: t11.name, rec: recSay(t11) }, { m: 'flat', g: 'read' });
      say(c, 'tripp', "The {T}.", { T: far.name }, { m: 'smirk', g: 'palm' });
      say(c, 'deac', "The {T} are {rec}! They'd need everybody above them to forget how to play basketball!", { T: far.name, rec: recSay(far) }, { to: 'tripp', m: 'mad', g: 'wide' });
      say(c, 'tripp', "So you're saying there's a path.", {}, { to: 'deac', m: 'smirk', g: 'palm', rx: { tone: 'laugh', duke: 'laugh', deac: 'mad' } });
      if (my.crank >= 4 && my.crank <= 12) say(c, 'deac', "And the {my}? {rec}. Sitting {o} in the {cf}. {me} has {left} games to decide what kind of spring he's going to have.", { my: my.name, rec: recSay(my), o: ordW(my.crank) || ord(my.crank), cf: cf, me: c.F.me.name, left: numW(left) }, { m: 'flat', g: 'point' });
    } },
    { id: 'take', w: function (c) { return c.kind === 'pre' && trippTake(c) ? 9 : 0; }, run: function (c) {
      var t = trippTake(c);
      topic(c, "TRIPP'S TAKE", t.card, 'ON THE RECORD');
      say(c, 'deac', ["It's that time. Heaven help us. *Tripp's Take.*", "We're contractually obligated to do this. Tripp. Your take of the night."], {}, { to: 'tripp', m: 'flat', g: 'face', cam: 'wide' });
      say(c, 'tripp', t.line, {}, { m: 'smirk', g: 'point' });
      say(c, 'tripp', ["You heard it here. And only here. Because nobody else would say it.", "I'll take my apology in advance."], {}, { m: 'smile', g: 'palm' });
      say(c, c.R.pick(['deac', 'tone', 'duke']), ["Nobody else would say it because nobody else gets paid to be *wrong on purpose*.", "Write it down. Laminate it. I want that one for later.", "Somebody save the tape. I want that played at his retirement."], {}, { to: 'tripp', m: 'laugh', g: 'point' });
      c.out.tt = t.data;
    } },
    { id: 'vault', w: function (c) { return c.kind === 'pre' && c.games.length >= 2 ? 8 : 0; }, run: function (c) {
      var best = null, bs = -1; c.games.forEach(function (G) { if (c.gotw === G) return; var p = pickGame(c, 'duke', G); if (p.conf > bs) { bs = p.conf; best = { G: G, t: p.t }; } });
      if (!best) return false;
      var X = best.t, Y = other(best.G, X), vr = c.m.gag.vault || [0, 0], v = { X: X.name, Y: Y.name, w: vr[0], l: vr[1] };
      topic(c, "DUKE'S VAULT", X.full.toUpperCase(), 'OVER THE ' + Y.name.toUpperCase() + ' · VAULT RECORD ' + vr[0] + '-' + vr[1]);
      say(c, 'duke', ["It's time for the *Vault*! One game. One lock. Guaranteed.", "Open the Vault! I got one tonight, and it's so safe I'd leave my lunch in there."], v, { m: 'open', g: 'up', cam: 'wide' });
      if (!vr[0] && !vr[1]) { say(c, 'deac', "He has a *segment* now.", v, { to: 'tone', m: 'flat', g: 'face' }); }
      say(c, 'duke', "The {X} over the {Y}. *Lock it in the vault!*", v, { m: 'open', g: 'slam', sfx: 'slam' });
      if (vr[0] + vr[1] >= 2) say(c, 'tone', vr[0] >= vr[1] ? "The Vault is {w}-and-{l}. I'll be honest, I'm a little scared of the Vault." : "The Vault is {w}-and-{l}, y'all. That vault got a *screen door*.", v, { to: 'duke', m: 'laugh', g: 'lean', rx: { deac: 'laugh' } });
      else say(c, 'tone', "Last thing Duke locked up was his keys. In the car. With the car runnin'.", v, { to: 'duke', m: 'laugh', g: 'lean', rx: { deac: 'laugh', tripp: 'smirk' } });
      c.out.vault = { g: best.G.id, t: X.id };
    } },
    { id: 'left', w: function (c) { return badNight(c) ? 8 : 0; }, run: function (c) {
      var x = badNight(c), L = x.lastG.L, v = { p: x.name, last: x.last, m: L.fgm, a: L.fga, pts: L.pts, opp: c.F.T[x.lastG.opp] ? c.F.T[x.lastG.opp].name : 'them' };
      gfx(c, { type: 'stat', name: x.name, team: x.t.abbr, color: x.t.color, pid: x.id, label: "TONE'S LEFTOVERS · LAST GAME", cells: [['PTS', L.pts], ['FG', L.fgm + '/' + L.fga], ['REB', L.reb], ['AST', L.ast]] });
      say(c, 'tone', "Time for *Leftovers*. That's where we look at what somebody left on the floor. {p}, last game: {m}-for-{a}. {pts} points.", v, { m: 'smirk', g: 'read', cam: 'wide' });
      say(c, 'duke', ["{m}-for-{a}?! I done shot better'n that with a broke hand. I shot better'n that *asleep*.", "{m}-for-{a}. Lord. He oughta have to pay for his own ticket."], v, { m: 'shock', g: 'wide' });
      say(c, 'deac', "A star is allowed a bad night. He is not allowed *that*.", v, { m: 'mad', g: 'chop' });
      say(c, 'tripp', x.id === c.m.bias.nemesis ? "I have been saying this for *years*. Nobody listened. Look at the numbers. Look at them!" : "I thought it was his best game. He took what the defense gave him. The defense gave him *nothing*.", v, { m: 'smirk', g: 'palm' });
      say(c, 'tone', "Wrap it up. Put it in the fridge. That's *Leftovers*.", v, { m: 'laugh', g: 'chop' });
    } },
    { id: 'allstar', w: function (c) { var me = c.F.me; return c.st.phase === 'regular' && c.F.week >= seasonAt(c.st, 0.5) && c.F.week <= seasonAt(c.st, 0.875) && me.a && me.g >= 8 ? 7 : 0; }, run: function (c) {
      var me = c.F.me, v = meVars(c), sc = function (x) { return x.ovr + (x.t.pct - 0.5) * 8 + (x.a ? clamp((x.a.pts - 14) * 0.25, -3, 4) : 0); };
      var all = c.F.best.slice().sort(function (a, b) { return sc(b) - sc(a); }), r = all.indexOf(me) + 1, st = c.m.me;
      v.r = ord(r);
      gfx(c, statCard(c, me, 'ALL-STAR CASE · 24 SPOTS'));
      say(c, 'deac', "Twenty-four players make the All-Star team. Is {mefull} one of them? {mppg} points, {mrpg} rebounds, {mapg} assists. Make your case.", v, { m: 'flat', g: 'point', cam: 'wide' });
      if (r <= 24) {
        say(c, 'tone', "He in. Easy. I got him {r} on my list, and unc list don't lie.", v, { m: 'smile', g: 'lean' });
        say(c, 'tripp', st.tripp > 0 ? "In? He should be *starting*. He should be the *captain*. He should pick the uniforms." : "It's a popularity contest, and I refuse to be popular.", v, { m: 'smirk', g: 'palm' });
        say(c, 'duke', "Put the kid in! I'll drive him there myself! Somebody tell me where it's at!", v, { m: 'open', g: 'up' });
      } else {
        say(c, 'tone', "Not yet. I got him around {r}. He knockin' on the door. Door ain't open yet.", v, { m: 'flat', g: 'lean' });
        say(c, 'tripp', st.tripp > 0 ? "It's a crime. An actual crime. I'm calling someone after the show." : "No. And I'd like it on the record that I said no *first*.", v, { m: 'smirk', g: 'palm' });
        say(c, 'duke', "Next year, young fella. I ain't make it my first couple years neither. I was busy eatin'.", v, { m: 'smile', g: 'shrug' });
      }
    } }
  ];
  function fraudTeam(c) { var best = null; c.F.order.forEach(function (t) { if (!best && !t.mine && t.g >= 6 && t.pct >= 0.58 && t.n >= 5 && (t.sos < 0.46 || t.diff < 1.5)) best = t; }); return best; }
  function dueTake(c) { var d = null; (c.m.takes || []).forEach(function (t) { var T = c.F.T[t.t]; if (!d && t.k === 'fraud' && T && c.F.week - t.wk >= 5 && (T.w + T.l - t.w - t.l) >= 4) d = t; }); return d; }
  function coldTeam(c) { var worst = null; c.F.order.forEach(function (t) { if (t.streak <= -4 && !t.mine && (!worst || t.streak < worst.streak)) worst = t; }); return worst; }
  function hotPlayer(c) { var best = null; c.F.order.forEach(function (t) { t.ps.slice(0, 3).forEach(function (x) { if (x.rec.length >= 3 && x.l3 >= 27 && x.a && x.l3 - x.a.pts >= 3 && (!best || x.l3 > best.l3)) best = x; }); }); return best; }
  function badNight(c) { var worst = null, ws = 1; c.F.order.forEach(function (t) { var x = t.star; if (x.isMe || !x.lastG || x.ovr < 80) return; var L = x.lastG.L; if (L.fga >= 11) { var p = L.fgm / L.fga; if (p <= 0.3 && p < ws) { ws = p; worst = x; } } }); return worst; }
  function trippTake(c) {
    if (c._tt !== undefined) return c._tt;
    var R = mkRng(strHash('tt:' + c.key)), b = c.m.bias, opts = [], me = c.F.me, st = c.m.me || {};
    tonight(c).forEach(function (G) {
      var pf = Math.max(G.p, 1 - G.p);
      if (pf >= 0.66) opts.push({ w: 1.5, card: G.dog.name.toUpperCase() + ' BY 10+', line: R.pick(["The " + G.dog.name + " don't just beat the " + G.fav.name + " tonight. They win by *double digits*. Ten or more. Book it.",
        "Everyone has the " + G.fav.name + ". I have the " + G.dog.name + ". By ten. *At least* ten. I'd say twenty but I'm being conservative.", "The " + G.dog.name + " by double digits. I know what the standings say. The standings have never met me."]), data: { k: 'dog', g: G.id, t: G.dog.id, tn: G.dog.name } });
      [G.h.star, G.a.star].forEach(function (x) { if (!x.isMe && x.a && x.a.pts >= 21) { var n = Math.round(x.a.pts - 7); opts.push({ w: x.id === b.nemesis ? 3 : 1, card: x.last.toUpperCase() + ' UNDER ' + n, line: R.pick([x.name + " scores under " + n + " tonight. *Under.* I've seen his aura. It's beige.",
        x.name + " doesn't get to " + n + " tonight. I watched him get off the bus. He stepped down with the *wrong foot*.", "Write this down. " + x.name + ". Fewer than " + n + " points. The league has caught up to him, and I'm the only one who noticed.",
        x.name + " under " + n + ". He's been getting his numbers. Tonight the numbers get *him*."]), data: { k: 'under', p: x.id, pn: x.name, n: n } }); } });
      var avgT = (G.h.pf && G.a.pf && G.h.n >= 3 && G.a.n >= 3) ? G.h.pf + G.a.pf : 0;
      if (avgT) {
        var lo2 = Math.round((avgT - 22) / 5) * 5, hi2 = Math.round((avgT + 22) / 5) * 5, nm2 = G.a.name + '–' + G.h.name;
        opts.push({ w: 0.8, card: 'UNDER ' + lo2 + ' TOTAL POINTS', line: R.pick(["The " + G.a.name + " and the " + G.h.name + " combine for fewer than " + lo2 + " points tonight. Both teams. *Combined.* It's going to be a rock fight, and I brought rocks.",
          nm2 + ". Under " + lo2 + " total. I've seen both offenses. I've also seen paint dry. I prefer the paint."]), data: { k: 'totU', g: G.id, n: lo2, tn: nm2 } });
        opts.push({ w: 0.8, card: hi2 + '+ TOTAL POINTS', line: R.pick(["The " + G.a.name + " and the " + G.h.name + " combine for " + hi2 + " or more tonight. Nobody is going to guard anybody. I can feel it in my *elbow*.",
          nm2 + ". " + hi2 + " points or more, combined. Tell the scoreboard to stretch."]), data: { k: 'totO', g: G.id, n: hi2, tn: nm2 } });
      }
      if (pf >= 0.6 && G.fav.pf && G.fav.n >= 3) { var cap = Math.round((G.fav.pf - 12) / 5) * 5; opts.push({ w: 0.8, card: G.fav.name.toUpperCase() + ' UNDER ' + cap, line: R.pick(["The " + G.fav.name + " don't score " + cap + " tonight. That whole offense is a magic trick, and I know how the trick works.",
        "I'm holding the " + G.fav.name + " under " + cap + " points. Not me personally. But in *spirit*, I'll be out there."]), data: { k: 'shut', g: G.id, t: G.fav.id, n: cap, tn: G.fav.name } }); }
    });
    if (me.a && c.myG) {
      if (st.tripp > 0) { var hi = Math.max(24, Math.round(me.a.pts + 8)); opts.push({ w: 2, card: me.last.toUpperCase() + ' SCORES ' + hi + '+', line: me.name + " scores " + hi + " or more tonight. I felt it in the parking lot.", data: { k: 'meOver', n: hi, pn: me.name } }); }
      else { var lo = Math.max(8, Math.round(me.a.pts - 6)); opts.push({ w: 2, card: me.last.toUpperCase() + ' UNDER ' + lo, line: me.name + " doesn't crack " + lo + " tonight. The league has *figured him out*. I figured him out weeks ago.", data: { k: 'meUnder', n: lo, pn: me.name } }); }
    }
    c._tt = opts.length ? wpick(R, opts.map(function (o) { return [o, o.w || 1]; })) : null;
    return c._tt;
  }
  // League cut-ins are shared by the tip-off show and the on-demand studio.
  // Script once per checkpoint. Watching a replay never changes the desk's opinions.
  function raceShape(L) {
    var scale = Math.max(1, Math.abs(L[0].score)), lead = (L[0].score - L[1].score) / scale;
    if (lead >= 0.10) return 'RUNAWAY';
    if (lead <= 0.02 || (L[0].score - L[2].score) / scale <= 0.04) return 'TOSS-UP';
    return 'CLOSE RACE';
  }
  function deskPicks(L, bias) {
    var picks = {}, first = L[0];
    WHO.forEach(function (w) {
      var best = -Infinity;
      L.forEach(function (x) {
        var a = x.a, pct = x.w / Math.max(1, x.w + x.l), score = x.score;
        if (w === 'tone') score += 0.42 * a.reb + 0.7 * a.blk + 4 * pct + (x.id === bias.big ? 0.6 : 0);
        if (w === 'duke') score += 16 * pct + 0.23 * a.pts + (x.tid === bias.old ? 1 : 0);
        if (w === 'tripp') {
          score += 0.7 * (a.ast - a.tov) + 0.17 * a.fgp + (x.id === first.id ? -3 : 0);
          if (x.id === bias.guy) score += 2;
          if (x.id === bias.nemesis) score -= 1.5;
        }
        if (score > best) { picks[w] = x; best = score; }
      });
    });
    return picks;
  }
  function rollCall(c, picks, winner) {
    gfx(c, { type: 'list', kicker: 'DYNAMITE', title: winner ? 'WHO CALLED IT?' : 'OUR MVP PICKS',
      rows: WHO.map(function (w) {
        var x = picks[w];
        return { n: winner ? (winner === x.id ? '✓' : '×') : '·', name: x.name, color: x.color, team: x.abbr, val: nm(w).toUpperCase(), isMe: winner === x.id };
      }) });
  }
  function raceTalk(c, L, old) {
    var shape = raceShape(L), front = L[0], next = L[1], votes = deskPicks(L, c.m.bias);
    var last = old && old.picks, v = { p: front.name, q: next.name, pts: f1(front.a.pts), reb: f1(front.a.reb), ast: f1(front.a.ast), rec: recSay(front) };
    c.epData.shape = shape;
    c.epData.second = { id: next.id, name: next.name };
    c.epData.sub = 'MVP RACE';
    c.epData.head = { title: shape, line: front.name + ' leads after ' + c.epData.night + ' games' };
    c.epData.picks = {};
    WHO.forEach(function (w) {
      var x = votes[w];
      c.epData.picks[w] = { id: x.id, name: x.name, abbr: x.abbr, color: x.color };
    });
    gfx(c, { type: 'list', kicker: 'MVP LADDER', title: shape, rows: L.map(function (x, i) {
      return { n: i + 1, name: x.name, team: x.abbr, color: x.color, val: f1(x.a.pts) + ' PPG', isMe: x.id === 'me' };
    }) });
    var opening = shape === 'RUNAWAY' ? ["{p} is running away with this MVP. Somebody tell me how we catch him.", "I keep hearing about a race. {p} is out there running by himself."] :
      shape === 'TOSS-UP' ? ["MVP is a toss-up. {p} leads, but one great night could flip this whole board.", "You want a sure thing? Wrong show. {p} and {q} are in a fight for that trophy."] :
      ["It's close. {p} has the edge. {q} is right there.", "You can make a real case for {q}. I've still got {p} on top."];
    if (last && last.deac.id !== front.id) {
      v.old = last.deac.name;
      say(c, 'deac', "Put the old board up. {old} had the lead. {p} just took it.", v, { g: 'point', cam: 'wide' });
    } else if (old && old.shape === 'RUNAWAY' && shape !== old.shape) {
      say(c, 'deac', "Last time I said runaway. Look at that gap now. {q} made this a race.", v, { g: 'count', cam: 'wide' });
    } else if (old && old.shape && old.shape === shape) {
      var prev = old.second;
      v.was = prev && prev.name;
      if (prev && prev.id !== next.id) say(c, 'deac', "Look at number two. {q} has moved past {was}. Anybody see that coming?", v, { g: 'point', cam: 'wide' });
      else say(c, 'deac', shape === 'RUNAWAY' ? "Same man on top. {q} is second, and I still need binoculars to see him." :
        shape === 'TOSS-UP' ? "We're still splitting hairs here. I've got {p} by a whisker." :
        "Same two names up top. {q} is close enough to make me check the numbers twice.", v, { cam: 'wide' });
    } else say(c, 'deac', opening, v, { m: 'flat', g: 'chop', cam: 'wide' });
    say(c, 'deac', ["My vote is {p}. {pts} points, {reb} boards, {ast} assists. Put my name on it.",
      "{p}. {pts} a night and they're {rec}. That's my MVP. Next question.",
      "I'm voting {p}. Y'all keep talking about the {pts} points. Count the {ast} assists, too.",
      "Write it down. {p}. {rec} with him giving you {reb} rebounds and {ast} assists a game."], v, { g: 'count' });
    var tr = votes.tripp, tone = votes.tone, duke = votes.duke;
    var tv = { p: tr.name, fg: f1(tr.a.fgp), a: f1(tr.a.ast), to: f1(tr.a.tov) };
    say(c, 'tripp', tr === front ?
      ["I checked every decimal for a way out. {fg} percent from the floor. Fine. {p}. Please delete the tape.",
       "I'm agreeing with Deacon. Somebody check the moon. {p} gives you {a} assists with {to} turnovers."] :
      ["I want {p}. {a} assists, {to} turnovers. I like a man who can lend you his car and get the keys back.",
       "My MVP is {p}. Shooting {fg} percent. I like my offense the way I like my flights. Fewer wasted trips.",
       "Pass me the eraser. It's {p}. {a} assists per game. All those points are on somebody else's résumé."],
      tv, { to: 'deac', m: 'smirk', g: 'palm', rx: { deac: 'flat' } });
    if (last && last.tripp.id !== tr.id) {
      say(c, 'deac', "Last show it was {old}. You want the tape?", { old: last.tripp.name }, { to: 'tripp', g: 'point' });
      say(c, 'tripp', ["My opinion has a very short lease.", "New evidence, Deacon. Try it sometime."], {}, { m: 'smirk', rx: { tone: 'laugh' } });
    }
    say(c, 'tone', ["Gimme {p}. {reb} boards a night. Everybody wants the big plate. That man cleans the table too.",
      "I got four rings, nephew. You get those finishing possessions. {reb} rebounds for {p}. That's my guy.",
      "I'm taking {p}. {pts} points and {reb} boards. That's dinner and a plate to take home."],
      { p: tone.name, reb: f1(tone.a.reb), pts: f1(tone.a.pts) }, { m: 'smile', g: 'lean' });
    rollCall(c, votes);
    say(c, 'duke', ["I got {p}! {wins} wins and he gives you {pts} a game. What else y'all want, a handwritten invitation?",
      "Y'all keep the fractions. {p} puts up {pts} a night and they're {rec}. Put a big ol' check by his name!",
      "Put me down for {p}. He scores {pts} a night. Try guarding that for a whole season, Deacon.",
      "{p}! The {team} got {wins} wins. I can count wins, Tone. Don't start."],
      { p: duke.name, pts: f1(duke.a.pts), rec: recSay(duke), wins: duke.w, team: c.S.team(c.st, duke.tid).name }, { m: 'open', g: 'wide' });
    if (WHO.every(function (w) { return votes[w] === front; })) {
      say(c, 'tone', ["Four of us ordered the same thing. First time that's happened since the wings were free.", "We all agree? Check on Tripp. Somebody bring him some water."], {}, { m: 'laugh', rx: { duke: 'laugh' } });
    } else {
      say(c, 'deac', c.epData.night === c.st.schedule.length - 1 ? "One game left. Save that graphic. Nobody gets to change their answer." :
        ["Keep that board. When they hand out the trophy, we're playing this back.", "Those are our four picks. Nobody touch that tape."], {}, { g: 'point', cam: 'wide' });
    }
  }

  function trophyTalk(c, old) {
    var b = c.st.broadcast, id = b.ids[6][0], p = b.photos[id];
    if (!p) return;
    var t = c.S.team(c.st, p.tid);
    c.epData.sub = 'MVP VERDICT';
    c.epData.head = { title: p.name, line: t.name + ' · ' + f1(p.pts) + ' points per game' };
    gfx(c, { type: 'stat', name: p.name, team: t.abbr, color: t.primary, label: 'MOST VALUABLE PLAYER',
      cells: [['PTS', f1(p.pts)], ['REB', f1(p.reb)], ['AST', f1(p.ast)]] });
    say(c, 'deac', "It's official. {p} is your MVP. {pts} a night for the {team}.", { p: p.name, pts: f1(p.pts), team: t.name }, { g: 'point', cam: 'wide' });
    if (!old || !old.picks) return;
    var picks = old.picks;
    c.epData.picks = picks; c.epData.winner = id;
    var hits = WHO.filter(function (w) { return picks[w].id === id; });
    c.epData.head.line = hits.length + ' of 4 called it · Game ' + old.night + ' picks';
    say(c, 'tone', hits.length === 4 ? "Four for four. We finally got a team picture we can hang up." :
      hits.length ? "Roll it back. {right} got it right. I know somebody wants that tape gone." :
      "All four of us missed. Anybody know a good recipe for crow?", { right: hits.map(nm).join(' and ') }, { m: 'smile' });
    rollCall(c, picks, id);
    say(c, 'tripp', picks.tripp.id === id ? "I would like an apology in writing. Large print, for the wall." :
      "I did say {p}. The voters and I are seeing other people.", { p: picks.tripp.name }, { m: 'smirk', g: 'shrug' });
    say(c, 'duke', picks.duke.id === id ? "I told y'all! Make that check mark bigger!" :
      "I had {p}. I stand by it. Turn that screen off.", { p: picks.duke.name }, { m: 'open', g: 'wide', rx: { tone: 'laugh' } });
  }

  // Check the tightest conference cutoff as well as the stars at the top.
  // v74: how far into the season this is, whatever its length: the game number at share f, and the games between desk updates
  function seasonAt(st, f) { return Math.round((st.schedule || []).length * f); }
  function deskStep(st) { return Math.max(1, Math.round((st.schedule || []).length / 8)); }
  function standingsTalk(c) {
    var n = c.epData.night, cut = n < seasonAt(c.st, 0.42) ? 1 : Math.round(n / deskStep(c.st)) % 2 ? 10 : 6;
    var pair = c.S.CONFS.map(function (conf) {
      var table = c.S.confStandings(c.st, conf);
      return { a: table[cut - 1], b: table[cut], conf: conf };
    }).sort(function (x, y) { return (x.a.pct - x.b.pct) - (y.a.pct - y.b.pct); })[0];
    var a = pair.a, b = pair.b, title = cut === 1 ? 'TOP SEED' : cut === 6 ? 'TOP SIX' : 'PLAY-IN';
    var v = { a: a.team.name, b: b.team.name, ar: recSay(a), br: recSay(b), spot: ordW(cut), conf: pair.conf };
    if (!c.epData.head) {
      c.epData.sub = 'LEAGUE WATCH';
      c.epData.head = { title: pair.conf.toUpperCase() + ' · ' + title, line: a.team.name + ' ' + v.ar + ' vs ' + b.team.name + ' ' + v.br };
    }
    gfx(c, { type: 'list', kicker: pair.conf.toUpperCase(), title: title, rows: [a,b].map(function (r,i) {
      return { n: cut + i, name: r.team.name, team: r.team.abbr, color: r.team.primary, val: recSay(r) };
    }) });
    say(c, 'deac', "Look at the {conf}. The {a} sit {spot} at {ar}. Right behind them, the {b} at {br}.", v, { g: 'point', cam: 'wide' });
    if (cut === 1) {
      var scorers = Facts(c.st, c.S, c.m).scorers;
      var star = function (t) { return scorers.find(function (x) { return x.t.id === t.id; }); };
      var first = star(a.team), second = star(b.team);
      if (first && second) {
        v.p = first.name; v.pts = f1(first.a.pts); v.q = second.name; v.fg = f1(second.a.fgp); v.ast = f1(second.a.ast);
        say(c, 'duke', ["I'll take the {a}! It's a tie game, you hand it to {p}. That's {pts} a night!",
          "How you moving the {a} out of first? Who's got {p}? That's {pts} points you gotta find an answer for."], v, { m: 'open', g: 'wide' });
        say(c, 'tripp', n < seasonAt(c.st, 0.29) ? "I'm taking the {b}. {q} shoots {fg} percent. You can keep the last shot. I like the first forty." :
          "Double him. Now try that on {q}. He's already giving you {ast} assists. You just made his job easier.", v, { to: 'duke', m: 'smirk', g: 'point' });
      }
    }
    say(c, 'tone', cut === 6 ? "Six gets you some rest. Seven gets you a play-in game. My knees remember the difference." :
      cut === 10 ? "Ten still gets a shot. Eleven gets a fishing trip. That's a long ride home." :
      n === 4 && first && second ? "We're four games in and Duke's drawn up the last play of the playoffs. Let me get my popcorn." :
      "I want that top seed. Game seven in my own building, dinner at my own house.", v, { m: 'smile' });
  }

  function updateLeague(st, S) {
    var n = st.schedule.filter(function (g) { return g.played; }).length, half = S.allStarBreakAt(st);
    var result = st.broadcast && st.broadcast.season === st.season && st.phase !== 'regular';
    var m = memOf(st), old = m.desk && m.desk.season === st.season ? m.desk : null;
    var key = st.season + ':desk:' + (result ? 'result' : n);
    if (old && old.key === key) return old;
    // Keep the last pregame picks intact until the winner has actually been announced.
    var checkpoint = n === seasonAt(st, 0.29) || n === half - 2 || n === st.schedule.length - 1 || (n >= half && (n - half) % deskStep(st) === 0);
    if (!result && (n < 4 || n === st.schedule.length || (old && !checkpoint))) return old;
    var ep = { key: key, season: st.season, night: n, kind: 'pre', title: 'DYNAMITE', beats: [], result: !!result };
    var c = { st: st, S: S, m: m, epData: ep, beats: ep.beats, said: {}, ep: m.eps, R: mkRng(strHash(key)) };
    if (result) trophyTalk(c, old);
    else if (n >= half - 2) {
      var L = S.mvpLadder(st);
      if (L.length < 3) return old;
      // Commissioner seasons have no career pregame to set the hosts' favorites.
      if (st.commish && (!old || !old.picks)) {
        c.F = Facts(st, S, m);
        biasOf(c);
      }
      raceTalk(c, L, old);
    }
    if (!result && (!ep.head || n >= half + deskStep(st))) standingsTalk(c);
    if (!ep.beats.length) return old;
    // Keep a repeatable show on reload and let the existing line picker avoid recent jokes.
    Object.keys(c.said).forEach(function (h) { m.used[h] = m.eps; });
    gfx(c, { type: 'clear' });
    m.desk = ep;
    return ep;
  }

  function runSegment(c, only) {
    var pool = [];
    SEGS.forEach(function (s) { var w = 0; try { w = s.w(c); } catch (e) { w = 0; } if (!w || c.ran[s.id]) return; if (only && only !== s.id) return; var last = c.m.seg[s.id], age = last == null ? 9 : c.ep - last; if (age < 3 && w < 30 && !only) return; pool.push([s, w * Math.min(3, 0.6 + age * 0.3)]); });
    if (!pool.length) return null;
    var s = wpick(c.R, pool), n0 = c.beats.length, ok = true;
    try { ok = s.run(c); } catch (e) { c.beats.length = n0; ok = false; if (typeof console !== 'undefined') console.warn('dynamite segment', s.id, e); }
    c.ran[s.id] = 1;
    if (ok === false) { c.beats.length = n0; return runSegment(c, only); }
    c.fx.push(function (m) { m.seg[s.id] = m.eps; });
    return s.id;
  }

  // ------------------------------------------------------------------ the pregame show
  var OPEN = ["We're here to talk about {topic}, fellas. We *KNOW* this.",
    "Fellas. We know why we're here. {Topic}. Let's not pretend it's anything else.",
    "Good evening. I'm Deacon Shaw, this is *Dynamite*, and we are here to talk about {topic}. We *KNOW* this.",
    "There is one story tonight. *One.* {Topic}. Everything else is a side dish.",
    "I've been waiting all day to say this out loud. {Topic}. We're doing it. Right now.",
    "Welcome to *Dynamite*. You know what tonight is about, I know what tonight is about: {topic}.",
    "Sit up straight, fellas. {Topic}. That's the show. That's the *whole* show."];
  var OPEN_EARLY = ["Wait— wait, wait. We *know* we're gonna be talking about {topic}, so can I just say it now—",
    "Before the camera even gets here— {topic}. I have a take, and it is *ready*.",
    "Are we on? It doesn't matter. {Topic}. I've been holding this in since the parking lot—",
    "Don't do the intro. Skip the intro. {Topic}. I can't wait any longer—"];
  var OPEN_EARLY_RX = { deac: ["The show hasn't *started*, Tripp!", "Let the camera land! Let it *LAND*!", "We have an intro, sir. There is *music*."],
    tone: ["Man couldn't even wait for the lights.", "They ain't even finish the theme song, bro."], duke: ["I ain't even got my earpiece in yet!", "Tripp, the red light ain't even on, son!"] };
  var OPEN_PO = ["It's *{label}*. {Topic}. {stakes} Fellas, this is what we *do* this for.", "No more regular season. No more excuses. {Label}. {Topic}. {stakes}"];
  // v64: what tonight's playoff game is, said out loud, and what's riding on it
  function poSay(g, myName) {
    var X = g.series;
    if (!X) return { label: 'the ' + g.label, stakes: 'Win or go home.' };
    if (X.need === 1) return { label: 'the play-in', stakes: X.pi === '78' ? 'Win and you\'re the seven seed.' : X.pi === '910' ? 'Lose and the season is over.' : 'Winner is the eight seed. Loser goes home.' };
    var lab = 'game ' + numW(X.game) + ' of the ' + (X.round === 4 ? 'Finals' : X.name), st;
    if (X.them === 3 && X.us === 3) st = 'Game seven. Win or go home.';
    else if (X.them === 3) st = 'The ' + myName + ' are facing elimination.';
    else if (X.us === 3) st = 'One more win and the ' + myName + ' move on.';
    else if (X.us === X.them) st = X.us ? 'Series tied, ' + numW(X.us) + '-' + numW(X.them) + '.' : 'The series starts tonight.';
    else st = 'The ' + myName + (X.us > X.them ? ' lead ' : ' trail ') + numW(Math.max(X.us, X.them)) + '-' + numW(Math.min(X.us, X.them)) + '.';
    return { label: lab, stakes: st };
  }
  var CONE_OPEN = ["Before we start. America, look at {who}. *Look* at him.", "We can't begin until everyone at home has had a good look at {who}.", "Tonight's show is brought to you by {who}'s *hat*."];
  var CONE_WHY = ["That's what happens when you take the {l} over the {t}.", "He had the {l}. The {t} had other ideas. The cone doesn't forget."];
  var CONE_SELF = { deac: ["Not a word. Not *one* word.", "I am a serious journalist. This changes *nothing*."], tone: ["I lost a bet. It's a cone. It's on my head. We movin' on.", "They had to get the extra-large cone. From the *highway*. Yeah nah, that's disrespectful."],
    duke: ["I kinda like it. Keep the rain off.", "I done wore worse to my own weddin'. Both of 'em."], tripp: ["I'm told this is a punishment. I think it *elevates* the outfit.", "The cone and I have reached an understanding."] };
  var TO_GOTW = ["Now. The biggest game on the board tonight isn't that one.", "Elsewhere tonight, and this is the one the league office circled:", "Hold that thought, because there's a heavyweight fight on the other channel."];
  var TO_MINE = ["And then there's the game a lot of you tuned in for.", "Now. The {my}. The {opp}. Let's talk about it.", "Which brings me to tonight's other piece of business: the {my}."];
  var SIGN_PRE = { deac: ["Picks are in. Receipts will be kept. I'm Deacon Shaw, and I said what I *said*.", "That's the show. Enjoy the game. And remember who told you."],
    duke: ["Go on and watch the game, y'all! And if I'm wrong, I was jokin'.", "We'll see y'all after! Somebody save me a seat and a sandwich."],
    tone: ["We out. Somebody wake Duke up after the game.", "Enjoy the game. We'll be back to tell y'all who was wrong. It's Tripp. It's always Tripp."],
    tripp: ["Remember this moment when I'm right.", "See you after the game. I'll be the one smiling."] };
  var QUICK = { ask: ["Around the league, quickly. {A1} at {H1}. {A2} at {H2}. One breath each. Tone.", "Two more on the board. {A1}–{H1}, {A2}–{H2}. No speeches. Tone, go."],
    tone: ["{P1} and {P2}. Next.", "{P1}. {P2}. Don't overthink it, bro."], duke: ["{P1}… and, uh… {P2}. I ain't changin' it.", "{P1} and {P2}! I ain't even have to look!"],
    tripp: ["{P1} and {P2}. And I'd bet the desk on it.", "{P1}. {P2}. You'll all see."], deac: ["{P1}. {P2}. Put 'em on the board.", "{P1}, and it's not close. {P2}, and it is. Board."] };
  function topicOf(c, G, mineLead) {
    var x = c.F.me;
    if (mineLead && !x.a && c.st.season === 1) return x.name + "'s first night in this league";
    if (mineLead && x.sup) return x.name + ' and the ' + c.F.my.name;
    return 'the ' + G.a.name + ' and the ' + G.h.name;
  }
  function storePick(c, G, D, tag) { var p = {}; WHO.forEach(function (w) { p[w] = D.picks[w].id; }); c.out.picks[G.id] = { h: G.h.id, a: G.a.id, p: p, tag: tag }; }
  function buildPre(st, S, o) {
    o = o || {};
    var g = S.nextGame(st); if (!g) return null;
    var key = st.season + ':' + st.phase + ':' + g.week, c = Ctx(st, S, 'pre', key), R = c.R, m = c.m, F = c.F;
    biasOf(c);
    c.fresh = !(m.pre && m.pre.key === key && m.pre.full);
    c.out = { key: key, week: g.week, full: 1, picks: {} }; c.ran = {};
    var slate = null; try { slate = S.weekSlate(st); } catch (e) { slate = null; }
    var opp = F.T[g.opp.id], my = F.my;
    c.myG = Game(c, g.home ? my.id : opp.id, g.home ? opp.id : my.id, true);
    c.games = ((slate && slate.games) || []).filter(function (x) { return !x[3] && !x[5]; }).map(function (x) { return Game(c, x[2] ? x[0] : x[1], x[2] ? x[1] : x[0], false); }).filter(Boolean);
    c.games.sort(function (a, b) { return b.big - a.big; });
    c.gotw = c.games[0] || null;
    var po = st.phase === 'playoffs', mineLead = !c.gotw || po || c.myG.big + 7 >= c.gotw.big || (!F.me.a && st.season === 1) || R.chance(0.25);
    var main = mineLead ? c.myG : c.gotw, tv = { topic: topicOf(c, main, mineLead), label: g.label, my: my.name, opp: opp.name }; tv.Topic = cap1(tv.topic);
    if (po) { var ps = poSay(g, my.name); tv.label = ps.label; tv.Label = cap1(ps.label); tv.stakes = ps.stakes; }
    var ep = { kind: 'pre', key: key, title: 'DYNAMITE', sub: po ? g.label.toUpperCase() + ' EDITION' : 'TIP-OFF EDITION', early: 0, cone: null };
    // -- cold open
    var cone = m.cone && c.fresh ? m.cone : (m.pre && m.pre.key === key ? m.pre.coneOn : null);
    if (cone && CAST[cone.who]) {
      ep.cone = cone.who; c.out.coneOn = cone;
      var teller = cone.by && cone.by !== cone.who ? cone.by : R.pick(others(cone.who));
      say(c, teller, CONE_OPEN, { who: nm(cone.who) }, { to: cone.who, m: 'laugh', g: 'point', cam: 'wide', rx: mapAll(others(teller), cone.who, 'laugh', 'flat'), sfx: 'laugh' });
      if (cone.t && cone.l) say(c, R.pick(others(cone.who)), CONE_WHY, { t: cone.t, l: cone.l }, { to: cone.who, m: 'smirk', g: 'lean' });
      say(c, cone.who, CONE_SELF[cone.who], {}, { m: cone.who === 'deac' ? 'mad' : 'flat', g: cone.who === 'duke' ? 'shrug' : 'palm' });
      say(c, 'deac', po ? OPEN_PO : OPEN, tv, { m: 'flat', g: 'point', cam: 'wide' });
    } else if (eggOpen(c, ep, tv, po)) {
      // v27 a rare moment took over the cold open (Duke's name plate, Duke's old jersey)
    } else if (R.chance(0.24) && !po) {
      say(c, 'tripp', OPEN_EARLY, tv, { m: 'open', g: 'point', cut: true, early: true }); ep.early = 1;
      var rw = R.pick(['deac', 'deac', 'tone', 'duke']); say(c, rw, OPEN_EARLY_RX[rw], {}, { to: 'tripp', m: rw === 'deac' ? 'mad' : 'laugh', g: rw === 'deac' ? 'wide' : 'point', cam: 'wide' });
      say(c, 'deac', ["*Now* we're on. {Topic}. As I was about to say before the interruption.", "Good evening. This is *Dynamite*. And yes: {topic}."], tv, { m: 'flat', g: 'chop' });
    } else if (R.chance(0.1)) {
      say(c, 'deac', "Duke. Are you *eating*?", {}, { to: 'duke', m: 'flat', g: 'point', cam: 'wide' });
      say(c, 'duke', ["It's a sandwich, Deacon. These shows is long.", "It's called fuel. You wouldn't understand, you run on *anger*."], {}, { to: 'deac', m: 'open', g: 'shrug', rx: { tone: 'laugh', tripp: 'smirk' } });
      say(c, 'deac', po ? OPEN_PO : OPEN, tv, { m: 'flat', g: 'point' });
    } else {
      var lead0 = deskOrder(c)[0], r0 = recOf(c, lead0);
      if (r0.n >= 8 && R.chance(0.14) && lead0 !== 'deac') say(c, lead0, REC_BRAG[lead0], { w: r0.w, l: r0.l }, { m: 'smirk', g: 'lean', cam: 'wide' });
      say(c, 'deac', po ? OPEN_PO : OPEN, tv, { m: 'flat', g: 'point', cam: 'wide' });
    }
    // -- the two games
    var kick = po ? g.label.toUpperCase() : 'YOUR GAME · ' + g.label.toUpperCase();
    var doMine = function (short) { youTalk(c, c.myG); var D = debateGame(c, c.myG, { kicker: kick, short: short, lead: R.chance(0.6) ? 'deac' : null, noIntro: false }); storePick(c, c.myG, D, 'my'); };
    var doGotw = function (short) { var D = debateGame(c, c.gotw, { kicker: 'GAME OF THE WEEK', short: short }); storePick(c, c.gotw, D, 'gotw'); c.out.gotw = c.gotw.id; };
    if (mineLead) { doMine(false); if (c.gotw) { say(c, 'deac', TO_GOTW, tv, { m: 'flat', g: 'lean', cam: 'wide' }); doGotw(true); } }
    else { doGotw(false); say(c, 'deac', TO_MINE, tv, { m: 'flat', g: 'lean', cam: 'wide' }); doMine(true); }
    // -- the matchup, then whatever else is on the rundown
    var mu = findMatchup(c, c.games, c.myG);
    if (mu && (mu.mine || R.chance(0.8))) matchupSeg(c, mu);
    var desk = updateLeague(st, S);
    var cutIn = desk && (o.seg === 'mvp' ? desk.shape : !o.seg &&
      (po ? desk.result && g.week === st.schedule.length + 1 : desk.night === g.week - 1));
    if (cutIn) {
      c.beats = c.beats.concat(desk.beats);
      ep.deskKey = desk.key;
    } else {
      runSegment(c, o.seg);
      if (c.beats.length < 34 && R.chance(0.6) && !o.seg) runSegment(c);
    }
    if (!o.seg) eggMid(c, { T: (c.gotw || c.myG).fav.name });   // v27 once in a while, something nobody planned
    var rest = c.games.filter(function (G) { return G !== c.gotw; });
    if (rest.length >= 2 && c.beats.length < 46 && R.chance(0.65)) {
      var g1 = rest[0], g2 = rest[1], P = {}; WHO.forEach(function (w) { P[w] = [pickGame(c, w, g1).t, pickGame(c, w, g2).t]; });
      topic(c, 'QUICK HITS', g1.a.abbr + ' @ ' + g1.h.abbr + '  ·  ' + g2.a.abbr + ' @ ' + g2.h.abbr, 'AROUND THE LEAGUE');
      say(c, 'deac', QUICK.ask, { A1: g1.a.name, H1: g1.h.name, A2: g2.a.name, H2: g2.h.name }, { to: 'tone', m: 'flat', g: 'point', cam: 'wide' });
      ['tone', 'duke', 'tripp', 'deac'].forEach(function (w) { say(c, w, QUICK[w], { P1: P[w][0].name, P2: P[w][1].name }, { m: w === 'deac' ? 'flat' : 'smile', g: w === 'duke' ? 'shrug' : 'chop' }); });
      [g1, g2].forEach(function (G, i) { var p = {}; WHO.forEach(function (w) { p[w] = P[w][i].id; }); c.out.picks[G.id] = { h: G.h.id, a: G.a.id, p: p, tag: 'quick' }; });
    }
    var so = R.pick(['deac', 'deac', 'tone', 'duke', 'tripp']);
    say(c, so, SIGN_PRE[so], {}, { m: so === 'deac' ? 'flat' : 'smile', g: so === 'deac' ? 'point' : 'wave', cam: 'wide' });
    gfx(c, { type: 'clear' });
    if (c.bet) c.out.bet = c.bet;
    ep.beats = c.beats; ep.head = { kicker: ep.sub, title: main.a.abbr + ' @ ' + main.h.abbr, line: cap1(tv.topic) };
    eggSubs(c, ep); eggSave(c, ep);
    if (c.fresh) commit(c, 'pre');
    return ep;
  }
  function commit(c, kind) {
    var m = c.m;
    Object.keys(c.said).forEach(function (h) { m.used[h] = m.eps; });
    c.fx.forEach(function (f) { try { f(m); } catch (e) { /* a joke that fails to register is not worth a crash */ } });
    if (kind === 'pre') { m.pre = c.out; m.cone = null; }
    m.eps++;
    if (m.eps % 12 === 0) { Object.keys(m.used).forEach(function (h) { if (m.eps - m.used[h] > 60) delete m.used[h]; }); }
  }

  // ------------------------------------------------------------------ after the final buzzer: settle everything
  // sim.js calls this from applyResult with the night's results (your game + the rest of the slate).
  function gid(g) { return g.home ? g.a + '-' + g.b : g.b + '-' + g.a; }
  function afterGame(st, night, S) {
    S = S || SimMod(); if (!S || !night) return;
    var m = memOf(st); resetSeason(st, m);
    var all = [night.my].concat(night.games || []), byId = {};
    // results into the team logs (regular season only) and the season's biggest nights
    all.forEach(function (g) {
      if (!g) return;
      byId[gid(g)] = g;
      if (!g.po && !night.po) {
        (m.tl[g.a] = m.tl[g.a] || []).push([g.b, g.home ? 1 : 0, g.sa, g.sb]);
        (m.tl[g.b] = m.tl[g.b] || []).push([g.a, g.home ? 0 : 1, g.sb, g.sa]);
      }
      (g.top || []).forEach(function (t, i) { if (t && t[2] >= 38) m.big.push([t[0], t[1], t[2], night.week, i ? g.b : g.a]); });
    });
    if (m.big.length > 12) m.big = m.big.slice(-12);
    // picks: the ones made on air (v32: sim.js writes the pregame before every game, so this is the normal case), or quiet
    // ones for a game that started before the show could be written (an old save mid-game)
    var pre = m.pre && m.pre.key === night.key ? m.pre : null;
    if (!pre) {
      pre = { key: night.key, week: night.week, picks: {} };
      var c0 = { key: night.key, m: m, F: { P: {} }, S: S, st: st }, my = night.my;
      var G0 = { id: gid(my), mine: true }; var pH = 0.5; try { pH = S.simOdds(st, my.home ? my.a : my.b, my.home ? my.b : my.a, true, !!night.po); } catch (e) { pH = 0.5; }
      var p = {}, hId = my.home ? my.a : my.b, aId = my.home ? my.b : my.a;
      WHO.forEach(function (w) { var r = mkRng(strHash('pick:' + night.key + ':' + G0.id + ':' + w)), e = Math.log(pH / (1 - pH)); var v = w === 'tripp' ? -e * 0.35 + r.gauss() : e * (w === 'duke' ? 0.5 : 0.9) + r.gauss() * (w === 'deac' ? 0.45 : 0.8); p[w] = v >= 0 ? hId : aId; });
      pre.picks[G0.id] = { h: hId, a: aId, p: p, tag: 'my' };
    }
    var post = { key: night.key, week: night.week, po: night.po, round: night.round, label: night.label, my: night.my, ser: night.ser || null, res: {}, order0: null, conv: [], seen: 0 };
    post.rec0 = JSON.parse(JSON.stringify(m.rec));
    post.all = night.games || []; post.gotwId = pre.gotw || null;
    var tally = function (w, ok) { m.rec[w][ok ? 0 : 1]++; m.all[w][ok ? 0 : 1]++; m.run[w] = ok ? (m.run[w] > 0 ? m.run[w] + 1 : 1) : (m.run[w] < 0 ? m.run[w] - 1 : -1); };
    Object.keys(pre.picks).forEach(function (id) {
      var pk = pre.picks[id], g = byId[id]; if (!g) return;
      var win = g.sa > g.sb ? g.a : g.b, right = {};
      WHO.forEach(function (w) { if (pk.p[w]) { right[w] = pk.p[w] === win; tally(w, right[w]); } });
      post.res[id] = { tag: pk.tag, g: g, win: win, right: right, p: pk.p };
    });
    // the matchup: more points wins it, rebounds + assists break a tie
    var lineFor = function (pid) {
      if (pid === 'me') return night.my.line ? { pts: night.my.line.pts, reb: night.my.line.reb, ast: night.my.line.ast, fgm: night.my.line.fgm, fga: night.my.line.fga } : null;
      var x = S.findPlayer(st, pid), g = x && x.gl && x.gl[0]; if (!g || g[0] !== st.season) return null;
      return { pts: g[10], reb: g[12], ast: g[13], fgm: g[17], fga: g[18] };
    };
    if (pre.mu) {
      var la = lineFor(pre.mu.a), lb = lineFor(pre.mu.b);
      if (la && lb) { var wa = la.pts > lb.pts || (la.pts === lb.pts && la.reb + la.ast >= lb.reb + lb.ast), right = {}; WHO.forEach(function (w) { right[w] = (pre.mu.p[w] === pre.mu.a) === wa; });
        post.mu = { a: pre.mu.a, b: pre.mu.b, an: pre.mu.an, bn: pre.mu.bn, la: la, lb: lb, win: wa ? pre.mu.a : pre.mu.b, right: right }; }
    }
    if (pre.tt) {
      var t = pre.tt, hit = null, what = '';
      if (t.k === 'dog') { var g1 = byId[t.g]; if (g1) { var ds = g1.a === t.t ? g1.sa - g1.sb : g1.sb - g1.sa; hit = ds >= 10; what = ds > 0 ? 'they won by ' + ds : 'they lost by ' + (-ds); } }
      else if (t.k === 'totU' || t.k === 'totO') { var g2 = byId[t.g]; if (g2) { var tot = g2.sa + g2.sb; hit = t.k === 'totU' ? tot < t.n : tot >= t.n; what = 'they combined for ' + tot; } }
      else if (t.k === 'shut') { var g3 = byId[t.g]; if (g3) { var ts = g3.a === t.t ? g3.sa : g3.sb; hit = ts < t.n; what = 'they scored ' + ts; } }
      else if (t.k === 'under') { var l1 = lineFor(t.p); if (l1) { hit = l1.pts < t.n; what = 'he had ' + l1.pts; } }
      else if (t.k === 'meOver' || t.k === 'meUnder') { var l2 = lineFor('me'); if (l2) { hit = t.k === 'meOver' ? l2.pts >= t.n : l2.pts < t.n; what = 'he had ' + l2.pts; } }
      if (hit != null) { post.tt = { t: t, hit: hit, what: what }; var tr = m.gag.tt = m.gag.tt || [0, 0]; tr[hit ? 0 : 1]++; }
    }
    if (pre.vault) { var gv = byId[pre.vault.g]; if (gv) { var wv = gv.sa > gv.sb ? gv.a : gv.b, okv = wv === pre.vault.t, vr = m.gag.vault = m.gag.vault || [0, 0]; vr[okv ? 0 : 1]++; post.vault = { t: pre.vault.t, ok: okv, m: Math.abs(gv.sa - gv.sb), rec: vr.slice() }; } }
    // v27 Duke wore his old jersey on the show: the debrief knows, and so does his record in it (v32: aired, watched or not)
    if (pre.jersey) { var gj = byId[pre.jersey.g]; post.jersey = pre.jersey; if (gj) { var ej = eggMem(m), jw = (gj.sa > gj.sb ? gj.a : gj.b) === pre.jersey.t; ej.jrec = ej.jrec || [0, 0]; ej.jrec[jw ? 0 : 1]++; } }
    if (pre.bet) { var gb = byId[pre.bet.g]; if (gb) { var wb = gb.sa > gb.sb ? gb.a : gb.b, loser = pre.bet.pa === wb ? pre.bet.b : pre.bet.a, winner = loser === pre.bet.a ? pre.bet.b : pre.bet.a, tn = function (id) { var T = S.team(st, id); return T ? T.name : id; };
      post.bet = { loser: loser, winner: winner }; m.cone = { who: loser, by: winner, t: tn(wb), l: tn(wb === gb.a ? gb.b : gb.a) }; } }
    // what the desk thinks of you moves with how you play
    if (m.me && night.my && !night.my.sat && night.my.grade) {
      var gr = night.my.grade, d = /^A/.test(gr) ? 0.5 : /^B/.test(gr) ? 0.2 : /^C/.test(gr) ? -0.15 : -0.5, pts = night.my.line ? night.my.line.pts : 0;
      if (pts >= 30) d += 0.3;
      m.grades = (m.grades || []).concat([gr]).slice(-6);
      var sa = null; try { sa = S.seasonAvg(st, st.player); } catch (e) { sa = null; }
      var merit = sa && sa.g >= 3 ? clamp((sa.pts - 14) / 6 + ((sa.reb || 0) + (sa.ast || 0) - 7) / 12, -2, 2) : 0, OFF = { deac: -0.55, tone: 0.15, duke: 0.35 };
      m.conv = m.conv || {};
      WHO.forEach(function (w) {
        var old = m.me[w], nv;
        if (w === 'tripp') nv = old > 0 ? clamp(old + Math.max(d, -0.1) * 0.5, 0.4, 2) : clamp(old + (d > 0.4 ? d * 0.8 : d * 0.4), -2, 2);   // once Tripp is in, he's in
        else nv = clamp(old + (clamp(merit + OFF[w], -2, 2) - old) * (sa && sa.g >= 3 ? 0.16 : 0) + d * (w === 'deac' ? 0.75 : 0.6), -2, 2);
        var flipUp = old < 0 && nv >= 0, flipDn = old > 0 && nv <= 0 && w !== 'tripp', cool = m.conv[w] != null && m.eps - m.conv[w] < 7;
        if ((flipUp || flipDn) && cool) nv = old * 0.3 || (flipUp ? -0.1 : 0.1);
        else if (flipUp) { nv = 0.9; post.conv.push({ who: w, to: 'up' }); m.conv[w] = m.eps; }
        else if (flipDn) { nv = -0.6; post.conv.push({ who: w, to: 'down' }); m.conv[w] = m.eps; }
        else if (old === 0 && Math.abs(nv) >= 0.3) nv = nv > 0 ? 0.6 : -0.6;
        m.me[w] = nv;
      });
    }
    // how the season ended, if it just did
    post.phase = st.phase;
    if (st.phase === 'offseason' || (night.po && st.playoff && st.playoff.bracket && st.playoff.bracket.champion)) {
      var b = st.playoff && st.playoff.bracket; post.champ = b && b.champion ? b.champion : null;
    }
    if (!night.po && st.phase === 'playoffs' && st.playoff) post.seed = st.playoff.seed;
    if (!night.po && st.phase === 'offseason') post.missed = 1;
    m.post = post;
  }

  // ------------------------------------------------------------------ the postgame show
  var POST_OPEN = {
    right: { deac: ["{W} {ws}, {L} {ls}. *Final.* And before anybody at this desk says a word: I *told* you.", "{W} over the {L}, {ws}–{ls}. I said it. I said it in this chair. Good evening."],
      tone: ["Ballgame! {W} {ws}, {L} {ls}. And look who had it. Go 'head. Look.", "{W} by {mW}. Called it. Give unc his flowers while he can still smell 'em."],
      duke: ["The {W} win! {ws} to {ls}! And who had the {W}? *The Duke* had the {W}!", "{ws}–{ls}, {W}! I was right! Somebody call my mama!"],
      tripp: ["Before we start— the {W}. *{ws} to {ls}.* Somebody at this desk say my name.", "{W} {ws}, {L} {ls}. I'd like to open tonight's show with a moment of gratitude. To me."] },
    wrong: { deac: ["{W} {ws}, {L} {ls}. That's the final. And I'm going to need a minute.", "The {W} beat the {L}, {ws}–{ls}. Yes, I saw it. No, I don't want to talk about it. We're going to talk about it."] },
    ot: ["*Overtime* in {city}! {W} {ws}, {L} {ls}! They needed extra basketball to settle it, and so did my blood pressure."],
    blow: ["{W} {ws}, {L} {ls}. That's a {mW}-point game, and it wasn't that close."] };
  var GLOAT = { deac: ["I said the {W}. In *this chair*. To *your face*, {to}. I'd like to hear it back.", "{to}. You had the {L}. Say it for the people. 'Deacon was right.' It's only three words."],
    tone: ["{to}. Buddy. Pal. Who you have? Say it loud so the folks at home can hear.", "I had the {W}. {to} had the {L}. One of us played in this league, and it show."],
    duke: ["I had the {W}! Me! Check the tape! The Duke was *right*, {to}!", "{to}, you had the {L}?! Even I knew better, and I don't know *nothin'*!"],
    tripp: ["I'd like everyone to remember who took the {W}. Against the room. In seafoam. You're welcome, {to}.", "{to} had the {L}. I had the {W}. One of us reads the room. The other one reads the *standings*."] };
  var EXCUSE = { deac: ["I picked the right team. They played the wrong *game*.", "I'm not wrong. The {L} are wrong. I'm going to be having a word with the {L}."],
    tone: ["Man, I ain't perfect. I'm just better than y'all on average. That's facts.", "I missed one. I also got four rings. It even out."],
    duke: ["I was jokin' on that pick. Y'all couldn't tell I was jokin'?", "The {L} done let me down. Personally. I'm takin' it personal."],
    tripp: ["The pick was correct. The *result* was incorrect. Those are different things.", "I wasn't wrong. I was *early*."] };
  var EXCUSE_STAR = ["If {star} doesn't go {fg}, I'm right. I'm not wrong. *He's* wrong.", "{star} shot {fg}. I can't pick the game *and* make his shots for him."];
  var SWEEP = ["All four of us had the {W}. A clean sweep. I don't trust it, and neither should you.", "Four-for-four at the desk. Frame the board. It's never happening again."];
  var OFOR = ["Oh-for-four! The *whole desk* had the {L}! We should all be wearing the cone.", "Nobody. Not one person at this desk had the {W}. We are professionals. Allegedly."];
  // v23g the only man at the desk who got it right gets a little victory lap, each in his own way
  var LONE_POST = {
    tone: { open: ["Boom, boom, *boom*! What I tell y'all? Tone ain't no bandwagon!"],
      more: ["Three grown men looked at the {W} and said nah. Unc said *yeah*. {ws} to {ls}. Put some *gravy* on it.", "Y'all was all on the {L} bus. I was drivin' the {W} car by myself. Different vehicles, nephew."],
      rx: { deac: ["He got *one*. One. Do not build this man a statue.", "Fine. Tone had it. Write it down so he'll stop *saying* it."],
        duke: ["He gon' be talkin' 'bout this till Easter. Lord, I'm tired already.", "Aight, aight, you right. Now sit down, you rockin' the whole desk."],
        tripp: ["Even a stopped clock, Tone. You're at once a day.", "Statistically, somebody had to be right. It's unsettling that it was *you*."] },
      close: ["I'm just sayin'. When unc talk, y'all *listen*. Now. Let's get into it."] },
    deac: { open: ["C'mon now?! What are we even *talking* about?! This is why I'm the guy with the numbers, and y'all don't *listen*!"],
      more: ["I *told* you the {W}. I *showed* you the {W}. I practically *drew* you the {W}. And all three of you looked me in my face and said the {L}.", "Three analysts. One right answer. And it came from the man y'all keep *interrupting*. {ws} to {ls}!"],
      rx: { tone: ["Aight, aight. You right. Don't make it a whole sermon, bro.", "Deacon, you gon' pull a muscle bein' right. Sit back."],
        duke: ["Deacon, you fixin' to bust a vein. Sit down, you was right, we done heard you!", "Lord, he right *and* loud. That's the worst combination they make."],
        tripp: ["Being right once does not make you a *system*, Deacon.", "Enjoy it. Regression to the mean is coming for you, and it doesn't knock."] },
      close: ["I'm not *gloating*. I'm *educating*. There's a difference, and not one of you knows it."] },
    tripp: { open: ["…What was that? Sorry. I guess my ears only pick up people at my level."],
      duke: ["What? Nobody even— Deacon, if you don't start us off already."],
      deac: ["Fine. *Fine.* {W} {ws}, {L} {ls}. And yes, before he says it again: Tripp was the *only* one at this desk who had the {W}. Alone. In sunglasses. *Indoors.*"],
      tone: ["He been sittin' like that since the fourth quarter. Somebody take them glasses from him.", "Unc ain't never seen a man lean back that far without a chair breakin'."] },
    duke: { tone: ["If y'all wanna know why he laughin', the {W}–{L} game ended at two in the mornin' and this dude called me *immediately* to flex 'bout it. You ain't got a family to spend that time with?"],
      duke: ["My family was *asleep*, Tone! Somebody had to hear it! The Duke had the {W}! *Me!*", "I'd have called y'all too, but Deacon done blocked my number!"],
      deac: ["He called me too. I let it ring. The voicemail is four minutes of laughing and the word '{W}'.", "He texted me at 2:04. Then 2:05. Then 2:06. Every single text was just the score."],
      tripp: ["He sent me a picture of the final score. Then a selfie. Then the score again. I have blocked him on three apps."] } };
  // v23g the only man who got it wrong gets a group told-you-so from the three who got it right
  var TOLD = {
    deac: ["Three of us. *Three.* All on the {W}. And {to} said no, no, I know better. How'd that go, {to}?", "{to}. We *told* you. We told you in this chair, with our *mouths*."],
    tone: ["Everybody at this desk had the {W} except one. Unc ain't namin' names. It's {to}.", "{to}, we was all standin' right here wavin' at you. You ain't wave back."],
    duke: ["We *told* you, {to}! All of us! Even I knew, and I don't *never* know!", "{to} out there on that island and the tide done came in!"],
    tripp: ["For once the whole desk was right. Except {to}. Which, frankly, I find fascinating.", "Consensus is usually wrong, {to}. Tonight it wasn't, and you *still* found a way."] };
  var TOLD_ALL = { deac: ["On three. One, two— *TOLD. YOU. SO.*"], tone: ["Say it with me, y'all. *Told. You. So.*"], duke: ["Everybody now! *Told you so!*"], tripp: ["In unison, gentlemen. *Told. You. So.*"] };
  var TOLD_BACK = {
    deac: ["Fine! *Fine!* Y'all got lucky in *unison*. That's not analysis, that's a *choir*.", "Enjoy it. Because the next time I'm alone on a pick, I'm *right*, and I'm bringing a *megaphone*."],
    tripp: ["Consensus is just three people being wrong in the same direction. Tonight it happened to work.", "I'd like the record to show that I lost *thoughtfully*."],
    tone: ["Aight, aight. Y'all ganged up on unc. I still got four rings. How many y'all got? Exactly.", "Y'all gon' act like this the first L I ever took? I took L's in front of twenty thousand people, nephew."],
    duke: ["Y'all ain't gotta pile on! …Okay, pile on a little. I deserve it.", "Lord. I'ma go sit in my car for a minute."] };
  var STORY = {
    blow: { deac: ["{m} points. That wasn't a game. That was a *public service announcement*."], tone: ["By {m}! They was emptyin' the bench before the popcorn got cold."], duke: ["{m}-point whuppin'. I done had closer arguments with a vendin' machine."] },
    close: { deac: ["A {m}-point game. That came down to one possession, one bounce, one *decision*."], tone: ["{m} points. That's a toenail, bro. That's one free throw I would've missed."], duke: ["{m} points! Lord, my heart can't take that. My doctor already don't like me watchin' these."] },
    reb: { deac: ["The {W} won the glass, {a} to {b}. You give a team that many second chances, eventually they take one."], tone: ["{a} rebounds to {b}. That's grown men versus fellas who was *hopin'*."], duke: ["Them boys got out-rebounded {a} to {b}! You got to want it! Rebounds don't come to you, you ain't no *magnet*!"] },
    tov: { deac: ["The {L} turned it over {a} times. *{a}.* You cannot win handing the ball away like a party favor."], tone: ["{a} turnovers. They was passin' it to folks in the third row. Crazy."], duke: ["{a} turnovers! I done seen bakeries with less turnovers!"] },
    three: { deac: ["The {W} hit {a} threes. The {L} hit {b}. That's {d} points of pure arithmetic."], tone: ["{a} threes to {b}. That's a math problem, and the {L} ain't bring a pencil."], duke: ["They made {a} threes! Back in my day that'd get you benched. Now it get you paid."] },
    fg: { deac: ["The {W} shot {a} percent. The {L} shot {b}. There's your game. I just saved you the film session."], tone: ["{a} percent against {b}. One team was playin' basketball. The other one was playin' *dodgeball*."], duke: ["{b} percent shootin' for the {L}. That rim owe 'em an apology. Or they owe the rim one."] },
    bench: { deac: ["The {W} bench outscored theirs {a} to {b}. That's the game right there, and nobody will talk about it but me."], tone: ["Bench points, {a} to {b}. Their second unit showed up. The other one sent a postcard."], duke: ["The backups done won it! {a} to {b}! I love me some backups. Ain't nobody ever love the backups."] },
    star: { deac: ["{name}: {pts} points, {reb} rebounds, {ast} assists. When your best player plays like the best player, this is what happens."], tone: ["{name} had {pts}. Put some *gravy* on it!"], duke: ["{dname} went for {pts}! That boy was *hoopin'*!"] },
    lostBig: { deac: ["{name} had {pts} and *lost*. He needs help. And nobody in that locker room is offering any."], tone: ["{name} scored {pts} and took the L. That's like cookin' Thanksgivin' dinner and eatin' it by yourself."], duke: ["{pts} for {dname} and they *lose*? Somebody else on that team got to make a shot! One! I ain't greedy!"] }
  };
  var YOU_POST = {
    great: { deac: ["{mefull}: {pts} points, {reb} rebounds, {ast} assists, {fg} from the field. That is a *grown man's* box score.", "{pts}, {reb} and {ast} for {me}. I've been hard on him. Tonight he was harder on the {opp}."],
      tone: ["The kid was cookin'! {pts}! Put some *gravy* on it!", "{pts} for the young fella. He was out there orderin' off the *whole* menu."],
      duke: ["{mefirst} had {pts}! I done told y'all! I told the valet, I told my barber, I told *everybody*!", "That's my guy! {pts}! He played like he had somewhere to be!"],
      trippUp: ["{pts} points. I'd say I'm surprised, but I'm the only one at this desk who isn't.", "Top five. I said top five. {pts} tonight. I may have been *low*."],
      trippDown: ["Fine. He had a night. A stopped clock has two a day.", "{pts}. Against the {opp}. Let's all calm down."] },
    good: { deac: ["{me}: {pts} points on {fg}. Solid. Professional. I'm not throwing a parade, but I'm not complaining."], tone: ["{pts} for the kid. Nice little night. Clocked in, clocked out. Lowkey solid."], duke: ["{mefirst} was good! {pts}! I'd take that every night and twice on Sunday."],
      trippUp: ["{pts}, quietly. The quiet ones are the *dangerous* ones."], trippDown: ["{pts} points. Adequate. I've had adequate soup."] },
    meh: { deac: ["{me} had {pts} on {fg}. I've seen more from him. I *need* more from him."], tone: ["{pts} points. Kinda just… there tonight. Like parsley."], duke: ["{mefirst} had {pts}. That ain't bad. It ain't good neither. It's *beige*."],
      trippUp: ["People will look at {pts} points and miss the *gravity*. He bent that defense. Emotionally."], trippDown: ["{pts} on {fg}. I rest my case. I rest it right here on the desk."] },
    bad: { deac: ["{pts} points. {fg} from the field. I've been patient with {me}. My patience has a *shot clock*.", "{fg}. *{fg}.* I'm not angry. I'm disappointed. No. I'm angry."],
      tone: ["Rough one for the young fella. {fg}. Flush it. Don't even watch the film. Burn the film.", "{pts} on {fg}. Yeah nah. That's *Leftovers* material. I'll save him a spot."],
      duke: ["We all done had them nights. I had one for 'bout three years.", "{fg}! That boy couldn't throw a rock in the ocean from a boat!"],
      trippUp: ["A bad night? Or a *strategic* night? He's lulling the league to sleep. I see it. I'm the only one who sees it."], trippDown: ["{fg}. I've been saying it since the draft. Where are the apologies? I check my mail every day."] },
    sat: { deac: ["And {me} didn't even dress tonight. A rest day. In the middle of a season."], duke: ["Rest! We ain't have no *rest*! We had ice, a bus, and a coach who couldn't stand us!"], tone: ["Let the kid rest. Duke played every night and look what it did to him."] } };
  var CONV = {
    trippUp: [["tripp", "I need to say something, and I need everyone to be quiet. I was *wrong* about {me}.", 'flat', 'palm'], ["deac", "Did… did he just—", 'shock', 'lean'], ["tone", "Somebody write down the date! Get the *time*!", 'laugh', 'up'],
      ["tripp", "I was wrong for the right reasons. But he's real. And now that I'm in, I want it understood that I was *always* in.", 'smirk', 'count'], ["duke", "That ain't how none of that work!", 'shock', 'wide']],
    deacUp: [["deac", "I said I needed to see it. I have seen it. {mefull} is *real*. I don't say that twice.", 'flat', 'point'], ["tone", "Look at Deacon growin' as a person. Right here on TV.", 'laugh', 'lean']],
    toneUp: [["tone", "Aight. I was slow on {me}. The kid can flat-out hoop. I'm man enough to say it. I'm man enough for *three* people to say it.", 'smile', 'palm']],
    dukeUp: [["duke", "I take back what I said 'bout {mefirst}! All of it! Whatever it was! I forget, but I take it back!", 'open', 'up'], ["tone", "He don't even remember what he said. Neither do I. Nobody do.", 'laugh', 'lean']],
    deacDown: [["deac", "I had {me} on a pedestal. I'm taking the pedestal back. He can earn it again.", 'mad', 'chop']],
    toneDown: [["tone", "I been ridin' with {me}, but I gotta get off at this stop for a minute. He ain't right, right now.", 'flat', 'palm']],
    dukeDown: [["duke", "I'm off the {mefirst} wagon. I ain't happy 'bout it. I liked that wagon. It had snacks.", 'flat', 'shrug']] };
  var AROUND = { upset: ["Elsewhere: the {W} beat the {L}, {s}. The {L} are {lr}. The {W} are {wr}. *Explain that to me.*", "Upset of the night. {W} {ws}, {L} {ls}. Nobody had it. Nobody *should* have had it."],
    upsetRx: { tone: ["That's why they play the games. Also why unc don't gamble no more."], duke: ["See! Anybody can beat anybody! That's why I don't never practice pickin'."], tripp: ["I had a feeling about that one. I didn't say it out loud. But I *had* it."] },
    big: ["And {name} went for *{pts}* tonight against the {opp}. {pts}.", "Number of the night: {pts}. That's {name}, against the {opp}."],
    bigRx: { tone: ["{pts}! Put some *gravy* on it!", "{pts}. I did that once. In a week."], duke: ["{pts}?! I'd have fouled him. Hard. At the hotel.", "{pts}! Somebody on the {opp} shoulda tried guardin' him. Just to see what happen."], tripp: ["{pts} points. And how many of them *mattered*?", "Volume. That's all that is. *Volume.*"] },
    rout: ["And the {W} beat the {L} by {m}. *{m}.* I'd check on the {L}, but I don't think they want visitors."] };
  var TT = { hit: [["tripp", "Excuse me. *Excuse me.* I believe there is a take that needs to be read back.", 'smirk', 'point'], ["deac", "…'{card}.' And {what}. It happened.", 'flat', 'face'], ["tripp", "A moment of silence, please, for everyone who doubted.", 'smile', 'palm'], ["tone", "Even a broke clock, man. Even a broke clock.", 'flat', 'lean']],
    miss: [["deac", "And now, my favorite part of the night. Tripp's Take was: '{card}.' The result: {what}.", 'smirk', 'read'], ["tone", "Not even *close*. Tripp's Take is {w}-and-{l} this season.", 'laugh', 'point'], ["tripp", "The take was *directionally* correct. The direction was just pointing somewhere else.", 'flat', 'palm']] };
  var VAULT = { ok: [["duke", "The Vault! The Vault *holds*! {w}-and-{l}, baby!", 'open', 'up'], ["tone", "I can't believe the Vault work. I feel like I don't know nothin' no more.", 'flat', 'face']],
    no: [["tone", "Somebody robbed the Vault, y'all. Duke's lock lost by {m}.", 'laugh', 'point'], ["duke", "The Vault done been *compromised*. I'm changin' the combination.", 'shock', 'shrug']] };
  var CONE_LOSE = { ask: ["{loser}. You know what time it is. The cone. Next show. *All* show.", "A bet's a bet, {loser}. Somebody go get the cone out the truck."],
    deac: ["I am a man of my word. I will wear it. I will not *enjoy* it."], tone: ["Aight, aight. I'll wear the cone. It better be clean, I'm bein' real."], duke: ["Fine! But I'm wearin' it tilted. With *style*."], tripp: ["I'll wear it. And I'll make it work. I always do."] };
  var BOARD = { lead: ["{lead} leads the desk at {lw}-and-{ll}. {lastN} is in the basement at {bw}-and-{bl}.", "The standings at this desk: {lead} on top, {lw}-and-{ll}. And at the bottom, where the light doesn't reach: {lastN}, {bw}-and-{bl}."],
    last: { deac: ["It's a long season. I've been in last before. Never. I've never been in last. This is new and I *hate* it."], tone: ["I'm in last? Nah. Run them numbers again. Run 'em till they come out different."], duke: ["Last place just mean I got the most room to grow! That's called leadership!"], tripp: ["Last place is just first place for people with patience."] } };
  var NEXT = ["Next up for the {my}: the {opp}, {rec}. We'll be here before it.", "The {my} are {myrec} now, {o} in the league. The {opp} are next.", "{myrec} for the {my}. Next on the schedule: the {opp}. We'll have picks. Some of them will be good."];
  var SIGN_POST = { deac: ["That's the show. I'm Deacon Shaw, and the tape doesn't lie.", "We'll be back before the next one. Bring your receipts. I'll bring mine."], tone: ["That's it for us. Duke buyin'. He don't know it yet.", "We out. Y'all be good. Tripp, be *quiet*."],
    duke: ["Good night, y'all! Drive safe! Tip your waitress!", "That's the show! I'm hungry! Let's go eat!"], tripp: ["Good night. History will sort out who was right.", "Until next time. I'll be correct again soon. Any day now."] };
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function storyOf(c, g, W, L, wi) {   // the two most telling things about a finished game; wi = 0 when side a won
    var out = [], m = Math.abs(g.sa - g.sb), tw = g.tm ? g.tm[wi] : null, tl = g.tm ? g.tm[1 - wi] : null, topW = g.top ? g.top[wi] : null, topL = g.top ? g.top[1 - wi] : null;
    if (m >= 15) out.push({ k: 'blow', s: 0.5 + m / 40, v: { m: m } }); else if (m <= 3) out.push({ k: 'close', s: 0.75, v: { m: numW(m) } });
    if (topL && topL[2] >= 34) out.push({ k: 'lostBig', s: 0.9, v: { name: topL[1], pts: topL[2], id: topL[0] } });
    else if (topW && topW[2] >= 26) out.push({ k: 'star', s: 0.5 + topW[2] / 80, v: { name: topW[1], pts: topW[2], reb: topW[3], ast: topW[4], id: topW[0] } });
    if (tw && tl) {
      if (tw[4] - tl[4] >= 8) out.push({ k: 'reb', s: 0.5 + (tw[4] - tl[4]) / 30, v: { a: tw[4], b: tl[4] } });
      if (tl[6] - tw[6] >= 5) out.push({ k: 'tov', s: 0.5 + (tl[6] - tw[6]) / 20, v: { a: tl[6] } });
      if (tw[2] - tl[2] >= 5) out.push({ k: 'three', s: 0.5 + (tw[2] - tl[2]) / 20, v: { a: tw[2], b: tl[2], d: 3 * (tw[2] - tl[2]) } });
      if (pct(tw[0], tw[1]) - pct(tl[0], tl[1]) >= 7) out.push({ k: 'fg', s: 0.5 + (pct(tw[0], tw[1]) - pct(tl[0], tl[1])) / 40, v: { a: pct(tw[0], tw[1]), b: pct(tl[0], tl[1]) } });
      if (tw[7] - tl[7] >= 12) out.push({ k: 'bench', s: 0.5 + (tw[7] - tl[7]) / 50, v: { a: tw[7], b: tl[7] } });
    }
    out.forEach(function (o) { o.s *= 0.7 + c.R.f() * 0.6; o.v.W = W.name; o.v.L = L.name; if (o.v.name) { var x = c.F.P[o.v.id]; o.v.dname = x ? dukeName(c, x) : o.v.name; } });
    out.sort(function (a, b) { return b.s - a.s; });
    var pickd = [], teamStat = 0;
    out.forEach(function (o) { var isT = ({ reb: 1, tov: 1, three: 1, fg: 1, bench: 1 })[o.k]; if (pickd.length >= 2 || (isT && teamStat)) return; if (isT) teamStat = 1; pickd.push(o); });
    return pickd;
  }
  function tellStory(c, story, speakers) {
    story.forEach(function (o, i) {
      var w = speakers[i % speakers.length]; if (w === 'tripp') w = 'deac';
      say(c, w, STORY[o.k][w] || STORY[o.k].deac, o.v, { m: w === 'deac' ? 'flat' : w === 'tone' ? 'smile' : 'open', g: w === 'deac' ? 'count' : 'lean' });
    });
  }
  function script(c, rows, v) { if (rows.length && Array.isArray(rows[0][0])) rows = c.R.pick(rows); rows.forEach(function (r) { say(c, r[0], r[1], v, { m: r[2], g: r[3] }); }); }
  function finalCard(c, g, kicker) {
    var A = c.F.T[g.a], B = c.F.T[g.b]; if (!A || !B) return null;
    var h = g.home ? A : B, a = g.home ? B : A, hs = g.home ? g.sa : g.sb, as = g.home ? g.sb : g.sa;
    return { type: 'final', kicker: kicker || 'FINAL', ot: g.ot || 0, h: { abbr: h.abbr, name: h.name, color: h.color, id: h.id, s: hs, lg: tvLogo(h), rec: recSay(h) }, a: { abbr: a.abbr, name: a.name, color: a.color, id: a.id, s: as, lg: tvLogo(a), rec: recSay(a) }, tv: 1 };
  }
  function buildPost(st, S) {
    var m = memOf(st), P = m.post; if (!P || !P.my) return null;
    var c = Ctx(st, S, 'post', P.key), R = c.R, F = c.F;
    biasOf(c);
    c.fresh = !P.built; c.out = {}; c.ran = {}; c.games = []; c.myG = null;
    var g = P.my, A = F.T[g.a], B = F.T[g.b]; if (!A || !B) return null;
    var myWon = g.sa > g.sb, W = myWon ? A : B, L = myWon ? B : A, ws = Math.max(g.sa, g.sb), ls = Math.min(g.sa, g.sb), mg = ws - ls;
    var res = P.res[gid(g)] || { right: {}, p: {} }, right = WHO.filter(function (w) { return res.right[w]; }), wrong = WHO.filter(function (w) { return res.right[w] === false; });
    var v = { W: W.name, L: L.name, ws: ws, ls: ls, mW: mg, m: mg, city: (g.home ? A : B).city };
    var ep = { kind: 'post', key: P.key, title: 'DYNAMITE', sub: 'THE FALLOUT', early: 0, cone: null };
    // -- the result, and who had it
    var lone = right.length === 1 && wrong.length === 3 ? right[0] : null, goat = wrong.length === 1 && right.length === 3 ? wrong[0] : null;
    var fc = finalCard(c, g, P.po ? (P.label || 'PLAYOFFS').toUpperCase() + ' · FINAL' : 'FINAL');
    var whoHad = function () { if (res.p && res.p.deac) gfx(c, { type: 'picks', title: 'WHO HAD IT', rows: ['tone', 'deac', 'tripp', 'duke'].map(function (w) { var t = F.T[res.p[w]] || W; return { who: w, abbr: t.abbr, color: t.color, id: t.id, ok: !!res.right[w] }; }) }); };
    var LP = lone ? LONE_POST[lone] : null;
    if (lone === 'tripp') {
      // v23g Tripp alone was right: he opens the show leaned back in sunglasses, and makes everyone wait for it
      ep.shades = 'tripp'; ep.pose = { tripp: { g: 'chill', mood: 'smirk' } };
      say(c, 'tripp', LP.open, v, { m: 'smirk', g: 'chill', hold: 1700, rx: { deac: 'flat', duke: 'shock', tone: 'flat' } });
      say(c, 'duke', LP.duke, v, { to: 'deac', m: 'flat', g: 'palm', rx: { tone: 'laugh', tripp: 'smirk' } });
      gfx(c, fc);
      say(c, 'deac', LP.deac, v, { m: 'flat', g: 'face', cam: 'wide', rx: { tone: 'laugh', tripp: 'smirk' } });
      whoHad();
      if (R.chance(0.7)) say(c, 'tone', LP.tone, v, { to: 'tripp', m: 'laugh', g: 'point', rx: { duke: 'laugh', tripp: 'smirk' } });
    } else if (lone === 'duke') {
      // v23g Duke alone was right: he's already laughing as the camera comes in, and Tone explains why
      ep.pose = { duke: { mood: 'smile', rx: 'laugh', rxT: 6 } };
      say(c, 'tone', LP.tone, v, { to: 'duke', m: 'flat', g: 'point', early: true, rx: { duke: 'laugh', deac: 'smirk' } });
      say(c, 'duke', LP.duke, v, { to: 'tone', m: 'laugh', g: 'up', rx: { tone: 'laugh', deac: 'laugh', tripp: 'smirk' }, sfx: 'laugh' });
      say(c, 'deac', LP.deac, v, { to: 'duke', m: 'flat', g: 'palm', rx: { tone: 'laugh', duke: 'laugh' } });
      if (R.chance(0.6)) say(c, 'tripp', LP.tripp, v, { to: 'duke', m: 'flat', g: 'palm', rx: { tone: 'laugh', duke: 'laugh', deac: 'smirk' } });
      gfx(c, fc);
      whoHad();
    } else if (lone) {
      // v23g Tone or Deacon alone was right: the bragging starts before the score is even up
      gfx(c, fc);
      say(c, lone, LP.open, v, { m: lone === 'deac' ? 'mad' : 'laugh', g: lone === 'deac' ? 'slam' : 'up', cam: 'wide', sfx: lone === 'deac' ? 'slam' : null, rx: mapAll(others(lone), null, 'flat', 'flat') });
      whoHad();
      say(c, lone, LP.more, v, { m: lone === 'deac' ? 'mad' : 'smirk', g: lone === 'deac' ? 'count' : 'lean' });
      var lr = R.pick(others(lone)); say(c, lr, LP.rx[lr], v, { to: lone, m: lr === 'deac' ? 'flat' : 'smirk', g: 'palm' });
      say(c, lone, LP.close, v, { to: lr, m: 'smirk', g: 'chop' });
    } else {
      gfx(c, fc);
      var opener = right.indexOf('deac') >= 0 ? 'deac' : right.length ? R.pick(right) : 'deac';
      if (opener === 'tripp' && R.chance(0.7)) { say(c, 'tripp', POST_OPEN.right.tripp, v, { m: 'smirk', g: 'point', early: true }); ep.early = 1; say(c, 'deac', ["Let the camera *land*, Tripp. Then gloat. There's an order to these things.", "He's been standing in the hallway rehearsing that since the third quarter."], v, { to: 'tripp', m: 'flat', g: 'face', cam: 'wide' }); }
      else if (g.ot) say(c, 'deac', POST_OPEN.ot, v, { m: 'open', g: 'wide', cam: 'wide' });
      else if (right.indexOf(opener) >= 0) say(c, opener, POST_OPEN.right[opener], v, { m: opener === 'deac' ? 'smirk' : 'open', g: opener === 'duke' ? 'up' : 'point', cam: 'wide' });
      else say(c, 'deac', mg >= 18 ? POST_OPEN.blow : POST_OPEN.wrong.deac, v, { m: 'flat', g: 'face', cam: 'wide' });
      whoHad();
      // only the ones who got it right get to laugh at the ones who didn't (v23g)
      var rxR = function (except) { var o = {}; WHO.forEach(function (w) { if (w !== except) o[w] = res.right[w] ? 'laugh' : 'flat'; }); return o; };
      if (!wrong.length && right.length) say(c, R.pick(['duke', 'tone', 'deac']), SWEEP, v, { m: 'smile', g: 'wide' });
      else if (!right.length && wrong.length) { say(c, R.pick(['tone', 'duke']), OFOR, v, { m: 'laugh', g: 'wide', rx: { deac: 'flat' } }); say(c, 'tripp', EXCUSE.tripp, v, { m: 'smirk', g: 'palm' }); }
      else if (goat) {
        // v23g a group told-you-so
        var tl = R.shuffle(right.slice()), tv = { W: W.name, L: L.name, to: nm(goat) };
        say(c, tl[0], TOLD[tl[0]], tv, { to: goat, m: tl[0] === 'deac' ? 'smirk' : 'laugh', g: 'point', rx: rxR(tl[0]) });
        say(c, tl[1], TOLD[tl[1]], tv, { to: goat, m: tl[1] === 'deac' ? 'smirk' : 'laugh', g: 'point', rx: rxR(tl[1]) });
        say(c, tl[2], TOLD_ALL[tl[2]], tv, { to: goat, m: 'laugh', g: 'wide', cam: 'wide', rx: rxR(tl[2]), sfx: 'laugh' });
        say(c, goat, TOLD_BACK[goat], v, { m: goat === 'deac' ? 'mad' : 'flat', g: goat === 'deac' ? 'wide' : 'palm', rx: mapAll(right, null, 'smirk', 'smirk') });
      }
      else if (right.length && wrong.length) {
        var gl = right.filter(function (w) { return w !== opener; })[0] || opener, vt = wrong.indexOf('tripp') >= 0 && R.chance(0.6) ? 'tripp' : R.pick(wrong);
        say(c, gl, GLOAT[gl], { W: W.name, L: L.name, to: nm(vt) }, { to: vt, m: 'smirk', g: 'point', rx: rxR(gl) });
        var topL = g.top ? g.top[myWon ? 1 : 0] : null;
        if (vt === 'deac' && topL && topL[6] >= 12 && topL[5] / topL[6] < 0.36) say(c, vt, EXCUSE_STAR, { star: topL[1], fg: topL[5] + '-for-' + topL[6] }, { to: gl, m: 'mad', g: 'wide' });
        else say(c, vt, EXCUSE[vt], v, { to: gl, m: vt === 'deac' ? 'mad' : 'flat', g: 'palm' });
        var rr = gl !== 'tripp' ? gl : right.filter(function (w) { return w !== 'tripp'; })[0];
        if (rr && R.chance(0.5)) { if (!recordJab(c, rr, vt)) roast(c, rr, vt, { Y: L.name }); }
      }
    }
    eggPostOpen(c, ep, P);   // v27 Duke still in his old jersey; the morning after Duke fixed his name plate
    // -- why it went the way it went
    var story = storyOf(c, g, W, L, myWon ? 0 : 1);
    if (story.length) tellStory(c, story, right.length ? R.shuffle(['deac', 'tone', 'duke']) : ['deac', 'tone']);
    // -- you
    var me = F.me, mv = meVars(c), ln = g.line; mv.opp = B.name;
    if (g.sat) { say(c, 'deac', YOU_POST.sat.deac, mv, { m: 'flat', g: 'point' }); var sw = R.pick(['duke', 'tone']); say(c, sw, YOU_POST.sat[sw], mv, { m: 'open', g: 'wide', rx: sw === 'tone' ? { duke: 'shock' } : null }); }
    else if (ln) {
      mv.pts = ln.pts; mv.reb = ln.reb; mv.ast = ln.ast; mv.fg = ln.fgm + '-for-' + ln.fga;
      var gr = g.grade || 'C', tier = /^A/.test(gr) || ln.pts >= 28 ? 'great' : /^B/.test(gr) ? 'good' : (/^[DF]/.test(gr) || (ln.fga >= 7 && ln.fgm / ln.fga < 0.28)) ? 'bad' : 'meh', Y = YOU_POST[tier];
      var hl = meGame(ln), up = tier === 'great' || tier === 'good'; for (var hk in hl.v) mv[hk] = hl.v[hk];
      if (up && hl.k !== 'score') Y = YOU_HL[hl.k];       // a good night that wasn't about the points: talk about what it *was* about
      if (!up && hl.k !== 'score') hl.cells = [['PTS', ln.pts], ['FG', ln.fgm + '/' + ln.fga]].concat(hl.cells.filter(function (x) { return x[0] !== 'PTS' && x[0] !== 'FG'; }).slice(0, 2));
      gfx(c, { type: 'stat', name: me.name, team: F.my.abbr, color: F.my.color, pid: 'me', label: 'TONIGHT · GRADE ' + gr, cells: hl.cells });
      say(c, 'deac', Y.deac, mv, { m: tier === 'bad' ? 'mad' : 'flat', g: 'point', cam: 'wide' });
      var w2 = R.pick(['tone', 'duke']), but = !up && YOU_BUT[hl.k];
      say(c, w2, but ? but[w2] : Y[w2], mv, { m: tier === 'great' ? 'laugh' : 'smile', g: tier === 'great' ? 'up' : but ? 'palm' : 'lean' });
      var tst = (m.me || {}).tripp || 0, conv = (P.conv || []);
      if (!conv.some(function (x) { return x.who === 'tripp'; })) say(c, 'tripp', tst > 0 ? Y.trippUp : Y.trippDown, mv, { m: 'smirk', g: 'palm' });
      if (g.mvp) say(c, R.pick(['tone', 'duke']), ["Player of the game, too. They don't hand those out. Well. They do. But still.", "And they gave him player of the game. He earned every bit of it.", "Player of the game! Give him the little trophy! Is there a trophy? There should be a trophy.",
        "Best player on the floor tonight. Wasn't close. I looked for somebody else. Couldn't find nobody.", "They named him player of the game, and for once the people who vote on that was *watchin'*.", "Player of the game. That's the one where you gotta do the interview all sweaty. Worth it.",
        "And he walked off with player of the game. Put it on the shelf. Start a *shelf*."], mv, { m: 'smile', g: 'point' });
      conv.forEach(function (x) { var rows = CONV[x.who + (x.to === 'up' ? 'Up' : 'Down')]; if (rows) script(c, rows, mv); });
    }
    // -- the game of the week, and the matchup
    Object.keys(P.res).forEach(function (id) {
      var r = P.res[id]; if (r.tag !== 'gotw') return;
      var g2 = r.g, A2 = F.T[g2.a], B2 = F.T[g2.b]; if (!A2 || !B2) return;
      var aw = g2.sa > g2.sb, W2 = aw ? A2 : B2, L2 = aw ? B2 : A2, rt = WHO.filter(function (w) { return r.right[w]; }), wr = WHO.filter(function (w) { return r.right[w] === false; });
      var v2 = { W: W2.name, L: L2.name, ws: Math.max(g2.sa, g2.sb), ls: Math.min(g2.sa, g2.sb), m: Math.abs(g2.sa - g2.sb) };
      gfx(c, finalCard(c, g2, 'GAME OF THE WEEK · FINAL'));
      say(c, 'deac', ["The game of the week: the {W} beat the {L}, {ws} to {ls}.", "And in the big one tonight: {W} {ws}, {L} {ls}."], v2, { m: 'flat', g: 'read', cam: 'wide' });
      tellStory(c, storyOf(c, g2, W2, L2, aw ? 0 : 1).slice(0, 1), [R.pick(['deac', 'tone', 'duke'])]);
      if (rt.length && wr.length) { var g3 = R.pick(rt), v3 = R.pick(wr); say(c, g3, GLOAT[g3], { W: W2.name, L: L2.name, to: nm(v3) }, { to: v3, m: 'smirk', g: 'point' }); if (R.chance(0.6)) say(c, v3, EXCUSE[v3], v2, { to: g3, m: 'flat', g: 'palm' }); }
      else if (!rt.length) say(c, 'tone', OFOR, v2, { m: 'laugh', g: 'wide' });
    });
    if (P.mu) {
      var mu = P.mu, wn = mu.win === mu.a ? mu.an : mu.bn, lnm = mu.win === mu.a ? mu.bn : mu.an, wl = mu.win === mu.a ? mu.la : mu.lb, ll = mu.win === mu.a ? mu.lb : mu.la;
      var had = WHO.filter(function (w) { return mu.right[w]; });
      var mg2 = tvMuGame(mu.la, mu.lb);
      gfx(c, { type: 'versus', kicker: 'THE MATCHUP · RESULT', a: { name: mu.an, pid: mu.a, line: mu.la.pts + ' PTS · ' + mu.la.reb + ' REB · ' + mu.la.ast + ' AST', win: mu.win === mu.a }, b: { name: mu.bn, pid: mu.b, line: mu.lb.pts + ' PTS · ' + mu.lb.reb + ' REB · ' + mu.lb.ast + ' AST', win: mu.win === mu.b },
        tv: 1, pa: tvPlayer(F.P[mu.a]), pb: tvPlayer(F.P[mu.b]), sub: mg2.sub, rows: mg2.rows, win: mu.win === mu.a ? 'a' : 'b' });
      say(c, 'deac', ["The matchup we circled. {w}: {wp} points. {l}: {lp}. That one goes to {w}.", "{w} against {l}. {wp} to {lp}. {w} won that battle, and it's on the tape."], { w: wn, l: lnm, wp: wl.pts, lp: ll.pts }, { m: 'flat', g: 'read', cam: 'wide' });
      if (wl.pts - ll.pts >= 14 && mu.right.tone) say(c, 'tone', ["Told y'all. *Kids' menu.*", "{lp} points. He ordered off the kids' menu and couldn't finish it. That's crazy."], { lp: ll.pts }, { m: 'laugh', g: 'up', sfx: 'laugh' });
      else if (had.length && had.length < 4) { var hw = R.pick(had); say(c, hw, ["I had {w}. I'd like that noted. In ink.", "{w}. Like I said. Y'all can apologize on the break."], { w: wn }, { m: 'smirk', g: 'point' }); }
    }
    // -- around the league
    var best = null, bigT = null, rout = null;
    (P.all || []).forEach(function (gg) {
      var A3 = F.T[gg.a], B3 = F.T[gg.b]; if (!A3 || !B3 || gg.po !== (P.po ? 1 : 0)) return;
      var aw = gg.sa > gg.sb, W3 = aw ? A3 : B3, L3 = aw ? B3 : A3, gap = L3.pct - W3.pct, mm = Math.abs(gg.sa - gg.sb);
      if (gap >= 0.22 && (!best || gap > best.gap)) best = { g: gg, W: W3, L: L3, gap: gap };
      (gg.top || []).forEach(function (t, i) { if (t && t[2] >= 36 && (!bigT || t[2] > bigT.t[2])) bigT = { t: t, opp: i ? A3 : B3 }; });
      if (mm >= 26 && (!rout || mm > rout.m)) rout = { W: W3, L: L3, m: mm };
    });
    if (best && P.gotwId !== gid(best.g)) {
      say(c, 'deac', AROUND.upset, { W: best.W.name, L: best.L.name, s: Math.max(best.g.sa, best.g.sb) + '–' + Math.min(best.g.sa, best.g.sb), ws: Math.max(best.g.sa, best.g.sb), ls: Math.min(best.g.sa, best.g.sb), lr: recSay(best.L), wr: recSay(best.W) }, { m: 'shock', g: 'wide', cam: 'wide' });
      var uw = R.pick(['tone', 'duke', 'tripp']); say(c, uw, AROUND.upsetRx[uw], { W: best.W.name, L: best.L.name }, { m: 'smile', g: 'shrug' });
    }
    if (bigT) { var bv = { name: bigT.t[1], pts: bigT.t[2], opp: bigT.opp.name }; say(c, 'deac', AROUND.big, bv, { m: 'open', g: 'point' }); var bw = R.pick(['tone', 'duke', 'tripp']); say(c, bw, AROUND.bigRx[bw], bv, { m: bw === 'tripp' ? 'smirk' : 'laugh', g: 'up' }); }
    else if (rout && !best) say(c, 'deac', AROUND.rout, { W: rout.W.name, L: rout.L.name, m: rout.m }, { m: 'flat', g: 'read' });
    eggMid(c, { T: W.name });   // v27 once in a while, something nobody planned
    // -- settle up
    if (P.tt) { var tr = m.gag.tt || [0, 0]; script(c, P.tt.hit ? TT.hit : TT.miss, { card: ttCard(P.tt.t), what: P.tt.what, w: tr[0], l: tr[1] }); }
    if (P.vault) script(c, P.vault.ok ? VAULT.ok : VAULT.no, { w: P.vault.rec[0], l: P.vault.rec[1], m: P.vault.m });
    if (P.bet) { say(c, P.bet.winner, CONE_LOSE.ask, { loser: nm(P.bet.loser) }, { to: P.bet.loser, m: 'laugh', g: 'point', rx: mapAll(others(P.bet.winner), P.bet.loser, 'laugh', 'flat'), sfx: 'laugh' }); say(c, P.bet.loser, CONE_LOSE[P.bet.loser], {}, { m: 'flat', g: 'palm' }); }
    // -- the desk's own standings
    var ord0 = deskOrder(c), lead = ord0[0], last = ord0[3], rl = recOf(c, lead), rb = recOf(c, last);
    gfx(c, { type: 'board', title: 'PICK RECORDS', rows: ord0.map(function (w) { var r = recOf(c, w), r0 = P.rec0 ? P.rec0[w] : null; return { who: w, w: r.w, l: r.l, run: c.m.run[w], d: r0 ? (r.w - r0[0]) + '-' + (r.l - r0[1]) : '' }; }) });
    if (rl.n >= 3 && rl.pct > rb.pct) {
      say(c, 'deac', BOARD.lead, { lead: lead === 'deac' ? 'Yours truly' : nm(lead), lw: rl.w, ll: rl.l, lastN: last === 'deac' ? 'yours truly' : nm(last), bw: rb.w, bl: rb.l }, { m: lead === 'deac' ? 'smirk' : 'flat', g: 'read', cam: 'wide' });
      if (R.chance(0.6)) say(c, last, BOARD.last[last], {}, { m: last === 'deac' ? 'mad' : 'flat', g: 'shrug', rx: mapAll(others(last), null, 'laugh', 'laugh') });
      else if (lead !== 'deac') say(c, lead, REC_BRAG[lead], { w: rl.w, l: rl.l }, { m: 'smirk', g: 'lean' });
    }
    // -- what's next, or how it all ended
    seasonBeat(c, P, myWon);
    var so = R.pick(['deac', 'tone', 'duke', 'tripp']);
    say(c, so, SIGN_POST[so], {}, { m: so === 'deac' ? 'flat' : 'smile', g: so === 'deac' ? 'point' : 'wave', cam: 'wide' });
    gfx(c, { type: 'clear' });
    eggSubs(c, ep); eggSave(c, ep);
    ep.beats = c.beats; ep.head = { kicker: 'THE FALLOUT', title: W.abbr + ' ' + ws + ' · ' + L.abbr + ' ' + ls, line: right.length + ' of 4 had it right' };
    if (c.fresh) { commit(c, 'post'); P.built = 1; }
    return ep;
  }
  function ttCard(t) { return t.k === 'totU' ? t.tn + ' under ' + t.n + ' total points' : t.k === 'totO' ? t.tn + ', ' + t.n + ' total points or more' : t.k === 'shut' ? 'The ' + t.tn + ' under ' + t.n + ' points' : t.k === 'dog' ? (t.tn || 'The underdog') + ' by ten or more' : t.k === 'under' ? t.pn + ' under ' + t.n : t.k === 'meOver' ? t.pn + ' scores ' + t.n + ' or more' : t.pn + ' under ' + t.n; }
  var SEASON = {
    champMe: [["deac", "The {my} are *champions*. {mefull} is a champion. I've said a lot of things in this chair. Tonight I'll just say: *congratulations*.", 'smile', 'point'], ["tone", "Welcome to the club, young fella! Ring number one! It's heavier than it look!", 'laugh', 'up'],
      ["duke", "I ain't cryin'. It's the lights. …Okay, I'm cryin'. I ain't never got one of those.", 'flat', 'face'], ["tripp", "I'd like the record to show that at some point this season, I said something that could be interpreted as predicting this.", 'smirk', 'count']],
    lostFinal: [["deac", "The {my} made the Finals and came up short. Four wins from a ring. That stays with you. It's supposed to.", 'flat', 'point'], ["tone", "I lost a Finals once. I didn't eat for a day. A whole *day*. He'll be back.", 'flat', 'lean']],
    out: [["deac", "And that's the season for the {my}. The {round} is where it ends. {myrec} in the regular season, and a long summer to think about tonight.", 'flat', 'point'], ["duke", "Hold your head up, {mefirst}. I lost in that round nine times. *Nine.* It build character. Lord, I got so much character.", 'smile', 'shrug']],
    adv: [["deac", "The {my} are moving on. {next}, you're up. It only gets louder from here.", 'smile', 'point'], ["tone", "Survive and advance. That's all it is. Nobody remember how pretty it was.", 'smile', 'lean']],
    // v64: a series still going, the play-in, and a series won
    lead: [["deac", "The {my} lead the series {sw}-{sl}. {left}", 'smile', 'point'], ["tone", "Don't get comfortable. Every series turn at least once. You just hope it turn before it's too late.", 'flat', 'lean']],
    trail: [["deac", "The {my} trail {sl}-{sw}. {left}", 'flat', 'point'], ["duke", "Down ain't out! I was down three-one once! …We lost. But I *was* down three-one!", 'open', 'up']],
    tied: [["deac", "Series tied, {sw}-{sl}. {tnote}", 'flat', 'point'], ["tone", "Now it's a series. Ain't a series till somebody win on the road.", 'smile', 'lean']],
    piWin: [["deac", "The {my} survive the play-in. Number {seed} seed, and the reward is a real series. Seven games this time, not one.", 'smile', 'point'], ["tone", "Play-in ain't pretty. But you in. That's all anybody gon' remember.", 'smile', 'lean']],
    piLive: [["deac", "The {my} lose, but the play-in gives you two lives if you finish seventh or eighth. One more game. Win it and they're the eight seed.", 'flat', 'point'], ["duke", "Second chances! I love second chances! I got a whole career outta second chances!", 'open', 'up']],
    playin: [["deac", "The regular season is over, and the {my} finished {seedo} in the {cf}. That's the play-in. {path}", 'flat', 'point'], ["tone", "One game at a time, young fella. Literally. It's one game.", 'smile', 'lean']],
    clinch: [["deac", "And with that, the regular season is over, and the {my} are *in*. The number {seed} seed. Everything up to now was the audition.", 'smile', 'point'], ["duke", "Playoffs, baby! That's where I made my name! I ain't win. But I made my name!", 'open', 'up']],
    missed: [["deac", "The regular season is over, and the {my} are going home. {myrec}. Not good enough. That's not an opinion, that's the *standings*.", 'flat', 'chop'], ["tone", "Use the summer, young fella. Everybody good in the summer. Come back *mean*.", 'flat', 'lean']],
    champOther: [["deac", "And the {champ} are your league champions. Whatever anyone at this desk said in week one, that's who's holding the trophy.", 'flat', 'read']],
    titleRight: [["{who}", "The {champ}! I picked the {champ} before the season! *Before the season!* It's on tape!", 'open', 'up'], ["tone", "Somebody had to get one right. The law of averages finally clocked in.", 'flat', 'lean']],
    titleRightTone: [["tone", "The {champ}. Who picked the {champ} in week one? Big Tone picked the {champ}. Put some *gravy* on it.", 'laugh', 'up'], ["duke", "He gon' be unbearable all summer long.", 'flat', 'face']],
    titleNone: [["tone", "For the record, not one of us picked the {champ} back in week one. Not one. And they give us a whole show.", 'laugh', 'wide']],
    crown: [["deac", "One last piece of business. The pick records are final. Your analyst of the year, at {w}-and-{l}: *{who}*.", 'flat', 'read'], ["{whoId}", "{brag}", 'smirk', 'lean'], ["{lastId}", "{sulk}", 'flat', 'shrug']] };
  var CROWN_BRAG = { deac: "As it should be. I'd like to thank myself. I couldn't have done it without me.", tone: "Five-time champion now. Four on the floor, one at the desk. Duke, you countin'?", duke: "I WON SOMETHIN'! I done finally won somethin'! Is there a ring? Tell me it's a ring!", tripp: "And they said the method was unsound. There is no method. That's why it's undefeated." };
  var CROWN_SULK = { deac: "The data was flawed. The games were flawed. I stand by every pick.", tone: "Last place. Man. Don't tell my mama. Unc ain't never been last at nothin'.", duke: "Last again. But I had the most fun. That's a stat too.", tripp: "Last in the standings. First in *vision*." };
  function seasonBeat(c, P, myWon) {
    var st = c.st, F = c.F, my = F.my, mv = meVars(c), m = c.m; mv.myrec = recSay(my); mv.o = ordW(my.rank) || ord(my.rank);
    var names = { 0: 'play-in', 1: 'first round', 2: 'conference semifinals', 3: 'conference finals', 4: 'Finals' }; mv.round = names[P.round] || 'playoffs';
    var champ = P.champ ? F.T[P.champ] : null; mv.champ = champ ? champ.name : '';
    var wrap = function () {
      if (champ && m.title) {
        var who = WHO.filter(function (w) { return m.title[w] === champ.id; });
        if (who.length) { if (who[0] === 'tone') script(c, SEASON.titleRightTone, mv); else script(c, SEASON.titleRight.map(function (r) { return [r[0] === '{who}' ? who[0] : r[0], r[1], r[2], r[3]]; }), mv); }
        else script(c, SEASON.titleNone, mv);
      }
      var o = deskOrder(c), a = o[0], z = o[3], ra = recOf(c, a);
      if (ra.n >= 6) script(c, SEASON.crown.map(function (r) { return [r[0] === '{whoId}' ? a : r[0] === '{lastId}' ? z : r[0], r[1], r[2], r[3]]; }), { w: ra.w, l: ra.l, who: CAST[a].name, brag: CROWN_BRAG[a], sulk: CROWN_SULK[z] });
    };
    if (P.po) {
      // v64: best-of-7 series. A loss ends the season only when the series (or the play-in) is over.
      var X = P.ser || null, ng = null; try { ng = c.S.nextGame(st); } catch (e) { ng = null; }
      var gone = X ? !!X.out : !myWon, moved = X ? !!X.adv : myWon;
      if (P.champ && P.champ === my.id) { script(c, SEASON.champMe, mv); wrap(); }
      else if (gone) { script(c, P.round === 4 ? SEASON.lostFinal : SEASON.out, mv); if (champ) script(c, SEASON.champOther, mv); wrap(); }
      else if (X && X.pi && moved) { mv.seed = numW(st.playoff && st.playoff.seed || 8); script(c, SEASON.piWin, mv); }
      else if (X && X.pi) script(c, SEASON.piLive, mv);
      else if (moved || !X) { mv.next = ng ? 'The ' + ng.opp.name : 'The next round'; script(c, SEASON.adv, mv); }
      else {
        mv.sw = numW(X.us); mv.sl = numW(X.them);
        mv.tnote = X.us >= 3 ? 'Game seven. The two best words in sports.' : "It's a best-of-" + numW(7 - 2 * X.us) + ' now. Whoever blinks first goes fishing.';
        mv.left = X.us === 3 ? 'One more win and they move on.' : X.them === 3 ? 'One more loss and the season is over.' : (X.need - X.us) === 1 ? '' : 'They need ' + numW(X.need - X.us) + ' more.';
        script(c, X.us > X.them ? SEASON.lead : X.us < X.them ? SEASON.trail : SEASON.tied, mv);
      }
      return;
    }
    if (P.phase === 'playoffs' && P.seed && P.seed >= 7) {
      mv.seedo = ordW(P.seed); mv.cf = (st.playoff && st.playoff.conf) || 'conference';
      mv.path = P.seed <= 8 ? 'Win one game and they are the ' + numW(P.seed) + ' seed. Lose it and they get one more chance.' : 'They need two wins in a row just to get into the playoffs.';
      script(c, SEASON.playin, mv); return;
    }
    if (P.phase === 'playoffs' && P.seed) { mv.seed = numW(P.seed); script(c, SEASON.clinch, mv); return; }
    if (P.missed) { script(c, SEASON.missed, mv); if (champ) script(c, SEASON.champOther, mv); wrap(); return; }
    var ng2 = null; try { ng2 = c.S.nextGame(st); } catch (e2) { ng2 = null; }
    if (ng2) { var o2 = F.T[ng2.opp.id]; say(c, 'deac', NEXT, { my: my.name, opp: o2.name, rec: recSay(o2), myrec: recSay(my), o: mv.o }, { m: 'flat', g: 'read', cam: 'wide' }); }
  }

  // ------------------------------------------------------------------ more of everything, so no two shows sound alike
  function more(pool, lines) { if (pool && lines) lines.forEach(function (l) { pool.push(l); }); }
  function moreIn(bank, add) { for (var k in add) { if (!bank[k]) bank[k] = []; if (Array.isArray(add[k])) more(bank[k], add[k]); else moreIn(bank[k], add[k]); } }

  moreIn(CLAIM, {
    record: {
      deac: ["{xr} against {yr}. One of those is a basketball team. The other is a *group project*.",
        "I keep hearing how close this is. The {X} are {xr}. The {Y} are {yr}. The only thing close about it is the *tip-off time*."],
      tone: ["{xr}, nephew. You know how you get to {xr}? You beat people. A lot. On purpose.",
        "The {X} been stackin' wins like pancakes. {xwW} of 'em. The {Y} still lookin' for the syrup."],
      duke: ["The {X} {xr}! That's good! I know it's good 'cause Deacon done quit frownin' when he read it.",
        "I looked at the standings. The {X} was up near the top. Ain't have to scroll. I like a team I don't gotta scroll for."] },
    streakW: {
      deac: ["{nW} consecutive wins. The {X} haven't lost since I last got a full night's sleep. Neither of those is ending tonight.",
        "The {X} have won {nW} straight, and nobody in that locker room remembers what the other feeling is like."],
      tone: ["{nW} in a row. The {X} walkin' in the gym like they own the lease.",
        "Them {X} won {nW} straight. I ain't steppin' in front of that. Unc got knees to think about."],
      duke: ["{nW} straight! The {X} hotter than the sidewalk outside my mama's house in August.",
        "They ain't lost in {nW} games! Shoot, I can't go {nW} *meals* without a mistake."] },
    streakL: {
      deac: ["{nW} straight losses. The {Y} don't need a game plan, they need a *group hug* and a new point guard.",
        "The {Y} have lost {nW} in a row, and I have seen the film. It is not bad luck. It is *bad basketball*."],
      tone: ["{nW} L's in a row for the {Y}. The bus driver don't even say 'good game' no more.",
        "The {Y} dropped {nW} straight. They got that look, bro. Like a man who know the check comin' and left his wallet."],
      duke: ["{nW} in a row they done lost! Them {Y} couldn't beat a rug.",
        "The {Y} been losin' so long the mascot done asked for a trade."] },
    star: {
      deac: ["{star}. {sppg} a game. {sfg} percent. I have watched every team in this league try to solve that, and I have watched every team *fail*.",
        "You can scheme all you want. At the end of the night, {star} has {sppg} points and you have a *headache*."],
      tone: ["{star} givin' out {sppgR} a night like it's samples at the grocery store. Everybody get some.",
        "When it get tight, the {X} give it to {star} and get out the way. The {Y} gotta have a whole meetin' 'bout it."],
      duke: ["{dstar} gettin' {sppgV} a night! I couldn't get that in a week! Well. A bad week.",
        "It's {dstar}. That's it. That's the scoutin' report. I wrote it on my hand."] },
    starRep: {
      deac: ["It is week {week}. I have no numbers. What I have is {star}, and he has been one of the {supN} best players in this league for years.",
        "Early in a season you bet on what you *know*. I know {star}."],
      tone: ["Too early for all that math. Who got the best player? {X}. {star}. Done. Say less.",
        "{star} ain't forget how to hoop over the summer. I'm goin' with the dude I trust."],
      duke: ["Week {week}! Ain't nobody know nothin'! So I'm pickin' the team with the fella I done heard of. {dstar}!",
        "I ain't got no stats yet and I feel *good* 'bout it. {dstar}. That's my answer."] },
    home: {
      deac: ["{hrec} at home. The {X} have turned {city} into a place where good records go to *die*.",
        "This game is in {city}, where the {X} are {hrec}. I didn't schedule it. I'm just telling you what happens there."],
      tone: ["{hrec} in they own gym. You go to {city}, you get a nice dinner and an L.",
        "Home cookin'. The {X} {hrec} in {city}. Them rims know they names."],
      duke: ["{hrec} at home! That crowd in {city} mean. A lady threw a pretzel at me there one time. I ate it. Still hurt my feelins.",
        "They playin' at home, and at home they {hrec}. That's the whole pick. I'm a simple man."] },
    home0: {
      deac: ["When I can't separate two teams, I look at the address. It's in {city}."],
      tone: ["Home team. They know where the good parkin' at. That's an edge, lowkey."],
      duke: ["I'm goin' home team. They got they own pillows. Don't never underestimate a man's pillow."] },
    diff: {
      deac: ["Plus {diff} a night. The {X} aren't in close games, because the {X} don't *allow* close games.",
        "You want one number? Plus {diff}. That's the average margin. Everything else is conversation."],
      tone: ["Winnin' by {diffR} a night. The fourth quarter for the {X} just a nice little sit-down.",
        "{diffR} points a game they win by. That ain't a rivalry, bro, that's a *routine*."],
      duke: ["They beat folks by a lot. Like, a *lot* a lot. I like a team that let me relax."] },
    def: {
      deac: ["{pa} points allowed a night. {defO} in the league. Scoring on the {X} is a *second job*.",
        "The {X} are {defO} in defense. You get one shot against them, and it's the one they *chose* for you."],
      tone: ["The {X} play defense like you owe 'em money. All forty-eight minutes.",
        "Ain't nothin' easy against the {X}. Every bucket come with a receipt and a bruise."],
      duke: ["The {X} guard you so close they know what you had for lunch. And what your mama had.",
        "That {X} defense tight. Tighter than this jacket. And this jacket *tight*, I tell you what."] },
    off: {
      deac: ["{pfv} points a game. {offO} in the league. To beat the {X} you have to score with them, and the {Y} *cannot*.",
        "The {X} offense is {offO} in this league at {pfv} a night. You don't stop it. You hope it gets *bored*."],
      tone: ["{pfR} a night. The {X} get buckets like I get seconds.",
        "The {X} put up {pfR} a game. The nets in that gym finna file for *overtime*."],
      duke: ["The {X} score so much the scoreboard man done got carpal tunnel.",
        "They gon' score. Then they gon' score again. I done seen it. It just keep on happenin'."] },
    h2h: {
      deac: ["We don't have to guess. They played. The {X} won by {hm}. That is not a prediction, that is a *rerun*.",
        "Last time: {X} by {hm}. I haven't heard one reason tonight goes differently, and I've been *listening*."],
      tone: ["Last time the {X} won by {hmR}. The {Y} ain't grow none since then, bro.",
        "They done seen each other already. {X} by {hmR}. Same dance, same song. Say less."],
      duke: ["The {X} done already beat 'em! By a bunch! Why we even sittin' here discussin' it?",
        "They played before and the {X} won. I remember 'cause I had 'em then too. I reckon."] },
    depth: {
      deac: ["{second} at {s2ppg} a night. {third} at {s3ppg}. That's the *supporting cast*. The {Y} would start both of them.",
        "You can take {star} away. Fine. Now deal with {second} and {third}. The {X} have answers three deep."],
      tone: ["{star}, {second}, {third}. That's three dudes who can get twenty. The {Y} got one and a half, I'm bein' real.",
        "The {X} bench could start for the {Y}. I ain't even playin'. Okay, I'm playin' a little."],
      duke: ["The {X} got dudes on top of dudes. Dudes in the hallway. Dudes they ain't even usin'.",
        "They got that one fella, then the other fella, then the third fella. That's too many fellas to guard, I tell you what."] },
    size: {
      deac: ["{big} at {bht}. The {Y} are going to spend the night looking at the bottom of his *shoes*.",
        "Somebody on the {Y} has to box out {big}. I've looked at the roster. I don't see a *volunteer*."],
      tone: ["{big} gon' be livin' in that paint. Mail forwarded and everything.",
        "Ain't nobody on the {Y} movin' {big}. Unc know. I was the dude nobody could move."],
      duke: ["{dbig} a *load*. You don't box him out. You just say sorry.",
        "Rebounds, baby! {dbig} fixin' to get twenty. I got twenty once. Rebounds, not points. I got them too."] },
    hot: {
      deac: ["{l3} a game across his last three. {star} isn't playing basketball right now. He's *settling accounts*.",
        "{star} has averaged {l3} over three games. The {Y} are walking into the wrong night."],
      tone: ["{star} got {l3R} a night lately. Man seein' the game in slow motion and everybody else on dial-up.",
        "{star} feelin' it. Back when unc was feelin' it, I wouldn't even change my socks. Bet he ain't changed his socks."],
      duke: ["{dstar} on a heater! Leave that boy alone! Don't nobody look at him!",
        "{dstar} been makin' everything. He could throw it in from the bus."] },
    road: {
      deac: ["The {X} are {arec} away from home. A real team doesn't need its own building.",
        "{arec} on the road. The {X} don't care whose name is on the floor."],
      tone: ["{arec} on the road. The {X} travel better than my luggage ever did.",
        "Road don't bother the {X}. {arec}. They like the boos. Boos mean they scared of you, nephew."],
      duke: ["The {X} good on the road! {arec}! I wasn't never good on the road. I'd get homesick. And lost.",
        "{arec} away from home! Them boys could win in a phone booth."] },
    talent: {
      deac: ["I went through both rosters with a pen. The {X} had more names circled. That's my *whole* argument, and it's enough.",
        "The {X} are better at the top of the roster and better at the bottom. Where exactly do the {Y} win?"],
      tone: ["I seen both teams up close. The {X} look like they lift. The {Y} look like they *stretch*.",
        "The {X} got more dudes I'd pick at the park. That's the real test, no cap."],
      duke: ["The {X} got better players. I can't name all of 'em. But I know 'em when I see 'em.",
        "The {X} pass the eye test. And I got two good eyes. Well. One and a half."] },
    gut: {
      deac: ["I've done this a long time. Some nights you just know. Tonight, I know. The {X}.",
        "No chart for this one. I've seen this game a hundred times, and the {X} win it ninety."],
      tone: ["I woke up thinkin' {X}. Had breakfast, still {X}. Had second breakfast. {X}.",
        "My knees say {X}. They only hurt when I'm right. Unc knees don't lie."],
      duke: ["The {X}! Don't ask me why. If I knew why, I'd be *Deacon*.",
        "My gut and my heart both say {X}. My head ain't weighed in. It usually don't."] }
  });

  moreIn(COUNTER, {
    record: {
      deac: ["The standings tell me what you *did*. I'm talking about what you're about to do.",
        "A record is a history book. Tonight is not a history exam."],
      tone: ["You can't dribble a record, {to}.", "Everybody record look good till they play somebody mad."],
      duke: ["Standings, standings. I was on a sixty-win team that lost in the first round. Ask me how that felt. Matter of fact, don't."] },
    recordSos: {
      deac: ["Have you *seen* who the {O} have played? Combined record: {sosrec}. I'd be undefeated against that schedule, and I have a bad hip."],
      tone: ["The {O} been eatin' off the kids' menu all year. {sosrec}, the teams they played. Tonight the food bite back."],
      duke: ["{sosrec}! That's who the {O} been beatin'! That's a bunch of nobodies and a couple somebodies' cousins."] },
    streakW: {
      deac: ["Every streak in the history of this sport has one thing in common. It *ended*."],
      tone: ["Streaks is like diets. Real impressive right up until the night they stop. Trust unc on that one.", "The longer the streak, the closer the L. That's just how the calendar work."],
      duke: ["Can't win 'em all! Believe me. I tried to win just the one."] },
    streakL: {
      deac: ["Nobody plays harder than a team that is sick of hearing about its own losing streak.", "A team that has lost {nW} straight has nothing left to protect. That makes them *dangerous*."],
      tone: ["{nW} in a row mean they mad. I'd rather play a happy team than a mad one, I'm bein' real."],
      duke: ["Even a blind squirrel win a game. Is that how it go? Somethin' 'bout a squirrel."] },
    star: {
      deac: ["Stars get their numbers. Teams win games. I've watched {ostar} score forty and lose by *fifteen*."],
      tone: ["Let {ostar} get his. Shut down everybody else. That's how you beat a one-man band."],
      duke: ["{ostar} good! Real good! But good ain't the same as *enough*. I was good.", "You can't pass it to yourself. I done checked. They call it a travel."] },
    home: {
      deac: ["Home court is worth three points. I need a lot more than three to believe in the {O}.", "The crowd doesn't play defense. If it did, half this league would have a banner by now."],
      tone: ["The fans can yell all they want. Ain't none of 'em checkin' in.", "Home court only matter if you good. Otherwise it's just a shorter drive to the L."],
      duke: ["Home, road, don't matter. The ball round everywhere. I checked that too."] },
    diff: {
      deac: ["You know what a big point differential tells me? That you've played some very *bad* teams very *thoroughly*."],
      tone: ["Beatin' bad teams by thirty don't mean you beat a good team by one. Yeah nah."],
      duke: ["That's one of them computer numbers. I don't argue with no computer. I just don't *listen* to it."] },
    def: {
      deac: ["Every defense looks elite until it meets somebody who can actually *shoot*."],
      tone: ["Good defense, better offense. Offense win that argument every time. Unc *was* the argument."],
      duke: ["You can't guard what you can't catch. A fast fella told me that one time. Right 'fore he left."] },
    off: {
      deac: ["Scoring a hundred and fifteen means nothing if you give up a hundred and *sixteen*."],
      tone: ["They score a lot 'cause they *gotta*. Somebody over there forgot the other half of the game."],
      duke: ["Points is nice. But you gotta stop somebody sometime. Even I stopped somebody. Once. He was hurt."] },
    h2h: {
      deac: ["One game. You're building a case on *one game*. I've seen one game say anything you want it to."],
      tone: ["Last time was last time. Coaches got film. Players got pride."],
      duke: ["That was a whole different night! The moon was different! Things change, y'all!"] },
    depth: {
      deac: ["I don't care who your eighth man is. I care who has the ball with a minute left."],
      tone: ["Playoff rotation is seven dudes. All that depth be wavin' towels by the spring."],
      duke: ["Deep teams fun. But somebody gotta be the *guy*. Too many cooks, and Lord knows I love cooks."] },
    size: {
      deac: ["This is not a height contest. If it were, Tone would still be playing."],
      tone: ["Tall is nice. But can he move his feet? 'Cause they gon' drag him out to the three-point line and leave him there."],
      duke: ["Big fellas foul. I done fouled out of a game durin' *warmups* one time."] },
    hot: {
      deac: ["Three games. He's had three good games. I've had three good *lunches* in a row. It doesn't make me a chef."],
      tone: ["Everybody hot till somebody put a hand in they face."],
      duke: ["Hot shooters go cold. Like soup. You turn around and it's just *sad*."] },
    soft: {
      deac: ["I came with numbers. You came with a *hunch*, {to}.", "That's a horoscope, {to}. I asked for analysis."],
      tone: ["Mm. Nah. That ain't it, {to}.", "{to}, that sounded like a reason, but it was just words in a row, bro."],
      duke: ["That ain't no reason, {to}! That's just somethin' you *said*!", "I been wrong a lot, {to}, and that's just what it sound like right before."] },
    tripp: ["{to}, you've confused being *loud* with being *right* again.",
      "That's a very comfortable opinion, {to}. Comfort is how empires fall.",
      "You're describing the past, {to}. I work in the *future*.",
      "I knew you'd say that, {to}. I wrote it on a napkin before the show.",
      "Sure. And the sun 'rises.' That's what they tell you.",
      "{to}, that argument is so safe it should come with a seatbelt."]
  });

  more(TRIPP_META, [
    { n: 'folding chair', t: "The {X} are a *folding chair*. Nobody respects it. Everybody ends up sitting in it." },
    { n: 'screen door', t: "That {Y} defense is a *screen door* on a submarine, {to}. In theory it's a door. In practice everyone is wet." },
    { n: 'grocery cart', t: "{ystar} is a *grocery cart* with one bad wheel. Looks fine in the lot. Then you push it, and it has its own ideas." },
    { n: 'oatmeal', food: 1, t: "The {Y} are *oatmeal*. Reliable. Beige. Nobody has ever stood up and cheered for oatmeal." },
    { n: 'snow globe', t: "The {Y} are a *snow globe*. Very pretty when somebody shakes them. And then everything settles right back where it was." },
    { n: 'tuba', t: "{star} is a *tuba*. You don't build the song around it. But take it out and tell me what's left. I'll wait." },
    { n: 'moth', t: "The {X} are a *moth*, and this game is a porch light. They don't know why they're going to win. They just go." },
    { n: 'meatloaf', food: 1, t: "The {X} are *meatloaf*, {to}. Nobody orders it on purpose. Everybody's glad it showed up." },
    { n: 'parade float', t: "The {Y} are a *parade float*. Big. Slow. Waving. And underneath it, one tired man doing all the driving." },
    { n: 'wet sock', t: "Playing the {X} is a *wet sock*. It won't kill you. But it's all you're going to think about until it's over." },
    { n: 'revolving door', t: "{ystar} on defense is a *revolving door*. Very welcoming. Always in motion. Everybody gets through." },
    { n: 'pancake', food: 1, t: "The {Y} are the first *pancake*. You know the one. Looks like a pancake. Shaped wrong. You throw it out and nobody says anything." },
    { n: 'hammock', t: "The {X} are a *hammock*. You think you're in control. Then you shift your weight once, and you are on the ground." },
    { n: 'weather vane', t: "{star} is a *weather vane*. You people look at where he's pointing. I look at the *wind*." },
    { n: 'karaoke machine', t: "The {Y} are a *karaoke machine*. All the words are right there on the screen, and it still doesn't sound like the song." },
    { n: 'ottoman', t: "The {X} are an *ottoman*, {to}. Is it a chair? Is it a table? You don't know. You trip over it and you *lose*." }
  ]);
  more(TRIPP_ANEC, [
    "I asked a pigeon outside the arena. It walked toward the {X} bus. Pigeons don't have agendas, {to}.",
    "I ran this game four thousand times in my head on the drive over. The {X} won most of them. In one of them I was the coach. We lost that one.",
    "My barber, who has never watched a game, says the {X}. A clean mind, {to}. No *bias*.",
    "I saw the {Y} bus this afternoon. It was *idling*. Winners turn the engine off.",
    "I had the {X} written in my notes this morning before I knew who was playing. I don't control it. I just report it.",
    "The elevator at my hotel stopped on a floor nobody pressed. Nobody got on. The doors just *looked* at me. That's the {X} tonight. You do the math.",
    "I watched forty minutes of the {Y}'s film with the sound off and the screen off. I just *felt* it. They're not ready."
  ]);
  moreIn(VS_TRIPP, {
    stat: {
      deac: ["That is a real number attached to an *unreal* thought.", "You cannot do that with statistics! There are *rules*!"],
      tone: ["He got the numbers right and the basketball wrong. Every time.", "That's the smartest dumb thing I heard all week."],
      duke: ["I'ma just nod like I followed that.", "Somebody check that. Not me. Somebody who check things."] },
    meta: {
      deac: ["I went to school for this. I have a *degree*. And tonight I am debating a *{noun}*.",
        "Somebody in the truck, please, put the word *{noun}* on the screen so the people at home know I'm not making this up."],
      tone: ["Tripp, where you *get* these? Is it a book? Burn the book.", "A {noun}, y'all. He looked right in the camera and said it. That's crazy."],
      duke: ["My granddaddy had him a {noun}. He ain't know nothin' 'bout basketball neither.", "Say it again, slower. …Nope. Still ain't got nothin'."],
      dukeFood: ["Why you gotta say {noun} right before the break? I'm *starvin'*.", "Is there {noun} in the green room? Somebody go look."] },
    anec: {
      deac: ["I make calls. I talk to coaches. I talk to players. He talks to *that*.", "That's not reporting, Tripp. That's a *diary entry*."],
      tone: ["Tripp got sources everywhere except basketball.", "I believe him. That's the sad part. I believe that happened."],
      duke: ["Hey, who am I to judge? I picked a game off a fortune cookie last week.", "That's better'n my reason. I ain't had one."] }
  });

  moreIn(ROAST, {
    'tone>duke': ["Duke's the only Hall of Famer who needs directions to the trophy room. 'Cause he ain't never been.",
      "Duke don't watch film. Duke watches the *snack table*.",
      "They retired Duke's jersey. They had to. Couldn't get the gravy out."],
    'duke>tone': ["Tone, your free throws had families duckin' in the third row.",
      "Tone won four rings and still can't tell me what a pick-and-roll is. He thinks it's a *sandwich*.",
      "Big fella ain't jumped since the nineties. He just stands up real fast."],
    'deac>duke': ["Duke, I have no idea what you just said, and I'm fairly sure that makes two of us.",
      "Duke, somewhere in there was a point. I'm going to go ahead and assume it was mine.",
      "I've covered this league for twenty-two years, Duke, and that was the least helpful sentence I have ever heard."],
    'deac>tone': ["Tone, I respect the jewelry. I do not respect the *take*.",
      "Four championships, Tone, and not one of them was for *broadcasting*.",
      "Tone, you are very large and very wrong, and tonight those are about the same size."],
    'tone>deac': ["Deacon, you gon' pull somethin'. Sit back.",
      "Deacon been mad since the pregame meal. They ran out of the good rolls.",
      "Man hollerin' like the scoreboard can hear him.",
      "Deacon never played, y'all. He just yelled at the TV till somebody gave him a desk."],
    'duke>deac': ["Deacon, you got more opinions than I got ex-wives, and brother, that's a *number*.",
      "Deacon, relax! Ain't nobody takin' your blood pressure but you!",
      "Deacon so serious he irons his *socks*."],
    'tripp>deac': ["Deacon, you've been right all year and learned nothing from it.",
      "That's the establishment talking, Deacon. I can hear the *lanyard*.",
      "You're very good at telling people what already happened, Deacon."],
    'tripp>tone': ["Tone sees the game the way a mountain sees weather. It just sort of happens *near* him.",
      "Four rings, Tone, and you still think analytics is a *cereal*.",
      "Tone, I respect what your body did. I'm talking about *minds* now."],
    'tripp>duke': ["Duke, you and I are the only honest men here. I don't know anything either. I just *commit*.",
      "Duke, that was almost a thought. I'm proud of you.",
      "I'd explain it to you, Duke, but I'd have to draw it, and I left my crayons with Tone."],
    'tone>tripp': ["Tripp built like a coat hanger and talkin' about who's *tough*.",
      "Tripp, the only thing you ever boxed out was a parkin' space.",
      "Tripp never been in a huddle. He thinks it's a kind of *soup*.",
      "I seen Tripp try to high-five somebody once. Took three tries and a apology."],
    'duke>tripp': ["Tripp, you couldn't guard your own *opinion*.",
      "Tripp picks games like I pick horses. By the *name*.",
      "Tripp dribbled a ball once and it filed a complaint.",
      "Tripp, I seen you run to the bathroom at halftime. You got *winded*."],
    'deac>tripp': ["Tripp, I have seen the weather be wrong less often than you.",
      "They pay this man. I want everybody to sit with that. They *pay* him.",
      "Tripp, one day you are going to be right about something, and it is going to be an *accident*."]
  });
  more(REC_JAB, ["{w}-and-{l}, {to}. If I wanted to know who's going to lose tonight, I'd just ask who you like.",
    "{to}, at {w}-and-{l}, you are not a prognosticator. You're a *warning label*.",
    "{w} right, {l} wrong. {to}, you'd get closer picking with your eyes closed. Have you tried it? Try it."]);
  more(RUN_JAB, ["{n} in a row, {to}. {n}. At some point the picks are just a cry for help.",
    "{to} is oh-for-his-last-{n}. Somebody take the pen away from him."]);
  moreIn(REC_BRAG, { deac: ["{w}-and-{l}. I don't guess. I *know*. And the board knows that I know."], tone: ["{w}-and-{l}, top of the desk. Champion on the floor, champion in the chair. Unc still got it."],
    duke: ["I'm in *first*? {w}-and-{l}? Don't nobody tell me how. I'll mess it up."], tripp: ["First place, {w}-and-{l}. They laughed at the method. They're not laughing now. They are. But less."] });
  moreIn(INTRO, {
    deac: ["{A}, {ar}. {H}, {hr}. {city}. I have studied this one, and I am ready to be *right* about it.",
      "Next. The {A} visit the {H}. {ar} against {hr}, and I have thoughts."],
    tone: ["{A} and {H}. {ar}, {hr}. I like this one. This one got some stink on it.", "The {A} goin' into {city}. {hr} for the home team. Let the big fella cook."],
    duke: ["{A} and {H}! I circled this one. Then I lost the paper. But I remember circlin'.", "The {A} at the {H}. I got me a feelin' and a half 'bout this one."],
    tripp: ["The {A}. The {H}. I've been waiting for this game the way other people wait for *holidays*.", "{A} at {H}. Prepare to be uncomfortable."] });
  more(INTRO0, ["{A} at {H}. No records, no film, no excuses. Just opinions. My favorite kind of night.", "The {A} and the {H}. Zero-and-zero. For about two more hours."]);
  moreIn(SIDE, {
    deac: ["I have checked my notes twice, and I'm afraid {ally} is correct. {X}.", "{ally} got there the wrong way, but he got there. {X}."],
    tone: ["{ally} ain't wrong. First time for everything. {X}.", "Put me down next to {ally}. {X}. Don't make it weird."],
    duke: ["{ally} done took my pick! I was gon' say {X}! I was!", "Me and {ally}, same team. {X}. We gon' ride together."],
    tripp: ["{ally} and I have arrived at the {X} from opposite ends of the universe.", "The {X}. Yes, that puts me next to {ally}. I'll shower later."] });
  moreIn(SIDE_TRIPP, {
    deac: ["Tripp agrees with me. I'd like to change my pick. I can't change my pick. I *hate* this."],
    tone: ["Hold on. Me and Tripp? Same side? I feel like I need a lawyer. …{X}."],
    duke: ["I'm with Tripp! Y'all pray for me.", "Tripp and the Duke, together at last! {X}! We can't *both* be wrong. Can we?", "I got the {X} too. Tripp, scoot over. Not that close.",
      "Me and Tripp on the same side. My mama warned me 'bout days like this. {X}.", "{X}! Same as Tripp! I ain't copy! I was *already* wrong on my own!"] });
  moreIn(SIDE_TRIPP, { deac: ["The {X}. Which means I agree with Tripp. I want it noted that I got here *first* and *differently*.", "Tripp has the {X}. I have the {X}. One of us used evidence."],
    tone: ["{X}. And yeah, I see who else got 'em. Don't look at me like that.", "I'm on Tripp side tonight. Don't nobody tell my old teammates."] });
  moreIn(UNAN, {
    duke: ["All four of us? The {X}? Either we finally done got smart or somethin' *awful* 'bout to happen."],
    tone: ["Everybody got the {X}. Y'all know what that mean. {Xcity}, I apologize in advance."],
    deac: ["Four votes for the {X}. No debate. I don't know what to do with my hands."],
    tripp: ["Everyone agrees on the {X}. I feel *unclean*."] });
  more(FLIP, ["I've listened carefully to all three of you, and you've convinced me. Of the opposite. The {Y}.",
    "Nobody wants the {Y}? Not one of you? Then they're mine. I'll keep them warm."]);
  moreIn(FLIP_RX, { deac: ["That is not a pick! That is a *tantrum*!", "You had the {X} in the hallway! I *heard* you!"],
    tone: ["Tripp just want his own row on the board.", "He ain't even mad at the {X}. He just can't stand company."],
    duke: ["Aw, come on, we was all gettin' along!", "Is that allowed? Somebody check the rules. Do we got rules?"] });
  moreIn(LOCK, {
    deac: ["That's the board. Take a picture of it. I intend to refer to it later.", "Picks are in. They are *final*. Nobody gets to say 'I was leaning that way.'",
      "On the board. In ink. With names next to it.", "Lock it. Somebody's waking up tomorrow with a problem."],
    tone: ["Board it. Loser buy dinner. And unc eat a lot.", "That's the picks. Don't nobody touch 'em.", "Aight, that's on the board. Y'all sure? Y'all don't look sure.", "Lock it up. I'm already laughin' and I don't even know at who yet."],
    duke: ["That's my pick and I'm standin' by it! Sittin' by it. I'm sittin'.", "Board! Put the Duke's name up there nice and big!", "Lock it in! No take-backs! Unless I'm wrong.", "On the board, baby! I feel good! I always feel good. That's the problem."],
    tripp: ["On the board. You're all looking at a *prophecy*.", "Lock it in. I've never been more certain. That's what worries the rest of you.", "Up it goes. One of those names is going to age *beautifully*.", "Put it on the board. Then put the board in a *museum*."] });
  moreIn(CUT_A, { deac: ["Listen to me very carefully, because I'm only going to—", "The fundamental problem with that entire line of—"],
    tripp: ["If you study the game the way I've studied the—", "What nobody has the courage to say about the—"],
    tone: ["Look. I'm a simple man. All I know is—", "Back when I had the big contract, we—"], duke: ["Here's the thing 'bout that. My uncle used to say—", "Okay, so picture this. It's 1989, and I'm—"] });
  moreIn(CUT_B, { deac: ["Absolutely not. I'm reclaiming my time.", "No. I've heard enough to know I disagree."], tripp: ["Mm. No. Sorry. No.", "I'm going to save you from yourself here."],
    tone: ["Yeah nah, we ain't got time for the whole sermon.", "Hold up, hold up, hold up."], duke: ["Nope! Nope! My turn!", "He doin' the long version! Somebody stop him!"] });
  moreIn(CUT_C, { deac: ["I will sit here in *silence* until I am allowed to finish. …I can't sit in silence. Let me finish!", "Do not interrupt me on my own show!"],
    tripp: ["They interrupted Galileo too.", "Noted. That's going in the *book*."],
    tone: ["I ain't done chewin' on that thought.", "Four rings buy you a whole sentence. Look it up."], duke: ["I had a good one too! Now it's gone! It's just *gone*!", "Y'all do this at supper too!"] });
  more(BET_ASK, ["I'm tired of talkin', {to}. Cone. Yes or no.", "{to}, if you believe it that much, you'll wear a traffic cone for it."]);
  moreIn(BET_YES, { deac: ["Fine. I've never lost a bet at this desk, and I'm not starting with *you*.", "You're on. Have it pressed."],
    tripp: ["Deal. Start measuring your head.", "Yes. Happily. Orange is not your color, by the way."],
    tone: ["Oh, we bettin'? Say less.", "Bet. And you ain't gettin' a small one neither."], duke: ["You on! I been wantin' to see you in that thing!", "Bet! Wait, which team I take? …Bet!"] });

  // ---- you
  moreIn(YOU_UP, {
    deac: ["{mppg} a game, and I've stopped looking for the catch. There isn't one. {me} is that good.",
      "I grade hard. Ask anyone. {me} is passing, and almost nobody passes."],
    tone: ["That young fella play the right way. Hard. A little mean. Unc like a little mean.",
      "{me} gettin' {mppgR} a night and makin' it look like a shootaround."],
    duke: ["I been on the {mefirst} train since the station! I got the ticket stub!",
      "{mefirst} got that thing. You can't coach that thing. I ain't have that thing. I had a different thing."],
    tripp: ["I don't want to say {me} is the best {pos} I've ever seen. So I'll let the silence say it.",
      "Everything I said about {me} is coming true, including the things I haven't said yet."] });
  moreIn(YOU_DOWN, {
    deac: ["{me} is a nice story. I don't cover stories. I cover *results*, and I'm still waiting on some.",
      "I'll believe in {me} when he does it against a team that's actually *trying* to stop him."],
    tone: ["He aight. But I ain't seen him take over a game yet. A real take-over.",
      "{mppgR} a night is cute. Let me see it in a game where everybody elbows out.",
      "Kid got talent. Talent the *free* part, nephew. I'm waitin' on the rest."],
    duke: ["I want to like {mefirst}. I do. He just ain't gave me a reason to holler yet.",
      "{mefirst} okay. I had a teammate like him. Can't remember his name. That's my point.",
      "I ain't seen it yet. And I been lookin'. I even done put my glasses on."],
    tripp: ["The {me} conversation is a *cult*, and I'm the only one not drinking the punch.",
      "I've seen {me}. I've seen a *lot* of {me}. Wake me when it's somebody else."] });
  moreIn(YOU_LAST_GOOD, { deac: ["{lpts} points against the {lopp}, on {lfg}. I watched every possession. He *earned* it.", "The last time we saw him: {lpts} on {lfg}. Do that again and we'll have a different conversation."],
    tone: ["Kid went for {lpts} last game. On {lfg}. The {lopp} still lookin' for him.", "{lpts} on the {lopp}. That's a full plate with sides."],
    duke: ["{lpts} last game! That's a lot! I'd have to play two games for that. Three.", "He gave the {lopp} {lpts}! They ain't want it! He gave it to 'em anyhow!"],
    tripp: ["{lpts} last game. Notice how nobody's asking *why*. I'm asking why.", "Yes, {lpts}. On {lfg}. One game. I've had one good haircut. It doesn't make me a model."] });
  moreIn(YOU_LAST_BAD, { deac: ["{lfg} last game. {lpts} points. That is not a line. That is a *typo*.", "I watched the last one. {lpts} points on {lfg}. I'd like to see the real {me} tonight."],
    tone: ["{lfg} last time out. We all been there. Unc was there at the free-throw line for nineteen years.", "{lpts} last game. Forget it. Short memory. Like Duke, but on purpose."],
    duke: ["{lfg}?! Was the rim closed? Did somebody lock it?", "{lpts} points. Hey. I done had nights like that. Whole *months* like that."],
    tripp: ["{lpts} on {lfg}. The mask slipped. I saw what's under it. It's a role player.", "{lfg}. I'm not saying I told you so. I'm saying it's *recorded* that I told you so."] });
  more(YOU_TIRED, ["I'm hearing {me} hasn't had a day off in a while. Tired legs don't lie. Watch the jump shot tonight.", "A note on {me}: he's been logging heavy minutes, and it's starting to show. Fatigue is undefeated."]);
  more(YOU_TIRED_RX, ["Rest? In my day, rest was the *bus*.", "Tell him to eat somethin'. That fixes most of it."]);
  more(YOU_NICK, ["I'm hearing the fans call him '{nick}' now. The league doesn't hand those out. Somebody had to *earn* that.", "'{nick}.' That's what they're calling {me}. I'll allow it. For now."]);
  more(YOU_NICK_RX, ["My nickname was 'Sub.' As in, 'get the sub.' Wait. That ain't a nickname.", "Tripp gave *himself* a nickname in college. It didn't take."]);

  // ---- the matchup
  more(MU_INTRO_SAME, ["Circle this. {p1} and {p2}, both {posP}, both stars, and nowhere to hide from each other.", "The matchup inside {G}: {p1} against {p2}. They'll be wearing each other all night."]);
  more(MU_INTRO_DIFF, ["{G}: {p1} on one bench, {p2} on the other. That's the price of admission right there.", "Star power. {p1} and {p2}, same game, same night."]);
  more(MU_INTRO_ME, ["Now the part I've been waiting on. {p1} gets {p2}. {p2line} No help. No hiding.", "{p1} versus {p2} tonight. {p2line} That's a *test*, and I want to see the grade."]);
  moreIn(MU_PICK, {
    deac: ["{p}. {line} I've seen him win this exact matchup before, and nothing about tonight changes it.", "It's {p}. {line} The other man is very good. *Very good* loses to great.", "{p}, and I'll say it plainly: he's the better player. {line}"],
    tone: ["{p}. He stronger, he meaner, and he been here before.", "Gimme {p}. Somebody gettin' put in the *spin cycle* tonight, and it ain't him.", "{p}. All day. I seen that look. Unc used to *have* that look."],
    duke: ["I'll take {dp}! He just look like he want it more! Look at his eyebrows!", "{dp}. Don't ask me to explain it. I'll just get us both confused.", "{dp}! That's my fella! I got his card around here somewhere."],
    tripp: ["{p}. The other one is a *product*. {p} is an *idea*.", "I'm taking {p}, and I've already written the apology you'll all be reading to me.", "{p}. I watched him tie his shoes once. Very deliberate. That's a winner."] });
  more(KIDS, ["Kids' menu! {loser} gettin' the grilled cheese and a *balloon*!", "You already know. *Kids' menu.* {loser} eatin' with the plastic fork tonight."]);
  moreIn(KIDS_RX, { duke: ["I *like* the kids' menu! They give you a toy!", "One of these days he gon' say it and a waitress gon' show up."], deac: ["I have asked the producers to stop him. They *encourage* it.", "The kids' menu. Again. I'm so tired."] });

  // ---- the pregame show
  more(OPEN, ["Good evening. No small talk. {Topic}. We *know* what this is.",
    "Fellas, we can do this the easy way or the loud way. {Topic}. I choose loud.",
    "You know it. I know it. The man who parks my car knows it. Tonight is about {topic}.",
    "I've got one item on my sheet tonight. {Topic}. Underlined. *Twice.*",
    "This is *Dynamite*, I'm Deacon Shaw, and if you're not here for {topic}, I can't help you."]);
  more(OPEN_EARLY, ["Hold on— hold on. Is this thing on? Because {topic}. I can't sit on it another second—",
    "Wait, wait, wait— before he does his whole 'good evening' thing— {topic}. I *have* to start—",
    "No no no, don't cue the music— {topic}. I've got something and it's going to upset everyone—",
    "We all know it's {topic}. Why are we pretending we need an intro? I'll go first—"]);
  moreIn(OPEN_EARLY_RX, { deac: ["Sir! *Sir!* There is an *order* to things!", "I haven't even said 'good evening'! That's *my* line!"],
    tone: ["Camera man still walkin' over here. Look at him. He tired.", "He been like this since the makeup chair, bro."],
    duke: ["We done started? Ain't nobody told me we started!", "Tripp, I ain't even finished my sandwich!"] });
  more(OPEN_PO, ["This is it. {Label}. {Topic}. {stakes} And I have a strong opinion about how it goes.",
    "Playoff night on *Dynamite*. {Label}. {Topic}. {stakes} Everything we've argued about all year gets settled on a floor."]);
  more(CONE_OPEN, ["Good evening. Before anything else, a word about {who}'s *headwear*.", "Somebody zoom in on {who}. Tighter. *There* it is."]);
  more(CONE_WHY, ["Took the {l}. The {t} won. And now he's a *road hazard*.", "For the record: he had the {l}. That's how you end up dressed like a detour."]);
  moreIn(CONE_SELF, { deac: ["I gave my word. This is what my word looks like. Let's do the show.", "If anyone clips this, I will find you."],
    tone: ["It don't even fit. It's just sittin' up there like a party hat on a bear. That's crazy.", "Y'all enjoy it. I'm takin' it off the *second* we done."],
    duke: ["Do it look good? It feel like it look good.", "I'm fixin' to keep it. Use it out in the driveway."],
    tripp: ["Orange is the color of *visionaries*. And construction.", "I lost a bet. I did not lose the *argument*."] });
  more(TO_GOTW, ["That's ours. Now the one the whole league is watching.", "Meanwhile, down the hall, there's a game with real weight on it.", "Now put that aside. The marquee tonight is somewhere else."]);
  more(TO_MINE, ["Now to the {my}, because I know that's why half of you are here.", "And yes, we're getting to the {my}. I haven't forgotten. I never forget.", "Which leaves the {my} and the {opp}. Don't touch that dial.", "Moving on. {my}, {opp}. This is the one with *feelings* attached."]);
  moreIn(SIGN_PRE, {
    deac: ["That's our show. Somebody at this desk is wrong, and by tonight we'll know who. Enjoy the game.", "We've said what we said. It's on the board. Go watch.", "I'm Deacon Shaw. The picks are in. I'll see you on the other side of it.", "That's the pregame. The basketball will now tell us who was lying."],
    duke: ["That's it! Go on and get your snacks! I'm gettin' mine!", "Enjoy the game, y'all! I know I will. I got good seats. This one right here.", "We'll be back after! If I was right, I'ma be loud. If I was wrong, I'ma be eatin'."],
    tone: ["Aight, that's us. Go watch some hoop.", "See y'all after. Somebody tell the cone to warm up.", "That's the show. Unc out. …I'm still sittin' here. But *out*."],
    tripp: ["Screenshot the board. You'll want proof you were here.", "Enjoy the game. Watch it the way I would. *Differently.*", "We'll reconvene when I've been vindicated."] });
  moreIn(QUICK, { ask: ["Lightning round. {A1} at {H1}, {A2} at {H2}. Winners only. No essays. Tone.", "Before we go, two more: {A1}–{H1} and {A2}–{H2}. Quick. And I mean it this time.",
      "Rapid fire. {A1} at {H1}. {A2} at {H2}. Names, not speeches."],
    tone: ["{P1}. {P2}. Easy money.", "Gimme {P1} and gimme {P2}. I'm hungry, let's go.", "{P1}, {P2}. Ain't even blink."],
    duke: ["{P1}! And… hold on now… {P2}! Got it!", "Uh. {P1}. And the other one. {P2}! That one there.", "{P1} and {P2}. I flipped a coin for one of 'em. I ain't gon' say which."],
    tripp: ["{P1}, obviously. {P2}, less obviously. Both correct.", "{P1}. {P2}. And no, I won't explain.", "{P1} and {P2}. The second one is going to make people *angry*."],
    deac: ["{P1}. {P2}. Next question.", "{P1} in a walk. {P2} in a fight. Board.", "{P1} and {P2}. I'd give you the reasons, but I set the rules."] });

  // ---- the postgame show
  moreIn(POST_OPEN, {
    right: { deac: ["Final from {city}: {W} {ws}, {L} {ls}. I'd like to thank everyone who doubted me. You make this *fun*.", "{W} {ws}, {L} {ls}. I'm not going to say I told you so. I'm going to *play the tape* of me telling you so.", "Welcome back. {W} by {mW}. Exactly as described. By me."],
      tone: ["{W} {ws}, {L} {ls}! Unc had it! Somebody ring the bell!", "That's a final. {W} by {mW}. I called that from the *couch*.", "{W} win, {ws} to {ls}. Y'all see that? That's what experience look like, nephew."],
      duke: ["{W}! {ws} to {ls}! I picked me a winner! Mark the calendar!", "Final! {W} by {mW}! The Duke don't miss! Well, he miss a lot. But not *tonight*!", "{W} {ws}, {L} {ls}! I knew it! I knew it and I said it and it done *happened*!"],
      tripp: ["{W} {ws}, {L} {ls}. I'll give the room a moment to adjust to the feeling of me being right.", "Good evening to everyone who believed. {W}, {ws} to {ls}. To the rest of you: *hello*.", "{ws} to {ls}, {W}. They said it was a bizarre pick. It was a bizarre *game*. I match the game."] },
    wrong: { deac: ["It's final. {W} {ws}, {L} {ls}. I have been informed that I picked the {L}. I'm aware.", "{W} {ws}, {L} {ls}. I said what I said, and what I said was *wrong*. Moving on. Quickly.", "Good evening. {W} by {mW}. That is not what I told you would happen. Let's find out why."] },
    ot: ["We needed *overtime*. {W} {ws}, {L} {ls}. Forty-eight minutes wasn't enough to prove me right, apparently.", "Extra time in {city}, and when it finally ended: {W} {ws}, {L} {ls}. I aged a year."],
    blow: ["{W} {ws}, {L} {ls}. {mW} points. They could have stopped that one at halftime and sent everybody to dinner.", "Final: {W} by *{mW}*. That wasn't a contest. That was a *demonstration*."] });
  moreIn(GLOAT, {
    deac: ["{to}, I'd like you to look at that board, and then I'd like you to look at *me*.", "I don't gloat, {to}. I *document*. And the document says I had the {W} and you had the {L}.", "{to}. The {L}. *Really.* Walk me through it. Slowly. I've got all night."],
    tone: ["{to}, you had the {L}. Out loud. On TV. With your whole chest.", "How them {L} taste, {to}? A little dry?", "{to} picked the {L}. I picked the {W}. One of us eatin' good tonight, and it ain't him."],
    duke: ["{to}! You had the {L}! I had the {W}! I'm smarter than {to}! Somebody write that down 'fore it change!", "Who had the {W}? This fella right here! Who had the {L}? I ain't sayin'. It was {to}.", "{to}, I don't get to do this much, so let me enjoy it. *Ha!*"],
    tripp: ["{to}, you had every statistic and I had the {W}. Curious.", "The {W}. As I said. {to}, I accept apologies in writing or in person.", "I'd explain to {to} how I knew, but then he'd have it too, and that's not fair to me."] });
  moreIn(EXCUSE, {
    deac: ["My *process* was right. I'm standing by the process.", "I'd make that pick again tomorrow. And the day after. The {L} *owe* me.", "One game. I'm allowed one. Check the season board before you say another word.", "I don't want to hear it. I have eyes. I was there."],
    tone: ["I was wrong. So what. I been wrong in front of twenty thousand people. This nothin'.", "Hey. I took a L. I don't hide from it. I just don't *talk* about it.", "The {L} did me dirty. I vouched for 'em, bro.", "Y'all act like I'm the only one who ever missed. Unc missed nine hundred free throws in one *year*."],
    duke: ["I had the {L}? You sure? That don't sound like me.", "My pick was right in my heart. That's where it count.", "Okay, I done missed it! Y'all ain't gotta show it on the big screen!", "The {L} owe me a phone call. And some lunch."],
    tripp: ["If you look at it correctly, I was right. You're all looking at it *incorrectly*.", "The scoreboard is one opinion.", "I refuse to be judged by *outcomes*.", "I picked the {L} to win a game that hasn't finished happening yet. Philosophically.",
      "That wasn't a miss. That was a *decoy*.", "I was right about the first eleven minutes. Nobody talks about the first eleven minutes."] });
  more(EXCUSE_STAR, ["{star} goes {fg} and that's *my* fault? Put the cone on *him*.", "I picked a team whose best player was going to show up. {star} shot {fg}. He didn't show up."]);
  more(SWEEP, ["Everybody had the {W}. Everybody was right. This is the most boring board in the history of the show.", "Four out of four on the {W}. Enjoy it. I give it one game."]);
  more(OFOR, ["Zero. Out of four. On the {W}. I want every one of us to think about what we do for a living.", "The {W} won, and this entire desk had the {L}. Four experts. A *houseplant* would have gone one-for-one."]);
  moreIn(STORY, {
    blow: { deac: ["It was a {m}-point game. I stopped taking notes in the third quarter. There was nothing left to *note*."], tone: ["They won by {m}. Folks was beatin' traffic at halftime.", "{m} points! That's a whuppin' with *leftovers*."], duke: ["By {m}! They oughta have to give some of them points back!"] },
    close: { deac: ["{m} points. A game like that gets decided by whoever blinks, and the {L} *blinked*.", "It was {m} points at the end. You can live with losing like that. For about a day."], tone: ["{m}-point game. Ooh. That's a bad bus ride for somebody.", "It came down to {m}. I was sweatin' and I wasn't even playin'."], duke: ["{m}! It was {m}! I couldn't watch! I watched through my fingers!"] },
    reb: { deac: ["Rebounds: {W} {a}, {L} {b}. Every miss was a second chance for one team and a *funeral* for the other."], tone: ["{a} boards to {b}. The {W} wanted the ball. The {L} wanted to go home."], duke: ["{a} to {b} on the glass! Them {W} was *hungry*! I know hungry!"] },
    tov: { deac: ["{a} turnovers for the {L}. You don't lose a game with {a} turnovers. You *donate* it."], tone: ["{a} turnovers. The {L} was handin' it out like flyers."], duke: ["{a} turnovers! I ain't even done that, and I once dribbled off my own *foot* twice in a row."] },
    three: { deac: ["{a} threes for the {W}, {b} for the {L}. That's a {d}-point head start before you've guarded anybody."], tone: ["The {W} hit {a} threes. Rainin' in there. The {L} hit {b}. Light drizzle."], duke: ["{a} threes! I ain't make {a} threes my whole *career*! We ain't shoot 'em! Coach would've yanked me!"] },
    fg: { deac: ["{a} percent shooting against {b} percent. I could draw you a diagram, but that's the diagram."], tone: ["The {W} shot {a} percent. The {L} shot {b}. One team had the good basket."], duke: ["{b} percent! The {L} couldn't hit water if they fell out a boat!"] },
    bench: { deac: ["Bench scoring: {a} to {b}. The stars cancelled out. The game got decided by men whose names you had to look up."], tone: ["Their bench got {a}. The other bench got {b}. Somebody's backups came to *work*."], duke: ["{a} to {b} off the bench! Shout out to the bench! I see y'all! I *was* y'all!"] },
    star: { deac: ["{name} finished with {pts}, {reb} and {ast}. I told you he was the best player on the floor. He agreed.", "The headline is {name}. {pts} points. He decided that game, and he decided it *early*."], tone: ["{name}. {pts}. That man had the whole menu tonight.", "{pts} for {name}. Somebody put some *gravy* on that!"], duke: ["{pts} for {dname}! Lord have mercy! He was hittin' from the *lobby*!", "{dname} got {pts}! Give that man a sandwich and a day off!"] },
    lostBig: { deac: ["{pts} points from {name}, in a *loss*. I have seen this movie. It ends with a trade request."], tone: ["{name} dropped {pts} and still lost. That's carryin' the groceries *and* the car."], duke: ["{dname} had {pts}! And lost! I'd be so mad I'd walk home!"] }
  });
  moreIn(YOU_POST, {
    great: { deac: ["{pts} points for {mefull}. {fg} shooting. I came in with questions. He answered every one of them, *loudly*.", "I want to be precise. {pts}, {reb} and {ast}. That is as good as it gets at that position on that night."],
      tone: ["{pts}! The young fella ate *everything*! Left the bones!", "Kid gave 'em {pts} and looked bored doin' it. I love that, I'm bein' real."],
      duke: ["{pts}! Did y'all see it? I stood up! I don't stand up for nothin'!", "{mefirst} done went off! {pts}! I'm buyin' his jersey! Do they make it in my size?"],
      trippUp: ["{pts}. I'd like to remind the desk who was first. Not second. *First.*", "{pts} points, and I felt every one of them coming. It's a gift. It's also a burden."],
      trippDown: ["{pts}. Good. Now do it eleven more times and I'll look up from my notes.", "I saw {pts} points. I did not see *greatness*. Those are different."] },
    good: { deac: ["{pts} on {fg} for {me}. I have no complaints. Write that down, it doesn't happen often.", "{me} gave them {pts}. Clean. Efficient. A professional night's work."],
      tone: ["{pts}. Solid. Did his job and ain't make it weird.", "Kid had {pts}. That's a good plate. Not the whole buffet. A good plate."],
      duke: ["{pts} for {mefirst}! Nice! I like nice!", "{mefirst} had {pts}. That's a good night's work. He gon' sleep good."],
      trippUp: ["{pts}. He's pacing himself. Great ones *ration*.", "{pts} tonight. And he did it without anyone noticing, which is how I know it's elite."],
      trippDown: ["{pts}. Fine. Parades have been thrown for less, and that's my *problem* with parades.", "{pts} points. I've seen it. I've seen it from forty other guys."] },
    meh: { deac: ["{pts} on {fg}. That's a night you survive. It is not a night you *remember*.", "{me}: {pts} points. He was on the floor. That's about all I can tell you."],
      tone: ["{pts}. He was out there. I'll say that. He was *out there*.", "{pts} on {fg}. Lukewarm. Like hotel eggs."],
      duke: ["{mefirst} got {pts}. I done had {pts}. It's fine! It's a fine number!", "{pts}. Not his best. Not his worst. Kinda his *Tuesday*."],
      trippUp: ["{pts}, and the box score will never show the *fear* he put in them.", "A quiet {pts}. He's hiding the good stuff for later. Smart."],
      trippDown: ["{pts} on {fg}. This is who he is. I keep saying it. It keeps being true.", "{pts}. I rest my case, and my case is getting very well rested."] },
    bad: { deac: ["{fg} from the field. {pts} points. I'm not going to yell. I'm going to *stare*.", "{me} had {pts} on {fg}, and I'd be lying if I said I saw one good decision."],
      tone: ["{fg}. Whew. That's a rough night at the office. Go home, eat somethin', sleep. Unc been there.", "{pts} on {fg}. He was throwin' up bricks you could build a *house* with."],
      duke: ["{fg}! Bless his heart. I was cheerin' for him and it ain't help none.", "{pts} points. Hey, {mefirst}, call me. I know how that feel. I got a whole speech."],
      trippUp: ["{fg}. Every genius has a night the world doesn't understand.", "I'm not worried. {fg} is what *confidence* looks like when it misses."],
      trippDown: ["{fg}. {pts} points. I'd like the tape from every show where you all laughed at me.", "{pts} on {fg}. I said this would happen. I said it in the *summer*."] },
    sat: { deac: ["{me} sat this one out. I understand rest. I don't have to *like* it."], duke: ["He ain't play? I was wonderin' why I couldn't find him!"], tone: ["Kid took the night off. Smart. Unc took a whole *season* off once. Nobody noticed."] } });
  moreIn(AROUND, { upset: ["Now explain this to me. {W} {ws}, {L} {ls}. The {L} came in {lr}. The {W} came in {wr}.", "The shocker tonight: the {W}, at {wr}, beat the {L}, at {lr}. {s}."],
    upsetRx: { tone: ["Somebody ain't respect they opponent. That'll do it every time.", "The {L} looked at the schedule and saw a night off. The {W} saw a *game*."],
      duke: ["That's why I love this league! Anything can happen! It usually don't. But it *can*!", "The {W}! I ain't thought 'bout the {W} all year! Good for them!"],
      tripp: ["I'm not surprised. I'm never surprised. Surprise is for people who don't pay attention.", "Everyone's shocked. I'm not shocked. I just didn't *mention* it.", "The {W}. Yes. That fits a theory I've been working on."] },
    big: ["Elsewhere, {name} put {pts} on the {opp}. *{pts}.*", "And the performance of the night belongs to {name}: {pts} points against the {opp}."],
    bigRx: { tone: ["{pts}! He ordered the whole left side of the menu!", "{pts} points. The {opp} gon' see him in they sleep."],
      duke: ["{pts}! Shoot, I ain't score {pts} the whole month of March one year!", "{pts} on the {opp}! Did they know he was allowed to shoot?"],
      tripp: ["{pts}. Against the {opp}. Call me when it's against somebody.", "{pts} points. And yet somehow, I remain unconvinced.", "He scored {pts}. I've seen men score {pts} and never be heard from again."] },
    rout: ["The {W} beat the {L} by {m}. I'd show you the highlights, but they'd all be the same play.", "And a {m}-point win for the {W} over the {L}. *{m}.* Somebody over there is getting yelled at right now."] });
  moreIn(CONE_LOSE, { ask: ["{loser}. We had a deal. It's orange. It's pointy. It's *yours*.", "I believe somebody at this desk owes the people a cone. {loser}?"],
    deac: ["I know. I *know*. Don't look at me.", "Bring it. I've worn worse. No, I haven't."], tone: ["Man. Go 'head and get it. And don't nobody take pictures.", "I lost. I'll wear it. I'm still bigger than all y'all."],
    duke: ["Aw, man! …Is it comfortable, at least?", "I'll wear it! I'll wear it proud! What'd I lose again?"], tripp: ["A deal is a deal. I'll wear it like a *crown*.", "Fine. But I want it understood that I was right in spirit."] });
  moreIn(BOARD, { lead: ["On the season: {lead} in first at {lw}-and-{ll}. {lastN} bringing up the rear at {bw}-and-{bl}.", "The board doesn't lie. {lead}, {lw}-and-{ll}, first. {lastN}, {bw}-and-{bl}, *last*.",
      "Desk standings. First: {lead}, {lw}-and-{ll}. Last, and I say this with love: {lastN}, {bw}-and-{bl}."],
    last: { deac: ["I'm last. I see it. I'd like the board taken down for *maintenance*.", "This is temporary. I want that on the record. *Temporary.*"],
      tone: ["Last? Me? Nah. Somebody countin' wrong. Count again.", "I'm in last, but I got four rings, so who really in last?"],
      duke: ["I'm in last! But it's a *close* last!", "Somebody gotta be last. I'm takin' one for the team.", "Last place! Still on TV, though! Hey, Mama!", "The board upside down. From over here I'm in first."],
      tripp: ["Standings measure *agreement with reality*. I've never claimed to agree with reality.", "I'm last now. So was everyone who was ever ahead of their time.", "Last place gives me the best view of everyone else being lucky.",
        "The board is a popularity contest and the games are the voters.", "I'm not last. I'm *leading from behind*.", "Ask me again at the end of the year. Don't, actually."] } });
  more(NEXT, ["That puts the {my} at {myrec}, {o} in the league. The {opp} are up next, and we'll be here.", "Next for the {my}: the {opp}. {rec}. I already have a take. You'll hear it.", "The {my} move to {myrec}. The {opp} are next on the list. Bring snacks. Duke will."]);
  moreIn(SIGN_POST, { deac: ["That's the Fallout. The board is updated. I'm Deacon Shaw. Good night.", "We said it before the game. We owned it after. That's the show.", "Good night. And to everyone who had it right: you're welcome for the example."],
    tone: ["That's the show. Go to bed. Not you, Duke, you owe me dinner.", "Aight. Good night, y'all. Winners sleep good. Unc gon' sleep *great*.", "We done. Somebody help Duke find his car."],
    duke: ["Good night! I love y'all! Not you, Tripp. Well. A little bit you.", "That's it! Somebody cut the lights off, I can't never find the switch!", "See y'all next time! I'ma be right more. I can feel it!"],
    tripp: ["Good night. I'll be re-watching this one. For the parts where I'm right.", "We'll do it again next game. I'll bring something new. I always do.", "Good night to everyone except the standings."] });
  // ------------------------------------------------------------------ v21c: what kind of game you had
  // (Shine: "it should be based off a stat he excelled in", "all around was a presence on the court", or a presence
  // on one end, with explanations). The debrief reads your whole line, defence included, picks the story of your
  // night, and the stat card shows the numbers that tell it.
  function nPl(n, w, ws) { return n + ' ' + (n === 1 ? w : (ws || w + 's')); }
  function andL(a) { return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function cap1(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function meGame(ln) {
    var pts = ln.pts || 0, reb = ln.reb || 0, ast = ln.ast || 0, stl = ln.stl || 0, blk = ln.blk || 0, fgm = ln.fgm || 0, fga = ln.fga || 0;
    var stops = ln.dstop || 0, dfga = ln.dfga || 0, dfgm = ln.dfgm || 0, beat = ln.dbeat || 0, forced = Math.max(0, dfga - dfgm);
    var defS = 2 * stl + 2 * blk + stops + 0.8 * forced - 0.5 * dfgm - 0.6 * beat;
    var defGood = defS >= 5 && (stl + blk >= 2 || stops >= 2 || forced >= 3), offGood = pts >= 14 || ast >= 6 || (pts >= 10 && ast >= 4);
    var big = [pts >= 10, reb >= 6, ast >= 5, stl + blk >= 3].filter(Boolean).length;
    var held = dfga >= 3 ? dfgm + '-for-' + dfga : '';
    // the defence, in words
    var dl = [];
    if (stops) dl.push(nPl(stops, 'stop'));
    if (stl) dl.push(nPl(stl, 'steal'));
    if (blk) dl.push(nPl(blk, 'block'));
    if (held) dl.push('his man went ' + held);
    else if (forced) dl.push(nPl(forced, 'miss', 'misses') + ' forced');
    // the one defensive number worth shouting about
    var dtop = held && dfgm / dfga <= 0.34 ? 'held his man to ' + held : stl + blk >= 3 ? nPl(stl, 'steal') + ' and ' + nPl(blk, 'block') : stops >= 3 ? nPl(stops, 'stop') : stl >= 2 ? nPl(stl, 'steal') : blk >= 2 ? nPl(blk, 'block') : stops ? nPl(stops, 'stop') : held ? 'held his man to ' + held : nPl(stl + blk, 'steal or block', 'steals and blocks');
    // everything, in words
    var al = [];
    if (pts) al.push(nPl(pts, 'point'));
    if (reb) al.push(nPl(reb, 'rebound'));
    if (ast) al.push(nPl(ast, 'assist'));
    if (stl + blk) al.push(stl && blk ? nPl(stl, 'steal') + ', ' + nPl(blk, 'block') : stl ? nPl(stl, 'steal') : nPl(blk, 'block'));
    if (stops >= 2) al.push(nPl(stops, 'stop'));
    var k = pts >= 22 ? 'score'
      : (offGood && defGood) || big >= 3 ? 'all'
      : defGood ? 'def'
      : pts >= 10 && ast >= 5 ? 'off'
      : ast >= 7 ? 'dish'
      : reb >= 9 ? 'glass'
      : pts >= 10 ? 'score' : 'quiet';
    var C = { PTS: ['PTS', pts], REB: ['REB', reb], AST: ['AST', ast], FG: ['FG', fgm + '/' + fga], STL: ['STL', stl], BLK: ['BLK', blk], STOPS: ['STOPS', stops], OPP: ['OPP FG', dfgm + '/' + dfga] };
    var defCells = []; if (stops) defCells.push(C.STOPS); if (stl) defCells.push(C.STL); if (blk) defCells.push(C.BLK); if (dfga >= 3) defCells.push(C.OPP);
    var cells = k === 'def' ? defCells.concat([C.REB, C.PTS, C.AST]).slice(0, 4)
      : k === 'all' ? [C.PTS, C.REB, C.AST].concat(defCells.length ? [defCells[0]] : [C.FG])
      : k === 'glass' ? [C.REB, C.PTS, C.AST, C.FG]
      : k === 'dish' || k === 'off' ? [C.AST, C.PTS, C.REB, C.FG]
      : k === 'quiet' ? [C.PTS, C.REB, C.AST].concat(defCells.length ? [defCells[0]] : [C.FG])
      : [C.PTS, C.REB, C.AST, C.FG];
    return { k: k, cells: cells, v: { stl: stl, blk: blk, stops: stops, forced: forced, held: held, defl: cap1(andL(dl)), defl_: andL(dl), dtop: dtop, Dtop: cap1(dtop), alll: cap1(andL(al)), alll_: andL(al) } };
  }
  // the lines for a good night (great or good grade) whose story is not just the points
  var YOU_HL = {
    all: {
      deac: ["{mefull} was a presence on the court tonight. {alll}. He touched every part of that game, and every part of it was better for it.",
        "Look at the whole line, not just the top of it. {alll}. That's a complete basketball player doing complete basketball things.",
        "I want people to understand what they watched. {alll}. Scoring, glass, the ball, the other end. There was no part of that floor he didn't own."],
      tone: ["Kid was everywhere. I looked up, he was there. I looked down, he was there. I checked under my *chair*.",
        "That's an all-you-can-eat line. He went back for seconds on *everything*."],
      duke: ["He done did all of it! The scorin', the reboundin', the... the other ones!",
        "{mefirst} was a presence! On the court! A *presence*! I don't know how else to say it, so I'ma say it again!"],
      trippUp: ["Versatility is just greatness wearing a disguise.", "I said in October he'd do everything. People thought I meant *chores*. I meant this."],
      trippDown: ["Jack of all trades. You know the rest of that saying. Master of *none*.", "A little of everything is also a lot of nothing in particular."] },
    off: {
      deac: ["Offensively, {mefull} was a presence. {pts} points, {ast} assists. When he didn't score it, he created it. That's the job.",
        "{pts} and {ast}. Every possession ran through him, and most of them ended in the basket. That is what running an offense looks like."],
      tone: ["{pts} points, {ast} dimes. He was cookin' *and* servin'. Chef and the waiter.", "Kid ran that offense like he owned the building. {ast} assists, {pts} points. Bill paid."],
      duke: ["{pts} points AND {ast} assists! He was scorin' for him and scorin' for everybody else!", "The ball went to him and then good things happened! That's offense! That's all it *is*!"],
      trippUp: ["{ast} assists. Generosity is a weapon. Ask anyone I've ever lent money to.", "{pts} and {ast}. He's not playing the game, he's *conducting* it."],
      trippDown: ["{ast} assists means {ast} times he didn't trust himself to shoot.", "{pts} and {ast}. Numbers are what people say when they can't describe the *feeling*."] },
    def: {
      deac: ["{mefirst} didn't light up the scoreboard, and I don't care. {defl}. He made somebody's night miserable, and that wins games.",
        "Ignore the points column. On the other end: {defl}. That's a defensive presence, and it's the most honest work on the floor.",
        "{pts} points, and that's the least interesting number on his line. {defl}. He decided the game on the end nobody films."],
      tone: ["{Dtop}. He was in that man's pocket all night. Took his lunch money *and* his lunch.", "Kid ain't score much, but his man ain't neither. That's grown-man basketball, nephew."],
      duke: ["Defense! He played the defense! {Dtop}! Don't nobody clap for that, so I'm *clappin'*!", "He was guardin' like the man owed him money! {Dtop}!"],
      trippUp: ["{Dtop}. Defense is just offense for people who are patient. I'm very *patient*.", "The best player tonight didn't score. He *prevented*. Sit with that."],
      trippDown: ["{Dtop}. Lovely. Wake me up when he scores.", "Defense is what you talk about when the offense didn't show up. I've done this show. I know the *tricks*."] },
    glass: {
      deac: ["{reb} rebounds for {mefull}. Every miss was his. That's effort you can *count*.", "{reb} boards. He decided every loose ball in that building belonged to him, and he was right."],
      tone: ["{reb} rebounds! Kid was cleanin' the glass like his mama was comin' over.", "{reb} boards. That's my kinda night. Bully ball. Unc *approve*."],
      duke: ["{reb} rebounds! He wanted that ball more than the ball wanted to be *wanted*!", "Every time it came off the rim, there go {mefirst}! {reb} times!"],
      trippUp: ["{reb} rebounds. He sees where a miss is going before the shooter does. It's almost *rude*.", "{reb}. Rebounding is the purest stat. Nobody passes you a rebound."],
      trippDown: ["{reb} rebounds. A rebound is just a reward for somebody else's failure.", "{reb} boards. My vacuum has better numbers and it doesn't need a *contract*."] },
    dish: {
      deac: ["{ast} assists for {mefull}. He saw the floor better than anybody in that building and made everybody around him look good.", "{ast} dimes. Points are nice. Making four other men dangerous is *better*."],
      tone: ["{ast} assists. Kid was passin' like the ball was hot.", "{ast} dimes. He set the table, poured the drinks, pulled out the *chairs*."],
      duke: ["{ast} assists! He gave the ball away {ast} times, on purpose, and it was *good*!", "Share the ball! {mefirst} shared it! {ast} times! That's sharin'!"],
      trippUp: ["{ast} assists. The pass before the pass. I've been charting it in a notebook nobody's allowed to see.", "{ast} dimes. Selflessness, in this economy?"],
      trippDown: ["{ast} assists. Somebody had to score them. It wasn't *him*.", "{ast} dimes. A waiter also hands people things. We don't give waiters max deals."] },
    quiet: {
      deac: ["The box score's quiet: {pts}, {reb}, {ast}. The grade isn't. He was in the right spot all night, and the coaching staff noticed even if you didn't.",
        "Not a big line. A big *game*. Right rotations, right reads, no mistakes. Those nights earn you minutes in April."],
      tone: ["Kid ain't do nothin' loud, but he ain't do nothin' wrong. Coaches love that dude.", "Quiet night. The good kind of quiet. Like a library with *snacks*."],
      duke: ["I ain't see a whole lotta numbers, but everybody sayin' he was good, so I'm sayin' he was good!", "He was good at the stuff don't nobody write down! I did a lotta that stuff! Ain't nobody wrote it down!"],
      trippUp: ["The quiet games are the loudest, if you know how to listen.", "No numbers. All impact. That's a sentence I've been saving for him."],
      trippDown: ["{pts} points and a good grade. Somebody's grading on a *curve*.", "A good game nobody can describe is just a game."] }
  };
  // a rough night with something real in it (meh or bad grade): the silver lining
  var YOU_BUT = {
    all: { tone: ["Grade say rough night, but look: {alll_}. He was out there doin' a little bit of everything."], duke: ["{alll}! That ain't bad! Who said that's bad?"] },
    off: { tone: ["{pts} points, {ast} assists. The offense was there. The rest of it went home early."], duke: ["He was scorin' *and* passin'! It was the other stuff! The other stuff done got him!"] },
    def: { tone: ["Shot wasn't fallin', but he guarded. {defl}. You can always bring the defense.", "Rough on offense. But {defl_}. That's how you stay on the floor on a cold night."],
      duke: ["He couldn't buy a bucket, but he was guardin'! {Dtop}! That count! I reckon!", "Forget the shootin'! {Dtop}! That's a man who *showed up*!"] },
    glass: { tone: ["At least he hit the glass. {reb} boards. Effort don't have *slumps*."], duke: ["{reb} rebounds though! He was *tryin'*!"] },
    dish: { tone: ["{ast} assists though. When it ain't fallin' for you, make it fall for somebody else."], duke: ["He passed it good! {ast} times! Passin' count!"] }
  };
  // ------------------------------------------------------------------ v21d: what goes up on the back TV
  // (Shine: the key game as a big graphic behind the desk, logos and abbreviations, each team's three best league
  // ranks; the key matchup as a full-screen card with both players' profiles and stats, then on the back TV.)
  function tvLogo(tf) { var t = tf.t || tf; return { abbr: t.abbr, primary: t.primary || tf.color, secondary: t.secondary || '#ffffff', emblem: t.emblem || 0, id: t.id }; }
  var TV_STATS = [   // key, label, unit, direction, format
    ['pf', 'PTS', 'PPG', 1], ['pa', 'DEFENSE', 'OPP PPG', -1], ['diff', 'MARGIN', 'PER GAME', 1], ['fgp', 'SHOOTING', 'FG%', 1], ['reb', 'REB', 'RPG', 1], ['ast', 'AST', 'APG', 1], ['tpp', '3PT', '3P%', 1]];
  function tvRanks(F) {
    if (F._tv) return F._tv;
    F.order.forEach(function (tf) {
      var fm = 0, fa = 0, tm = 0, ta = 0;
      tf.ps.slice(0, 9).forEach(function (x) { if (x.a && x.g) { fm += x.a.fgm || 0; fa += x.a.fga || 0; tm += x.a.tpm || 0; ta += x.a.tpa || 0; } });
      tf.fgp = tf.n && fa ? fm / fa * 100 : null; tf.tpp = tf.n && ta ? tm / ta * 100 : null;
      tf.rk = {};
    });
    TV_STATS.forEach(function (d) {
      var k = d[0], arr = F.order.filter(function (t) { return t.n > 0 && t[k] != null; });
      arr.sort(function (a, b) { return d[3] * (b[k] - a[k]); });
      arr.forEach(function (t, i) { t.rk[k] = i + 1; });
    });
    var byR = F.order.slice().sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); }); byR.forEach(function (t, i) { t.rkR = i + 1; });
    F._tv = 1; return 1;
  }
  function tvVal(tf, k) { var v = tf[k]; return k === 'diff' ? (v >= 0 ? '+' : '−') + f1(Math.abs(v)) : f1(v); }
  // a team's three best league ranks ("3RD · PTS · 127.6 PPG"); before anyone has played, the preseason picture
  function tvBoard(c, tf) {
    tvRanks(c.F);
    var rows = [];
    if (tf.n > 0) {
      rows = TV_STATS.filter(function (d) { return tf.rk[d[0]]; }).map(function (d, i) { return { r: tf.rk[d[0]], i: i, rk: ord(tf.rk[d[0]]).toUpperCase(), lab: d[1], val: tvVal(tf, d[0]), unit: d[2] }; })
        .sort(function (a, b) { return (a.r - b.r) || (a.i - b.i); }).slice(0, 3);
    } else {
      var s = tf.star;
      rows.push({ rk: ord(tf.rkR).toUpperCase(), lab: 'TEAM RATING', val: String(tf.rating || '-'), unit: 'OVR' });
      if (s) rows.push({ rk: 'STAR', lab: String(s.last || s.name).toUpperCase(), val: s.prev ? f1(s.prev.pts) : String(s.ovr), unit: s.prev ? 'PPG LAST YR' : 'OVR' });
    }
    rows.forEach(function (r) { delete r.r; delete r.i; });
    return rows;
  }
  function tvTeam(c, tf) { return { abbr: tf.abbr, name: tf.name, city: tf.city, rec: recSay(tf), color: tf.color, id: tf.id, lg: tvLogo(tf), board: tvBoard(c, tf) }; }
  // a player, for the matchup card: what he looks like and what he wears
  function tvPlayer(x) {
    if (!x) return null;
    var src = x.p || {}, t = x.t || {}, tt = t.t || {}, parts = String(x.name || '').split(' ');
    return { first: (x.isMe ? (src.first || parts[0]) : (src.first || parts[0])) || '', last: x.last || parts[parts.length - 1] || '', pos: x.pos, ht: htStr(x.ht),
      look: src.look || null, kit: { primary: tt.primary || t.color, secondary: tt.secondary || '#ffffff', number: src.number != null ? src.number : '' },
      lg: tvLogo(t), team: t.abbr, color: t.color, isMe: !!x.isMe };
  }
  // the season-average rows of a matchup (higher is better on all of them)
  function tvMuRows(a, b) {
    var A = a.a, B = b.a, src = 'SEASON AVERAGES';
    if (!A || !B || !A.g || !B.g) { A = a.a && a.a.g ? a.a : a.prev; B = b.a && b.a.g ? b.a : b.prev; src = 'LAST SEASON'; }
    if (!A || !B) return { sub: 'PROFILE', rows: [['OVERALL', a.ovr, b.ovr], ['HEIGHT', htStr(a.ht), htStr(b.ht)]] };
    var pc = function (v) { return v == null ? '-' : f1(v); };
    return { sub: src, rows: [['POINTS', f1(A.pts), f1(B.pts)], ['FG%', pc(A.fgp), pc(B.fgp)], ['3-PT%', pc(A.tpp), pc(B.tpp)], ['REBOUNDS', f1(A.reb || 0), f1(B.reb || 0)], ['ASSISTS', f1(A.ast || 0), f1(B.ast || 0)]] };
  }
  function tvMuGame(la, lb) {
    var fg = function (L) { return L.fga != null ? (L.fgm || 0) + '/' + L.fga : '-'; };
    return { sub: 'TONIGHT', rows: [['POINTS', la.pts, lb.pts], ['FIELD GOALS', fg(la), fg(lb)], ['REBOUNDS', la.reb, lb.reb], ['ASSISTS', la.ast, lb.ast]] };
  }
  var MU_OPEN = ["Let's talk about this matchup. Alright.", "Put it up. Let's talk about *this* matchup.", "Alright. Let's talk about this matchup, fellas.", "Now. Let's talk about this matchup."];
  // ------------------------------------------------------------------ v27 (Shine): the rare moments
  // The nights people remember from a studio show are the ones nobody planned. These only happen once in a while: most
  // of them once a career, a few can come back (Tone dozing off, Deacon and Tripp going at it, Duke's old jersey on a
  // big night). The desk remembers every one of them in the save (`st.dyn.egg`), and later shows can bring them up.
  //   done[id] episode it happened in · n[id] how many times · last[id] latest episode · force: a moment asked for by
  //   the debug hook (runs on the next show where it fits, then clears)
  var EGG_RATE = 1.35;   // one knob for how often any of this happens
  function eggMem(m) {
    var e = m.egg; if (!e || typeof e !== 'object') e = m.egg = {};
    e.done = e.done || {}; e.n = e.n || {}; e.last = e.last || {};
    if (e.salt == null) e.salt = (m.eps * 7919 + (strHash(JSON.stringify(m.bias || {})) ^ ((typeof Math !== 'undefined' ? Math.random() : 0.5) * 1e9))) >>> 0;   // every career gets its own luck
    return e;
  }
  function eggRng(c, tag) { return mkRng(strHash('egg:' + c.kind + ':' + c.key + ':' + tag + ':' + (c.st.player.name || '') + ':' + eggMem(c.m).salt)); }
  function eggDid(c, id) { var e = eggMem(c.m); return e.done[id] != null; }
  // may this moment happen on this show? o = { once (default true), gap (episodes between repeats), from (earliest episode) }
  function eggOk(c, id, p, o) {
    var e = eggMem(c.m); o = o || {};
    if (c.noEgg) return false;
    if (e.force) return e.force === id || e.force === id.split('-')[0];
    if (c.eggN) return false;                                                  // one moment a show
    if (c.ep < (o.from == null ? 5 : o.from)) return false;
    if (o.once !== false && e.done[id] != null) return false;
    if (o.gap && e.last[id] != null && c.ep - e.last[id] < o.gap) return false;
    if (e.any != null && c.ep - e.any < 4) return false;                       // never two shows close together
    return eggRng(c, id).chance(p * EGG_RATE);
  }
  function eggMark(c, id) {
    var e = eggMem(c.m);
    if (e.force && (e.force === id || e.force === id.split('-')[0])) e.force = null;
    c.eggN = (c.eggN || 0) + 1; (c.eggs = c.eggs || []).push(id);
  }
  // v32 (Shine: "it should work the exact same if or if not you watch the episodes"): every show airs, watched or not.
  // A moment counts the moment its show is written (sim.js writes both shows around every game), so a later show can
  // bring up a night you skipped, the same way it would if you had seen it.
  // Except the ones that change the show for good (Shine: "moments that permanently change the show like the zero
  // rings bit should be reserved for when the viewer is watching"): Duke's name plate (rings) and the show after it
  // (ringsFix) only count once you've seen them. A show you skipped gives them back, and they can come on a later show.
  var EGG_KEEP = { rings: 1, ringsFix: 1 };
  function eggSave(c, ep) {
    ep.eggs = (c.eggs || []).slice();
    if (c.eggs && c.eggs.length) c.fx.push(function (m) {
      var e = eggMem(m), now = c.eggs.filter(function (id) { return !EGG_KEEP[id]; }), keep = c.eggs.filter(function (id) { return EGG_KEEP[id]; });
      e.pend = e.pend || {};
      if (now.length) { e.pend[c.kind] = { key: c.key, ids: now, ep: m.eps }; eggSeen(m, c.kind, c.key); }
      if (keep.length) e.pend[c.kind] = { key: c.key, ids: keep, ep: m.eps };   // waits for markSeen (you watching)
      else delete e.pend[c.kind];
    });
  }
  function eggSeen(m, kind, key) {
    var e = eggMem(m), p = e.pend && e.pend[kind]; if (!p || p.key !== key) return;
    p.ids.forEach(function (id) { e.done[id] = p.ep; e.n[id] = (e.n[id] || 0) + 1; e.last[id] = p.ep; if (id.indexOf('photo-') === 0) e.last.photo = p.ep; });
    e.any = p.ep; delete e.pend[kind];
  }
  function lines(c, rows, v) {   // [who, pool, opts] rows; opts are say() options
    rows.forEach(function (r) { if (r) say(c, r[0], r[1], v || {}, r[2] || {}); });
  }
  var LOL = function (except, also) { var o = {}; WHO.forEach(function (w) { if (w !== except) o[w] = 'laugh'; }); if (also) for (var k in also) o[k] = also[k]; return o; };

  // ---------------------------------------------------------------- Duke reads his own name plate: "zero rings"
  // Once he has called it out on the air, the show never puts "0 RINGS" under his name again (`ep.subs`), and the next
  // show finds out how that happened.
  var DUKE_SUB = 'HALL OF FAMER';
  function eggSubs(c, ep) {
    var e = eggMem(c.m);
    if (e.done.rings != null && c.ep > e.done.rings) ep.subs = { duke: DUKE_SUB };
  }
  function ringsBit(c, tv, po) {
    lines(c, [
      ['duke', "Hold on now. Hold on. Before we start. I was watchin' a clip of this dang show on my phone last night, and somethin' occurred to me.", { m: 'open', g: 'palm', cam: 'wide' }],
      ['duke', "When I talk, this show put me up on the screen as a Hall of Famer, but *also* zero rings?! Now who in the hell let that through?!", { m: 'mad', g: 'wide', rx: LOL('duke'), sfx: 'laugh' }],
      ['tone', ["Yo. Yo, don't look at me, unc.", "Ayo, why you lookin' at *me*, unc?"], { to: 'duke', m: 'laugh', g: 'palm', rx: { deac: 'laugh', tripp: 'smirk' } }],
      ['duke', "I'm lookin' right at you, Tone! You got that guilty face! I seen that face at every team dinner since 1998!", { to: 'tone', m: 'mad', g: 'point' }],
      ['tone', "Aight, look. I *mighta* had a little influence on the graphics. I sent the producers one email. It was one word. 'Zero.'", { to: 'duke', m: 'laugh', g: 'lean', rx: { deac: 'laugh', tripp: 'laugh', duke: 'shock' }, sfx: 'laugh' }]
    ]);
    if (eggRng(c, 'rings-tripp').chance(0.65)) say(c, 'tripp', "For the record, I pitched 'Hall of Famer, Zero Rings, Loves a Buffet.' They said it wouldn't fit on the screen. *Cowards.*", {}, { m: 'smirk', g: 'palm', rx: { tone: 'laugh', duke: 'shock' } });
    lines(c, [
      ['deac', "Duke. In fairness. It is *accurate*. This is a sports program. We report the *facts*.", { to: 'duke', m: 'smirk', g: 'palm', rx: { tone: 'laugh' } }],
      ['duke', "Facts? I got a fact for you! I'm fixin' to have a conversation with somebody upstairs. That's a *fact*!", { to: 'deac', m: 'mad', g: 'slam', sfx: 'slam', rx: LOL('duke') }],
      ['deac', ["Okay. *Okay.* Before Duke goes looking for an executive in his socks:", "Somebody keep an eye on the elevators. Moving on."], { m: 'laugh', g: 'palm', cam: 'wide' }]
    ]);
    say(c, 'deac', po ? OPEN_PO : OPEN, tv, { m: 'flat', g: 'point' });
  }
  function ringsFixBit(c) {
    lines(c, [
      ['tone', "Hold up, hold up. Before we go any further. Duke. Why your name thing look *different*?", { to: 'duke', m: 'smirk', g: 'point', cam: 'wide' }],
      ['duke', "Oh, you noticed? 'Hall of Famer.' *Period.* That's how it read now. Clean.", { m: 'smirk', g: 'lean' }],
      ['deac', "Duke. What did you *do*.", { to: 'duke', m: 'flat', g: 'face' }],
      ['duke', "I had me a little conversation with some folks upstairs. Real professional. Ain't nobody need to know the details.", { m: 'smile', g: 'shrug' }],
      ['tripp', "Security footage has him riding the freight elevator to the forty-first floor holding a *pie*.", { m: 'smirk', g: 'palm', rx: { tone: 'laugh', deac: 'laugh', duke: 'shock' }, sfx: 'laugh' }],
      ['duke', "It was a peach cobbler, and it was a peace offerin'. And it *worked*.", { m: 'laugh', g: 'up', rx: LOL('duke'), sfx: 'laugh' }],
      ['tone', "Bribery. On a *cobbler*. That's crazy, unc. …Was it good, though?", { to: 'duke', m: 'laugh', g: 'lean' }],
      ['duke', "You ain't gettin' none, Tone. You know what you did.", { to: 'tone', m: 'flat', g: 'point', rx: { deac: 'laugh', tripp: 'laugh' } }]
    ]);
  }

  // ---------------------------------------------------------------- Duke's old jersey on a big night
  function jerseyGame(c) {
    var old = c.m.bias.old, T = old && c.F.T[old]; if (!T) return null;
    var G = tonight(c).filter(function (x) { return x.h === T || x.a === T; })[0]; if (!G) return null;
    var big = c.st.phase === 'playoffs' || G === c.gotw || G === c.myG || c.games.indexOf(G) >= 0 && c.games.indexOf(G) <= 2 || (G.h.rank <= 8 && G.a.rank <= 8) || T.streak >= 4;
    return big && T.pct >= 0.4 ? { G: G, T: T } : null;
  }
  function jerseyOf(c, T) {
    var e = eggMem(c.m); if (!e.num) e.num = [21, 32, 33, 34, 44, 50, 54][strHash('duke#' + (c.st.player.name || '')) % 7];
    return { c1: T.t.primary || T.color, c2: T.t.secondary || '#ffffff', num: String(e.num), team: T.id };
  }
  function jerseyBit(c, ep, tv, po, J) {
    var e = eggMem(c.m), T = J.T, n = e.n.jersey || 0, jr = e.jrec || [0, 0], v = { T: T.name, num: jerseyOf(c, T).num, jw: jr[0], jl: jr[1] };
    ep.jersey = { duke: jerseyOf(c, T) };
    if (!n) lines(c, [
      ['deac', "Before we start, I have to address what is going on at the end of this desk. Duke. What. Are you. *Wearing*.", { to: 'duke', m: 'flat', g: 'point', cam: 'wide', rx: { tone: 'laugh', tripp: 'smirk' } }],
      ['duke', "This here's my old {T} jersey, Deacon. Number {num}. My {T} got a big one tonight, and I'm *repping*.", { m: 'smile', g: 'up' }],
      ['tone', "Unc, that jersey is cuttin' off circulation. I can hear it *beggin'* from over here.", { to: 'duke', m: 'laugh', g: 'point', rx: { deac: 'laugh', tripp: 'laugh', duke: 'flat' }, sfx: 'laugh' }],
      ['duke', "It fits! It fits just fine! It's… *breathable*.", { m: 'open', g: 'shrug' }],
      ['tripp', "That's not a jersey anymore, Duke. That's a *tourniquet* with a number on it.", { to: 'duke', m: 'smirk', g: 'palm', rx: { tone: 'laugh', deac: 'laugh' } }],
      ['deac', "I remember that number, Duke. It used to be *smaller*.", { to: 'duke', m: 'smirk', g: 'lean', rx: LOL('deac', { duke: 'shock' }), sfx: 'laugh' }],
      ['duke', "I washed it in hot water one time! *One time!* It's the jersey that changed, not me!", { m: 'mad', g: 'wide', rx: { tone: 'laugh' } }],
      ['tone', "Nah, bro. The jersey stayed the same. You had *seconds*. For twenty years.", { to: 'duke', m: 'laugh', g: 'lean', rx: { deac: 'laugh', tripp: 'laugh', duke: 'flat' }, sfx: 'laugh' }]
    ], v);
    else lines(c, [
      ['deac', ["And yes, everybody. He's wearing it *again*.", "We're going to ignore what Duke has on tonight. I'm told it's a *tradition* now."], { to: 'duke', m: 'flat', g: 'face', cam: 'wide', rx: { tone: 'laugh', tripp: 'smirk' } }],
      ['tone', ["Unc! The {T} jersey back! Somebody call the fire department, them seams is under *pressure*.", "The jersey back, y'all. It's lookin' *tired*, unc. It's been through a lot. Mostly you."], { to: 'duke', m: 'laugh', g: 'point', rx: { deac: 'laugh', tripp: 'laugh' }, sfx: 'laugh' }],
      ['duke', ["Big game, big jersey. That's the rule. I don't make the rules. …I made this one.", "My {T} need me tonight. And I need about two more inches in the middle."], { m: 'smile', g: 'up' }],
      jr[0] + jr[1] ? ['tripp', "The {T} are {jw}-and-{jl} when Duke wears that thing. I've been tracking it. Mostly for the jersey's sake.", { m: 'smirk', g: 'count' }] : ['tripp', "I'd like the record to show that jersey has been asking for help with its *eyes*.", { m: 'smirk', g: 'palm', rx: { tone: 'laugh' } }]
    ], v);
    say(c, 'deac', po ? OPEN_PO : OPEN, tv, { m: 'flat', g: 'point' });
    c.out.jersey = { t: T.id, g: J.G.id };
  }
  // the morning after: he's still in it
  function jerseyPost(c, ep, P) {
    var j = P.jersey, T = j && c.F.T[j.t], r = j && P.res && P.res[j.g]; if (!T) return;
    ep.jersey = { duke: jerseyOf(c, T) };
    if (!r) return;
    var won = r.win === T.id, v = { T: T.name };
    if (won) lines(c, [
      ['duke', ["And my {T} got the W! Y'all see that? The jersey *works*! I'm sleepin' in it tonight.", "{T} win! I told y'all! The jersey don't lie!"], { m: 'laugh', g: 'up', rx: { tone: 'laugh' }, sfx: 'laugh' }],
      ['tone', ["Please don't sleep in it, unc. That jersey been through enough.", "Unc, take it off before it take *you* off."], { to: 'duke', m: 'laugh', g: 'palm' }]
    ], v);
    else lines(c, [
      ['tone', "Unc. Your {T} lost. You can take the jersey off now. …Can he take it off? Somebody check if he *can*.", { to: 'duke', m: 'laugh', g: 'point', rx: { deac: 'laugh', tripp: 'laugh' }, sfx: 'laugh' }],
      ['duke', ["It's stuck, Tone. I been tryin' since the third quarter.", "It won't come off. It's holdin' on. It's grievin', Tone. Same as me."], { m: 'flat', g: 'shrug', rx: LOL('duke'), sfx: 'laugh' }]
    ], v);
  }

  // ---------------------------------------------------------------- a fan sends in a "sighting" of one of them
  var PHOTO = {
    duke: { art: 'gorilla', handle: '@courtside_gary', name: 'Gary', text: "Spotted Duke Pruitt at the zoo this weekend. Real nice guy. Wouldn't share his banana tho", likes: '48.2K', rt: '12.9K', where: 'the zoo',
      ask: "Really? Well, let's see it! I'm a man of the *people*!",
      rx: [['tone', "NAH! NAH! That's *him*! That's unc on a Sunday afternoon!", { m: 'laugh', g: 'up', rx: LOL('tone', { duke: 'shock' }), sfx: 'laugh' }],
        ['duke', "That ain't me! That ain't even… that's a *gorilla*, son!", { m: 'shock', g: 'wide', rx: { tone: 'laugh', deac: 'laugh', tripp: 'laugh' } }],
        ['deac', "The posture is *identical*, Duke. Look at the shoulders. Look at the *disappointment* in his eyes.", { to: 'duke', m: 'laugh', g: 'point', rx: { tone: 'laugh', tripp: 'laugh' }, sfx: 'laugh' }],
        ['tripp', "In the gorilla's defense, he looks like he's won at least *one* ring.", { m: 'smirk', g: 'palm', rx: LOL('tripp', { duke: 'mad' }), sfx: 'laugh' }],
        ['duke', "…It's a good-lookin' gorilla, though. I'll give him that. Strong arms. Good posture.", { m: 'smile', g: 'shrug', rx: LOL('duke'), sfx: 'laugh' }],
        ['tone', "Bro, the gorilla look *embarrassed*. Gorilla want his face back.", { m: 'laugh', g: 'lean', rx: { deac: 'laugh', tripp: 'laugh', duke: 'flat' } }],
        ['duke', "Whoever sent this, I want a name. I want an *address*. I'm comin' to the zoo.", { m: 'mad', g: 'point', rx: LOL('duke') }]] },
    tone: { art: 'cart', handle: '@buckets_by_linda', name: 'Linda', text: "Ran into Big Tone at the grocery store. His mom wouldn't buy him the cereal so he cried in aisle 6", likes: '61.7K', rt: '20.4K', where: 'the grocery store',
      ask: "Pull it up. I'm *beloved* in these streets, bro.",
      rx: [['duke', "HAHAHA! Look at him! Look at them little *legs*!", { m: 'laugh', g: 'point', to: 'tone', rx: LOL('duke', { tone: 'flat' }), sfx: 'laugh' }],
        ['tone', "Who did this. Who did *this*.", { m: 'flat', g: 'face', rx: { duke: 'laugh', deac: 'laugh', tripp: 'laugh' } }],
        ['tripp', "He's holding that cereal box like it's a Finals MVP trophy. Honestly? Best work of his career.", { m: 'smirk', g: 'palm', rx: { duke: 'laugh', deac: 'laugh' } }],
        ['deac', "Seven-foot-two. Four championships. And the internet put you in the *kiddie seat*.", { to: 'tone', m: 'laugh', g: 'point', rx: { duke: 'laugh', tripp: 'laugh' }, sfx: 'laugh' }],
        ['tone', "Aight, the cart is crazy. But I'm not gon' lie, that's my cereal. They did they *research*.", { m: 'smirk', g: 'shrug', rx: LOL('tone') }],
        ['duke', "*KIDS' MENU!* Tone, you been the kids' menu the whole *time*!", { to: 'tone', m: 'laugh', g: 'up', rx: LOL('duke', { tone: 'shock' }), sfx: 'laugh' }]] },
    deac: { art: 'chihuahua', handle: '@dogpark_dan', name: 'Dan', text: "Saw Deacon Shaw at the dog park yelling at a golden retriever about field goal percentage. 10/10 would watch again", likes: '39.5K', rt: '9.8K', where: 'the dog park',
      ask: "Fine. Put it up. I have *nothing* to hide.",
      rx: [['tone', "LOOK at it! It's *shakin'*! It's mad at the whole dog park, bro!", { m: 'laugh', g: 'up', rx: LOL('tone', { deac: 'flat' }), sfx: 'laugh' }],
        ['deac', "That is a *chihuahua*.", { m: 'mad', g: 'wide', rx: { tone: 'laugh', duke: 'laugh', tripp: 'laugh' } }],
        ['duke', "It's got your eyebrows, Deacon! It got your whole *spirit*!", { to: 'deac', m: 'laugh', g: 'point', rx: { tone: 'laugh', tripp: 'laugh' }, sfx: 'laugh' }],
        ['tripp', "It looks like it's about to tell the golden retriever 'the tape doesn't lie.'", { m: 'smirk', g: 'palm', rx: LOL('tripp', { deac: 'mad' }) }],
        ['deac', "I want it on the record: whatever that dog is barking about, it is *right*.", { m: 'mad', g: 'slam', sfx: 'slam', rx: LOL('deac') }],
        ['tone', "Somebody get that man a tiny sweater.", { m: 'laugh', g: 'lean', rx: { duke: 'laugh', tripp: 'laugh', deac: 'flat' }, sfx: 'laugh' }]] },
    tripp: { art: 'pigeon', handle: '@downtown_sharon', name: 'Sharon', text: "Saw Tripp Langley downtown today arguing with a statue. The statue won", likes: '27.3K', rt: '7.1K', where: 'downtown',
      ask: "Oh, I love the fans. The fans *get* me. Show it.",
      rx: [['duke', "That's a *pigeon*! They done made Tripp a pigeon! HA!", { m: 'laugh', g: 'point', to: 'tripp', rx: LOL('duke', { tripp: 'flat' }), sfx: 'laugh' }],
        ['tripp', "Pigeons are actually *incredibly* intelligent. They can recognize human faces. So, frankly, it's a compliment.", { m: 'smirk', g: 'palm', rx: { tone: 'laugh', duke: 'laugh' } }],
        ['deac', "It is eating a french fry off the *ground*, Tripp.", { to: 'tripp', m: 'laugh', g: 'point', rx: { tone: 'laugh', duke: 'laugh' }, sfx: 'laugh' }],
        ['tripp', "And I'd make the same choice.", { m: 'flat', g: 'palm', rx: LOL('tripp') }],
        ['tone', "Bro, they gave the pigeon the *mustache*. The mustache is what's killin' me.", { m: 'laugh', g: 'up', rx: { duke: 'laugh', deac: 'laugh' }, sfx: 'laugh' }],
        ['tripp', "Every great thinker was mocked in his time. Also, that's my good side.", { m: 'smirk', g: 'lean', rx: LOL('tripp') }]] }
  };
  var PHOTO_IN = { deac: "Before we move on. One of our viewers sent something in on Tweeter. Says he spotted {Name} out in public this week.",
    tone: "Hold up, hold up. Producers just put somethin' in my ear. A viewer sent in a picture. Say he spotted {Name} out in public this week." };
  function photoBit(c, who) {
    var P = PHOTO[who], host = who === 'deac' ? 'tone' : 'deac', v = { Name: who === 'deac' ? 'Deacon' : who === 'tone' ? 'Big Tone' : CAST[who].full };
    say(c, host, PHOTO_IN[host], v, { m: 'smirk', g: 'read', cam: 'wide', rx: mapAll(others(host), who, 'smirk', 'open') });
    say(c, who, P.ask, v, { m: 'smile', g: who === 'deac' ? 'palm' : 'up', to: host });
    gfx(c, { type: 'post', who: who, art: P.art, handle: P.handle, name: P.name, text: P.text, likes: P.likes, rt: P.rt, hold: 3 });
    lines(c, P.rx, v);
    say(c, 'deac', ["*Moving on.* Thank you, America.", "Okay. *Okay.* Take it down. Take it *down*. We have a show to do."], {}, { m: 'laugh', g: 'palm', cam: 'wide', rx: LOL('deac') });
  }

  // ---------------------------------------------------------------- v29d: your hot take on Tweeter, read on the air
  // Tweeter keeps your latest hot take in st.tw.my.ht; the next show where it fits pulls it up on the phone graphic.
  function takeOf(c) {
    var tw = c.st.tw, ht = tw && tw.my && tw.my.ht;
    if (!ht || !ht.t || c.m.twHT === ht.id) return null;
    if (tw.now && ht.at && tw.now - ht.at > 20 * 1440) return null;
    return ht;
  }
  var TAKE_RX = {
    team: [['deac', ["The {X} are {rec}. That is not a fraud. That is a *record*. Young man, I say this with love: stick to basketball.", "Frauds? At {rec}? Show me the fraud. Show me *one* fraudulent thing about {rec}."], { m: 'mad', g: 'point', rx: { tone: 'laugh', duke: 'laugh' } }],
      ['tripp', ["I agree with him. I've had them as frauds since October. I also had them winning the title in October. Both can be true.", "He's early. I was early too. Being early is just being right before it's *convenient*."], { m: 'smirk', g: 'palm', rx: { deac: 'flat', tone: 'laugh' } }],
      ['tone', ["Bro picked a fight with a whole *franchise* from his phone. I respect it.", "The {X} social media team is typin' RIGHT NOW, bro. I can feel it."], { m: 'laugh', g: 'lean', rx: LOL('tone') }]],
    player: [['tone', ["Not top ten?! {N}?! Young fella got *jokes*, bro.", "He said {N} ain't top ten. On the *internet*. With his *name* on it. Bro."], { m: 'laugh', g: 'up', rx: { duke: 'laugh', tripp: 'smirk' } }],
      ['deac', "I'll tell you who's not a top ten player. The man who wrote that post. *Yet.*", { m: 'smirk', g: 'point', rx: LOL('deac') }],
      ['duke', "Now *that's* how you sell tickets! I'd pay to watch that matchup. I'd bring a plate.", { m: 'smile', g: 'shrug', rx: { tone: 'laugh' } }]],
    mine: [['duke', "Lock it in the *vault*! I love it! Confidence, baby!", { m: 'laugh', g: 'up', rx: { tone: 'laugh' } }],
      ['deac', "'Screenshot this,' he says. Oh, I *screenshotted* it. And I will bring it out in April.", { m: 'smirk', g: 'point', rx: LOL('deac') }],
      ['tripp', "Bold. Wrong, probably. But bold.", { m: 'flat', g: 'palm', rx: { duke: 'mad' } }]],
    tripp: [['tone', "HAHA! He came for you, Tripp! He came for you *by name*!", { m: 'laugh', g: 'point', to: 'tripp', rx: LOL('tone', { tripp: 'flat' }), sfx: 'laugh' }],
      ['tripp', "I have watched four thousand one hundred and twelve full games. I keep a spreadsheet. He now has his own *tab*.", { m: 'flat', g: 'count', rx: { tone: 'laugh', duke: 'laugh' } }],
      ['deac', "…How many of those games did you watch *awake*, Tripp?", { m: 'smirk', g: 'palm', to: 'tripp', rx: LOL('deac', { tripp: 'mad' }), sfx: 'laugh' }]],
    duke: [['duke', "Overrated?! My *brisket*?! Son, you come down to my smoker and say that to my *face*.", { m: 'mad', g: 'point', rx: LOL('duke'), sfx: 'slam' }],
      ['tone', "Nah, he violated the brisket, bro. That's a federal crime in Duke's house.", { m: 'laugh', g: 'lean', rx: { deac: 'laugh', duke: 'mad' } }],
      ['deac', "For the record: Duke's brisket is *fine*. It's fine.", { m: 'smirk', g: 'palm', rx: { duke: 'shock', tone: 'laugh' }, sfx: 'laugh' }]],
    mid: [['duke', "*Finally!* Somebody in this league with *sense*! I lived in the mid-range, son! Paid my mortgage from there!", { m: 'laugh', g: 'up', rx: { tone: 'laugh' } }],
      ['tripp', "The data hates the mid-range. My heart… is conflicted.", { m: 'flat', g: 'palm', rx: { duke: 'mad' } }],
      ['deac', "It is the prettiest shot. It is also the *worst* shot. Both of these things are true.", { m: 'smirk', g: 'palm', rx: LOL('deac') }]],
    hoops: [['tripp', ["I want to agree with him. I *need* to see the data first.", "I actually ran the numbers on this one. The numbers asked me to stop."], { m: 'open', g: 'count', rx: { tone: 'laugh' } }],
      ['tone', ["This why I love this app, bro. Pure *chaos*.", "Somebody give this young man a *podcast*. Or take his phone. One of the two."], { m: 'laugh', g: 'lean', rx: LOL('tone') }],
      ['deac', "Wrong. But I admire the conviction. Moving on.", { m: 'flat', g: 'palm', rx: { duke: 'laugh' } }]]
  };
  function takeBit(c, ht) {
    var S = SimMod(), P = c.st.player, R = eggRng(c, 'take'), host = R.chance(0.5) ? 'deac' : 'tone';
    var X = ht.tid && S ? S.team(c.st, ht.tid) : null, row = X && S.standings ? (S.standings(c.st) || []).filter(function (r) { return r.team.id === X.id; })[0] : null;
    var v = { First: String(P.name).split(' ')[0], Name: P.name, X: X ? X.name : 'team', rec: row ? row.w + '-' + row.l : 'winning', N: ht.n || 'him' };
    var again = (c.m.twTakes || []).filter(function (x) { return c.m.eps - x.ep <= 4; }).length;
    if (again) say(c, host === 'deac' ? 'tone' : 'deac', ["Oh, here we go. He's *back* on the app.", "Again?! This young man has a *hobby* now."], v, { m: 'laugh', g: 'palm', cam: 'wide', rx: LOL(host === 'deac' ? 'tone' : 'deac') });
    say(c, host, host === 'deac' ? ["Before we go any further. {Name} went on Tweeter this week and said something I cannot let slide. Put it on the screen.", "We have to talk about a post. {Name}. On Tweeter. Producers, pull it up."]
      : ["Hold up, hold up. Y'all seen what {First} posted? Producers, pull it up.", "Aight, before we move on. Young fella {First} been *busy* on Tweeter. Pull it up, bro."], v,
      { m: 'smirk', g: 'read', cam: 'wide', rx: mapAll(others(host), null, 'open', 'open') });
    var h = String(P.name || '').replace(/[^A-Za-z0-9]/g, '') || 'you', likes = ht.l || 900;
    var k = function (n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n); };
    gfx(c, { type: 'post', who: 'me', lab: 'ON TWEETER', handle: '@' + h, name: P.name, text: ht.t, likes: k(likes), rt: k(Math.round(likes * 0.3)), rp: k(Math.round(likes * 0.12)), hold: 3 });
    lines(c, (TAKE_RX[ht.k] || TAKE_RX.hoops), v);
    say(c, 'deac', ["That's the thing about Tweeter, young man. We *read* it.", "Lesson for the young people at home: the internet is forever. And so is this show."], v, { m: 'smirk', g: 'palm', cam: 'wide', rx: LOL('deac') });
    var id = ht.id; c.fx.push(function (m) { m.twHT = id; m.twTakes = (m.twTakes || []).concat([{ k: ht.k, t: ht.t, ep: m.eps }]).slice(-6); });
  }

  // ---------------------------------------------------------------- Tripp puts Tone to sleep
  function dozeSubject(c) {
    var best = null;
    c.F.order.forEach(function (T) { T.ps.slice(0, 8).forEach(function (x) { if (!x.isMe && (x.pos === 'C' || x.pos === 'PF') && x.a && x.g >= 3 && x.a.tpa >= 2.5 && (!best || x.a.tpa - (x.a.reb || 0) * 0.4 > best.a.tpa - (best.a.reb || 0) * 0.4)) best = x; }); });
    return best;
  }
  function dozeBit(c) {
    var x = dozeSubject(c), e = eggMem(c.m), n = e.n.doze || 0, R = eggRng(c, 'doze-lines');
    var v = x ? { name: x.name, ht: htSay(x.ht), pos: posWord(x.pos), tpa: f1(x.a.tpa), reb: f1(x.a.reb || 0), n: numW(n + 1) } : { n: numW(n + 1), T: (c.gotw || c.myG || { a: c.F.my }).a.name };
    if (x) lines(c, [
      ['tripp', ["Can I talk about {name} for a second? {ht}. A {pos}. And he takes {tpa} threes a game. I've charted every one. The release angle *alone*—", "Nobody's talking about {name}. {ht}, {tpa} threes a night. I have a spreadsheet. It has *tabs*."], { m: 'open', g: 'count', cam: 'tripp' }],
      ['tripp', x.a.reb < 9 ? "And here's what nobody's saying. {reb} rebounds a game. People call that a weakness. I call it *restraint*. He's leaving rebounds for the *community*. And if you look at the left corner specifically, on Tuesdays, the arc goes from forty-one degrees to—"
        : "And yes, he gets {reb} rebounds. That's not the point. That's a *distraction*. The point is the left corner, specifically on Tuesdays, where the arc goes from forty-one degrees to—", { m: 'open', g: 'palm', cut: true, state: { sleep: 'tone' } }]
    ], v);
    else lines(c, [
      ['tripp', "I want to talk about deceleration data. Not acceleration. *Everyone* tracks acceleration. I track how fast these players *stop*. And the {T}—", { m: 'open', g: 'count', cam: 'tripp' }],
      ['tripp', "—the {T} are decelerating at a rate I can only describe as *luxurious*. Now, if you index that against altitude, and I did, by hand, over the holidays—", { m: 'open', g: 'palm', cut: true, state: { sleep: 'tone' } }]
    ], v);
    lines(c, [
      ['tone', ["Hhhnnnkkk…*shhhhhhh*…hhhnnnKKK…mmm…gravy…", "Hhhhnnnggkkk…*pffffffff*…hhhnnnKKK…put some gravy…on it…"], { m: 'sleep', g: 'lean', cam: 'tone', snore: 1, rx: { duke: 'shock', deac: 'shock' } }],
      ['duke', n ? ["He done it again. Tripp. You done it *again*.", "Y'all. Y'all. Tone gone. Tripp got him *again*."] : "Y'all. Is Tone *sleep*?", { to: 'tone', m: 'shock', g: 'point', cam: 'wide' }],
      ['deac', n ? "That's {n} times now. {n}. Tripp has put a Hall of Famer to sleep on live television {n} times." : "Tripp. You put a seven-foot man to sleep. On live television. With a *statistic*.", { to: 'tripp', m: 'flat', g: 'face', rx: { duke: 'laugh' } }],
      ['tripp', ["He's not asleep. He's *processing*. This is what deep analysis looks like from the outside.", "This happens with great material. The mind just… leaves the body to sit with it."], { m: 'smirk', g: 'palm', rx: { duke: 'laugh', deac: 'flat' } }],
      ['duke', ["TONE! *TONE!* Wake up, they bringin' out the buffet!", "TONE! The buffet open, Tone! *Crab legs!*"], { to: 'tone', m: 'open', g: 'wide', sfx: 'slam' }],
      ['tone', n ? ["I'm up! I'm up! …Again? Little man, your voice is a *weighted blanket*, bro.", "I'm up! I'm— did he do it again? He did it again. That's a *gift*, Tripp. A terrible gift."] : "I'm up! I'm up! I heard everything! …Kids' menu. Whatever he said: *kids' menu*.", { m: 'shock', g: 'up', state: { sleep: null }, rx: LOL('tone'), sfx: 'laugh' }],
      ['tone', x ? "Bro. A seven-footer shootin' threes and not reboundin'? Get in the *paint*. My body heard that sentence and just *shut down*." : "Deceleration, bro? I was seven-foot-two. I ain't *never* accelerated. Nothin' to decelerate.", { to: 'tripp', m: 'laugh', g: 'lean', rx: { duke: 'laugh', deac: 'laugh', tripp: 'flat' } }]
    ], v);
    if (R.chance(0.6)) say(c, 'deac', ["Honestly? *Fair.*", "I can't believe I'm saying this, but the man asleep made the best point of the night."], {}, { m: 'smirk', g: 'palm' });
  }

  // ---------------------------------------------------------------- Deacon and Tripp, and it doesn't stop
  function fightGame(c) {
    var ids = Object.keys(c.out.picks || {}), best = null;
    ids.forEach(function (id) { var p = c.out.picks[id]; if (p.p.deac && p.p.tripp && p.p.deac !== p.p.tripp && (!best || p.tag === 'my' || (p.tag === 'gotw' && best.tag !== 'my'))) best = p; });
    return best;
  }
  function fightBit(c) {
    var pk = fightGame(c), X = c.F.T[pk.p.deac], Y = c.F.T[pk.p.tripp], e = eggMem(c.m), n = e.n.fight || 0, R = eggRng(c, 'fight-lines');
    var v = { X: X.name, Y: Y.name, xr: recSay(X), yr: recSay(Y), n: numW(n + 1) };
    if (n) say(c, 'tone', ["Oh no. Oh, no no no. I know that look. Last time y'all did this we lost a whole *commercial break*.", "Here we go. Here we *go*. Producers, y'all might wanna sit down for this one."], v, { m: 'laugh', g: 'palm', cam: 'wide' });
    var k = R.chance(0.5) ? 0 : 1, tk = function (a) { return a[k]; };
    lines(c, [
      ['deac', ["No. No, we're going back. I can't let it go. Tripp, you picked the {Y}. Explain it to me like I'm a *child*.", "I'm sorry. I *tried* to move on. I can't. Tripp. The *{Y}*?"], { to: 'tripp', m: 'mad', g: 'point', cam: 'mid' }],
      ['tripp', tk(["Gladly. The {Y} are better in the fourth quarter of the *week*. Tuesday through Thursday, they're a different team. Tonight is a Thursday in *spirit*.", "Happily. The {Y} have the best *vibes* in the league. I measured them. Not with a tool. With my *heart*."]), { to: 'deac', m: 'smirk', g: 'palm' }],
      ['deac', tk(["Tonight is not a Thursday in *anything*! Tonight is the day it *is*!", "Your *heart* is not a measuring device, Tripp! It's an *organ*!"]), { to: 'tripp', m: 'mad', g: 'wide' }],
      ['tripp', tk(["That's your problem, Deacon. You've always been a slave to the *calendar*.", "And yet it's never once been wrong about the {Y}. Can you say the same, Deacon?"]), { to: 'deac', m: 'flat', g: 'palm' }],
      ['tone', "Y'all, we got a whole show to—", { m: 'open', g: 'palm', cut: true }],
      ['deac', "NOT NOW, TONE!", { to: 'tone', m: 'mad', g: 'slam', sfx: 'slam', rx: { duke: 'shock', tone: 'shock' } }],
      ['duke', ["Somebody bring me some popcorn. This better than the game.", "Don't nobody stop 'em. I ain't seen Deacon this color since '09."], { m: 'laugh', g: 'lean', rx: { tone: 'laugh' } }],
      ['deac', X.pct > Y.pct ? "The {X} are {xr}. The {Y} are {yr}. Those are *numbers*, Tripp. Numbers don't care about your *feelings*!" : X.pct === Y.pct ? "They have the *same record*, Tripp! {xr}! The same! So you picked the {Y} based on *nothing*!" : "Yes, the {Y} have the better record. *I know.* Records lie, Tripp. *I* don't!", { to: 'tripp', m: 'mad', g: 'count' }],
      ['tripp', "And yet here the {Y} are. Being cared about. By me. *Right now*.", { to: 'deac', m: 'smirk', g: 'palm', rx: { duke: 'laugh' } }],
      ['deac', "I have been doing this for *twenty years*, I have forgotten more basketball than you have ever—", { to: 'tripp', m: 'mad', g: 'point', cut: true }],
      ['tripp', "And in twenty years, how many times have you been right about the {Y}?", { to: 'deac', m: 'smirk', g: 'lean' }],
      ['deac', "That's not a real— *that is not a real question*!", { m: 'mad', g: 'wide' }],
      ['tripp', "Then it should be easy to answer.", { m: 'flat', g: 'palm', rx: { tone: 'laugh', duke: 'laugh', deac: 'mad' }, sfx: 'laugh' }],
      ['deac', ["I'm being told in my ear that we are *over time*. I don't *care*! Go to commercial! I'll be right here when we come back! *Still right!*", "Producers are waving at me. I see you. I *SEE* you. I am not *finished*!"], { m: 'mad', g: 'slam', sfx: 'slam', cam: 'deac' }],
      ['tone', "Aight. Aight! Both of y'all. To your corners. Duke, get between 'em.", { m: 'laugh', g: 'wide', cam: 'wide' }],
      ['duke', ["I ain't gettin' between nothin'. I just ate.", "Me? I'm sixty years old, Tone. I'm stayin' *right here* with my popcorn."], { m: 'smile', g: 'shrug', rx: LOL('duke'), sfx: 'laugh' }],
      ['tripp', "For the record, I'm not angry. I'm *correct*. From the outside, they look very similar.", { m: 'smirk', g: 'lean', rx: { deac: 'mad' } }]
    ], v);
    if (!c.bet && !c.m.cone && R.chance(0.7)) {
      say(c, 'deac', "You know what? *Cone.* Right now. The {X} against your {Y}. Loser wears it the whole next show.", v, { to: 'tripp', m: 'mad', g: 'point' });
      say(c, 'tripp', "I was hoping you'd ask. I've been practicing my *gracious winner* face.", v, { to: 'deac', m: 'smirk', g: 'chop', sfx: 'ding' });
      c.bet = { a: 'deac', b: 'tripp', g: pk.h + '-' + pk.a, pa: X.id, pb: Y.id };
    } else say(c, 'deac', "*Receipts*, Tripp. I'll see you after the game.", v, { to: 'tripp', m: 'flat', g: 'point' });
  }

  // ---------------------------------------------------------------- Tripp being Tripp (each one happens once)
  var TRIPP_ODD = {
    doors: [['tripp', "Quick personal update before we go on. I've stopped using doors.", { m: 'smirk', g: 'palm', cam: 'tripp' }], ['deac', "You've *what*?", { to: 'tripp', m: 'shock', g: 'face' }],
      ['tripp', "Windows only. It keeps the body guessing. Doors are for people who've already *decided*.", { m: 'smirk', g: 'lean' }], ['tone', "Bro, this studio is on the *ninth floor*.", { to: 'tripp', m: 'laugh', g: 'point' }],
      ['tripp', "Which is why I've been late.", { m: 'flat', g: 'palm', rx: LOL('tripp'), sfx: 'laugh' }]],
    podcast: [['tripp', "I've started a podcast. It's just me reading box scores. *Backwards*. Episode one is four hours long.", { m: 'smirk', g: 'count', cam: 'tripp' }],
      ['deac', "Who on *earth* is listening to that?", { to: 'tripp', m: 'mad', g: 'wide' }], ['tripp', "Duke.", { m: 'flat', g: 'palm', rx: { tone: 'laugh', deac: 'shock' } }],
      ['duke', "…It's soothin'. I put it on when I can't sleep. Gets me every time. I ain't never heard the end of a single episode.", { m: 'smile', g: 'shrug', rx: LOL('duke'), sfx: 'laugh' }]],
    clock: [['tripp', "I'll be honest with the people at home. I don't believe in the shot clock.", { m: 'flat', g: 'palm', cam: 'tripp' }],
      ['deac', "It's not a *belief*, Tripp! It's a *clock*! It's on the *wall*!", { to: 'tripp', m: 'mad', g: 'wide' }],
      ['tripp', "So is a painting of a horse. I don't believe in that either.", { m: 'smirk', g: 'palm', rx: { tone: 'laugh', duke: 'laugh' } }],
      ['tone', "Man said *horse*. I'm done. I'm *done*, y'all.", { m: 'laugh', g: 'face', rx: LOL('tone'), sfx: 'laugh' }]],
    board: [['tripp', "I diagrammed tonight's big game. Producers, put up my board, please.", { m: 'open', g: 'point', cam: 'wide' }],
      { gfx: { type: 'topic', kicker: "TRIPP'S CHALKBOARD", title: '[A DRAWING OF A DUCK]', sub: "LABELED: 'THE DEFENSE'" } },
      ['deac', "Tripp. That's a duck.", { to: 'tripp', m: 'flat', g: 'face' }], ['tripp', "That's the *defense*.", { m: 'smirk', g: 'palm', rx: { tone: 'laugh', duke: 'laugh' } }],
      ['duke', "It's a real good duck, though. I'll say that. You can tell it's a duck.", { m: 'smile', g: 'shrug', rx: LOL('duke'), sfx: 'laugh' }]],
    mom: [['deac', "Is that a— whose *phone* is that?", { m: 'mad', g: 'wide', cam: 'wide', sfx0: 'ring' }],
      ['tripp', "Sorry. Sorry. It's my mother. I have to take this, she worries.", { m: 'flat', g: 'palm', cam: 'tripp' }],
      ['tripp', "Hi, Mom. …Yes. …I'm on right now. …Yes, the suit. …She says hi to Duke.", { m: 'smile', g: 'tie', rx: { tone: 'laugh' } }],
      ['duke', "Hey, Miss Langley! Tell her I said hey!", { m: 'smile', g: 'wave' }],
      ['deac', "Do *not* take a phone call on my show!", { to: 'tripp', m: 'mad', g: 'slam', sfx: 'slam', rx: { tone: 'laugh', duke: 'laugh' } }],
      ['tripp', { pre: "She's taking the {T} tonight, by the way. She's been better than everyone at this desk this year. Just so you know.", post: "She had the {T} tonight, by the way. Called it before tip-off. She's been better than everyone at this desk this year." }, { m: 'smirk', g: 'lean', rx: LOL('tripp', { deac: 'mad' }), sfx: 'laugh' }]],
    fork: [['tripp', "Something I've changed this year. I eat my cereal with a fork now.", { m: 'flat', g: 'palm', cam: 'tripp' }], ['tone', "Why would you— *why*?", { to: 'tripp', m: 'shock', g: 'wide' }],
      ['tripp', "Control. The milk thinks it's in charge. It isn't.", { m: 'smirk', g: 'chop' }],
      ['tone', "That's the most Tripp sentence ever said on this network. Somebody frame it.", { m: 'laugh', g: 'face', rx: LOL('tone'), sfx: 'laugh' }]],
    horoscope: [['tripp', "My horoscope this morning said I'd 'face a tall opponent.' Tone. I'm *ready*.", { to: 'tone', m: 'smirk', g: 'point', cam: 'left' }],
      ['tone', "Sit down, little man. Your horoscope was talkin' about a *ladder*.", { to: 'tripp', m: 'laugh', g: 'palm', rx: LOL('tone'), sfx: 'laugh' }]],
    ball: [['tripp', "Can I be honest with everyone for a second? I have never actually held a basketball.", { m: 'flat', g: 'palm', cam: 'tripp' }],
      ['deac', "*What?*", { m: 'shock', g: 'wide', cam: 'wide', rx: { tone: 'shock', duke: 'shock' } }],
      ['tripp', "Kidding. …Mostly. I held one once. It was heavier than I wanted it to be. We didn't stay in touch.", { m: 'smirk', g: 'shrug', rx: LOL('tripp'), sfx: 'laugh' }]],
    ft: [['tripp', "My MVP, and hear me out: the free throw. Undefeated when uncontested. Never misses practice. Never asks for a trade.", { m: 'smirk', g: 'count', cam: 'tripp' }],
      ['duke', "Free throws miss all the time! I missed a *bunch*!", { to: 'tripp', m: 'open', g: 'wide' }],
      ['tripp', "That's on you, Duke. The free throw did its part.", { to: 'duke', m: 'flat', g: 'palm', rx: LOL('tripp', { duke: 'shock' }), sfx: 'laugh' }]]
  };
  // ---------------------------------------------------------------- the rest of the desk (each one happens once)
  var DESK_ODD = {
    prompter: [['deac', "And when we come back— 'Deacon: insert something angry here.' …Who *wrote* this?", { m: 'shock', g: 'read', cam: 'deac' }],
      ['tone', "The teleprompter just told on you, bro! They *script* the anger!", { to: 'deac', m: 'laugh', g: 'point', rx: LOL('tone', { deac: 'mad' }), sfx: 'laugh' }],
      ['deac', "The anger is *real*. The prompter is just *organized*.", { m: 'mad', g: 'chop' }],
      ['duke', "I *knew* it! Ain't nobody that mad for free!", { m: 'laugh', g: 'up', rx: LOL('duke'), sfx: 'laugh' }]],
    ringtone: [['tone', "Oh— my bad, my bad, y'all. That's me.", { m: 'open', g: 'palm', cam: 'tone', sfx0: 'tonering' }],
      ['duke', "Hold on. Is your ringtone a highlight of *yourself*?", { to: 'tone', m: 'shock', g: 'point' }],
      ['tone', "Baseline spin, *posterized* a man in '06. Yeah, bro. Every call. Don't act like y'all wouldn't.", { m: 'smirk', g: 'lean', rx: { duke: 'laugh', deac: 'laugh' } }],
      ['tripp', "Mine is the sound of a tennis ball hitting a wall. Over and over. Nobody calls me.", { m: 'flat', g: 'palm', rx: LOL('tripp'), sfx: 'laugh' }],
      ['deac', "*Silence* the phone, Tone.", { to: 'tone', m: 'flat', g: 'face' }]],
    lincoln: [['duke', "Like the great Abraham Lincoln once said: 'Ball don't lie.'", { m: 'open', g: 'up', cam: 'duke' }],
      ['deac', "Lincoln did *not* say that.", { to: 'duke', m: 'flat', g: 'face' }], ['duke', "You wasn't there, Deacon.", { to: 'deac', m: 'smirk', g: 'point', rx: { tone: 'laugh' } }],
      ['tripp', "I've looked into it. There are four hours of the Gettysburg weekend nobody can account for.", { m: 'smirk', g: 'count', rx: { tone: 'laugh', duke: 'laugh' } }],
      ['tone', "Lincoln was six-four, bro. Long arms. He had a *jumper*, I'm just sayin'.", { m: 'laugh', g: 'lean', rx: LOL('tone'), sfx: 'laugh' }]],
    hotmic: [['duke', "—and that's why I don't trust no man with two first names. Like Tripp. Langley? That's a *first* name. That's two first names stacked on top of each other—", { m: 'open', g: 'palm', cam: 'duke', cut: true }],
      ['deac', "Duke. We're on.", { to: 'duke', m: 'flat', g: 'face', cam: 'wide' }], ['duke', "…We on? How long?", { m: 'shock', g: 'shrug' }],
      ['tone', "The whole time, unc. Since 'two first names.'", { to: 'duke', m: 'laugh', g: 'point', rx: LOL('tone', { duke: 'shock' }), sfx: 'laugh' }],
      ['tripp', "For the record, Langley is a *family* name. We had a castle. It was small. It was more of a *shed*.", { m: 'smirk', g: 'palm', rx: LOL('tripp') }]],
    sandwich: [['duke', "Hold on. *Hold on.* Where my sandwich go? I had a sandwich. Right here. Under the desk.", { m: 'shock', g: 'wide', cam: 'wide' }],
      ['tone', "Mm? Mmmhm. Mm-mm.", { m: 'flat', g: 'rest' }], ['deac', "Tone. Your cheeks are *full*, Tone.", { to: 'tone', m: 'laugh', g: 'point', rx: { tripp: 'laugh', duke: 'shock' } }],
      ['tone', "Unc, you left it unattended. That's on you. Them the rules of the *desk*.", { to: 'duke', m: 'smirk', g: 'shrug', rx: { deac: 'laugh', tripp: 'laugh' } }],
      ['duke', "It was *turkey*, Tone! I was savin' it for the fourth quarter!", { to: 'tone', m: 'mad', g: 'slam', sfx: 'slam', rx: LOL('duke') }]]
  };
  function oddBit(c, bank, id, v) { bank[id].forEach(function (r) { if (r.gfx) gfx(c, r.gfx); else say(c, r[0], r[1].pre ? r[1][c.kind] || r[1].pre : r[1], v, r[2]); }); }

  // ---------------------------------------------------------------- the desk brings it back up
  function callbacks(c) {
    var e = eggMem(c.m), d = e.done, out = [], T = c.F.T[c.m.bias.old];
    if (d.ringsFix != null || d.rings != null) out.push([['tone', ["Screen say 'Hall of Famer, period' now. But the people *remember*, unc.", "They took the zero off the screen, unc. Can't take it off the *record*."], { to: 'duke', m: 'laugh', g: 'lean', rx: { deac: 'laugh', tripp: 'laugh' } }],
      ['duke', ["Y'all see the screen? 'Hall of Famer.' *Period.* That's a man who handled his business.", "Cobbler diplomacy, Tone. Look it up."], { m: 'smirk', g: 'tie' }]]);
    if (d['photo-duke'] != null) out.push([['tone', ["Easy, unc. Easy. Don't make me tell the producers to pull up the zoo picture.", "Settle down before I pull the gorilla back up, unc."], { to: 'duke', m: 'laugh', g: 'point', rx: { deac: 'laugh', tripp: 'laugh' } }],
      ['duke', ["Don't you *dare*, Tone.", "That gorilla got more fans than you now, Tone. I checked."], { to: 'tone', m: 'mad', g: 'point' }]]);
    if (d['photo-tone'] != null) out.push([['duke', ["Keep talkin', Tone, and I'mma have 'em put you back in that shoppin' cart.", "Somebody buy Tone the cereal so he stop cryin' in aisle six."], { to: 'tone', m: 'laugh', g: 'point', rx: { deac: 'laugh', tripp: 'laugh' } }],
      ['tone', ["That cart got me banned from two grocery stores, unc. Leave it alone.", "My mama *still* won't let me live that down, and she ain't even in the picture."], { to: 'duke', m: 'flat', g: 'palm' }]]);
    if (d['photo-deac'] != null) out.push([['tripp', ["Careful, Deacon. You're making the chihuahua face.", "Deacon's doing the chihuahua thing again. Somebody get him the little sweater."], { to: 'deac', m: 'smirk', g: 'palm', rx: { tone: 'laugh', duke: 'laugh' } }],
      ['deac', "I do *not* have a chihuahua face!", { to: 'tripp', m: 'mad', g: 'wide', rx: LOL('deac'), sfx: 'laugh' }]]);
    if (d['photo-tripp'] != null) out.push([['tone', ["Somebody throw Tripp a french fry, he been cooin' for a minute.", "Look at him. That's the pigeon face. He found a french fry somewhere."], { to: 'tripp', m: 'laugh', g: 'point', rx: { duke: 'laugh', deac: 'laugh' } }],
      ['tripp', "Pigeons don't coo, Tone. *Doves* coo. Do your research.", { to: 'tone', m: 'flat', g: 'palm' }]]);
    if (d.doze != null) out.push([['tripp', ["I have a stat, and Tone, I need you to stay *awake* for this one.", "Tone, I'm about to say a number. Stay with me. Eyes open."], { to: 'tone', m: 'smirk', g: 'point' }],
      ['tone', ["Then say somethin' worth stayin' awake for, little man.", "I'm wide awake, bro. I drank two coffees just for you. Don't waste 'em."], { to: 'tripp', m: 'smirk', g: 'lean', rx: { duke: 'laugh', deac: 'laugh' } }]]);
    if (d.fight != null) out.push([['tone', ["Y'all two ain't gon' do the thing again tonight, right? Last time they had to roll the credits over Deacon yellin'.", "Deacon, Tripp, look at me. Not tonight. We got a *schedule*."], { m: 'laugh', g: 'palm', cam: 'wide' }],
      ['deac', ["I make no promises. *None.*", "That depends entirely on what Tripp says next."], { m: 'flat', g: 'chop', rx: { tripp: 'smirk' } }]]);
    if (d['odd-mom'] != null) out.push([['tripp', ["My mother texted me on the break. She agrees with Deacon tonight. We're not speaking right now.", "Quick update: my mother is on a heater. She's asked me to stop embarrassing the family on television."], { m: 'flat', g: 'palm' }],
      ['duke', ["Tell Miss Langley I said hey!", "Your mama pick better than you, Tripp. That's a *fact*."], { m: 'smile', g: 'wave', rx: { tone: 'laugh' } }]]);
    if (d.jersey != null && T) out.push([['deac', "Duke, did you ever actually get the {T} jersey off?", { to: 'duke', m: 'smirk', g: 'point', rx: { tone: 'laugh' } }],
      ['duke', ["Took two trainers and a stick of butter, Deacon. Don't bring it up.", "It's in a drawer, restin'. It earned it."], { m: 'flat', g: 'shrug', rx: LOL('duke') }]]);
    return out;
  }

  // ---------------------------------------------------------------- where they go on the show
  // the cold open of the pregame show: true when a moment took it over
  function eggOpen(c, ep, tv, po) {
    var e = eggMem(c.m);
    if (e.done.rings != null && e.done.ringsFix == null && c.ep > e.done.rings && c.ep - e.done.rings <= 12 && (e.force === 'ringsFix' || eggRng(c, 'ringsFix').chance(0.85)) && !c.eggN) {
      eggMark(c, 'ringsFix'); ringsFixBit(c); say(c, 'deac', po ? OPEN_PO : OPEN, tv, { m: 'flat', g: 'point', cam: 'wide' }); return true;
    }
    var J = jerseyGame(c);
    if (typeof process !== 'undefined' && process.env && process.env.JDBG && J) console.log('jersey chance', c.key);
    if (J && eggOk(c, 'jersey', e.n.jersey ? 0.16 : 0.4, { once: false, gap: 24, from: 3 })) { eggMark(c, 'jersey'); jerseyBit(c, ep, tv, po, J); return true; }
    if (eggOk(c, 'rings', 0.035, { from: 6 })) { eggMark(c, 'rings'); ringsBit(c, tv, po); return true; }
    return false;
  }
  // right after the postgame show's first exchange
  function eggPostOpen(c, ep, P) {
    var e = eggMem(c.m);
    if (P.jersey) jerseyPost(c, ep, P);
    if (e.done.rings != null && e.done.ringsFix == null && c.ep > e.done.rings && c.ep - e.done.rings <= 12 && !c.eggN) { eggMark(c, 'ringsFix'); ringsFixBit(c); }
  }
  // the middle of a show, between segments: kind 'pre' | 'post', v = names the lines can use ({T})
  function eggMid(c, v) {
    var e = eggMem(c.m), R = eggRng(c, 'mid'), opts = [];
    var ht = !c.noEgg && !c.eggN ? takeOf(c) : null;   // v29d: your hot take comes first when there is one
    if (ht && R.chance(0.8)) { var n0t = c.beats.length; try { c.eggN = (c.eggN || 0) + 1; takeBit(c, ht); return; } catch (err) { c.beats.length = n0t; c.eggN--; if (typeof console !== 'undefined') console.warn('dynamite take', err); } }
    var pics = ['duke', 'tone', 'deac', 'tripp'].filter(function (w) { return e.done['photo-' + w] == null; });
    if (pics.length) opts.push(['photo', function () {
      var who = e.force && e.force.indexOf('photo-') === 0 ? e.force.slice(6) : R.pick(pics);
      if (!PHOTO[who]) who = pics[0];
      if (!eggOk(c, 'photo-' + who, 0.022, { gap: 0, from: 4 }) || (e.last.photo != null && c.ep - e.last.photo < 14 && e.force !== 'photo-' + who && e.force !== 'photo')) return false;
      eggMark(c, 'photo-' + who); photoBit(c, who); return true;
    }]);
    opts.push(['doze', function () { if (!eggOk(c, 'doze', 0.022, { once: false, gap: 30, from: 6 })) return false; eggMark(c, 'doze'); dozeBit(c); return true; }]);
    if (c.kind === 'pre' && fightGame(c)) opts.push(['fight', function () { if (!eggOk(c, 'fight', 0.045, { once: false, gap: 22, from: 4 })) return false; eggMark(c, 'fight'); fightBit(c); return true; }]);
    var odd = Object.keys(TRIPP_ODD).filter(function (k) { return e.done['odd-' + k] == null; });
    if (odd.length) opts.push(['odd', function () {
      var k = e.force && e.force.indexOf('odd-') === 0 && TRIPP_ODD[e.force.slice(4)] ? e.force.slice(4) : R.pick(odd);
      if (!eggOk(c, 'odd-' + k, 0.035, { from: 3 })) return false; eggMark(c, 'odd-' + k); oddBit(c, TRIPP_ODD, k, v); return true;
    }]);
    var desk = Object.keys(DESK_ODD).filter(function (k) { return e.done['desk-' + k] == null; });
    if (desk.length) opts.push(['desk', function () {
      var k = e.force && e.force.indexOf('desk-') === 0 && DESK_ODD[e.force.slice(5)] ? e.force.slice(5) : R.pick(desk);
      if (!eggOk(c, 'desk-' + k, 0.025, { from: 3 })) return false; eggMark(c, 'desk-' + k); oddBit(c, DESK_ODD, k, v); return true;
    }]);
    var cb = callbacks(c);
    if (cb.length) opts.push(['back', function () {
      if (!eggOk(c, 'back', 0.05, { once: false, gap: 6, from: 0 })) return false;
      var two = R.pick(cb); eggMark(c, 'back'); lines(c, two, { T: c.F.T[c.m.bias.old] ? c.F.T[c.m.bias.old].name : 'old' }); return true;
    }]);
    opts = R.shuffle(opts);
    for (var i = 0; i < opts.length && !c.eggN; i++) { var n0 = c.beats.length; try { opts[i][1](); } catch (err) { c.beats.length = n0; if (typeof console !== 'undefined') console.warn('dynamite moment', opts[i][0], err); } }
  }
  var EGG_IDS = ['rings', 'ringsFix', 'jersey', 'photo', 'photo-duke', 'photo-tone', 'photo-deac', 'photo-tripp', 'doze', 'fight', 'back']
    .concat(Object.keys(TRIPP_ODD).map(function (k) { return 'odd-' + k; })).concat(Object.keys(DESK_ODD).map(function (k) { return 'desk-' + k; }));

  // ------------------------------------------------------------------ public
  // the finished script of the latest pregame and postgame show is kept in the save, so a rewatch (or a reload) plays
  // back exactly what was said the first time, picks and all
  function kept(st, slot, key, make) {
    var m = memOf(st), e = m[slot];
    if (e && e.key === key && e.ep) return e.ep;
    var ep = make();
    if (ep) m[slot] = { key: key, ep: ep };
    return ep;
  }
  var Dyn = {
    CAST: CAST, WHO: WHO, SEATS: ['tone', 'deac', 'tripp', 'duke'],
    // tonight's pregame episode (null when there is no game left). Building it puts the desk's picks on the record.
    pre: function (st, o) {
      var S = SimMod(); if (!S || !st || !st.player) return null;
      var g = S.nextGame(st); if (!g) return null;
      var key = st.season + ':' + st.phase + ':' + g.week;
      if (o && o.seg) return buildPre(st, S, o);
      return kept(st, 'epPre', key, function () { return buildPre(st, S); });
    },
    prepare: function (st) { try { return !!Dyn.pre(st); } catch (e) { if (typeof console !== 'undefined') console.warn('dynamite', e); return false; } },
    // the debrief of the game that was just played (null before a first game)
    post: function (st) {
      var S = SimMod(); if (!S || !st || !st.dyn || !st.dyn.post) return null;
      var key = st.dyn.post.key;
      return kept(st, 'epPost', key, function () { return buildPost(st, S); });
    },
    // v32: the debrief is written right after the game (sim.js), watched or not, so its jokes, takes and the desk's
    // memory move on exactly as if somebody had been watching
    wrap: function (st) { try { return !!Dyn.post(st); } catch (e) { if (typeof console !== 'undefined') console.warn('dynamite', e); return false; } },
    updateLeague: updateLeague,
    league: function (st) { return updateLeague(st, SimMod()); },
    afterGame: afterGame,
    markSeen: function (st, kind) { var m = memOf(st), k = kind === 'pre' ? (m.pre && m.pre.key) : (m.post && m.post.key); if (k) { m.seen[kind] = k; if (kind === 'pre' && m.epPre && m.epPre.ep.deskKey) m.seen.desk = m.epPre.ep.deskKey; eggSeen(m, kind, k); } },
    // v27 the rare moments: their ids, and a debug hook that makes one happen on the next show it fits
    EGGS: EGG_IDS,
    force: function (st, id) { if (!st) return false; var e = eggMem(memOf(st)); e.force = id || null; return !id || EGG_IDS.indexOf(id) >= 0; },
    eggs: function (st) { var e = st && st.dyn && st.dyn.egg; return e ? JSON.parse(JSON.stringify(e)) : null; },
    // what the hub shows: is there an unwatched episode, the desk's records, who owes the cone
    status: function (st) {
      var S = SimMod(); if (!S || !st || !st.player) return null;
      var m = memOf(st), g = S.nextGame(st), key = g ? st.season + ':' + st.phase + ':' + g.week : null;
      var rows = WHO.map(function (w) { var r = m.rec[w]; return { who: w, name: CAST[w].name, color: CAST[w].color, w: r[0], l: r[1], run: m.run[w], all: m.all[w].slice() }; })
        .sort(function (a, b) { var pa = a.w + a.l ? a.w / (a.w + a.l) : 0.5, pb = b.w + b.l ? b.w / (b.w + b.l) : 0.5; return (pb - pa) || (b.w - a.w); });
      return { preKey: key, preSeen: !!key && m.seen.pre === key, postKey: m.post ? m.post.key : null, postSeen: !!m.post && m.seen.post === m.post.key, hasPost: !!(m.post && m.post.my),
        records: rows, cone: m.cone ? m.cone.who : null, episodes: m.eps, me: m.me ? JSON.parse(JSON.stringify(m.me)) : null };
    },
    _segs: SEGS.map(function (s) { return s.id; }).concat('mvp'), _mem: memOf
  };
  if (isBrowser) window.HR.Dynamite = Dyn;
  if (typeof module !== 'undefined' && module.exports) module.exports = Dyn;
})();
