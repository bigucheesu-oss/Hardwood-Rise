// Run with node tests/season-awards.js. No browser or live save files required.
'use strict';
const assert = require('node:assert/strict');
const S = require('../sim.js');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v) };

function checkBallot(s) {
  const b = s.broadcast;
  assert.deepEqual(b.ids.map(ids => ids.length), [1, 1, 1, 5, 5, 5, 1, 1, 1]);   // v159: the sixth man and the coach
  assert.equal(new Set(b.ids.slice(3, 6).flat()).size, 15);
  assert.equal(b.ids[6][0], b.ids[3][0]);
  const qualified = Object.values(s.playoff.cseeds).flatMap(ids => ids.slice(0, 6));
  assert.equal(new Set(b.stars.map(id => b.photos[id].tid)).size, 4);
  for (const id of b.stars) assert(qualified.includes(b.photos[id].tid));
  assert(qualified.includes(b.photos[b.ids[6][0]].tid));   // the MVP's team is in the playoffs
  for (const id of b.ids.slice(0, 8).flat()) assert(b.photos[id].g > 0);
  const coach = b.photos[b.ids[8][0]]; assert(coach.coach && coach.name && coach.w >= coach.l);
  assert.equal(s.player.career.seasons.at(-1).honors[6][0][0], b.ids[6][0]);
}

let s = S.cmNew({seed: 18});
assert.equal(S.endRegularSeason(s, true), false);
for (let i = 0; i < 100 && !S.seasonReady(s); i++) S.cmNight(s, {noSave: true});
assert(S.seasonReady(s));
assert.equal(s.phase, 'regular');
assert(!s.broadcast);
// the best record in the league: a team that is in its conference's top six whatever the sim's numbers are
const TOP = s.league.teams.reduce((b, t, i, a) => t.w > a[b].w ? i : b, 0), OLD = TOP ? 0 : 1;
// A bench player's two stints, taken together, should beat a higher rated starter.
// Neither a gigantic playoff line nor the RNG seed should affect this award.
const t = s.league.teams[TOP], bench = t.roster.at(-1);
const line = [12,0,300,720,0,60,48,48,36,12,300,510,100,200,20,24,96].map(n => n * 3);   // 36 games a stint, 72 of 82 in all (v164: +8 a game with him on the floor, plus-minus is a tenth of the vote)
bench.exp = 0;
bench.cx = [{s:s.season, t:s.league.teams[OLD].id, r:line}];
bench.sx = {s:s.season, t:t.id, r:line};
t.roster[0].sx.p = line.map(n => n * 100);
// The same season on a team that missed the playoffs is All-League, and is not the MVP.
const out = JSON.parse(JSON.stringify(s));
const lottery = S.confStandings(out, S.confOf(out.league.teams[TOP].id)).at(-1).team, away = lottery.roster.at(-1);
out.league.teams[TOP].roster.at(-1).sx = null;
out.league.teams[TOP].roster.at(-1).cx = [];
away.exp = 3;
away.cx = [{s:out.season, t:out.league.teams[OLD].id, r:line}];
away.sx = {s:out.season, t:lottery.id, r:line};
assert(S.endRegularSeason(out, true));
checkBallot(out);
assert.notEqual(out.broadcast.ids[6][0], away.id);
assert(out.broadcast.ids[3].includes(away.id));
const clone = JSON.parse(JSON.stringify(s));
clone.rng = 987;
assert(S.endRegularSeason(clone, true));
assert(S.endRegularSeason(s, true));
checkBallot(s);
assert.deepEqual(s.broadcast.ids, clone.broadcast.ids);
assert.equal(s.broadcast.ids[0][0], bench.id);
assert.equal(s.broadcast.ids[6][0], bench.id);
assert.equal(s.broadcast.photos[bench.id].g, 72);
assert(s.broadcast.photos[s.broadcast.ids[2][0]].change.split);
s.broadcast.step = 4;
S.save(s);
s = S.cmLoad();
assert.equal(s.broadcast.step, 4);
const sealed = JSON.stringify(s);
assert.equal(S.endRegularSeason(s, true), false);
assert.equal(S.cmNight(s), null);
assert.equal(JSON.stringify(s), sealed);
assert(S.releasePlayoffs(s));
assert(!S.releasePlayoffs(s));
for (let i=0; i<40 && s.phase === 'playoffs'; i++) S.cmNight(s, {noSave:true});
assert(s.playoff.bracket.champion);
S.cmOffseason(s);
assert(!s.broadcast);
assert.equal(s.player.career.seasons[0].honors[6][0][0], bench.id);
for (let i=0; i<200 && s.phase !== 'offseason'; i++) S.cmNight(s, {noSave:true, autoEnd:true});
checkBallot(s);
assert(!s.broadcast.photos[s.broadcast.ids[2][0]].change.split);
assert.equal(s.phase, 'offseason');

for (const wins of [0, S.REG_GAMES]) {
  const career = S.newCareer({seed:2, name:'Test Player', position:'PG'});
  for (let i=0; i<career.schedule.length; i++) {
    career.player.energy=100;
    S.startGame(career).simToEnd();
  }
  S.myTeam(career).w=wins;
  S.myTeam(career).l=S.REG_GAMES-wins;
  assert(S.seasonReady(career));
  assert(S.endRegularSeason(career, true));
  const resumed=S.load();
  checkBallot(resumed);
  assert(!S.startGame(resumed));
  assert(!resumed.playoff.bracket.champion);
  assert(S.releasePlayoffs(resumed));
  if (wins) assert(S.nextGame(resumed));
  else assert.equal(resumed.phase, 'offseason');
  for (let i=0; i<40 && resumed.phase==='playoffs'; i++) {
    resumed.player.energy=100;
    S.startGame(resumed).simToEnd();
  }
  assert(resumed.playoff.bracket.champion);
  assert.equal(resumed.phase, 'offseason');
}
console.log('Season awards and playoff progression passed');
