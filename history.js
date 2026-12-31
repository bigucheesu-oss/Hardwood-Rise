// Hardwood Rise — HR.History (v159, Shine: "Add the retired numbers, rewards, record book and also the reference video i saw in
// another game for history"). The league's memory: every team's seasons, the Finals, coaches, the record book and retired numbers.
// It lives in st.league.book and only ever reads the league: no league dice, nothing here changes a game, a rating or a contract.
//   book = { v, from (first season counted), last (last season closed), h: { tid: [[season, w, l, seed, result, playoff w, playoff l]] },
//            co: { tid: [[coach, first season, titles before the book]] }, g / s / c: { stat: [entry] }, f: { tid: { g, s, c } } }
//            r: { season: { tid: [id, ovr, id, ovr...] } } (v160: who was on every team when the season ended, and how good) }
//            k: { season: [[round, a, b, seed a, seed b, wins a, wins b, score a, score b, a at home...]] } (v167: the playoff bracket, game by game.
//               round: 1-3 the conference rounds in bracket order, 4 the Finals, 5 the 7-8 play-in game, 6 the 9-10 game, 7 the game for the 8 seed)
//   entry = [value, player id, name, season, team id, games or opponent, playoffs]. g: one game, s: a season's average, c: a career's total.
//   result: 0 missed, 1 play-in, 2 first round, 3 conference semifinals, 4 conference finals, 5 lost the Finals, 6 champion.
// On a player: p.tn = { tid: [number, seasons, honours points earned there] } decides whose number goes up. On a team: t.rn, the retired numbers.
// An older save opens its book once (`open`) from what it still has: careers on file, champions, honours. Plain JS, no DOM: Node too.
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined';
  var G = 0, STATS = [['pts', 3, 'Points'], ['reb', 5, 'Rebounds'], ['ast', 6, 'Assists'], ['stl', 7, 'Steals'], ['blk', 8, 'Blocks'], ['tpm', 12, 'Threes']];
  var KEEP = { g: 10, s: 10, c: 25, fg: 1, fs: 1, fc: 5 }, SHARE = 0.7;   // a season's average counts from 70% of the games
  // a retired number: honours points earned with the team, [seasons there, points] either way, or its franchise legend. Titles alone
  // don't do it: he needs an honour of his own (All-Star, All-League, MVP, Finals MVP, Defensive Player)
  var RETIRE = { rules: [[5, 20], [10, 14]], max: 30 };
  var nodeHall;
  function hall() { if (isBrowser) return (window.HR && window.HR.Hall) || null; if (nodeHall === undefined) nodeHall = require('./hall.js'); return nodeHall; }
  function news(st, text) { st.news = st.news || []; st.news.unshift({ text: text, t: Date.now() }); if (st.news.length > 30) st.news.length = 30; }
  var nodeSim;
  function sim() { if (isBrowser) return (window.HR && window.HR.Sim) || null; if (nodeSim === undefined) nodeSim = require('./sim.js'); return nodeSim; }
  function team(st, id) { return st.league.teams.filter(function (t) { return t.id === id; })[0] || null; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function played(st) { return (st.schedule && st.schedule.length) || 82; }
  function rows(p) { return (p.cx || []).concat(p.sx ? [p.sx] : []).filter(function (x) { return x && x.r && x.r[G]; }); }
  function num(v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function me(st) { return st.commish ? null : st.player; }

  // ------------------------------------------------------------------ lists: best first, the one who did it first ahead on a tie
  function put(list, e, max, same) {
    for (var i = list.length - 1; i >= 0; i--) if (same && same(list[i], e)) { if (list[i][0] >= e[0]) { if (list[i][0] === e[0]) list[i][2] = e[2]; return false; } list.splice(i, 1); }
    for (i = 0; i < list.length && list[i][0] >= e[0]; i++) { /* find the place */ }
    if (i >= max) return false;
    list.splice(i, 0, e); if (list.length > max) list.length = max;
    return i === 0;
  }
  function at(o, k) { return o[k] || (o[k] = []); }
  function fr(b, tid) { return b.f[tid] || (b.f[tid] = { g: {}, s: {}, c: {} }); }
  var bySeason = function (a, b) { return a[1] === b[1] && a[3] === b[3]; }, byMan = function (a, b) { return a[1] === b[1]; };
  // one man's seasons and career into the book. only: a season (the one that just ended), or null for everything on file
  function addMan(st, b, id, p, only, out) {
    var R = rows(p), S = {}, C = { all: {}, n: 0 }, last = R.length ? R[R.length - 1] : null; if (!last) return;
    R.forEach(function (x) {
      var a = S[x.s] || (S[x.s] = { all: { n: 0, v: {} }, t: {}, g: x.g }), tm = a.t[x.t] || (a.t[x.t] = { n: 0, v: {} }), ct = C[x.t] || (C[x.t] = { n: 0, v: {} });
      C.v = C.v || {}; C.n += x.r[G]; a.all.n += x.r[G]; tm.n += x.r[G]; ct.n += x.r[G]; a.last = x.t;
      STATS.forEach(function (K) { var v = x.r[K[1]]; if (v == null) return; [a.all, tm, ct, C].forEach(function (o) { o.v[K[0]] = (o.v[K[0]] || 0) + v; }); });
    });
    Object.keys(S).forEach(function (s) {
      s = +s; if (only != null ? s !== only : s === st.season && st.phase !== 'offseason') return; var a = S[s], need = Math.ceil(SHARE * (a.g ? 82 : played(st)));
      STATS.forEach(function (K) {
        var k = K[0]; if (a.all.v[k] != null && a.all.n >= need) { if (put(at(b.s, k), [r1(a.all.v[k] / a.all.n), id, p.name, s, a.last, a.all.n], KEEP.s, bySeason) && out) out['s' + k] = 1; }
        Object.keys(a.t).forEach(function (t) { var x = a.t[t]; if (x.v[k] != null && x.n >= need) put(at(fr(b, t).s, k), [r1(x.v[k] / x.n), id, p.name, s, t, x.n], KEEP.fs, bySeason); });
      });
    });
    careers(b, id, p, C, last, S);
  }
  function careers(b, id, p, C, last, S) {
    STATS.forEach(function (K) {
      var k = K[0]; if (C.v && C.v[k]) put(at(b.c, k), [C.v[k], id, p.name, last.s, last.t, C.n], KEEP.c, byMan);
      Object.keys(C).forEach(function (t) { if (t !== 'all' && t !== 'n' && t !== 'v' && C[t].v[k]) put(at(fr(b, t).c, k), [C[t].v[k], id, p.name, last.s, t, C[t].n], KEEP.fc, byMan); });
    });
  }
  function everybody(st, fn) {
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { fn(p.id, p, t); }); });
    ((st.fo && st.fo.pool) || []).forEach(function (p) { fn(p.id, p, null); });
    var m = me(st); if (m) fn('me', m, team(st, m.teamId));
  }

  // ------------------------------------------------------------------ opening the book, once
  function open(st) {
    var L = st.league, b = L.book;
    if (b && b.v) {
      if (!b.r) { b.r = {}; if (b.last === st.season) snap(st, b, true); }   // a book from before v160 starts keeping rosters
      if (!b.k) { b.k = {}; if (b.last === st.season) keep(st, b); }         // and one from before v167 the brackets
      return b;
    }
    b = L.book = { v: 1, from: st.season, last: 0, h: {}, co: {}, g: {}, s: {}, c: {}, f: {}, r: {}, k: {} };
    L.teams.forEach(function (t) { b.h[t.id] = []; coachOf(b, t, st.season); });
    honoursPast(st);
    everybody(st, function (id, p, t) { addMan(st, b, id, p, null); if (id !== 'me' && t) stints(p, t); });
    (L.ret || []).forEach(function (r) { if (r.cx) addMan(st, b, r.id, r, null); });
    // the season the save is in the middle of is not over: it is added, or taken again, when it ends
    // the greats who left before there was a book, by the same rule as everybody after them
    (L.ret || []).forEach(function (r) {
      var t = team(st, r.tid); if (!t || r.why === 'overseas') return;
      if (deserves(t, r, [r.number, r.yrs || 0, legacy(r)])) hang(st, t, r, r.yrs || 0, legacy(r), r.out, true);
    });
    if (L.histSeason === st.season) close(st, true);   // it is summer: the season that just ended still has its bracket
    return b;
  }
  function coachOf(b, t, s) {
    var a = b.co[t.id] || (b.co[t.id] = []), n = t.coach && t.coach.name, x = a[a.length - 1];
    if (n && (!x || x[0] !== n)) a.push([n, s, a.length ? 0 : (t.titles || []).length]);
    return a;
  }
  // Rookie, Defensive Player, Most Improved and Sixth Man trophies of a save's past seasons, from its honour rolls
  var TROPHY = { 0: 'roy', 1: 'dpoy', 2: 'mip', 7: 'smoy' };
  function honoursPast(st) {
    var by = {}; everybody(st, function (id, p) { if (id !== 'me') by[id] = p; }); (st.league.ret || []).forEach(function (r) { by[r.id] = r; });
    rolls(st).forEach(function (e) { Object.keys(TROPHY).forEach(function (i) { (e.honors[i] || []).forEach(function (x) { var p = by[x[0]]; if (p) p[TROPHY[i]] = (p[TROPHY[i]] || 0) + 1; }); }); });
  }
  function rolls(st) { return ((st.player.career && st.player.career.seasons) || []).filter(function (e) { return e.honors; }); }
  // called with this season's ballot, after the winners are known. ids: [[player id]] in the order of the honour roll
  function awards(st, ids) {
    var by = {}; everybody(st, function (id, p) { if (id !== 'me') by[id] = p; });
    Object.keys(TROPHY).forEach(function (i) { (ids[i] || []).forEach(function (id) { var p = by[id]; if (p) p[TROPHY[i]] = (p[TROPHY[i]] || 0) + 1; }); });
  }

  // ------------------------------------------------------------------ retired numbers
  function legacy(p) { return r1(hall().points(p) + (p.fmvp || 0) * 3 + (p.dpoy || 0) * 2); }
  // where he spent his seasons, for a man who was here before the book: his career rows, or the years he has with his team
  function stints(p, t) {
    if (p.tn) return; p.tn = {}; var n = {}, seen = {}, all = 0, pts = legacy(p);
    rows(p).forEach(function (x) { var k = x.s + ':' + x.t; if (seen[k]) return; seen[k] = 1; n[x.t] = (n[x.t] || 0) + 1; });
    n[t.id] = Math.max(p.yrs || 0, 0); Object.keys(n).forEach(function (k) { all += n[k]; }); all = Math.max(all, p.exp || 0, 1);
    Object.keys(n).forEach(function (k) { if (n[k]) p.tn[k] = [p.number, n[k], r1(pts * n[k] / all)]; }); p.tp = pts;
  }
  function deserves(t, p, x) { return !!((t.legend && t.legend.pid === p.id) || (OWN.some(function (k) { return p[k]; }) && RETIRE.rules.some(function (r) { return x[1] >= r[0] && x[2] >= r[1]; }))); }
  var OWN = ['as', 'alg', 'alg2', 'alg3', 'mvp', 'fmvp', 'dpoy'];
  function hang(st, t, p, yrs, pts, s, quiet) {
    t.rn = t.rn || []; if (t.rn.length >= RETIRE.max || t.rn.some(function (r) { return r[1] === p.id; })) return false;
    t.rn.push([p.number, p.id, p.name, s, p.pos, yrs]);
    if (!quiet) news(st, 'RETIRED NUMBER: The ' + t.name + ' raise No. ' + p.number + ' to the rafters for ' + p.name + ' (' + yrs + ' season' + (yrs === 1 ? '' : 's') + ' there). Nobody new wears it again');
    return true;
  }
  // a player is gone for good. An old free agent nobody signed has retired too, whatever his agent says
  function left(st, p, t, why) {
    if (!p || !p.id || p.id === 'me' || (why === 'overseas' && (p.age || 0) < 33)) return 0;
    open(st); if (t) stints(p, t); var n = 0;
    Object.keys(p.tn || {}).forEach(function (tid) {
      var x = p.tn[tid], T = team(st, tid); if (!T || !deserves(T, p, x)) return;
      if (hang(st, T, { id: p.id, name: p.name, pos: p.pos, number: x[0] }, x[1], x[2], st.season)) n++;
    });
    return n;
  }
  // a new season's first news: whose numbers went up over the summer (the offseason's own news has pushed them out by then)
  function summer(st) {
    st.league.teams.forEach(function (t) { (t.rn || []).forEach(function (r) { if (r[3] === st.season - 1) news(st, 'RETIRED NUMBER: The ' + t.name + ' retired No. ' + r[0] + ' for ' + r[2] + ' this summer'); }); });
  }
  // the numbers nobody new gets: { 23: 1 }
  function taken(t) { var o = {}; ((t && t.rn) || []).forEach(function (r) { o[r[0]] = 1; }); return o; }

  // ------------------------------------------------------------------ one game (sim.js `credit`): the single-game records
  function game(st, p, tid, arr, po, opp) {
    var b = st.league && st.league.book; if (!b || p.ghost) return;
    var id = p === st.player ? 'me' : p.id, F = null;
    for (var i = 0; i < STATS.length; i++) {
      var k = STATS[i][0], v = arr[STATS[i][1]]; if (!v) continue;
      var L = b.g[k] || (b.g[k] = []); F = F || fr(b, tid); var f = F.g[k], low = L.length < KEEP.g ? 0 : L[L.length - 1][0];
      if (f && f[0] && v <= f[0][0] && v <= low) continue;
      var was = L[0], e = [v, id, p.name, st.season, tid, opp || null]; if (po) e.push(1);
      put(at(F.g, k), e, KEEP.fg);
      if (v > low && put(L, e, KEEP.g) && was && was[3] < st.season) news(st, 'RECORD BOOK: ' + p.name + ' has ' + v + ' ' + WORD[k] + ' in a game, the most on record (' + (was[1] === id ? 'the old one was his too' : was[2]) + ', ' + was[0] + ')');
    }
  }
  var WORD = { pts: 'points', reb: 'rebounds', ast: 'assists', stl: 'steals', blk: 'blocks', tpm: 'threes' };

  // ------------------------------------------------------------------ the end of a season (sim.js `recordHistory`)
  // late: the book was opened after this season was over, so tenures and honours already have it in them
  function close(st, late) {
    var L = st.league, b = late ? L.book : open(st); if (b.last === st.season) return b; b.last = st.season;
    var pf = st.playoff || {}, B = pf.bracket || {}, res = {}, seed = {}, W = {};
    Object.keys(pf.cseeds || {}).forEach(function (c) { pf.cseeds[c].forEach(function (id, i) { seed[id] = i + 1; if (i >= 6) res[id] = 1; }); });
    [B.r1, B.r2, B.r3, B.final && [B.final]].forEach(function (list, i) {
      (list || []).forEach(function (m) {
        if (!m) return; [['a', 'wa', 'wb', 'seedA'], ['b', 'wb', 'wa', 'seedB']].forEach(function (k) {
          var id = m[k[0]], w = W[id] || (W[id] = [0, 0]); res[id] = i + 2; w[0] += m[k[1]] || 0; w[1] += m[k[2]] || 0; if (m[k[3]]) seed[id] = m[k[3]];
        });
      });
    });
    if (B.champion) res[B.champion] = 6;
    L.teams.forEach(function (t) {
      coachOf(b, t, st.season); if (!((t.w || 0) + (t.l || 0))) return; var w = W[t.id] || [0, 0];
      at(b.h, t.id).push([st.season, t.w, t.l, seed[t.id] || 0, res[t.id] || 0, w[0], w[1]]);
    });
    var c = (L.champions || []).filter(function (x) { return x.season === st.season; })[0], f = B.final;
    if (c && f && f.winner) {
      var ru = f.winner === f.a ? f.b : f.a, T = team(st, c.teamId), U = team(st, ru);
      c.sc = [Math.max(f.wa, f.wb), Math.min(f.wa, f.wb)]; if (T) c.rec = [T.w, T.l, seed[T.id] || 0]; if (U) c.ru = [ru, U.w, U.l, seed[ru] || 0];
    }
    snap(st, b, late); keep(st, b);
    // the record book, and who took what from whom
    var top = {}; ['s', 'c'].forEach(function (g) { STATS.forEach(function (K) { var x = (b[g][K[0]] || [])[0]; if (x) top[g + K[0]] = x.slice(); }); });
    everybody(st, function (id, p, t) {
      addMan(st, b, id, p, st.season);
      if (id === 'me' || !t) return; if (!p.tn) { stints(p, t); return; } if (late) return;
      var now = legacy(p), x = p.tn[t.id] || (p.tn[t.id] = [p.number, 0, 0]); x[0] = p.number; x[1]++; x[2] = r1(x[2] + Math.max(0, now - (p.tp || 0))); p.tp = now;
    });
    if (!late && b.from < st.season) ['s', 'c'].forEach(function (g) {
      STATS.forEach(function (K) {
        var x = (b[g][K[0]] || [])[0], was = top[g + K[0]]; if (!x || !was || (g === 's' ? x[3] !== st.season || x[0] <= was[0] : x[1] === was[1])) return;
        news(st, 'RECORD BOOK: ' + x[2] + (g === 's' ? ' averaged ' + x[0].toFixed(1) + ' ' + WORD[K[0]] + ', the best season on record (' + (was[1] === x[1] ? 'the old one was his too' : was[2]) + ', ' + was[0].toFixed(1) + ')' : ' passes ' + was[2] + ' for the most career ' + WORD[K[0]] + ' (' + num(x[0]) + ')'));
      });
    });
    return b;
  }

  // ------------------------------------------------------------------ v160 (Shine: "when you click on a season let you see ... every team with their
  // records ... it shows you their roster and the overall the players were on that team"). Every roster as the season ends, ratings included.
  // late: summer moves may be done already, so a man counts for the team he last played for. Players no longer on file anywhere are dropped.
  function snap(st, b, late) {
    var R = b.r[st.season] = {}, on = function (tid, id, o) { if (tid && o) (R[tid] = R[tid] || []).push([id, Math.round(o)]); };
    everybody(st, function (id, p, t) {
      if (p.ghost) return; var x = p.sx && p.sx.s === st.season ? p.sx : null;
      on(late ? x && x.t : t && t.id, id, id === 'me' ? sim().ovr(p) : p.ovr);
    });
    Object.keys(R).forEach(function (tid) { R[tid] = [].concat.apply([], R[tid].sort(function (x, y) { return y[1] - x[1]; })); });
    var F = onFile(st); Object.keys(b.r).forEach(function (s) { Object.keys(b.r[s]).forEach(function (tid) {
      var a = b.r[s][tid], o = []; for (var i = 0; i < a.length; i += 2) if (F[a[i]]) o.push(a[i], a[i + 1]); b.r[s][tid] = o;
    }); });
  }
  // everybody the save still knows: in the league, on the market, overseas, retired, or in the college archive
  function onFile(st) {
    var o = {}, C = st.col || {}, F = st.fo || {}; Object.keys(C.ar || {}).forEach(function (id) { var A = C.ar[id]; o[id] = { name: A.n, pos: A.p, number: A.no }; });
    (st.league.ret || []).concat(C.ov || [], F.adds || []).forEach(function (p) { if (p && p.id) o[p.id] = p; });
    everybody(st, function (id, p) { o[id] = p; }); return o;
  }
  // one season's table, best record first. A season from before the book has only the records something else remembers
  function standings(st, s) {
    var b = open(st), c = (st.league.champions || []).filter(function (x) { return x.season === s; })[0] || {}, mine = st.commish ? null : st.player.career.seasons.filter(function (e) { return e.season === s && e.w + e.l > 0; })[0];
    var L = st.league.teams.map(function (t) {
      var x = (b.h[t.id] || []).filter(function (x) { return x[0] === s; })[0], r = x ? x.slice(1, 5) : null;
      if (!r && t.id === c.teamId) r = (c.rec || [null, null, 0]).concat([6]); if (!r && c.ru && c.ru[0] === t.id) r = c.ru.slice(1).concat([5]);
      if ((!r || r[0] == null) && mine && mine.teamId === t.id) r = [mine.w, mine.l, 0, r ? r[3] : null];
      return { team: t, w: r ? r[0] : null, l: r ? r[1] : null, seed: r ? r[2] : 0, res: r ? r[3] : null, pct: r && r[0] != null ? r[0] / (r[0] + r[1]) : -1 };
    });
    return { full: L.every(function (x) { return x.w != null; }), list: L.sort(function (x, y) { return y.pct - x.pct || (y.res || 0) - (x.res || 0) || (x.seed || 99) - (y.seed || 99) || (x.team.city < y.team.city ? -1 : 1); }) };
  }
  // one team's roster at the end of a season, best first. Before v160 nobody kept it: whoever still has his career rows, without ratings
  function roster(st, s, tid) {
    var b = open(st), F = onFile(st), a = b.r[s] && b.r[s][tid], o = [], row = function (p) { return rows(p).filter(function (x) { return x.s === s && x.t === tid; }).slice(-1)[0]; };
    var add = function (id, v) {
      var p = F[id]; if (!p) return; var x = row(p), n = x && x.r[G], w = p.tn && p.tn[tid];
      o.push({ id: id, name: p.name, pos: p.pos || p.position, look: p.look || null, number: w ? w[0] : p.number, ovr: v, g: n || 0, avg: n ? [x.r[3], x.r[5], x.r[6]].map(function (v) { return v == null ? null : v / n; }) : null });
    };
    if (b.r[s]) for (var i = 0; a && i < a.length; i += 2) add(a[i], a[i + 1]);
    else { Object.keys(F).forEach(function (id) { if (row(F[id])) add(id, null); }); o.sort(function (x, y) { return y.avg[0] - x.avg[0]; }); }
    return { list: o, rated: !!b.r[s] };
  }

  // ------------------------------------------------------------------ v167 (Shine: "have a bracket tab when seeing season history to see the bracket
  // from that year"). The whole bracket as the season ends: the play-in, every series and every score. About 1.5 KB a season.
  function keep(st, b) {
    var pf = st.playoff || {}, B = pf.bracket, out = []; if (!pf.fmt || !B || !B.champion) return;
    var add = function (r, m) {
      if (!m || !m.a || !m.b) return; var x = [r, m.a, m.b, m.seedA || 0, m.seedB || 0, m.wa || 0, m.wb || 0];
      (m.g || []).forEach(function (g) { x.push(g[0], g[1], g[2] ? 1 : 0); }); out.push(x);
    };
    Object.keys(pf.pi || {}).forEach(function (c) { var x = pf.pi[c] || {}; add(5, x.s78); add(6, x.s910); add(7, x.s8); });
    [B.r1, B.r2, B.r3].forEach(function (L, i) { (L || []).forEach(function (m) { add(i + 1, m); }); }); add(4, B.final);
    b.k[st.season] = out;
  }
  var PI = { 5: '78', 6: '910', 7: '8' }, PAIRS = [[1, 8], [4, 5], [3, 6], [2, 7]];
  // one season's bracket, in the shape of Sim.playoffView. A season that ended before v167 is put back together from what the book has of it: every
  // playoff team's seed, how far it went and its playoff wins give every series and its score, and nothing else (kept: false, no play-in, no games).
  // A season from before the book: null.
  function bracket(st, s) {
    var b = open(st), S = sim(), K = b.k[s], o = { season: s, confs: {}, final: null, champion: null, kept: !!K }, bad = false;
    S.CONFS.forEach(function (c) { o.confs[c] = { playin: [], r1: [], r2: [], r3: [] }; });
    var mk = function (r, a, b2, sa, sb, wa, wb, g) {
      var A = team(st, a), B = team(st, b2), need = r >= 5 ? 1 : 4, w = wa >= need ? a : wb >= need ? b2 : null; if (!A || !B) return null;
      return { a: A, b: B, seedA: sa, seedB: sb, wa: wa, wb: wb, need: need, pi: PI[r] || null, conf: r === 4 ? null : S.confOf(a), winner: w, done: !!w, games: g, round: r > 4 ? 0 : r };
    };
    if (K) K.forEach(function (x) {
      var g = [], m; for (var i = 7; i + 2 < x.length; i += 3) g.push([x[i], x[i + 1], x[i + 2]]);
      m = mk(x[0], x[1], x[2], x[3], x[4], x[5], x[6], g); if (!m) return;
      if (x[0] === 4) o.final = m; else o.confs[m.conf][x[0] > 4 ? 'playin' : 'r' + x[0]].push(m);
    });
    else {
      var by = {}, ser = function (r, x, y) {   // x and y met in round r: whoever went further won it, and the loser's wins are what he has left
        if (r < 4 && by[x] && by[y] && by[y][3] < by[x][3]) { var z = x; x = y; y = z; }   // the better seed is the home side
        var X = by[x], Y = by[y], w = X && Y ? (X[4] > r + 1 && Y[4] === r + 1 ? x : Y[4] > r + 1 && X[4] === r + 1 ? y : null) : null, n = w ? by[w === x ? y : x][5] - 4 * (r - 1) : -1;
        if (!w || n < 0 || n > 3) { bad = true; return null; }
        return mk(r, x, y, X[3], Y[3], w === x ? 4 : n, w === x ? n : 4, []);
      };
      st.league.teams.forEach(function (t) { var x = (b.h[t.id] || []).filter(function (x) { return x[0] === s; })[0]; if (x && x[4] >= 2 && x[3]) by[t.id] = x; });
      var top = S.CONFS.map(function (c) {
        var at = {}, C = o.confs[c], next = function (L) { var out = []; for (var i = 0; i + 1 < L.length; i += 2) if (L[i] && L[i + 1]) out.push(L[i].winner, L[i + 1].winner); return out; };
        Object.keys(by).forEach(function (id) { if (S.confOf(id) === c) at[by[id][3]] = id; });
        PAIRS.forEach(function (p) { if (at[p[0]] && at[p[1]]) C.r1.push(ser(1, at[p[0]], at[p[1]])); else bad = true; });
        if (bad) return null; var w = next(C.r1); C.r2 = [ser(2, w[0], w[1]), ser(2, w[2], w[3])];
        if (bad) return null; w = next(C.r2); C.r3 = [ser(3, w[0], w[1])];
        return bad ? null : C.r3[0].winner;
      });
      if (!bad && top.length === 2 && top[0] && top[1]) { var hi = by[top[0]][1] >= by[top[1]][1] ? 0 : 1; o.final = ser(4, top[hi], top[1 - hi]); }
      if (bad || !o.final) return null;
    }
    if (!o.final || !o.final.winner) return null;
    o.champion = team(st, o.final.winner); return o;
  }

  // ------------------------------------------------------------------ Coach of the Year: wins, and wins nobody saw coming
  // His record against what a team that good usually wins (the league's own line through ratings and records this season) and
  // against last year's record. The team has to win at least half its games, and nobody votes for last year's winner without a reason.
  function coachVote(st) {
    var b = open(st), T = st.league.teams.filter(function (t) { return t.coach && (t.w || 0) + (t.l || 0) > 0; }), n = T.length; if (!n) return [];
    var pct = function (t) { return t.w / (t.w + t.l); }, mx = 0, my = 0, sxy = 0, sxx = 0;
    T.forEach(function (t) { mx += t.rating / n; my += pct(t) / n; });
    T.forEach(function (t) { sxy += (t.rating - mx) * (pct(t) - my); sxx += (t.rating - mx) * (t.rating - mx); });
    var k = sxx ? sxy / sxx : 0, prev = rolls(st).filter(function (e) { return e.season === st.season - 1; })[0], w0 = prev && prev.honors[8] && prev.honors[8][0], won = w0 ? w0[2] + w0[1] : '';
    return T.map(function (t) {
      var last = (b.h[t.id] || []).slice(-1)[0], was = last ? last[1] / (last[1] + last[2]) : null, p = pct(t), over = p - (my + k * (t.rating - mx));
      return { t: t, over: over, was: was, pct: p, v: 0.35 * p + over + (was == null ? 0 : 0.5 * (p - was)) - (won === t.id + t.coach.name ? 0.08 : 0) };
    }).filter(function (x) { return x.pct >= 0.5; }).sort(function (x, y) { return y.v - x.v || y.pct - x.pct; });
  }

  // ------------------------------------------------------------------ what the screens read
  function tally(H, from, to) {
    var o = { n: 0, w: 0, l: 0, po: 0, fin: 0, ti: 0, pw: 0, pl: 0, best: null, worst: null };
    (H || []).forEach(function (x) {
      if (x[0] < from || x[0] > to) return; var g = x[1] + x[2], q = x[1] / g; o.n++; o.w += x[1]; o.l += x[2]; o.pw += x[5]; o.pl += x[6];
      if (x[4] >= 2) o.po++; if (x[4] >= 5) o.fin++; if (x[4] === 6) o.ti++;
      if (!o.best || q > o.best[1] / (o.best[1] + o.best[2])) o.best = x; if (!o.worst || q < o.worst[1] / (o.worst[1] + o.worst[2])) o.worst = x;
    });
    o.pct = o.w + o.l ? o.w / (o.w + o.l) : 0; o.ppct = o.pw + o.pl ? o.pw / (o.pw + o.pl) : 0; return o;
  }
  // the season being played is in the table too (its wins and losses so far)
  function hist(st, b, t) {
    var H = b.h[t.id] || []; return b.last === st.season || !((t.w || 0) + (t.l || 0)) ? H : H.concat([[st.season, t.w, t.l, 0, 0, 0, 0]]);
  }
  function teams(st) {
    var b = open(st);
    return st.league.teams.map(function (t) {
      var o = tally(hist(st, b, t), 0, 1e9), old = (t.titles || []).filter(function (s) { return !(b.h[t.id] || []).some(function (x) { return x[0] === s; }); }).length;
      o.team = t; o.ti += old; o.fin += old; o.po += old; o.from = b.from; o.rn = (t.rn || []).length; return o;
    }).sort(function (x, y) { return y.ti - x.ti || y.fin - x.fin || y.pct - x.pct || y.w - x.w; });
  }
  function coaches(st) {
    var b = open(st), o = [], coy = {};
    rolls(st).forEach(function (e) { (e.honors[8] || []).forEach(function (x) { coy[x[2] + x[1]] = (coy[x[2] + x[1]] || 0) + 1; }); });
    st.league.teams.forEach(function (t) {
      var a = coachOf(b, t, st.season); a.forEach(function (c, i) {
        var end = a[i + 1] ? a[i + 1][1] - 1 : 1e9, x = tally(hist(st, b, t), c[1], end), now = i === a.length - 1; if (!x.n && !now) return;
        x.name = c[0]; x.team = t; x.now = now; x.look = now ? t.coach.look : null; x.from = c[1]; x.to = now ? st.season : end; x.ti += c[2]; x.fin += c[2]; x.coy = coy[t.id + c[0]] || 0; o.push(x);
      });
    });
    return o.sort(function (x, y) { return y.ti - x.ti || y.coy - x.coy || y.pct - x.pct || y.w - x.w; });
  }
  // champions, latest first. A Finals from before the book has a winner and no more
  function seasons(st) {
    open(st); var by = {}; rolls(st).forEach(function (e) { by[e.season] = e.honors; });
    return (st.league.champions || []).map(function (c) {
      return { season: c.season, team: team(st, c.teamId), rec: c.rec || null, sc: c.sc || null, opp: c.ru ? team(st, c.ru[0]) : null, orec: c.ru ? c.ru.slice(1) : null, fmvp: c.fmvp || null, honors: by[c.season] || null };
    }).filter(function (c) { return c.team; }).reverse();
  }
  // the book, for the league or one team. Careers are up to the minute; a season's average is entered when the season ends
  function records(st, tid) {
    var b = open(st), src = tid ? fr(b, tid) : b, live = { c: {}, f: {} }, o = { stats: STATS.map(function (K) { return [K[0], K[2]]; }), g: src.g, s: src.s, c: {}, from: b.from };
    STATS.forEach(function (K) { var k = K[0]; live.c[k] = (b.c[k] || []).slice(); });
    if (tid) { live.f[tid] = { c: {} }; STATS.forEach(function (K) { live.f[tid].c[K[0]] = (src.c[K[0]] || []).slice(); }); }
    everybody(st, function (id, p) {
      var R = rows(p); if (!R.length) return; var C = { n: 0, v: {} };
      R.forEach(function (x) { if (tid && x.t !== tid) return; C.n += x.r[G]; STATS.forEach(function (K) { if (x.r[K[1]] != null) C.v[K[0]] = (C.v[K[0]] || 0) + x.r[K[1]]; }); });
      var last = R[R.length - 1], to = tid ? live.f[tid].c : live.c;
      STATS.forEach(function (K) { if (C.v[K[0]]) put(to[K[0]], [C.v[K[0]], id, p.name, last.s, tid || last.t, C.n, 0, 1], tid ? KEEP.fc : KEEP.c, byMan); });
    });
    o.c = tid ? live.f[tid].c : live.c; o.on = {}; everybody(st, function (id, p, t) { if (t) o.on[id] = 1; });
    // the best and worst records by a team
    var all = []; st.league.teams.forEach(function (t) { if (!tid || t.id === tid) (b.h[t.id] || []).forEach(function (x) { all.push({ team: t, x: x, pct: x[1] / (x[1] + x[2]) }); }); });
    all.sort(function (x, y) { return y.pct - x.pct || x.x[0] - y.x[0]; }); o.best = all.slice(0, tid ? 1 : 5); o.worst = all.slice().sort(function (x, y) { return x.pct - y.pct || x.x[0] - y.x[0]; }).slice(0, tid ? 1 : 5);
    return o;
  }
  function numbers(st) {
    open(st); return st.league.teams.filter(function (t) { return t.rn && t.rn.length; }).map(function (t) { return { team: t, list: retired(t) }; })
      .sort(function (x, y) { return y.list.length - x.list.length || (x.team.city < y.team.city ? -1 : 1); });
  }
  function retired(t) { return ((t && t.rn) || []).map(function (r) { return { number: r[0], id: r[1], name: r[2], season: r[3], pos: r[4], yrs: r[5] }; }); }
  function teamPage(st, tid) {
    var b = open(st), t = team(st, tid); if (!t) return null;
    var all = teams(st), i = all.map(function (x) { return x.team.id; }).indexOf(tid);
    return { team: t, rank: i + 1, all: all[i], numbers: retired(t), years: hist(st, b, t).slice().reverse(), over: b.last === st.season, rec: records(st, tid) };
  }

  var H = { STATS: STATS, RETIRE: RETIRE, WORD: WORD, open: open, awards: awards, game: game, close: close, left: left, taken: taken, summer: summer, coachVote: coachVote, legacy: legacy,
    teams: teams, coaches: coaches, seasons: seasons, records: records, numbers: numbers, retired: retired, teamPage: teamPage, standings: standings, roster: roster, bracket: bracket, num: num };
  if (isBrowser) { window.HR = window.HR || {}; window.HR.History = H; }
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
