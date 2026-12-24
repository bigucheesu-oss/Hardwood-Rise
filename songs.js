// Hardwood Rise — HR.Songs (v87, Shine: "make music making fully reworked and not just a button tapping mini game but an
// opportunity you can take with a storyline"). Your music career: the producer over the laundromat, the songs you make
// with him, what they do in the world, and the story of the room. No DOM: session.js draws the studio, messages.js the texts.
//   st.music = { met, num (he gave you his number), res (what he thinks of you 0-100), craft, buzz, songs, tapes, book (the
//   booked session { n, k }), th / q / un (texts), ch / cs / cn (the story: chapter, where it is, the off day it can go on) }
// Laz makes the beats and the mixes. You bring what it's about, the lines and the performance.
// Time is the off day (st.days.n), so it carries over seasons. Rules only: nothing here names a team or a player.
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var X = function () { return HR.SongText; }, Dy = function () { return HR.Days; }, S = function () { return HR.Sim; };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function R(M) { var x = (M.r = (M.r + 0x6D2B79F5) >>> 0), t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function pick(M, a) { return a[Math.floor(R(M) * a.length)]; }
  function chance(M, p) { return R(M) < p; }
  function first(n) { return String(n || '').split(' ')[0]; }
  function fill(t, m) { return String(t).replace(/\{(\w+)\}/g, function (a, k) { return m && m[k] != null ? m[k] : a; }); }
  function usd(n) { return Dy().usd(n); }
  function warn(e) { if (typeof console !== 'undefined') console.warn('songs', e); }

  // ------------------------------------------------------------------ state
  function ensure(st) {
    if (!st || !st.player) return null;
    var M = st.music;
    if (!M || M.v !== 1) M = st.music = { v: 1, r: hash((st.player.name || '') + ':songs:' + (st.rng || 0)), met: 0, num: 0, res: 40, craft: 8, buzz: 0, songs: [], tapes: [], id: 0, book: null, last: -9, th: {}, q: {}, un: {}, at: {}, tx: {}, ch: 0, cs: 'idle', cn: 0, f: {}, used: {}, op: {}, on: 0, wal: 0, avg: 0, prom: null, nb: null, nm: null, stat: { s: 0, sh: 0, st: 0 } };
    return M;
  }
  function N(st) { var D = Dy().ensure(st); return D ? D.n || 0 : 0; }
  function fresh(M, key, arr) {   // a line that hasn't been used until they all have
    var u = M.used[key] || [], a = arr.map(function (x, i) { return i; }).filter(function (i) { return u.indexOf(i) < 0; });
    if (!a.length) { u = []; a = arr.map(function (x, i) { return i; }); }
    var i = a[Math.floor(R(M) * a.length)]; u.push(i); M.used[key] = u; return arr[i];
  }
  function mateOf(st) { var a = []; try { a = Dy().mates(st, 6); } catch (e) { warn(e); } return a.slice().sort(function (x, y) { return y.chem - x.chem; })[0] || null; }
  function herOf(st) { var L = HR.Love; try { var v = L && L.rel ? L.rel(st) : null; return v && (v.gf || v.dates >= 2) ? v : null; } catch (e) { return null; } }
  function names(st, more) {
    var M = ensure(st), P = st.player, t = null, m = mateOf(st), h = herOf(st), o; try { t = S().myTeam(st); } catch (e) { t = null; }
    o = { me: first(P.name), name: M.nm || P.name, num: P.number, city: (t && t.city) || 'This city', team: (t && t.name) || 'the team', mate: m ? m.first : 'My man', her: h ? h.first : 'her', tgt: M.prom ? M.prom.t : target(M), adv: usd(advance(st)), song: '', star: M.star || 'Jaxon Reign' };
    for (var k in more || {}) o[k] = more[k]; return o;
  }
  function target(M) { return clamp(Math.round((M.avg || 12) * 1.2) + 2, 10, 45); }
  function advance(st) { return clamp(Math.round((150000 + Math.sqrt(+st.player.fans || 0) * 180) / 25000) * 25000, 150000, 900000); }

  // ------------------------------------------------------------------ texts
  // m: { f: 'h' them | 'm' you | 's' a note, t, n: off day, a: a song / { b: beat } you can play }
  function push(st, who, f, t, ex) {
    var M = ensure(st), a = M.th[who] || (M.th[who] = []), m = { f: f, t: t, n: N(st) }; for (var k in ex || {}) m[k] = ex[k];
    a.push(m); if (a.length > 44) a.splice(0, a.length - 44);
    if (f === 'h') M.un[who] = (M.un[who] || 0) + 1; st.msq = (st.msq || 0) + 1; M.at[who] = st.msq; return m;
  }
  function text(st, who, lines, more) { var m = names(st, more); (Array.isArray(lines) ? lines : [lines]).forEach(function (t) { push(st, who, 'h', fill(t, m)); }); }
  function ask(st, who, k, opts, ref) { ensure(st).q[who] = { k: k, n: N(st), ref: ref == null ? null : ref, o: opts }; }
  function contacts(st) { var M = ensure(st); return Object.keys(M.th).filter(function (w) { return M.th[w].length; }).sort(function (a, b) { return (M.at[b] || 0) - (M.at[a] || 0); }); }
  // the answers under a text: [{ t, w: a warning, cost }]
  function thread(st, who) {
    var M = ensure(st), q = M.q[who] || null, m; if (q) { m = names(st, q.more); }
    return { msgs: (M.th[who] || []).slice(), q: q ? { k: q.k, o: q.o.map(function (o) { var x = o[2] || {}, c = x.cost || (x.unadv ? M.adv || 0 : 0); return { t: fill(o[0], m), cost: c, no: c && (st.player.cash || 0) < c }; }) } : null };
  }
  function read(st, who) { delete ensure(st).un[who]; }
  function unread(st) { var M = ensure(st); return M ? Object.keys(M.un).filter(function (k) { return M.un[k]; }).length : 0; }
  function tweet(st, key, posts, more) {
    var m = names(st, more), P = Dy(); m.name = st.player.name;
    P.twPost(st, 'mus:' + N(st) + key, posts.map(function (p) { return { a: p[0], c: 'news', t: fill(p[1], m), k: 'fan', ab: ['me'], mag: p[2] || 1, rx: p[3] || null }; }));
  }
  // what an answer or a choice does
  function eff(st, x, out, more) {
    var M = ensure(st), k, fx = {}; out = out || {}; if (!x) return out;
    if (x.fx) for (k in x.fx) fx[k] = x.fx[k];
    if (x.cost) fx.cash = (fx.cash || 0) - x.cost; if (x.cash) fx.cash = (fx.cash || 0) + x.cash;
    if (x.adv) { M.adv = advance(st); fx.cash = (fx.cash || 0) + M.adv; } if (x.unadv && M.adv) { fx.cash = (fx.cash || 0) - M.adv; M.adv = 0; }
    if (x.payq) fx.cash = (fx.cash || 0) + pay(st, x.payq);
    if (x.chem) { var mt = mateOf(st); if (mt) { fx.chem = {}; fx.chem[mt.id] = x.chem; out.fx = (out.fx || []).concat([{ k: 'chem', v: x.chem, t: mt.first + (x.chem > 0 ? ' ▲' : ' ▼') }]); } }
    if (Object.keys(fx).length) { var fl = Dy().apply(st, fx, null, true); out.fx = (out.fx || []).concat(fl); }
    if (x.r || x.res) { var d = x.r || x.res; M.res = clamp(M.res + d, 0, 100); out.res = (out.res || 0) + d; }
    if (x.f) for (k in x.f) M.f[k] = x.f[k];
    if (x.craft) M.craft = clamp(M.craft + x.craft, 0, 100);
    if (x.buzz) M.buzz = clamp(M.buzz + x.buzz, 0, 100);
    if (x.prom) M.prom = { t: target(M), n: N(st) };
    if (x.meet) M.f.wren = 1;
    if (x.tw) tweet(st, 'x' + (x.tw[0][1] || '').length, x.tw, more);
    if (x.say) text(st, x.say[0], x.say[1], more);
    return out;
  }
  function pay(st, k) { return Math.round((20000 + Math.sqrt(+st.player.fans || 0) * (k === 2 ? 90 : 60)) / 5000) * 5000; }
  function reply(st, who, i) {
    var M = ensure(st), q = M.q[who], o = q && q.o[i], out = { d: 0 }; if (!o) return null;
    var x = o[2] || {}, more = q.more || {}, m = names(st, more), c = x.cost || (x.unadv ? M.adv || 0 : 0); if (c && (st.player.cash || 0) < c) return { err: 'You need ' + usd(c) + ' for that.' };
    push(st, who, 'm', fill(o[0], m)); delete M.q[who]; delete M.un[who];
    if (x.note) push(st, who, 's', x.note);
    (o[1] || []).forEach(function (t) { push(st, who, 'h', fill(t, m)); });
    eff(st, x, out, more);
    if (x.gamble) { var up = chance(M, clamp(0.25 + M.craft / 110, 0.25, 0.85)); text(st, who, x.gamble[up ? 1 : 2], more); eff(st, up ? { fx: { fansP: 0.02 }, buzz: 12, craft: 2 } : { fx: { haters: Math.max(60, Math.round((+st.player.fans || 0) * 0.002)) }, buzz: 3 }, out); }
    if (x.dropHeld) { var h = byId(st, q.ref); if (h && h.st !== 'out') out.drop = h.id; }
    if (x.song) { if (x.song === 'drop') out.drop = q.ref; else if (x.song === 'hold') { var s1 = byId(st, q.ref); if (s1) s1.st = 'held'; } else if (x.song === 'fix') { var s2 = byId(st, q.ref); if (s2) { s2.st = 'held'; s2.fx = 1; } } }
    if (q.k === 'story') { var C = X().CH[M.ch]; if (C && C.sc && (!C.when || C.when(ctx(st)))) { M.cs = 'go'; out.go = C.n; } else advance_(st); }
    delete M.un[who]; return out;
  }

  // you text first: one a day each
  function heys(st, who) { var M = ensure(st); if (who === 'laz') return M.cold ? { sorry: X().hey.sorry } : { line: X().hey.line, beat: X().hey.beat, care: X().hey.care, joke: X().hey.joke }; return who === 'wren' ? X().wrenHey : {}; }
  function hey(st, who, k) {
    var M = ensure(st), H = heys(st, who)[k], n = N(st), d = 1; if (!H) return null;
    if (M.q[who]) return { err: (X().who[who].name) + ' is waiting for an answer first.' };
    if (M.tx[who] === n) return { err: 'You already texted today. Let them breathe.' };
    if (k === 'sorry' && n - M.cold < 3) return { err: 'Too soon. Give him a few days.' };
    M.tx[who] = n; push(st, who, 'm', fresh(M, 'h:' + who + k, H.t));
    if (k === 'line') { var ok = chance(M, 0.45 + M.craft / 200); text(st, who, fresh(M, 'u:' + k + ok, ok ? H.up : H.lo)); M.craft = clamp(M.craft + (ok ? 1.5 : 0.8), 0, 100); M.pen = 1; push(st, who, 's', 'You walk in with a line ready: one extra do-over at your next session.'); d = ok ? 2 : 1; }
    else if (k === 'beat') { text(st, who, fresh(M, 'u:' + k, H.up)); var b = HR.Beats.make(hash(M.r + ':nb' + n)); b.nm = pick(M, X().beats); M.nb = b; push(st, who, 'h', '', { b: b }); }
    else if (k === 'sorry') { text(st, who, H.up); M.cold = 0; M.res = 25; return { d: 0, back: 1 }; }
    else text(st, who, fresh(M, 'u:' + who + k, H.up));
    if (who === 'laz') M.res = clamp(M.res + d, 0, 100); delete M.un[who]; return { d: who === 'laz' ? d : 0 };
  }

  // ------------------------------------------------------------------ booking the room
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function dayName(st, n) { var D = Dy().ensure(st), k = n - N(st); if (k <= 0) return D.off ? 'tonight' : 'today'; var w = WD[(D.day + (D.off ? k * 2 : k * 2 - 1) + 7000) % 7]; return (k * 2 >= 7 ? 'next ' : '') + w; }
  function rest(st) { return Math.max(0, ensure(st).last + 2 - N(st)); }   // he needs an off day to mix the last one
  function whyNot(st) {
    var M = ensure(st); if (!M.num) return 'You don\'t have his number'; if (M.cold) return 'Laz isn\'t answering'; if (!Dy().isOff(st)) return 'The room is for off days';
    if (rest(st)) return 'Laz is still mixing the last one'; if (!Dy().canUse(st, 'night')) return 'Your day is full'; if (st.player.energy < 8) return 'Too tired. Get some sleep'; return null;
  }
  // what's on the other nights: { k, label, who (a date you promised), night (your next date night) }
  function slots(st) {
    var M = ensure(st), D = Dy().ensure(st), L = HR.Love, out = [], n = N(st), k;
    for (k = 0; k <= 3; k++) {
      if (k === 0 && !D.off) continue;
      var dn = k === 0 ? (D.lday ? D.ln : null) : (D.lx != null && k === D.lx ? D.ln + 1 : null), at = null;
      if (dn != null && L) { try { at = L.plans(st).filter(function (p) { return p.n === dn; })[0] || null; } catch (e) { at = null; } }
      var w = k === 0 ? whyNot(st) : M.cold ? 'Laz isn\'t answering' : M.last + 2 - (n + k) > 0 ? 'Still mixing' : null, nm = dayName(st, n + k);
      out.push({ k: k, label: nm.charAt(0).toUpperCase() + nm.slice(1), why: w, who: at ? at.c.first : null, night: dn != null, mine: !!(M.book && M.book.n === n + k) });
    } return out;
  }
  // who comes with you: { k, n, d }. Your girl sits on the couch, a teammate gets a verse
  function guests(st) {
    var h = herOf(st), m = mateOf(st), a = [{ k: '', n: 'Just you', d: 'You, Laz and the dryers' }];
    if (h && !h.away && !h.mad) a.push({ k: 'her', n: h.first, d: 'She hears it first' }); if (m && m.chem >= 25) a.push({ k: 'mate', n: m.first, d: 'He\'s got a verse' }); return a;
  }
  function book(st, k, w) {
    var M = ensure(st), n = N(st) + k, s = slots(st).filter(function (x) { return x.k === k; })[0]; if (!s || s.why) return { err: s ? s.why : 'Not then' }; var g = guests(st).filter(function (x) { return x.k && x.k === w; })[0] || null; if (k === 0) { M.wi = g ? g.k : null; return { go: 1 }; }
    var d = dayName(st, n), had = M.book; M.book = { n: n }; if (g) M.book.w = g.k;
    push(st, 'laz', 'm', had ? 'Can we do ' + d + ' instead?' : pick(M, ['You free ' + d + '?', 'I need the room ' + d, 'Can I come up ' + d + '? I\'ve got something']));
    text(st, 'laz', fresh(M, 'book', X().txt.book), { day: d }); if (g) { push(st, 'laz', 'm', 'Cool if I bring ' + g.n + '?'); text(st, 'laz', g.k === 'her' ? pick(M, ['she can have the good chair', 'if she tells the truth about the songs she can come every time']) : pick(M, ['if he takes his shoes off', 'can he be quiet. ask him if he can be quiet'])); } push(st, 'laz', 'h', '', { c: { n: n, w: g ? g.n : undefined, d: d.charAt(0).toUpperCase() + d.slice(1) } }); delete M.un.laz;
    return { ok: 1, day: d, clash: s.who };
  }
  function cancel(st) { var M = ensure(st); if (!M.book) return null; M.book = null; push(st, 'laz', 'm', 'I can\'t make it. I\'m sorry. Another night?'); text(st, 'laz', X().txt.cancel); M.res = clamp(M.res - 2, 0, 100); delete M.un.laz; return { ok: 1 }; }
  function planText(st) { var M = ensure(st); if (!M || !M.book || M.book.n < N(st)) return null; var d = dayName(st, M.book.n); return d.charAt(0).toUpperCase() + d.slice(1); }
  // the off day's invite (HR.Days asks). booked: you said you'd be there
  function tonight(st) { var M = ensure(st); return M && M.num && M.book && M.book.n === N(st) ? { booked: 1 } : null; }
  function inviteW(st) {   // how much he wants you up there on a night you haven't booked
    var M = ensure(st), n = N(st); if (!M) return 0;
    if (!M.num) return n - M.last < 2 ? 0 : M.met ? 6 : n >= 4 ? 14 : 2;
    if (M.cold || M.book || rest(st) || st.player.energy < 12) return 0; return M.cs === 'go' ? 3 : 0.9;
  }

  // the card on the off day
  function invite(st, booked) {
    var M = ensure(st), C = chapter(st), out = { why: Dy().canUse(st, 'night') ? st.player.energy < 8 ? 'Too tired. Get some sleep' : null : 'Your day is full' };
    if (!M.num) { out.t = M.met ? 'The man over the laundromat has something new' : 'A producer sent you a beat'; out.s = M.met ? 'Go back up and try again.' : 'An address and a time. That\'s all it says.'; }
    else if (booked) { out.t = 'Studio with Laz'; out.s = C ? C.n + '. You told him you\'d be there.' : 'You told him you\'d be there.'; }
    else { out.t = C ? 'Laz needs you in the room' : 'Laz has the room open tonight'; out.s = C ? C.n + '.' : 'He made something. It needs a person on it.'; } return out;
  }

  // ------------------------------------------------------------------ the songs
  function byId(st, id) { var a = ensure(st).songs; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function lyrics(st, s) { var T = X().T[s.tp], m = { mate: s.mt, her: s.hn, city: s.ct }; return { hook: T.hooks[s.hk][0].map(function (l) { return fill(l, m); }), verse: s.br.map(function (b) { return [fill(T.bars[b[0]][0], m), fill(T.bars[b[0]][1][b[1]][0], m)]; }) }; }
  function words(q) { return q >= 86 ? 'CLASSIC' : q >= 74 ? 'A HIT' : q >= 62 ? 'GOOD' : q >= 48 ? 'DECENT' : 'ROUGH'; }
  function view(st, s) { var T = X().T[s.tp]; return { id: s.id, t: s.t, st: s.st, q: s.q, word: words(s.q), about: fill(T.n, { mate: s.mt }), topic: s.tp, beat: s.b, ft: s.ft ? X().who[s.ft] ? X().who[s.ft].name : s.ft : null, str: s.str || 0, now: s.nw || 0, pos: s.ps || null, peak: s.pk || null, cash: s.c || 0, rev: s.rv || null, fix: !!s.fx, tape: s.tape || null, voice: voice(s) }; }
  function voice(s) { return { vox: { fl: s.fl, sd: s.sd }, hi: s.ft === 'wren' ? { fl: 'sing', sd: s.sd + 5, hi: 1 } : null, mix: X().T[s.tp].mix }; }
  function songs(st) { return ensure(st).songs.map(function (s) { return view(st, s); }).reverse(); }

  // the night: what Laz has ready and what you've got to say. mode: 'first' | 'story' | 'new'
  function ctx(st) { var M = ensure(st); return { f: M.f, out: M.songs.filter(function (s) { return s.st === 'out'; }).length, songs: M.songs.length, tapes: M.tapes.length, prom: M.prom, res: M.res }; }
  function chapter(st) { var M = ensure(st); return M.num && M.cs === 'go' ? X().CH[M.ch] : null; }
  function start(st) {
    var M = ensure(st), D = Dy().ensure(st), C = chapter(st), T = X().T, sd = hash(M.r + ':' + N(st) + ':' + M.id), ks = Object.keys(HR.Beats.STYLES), i;
    var se = { sd: sd, mode: !M.num ? 'first' : C ? 'story' : 'new', again: !!M.met && !M.num, C: C, scratch: 1 + (M.pen ? 1 : 0), beats: [], topics: [], q: 0, take: [], feat: [] };
    if (C && C.sc && (C.sc.door || C.sc.needle)) { se.talk = 1; return se; }
    var forced = C && C.song && C.song.tp; ks.sort(function (a, b) { return hash(sd + a) - hash(sd + b); });
    if (forced) ks = ks.filter(function (k) { return T[forced].fit[k] >= 1; });
    if (M.nb) { var nb = M.nb; if (!forced || T[forced].fit[nb.s] >= 1) { se.beats.push(nb); ks = ks.filter(function (k) { return k !== nb.s; }); } }
    var nms = X().beats.slice().sort(function (a, b) { return hash(sd + 'n' + a) - hash(sd + 'n' + b); });
    for (i = 0; se.beats.length < 3 && i < ks.length; i++) { var b = HR.Beats.make(hash(sd + ':b' + i), ks[i]); b.nm = nms[i]; se.beats.push(b); }
    // what's on your mind: last night, who you're with, where you are
    var L = D.last, m = mateOf(st), h = herOf(st), cand = [], recent = M.songs.slice(-3).map(function (s) { return s.tp; });
    if (L && !L.sat) cand.push([L.us > L.them ? 'win' : 'loss', 9]);
    if (h) cand.push(['love', 6]); if (m && m.chem >= 40) cand.push(['mate', 4]);
    ['home', 'mom', 'money', 'haters', 'grind', 'city', 'party'].forEach(function (k) { cand.push([k, 1 + (k === 'haters' && (+st.player.haters || 0) > (+st.player.fans || 0) * 0.05 ? 2 : 0)]); });
    cand.forEach(function (c) { c[1] = c[1] * (recent.indexOf(c[0]) >= 0 ? 0.08 : 1) * (0.3 + (hash(sd + 't' + c[0]) % 1000) / 1000); });
    cand.sort(function (a, b) { return b[1] - a[1]; }); se.topics = forced ? [forced] : cand.slice(0, 4).map(function (c) { return c[0]; });
    if (M.f.wren && M.ch > 0) se.feat.push('wren'); if (M.f.mon && M.ch > 7) se.feat.push('mon'); if (M.f.matev && m) se.feat.push('mate');
    var mo = X().moments.filter(function (z) { return (!z.need || m) && M.mo !== z.id; }); se.mo = mo[hash(sd + 'mo') % mo.length];
    se.names = names(st); se.w = M.book && M.book.n === N(st) ? M.book.w || null : M.wi || null; M.wi = null; if (!guests(st).some(function (x) { return x.k === se.w; })) se.w = null;
    if (se.w === 'mate' && se.feat.indexOf('mate') < 0) se.feat.push('mate'); if (se.w === 'her' && !forced && se.topics.indexOf('love') < 0) se.topics[3] = 'love'; return se;
  }
  function topicInfo(st, k) { var T = X().T[k], m = names(st); return { k: k, n: fill(T.n, m), d: fill(T.d, m) }; }
  // the bars for this topic tonight: three of them, your three answers shuffled
  function sheet(se, k) {
    var T = X().T[k], ord = T.bars.map(function (b, i) { return i; }).sort(function (a, b) { return hash(se.sd + 'b' + a) - hash(se.sd + 'b' + b); }).slice(0, 3), sh = function (n, salt) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a.sort(function (x, y) { return hash(se.sd + salt + x) - hash(se.sd + salt + y); }); };
    return { hooks: sh(3, 'h' + k).map(function (i) { return { i: i, l: T.hooks[i][0].map(function (t) { return fill(t, se.names); }), s: T.hooks[i][1] }; }), bars: ord.map(function (i) { return { i: i, a: fill(T.bars[i][0], se.names), o: sh(3, 'o' + k + i).map(function (j) { return { i: j, t: fill(T.bars[i][1][j][0], se.names), s: T.bars[i][1][j][1] }; }) }; }) };
  }
  // how you say it: the voice you hear, and what the song wanted
  var SAY = { hard: { n: 'Go hard', d: 'Fast and loud. Leave nothing', fl: 'double', dir: 'hard' }, ride: { n: 'Ride it', d: 'Easy. Let the beat carry you', fl: 'pocket', dir: 'same' }, quiet: { n: 'Say it quiet', d: 'Like you\'re telling one person', fl: 'talk', dir: 'soft' }, sing: { n: 'Sing it', d: 'Hold the notes. Mean them', fl: 'sing', dir: 'soft' } };
  // one take. He cuts to tape, so only the last one counts. Your voice is best on two and three
  function take(st, se, how) {
    var M = ensure(st), i = se.take.length, H = SAY[how], T = X().T[se.tp], right = H.dir === T.dir;
    var v = 9 + (right ? 6 : H.dir === 'same' || T.dir === 'same' ? 2 : -2) + [0, 2, 2, -3, -7, -11][Math.min(i, 5)] + M.craft * 0.03 + (M.f.mach ? 1 : 0) + (R(M) * 2 - 1) * 6;
    v = clamp(v, 0, 22); var g = v >= 16 ? 'hi' : v >= 9 ? 'mid' : 'lo', hn = X().hint[T.dir];
    var r = { how: how, v: v, g: g, line: fresh(M, 'tk' + g, X().take[g]), hint: right ? (g === 'hi' ? null : X().hint.same[i % 2]) : hn[i % hn.length], tired: i >= 2, n: i + 1 };
    se.take.push(r); if (i > 0) st.player.energy = Math.max(0, st.player.energy - 2); return r;
  }
  function moment(st, se, i) { var o = se.mo.o[i], M = ensure(st); M.mo = se.mo.id; se.mq = o[1].q || 0; var x = o[1]; return eff(st, { r: x.r, chem: x.chem, fx: x.cash || x.en ? { cash: x.cash || 0, energy: x.en || 0 } : null }, {}); }
  function titles(se) { var T = X().T[se.tp], a = T.titles.slice(); return a.sort(function (x, y) { return hash(se.sd + x) - hash(se.sd + y); }).slice(0, 3); }
  function score(st, se) {
    var M = ensure(st), T = X().T[se.tp], t = se.take[se.take.length - 1];
    var bars = se.bars.reduce(function (a, b) { return a + b.s; }, 0) / 30, ft = se.ft === 'wren' ? 7 : se.ft === 'mon' ? 9 : se.ft === 'mate' ? Math.round((hash(se.sd + 'mt') % 9) - 3) : 0;
    return clamp(Math.round(3 + T.fit[se.beat.s] * 4 + se.hook.s + bars * 28 + (t ? t.v : 6) + (se.mq || 0) + (se.xq || 0) + ft * 0.8 + M.craft * 0.13 + (hash(se.sd + 'lk') % 7) - 3), 12, 100);
  }
  // the tape's cut. Returns the song and what he thought
  function finish(st, se) {
    var M = ensure(st), q = score(st, se), m = se.names, t = se.take[se.take.length - 1], D = Dy().ensure(st), out = { q: q, fx: [] }, prev = M.songs.length;
    var s = { id: ++M.id, t: String(se.title || titles(se)[0]).slice(0, 26), tp: se.tp, b: { s: se.beat.s, sd: se.beat.sd, bpm: se.beat.bpm, root: se.beat.root, nm: se.beat.nm }, hk: se.hook.i, br: se.bars.map(function (b) { return [b.bar, b.i]; }), fl: SAY[t ? t.how : 'ride'].fl, sd: se.sd % 9973, ft: se.ft || null, q: q, st: 'new', n: N(st), y: st.season };
    if (se.tp === 'mate') s.mt = m.mate; if (se.tp === 'city') s.ct = m.city; if (se.tp === 'love') { s.hn = m.her; var h = herOf(st); if (h) s.h = h.id; }
    M.songs.push(s); while (M.songs.length > 60) { var w = M.songs.filter(function (x) { return !x.tape && x.id !== s.id && x.st !== 'new'; }).sort(function (a, b) { return (a.str || 0) - (b.str || 0); })[0] || M.songs[0]; M.songs.splice(M.songs.indexOf(w), 1); }
    out.song = s; out.verdict = X().verdict.filter(function (v) { return q >= v[0]; })[0][1]; out.word = words(q);
    var c0 = M.craft; M.craft = clamp(M.craft + (3 + q / 25) * (1 - M.craft / 115), 0, 100); out.craft = Math.round(M.craft) - Math.round(c0);
    M.res = clamp(M.res + (q >= 74 ? 5 : q >= 58 ? 3 : q >= 44 ? 1 : -1), 0, 100);
    if (se.w === 'her') { var hw = herOf(st); if (hw) { try { HR.Love._.bump(st.love.rels[hw.id], q >= 60 ? 6 : 3); out.fx.push({ k: 'chem', v: 6, t: hw.first + ' ❤' }); } catch (e) { warn(e); } } }
    if (se.ft === 'mate') { M.f.matev = 0; eff(st, { chem: 8 }, out); } if (M.nb && se.beat.sd === M.nb.sd) M.nb = null; M.pen = 0;
    if (se.mode === 'first') { M.met = 1; out.num = q >= 52; if (out.num) { M.num = N(st) + 1; s.st = 'new'; M.cs = 'idle'; M.cn = 0; storyGo(st); } else s.st = 'held'; }
    out.first = !prev; spend(st, 8, out, 'Studio with Laz');
    if (se.mode === 'story') { out.story = storyEnd(st, se, s); } void D;
    M.stat.s++; return out;
  }
  function spend(st, en, out) {
    var M = ensure(st), D = Dy().ensure(st); M.last = N(st); if (M.book && M.book.n <= N(st)) M.book = null;
    Dy().useSlot(st, 'night'); D.used.studio = 1; Dy().exDone(st); out.fx = (out.fx || []).concat(Dy().apply(st, { energy: -en }));
  }
  // a night that's all talk (somebody at the door, the awards)
  function finishTalk(st, se, win, ch) { var M = ensure(st), out = { fx: [], win: win }; spend(st, 6, out); void ch; if (se.C.sc.door) { if (win) { M.f.won = 1; M.f.mon = 1; eff(st, { fx: { image: 2, fansP: 0.02, fame: 1 }, buzz: 20, res: 15 }, out); tweet(st, 'cr', [['tea', X().tw.credit[0], 2, 'song_big'], ['monarch', 'he made it. I was in the room. Laz Boone. put some respect on it 👑', 2, 'song_big']]); text(st, 'mon', ['it\'s monarch', 'if you two ever need a verse. I know a guy. it\'s me']); } else eff(st, { fx: { fansP: 0.005 }, res: 6 }, out); }
    else { if (win) { M.f.needle = 1; eff(st, { fx: { fansP: 0.05, fame: 3, image: 1.5 }, buzz: 25 }, out); tweet(st, 'nd', [['f:mestan', X().tw.won[0], 2.4, 'song_big']]); } text(st, 'laz', X().needle.after); }
    storyEnd(st, se); return out; }

  // the mix comes back the next off day. Then it's yours: out, or on the shelf
  function mixes(st) {
    var M = ensure(st), n = N(st); if (M.q.laz) return false; var s = M.songs.filter(function (x) { return x.st === 'new' && x.n < n; })[0]; if (!s) return false;
    s.st = 'mix'; var B = X().txt, g = s.q >= 74 ? 'hi' : s.q >= 52 ? 'mid' : 'lo'; text(st, 'laz', fresh(M, 'mix', B.mix)); push(st, 'laz', 'h', '', { a: s.id }); text(st, 'laz', B.mixQ[g]);
    ask(st, 'laz', 'mix', [['Drop it', [pick(M, B.drop)], { song: 'drop', res: 1 }], ['Hold on to it', [pick(M, B.hold)], { song: 'hold' }]], s.id); return true;
  }
  function posOf(d) { return d < 40000 ? null : clamp(Math.round(100 - 99 * Math.log(d / 40000) / Math.log(400)), 1, 100); }
  // it's out: the crowd decides
  function drop(st, id) {
    var M = ensure(st), s = byId(st, id), P = st.player, f = +P.fans || 0, out = { fx: [] }; if (!s || s.st === 'out') return null;
    if (M.q.laz && M.q.laz.k === 'mix' && M.q.laz.ref === id) { delete M.q.laz; delete M.un.laz; }   // dropped from the Songs app instead
    s.st = 'out'; s.o = N(st); s.oy = st.season; s.str = 0; s.c = 0; s.dy = 0; s.hot = chance(M, 0.03 + M.buzz / 900) ? 1 : 0;
    var n0 = N(st), busy = M.songs.filter(function (x) { return x !== s && x.st === 'out' && x.o > n0 - 8; }).length;   // a song every other night and people stop looking up
    s.pt = reach(st, s.q) / (1 + busy * 0.35) * (0.7 + R(M) * 0.7) * (s.hot ? 3.5 : 1) * (s.ft === 'mon' ? 1.8 : 1);
    var g = s.q >= 74 ? 'hi' : s.q >= 52 ? 'mid' : 'lo', k = (1 + M.buzz / 120) / (1 + busy * 0.6), tw = X().tw, more = { song: s.t };
    out.fx = Dy().apply(st, g === 'hi' ? { fansP: (0.018 + (s.q - 74) * 0.0016) * k } : g === 'mid' ? { fansP: 0.005 * k } : { haters: Math.max(60, f * 0.005) }); M.buzz = clamp(M.buzz + (s.q - 52) * 0.45, 0, 100);
    s.rv = pick(M, X().rev[g]).slice(); s.rx = 1; out.rev = s.rv; out.g = g;
    var rx = 'song_' + g, posts = [[g === 'lo' ? 'f:hater' : 'f:mestan', pick(M, s.tp === 'crown' ? (M.f.cruel ? tw.cruel : tw.diss) : tw[g]), g === 'hi' ? 2 : 1.4, s.tp === 'crown' ? 'song_big' : rx], ['laz', pick(M, tw.laz), 1, rx]]; if (s.ft === 'wren') posts.push(['wren', pick(M, tw.wren), 1, rx]);
    var mt = mateOf(st); if (mt && chance(M, 0.6)) posts.push(['p:' + mt.id, pick(M, tw.mate), 1, rx]); tweet(st, 'd' + s.id, posts, more);
    // the one it's about hears it too
    var L = HR.Love; if (s.h && L && L._ && L.view(st, s.h)) { try { var v = L.view(st, s.h), rl = st.love.rels[s.h]; L._.push(st, s.h, 'h', g === 'lo' ? 'I heard the song. "' + s.t + '". It\'s about me, isn\'t it. It\'s... I love that you tried.' : 'I heard "' + s.t + '". That\'s about me. You can\'t just DO that to a person.'); L._.bump(rl, g === 'hi' ? 9 : g === 'mid' ? 6 : 2); if (st.love.main && st.love.main !== s.h) L._.push(st, st.love.main, 'h', 'Who is "' + s.t + '" about?'), st.love.rels[st.love.main].sus = clamp((st.love.rels[st.love.main].sus || 0) + 22, 0, 100); out.her = v.first; } catch (e) { warn(e); } }
    if (s.tp === 'crown') { M.f.answered = 1; M.buzz = clamp(M.buzz + 12, 0, 100); }
    tick(st, s, out); return out;
  }
  function reach(st, q) { var f = +st.player.fans || 0, M = ensure(st); return Math.min(3e8, (30000 + f * 0.5 + f * M.buzz / 125) * Math.pow(10, (q - 55) / 30)); }
  function tick(st, s) {   // one off day of being out
    var d = s.pt * 0.3 * Math.pow(0.7, s.dy || 0), cash; s.dy = (s.dy || 0) + 1; if (d < 400) { s.nw = 0; s.ps = null; return 0; }
    var M = ensure(st); d = Math.round(d); s.str += d; s.nw = d; M.stat.st += d; s.ps = posOf(d); if (s.ps && (!s.pk || s.ps < s.pk)) s.pk = s.ps;
    cash = Math.round(d * (M.f.signed ? 0.0011 : 0.0026)); s.c = (s.c || 0) + cash; M.wal += cash; st.player.cash = Math.round((+st.player.cash || 0) + cash); return cash;
  }

  // ------------------------------------------------------------------ the tape: five songs in an order
  function tapeable(st) { return ensure(st).songs.filter(function (s) { return !s.tape && s.st !== 'mix' || (!s.tape && s.st === 'mix'); }); }
  function makeTape(st, ids, title) {
    var M = ensure(st), a = ids.map(function (i) { return byId(st, i); }).filter(Boolean); if (a.length < 5) return null;
    var FAST = { trap: 1, drill: 1, bounce: 1, house: 1, dembow: 1 }, avg = a.reduce(function (x, s) { return x + s.q; }, 0) / a.length, ks = {}, tp = {}, nt = [], b = 0; a.forEach(function (s) { ks[s.b.s] = 1; tp[s.tp] = 1; });
    if (FAST[a[0].b.s]) { b += 3; nt.push('It opens like a door getting kicked in.'); } else nt.push('It opens slow. Some people won\'t wait.');
    if (Object.keys(ks).length >= 3) { b += 3; nt.push('No two songs sound alike.'); } if (Object.keys(tp).length >= 5) b += 3; var z = a[a.length - 1]; if (!FAST[z.b.s] || z.tp === 'room') { b += 4; nt.push('It ends exactly where it should.'); } else nt.push('It ends like somebody turned off a TV.');
    var T = { id: ++M.id, t: String(title || 'Spin Cycle').slice(0, 26), ids: ids.slice(), q: clamp(Math.round(avg + b), 0, 100), n: N(st), y: st.season, str: 0, c: 0, dy: 0, nt: nt }; T.pt = reach(st, T.q) * 2.2 * (0.8 + R(M) * 0.5);
    a.forEach(function (s) { s.tape = T.id; if (s.st !== 'out') { s.st = 'out'; s.o = N(st); s.str = 0; s.c = 0; s.dy = 0; s.pt = reach(st, s.q) * 0.35; } }); if (M.q.laz && M.q.laz.k === 'mix') delete M.q.laz;
    M.tapes.push(T); if (M.tapes.length > 12) M.tapes.shift(); M.buzz = clamp(M.buzz + 14, 0, 100); tick(st, T);
    T.fx = null; var fx = Dy().apply(st, { fansP: T.q >= 74 ? 0.045 : T.q >= 60 ? 0.02 : 0.006 }); tweet(st, 'tp' + T.id, [['f:mestan', pick(M, X().tw.tape), 2, T.q >= 60 ? 'song_hi' : 'song_mid'], ['laz', 'the tape\'s out. "{song}". take your shoes off first.', 1.2, 'song_hi']], { song: T.t }); return { t: T, fx: fx };
  }

  // ------------------------------------------------------------------ the story
  function advance_(st) { var M = ensure(st), n = N(st); M.ch++; M.cs = 'idle'; for (;;) { var C = X().CH[M.ch]; if (C && C.skip && C.need && !C.need(ctx(st))) { M.ch++; continue; } break; } M.cn = n + (X().CH[M.ch] ? X().CH[M.ch].gap : 0); if (!X().CH[M.ch]) M.f.done = 1; }
  function storyGo(st) {
    var M = ensure(st), C = X().CH[M.ch], n = N(st); if (!C || !M.num || M.cold || M.cs !== 'idle' || n < M.cn) return false;
    if (C.skip && C.need && !C.need(ctx(st))) { advance_(st); return storyGo(st); }
    if ((C.need && !C.need(ctx(st))) || M.q[C.from]) return false;
    if (C.from === 'wren') M.f.wren = 1;
    if (C.tw) tweet(st, 'st' + M.ch, C.tw.map(function (t) { return [t[0], t[1], 2, 'song_beef']; }));
    text(st, C.from, C.m.concat(C.ask)); ask(st, C.from, 'story', C.o); M.cs = 'asked'; return true;
  }
  function storyEnd(st, se, s) {
    var M = ensure(st), C = se.C; if (!C) return null; if (C.id === 'answer' && s) s.beef = 1;
    if (C.id === 'rules' && M.f.wren) text(st, 'wren', ['hi this is wren from the folding', 'laz gave me your number. he said "for emergencies". i think you having a bad hook is an emergency']);
    advance_(st); return C.id;
  }
  // Monarch at the door: what he does depends on everything you did
  function doorView(st) { var M = ensure(st), T = X().door; return T[M.f.cruel ? 'cruel' : M.f.clean ? 'clean' : 'quiet'].concat(T.mid); }
  function doorWin(st, d) { var f = ensure(st).f, v = d + (f.loyal ? 2 : 0) + (f.proof ? 2 : 0) + (f.fight ? 1 : 0) + (f.tore ? 1 : 0) - (f.signed ? 3 : 0) - (f.cruel ? 3 : 0) + (f.clean || f.ans === 'quiet' || f.court ? 1 : 0) + (ensure(st).res >= 60 ? 1 : 0); return v >= 3; }
  function needleWin(st) { var M = ensure(st), T = M.tapes[M.tapes.length - 1]; return !!T && T.q + (M.f.won ? 8 : 0) + (M.f.sang ? 3 : 0) + (R(M) * 2 - 1) * 8 >= 72; }
  // {need: how many more songs, or null}: what the story is waiting on, in a line
  function status(st) {
    var M = ensure(st), C = X().CH[M.ch], n = N(st); if (!M.num) return null; if (M.cold) return 'He\'s not answering. Give it a few days, then say sorry.'; if (!C) return M.tapes.length ? 'Working on the next tape: ' + Math.min(5, tapeable(st).length) + ' of 5 songs' : null;
    if (M.cs === 'go') return 'Next in the room: ' + C.n; if (M.cs === 'asked') return X().who[C.from].name + ' is waiting on your answer';
    if (M.prom) return 'You told the world ' + M.prom.t + ' points, next game'; if (C.id === 'crown' && !ctx(st).out) return 'Drop your first song'; if (C.id === 'sold' && M.songs.length < 3) return 'Make ' + (3 - M.songs.length) + ' more'; if (C.id === 'tape' && M.songs.length < 5) return 'Make ' + (5 - M.songs.length) + ' more for a tape'; void n; return 'Keep making songs';
  }

  // ------------------------------------------------------------------ the calendar (HR.Days calls these)
  function onDay(st) {
    var M = ensure(st), n = N(st); if (!M) return; M.buzz = Math.max(0, M.buzz - 1.2);
    M.songs.concat(M.tapes).forEach(function (s) {
      if ((s.st !== 'out' && !s.ids) || s.o === n || s.n === n) return; var p0 = s.pk, c = tick(st, s); void c;
      if (!s.ids && s.ps === 1 && p0 !== 1) { text(st, 'laz', X().txt.one); tweet(st, 'n1' + s.id, [['f:mestan', pick(M, X().tw.num1), 2.4, 'song_big']], { song: s.t }); Dy().apply(st, { fansP: 0.03, fame: 2 }, null, true); }
      else if (!s.ids && s.dy === 2 && M.num) { if (s.ps && s.ps <= 25) text(st, 'laz', X().txt.big, { song: s.t }); else if (s.q < 48) text(st, 'laz', X().txt.flop, { song: s.t }); }
    });
    if (!M.num) return;
    Object.keys(M.q).forEach(function (w) { var q = M.q[w]; if (q.k === 'opp' && n - q.n >= 4) { delete M.q[w]; push(st, w, 's', 'You never answered.'); if (w === 'laz') M.res = clamp(M.res - 1, 0, 100); } });
    if (M.cold) return;
    if (M.book && M.book.n < n) M.book = null;
    if (M.book && M.book.n === n) text(st, 'laz', fresh(M, 'today', X().txt.today));
    if (mixes(st)) return; if (storyGo(st)) return;
    if (!M.q.laz && !M.q.wren && n - M.on >= 3 && M.ch > 1 && chance(M, 0.3 * Math.max(0.4, pace(st)) + 0.05) && opp(st)) { M.on = n; return; }
    if (n - Math.max(M.last, M.tx.laz || 0, M.ng || 0) >= 9 && !M.q.laz) { M.ng = n; text(st, 'laz', fresh(M, 'nudge', X().txt.nudge)); }
  }
  function pace(st) { var s = S(); try { return s && s.seasonPace ? s.seasonPace(st) : 1; } catch (e) { return 1; } }
  function opp(st) {
    var M = ensure(st), out = M.songs.filter(function (s) { return s.st === 'out'; }), best = out.slice().sort(function (a, b) { return b.str - a.str; })[0], held = M.songs.filter(function (s) { return s.st === 'held' && s.q >= 48; })[0], D = Dy().ensure(st);
    var ok = X().opp.filter(function (o) { if (M.op[o.id] != null && (o.id === 'machine' || o.id === 'audition' || st.season === M.op[o.id])) return false; if (o.need === 'out') return !!best; if (o.need === 'hit') return best && best.q >= 70; if (o.need === 'held') return !!held; if (o.need === 'mate') return !!mateOf(st) && !M.f.matev; if (o.need === 'wren') return !!M.th.wren; if (o.need === 'coach') return !!st.fo; return true; }); void D;
    if (!ok.length) return false; var o = pick(M, ok), sg = o.need === 'held' ? held : best; M.op[o.id] = st.season; if (o.need === 'hit') M.star = pick(M, ['Jaxon Reign', 'Mateo Sol']);
    if (o.from === 'wren') M.f.wren = 1;
    var more = { song: sg ? '"' + sg.t + '"' : 'it', pay: usd(pay(st, o.need === 'hit' ? 2 : 1)) }; text(st, o.from, o.m.concat(o.ask), more); ask(st, o.from, 'opp', o.o, sg ? sg.id : null); M.q[o.from].more = more; return true;
  }
  // you said you'd be there
  function endDay(st) {
    var M = ensure(st), n = N(st); if (!M || !M.book || M.book.n > n) return null; M.book = null; M.sb = (M.sb || 0) + 1; M.res = clamp(M.res - 13, 0, 100);
    text(st, 'laz', M.sb > 1 ? X().txt.stood2 : X().txt.stood); if (M.res < 12) { text(st, 'laz', X().txt.cold); M.cold = n; return { t: 'Laz waited until two. He\'s done waiting.' }; }
    return { t: 'You left Laz sitting in the studio. He waited until two.' };
  }
  function afterGame(st, night) {
    var M = st.music, my = night && night.my; if (!M || !my || my.sat || !my.line) return; var p = +my.line.pts || 0; M.avg = M.avg ? M.avg * 0.85 + p * 0.15 : p;
    if (M.prom) { var t = M.prom.t, ok = p >= t; M.prom = null; M.f.court = ok ? 1 : 0; text(st, 'laz', X().txt.court[ok ? 'yes' : 'no'], { pts: p, tgt: t }); eff(st, ok ? { fx: { fansP: 0.03, fame: 1 }, buzz: 16, res: 5 } : { fx: { haters: Math.max(60, (+st.player.fans || 0) * 0.002) }, buzz: 4 });
      tweet(st, 'pr', ok ? [['f:mestan', 'He said ' + t + '. He got ' + p + '. King Monarch deleted the song. DELETED it 😂🪑', 2, 'song_big'], ['monarch', 'whatever', 1.6, 'song_beef']] : [['monarch', p + ' lol. sit down 🪑', 1.8, 'song_beef']]); }
  }
  function name(st, t) { var M = ensure(st); if (t) M.nm = String(t).replace(/[<>&]/g, '').trim().slice(0, 22); return M.nm || st.player.name; }

  HR.Songs = { ensure: ensure, contacts: contacts, thread: thread, read: read, unread: unread, reply: reply, heys: heys, hey: hey, slots: slots, guests: guests, book: book, cancel: cancel, planText: planText, whyNot: whyNot, tonight: tonight, invite: invite, inviteW: inviteW, dayName: dayName,
    songs: songs, view: view, byId: byId, lyrics: lyrics, voice: voice, words: words, start: start, topicInfo: topicInfo, sheet: sheet, SAY: SAY, take: take, moment: moment, titles: titles, finish: finish, finishTalk: finishTalk, drop: drop, tapeable: tapeable, makeTape: makeTape,
    chapter: chapter, status: status, doorView: doorView, doorWin: doorWin, needleWin: needleWin, eff: eff, names: names, fill: fill, name: name, onDay: onDay, endDay: endDay, afterGame: afterGame, N: N };
})();
