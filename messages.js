// Hardwood Rise — HR.Messages (v87, Shine: "make messages its own app fully with a new messages ui ... where your girl still
// texts you but ... the producer will give you his number and you can text him and plan stuff the same way you plan dates").
// The Messages app on your phone: everybody who has your number in one list. The women you're seeing (HR.Love) and the
// people from the studio (HR.Songs) are two sources behind one screen; Findr and the date book (loveui.js) open their
// conversations here.
//   open(id, o)   the list, or one conversation. o: { from: texts already read, done } plays the new ones in one at a time
//   close() / shut() / refresh() / isOpen() / badge(st)
(function () {
  'use strict';
  const HR = window.HR = window.HR || {};
  let A = null, X = null, P = null;
  const S = () => A.st(), Lv = () => HR.Love, G = () => HR.Songs, ST = () => HR.SongText, Dy = () => HR.Days;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, usd = n => Dy().usd(n), cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const FACE = {};
  function crew(id) {   // Laz and his people, as faces
    if (FACE[id]) return FACE[id]; const W = ST().who[id]; let u = '';
    try { u = HR.Sprites.portrait(W.look, { primary: W.look.casual.tee, secondary: W.look.casual.c2 || '#ffffff', number: '' }).toDataURL(); } catch (e) { console.warn('messages', e); }
    return FACE[id] = u;
  }
  const isCrew = id => !!(ST() && ST().who[id]);

  const CSS = `
.od-ov.ms{z-index:69;background:#0c0c12;color:#fff}
.ms-h{flex:none;padding:calc(var(--sat) + 14px) 62px 0 16px} .ms-h h2{margin:0;font:700 36px/1 var(--bd);color:#fff} .ms-h p{margin:5px 0 0;font:500 15px/1.2 var(--bd);color:#a2a2b4}
.ms-f{flex:none;display:flex;gap:8px;padding:14px 16px 12px;overflow-x:auto;scrollbar-width:none} .ms-f::-webkit-scrollbar{display:none}
.ms-f button{flex:none;min-height:38px;padding:0 15px;border:0;border-radius:19px;background:#22222c;color:#d4d4de;font:600 16px/1 var(--bd);cursor:pointer} .ms-f button.on{background:#fff;color:#0c0c12}
.ms-l{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 0 calc(var(--sab) + 18px)}
.ms-r{display:grid;grid-template-columns:62px 1fr auto;gap:13px;align-items:center;width:100%;padding:9px 16px 0 16px;background:none;border:0;color:#fff;text-align:left;cursor:pointer} .ms-r:active{background:#1a1a24}
.ms-av{position:relative;width:60px;height:60px} .ms-av img{width:60px;height:60px;border-radius:50%;object-fit:cover;object-position:50% 20%;image-rendering:pixelated;background:#2a2a38;display:block} .ms-av u{position:absolute;right:-1px;top:0;width:16px;height:16px;border-radius:50%;background:#2f8cff;border:3px solid #0c0c12;text-decoration:none}
.ms-r .c{min-width:0;padding-bottom:11px;border-bottom:1px solid #24242e;min-height:70px;display:flex;flex-direction:column;justify-content:center;gap:3px;grid-column:2/4;position:relative}
.ms-r .n{display:flex;gap:8px;align-items:center;font:700 19px/1.1 var(--bd);padding-right:60px} .ms-r .n i{font:600 13px/1 var(--bd);font-style:normal;padding:4px 8px;border-radius:9px;background:#2a2a38;color:#c8c8d8;white-space:nowrap} .ms-r .n i.gf{background:#ff5aa8;color:#22060f} .ms-r .n i.md{background:#ff5a4a;color:#1c0402} .ms-r .n i.st{background:#e8902a;color:#1c0e00}
.ms-r .m{font:500 16px/1.25 var(--bd);color:#a2a2b4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .ms-r.un .m{color:#fff;font-weight:600}
.ms-r .t{position:absolute;right:0;top:10px;font:500 14px/1 var(--bd);color:#8c8ca0} .ms-r .s{font:600 14px/1.2 var(--bd);color:#ffb0d4} .ms-r .s.w{color:#ff8a7a} .ms-r .s.p{color:#5ae0a0}
.ms-no{padding:60px 34px;text-align:center;font:500 18px/1.4 var(--bd);color:#a2a2b4} .ms-no b{display:block;font:700 23px/1.2 var(--bd);color:#fff;margin-bottom:8px}
/* one conversation */
.ms-c{flex:none;position:relative;display:flex;flex-direction:column;align-items:center;padding:calc(var(--sat) + 8px) 0 9px;background:#16161f;border-bottom:1px solid #2a2a36}
.ms-c .bk,.ms-c .in{position:absolute;top:calc(var(--sat) + 12px);width:46px;height:46px;border:0;border-radius:23px;background:#262632;color:#fff;font:700 22px/1 var(--bd);cursor:pointer} .ms-c .bk{left:12px} .ms-c .in{right:12px}
.ms-c .who{background:none;border:0;color:#fff;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;max-width:66%} .ms-c .who img{width:54px;height:54px;border-radius:50%;object-fit:cover;object-position:50% 20%;image-rendering:pixelated;background:#2a2a38} .ms-c .who b{font:700 18px/1.1 var(--bd)} .ms-c .who span{font:500 14px/1.2 var(--bd);color:#a2a2b4;text-align:center}
.ms-t{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 14px 12px;display:flex;flex-direction:column;gap:3px}
.ms-t>:first-child{margin-top:auto!important}
.ms-t .d{align-self:center;font:600 13px/1 var(--bd);color:#8c8ca0;margin:15px 0 8px} .ms-t .s{align-self:center;max-width:86%;text-align:center;font:500 14px/1.35 var(--bd);color:#a2a2b4;margin:8px 0}
.ms-t p{margin:0;max-width:78%;padding:9px 14px 10px;font:500 18px/1.28 var(--bd);border-radius:20px;overflow-wrap:anywhere;color:#fff}
.ms-t p.h{align-self:flex-start;background:#282834} .ms-t p.m{align-self:flex-end;background:#1b7f43} .ms-t p.h.z{border-bottom-left-radius:6px;margin-bottom:7px} .ms-t p.m.z{border-bottom-right-radius:6px;margin-bottom:7px}
.ms-t .new{animation:msIn .22s ease-out} @keyframes msIn{0%{transform:translateY(12px) scale(.92);opacity:0}}
.ms-t .ty{align-self:flex-start;display:flex;gap:5px;background:#282834;border-radius:20px;padding:15px 16px} .ms-t .ty i{width:8px;height:8px;border-radius:50%;background:#a2a2b4;animation:msDot 1s infinite} .ms-t .ty i:nth-child(2){animation-delay:.16s} .ms-t .ty i:nth-child(3){animation-delay:.32s} @keyframes msDot{0%,60%,100%{transform:none;opacity:.5}30%{transform:translateY(-5px);opacity:1}}
.ms-t .ph{align-self:flex-start;width:180px;height:225px;border-radius:20px;image-rendering:pixelated;margin-bottom:7px}
.ms-au{align-self:flex-start;display:grid;grid-template-columns:50px 1fr;gap:12px;align-items:center;width:270px;max-width:88%;padding:11px;border:0;border-radius:20px;background:linear-gradient(120deg,#4a2c12,#282834 75%);color:#fff;text-align:left;cursor:pointer;margin-bottom:7px}
.ms-au>i{width:50px;height:50px;border-radius:50%;background:#ffb347;color:#1c0e00;display:grid;place-items:center;font:700 20px/1 var(--bd);font-style:normal} .ms-au b{display:block;font:700 18px/1.15 var(--bd);white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .ms-au small{display:block;font:500 14px/1.2 var(--bd);color:#e0c8a8;margin-top:2px}
.ms-w{display:flex;gap:2px;align-items:center;height:20px;margin-top:5px} .ms-w u{flex:1;background:#ffb347;opacity:.55;border-radius:1px} .ms-au.on .ms-w u{opacity:1;animation:msW .5s ease-in-out infinite alternate} @keyframes msW{to{transform:scaleY(.35)}}
.ms-pl{align-self:flex-start;display:grid;grid-template-columns:50px 1fr;gap:12px;align-items:center;width:270px;max-width:88%;padding:11px;border-radius:20px;background:#282834;margin-bottom:7px} .ms-pl i{width:50px;height:50px;border-radius:13px;background:#fff;color:#0c0c12;display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 19px/1 var(--bd);font-style:normal} .ms-pl span b{display:block;color:#fff;font:700 18px/1.15 var(--bd)} .ms-pl span{font:500 14px/1.25 var(--bd);color:#a2a2b4}
.ms-b{flex:none;padding:10px 14px calc(var(--sab) + 12px);background:#16161f;border-top:1px solid #2a2a36;display:flex;flex-direction:column;gap:8px}
.ms-q{align-self:flex-end;max-width:92%;min-height:46px;padding:10px 16px;border:2px solid #2fae63;border-radius:23px;background:#10261a;color:#e2ffee;font:600 17px/1.25 var(--bd);text-align:left;cursor:pointer} .ms-q:active{background:#1b7f43} .ms-q small{display:block;font:600 14px/1.2 var(--bd);color:#ffd23f;margin-top:3px} .ms-q.no{opacity:.5}
.ms-in{display:flex;gap:9px;align-items:center} .ms-in .pl{flex:none;width:46px;height:46px;border:0;border-radius:23px;background:#2c2c3a;color:#fff;font:700 27px/1 var(--bd);cursor:pointer} .ms-in .pl.on{transform:rotate(45deg)} .ms-in .bx{flex:1;min-height:46px;border:2px solid #34343f;border-radius:23px;background:#0c0c12;color:#8c8ca0;font:500 17px/1.2 var(--bd);text-align:left;padding:0 17px;cursor:pointer}
.ms-go{min-height:50px;border:0;border-radius:25px;background:#ffb347;color:#1c0e00;font:700 18px/1.1 var(--bd);cursor:pointer;padding:8px 16px} .ms-go.pk{background:#ff5aa8;color:#22060f} .ms-go.gy{background:#2c2c3a;color:#fff} .ms-go.off{opacity:.5} .ms-go small{display:block;font:500 14px/1.2 var(--bd);margin-top:3px}
.ms-g{display:grid;grid-template-columns:repeat(4,1fr);gap:8px} .ms-g button{border:0;background:none;color:#fff;font:600 14px/1.15 var(--bd);display:flex;flex-direction:column;align-items:center;gap:6px;cursor:pointer;padding:2px 0} .ms-g button i{width:56px;height:56px;border-radius:17px;background:#2c2c3a;display:grid;place-items:center;font-size:26px;font-style:normal}
/* the font's fi and ft run together unless they're told not to */
.ms *{font-variant-ligatures:none!important}
/* the sheets: who he is, booking the room */
.ms-s{flex:1;min-height:0;overflow-y:auto;padding:16px 16px calc(var(--sab) + 20px)} .ms-s h3{margin:20px 0 9px;font:600 15px/1 var(--bd);color:#a2a2b4} .ms-s h3:first-child{margin-top:0}
.ms-k{background:#1b1b26;border-radius:18px;padding:14px 16px;font:500 17px/1.35 var(--bd);color:#e4e4ee} .ms-k+.ms-k{margin-top:10px} .ms-k b{color:#fff} .ms-k .rw{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid #2a2a36} .ms-k .rw:last-child{border:0} .ms-k .rw span:first-child{color:#a2a2b4}
.ms-m{height:10px;border-radius:5px;background:#2c2c3a;overflow:hidden;margin:9px 0 4px} .ms-m i{display:block;height:100%;background:#ffb347;border-radius:5px}
.ms-d{display:grid;grid-template-columns:1fr 1fr;gap:10px} .ms-d button{min-height:74px;border:2px solid transparent;border-radius:18px;background:#1b1b26;color:#fff;font:700 18px/1.15 var(--bd);text-align:left;padding:11px 14px;cursor:pointer} .ms-d button.on{border-color:#ffb347;background:#33220f} .ms-d button.no{opacity:.45} .ms-d button small{display:block;font:500 14px/1.25 var(--bd);color:#a2a2b4;margin-top:4px} .ms-d button small.hot{color:#ff9ac8}
.ms-hero{display:block;width:100%;aspect-ratio:240/120;object-fit:cover;border-radius:18px;image-rendering:pixelated;margin-bottom:4px}
`;
  function css() { if (document.getElementById('ms-css')) return; const s = document.createElement('style'); s.id = 'ms-css'; s.textContent = CSS; document.head.appendChild(s); }

  // ------------------------------------------------------------------ who has your number
  function girl(id) { const st = S(), L = Lv(); return L ? L.view(st, id) || L.exes(st).filter(x => x.id === id)[0] || null : null; }
  function info(id) {
    if (isCrew(id)) { const W = ST().who[id], M = G().ensure(S()); return M.th[id] ? { id, crew: 1, name: W.name, first: W.name, img: crew(id), sub: id === 'laz' && M.cold ? 'Not answering' : W.job, acc: '#ffb347' } : null; }
    const v = girl(id); return v ? { id, v, name: v.name, first: v.first, img: HR.LoveUI.face(v.c, v.mad ? 'mad' : ''), sub: v.ex ? 'Your ex' : [v.label, v.heart, '❤ ' + v.chem].join(' · ') } : null;
  }
  const thr = id => isCrew(id) ? G().thread(S(), id) : Lv().thread(S(), id);
  function lastOf(id) { const m = thr(id).msgs.filter(x => x.f !== 's').slice(-1)[0]; return !m ? 'Say something' : (m.f === 'm' ? 'You: ' : '') + (m.p ? '📷 Photo' : m.a ? '🎵 ' + ((G().byId(S(), m.a) || {}).t || 'A song') : m.b ? '🎵 ' + m.b.nm : m.c ? '📅 ' + m.c.d + ', the studio' : m.t); }
  function rows() {
    const st = S(), out = [], M = G() && G().ensure(st), L = Lv();
    if (M) G().contacts(st).forEach(id => { const I = info(id), p = id === 'laz' ? G().planText(st) : null, C = id === 'laz' && G().chapter(st); out.push({ id, I, kind: 'st', un: M.un[id] || 0, at: M.at[id] || 0, tag: id === 'laz' ? '<i class="st">Producer</i>' : id === 'vance' ? '<i>Meridian Sound</i>' : id === 'mon' ? '<i>👑</i>' : '<i class="st">Spin Cycle</i>', line: p ? ['p', '🎙️ Studio ' + p.toLowerCase()] : C ? ['p', '★ ' + C.n] : M.q[id] ? ['', 'Waiting on your answer'] : null }); });
    if (L) L.list(st).concat(L.exes(st)).forEach((v, i) => out.push({ id: v.id, I: info(v.id), kind: 'lv', un: v.unread || 0, at: v.ex ? 0 : (st.love.rels[v.id] || {}).at || 0.5 - i / 100, tag: v.ex ? '<i>Ex</i>' : `<i class="${v.gf ? 'gf' : ''}">${esc(v.label)}</i>` + (v.mad ? '<i class="md">Mad</i>' : ''), line: v.planText ? ['p', '📅 ' + v.planText] : v.dueText ? [v.late || v.dueText.indexOf('today') > 0 ? 'w' : '', '⏳ ' + v.dueText] : v.away ? ['', '✈️ Out of town. Call her'] : null }));
    return out.filter(r => r.I).sort((a, b) => (b.un ? 1 : 0) - (a.un ? 1 : 0) || b.at - a.at);
  }
  function badge(st) { let n = 0; try { n += Lv() ? Lv().unread(st) : 0; } catch (e) { /* not yet */ } try { n += G() ? G().unread(st) : 0; } catch (e) { /* not yet */ } return n; }

  // ------------------------------------------------------------------ the app
  function open(id, o) {
    if (!A || !S()) return; css(); const at = P && P.f; stopSound(); if (P) P.el.remove();
    P = { el: X.overlay('ms', ''), id: null, f: at || 'all', deep: !!id }; P.el.addEventListener('click', click);
    if (id && info(id)) { if (o && o.from != null) { P.id = id; play(id, o.from, o.done); } else thread(id); } else list();
  }
  function stopSound() { if (HR.Beats && P && P.snd) { HR.Beats.stop(); } if (P) P.snd = null; }
  function shut() { stopSound(); if (P) { P.el.remove(); P = null; } }
  function close() { shut(); A.save(); A.refreshHub(); if (HR.Phone) HR.Phone.refresh(); if (HR.LoveUI && HR.LoveUI.refresh) HR.LoveUI.refresh(); }
  function refresh() { if (!P || P.busy || !P.el.isConnected) return; if (P.id && info(P.id)) thread(P.id); else list(); }
  function click(e) {
    const b = e.target.closest('[data-ms]'); if (!b || !P || P.busy) return; const k = b.dataset.ms, i = k.indexOf(':'), c = i < 0 ? k : k.slice(0, i), v = i < 0 ? '' : k.slice(i + 1);
    A.Snd.play('tap'); if (b.dataset.why) { A.toast(b.dataset.why, 'bad'); return; } if (ON[c]) ON[c](v, b);
  }
  const ON = {
    close, f: v => { P.f = v; list(); }, chat: v => thread(v), back: () => { if (P.sheet) { P.sheet = null; return thread(P.id); } stopSound(); P.id = null; list(); }, q: v => answer(+v), hey: v => sendHey(v), box: () => tray('say'), plus: () => tray(P.tray === 'more' ? null : 'more'),
    who: () => isCrew(P.id) ? card() : girl(P.id) && !girl(P.id).ex && HR.LoveUI.sheet('prof', P.id), date: () => HR.LoveUI.sheet('plan', P.id), gift: () => gift(P.id),
    room: () => room(), day: v => { P.day = +v; room(); }, with: v => { P.wi = v; room(); }, book: () => book(), cancel: () => cancel(), song: (v, b) => sound(v, b), songs: () => HR.Session && HR.Session.songs(), name: () => rename()
  };
  function list() {
    P.id = null; P.sheet = null; P.tray = null; const a = rows(), st = S(), has = k => a.some(r => r.kind === k), F = [['all', 'All'], ['un', 'Unread']].concat(has('lv') ? [['lv', 'Dating']] : [], has('st') ? [['st', 'Studio']] : []);
    if (!F.some(f => f[0] === P.f)) P.f = 'all'; const b = a.filter(r => P.f === 'all' || (P.f === 'un' ? r.un : r.kind === P.f)), n = badge(st);
    P.el.innerHTML = `<div class="ms-h"><h2>Messages</h2><p>${n ? n + ' waiting on you' : 'All caught up'}</p></div><button class="btn ibtn x" data-ms="close" aria-label="Close">✕</button>
      <div class="ms-f">${F.map(f => `<button class="${P.f === f[0] ? 'on' : ''}" data-ms="f:${f[0]}">${f[1]}</button>`).join('')}</div>
      <div class="ms-l">${b.map(r => `<button class="ms-r ${r.un ? 'un' : ''}" data-ms="chat:${esc(r.id)}"><span class="ms-av"><img src="${r.I.img}" alt="">${r.un ? '<u></u>' : ''}</span><span class="c"><span class="n">${esc(r.I.name)}${r.tag}</span><span class="m">${esc(lastOf(r.id))}</span>${r.line ? `<span class="s ${r.line[0]}">${esc(r.line[1])}</span>` : ''}${r.un ? `<span class="t">${r.un} new</span>` : ''}</span></button>`).join('')}
      ${b.length ? '' : a.length ? '<div class="ms-no"><b>Nothing here</b>You\'ve answered everybody.</div>' : '<div class="ms-no"><b>Nobody has your number yet</b>Match with somebody on Findr, or do something on an off day that makes somebody want to call you.</div>'}</div>`;
  }

  // ------------------------------------------------------------------ one conversation
  function when(id, m) {   // the day it was sent. Hers count date nights, the studio's count off days
    const st = S(), D = Dy().ensure(st), k = (isCrew(id) ? D.n || 0 : Lv()._.offN(st)) - (m.n || 0);
    if (isCrew(id)) { if (k <= 0) return D.off ? 'Today' : 'Yesterday'; const d = k * 2 + (D.off ? 0 : 1); return d < 7 ? Dy().weekday(st, -d) : d < 14 ? 'Last week' : Math.round(d / 7) + ' weeks ago'; }
    return k <= 0 ? 'This week' : k === 1 ? 'Last week' : k + ' weeks ago';
  }
  function wave(seed, n) { let h = (seed >>> 0) || 7, o = ''; for (let i = 0; i < n; i++) { h = Math.imul(h ^ (h >>> 13), 16777619) >>> 0; o += `<u style="height:${5 + h % 15}px;animation-delay:-${(h % 9) / 10}s"></u>`; } return o; }
  function bubble(id, m, z, nu) {
    const c = (z ? ' z' : '') + (nu ? ' new' : ''), st = S();
    if (m.a) { const s = G().byId(st, m.a); return s ? `<button class="ms-au${c} ${P.snd === 'a' + m.a ? 'on' : ''}" data-ms="song:a${m.a}"><i>${P.snd === 'a' + m.a ? '■' : '▶'}</i><span style="min-width:0"><b>${esc(s.t)}</b><small>${esc(G().name(st))} · mixed by Laz</small><span class="ms-w">${wave(s.b.sd, 26)}</span></span></button>` : ''; }
    if (m.b) return `<button class="ms-au${c} ${P.snd === 'b' + m.b.sd ? 'on' : ''}" data-ms="song:b${m.b.sd}"><i>${P.snd === 'b' + m.b.sd ? '■' : '▶'}</i><span style="min-width:0"><b>${esc(m.b.nm)}</b><small>Made by Laz · no words yet</small><span class="ms-w">${wave(m.b.sd, 26)}</span></span></button>`;
    if (m.c) return `<div class="ms-pl${c}"><i>🎙️</i><span><b>${esc(m.c.d)}</b><span>The room over the Spin Cycle${m.c.w ? '. With ' + esc(m.c.w) : ''}</span></span></div>`;
    if (m.p) return `<img class="ph${nu ? ' new' : ''}" src="${HR.LoveUI.pic(girl(id).c, { n: m.p, v: m.pj ? 'courtside' : m.pv || '' })}" alt="">`;
    return m.t ? m.f === 's' ? `<div class="s">${esc(m.t)}</div>` : `<p class="${m.f}${c}">${esc(m.t)}</p>` : '';
  }
  function thread(id, upto, isNew) {
    const st = S(), I = info(id); if (!I) { P.id = null; return list(); } if (P.id !== id) { P.tray = null; stopSound(); } P.id = id; P.sheet = null;
    const T = thr(id), n = upto == null ? T.msgs.length : upto, ms = T.msgs.slice(0, n); if (upto == null) { if (isCrew(id)) G().read(st, id); else Lv().read(st, id); }
    let day = null; const body = ms.map((m, i) => { const w = when(id, m), h = w !== day ? `<div class="d">${w}</div>` : ''; day = w; const nx = ms[i + 1]; return h + bubble(id, m, !nx || nx.f !== m.f || nx.a || nx.b || nx.c || when(id, nx) !== w, isNew && i === n - 1); }).join('');
    const old = P.el.querySelector('.ms-t'), keep = old && upto == null && P.st === id && old.scrollHeight - old.scrollTop - old.clientHeight > 60 ? old.scrollTop : null;
    P.el.innerHTML = `<div class="ms-c"><button class="bk" data-ms="back" aria-label="Back">‹</button><button class="who" data-ms="who"><img src="${I.img}" alt=""><b>${esc(I.name)}</b><span>${esc(I.sub)}</span></button><button class="in" data-ms="who" aria-label="Info">i</button></div>
      <div class="ms-t">${body}${upto != null && upto < T.msgs.length && T.msgs[upto].f === 'h' ? '<div class="ty"><i></i><i></i><i></i></div>' : ''}</div>${upto != null ? '' : `<div class="ms-b">${foot(id, I, T)}</div>`}`;
    const t = P.el.querySelector('.ms-t'); t.scrollTop = keep == null ? t.scrollHeight : keep; P.st = id;
  }
  function foot(id, I, T) {
    const st = S();
    if (T.q) return T.q.o.map((o, i) => { const c = o.cost || (o.x && o.x.cost); return `<button class="ms-q ${o.no ? 'no' : ''}" data-ms="q:${i}">${esc(o.t)}${o.w ? `<small>⚠ ${esc(o.w)}</small>` : ''}${c ? `<small>${usd(c)}</small>` : ''}</button>`; }).join('');
    const line = `<div class="ms-in"><button class="pl ${P.tray === 'more' ? 'on' : ''}" data-ms="plus" aria-label="More">+</button><button class="bx" data-ms="box">Text ${esc(I.first)}...</button></div>`;
    if (P.tray === 'say') { const H = isCrew(id) ? G().heys(st, id) : Lv().HEY, k = Object.keys(H); return (k.length ? k.map(x => `<button class="ms-q" data-ms="hey:${x}">${H[x].em} ${esc(H[x].l)}</button>`).join('') : `<div class="s" style="text-align:center;font:500 16px/1.35 var(--bd);color:#a2a2b4">You don't have anything to say to ${esc(I.first)} right now.</div>`) + line; }
    if (isCrew(id)) {
      if (P.tray === 'more') return `<div class="ms-g">${id === 'laz' ? '<button data-ms="room"><i>🎙️</i>Book the room</button><button data-ms="songs"><i>💿</i>Your songs</button>' : ''}<button data-ms="who"><i>👤</i>${id === 'laz' ? 'About Laz' : 'Contact'}</button></div>` + line;
      if (id !== 'laz' || !G().ensure(st).num) return line;
      const pl = G().planText(st), C = G().chapter(st), to = G().tonight(st), y = G().whyNot(st);
      return `<button class="ms-go" data-ms="room">🎙️ ${to && !y ? 'Go up to the studio' : pl ? 'Studio: ' + pl : 'Plan a studio night'}${C ? `<small>★ Next: ${esc(C.n)}</small>` : ''}</button>` + line;
    }
    const v = I.v; if (v.ex) return line;
    if (P.tray === 'more') return `<div class="ms-g"><button data-ms="date"><i>💘</i>Take her out</button><button data-ms="gift"><i>🎁</i>Gift</button><button data-ms="who"><i>👤</i>Profile</button></div>` + line;
    return `<button class="ms-go pk" data-ms="date">💘 ${v.planText ? 'Date: ' + esc(v.planText) : 'Take her out'}</button>` + line;
  }
  function tray(k) { P.tray = P.tray === k ? null : k; const F = P.el.querySelector('.ms-b'); if (F) { F.innerHTML = foot(P.id, info(P.id), thr(P.id)); const t = P.el.querySelector('.ms-t'); t.scrollTop = t.scrollHeight; } }
  // the answers arrive one at a time, like they do
  function play(id, from, done) {
    const T = thr(id).msgs, me = P; let n = clamp(from, 0, T.length);
    const step = nu => {
      if (P !== me || !P) return; while (n < T.length && T[n].f !== 'h') n++;
      if (n >= T.length) { P.busy = false; if (info(id)) thread(id, null, nu); else list(); if (done) done(); return; }
      thread(id, n, nu); P.busy = true; setTimeout(() => { if (P !== me) return; n++; A.Snd.play('tick'); step(true); }, clamp(320 + String(T[n].t || '').length * 15, 420, 1200));
    };
    P.busy = true; P.tray = null; step(true);
  }
  const heartT = r => { if (Math.round(r.d) >= 3) A.toast('+' + Math.round(r.d) + ' ❤', 'good'); else if (Math.round(r.d) <= -3) A.toast(Math.round(r.d) + ' ❤', 'bad'); };
  function ends(id, v, r) {   // what the text changed, with her
    if (r.fx && r.fx.length) A.toast(r.fx.map(x => x.t).join(' · '), '');
    if (r.left) { A.Snd.play('bad'); A.modal({ title: '💔 ' + v.first.toUpperCase() + ' IS GONE', body: v.name + ' ended it.', buttons: [{ label: 'OK', value: 1, cls: 'gold' }] }); if (P) list(); return; }
    if (r.back) A.toast(v.first + ' is back in your life.', 'good');
    if (r.clash) A.toast('That\'s the same time as ' + r.clash + '. You\'re double-booked.', 'bad'); else heartT(r);
  }
  function crewEnds(r) {
    if (r.fx && r.fx.length) A.toast(r.fx.map(x => x.t).join(' · '), ''); if (r.back) A.toast('Laz is talking to you again.', 'good');
    if (r.res >= 3) A.toast('Laz respects that', 'good'); else if (r.res <= -3) A.toast('Laz didn\'t love that', 'bad');
    if (r.drop && HR.Session) HR.Session.dropSong(r.drop, refresh); else if (r.go) A.toast('★ ' + r.go + ': plan a studio night', 'good');
  }
  function sent(id, n0, r, fin) { A.save(); if (A.renderTop) A.renderTop(); const len = thr(id).msgs.length; play(id, Math.min(n0 + 1, len), fin); void r; }
  function answer(i) {
    const st = S(), id = P.id, n0 = thr(id).msgs.length;
    if (isCrew(id)) { const r = G().reply(st, id, i); if (!r) return; if (r.err) { A.toast(r.err, 'bad'); return; } return sent(id, n0, r, () => crewEnds(r)); }
    const L = Lv(), v = girl(id), r = L.reply(st, id, i); if (!r) return; if (r.err) { A.toast(r.err, 'bad'); return; }
    if (r.left || !girl(id)) { A.save(); if (A.renderTop) A.renderTop(); return ends(id, v, r); } sent(id, n0, r, () => ends(id, v, r));
  }
  function sendHey(k) {
    const st = S(), id = P.id, n0 = thr(id).msgs.length, v = girl(id), r = isCrew(id) ? G().hey(st, id, k) : Lv().hey(st, id, k); if (!r) return; if (r.err) { A.toast(r.err, 'bad'); return; }
    sent(id, n0, r, () => isCrew(id) ? crewEnds(r) : ends(id, v, r));
  }
  function gift(id) {
    const st = S(), L = Lv(), g = L.gifts(st, id), v = L.view(st, id); if (!v) return;
    A.modal({ title: '🎁 FOR ' + v.first.toUpperCase(), cls: 'picker', buttons: [{ label: 'CANCEL', value: null }], html: `<div class="pick-grid" style="grid-template-columns:1fr">${g.map(x => `<button class="btn pick ${x.why ? 'off' : ''}" ${x.why ? '' : `data-pick="${x.k}"`}><span style="font-size:22px">${x.em}</span><span>${esc(x.n)}${x.why || x.hint ? `<small style="display:block;font:600 13px var(--bd);color:var(--dim)">${esc(x.why || x.hint)}</small>` : ''}</span><b>${x.p ? usd(x.p) : 'FREE'}</b></button>`).join('')}</div>` })
      .then(k => { if (!k || !P) return; const n0 = L.thread(st, id).msgs.length, r = L.gift(st, id, k); if (!r || r.err) { A.toast(r ? r.err : 'Not now', 'bad'); return; } A.Snd.play('coin'); sent(id, n0, r, () => ends(id, v, r)); });
  }
  function sound(k, b) {   // press play on something he sent
    if (P.snd === k) { stopSound(); return paint(); } const st = S(), me = P; let sp = null, o = { bars: 8 };
    if (k[0] === 'a') { const s = G().byId(st, +k.slice(1)); if (!s) return; sp = s.b; Object.assign(o, G().voice(s), { bars: 12 }); } else { const m = thr(P.id).msgs.filter(x => x.b && String(x.b.sd) === k.slice(1))[0]; if (!m) return; sp = m.b; }
    HR.Beats.stop(); P.snd = k; o.onStop = () => { if (P === me && P.snd === k) { P.snd = null; paint(); } }; HR.Beats.play(sp, o); paint(); void b;
  }
  function paint() { if (!P) return; P.el.querySelectorAll('.ms-au').forEach(b => { const on = b.dataset.ms === 'song:' + P.snd; b.classList.toggle('on', on); b.querySelector('i').textContent = on ? '■' : '▶'; }); }

  // ------------------------------------------------------------------ booking the room, the way you book a date
  const head = (t, s) => `<div class="ms-c"><button class="bk" data-ms="back" aria-label="Back">‹</button><button class="who"><img src="${info(P.id).img}" alt=""><b>${esc(t)}</b><span>${esc(s)}</span></button></div>`;
  function room() {
    const st = S(), M = G().ensure(st), sl = G().slots(st), C = G().chapter(st); if (!M.num) return; P.sheet = 'room'; stopSound();
    if (P.day == null || !sl.some(s => s.k === P.day && !s.why)) { const f = sl.filter(s => !s.why && !s.mine)[0]; P.day = f ? f.k : null; }
    const w = G().guests(st), pick = sl.filter(s => s.k === P.day)[0], pl = G().planText(st); if (!w.some(x => x.k === P.wi)) P.wi = '';
    P.el.innerHTML = head('Plan a studio night', C ? '★ ' + C.n : pl ? 'Booked: ' + pl : G().status(st) || 'The room over the Spin Cycle') + `<div class="ms-s">
      ${HR.Session ? `<img class="ms-hero" src="${HR.Session.still('room')}" alt="">` : ''}<h3>When<span style="float:right;font:500 14px/1.6 var(--bd);opacity:.65">Today is ${Dy().weekday(st)}</span></h3><div class="ms-d">${sl.map(s => `<button class="${s.k === P.day ? 'on' : ''} ${s.why ? 'no' : ''}" data-ms="day:${s.k}" ${s.why ? `data-why="${esc(s.why)}"` : ''}>${esc(s.label)}<small class="${s.who || s.night ? 'hot' : ''}">${esc(s.why || (s.mine ? 'You\'re booked' : s.who ? '⚠ Date with ' + s.who : (/^in/.test(s.inn) ? cap(s.inn) + ' · ' : '') + (s.night ? '🌙 Date night' : 'The room\'s free')))}</small></button>`).join('')}</div>
      <h3>Who's coming</h3><div class="ms-d">${w.map(x => `<button class="${x.k === P.wi ? 'on' : ''}" data-ms="with:${x.k}">${esc(x.n)}<small>${esc(x.d)}</small></button>`).join('')}</div>
      <div style="display:flex;flex-direction:column;gap:9px;margin-top:20px"><button class="ms-go ${pick ? '' : 'off'}" data-ms="book" ${pick ? '' : 'data-why="Pick a night first"'}>${pick && pick.k === 0 ? 'Go up now' : pick ? 'Text him' : 'No nights open'}${pick && pick.k === 0 ? '<small>−8 energy · the rest of your night</small>' : ''}</button>${pl ? `<button class="ms-go gy" data-ms="cancel">Cancel ${esc(pl.toLowerCase())}</button>` : ''}</div></div>`;
  }
  function book() {
    const st = S(), k = P.day, id = P.id, s = G().slots(st).filter(x => x.k === k)[0]; if (!s) return;
    const run = () => {
      const n0 = thr('laz').msgs.length, r = G().book(st, k, P.wi); if (r.err) { A.toast(r.err, 'bad'); return room(); }
      if (r.go) { shut(); if (HR.Phone) HR.Phone.close(); HR.Session.start(); return; } P.sheet = null; sent(id, n0, r, () => { A.Snd.play('coin'); A.toast('Booked. Show up, or he\'ll remember.', 'good'); });
    };
    if (s.who) A.modal({ title: 'WHAT ABOUT ' + s.who.toUpperCase() + '?', body: `You have a date with ${s.who} ${k ? 'that night' : 'tonight'}. You can't be in two places, and she'll remember which one you picked.`, buttons: [{ label: 'NEVER MIND', value: 0 }, { label: 'BOOK IT ANYWAY', value: 1, cls: 'danger' }] }).then(v => { if (v) run(); }); else run();
  }
  function cancel() { const n0 = thr('laz').msgs.length, r = G().cancel(S()); if (!r) return; P.sheet = null; sent('laz', n0, r, () => {}); }

  // ------------------------------------------------------------------ who he is
  function card() {
    const st = S(), id = P.id, W = ST().who[id], M = G().ensure(st), sg = G().songs(st), out = sg.filter(s => s.st === 'out'); P.sheet = 'card'; stopSound();
    const R = M.cold ? 'Done with you, for now' : M.res >= 85 ? 'Family' : M.res >= 65 ? 'Trusts you with the room' : M.res >= 45 ? 'Likes having you around' : M.res >= 25 ? 'Still deciding' : 'One foot out the door', C = G().status(st);
    P.el.innerHTML = head(W.full, W.job) + `<div class="ms-s">${id === 'laz' ? `<h3>What he thinks of you</h3><div class="ms-k"><b>${R}</b><div class="ms-m"><i style="width:${Math.round(M.res)}%"></i></div></div>
      ${C ? `<h3>The story</h3><div class="ms-k"><b>${esc(C)}</b></div>` : ''}<h3>You, on the records</h3><div class="ms-k"><div class="rw"><span>Name</span><span><b>${esc(G().name(st))}</b></span></div><div class="rw"><span>Your pen</span><span>${M.craft >= 80 ? 'A real writer' : M.craft >= 55 ? 'Dangerous' : M.craft >= 30 ? 'Finding it' : 'Brand new'}</span></div><div class="rw"><span>Songs made</span><span>${M.stat.s}</span></div><div class="rw"><span>Songs out</span><span>${out.length}</span></div><div class="rw"><span>Streams</span><span>${Dy().bigN(M.stat.st)}</span></div><div class="rw"><span>Money from music</span><span>${usd(M.wal)}</span></div></div>
      <div style="display:flex;flex-direction:column;gap:9px;margin-top:16px"><button class="ms-go" data-ms="songs">💿 Your songs</button><button class="ms-go gy" data-ms="name">Change your name on the records</button></div>`
      : `<div class="ms-k">${esc({ wren: 'She folds downstairs. She sings while she does it, and the whole building goes quiet.', vance: 'Meridian Sound. Very good teeth. Always the first to say "family."', mon: 'Forty million sold. He used to take his shoes off at the door.' }[id] || '')}</div>`}</div>`;
  }
  function rename() {
    const st = S(); A.modal({ title: 'YOUR NAME ON THE RECORDS', html: `<input id="ms-nm" class="inp" maxlength="22" value="${esc(G().name(st))}" style="width:100%;font:600 20px var(--bd);padding:12px;background:var(--deep);color:#fff;border:2px solid var(--line);margin-bottom:12px">`, buttons: [{ label: 'CANCEL', value: 0 }, { label: 'SAVE', value: 1, cls: 'gold' }], onOpen: null });
    const t = document.getElementById('ms-nm'); if (t) { let v = t.value; t.addEventListener('input', () => { v = t.value; }); const f = e => { const b = e.target.closest('.btn'); if (b && /SAVE/.test(b.textContent) && v.trim()) { G().name(st, v); A.save(); setTimeout(() => { if (P && P.sheet === 'card') card(); }, 60); } }; const m = t.closest('.modal-bg') || t.parentNode; m.addEventListener('click', f, true); }
  }

  HR.Messages = { init: (a, x) => { A = a; X = x; if (HR.Beats) HR.Beats.init({ ctx: () => A.Snd.ctx, muted: () => A.Snd.muted, hush: on => { if (A.music) A.music(on ? null : 'menu'); } }); }, open, close, shut, refresh, badge, rows, crew, last: lastOf, isOpen: () => !!(P && P.el.isConnected), _p: () => P };
})();
