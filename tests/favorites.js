// v162 favorite players: node tests/favorites.js [seasons] [leagues]. About a third of every class grew up watching a great who plays like him, more of them
// commit to that player's school than would by chance, and the team he is known for has a small edge when they are pros. An older save gets them once.
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('child_process'), S = require('../sim.js'), C = require('../college.js'), M = require('../compare.js'), HL = require('../hall.js'), FO = require('../frontoffice.js');
const night = st => S.cmNight(st, { noSave: true, autoEnd: true }), Y = +process.argv[2] || 10, N = +process.argv[3] || 4;
if (process.argv[4] === 'run') {
  const st = S.cmNew({ seed: +process.argv[5], noSave: true }), o = { kids: 0, fav: 0, great: 0, like: 0, school: 0, went: 0, chance: 0, why: 0, most: 0, pros: 0, names: 0 }, seen = {}; C.tick(st);
  for (let y = 0; y < Y; y++) {
    // what the class looks like the day it is announced
    const hs = st.col.hs.slice(), G = {}; st.league.teams.forEach(t => t.roster.forEach(p => { G[p.id] = HL.points(p); })); st.league.ret.forEach(r => { G[r.id] = r.pts; }); const by = {};
    if (y > 2) { o.kids += hs.length; hs.filter(k => k.fav).forEach(k => { o.fav++; by[k.fav[0]] = (by[k.fav[0]] || 0) + 1; seen[k.fav[0]] = 1; if (G[k.fav[0]] >= 15) o.great++; if (k.fav[4]) { o.goat = (o.goat || 0) + 1; assert(Object.keys(G).filter(i => G[i] > G[k.fav[0]]).length < 3, 'one of the top three'); const e = M.pool(st).L.find(x => x.id === k.fav[0]); if (e && Math.abs('PGSGSFPFC'.indexOf(e.pos) - 'PGSGSFPFC'.indexOf(k.p)) > 2) o.other = (o.other || 0) + 1; } else { const a = M.against(st, k, 'hs', k.fav[0]); assert(a, 'he is on file'); o.like += a.pct; } assert(st.league.teams.some(t => t.id === k.fav[3]), 'a team ' + k.fav[3]); }); o.most = Math.max(o.most, Math.max(...Object.values(by)) / Object.values(by).reduce((a, b) => a + b, 0)); }
    for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night(st);
    if (y > 2) { const in0 = hs.filter(k => k.cm != null); in0.filter(k => k.fav && k.fav[2] >= 0).forEach(k => { const like = in0.filter(q => q !== k && (!q.fav || q.fav[2] !== k.fav[2]) && Math.abs(q.h - k.h) <= 1); o.school++; o.chance += like.filter(q => q.cm === k.fav[2]).length / Math.max(1, like.length); if (k.cm === k.fav[2]) { o.went++; if (k.why === 'idol') o.why++; } }); }
    S.cmOffseason(st);
  }
  st.league.teams.forEach(t => t.roster.forEach(p => { if (p.col && p.col.fav) { o.pros++; const v = S.loyaltyView(st, p.id); if (v.idol) o.names++; } })); o.idols = Object.keys(seen).length;
  // the pull itself: the same offer from two teams, with and without a favorite player
  const p = st.league.teams[0].roster.filter(q => q.col)[0], T = st.league.teams[7], f0 = p.col.fav; delete p.col.fav; const a = FO._utility(st, p, { tid: T.id, amt: 10000, yrs: 2 }); p.col.fav = ['gone', 'Some Great', 3, T.id]; const b = FO._utility(st, p, { tid: T.id, amt: 10000, yrs: 2 }); if (f0) p.col.fav = f0; else delete p.col.fav; o.pull = b / a - 1;
  p.col.fav = ['gone', 'Some Great', 3, T.id]; assert.equal(S.loyaltyView(st, p.id).idol, null, 'somebody who is not on file is not shown'); if (f0) p.col.fav = f0; else delete p.col.fav;
  // a save keeps them, and one from before gets them once
  const z = JSON.parse(JSON.stringify(st)); C.tick(z); assert.deepEqual(z.col.hs.map(k => k.fav), st.col.hs.map(k => k.fav)); z.col.hs.concat(z.col.pl).forEach(k => { delete k.fav; }); delete z.col.fv; C.tick(z); assert(z.col.hs.filter(k => k.fav).length > 20 && z.col.fv);
  console.log(JSON.stringify(o)); return;
}
{ // your own career: you can be somebody's favorite
  const st = S.newCareer({ seed: 11, name: 'Test Player', position: 'SG', noSave: true, draft: null }); C.tick(st); assert(st.col.hs.some(k => k.fav)); assert(!st.col.hs.some(k => k.fav && k.fav[0] === 'me'), 'not before you did anything');
}
Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => { const c = spawn(process.execPath, [__filename, Y, N, 'run', 3 + i * 7]); let o = '', e = ''; c.stdout.on('data', d => { o += d; }); c.stderr.on('data', d => { e += d; }); c.on('close', x => x ? no(new Error(e.slice(0, 1500))) : ok(JSON.parse(o))); }))).then(R => {
  const t = k => R.reduce((a, r) => a + r[k], 0), share = t('fav') / t('kids'), great = t('great') / t('fav'), went = t('went') / t('school'), luck = t('chance') / t('school');
  console.log(`${(share * 100).toFixed(0)}% of recruits have a favorite, ${(great * 100).toFixed(0)}% of those a great, ${(t('like') / (t('fav') - t('goat'))).toFixed(0)}% alike; ${(t('idols') / N).toFixed(0)} different idols a league, the biggest ${(Math.max(...R.map(r => r.most)) * 100).toFixed(0)}% of a class; ${(went * 100).toFixed(1)}% go to his school (${(luck * 100).toFixed(1)}% by chance), said so ${t('why')} of ${t('went')}; ${(t('pros') / N).toFixed(0)} pros a league have one; an offer from his team is worth ${(R[0].pull * 100).toFixed(1)}% more`);
  console.log(`${(t('goat') / t('fav') * 100).toFixed(0)}% love a top-three GOAT, ${(t('other') / t('goat') * 100).toFixed(0)}% of those play a position far from his`); assert(t('goat') / t('fav') > 0.25 && t('other') > 0);
  assert(share > 0.2 && share < 0.42); assert(great > 0.75, 'usually a great'); assert(went > luck * 2 && went < 0.4, 'a pull, not a rule'); R.forEach(r => { assert(r.pull > 0.01 && r.pull < 0.06, 'slightly'); assert(r.idols >= 6); assert(r.most < 0.6); }); console.log('ok');
}).catch(e => { console.error(e); process.exit(1); });
