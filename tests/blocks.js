// Blocks follow the Block rating: node tests/blocks.js [seed] [years]. A full league season after `years` summers of
// generated players. A man's blocks are his own rate (Sim.blkPer36: his Block rating, a little for his height) times his
// minutes, whatever his position or his team; a 99 Block is around 3.0 to 3.4 a game; and your own simmed games agree.
'use strict';
const path = require('path'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem() {}, removeItem() {} };
const S = require(path.join(__dirname, '..', 'sim.js')), SEED = +process.argv[2] || 4, YEARS = process.argv[3] == null ? 6 : +process.argv[3];
const st = S.cmNew({ seed: SEED, noSave: true }), run = stop => { for (let g = 0; g < 400 && !stop(); g++) S.cmNight(st, { noSave: true, autoEnd: true }); };
for (let y = 0; y < YEARS; y++) { run(() => st.phase === 'offseason'); S.cmOffseason(st); }
const mean = a => a.reduce((s, v) => s + v, 0) / a.length, between = (v, lo, hi, what) => assert(v >= lo && v <= hi, `${what}: ${(+v).toFixed(2)}, wanted ${lo} to ${hi}`);

// the rule itself: steep in the rating, slight in the height, nothing else
const man = (block, h, pos) => ({ pos: pos || 'C', attrs: { layup: 70, dunk: 70, inside: 70, mid: 70, three: 70, ft: 70, dribble: 70, pass: 70, reb: 70, perD: 70, intD: 70, steal: 70, block }, look: { heightIn: h, weightLb: 230, wingspanIn: h + 4 }, traits: {} });
[40, 50, 60, 70, 80, 90].forEach(b => assert(S.blkPer36(man(b + 9, 82)) > S.blkPer36(man(b, 82)) * 1.2, 'the rating is not steep at ' + b));
[72, 75, 78, 81, 84].forEach(h => assert(S.blkPer36(man(99, h + 3)) > S.blkPer36(man(99, h)), 'height at ' + h));
between(S.blkPer36(man(99, 87)) / S.blkPer36(man(99, 78)), 1.05, 1.2, 'a 7\'3" 99 against a 6\'6" 99');
[78, 81, 84, 87].forEach(h => between(S.blkPer36(man(99, h)), 2.9, 3.5, 'a 99 Block at ' + h + ' inches, 36 minutes'));
assert.equal(S.blkPer36(man(99, 84, 'C')), S.blkPer36(man(99, 84, 'SF')), 'the position counted');

// six starters of different heights, on six teams, are made 99 Block (the Commissioner's editor), then the season is played
const starters = []; st.league.teams.forEach(t => S.teamRotation(st, t.id).forEach(r => { if (r.starter.min >= 32) starters.push({ t, p: t.roster.find(p => p.id === r.starter.id) }); }));
starters.sort((a, b) => b.p.look.heightIn - a.p.look.heightIn || b.p.attrs.block - a.p.attrs.block);
const made = [], used = new Set();
for (let i = 0; i < 6; i++) {
  const want = starters[0].p.look.heightIn - i * 2, x = starters.find(s => !used.has(s.t.id) && s.p.look.heightIn <= want && s.p.attrs.block >= 60);
  if (x) { used.add(x.t.id); S.cmEdit(st, x.p.id, { attrs: { block: 99 } }); made.push(x.p.id); }
}
assert(made.length >= 5, 'only ' + made.length + ' players to make 99');
run(() => st.phase !== 'regular');

