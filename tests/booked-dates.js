// The place you book is the place you go, first date or tenth, with any woman, in any season: node tests/booked-dates.js
// Generated casts, books a night ahead at every place, then goes on the night. Only four things may take the night over:
// she's out of town, she caught you, the baby is coming, or it's the wedding.
'use strict';
const path = require('path'), root = path.join(process.env.ROOT || path.join(__dirname, '..'));
global.window = global; global.HR = {}; HR.Tweeter = { extPosts() {} };
HR.Sim = { myTeam: () => null, nextGame: () => ({ week: 5, opp: 'b', home: true }), team: () => null, addXP: () => 0 };
HR.LoveGfx = { css: c => String(c), VENUES: {}, bodyLook: () => ({}) }; global.document = { createElement: () => ({ getContext: () => ({}) }) };
for (const f of ['days', 'figure', 'figdraw', 'dateplaces', 'lovetext', 'lovearcs', 'love', 'lovedates']) require(path.join(root, f + '.js'));
const L = HR.Love, D = HR.LoveDates, Y = HR.Days; let bad = 0; const ok = (c, t) => { if (!c && bad++ < 15) console.log('FAIL', t); };
const PLACES = ['couch', 'kitchen', 'drive', 'rooftop', 'sushi', 'bowling', 'arcade', 'fair', 'club', 'court', 'cafe', 'beach', 'gala', 'museum', 'gallery'], seen = {}, forced = {}; let first = 0, later = 0, hers = 0, turn = 0;
for (let s = 1; s <= 60; s++) {
  const st = { player: { name: 'T' + s, number: 1, cash: 9e6, fans: 9e6, fame: 60, energy: 100, age: 24, look: {} }, rng: s * 131, season: 1 + s % 9, phase: 'regular', schedule: [] };
  for (let g = 0; g < 60; g++) {
    Y.ensure(st); Y.startOff(st); st.player.energy = 100; st.player.cash = 9e6; st.days.last = { us: 101, them: 99, pts: 20 }; const N = st.days.ln, LL = L.ensure(st);
    L.list(st).forEach(v => { const q = L.thread(st, v.id).q; if (q) L.reply(st, v.id, g % q.o.length); });
    for (let i = 0; i < 12 && L.list(st).length < 4; i++) { const d = L.deck(st, 1); if (!d.cards.length || !d.left) break; L.swipe(st, d.cards[0].c.id, 'r'); }
    const b = LL.book.filter(x => x.n === N && LL.rels[x.id])[0];
    if (b && !D.why(st, b.id, 'night')) {
      const r = LL.rels[b.id], o = D.opts(st, b.id, 'night'), n0 = r.n, take = r.away || r.f.caught || r.born || r.f.engaged;
      if (o.force) { ok(take, 'took over: ' + o.force.n + ' instead of ' + b.v + ', date ' + n0); forced[o.force.n] = (forced[o.force.n] || 0) + 1; }
      ok(o.venues.some(x => x.v === b.v && x.plan), b.v + ' is not on the list on the night');
      const mode = turn++ % 3, sc = D.start(st, b.id, mode === 0 ? { w: 'night', v: b.v } : mode === 1 ? { w: 'night' } : { w: 'night', v: b.v, story: !!o.story });
      if (!o.force && mode < 2) { ok(sc.v === b.v, 'booked ' + b.v + ', got ' + sc.v + ' (date ' + n0 + ', ' + sc.k + ')'); ok(n0 || sc.k === 'first', 'a first date'); seen[b.v] = (seen[b.v] || 0) + 1; n0 ? later++ : first++; }
      if (!o.force && mode === 2 && !n0) { ok(sc.k === 'first' && sc.v === o.story.v, 'her idea'); hers++; }
      sc.steps.forEach(x => { ok(x.ch.length > 1, 'choices'); x.lines.forEach(l => ok(!/undefined|NaN|\{\w+\}/.test(l[1]), l[1])); });
      const pk = [], steps = sc.steps.slice(); for (let i = 0; i < steps.length; i++) { const x = steps[i], k = x.ch.map((c, j) => [c.no ? -99 : c.d, j]).sort((a, z) => z[0] - a[0])[0][1]; pk.push(k); if (x.ch[k].next) steps.splice(i + 1, 0, ...x.ch[k].next); }
      const res = D.end(st, pk); if (res.decide) L.decide(st, { post: false, keep: {} }); ok(!LL.rels[b.id] || LL.rels[b.id].n === n0 + 1, 'counted');
    }
    if (st.days.lday) { L.list(st).filter(v => !v.plan).slice(0, 1).forEach(v => L.invite(st, v.id, N + 1, 'night', PLACES[(s * 7 + g) % PLACES.length])); L.endDay(st, st.days); }
    st.days.off = 0; st.days.day += 2;
  }
}
console.log('first dates', first, 'later dates', later, 'her idea', hers, JSON.stringify(seen), 'taken over by', JSON.stringify(forced));
ok(first > 60 && later > 100 && hers > 20, 'enough dates'); PLACES.forEach(v => ok(seen[v], 'never went to ' + v));
console.log(bad ? bad + ' FAILED' : 'ALL GOOD'); process.exit(bad ? 1 : 0);
