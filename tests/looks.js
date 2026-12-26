// Run with node tests/looks.js [seasons]. How everybody looks (v115, looks.js): generated leagues seasons later, old saves, the
// college game, and that a haircut never touches the basketball. No browser or live save files required.
'use strict';
const assert = require('node:assert/strict'), path = require('path'), { execFileSync } = require('child_process');
const LOOKS = path.join(__dirname, '..', 'looks.js');
const db = new Map();
global.localStorage = { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
if (process.argv[2] === 'bare') require.cache[LOOKS] = { id: LOOKS, filename: LOOKS, loaded: true, exports: null };   // the same game without looks.js
const S = require('../sim.js');
const season = s => { for (let i = 0; i < 400 && s.phase !== 'offseason'; i++) { if (S.seasonReady(s)) { S.endRegularSeason(s, true); S.releasePlayoffs(s); continue; } S.cmNight(s, { noSave: true, autoEnd: true }); } S.cmOffseason(s); };
const people = s => s.league.teams.flatMap(t => t.roster).concat(s.fo ? (s.fo.pool || []).concat(s.fo.adds || []).filter(Boolean) : []);
const print = s => require('crypto').createHash('md5').update(JSON.stringify([s.rng, people(s).map(p => [p.id, p.name, p.age, p.ovr, p.attrs, p.look.heightIn, p.look.weightLb])])).digest('hex');
if (process.argv[2] === 'bare') { const s = S.cmNew({ seed: 21 }), a = print(s); season(s); console.log(a + ' ' + print(s)); process.exit(0); }

const L = require('../looks.js'), YEARS = +process.argv[2] || 3;
const good = (p, where) => {
  const l = p.look, w = where + ' ' + p.name + ' ' + JSON.stringify(l);
  assert(L.CUTS[l.hair], w); assert(Number.isInteger(l.head) && l.head >= 0 && l.head < 6, w); assert(L.FACES.includes(l.fh), w);
  assert(l.gear == null || (l.gear && l.gear.split(' ').every(q => /^(sl|el|wr|tp|ls|kn|hs|gg)[123][wkps]$/.test(q)) && l.gear.split(' ').length <= 3), w);
  assert(/^#[0-9a-f]{6}$/i.test(l.hairColor) && (l.headband === null || /^#[0-9a-f]{6}$/i.test(l.headband)), w); assert(!JSON.stringify(l).match(/NaN|undefined/), w);
};
const s = S.cmNew({ seed: 21 }), first = print(s);
let changed = 0, stayed = 0, seenOld = 0, seenYoung = 0, tot = 0, kinds = new Set();
for (let y = 0; y < YEARS; y++) {
  const was = new Map(people(s).map(p => [p.id, { p, l: JSON.parse(JSON.stringify(p.look)), d: p.declAt }]));
  season(s); if (!y) { const bare = execFileSync(process.execPath, [__filename, 'bare']).toString().trim(); assert.equal(first + ' ' + print(s), bare, 'the league is the same one with or without looks.js'); }
  people(s).forEach(p => {
    good(p, 'summer ' + y); kinds.add(p.look.hair); const l = p.look, o = was.get(p.id); tot++;
    if (o) {
      const a = o.l; assert.equal(l.head, a.head); assert.equal(l.nose, a.nose); assert.equal(l.skin, a.skin);   // the bones stay his
      ['age', 'grey', 'line', 'tat'].forEach(k => assert((l[k] || 0) >= (a[k] || 0), k + ' never goes back: ' + p.name));
      if (l.hair !== a.hair || l.fh !== a.fh || l.gear !== a.gear || l.headband !== a.headband || l.hairColor !== a.hairColor || l.tat !== a.tat) changed++; else stayed++;
      assert(L.CUTS[l.hair][0] <= L.CUTS[a.hair][0] + 2.7, 'hair grows a bit a year: ' + a.hair + ' to ' + l.hair);
    }
    if (p.declAt && p.age >= p.declAt) { assert(l.age >= 2, p.name + ' is declining and looks ' + (l.age || 0)); if (p.age >= p.declAt + 2) assert.equal(l.age, 4); seenOld++; }
    if (p.age < 30) { assert(!l.age, 'young ' + p.name); seenYoung++; }
  });
}
const rate = changed / (changed + stayed); assert(rate > 0.3 && rate < 0.85, 'a bit of change every summer, not everybody: ' + rate);
assert(kinds.size >= 18, 'variety: ' + kinds.size); assert(seenOld > 20 && seenYoung > 200);
const vets = people(s).filter(p => p.age >= 36), grey = vets.filter(p => p.look.grey).length; assert(vets.length < 5 || grey > vets.length * 0.3, 'old pros go grey: ' + grey + '/' + vets.length);

// a save from before v115: nobody has a face; loading deals them, once, and the same ones every time
const strip = l => { ['head', 'nose', 'fh', 'hbs', 'hbT', 'tat', 'gear', 'age', 'grey', 'line', 'hc0'].forEach(k => delete l[k]); l.hair = { locs: 'braids', fade: 'buzz', curls: 'flat' }[l.hair] || (['buzz', 'afro', 'flat', 'braids', 'mohawk', 'bald', 'long', 'puffs'].includes(l.hair) ? l.hair : 'buzz'); };
let c = S.newCareer({ name: 'Old Save', number: 9, position: 'SG', look: { skin: 3, hair: 'braids', hairColor: '#3b2416', headband: '#ffd23f', heightIn: 77, weightLb: 205, wingspanIn: 81 }, seed: 5 });
c.league.teams.forEach(t => { t.roster.forEach(p => strip(p.look)); if (t.coach) strip(t.coach.look); if (t.gm) strip(t.gm.look); }); strip(c.player.look); c.player.age = 34; c.player.declAt = 33;
const before = JSON.stringify(c.player.look); S.save(c);
const a = S.load(), b = S.load(); assert(a && b); assert.equal(JSON.stringify(a.league.teams.map(t => t.roster.map(p => p.look))), JSON.stringify(b.league.teams.map(t => t.roster.map(p => p.look))));
people(a).forEach(p => good(p, 'old save')); a.league.teams.forEach(t => { assert(L.FACES.includes(t.coach.look.fh)); assert(t.coach.look.age >= 1); });
const me = a.player.look, me0 = JSON.parse(before); ['skin', 'hair', 'hairColor', 'headband', 'heightIn'].forEach(k => assert.equal(me[k], me0[k], 'your ' + k + ' is yours'));
assert.equal(me.age, 3); assert(!me.gear && !me.tat && !me.line);
L.restyle(me, { hair: 'locs', fh: 'long', gear: { sl: 'sl1w', el: 'el2k' }, tat: 9, head: 2 }); assert.equal(me.hair, 'locs'); assert.equal(me.beard, true); assert.equal(me.gear, 'el2k'); assert.equal(me.tat, 4);
L.restyle(me, { hair: 'nope', fh: 'none', gear: { el: '' }, headband: 'none' }); assert.equal(me.hair, 'locs'); assert(!me.gear && me.headband === null && me.beard === false);
// a commissioner's edit holds: only the years show after it
const v = people(s).find(p => p.age > 22 && p.age < 28); S.cmEdit(s, v.id, { hair: 'mullet', fh: 'horseshoe', tat: 4 }); assert.equal(v.look.hair, 'mullet'); for (let i = 0; i < 6; i++) { v.age++; L.year(v, false); } assert.equal(v.look.hair, 'mullet'); assert.equal(v.look.fh, 'horseshoe');
console.log('Looks passed: ' + YEARS + ' summers, ' + kinds.size + ' cuts seen, ' + Math.round(rate * 100) + '% changed something each summer, ' + grey + ' of ' + vets.length + ' at 36+ grey');
