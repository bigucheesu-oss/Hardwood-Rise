// Hardwood Rivals — HR.CollegeStory (v103): the words and the views of the college game. Everything here is read from the
// facts in `st.col` (ratings, statistics, honours, moves) and never changes them. Plain JS, no DOM: also runs in Node.
// Nothing in here may say a number for a college player's overall or his ceiling: stars, statistics and scouts' opinions only.
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined';
  var Co = isBrowser ? window.HR.College : require('./college.js'), D = Co.D, X = Co._, KEYS = Co.KEYS;
  function hash(s) { return D.hash(s); }
  function of(a, seed) { return a[hash(seed) % a.length]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function year(s) { return 2026 + s; }                       // the spring a season ends in
  function yr(s) { return (2025 + s) + '-' + String(26 + s).slice(-2); }
  function ord(n) { var v = n % 100, s = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); return n + s; }
  function list(a) { return a.length < 2 ? a.join('') : a.length === 2 ? a[0] + ' and ' + a[1] : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1]; }
  function L_(u) { return D.LIST[u]; }
  function stars(s2) { return X.starTxt(s2); }

  // ------------------------------------------------------------------ scouting reports
  // what is normal for a position, next to how good the player is: [usual gap, spread] per rating
  var USUAL = { C: [[-7, 0, 5, -10, -11, -10, -16, -12, 7, -13, 9, -15, 7], [3, 6, 3, 5, 5, 5, 4, 5, 3, 4, 5, 4, 4]], PF: [[-3, 2, 3, -5, -7, -6, -10, -6, 3, -8, 3, -9, 0], [4, 6, 3, 5, 5, 5, 5, 5, 3, 6, 5, 4, 4]],
    PG: [[-1, -9, -13, 0, 0, -1, 7, 6, -14, -3, -16, -1, -16], [4, 5, 3, 5, 6, 6, 6, 6, 4, 7, 4, 5, 4]], SG: [[-2, -6, -12, 4, 7, 5, -2, -3, -12, -3, -15, -4, -14], [5, 6, 4, 4, 6, 5, 6, 6, 4, 8, 4, 6, 4]], SF: [[0, -1, -6, 1, 1, 1, -3, -2, -7, -1, -9, -3, -8], [4, 6, 5, 5, 7, 6, 5, 5, 5, 8, 6, 5, 5]] };
  // how much each skill matters at each position when people talk about him
  var CARE = { PG: [1, 0.7, 0.3, 0.9, 1.1, 0.5, 1.3, 1.4, 0.5, 1.1, 0.2, 0.9, 0.2], SG: [1, 0.9, 0.3, 1.1, 1.3, 0.5, 1, 0.8, 0.5, 1.1, 0.2, 0.9, 0.3], SF: [1, 1, 0.6, 0.9, 1.1, 0.5, 0.8, 0.9, 0.8, 1.2, 0.6, 0.9, 0.6], PF: [0.7, 1, 1.1, 0.8, 1, 0.5, 0.5, 0.8, 1.2, 0.6, 1.1, 0.5, 1], C: [0.4, 1, 1.2, 0.5, 0.8, 0.5, 0.3, 0.8, 1.3, 0.3, 1.3, 0.3, 1.3] };
  var GOOD = { layup: ['finishing in traffic', 'soft touch around the rim', 'body control at the basket'], dunk: ['explosive finishing above the rim', 'thunderous dunking', 'lift around the basket'], inside: ['back-to-the-basket scoring', 'polished footwork in the post', 'power on the block'],
    mid: ['mid-range scoring', 'pull-up jumper', 'shot making from the elbows'], three: ['perimeter shooting', 'range well past the arc', 'quick release from three'], ft: ['steady hand at the free throw line'], dribble: ['ball-handling ability', 'change of pace off the dribble', 'tight handle'],
    pass: ['court vision', 'playmaking', 'passing out of the pick and roll'], reb: ['rebounding', 'work on the glass', 'nose for the ball off the rim'], perD: ['on-ball defense', 'perimeter defense', 'lateral quickness against guards'], intD: ['interior defense', 'positioning in the paint', 'strength defending the post'], steal: ['quick hands in the passing lanes', 'anticipation on defense'], block: ['rim protection', 'timing as a shot blocker'] };
  var BAD = { layup: 'finishing through contact', dunk: 'explosiveness at the rim', inside: 'scoring with his back to the basket', mid: 'his touch from mid-range', three: 'the consistency of his outside shot', ft: 'his free throw shooting', dribble: 'his ball handling under pressure', pass: 'his decision-making as a passer', reb: 'his work on the glass', perD: 'his perimeter defense', intD: 'his interior defense', steal: 'his activity on defense', block: 'his ability to protect the rim' };
  var ADJ = [['exceptional', 1.9], ['advanced', 1.15], ['reliable', 0.55], ['promising', -9]];
  function skills(k) {
    var a = X.dec(k.A), U = USUAL[k.p], W = CARE[k.p];
    return KEYS.map(function (n, i) { return { k: n, z: (a[n] - k.o - U[0][i]) / U[1][i] * (0.55 + W[i] * 0.45) + X.g01(k.id + n) * 0.3, w: W[i], v: a[n] }; }).sort(function (p, q) { return q.z - p.z; });
  }
  function skillWord(s, id) { var n = of(GOOD[s.k], id + s.k), adj = ADJ.filter(function (x) { return s.z >= x[1]; })[0][0]; return /^soft|^steady|^tight|^nose|^thunderous|^explosive|^quick|^range|^polished|^power|^timing|^strength|^work|^lift/.test(n) ? n : adj + ' ' + n; }
  function bodyWord(k) {
    var mh = { PG: 74.5, SG: 77, SF: 79, PF: 81, C: 83.8 }[k.p], h = X.ht(k) - mh, a = X.ape(k), exp = 185 + (X.ht(k) - 74) * 7, out = [];
    if (h >= 2) out.push('rare size for the position'); else if (h <= -2.5) out.push('undersized');
    if (a >= 7) out.push('a ' + feet(k.lk[2]) + ' wingspan'); if (k.lk[7] < exp - 18) out.push('thin');
    return out;
  }
  function feet(i) { i = Math.round(i); return Math.floor(i / 12) + "'" + (i % 12) + '"'; }
  var POSW = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' };
  function an(w) { return (/^[aeiou8]/i.test(w) ? 'An ' : 'A ') + w; }
  function honoursHS(ha, k) {
    var o = []; if (!ha) return o;
    if (ha.t) o.push(['', 'state champion', 'two-time state champion', 'three-time state champion'][ha.t]);
    if (ha.poy) o.push('state Player of the Year'); if (ha.aa) o.push('national high school All-Star'); if (ha.sc) o.push('his school’s all-time leading scorer'); if (ha.late) o.push('a late starter who only took up the game a few years ago');
    return o;
  }
  // the report on a high school recruit or a college player
  function report(st, k) {
    var C = st.col, S = skills(k), top = S.filter(function (s) { return s.w >= 0.5; }).slice(0, 3), low = S.filter(function (s) { return s.w >= 0.8; }).slice(-2).reverse(), T = [], ho = honoursHS(k.ha, k), comp = k.tr[0], b = bodyWord(k), good = top.filter(function (s) { return s.z > 0.2; });
    if (!good.length) good = top.slice(0, 1);
    var kn = good.slice(0, 2).map(function (s) { return skillWord(s, k.id); }); if (comp >= 60) kn.push('composure under pressure'); else if (k.tr[1] >= 64) kn.push('nonstop motor'); else if (good[2]) kn.push(skillWord(good[2], k.id));
    if (X.genOn(k)) T.push('Scouts call him the best prospect in a generation, the kind who changes a franchise the day he arrives.');
    var who = ho.length && !/^his|^a /.test(ho[0]) ? an(ho[0]) : an(of(['confident', 'talented', 'hard-nosed', 'smooth', 'competitive'], k.id + 'w') + ' ' + POSW[k.p]);
    T.push(who + ' known for his ' + list(kn) + '.');
    if (ho.length && /^his/.test(ho[0])) T.push('He leaves high school as ' + ho[0] + '.'); else if (k.ha && k.ha.late) T.push('He only took up the game a few years ago and is still catching up to his own body.');
    if (b.length) T.push(b[0] === 'undersized' ? 'He is undersized for the position' + (b[1] && b[1] !== 'thin' ? ', though ' + b[1] + ' helps him play bigger' : '') + '.' : b[0] === 'thin' ? 'He needs to add strength to a thin frame.' : 'Scouts love ' + list(b.filter(function (x) { return x !== 'thin'; })) + '.');
    var m = k.past ? k.past.m : X.mates(C, k).filter(function (q) { return q.k.h >= 7 && k.h >= 7 && q.d <= 1; }).sort(function (a, c) { return c.k.h - a.k.h; })[0];
    if (m) { var g = 'PGSG'.indexOf(k.p) >= 0 && 'PGSG'.indexOf(m.k.p) >= 0, f = 'PFC'.indexOf(k.p) >= 0 && 'PFC'.indexOf(m.k.p) >= 0; T.push('Played alongside another nationally ranked prospect, ' + (m.n || X.name(m.k)) + ', at ' + D.HIGH[k.hs][0] + (m.d === 0 ? ', forming one of the country’s most ' + (g ? 'dominant backcourts' : f ? 'imposing frontcourts' : 'talented duos') : '') + '.'); }
    if (k.y && k.S && k.S[0] >= 5) T.push(season(st, k));
    var T3 = X.TL.of(X.asP(k));   // v107: the three traits, when they are the story
    if (T3.ath >= 70) T.push(of(['He is ' + (T3.ath >= 85 ? 'a freak' : T3.ath >= 77 ? 'an elite' : 'a great') + ' athlete, so there is a lot more in him before he tops out.'], k.id));
    if (T3.iq >= 66) T.push('He sees the game a step ahead of everybody else.'); else if (T3.iq <= 38) T.push('His feel for the game is a work in progress.');
    if (T3.build >= 77) T.push('He already has a pro body for his position.');
    var w = low.filter(function (s) { return s.z < 0.1; }).map(function (s) { return BAD[s.k]; }), gf = X.TL.of(X.asP(k)), cn = [];
    if (w[0]) cn.push(w[0]); if (gf.ath < 44) cn.push('his athleticism'); else if (comp <= 38) cn.push('his composure in big moments'); else if (w[1]) cn.push(w[1]);
    if (cn.length) T.push(of(['Concerns remain regarding ', 'Scouts still have questions about ', 'The next step is improving '], k.id + 'c' + k.y) + list(cn) + '.');
    return T.join(' ');
  }
  // what this season has shown, in one sentence
  function season(st, k) {
    if (k.past) return pastSeason(k);
    var C = st.col, S = X.tot(k.S), g = S.gp, p = S.pts / g, f = X.form(C, k), eff = S.pts / Math.max(1, 2 * (S.fga + 0.44 * S.fta)), rk = X.rankOf(C, k.u), d = k.s2 - k.h, sc = L_(k.u).short;
    if (S.min / g < 12) return 'He is still fighting for minutes at ' + sc + '.';
    if (!f) return 'It is early in his season at ' + sc + '.';
    if (k.h >= 9 && f.v < 3.2) return 'His season at ' + sc + ' has not matched the hype: ' + r1(p) + ' points on ' + Math.round(S.fgm / Math.max(1, S.fga) * 100) + '% shooting.';
    if (k.h <= 6 && f.v >= 4) return 'Nobody recruited him like a star, and he is playing like one at ' + sc + ': ' + r1(p) + ' points a game.';
    if (p >= 18 && f.z < -0.5) return 'He carries a heavy load at ' + sc + (eff < 0.53 ? ', and the efficiency suffers for it' : ' and stays efficient doing it') + ', against weaker competition.';
    if (p >= 17) return 'He is one of the leading scorers in the country at ' + sc + (rk <= 25 ? ', on a ranked team' : '') + '.';
    if (S.tov / g >= 3.2) return 'He turns it over ' + r1(S.tov / g) + ' times a game, and the pros have noticed.';
    if (f.v >= 3.6) return 'He is a proven producer against real competition at ' + sc + '.';
    return 'He gives ' + sc + ' ' + r1(p) + ' points in ' + Math.round(S.min / g) + ' minutes a night.';
  }
  // v146: the report on a pro who left college before reports were kept (college.js freezes everybody's on draft night). His skills,
  // size, high school years and last college line are still on file; what the years did to his legs and his feel for the game comes out
  function pastReport(st, p) { return report(st, pastKid(p)); }
  function pastKid(p) {
    var c = p.col, l = X.lineObj(c.L[c.L.length - 1]), T = X.TL, o = p.ovr - (p.ib || 0), a = 18 + l.y;
    var S = [l.gp, 0, l.min, l.pts, l.reb, l.ast, l.stl, l.blk, l.tov, l.fgm, l.fga, l.tpm, l.tpa, l.ftm, l.fta], m = (c.m || []).filter(function (q) { return q[3] >= 7 && c.h >= 7; })[0];
    return { id: p.id, p: p.pos, a: a, y: l.y, u: l.u, A: X.enc(p.attrs), o: o, T: p.pot || o, lk: X.encLook(p.look), sd: p.seed, tr: [p.traits && p.traits.composure != null ? p.traits.composure : 50, p.traits && p.traits.hustle != null ? p.traits.hustle : 50],
      h: c.h, hr: c.hr, hs: c.hs, ha: c.ha, gen: c.gen, S: S, ath: T.ath(p) + T.wear(p), iq: T.iq(p) - Math.round(T.iqPar(o, p.age) - T.iqPar(o, a)), past: { m: m ? { k: { p: m[2] }, d: 1, n: m[1] } : null } };
  }
  function pastSeason(k) {   // his last college line, without the league around him
    var g = k.S[0], p = k.S[3] / g, sc = L_(k.u).short;
    if (k.S[2] / g < 12) return 'He is still fighting for minutes at ' + sc + '.';
    if (p >= 17) return 'He is one of the leading scorers in the country at ' + sc + '.';
    if (k.S[8] / g >= 3.2) return 'He turns it over ' + r1(k.S[8] / g) + ' times a game, and the pros have noticed.';
    return 'He gives ' + sc + ' ' + r1(p) + ' points in ' + Math.round(k.S[2] / g) + ' minutes a night.';
  }
  // the report the pro teams read before the draft
  function draftReport(st, k) {
    var C = st.col, s = X.scout(C, k), S = k.S && k.S[0] >= 4 ? X.tot(k.S) : null, a = X.dec(k.A), plus = [], minus = [], f = s.form, sk = skills(k), g3 = X.TL.of(X.asP(k)), wd = function (n) { return X.TL.word(n, g3[n]); };
    // what scouts go by first: is he doing what they expected, and is he getting better
    var tr = s.tr || {}, ex = S && S.gp >= 8 && k.y === 1 ? X.carry(C, k) : null, pts = S ? S.pts / S.gp : 0, flat = 0;
    if (ex) { if (pts >= ex[0] + 3.5) plus.push('Better than his high school numbers promised'); else if (pts > ex[0] - 2.5) plus.push('Producing what scouts expected out of high school'); else minus.push('Has not produced what scouts expected out of high school'); }
    if (tr.nowP >= 3 && tr.now >= 2) plus.push('Getting better as the season goes on (+' + r1(tr.nowP) + ' points since his first ' + k.sp[0][0] + ' games)'); else if (tr.nowP <= -3 && tr.now <= -2) minus.push('His numbers have dropped since his first ' + k.sp[0][0] + ' games');
    if (tr.lastP >= 4 && tr.more >= 1.5) plus.push((tr.old ? 'Made a big jump last season' : 'Big jump from last season') + ' (+' + r1(tr.lastP) + ' points)'); else if (tr.last != null && tr.last < 0.5) { flat = 1; minus.push(tr.old ? 'Did not get much better last season' : 'Not much better than a year ago'); }
    if (tr.film >= 1.5) plus.push('Keeps adding to his game'); else if (tr.film <= -1.1 && C.gd >= 0.5 && !flat) minus.push(k.y === 1 ? 'Has not added much to his game since high school' : 'Has not added much to his game this season');
    if (g3.ath >= 62) plus.push(wd('ath') + ' athlete. Plenty more in him'); if (g3.build >= 72) plus.push(wd('build') + ' build for his position');
    if (g3.ath < 46) minus.push('Limited athlete. May top out early'); if (g3.build < 46) minus.push('Lacks a pro build');
    if (Math.min(a.perD, a.intD) >= k.o - 6 || k.p === 'SF' && a.perD >= k.o + 2) plus.push('Can defend several positions');
    sk.slice(0, 2).forEach(function (q) { if (q.z > 0.6) plus.push(cap(skillWord(q, k.id))); });
    if (S && s.eff >= 0.585) plus.push('Efficient scorer (' + r1(s.eff * 100) + '% true shooting)'); if (S && s.tov && s.tov <= 0.105) plus.push('Takes care of the ball'); if (f && f.z >= 0.7 && f.v >= 3.8) plus.push('Produces against top competition');
    if (S && S.eg >= 3 && S.esc / S.eg > f.g + 1.5) plus.push('Plays his best against ranked teams'); if (k.a <= 18) plus.push('Very young, with years to grow'); else if (k.y === 4) plus.push('Mature and ready to help now'); if (k.tr[0] >= 62) plus.push('Calm in big moments');
    if (S && s.eff && s.eff < 0.51) minus.push('Inefficient (' + r1(s.eff * 100) + '% true shooting)'); if (S && s.tov >= 0.17) minus.push('Turnover prone'); if (f && f.z <= -0.6) minus.push('Has not faced much elite competition');
    if (k.y >= 3) minus.push('Older than most lottery prospects'); if (k.tr[0] <= 38) minus.push('Composure is a question'); sk.slice(-2).reverse().forEach(function (q) { if (q.z < -0.5 && q.w >= 0.8) minus.push('Work to do on ' + BAD[q.k]); }); if (S && S.min / S.gp < 20) minus.push('Small college role');
    if (g3.iq >= 60) plus.push('Smart player'); if (g3.iq < 38) minus.push('Low basketball IQ');
    var c = s.c, role = X.genOn(k) ? 'Generational. The projected face of the league' : c >= 87.5 ? 'A chance to be the face of a franchise' : c >= 82 ? 'All-Star upside' : c >= 77 ? 'Could become a quality starter' : c >= 72 ? 'Looks like a rotation player' : c >= 68 ? 'Has to earn a roster spot' : 'A long shot';
    return { plus: plus.slice(0, 4), minus: minus.slice(0, 3), role: role };
  }
  // how he has moved through the season: his numbers in stretches of about ten games, and for a freshman what his high school
  // numbers usually turn into. Rows of [label, games, minutes, points, rebounds, assists]
  function progress(st, k) {
    var C = st.col, S = k.S, out = [], ex = k.y === 1 ? X.carry(C, k) : null, last = [0, 0, 0, 0, 0], all = S ? [S[0], S[2], S[3], S[4], S[5]] : last, row = function (l, a, cls) { var g = Math.max(1, a[0]); return { l: l, g: a[0], v: [r1(a[1] / g), r1(a[2] / g), r1(a[3] / g), r1(a[4] / g)], c: cls || '' }; };
    if (k.sp && k.sp.length && all[0] > 0) k.sp.map(function (a) { return a.slice(0, 5); }).concat([all]).forEach(function (a) { var d = a.map(function (v, i) { return v - last[i]; }); if (d[0] >= 3) { out.push(row('GAMES ' + (last[0] + 1) + '-' + a[0], d)); last = a; } });
    if (out.length < 2) out = [];
    for (var i = 1; i < out.length; i++) out[i].d = r1(out[i].v[1] - out[i - 1].v[1]);
    if (ex && k.hl) { out.unshift({ l: 'SCOUTS EXPECTED', v: [null].concat(ex.map(r1)), c: 'ex' }); out.unshift({ l: 'HIGH SCHOOL', v: [null, k.hl[0], k.hl[1], k.hl[2]], c: 'hs' }); if (all[0]) out.push(row('THIS SEASON', all, 'all')); }
    return out;
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ------------------------------------------------------------------ one person, wherever he is now
  function person(st, id) {
    var C = st.col, k = X.index(C)[id], i, j;
    if (k && k.lv !== undefined && !k.f) k = null;
    var pro = null, T = null; st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.id === id) { pro = p; T = t; } }); });
    if (!pro && st.fo) (st.fo.pool || []).concat(st.fo.adds || [], C.ov || []).forEach(function (p) { if (p.id === id) pro = p; });
    if (pro) return { id: id, kind: 'pro', name: pro.name, pos: pro.pos, no: pro.number, look: pro.look, age: pro.age, p: pro, team: T, col: pro.col || null, u: X.lastSchool(pro.col), draft: pro.draft || null, origin: pro.origin, abroad: !T && Co.abroad(st, id) };
    if (k) return { id: id, kind: k.y ? 'col' : 'hs', name: X.name(k), pos: k.p, no: k.no, look: X.decLook(k.lk), age: k.a, k: k, col: X.colOf(C, k, true), u: k.y ? k.u : k.cm != null ? k.cm : -1, origin: k.og };
    var A = C.ar[id], R = (st.league.ret || []).filter(function (r) { return r.id === id; })[0];
    var B = A && X.bookFind(C, id);
    if (A) return { id: id, kind: 'old', draft: B ? { s: B.s, pick: B.e[0], team: B.e[4] } : null, name: A.n, pos: A.p, no: A.no, look: R ? R.look : A.lk ? X.decLook(A.lk) : null, col: A.c, u: X.lastSchool(A.c), pro: A.pro || null, ret: R || null, abroad: wentAbroad(st, id, A.pro, R) };
    return null;
  }
  function lines(col) {
    return (col && col.L || []).map(function (l) { var o = X.lineObj(l), g = Math.max(1, o.gp); return { s: o.s, u: o.u, y: o.y, gp: o.gp, min: r1(o.min / g), pts: r1(o.pts / g), reb: r1(o.reb / g), ast: r1(o.ast / g), stl: r1(o.stl / g), blk: r1(o.blk / g), tov: r1(o.tov / g), fg: o.fga ? r1(o.fgm / o.fga * 100) : null, tp: o.tpa ? r1(o.tpm / o.tpa * 100) : null, ft: o.fta ? r1(o.ftm / o.fta * 100) : null, tot: o }; });
  }
  // his honours, grouped: "2x First Team All-American (2027, 2028)"
  function honours(col) {
    var by = {}, order = ['NC', 'POY', 'TMVP', 'DPOY', 'FOY', 'AA1', 'AA2', 'FF']; (col && col.aw || []).forEach(function (a) { (by[a[1]] = by[a[1]] || []).push(a[0]); });
    return order.filter(function (c) { return by[c]; }).map(function (c) { var y = by[c]; return { c: c, n: y.length, name: c === 'FF' ? 'Final Four' : Co.AWARD[c], years: y.map(year) }; });
  }
  // v168: a young player nobody signed did not retire, he plays overseas. pro = [seasons, All-Stars, MVPs, titles, the season he left, 1 = overseas]
  function wentAbroad(st, id, pro, ret) {
    if (!pro) return false; if (pro[5]) return true; if (ret) return ret.why === 'overseas' && (ret.age || 25) < 33;
    var B = X.bookFind(st.col, id); return !!B && pro[4] - B.s <= 5;   // left before v168, soon after his draft
  }
  function ns(n) { return n + ' season' + (n === 1 ? '' : 's'); }
  // his story so far, one line per chapter
  function timeline(st, P) {
    var C = st.col, c = P.col, o = []; if (!c) return o;
    var add = function (s, t, id, u) { o.push({ s: s, t: t, id: id || null, u: u == null ? null : u }); };
    var night = function () {   // the draft, with the way to the rest of his class (v152)
      var d = P.draft; if (!d || d.s == null || P.k) return; var t = teamName(st, d.team);
      add(d.s + 0.5, d.pick ? 'Drafted No. ' + d.pick + (t ? ' by the ' + t : '') + '.' : 'Went undrafted.'); if (C.dc && C.dc[d.s]) o[o.length - 1].cls = d.s;
    };
    if (c.pro) { add(null, 'Turned professional in ' + (c.ct ? X.town(c.ct) : 'Europe') + ' at sixteen. No college.'); night(); return o; }
    var hs = c.hs >= 0 ? D.HIGH[c.hs] : null, first = (c.L[0] || [])[0], e0 = c.ev && c.ev[0], s0 = e0 ? e0[0] : first != null ? first - 1 : C.s;
    if (hs) add(s0, (c.h ? cap(stars(c.h)) + ' recruit' : 'Unranked recruit') + (c.hr ? ' (No. ' + c.hr + ' in the country)' : '') + ' out of ' + hs[0] + ' in ' + place(hs) + '.');
    (c.ev || []).forEach(function (e) {
      if (e[1] === 'C') { var bt = (e[3] || []).map(function (u) { return L_(u).short; }); add(e[0], 'Committed to ' + L_(e[2]).name + (bt.length ? ' over ' + list(bt) : '') + '.', null, e[2]); }
      else if (e[1] === 'W') add(e[0], 'Joined ' + L_(e[2]).name + ' as a walk-on.', null, e[2]);
      else if (e[1] === 'T') add(e[0], 'Transferred from ' + L_(e[2]).short + ' to ' + L_(e[3]).name + (Co.WHY_TR[e[4]] ? ' for ' + Co.WHY_TR[e[4]] : '') + '.', null, e[3]);
      else if (e[1] === 'R') add(e[0], e[2] <= 60 ? 'Projected No. ' + e[2] + ' in the draft, and went back to school.' : 'Tested the draft and went back to school.');
      else if (e[1] === 'D') add(e[0], 'Declared for the draft' + (e[2] <= 60 ? ', projected No. ' + e[2] : '') + '.');
    });
    honours(c).forEach(function (h) { h.years.forEach(function (y) { add(y - 2026, h.c === 'NC' ? 'Won the national championship.' : h.c === 'FF' ? 'Reached the Final Four.' : h.name + '.'); }); });
    night();
    if (c.lp) add(c.lp[0] + 0.7, 'Made the leap. The scouts had him wrong: his potential went from ' + c.lp[1] + ' to ' + c.lp[2] + '.');   // v155
    if (P.pro) add(P.pro[4] + 0.6, (P.abroad ? P.pro[0] ? 'Went overseas after ' + ns(P.pro[0]) : 'Went overseas before his first season' : 'Left the pros after ' + ns(P.pro[0])) + (P.pro[1] ? ', ' + P.pro[1] + '× All-Star' : '') + (P.pro[2] ? ', ' + P.pro[2] + '× MVP' : '') + (P.pro[3] ? ', ' + P.pro[3] + ' title' + (P.pro[3] > 1 ? 's' : '') : '') + '.');
    return o.map(function (x, i) { x.i = i; return x; }).sort(function (a, b) { return (a.s == null ? -99 : a.s) - (b.s == null ? -99 : b.s) || a.i - b.i; });
  }
  // v152: one draft class, years later: who was called where, and what became of them. und = still in the league without being picked
  function draftClass(st, s) {
    var C = st.col, live = {}, mine = X.myPick(st, s), und = [];
    X.everyPro(st, C).forEach(function (p) { live[p.id] = { p: p, team: null }; if (p.draft && p.draft.s === s && !p.draft.pick) und.push(p); });
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (live[p.id]) live[p.id].team = t; }); });
    var picks = (C.dc && C.dc[s] || []).map(function (e) { var x = live[e[1]]; return { pick: e[0], id: e[1], name: x ? x.p.name : e[2], pos: x ? x.p.pos : e[3], tid: e[4], u: e[5], s2: e[6], p: x ? x.p : null, team: x ? x.team : null, abroad: !!x && !x.team && Co.abroad(st, e[1]), end: x ? null : e[7] || [] }; });
    if (mine) picks.push({ pick: mine, id: 'me', me: 1, name: st.player.name, pos: st.player.position, tid: st.player.draft.teamId, u: -1, s2: null });
    picks.sort(function (a, b) { return a.pick - b.pick; });
    return { s: s, picks: picks, part: picks.some(function (x, i) { return x.pick !== i + 1; }) || picks.length < 31,
      und: und.map(function (p) { return { pick: 0, id: p.id, name: p.name, pos: p.pos, tid: null, u: X.lastSchool(p.col), s2: p.col && p.col.s2 != null ? p.col.s2 : null, p: p, team: live[p.id].team }; }).sort(function (a, b) { return b.p.ovr - a.p.ovr; }) };
  }
  function teamName(st, id) { var t = st.league.teams.filter(function (x) { return x.id === id; })[0]; return t ? t.city + ' ' + t.name : null; }
  function place(hs) { return hs[1] === D.STATES[hs[2]][1] ? hs[1] : hs[1] + ', ' + D.STATES[hs[2]][1]; }
  // people from his past, with links
  function ties(st, P) {
    var C = st.col, o = [], c = P.col; if (!c) return o;
    if (P.k) X.mates(C, P.k).filter(function (q) { return q.d <= 1; }).sort(function (a, b) { return b.k.h - a.k.h; }).slice(0, 4).forEach(function (q) { o.push({ id: q.k.id, t: 'High school teammate', n: X.name(q.k), x: (q.k.h ? stars(q.k.h) + ' recruit' : 'unranked') + (q.u >= 0 ? ', ' + L_(q.u).short : '') }); });
    else (c.m || []).forEach(function (m) { o.push({ id: m[0], t: 'High school teammate', n: m[1], x: m[3] ? stars(m[3]) + ' recruit' : 'unranked' }); });
    var f = c.fm; if (f) o.push(f[0] === 'bro' ? { id: f[1], t: 'Brother', n: f[2], x: f[3] >= 0 ? L_(f[3]).short : '' } : f[0] === 'dad' ? { id: f[1], t: 'Father', n: f[2], x: 'former pro' + (f[3] >= 0 ? ', ' + L_(f[3]).short : '') } : { id: null, t: f[0] === 'pa' ? 'Father' : 'Mother', n: f[3] >= 0 ? 'Played at ' + L_(f[3]).name : 'Played college ball', x: '' });
    return o;
  }

  // ------------------------------------------------------------------ views of the season
  function status(C) {
    if (C.wait) return 'TIPS OFF WITH THE NEW SEASON';
    if (C.ph === 'summer') return 'OFFSEASON'; if (C.ph === 'closed') return 'SEASON OVER · DRAFT NEXT';
    if (C.w < Co.REG) return C.w ? 'GAME ' + C.w + ' OF ' + Co.REG : 'TIPPING OFF'; if (C.w < Co.REG + Co.CT) return 'CONFERENCE TOURNAMENTS';
    if (C.w >= Co.STEPS) return 'SEASON OVER'; return Co.NT_NAMES[C.w - Co.REG - Co.CT].toUpperCase();
  }
  function row(st, k) {
    var S = k.S && k.S[0] ? k.S : null, g = S ? S[0] : 1; if (!S) return { k: k, id: k.id, name: X.name(k), gp: 0, pts: null, reb: null, ast: null };
    return { k: k, id: k.id, name: X.name(k), gp: S[0], min: r1(S[2] / g), pts: r1(S[3] / g), reb: r1(S[4] / g), ast: r1(S[5] / g), stl: r1(S[6] / g), blk: r1(S[7] / g), tov: r1(S[8] / g), fg: S[10] ? r1(S[9] / S[10] * 100) : null, tp: S[12] ? r1(S[11] / S[12] * 100) : null, ft: S[14] ? r1(S[13] / S[14] * 100) : null };
  }
  function leaders(st, key, n) {
    var C = st.col, mx = 0; C.sc.forEach(function (s) { mx = Math.max(mx, s.w + s.l); }); var need = Math.max(1, mx * 0.55);
    return C.pl.filter(function (k) { return k.S && k.S[0] >= need && (key !== 'fg' || k.S[10] >= mx * 6) && (key !== 'tp' || k.S[12] >= mx * 3); }).map(function (k) { return row(st, k); }).sort(function (a, b) { return b[key] - a[key]; }).slice(0, n || 5);
  }
  // the race for National Player of the Year
  function race(st, n) {
    var C = st.col; if (C.w < 6 || C.ph !== 'season') return [];
    return C.pl.map(function (k) { var f = X.form(C, k); return f ? { k: k, v: f.g + f.z * 2.1 + clamp((30 - X.rankOf(C, k.u)) / 30, -0.5, 1) * 2.2 + k.r * 0.35 + (k.y - 1) * 0.3 } : null; }).filter(Boolean).sort(function (a, b) { return b.v - a.v; }).slice(0, n || 5).map(function (x) { return row(st, x.k); });
  }
  function results(C, u) {   // every game a school has played this season
    var o = [], put = function (g, w, lab) { for (var i = 0; i < g.length; i += 4) if (g[i] === u || g[i + 1] === u) { var h = g[i] === u; o.push({ w: w, lab: lab, home: h, opp: h ? g[i + 1] : g[i], us: h ? g[i + 2] : g[i + 3], them: h ? g[i + 3] : g[i + 2] }); } };
    C.gm.forEach(function (g, w) { put(g, w, ''); }); if (C.ct) C.ct.forEach(function (T) { T.g.forEach(function (g, r) { put(g, Co.REG + r, 'CONF'); }); }); if (C.tr) C.tr.r.forEach(function (g, r) { put(g, Co.REG + Co.CT + r, ['R32', 'R16', 'QF', 'SEMI', 'FINAL'][r]); });
    return o;
  }
  function nextGame(C, u) { if (C.ph !== 'season' || C.w >= Co.REG) return null; var r = C.sch[C.w]; for (var i = 0; i < r.length; i += 2) if (r[i] === u || r[i + 1] === u) return { opp: r[i] === u ? r[i + 1] : r[i], home: r[i] === u }; return null; }
  // the pros who came through a school, best first
  function alumni(st, u) {
    var o = [], C = st.col, me = st.player && !st.commish && st.player.draft && st.player.draft.school, seen = {};
    var went = function (c) { return c && (c.L || []).some(function (l) { return l[1] === u; }); };
    if (me === L_(u).name) o.push({ id: 'me', name: st.player.name, pos: st.player.position, v: 1e4, x: 'YOU', act: 1 });
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (went(p.col)) { seen[p.id] = 1; o.push({ id: p.id, name: p.name, pos: p.pos, v: (p.as || 0) * 8 + (p.mvp || 0) * 20 + p.ovr, x: t.abbr + (p.as ? ' · ' + p.as + '× All-Star' : ''), act: 1 }); } }); });
    Object.keys(C.ar).forEach(function (id) { var a = C.ar[id]; if (a.pro && went(a.c) && !seen[id]) o.push({ id: id, name: a.n, pos: a.p, v: a.pro[1] * 8 + a.pro[2] * 20 + 62, x: (wentAbroad(st, id, a.pro, (st.league.ret || []).filter(function (r) { return r.id === id; })[0]) ? 'Overseas · ' : 'Retired · ') + ns(a.pro[0]) + (a.pro[1] ? ' · ' + a.pro[1] + '× All-Star' : ''), act: 0 }); });
    return o.sort(function (a, b) { return b.v - a.v; });
  }
  function oldTitles(u) {   // the banners from before this world's records begin
    var L = L_(u), n = L.titles, o = L.id === 'c_fhu' ? [1988] : [], t = 0; while (o.length < n && t < 400) { var y = 1948 + hash(L.id + 't' + t++) % 64; if (o.indexOf(y) < 0) o.push(y); } return o.sort();
  }
  // the mock draft: this year's board with the teams that hold the picks today
  function mock(st, order) {
    var C = st.col, ix = X.index(C); return (C.mock || []).map(function (id, i) { var k = ix[id]; return k ? { pick: i + 1, mv: C.mk0 && C.mk0.length ? (C.mk0.indexOf(id) < 0 ? null : C.mk0.indexOf(id) - i) : 0, team: order && order[i % order.length] || null, k: k, id: id, row: row(st, k) } : null; }).filter(Boolean);
  }
  // where a recruit is leaning, with the programs still talking to him
  function leaning(st, k) {
    var o = (k.of || []).slice(0, 5), t = 0, w = o.map(function (x) { var v = Math.exp((x[2] - o[0][2]) * 1.7); t += v; return v; });
    return o.map(function (x, i) { return { u: x[0], nil: x[1], pct: Math.round(w[i] / t * 100) }; });
  }

  var St = { year: year, yr: yr, ord: ord, list: list, stars: stars, report: report, pastReport: pastReport, pastKid: pastKid, draftReport: draftReport, progress: progress, season: season, person: person, draftClass: draftClass, lines: lines, honours: honours, honoursHS: honoursHS, timeline: timeline, ties: ties, status: status, row: row, leaders: leaders, race: race,
    results: results, nextGame: nextGame, alumni: alumni, oldTitles: oldTitles, mock: mock, leaning: leaning, place: place, feet: feet, skills: skills };
  if (isBrowser) window.HR.CollegeStory = St;
  if (typeof module !== 'undefined' && module.exports) module.exports = St;
})();
