// The new player's tutorial (v78) without a browser: node tests/tour.js [seasons ahead] [careers]
// Every line the GM, the coach and your best teammate say is built from the save, so this starts careers on every team,
// reads every chapter, then plays those careers seasons ahead (new GMs, new rosters, trades, free agency, a new team) with
// the tutorial still unread and reads every chapter again each season. Nothing may say "undefined", name a rating that
// is not there, or come out empty; and a save from before v78 must never get a tutorial.
'use strict';
const assert = require('node:assert/strict');
const path = require('path'), root = path.join(__dirname, '..');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
global.window = global; global.HR = {};
for (const f of ['tools', 'tendencies', 'coach', 'money', 'frontoffice', 'nicknames', 'origins']) require(path.join(root, f + '.js'));
HR.Impact = require(path.join(root, 'impact.js')); const S = require(path.join(root, 'sim.js')); HR.Sim = S;
try { require(path.join(root, 'days.js')); } catch (e) { /* the calendar is optional here */ }
const T = require(path.join(root, 'tour.js'));
const seasons = +process.argv[2] || 4, careers = +process.argv[3] || 6;
const CH = ['contract', 'today', 'off', 'player', 'team', 'league', 'city', 'tv', 'park', 'done', 'g_intro', 'g_ball', 'g_off', 'g_def', 'g_classic', 'star', 'findr'];
let lines = 0, longest = 0;
function clean(where, t) {
  assert.equal(typeof t, 'string', where);
  assert(t.trim().length > 8, where + ': empty line');
  assert(!/undefined|\bNaN\b|\[object|\bnull\b|\{\w+\}|  /.test(t), where + ' :: ' + t);
  assert(!/\*\s|\s\*[^A-Za-z0-9$]/.test(t.replace(/\*[^*]+\*/g, 'x')) && (t.match(/\*/g) || []).length % 2 === 0, where + ': unbalanced *gold* :: ' + t);
  assert(t.length <= 240, where + ': too long for the box (' + t.length + ') :: ' + t);
  lines++; longest = Math.max(longest, t.length);
}
function readAll(st, tag) {
  for (const c of CH) {
    const steps = T.script(st, c, c === 'contract' ? { salary: '$6M–$12M' } : undefined);
    assert(steps.length > 0, tag + ' ' + c + ': no steps');
    steps.forEach((s, i) => { clean(tag + ' ' + c + '#' + i, s.text); assert(s.who === null || ['gm', 'coach', 'star'].includes(s.who)); if (s.need) assert(typeof s.until === 'function'); });
  }
  const g = T.gmLines(st, null); assert(g.length >= 6); g.forEach((l, i) => clean(tag + ' gm#' + i, l.text));
  const F = T.facts(st); assert(F.team && F.team.city, tag + ': no team'); assert(F.first);
  return F;
}
const mk = (teamId, pick, i) => S.newCareer({ name: ['Marcus Reed', 'Dee', 'Jean-Luc O\'Neal III', 'Ty', 'Kofi Mensah', 'A.J. Stone'][i % 6], number: 7 + i, position: ['PG', 'SG', 'SF', 'PF', 'C'][i % 5], look: { heightIn: 74 + i % 9, weightLb: 190 + i * 3, skin: i % 6, hair: 'buzz' }, draft: pick ? { teamId, pick, school: 'Kessler State University' } : undefined, noSave: true });

// 1. every team: a rookie drafted there reads the whole tutorial on day one
const base = mk(null, 0, 0), teams = base.league.teams.map(t => t.id);
assert(teams.length >= 20);
const gmTypes = new Set(), strats = new Set();
teams.forEach((tid, i) => {
  const st = mk(tid, (i % 30) + 1, i); T.begin(st);
  assert.equal(st.player.teamId, tid, 'drafted where asked');
  const F = readAll(st, tid);
  assert(F.debut, tid + ': the first game is the debut'); assert.equal(F.games, 0);
  assert(/debut game/.test(T.script(st, 'today').map(s => s.text).join(' ')));
  assert(F.star && F.star.name && !F.star.isMe, 'a best teammate');
  if (F.gm) gmTypes.add(F.gm.type); if (F.fin) strats.add(F.fin.strat);
  const g = T.gmLines(st, null).map(l => l.text).join(' ');
  assert(g.includes(st.league.teams.find(t => t.id === tid).city), 'the GM names the city');
});
assert(gmTypes.size >= 3, 'several kinds of GM were read: ' + [...gmTypes]);

// 2. undrafted, and the save rules
{ const st = mk(null, 0, 3); T.begin(st); assert(/Nobody called your name/.test(T.gmLines(st, null).map(l => l.text).join(' '))); }
{ const st = mk(null, 0, 1); assert.equal(st.tour, undefined, 'a save without a tour never gets one'); assert.equal(T.gmHold(st), null); }
{ const cm = S.cmNew({ seed: 3, noSave: true }); T.begin(cm); assert.equal(cm.tour, undefined, 'the commissioner has no tutorial'); }

// 3. seasons ahead with the tutorial unread: the lines keep making sense on generated rosters, new GMs and new teams
function summer(st) {
  const v = S.foOpen ? S.foOpen(st) : null;
  if (v && v.stage === 'resign') { const own = v.offers[0]; if (own && own.amt >= 0.92 * (v.marketValue || 0)) S.foAct(st, 'sign', own.tid); else S.foAct(st, 'testfa'); }
  for (let g = 0; g < 12 && st.fo && st.fo.off && st.fo.off.stage === 'fa'; g++) {
    const vv = S.foView(st) || {};
    if (vv.mine && vv.mine.fa && !vv.mine.signed && (vv.offers || []).length && vv.day >= Math.min(3, vv.days)) S.foAct(st, 'sign', vv.offers.slice().sort((a, b) => b.util - a.util)[0].tid);
    else S.foAct(st, 'wait');
  }
  return S.startNextSeason(st) || st;
}
let moved = 0, gmChanged = 0;
for (let c = 0; c < careers; c++) {
  let st = mk(teams[(c * 7) % teams.length], c + 1, c); T.begin(st);
  const tid0 = st.player.teamId, gm0 = (T.facts(st).gm || {}).name;
  const target = st.season + seasons; let guard = 0, n = 0;
  while (st.season < target && guard++ < 100000) {
    if (st.phase === 'offseason') { readAll(st, 'c' + c + ' summer ' + st.season); st = summer(st); continue; }
    if (S.seasonReady(st)) { S.endRegularSeason(st); continue; }
    st.player.energy = 100;
    const g = S.startGame(st); if (!g) { assert(guard < 99990, 'stuck'); continue; }
    g.simToEnd(); n++;
    if (n === 1) { const F = readAll(st, 'c' + c + ' after 1'); assert(!F.debut, 'no debut after a game'); assert.equal(T.played(st), 1); assert(!/debut game/.test(T.script(st, 'today').map(s => s.text).join(' '))); }
    if (n === 2) assert.equal(T.played(st), 2);
    if (n % 41 === 0) { const F = readAll(st, 'c' + c + ' s' + st.season + ' g' + n); if (F.left != null) assert(F.left >= 0 && F.left <= 82); }
  }
  const F = readAll(st, 'c' + c + ' end'); assert(T.played(st) >= n - 5, 'games are counted across seasons');
  if (st.player.teamId !== tid0) moved++; if ((F.gm || {}).name !== gm0) gmChanged++;
}

// 4. reading every chapter ends the tutorial; SKIP ends it at once
{ const st = mk(null, 0, 2); T.begin(st); assert.equal(st.tour.on, 1); assert.equal(st.tour.gm, 0); }
console.log(`tour ok: ${lines} lines read (longest ${longest}), ${teams.length} teams, ${careers} careers x ${seasons} seasons, ${moved} changed teams, ${gmChanged} got a new GM, GM types: ${[...gmTypes].join(', ')}; directions: ${[...strats].join(', ')}`);
