// Hardwood Rise — HR.DribbleAI (v14): how a computer-controlled player handles the ball (Shine's spec).
// The AI does not play dribble animations. It has a thumb, like you: it moves a virtual finger inside the same grey
// circle (HR.Dribble reads it, the engine turns it into the same body, ball and fakes as yours). What differs from player
// to player is the mind moving that thumb:
//   profile(info)  who he is with the ball: his ratings COMBINED into a handful of traits (handle, burst, finishing,
//                  mid-range, three, size) and blended into tendencies from the STYLES table below
//   create(P, R)   a brain for one spell with the ball. Every decision reads the defender first (where he is, which way
//                  his weight is going, how far off he is, whether he just lunged) and picks the next thing with a
//                  purpose: rock him, change hands, freeze him, snatch it back, go, rise, hop back, or give it up
// To add a personality: one STYLES row. To add a move: one HR.Dribble.register call plus one GEST / FIT entry here.
// Coordinates are the handler's own circle: x + = his right as he faces the rim, y + = toward the rim, 1 = the edge.
// Plain script, no DOM; loads in Node for headless tests.
(function () {
  'use strict';
  var HR = typeof window !== 'undefined' ? (window.HR = window.HR || {}) : {};
  var DRB = HR.Dribble || null;
  if (!DRB && typeof require === 'function') { try { DRB = require('./dribble.js'); } catch (e) { DRB = null; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function nrm(v, lo, hi) { return clamp((v - lo) / (hi - lo), 0, 1); }
  function at(a, k) { var v = +(a && a[k]); return isFinite(v) && v > 0 ? v : 50; }
  // v26 tendencies (HR.Tend): lo at 0, 1 at 50, hi at 100. A tendency leans a choice; the read of the moment still decides
  var TND = HR.Tend || null;
  if (!TND && typeof require === 'function') { try { TND = require('./tendencies.js'); } catch (e) { TND = null; } }
  function tk(P, k) { return P.tn && TND ? TND.lean(P.tn[k], k) : 0; }
  function tm(P, k, lo, hi) { var l = tk(P, k); return l < 0 ? 1 + (1 - lo) * l : 1 + (hi - 1) * l; }
  function hash(s) { s = String(s || 'x'); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

  // ------------------------------------------------------------------ personalities
  // fit(t)  how much of this style a player has, from his traits (0..1). A player is a BLEND of every style he fits.
  // The rest of the row is the style's tendencies:
  //   go        appetite for the rim once there is an opening          open   how big an opening he needs before he goes
  //   chain     how many moves he strings together when he has to      tempo  how fast his hands work
  //   patience  how long he sizes his man up                           amp    how big his leans are
  //   pullMid / pull3   rising into a jumper off the dribble           step / side   hopping back / to the side for one
  //   driveEnd  what a drive is for: 'rim', or 'mid' (he is hunting his pull-up spot, not the layup)
  //   mv        which moves he likes (weights; the move still has to be in his bag: see `need` in HR.Dribble)
  var STYLES = {
    // explosive: one or two simple moves to get his man leaning, then gone
    slasher: {
      fit: function (t) { return clamp(1.3 * (0.5 * t.burst + 0.25 * t.ath + 0.25 * t.fin) - 0.25 - 0.4 * Math.max(0, t.hnd - t.burst - 0.15), 0, 1); },
      go: 1.0, open: 0.3, chain: 2.6, tempo: 1.0, patience: 0.7, amp: 0.95, pullMid: 0.2, pull3: 0.15, step: 0.1, side: 0.1, counter: 1.0, driveEnd: 'rim',
      combos: [[1.0, ['hesi', 'go']], [0.8, ['cross', 'go']], [0.6, ['hesi', 'cross', 'go']], [0.5, ['inout', 'go']], [0.45, ['cross', 'hesi', 'go']], [0.3, ['go']],
        [0.35, ['go', 'hesi', 'go']], [0.3, ['go', 'cross', 'go']]],
      mv: { rock: 0.7, cross: 1.0, hesi: 0.95, inout: 0.35, btl: 0.2, bhb: 0.1, pull: 0.05 }
    },
    // deceptive: a deep bag, moves that flow into each other, wins with timing rather than speed
    craft: {
      fit: function (t) { return Math.pow(clamp(t.hnd * 1.2 - 0.25 + 0.25 * Math.max(0, t.hnd - t.burst), 0, 1), 1.25); },
      go: 0.75, open: 0.42, chain: 7.5, tempo: 1.3, patience: 0.85, amp: 0.95, pullMid: 0.5, pull3: 0.45, step: 0.6, side: 0.4, counter: 0.9, driveEnd: 'rim',
      combos: [[1.0, ['go', 'snatch', 'cross', 'cross', 'go']], [0.9, ['hesi', 'cross', 'cross', 'go']], [0.9, ['cross', 'btl', 'hesi', 'go']], [0.8, ['bhb', 'hesi', 'go']],
        [0.8, ['btl', 'cross', 'go', 'snatch', 'cross', 'go']], [0.7, ['hesi', 'cross', 'pull', 'cross', 'go']], [0.7, ['inout', 'cross', 'btl', 'go']], [0.6, ['cross', 'bhb', 'inout', 'go']],
        [0.6, ['hesi', 'go', 'btl', 'cross', 'go']], [0.5, ['cross', 'cross', 'hesi', 'go', 'snatch', 'mid']], [0.5, ['go', 'cross', 'hesi', 'go']], [0.45, ['go', 'hesi', 'cross', 'go']]],
      mv: { rock: 0.5, cross: 1.0, btl: 0.95, bhb: 0.75, inout: 0.85, hesi: 0.9, pull: 0.7 }
    },
    // the mid-range shot creator: the dribble is there to get to his spot and rise
    midcreator: {
      fit: function (t) { return clamp(t.mid * (0.4 + 0.75 * t.hnd) * 1.25 - 0.12, 0, 1); },
      go: 0.6, open: 0.38, chain: 5.5, tempo: 1.1, patience: 0.8, amp: 0.9, pullMid: 1.0, pull3: 0.2, step: 0.95, side: 0.3, counter: 0.6, driveEnd: 'mid',
      combos: [[1.0, ['go', 'cross', 'cross', 'go', 'snatch', 'mid']], [1.0, ['hesi', 'go', 'snatch', 'mid']], [0.8, ['cross', 'go', 'snatch', 'mid']], [0.7, ['hesi', 'cross', 'go', 'mid']],
        [0.6, ['pull', 'cross', 'go', 'mid']], [0.6, ['cross', 'cross', 'go', 'snatch', 'mid']], [0.5, ['btl', 'hesi', 'go', 'snatch', 'mid']], [0.4, ['hesi', 'cross', 'step']]],
      mv: { rock: 0.5, cross: 0.8, hesi: 1.0, pull: 1.0, btl: 0.5, inout: 0.5, bhb: 0.25 }
    },
    // the tall three-level wing: controlled, balanced, powerful. Side-steps, pull-ups, strong straight-line drives
    wing: {
      fit: function (t) { return clamp(t.tall * (0.45 * t.thr + 0.25 * t.mid + 0.3 * t.hnd) * 1.7 - 0.1, 0, 1); },
      go: 0.6, open: 0.34, chain: 3.4, tempo: 0.85, patience: 0.95, amp: 1.0, pullMid: 0.75, pull3: 0.7, step: 0.8, side: 1.4, counter: 0.5, driveEnd: 'any',
      combos: [[1.0, ['hesi', 'go']], [0.9, ['hesi', 'side']], [0.8, ['cross', 'go', 'mid']], [0.7, ['cross', 'step']], [0.7, ['hesi', 'go', 'snatch', 'mid']], [0.5, ['hesi', 'cross', 'side']], [0.4, ['inout', 'go']]],
      mv: { rock: 0.95, cross: 0.7, hesi: 0.9, pull: 0.45, btl: 0.25, inout: 0.3, bhb: 0.05 }
    },
    // the small pull-up shooter: everything is to get a clean look from deep
    pullup: {
      fit: function (t) { return clamp(t.thr * (0.35 + 0.75 * t.hnd) * (1 - 0.6 * t.tall) * 1.25 - 0.12, 0, 1); },
      go: 0.36, open: 0.45, chain: 5.0, tempo: 1.2, patience: 0.7, amp: 0.9, pullMid: 0.45, pull3: 1.0, step: 1.1, side: 0.8, counter: 0.5, driveEnd: 'any',
      combos: [[1.0, ['cross', 'cross', 'step']], [0.9, ['hesi', 'cross', 'side']], [0.9, ['go', 'snatch', 'shot']], [0.8, ['btl', 'cross', 'step']], [0.7, ['inout', 'cross', 'go', 'snatch', 'shot']],
        [0.6, ['hesi', 'go', 'snatch', 'cross', 'side']], [0.5, ['cross', 'btl', 'go']]],
      mv: { rock: 0.5, cross: 0.9, hesi: 0.7, pull: 0.85, btl: 0.7, inout: 0.5, bhb: 0.3 }
    },
    // everyone else with the ball in his hands: keep it simple, keep it safe
    basic: {
      fit: function (t) { return clamp(1.05 - t.hnd * 1.5, 0.08, 1); },
      go: 0.55, open: 0.55, chain: 1.2, tempo: 0.72, patience: 0.6, amp: 0.7, pullMid: 0.3, pull3: 0.3, step: 0.05, side: 0.05, counter: 0.2, driveEnd: 'rim',
      combos: [[1.0, ['go']], [0.6, ['cross', 'go']], [0.5, ['hesi', 'go']], [0.15, ['go', 'cross', 'go']]],
      mv: { rock: 0.6, cross: 0.5, hesi: 0.35, pull: 0, btl: 0, inout: 0, bhb: 0 }
    }
  };
  function style(id, def) { STYLES[id] = def; return def; }
  // what the coach already calls him nudges the blend (the ratings still decide)
  var TYPE_TILT = { iso: { craft: 1.25, midcreator: 1.25 }, slasher: { slasher: 1.35 }, sniper: { pullup: 1.2, wing: 1.2 }, playshooter: { pullup: 1.3 },
    playmaker: { craft: 1.15 }, post: { basic: 1.5 }, roller: { basic: 1.5 }, hub: { basic: 1.3 }, stretch: { basic: 1.2 } };
  var NUM = ['go', 'open', 'chain', 'tempo', 'patience', 'amp', 'pullMid', 'pull3', 'step', 'side', 'counter'];

  // info: { id, a (ratings), spd, hIn, pos, big, canDunk, type (the coach's read of him, optional), composure, tn (v26: his HR.Tend tendencies) }
  function profile(info) {
    var a = info.a || {}, hIn = info.hIn || 78, spd = info.spd || 70;
    var t = {
      hnd: nrm(at(a, 'dribble'), 50, 95),                                          // handle / ball control
      burst: nrm(spd, 55, 93),                                                     // speed and first step
      fin: nrm(Math.max(at(a, 'layup'), info.canDunk ? at(a, 'dunk') * 0.97 : 0), 55, 95),
      mid: nrm(at(a, 'mid'), 58, 93), thr: nrm(at(a, 'three'), 60, 93),
      tall: nrm(hIn, 76.5, 81.5)
    };
    // v170 (Shine: "when you 1v1 someone at the park put their iso rating to 100"): one on one nobody has a play to run or a man to give
    // it to, so everybody works. This is what he tries out there; whether it beats you is still his ratings (match.js)
    var park = !!info.park, hands = t.hnd; if (park) t.hnd = Math.max(t.hnd, 0.4 + 0.6 * t.hnd);
    t.ath = clamp(0.55 * t.burst + 0.45 * nrm(at(a, 'dunk'), 50, 95), 0, 1);       // athleticism: quick and above the rim
    t.agi = clamp(0.6 * t.burst + 0.25 * nrm(84 - hIn, 0, 12) + 0.15 * t.hnd, 0, 1);   // agility: quick, low, coordinated
    t.real = hands;   // v171 what his handle really is, park or not
    var fits = {}, sum = 0, tilt = TYPE_TILT[info.type] || {}, id, top = null, tv = 0, second = null, sv = 0;
    for (id in STYLES) { var f = Math.max(0, STYLES[id].fit(t)) * (tilt[id] || 1); f = f * f * f; fits[id] = f; sum += f; }
    if (sum <= 0) { fits.basic = 1; sum = 1; }
    var P = { id: info.id, t: t, fits: {}, mv: {}, rimW: 0, midW: 0, tn: info.tn || null };
    NUM.forEach(function (k) { P[k] = 0; });
    for (id in STYLES) {
      var w = fits[id] / sum, S = STYLES[id]; P.fits[id] = w;
      if (w > tv) { second = top; sv = tv; top = id; tv = w; } else if (w > sv) { second = id; sv = w; }
      NUM.forEach(function (k) { P[k] += w * S[k]; });
      for (var m in S.mv) P.mv[m] = (P.mv[m] || 0) + w * S.mv[m];
      if (S.driveEnd === 'mid') P.midW += w; else if (S.driveEnd === 'rim') P.rimW += w; else { P.midW += w * 0.4; P.rimW += w * 0.6; }
    }
    P.style = top; P.style2 = sv > 0.22 ? second : null;
    // the ratings have the last word: hands set what he can chain and how fast; shooting and finishing set what he hunts
    // (v15, Shine: "if a player has a good dribble they should combo a lot of dribble moves")
    P.chain = Math.min(P.chain, 1.0 + t.hnd * 6.5);
    P.maxDrives = 1 + (t.hnd > 0.35 ? 1 : 0) + (t.hnd > 0.7 ? 1 : 0);                 // how many times he attacks in one sequence
    P.counter *= 0.35 + 0.65 * Math.max(t.hnd, t.agi);                               // changing direction when his drive is cut off
    P.tempo *= 0.72 + 0.5 * t.hnd + 0.12 * t.agi;
    P.pullMid *= 0.25 + 0.9 * t.mid; P.pull3 *= 0.2 + 0.95 * t.thr;
    P.step *= 0.3 + 0.8 * t.hnd; P.side *= 0.35 + 0.65 * t.hnd;
    P.go *= 0.45 + 0.6 * Math.max(t.fin, t.burst);
    P.open = clamp(P.open - 0.22 * t.burst + 0.1 * (1 - t.fin), 0.08, 0.7);         // a quick man needs less of an opening
    // v26 (Shine): his tendencies lean all of that. What he can do stays the ratings' call (the chain cap below still
    // holds, a move he can't do stays out of his bag); what he LIKES to do is his. Nothing here is a rule
    if (park) { P.chain = Math.max(P.chain, 2.2 + 2 * hands); P.patience = Math.min(P.patience, 0.85); P.maxDrives = Math.max(P.maxDrives, 2); var J = Math.max(t.mid, t.thr); P.step = Math.max(P.step * 1.1, 0.65 * J); P.side = Math.max(P.side, 0.5 * J); P.pullMid = Math.max(P.pullMid * 1.25, 0.9 * t.mid); P.pull3 = Math.max(P.pull3 * 1.2, 0.9 * t.thr); }
    if (P.tn) {
      P.chain = Math.min(Math.max(1, P.chain * tm(P, 'chain', 0.42, 1.5)), 1.0 + t.hnd * 7);
      P.counter *= tm(P, 'driveCross', 0.3, 1.7);
      P.go *= tm(P, 'drive', 0.55, 1.4);
      P.pullMid *= tm(P, 'pullup', 0.55, 1.3) * tm(P, 'shootMid', 0.6, 1.25);
      P.pull3 *= tm(P, 'pullup', 0.55, 1.3) * tm(P, 'shoot3', 0.55, 1.25);
      P.step *= tm(P, 'stepback', 0.3, 1.55); P.side *= tm(P, 'stepback', 0.3, 1.55);
      P.patience *= tm(P, 'straight', 1.3, 0.6);
      P.open = clamp(P.open * tm(P, 'straight', 1.2, 0.75), 0.06, 0.75);              // a straight-line driver goes through a smaller crack
      if (tk(P, 'driveSnatch') > 0.3 && t.hnd > 0.35) P.maxDrives += 1;               // a prober attacks, pulls it out, attacks again
      if (P.mv.cross != null) P.mv.cross *= tm(P, 'sizeCross', 0.85, 1.2);
    }
    P.read = 0.3 - 0.16 * t.hnd - (((info.composure || 50) - 50) / 600);           // how long he takes to see what his man did
    P.iq = clamp(0.35 + 0.5 * t.hnd + ((info.composure || 50) - 50) / 160 + (info.smart || 0) * 0.15, 0.2, 1);   // v107: smart, his Basketball IQ, -1..1
    P.drb = park ? Math.max(at(a, 'dribble'), 62) : at(a, 'dribble'); P.park = park;
    // his bag: a move he can't do isn't in it; one he barely can he uses rarely
    if (DRB) for (var mid in DRB.MOVES) { var need = DRB.MOVES[mid].need || 0; if (P.mv[mid] != null) P.mv[mid] *= clamp((P.drb - need + 5) / 9, 0, 1); }
    // and the things that are just him: a side he likes, a move he loves, how much he shows off
    var h1 = hash(info.id + ':a'), h2 = hash(info.id + ':b'), h3 = hash(info.id + ':c'), bag = Object.keys(P.mv).filter(function (k) { return P.mv[k] > 0.3 && k !== 'rock'; });
    P.fav = h1 < 0.5 ? 1 : -1; P.favK = 0.08 + 0.22 * h2;
    if (P.tn && isFinite(+P.tn.side)) { P.fav = P.tn.side >= 50 ? 1 : -1; P.favK = 0.03 + Math.abs(P.tn.side - 50) / 50 * 0.42; }   // v26: drive direction
    P.pet = bag.length ? bag[Math.floor(h3 * bag.length)] : null;
    if (P.pet) P.mv[P.pet] *= 1.3;
    P.patience *= 0.85 + 0.3 * hash(info.id + ':d');
    // his combos: the sequences his styles like, kept only if every move is in his bag and it is not longer than he can chain.
    // A combo is a plan, not a script: the brain leans toward its next step, and still takes what the defender gives him.
    P.combos = [];
    for (id in STYLES) {
      var cw = P.fits[id], CS = STYLES[id].combos; if (!(cw > 0.1) || !CS) continue;
      CS.forEach(function (c) {
        var tk = c[1], len = 0, ok = true;
        tk.forEach(function (x) {
          if (GEST[x]) { len++; if (!(P.mv[x] > 0.22)) ok = false; }
          else if (x === 'go') len += 0.5;
          else if (x === 'snatch') { len += 0.5; if (t.hnd < 0.35) ok = false; }
          else if (x === 'mid') { if (P.pullMid < 0.3) ok = false; }
          else if (x === 'shot') { if (P.pull3 < 0.35) ok = false; }
          else if (x === 'step') { if (P.step < 0.3) ok = false; }
          else if (x === 'side') { if (P.side < 0.3) ok = false; }
        });
        if (ok && len <= P.chain + 0.6) P.combos.push([cw * c[0] * (P.pet && tk.indexOf(P.pet) >= 0 ? 1.35 : 1) * comboLean(P, tk, len), tk]);
      });
    }
    return P;
  }

  // v26: how much his tendencies like a combo (what it opens with out of the size-up, what he does off the drive, how long)
  function comboLean(P, tk, len) {
    if (!P.tn) return 1;
    var w = 1, i, x, nx;
    if (tk.length === 1 && tk[0] === 'go') w *= tm(P, 'straight', 0.4, 2.4) * tm(P, 'sizeDrive', 0.6, 1.6);
    else if (tk[0] === 'go' || (tk[0] === 'hesi' && tk[1] === 'go') || (tk[0] === 'rock' && tk[1] === 'go')) w *= tm(P, 'sizeDrive', 0.5, 1.8);
    if (tk[0] === 'cross' || tk[0] === 'btl' || tk[0] === 'bhb') w *= tm(P, 'sizeCross', 0.4, 2.0);
    for (i = 0; i < tk.length; i++) if (tk[i] === 'bhb') { w *= tm(P, 'btb', 0.3, 2.0); break; }   // v59 his behind-the-back tendency
    for (i = 0; i < tk.length - 1; i++) {
      x = tk[i]; nx = tk[i + 1];
      if (x !== 'go') continue;
      if (nx === 'snatch') w *= tm(P, 'driveSnatch', 0.3, 2.0);
      else if (nx === 'cross' || nx === 'btl' || nx === 'bhb' || nx === 'inout') w *= tm(P, 'driveCross', 0.4, 1.8);
      else if (nx === 'hesi') w *= tm(P, 'driveHesi', 0.35, 2.0);
    }
    if (len > 2) w *= Math.pow(tm(P, 'chain', 0.7, 1.3), len - 2);
    return w;
  }

  // ------------------------------------------------------------------ the thumb's vocabulary
  // A gesture is a list of waypoints [x, y, speed (circle radii per second), pause after (s)]. s = the side the ball is on.
  // They are paths for the finger, nothing else: HR.Dribble decides what move the path was, exactly as it does for you.
  var GEST = {
    rest: function (s) { return [[s * 0.22, 0.02, 2.2, 0]]; },
    rock: function (s, P, k) { return [[s * clamp(0.62 + 0.14 * P.amp, 0.6, 0.86), 0.06, 3.0 * k, 0.1 + 0.1 * P.patience]]; },
    // (the sweep across is always a flick, whoever he is: a slow one is just changing hands. What his tempo changes is the set-up)
    cross: function (s, P, k) { var sw = 10.5 + 2.5 * k; return [[s * 0.76, 0.05, 4.2 * k, 0.04], [-s * 0.8, 0.07, sw, 0.07]]; },
    // between the legs: out, then a flat sweep under the middle
    btl: function (s, P, k) { var sw = 11.5 + 2.5 * k; return [[s * 0.8, 0.02, 4.2 * k, 0.03], [s * 0.42, -0.34, sw, 0], [-s * 0.4, -0.36, sw, 0], [-s * 0.8, 0.05, 8 * k, 0.07]]; },
    // behind the back: out, slide it down his hip (slowly: a yank back would be a snatch-back), round the bottom, up the other side
    bhb: function (s, P, k) { var sw = 11.5 + 2.5 * k; return [[s * 0.74, 0.0, 4.2 * k, 0], [s * 0.66, -0.5, 2.3, 0], [-s * 0.6, -0.58, sw, 0], [-s * 0.76, 0.02, 6 * k, 0.07]]; },
    // in and out: start it across, bring it straight back to the same hand
    inout: function (s, P, k) { var kk = Math.max(k, 0.85); return [[s * 0.76, 0.06, 4.2 * k, 0.03], [s * 0.08, 0.08, 5.2 * kk, 0], [s * 0.86, 0.08, 9 * kk, 0.08]]; },
    hesi: function (s, P, k, x) { return [[x, -0.12, 4.5 * k, 0], [x, 0.62, 7.5 * k, 0.17]]; },
    pull: function (s, P, k, x) { return [[x, 0.3, 4.5 * k, 0], [x, -0.52, 7.5 * k, 0.11]]; }
  };
  // how well a move fits what the defender is doing right now (0..1.2). V.d is the defender as the handler sees him:
  //   x  how far he sits to the handler's right of the line to the rim (m)     vx  his sideways speed (m/s, + = right)
  //   y  how far off he is toward the rim (m)                                 vy  his speed away toward the rim (+ = backing up)
  //   off  0..1 off balance (wrong-footed, stumbling)    lunge  he just reached and missed    dist
  var FIT = {
    // a change of hands punishes a man sitting on, or sliding toward, the ball side
    cross: function (V, s) { var k = s * V.d.x, v = s * V.d.vx; return k > 0.12 || v > 0.6 ? 1 : k < -0.2 ? 0.15 : 0.45; },
    btl: function (V, s) { return FIT.cross(V, s) * (V.d.dist < 1.35 ? 1.15 : 0.6); },           // the safe way across with a man up in you
    bhb: function (V, s) { return FIT.cross(V, s) * (V.d.dist < 1.2 || V.d.lunge ? 1.2 : 0.4); },
    // the in-and-out is for the man who has started cheating toward the other hand
    inout: function (V, s, B) { return -s * V.d.x > 0.1 || (B.lastCross > 0 && B.lastCrossHeld) ? 1 : 0.3; },
    // the hesitation freezes a man who is giving ground
    hesi: function (V) { return V.d.y > 1.5 || V.d.vy > 0.7 ? 0.95 : V.d.dist < 1.1 ? 0.35 : 0.6; },
    // the snatch back: a man up in him, square, or still coming forward
    pull: function (V) { return V.d.vy < -0.5 ? 1.1 : V.d.dist < 1.2 && Math.abs(V.d.x) < 0.35 ? 0.62 : 0.25; },
    rock: function (V, s, B) { return B.n === 0 ? 0.85 : 0.22; }
  };

  // ------------------------------------------------------------------ one spell with the ball
  // V (the engine fills it in every tick, in the handler's frame):
  //   side  ball hand (+1 right)     d  the defender (above), or null when nobody is on him
  //   shot  { ev, c (contest 0..1), three, d (m from the rim) } if he rose right now
  //   lane  the path to the rim is clear of help     clock  shot clock (s)     wall  +1 / -1 a sideline is close on that side
  //   hot   he should not wait (attacking a closeout, late clock)      stage  'in' handling | 'out' the drive is on
  // tick() returns { x, y, down } for the finger, plus .act when he has decided something the finger can't say:
  //   { type: 'shoot' } rise now   { type: 'hop', dir: [x, y] } hop back / to the side (then he rises if it worked)
  //   { type: 'reset' } nothing there: back to running the offence   { type: 'go', dir, end } the drive has gone (end: 'rim' | 'mid')
  function create(P, R) {
    R = R || Math.random;
    var B = { P: P, x: 0, y: 0, q: [], hold: -1, n: 0, t: 0, phase: 'size', wait: 0, lastCross: 0, lastCrossHeld: false, last: null, went: false, moves: [], sizeT: 0, k: 1, used: {}, fail: 0, pending: false, plan: null, pi: 0, drives: 0 };
    function push(g) { for (var i = 0; i < g.length; i++) B.q.push(g[i]); }
    function tempo() { return P.tempo * (0.92 + R() * 0.16); }
    function openTo(V, side) {     // how open the drive is on that side, as he reads it
      var d = V.d; if (!d) return 1.2;
      var o = 0.3 - side * d.x * 0.95 - side * d.vx * 0.24 + d.off * 0.7 + (d.lunge ? 0.5 : 0) + (d.y < 0.25 ? 0.6 : 0);
      if (d.froze) o += 0.45;                                                     // he stood up on the hesitation: flat feet
      if (d.vy < -0.6 && d.dist < 1.6) o += 0.3;                                  // he is coming forward: go by him
      if (d.dist > 2.4) o += 0.12 + 0.3 * P.t.burst;                              // a runway: a quick man gets downhill
      if (V.wall === side) o -= 0.35;
      return clamp(o, 0, 1.6);
    }
    function zoneAff(V) {          // how much he wants a jumper from where he stands
      var s = V.shot; if (!s) return 0;
      return s.three ? P.pull3 : s.d > 2.6 && s.d < 6.2 ? P.pullMid : 0.12;
    }
    B.start = function (V) {
      B.x = B.y = 0; B.q.length = 0; B.n = 0; B.phase = V && V.hot ? 'read' : 'size'; B.went = false; B.moves.length = 0; B.used = {}; B.fail = 0; B.pending = false;
      // (v15, Shine: "they should start it up with a size up usually")
      B.sizeT = (0.6 + 0.7 * R()) * clamp(P.patience, 0.65, 1.2) * (V && V.clock < 8 ? 0.45 : 1); B.wait = 0; B.t = 0; B.k = 1;
      B.plan = null; B.pi = 0; B.drives = 0; B.last = null; B.pumps = 0;
      B.work = (P.t.real || 0) > 0.3 && R() < 0.2 + 0.35 * (P.t.real || 0);   // v171 left alone, a good handle doesn't always just let it go: sometimes he brings you to him first
      // what he has in mind: one of his combos (a closeout to attack needs no plan)
      var C = P.combos, i, sum = 0, r;
      if (C && C.length && !(V && V.hot) && !(V && V.clock < 7)) {
        for (i = 0; i < C.length; i++) sum += C[i][0];
        r = R() * sum;
        for (i = 0; i < C.length; i++) { r -= C[i][0]; if (r <= 0) break; }
        B.plan = C[Math.min(i, C.length - 1)][1];
      }
    };
    // back in his hands after a drive that didn't finish (he pulled it back out, snatched it back, got cut off)
    B.resume = function (V, how) {
      B.phase = 'read'; B.q.length = 0; B.x = B.y = 0; B.hold = -1; B.wait = P.read * 0.45; B.n += 1; if (how !== 'snatch') B.moves.push(how); B.pending = false; B.went = false; B.last = how;
      if (how === 'cut') { B.fail++; if (B.plan && B.plan[B.pi] === 'go') B.plan = null; }
    };
    function nextTok() { return B.plan && B.pi < B.plan.length ? B.plan[B.pi] : null; }
    // the decision: read him, then do the thing that has a point
    B.decide = function (V) {
      var s = V.side, d = V.d, opts = [], nz = function () { return (R() - 0.5) * 0.3 * (1.15 - P.iq); };
      // did the last move do anything? If his man didn't react, he knows it: he doesn't keep dancing at a man who isn't buying
      if (B.pending) { B.pending = false; if (d && !(d.off > 0 || d.froze || d.lunge || Math.abs(d.x) > 0.3 || d.vy < -0.6 || d.vy > 0.9)) B.fail++; }
      var oS = openTo(V, s), oO = openTo(V, -s), late = V.clock < 5, next = nextTok();
      // 1. go: the opening is there (on the ball side: the other side needs the ball brought across first)
      // a man he is quicker than needs less of an opening; and he sets his man up before he goes unless it is simply there
      var need = clamp(P.open - 0.12 * (V.edge || 0), 0.05, 0.8);
      var goU = P.go * 2.5 * (oS - need) + (s === P.fav ? P.favK : 0) + (V.lane ? 0.08 : -0.22) + (late ? 0.25 : 0) + (V.hot ? 0.3 : 0);
      if (B.n < 1 && !V.hot && !late && oS < 0.75 && next !== 'go') goU -= 0.34 * tm(P, 'straight', 1.5, 0.3);
      // v26 out of the size-up: one man explodes past, another's first move is the crossover (the read still has to be there)
      var first = B.n === 0 && !B.drives && !B.fail;
      if (first) goU += 0.22 * tk(P, 'sizeDrive') + 0.14 * tk(P, 'straight');
      if (P.tn && s !== P.fav) goU -= P.favK * 0.35;                              // his weak hand: he'd rather bring it across first
      if (next === 'go') goU += 0.6;                                              // the attack is the next thing in his combo
      // (a combo is for a man who is still in front of him: the moment his man is wrong-footed, frozen or lunging, he takes it)
      var gift = !d || d.off > 0 || d.lunge || d.froze || oS >= 1.15;
      if (gift && B.n >= 1) goU += 0.2;
      else if (next && GEST[next] && !V.hot && !late && !gift) goU -= 0.6;          // he has something else in mind first
      // the drive has just come back out (cut off, pulled back, snatched back): he works his man again before he goes again
      if ((B.last === 'cut' || B.last === 'stop' || B.last === 'snatch') && !late && !gift && next !== 'go') goU -= 0.5;
      // a scorer standing outside his spot attacks to get to it (the drive is for the pull-up, not the rim)
      if (V.shot && V.shot.three && P.midW > 0.25) goU += 0.32 * P.midW * P.pullMid;
      // v171 (Shine: "if someone has a 93 dribble, it should feel like im guarding someone with a 93 dribble"): how his man has been playing
      // him (V.g, match.js). Up in him: a real handle goes by. Off him: there is nothing to beat, he shoots it or works for an angle.
      // And what has been working: a man who keeps getting beaten gets it again
      var gr = V.g || { press: 0, sag: 0, win: 0.5, jumpy: 0 }, hk = P.t.real == null ? P.t.hnd : P.t.real, up = d && d.dist < 1.75 && d.vy < 0.9 ? 1 : 0;
      goU += hk * hk * (up * (0.35 + 0.6 * gr.press) + 0.7 * (gr.win - 0.5)) * Math.pow(0.8, B.fail) - 0.25 * gr.sag * (V.shot && V.shot.c < 0.2 ? clamp(zoneAff(V), 0, 1) : 0);
      opts.push(['go', goU + nz(), s]);
      B.dbg = { oS: oS, oO: oO, need: need };
      // 2. rise: he has the space he was working for
      var za = zoneAff(V), zq = clamp(za * 1.5, 0, 1.1), sh = V.shot;
      if (sh) {
        var space = 1 - clamp(sh.c * 3.3 * tm(P, 'contested', 1.35, 0.62), 0, 1.4);   // v26: a tough-shot maker doesn't need as much room
        // (a shooter whose man has just been put off balance has his window: the cross into the pull-up)
        opts.push(['shoot', za * 1.3 * space + (sh.ev - 0.98) * 0.9 - 0.42 + (late ? 0.3 : 0) + (B.n > 0 && sh.c < 0.12 ? 0.18 : 0) + (d && B.n > 0 && sh.c < 0.3 ? zq * 0.7 * d.off : 0) + ((next === 'shot' || (next === 'mid' && !sh.three)) && sh.c < 0.4 ? 0.35 : 0) - (B.work && B.n < 1 && !B.drives && !late && !V.hot ? 1.9 : 0) + nz()]);
        // 3. hop for it: back off a man who is close, or to the side of one sliding past
        if (d && d.dist < 1.9 && sh.c >= 0.1 && sh.d > 3.4 && !V.hopped) {
          var back = P.step * zq * (0.4 + (d.vy > 0.5 ? 0.4 : 0) + d.off * 0.4 + (B.n >= 1 ? 0.15 : 0) + (d.dist < 1.2 ? 0.1 : 0)) - 0.2 + (late ? 0.2 : 0);
          // v171 a step back is the answer to something: he is on his heels, he has been rocked, or he has just had to stop a drive. Against a
          // man standing up in him it makes no room, so it isn't where he starts
          var why = clamp(0.3 + (sh.three ? 0.15 * P.t.thr + 0.6 * Math.max(0, P.t.thr - hk) : 0) + clamp(d.vy, 0, 2) * 0.35 + d.off * 0.5 + (d.froze ? 0.3 : 0) + (B.drives > 0 ? 0.5 : 0) + 0.7 * (gr.win - 0.5) - 0.2 * gr.press, 0.1, 1.15);
          if (!late) back = (back + 0.2) * why - 0.2;
          var sdir = d.vx > 0.5 ? -1 : d.vx < -0.5 ? 1 : d.x > 0 ? -1 : 1, sideU = P.side * zq * (0.55 + Math.min(0.45, Math.abs(d.vx) * 0.25) + d.off * 0.35 + (B.n >= 1 ? 0.15 : 0)) - 0.2 + (late ? 0.2 : 0);
          if (!late) sideU = (sideU + 0.2) * Math.min(1.1, why + clamp(Math.abs(d.vx) - 0.6, 0, 1.5) * 0.35) - 0.2;
          if (V.wall === sdir) sideU -= 0.3;
          if (next === 'step') back += 0.45; else if (next === 'side') sideU += 0.45;
          if (back > 0.04) opts.push(['hop', back + nz(), [0, -1]]);
          if ((sh.three || sh.d > 5.4) && sideU > 0.04) opts.push(['hop', sideU + nz(), [sdir * 0.82, -0.7]]);
        }
      }
      // v171 (Shine: "he stopped on a time and pump faked a middie and i over commited on it and he drove it"): the shot fake, at a man who
      // respects the shot: running at him, or one who has been leaving his feet
      if (sh && d && V.g && sh.d > 2.7 && sh.d < 8.4 && d.dist < 2.7 && !late && (B.pumps || 0) < (gr.jumpy > 0.5 ? 2 : 1)) {
        var run = clamp((-d.vy - 0.6) / 1.8, 0, 1), pu = zq * (0.45 + 0.55 * hk) * (0.12 + 0.75 * run + 0.55 * gr.jumpy + (B.n + B.drives >= 1 ? 0.18 : 0)) - 0.12;
        if (pu > 0.05) opts.push(['pump', pu + nz()]);
      }
      // 4. another move, if he still has one in him: the one that answers what the defender is doing
      var left = P.chain - B.n, more = left >= 1 ? 1 : left > 0 ? (R() < left ? 1 : 0) : 0, planned = !!(next && GEST[next] && P.mv[next] > 0.04);
      if ((more || planned) && d && !late) {
        var decay = Math.pow(0.93 + 0.04 * tk(P, 'chain'), B.n) * Math.pow(0.75, B.fail);   // v26: a chainer keeps going
        for (var mv in P.mv) {
          if (!(P.mv[mv] > 0.04) || !GEST[mv]) continue;
          var isNext = planned && mv === next;
          if (!more && !isNext) continue;
          if (mv === B.last && mv !== 'cross' && !isNext) continue;              // not the same trick twice running (a double cross is a thing)
          var fit = FIT[mv](V, s, B); if (isNext) fit = Math.max(fit, 0.75);
          var u = P.mv[mv] * fit * decay * 0.62 - 0.1 + nz() + (R() - 0.5) * 0.3;   // (he isn't a machine: which of two good moves is his mood)
          if (isNext) u += 0.5;                                                  // the next step of his combo
          else if (B.n >= 1) u += 0.12 * tk(P, 'chain');
          if (P.tn && (mv === 'cross' || mv === 'btl' || mv === 'bhb')) { if (first) u += 0.26 * tk(P, 'sizeCross'); if (s !== P.fav) u += P.favK * 0.3; }
          if (P.tn && mv === 'hesi' && first) u += 0.1 * tk(P, 'sizeDrive');
          else if (mv === 'cross' && B.last === 'cross') u *= B.n < 3 ? 0.8 * P.t.hnd + 0.25 : 0.3;
          else if (B.used[mv] && mv !== 'cross') u *= 0.4;                           // he has shown him that one already
          opts.push(['move', u, mv]);
        }
      }
      // 5. nothing there: give it up and run the offence
      opts.push(['reset', (B.n >= 1 ? 0.02 : -0.08) + 0.045 * B.n * tm(P, 'chain', 1.5, 0.55) + 0.1 * B.fail + (next ? -0.3 : 0) + (late ? -0.6 : 0) + 0.08 * tk(P, 'share') - 0.07 * tk(P, 'iso') - (P.park ? 0.45 : 0)]);
      opts.sort(function (a, b) { return b[1] - a[1]; });
      return opts[0];
    };
    B.tick = function (dt, V) {
      var out = { x: B.x, y: B.y, down: true, act: null }, s = V.side, i;
      B.t += dt;
      if (V.stage === 'out') { out.down = false; return out; }          // the drive has gone: his legs have it from here
      // seeing your own crossover work: was his man still on the old side when the ball got there?
      if (V.events) for (i = 0; i < V.events.length; i++) {
        var e = V.events[i];
        if (e.type === 'move' && (e.id === 'cross' || e.id === 'btl' || e.id === 'bhb') && !e.soft) { B.lastCross = B.t; B.lastCrossHeld = !!(V.d && -s * V.d.x < 0.15); }
      }
      // moving the finger along the gesture
      if (B.q.length) {
        var w = B.q[0], dx = w[0] - B.x, dy = w[1] - B.y, l = hyp(dx, dy), stp = w[2] * dt;
        if (l <= stp) { B.x = w[0]; B.y = w[1]; if (B.hold < 0) B.hold = w[3]; B.hold -= dt; if (B.hold <= 0) { B.q.shift(); B.hold = -1; } }
        else { B.x += dx / l * stp; B.y += dy / l * stp; B.hold = -1; }
        out.x = B.x; out.y = B.y;
        if (B.q.length) return out;
        B.wait = P.read * (0.8 + R() * 0.4);                           // the gesture is done: a beat to see what his man did
        var nt = nextTok(); if (nt && GEST[nt]) B.wait *= 0.4;              // mid-combo it flows straight into the next one
        return out;
      }
      if (B.phase === 'size') {      // sizing him up: a rhythm dribble, his eyes on the defender
        B.sizeT -= dt;
        // (a rhythm he can feel: the ball and his shoulders rock, never far enough to be a fake)
        var sw = Math.sin(B.t * (3.2 + 1.2 * P.tempo)) * (0.14 + 0.08 * P.amp), sy = Math.sin(B.t * (1.9 + 0.8 * P.tempo) + 1) * 0.07;
        B.x += (s * 0.2 + sw - B.x) * Math.min(1, dt * 7); B.y += (0.04 + sy - B.y) * Math.min(1, dt * 7);
        out.x = B.x; out.y = B.y;
        if (B.sizeT <= 0 || V.hot || (V.d && (V.d.lunge || V.d.off > 0.4))) { B.phase = 'read'; B.wait = 0; }
        return out;
      }
      if (B.wait > 0) { B.wait -= dt; if (!(V.d && (V.d.lunge || V.d.off > 0.5))) return out; B.wait = 0; }   // a gift he sees at once
      var pick = B.decide(V), k = tempo(), nx = nextTok();
      // where that leaves his combo: the step he planned moves it on; going early because the door opened drops it
      var tok = pick[0] === 'move' ? pick[2] : pick[0] === 'hop' ? (Math.abs(pick[2][0]) > 0.6 ? 'side' : 'step') : pick[0] === 'shoot' ? (nx === 'mid' ? 'mid' : 'shot') : pick[0];
      if (nx && tok === nx) B.pi++; else if (pick[0] === 'go' && B.plan) B.plan = null;
      if (pick[0] === 'go') {
        B.went = true; B.phase = 'gone'; B.moves.push('go');
        // the exit: mostly at the rim, bent toward the open side
        var gx = pick[2] * (0.5 + 0.25 * R()), gy = 0.86;
        push([[gx * 1.35, gy * 1.35, 10 * k, 0.4]]);
        // what the drive is for: to finish (rim, or his mid-range spot), or a probe that comes back out into the next
        // part of the combo: pulled up into his handle ('stop') or snatched back ('snatch', maybe straight into the jumper)
        var mode = 'full', then = null, end = null, af = nextTok();
        if (B.drives < P.maxDrives - 1 || (af === 'snatch' && B.drives < P.maxDrives)) {
          if (af === 'snatch') { mode = 'snatch'; B.pi++; var a2 = nextTok(); if (a2 === 'mid' || a2 === 'shot') { then = a2; B.pi++; } }
          else if (af && (GEST[af] || af === 'step' || af === 'side')) mode = 'stop';
        }
        if (af === 'mid' && mode === 'full') { end = 'mid'; B.pi++; }
        B.drives++;
        out.act = { type: 'go', side: pick[2], end: end || (R() < P.midW * (0.55 + 0.6 * P.pullMid) ? 'mid' : 'rim'), mode: mode, then: then };
        return out;
      }
      if (pick[0] === 'shoot') { B.moves.push('shot'); out.act = { type: 'shoot' }; out.down = false; return out; }
      if (pick[0] === 'hop') { B.moves.push(tok); out.act = { type: 'hop', dir: pick[2] }; out.down = false; B.phase = 'gone'; return out; }
      if (pick[0] === 'pump') { B.moves.push('pump'); B.pumps = (B.pumps || 0) + 1; out.act = { type: 'pump' }; out.down = false; return out; }
      if (pick[0] === 'reset') { out.act = { type: 'reset', n: B.n }; out.down = false; return out; }
      // a move
      var mvId = pick[2]; B.last = mvId; B.moves.push(mvId); B.used[mvId] = 1;
      if (mvId !== 'rock') { B.n++; B.pending = true; } else B.n += 0.34;
      push(GEST[mvId](s, P, k, B.x));
      return out;
    };
    return B;
  }

  var DribbleAI = { STYLES: STYLES, style: style, profile: profile, create: create, GEST: GEST, FIT: FIT };
  HR.DribbleAI = DribbleAI;
  if (typeof module !== 'undefined' && module.exports) module.exports = DribbleAI;
})();
