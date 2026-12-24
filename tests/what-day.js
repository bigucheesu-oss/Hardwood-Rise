// What day is it: every day the game names has to be the day it happens on. node tests/what-day.js
// Lives through seasons of generated careers a day at a time, writes down every promise ("Tuesday, in 5 days") and checks it
// when the day comes: date nights, studio nights, and the week strip on the TODAY tab.
'use strict';
const path = require('path'), root = path.join(__dirname, '..');
global.window = global; global.HR = {}; HR.Tweeter = { extPosts() {} };
const next = st => st.schedule.filter(g => !g.played)[0] || null;
HR.Sim = { myTeam: () => null, nextGame: next, team: (st, id) => ({ id, abbr: id }), addXP: () => 0 };
HR.LoveGfx = { css: c => String(c), VENUES: {}, bodyLook: () => ({}) }; global.document = { createElement: () => ({ getContext: () => ({}) }) };
for (const f of ['days', 'figure', 'figdraw', 'dateplaces', 'lovetext', 'lovearcs', 'love', 'lovedates']) require(path.join(root, f + '.js'));
const L = HR.Love, Y = HR.Days; let bad = 0, dates = 0, nights = 0, studio = 0, cells = 0; const ok = (c, t) => { if (!c && bad++ < 15) console.log('FAIL', t); };
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
HR.Songs = { ensure: st => st.mu, afterGame() {}, onDay() {}, tonight: () => null, endDay() {}, inviteW: () => 0 };
for (let s = 1; s <= 25; s++) {
  const st = { player: { name: 'T' + s, number: 1, cash: 9e6, fans: 9e6, fame: 60, energy: 100, age: 24, look: {} }, rng: s * 71, season: 1, phase: 'regular', schedule: [], mu: { book: null } };
  for (let y = 1; y <= 4; y++) {
    st.season = y * 3; st.mu.book = null; st.schedule = Array.from({ length: 82 }, (_, i) => ({ opp: 'o' + (i * 7 + s) % 29, home: i % 2 === 0, played: false })); let D = Y.ensure(st), abs = D.day; const said = {}, sSaid = {}, strip = {};
    const look = () => {   // everything the game says today
      D = Y.ensure(st); ok(D.day === abs, 'the clock skipped: ' + D.day + ' / ' + abs); ok(Y.weekday(st) === WD[abs % 7], 'today'); const N = D.ln || 0;
      for (let k = 0; k <= 2; k++) { if (!k && !(D.off && D.lday)) continue; const d = Y.nightIn(st, N + k), w = L.dayName(st, N + k); (said[N + k] = said[N + k] || []).push(abs + d); ok(d === 0 ? w === 'today' : d === 1 ? w === 'tomorrow' : w.includes(WD[(abs + d) % 7]), 'night ' + w + ' in ' + d); ok(/^next /.test(w) === (d >= 7 && d < 14), w + ' in ' + d); }
      for (let k = D.off ? 0 : 1; k <= 3; k++) (sSaid[(D.n || 0) + k] = sSaid[(D.n || 0) + k] || []).push(abs + Y.offIn(st, k));
      L.plans(st).forEach(p => { dates++; const t = L.view(st, p.id).planText; ok(!/undefined|NaN/.test(t + p.inn), t); });
      Y.week(st, 9).forEach(x => { cells++; const k = abs + x.d; ok(x.wd === WD[k % 7], 'strip day'); (strip[k] = strip[k] || []).push([x.off, x.dn, x.opp && x.opp.id, x.date && x.date.id]); });
    };
    const check = () => { D = Y.ensure(st); if (D.off && D.lday) { nights++; (said[D.ln] || []).forEach(d => ok(d === abs, 'date night promised for day ' + d + ', came on ' + abs)); } if (D.off) { studio++; (sSaid[D.n] || []).forEach(d => ok(d === abs, 'studio off day ' + d + ' / ' + abs)); }
      (strip[abs] || []).forEach(x => { ok(x[0] === !!D.off, 'strip said off ' + x[0]); if (!x[0]) ok(!next(st) || x[2] === next(st).opp, 'strip opponent'); else ok((x[1] != null) === !!D.lday, 'strip date night'); }); };
    for (let g = 0; g < 82; g++) {
      look(); check(); st.schedule[g].played = true; Y.afterGame(st, null); abs++; if (!next(st)) break;
      check(); st.player.energy = 100;
      if (D.lday) { for (let i = 0; i < 8 && L.list(st).length < 3; i++) { const d = L.deck(st, 1); if (!d.cards.length || !d.left) break; L.swipe(st, d.cards[0].c.id, 'r'); } L.list(st).forEach((v, i) => { if (!v.plan) L.invite(st, v.id, D.ln + 1 + i % 2, 'night', 'couch'); }); }
      look(); Y.sleep(st); abs++;
    }
  }
}
console.log('date nights', nights, 'plans read', dates, 'off days', studio, 'strip days', cells); ok(nights > 1500 && dates > 1500, 'enough');
console.log(bad ? bad + ' FAILED' : 'ALL GOOD'); process.exit(bad ? 1 : 0);
