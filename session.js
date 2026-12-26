// Hardwood Rise — HR.Session (v87): a night in the studio. The room over the Spin Cycle, the laundromat under it and the
// award stage are drawn here in pixels; the words under them walk you through the night: Laz plays you what he made, you say
// what it's about, write the lines, something happens (something always happens), and you perform it. Laz mixes it himself.
//   start()        tonight's session (HR.Songs.start says what kind of night it is)
//   songs(cb)      the Songs app: everything you've made, what it did, and the tapes
//   dropSong(id)   it's out: the reviews and what they did for you
//   still(v)       a picture of a place, for the planner
(function () {
  'use strict';
  const HR = window.HR = window.HR || {};
  let A = null, X = null;
  const S = () => A.st(), G = () => HR.Songs, ST = () => HR.SongText, B = () => HR.Beats, Dy = () => HR.Days, SP = () => HR.Sprites;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, W = 240, H = 196, pick = a => a[Math.floor(Math.random() * a.length)];
  const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  const CSS = `
.od-ov.sx{z-index:69;background:#120c14;color:#fff}
.sx-p{flex:none;position:relative;background:#000;height:min(calc(100vw * .8167),44vh);display:flex;justify-content:center;overflow:hidden;margin-top:var(--sat)} .sx-p canvas{height:100%;aspect-ratio:240/196;image-rendering:pixelated;display:block}
.sx-p .lv{position:absolute;right:8px;top:8px;min-height:40px;padding:0 14px;border:0;border-radius:20px;background:rgba(12,8,16,.74);color:#fff;font:600 16px/1 var(--bd);cursor:pointer}
.sx-b{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:14px 14px calc(var(--sab) + 16px);display:flex;flex-direction:column;gap:9px;background:linear-gradient(180deg,#24161a,#120c14 40%)}
.sx-l{position:relative;border:0;border-radius:18px;background:#33232a;color:#fff;font:500 20px/1.35 var(--bd);text-align:left;padding:14px 16px 32px;min-height:112px;cursor:pointer;width:100%} .sx-l b{display:block;font:700 15px/1 var(--bd);margin-bottom:8px;color:#ffb347} .sx-l.nar{background:none;color:#e8dcd8;font-style:italic;box-shadow:inset 0 0 0 2px #3f2c33} .sx-l.me{background:#173a28} .sx-l.me b{color:#7af0a8} .sx-l.wren b{color:#5ce0d4} .sx-l.mon b{color:#ffd23f} .sx-l::after{content:"Tap ▸";position:absolute;right:16px;bottom:11px;font:600 14px/1 var(--bd);color:#b89a90;font-style:normal}
.sx-q{margin:2px 2px 4px;font:700 21px/1.25 var(--bd);color:#fff} .sx-q small{display:block;font:500 16px/1.35 var(--bd);color:#cbb4ac;margin-top:4px}
.sx-o{display:block;width:100%;min-height:54px;padding:12px 16px;border:2px solid #5a3c30;border-radius:17px;background:#2c1d20;color:#fff;font:600 18px/1.28 var(--bd);text-align:left;cursor:pointer} .sx-o:active{background:#4a2f24} .sx-o small{display:block;font:500 15px/1.3 var(--bd);color:#cbb4ac;margin-top:3px} .sx-o.on{border-color:#ffb347;background:#45290f} .sx-o i{font-style:normal;float:right;font:600 15px/1.4 var(--bd);color:#ffb347;margin-left:8px} .sx-o.no{opacity:.45}
.sx-g{min-height:56px;width:100%;border:0;border-radius:28px;background:#ffb347;color:#1c0e00;font:700 20px/1.1 var(--bd);cursor:pointer;padding:9px 16px} .sx-g.gy{background:#3a2a30;color:#fff} .sx-g.red{background:#ff5a4a;color:#200402} .sx-g small{display:block;font:500 15px/1.2 var(--bd);margin-top:3px} .sx-g.off{opacity:.45}
.sx-2{display:grid;grid-template-columns:1fr 1fr;gap:9px}
/* the page you're writing on */
.sx-w{background:#f3ead6;color:#2a1c14;border-radius:6px;padding:14px 16px 14px 26px;font:600 18px/1.45 var(--bd);box-shadow:inset 18px 0 0 #f8d8cc,inset 20px 0 0 #e08a78;background-image:repeating-linear-gradient(transparent 0 25px,#d8ccb4 25px 26px)} .sx-w p{margin:0;overflow-wrap:anywhere} .sx-w p.hk{font-weight:700;color:#a03a1c} .sx-w p.bl{color:#94806a} .sx-w p+p.g{margin-top:8px}
.sx-k{flex:1 0 auto;display:flex;flex-direction:column;justify-content:center;gap:9px;text-align:center;cursor:pointer;min-height:230px} .sx-k p{margin:0;font:700 22px/1.2 var(--bd);color:#7d655e;transition:color .1s} .sx-k p.on{color:#fff} .sx-k p span.l{color:#ffb347} .sx-k small{font:500 15px/1 var(--bd);color:#a08a82}
.sx-r{text-align:center;display:flex;flex-direction:column;gap:10px} .sx-r h2{margin:4px 0 0;font:700 34px/1.05 var(--bd);color:#ffb347} .sx-r p{margin:0;font:500 18px/1.4 var(--bd);color:#ecdcd6}
.sx-cv{width:132px;height:132px;border-radius:12px;image-rendering:pixelated;display:block;margin:0 auto;box-shadow:0 6px 0 rgba(0,0,0,.35)}
.sx-rec{position:absolute;left:10px;top:10px;padding:6px 12px;border-radius:14px;background:#c81e1e;color:#fff;font:700 15px/1 var(--bd);display:none} .rec .sx-rec{display:block;animation:sxR 1s steps(2) infinite} @keyframes sxR{50%{opacity:.55}}
.sx-num{align-self:center;background:#fbf6ff;color:#1c3a8a;border-radius:10px;padding:20px 30px;font:700 36px/1 "Barlow Condensed",Arial;letter-spacing:2px;transform:rotate(-3deg);box-shadow:0 6px 0 rgba(0,0,0,.35)} .sx-num small{display:block;font:600 15px/1 var(--bd);letter-spacing:0;color:#6a6a8a;margin-bottom:9px}
.sx-in{width:100%;min-height:52px;border:2px solid #5a3c30;border-radius:17px;background:#120c14;color:#fff;font:600 19px/1 var(--bd);padding:0 16px}
.sx-rv{background:#33232a;border-radius:16px;padding:13px 16px;text-align:left;font:500 18px/1.35 var(--bd)} .sx-rv b{display:block;margin-top:6px;font:700 15px/1 var(--bd);color:#ffb347}
/* the font's fi and ft run together unless they're told not to */
.sx *,.so *,.sx-r *{font-variant-ligatures:none!important}
/* the Songs app */
.od-ov.so{z-index:69;background:linear-gradient(180deg,#3a2012,#0f0b10 34%);color:#fff}
.so-h{flex:none;padding:calc(var(--sat) + 14px) 62px 12px 16px;display:flex;gap:12px;align-items:center} .so-h h2{margin:0;font:700 34px/1 var(--bd)} .so-h button{flex:none;width:46px;height:46px;border:0;border-radius:23px;background:rgba(255,255,255,.14);color:#fff;font:700 22px/1 var(--bd);cursor:pointer}
.so-b{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 16px calc(var(--sab) + 20px)} .so-b h3{margin:20px 0 6px;font:600 16px/1 var(--bd);color:#d0b8a8}
.so-n{display:grid;grid-template-columns:repeat(3,1fr);gap:9px} .so-n div{background:rgba(255,255,255,.08);border-radius:16px;padding:12px;font:500 14px/1.2 var(--bd);color:#d8c4b8} .so-n b{display:block;font:700 22px/1.1 var(--bd);color:#fff;margin-bottom:3px}
.so-r{display:grid;grid-template-columns:62px 1fr auto;gap:12px;align-items:center;width:100%;padding:9px 0;border:0;border-bottom:1px solid rgba(255,255,255,.1);background:none;color:#fff;text-align:left;cursor:pointer} .so-r img{width:60px;height:60px;border-radius:9px;image-rendering:pixelated;display:block} .so-r b{display:block;font:700 19px/1.15 var(--bd);white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .so-r span span{display:block;font:500 15px/1.25 var(--bd);color:#c8b4a8} .so-r em{font:600 15px/1.2 var(--bd);font-style:normal;color:#ffb347;text-align:right} .so-r.on{background:rgba(255,179,71,.14)} .so-r em.n{width:34px;height:34px;border-radius:17px;background:#ffb347;color:#1c0e00;display:grid;place-items:center;font-size:18px}
.so-ly{background:rgba(255,255,255,.07);border-radius:18px;padding:16px;font:600 19px/1.5 var(--bd)} .so-ly p{margin:0} .so-ly p.hk{color:#ffb347} .so-ly p.g{margin-top:12px}
.so-no{padding:50px 24px;text-align:center;font:500 18px/1.4 var(--bd);color:#d0b8a8}
`;
  function css() { if (document.getElementById('sx-css')) return; const s = document.createElement('style'); s.id = 'sx-css'; s.textContent = CSS; document.head.appendChild(s); }

  // ================================================================== the places
  const KIT = c => ({ primary: c || '#f4f0ea', secondary: '#ffffff', number: '' });
  const myLook = () => { const p = S().player; return HR.Designer && HR.Designer.street ? HR.Designer.street(p.look) : Object.assign({}, p.look, { casual: true }); };
  function man(g, look, x, yb, s, o) {   // feet at (x, yb)
    o = o || {}; let c = null; try { const k = KIT(look.casual && look.casual.tee); c = o.sit ? SP().seated(look, k, o.pose || 'idle', o.f || 0, 1) : SP().player(look, k, o.pose || 'idle', o.f || 0); } catch (e) { return null; }
    if (!c) return null; const w = Math.round(c.width * s), h = Math.round(c.height * s), x0 = Math.round(x - w / 2), y0 = Math.round(yb - h); g.drawImage(c, x0, y0, w, h);
    const D = SP().bodyDims(look); return { x, y: y0 + (D.headTop + 5) * s, top: y0 + D.headTop * s, s };
  }
  const BG = {}; function still0(k, f) { if (BG[k]) return BG[k]; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); f(g, HR.DatePOV.P(g)); return BG[k] = c; }
  const FONT = '"Hardwood Text",monospace';
  function roomBG(g, p) {
    p.r(0, 0, W, 134, '#33222a'); for (let y = 0; y < 132; y += 12) for (let x = (y / 12 % 2) * 6 - 6; x < W; x += 12) { p.r(x + 1, y + 1, 10, 10, '#3c2932'); p.r(x + 3, y + 3, 6, 6, '#472f38'); p.r(x + 3, y + 3, 6, 1, '#583c44'); }
    p.r(0, 132, W, 3, '#1c1218'); p.r(0, 135, W, 61, '#5a3a26'); for (let y = 138; y < H; y += 9) { p.r(0, y, W, 1, '#4a2e1e'); for (let x = (y * 7) % 50; x < W; x += 58) p.r(x, y - 8, 1, 8, '#4a2e1e'); }
    p.ell(150, 180, 84, 13, '#7a2f34'); p.ell(150, 180, 76, 10, '#94404a'); p.ell(150, 180, 58, 7, '#7a2f34');   // the rug
    p.r(9, 20, 62, 48, '#1a1016'); p.r(12, 23, 56, 42, '#141a3a'); for (let i = 0; i < 9; i++) p.r(14 + (i * 19) % 52, 25 + (i * 7) % 14, 1, 1, '#c8d0f0'); [[12, 48, 10, 17], [23, 42, 9, 23], [34, 51, 12, 14], [52, 45, 8, 20]].forEach((b, i) => { p.r(b[0], b[1], b[2], b[3], '#0c1026'); p.r(b[0] + 2 + i % 3, b[1] + 4, 2, 2, '#ffd98a'); p.r(b[0] + 5, b[1] + 10, 2, 2, '#ffd98a'); }); p.r(39, 23, 2, 42, '#1a1016');
    p.r(150, 44, 62, 4, '#6a4630'); p.r(150, 48, 62, 1, '#1c1218');   // the shelf the tapes go on
    p.r(208, 58, 32, 92, '#1c1218'); p.r(212, 62, 28, 88, '#f0c078'); p.r(212, 62, 28, 88, 'rgba(240,170,90,.35)'); p.r(212, 128, 28, 4, '#a8743e'); p.r(212, 136, 28, 4, '#8a5c30'); p.r(212, 144, 28, 4, '#6e4826');   // the stairs down
    p.r(86, 108, 66, 22, '#4a5a3a'); p.r(84, 122, 70, 20, '#5a6e46'); p.r(84, 122, 70, 2, '#6e8456'); p.r(80, 112, 9, 32, '#4a5a3a'); p.r(149, 112, 9, 32, '#4a5a3a'); p.r(118, 124, 1, 17, '#46563a');   // the couch
  }
  function vu(p, x, y, v) { p.r(x, y, 20, 12, '#f4e2b0'); p.r(x, y, 20, 2, '#c8b080'); const a = -2.5 + clamp(v, 0, 1) * 1.9; p.line(x + 10, y + 11, x + 10 + Math.cos(a) * 9, y + 11 + Math.sin(a) * 9, 0.4, 0.4, '#a02018'); p.r(x + 15, y + 3, 4, 2, '#d84030'); }
  function plaque(p, g, x, y, t) { p.r(x, y, 34, 38, '#2a1a10'); if (!t) { p.r(x + 2, y + 2, 30, 34, '#8a6238'); p.r(x + 3, y + 3, 28, 1, '#a87c4c'); p.line(x + 5, y + 8, x + 29, y + 8, 0.4, 0.4, '#c8b8a0'); return; } p.r(x + 2, y + 2, 30, 34, '#181420'); p.disc(x + 17, y + 14, 10, '#e0ac2c'); p.disc(x + 17, y + 14, 7, '#f6d060'); p.disc(x + 17, y + 14, 2, '#181420'); p.r(x + 7, y + 28, 20, 5, '#d8c890'); p.r(x + 9, y + 29, 14, 1, '#6a5a30'); p.r(x + 9, y + 31, 10, 1, '#6a5a30'); }
  function room(g, p, Z, t) {
    const on = B().playing(), b = on ? B().pos() : 0, k = on ? Math.pow(1 - b % 1, 2) : 0, M = G().ensure(S());
    g.drawImage(still0('room', roomBG), 0, 0);
    g.fillStyle = Math.sin(t * 3) > -0.92 ? '#ff5aa0' : '#7a2c50'; g.font = '700 11px ' + FONT; g.textAlign = 'center'; g.fillText('SPIN', 40, 36); g.fillText('CYCLE', 40, 47); g.textAlign = 'left';
    for (let i = 0; i < 13; i++) { const x = 4 + i * 19, y = 7 + Math.sin(i / 12 * Math.PI * 3) * 3; p.r(x, y - 2, 19, 1, '#1c1218'); const c = ['#ffb347', '#ff6a5a', '#ffd98a', '#5ce0d4'][i % 4], lit = on ? (Math.floor(b * 2) + i) % 3 !== 0 : 1; p.disc(x, y + 1, 2, lit ? c : '#6a4a40'); }
    const n = Math.min(15, M.songs.length); for (let i = 0; i < n; i++) { const s = M.songs[M.songs.length - n + i]; p.r(152 + i * 4, 32 + (i * 5) % 3, 3, 12 - (i * 5) % 3, B().STYLES[s.b.s].c); }
    plaque(p, g, 98, 24, Z.frame || M.f.won); if (M.f.needle) { p.r(200, 38, 6, 6, '#8a5a20'); p.line(203, 38, 203, 26, 0.8, 0.3, '#ffd23f'); }
    p.disc(143, 26, 5, '#1c1218'); p.disc(143, 26, 4, Z.rec ? (t * 2 % 1 < 0.6 ? '#ff3a2a' : '#8a1c14') : '#4a1c18'); if (Z.rec) { g.fillStyle = 'rgba(255,60,40,.08)'; g.fillRect(0, 0, W, H); }
    // the couch: whoever came, and the cat
    if (Z.guest) man(g, Z.guest, 119, 151, 1.3, { sit: 1, f: Math.floor(t * 1.4) % 4 }); else { const br = Math.sin(t * 1.6) * 0.7; p.ell(138, 119, 9, 5 + br * 0.4, '#c87a3a'); p.disc(130, 118, 4, '#c87a3a'); p.r(127, 112, 2, 3, '#c87a3a'); p.r(131, 112, 2, 3, '#c87a3a'); p.r(129, 118, 1, 1, '#2a1a10'); p.r(136, 114, 2, 4, '#a85e28'); p.r(141, 114, 2, 5, '#a85e28'); }
    if (Z.wren) man(g, ST().who.wren.look, 222, 154, 1.35, { f: Math.floor(t * 1.7) % 4 });
    if (Z.mon) man(g, ST().who.mon.look, 118, 172, 1.7, { f: Math.floor(t * 1.2) % 4 });
    // Laz at the desk
    const nod = on ? Math.round(k * 2) : 0; Z.lz = man(g, ST().who.laz.look, 50, 170 + nod, 1.75, { pose: Z.up ? 'celebrate' : 'idle', f: Math.floor(t * (Z.up ? 6 : 1.5)) % 4 });
    if (Z.lz) { p.r(41, Z.lz.top - 2, 18, 2, '#15151c'); p.r(39, Z.lz.top, 2, Z.lz.y - Z.lz.top, '#15151c'); p.r(59, Z.lz.top, 2, Z.lz.y - Z.lz.top, '#15151c'); p.r(38, Z.lz.y - 3, 4, 8, '#15151c'); p.r(58, Z.lz.y - 3, 4, 8, '#15151c'); }
    p.r(0, 138, 104, 6, '#7a5236'); p.r(0, 144, 102, 30, '#4a3020'); p.r(0, 144, 102, 2, '#2e1c12'); p.quad([[4, 124], [98, 124], [102, 138], [0, 138]], '#262430'); for (let i = 0; i < 14; i++) { p.r(8 + i * 6, 127, 1, 9, '#0e0c14'); p.r(7 + i * 6, 128 + ((i * 5 + Math.floor(on ? b * 2 : 0) * (i % 3)) % 6), 3, 2, ['#e8e0d0', '#ff6a5a', '#5ce0d4'][i % 3]); }
    vu(p, 6, 147, on ? 0.35 + k * 0.55 : 0.06); vu(p, 30, 147, on ? 0.3 + Math.abs(Math.sin(b * 2.3)) * 0.6 : 0.04);
    [[68, 156], [90, 156]].forEach((q, i) => { p.disc(q[0], q[1], 10, '#0e0c14'); p.disc(q[0], q[1], 8 - i * 1.5, '#5a3624'); p.disc(q[0], q[1], 3, '#d8d0c8'); const a = on ? b * 1.7 : 0.4; for (let j = 0; j < 3; j++) p.line(q[0], q[1], q[0] + Math.cos(a + j * 2.09) * 7, q[1] + Math.sin(a + j * 2.09) * 7, 0.6, 0.6, '#b8b0a8'); });
    p.r(101, 130, 7, 8, '#e8e0d0'); p.r(108, 132, 2, 4, '#e8e0d0'); for (let i = 0; i < 3; i++) p.r(103 + Math.sin(t * 2 + i) * 2, 126 - i * 4 - (t * 6 % 4), 1, 2, 'rgba(255,255,255,.35)');
    // you, on the rug, at the mic
    const mb = on ? Math.round(k * 2.4) : 0, me = man(g, Z.me, 176, 189 + mb, 2.05, { pose: Z.win ? 'celebrate' : 'idle', f: Math.floor(t * (Z.win ? 6 : 1.8)) % 4 }); Z.mp = me;
    if (me && !Z.off) { p.r(162, me.top - 3, 28, 2, '#15151c'); p.r(159, me.top - 1, 3, me.y - me.top - 4, '#15151c'); p.r(190, me.top - 1, 3, me.y - me.top - 4, '#15151c'); p.r(157, me.y - 6, 6, 13, '#15151c'); p.r(189, me.y - 6, 6, 13, '#15151c'); p.r(158, me.y - 4, 2, 9, '#ffb347'); }
    p.r(150, 118, 2, 70, '#a8a4b0'); p.r(142, 187, 18, 2, '#6a6672'); p.line(151, 119, 160, 113, 1, 1, '#a8a4b0'); p.disc(162, 111, 5, '#1c1a24'); p.disc(162, 111, 4, '#8a8694'); p.r(160, 109, 2, 1, '#d8d4e0');
    if (Z.dark) { g.fillStyle = 'rgba(4,2,10,.8)'; g.fillRect(0, 0, W, H); p.disc(143, 26, 4, '#ff3a2a'); }
  }
  function dryer(p, x, y, on, t, i) { p.r(x, y, 36, 50, '#d8dce4'); p.r(x, y, 36, 2, '#f8fafc'); p.r(x + 34, y, 2, 50, '#a8b0bc'); p.r(x + 3, y + 4, 30, 6, '#8a94a4'); p.r(x + 5, y + 5, 3, 3, '#ffd23f'); p.r(x + 24, y + 5, 7, 3, on ? '#5aff9a' : '#3a4450'); p.disc(x + 18, y + 30, 14, '#8a94a4'); p.disc(x + 18, y + 30, 12, '#1c2430'); const a = on ? t * 4 + i : i; for (let j = 0; j < 3; j++) p.disc(x + 18 + Math.cos(a + j * 2.1) * 6, y + 30 + Math.sin(a + j * 2.1) * 6, 4, [['#ff6a5a', '#f4f0ea', '#3a8ae8'], ['#ffd23f', '#8e4bc7', '#f4f0ea'], ['#5ce0d4', '#ff9ac8', '#f4f0ea']][i % 3][j]); p.r(x + 10, y + 22, 5, 2, 'rgba(255,255,255,.4)'); }
  function wash(g, p, Z, t) {
    const on = B().playing(), b = on ? B().pos() : 0, k = on ? Math.pow(1 - b % 1, 2) : 0; p.r(0, 0, W, 136, '#9ac0c0'); for (let y = 0; y < 136; y += 10) p.r(0, y, W, 1, '#8ab0b2'); for (let x = 0; x < W; x += 14) p.r(x, 0, 1, 136, '#8ab0b2');
    p.r(0, 136, W, 60, '#e4dccc'); for (let y = 0; y < 5; y++) for (let x = 0; x < 13; x++) if ((x + y) % 2) p.r(x * 20 - 8, 136 + y * 12, 20, 12, '#c84a44');
    for (let i = 0; i < 3; i++) p.r(20 + i * 80, 0, 40, 4, '#fdfcf0'); p.r(74, 10, 92, 24, '#241828'); g.fillStyle = '#ff5aa0'; g.font = '700 16px ' + FONT; g.textAlign = 'center'; g.fillText('SPIN CYCLE', 120, 27); g.textAlign = 'left';
    for (let i = 0; i < 6; i++) dryer(p, 6 + i * 39, 86 - (Z.show ? k * (i % 2 ? 1 : 0) : 0), Z.show || i === 2, t, i);
    if (!Z.show) { man(g, ST().who.laz.look, 102, 118, 1.5, { sit: 1, f: Math.floor(t * 1.2) % 4 }); man(g, Z.me, 178, Z.sit ? 118 : 188, Z.sit ? 1.5 : 1.9, { sit: Z.sit, f: Math.floor(t * 1.5) % 4 }); return; }
    man(g, ST().who.laz.look, 32, 168, 1.6, { f: Math.floor(t * 1.5) % 4 }); man(g, ST().who.wren.look, 208, 168, 1.6, { pose: Z.win ? 'celebrate' : 'idle', f: Math.floor(t * 5) % 4 });
    const y = 152; man(g, Z.me, 120, y + 1 - Math.round(k * 2), 1.75, { pose: Z.win ? 'celebrate' : 'idle', f: Math.floor(t * 5) % 4 }); p.r(78, y, 84, 5, '#f4f0ea'); p.r(78, y + 5, 84, 2, '#a8a4a0'); p.r(84, y + 7, 3, 30, '#8a8690'); p.r(153, y + 7, 3, 30, '#8a8690');
    for (let i = 0; i < 17; i++) { const h = hash('cr' + i), hop = on ? Math.abs(Math.sin(b * Math.PI + (h % 7))) * (Z.win ? 7 : 3) : 0, x = 2 + i * 15, yy = 186 + h % 9 - hop, c = ['#2c1c26', '#3a2430', '#241a30'][h % 3]; p.disc(x, yy, 7, c); p.r(x - 10, yy + 6, 20, 20, c); if ((h >> 4) % 3 === 0) { p.r(x + 8, yy - 12 - hop, 3, 18, c); if ((h >> 6) % 2) p.r(x + 6, yy - 16 - hop, 7, 5, '#f4f0ea'); } }
  }
  function stage(g, p, Z, t) {
    for (let x = 0; x < W; x += 12) { p.r(x, 0, 12, 140, '#7a1626'); p.r(x + 2, 0, 3, 140, '#982034'); p.r(x + 10, 0, 2, 140, '#560e1a'); } p.r(0, 140, W, 56, '#2a1a30'); p.r(0, 140, W, 3, '#ffd23f');
    g.fillStyle = 'rgba(255,240,190,.13)'; [60, 120, 180].forEach((x, i) => { const a = Math.sin(t * 0.8 + i) * 18; g.beginPath(); g.moveTo(x - 6, 0); g.lineTo(x + 6, 0); g.lineTo(x + 40 + a, 180); g.lineTo(x - 40 + a, 180); g.fill(); });
    p.r(18, 118, 28, 22, '#c8942c'); p.r(14, 114, 36, 5, '#ffd23f'); p.line(32, 114, 32, 34, 3, 0.6, '#ffd23f'); p.disc(32, 46, 5, '#ffe890'); p.r(31, 43, 2, 7, '#7a1626');
    man(g, ST().who.laz.look, 176, 184, 1.7, { f: Math.floor(t * 1.4) % 4 }); man(g, ST().who.wren.look, 210, 186, 1.6, { pose: Z.win ? 'celebrate' : 'idle', f: Math.floor(t * 5) % 4 }); man(g, Z.me, 118, 188, 2, { pose: Z.win ? 'celebrate' : 'idle', f: Math.floor(t * 5) % 4 });
    if (Z.win) for (let i = 0; i < 30; i++) { const h = hash('cf' + i); p.r(h % W, (h % 90 + t * (30 + h % 30)) % H, 2, 3, ['#ffd23f', '#ff5aa0', '#5ce0d4', '#fff'][i % 4]); }
  }
  const PLACE = { room, wash, stage };
  function still(v) { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; try { PLACE[v](g, HR.DatePOV.P(g), { me: myLook() }, 1); return c.toDataURL(); } catch (e) { console.warn('studio still', e); return ''; } }

  // a cover for every song, out of what it is
  const COV = new Map();
  function cover(s) {
    const key = s.beat ? s.beat.sd + s.topic : 't' + s.id; if (COV.has(key)) return COV.get(key); const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'), p = HR.DatePOV.P(g), h = hash(key), C = s.beat ? B().STYLES[s.beat.s].c : '#ffb347';
    const PAL = [['#181420', C, '#f4f0ea'], [C, '#181420', '#f4f0ea'], ['#f3ead6', C, '#2a1c14'], ['#241a40', '#ff9ac8', C]][h % 4]; p.r(0, 0, 40, 40, PAL[0]); const k = s.beat ? (h >>> 3) % 6 : 6;
    if (k === 0) { p.disc(20, 20, 14, PAL[1]); p.disc(20, 20, 9, PAL[0]); p.disc(20, 20, 4, PAL[2]); } else if (k === 1) for (let i = 0; i < 6; i++) p.r(0, 3 + i * 7, 8 + (h >>> i) % 32, 4, i % 2 ? PAL[1] : PAL[2]);
    else if (k === 2) { p.ell(20, 34, 16, 12, PAL[1]); p.disc(20, 15, 8, PAL[2]); } else if (k === 3) { p.quad([[4, 32], [8, 12], [20, 24], [32, 12]], PAL[1]); p.quad([[4, 32], [32, 12], [36, 32]], PAL[1]); p.disc(20, 9, 3, PAL[2]); } else if (k === 4) { p.r(6, 18, 28, 22, PAL[1]); for (let i = 0; i < 6; i++) p.r(9 + (i % 3) * 9, 22 + Math.floor(i / 3) * 9, 4, 5, PAL[2]); p.disc(30, 9, 4, PAL[2]); } else if (k === 5) { p.disc(12, 26, 10, PAL[1]); p.disc(28, 14, 10, PAL[2]); p.line(4, 36, 36, 4, 0.8, 0.8, PAL[0]); }
    else { p.r(4, 4, 32, 32, '#d8dce4'); p.disc(20, 21, 12, '#8a94a4'); p.disc(20, 21, 10, '#1c2430'); p.disc(16, 24, 5, '#ff6a5a'); p.disc(24, 22, 4, '#ffd23f'); p.disc(19, 16, 4, '#5ce0d4'); }
    const u = c.toDataURL(); COV.set(key, u); return u;
  }

  // ================================================================== the night
  let P = null;   // { el, box, Z, raf }
  function openStage(v) {
    css(); if (P) kill(); const el = X.overlay('sx', '<div class="sx-p"><canvas width="240" height="196"></canvas><div class="sx-rec">● REC</div><button class="lv">Leave</button></div><div class="sx-b"></div>'), cv = el.querySelector('canvas'), g = cv.getContext('2d'), p = HR.DatePOV.P(g); g.imageSmoothingEnabled = false;
    const me = P = { el, box: el.querySelector('.sx-b'), Z: { v, me: myLook(), no: [] }, t0: performance.now() };
    const tick = now => {
      if (P !== me) return; me.raf = requestAnimationFrame(tick); if (now - (me.lt || 0) < 40) return; me.lt = now; const t = (now - me.t0) / 1000, Z = me.Z;
      try { PLACE[Z.v](g, p, Z, t); } catch (e) { if (!me.w) { me.w = 1; console.warn('studio', e); } }
      if (B().playing()) { const b = Math.floor(B().pos()); if (b !== Z.lb) { Z.lb = b; Z.no.push({ x: Z.v === 'room' ? 60 + Math.random() * 40 : 90 + Math.random() * 60, y: 120, t, c: pick(['#ffb347', '#ff9ac8', '#5ce0d4', '#ffd98a']) }); if (Z.no.length > 9) Z.no.shift(); } }
      Z.no.forEach(n => { const a = t - n.t; if (a < 2.4) { const x = n.x + Math.sin(a * 3) * 5, y = n.y - a * 34; g.globalAlpha = 1 - a / 2.4; p.disc(x, y, 2, n.c); p.r(x + 1, y - 7, 1, 7, n.c); p.r(x + 1, y - 7, 4, 2, n.c); g.globalAlpha = 1; } });
    };
    me.raf = requestAnimationFrame(tick); el.querySelector('.lv').addEventListener('click', () => { A.Snd.play('tap'); leave(); }); return me;
  }
  function kill() { if (!P) return; cancelAnimationFrame(P.raf); P.el.remove(); P = null; B().stop(); }
  function leave() { A.modal({ title: 'LEAVE THE STUDIO?', body: 'Nothing gets finished tonight if you walk out now. You can come back up later.', buttons: [{ label: 'STAY', value: 0, cls: 'gold' }, { label: 'LEAVE', value: 1, cls: 'danger' }] }).then(v => { if (v) { kill(); A.refreshHub(); } }); }
  // every step waits for a tap; a closed night never answers, so nothing after it runs
  const NAME = () => ({ laz: 'Laz', wren: 'Wren', mon: 'Monarch', me: G().names(S()).me });
  function say(ls, more) {
    const me = P, nm = G().names(S(), more), N = NAME(); return new Promise(ok => {
      let i = 0; const one = () => {
        if (P !== me) return; if (!ls || i >= ls.length) return ok(); const l = typeof ls[i] === 'string' ? ['nar', ls[i]] : ls[i]; i++; const c = l[2]; if (c === 'wren') me.Z.wren = 1; else if (c === 'mon') me.Z.mon = 1; else if (c === 'plaque') me.Z.frame = 1; if (l[0] === 'wren') me.Z.wren = 1;
        me.box.innerHTML = `<button class="sx-l ${l[0]}">${N[l[0]] ? `<b>${esc(N[l[0]])}</b>` : ''}${esc(G().fill(l[1], nm))}</button>`; const t0 = Date.now(); me.box.firstChild.addEventListener('click', () => { if (Date.now() - t0 < 180) return; A.Snd.play('tap'); one(); });
      }; one();
    });
  }
  function ask(q, sub, opts, o) {   // opts: [{ t, d, i (on the right), no }]. Resolves the index
    const me = P; o = o || {}; me.box.innerHTML = (o.top || '') + `<div class="sx-q">${esc(q)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>` + opts.map((x, i) => `<button class="sx-o ${x.no ? 'no' : ''}" data-i="${i}">${x.i ? `<i>${esc(x.i)}</i>` : ''}${esc(x.t)}${x.d ? `<small>${esc(x.d)}</small>` : ''}</button>`).join('') + (o.bot || ''); me.box.scrollTop = 0;
    return new Promise(ok => { const f = e => { const b = e.target.closest('[data-i]'); if (!b || P !== me) return; const x = opts[+b.dataset.i]; if (x && x.no) { A.toast(x.no, 'bad'); return; } me.box.removeEventListener('click', f); A.Snd.play('tap'); ok(+b.dataset.i); }; me.box.addEventListener('click', f); });
  }
  const chips = r => { if (!r) return; const a = (r.fx || []).map(x => x.t); if (r.res >= 3) a.push('Laz respects that'); else if (r.res <= -3) a.push('Laz didn\'t love that'); if (a.length) A.toast(a.join(' · '), r.res < 0 ? 'bad' : ''); };

  async function start() {
    const st = S(), M = G().ensure(st), y = !Dy().canUse(st, 'night') ? 'Your day is full' : st.player.energy < 8 ? 'Too tired. Get some sleep' : M.num && G().whyNot(st); if (y) { A.Snd.play('bad'); A.toast(y, 'bad'); return; }
    const se = G().start(st), C = se.C; A.Snd.init && A.Snd.init(); const me = openStage(C && C.sc && C.sc.v !== 'stage' ? 'room' : C && C.sc ? 'stage' : 'room'), Z = me.Z; Z.off = 1; if (M.f.wren && se.mode !== 'first' && !se.talk && hash(se.sd) % 2) Z.wren = 1;
    if (se.w) { try { const L = HR.Love; if (se.w === 'her') { const v = L.rel(st); Z.guest = L.body(st, v.id); } else { const m = Dy().mates(st, 6).sort((a, b) => b.chem - a.chem)[0]; Z.guest = Object.assign({}, m.look, { casual: { tee: '#3a6df0', pants: '#22222c' } }); } } catch (e) { console.warn('guest', e); } }
    if (se.talk) return C.sc.door ? doorNight(se) : needleNight(se);
    // ---- how the night starts
    if (se.mode === 'first') {
      const F = ST().first; await say(se.again ? F.pre2 : F.pre); if (!se.again) { const i = await ask(F.ask, '', F.o.map(o => ({ t: o[0] }))), o = F.o[i]; G().eff(st, { res: o[1] }); await say([o[2]]); } await say(F.post);
    } else if (C && C.sc) {
      Z.v = C.sc.v; if (C.id === 'rules') Z.wren = 0; await say(C.sc.pre); if (C.sc.o) { const i = await ask(C.sc.ask, '', C.sc.o.map(o => ({ t: o[0] }))), o = C.sc.o[i]; if (C.sc.v === 'wash' && i === 0) Z.sit = 1; chips(G().eff(st, o[1])); se.xq = o[1].q || 0; await say(o[2]); } if (Z.v !== 'room') { Z.v = 'room'; Z.sit = 0; await say([['nar', 'You go up. He threads the tape.']]); }
    } else await say([pick([['laz', 'Shoes off. Sit. I made some things.'], ['nar', 'The machine\'s already warm. So is he, a little, for once.'], ['laz', 'You\'re late. You\'re not late. I\'ve been here since noon.'], ['nar', 'The dryers are going downstairs. You can feel it in the floor before you hear it.'], ['laz', 'Don\'t say anything yet. Listen.']])]);
    // ---- 1. Laz plays you what he made
    let bi = 0; Z.off = 0;
    for (;;) {
      const b = se.beats[bi], Y = B().STYLES[b.s]; B().play(b, { id: 'bg' });
      const i = await ask('"' + b.nm + '"', Y.n + '. ' + Y.d + '.', [{ t: 'This one', d: 'You\'re already nodding' }, { t: 'Play me another one', d: 'He made ' + se.beats.length + ' of them' }], { top: '<div class="sx-q" style="color:#ffb347;font-size:16px;margin-bottom:-6px">Laz presses play</div>' }); if (!i) { se.beat = b; break; } bi = (bi + 1) % se.beats.length;
    }
    // ---- 2. what it's about
    const T = se.topics.map(k => G().topicInfo(st, k)); if (T.length > 1) { const i = await ask('"So what\'s on your mind?"', 'What\'s the song about?', T.map(x => ({ t: x.n, d: x.d }))); se.tp = T[i].k; const f = ST().T[se.tp].fit[se.beat.s]; await say([['laz', (f >= 2 ? ST().topicUp : f >= 0 ? ST().topicMid : ST().topicLow).replace(/^"|"$/g, '')]]); } else { se.tp = T[0].k; await say([['nar', 'You both know what this one\'s about.']]); }
    // ---- 3. the words
    const Q = G().sheet(se, se.tp), page = []; se.bars = [];
    const sheet = last => page.length || last ? `<div class="sx-w">${page.map(l => `<p class="${l[1] || ''}">${esc(l[0])}</p>`).join('')}${last || ''}</div>` : '';
    const react = s => pick(s >= 9 ? ST().barUp : s >= 5 ? ST().barMid : ST().barLow);
    let i = await ask('What does everybody sing back?', 'Pick your hook.', Q.hooks.map(h => ({ t: h.l[0], d: h.l[1] }))); se.hook = Q.hooks[i]; se.hook.l.forEach(l => page.push([l, 'hk'])); await say([react(se.hook.s)]);
    for (let n = 0; n < Q.bars.length; n++) {
      const b = Q.bars[n], used = []; for (;;) {
        const op = b.o.filter(o => used.indexOf(o.i) < 0); i = await ask(n ? 'What comes next?' : 'Now the verse. Finish the line.', '', op.map(o => ({ t: o.t })), { top: sheet(`<p class="g">${esc(b.a)}</p><p class="bl">...</p>`) }); const o = op[i], rx = react(o.s);
        if (se.scratch > 0 && op.length > 1) { const k = await ask(rx, '', [{ t: 'Leave it in' }, { t: 'Scratch that', d: 'You can take back ' + se.scratch + ' line' + (se.scratch > 1 ? 's' : '') + ' tonight' }], { top: sheet(`<p class="g">${esc(b.a)}</p><p>${esc(o.t)}</p>`) }); if (k) { se.scratch--; used.push(o.i); continue; } } else await say([rx]);
        se.bars.push({ bar: b.i, i: o.i, s: o.s }); page.push([b.a, 'g'], [o.t, '']); break;
      }
      // ---- something always happens
      if (n === 1) { const mo = se.mo, nm = se.names; if (mo.id === 'dark') Z.dark = 1; if (mo.id === 'mate' && !Z.guest) { const m = Dy().mates(st, 6).sort((a, c) => c.chem - a.chem)[0]; if (m) Z.guest = Object.assign({}, m.look, { casual: { tee: '#3a6df0', pants: '#22222c' } }); } i = await ask(G().fill(mo.t, nm), '', mo.o.map(o => ({ t: o[0] }))); chips(G().moment(st, se, i)); await say([mo.o[i][2]]); Z.dark = 0; }
    }
    // ---- 4. who's on it
    if (se.feat.length) { const nm = { wren: ['Wren', 'She already knows the hook. She learned it through the vent.'], mon: ['King Monarch', 'He took his shoes off. He\'s waiting.'], mate: [se.names.mate, 'He wrote it on a napkin. It\'s two napkins.'] }; i = await ask('Who\'s on it?', '', [{ t: 'Just you' }].concat(se.feat.map(k => ({ t: 'You and ' + nm[k][0], d: nm[k][1] })))); if (i) { se.ft = se.feat[i - 1]; if (se.ft === 'wren') Z.wren = 1; if (se.ft === 'mon') Z.mon = 1; } }
    // ---- 5. the performance
    const ly = page.map(l => l[0]);
    for (;;) {
      const k = Object.keys(G().SAY), lt = se.take[se.take.length - 1]; i = await ask(lt ? 'Take ' + (se.take.length + 1) + '. How do you do it?' : 'The red light\'s on. How do you do it?', lt && lt.hint ? lt.hint.replace(/"/g, '') : 'It\'s your song. Say it how it feels.', k.map(x => ({ t: G().SAY[x].n, d: G().SAY[x].d, i: lt && lt.how === x ? 'last time' : '' })));
      B().stop(true); await perform(se.beat, { vox: { fl: G().SAY[k[i]].fl, sd: se.sd % 9973 }, hi: se.ft === 'wren' }, ly, Z); const r = G().take(st, se, k[i]); if (P !== me) return; if (r.g === 'hi') { Z.win = 1; Z.up = 1; A.flash('#ffb347'); A.Snd.play('perfect'); }
      const body = r.line + (r.hint ? ' ' + r.hint : ''); i = await ask(r.g === 'hi' ? 'That\'s the one.' : r.g === 'mid' ? 'Not bad.' : 'Oof.', body + (r.tired ? ' ' + ST().tired : ''), [{ t: 'Keep it' }, { t: 'Run it back', d: 'He cuts to tape. This take is gone if you do.', no: st.player.energy < 6 ? 'You\'ve got nothing left tonight' : '' }]); Z.win = 0; Z.up = 0; if (!i) break;
    }
    // ---- 6. what's it called
    B().play(se.beat, { id: 'bg' }); se.title = await nameIt('What\'s it called?', G().titles(se)); if (P !== me) return;
    const r = G().finish(st, se); B().stop(); A.save(); if (A.renderTop) A.renderTop(); await say([r.verdict]); await result(r);
    if (se.mode === 'first') await firstEnd(r); if (C && C.show && M.f.save === 'show') await showNight(); if (C && C.tape) { const t = await order(); if (P !== me) return; if (t) await tapeOut(t); }
    done();
  }
  function done() { kill(); A.save(); A.refreshHub(); if (A.twSync) A.twSync(); if (HR.Phone) HR.Phone.refresh(); if (A.phoneBadge) A.phoneBadge(); }
  function nameIt(q, list) {
    const me = P; me.box.innerHTML = `<div class="sx-q">${esc(q)}</div>${list.map((t, i) => `<button class="sx-o" data-n="${i}">${esc(t)}</button>`).join('')}<input class="sx-in" maxlength="26" placeholder="Or write your own" autocomplete="off"><button class="sx-g gy" data-n="own">Use mine</button>`;
    return new Promise(ok => { const f = e => { const b = e.target.closest('[data-n]'); if (!b || P !== me) return; const own = me.box.querySelector('input').value.replace(/[<>{}]/g, '').trim(); if (b.dataset.n === 'own' && !own) { A.toast('Write something first', 'bad'); return; } me.box.removeEventListener('click', f); A.Snd.play('tap'); ok(b.dataset.n === 'own' ? own : list[+b.dataset.n]); }; me.box.addEventListener('click', f); });
  }
  // the song, sung: the words light up as they go by
  function perform(beat, o, ly, Z) {
    const me = P, barS = 60 / beat.bpm * 4, bars = clamp(2 * Math.round(10 / barS / 2), 2, 6), lines = ly.slice(0, 2).concat(ly.slice(-4)), len = bars * barS; Z.rec = 1; me.el.classList.add('rec');
    me.box.innerHTML = `<div class="sx-k">${lines.map(l => `<p>${l.split(' ').map(w => `<span>${esc(w)} </span>`).join('')}</p>`).join('')}<small>Tap to skip ahead</small></div>`; const ps = [...me.box.querySelectorAll('p')], t0 = performance.now(); me.box.scrollTop = 0;
    return new Promise(ok => {
      let end = false; const fin = () => { if (end) return; end = true; clearInterval(iv); B().stop(); if (P !== me) return; Z.rec = 0; me.el.classList.remove('rec'); ok(); };
      const iv = setInterval(() => { if (P !== me) return fin(); const u = (performance.now() - t0) / 1000 / len * lines.length, n = Math.floor(u); if (n >= lines.length) return fin(); ps.forEach((p, i) => { p.classList.toggle('on', i === n); const sp = p.children, k = i < n ? sp.length : i === n ? Math.ceil((u - n) * sp.length * 1.08) : 0; for (let j = 0; j < sp.length; j++) sp[j].className = j < k && i === n ? 'l' : ''; }); }, 60);
      B().play(beat, { vox: o.vox, id: 'take', bars: bars + 1 }); me.box.firstChild.addEventListener('click', () => { if (performance.now() - t0 > 500) fin(); });
    });
  }
  function button(html, label) { const me = P; me.box.innerHTML = html + `<button class="sx-g">${esc(label)}</button>`; me.box.scrollTop = 0; return new Promise(ok => me.box.querySelector('.sx-g:last-child').addEventListener('click', () => { if (P !== me) return; A.Snd.play('tap'); ok(); })); }
  function result(r) {
    const s = G().view(S(), r.song); if (r.q >= 74) { A.Snd.play('perfect'); P.Z.win = 1; P.Z.up = 1; }
    return button(`<div class="sx-r"><img class="sx-cv" src="${cover(s)}" alt=""><h2>${esc(s.t)}</h2><p><b>${esc(s.word)}</b> · ${esc(s.about)}${s.ft ? ' · with ' + esc(s.ft === 'mate' ? 'your teammate' : s.ft) : ''}</p>${X.chipsHTML(r.fx.concat(r.craft ? [{ k: 'xp', v: r.craft, t: 'Your pen +' + r.craft }] : []))}<p>${r.num || G().ensure(S()).num ? 'Laz will mix it tonight and text it to you.' : 'Laz keeps the tape.'}</p></div>`, 'Go home').then(() => { if (P) { P.Z.win = 0; P.Z.up = 0; } });
  }
  async function firstEnd(r) {
    const F = ST().first, h = hash(S().player.name + 'laz'); await say(r.num ? F.yes.slice(0, 2) : F.no); if (!r.num) return; A.Snd.play('perfect'); A.flash('#ffb347');
    await button(`<div class="sx-r"><h2>You got his number</h2><div class="sx-num"><small>Laz (the producer)</small>555-0${100 + h % 100}</div><p>He's in your Messages now. Text him, and plan studio nights the way you plan dates. Your songs are in the new Songs app.</p></div>`, 'Save it'); await say(F.yes.slice(2));
  }

  // ------------------------------------------------------------------ the big nights
  async function showNight() {
    const st = S(), W0 = ST().show, Z = P.Z, me = P; Z.v = 'wash'; Z.show = 1; Z.no = []; await say(W0.pre); const a = G().songs(st).sort((x, y) => y.q - x.q).slice(0, 5), order_ = a.slice().sort((x, y) => x.id - y.id), i = await ask('What do you open with?', 'Two hundred people and eleven dryers.', order_.map(s => ({ t: s.t, d: s.about }))), s = order_[i], L = G().lyrics(st, G().byId(st, s.id));
    await perform(s.beat, { vox: s.voice.vox }, L.hook.concat(...L.verse), Z); if (P !== me) return; const g = s.q >= 68 ? 'hi' : s.q >= 50 ? 'mid' : 'lo'; Z.win = g === 'hi'; B().play(s.beat, { id: 'bg' }); await say([W0[g]]); B().stop(); await say(W0.end[g === 'hi' ? 'hi' : 'lo']); chips(G().eff(st, g === 'hi' ? { fx: { fansP: 0.03, image: 1.5 }, buzz: 18, res: 6 } : { fx: { fansP: 0.008 }, buzz: 6, res: 4 })); Z.show = 0; Z.win = 0; Z.v = 'room'; A.save();
  }
  async function doorNight(se) {
    const st = S(), D = ST().door, Z = P.Z, me = P; await say(G().doorView(st)); const i = await ask(D.ask, '', D.o.map(o => ({ t: o[0] }))), o = D.o[i]; await say([o[2]]); const win = G().doorWin(st, o[1].d); Z.up = 0; if (!win) Z.mon = 1; await say(D[win ? 'win' : 'lose'].slice(0, 1)); Z.mon = 0; if (win) { A.Snd.play('perfect'); A.flash('#ffd23f'); } await say(D[win ? 'win' : 'lose'].slice(1)); if (P !== me) return;
    const r = G().finishTalk(st, se, win); A.save(); await button(`<div class="sx-r"><h2>${win ? 'He got his name back' : 'The room is still yours'}</h2>${X.chipsHTML(r.fx)}</div>`, 'Go home'); done();
  }
  async function needleNight(se) {
    const st = S(), D = ST().needle, Z = P.Z, me = P, M = G().ensure(st), T = M.tapes[M.tapes.length - 1], more = { tape: T ? T.t : 'The tape' }; await say(D.pre, more); const win = G().needleWin(st); if (win) { Z.win = 1; A.Snd.play('perfect'); A.flash('#ffd23f'); } else A.Snd.play('bad');
    await say(D[win ? 'win' : 'lose'], more); if (win) { const i = await ask(D.ask, '', D.o.map(o => ({ t: o[0] }))), o = D.o[i]; G().eff(st, o[1]); await say([o[2]]); } if (P !== me) return;
    const r = G().finishTalk(st, se, win); A.save(); await button(`<div class="sx-r"><h2>${win ? 'Tape of the year' : 'Next year'}</h2>${X.chipsHTML(r.fx)}<p>${win ? 'It goes on the shelf, next to the tea.' : 'Laz says he hates dusting anyway.'}</p></div>`, 'Go home'); done();
  }
  // ------------------------------------------------------------------ the tape: five songs, in an order
  function order() {
    const me = P, st = S(), a = G().tapeable(st).map(s => G().view(st, s)).sort((x, y) => y.q - x.q).slice(0, 14), on = []; if (a.length < 5) return Promise.resolve(null);
    return new Promise(ok => {
      const draw = () => { const y = me.box.scrollTop; me.box.innerHTML = `<div class="sx-q">Pick five, in order<small>Kick the door in with the first one. End it like you mean it. Don't let two in a row sound the same.</small></div>` + a.map(s => { const n = on.indexOf(s.id); return `<button class="so-r ${n >= 0 ? 'on' : ''}" data-s="${s.id}"><img src="${cover(s)}" alt=""><span style="min-width:0"><b>${esc(s.t)}</b><span>${esc(B().STYLES[s.beat.s].n)} · ${esc(s.about)}</span></span><em class="${n >= 0 ? 'n' : ''}">${n >= 0 ? n + 1 : esc(s.word)}</em></button>`; }).join('') + `<button class="sx-g ${on.length === 5 ? '' : 'off'}" data-go="1">${on.length === 5 ? 'That\'s the tape' : 5 - on.length + ' to go'}</button>`; me.box.scrollTop = y; };
      const f = async e => { if (P !== me) return; const b = e.target.closest('[data-s]'); if (b) { const id = +b.dataset.s, n = on.indexOf(id); if (n >= 0) on.splice(n, 1); else if (on.length < 5) on.push(id); A.Snd.play('tap'); return draw(); } if (e.target.closest('[data-go]') && on.length === 5) { me.box.removeEventListener('click', f); A.Snd.play('tap'); const l = ST().titles2, k = hash(st.season + ':' + st.music.id) % l.length, t = await nameIt('What\'s the tape called?', [0, 1, 2].map(i => l[(k + i * 3) % l.length])); ok(G().makeTape(st, on, t)); } };
      me.box.addEventListener('click', f); draw();
    });
  }
  function tapeOut(r) { A.save(); A.Snd.play('perfect'); A.flash('#ffb347'); P.Z.win = 1; return button(`<div class="sx-r"><img class="sx-cv" src="${cover({ id: r.t.id })}" alt=""><h2>${esc(r.t.t)}</h2><p><b>${G().words(r.t.q)}</b> · five songs, out now</p>${r.t.nt.map(n => `<p>${esc(n)}</p>`).join('')}${X.chipsHTML(r.fx)}</div>`, 'Go home'); }

  // ================================================================== it's out
  function dropSong(id, cb) {
    const st = S(), r = G().drop(st, id); if (!r) { if (cb) cb(); return; } const s = G().view(st, G().byId(st, id)); A.save(); if (A.renderTop) A.renderTop(); A.Snd.play(r.g === 'lo' ? 'bad' : 'perfect'); if (r.g === 'hi') A.flash('#ffb347');
    css(); A.modal({ title: '💿 ' + s.t.toUpperCase() + ' IS OUT', html: `<div class="sx-r" style="margin-bottom:12px"><img class="sx-cv" src="${cover(s)}" alt=""><div class="sx-rv">"${esc(r.rev[1])}"<b>${esc(r.rev[0])}</b></div><p>${Dy().bigN(s.now)} streams on day one${s.pos ? '. It\'s number ' + s.pos + ' on the chart' : ''}.</p>${r.her ? `<p style="color:#ff9ac8">${esc(r.her)} heard it. Check your messages.</p>` : ''}${X.chipsHTML(r.fx)}</div>`, buttons: [{ label: r.g === 'lo' ? 'WELL' : 'LET\'S GO', value: 1, cls: 'gold' }] }).then(() => { if (A.twSync) A.twSync(); if (A.phoneBadge) A.phoneBadge(); if (cb) cb(); });
  }

  // ================================================================== the Songs app
  let Q = null;
  function songs(cb) {
    css(); if (Q) Q.el.remove(); Q = { el: X.overlay('so', ''), cb, id: null }; Q.el.addEventListener('click', e => { const b = e.target.closest('[data-so]'); if (!b || !Q) return; const k = b.dataset.so, i = k.indexOf(':'), c = i < 0 ? k : k.slice(0, i), v = i < 0 ? '' : k.slice(i + 1); A.Snd.play('tap');
      if (c === 'close') { hushQ(); Q.el.remove(); const f = Q.cb; Q = null; if (f) f(); if (HR.Messages) HR.Messages.refresh(); } else if (c === 'back') { hushQ(); Q.id = null; list(); } else if (c === 's') { hushQ(); Q.id = +v; one(); } else if (c === 't') { Q.id = 't' + v; tape(+v); } else if (c === 'play') playQ(+v); else if (c === 'drop') { hushQ(); dropSong(+v, () => { if (Q && Q.id === +v) one(); }); } else if (c === 'tape') { hushQ(); Q.el.remove(); Q = null; makeOne(); } }); list();
  }
  const hushQ = () => { if (Q && Q.on) { Q.on = 0; B().stop(); } };
  function playQ(id) { if (Q.on === id) { hushQ(); return one(); } const s = G().byId(S(), id), me = Q; B().stop(); B().play(s.b, Object.assign({ bars: 16, id: 'song', onStop: () => { if (Q === me && Q.on === id) { Q.on = 0; if (Q.id === id) one(); } } }, G().voice(s))); Q.on = id; one(); }
  async function makeOne() { const me = openStage('room'), t = await order(); if (P !== me) return; if (t) await tapeOut(t); done(); }
  const STT = s => s.st === 'new' ? 'Laz is mixing it' : s.st === 'mix' ? 'Ready to drop' : s.st === 'held' ? 'On the shelf' : s.pos ? '#' + s.pos + ' on the chart' : s.peak ? 'Peaked at #' + s.peak : 'Out';
  function row(s) { return `<button class="so-r" data-so="s:${s.id}"><img src="${cover(s)}" alt=""><span style="min-width:0"><b>${esc(s.t)}</b><span>${esc(STT(s))}</span></span><em>${s.st === 'out' ? Dy().bigN(s.str) + '<br><span style="color:#c8b4a8;font-weight:500">streams</span>' : esc(s.word)}</em></button>`; }
  function list() {
    const st = S(), M = G().ensure(st), a = G().songs(st), nx = G().status(st), can = G().tapeable(st).length >= 5 && M.ch > 6 && !M.cold;
    Q.el.innerHTML = `<div class="so-h"><h2>Songs</h2></div><button class="btn ibtn x" data-so="close" aria-label="Close">✕</button><div class="so-b"><div class="so-n"><div><b>${Dy().bigN(M.stat.st)}</b>streams</div><div><b>${Dy().usd(M.wal)}</b>earned</div><div><b>${M.stat.s}</b>songs made</div></div>
      ${nx ? `<h3>Up next</h3><div class="so-ly" style="font-size:18px;padding:13px 16px">${esc(nx)}</div>` : ''}${can ? '<button class="sx-g" data-so="tape" style="margin-top:12px">Put a tape together<small>Five songs, in an order</small></button>' : ''}
      ${M.tapes.length ? `<h3>Tapes</h3>${M.tapes.slice().reverse().map(t => `<button class="so-r" data-so="t:${t.id}"><img src="${cover({ id: t.id })}" alt=""><span style="min-width:0"><b>${esc(t.t)}</b><span>Five songs · ${esc(G().words(t.q).toLowerCase())}</span></span><em>${Dy().bigN(t.str)}<br><span style="color:#c8b4a8;font-weight:500">streams</span></em></button>`).join('')}` : ''}
      <h3>${esc(G().name(st))}</h3>${a.map(row).join('') || '<div class="so-no">Nothing yet. Go see Laz.</div>'}</div>`;
  }
  function tape(id) { const st = S(), T = G().ensure(st).tapes.filter(t => t.id === id)[0]; if (!T) return list(); const a = T.ids.map(i => G().byId(st, i)).filter(Boolean).map(s => G().view(st, s)); Q.el.innerHTML = `<div class="so-h"><button data-so="back">‹</button><h2 style="font-size:26px">${esc(T.t)}</h2></div><div class="so-b"><img class="sx-cv" src="${cover({ id: T.id })}" alt=""><p style="text-align:center;font:500 18px/1.4 var(--bd);margin:14px 0">${T.nt.map(esc).join(' ')}</p>${a.map(row).join('')}</div>`; }
  function one() {
    const st = S(), s0 = G().byId(st, Q.id); if (!s0) { Q.id = null; return list(); } const s = G().view(st, s0), L = G().lyrics(st, s0), on = Q.on === s.id, old = Q.el.querySelector('.so-b'), y = old && Q.last === s.id ? old.scrollTop : 0; Q.last = s.id;
    Q.el.innerHTML = `<div class="so-h"><button data-so="back">‹</button></div><div class="so-b" style="display:flex;flex-direction:column;gap:12px"><img class="sx-cv" style="width:190px;height:190px" src="${cover(s)}" alt=""><div class="sx-r"><h2>${esc(s.t)}</h2><p>${esc(G().name(st))}${s.ft ? ' with ' + esc(s.ft === 'mate' ? s0.mt || 'a teammate' : s.ft) : ''} · ${esc(STT(s))}</p></div>
      <button class="sx-g" data-so="play:${s.id}">${on ? '■ Stop' : '▶ Play'}</button>${s.st === 'held' || s.st === 'mix' ? `<button class="sx-g gy" data-so="drop:${s.id}">Drop it</button>` : ''}
      ${s.st === 'out' ? `<div class="so-n"><div><b>${Dy().bigN(s.str)}</b>streams</div><div><b>${s.peak ? '#' + s.peak : '–'}</b>best on the chart</div><div><b>${Dy().usd(s.cash)}</b>earned</div></div>` : ''}${s.rev ? `<div class="sx-rv">"${esc(s.rev[1])}"<b>${esc(s.rev[0])}</b></div>` : ''}
      <div class="so-ly">${L.hook.map(l => `<p class="hk">${esc(l)}</p>`).join('')}${L.verse.map(v => `<p class="g">${esc(v[0])}</p><p>${esc(v[1])}</p>`).join('')}</div><p style="text-align:center;font:500 16px/1.3 var(--bd);color:#c8b4a8;margin:0">Produced and mixed by Laz</p></div>`; Q.el.querySelector('.so-b').scrollTop = y;
  }

  HR.Session = { init: (a, x) => { A = a; X = x; }, start, songs, dropSong, still, cover, _p: () => P };
})();
