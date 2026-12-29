// Hardwood Rivals — HR.Wants (v161, Shine: "players contracts should be based off of how many minutes they want, how bad they want to
// play for a contender, if they like to stay close to home or party, and obviously how much they want to get paid").
// Every player weighs five things when he picks a team, each 0 to 1 (0.5 is most people):
//   money  how much the number on the contract decides it
//   mins   how much he wants to be on the floor
//   win    how badly he wants to play for a contender
//   home   how much it pulls him to be near his home state
//   fun    how much he likes a big city and its nights
// They come from who he is: his nature (his id and seed), compassion (his love for the game), hustle, loyalty, age and rings. A player
// who came through the college game keeps what he wanted as a recruit (p.wn). Nothing here draws from a random stream or looks at a name,
// so an old save and every generated class work the same way. Rules only, used by the front office. Plain JS, no DOM.
(function () {
  'use strict';
  var KEYS = ['money', 'mins', 'win', 'home', 'fun'], WORD = { money: 'Money', mins: 'Minutes', win: 'Winning', home: 'Close to home', fun: 'Big city' };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function u01(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
  function bell(s) { return (u01(s + '~a') + u01(s + '~b') + u01(s + '~c') - 1.5) * 2; }
  function mine(p) { return !!(p && (p.isMe || p.id == null || p.id === 'me')); }
  var EVEN = { money: 0.5, mins: 0.5, win: 0.5, home: 0.5, fun: 0.5 };
  // loy: his loyalty (25-99). Your own player has no wants here: those are yours to have
  function of(p, loy) {
    if (!p || mine(p)) return EVEN;
    var k = p.id + ':' + (p.seed || 0), T = p.traits || {}, heart = ((T.compassion != null ? +T.compassion : 50) - 50) / 50, hus = ((T.hustle != null ? +T.hustle : 50) - 50) / 50;
    var L = ((loy == null ? 52 : loy) - 52) / 50, age = p.age || 26, w = p.wn, b = function (key, i) { return w ? (w[i] / 100 - 0.5) * 0.9 : bell('w' + key + k) * 0.17; };
    return {
      money: clamp(0.5 + b('money', 0) - heart * 0.28 - L * 0.2, 0, 1),
      mins: clamp(0.5 + b('mins', 1) + hus * 0.2 + (age <= 25 ? 0.08 : age >= 33 ? -0.18 : 0), 0, 1),
      win: clamp(0.5 + b('win', 2) + heart * 0.42 + clamp((age - 27) * 0.025, -0.08, 0.2) + (age >= 30 && !p.rings ? 0.08 : 0), 0, 1),
      home: clamp(0.42 + b('home', 3) + L * 0.3, 0, 1),
      fun: clamp(0.42 + (w ? 0 : bell('wfun' + k) * 0.24) + (w ? bell('wfun' + k) * 0.24 : 0) - hus * 0.3 - heart * 0.15 + (age <= 26 ? 0.06 : age >= 31 ? -0.1 : 0), 0, 1)
    };
  }
  // how much a want counts next to an ordinary player's: 0.4 to 1.6
  function k(v) { return 0.4 + v * 1.2; }
  // everything that is not money counts less to a man who is here for the money
  function rest(w) { return 1.45 - w.money * 0.9; }
  // the part of his price he gives up for a real shot at a title. shot 0..1: how good the team's chances are. It takes heart:
  // a player who only likes the game a normal amount wants to be paid by contenders too
  function cut(p, w, shot) {
    if (!p || mine(p)) return 0;
    var heart = p.traits && p.traits.compassion != null ? +p.traits.compassion : 50;
    return clamp((heart - 50) / 40, 0, 1) * clamp((w.win - 0.4) / 0.5, 0, 1) * clamp(shot, 0, 1) * 0.24 * ((p.age || 26) <= 25 ? 0.6 : 1) / (1 + (p.rings || 0) * 0.8);   // the next ring is worth less to him than the first
  }
  // what he would tell you matters most, strongest first (nothing when nothing stands out)
  function top(w, n) { return KEYS.filter(function (x) { return w[x] >= 0.62; }).sort(function (a, b) { return w[b] - w[a]; }).slice(0, n || 2); }
  var W = { KEYS: KEYS, WORD: WORD, of: of, k: k, rest: rest, cut: cut, top: top, EVEN: EVEN };
  if (typeof window !== 'undefined') { window.HR = window.HR || {}; window.HR.Wants = W; }
  if (typeof module !== 'undefined' && module.exports) module.exports = W;
})();
