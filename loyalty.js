// Hardwood Rivals — HR.Loyalty (v117, Shine: "add a loyalty system to each player").
// Every player has a LOYALTY, 25-99 (p.loy), and it decides how much his own team means to him when money, winning and
// other cities pull the other way:
//   - his next deal: a loyal man takes less to stay (the hometown discount), a mercenary wants the last dollar and likes to
//     hear the whole market first. How much less depends on what he has there: years, the GM, the coach, the losing.
//   - free agency: his old team, a team he once gave years to, and the team of his home state all get a pull.
//   - trade requests: losing, a broken relationship or a buried role makes a man want out. Loyalty is what holds him.
//   - his own team: GMs who care about their people pay a loyal man a little more and are slower to trade him; teams think
//     twice before they give up a lot for the last year of a man who never stays.
// It starts with who he is (his origin, how he chose his college, his own nature) and moves with what happens to him: years in
// one place and titles raise it, losing wears on it, being traded away hurts it, and it drifts back toward his nature.
// Your own loyalty is what you do. Nothing here draws from a random stream or looks at a name: a player nobody has set yet
// is read from himself, so old saves keep the people they had and every generated class works the same way.
// Rules only; the front office (frontoffice.js) uses them. Plain JS, no DOM: also require()-able in Node.
(function () {
  'use strict';
  var LO = 25, HI = 99, MID = 52, MINE = 55;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function u01(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
  function bell(s) { return (u01(s + '~a') + u01(s + '~b') + u01(s + '~c') - 1.5) * 2; }   // a fixed bell-curve number (spread 1) for a key
  var nodeO = null, nodeD = null;
  function O() { return (typeof window !== 'undefined' && window.HR && window.HR.Origins) || nodeO || (nodeO = require('./origins.js')); }
  function D() { return (typeof window !== 'undefined' && window.HR && window.HR.CollegeData) || nodeD || (nodeD = require('./collegedata.js')); }
  function originMod(id) { return id ? O().loyalty(id) : 0; }
  function mine(p) { return !!(p && (p.isMe || p.id == null || p.id === 'me')); }

  // ------------------------------------------------------------------ who he is
  function natural(p) {
    var o = originMod(p.origin) + originMod(p.origin2);
    if (mine(p)) return clamp(MINE + o, LO, HI);
    if (p.loyN != null) return p.loyN;   // carried over from college, or set by the commissioner
    return Math.round(clamp(MID + o + bell('loy' + p.id + ':' + (p.seed || 0)) * 15, LO, HI));
  }
  function of(p) { return p && p.loy != null && isFinite(+p.loy) ? clamp(+p.loy, LO, HI) : natural(p || {}); }
  // -0.5 (a mercenary) .. 0 (most people) .. 1 (one team for life)
  function lean(p) { return (of(p) - 50) / 50; }
  function set(p, v) { p.loy = p.loyN = Math.round(clamp(+v, LO, HI)); }
  function move(p, d) { p.loy = Math.round(clamp(of(p) + d, LO, HI)); return p.loy; }
  // the loyalty he showed as a recruit (0..1) is the same man a few years later
  function fromCollege(p, l) { p.loy = p.loyN = Math.round(clamp(MID + originMod(p.origin) + (l - 0.5) * 52 + bell('loy' + p.id + ':' + (p.seed || 0)) * 6, LO, HI)); }

  // ------------------------------------------------------------------ what he has there
  // c: { yrs, gr (the GM), cr (the coach), rings, miss (seasons in a row without the playoffs), drafted }. -1 .. 1
  function bond(c) {
    return clamp(Math.min(8, c.yrs || 0) * 0.08 + (c.gr || 0) / 100 * 0.5 + (c.cr || 0) / 100 * 0.25 + (c.rings ? 0.1 : 0) + (c.drafted ? 0.1 : 0) - Math.min(4, c.miss || 0) * 0.08, -1, 1);
  }
  // how much more a dollar from his own team is worth to him: 0.1 = he would take about 10% less to stay
  function stay(p, c) {
    var L = lean(p), b = bond(c);
    return L >= 0 ? L * (0.05 * (1 + Math.min(0, b)) + 0.13 * Math.max(0, b)) : L * 0.3;
  }
  // the chance he will not talk before free agency opens: he wants to hear what everybody would pay
  function tests(p, c) { return clamp((54 - of(p)) / 22, 0, 1) * 0.92 * (1 - 0.3 * Math.max(0, bond(c))); }
  // a man who does not care where he plays also cares less who he plays for
  function ties(p) { return 1 + lean(p) * 0.5; }

  // ------------------------------------------------------------------ home
  // The clubs' towns are made up; this is the part of the map each one stands on, for the pull of home.
  var AT = { kes: 'WA', irn: 'MD', red: 'CA', gln: 'VA', lum: 'TN', ash: 'OR', cal: 'MA', fro: 'MN', dun: 'NJ', brw: 'MI', emb: 'PA', jun: 'NM', sal: 'AL', cob: 'CA', tal: 'KS',
    ves: 'NC', gra: 'OH', sol: 'SC', thw: 'KY', cpl: 'TX', stf: 'TX', rav: 'NY', hic: 'CO', blm: 'AZ', nor: 'ME', slv: 'NV', oak: 'GA', cyp: 'LA', zep: 'IL', mos: 'FL' };
  var NEAR = 260;   // miles between the middles of two states: close enough for family to drive over
  function home(p, tid) {   // 2 his home state, 1 next door, 0 neither
    var ct = p && p.col && p.col.ct; if (!ct || ct[0] < 0 || !AT[tid]) return 0;
    var X = D(), s = X.SI[AT[tid]]; return s === ct[0] ? 2 : X.miles(s, ct[0]) <= NEAR ? 1 : 0;
  }
  function homePull(p, tid) { var h = home(p, tid); return h ? (0.015 + 0.05 * clamp((of(p) - 35) / 64, 0, 1)) * (h === 2 ? 1 : 0.45) : 0; }
  // a team he gave years to, before he left (p.exT: { team id: seasons })
  function backPull(p, tid) { var y = p && p.exT && p.exT[tid]; return y ? Math.min(8, y) * 0.009 * Math.max(0, lean(p)) : 0; }
  function leave(p, tid, yrs) { if (!tid || !(yrs >= 3)) return; p.exT = p.exT || {}; p.exT[tid] = Math.max(p.exT[tid] || 0, yrs); }

  // ------------------------------------------------------------------ what moves it
  // one more season: o = { s, yrs, champ, miss }
  function year(p, o) {
    var v = of(p), n = natural(p), k = p.id + ':' + o.s, d = (n - v) * 0.12;
    if (o.yrs >= 3) d += 0.5;
    if (o.champ) d += 2;
    if (o.miss >= 2) d -= 0.5;
    d = Math.floor(Math.abs(d) + u01('ly' + k)) * (d < 0 ? -1 : 1);
    p.loy = Math.round(clamp(v + d, LO, HI));
  }
  // traded away without asking: the more he had there, the more it takes out of him
  function traded(p, c) { return move(p, -Math.round(1 + 6 * Math.max(0, bond(c)))); }

  // ------------------------------------------------------------------ wanting out
  // c: bond's fields plus { rank (1 = best team), n (teams), q (0 a role player .. 1 a superstar), buried, age, first (his rookie deal) }
  // Returns { x: the chance he asks this window, why }.
  function wantOut(p, c) {
    var L = lean(p), R = [
      ['lose', (Math.min(4, c.miss || 0) * 0.24 + (c.rank > c.n * 0.66 ? 0.35 : 0)) * (0.6 + (c.q || 0))],
      ['gm', clamp((-(c.gr || 0) - 5) / 25, 0, 1.5)],
      ['coach', clamp((-(c.cr || 0) - 6) / 24, 0, 1.2)],
      ['role', c.buried ? 0.95 : 0],
      ['ring', c.age >= 30 && !c.rings && c.rank > c.n * 0.4 ? 0.55 + (c.q || 0) * 0.5 : 0]
    ].sort(function (a, b) { return b[1] - a[1]; });
    var x = R[0][1] + R[1][1] * 0.6 + R[2][1] * 0.3 - (L >= 0 ? L * 1.6 : L * 0.9) - Math.max(0, bond(c)) * 0.5 - (c.first ? 0.45 : 0);
    return { x: clamp((x - 0.8) * 0.42, 0, 0.6), why: R[0][0] };
  }

  // ------------------------------------------------------------------ words
  function word(v) { return v >= 85 ? 'One-team man' : v >= 68 ? 'Loyal' : v >= 46 ? 'Open-minded' : v >= 34 ? 'Looks around' : 'Mercenary'; }
  var ABOUT = 'How much his own team means to him. A loyal player takes less money to stay, gives his team the first word, and rides out the bad years. A mercenary goes where the best offer is, and asks for a trade when things go wrong. Years in one place and titles raise it. Losing and being traded away lower it.';

  var L = { LO: LO, HI: HI, AT: AT, ABOUT: ABOUT, natural: natural, of: of, lean: lean, set: set, move: move, fromCollege: fromCollege, bond: bond, stay: stay, tests: tests, ties: ties,
    home: home, homePull: homePull, backPull: backPull, leave: leave, year: year, traded: traded, wantOut: wantOut, word: word };
  if (typeof window !== 'undefined') { window.HR = window.HR || {}; window.HR.Loyalty = L; }
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})();
