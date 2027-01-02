// v172 the career's LEAGUE > PLAYERS page in the real game: node tests/player-filters.js [seasons ahead] [shots folder]. Every pro and
// your own player is on it; each rating can be a filter and shows exactly the players the sim has in that range; filters add
// up, work with a position, a name and free agents, can be changed and removed. Needs Playwright (NODE_PATH=$(npm root -g)).
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('node:assert/strict'), root = path.join(__dirname, '..'), { chromium } = require('playwright');
const AHEAD = +process.argv[2] || 0, OUT = process.argv[3], TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2' };
(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }); await new Promise(k => srv.listen(0, k));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' }), bad = [];
  p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) bad.push(m.text()); });
  await p.goto('http://localhost:' + srv.address().port + '/#quick'); await p.waitForFunction(() => window.HR && HR.UI && HR.UI.state && document.querySelector('#hub-body'));
  await p.evaluate(() => HR.Scene.sleep(true)); await p.waitForTimeout(900); await p.evaluate(() => { const b = [...document.querySelectorAll('.modal .btn')].find(x => /LET'S GO/.test(x.textContent)); if (b) b.click(); });
  const sim = n => p.evaluate(n => { const S = HR.Sim, st = HR.UI.state, play = k => { while (k-- > 0 && st.phase !== 'offseason') { if (S.seasonReady(st)) { S.endRegularSeason(st); continue; } st.player.energy = 100; const g = S.startGame(st); if (g) g.simToEnd(); } };
    for (let y = 0; y < n; y++) { play(500); S.foOpen(st); for (let g = 0; g < 12 && st.fo.off.stage !== 'done'; g++) { const v = S.foView(st); if (v.stage === 'resign') S.foAct(st, 'sign', v.offers[0].tid); else if (v.mine.fa && !v.mine.signed && v.offers.length && v.day > 2) S.foAct(st, 'sign', v.offers[0].tid); else S.foAct(st, 'wait'); } S.startNextSeason(st); }
    if (!n) play(24); }, n);
  // the page keeps about 600 MB a simmed season (v171 too), so the career is saved and opened in a new tab's worth of memory
  for (let y = 0; y < AHEAD; y++) { await sim(1); if (y % 3 === 2) { await p.evaluate(async () => { HR.Sim.save(HR.UI.state); await HR.Saves.flush(); }); await p.goto('about:blank'); await p.goto('http://localhost:' + srv.address().port + '/#quick'); await p.waitForFunction(() => window.HR && HR.UI && HR.UI.state && document.querySelector('#hub-body')); await p.evaluate(() => HR.Scene.sleep(true)); } }
  const season = await p.evaluate(() => HR.UI.state.season);
  await sim(0);
  const rows = async () => { while (await p.$('#cm-plist [data-act=cmMore]')) await p.evaluate(() => document.querySelector('[data-act=cmMore]').click()); return p.evaluate(() => [...document.querySelectorAll('#cm-plist .prow')].map(r => ({ name: r.querySelector('.pr-name b').textContent, me: r.classList.contains('me'), rank: +(r.querySelector('.pr-rank') || {}).textContent, v: +r.querySelector('.ovrb b').textContent, sub: r.querySelector('.pr-sub').textContent, also: (r.querySelector('.pr-also') || {}).textContent || '' }))); };
  const shot = async n => { if (OUT) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, n + '.png') }); } };
  const fits = async n => { for (const w of [320, 390]) { await p.setViewportSize({ width: w, height: w === 320 ? 568 : 844 }); const o = await p.evaluate(() => { const R = document.querySelector('.modal') || document.querySelector('#hub-body'); return { x: R.scrollWidth - R.clientWidth, wide: [...R.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.className).slice(0, 3), cut: [...R.querySelectorAll('.btn, .cf-chip button')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) }; }); assert(o.x <= 0 && !o.wide.length && !o.cut.length, n + ' ' + w + ' ' + JSON.stringify(o)); } };
  const setSort = k => p.evaluate(k => { const s = document.querySelector('#cm-sort'); s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); }, k);
  const gone = () => p.waitForFunction(() => !document.querySelector('.modal-bg'));
  // the box: pick, slide, and the button says how many
  const fill = async (k, lo, hi) => { await p.waitForSelector('.modal.cf'); if (k) await p.selectOption('#cf-k', k); await p.evaluate(([lo, hi]) => [['hi', hi], ['lo', lo]].forEach(([i, v]) => { const e = document.querySelector('#cf-' + i); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }), [lo, hi]); return +/\d+/.exec(await p.textContent('.modal.cf [data-mi="1"]'))[0]; };
  const ok = async () => { await p.evaluate(() => document.querySelector('.modal.cf [data-mi="1"]').click()); await gone(); };
  const add = async (k, lo, hi = 99) => { await p.evaluate(() => [...document.querySelectorAll('[data-act=cmFilAdd]')].pop().click()); const n = await fill(k, lo, hi); await ok(); return n; };
  const clear = async () => { while (await p.$('[data-act=cmFilDel]')) await p.evaluate(() => document.querySelector('[data-act=cmFilDel]').click()); };

  assert(!(await p.evaluate(() => HR.UI.openSub('league:players') === false))); await p.waitForSelector('#cm-q');
  const pros = await p.evaluate(() => HR.UI.state.league.teams.reduce((n, t) => n + t.roster.length, 0));
  const all = await rows(); assert.equal(all.length, pros + 1, 'everybody and you'); assert.equal(all.filter(r => r.me).length, 1); all.forEach((r, i) => { assert.equal(r.rank, i + 1); if (i) assert(r.v <= all[i - 1].v); });
  assert(!(await p.$('.snav [data-arg=draft]')), 'no prospects page in a career'); await fits('open'); await p.evaluate(() => HR.UI.openSub('league:players')); await shot('players');

  // every rating: the filter keeps exactly the players whose number (as the sorted list shows it) is in the range
  const keys = (await p.evaluate(() => [...document.querySelectorAll('#cm-sort option')].map(o => o.value))).filter(k => k !== 'mvp');
  for (const k of keys) { await setSort(k); const L = await rows(), vs = L.map(r => r.v), lo = vs[Math.floor(vs.length * 0.2)], hi = vs[Math.floor(vs.length * 0.05)];
    for (const [a, b] of [[lo, 99], [lo, hi], [25, lo]]) { const want = L.filter(r => r.v >= a && r.v <= b), n = await add(k, a, b), R = await rows(); assert.equal(n, want.length, k + ' counted'); assert.deepEqual(R.map(r => [r.name, r.rank, r.v]), want.map(r => [r.name, r.rank, r.v]), k + ' ' + a + '-' + b); await clear(); }
    assert.equal((await rows()).length, L.length, k + ' off again'); }
  // overall and a rating together, then a position, then a name
  await setSort('ovr'); const A = await p.evaluate(() => HR.Sim.cmList(HR.UI.state, 'team').map(x => ({ name: x.p.name, pos: x.p.pos, o: Math.round(x.p.ovr), t: Math.round(x.p.attrs.three), d: Math.round(x.p.attrs.perD) })));
  const same = (R, W, m) => assert.deepEqual(R.filter(r => !r.me).map(r => r.name).sort(), W.map(x => x.name).sort(), m);
  await add('ovr', 70); await add('three', 75); same(await rows(), A.filter(x => x.o >= 70 && x.t >= 75), 'two filters'); assert((await rows()).every(r => /3PT \d+/.test(r.also)));
  await add('perD', 65); let R = await rows(); const W = A.filter(x => x.o >= 70 && x.t >= 75 && x.d >= 65); same(R, W, 'three filters'); assert(W.length > 0); await fits('three filters'); await shot('three-filters');
  await p.click('.cm-pos [data-arg=SG]'); same(await rows(), W.filter(x => x.pos === 'SG'), 'and a position'); await p.click('.cm-pos [data-arg=ALL]');
  await p.click('#cm-q'); await p.type('#cm-q', W[0].name); assert((await rows()).some(r => r.name === W[0].name)); assert.equal(await p.evaluate(() => document.activeElement.id), 'cm-q', 'the keyboard stays'); await p.click('.cm-qx');
  // change one, one pushes the other, cancel leaves it alone, clear
  await p.evaluate(() => document.querySelector('.cf-chip [data-act=cmFilAdd]').click()); await p.waitForSelector('.modal.cf'); assert.equal(await p.inputValue('#cf-k'), 'ovr'); assert.equal(await p.inputValue('#cf-lo'), '70');
  await p.evaluate(() => { const e = document.querySelector('#cf-hi'); e.value = 60; e.dispatchEvent(new Event('input', { bubbles: true })); }); assert.equal(await p.inputValue('#cf-lo'), '60'); await p.click('[data-arg="lo:1"]'); assert.equal(await p.textContent('#cf-hi-v'), '61'); await fits('box'); await shot('box');
  await p.evaluate(() => document.querySelector('.modal.cf [data-mi="0"]').click()); await gone(); same(await rows(), W, 'cancel');
  await p.evaluate(() => document.querySelector('.cf-chip [data-act=cmFilAdd]').click()); await fill(null, 99, 99); await ok(); R = await rows(); if (!R.length) assert(/No player fits all of these filters/.test(await p.textContent('#cm-plist')));
  await p.click('[data-act=cmFilClr]'); assert.equal((await rows()).length, pros + 1);
  // free agents
  assert(await p.evaluate(() => !!document.querySelector('.snav') === (HR.UI.state.fo.pool || []).length > 0), 'free agents only when there are some');
  await p.evaluate(() => { const st = HR.UI.state, T = st.league.teams; st.fo.pool = (st.fo.pool || []).concat([0, 5, 9].map(i => { const t = T[i], x = JSON.parse(JSON.stringify(t.roster[t.roster.length - 1 - i % 3])); x.id = 'tfa' + i; return x; })); HR.UI.openSub('league:players'); });
  const fa = await p.evaluate(() => HR.UI.state.fo.pool.length); await p.click('.snav [data-arg=fa]'); assert.equal((await rows()).length, fa); await add('ovr', 60); assert.equal((await rows()).length, await p.evaluate(() => (HR.UI.state.fo.pool || []).filter(x => Math.round(x.ovr) >= 60).length)); await fits('free agents'); await clear(); await p.click('.snav [data-arg=all]');
  // your own row opens your card
  await p.evaluate(() => document.querySelector('#cm-plist .prow').click()); await p.waitForSelector('.pcm');
  await b.close(); srv.close(); assert.deepEqual([...new Set(bad)], []); console.log(`ok: ${pros + 1} players, ${fa} free agents, ${keys.length} ratings, season ${season}`);
})().catch(e => { console.error(String(e.stack || e).slice(0, 1500)); process.exit(1); });
