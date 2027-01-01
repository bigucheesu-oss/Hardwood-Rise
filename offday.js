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
.od-wd{font:700 24px/1 var(--bd);color:var(--ink)} .od-top .tag{margin-left:auto}
.od-last,.od-next{font:600 15px/1.25 var(--bd);color:var(--ink);display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.od-last small,.od-next small{font:14px/1 var(--bd);color:var(--dim)}
.od-last b.w{color:var(--teal)} .od-last b.l{color:var(--coral)}
.od-next .logo{width:20px;height:20px}
.od-week{display:grid;grid-template-columns:repeat(9,1fr);gap:3px;margin-top:10px}
.od-week div{min-width:0;display:flex;flex-direction:column;align-items:center;gap:4px;padding:5px 0;background:var(--deep);border:2px solid transparent;overflow:hidden}
.od-week .g{background:var(--panel2)} .od-week .now{border-color:var(--gold)} .od-week .pl{background:#4a1f45}
.od-week small{font:11px/1 var(--bd);color:var(--dim)} .od-week .now small{color:var(--gold)} .od-week b{font-size:16px;line-height:20px;height:20px;white-space:nowrap;color:var(--dim)} .od-week b .logo{width:20px;height:20px;display:block} .od-week u{text-decoration:none;font:11px/1 var(--bd);color:var(--dim)} .od-week .g u{color:var(--ink)}
.od-pl{margin-top:8px} .od-pl p{margin:3px 0 0;font:600 15px/1.3 var(--bd);color:var(--dim)} .od-pl b{color:var(--ink)}
.od-gd{padding:10px 12px 12px}
.btn.big.od-sched{flex-direction:column;gap:4px;font-size:18px;letter-spacing:2px}
.od-two{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px}
.btn.od-w{flex-direction:column;gap:5px;min-height:118px;padding:12px 6px;font-size:14px;letter-spacing:1px}
.btn.od-w i{font-style:normal;font-size:34px;line-height:1}
.btn.od-w small{font:600 14px/1.15 var(--bd);letter-spacing:0;text-transform:none;opacity:.9}
.btn.od-w.gym{background:#3a4a8a;color:#fff} .btn.od-w.prac{background:var(--coral);color:#fff}
.od-note{font:600 15px/1.35 var(--bd);color:var(--ink);background:var(--deep);border-left:4px solid var(--gold);padding:9px 11px;margin-bottom:14px}
.od-note b{font:14px/1 var(--bd);color:var(--gold);margin-right:5px} .od-note u{text-decoration:none;color:var(--gold)}
.od-wk{display:grid;grid-template-columns:40px 1fr auto;gap:10px;align-items:center} .od-wk i{font-style:normal;font-size:28px;text-align:center} .od-wk b{display:block;font:600 17px/1.2 var(--bd);color:var(--ink)} .od-wk span{font:600 14px/1.25 var(--bd);color:var(--dim)} .od-wk em{font:22px/1 var(--hd);font-style:normal;color:var(--gold)}
.od-ex{display:grid;grid-template-columns:60px 1fr auto;gap:11px;align-items:center;width:100%;text-align:left;cursor:pointer;color:var(--ink);box-shadow:inset 0 0 0 2px var(--teal),0 4px 0 var(--deep)}
.od-ex .f{position:relative;width:58px;height:58px;background:var(--deep);display:grid;place-items:center} .od-ex .f img{width:58px;height:58px;object-fit:cover;object-position:50% 20%;image-rendering:pixelated;display:block} .od-ex .f i{font-style:normal;font-size:32px}
.od-ex .f u{position:absolute;right:-7px;bottom:-7px;text-decoration:none;font-size:18px} .od-ex .f>i+u{display:none}
.od-ex b{display:block;font:600 17px/1.2 var(--bd);color:#fff} .od-ex span{display:block;font:600 14px/1.25 var(--bd);color:var(--dim);margin-top:2px}
.od-ex em{font:9px/1.4 var(--hd);font-style:normal;background:var(--teal);color:var(--night);padding:10px 9px;max-width:88px;text-align:center}
.od-ex.k-date{box-shadow:inset 0 0 0 2px #ff5aa8,0 4px 0 var(--deep)} .od-ex.k-date em{background:#ff5aa8}
.od-ex.k-studio{box-shadow:inset 0 0 0 2px #ffb347,0 4px 0 var(--deep)} .od-ex.k-studio em{background:#ffb347}
.od-ex.k-agent{box-shadow:inset 0 0 0 2px var(--gold),0 4px 0 var(--deep)} .od-ex.k-agent em{background:var(--gold)}
.od-ex.off{box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--deep)} .od-ex.off em{background:var(--deep);color:var(--coral)} .od-ex.done{opacity:.6;cursor:default}
.od-co{display:grid;grid-template-columns:60px 1fr;gap:11px;align-items:center;margin-bottom:12px} .od-co img{width:60px;height:60px;image-rendering:pixelated;background:var(--deep)} .od-co b{display:block;font:9px/1.5 var(--hd);color:var(--gold)} .od-co span{font:600 16px/1.3 var(--bd);color:var(--ink)}
.od-dr{display:grid;grid-template-columns:34px 1fr auto;gap:10px;align-items:center;width:100%;text-align:left;padding:9px 10px;margin-bottom:6px;background:var(--panel2);border:2px solid var(--deep);color:var(--ink);cursor:pointer}
.od-dr.off{opacity:.55;cursor:default} .od-dr>i img{width:34px;height:34px;object-fit:cover;object-position:50% 20%;image-rendering:pixelated;display:block}
.btn.od-own{width:100%;min-height:44px;margin-top:8px;font:600 15px/1 var(--bd);display:flex;align-items:center;justify-content:center;gap:8px}
@media (max-height:600px){.btn.od-own{min-height:36px;margin-top:4px;padding-top:0;padding-bottom:0}}
/* v170 the players who are off today too, and the texts */
.btn.od-av{box-shadow:inset 0 0 0 2px var(--teal),0 4px 0 var(--deep)} .od-av .fs{display:flex} .od-av .fs img{width:28px;height:28px;object-fit:cover;object-position:50% 20%;image-rendering:pixelated;background:var(--deep);border:2px solid var(--deep);margin-left:-9px} .od-av .fs img:first-child{margin-left:0} .od-av b.n{color:var(--gold)}
@media (max-height:600px){.od-av .fs img{width:22px;height:22px}}
.od-dr.pl em{font:600 14px/1.2 var(--bd);max-width:92px} .od-dr.pl em.go{color:var(--night);background:var(--teal);font:9px/1.4 var(--hd);padding:8px 8px;text-align:center} .od-dr.pl em.y{color:var(--teal)} .od-dr.pl em.m{color:var(--gold)} .od-dr.pl em.n{color:var(--coral)}
.od-tx{display:flex;flex-direction:column;gap:9px;padding:2px 0 6px;min-height:150px} .od-tx p{font:600 16px/1.3 var(--bd);max-width:80%;padding:9px 12px;margin:0;border:2px solid var(--deep)} .od-tx .me{align-self:flex-end;background:#2b6fd6;color:#fff;border-radius:13px 13px 3px 13px} .od-tx .him{align-self:flex-start;background:var(--panel2);color:var(--ink);border-radius:13px 13px 13px 3px;animation:odIn .01s 1.5s both} .od-tx small{align-self:flex-end;font:600 14px/1 var(--bd);color:var(--dim);animation:odIn .01s 1.5s both} .od-tx .no{align-self:center;margin-top:10px;color:var(--coral);animation-delay:2.2s}
.od-tx .dots{align-self:flex-start;position:absolute;margin-top:52px;color:var(--dim);font:600 20px/1 var(--bd);animation:odOut .01s 1.5s both} .od-tx .dots i{font-style:normal;animation:odPulse .6s steps(2) infinite} .od-tx .dots i:nth-child(2){animation-delay:.2s} .od-tx .dots i:nth-child(3){animation-delay:.4s}
.modal.od-pt .m-btns{animation:odIn .01s 1.9s both} @keyframes odPulse{50%{opacity:.25}} @keyframes odIn{from{opacity:0;pointer-events:none}to{opacity:1}} @keyframes odOut{to{opacity:0}}
.od-who{display:grid;grid-template-columns:84px 1fr;gap:12px;align-items:center} .od-who img{width:84px;height:84px;image-rendering:pixelated;background:var(--deep)} .od-who b{display:block;font:700 20px/1.1 var(--bd);color:#fff} .od-who span{display:block;font:600 15px/1.35 var(--bd);color:var(--dim)} .od-who em{font:600 15px/1.35 var(--bd);font-style:normal;color:var(--gold)}
.od-dr.top{box-shadow:inset 0 0 0 2px var(--line);padding:11px 10px;margin-bottom:8px} .od-dr>i{font-style:normal;font-size:24px;text-align:center}
.od-dr small{display:block;font:14px/1.6 var(--bd)} .od-dr small.l{color:var(--coral)} .od-dr small.y{color:var(--gold)} .od-dr small.g{color:var(--teal)}
.od-dr span b{display:block;font:700 17px/1.15 var(--bd);color:#fff} .od-dr span span{display:block;font:600 14px/1.25 var(--bd);color:var(--dim)}
.od-dr em{font:13px/1.5 var(--bd);font-style:normal;color:var(--dim);text-align:right} .od-dr em b{font:14px/1.2 var(--hd);color:var(--ink)}
.od-agm img.ag-face{width:56px;height:56px;image-rendering:pixelated;background:var(--deep)}
.heart{height:10px;background:var(--deep);border:2px solid var(--line);margin:6px 0 4px;position:relative}
.heart i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#ff5aa8,#ff8ac8)}
.od-story{text-align:center}
.od-story .ic{font-size:44px;line-height:1;margin:2px 0 10px}
.od-story p{font:600 17px/1.35 var(--bd);margin-bottom:12px}
.od-chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-bottom:12px}
.od-chips i{font:14px/1 var(--bd);font-style:normal;padding:6px 7px 5px;background:var(--deep);border:2px solid var(--line);color:var(--ink)}
.od-chips i.cash{color:var(--gold)} .od-chips i.fans,.od-chips i.xp,.od-chips i.lv{color:var(--teal)} .od-chips i.haters{color:var(--coral)} .od-chips i.chem{color:#ff8ac8} .od-chips i.neg{color:var(--coral)}
.od-sc{display:flex;flex-direction:column;gap:8px}
.od-g{display:grid;grid-template-columns:60px 1fr auto;gap:8px;align-items:center;padding:10px;background:var(--panel2);border:2px solid var(--deep);cursor:pointer;width:100%;text-align:left}
.od-g .tip{font:14px/1.4 var(--bd);color:var(--gold)}
.od-g .mu{display:flex;align-items:center;gap:6px;font:600 16px/1 var(--bd)}
.od-g .mu .logo{width:26px;height:26px}
.od-g .mu small{font:14px var(--bd);color:var(--dim)}
.od-g .st{font:14px/1.4 var(--bd);color:var(--dim);text-align:right}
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
.fd-logo+small{font:13px/1.4 var(--bd);color:#ffc4e0;max-width:110px}
.fd-sw{margin-left:auto;font:14px/1.4 var(--bd);color:var(--dim);text-align:right}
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
.fd-tags i{font:14px/1 var(--bd);font-style:normal;padding:6px 7px 5px;background:rgba(10,8,24,.85);border:2px solid var(--line);color:var(--ink)}
.fd-tags i.lk{background:var(--gold);color:var(--night);border-color:var(--deep)} .fd-tags i.met{background:#ff5aa8;color:#fff;border-color:var(--deep)}
.fd-info{flex:none;padding:10px 12px 12px}
.fd-bio{font:600 15px/1.3 var(--bd);color:var(--ink);margin-bottom:8px;max-height:3.9em;overflow:hidden}
.fd-m{display:grid;grid-template-columns:58px 1fr auto;gap:6px;align-items:center;margin-top:5px;font:13px/1 var(--bd);color:var(--dim)}
.fd-m .b{height:10px;background:var(--deep);border:2px solid var(--line);position:relative}
.fd-m .b i{position:absolute;left:0;top:0;bottom:0}
.fd-m em{font-style:normal;color:var(--ink);font-size:14px; font-family: var(--bd)}
.fd-stamp{position:absolute;top:22px;font:italic 800 40px/1 "Barlow Condensed",Arial;padding:2px 10px;border:4px solid;opacity:0;transform:rotate(-14deg);z-index:3}
.fd-stamp.like{left:16px;color:#5aff9a;border-color:#5aff9a} .fd-stamp.nope{right:16px;color:#ff5a6a;border-color:#ff5a6a;transform:rotate(14deg)}
.fd-btns{display:flex;justify-content:center;gap:18px;padding:12px 0 calc(var(--sab) + 14px)}
.fd-btns button{width:64px;height:64px;border-radius:50%;border:2px solid var(--deep);font-size:28px;cursor:pointer;box-shadow:0 4px 0 var(--deep);background:#2a2650}
.fd-btns button:active{transform:translateY(4px);box-shadow:none}
.fd-btns .no{color:#ff5a6a} .fd-btns .yes{color:#5aff9a} .fd-btns .sup{color:#3ad8ff;width:52px;height:52px;align-self:center;font-size:22px}
.fd-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:12px;padding:20px;font:600 17px/1.35 var(--bd);color:var(--dim)}
.fd-empty b{font:12px/1.4 var(--hd);color:#ffc4e0}
.fd-gold{font:14px/1 var(--bd);padding:7px 8px;background:linear-gradient(90deg,#c8a040,#ffe08a);color:#14122b;border:2px solid var(--deep);cursor:pointer}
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
.dt-pic .ttl{position:absolute;left:8px;top:calc(var(--sat) + 8px);font:14px/1.4 var(--bd);color:#fff;background:rgba(10,8,24,.8);padding:6px 8px;border:2px solid #ff5aa8;max-width:70%}
.dt-chem{position:absolute;left:8px;bottom:8px;right:8px;display:flex;align-items:center;gap:8px;font:14px var(--bd);color:#ffc4e0}
.dt-chem .heart{flex:1;margin:0}
.dt-pic.pov{aspect-ratio:4/3;max-height:52vh;display:flex;justify-content:center;background:#07061a}
.dt-pic.pov canvas.dpov{height:100%;max-width:100%;aspect-ratio:4/3;image-rendering:pixelated;display:block}
.dt-chem.pov{position:static;flex:none;padding:8px 12px 0}
.dt-line.do{font-style:italic;color:#ffc4e0;box-shadow:inset 0 0 0 2px #7a3a6a}
.dt-box{flex:1;min-height:0;display:flex;flex-direction:column;padding:12px 12px calc(var(--sab) + 12px);gap:10px;overflow-y:auto}
.dt-line{font:600 18px/1.35 var(--bd);color:var(--ink);padding:12px 12px 22px;background:var(--panel);border:2px solid var(--deep);box-shadow:inset 0 0 0 2px var(--line);min-height:84px;cursor:pointer;position:relative}
.dt-line.her{box-shadow:inset 0 0 0 2px #ff5aa8} .dt-line.me{box-shadow:inset 0 0 0 2px var(--teal)}
.dt-line.nar{font-style:italic;color:#d8d4f0}
.dt-line small{display:block;font:14px/1 var(--bd);margin-bottom:8px;color:#ff8ac8;font-style:normal}
.dt-line.me small{color:var(--teal)}
.dt-line .more{position:absolute;right:10px;bottom:8px;font:14px var(--bd);color:var(--dim);animation:odPulse 1s steps(2) infinite}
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
.sg-tip{position:absolute;left:0;right:0;bottom:10px;text-align:center;font:14px var(--bd);color:var(--dim);pointer-events:none}
.sg-go{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(10,8,24,.85);z-index:4;text-align:center;padding:20px}
.sg-go b{font:16px/1.4 var(--hd);color:var(--gold)} .sg-go p{font:600 17px/1.35 var(--bd)}
/* courtside intro */
.cs-in{position:absolute;left:0;right:0;top:calc(var(--sat) + 18px);z-index:60;text-align:center;pointer-events:none;animation:fade .4s steps(4)}
.cs-in small{display:block;font:10px/1 var(--hd);color:var(--gold);letter-spacing:3px;margin-bottom:8px}
.cs-in b{display:block;font:italic 800 40px/0.95 "Barlow Condensed",Arial;color:#fff;text-shadow:3px 3px 0 #000}
.cs-in span{display:block;font:600 16px/1.3 var(--bd);color:#e8e4ff;margin-top:6px;text-shadow:2px 2px 0 #000}
.cs-skip{position:absolute;right:10px;bottom:calc(var(--sab) + 14px);z-index:61}
.od-agm{display:grid;grid-template-columns:56px 1fr;gap:10px;align-items:center;margin-bottom:10px}
.od-agm b{display:block;font:14px/1.4 var(--bd);color:var(--dim)} .od-agm span{font:600 15px/1.2 var(--bd);color:var(--gold)}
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
  function overlay(cls, html) {
    css();
    const el = document.createElement('div'); el.className = 'od-ov ' + cls; el.innerHTML = html; A.app().appendChild(el); return el;
  }

  // ------------------------------------------------------------------ home on an off day
  // v77 (Shine: "every off day you can only train which is the gym, or practice ... and every off day there will be a extra
  // option"): your work, one invite, and bed. Your love life and the feeds are in the phone (phone.js), any time.
  function todayHTML() {
    css();
    const st = S(), D = Dy(), DD = D.ensure(st), ng = A.sim('nextGame', st), my = A.myTeam(); void my;
    const opp = ng ? A.teamById(ng.opp && ng.opp.id ? ng.opp.id : ng.opp) || ng.opp : null;
    // v147: home fits on one screen. The day is one line; the whole week and last night's game are behind it (NEXT GAME)
    return `<button class="card od-head" data-act="pg" data-arg="today:next" aria-label="The next game and your week">
        <span class="od-top"><b class="od-wd">${D.weekday(st)}</b><span class="tag gold">OFF DAY</span></span>
        ${ng && opp ? `<span class="od-next"><small>TOMORROW</small><b>${ng.home ? 'vs' : '@'} ${esc(opp.abbr)}</b>${A.logo(opp)}</span>` : ''}<u>›</u></button>
      ${workHTML(st, DD)}
      ${extraHTML(st)}${studioHTML(st)}${ownHTML(st)}${availHTML(st)}`;   // v148: bed is the big button in the bar
  }
  // v88 today and the next eight days: your games, your date nights, and what you promised
  function weekHTML() {
    css(); const st = S(), D = Dy(), w = D.week(st, 9), L = Lv(); if (!w.length) return ''; const girls = L ? L.list(st).length : 0;
    const cell = x => `<div class="${x.today ? 'now' : ''} ${x.off ? '' : 'g'} ${x.date || x.studio || x.chal ? 'pl' : ''}"><small>${x.today ? 'TODAY' : x.wd.slice(0, 3).toUpperCase()}</small><b>${x.off ? (x.date ? '💘' : '') + (x.studio ? '🎙️' : '') + (x.chal ? '⛹️' : '') || (x.dn != null && girls ? '🌙' : '·') : x.opp ? A.logo(x.opp) : '🏀'}</b><u>${x.off ? 'OFF' : x.opp ? (x.home ? '' : '@') + esc(x.opp.abbr) : 'GAME'}</u></div>`;
    const when = i => /^in/.test(i.inn) ? `${i.day}, ${i.inn}` : i.inn === 'tomorrow' ? 'Tomorrow night' : 'Tonight', pl = L ? L.plans(st) : [], sp = HR.Songs && HR.Songs.planText(st), nx = w.filter(x => x.dn != null && !x.today)[0];
    const rows = pl.map(p => `<p>💘 <b>${esc(p.c.first)}</b> ${esc(when(p))}${p.vn ? ' · ' + esc(p.vn) : ''}</p>`).concat(sp ? [`<p>🎙️ <b>Studio with Laz</b> ${esc(sp)}</p>`] : []);
    w.filter(x => x.chal).forEach(x => rows.push(`<p>⛹️ <b>1-on-1 with ${esc(x.chal.name)}</b> ${x.today ? 'Tonight' : x.d === 1 ? 'Tomorrow night' : esc(x.wd) + ', ' + D.inDays(x.d)}</p>`));   // v170
    if (!pl.length && girls && nx) rows.push(`<p>🌙 Next date night: <b>${nx.wd}</b>, ${D.inDays(nx.d)}</p>`);
    return `<div class="od-week">${w.map(cell).join('')}</div>${rows.length ? `<div class="od-pl">${rows.join('')}</div>` : ''}`;
  }
  function plan(st) { const D = Dy().ensure(st); if (!D.prac) D.prac = HR.Practice.today(st); return D.prac; }   // the three stay put all day
  function workHTML(st, DD) {
    const D = Dy(), P = st.player;
    if (!D.canUse(st, 'day')) {
      const W = DD.work || {};
      return `<div class="card od-wk"><i>✅</i><div><b>${esc(W.t || (DD.used && DD.used.train ? 'Gym session' : 'You got your work in'))}</b><span>${esc(W.s || 'That\'s it for today. Rest your legs.')}</span></div>${W.g ? `<em>${esc(W.g)}</em>` : ''}</div>`;
    }
    const tired = P.energy < 20, p0 = HR.Practice ? plan(st).picks[0] : null;
    return `<div class="od-two">
        <button class="btn od-w gym ${tired ? 'off' : ''}" data-act="od" data-arg="a:train" data-why="${tired ? 'Too tired. Get some sleep.' : ''}"><i>🏋️</i><span>GYM</span><small>Get stronger · −20⚡</small></button>
        <button class="btn od-w prac ${tired ? 'off' : ''}" data-act="od" data-arg="prac" data-why="${tired ? 'Too tired. Get some sleep.' : ''}"><i>🏀</i><span>PRACTICE</span><small>With Coach · −20⚡</small></button>
      </div>
      ${p0 && p0.why ? `<div class="od-note"><b>${esc(p0.tag)}</b> ${esc(p0.why)}. <u>${esc(p0.name)}</u> is on the board.</div>` : ''}`;
  }
  function faceOf(e) {
    try {
      if (e.laz && HR.Messages && HR.Songs.ensure(S()).met) return `<img src="${HR.Messages.crew('laz')}" alt="">`;
      if (e.c && HR.LoveUI) return `<img src="${HR.LoveUI.face(e.c)}" alt="">`;
      if (e.ag && e.ag.who) return A.agentFace(e.ag.who) || `<i>${e.ico}</i>`;
      if (e.look) return `<img src="${A.portraitURL(e.look, e.team ? A.kitFor(e.team, e.number) : A.myKitN(e.number))}" alt="">`;
    } catch (x) { /* an icon will do */ }
    return `<i>${e.ico || '⭐'}</i>`;
  }
  const GO = { chal: 'RUN IT', park: 'RUN IT', hang: 'PULL UP', watch: 'GO', date: 'GO', agent: 'ANSWER', act: 'GO', studio: 'PULL UP' };
  function extraHTML(st) {
    const e = Dy().extra(st); if (!e) return '';
    if (e.done) return `<div class="card od-ex done"><div class="f">${faceOf(e)}</div><div class="t"><b>${esc(e.title)}</b><span>Done for today.</span></div></div>`;
    const cost = [e.en > 0 ? '−' + e.en + '⚡' : '', e.cost ? usd(e.cost) : ''].filter(Boolean).join(' · ');
    return `<button class="card od-ex k-${e.k} ${e.why ? 'off' : ''}" data-act="od" data-arg="extra" data-why="${esc(e.why || '')}"><div class="f">${faceOf(e)}<u>${e.ico || ''}</u></div><div class="t"><b>${esc(e.title)}</b><span>${esc(e.sub)}${cost ? ' ' + esc(cost) : ''}</span></div><em>${e.why ? esc(e.why) : GO[e.k] || 'GO'}</em></button>`;
  }
  // v169 (Shine: "make them actual activities"): the invite is one way to spend the night. This is every other one, and you can
  // ask a teammate yourself. Same one night slot, same costs.
  const OWN = [['park', '🏀', '1-on-1 at the park', 'First to 11 on the blacktop'], ['games', '🎮', 'Video games', 'Three games, one couch'], ['bowl', '🎳', 'Bowling', 'Five frames against a teammate'], ['stream'], ['film'], ['studio', '🎙️', 'Studio with Laz', 'Make a record'], ['golf'], ['club'], ['volunteer'], ['spa'], ['coach'], ['food', '🍔', 'Late-night food run', 'You and a teammate'], ['barber', '💈', 'Barbershop', 'Fresh cut with a teammate'], ['mom']];
  function ownList(st) {
    const D = Dy(), V = {}; D.actView(st).forEach(a => { V[a.id] = a; }); const ms = D.mates(st, 8);
    return OWN.map(o => { const k = o[0], m = /^(park|games|bowl|food|barber)$/.test(k), a = m ? V.mates : V[k];
      if (k === 'studio') { const I = HR.Songs && HR.Songs.ensure(st).met ? HR.Songs.invite(st) : null; return I ? { k, ico: o[1], n: o[2], s: o[3], why: I.why || (D.canUse(st, 'night') ? '' : 'Your day is full'), cost: '' } : null; }
      if (!a || (m && !ms.length) || a.why === 'Not available') return null;
      return { k, m, ico: o[1] || a.ico, n: o[2] || a.name, s: o[3] || a.sub, why: a.why || '', cost: [a.en > 0 ? '−' + a.en + '⚡' : a.en < 0 ? '+' + -a.en + '⚡' : '', a.cost ? usd(a.cost) : ''].filter(Boolean).join(' ') }; }).filter(Boolean);
  }
  function ownHTML(st) { let pr = null; try { pr = Lv() && Lv().nightOf(st); } catch (e) { pr = null; } return Dy().canUse(st, 'night') && !(pr && pr.plan) ? '<button class="btn od-own" data-act="od" data-arg="own">🌙 PICK YOUR OWN NIGHT <b>›</b></button>' : ''; }
  async function openOwn() {
    const st = S(), L = ownList(st), row = x => `<button class="od-dr ${x.why ? 'off' : ''}" ${x.why ? 'disabled' : `data-pick="${x.k}"`}><i>${x.ico}</i><span><b>${esc(x.n)}</b><span>${esc(x.s)}</span></span><em>${esc(x.why || x.cost)}</em></button>`;
    const k = await A.modal({ title: 'TONIGHT', cls: 'picker od-pr', buttons: [{ label: 'NOT NOW', value: null }], html: L.filter(x => !x.why).concat(L.filter(x => x.why)).map(row).join('') }); if (!k) return;
    const x = L.filter(q => q.k === k)[0]; if (k === 'studio') return HR.Session.start(); if (!x.m) return doAct(k);
    const ms = Dy().mates(st, 8).sort((a, b) => b.chem - a.chem), pid = await A.modal({ title: 'WHO ARE YOU CALLING?', cls: 'picker od-pr', buttons: [{ label: 'NOT NOW', value: null }], html: ms.map(m => `<button class="od-dr" data-pick="${esc(m.id)}"><i><img src="${A.portraitURL(m.look, A.myKitN(m.number))}" alt=""></i><span><b>${esc(m.name)}</b><span>Chemistry: ${esc(Dy().chemWord ? Dy().chemWord(m.chem).toLowerCase() : m.chem)}</span></span><em>${esc(m.pos || '')}</em></button>`).join('') });
    const m = ms.filter(q => String(q.id) === String(pid))[0]; if (m) HR.ActScene.play({ st, A, chipsHTML, esc }, 'mates', { pid: m.id, kind: k });
  }
  // v170 (Shine: "below the activities it says ____ players available and its the best players who are also on their off days
  // and you can challenge them to a 1v1 at the park"). The rules are challenge.js; this is the button, the list and the texts
  const CH = () => HR.Challenge, face = x => A.portraitURL(x.p.look, A.kitFor(x.team, x.p.number));
  function availHTML(st) {
    let L = []; try { L = CH() ? CH().available(st) : []; } catch (e) { console.warn('available', e); } if (!L.length) return '';
    return `<button class="btn od-own od-av" data-act="od" data-arg="avail"><span class="fs">${L.slice(0, 3).map(x => `<img src="${face(x)}" alt="">`).join('')}</span><span><b class="n">${L.length}</b> PLAYER${L.length > 1 ? 'S' : ''} AVAILABLE</span> <b>›</b></button>`;
  }
  const fansW = n => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : big(n)) + ' fans', recW = r => r && r[0] + r[1] ? ` · You ${r[0]}-${r[1]}` : '';
  async function openAvail() {
    const st = S(), C = CH(), D = Dy(), L = C.available(st), W = D.week(st, 13), dayOf = x => { const w = W.filter(q => q.chal && q.chal.id === x.id)[0]; return w ? w.wd : 'LATER'; };
    const tag = x => x.state === 'due' || x.state === 'yes' ? ['go', x.state === 'due' ? 'TONIGHT' : 'HE SAID YES'] : x.state === 'plan' ? ['y', dayOf(x)] : x.state === 'ghost' || x.state === 'cold' ? ['n', 'Left you on read'] : x.state === 'full' ? ['', 'Busy this week'] : x.state === 'played' ? ['', 'Played today'] : x.word === 'LIKELY' ? ['y', 'Would play you'] : x.word === 'MAYBE' ? ['m', 'Might answer'] : ['n', 'Long shot'];
    const row = x => { const t = tag(x), off = /^(ghost|cold|full|played)$/.test(x.state || ''); return `<button class="od-dr pl ${off ? 'off' : ''}" ${off ? 'disabled' : `data-pick="${esc(x.id)}"`}><i><img src="${face(x)}" alt=""></i><span><b>${esc(x.p.name)}</b><span>${esc(x.team.abbr)} · ${x.ovr} OVR · ${fansW(x.fans)}${recW(x.rec)}</span></span><em class="${t[0]}">${esc(t[1])}</em></button>`; };
    const id = await A.modal({ title: `${L.length} PLAYER${L.length > 1 ? 'S' : ''} AVAILABLE`, cls: 'picker od-pr', buttons: [{ label: 'NOT NOW', value: null }], html: `<div class="od-note">The best in the league who are off today too. Who answers depends on how big your name is.</div>${L.map(row).join('')}` }); if (!id) return;
    const x = L.filter(q => String(q.id) === String(id))[0]; if (!x) return;
    if (x.state === 'due' || x.state === 'yes') return runIt(x);
    const f = String(x.p.name).split(' ')[0], who = s => `<div class="od-who"><img src="${face(x)}" alt=""><div><b>${esc(x.p.name)}</b><span>${esc(x.team.city ? x.team.city + ' ' + x.team.name : x.team.name)} · ${esc(x.p.pos)} · ${x.ovr} OVR<br>${fansW(x.fans)}${recW(x.rec)}</span><em>${esc(s)}</em></div></div>`;
    if (x.state === 'plan') { const v = await A.modal({ title: 'YOU HAVE PLANS', html: who('The park, ' + dayOf(x) + '. First to 11.'), buttons: [{ label: 'GOOD', value: 0, cls: 'gold' }, { label: 'CALL IT OFF', value: 1 }] }); if (v) { C.cancel(st, x.id); done(); A.toast(f + ' leaves you on read', 'bad'); } return openAvail(); }
    const go = await A.modal({ title: 'CHALLENGE HIM?', html: who(x.word === 'LIKELY' ? 'He knows your name. He would play you.' : x.word === 'MAYBE' ? 'He has heard of you. He might answer.' : 'You are not on his level yet. Long shot.'), buttons: [{ label: 'TEXT HIM', value: 1, cls: 'gold' }, { label: 'BACK', value: 0 }] });
    if (!go) return openAvail();
    const r = C.ask(st, x.id); if (!r) return openAvail(); A.Snd.play('tap'); done();
    const gh = r.a === 'ghost', yes = r.a === 'yes', v = await A.modal({ title: x.p.name.toUpperCase(), cls: 'od-pt', html: `<div class="od-tx"><p class="me">${esc(r.ask)}</p>${gh ? `<small>Read</small><small class="no">${esc(f)} left you on read.</small>` : `<span class="dots"><i>●</i> <i>●</i> <i>●</i></span><p class="him">${esc(r.t)}</p>`}</div>`,
      buttons: yes ? [{ label: 'HEAD TO THE PARK', value: 1, cls: 'gold' }, { label: 'LATER TONIGHT', value: 0 }] : [{ label: gh ? 'COLD' : r.a === 'later' ? 'BET, ' + String(r.day).toUpperCase() : 'ALRIGHT', value: 0, cls: gh ? '' : 'gold' }] });
    if (v) return runIt(x);
    if (!yes) return openAvail();
  }
  function runIt(x) { const st = S(), no = CH().canPlay(st, x.id); if (no) { A.Snd.play('bad'); A.toast(no, 'bad'); return; } HR.ActScene.play({ st, A, chipsHTML, esc }, 'chal', { pid: x.id }); }
  // v87 the night you booked with Laz, when something else has the invite card
  function studioHTML(st) {
    const G = HR.Songs, e = Dy().extra(st), t = G && G.tonight(st); if (!t || (e && e.k === 'studio')) return ''; const I = G.invite(st, 1);
    return `<button class="card od-ex k-studio ${I.why ? 'off' : ''}" data-act="od" data-arg="studio" data-why="${esc(I.why || '')}"><div class="f"><img src="${HR.Messages.crew('laz')}" alt=""><u>🎙️</u></div><div class="t"><b>${esc(I.t)}</b><span>${esc(I.s)}</span></div><em>${I.why ? esc(I.why) : GO.studio}</em></button>`;
  }
  function doExtra() {
    const st = S(), D = Dy(), e = D.extra(st); if (!e || e.done) return;
    if (e.k === 'agent') return openAgent();
    if (e.k === 'watch') return attendAsk(e.idx);
    if (e.k === 'date') return HR.LoveUI.plan(e.id);
    if (e.k === 'studio') return HR.Session.start();
    if (e.k === 'chal') { HR.ActScene.play({ st, A, chipsHTML, esc }, 'chal', { pid: e.id }); return; }
    if (e.k === 'park' || e.k === 'hang') { HR.ActScene.play({ st, A, chipsHTML, esc }, 'mates', { pid: e.pid, kind: e.kind }); return; }
    doAct(e.id);
  }
  // ------------------------------------------------------------------ practice: what's on the board today
  function openPractice() {
    const st = S(), T = plan(st), c = HR.Practice.coach(st), kit = A.myKitN('');
    const row = (d, big_) => `<button class="od-dr ${big_ ? 'top' : ''}" data-pick="${d.id}"><i>${d.ico}</i><span>${d.tag ? `<small class="${d.tag === 'LAST GAME' ? 'l' : d.tag === 'YOUR GAME' ? 'y' : 'g'}">${esc(d.tag)}</small>` : ''}<b>${esc(d.name)}</b><span>${esc(d.why || d.sub)}</span></span><em>${esc(d.label)}<br><b>${d.v}</b></em></button>`;
    A.modal({ title: 'PRACTICE', cls: 'picker od-pr', buttons: [{ label: 'NOT NOW', value: null }],
      html: `<div class="od-co"><img src="${A.portraitURL(c.look, kit)}" alt=""><div><b>${esc(c.name.toUpperCase())}</b><span>${T.picks[0] && T.picks[0].tag === 'LAST GAME' ? 'I watched the tape. Here\'s what I want to fix.' : 'Here\'s what I\'ve got for you today.'}</span></div></div>
        ${T.picks.map(d => row(d, true)).join('')}<div class="sec">OR PICK YOUR OWN</div>${T.rest.map(d => row(d)).join('')}` })
      .then(id => {
        if (!id) return;
        const d = T.picks.concat(T.rest).filter(x => x.id === id)[0];
        if (!A.practice({ id, fixed: !!(d && d.tag === 'LAST GAME') })) A.toast('The gym is locked. Try again.', 'bad');
      });
  }
  // ------------------------------------------------------------------ taps
  function act(a, el) {
    const st = S(), D = Dy();
    if (!st || !D.isOff(st)) { A.refreshHub(); return; }
    const why = el && el.dataset ? el.dataset.why : '';
    if (why) { A.Snd.play('bad'); A.toast(why, 'bad'); return; }
    A.Snd.play('tap');
    if (a === 'prac') return openPractice();
    if (a === 'extra') return doExtra();
    if (a === 'own') return openOwn();
    if (a === 'avail') return openAvail();
    if (a === 'studio') return HR.Session.start();
    if (a === 'agent') return openAgent();
    if (a === 'sleep') return doSleep();
    if (a.indexOf('a:') === 0) return doAct(a.slice(2));
  }
  function doAct(id) {
    const st = S(), D = Dy();
    if (id === 'shop') { A.goTab('city'); return; }
    const AS = window.HR && HR.ActScene;
    if (AS && AS.has(id) && id !== 'mates') {   // v47: every activity is its own little scene
      if (id === 'train' && !D.canUse(st, 'day')) { A.toast('You already got your work in today.', 'bad'); return; }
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
    const r = D.doAct(st, id);
    if (!r.ok) { A.Snd.play('bad'); A.toast(r.why || 'Not now', 'bad'); return; }
    A.Snd.play(r.fx.some(c => c.k === 'haters') ? 'bad' : 'coin');
    A.save(); A.refreshHub();
    story(r.title.toUpperCase(), r.ico, r.text, r.fx);
  }

  // ------------------------------------------------------------------ the schedule
  function openSchedule() {
    const st = S(), D = Dy(), gs = D.gamesToday(st), R = A.records();
    const rec = t => { const r = R && R[t.id]; return r ? `${r.w}-${r.l}` : ''; };
    const row = g => {
      const st2 = g.done ? (g.res ? `FINAL<br><b style="color:#fff">${g.res.away}-${g.res.home}</b>` : 'FINAL') + (g.watched ? '<br>YOU WATCHED' : '') : 'TONIGHT';
      return `<div class="od-g ${g.done ? 'done' : ''} ${g.watched ? 'mine' : ''}">
        <span class="tip">${esc(g.tip)}</span>
        <span class="mu">${A.logo(g.away)}<span>${esc(g.away.abbr)}<small> ${rec(g.away)}</small></span><small>@</small>${A.logo(g.home)}<span>${esc(g.home.abbr)}<small> ${rec(g.home)}</small></span></span>
        <span class="st">${st2}</span>
        <span class="od-bar"><i style="width:${Math.round((1 - g.odds) * 100)}%;background:${g.away.primary}"></i><i style="left:${Math.round((1 - g.odds) * 100)}%;right:0;width:auto;background:${g.home.primary}"></i></span></div>`;
    };
    const ng = A.sim('nextGame', st);
    A.modal({ title: 'AROUND THE LEAGUE', cls: 'picker', buttons: [{ label: 'CLOSE', value: null }],
      html: `<div class="m-body" style="font-size:15px">${gs.length ? 'Around the league tonight.' : 'Nobody else plays tonight.'}${ng ? (D.isOff(st) ? ' Your next game is tomorrow.' : ' You play too.') : ''}</div><div class="od-sc">${gs.map(row).join('')}</div>` });
  }
  function attendAsk(idx) {
    const st = S(), D = Dy(), g = D.gamesToday(st).filter(x => x.idx === idx)[0], L = Lv(), girls = L ? L.list(st).filter(v => !v.dated && !v.away && v.dates) : [];
    if (!g || g.done) return;
    if (!D.canUse(st, 'night')) { A.toast('Your day is already full.', 'bad'); return; }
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
    const who = q.who, W = { day: 'Today\'s invite', night: 'Today\'s invite', free: 'Takes no time' };
    A.Snd.play('coin');
    A.modal({ title: '📞 YOUR AGENT', cls: 'od-agentm',
      html: `<div class="od-agm">${who ? A.agentFace(who) : '<i style="font-size:44px;font-style:normal">📞</i>'}<div><b>${esc(who ? who.name : 'Your agent')}</b><span>${esc(q.title)}</span></div></div>
        <div class="m-body">${esc(q.text)}</div><div class="od-chips">${(q.chips || []).map(c => `<i>${esc(c)}</i>`).join('')}<i>${esc(W[q.when] || '')}</i>${q.en ? `<i>−${q.en}⚡</i>` : ''}</div>`,
      buttons: [{ label: 'DECLINE', value: 'no' }, { label: 'ACCEPT', value: 'yes', cls: 'gold' }] })
      .then(v => {
        if (!v) return;
        if (v === 'yes' && q.mini === 'sign') {
          if (!D.canUse(st, q.when)) { A.toast('Your day is already full.', 'bad'); return; }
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
      const r = D.sleep(st), nm = { }, gl = A.glow && A.glow();
      A.Snd.play('coin'); A.save();
      const res = (r.results || []).map(x => { const a = A.teamById(x.a), b = A.teamById(x.b); if (!a || !b) return ''; return `<div>${A.logo(a)}${esc(a.abbr)} ${x.sa}<span class="dim">–</span>${x.sb} ${esc(b.abbr)}${A.logo(b)}</div>`; }).join('');
      const extra = [r.love ? (r.love.list || [r.love]).map(x => `<p style="color:#ff8ac8;margin-bottom:8px">${x.k === 'stood' || x.k === 'bday' ? '😞' : '💔'} ${esc(x.t)}</p>`).join('') : '', r.scandal ? `<p style="color:var(--coral);margin-bottom:8px">⚠️ ${esc(r.scandal)}</p>` : '', r.laz ? `<p style="color:#ffb347;margin-bottom:8px">🎙️ ${esc(r.laz.t)}</p>` : '', r.chal ? `<p style="color:var(--coral);margin-bottom:8px">🏀 ${esc(r.chal.t)}</p>` : ''].join('');
      A.modal({ title: '☀ GAME DAY', html: `<div class="m-body">You slept like a baby. <b style="color:var(--teal)">+${r.energy} energy</b>.</div>${gl ? `<p style="color:#ffd23f;margin-bottom:8px">${gl.film ? `📼 ${esc(gl.n)} is fresh in your head.` : `🌙 ${esc(gl.n)} is still on your mind.`} ${gl.e ? `+${gl.e} energy and ` : ''}+${gl.c} composure for this game.</p>` : ''}${extra}${res ? `<div class="sec">LAST NIGHT AROUND THE LEAGUE</div><div class="od-res">${res}</div>` : ''}`, buttons: [{ label: 'LET\'S GO', value: 1, cls: 'gold' }] })
        .then(() => A.goHub('today'));
    };
    const X = D.extra(st), owe = X && X.k === 'date' && !X.done && !X.why && Lv().view(st, X.id) && Lv().view(st, X.id).plan;
    const lz = HR.Songs && HR.Songs.tonight(st);
    const run = CH() && CH().due(st), rn = run && run.p && D.canUse(st, 'night') ? run.p.name : '';   // v170 he is at the park already
    if (L.day > 0 || owe || lz || rn) A.modal({ title: 'GO TO SLEEP?', body: rn && !owe && !lz ? `You told ${rn} you\'d be at the park tonight. Go to sleep now and he waits there on his own.` : owe && lz ? `You told ${Lv().view(st, X.id).first} you\'d take her out AND you told Laz you\'d be at the studio. Go to sleep now and you stand them both up.` : lz ? 'You told Laz you\'d be at the studio tonight. Go to sleep now and he waits up for you.' : owe ? `You have a date with ${Lv().view(st, X.id).first} tonight. Go to sleep now and you stand her up.` : 'You haven\'t been to the gym or practice yet. Skip it and you wake up with a little more energy.', buttons: [{ label: 'NOT YET', value: false }, { label: 'SLEEP', value: true, cls: 'gold' }] }).then(ok => { if (ok) go(); });
    else go();
  }

  HR.OffDay = { init: api => { A = api; css(); if (HR.LoveUI) HR.LoveUI.init(api, { overlay, chipsHTML }); if (HR.Phone) HR.Phone.init(api, { overlay, openSchedule, doAct }); if (HR.Messages) HR.Messages.init(api, { overlay }); if (HR.Session) HR.Session.init(api, { overlay, chipsHTML }); }, todayHTML, act, agentAuto, chipsHTML, weekHTML };
})();
