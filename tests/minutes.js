// Minutes come first: node tests/minutes.js [seed] [years]. A league `years` summers ahead, on the players it generated.
// Every position is played for 48 minutes by a starter and his backup, 240 a team, and what a man puts up follows the
// minutes he plays: nobody who is in the rotation is left out of the scoring, the boards and the passing.
'use strict';
const path = require('path'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem() {}, removeItem() {} };
const S = require(path.join(__dirname, '..', 'sim.js')), SEED = +process.argv[2] || 5, YEARS = process.argv[3] == null ? 6 : +process.argv[3];
const st = S.cmNew({ seed: SEED, noSave: true }), run = stop => { for (let g = 0; g < 400 && !stop(); g++) S.cmNight(st, { noSave: true, autoEnd: true }); };
for (let y = 0; y < YEARS; y++) { run(() => st.phase === 'offseason'); S.cmOffseason(st); }
const mean = a => a.reduce((s, v) => s + v, 0) / a.length, med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const between = (v, lo, hi, what) => assert(v >= lo && v <= hi, `${what}: ${(+v).toFixed(2)}, wanted ${lo} to ${hi}`);
const corr = (x, y) => { const mx = mean(x), my = mean(y); let a = 0, b = 0, c = 0; x.forEach((v, i) => { a += (v - mx) * (y[i] - my); b += (v - mx) ** 2; c += (y[i] - my) ** 2; }); return a / Math.sqrt(b * c); };

// 1. the depth chart: a starter and a backup at each position, 48 minutes between them, nobody in two places
const NEXT = { PG: ['PG', 'SG'], SG: ['PG', 'SG', 'SF'], SF: ['SG', 'SF', 'PF'], PF: ['SF', 'PF', 'C'], C: ['PF', 'C'] }; let fit = 0, jobs = 0;
st.league.teams.forEach(t => {
  const R = S.teamRotation(st, t.id), seen = new Set(); assert.equal(R.length, 5);
  R.forEach(r => {
    assert(r.starter && r.backup, t.id + ' has nobody at ' + r.pos);
    assert.equal(r.starter.min + r.backup.min, 48, `${t.id} ${r.pos}: ${r.starter.min} + ${r.backup.min}`);
    between(r.starter.min, 24, 38, t.id + ' ' + r.pos + ' starter'); assert(!r.third || !r.third.min);
    [r.starter, r.backup, r.third].forEach(m => { if (!m) return; assert(!seen.has(m.id), m.name + ' twice'); seen.add(m.id); });
    jobs++; if (NEXT[r.pos].includes(r.backup.pos)) fit++;
  });
  between(mean(R.map(r => r.starter.min)), 29, 36.5, t.id + ' starters');
  between(R.reduce((s, r) => s + r.starter.share + r.backup.share, 0), 0.999, 1.001, t.id + ' shots');
  R.forEach(r => [r.starter, r.backup].forEach(m => assert(m.share / m.min * 240 > 0.3, `${t.id} ${m.name} (${m.ovr}): ${m.min} minutes, ${(m.share * 100).toFixed(1)}% of the shots`)));
});
between(fit / jobs, 0.85, 1, 'backups at their own position or the one next to it');

