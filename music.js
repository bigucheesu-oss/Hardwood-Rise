/* Hardwood Rise — music (v23, Shine; tracks redone v46). One track at a time, crossfaded as the screens change.
   Tracks were made for the game with ElevenLabs Music v2.5 (original, instrumental). Files live in music/;
   prompts and takes are in music-src/elevenlabs-v2/PROMPTS.md (the old synth versions are in music-src/synth-v23/).
   HR.Music = { init(audioCtx), want(name|null), sting(name), mute(bool), kick(), now() }.
     want   the track that should be playing (title, draft, menu, liga, chosen). null fades to silence.
            Calls in the same moment collapse into the last one, so a screen that passes through another mode
            on its way somewhere does not start the wrong song.
     sting  a one-shot (the Dynamite tip-off opener): plays once over silence, then stays quiet.
   The music ducks under a recorded voice line (HR.Voice), pauses while the tab is hidden, and follows the mute button.
   No Web Audio, no files, or the browser refuses to play before a tap: the game just runs without music. */
(function () {
  'use strict';
  var HR = (window.HR = window.HR || {});
  var TRACKS = {
    title:  { src: 'music/title.mp3?v=2',  vol: 0.5,  loop: true },
    draft:  { src: 'music/draft.mp3?v=2',  vol: 0.3,  loop: true },
    menu:   { src: 'music/menu.mp3?v=2',   vol: 0.3,  loop: true },
    liga:   { src: 'music/liga.mp3?v=2',   vol: 0.42, loop: true },
    chosen: { src: 'music/chosen.mp3?v=2', vol: 0.4,  loop: true },
    tipoff: { src: 'music/tipoff.mp3?v=2', vol: 0.62, loop: false },
    crowd:  { src: 'music/crowd_bed.mp3?v=2', vol: 0.55, loop: true }   // v48 the park: the crowd round the 1v1
  };
  var MASTER = 0.85, DUCK = 0.38, FADE_IN = 1.1, FADE_OUT = 0.7;
  var ctx = null, bus = null, P = {}, cur = null, target = null, pend = 0, muted = false, duck = 1, hidden = false;

  function player(name) {
    if (P[name]) return P[name];
    var t = TRACKS[name]; if (!t) return null;
    var a = new Audio(); a.preload = 'auto'; a.loop = !!t.loop; a.src = t.src;
    var p = { name: name, a: a, t: t, g: null, on: false };
    if (ctx && bus) {
      try { var s = ctx.createMediaElementSource(a), g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(bus); p.g = g; }
      catch (e) { p.g = null; }
    }
    if (!p.g) a.volume = 0;
    a.addEventListener('ended', function () { if (!t.loop) { p.on = false; if (cur === p) cur = null; } });
    P[name] = p; return p;
  }
  function level(p, v, secs) {
    if (p.g) {
      var now = ctx.currentTime;
      p.g.gain.cancelScheduledValues(now); p.g.gain.setValueAtTime(p.g.gain.value, now);
      p.g.gain.linearRampToValueAtTime(v, now + Math.max(0.02, secs));
    } else {   // no Web Audio: step the element volume (iOS ignores this; it plays at full or not at all)
      var from = p.a.volume, t0 = performance.now(), ms = Math.max(20, secs * 1000);
      (function step() { var k = Math.min(1, (performance.now() - t0) / ms); try { p.a.volume = Math.max(0, Math.min(1, from + (v - from) * k)); } catch (e) {} if (k < 1) requestAnimationFrame(step); })();
    }
  }
  function busLevel(secs) {
    var v = muted ? 0 : MASTER * duck;
    if (bus) { var now = ctx.currentTime; bus.gain.cancelScheduledValues(now); bus.gain.setValueAtTime(bus.gain.value, now); bus.gain.linearRampToValueAtTime(v, now + (secs || 0.25)); }
    else Object.keys(P).forEach(function (k) { if (P[k].on) level(P[k], muted ? 0 : P[k].t.vol * duck, secs || 0.25); });
  }
  function start(p, fromTop) {
    if (fromTop) { try { p.a.currentTime = 0; } catch (e) {} }
    p.on = true;
    if (muted || hidden) return;   // it starts for real when sound comes back
    var go = p.a.play();
    if (go && go.catch) go.catch(function () { /* not allowed before a tap: kick() retries */ });
    level(p, p.t.vol, fromTop && !p.t.loop ? 0.05 : FADE_IN);
  }
  function stop(p, secs) {
    p.on = false; level(p, 0, secs == null ? FADE_OUT : secs);
    setTimeout(function () { if (!p.on) { try { p.a.pause(); } catch (e) {} } }, (secs == null ? FADE_OUT : secs) * 1000 + 80);
  }
  function apply() {
    pend = 0;
    if (!ctx) return;   // nothing can play before the first tap; init() applies the wish then
    var want = target === undefined ? null : target;
    if (cur && cur.name === want && cur.on) return;
    if (cur) stop(cur);
    cur = null;
    if (!want) return;
    var p = player(want); if (!p) return;
    cur = p;
    // a song that was playing before picks up where it left off; the menu loop should not restart on every screen
    start(p, !p.t.loop || p.a.ended);
  }

  var Music = {
    tracks: TRACKS,
    init: function (c) {
      if (ctx || !c) return;
      try { ctx = c; bus = c.createGain(); bus.gain.value = muted ? 0 : MASTER * duck; bus.connect(c.destination); } catch (e) { ctx = null; bus = null; }
      if (ctx && target) apply();
    },
    want: function (name) {
      target = name || null;
      if (!pend) pend = setTimeout(apply, 0);
    },
    sting: function (name) {
      target = null;
      if (!ctx) return;
      if (pend) { clearTimeout(pend); pend = 0; }
      if (cur) stop(cur, 0.35);
      var p = player(name); if (!p) return;
      cur = p; start(p, true);
    },
    mute: function (m) {
      m = !!m; if (m === muted) return; muted = m;
      busLevel(0.2);
      if (!muted && cur && cur.on) start(cur, false);
      if (muted) setTimeout(function () { if (muted) Object.keys(P).forEach(function (k) { try { P[k].a.pause(); } catch (e) {} }); }, 260);
    },
    // after the first tap (browsers block sound before one), and whenever the page comes back
    kick: function () {
      if (ctx && ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} }
      if (cur && cur.on && cur.a.paused && !muted && !hidden) start(cur, false);
    },
    now: function () { return cur && cur.on ? cur.name : null; },
    _state: function () { return cur ? { name: cur.name, on: cur.on, t: +cur.a.currentTime.toFixed(2), paused: cur.a.paused, gain: cur.g ? +cur.g.gain.value.toFixed(3) : null, duck: duck, muted: muted } : null; }
  };

  // duck under the commissioner and the rookie's recorded lines
  setInterval(function () {
    var V = HR.Voice, d = V && V.playing && V.playing() ? DUCK : 1;
    if (d !== duck) { duck = d; busLevel(d < 1 ? 0.18 : 0.6); }
  }, 120);
  document.addEventListener('visibilitychange', function () {
    hidden = document.hidden;
    if (hidden) Object.keys(P).forEach(function (k) { try { P[k].a.pause(); } catch (e) {} });
    else Music.kick();
  });

  HR.Music = Music;
})();
