// Hardwood Rise — HR.Tutorial (contract v18, Shine): the college championship flashback. Normal origin only.
// The interview ends in white, mid-sentence, on "I remember it like it was yesterday". The white lifts on that night:
// the last three minutes of the title game, down six, the building shaking. You catch it at the top of the key and the
// game teaches you its three inputs while you play the moment: lean your man the wrong way, cross him over, shoot.
// The ball hangs at the top of its flight, "And the rest was history.", and the white takes the screen again.
//
// Nothing here is a second copy of the game. It stages a real HR.Match (same engine, same dribble circle, same SHOOT
// button, same HUD, through HR.UI.tut) and directs it: where everybody stands, when the pass comes, when time slows
// down, and what the man guarding you does with what you show him. All of that is done on this one match object
// (methods replaced on the instance), so match.js is untouched and career games are not affected.
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var HX = 12.4;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  function ease(t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function sstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  // ------------------------------------------------------------------ the two schools
  // The commissioner reads one of these names on draft night; the other one is who you played for the title.
  var SCHOOLS = {
    'Kessler State University': { short: 'Kessler State', abbr: 'KSU', primary: '#c8102e', secondary: '#f4f1ff', rival: 'Northgate University', emblem: 2 },
    'Northgate University': { short: 'Northgate', abbr: 'NGU', primary: '#1f3fb8', secondary: '#ffd23f', rival: 'Kessler State University', emblem: 5 },
    'Briar Ridge University': { short: 'Briar Ridge', abbr: 'BRU', primary: '#1e7a46', secondary: '#f4f1ff', rival: 'Calloway State University', emblem: 1 },
    'Calloway State University': { short: 'Calloway State', abbr: 'CSU', primary: '#5b2a9d', secondary: '#ffd23f', rival: 'Briar Ridge University', emblem: 6 },
    'St. Ambrose University': { short: 'St. Ambrose', abbr: 'SAU', primary: '#12306e', secondary: '#d8b24a', rival: 'Westmoor University', emblem: 4 },
    'Westmoor University': { short: 'Westmoor', abbr: 'WMU', primary: '#e06a12', secondary: '#f4f1ff', rival: 'St. Ambrose University', emblem: 0 },
    'Halvorsen Tech': { short: 'Halvorsen Tech', abbr: 'HVT', primary: '#b08a12', secondary: '#f4f1ff', rival: 'Del Mar State University', emblem: 7 },
    'Del Mar State University': { short: 'Del Mar State', abbr: 'DMS', primary: '#0e8c8c', secondary: '#f4f1ff', rival: 'Halvorsen Tech', emblem: 3 },
    'Ashby College': { short: 'Ashby', abbr: 'ASH', primary: '#7a1f2b', secondary: '#e8d9a0', rival: 'Northgate University', emblem: 1 },
    'Redwater University': { short: 'Redwater', abbr: 'RWU', primary: '#d4213d', secondary: '#f4f1ff', rival: 'St. Ambrose University', emblem: 6 }
  };
  function school(name) {
    var s = SCHOOLS[name];
    if (s) return Object.assign({ name: name }, s);
    var words = String(name || 'State University').replace(/[^A-Za-z .]/g, '').split(/\s+/).filter(Boolean);
    var sh = words.filter(function (w) { return !/^(University|College|of|the)$/i.test(w); }).join(' ') || 'State';
    var ab = (words.map(function (w) { return w[0]; }).join('').toUpperCase() + 'UUU').slice(0, 3);
    return { name: name || 'State University', short: sh, abbr: ab, primary: '#c8102e', secondary: '#f4f1ff', rival: 'Northgate University', emblem: 2 };
  }
  function asTeam(S) { return { id: 'col-' + S.abbr, abbr: S.abbr, city: S.short, name: '', primary: S.primary, secondary: S.secondary, emblem: S.emblem }; }

  // ------------------------------------------------------------------ the ten players
  var KEYS = ['layup', 'dunk', 'inside', 'mid', 'three', 'ft', 'dribble', 'pass', 'reb', 'perD', 'intD', 'steal', 'block'];
  function attrs(base, o) { var a = {}; KEYS.forEach(function (k) { a[k] = base; }); Object.keys(o || {}).forEach(function (k) { a[k] = o[k]; }); return a; }
  var POS = ['PG', 'SG', 'SF', 'PF', 'C'];
  var MATES = [['Brooks', 3], ['Tanaka', 21], ['Whitfield', 32], ['Okonjo', 44]], THEM = [['Castellano', 1], ['Doyle', 5], ['Abara', 14], ['Lindqvist', 30], ['Rooks', 52]];
  function rosters(c) {
    var myPos = POS.indexOf(c.position) >= 0 ? c.position : 'SG', rest = POS.filter(function (p) { return p !== myPos; });
    // you as you were that night: the best player on the floor (this is a memory; none of it is your rookie's ratings)
    var me = { id: 'me', isMe: true, name: c.name, last: c.name, pos: myPos, number: c.number, look: c.look,
      attrs: attrs(70, { dribble: 92, mid: 88, three: 82, ft: 84, layup: 82, dunk: 70, pass: 78, perD: 72 }), traits: { composure: 80 } };
    var us = [me].concat(rest.map(function (p, i) { return { id: 'u' + i, name: MATES[i][0], last: MATES[i][0], pos: p, number: MATES[i][1], attrs: attrs(68, { three: p === 'C' || p === 'PF' ? 52 : 74, dribble: p === 'PG' || p === 'SG' ? 76 : 58 }) }; }));
    var them = POS.map(function (p, i) { return { id: 't' + i, name: THEM[i][0], last: THEM[i][0], pos: p, number: THEM[i][1], attrs: attrs(70, { perD: 66, steal: 55 }) }; });
    return { us: us, them: them };
  }

  // ------------------------------------------------------------------ the crowd you can hear (synthesised: no recordings)
  // A college crowd is not a pro crowd: it is closer, younger and never sits down. A roar that never stops, the student
  // section clapping a chant in time, a pep band's drums and brass behind them. All of it is made here from noise and
  // oscillators on the game's own AudioContext.
  // v23 (Shine: "the cheering sounds more like static"): the roar is now made of voices. music/crowd_bed.mp3 is a 10 s
  // loop of a full gym (hundreds of synthetic voices, claps, the room) and music/crowd_cheer.mp3 the building going up.
  // v46: both are now ElevenLabs Sound Effects takes (music-src/elevenlabs-v2/); the old synth ones were from music-src/crowd.py. Until they are decoded (or if they never are) the old noise roar plays.
  var CROWD_SRC = { bed: 'music/crowd_bed.mp3?v=2', cheer: 'music/crowd_cheer.mp3?v=2' }, CROWD_BUF = {}, crowdLoad = null;
  function loadCrowd(ctx) {
    if (crowdLoad || !ctx || !window.fetch) return crowdLoad || Promise.resolve(false);
    crowdLoad = Promise.all(Object.keys(CROWD_SRC).map(function (k) {
      return fetch(CROWD_SRC[k]).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(function (ab) { return new Promise(function (res, rej) { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); }); })
        .then(function (b) { CROWD_BUF[k] = b; return true; }).catch(function (e) { console.warn('crowd', k, e && e.message || e); return false; });
    }));
    return crowdLoad;
  }
  var VOICE_GAIN = 0.85, NOISE_LEFT = 0.16, CHEER_GAIN = 1.0;
  function Crowd(Snd) {
    var ctx = Snd && Snd.ctx, A = { ok: false };
    if (!ctx || Snd.muted) { A.set = A.swell = A.stop = A.tick = A.thump = function () {}; return A; }
    try {
      var out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = 0.3; lp.connect(out);
      var nzb = ctx.createGain(); nzb.gain.value = 1; nzb.connect(lp); A.nzb = nzb;   // the noise roar (only a little air once the voices are in)
      // 3 s of noise, looped: the bed of the roar
      var len = Math.floor(ctx.sampleRate * 3), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), b0 = 0, b1 = 0, b2 = 0, i;
      for (i = 0; i < len; i++) { var w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
      var mk = function (type, f, q, g0) {
        var s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4;
        var bp = ctx.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q;
        var g = ctx.createGain(); g.gain.value = g0; s.connect(bp); bp.connect(g); g.connect(nzb); s.start(0, Math.random() * 2.5); return { g: g, bp: bp, s: s };
      };
      A.low = mk('bandpass', 420, 0.7, 0.5); A.mid = mk('bandpass', 1150, 0.9, 0.32); A.hi = mk('bandpass', 2700, 1.1, 0.12); A.air = mk('highpass', 5200, 0.5, 0.03);
      // the roar breathes: two slow LFOs on the mid band
      [0.23, 0.61].forEach(function (f, k) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = k ? 0.07 : 0.1; o.connect(g); g.connect(A.mid.g.gain); o.start(); (A.lfo = A.lfo || []).push(o); });
      // the voices: a looped full gym. They fade in as soon as the recording is decoded and the noise steps back.
      var voices = function () {
        if (!A.ok || A.vs || !CROWD_BUF.bed) return;
        var vs = ctx.createBufferSource(), vg = ctx.createGain(); vs.buffer = CROWD_BUF.bed; vs.loop = true; vg.gain.value = 0;
        vs.connect(vg); vg.connect(lp); vs.start(0, Math.random() * 9); A.vs = vs; A.vg = vg;
        var t = ctx.currentTime; vg.gain.setTargetAtTime(VOICE_GAIN, t, 0.15); nzb.gain.setTargetAtTime(NOISE_LEFT, t, 0.15);
      };
      if (CROWD_BUF.bed) voices(); else loadCrowd(ctx).then(voices);
      A.out = out; A.lp = lp; A.ok = true; A.lvl = 0; A.beatOn = true; A.next = ctx.currentTime + 0.4; A.step = 0; A.rate = 1;
    } catch (e) { A.ok = false; }
    var burst = function (t, dur, f, q, vol, to) {      // a shaped puff of noise: a clap, a drum, a shout
      var s = ctx.createBufferSource(); s.buffer = buf; var bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(bp); bp.connect(g); g.connect(to || lp); s.start(t, Math.random() * 2.5, dur + 0.05);
    };
    var shout = function (t, dur, vol, from) {   // a slice of the cheer recording: a crowd of voices at once
      var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = CROWD_BUF.cheer;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(g); g.connect(lp); s.start(t, from || 0.05, dur + 0.05);
    };
    var tone = function (t, f, dur, type, vol, slide) {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(lp); o.start(t); o.stop(t + dur + 0.03);
    };
    // the student section and the band, one bar at a time (8 eighth-notes at 123 bpm):
    //   claps  x . x . x x x .   (clap, clap, clap-clap-clap)        drums  bass on 1 and 5, snare on 3 and 7
    //   brass  a short three-chord stab every fourth bar
    var CLAP = [1, 0, 1, 0, 1, 1, 1, 0], BRASS = [[196, 247, 294], [220, 277, 330], [262, 330, 392]];
    A.tick = function () {
      if (!A.ok || !A.beatOn) return;
      var e8 = 60 / 123 / 2;
      while (A.next < ctx.currentTime + 0.25) {
        var t = A.next, k = A.step % 8, bar = Math.floor(A.step / 8), v = A.lvl * A.chant;
        if (v > 0.02) {
          if (CLAP[k]) for (var j = 0; j < 5; j++) burst(t + Math.random() * 0.03, 0.07, 1500 + Math.random() * 900, 1.4, 0.11 * v);
          if (k === 0 || k === 4) { tone(t, 92, 0.2, 'sine', 0.2 * v, -45); burst(t, 0.08, 180, 0.8, 0.12 * v); }
          if (k === 2 || k === 6) burst(t, 0.12, 2300, 0.7, 0.09 * v);
          if (k === 7 && bar % 2 === 1) for (var r = 0; r < 3; r++) burst(t + r * e8 / 3, 0.05, 2300, 0.8, 0.06 * v);
          if (bar % 4 === 3 && (k === 0 || k === 3 || k === 6)) BRASS[k / 3].forEach(function (f) { tone(t, f, 0.22, 'sawtooth', 0.02 * v); tone(t, f * 2, 0.2, 'square', 0.006 * v); });
          if (k === 6 && bar % 2 === 0) {   // the whole section: "HEY!"
            if (CROWD_BUF.cheer) shout(t, 0.34, 0.55 * v); else { burst(t, 0.3, 700, 2.2, 0.16 * v); burst(t, 0.3, 1150, 2.5, 0.1 * v); }
          }
        }
        A.next += e8 / A.rate; A.step++;
      }
    };
    A.chant = 1;
    // level 0..1 (how loud the building is), muffle 0..1 (0 open, 1 under water: slow motion / the held breath)
    A.set = function (level, muffle, secs, chant) {
      if (!A.ok) return;
      var t = ctx.currentTime, T = Math.max(0.02, secs || 0.3);
      A.lvl = level; if (chant != null) A.chant = chant;
      out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(level * 0.95, t, T / 3);
      lp.frequency.cancelScheduledValues(t); lp.frequency.setTargetAtTime(lerp(9000, 520, clamp(muffle || 0, 0, 1)), t, T / 3);
      A.rate = lerp(1, 0.55, clamp(muffle || 0, 0, 1));
    };
    // they see it happen: a wall of noise that comes up fast and hangs
    A.swell = function (amt, secs) {
      if (!A.ok) return;
      var t = ctx.currentTime, T = secs || 2.2;
      [A.mid, A.hi, A.air].forEach(function (b, k) {
        var base = [0.32, 0.12, 0.03][k], pk = base + amt * [0.55, 0.5, 0.22][k];
        b.g.gain.cancelScheduledValues(t); b.g.gain.setValueAtTime(b.g.gain.value, t); b.g.gain.linearRampToValueAtTime(pk, t + 0.16); b.g.gain.setTargetAtTime(base, t + 0.5, T / 2.5);
      });
      if (CROWD_BUF.cheer) { var cs = ctx.createBufferSource(), cg = ctx.createGain(); cs.buffer = CROWD_BUF.cheer; cg.gain.value = CHEER_GAIN * Math.min(1.4, amt); cs.connect(cg); cg.connect(lp); cs.start(t); }   // the building goes up
      else for (var i = 0; i < 5; i++) tone(t + 0.05 + Math.random() * 0.5, 1700 + Math.random() * 1500, 0.35 + Math.random() * 0.3, 'sine', 0.012 * amt, 300 + Math.random() * 500);   // whistles and screams
    };
    A.thump = function (when) { if (!A.ok) return; var t = ctx.currentTime + (when || 0); var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.35); };
    A.stop = function (secs) {
      if (!A.ok) return; A.ok = false;
      var t = ctx.currentTime, T = Math.max(0.05, secs || 0.5);
      try { out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, T / 3); } catch (e) {}
      setTimeout(function () { try { if (A.vs) A.vs.stop(); [A.low, A.mid, A.hi, A.air].forEach(function (b) { b.s.stop(); }); (A.lfo || []).forEach(function (o) { o.stop(); }); out.disconnect(); } catch (e) {} }, T * 1000 + 400);
    };
    return A;
  }

  // ------------------------------------------------------------------ cameras
  // lens(cam, at): Scene.cine's numbers for a camera standing at cam [x, y, z] and looking at at [x, y, z]
  function lens(cam, at) { var dx = cam[0] - at[0], dz = cam[2] - at[2]; return { x: at[0], y: at[1], z: at[2], d: hyp(dx, dz), h: cam[1] - at[1], yaw: Math.atan2(dx, dz) }; }
  function lensOf(c) { return { cam: [c.x + Math.sin(c.yaw) * c.d, c.y + c.h, c.z + Math.cos(c.yaw) * c.d], at: [c.x, c.y, c.z] }; }
  function mix3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  // the camera a live game would give you behind (x, z)
  function behind(x, z) {
    var vx = x - HX, vz = z, dist = hyp(vx, vz) || 1, ux = vx / dist * 0.45 - 0.55, uz = vz / dist * 0.45 + 0.18, ul = hyp(ux, uz) || 1;
    ux /= ul; uz /= ul;
    var la = clamp(dist * 0.42, 1.6, 4.4);
    return { x: x - ux * la, y: 1.5, z: z - uz * la, d: 7.6 + la * 0.55, h: 3.6, yaw: Math.atan2(ux, uz) };
  }

  // ------------------------------------------------------------------ the kit every flashback shares
  // HR.Tutorial.kit(ctx, U, Sc, { finish, crowd, seenKey, caption }): the things a playable memory is made of, so a second
  // flashback (another origin) calls these instead of growing its own. Nothing in here knows which lesson is on.
  //   K.build()                 the grey hue, the vignette, the tip box, the lower third (o.caption, html) and, the second
  //                             time round on this device (o.seenKey), a SKIP button
  //   K.tip({ key, tag, cmd, body } | null, ok)    the lesson's text box, over the game; (null, true) ticks it off green
  //   K.nudge()                 asks again (a pulse on the tip box) when nothing has happened for a while
  //   K.ghost(kind | null)      the gesture, drawn in the real dribble circle (css: .tut-ghost.g-<kind>)
  //   K.slowmo(on)              slow motion + the grey hue + the muffled building; K.time(rdt, want) eases the match speed
  //   K.panel(on)               the controls slide up from the bottom / the picture takes the whole screen
  //   K.shootButton(on)         shows (and highlights) the real SHOOT button
  //   K.whiteIn(secs)           lifts the interview's white off the memory;  K.whiteOut(ms)  brings it back, then o.finish()
  //   K.later(ms, fn)           a timeout that dies with the flashback;      K.cleanup()     hands the screen back
  function Kit(c, U, Sc, o) {
    o = o || {};
    var K = { els: {}, slow: false, spd: 1, whiteOn: false, crowd: o.crowd || Crowd(null) }, els = K.els, timers = [], ui = U.ui, app = U.app, Snd = U.Snd, white = c.white, crowd = K.crowd;
    var seen = false; try { seen = !!o.seenKey && localStorage.getItem(o.seenKey) === '1'; } catch (e) {}
    K.seenBefore = seen;
    var later = K.later = function (ms, fn) { var id = setTimeout(function () { try { fn(); } catch (e) { console.warn('tutorial', e); } }, ms); timers.push(id); return id; };
    K.build = function () {
      document.body.classList.add('tut-on', 'tut-cine');
      els.vig = el('div', 'tut-vig'); els.grey = el('div', 'tut-grey'); els.tip = el('div', 'tut-tip'); els.cap = el('div', 'tut-cap');
      if (o.caption) els.cap.innerHTML = o.caption;
      [els.vig, els.grey, els.cap, els.tip].forEach(function (e) { app.appendChild(e); });
      if (seen) {
        els.skip = el('button', 'tut-skip', 'SKIP »'); els.skip.type = 'button';
        els.skip.addEventListener('click', function () { if (!K.whiteOn) K.whiteOut(900); });
        app.appendChild(els.skip);
      }
    };
    K.caption = function (on) { if (els.cap) els.cap.classList.toggle('on', !!on); };
    K.tip = function (T_, ok) {
      var t = els.tip; if (!t) return;
      if (!T_) { if (ok) { t.classList.add('ok'); later(420, function () { t.classList.remove('on', 'ok'); }); } else t.classList.remove('on', 'ok'); return; }
      t.className = 'tut-tip k-' + (T_.key || 'x');
      t.innerHTML = '<small>' + U.esc(T_.tag || '') + '</small><b>' + U.esc(T_.cmd || '') + '</b><p>' + U.esc(T_.body || '') + '</p><i></i>';
      void t.offsetWidth; t.classList.add('on');
      try { Snd.play('alert'); } catch (e) {}
    };
    K.nudge = function () { var t = els.tip; if (!t || !t.classList.contains('on')) return; t.classList.remove('nudge'); void t.offsetWidth; t.classList.add('nudge'); try { Snd.play('alert'); } catch (e) {} };
    K.ghost = function (kind) {
      var cc = ui.querySelector('#dcirc'); if (!cc) return;
      var old = cc.querySelector('.tut-ghost'); if (old) old.remove();
      cc.classList.toggle('tut-hi', !!kind);
      if (kind) cc.appendChild(el('i', 'tut-ghost g-' + kind));
    };
    K.slowmo = function (on) {
      K.slow = !!on;
      if (els.grey) els.grey.classList.toggle('on', !!on);
      var pl = ui.querySelector('#gpl'); if (pl) pl.classList.toggle('tut-dim', !!on);
      document.body.classList.toggle('tut-slow', !!on);
      if (on) { crowd.set(0.55, 0.72, 0.25); Sc.crowd({ rate: 0.3 }); }
      else { crowd.set(0.9, 0, 0.2); Sc.crowd({ rate: 1 }); }
    };
    // time: slow while a lesson is on the screen, real the moment you have done it
    K.time = function (rdt, want) {
      if (want == null) want = K.slow ? (o.slowSpeed || 0.2) : 1;
      K.spd += (want - K.spd) * (1 - Math.exp(-rdt * (want < K.spd ? 9 : 12)));
      if (Math.abs(want - K.spd) < 0.01) K.spd = want;
      Sc.setMatchSpeed(K.spd);
    };
    K.panel = function (on) { document.body.classList.toggle('tut-cine', !on); };
    K.hud = function (on) { document.body.classList.toggle('tut-hud', !!on); };
    K.shootButton = function (on) { var pl = ui.querySelector('#gpl'); if (pl) pl.classList.toggle('tut-shoot', !!on); };
    K.whiteIn = function (secs) {
      var cv = document.getElementById('scene'); if (cv) cv.classList.add('tut-in');
      if (white && white.isConnected) {
        white.classList.remove('go'); white.classList.add('full');
        white.style.transition = 'opacity ' + (secs || 2.8) + 's cubic-bezier(.4, 0, .5, 1)';
        requestAnimationFrame(function () { requestAnimationFrame(function () { white.style.opacity = '0'; white.style.pointerEvents = 'none'; }); });
      }
    };
    K.whiteOut = function (ms) {
      if (K.whiteOn) return; K.whiteOn = true;
      var fin = o.finish || function () {};
      if (els.skip) els.skip.remove();
      try { if (o.seenKey) localStorage.setItem(o.seenKey, '1'); } catch (e) {}
      crowd.stop(ms / 1000 * 0.8);
      if (!white || !white.isConnected) { later(ms, fin); return; }
      white.classList.remove('fade', 'full', 'go'); white.style.transition = ''; white.style.opacity = ''; white.style.pointerEvents = '';
      void white.offsetWidth;
      white.style.setProperty('--wd', ms + 'ms'); white.classList.add('go');
      var cv = document.getElementById('scene'); if (cv) { cv.style.setProperty('--wd', ms + 'ms'); cv.classList.add('tut-bloom'); }
      try { Snd.play('whiteout'); } catch (e) {}
      later(ms, function () { white.classList.add('full'); later(650, fin); });
    };
    K.cleanup = function () {
      timers.forEach(clearTimeout);
      try { crowd.stop(0.3); } catch (e) {}
      try { Sc.pauseMatch(false); Sc.setMatchSpeed(1); Sc.crowd({ rate: 1 }); Sc.marker(true); Sc.fx({ halo: 0 }); Sc.cine(null); } catch (e) {}
      try { U.end(); } catch (e) { console.warn('tutorial end', e); }
      Object.keys(els).forEach(function (k) { if (els[k] && els[k].remove) els[k].remove(); });
      var cc = ui.querySelector && ui.querySelector('#dcirc .tut-ghost'); if (cc) cc.remove();
      document.body.classList.remove('tut-on', 'tut-cine', 'tut-slow', 'tut-hud');
      var cv = document.getElementById('scene'); if (cv) { cv.classList.remove('tut-bloom', 'tut-in'); cv.style.removeProperty('--wd'); }
    };
    return K;
  }

  // ------------------------------------------------------------------ the lessons (the Normal origin's)
  var TIPS = {
    lean: { key: 'lean', tag: 'THE DRIBBLE CIRCLE', body: 'Your thumb is the ball. Move it inside the grey circle to control your dribble.', cmd: 'Drag to the right to shift your dribble and make the defender react.' },
    cross: { key: 'cross', tag: 'HE BIT', body: 'His weight is going the wrong way.', cmd: 'Now quickly drag to the opposite side to cross over!' },
    shoot: { key: 'shoot', tag: 'WIDE OPEN', body: 'Hold SHOOT, then let go at the top of your jump.', cmd: 'SHOOT! You’re open!' }
  };
  var DONE_KEY = 'hr_tut_seen_1';

  // one flashback per origin: fn(ctx, U, Sc, finish) -> { cleanup }. An origin with none goes straight on to its career.
  var FLASHBACKS = {};
  function start(c) {
    var U = HR.UI && HR.UI.tut, Sc = HR.Scene, fn = c && FLASHBACKS[c.origin];
    if (!fn || !U || !Sc || !Sc.startMatch || !HR.Match) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false, S = null;
      var finish = function () {
        if (done) return; done = true;
        try { if (S) S.cleanup(); } catch (e) { console.warn('tutorial cleanup', e); }
        resolve();
      };
      HR.Tutorial._abort = finish;
      try { S = fn(c, U, Sc, finish); HR.Tutorial._live = S; } catch (e) { console.warn('HR.Tutorial', e); finish(); }
      if (!S) finish();
    });
  }

  function run(c, U, Sc, finish) {
    var home = school(c.school), away = school(home.rival), R = rosters(c), Snd = U.Snd, app = U.app, ui = U.ui;
    var my = asTeam(home), opp = asTeam(away), white = c.white, dbg = c.debug || {};
    var kit = { primary: home.primary, secondary: home.secondary, number: c.number }, okit = { primary: away.primary, secondary: away.secondary, number: 0 };
    var s = { my: my, opp: opp, home: true, lu: { us: R.us, them: R.them }, lineups: { us: R.us, them: R.them }, gplan: {} };
    var st = { step: 'open', t: 0, tStep: 0, spd: 1, slow: false, fallen: null, fallT: 0, bite: null, crossed: false, hover: 0, shakeT: 0, flashT: 0, cam0: null, lineUp: false, whiteOn: false };
    var M = null, me = null, def = null, passer = null, g = null;
    var K = Kit(c, U, Sc, { finish: finish, crowd: Crowd(Snd), seenKey: DONE_KEY,
      caption: '<small>THE NATIONAL CHAMPIONSHIP GAME</small><b>' + U.esc(home.short.toUpperCase()) + ' <i>vs</i> ' + U.esc(away.short.toUpperCase()) + '</b><span><em>2ND HALF</em> 3:00 TO PLAY <u>DOWN 6</u></span>' });
    var els = K.els, crowd = K.crowd, later = K.later, slowmo = K.slowmo, ghost = K.ghost, panel = K.panel, whiteOut = K.whiteOut;
    var tip = function (key, ok) { K.tip(key ? TIPS[key] : null, ok); };
    var go = function (step) { st.step = step; st.tStep = 0; };

    // ---- the hooks the live game calls (g.tut)
    var hooks = {
      period: '2ND', circle: false,
      prep: function (m) { M = m; stage(m); },
      tick: function (rdt) { tick(rdt); },
      event: function (t, o) { onEvent(t, o); },
      shoot: function () { return st.step === 'shoot'; },
      // the finger, on its way to the engine. A lesson can hold it inside the circle (so a drag that overshoots is still
      // the lean it was meant to be) or ignore it while the play it just started runs.
      pad: function (kind, x, y) {
        if (st.step === 'lean' || st.step === 'bite') {
          if (st.step === 'bite' && x < 0.22) x = 0.22;     // he is still going for it: the ball stays out there until the lesson says go
          var r = hyp(x, y); if (r > 0.93) { x *= 0.93 / r; y *= 0.93 / r; } return [x, y];
        }
        if (st.step === 'cross') {
          if (st.tStep < 0.8 && x < 0.22) x = 0.22;         // a thumb already on its way back waits until the lesson has been on the screen
          var r2 = hyp(x, y); if (x > -0.1 && r2 > 0.93) { x *= 0.93 / r2; y *= 0.93 / r2; } return [x, y];
        }
        return null;
      }
    };

    // ---- put the game where the memory starts: 3:00 to go, down six, our ball in the half court
    function stage(m) {
      var T = m.teams[0], D = m.teams[1];
      me = m.me; def = m._defOf(me);
      passer = T.p.filter(function (p) { return p !== me && (p.pos === 'PG' || p.pos === 'SG'); })[0] || T.p[1];
      m.quarter = 4; m.clock = 180; m.score = [68, 74]; m.fouls = [3, 3];
      m.phase = 'live'; m.pt = 0; m.poss = 0;
      m._newPoss(0, 'advance');
      var off = m.off; off.stage = 'action'; off.t = 0; off.iso = true; off.signaled = true; off.call = 'iso'; off.callName = 'Isolation'; off.target = me; off.engine = passer; off.screen = null; off.cutter = null; off.bring = null;
      m.clockOn = true; m.shotOn = true; m.shot = 21;
      // a clear-out: everybody on the right side of the floor, the left side is yours
      var spots = { lwing: [6.9, 5.3], lcorner: [12.9, 6.6], ldunk: [11.6, 3.2], rcorner: [12.9, -6.8] }, order = ['lcorner', 'rcorner', 'ldunk'], k = 0;
      me.spot = 'top'; me.x = 2.7; me.z = 1.4;
      passer.spot = 'lwing'; passer.x = spots.lwing[0]; passer.z = spots.lwing[1];
      var rest = T.p.filter(function (p) { return p !== me && p !== passer; }).sort(function (a, b) { return a.hIn - b.hIn; });
      rest.forEach(function (p) { p.spot = order[k++]; p.x = spots[p.spot][0]; p.z = spots[p.spot][1]; });
      T.p.forEach(function (p) { p.vx = p.vz = 0; p.tx = p.x; p.tz = p.z; p.fx = 1; p.fz = 0; p.act = null; p.def = false; });
      D.p.forEach(function (d) {
        var a = m._manOf(d), dx = HX - a.x, dz = -a.z, L = hyp(dx, dz) || 1, gap = a === me ? 1.7 : a === passer ? 1.2 : Math.min(1.6, L * 0.5);
        d.x = a.x + dx / L * gap; d.z = a.z + dz / L * gap; d.vx = d.vz = 0; d.tx = d.x; d.tz = d.z; d.fx = -1; d.fz = 0; d.act = null; d.def = true;
      });
      m.ball.holder = passer; m.ball.st = 'held'; m.ball.last = passer; passer.hold = 1; passer.dribT = 1; passer.hand = 1;
      // that night you were quick enough for anybody
      me.top = Math.max(me.top, 7.7); me.accel = Math.max(me.accel, 7.2);
      if (HR.Match.NF) HR.Match.NF.fall = 6;
      direct(m);
    }

    // ---- direct the match. Only this one object is touched.
    function direct(m) {
      var nop = function () {};
      m._handler = nop; m._deadPlay = nop; m._steal = nop; m._gamble = nop; m._userSteal = nop; m._foul = nop; m._offFoul = nop; m._violation = nop;
      // the man guarding you reads nothing by himself tonight: he bites when the lesson says so (see below)
      var hdlFake = m._hdlFake;
      m._hdlFake = function (H) { if (H === me) return; return hdlFake.apply(m, arguments); };
      // the crossover: the real event from the real circle. A slow one counts here too, and gets the full move.
      var hdlMove = m._hdlMove;
      m._hdlMove = function (H, d, e, B) {
        var mv = HR.Dribble && HR.Dribble.MOVES[e.id], isCross = H === me && st.step === 'cross' && mv && mv.on === 'cross' && e.side < 0;
        if (isCross && e.soft) { e.soft = false; e.q = Math.max(e.q || 0, 0.85); }
        var r = hdlMove.call(m, H, d, e, B);
        if (isCross) crossed();
        return r;
      };
      // your drive after the crossover is aimed for you: past his left shoulder to the elbow
      var userDrive = m._userDrive;
      m._userDrive = function (T, D, H, dt) {
        var dr = H.drive;
        if (H === me && dr && (st.step === 'explode')) {
          var ax = 8.35 - H.x, az = -1.75 - H.z, al = hyp(ax, az) || 1;
          dr.held = true; dr.steer = null; dr.dir = [ax / al, az / al];
          if (al < 0.55 || hyp(HX - H.x, H.z) < 4.55 || dr.t > 1.3) { pullUp(); return; }
        }
        return userDrive.call(m, T, D, H, dt);
      };
      // nobody leaves his own man to help: the lane you open stays open
      var defense = m._defense;
      m._defense = function (D, O, dt) {
        defense.call(m, D, O, dt);
        if (m.ball.st === 'shot') return;
        var late = st.step === 'explode' || st.step === 'shoot' || st.step === 'shot';
        D.p.forEach(function (d) {
          if (d === def || d.act) return;
          var a = m._manOf(d); if (!a) return;
          if (late) { d.tx = lerp(a.x, HX, 0.16); d.tz = lerp(a.z, 0, 0.1); d.gait = 'run'; }
        });
        if (st.fallen) {            // down, and staying down. What is left of his slide carries him while he goes.
          var F = st.fallen, ft = m.time - st.fallT, cv = ft < 0.42 ? 2.6 * (1 - ft / 0.42) : 0, fd = st.fallDir || [0, 0];
          F.stun = 5; F.act = null; F.vx = F.vz = 0; F.x += fd[0] * cv * dt; F.z += fd[1] * cv * dt; F.tx = F.x; F.tz = F.z;
        }
        // while you wait in slow motion he stays sold on the lean
        if (st.bite && (st.step === 'bite' || st.step === 'cross') && def) { st.bite.t = m.time; st.bite.on = true; def.bite = st.bite; def.biteRec = 0; }
      };
      // the fall: stumble, sit down, stay down
      var anim = m._anim;
      m._anim = function (p, dt) {
        if (p === st.fallen) { var ft = m.time - st.fallT; p.pose = 'fall'; p.frame = ft < 0.1 ? 0 : ft < 0.2 ? 1 : ft < 0.33 ? 2 : ft < 0.47 ? 3 : ft < 0.66 ? 4 : 5; p.pdir = st.fallDir || null; p.hand = 0; if (st.fallFace) { p.fx = st.fallFace[0]; p.fz = st.fallFace[1]; } return; }   // he keeps facing the way he fell (no flip to his back when the camera swings)
        var r = anim.call(m, p, dt);
        // one stride for the whole drive (Shine's posed one: forward and across), so the picture never swaps views half way
        if (p === me && st.step === 'explode' && p.pose === 'drivef') { p.pose = 'drive'; p.pdir = [p.vx, p.vz]; p.frame = Math.floor(p.phase * 6) % 6; }
        return r;
      };
    }

    // ---- what the lessons do to the game
    function bite() {           // the lean was real enough: his weight goes with it
      var B = me.hd && me.hd.B; if (!B || !def) return;
      var w = [B.rx, B.rz], far = 1.55;
      st.bite = { on: true, usr: true, kind: 'side', dir: w, t: M.time, x: w[0] * far, z: w[1] * far };
      def.bite = st.bite; def.biteRec = 0;
      def.vx += w[0] * 2.4; def.vz += w[1] * 2.4; def.burst = 0.35;            // he goes for it, hard
      if (def.gd) def.gd.jump = null;
    }
    function crossed() {        // he was leaning the other way when the ball changed hands: his feet go
      if (st.crossed) return; st.crossed = true;
      var d = def, T = M.teams[0];
      if (d) {
        var dir = st.bite ? st.bite.dir : [0, 1];
        d.bite = null; d.biteRec = 0; st.bite = null;
        st.fallen = d; st.fallT = M.time; st.fallDir = [dir[0], dir[1]]; st.fallFace = [d.fx, d.fz]; d.stun = 5; d.act = null;
        M._ev('ankles', { who: d.name, by: me.name, team: 0 });
      }
      // and you are gone: the same committed drive a thumb leaving the circle starts
      if (!me.drive) M._hdlCommit(T, me, d, { dir: [-0.72, 0.69] });
      slowmo(false); tip(null);
      Sc.crowd({ burst: 1, hype: 1 }); Sc.fx({ shake: 0.34, flash: 0.9 });
      crowd.set(1, 0, 0.15, 0.2); crowd.swell(1, 3);
      try { Snd.play('perfect'); } catch (e) {}
      go('explode');
    }
    function pullUp() {         // into space, on balance: the drive gathers into his handle (what sliding back inside the circle does)
      if (st.step !== 'explode') return;
      M._hdlStop(me);
      // a hard two-foot stop, not a skid: most of the speed goes into the floor, and he sits down into it
      var hd = me.hd; me.vx *= 0.42; me.vz *= 0.42;
      if (hd) { hd.ax = me.x + me.vx * 0.12; hd.az = me.z + me.vz * 0.12; hd.snap = 1; hd.lat *= 0.5; hd.hl = hd.lat; }
      if (M.padI) M.padI.up();
      go('gather');
    }

    // ---- the script, one frame at a time (real seconds)
    var OPEN = 6.0, OPEN_CAM = [-5, 17, 19], OPEN_AT = [7.5, 3, -2];   // the first picture: from the top of the near stand, the whole building
    function tick(rdt) {
      if (!M || st.step === 'end') return;
      st.t += rdt; st.tStep += rdt;
      var t = st.t, ts = st.tStep, I = M.padI;
      crowd.tick();
      // time: slow while a lesson is on the screen, real the moment you have done it
      K.time(rdt, st.step === 'cine' ? st.cineSpd : null);
      if (M.shot < 9) M.shot = 9;
      // a lesson waits as long as you need: after a couple of seconds the clock stops running down behind it, and the tip asks again
      if (K.slow && st.tStep > 2.5) {
        if (st.holdClock == null) st.holdClock = M.clock; M.clock = st.holdClock;
        if (st.tStep > (st.nudgeT || 6)) { st.nudgeT = st.tStep + 6; K.nudge(); }
      } else { st.holdClock = null; st.nudgeT = 0; }
      // the building shakes a little all night, more when it is real time
      st.shakeT -= rdt;
      if (st.shakeT <= 0 && st.step !== 'open' && st.step !== 'cine') { st.shakeT = 0.11; Sc.fx({ shake: K.slow ? 0 : 0.3 }); }

      if (st.step === 'open') {
        // the camera: high over the corner, round and down, and it settles behind you at the top of the key
        var u = ease(t / (OPEN - 0.5)), b = lensOf(behind(me.x, me.z));
        var L = lens(mix3(OPEN_CAM, b.cam, u), mix3(OPEN_AT, b.at, ease(Math.pow(clamp(t / (OPEN - 0.5), 0, 1), 0.8))));
        L.k = 6; L.snap = t < 0.05; Sc.cine(L);
        if (!st.lineUp && t > 1.3) { st.lineUp = true; els.cap.classList.add('on'); }
        if (t > OPEN - 1.1) els.cap.classList.remove('on');
        if (t > OPEN - 0.7 && !st.passed) {          // he swings it to you
          st.passed = true;
          M._passTo(passer, me, 'pass'); if (M.ball.pass) M.ball.pass.pick = null;
          Sc.marker(true);
        }
        if (st.passed && M.ball.holder === me) {
          Sc.cine(null); document.body.classList.add('tut-hud');
          crowd.set(0.95, 0, 0.5); crowd.swell(0.35, 1.6); Sc.crowd({ hype: 0.85, burst: 0.35 });
          go('catch');
        }
        if (t > OPEN + 3 && M.ball.holder !== me) { M.ball.pass = null; M.ball.holder = me; M.ball.st = 'held'; }   // (never stuck on a pass)
        return;
      }
      if (st.step === 'catch') {                        // about a second of just having it
        if (ts > 1.05) {
          hooks.circle = true; panel(true); slowmo(true); go('lean');
          later(350, function () { tip('lean'); ghost('lean'); });
        }
        return;
      }
      if (st.step === 'lean') {
        if (ts > 0.5 && I && I.st === 'in' && I.x > 0.56) {
          bite(); slowmo(false); tip(null, true); ghost(null);
          try { Snd.play('coin'); } catch (e) {}
          Sc.crowd({ burst: 0.3 });
          go('bite');
        }
        return;
      }
      if (st.step === 'bite') {                         // let him go for it, at full speed
        if (ts > 0.62) { slowmo(true); go('cross'); tip('cross'); ghost('cross'); }
        return;
      }
      if (st.step === 'cross') {
        // (a thumb that went straight out of the left side without the ball changing hands first has still gone the other way)
        if (me.drive && !st.crossed) { me.hand = -1; if (I) I.side = -1; crossed(); }
        if (st.crossed) ghost(null);
        return;
      }
      if (st.step === 'explode') { ghost(null); if (ts > 2.2) pullUp(); return; }
      if (st.step === 'gather') {                       // one dribble to settle, then the button
        if (ts > 0.16) {
          slowmo(true); go('shoot'); tip('shoot');
          K.shootButton(true);
        }
        return;
      }
      if (st.step === 'shoot') return;                  // waiting for the thumb (see onEvent: 'meter')
      if (st.step === 'shot') { if (ts > 2.5 && !M.ball.shot && M.ball.holder !== me) cine(); return; }   // (safety: the release event was missed)
      if (st.step === 'cine') { cineTick(rdt); return; }
    }

    function onEvent(type, o) {
      if (type === 'meter' && st.step === 'shoot') {    // the thumb is down: he goes up, at full speed
        slowmo(false); tip(null, true); go('shot');
        crowd.set(1, 0, 0.2, 0); Sc.crowd({ hype: 1, burst: 0.5 });
        return;
      }
      if (type === 'release' && o && o.team === 0 && (st.step === 'shot' || st.step === 'shoot')) { cine(); return; }
      if (type === 'move' && o && o.me && o.label) { Sc.fx({ flash: 0.3 }); }
    }

    // ---- the shot: the camera leaves the floor with the ball, and time runs out of the picture at the top of its flight
    function cine() {
      if (st.step === 'cine') return;
      go('cine'); st.cineSpd = 0.55; st.hover = 0; st.said = false;
      st.cam0 = Sc.camState() || behind(me.x, me.z);
      hooks.circle = false; panel(false); document.body.classList.remove('tut-hud');
      var pl = ui.querySelector('#gpl'); if (pl) pl.classList.remove('tut-shoot', 'tut-dim');
      Sc.marker(false);
      Sc.crowd({ hype: 1, burst: 1, rate: 0.6 }); Sc.fx({ flash: 0.8 });
      crowd.set(1, 0.1, 0.3, 0); crowd.swell(0.7, 2.5);
      st.bx = M.ball.x; st.by = M.ball.y; st.bz = M.ball.z;
    }
    function cineTick(rdt) {
      var b = M.ball, sh = b.shot, ts = st.tStep, c0 = st.cam0;
      var prog = sh ? clamp(sh.t / sh.T, 0, 1) : (st.hover ? 0.5 : 0);
      if (!st.hover) {
        // up with it: slower and slower as it climbs, and it stops dead at the top
        st.cineSpd = prog < 0.16 ? 0.55 : lerp(0.55, 0.035, sstep((prog - 0.16) / 0.3));
        if (prog >= 0.485 || ts > 6) { st.hover = 0.0001; Sc.pauseMatch(true); st.cineSpd = 0.02; Sc.fx({ halo: 1 }); hush(); }
      } else st.hover += rdt;
      st.bx += (b.x - st.bx) * (1 - Math.exp(-rdt * 9)); st.by += (b.y - st.by) * (1 - Math.exp(-rdt * 9)); st.bz += (b.z - st.bz) * (1 - Math.exp(-rdt * 9));
      // the lens: from behind your shoulder to just under the ball, drifting round it, the student section behind
      var u = ease(ts / 2.6), cr = st.hover ? st.hover : 0;
      Sc.cine({ x: lerp(c0.x, st.bx, sstep(ts / 0.9)), y: lerp(c0.y, st.by, sstep(ts / 0.9)), z: lerp(c0.z, st.bz, sstep(ts / 0.9)),
        d: lerp(c0.d, 1.85, u) - Math.min(0.3, cr * 0.03), h: lerp(c0.h, -0.95, u), yaw: lerp(c0.yaw, c0.yaw + 0.21, u) + cr * 0.008, k: 7 });
      st.flashT -= rdt; if (st.flashT <= 0) { st.flashT = 0.35; Sc.fx({ flash: 0.55 }); }
      if (st.hover > 0.95 && !st.said) { st.said = true; say(); }
    }
    function hush() {           // the whole building holds its breath
      Sc.crowd({ rate: 0.16, burst: 1 });
      crowd.set(0.5, 0.86, 1.2, 0);
      crowd.thump(0.5); crowd.thump(0.82); crowd.thump(1.9); crowd.thump(2.22);
    }
    function say() {
      var w = el('div', 'tut-say');
      w.innerHTML = '<div class="dn-say" id="dn-say"><div class="dn-who"><b></b><span></span></div><p id="dn-txt"></p><i id="dn-next"></i></div>';
      ui.appendChild(w); els.say = w;
      var who = { name: String(c.name || 'Rookie').toUpperCase(), sub: c.team ? 'PICK ' + c.pick + ' · ' + String((c.team.city || '') + ' ' + (c.team.name || '')).toUpperCase() : home.short.toUpperCase(), color: '#ff3246', talker: 'y', pitch: 196, jit: 0.3, ms: 62, stop: 330 };
      var p;
      try { p = U.say(['And the rest ', { p: 320 }, 'was ', { b: 'history.' }], { who: who, hold: true }); } catch (e) { p = Promise.resolve(); }
      Promise.resolve(p).then(function () { later(1900, function () { whiteOut(5000); }); });
      later(9000, function () { whiteOut(5000); });   // (never stuck on the line)
    }

    function cleanup() { st.step = 'end'; K.cleanup(); }

    // ---- go
    K.build();
    g = U.begin({ s: s, hooks: hooks, scene: { look: c.look, kit: kit, oppKit: okit, team: my, opp: opp, lineups: s.lineups, college: { home: home, away: away, title: 'NATIONAL CHAMPIONSHIP' } } });
    if (!g) { cleanup(); return null; }
    Sc.marker(false); Sc.crowd({ hype: 0.8 });
    var L0 = lens([-5, 17, 19], [7.5, 3, -2]); L0.k = 6; L0.snap = true; Sc.cine(L0);
    crowd.set(0.8, 0.55, 0.05, 1); later(200, function () { crowd.set(0.85, 0, 2.6, 1); });
    K.whiteIn(2.8);   // the white lifts off the memory: slowly, the picture still burning a little at the edges
    if (dbg.skipOpen) st.t = 4.9;   // (tests: straight to the pass)
    return { cleanup: cleanup, st: st, M: function () { return M; } };
  }

  FLASHBACKS.normal = run;
  HR.Tutorial = { start: start, flashbacks: FLASHBACKS, kit: Kit, Crowd: Crowd, behind: behind, SCHOOLS: SCHOOLS, _school: school };
})();
