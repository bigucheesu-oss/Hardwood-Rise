// v168 drafted players stay in the league: node tests/rookies-stay.js [seasons] [seed]. Nobody drafted is gone that summer, a first-round pick gets two
// seasons, the young who are let go play overseas (and can come back) instead of retiring. On generated rosters, years on, commissioner and career.
'use strict';
const assert = require('node:assert/strict'), S = require('../sim.js'), Co = require('../college.js'), St = require('../collegestory.js'), Y = +process.argv[2] || 8, SEED = +process.argv[3] || 5;
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
let picks = 0, away = 0, back = 0, lines = 0;
for (const mode of ['cm', 'career']) {
  const st = mode === 'cm' ? S.cmNew({ seed: SEED, noSave: true }) : S.newCareer({ name: 'T', position: 'SG', seed: SEED + 3, noSave: true }), n = mode === 'cm' ? Y : 2, cls = {};
  const on = () => { const o = {}; st.league.teams.forEach(t => t.roster.forEach(p => { o[p.id] = p; })); return o; };
  const night = () => { if (mode === 'cm') return S.cmNight(st, { noSave: true, autoEnd: true }); if (S.seasonReady(st)) { S.endRegularSeason(st); S.releasePlayoffs(st); return; } st.player.energy = 90; const g = S.startGame(st); if (g) g.simToEnd(); };
  for (let y = 0; y < n; y++) {
    for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) night();
    assert.equal(st.phase, 'offseason'); const ov = (st.col.ov || []).map(p => p.id);
    if (mode === 'cm') S.cmOffseason(st); else S.startNextSeason(st);
    const a = on(), LD = st.fo.lastDraft; cls[LD.s] = LD.picks; back += ov.filter(id => a[id]).length;
    LD.picks.forEach(d => assert(a[d.pid], mode + ' ' + LD.s + ': No. ' + d.pick + ' ' + d.name + ' is gone the summer he was drafted')); picks += LD.picks.length;
    (cls[LD.s - 1] || []).filter(d => d.pick <= 30).forEach(d => assert(a[d.pid], mode + ': first-round pick No. ' + d.pick + ' gone after one season'));
    st.league.teams.forEach(t => { const k = t.roster.length + (mode === 'career' && st.player.teamId === t.id ? 1 : 0); assert(k >= 13 && k <= 15, t.name + ' ' + k); });
    assert((st.col.ov || []).length <= 60); (st.col.ov || []).forEach(p => { assert(p.age <= 26 && !a[p.id]); assert(St.person(st, p.id).abroad); away++; });
    for (const s in cls) cls[s].forEach(d => {   // nobody a few years out of his draft is called retired
      const P = St.person(st, d.pid); if (a[d.pid] || !P || !P.pro) return; assert(P.abroad, d.name + ' did not retire'); const t = St.timeline(st, P).map(x => x.t).join(' '); assert(/Went overseas (after \d+ seasons?|before his first season)/.test(t) && !/Left the pros|1 seasons/.test(t), t); lines++;
    });
  }
}
assert(away); if (Y >= 8) assert(back && lines, "long enough to see some come back");
// a save from before v168: a kid cut the summer he was drafted
{ const st = S.cmNew({ seed: 9, noSave: true }); S.cmNight(st, { noSave: true }); const s = +Object.keys(st.col.dc).sort((a, b) => b - a)[0], e = st.col.dc[s][40], p = st.league.teams.flatMap(t => t.roster).find(q => q.id === e[1]);
  st.league.teams.forEach(t => { t.roster = t.roster.filter(q => q !== p); }); st.col.ar[p.id] = { n: p.name, p: p.pos, c: p.col, w: 3, no: 1, pro: [0, 0, 0, 0, s] }; const P = St.person(st, p.id); assert(P.abroad); assert(/before his first season/.test(St.timeline(st, P).map(x => x.t).join(' '))); }
console.log('ok: ' + picks + ' picks, all in the league the season after their draft; ' + back + ' came back from overseas, ' + lines + ' old pages read right');
