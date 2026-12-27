// v107 the traits in live games: node tests/tools-live.js [summers ahead] [games] [even|ath|iq|build] [first game]. Two teams of the same five men (generated, years into
// a league), one side with a trait at 90 and the other at 35, computer against computer; plus the ordinary game, for the overall level.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'); global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; global.window = global; global.HR = {};
for (const f of ['tools', 'impact', 'sim', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match']) require(path.join(root, f + '.js'));
const S = HR.Sim, AHEAD = process.argv[2] != null ? +process.argv[2] : 4, N = +process.argv[3] || 60, FROM = +process.argv[5] || 0, cp = o => JSON.parse(JSON.stringify(o));
const L = S.cmNew({ seed: 17, noSave: true }); for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const fives = L.league.teams.map(t => S.teamRotation(L, t.id).map(r => t.roster.find(p => p.id === r.starter.id)));
function run(k, hi, lo) {
  const s = [0, 1].map(() => ({ pts: 0, tov: 0, fgm: 0, fga: 0, spd: 0, ast: 0, read: 0, cut: 0 }));
  for (let n = FROM; n < FROM + N; n++) {
    const f = fives[n % 30], flip = n & 1, mk = (v, x) => cp(f).map(p => Object.assign(p, { id: p.id + x }, k ? { [k]: v } : {})), A = mk(hi, 'a'), B = mk(lo, 'b'); let seed = n * 7919 + 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const m = new HR.Match({ us: flip ? B : A, them: flip ? A : B, coach: HR.Coach, qlen: 240, rnd, onEvent(t, o) { if (t === 'read') { const q = s[flip ? 1 - o.team : o.team]; q.read += 1 / N; if (o.why === 'cut') q.cut += 1 / N; } } }); for (let i = 0; i < 400000 && !m.done; i++) m.tick(1 / 30); assert(m.done);
    [0, 1].forEach(t => { const q = s[flip ? 1 - t : t]; q.pts += m.score[t] / N; m.teams[t].p.forEach(p => { q.tov += p.line.tov / N; q.ast += p.line.ast / N; q.fgm += p.line.fgm; q.fga += p.line.fga; q.spd += p.spd / 5 / N; }); });
  }
  return s;
}
const show = (n, s) => console.log(n + ': ' + s.map(q => `${q.pts.toFixed(1)} pts, ${(q.fgm / q.fga * 100).toFixed(1)}% shooting, ${q.tov.toFixed(1)} turnovers, ${q.ast.toFixed(1)} assists, ${q.read.toFixed(1)} early reads (${q.cut.toFixed(1)} to cutters), speed ${q.spd.toFixed(0)}`).join('  |  '));
const which = process.argv[4], out = {}; (which ? [which] : ['even', 'ath', 'iq']).forEach(k => { const s = k === 'even' ? run(null) : run(k, 90, 35); show(k === 'even' ? 'even teams' : k + ' 90 against ' + k + ' 35', s); if (k !== 'even') assert(s[0].pts > s[1].pts - 2 && s[0].pts < s[1].pts + 7, k + ': a small edge (v108: growing up is where the traits matter)'); if (k === 'ath') assert(s[0].spd > s[1].spd + 2); if (k === 'iq') { assert(s[0].read > s[1].read * 2.5 && s[0].read > 2.5, 'a smart team hits the open man early, the other one rarely'); assert(s[0].ast > s[1].ast + 1 && s[0].tov < s[1].tov - 0.5); } if (k === 'even') assert(s[0].read + s[1].read > 1 && s[0].read + s[1].read < 16, 'and between ordinary teams it happens now and then'); });
