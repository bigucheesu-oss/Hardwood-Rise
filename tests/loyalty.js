// Run with node tests/loyalty.js. Loyalty in every player: its rules, then generated leagues years later, an old save, and your own.
// Takes about a minute (three leagues at once, one per process).
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const db = new Map();
global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require('../sim.js'), L = require('../loyalty.js'), FO = S.FO;
const every = st => st.league.teams.flatMap(t => t.roster.map(p => ({ p, t })));

if (process.argv[2] === 'league') {   // one generated league, years down the road
  const seed = +process.argv[3], years = 7, st = S.cmNew({ seed }), n0 = every(st).length;
  const out = { stay: { hi: [0, 0], mid: [0, 0], lo: [0, 0] }, req: 0, moved: 0, unsigned: [], disc: [], perWindow: 0 };
  const F = st.fo, un = Array.prototype.unshift; let ev = [];
  F.log.unshift = function (e) { ev.push(e); return un.call(this, e); };
  for (let y = 0; y < years; y++) {
    const s = st.season, own = {}; ev = [];
    for (let g = 0; g < 400 && st.phase !== 'offseason'; g++) S.cmNight(st, { autoEnd: true, noSave: true });
    every(st).forEach(({ p, t }) => { own[p.id] = { tid: t.id, loy: L.of(p), ovr: p.ovr, end: p.ct.end, age: p.age }; });
    S.cmOffseason(st);
    const now = {}; every(st).forEach(({ p, t }) => { now[p.id] = { p, tid: t.id }; });
    for (const id in own) {   // (he may retire the summer he turns 35)
      const o = own[id]; if (o.end !== s) continue;
      if (!now[id]) { if (o.ovr >= 80 && o.age < 34) out.unsigned.push(id + ' ' + o.ovr); continue; }
      if (o.ovr >= 74) { const b = out.stay[o.loy >= 68 ? 'hi' : o.loy < 46 ? 'lo' : 'mid']; b[1]++; if (now[id].tid === o.tid) b[0]++; }
    }
    const reqs = ev.filter(e => e.k === 'req'), inSeason = {};
    reqs.forEach(e => { out.req++; if (now[e.pid] && now[e.pid].tid !== e.t[0]) out.moved++; const k = e.t[0] + e.ph; inSeason[k] = (inSeason[k] || 0) + 1; });
    Object.values(inSeason).forEach(v => { out.perWindow = Math.max(out.perWindow, v); });
    every(st).forEach(({ p }) => { if (p.ct.disc && p.ct.signed === s) out.disc.push(p.ct.disc); });
  }
  const all = every(st).map(x => x.p), v = all.map(L.of);
  assert(all.every(p => L.of(p) >= 25 && L.of(p) <= 99), 'everybody has a loyalty from 25 to 99');
  assert.equal(all.filter(p => p.yrs <= 6).length > n0 / 3, true);   // the league has turned over
  out.mean = v.reduce((a, b) => a + b, 0) / v.length; out.hi = v.filter(x => x >= 68).length / v.length; out.lo = v.filter(x => x < 46).length / v.length;
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(st.league))), JSON.stringify(st.league));
  console.log(JSON.stringify(out)); process.exit(0);
}

// ---- rules
{
  const st = S.cmNew({ seed: 4 }), all = every(st);
  assert(all.every(({ p }) => L.of(p) >= 25 && L.of(p) <= 99));
  assert(new Set(all.map(({ p }) => L.of(p))).size > 25);
  const { p } = all[40], was = p.loy;
  p.loy = 95; const hi = L.tests(p, {}), hs = L.stay(p, {}), hg = L.stay(p, { rel: 0 });
  p.loy = 30; const lo = L.tests(p, {}), ls = L.stay(p, {});
  assert(hi < lo && hs > 0 && ls < 0 && Number.isFinite(hg)); if (was === undefined) delete p.loy; else p.loy = was;
  const again = S.cmNew({ seed: 4 });   // the same league is the same people
  assert.deepEqual(every(again).map(x => L.of(x.p)), all.map(x => L.of(x.p)));
  // a save from before loyalty: no field anywhere, and the same people come out of it every time
  const strip = s => { const c = JSON.parse(JSON.stringify(s)); every(c).forEach(({ p }) => { delete p.loy; delete p.loyN; delete p.exT; }); return c; };
  const a = strip(st), b = strip(st);
  assert.deepEqual(every(a).map(x => L.of(x.p)), every(b).map(x => L.of(x.p)));
  for (let g = 0; g < 400 && a.phase !== 'offseason'; g++) S.cmNight(a, { autoEnd: true, noSave: true });
  S.cmOffseason(a); assert.equal(a.season, 2); assert(every(a).every(({ p }) => L.of(p) >= 25 && L.of(p) <= 99));
  // the Commissioner can set it
  const t0 = a.league.teams[3], q = t0.roster[2]; S.cmEdit(a, q.id, { loyalty: 88 });
  assert.equal(L.of(q), 88);
}

