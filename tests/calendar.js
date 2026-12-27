// v137 the commissioner's calendar: node tests/calendar.js [summers ahead] [leagues]. Every night of the season is set
// ahead, so two teams can be looked up (Sim.cmMeet) and the league simmed to the night they play. Checked on new leagues
// and on the ones generated `summers` ahead: everybody plays once a night, the placeholder's schedule still drives the
// nights, the other conference comes up twice and your own three or four times, hosts take turns and everybody is at home
// half the time, the nights played are the ones on the calendar with the scores that counted, a watched score is kept, a
// league from before v137 gets a calendar for the rest of its season, and the save's dice are never advanced.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem() {}, removeItem() {} };
const S = require(root + '/sim.js');
const AHEAD = +process.argv[2] || 0, LEAGUES = +process.argv[3] || 3;
const hist = (o, k) => { o[k] = (o[k] || 0) + 1; };
const night = L => S.cmNight(L, { noSave: true }), played = L => L.schedule.filter(g => g.played).length;
const all = { far: {}, near: {}, gap: {}, home: {}, run: {}, ms: [] };

function shape(L, c, from, tag) {
  const T = L.league.teams.map(t => t.id), n = c.n, cnt = {}, at = {}, hm = {}, seq = {}; T.forEach(t => { hm[t] = 0; seq[t] = []; });
  for (let k = from; k < n; k++) {
    const row = c.g[k], seen = new Set(); assert(row && row.length === T.length, `${tag}: night ${k + 1} has ${row && row.length / 2} games`);
    for (let i = 0; i < row.length; i += 2) {
      const h = c.t[row[i]], a = c.t[row[i + 1]], key = [h, a].sort().join('-');
      assert(h && a && h !== a && !seen.has(h) && !seen.has(a), `${tag}: night ${k + 1}, ${a} @ ${h} plays twice`); seen.add(h); seen.add(a);
      cnt[key] = (cnt[key] || 0) + 1; (at[key] = at[key] || []).push(k); (hm[key + h] = (hm[key + h] || 0) + 1); hm[h]++; seq[h].push(1); seq[a].push(0);
    }
    const g = L.schedule[k], me = L.player.teamId;   // the placeholder's team: its own schedule, to the letter
    assert.equal(c.t[row[0]], g.home ? me : g.opp, `${tag}: night ${k + 1} home`); assert.equal(c.t[row[1]], g.home ? g.opp : me, `${tag}: night ${k + 1} away`);
  }
  return { T, cnt, at, hm, seq };
}

