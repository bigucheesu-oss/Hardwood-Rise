// v159 the history screens in the real game: node tests/history-ui.js [seasons ahead] [shots folder] [career|cm]. Every page and sub page of LEAGUE > HISTORY,
// RECORDS and HALL, a team's history, a season's card, and the awards show with the sixth man and the coach. First season, then years later. Needs Playwright.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('node:assert/strict'), root = path.join(__dirname, '..'), { chromium } = require('playwright');
const Y = process.argv[2] != null ? +process.argv[2] : 8, OUT = process.argv[3], TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2' };
(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' }), bad = [];
  p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (/error|warning/.test(m.type()) && /history|TypeError|ReferenceError/.test(m.text())) bad.push(m.text()); });
  await p.goto('http://localhost:' + srv.address().port + '/#quick'); await p.waitForFunction(() => window.HR && HR.UI && HR.UI.state && document.querySelector('#hub-body')); await p.waitForTimeout(900);
  await p.evaluate(() => { const b = [...document.querySelectorAll('.modal .btn')].find(x => /LET'S GO/.test(x.textContent)); if (b) b.click(); HR.Scene.sleep(true); });
  await p.addStyleTag({ content: '.hub-body * { animation: none !important; transition: none !important; }' });   // measured standing still
  const shot = async n => { if (OUT) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(OUT, n + '.png') }); } };
  const pages = async tag => {
    for (const w of [320, 390]) { await p.setViewportSize({ width: w, height: w === 320 ? 568 : 844 });
      for (const a of ['league:history', 'league:records', 'league:hall', 'team:history']) { assert.equal(await p.evaluate(a => { HR.UI.openSub(a); return HR.UI.at(); }, a), a);
        for (const s of await p.evaluate(() => [...document.querySelectorAll('.snav .btn[data-act=psub]')].map(b => b.dataset.arg))) {
          await p.evaluate(s => HR.UI.pickSub(s), s);
          const o = await p.evaluate(() => { const B = document.querySelector('#hub-body'), vis = e => e.getClientRects().length, wide = [...B.querySelectorAll('*')].filter(e => { if (!vis(e) || e.closest('.st-scroll,.ticker')) return false; const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).slice(0, 3).map(e => e.className + '|' + e.textContent.slice(0, 40)), cut = [...B.querySelectorAll('.snav .btn, .hy-nm b, .hy-nm small, .hy-row em')].filter(e => vis(e) && (e.scrollWidth > e.clientWidth + 1 || e.parentElement.scrollWidth > e.parentElement.clientWidth + 1)).slice(0, 3).map(e => e.textContent); return { wide, cut, broken: (/undefined|NaN|\[object|Infinity|\bnull\b|went wrong/.exec(B.innerText) || [])[0] }; });
          if (o.wide.length || o.cut.length || o.broken) bad.push(tag + ' ' + s + ' ' + w + ' ' + JSON.stringify(o)); if (w === 390) await shot(tag + '-' + s.replace(':', '-'));
        } } }
  };
  await pages('first');
  // a career years from now: a simmed league, with you in it
  await p.evaluate(Y => { const S = HR.Sim, st = S.cmNew({ seed: 12 }); for (let y = 0; y < Y; y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); S.cmOffseason(st); }
    const o = HR.UI.state, rn = st.league.teams.slice().sort((a, b) => (b.rn || []).length - (a.rn || []).length)[0]; Object.keys(o).forEach(k => { if (k !== 'player') delete o[k]; }); Object.keys(st).forEach(k => { if (k !== 'player' && k !== 'commish') o[k] = st[k]; }); o.player.teamId = rn.id; o.player.career = st.player.career; }, Y);
  await pages('later');
  await p.evaluate(() => { HR.UI.openSub('league:history'); HR.UI.pickSub('hist:champs'); document.querySelector('.hy-row').click(); }); const M = p.locator('.modal').last(); await M.waitFor(); assert(/CHAMPIONS/.test(await M.innerText())); assert(await M.locator('.hy-st').count() >= 1, 'v164: the story of the season comes first'); await shot('season-story'); await M.locator('[data-arg=aw]').click(); assert(/Coach of the Year/.test(await M.innerText()) && !/undefined|NaN/.test(await M.innerText())); await shot('season-card'); await p.evaluate(() => document.querySelectorAll('.modal-bg').forEach(e => e.remove()));
  // v160: the season's card on two sizes: its table, a team's roster, the draft, latest season and the first
  for (const w of [320, 390]) for (const which of [0, -1]) {
    await p.setViewportSize({ width: w, height: w === 320 ? 568 : 844 }); await p.evaluate(i => { const r = [...document.querySelectorAll('.hy-row')]; r.at(i).click(); }, which); await p.waitForTimeout(150);
    const look = async n => { const o = await p.evaluate(() => { const m = [...document.querySelectorAll('.modal')].at(-1), vis = e => e.getClientRects().length, box = m.getBoundingClientRect(); return { t: m.innerText, wide: [...m.querySelectorAll('*')].filter(e => vis(e) && !e.closest('svg') && e.getBoundingClientRect().right > box.right + 1).slice(0, 3).map(e => e.className + '|' + e.textContent.slice(0, 40)) }; }); const br = /undefined|NaN|\[object|Infinity|\bnull\b|went wrong/.exec(o.t); if (o.wide.length || br) bad.push(n + w + JSON.stringify([o.wide, br && br[0]])); if (w === 390) await shot(n + (which ? '-first' : '')); return o.t; };
    await p.locator('.modal [data-arg=st]').last().click(); await look('card-table'); assert.equal(await p.locator('.modal .hy-str').count(), 30);
    await p.locator('.modal .hy-str').first().click(); await p.waitForTimeout(150); await look('card-roster'); const n = await p.locator('.modal .hy-ro').count(); assert(n > (which ? 0 : 8), 'a roster ' + n); if (!which) assert.equal(await p.locator('.modal .hy-ro .ovrb').count(), n);
    await p.locator('.modal-bg').last().locator('.m-btns .btn').click(); await p.waitForTimeout(300); await p.locator('.modal [data-arg=dr]').last().click(); await look('card-draft'); assert(await p.locator('.modal .cg-dcr:visible').count() > 10, 'a draft class'); assert.equal(await p.locator('.modal .cg-dcr[disabled]').count(), 0, 'no deleted players');
    await p.locator('.modal .cg-dcr:visible:not([disabled])').first().click(); await p.waitForTimeout(200); assert(await p.locator('.modal-bg:not(.out), .cg').count() >= 1); await p.evaluate(() => { HR.CollegeUI.close(); document.querySelectorAll('.modal-bg').forEach(e => e.remove()); }); await p.waitForTimeout(200);
  }
  await p.evaluate(() => { HR.UI.openSub('league:records'); HR.UI.pickSub('recs:career'); document.querySelector('.hy-rd').open = true; }); await shot('record-open');
  // a team's card and a retired great behind his banner
  await p.evaluate(() => { HR.UI.openSub('league:hall'); HR.UI.pickSub('hof:numbers'); const t = document.querySelector('.rn-t'); if (t) t.click(); }); await p.waitForTimeout(300); await shot('team-card'); await p.evaluate(() => document.querySelectorAll('.modal-bg').forEach(e => e.remove()));
  // the show: nine awards, the coach in his own clothes
  await p.evaluate(() => { const S = HR.Sim, st = S.cmNew({ seed: 12, noSave: true }); for (let i = 0; i < 120 && !S.seasonReady(st); i++) S.cmNight(st, { noSave: true }); S.endRegularSeason(st, true); const B = st.broadcast, U = HR.Sprites, t = id => st.league.teams.find(x => x.id === id);
    window._b = B; HR.Awards.play({ b: B, teamById: t, kitOf: (t, n) => ({ primary: t.primary, secondary: t.secondary, number: n }), esc: x => String(x), logo: () => '', pfImg: () => '', ico: () => '', Snd: new Proxy({}, { get: () => () => {} }), year: 2027, persist() {}, complete() { window._done = 1; } }); });
  const heads = []; for (let i = 0; i < 9; i++) { heads.push(await p.locator('#hr-awards h1').textContent()); assert(!/undefined|NaN/.test(await p.locator('#hr-awards').innerText())); if (i === 1 || i === 4) { await p.waitForTimeout(1200); await shot('show-' + i); } await p.waitForTimeout(280); await p.click('#hr-awards [data-go=next]'); await p.waitForTimeout(i === 8 ? 600 : 60); }
  assert.deepEqual(heads.slice(0, 5).concat(heads[8]), ['ROOKIE OF THE YEAR', 'SIXTH MAN OF THE YEAR', 'DEFENSIVE PLAYER OF THE YEAR', 'MOST IMPROVED PLAYER', 'COACH OF THE YEAR', 'MOST VALUABLE PLAYER']); await p.waitForFunction(() => window._done, null, { timeout: 15000 });
  await b.close(); srv.close(); assert.deepEqual([...new Set(bad)], []); console.log('ok: history, records and hall in a first season and ' + Y + ' seasons later, and the nine awards');
})().catch(e => { console.error(String(e.stack || e).slice(0, 5000)); process.exit(1); });
