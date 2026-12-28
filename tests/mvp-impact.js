// v157 plus-minus and defense in the MVP vote: node tests/mvp-impact.js [summers ahead]. Two men with the same stats on the same team: the better defender and
// the better plus-minus come out ahead, by their share of the vote and no more. In a new league and in one full of generated players.
'use strict';
const assert = require('node:assert/strict'), S = require('../sim.js'), V = S.AWARD_VOTE;
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const PM = S.STAT_KEYS.indexOf('pm'), copy = x => JSON.parse(JSON.stringify(x));
const check = st => {
  for (let i = 0; i < 60; i++) S.cmNight(st, { noSave: true });
  const first = S.mvpLadder(st)[0], t = st.league.teams.find(x => x.id === first.tid), a = S.findPlayer(st, first.id), b = t.roster.find(p => p !== a), best = S.mvpBoard(st);
  const v = id => S.mvpBoard(st).find(x => x.id === id).v, top = Math.max(...best.map(x => x.a ? x.v : 0));
  b.sx = copy(a.sx); b.cx = copy(a.cx || []); b.attrs = copy(a.attrs); b.im = copy(a.im);
  assert(Math.abs(v(a.id) - v(b.id)) < 1e-9, 'the same season is the same vote');
  // defense: only how he guards, and steals and blocks as ratings don't count twice
  const was = v(b.id); b.attrs.steal = b.attrs.block = 30; assert(Math.abs(v(b.id) - was) < 1e-9);
  b.attrs.perD = b.attrs.intD = 99; const stop = v(b.id), other = v(a.id); b.attrs.perD = b.attrs.intD = 35; const cone = v(b.id);
  assert(stop >= was && cone < was && stop > other, `${stop} ${was} ${other} ${cone}`); assert(stop - cone < top * 0.35, 'defense alone is not the vote'); b.attrs = copy(a.attrs);
  // plus-minus: up and down with him
  const g = b.sx.r[0], pm = b.sx.r[PM]; b.sx.r[PM] = pm - 12 * g; const low = v(b.id); assert(low < was, 'outscored with him on the floor');
  b.sx.r[PM] = pm + 3 * g; assert(v(b.id) > v(a.id), 'the better plus-minus is ahead'); b.sx.r[PM] = pm;
  // a season with no plus-minus in its rows (an old save) reads the notes, and nobody's vote breaks
  t.roster.forEach(p => { if (p.sx) p.sx.r[PM] = null; }); S.mvpBoard(st).forEach(x => assert(Number.isFinite(x.v))); assert(Math.abs(v(a.id) - was) < 2.5, `${v(a.id)} ${was}`);
  delete b.im; assert(Number.isFinite(v(b.id)));
  console.log(`season ${st.season}: ${first.name} ${was.toFixed(1)}; with the best defense ${stop.toFixed(1)}, with none ${cone.toFixed(1)}, 12 a game worse on the floor ${low.toFixed(1)}`);
};
assert(V.mvp === 0.3 && V.pm > 0 && V.def > 0 && V.mvp + V.pm + V.def <= 0.6, 'the box score is still the biggest part');
check(S.cmNew({ seed: 4, noSave: true }));
const st = S.cmNew({ seed: 31, noSave: true });
for (let y = 0; y < (process.argv[2] != null ? +process.argv[2] : 12); y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); S.cmOffseason(st); }
check(st); console.log('ok');
