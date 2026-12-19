/* Hardwood Rise — recorded voices for the draft-night cutscenes (v17, Shine; the sideline reporter v30).
   The commissioner, the sideline reporter and the three career origins speak with voices designed in ElevenLabs (original voices, no real
   person). One MP3 per line in voice/, plus the time every word starts and ends so the text can type along with it.
   HR.Voice = { clips, load(ctx), has(id), wait(id, ms), play(id), stop(fadeMs), level(k), playing() }.
   No recording loaded (offline, muted, an old browser) = the caller keeps the classic blips.
   clips[id].t = [start, end, start, end, ...] in seconds, one pair per word of the line as it is typed on screen. */
(function () {
  'use strict';
  var HR = (window.HR = window.HR || {});
  var CLIPS = {
    c_open: { src: 'voice/c_open.mp3', who: 'c', dur: 4.5, t: [0,0.24,0.25,0.71,0.72,1.02,1.03,1.57,1.58,1.72,1.73,1.85,1.86,3.03,3.04,3.66,3.67,4.3] },
    c_next: { src: 'voice/c_next.mp3', who: 'c', dur: 3.76, t: [0.06,0.22,0.23,0.32,0.33,0.65,0.66,0.92,0.93,1.02,1.03,1.11,1.12,2.09,2.1,2.67,2.89,3.48] },
    c_liga: { src: 'voice/c_liga.mp3', who: 'c', dur: 0.93, t: [0.08,0.25,0.26,0.92] },
    c_hs: { src: 'voice/c_hs.mp3', who: 'c', dur: 2.0, t: [0.24,0.56,0.64,0.8,0.88,1.04,1.2,2.0] },
    c_known: { src: 'voice/c_known.mp3', who: 'c', dur: 1.36, t: [0,0.32,0.4,0.48,0.56,1.2] },
    c_sorry: { src: 'voice/c_sorry.mp3', who: 'c', dur: 2.96, t: [0.72,1.12,2.24,2.9] },
    n1: { src: 'voice/n1.mp3', who: 'c', dur: 0.45, t: [0.02,0.4] },
    n2: { src: 'voice/n2.mp3', who: 'c', dur: 0.48, t: [0.02,0.43] },
    n3: { src: 'voice/n3.mp3', who: 'c', dur: 0.65, t: [0.02,0.6] },
    n4: { src: 'voice/n4.mp3', who: 'c', dur: 0.62, t: [0.02,0.57] },
    n5: { src: 'voice/n5.mp3', who: 'c', dur: 0.58, t: [0.02,0.53] },
    n6: { src: 'voice/n6.mp3', who: 'c', dur: 0.73, t: [0.02,0.68] },
    n7: { src: 'voice/n7.mp3', who: 'c', dur: 0.67, t: [0.02,0.62] },
    n8: { src: 'voice/n8.mp3', who: 'c', dur: 0.54, t: [0.02,0.49] },
    n9: { src: 'voice/n9.mp3', who: 'c', dur: 0.6, t: [0.02,0.55] },
    n10: { src: 'voice/n10.mp3', who: 'c', dur: 0.56, t: [0.02,0.51] },
    n11: { src: 'voice/n11.mp3', who: 'c', dur: 0.65, t: [0.02,0.6] },
    c_pfft: { src: 'voice/c_pfft.mp3', who: 'c', dur: 1.38, t: [0.06,0.34,0.74,1.28] },
    o_normal: { src: 'voice/o_normal.mp3', who: 'y', dur: 12.28, t: [0,0.35,0.36,0.79,1.15,1.32,1.33,1.52,1.53,1.62,1.63,2.43,2.44,3.23,3.65,3.73,3.74,4.17,4.18,4.29,4.3,4.49,4.5,4.6,4.61,4.8,4.81,5.52,5.94,6.03,6.04,6.16,6.17,6.49,6.5,7.0,7.01,7.2,7.21,7.43,7.44,7.8,7.81,8.23,8.24,8.38,8.39,8.56,8.57,8.97,8.98,9.13,9.14,9.89,10.29,10.35,10.36,10.68,10.69,11.22,11.23,11.37,11.38,12.27] },
    o_liga: { src: 'voice/o_liga.mp3', who: 'y', dur: 17.95, t: [0,0.51,0.52,0.85,1.04,1.46,1.84,2.02,2.03,2.41,2.92,3.27,3.28,3.37,3.38,3.56,3.57,3.89,3.9,4.14,4.15,4.31,4.32,4.69,4.7,5.06,5.4,5.56,5.57,5.97,5.98,6.21,6.22,6.33,6.34,6.79,6.8,6.98,6.99,7.15,7.16,7.41,7.87,8.08,8.09,8.44,8.45,9.07,9.08,9.39,9.4,9.5,9.51,9.75,9.76,9.91,9.92,10.08,10.57,10.83,10.84,11.53,11.54,11.64,11.65,11.88,11.89,12.36,12.37,12.53,12.54,12.84,12.85,13.07,13.08,13.17,13.18,13.64,13.65,13.72,13.73,13.85,13.86,14.3,14.31,14.42,14.43,14.89,14.9,15.4,15.88,16.24,16.25,16.8,16.95,17.06,17.07,17.29,17.3,17.38,17.39,17.94] },
    // v30.4: the Chosen One, library voice "LaSean Pickens" on eleven_multilingual_v2, stability 0.9, style 0 (flat, no emotion); take lasean_s1.
    o_chosen: { src: 'voice/o_chosen.mp3', who: 'y', dur: 12.7, t: [0.03,0.23,0.26,0.32,0.38,0.7,0.74,0.8,0.87,0.96,1.03,1.17,1.19,1.27,1.31,1.51,2.25,2.38,2.44,2.58,2.6,2.94,3.05,3.17,3.22,3.4,3.47,3.62,3.65,3.77,3.82,3.96,4.01,4.13,4.18,4.24,4.29,4.38,4.44,4.55,4.58,4.66,4.71,4.89,4.95,5.16,5.19,5.36,5.39,5.6,5.64,5.7,5.71,6.06,6.56,6.99,7.04,7.47,7.52,7.98,8.02,8.38,8.6,8.79,8.86,8.91,8.94,9.06,9.11,9.17,9.2,9.38,9.45,9.81,10.27,10.47,10.5,10.56,10.58,10.69,10.75,11.16,11.22,11.28,11.3,11.45,11.48,11.65,11.7,12.06,12.09,12.21,12.23,12.29,12.3,12.39,12.44,12.68] },
    // v30: the sideline reporter (Hardwood TV). `lazy` clips are not fetched by load() with no ids: ui.js loads the
    // ones for your origin (and your school) once the origin is known.
    r_l1a: { src: 'voice/r_l1a.mp3', who: 'r', lazy: 1, dur: 0.22, t: [0.02,0.21] },
    r_l1b: { src: 'voice/r_l1b.mp3', who: 'r', lazy: 1, dur: 2.3, t: [0.05,0.98,1.06,1.14,1.26,1.38,1.46,2.18] },
    r_l2: { src: 'voice/r_l2.mp3', who: 'r', lazy: 1, dur: 4.92, t: [0.04,0.1,0.18,0.34,0.5,0.82,0.98,1.38,1.46,1.52,1.54,1.62,1.74,1.86,2.02,2.26,2.34,2.58,2.66,2.98,3.06,3.24,3.35,3.62,3.73,4.02,4.1,4.26,4.38,4.5,4.58,4.8] },
    r_l3: { src: 'voice/r_l3.mp3', who: 'r', lazy: 1, dur: 2.96, t: [0.01,0.09,0.13,0.19,0.21,0.27,0.36,0.49,0.57,0.73,1.03,1.37,1.45,1.77,1.81,1.87,1.93,2.09,2.17,2.41,2.48,2.84] },
    r_c1a: { src: 'voice/r_c1a.mp3', who: 'r', lazy: 1, dur: 0.47, t: [0.01,0.17,0.24,0.33,0.41,0.47] },
    r_c1b: { src: 'voice/r_c1b.mp3', who: 'r', lazy: 1, dur: 4.93, t: [0.05,0.21,0.37,0.53,0.61,0.77,0.85,1.17,1.25,1.46,1.5,1.57,1.65,1.81,1.89,2.05,2.13,2.65,2.8,3.09,3.17,3.49,3.57,3.73,3.88,3.97,4.04,4.45,4.53,4.81] },
    r_c2: { src: 'voice/r_c2.mp3', who: 'r', lazy: 1, dur: 4.91, t: [0.05,0.15,0.19,0.25,0.31,0.37,0.39,0.47,0.61,0.95,1.01,1.19,1.23,1.29,1.39,1.45,1.55,2.27,2.31,2.47,2.55,2.79,2.87,3.03,3.07,3.13,3.19,3.59,3.79,3.99,4.03,4.09,4.15,4.23,4.31,4.39,4.47,4.79] },
    r_c3: { src: 'voice/r_c3.mp3', who: 'r', lazy: 1, dur: 1.81, t: [0.05,0.13,0.17,0.23,0.29,0.44,0.53,0.85,0.97,1.09,1.17,1.25,1.34,1.41,1.49,1.69] },
    r_n1a: { src: 'voice/r_n1a.mp3', who: 'r', lazy: 1, dur: 0.38, t: [0,0.35] },
    r_n1b: { src: 'voice/r_n1b.mp3', who: 'r', lazy: 1, dur: 2.29, t: [0.05,0.95,1.03,1.11,1.22,1.34,1.43,2.17] },
    r_n2_0: { src: 'voice/r_n2_0.mp3', who: 'r', lazy: 1, dur: 5.58, t: [0,0.15,0.23,0.32,0.4,0.47,0.56,1.04,1.2,1.36,1.44,1.51,1.56,1.84,2,2.16,2.24,2.89,3.2,3.52,3.6,3.68,3.75,4,4.16,4.32,4.37,4.42,4.42,4.55,4.6,5.04,5.12,5.46] },
    r_n2_1: { src: 'voice/r_n2_1.mp3', who: 'r', lazy: 1, dur: 5.48, t: [0.02,0.18,0.26,0.34,0.42,0.5,0.67,1.05,1.11,1.38,1.46,1.54,1.62,2.02,2.1,2.79,2.96,3.3,3.38,3.54,3.62,3.86,3.98,4.1,4.18,4.34,4.38,4.44,4.48,4.98,5.18,5.36] },
    r_n2_2: { src: 'voice/r_n2_2.mp3', who: 'r', lazy: 1, dur: 5.5, t: [0.01,0.17,0.26,0.34,0.42,0.49,0.66,1.05,1.1,1.38,1.45,1.53,1.63,1.85,1.93,2.1,2.18,2.87,3.02,3.38,3.46,3.62,3.66,3.85,4.01,4.17,4.25,4.33,4.38,4.43,4.47,4.89,4.97,5.38] },
    r_n2_3: { src: 'voice/r_n2_3.mp3', who: 'r', lazy: 1, dur: 5.83, t: [0.02,0.18,0.26,0.34,0.42,0.5,0.58,1.06,1.13,1.38,1.46,1.54,1.58,1.94,2.02,2.18,2.26,2.93,3.24,3.62,3.7,3.78,3.94,4.18,4.34,4.5,4.58,4.66,4.7,4.76,4.82,5.3,5.38,5.71] },
    r_n2_4: { src: 'voice/r_n2_4.mp3', who: 'r', lazy: 1, dur: 5.67, t: [0.02,0.18,0.26,0.34,0.38,0.44,0.58,1.05,1.11,1.38,1.46,1.52,1.55,1.78,1.86,2.18,2.26,2.92,3.21,3.54,3.62,3.78,3.82,4.02,4.1,4.34,4.42,4.5,4.54,4.6,4.65,5.14,5.22,5.55] },
    r_n2_5: { src: 'voice/r_n2_5.mp3', who: 'r', lazy: 1, dur: 5.4, t: [0,0.15,0.23,0.31,0.39,0.47,0.62,1.01,1.08,1.35,1.43,1.51,1.59,1.91,1.99,2.76,2.91,3.27,3.35,3.51,3.55,3.75,3.91,4.07,4.15,4.23,4.27,4.33,4.4,4.87,4.95,5.28] },
    r_n2_6: { src: 'voice/r_n2_6.mp3', who: 'r', lazy: 1, dur: 5.18, t: [0,0.15,0.23,0.32,0.4,0.47,0.56,1.04,1.11,1.36,1.4,1.46,1.52,1.92,2,2.3,2.62,2.96,3.04,3.12,3.27,3.52,3.68,3.83,3.93,4,4.04,4.09,4.16,4.63,4.71,5.05] },
    r_n2_7: { src: 'voice/r_n2_7.mp3', who: 'r', lazy: 1, dur: 5.74, t: [0.02,0.18,0.26,0.34,0.42,0.5,0.67,1.06,1.12,1.38,1.46,1.54,1.63,1.78,1.86,1.94,2.02,2.18,2.26,2.94,3.22,3.62,3.7,3.78,3.86,4.1,4.26,4.42,4.5,4.58,4.62,4.68,4.72,5.22,5.3,5.62] },
    r_n2_8: { src: 'voice/r_n2_8.mp3', who: 'r', lazy: 1, dur: 4.88, t: [0.02,0.18,0.22,0.28,0.34,0.5,0.62,0.98,1.08,1.3,1.38,1.46,1.49,1.85,1.88,2.4,2.54,2.9,2.98,3.06,3.1,3.3,3.38,3.62,3.7,3.78,3.82,3.88,3.93,4.34,4.42,4.76] },
    r_n2_9: { src: 'voice/r_n2_9.mp3', who: 'r', lazy: 1, dur: 5.44, t: [0.04,0.18,0.22,0.28,0.34,0.42,0.5,0.98,1.04,1.3,1.34,1.4,1.46,1.86,1.94,2.68,2.83,3.22,3.3,3.38,3.54,3.78,3.94,4.1,4.18,4.26,4.3,4.36,4.41,4.9,4.98,5.32] },
    r_n3: { src: 'voice/r_n3.mp3', who: 'r', lazy: 1, dur: 4.51, t: [0.05,0.21,0.29,0.37,0.41,0.61,0.69,0.77,0.89,1.33,1.41,1.73,1.78,1.97,2.01,2.07,2.13,2.22,2.37,2.73,2.82,2.93,3.01,3.25,3.28,3.37,3.41,3.49,3.53,4.05,4.13,4.39] },
    r_n4: { src: 'voice/r_n4.mp3', who: 'r', lazy: 1, dur: 1.42, t: [0.05,0.13,0.19,0.29,0.37,0.45,0.49,0.55,0.61,1.34] }
  };
  var GAIN = 0.85;
  var raw = {}, dec = {}, buf = {}, ctx = null, cur = null, lvl = 1;
  function bytes(id) {
    if (!raw[id]) raw[id] = fetch(CLIPS[id].src).then(function (r) { if (!r.ok) throw new Error('voice ' + id + ' ' + r.status); return r.arrayBuffer(); });
    return raw[id];
  }
  function decode(c, ab) {
    return new Promise(function (res, rej) {
      try { var p = c.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); } catch (e) { rej(e); }
    });
  }
  function one(id) {
    if (!dec[id]) dec[id] = bytes(id).then(function (ab) { return decode(ctx, ab); }).then(function (b) { buf[id] = b; return true; })
      .catch(function (e) { console.warn('HR.Voice', id, e && e.message || e); return false; });
    return dec[id];
  }
  var Voice = {
    clips: CLIPS,
    // start fetching and decoding every line that is not lazy (or the ones named). Safe to call again.
    load: function (c, ids) {
      if (c) ctx = c;
      if (!ctx || !window.fetch) return Promise.resolve(false);
      return Promise.all((ids || Object.keys(CLIPS).filter(function (k) { return !CLIPS[k].lazy; })).filter(function (k) { return CLIPS[k]; }).map(one));
    },
    has: function (id) { return !!(ctx && buf[id]); },
    // true once the line can be played, false if it is still not there after ms
    wait: function (id, ms) {
      if (!ctx || !CLIPS[id]) return Promise.resolve(false);
      return Promise.race([one(id), new Promise(function (r) { setTimeout(function () { r(false); }, ms || 0); })]);
    },
    // plays a line; returns { id, clip, time() seconds since it started, done() } or null
    play: function (id) {
      if (!this.has(id)) return null;
      try {
        this.stop(40);
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        var s = ctx.createBufferSource(), g = ctx.createGain(), t0 = ctx.currentTime + 0.03, h;
        s.buffer = buf[id]; g.gain.value = GAIN * lvl; s.connect(g); g.connect(ctx.destination); s.start(t0);
        h = { id: id, clip: CLIPS[id], src: s, gain: g, over: false,
          time: function () { return ctx.currentTime - t0; },
          done: function () { return h.over || ctx.currentTime - t0 >= s.buffer.duration; } };
        s.onended = function () { h.over = true; if (cur === h) cur = null; };
        cur = h; return h;
      } catch (e) { console.warn('HR.Voice.play', e); return null; }
    },
    stop: function (fadeMs) {
      var h = cur; cur = null; if (!h || h.over) return;
      try {
        var f = Math.max(0, fadeMs || 0) / 1000, t = ctx.currentTime;
        h.gain.gain.cancelScheduledValues(t); h.gain.gain.setValueAtTime(h.gain.gain.value, t); h.gain.gain.linearRampToValueAtTime(0.0001, t + f + 0.01);
        h.src.stop(t + f + 0.03);
      } catch (e) { /* already stopped */ }
      h.over = true;
    },
    // 0..1 on top of the line's own volume (the interview fades out with the white screen)
    level: function (k) {
      lvl = Math.max(0, Math.min(1, k == null ? 1 : k));
      if (cur && !cur.over) { try { cur.gain.gain.setTargetAtTime(GAIN * lvl, ctx.currentTime, 0.03); } catch (e) { /* */ } }
    },
    playing: function () { return !!(cur && !cur.done()); }
  };
  HR.Voice = Voice;
})();