for (let lg = 0; lg < LEAGUES; lg++) {
  const L = S.cmNew({ seed: 700 + lg * 13 + AHEAD, noSave: true }), tag0 = `league ${lg}`;
  for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
  const tag = `${tag0} season ${L.season}`, rng = L.rng, t0 = Date.now(), c = S.cmCal(L); all.ms.push(Date.now() - t0);
  assert.equal(L.rng, rng, 'the save moved on'); assert.equal(c.s, L.season); assert.equal(c.n, 82); assert.equal(c.from, 0);
  assert.equal(S.cmCal(L), c, 'made twice'); assert.deepEqual(JSON.parse(JSON.stringify(c)), c, 'does not survive a save');

  // ---- 1. the shape of a full season
  const { T, cnt, at, hm, seq } = shape(L, c, 0, tag), CO = id => S.confOf(id);
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
    const key = [T[i], T[j]].sort().join('-'), m = cnt[key] || 0, same = CO(T[i]) === CO(T[j]);
    hist(same ? all.near : all.far, m);
    assert(same ? m >= 3 && m <= 4 : m === 2, `${tag}: ${key} meet ${m} times (${same ? 'same' : 'other'} conference)`);
    assert(Math.abs((hm[key + T[i]] || 0) * 2 - m) <= 1, `${tag}: ${key} hosts ${hm[key + T[i]] || 0} of ${m}`);
    (at[key] || []).forEach((k, x, a) => { if (x) hist(all.gap, Math.min(8, k - a[x - 1])); });
  }
  T.forEach(t => {
    hist(all.home, hm[t]); assert(Math.abs(hm[t] - 41) <= 1, `${tag}: ${t} has ${hm[t]} home games`);
    let run = 0, top = 0; seq[t].forEach((h, x, a) => { run = x && a[x - 1] === h ? run + 1 : 1; top = Math.max(top, run); }); hist(all.run, top);
    assert(top <= 9, `${tag}: ${t} has ${top} in a row at one end`);
  });

  // ---- 2. looked up, simmed to, played: the calendar is what happens
  const pick = (a, b) => S.cmMeet(L, a, b), A = T[(3 + lg * 5) % T.length], B = T[(17 + lg * 7) % T.length], M = pick(A, B);
  assert(M.ok && M.games.length >= 1 && M.games.every(g => !g.played && g.date && g.date.mon), tag + ' lookup');
  assert.deepEqual(pick(B, A).games, M.games, 'either way round'); assert.equal(pick(A, A).games.length, 0);
  const tgt = M.games[M.games.length > 1 ? 1 : 0]; let guard = 0;
  while (played(L) < tgt.week - 1 && guard++ < 200) night(L);   // SIM TO IT (the All-Star weekend is a night of its own on the way)
  if (S.cmStatus(L).allStarDue) night(L);
  assert.equal(played(L), tgt.week - 1, tag + ' sim to the night'); assert.equal(L.rng === rng, false);
  const ton = S.cmTonight(L), hit = ton.find(g => g.home.id === tgt.home && g.away.id === tgt.away);
  assert(hit && !hit.done, `${tag}: ${tgt.away} @ ${tgt.home} is not tonight`); assert.equal(ton.length, 15);
  assert(pick(A, B).games.find(g => g.week === tgt.week).tonight, tag + ' tonight');
  assert(S.cmWatched(L, hit.idx, 131, 77), tag + ' watched');   // the score on the screen is the one that counts
  const other = ton.find(g => g !== hit && g.idx !== 'm'); assert(S.cmWatched(L, other.idx, 88, 143));
  night(L);
  const fin = pick(A, B).games.find(g => g.week === tgt.week); assert(fin.played && fin.hs === 131 && fin.as === 77 && !fin.tonight, tag + ' final ' + JSON.stringify(fin));
  const fo = pick(other.home.id, other.away.id).games.find(g => g.week === tgt.week); assert(fo.hs === 88 && fo.as === 143, tag + ' second watched game');
  assert.equal(pick(A, B).games.filter(g => g.played).length, M.games.filter(g => g.week <= tgt.week).length);

  // ---- 3. a league from before v137, part-way through a season: a calendar from tonight on, tonight's drawn games kept
  const k0 = played(L), ton2 = S.cmTonight(L), w2 = ton2.find(g => g.idx !== 'm'); assert(S.cmWatched(L, w2.idx, 99, 104));
  delete L.commish.cal; const L2 = JSON.parse(JSON.stringify(L)), c2 = S.cmCal(L2), slate = S.cmTonight(L2);
  assert.equal(c2.from, k0); assert.equal(c2.g[k0 - 1], null);
  assert.deepEqual(slate.map(g => [g.home.id, g.away.id, g.done]), ton2.map(g => [g.home.id, g.away.id, g.idx === w2.idx]), tag + ' tonight changed');
  shape(L2, c2, k0, tag + ' (old league)');
  assert.deepEqual(c2.g[k0].slice(2).map(i => c2.t[i]), [].concat(...slate.filter(g => g.idx !== 'm').map(g => [g.home.id, g.away.id])));
  const old = S.cmMeet(L2, w2.home.id, w2.away.id); assert.equal(old.from, k0); assert(old.games.every(g => g.week > k0));
  for (let i = 0; i < 200 && !S.seasonReady(L2); i++) night(L2);
  L2.league.teams.forEach(t => assert.equal(t.w + t.l, 82, `${tag} (old league): ${t.id} played ${t.w + t.l}`));
  assert.deepEqual(S.cmMeet(L2, w2.home.id, w2.away.id).games[0].hs, 99);

  // ---- 4. the whole season: 82 games each, every night the one on the calendar, the standings are the calendar's scores
  for (let i = 0; i < 200 && !S.seasonReady(L); i++) { const k = played(L), due = S.cmStatus(L).allStarDue, row = due ? null : S.cmCal(L).g[k].slice(); night(L); if (row) assert.deepEqual(S.cmCal(L).g[k].slice().sort(), row.sort(), `${tag}: night ${k + 1} was not the one planned`); }
  const W = {}, cc = S.cmCal(L); T.forEach(t => { W[t] = [0, 0]; });
  assert.equal(cc.from, k0, tag);   // (step 3 threw the first part away on purpose)
  for (let k = k0; k < 82; k++) { const row = cc.g[k], r = cc.r[k]; assert(r && r.length === 30, `${tag}: night ${k + 1} has no scores`); for (let i = 0; i < 30; i += 2) { const h = cc.t[row[i]], a = cc.t[row[i + 1]]; assert(r[i] !== r[i + 1]); W[r[i] > r[i + 1] ? h : a][0]++; W[r[i] > r[i + 1] ? a : h][1]++; } }
  L.league.teams.forEach(t => { assert.equal(t.w + t.l, 82, `${tag}: ${t.id} played ${t.w + t.l}`); assert(t.w >= W[t.id][0] && t.l >= W[t.id][1] && t.w + t.l - W[t.id][0] - W[t.id][1] === k0, `${tag}: ${t.id} ${t.w}-${t.l} against the calendar's ${W[t.id]}`); });
  assert(pick(A, B).games.every(g => g.played && !g.tonight));
  // the playoffs and the summer keep it for the record; the next season has its own
  S.endRegularSeason(L); assert.equal(S.cmCal(L), cc); assert.equal(pick(A, B).next, -1);
  for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true });
  assert.equal(S.cmCal(L), cc); S.cmOffseason(L);
  const nx = S.cmCal(L); assert(nx !== cc && nx.s === L.season && nx.from === 0 && !nx.r[0], tag + ' next season'); shape(L, nx, 0, tag + ' next season');
}
const ms = all.ms.reduce((a, b) => a + b, 0) / all.ms.length;
console.log(`calendar: ${LEAGUES} leagues, ${AHEAD} summers ahead: OK`);
console.log('  other conference, games a pair', JSON.stringify(all.far), '· own conference', JSON.stringify(all.near));
console.log('  nights between rematches (8 = 8 or more)', JSON.stringify(all.gap));
console.log('  home games a team', JSON.stringify(all.home), '· longest home stand or road trip', JSON.stringify(all.run));
console.log(`  built in ${ms.toFixed(0)} ms`);
