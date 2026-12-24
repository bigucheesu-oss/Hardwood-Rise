// Hardwood Rise — HR.Phone (v77, Shine: "the tweeter symbol on the top right being a phone symbol and clicking on it has
// Tweeter and Findr that you can open at any time like tweeter"): your phone. The button in the top bar opens it on any
// day; the apps on it are screens that already exist (HR.TweeterUI, HR.Messages, HR.LoveUI, HR.Session's songs, the league's scores), opened over it and
// closed back to it.
//   init(api, x)   ui.js's helpers (through HR.OffDay.init) and offday.js's { overlay, openSchedule, doAct }
//   open()         the home screen      app(k)  straight to 'tweeter' | 'chats' | 'chat:<id>' | 'findr' | 'book' | 'songs' | 'scores' | 'home'
//   badge(st)      what's waiting for you, for the button
(function () {
  'use strict';
  const HR = window.HR = window.HR || {};
  let A = null, X = null, P = null;
  const S = () => A.st(), Lv = () => HR.Love, TU = () => HR.TweeterUI, Dy = () => HR.Days, Ms = () => HR.Messages, G = () => HR.Songs;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CSS = `
.od-ov.ph{z-index:68}
.ph{background:linear-gradient(180deg,#1b2a5e 0%,#5a2f78 46%,#d8605a 100%);color:#fff}
.ph::before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 78% 20%,rgba(255,226,150,.38),transparent 36%);pointer-events:none}
.ph-s{position:relative;display:flex;justify-content:space-between;padding:calc(var(--sat) + 12px) 66px 0 18px;font:700 15px/1 var(--bd)}
.ph-c{position:relative;text-align:center;padding:26px 12px 18px} .ph-c b{display:block;font:italic 800 62px/0.9 "Barlow Condensed",Arial} .ph-c span{display:block;font:600 17px/1.3 var(--bd);opacity:.92;margin-top:6px}
.ph-n{position:relative;margin:0 14px;display:flex;flex-direction:column;gap:7px;min-height:0;overflow-y:auto}
.ph-n button{display:grid;grid-template-columns:38px 1fr;gap:10px;align-items:center;text-align:left;width:100%;padding:9px 11px;background:rgba(18,14,38,.62);border:0;border-radius:13px;color:#fff;cursor:pointer}
.ph-n img{width:38px;height:38px;border-radius:9px;object-fit:cover;image-rendering:pixelated;background:#241a40} .ph-n small{display:block;font:600 12px/1.2 var(--bd);opacity:.72} .ph-n b{display:block;font:700 15px/1.2 var(--bd)} .ph-n span span{display:block;font:500 14px/1.25 var(--bd);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ph-g{position:relative;margin-top:auto;display:grid;grid-template-columns:repeat(4,1fr);gap:18px 6px;padding:20px 14px calc(var(--sab) + 22px)}
.ph-a{position:relative;background:none;border:0;padding:0;color:#fff;font:600 13px/1.2 var(--bd);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px}
.ph-a i{position:relative;width:60px;height:60px;border-radius:15px;display:grid;place-items:center;font-style:normal;font-size:30px;box-shadow:0 3px 0 rgba(10,8,24,.45)} .ph-a:active i{transform:translateY(2px);box-shadow:none}
.ph-a u{position:absolute;top:-6px;left:calc(50% + 17px);min-width:21px;height:21px;padding:0 5px;border-radius:11px;background:#ff3b4e;color:#fff;font:700 12px/21px Arial;text-align:center;text-decoration:none;z-index:1}
.ph-a.off{opacity:.45}
.ph-tw{background:#1d9bf0} .ph-tw::before{content:"";width:28px;height:19px;border-radius:10px;background:#fff;margin-top:-5px} .ph-tw::after{content:"";position:absolute;left:19px;top:33px;border:7px solid transparent;border-top-color:#fff;border-left-width:3px}
.ph-fd{background:linear-gradient(135deg,#ff5aa8,#ffb05a)} .ph-ms{background:#38c558} .ph-bk{background:#f4f1ff} .ph-sc{background:#1c1b2e} .ph-hm{background:#7a5cff} .ph-so{background:linear-gradient(135deg,#ffb347,#c0502a)}
`;
  function css() { if (document.getElementById('ph-css')) return; const s = document.createElement('style'); s.id = 'ph-css'; s.textContent = CSS; document.head.appendChild(s); }
  function safe(f, d) { try { return f(); } catch (e) { console.warn('phone', e); return d; } }
  const tw = st => TU() ? safe(() => TU().badge(st), 0) || 0 : 0, tx = st => Ms() ? safe(() => Ms().badge(st), 0) || 0 : 0;
  function badge(st) { return tw(st) + tx(st); }
  function html() {
    const st = S(), D = Dy() && Dy().ensure(st), off = Dy() && Dy().isOff(st), T = A.myTeam(), ng = safe(() => A.sim('nextGame', st), null), op = ng && (A.teamById(ng.opp && ng.opp.id ? ng.opp.id : ng.opp) || ng.opp);
    const t = tx(st), w = tw(st), notes = [];
    if (Ms()) safe(() => Ms().rows().filter(r => r.un).slice(0, 2).forEach(r => notes.push(`<button data-ph="chat:${esc(r.id)}"><img src="${r.I.img}" alt=""><span style="min-width:0"><small>MESSAGES</small><b>${esc(r.I.first)}</b><span>${esc(Ms().last(r.id))}</span></span></button>`)));
    if (TU() && w) safe(() => (TU().preview(st, 1) || []).forEach(p => notes.push(`<button data-ph="tweeter"><img src="${p.av}" alt=""><span style="min-width:0"><small>TWEETER · ${w} NEW</small><b>${esc(p.name)}</b><span>${esc(p.t)}</span></span></button>`)));
    const plans = Lv() ? safe(() => Lv().plans(st).length, 0) : 0;
    const mom = off && Dy().actView(st).filter(a => a.id === 'mom')[0];
    const app = (k, cls, ico, name, n, o) => `<button class="ph-a ${o ? 'off' : ''}" data-ph="${k}" ${o ? `data-why="${esc(o)}"` : ''}><i class="${cls}">${ico}</i>${n ? `<u>${n > 99 ? '99+' : n}</u>` : ''}${name}</button>`;
    return `<button class="btn ibtn x" data-ph="close" aria-label="Close phone">✕</button>
      <div class="ph-s"><span>${esc((T && T.abbr) || '')} 5G</span><span>▮▮▮</span></div>
      <div class="ph-c"><b>${off ? '10:42' : '4:15'}</b><span>${off ? 'Off day' : ng ? 'Game day' : 'Offseason'}${off && op ? ' · ' + esc(op.abbr) + ' tomorrow' : op ? ' · ' + (ng.home ? 'vs ' : 'at ') + esc(op.abbr) : ''}${D && st.phase === 'regular' ? ' · Day ' + D.day : ''}</span></div>
      <div class="ph-n">${notes.join('')}</div>
      <div class="ph-g">${TU() ? app('tweeter', 'ph-tw', '', 'Tweeter', w) : ''}${Lv() ? app('chats', 'ph-ms', '💬', 'Messages', t) + app('findr', 'ph-fd', '🔥', 'Findr', 0) + app('book', 'ph-bk', '📅', 'Dates', plans) : ''}${G() && HR.Session && safe(() => G().ensure(st).num, 0) ? app('songs', 'ph-so', '💿', 'Songs', 0) : ''}
        ${app('scores', 'ph-sc', '🏀', 'Scores', 0)}${app('home', 'ph-hm', '📞', 'Call home', 0, off ? (mom && mom.why) || '' : 'Call on your off day')}</div>`;
  }
  function open() {
    if (!A || !S()) return; css(); if (P) P.remove();
    P = X.overlay('ph', html()); P.onclick = e => { const b = e.target.closest('[data-ph]'); if (!b) return; if (b.dataset.why) { A.Snd.play('bad'); A.toast(b.dataset.why, 'bad'); return; } A.Snd.play('tap'); app(b.dataset.ph); };
  }
  function refresh() { if (P && P.isConnected) P.innerHTML = html(); else P = null; if (A && A.phoneBadge) A.phoneBadge(); }
  function close() { if (P) { P.remove(); P = null; } if (A) { A.phoneBadge && A.phoneBadge(); A.refreshHub(); } }
  function app(k) {
    if (k === 'close') return close();
    if (k === 'tweeter') return A.tweeter(null, refresh);
    if (k === 'findr' || k === 'book') return HR.LoveUI.open(k);
    if (k === 'chats') return Ms().open();
    if (k.indexOf('chat:') === 0) return Ms().open(k.slice(5));
    if (k === 'songs') return HR.Session.songs(refresh);
    if (k === 'scores') return X.openSchedule();
    if (k === 'home') { close(); return X.doAct('mom'); }
  }
  HR.Phone = { init: (a, x) => { A = a; X = x; }, open, close, app, refresh, badge, isOpen: () => !!(P && P.isConnected) };
})();
