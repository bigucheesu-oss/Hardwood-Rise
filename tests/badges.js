// v119 badges, the Clutch Gene, closeouts, half-court threes: node tests/badges.js who|shots|games|career [league seed] [summers ahead] [games]
//   who     who has what in a generated league years on, and that Composure, Hustle and Compassion have nothing to do with it
//   shots   what the closeout badges, the gene and composure each do to one and the same shot
//   games   the live league: scoring where it belongs, half-court threes from the men with the tendency only
//   career  the box-score league over whole seasons, and proving the gene with your own player
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'); global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; global.window = global; global.HR = {};
for (const f of ['badges', 'tools', 'impact', 'sim', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match']) require(path.join(root, f + '.js'));
const S = HR.Sim, B = HR.Badges, PART = process.argv[2] || 'who', SEED = +process.argv[3] || 17, AHEAD = process.argv[4] != null ? +process.argv[4] : 6, N = +process.argv[5] || 24, cp = o => JSON.parse(JSON.stringify(o));
const L = S.cmNew({ seed: SEED, noSave: true }), ppg = [];
const season = () => { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); };
if (PART !== 'career') for (let y = 0; y < AHEAD; y++) { season(); S.cmOffseason(L); }
const all = L.league.teams.flatMap(t => t.roster), five = t => { const u = {}; return ['PG', 'SG', 'SF', 'PF', 'C'].map(P => { const c = t.roster.filter(p => !u[p.id]).sort((a, b) => (b.pos === P) - (a.pos === P) || b.ovr - a.ovr)[0]; u[c.id] = 1; return c; }); };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length, rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

if (PART === 'who') {
  const rot = L.league.teams.flatMap(t => t.roster.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 9)), n = p => B.list(p).filter(x => !x.b.gene).length;
  const per = mean(rot.map(n)), gene = all.filter(p => B.of(p).gene).length / all.length, have = {}; rot.forEach(p => Object.keys(B.of(p)).forEach(k => { have[k] = (have[k] || 0) + 1; }));
  assert(per > 1.2 && per < 4, 'badges a man ' + per); assert(gene > 0.03 && gene < 0.14, 'gene ' + gene);
  B.LIST.forEach(b => assert(have[b.id] > 0 && have[b.id] < rot.length * 0.4, b.name + ' ' + have[b.id]));
  const top = rot.slice().sort((a, b) => b.ovr - a.ovr); assert(mean(top.slice(0, 30).map(n)) > 3 * mean(top.slice(-90).map(n)) + 1, 'stars have more');
  all.forEach(p => {
    const was = JSON.stringify(B.of(p));
    for (const v of [25, 99]) { const q = cp(p); q.traits = Object.assign({}, q.traits, { composure: v, hustle: v, compassion: v }); assert.equal(JSON.stringify(B.of(q)), was, 'a trait moved a badge'); }
    const low = cp(p); for (const k in low.attrs) low.attrs[k] = 40; assert(!Object.keys(B.of(low)).some(k => k !== 'gene'), 'badges go with the ratings');
    const lg = HR.Tend.of(p).logo; if (p.attrs.three <= 85) assert.equal(lg, 0, 'Three ' + p.attrs.three + ' has a half-court three'); else assert(lg >= 10, 'Three ' + p.attrs.three + ' has none');
  });
  // the gene has nothing to do with composure across the league, and your own is earned
  const g = all.filter(p => B.of(p).gene), c = p => (p.traits && p.traits.composure) || 50, sd = Math.sqrt(mean(all.map(p => c(p) ** 2)) - mean(all.map(c)) ** 2); assert(Math.abs(mean(g.map(c)) - mean(all.map(c))) < 3.2 * sd / Math.sqrt(g.length) + 0.01, 'gene and composure are linked');
  const me = { id: 'me', isMe: true, attrs: cp(top[0].attrs) }; assert(!B.of(me).gene); assert(B.of(Object.assign({}, me, { gene: true })).gene); assert(!B.geneProof({ gw: 2, mk: 24, ms: 0 }).ok && B.geneProof({ gw: 3 }).ok && B.geneProof({ mk: 25, ms: 25 }).ok && !B.geneProof({ mk: 25, ms: 60 }).ok);
  console.log(`ok who (seed ${SEED}, ${AHEAD} summers): ${per.toFixed(2)} badges a rotation man, gene ${(gene * 100).toFixed(1)}%, half-court shooters ${all.filter(p => p.attrs.three > 85).length} of ${all.length}`);
}