// 2. a full season
run(() => st.phase !== 'regular');
const all = S.cmList(st, 'team').map(({ p, t }) => ({ p, t, a: S.seasonAvg(st, p) })).filter(x => x.a && x.a.g);
const whole = [...new Set(all.map(x => x.t.id))].filter(id => { const m = all.filter(x => x.t.id === id).reduce((s, x) => s + x.a.min * x.a.g, 0) / 82; return Math.abs(m - 240) < 1.5; });
assert(whole.length >= 8, 'only ' + whole.length + ' teams kept their roster all year');   // (a traded man's minutes moved with him)
const reg = all.filter(x => x.a.g >= 40 && x.a.min >= 12), bench = reg.filter(x => !x.a.gs), start = reg.filter(x => x.a.gs >= x.a.g * 0.8), per = (x, k) => x.a[k] / x.a.min * 36;
between(mean(start.map(x => x.a.min)), 31, 35, 'a starter plays'); between(mean(bench.map(x => x.a.min)), 13, 18, 'a backup plays'); between(Math.max(...all.map(x => x.a.min)), 35, 39.5, 'the most minutes');
// what a man puts up follows his minutes
between(corr(reg.map(x => x.a.min), reg.map(x => x.a.pts)), 0.75, 1, 'minutes and points'); between(corr(reg.map(x => x.a.min), reg.map(x => x.a.pts + x.a.reb + x.a.ast)), 0.82, 1, 'minutes and points + rebounds + assists');
// nobody in a rotation is a passenger: the worst of them still score, and a bench man's 36 minutes look like a player's
reg.forEach(x => assert(per(x, 'pts') >= 4.2 && per(x, 'pts') + per(x, 'reb') + per(x, 'ast') >= 7.5, `${x.p.name} (${x.p.pos} ${x.p.ovr}): ${x.a.min} minutes, ${x.a.pts} points, ${x.a.reb} rebounds, ${x.a.ast} assists`));
between(med(bench.map(x => per(x, 'pts'))), 9.5, 14.5, 'a bench man per 36'); between(med(bench.map(x => per(x, 'pts'))) / med(start.map(x => per(x, 'pts'))), 0.58, 0.95, 'bench against starters, per minute');
const bp = {}; all.forEach(x => { if (whole.includes(x.t.id) && !x.a.gs) bp[x.t.id] = (bp[x.t.id] || 0) + x.a.pts * x.a.g / 82; }); between(mean(Object.values(bp)), 18, 32, 'bench points a game');
// the scheme and the roster come second: the stars still lead the league, the passers still pass
const pts = all.filter(x => x.a.g >= 40).map(x => x.a.pts).sort((a, b) => b - a); between(pts[0], 27, 37, 'scoring leader'); between(pts.filter(v => v >= 25).length, 3, 20, 'men at 25 a game');
const ast = k => mean(reg.filter(x => x.p.attrs.pass >= k && x.p.attrs.pass < k + 15).map(x => per(x, 'ast'))); assert(ast(45) < ast(60) && ast(60) < ast(75) && ast(75) < ast(90), 'a better passer did not pass more'); between(Math.max(...all.map(x => x.a.ast)), 7.5, 15.5, 'assist leader');
const tot = k => mean(whole.map(id => all.filter(x => x.t.id === id).reduce((s, x) => s + x.a[k] * x.a.g, 0) / 82)); between(tot('ast'), 19, 27, 'team assists'); between(tot('reb'), 37, 48, 'team rebounds');

// 3. your own simmed games: the box adds up, position by position, and your teammates' bench plays its part
global.window = global; global.HR = { Sim: S };
const c = S.newCareer({ name: 'Sixth Man', number: 6, position: ['PG', 'SG', 'SF', 'PF', 'C'][SEED % 5], look: { skin: 1, hair: 'buzz', heightIn: 78, weightLb: 210, wingspanIn: 82 }, seed: SEED, noSave: true });
let games = 0, mop = 0;
for (let i = 0; i < 82 && c.phase === 'regular' && !S.seasonReady(c); i++) {
  c.player.energy = 90; const g = S.startGame(c), charts = { us: S.teamRotation(c), them: S.teamRotation(c, g.opp.id) }; g.simToEnd(); games++;
  const e = c.gameLog[c.gameLog.length - 1];
  ['us', 'them'].forEach(k => {
    const row = {}; e.box[k].forEach(r => { row[r[0]] = { min: r[6], pts: r[7], gs: r[5] }; });
    const G = e.box[k].reduce((s, r) => s + r[6], 0) / 5; assert(G === 48 || G === 53 || G === 58, k + ' played ' + G * 5 + ' minutes');
    charts[k].forEach(r => { const on = [r.starter, r.backup, r.third].filter(Boolean).map(m => row[m.isMe ? 'me' : m.id]); assert.equal(on.reduce((s, m) => s + m.min, 0), G, `${k} ${r.pos}: ${on.map(m => m.min).join(' + ')}`); assert(on[0].gs && on[0].min >= on[1].min - 6); if (on[2] && on[2].min) mop++; });
    e.box[k].forEach(r => assert(r[6] > 0 || r[7] === 0, r[1] + ' scored without playing'));
  });
}
assert.equal(games, 82); assert(mop > 0, 'no blowout all season');
const mates = c.league.teams.find(t => t.id === c.player.teamId).roster.map(p => ({ p, a: S.seasonAvg(c, p) })).filter(x => x.a && x.a.g >= 40 && !x.a.gs && x.a.min >= 10);
assert(mates.length >= 3, 'only ' + mates.length + ' teammates off the bench'); mates.forEach(x => assert(x.a.pts / x.a.min * 36 >= 4.2, `your teammate ${x.p.name}: ${x.a.min} minutes, ${x.a.pts} points`));
console.log(`seed ${SEED}, ${YEARS} summers: starters ${mean(start.map(x => x.a.min)).toFixed(1)} min, backups ${mean(bench.map(x => x.a.min)).toFixed(1)} | bench per 36: ${med(bench.map(x => per(x, 'pts'))).toFixed(1)} pts ${med(bench.map(x => per(x, 'reb'))).toFixed(1)} reb ${med(bench.map(x => per(x, 'ast'))).toFixed(1)} ast, lowest ${Math.min(...reg.map(x => per(x, 'pts'))).toFixed(1)} pts | leaders ${pts[0]} pts, ${Math.max(...all.map(x => x.a.ast))} ast | your bench: ${mates.map(x => x.a.min + ' min ' + x.a.pts + ' pts').join(', ')}`);
console.log('ALL GOOD');
