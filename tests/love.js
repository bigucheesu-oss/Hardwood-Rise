// The dating life over many seasons, without the game: node tests/love.js [seasons] [seeds]
// Plays Findr, the texts, the date book and the dates with different kinds of men (a loyal one, a player, a careless one)
// against generated casts, and checks that nothing says "undefined" or leaves a {token}, that every chapter and storyline
// can be reached, that a save from before v72 carries over, and that the save stays small.
'use strict';
const path = require('path'), root = path.join(__dirname, '..');
global.window = global; global.HR = {};
const T = []; const TEAM = { id: 'aaa', name: 'Testers', primary: '#c00', secondary: '#fff', roster: [], coach: { name: 'Coach' } };
HR.Tweeter = { extPosts: (st, k, posts) => posts.forEach(p => T.push(p.t)) };
HR.Sim = { myTeam: () => TEAM, nextGame: () => ({ opp: 'bbb', home: true }), team: () => TEAM, addXP: () => 0 };
HR.LoveGfx = { css: c => String(c), VENUES: {}, bodyLook: () => ({}) };
global.document = { createElement: () => ({ getContext: () => ({}) }) };
for (const f of ['days', 'figure', 'figdraw', 'dateplaces', 'lovetext', 'lovearcs', 'love', 'lovedates']) require(path.join(root, f + '.js'));
if (!HR.Days) HR.Days = require(path.join(root, 'days.js'));
const L = HR.Love, D = HR.LoveDates, Days = HR.Days, seasons = +process.argv[2] || 8, seeds = +process.argv[3] || 12;
let fails = 0; const seen = {}, count = (k, n) => { seen[k] = (seen[k] || 0) + (n || 1); };
const bad = (w, t) => { if (fails++ < 25) console.log('FAIL', w, '::', String(t).slice(0, 220)); };
const clean = (w, t) => { if (t == null || /undefined|\bNaN\b|\{\w+\}|\[object|\bnull\b/.test(String(t))) bad(w, t); };
function rnd(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function newState(seed, fans) { return { player: { name: 'Marcus Test' + seed, number: 7, cash: 4e6, fans: fans, fame: 40, energy: 100, look: {} }, rng: seed, season: 1, phase: 'regular', schedule: [] }; }
function checkAll(st) {
  L.list(st).forEach(v => { ['label', 'heart', 'name', 'job', 'type'].forEach(k => clean('view.' + k, v[k])); const t = L.thread(st, v.id); t.msgs.forEach(m => { if (!m.p) clean('msg ' + v.c.pk, m.t); }); if (t.q) t.q.o.forEach(o => { clean('opt', o.t); o.a.forEach(x => clean('ans', x)); }); });
  L.plans(st).forEach(p => { clean('plan', p.day); if (!p.c) bad('plan', p); });
}
function goDate(st, id, w, r, kind) {
  const o = D.opts(st, id, w); if (!o || o.why) return null;
  clean('story', o.story ? o.story.n : 'x'); o.venues.forEach(v => clean('venue', v.n));
  const ok = o.venues.filter(v => v.ok), ring = o.propose && r() < 0.5 ? o.propose.filter(x => x.ok).slice(-1)[0] : null;
  const sc = D.start(st, id, { w, v: ok[Math.floor(r() * Math.min(4, ok.length))].v, story: r() < 0.9, ring: ring ? ring.i : null });
  if (!sc) { bad('no scene', id); return null; }
  count('k:' + sc.k); if (sc.second) count('second'); clean('title', sc.title); clean('place', sc.place);
  const picks = []; let steps = sc.steps.slice();
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]; if (!s.ch.length) bad('empty step', sc.k);
    s.lines.forEach(l => clean('line ' + sc.k, l[1])); s.ch.forEach(c => { clean('choice', c.t); if (!Number.isFinite(c.d)) bad('d', c.t); c.res.forEach(l => clean('res ' + sc.k, l[1])); });
    let best = 0; if (kind === 'loyal') { const ask = s.ch.findIndex(c => c.x && (c.x.gf || c.x.s || c.x.baby)); best = ask >= 0 ? ask : s.ch.map((c, k) => [c.d, k]).sort((a, b) => b[0] - a[0])[0][1]; if (sc.k === 'kids' && s.ch.length === 3 && !s.ch[0].next) best = 0; } else best = Math.floor(r() * s.ch.length);
    if (s.ch[best].no) best = s.ch.findIndex(c => !c.no); picks.push(best); if (s.ch[best].next) steps.splice(i + 1, 0, ...s.ch[best].next);
  }
  sc.bye.concat(sc.bad).forEach(l => clean('bye', l[1]));
  const res = D.end(st, picks); if (!res) { bad('no result', sc.k); return null; }
  res.ev.forEach(e => count('ev:' + e)); res.fx.forEach(f => clean('fx', f.t)); if (res.lost) count('lost:' + res.lost.why);
  if (res.decide) { const keep = {}; if (kind === 'player') res.decide.forEach(v => { keep[v.id] = r() < 0.8; }); const d = L.decide(st, { post: r() < 0.6, keep }); count('decide'); count('kept', d.kept.length); count('cut', d.cut.length); count('leftAtDecide', d.left.length); }
  return res;
}
function live(st, kind, r) {
  Days.ensure(st); Days.startOff(st); st.days.last = { us: 100 + Math.floor(r() * 20), them: 105, pts: Math.floor(r() * 40) }; st.player.energy = 100; checkAll(st);
  // answer texts
  L.list(st).concat(L.exes(st)).forEach(v => { if (kind === 'careless' && r() < 0.5) return; const q = L.thread(st, v.id).q; if (!q) return; count('q:' + q.k); let i = Math.floor(r() * q.o.length); if (kind === 'loyal') i = q.k === 'ex' ? 1 : 0; const x = L.reply(st, v.id, i); if (x && x.left) count('lost:text'); if (x && x.clash) count('clash'); });
  L.list(st).forEach(v => { if (r() < 0.4) { const h = L.hey(st, v.id, ['flirt', 'care', 'joke', 'pic'][Math.floor(r() * 4)]); if (h && !h.err) count('hey'); } if (r() < 0.12) { const g = L.gifts(st, v.id).filter(x => !x.why); if (g.length) { L.gift(st, v.id, g[Math.floor(r() * g.length)].k); count('gift'); } } });
  // swipe
  const have = L.list(st).length, want = kind === 'loyal' ? (L.ensure(st).main ? 0 : 2) : 5;
  for (let i = 0; i < 12 && L.list(st).length < want; i++) { const d = L.deck(st, 1); if (!d.cards.length || !d.left) break; d.cards[0].c.bio.split('\n').forEach(b => clean('bio', b)); const s = L.swipe(st, d.cards[0].c.id, 'r'); if (s.match) { count('match'); clean('opener', s.line); } } void have;
  // go out: v77 only on a date night, one date; the clock is st.days.ln
  const n0 = st.love.rels && Object.values(st.love.rels).reduce((a, x) => a + x.n, 0), ex = Days.extra(st); clean('extra', ex && ex.title + ex.sub); count('x:' + (ex ? ex.k : 'none'));
  if (ex && ex.k === 'date' && !st.days.lday) bad('date on a plain off day', ex.id);
  ['night'].forEach(w => { if (kind === 'careless' && r() < 0.6) return; const a = L.list(st).filter(v => !v.dated && !D.why(st, v.id, w)); if (!a.length) return; a.sort((x, y) => (y.plan && y.plan.n === st.days.ln ? 1 : 0) - (x.plan && x.plan.n === st.days.ln ? 1 : 0) || x.due - y.due); goDate(st, a[0].id, w, r, kind); });
  L.list(st).forEach(v => { if (!v.plan && r() < 0.15) { const x = L.invite(st, v.id, st.days.ln + 1 + Math.floor(r() * 2), 'night', v.c.fav[0]); count(x && x.ok ? 'invite' : 'inviteNo'); } else if (v.plan && r() < 0.03) L.cancelPlan(st, v.id); });
  if (kind === 'player' && r() < 0.05) L.event(st, 'club');
  let cs = 0; if (kind === 'player' && r() < 0.03) { L.courtsideDate(st, L.top(st)); cs = 1; }   // bringing her to a game you were invited to is fine on any day
  if (r() < 0.05) L.spark(st);
  checkAll(st);
  if (Object.values(st.love.rels).reduce((a, x) => a + x.n, 0) > n0 && !st.days.lday && !cs) bad('dated on a plain off day', st.days.day);
  const e = st.days.lday ? L.endDay(st, st.days) : null; if (e) { clean('morning', e.t); e.list.forEach(x => count('n:' + x.k)); }
  if (st.days.lday) L.tweetDay(st, st.days); L.afterGame(st, { key: 'g' + st.days.n + st.season, my: { sa: 101, sb: 99, line: { pts: 31 } } }); st.days.off = 0; st.days.day++; st.days.day++; checkAll(st);
}
if (process.argv[4]) { const st = newState(+process.argv[4], 900000), r = rnd(+process.argv[4]); for (let g = 0; g < 60; g++) live(st, 'player', r); L.list(st).slice(0, 4).forEach(v => { console.log('\n=== ' + v.name, v.c.age, v.job, '|', v.type, '|', v.label, v.chem, v.heart, v.dueText || v.planText, '|', v.c.bio); L.thread(st, v.id).msgs.forEach(m => console.log((m.f === 'h' ? '  ' : m.f === 'm' ? '                    ME ' : '      -- ') + (m.p ? '[photo]' : m.t))); }); process.exit(); }
let maxKB = 0; const arcs = {}, perKind = {}, out = {};
for (const kind of ['loyal', 'player', 'careless']) for (let s = 1; s <= seeds; s++) {
  const st = newState(s * 977, [50000, 900000, 9000000][s % 3]), r = rnd(s * 31 + kind.length); let mains = 0;
  for (let y = 1; y <= seasons; y++) { st.season = y; for (let g = 0; g < 82; g++) live(st, kind, r); const LL = st.love; if (LL.main) mains++; maxKB = Math.max(maxKB, JSON.stringify(LL).length / 1024); }
  Object.values(st.love.rels).concat(Object.values(st.love.ex).map(x => x.sv).filter(Boolean)).forEach((x) => { ['j', 'p'].forEach(w => { const a = x.arc && x.arc[w]; if (a && a.end) count('arcEnd:' + a.end); }); });
  L.cast(st).forEach(c => { arcs[c.aj] = (arcs[c.aj] || 0) + 1; arcs[c.ap] = (arcs[c.ap] || 0) + 1; perKind[c.pk] = (perKind[c.pk] || 0) + 1; clean('cast', c.name + c.bio); });
  out[kind] = out[kind] || { mains: 0, dates: 0, ex: 0, wed: 0, kids: 0, rels: 0 }; const o = out[kind]; o.mains += mains; o.dates += st.love.stat.d; o.ex += Object.keys(st.love.ex).length; o.kids += st.love.kids.length; o.rels += Object.keys(st.love.rels).length; const m = st.love.main && st.love.rels[st.love.main]; if (m && m.f.married) o.wed++;
}
T.forEach(t => clean('tweet', t));
// an old save (v1), in love and engaged
{ const st = newState(5, 900000); st.days = null; Days.ensure(st); st.days.n = 30; st.days.ln = null; Days.ensure(st); if (st.days.ln !== 30) bad('clock', st.days.ln); st.love = { v: 1, seed: 12345, r: 777, seen: { c4: 3 }, liked: { c9: 11 }, spark: {}, sw: 4, swDay: 30, sup: 0, gold: 1, rel: { id: 'c8', since: 9, sinceN: 6, chem: 81, n: 11, f: { gf: 1, pub: 1, engaged: 1, moved: 1, meKids: 'yes' }, last: 55, lastN: 29, step: 'engaged', ch: { drama: 1, kids: 1, family: 1, trip: 1 }, engN: 10, hist: [] }, ex: ['c2', 'c3'], deck: 0, texted: 29, hist: [], kids: [], stat: { sw: 40, m: 3, d: 14 } };
  const v = L.rel(st); if (!v || v.id !== 'c8' || !v.engaged || !v.gf || v.chem !== 81) bad('migrate', JSON.stringify(v)); if (!st.love.gold || !st.love.ex.c2) bad('migrate2', '');
  const r = rnd(4); for (let g = 0; g < 80; g++) live(st, 'loyal', r); const w = st.love.main && st.love.rels[st.love.main]; if (!w || !w.f.married) bad('old save never married', JSON.stringify(w && w.f)); }
console.log(JSON.stringify(out)); console.log(Object.keys(seen).sort().map(k => k + ' ' + seen[k]).join(', '));
console.log('personalities', JSON.stringify(perKind)); console.log('storylines', JSON.stringify(arcs)); console.log('largest love save', maxKB.toFixed(1) + ' KB', 'tweets', T.length);
['k:first', 'k:paps', 'k:ask', 'k:arc', 'k:life', 'k:drama', 'k:kids', 'k:family', 'k:trip', 'k:caught', 'k:wedding', 'k:baby', 'k:born', 'k:propose', 'k:phone', 'second', 'ev:gf', 'ev:engaged', 'ev:declined', 'ev:married', 'ev:baby', 'ev:open', 'q:jeal', 'q:caught', 'q:findr', 'q:ult', 'q:ex', 'q:side', 'q:gf', 'q:arc', 'q:date', 'clash', 'n:stood', 'n:split', 'arcEnd:w', 'arcEnd:l', 'kept', 'cut'].forEach(k => { if (!seen[k]) bad('never happened', k); });
console.log(fails ? fails + ' FAILURES' : 'OK'); process.exit(fails ? 1 : 0);