const all = S.cmList(st, 'team').map(({ p, t }) => ({ p, t, a: S.seasonAvg(st, p) })).filter(x => x.a && x.a.g);
const regs = all.filter(x => x.a.g >= 60 && x.a.min >= 24), per = x => x.a.blk / x.a.min * 36;
// each step up in rating blocks more
const steps = [[0, 50], [50, 60], [60, 70], [70, 80], [80, 90], [90, 97], [97, 100]].map(([lo, hi]) => regs.filter(x => x.p.attrs.block >= lo && x.p.attrs.block < hi).map(per)).filter(a => a.length >= 4).map(mean);
assert(steps.length >= 6); steps.forEach((v, i) => assert(!i || v > steps[i - 1] * 1.15, 'a higher rating did not block more: ' + steps.map(n => n.toFixed(2))));
// everybody is near his own rate (82 games of luck, and some teams see more twos than others), whatever his position
const Coach = require('../coach.js');
let worst = 0; const byPos = {};
regs.forEach(x => { const want = S.blkPer36(x.p) * x.a.min / 36, off = Math.abs(x.a.blk - want); worst = Math.max(worst, off); (byPos[x.p.pos] = byPos[x.p.pos] || []).push(x.a.blk - want);
  const spare = x.a.blk > want && (S.skill(x.p) >= 82 || Coach.planFor(x.t, x.t.roster).jobs[x.p.id]) ? Math.min(Math.max(0, 3.3 - want), want * 0.45) : 0;   // v139, v140: a star with other stars next to him blocks more, the more so if that is his job there, up to what a 99 does
  assert(off < Math.max(0.5, want * 0.32) + spare, `${x.p.name} (${x.p.pos}, block ${x.p.attrs.block}, ${x.p.look.heightIn} in, ${x.a.min} min): ${x.a.blk}, his rate says ${want.toFixed(2)}`); });
Object.keys(byPos).forEach(k => between(mean(byPos[k]), -0.15, 0.15, 'position ' + k + ' against the rule'));
// the 99s: around 3.0 to 3.4, the taller ones at the top of that
const nn = all.filter(x => made.includes(x.p.id)); assert.equal(nn.length, made.length);
nn.forEach(x => { assert.equal(x.p.attrs.block, 99); assert(x.a.g >= 60 && x.a.min >= 28, x.p.name + ' did not play'); between(per(x), 2.6, 4.05, `${x.p.name} (${x.p.pos}, ${x.p.look.heightIn} in) per 36`); });
between(mean(nn.map(per)), 2.95, 3.5, 'the 99s per 36 minutes'); between(mean(nn.map(x => x.a.blk)), 2.7, 3.5, 'the 99s a game');
// the league: a team's total is what its men block, and guards still block few
const team = {}; all.forEach(x => { team[x.t.id] = (team[x.t.id] || 0) + x.a.blk * x.a.g / 82; });
between(mean(Object.values(team)), 4.3, 5.9, 'team total'); between(Math.max(...Object.keys(team).filter(id => !used.has(id)).map(id => team[id])), 5.2, 9, 'the best shot-blocking team (of those nobody was edited on)');
between(mean(regs.filter(x => /G/.test(x.p.pos)).map(x => x.a.blk)), 0.05, 0.45, 'guards');
between(Math.max(...regs.map(x => x.a.blk)), 2.8, 4.1, 'league leader');

// your own simmed games
global.window = global; global.HR = { Sim: S };
const mine = (position, h, block) => {
  const c = S.newCareer({ name: 'Swat Man', number: 3, position, look: { skin: 1, hair: 'buzz', heightIn: h, weightLb: 230, wingspanIn: h + 4 }, seed: SEED, noSave: true });
  for (let i = 0; i < 82; i++) { Object.keys(c.player.attrs).forEach(k => { c.player.attrs[k] = 80; }); c.player.attrs.block = block; c.player.energy = 90; S.startGame(c).simToEnd(); }
  const a = S.seasonAvg(c, { isMe: true }); return a.blk / a.min * 36;
};
const me = [50, 75, 99].map(v => mine('C', 84, v)), wing = mine('SF', 79, 99);
assert(me[0] < me[1] * 0.6 && me[1] < me[2] * 0.6, 'your rating: ' + me.map(v => v.toFixed(2))); between(me[2], 2.8, 3.9, 'you at 99, a 7\'0" center, per 36'); between(wing, 2.5, 3.7, 'you at 99, a 6\'7" forward, per 36');
console.log(`seed ${SEED}, ${YEARS} summers: per 36 by rating ${steps.map(v => v.toFixed(2)).join(' < ')} | the 99s ${nn.map(x => `${x.p.look.heightIn}in ${x.a.blk.toFixed(1)}`).join(', ')} | ${regs.length} regulars within ${worst.toFixed(2)} of their rate | teams ${mean(Object.values(team)).toFixed(1)} | you at 50/75/99: ${me.map(v => v.toFixed(1)).join(' / ')}, wing ${wing.toFixed(1)}`); console.log('ALL GOOD');
