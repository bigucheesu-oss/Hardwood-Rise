// Hardwood Rivals — HR.Compare (v145): who a college or high school player reminds people of (Shine).
// "Based off play style and stats out of high school and in college, so even if a guy's attributes are completely different,
// if they're averaging 27 7 7 and play like LeBron and are around 6'9 and a small forward, they'll get compared to LeBron."
//
// A comparison is three questions, never a rating:
//   numbers  his points, rebounds, assists, steals and blocks a game next to the pro's best seasons (half of it)
//   style    what he likes to do (tendencies.js), next to everybody at his own level, so a kid who is a 55 and a pro who is
//            a 95 can play the same way (three tenths)
//   size     height, weight, wingspan (two tenths). Never more than one position apart
// The pool is every pro with a real role and the retired greats whose numbers are on file. Plain rules on whoever is in the league:
// no names, no fixed lists. It rolls no dice and changes nothing. Plain JS, no DOM: also runs in Node.
//
// v165: "X with a jetpack", "a 6'8\" X", "X that can shoot" (Shine): twist() below. The same player as somebody famous, with one thing better.
//
// API: pool(st)  best(st, k, mode, n) -> [match]  against(st, k, mode, id) -> match  mode(k) -> 'col' | 'hs'  line(k, mode)
//      sign(p, st) -> what hall.js keeps of a retiring great  freeze(st, k, mode) -> [id, name, pct]  fresh()
//      nick(st, list, m, past) gives everybody in the list his k.tw, where one fits
//      match = { e: pool entry, pct, num, sty, size, line, why: [], diff: '' }
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined', mods = {};
  function mod(n, f) { if (isBrowser) return window.HR && window.HR[n]; return mods[n] || (mods[n] = require(f)); }
  function Sim() { return mod('Sim', './sim.js'); }
  function Tend() { return mod('Tend', './tendencies.js'); }
  function TL() { return mod('Tools', './tools.js'); }
  function Co() { return mod('College', './college.js'); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function r1(v) { return Math.round(v * 10) / 10; }
  var PI = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 }, STAT = ['pts', 'reb', 'ast', 'stl', 'blk'], SW = { pts: 1.25, reb: 1, ast: 1.15, stl: 0.35, blk: 0.55 };
  // v is how much a habit says about the way somebody plays. hi / lo: what two players who share it are told
  var STYLE = [
    ['share', 1.4, 'look for the pass first', 'look for their own shot first'], ['iso', 1.1, 'want the ball in isolation', 'play within the offense'], ['shoot3', 1.4, 'shoot a lot of threes', 'rarely shoot threes'], ['shootMid', 0.9, 'live in the mid-range', 'skip the mid-range'],
    ['pullup', 0.8, 'pull up off the dribble', ''], ['contested', 0.5, 'take tough shots', ''], ['fade', 0.4, 'love the fadeaway', ''], ['drive', 1.4, 'attack the rim', 'rarely put it on the floor'], ['finish', 0.7, 'finish through the help', 'drive to find the open man'],
    ['dunk', 0.9, 'dunk everything they can', ''], ['poster', 0.5, 'go at the man at the rim', ''], ['euro', 0.4, 'euro step past the help', ''], ['chain', 0.6, 'string dribble moves together', ''], ['stepback', 0.5, 'step back for the jumper', ''], ['spin', 0.4, 'spin off their man', ''],
    ['post', 1.2, 'score from the post', ''], ['cut', 0.5, 'cut behind the defense', ''], ['crash', 0.9, 'crash the offensive glass', ''], ['push', 0.7, 'push the pace', ''], ['steal', 0.6, 'hunt steals', ''], ['block', 0.9, 'go after every shot at the rim', ''], ['help', 0.6, 'help all over the defense', '']];
  var POSW = ['point guards', 'shooting guards', 'small forwards', 'power forwards', 'centers'];

  // ------------------------------------------------------------------ lines
  function perGame(r) {   // a season total (sim.js STAT_KEYS order) as a line
    var K = Sim().STAT_KEYS, g = r[0] || 1, v = function (k) { return (r[K.indexOf(k)] || 0) / g; };
    return { g: r[0] || 0, min: v('min'), pts: v('pts'), reb: v('reb'), ast: v('ast'), stl: v('stl'), blk: v('blk') };
  }
  function worth(l) { return l.pts + 0.7 * l.reb + 0.9 * l.ast + 1.2 * (l.stl + l.blk); }
  // what a pro is known for: his three best seasons (a season counts from 20 games). A first-year man has this season, from 10
  function known(p) {
    var by = {}, rows = (p.cx || []).concat(p.sx ? [p.sx] : []), all, cur = 0;
    rows.forEach(function (x) { if (!x || !x.r || !x.r[0]) return; var a = by[x.s] = by[x.s] || []; x.r.forEach(function (v, i) { a[i] = (a[i] || 0) + (v || 0); }); });
    if (p.sx && p.sx.r) cur = p.sx.s;
    all = Object.keys(by).map(function (s) { var l = perGame(by[s]); l.s = +s; return l; });
    var L = all.filter(function (l) { return l.g >= 20 && l.min >= 14; }).sort(function (a, b) { return worth(b) - worth(a) || a.s - b.s; }).slice(0, 3);
    if (!L.length) L = all.filter(function (l) { return l.g >= 10 && l.min >= 14 && l.s === cur; });
    if (!L.length) return null;
    var o = { n: L.length, now: L.length === 1 && L[0].s === cur }; STAT.concat('min').forEach(function (k) { o[k] = r1(L.reduce(function (s, l) { return s + l[k]; }, 0) / L.length); });
    return o;
  }
  // a kid's own line: 'hs' his senior year, 'col' this season (from 8 games), or the last one he played
  function line(k, m) {
    if (m === 'hs') return k.hl ? { pts: k.hl[0], reb: k.hl[1], ast: k.hl[2], stl: k.hl[3], blk: k.hl[4] } : null;
    var S = k.S && k.S[0] >= 8 ? k.S : null, X = Co()._, o = null, last = 0, i;
    if (S) o = X.tot(S); else for (i = (k.L || []).length - 1; i >= 0 && !o; i--) if (k.L[i][3] >= 8) { o = X.lineObj(k.L[i]); last = o.s; }
    if (!o || o.min / o.gp < 10) return null;
    return { pts: r1(o.pts / o.gp), reb: r1(o.reb / o.gp), ast: r1(o.ast / o.gp), stl: r1(o.stl / o.gp), blk: r1(o.blk / o.gp), last: last };
  }
  function mode(k) { return k.y && line(k, 'col') ? 'col' : 'hs'; }

  // ------------------------------------------------------------------ style
  function habits(p) { var t = Tend().calc(p); return STYLE.map(function (s) { return t[s[0]]; }); }
  function norm(A) {   // what is usual at a level: [average, spread] of every habit
    return STYLE.map(function (s, i) { var m = 0, v = 0; A.forEach(function (a) { m += a[i] / A.length; }); A.forEach(function (a) { v += (a[i] - m) * (a[i] - m) / A.length; }); return [m, Math.max(4, Math.sqrt(v))]; });
  }
  function lean(a, N) { return a.map(function (v, i) { return clamp((v - N[i][0]) / N[i][1], -2.5, 2.5); }); }
  function alike(a, b) { var s = 0, x = 0, y = 0; a.forEach(function (v, i) { var w = STYLE[i][1]; s += w * v * b[i]; x += w * v * v; y += w * b[i] * b[i]; }); return x && y ? s / Math.sqrt(x * y) : 0; }
  function kidP(k) { var p = Co()._.asP(k); p.attrs = Co()._.dec(k.A); p.traits = { composure: k.tr[0], hustle: k.tr[1], compassion: k.tr[2] }; return p; }
  function p90(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor((a.length - 1) * 0.9)] : 1; }

  // ------------------------------------------------------------------ the pool
  var memo = null;
  function fresh() { memo = null; }
  function key(st) { var g = 0; st.league.teams.forEach(function (t) { g += t.w + t.l; }); return [st.season, st.phase, g, (st.league.ret || []).length, st.col.s, st.col.w, st.col.ph, st.col.pl.length, st.col.hs.length].join(); }
  function honored(r) { return r.hof || (r.pts || 0) >= 5; }
  function pool(st) {
    var id = key(st); if (memo && memo.st === st && memo.id === id) return memo;
    var L = [], young = [], add = function (p, t, l, h, src, leg) {
      var k = p.look || {}; if (PI[p.pos] == null || !k.heightIn) return;
      L.push({ id: p.id, name: p.name, pos: p.pos, no: p.number, look: k, team: t, line: l, hab: h, src: src, leg: leg, hof: !!p.hof, star: !!(p.star || p.superstar || p.as || p.mvp), as: p.as || 0, mvp: p.mvp || 0, p: p });
    };
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { var l = known(p); if (l) add(p, t, l, habits(p), l.now ? 'now' : 'best', !!p.legendOf); else young.push([p, t]); }); });
    ((st.fo && st.fo.pool) || []).forEach(function (p) { var l = known(p); if (l) add(p, null, l, habits(p), 'best', !!p.legendOf); });   // a star without a contract is still a star
    if (st.player && !st.commish && st.player.attrs) { var me = Object.assign({}, st.player, { id: 'me', pos: st.player.position }), ml = known(me); if (ml) add(me, st.league.teams.filter(function (t) { return t.id === me.teamId; })[0], ml, habits(me), ml.now ? 'now' : 'best', !!me.legendOf); }
    if (L.length < 120 && Sim().sketchLines) {   // the first nights of a new league: nobody has numbers yet, so go by the role he has
      var sk = Sim().sketchLines(st); young.forEach(function (x) { var a = sk[x[0].id]; if (a && a.min >= 14) add(x[0], x[1], { pts: a.pts, reb: a.reb, ast: a.ast, stl: a.stl, blk: a.blk, min: a.min }, habits(x[0]), 'soon', !!x[0].legendOf); });
    }
    (st.league.ret || []).forEach(function (r) {
      if (!honored(r)) return; var c = r.cmp, l = c ? c.l : r.cx && known(r), h = c ? c.h : r.attrs ? habits(r) : null; if (!l || !h || h.length !== STYLE.length) return;
      if (c) l = { pts: l[0], reb: l[1], ast: l[2], stl: l[3], blk: l[4] };
      add(r, st.league.teams.filter(function (t) { return t.id === r.tid; })[0], l, h, 'best', true);
    });
    var N = norm(L.length ? L.map(function (e) { return e.hab; }) : [STYLE.map(function () { return 50; })]); L.forEach(function (e) { e.z = lean(e.hab, N); });
    // the levels: what is usual there, and how far its numbers are from the pros' (met only part of the way: 27 a game is 27 a game)
    var C = st.col, every = function (a, n) { var s = Math.max(1, Math.floor(a.length / n)); return a.filter(function (x, i) { return i % s === 0; }); }, ups = L.map(function (e) { return e.line; });
    var lev = function (K, m) {
      var ls = K.map(function (k) { return line(k, m); }).filter(Boolean), up = {};
      STAT.forEach(function (s) { up[s] = ls.length < 40 || ups.length < 20 ? 1 : clamp(Math.pow(p90(ups.map(function (l) { return l[s]; })) / Math.max(0.1, p90(ls.map(function (l) { return l[s]; }))), 0.35), 0.87, 1.15); });
      return { N: norm(every(K, 240).map(function (k) { return habits(kidP(k)); })), up: up };
    };
    var hs = C.hs.length >= 40 ? C.hs : C.pl, col = C.pl.length ? C.pl : C.hs;
    return (memo = { st: st, id: id, L: L, lev: { hs: hs.length ? lev(hs, 'hs') : null, col: col.length ? lev(col, 'col') : null } });
  }

  // ------------------------------------------------------------------ the match
  function setup(st, k, m) {
    var P = pool(st), l = line(k, m), V = P.lev[m]; if (!l || !V) return null;
    var lk = Co()._.decLook(k.lk), q = {}; STAT.forEach(function (s) { q[s] = Math.sqrt(l[s] * V.up[s]); });
    return { P: P, l: l, q: q, z: lean(habits(kidP(k)), P.lev[k.y ? 'col' : 'hs'].N), lk: lk, pi: PI[k.p] };
  }
  function judge(A, e) {
    var d = 0, w = 0, dp = Math.abs(PI[e.pos] - A.pi), B = e.look; STAT.forEach(function (s) { var x = A.q[s] - Math.sqrt(e.line[s]); d += SW[s] * x * x; w += SW[s]; });
    var num = Math.exp(-(d / w) / 0.42), sty = clamp(0.5 + alike(A.z, e.z) * 0.5, 0, 1);
    var a = (A.lk.heightIn - B.heightIn) / 2.6, b = (A.lk.weightLb - B.weightLb) / 34, c = ((A.lk.wingspanIn || A.lk.heightIn) - (B.wingspanIn || B.heightIn)) / 4.2, size = Math.exp(-(a * a * 0.6 + b * b * 0.2 + c * c * 0.2));
    var raw = num * 0.5 + sty * 0.3 + size * 0.2 - dp * 0.07 + (e.leg ? 0.025 : e.star ? 0.015 : 0);   // of two even matches, the one people know
    return { e: e, num: num, sty: sty, size: size, v: raw, pct: Math.round(clamp(raw, 0.05, 0.99) * 100) };
  }
  function best(st, k, m, n) {
    m = m || mode(k); var A = setup(st, k, m); if (!A) return [];
    return A.P.L.filter(function (e) { return Math.abs(PI[e.pos] - A.pi) <= 1 && e.id !== k.id; }).map(function (e) { return judge(A, e); }).sort(function (a, b) { return b.v - a.v || (a.e.id < b.e.id ? -1 : 1); }).slice(0, n || 1).map(function (x) { return tell(A, x, k); });
  }
  // v162: everybody he could have grown up watching, by how much he plays like them (no words, no order)
  function alikes(st, k, m) { var A = setup(st, k, m); return A ? A.P.L.filter(function (e) { return Math.abs(PI[e.pos] - A.pi) <= 1 && e.id !== k.id; }).map(function (e) { return judge(A, e); }) : []; }
  function against(st, k, m, id) {
    var A = setup(st, k, m), e = A && A.P.L.filter(function (x) { return x.id === id; })[0]; return e ? tell(A, judge(A, e), k) : null;
  }
  // the reasons, in words: what they share, and the one thing that is different
  function tell(A, x, k) {
    var e = x.e, why = [], l = A.l, dh = Math.round(A.lk.heightIn) - Math.round(e.look.heightIn), ft = function (i) { i = Math.round(i); return Math.floor(i / 12) + "'" + (i % 12) + '"'; };
    var near = STAT.slice(0, 3).filter(function (s) { return Math.abs(l[s] - e.line[s]) <= Math.max(0.8, e.line[s] * 0.16); }), W = { pts: 'points', reb: 'rebounds', ast: 'assists' };
    if (near.length) why.push('Their ' + (near.length === 3 ? 'points, rebounds and assists' : near.map(function (s) { return W[s]; }).join(' and ')) + ' are close to the same.');
    if (k.p === e.pos) why.push(Math.abs(dh) <= 1 ? 'Both are ' + POSW[A.pi] + ' around ' + ft((A.lk.heightIn + e.look.heightIn) / 2) + '.' : 'Both are ' + POSW[A.pi] + '.'); else if (Math.abs(dh) <= 1) why.push('Both are around ' + ft((A.lk.heightIn + e.look.heightIn) / 2) + '.');
    var S = STYLE.map(function (s, i) { var a = A.z[i], b = e.z[i], hi = a > 0 && b > 0; return { t: hi ? s[2] : a < 0 && b < 0 ? s[3] : '', v: Math.min(Math.abs(a), Math.abs(b)) * s[1], i: i, d: Math.abs(a - b) * s[1], up: a > b }; });
    var say = S.filter(function (s) { return s.t && s.v >= 0.4; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 3); x.say = say.map(function (s) { return s.t; });
    if (say.length) why.push('Both ' + (say.length < 3 ? x.say.join(' and ') : x.say.slice(0, 2).join(', ') + ' and ' + x.say[2]) + '.');
    var df = S.filter(function (s) { return s.d >= 1.3 && STYLE[s.i][2] && say.indexOf(s) < 0; }).sort(function (a, b) { return b.d - a.d; })[0];
    x.diff = df ? (df.up ? k.l : e.name.split(' ').slice(1).join(' ') || e.name) + ' is more likely to ' + STYLE[df.i][2].replace(/their/g, 'his').replace(/they/g, 'he') + '.' : ''; x.why = why; x.line = l;
    // the style chart: the habits that stand out in either of them, on a scale where 50 is usual for the level
    x.bars = S.slice().sort(function (a, b) { return (Math.abs(A.z[b.i]) + Math.abs(e.z[b.i])) * STYLE[b.i][1] - (Math.abs(A.z[a.i]) + Math.abs(e.z[a.i])) * STYLE[a.i][1]; }).slice(0, 5).map(function (s) { var f = function (v) { return Math.round(clamp(50 + v * 19, 3, 97)); }; return { k: STYLE[s.i][0], a: f(A.z[s.i]), b: f(e.z[s.i]) }; });
    return x;
  }
  function freeze(st, k, m) { var b = best(st, k, m, 1)[0]; return b ? [b.e.id, b.e.name, b.pct] : null; }
  // what stays on file when somebody with honours retires: his best seasons and the way he played
  function sign(p) { var l = known(p); if (!l || !p.attrs || PI[p.pos] == null) return null; return { l: STAT.map(function (s) { return l[s]; }), h: habits(p), a: Co().KEYS.map(function (q) { return p.attrs[q]; }).concat(TL().ath(p) + TL().wear(p), p.ovr) }; }   // a: v165, his ratings, for the one thing a kid does better

  // ------------------------------------------------------------------ v165: the same player, with a twist
  // Two things have to be true. He is that pro in everything else (numbers, habits, size, and the two things the pro does best), and one
  // thing sets him apart that the pro never had: bounce, a jumper, five inches, long arms, defense. A skill is read next to everybody at his
  // own level, a pro's next to the pros. Only somebody people know, and only a kid people talk about. No dice; not everybody gets one.
  var KEY = ['layup', 'dunk', 'inside', 'mid', 'three', 'ft', 'dribble', 'pass', 'reb', 'perD', 'intD', 'steal', 'block'], NEED = 0.76;
  function big(pi) { return pi >= 3; }
  // k: the skill (or trait) it is about. not: the habits that are the twist itself, left out when the rest is compared. on: positions. say: # is the pro
  var TWIST = [
    { id: 'jet', k: 'ath', main: 1, not: ['dunk', 'poster', 'finish', 'drive'], say: function () { return ['# with a jetpack', '# with a jetpack', '# with a jetpack', '# with springs in his shoes', '# with a trampoline']; } },
    { id: 'shoot', k: 'three', main: 1, not: ['shoot3', 'pullup', 'stepback', 'shootMid'], say: function () { return ['# that can shoot', '# that can shoot', '# with a jump shot', '# with deep range']; } },
    { id: 'def', k: 'D', main: 1, not: ['steal', 'block', 'help'], say: function (pi) { return big(pi) ? ['# that protects the rim', '# that plays defense'] : ['# that plays defense', '# that can lock you up', '# that guards your best player']; } },
    { id: 'pass', k: 'pass', not: ['share'], say: function (pi) { return pi ? ['# that can pass', '# with a point guard’s vision'] : ['# that can pass', '# with eyes in the back of his head']; } },
    { id: 'handle', k: 'dribble', on: [1, 2, 3, 4], not: ['chain', 'iso', 'stepback', 'pullup'], say: function () { return ['# with a point guard’s handle', '# with a handle']; } },
    { id: 'post', k: 'inside', on: [1, 2, 3, 4], not: ['post', 'fade', 'spin'], say: function () { return ['# with a post game']; } },
    { id: 'reb', k: 'reb', not: ['crash'], say: function (pi) { return big(pi) ? ['# that owns the glass'] : ['# that rebounds like a center']; } },
    { id: 'ft', k: 'ft', on: [3, 4], not: [], say: function () { return ['# that makes his free throws']; } },
    { id: 'motor', k: 'hustle', not: ['crash', 'help'], say: function () { return ['# with a motor', '# that never gets tired']; } },
    { id: 'ice', k: 'composure', not: ['contested'], say: function () { return ['# with ice in his veins']; } }];
  function feet(i) { i = Math.round(i); return i % 12 ? Math.floor(i / 12) + "'" + (i % 12) + '"' : i / 12 + '-foot'; }
  // how far every skill stands out next to what his overall and position promise
  function gifts(at, o, pos, ath, tr) {
    var U = TL().USUAL[pos], z = {}; KEY.forEach(function (n, i) { z[n] = (at[n] - o - U[0][i]) / U[1][i]; });
    z.D = PI[pos] >= 3 ? (z.intD + z.block) / 2 : (z.perD * 2 + z.steal) / 3; z.ath = (ath - (53 + (o - 64) * 0.7)) / 9;
    z.hustle = tr && tr.hustle != null ? (tr.hustle - 50) / 9 : null; z.composure = tr && tr.composure != null ? (tr.composure - 50) / 9 : null; return z;
  }
  function raw(at, pos, ath, tr) { var v = {}; KEY.forEach(function (n) { v[n] = at[n]; }); v.D = PI[pos] >= 3 ? (at.intD + at.block) / 2 : (at.perD * 2 + at.steal) / 3; v.ath = ath; v.hustle = tr && tr.hustle; v.composure = tr && tr.composure; return v; }
  function ranks(A) { var o = {}; TWIST.forEach(function (t) { o[t.k] = A.map(function (v) { return v[t.k]; }).filter(function (v) { return v != null; }).sort(function (a, b) { return a - b; }); }); return o; }
  function pct(a, v) { var i = 0; while (i < a.length && a[i] < v) i++; return a.length ? i / a.length : 0.5; }
  function known2(P) {   // the names people know, with what they are good at
    if (P.fam) return P.fam;
    var T = TL(), top = P.L.map(function (e) { return worth(e.line); }).sort(function (a, b) { return b - a; })[Math.min(89, P.L.length - 1)] || 0, live = [];
    P.L.forEach(function (e) {
      var p = e.p, c = p.cmp && p.cmp.a, at = p.attrs, o = p.ovr, a = null; if (at) a = T.ath(p) + (p.retired ? T.wear(p) : 0); else if (c) { at = {}; KEY.forEach(function (n, i) { at[n] = c[i]; }); a = c[13]; o = c[14]; }
      if (!at) return; e.g = gifts(at, o - (p.ib || 0), e.pos, a, p.traits); if (!p.retired) { e.raw = raw(at, e.pos, a, p.traits); live.push(e.raw); } else e.old = raw(at, e.pos, a, p.traits);   // a retired man's ratings are the ones he left with
    });
    var R = P.R = ranks(live), D = live.map(function (v) { return v.dunk; }).sort(function (a, b) { return a - b; }); P.L.forEach(function (e) { if (e.raw) { e.pc = {}; TWIST.forEach(function (t) { e.pc[t.k] = e.raw[t.k] == null ? 1 : pct(R[t.k], e.raw[t.k]); }); if (pct(D, e.raw.dunk) > 0.78) e.pc.ath = 1; } if (e.g) e.sig = KEY.filter(function (n) { return n !== 'ft' && e.g[n] >= 0.5; }).sort(function (a, b) { return e.g[b] - e.g[a]; }).slice(0, 2); });
    P.top = top; return (P.fam = P.L.filter(function (e) { return e.leg || e.star || e.as || e.mvp || worth(e.line) >= top; }));
  }
  function talked(k, m) { return (m === 'hs' ? k.h : Math.max(k.s2 || 0, (k.h || 0) - 2)) >= 6; }
  function twists(st, k, m, old) {   // every one that fits, best first: { e, t, v, text }
    var A = setup(st, k, m); if (!A) return []; var P = A.P, C = st.col, F = known2(P), T = TL(), X = Co()._, V = P.lev[m], kp = kidP(k), ath = T.ath(kp), me = gifts(kp.attrs, k.o, k.p, ath, kp.traits), mv = raw(kp.attrs, k.p, ath, kp.traits), body = T.build(kp), out = [], seed = Co().D.hash(k.id + m);
    if (!V.pc) V.pc = ranks((m === 'hs' && C.hs.length >= 40 ? C.hs : C.pl).filter(function (q) { return talked(q, m); }).map(function (q) { var p = kidP(q); return raw(p.attrs, q.p, T.ath(p), p.traits); }));
    if (V.mid == null) V.mid = V.pc.ath[V.pc.ath.length >> 1] || 50; if (!old) me.ath = (ath - V.mid) / 9;   // a kid's legs next to other kids'
    var pc = {}; TWIST.forEach(function (t) { pc[t.k] = pct((old ? P.R : V.pc)[t.k], mv[t.k]); });
    var hi = TWIST.filter(function (t) { return pc[t.k] >= 0.75 && me[t.k] >= 0.5 && (t.k !== 'ath' || me.dunk >= -0.3) && (!t.on || t.on.indexOf(A.pi) >= 0); }), H = A.lk.heightIn, W = A.lk.wingspanIn || H + 4;
    F.forEach(function (e) {
      if (e.id === k.id || old && !(e.leg || (e.p.age || 0) >= old)) return;
      var dp = Math.abs(PI[e.pos] - A.pi), L = e.look, dh = Math.round(H) - Math.round(L.heightIn), dw = Math.round(W) - Math.round(L.wingspanIn || L.heightIn + 4), lb = A.lk.weightLb - L.weightLb, j; if (dp > 2 || dh < -3) return; j = judge(A, e); if (j.num < 0.4) return;
      if (e.g && e.sig.some(function (n) { return me[n] < -0.1; })) return;   // what the pro is known for, he has to have
      var put = function (id, not, size, add, text) {
        var z = A.z, y = e.z; if (not.length) { z = z.slice(); y = y.slice(); STYLE.forEach(function (s, i) { if (not.indexOf(s[0]) >= 0) z[i] = y[i] = 0; }); }
        var sty = clamp(0.5 + alike(z, y) * 0.5, 0, 1), v = j.num * 0.4 + sty * 0.4 + size * 0.2 - dp * 0.06; if (v < NEED || sty < 0.6) return;
        out.push({ e: e, id: id, v: v + clamp(add, 0, 1) * 0.16 + (e.leg || e.mvp ? 0.05 : e.star ? 0.03 : 0) + clamp((worth(e.line) - P.top) / 15, 0, 1) * 0.05, text: text.replace('#', function () { return e.name; }) });
      };
      if (dp <= 1 && Math.abs(dh) <= 2) hi.forEach(function (t) {
        if (!e.g || e.g[t.k] == null || e.g[t.k] > -0.1 || (e.pc ? e.pc[t.k] > 0.55 : e.g[t.k] > -0.5 || e.old[t.k] > (t.k === 'ath' ? 99 : 62) || t.k === 'ath' && e.old.dunk > 62) || me[t.k] - e.g[t.k] < 1.2) return;
        var w = t.say(A.pi); put(t.id, t.not, j.size, (me[t.k] - e.g[t.k] - 1.2) / 2.5 + (pc[t.k] - 0.75) + (t.main ? 0.3 : 0), w[seed % w.length]);
      });
      if (dh >= 3) put('tall', ['block', 'post'], 1, (dh - 2) / 5, 'A ' + feet(H) + ' #');
      if (dp <= 1 && Math.abs(dh) <= 2 && dw >= 5 && W - H >= 6) put('long', ['steal', 'block'], 1, (dw - 4) / 5, '# with a ' + feet(W) + ' wingspan');
      if (dp <= 1 && Math.abs(dh) <= 2 && lb >= 24 && body >= 70) put('strong', ['post', 'crash'], 1, (lb - 18) / 40, seed % 2 ? 'A ' + Math.round(A.lk.weightLb / 5) * 5 + '-pound #' : '# in a linebacker’s body');
    });
    return out.sort(function (a, b) { return b.v - a.v || (a.text < b.text ? -1 : 1); });
  }
  // everybody in a list, the biggest names first: k.tw = [out of high school, in college], each [pro id, kind, words] or 0. One pro is not the answer
  // for a whole class, a kid is not told the same thing twice, and what scouts already say about him sticks as long as it still fits.
  // old(k): only pros at least that old (for players who are already in the league)
  function nick(st, list, m, old) {
    var i = m === 'hs' ? 0 : 1, used = {}, kinds = {}, n = 0; list.forEach(function (k) { var w = k.tw && k.tw[i]; if (w) used[w[0]] = (used[w[0]] || 0) + 1; });
    list.filter(function (k) { return talked(k, m) && line(k, m); }).sort(function (a, b) { return (i ? (b.s2 || 0) - (a.s2 || 0) : 0) || b.h - a.h || (a.id < b.id ? -1 : 1); }).forEach(function (k) {
      var was = k.tw && k.tw[i], oth = k.tw && k.tw[1 - i], b = null; n++; if (was) used[was[0]]--;
      twists(st, k, m, old && old(k)).forEach(function (x) {
        if (oth && oth[0] === x.e.id && oth[1] === x.id || (used[x.e.id] || 0) >= 6) return;
        x.s = x.v - (used[x.e.id] || 0) * 0.1 - (kinds[x.id] || 0) / n * 0.3 - (oth && oth[1] === x.id ? 0.04 : 0) + (was && was[0] === x.e.id && was[1] === x.id ? 0.12 : 0); if (!b || x.s > b.s) b = x;
      });
      if (!b) { if (was) used[was[0]]++; return; } used[b.e.id] = (used[b.e.id] || 0) + 1; kinds[b.id] = (kinds[b.id] || 0) + 1; if (!k.tw) k.tw = [0, 0]; k.tw[i] = [b.e.id, b.id, b.text];
    });
  }

  var Cmp = { pool: pool, best: best, alikes: alikes, against: against, line: line, mode: mode, known: known, freeze: freeze, sign: sign, nick: nick, twists: twists, fresh: fresh, STYLE: STYLE };
  if (isBrowser) { window.HR = window.HR || {}; window.HR.Compare = Cmp; }
  if (typeof module !== 'undefined' && module.exports) module.exports = Cmp;
})();
