// Run with node tests/tweeter-replies.js. Crowd replies on Tweeter answer the post they sit under (v84): every post
// carries a topic (a final, a fan celebrating, a signing, a lock that missed...), the crowd draws its lines from that
// topic and from the poster's own persona, and lines only one side would say come from that side's fans. Plays
// generated leagues for several seasons, in Commissioner and in a career. No browser or live save files required.
'use strict';
const assert = require('node:assert/strict');
const S = require('../sim.js');
const T = require('../tweeter.js');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };

let cur = null, threads = 0, replies = 0, sided = 0;
const topics = {}, bad = [];
const flag = (why, p, t) => { if (bad.length < 12) bad.push(why + ' | ' + p.a + ': ' + String(p.t).slice(0, 70) + ' => ' + t); };
// lines that only make sense under a prediction, a win or a loss
const PREDICT = /wrong last time|putting your name on it|cooking or cooked|we'll find out soon|bold call|screenshotting this/i;
const WINNING = /^(W|dub|another one|we won|that's a W)\b|light the beam|parade/i;
const LOSING = /chin up|bounce back|pain\b|this one hurts|tough loss/i;
const WIN_TOPIC = { fanwin: 1, teamwin: 1, p_win: 1, p_big: 1, p_streakW: 1, champs: 1, lockhit: 1, pickhit: 1 };
const LOSS_TOPIC = { fanloss: 1, teamloss: 1, p_loss: 1, p_bad: 1, p_streakL: 1, seasonover: 1, lockmiss: 1, pickmiss: 1 };

T.rxWatch((p, plan, added) => {
  const st = cur, teams = st.league.teams;
  threads++; topics[plan.k || plan.who || '(none)'] = (topics[plan.k || plan.who || '(none)'] || 0) + 1;
  assert(plan.k || plan.who, 'a post the crowd answers has a topic or a persona: ' + p.a + ' ' + p.t);
  const seen = new Set((p.rep || []).slice(0, (p.rep || []).length - added.length).map(r => r.t));
  for (const r of added) {
    replies++;
    if (/[{}]|undefined|NaN|\[object|  /.test(r.t) || !r.t.trim()) flag('unfilled', p, r.t);
    if (seen.has(r.t)) flag('repeat', p, r.t);
    seen.add(r.t);
    const who = T.acct(st, r.a);
    if (r.s === 'w' || r.s === 'l') {
      sided++;
      const want = teams[r.s === 'w' ? plan.w : plan.l];
      if (!want || who.tid !== want.id) flag('wrong side (' + r.s + ')', p, r.t + ' by a ' + who.tid + ' fan');
    }
    if (WIN_TOPIC[plan.k] || LOSS_TOPIC[plan.k]) {
      if (plan.k.indexOf('lock') && plan.k.indexOf('pick') && PREDICT.test(r.t)) flag('prediction line under a result', p, r.t);
      if (LOSS_TOPIC[plan.k] && r.s !== 'l' && WINNING.test(r.t)) flag('cheering under a loss', p, r.t);
      if (WIN_TOPIC[plan.k] && r.s !== 'l' && LOSING.test(r.t)) flag('consoling under a win', p, r.t);
    }
  }
});

// Commissioner: generated rosters, several seasons deep
for (const [seed, seasons] of [[3, 5], [41, 3]]) {
  const st = cur = S.cmNew({ seed, noSave: true });
  for (let y = 0; y < seasons; y++) {
    for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) { S.cmNight(st, { noSave: true, autoEnd: true }); T.sync(st); }
    T.sync(st); S.cmOffseason(st); T.sync(st);
  }
}

// Careers: the same rules with a "me" in the league, through the summers. One ordinary guard, and one star so the
// run reaches the playoffs, the awards and a title. (In node, days.js cannot reach the sim when a playoff break
// starts, so that one call is allowed to fail here; the browser is not affected.)
const Days = require('../days.js');
{ const so = Days.startOff; Days.startOff = function () { try { return so.apply(this, arguments); } catch (e) { return null; } }; }
const DEEP = +process.env.SEASONS || 0;   // SEASONS=9 node tests/tweeter-replies.js for a long run
for (const [seed, seasons, star] of [[9, DEEP || 2, false], [21, DEEP || 3, true]]) {
  let st = cur = S.newCareer({ name: 'Test Guard', number: 7, position: 'SG', look: { heightIn: 77, weightLb: 200, skin: 2, hair: 'buzz' }, noSave: true, seed });
  if (star) for (const k in st.player.attrs) st.player.attrs[k] = 96;
  const target = st.season + seasons;
  for (let guard = 0; st.season < target && guard < 100000; guard++) {
    if (st.phase === 'offseason') {
      const v = S.foOpen(st); T.sync(st);
      if (v && v.stage === 'resign') { if (v.offers[0]) S.foAct(st, 'sign', v.offers[0].tid); else S.foAct(st, 'testfa'); }
      for (let g = 0; g < 12 && st.fo && st.fo.off && st.fo.off.stage === 'fa'; g++) {
        const vv = S.foView(st) || {};
        if (vv.mine && vv.mine.fa && !vv.mine.signed && (vv.offers || []).length) S.foAct(st, 'sign', vv.offers[0].tid); else S.foAct(st, 'wait');
        T.sync(st);
      }
      T.sync(st); st = cur = S.startNextSeason(st) || st; continue;
    }
    if (S.seasonReady(st)) { S.endRegularSeason(st); T.sync(st); continue; }
    st.player.energy = 100; T.sync(st);
    const g = S.startGame(st); if (g) g.simToEnd();
  }
  T.sync(st);
}

if (process.env.TOPICS) console.log(Object.entries(topics).sort((a, b) => b[1] - a[1]).map(e => e.join(' ')).join(', '));
assert.deepEqual(bad, [], bad.join('\n'));
assert(threads > 20000 && replies > 150000, 'the crowd answered: ' + threads + ' posts, ' + replies + ' replies');
assert(sided > 20000, 'fans of both sides spoke up: ' + sided);
// the screenshot that started this: a fan celebrating a win is answered as a win, a final as a final
for (const k of ['fanwin', 'fanloss', 'teamwin', 'teamloss', 'final', 'bignight', 'signing', 'resign', 'trade', 'draftpick', 'draftgrade', 'award', 'lock', 'lockhit', 'lockmiss', 'gameday',
  'clinch', 'seasonover', 'champs', 'me_up', 'me_down', 'gripe', 'troll', 'p_big', 'p_loss', 'report', 'rumor', 'meme'])
  assert(topics[k] > 0, 'topic seen: ' + k);
T.rxWatch(null);

// A save from before v84: the crowd under posts already in the feed is written again, once. Named replies, my own
// posts and the counts stay as they were.
{
  const st = JSON.parse(JSON.stringify(cur)), w = st.tw, crowd = r => String(r.a).indexOf('x:') === 0;
  delete w.rxv;
  let stale = 0;
  w.posts.forEach(p => (p.rep || []).forEach((r, i) => { if (crowd(r)) { r.t = 'STALE ' + i; if (p.a !== 'me') stale++; } }));
  const was = new Map(w.posts.map(p => [p.id, JSON.parse(JSON.stringify(p))]));
  T.feed(st, 'home', 10);
  assert(stale > 500 && w.rxv, 'the refresh ran');
  let left = 0, lost = 0;
  for (const p of w.posts) {
    const b = was.get(p.id), named = x => (x.rep || []).filter(r => !crowd(r)).map(r => r.a + '|' + r.t).sort().join('\n');
    assert.equal(named(p), named(b), 'named replies stay');
    assert.equal(p.rp, b.rp); assert.equal(p.l, b.l);
    if (p.a === 'me') { assert.deepEqual(p.rep, b.rep, 'my own posts are left alone'); continue; }
    assert((p.rep || []).length <= (b.rep || []).length);
    lost += (b.rep || []).length - (p.rep || []).length;
    for (const r of p.rep || []) { if (crowd(r) && /^STALE/.test(r.t)) left++; assert(!/[{}]|undefined|NaN/.test(r.t) && r.l != null, r.t); }
  }
  assert(left < stale * 0.01, 'old crowd replies are gone: ' + left + ' of ' + stale + ' left');
  assert(lost < stale * 0.05, 'threads keep their size: ' + lost + ' of ' + stale + ' dropped');
  const once = JSON.stringify(w.posts); T.feed(st, 'home', 10);
  assert.equal(JSON.stringify(w.posts), once, 'and only once');
}
console.log('OK', threads, 'posts answered,', replies, 'replies,', sided, 'from one side or the other,', Object.keys(topics).length, 'topics');
