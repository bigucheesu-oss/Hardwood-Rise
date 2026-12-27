// v124 the sound of a live game: node tests/court-sound.js [seed] [summers ahead] [games]. No speakers: it writes down what would be
// played, over whole games between generated rosters. Dribbles are even, never doubled; shoes and steps are heard but don't pile up; the
// right side's name is sung, "defense" for whoever is at home; every score gets its reaction; a paused game says nothing.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
let T = 100; performance.now = () => T * 1000;
const S = require('../sim.js'), Match = require('../match.js'), Coach = require('../coach.js'), CS = require('../courtsound.js');
const SEED = +process.argv[2] || 23, YEARS = +process.argv[3] || 0, GAMES = +process.argv[4] || 4, DT = 1 / 60;
global.fetch = () => new Promise(() => {});
const st = S.cmNew({ seed: SEED });
for (let y = 0; y < YEARS; y++) { for (let g = 0; g < 999 && st.phase !== 'offseason'; g++) S.cmNight(st); S.cmOffseason(st); }
const teams = st.league.teams, K = CS._tables;
for (const t of teams) {   // every team in the league has its chant, and the file is there
  const id = t.name.toLowerCase().replace(/[^a-z]/g, '');
  assert(K.ROUND[id] > 2, t.name + ' has no chant'); assert(fs.existsSync(path.join(__dirname, '../sfx/chant_' + id + '.mp3')), id);
}
for (const id of Object.keys(K.ROUND)) assert(fs.existsSync(path.join(__dirname, '../sfx/chant_' + id + '.mp3')), id);
const five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => JSON.parse(JSON.stringify(t.roster.find(p => p.pos === pos) || t.roster[i])));
const all = { gaps: [], sq: 0, st: 0, secs: 0, live: 0, go: 0, de: 0, mvp: 0, organ: 0, pops: 0, scores: 0, jump: [] };
for (let n = 0; n < GAMES; n++) {
  let s = SEED * 31 + n + 1; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, home = n % 2, a = teams[n * 2 % teams.length], b = teams[(n * 2 + 1) % teams.length];
  let ev = null; const ctx = { currentTime: T }, lines = [];
  CS.log = (k, v, o) => lines.push([M.time, k, v, o]);
  const M = new Match({ us: five(a), them: five(b), coach: Coach, qlen: 150, rnd, onEvent(t, o) {
    CS.event(t, o); if (t === 'score') { ev = lines.length; all.scores++; }
  } });
  const o = { ctx, mode: 'arena', home, names: [a.name, b.name], speed: 1, paused: false, sim: false, muted: false }; let pose = [], since = -9;
  for (let i = 0; i < 60 * 1500 && !M.done; i++) {
    T += DT; ctx.currentTime = T; M.tick(DT); const from = lines.length; CS.update(M, o);
    const c = CS.state(), O = M.off; if (M.phase === 'live') all.live += DT;
    for (const l of lines.slice(from)) {
      if (l[1] === 'chant:de') assert.equal(O.team, 1 - home, 'defense while the home side has the ball'); if (l[1] === 'chant:go') assert.equal(O.team, home, "let's go while the other side has the ball");
      if (/^b\d$/.test(l[1]) && M.ball.holder) { if (since > 0 && pose === M.ball.holder) { all.gaps.push(M.time - since); all.jump.push(Math.abs(l[2] - all.lastV)); } since = M.time; pose = M.ball.holder; all.lastV = l[2]; }
    }
    if (!M.ball.holder) since = -9;
    if (i === 60 * 200) { const w = lines.length; o.paused = true; for (let k = 0; k < 120; k++) { T += DT; ctx.currentTime = T; CS.update(M, o); } o.paused = false; assert.equal(lines.length, w, 'a paused game made a sound'); since = -9; }
    void c;
  }
  all.secs += M.time; const cnt = re => lines.filter(l => re.test(l[1])).length;
  all.sq += cnt(/^[ql]\d$/); all.st += cnt(/^s\d$/); all.go += cnt(/^chant:go/); all.de += cnt(/^chant:de/); all.mvp += cnt(/^chant:mvp/); all.organ += cnt(/^chant:organ/); all.pops += cnt(/^[yR]\d$/); void ev;
  for (let i = 1, l = lines.filter(x => /^[bsqcnr]\d$/.test(x[1])); i < l.length; i++) assert(!(l[i][1] === l[i - 1][1] && l[i][1][0] !== 's' && l[i][0] - l[i - 1][0] < 0.5), 'the same take twice running: ' + l[i][1]);
  for (let i = 1, l = lines.filter(x => /^chant[_:]/.test(x[1])); i < l.length; i++) {   // one voice at a time: a round is over before the next one starts
    if (l[i][1] !== l[i - 1][1] || l[i][1][5] === ':') continue;   // a new chant
    const d = l[i][3].at - l[i - 1][3].at, want = K.ROUND[l[i][1].slice(6)]; assert(d > want - 0.02 && d < want + 0.05, l[i][1] + ' comes round after ' + d);
  }
  { const own = 'chant_' + [a, b][home].name.toLowerCase().replace(/[^a-z]/g, ''); for (const l of lines) if (/^chant_/.test(l[1])) assert([own, 'chant_de', 'chant_mvp', 'chant_charge'].includes(l[1]), l[1] + " in somebody else's building"); }
  assert(lines.every(l => isFinite(l[2])), 'a volume that is not a number');
}
const g = all.gaps.sort((x, y) => x - y), q = f => g[Math.floor(f * (g.length - 1))], min = all.live / 60, gm = GAMES;
const near = g.filter(x => x < 0.9);
console.log(`seed ${SEED} +${YEARS}: ${gm} games, dribble gaps 1% ${q(0.01).toFixed(2)} 5% ${q(0.05).toFixed(2)} mid ${q(0.5).toFixed(2)} 95% ${q(0.95).toFixed(2)} | a minute of live play: ${(g.length / min).toFixed(0)} dribbles, ${(all.sq / min).toFixed(0)} squeaks, ${(all.st / min).toFixed(0)} steps | a game: go ${all.go / gm} defense ${all.de / gm} mvp ${all.mvp / gm} organ ${all.organ / gm}, ${all.scores / gm} scores ${all.pops / gm} cheers | volume step ${(all.jump.reduce((x, y) => x + y, 0) / all.jump.length).toFixed(3)}`);
assert(q(0) >= 0.16, 'two dribbles on top of each other'); assert(near.length / g.length > 0.85, 'dribbles go missing');
assert(all.sq / min > 10 && all.sq / min < 60, 'squeaks a minute'); assert(all.st / min < 420, 'too many steps');
assert(all.go / gm >= 2 && all.de / gm >= 2, 'chants'); assert(all.pops > all.scores * 0.4, 'pops');
console.log('court sound ok');
process.exit(0);
