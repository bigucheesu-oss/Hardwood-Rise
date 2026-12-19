// v47 Hardwood Rise: every off-day activity is its own little scene (Shine: "Make all the activities have there own like
// things, like not a popup but like workout makes you do like squats or bench in your team gym and your performance is
// how good the session is, or streaming shows you in your house and theres multiple choice ... all them should have
// there own little cutscene things").
//
// One engine, eleven scenes. A small pixel canvas (192x144, scaled up crisp) with its own painter per place, a text box,
// and three ways to play: a timing meter (tap in the green: reps, shots, swings, breaths, passes), a rhythm lane (tap on
// the beat: the studio, the dance floor) and choices (the stream chat, the film quiz, Coach, Mom, the barbershop
// debate). How it went comes back as perf { q 0..1, fx, text, ... } and HR.Days.doAct scales the activity with it; the
// workout runs HR.Sim.train with q. The result is shown in the scene itself, not in a popup.
//
//   HR.ActScene.has(id)                   -> true when the activity has a scene
//   HR.ActScene.play(ctx, id, arg)        ctx: { st, A (the off-day api), chipsHTML, esc }; arg: { pid, kind } for hangouts
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var W = 192, H = 144, OL = '#14101c';
  var SP = function () { return HR.Sprites; };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function shade(c, k) { c = String(c || '#000').replace('#', ''); if (c.length === 3) c = c.replace(/(.)/g, '$1$1'); var n = parseInt(c, 16) || 0, a = [n >> 16 & 255, n >> 8 & 255, n & 255]; return 'rgb(' + a.map(function (v) { return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)); }).join(',') + ')'; }

  // ---------------------------------------------------------------- CSS
  var CSS_DONE = false;
  function css() {
    if (CSS_DONE) return; CSS_DONE = true;
    var s = document.createElement('style');
    s.textContent = [
      '.as{background:#07061a;display:flex;flex-direction:column}',
      '.as-pic{position:relative;flex:none;width:100%;aspect-ratio:4/3;max-height:52vh;display:flex;justify-content:center;background:#07061a;overflow:hidden}',
      '.as-pic canvas{height:100%;max-width:100%;aspect-ratio:4/3;image-rendering:pixelated;display:block}',
      '.as-pic .ttl{position:absolute;left:8px;top:calc(var(--sat,0px) + 8px);font:8px/1.4 var(--hd);color:#fff;background:rgba(10,8,24,.8);padding:6px 8px;border:2px solid var(--teal,#2ec4b6);max-width:70%;z-index:2}',
      '.as-hud{position:absolute;inset:0;pointer-events:none;z-index:2}',
      // v48 the 3D moments (the team gym, the stream): a taller picture, the 2D canvas out of the way
      '.as-pic.d3{aspect-ratio:auto;height:58vh;max-height:none}', '.as-pic.d3>canvas:first-child{visibility:hidden}',
      '.as-rep{position:absolute;left:0;right:0;bottom:10px;text-align:center;font:12px/1.3 var(--hd);color:#fff;text-shadow:0 2px 0 #000,0 0 8px rgba(0,0,0,.8)}',
      '.as-rep b{display:block;font-size:20px;color:#ffd23f;animation:asPop .5s steps(4)}.as-rep b.ok{color:#7af0a8}.as-rep b.bad{color:#ff7a6a}',
      '.sx-chat{position:absolute;right:0;top:0;bottom:0;width:41%;background:linear-gradient(90deg,rgba(8,6,18,.35),rgba(8,6,18,.82));border-left:1px solid rgba(142,75,199,.5);display:flex;flex-direction:column}',
      '.sx-h{font:7px/1 var(--hd);color:#c79bff;padding:calc(var(--sat,0px) + 10px) 6px 6px;border-bottom:1px solid rgba(142,75,199,.4)}',
      '.sx .as-chat{position:static;flex:1;width:auto;padding:4px;font-size:11px}', '.sx .as-chat i{background:none;border-left-color:transparent;padding:1px 2px}',
      '.sx-bot{position:absolute;left:6px;bottom:8px;display:flex;gap:6px;font:8px/1 var(--hd);color:#fff}.sx-live{background:#e8423a;padding:4px 5px}.sx-v{background:rgba(10,8,24,.8);padding:4px 5px}',
      '.sx-al{position:absolute;left:6px;right:43%;top:calc(var(--sat,0px) + 44px);text-align:center}',
      '.sx-al div{display:inline-block;background:rgba(10,8,24,.9);border:2px solid;padding:6px 8px;font:600 12px/1.25 var(--bd);color:#fff;max-width:100%}.sx-al small{display:block;font:7px/1.4 var(--hd);margin-bottom:3px}',
      '.sx-al.on div{animation:asPop .45s steps(4)}',
      '@keyframes asPop{0%{transform:scale(1.6);opacity:0}100%{transform:scale(1);opacity:1}}',
      '.as-chat{position:absolute;right:4px;top:calc(var(--sat,0px) + 40px);bottom:6px;width:31%;display:flex;flex-direction:column;justify-content:flex-end;gap:3px;overflow:hidden;font:600 11px/1.15 var(--bd);color:#fff}',
      '.as-chat i{font-style:normal;background:rgba(10,8,24,.72);padding:2px 4px;border-left:2px solid #8e4bc7;animation:asIn .25s steps(3)}',
      '.as-chat i b{color:#ffd23f;font-weight:700}',
      '.as-live{position:absolute;left:6px;bottom:6px;font:8px var(--hd);color:#fff;background:#e8423a;padding:3px 5px}',
      '.as-score{position:absolute;right:8px;top:calc(var(--sat,0px) + 8px);font:9px/1.4 var(--hd);color:#ffd23f;background:rgba(10,8,24,.8);padding:5px 7px;z-index:2}',
      '@keyframes asIn{from{opacity:0;transform:translateX(10px)}to{opacity:1;transform:none}}',
      '.as-box{flex:1;min-height:0;display:flex;flex-direction:column;padding:12px 12px calc(var(--sab,0px) + 12px);gap:10px;overflow-y:auto}',
      '.as-line{font:600 18px/1.35 var(--bd);color:var(--ink,#fff);padding:12px 12px 22px;background:var(--panel,#1a1630);border:2px solid var(--deep,#0a0818);box-shadow:inset 0 0 0 2px var(--line,#3a3460);min-height:76px;cursor:pointer;position:relative}',
      '.as-line.nar{font-style:italic;color:#d8d4f0} .as-line small{display:block;font:8px/1 var(--hd);margin-bottom:8px;color:var(--teal,#2ec4b6);font-style:normal}',
      '.as-line .more{position:absolute;right:10px;bottom:8px;font:8px var(--hd);color:var(--dim,#9d97c9)}',
      '.as-ch{display:flex;flex-direction:column;gap:8px} .as-ch .q{font:600 17px/1.3 var(--bd);color:var(--ink,#fff);margin-bottom:2px}',
      '.as-ch .btn{justify-content:flex-start;text-align:left;font:600 16px/1.2 var(--bd);text-transform:none;min-height:50px;padding:8px 12px}',
      '.as-ch .btn small{display:block;font:500 12px/1.2 var(--bd);color:var(--dim,#9d97c9);margin-top:2px}',
      '.as-mt{display:flex;flex-direction:column;gap:10px;align-items:stretch}',
      '.as-mt .lb{display:flex;justify-content:space-between;font:9px/1.4 var(--hd);color:var(--dim,#9d97c9)} .as-mt .lb b{color:#ffd23f;font-weight:400}',
      '.as-bar{position:relative;height:34px;background:#1a1630;border:3px solid #0a0818;box-shadow:inset 0 0 0 2px #3a3460}',
      '.as-bar .z{position:absolute;top:0;bottom:0;background:#2fae63}.as-bar .z i{position:absolute;top:0;bottom:0;left:30%;right:30%;background:#7af0a8}',
      '.as-bar .m{position:absolute;top:-6px;bottom:-6px;width:5px;margin-left:-2px;background:#fff;box-shadow:0 0 0 2px #0a0818}',
      '.as-lane{position:relative;height:46px;background:#1a1630;border:3px solid #0a0818;box-shadow:inset 0 0 0 2px #3a3460;overflow:hidden}',
      '.as-lane .hit{position:absolute;left:18%;top:0;bottom:0;width:6px;margin-left:-3px;background:#ffd23f}',
      '.as-lane .n{position:absolute;top:8px;width:26px;height:26px;margin-left:-13px;background:#ff5aa8;box-shadow:inset -3px -3px 0 rgba(0,0,0,.3),0 0 0 2px #0a0818}',
      '.as-lane .n.ok{background:#7af0a8}.as-lane .n.miss{background:#5a5470}',
      '.as-tap{min-height:64px;font-size:16px}',
      '.as-fb{text-align:center;font:10px/1.4 var(--hd);min-height:14px;color:#7af0a8}.as-fb.bad{color:#ff7a6a}.as-fb.ok{color:#ffd23f}',
      '.as-res{text-align:center;display:flex;flex-direction:column;gap:10px}',
      '.as-res .hd{font:14px/1.4 var(--hd);color:#ffd23f} .as-res p{font:600 16px/1.35 var(--bd);color:var(--ink,#fff);margin:0}',
      '.as-grade{font:22px/1.2 var(--hd);color:#7af0a8}.as-grade.c{color:#ffd23f}.as-grade.d{color:#ff7a6a}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------- the engine
  function open(ctx, title) {
    css();
    var el = document.createElement('div'); el.className = 'od-ov as';
    el.innerHTML = '<div class="as-pic"><canvas width="' + W + '" height="' + H + '"></canvas><div class="ttl">' + esc(title) + '</div><div class="as-hud"></div></div><div class="as-box"></div>';
    (ctx.A.app ? ctx.A.app() : document.body).appendChild(el);
    var cv = el.querySelector('canvas'), g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    var P = HR.DatePOV && HR.DatePOV.P ? HR.DatePOV.P(g) : null;
    var E = { el: el, cv: cv, g: g, p: P, box: el.querySelector('.as-box'), hud: el.querySelector('.as-hud'), pic: el.querySelector('.as-pic'), t: 0, draw: null, alive: true, pops: [], pov: null };
    var last = 0;
    function loop(ts) {
      if (!E.alive) return; requestAnimationFrame(loop);
      if (!el.isConnected) { E.alive = false; return; }
      var dt = last ? Math.min(0.1, (ts - last) / 1000) : 1 / 30; if (dt < 1 / 34) return; last = ts; E.t += dt;
      if (E.draw && !E.pov) { try { g.setTransform(1, 0, 0, 1, 0, 0); E.draw(g, P, E.t, dt); drawPops(E, dt); } catch (e) { if (window.console) console.warn('actscene', e); E.draw = null; } }
    }
    requestAnimationFrame(loop);
    E.ends = []; E.close = function () { E.alive = false; if (E.pov) E.pov.stop(); E.ends.forEach(function (f) { try { f(); } catch (e) {} }); el.remove(); };
    E.sfx = function (k) { try { ctx.A.Snd.play(k); } catch (e) {} };
    // one line of text; tap to go on
    E.say = function (text, who) {
      return new Promise(function (res) {
        E.box.innerHTML = '<div class="as-line ' + (who ? 'who' : 'nar') + '">' + (who ? '<small>' + esc(who) + '</small>' : '') + esc(text) + '<span class="more">TAP ▸</span></div>';
        E.box.firstChild.addEventListener('click', function () { E.sfx('tap'); res(); });
      });
    };
    // a choice: opts [{ t, sub }]; resolves the index
    E.choose = function (q, opts) {
      return new Promise(function (res) {
        E.box.innerHTML = '<div class="as-ch">' + (q ? '<div class="q">' + esc(q) + '</div>' : '') + opts.map(function (o, i) { return '<button class="btn" data-i="' + i + '">' + esc(o.t) + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</button>'; }).join('') + '</div>';
        E.box.querySelectorAll('[data-i]').forEach(function (b) { b.addEventListener('click', function () { E.sfx('tap'); res(+b.dataset.i); }); });
      });
    };
    // the timing meter: a marker sweeps the bar, tap while it is in the green. o: { label, rounds, speed (sweeps/s),
    // zone (0..1 width), tap, onHit(q, i) -> Promise, unit }. Resolves { q (average), hits [] }
    E.meter = function (o) {
      return new Promise(function (res) {
        var rounds = o.rounds || 6, hits = [], i = 0, x = 0, dir = 1, z0 = 0.4, zw = o.zone || 0.24, sp = o.speed || 0.8, busy = false, idle = 0, done = false;
        E.box.innerHTML = '<div class="as-mt"><div class="lb"><span>' + esc(o.label || 'TAP IN THE GREEN') + '</span><b class="ct"></b></div><div class="as-bar"><div class="z"><i></i></div><div class="m"></div></div><div class="as-fb"></div><button class="btn big gold as-tap">' + esc(o.tap || 'TAP') + '</button></div>';
        var bar = E.box.querySelector('.as-bar'), zEl = bar.querySelector('.z'), mEl = bar.querySelector('.m'), fb = E.box.querySelector('.as-fb'), ct = E.box.querySelector('.ct');
        var place = function () { z0 = 0.1 + Math.random() * (0.8 - zw); zEl.style.left = (z0 * 100) + '%'; zEl.style.width = (zw * 100) + '%'; ct.textContent = (o.unit || 'ROUND') + ' ' + (i + 1) + '/' + rounds; };
        place();
        var lt = 0;
        var tick = function (ts) {
          if (done || !E.alive) return; requestAnimationFrame(tick);
          var dt = lt ? Math.min(0.05, (ts - lt) / 1000) : 0; lt = ts;
          if (!busy) { x += dir * sp * 2 * dt; if (x > 1) { x = 1; dir = -1; } if (x < 0) { x = 0; dir = 1; } idle += dt; if (idle > 6) press(); }
          mEl.style.left = (x * 100) + '%';
        };
        requestAnimationFrame(tick);
        var press = function () {
          if (busy || done) return; busy = true; idle = 0;
          var c = z0 + zw / 2, d = Math.abs(x - c) / (zw / 2), q = d <= 0.4 ? 1 : d <= 1 ? 0.65 : d <= 1.6 ? 0.25 : 0;
          hits.push(q); fb.className = 'as-fb ' + (q >= 1 ? '' : q > 0.5 ? 'ok' : 'bad'); fb.textContent = q >= 1 ? 'PERFECT' : q > 0.5 ? 'GOOD' : q > 0 ? 'SLOPPY' : 'MISS';
          E.sfx(q >= 1 ? 'swish' : q > 0.5 ? 'tap' : 'bad');
          Promise.resolve(o.onHit ? o.onHit(q, i) : wait(400)).then(function () {
            i++; if (i >= rounds) { done = true; res({ q: hits.reduce(function (a, b) { return a + b; }, 0) / hits.length, hits: hits }); return; }
            sp *= o.accel || 1.06; place(); busy = false; fb.textContent = '';
          });
        };
        E.box.querySelector('.as-tap').addEventListener('pointerdown', function (e) { e.preventDefault(); press(); });
      });
    };
    // the rhythm lane: notes slide to the line; tap on it. o: { label, notes, bpm, onHit(q) }. Resolves { q, hits }
    E.rhythm = function (o) {
      return new Promise(function (res) {
        var n = o.notes || 10, beat = 60 / (o.bpm || 100), t0 = null, hits = [], notes = [], done = false, travel = 1.6;
        E.box.innerHTML = '<div class="as-mt"><div class="lb"><span>' + esc(o.label || 'TAP ON THE BEAT') + '</span><b class="ct">0/' + n + '</b></div><div class="as-lane"><div class="hit"></div></div><div class="as-fb"></div><button class="btn big gold as-tap">' + esc(o.tap || 'TAP') + '</button></div>';
        var lane = E.box.querySelector('.as-lane'), fb = E.box.querySelector('.as-fb'), ct = E.box.querySelector('.ct');
        for (var k = 0; k < n; k++) { var d = document.createElement('i'); d.className = 'n'; lane.appendChild(d); notes.push({ el: d, at: 1.2 + k * beat * (k % 4 === 3 ? 1.5 : 1) + (k >= 4 ? beat * 0.5 : 0), q: null }); }
        var judge = function (nt, q) { nt.q = q; hits.push(q); nt.el.className = 'n ' + (q > 0 ? 'ok' : 'miss'); fb.className = 'as-fb ' + (q >= 1 ? '' : q > 0 ? 'ok' : 'bad'); fb.textContent = q >= 1 ? 'PERFECT' : q > 0 ? 'GOOD' : 'MISS'; ct.textContent = hits.length + '/' + n; if (o.onHit) o.onHit(q); };
        var tick = function (ts) {
          if (done || !E.alive) return; requestAnimationFrame(tick);
          if (t0 == null) t0 = ts; var t = (ts - t0) / 1000;
          notes.forEach(function (nt) { var u = (nt.at - t) / travel; nt.el.style.left = (18 + u * 82) + '%'; nt.el.style.opacity = u < -0.2 ? 0 : 1; if (nt.q == null && t - nt.at > 0.28) judge(nt, 0); });
          if (hits.length >= n) { done = true; setTimeout(function () { res({ q: hits.reduce(function (a, b) { return a + b; }, 0) / n, hits: hits }); }, 400); }
        };
        requestAnimationFrame(tick);
        E.box.querySelector('.as-tap').addEventListener('pointerdown', function (e) {
          e.preventDefault(); if (t0 == null) return; var t = (performance.now() - t0) / 1000, best = null;
          notes.forEach(function (nt) { if (nt.q == null && (!best || Math.abs(nt.at - t) < Math.abs(best.at - t))) best = nt; });
          if (!best) return; var d = Math.abs(best.at - t); if (d > 0.4) return;
          judge(best, d < 0.09 ? 1 : d < 0.2 ? 0.6 : 0); E.sfx(d < 0.2 ? 'tap' : 'bad');
        });
      });
    };
    // the result, in the scene. r: { title, grade, text, fx (chips), btn }
    E.result = function (r) {
      return new Promise(function (res) {
        var gq = r.q, gr = gq == null ? '' : gq >= 0.85 ? 'A' : gq >= 0.65 ? 'B' : gq >= 0.4 ? 'C' : 'D', gw = gq == null ? '' : gq >= 0.85 ? 'GREAT SESSION' : gq >= 0.65 ? 'GOOD SESSION' : gq >= 0.4 ? 'OKAY SESSION' : 'ROUGH SESSION';
        E.box.innerHTML = '<div class="as-res"><div class="hd">' + esc(r.title || '') + '</div>' + (gr ? '<div class="as-grade ' + (gr === 'C' ? 'c' : gr === 'D' ? 'd' : '') + '">' + gr + ' · ' + (r.gw || gw) + '</div>' : '') + '<p>' + esc(r.text || '') + '</p>' + (ctx.chipsHTML ? ctx.chipsHTML(r.fx || []) : '') + '<button class="btn big gold">' + esc(r.btn || 'DONE') + '</button></div>';
        E.box.querySelector('button').addEventListener('click', function () { E.sfx('tap'); res(); });
      });
    };
    E.pop = function (x, y, kind, c, n) { var q = null; for (var i = 0; i < (n || 1); i++) { q = { x: x, y: y, vx: kind === 'txt' ? 0 : (Math.random() - 0.5) * 24, vy: kind === 'txt' ? -10 : -14 - Math.random() * 18, t: 0, life: 1 + Math.random() * 0.6, kind: kind, c: c }; E.pops.push(q); } return q; };
    E.chat = function (who, text, hi) {
      var c = E.hud.querySelector('.as-chat'); if (!c) return;
      var i = document.createElement('i'); i.innerHTML = '<b>' + esc(who) + '</b> ' + esc(text); if (hi) i.style.borderLeftColor = hi; c.appendChild(i); while (c.children.length > 9) c.removeChild(c.firstChild);
    };
    return E;
  }
  function drawPops(E, dt) {
    var p = E.p, g = E.g; if (!p) return;
    E.pops = E.pops.filter(function (q) { q.t += dt; return q.t < q.life; });
    E.pops.forEach(function (q) {
      var x = q.x + q.vx * q.t, y = q.y + q.vy * q.t + (q.kind === 'cash' || q.kind === 'sweat' ? 40 * q.t * q.t : 0); g.globalAlpha = Math.max(0, 1 - q.t / q.life);
      if (q.kind === 'heart') p.heart(x, y, q.c || '#ff5aa8'); else if (q.kind === 'star') p.star(x, y, q.c || '#fff4c0', 2);
      else if (q.kind === 'note') { p.r(x, y - 6, 1, 7, q.c || '#fff4c0'); p.r(x - 2, y, 3, 2, q.c || '#fff4c0'); p.r(x + 1, y - 6, 3, 1, q.c || '#fff4c0'); }
      else if (q.kind === 'sweat') p.r(x, y, 1, 2, '#9ad8ff'); else if (q.kind === 'cash') { p.r(x - 3, y - 2, 7, 4, '#4aa85a'); p.r(x - 1, y - 1, 3, 2, '#e8f4e0'); }
      else if (q.kind === 'txt') { g.fillStyle = q.c || '#ffd23f'; g.font = 'bold 9px monospace'; g.textAlign = 'center'; g.fillText(q.s || '', Math.round(x), Math.round(y)); g.textAlign = 'left'; }
      g.globalAlpha = 1;
    });
  }

  // ---------------------------------------------------------------- people
  function spr(look, kit, pose, f, seat, opt) {
    var S0 = SP(); if (!S0) return null;
    try { return seat ? S0.seated(look, kit, pose, f || 0, seat, opt) : S0.player(look, kit, pose, f || 0); } catch (e) { return null; }
  }
  // a sprite standing on (x, yb), s times its size
  function put(g, c, x, yb, s, flip, alpha) {
    if (!c) return; var w = Math.round(c.width * s), h = Math.round(c.height * s);
    if (alpha != null) g.globalAlpha = alpha;
    if (flip) { g.save(); g.translate(Math.round(x + w / 2), Math.round(yb - h)); g.scale(-1, 1); g.drawImage(c, 0, 0, w, h); g.restore(); }
    else g.drawImage(c, Math.round(x - w / 2), Math.round(yb - h), w, h);
    if (alpha != null) g.globalAlpha = 1;
  }
  function dims(look) { var S0 = SP(); try { return S0.bodyDims(look); } catch (e) { return { hipY: 30, shY: 16, headTop: 0, sx: 7 }; } }
  function myLook(st) { return HR.Designer && HR.Designer.street ? HR.Designer.street(st.player.look) : Object.assign({}, st.player.look, { casual: true }); }
  function myKit(ctx) { var t = ctx.A.myTeam ? ctx.A.myTeam() : null; return { primary: t ? t.primary : '#c4302b', secondary: t ? t.secondary : '#ffffff', number: ctx.st.player.number || '' }; }
  var WHITE_KIT = { primary: '#ffffff', secondary: '#ffffff', number: '' };
  function ball(p, x, y) { p.disc(x, y, 4, OL); p.disc(x, y, 3, '#e8772e'); p.r(x - 3, y, 7, 1, '#7a3a12'); p.r(x, y - 3, 1, 7, '#7a3a12'); p.r(x - 2, y - 2, 1, 1, '#f8b070'); }

  // ---------------------------------------------------------------- places (painted once, cached)
  var BG = {};
  function bg(key, paint) { if (BG[key]) return BG[key]; var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d'); g.imageSmoothingEnabled = false; var p = HR.DatePOV.P(g); try { paint(g, p); } catch (e) { if (window.console) console.warn('bg', key, e); } BG[key] = c; return c; }
  function noise(g, x, y, w, h, n, cols) { for (var i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(Math.round(x + Math.random() * w), Math.round(y + Math.random() * h), 1, 1); } }
  function gymBG(team) {
    return bg('gym:' + team.primary + team.secondary, function (g, p) {
      p.r(0, 0, W, 96, '#2a2834'); p.r(0, 18, W, 10, team.primary); p.r(0, 28, W, 2, team.secondary);
      for (var x = 0; x < W; x += 24) p.r(x, 30, 1, 66, '#22202c');
      p.r(10, 36, 66, 40, '#8aa0b8'); p.r(12, 38, 62, 36, '#a8c0d8'); p.r(14, 40, 18, 2, '#d8e8f4');   // the mirror
      p.r(118, 40, 64, 6, '#3a3844'); for (var i = 0; i < 6; i++) { p.disc(124 + i * 10, 52, 4, '#18161e'); p.disc(124 + i * 10, 52, 2, '#4a4858'); }   // dumbbells
      p.r(118, 60, 64, 3, '#3a3844');
      var lg = null; try { lg = SP().logo(team); } catch (e) { lg = null; } if (lg) g.drawImage(lg, 88, 32, 24, 24);
      p.r(0, 96, W, 48, '#1c1b22'); noise(g, 0, 96, W, 48, 500, ['#26252e', '#141318', '#2e2d38']); p.r(0, 96, W, 1, '#3a3844');
      p.quad([[40, 116], [152, 116], [168, 140], [24, 140]], '#2a2934');   // the lifting platform
      p.r(40, 116, 112, 1, '#4a4858');
    });
  }
  function roomBG() {
    return bg('room', function (g, p) {
      p.r(0, 0, W, 104, '#3a3048'); for (var x = 0; x < W; x += 16) p.r(x, 0, 1, 104, '#342a42');
      p.r(120, 14, 60, 44, '#1a1430'); p.r(122, 16, 56, 40, '#2a2458'); noise(g, 122, 16, 56, 26, 40, ['#ffd23f', '#f4f1ff']); for (var b = 0; b < 6; b++) p.r(124 + b * 9, 34 - (b % 3) * 5, 7, 22 + (b % 3) * 5, '#141030');
      p.r(120, 35, 60, 2, '#1a1430'); p.r(149, 14, 2, 44, '#1a1430');
      p.r(0, 104, W, 40, '#5a3a2a'); for (var y = 106; y < H; y += 5) p.r(0, y, W, 1, '#4e3224');
      p.r(14, 30, 30, 20, '#e8c070'); p.r(16, 32, 26, 16, '#5a8ab0');   // a framed print
    });
  }
  function screenBG() {   // the film room: dark seats, the projector screen with a half court on it
    return bg('film', function (g, p) {
      p.r(0, 0, W, H, '#0e0c18'); p.r(26, 8, 140, 84, '#e8e4dc'); p.r(28, 10, 136, 80, '#c88a4a');
      for (var y = 12; y < 90; y += 4) p.r(28, y, 136, 1, '#b87a3a');
      g.strokeStyle = '#f4f0ea'; g.lineWidth = 1; g.strokeRect(30.5, 12.5, 132, 76); p.r(84, 12, 24, 30, '#d86a4a'); g.strokeRect(84.5, 12.5, 24, 30); g.beginPath(); g.arc(96, 13, 40, 0.15, Math.PI - 0.15); g.stroke();
      p.r(92, 13, 8, 2, '#f4f0ea'); p.disc(96, 18, 3, '#e8772e');
      for (var r = 0; r < 3; r++) for (var x = 0; x < W; x += 22) { p.r(x + 2 + r * 6, 104 + r * 14, 18, 12, '#2a2440'); p.r(x + 2 + r * 6, 104 + r * 14, 18, 3, '#3a3458'); }
    });
  }
  function spaBG() {
    return bg('spa', function (g, p) {
      p.r(0, 0, W, H, '#dfe8ec'); for (var y = 0; y < 100; y += 8) for (var x = (y / 8 % 2) * 8; x < W; x += 16) p.r(x, y, 15, 7, '#e8f0f4');
      for (y = 0; y < 100; y += 8) p.r(0, y + 7, W, 1, '#c8d4da');
      p.r(0, 100, W, 44, '#b8c8d0'); p.r(130, 24, 50, 40, '#f4f8fa'); p.r(134, 28, 42, 6, '#9ad8ff'); g.fillStyle = '#5a8aa8'; g.font = 'bold 8px monospace'; g.fillText('3°C', 145, 50);
      p.quad([[34, 92], [158, 92], [170, 134], [22, 134]], '#8a9aa4'); p.quad([[38, 96], [154, 96], [164, 130], [28, 130]], '#5ac0e8');
    });
  }
  function studioBG() {
    return bg('studio', function (g, p) {
      p.r(0, 0, W, H, '#1e1828'); for (var y = 0; y < 110; y += 10) for (var x = (y / 10 % 2) * 10; x < W; x += 20) { p.r(x, y, 9, 9, '#2a2236'); p.r(x + 1, y + 1, 7, 7, '#322a40'); }
      p.r(110, 14, 74, 46, '#0a0810'); p.r(112, 16, 70, 42, '#1a2a3a'); p.r(112, 48, 70, 10, '#2a2a34'); for (var i = 0; i < 12; i++) p.r(114 + i * 5, 50, 3, 3, ['#ff5a4e', '#2ec4b6', '#ffd23f'][i % 3]);
      p.r(0, 110, W, 34, '#14101c');
    });
  }
  function recBG() {
    return bg('rec', function (g, p) {
      p.r(0, 0, W, 92, '#d8c8a8'); p.r(0, 40, W, 6, '#3a6df0'); p.r(0, 46, W, 2, '#ffd23f');
      g.fillStyle = '#3a6df0'; g.font = 'bold 8px monospace'; g.fillText('EASTSIDE REC', 8, 34);
      p.r(150, 8, 34, 24, '#f4f4f4'); p.r(150, 8, 34, 1, OL); p.r(162, 18, 10, 8, '#e8423a'); p.r(160, 30, 14, 2, '#e8772e');
      p.r(0, 92, W, 52, '#c88a4a'); for (var y = 96; y < H; y += 6) p.r(0, y, W, 1, '#b87a3a'); p.r(0, 92, W, 1, '#a86a2a');
    });
  }
  function golfBG() {
    return bg('golf', function (g, p) {
      var sky = ['#5a9ad8', '#7ab4e8', '#a8d0f0']; for (var i = 0; i < 3; i++) p.r(0, i * 20, W, 20, sky[i]);
      p.ell(40, 20, 14, 5, '#f4f8fa'); p.ell(130, 14, 18, 5, '#f4f8fa');
      p.r(0, 56, W, 10, '#3a7a3a'); for (var x = 0; x < W; x += 9) p.disc(x, 58, 5, '#2a6a2a');
      p.r(0, 66, W, 78, '#4aa84a'); for (var y = 70; y < H; y += 8) p.r(0, y, W, 4, '#52b052');
      p.ell(150, 74, 22, 5, '#6ac86a'); p.r(150, 52, 1, 22, '#f4f4f4'); p.r(151, 52, 9, 6, '#e8423a'); p.r(149, 73, 3, 1, '#141414');
      p.ell(40, 130, 26, 8, '#5ab85a');
    });
  }
  function clubBG() {
    return bg('club', function (g, p) {
      p.r(0, 0, W, H, '#0a0614'); for (var i = 0; i < 26; i++) p.disc(Math.random() * W, Math.random() * 60, 1, ['#ff5aa8', '#2ec4b6', '#ffd23f', '#8e4bc7'][i % 4]);
      p.r(60, 8, 72, 20, '#1a1028'); p.r(62, 10, 68, 16, '#2a1a40'); g.fillStyle = '#ff5aa8'; g.font = 'bold 9px monospace'; g.fillText('V I P', 84, 21);
      p.r(0, 108, W, 36, '#16101e'); for (var x = 0; x < W; x += 16) for (var y = 108; y < H; y += 12) p.r(x + (y / 12 % 2) * 8, y, 8, 6, '#1e1630');
    });
  }
  function lanesBG() {
    return bg('lanes', function (g, p) {
      p.r(0, 0, W, H, '#140e2a'); p.r(0, 0, W, 30, '#1e1440'); for (var i = 0; i < 8; i++) p.r(i * 26, 4, 20, 14, ['#ff5aa8', '#2ec4b6', '#ffd23f'][i % 3]);
      p.quad([[80, 34], [112, 34], [170, H], [22, H]], '#d8a868'); for (var k = 0; k < 6; k++) { var u = k / 6; p.r(lerp(80, 22, u) + 4, lerp(34, H, u), lerp(32, 148, u) - 8, 1, '#c89858'); }
      p.quad([[74, 34], [80, 34], [22, H], [6, H]], '#2a2440'); p.quad([[112, 34], [118, 34], [186, H], [170, H]], '#2a2440');
      p.r(78, 24, 36, 10, '#0a0614');
    });
  }
  function parkBG() {
    return bg('park', function (g, p) {
      p.r(0, 0, W, 50, '#8ac0e8'); p.r(0, 34, W, 18, '#5a8a4a'); for (var x = 0; x < W; x += 6) p.disc(x + 3, 36, 4, '#4a7a3a');
      for (x = 0; x < W; x += 8) { p.r(x, 40, 1, 40, '#8a8a94'); } for (var y = 40; y < 80; y += 6) p.r(0, y, W, 1, 'rgba(138,138,148,0.6)');
      p.r(0, 80, W, 64, '#3a6a8a'); p.r(0, 80, W, 1, '#f4f4f4'); g.strokeStyle = '#f4f4f4'; g.beginPath(); g.arc(160, 80, 50, Math.PI / 2, Math.PI); g.stroke();
      p.r(166, 16, 22, 16, '#f4f4f4'); p.r(170, 22, 8, 6, '#e8423a'); p.r(168, 30, 12, 2, '#e8772e'); p.r(176, 32, 2, 48, '#5a5a64');
    });
  }
  function shopBG() {
    return bg('barber', function (g, p) {
      p.r(0, 0, W, 100, '#e8e0d0'); p.r(0, 60, W, 40, '#2a5a8a'); for (var x = 0; x < W; x += 8) p.r(x, 60, 1, 40, '#1e4a7a');
      p.r(16, 10, 160, 40, '#a8c0d0'); p.r(18, 12, 156, 36, '#c8dce8'); p.r(20, 14, 20, 2, '#f4f8fa');
      for (var i = 0; i < 4; i++) { p.r(6 + i * 3, 0, 2, 56, i % 2 ? '#e8423a' : '#f4f4f4'); }
      p.r(0, 100, W, 44, '#f4f0ea'); for (var y = 100; y < H; y += 8) for (x = (y / 8 % 2) * 8; x < W; x += 16) p.r(x, y, 8, 8, '#2a2a34');
    });
  }

  // ---------------------------------------------------------------- the scenes
  var SC = {};

  // THE WORKOUT: the team gym. Squats, bench, slides, form shooting, cone dribbling; every rep is a tap.
  var EX = [
    { g: 'Finishing', n: 'Squats', sub: 'Legs for the finish: layups, dunks, strength inside', a: 'squat', unit: 'REP' },
    { g: 'Rebounding', n: 'Bench press', sub: 'Upper body for the glass: rebounding', a: 'bench', unit: 'REP' },
    { g: 'Defence', n: 'Defensive slides', sub: 'Feet for defense: on-ball, help, steals, blocks', a: 'slide', unit: 'SLIDE' },
    { g: 'Shooting', n: 'Form shooting', sub: 'Mid-range, threes, free throws', a: 'shoot', unit: 'SHOT' },
    { g: 'Playmaking', n: 'Cone dribbling', sub: 'Handle and passing', a: 'drib', unit: 'RUN' }
  ];
  // the 3D gym: pick the work, the room moves you there, every tap of the meter is one rep you watch happen
  var TRAIN_SAY = function (a, spot) { return pick({ squat: ['Two plates a side. Chalk up. Every rep has to be deep.', 'The strength coach loads the bar and stands behind you. "All the way down."'], bench: [(spot ? spot.first : 'A teammate') + ' spots you. "Eight clean reps. I\'m not touching it."', 'Bench day. The whole weight room is pretending not to watch.'], slide: ['Cone to cone, low, quick feet. The coach has a stopwatch.', 'Defensive slides until your legs burn. Stay low.'], shoot: ['Form shooting: elbow in, hold the follow-through. Every shot has to be pure.', 'Just you, a rack of balls and the rim. Find your release.'], drib: ['Five cones, game speed, no looking down.', 'Cone dribbling at game speed. Keep it tight.'] }[a]); };
  async function train3D(E, ctx, G3, st, list, spot) {
    E.ends.push(function () { G3.stop(); });
    var hud = document.createElement('div'); hud.className = 'as-rep'; E.hud.appendChild(hud);
    var i = await E.choose('The team gym. What are you working on today?', list.map(function (x) { return { t: x.n, sub: x.sub }; }));
    var ex = list[i]; G3.drill(ex.a);
    await E.say(TRAIN_SAY(ex.a, spot));
    var n = ex.a === 'shoot' ? 7 : 8, made = 0;
    hud.innerHTML = ex.unit + ' 0/' + n;
    var r = await E.meter({ label: 'TAP WHEN THE MARKER IS IN THE GREEN', rounds: n, speed: 0.75, zone: 0.24, unit: ex.unit, tap: { squat: 'DRIVE UP', bench: 'PRESS', slide: 'SLIDE', shoot: 'SHOOT', drib: 'GO' }[ex.a],
      onHit: function (q, k) {
        if (ex.a === 'shoot' && q >= 0.6) made++;
        var word = ex.a === 'shoot' ? (q >= 1 ? 'SWISH' : q >= 0.6 ? 'BUCKET' : q > 0 ? 'OFF THE RIM' : 'AIRBALL') : (q >= 1 ? 'PERFECT REP' : q >= 0.6 ? 'GOOD REP' : q > 0 ? (ex.a === 'squat' || ex.a === 'bench' ? 'GRINDER' : 'SLOPPY') : (ex.a === 'bench' ? 'SPOTTER!' : 'MISSED IT'));
        var rep = G3.rep(q);
        return rep.then(function () { hud.innerHTML = '<b class="' + (q >= 1 ? '' : q >= 0.6 ? 'ok' : 'bad') + '">' + word + '</b>' + ex.unit + ' ' + (k + 1) + '/' + n + (ex.a === 'shoot' ? ' · ' + made + ' MADE' : ''); });
      } });
    if (r.q >= 0.8) G3.cheer();
    var tr = ctx.A.trainRun ? ctx.A.trainRun(ex.g, r.q) : null;
    if (!tr || !tr.ok) { await E.say((tr && tr.reason) || 'The gym is closed.'); return { cancel: 1 }; }
    HR.Days.useSlot(st, 'day'); HR.Days.ensure(st).used.train = 1;
    if (tr.up) E.sfx('perfect');
    var fx = [{ k: 'xp', v: tr.xp, t: '+' + tr.xp + ' XP' }, { k: 'energy', v: -20, t: '−20 energy' }]; if (tr.statUp) fx.unshift({ k: 'xp', v: 1, t: 'BREAKTHROUGH' });
    var DONE = { squat: ['Every rep to depth. Your legs are shaking on the way out.', 'Solid set. Your legs will feel it tomorrow.', 'Half reps and a wobble. The strength coach writes something down.'],
      bench: ['Eight clean reps. ' + (spot ? spot.first : 'Your spotter') + ' never touched the bar.', 'Good set. The last two were a grind.', (spot ? spot.first : 'Your spotter') + ' had to help you rack it. Twice.'],
      slide: ['Low and quick the whole way. The stopwatch says career best.', 'Decent feet. A couple of reps got a bit upright.', 'You stood up halfway through every rep. The coach sighs.'],
      shoot: ['Nothing but net, over and over. ' + made + ' of ' + n + '. The release feels automatic.', made + ' of ' + n + ' dropped. Your form is getting there.', made + ' of ' + n + '. Brick city. You stay late to fix it.'],
      drib: ['Tight handle, eyes up, no cones touched.', 'You only lost it once. Not bad.', 'The ball spent more time in the corner than in your hands.'] }[ex.a];
    var txt = DONE[r.q >= 0.8 ? 0 : r.q >= 0.45 ? 1 : 2] + ' Your ' + ex.g.toLowerCase().replace('defence', 'defense') + ' went up.';
    return { done: 1, q: r.q, title: ex.n.toUpperCase(), text: txt, fx: fx };
  }
  SC.train = async function (E, ctx) {
    var st = ctx.st, team = ctx.A.myTeam ? ctx.A.myTeam() : { primary: '#c4302b', secondary: '#fff' }, me = st.player.look, kit = { primary: team.primary, secondary: team.secondary, number: st.player.number || '' };
    var groups = ctx.A.groups ? ctx.A.groups() : null, list = EX.filter(function (x) { return !groups || groups[x.g]; });
    var Z = { a: null, rep: -9, q: 1, n: 0, x: 96, side: 1, shot: null };
    var mates = HR.Days.mates(st, 6), spot = mates[1] || mates[0];
    // v48 (Shine: "make the gym a 3D team gym with good lighting and actual animation 2d 8 bit animations of the workout"):
    // the team's own weight room and practice court in 3D, you doing the lift as a pixel sprite, the rep driven by the meter
    var G3 = null;
    try {
      if (HR.Arrival && HR.Arrival.gym) {
        var gk = { primary: team.primary, secondary: team.secondary, number: '' }, gmates = [spot].concat(mates.filter(function (m) { return m !== spot; })).filter(Boolean).slice(0, 3);
        E.pic.classList.add('d3');
        G3 = HR.Arrival.gym({ host: E.pic, team: team, me: { look: me, kit: gk }, mates: gmates.map(function (m) { return { look: m.look, kit: gk }; }), drill: 'squat' });
        if (!G3) E.pic.classList.remove('d3');
      }
    } catch (e) { if (window.console) console.warn('gym 3d', e); G3 = null; E.pic.classList.remove('d3'); }
    if (G3) return train3D(E, ctx, G3, st, list, spot);
    E.draw = function (g, p, t) {
      g.drawImage(gymBG(team), 0, 0);
      var u = (t - Z.rep) / 0.75, inRep = u >= 0 && u < 1, s = 2;
      if (Z.a === 'bench') {
        // the bench, side on: you on your back, the bar going up and down over your chest
        p.r(52, 104, 96, 8, '#18161e'); p.r(54, 104, 92, 3, '#3a3844'); p.r(60, 112, 4, 18, '#4a4858'); p.r(136, 112, 4, 18, '#4a4858');
        p.r(56, 60, 4, 48, '#5a5868'); p.r(140, 60, 4, 48, '#5a5868');   // the uprights
        var c = spr(me, kit, 'idle', 0); if (c) { g.save(); g.translate(56, 104); g.rotate(-Math.PI / 2); g.drawImage(c, 0, 0, c.width * 1.7, c.height * 1.7); g.restore(); }
        var d = dims(me), shx = 56 + (d.shY + 3) * 1.7, dep = inRep ? Math.sin(u * Math.PI) * (Z.q >= 0.6 ? 1 : 0.6) : 0, by = 66 + dep * 26 + (inRep && Z.q < 0.3 ? Math.sin(t * 40) * 2 : 0);
        var sk = SP().SKINS[me.skin | 0] || '#c98d5f';
        p.line(shx, 100, shx, by + 2, 3, 3, OL); p.line(shx, 100, shx, by + 2, 2, 2, sk);
        p.r(30, by - 1, 140, 3, '#b8bcc8'); [40, 152].forEach(function (x) { p.disc(x, by, 13, OL); p.disc(x, by, 12, '#2a2834'); p.disc(x, by, 4, '#5a5868'); p.r(x - 1, by - 11, 2, 3, team.primary); });
        if (spot) { var sc = spr(spot.look, kit, Z.q < 0.3 && inRep ? 'defend' : 'idle', 0); put(g, sc, 30, 124, 1.6); }
      } else {
        var pose = 'idle', f = 0, x = Z.x, k = 0, yb = 128;
        if (Z.a === 'squat') { k = inRep ? Math.sin(u * Math.PI) * (Z.q >= 0.6 ? 0.85 : 0.5) : 0; }
        if (Z.a === 'slide') { pose = 'defend'; f = Math.floor(t * 6) % 2; if (inRep) x = lerp(Z.side > 0 ? 56 : 136, Z.side > 0 ? 136 : 56, ease(u)); else x = Z.side > 0 ? 56 : 136; if (inRep && Z.q < 0.3 && u > 0.6) pose = 'idle'; p.r(46, 126, 6, 4, '#ff7a1a'); p.r(140, 126, 6, 4, '#ff7a1a'); }
        if (Z.a === 'shoot') { x = 70; pose = inRep && u < 0.5 ? 'shoot' : 'idle'; f = inRep ? Math.min(3, Math.floor(u * 8)) : 0; p.r(162, 26, 26, 18, '#f4f4f4'); p.r(170, 32, 10, 8, '#e8423a'); p.r(166, 44, 18, 2, '#e8772e'); }
        if (Z.a === 'drib') { pose = 'dribble'; f = Math.floor(t * 8) % 4; for (var cc = 0; cc < 5; cc++) p.r(40 + cc * 28, 128, 5, 5, '#ff7a1a'); x = inRep ? lerp(40, 152, u) + Math.sin(u * 30) * 6 : 40; if (inRep && Z.q < 0.3 && u > 0.5) pose = 'idle'; }
        if (Z.a === 'squat' || !Z.a) {   // the rack and the bar on your back
          p.r(50, 50, 4, 78, '#5a5868'); p.r(138, 50, 4, 78, '#5a5868'); p.r(46, 50, 100, 3, '#3a3844');
        }
        var c2 = k > 0.02 ? spr(me, kit, 'co_sit', 0, k) : spr(me, kit, pose, f);
        if (c2) {
          put(g, c2, x, yb, s);
          if (Z.a === 'squat' || !Z.a) { var dd = dims(me), top = yb - c2.height * s, by2 = top + (dd.shY + 1) * s; p.r(26, by2 - 1, 140, 3, '#b8bcc8'); [34, 158].forEach(function (xx) { p.r(xx - 4, by2 - 12, 8, 24, OL); p.r(xx - 3, by2 - 11, 6, 22, '#2a2834'); p.r(xx - 3, by2 - 11, 6, 2, team.primary); }); }
        }
        if (Z.a === 'shoot' && Z.shot) { var su = (t - Z.shot.t0) / 0.9; if (su < 1) { var bx = lerp(78, 175, su), by3 = lerp(64, 42, su) - Math.sin(su * Math.PI) * 50; if (!Z.shot.make && su > 0.8) { bx = 175 - (su - 0.8) * 120; by3 = 42 + (su - 0.8) * 60; } ball(p, bx, by3); } }
        if (Z.a === 'drib' && inRep) ball(p, x + 8, yb - 6 - Math.abs(Math.sin(t * 18)) * 18);
      }
      if (inRep && Z.q < 0.6 && Math.random() < 0.3) E.pop(96, 60, 'sweat');
    };
    var i = await E.choose('The team gym. What are you working on today?', list.map(function (x) { return { t: x.n, sub: x.sub }; }));
    var ex = list[i]; Z.a = ex.a;
    await E.say(pick({ squat: ['Two plates a side. Chalk up. Every rep has to be deep.', 'The strength coach loads the bar and stands behind you. "All the way down."'], bench: [(spot ? spot.first : 'A teammate') + ' spots you. "Eight clean reps. I\'m not touching it."', 'Bench day. The whole weight room is pretending not to watch.'], slide: ['Cone to cone, low, quick feet. The coach has a stopwatch.', 'Defensive slides until your legs burn. Stay low.'], shoot: ['Form shooting: elbow in, hold the follow-through. Every shot has to be pure.', 'The rebounding machine is on. Find your release.'], drib: ['Five cones, two balls, no looking down.', 'Cone dribbling at game speed. Keep it tight.'] }[ex.a]));
    var r = await E.meter({ label: 'TAP WHEN THE MARKER IS IN THE GREEN', rounds: ex.a === 'shoot' ? 7 : 8, speed: 0.75, zone: 0.24, unit: ex.unit, tap: { squat: 'DRIVE UP', bench: 'PRESS', slide: 'SLIDE', shoot: 'SHOOT', drib: 'GO' }[ex.a],
      onHit: function (q) { Z.q = q; Z.rep = E.t; Z.side = -Z.side; if (ex.a === 'shoot') Z.shot = { t0: E.t, make: q >= 0.6 }; return wait(ex.a === 'shoot' ? 950 : 780).then(function () { if (ex.a === 'shoot' && q >= 0.6) E.pop(172, 40, 'txt', '#7af0a8').s = 'SWISH'; }); } });
    var tr = ctx.A.trainRun ? ctx.A.trainRun(ex.g, r.q) : null;
    if (!tr || !tr.ok) { await E.say((tr && tr.reason) || 'The gym is closed.'); return { cancel: 1 }; }
    HR.Days.useSlot(st, 'day'); HR.Days.ensure(st).used.train = 1;
    if (tr.up) { E.sfx('perfect'); E.pop(96, 50, 'star', '#ffd23f', 10); }
    var fx = [{ k: 'xp', v: tr.xp, t: '+' + tr.xp + ' XP' }, { k: 'energy', v: -20, t: '−20 energy' }]; if (tr.statUp) fx.unshift({ k: 'xp', v: 1, t: 'BREAKTHROUGH' });
    var DONE = { squat: ['Every rep to depth. Your legs are shaking on the way out.', 'Solid set. Your legs will feel it tomorrow.', 'Half reps and a wobble. The strength coach writes something down.'],
      bench: ['Eight clean reps. ' + (spot ? spot.first : 'Your spotter') + ' never touched the bar.', 'Good set. The last two were a grind.', (spot ? spot.first : 'Your spotter') + ' had to help you rack it. Twice.'],
      slide: ['Low and quick the whole way. The stopwatch says career best.', 'Decent feet. A couple of reps got a bit upright.', 'You stood up halfway through every rep. The coach sighs.'],
      shoot: ['Nothing but net, over and over. The release feels automatic.', 'Most of them dropped. Your form is getting there.', 'Brick city. You stay late to fix it.'],
      drib: ['Tight handle, eyes up, no cones touched.', 'You only lost it once. Not bad.', 'The ball spent more time in the corner than in your hands.'] }[ex.a];
    var txt = DONE[r.q >= 0.8 ? 0 : r.q >= 0.45 ? 1 : 2] + ' Your ' + ex.g.toLowerCase().replace('defence', 'defense') + ' went up.';
    return { done: 1, q: r.q, title: ex.n.toUpperCase(), text: txt, fx: fx };
  };

  // STREAMING: your place, a game on the big screen, your face in the corner, the chat on the right. Three times chat
  // asks you something: the right answer gives you energy back, the worst one is a clip (fans, and it costs you).
  var STREAMQ = [
    { q: 'Chat: "who\'s the best player in the league?"', o: [['"My teammates. All of them."', 'good'], ['"Me. Obviously."', 'meh'], ['"Honestly? Not me. I\'m washed."', 'worst']] },
    { q: 'A $50 donation: "say something nice about your rival"', o: [['Shout him out. For real.', 'good'], ['Read it and keep playing', 'meh'], ['Roast him for five straight minutes', 'worst']] },
    { q: 'You just lost to a twelve-year-old.', o: [['"GG. The kid is nice."', 'good'], ['Queue up again', 'meh'], ['Rage quit and launch the controller', 'worst']] },
    { q: 'Chat: "DANCE FOR 1,000 SUBS"', o: [['A little two-step. Keep it classy.', 'good'], ['"Maybe at 2,000"', 'meh'], ['The full routine. Cartwheel included.', 'worst']] },
    { q: 'Chat keeps asking about your love life.', o: [['"That stays off stream."', 'good'], ['Change the subject', 'meh'], ['Start reading your DMs out loud', 'worst']] },
    { q: 'Lag spike in the last ten seconds of a ranked game.', o: [['Laugh it off', 'good'], ['Blame the WiFi', 'meh'], ['Yell at the router for a full minute', 'worst']] },
    { q: 'Chat: "rate your coach\'s playbook 1-10"', o: [['"10. He reads this."', 'good'], ['"No comment."', 'meh'], ['Draw his playbook in crayon on stream', 'worst']] }
  ];
  var CHAT = { good: ['W streamer', 'classy 🙏', 'GOAT behavior', 'he gets it', 'respect'], meh: ['ok', 'mid answer', 'zzz', 'next', '...'], worst: ['CLIP IT 😭😭', 'NAHHH 💀', 'this is going viral', 'LMAOOOO', 'he really did that'], idle: ['lets gooo', 'hi from brazil', 'play ranked', 'who is this', 'W', 'first time here', 'that shot was crazy', 'bro is cracked'] };
  var NAMES = ['hoopfan23', 'xX_baller_Xx', 'nana_jo', 'buckets', 'courtvision', 'swishgod', 'b4llislife', 'tiredref', 'lilmike', 'zoneD'];
  // v48 (Shine: "the stream is okay but it should show half your player and a chat"): the facecam. You from the waist up
  // at your desk at home (HR.Arrival.stream, 3D), the chat running down the side, alerts and donations popping in
  function hue(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return 'hsl(' + (h % 360) + ',85%,66%)'; }
  async function stream3D(E, ctx, S3, st) {
    E.ends.push(function () { S3.stop(); });
    var viewers = 1200 + Math.floor(Math.random() * 4000);
    E.hud.innerHTML = '<div class="sx"><div class="sx-chat"><div class="sx-h">STREAM CHAT</div><div class="as-chat"></div></div><div class="sx-bot"><span class="sx-live">● LIVE</span><span class="sx-v"></span></div><div class="sx-al"></div></div>';
    var vEl = E.hud.querySelector('.sx-v'), al = E.hud.querySelector('.sx-al'), chatBox = E.hud.querySelector('.as-chat');
    var say = function (who, text, hi) {
      var i = document.createElement('i'); i.innerHTML = '<b style="color:' + hue(who) + '">' + esc(who) + '</b> ' + esc(text); if (hi) { i.style.borderLeftColor = hi; i.style.background = 'rgba(10,8,24,.88)'; }
      chatBox.appendChild(i); while (chatBox.children.length > 14) chatBox.removeChild(chatBox.firstChild);
    };
    var alert = function (top, text, c) { al.innerHTML = '<div style="border-color:' + (c || '#8e4bc7') + '"><small style="color:' + (c || '#c79bff') + '">' + esc(top) + '</small>' + esc(text) + '</div>'; al.classList.remove('on'); void al.offsetWidth; al.classList.add('on'); };
    var mood = 'idle', alive = true;
    E.ends.push(function () { alive = false; });
    (function tick() {
      if (!alive || !E.alive) return;
      viewers = Math.max(300, Math.round(viewers * (1 + (Math.random() - 0.45) * 0.02) + (mood === 'worst' ? 140 : mood === 'good' ? 40 : 0)));
      vEl.textContent = '👁 ' + viewers.toLocaleString('en-US');
      var pool = mood === 'idle' ? CHAT.idle : CHAT[mood].concat(CHAT.idle);
      say(pick(NAMES), pick(pool));
      if (Math.random() < 0.07) alert('NEW FOLLOWER', pick(NAMES), '#2ec4b6');
      setTimeout(tick, mood === 'worst' ? 350 : 650 + Math.random() * 700);
    })();
    await E.say('You go live from your gaming chair. ' + viewers.toLocaleString('en-US') + ' people show up in the first ten minutes.');
    var qs = shuffle(STREAMQ).slice(0, 3), fx = { energy: 0, fansP: 0 }, goods = 0, worst = 0, lines = [];
    for (var i = 0; i < qs.length; i++) {
      var Q = qs[i], opts = shuffle(Q.o), don = /donation/i.test(Q.q), m = Q.q.match(/^Chat: "(.*)"$/);
      if (don) alert('$' + (Q.q.match(/\$(\d+)/) || [0, 50])[1] + ' DONATION', Q.q.replace(/^A \$\d+ donation: /, ''), '#ffd23f');
      else if (m) { var nm = pick(NAMES); say(nm, m[1], '#ffd23f'); alert('CHAT IS ASKING', '"' + m[1] + '"', '#8e4bc7'); }
      else { S3.react('shock'); alert('ON STREAM', Q.q, '#e8423a'); }
      mood = 'idle';
      var k = await E.choose(Q.q, opts.map(function (o) { return { t: o[0] }; })), tag = opts[k][1];
      E.box.innerHTML = '<div class="as-fb ok" style="padding:18px 0">' + esc(opts[k][0]) + '</div>';
      S3.talk(1.4); await wait(1200);
      mood = tag; S3.react(tag);
      if (tag === 'good') { fx.energy += 4; goods++; E.sfx('coin'); alert('CHAT LOVES IT', '+4 ENERGY', '#2fae63'); }
      else if (tag === 'worst') { fx.energy -= 5; fx.fansP += 0.005; worst++; E.sfx('cheer'); alert('CLIPPED!', 'This is going everywhere', '#ff5aa8'); }
      for (var j = 0; j < 4; j++) say(pick(NAMES), pick(CHAT[tag]), tag === 'good' ? '#2fae63' : tag === 'worst' ? '#e8423a' : null);
      await wait(1400);
      await E.say(tag === 'good' ? pick(['Chat loves it. You feel good. You play better.', 'The chat goes soft. "W streamer." You relax into it.']) : tag === 'worst' ? pick(['That one is getting clipped. You know it. Chat knows it. It\'s funny, though.', 'Chat explodes. Somebody has already made it a meme.']) : pick(['Chat moves on.', 'Fine. Nobody will remember it.']));
    }
    mood = 'idle'; S3.talk(2); alert('STREAM ENDING', 'GGs, chat. Same time tomorrow.', '#8e4bc7');
    if (goods) lines.push('Chat was good to you (+' + goods * 4 + ' energy).'); if (worst) lines.push(worst === 1 ? 'One moment is already a clip going around. People think it\'s hilarious.' : worst + ' moments are clips now. You\'re a meme. A popular one.');
    return { perf: { q: 0.45 + goods * 0.15 + worst * 0.05, fx: fx, noGaffe: true, text: lines.join(' ') } };
  }
  SC.stream = async function (E, ctx) {
    var st = ctx.st, me = myLook(st), Z = { react: null, rt: -9, sc: [0, 0] };
    try {
      if (HR.Arrival && HR.Arrival.stream) {
        var tm = ctx.A.myTeam ? ctx.A.myTeam() : null, tier = 0;
        try { (HR.Money && HR.Money.owned ? HR.Money.owned(st, 'homes') : []).forEach(function (o) { var h = HR.Homes && HR.Homes.get ? HR.Homes.get(o.id) : null; if (h && h.tier > tier) tier = h.tier; }); } catch (e) { tier = 0; }
        E.pic.classList.add('d3');
        var S3 = HR.Arrival.stream({ host: E.pic, look: me, kit: WHITE_KIT, team: tm, name: String(st.player.name || '').split(' ').pop(), number: st.player.number, tier: tier });
        if (S3) return stream3D(E, ctx, S3, st);
        E.pic.classList.remove('d3');
      }
    } catch (e) { if (window.console) console.warn('stream 3d', e); E.pic.classList.remove('d3'); }
    E.hud.innerHTML = '<div class="as-chat"></div><div class="as-live">● LIVE</div>';
    var chatT = 0;
    E.draw = function (g, p, t, dt) {
      g.drawImage(roomBG(), 0, 0);
      // the game on the screen: a little court, ten dots running
      p.r(8, 8, 120, 78, '#0a0814'); p.r(10, 10, 116, 74, '#c88a4a'); p.r(10, 46, 116, 1, '#f4f0ea'); p.r(10, 30, 18, 32, '#a86a3a'); p.r(108, 30, 18, 32, '#a86a3a');
      for (var i = 0; i < 10; i++) { var px = 68 + Math.sin(t * 1.3 + i * 1.7) * 44, py = 47 + Math.cos(t * 1.1 + i * 2.3) * 26; p.r(px - 1, py - 2, 3, 4, i < 5 ? '#3a6df0' : '#e8423a'); }
      p.disc(68 + Math.sin(t * 1.3) * 44 + 2, 47 + Math.cos(t * 1.1) * 26 - 2, 1, '#ffd23f');
      p.r(10, 10, 116, 7, 'rgba(10,8,20,0.8)'); g.fillStyle = '#fff'; g.font = 'bold 6px monospace'; g.fillText('YOU ' + Z.sc[0] + ' - ' + Z.sc[1] + ' CPU', 46, 16);
      // you at the desk, headset on, lit by the screen
      p.r(0, 112, 128, 32, '#2a2030'); p.r(0, 112, 128, 2, '#3a3040');
      var pose = Z.react && t - Z.rt < 1.6 ? Z.react : 'co_sit', c = spr(me, WHITE_KIT, pose === 'celebrate' ? 'celebrate' : 'co_sit', Math.floor(t * 3) % 2, pose === 'celebrate' ? 0 : 1);
      put(g, c, 64, 150, 1.9);
      var d = dims(me), top = 150 - (c ? c.height * 1.9 : 100), hx = 64, hy = top + (d.headTop + 2) * 1.9;
      p.r(hx - 15, hy - 2, 2, 14, OL); p.r(hx + 13, hy - 2, 2, 14, OL); p.r(hx - 15, hy - 4, 30, 2, OL); p.r(hx - 17, hy + 8, 4, 7, '#e8423a'); p.r(hx + 13, hy + 8, 4, 7, '#e8423a');
      g.fillStyle = 'rgba(80,140,255,0.12)'; g.fillRect(20, top, 88, 150 - top);
      chatT += dt; if (chatT > 1.1) { chatT = 0; E.chat(pick(NAMES), pick(CHAT.idle)); }
    };
    await E.say('You go live from the couch. ' + (1200 + Math.floor(Math.random() * 4000)).toLocaleString('en-US') + ' people show up in the first ten minutes.');
    var qs = shuffle(STREAMQ).slice(0, 3), fx = { energy: 0, fansP: 0 }, goods = 0, worst = 0, lines = [];
    for (var i = 0; i < qs.length; i++) {
      var Q = qs[i], opts = shuffle(Q.o);
      var k = await E.choose(Q.q, opts.map(function (o) { return { t: o[0] }; })), tag = opts[k][1];
      for (var j = 0; j < 4; j++) E.chat(pick(NAMES), pick(CHAT[tag]), tag === 'good' ? '#2fae63' : tag === 'worst' ? '#e8423a' : null);
      if (tag === 'good') { fx.energy += 4; goods++; Z.react = 'co_sit'; E.pop(64, 60, 'heart', '#7af0a8', 4); E.sfx('coin'); Z.sc[0] += 3; }
      else if (tag === 'worst') { fx.energy -= 5; fx.fansP += 0.005; worst++; Z.react = 'celebrate'; Z.rt = E.t; E.pop(64, 50, 'txt', '#ff5aa8').s = 'CLIP!'; E.sfx('cheer'); Z.sc[1] += 2; }
      else { Z.sc[1] += 2; }
      await wait(900);
      await E.say(tag === 'good' ? pick(['Chat loves it. You feel good. You play better.', 'The chat goes soft. "W streamer." You relax into it.']) : tag === 'worst' ? pick(['That one is getting clipped. You know it. Chat knows it. It\'s funny, though.', 'Chat explodes. Somebody has already made it a meme.']) : pick(['Chat moves on.', 'Fine. Nobody will remember it.']));
    }
    if (goods) lines.push('Chat was good to you (+' + goods * 4 + ' energy).'); if (worst) lines.push(worst === 1 ? 'One moment is already a clip going around. People think it\'s hilarious.' : worst + ' moments are clips now. You\'re a meme. A popular one.');
    return { perf: { q: 0.45 + goods * 0.15 + worst * 0.05, fx: fx, noGaffe: true, text: lines.join(' ') } };
  };

  // HANGOUTS: five ways to spend the day with a teammate
  SC.mates = async function (E, ctx, arg) {
    var st = ctx.st, me = myLook(st), m = HR.Days.mates(st, 8).filter(function (x) { return x.id === arg.pid; })[0] || HR.Days.mates(st, 1)[0];
    if (!m) return { cancel: 1 };
    var ml = HR.Designer && HR.Designer.street ? HR.Designer.street(m.look) : m.look, kind = arg.kind || 'games', Z = { t0: -9, q: 1, me: 0, him: 0, shot: null, pins: 10, roll: -9 };
    if (kind === 'food') return SC.food(E, ctx, m, ml, me);
    if (kind === 'barber') return SC.barber(E, ctx, m, ml, me);
    E.hud.innerHTML = '<div class="as-score"></div>'; var sc = E.hud.querySelector('.as-score');
    var upd = function () { sc.textContent = 'YOU ' + Z.me + ' · ' + m.first.toUpperCase() + ' ' + Z.him; };
    upd();
    if (kind === 'games') {
      E.draw = function (g, p, t) {
        g.drawImage(roomBG(), 0, 0);
        p.r(30, 76, 132, 34, '#3a4a6e'); p.r(30, 72, 132, 8, '#4a5a7e'); p.r(26, 72, 8, 38, '#2a3a5e'); p.r(158, 72, 8, 38, '#2a3a5e');   // the couch
        var u = (t - Z.t0) / 1.2, hype = u >= 0 && u < 1;
        put(g, spr(me, WHITE_KIT, hype && Z.q >= 0.6 ? 'celebrate' : 'co_sit', Math.floor(t * 4) % 2, hype && Z.q >= 0.6 ? 0 : 1), 72, 132, 1.7);
        put(g, spr(ml, WHITE_KIT, hype && Z.q < 0.6 ? 'celebrate' : 'co_sit', Math.floor(t * 4 + 1) % 2, hype && Z.q < 0.6 ? 0 : 1), 122, 132, 1.7);
        g.fillStyle = 'rgba(120,170,255,' + (0.1 + Math.sin(t * 9) * 0.03) + ')'; g.fillRect(0, 40, W, 104);   // the TV light
      };
      await E.say(m.first + ' brought his own controller. "Best of five. Loser buys dinner."');
      for (var i = 0; i < 5; i++) {
        var r = await E.meter({ label: 'GAME ' + (i + 1) + ': HIT THE GREEN FOR THE GAME-WINNER', rounds: 1, speed: 0.9 + i * 0.12, zone: 0.22, tap: 'SHOOT' });
        Z.q = r.q; Z.t0 = E.t; if (r.q >= 0.6) Z.me++; else Z.him++; upd();
        if (Z.me >= 3 || Z.him >= 3) break;
        await E.say(r.q >= 0.6 ? pick(['Buzzer-beater. You stand on the couch.', '"That\'s cheese and you know it."', 'You win it at the horn.']) : pick([m.first + ' wins it and does a lap of your living room.', '"Get that weak stuff out of here."', 'You miss. ' + m.first + ' does not let it go.']), r.q >= 0.6 ? null : m.first);
      }
      var won = Z.me > Z.him;
      return { perf: { q: won ? 0.9 : 0.6, text: won ? 'You win the series ' + Z.me + '-' + Z.him + '. ' + m.first + ' is buying dinner and is not happy about it.' : m.first + ' wins the series ' + Z.him + '-' + Z.me + '. You buy dinner. He orders everything.' } };
    }
    if (kind === 'bowl') {
      E.draw = function (g, p, t) {
        g.drawImage(lanesBG(), 0, 0);
        var u = (t - Z.roll) / 1.2;
        for (var k = 0; k < 10; k++) { var row = k < 4 ? 0 : k < 7 ? 1 : k < 9 ? 2 : 3, col = k - [0, 4, 7, 9][row], px = 96 + (col - (3 - row) / 2) * 6, py = 36 + row * 3; if (k < Z.pins || u < 0.85 || u > 2.5) { p.r(px - 1, py - 4, 3, 6, '#f4f4f4'); p.r(px - 1, py - 2, 3, 1, '#e8423a'); } }
        if (u >= 0 && u < 1) { var bx = lerp(96 + (Z.q - 0.5) * 30, 96 + (1 - Z.q) * 14 * (Z.q < 0.5 ? -1 : 1), u), by = lerp(130, 40, u), r = lerp(9, 3, u); p.disc(bx, by, r + 1, OL); p.disc(bx, by, r, '#2a6df0'); }
        put(g, spr(me, WHITE_KIT, 'idle@b', 0), 60, 152, 1.8); put(g, spr(ml, WHITE_KIT, u >= 0 && u < 2 && Z.pins >= 10 ? 'celebrate' : 'idle', 0), 170, 140, 1.4);
      };
      await E.say(m.first + ' bowls first. A 7. He celebrates like it\'s a title.', m.first);
      var tot = 0;
      for (var b = 0; b < 3; b++) {
        var rr = await E.meter({ label: 'FRAME ' + (b + 1) + ': ROLL IN THE GREEN', rounds: 1, speed: 0.95 + b * 0.12, zone: 0.2, tap: 'ROLL' });
        var pins = rr.q >= 1 ? 10 : rr.q > 0.5 ? 7 + Math.floor(Math.random() * 3) : rr.q > 0 ? 3 + Math.floor(Math.random() * 4) : Math.floor(Math.random() * 3);
        Z.q = rr.q; Z.pins = 10 - pins; Z.roll = E.t; tot += pins; Z.me += pins; Z.him += 5 + Math.floor(Math.random() * 5); upd();
        await wait(1300); if (pins === 10) { E.pop(96, 40, 'txt', '#ffd23f').s = 'STRIKE!'; E.sfx('perfect'); }
        await E.say(pins === 10 ? 'STRIKE. The whole alley turns around.' : pins >= 7 ? pins + ' pins. Respectable.' : pins + ' pins. ' + m.first + ' is filming.', null);
        Z.pins = 10;
      }
      return { perf: { q: clamp(tot / 30, 0.2, 1), text: tot >= 24 ? 'You bowl ' + tot + ' in three frames. ' + m.first + ' says the lanes are rigged.' : 'You knock down ' + tot + ' pins in three frames. ' + m.first + ' has the photos.' } };
    }
    // v48 (Shine: "1v1ing your teammate will make it a actual 1v1 on a concrete court with a crowd around you guys"): the park
    // is a real live 1v1 on the street court (ui.js startStreet). This overlay steps aside while you play, then shows how it went.
    if (kind === 'park' && ctx.A.street) {
      E.el.style.visibility = 'hidden';
      var res = await new Promise(function (resolve) { var ok = false; try { ok = ctx.A.street({ pid: m.id, to: 11, done: resolve }); } catch (e) { if (window.console) console.warn('street', e); ok = false; } if (!ok) resolve(null); });
      E.el.style.visibility = '';
      if (res) {
        E.hud.innerHTML = '';
        if (res.pic) { E.draw = null; E.cv.style.visibility = 'hidden'; E.pic.style.background = '#07061a url(' + res.pic + ') center/cover no-repeat'; } else E.pic.style.display = 'none';
        var L = res.line || {}, mg = res.us - res.them, sl = L.pts + ' points on ' + (L.fgm || 0) + '-of-' + (L.fga || 0) + (L.stl ? ', ' + L.stl + ' steal' + (L.stl > 1 ? 's' : '') : '') + (L.blk ? ', ' + L.blk + ' block' + (L.blk > 1 ? 's' : '') : '') + '.';
        if (res.quit) return { perf: { q: 0.25, text: 'You walk off at ' + res.us + '-' + res.them + '. ' + m.first + ' calls it a forfeit, loudly, to everybody at the fence.' } };
        if (res.won) return { perf: { q: clamp(0.78 + mg / 40, 0.78, 1), text: (mg >= 6 ? 'You run ' + m.first + ' off the court, ' + res.us + '-' + res.them + '. Somebody at the fence filmed the whole thing.' : 'You take it ' + res.us + '-' + res.them + '. ' + m.first + ' wants a rematch before you have even caught your breath.') + ' ' + sl } };
        return { perf: { q: clamp(0.62 - (res.them - res.us) / 40, 0.38, 0.6), text: (res.them - res.us <= 2 ? m.first + ' gets you ' + res.them + '-' + res.us + ' in a war. You both needed that.' : m.first + ' beats you ' + res.them + '-' + res.us + '. You will be hearing about this at practice for a month.') + ' ' + sl } };
      }
    }
    // the park: pickup, shots at the outdoor rim (the old scene, when the 3D court can't run)
    E.draw = function (g, p, t) {
      g.drawImage(parkBG(), 0, 0);
      for (var k = 0; k < 4; k++) put(g, spr(SP().randomLook(k * 11 + 3, { heightIn: 60 }), { primary: ['#e8423a', '#3a6df0', '#ffd23f', '#2fae63'][k], secondary: '#fff', number: '' }, Z.shot && E.t - Z.shot.t0 < 1.4 && Z.shot.make ? 'celebrate' : 'idle', Math.floor(t * 4) % 2), 14 + k * 12, 96, 0.9);
      put(g, spr(me, WHITE_KIT, Z.shot && E.t - Z.shot.t0 < 0.4 ? 'shoot' : 'idle', 1), 82, 136, 1.7);
      put(g, spr(ml, WHITE_KIT, 'defend', Math.floor(t * 5) % 2), 116, 128, 1.5);
      if (Z.shot) { var su = (E.t - Z.shot.t0) / 0.9; if (su < 1) { var bx = lerp(86, 174, su), by = lerp(80, 26, su) - Math.sin(su * Math.PI) * 40; if (!Z.shot.make && su > 0.8) { bx = 174 - (su - 0.8) * 100; by = 26 + (su - 0.8) * 80; } ball(p, bx, by); } }
    };
    await E.say(m.first + ': "Game to five. Make it, take it." A crowd of kids gathers at the fence.', null);
    for (var s2 = 0; s2 < 6 && Z.me < 5 && Z.him < 5; s2++) {
      var r3 = await E.meter({ label: 'SHOT ' + (s2 + 1) + ': RELEASE IN THE GREEN', rounds: 1, speed: 0.9 + s2 * 0.1, zone: 0.22, tap: 'SHOOT' });
      Z.shot = { t0: E.t, make: r3.q >= 0.6 }; await wait(1000);
      if (r3.q >= 0.6) { Z.me += r3.q >= 1 ? 2 : 1; E.pop(174, 30, 'txt', '#7af0a8').s = r3.q >= 1 ? 'SPLASH +2' : 'BUCKET'; } else Z.him += 1;
      upd();
    }
    var w2 = Z.me >= Z.him;
    return { perf: { q: w2 ? 0.9 : 0.55, text: w2 ? 'You win ' + Z.me + '-' + Z.him + '. The kids at the fence will be telling this story for years.' : m.first + ' wins ' + Z.him + '-' + Z.me + '. A 15-year-old asks him for a picture. Not you.' } };
  };
  // the late-night food run: across the table from him (the date view, with him in the other seat)
  SC.food = async function (E, ctx, m, ml, me) {
    povMount(E, { v: 'home', k: 'free', her: { look: ml, name: m.first }, me: { look: me } });
    E.pov.beat('food');
    await E.say(m.first + ' knows a spot. It is, honestly, the best burger in the city. The cook knows him by name.');
    var a = await E.choose('What are you getting?', [{ t: 'Whatever he\'s getting' }, { t: 'The secret menu thing he told you about' }, { t: 'A salad. Game in two days.' }]);
    E.pov.react(a === 1 ? 10 : a === 0 ? 4 : -2, a === 1 ? 'funny' : 'sweet');
    await E.say(a === 1 ? '"See? SEE?" He is so proud of this burger.' : a === 0 ? '"Respect."' : '"A salad. At my spot." He looks personally hurt.', m.first);
    var b = await E.choose('The check comes.', [{ t: 'Grab it before he can' }, { t: 'Split it' }, { t: '"Loser of the last game pays"' }]);
    E.pov.beat(b === 0 ? 'pay' : 'check'); E.pov.react(b === 0 ? 9 : b === 2 ? 8 : 3, b === 2 ? 'funny' : 'sweet');
    await wait(900);
    await E.say(b === 0 ? 'He tries to fight you for it. He loses.' : b === 2 ? 'He lost the last game. He pays. Grumbling.' : 'Split down the middle. Fair.');
    var q = (a === 1 ? 0.45 : a === 0 ? 0.35 : 0.1) + (b === 0 ? 0.45 : b === 2 ? 0.4 : 0.25);
    return { perf: { q: q, text: 'You and ' + m.first + ' talk about everything except basketball. Feels good.' } };
  };
  // the barbershop debate
  SC.barber = async function (E, ctx, m, ml, me) {
    var Z = { you: 'co_sit', him: 'co_sit', t: -9 };
    E.draw = function (g, p, t) {
      g.drawImage(shopBG(), 0, 0);
      [52, 144].forEach(function (x) { p.r(x - 16, 86, 32, 30, '#c4302b'); p.r(x - 18, 112, 36, 6, '#2a2a34'); p.r(x - 2, 118, 4, 18, '#8a8a94'); p.r(x - 10, 134, 20, 3, '#6a6a74'); });
      var bx = 98 + Math.round(Math.sin(t * 0.7) * 5);
      put(g, spr(SP().randomLook(77, { heightIn: 70 }), { primary: '#f4f4f4', secondary: '#f4f4f4', number: '' }, 'idle', 0), bx, 138, 1.45);   // the barber, between the chairs
      p.r(bx + (Math.sin(t * 0.7) > 0 ? -16 : 12), 84 + Math.round(Math.sin(t * 9)), 5, 3, '#2a2a34');   // his clippers
      put(g, spr(me, WHITE_KIT, Z.you, Math.floor(t * 2) % 2, Z.you === 'co_sit' ? 1 : 0), 52, 136, 1.6);
      put(g, spr(ml, WHITE_KIT, Z.him, Math.floor(t * 2 + 1) % 2, Z.him === 'co_sit' ? 1 : 0), 144, 136, 1.6);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(16, 10, 160, 40);
    };
    await E.say('Fresh cuts. The barber turns the TV up: the debate show is on. The whole shop starts arguing.');
    var T = [
      { q: '"' + m.first + ' is a top ten player in this league." The shop laughs. He looks at you.', o: [['Back him up. Loudly.', 12], ['"Top fifteen. Top fifteen."', 6], ['Laugh with the shop', -2]] },
      { q: 'The barber: "Who\'s the GOAT? Answer carefully. You\'re in my chair."', o: [['Say the barber\'s favorite', 8], ['Start a 20-minute argument', 10], ['"Me, eventually."', 4]] }
    ], q = 0;
    for (var i = 0; i < T.length; i++) {
      var o = shuffle(T[i].o), k = await E.choose(T[i].q, o.map(function (x) { return { t: x[0] }; })), d = o[k][1];
      q += d / 22; Z.him = d >= 8 ? 'celebrate' : 'co_sit'; Z.you = d >= 10 ? 'celebrate' : 'co_sit';
      if (d >= 8) E.pop(144, 50, 'heart', '#7af0a8', 3);
      await wait(700); Z.him = Z.you = 'co_sit';
    }
    return { perf: { q: clamp(q, 0.1, 1), text: m.first + ' tips the barber more than you. It becomes a whole thing. Great day.' } };
  };

  // THE FILM ROOM: watch three clips of their star off the pick; call where he goes.
  SC.film = async function (E, ctx) {
    var st = ctx.st, ng = ctx.A.sim ? ctx.A.sim('nextGame', st) : null, op = ng && ng.opp ? (ctx.A.teamById ? ctx.A.teamById(ng.opp) : null) : null;
    var star = op && op.roster ? op.roster.slice().sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); })[0] : null, nm = star ? star.name : 'their star';
    var Z = { clip: null };
    E.draw = function (g, p, t) {
      g.drawImage(screenBG(), 0, 0);
      var c = Z.clip;
      if (c) { var u = clamp((t - c.t0) / 1.8, 0, 1), dx = c.dir === 'L' ? -1 : c.dir === 'R' ? 1 : 0;
        var sx = 96, sy = 72, ex = 96 + dx * 50, ey = c.dir === 'M' ? 40 : 46, x = u < 0.4 ? sx : lerp(sx, ex, ease((u - 0.4) / 0.6)), y = u < 0.4 ? lerp(84, sy, u / 0.4) : lerp(sy, ey, ease((u - 0.4) / 0.6));
        p.disc(102, 66, 3, '#3a6df0'); p.disc(x, y, 3, '#e8423a'); g.fillStyle = '#fff'; g.font = 'bold 6px monospace'; g.fillText('X', x - 2, y + 2);
        if (u >= 1 && c.dir === 'M') E.pop(x, y - 6, 'txt', '#fff').s = '';
        g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = 'bold 7px monospace'; g.fillText('CLIP ' + c.n, 32, 86);
      }
      g.fillStyle = 'rgba(255,255,255,' + (0.05 + Math.sin(t * 30) * 0.01) + ')'; g.fillRect(26, 8, 140, 84);
    };
    var right = 0, rounds = 2;
    for (var r0 = 0; r0 < rounds; r0++) {
      await E.say(r0 === 0 ? 'Lights down. The video coordinator queues up ' + nm + ' coming off ball screens.' : 'Next: ' + nm + ' in late-clock situations.');
      var main = pick(['L', 'R', 'M']), seq = shuffle([main, main, pick(['L', 'R', 'M'].filter(function (d) { return d !== main; }))]);
      for (var c = 0; c < 3; c++) { Z.clip = { dir: seq[c], t0: E.t, n: c + 1 }; await wait(2300); }
      Z.clip = null;
      var opts = [{ t: 'He goes left', d: 'L' }, { t: 'He goes right', d: 'R' }, { t: 'He pulls up in the middle', d: 'M' }];
      var k = await E.choose('Where does ' + nm + ' go most?', opts);
      var ok = opts[k].d === main; if (ok) { right++; E.sfx('coin'); } else E.sfx('bad');
      await E.say(ok ? 'Right. The coach nods: "That\'s the one. We take that away tomorrow."' : 'Not quite. The coach rewinds it. "Watch his hips."');
    }
    return { perf: { q: 0.25 + right * 0.375, text: right === 2 ? 'You read him perfectly. You know exactly what ' + nm + ' wants to do.' : right === 1 ? 'Half of it sticks. Good enough.' : 'You watched three hours of tape. Some of it went in.' } };
  };

  // THE SPA: the cold plunge. Breathe in the green and you last; the better you breathe the more it gives back.
  SC.spa = async function (E, ctx) {
    var me = myLook(ctx.st), Z = { shiver: 0 };
    E.draw = function (g, p, t) {
      g.drawImage(spaBG(), 0, 0);
      var c = spr(me, WHITE_KIT, 'co_sit', 0, 1); put(g, c, 96 + (Z.shiver > 0 ? Math.round(Math.sin(t * 50)) : 0), 150, 1.7);
      p.quad([[28, 108], [164, 108], [164, 130], [28, 130]], 'rgba(90,192,232,0.85)'); p.r(28, 108, 136, 1, '#bfeaff');
      p.r(22, 130, 148, 14, '#dfe8ee'); p.r(22, 130, 148, 2, '#ffffff'); p.r(22, 142, 148, 2, '#b8c6d0');   // the front of the tub hides your legs
      for (var i = 0; i < 4; i++) p.ell(50 + i * 30 + Math.sin(t + i) * 4, 110, 6, 1, '#e8f8ff');
      if (Z.shiver > 0) Z.shiver -= 1 / 30;
    };
    await E.say('A cold plunge at 3°C. Three minutes. Breathe slow or you won\'t last.');
    var r = await E.meter({ label: 'BREATHE IN THE GREEN', rounds: 5, speed: 0.55, zone: 0.26, unit: 'BREATH', tap: 'BREATHE', accel: 1.04, onHit: function (q) { if (q < 0.5) Z.shiver = 0.8; return wait(600); } });
    await E.say(r.q >= 0.7 ? 'Three full minutes. Then the massage. Your legs feel brand new.' : 'You last ninety seconds and climb out swearing. The massage helps.');
    return { perf: { q: r.q, text: r.q >= 0.7 ? 'Ice bath, a long massage, a nap. You feel brand new.' : 'You bailed on the ice bath early, but the massage did its job.' } };
  };

  // THE STUDIO: lay the verse down on the beat; the cleaner the take, the better your odds that it's actually good.
  SC.studio = async function (E, ctx) {
    var me = myLook(ctx.st), Z = { hit: -9 };
    E.draw = function (g, p, t) {
      g.drawImage(studioBG(), 0, 0);
      put(g, spr(SP().randomLook(91, { heightIn: 70 }), WHITE_KIT, 'idle', Math.floor(t * 2) % 2), 150, 58, 0.9);   // the producer behind the glass
      var bop = Math.abs(Math.sin(t * Math.PI * 1.7)) * 2;
      put(g, spr(me, WHITE_KIT, t - Z.hit < 0.25 ? 'celebrate' : 'idle', 0), 74, 146 - bop, 1.8);
      var d = dims(me), top = 146 - bop - 1.8 * (SP().heightPx ? SP().heightPx(me) : 64), hy = top + (d.headTop + 2) * 1.8;
      p.r(60, hy - 4, 28, 3, OL); p.r(58, hy, 4, 10, '#1a1a22'); p.r(86, hy, 4, 10, '#1a1a22');
      p.r(100, 60, 2, 86, '#5a5868'); p.disc(101, 56, 6, '#3a3844'); p.disc(101, 56, 4, '#8a8a94'); p.r(94, 64, 14, 2, '#5a5868');
      if (Math.random() < 0.05) E.pop(120, 70, 'note', '#ffd23f');
    };
    await E.say('The producer plays the beat. It\'s crazy. "Whenever you\'re ready."');
    var r = await E.rhythm({ label: 'TAP ON THE BEAT', notes: 12, bpm: 92, tap: 'SPIT', onHit: function (q) { if (q > 0) { Z.hit = E.t; E.pop(110, 60, 'note', q >= 1 ? '#7af0a8' : '#ffd23f'); } } });
    await E.say(r.q >= 0.75 ? 'One take. The producer takes his headphones off and just stares at you.' : r.q >= 0.45 ? 'A few takes. It\'s... something.' : 'Twelve takes. The producer says "we\'ll fix it in the mix." He will not.');
    return { perf: { q: r.q } };
  };

  // THE REC CENTER: a clinic for forty kids. Hit the kid with his hand up.
  SC.volunteer = async function (E, ctx) {
    var me = myLook(ctx.st), kids = [0, 1, 2, 3, 4].map(function (k) { return SP().randomLook(200 + k * 17, { heightIn: 56 + k % 3 * 2 }); }), Z = { open: 2, pass: null };
    E.draw = function (g, p, t) {
      g.drawImage(recBG(), 0, 0);
      kids.forEach(function (lk, k) { var caught = Z.pass && Z.pass.to === k && E.t - Z.pass.t0 > 0.6 && Z.pass.ok; put(g, spr(lk, { primary: ['#e8423a', '#3a6df0', '#ffd23f', '#2fae63', '#8e4bc7'][k], secondary: '#fff', number: k * 7 + 3 }, k === Z.open || caught ? 'celebrate' : 'idle', Math.floor(t * 3 + k) % 2), 24 + k * 36, 96 + (k % 2) * 6, 1.1); });
      put(g, spr(me, WHITE_KIT, Z.pass && E.t - Z.pass.t0 < 0.3 ? 'shoot' : 'idle', 0), 96, 150, 1.8);
      if (Z.pass) { var u = (E.t - Z.pass.t0) / 0.6; if (u < 1) { var tx = 24 + Z.pass.to * 36 + (Z.pass.ok ? 0 : (Math.random() < 0.5 ? -30 : 30)); ball(p, lerp(96, tx, u), lerp(110, 70, u) - Math.sin(u * Math.PI) * 14); } }
    };
    await E.say('Forty kids, one gym. The drill: hit the kid who has his hand up. They are LOUD.');
    var r = await E.meter({ label: 'PASS IN THE GREEN', rounds: 5, speed: 0.8, zone: 0.24, unit: 'PASS', tap: 'PASS', onHit: function (q) { Z.pass = { to: Z.open, t0: E.t, ok: q >= 0.5 }; return wait(900).then(function () { if (q >= 0.5) E.pop(24 + Z.open * 36, 70, 'star', '#ffd23f', 3); Z.open = (Z.open + 1 + Math.floor(Math.random() * 4)) % 5; Z.pass = null; }); } });
    await E.say(r.q >= 0.6 ? 'One of them crosses you over at the end. The gym goes crazy. You let him have it. (You didn\'t let him.)' : 'A few passes bounce off foreheads. The kids think it\'s the funniest thing that has ever happened.');
    return { perf: { q: r.q } };
  };

  // GOLF WITH THE GM: three swings, then the last putt.
  SC.golf = async function (E, ctx) {
    var me = myLook(ctx.st), Z = { sw: null };
    E.draw = function (g, p, t) {
      g.drawImage(golfBG(), 0, 0);
      put(g, spr(SP().randomLook(55, { heightIn: 70, weightLb: 210 }), { primary: '#f4f0ea', secondary: '#f4f0ea', number: '' }, 'idle', 0), 18, 136, 1.3);   // the GM
      var sw = Z.sw, u = sw ? (E.t - sw.t0) / 1.4 : -1;
      put(g, spr(me, WHITE_KIT, u >= 0 && u < 0.3 ? 'shoot' : 'idle', u >= 0 && u < 0.3 ? 2 : 0), 46, 138, 1.6);
      if (u >= 0 && u < 1) { var tx = lerp(60, 150, sw.q) + (sw.q < 0.5 ? 30 : 0), bx = lerp(54, tx, u), by = lerp(134, 76 + (1 - sw.q) * 20, u) - Math.sin(u * Math.PI) * 70 * (0.4 + sw.q * 0.6); p.disc(bx, by, 2, '#ffffff'); p.r(bx - 1, by, 1, 1, OL); }
      else p.disc(54, 134, 2, '#ffffff');
    };
    await E.say('Eighteen holes with your GM. He talks roster plans on the first tee. You nod a lot.');
    var tot = 0;
    for (var i = 0; i < 3; i++) {
      var r = await E.meter({ label: 'HOLE ' + [4, 9, 17][i] + ': SWING IN THE GREEN', rounds: 1, speed: 1 + i * 0.12, zone: 0.2, tap: 'SWING' });
      Z.sw = { t0: E.t, q: r.q }; tot += r.q; E.sfx('swish'); await wait(1500);
      await E.say(r.q >= 1 ? 'Pure. It lands next to the pin. The GM whistles.' : r.q > 0.5 ? 'Fairway. Fine.' : 'Into the trees. Into the deep trees.');
    }
    var k = await E.choose('18th green. His putt, two feet, to beat you by a stroke.', [{ t: 'Concede it. "That\'s good."' }, { t: 'Make him putt it' }, { t: 'Cough during his backswing' }]);
    var bonus = k === 0 ? 0.35 : k === 1 ? 0.15 : -0.1;
    await E.say(k === 0 ? 'He shakes your hand for a long time. "You\'re a good one."' : k === 1 ? 'He makes it. He celebrates like he won a title.' : 'He misses. He stares at you. Then he laughs. Mostly.');
    return { perf: { q: clamp(tot / 3 * 0.65 + bonus, 0.05, 1), text: k === 0 ? 'You let him win. He knows. He respects it.' : k === 1 ? 'A fair round. He talks about it all week.' : 'You won. He will remember that cough.' } };
  };

  // DINNER WITH COACH: across the table from him (the date view)
  SC.coach = async function (E, ctx) {
    var st = ctx.st, t = ctx.A.myTeam ? ctx.A.myTeam() : null, co = t && t.coach, cl = co && co.look ? Object.assign({}, co.look, { casual: { tee: '#2a3350', pants: '#1a1a22', top: 'jacket', sleeve: '#2a3350' } }) : { heightIn: 72, skin: 2, hair: 'bald', casual: { tee: '#2a3350', pants: '#1a1a22' } }, cn = co ? co.name : 'Coach';
    povMount(E, { v: 'rooftop', k: 'free', her: { look: cl, name: cn }, me: { look: myLook(st) } });
    E.pov.beat('food');
    await E.say('Dinner with ' + cn + '. The good steakhouse. He orders for both of you.');
    var Q = [
      { q: '"What do you want from this season? Really."', o: [['"To win. Whatever my role is."', 12], ['"More minutes. I\'m ready."', 6], ['"To get paid, honestly."', -4]] },
      { q: 'He slides the salt shaker across the table: "Their bigs drop. What do we do?"', o: [['Pull up in the mid-range', 10], ['Lob it every time', 4], ['"Whatever you say, Coach."', 2]] },
      { q: '"Who on this team needs you most right now?"', o: [['Name the rookie who\'s struggling', 12], ['"Nobody. They need to step up."', -2], ['"You, Coach."', 6]] }
    ], q = 0;
    var qs = shuffle(Q).slice(0, 2);
    for (var i = 0; i < qs.length; i++) {
      var o = shuffle(qs[i].o), k = await E.choose(qs[i].q, o.map(function (x) { return { t: x[0] }; })), d = o[k][1];
      q += d / 24; E.pov.react(d, d >= 10 ? 'deep' : 'sweet'); E.pov.line(['her', d >= 10 ? 'Good answer.' : d >= 4 ? 'Hm.' : 'Wrong answer.']);
      await E.say(d >= 10 ? 'He points at you with his fork. "That\'s it. That\'s exactly it."' : d >= 4 ? 'He nods slowly. You can\'t tell what he\'s thinking.' : 'He puts the fork down. "We\'ll work on that."', cn);
    }
    E.pov.beat('cheers'); await wait(1300);
    return { perf: { q: clamp(q, 0.05, 1), text: 'Two hours, one napkin covered in plays.' } };
  };

  // THE NIGHT OUT: hit the dance floor on the beat, then pick how the night goes.
  SC.club = async function (E, ctx) {
    var me = myLook(ctx.st), Z = { hit: -9, flash: 0 }, crowd = [0, 1, 2, 3, 4, 5, 6].map(function (k) { return SP().randomLook(400 + k * 13, { heightIn: 64 + k % 4 * 3 }); });
    crowd.forEach(function (lk, k) { lk.casual = { tee: ['#ff5aa8', '#18181e', '#f2f0ea', '#8e4bc7', '#2ec4b6', '#c4302b', '#ffd23f'][k], pants: '#1a1a22' }; });
    E.draw = function (g, p, t) {
      g.drawImage(clubBG(), 0, 0);
      for (var b = 0; b < 4; b++) { var a = t * 1.3 + b * 1.6; g.fillStyle = ['rgba(255,90,168,0.14)', 'rgba(46,196,182,0.14)', 'rgba(255,210,63,0.12)', 'rgba(142,75,199,0.14)'][b]; g.beginPath(); g.moveTo(40 + b * 38, 0); g.lineTo(40 + b * 38 + Math.sin(a) * 70 - 20, H); g.lineTo(40 + b * 38 + Math.sin(a) * 70 + 20, H); g.fill(); }
      crowd.forEach(function (lk, k) { put(g, spr(lk, WHITE_KIT, Math.floor(t * 2 + k) % 3 === 0 ? 'celebrate' : 'idle', Math.floor(t * 4 + k) % 2), 14 + k * 28, 112 + (k % 2) * 4 - Math.abs(Math.sin(t * 4 + k)) * 3, 1.1); });
      put(g, spr(me, WHITE_KIT, t - Z.hit < 0.3 ? 'celebrate' : 'idle', Math.floor(t * 4) % 2), 96, 148 - Math.abs(Math.sin(t * 4)) * 4, 1.7);
      if (t - Z.hit < 0.15) { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 0, W, H); }
    };
    await E.say('The DJ shouts your name over the drop. Every phone in the building turns toward you.');
    var r = await E.rhythm({ label: 'DANCE ON THE BEAT', notes: 10, bpm: 118, tap: 'DANCE', onHit: function (q) { if (q > 0) { Z.hit = E.t; E.pop(96, 60, 'note', '#ff5aa8'); } } });
    await E.say(r.q >= 0.7 ? 'The dance floor makes a circle around you. You were born for this.' : r.q >= 0.4 ? 'You hold your own. Mostly.' : 'You are seven feet tall and dancing like it. Somebody is filming.');
    var k = await E.choose('It\'s 1 AM. Now what?', [{ t: 'Up to the VIP section', sub: 'More fans. More cameras.' }, { t: 'Stay on the dance floor', sub: 'A good night' }, { t: 'Head home early', sub: 'Nothing can go wrong' }]);
    return { perf: { q: r.q, vip: k === 0, safe: k === 2 } };
  };

  // CALL HOME: a video call with your mom
  SC.mom = async function (E, ctx) {
    var st = ctx.st, P = st.player, ml = { heightIn: 65, weightLb: 150, skin: P.look ? P.look.skin : 2, hair: pick(['long', 'puffs', 'braids']), hairColor: '#3a2a20', mom: { top: pick(['#6a8a5a', '#8a3a5a', '#3a5a8a']), bot: '#2a2a34' } };
    povMount(E, { v: 'phone', k: 'free', her: { look: ml, name: 'Mom' }, me: { look: myLook(st) } });
    E.pov.line(['her', 'Hi baby!']);
    await E.say(P.origin === 'c_chosen' ? 'Your mom answers on the first ring. "Did you eat? Don\'t lie to me."' : 'Your mom answers on the first ring. The whole family is behind her, waving.', 'MOM');
    var a = await E.choose('"Did you eat today? A real meal?"', [{ t: '"Yes, Mom. Vegetables and everything."' }, { t: '"...Does a protein bar count?"' }, { t: '"I\'m a grown man, Mom."' }]);
    E.pov.react(a === 0 ? 10 : a === 1 ? 6 : -3, a === 1 ? 'funny' : 'sweet');
    E.pov.line(['her', a === 0 ? 'That\'s my baby.' : a === 1 ? 'A protein bar is not FOOD.' : 'Not to me you\'re not.']);
    await E.say(a === 0 ? '"That\'s my baby."' : a === 1 ? '"A protein bar is not FOOD."' : '"Not to me you\'re not."', 'MOM');
    var b = await E.choose('"So... are you seeing anybody?"', [{ t: 'Tell her everything' }, { t: '"Mom."' }, { t: 'Pretend the call is breaking up' }]);
    E.pov.react(b === 0 ? 9 : b === 1 ? 4 : 2, b === 2 ? 'funny' : 'sweet'); E.pov.line(['her', b === 2 ? 'I can SEE you.' : 'Okay, okay.']);
    await E.say(b === 0 ? 'She wants names. She wants photos. She is already planning the wedding.' : b === 1 ? '"Okay, okay. I\'m just asking."' : '"I can SEE you. You\'re not breaking up."', 'MOM');
    var good = (a === 0 ? 1 : 0) + (b === 0 ? 1 : 0);
    return { perf: { q: 0.5 + good * 0.25, fx: { energy: good * 3 }, text: good === 2 ? 'Twenty minutes with your mom. You feel like a kid again, in the best way.' : 'Your mom tells you she\'s proud of you. Then asks when you\'re getting married.' } };
  };

  function povMount(E, o) {
    if (!HR.DatePOV) return;
    E.cv.style.display = 'none';
    E.pov = HR.DatePOV.mount(E.pic, o);
    if (!E.pov) E.cv.style.display = '';
  }

  var TITLES = { train: '🏋️ WORKOUT · TEAM GYM', stream: '🕹️ LIVE ON STREAM', mates: '🤝 HANGING OUT', film: '📼 FILM ROOM', spa: '🧖 RECOVERY SPA', studio: '🎙️ THE STUDIO', volunteer: '🧑‍🏫 THE REC CENTER', golf: '⛳ GOLF WITH THE GM', coach: '🍝 DINNER WITH COACH', club: '🪩 NIGHT OUT', mom: '📞 CALL HOME' };
  function has(id) { return !!SC[id] && !!(HR.DatePOV && HR.DatePOV.P) && !!SP(); }
  async function play(ctx, id, arg) {
    var E = open(ctx, TITLES[id] || id.toUpperCase());
    var D = HR.Days, st = ctx.st, out = null;
    try {
      if (id === 'mates' && arg && arg.kind && D.HANGS[arg.kind]) E.el.querySelector('.ttl').textContent = D.HANGS[arg.kind].ico + ' ' + D.HANGS[arg.kind].name.toUpperCase();
      out = await SC[id](E, ctx, arg || {});
    } catch (e) { if (window.console) console.warn('activity scene', id, e); out = { perf: null }; }
    if (!out || out.cancel) { E.close(); ctx.A.refreshHub(); return; }
    if (out.done) {   // the workout ran itself
      ctx.A.save(); await E.result({ title: out.title, q: out.q, text: out.text, fx: out.fx }); E.close(); ctx.A.refreshHub(); return;
    }
    var r = D.doAct(st, id, arg, out.perf || { q: 0.55 });
    if (!r.ok) { await E.say(r.why || 'Not now.'); E.close(); ctx.A.refreshHub(); return; }
    ctx.A.save();
    var fx = r.fx.slice(); if (r.extra) fx.unshift({ k: 'chem', v: 1, t: 'Chemistry ' + r.extra.chem + ' · ' + r.extra.word });
    E.sfx(fx.some(function (c) { return c.k === 'haters'; }) ? 'bad' : 'coin');
    var q = out.perf && out.perf.q != null ? out.perf.q : null;
    await E.result({ title: (r.title || '').toUpperCase(), q: q, gw: q == null ? '' : q >= 0.85 ? 'GREAT DAY' : q >= 0.65 ? 'GOOD DAY' : q >= 0.4 ? 'OKAY DAY' : 'ROUGH DAY', text: r.text, fx: fx });
    E.close(); ctx.A.refreshHub(); if (ctx.A.twSync) ctx.A.twSync();
  }
  HR.ActScene = { has: has, play: play, SCENES: Object.keys(SC) };
})();
