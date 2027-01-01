// Hardwood Rise — HR.Challenge (v170, Shine: "on your off days below the activities it says ____ players available and its
// the best players who are also on their off days and you can challenge them to a 1v1 at the park and based off your fame they
// can either plan a date later, say yeah and 1v1 you right then, or ghost you").
// The rules, no DOM (offday.js draws it). Who is around comes off tonight's slate: the league's best whose teams don't play.
// What they say back is your name against theirs, then who they are (a competitor says yes, a cold one leaves you on read).
// State: st.days.pk = { ans: {id: {n, a, t}}, plans: [{ id, n, s, name }], rec: {id: [w, l]}, cold: {id: n} }. n = the off day it is
// about (st.days.n), so nothing here needs a clock of its own. Everything reads the league as it is today: a man who was traded
// plays for his new team, and one who retired is simply gone.
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined', HR = isBrowser ? (window.HR = window.HR || {}) : (global.HR || {});
  function S() { return isBrowser ? HR.Sim : global.HR && global.HR.Sim; }
  function Dy() { return isBrowser ? HR.Days : global.HR && global.HR.Days; }
  function En() { return isBrowser ? HR.Endorse : global.HR && global.HR.Endorse; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return h >>> 0; }
  function u(s) { return hash(s) / 4294967296; }
  function pick(s, a) { return a[hash(s) % a.length]; }
  function first(n) { return String(n || '').split(' ')[0]; }
  function fill(t, m) { return String(t).replace(/\{(\w+)\}/g, function (a, k) { return m[k] != null ? m[k] : a; }); }
  var BEST = 40, EN = 8, MAXPLAN = 3;   // how deep "the best players" goes, what a run costs, how many dates you can hold at once

  function mem(st) {
    var D = Dy().ensure(st), K = D.pk; if (!K) K = D.pk = { ans: {}, plans: [], rec: {}, cold: {} };
    if (K.s !== st.season) { K.s = st.season; K.ans = {}; K.cold = {}; K.plans = []; }   // a new season: old plans are off, what you did to each other isn't
    if (K.plans.length) K.plans = K.plans.filter(function (x) { return x.n >= (D.n || 0) && who(st, x.id); });
    return K;
  }
  function teamOf(st, id) { return st.league.teams.filter(function (t) { return t.roster.some(function (p) { return p.id === id; }); })[0] || null; }
  function who(st, id) { var t = teamOf(st, id); return t && t.id !== st.player.teamId ? t.roster.filter(function (p) { return p.id === id; })[0] : null; }
  function fansOf(st, p) { var E = En(); try { if (E && E.fansOf) return E.fansOf(st, p); } catch (e) { /* the estimate */ } return p.superstar ? 5e6 : p.star ? 8e5 : 15000 + Math.pow(Math.max(0, (p.ovr || 60) - 55), 2) * 900; }
  function crowd(f) { return clamp(Math.log(Math.max(1e4, +f || 0) / 1e4) / Math.log(1500), 0, 1); }   // 10K fans .. 15 million
  // how big a name you are, and how big he is, on the same 0..1
  function myName(st) { var P = st.player; return clamp(0.5 * clamp((+P.fame || 0) / 100, 0, 1) + 0.5 * crowd(P.fans), 0, 1); }
  function hisName(st, p) { return clamp(0.5 * (p.superstar ? 0.95 : p.star ? 0.7 : clamp(((p.ovr || 60) - 62) / 36, 0, 0.75)) + 0.5 * crowd(fansOf(st, p)), 0, 1); }

  // off tonight: nobody on his team has a game on the slate
  function playing(st) { var o = {}; Dy().gamesToday(st).forEach(function (g) { o[g.home.id] = 1; o[g.away.id] = 1; }); return o; }
  function tomorrow(st) { var g = null; try { g = S().nextGame(st); } catch (e) { g = null; } var o = g && g.opp; return o ? (o.id || o) : null; }
  // is your night still open (one run a night, like everything else), and have you promised it to anybody
  function nightOpen(st) {
    var D = Dy(); if (!D.isOff(st) || !D.canUse(st, 'night')) return 'Your day is full';
    if ((+st.player.energy || 0) < EN) return 'Too tired';
    return null;
  }
  function odds(st, p) {
    var t = p.traits || {}, g = myName(st) - hisName(st, p), K = mem(st), r = K.rec[p.id] || [0, 0], h = ((+t.hustle || 50) - 50) / 100, c = ((+t.compassion || 50) - 50) / 100;
    var yes = clamp(0.52 + 1.15 * g + 0.5 * h + (r[0] > r[1] ? 0.18 : r[0] + r[1] ? 0.08 : 0), 0.05, 0.88);   // the man you beat wants it back
    var ghost = clamp(0.2 - 1.1 * g - 0.7 * c - (r[0] + r[1] ? 0.15 : 0), 0.02, 0.88);
    if (yes + ghost > 0.95) { var k = 0.95 / (yes + ghost); yes *= k; ghost *= k; }
    return { yes: yes, ghost: ghost, later: 1 - yes - ghost, gap: g };
  }
  function wordFor(o) { return o.ghost > 0.6 ? 'LONG SHOT' : o.yes > 0.5 ? 'LIKELY' : 'MAYBE'; }
  // the list: [{ id, p, team, ovr, fans, word, state, plan, rec }], the one you have a date with first, then the best first
  function available(st) {
    var D = Dy(); if (!D.isOff(st)) return [];
    var K = mem(st), DD = D.ensure(st), n = DD.n || 0, busy = playing(st), my = st.player.teamId, all = [];
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { all.push([p, t]); }); });
    all.sort(function (a, b) { return (b[0].ovr || 0) - (a[0].ovr || 0) || (a[0].id < b[0].id ? -1 : 1); });
    var due = plansOn(st, n).map(function (x) { return x.id; });
    return all.filter(function (x, i) { return x[1].id !== my && (due.indexOf(x[0].id) >= 0 || (i < BEST && !busy[x[1].id])); }).map(function (x) {
      var p = x[0], a = K.ans[p.id], o = odds(st, p), pl = K.plans.filter(function (q) { return q.id === p.id; })[0] || null;
      return { id: p.id, p: p, team: x[1], ovr: Math.round(p.ovr || 0), fans: fansOf(st, p), word: wordFor(o), plan: pl, due: !!(pl && pl.n === n), rec: K.rec[p.id] || null,
        state: pl && pl.n === n ? 'due' : pl ? 'plan' : a && a.n === n ? a.a : (K.cold[p.id] || 0) > n ? 'cold' : null };
    }).sort(function (a, b) { return (b.due ? 1 : 0) - (a.due ? 1 : 0); });
  }
  function plansOn(st, n) { return mem(st).plans.filter(function (x) { return x.n === n; }); }
  function due(st) { var D = Dy().ensure(st), x = D && D.off ? plansOn(st, D.n || 0)[0] : null; return x ? { id: x.id, p: who(st, x.id), team: teamOf(st, x.id) } : null; }

  // the next off day he can do: nothing else of yours on it (a date you promised, the studio, another run)
  function slotFor(st, id) {
    var K = mem(st), n = Dy().ensure(st).n || 0, w = Dy().week(st, 13), want = 1 + hash(id + ':when:' + n) % 3, free = [];
    w.forEach(function (x) { if (!x.off || x.today) return; var k = Math.ceil(x.d / 2); if (!x.date && !x.studio && !plansOn(st, n + k).length) free.push({ k: k, d: x.d }); });
    if (!free.length || K.plans.length >= MAXPLAN) return null;
    return free.filter(function (x) { return x.k >= want; })[0] || free[free.length - 1];
  }
  var TXT = {
    yes: ['say less. be there in 20', 'bet. bring a ball', 'lol you sure? ok. park in 20', 'been waiting on somebody to ask me that', 'yeah. winner keeps the court', 'on my way. loser buys food'],
    yesBig: ['{me}?? been wanting this one. on my way', 'oh this is going to be all over Tweeter. 20 minutes', 'you already know. pulling up', 'finally. i thought you were ducking me'],
    back: ['run it back. i owe you one', 'you got lucky last time. 20 minutes', 'been thinking about that last one. on my way'],
    later: ['can\'t tonight. {day}?', 'legs are cooked today. {day}, same park', 'i got you. {day} though', 'not tonight, family is in town. let\'s do {day}', 'i want you at 100%. {day}'],
    opp: ['we play each other tomorrow lol. {day}', 'save it for tomorrow night. park on {day}'],
    full: ['can\'t tonight and my week is packed. hit me another time', 'not this week. ask me again though'],
    ask: ['1s at the park tonight? first to 11', 'you, me, the park. first to 11. tonight', 'you off today too? pull up to the park, 1v1']
  };
  // text him. -> { a: 'yes' | 'later' | 'ghost' | 'full', ask, t (what he said), d, day } The same answer all day, however often you look
  function ask(st, id) {
    var p = who(st, id), D = Dy(), DD = D.ensure(st), K = mem(st), n = DD.n || 0; if (!p || !D.isOff(st)) return null;
    var had = K.ans[id], key = id + ':' + st.season + ':' + n, me = first(st.player.name), q = pick(key + ':ask', TXT.ask);
    if (had && had.n === n) return Object.assign({ ask: q }, had);
    if (K.plans.some(function (x) { return x.id === id; }) || (K.cold[id] || 0) > n) return null;
    var o = odds(st, p), v = u(key + ':v'), a = v < o.yes ? 'yes' : v < o.yes + o.ghost ? 'ghost' : 'later', r = { n: n, a: a }, t = teamOf(st, id), rival = t && t.id === tomorrow(st), r0 = K.rec[id];
    if (a === 'yes' && (rival || nightOpen(st))) { a = 'later'; }   // the night before you play each other, or you have no night left to give him
    if (a === 'later') {
      var s = slotFor(st, id);
      if (!s) { a = 'full'; r.t = pick(key + ':t', TXT.full); }
      else { r.d = s.d; r.day = D.dayWord(st, s.d); r.t = fill(pick(key + ':t', rival ? TXT.opp : TXT.later), { day: r.day }); K.plans.push({ id: id, n: n + s.k, s: st.season, name: p.name }); }
    } else if (a === 'yes') r.t = fill(pick(key + ':t', r0 && r0[0] > r0[1] ? TXT.back : o.gap > 0.12 ? TXT.yesBig : TXT.yes), { me: me });
    else K.cold[id] = n + 2 + hash(key + ':c') % 3;   // left on read, and he isn't going to see the next one either
    r.a = a; K.ans[id] = r;
    return Object.assign({ ask: q }, r);
  }
  function cancel(st, id) { var K = mem(st), i = K.plans.map(function (x) { return x.id; }).indexOf(id); if (i < 0) return false; K.plans.splice(i, 1); K.cold[id] = (Dy().ensure(st).n || 0) + 2; return true; }
  // can you play him tonight: he said yes, or this is the day
  function canPlay(st, id) { var K = mem(st), n = Dy().ensure(st).n || 0, a = K.ans[id]; if (!who(st, id)) return 'He is not around any more.'; if (!(a && a.n === n && a.a === 'yes') && !plansOn(st, n).some(function (x) { return x.id === id; })) return 'He has not said yes.'; return nightOpen(st); }

  // how it went -> what it does for you. The bigger his name next to yours, the more there is to win
  function settle(st, id, res) {
    var K = mem(st), p = who(st, id), n = Dy().ensure(st).n || 0; if (!p) return { fx: {} };
    var r = K.rec[id] || (K.rec[id] = [0, 0]), up = clamp(0.5 + hisName(st, p) - 0.6 * myName(st), 0.15, 1.2), mg = (res.us || 0) - (res.them || 0);
    K.plans = K.plans.filter(function (x) { return !(x.id === id && x.n === n); }); K.ans[id] = { n: n, a: 'played' };
    r[res.won ? 0 : 1]++;
    var ks = Object.keys(K.rec); if (ks.length > 120) ks.slice(0, ks.length - 120).forEach(function (k) { if (k !== id) delete K.rec[k]; });
    if (res.won) return { fx: { fansP: 0.004 + 0.011 * up, fame: up > 0.45 ? 1 : 0, xp: Math.round(14 + 14 * up) }, up: up, rec: r };
    if (res.quit) return { fx: { haters: 40 + Math.round((+st.player.fans || 0) * 0.002) }, up: up, rec: r };
    return { fx: Object.assign({ fansP: 0.0015 + 0.003 * up, xp: 10 }, mg <= -8 && up < 0.5 ? { haters: 20 + Math.round((+st.player.fans || 0) * 0.0008) } : {}), up: up, rec: r };
  }
  // ---- days.js calls these
  // an off day begins. Something you promised before (a date, the studio) moves the run to the next off day
  function onDay(st, taken) { var K = mem(st), n = Dy().ensure(st).n || 0; if (taken) K.plans.forEach(function (x) { if (x.n === n) { x.n++; while (K.plans.some(function (y) { return y !== x && y.n === x.n; })) x.n++; } }); }
  // his team can't have a game on the day you two picked: skip it when tonight's half of the slate is drawn
  function holds(st, n) { var o = {}; plansOn(st, n).forEach(function (x) { var t = teamOf(st, x.id); if (t) o[t.id] = 1; }); return o; }
  // you went to sleep: he was at the park on his own
  function endDay(st) {
    var K = mem(st), n = Dy().ensure(st).n || 0, out = null;
    K.plans = K.plans.filter(function (x) { if (x.n !== n) return true; K.cold[x.id] = n + 6; var p = who(st, x.id); if (p) out = { id: x.id, t: pick(x.id + n, ['{F} waited at the park for an hour. "All that talk," he texts.', '{F} posts a photo of an empty court. No caption. Everybody knows who it is about.']).replace('{F}', p.name) }; return false; });
    return out;
  }
  var C = { BEST: BEST, EN: EN, available: available, ask: ask, canPlay: canPlay, settle: settle, odds: odds, word: wordFor, due: due, plans: function (st) { return mem(st).plans; }, plansOn: plansOn, cancel: cancel, onDay: onDay, holds: holds, endDay: endDay, who: who, teamOf: teamOf, myName: myName, hisName: hisName, nightOpen: nightOpen };
  HR.Challenge = C;
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})();
