// Run with node tests/aging.js. The decline (v75): when it starts, what Compassion and origins do to it, and what a
// career does to Compassion. No browser or live save files required.
'use strict';
const assert = require('node:assert/strict');
const S = require('../sim.js');
const O = require('../origins.js');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };

// the share of players whose decline starts at each age, 32..36
function spread(p) {
  let alive = 1; const out = [];
  for (let a = 32; a <= 36; a++) { const h = S.declineOdds(p, a); out.push(alive * h); alive *= 1 - h; }
  assert(Math.abs(out.reduce((x, y) => x + y, 0) - 1) < 1e-9);
  return out;
}
const mean = d => d.reduce((s, v, i) => s + v * (32 + i), 0);
const guy = (c, origin) => ({ traits: { composure: 50, hustle: 50, compassion: c }, origin: origin || 'normal' });

// never before 32, always by 36, and every later age rarer for an average player
assert.equal(S.declineOdds(guy(50), 31), 0);
assert.equal(S.declineOdds(guy(99), 36), 1);
const avg = spread(guy(50));
for (let i = 1; i < 5; i++) assert(avg[i] < avg[i - 1], 'later ages are rarer');
assert(avg[4] > 0.05, 'a 36 start is rare, not unheard of');
// more Compassion, more years
let last = 0;
for (const c of [25, 35, 45, 50, 60, 75, 90, 99]) { const m = mean(spread(guy(c))); assert(m > last); last = m; }
assert(mean(spread(guy(75))) - mean(spread(guy(35))) > 1, 'Compassion is worth more than a year');
// origins: longevity moves it on top of the Compassion the origin already gives
assert(mean(spread(guy(50, 'dirtcourt'))) > mean(spread(guy(50))));
assert(mean(spread(guy(50, 'glass'))) < mean(spread(guy(50, 'football'))));
assert(mean(spread(guy(50, 'football'))) < mean(spread(guy(50))));
for (const o of O.LIST) assert(Math.abs(O.longevity(o.id)) <= 10);
assert(O.effects('glass').some(e => e.kind === 'age' && e.v < 0));
assert.equal(O.longevity(undefined), 0);

// the roll: once started it stays, a veteran nobody rolled is caught up, and the realized ages follow the odds
const st = { rng: 12345 }, seen = [0, 0, 0, 0, 0];
for (let i = 0; i < 4000; i++) {
  const p = guy(50);
  for (let age = 30; age <= 37; age++) {
    const was = p.declAt;
    const down = S.declining(st, p, age);
    assert.equal(down, !!p.declAt);
    if (was) assert.equal(p.declAt, was);
    if (age < 32) assert(!down);
  }
  assert(p.declAt >= 32 && p.declAt <= 36 && !p.primeAt);
  seen[p.declAt - 32]++;
}
seen.forEach((n, i) => assert(Math.abs(n / 4000 - avg[i]) < 0.03, 'age ' + (32 + i) + ': ' + n / 4000 + ' vs ' + avg[i]));
const vet = guy(50); assert(S.declining(st, vet, 40)); assert(vet.declAt <= 36);

// Compassion over a career: honours lift it, losing lowers it, and it never runs off the scale
const H = S.HEART;
assert(H.as > 0 && H.alg > 0 && H.ring > H.as && H.fmvp > H.ring && H.mvp > H.ring && H.miss < 0 && H.bad < 0);
const star = guy(50); S.heart(st, star, H.mvp); assert.equal(star.traits.compassion, 50 + H.mvp);
for (let i = 0; i < 40; i++) S.heart(st, star, H.as + H.alg + H.ring + H.fmvp + H.mvp);
assert(star.traits.compassion <= 99 && star.traits.compassion > 85 && Number.isInteger(star.traits.compassion));
const loser = guy(50); S.heart(st, loser, H.miss + H.bad); assert.equal(loser.traits.compassion, 48);
for (let i = 0; i < 40; i++) S.heart(st, loser, H.miss + H.bad);
assert(loser.traits.compassion >= 25 && loser.traits.compassion < 35 && Number.isInteger(loser.traits.compassion));

// a generated league, two summers: honours and losing reach the right players, the Finals MVP is a champion, and
// nobody is out of his prime before 32 or still in it after 36
let s = S.cmNew({ seed: 11 });
for (let y = 0; y < 2; y++) {
  for (let i = 0; i < 400 && s.phase !== 'offseason'; i++) {
    if (S.seasonReady(s)) {   // the night the regular season ends: the 15 All-League players and the MVP
      const before = new Map(); s.league.teams.forEach(t => t.roster.forEach(p => before.set(p.id, p.traits.compassion)));
      S.endRegularSeason(s, true);
      const picks = s.broadcast.ids.slice(3, 6).flat();
      assert.equal(picks.length, 15);
      for (const id of picks) { const f = S.cmFind(s, id); assert(f.p.traits.compassion >= before.get(id), 'All-League never lowers it'); }
      const mvp = S.cmFind(s, s.broadcast.ids[6][0]).p;
      assert(mvp.traits.compassion > before.get(mvp.id) || before.get(mvp.id) >= 95);
      S.releasePlayoffs(s);
      continue;
    }
    if (s.phase === 'playoffs' && s.playoff.round === 4) {   // the Finals: remember where everybody stands
      s._chk = new Map(); s.league.teams.forEach(t => t.roster.forEach(p => s._chk.set(p.id, p.traits.compassion)));
    }
    S.cmNight(s, { noSave: true, autoEnd: true });
  }
  assert.equal(s.phase, 'offseason');
  const c = s.league.champions.at(-1), champ = s.league.teams.find(t => t.id === c.teamId);
  assert(c.fmvp && champ.roster.some(p => p.id === c.fmvp[0] && p.fmvp >= 1), 'the Finals MVP plays for the champion');
  const made = new Set(s.playoff.bracket.r1.flatMap(m => [m.a, m.b]));
  assert.equal(made.size, 16);
  let fell = 0, n = 0;
  s.league.teams.forEach(t => { if (!made.has(t.id)) t.roster.forEach(p => { n++; if (p.traits.compassion < s._chk.get(p.id)) fell++; assert(p.traits.compassion <= s._chk.get(p.id)); }); });
  assert(fell > n * 0.6, 'a missed playoffs wears on the locker room');
  delete s._chk;
  S.cmOffseason(s);
  s.league.teams.forEach(t => t.roster.forEach(p => {
    assert(Number.isInteger(p.traits.compassion) && p.traits.compassion >= 25 && p.traits.compassion <= 99);
    if (p.declAt) assert(p.declAt >= 32 && p.declAt <= 36 && p.declAt <= p.age);
    if (p.age < 32) assert(!p.declAt);
    if (p.age >= 36) assert(p.declAt, p.name + ' is ' + p.age + ' and still in his prime');
    assert(p.age <= 41);
  }));
}
console.log('Aging, Compassion and Finals MVP passed');
