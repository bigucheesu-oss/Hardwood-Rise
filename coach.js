// Hardwood Rise — HR.Coach: the coaching brain. Reads a roster the way a smart coach would and turns it into an
// offensive game plan: who the go-to star (or star duo) is and what they are good at, a scheme built around them,
// a role for every rotation player, a playbook, and the play called on each possession.
// The coach's own style (Pace & Space, Grit & Grind, ...) flavours the plan (tempo, favourite sets) but never overrides
// the common-sense part: the offense is built around the roster's best players first.
// Plain script, no DOM. Also runs in Node via require().
if (typeof window !== 'undefined') { window.HR = window.HR || {}; }

(function () {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sur(n) { var p = String(n || '').split(' '); return p[p.length - 1]; }
  function lastOf(p) { return p ? (p.isMe ? 'you' : (p.last || sur(p.name))) : ''; }
  function poss(n) { return n === 'you' ? 'your' : /s$/.test(n) ? n + "'" : n + "'s"; }
  function g(a, k) { var v = +(a && a[k]); return isFinite(v) && v > 0 ? v : 40; }

  // ------------------------------------------------------------------ player reading
  var POS_H = { PG: 74.5, SG: 77, SF: 79, PF: 81, C: 83.8 };
  function heightOf(p) { return (p.look && p.look.heightIn) || POS_H[p.pos || p.position] || 79; }
  function isBig(p) { var h = heightOf(p), pos = p.pos || p.position; return pos === 'C' || h >= 82 || (pos === 'PF' && h >= 80); }

  // What a coach sees when he watches a player: 0-100 skill reads built from the 13 attributes + body.
  function profile(p) {
    var a = p.attrs || {}, h = heightOf(p), big = isBig(p);
    var fin = ['layup', 'dunk', 'inside', 'mid', 'three'].map(function (k) { return g(a, k); }).sort(function (x, y) { return y - x; });
    var s = {
      big: big, h: h,
      spot: 0.8 * g(a, 'three') + 0.2 * g(a, 'ft'),
      pull: 0.5 * g(a, 'mid') + 0.25 * g(a, 'three') + 0.25 * g(a, 'dribble'),
      create: 0.4 * g(a, 'dribble') + 0.35 * Math.max(g(a, 'mid'), g(a, 'three')) + 0.25 * Math.max(g(a, 'layup'), g(a, 'mid')),
      drive: 0.5 * g(a, 'layup') + 0.25 * g(a, 'dribble') + 0.25 * g(a, 'dunk'),
      post: 0.75 * g(a, 'inside') + 0.25 * g(a, 'mid') + (h - 80) * 0.6,
      roll: 0.5 * g(a, 'dunk') + 0.25 * g(a, 'inside') + 0.25 * g(a, 'reb') + (h - 80) * 0.6,
      play: 0.65 * g(a, 'pass') + 0.35 * g(a, 'dribble'),
      perim: 0.55 * g(a, 'perD') + 0.45 * g(a, 'steal'),
      paint: 0.4 * g(a, 'intD') + 0.35 * g(a, 'block') + 0.25 * g(a, 'reb'),
      reb: g(a, 'reb'), pass: g(a, 'pass'),
      score: 0.6 * (fin[0] + fin[1] + fin[2]) / 3 + 0.4 * ((p.ovr || 60) - (p.ib || 0))
    };
    s.def = Math.max(s.perim, s.paint);
    return s;
  }

  // Offensive star types ------------------------------------------------
  var TYPES = {
    iso: { label: 'Iso Scorer', what: 'one-on-one scoring' },
    sniper: { label: 'Sniper', what: 'shooting threes' },
    slasher: { label: 'Slasher', what: 'attacking the rim' },
    playmaker: { label: 'Playmaker', what: 'running the offense' },
    playshooter: { label: 'Playmaking Shooter', what: 'pull-up threes and passing' },
    post: { label: 'Scoring Big', what: 'scoring in the post' },
    roller: { label: 'Rim Runner', what: 'rolling to the rim for lobs' },
    stretch: { label: 'Stretch Big', what: 'spacing the floor as a big' },
    hub: { label: 'Point Center', what: 'passing from the high post' }
  };
  // the player's attribute-based archetype nudges the read (+3) — it is the same skill set, named
  var TYPE_BY_ARCH = {
    splash: 'sniper', heatcheck: 'sniper', sentinel: 'sniper', stretch: 'stretch', unicorn: 'stretch',
    maestro: 'iso', iso: 'iso', bucket: 'iso', ankles: 'iso', twoway: 'iso', dual: 'playshooter',
    slasher: 'slasher', highwire: 'slasher', pocket: 'slasher', whistle: 'slasher', wrecker: 'slasher',
    general: 'playmaker', jumbo: 'playmaker', pointfwd: 'playmaker', fulcrum: 'hub',
    sculptor: 'post', bully: 'post', putback: 'roller', lob: 'roller', glass: 'roller', anchor: 'roller', enforcer: 'post'
  };
  function typeScores(p, s) {
    var a = p.attrs || {};
    var T = {
      iso: s.create + (g(a, 'dribble') >= 75 && Math.max(g(a, 'mid'), g(a, 'three')) >= 75 ? 1 : -4),
      sniper: s.big ? -99 : s.spot + 1,
      slasher: s.drive - (s.big ? 3 : 0),
      playmaker: s.play - 1,
      post: s.big ? s.post : s.post - 12,
      roller: s.big ? s.roll - 2 : -99,
      stretch: s.big ? s.spot + 1 : -99,
      hub: s.big ? 0.6 * g(a, 'pass') + 0.4 * g(a, 'inside') - 2 : -99
    };
    var arch = p.archetype && (p.archetype.id || p.archetype.family);
    var pri = arch && TYPE_BY_ARCH[arch];
    if (pri === 'sniper' && s.big) pri = 'stretch';
    if (pri === 'roller' && !s.big) pri = 'slasher';
    if (pri === 'hub' && !s.big) pri = 'playmaker';
    if (pri === 'playshooter') { T.playmaker += 5; if (T.sniper > -50) T.sniper += 4; else T.stretch += 4; }
    else if (pri && T[pri] > -50) T[pri] += 6;
    return T;
  }
  function typeOf(p, s) {
    var T = typeScores(p, s), ks = Object.keys(T).sort(function (x, y) { return T[y] - T[x]; });
    var t = ks[0], t2 = ks[1];
    // a shooter who also runs the show (or the other way round) is a different animal
    if ((t === 'sniper' && t2 === 'playmaker') || (t === 'playmaker' && t2 === 'sniper')) { if (T[t] - T[t2] <= 4) t = 'playshooter'; }
    return { type: t, best: T[ks[0]], second: t2, scores: T };
  }
  function offVal(p, s, ty) { return 0.5 * ty.best + 0.3 * s.score + 0.2 * eye(p); }
  // v138: what a coach goes by is his ratings and what he has done with them (impact.js), not the overall on the card
  function eye(p) { return Math.round((p.ovr || 60) - (p.ib || 0) + (p.eye || 0)); }

  // ------------------------------------------------------------------ schemes
  // use: shot-share multiplier for the star(s); cap: max share of the team's shots; crash: offensive glass
  var SCHEMES = {
    iso: { name: 'Clear-Out Iso', desc: 'Get {A} the ball, clear a side and let {A} go to work. When a set breaks down, the ball goes to {A}.', pace: 0.97, cap: 0.30, use: [1.5] },
    sniper: { name: 'Shooter Motion', desc: 'Floppy sets, staggered screens and hand-offs to spring {A} for threes, while the bigs crash the glass for second chances.', pace: 1.0, cap: 0.28, use: [1.35], crash: 1 },
    spread: { name: 'Spread Pick & Roll', desc: 'Shooters stay wide so {A} can attack the paint off high screens: finish at the rim or kick it out.', pace: 1.02, cap: 0.28, use: [1.4] },
    pointgod: { name: 'Point-God Motion', desc: '{A} runs everything. Everyone else cuts, spaces the floor and finishes {As} passes.', pace: 1.03, cap: 0.25, use: [1.15] },
    helio: { name: 'Pace & Space Heliocentric', desc: '{A} hunts pull-up threes off high screens and sprays it to the shooters when the defence traps.', pace: 1.02, cap: 0.29, use: [1.4] },
    inside: { name: 'Inside-Out Post', desc: 'Pound it into {A} on the block. When the double team comes, kick it out for open threes.', pace: 0.96, cap: 0.28, use: [1.4] },
    lob: { name: 'Lob City Pick & Roll', desc: 'High pick and rolls with {A} diving hard to the rim for lobs, dunks and putbacks.', pace: 1.02, cap: 0.26, use: [1.3], crash: 0.5 },
    pop: { name: 'Pick & Pop', desc: '{A} sets the screen and pops to the arc, dragging the rim protector out and opening the paint for cutters.', pace: 1.01, cap: 0.26, use: [1.3] },
    hub: { name: 'High-Post Hub', desc: '{A} runs the offense from the elbow: hit the cutters backdoor or go to work in the post.', pace: 0.99, cap: 0.26, use: [1.3] },
    twoman: { name: 'Two-Man Game', desc: '{A} and {B} run their own pick and roll again and again. When {B} has a smaller man on him, it goes into the post.', pace: 0.98, cap: 0.27, use: [1.3, 1.3] },
    dual: { name: 'Two-Headed Attack', desc: '{A} and {B} take turns: one runs the action, the other punishes the help. Late in the clock it goes to {A}.', pace: 1.0, cap: 0.26, use: [1.3, 1.25] },
    splash: { name: 'Splash & Dish', desc: '{B} runs the pick and roll and hunts {A} flying off screens for threes.', pace: 1.03, cap: 0.27, use: [1.3, 1.15] },
    towers: { name: 'Twin Towers', desc: '{A} and {B} pound the paint from both blocks and own the offensive glass.', pace: 0.95, cap: 0.26, use: [1.3, 1.25], crash: 1 },
    motion: { name: 'Equal-Opportunity Motion', desc: 'No single go-to star, so the ball keeps moving: screens, cuts and the extra pass until someone is open.', pace: 1.0, cap: 0.22, use: [1.1] }
  };
  var SOLO_SCHEME = { iso: 'iso', sniper: 'sniper', slasher: 'spread', playmaker: 'pointgod', playshooter: 'helio', post: 'inside',
    roller: 'lob', stretch: 'pop', hub: 'hub' };

  // ------------------------------------------------------------------ playbook
  // shot: base shot mix (three / mid / rim / post), q: quality of the look, ast: chance a make is assisted,
  // partner: who sets it up (handler | driver | screener | star2)
  var PLAYS = {
    iso: { name: 'Clear-Out Iso', shot: { three: 0.3, mid: 0.45, rim: 0.25 }, q: -0.01, ast: 0.05 },
    pnr: { name: 'High Pick & Roll', shot: { three: 0.33, mid: 0.3, rim: 0.37 }, q: 0.01, ast: 0.08, partner: 'screener' },
    roll: { name: 'Pick & Roll Lob', shot: { rim: 0.9, mid: 0.1 }, q: 0.04, ast: 0.9, partner: 'handler' },
    pop: { name: 'Pick & Pop', shot: { three: 0.75, mid: 0.25 }, q: 0.02, ast: 0.85, partner: 'handler' },
    floppy: { name: 'Floppy', shot: { three: 0.8, mid: 0.2 }, q: 0.025, ast: 0.85, partner: 'handler' },
    dho: { name: 'Hand-Off', shot: { three: 0.6, mid: 0.15, rim: 0.25 }, q: 0.015, ast: 0.7, partner: 'screener' },
    kick: { name: 'Drive & Kick', shot: { three: 0.85, mid: 0.15 }, q: 0.03, ast: 0.95, partner: 'driver' },
    post: { name: 'Post-Up', shot: { post: 0.75, mid: 0.25 }, q: 0, ast: 0.3, partner: 'handler' },
    cut: { name: 'Backdoor Cut', shot: { rim: 1 }, q: 0.05, ast: 0.95, partner: 'handler' },
    elbow: { name: 'Elbow Action', shot: { mid: 0.55, post: 0.3, three: 0.15 }, q: 0.01, ast: 0.4, partner: 'handler' },
    twoman: { name: 'Two-Man Game', shot: null, q: 0.03, ast: 0.6, partner: 'star2' },
    transition: { name: 'Transition', shot: { rim: 0.7, three: 0.3 }, q: 0.04, ast: 0.5, partner: 'handler' },
    putback: { name: 'Crash the Glass', shot: { rim: 1 }, q: 0.02, ast: 0 },
    motion: { name: 'Motion', shot: null, q: 0.01, ast: 0.6, partner: 'handler' },
    late: { name: 'Late Clock: Find the Star', shot: { three: 0.35, mid: 0.45, rim: 0.2 }, q: -0.04, ast: 0 }
  };
  // how much each scheme leans on each set
  var SCHEME_PLAYS = {
    iso: { iso: 5, pnr: 1.5, kick: 1.5, transition: 1, roll: 0.8, post: 0.6, motion: 0.5, putback: 0.6 },
    sniper: { floppy: 5, dho: 2.5, kick: 1, putback: 2.2, motion: 1.5, roll: 0.8, post: 0.6, cut: 1, transition: 1 },
    spread: { pnr: 5, kick: 3, roll: 2, cut: 1, transition: 1.5, putback: 0.6 },
    pointgod: { pnr: 3, kick: 2.5, cut: 2.5, roll: 2.5, floppy: 1, motion: 1.5, transition: 1.2 },
    helio: { pnr: 5, kick: 2.5, roll: 1.5, dho: 1, transition: 1 },
    inside: { post: 5, kick: 3, cut: 1, putback: 1.5, pnr: 0.8 },
    lob: { roll: 5, pnr: 2, kick: 2, putback: 1.5, transition: 1.2, cut: 0.8 },
    pop: { pop: 5, pnr: 2, cut: 2, kick: 1.5, dho: 1 },
    hub: { elbow: 5, cut: 3, kick: 1.5, post: 1.5, dho: 1 },
    twoman: { twoman: 5, post: 1.5, kick: 2, pnr: 1, roll: 1, putback: 1 },
    dual: { iso: 2, pnr: 2.5, kick: 2, dho: 1.5, twoman: 1, motion: 1, transition: 1 },
    splash: { floppy: 3.5, pnr: 3, kick: 2.5, dho: 1.5, roll: 1 },
    towers: { post: 4, putback: 3, roll: 1.5, kick: 1.5, elbow: 1.5, pop: 2 },
    motion: { motion: 5, cut: 2, kick: 2, dho: 1.5, pnr: 1.5, post: 1, floppy: 1 }
  };
  // the coach's own style is a flavour on top: tempo and a few pet sets (Shine: keep the coach archetypes, but the
  // roster comes first)
  var STYLE_FLAVOR = {
    pace: { plays: { transition: 1.8, kick: 1.3, pop: 1.2 }, twist: 'pushes the tempo and lets the shooters fire early' },
    grit: { plays: { post: 1.4, putback: 1.5, transition: 0.7 }, twist: 'grinds it out: post touches, offensive boards, no rush' },
    motion: { plays: { cut: 1.6, motion: 1.5, dho: 1.3, iso: 0.7 }, twist: 'adds extra cuts and passes so the ball never sticks' },
    iso: { plays: { iso: 1.5, late: 1.5, motion: 0.7 }, twist: 'feeds the star even more and trusts them in one-on-ones', star: 1.08 },
    inside: { plays: { post: 1.6, kick: 1.3 }, twist: 'insists on post touches before every kick-out' },
    press: { plays: { transition: 1.7, cut: 1.1 }, twist: 'turns steals from full-court pressure into fast breaks' },
    run: { plays: { transition: 2, kick: 1.2, post: 0.7 }, twist: 'takes the first good shot, usually on the break' },
    towers: { plays: { post: 1.4, putback: 1.6, roll: 1.2 }, twist: 'always keeps two bigs near the rim for second chances' },
    positionless: { plays: { dho: 1.5, kick: 1.3, pop: 1.3, post: 0.8 }, twist: 'lets anyone bring it up and swaps roles freely' },
    chess: { plays: { post: 1.3, elbow: 1.5, iso: 1.2, transition: 0.6 }, twist: 'slows it down and hunts the best matchup every trip' }
  };

  // ------------------------------------------------------------------ roles
  var ROLES = {
    star: { label: 'Go-To Star', spot: 'ball' },
    costar: { label: 'Co-Star', spot: 'ball' },
    creator: { label: 'Floor General', spot: 'ball', use: 0.95, note: 'runs the sets and gets the stars their touches' },
    scorer: { label: 'Scoring Option', spot: 'ball', use: 1.25, note: 'a reliable scorer the team goes to for points' },
    sixth: { label: 'Sixth-Man Scorer', spot: 'ball', use: 1.3, note: 'comes off the bench to get buckets' },
    sniper: { label: 'Sniper', spot: 'arc', use: 1.05, note: 'comes off screens for catch-and-shoot threes' },
    spacer: { label: 'Floor Spacer', spot: 'arc', use: 0.9, note: 'spots up in the corner to keep the paint open' },
    slasher: { label: 'Slasher', spot: 'cuts', use: 1.0, note: 'cuts and attacks closeouts' },
    roller: { label: 'Rim Runner', spot: 'paint', use: 0.85, note: 'sets screens, rolls hard and lives in the dunker spot' },
    postb: { label: 'Post Scorer', spot: 'paint', use: 1.0, note: 'gets touches on the block' },
    popper: { label: 'Pick & Pop Big', spot: 'arc', use: 0.9, note: 'screens and pops out for threes' },
    stopper: { label: 'Perimeter Stopper', spot: 'arc', use: 0.7, note: 'on the floor for defence; parks in the corner on offense' },
    anchor: { label: 'Rim Protector', spot: 'paint', use: 0.7, note: 'on the floor for defence; screens and crashes the glass' },
    board: { label: 'Glass Cleaner', spot: 'paint', use: 0.75, note: 'crashes the offensive glass for second chances' },
    // v149: stars who don't have to score to run a game or to win it (sim.js, `way`)
    maestro: { label: 'Pass-First Star', spot: 'ball', use: 0.85, note: 'runs the offense and makes everybody else better' },
    wall: { label: 'Defensive Star', spot: 'arc', use: 1.15, note: "takes the other team's best away, and scores when it comes to him" },
    glue: { label: 'Glue Guy', spot: 'arc', use: 0.8, note: 'makes the extra pass and does the little things' }
  };
  // v140 (Shine: "bosh got better defensively because he knew his new role ... a super team retains the super with the ball
  // being distributed accordingly"): stars who share a team each take a job next to their scoring: the thing they do best that
  // the others don't already do. The shots a star gives up go into it (sim.js shareOut and JOB_DOES, match.js jobAttrs).
  // STOPS: with several scorers on one team the stops are what's missing, so between equals a star takes the defensive job
  var JOBS = {
    rim: { label: 'Rim Protector', does: 'protects the rim', stops: 1, of: function (a) { return 0.5 * g(a, 'intD') + 0.5 * g(a, 'block'); } },
    lock: { label: 'Lockdown Defender', does: 'takes the toughest man on defence', stops: 1, of: function (a) { return 0.6 * g(a, 'perD') + 0.4 * g(a, 'steal'); } },
    glass: { label: 'Glass Cleaner', does: 'owns the boards', stops: 1, of: function (a) { return g(a, 'reb'); } },
    lead: { label: 'Playmaker', does: 'sets the others up', of: function (a) { return 0.65 * g(a, 'pass') + 0.35 * g(a, 'dribble'); } },
    space: { label: 'Floor Spacer', does: 'stretches the floor', of: function (a) { return g(a, 'three'); } }
  };
  var WAY_STAR = 80;   // from here on (his ratings) he is a star of his kind and not a role player with a specialty
  var STOPS = 3, TAKEN = 10, STAR_POW = 0.45, STAR_OVR = 86;
  // how much of a star scorer he is: 0 for a good starter, about 1 for one of the best in the league
  function starPow(score) { return clamp((score - 82) / 10, 0, 1.2); }
  // list: the stars. Returns { id: { job, grade, lean } }; lean (-1..1): more of a scorer (+) or more of a specialist (-)
  function starJobs(list, info) {
    var out = {}, taken = {}, left = list.slice(), ids = Object.keys(JOBS);
    while (left.length) {
      var best = null;
      left.forEach(function (p) { ids.forEach(function (j) {
        var gr = JOBS[j].of(p.attrs), v = gr + (JOBS[j].stops ? STOPS : 0) - TAKEN * (taken[j] || 0);
        if (!best || v > best.v) best = { p: p, j: j, gr: gr, v: v };
      }); });
      taken[best.j] = (taken[best.j] || 0) + 1; left.splice(left.indexOf(best.p), 1);
      out[best.p.id] = { job: best.j, grade: Math.round(best.gr), lean: clamp((info[best.p.id].s.score - best.gr) / 10, -1, 1) };
    }
    return out;
  }
  var SPOT_LABEL = { ball: 'With the ball', arc: 'Spaces the floor', paint: 'Stays in the paint', cuts: 'Cuts to the rim' };

  // ------------------------------------------------------------------ analysis
  function median(a) { var b = a.slice().sort(function (x, y) { return x - y; }); return b.length ? b[Math.floor(b.length / 2)] : 0; }

  // roster: players (league objects and/or the "me" entry); opts.style: coach style id; opts.coach: coach object
  function analyze(roster, opts) {
    opts = opts || {};
    var list = (roster || []).filter(Boolean).slice().sort(function (a, b) { return eye(b) - eye(a); });
    var rot = list.slice(0, 10), rest = list.slice(10);
    var me = list.filter(function (p) { return p.isMe; })[0];
    if (me && rot.indexOf(me) < 0) { rot.push(me); rest.splice(rest.indexOf(me), 1); }
    var info = {};
    list.forEach(function (p) { var s = profile(p), ty = typeOf(p, s); info[p.id] = { p: p, s: s, ty: ty, ov: offVal(p, s, ty) }; });

    // 1. the star(s): best offensive players among the four best, star badges count
    // a star whose real value is defence is not the go-to scorer: the offense goes to the best scorer instead
    // v24: a coach leans toward a player he trusts (me.trust -1..1, league players' cr -100..100), a little
    // v149: a star who passes first or wins it on defence has a role of his own (maestro, wall). The shots go to the scorers next to him
    var starts = function (p) { var q = p.pos || p.position; return !rot.slice(0, rot.indexOf(p)).some(function (x) { return (x.pos || x.position) === q; }); };
    var special = rot.slice(0, 8).filter(function (p) { return p.way && !p.isMe && (p.ovr || 0) - (p.ib || 0) >= WAY_STAR && starts(p); });
    var maker = special.filter(function (p) { return p.way === 'pass'; }).sort(function (a, b) { return info[b.id].s.play - info[a.id].s.play; })[0] || null;
    var walls = special.filter(function (p) { return p.way === 'stop'; }), plain = rot.filter(function (p) { return p !== maker && walls.indexOf(p) < 0; });
    var cands = plain.slice(0, maker || walls.length ? 3 : 4).map(function (p) { var x = info[p.id]; return { p: p, v: x.ov + (p.superstar ? 2 : 0) + (p.star ? 1.5 : 0) - Math.max(0, x.s.def - x.ty.best - 1) * 0.8 + (p.isMe ? (p.trust || 0) : p.cr != null ? Math.max(-1, Math.min(1, p.cr / 100)) : 0) * 2.5 }; })
      .sort(function (a, b) { return b.v - a.v; });
    var A = cands[0] && cands[0].p, B = null;
    if (cands[1]) {
      var c = cands[1].p;
      var room = c.superstar && A.superstar ? 6 : 3.5;   // two superstars always share it
      if (info[c.id].ov >= info[A.id].ov - room && (c.star || c.superstar) && info[c.id].ov >= 72 && cands[1].v >= cands[0].v - room - 0.5) B = c;
    }
    // v140: everybody who would carry a team of his own is a star here too, however many of them there are
    var stars = cands.map(function (x) { return x.p; }).concat(plain.slice(maker || walls.length ? 3 : 4, 8)).filter(function (p) { var w = starPow(info[p.id].s.score); return w >= STAR_POW || (w > 0.15 && (p.ovr || 0) - (p.ib || 0) >= STAR_OVR); });
    if (stars.length < 2) stars = [];
    if (!B && stars.length) B = stars.filter(function (p) { return p !== A; })[0];
    var offs = rot.slice(0, 8).map(function (p) { return info[p.id].ov; }), med = median(offs);
    var noStar = !A || (info[A.id].ov - med < 4 && !A.superstar && !A.star);

    // 2. scheme
    var sid, tA = A ? info[A.id].ty.type : 'iso', tB = B ? info[B.id].ty.type : null;
    var bigT = { post: 1, roller: 1, stretch: 1, hub: 1 };
    if (noStar && !stars.length) { sid = 'motion'; B = null; }
    else if (B) {
      var aBig = !!bigT[tA], bBig = !!bigT[tB];
      if (aBig !== bBig) { sid = 'twoman'; if (aBig) { var tmp = A; A = B; B = tmp; } }   // A = the guard/wing, B = the big
      else if (aBig && bBig) sid = 'towers';   // two star bigs: Twin Towers (a stretch big still pops inside it)
      else if ((tA === 'sniper' && (tB === 'playmaker' || tB === 'playshooter')) || (tB === 'sniper' && (tA === 'playmaker' || tA === 'playshooter'))) {
        sid = 'splash'; if (tB === 'sniper') { var t2 = A; A = B; B = t2; }   // A = the sniper, B = the passer
      } else sid = 'dual';
      if (sid === 'pop') { if (info[B.id].ty.type === 'stretch' && info[A.id].ty.type !== 'stretch') { /* keep */ } }
    } else sid = SOLO_SCHEME[tA] || 'iso';
    var S0 = SCHEMES[sid], S = S0;
    if (maker && stars.length < 3) {   // everything starts with him. The scorers keep the shots their own scheme gives them
      sid = info[maker.id].s.big ? 'hub' : 'pointgod';
      S = Object.assign({}, SCHEMES[sid], { cap: Math.max(SCHEMES[sid].cap, S0.cap), use: S0.use });
    }
    // star duos are named by who the two stars are (the plays stay the same): two guards, two wings, guard + wing,
    // a guard or wing with a big, or two bigs
    if (B) {
      var slot = function (p) { if (isBig(p)) return 'big'; var ps = p.pos || p.position; return ps === 'PG' || ps === 'SG' ? 'guard' : 'wing'; };
      var pair = [slot(A), slot(B)].sort().join('+');
      var DUO = { 'guard+guard': 'Stellar Backcourt', 'wing+wing': 'Twin Wings', 'guard+wing': 'Dynamic Duo',
        'big+guard': 'Inside-Outside Duo', 'big+wing': 'Inside-Outside Duo', 'big+big': 'Twin Towers' };
      if (DUO[pair] && !(maker && stars.length < 3)) S = Object.assign({}, S, { name: DUO[pair] });
      stars = [A, B].concat(stars.filter(function (p) { return p !== A && p !== B; }));
      if (stars.length >= 3) S = Object.assign({}, S, { name: stars.length === 3 ? 'Big Three' : 'Superteam',
        desc: '{all} share the ball: whoever has the best matchup takes it. Each of them has a job on top of the scoring, so nobody has to do it all.' });
    }
    var styleId = opts.style || null, flav = STYLE_FLAVOR[styleId] || null;

    // 3. roles for everyone in the rotation
    var roles = {}, focal = B && stars.length ? stars : [A, B].filter(Boolean), jobs = focal.length >= 2 ? starJobs(focal, info) : {};
    focal.forEach(function (p, i) { roles[p.id] = i === 0 ? 'star' : 'costar'; });
    special.forEach(function (p) { if (p.way === 'pass' && !roles[p.id]) roles[p.id] = 'creator'; });
    if (maker) roles[maker.id] = 'maestro'; walls.forEach(function (p) { roles[p.id] = 'wall'; });
    var others = rot.filter(function (p) { return !roles[p.id]; });
    var starPlays = focal.some(function (p) { var t = info[p.id].ty.type; return t === 'playmaker' || t === 'playshooter' || t === 'hub'; });
    // the best passer runs the show if the stars don't
    var cr = others.filter(function (p) { return info[p.id].s.play >= 70 && !info[p.id].s.big; })
      .sort(function (a, b) { return info[b.id].s.play - info[a.id].s.play; })[0];
    if (cr && !maker && (!starPlays || info[cr.id].s.play >= 80)) roles[cr.id] = 'creator';
    // reliable non-star scorers
    var startIds = {}; rot.slice(0, 5).forEach(function (p) { startIds[p.id] = 1; });
    var scMed = median(rot.slice(0, 8).map(function (p) { return info[p.id].s.score; }));
    others.filter(function (p) { return !roles[p.id]; })
      .sort(function (a, b) { return info[b.id].s.score - info[a.id].s.score; }).slice(0, 2)
      .forEach(function (p, i) { if (info[p.id].s.score >= scMed + 3 - i) roles[p.id] = startIds[p.id] ? 'scorer' : 'sixth'; });
    others.forEach(function (p) {
      if (roles[p.id]) return;
      var x = info[p.id], s = x.s, offBest = x.ty.best;
      var defensive = s.def >= offBest + 4 || (x.ov < med - 5 && s.def >= 68);
      if (defensive) { roles[p.id] = s.paint >= s.perim ? (s.reb >= s.paint + 2 ? 'board' : 'anchor') : 'stopper'; return; }
      var opt = s.big
        ? [['roller', s.roll - 1], ['postb', s.post + 1], ['popper', s.spot + 1], ['board', s.reb - 4]]
        : [['sniper', s.spot >= 80 ? s.spot + 2 : -1], ['spacer', s.spot], ['slasher', s.drive - 1], ['glue', 0.4 * s.pass + 0.3 * s.def + 0.3 * s.reb - 3]];
      opt.sort(function (u, v) { return v[1] - u[1]; });
      roles[p.id] = opt[0][0];
    });

    // 4. shot shares: who gets the touches
    var use = {}, fs = flav && flav.star ? flav.star : 1, two = focal.length >= 2 ? (S.use[0] + (S.use[1] || 1.2)) / 2 : 0;   // v140: stars together all get the same call. Who shoots more is up to how good a scorer each one is
    rot.forEach(function (p) {
      var r = roles[p.id];
      use[p.id] = r === 'star' || r === 'costar' ? (two || S.use[0]) * fs * 0.95 : (ROLES[r].use || 1);
      // v9.2: a defence-first player who can score still gets his share (a stopper with 80+ finishing is no zero)
      // v139: the same for everybody who isn't one of the stars: a well-rounded wing who doesn't fit a box is still one of
      // the best scorers they have
      var defFirst = r === 'stopper' || r === 'anchor' || r === 'board';
      if (r === 'maestro' || r === 'wall') use[p.id] = clamp(ROLES[r].use + (info[p.id].s.score - 82) * 0.025, ROLES[r].use - 0.15, ROLES[r].use + (r === 'wall' ? 0.1 : 0.05));   // v149
      else if (r !== 'star' && r !== 'costar') use[p.id] = Math.max(use[p.id], defFirst ? Math.min(1.05, 0.65 + (info[p.id].s.score - 70) * 0.028) : Math.min(1.25, 0.65 + (info[p.id].s.score - 70) * 0.033));
    });
    rest.forEach(function (p) { use[p.id] = 0.9; });

    // 5. fit: does the cast suit the plan?
    var fit = fitOf(sid, maker || A, B, rot, roles, info, focal.length, maker, walls);

    var plan = {
      schemeId: sid, scheme: S, style: styleId, flavor: flav, crash: (S.crash || 0) + (styleId === 'grit' || styleId === 'towers' ? 0.5 : 0),
      pace: S.pace * (flav && styleId === 'run' ? 1.01 : 1),
      cap: S.cap, goTo: A ? A.id : null, lead: maker ? maker.id : null, coStar: B ? B.id : null, stars: focal.length >= 2 ? focal.map(function (p) { return p.id; }) : [], jobs: jobs, roles: roles, use: use, info: info, rotation: rot, fit: fit
    };
    plan.playMix = playMix(plan);
    plan.view = viewOf(plan, opts);
    return plan;
  }

  function fitOf(sid, A, B, rot, roles, info, n, maker, walls) {
    var top = rot.slice(0, 8), score = 70, notes = [];
    var shooters = top.filter(function (p) { return roles[p.id] !== 'star' && roles[p.id] !== 'costar' && info[p.id].s.spot >= 74; }).length;
    var handler = top.some(function (p) { return info[p.id].s.play >= 74; });
    var bigs = top.filter(function (p) { return info[p.id].s.big && (info[p.id].s.roll >= 72 || info[p.id].s.post >= 72); }).length;
    var glass = top.filter(function (p) { return info[p.id].s.reb >= 74; }).length;
    var nA = A ? lastOf(A) : '';
    var needSpace = { iso: 1, spread: 1, helio: 1, inside: 1, lob: 1, twoman: 1, pointgod: 0.6, hub: 0.6, dual: 0.8, splash: 0.6 };
    if (needSpace[sid]) {
      var sp = Math.min(3, shooters) - 1.5;
      score += sp * 6 * needSpace[sid];
      notes.push(shooters >= 3 ? shooters + ' shooters keep the floor spaced' : shooters === 0 ? 'No shooters to space the floor around ' + nA : 'Could use more shooting around ' + nA);
    }
    if (sid === 'lob' || sid === 'pop' || sid === 'inside' || sid === 'towers' || sid === 'twoman') {
      if (handler) { score += 5; notes.push('A real ball handler to feed the bigs'); } else { score -= 8; notes.push('No true point guard to run the pick and roll'); }
    }
    if (sid === 'sniper' || sid === 'splash') {
      score += bigs ? 5 : -5; notes.push(bigs ? 'Big bodies to set the screens' : 'Short on big screeners');
      score += glass >= 2 ? 4 : 0; if (glass >= 2) notes.push(glass + ' rebounders crash the glass after the threes');
    }
    if (sid === 'spread' || sid === 'pointgod' || sid === 'helio') {
      score += bigs ? 5 : -4; notes.push(bigs ? 'A rim runner to finish the pick and roll' : 'No rim runner to roll to the basket');
    }
    if (sid === 'motion') {
      var passers = top.filter(function (p) { return info[p.id].s.pass >= 70; }).length;
      score += (passers - 2) * 3; notes.push(passers >= 3 ? passers + ' good passers keep the ball moving' : 'Not many passers, so the motion can stall');
    }
    if (B) { score += 5; notes.unshift((n >= 3 ? n >= 4 ? 'A whole team of stars' : 'Three stars' : 'Two stars') + ' to share the load'); }
    if (sid === 'iso' && A && info[A.id].s.create >= 88) score += 3;
    // v149: they are worth the most next to people who can score
    if (maker) { score += 6; notes.unshift(lastOf(maker) === 'you' ? 'You make everybody better' : lastOf(maker) + ' makes everybody better'); }
    if (walls && walls.length) { score += 5; notes.unshift(lastOf(walls[0]) + (walls.length > 1 ? ' and ' + lastOf(walls[1]) + ' anchor' : ' anchors') + ' the defence'); }
    score = clamp(Math.round(score), 40, 98);
    return { score: score, label: score >= 85 ? 'Great fit' : score >= 74 ? 'Good fit' : score >= 62 ? 'Decent fit' : 'Awkward fit', notes: notes.slice(0, 3) };
  }

  // ------------------------------------------------------------------ choosing a play for a possession
  // how well a play suits this player (0 = he never ends this play)
  function elig(plan, pid, playId) {
    var x = plan.info[pid]; if (!x) return playId === 'motion' ? 1 : 0;
    var s = x.s, r = plan.roles[pid] || 'bench', t = x.ty.type, focal = r === 'star' || r === 'costar';
    var f = function (v, lo, span) { return clamp((v - lo) / span, 0, 2.5); };
    switch (playId) {
      case 'iso': return (focal || r === 'scorer' || r === 'sixth') && canIso(plan, x.p) ? f(s.create, 66, 14) * (t === 'iso' ? 1.6 : 1) : 0.02;
      case 'pnr': return s.big ? 0.05 : f(Math.max(s.play, s.drive, s.pull), 64, 14) * (r === 'creator' || r === 'maestro' || (focal && t !== 'sniper') ? 1.6 : 0.6);
      case 'roll': return s.big ? f(s.roll, 60, 12) * (r === 'roller' || t === 'roller' ? 1.6 : 1) : 0;
      case 'pop': return s.big ? f(s.spot, 62, 10) * (t === 'stretch' || r === 'popper' ? 1.8 : 0.6) : 0;
      case 'floppy': return s.big ? 0 : f(s.spot, 64, 10) * (t === 'sniper' || t === 'playshooter' || r === 'sniper' ? 1.8 : 0.7);
      case 'dho': return s.big ? 0.05 : f(Math.max(s.spot, s.drive), 64, 12);
      case 'kick': return focal && t !== 'sniper' ? 0.15 : f(s.spot, 56, 12) * (r === 'spacer' || r === 'sniper' || r === 'stopper' || r === 'wall' || r === 'glue' ? 1.5 : 1);
      case 'post': return f(s.post, 62, 10) * (s.big ? (t === 'post' || r === 'postb' ? 1.7 : 1) : 0.25);
      case 'cut': return f(Math.max(s.drive, s.roll), 58, 14) * (r === 'slasher' || r === 'roller' || r === 'glue' ? 1.4 : 0.8);
      case 'elbow': return s.big ? f(0.5 * s.pass + 0.5 * g(x.p.attrs, 'mid'), 58, 12) * (t === 'hub' ? 1.8 : 1) : f(g(x.p.attrs, 'mid'), 66, 14) * 0.5;
      case 'twoman': return (plan.schemeId === 'twoman' || plan.schemeId === 'dual') && focal ? 2.2 : 0;
      case 'transition': return f(Math.max(s.drive, s.roll), 58, 14);
      case 'putback': return s.big ? f(s.reb, 58, 12) * (r === 'board' || r === 'anchor' || r === 'roller' ? 1.5 : 1) : 0.08;
      case 'motion': return 1;
      default: return 0;
    }
  }
  function playWeights(plan, pid) {
    var base = SCHEME_PLAYS[plan.schemeId] || SCHEME_PLAYS.motion, own = null, fl = plan.flavor ? plan.flavor.plays : {}, out = [];
    // v140: a star next to other stars still gets his own plays (the ones a team built around him would run), not only the
    // sets that suit the other two: a post scorer gets it on the block, a rim runner on the roll
    if (plan.stars && plan.stars.indexOf(pid) >= 0 && plan.info[pid]) own = SCHEME_PLAYS[SOLO_SCHEME[plan.info[pid].ty.type]];
    Object.keys(PLAYS).forEach(function (id) {
      if (id === 'late') return;
      var w = (own ? 0.3 * (base[id] || 0.35) + 0.7 * (own[id] || 0.35) : base[id] || 0.35) * (fl[id] || 1) * elig(plan, pid, id);
      if (id === 'putback') w *= 1 + plan.crash;
      if (id === 'kick') w *= 0.75;
      if (w > 0) out.push({ id: id, w: w });
    });
    return out;
  }
  // expected mix of play calls for the team (for the team screen)
  function playMix(plan) {
    var tot = 0, mix = {};
    plan.rotation.forEach(function (p, i) {
      var share = (plan.use[p.id] || 1) * Math.exp(((plan.info[p.id].s.score) - 72) / 16) * (i < 5 ? 1 : 0.4);
      var ws = playWeights(plan, p.id), wt = 0;
      ws.forEach(function (x) { wt += x.w; });
      ws.forEach(function (x) { mix[x.id] = (mix[x.id] || 0) + share * x.w / Math.max(0.001, wt); });
      tot += share;
    });
    return Object.keys(mix).map(function (id) { return { id: id, name: PLAYS[id].name, share: mix[id] / Math.max(0.001, tot) }; })
      .sort(function (a, b) { return b.share - a.share; });
  }

  function wpick(R, items, wf) {
    var tot = 0, i; for (i = 0; i < items.length; i++) tot += Math.max(0, wf(items[i]));
    if (tot <= 0) return items[0];
    var r = R() * tot;
    for (i = 0; i < items.length; i++) { r -= Math.max(0, wf(items[i])); if (r <= 0) return items[i]; }
    return items[items.length - 1];
  }

  // Call the play that ends with this shooter. ctx: { R: rng 0..1, floor: [players on the floor], late: bool, clutch: bool }
  function call(plan, shooter, ctx) {
    var R = ctx.R, sid = shooter.id, role = plan.roles[sid] || 'bench', id;
    var isGoTo = sid === plan.goTo;
    if (isGoTo && R() < (ctx.clutch ? 0.45 : plan.schemeId === 'motion' ? 0.05 : 0.1)) id = 'late';
    else id = wpick(R, playWeights(plan, sid), function (x) { return x.w; }).id;
    var P = PLAYS[id] || PLAYS.motion;
    var partner = pickPartner(plan, P.partner, shooter, ctx.floor || [], R);
    return { id: id, name: P.name, q: P.q, ast: P.ast, shot: shotMix(P, id, shooter, plan), partner: partner, role: role, goTo: isGoTo, clutch: !!ctx.clutch };
  }
  function shotMix(P, id, shooter, plan) {
    var x = plan.info[shooter.id], a = shooter.attrs || {}, mix;
    if (id === 'twoman') mix = x && x.s.big ? { rim: 0.6, post: 0.3, mid: 0.1 } : { three: 0.35, mid: 0.3, rim: 0.35 };
    else mix = P.shot;
    if (!mix) return null;     // motion: the sim's own attribute-driven shot choice
    // skill tilt: a slasher's iso ends at the rim, a shooter's at the arc
    var sk = { three: g(a, 'three'), mid: g(a, 'mid'), rim: Math.max(g(a, 'layup'), g(a, 'dunk')), post: g(a, 'inside') }, o = {}, t = 0;
    Object.keys(mix).forEach(function (k) { o[k] = mix[k] * Math.pow(sk[k] / 70, 2.2); t += o[k]; });
    Object.keys(o).forEach(function (k) { o[k] /= t; });
    return o;
  }
  function pickPartner(plan, kind, shooter, floor, R) {
    var c = floor.filter(function (p) { return p && p.id !== shooter.id; });
    if (!c.length || !kind) return null;
    if (kind === 'star2') {
      var other = shooter.id === plan.goTo ? plan.coStar : plan.goTo, o = c.filter(function (p) { return p.id === other; })[0];
      if (o) return o;
      kind = 'handler';
    }
    return wpick(R, c, function (p) {
      var x = plan.info[p.id], r = plan.roles[p.id]; if (!x) return 0.1;
      var s = x.s;
      if (kind === 'handler') return Math.pow(Math.max(1, s.play - 45), 2) * (r === 'maestro' ? 4 : r === 'creator' ? 2 : (r === 'star' || r === 'costar') && (x.ty.type === 'playmaker' || x.ty.type === 'playshooter' || x.ty.type === 'hub') ? 2.5 : 1);
      if (kind === 'driver') return Math.pow(Math.max(1, Math.max(s.drive, s.create, s.play) - 45), 2) * (r === 'maestro' ? 3 : r === 'star' || r === 'costar' ? 2.2 : r === 'creator' || r === 'slasher' ? 1.4 : 1);
      if (kind === 'screener') return s.big ? Math.pow(Math.max(1, Math.max(s.roll, s.post, s.spot) - 40), 2) : 4;
      return 1;
    });
  }

  // ------------------------------------------------------------------ play-by-play
  // {p} shooter, {a} partner, {as} partner possessive, {d} defender. Outcome keys: three mid rim dunk post miss
  var TXT = {
    iso: { three: ['{p} isolates on {d} and drills a step-back three', 'Clear-out for {p}: hesitation, step-back, splash over {d}'],
      mid: ['Clear-out for {p}, who jabs at {d} and buries the pull-up', '{p} goes one-on-one with {d} and sinks the fadeaway'],
      rim: ['{p} takes {d} one-on-one and gets all the way to the rim', 'Clear-out for {p}, who blows past {d} for the layup'],
      dunk: ['{p} isolates, crosses {d} and throws it down'],
      miss: ['{p} goes at {d} one-on-one, but the fadeaway rims out', 'Clear-out for {p}, but {d} stays in front and forces a miss'] },
    pnr: { three: ['{p} comes off {as} screen and splashes a pull-up three', '{p} snakes the pick and roll with {a} and drains a three'],
      mid: ['{p} uses {as} pick and knocks down the pull-up', '{p} turns the corner on {as} screen and hits the floater'],
      rim: ['{p} turns the corner off {as} screen and lays it in', '{p} splits the pick and roll and finishes at the rim'],
      dunk: ['{p} rejects {as} screen and hammers it home'],
      miss: ['{p} comes off {as} screen, but the pull-up is off', '{p} attacks the pick and roll and gets walled up by {d}'] },
    roll: { rim: ['{a} and {p} run the pick and roll; {p} rolls and lays it in', '{a} hits {p} rolling to the rim for two'],
      dunk: ['{a} lobs it up and {p} flushes the alley-oop', '{p} sets the screen, rolls hard, and {a} hits the lob: slam'],
      mid: ['{p} short-rolls off the screen and hits the jumper'],
      miss: ['{p} rolls to the rim, but {d} gets a hand on the lob', '{a} finds {p} on the roll, but the finish rims out'] },
    pop: { three: ['{p} screens for {a}, pops to the arc and buries the three', 'Pick and pop: {a} draws two and {p} cans the three'],
      mid: ['{p} pops to the elbow off the screen and hits'],
      miss: ['{p} pops for three, but it clanks off the rim'] },
    floppy: { three: ['{p} curls off two screens and buries the three', '{p} sprints off a stagger and drains a catch-and-shoot three', 'Floppy set for {p}, and {a} finds {p} for a corner three'],
      mid: ['{p} curls off the screen and hits the elbow jumper'],
      miss: ['{p} flies off the screens, but the three rims out', 'Floppy for {p}, but {d} chases it down and contests the miss'] },
    dho: { three: ['{p} takes the hand-off from {a} and knocks down the three'],
      mid: ['{p} takes the hand-off from {a} and hits the pull-up'],
      rim: ['{p} takes the hand-off from {a} and attacks the rim for two'], dunk: ['{p} takes the hand-off from {a} and dunks it in traffic'],
      miss: ['{p} comes off the hand-off from {a}, but the shot is off'] },
    kick: { three: ['{a} drives, draws two and kicks to {p}: splash from the corner', '{a} collapses the defence and {p} drains the open three', '{a} attacks the paint and finds {p} spotting up for three',
      '{a} gets into the lane, the help comes, and {p} punishes it from deep', 'Drive and kick: {a} to {p}, three points'],
      mid: ['{a} drives and dishes to {p} for the open jumper'],
      miss: ['{a} drives and kicks to {p}, but the open three rims out', '{a} finds {p} wide open, but it is off the mark', '{p} gets the kick-out from {a}, but the three is short'] },
    post: { post: ['{p} backs down {d} and drops in a hook', '{p} seals {d} on the block, drop step, two points', 'Post-up for {p}, who spins baseline and scores'],
      mid: ['{p} catches on the block and hits a turnaround over {d}'],
      rim: ['{p} powers through {d} on the block for two'], dunk: ['{p} drop-steps {d} and dunks it'],
      miss: ['{p} works {d} in the post, but the hook rolls off', '{d} holds position and {p} misses from the block'] },
    cut: { rim: ['{p} cuts backdoor and {a} finds {p} for the layup', '{p} slips behind {d} and {a} threads the bounce pass for two'],
      dunk: ['{p} cuts baseline and {a} feeds the slam', 'Backdoor cut: {a} lobs it and {p} throws it down'],
      miss: ['{p} gets behind {d} on the cut, but cannot finish'] },
    elbow: { mid: ['{p} catches at the elbow and knocks down the jumper', '{p} faces up at the elbow and drains it over {d}'],
      post: ['{p} catches at the elbow, drives and drops in a hook'], three: ['{p} catches at the elbow, steps back and hits the three'],
      rim: ['{p} catches at the elbow and spins to the rim for two'], dunk: ['{p} catches at the high post and dunks over {d}'],
      miss: ['{p} works from the elbow, but the jumper is short'] },
    twoman: { three: ['{p} and {a} run their two-man game, and {p} buries the three off the switch', '{a} screens, {d} goes under, and {p} makes them pay from deep'],
      mid: ['{p} and {a} run their pick and roll again, and {p} hits the pull-up'],
      rim: ['{p} and {a} run their pick and roll, and {p} gets to the rim', '{a} feeds {p} on the roll for an easy two'],
      dunk: ['{a} and {p} run their two-man game again: lob, slam', '{a} finds {p} rolling down the lane, and {p} dunks it'],
      post: ['{p} gets a smaller man on the switch, posts up and scores'],
      miss: ['The two-man game between {p} and {a} comes up empty this time', '{p} and {a} run it again, but {d} blows it up'] },
    transition: { three: ['{p} pulls up in transition and hits from deep'], rim: ['{p} leaks out and finishes on the break'],
      dunk: ['{p} runs the floor and slams it home on the break'], miss: ['{p} pushes in transition, but misses the layup'] },
    putback: { rim: ['{p} crashes the glass and puts back the miss', '{p} grabs the offensive board and scores'],
      dunk: ['{p} flies in for a putback slam', '{p} skies over {d} and tips it in'],
      miss: ['{p} grabs the offensive board, but the putback will not fall'] },
    late: { three: ['The set breaks down, so they find {p}, who drains a deep three', 'Shot clock dying, ball to {p}, and the deep three drops'],
      mid: ['The play breaks down and {p} bails them out with a fadeaway', 'Ball to {p} with the clock dying: tough jumper, good'],
      rim: ['The set falls apart, so {p} takes over and gets to the rim'], dunk: ['Nothing open, so {p} takes it to the rack and dunks'],
      post: ['The play breaks down, so {p} backs down {d} and scores'],
      miss: ['The play breaks down and {p} forces up a contested shot: no good', 'Ball to {p} late in the clock, but the tough shot misses'] }
  };
  var CLUTCH_TXT = { make: ['Crunch time and everyone knows where it is going: {p} scores', 'They put it in {ps} hands late, and {p} delivers'],
    miss: ['Crunch time, ball to {p}, but the shot will not fall'] };

  function fill(tpl, m) { return tpl.replace(/\{(\w+)\}/g, function (_, k) { return m[k] != null ? m[k] : ''; }); }
  // outcome: 'three' | 'mid' | 'rim' | 'dunk' | 'post' | 'miss' (others: null = use the sim's own phrase)
  function phrase(play, outcome, names, R) {
    var bank = (play.clutch && play.id === 'late') ? null : TXT[play.id];
    if (play.clutch && play.id === 'late') { var cb = outcome === 'miss' ? CLUTCH_TXT.miss : CLUTCH_TXT.make; return fill(cb[Math.floor(R() * cb.length)], names); }
    if (!bank) return null;
    var list = bank[outcome] || (outcome === 'dunk' ? bank.rim : outcome === 'post' ? bank.rim : null);
    if (!list || !list.length) return null;
    if (/\{a/.test(list.join('')) && !names.a) return null;
    return fill(list[Math.floor(R() * list.length)], names);
  }

  // ------------------------------------------------------------------ the view (team screen)
  function viewOf(plan, opts) {
    var info = plan.info, A = plan.goTo && info[plan.goTo] ? info[plan.goTo].p : null, B = plan.coStar && info[plan.coStar] ? info[plan.coStar].p : null;
    var nm = function (p) { return p ? (p.isMe ? 'you' : lastOf(p)) : ''; };
    var M = plan.lead && info[plan.lead] ? info[plan.lead].p : null;
    var S_ = (plan.stars && plan.stars.length ? plan.stars.map(function (id) { return info[id].p; }) : [A, B]).filter(Boolean), names = S_.map(nm);
    if (M) { S_ = [M].concat(S_); if (plan.stars.length < 3) A = M; }
    var desc = fill(plan.scheme.desc, { A: nm(A), B: nm(B), As: poss(nm(A)), all: names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0] });
    desc = desc.charAt(0).toUpperCase() + desc.slice(1);
    var builtAround = S_.map(function (p) {
      var t = info[p.id].ty.type; return { id: p.id, name: p.isMe ? 'You' : p.name, isMe: !!p.isMe, type: t, typeLabel: TYPES[t].label, what: TYPES[t].what };
    });
    var roles = plan.rotation.map(function (p) {
      var r = plan.roles[p.id], R = ROLES[r] || ROLES.glue, t = info[p.id].ty.type;
      var J = plan.jobs && plan.jobs[p.id] ? JOBS[plan.jobs[p.id].job] : null;   // a star next to other stars: his job
      var label = r === 'star' || r === 'costar' ? R.label + ' · ' + (J && r === 'costar' ? J.label : TYPES[t].label) : R.label;
      var note = r === 'star' ? 'the offense runs through ' + (p.isMe ? 'you' : 'this player') + ': ' + TYPES[t].what
        : r === 'costar' ? 'shares the load: ' + TYPES[t].what : R.note;
      if (J) note = r === 'costar' ? 'shares the scoring and ' + J.does : note + ', and ' + J.does;
      return { id: p.id, name: p.isMe ? 'You' : p.name, isMe: !!p.isMe, pos: p.pos || p.position, role: r, label: label, note: note,
        spot: R.spot, spotLabel: SPOT_LABEL[R.spot] };
    });
    var coach = opts.coach || null, twist = plan.flavor ? plan.flavor.twist : null;
    return { scheme: plan.scheme.name, schemeId: plan.schemeId, desc: desc, builtAround: builtAround,
      plays: plan.playMix.slice(0, 4).map(function (x) { return { id: x.id, name: x.name, pct: Math.round(x.share * 100) }; }),
      roles: roles, fit: plan.fit,
      coachTwist: coach && twist ? { style: coach.style, text: 'Coach ' + (coach.last || sur(coach.name)) + ' (' + coach.style + ') ' + twist + '.' } : null,
      line: plan.scheme.name + (builtAround.length ? ' built around ' + builtAround.map(function (b) { return b.name; }).join(builtAround.length > 2 ? ', ' : ' & ') : '') };
  }

  // ------------------------------------------------------------------ the user's own moments
  // situation id (sim OFF_SITS) multipliers by the user's role / type: your coach draws up plays for what you do well
  var MY_SITS = {
    iso: { iso: 2.6, pnr: 1.3, elbow: 1.4 }, sniper: { wing: 1.8, corner: 2.2 }, slasher: { lane: 2, pnr: 1.3, break: 1.3 },
    playmaker: { pnr: 2.6, break: 1.2 }, playshooter: { pnr: 2, wing: 1.5 }, post: { post: 2.6, elbow: 1.3, glass: 1.2 },
    roller: { lane: 1.8, glass: 1.8 }, stretch: { wing: 1.7, corner: 1.5 }, hub: { elbow: 2.2, post: 1.4 },
    creator: { pnr: 2.4 }, scorer: { iso: 1.6, elbow: 1.4, wing: 1.2 }, sixth: { iso: 1.6, elbow: 1.3 }, sniper_r: { corner: 2, wing: 1.8 },
    spacer: { corner: 2.2, wing: 1.4 }, slasher_r: { lane: 2, break: 1.3 }, rollerR: { lane: 1.8, glass: 1.8 }, postb: { post: 2.4 },
    popper: { wing: 1.8, corner: 1.4 }, stopper: { corner: 1.8, break: 1.6 }, anchor: { glass: 2, lane: 1.3 }, board: { glass: 2.4 }, glue: { corner: 1.4, lane: 1.3, break: 1.2 }
  };
  function mySitMult(plan, sitId) {
    if (!plan || !plan.roles.me) return 1;
    var r = plan.roles.me, t = plan.info.me ? plan.info.me.ty.type : null, key;
    if (r === 'star' || r === 'costar') key = t;
    else key = { sniper: 'sniper_r', slasher: 'slasher_r', roller: 'rollerR' }[r] || r;
    var m = MY_SITS[key]; return (m && m[sitId]) || 1;
  }
  var MY_CALL = {
    iso: ['Coach clears the side for you. ', 'Your number is called: iso. '], pnr: ['Coach calls your pick and roll. ', 'High screen, your action. '],
    wing: ['Coach runs a set to get you a three. '], corner: ['Coach puts you in the corner to space it. '], post: ['Coach calls your post-up. '],
    elbow: ['Coach runs it through you at the elbow. '], lane: ['Coach draws up a cut for you. '], glass: ['Coach wants you crashing the glass. '], break: ['']
  };
  var MY_STAR_CALL = { corner: ['Floppy for you: you curl off two screens. ', 'Coach draws up a stagger screen for you. '],
    wing: ['Your number is called: pin-down for you. ', 'Coach runs Floppy for you again. '], post: ['Everything goes through you on the block. '],
    lane: ['Coach runs your pick and roll. '], glass: ['They want you crashing hard. '] };
  function myCallText(plan, sitId, R) {
    if (!plan || !plan.roles.me || mySitMult(plan, sitId) < 1.5 || R() < 0.35) return '';
    var r = plan.roles.me, l = ((r === 'star' || r === 'costar') && MY_STAR_CALL[sitId]) || MY_CALL[sitId]; if (!l) return '';
    var t = l[Math.floor(R() * l.length)];
    if ((r === 'star' || r === 'costar') && sitId === 'pnr' && plan.schemeId === 'twoman' && plan.coStar && plan.info[plan.coStar === 'me' ? plan.goTo : plan.coStar]) {
      var o = plan.info[plan.coStar === 'me' ? plan.goTo : plan.coStar].p; t = 'Your two-man game with ' + lastOf(o) + '. ';
    }
    return t;
  }

  // defensive moments: which situation the opponent's star is likely to come at you with
  var OPP_SITS = { iso: { iso: 2.4, screen: 1.4 }, sniper: { shot: 2.6, screen: 1.2 }, slasher: { drive: 2.4, break: 1.4 },
    playmaker: { screen: 2.4, drive: 1.2 }, playshooter: { screen: 2, shot: 1.8 }, post: { post: 2.8 }, roller: { drive: 1.6, board: 1.8 },
    stretch: { shot: 2.2 }, hub: { post: 1.8, screen: 1.4 } };
  function oppSitMult(plan, attId, sitId) {
    if (!plan || !plan.info[attId]) return 1;
    var m = OPP_SITS[plan.info[attId].ty.type]; return (m && m[sitId]) || 1;
  }

  // ------------------------------------------------------------------ cache
  var CACHE = {}, CN = 0;
  function sig(list, style) {
    return (style || '') + '|' + list.map(function (p) { var a = p.attrs || {}; return p.id + ':' + (p.way || '') + ((p.ovr || 0) - (p.ib || 0)) + ':' + eye(p) + ':' + ((a.three || 0) + (a.pass || 0) + (a.layup || 0) + (a.inside || 0) + (a.dribble || 0) + (a.dunk || 0)) + (p.trust ? ':' + Math.round(p.trust * 8) : p.cr ? ':' + Math.round(p.cr / 12) : ''); }).join(',');
  }
  // team: league team object; roster: list to analyze (defaults to team.roster)
  function planFor(team, roster) {
    if (!team) return null;
    var list = roster || team.roster || [], style = team.coach && team.coach.styleId, key = team.id + '#' + sig(list, style);
    if (CACHE[key]) return CACHE[key];
    if (++CN > 120) { CACHE = {}; CN = 1; }
    var plan = analyze(list, { style: style, coach: team.coach });
    CACHE[key] = plan;
    return plan;
  }
  // team strength nudge from how well the roster fits the plan (about +-1 rating point)
  function fitBonus(plan) { return plan ? clamp((plan.fit.score - 72) / 14, -1, 1) : 0; }

  // ------------------------------------------------------------------ bring-up (contract v10)
  // Who walks the ball up, and how the trip starts. The team's engine (best ball handler + passer, PGs first) brings
  // it up. Bigs never do (a post playmaker gets it fed where he operates) and neither does anyone who can't handle it,
  // however well he passes: those stars create from triple threat after the guard brings it up.
  var POS_BRING = { PG: 10, SG: 3, SF: -2, PF: -10, C: -16 };
  function cmpOf(p) { var t = p && p.traits; return t && t.compassion != null ? +t.compassion : 50; }
  // v26 (Shine): his "play call vs iso" tendency (HR.Tend), or null when the module isn't there
  var nodeTend;
  function isoT(p) {
    var T = (typeof window !== 'undefined' && window.HR && window.HR.Tend) || null;
    if (!T && typeof window === 'undefined') { if (nodeTend === undefined) { try { nodeTend = require('./tendencies.js'); } catch (e) { nodeTend = null; } } T = nodeTend; }
    try { return T && p ? T.of(p).iso : null; } catch (e) { return null; }
  }
  function dribbles(p) { return g(p && p.attrs, 'dribble') >= 70; }
  // v62: can he isolate? A handle and enough of a shot off the bounce (the same bar the game engine uses)
  function canIso(plan, p) {
    var a = p && p.attrs; if (!a || !dribbles(p)) return false;
    var big = plan && plan.info && plan.info[p.id] ? plan.info[p.id].s.big : false;
    return 0.45 * g(a, 'dribble') + 0.3 * Math.max(g(a, 'mid'), g(a, 'three')) + 0.25 * Math.max(g(a, 'layup'), g(a, 'dunk')) >= 72 && (!big || g(a, 'dribble') >= 75);
  }
  function engineScore(plan, p) {
    var x = plan && plan.info[p.id], a = p.attrs || {}, s = x ? x.s : profile(p), r = plan ? plan.roles[p.id] : null, t = x ? x.ty.type : null;
    var dr = g(a, 'dribble'), v = 0.55 * dr + 0.45 * g(a, 'pass') + (POS_BRING[p.pos || p.position] || 0);
    if (r === 'creator') v += 8; else if (r === 'maestro') v += s.big ? 8 : 16;
    if ((r === 'star' || r === 'costar') && (t === 'playmaker' || t === 'playshooter' || t === 'iso')) v += 6;
    if (s.big) v -= 14;
    if (dr < 70) v -= (70 - dr) * 1.5 + 8;
    if (plan && plan.style === 'positionless' && dr >= 78) v += 6;
    return v;
  }
  function engineOf(plan, floor, skip) {
    var best = null, bv = -1e9;
    (floor || []).forEach(function (p) { if (!p || p === skip || (skip && p.id === skip.id)) return; var v = engineScore(plan, p); if (v > bv) { bv = v; best = p; } });
    return best;
  }
  // an iso scorer: a focal star who reads as an iso type (or simply creates his own shot at a high level) and can handle
  function isoStar(plan, p) {
    var x = plan && plan.info[p.id], r = plan ? plan.roles[p.id] : null;
    if (!x || !(r === 'star' || r === 'costar') || !dribbles(p)) return false;
    return x.ty.type === 'iso' || (x.s.create >= 80 && x.ty.type !== 'playmaker' && x.ty.type !== 'hub' && !x.s.big);
  }
  var SIT_SPOT = { wing: 'wing', corner: 'corner', pnr: 'top', post: 'block', elbow: 'elbow', iso: 'wing', lane: 'lane', clutch: 'wing',
    screen: 'top', drive: 'wing', shot: 'arc' };
  var SIT_CALL = { wing: 'motion', corner: 'kick', pnr: 'pnr', post: 'post', elbow: 'elbow', lane: 'cut', screen: 'pnr', shot: 'floppy', drive: 'kick' };
  var RELAY = { floppy: 1, dho: 1, kick: 1, pop: 1, cut: 1, motion: 1 };
  var SCREEN = { pnr: 1, roll: 1, pop: 1, twoman: 1, dho: 1 };
  // plan: the offense's game plan. floor: the five on the floor. ctx: { R, shooter, call (id or call object), kind
  // (background outcome), sit (moment situation id), push, press, clutch }.
  // -> { h, to, how: call|iso|post|triple|relay|push, spot, call, callName, iso, screen, press, sign } (ids, plain data)
  function bringUp(plan, floor, ctx) {
    ctx = ctx || {};
    var R = ctx.R || Math.random, list = (floor || []).filter(Boolean);
    if (!list.length) return null;
    var sh = ctx.shooter || null, cid = ctx.call && ctx.call.id ? ctx.call.id : ctx.call || null, sit = ctx.sit || null;
    if (!cid && sit && SIT_CALL[sit]) cid = SIT_CALL[sit];
    if (sit === 'glass' || sit === 'loose' || sit === 'board') return null;
    var H = engineOf(plan, list) || list[0];
    if (!sh) sh = H;
    var shx = plan && plan.info[sh.id], sht = shx ? shx.ty.type : null, kind = ctx.kind || '';
    var out = { h: H.id, sh: sh.id, to: null, how: 'call', spot: null, call: cid, callName: cid && PLAYS[cid] ? PLAYS[cid].name : null,
      iso: false, screen: !!SCREEN[cid], press: !!ctx.press, sign: Math.floor(R() * 4) };
    // fast break: nobody walks it up. Whoever has it pushes (a big outlets it to a guard first)
    if (ctx.push || cid === 'transition' || sit === 'break') {
      out.how = 'push'; out.press = false; out.screen = false;
      if (sh !== H && dribbles(sh) && !(shx && shx.s.big) && R() < 0.5) out.h = sh.id; else if (sh !== H) out.to = sh.id;
      out.spot = 'lane'; return out;
    }
    var hIso = isoStar(plan, H), cmp = cmpOf(H);
    if (sh.id === H.id) {
      // (v62: a called iso is for a man who can create: a handle and a shot off the bounce; anyone else runs the set)
      if (sit === 'iso' || sit === 'clutch' || ((cid === 'iso' || cid === 'late') && canIso(plan, H))) out.how = 'iso';
      else if (hIso && RELAY[cid]) {
        // the play sets the iso scorer up: he gives it to the point guard and gets it back coming off a screen
        var P2 = engineOf(plan, list, H);
        if (P2) { out.how = 'relay'; out.to = P2.id; }
      } else if (hIso && !sit) {
        // a high-compassion scorer waves off the play more often and goes to work himself (tunnel vision)
        // v26: and so does one whose tendency is to iso (the play call vs iso slider); one who loves running the set rarely does
        var it = isoT(H), lean = clamp(0.25 + (cmp - 50) * (it == null ? 0.012 : 0.005) + (it == null ? 0 : (it - 55) * 0.011) + (ctx.clutch ? 0.2 : 0), 0.04, 0.88);
        if (R() < lean) out.how = 'iso';
      } else if (!sit && !(shx && shx.s.big) && dribbles(H)) {
        // v26: not the team's iso star, but a player who loves to iso still waves it off now and then when it's his trip
        var it2 = isoT(H);
        if (it2 != null && it2 > 66 && R() < (it2 - 66) * 0.008 + (ctx.clutch ? 0.06 : 0)) out.how = 'iso';
      }
      out.iso = out.how === 'iso';
      if (out.iso) { out.screen = false; out.callName = 'Iso'; }
      out.spot = SIT_SPOT[sit] || (out.iso ? 'top' : null);
      return out;
    }
    // somebody else ends the play: the engine signals the set and gives it up
    out.to = sh.id;
    var postT = sht === 'post' || sht === 'hub' || sht === 'roller';
    if (sit === 'post' || sit === 'elbow' || cid === 'post' || cid === 'elbow' || (postT && (kind === 'post' || cid === 'motion' || !cid) && !sit)) {
      out.how = 'post'; out.spot = sit === 'elbow' || cid === 'elbow' || sht === 'hub' ? 'elbow' : 'block';
    } else if (!dribbles(sh) && plan && (plan.roles[sh.id] === 'star' || plan.roles[sh.id] === 'costar') && !(shx && shx.s.big)) {
      out.how = 'triple'; out.spot = SIT_SPOT[sit] || 'wing';
    } else out.spot = SIT_SPOT[sit] || null;
    if (sit === 'iso' || sit === 'clutch' || cid === 'iso' || cid === 'late') { out.iso = true; if (!out.callName || cid === 'iso') out.callName = 'Iso'; }
    return out;
  }
  // how much an iso-scoring engine keeps the ball (shot-share multiplier): compassion's tunnel vision
  function isoKeep(plan, floor, p) {
    if (!plan || !p || !isoStar(plan, p)) return 1;
    var H = engineOf(plan, (floor || []).filter(Boolean));
    if (!H || H.id !== p.id) return 1;
    var it = isoT(p);
    return clamp(1 + (cmpOf(p) - 50) * (it == null ? 0.008 : 0.004) + (it == null ? 0 : (it - 55) * 0.006), 0.82, 1.32);
  }

  var Coach = { analyze: analyze, planFor: planFor, call: call, phrase: phrase, fitBonus: fitBonus, profile: profile, typeOf: typeOf,
    mySitMult: mySitMult, myCallText: myCallText, oppSitMult: oppSitMult, bringUp: bringUp, engineOf: engineOf, isoKeep: isoKeep,
    JOBS: JOBS, WAY_STAR: WAY_STAR, starPow: starPow, TYPES: TYPES, SCHEMES: SCHEMES, PLAYS: PLAYS, ROLES: ROLES, STYLE_FLAVOR: STYLE_FLAVOR };
  if (typeof window !== 'undefined') window.HR.Coach = Coach;
  if (typeof module !== 'undefined' && module.exports) module.exports = Coach;
})();
