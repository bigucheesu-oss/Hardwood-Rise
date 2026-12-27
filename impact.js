// v138 (Shine: "the highest overall doesn't mean the best player in the league, overall should be affected by performance a
// lot ... add an attribute called intangibles which is based off of stats, consistency, plus minus, and record and impact on
// the team"). INTANGIBLES is the 14th rating: nobody sets it and nobody trains it, the games do.
//   70 is a man who gives his team exactly what his ratings promise. Every PER_OVR (5) points above or below is a point of
//   overall. So overall = what he can do (the 13 ratings) + what it is worth on the floor (this).
// It reads four things from the season's games, all measured against the league as it is that night, never against a name:
//   PRODUCTION   his stats next to what the league gets out of a player with his ratings, minute for minute
//                (a star next to other stars is asked for fewer shots, so less is expected of him: see LESS)
//   WINNING      his team's record in the games he played, times how big a part of that team he is
//   PLUS-MINUS   the score while he is on the floor
//   CONSISTENCY  how much his nights go up and down, next to other men who produce as much
// A few games say little: the rating he brought into the season gives way as the minutes add up (EV_MIN).
// The results never feed back into who wins: a team's strength is its ratings (Sim's `skill`), so a hot team can't snowball.
// Coaches and GMs go by `eye`: ratings, plus all of the above, plus his stats once more. See CONTRACT-v138-intangibles.md.
// Pure module: no DOM, no save access, no dice of its own.
(function (root) {
  'use strict';
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function r2(v) { return Math.round(v * 100) / 100; }
  var PAR = 70, PER_OVR = 5, LO = 25, HI = 99, EV_MIN = 450, PO_W = 1.5;
  // how far each part can carry him, in points of Intangibles
  var PRO = { k: 2, lo: -20, hi: 17 }, WIN = { up: 18, dn: 5, hi: 19, bend: 1.25 }, PM = { up: 0.75, dn: 0.45, lo: -5, hi: 6, usual: 0.25 }, CON = { k: 9, cap: 4 };
  var PER_MIN = 0.75, PER_GAME = 0.3;   // production: how much is minute for minute, and how much what he gives a night (a 92 who plays 17 minutes isn't giving a 92's)
  var STAR_SHARE = 0.2;    // a man who is a fifth of his team's production gets all the credit (or the blame) for its record
  var EYE_K = 0.45, EYE_CAP = 4;   // the extra weight a coach or a GM puts on the stat sheet, in OVR points
  // a season's games so far, kept on the player as p.im: [season, games, average impact a game, its spread (sum of squares),
  // minutes, plus-minus, wins, the Intangibles and the eye he brought into the season, v139: how much of the offence he gives up
  // to the other stars, 0-0.4 a game]. Everything as in a 48-minute game.
  var S = 0, N = 1, M = 2, V = 3, T = 4, D = 5, W = 6, P0 = 7, E0 = 8, F0 = 9, W0 = 10;   // v142: W0 is what he was worth (`worth`) when the season began, null for a man with no season behind him
  // v139 (Shine: "super teams should be super, they shouldn't make players suck"): of what a man gives up to play with other
  // stars, this much is not held against him. The rest is: the numbers still have to come from somewhere
  var LESS = 0.65;

  // one man's box score as one number (the award votes read the same one)
  function impact(a) { return a.pts + 0.7 * a.reb + 1.25 * a.ast + 2 * (a.stl + a.blk) - a.tov - 0.35 * (a.fga - a.fgm); }
  function fresh(p, season, F, pos) { return [season, 0, 0, 0, 0, 0, 0, p.itg == null ? PAR : p.itg, p.eye || 0, 0, p.im && p.im[T] ? r2(worth(p.im, F, pos)) : null]; }
  function mine(p, season, F, pos) { if (!p.im || p.im[S] !== season) p.im = fresh(p, season, F, pos); return p.im; }
  // book one game. g: { line, k (48 minutes over the length it was played at), pm, win, po, less, fit, pos }
  function log(p, season, g) {
    var c = mine(p, season, g.fit, g.pos), w = g.po ? PO_W : 1, x = impact(g.line) * g.k, d = x - c[M];
    c[N] = r2(c[N] + w); c[M] = r2(c[M] + d * w / c[N]);
    c[V] = r2(c[V] + w * d * (x - c[M]) / Math.max(1, g.k));   // a short game swings more by itself: that is not on him
    c[T] = Math.round(c[T] + w * g.line.min * g.k); c[D] = r2(c[D] + w * g.pm * Math.sqrt(g.k)); if (g.win) c[W] = r2(c[W] + w);
    c[F0] = Math.round(((c[F0] || 0) + ((g.less || 0) - (c[F0] || 0)) * w / c[N]) * 1000) / 1000;
  }

  // ---- what the league gets out of a player, from the season so far: impact per 36 minutes = a + b x + c x^2 + d (g - gm),
  // x = his ratings, g = how much of them is offence. `f` is that, plus what a team produces a game and how much nights swing.
  var STD = { b: [21.5, 7.9, 1.1, 2.6], ng: [16.5, 12.5, 1.5], gm: -0.35, tm: 153, sw: 1.1, pos: {}, per: { PG: 25.5, SG: 23, SF: 21.7, PF: 21.8, C: 21.9 } }, STD_MIN = 15000;
  function solve(A, y) {   // by elimination
    var n = y.length, i, j, k;
    for (i = 0; i < n; i++) {
      var m = i; for (j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j;
      var t = A[i]; A[i] = A[m]; A[m] = t; t = y[i]; y[i] = y[m]; y[m] = t;
      if (Math.abs(A[i][i]) < 1e-9) return null;
      for (j = i + 1; j < n; j++) { var f = A[j][i] / A[i][i]; for (k = i; k < n; k++) A[j][k] -= f * A[i][k]; y[j] -= f * y[i]; }
    }
    for (i = n - 1; i >= 0; i--) { for (k = i + 1; k < n; k++) y[i] -= A[i][k] * y[k]; y[i] /= A[i][i]; }
    return y;
  }
  function asked(c) { return 1 - LESS * (c[F0] || 0); }
  function high(x) { return Math.max(0, x - 0.5); }
  function posPar(F, pos, x) { var q = F.pos[pos]; return !q ? 0 : typeof q === 'number' ? q : q[0] + q[1] * high(x); }   // (a number: a save from before v139, until its next night)
  function posLean(F, pos) { var q = F.pos[pos]; return q && q[2] || 0; }
  function spread(m) { return 1.7 + 0.136 * Math.max(0, m); }   // the usual swing of a man's nights around his average
  // list: [{ p, skill, off, pos }], everybody in the league
  function fit(list, season) {
    var A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], y = [0, 0, 0, 0], rows = [], tm = 0, gs = 0, tot = 0, sd = 0, sx = 0, i, j;
    list.forEach(function (q) {
      var c = q.p.im; if (!c || c[S] !== season || c[T] < 1) return;
      var ask = asked(c);   // the curve is what he would do with a team of his own
      rows.push([c[T], c[M] * c[N] / c[T] * 36 / ask, (q.skill - 75) / 10, (q.off - q.skill) / 10, q.pos, c[M] / ask, c[N]]); tm += c[T]; gs += c[T] * (q.off - q.skill) / 10; tot += c[M] * c[N];
      if (c[N] >= 8) { sd += Math.sqrt(c[V] / (c[N] - 1)); sx += spread(c[M]); }
    });
    if (tm < 2000 || rows.length < 20) return STD;
    var gm = gs / tm, own = tm / (tm + STD_MIN), hold = [1, 1, 1, 1];
    rows.forEach(function (r) {
      var f = [1, r[2], r[2] * r[2], r[3] - gm];
      for (i = 0; i < 4; i++) { y[i] += r[0] * f[i] * r[1]; for (j = 0; j < 4; j++) A[i][j] += r[0] * f[i] * f[j]; }
    });
    // the usual curve holds it still while there are only a few nights to go by
    for (i = 0; i < 4; i++) { A[i][i] += STD_MIN * hold[i]; y[i] += STD_MIN * hold[i] * STD.b[i]; }
    var b = solve(A, y); if (!b) return STD;
    // one box score number is a little kinder to some positions: a man is measured against his own. v139: and a star against
    // the stars at his own (the second number, from 80 up): a great wing does a bit of everything and a great point guard
    // fills the sheet, so with one number for a whole position the best point guards always came out ahead
    var ps = {}; rows.forEach(function (r) {
      var q = ps[r[4]] || (ps[r[4]] = [STD_MIN / 5, 0, STD_MIN / 12, 0, 0, 0]), h = high(r[2]), e = r[1] - b[0] - b[1] * r[2] - b[2] * r[2] * r[2] - b[3] * (r[3] - gm);
      q[0] += r[0]; q[1] += r[0] * h; q[2] += r[0] * h * h; q[3] += r[0] * e; q[4] += r[0] * e * h; q[5] += r[0] * (r[3] - gm);
    });
    Object.keys(ps).forEach(function (k) { var q = ps[k], d = q[0] * q[2] - q[1] * q[1]; ps[k] = [r2((q[3] * q[2] - q[4] * q[1]) / d), r2((q[0] * q[4] - q[1] * q[3]) / d), r2(q[5] / q[0])]; });   // the third: how much of a scorer the position is, next to the league
    // v142: what an ordinary 36 minutes at each position gives this season, whoever plays them
    var per = {}; Object.keys(STD.per).forEach(function (k) { per[k] = [STD.per[k] * STD_MIN / 5, STD_MIN / 5]; });
    list.forEach(function (q) { var c = q.p.im, x = per[q.pos]; if (x && c && c[S] === season && c[T] >= 1) { x[0] += c[M] * c[N] * 36; x[1] += c[T]; } });
    Object.keys(per).forEach(function (k) { per[k] = r2(per[k][0] / per[k][1]); });
    // and what men with his ratings give in a night, with the minutes they get
    var B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], z = [0, 0, 0], H = STD_MIN / 25;
    rows.forEach(function (r) { var f = [1, r[2], r[2] * r[2]]; for (i = 0; i < 3; i++) { z[i] += r[6] * f[i] * r[5]; for (j = 0; j < 3; j++) B[i][j] += r[6] * f[i] * f[j]; } });
    for (i = 0; i < 3; i++) { B[i][i] += H; z[i] += H * STD.ng[i]; }
    var ng = solve(B, z) || STD.ng;
    return { b: b.map(r2), ng: ng.map(r2), gm: r2(gm), tm: r2(STD.tm + (tot / (tm / 240) - STD.tm) * own), sw: r2(sx > 60 ? clamp(sd / sx, 0.5, 2) : STD.sw), pos: ps, per: per };
  }
  // what a man with these ratings usually puts up in 36 minutes. Half of the difference between a scorer and a stopper is
  // forgiven: nobody asks the defensive specialist for twenty a night, but stats are still stats (v139: the difference to the
  // others at his position. It used to be the difference to the league, which gave every point guard some of it for free)
  function par(F, skill, off, pos) { var x = (skill - 75) / 10, b = F.b, g = posLean(F, pos); return Math.max(6, b[0] + b[1] * x + b[2] * x * x + b[3] * (g + 0.5 * ((off - skill) / 10 - F.gm - g)) + posPar(F, pos, x)); }

  // the season read back: { itg, eye, ev, parts: { pro, win, pm, con } (points of Intangibles), got, par, pct, pm, share }
  function read(p, season, F, skill, off, pos) {
    var c = p.im;
    if (!c || c[S] !== season || c[T] < 1) return { itg: p.itg == null ? PAR : p.itg, eye: p.eye || 0, ev: 0, parts: { pro: 0, win: 0, pm: 0, con: 0 } };
    var ask = asked(c), n = c[N], got = c[M] * n / c[T] * 36, exp = par(F, skill, off, pos) * ask, mpg = c[T] / n, role = clamp(mpg / 28, 0.35, 1);
    var over = got - exp, pct = c[W] / n, pm = c[D] / n, share = c[M] / F.tm, credit = clamp(share / STAR_SHARE, 0.1, 1);
    var sx = (skill - 75) / 10, night = c[M] - (Math.max(4, F.ng[0] + F.ng[1] * sx + F.ng[2] * sx * sx) + (posPar(F, pos, sx) + F.b[3] * posLean(F, pos)) * mpg / 36) * ask;
    var pro = clamp((over * PER_MIN * role + night * PER_GAME) * PRO.k, PRO.lo, PRO.hi);
    var x = (pct - 0.5) * 4, win = (x > 0 ? Math.min(WIN.hi, WIN.up * Math.pow(x, WIN.bend)) : Math.max(-WIN.dn, x * WIN.dn)) * credit;   // a great record is worth much more than a good one
    var above = pm - (skill - 75) * PM.usual, on = clamp(above * (above > 0 ? PM.up : PM.dn), PM.lo, PM.hi);   // a star is expected to win his minutes
    var con = n >= 5 ? clamp((1 - Math.sqrt(c[V] / (n - 1)) / (spread(c[M]) * F.sw)) * CON.k, -CON.cap, CON.cap) * role : 0;
    var ev = c[T] / (c[T] + EV_MIN), raw = PAR + pro + win + on + con;
    var itg = clamp(c[P0] + (raw - c[P0]) * ev, LO, HI);
    // the coach's and the GM's number is the whole of it, not rounded, and the stat sheet once more
    var eye = c[E0] + ((raw - PAR) / PER_OVR + clamp(over * EYE_K, -EYE_CAP, EYE_CAP) * role - c[E0]) * ev;
    return { itg: Math.round(itg), eye: Math.round(eye * 10) / 10, ev: ev, parts: { pro: pro, win: win, pm: on, con: con },
      got: got, par: exp, ask: ask, pct: pct, pm: pm, share: share, g: n, mpg: mpg };
  }
  // ---- v142 (Shine: "make the best players ranking not by overall but from highest chance to win ... like the best players
  // without attributes"): put him on an average team, play an average team: how often do they win? Only his results are
  // read: his box scores next to an ordinary man at his position in the same minutes, the score while he is on the floor, and
  // his team's record times his part in it. No rating is looked at, his overall and Intangibles included.
  // The weights: 7,300 player seasons of generated leagues, against what each man really adds to an average team there.
  // (box scores alone explain 60% of it, all three 75%; of the mixes that do as well, this is the one that leans on wins the most.)
  // `worth` is in the points a team's strength is measured in, 0 = the average starter.
  var WORTH = { box: 0.12, pm: 0.15, win: 5, at: -0.32 }, ODDS = 7.8, LEAN_G = 15;
  function worth(c, F, pos) {
    var n = c[N], per = (F && F.per || STD.per)[pos] || 22.8, tm = F && F.tm || STD.tm;
    return WORTH.box * (c[M] - per * c[T] / n / 36) + WORTH.pm * c[D] / n + WORTH.win * (c[W] / n - 0.5) * clamp(c[M] / tm / STAR_SHARE, 0, 1) + WORTH.at;
  }
  // a man nobody has seen play yet: a guess from his ratings, gone after LEAN_G games
  function guess(skill) { var x = (skill - 75) / 10, h = Math.max(0, x); return clamp(0.925 * x + 0.247 * x * x + 0.731 * h * h - 0.406, -1.5, 4.5); }
  // { v, pct (0-100), g, pm, wp, from: 'now' | 'last' (no game yet this season: his last one) | 'guess' }
  function winning(p, season, F, skill, pos) {
    var c = p.im, v, from = 'now', on = c && c[T] >= 1;
    if (!on) { v = guess(skill); from = 'guess'; }
    else {
      v = worth(c, F, pos);
      if (c[S] !== season) from = 'last';
      var was = c[W0] != null, lean = EV_MIN * (was ? 1 : Math.max(0, 1 - c[N] / LEAN_G));   // a few games say little
      v = (v * c[T] + (was ? c[W0] : guess(skill)) * lean) / (c[T] + lean);
    }
    return { v: v, pct: 100 / (1 + Math.exp(-v / ODDS)), g: on ? c[N] : 0, pm: on ? c[D] / c[N] : 0, wp: on ? c[W] / c[N] : 0, from: from };
  }
  function bonus(itg) { return itg == null ? 0 : Math.round((itg - PAR) / PER_OVR); }

  // ---- plus-minus of a simmed game. lines: one team's box score, margin: what it won (or lost) by, dice: 0..1.
  // The five on the floor share every point, so a team's numbers add up to five times the margin. A man's own part is his
  // minutes, how well he played next to his teammates, and the luck of who he was out there with (starters move together).
  function plusMinus(lines, margin, dice, skillOf) {
    var on = lines.filter(function (L) { return L.min > 0; }), tot = 0; lines.forEach(function (L) { L.pm = 0; });
    on.forEach(function (L) { tot += L.min; }); if (!tot) return;
    var G = tot / 5, len = G / 48, gs = function () { return (dice() + dice() + dice() + dice() - 2) * 1.73; }, unit = gs() * 3.2 * Math.sqrt(len), aq = 0, sk = 0;
    var p36 = function (L) { return impact(L) / L.min * 36; };
    on.forEach(function (L) { aq += impact(L) * 36; sk += skillOf(L.pl) * L.min; }); aq /= tot; sk /= tot;
    var sum = 0, out = on.map(function (L) {
      var s = L.min / G, own = clamp((p36(L) - aq) * 0.28 + (skillOf(L.pl) - sk) * 0.2, -7, 8) * s * len;
      var v = margin * s + own + (L.gs ? unit : -unit * 1.9) * s + gs() * 7 * Math.sqrt(Math.max(0, s * (1 - s)) * len);
      sum += v; return v;
    });
    var fix = (5 * margin - sum) / tot, left = 5 * margin;
    out = out.map(function (v, i) { return v + fix * on[i].min; });
    var whole = out.map(Math.round); whole.forEach(function (v) { left -= v; });
    var order = on.map(function (L, i) { return i; }).sort(function (a, b) { return on[b].min - on[a].min; });
    for (var i = 0; left !== 0 && i < 400; i++) { whole[order[i % order.length]] += left > 0 ? 1 : -1; left += left > 0 ? -1 : 1; }
    on.forEach(function (L, j) { L.pm = whole[j]; });
  }

  // ---- a season that was played before there was plus-minus: his totals so far stand in for the games.
  // t: { g, min, a (per-game line), pct, sd (of his last games, or null) }
  function backfill(p, season, t) {
    var x = impact(t.a), c = fresh(p, season), sd = t.sd == null ? spread(x) : 0.5 * t.sd + 0.5 * spread(x);
    c[N] = t.g; c[M] = r2(x); c[V] = r2(sd * sd * Math.max(0, t.g - 1)); c[T] = Math.round(t.a.min * t.g);
    c[D] = r2((t.pct - 0.5) * 30 * t.a.min / 48 * t.g); c[W] = r2(t.pct * t.g); p.im = c;
  }

  // ---- words for the card
  function grade(v) { return v >= 95 ? 'Changes everything' : v >= 88 ? 'Wins you games' : v >= 80 ? 'Makes his team better' : v >= 73 ? 'More than his ratings' : v >= 67 ? 'What his ratings say' : v >= 58 ? 'Less than his ratings' : v >= 48 ? 'Not helping' : 'Empty'; }
  var PARTS = [['pro', 'Production', 17], ['win', 'Winning', 19], ['pm', 'Plus-minus', 6], ['con', 'Consistency', 4]];
  // rows for the UI: [{ id, name, v (points), max, say }]
  function rows(R) {
    if (!R || !R.ev) return [];
    var s1 = function (v) { return (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toFixed(1); }, q = R.parts;
    var say = {
      pro: q.pro >= 2 ? 'Puts up more than players with his ratings' : q.pro <= -2 ? 'Puts up less than players with his ratings' : 'Stats in line with his ratings',
      win: Math.round(R.pct * 100) + '% wins when he plays, ' + Math.round(R.share * 100) + '% of the production',
      pm: s1(R.pm) + ' a game with him on the floor' + (q.pm >= 1 ? ', better than expected' : q.pm <= -1 ? ', worse than expected' : ''),
      con: R.g < 5 ? 'Too early to tell' : q.con >= 1 ? 'Steady night to night' : q.con <= -1 ? 'Up and down' : 'About as steady as most' };
    if (R.ask < 0.95) say.pro += ', sharing the ball with other stars';
    return PARTS.map(function (x) { return { id: x[0], name: x[1], v: Math.round(q[x[0]]), max: x[2], say: say[x[0]] }; });
  }

  var API = { PAR: PAR, PER_OVR: PER_OVR, impact: impact, log: log, fit: fit, STD: STD, par: par, read: read, winning: winning, worth: worth, guess: guess, bonus: bonus, plusMinus: plusMinus, backfill: backfill, grade: grade, rows: rows };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.HR = root.HR || {}; root.HR.Impact = API;
})(typeof window !== 'undefined' ? window : globalThis);