if (PART === 'shots') {
  const none = {}; B.LIST.forEach(b => { none[b.id] = 0; });
  const T = L.league.teams, on = (o, tr) => p => Object.assign(cp(p), { bdOv: Object.assign({}, none, o), traits: Object.assign({}, p.traits, { composure: 50, compassion: 50 }, tr) });
  // the same shot: a three with a man a step away. clo: how much he had to run to get there
  const shot = (k, sh, df, o) => {
    const a = five(T[k % T.length]).map(on({})), b = five(T[(k + 7) % T.length]).map(on({})); a[1] = on(sh.b || {}, sh.t)(a[1]); b[1] = on(df.b || {})(b[1]); a[1].id += 's'; b[1].id += 'd';
    const m = new HR.Match({ us: a, them: b, coach: HR.Coach, qlen: 240, rnd: rng(99), onEvent() {} }), p = m.teams[0].p.find(x => String(x.pl.id).endsWith('s')), d = m.teams[1].p.find(x => String(x.pl.id).endsWith('d'));
    m.all.forEach((x, i) => { x.x = -HR.Match.HX * m.teams[0].s * 0.9; x.z = i * 0.7 - 3; x.vx = x.vz = 0; }); const s = m.teams[0].s; p.x = s * (HR.Match.HX - 6.2); p.z = 5; d.x = p.x + s * 0.55; d.z = p.z - 0.5; m.quarter = o.late ? 4 : 2; m.clock = o.late ? 20 : 100; m.score = o.late ? [70, 72] : [40, 40];
    p.act = { type: 'shot', kind: 'jumper', t: 0.3, catchUp: true, clo: o.clo || 0 }; const r = m._shotEV(p, 0, 'jumper'); assert(r.c > 0.1, 'contested ' + r.c); return r.p;
  };
  const K = [...Array(20).keys()], avg = (sh, df, o) => mean(K.map(k => shot(k, sh, df, o))), kill = { b: { closeout: 4 } }, art = { b: { artist: 4 } }, no = {}, gene = { b: { gene: 1 } };
  const o1 = { clo: 1 }, o0 = { clo: 0 }, pl = avg(no, no, o1), a = avg(kill, no, o1) - pl, b = avg(no, art, o1) - pl, both = avg(kill, art, o1) - pl;
  assert(a > 0.015 && a < 0.2, 'Closeout Killer ' + a); assert(b < -0.004, 'Closeout Artist ' + b); assert(both < a && both > b, 'one answers the other');
  assert.equal(avg(kill, no, o0), avg(no, no, o0), 'a man already on him is no closeout'); assert.equal(avg(no, art, o0), avg(no, no, o0));
  const L1 = { clo: 0, late: 1 }, calm = { t: { composure: 95 } }, shaky = { t: { composure: 30 } }, gl = avg(gene, no, L1) - avg(no, no, L1), ge = avg(gene, no, o0) - avg(no, no, o0), cl = avg(calm, no, L1) - avg(shaky, no, L1), cg = avg({ b: gene.b, t: calm.t }, no, L1) - avg({ b: gene.b, t: shaky.t }, no, L1);
  assert(gl > 0.03 && gl < 0.12, 'the gene late ' + gl); assert.equal(ge, 0, 'and only late'); assert(cl > 0.04, 'composure late ' + cl); assert(Math.abs(cg - cl) < 0.012, 'composure is worth the same with the gene ' + cg + ' ' + cl); assert.equal(avg(calm, no, o0), avg(shaky, no, o0), 'composure is for pressure');
  const f = x => (x * 100).toFixed(1); console.log(`ok shots (seed ${SEED}, ${AHEAD} summers): over a closeout the Killer +${f(a)}, the Artist ${f(b)}, both ${f(both)} | late: gene +${f(gl)}, composure 95 against 30 +${f(cl)}, with the gene +${f(cg)}`);
}

