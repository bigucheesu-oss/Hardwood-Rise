// v47 Hardwood Rise: every off-day activity is its own little scene (Shine: "Make all the activities have there own like
// things, like not a popup but like workout makes you do like squats or bench in your team gym and your performance is
// how good the session is, or streaming shows you in your house and theres multiple choice ... all them should have
// there own little cutscene things").
//
// One engine, eleven scenes. A small pixel canvas (192x144, scaled up crisp) with its own painter per place, a text box,
// and choices (Coach, Mom, the barbershop debate). Since v169 whatever you do with your body is really played: the gym, the
// games, the lanes, the golf, the clinic, the plunge, the club and the film are in play.js (rules in playsim.js, arcade.js). How it went comes back as perf { q 0..1, fx, text, ... } and HR.Days.doAct scales the activity with it; the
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
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function hashS(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------------------------------------------------------------- CSS
  var CSS_DONE = false;
  function css() {
    if (CSS_DONE) return; CSS_DONE = true;
    var s = document.createElement('style');
    s.textContent = [
      '.as{background:#07061a;display:flex;flex-direction:column}',
      '.as-pic{position:relative;flex:none;width:100%;aspect-ratio:4/3;max-height:52vh;display:flex;justify-content:center;background:#07061a;overflow:hidden}',
      '.as-pic canvas{height:100%;max-width:100%;aspect-ratio:4/3;image-rendering:pixelated;display:block}',
      '.as-pic .ttl{position:absolute;left:8px;top:calc(var(--sat,0px) + 8px);font:14px/1.4 var(--bd);color:#fff;background:rgba(10,8,24,.8);padding:6px 8px;border:2px solid var(--teal,#2ec4b6);max-width:70%;z-index:2}',
      '.as-hud{position:absolute;inset:0;pointer-events:none;z-index:2}',
      // v48 the 3D moments (the team gym, the stream): a taller picture, the 2D canvas out of the way
      '.as-pic.d3{aspect-ratio:auto;height:58vh;max-height:none}', '.as-pic.d3>canvas:first-child{visibility:hidden}',
      '.as-rep{position:absolute;left:0;right:0;bottom:10px;text-align:center;font:12px/1.3 var(--hd);color:#fff;text-shadow:0 2px 0 #000,0 0 8px rgba(0,0,0,.8)}',
      '.as-rep b{display:block;font-size:20px;color:#ffd23f;animation:asPop .5s steps(4)}.as-rep b.ok{color:#7af0a8}.as-rep b.bad{color:#ff7a6a}',
      '.sx-chat{position:absolute;right:0;top:0;bottom:0;width:41%;background:linear-gradient(90deg,rgba(8,6,18,.35),rgba(8,6,18,.82));border-left:1px solid rgba(142,75,199,.5);display:flex;flex-direction:column}',
      '.sx-h{font:13px/1 var(--bd);color:#c79bff;padding:calc(var(--sat,0px) + 10px) 6px 6px;border-bottom:1px solid rgba(142,75,199,.4)}',
      '.sx .as-chat{position:static;flex:1;width:auto;padding:4px;font-size:11px}', '.sx .as-chat i{background:none;border-left-color:transparent;padding:1px 2px}',
      '.sx-bot{position:absolute;left:6px;bottom:8px;display:flex;gap:6px;font:14px/1 var(--bd);color:#fff}.sx-live{background:#e8423a;padding:4px 5px}.sx-v{background:rgba(10,8,24,.8);padding:4px 5px}',
      '.sx-al{position:absolute;left:6px;right:43%;top:calc(var(--sat,0px) + 44px);text-align:center}',
      '.sx-al div{display:inline-block;background:rgba(10,8,24,.9);border:2px solid;padding:6px 8px;font:600 12px/1.25 var(--bd);color:#fff;max-width:100%}.sx-al small{display:block;font:13px/1.4 var(--bd);margin-bottom:3px}',
      '.sx-al.on div{animation:asPop .45s steps(4)}',
      '@keyframes asPop{0%{transform:scale(1.6);opacity:0}100%{transform:scale(1);opacity:1}}',
      '.as-chat{position:absolute;right:4px;top:calc(var(--sat,0px) + 40px);bottom:6px;width:31%;display:flex;flex-direction:column;justify-content:flex-end;gap:3px;overflow:hidden;font:600 11px/1.15 var(--bd);color:#fff}',
      '.as-chat i{font-style:normal;background:rgba(10,8,24,.72);padding:2px 4px;border-left:2px solid #8e4bc7;animation:asIn .25s steps(3)}',
      '.as-chat i b{color:#ffd23f;font-weight:700}',
      '.as-live{position:absolute;left:6px;bottom:6px;font:14px var(--bd);color:#fff;background:#e8423a;padding:3px 5px}',
      '.as-score{position:absolute;right:8px;top:calc(var(--sat,0px) + 8px);font:9px/1.4 var(--hd);color:#ffd23f;background:rgba(10,8,24,.8);padding:5px 7px;z-index:2}',
      '@keyframes asIn{from{opacity:0;transform:translateX(10px)}to{opacity:1;transform:none}}',
      '.as-box{flex:1;min-height:0;display:flex;flex-direction:column;padding:12px 12px calc(var(--sab,0px) + 12px);gap:10px;overflow-y:auto}',
      '.as-line{font:600 18px/1.35 var(--bd);color:var(--ink,#fff);padding:12px 12px 22px;background:var(--panel,#1a1630);border:2px solid var(--deep,#0a0818);box-shadow:inset 0 0 0 2px var(--line,#3a3460);min-height:76px;cursor:pointer;position:relative}',
      '.as-line.nar{font-style:italic;color:#d8d4f0} .as-line small{display:block;font:14px/1 var(--bd);margin-bottom:8px;color:var(--teal,#2ec4b6);font-style:normal}',
      '.as-line .more{position:absolute;right:10px;bottom:8px;font:14px var(--bd);color:var(--dim,#9d97c9)}',
      '.as-ch{display:flex;flex-direction:column;gap:8px} .as-ch .q{font:600 17px/1.3 var(--bd);color:var(--ink,#fff);margin-bottom:2px}',
      '.as-ch .btn{justify-content:flex-start;text-align:left;font:600 16px/1.2 var(--bd);text-transform:none;min-height:50px;padding:8px 12px}',
      '.as-ch .btn small{display:block;font:500 12px/1.2 var(--bd);color:var(--dim,#9d97c9);margin-top:2px}',
      '.as-bar{position:relative;height:34px;background:#1a1630;border:3px solid #0a0818;box-shadow:inset 0 0 0 2px #3a3460}',
      '.as-bar .z{position:absolute;top:0;bottom:0;background:#2fae63}.as-bar .z i{position:absolute;top:0;bottom:0;left:30%;right:30%;background:#7af0a8}',
      '.as-bar .m{position:absolute;top:-6px;bottom:-6px;width:5px;margin-left:-2px;background:#fff;box-shadow:0 0 0 2px #0a0818}',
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
  function myLook(st) { return HR.Designer && HR.Designer.street ? HR.Designer.street(st.player.look) : Object.assign({}, st.player.look, { casual: true }); }
  var WHITE_KIT = { primary: '#ffffff', secondary: '#ffffff', number: '' };
  function ball(p, x, y) { p.disc(x, y, 4, OL); p.disc(x, y, 3, '#e8772e'); p.r(x - 3, y, 7, 1, '#7a3a12'); p.r(x, y - 3, 1, 7, '#7a3a12'); p.r(x - 2, y - 2, 1, 1, '#f8b070'); }

  // ---------------------------------------------------------------- places (painted once, cached)
  var BG = {};
  function bg(key, paint) { if (BG[key]) return BG[key]; var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d'); g.imageSmoothingEnabled = false; var p = HR.DatePOV.P(g); try { paint(g, p); } catch (e) { if (window.console) console.warn('bg', key, e); } BG[key] = c; return c; }
  function noise(g, x, y, w, h, n, cols) { for (var i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(Math.round(x + Math.random() * w), Math.round(y + Math.random() * h), 1, 1); } }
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
  // the 3D gym: pick the work, the room moves you there, and your thumbs do the rep (HR.Play.gym)
  var TRAIN_SAY = function (a, spot) { return pick({ squat: ['Two plates a side. Chalk up. Every rep has to be deep.', 'The strength coach loads the bar and stands behind you. "All the way down."'], bench: [(spot ? spot.first : 'A teammate') + ' spots you. "Eight clean reps. I\'m not touching it."', 'Bench day. The whole weight room is pretending not to watch.'], slide: ['Cone to cone, low, quick feet. The coach has a stopwatch.', 'Defensive slides until your legs burn. Stay low.'], shoot: ['Form shooting: elbow in, hold the follow-through. Every shot has to be pure.', 'Just you, a rack of balls and the rim. Find your release.'], drib: ['Five cones, game speed, no looking down.', 'Cone dribbling at game speed. Keep it tight.'] }[a]); };
  async function train3D(E, ctx, G3, st, list, spot) {
    E.ends.push(function () { G3.stop(); });
    var i = await E.choose('The team gym. What are you working on today?', list.map(function (x) { return { t: x.n, sub: x.sub }; }));
    var ex = list[i], P = st.player, ph = { strength: 65, speed: 70 }; G3.drill(ex.a); try { ph = HR.Sim.physicals(P.look, P.attrs, P.pos) || ph; } catch (e) {}
    await E.say(TRAIN_SAY(ex.a, spot));
    // v169 (Shine: "tap on the green to get perfect, rework them"): no more meter. You lift the bar, you slide, you weave, you shoot
    var r = await HR.Play.gym(E, G3, { a: ex.a, attrs: P.attrs, strength: ph.strength, speed: ph.speed, spot: spot });
    var tr = ctx.A.trainRun ? ctx.A.trainRun(ex.g, r.q) : null;
    if (!tr || !tr.ok) { await E.say((tr && tr.reason) || 'The gym is closed.'); return { cancel: 1 }; }
    HR.Days.useSlot(st, 'day'); HR.Days.ensure(st).used.train = 1;
    if (tr.up) E.sfx('perfect');
    var fx = [{ k: 'xp', v: tr.xp, t: '+' + tr.xp + ' XP' }, { k: 'energy', v: -20, t: '−20 energy' }]; if (tr.statUp) fx.unshift({ k: 'xp', v: 1, t: 'BREAKTHROUGH' });
    var DONE = { squat: ['Every rep to depth. Your legs are shaking on the way out.', 'Solid set. Your legs will feel it tomorrow.', 'Not the set you wanted. The strength coach writes something down.'],
      bench: [(spot ? spot.first : 'Your spotter') + ' never touched the bar.', 'Good set. The last one was a grind.', (spot ? spot.first : 'Your spotter') + ' had to help you rack it.'],
      slide: ['Low and quick the whole way. The coach shows you the stopwatch.', 'Decent feet. A couple of them got away from you.', 'You were chasing the light the whole time. The coach sighs.'],
      shoot: ['The release feels automatic.', 'Your form is getting there.', 'You stay late to fix it.'],
      drib: ['Tight handle, eyes up.', 'You only lost it a couple of times. Not bad.', 'The ball spent more time in the corner than in your hands.'] }[ex.a];
    var txt = r.line + '. ' + DONE[r.q >= 0.8 ? 0 : r.q >= 0.45 ? 1 : 2] + ' Your ' + ex.g.toLowerCase().replace('defence', 'defense') + ' went up.';
    return { done: 1, q: r.q, title: ex.n.toUpperCase(), text: txt, fx: fx };
  }
  SC.train = async function (E, ctx) {
    var st = ctx.st, team = ctx.A.myTeam ? ctx.A.myTeam() : { primary: '#c4302b', secondary: '#fff' }, me = st.player.look;
    var groups = ctx.A.groups ? ctx.A.groups() : null, list = EX.filter(function (x) { return !groups || groups[x.g]; });
    var mates = HR.Days.mates(st, 6), spot = mates[1] || mates[0], G3 = null, gk = { primary: team.primary, secondary: team.secondary, number: '' }, gmates = [spot].concat(mates.filter(function (m) { return m !== spot; })).filter(Boolean).slice(0, 3);
    E.pic.classList.add('d3');
    try { G3 = HR.Arrival.gym({ host: E.pic, team: team, me: { look: me, kit: gk }, mates: gmates.map(function (m) { return { look: m.look, kit: gk }; }), drill: 'squat' }); } catch (e) { if (window.console) console.warn('gym 3d', e); G3 = null; }
    if (!G3) { G3 = HR.Play.gym2D(E, { look: me, kit: gk }); }   // no 3D on this device: the same lifts and drills on a flat floor
    return train3D(E, ctx, G3, st, list, spot);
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
  // v169: you play the thing. HR.Play.stream is the game, your face, the chat and the donations; this only says whose room it is
  SC.stream = async function (E, ctx) {
    var st = ctx.st, tier = 0;
    try { (HR.Money && HR.Money.owned ? HR.Money.owned(st, 'homes') : []).forEach(function (o) { var h = HR.Homes && HR.Homes.get ? HR.Homes.get(o.id) : null; if (h && h.tier > tier) tier = h.tier; }); } catch (e) { tier = 0; }
    var r = await HR.Play.stream(E, { me: myLook(st), name: String(st.player.name || '').split(' ').pop(), number: st.player.number, team: ctx.A.myTeam ? ctx.A.myTeam() : null, tier: tier, fans: +st.player.fans || 0, qs: shuffle(STREAMQ) });
    return r ? { perf: r.perf } : { cancel: 1 };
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
    if (kind === 'games') {   // v169: the real games, him on the other controller
      E.hud.innerHTML = ''; var gr = await HR.Play.couch(E, { me: me, mate: m, look: ml }); if (!gr) return { cancel: 1 };
      return { perf: { q: gr.q, text: gr.won ? 'You win the night ' + gr.a + '-' + gr.b + '. ' + m.first + ' is buying dinner and is not happy about it.' : m.first + ' takes it ' + gr.b + '-' + gr.a + '. You buy dinner. ' + m.first + ' orders everything.' } };
    }
    if (kind === 'bowl') {   // v169: a real lane, real pins, five frames against him
      E.hud.innerHTML = ''; var bw = await HR.Play.bowl(E, { me: me, look: ml, name: m.first, id: m.id }); if (!bw) return { cancel: 1 };
      return { perf: { q: bw.q, text: 'You bowl a ' + bw.a + (bw.strikes ? ' with ' + bw.strikes + ' strike' + (bw.strikes > 1 ? 's' : '') : '') + '. ' + m.first + ' bowls a ' + bw.b + '. ' + (bw.won ? pick([m.first + ' blames the shoes.', m.first + ' says the lanes are rigged.']) : bw.tie ? 'Nobody is happy with a tie.' : m.first + ' frames the score sheet.') } };
    }
    // v48 (Shine: "1v1ing your teammate will make it a actual 1v1 on a concrete court with a crowd around you guys"): the park
    // is a real live 1v1 on the street court (ui.js startStreet). This overlay steps aside while you play, then shows how it went.
    if (kind === 'park' && ctx.A.street) {
      var res = await atPark(E, ctx, { pid: m.id, to: 11 });
      if (res) {
        var L = res.line || {}, mg = res.us - res.them, sl = L.pts + ' point' + (L.pts === 1 ? '' : 's') + ' on ' + (L.fgm || 0) + '-of-' + (L.fga || 0) + (L.stl ? ', ' + L.stl + ' steal' + (L.stl > 1 ? 's' : '') : '') + (L.blk ? ', ' + L.blk + ' block' + (L.blk > 1 ? 's' : '') : '') + '.';
        if (res.quit) return { perf: { q: 0.25, text: 'You walk off at ' + res.us + '-' + res.them + '. ' + m.first + ' calls it a forfeit, loudly, to everybody at the fence.' } };
        if (res.won) return { perf: { q: clamp(0.78 + mg / 40, 0.78, 1), text: (mg >= 6 ? 'You run ' + m.first + ' off the court, ' + res.us + '-' + res.them + '. Somebody at the fence filmed the whole thing.' : 'You take it ' + res.us + '-' + res.them + '. ' + m.first + ' wants a rematch before you have even caught your breath.') + ' ' + sl } };
        return { perf: { q: clamp(0.62 - (res.them - res.us) / 40, 0.38, 0.6), text: (res.them - res.us <= 2 ? m.first + ' gets you ' + res.them + '-' + res.us + ' in a war. You both needed that.' : m.first + ' beats you ' + res.them + '-' + res.us + '. You will be hearing about this at practice for a month.') + ' ' + sl } };
      }
    }
    return { cancel: 1 };   // no court to play on here
  };
  // the court itself (ui.js startStreet) while this overlay steps aside, and the last frame behind the card afterwards
  async function atPark(E, ctx, o) {
    E.el.style.visibility = 'hidden';
    var res = await new Promise(function (resolve) { var ok = false; try { ok = ctx.A.street(Object.assign({ done: resolve }, o)); } catch (e) { if (window.console) console.warn('street', e); ok = false; } if (!ok) resolve(null); });
    E.el.style.visibility = ''; if (!res) return null;
    E.hud.innerHTML = '';
    if (res.pic) { E.draw = null; E.cv.style.visibility = 'hidden'; E.pic.style.background = '#07061a url(' + res.pic + ') center/cover no-repeat'; } else E.pic.style.display = 'none';
    return res;
  }
  // v170 (Shine: "challenge them to a 1v1 at the park"): a player off another team who said yes (challenge.js)
  SC.chal = async function (E, ctx, arg) {
    var st = ctx.st, C = HR.Challenge, p = C && C.who(st, arg.pid), t = p && C.teamOf(st, p.id); if (!p || C.canPlay(st, p.id) || !ctx.A.street) return { cancel: 1 };
    var f = String(p.name).split(' ')[0], r = C.available(st).filter(function (x) { return x.id === p.id; })[0], rc = r && r.rec, gap = C.hisName(st, p) - C.myName(st);
    var note = rc && rc[0] + rc[1] ? (rc[0] > rc[1] ? f + ' has been waiting to get this one back. You lead it ' + rc[0] + '-' + rc[1] + '.' : rc[1] > rc[0] ? f + ' leads the two of you ' + rc[1] + '-' + rc[0] + '. He brought that up before he said hello.' : 'The two of you are even at ' + rc[0] + '-' + rc[1] + '. Not after tonight.')
      : gap > 0.15 ? 'Word got out that ' + p.name + ' is at the park. Nobody here came to see you. Yet.' : gap < -0.15 ? f + ' told everybody he was playing you tonight. They all came to see if he was lying.' : 'Two pros, one rim. The ' + (t ? t.name : 'other guys') + ' probably do not know he is here.';
    var res = await atPark(E, ctx, { pid: p.id, mate: p, team: t, to: 11, note: note }); if (!res) return { cancel: 1 };
    arg.res = { won: res.won, quit: res.quit, us: res.us, them: res.them };
    var L = res.line || {}, mg = res.us - res.them, sl = (L.pts || 0) + ' point' + (L.pts === 1 ? '' : 's') + ' on ' + (L.fgm || 0) + '-of-' + (L.fga || 0) + (L.stl ? ', ' + L.stl + ' steal' + (L.stl > 1 ? 's' : '') : '') + (L.blk ? ', ' + L.blk + ' block' + (L.blk > 1 ? 's' : '') : '') + '.';
    if (res.quit) return { perf: { q: 0.1, text: 'You walk off at ' + res.us + '-' + res.them + '. Every phone at the fence was filming.' } };
    if (res.won) return { perf: { q: clamp(0.78 + mg / 40, 0.78, 1), text: (mg >= 6 ? 'You take ' + p.name + ' apart, ' + res.us + '-' + res.them + '. The video is everywhere before you get home.' : 'You get him ' + res.us + '-' + res.them + '. ' + f + ' daps you up and asks when you are free again.') + ' ' + sl } };
    return { perf: { q: clamp(0.62 + mg / 40, 0.38, 0.6), text: (mg >= -2 ? f + ' gets you ' + res.them + '-' + res.us + '. Two possessions, maybe. The whole park saw how close it was.' : f + ' beats you ' + res.them + '-' + res.us + '. Now you know what that looks like up close.') + ' ' + sl } };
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

  // THE FILM ROOM: tomorrow's team in the real match engine, cut into clips of what their best man does (v169)
  SC.film = async function (E, ctx) {
    var st = ctx.st, ng = ctx.A.sim ? ctx.A.sim('nextGame', st) : null, my = ctx.A.myTeam(), op = ng && ng.opp ? (ctx.A.teamById ? ctx.A.teamById(ng.opp.id || ng.opp) : null) : null, T = st.league.teams;
    if (!op) op = T.filter(function (t) { return t !== my; })[hashS(String(st.season) + st.week) % (T.length - 1)];
    var s = ctx.A.sim('exhibition', st, op.id, my.id), ord = s.lu.us.slice().sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); }), star = ord[0], looks = {}, names = {};
    op.roster.concat(my.roster, [st.player]).forEach(function (p) { if (p) { looks[p.id] = { look: p.look, number: p.number }; names[p.id] = p.name; } }); s.lu.us.concat(s.lu.them).forEach(function (p) { if (!looks[p.id] && p.look) looks[p.id] = { look: p.look, number: p.number }; });
    var wh = { primary: '#f4f2ec', secondary: my.primary, number: '' }, r = await HR.Play.film(E, { film: { Match: HR.Match, us: s.lu.us, them: s.lu.them, plans: s.gplan, coach: HR.Coach, ids: ord.slice(0, 3).map(function (p) { return p.id; }), seed: hashS(st.season + ':' + (ng ? ng.week : 0) + op.id) % 90000, n: 6 }, looks: looks, names: names, star: star.name, kits: [{ primary: op.primary, secondary: op.secondary, number: '' }, wh] });
    if (!r) return { cancel: 1 }; var fx = {}, edge = r.n && ng ? (r.right >= 5 ? 4 : r.right >= 4 ? 3 : r.right >= 3 ? 2 : 0) : 0, k = ng ? (st.season || 0) + ':' + st.phase + ':' + ng.week : '';
    if (edge && !(st.glow && st.glow.k === k && st.glow.c >= edge)) { st.glow = { k: k, e: st.glow && st.glow.k === k ? st.glow.e : 0, c: edge, n: 'The film on ' + op.name, film: 1 }; }
    return { perf: { q: r.q, fx: fx, text: !r.n ? 'You watched three hours of tape. Some of it went in.' : 'You called ' + r.right + ' of ' + r.n + '. ' + (r.most ? 'On tape, ' + star.name + ' mostly ' + r.most.replace('attacks', 'attacks') + '. ' : '') + (edge ? 'You walk into tomorrow knowing what is coming: +' + edge + ' composure for the game.' : 'Some of it went in.') } };
  };

  // THE SPA: the cold plunge. Your breath, your heart, and when you climb out (v169)
  SC.spa = async function (E, ctx) {
    var P = ctx.st.player, tough = 60; try { tough = (HR.Sim.physicals(P.look, P.attrs, P.pos).strength + (P.traits && +P.traits.composure || 60)) / 2; } catch (e) {}
    var r = await HR.Play.plunge(E, { me: myLook(ctx.st), tough: tough }); if (!r) return { cancel: 1 };
    var mm = Math.floor(r.secs / 60) + ':' + ('0' + r.secs % 60).slice(-2);
    return { perf: { q: r.q, text: (r.why === 'panic' ? 'Your heart ran away from you and you were out at ' + mm + ', swearing. The massage helps.' : r.secs > 255 ? mm + ' in the ice. The trainer had to tell you to get out. You can\'t feel your feet, but they feel great.' : r.secs >= 150 ? mm + ' in the ice, a long massage, a nap. Your legs feel brand new.' : 'Out at ' + mm + '. Short, but the massage did its job.') } };
  };

  // THE REC CENTER: a clinic for forty kids. They cut, you pass (v169)
  SC.volunteer = async function (E, ctx) {
    var A = ctx.st.player.attrs || {}, r = await HR.Play.clinic(E, { me: myLook(ctx.st), pass: A.pass }); if (!r) return { cancel: 1 };
    await E.say(r.q >= 0.6 ? 'They want one more. They have wanted one more for twenty minutes. You sign everything they own.' : 'Not every pass found a pair of hands. The kids think it\'s the funniest thing that has ever happened.');
    return { perf: { q: r.q, only: 1, text: r.pts + ' bucket' + (r.pts === 1 ? '' : 's') + ' for the kids, ' + r.stride + ' of them hit in stride. ' + (r.q >= 0.6 ? 'One of them asks if you can come back on Tuesday. And Wednesday.' : 'You promise to come back and do better.') } };
  };

  // GOLF WITH THE GM: three real holes, then the last putt (v169)
  SC.golf = async function (E, ctx) {
    var t = ctx.A.myTeam ? ctx.A.myTeam() : null, gm = t && t.gm ? t.gm.name : 'the GM', gl = t && t.gm && t.gm.look ? Object.assign({}, t.gm.look) : SP().randomLook(hashS(gm) % 9999, { heightIn: 71, weightLb: 205 }); gl.casual = { tee: '#f4f0ea', pants: '#3a4a6e' };
    var r = await HR.Play.golf(E, { me: myLook(ctx.st), gmLook: gl, gm: gm }); if (!r) return { cancel: 1 }; var d = r.you - r.gm;
    var k = await E.choose('The last green. ' + gm + ' has two feet left' + (d === 0 ? ' to stay level with you.' : d < 0 ? ' and is already losing to you.' : ' to finish you off.'), [{ t: 'Concede it. "That\'s good."' }, { t: 'Make them putt it' }, { t: 'Cough during the backswing' }]);
    var bonus = k === 0 ? 0.35 : k === 1 ? 0.15 : -0.1, sc = 'You shot ' + r.you + ' (par ' + r.par + ') to ' + r.gm + ' for ' + gm + '. ';
    await E.say(k === 0 ? 'A long handshake. "You\'re a good one."' : k === 1 ? 'It drops. The GM celebrates like it was a title.' : 'It slides by. A long stare. Then a laugh. Mostly.');
    return { perf: { q: clamp(r.q * 0.65 + bonus, 0.05, 1), text: sc + (k === 0 ? 'You gave away the last one. The GM noticed.' : k === 1 ? 'A fair round. You will hear about it all week.' : 'That cough will be remembered.') } };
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

  // THE NIGHT OUT: you walk the club (v169)
  SC.club = async function (E, ctx) {
    var st = ctx.st, rel = null, song = ''; try { rel = HR.Love && HR.Love.status ? HR.Love.status(st) : null; } catch (e) {} try { var sg = HR.Songs && HR.Songs.ensure(st), L = sg && (sg.songs || sg.list || []); if (L && L.length) song = L[L.length - 1].title || L[L.length - 1].name || ''; } catch (e) {}
    var r = await HR.Play.club(E, { me: myLook(st), cash: +st.player.cash || 0, single: !(rel && rel.serious), song: song }); if (!r) return { cancel: 1 };
    var b = []; if (r.circle) b.push('The dance floor made a circle around you.'); if (r.photos) b.push(r.photos + ' photo' + (r.photos > 1 ? 's' : '') + ' with fans.'); if (r.viral) b.push('One picture of you dancing is everywhere, the good way.');
    return { perf: { q: r.q, vip: r.vip, safe: r.safe, caught: r.caught, met: r.met, text: b.join(' '), fx: { cash: -r.cash, energy: r.en, fansP: r.photos * 0.0003 + r.viral * 0.002 } } };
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

  var TITLES = { chal: '🏀 1V1 AT THE PARK', train: '🏋️ WORKOUT · TEAM GYM', stream: '🕹️ LIVE ON STREAM', mates: '🤝 HANGING OUT', film: '📼 FILM ROOM', spa: '🧖 RECOVERY SPA', volunteer: '🧑‍🏫 THE REC CENTER', golf: '⛳ GOLF WITH THE GM', coach: '🍝 DINNER WITH COACH', club: '🪩 NIGHT OUT', mom: '📞 CALL HOME' };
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
    var fx = r.fx.slice(); if (r.extra && r.extra.rec) fx.unshift({ k: 'xp', v: 1, t: 'You ' + r.extra.rec[0] + ', ' + String(r.extra.name).split(' ')[0] + ' ' + r.extra.rec[1] }); else if (r.extra) fx.unshift({ k: 'chem', v: 1, t: 'Chemistry ' + r.extra.chem + ' · ' + r.extra.word });
    E.sfx(fx.some(function (c) { return c.k === 'haters'; }) ? 'bad' : 'coin');
    var q = out.perf && out.perf.q != null ? out.perf.q : null;
    await E.result({ title: (r.title || '').toUpperCase(), q: q, gw: q == null ? '' : q >= 0.85 ? 'GREAT DAY' : q >= 0.65 ? 'GOOD DAY' : q >= 0.4 ? 'OKAY DAY' : 'ROUGH DAY', text: r.text, fx: fx });
    E.close(); ctx.A.refreshHub(); if (ctx.A.twSync) ctx.A.twSync();
  }
  HR.ActScene = { has: has, play: play, SCENES: Object.keys(SC) };
})();
