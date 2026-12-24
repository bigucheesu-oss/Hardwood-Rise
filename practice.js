// Hardwood Rise — HR.Practice (v77, Shine: "practice where it brings you to a regular 3d practice court in a practice
// jersey ... based off your build and what went wrong during the game"). What there is to work on, what you should work on
// today and why, who you work with, and what it does for you. The reps themselves are HR.Match's practice mode, the gym is
// HR.Scene's practice dressing, the screens are in ui.js (startPractice). Plain JS, no DOM.
//
//   today(st)          -> { picks: [3 drills with a reason], rest: [the others you can do] }
//   setup(st, id)      -> { drill, prac (for new Match({ street: { prac } })), coach (a roster entry) }
//   finish(st, id, q)  -> the training result ({ ok, xp, statUp, ... }) through the same Sim.train the gym uses
// Everything reads your ratings, your caps and last night's numbers, so it fits any build in any season.
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined', HR = isBrowser ? (window.HR = window.HR || {}) : {};
  function S() { return isBrowser ? HR.Sim : require('./sim.js'); }
  function Dy() { return isBrowser ? HR.Days : require('./days.js'); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // with: who's on the floor with you. attr: the rating it trains. need(a, p): can somebody with this game use it at all
  var ARC = [{ d: 7.65, a: -62 }, { d: 7.65, a: -32 }, { d: 7.65, a: 0 }, { d: 7.65, a: 32 }, { d: 7.65, a: 62 }];
  var CORNER = [{ d: 6.95, a: -82, three: 1 }, { d: 6.95, a: -82, three: 1 }, { d: 6.95, a: 82, three: 1 }, { d: 6.95, a: 82, three: 1 }];
  var MID = [{ d: 4.9, a: -58 }, { d: 4.9, a: -24 }, { d: 5.3, a: 0 }, { d: 4.9, a: 24 }, { d: 4.9, a: 58 }];
  var DRILLS = [
    { id: 'cross', name: 'Crossover', ico: '🔀', mode: 'one', goal: 'cross', attr: 'dribble', n: 6, sub: 'One on one with the coach', how: 'Get him leaning, cross him over, then go score.', key: 'Drag across the circle to cross over' },
    { id: 'hesi', name: 'Hesitation', ico: '✋', mode: 'one', goal: 'hesi', attr: 'dribble', n: 6, sub: 'One on one with the coach', how: 'Start to go, stop dead, then go again.', key: 'Flick up inside the circle and stop', need: function (a) { return a.dribble >= 50; } },
    { id: 'bhb', name: 'Behind the back', ico: '🌀', mode: 'one', goal: 'bhb', attr: 'dribble', n: 6, sub: 'One on one with the coach', how: 'Change hands behind you so he can\'t reach it.', key: 'BEHIND BACK button, or drag round the bottom of the circle', need: function (a) { return a.dribble >= 62; } },
    { id: 'spin', name: 'Spin move', ico: '🌪️', mode: 'one', goal: 'spin', attr: 'layup', n: 6, sub: 'One on one with the coach', how: 'When he cuts you off, spin the other way and finish.', key: 'Draw a circle inside the dribble circle', need: function (a) { return a.dribble >= 50 && a.layup >= 48; } },
    { id: 'step', name: 'Step-back', ico: '↩️', mode: 'one', goal: 'step', attr: function (a) { return a.three >= a.mid - 4 ? 'three' : 'mid'; }, n: 6, sub: 'One on one with the coach', how: 'Drive him back, step away, shoot it.', key: 'Pull straight back out of the circle, then SHOOT', need: function (a) { return Math.max(a.mid, a.three) >= 58 && a.dribble >= 52; } },
    { id: 'pull', name: 'Pull-up jumper', ico: '⛹️', mode: 'one', goal: 'pull', attr: 'mid', n: 6, sub: 'One on one with the coach', how: 'Attack, stop, rise up before he gets back.', key: 'Drive, then SHOOT before you get to the rim', need: function (a) { return a.mid >= 50; } },
    { id: 'finish', name: 'Finish over length', ico: '🧹', mode: 'stick', goal: 'rim', attr: 'layup', n: 6, sub: 'Drives against the long arm pads', how: 'He straps on the arm pads and plays like a seven-footer. Get to the rim and finish anyway.', key: 'Drive at the rim, hold FINISH and let go in the green' },
    { id: 'dunk', name: 'Dunk through contact', ico: '💥', mode: 'stick', goal: 'dunk', attr: 'dunk', n: 6, sub: 'Drives against the long arm pads', how: 'Take it right at the pads and put it on him.', key: 'Come downhill at the rim, then FINISH', need: function (a) { return a.dunk >= 62; } },
    { id: 'post', name: 'Post moves', ico: '🧱', mode: 'stick', goal: 'post', attr: 'inside', n: 6, sub: 'Back to the basket, long arm pads', how: 'Catch it on the block, get deep, score over the pads.', key: 'POST UP, push up to back him down, flick to drop step', need: function (a, p) { return a.inside >= 52 || p.big; } },
    { id: 'corner', name: 'Corner threes', ico: '📐', mode: 'spot', goal: '', attr: 'three', n: 10, spots: CORNER, sub: 'Catch and shoot, the coach rebounds', how: 'Five from each corner. Feet set before the ball gets there.', key: 'Get to the ring, hold SHOOT on the catch', need: function (a) { return a.three >= 45; } },
    { id: 'arc', name: 'Around the arc', ico: '🌈', mode: 'spot', goal: '', attr: 'three', n: 10, spots: ARC, sub: 'Catch and shoot, the coach rebounds', how: 'Wing to wing and back. Run to the spot, catch, shoot.', key: 'Get to the ring, hold SHOOT on the catch', need: function (a) { return a.three >= 45; } },
    { id: 'mid', name: 'Mid-range spots', ico: '🎯', mode: 'spot', goal: '', attr: 'mid', n: 10, spots: MID, sub: 'Catch and shoot, the coach rebounds', how: 'Elbows, baseline, the top of the key.', key: 'Get to the ring, hold SHOOT on the catch' },
    { id: 'ft', name: 'Free throws', ico: '🧘', mode: 'spot', goal: 'ft', attr: 'ft', n: 10, sub: 'Ten at the line, the coach rebounds', how: 'Same routine, ten times.', key: 'Hold anywhere, let go in the green' },
    { id: 'stay', name: 'Stay in front', ico: '🛡️', mode: 'def', goal: 'stay', attr: 'perD', n: 6, sub: 'The coach comes at you', how: 'Keep him in front and make him shoot over you.', key: 'Slide with the stick, BLOCK puts your hands up' },
    { id: 'strip', name: 'Take the ball', ico: '🫳', mode: 'def', goal: 'strip', attr: 'steal', n: 6, sub: 'The coach comes at you', how: 'Wait until the ball is on your side, then reach.', key: 'STEAL glows when it\'s there', need: function (a) { return a.steal >= 48; } },
    { id: 'wall', name: 'Protect the rim', ico: '🧤', mode: 'def', goal: 'rim', attr: function (a) { return a.block >= a.intD + 6 ? 'block' : 'intD'; }, n: 6, sub: 'The coach drives at you', how: 'Start at the rim, meet him straight up.', key: 'Get between him and the rim, then BLOCK', need: function (a, p) { return p.big || Math.max(a.intD, a.block) >= 58; } }
  ];
  var BY = {}; DRILLS.forEach(function (d) { BY[d.id] = d; });
  function attrOf(d, a) { return typeof d.attr === 'function' ? d.attr(a) : d.attr; }
  function isBig(p) { var h = p.look && p.look.heightIn || 78; return p.position === 'C' || h >= 82 || (p.position === 'PF' && h >= 80); }
  function open(st) { var p = st.player, a = p.attrs, o = { big: isBig(p) }; return DRILLS.filter(function (d) { return !d.need || d.need(a, o); }); }
  function cap(st, k) { var s = S(); try { return s.attrCap ? s.attrCap(st.player, k) : 99; } catch (e) { return 99; } }
  function first(list, ids) { for (var i = 0; i < ids.length; i++) { var d = list.filter(function (x) { return x.id === ids[i]; })[0]; if (d) return d; } return null; }
  function best(a, ks) { return ks.slice().sort(function (x, y) { return a[y] - a[x]; })[0]; }

  // ------------------------------------------------------------------ last night, in order of what it cost you
  // Each problem: how many points' worth of worse than a solid night it was (sev), the line about it, and the drills that fix it.
  function problems(st) {
    var D = Dy().ensure(st), G = D && D.last, out = [], a = st.player.attrs, big = isBig(st.player);
    if (!G || G.sat || !G.line) return out;
    var L = G.line, r = G.rep, when = 'last game', add = function (sev, why, ids) { if (sev > 0.6) out.push({ sev: sev, why: why, ids: ids }); };
    var tpa = L.tpa || 0, tpm = L.tpm || 0, twoA = (L.fga || 0) - tpa, twoM = (L.fgm || 0) - tpm, rn = r && r.rim[1] + r.mid[1] > 0;
    var share = twoA && rn ? twoA / (r.rim[1] + r.mid[1]) : 1;   // simmed quarters on top of the ones you played: same shape
    if (tpa >= 3) add((0.34 * tpa - tpm) * 1.1, 'You shot ' + tpm + '-' + tpa + ' from three ' + when, a.three >= a.dribble ? ['corner', 'arc', 'step'] : ['arc', 'corner', 'step']);
    if (rn) {
      if (r.mid[1] >= 3) add((0.42 * r.mid[1] - r.mid[0]) * share, 'You went ' + r.mid[0] + '-' + r.mid[1] + ' from mid-range ' + when, ['mid', 'pull']);
      if (r.rim[1] >= 3) add((0.6 * r.rim[1] - r.rim[0]) * share, 'You went ' + r.rim[0] + '-' + r.rim[1] + ' at the rim ' + when, big && a.inside > a.layup ? ['post', 'finish'] : ['finish', 'post']);
    } else if (twoA >= 4) add(0.48 * twoA - twoM, 'You went ' + twoM + '-' + twoA + ' inside the arc ' + when, a.mid >= Math.max(a.layup, a.inside, a.dunk) ? ['mid', 'pull'] : big && a.inside > a.layup ? ['post', 'finish'] : ['finish', 'post']);
    if ((L.fta || 0) >= 3) add(0.74 * L.fta - L.ftm, 'You missed ' + (L.fta - L.ftm) + ' free throws ' + when, ['ft']);
    var tov = L.tov || 0, strip = r ? r.strip : 0;
    if (tov >= 3) add((tov - 2) * 0.95 + strip * 0.2, strip >= 2 ? 'They took it from you ' + strip + ' times ' + when : 'You turned it over ' + tov + ' times ' + when, a.dribble >= 70 ? ['bhb', 'hesi', 'cross'] : ['cross', 'hesi']);
    if (r && r.blk >= 2) add(r.blk * 0.9, 'You got blocked ' + r.blk + ' times ' + when, big ? ['post', 'finish'] : ['finish', 'spin']);
    if (r && L.fga >= 6 && r.cont / L.fga > 0.5) add((r.cont / L.fga - 0.4) * 5, r.cont + ' of your shots were contested ' + when, Math.max(a.mid, a.three) >= 62 ? ['step', 'pull', 'hesi'] : ['spin', 'hesi', 'cross']);
    var beat = Math.max(L.dbeat || 0, r ? r.beat : 0);
    if (beat >= 3) add((beat - 2) * 0.8, 'You got beat off the dribble ' + beat + ' times ' + when, big ? ['wall', 'stay'] : ['stay']);
    if (r && r.man[1] >= 5 && r.man[0] / r.man[1] > 0.5) add((r.man[0] - 0.42 * r.man[1]) * 0.9, 'Your man went ' + r.man[0] + '-' + r.man[1] + ' on you ' + when, big ? ['wall', 'stay'] : ['stay', 'strip']);
    return out.sort(function (x, y) { return y.sev - x.sev; });
  }
  var LAB = { layup: 'layup', dunk: 'dunk', inside: 'inside finishing', mid: 'mid-range', three: 'three-point', ft: 'free throw', dribble: 'dribbling', perD: 'perimeter defence', intD: 'interior defence', steal: 'steal', block: 'block' };

  // ------------------------------------------------------------------ today's three
  function today(st) {
    var D = Dy().ensure(st), a = st.player.attrs, all = open(st), pr = problems(st), picks = [], have = {}, tr = {};
    var add = function (d, tag, why) { if (!d || have[d.id]) return false; have[d.id] = 1; tr[attrOf(d, a)] = 1; picks.push(view(st, d, tag, why)); return true; };
    pr.forEach(function (x) { if (picks.length < 2) add(first(all.filter(function (d) { return !have[d.id]; }), x.ids), 'LAST GAME', x.why); });
    // your build: what you already do best, kept sharp. A different one from last time
    var rank = all.map(function (d) { var k = attrOf(d, a); return { d: d, k: k, v: a[k] + (k === 'ft' ? -30 : 0) - (D.prL === d.id ? 14 : 0) - (tr[k] ? 9 : 0) + hash(D.day + d.id) % 7 }; }).filter(function (x) { return !have[x.d.id]; }).sort(function (x, y) { return y.v - x.v; });
    if (rank[0]) add(rank[0].d, 'YOUR GAME', 'It fits your build: your ' + LAB[rank[0].k] + ' is ' + a[rank[0].k]);
    // room to grow: furthest under what your body and build can reach
    var room = all.map(function (d) { var k = attrOf(d, a), c = cap(st, k); return { d: d, k: k, c: c, v: (c - a[k]) * (c >= 60 ? 1 : 0.4) - (D.prL === d.id ? 8 : 0) - (tr[k] ? 12 : 0) + hash(D.day + ':' + d.id) % 5 }; }).filter(function (x) { return !have[x.d.id]; }).sort(function (x, y) { return y.v - x.v; });
    for (var i = 0; i < room.length && picks.length < 3; i++) { var q = room[i], up = q.c - a[q.k]; add(q.d, up > 0 ? 'ROOM TO GROW' : 'STAY SHARP', up > 0 ? 'Your ' + LAB[q.k] + ' is ' + a[q.k] + ' and can reach ' + q.c : 'Keep it sharp'); }
    return { picks: picks, rest: all.filter(function (d) { return !have[d.id]; }).map(function (d) { return view(st, d, null, null); }) };
  }
  function view(st, d, tag, why) {
    var k = attrOf(d, st.player.attrs), s = S();
    var lab = s.ATTR_LABELS ? s.ATTR_LABELS[k] : k, v = st.player.attrs[k];
    return { id: d.id, name: d.name, ico: d.ico, sub: d.sub, how: d.how, key: d.key, mode: d.mode, n: d.n, attr: k, label: lab, v: v, note: SHOT[k] ? shotNote(lab, v, k) : null, tag: tag || null, why: why || null };
  }
  // v86 what the rating does to your jumper and your free throw (Match.greenSize, Match.formWobble), said plainly before you shoot
  var SHOT = { three: 1, mid: 1, ft: 1 };
  function shotNote(lab, v, k) {
    var e = v + (k === 'mid' ? 8 : k === 'three' ? -3 : 0);   // v86.2 inside the arc is the easier jumper at the same rating
    var say = e >= 93 ? 'the same release every time and a big green.' : e >= 82 ? 'a steady release and a good-sized green.' : e >= 68 ? 'your shot rises a little quicker or slower each time and the green is small. Both get better as it goes up.'
      : 'your release is never the same twice and the green is thin. It steadies and grows as the rating goes up.';
    return 'Your ' + lab + ' is ' + Math.round(v) + ': ' + say;
  }

  // ------------------------------------------------------------------ the man in the turtleneck
  // Five foot nine, a black turtleneck, a whistle. Each team has its own; he plays just well enough to make you work, which
  // means his ratings come from yours.
  var NAMES = ['Dell Rusk', 'Manny Ortega', 'Walt Pines', 'Teddy Okafor', 'Sal Bianchi', 'Gus Hadley', 'Ike Romero', 'Lou Tanaka', 'Reggie Falk', 'Bo Delacroix', 'Vic Stamos', 'Curtis Webb'];
  function coach(st) {
    var t = S().myTeam(st), h = hash('dev:' + (t ? t.id : '')), n = NAMES[h % NAMES.length].split(' ');
    return { name: n.join(' '), first: n[0], last: n[1], look: { skin: (h >>> 4) % 5, hair: ['bald', 'buzz', 'flat', 'buzz'][(h >>> 8) % 4], hairColor: ['#1a1a1a', '#3b2416', '#b8b4ac'][(h >>> 11) % 3], beard: !!((h >>> 13) & 1), headband: null, shoes: '#f4f1ff', heightIn: 69, weightLb: 178, wingspanIn: 70,
      casual: { tee: '#17161d', pants: '#2b2a35', ls: 1, neck: 'turtle' } } };
  }
  function setup(st, id) {
    var d = BY[id]; if (!d) return null;
    var a = st.player.attrs, k = attrOf(d, a), c = coach(st), v = a[k], m = Math.round((v + a.dribble) / 2), A = {};
    Object.keys(a).forEach(function (q) { A[q] = 50; });
    var set = function (o) { Object.keys(o).forEach(function (q) { A[q] = Math.round(clamp(o[q], 35, 90)); }); };
    if (d.mode === 'one') set({ perD: m - 2, steal: m - 24, block: 38, intD: m - 14 });
    else if (d.mode === 'stick') set({ intD: v - 2, block: v - 6, perD: v - 12, steal: 40 });
    else if (d.mode === 'def') { var df = d.goal === 'rim' ? Math.max(a.intD, a.block) : d.goal === 'strip' ? Math.round((a.steal + a.perD) / 2) : a.perD; set({ dribble: df + 1, layup: df - 2, mid: df - 6, three: df - 8, inside: 35, dunk: 25, pass: 60 }); }
    c.id = 'devcoach'; c.pos = st.player.position; c.attrs = A; c.number = ''; c.traits = { composure: 60, hustle: 60, compassion: 60 };
    return { drill: view(st, d, null, null), coach: c, prac: { mode: d.mode, goal: d.goal, n: d.n, spots: d.spots || null, legs: d.mode === 'def' ? 0.95 : 0.98 } };
  }
  function grade(q) { return q >= 0.9 ? 'A+' : q >= 0.78 ? 'A' : q >= 0.66 ? 'B+' : q >= 0.54 ? 'B' : q >= 0.42 ? 'C+' : q >= 0.28 ? 'C' : 'D'; }
  function finish(st, id, q, fixed, train) {
    var d = BY[id], D = Dy().ensure(st); if (!d) return { ok: false, reason: 'No drill' };
    // the thing that went wrong last night is on your mind: working on it counts for a bit more
    var r = train(attrOf(d, st.player.attrs), clamp(q + (fixed ? 0.1 : 0), 0, 1)); if (!r || !r.ok) return r;
    Dy().useSlot(st, 'day'); D.used.prac = (D.used.prac || 0) + 1; D.prL = id; D.prN = (D.prN || 0) + 1;
    r.fx = Dy().apply(st, { coach: 0.3 + 0.5 * q });
    r.grade = grade(q); return r;
  }
  HR.Practice = { DRILLS: DRILLS, byId: function (id) { return BY[id]; }, open: open, problems: problems, today: today, coach: coach, setup: setup, grade: grade, finish: finish };
  if (typeof module !== 'undefined' && module.exports) module.exports = HR.Practice;
})();
