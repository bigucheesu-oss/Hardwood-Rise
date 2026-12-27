// v109 well-rounded stars: node tests/all-round.js [seed] [summers]. Generated players years into a league: OVR is six jobs, the
// best players do most of them, scorers pass and rebound, college stars too, and the best players' teams win. Then an older save.
'use strict';
const path = require('path'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(path.join(__dirname, '..', 'sim.js')), SEED = +process.argv[2] || 7, YEARS = process.argv[3] == null ? 7 : +process.argv[3], K = S.ATTR_KEYS;
const mean = a => a.reduce((s, v) => s + v, 0) / a.length, sd = a => Math.sqrt(mean(a.map(x => (x - mean(a)) ** 2))), between = (v, lo, hi, what) => assert(v >= lo && v <= hi, `${what}: ${(+v).toFixed(2)}, wanted ${lo} to ${hi}`);
const made = (...v) => Object.fromEntries(K.map((k, i) => [k, v[i]]));   // layup dunk inside mid three ft dribble pass reb perD intD steal block

// the rule itself: Shine's all-round forward is a 95+ and stands above a specialist with more 90s than he has
const whole = made(92, 95, 86, 83, 78, 76, 85, 94, 80, 80, 79, 66, 76), special = made(93, 73, 61, 91, 93, 91, 97, 95, 58, 86, 52, 87, 47);
between(S.ovrFor(whole, 'SF'), 95, 98, 'the all-round forward');
S.POSITIONS.forEach(p => assert(S.ovrFor(whole, p) > S.ovrFor(special, p), 'the specialist is ahead at ' + p));
S.POSITIONS.forEach(p => [whole, special].forEach(a => K.forEach(k => { for (let v = 26; v < 99; v += 3) assert(S.ovrFor({ ...a, [k]: v + 3 }, p) >= S.ovrFor({ ...a, [k]: v }, p), k + ' up, OVR down at ' + p); })));

const st = S.cmNew({ seed: SEED, noSave: true }), run = stop => { for (let g = 0; g < 400 && !stop(); g++) S.cmNight(st, { noSave: true, autoEnd: true }); };
for (let y = 0; y < YEARS; y++) { run(() => st.phase === 'offseason'); S.cmOffseason(st); }
const stars = [], wins = [], line = [], col = [], top = [];
for (let y = 0; y < 3; y++) {
  run(() => st.phase !== 'regular');
  const L = S.cmList(st, 'team').map(({ p, t }) => ({ p, t, a: S.seasonAvg(st, p) }));
  L.forEach(x => { assert.equal(S.skill(x.p), S.ovrFor(x.p.attrs, x.p.pos)); if (S.skill(x.p) >= 88) stars.push(x.p); if (x.a && x.a.g >= 55 && x.a.min >= 28 && x.a.pts >= 22) line.push(x); });
  const w = st.league.teams.map(t => t.w); wins.push({ sd: sd(w), hi: Math.max(...w), lo: Math.min(...w) });
  st.league.teams.forEach(t => top.push([Math.max(...t.roster.map(S.skill)), t.w]));
  st.col.pl.forEach(k => { const n = k.S[0]; if (n >= 15 && k.S[2] / n >= 24 && k.s2 >= 9) col.push({ p: k.p, pts: k.S[3] / n, reb: k.S[4] / n, ast: k.S[5] / n }); });
  if (y < 2) { run(() => st.phase === 'offseason'); S.cmOffseason(st); }
}
// stars: at least four of the six jobs at a high level for most of them, all of them different
const jobs = stars.map(p => S.jobsOf(p.attrs).sort((a, b) => b - a));
between(mean(jobs.map(j => j[3])), 75, 88, 'the fourth best job of an 88+'); between(jobs.filter(j => j[3] >= 70).length / jobs.length, 0.85, 1, 'stars with four jobs');
between(mean(jobs.map(j => j[5])), 50, 70, 'the worst job of an 88+');
// big scorers pass and rebound (Kobe's 4 assists are the low end, not a rarity to be beaten)
between(mean(line.map(x => x.a.ast)), 4.2, 7, 'assists of a 22 point scorer'); between(mean(line.map(x => x.a.reb)), 4.8, 8, 'rebounds of a 22 point scorer');
assert(line.filter(x => x.a.ast < 2).length <= line.length * 0.05 && line.filter(x => x.a.reb < 2.5).length <= line.length * 0.05, 'empty scorers');
// college stars: the lines a real five-star puts up
const of = p => col.filter(x => p.includes(x.p)), big = of(['PF', 'C']), wing = of(['SG', 'SF']), pg = of(['PG']);
if (pg.length > 2) { between(mean(pg.map(x => x.ast)), 4.5, 7.5, 'college point guards, assists'); between(mean(pg.map(x => x.reb)), 3, 5.5, 'college point guards, rebounds'); }
if (wing.length > 2) { between(mean(wing.map(x => x.ast)), 2.2, 4.8, 'college wings, assists'); between(mean(wing.map(x => x.reb)), 3.9, 7.2, 'college wings, rebounds'); }
if (big.length > 2) { between(mean(big.map(x => x.ast)), 1, 3, 'college bigs, assists'); between(mean(big.map(x => x.reb)), 7.2, 11, 'college bigs, rebounds'); }
// the standings: real distance between good and bad, and the best players are on the good side
between(mean(wins.map(w => w.sd)), 8.5, 14, 'spread of wins'); between(mean(wins.map(w => w.hi)), 58, 74, 'best record'); between(mean(wins.map(w => w.lo)), 10, 28, 'worst record');
const led = (lo, hi) => { const a = top.filter(x => x[0] >= lo && x[0] <= hi).map(x => x[1]); return a.length ? mean(a) : NaN; };
assert(led(90, 99) > led(80, 85) + 9, `teams led by a 90+ won ${led(90, 99).toFixed(1)}, by an 80 to 85 ${led(80, 85).toFixed(1)}`);

// a save from before (ovrModel 3): the same people at the same OVR with rounder games, hand-made players untouched, once
const own = S.cmCreate(st, { name: 'Own Man', pos: 'SF', attrs: whole, ovr: 90, age: 27, height: 81, weight: 250, dest: 'fa' });
S.cmList(st).forEach(({ p }) => { p.ovr = S.skill(p); ['ib', 'itg', 'eye', 'im'].forEach(k => delete p[k]); });   // (there were no Intangibles then: overall was the ratings)
const some = st.league.teams[3].roster[0]; some.ovr = 88; some.attrs = { ...special }; some.pos = 'PG'; own.ovr = 90; st.ovrModel = 3;
const was = new Map(S.cmList(st).map(({ p }) => [p.id, p.ovr])), pots = new Map(S.cmList(st).map(({ p }) => [p.id, p.pot]));
S.save(st); let L = S.cmLoad(); assert.equal(L.ovrModel, S.OVR_MODEL);
S.cmList(L).forEach(({ p }) => { if (p.id === own.id) return; assert(Math.abs(p.ovr - was.get(p.id)) <= 1, `${p.name} ${was.get(p.id)} -> ${p.ovr}`); if (pots.get(p.id)) assert(p.pot >= p.ovr && (p.pot === p.ovr || Math.abs(p.pot - pots.get(p.id)) <= 1)); });
const o2 = S.cmFind(L, own.id).p; assert.deepEqual(o2.attrs, whole); between(o2.ovr, 95, 98, 'his own player, read again');
assert(S.cmFind(L, some.id).p.attrs.reb > special.reb - 1);
const once = JSON.stringify(L.league.teams.map(t => t.roster.map(p => p.attrs))); S.save(L); L = S.cmLoad(); assert.equal(JSON.stringify(L.league.teams.map(t => t.roster.map(p => p.attrs))), once, 'converted twice');
console.log(`seed ${SEED}, ${YEARS} summers: ${stars.length} stars, jobs best to worst ${[0, 1, 2, 3, 4, 5].map(i => mean(jobs.map(j => j[i])).toFixed(0)).join(' ')} | 22+ scorers ${mean(line.map(x => x.a.pts)).toFixed(1)}/${mean(line.map(x => x.a.reb)).toFixed(1)}/${mean(line.map(x => x.a.ast)).toFixed(1)} | wins sd ${mean(wins.map(w => w.sd)).toFixed(1)}, ${wins.map(w => w.hi + '-' + w.lo).join(' ')} | led by a 90+ ${led(90, 99).toFixed(0)} wins, by an 80 to 85 ${led(80, 85).toFixed(0)}`); console.log('ALL GOOD');
