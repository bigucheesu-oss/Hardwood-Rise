// v141 the commissioner's PLAYERS tab in the real game: node tests/find-player.js [summers ahead] [shots folder]. Anybody can be found by
// name from any page of the tab (pros, free agents, own prospects), typing keeps the keyboard, and every rating on offer
// lists the whole league from highest to lowest with the number his card shows. Needs Playwright (NODE_PATH=$(npm root -g)).
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('node:assert/strict'), root = path.join(__dirname, '..'), { chromium } = require('playwright');
const AHEAD = +process.argv[2] || 0, OUT = process.argv[3], TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2' };
(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }); await new Promise(k => srv.listen(0, k));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' }), bad = [];
  p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) bad.push(m.text()); });
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForSelector('[data-act=cmGo]', { state: 'attached' });
  await p.evaluate(() => document.querySelector('[data-act=cmGo]').click()); await p.waitForSelector('.cm-intro'); await p.evaluate(() => [...document.querySelectorAll('.modal .btn')].find(x => /START LEAGUE/.test(x.textContent)).click()); await p.waitForSelector('[data-act=cmSim][data-arg=season]');
  await p.evaluate(() => HR.Scene.sleep(true)); await p.waitForTimeout(400);
  await p.evaluate(n => { const S = HR.Sim, st = HR.UI.state; for (let y = 0; y < n; y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); S.cmOffseason(st); } for (let i = 0; i < 20; i++) S.cmNight(st, { noSave: true }); }, AHEAD);
  // a free agent and a prospect of ours
  await p.evaluate(() => { const S = HR.Sim, st = HR.UI.state; S.cmCreate(st, { dest: 'fa', name: "Zé D'Quill", pos: 'C', age: 25, ovr: 70 }); S.cmCreate(st, { dest: 'draft', name: 'Zed Quillon', pos: 'PG', age: 19, ovr: 60 }); });
  await p.click('#tab-players'); await p.waitForSelector('#cm-q');
  const rows = () => p.evaluate(() => [...document.querySelectorAll('#cm-plist .prow')].map(r => ({ rank: (r.querySelector('.pr-rank') || {}).textContent, name: r.querySelector('.pr-name b').textContent, v: (r.querySelector('.pr-mvp > span b') || r.querySelector('.ovrb b')).textContent, ovr: r.querySelector('.ovrb b').textContent, lab: r.querySelector('.ovrb small').textContent, sub: r.querySelector('.pr-sub').textContent })));
  const fits = async n => { const o = await p.evaluate(() => { const B = document.querySelector('#hub-body'); return { x: B.scrollWidth - B.clientWidth, wide: [...B.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length, box: [...B.querySelectorAll('.ovrb small')].filter(e => e.offsetWidth > e.parentElement.clientWidth).map(e => e.textContent)[0], bad: (/undefined|NaN|\[object|\bnull\b/.exec(B.innerText) || [''])[0] }; }); assert(o.x <= 0 && !o.wide && !o.box && !o.bad, n + ' ' + JSON.stringify(o)); };
  const shot = async n => { if (OUT) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(OUT, n + '.png') }); } };
  const all = await p.evaluate(() => HR.Sim.cmList(HR.UI.state).map(x => ({ id: x.p.id, name: x.p.name, me: !!x.p.isMe, where: x.where }))), pros = all.filter(x => x.where === 'team').length;
  assert(!all.some(x => x.me)); assert.equal(await p.inputValue('#cm-sort'), 'mvp'); await shot('players');

  // ---- every rating, the whole league, best first; the number is the one the sim holds
  const keys = await p.evaluate(() => [...document.querySelectorAll('#cm-sort option')].map(o => o.value)), attrs = await p.evaluate(() => HR.Sim.ATTR_KEYS);
  attrs.forEach(k => assert(keys.includes(k), k + ' can be sorted')); let slow = 0;
  for (const k of keys) {
    const ms = await p.evaluate(k => { const s = document.querySelector('#cm-sort'), t = performance.now(); s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); return performance.now() - t; }, k); slow = Math.max(slow, ms);
    for (const w of [320, 390]) { await p.setViewportSize({ width: w, height: 844 }); await fits(k + ' ' + w); }
    if (k === 'three') await shot('three');
    while (await p.$('[data-act=cmMore]')) await p.evaluate(() => document.querySelector('[data-act=cmMore]').click());
    const R = await rows(); assert.equal(R.length, pros, k + ' lists everybody'); R.forEach((r, i) => { assert.equal(+r.rank, i + 1); assert((+r.v > 0 || k === 'mvp' && +r.v === 0) && +r.v <= 99, k + ' ' + JSON.stringify(r)); if (i) assert(+r.v <= +R[i - 1].v, k + ' goes down: ' + R[i - 1].v + ' > ' + r.v); });
    if (k === 'mvp') { const want = await p.evaluate(() => HR.Sim.leagueLeaders(HR.UI.state).map(x => x.player.name)); assert.deepEqual(R.slice(0, 25).map(r => r.name), want, 'the same best players as in the league tab'); assert(R.some(r => / PPG · \d+-\d+$/.test(r.sub)) && R.every(r => +r.ovr > 24), 'with their overall'); }
    if (attrs.includes(k)) { const want = await p.evaluate(k => HR.Sim.cmList(HR.UI.state, 'team').map(x => Math.round(x.p.attrs[k])).sort((a, b) => b - a), k); assert.deepEqual(R.map(r => +r.v), want, k); }
  }
  // the number in the list is the number on the card
  const setSort = k => p.evaluate(k => { const s = document.querySelector('#cm-sort'); s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); }, k);
  for (const [k, sel] of [['three', '.pc-attrs'], ['speed', '.pc-attrs'], ['iq', '.tl3'], ['itg', '.itg-v']]) {
    await setSort(k); const top = (await rows())[0]; await p.evaluate(() => document.querySelector('#cm-plist .prow').click()); await p.waitForSelector('.pcm ' + sel);
    const card = await p.evaluate(([sel, k]) => { const m = document.querySelector('.pcm'), lab = { three: /Three/i, speed: /Speed/i, iq: /IQ/ }[k]; if (k === 'itg') return m.querySelector('.itg-v b').textContent; const r = [...m.querySelectorAll(k === 'iq' ? '.tl-r' : '.ab-row')].find(e => lab.test(e.textContent)); return r.querySelector(k === 'iq' ? '.tl-g i' : 'b').textContent; }, [sel, k]);
    assert.equal(card, top.v, k + ' on his card'); await p.evaluate(() => [...document.querySelectorAll('.pcm .btn')].find(x => /CLOSE/.test(x.textContent)).click()); await p.waitForTimeout(350);
  }
  // v142 the list opens on the best players by MVP rating (v143); what that means is one tap away
  await setSort('mvp'); await p.click('.mv-h .qbtn'); await p.waitForSelector('.modal .ti-list'); await shot('mvp-info'); await p.evaluate(() => [...document.querySelectorAll('.modal .btn')].find(x => /GOT IT/.test(x.textContent)).click()); await p.waitForTimeout(350);
  // position and rating together
  await setSort('block'); await p.click('.cm-pos [data-arg=PG]'); assert((await rows()).every(r => / · PG · /.test(r.sub))); assert.equal(await p.inputValue('#cm-sort'), 'block');

  // ---- anybody, by name, typed on the keyboard, from any page and position
  const type = async t => { await p.click('#cm-q'); await p.fill('#cm-q', ''); await p.type('#cm-q', t); assert.equal(await p.evaluate(() => document.activeElement.id), 'cm-q', 'the keyboard stays'); return rows(); };
  const pick = [0, 97, 211, 333, pros - 1].map(i => all[i]);
  for (const x of pick) { const R = await type(x.name.toUpperCase()); assert(R.some(r => r.name === x.name), x.name + ' found'); }
  await type(pick[2].name.split(' ').slice(-1)[0].slice(0, 4)); await fits('search'); await shot('search');
  let R = await type('ze dquill'); assert.deepEqual(R.map(r => r.name), ["Zé D'Quill"]); assert(/^Free agent/.test(R[0].sub), R[0].sub);
  R = await type('quillon'); assert.deepEqual(R.map(r => r.name), ['Zed Quillon']); assert(/^Next draft/.test(R[0].sub), R[0].sub);
  R = await type('zzzxq'); assert.equal(R.length, 0); assert(/No player called/.test(await p.textContent('#cm-plist'))); await fits('nobody');
  R = await type('<b>"'); await fits('markup');
  await p.click('.cm-qx'); assert.equal(await p.inputValue('#cm-q'), ''); assert.equal((await rows()).length, 40);
  // his rank stays his rank in the league
  await setSort('reb'); const third = (await rows())[2]; R = await type(third.name); assert.equal(R.find(r => r.name === third.name).rank, '3');
  await p.click('.snav [data-arg=fa]'); assert.equal(await p.inputValue('#cm-q'), ''); assert((await rows()).some(r => r.name === "Zé D'Quill"));
  await b.close(); srv.close(); assert.deepEqual([...new Set(bad)], []); console.log(`ok: ${all.length} players, ${keys.length} ratings, slowest sort ${Math.round(slow)} ms, ${AHEAD} summers ahead`);
})().catch(e => { console.error(String(e.stack || e).slice(0, 1200)); process.exit(1); });
