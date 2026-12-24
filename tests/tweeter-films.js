// Run with node tests/tweeter-films.js. The shoe brands' commercials on Tweeter: each airs once per save, in order
// (Swish before opening night, The Vest once the season is under way), in career and Commissioner, and never after
// the player filmed in it has left the league. No browser or live save files required.
'use strict';
const assert = require('node:assert/strict');
const S = require('../sim.js');
const T = require('../tweeter.js');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };

const films = st => T.mem(st).posts.filter(p => p.video);
const keys = st => films(st).map(p => p.video).sort().join(',');
const hasDash = st => st.league.teams.some(t => t.roster.some(p => p.name === 'Dashiell Quintero'));
const season = st => { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); };

for (const seed of [3, 11, 77]) {
  // Commissioner: Swish alone before a game is played, The Vest after the first night, and never twice
  const cm = S.cmNew({ seed, noSave: true });
  T.sync(cm); T.sync(cm);
  assert.equal(keys(cm), 'swish');
  S.cmNight(cm, { noSave: true });
  T.sync(cm);
  assert.equal(keys(cm), 'swish,vest');
  const vest = films(cm).find(p => p.video === 'vest');
  assert.equal(vest.a, 'vest');
  assert(/EYES UP HERE/.test(vest.t));
  for (let i = 0; i < 5; i++) { S.cmNight(cm, { noSave: true }); T.sync(cm); }
  assert.equal(keys(cm), 'swish,vest');
  // the feed shows it
  assert(T.feed(cm, 'home', 400).some(p => p.video === 'vest'));


  // career: the same order
  const me = S.newCareer({ name: 'Test Guy', noSave: true, seed });
  T.sync(me);
  assert.equal(keys(me), 'swish');
  me.schedule.find(g => !g.played).played = true;   // one game in the books
  T.sync(me);
  assert.equal(keys(me), 'swish,vest');
  T.sync(me);
  assert.equal(keys(me), 'swish,vest');
}

// a save that was already past opening night before this update (Swish aired, or was missed): The Vest airs on the next sync
{
  const old = S.cmNew({ seed: 5, noSave: true });
  T.sync(old);
  for (let i = 0; i < 30; i++) S.cmNight(old, { noSave: true });
  T.sync(old);
  const w = T.mem(old);
  w.posts = w.posts.filter(p => p.video !== 'vest'); delete w.done.vestFilm;   // as the old build left it
  T.sync(old);
  assert.equal(keys(old), 'swish');   // the Commissioner feed fills once a night
  S.cmNight(old, { noSave: true }); T.sync(old);
  assert.equal(keys(old), 'swish,vest');
}

// seasons later, on generated rosters: it airs for a save first opened in the playoffs or the summer while he still plays,
// and never once he is gone. A league that lost him never gets it, however long it runs.
{
  const st = S.cmNew({ seed: 9, noSave: true });
  let aired = 0, gone = 0;
  for (let y = 0; y < 14; y++) {
    season(st);
    const w = T.mem(st), here = hasDash(st);
    w.posts = w.posts.filter(p => !p.video); delete w.done.vestFilm; delete w.cmKey;
    T.sync(st);
    assert.equal(keys(st), here ? 'vest' : '', 'season ' + st.season + ': airs only while he is on a roster');
    here ? aired++ : gone++;
    S.cmOffseason(st);
    assert.equal(st.phase, 'regular');
  }
  assert(aired > 0, 'he played at least one of the seasons');
  if (!gone) {   // he outlasted the run: retire him by hand and check the rule
    st.league.teams.forEach(t => { t.roster = t.roster.filter(p => p.name !== 'Dashiell Quintero'); });
    const w = T.mem(st);
    w.posts = w.posts.filter(p => !p.video); delete w.done.vestFilm; delete w.cmKey;
    S.cmNight(st, { noSave: true }); T.sync(st);
    assert.equal(keys(st), '');
  }
  console.log('seasons with him: ' + aired + ', after him: ' + gone);
}
console.log('tweeter-films ok');
