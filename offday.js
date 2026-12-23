// Hardwood Rise — HR.OffDay (v46): the screens of an off day. ui.js hands over its helpers with HR.OffDay.init(api) and
// asks for the TODAY tab with todayHTML(); taps come back through act(). Everything that happens is HR.Days and HR.Love;
// this file only draws it: the SCHEDULE (tonight's games, go and sit courtside), the activities, your agent on the phone,
// the jersey-signing booth, FINDR (the celebrity dating app), the dates, and the morning after.
(function () {
  'use strict';
  const HR = window.HR = window.HR || {};
  let A = null;
  const Dy = () => HR.Days, Lv = () => HR.Love, LG = () => HR.LoveGfx;
  const S = () => A.st();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const usd = n => Dy().usd(n), big = n => Dy().bigN(n);
  const URLS = new Map();
  function curl(key, make) { if (URLS.has(key)) return URLS.get(key); let u = ''; try { const c = make(); u = c ? c.toDataURL() : ''; } catch (e) { u = ''; } URLS.set(key, u); return u; }

  // ------------------------------------------------------------------ CSS
  const CSS = `
.od-head{padding:10px 12px 12px}
.od-top{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.od-top .od-day{font:8px/1 var(--hd);color:var(--dim)}
.od-pips{margin-left:auto;display:flex;gap:4px}
.od-pips i{font-style:normal;width:22px;height:22px;display:grid;place-items:center;background:var(--deep);border:2px solid var(--line);font-size:13px}
.od-pips i.used{opacity:.28;filter:grayscale(1)}
.od-last,.od-next{font:600 15px/1.25 var(--bd);color:var(--ink);display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.od-last small,.od-next small{font:8px/1 var(--hd);color:var(--dim)}
.od-last b.w{color:var(--teal)} .od-last b.l{color:var(--coral)}
.od-next .logo{width:20px;height:20px}
.od-cal{display:flex;gap:3px;margin-top:10px;overflow:hidden}
.od-cal i{flex:1;min-width:0;font:7px/1 var(--hd);font-style:normal;text-align:center;padding:5px 0 4px;background:var(--deep);color:var(--dim);border:2px solid transparent}
.od-cal i.g{background:var(--panel2);color:var(--ink)} .od-cal i.w{color:var(--teal)} .od-cal i.l{color:var(--coral)}
.od-cal i.now{border-color:var(--gold);color:var(--gold)}
.btn.big.od-sched{flex-direction:column;gap:4px;font-size:18px;letter-spacing:2px}
.od-acts{max-height:318px;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;margin-bottom:14px;padding:2px;background:var(--deep);border:2px solid var(--line)}
.od-act{display:grid;grid-template-columns:36px 1fr auto;align-items:center;gap:10px;width:100%;text-align:left;padding:9px 10px;background:var(--panel);border:0;border-bottom:2px solid var(--deep);cursor:pointer}
.od-act:active{background:var(--panel2)}
.od-act>i{font-style:normal;font-size:24px;text-align:center}
.od-act b{display:block;font:600 16px/1.15 var(--bd);color:var(--ink)}
.od-act small{display:block;font:600 13px/1.2 var(--bd);color:var(--dim)}
.od-act em{font:8px/1.5 var(--hd);font-style:normal;color:var(--gold);text-align:right;white-space:nowrap}
.od-act u{display:block;text-decoration:none;color:var(--coral)}
.od-act.off{opacity:.5}
.od-act.love{background:linear-gradient(90deg,#4a1838,#2a1a40);box-shadow:inset 0 0 0 2px #ff5aa8}
.od-act.love b{color:#ffc4e0}
.od-ag{display:grid;grid-template-columns:56px 1fr;gap:10px;align-items:center;cursor:pointer;box-shadow:inset 0 0 0 2px var(--gold),0 4px 0 var(--deep);animation:odPulse 1.6s steps(2) infinite}
@keyframes odPulse{50%{box-shadow:inset 0 0 0 2px #fff3b0,0 4px 0 var(--deep)}}
.od-ag img.ag-face,.od-agm img.ag-face{width:56px;height:56px;image-rendering:pixelated;background:var(--deep)}
.od-ag b{display:block;font:10px/1.4 var(--hd);color:var(--gold)} .od-ag span{font:600 15px/1.2 var(--bd)}
.od-ag .od-neg{display:block;font:8px/1.6 var(--hd);font-style:normal;color:var(--dim);margin-top:2px}
.od-noag{display:grid;grid-template-columns:40px 1fr;gap:10px;align-items:center;opacity:.85}
.od-noag i{font-size:30px;font-style:normal;text-align:center} .od-noag b{display:block;font:9px/1.5 var(--hd);color:var(--dim)} .od-noag span{font:500 13px/1.3 var(--bd);color:var(--dim)}
.heart{height:10px;background:var(--deep);border:2px solid var(--line);margin:6px 0 4px;position:relative}
.heart i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#ff5aa8,#ff8ac8)}
.btn.big.od-sleep{background:#2a2a5a;flex-direction:column;gap:4px}
.od-story{text-align:center}
.od-story .ic{font-size:44px;line-height:1;margin:2px 0 10px}
.od-story p{font:600 17px/1.35 var(--bd);margin-bottom:12px}
.od-chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-bottom:12px}
.od-chips i{font:8px/1 var(--hd);font-style:normal;padding:6px 7px 5px;background:var(--deep);border:2px solid var(--line);color:var(--ink)}
.od-chips i.cash{color:var(--gold)} .od-chips i.fans,.od-chips i.xp,.od-chips i.lv{color:var(--teal)} .od-chips i.haters{color:var(--coral)} .od-chips i.chem{color:#ff8ac8} .od-chips i.neg{color:var(--coral)}
.od-sc{display:flex;flex-direction:column;gap:8px}
.od-g{display:grid;grid-template-columns:60px 1fr auto;gap:8px;align-items:center;padding:10px;background:var(--panel2);border:2px solid var(--deep);cursor:pointer;width:100%;text-align:left}
.od-g .tip{font:8px/1.4 var(--hd);color:var(--gold)}
.od-g .mu{display:flex;align-items:center;gap:6px;font:600 16px/1 var(--bd)}
.od-g .mu .logo{width:26px;height:26px}
.od-g .mu small{font:8px var(--hd);color:var(--dim)}
.od-g .st{font:8px/1.4 var(--hd);color:var(--dim);text-align:right}
.od-g.done{opacity:.7;cursor:default} .od-g.mine{box-shadow:inset 0 0 0 2px var(--gold)}
.od-g .od-bar{grid-column:2/4;height:4px;background:var(--deep);position:relative}
.od-g .od-bar i{position:absolute;left:0;top:0;bottom:0}
/* full-screen layers */
.od-ov{position:absolute;inset:0;z-index:85;display:flex;flex-direction:column;background:var(--night);animation:fade .15s steps(3)}
.od-ov .x{position:absolute;top:calc(var(--sat) + 8px);right:8px;z-index:5}
/* Findr */
.fd{background:linear-gradient(180deg,#2a0f2a,#14122b 40%)}
.fd-h{display:flex;align-items:center;gap:8px;padding:calc(var(--sat) + 10px) 60px 8px 12px}
.fd-logo{font:italic 800 30px/1 "Barlow Condensed",Arial;letter-spacing:1px;background:linear-gradient(90deg,#ff5aa8,#ffb05a);-webkit-background-clip:text;background-clip:text;color:transparent}
.fd-logo+small{font:7px/1.4 var(--hd);color:#ffc4e0;max-width:110px}
.fd-sw{margin-left:auto;font:8px/1.4 var(--hd);color:var(--dim);text-align:right}
.fd-body{flex:1;min-height:0;position:relative;margin:0 12px}
.fd-card{position:absolute;inset:0;background:#1a1830;border:2px solid var(--deep);box-shadow:inset 0 0 0 2px #ff5aa8,0 6px 0 var(--deep);overflow:hidden;touch-action:none;display:flex;flex-direction:column;will-change:transform}
.fd-card.under{transform:scale(.95) translateY(10px);filter:brightness(.6);box-shadow:inset 0 0 0 2px var(--line)}
.fd-pic{position:relative;flex:1 1 auto;min-height:0;background:#000;overflow:hidden}
.fd-pic img{width:100%;height:100%;object-fit:cover;object-position:50% 20%;image-rendering:pixelated;display:block}
.fd-pic .nm{position:absolute;left:0;right:0;bottom:0;padding:30px 12px 8px;background:linear-gradient(transparent,rgba(10,8,24,.92))}
.fd-pic .nm b{font:italic 800 30px/1 "Barlow Condensed",Arial;color:#fff;text-shadow:2px 2px 0 #000}
.fd-pic .nm span{font:600 16px/1.2 var(--bd);color:#ffe0f0;display:block}
.fd-pic .ver{display:inline-block;width:18px;height:18px;border-radius:50%;background:#3aa0ff;color:#fff;font:700 12px/18px Arial;text-align:center;margin-left:6px;vertical-align:4px}
.fd-tags{position:absolute;left:8px;top:8px;display:flex;flex-direction:column;gap:5px;align-items:flex-start}
.fd-tags i{font:8px/1 var(--hd);font-style:normal;padding:6px 7px 5px;background:rgba(10,8,24,.85);border:2px solid var(--line);color:var(--ink)}
.fd-tags i.lk{background:var(--gold);color:var(--night);border-color:var(--deep)} .fd-tags i.met{background:#ff5aa8;color:#fff;border-color:var(--deep)}
.fd-info{flex:none;padding:10px 12px 12px}
.fd-bio{font:600 15px/1.3 var(--bd);color:var(--ink);margin-bottom:8px;max-height:3.9em;overflow:hidden}
.fd-m{display:grid;grid-template-columns:58px 1fr auto;gap:6px;align-items:center;margin-top:5px;font:7px/1 var(--hd);color:var(--dim)}
.fd-m .b{height:10px;background:var(--deep);border:2px solid var(--line);position:relative}
.fd-m .b i{position:absolute;left:0;top:0;bottom:0}
.fd-m em{font-style:normal;color:var(--ink);font-size:8px}
.fd-stamp{position:absolute;top:22px;font:italic 800 40px/1 "Barlow Condensed",Arial;padding:2px 10px;border:4px solid;opacity:0;transform:rotate(-14deg);z-index:3}
.fd-stamp.like{left:16px;color:#5aff9a;border-color:#5aff9a} .fd-stamp.nope{right:16px;color:#ff5a6a;border-color:#ff5a6a;transform:rotate(14deg)}
.fd-btns{display:flex;justify-content:center;gap:18px;padding:12px 0 calc(var(--sab) + 14px)}
.fd-btns button{width:64px;height:64px;border-radius:50%;border:2px solid var(--deep);font-size:28px;cursor:pointer;box-shadow:0 4px 0 var(--deep);background:#2a2650}
.fd-btns button:active{transform:translateY(4px);box-shadow:none}
.fd-btns .no{color:#ff5a6a} .fd-btns .yes{color:#5aff9a} .fd-btns .sup{color:#3ad8ff;width:52px;height:52px;align-self:center;font-size:22px}
.fd-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:12px;padding:20px;font:600 17px/1.35 var(--bd);color:var(--dim)}
.fd-empty b{font:12px/1.4 var(--hd);color:#ffc4e0}
.fd-gold{font:8px/1 var(--hd);padding:7px 8px;background:linear-gradient(90deg,#c8a040,#ffe08a);color:#14122b;border:2px solid var(--deep);cursor:pointer}
.fd-match{position:absolute;inset:0;z-index:9;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(circle at 50% 40%,rgba(255,90,168,.55),rgba(20,18,43,.96) 70%);animation:fade .2s steps(4);padding:20px;text-align:center}
.fd-match h2{margin:0;font:italic 800 52px/0.95 "Barlow Condensed",Arial;color:#fff;text-shadow:3px 3px 0 #ff5aa8,6px 6px 0 #14122b}
.fd-match .two{display:flex;gap:10px}
.fd-match .two img{width:96px;height:120px;border:3px solid #fff;image-rendering:pixelated;transform:rotate(-5deg);background:#000}
.fd-match .two img+img{transform:rotate(5deg)}
.fd-match p{font:600 18px/1.3 var(--bd);color:#fff;background:#2a2650;border:2px solid var(--deep);padding:10px 14px;border-radius:14px 14px 14px 2px;max-width:280px}
/* the date */
.dt{background:#07061a}
.dt-pic{position:relative;flex:none;width:100%;aspect-ratio:16/10;background:#000;overflow:hidden}
.dt-pic img{width:100%;height:100%;image-rendering:pixelated;display:block}
.dt-pic .ttl{position:absolute;left:8px;top:calc(var(--sat) + 8px);font:8px/1.4 var(--hd);color:#fff;background:rgba(10,8,24,.8);padding:6px 8px;border:2px solid #ff5aa8;max-width:70%}
.dt-chem{position:absolute;left:8px;bottom:8px;right:8px;display:flex;align-items:center;gap:8px;font:8px var(--hd);color:#ffc4e0}
.dt-chem .heart{flex:1;margin:0}
.dt-pic.pov{aspect-ratio:4/3;max-height:52vh;display:flex;justify-content:center;background:#07061a}
.dt-pic.pov canvas.dpov{height:100%;max-width:100%;aspect-ratio:4/3;image-rendering:pixelated;display:block}
.dt-chem.pov{position:static;flex:none;padding:8px 12px 0}
.dt-line.do{font-style:italic;color:#ffc4e0;box-shadow:inset 0 0 0 2px #7a3a6a}
.dt-box{flex:1;min-height:0;display:flex;flex-direction:column;padding:12px 12px calc(var(--sab) + 12px);gap:10px;overflow-y:auto}
.dt-line{font:600 18px/1.35 var(--bd);color:var(--ink);padding:12px 12px 22px;background:var(--panel);border:2px solid var(--deep);box-shadow:inset 0 0 0 2px var(--line);min-height:84px;cursor:pointer;position:relative}
.dt-line.her{box-shadow:inset 0 0 0 2px #ff5aa8} .dt-line.me{box-shadow:inset 0 0 0 2px var(--teal)}
.dt-line.nar{font-style:italic;color:#d8d4f0}
.dt-line small{display:block;font:8px/1 var(--hd);margin-bottom:8px;color:#ff8ac8;font-style:normal}
.dt-line.me small{color:var(--teal)}
.dt-line .more{position:absolute;right:10px;bottom:8px;font:8px var(--hd);color:var(--dim);animation:odPulse 1s steps(2) infinite}
.dt-ch{display:flex;flex-direction:column;gap:8px}
.dt-ch .btn{justify-content:flex-start;text-align:left;font:600 16px/1.2 var(--bd);text-transform:none;min-height:52px;padding:8px 12px}
.dt-res{text-align:center;display:flex;flex-direction:column;gap:10px}
.dt-res .hd{font:14px/1.4 var(--hd);color:#ffc4e0}
/* the signing booth */
.sg{background:radial-gradient(circle at 50% 30%,#3a3060,#14122b 70%)}
.sg-h{display:flex;justify-content:space-between;align-items:center;padding:calc(var(--sat) + 12px) 14px 6px;font:10px var(--hd);color:var(--gold)}
.sg-h b{font:20px var(--hd);color:#fff}
.sg-fans{display:flex;gap:6px;justify-content:center;align-items:flex-end;height:92px;padding:0 10px;overflow:hidden}
.sg-fans img{height:80px;image-rendering:pixelated}
.sg-fans img:first-child{height:92px}
.sg-pat{height:8px;margin:4px 40px 8px;background:var(--deep);border:2px solid var(--line);position:relative}
.sg-pat i{position:absolute;left:0;top:0;bottom:0;background:var(--teal)}
.sg-pad{flex:1;min-height:0;margin:0 14px calc(var(--sab) + 14px);position:relative;touch-action:none;background:#20203a;border:2px solid var(--deep);box-shadow:inset 0 0 0 2px var(--gold)}
.sg-pad canvas{position:absolute;inset:0;width:100%;height:100%}
.sg-tip{position:absolute;left:0;right:0;bottom:10px;text-align:center;font:8px var(--hd);color:var(--dim);pointer-events:none}
.sg-go{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(10,8,24,.85);z-index:4;text-align:center;padding:20px}
.sg-go b{font:16px/1.4 var(--hd);color:var(--gold)} .sg-go p{font:600 17px/1.35 var(--bd)}
/* courtside intro */
.cs-in{position:absolute;left:0;right:0;top:calc(var(--sat) + 18px);z-index:60;text-align:center;pointer-events:none;animation:fade .4s steps(4)}
.cs-in small{display:block;font:10px/1 var(--hd);color:var(--gold);letter-spacing:3px;margin-bottom:8px}
.cs-in b{display:block;font:italic 800 40px/0.95 "Barlow Condensed",Arial;color:#fff;text-shadow:3px 3px 0 #000}
.cs-in span{display:block;font:600 16px/1.3 var(--bd);color:#e8e4ff;margin-top:6px;text-shadow:2px 2px 0 #000}
.cs-skip{position:absolute;right:10px;bottom:calc(var(--sab) + 14px);z-index:61}
.od-agm{display:grid;grid-template-columns:56px 1fr;gap:10px;align-items:center;margin-bottom:10px}
.od-agm b{display:block;font:8px/1.4 var(--hd);color:var(--dim)} .od-agm span{font:600 15px/1.2 var(--bd);color:var(--gold)}
.od-res{display:flex;flex-direction:column;gap:4px;margin:8px 0 12px}
.od-res div{display:flex;align-items:center;gap:6px;font:600 15px/1.2 var(--bd);padding:6px 8px;background:var(--deep)}
.od-res .logo{width:20px;height:20px} .od-res b{margin-left:auto;font:10px var(--hd);color:var(--gold)}
`;
  function css() { if (document.getElementById('od-css')) return; const s = document.createElement('style'); s.id = 'od-css'; s.textContent = CSS; document.head.appendChild(s); }

  // ------------------------------------------------------------------ helpers
  function chipsHTML(fx) { return (fx || []).length ? `<div class="od-chips">${fx.map(c => `<i class="${esc(c.k)} ${c.v < 0 && c.k !== 'haters' && c.k !== 'cash' ? 'neg' : ''} ${c.k === 'cash' && c.v < 0 ? 'neg' : ''}">${esc(c.t)}</i>`).join('')}</div>` : ''; }
  function story(title, ico, text, fx, btn) {
    return A.modal({ title, html: `<div class="od-story"><div class="ic">${ico || ''}</div><p>${esc(text)}</p>${chipsHTML(fx)}</div>`, buttons: [{ label: btn || 'NICE', value: 1, cls: 'gold' }] });
  }
  function done() { A.save(); A.refreshHub(); }
  function pips(st) {
    const L = Dy().slotsLeft(st), out = [];
    for (let i = 0; i < 2; i++) out.push(`<i class="${i < 2 - L.day ? 'used' : ''}">☀</i>`);
    out.push(`<i class="${L.night ? '' : 'used'}">☾</i>`);
    return `<span class="od-pips" title="Time left today">${out.join('')}</span>`;
  }
  function overlay(cls, html) {
    const el = document.createElement('div'); el.className = 'od-ov ' + cls; el.innerHTML = html; A.app().appendChild(el); return el;
  }

  // ------------------------------------------------------------------ the TODAY tab on an off day
  function todayHTML() {
    css();
    const st = S(), D = Dy(), DD = D.ensure(st), ng = A.sim('nextGame', st), my = A.myTeam(), P = st.player;
    const last = DD.last, opp = ng ? A.teamById(ng.opp && ng.opp.id ? ng.opp.id : ng.opp) || ng.opp : null;
    const lastHTML = last ? `<div class="od-last"><small>LAST NIGHT</small><b class="${last.us > last.them ? 'w' : 'l'}">${last.us > last.them ? 'W' : 'L'} ${last.us}-${last.them}</b> vs ${esc((A.teamById(last.opp) || {}).abbr || '')}${last.sat ? ' · you rested' : last.pts != null ? ` · you had ${last.pts} pts` : ''}</div>` : '';
    const nextHTML = ng && opp ? `<div class="od-next"><small>TOMORROW</small>${A.logo(opp)}<b>${ng.home ? 'vs' : '@'} ${esc(opp.abbr)}</b> · ${esc(ng.label || '')}</div>` : '';
    const cal = D.calendar(st, 7), calHTML = cal && cal.days && cal.days.length ? `<div class="od-cal">${cal.days.map((d, i) => {
      const a = d.opp ? d.opp.abbr : '?', r = d.res;
      const g = `<i class="g ${r ? (r.win ? 'w' : 'l') : ''} ${d.next && !cal.off ? 'now' : ''}">${d.home ? '' : '@'}${esc(a)}</i>`;
      const off = i < cal.days.length - 1 ? `<i class="${d.played && cal.days[i + 1] && cal.days[i + 1].next && cal.off ? 'now' : ''}">OFF</i>` : '';
      return g + off;
    }).join('')}</div>` : '';
    const games = D.gamesToday(st), left = games.filter(g => !g.done).length;
    const ag = D.agentView(st);
    const noAg = !ag && !D.agentOf(st);
    const agHTML = ag ? `<div class="card od-ag" data-act="od" data-arg="agent">${A.agentFace(ag.who || {}) || '<i style="font-size:40px;font-style:normal">📞</i>'}<div><b>📞 ${esc(ag.who ? ag.who.name : 'YOUR AGENT')} IS CALLING</b><span>${esc(ag.title)}</span>${ag.who && ag.who.n ? `<em class="od-neg">NEGOTIATION ${ag.who.n}/10</em>` : ''}</div></div>`
      : noAg ? `<div class="card od-noag"><i>📵</i><div><b>NO AGENT, NO OFFERS</b><span>Brand deals, appearances and expos come through an agent. Hire one in the Office. A better negotiator calls more often with bigger offers.</span></div></div>` : '';
    return `<div class="card od-head">
        <div class="od-top"><span class="tag gold">OFF DAY</span><span class="od-day">DAY ${DD.day}</span>${pips(st)}</div>
        ${lastHTML}${nextHTML}${calHTML}
      </div>
      <button class="btn big coral od-sched" data-act="od" data-arg="sched"><span>SCHEDULE</span><small>${games.length ? `${games.length} GAME${games.length === 1 ? '' : 'S'} TONIGHT${left ? ' · GO WATCH ONE' : ''}` : 'NO OTHER GAMES TONIGHT'}</small></button>
      ${agHTML}
      ${HR.LoveUI ? HR.LoveUI.cardHTML(st) : ''}
      <div class="sec">ACTIVITIES<small class="r dim">☀ DAY · ☾ NIGHT</small></div>
      <div class="od-acts">${actsHTML(st)}</div>
      <button class="btn big od-sleep" data-act="od" data-arg="sleep"><span>🌙 GO TO SLEEP</span><small>+ENERGY · TOMORROW IS GAME DAY</small></button>`;
  }
  function actsHTML(st) {
    const D = Dy();
    const W = { day: '☀', night: '☾', free: '' };
    const love = HR.LoveUI ? HR.LoveUI.actHTML(st) : '';
    return love + D.actView(st).map(a => {
      const cost = [a.when !== 'free' ? W[a.when] : '', a.en > 0 ? '−' + a.en + '⚡' : a.en < 0 ? '+' + (-a.en) + '⚡' : '', a.cost ? usd(a.cost) : ''].filter(Boolean).join(' ') || 'FREE';
      return `<button class="od-act ${a.why ? 'off' : ''}" data-act="od" data-arg="a:${a.id}" data-why="${esc(a.why || '')}"><i>${a.ico}</i><span><b>${esc(a.name)}</b><small>${esc(a.sub)}</small></span><em>${esc(cost)}${a.why ? `<u>${esc(a.why)}</u>` : ''}</em></button>`;
    }).join('');
  }
  // ------------------------------------------------------------------ taps
  function act(a, el) {
    const st = S(), D = Dy();
    if (!st || !D.isOff(st)) { A.refreshHub(); return; }
    const why = el && el.dataset ? el.dataset.why : '';
    if (why) { A.Snd.play('bad'); A.toast(why, 'bad'); return; }
    A.Snd.play('tap');
    if (a === 'sched') return openSchedule();
    if (a === 'agent') return openAgent();
    if (a === 'sleep') return doSleep();
    if (a === 'love') return HR.LoveUI.open(Lv().list(st).length || Lv().exes(st).length ? 'chats' : 'findr');   // v72 loveui.js: chats, the date book, Findr
    if (a.indexOf('chat:') === 0) return HR.LoveUI.open('chats', a.slice(5));
    if (a.indexOf('a:') === 0) return doAct(a.slice(2));
  }
  function doAct(id) {
    const st = S(), D = Dy();
    if (id === 'shop') { A.goTab('city'); return; }
    const AS = window.HR && HR.ActScene;
    if (AS && AS.has(id) && id !== 'mates') {   // v47: every activity is its own little scene
      if (id === 'train' && !D.canUse(st, 'day')) { A.toast('No daytime left today.', 'bad'); return; }
      const pre = D.actView(st).filter(a => a.id === id)[0];
      if (pre && pre.why) { A.Snd.play('bad'); A.toast(pre.why, 'bad'); return; }
      AS.play({ st, A, chipsHTML, esc }, id);
      return;
    }
    if (id === 'train') {
      if (!D.canUse(st, 'day')) { A.toast('No daytime left today.', 'bad'); return; }
      A.train(() => { D.useSlot(st, 'day'); D.ensure(st).used.train = 1; A.save(); A.refreshHub(); });
      return;
    }
    if (id === 'mates') return openHang();
    const r = D.doAct(st, id);
    if (!r.ok) { A.Snd.play('bad'); A.toast(r.why || 'Not now', 'bad'); return; }
    A.Snd.play(r.fx.some(c => c.k === 'haters') ? 'bad' : 'coin');
    A.save(); A.refreshHub();
    story(r.title.toUpperCase(), r.ico, r.text, r.fx);
  }
  function openHang() {
    const st = S(), D = Dy(), H = D.HANGS, ms = D.mates(st, 8);
    if (!ms.length) { A.toast('Nobody is around.', 'bad'); return; }
    A.modal({ title: 'HANG OUT', cls: 'picker', buttons: [{ label: 'CANCEL', value: null }],
      html: `<div class="m-body">What are you doing today?</div><div class="pick-grid">${Object.keys(H).map(k => `<button class="btn pick" data-pick="${k}"><span style="font-size:22px">${H[k].ico}</span><span>${esc(H[k].name)}</span></button>`).join('')}</div>` })
      .then(kind => {
        if (!kind) return;
        A.modal({ title: 'WITH WHO?', cls: 'picker', buttons: [{ label: 'CANCEL', value: null }],
          html: `<div class="m-body">Hanging out builds chemistry. It shows up on the court.</div><div class="pick-grid">${ms.map(m => `<button class="btn pick" data-pick="${esc(m.id)}"><img src="${A.portraitURL(m.look, A.myKitN(m.number))}" style="width:32px;height:32px;image-rendering:pixelated" alt=""><span>${esc(m.first)}<small style="display:block;font:7px var(--hd);color:var(--dim)">${esc(D.chemWord(m.chem))}</small></span><b>${m.chem}</b></button>`).join('')}</div>` })
          .then(pid => {
            if (!pid) return;
            if (window.HR && HR.ActScene && HR.ActScene.has('mates')) { HR.ActScene.play({ st, A, chipsHTML, esc }, 'mates', { pid, kind }); return; }
            const r = D.doAct(st, 'mates', { pid, kind });
            if (!r.ok) { A.Snd.play('bad'); A.toast(r.why || 'Not now', 'bad'); return; }
            A.Snd.play('coin'); A.save(); A.refreshHub();
            const fx = r.fx.slice(); if (r.extra) fx.unshift({ k: 'chem', v: 1, t: 'Chemistry ' + r.extra.chem + ' · ' + r.extra.word });
            story(r.title.toUpperCase(), r.ico, r.text, fx);
          });
      });
  }

  // ------------------------------------------------------------------ the schedule
  function openSchedule() {
    const st = S(), D = Dy(), gs = D.gamesToday(st), R = A.records();
    const rec = t => { const r = R && R[t.id]; return r ? `${r.w}-${r.l}` : ''; };
    const row = g => {
      const st2 = g.done ? (g.res ? `FINAL<br><b style="color:#fff">${g.res.away}-${g.res.home}</b>` : 'FINAL') + (g.watched ? '<br>YOU WATCHED' : '') : 'TAP TO<br>ATTEND';
      return `<button class="od-g ${g.done ? 'done' : ''} ${g.watched ? 'mine' : ''}" ${g.done ? '' : `data-pick="${g.idx}"`}>
        <span class="tip">${esc(g.tip)}</span>
        <span class="mu">${A.logo(g.away)}<span>${esc(g.away.abbr)}<small> ${rec(g.away)}</small></span><small>@</small>${A.logo(g.home)}<span>${esc(g.home.abbr)}<small> ${rec(g.home)}</small></span></span>
        <span class="st">${st2}</span>
        <span class="od-bar"><i style="width:${Math.round((1 - g.odds) * 100)}%;background:${g.away.primary}"></i><i style="left:${Math.round((1 - g.odds) * 100)}%;right:0;width:auto;background:${g.home.primary}"></i></span></button>`;
    };
    const ng = A.sim('nextGame', st);
    A.modal({ title: 'TONIGHT\'S GAMES', cls: 'picker', buttons: [{ label: 'CLOSE', value: null }],
      html: `<div class="m-body" style="font-size:15px">${gs.length ? 'Pick a game to go sit courtside. It takes your evening ☾.' : 'Nobody else plays tonight.'}${ng ? ` Your next game is tomorrow.` : ''}</div><div class="od-sc">${gs.map(row).join('')}</div>` })
      .then(idx => { if (idx == null) return; attendAsk(+idx); });
  }
  function attendAsk(idx) {
    const st = S(), D = Dy(), g = D.gamesToday(st).filter(x => x.idx === idx)[0], L = Lv(), girls = L ? L.list(st).filter(v => !v.dated && !v.away && v.dates) : [];
    if (!g || g.done) return;
    if (!D.canUse(st, 'night')) { A.toast('Your evening is already booked.', 'bad'); return; }
    if (st.player.energy < 4) { A.toast('Too tired. Get some sleep.', 'bad'); return; }
    const mine = girls.filter(v => v.gf)[0], tonight = L ? L.plans(st).filter(p => p.today && p.w === 'night') : [];
    A.modal({ title: 'ATTEND THIS GAME?', cls: 'picker', html: `<div class="m-body">${esc(g.away.city + ' ' + g.away.name)} at ${esc(g.home.city + ' ' + g.home.name)}, ${esc(g.tip)}. Courtside seats, your own clothes, every camera in the building on you.${tonight.length ? `<br><br><b style="color:var(--coral)">You have a date with ${esc(tonight[0].c.first)} tonight.</b>` : ''}${girls.length ? `<br><br>Bring somebody? It counts as a date, and everyone will see it${mine && girls.length > 1 ? ', ' + esc(mine.first) + ' too' : ''}.` : ''}</div>
      ${girls.length ? `<div class="pick-grid">${girls.map(v => `<button class="btn pick" data-pick="${v.id}"><img src="${HR.LoveUI.face(v.c)}" style="width:36px;height:36px;border-radius:50%;image-rendering:pixelated" alt=""><span>${esc(v.first)}<small style="display:block;font:600 12px var(--bd);color:var(--dim)">${esc(v.label)}</small></span></button>`).join('')}</div>` : ''}`,
      buttons: [{ label: 'NO', value: null }, { label: 'GO ALONE', value: 'solo', cls: 'gold' }] })
      .then(v => { if (!v) return; A.attend(idx, v === 'solo' ? false : v); });
  }

  // ------------------------------------------------------------------ your agent calls
  function agentAuto() {
    const st = S(), D = Dy(); if (!st || !D || !D.isOff(st)) return;
    const q = D.agentView(st); if (!q || q.shown) return;
    q.shown = 1; A.save();
    setTimeout(() => { if (D.agentView(S()) === q && !document.querySelector('.modal-bg,.od-ov')) openAgent(); }, 900);
  }
  function openAgent() {
    const st = S(), D = Dy(), q = D.agentView(st); if (!q) return;
    const who = q.who, W = { day: '☀ Takes part of your day', night: '☾ Takes your evening', free: 'Takes no time' };
    A.Snd.play('coin');
    A.modal({ title: '📞 YOUR AGENT', cls: 'od-agentm',
      html: `<div class="od-agm">${who ? A.agentFace(who) : '<i style="font-size:44px;font-style:normal">📞</i>'}<div><b>${esc(who ? who.name : 'Your agent')}</b><span>${esc(q.title)}</span></div></div>
        <div class="m-body">${esc(q.text)}</div><div class="od-chips">${(q.chips || []).map(c => `<i>${esc(c)}</i>`).join('')}<i>${esc(W[q.when] || '')}</i>${q.en ? `<i>−${q.en}⚡</i>` : ''}</div>`,
      buttons: [{ label: 'DECLINE', value: 'no' }, { label: 'ACCEPT', value: 'yes', cls: 'gold' }] })
      .then(v => {
        if (!v) return;
        if (v === 'yes' && q.mini === 'sign') {
          if (!D.canUse(st, q.when)) { A.toast('No daytime left today.', 'bad'); return; }
          if (st.player.energy < q.en) { A.toast('Too tired for this one.', 'bad'); return; }
          return signing(q, res => finishAgent(true, res));
        }
        finishAgent(v === 'yes');
      });
  }
  function finishAgent(yes, res) {
    const st = S(), r = Dy().agentAnswer(st, yes, res);
    if (!r) return;
    if (r.err) { A.Snd.play('bad'); A.toast(r.err, 'bad'); return; }
    A.Snd.play(yes ? 'coin' : 'tap'); done();
    story(yes ? 'DONE' : 'PASSED', yes ? '🤝' : '📵', r.text, r.fx, 'OK');
  }

  // ------------------------------------------------------------------ the signing booth (mini-game)
  // Scribble your signature across the jersey to sign it. Each fan waits a few seconds; 25 seconds at the table.
  function signing(q, cb) {
    const st = S(), SP = HR.Sprites, T = A.myTeam(), kit = { primary: T ? T.primary : '#c00', secondary: T ? T.secondary : '#fff', number: st.player.number };
    const el = overlay('sg', `<div class="sg-h"><span>${esc(q.dname || 'SIGNING')}</span><span>SIGNED <b id="sg-n">0</b></span><span>⏱ <b id="sg-t">25</b></span></div>
      <div class="sg-fans" id="sg-fans"></div><div class="sg-pat"><i id="sg-pat"></i></div>
      <div class="sg-pad" id="sg-pad"><canvas></canvas><div class="sg-tip">SCRIBBLE ACROSS THE JERSEY TO SIGN IT</div>
        <div class="sg-go"><b>THE BOOTH</b><p>Fans are lined up out the door.<br>Scribble your signature on each jersey.<br>${usd(q.per)} a jersey. Don't keep them waiting.</p><button class="btn big gold" id="sg-start">START</button></div></div>`);
    const pad = el.querySelector('#sg-pad'), cv = pad.querySelector('canvas'), g = cv.getContext('2d');
    let n = 0, miss = 0, ink = 0, path = [], fanT = 0, PAT = 5.5, left = 25, run = false, raf = 0, last = 0, seed = 1;
    const fans = [];
    const fanImg = s => { try { const c = SP.figure ? SP.figure('fan', s) : null; return c ? c.toDataURL() : ''; } catch (e) { return ''; } };
    function drawFans() { el.querySelector('#sg-fans').innerHTML = fans.slice(0, 5).map(s => `<img src="${fanImg(s)}" alt="">`).join(''); }
    for (let i = 0; i < 6; i++) fans.push(seed++ * 37);
    drawFans();
    function size() { const r = pad.getBoundingClientRect(); cv.width = Math.round(r.width); cv.height = Math.round(r.height); drawJersey(); }
    function drawJersey() {
      const w = cv.width, h = cv.height, s = Math.min(w / 220, h / 240), cx = w / 2, cy = h / 2;
      g.clearRect(0, 0, w, h); g.save(); g.translate(cx, cy); g.scale(s, s);
      g.fillStyle = kit.primary; g.beginPath(); g.moveTo(-60, -100); g.lineTo(-30, -110); g.quadraticCurveTo(0, -80, 30, -110); g.lineTo(60, -100); g.lineTo(100, -60); g.lineTo(80, -30); g.lineTo(65, -40); g.lineTo(65, 110); g.lineTo(-65, 110); g.lineTo(-65, -40); g.lineTo(-80, -30); g.lineTo(-100, -60); g.closePath(); g.fill();
      g.strokeStyle = kit.secondary; g.lineWidth = 6; g.stroke();
      g.fillStyle = kit.secondary; g.font = '800 92px "Barlow Condensed", Arial'; g.textAlign = 'center'; g.fillText(String(kit.number), 0, 50);
      g.restore();
      g.strokeStyle = '#111'; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); path.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
    }
    function next(signed) {
      if (signed) { n++; A.Snd.play('coin'); A.flash('#ffd23f'); } else { miss++; A.Snd.play('bad'); }
      el.querySelector('#sg-n').textContent = n; fans.shift(); fans.push(seed++ * 37); drawFans(); ink = 0; path = []; fanT = 0; PAT = Math.max(3.2, 5.5 - n * 0.12); drawJersey();
    }
    let down = false, lp = null, needUp = false;
    pad.addEventListener('pointerdown', e => { if (!run) return; down = true; needUp = false; pad.setPointerCapture(e.pointerId); const r = cv.getBoundingClientRect(); lp = [e.clientX - r.left, e.clientY - r.top]; path.push(lp); });
    pad.addEventListener('pointermove', e => {
      if (!down || !run || needUp) return; const r = cv.getBoundingClientRect(), p = [e.clientX - r.left, e.clientY - r.top];
      ink += Math.hypot(p[0] - lp[0], p[1] - lp[1]); lp = p; path.push(p); drawJersey();
      if (ink > Math.min(cv.width, cv.height) * 1.5) { needUp = true; next(true); }
    });
    const up = () => { down = false; }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    function tick(ts) {
      if (!run) return; raf = requestAnimationFrame(tick);
      const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
      left -= dt; fanT += dt;
      el.querySelector('#sg-t').textContent = Math.max(0, Math.ceil(left));
      el.querySelector('#sg-pat').style.width = Math.max(0, 100 - fanT / PAT * 100) + '%';
      if (fanT >= PAT) next(false);
      if (left <= 0) finish();
    }
    function finish() {
      run = false; cancelAnimationFrame(raf);
      const go = document.createElement('div'); go.className = 'sg-go';
      go.innerHTML = `<b>${n} JERSEYS SIGNED</b><p>${n >= 15 ? 'The line wrapped around the building. You got to everybody you could.' : n >= 8 ? 'Solid day at the booth.' : 'Slow hands today.'}${miss ? `<br>${miss} fan${miss === 1 ? '' : 's'} gave up and left.` : ''}</p><button class="btn big gold">DONE</button>`;
      pad.appendChild(go); go.querySelector('button').addEventListener('click', () => { A.Snd.play('tap'); el.remove(); cb({ n, miss }); });
    }
    el.querySelector('#sg-start').addEventListener('click', e => { e.stopPropagation(); A.Snd.play('whistle'); el.querySelector('.sg-go').remove(); run = true; last = 0; raf = requestAnimationFrame(tick); });
    requestAnimationFrame(size);
  }

  // ------------------------------------------------------------------ going to sleep
  function doSleep() {
    const st = S(), D = Dy(), L = D.slotsLeft(st), go = () => {
      const r = D.sleep(st), nm = { };
      A.Snd.play('coin'); A.save();
      const res = (r.results || []).map(x => { const a = A.teamById(x.a), b = A.teamById(x.b); if (!a || !b) return ''; return `<div>${A.logo(a)}${esc(a.abbr)} ${x.sa}<span class="dim">–</span>${x.sb} ${esc(b.abbr)}${A.logo(b)}</div>`; }).join('');
      const extra = [r.love ? (r.love.list || [r.love]).map(x => `<p style="color:#ff8ac8;margin-bottom:8px">${x.k === 'stood' || x.k === 'bday' ? '😞' : '💔'} ${esc(x.t)}</p>`).join('') : '', r.scandal ? `<p style="color:var(--coral);margin-bottom:8px">⚠️ ${esc(r.scandal)}</p>` : ''].join('');
      A.modal({ title: '☀ GAME DAY', html: `<div class="m-body">You slept like a baby. <b style="color:var(--teal)">+${r.energy} energy</b>.</div>${extra}${res ? `<div class="sec">LAST NIGHT AROUND THE LEAGUE</div><div class="od-res">${res}</div>` : ''}`, buttons: [{ label: 'LET\'S GO', value: 1, cls: 'gold' }] })
        .then(() => A.goHub('today'));
    };
    if (L.day + L.night > 0) A.modal({ title: 'GO TO SLEEP?', body: `You still have ${L.day ? L.day + ' ☀' : ''}${L.day && L.night ? ' and ' : ''}${L.night ? '☾' : ''} left today. Unused time turns into extra energy for tomorrow.`, buttons: [{ label: 'NOT YET', value: false }, { label: 'SLEEP', value: true, cls: 'gold' }] }).then(ok => { if (ok) go(); });
    else go();
  }

  HR.OffDay = { init: api => { A = api; css(); if (HR.LoveUI) HR.LoveUI.init(api, { overlay, chipsHTML }); }, todayHTML, act, agentAuto };
})();
