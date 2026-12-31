// v166 every title on a team's card opens the roster that won it: node tests/title-rosters.js [seasons ahead] [shots folder]. Needs Playwright.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('node:assert/strict'), root = path.join(__dirname, '..'), { chromium } = require('playwright');
const Y = +(process.argv[2] || 5), OUT = process.argv[3], TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2' };
(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' }), bad = [];
  p.on('pageerror', e => bad.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/#quick'); await p.waitForFunction(() => window.HR && HR.UI && HR.UI.state && document.querySelector('#hub-body')); await p.waitForTimeout(900);
  await p.evaluate(() => { const b = [...document.querySelectorAll('.modal .btn')].find(x => /LET'S GO/.test(x.textContent)); if (b) b.click(); HR.Scene.sleep(true); });
  await p.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' });
  const shot = async n => { if (OUT) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(OUT, n + '.png') }); } };
  // years from now. The first title is made one from before rosters were kept; the career sits on the team that won it
  const won = await p.evaluate(Y => { const S = HR.Sim, st = S.cmNew({ seed: 12 }); for (let y = 0; y < Y; y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); S.cmOffseason(st); }
    const o = HR.UI.state, C = st.league.champions.slice().sort((a, b) => a.season - b.season); Object.keys(o).forEach(k => { if (k !== 'player') delete o[k]; }); Object.keys(st).forEach(k => { if (k !== 'player' && k !== 'commish') o[k] = st[k]; }); o.player.teamId = C[0].teamId; o.player.career = st.player.career;
    window._r = JSON.parse(JSON.stringify(st.league.book.r)); delete st.league.book.r[C[0].season]; return C.map(c => [c.season, c.teamId]); }, Y);
  assert.equal(won.length, Y);
  const shut = async () => { await p.evaluate(() => document.querySelectorAll('.modal-bg').forEach(e => e.remove())); };
  for (const [s, tid] of won) {
    await p.evaluate(() => { HR.UI.openSub('league:history'); HR.UI.pickSub('hist:teams'); }); await p.locator(`#hub-body [data-act=teamm][data-arg="${tid}"]:visible`).first().click();
    const T = p.locator('.modal .fh-yr'), n = await p.evaluate(t => HR.UI.state.league.teams.find(x => x.id === t).titles.length, tid); assert.equal(await T.count(), n); const box = await T.first().boundingBox(); assert(box.height >= 40 && box.width >= 44, 'big enough to tap');
    if (s === won.at(-1)[0]) await shot('team-card'); await p.locator(`.modal .fh-yr[data-arg="${s}:${tid}"]`).click(); await p.waitForTimeout(150);
    const M = p.locator('.modal').last(), t = await M.innerText(), ids = await M.locator('.hy-ro').evaluateAll(L => L.map(e => e.dataset.arg)), old = s === won[0][0];
    assert(/CHAMPIONS/.test(t) && !/undefined|NaN|\[object/.test(t), t.slice(0, 200)); assert(ids.length > (old ? 0 : 8), s + ': ' + ids.length);
    if (old) assert(/Ratings were not saved/.test(t)); else { const r = await p.evaluate(([s, t]) => _r[s][t], [s, tid]); const all = r.filter((x, i) => i % 2 === 0), gone = all.filter(x => !ids.includes(x)); assert.deepEqual(ids, all.filter(x => !gone.includes(x)), 'the men who won it, best first'); assert.equal(await p.evaluate(L => L.filter(id => { const s = HR.UI.state, C = s.col || {}; return s.league.teams.some(t => t.roster.some(p => p.id === id)) || (s.league.ret || []).concat(C.ov || [], s.fo.pool || []).some(p => p.id === id) || (C.ar || {})[id]; }).length, gone), 0, 'only players the save has deleted are missing'); assert.equal(await M.locator('.ovrb').count(), ids.length); }
    if (old || s === won.at(-1)[0]) await shot(old ? 'roster-before-v160' : 'roster');
    await p.locator('.modal-bg').last().locator('.m-btns .btn').click(); await p.waitForTimeout(400); assert.equal(await p.locator('.modal .fh-yr').count(), n, 'closing goes back to the team'); await shut();
  }
  // TEAM > HISTORY has them too; a dynasty with 25 titles fits a small phone
  await p.setViewportSize({ width: 320, height: 568 }); await p.evaluate(() => { const o = HR.UI.state, t = o.league.teams.find(x => x.id === o.player.teamId); t.titles = Array.from({ length: 25 }, (_, i) => i + 1); HR.UI.openSub('team:history'); });
  assert.equal(await p.locator('#hub-body .fh-yr:visible').count(), 25); assert(await p.evaluate(() => [...document.querySelectorAll('.fh-yr')].every(e => e.getBoundingClientRect().right <= innerWidth && e.scrollWidth <= e.clientWidth + 1))); await shot('dynasty-320');
  await p.locator('#hub-body .fh-yr').first().click(); await p.waitForTimeout(150); assert(await p.locator('.modal .hy-sea').count());
  await b.close(); srv.close(); assert.deepEqual([...new Set(bad)], []); console.log('ok: ' + Y + ' titles, each opens the roster that won it');
})().catch(e => { console.error(String(e.stack || e).slice(0, 3000)); process.exit(1); });
