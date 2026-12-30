// v85 season settings: node tests/season-rules.js [seasons]. Careers played season after season at every length the menu
// offers (24, 32, 82), on the rosters the league generates along the way. The schedule must be the length you picked, balanced
// home and away, with every step that depends on it (All-Star break, deadline, awards, payday, off days) still happening.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'); global.window = global; global.HR = { Sim: S, Tend: require(root + '/tendencies.js'), College: require(root + '/college.js') };
const SEASONS = +process.argv[2] || 3, copy = x => JSON.parse(JSON.stringify(x));
const mk = (i) => S.newCareer({ name: 'Rule ' + i, number: 3, position: ['PG', 'SG', 'SF', 'PF', 'C'][i % 5], look: { skin: 1, hair: 'buzz', heightIn: 74 + i * 2, weightLb: 205, wingspanIn: 80 + i * 2 }, seed: 40 + i, noSave: true });

function check(st, n, tag) {
  assert.equal(st.schedule.length, n, tag + ': ' + st.schedule.length + ' games');
  const home = st.schedule.filter(g => g.home).length; assert(Math.abs(home - n / 2) <= 2, tag + ': ' + home + ' at home of ' + n);
  const cnt = {}; st.schedule.forEach(g => { assert(st.league.teams.some(t => t.id === g.opp)); assert.notEqual(g.opp, st.player.teamId); cnt[g.opp] = (cnt[g.opp] || 0) + 1; });
  const v = Object.values(cnt); assert(Math.max(...v) <= Math.ceil(n / 29) + 2, tag + ': one team ' + Math.max(...v) + ' times');
  let run = 1, top = 1; for (let i = 1; i < n; i++) { run = st.schedule[i].home === st.schedule[i - 1].home ? run + 1 : 1; top = Math.max(top, run); } assert(top <= 6, tag + ': ' + top + ' in a row on one side');
}
const out = [];
[24, 32, 82].forEach((n, i) => {
  let st = mk(i);
  const summer = () => {
    const v = S.foOpen(st); if (v && v.stage === 'resign') S.foAct(st, 'testfa');
    for (let k = 0; k < 10 && st.fo && st.fo.off && st.fo.off.stage === 'fa'; k++) { const w = S.foView(st) || {}; if (w.mine && w.mine.fa && !w.mine.signed && (w.offers || []).length) S.foAct(st, 'sign', w.offers[0].tid); else S.foAct(st, 'wait'); }
    st = S.startNextSeason(st) || st; st = copy(st);
  };
  const first = copy(st.schedule[0]);
  let r = S.setRules(st, { games: n, qlen: i % 2 ? 6 : 12, play: 'moments' });
  assert(r.ok); assert.equal(r.games, n === 82 ? 'same' : 'now'); assert.deepEqual(copy(st.schedule[0]), first, 'the opener moved');
  check(st, n, 'new career ' + n);
  for (let y = 0; y < SEASONS; y++) {
    let g = 0, star = false;
    for (let k = 0; k < 200 && st.phase === 'regular' && !S.seasonReady(st); k++) {
      assert(Math.abs(S.seasonPace(st) - Math.min(1, 24 / n)) < 1e-9);
      if (S.allStarDue(st)) star = true;
      st.player.energy = 90; const gs = S.startGame(st); assert(gs, 'no game ' + g); gs.simToEnd(); g++;
    }
    assert.equal(g, n, 'season ' + (y + 1) + ' of ' + n + ' had ' + g); assert(star, n + ' games: no All-Star break');
    st.league.teams.forEach(x => assert.equal(x.w + x.l, n, x.id + ' played ' + (x.w + x.l) + ' of ' + n));
    assert(S.endRegularSeason(st)); S.releasePlayoffs(st);
    for (let k = 0; k < 80 && st.phase === 'playoffs'; k++) { st.player.energy = 90; const gs = S.startGame(st); assert(gs, 'no playoff game'); gs.simToEnd(); }
    assert.equal(st.phase, 'offseason');
    if (y + 1 < SEASONS) { summer(); check(st, n, 'season ' + (y + 2) + ' of ' + n); }
  }
  out.push(n + ' games x ' + SEASONS + ' seasons, LV ' + (S.level(st) || {}).level);
});

// changed in the middle of a season: this one finishes as it is, the next one is the new length
{
  const st = mk(3); for (let k = 0; k < 5; k++) { st.player.energy = 90; S.startGame(st).simToEnd(); }
  const r = S.setRules(st, { games: 24, play: 'full', qlen: 6 }); assert.equal(r.games, 'next'); assert.equal(st.schedule.length, 82); assert.equal(st.rules.qlen, 6);
}
// nonsense is ignored, and a commissioner league has no settings
{ const st = mk(4); S.setRules(st, { games: 7, qlen: 99, play: 'x' }); assert.deepEqual([st.rules.games, st.rules.qlen, st.rules.play], [82, 12, 'full']); assert.equal(S.setRules(S.cmNew({ seed: 2 }), { games: 24 }).ok, false); }
console.log(out.join('\n')); console.log('OK');
