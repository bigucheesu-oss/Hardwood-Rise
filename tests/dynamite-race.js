// node tests/dynamite-race.js
'use strict';
const assert = require('node:assert/strict');
const S = require('../sim');
const D = require('../dynamite');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k,v) => db.set(k,v) };
const shapes = new Set();
for (const seed of [1, 2, 6]) {   // 6: a runaway race. The votes are close these days (v149), so one man there is made better than everybody
  let st = S.cmNew({seed});
  if (seed === 6) { const p = S.cmList(st, 'team').map(x => x.p).sort((a, b) => b.ovr - a.ovr).find(q => !q.way); S.cmEdit(st, p.id, { attrs: Object.fromEntries(S.ATTR_KEYS.map(k => [k, 99])) }); }
  const weeks = [];
  let last;
  for (let i=0; i<100 && !S.seasonReady(st); i++) {
    S.cmNight(st,{noSave:true});
    const rng = st.rng;
    const ep = D.league(st);
    assert.equal(st.rng,rng);
    if (!ep || ep.key === last?.key) continue;
    last = ep;
    if (ep.night < S.REG_GAMES / 2 - 2) {
      assert.equal(ep.sub,'LEAGUE WATCH');
      for (const host of D.WHO) assert(ep.beats.some(b => b.w === host));
      continue;
    }
    weeks.push(ep.night);
    shapes.add(ep.shape);
    const list = S.mvpLadder(st);
    assert.equal(ep.picks.deac.id,list[0].id);
    for (const host of D.WHO) {
      const pick = ep.picks[host];
      assert(list.some(x => x.id === pick.id));
      assert(ep.beats.some(b => b.w === host && b.t.includes(pick.name)));
    }
    assert(!ep.beats.some(b => b.t && /undefined|NaN|\{/.test(b.t)));
    S.save(st);
    st=S.cmLoad();
    assert.deepEqual(D.league(st),ep);
  }
  assert.deepEqual(weeks,[39,41,51,61,71,81]);
  const first = S.mvpLadder(st)[0];
  assert(S.endRegularSeason(st,true));
  const result = D.league(st);
  assert.equal(result.winner,first.id);
  assert.equal(result.winner,st.broadcast.ids[6][0]);
  assert.deepEqual(result.picks,last.picks);
  st.league.ret.push(...[[15,5],[40,1],[19,4],[40,3]].map(([pts,hof],i) => ({id:'h'+i,name:'Test '+i,pts,hof})));
  assert.deepEqual(S.hallView(st).hof.map(x=>x.pid), ['h3','h1','h2','h0']);
}
assert.deepEqual(shapes,new Set(['RUNAWAY','CLOSE RACE','TOSS-UP']));
const career = S.newCareer({name:'Ace West',seed:7});
for (let i=0;i<39;i++) {
  career.player.energy=100;
  S.startGame(career).simToEnd();
}
const episode = D.pre(career);
assert.equal(episode.deskKey,D.league(career).key);
assert.equal(episode.beats.filter(b => b.gfx?.kicker === 'MVP LADDER').length,1);
assert.deepEqual(episode,D.pre(career));
console.log('Dynamite race, on-air picks, replay, award verdict and Hall of Fame order passed');
