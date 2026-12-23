// Hardwood Rise — HR.LoveUI (v72): the screens of your love life. HR.OffDay opens them and lends its helpers.
//   hub()        your phone: CHATS (everybody you're seeing), DATES (the date book), FINDR (always open)
//   a thread     her texts, your answers, selfies, gifts, her profile (what you know about her, her stories, break up)
//   the planner  today ☀ / ☾ or a day ahead; a chapter of her story or a place you pick
//   the date     HR.DateView with the words under it, then what came of it
//   the decision she's your girlfriend: tell the world or not, and every other one of them: cut her off or keep her 👀
// Everything that happens is HR.Love and HR.LoveDates; this file only draws it.
(function () {
  'use strict';
  const HR = window.HR = window.HR || {};
  let A = null, X = null;   // the ui.js helpers, and offday.js's (chipsHTML, overlay)
  const Lv = () => HR.Love, LD = () => HR.LoveDates, Dy = () => HR.Days, S = () => A.st();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const usd = n => Dy().usd(n), big = n => Dy().bigN(n);
  const URLS = new Map();
  function curl(key, make) {
    if (URLS.has(key)) return URLS.get(key);
    let u = ''; try { const c = make(); u = c ? c.toDataURL() : ''; } catch (e) { console.warn('loveui', key, e); }
    URLS.set(key, u); if (URLS.size > 160) URLS.delete(URLS.keys().next().value); return u;
  }
  const seedOf = () => Lv().ensure(S()).seed;
  const face = (c, mood) => curl(['f', seedOf(), c.id, mood || ''].join(':'), () => Lv().avatar(S(), c.id, mood));
  const pic = (c, o) => curl(['p', seedOf(), c.id, o.n, o.v || '', o.w || '', o.mood || ''].join(':'), () => Lv().pic(S(), c.id, o));
  const thumb = v => curl('t:' + v, () => { const P = HR.Places, s = P.still(v), k = document.createElement('canvas'); k.width = 160; k.height = 96; const g = k.getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(s, 0, 34, 240, 144, 0, 0, 160, 96); return k; });

  const CSS = `
/* under the toasts (70) and the dialogs (80), over everything in the hub */
.od-ov.lv,.od-ov.dt2{z-index:69}
.lv{background:linear-gradient(180deg,#241030,#12102a 42%)}
.lv-h{flex:none;display:flex;align-items:center;gap:10px;padding:calc(var(--sat) + 10px) 60px 10px 12px;min-height:calc(var(--sat) + 62px)}
.lv-h h2{margin:0;font:italic 800 30px/1 "Barlow Condensed",Arial;color:#fff;letter-spacing:.5px}
.lv-h .bk{width:44px;height:44px;flex:none;display:grid;place-items:center;background:var(--panel2);border:2px solid var(--deep);color:var(--ink);font:16px var(--hd);cursor:pointer}
.lv-h img{width:44px;height:44px;border-radius:50%;border:2px solid #ff5aa8;image-rendering:pixelated;flex:none}
.lv-h .who{min-width:0;flex:1;cursor:pointer} .lv-h .who b{display:block;font:italic 800 24px/1 "Barlow Condensed",Arial;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lv-h .who span{display:block;font:600 14px/1.2 var(--bd);color:#ffc4e0;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lv-tabs{flex:none;display:flex;gap:6px;padding:0 12px 10px}
.lv-tabs button{flex:1;min-height:44px;font:9px/1 var(--hd);background:var(--panel);color:var(--dim);border:2px solid var(--deep);cursor:pointer;position:relative}
.lv-tabs button.on{background:#ff5aa8;color:#1a0818}
.lv-tabs u,.lv-dot{text-decoration:none;display:inline-block;min-width:18px;padding:4px 5px 3px;margin-left:6px;background:var(--gold);color:var(--night);font:8px/1 var(--hd);border-radius:9px;text-align:center}
.lv-b{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 12px calc(var(--sab) + 16px)}
.lv-r{display:grid;grid-template-columns:60px 1fr auto;gap:10px;align-items:center;width:100%;text-align:left;padding:10px 8px;background:var(--panel);border:2px solid var(--deep);margin-bottom:8px;cursor:pointer;color:var(--ink)}
.lv-r.gf{box-shadow:inset 0 0 0 2px #ff5aa8} .lv-r:active{background:var(--panel2)}
.lv-r>img{width:60px;height:60px;border-radius:50%;image-rendering:pixelated;border:2px solid var(--line)} .lv-r.gf>img{border-color:#ff5aa8}
.lv-r .n{font:700 18px/1.1 var(--bd);color:#fff;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.lv-r .n i,.lv-tag{font:7px/1 var(--hd);font-style:normal;padding:5px 5px 4px;background:var(--deep);color:#ffc4e0;border:1px solid #7a3a6a}
.lv-r .n i.gf{background:#ff5aa8;color:#1a0818} .lv-r .n i.sd{color:var(--gold);border-color:#7a6a3a} .lv-r .n i.md{color:var(--coral);border-color:var(--coral)}
.lv-r .m{font:500 15px/1.25 var(--bd);color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:210px;margin-top:3px} .lv-r.un .m{color:#fff;font-weight:700}
.lv-r .d{font:600 13px/1.2 var(--bd);color:#ffc4e0;margin-top:3px} .lv-r .d.late{color:var(--coral)} .lv-r .d.pl{color:var(--teal)}
.lv-r .e{text-align:right;font:8px/1.6 var(--hd);color:#ff8ac8}
.lv-sec{font:9px/1 var(--hd);color:var(--dim);margin:14px 0 8px}
.lv-none{padding:36px 14px;text-align:center;font:600 17px/1.4 var(--bd);color:var(--dim)} .lv-none b{display:block;font:12px/1.5 var(--hd);color:#ffc4e0;margin-bottom:10px}
/* a thread */
.lv-ms{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 12px 10px;display:flex;flex-direction:column;gap:6px}
.lv-ms>:first-child{margin-top:auto!important} .lv-ms p{margin:0;max-width:80%;padding:9px 13px;font:500 17px/1.3 var(--bd);border-radius:16px;overflow-wrap:anywhere;color:#fff}
.lv-ms p.h{align-self:flex-start;background:#3a2850;border-bottom-left-radius:4px} .lv-ms p.m{align-self:flex-end;background:#2470c8;border-bottom-right-radius:4px}
.lv-ms p.s{align-self:center;max-width:94%;background:none;color:var(--dim);font:600 14px/1.3 var(--bd);text-align:center;padding:6px 4px}
.lv-ms img{align-self:flex-start;width:168px;height:210px;border-radius:14px;border:2px solid #7a3a6a;image-rendering:pixelated}
.lv-ms p.ty{letter-spacing:3px;color:#c8a8d8;animation:odPulse2 .8s steps(3) infinite} @keyframes odPulse2{50%{opacity:.45}}
.lv-ft{flex:none;padding:10px 12px calc(var(--sab) + 12px);background:rgba(10,8,24,.72);border-top:2px solid var(--deep);display:flex;flex-direction:column;gap:8px}
.lv-ft .btn{min-height:48px}
.lv-op{justify-content:flex-start!important;text-align:left;font:600 16px/1.2 var(--bd)!important;text-transform:none!important;letter-spacing:0!important;padding:9px 13px!important;height:auto!important;white-space:normal!important}
.lv-op small{display:block;font:600 13px/1.2 var(--bd);color:var(--gold);margin-top:3px}
.lv-ac{display:flex;gap:8px} .lv-ac .btn{flex:1;font-size:10px;padding:0 6px}
/* sheets: her profile, the planner, the decision */
.lv-hero{position:relative;height:300px;background:#000;overflow:hidden;border:2px solid var(--deep);margin-bottom:10px;display:flex;justify-content:center}
.lv-hero img{height:100%;image-rendering:pixelated}
.lv-kv{display:grid;grid-template-columns:96px 1fr;gap:7px 10px;font:600 16px/1.25 var(--bd);color:var(--ink);background:var(--panel);border:2px solid var(--deep);padding:12px} .lv-kv span{font:8px/1.6 var(--hd);color:var(--dim);padding-top:3px}
.lv-bar{height:12px;background:var(--deep);border:2px solid var(--line);position:relative;margin:2px 0} .lv-bar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#ff5aa8,#ff8ac8)} .lv-bar.sus i{background:linear-gradient(90deg,#ffd23f,#ff5a4a)}
.lv-when{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px}
.lv-when button{min-height:48px;font:600 15px/1.15 var(--bd);background:var(--panel);color:var(--ink);border:2px solid var(--deep);cursor:pointer;padding:4px} .lv-when button.on{background:#ff5aa8;color:#1a0818} .lv-when button small{display:block;font:7px/1.4 var(--hd);opacity:.8} .lv-when button.no{opacity:.42}
.lv-v{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.lv-v button{position:relative;padding:0;background:var(--panel);border:2px solid var(--deep);cursor:pointer;text-align:left;color:var(--ink);overflow:hidden}
.lv-v button img{display:block;width:100%;aspect-ratio:5/3;object-fit:cover;image-rendering:pixelated}
.lv-v button b{display:block;font:700 15px/1.15 var(--bd);padding:7px 8px 0} .lv-v button span{display:block;font:600 14px/1.2 var(--bd);color:var(--gold);padding:2px 8px 8px}
.lv-v button.fav{box-shadow:0 0 0 2px #ff5aa8} .lv-v button em{position:absolute;right:6px;top:6px;font:7px/1 var(--hd);font-style:normal;background:#ff5aa8;color:#1a0818;padding:5px 5px 4px} .lv-v button.no{opacity:.42}
.lv-st{display:grid;grid-template-columns:120px 1fr;gap:12px;align-items:center;width:100%;text-align:left;padding:8px;background:linear-gradient(90deg,#4a2a10,#2a1a40);border:2px solid var(--gold);color:var(--ink);cursor:pointer;margin-bottom:10px} .lv-st img{width:120px;height:72px;object-fit:cover;image-rendering:pixelated} .lv-st small{display:block;font:8px/1.5 var(--hd);color:var(--gold)} .lv-st b{display:block;font:700 19px/1.15 var(--bd);color:#fff;margin:3px 0} .lv-st span{font:600 14px/1.25 var(--bd);color:var(--dim)}
.lv-st.ring{border-color:#8ad8ff;background:linear-gradient(90deg,#103a5a,#2a1a40);grid-template-columns:48px 1fr;font-size:30px}
.lv-dc{display:grid;grid-template-columns:64px 1fr;gap:10px;align-items:center;background:var(--panel);border:2px solid var(--deep);padding:10px;margin-bottom:8px} .lv-dc img{width:64px;height:64px;border-radius:50%;image-rendering:pixelated;border:2px solid var(--line)} .lv-dc .n{font:700 18px/1.1 var(--bd);color:#fff} .lv-dc .n small{display:block;font:600 14px/1.25 var(--bd);color:var(--dim)}
.lv-dc .sw{grid-column:1/-1;display:flex;gap:6px} .lv-dc .sw button{flex:1;min-height:44px;font:9px/1.2 var(--hd);background:var(--deep);color:var(--dim);border:2px solid var(--line);cursor:pointer} .lv-dc .sw button.on.c{background:var(--coral);color:#fff} .lv-dc .sw button.on.k{background:var(--gold);color:var(--night)}
.lv-p{font:600 17px/1.4 var(--bd);color:var(--ink);margin:0 0 12px}
/* TODAY */
.lv-card{padding:12px;cursor:pointer;box-shadow:inset 0 0 0 2px #ff5aa8,0 4px 0 var(--deep)}
.lv-card .t{display:flex;align-items:center;gap:8px;font:10px/1 var(--hd);color:#ffc4e0;margin-bottom:10px} .lv-card .t em{margin-left:auto;font-style:normal;color:var(--dim);font-size:8px}
.lv-fs{display:flex;gap:10px;overflow-x:auto} .lv-fs button{flex:none;width:62px;background:none;border:0;padding:0;cursor:pointer;position:relative;text-align:center;color:var(--ink);font:600 14px/1.1 var(--bd)}
.lv-fs img{width:58px;height:58px;border-radius:50%;border:3px solid var(--line);image-rendering:pixelated;display:block;margin:0 auto 4px} .lv-fs .un img{border-color:#ff5aa8} .lv-fs .gf img{border-color:var(--gold)} .lv-fs span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .lv-fs .lv-dot{position:absolute;right:0;top:-2px;margin:0}
.lv-today{margin-top:10px;display:flex;flex-direction:column;gap:5px} .lv-today div{font:600 15px/1.25 var(--bd);color:var(--teal)} .lv-today div.bad{color:var(--coral)}
/* the date */
.dt2{background:#0a0818}
.dt2-h{flex:none;display:flex;align-items:center;gap:10px;padding:calc(var(--sat) + 8px) 12px 8px;background:#1c0f28;border-bottom:2px solid #ff5aa8}
.dt2-h b{display:block;font:italic 800 22px/1 "Barlow Condensed",Arial;color:#fff} .dt2-h span{display:block;font:600 13px/1.2 var(--bd);color:#ffc4e0;margin-top:3px}
.dt2-h .h{margin-left:auto;width:112px;flex:none} .dt2-h .h em{display:block;font:8px/1 var(--hd);font-style:normal;color:#ff8ac8;text-align:right;margin-bottom:4px}
.dt2-p{flex:none;height:min(110vw,52vh);display:flex;justify-content:center;background:#0a0818;overflow:hidden} .dt2-p canvas{height:100%;aspect-ratio:240/264;image-rendering:pixelated;display:block}
.dt2 .dt-box{justify-content:flex-start} .dt2 .dt-line.two{box-shadow:inset 0 0 0 2px var(--gold)} .dt2 .dt-line.two small{color:var(--gold)}
@media (min-width:700px){.dt2-p{height:56vh}}
/* Findr */
.fd-ph{position:absolute;left:8px;right:8px;top:7px;display:flex;gap:5px;z-index:3} .fd-ph i{flex:1;height:4px;background:rgba(255,255,255,.35)} .fd-ph i.on{background:#fff}
.fd-tags.lo{top:20px}
.fd-ty{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 7px} .fd-ty i{font:7px/1 var(--hd);font-style:normal;padding:5px 6px 4px;background:#3a2850;color:#ffc4e0}
.fd-warn{flex:none;margin:0 12px 8px;padding:8px 10px;font:600 14px/1.25 var(--bd);color:#ffe0a0;background:#3a2a10;border:2px solid #7a5a20}
.lv .fd-body{margin:0 12px} .fd-m2{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:6px} .fd-m2 div{font:7px/1.3 var(--hd);color:var(--dim)} .fd-m2 b{display:block;font:700 16px/1.1 var(--bd);color:#fff;margin-top:3px}
`;
  function css() { if (document.getElementById('lv-css')) return; const s = document.createElement('style'); s.id = 'lv-css'; s.textContent = CSS; document.head.appendChild(s); }

  // ------------------------------------------------------------------ on the TODAY tab
  function actHTML(st) {   // the first line of the activities
    const L = Lv(), a = L.list(st), u = L.unread(st), t = L.plans(st).filter(p => p.today);
    const sub = !a.length ? 'Open Findr, the celebrity dating app' : [t.length ? 'Tonight: ' + t.map(p => p.c.first).join(', ') : '', u ? u + ' new text' + (u === 1 ? '' : 's') : '', !t.length && !u ? a.length + (a.length === 1 ? ' girl' : ' girls') + ' in your phone' : ''].filter(Boolean).join(' · ');
    return `<button class="od-act love" data-act="od" data-arg="love"><i>💘</i><span><b>Love life</b><small>${esc(t.length && t.every(p => p.w === 'day') ? sub.replace('Tonight', 'Today') : sub)}</small></span><em>${u ? `<span class="lv-dot">${u}</span>` : a.length ? 'CHATS' : 'FREE'}</em></button>`;
  }
  function cardHTML(st) {
    css();
    const L = Lv(), a = L.list(st), ex = L.exes(st); if (!a.length && !ex.length) return '';
    const lines = L.plans(st).filter(p => p.today).map(p => `<div class="${p.clash ? 'bad' : ''}">${p.w === 'day' ? '☀' : '☾'} ${esc(p.c.first)} · ${esc(p.vn || 'your pick')}${p.clash ? ' · double-booked!' : ''}</div>`)
      .concat(a.filter(v => v.birthday).map(v => `<div>🎂 ${v.birthday === 'today' ? `It's ${esc(v.first)}'s birthday` : `${esc(v.first)}'s birthday is ${esc(v.birthday)}`}</div>`))
      .concat(a.filter(v => v.gf && v.sus >= 35).map(v => `<div class="bad">👀 ${esc(v.first)}: ${esc(v.susWord.toLowerCase())}</div>`)).slice(0, 4);
    return `<div class="card lv-card" data-act="od" data-arg="love"><div class="t">💘 LOVE LIFE<em>OPEN ▸</em></div>
      <div class="lv-fs">${a.concat(ex).map(v => `<button class="${v.unread ? 'un' : ''} ${v.gf ? 'gf' : ''}" data-act="od" data-arg="chat:${v.id}"><img src="${face(v.c, v.mad ? 'mad' : '')}" alt="">${v.unread ? `<b class="lv-dot">${v.unread}</b>` : ''}<span>${esc(v.first)}</span></button>`).join('')}</div>
      ${lines.length ? `<div class="lv-today">${lines.join('')}</div>` : ''}</div>`;
  }

  // ------------------------------------------------------------------ the phone
  let P = null;   // { el, tab, id, busy }
  function open(tab, id) { css(); if (P) P.el.remove(); P = { el: X.overlay('lv', ''), tab: tab || 'chats', id: null, pi: {} }; if (id) thread(id); else render(); }
  function close() { if (P) { P.el.remove(); P = null; } A.save(); A.refreshHub(); }
  function setHTML(html) { P.el.innerHTML = html; P.el.onclick = click; }
  function click(e) {
    const b = e.target.closest('[data-lv]'); if (!b || !P || P.busy) return;
    const k = b.dataset.lv, i = k.indexOf(':'), c = i < 0 ? k : k.slice(0, i), v = i < 0 ? '' : k.slice(i + 1);
    A.Snd.play('tap'); const f = ON[c]; if (f) f(v, b);
  }
  const ON = {
    close, tab: v => { P.tab = v; P.id = null; render(); }, back: () => { P.id = null; render(); }, chat: v => thread(v), prof: v => profile(v), rep: v => answer(+v), hey: v => sendHey(v), text: () => textSheet(), gift: v => giftSheet(v), date: v => planner(v || P.id),
    when: v => { P.plan.when = v; planner(P.plan.id); }, venue: v => pickVenue(v), story: () => go({ story: 1 }), force: () => go({ story: 1 }), ring: () => ringSheet(), cut: v => cut(v), cancel: v => cancelPlan(v), post: () => announce(), sw: v => switchTo(v),
    l: () => fling('l'), r: () => fling('r'), s: () => fling('s'), gold: () => gold()
  };
  function tabs() {
    const st = S(), L = Lv(), u = L.unread(st), pl = L.plans(st).length;
    return `<div class="lv-tabs">${[['chats', 'CHATS', u], ['book', 'DATES', pl], ['findr', 'FINDR', 0]].map(t => `<button class="${P.tab === t[0] ? 'on' : ''}" data-lv="tab:${t[0]}">${t[1]}${t[2] ? `<u>${t[2]}</u>` : ''}</button>`).join('')}</div>`;
  }
  const X_ = '<button class="btn ibtn x" data-lv="close">✕</button>';
  function render() { if (!P) return; P.id = null; if (P.tab === 'findr') return findr(); if (P.tab === 'book') return book(); chats(); }
  function chats() {
    const st = S(), L = Lv(), a = L.list(st), ex = L.exes(st);
    const last = id => { const m = L.thread(st, id).msgs.filter(x => x.f !== 's').slice(-1)[0]; return !m ? 'Say something' : (m.f === 'm' ? 'You: ' : '') + (m.p ? '📷 Photo' : m.t); };
    const row = v => `<button class="lv-r ${v.gf ? 'gf' : ''} ${v.unread ? 'un' : ''}" data-lv="chat:${v.id}"><img src="${face(v.c, v.mad ? 'mad' : '')}" alt="">
      <span style="min-width:0"><span class="n">${esc(v.name)}${v.ex ? '<i>EX</i>' : `<i class="${v.gf ? 'gf' : v.side || v.dark ? 'sd' : ''}">${esc(v.label.toUpperCase())}</i>`}${v.mad ? '<i class="md">MAD</i>' : ''}</span>
      <span class="m" style="display:block">${esc(last(v.id))}</span>${v.planText ? `<span class="d pl" style="display:block">📅 ${esc(v.planText)}</span>` : v.dueText ? `<span class="d ${v.late || v.dueText.indexOf('today') > 0 ? 'late' : ''}" style="display:block">⏳ ${esc(v.dueText)}</span>` : v.away ? '<span class="d" style="display:block">✈️ Out of town. Call her</span>' : ''}</span>
      <span class="e">${v.unread ? `<b class="lv-dot">${v.unread}</b><br>` : ''}${v.ex ? '' : '❤ ' + v.chem}</span></button>`;
    setHTML(`<div class="lv-h"><h2>Messages</h2></div>${X_}${tabs()}<div class="lv-b">${a.map(row).join('')}${ex.length ? `<div class="lv-sec">FROM THE PAST</div>${ex.map(row).join('')}` : ''}${!a.length && !ex.length ? '<div class="lv-none"><b>NOBODY YET</b>Open Findr and start swiping. You can talk to eight women at once. Whether you should is up to you.</div>' : ''}</div>`);
  }
  function book() {
    const st = S(), L = Lv(), pl = L.plans(st), days = {}; pl.forEach(p => { (days[p.n] = days[p.n] || []).push(p); });
    const waits = L.list(st).filter(v => !v.plan && v.dueText);
    setHTML(`<div class="lv-h"><h2>Date book</h2></div>${X_}${tabs()}<div class="lv-b">
      ${Object.keys(days).map(n => `<div class="lv-sec">${esc(days[n][0].day.toUpperCase())}</div>${days[n].map(p => `<button class="lv-r" data-lv="${p.today ? 'date' : 'chat'}:${p.id}"><img src="${face(p.c)}" alt=""><span style="min-width:0"><span class="n">${esc(p.c.first)}${p.clash ? '<i class="md">DOUBLE-BOOKED</i>' : ''}</span><span class="d pl" style="display:block">${p.w === 'day' ? '☀ Daytime' : '☾ Night'} · ${esc(p.vn || 'your pick')}</span></span><span class="e">${p.today ? 'GO ▸' : ''}</span></button>`).join('')}`).join('')}
      ${pl.length ? '' : '<div class="lv-none"><b>NOTHING BOOKED</b>Take somebody out today, or ask her for a day this week. If you book it, show up.</div>'}
      ${waits.length ? `<div class="lv-sec">WAITING ON YOU</div>${waits.map(v => `<button class="lv-r" data-lv="date:${v.id}"><img src="${face(v.c, v.mad ? 'mad' : '')}" alt=""><span style="min-width:0"><span class="n">${esc(v.first)}</span><span class="d ${v.late ? 'late' : ''}" style="display:block">⏳ ${esc(v.dueText)}</span></span><span class="e">ASK HER ▸</span></button>`).join('')}` : ''}</div>`);
  }

  // ------------------------------------------------------------------ her thread
  function msgHTML(v, m) { return m.p ? `<img src="${pic(v.c, { n: m.p, v: m.pj ? 'courtside' : m.pv || '' })}" alt="">` : m.t ? `<p class="${m.f}">${esc(m.t)}</p>` : ''; }
  function who(id) { const st = S(), L = Lv(); return L.view(st, id) || L.exes(st).filter(x => x.id === id)[0] || null; }
  function thread(id, upto) {
    const st = S(), L = Lv(), v = who(id); if (!v) { P.id = null; return render(); }
    P.id = id; const T = L.thread(st, id), n = upto == null ? T.msgs.length : upto; if (upto == null) L.read(st, id);
    const sub = v.ex ? 'Your ex' : [v.label, v.heart, '❤ ' + v.chem].join(' · ');
    let foot;
    if (upto != null) foot = '';
    else if (T.q) foot = T.q.o.map((o, i) => `<button class="btn lv-op" data-lv="rep:${i}"><span>${esc(o.t)}${o.w ? `<small>⚠ ${esc(o.w)}</small>` : ''}${o.x && o.x.cost ? `<small>${usd(o.x.cost)}</small>` : ''}</span></button>`).join('');
    else foot = `<div class="lv-ac"><button class="btn coral" data-lv="date:">💘 TAKE HER OUT</button></div><div class="lv-ac"><button class="btn teal ${v.textedToday ? 'off' : ''}" data-lv="text">💬 TEXT</button><button class="btn" data-lv="gift:${id}">🎁 GIFT</button><button class="btn" data-lv="prof:${id}">PROFILE</button></div>`;
    setHTML(`<div class="lv-h"><button class="bk" data-lv="back">◂</button><img src="${face(v.c, v.mad ? 'mad' : '')}" alt=""><div class="who" ${v.ex ? '' : `data-lv="prof:${id}"`}><b>${esc(v.name)}</b><span>${esc(sub)}</span></div></div>${X_}
      <div class="lv-ms">${T.msgs.slice(0, n).map(m => msgHTML(v, m)).join('')}${upto != null ? '<p class="h ty">•••</p>' : ''}</div>${foot ? `<div class="lv-ft">${foot}</div>` : ''}`);
    const ms = P.el.querySelector('.lv-ms'); ms.scrollTop = ms.scrollHeight;
  }
  // her answers arrive one at a time, like they do
  function play(id, from, done) {
    const st = S(), T = Lv().thread(st, id).msgs, me = P; let n = Math.max(0, Math.min(from, T.length));
    const step = () => { if (P !== me || !P) return; while (n < T.length && T[n].f !== 'h') n++; if (n >= T.length) { P.busy = false; if (who(id)) thread(id); done && done(); return; } thread(id, n); P.busy = true; setTimeout(() => { n++; A.Snd.play('tap'); step(); }, clamp(260 + String(T[n].t || '').length * 14, 380, 1100)); };
    P.busy = true; step();
  }
  function ends(id, v, r) {   // what the text changed
    if (r.fx && r.fx.length) A.toast(r.fx.map(x => x.t).join(' · '), '');
    if (r.left) { A.Snd.play('bad'); A.modal({ title: '💔 ' + v.first.toUpperCase() + ' IS GONE', body: v.name + ' ended it.', buttons: [{ label: 'OK', value: 1, cls: 'gold' }] }); if (P) { P.id = null; render(); } return; }
    if (r.back) A.toast(v.first + ' is back in your life.', 'good');
    if (r.clash) A.toast('That\'s the same time as ' + r.clash + '. You\'re double-booked.', 'bad');
    else if (Math.round(r.d) >= 3) A.toast('+' + Math.round(r.d) + ' ❤', 'good'); else if (Math.round(r.d) <= -3) A.toast(Math.round(r.d) + ' ❤', 'bad');
  }
  function answer(i) {
    const st = S(), L = Lv(), id = P.id, v = who(id), n0 = L.thread(st, id).msgs.length, r = L.reply(st, id, i); if (!r) return;
    if (r.err) { A.toast(r.err, 'bad'); return; }
    A.save(); A.renderTop && A.renderTop();
    const len = L.thread(st, id).msgs.length; play(id, Math.min(n0 + 1, len), () => ends(id, v, r)); if (r.left || !who(id)) { P.busy = false; ends(id, v, r); }
  }
  function textSheet() {
    const st = S(), L = Lv(), v = L.view(st, P.id); if (!v) return; if (v.textedToday) { A.toast('You already texted today. Don\'t be weird about it.', 'bad'); return; }
    P.el.querySelector('.lv-ft').innerHTML = Object.keys(L.HEY).map(k => `<button class="btn lv-op" data-lv="hey:${k}"><span>${L.HEY[k].em} ${esc(L.HEY[k].l)}</span></button>`).join('') + '<button class="btn" data-lv="chat:' + P.id + '">BACK</button>';
  }
  function sendHey(k) { const st = S(), L = Lv(), id = P.id, v = who(id), n0 = L.thread(st, id).msgs.length, r = L.hey(st, id, k); if (!r) return; if (r.err) { A.toast(r.err, 'bad'); return; } A.save(); play(id, Math.min(n0 + 1, L.thread(st, id).msgs.length), () => ends(id, v, r)); }
  function giftSheet(id) {
    const st = S(), L = Lv(), g = L.gifts(st, id), v = L.view(st, id); if (!v) return;
    A.modal({ title: '🎁 FOR ' + v.first.toUpperCase(), cls: 'picker', buttons: [{ label: 'CANCEL', value: null }], html: `<div class="pick-grid" style="grid-template-columns:1fr">${g.map(x => `<button class="btn pick ${x.why ? 'off' : ''}" ${x.why ? '' : `data-pick="${x.k}"`}><span style="font-size:22px">${x.em}</span><span>${esc(x.n)}${x.why || x.hint ? `<small style="display:block;font:600 13px var(--bd);color:var(--dim)">${esc(x.why || x.hint)}</small>` : ''}</span><b>${x.p ? usd(x.p) : 'FREE'}</b></button>`).join('')}</div>` })
      .then(k => { if (!k || !P) return; const n0 = L.thread(st, id).msgs.length, r = L.gift(st, id, k); if (!r || r.err) { A.toast(r ? r.err : 'Not now', 'bad'); return; } A.Snd.play('coin'); A.save(); A.renderTop && A.renderTop(); P.id = id; play(id, Math.min(n0 + 1, L.thread(st, id).msgs.length), () => ends(id, v, r)); });
  }

  // ------------------------------------------------------------------ her profile
  function profile(id) {
    const st = S(), L = Lv(), v = L.view(st, id); if (!v) return; P.id = id; const c = v.c, main = L.ensure(st).main, m = main && main !== id ? L.view(st, main) : null;
    const KN = { flower: 'FLOWERS', food: 'FOOD', drink: 'DRINK', pet: 'PET', fear: 'AFRAID OF', dream: 'DREAM' }, TAG = { sweet: 'sweet men', deep: 'real talk', funny: 'being made to laugh', bold: 'confidence', flashy: 'big gestures', humble: 'humility' };
    setHTML(`<div class="lv-h"><button class="bk" data-lv="chat:${id}">◂</button><h2>${esc(v.first)}</h2></div>${X_}<div class="lv-b">
      <div class="lv-hero"><img src="${pic(c, { n: 0 })}" alt=""><img src="${pic(c, { n: 1 })}" alt=""></div>
      <div class="lv-kv"><span>NAME</span><div>${esc(v.name)}, ${c.age}</div><span>WORK</span><div>${esc(c.job)}, ${esc(c.from)}</div><span>SHE IS</span><div>${esc(v.type)}</div>
        <span>YOU TWO</span><div>${esc(v.label)} · ${esc(v.heart)}<div class="lv-bar"><i style="width:${v.chem}%"></i></div>${v.dates} date${v.dates === 1 ? '' : 's'}${v.kids.length ? ' · 👶 ' + v.kids.map(k => esc(k.n)).join(', ') : ''}${v.preg ? ' · 🤰' : ''}</div>
        ${v.gf ? `<span>TRUST</span><div>${esc(v.susWord)}<div class="lv-bar sus"><i style="width:${v.sus}%"></i></div></div>` : ''}
        ${v.likes ? `<span>LIKES</span><div>${v.likes.map(t => TAG[t]).join(', ')}</div>` : '<span>LIKES</span><div class="dim">Take her out and find out</div>'}
        ${v.know.map(k => `<span>${KN[k.k]}</span><div>${esc(k.k === 'pet' ? k.v + ' the ' + c.facts.petKind : k.v)}</div>`).join('')}
        ${v.arcs.map(a => `<span>HER STORY</span><div>${esc(a.n)} <span style="color:var(--gold);padding:0">${a.end === 'w' ? '★ YOU WERE THERE' : a.end ? 'IT DIDN\'T WORK OUT' : '●'.repeat(a.i) + '○'.repeat(3 - a.i)}</span></div>`).join('')}
        ${v.planText ? `<span>BOOKED</span><div>${esc(v.planText)}</div>` : ''}</div>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">
        <button class="btn coral" data-lv="date:${id}">💘 TAKE HER OUT</button>
        ${v.planText ? `<button class="btn" data-lv="cancel:${id}">CANCEL THE DATE</button>` : ''}
        ${v.gf && !v.public ? '<button class="btn teal" data-lv="post:">📣 TELL THE WORLD</button>' : ''}
        ${m ? `<button class="btn" data-lv="sw:${id}">LEAVE ${esc(m.first.toUpperCase())} FOR HER</button>` : ''}
        <button class="btn danger" data-lv="cut:${id}">${v.married ? 'DIVORCE' : v.gf ? 'BREAK UP' : 'CUT HER OFF'}</button></div></div>`);
  }
  function cut(id) {
    const st = S(), L = Lv(), v = L.view(st, id); if (!v) return;
    A.modal({ title: v.married ? 'DIVORCE?' : v.gf ? 'BREAK UP?' : 'CUT HER OFF?', cls: 'danger', body: v.married ? `You and ${v.first} split for good. The lawyers take their share, and the internet takes the rest.` : `End it with ${v.first}? ${v.public ? 'Everyone will know by morning.' : 'You\'ll tell her straight.'}`, buttons: [{ label: 'NO', value: false, cls: 'teal' }, { label: 'END IT', value: true, cls: 'danger' }] })
      .then(ok => { if (!ok) return; L.breakUp(st, id, 'you'); A.Snd.play('bad'); const t = L.thread(st, id).msgs.filter(m => m.f === 'h').slice(-4).map(m => m.t); A.save(); if (P) { P.id = null; render(); } A.modal({ title: '💔 ' + v.first.toUpperCase(), html: `<div class="lv-ms" style="padding:0;margin-bottom:12px">${t.map(x => `<p class="h">${esc(x)}</p>`).join('')}</div>`, buttons: [{ label: 'OK', value: 1, cls: 'gold' }] }); });
  }
  function cancelPlan(id) { const st = S(), v = who(id), n0 = Lv().thread(st, id).msgs.length, r = Lv().cancelPlan(st, id); if (!r) return; A.save(); P.id = id; play(id, Math.min(n0 + 1, Lv().thread(st, id).msgs.length), () => ends(id, v, r)); }
  function announce() { const st = S(), o = Lv().announce(st); if (!o) return; A.save(); A.Snd.play('perfect'); A.flash('#ff5aa8'); outcome(o, true); }
  function switchTo(id) {
    const st = S(), L = Lv(), v = L.view(st, id), m = L.view(st, L.ensure(st).main); if (!v || !m) return;
    A.modal({ title: 'LEAVE ' + m.first.toUpperCase() + '?', cls: 'danger', body: `You end it with ${m.name}${m.married ? ' (the lawyers take their share)' : ''}. Then take ${v.first} out and ask her properly.`, buttons: [{ label: 'NO', value: false, cls: 'teal' }, { label: 'LEAVE HER', value: true, cls: 'danger' }] }).then(ok => { if (!ok) return; L.switchTo(st, id); A.save(); A.Snd.play('bad'); if (P) thread(id); A.toast('It\'s over with ' + m.first + '.', ''); });
  }

  // ------------------------------------------------------------------ the planner
  function planner(id) {
    const st = S(), L = Lv(), D = LD(), v = L.view(st, id); if (!v) return render(); const same = P.plan && P.plan.id === id; if (!same) P.plan = { id, when: null };
    P.id = id; const N = Dy().ensure(st).n, y = D.why(st, id, 'day'), nn = D.why(st, id, 'night');
    const slots = [['0d', 'Today', '☀️ NOW', y], ['0n', 'Tonight', '🌙 NOW', nn]]; for (let k = 1; k <= 2; k++) ['d', 'n'].forEach(w => { const at = L.plans(st).filter(p => p.n === N + k && (p.w === 'day') === (w === 'd') && p.id !== id)[0]; slots.push([k + w, L.dayName(st, N + k).slice(0, 3) + (w === 'n' ? ' night' : ''), at ? 'WITH ' + at.c.first.toUpperCase() : w === 'd' ? '☀️' : '🌙', null]); });
    if (!P.plan.when) P.plan.when = v.plan && v.plan.n === N ? (v.plan.w === 'day' && !y ? '0d' : !nn ? '0n' : '0d') : !nn ? '0n' : !y ? '0d' : '1n';
    const wh = P.plan.when, now = wh[0] === '0', w = wh[1] === 'd' ? 'day' : 'night', o = D.opts(st, id, w), blocked = now && o.why, away = v.away && !now;
    const vs = o.venues.filter(x => !(x.v === 'couch' && w === 'day'));
    const body = blocked ? `<div class="lv-none"><b>NOT NOW</b>${esc(o.why)}. Book her for another day.</div>` : away ? '<div class="lv-none"><b>SHE\'S AWAY</b>You can call her today.</div>' :
      now && o.force ? `<button class="lv-st" data-lv="force:"><img src="${thumb(o.force.v)}" alt=""><span><small>★ ${v.dates ? 'THIS CAN\'T WAIT' : 'FIRST DATE'}</small><b>${esc(v.dates ? o.force.n : L.placeName(o.force.v))}</b><span>${v.dates ? 'Go to her' : 'She picked the place'}</span></span></button>` :
      `${now && o.propose ? '<button class="lv-st ring" data-lv="ring:"><span>💍</span><span><small>IS THIS THE NIGHT?</small><b>Propose</b><span>The ring\'s been in your sock drawer for a week</span></span></button>' : ''}
      ${now && o.story ? `<button class="lv-st" data-lv="story:">${`<img src="${thumb(o.story.v || 'cafe')}" alt="">`}<span><small>★ HER STORY${o.story.arc ? ' · ' + esc(o.story.arc.toUpperCase()) : ''}</small><b>${esc(o.story.n)}</b><span>She needs you there</span></span></button>` : ''}
      <div class="lv-sec">${now ? 'OR ' : ''}PICK A PLACE</div><div class="lv-v">${vs.map(x => `<button class="${x.fav ? 'fav' : ''} ${x.ok ? '' : 'no'}" data-lv="venue:${x.ok ? x.v : ''}"><img src="${thumb(x.v)}" alt="">${x.plan ? '<em>BOOKED</em>' : x.fav ? '<em>♥ HER KIND</em>' : ''}<b>${esc(x.n)}</b><span>${x.cost ? usd(x.cost) : 'Free'}</span></button>`).join('')}</div>`;
    setHTML(`<div class="lv-h"><button class="bk" data-lv="chat:${id}">◂</button><img src="${face(v.c, v.mad ? 'mad' : '')}" alt=""><div class="who"><b>Take ${esc(v.first)} out</b><span>${esc(v.planText ? 'Booked: ' + v.planText : v.dueText || v.heart)}</span></div></div>${X_}
      <div class="lv-b"><div class="lv-when">${slots.map(s => `<button class="${s[0] === wh ? 'on' : ''} ${s[3] ? 'no' : ''}" data-lv="when:${s[0]}">${esc(s[1])}<small>${esc(s[2])}</small></button>`).join('')}</div>${body}</div>`);
  }
  function pickVenue(v) {
    if (!v) { A.toast('You can\'t afford that right now.', 'bad'); return; } const wh = P.plan.when; if (wh[0] === '0') return go({ v });
    const st = S(), L = Lv(), id = P.plan.id, w = who(id), n0 = L.thread(st, id).msgs.length, r = L.invite(st, id, Dy().ensure(st).n + (+wh[0]), wh[1] === 'd' ? 'day' : 'night', v); if (!r) return; A.save(); P.plan = null; P.id = id;
    play(id, Math.min(n0 + 1, L.thread(st, id).msgs.length), () => { if (r.ok) { A.Snd.play('coin'); A.toast(w.first + ' said yes. Don\'t forget.', 'good'); } });
  }
  function ringSheet() {
    const st = S(), D = LD(), id = P.plan.id, w = P.plan.when[1] === 'd' ? 'day' : 'night', o = D.opts(st, id, w); if (!o || !o.propose) return;
    A.modal({ title: '💍 PICK THE RING', cls: 'picker', html: `<div class="pick-grid" style="grid-template-columns:1fr">${o.propose.map(x => `<button class="btn pick ${x.ok ? '' : 'off'}" ${x.ok ? `data-pick="${x.i}"` : ''}>💍<span>${esc(x.n)}</span><b>${usd(x.p)}</b></button>`).join('')}</div>`, buttons: [{ label: 'NOT TONIGHT', value: null }] }).then(i => { if (i != null) go({ ring: +i }); });
  }
  function go(o) {
    const st = S(), D = LD(), id = P.plan.id, w = P.plan.when[1] === 'd' ? 'day' : 'night', y = D.why(st, id, w); if (y) { A.toast(y, 'bad'); return; }
    const other = Lv().plans(st).filter(p => p.today && p.id !== id && p.w === w)[0], run = () => { const sc = D.start(st, id, Object.assign({ w }, o)); if (!sc) return; if (P) { P.el.remove(); P = null; } runDate(sc); };
    if (other) A.modal({ title: 'WHAT ABOUT ' + other.c.first.toUpperCase() + '?', body: `You told ${other.c.first} you'd see her ${w === 'day' ? 'today' : 'tonight'}. If you go out with ${who(id).first} instead, ${other.c.first} gets stood up.`, buttons: [{ label: 'NEVER MIND', value: 0 }, { label: 'GO ANYWAY', value: 1, cls: 'danger' }] }).then(k => { if (k) run(); }); else run();
  }

  // ------------------------------------------------------------------ the date
  function runDate(sc) {
    css(); const st = S(), L = Lv(), c = L.byId(st, sc.id), first = c.first; A.music && A.music('menu');
    const el = X.overlay('dt2', `<div class="dt2-h"><div style="min-width:0"><b>${esc(sc.title)}</b><span>${esc([sc.sub || '', first + ' · ' + sc.place, sc.cost ? usd(sc.cost) : ''].filter(Boolean).join(' · '))}</span></div><div class="h"><em id="dt-c">❤ ${Math.round(sc.chem)}</em><div class="lv-bar"><i id="dt-h" style="width:${sc.chem}%"></i></div></div></div><div class="dt2-p"></div><div class="dt-box"></div>`);
    const box = el.querySelector('.dt-box'), picEl = el.querySelector('.dt2-p'), picks = []; let pov = null, sum = 0, chem = sc.chem, steps = sc.steps.slice(), si = 0;
    const sec = sc.second ? L.byId(st, sc.second.id) : null;
    try {
      const myL = HR.Designer && HR.Designer.street ? HR.Designer.street(st.player.look) : Object.assign({}, st.player.look, { casual: true });
      pov = HR.DateView.mount(picEl, { v: sc.v, k: sc.k, her: { f: L.fig(st, sc.id), name: first }, me: { look: myL }, seed: sc.seed, second: sec ? { f: L.fig(st, sec.id), now: false } : null });
    } catch (e) { console.warn('date view', e); picEl.style.display = 'none'; }
    let run = null;   // two of them in one room, and what you did about it
    const walkOut = () => { if (pov && run && run !== 'truth') pov.leave(run === 'her' ? 'two' : run === 'other' ? 'her' : 'both'); };
    const RUNBYE = { truth: 'You pay for all three of you. Nobody says thank you.', her: 'It takes an hour before anybody laughs. She does stay, though.', other: (sec ? sec.first : 'She') + ' is by the valet stand. "You have five minutes," she says. You take ten.', lie: 'You sit there with three glasses and no date.' };
    const NAME = { her: first.toUpperCase(), me: 'YOU', two: sec ? sec.first.toUpperCase() : '' };
    const say = (lines, then) => {
      let i = 0; const one = () => {
        if (i >= lines.length) return then(); const l = lines[i++], w = l[0]; if (pov) { try { pov.line(l); } catch (e) { console.warn(e); } }
        const t = w === 'do' ? '*' + String(l[1]).replace(/^./, ch => ch.toLowerCase()).replace(/\.$/, '') + '*' : l[1];
        box.innerHTML = `<div class="dt-line ${w}">${NAME[w] ? `<small>${esc(NAME[w])}</small>` : ''}${esc(t)}<span class="more">TAP ▸</span></div>`;
        const t0 = Date.now(); box.firstChild.addEventListener('click', () => { if (Date.now() - t0 < 160) return; A.Snd.play('tap'); one(); });
      }; one();
    };
    const choose = () => {
      if (si >= steps.length) { if (run) { walkOut(); return say([['nar', RUNBYE[run], 'none']], finish); } return say(sum >= 0 ? sc.bye : sc.bad, finish); } const s = steps[si];
      say(s.lines || [], () => {
        box.innerHTML = `<div class="dt-ch">${s.ch.map((o, i) => `<button class="btn ${o.no ? 'off' : ''}" data-i="${i}"><span>${esc(o.t)}${o.ring ? ` · ${usd(o.ring)}` : o.x && o.x.cost ? ` <small style="color:var(--gold)">${usd(o.x.cost)}</small>` : ''}</span></button>`).join('')}</div>`;
        box.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => {
          const i = +b.dataset.i, o = s.ch[i]; if (o.no) { A.toast(o.no, 'bad'); return; } picks.push(i); A.Snd.play('tap'); const d = o.d + (o.x && o.x.d || 0); sum += d; chem = clamp(chem + d, 0, 100);
          el.querySelector('#dt-h').style.width = chem + '%'; el.querySelector('#dt-c').textContent = (d >= 0 ? '+' : '') + Math.round(d) + ' ❤ ' + Math.round(chem);
          if (d >= 9) A.Snd.play('coin'); else if (d < 0) A.Snd.play('bad'); if (pov) { try { pov.react(d, o.tag); } catch (e) { console.warn(e); } }
          if (o.next) steps = steps.slice(0, si + 1).concat(o.next, steps.slice(si + 1)); si++; if (o.x && o.x.run) { run = o.x.run; const z = (o.res || []).slice(-1)[0]; if (z && z[0] === 'nar' && run !== 'truth') { say(o.res.slice(0, -1), () => { walkOut(); say([z], choose); }); return; } } say(o.res || [], choose);
        }));
      });
    };
    const finish = () => {
      const r = LD().end(st, picks); A.save(); const shut = () => { if (pov) pov.stop(); el.remove(); };
      if (!r) { shut(); A.refreshHub(); return; }
      const ev = r.ev, has = k => ev.indexOf(k) >= 0, big2 = has('engaged') ? '💍 YOU\'RE ENGAGED!' : has('married') ? '💒 JUST MARRIED' : has('baby') ? '👶 IT\'S A BABY!' : has('preg') ? '🤰 A BABY IS COMING' : r.lost ? '💔 ' + r.lost.first.toUpperCase() + ' IS GONE' : r.text ? r.text.toUpperCase() : r.d >= 12 ? 'WHAT A NIGHT' : r.d >= 6 ? 'GREAT DATE' : r.d >= 0 ? 'GOOD DATE' : 'ROUGH NIGHT';
      if (has('engaged') || has('married') || has('baby') || has('gf')) { A.Snd.play('perfect'); A.flash('#ff5aa8'); }
      const notes = [has('rift') ? 'You want different things. That will come up again.' : '', has('spotted') ? '📸 Somebody got a photo of you two. It\'s already online.' : '', has('open') ? 'She\'ll share you. On her terms. No lying.' : ''].filter(Boolean);
      box.innerHTML = `<div class="dt-res"><div class="hd">${esc(big2)}</div>${notes.map(n => `<p class="lv-p" style="margin:0;color:#ffe0a0">${esc(n)}</p>`).join('')}${X.chipsHTML(r.fx)}<button class="btn big gold">${r.decide ? 'WHAT ABOUT THE OTHERS?' : 'DONE'}</button></div>`;
      if (r.decide && !r.decide.length) box.querySelector('button').textContent = 'TELL THE WORLD?';
      box.querySelector('button').addEventListener('click', () => { A.Snd.play('tap'); shut(); A.refreshHub(); A.twSync && A.twSync(); if (r.decide) decision(r.id, r.decide); });
    };
    choose();
  }

  // ------------------------------------------------------------------ the decision
  function decision(id, others) {
    css(); const st = S(), L = Lv(), g = L.view(st, id); if (!g) return; const keep = {}, known = g.public; let post = true;
    const el = X.overlay('lv', '');
    const draw = () => {
      const k = others.filter(v => keep[v.id]).length;
      el.innerHTML = `<div class="lv-h" style="padding-right:12px"><img src="${face(g.c)}" alt=""><div class="who"><b>${esc(g.first)} is your girlfriend</b><span>${others.length ? 'So what about everybody else?' : 'Do you tell the world?'}</span></div></div><div class="lv-b">
        ${others.map(v => `<div class="lv-dc"><img src="${face(v.c)}" alt=""><div class="n">${esc(v.name)}<small>${esc(v.job)} · ${esc(v.heart)} · ❤ ${v.chem}</small></div><div class="sw"><button class="c ${keep[v.id] ? '' : 'on'}" data-c="${v.id}">✂️ CUT HER OFF</button><button class="k ${keep[v.id] ? 'on' : ''}" data-k="${v.id}">KEEP 👀</button></div></div>`).join('')}
        <div class="lv-sec">TWEETER</div><div class="lv-dc" style="grid-template-columns:1fr"><div class="sw" ${known ? 'style="display:none"' : ''}><button class="k ${post ? 'on' : ''}" data-p="1">📣 POST IT</button><button class="k ${post ? '' : 'on'}" data-p="0">🤫 KEEP IT QUIET</button></div>
        <div class="n"><small>${known ? 'The photos of you two are already everywhere. ' : ''}${post ? (k ? 'Whoever you keep will know about ' + esc(g.first) + '. Some can live with that. Most can\'t.' : 'Everybody finds out tonight.') : k ? 'They won\'t know about her, and she won\'t know about them. For now.' : 'Just the two of you know.'}</small></div></div>
        <button class="btn big gold" data-ok="1">THAT'S MY DECISION</button></div>`;
    };
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; A.Snd.play('tap'); if (b.dataset.c) delete keep[b.dataset.c]; else if (b.dataset.k) keep[b.dataset.k] = 1; else if (b.dataset.p) post = b.dataset.p === '1'; else if (b.dataset.ok) { const o = L.decide(st, { post, keep }); A.save(); el.remove(); A.refreshHub(); A.twSync && A.twSync(); if (o.cut.length || o.left.length || o.kept.length) outcome(o, post); return; } draw(); });
    draw();
  }
  function outcome(o, post) {
    const and = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0], t = [o.cut.length ? 'You ended it with ' + and(o.cut) + '.' : '', o.left.length ? and(o.left) + (o.left.length > 1 ? ' saw' : ' saw') + ' the post and walked away. Nobody wants to be a secret.' : '', o.kept.length ? and(o.kept) + (post ? (o.kept.length > 1 ? ' know, and they\'re' : ' knows, and she\'s') + ' still here. Careful.' : ' still think' + (o.kept.length > 1 ? '' : 's') + ' you\'re single. Careful.') : ''].filter(Boolean);
    A.modal({ title: post ? '📣 IT\'S OFFICIAL' : '🤫 JUST BETWEEN YOU', html: (t.length ? t : ['The whole internet knows.']).map(x => `<p class="lv-p">${esc(x)}</p>`).join(''), buttons: [{ label: 'OK', value: 1, cls: 'gold' }] }).then(() => { if (P && !P.busy) render(); });
  }

  // ------------------------------------------------------------------ FINDR (always open)
  const SHOTS = [0, 1, 2];
  function cardF(x, under) {
    const c = x.c, i = P.pi[c.id] || 0;
    return `<div class="fd-card ${under ? 'under' : ''}" data-id="${c.id}"><div class="fd-pic"><img src="${pic(c, { n: SHOTS[i] })}" alt=""><div class="fd-ph">${SHOTS.map((s, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
        <div class="fd-tags lo"><i>${esc(x.word.toUpperCase())}</i>${x.likes ? '<i class="lk">★ LIKES YOU</i>' : ''}${x.met ? '<i class="met">YOU MET HER</i>' : ''}</div><div class="fd-stamp like">LIKE</div><div class="fd-stamp nope">NOPE</div>
        <div class="nm"><b>${esc(c.name)}, ${c.age}</b>${c.fame >= 25 ? '<span class="ver" style="display:inline-block">✓</span>' : ''}<span>${esc(c.job)} · ${esc(c.from)}</span></div></div>
      <div class="fd-info"><div class="fd-bio" style="max-height:5.2em">${esc(c.bio)}</div><div class="fd-m2"><div>FAME<b>${c.fame}/100</b></div><div>FOLLOWERS<b>${big(c.fol)}</b></div><div>NET WORTH<b>${usd(c.worth)}</b></div></div></div></div>`;
  }
  function findr() {
    const st = S(), L = Lv(), dk = L.deck(st, 2), M = dk.main;
    const full = dk.active >= dk.cap, body = !dk.left || !dk.cards.length ? `<div class="fd-body"><div class="fd-empty"><b>${dk.left ? 'NOBODY NEW' : 'OUT OF SWIPES'}</b>${dk.left ? 'You\'ve seen everyone for now. Come back another day.' : 'More profiles on your next off day.'}<br><br><small style="font:8px/1.6 var(--hd);color:var(--dim)">YOUR PULL: ${dk.power}/100<br>MORE FANS, MORE MATCHES</small></div></div>`
      : `<div class="fd-body">${dk.cards[1] ? cardF(dk.cards[1], true) : ''}${cardF(dk.cards[0], false)}</div><div class="fd-btns"><button class="no" data-lv="l:">✕</button><button class="sup" data-lv="s:" style="${dk.sup ? '' : 'opacity:.35'}">★</button><button class="yes" data-lv="r:">♥</button></div>`;
    setHTML(`<div class="lv-h"><span class="fd-logo">findr</span><span class="fd-sw">${dk.left}/${dk.max} SWIPES<br>${dk.gold ? '<span style="color:#ffd23f">★ GOLD</span>' : `${dk.active}/${dk.cap} CHATS`}</span>${dk.gold ? '' : '<button class="fd-gold" data-lv="gold:">GOLD $25K</button>'}</div>${X_}${tabs()}
      ${full ? '<div class="fd-warn">Eight women is the limit, even for you. Cut somebody off to match again.</div>' : M ? `<div class="fd-warn">👀 You're with ${esc(M.first)}. ${M.public ? 'Everyone on here knows it.' : 'Nobody on here knows it.'} Her friends are on here too.</div>` : ''}${body}`);
    const top = P.el.querySelector('.fd-card:not(.under)'); if (top) drag(top);
  }
  function drag(card) {
    let x0 = 0, y0 = 0, dx = 0, on = false; const like = card.querySelector('.like'), nope = card.querySelector('.nope');
    card.addEventListener('pointerdown', e => { if (!P || P.busy) return; on = true; x0 = e.clientX; y0 = e.clientY; dx = 0; try { card.setPointerCapture(e.pointerId); } catch (err) { /* a test pointer */ } card.style.transition = 'none'; });
    card.addEventListener('pointermove', e => { if (!on) return; dx = e.clientX - x0; const dy = (e.clientY - y0) * 0.3; card.style.transform = `translate(${dx}px,${dy}px) rotate(${dx / 18}deg)`; like.style.opacity = clamp(dx / 90, 0, 1); nope.style.opacity = clamp(-dx / 90, 0, 1); });
    const up = e => {
      if (!on) return; on = false; if (Math.abs(dx) > 90) return fling(dx > 0 ? 'r' : 'l'); card.style.transition = 'transform .15s'; card.style.transform = ''; like.style.opacity = 0; nope.style.opacity = 0;
      if (Math.abs(dx) < 8 && e.type === 'pointerup') { const r = card.getBoundingClientRect(), id = card.dataset.id, i = P.pi[id] || 0, j = clamp(i + (e.clientX > r.left + r.width * 0.4 ? 1 : -1), 0, SHOTS.length - 1); if (i !== j) { P.pi[id] = j; const c = Lv().byId(S(), id); card.querySelector('.fd-pic img').src = pic(c, { n: SHOTS[j] }); card.querySelectorAll('.fd-ph i').forEach((q, k) => q.classList.toggle('on', k === j)); A.Snd.play('tap'); } }
    };
    card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
  }
  function fling(dir) {
    if (!P || P.busy) return; const st = S(), L = Lv(), me = P, card = P.el.querySelector('.fd-card:not(.under)'); if (!card) return; const id = card.dataset.id;
    if (dir === 's' && !L.deck(st, 1).sup) { A.toast('One super like a day.', 'bad'); return; }
    const r = L.swipe(st, id, dir); if (r.err) { A.toast(r.err, 'bad'); card.style.transition = 'transform .15s'; card.style.transform = ''; return; }
    P.busy = true; const out = dir === 'l' ? -1 : 1; card.style.transition = 'transform .28s ease-in'; card.style.transform = `translate(${out * 520}px,${dir === 's' ? -200 : 40}px) rotate(${out * 28}deg)`; const s2 = card.querySelector(dir === 'l' ? '.nope' : '.like'); if (s2) s2.style.opacity = 1; A.Snd.play(dir === 'l' ? 'tap' : 'coin'); A.save();
    setTimeout(() => { if (P !== me) return; P.busy = false; if (r.match) return match(r); if (dir !== 'l' && Math.random() < 0.35) A.toast('No match (yet). She might not be checking the app.', ''); findr(); }, 300);
  }
  function match(r) {
    const st = S(), pl = st.player; A.Snd.play('perfect'); A.flash('#ff5aa8'); const m = document.createElement('div'); m.className = 'fd-match';
    m.innerHTML = `<h2>IT'S A<br>MATCH!</h2><div class="two"><img src="${A.portraitURL(pl.look, A.myKitN(pl.number))}" alt=""><img src="${pic(r.c, { n: 0 })}" alt=""></div><p><b style="font:8px var(--hd);color:#ff8ac8;display:block;margin-bottom:6px">${esc(r.c.first.toUpperCase())} TEXTED FIRST</b>${esc(r.line)}</p>
      <button class="btn big coral" style="max-width:280px" data-go="1">💬 TEXT HER BACK</button><button class="btn" style="max-width:280px;width:100%" data-go="0">KEEP SWIPING</button>`;
    P.el.appendChild(m); m.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; e.stopPropagation(); A.Snd.play('tap'); if (b.dataset.go === '1') thread(r.c.id); else findr(); });
  }
  function gold() { const st = S(), r = Lv().buyGold(st); if (r.err) { A.toast(r.err, 'bad'); return; } A.Snd.play('coin'); A.toast('Findr Gold: 40 swipes a day, and you see who already likes you.', 'good'); A.save(); A.renderTop && A.renderTop(); findr(); }

  HR.LoveUI = { init: (a, x) => { A = a; X = x; }, open, close, actHTML, cardHTML, face, pic, runDate, decision, _p: () => P };
})();
