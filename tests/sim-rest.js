// v132 SIM TO END: node tests/sim-rest.js [summers ahead] [games]. A game that was watched (or played) for a while and then
// simmed reads like any other full game: its scores, leaders and minutes are those of the league's own simmed games, on
// today's rosters or on the ones generated `summers` ahead. What was seen stays in the box, and the box on the screen is
// the one that goes in the books.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem() {}, removeItem() {} };
const S = require(root + '/sim.js'), Match = require(root + '/match.js'), Coach = require(root + '/coach.js'); global.window = global; global.HR = { Sim: S, Tend: require(root + '/tendencies.js'), College: require(root + '/college.js') };
const AHEAD = +process.argv[2] || 0, GAMES = +process.argv[3] || 40, DT = 1 / 60, KEYS = ['oreb', 'reb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'pts'];
const mean = a => a.reduce((s, v) => s + v, 0) / a.length, max = a => Math.max(...a), dice = n => { let s = n * 977 + 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const L = S.cmNew({ seed: 31 + AHEAD, noSave: true }), T = L.league.teams;
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const leaders = (rows, o) => { ['pts', 'reb', 'ast', 'min'].forEach(k => o[k].push(max(rows.map(l => l[k])))); o.bench.push(rows.filter(l => !l.gs).reduce((s, l) => s + l.pts, 0)); };
const blank = () => ({ pts: [], reb: [], ast: [], min: [], bench: [], team: [], margin: [] });

// ---- 1. what the league's own games look like: every box of a few simmed nights (the players' game logs)
const norm = blank(), par = () => { const by = {}; T.forEach(t => t.roster.forEach(p => { const g = p.gl && p.gl[0]; if (g) (by[t.id] = by[t.id] || []).push({ us: g[5], them: g[6], gs: g[8], key: g.slice(0, 7).join(), min: g[9], pts: g[10], reb: g[12], ast: g[13] }); })); return by; };
for (let n = 0; n < 6; n++) { S.cmNight(L, { noSave: true }); Object.values(par()).forEach(r0 => { const tonight = r0.reduce((a, l) => (a[l.key] = (a[l.key] || 0) + l.pts, a), {}), r = r0.filter(l => tonight[l.key] === l.us);   // (a man who sat still carries his last game)
  leaders(r, norm); norm.team.push(r[0].us); norm.margin.push(Math.abs(r[0].us - r[0].them)); }); }

// ---- 2. watched for a while, then simmed
const got = blank(); let q12 = 0;
for (let n = 0; n < GAMES; n++) {
  // mostly a couple of minutes, some a half and longer, one in ten into the last seconds or overtime
  const A = T[(n * 7) % T.length], B = T[(n * 7 + 3 + n % 5) % T.length], s = S.exhibition(L, A.id, B.id), Q = [180, 120, 180, 300, 720][n % 5], see = n % 10 === 9 ? 1e9 : [120, 60, 420, 200, 300][n % 5];
  const M = new Match({ us: s.lu.us, them: s.lu.them, plans: s.gplan, coach: Coach, qlen: Q, rnd: dice(n + 1), onEvent() {} });
  for (let i = 0; i < see / DT && !M.done && M.phase !== 'final' && !(see === 1e9 && M.quarter >= 4 && M.clock < 6) && !(n % 20 === 19 && M.quarter > 4); i++) M.tick(DT);
  const seen = M.result().players.map(p => ({ id: p.id, team: p.team, sec: p.sec, line: Object.assign({}, p.line) })), rng = L.rng, gl = JSON.stringify(A.roster[0].gl);
  const at = { score: M.score.slice(), quarter: M.quarter, clock: M.clock, qlen: M.qlen, players: seen }, R = S.simRestOfGame(L, A.id, B.id, at, n + 5), tag = `game ${n} (Q${M.quarter} ${M.clock.toFixed(0)} of ${Q}, ${at.score.join('-')} -> ${R.home}-${R.away})`;
  assert.equal(L.rng, rng, 'the save moved on'); assert.equal(JSON.stringify(A.roster[0].gl), gl, 'something was recorded');
  assert.deepEqual(S.simRestOfGame(L, A.id, B.id, at, n + 5).box, R.box, 'the same dice, the same game');
  assert(R.home !== R.away && R.home >= at.score[0] && R.away >= at.score[1], tag);
  [[R.lines.home, R.home], [R.lines.away, R.away]].forEach(([rows, pts], t) => {
    assert.equal(rows.reduce((a, l) => a + l.pts, 0), pts, tag + ' points'); assert.equal(rows.reduce((a, l) => a + l.min, 0), 240 + 25 * R.ot, tag + ' minutes');
    rows.forEach(l => { assert(l.fgm <= l.fga && l.tpm <= l.tpa && l.ftm <= l.fta && l.tpm <= l.fgm && l.oreb <= l.reb && l.min <= 48 + 5 * R.ot, tag + ' ' + l.pl.name); assert.equal(2 * l.fgm + l.tpm + l.ftm, l.pts, tag + ' ' + l.pl.name + ' shots'); KEYS.forEach(k => assert(Number.isInteger(l[k]) && l[k] >= 0, k)); });
    seen.filter(p => p.team === t).forEach(p => { const l = rows.find(x => x.id === p.id); assert(l || !p.sec, tag); if (l) KEYS.forEach(k => assert(l[k] >= p.line[k], `${tag} ${l.pl.name} had ${p.line[k]} ${k} and ends with ${l[k]}`)); });
    if (Q < 720) { leaders(rows, got); got.team.push(pts); }
  });
  if (Q < 720) got.margin.push(Math.abs(R.home - R.away)); else q12++;
}
const say = o => `team ${mean(o.team).toFixed(1)} (${max(o.team)}), margin ${mean(o.margin).toFixed(1)}, best scorer ${mean(o.pts).toFixed(1)} (${max(o.pts)}), rebounder ${mean(o.reb).toFixed(1)} (${max(o.reb)}), passer ${mean(o.ast).toFixed(1)} (${max(o.ast)}), most minutes ${mean(o.min).toFixed(1)}, bench ${mean(o.bench).toFixed(1)}`;
console.log(`${AHEAD} summers ahead\n  the league's own games: ${say(norm)}\n  watched, then simmed:   ${say(got)}`);
[['team', 7], ['pts', 5], ['reb', 3], ['ast', 3], ['min', 5], ['bench', 7], ['margin', 5]].forEach(([k, d]) => assert(Math.abs(mean(got[k]) - mean(norm[k])) < d, `${k}: ${mean(got[k]).toFixed(1)}, the league's ${mean(norm[k]).toFixed(1)}`));
assert(max(got.pts) <= 65 && max(got.ast) <= 28 && max(got.team) <= 155, 'a crazy line'); assert(q12 > 0 || GAMES < 5);

// ---- 3. the books hold the box that was on the screen: a night game, the placeholder's own game
['slate', 'm'].forEach((kind, i) => {
  const x = S.cmTonight(L).find(g => !g.done && (kind === 'm') === (String(g.idx) === 'm')); if (!x) return assert(false, 'no game to watch');
  const s = S.exhibition(L, x.home.id, x.away.id), M = new Match({ us: s.lu.us, them: s.lu.them, plans: s.gplan, coach: Coach, qlen: 180, rnd: dice(90 + i), onEvent() {} }); for (let k = 0; k < 120 / DT; k++) M.tick(DT);
  const R = S.simRestOfGame(L, x.home.id, x.away.id, { score: M.score.slice(), quarter: M.quarter, clock: M.clock, qlen: M.qlen, players: M.result().players }, 3);
  assert(S.cmWatched(L, String(x.idx), R.home, R.away, R.box)); if (kind === 'm') { L.commish.mine = JSON.parse(JSON.stringify(L.commish.mine)); S.cmNight(L, { noSave: true }); }   // it may be saved in between
  [[x.home, R.lines.home, R.home], [x.away, R.lines.away, R.away]].forEach(([t, rows, pts]) => rows.forEach(l => { const g = l.pl.gl[0]; assert.deepEqual([g[5], g[9], g[10], g[12], g[13], g[17], g[18]], [pts, l.min, l.pts, l.reb, l.ast, l.fgm, l.fga], `${kind}: ${l.pl.name} in the books`); }));
});

// ---- 4. a career game you played for a while: your teammates' and opponents' lines are a full game's too
const c = S.newCareer({ name: 'Sim Rest', number: 8, position: 'SG', look: { skin: 1, hair: 'buzz', heightIn: 77, weightLb: 205, wingspanIn: 81 }, seed: 12 + AHEAD, noSave: true }), live = [], sim = [], pts = [];
for (let n = 0; n < Math.min(60, GAMES * 1.5); n++) {
  c.player.energy = 90; const s = S.startGame(c); let mine = 0;
  if (n % 3 === 0) {
    const M = new Match({ us: s.lu.us, them: s.lu.them, plans: s.gplan, coach: Coach, qlen: 180, mc: true, rnd: dice(n + 7), rot: s.liveRot, onEvent() {} }); M.autoMe = true;
    for (let i = 0; i < [120, 400, 560][n / 3 % 3] / DT && M.quarter <= 4 && M.phase !== 'final'; i++) M.tick(DT);
    if (M.quarter > 4 || M.phase === 'final') { M.autoMe = true; while (!M.done) M.tick(DT); M.applyTo(s); continue; }
    mine = M.me.line.pts; s.pickUp(M); assert.equal(s.myLine.pts, mine); assert.equal(Object.values(s.box).reduce((a, b) => a + b.pts, 0) + mine, s.score.us + s.score.them, 'the points so far');
  }
  s.simToEnd(); const e = c.gameLog[c.gameLog.length - 1], top = max(['us', 'them'].flatMap(k => e.box[k].filter(r => r[0] !== 'me').map(r => r[7]))); assert.equal(e.box.us.reduce((a, r) => a + r[7], 0), e.us); assert.equal(e.box.them.reduce((a, r) => a + r[7], 0), e.them);
  (n % 3 === 0 ? live : sim).push(top); if (n % 3 === 0) { pts.push(e.us, e.them); assert(e.line[3] >= mine); }
}
console.log(`  career: best other scorer ${mean(live).toFixed(1)} (${max(live)}) after playing a part, ${mean(sim).toFixed(1)} (${max(sim)}) simmed; a team scores ${mean(pts).toFixed(1)}`);
if (live.length >= 8) { assert(Math.abs(mean(live) - mean(sim)) < 7 && max(live) <= 60); assert(mean(pts) > 92 && mean(pts) < 120); }
console.log('OK');
