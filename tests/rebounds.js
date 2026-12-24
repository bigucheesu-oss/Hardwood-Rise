// Who gets the rebounds: node tests/rebounds.js [seed] [years]. A full league season after `years` summers of generated
// players. Guards run down the long misses, bigs still own the glass, and every box score adds up.
'use strict';
const path = require('path'), assert = require('node:assert/strict');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem() {}, removeItem() {} };
const S = require(path.join(__dirname, '..', 'sim.js')), SEED = +process.argv[2] || 5, YEARS = process.argv[3] == null ? 6 : +process.argv[3];
const st = S.cmNew({ seed: SEED, noSave: true }), run = stop => { for (let g = 0; g < 400 && !stop(); g++) S.cmNight(st, { noSave: true, autoEnd: true }); };
for (let y = 0; y < YEARS; y++) { run(() => st.phase === 'offseason'); S.cmOffseason(st); }
run(() => st.phase !== 'regular');

const all = S.cmList(st, 'team').map(({ p, t }) => ({ p, t, a: S.seasonAvg(st, p) })).filter(x => x.a && x.a.g);
const mean = a => a.reduce((s, x) => s + x.a.reb, 0) / a.length, between = (v, lo, hi, what) => assert(v >= lo && v <= hi, `${what}: ${v.toFixed(1)}, wanted ${lo} to ${hi}`);
const starters = all.filter(x => x.a.g >= 40 && x.a.min >= 30), at = pos => starters.filter(x => x.p.pos === pos), out = {};
[['PG', 2.8, 4.8], ['SG', 3.3, 5.5], ['SF', 4.3, 7], ['PF', 7, 10.5], ['C', 9, 13]].forEach(([pos, lo, hi]) => { out[pos] = mean(at(pos)); between(out[pos], lo, hi, pos + ' starters'); });
const stars = starters.filter(x => /G/.test(x.p.pos) && x.p.ovr >= 90);
if (stars.length) { between(mean(stars), 3.7, 7, '90+ guards'); stars.forEach(x => assert(x.a.reb >= 2.8, `${x.p.name} (${x.p.pos} ${x.p.ovr}) has ${x.a.reb} a game`)); }
starters.forEach(x => assert(x.a.reb >= 1.5, `${x.p.name} (${x.p.pos}) has ${x.a.reb} in ${x.a.min} minutes`));
between(Math.max(...all.filter(x => x.a.g >= 40).map(x => x.a.reb)), 11, 18, 'league leader');
const team = {}; all.forEach(x => { team[x.t.id] = (team[x.t.id] || 0) + x.a.reb * x.a.g / 82; });
between(Object.values(team).reduce((a, b) => a + b) / Object.keys(team).length, 37, 46, 'team total');
console.log(`seed ${SEED}, ${YEARS} summers:`, Object.keys(out).map(k => k + ' ' + out[k].toFixed(1)).join(', '), '| 90+ guards', stars.length ? mean(stars).toFixed(1) : '-'); console.log('ALL GOOD');
