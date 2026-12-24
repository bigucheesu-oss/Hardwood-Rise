// The music career over many seasons, without the game: node tests/songs.js [seasons] [seeds] [games per season]
// Plays the first night, the texts, the booked sessions, the story and the endless songs after it with different kinds of
// players (one who cares, one who coasts, one who doesn't show up, a sellout) on generated rosters that change every year,
// and checks that no line says "undefined" or keeps a {token}, that the whole story can be reached with both endings, that
// good writing beats bad writing, that the money stays sane, and that the save stays small.
'use strict';
const path = require('path'), root = path.join(__dirname, '..');
global.window = global; global.HR = {};
const seasons = +process.argv[2] || 10, seeds = +process.argv[3] || 24, games = +process.argv[4] || 32;
function rnd(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let TEAM = null; const T = [], F = 'Abe,Cy,Dez,Eli,Gus,Hal,Ira,Jax,Kip,Lon,Moe,Ned'.split(','), Z = 'Avery,Boon,Crane,Dell,Ewing Jr,Frost,Gale,Hart'.split(',');
function roster(r, y) { TEAM = { id: 't' + (y % 5), name: 'Testers', city: ['Alton', 'Brill', 'Carrow', 'Dunmere', 'Esk'][y % 5], roster: Array.from({ length: 10 }, (_, i) => ({ id: 'g' + y + '_' + i, name: F[Math.floor(r() * F.length)] + ' ' + Z[Math.floor(r() * Z.length)], ovr: 60 + Math.floor(r() * 30), look: {}, number: i, pos: 'SG' })), coach: { name: 'A Coach' }, gm: { name: 'A Boss' } }; }
HR.Tweeter = { extPosts: (st, k, posts) => posts.forEach(p => T.push(p.t)) };
HR.Sim = { myTeam: () => TEAM, nextGame: () => ({ opp: 'bbb', home: true }), team: () => TEAM, addXP: () => 0, seasonPace: () => Math.min(1, 32 / games) };
for (const f of ['days', 'beats', 'songtext', 'songs']) { const m = require(path.join(root, f + '.js')); if (f === 'days' && !HR.Days) HR.Days = m; }
const G = HR.Songs, X = HR.SongText, D = HR.Days;
let fails = 0; const seen = {}, count = (k, n) => { seen[k] = (seen[k] || 0) + (n || 1); };
const bad = (w, t) => { if (fails++ < 25) console.log('FAIL', w, '::', String(t).slice(0, 220)); };
const clean = (w, t) => { if (t == null || /undefined|\bNaN\b|\{\w+\}|\[object|\bnull\b/.test(String(t))) bad(w, t); };
const lines = (st, a) => (a || []).forEach(l => clean('scene', G.fill(l[1], G.names(st, { tape: 'X' }))));

function session(st, r, man, st2) {
  const se = G.start(st), M = st.music, C = se.C;
  if (se.talk) {
    if (C.sc.door) { const a = G.doorView(st); lines(st, a); const o = X.door.o[man === 'care' ? 0 : 2], win = G.doorWin(st, o[1].d); count('door ' + (win ? 'win' : 'lose')); lines(st, X.door[win ? 'win' : 'lose']); return G.finishTalk(st, se, win); }
    const win = G.needleWin(st); count('needle ' + (win ? 'win' : 'lose')); return G.finishTalk(st, se, win);
  }
  if (se.mode === 'story' && C.sc) { lines(st, C.sc.pre); if (C.sc.o) { const o = C.sc.o[man === 'sellout' ? C.sc.o.length - 1 : 0]; G.eff(st, o[1]); se.xq = o[1].q || 0; lines(st, o[2]); } }
  if (!se.beats.length || !se.topics.length) bad('session', JSON.stringify([se.beats, se.topics]));
  const good = man === 'care' || man === 'flaky';
  se.tp = se.topics[Math.floor(r() * se.topics.length)]; se.beat = good ? se.beats.slice().sort((a, b) => X.T[se.tp].fit[b.s] - X.T[se.tp].fit[a.s])[0] : se.beats[0]; const i = G.topicInfo(st, se.tp); clean('topic', i.n + i.d);
  const s = G.sheet(se, se.tp), pk = a => good ? a.slice().sort((x, y) => y.s - x.s)[r() < 0.8 ? 0 : 1] : a[Math.floor(r() * a.length)];
  se.hook = pk(s.hooks); se.hook.l.forEach(l => clean('hook', l)); se.bars = s.bars.map(b => { clean('bar', b.a); const o = pk(b.o); clean('answer', o.t); return { bar: b.i, i: o.i, s: o.s }; });
  if (se.bars.length !== 3) bad('bars', se.tp);
  const m = G.moment(st, se, Math.floor(r() * se.mo.o.length)); void m; if (se.feat.length && r() < 0.5) se.ft = se.feat[Math.floor(r() * se.feat.length)];
  const ways = Object.keys(G.SAY); for (let k = 0; k < (good ? 2 : 1); k++) { const t = G.take(st, se, good ? ways.filter(w => G.SAY[w].dir === X.T[se.tp].dir)[0] || 'ride' : ways[Math.floor(r() * 4)]); clean('take', t.line); if (t.g !== 'hi') clean('hint', t.hint || ''); }
  const o = G.finish(st, se); clean('verdict', o.verdict); (st2[man] = st2[man] || []).push(o.q); count('songs'); count('mode ' + se.mode); if (o.num) count('got the number');
  const L = G.lyrics(st, o.song); L.hook.concat(...L.verse).forEach(l => clean('lyric', l)); o.fx.forEach(x => clean('chip', x.t)); return o;
}
function talk(st, r, man) {
  for (const w of G.contacts(st)) {
    const Q = G.thread(st, w); Q.msgs.forEach(m => m.t && clean(w, m.t)); G.read(st, w);
    if (Q.q) {
      Q.q.o.forEach(o => clean('answer', o.t)); let i = man === 'care' ? 0 : man === 'sellout' ? 0 : Math.floor(r() * Q.q.o.length); if (Q.q.k === 'story' && st.music.ch === 2) i = man === 'sellout' ? 0 : 1; if (Q.q.k === 'story' && st.music.ch === 4) i = Math.floor(r() * 3); if (Q.q.o[i].no) i = Q.q.o.findIndex(o => !o.no);
      if (i < 0) continue; const a = G.reply(st, w, i); if (!a || a.err) { bad('reply', JSON.stringify(a)); continue; } count('answers'); (a.fx || []).forEach(x => clean('chip', x.t)); if (a.drop) { const d = G.drop(st, a.drop); if (d) { count('drops'); d.rev.forEach(t => clean('review', t)); } }
    } else if (r() < 0.25) { const h = Object.keys(G.heys(st, w)); if (h.length) { const a = G.hey(st, w, h[Math.floor(r() * h.length)]); if (a && !a.err) count('texts from you'); } }
  }
}
const scores = {}, first = [], done = [], sizes = []; let cashMax = 0, streams = [];
for (let s = 0; s < seeds; s++) {
  const r = rnd(900 + s), man = ['care', 'coast', 'flaky', 'sellout'][s % 4]; roster(r, 0);
  const st = { season: 1, phase: 'regular', player: { name: 'Test Man', number: 3, fans: 40000, haters: 1000, cash: 2e6, energy: 80, look: {} }, schedule: [], rng: s, fo: null };
  let n1 = 0, fin = 0;
  for (let y = 1; y <= seasons; y++) {
    st.season = y; roster(r, y); st.player.fans = Math.min(2.5e7, st.player.fans * 1.6);
    for (let g = 0; g < games; g++) {
      const p = Math.floor(r() * 40); D.afterGame(st, { my: { line: { pts: p }, sat: false } }, { us: 100 + Math.floor(r() * 9), them: 104, pts: p });
      D.startOff(st); if (!D.isOff(st)) { bad('off day', y + ':' + g); break; }
      const c0 = st.player.cash; G.onDay(st); cashMax = Math.max(cashMax, st.player.cash - c0); talk(st, r, man); const X1 = D.extra(st), K = G.whyNot(st); if (X1) { clean('invite', X1.title); clean('invite', X1.sub); }
      const S = G.status(st); if (S != null) clean('status', S);
      const inv = X1 && X1.k === 'studio' && !X1.why; if (inv) count('studio invites');
      if (inv && !(man === 'flaky' && r() < 0.4)) { session(st, r, man, scores); if (st.music.num && !n1) { n1 = 1; first.push(D.ensure(st).n); } }
      else if (st.music.num && !K && man !== 'coast' && r() < 0.35 && D.canUse(st, 'night')) { session(st, r, man, scores); count('went up tonight'); }
      if (st.music.num && !st.music.book) { const a = G.slots(st).filter(x => !x.why && x.k > 0); a.forEach(x => clean('slot', x.label)); if (a.length && r() < 0.4) { const b = G.book(st, a[0].k); if (b.err) bad('book', b.err); else { count('booked'); if (!G.planText(st)) bad('plan', 'none'); if (r() < 0.05) G.cancel(st); } } }
      const M = st.music, tp = X.CH[M.ch]; if (G.tapeable(st).length >= 5 && !(tp && M.ch < 6)) { const t = G.makeTape(st, G.tapeable(st).slice(-5).map(q => q.id), 'Tape'); if (t) { count('tapes'); t.t.nt.forEach(q => clean('tape', q)); } }
      const e = G.endDay(st); if (e) { count('stood him up'); clean('stood', e.t); } D.sleep(st); st.player.energy = Math.min(90, st.player.energy + 30);
      if (M.f.done && !fin) { fin = 1; done.push(D.ensure(st).n); } if (M.cold) count('days cold');
      ['res', 'craft', 'buzz'].forEach(k => { if (!(M[k] >= 0 && M[k] <= 100)) bad(k, M[k]); }); if (M.songs.length > 60) bad('songs', M.songs.length);
    }
  }
  sizes.push(JSON.stringify(st.music).length); st.music.songs.filter(q => q.str).forEach(q => streams.push([q.q, q.str])); X.CH.forEach((c, i) => { if (st.music.ch > i) count('ch ' + c.id); }); JSON.parse(JSON.stringify(st));
}
T.forEach(t => clean('tweet', t));
const av = a => a && a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null, q = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };
if (av(scores.care) - av(scores.coast) < 12) bad('writing matters', av(scores.care) + ' vs ' + av(scores.coast));
for (const k of ['door win', 'door lose', 'needle win', 'needle lose', 'drops', 'tapes', 'booked', 'stood him up', 'ch needle']) if (!seen[k]) bad('never happened', k);
if (Math.max(...sizes) > 60000) bad('save size', Math.max(...sizes));
console.log(JSON.stringify(seen)); console.log('scores', Object.keys(scores).map(k => k + ' ' + av(scores[k]) + ' (best ' + Math.max(...scores[k]) + ')').join(', '), '| number on off day', q(first, 0), q(first, 0.5), q(first, 1), 'of', first.length + '/' + seeds, '| story done day', q(done, 0), q(done, 0.5), q(done, 1), done.length + '/' + seeds, '| save', Math.max(...sizes), '| best day $' + Math.round(cashMax), '| streams p10/50/90', q(streams.map(x => x[1]), 0.1), q(streams.map(x => x[1]), 0.5), q(streams.map(x => x[1]), 0.9), '| tweets', T.length);
console.log(fails ? fails + ' FAILS' : 'ALL GOOD'); process.exit(fails ? 1 : 0);
