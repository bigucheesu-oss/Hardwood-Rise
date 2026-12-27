// Run with node tests/pants.js [seasons ahead]. Long pants fit the body (v130): on every body of a generated league, in every cut, walking
// any way, the pants never stick out at the hips past both the body above them and the legs below them. Shorts are not touched. No browser needed.
'use strict';
const assert = require('node:assert/strict'), path = require('path');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), AHEAD = process.argv[2] == null ? 2 : +process.argv[2];
const L = S.cmNew({ seed: 21 });
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) { if (S.seasonReady(L)) { S.endRegularSeason(L, true); S.releasePlayoffs(L); continue; } S.cmNight(L, { noSave: true, autoEnd: true }); } S.cmOffseason(L); }
global.window = global; global.HR = global.HR || {}; global.ImageData = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
require(process.env.SPRITES ? path.resolve(process.env.SPRITES) : '../sprites.js');
const SP = global.HR.Sprites, kit = { primary: '#ffc72c', secondary: '#5b2a6e', number: 7 }, bodies = new Map();
L.league.teams.forEach(t => t.roster.forEach(p => bodies.set(p.look.heightIn + '/' + p.look.weightLb, p.look)));
let n = 0, worst = -99, bad = 0;
bodies.forEach(l => {
  const tw = 12 + Math.round(Math.max(0, Math.min(1, (l.weightLb - 160) / 140)) * 4);
  [0, 1, 2].forEach(pbag => {
    const look = Object.assign({}, l, { headband: null, gear: null, tat: 0, casual: { tee: '#00ff00', ls: 1, pants: '#ff00ff', pbag, track: 0 } });
    ['b', 'f'].forEach(v => [-1, 0, 1].forEach(dx => [0.05, 0.3, 0.55, 0.8].forEach(ph => {
      const g = SP.gait(look, kit, { g: 'walk', ph, dx, dy: 1 }, v), px = (x, y) => { const i = (y * g.w + x) * 4, d = g.img.data; return d[i] > 120 && d[i + 1] < 60 && d[i + 2] > 110; };
      let top = -1; const ext = []; for (let y = 0; y < g.h; y++) { let a = -1, b = -1; for (let x = 0; x < g.w; x++) if (px(x, y)) { if (a < 0) a = x; b = x; } if (a >= 0 && top < 0) top = y; if (top >= 0) ext.push(a < 0 ? 0 : b - a + 1); }
      assert(top > 0, 'no pants?'); const hips = Math.max(...ext.slice(0, 4)), room = Math.max(tw + 2, ...ext.slice(5, 9)); worst = Math.max(worst, hips - room); if (hips > room) bad++; n++;   // an open stride is wide lower down: that is the legs
    })));
  });
});
assert.equal(bad, 0, bad + ' of ' + n + ' pictures stick out at the hips (worst: ' + worst + ' px)');
console.log('Pants passed: ' + bodies.size + ' bodies, ' + n + ' pictures, ' + AHEAD + ' summers ahead, nothing sticks out at the hips');
