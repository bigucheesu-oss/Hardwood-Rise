// v152 VIEW DRAFT in the real game: node tests/draft-class-ui.js [shots folder]. From a pro's college page to his draft class and back, in a career's
// first season and after several simmed ones, on four phone sizes. Needs Playwright (NODE_PATH=$(npm root -g)).
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('node:assert/strict'), root = path.join(__dirname, '..'), { chromium } = require('playwright');
const OUT = process.argv[2], TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }); await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' }), bad = [];
  p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) bad.push(m.text()); });
  const shot = async n => { if (OUT) { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, n + '.png') }); } };
  const visit = async (id, tag) => {
    await p.evaluate(id => { HR.CollegeUI.close(); HR.CollegeUI.open('person', id); }, id); const V = p.locator('.cg-vd'); assert.equal(await V.count(), 1, 'one VIEW DRAFT'); await V.scrollIntoViewIfNeeded(); await shot(tag + '-button'); const nm = await p.locator('.cg-top h2').textContent();
    for (const [w, h] of [[320, 568], [844, 390], [430, 932], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h }); await V.click();
      const o = await p.evaluate(() => { const B = document.querySelector('.cg-body'), on = B.querySelector('.cg-dcr.on'), r = on.getBoundingClientRect(), q = B.getBoundingClientRect(), wide = [...B.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).length;
        return { name: on.querySelector('.cg-pm b').textContent, seen: r.top >= q.top - 1 && r.bottom <= q.bottom + 1, wide, x: B.scrollWidth - B.clientWidth, n: B.querySelectorAll('.cg-dcr').length, bad: /undefined|NaN|\[object|Infinity|\bnull\b|went wrong/.exec(B.innerText) }; });
      assert(o.name === nm && o.seen && !o.wide && o.x <= 0 && !o.bad && o.n > 5, tag + ' ' + w + ' ' + JSON.stringify(o)); if (w === 390) await shot(tag + '-class'); else await p.evaluate(() => HR.CollegeUI.act('back'));
    }
    // every classmate who can be tapped has a page, and the way back is the class
    const odd = await p.evaluate(() => { const U = HR.CollegeUI, ids = [...document.querySelectorAll('.cg-dcr[data-cg^=person]')].map(e => e.dataset.cg), odd = []; ids.forEach(a => { U.act(a); if (!document.querySelector('.cg-top h2') || !document.querySelector('.cg-vd')) odd.push(a); U.act('back'); }); return odd.concat(document.querySelector('.cg-dcr') ? [] : ['back']); }); assert.deepEqual(odd, []);
  };
  await p.goto('http://localhost:' + srv.address().port + '/#quick'); await p.waitForFunction(() => window.HR && HR.UI && HR.UI.state && document.querySelector('#hub-body')); await p.waitForTimeout(900);
  await p.evaluate(() => { const b = [...document.querySelectorAll('.modal .btn')].find(x => /LET'S GO/.test(x.textContent)); if (b) b.click(); });
  const who = (s, und) => p.evaluate(([s, und]) => { const st = HR.UI.state; HR.College.tick(st); const a = st.league.teams.flatMap(t => t.roster).filter(p => p.draft && p.draft.s === s && !!p.draft.pick === !und).sort((a, b) => a.draft.pick - b.draft.pick); return a.length ? a[0].id : null; }, [s, und]);
  await p.evaluate(() => { HR.College.tick(HR.UI.state); HR.UI.state.player.draft = { year: 2027, pick: 3, teamId: HR.UI.state.player.teamId }; delete HR.UI.state.col.dc; });   // you, third in your own class
  await visit(await who(0), 'rookie'); assert.equal(await p.locator('.cg-dcr[data-cg=me]').count(), 1, 'you are in your class'); assert.equal(await p.locator('.cg-dcr .cg-n', { hasText: /^3$/ }).count(), 1, 'nobody shares your pick');
  // a league years from now, all of it generated
  await p.evaluate(() => { HR.CollegeUI.close(); const S = HR.Sim, st = S.cmNew({ seed: 9 }), n = () => S.cmNight(st, { noSave: true, autoEnd: true }); for (let y = 0; y < 8; y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) n(); S.cmOffseason(st); } window._st = st; const o = HR.UI.state; Object.keys(o).forEach(k => delete o[k]); Object.assign(o, st); });
  await visit(await who(2), 'later'); await visit(await who(8), 'last'); { let u = null; for (let s = 8; s >= -2 && !u; s--) u = await who(s, true); assert(u, 'somebody nobody picked'); await visit(u, 'undrafted'); }
  // v153: a Hall of Famer's profile has his college years, with or without his ratings on file, and leads to them and back
  const H = await p.evaluate(() => { HR.CollegeUI.close(); const h = HR.UI.state.league.ret.filter(r => r.hof); if (h.length > 1) { delete h[1].attrs; delete h[1].cx; } return h.map(r => r.id); }); assert(H.length > 1, 'a Hall of Fame');
  const card = id => p.evaluate(id => { const b = document.createElement('button'); b.dataset.act = 'pcid'; b.dataset.arg = id; document.querySelector('#ui').appendChild(b); b.click(); b.remove(); }, id);
  for (const [i, id] of H.entries()) {
    await card(id); const M = p.locator('.modal-bg:not(.out) .modal').last(); await M.waitFor(); assert.equal(await M.locator('.cg-pc').count(), 1, 'his college card'); if (i < 2) { await M.locator('.cg-pc').scrollIntoViewIfNeeded(); await shot('hall-' + i); }
    if (await M.locator('[data-act=collegeOf]').count()) { await M.locator('[data-act=collegeOf]').click(); await p.waitForSelector('.cg .cg-top h2'); assert(!/undefined|NaN|went wrong/.test(await p.locator('.cg-body').innerText())); if (i < 2) await shot('hall-page-' + i); await p.locator('.cg-body .btn[data-cg^="pro:"]').click(); await p.waitForTimeout(200); assert(await p.locator('.modal .cg-pc').count() >= 1, 'and back to his profile'); }
    await p.evaluate(() => { HR.CollegeUI.close(); document.querySelectorAll('.modal-bg').forEach(e => e.remove()); }); await p.waitForTimeout(200);
  }
  await b.close(); srv.close(); assert.deepEqual([...new Set(bad)], []); console.log('ok: VIEW DRAFT in a first season, years later, and for a player nobody picked');
})().catch(e => { console.error(e); process.exit(1); });
