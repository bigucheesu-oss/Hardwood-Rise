// Run with node tests/street.js. The park 1v1: a miss or a block is the other man's ball, nobody ever rebounds.
'use strict';
const assert = require('node:assert/strict');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), Match = require('../match.js'), Coach = require('../coach.js');
const teams = S.cmNew({ seed: 5 }).league.teams, DT = 1 / 60;
const tot = { miss: 0, block: 0, make: 0, games: 0 };
for (let n = 0; n < 40; n++) {
  const one = k => [JSON.parse(JSON.stringify(teams[k % teams.length].roster[(k * 3) % 8]))];
  const us = one(n), them = one(n + 7); us[0].isMe = true;
  let seed = n + 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let want = null, done = false;
  const m = new Match({ us, them, coach: Coach, qlen: 180, mc: n % 2 === 1, street: { to: 11 }, rnd, onEvent(t, o) {
    if (t === 'rebound') assert.fail('somebody got a rebound');
    if (t === 'miss' || t === 'block') { tot[t]++; want = t === 'miss' ? 1 - o.team : o.team; }
    if (t === 'score') { tot.make++; want = o.team; }
    if (t === 'foul') want = null;                     // the man who got hit keeps it
    if (t === 'check') { if (want != null) assert.equal(o.team, want, 'wrong man has the ball after a shot'); want = null; }
    if (t === 'buzzer' && o.final) done = true;
  } });
  m.autoMe = true;
  for (let i = 0; i < 60 * 60 * 20 && !done; i++) m.tick(DT);
  assert(done, 'game ' + n + ' never finished');
  assert.equal(m.all.reduce((a, p) => a + p.line.reb, 0), 0);
  tot.games++;
}
assert(tot.miss > 50 && tot.block > 0);
console.log('street 1v1 ok', JSON.stringify(tot));