// ---- your own career, on a save from before loyalty
{
  let st = S.newCareer({ seed: 11, name: 'Test Player', position: 'SG' });
  delete st.player.loy; delete st.player.loyLog; every(st).forEach(({ p }) => { delete p.loy; delete p.loyN; });
  st = JSON.parse(JSON.stringify(st));
  const start = S.loyaltyView(st, 'me'); assert(start && start.v >= 25 && start.v <= 99);
  for (let y = 0; y < 2; y++) {
    for (let k = 0; k < 400 && st.phase !== 'offseason'; k++) {
      if (S.seasonReady(st)) { S.endRegularSeason(st); continue; }
      st.player.energy = 100; const g = S.startGame(st); if (g) g.simToEnd();
    }
    assert.equal(st.phase, 'offseason'); S.foOpen(st);
    for (let g = 0; g < 14 && st.fo.off.stage !== 'done'; g++) {
      const v = S.foView(st);
      if (v.stage === 'resign') S.foAct(st, 'sign', v.offers[0].tid); else if (v.mine.fa && !v.mine.signed && v.offers.length && v.day > 2) S.foAct(st, 'sign', v.offers[0].tid); else S.foAct(st, 'wait');
    }
    S.startNextSeason(st);
  }
  const v = S.loyaltyView(st, 'me'); assert(st.player.loyLog.length && v.v !== undefined);
  const before = S.loyaltyView(st, 'me').v, r = S.requestTrade ? S.requestTrade(st) : null;
  if (r && r.ok) assert(S.loyaltyView(st, 'me').v < before, 'asking out costs you loyalty');
  every(st).forEach(({ p }) => { if (!p.isMe) assert(S.loyaltyView(st, p.id)); });
}

// ---- three leagues, seven seasons each
const run = seed => new Promise((ok, no) => {
  const c = spawn(process.execPath, [__filename, 'league', seed]); let o = '', e = '';
  c.stdout.on('data', d => { o += d; }); c.stderr.on('data', d => { e += d; }); c.on('close', x => x ? no(new Error('league ' + seed + ': ' + e)) : ok(JSON.parse(o)));
});
Promise.all([3, 8, 21].map(run)).then(rs => {
  const sum = k => rs.reduce((a, r) => [a[0] + r.stay[k][0], a[1] + r.stay[k][1]], [0, 0]), pct = k => { const x = sum(k); return x[0] / x[1]; };
  console.log('stay: loyal ' + pct('hi').toFixed(3) + ', middle ' + pct('mid').toFixed(3) + ', mercenary ' + pct('lo').toFixed(3) + ' of', sum('hi')[1], sum('mid')[1], sum('lo')[1]);
  assert(pct('hi') > pct('lo') + 0.06, 'loyal players stay more than mercenaries');
  assert(pct('lo') > 0.5, 'and most still re-sign');
  for (const r of rs) {
    console.log('requests ' + r.req + ' (moved ' + r.moved + '), discounts ' + r.disc.length + ', loyalty mean ' + r.mean.toFixed(1) + ', loyal ' + r.hi.toFixed(2) + ', mercenary ' + r.lo.toFixed(2));
    assert.deepEqual(r.unsigned, [], 'nobody this good goes unsigned');
    assert(r.req >= 4 && r.req <= 45 && r.moved > 0 && r.perWindow <= 2);
    assert(r.disc.length > 5 && r.disc.every(d => d > 0 && d <= 25));
    assert(r.mean > 45 && r.mean < 62 && r.hi > 0.08 && r.lo > 0.12);
  }
  console.log('PASS loyalty');
}).catch(e => { console.error(e); process.exit(1); });