if (PART === 'games') {
  const F = L.league.teams.map(five), r = { pts: 0, tpa: 0, tpm: 0, fga: 0, fgm: 0 }, X = { logo: [], heave: [] };
  for (let n = 0; n < N; n++) {
    let m = null; m = new HR.Match({ us: F[n % 30], them: F[(n * 7 + 11) % 30 === n % 30 ? (n + 1) % 30 : (n * 7 + 11) % 30], coach: HR.Coach, qlen: 240, rnd: rng(n * 7919 + 13), onEvent(t, o) { if (t === 'release' && X[o.src]) { const by = m.ball.shot && m.ball.shot.by; X[o.src].push([o.d, o.make ? 1 : 0, m.clock]); if (o.src === 'logo' && by) assert(by.pl.attrs.three > 85, 'a logo three by a Three of ' + by.pl.attrs.three); if (o.src === 'heave') assert(m.clock < 1.5, 'heave with ' + m.clock); } } });
    for (let i = 0; i < 400000 && !m.done; i++) m.tick(1 / 30); assert(m.done); r.pts += m.score[0] + m.score[1]; m.all.forEach(p => { for (const k of ['tpa', 'tpm', 'fga', 'fgm']) r[k] += p.line[k]; });
  }
  const pts = r.pts / 2 / N, tp = r.tpm / r.tpa, fg = r.fgm / r.fga; assert(pts > 38 && pts < 52, 'points ' + pts); assert(tp > 0.31 && tp < 0.5, 'threes ' + tp); assert(fg > 0.43 && fg < 0.55, 'shooting ' + fg); assert(X.logo.length < N * 2, 'too many logo threes ' + X.logo.length);
  const s = a => a.length + ' (' + a.reduce((q, x) => q + x[1], 0) + ' in' + (a.length ? ', from ' + mean(a.map(x => x[0])).toFixed(1) + ' m' : '') + ')';
  console.log(`ok games (seed ${SEED}, ${AHEAD} summers, ${N} games of 16 minutes): ${pts.toFixed(1)} points a team, ${(fg * 100).toFixed(1)}% shooting, ${(tp * 100).toFixed(1)}% from three, logo threes ${s(X.logo)}, at the buzzer ${s(X.heave)}`);
}

if (PART === 'career') {
  for (let y = 0; y < AHEAD; y++) { season(); const T = L.league.teams, g = T.reduce((q, t) => q + t.w + t.l, 0); assert(g > 0); ppg.push(mean(T.map(t => t.w / (t.w + t.l)).map(x => Math.abs(x - 0.5)))); S.cmOffseason(L); }
  let st = S.newCareer({ name: 'Gene Test', number: 3, position: 'SG', look: { skin: 1, hair: 'buzz', heightIn: 78, weightLb: 205, wingspanIn: 84 }, seed: SEED, noSave: true }), won = 0, games = 0; S.setRules(st, { games: 82, qlen: 12, play: 'full' });
  // a game you play hands in your shots under pressure; here the third game-winner comes in game 30
  for (let k = 0; k < 400 && st.phase === 'regular' && !S.seasonReady(st); k++) { st.player.energy = 90; const gs = S.startGame(st); if (!gs) break; games++; if (games % 10 === 0 && games <= 30) gs.press = { gwMiss: 0, gwMake: 1, cMake: 1, cMiss: 1, easyMiss: 0 }; gs.simToEnd(); if (st.player.gene && !won) won = games; }
  const c = st.player.clu; assert.equal(games, 82); assert.deepEqual(cp(c), { gw: 3, mk: 6, ms: 3 }); assert.equal(won, 30, 'the gene after game ' + won); assert(cp(st).player.gene && B.of({ id: 'me', isMe: true, attrs: st.player.attrs, gene: st.player.gene }).gene);
  console.log(`ok career (seed ${SEED}): ${AHEAD} seasons, teams ${ppg.length ? (mean(ppg) * 100).toFixed(1) : "?"} points of win% from even; the gene after your third game-winner (game ${won})`);
}
