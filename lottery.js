/* Hardwood Rivals: the draft lottery show (v102, Shine). The drum holds the balls of every team still alive for a better
   pick. Picks are read out from the last one to #1: each time, that team's balls leave the drum and it goes on the board,
   so whoever is still bouncing around has moved up. The last two are opened together: #2 would give #1 away. The result was drawn by frontoffice.js; nothing is decided here.
   HR.Lottery.play({ view, me, year, teamById, logo, Snd, reduced, app, doneLabel }) -> Promise, resolved when it is closed. */
(function (HR) {
  'use strict';
  const W = 176, H = 150, CX = 88, CY = 82, RAD = 62, BR = 9, TUBE = 11;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = x => (Math.round(x * 1000) / 10).toFixed(1) + '%';
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // one ping-pong ball: white, a rim in the team's colour, its logo in the middle
  function ballArt(t) {
    const c = canvas(BR * 2, BR * 2), g = c.getContext('2d');
    for (let y = 0; y < BR * 2; y++) for (let x = 0; x < BR * 2; x++) {
      const dx = x + 0.5 - BR, dy = y + 0.5 - BR, d = Math.hypot(dx, dy); if (d > BR) continue;
      g.fillStyle = d > BR - 1 ? '#0a0918' : d > BR - 2.6 ? t.primary || '#ff5a4e' : dx + dy > 6 ? '#cfcbe6' : '#f7f5ff'; g.fillRect(x, y, 1, 1);
    }
    try { g.imageSmoothingEnabled = true; g.drawImage(HR.Sprites.logo(t), 3, 3, BR * 2 - 6, BR * 2 - 6); } catch (e) { /* the colours are enough */ }
    return c;
  }

  // the machine: a glass drum with air from below, and a tube on top that the called ball leaves by
  function drum(cv, rows, teamById) {
    const g = cv.getContext('2d'), balls = []; cv.width = W; cv.height = H;
    rows.forEach(r => { const art = ballArt(teamById(r.own) || {}); for (let i = 0; i < r.balls; i++) balls.push({ id: r.id, art, x: CX + (Math.random() - 0.5) * 80, y: CY + (Math.random() - 0.3) * 60, vx: 0, vy: 0, s: 1 }); });
    let power = 0.35, clock = 0;
    const bg = canvas(W, H), b = bg.getContext('2d'), px = (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(x, y, w, h); };
    px(CX - TUBE - 2, 0, TUBE * 2 + 4, 24, '#4c4688'); px(CX - TUBE, 0, TUBE * 2, 26, '#1b1840'); px(CX - TUBE + 1, 0, 2, 22, '#6f68b5');
    for (let i = 0; i < 12; i++) px(CX - 50 + i * 2, H - 14 + i, 100 - i * 4, 1, i < 2 ? '#ffd23f' : i % 4 ? '#5a3a1a' : '#8a5a22');
    for (let y = -RAD - 3; y <= RAD + 3; y++) for (let x = -RAD - 3; x <= RAD + 3; x++) {
      const d = Math.hypot(x, y), hole = y < 0 && Math.abs(x) < TUBE; if (d > RAD + 3 || (hole && d > RAD - 2)) continue;
      px(CX + x, CY + y, 1, 1, d > RAD + 1 ? '#8d86d6' : d > RAD - 0.5 ? '#3d3870' : (x + y < -60 && d > RAD - 9 && d < RAD - 5) ? '#5a54a0' : '#17143a');
    }
    function step(dt) {
      clock += dt;
      for (let i = balls.length - 1; i >= 0; i--) {
        const q = balls[i];
        if (q.out) {   // called: into the tube. The team's other balls drop out of the bottom
          q.t += dt;
          if (q.out === 'up') { q.x += (CX - q.x) * Math.min(1, dt * 14); q.y -= dt * (q.t < 0.18 ? 60 : 330); } else { q.s -= dt * 4; }
          if (q.y < -BR || q.s <= 0) balls.splice(i, 1); continue;
        }
        q.vy += 240 * dt; const under = Math.max(0, (q.y - CY + 30) / RAD);
        q.vy -= under * power * (560 + Math.random() * 900) * dt * (1.35 - Math.abs(q.x - CX) / RAD) * Math.max(0, 1 + 1.6 * Math.sin(clock * 5 + i * 1.7));   // the air comes in gusts, so nobody hangs still
        q.vx += (Math.random() - 0.5) * 900 * power * dt;
        q.vx *= 1 - dt * 0.6; q.vy *= 1 - dt * 0.6; q.x += q.vx * dt; q.y += q.vy * dt;
        const dx = q.x - CX, dy = q.y - CY, d = Math.hypot(dx, dy) || 1, lim = RAD - BR - 1;
        if (d > lim) { const nx = dx / d, ny = dy / d, v = q.vx * nx + q.vy * ny; q.x = CX + nx * lim; q.y = CY + ny * lim; if (v > 0) { q.vx -= 1.7 * v * nx; q.vy -= 1.7 * v * ny; } }
      }
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
        const p = balls[i], q = balls[j]; if (p.out || q.out) continue;
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01, o = BR * 2 - 1 - d; if (o <= 0) continue;
        const nx = dx / d, ny = dy / d, v = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        p.x -= nx * o / 2; p.y -= ny * o / 2; q.x += nx * o / 2; q.y += ny * o / 2;
        if (v < 0) { p.vx += v * nx * 0.9; p.vy += v * ny * 0.9; q.vx -= v * nx * 0.9; q.vy -= v * ny * 0.9; }
      }
    }
    function draw() {
      g.imageSmoothingEnabled = false; g.clearRect(0, 0, W, H); g.drawImage(bg, 0, 0);
      balls.forEach(q => { const r = Math.max(1, Math.round(BR * 2 * q.s)); g.drawImage(q.art, Math.round(q.x - r / 2), Math.round(q.y - r / 2), r, r); });
      g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(CX - 40, CY - 40, 3, 34); g.fillRect(CX - 35, CY - 47, 3, 10);
    }
    return { step, draw, balls, power: v => { power = v; }, call(id) { let up = false; balls.forEach(q => { if (q.id === id && !q.out) { q.out = up ? 'drop' : 'up'; q.t = 0; up = true; } }); } };
  }

  function play(o) {
    if (document.getElementById('hr-lot')) return Promise.resolve();
    const V = o.view, me = o.me, T = id => o.teamById(id) || { id, abbr: '?', city: '', name: '?', primary: '#9d97c9' }, S = o.Snd;
    const rows = V.rows.filter(r => !r.out).sort((a, b) => a.pick - b.pick), n = rows.length, out = V.rows.filter(r => r.out), top = Math.min(5, n);
    const img = o.logo || ((t, c) => `<img class="logo ${c || ''}" src="${HR.Sprites.logo(t).toDataURL()}" alt="">`), snd = (k, a) => { try { S && S[k] && S[k](...a); } catch (e) { /* quiet */ } };
    const mine = V.rows.filter(r => r.own === me), lent = V.rows.filter(r => r.id === me && r.own !== me);
    const root = document.createElement('div'); root.id = 'hr-lot'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Draft lottery'); if (o.reduced) root.className = 'quick';
    root.innerHTML = `<div class="lo-top"><b>${esc(o.year)} DRAFT LOTTERY</b><button data-lo="skip">SKIP ›</button></div>
      <div class="lo-main"><canvas aria-hidden="true"></canvas><div class="lo-call pre" aria-live="polite"></div></div>
      <div class="lo-board"></div><div class="lo-foot"><button class="btn big gold" data-lo="go"></button></div>`;
    const $ = q => root.querySelector(q), call = $('.lo-call'), board = $('.lo-board'), go = $('[data-lo=go]');
    const via = r => r.own !== r.id ? `<small class="via">FROM THE ${esc(T(r.id).name.toUpperCase())}</small>` : '';
    const move = r => { const d = r.seed - r.pick; return d > 0 ? `<i class="up">▲${d}</i>` : d < 0 ? `<i class="dn">▼${-d}</i>` : '<i>=</i>'; };
    let D = null, next = n, raf = 0, last = 0, timer = 0, busy = false, ended = false, close;
    const done = new Promise(r => { close = r; });
    const isMine = r => r.own === me;

    // ---- before the draw: who has how many balls, and what yours are worth
    const mineLine = mine.length ? mine.map(r => `<p class="lo-you">${img(T(r.id), 'xs')}<span>${r.own === r.id ? 'YOUR TEAM' : 'YOU OWN THE ' + esc(T(r.id).name.toUpperCase()) + ' PICK'}<b>${r.out ? 'NO BALLS' : `${r.balls} BALL${r.balls === 1 ? '' : 'S'} · ${pct(r.p1)} AT #1`}</b></span></p>`).join('')
      : lent.length ? `<p class="lo-you">${img(T(me), 'xs')}<span>YOUR TEAM'S PICK<b>TRADED TO THE ${esc(T(lent[0].own).name.toUpperCase())}</b></span></p>` : '';
    call.innerHTML = `<h2>${rows.reduce((s, r) => s + r.balls, 0)} BALLS · ${n} TEAMS</h2>${mineLine}${V.prize ? `<p class="lo-prize"><small>${V.prize.gen ? 'GENERATIONAL PROSPECT' : 'TOP OF THE CLASS'}</small><b>${esc(V.prize.name)}</b><span>${esc(V.prize.pos)} · AGE ${V.prize.age}${V.prize.from ? ' · ' + esc(V.prize.from.toUpperCase()) : ''}</span>${V.prize.s2 && window.HR.CollegeUI ? window.HR.CollegeUI.stars(V.prize.s2) : ''}</p>` : ''}`;
    board.innerHTML = `<div class="lo-groups">${V.groups.map((G, g) => { const L = rows.filter(r => r.g === g); return L.length ? `<div><span><b>${G.balls}</b> BALL${G.balls === 1 ? '' : 'S'} EACH<small>${esc(G.label)}</small></span><em>${L.map(r => img(T(r.own), 'xs')).join('')}</em></div>` : ''; }).join('')}
      ${out.length ? `<div class="no"><span><b>0</b> BALLS<small>Above second apron</small></span><em>${out.map(r => img(T(r.own), 'xs')).join('')}</em></div>` : ''}</div>`;
    go.textContent = 'START THE LOTTERY';

    const cell = p => { const r = rows[p - 1], open = p > next, t = T(r.own); return `<div class="lo-c ${open ? 'open' : ''} ${open && isMine(r) ? 'me' : ''} ${p <= top ? 'top' : ''}" style="--tc:${open ? t.primary : 'transparent'}"><b>${p}</b>${open ? `${img(t, 'xs')}<span>${esc(t.abbr)}</span>${move(r)}` : '<u>?</u>'}</div>`; };
    function drawBoard() { board.innerHTML = `<div class="lo-grid">${rows.map((r, i) => cell(i + 1)).join('')}</div>`; }
    function reveal() {
      const r = rows[next - 1], t = T(r.own), big = next <= top, one = next === 1, d = r.seed - r.pick; next--;
      if (!one) D.call(r.id); drawBoard();   // the winner's balls stay in the drum
      root.style.setProperty('--tc', t.primary);
      call.className = 'lo-call hit' + (big ? ' big' : '') + (one ? ' one' : '') + (isMine(r) ? ' me' : ''); void call.offsetWidth; call.classList.add('in');
      call.innerHTML = `<h2>${one ? 'THE #1 PICK' : 'PICK #' + r.pick}</h2>${img(t, 'lg')}<strong>${esc((t.city + ' ' + t.name).toUpperCase())}</strong>${via(r)}
        <p>${one ? `${r.w}-${r.l} · HAD A ${pct(r.p1)} CHANCE` : d > 0 ? `UP ${d} SPOT${d === 1 ? '' : 'S'}` : d < 0 ? `DOWN ${-d} SPOT${d === -1 ? '' : 'S'}` : 'RIGHT WHERE THEY STARTED'}</p>`;
      if (one) { snd('play', ['cheer']); snd('noise', [0.5, 0.09, 900]); [262, 330, 392, 523, 659].forEach((f, i) => snd('tone', [f, 0.8, 'triangle', 0.09, 0, i * 0.08])); confetti(t); }
      else if (big) { snd('noise', [0.3, 0.07, 1100]); snd('tone', [d >= 0 ? 523 : 262, 0.4, 'triangle', 0.08, d >= 0 ? 120 : -80]); }
      else snd('play', ['tick']);
      if (isMine(r) && !one) snd('tone', [d >= 0 ? 659 : 220, 0.5, 'triangle', 0.08, 0, 0.12]);
    }
    function confetti(t) {
      if (o.reduced) return; const box = document.createElement('div'); box.className = 'lo-conf';
      box.innerHTML = Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${[t.primary, t.secondary || '#fff', '#ffd23f'][i % 3]};animation-delay:${(i % 9) * 0.11}s"></i>`).join(''); root.appendChild(box);
    }
    function wait(ms, f) { clearTimeout(timer); timer = setTimeout(f, o.reduced ? Math.min(ms, 350) : ms); }
    function label() {
      if (next === 0) { go.textContent = o.doneLabel || 'CONTINUE'; go.disabled = false; $('[data-lo=skip]').style.display = 'none'; return; }
      go.textContent = next === top ? 'OPEN THE TOP ' + top : next === 2 ? 'WHO GETS #1?' : 'OPEN PICK #' + next; go.disabled = false;
    }
    // picks outside the top five go by on their own; the top five wait for you
    function auto() { if (next <= top) { if (D) D.power(1); label(); return; } go.disabled = true; go.textContent = 'READING THE PICKS'; reveal(); wait(next > top ? 900 : 1300, auto); }
    function press() {
      if (busy) return;
      if (next === 0) return finish();
      if (root.dataset.on !== '1') { root.dataset.on = '1'; drawBoard(); call.className = 'lo-call'; call.innerHTML = '<h2>THE DRUM IS SPINNING</h2>'; D.power(1); go.disabled = true; go.textContent = 'GOOD LUCK'; snd('play', ['whoosh']); wait(1100, auto); return; }
      if (next > top) return;
      busy = true; go.disabled = true; go.textContent = '…'; D.power(1.5);   // a drum roll, longer the closer it gets to #1
      const two = next <= 2, roll = two ? 2000 : 700 + (top - next) * 130, k = Math.floor(roll / 90); for (let i = 0; i < k; i++) snd('tone', [i % 2 ? 92 : 110, 0.07, 'triangle', 0.05 + 0.08 * i / k, -30, i * 0.09]);
      call.className = 'lo-call'; call.innerHTML = `<h2>${two ? 'THE #1 PICK' : 'PICK #' + next}</h2><strong class="lo-dots">GOES TO…</strong><p class="lo-left">${rows.slice(0, next).sort((a, b) => a.seed - b.seed).map(r => img(T(r.own), 'xs')).join('')}</p>`;
      wait(roll, () => { if (next === 2) { D.call(rows[1].id); next = 1; } reveal(); busy = false; D.power(1); label(); });
    }
    function skip() { if (next === 0) return finish(); clearTimeout(timer); busy = false; root.dataset.on = '1'; while (next > 1) { D.call(rows[next - 1].id); next--; } reveal(); label(); }
    function finish() { if (ended) return; ended = true; clearTimeout(timer); cancelAnimationFrame(raf); root.classList.add('bye'); if (o.app) o.app.inert = false; setTimeout(() => root.remove(), o.reduced ? 0 : 260); close(); }
    root.addEventListener('click', e => { const b = e.target.closest('[data-lo]'); if (!b || b.disabled) return; if (b.dataset.lo === 'skip') skip(); else press(); });
    document.body.appendChild(root); if (o.app) o.app.inert = true; go.focus({ preventScroll: true });
    D = drum($('canvas'), rows, o.teamById);
    for (let i = 0; i < 40; i++) D.step(1 / 60);
    const tick = now => { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; for (let k = 0; k < 2; k++) D.step(dt / 2); D.draw(); raf = requestAnimationFrame(tick); };
    if (o.reduced) { D.draw(); const r0 = reveal; reveal = function () { r0(); D.balls.slice().forEach(q => { if (q.out) D.balls.splice(D.balls.indexOf(q), 1); }); D.draw(); }; } else raf = requestAnimationFrame(tick);
    return done;
  }
  HR.Lottery = { play, pct };
})(window.HR = window.HR || {});
