// Hardwood Rise — HR.Stories (v164): what the league remembers about a season (Shine: "i want realistic as in a league that works like a story like
// the NBA ... an underdog, or a guy who wins championships late in his career, a dynasty of my favorite players ... it just did because it was
// possible"). Nothing in here makes anything happen, and nothing in the game reads it back. It watches what the games, the trades and the years
// did, and writes down the part worth telling: a night nobody forgets, a series nobody saw coming, a ring after fifteen years without one.
// Kept in the save: st.league.tales = { season: [[weight, kind, headline, text, player or team id], ...] }, the best KEEP of each season.
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined', nodeSim;
  function sim() { if (isBrowser) return (window.HR && window.HR.Sim) || null; if (nodeSim === undefined) nodeSim = require('./sim.js'); return nodeSim; }
  var KEEP = 8, OLD = 30, KEEP_OLD = 4, MOST = { night: 3, shot: 2, upset: 3, comeback: 2 };   // seasons further back than OLD keep the best few
  function team(st, id) { return st.league.teams.filter(function (t) { return t.id === id; })[0] || null; }
  function full(t) { return t.city + ' ' + t.name; }
  function ord(n) { var v = n % 100, s = ['th', 'st', 'nd', 'rd']; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function S(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function word(n) { return ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n); }
  function tell(st, w, kind, head, text, id, loud) {
    var T = st.league.tales || (st.league.tales = {}), L = T[st.season] || (T[st.season] = []);
    if (L.some(function (x) { return x[1] === kind && x[4] === id && x[2] === head; })) return;
    L.push([Math.round(w), kind, head, text, id]); L.sort(function (a, b) { return b[0] - a[0]; });
    // one kind of thing doesn't fill the page, and neither does one man's shooting
    var n = {}, one = function (k, max) { n[k] = (n[k] || 0) + 1; return n[k] <= max; };
    T[st.season] = L.filter(function (x) { return (x[1] !== 'night' || one('night' + x[4], 1)) && one(x[1], MOST[x[1]] || 9); }).slice(0, KEEP);
    if (T[st.season - OLD]) T[st.season - OLD] = T[st.season - OLD].slice(0, KEEP_OLD);
    if (loud) sim().addNews(st, head.toUpperCase() + ': ' + text);
  }
  function seasonsOf(p) { var s = {}; (p.cx || []).concat(p.sx ? [p.sx] : []).forEach(function (x) { if (x && x.r && x.r[0]) s[x.s] = 1; }); return Object.keys(s).length; }
  function madeIt(p) { return p.draft && p.draft.pick ? 'the ' + ord(p.draft.pick) + ' pick in his draft' : 'a man nobody drafted'; }

  // ---- a game: { a, b: teams, sa, sb, la, lb: box score lines, po: playoff round (0 no), gw: the shot that won it (playGame) }
  var NIGHT = 50, NIGHT_PO = 45, LOUD = 55;
  function game(st, g) {
    var ro = g.po ? sim().PO_ROUNDS[g.po] || 'playoffs' : '', won = g.sa > g.sb, res = Math.max(g.sa, g.sb) + '-' + Math.min(g.sa, g.sb);
    [[g.a, g.la, g.b, won], [g.b, g.lb, g.a, !won]].forEach(function (x) {
      x[1].forEach(function (L) {
        var tri, me = L.pl.isMe; tri = L.pts >= 40 && L.reb >= 10 && L.ast >= 10;
        if (L.pts < (g.po ? NIGHT_PO : NIGHT) && !tri) return;
        var line = [S(L.pts, 'point')]; if (L.reb >= 10) line.push(S(L.reb, 'rebound')); if (L.ast >= 10) line.push(S(L.ast, 'assist')); if (L.tpm >= 9) line.push(L.tpm + ' threes');
        tell(st, 20 + (L.pts - 45) * 2 + (g.po ? 12 + g.po * 5 : 0) + (tri ? 14 : 0) + Math.max(0, 80 - (L.pl.ovr || 80)), 'night', (me ? st.player.name : L.pl.name) + ' scores ' + L.pts,
          line.join(', ').replace(/, ([^,]*)$/, ' and $1') + ' for the ' + x[0].name + (x[3] ? ' in a ' + res + ' win over the ' : ' in a ' + res + ' loss to the ') + x[2].name + (ro ? ' (' + ro + ')' : '') + '.', me ? 'me' : L.pl.id, !me && (g.po ? L.pts >= 50 : L.pts >= LOUD) || tri);
      });
    });
    if (g.po && g.gw && (g.gw.buzzer || g.po >= 3)) {
      var W = g.gw.t ? g.b : g.a, O = g.gw.t ? g.a : g.b, p = W.roster.filter(function (q) { return q.id === g.gw.id; })[0];
      if (p) tell(st, 24 + g.po * 9 + (g.gw.buzzer ? 8 : 0) + Math.max(0, 84 - p.ovr) * 0.6, 'shot', p.name + ' wins it', p.name + ' hits the shot that beats the ' + O.name + ' ' + res + (g.gw.buzzer ? ' at the buzzer' : ' in the last seconds') + ' (' + ro + ').', p.id, true);
    }
  }
  // ---- a playoff series that just ended. m: the bracket's matchup, round 1 to 4
  function series(st, m, round) {
    if (!m || !m.winner || round < 1 || round > 4) return; var W = team(st, m.winner), L = team(st, m.loser), aw = m.winner === m.a; if (!W || !L) return;
    var sw = aw ? m.seedA : m.seedB, sl = aw ? m.seedB : m.seedA, gap = (L.w || 0) - (W.w || 0), n = (m.wa || 0) + (m.wb || 0), ro = sim().PO_ROUNDS[round];
    if (gap >= 10 || (round < 4 && sw - sl >= 3 && gap >= 4)) tell(st, 26 + gap * 1.3 + round * 5 + (sw >= 7 ? 8 : 0), 'upset', 'The ' + W.name + ' stun the ' + L.name,
      'The ' + sw + ' seed ' + full(W) + ' (' + W.w + '-' + W.l + ') knock out the ' + L.name + ' (' + L.w + '-' + L.l + ') in ' + word(n) + ' games. ' + ro + '.', W.id, true);
    // down 3-1, or 3-0, and still standing
    if (m.g && m.g.length === 7) { var w = 0, l = 0, down = 0; m.g.forEach(function (x) { if ((x[0] > x[1]) === aw) w++; else l++; if (l === 3 && l - w > down) down = l - w; });
      if (down >= 2) tell(st, 40 + round * 8 + (down - 2) * 25, 'comeback', 'The ' + W.name + ' come all the way back', 'Down 3-' + (3 - down) + ' to the ' + L.name + ', the ' + full(W) + ' win ' + word(7 - (6 - down)) + ' in a row and take the series. ' + ro + '.', W.id, true); }
  }
  // ---- the season is over: who won it, and what it took. Called once, after the rings are handed out
  function season(st) {
    var L = st.league, B = (st.playoff && st.playoff.bracket) || {}, C = (L.champions || []).slice().sort(function (a, b) { return b.season - a.season; }), c = C[0], H = isBrowser ? window.HR.History : require('./history.js');
    if (!c || c.season !== st.season) return; var t = team(st, c.teamId), f = B.final; if (!t || !f) return;
    var book = H.open(st), past = (book.h[t.id] || []).filter(function (x) { return x[0] < st.season; }), seed = f.winner === f.a ? f.seedA : f.seedB, o = team(st, f.winner === f.a ? f.b : f.a), rec = t.w + '-' + t.l;
    var beat = o ? ' over the ' + o.name : '', titles = C.filter(function (x) { return x.teamId === t.id; }), before = titles.filter(function (x) { return x.season < st.season; })[0];
    var run = 1; while (C[run] && C[run].teamId === t.id && C[run].season === st.season - run) run++;
    var six = titles.filter(function (x) { return x.season > st.season - 6; }).length;
    if (seed >= 4) tell(st, 70 + seed * 5, 'underdog', 'Nobody picked the ' + t.name, 'The ' + full(t) + (seed >= 6 ? ' sneak in at ' + rec + ', the ' + seed + ' seed,' : ' go in as the ' + seed + ' seed (' + rec + ')') + ' and win the championship' + beat + '.', t.id, true);
    // the ones who came from nowhere and fell short
    var os = f.winner === f.a ? f.seedB : f.seedA, ow = Math.min(f.wa || 0, f.wb || 0);
    if (o && os >= 5) tell(st, 46 + os * 4 + ow * 3, 'run', ow === 3 ? 'One win short' : 'The run of the ' + o.name, 'The ' + os + ' seed ' + full(o) + ' (' + o.w + '-' + o.l + ') go all the way to the Finals' + (ow === 3 ? ' and lose the seventh game to the ' : ' before the ' + t.name + ' stop them.') + (ow === 3 ? t.name + '.' : ''), o.id, os >= 6);
    if (run >= 2) tell(st, 48 + run * 11, 'dynasty', run === 2 ? 'Back to back' : S(run, 'title') + ' in a row', 'The ' + full(t) + ' win their ' + ord(run) + ' straight championship' + beat + '.', t.id, run >= 3);
    else if (six >= 3) tell(st, 58 + six * 8, 'dynasty', 'A ' + t.city + ' dynasty', 'That makes ' + word(six) + ' championships in six seasons for the ' + t.name + '.', t.id, true);
    if (!before && L.champions.length >= 8) tell(st, 72, 'wait', 'The first one', 'The ' + full(t) + ' win the first championship in their history' + beat + '.', t.id, true);
    else if (before && st.season - before.season >= 20) tell(st, 50 + Math.min(40, st.season - before.season) * 0.8, 'wait', 'The wait is over', 'The ' + full(t) + ' are champions again after ' + (st.season - before.season) + ' years.', t.id, true);
    var low = past.filter(function (x) { return x[0] >= st.season - 5; }).sort(function (a, b) { return a[1] - b[1]; })[0];
    if (low && low[1] <= 27) tell(st, 58 + (27 - low[1]) + (5 - (st.season - low[0])) * 5, 'rise', 'From ' + low[1] + ' wins to a title', st.season - low[0] === 1 ? 'A year ago the ' + full(t) + ' won ' + low[1] + ' games. Now they are champions.' : word(st.season - low[0]).replace(/^./, function (x) { return x.toUpperCase(); }) + ' years ago the ' + full(t) + ' won ' + low[1] + ' games. Now they are champions.', t.id, true);
    // the men who won it. min: his minutes a night this season
    var all = t.roster.slice(), mh = !st.commish && st.player.teamId === t.id ? sim().myHonors(st) : null;
    if (mh) all.push({ id: 'me', name: st.player.name, age: st.player.age, ovr: sim().ovr(st.player), sx: st.player.sx, cx: st.player.cx, as: mh.asAll, rings: mh.ringsAll, yrs: mh.yrs, draft: st.player.draft && { team: st.player.draft.teamId, pick: st.player.draft.pick, s: 1 } });
    var men = all.map(function (p) { var x = p.sx && p.sx.s === st.season && p.sx.r; return { p: p, min: x && x[0] ? x[2] / x[0] : 0, n: seasonsOf(p), age: p.age }; }).filter(function (x) { return x.min >= 14; });
    men.filter(function (x) { return x.age >= 33 && x.n >= 10 && x.p.rings === 1; }).sort(function (a, b) { return b.p.as * 2 + b.n - a.p.as * 2 - a.n; }).slice(0, 2).forEach(function (x) {
      tell(st, 50 + x.n * 1.5 + Math.min(12, x.p.as || 0) * 2.5, 'ring', x.p.name + ' finally gets his ring', 'At ' + x.age + ', in his ' + ord(x.n) + ' season' + (x.p.as ? ' and with ' + S(x.p.as, 'All-Star selection') : '') + ', ' + x.p.name + ' is a champion for the first time.', x.p.id, true);
    });
    var top = men.slice().sort(function (a, b) { return b.p.ovr - a.p.ovr; }).slice(0, 3), own = top.filter(function (x) { return x.p.draft && x.p.draft.team === t.id && (x.p.yrs || 0) >= 4; });
    if (top.length === 3 && own.length === 3) tell(st, 62, 'home', 'They built it themselves', top.map(function (x) { return x.p.name; }).join(', ').replace(/, ([^,]*)$/, ' and $1') + ': all three drafted by the ' + t.name + ', none of them ever let go.', t.id, true);
    // the team that gave him away was on the other side
    if (o) men.forEach(function (x) { var w = {}; (x.p.cx || []).forEach(function (y) { if (y && y.t === o.id) w[y.s] = 1; }); var k = Object.keys(w).length; if (k >= 3 && x.p.ovr >= 80 && (x.p.yrs || 0) <= 4) tell(st, 54 + k + (x.p.ovr - 80), 'revenge', x.p.name + ' beats his old team', 'He played ' + S(k, 'season') + ' for the ' + o.name + '. This year he took the championship from them.', x.p.id, true); });
    // the best player of the year, and where he came from
    var e = ((st.player && st.player.career && st.player.career.seasons) || []).filter(function (x) { return x.season === st.season; })[0], mv = e && e.honors && e.honors[6] && e.honors[6][0], m = mv && mv[0] !== 'me' ? sim().findPlayer(st, mv[0]) : null;
    if (m && m.draft && (m.draft.pick > 30 || !m.draft.pick) && m.draft.s >= 1 && (m.mvp || 0) <= 1) tell(st, 74, 'nobody', 'Nobody wanted him', 'The MVP is ' + m.name + ', ' + madeIt(m) + '.', m.id, true);
    else if (m && (m.mvp || 0) <= 1 && m.age >= 32) tell(st, 52 + (m.age - 32) * 4, 'late', 'Better late', m.name + ' wins his first MVP at ' + m.age + '.', m.id, true);
    // the biggest climb and the biggest fall
    L.teams.map(function (x) { var y = (book.h[x.id] || []).filter(function (z) { return z[0] === st.season - 1; })[0]; return { t: x, d: y ? x.w - y[1] : 0, was: y }; }).filter(function (x) { return x.was && Math.abs(x.d) >= 22; }).sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); }).slice(0, 2).forEach(function (x) {
      tell(st, 26 + Math.abs(x.d) * 0.9, x.d > 0 ? 'climb' : 'fall', x.d > 0 ? 'The ' + x.t.name + ' turn it around' : 'The ' + x.t.name + ' fall apart', 'From ' + x.was[1] + '-' + x.was[2] + ' to ' + x.t.w + '-' + x.t.l + ' in one year.', x.t.id, x.d > 0);
    });
  }
  function of(st, s) { return ((st.league.tales || {})[s] || []).map(function (x) { return { w: x[0], kind: x[1], head: x[2], text: x[3], id: x[4] }; }); }
  var Stories = { game: game, series: series, season: season, of: of, KEEP: KEEP };
  if (isBrowser) { window.HR = window.HR || {}; window.HR.Stories = Stories; }
  if (typeof module !== 'undefined' && module.exports) module.exports = Stories;
})();
