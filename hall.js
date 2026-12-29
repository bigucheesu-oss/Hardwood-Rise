// Hardwood Rise — HR.Hall (v37, Shine): the Hall of Fame, and where players go when they leave the league.
// Points: All-Star 1 · All-League 1st team 3.5, 2nd team 1.5, 3rd team 0.5 · MVP 10 · Championship 5. A player with 15 or more when he retires is inducted.
// Retired players are not deleted any more: a slim copy (name, look, numbers, honors) is kept in `st.league.ret`, so
// their Tweeter accounts, posts, avatars and follows survive (tweeter.js looks them up through Sim.findRetired).
// The league's players only ever counted All-Star picks and rings, so v37 starts counting MVPs (`p.mvp`) and
// All-League picks (`p.alg`), and gives the players who were already in the league an estimated past from their
// All-Star history (once, `st.league.hofModel`). Plain JS, no DOM: also require()-able in Node.
(function () {
  'use strict';
  // Dec 22 (Shine): three All-League teams; 2nd and 3rd teams are worth less (`alg` stays the 1st-team count).
  var PTS = { as: 1, alg: 3.5, alg2: 1.5, alg3: 0.5, mvp: 10, ring: 5 }, BAR = 15, KEEP = 600, MODEL = 1;
  var isBrowser = typeof window !== 'undefined';
  var nodeTw;
  function TW() {
    if (isBrowser) return (window.HR && window.HR.Tweeter) || null;
    if (nodeTw === undefined) { try { nodeTw = require('./tweeter.js'); } catch (e) { nodeTw = null; } }
    return nodeTw;
  }
  var nodeCo;
  function CO() {   // v103: the college game
    if (isBrowser) return (window.HR && window.HR.College) || null;
    if (nodeCo === undefined) { try { nodeCo = require('./college.js'); } catch (e) { nodeCo = null; } }
    return nodeCo;
  }
  var nodeCm;
  function CMP() {
    if (isBrowser) return (window.HR && window.HR.Compare) || null;
    if (nodeCm === undefined) { try { nodeCm = require('./compare.js'); } catch (e) { nodeCm = null; } }
    return nodeCm;
  }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var x = (seed >>> 0) || 1; return function () { x = (x + 0x6D2B79F5) >>> 0; var t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function copy(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function addNews(st, text) { st.news = st.news || []; st.news.unshift({ text: text, t: Date.now() }); if (st.news.length > 30) st.news.length = 30; }
  function teamById(st, id) { var T = st.league.teams; for (var i = 0; i < T.length; i++) if (T[i].id === id) return T[i]; return null; }
  function r1(v) { return Math.round(v * 10) / 10; }

  function points(h) { return r1((h.as || 0) * PTS.as + (h.alg || 0) * PTS.alg + (h.alg2 || 0) * PTS.alg2 + (h.alg3 || 0) * PTS.alg3 + (h.mvp || 0) * PTS.mvp + (h.rings || 0) * PTS.ring); }
  function honors(p) { return { as: p.as || 0, alg: p.alg || 0, alg2: p.alg2 || 0, alg3: p.alg3 || 0, mvp: p.mvp || 0, rings: p.rings || 0 }; }
  function resume(h) {
    var o = [];
    if (h.mvp) o.push(h.mvp + '× MVP');
    var al = (h.alg || 0) + (h.alg2 || 0) + (h.alg3 || 0);
    if (al) o.push(al + '× All-League' + (h.alg2 || h.alg3 ? ' (' + [[h.alg, '1st'], [h.alg2, '2nd'], [h.alg3, '3rd']].filter(function (x) { return x[0]; }).map(function (x) { return x[0] + ' ' + x[1]; }).join(', ') + ')' : ''));
    if (h.as) o.push(h.as + '× All-Star');
    if (h.rings) o.push(h.rings + ' title' + (h.rings === 1 ? '' : 's'));
    return o.join(' · ') || 'No honors yet';
  }
  // your own case, from your career seasons
  function myCase(st) {
    var h = { as: 0, alg: 0, alg2: 0, alg3: 0, mvp: 0, rings: 0 }, ss = (st.player && st.player.career && st.player.career.seasons) || [];
    ss.forEach(function (s) {
      var a = s.awards || [];
      if (a.indexOf('All-Star') >= 0) h.as++;
      if (a.indexOf('All-League') >= 0) {
        var tm = s.honors ? [3, 4, 5].filter(function (i) { return (s.honors[i] || []).some(function (x) { return x[0] === 'me'; }); })[0] : 3;
        if (tm === 4) h.alg2++; else if (tm === 5) h.alg3++; else h.alg++;
      }
      if (a.indexOf('MVP') >= 0) h.mvp++;
      if (s.result === 'Champions') h.rings++;
    });
    h.pts = points(h);
    return h;
  }

  // ------------------------------------------------------------------ the store
  function mem(st) {
    var L = st.league;
    if (!L.ret) L.ret = [];
    if (L.hofModel !== MODEL) seedPast(st);
    return L;
  }
  // The players already in the league when the career began (or when this save first met v37) get MVPs and
  // All-League picks spread over their primes, weighted toward the best, never more than their All-Star picks.
  function seedPast(st) {
    var L = st.league, R = rng(hash((st.player && st.player.name || '') + ':hof:' + (L.nextId || 0))), all = [];
    L.teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.mvp == null) p.mvp = 0; if (p.alg == null) p.alg = 0; all.push(p); }); });
    var tops = all.map(function (p) { return p.yrs || 0; }).sort(function (a, b) { return b - a; }).slice(0, 10);
    var past = Math.round(tops.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, tops.length));
    past = Math.max(4, Math.min(14, past));
    var mine = myCase(st), extra = Math.max(0, (st.season || 1) - 1);   // seasons already played in this save
    // season k years ago: only players who were in the league then and in their prime (22-34) could win; the better
    // the player (and the more All-Star picks he has), the likelier. Nobody gets more than his All-Star picks.
    var pickW = function (pool) { return pool[Math.floor(Math.pow(R(), 1.7) * pool.length)]; };
    for (var k = 1; k <= past + extra; k++) {
      var pool = all.filter(function (p) { var a0 = (p.age || 25) - k; return (p.yrs || 0) >= k && a0 >= 22 && a0 <= 34 && (p.as || 0) > (p.alg || 0); })
        .sort(function (a, b) { return ((b.as || 0) * 1.5 + b.ovr - Math.max(0, k - 4) * 0.4 * ((b.age || 25) < 28 ? 1 : 0)) - ((a.as || 0) * 1.5 + a.ovr - Math.max(0, k - 4) * 0.4 * ((a.age || 25) < 28 ? 1 : 0)); })
        .slice(0, 20);
      if (!pool.length) continue;
      var alN = k <= extra && mine.alg > 0 ? 4 : 5, got = [];
      for (var g = 0; g < alN && pool.length; g++) { var q = pickW(pool); pool.splice(pool.indexOf(q), 1); q.alg++; got.push(q); }
      if (k <= extra && mine.mvp >= k) continue;   // you won that one
      got.sort(function (a, b) { return b.ovr - a.ovr; });
      var m = got[Math.floor(Math.pow(R(), 2) * Math.min(3, got.length))];
      if (m && m.mvp < (m.as || 0)) m.mvp++;
    }
    all.forEach(function (p) { if (p.alg < p.mvp) p.alg = p.mvp; });   // an MVP season is an All-League season
    L.hofModel = MODEL;
  }

  // ------------------------------------------------------------------ the season's awards for the league's players
  // riv is the ranked ballot including the user. Career honors are counted from the season entry.
  function seasonAwards(st, riv, myAwards) {
    var L = mem(st);
    if (L.hofAw === st.season) return;
    L.hofAw = st.season;
    myAwards = myAwards || [];
    if (myAwards.indexOf('MVP') < 0 && riv[0] && riv[0].player) riv[0].player.mvp = (riv[0].player.mvp || 0) + 1;
    // three five-player teams, including the career player (counted from his season entry instead)
    ['alg', 'alg2', 'alg3'].forEach(function (k, i) {
      riv.slice(i * 5, i * 5 + 5).forEach(function (r) { if (r.id !== 'me' && r.player) r.player[k] = (r.player[k] || 0) + 1; });
    });
  }

  // ------------------------------------------------------------------ leaving the league
  function slim(st, p, t, why) {
    return { id: p.id, name: p.name, first: p.first, last: p.last, nickname: p.nickname || null, pos: p.pos, number: p.number, age: p.age,
      look: copy(p.look || {}), ovr: p.ovr, star: !!p.star, superstar: !!p.superstar, origin: p.origin || null, yrs: p.yrs || 0,
      as: p.as || 0, alg: p.alg || 0, alg2: p.alg2 || 0, alg3: p.alg3 || 0, mvp: p.mvp || 0, rings: p.rings || 0, fmvp: p.fmvp || 0, dpoy: p.dpoy || 0, roy: p.roy || 0, mip: p.mip || 0, smoy: p.smoy || 0, exp: p.exp || 0, legendOf: p.legendOf || null,
      tid: t ? t.id : (p._from || null), out: st.season, why: why || 'retired', retired: 1, hof: 0 };
  }
  // called by sim.js when a player retires, and by the front office when an unsigned free agent leaves for overseas
  function leave(st, p, t, why) {
    if (!st || !p || !p.id || p.id === 'me') return null;
    var L = mem(st), Co = CO();
    if (Co) Co.proLeft(st, p, why);   // v103: his college years stay in the archive
    for (var i = 0; i < L.ret.length; i++) if (L.ret[i].id === p.id) return L.ret[i];
    var h = honors(p), pts = points(h), tw = TW(), keep = pts > 0 || p.star || p.superstar || !tw || !tw.hasAcct || tw.hasAcct(p);
    if (!keep) return null;
    var r = slim(st, p, t, why);
    r.pts = pts;
    var Cm = CMP(), sg = pts >= 5 && Cm ? Cm.sign(p) : null; if (sg) r.cmp = sg;   // v145: how he played, for the kids who get compared to him
    if (why !== 'overseas' && pts >= BAR) {
      r.hof = st.season;
      if (Co) Co.honor(st, p);   // v153: and are never cleared out
      // Keep the box-score history and final ratings only for inductees.
      r.cx = copy(p.cx || []);
      ['sx', 'gl', 'attrs', 'traits', 'archetype', 'tendOv', 'bdOv'].forEach(function (k) {
        if (p[k] != null) r[k] = copy(p[k]);
      });
      addNews(st, 'HALL OF FAME: ' + p.name + (p.nickname ? " '" + p.nickname + "'" : '') + ' is inducted into the Hall of Fame (' + pts + ' pts: ' + resume(h) + ')');
    }
    L.ret.push(r);
    if (L.ret.length > KEEP) {   // the oldest quiet careers go first; Hall of Famers and stars are kept for good
      for (var j = 0; j < L.ret.length && L.ret.length > KEEP; j++) { var q = L.ret[j]; if (!q.hof && !q.star && !q.superstar && !q.pts) { L.ret.splice(j, 1); j--; } }
    }
    return r;
  }
  function find(st, id) {
    var L = st && st.league; if (!L || !L.ret || id == null) return null;
    for (var i = 0; i < L.ret.length; i++) if (L.ret[i].id === id) return L.ret[i];
    return null;
  }
  function findByName(st, n) {
    var L = st && st.league; if (!L || !L.ret) return null;
    for (var i = L.ret.length - 1; i >= 0; i--) if (L.ret[i].name === n) return L.ret[i];
    return null;
  }

  // v159: how many seasons he played, for the Hall's list. Records from before kept only the years with his last team and his career rows
  function seasonsOf(r) { var o = {}; (r.cx || []).forEach(function (x) { o[x.s] = 1; }); return Math.max(r.exp || 0, r.yrs || 0, Object.keys(o).length); }
  // ------------------------------------------------------------------ the view for the League > History tab
  function view(st) {
    var L = mem(st), me = myCase(st), myT = teamById(st, st.player.teamId);
    var hof = L.ret.filter(function (r) { return r.hof; }).map(function (r) {
      return { pid: r.id, name: r.name, nick: r.nickname, pos: r.pos, number: r.number, look: r.look, team: teamById(st, r.tid), cls: r.hof,
        yrs: r.yrs, sn: seasonsOf(r), fmvp: r.fmvp || 0, dpoy: r.dpoy || 0, roy: r.roy || 0, mip: r.mip || 0, smoy: r.smoy || 0, as: r.as, alg: r.alg, alg2: r.alg2, alg3: r.alg3, mvp: r.mvp, rings: r.rings, pts: r.pts != null ? r.pts : points(r), res: resume(r) };
    }).sort(function (a, b) { return b.pts - a.pts || b.cls - a.cls || a.name.localeCompare(b.name); });
    var act = [];
    L.teams.forEach(function (t) { t.roster.forEach(function (p) { var h = honors(p), pts = points(h); if (pts > 0) act.push({ pid: p.id, name: p.name, nick: p.nickname, pos: p.pos, number: p.number, look: p.look, team: t, age: p.age, yrs: p.yrs || 0, as: h.as, alg: h.alg, alg2: h.alg2, alg3: h.alg3, mvp: h.mvp, rings: h.rings, pts: pts, res: resume(h) }); }); });
    if (me.pts > 0) act.push({ pid: 'me', isMe: true, name: st.player.name, nick: st.player.nickname, pos: st.player.position, number: st.player.number, look: st.player.look, team: myT, age: st.player.age, as: me.as, alg: me.alg, alg2: me.alg2, alg3: me.alg3, mvp: me.mvp, rings: me.rings, pts: me.pts, res: resume(me) });
    act.sort(function (a, b) { return b.pts - a.pts || (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0); });
    var locks = act.filter(function (x) { return x.pts >= BAR; }), watch = act.filter(function (x) { return x.pts < BAR; }).slice(0, 5);
    me.res = resume(me); me.locked = me.pts >= BAR; me.need = Math.max(0, r1(BAR - me.pts));
    return { bar: BAR, pts: PTS, hof: hof, locks: locks, watch: watch, me: me, retired: L.ret.length };
  }

  var Hall = { BAR: BAR, PTS: PTS, points: points, resume: resume, myCase: myCase, ensure: mem, seasonAwards: seasonAwards, leave: leave,
    find: find, findByName: findByName, view: view };
  if (isBrowser) { window.HR = window.HR || {}; window.HR.Hall = Hall; }
  if (typeof module !== 'undefined' && module.exports) module.exports = Hall;
})();
