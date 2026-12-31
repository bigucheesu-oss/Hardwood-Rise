// Hardwood Rivals — HR.Tools (v107, Shine: "give a reason a scout would pick a player with good athleticism").
// Three traits behind the 13 ratings, 25-99, for every player in the college game and the pros, you included:
//   ATHLETICISM  p.ath, a gift. Runs LAYUP, DUNK, PERIMETER D, STEAL and BLOCK.
//                Above all: how much more he gains before he declines (v108). High, he keeps growing past what the scouts project.
//   IQ           p.iq, learned. Runs PASSING, DRIBBLING, MID-RANGE, THREE and FREE THROW.
//                Above all: how well he reads the game (v116, mind()): the kick-out before the help arrives, the cutter, where to be
//                on defense. That is why he develops faster too (v108), his Passing most of all (feel()).
//   BUILD        his body for his position: height, reach, weight. Never stored. Runs INSIDE, REBOUND and INTERIOR D.
//                Decides how much contact he can play through.
// v108 (Shine: "it should mainly be iq effects how fast they develop and athleticism is how much more until they regress"):
// those two jobs are the big ones; everything else a trait does (the floor, old age) is a small extra.
// Nothing here draws from a random stream: a value nobody has set yet is read from the player himself (his ratings, his
// body, his seed), so a league, a save or a generated class is the same people it was, now with a reason behind them.
// Rules on numbers only, never on names. Plain JS, no DOM: also require()-able in Node.
(function () {
  'use strict';
  var POS = ['PG', 'SG', 'SF', 'PF', 'C'];
  var KEYS = ['layup', 'dunk', 'inside', 'mid', 'three', 'ft', 'dribble', 'pass', 'reb', 'perD', 'intD', 'steal', 'block'];
  var RUNS = { ath: ['layup', 'dunk', 'perD', 'steal', 'block'], iq: ['pass', 'dribble', 'mid', 'three', 'ft'], build: ['inside', 'reb', 'intD'] };
  var OF = {}; for (var g0 in RUNS) RUNS[g0].forEach(function (k) { OF[k] = g0; });
  var POS_H = { PG: 74.5, SG: 77, SF: 79, PF: 81, C: 83.8 };
  // what is normal for a position next to the overall: [usual gap, spread] per rating, in KEYS order
  var USUAL = {
    PG: [[-1, -9, -13, 0, 0, -1, 7, 6, -14, -3, -16, -1, -16], [4, 5, 3, 5, 6, 6, 6, 6, 4, 7, 4, 5, 4]],
    SG: [[-2, -6, -12, 4, 7, 5, -2, -3, -12, -3, -15, -4, -14], [5, 6, 4, 4, 6, 5, 6, 6, 4, 8, 4, 6, 4]],
    SF: [[0, -1, -6, 1, 1, 1, -3, -2, -7, -1, -9, -3, -8], [4, 6, 5, 5, 7, 6, 5, 5, 5, 8, 6, 5, 5]],
    PF: [[-3, 2, 3, -5, -7, -6, -10, -6, 3, -8, 3, -9, 0], [4, 6, 3, 5, 5, 5, 5, 5, 3, 6, 5, 4, 4]],
    C: [[-7, 0, 5, -10, -11, -10, -16, -12, 7, -13, 9, -15, 7], [3, 6, 3, 5, 5, 5, 4, 5, 3, 4, 5, 4, 4]] };
  var W_ATH = { layup: 0.7, dunk: 1.5, perD: 1, steal: 0.8, block: 1 }, W_IQ = { pass: 1.6, dribble: 0.7, mid: 0.7, three: 0.5, ft: 0.7 };
  var LO = 25, HI = 99;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function u01(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
  function bell(s) { return (u01(s + '~a') + u01(s + '~b') + u01(s + '~c') - 1.5) * 2; }   // a fixed bell-curve number (spread 1) for a key
  function posOf(p) { var x = p.pos || p.position; return USUAL[x] ? x : 'SF'; }
  var MID = { PG: [-0.54, 0.15], SG: [-0.55, 0.07], SF: [-0.56, -0.17], PF: [-0.71, -0.76], C: [-0.83, -0.9] };   // the average lean at each position [ath, iq], taken back out: nobody is a poor athlete for being a guard
  function lean(at, o, pos, W) {   // how far these skills stand above what his overall and position promise
    var U = USUAL[pos], s = 0, w = 0; for (var k in W) { var i = KEYS.indexOf(k); s += W[k] * clamp(((+at[k] || 50) - o - U[0][i]) / U[1][i], -2.5, 2.5); w += W[k]; } return s / w - MID[pos][W === W_ATH ? 0 : 1];
  }

  // ------------------------------------------------------------------ what a value should be
  // par: the usual value for a player of this overall (and, for IQ, this age). Everything below is measured from par, so
  // the traits move players apart without making the league as a whole better or worse.
  function seen(age) { return age <= 25 ? -7 + clamp(age - 17, 0, 8) * 1.4 : 4.2 + clamp(age - 25, 0, 10) * 0.9; }   // what the years teach
  function athPar(o) { return 53 + (o - 64) * 0.7; }
  function iqPar(o, age) { return 51 + (o - 64) * 0.4 + seen(age || 25); }
  var BUILD_PAR = 58;
  function wear(p) { return Math.max(0, p.declAt || p.declSet ? (p.age - (p.declSet || p.declAt) + 1) * 4 : 0) + clamp((p.age || 25) - 29, 0, 6); }   // what the years have taken from his legs

  // v: { attrs, peak, ovr, pot, pos, age, seed or id, traits }. top = the player he can become, if that is known.
  function base(p) { var a = p.peak || (p.build && typeof p.build === 'object' && p.build.dunk != null ? p.build : p.attrs) || {}; return a; }
  function level(p, a, ovrFor) { return ovrFor ? ovrFor(a, posOf(p)) : p.peak && p.pot ? p.pot : sk(p) || 64; }
  function sk(p) { return p.ovr == null ? p.ovr : p.ovr - (p.ib || 0); }   // v138: his 13 ratings alone, without what Intangibles add
  function key(p) { return String(p.isMe || p.id == null ? 'me' : p.id) + ':' + (p.seed || 0); }
  function ath0(p, ovrFor) {
    var a = base(p), o = level(p, a, ovrFor), n = p.isMe ? 0 : bell(key(p) + 'ath') * 8;
    return Math.round(clamp(athPar(o) + lean(a, o, posOf(p), W_ATH) * 11 + n - wear(p), LO, HI));
  }
  function iq0(p, ovrFor) {
    var a = base(p), o = level(p, a, ovrFor), n = p.isMe ? 0 : bell(key(p) + 'iq') * 9, c = p.traits && p.traits.composure != null ? +p.traits.composure : 50;
    return Math.round(clamp(iqPar(o, p.age) + lean(a, o, posOf(p), W_IQ) * 6 + (c - 50) * 0.12 + n, LO, HI));
  }
  function ath(p) { return p && p.ath != null ? +p.ath : p ? ath0(p) : 50; }
  function iq(p) { return p && p.iq != null ? +p.iq : p ? iq0(p) : 50; }
  // v156: who is used as a big man: in the paint, setting screens, on the block. A center, anybody 6'10" and up, a 6'8" power forward. But not a
  // forward up to 6'11" who can handle it and is as good facing the basket as with his back to it: he plays like the wing he is
  function big(p) {
    var a = p && p.attrs || {}, x = p && (p.pos || p.position), h = p && p.look && +p.look.heightIn || POS_H[x] || 78, d = +a.dribble || 0;
    if (x === 'C') return true;
    return (h >= 82 || x === 'PF' && h >= 80) && !(h <= 83 && d >= 70 && d >= (+a.inside || 0) - 14);
  }
  function build(p) {
    var L = p && p.look || {}, pos = posOf(p || {}), h = +L.heightIn || POS_H[pos], w = +L.weightLb || 185 + (h - 74) * 7, ape = (+L.wingspanIn || h + 4) - h, dw = w - (185 + (h - 74) * 7);
    if (L.cmStrength != null) dw = (L.cmStrength - 62) * 0.8;   // a strength the commissioner set by hand
    return Math.round(clamp(BUILD_PAR + (h - POS_H[pos]) * 3.6 + (ape - 4) * 2.4 + clamp(dw, -30, 16) * 0.5 - Math.max(0, dw - 26) * 0.6, LO, HI));
  }
  function of(p) { return { ath: ath(p), iq: iq(p), build: build(p) }; }
  // give a player his values for good (they move with age from here on)
  function set(p, ovrFor) { if (p && p.attrs) { if (p.ath == null) p.ath = ath0(p, ovrFor); if (p.iq == null) p.iq = iq0(p, ovrFor); } return p; }

  // ------------------------------------------------------------------ what they do
  // 1. How much more. Next to two players with the same projection, the better athlete (and, a little, the better body) has
  //    more left in him before he declines: OVR points on top of the ceiling he was drafted with, -7..+7.
  function room(p) { return p.potB || p.pot || sk(p); }   // potB: the projection he came with, once he has outgrown it
  function upside(p) { return clamp((ath(p) - athPar(room(p))) * 0.25 + (build(p) - BUILD_PAR) * 0.03, -7, 7); }
  // 2. How fast. A smart player closes much more of the gap every summer, a slow one much less.
  function learn(p) { return clamp(1 + (iq(p) - iqPar(room(p), p.age)) * 0.042, 0.35, 2.1); }
  function pace(v) { return 1 + clamp((v - 55) * 0.006, 0, 0.25); }   // your own player: the XP a season gives, from your IQ
  // 3. Which ratings move. A trait pulls the ratings it runs: they grow more in a summer, and are lost more slowly, when it is high.
  function pull(p, up) {
    var t = of(p), o = sk(p) || 64, d = { ath: t.ath - athPar(o), iq: t.iq - iqPar(o, p.age), build: t.build - BUILD_PAR }, r = {};
    KEYS.forEach(function (k) { r[k] = k === 'pass' && up ? clamp(1 + d.iq * 0.045, 0.3, 2) : clamp(1 + d[OF[k]] * (up ? 0.025 : -0.02), 0.5, 1.6); });
    return r;
  }
  // v116: Passing is reading the game, so it follows his IQ the closest. What a summer's work on it (gain) is worth to him on
  // top: the smart passer gets more out of it and picks some up just by playing, the other one gets less. Whole points, no dice.
  function feel(p, gain) {
    var d = iq(p) - iqPar(sk(p) || 64, p.age), has = p.attrs && +p.attrs.pass || 50, x = Math.max(0, gain) * clamp(d * 0.03, -0.6, 0.7);
    if (d > 4 && has < iq(p) + 10) x += clamp((d - 4) * 0.06, 0, 1.2) * ((p.age || 25) <= 27 ? 1 : 0.5);
    var f = Math.floor(x); return f + (u01(key(p) + 'feel' + (p.age || 25)) < x - f ? 1 : 0);
  }
  function passOff(p) { return iq(p) >= 70 ? 1 : 0; }   // your own player: from a B+ IQ on, a Passing upgrade costs a point less
  // 4. Getting old. The legs go first; a smart veteran loses a touch less (OVR points a summer, -0.4..+0.4).
  function savvy(p) { return clamp((iq(p) - iqPar(sk(p), p.age)) * 0.025, -0.4, 0.4); }
  // 5. On the floor: how much better (or worse) he plays than his overall says, in OVR points, -2..+2.
  function edge(p) { return clamp((ath(p) - athPar(sk(p) || 64)) * 0.02 + (iq(p) - iqPar(sk(p) || 64, p.age)) * 0.03 + (build(p) - BUILD_PAR) * 0.04, -2, 2); }
  // the same three, each -1..1, for the box scores and the live game
  function off(p) {
    if (!p || p.ovr == null) return { ath: 0, iq: 0, build: 0 };
    var o = sk(p), t = of(p);
    return { ath: clamp((t.ath - athPar(o)) / 45, -0.7, 0.7), iq: clamp((t.iq - iqPar(o, p.age)) / 45, -0.7, 0.7), build: clamp((t.build - BUILD_PAR) / 25, -1, 1) };
  }
  // v116 (Shine: "iq is how well a player understands basketball"): how well he reads the game, -1..1 around an ordinary pro. This
  // one is the plain number, not next to his overall: a rebuilding team's 85 IQ sees the same floor as a champion's.
  function mind(p) { return !p || p.ovr == null && p.iq == null ? 0 : clamp((iq(p) - 58) / 27, -1, 1); }
  // one year older (sim.js, agePlayer). r(): 0..1 from the league's dice. down: his decline has started
  function year(p, down, r) {
    var rnd = function (x) { var f = Math.floor(x); return f + (r() < x - f ? 1 : 0); }, a = p.age;
    p.ath = clamp(p.ath - (down ? 3 + rnd(r() * 2) : a >= 29 ? rnd(0.7) : 0) + (a <= 22 ? rnd(0.5) : 0), LO, HI);
    p.iq = clamp(p.iq + rnd((a <= 25 ? 1.4 : a <= 35 ? 0.9 : 0.4) * clamp(0.5 + (HI - p.iq) / 80, 0.3, 1.2)), LO, HI);
  }

  // ------------------------------------------------------------------ words
  function grade(v) { return v >= 85 ? 'A+' : v >= 77 ? 'A' : v >= 70 ? 'B+' : v >= 62 ? 'B' : v >= 55 ? 'C+' : v >= 46 ? 'C' : v >= 38 ? 'D' : 'F'; }
  function step(v) { return v >= 85 ? 6 : v >= 77 ? 5 : v >= 70 ? 4 : v >= 62 ? 3 : v >= 55 ? 2 : v >= 46 ? 1 : 0; }
  var WORD = {
    ath: ['Poor', 'Average', 'Solid', 'Good', 'Great', 'Elite', 'Freak'], iq: ['Poor', 'Average', 'Solid', 'Good', 'Great', 'Elite', 'Genius'], build: ['Poor', 'Average', 'Solid', 'Good', 'Great', 'Elite', 'Perfect'] };
  var LABEL = { ath: 'ATHLETICISM', iq: 'IQ', build: 'BUILD' };
  function word(k, v) { return WORD[k][step(v)]; }
  var MEANS = {   // what it means for a prospect, by level: low, middle, high
    ath: ['Not much more in him. Likely to top out below his projection.', 'A normal amount left before he declines.', 'Plenty more in him. Keeps gaining past his projection until he declines.'],
    iq: ['Sees the open man late, and is slow to develop.', 'Reads the game fine. Develops at a normal pace.', 'Reads the floor well. Develops fast, Passing most of all.'],
    build: ['Gets moved off his spots by stronger players.', 'Holds his own physically.', 'Body made for his position. Plays through contact and gets to the line.'] };
  function sees(v) { return v >= 70 ? 2 : v >= 46 ? 1 : 0; }   // how he reads the game: from a B+ on he is ahead of it
  function lvl(v) { return v >= 62 ? 2 : v >= 46 ? 1 : 0; }
  // p, if it is known who: a pro is told against players as good as he is, and by where he is in his career (a school kid by the grade alone: nobody knows his ceiling)
  function means(k, v, p) {
    if (k === 'build' || !p) return MEANS[k][lvl(v)];
    if (p.isMe) return k === 'ath' ? ['Skill has to carry you. Not much speed or lift.', 'Moves well enough on the floor.', 'Fast, and strong above the rim.'][lvl(v)] :
      ['You spot the open man late.', 'You spot the open man in time.', 'You spot the open man early.'][sees(v)] + (pace(v) >= 1.01 ? ' ' + Math.round((pace(v) - 1) * 100) + '% more XP' + (passOff(p) ? ', and Passing costs less.' : '.') : ' It grows every season.');
    if (p.kid || !p.ovr) return MEANS[k][lvl(v)];
    var a = p.age || 25, d = k === 'ath' ? v - athPar(room(p)) : v - iqPar(room(p), a);
    if (k === 'ath') {
      if (p.declAt && a >= p.declAt || p.declSet && a >= p.declSet) return 'Declining. His best years are behind him.';
      if (a >= 27) { var left = room(p) + upside(p) + 1 - sk(p); return left >= 4 ? 'Still has more in him before he declines.' : left >= 2 ? 'A little more in him before he declines.' : 'About as good as he will get.'; }
    } else if (a >= 28) return ['Sees the open man late. Turns it over more than most.', 'Reads the game fine. Done with the big jumps.', 'A step ahead of the play on both ends.'][sees(v)];
    if (k === 'iq') return ['Sees the open man late.', 'Reads the game fine.', 'Sees the pass before it is there.'][sees(v)] + ' ' + ['Slow to develop.', 'Develops at a normal pace.', 'Develops fast, Passing most of all.'][d > 6 ? 2 : d < -6 ? 0 : 1];
    if (k === 'ath' && v >= 62 && d <= 6 && d >= -6) return 'A normal amount left for a player this good.';
    return MEANS[k][d > 6 ? 2 : d < -6 ? 0 : 1];
  }
  function rows(p) { var t = of(p); return ['ath', 'iq', 'build'].map(function (k) { return { k: k, label: LABEL[k], v: t[k], grade: grade(t[k]), word: word(k, t[k]), means: means(k, t[k], p), runs: RUNS[k] }; }); }
  var INFO = [
    { k: 'ath', label: 'Athleticism', runs: 'Layup, Dunk, Perimeter D, Steal, Block', d: 'How much more he gains before he declines. A great athlete keeps getting better past his projection, and a poor one tops out early. It also makes him a little faster. It is a gift, and it fades once he declines.' },
    { k: 'iq', label: 'Basketball IQ', runs: 'Passing, Dribbling, Mid-Range, Three, Free Throw', d: 'How well he reads the game. A smart driver expects the help and zips it to the open man before the defense gets back, and an ordinary one sees him late. He also finds cutters sooner, helps on time and turns it over less. It makes him develop faster, Passing most of all. It grows every year.' },
    { k: 'build', label: 'Build', runs: 'Inside, Rebound, Interior D', d: 'Height, reach and weight for his position. A big build plays through contact, gets to the line and wins the paint. It adds a little to his ceiling too.' }];

  var API = { USUAL: USUAL, KEYS: KEYS, RUNS: RUNS, OF: OF, INFO: INFO, LABEL: LABEL, BUILD_PAR: BUILD_PAR, athPar: athPar, iqPar: iqPar, ath0: ath0, iq0: iq0, ath: ath, iq: iq, wear: wear, build: build, big: big, of: of, set: set,
    room: room, upside: upside, learn: learn, pace: pace, pull: pull, feel: feel, passOff: passOff, savvy: savvy, edge: edge, off: off, mind: mind, year: year, grade: grade, word: word, means: means, rows: rows };
  if (typeof window !== 'undefined') { window.HR = window.HR || {}; window.HR.Tools = API; }
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
