// Hardwood Rise — HR.Beats (v87): what Laz plays you in the studio, played for real (he makes every beat and
// every mix; the player only hears them). Every beat is a small recipe
// ({ s: style, sd: seed, bpm, root }) that this file turns into drums, bass, chords and a melody on Web Audio, so a song
// costs a save a few bytes, sounds the same every time you play it, and needs no files and no internet.
//   make(seed, style)            a recipe          STYLES   what each kind of beat is
//   play(spec, o) -> { stop }    o: { vox: { fl (flow), sd, hi }, mix: 'vox' | 'drums' | 'tape', bars, only: 'drums', onEnd }
//   stop() / playing() / pos()   one thing plays at a time; the menu music steps aside while it does
//   render(spec, o, secs)        the same thing into a buffer (tests)
// The voice is a buzz through three vowel filters: the game's letter-blip voices, singing.
(function () {
  'use strict';
  var HR = window.HR = window.HR || {}, H = null, cur = null;
  function rng(s) { var a = s >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  var MIN = [0, 2, 3, 5, 7, 8, 10], MAJ = [0, 2, 4, 5, 7, 9, 11], DOR = [0, 2, 3, 5, 7, 9, 10];
  // sw: how far the off sixteenths lag. prog: the chords, a bar each, as steps of the scale
  var STYLES = {
    trap: { n: 'Trap', d: 'Heavy 808, fast hats, a bell that won\'t leave you alone', bpm: [136, 146], sc: MIN, prog: [[0, 0, 5, 4], [0, 3, 5, 4], [0, 5, 3, 3]], sw: 0, c: '#8e4bc7' },
    soul: { n: 'Soul flip', d: 'An old organ chopped up, dusty drums', bpm: [84, 92], sc: DOR, prog: [[0, 3, 6, 2], [3, 4, 0, 0], [0, 4, 3, 6]], sw: 0.16, c: '#e8902a' },
    drill: { n: 'Drill', d: 'Sliding bass, a snare that shows up late, trouble', bpm: [140, 146], sc: MIN, prog: [[0, 0, 5, 5], [0, 5, 0, 4]], sw: 0, c: '#5a7a9a' },
    slow: { n: 'Slow jam', d: 'Electric piano, a lot of space, 1 AM', bpm: [66, 74], sc: MAJ, prog: [[3, 2, 1, 4], [0, 5, 3, 4], [3, 4, 2, 5]], sw: 0.1, c: '#d8508a' },
    bounce: { n: 'Bounce', d: 'Hand claps and a bassline with a smile on it', bpm: [98, 106], sc: DOR, prog: [[0, 0, 3, 4], [0, 3, 0, 4]], sw: 0.08, c: '#2ec4b6' },
    dembow: { n: 'Dembow', d: 'Beach drums. You will not sit still', bpm: [92, 98], sc: MIN, prog: [[0, 5, 2, 6], [5, 6, 0, 0]], sw: 0, c: '#3aa86a' },
    house: { n: 'House', d: 'Four on the floor, piano stabs, the lights come up', bpm: [120, 126], sc: MIN, prog: [[0, 5, 2, 6], [0, 2, 5, 4]], sw: 0.04, c: '#3a8ae8' }
  };
  var KEYS = Object.keys(STYLES);
  function make(seed, style) {
    var r = rng(seed), s = STYLES[style] ? style : pick(r, KEYS), S = STYLES[s];
    return { s: s, sd: seed >>> 0, bpm: Math.round(S.bpm[0] + r() * (S.bpm[1] - S.bpm[0])), root: 33 + Math.floor(r() * 9) };   // A1 .. F2
  }

  // ------------------------------------------------------------------ the arrangement: what plays on each of 16 steps
  var ARR = {};
  function arr(spec) {
    var key = spec.s + ':' + spec.sd; if (ARR[key]) return ARR[key];
    var S = STYLES[spec.s] || STYLES.trap, r = rng(spec.sd ^ 0x51ed), a = { prog: pick(r, S.prog), k: [], s: [], h: [], mel: [], b: [] }, i, b;
    var K = { trap: [[0, 6, 10], [0, 3, 10], [0, 7, 11]], soul: [[0, 7, 10], [0, 5, 10], [0, 2, 9]], drill: [[0, 7, 12], [0, 3, 11]], slow: [[0, 10], [0, 7, 10]], bounce: [[0, 3, 6, 10], [0, 4, 7, 10]], dembow: [[0, 4, 8, 12]], house: [[0, 4, 8, 12]] }[spec.s];
    var N = { trap: [8], soul: [4, 12], drill: [6, 14], slow: [4, 12], bounce: [4, 12], dembow: [3, 6, 11, 14], house: [4, 12] }[spec.s];
    a.k = [pick(r, K), pick(r, K)]; a.s = N;
    for (b = 0; b < 2; b++) {
      var h = []; for (i = 0; i < 16; i++) {
        if (spec.s === 'house') { if (i % 4 === 2) h.push([i, 1, 1]); else if (r() < 0.35) h.push([i, 0.35, 1]); }
        else if (spec.s === 'drill') { if (i % 3 === 0 || i === 14) h.push([i, 0.8, 1]); }
        else if (spec.s === 'slow') { if (i % 4 === 0 || i % 4 === 2) h.push([i, i % 4 ? 0.4 : 0.6, 1]); }
        else if (i % 2 === 0) h.push([i, i % 4 ? 0.6 : 0.9, spec.s === 'trap' && r() < 0.2 ? pick(r, [2, 3, 4]) : 1]);
        else if (r() < 0.12) h.push([i, 0.35, 1]);
      } a.h.push(h);
    }
    // the tune: a two-bar idea on the safe notes of the scale, said again with a different ending
    var PENT = S.sc === MAJ ? [0, 1, 2, 4, 5] : [0, 2, 3, 4, 6], idea = [], at = 0, p = Math.floor(r() * 3) + 2, dense = { trap: 0.55, soul: 0.4, drill: 0.45, slow: 0.32, bounce: 0.5, dembow: 0.5, house: 0.4 }[spec.s];
    for (i = 0; i < 32; i += 2) { if (i % 8 === 0 ? r() < 0.8 : r() < dense) { p = Math.max(0, Math.min(8, p + pick(r, [-2, -1, -1, 0, 1, 1, 2]))); idea.push([i, PENT[p % 5] + 7 * Math.floor(p / 5)]); } } void at;
    if (!idea.length) idea.push([0, 0], [6, 2], [12, 4]);
    var idea2 = idea.map(function (n) { return n[0] >= 22 ? [n[0], PENT[Math.max(0, Math.floor(r() * 4))]] : n; });
    a.mel = [idea, idea2];
    a.b = pick(r, spec.s === 'house' ? [[2, 6, 10, 14]] : spec.s === 'bounce' ? [[0, 3, 6, 8, 11, 14], [0, 3, 7, 10, 14]] : spec.s === 'dembow' ? [[0, 6, 8, 14], [0, 3, 8, 11]] : spec.s === 'slow' ? [[0, 10], [0, 7, 10]] : spec.s === 'soul' ? [[0, 7, 10], [0, 3, 10, 14]] : [[0, 6], [0, 10], [0, 7, 11]]);
    a.slide = r() < 0.6;
    return ARR[key] = a;
  }
  // the words' rhythm: which steps of two bars a flow lands on, and how long each one is held
  var FLOWS = {
    pocket: { n: 'In the pocket', d: 'Sit behind the beat. No hurry', p: [0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 27], len: 0.8 },
    double: { n: 'Double time', d: 'Twice the words, half the air', p: [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18, 20, 21, 22, 24, 25, 26, 28], len: 0.55 },
    sing: { n: 'Sing it', d: 'Hold the notes. Mean them', p: [0, 6, 8, 14, 16, 22, 26], len: 2.6 },
    talk: { n: 'Talk it', d: 'Like you\'re telling one person', p: [2, 4, 5, 7, 12, 14, 18, 20, 21, 23, 28], len: 0.7 }
  };

  // ------------------------------------------------------------------ the instruments
  function kit(ctx, bus) {
    var nb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1), ctx.sampleRate), d = nb.getChannelData(0), r = rng(7), curve = new Float32Array(256), i;
    for (i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    for (i = 0; i < 256; i++) { var x = i / 128 - 1; curve[i] = Math.tanh(x * 2.2) * 0.8; }
    var o = {}, D = bus.drums, M = bus.music, V = bus.vox;
    function env(g, t, a, v, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
    function osc(type, f, t, dur, out) { var s = ctx.createOscillator(); s.type = type; s.frequency.setValueAtTime(f, t); s.connect(out); s.start(t); s.stop(t + dur + 0.05); return s; }
    function noise(t, dur, out) { var s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.connect(out); s.start(t, (t * 3.7) % 0.8); s.stop(t + dur + 0.02); return s; }
    function filt(type, f, q, out) { var b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; b.connect(out); return b; }
    function gain(out) { var g = ctx.createGain(); g.gain.value = 0.0001; g.connect(out); return g; }
    o.kick = function (t, v) { var g = gain(D), s; env(g, t, 0.002, 0.9 * v, 0.26); s = osc('sine', 150, t, 0.3, g); s.frequency.exponentialRampToValueAtTime(46, t + 0.09); };
    o.snare = function (t, v, clap) {
      var g = gain(D), f = filt('bandpass', clap ? 1500 : 2100, 0.8, g); env(g, t, 0.001, 0.6 * v, clap ? 0.16 : 0.13); noise(t, 0.2, f);
      if (clap) { var g2 = gain(D), f2 = filt('bandpass', 1400, 1, g2); env(g2, t - 0.012 > 0 ? t - 0.012 : t, 0.001, 0.35 * v, 0.02); noise(Math.max(0, t - 0.012), 0.04, f2); }
      else { var g3 = gain(D); env(g3, t, 0.001, 0.3 * v, 0.09); osc('triangle', 190, t, 0.12, g3); }
    };
    o.rim = function (t, v) { var g = gain(D); env(g, t, 0.001, 0.32 * v, 0.045); osc('triangle', 820, t, 0.07, g); };
    o.hat = function (t, v, open) { var g = gain(D), f = filt('highpass', 7600, 0.7, g); env(g, t, 0.001, 0.2 * v, open ? 0.16 : 0.035); noise(t, open ? 0.2 : 0.06, f); };
    o.bass = function (t, m, dur, v, slideTo, hard) {
      var g = gain(M), w = ctx.createWaveShaper(); w.curve = curve; w.connect(g); env(g, t, 0.006, 0.55 * v, Math.max(0.12, dur));
      var s = osc('sine', hz(m), t, dur + 0.1, w); if (slideTo != null) { s.frequency.setValueAtTime(hz(m), t + dur * 0.55); s.frequency.exponentialRampToValueAtTime(hz(slideTo), t + dur * 0.8); }
      if (hard) { var g2 = gain(M), f = filt('lowpass', 420, 1, g2); env(g2, t, 0.004, 0.16 * v, Math.max(0.1, dur * 0.7)); osc('sawtooth', hz(m), t, dur, f); }
    };
    o.ep = function (t, m, dur, v) {   // an electric piano: a sine with another one ringing inside it
      var g = gain(M); env(g, t, 0.006, 0.17 * v, dur); var c = osc('sine', hz(m), t, dur, g), mg = ctx.createGain(); mg.gain.setValueAtTime(hz(m) * 1.4, t); mg.gain.exponentialRampToValueAtTime(1, t + Math.min(0.5, dur)); mg.connect(c.frequency); osc('sine', hz(m) * 2, t, dur, mg);
    };
    o.organ = function (t, m, dur, v) { var g = gain(M), f = filt('lowpass', 1500, 0.6, g); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.075 * v, t + 0.02); g.gain.setValueAtTime(0.075 * v, t + Math.max(0.03, dur - 0.04)); g.gain.linearRampToValueAtTime(0.0001, t + dur); [1, 2, 3].forEach(function (k, i2) { var gg = ctx.createGain(); gg.gain.value = [1, 0.6, 0.3][i2]; gg.connect(f); osc(i2 ? 'sine' : 'triangle', hz(m) * k, t, dur, gg); }); };
    o.bell = function (t, m, v) { var g = gain(M); env(g, t, 0.002, 0.19 * v, 0.7); var c = osc('sine', hz(m), t, 0.8, g), mg = ctx.createGain(); mg.gain.setValueAtTime(hz(m) * 2.2, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.35); mg.connect(c.frequency); osc('sine', hz(m) * 3.01, t, 0.8, mg); };
    o.pluck = function (t, m, v) { var g = gain(M), f = filt('lowpass', 2400, 2, g); f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.25); env(g, t, 0.003, 0.16 * v, 0.3); osc('sawtooth', hz(m), t, 0.35, f); };
    o.pad = function (t, m, dur, v) { var g = gain(M), f = filt('lowpass', 900, 0.5, g); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.055 * v, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur); osc('sawtooth', hz(m) * 1.004, t, dur, f); osc('sawtooth', hz(m) * 0.996, t, dur, f); };
    o.dust = function (t, dur) { var g = gain(M), f = filt('highpass', 3000, 0.5, g); g.gain.setValueAtTime(0.006, t); g.gain.setValueAtTime(0.006, t + dur); noise(t, dur, f); };
    var VOW = [[730, 1090, 2440], [530, 1840, 2480], [390, 1990, 2550], [570, 840, 2410], [440, 1020, 2240]];   // ah eh ih oh uh
    o.voice = function (t, m, dur, v, vw, hi) {
      var g = gain(V), W = VOW[vw % 5], W2 = VOW[(vw + 1) % 5], k = hi ? 1.17 : 1, sm = ctx.createGain(); sm.gain.value = 1;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5 * v, t + 0.015); g.gain.setValueAtTime(0.5 * v, t + Math.max(0.03, dur * 0.65)); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      W.forEach(function (F, i2) { var b = filt('bandpass', F * k, [6, 9, 10][i2], g), q = ctx.createGain(); q.gain.value = [1, 0.55, 0.22][i2]; sm.connect(q); q.connect(b); if (dur > 0.3) b.frequency.linearRampToValueAtTime(W2[i2] * k, t + dur * 0.8); });
      var s = osc('sawtooth', hz(m) * 0.97, t, dur, sm); s.frequency.linearRampToValueAtTime(hz(m), t + 0.04);
      if (dur > 0.35) { var lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(hz(m) * 0.012, t + dur * 0.6); lf.connect(lg); lg.connect(s.frequency); lf.start(t); lf.stop(t + dur + 0.05); }
      var ng = gain(V), nf = filt('highpass', 4200, 0.6, ng); env(ng, t, 0.002, 0.05 * v, 0.03); noise(t, 0.04, nf);   // the consonant
    };
    return o;
  }
  function busOf(ctx, out, o) {
    var b = {}, mix = o.mix, lp = null, c = ctx.createDynamicsCompressor(), m = ctx.createGain();
    c.threshold.value = -14; c.ratio.value = 4; c.attack.value = 0.004; c.release.value = 0.16; m.gain.value = 0.5; c.connect(m);
    if (mix === 'tape') { lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; m.connect(lp); lp.connect(out); } else m.connect(out);
    ['drums', 'music', 'vox'].forEach(function (k) { b[k] = ctx.createGain(); b[k].connect(c); });
    b.drums.gain.value = mix === 'drums' ? 1.15 : mix === 'vox' ? 0.72 : 0.9; b.music.gain.value = mix === 'vox' ? 0.72 : 0.9; b.vox.gain.value = mix === 'vox' ? 2.7 : mix === 'drums' ? 1.6 : 2.1;
    if (o.solo) ['drums', 'music', 'vox'].forEach(function (k) { if (k !== o.solo) b[k].gain.value = 0; });
    // the voice gets a little room
    var dl = ctx.createDelay(0.6), fb = ctx.createGain(); dl.delayTime.value = 0.21; fb.gain.value = 0.2; b.vox.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(c);
    b.master = m; return b;
  }
  function note(S, spec, deg, oct) { var n = S.sc.length, d = deg % n; if (d < 0) d += n; return spec.root + 12 * oct + S.sc[d] + 12 * Math.floor(deg / n); }

  // one bar of the song, starting at time t
  function bar(K, spec, o, i, t) {
    var S = STYLES[spec.s] || STYLES.trap, a = arr(spec), st = 60 / spec.bpm / 4, s = spec.s, ch = a.prog[i % 4], v = o.vox, only = o.only, at = function (k) { return t + k * st + (k % 2 ? S.sw * st : 0); }, len = 16 * st, intro = o.intro && i < 1, j;
    if (!intro) {
      a.k[i % 2].forEach(function (k) { K.kick(at(k), s === 'slow' ? 0.65 : 1); });
      a.s.forEach(function (k) { if (s === 'slow') K.rim(at(k), 1.2); else if (s === 'dembow') { K.snare(at(k), k === 3 || k === 11 ? 0.6 : 0.8); } else K.snare(at(k), 1, s === 'trap' || s === 'bounce' || s === 'house'); });
    }
    a.h[i % 2].forEach(function (h) { for (j = 0; j < h[2]; j++) K.hat(at(h[0]) + j * st * (h[2] === 3 ? 2 / 3 : 2 / h[2]), h[1], s === 'house' && h[0] % 4 === 2); });
    if (only === 'drums') return len;
    // the bass
    a.b.forEach(function (k, n) { var nx = a.b[n + 1] || 16, m = note(S, spec, ch, 0) + (m < 30 ? 12 : 0), d = (nx - k) * st; if (m < 31) m += 12; K.bass(at(k), m, Math.min(d, s === 'trap' || s === 'drill' ? 0.9 : 0.42), intro ? 0.5 : 1, (s === 'drill' || s === 'trap') && a.slide && n === a.b.length - 1 && i % 2 ? m + (s === 'drill' ? 12 : 7) : null, s === 'bounce' || s === 'house' || s === 'dembow'); });
    // the chords
    var tri = [ch, ch + 2, ch + 4], sev = s === 'slow' || s === 'soul' ? tri.concat(ch + 6) : tri;
    sev.forEach(function (d) {
      var m = note(S, spec, d, 2); while (m > 72) m -= 12;
      if (s === 'slow') { K.ep(at(0), m, len * 0.6, 0.9); K.ep(at(10), m, len * 0.3, 0.6); } else if (s === 'soul') { [0, 6, 10].forEach(function (k, z) { K.organ(at(k), m, st * [5, 3, 5][z], 1); }); }
      else if (s === 'house') { [0, 3, 6, 11, 14].forEach(function (k) { K.pluck(at(k), m, 0.55); }); } else if (s === 'bounce') { [2, 6, 10, 14].forEach(function (k) { K.organ(at(k), m, st * 1.2, 1); }); }
      else if (s === 'dembow') { [0, 8].forEach(function (k) { K.pluck(at(k), m, 0.6); }); K.pad(t, m, len, 0.7); } else K.pad(t, m, len, 1);
    });
    if (s === 'soul' || o.mix === 'tape') K.dust(t, len);
    // the tune. It drops back when somebody's rapping over it
    var sec = a.mel[Math.floor(i / 2) % 2], base = (i % 2) * 16, duck = v ? 0.5 : 1;
    sec.forEach(function (n) { if (n[0] < base || n[0] >= base + 16) return; var m = note(S, spec, n[1], 3); while (m > 84) m -= 12; var T0 = at(n[0] - base); if (s === 'trap' || s === 'drill') K.bell(T0, m, duck); else if (s === 'slow' || s === 'soul') K.ep(T0, m, 0.5, 0.75 * duck); else K.pluck(T0, m, 0.8 * duck); });
    // the words
    if (v && !intro) {
      var F = FLOWS[v.fl] || FLOWS.pocket, rr = rng((v.sd || 1) * 31 + (i % 8) * 977), mid = v.hi ? 57 : 45, lo = note(S, spec, 0, 0); while (lo < mid - 4) lo += 12;
      F.p.forEach(function (k) {
        if (k < base || k >= base + 16) return; if (v.fl !== 'sing' && rr() < 0.08) return;
        var m = lo, dur = F.len * st * 1.6; if (v.fl === 'sing') { var tn = [0, 2, 4, 4, 2, 6, 5][Math.floor(rr() * 7)]; m = note(S, spec, ch + tn, 1); while (m > mid + 14) m -= 12; while (m < mid - 2) m += 12; }
        else m = lo + [0, 0, 0, 3, -2, 5][Math.floor(rr() * 6)] + (k % 8 === 0 ? 2 : 0);
        K.voice(at(k - base), m, dur, v.fl === 'talk' ? 0.8 : 1, Math.floor(rr() * 5), v.hi);
      });
    }
    return len;
  }

  // ------------------------------------------------------------------ playing it
  function ac() { return H && H.ctx ? H.ctx() : null; }
  function play(spec, o) {
    o = o || {}; stop(true);
    var me = cur = { spec: spec, o: o, on: true, t0: performance.now(), n: 0, bars: o.bars || 0 }, ctx = ac(), barS = 60 / spec.bpm * 4;
    me.len = me.bars * barS; if (H && H.hush) H.hush(true);
    if (ctx && !(H.muted && H.muted())) {
      try { if (ctx.state === 'suspended') ctx.resume(); } catch (e) { /* later */ }
      try {
        me.bus = busOf(ctx, ctx.destination, o); var K = kit(ctx, me.bus), next = ctx.currentTime + 0.06; me.at = next;
        var pump = function () { if (!me.on) return; if (H.muted && H.muted()) { me.bus.master.gain.value = 0; } while (next < ctx.currentTime + 0.5 && (!me.bars || me.n < me.bars)) { if (next < ctx.currentTime) next = ctx.currentTime + 0.03; next += bar(K, spec, o, me.n++, next); } };
        pump(); me.iv = setInterval(pump, 120);
      } catch (e) { if (window.console) console.warn('beats', e); }
    }
    if (me.bars) me.to = setTimeout(function () { if (cur === me) { stop(); if (o.onEnd) o.onEnd(); } }, me.len * 1000 + 350);
    return { stop: function () { if (cur === me) stop(); } };
  }
  function stop(keep) {
    var me = cur; if (!me) return; cur = null; me.on = false; clearInterval(me.iv); clearTimeout(me.to);
    if (me.bus) { try { var ctx = ac(), g = me.bus.master.gain; g.cancelScheduledValues(ctx.currentTime); g.setValueAtTime(g.value, ctx.currentTime); g.linearRampToValueAtTime(0, ctx.currentTime + 0.12); setTimeout(function () { try { me.bus.master.disconnect(); } catch (e) { /* gone */ } }, 200); } catch (e) { /* gone */ } }
    if (me.o.onStop) me.o.onStop();
    if (!keep && H && H.hush) H.hush(false);
  }
  // where the song is, in beats (the studio's meters and heads move on it, sound or no sound)
  function pos() { return cur ? (performance.now() - cur.t0) / 1000 * cur.spec.bpm / 60 : 0; }
  function render(spec, o, secs) {
    var C = window.OfflineAudioContext || window.webkitOfflineAudioContext, ctx = new C(1, Math.floor(44100 * secs), 44100), K = kit(ctx, busOf(ctx, ctx.destination, o || {})), t = 0.05, i = 0;
    while (t < secs) t += bar(K, spec, o || {}, i++, t);
    return ctx.startRendering();
  }
  HR.Beats = { init: function (h) { H = h; }, STYLES: STYLES, FLOWS: FLOWS, make: make, play: play, stop: stop, pos: pos, render: render, playing: function () { return cur ? cur.o.id || true : null; } };
})();
