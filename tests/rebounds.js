// Rebounds follow the Rebound rating: node tests/rebounds.js [seed] [years]. A full league season after `years` summers of
// generated players. A higher rating means more rebounds a minute, whatever the position, for the league and for you.
'use strict';
const path = require('path'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem() {}, removeItem() {} };
const S = require(path.join(__dirname, '..', 'sim.js')), SEED = +process.argv[2] || 5, YEARS = process.argv[3] == null ? 6 : +process.argv[3];
const st = S.cmNew({ seed: SEED, noSave: true }), run = stop => { for (let g = 0; g < 400 && !stop(); g++) S.cmNight(st, { noSave: true, autoEnd: true }); };
for (let y = 0; y < YEARS; y++) { run(() => st.phase === 'offseason'); S.cmOffseason(st); }
run(() => st.phase !== 'regular');

const all = S.cmList(st, 'team').map(({ p, t }) => ({ p, t, a: S.seasonAvg(st, p) })).filter(x => x.a && x.a.g);
const mean = a => a.reduce((s, v) => s + v, 0) / a.length, between = (v, lo, hi, what) => assert(v >= lo && v <= hi, `${what}: ${v.toFixed(1)}, wanted ${lo} to ${hi}`);
const regs = all.filter(x => x.a.g >= 40 && x.a.min >= 20), per = x => x.a.reb / x.a.min * 36;

// each step up in rating pulls down more
const steps = [[0, 45], [45, 55], [55, 65], [65, 75], [75, 85], [85, 100]].map(([lo, hi]) => regs.filter(x => x.p.attrs.reb >= lo && x.p.attrs.reb < hi).map(per)).filter(a => a.length >= 4).map(mean);
steps.forEach((v, i) => assert(!i || v > steps[i - 1] * 1.12, 'a higher rating did not rebound more: ' + steps.map(n => n.toFixed(1))));
// nothing but rating and minutes: everybody gets his share of his team's boards, whatever his position or OVR
// (v140: a star whose job next to another star is the glass gets up to a quarter more, and that comes out of the others' share)
// (only teams that kept the same players all year, so the share is the one he really had)
const Coach = require('../coach.js'), onGlass = x => { const j = Coach.planFor(x.t, x.t.roster).jobs[x.p.id]; return !!j && (j.job === 'glass' || j.job === 'rim'); };
const pull = x => S.rebPer36(x.p) * x.a.min * x.a.g; let worst = 0, n = 0;
new Set(all.map(x => x.t.id)).forEach(id => {
  const T = all.filter(x => x.t.id === id), tp = T.reduce((s, x) => s + pull(x), 0), tr = T.reduce((s, x) => s + x.a.reb * x.a.g, 0);
  if (Math.abs(T.reduce((s, x) => s + x.a.min * x.a.g, 0) / 82 / 240 - 1) > 0.03) return;
  T.filter(x => x.a.g >= 60 && x.a.min >= 20).forEach(x => { const want = pull(x) / tp * tr / x.a.g, off = Math.abs(x.a.reb - want); n++; worst = Math.max(worst, off); assert(off < Math.max(1, want * 0.15) + (x.a.reb > want ? onGlass(x) ? want * 0.12 : 0 : !onGlass(x) && T.some(onGlass) ? want * 0.06 : 0), `${x.p.name} (${x.p.pos} ${x.p.ovr}, rebound ${x.p.attrs.reb}): ${x.a.reb}, his share is ${want.toFixed(1)}`); });
});
assert(n > 60, 'only ' + n + ' players checked');
between(Math.max(...regs.map(x => x.a.reb)), 11, 19, 'league leader');
const team = {}; all.forEach(x => { team[x.t.id] = (team[x.t.id] || 0) + x.a.reb * x.a.g / 82; });
between(mean(Object.values(team)), 37, 46, 'team total');

// your own simmed games (a big man is handed a few more box-out plays to win)
global.window = global; global.HR = { Sim: S };
const mine = (position, reb) => {
  const c = S.newCareer({ name: 'Board Man', number: 3, position, look: { skin: 1, hair: 'buzz', heightIn: position === 'PG' ? 75 : 84, weightLb: 210, wingspanIn: 82 }, seed: SEED, noSave: true });
  for (let i = 0; i < 30; i++) { Object.keys(c.player.attrs).forEach(k => { c.player.attrs[k] = 78; }); c.player.attrs.reb = reb; c.player.energy = 90; S.startGame(c).simToEnd(); }
  return S.seasonAvg(c, { isMe: true }).reb;
};
const me = [45, 65, 85].map(v => mine('PG', v)), big = mine('C', 65); assert(me[0] < me[1] && me[1] < me[2], 'your rating: ' + me); between(big / me[1], 0.75, 1.5, 'you at center against you at point, same rating');
console.log(`seed ${SEED}, ${YEARS} summers: per 36 by rating ${steps.map(v => v.toFixed(1)).join(' < ')}, ${n} players within ${worst.toFixed(1)} of their share | you at 45/65/85: ${me.join(' / ')}`); console.log('ALL GOOD');
