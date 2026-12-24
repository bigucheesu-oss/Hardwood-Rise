// v88: who is worth dating for what, on generated casts from many careers and seasons: node tests/late-nights.js
// The curviest women are usually less known and worth more in your next game; the famous ones pay off in fans and money.
// Nothing here knows a name: it is all build, job and fame.
'use strict';
const path = require('path'), root = path.join(__dirname, '..');
global.window = global; global.HR = {}; HR.Tweeter = { extPosts() {} };
HR.Sim = { myTeam: () => null, nextGame: () => ({ week: 5, opp: 'b', home: true }), team: () => null, addXP: () => 0 };
HR.LoveGfx = { css: c => String(c), VENUES: {}, bodyLook: () => ({}) }; global.document = { createElement: () => ({ getContext: () => ({}) }) };
for (const f of ['days', 'figure', 'figdraw', 'dateplaces', 'lovetext', 'lovearcs', 'love', 'lovedates']) require(path.join(root, f + '.js'));
const L = HR.Love, D = HR.LoveDates, Y = HR.Days; let bad = 0; const ok = (c, t) => { if (!c) { bad++; console.log('FAIL', t); } };
const by = {}, avg = a => a.reduce((x, y) => x + y, 0) / a.length;
for (let s = 1; s <= 80; s++) for (const se of [1, 9]) {
  const st = { player: { name: 'T' + s, number: 1, cash: 1e6, fans: 5e5, fame: 30, energy: 90, look: {} }, rng: s, season: 1, phase: 'regular', schedule: [] }; L.ensure(st); st.season = se;
  L.cast(st).forEach(c => { if (se > 1 && !c.co) return; const b = by[c.lk.body] = by[c.lk.body] || { f: [], e: [], c: [] }, k = L.sparkOf(c); b.f.push(c.fame); b.e.push(k.e); b.c.push(k.c); ok(c.fame >= 0 && c.fame <= 100 && c.worth > 0 && c.fol > 0 && !/NaN|undefined/.test(c.bio), 'cast ' + c.name); });
}
Object.keys(by).forEach(k => console.log(k, 'fame', avg(by[k].f).toFixed(0), 'energy', avg(by[k].e).toFixed(1), 'composure', avg(by[k].c).toFixed(1), 'of', by[k].f.length));
['curvy', 'plus'].forEach(a => ['petite', 'slim', 'athletic', 'hourglass'].forEach(b => { ok(avg(by[a].f) < avg(by[b].f), a + ' less known than ' + b); ok(avg(by[a].e) > avg(by[b].e), a + ' more energy than ' + b); ok(avg(by[a].c) > avg(by[b].c), a + ' more composure than ' + b); }));
ok(by.curvy.f.some(f => f >= 75), 'there are exceptions');
function career(want) {
  const o = { S: 0, n: 0, late: 0, e: 0, fans: 0, cash: 0 };
  for (let s = 1; s <= 12; s++) {
    const st = { player: { name: 'T' + s, number: 1, cash: 5e6, fans: 9e5, fame: 40, energy: 100, age: 20, look: {} }, rng: s * 77, season: 1, phase: 'regular', schedule: [] };
    for (let y = 1; y <= 5; y++) { st.season = y; o.S++; for (let g = 0; g < 32; g++) {
      Y.ensure(st); Y.startOff(st); st.player.energy = 100; st.days.last = { us: 101, them: 99, pts: 20 };
      L.list(st).forEach(v => { const q = L.thread(st, v.id).q; if (q) { let b = 0; q.o.forEach((x, i) => { if (v.c.likes.includes(x.g)) b = i; }); L.reply(st, v.id, b); } else L.hey(st, v.id, 'care'); });
      if (!L.list(st).length) for (let i = 0; i < 15; i++) { const d = L.deck(st, 1); if (!d.cards.length || !d.left) break; const c = d.cards[0].c; if (L.swipe(st, c.id, (want === 'famous' ? c.fame >= 45 : L.sparkOf(c).lv >= 4) ? 'r' : 'l').match) break; }
      const v = L.list(st)[0];
      if (v && !D.why(st, v.id, 'night')) {
        const was = L.lateOk(st, v.id, 'couch'), c0 = st.player.cash, f0 = st.player.fans, sc = D.start(st, v.id, { w: 'night', v: v.dates % 2 ? 'couch' : 'drive', story: g % 2 === 1 }), pk = [], steps = sc.steps.slice(); o.n++; st.glow = null;
        ok(!steps.some(s2 => s2.ch.some(c => c.x && c.x.late)) || was, 'a late night was offered too early');
        for (let i = 0; i < steps.length; i++) { const s2 = steps[i]; let b = s2.ch.findIndex(c => c.x && (c.x.late || c.x.gf)); if (b < 0) b = s2.ch.map((c, k) => [c.no ? -99 : c.d, k]).sort((a, z) => z[0] - a[0])[0][1]; pk.push(b); if (s2.ch[b].next) steps.splice(i + 1, 0, ...s2.ch[b].next); }
        const r = D.end(st, pk); if (r.ev.includes('late')) { o.late++; o.e += st.glow.e; ok(st.glow.k === st.season + ':regular:5', 'glow key'); ok(!L.lateOk(st, v.id, 'couch'), 'two nights running'); } else ok(!st.glow, 'glow without a late night');
        r.fx.concat((r.more || []).map(t => ({ t }))).forEach(f => ok(!/NaN|undefined/.test(f.t), f.t)); if (r.decide) L.decide(st, { post: true, keep: {} }); o.fans += st.player.fans - f0; o.cash += st.player.cash - c0; st.player.fans = 9e5;
      }
      if (st.days.lday) L.endDay(st, st.days); st.days.off = 0; st.days.day += 2;
    } }
  }
  console.log(want + ': a season has', (o.n / o.S).toFixed(1), 'dates,', (o.late / o.S).toFixed(1), 'late nights at', (o.e / o.late).toFixed(1), 'energy, fans', Math.round(o.fans / o.S), 'cash', Math.round(o.cash / o.S)); return o;
}
const A = career('famous'), B = career('spark');
ok(A.fans > B.fans * 1.3 && A.cash > B.cash, 'status pays'); ok(B.e / B.late > A.e / A.late * 1.4, 'spark pays'); ok(B.late / B.S >= 1.5 && B.late / B.S <= 8, 'late nights a season');
{ const st = { player: { name: 'K', age: 17, look: {}, energy: 90 }, rng: 3, season: 1, phase: 'regular', schedule: [] }; L.ensure(st); L.cast(st).forEach(c => ok(c.age >= 21, 'everybody is an adult')); const id = L.cast(st)[0].id; st.love.rels[id] = { id, chem: 90, n: 6, f: {}, ch: {} }; ok(!L.lateOk(st, id, 'couch'), 'you have to be an adult too'); st.player.age = 22; ok(L.lateOk(st, id, 'couch'), 'offered'); }
console.log(bad ? bad + ' FAILED' : 'ALL GOOD'); process.exit(bad ? 1 : 0);
