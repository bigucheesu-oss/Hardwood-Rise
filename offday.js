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
  const herPic = c => curl('pt:' + c.id + JSON.stringify(c.lk), () => LG().portrait(c.lk));
  const venuePic = (v, c) => curl('ph:' + v + ':' + (c ? c.id : ''), () => c ? Lv().photo(S(), { v, c: c.id }) : LG().venue(v, 1));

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
.od-rel{display:grid;grid-template-columns:64px 1fr;gap:12px;align-items:center}
.od-rel img{width:64px;height:80px;image-rendering:pixelated;border:2px solid #ff5aa8}
.od-rel .nm{font:12px/1.3 var(--hd);color:#ffc4e0}
.od-rel .lb{font:600 14px/1.2 var(--bd);color:var(--dim)}
.heart{height:10px;background:var(--deep);border:2px solid var(--line);margin:6px 0 4px;position:relative}
.heart i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#ff5aa8,#ff8ac8)}
.od-rel .btns{grid-column:1/-1;display:flex;gap:8px}
.od-rel .btns .btn{flex:1;font-size:9px;min-height:44px}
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
.od-chat{display:flex;flex-direction:column;gap:8px;margin-bottom:14px}
.od-chat p{max-width:80%;padding:9px 12px;font:600 16px/1.25 var(--bd);border-radius:14px}
.od-chat p.her{align-self:flex-start;background:#3a2a50;border-bottom-left-radius:2px}
.od-chat p.me{align-self:flex-end;background:#2a6ab0;border-bottom-right-radius:2px}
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
      <div class="sec">ACTIVITIES<small class="r dim">☀ DAY · ☾ NIGHT</small></div>
      <div class="od-acts">${actsHTML(st)}</div>
      ${relHTML(st)}
      <button class="btn big od-sleep" data-act="od" data-arg="sleep"><span>🌙 GO TO SLEEP</span><small>+ENERGY · TOMORROW IS GAME DAY</small></button>`;
  }
  function actsHTML(st) {
    const D = Dy(), L = Lv(), rel = L ? L.rel(st) : null, P = st.player;
    const W = { day: '☀', night: '☾', free: '' };
    let love;
    if (rel) {
      const why = !D.canUse(st, 'night') ? 'Your evening is booked' : P.energy < 6 ? 'Too tired' : null;
      love = `<button class="od-act love ${why ? 'off' : ''}" data-act="od" data-arg="date" data-why="${esc(why || '')}"><i>💘</i><span><b>Take ${esc(rel.first)} on a date?</b><small>${esc(rel.label)} · ${esc(rel.heart)}</small></span><em>☾ −6⚡${why ? `<u>${esc(why)}</u>` : ''}</em></button>`;
    } else love = `<button class="od-act love" data-act="od" data-arg="findr"><i>💘</i><span><b>Love</b><small>Open Findr, the celebrity dating app</small></span><em>FREE</em></button>`;
    return love + D.actView(st).map(a => {
      const cost = [a.when !== 'free' ? W[a.when] : '', a.en > 0 ? '−' + a.en + '⚡' : a.en < 0 ? '+' + (-a.en) + '⚡' : '', a.cost ? usd(a.cost) : ''].filter(Boolean).join(' ') || 'FREE';
      return `<button class="od-act ${a.why ? 'off' : ''}" data-act="od" data-arg="a:${a.id}" data-why="${esc(a.why || '')}"><i>${a.ico}</i><span><b>${esc(a.name)}</b><small>${esc(a.sub)}</small></span><em>${esc(cost)}${a.why ? `<u>${esc(a.why)}</u>` : ''}</em></button>`;
    }).join('');
  }
  function relHTML(st) {
    const L = Lv(), r = L ? L.rel(st) : null; if (!r) return '';
    return `<div class="card od-rel"><img src="${herPic(r.c)}" alt="">
      <div><div class="nm">${esc(r.name)}</div><div class="lb">${esc(r.label)} · ${esc(r.job)}${r.public ? ' · public' : ''}</div>
        <div class="heart"><i style="width:${r.chem}%"></i></div><div class="lb">${esc(r.heart)} · ${r.dates} date${r.dates === 1 ? '' : 's'} · ${r.days} days${r.kids.length ? ' · 👶 ' + r.kids.map(k => esc(k.n)).join(', ') : ''}${r.preg ? ' · 🤰' : ''}</div></div>
      <div class="btns"><button class="btn ${r.textedToday ? 'off' : 'teal'}" data-act="od" data-arg="text">💬 TEXT ${esc(r.first.toUpperCase())}</button><button class="btn" data-act="od" data-arg="findr">FINDR</button><button class="btn danger" data-act="od" data-arg="brk">${r.married ? 'DIVORCE' : 'BREAK UP'}</button></div></div>`;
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
    if (a === 'findr') return openFindr();
    if (a === 'date') return startDate();
    if (a === 'text') return doText();
    if (a === 'brk') return doBreak();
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
    const st = S(), D = Dy(), g = D.gamesToday(st).filter(x => x.idx === idx)[0], L = Lv(), rel = L ? L.rel(st) : null;
    if (!g || g.done) return;
    if (!D.canUse(st, 'night')) { A.toast('Your evening is already booked.', 'bad'); return; }
    if (st.player.energy < 4) { A.toast('Too tired. Get some sleep.', 'bad'); return; }
    const btns = [{ label: 'NO', value: null }, { label: 'YES, GO', value: 'solo', cls: 'gold' }];
    if (rel) btns.push({ label: 'BRING ' + rel.first.toUpperCase(), value: 'her', cls: 'coral' });
    A.modal({ title: 'ATTEND THIS GAME?', html: `<div class="m-body">${esc(g.away.city + ' ' + g.away.name)} at ${esc(g.home.city + ' ' + g.home.name)}, ${esc(g.tip)}. Courtside seats, your own clothes, every camera in the building on you.${rel ? `<br><br>Bring ${esc(rel.first)}? It counts as a date${rel.public ? '' : ', and everyone will know'}.` : ''}</div>`, buttons: btns })
      .then(v => { if (!v) return; A.attend(idx, v === 'her'); });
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
      const extra = [r.love ? `<p style="color:#ff8ac8;margin-bottom:8px">💔 ${esc(r.love.t)}</p>` : '', r.scandal ? `<p style="color:var(--coral);margin-bottom:8px">⚠️ ${esc(r.scandal)}</p>` : ''].join('');
      A.modal({ title: '☀ GAME DAY', html: `<div class="m-body">You slept like a baby. <b style="color:var(--teal)">+${r.energy} energy</b>.</div>${extra}${res ? `<div class="sec">LAST NIGHT AROUND THE LEAGUE</div><div class="od-res">${res}</div>` : ''}`, buttons: [{ label: 'LET\'S GO', value: 1, cls: 'gold' }] })
        .then(() => A.goHub('today'));
    };
    if (L.day + L.night > 0) A.modal({ title: 'GO TO SLEEP?', body: `You still have ${L.day ? L.day + ' ☀' : ''}${L.day && L.night ? ' and ' : ''}${L.night ? '☾' : ''} left today. Unused time turns into extra energy for tomorrow.`, buttons: [{ label: 'NOT YET', value: false }, { label: 'SLEEP', value: true, cls: 'gold' }] }).then(ok => { if (ok) go(); });
    else go();
  }

  // ------------------------------------------------------------------ texting her
  function doText() {
    const st = S(), r = Lv().text(st);
    if (!r) return; if (r.err) { A.toast(r.err, 'bad'); return; }
    A.Snd.play('coin'); A.save(); A.refreshHub();
    A.modal({ title: '💬 ' + r.name.toUpperCase(), html: `<div class="od-chat">${r.msgs.map(m => `<p class="${m[0]}">${esc(m[1])}</p>`).join('')}</div>${chipsHTML([{ k: 'chem', v: r.d, t: '+' + r.d + ' ❤' }])}`, buttons: [{ label: '❤', value: 1, cls: 'gold' }] });
  }
  function doBreak() {
    const st = S(), r = Lv().rel(st); if (!r) return;
    A.modal({ title: r.married ? 'DIVORCE?' : 'BREAK UP?', cls: 'danger', body: r.married ? `You and ${r.first} split for good. The lawyers take their share, and the internet takes the rest.` : `End it with ${r.first}? ${r.public ? 'Everyone will know by morning.' : ''} Findr opens back up.`, buttons: [{ label: 'NO', value: false, cls: 'teal' }, { label: 'END IT', value: true, cls: 'danger' }] })
      .then(ok => { if (!ok) return; Lv().breakUp(st, 'you'); A.Snd.play('bad'); done(); A.toast('It\'s over with ' + r.first + '.', ''); });
  }

  // ------------------------------------------------------------------ FINDR
  let FD = null;
  function openFindr() {
    css();
    const st = S(), L = Lv(); if (!L) return;
    FD = { el: overlay('fd', ''), busy: false };
    renderFindr();
  }
  function closeFindr() { if (FD) { FD.el.remove(); FD = null; } A.save(); A.refreshHub(); }
  function meter(lab, k, col, txt) { return `<div class="fd-m"><span>${lab}</span><span class="b"><i style="width:${Math.round(clamp(k, 0.03, 1) * 100)}%;background:${col}"></i></span><em>${esc(txt)}</em></div>`; }
  function cardHTML(x, under) {
    const c = x.c, wk = clamp((Math.log10(Math.max(c.worth, 1e5)) - 5.3) / 4.2, 0, 1);
    return `<div class="fd-card ${under ? 'under' : ''}" data-id="${c.id}">
      <div class="fd-pic"><img src="${herPic(c)}" alt="">
        <div class="fd-tags"><i>${esc(x.word.toUpperCase())}</i>${x.likes ? '<i class="lk">★ LIKES YOU</i>' : ''}${x.met ? '<i class="met">YOU MET HER</i>' : ''}</div>
        <div class="fd-stamp like">LIKE</div><div class="fd-stamp nope">NOPE</div>
        <div class="nm"><b>${esc(c.name)}</b>${c.fame >= 25 ? '<span class="ver" style="display:inline-block">✓</span>' : ''}<span>${c.age} · ${esc(c.job)} · ${esc(c.from)}${c.stage ? ` · real name ${esc(c.real)}` : ''}</span></div></div>
      <div class="fd-info"><div class="fd-bio">${esc(c.bio)}</div>
        ${meter('FAME', c.fame / 100, 'linear-gradient(90deg,#ff5aa8,#ffd23f)', c.fame + '/100')}
        ${meter('MONEY', wk, 'linear-gradient(90deg,#2ec4b6,#9affb0)', usd(c.worth))}
        ${meter('FOLLOWS', clamp((Math.log10(c.fol) - 4) / 4, 0, 1), '#3aa0ff', big(c.fol))}</div></div>`;
  }
  function renderFindr() {
    if (!FD) return;
    const st = S(), L = Lv(), dk = L.deck(st, 2), P = st.player;
    const head = `<div class="fd-h"><span class="fd-logo">findr</span><small>CELEBRITIES ONLY · VERIFIED</small>
      <span class="fd-sw">${dk.locked ? 'TAKEN' : `${dk.left}/${dk.max} SWIPES`}<br>${dk.gold ? '<span style="color:#ffd23f">★ GOLD</span>' : ''}</span>${dk.gold || dk.locked ? '' : '<button class="fd-gold" data-fd="gold">GOLD $25K</button>'}</div>
      <button class="btn ibtn x" data-fd="close">✕</button>`;
    let body;
    if (dk.locked) {
      const r = dk.locked;
      body = `<div class="fd-body"><div class="fd-empty"><img src="${herPic(r.c)}" style="width:144px;height:180px;image-rendering:pixelated;border:3px solid #ff5aa8" alt=""><b>YOU'RE TAKEN</b>You're ${r.married ? 'married to' : r.engaged ? 'engaged to' : r.gf ? 'with' : 'talking to'} ${esc(r.name)}. Findr is closed.<br>${r.married || r.gf ? '' : 'Take her out. If it doesn\'t work out, the app opens back up.'}</div></div>`;
    } else if (!dk.cards.length || !dk.left) {
      body = `<div class="fd-body"><div class="fd-empty"><b>${dk.left ? 'NOBODY NEW' : 'OUT OF SWIPES'}</b>${dk.left ? 'You\'ve seen everyone for now. Come back another day.' : 'More profiles on your next off day.'}<br><br><small style="font:8px var(--hd);color:var(--dim)">YOUR PULL: ${dk.power}/100 · MORE FANS, MORE MATCHES</small></div></div>`;
    } else {
      body = `<div class="fd-body">${dk.cards[1] ? cardHTML(dk.cards[1], true) : ''}${cardHTML(dk.cards[0], false)}</div>
        <div class="fd-btns"><button class="no" data-fd="l">✕</button><button class="sup ${dk.sup ? '' : 'off'}" data-fd="s" style="${dk.sup ? '' : 'opacity:.35'}">★</button><button class="yes" data-fd="r">♥</button></div>`;
    }
    FD.el.innerHTML = head + body;
    FD.el.onclick = e => {
      const b = e.target.closest('[data-fd]'); if (!b || FD.busy) return;
      const k = b.dataset.fd; A.Snd.play('tap');
      if (k === 'close') return closeFindr();
      if (k === 'gold') { const r = L.buyGold(st); if (r.err) { A.toast(r.err, 'bad'); return; } A.Snd.play('coin'); A.toast('Findr Gold: 40 swipes a day, and you see who already likes you.', 'good'); A.save(); A.renderTop(); renderFindr(); return; }
      if (k === 'l' || k === 'r' || k === 's') fling(k);
    };
    const top = FD.el.querySelector('.fd-card:not(.under)'); if (top) dragCard(top);
  }
  function dragCard(card) {
    let x0 = 0, y0 = 0, dx = 0, on = false;
    const like = card.querySelector('.like'), nope = card.querySelector('.nope');
    card.addEventListener('pointerdown', e => { if (FD.busy) return; on = true; x0 = e.clientX; y0 = e.clientY; dx = 0; card.setPointerCapture(e.pointerId); card.style.transition = 'none'; });
    card.addEventListener('pointermove', e => { if (!on) return; dx = e.clientX - x0; const dy = (e.clientY - y0) * 0.3; card.style.transform = `translate(${dx}px,${dy}px) rotate(${dx / 18}deg)`; like.style.opacity = clamp(dx / 90, 0, 1); nope.style.opacity = clamp(-dx / 90, 0, 1); });
    const end = () => { if (!on) return; on = false; if (Math.abs(dx) > 90) fling(dx > 0 ? 'r' : 'l', true); else { card.style.transition = 'transform .15s'; card.style.transform = ''; like.style.opacity = 0; nope.style.opacity = 0; } };
    card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
  }
  function fling(dir, dragged) {
    if (!FD || FD.busy) return;
    const st = S(), L = Lv(), card = FD.el.querySelector('.fd-card:not(.under)'); if (!card) return;
    const id = card.dataset.id;
    if (dir === 's' && !L.deck(st, 1).sup) { A.toast('One super like a day.', 'bad'); return; }
    const r = L.swipe(st, id, dir);
    if (r.err) { A.toast(r.err, 'bad'); return; }
    FD.busy = true;
    const out = dir === 'l' ? -1 : 1;
    card.style.transition = 'transform .28s ease-in'; card.style.transform = `translate(${out * 520}px,${dir === 's' ? -200 : 40}px) rotate(${out * 28}deg)`;
    const st2 = card.querySelector(dir === 'l' ? '.nope' : '.like'); if (st2) st2.style.opacity = 1;
    A.Snd.play(dir === 'l' ? 'tap' : 'coin');
    setTimeout(() => {
      FD.busy = false;
      if (r.match) return matchScreen(r);
      if (dir !== 'l' && Math.random() < 0.35) A.toast('No match (yet). She might not be checking the app.', '');
      renderFindr();
    }, 300);
    A.save();
  }
  function matchScreen(r) {
    const st = S(), P = st.player;
    A.Snd.play('perfect'); A.flash('#ff5aa8');
    const m = document.createElement('div'); m.className = 'fd-match';
    m.innerHTML = `<h2>IT'S A<br>MATCH!</h2><div class="two"><img src="${A.portraitURL(P.look, A.myKitN(P.number))}" alt=""><img src="${herPic(r.c)}" alt=""></div>
      <p><b style="font:8px var(--hd);color:#ff8ac8;display:block;margin-bottom:6px">${esc(r.c.name.toUpperCase())}</b>${esc(r.line)}</p>
      <div style="font:8px/1.5 var(--hd);color:var(--dim);max-width:280px">Findr is closed while you see where this goes. Ask her out tonight: <span style="color:#ffc4e0">TAKE ${esc(r.c.first.toUpperCase())} ON A DATE?</span> is in your activities.</div>
      <button class="btn big coral" style="max-width:280px">💘 LET'S GO</button>`;
    FD.el.appendChild(m);
    m.querySelector('button').addEventListener('click', () => { A.Snd.play('tap'); closeFindr(); });
  }

  // ------------------------------------------------------------------ the date
  function startDate() {
    const st = S(), L = Lv(), r = L.rel(st); if (!r) return;
    if (!Dy().canUse(st, 'night')) { A.toast('Your evening is booked.', 'bad'); return; }
    if (st.player.energy < 6) { A.toast('Too tired. Get some sleep.', 'bad'); return; }
    let sc = L.planDate(st);
    if (sc && sc.ask === 'propose') {
      return A.modal({ title: '💍 IS THIS THE DATE?', html: `<div class="m-body">The ring has been in your sock drawer for a week. Is this the date you want to propose to ${esc(sc.name)}?</div>
        <div class="pick-grid" style="grid-template-columns:1fr">${sc.rings.map(x => `<button class="btn pick ${x.ok ? '' : 'off'}" ${x.ok ? `data-pick="${x.i}"` : ''}>💍<span>${esc(x.n)}</span><b>${usd(x.p)}</b></button>`).join('')}</div>`,
        buttons: [{ label: 'NOT TONIGHT', value: '-1' }] })
        .then(v => { if (v == null) return; sc = L.planDate(st, { propose: +v }); if (sc) runDate(sc); });
    }
    if (sc) runDate(sc);
  }
  function runDate(sc) {
    const st = S(), L = Lv(), r = L.rel(st), c = r.c, nm = { her: c.first.toUpperCase(), me: 'YOU' };
    A.music && A.music('menu');
    // v47 (Shine): the date through your eyes (datepov.js); the old still picture if it can't be drawn
    const el = overlay('dt', `<div class="dt-pic pov" id="dt-pic"><div class="ttl">💘 ${esc(sc.title)}${sc.cost ? ' · ' + usd(sc.cost) : ''}</div></div>
      <div class="dt-chem pov">❤<div class="heart"><i id="dt-h" style="width:${r.chem}%"></i></div><span id="dt-c">${r.chem}</span></div><div class="dt-box" id="dt-box"></div>`);
    const box = el.querySelector('#dt-box'), picks = [], picEl = el.querySelector('#dt-pic');
    let pov = null;
    try {
      const myL = HR.Designer && HR.Designer.street ? HR.Designer.street(st.player.look) : Object.assign({}, st.player.look, { casual: true });
      pov = HR.DatePOV ? HR.DatePOV.mount(picEl, { v: sc.v, k: sc.k, her: { look: LG().bodyLook(c.lk, c.h), lk: c.lk, name: c.first }, me: { look: myL } }) : null;
    } catch (e) { console.warn('date pov', e); pov = null; }
    if (!pov) { picEl.classList.remove('pov'); picEl.insertAdjacentHTML('afterbegin', `<img src="${venuePic(sc.v, c)}" alt="">`); }
    const closeDt = () => { if (pov) pov.stop(); el.remove(); };
    let steps = sc.steps.slice(), si = 0, chemShown = r.chem;
    const say = (lines, then) => {
      let i = 0;
      const one = () => {
        if (i >= lines.length) return then();
        const l = lines[i++], who = l[0];
        if (pov) { try { pov.line(l); } catch (e) { console.warn(e); } }
        const txt = who === 'do' ? '*' + String(l[1]).replace(/^./, ch => ch.toLowerCase()).replace(/\.$/, '') + '*' : l[1];
        box.innerHTML = `<div class="dt-line ${who}">${who !== 'nar' && who !== 'do' ? `<small>${who === 'her' ? nm.her : nm.me}</small>` : ''}${esc(txt)}<span class="more">TAP ▸</span></div>`;
        box.firstChild.addEventListener('click', () => { A.Snd.play('tap'); one(); });
      };
      one();
    };
    const choose = () => {
      if (si >= steps.length) return say(sc.outro || [], finish);
      const s = steps[si];
      say(s.lines || [], () => {
        box.innerHTML = `<div class="dt-ch">${s.ch.map((o, i) => `<button class="btn" data-i="${i}">${esc(o.t)}${o.ring ? ` · ${usd(o.ring)}` : ''}</button>`).join('')}</div>`;
        box.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => {
          const i = +b.dataset.i, o = s.ch[i]; picks.push(i); A.Snd.play('tap');
          chemShown = clamp(chemShown + o.d + (o.d2 || 0), 0, 100);
          el.querySelector('#dt-h').style.width = chemShown + '%'; el.querySelector('#dt-c').textContent = Math.round(chemShown);
          if (o.d + (o.d2 || 0) >= 9) A.Snd.play('coin'); else if (o.d + (o.d2 || 0) < 0) A.Snd.play('bad');
          if (pov) { try { pov.react(o.d + (o.d2 || 0), o.tag); } catch (e) {} }
          if (sc.k === 'kids' && si === 0 && o.set && o.set.askedKids && sc.steps2) steps.splice(1, 0, { lines: [], ch: sc.steps2 });
          si++;
          say(o.res || [], choose);
        }));
      });
    };
    const finish = () => {
      const res = L.endDate(st, picks);
      A.save();
      if (!res) { closeDt(); A.refreshHub(); return; }
      const ev = res.ev || [], big2 = ev.indexOf('engaged') >= 0 ? '💍 YOU\'RE ENGAGED!' : ev.indexOf('married') >= 0 ? '💒 JUST MARRIED' : ev.indexOf('baby') >= 0 ? '👶 IT\'S A BABY!' : ev.indexOf('preg') >= 0 ? '🤰 A BABY IS COMING' : ev.indexOf('declined') >= 0 ? '💔 NOT YET' : res.text ? res.text.toUpperCase() : (res.d >= 8 ? 'GREAT NIGHT' : res.d >= 0 ? 'GOOD NIGHT' : 'ROUGH NIGHT');
      if (ev.indexOf('engaged') >= 0 || ev.indexOf('married') >= 0 || ev.indexOf('baby') >= 0 || (res.rel && res.rel.gf && sc.k === 'ask')) { A.Snd.play('perfect'); A.flash('#ff5aa8'); }
      box.innerHTML = `<div class="dt-res"><div class="hd">${esc(big2)}</div>${ev.indexOf('rift') >= 0 ? '<p style="font:600 15px var(--bd);color:var(--coral)">You want different things. That will come up again.</p>' : ''}${chipsHTML(res.fx)}<button class="btn big gold">GOOD NIGHT</button></div>`;
      box.querySelector('button').addEventListener('click', () => { A.Snd.play('tap'); closeDt(); A.refreshHub(); A.twSync(); });
    };
    choose();
  }

  HR.OffDay = { init: api => { A = api; css(); }, todayHTML, act, agentAuto, herPic, _runDate: sc => runDate(sc) };
})();
