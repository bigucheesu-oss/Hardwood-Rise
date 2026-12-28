// Hardwood Rise — HR.Tend (contract v26): player tendencies (Shine).
// "Obviously these tendencies aren't law, in the moment different stuff can happen. It's their tendency, not law."
// Every player has 40 tendencies (v119: half-court threes; v59: 26 + spins, behind the back, fadeaways, posters, flashy dunks, scoops, reverses, euros;
// v60: the post game, with hooks, drop steps, post spins, face-ups and post fades), 0..100. They are what he LIKES to do: they weight the choices the game AI already
// makes (HR.DribbleAI, HR.Match, the box-score sim) and never replace the read of the moment. A pure slasher still
// crosses back when his man over-commits; a kick-out passer still lays it in when nobody comes.
//
// Where they come from (nothing is stored in the save, so every old save has them at once):
//   his ratings and body   a 95 handle chains moves, a 45 three-point shooter doesn't hunt threes
//   his intangibles        composure, hustle, compassion (tunnel vision)
//   who he is              three stable "persona" dials seeded by his id: aggression, flair, and a dominant hand
//   a personal twist       each tendency gets its own small offset from his id, so two near-identical players differ
// Tendencies follow his ratings as he develops (a player who learns to shoot starts shooting more), while the persona
// and the twists stay his for life. Your own player's can be set by hand (st.player.tendOv) for when the game plays
// for you; untouched ones follow your build like everyone else's.
//
// API: of(pl) -> { key: 0..100 }   mul(v, lo, hi) -> lo at 0, 1 at 50, hi at 100   k(v) -> -1..1
//      KEYS (display order, labels, groups, slider ends)   GROUPS   describe(t) -> short read-outs for a card
// Plain script, no DOM; loads in Node for headless tests.
(function () {
  'use strict';
  var HR = typeof window !== 'undefined' ? (window.HR = window.HR || {}) : {};
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function n(v, lo, hi) { return clamp((v - lo) / (hi - lo), 0, 1); }
  function at(a, k) { var v = +(a && a[k]); return isFinite(v) && v > 0 ? v : 50; }
  function hash(s) { s = String(s || 'x'); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
  // a soft bell in -1..1 (sum of three uniforms), so most twists are small and a few are big
  function bell(s) { return (hash(s + '#1') + hash(s + '#2') + hash(s + '#3') - 1.5) / 1.5; }
  var POS_H = { PG: 74.5, SG: 77, SF: 79, PF: 81, C: 83.8 };

  // kind: 'tend' (how often, 0 = never .. 100 = all the time) or 'slider' (two ends: lo .. hi, 50 = no lean)
  // mid: where a typical player in the league sits (the league median). The game's choices are tuned around it: a player
  // at mid plays exactly as the game did before tendencies; above it he leans in, below it away
  var KEYS = [
    // ---- the play
    { id: 'iso', mid: 31, g: 'play', kind: 'slider', label: 'Play call vs iso', lo: 'RUNS THE PLAY', hi: 'GOES ISO', desc: 'When the ball comes to him, does he run the set or wave everyone off and go to work?' },
    { id: 'share', mid: 35, g: 'play', kind: 'slider', label: 'Score vs pass', lo: 'SCORE FIRST', hi: 'PASS FIRST', desc: 'With the ball in his hands, does he look for his own shot or the open man?' },
    { id: 'shoot3', mid: 25, g: 'play', kind: 'tend', label: 'Three-pointers', desc: 'How much he hunts the three.' },
    { id: 'shootMid', mid: 35, g: 'play', kind: 'tend', label: 'Mid-range', desc: 'How much he likes the shot inside the arc.' },
    { id: 'pullup', mid: 10, g: 'play', kind: 'tend', label: 'Pull-up jumpers', desc: 'Rising off his own dribble instead of waiting for a catch-and-shoot.' },
    { id: 'contested', mid: 27, g: 'play', kind: 'tend', label: 'Contested shots', desc: 'Lives with a hand in his face. Low: only takes clean looks.' },
    // v119 (Shine: "players above a 85 three should have a half court three shot tendency"): nobody at 85 or under has any
    { id: 'logo', mid: 0, g: 'play', kind: 'tend', label: 'Half-court threes', desc: 'Lets it go from the logo: when the quarter is running out, and now and then when nobody picks him up. Only for a Three above 85.' },
    { id: 'fade', mid: 24, g: 'play', kind: 'tend', label: 'Fadeaways', desc: 'Leans away from the contest on his jumper off the dribble. (From the post, see Post fades.)' },
    // ---- driving
    { id: 'drive', mid: 31, g: 'drive', kind: 'tend', label: 'Attacks the rim', desc: 'Puts it on the floor and goes downhill instead of settling for a jumper.' },
    { id: 'side', mid: 50, g: 'drive', kind: 'slider', label: 'Drive direction', lo: 'LEFT', hi: 'RIGHT', desc: 'Which way he likes to go. Defenders who have seen it start to shade him.' },
    { id: 'straight', mid: 49, g: 'drive', kind: 'tend', label: 'Straight-line drives', desc: 'Goes right at the rim with no set-up. Low: works his man with moves first.' },
    { id: 'finish', mid: 49, g: 'drive', kind: 'slider', label: 'When help comes', lo: 'DRIVE & KICK', hi: 'DRIVE & FINISH', desc: 'A help defender steps in: kick it out to the open man, or take the contested finish.' },
    { id: 'dunk', mid: 32, g: 'drive', kind: 'tend', label: 'Tries to dunk', desc: 'Goes up to throw it down when he gets to the rim, even in traffic.' },
    { id: 'poster', mid: 17, g: 'drive', kind: 'tend', label: 'Posterizers', desc: 'Goes right through the man at the rim to dunk on him. Low: goes around him.' },
    { id: 'flashy', mid: 12, g: 'drive', kind: 'tend', label: 'Flashy dunks', desc: 'Windmills, reverses and tomahawks when he has room. Low: just two points.' },
    { id: 'scoop', mid: 13, g: 'drive', kind: 'tend', label: 'Underhand finishes', desc: 'Scoops and finger rolls away from the defender instead of the plain layup.' },
    { id: 'reverse', mid: 23, g: 'drive', kind: 'tend', label: 'Reverse layups', desc: 'Goes under the rim and finishes on the other side, away from the shot-blocker.' },
    { id: 'euro', mid: 22, g: 'drive', kind: 'tend', label: 'Euro steps', desc: 'One step at the man, one long step away, then up.' },
    { id: 'driveCross', mid: 25, g: 'drive', kind: 'tend', label: 'Drive into crossover', desc: 'Cut off on the drive, he plants and crosses back the other way.' },
    { id: 'driveHesi', mid: 25, g: 'drive', kind: 'tend', label: 'Drive into hesi', desc: 'Mid-drive hesitation: slams on the brakes to make the chasing man stand up, then goes again.' },
    { id: 'driveSnatch', mid: 16, g: 'drive', kind: 'tend', label: 'Drive into snatch-back', desc: 'Drives to move his man, then yanks it back for space (often into the jumper).' },
    // ---- handles
    { id: 'sizeDrive', mid: 35, g: 'handle', kind: 'tend', label: 'Size-up into drive', desc: 'Rocks his man, then explodes straight past him.' },
    { id: 'sizeCross', mid: 13, g: 'handle', kind: 'tend', label: 'Size-up into crossover', desc: 'His first move out of the size-up is a crossover.' },
    { id: 'chain', mid: 13, g: 'handle', kind: 'tend', label: 'Dribble chains', desc: 'Strings moves together. Low: one move and gone.' },
    { id: 'stepback', mid: 11, g: 'handle', kind: 'tend', label: 'Step-backs', desc: 'Hops back or to the side to make room for the jumper.' },
    { id: 'spin', mid: 29, g: 'handle', kind: 'tend', label: 'Spin moves', desc: 'Spins off the man on his hip or the one who cuts him off on the drive. (In the post, see Post spins.)' },
    { id: 'btb', mid: 11, g: 'handle', kind: 'tend', label: 'Behind the back', desc: 'Takes it behind his back away from the defender.' },
    // ---- the post (v60, Shine: "add those and a post fade, and bigs should post up more obviously"). All of them lean on
    // his Inside scoring: a good inside scorer wants it on the block and has the moves to use there. The mid of each move
    // is the median among players who post up (post 30+), since only they use them much
    { id: 'post', mid: 5, g: 'post', kind: 'tend', label: 'Post-ups', desc: 'Wants it on the block with his back to the basket.' },
    { id: 'hook', mid: 60, g: 'post', kind: 'tend', label: 'Hook shots', desc: 'From the post: turns his shoulder and floats the hook over the top.' },
    { id: 'dropstep', mid: 58, g: 'post', kind: 'tend', label: 'Drop steps', desc: 'From the post: one big step past his man\'s hip to the rim.' },
    { id: 'postSpin', mid: 25, g: 'post', kind: 'tend', label: 'Post spins', desc: 'From the post: spins off the shoulder his man is leaning on.' },
    { id: 'faceUp', mid: 18, g: 'post', kind: 'tend', label: 'Face-ups', desc: 'From the post: turns to face, then jabs, drives or shoots over him.' },
    { id: 'postFade', mid: 30, g: 'post', kind: 'tend', label: 'Post fades', desc: 'From the post: turns over his shoulder and fades away from the contest.' },
    // ---- off the ball
    { id: 'cut', mid: 47, g: 'off', kind: 'tend', label: 'Backdoor cuts', desc: 'Catches his man ball-watching and cuts to the rim.' },
    { id: 'crash', mid: 15, g: 'off', kind: 'tend', label: 'Crashes the glass', desc: 'Goes after offensive rebounds instead of getting back.' },
    { id: 'push', mid: 31, g: 'off', kind: 'tend', label: 'Pushes the pace', desc: 'Gets a rebound or a steal and runs.' },
    // ---- defense
    { id: 'steal', mid: 22, g: 'def', kind: 'tend', label: 'Reaches for steals', desc: 'Gambles at the ball on the dribble. More steals, more fouls, more blow-bys.' },
    { id: 'lanes', mid: 27, g: 'def', kind: 'tend', label: 'Jumps passing lanes', desc: 'Sits in the lane waiting for a lazy pass.' },
    { id: 'block', mid: 25, g: 'def', kind: 'tend', label: 'Goes for blocks', desc: 'Leaves his feet for the swat. Low: stays vertical, fewer fouls.' },
    { id: 'help', mid: 27, g: 'def', kind: 'tend', label: 'Help defense', desc: 'Leaves his man to stop the drive. Low: stays home on his man.' }
  ];
  var GROUPS = [['play', 'SHOT SELECTION'], ['drive', 'DRIVING'], ['handle', 'HANDLES'], ['post', 'POST GAME'], ['off', 'OFF THE BALL'], ['def', 'DEFENSE']];
  var BY_ID = {}; KEYS.forEach(function (k) { BY_ID[k.id] = k; });
  // how far a player's own twist can move each tendency from where his game puts it (points)
  var TWIST = 11;

  function physOf(pl) {
    var S = HR.Sim && HR.Sim.physicals;
    if (!S && typeof window === 'undefined' && typeof require === 'function') { try { S = require('./sim.js').physicals; } catch (e) { S = null; } }
    try { return S ? S(pl.look, pl.attrs, pl.pos || pl.position) : null; } catch (e) { return null; }
  }
  function trait(pl, k) { var t = pl && pl.traits; return t && t[k] != null ? +t[k] : 50; }

  // who he is, for his persona and twists: league players by id (+ seed), you by name (your id in a game is just 'me')
  function idOf(pl) { return String(pl.id === 'me' || pl.isMe ? 'me:' + (pl.name || '') : pl.id || pl.name || 'x') + ':' + (pl.seed || ''); }
  // the raw read: his game, before the personal twist
  function base(pl) {
    var a = pl.attrs || {}, pos = pl.pos || pl.position || 'SF', h = (pl.look && pl.look.heightIn) || POS_H[pos] || 78;
    var PH = physOf(pl), spd = PH ? PH.speed : clamp(70 - (h - 78) * 1.6, 40, 95), str = PH ? PH.strength : clamp(60 + (h - 78) * 2, 35, 95);
    var big = pos === 'C' || h >= 82 || (pos === 'PF' && h >= 80), canDunk = at(a, 'dunk') >= 55 || h >= 80;
    var lay = n(at(a, 'layup'), 50, 95), hnd = n(at(a, 'dribble'), 45, 95), rim = n(Math.max(at(a, 'layup'), canDunk ? at(a, 'dunk') * 0.97 : 0), 50, 95), dk = n(at(a, 'dunk'), 45, 95);
    var ins = n(at(a, 'inside'), 45, 95), mid = n(at(a, 'mid'), 45, 95), thr = n(at(a, 'three'), 48, 93), pas = n(at(a, 'pass'), 45, 95);
    var reb = n(at(a, 'reb'), 40, 95), pd = n(at(a, 'perD'), 40, 95), idf = n(at(a, 'intD'), 40, 95), stl = n(at(a, 'steal'), 40, 95), blk = n(at(a, 'block'), 40, 95);
    var tall = n(h, 74, 84), qk = n(spd, 50, 92), sg = n(str, 40, 95), jump = Math.max(mid, thr);
    var cmp = (trait(pl, 'composure') - 50) / 30, hus = (trait(pl, 'hustle') - 50) / 30, cps = (trait(pl, 'compassion') - 50) / 30;
    var ovr = n((+pl.ovr || 65) - (pl.ib || 0), 58, 92), star = pl.superstar ? 1 : pl.star ? 0.6 : ovr * 0.5;
    var id = idOf(pl);
    // the persona: one dial for how aggressive he is, one for flair (does he play with his food), and his hand
    var agg = bell(id + ':agg'), flair = bell(id + ':flair'), lefty = hash(id + ':hand') < 0.13;
    var create = 0.45 * hnd + 0.35 * jump + 0.2 * rim;
    var o = {
      iso: 0.16 + 0.66 * create + 0.24 * star + 0.1 * cps - 0.26 * pas * (1 - 0.5 * create) - (big && hnd < 0.45 ? 0.15 : 0) + 0.08 * agg,
      share: 0.2 + 0.72 * pas - 0.3 * Math.max(0, create - pas) - 0.12 * star - 0.08 * cps - 0.05 * agg,
      // v58 (Shine: "you need to realistically change the three tendency"): the three is what he can hit AND what else he
      // has. A shooter who can also beat his man off the bounce and finish hunts it less than one who can't (the three is
      // what the defence gives him, not the plan), and a lights-out shooter is no longer automatically a 99
      shoot3: 0.03 + 0.9 * Math.pow(thr, 1.25) - 0.4 * thr * Math.max(0, (0.45 * rim + 0.3 * qk + 0.25 * hnd) - 0.45) - (big ? 0.08 * (1 - thr) : 0),
      logo: at(a, 'three') > 85 ? 0.2 + 0.5 * n(at(a, 'three'), 85, 99) + 0.1 * hnd + 0.12 * flair : 0,
      shootMid: 0.06 + 0.82 * mid - 0.3 * Math.max(0, thr - mid) - 0.2 * Math.max(0, rim - mid - 0.15),
      pullup: -0.12 + 0.55 * hnd + 0.6 * jump * (0.5 + 0.5 * hnd) - (big ? 0.12 : 0) + 0.06 * flair,
      contested: 0.02 + 0.42 * Math.max(jump, rim * 0.85) + 0.26 * star + 0.1 * cmp + 0.1 * cps + 0.12 * agg,
      post: big ? 0.08 + 0.7 * ins + 0.22 * sg - 0.28 * thr : -0.08 + 0.55 * ins * (0.4 + tall) + 0.12 * sg - 0.18 * hnd,
      drive: 0.12 + 0.45 * rim + 0.25 * qk + 0.2 * hnd - 0.3 * Math.max(0, jump - rim) - (big ? 0.22 * (1 - hnd) : 0) + 0.07 * agg,
      side: 0.5 + (lefty ? -1 : 1) * (0.06 + 0.3 * hash(id + ':handk')) * (1.2 - 0.7 * hnd),
      straight: 0.32 + 0.38 * qk + 0.22 * rim + 0.1 * sg - 0.48 * hnd - 0.08 * flair,
      finish: 0.46 + 0.4 * (rim - pas) + 0.15 * (sg - 0.5) + 0.06 * cps + 0.08 * agg + (big ? 0.08 : 0),
      dunk: canDunk ? 0.08 + 0.85 * dk + 0.08 * agg : 0.02,
      driveCross: 0.06 + 0.62 * hnd + 0.15 * qk + 0.08 * flair,
      driveHesi: 0.04 + 0.42 * hnd + 0.32 * qk + 0.06 * flair - (big ? 0.12 : 0),
      driveSnatch: -0.05 + 0.5 * hnd + 0.35 * jump - 0.12 * rim + 0.1 * flair,
      sizeDrive: 0.15 + 0.4 * qk + 0.35 * rim - 0.15 * hnd - (big ? 0.15 : 0) + 0.05 * agg,
      sizeCross: 0.02 + 0.68 * hnd + 0.1 * flair - (big ? 0.1 : 0),
      chain: -0.02 + 0.85 * hnd + 0.14 * flair - 0.08 * qk,
      stepback: -0.08 + 0.5 * hnd + 0.5 * jump * (0.4 + 0.6 * hnd) + 0.06 * flair - (big ? 0.1 : 0),
      // v59 (Shine: "make sure the tendencies account for these"): the newer moves and finishes
      spin: 0.02 + 0.5 * hnd + 0.2 * qk + 0.15 * sg + 0.12 * flair - (big && hnd < 0.4 ? 0.05 : 0),
      btb: -0.02 + 0.72 * hnd + 0.14 * flair - (big ? 0.12 : 0),
      fade: -0.02 + 0.62 * mid + 0.1 * star + 0.08 * flair,
      // v60 the post game: Inside scoring first, then what each move needs (touch, strength, feet, a jumper)
      hook: big ? 0.1 + 0.72 * ins + 0.12 * tall : -0.06 + 0.5 * ins * (0.3 + tall),
      dropstep: -0.02 + 0.45 * ins + 0.35 * sg + 0.15 * qk + 0.05 * agg + (big ? 0.08 : -0.06),
      postSpin: -0.04 + 0.42 * ins + 0.3 * hnd + 0.15 * qk + 0.1 * flair,
      faceUp: 0.0 + 0.25 * ins + 0.28 * hnd + 0.3 * jump + 0.15 * qk - (big && hnd < 0.3 ? 0.08 : 0),
      postFade: -0.06 + 0.5 * ins + 0.38 * mid + 0.1 * star + 0.08 * flair,
      // v61.1 (Shine: "shouldn't explosive guards that get into the paint with momentum have higher poster tendencies?"):
      // the dunk, then how explosive he is (his speed, once he has the bounce to finish it), and only a little strength
      // v61.2 (Shine: "when I think of posterizers I think of Ja Morant, Anthony Edwards, prime Westbrook, Michael Jordan"):
      // the high-flyer with a mean streak tops the list: his dunk, his speed with it, his aggression. No position in it:
      // the fastest players are the guards (their bodies make them so), and an explosive wing posterizes as much
      poster: canDunk ? -0.1 + 0.4 * dk + 0.6 * qk * clamp(dk * 1.6, 0, 1) + 0.15 * qk + 0.04 * sg + 0.18 * agg + 0.08 * flair : 0.01,
      flashy: canDunk ? -0.12 + 0.6 * dk + 0.2 * qk + 0.28 * flair : 0.01,
      scoop: 0.06 + 0.45 * lay + 0.3 * hnd - 0.25 * dk + 0.08 * flair - (big ? 0.1 : 0),
      reverse: 0.04 + 0.45 * lay + 0.25 * hnd + 0.12 * qk + 0.06 * flair - (big ? 0.1 : 0),
      euro: 0.0 + 0.4 * lay + 0.35 * hnd + 0.2 * qk + 0.1 * flair - (big ? 0.15 : 0),
      cut: 0.16 + 0.35 * rim + 0.25 * qk + 0.2 * (1 - hnd) + 0.08 * hus - 0.2 * thr,
      crash: (big ? 0.28 : 0.02) + 0.5 * reb + 0.12 * hus + (big ? 0 : 0.1 * tall) - 0.12 * thr,
      push: 0.12 + 0.35 * qk + 0.28 * hnd + 0.08 * hus + 0.05 * agg - (big ? 0.15 : 0),
      steal: 0.06 + 0.6 * stl + 0.12 * agg + 0.06 * hus - 0.06 * cmp,
      lanes: 0.06 + 0.52 * stl + 0.16 * qk + 0.1 * agg,
      block: 0.02 + 0.6 * blk + 0.18 * tall + 0.1 * agg,
      help: 0.14 + 0.42 * idf + 0.18 * blk * tall + 0.12 * hus + (big ? 0.1 : 0)
    };
    // v149 (sim.js, `way`): a star who passes first, and a star who wins it at the other end
    var way = pl.way === 'pass' ? { share: 0.3, iso: -0.2, contested: -0.14, finish: -0.18, pullup: -0.05, push: 0.08 }
      : pl.way === 'stop' ? { iso: -0.16, contested: -0.12, pullup: -0.05, steal: big ? 0 : 0.1, lanes: big ? 0 : 0.12, block: big ? 0.12 : 0.04, help: 0.14 } : null;
    if (way) for (var wk in way) o[wk] += way[wk];
    return { o: o, id: id };
  }

  var CACHE = {}, CN = 0;
  function sig(pl) {
    var a = pl.attrs || {}, s = '', t = pl.traits || {}, ov = pl.tendOv || null;
    for (var k in a) s += a[k] + ',';
    return s + '|' + ((pl.look && pl.look.heightIn) || '') + '|' + ((pl.look && pl.look.weightLb) || '') + '|' + (pl.pos || pl.position) + '|' + t.composure + t.hustle + t.compassion + '|' + ((pl.ovr || 0) - (pl.ib || 0)) + (pl.star ? 's' : '') + (pl.superstar ? 'S' : '') + (pl.way || '') + '|' + (ov ? JSON.stringify(ov) : '');
  }
  // the tendencies of one player (0..100 each). Cheap to call again: cached on his id + ratings.
  function of(pl) {
    if (!pl) return neutral();
    var key = idOf(pl) + '#' + sig(pl);
    if (CACHE[key]) return CACHE[key];
    if (++CN > 900) { CACHE = {}; CN = 1; }
    return (CACHE[key] = calc(pl));
  }
  // the same without the cache (v145: a thousand college players at once would push the league out of it)
  function calc(pl) {
    var B0 = base(pl), out = {}, ov = pl.tendOv || null;
    KEYS.forEach(function (K) {
      var v = B0.o[K.id] * 100;
      if (K.id !== 'side') v += TWIST * bell(B0.id + ':' + K.id);
      v = K.id === 'logo' && !B0.o.logo ? 0 : Math.round(clamp(v, K.id === 'logo' ? 10 : 1, 99));
      if (ov && ov[K.id] != null && isFinite(+ov[K.id])) v = Math.round(clamp(+ov[K.id], 0, 100));
      out[K.id] = v;
    });
    return out;
  }
  // what his game says, without the hand-set ones (for your "reset to my game" button)
  function natural(pl) { if (!pl) return neutral(); var c = {}; for (var k in pl) if (k !== 'tendOv') c[k] = pl[k]; return of(c); }
  function neutral() { var o = {}; KEYS.forEach(function (K) { o[K.id] = K.id === 'logo' ? 0 : 50; }); return o; }
  // multiplier: lo at 0, 1 at 50, hi at 100 (a tendency is a lean, never a switch)
  function mul(v, lo, hi) { v = +v; if (!isFinite(v)) return 1; return v < 50 ? lo + (1 - lo) * v / 50 : 1 + (hi - 1) * (v - 50) / 50; }
  function k(v) { v = +v; return isFinite(v) ? clamp((v - 50) / 50, -1, 1) : 0; }
  // the same two, measured from the league's typical value for that tendency (what the AI uses)
  function lean(v, id) { v = +v; if (!isFinite(v)) return 0; var c = BY_ID[id] ? BY_ID[id].mid : 50; return clamp(v < c ? (v - c) / c : (v - c) / (100 - c), -1, 1); }
  function mulk(v, id, lo, hi) { var l = lean(v, id); return l < 0 ? 1 + (1 - lo) * l : 1 + (hi - 1) * l; }

  // a few words a scout would say (the strongest leans), for the card
  var SAY = {
    iso: ['Runs the offense, rarely waves it off', 'Wants it in iso'], share: ['Score-first', 'Pass-first'], shoot3: ['Rarely shoots threes', 'Lets it fly from three'],
    shootMid: ['Avoids the mid-range', 'Lives in the mid-range'], pullup: ['Catch-and-shoot only', 'Pull-up shooter'], contested: ['Only takes clean looks', 'Takes tough shots'],
    post: [null, 'Posts up'], drive: ['Settles for jumpers', 'Attacks the rim'], straight: ['Sets his man up before he goes', 'Straight-line driver'],
    finish: ['Drive and kick', 'Finishes through contact'], dunk: [null, 'Tries to dunk everything'], driveCross: [null, 'Crosses back when cut off'],
    driveHesi: [null, 'Mid-drive hesitation'], driveSnatch: [null, 'Snatch-back artist'], sizeDrive: [null, 'Sizes up and explodes'], sizeCross: [null, 'Size-up crossover'],
    chain: ['One move and gone', 'Strings moves together'], stepback: [null, 'Step-back shooter'], spin: [null, 'Spin move artist'], btb: [null, 'Behind-the-back handle'],
    logo: [null, 'Shoots from the logo'], fade: [null, 'Fadeaway shooter'], hook: [null, 'Hook shot'], dropstep: [null, 'Drop steps'], postSpin: [null, 'Post spins'],
    faceUp: [null, 'Faces up'], postFade: [null, 'Post fadeaway'], poster: [null, 'Posterizer'], flashy: [null, 'Flashy dunker'], scoop: [null, 'Underhand finisher'],
    reverse: [null, 'Reverse layups'], euro: [null, 'Euro stepper'], cut: [null, 'Backdoor cutter'], crash: [null, 'Crashes the glass'],
    push: [null, 'Pushes the pace'], steal: ['Disciplined on the ball', 'Gambles for steals'], lanes: [null, 'Jumps passing lanes'], block: ['Stays vertical', 'Goes for blocks'],
    help: ['Stays home', 'Help defender']
  };
  function describe(t) {
    var list = [];
    KEYS.forEach(function (K) {
      var v = t[K.id], s = SAY[K.id];
      if (K.id === 'side') { if (v >= 72 || v <= 28) list.push([Math.abs(v - 50) * 0.8, v > 50 ? 'Loves going right' : 'Loves going left']); return; }
      if (!s) return;
      if (v >= 78 && s[1]) list.push([v - 50, s[1]]);
      else if (v <= 18 && s[0] && (K.id !== 'chain' || t.drive >= 55) && (K.id !== 'pullup' || t.shoot3 >= 60) && (K.id !== 'iso' || t.shoot3 + t.drive >= 110)) list.push([50 - v, s[0]]);
    });
    list.sort(function (x, y) { return y[0] - x[0]; });
    return list.slice(0, 4).map(function (x) { return x[1]; });
  }

  var Tend = { KEYS: KEYS, GROUPS: GROUPS, BY_ID: BY_ID, of: of, calc: calc, natural: natural, neutral: neutral, mul: mul, k: k, lean: lean, mulk: mulk, describe: describe, base: base };
  HR.Tend = Tend;
  if (typeof module !== 'undefined' && module.exports) module.exports = Tend;
})();
