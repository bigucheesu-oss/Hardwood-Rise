// v167 the bracket in the real game: node tests/bracket-ui.js [seasons ahead] [shots folder]. A career plays into the playoffs: the VIEW PLAYOFF BRACKET button on the
// home screen, the whole bracket (two sides, seven columns, nothing off the screen), a series game by game, LEAGUE > PLAYOFFS, the summer. Then a league years from now:
// the BRACKET tab of a past season, one put back together from the book, one that was never saved, and the commissioner's button. Two phone sizes. Needs Playwright.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('node:assert/strict'), root = path.join(__dirname, '..'), { chromium } = require('playwright');
const Y = process.argv[2] != null ? +process.argv[2] : 6, OUT = process.argv[3], TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2' };
(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), bad = [];
  const fresh = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' }), p = await c.newPage();   // its own saves
    p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (/error|warning/.test(m.type()) && /history|TypeError|ReferenceError/.test(m.text())) bad.push(m.text()); }); return p; };
  let p = await fresh();
  await p.goto('http://localhost:' + srv.address().port + '/#quick'); await p.waitForFunction(() => window.HR && HR.UI && HR.UI.state && document.querySelector('#hub-body')); await p.waitForTimeout(900);
  await p.evaluate(() => { const b = [...document.querySelectorAll('.modal .btn')].find(x => /LET'S GO/.test(x.textContent)); if (b) b.click(); HR.Scene.sleep(true); });
  await p.addStyleTag({ content: '.hub-body *, .modal-bg, .modal { animation: none !important; transition: none !important; }' });
  const shot = async n => { if (OUT) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(OUT, n + '.png') }); } };
  const size = w => p.setViewportSize({ width: w, height: w === 320 ? 568 : 844 }), shut = () => p.evaluate(() => document.querySelectorAll('.modal-bg').forEach(e => e.remove()));
  // the bracket that is showing: its shape, and that nothing sticks out of its box or the screen
  const tree = async (tag, want) => {
    const o = await p.evaluate(() => { const T = [...document.querySelectorAll('.bt')].filter(e => e.getClientRects().length).at(-1); if (!T) return null; const box = T.getBoundingClientRect(), vis = e => e.getClientRects().length;
      const out = [...T.querySelectorAll('*')].filter(e => { if (!vis(e)) return false; const r = e.getBoundingClientRect(); return r.right > box.right + 1 || r.left < box.left - 1 || r.bottom > box.bottom + 1 || r.top < box.top - 1; }).slice(0, 3).map(e => e.className + '|' + e.textContent.slice(0, 30));
      const ys = s => [...T.querySelectorAll(s)].map(e => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }), mid = a => (a[0] + a[a.length - 1]) / 2;
      const hit = (a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1; }, mid5 = [...T.querySelectorAll('.bt-cup, .bt-f, .bt-ch')], boxes = [...T.querySelectorAll('.bt-m')];
      return { cols: T.querySelectorAll('.bt-c').length, slots: T.querySelectorAll('.bt-s').length, sets: T.querySelectorAll('button.bt-m').length, teams: T.querySelectorAll('.bt-t:not(.tbd)').length, dark: T.querySelectorAll('.bt-t.l').length, me: T.querySelectorAll('.me').length,
        won: !!T.querySelector('.bt-ch.won'), text: T.innerText, out, wide: box.right > innerWidth + 1 || box.left < -1, w: Math.round(box.width), logo: Math.round(T.querySelector('.bt-t .logo').getBoundingClientRect().width),
        level: Math.abs(mid(ys('.bt-c.L.r1 .bt-m')) - ys('.bt-c.L.r3 .bt-m')[0]) + Math.abs(mid(ys('.bt-c.R.r2 .bt-m')) - ys('.bt-f')[0]), over: mid5.flatMap(a => boxes.filter(b => hit(a, b)).map(() => a.className)).concat(mid5.filter((a, i) => mid5.slice(i + 1).some(b => hit(a, b))).map(a => a.className)), bad: /undefined|NaN|null/.test(T.innerText) }; });
    assert(o, tag + ': no bracket on screen'); assert.deepEqual([o.cols, o.slots], [7, 14], tag); assert(o.level <= 2, tag + ': the rounds do not line up ' + o.level); assert(o.logo >= 14, tag + ': logos of ' + o.logo + 'px');
    if (o.out.length || o.wide || o.bad || o.over.length) bad.push(tag + ' ' + JSON.stringify({ out: o.out, wide: o.wide, bad: o.bad, over: o.over }));
    if (want) Object.keys(want).forEach(k => assert.deepEqual(o[k], want[k], tag + ' ' + k + ' ' + JSON.stringify(o[k]))); return o;
  };
  const series = async (tag, sel, games, live) => {
    await p.locator(sel).last().click(); const M = p.locator('.modal').last(); await M.locator('.bs-h').waitFor(); const t = await M.innerText(); assert(!/undefined|NaN|null/.test(t), tag + ' ' + t);
    const n = await M.locator('.bs-g li').count(), sc = (await M.locator('.bs-sc').innerText()).split('-').map(Number); if (games) { assert.equal(n, sc[0] + sc[1], tag + ' games'); assert(n >= 4 && /win 4-[0-3]/.test(t), tag + ' ' + t); } else if (live) assert.equal(n, sc[0] + sc[1], tag + ' games so far'); else assert.equal(n, 0);
    await shot(tag); await p.locator('.modal-bg').last().locator('.m-btns .btn').click(); await p.waitForTimeout(250); return t;
  };
  // ---- a career: the season is played, the playoffs begin
  await p.evaluate(() => { const S = HR.Sim, st = HR.UI.state; for (let k = 0; k < 200 && st.phase === 'regular' && !S.seasonReady(st); k++) { st.player.energy = 90; const g = S.startGame(st); if (!g) break; g.simToEnd(); } });
  assert.equal(await p.locator('[data-act=bracket]').count(), 0, 'no bracket before the playoffs'); await p.evaluate(() => HR.UI.openSub('league:playoffs')); assert.equal(await p.locator('.bt').count(), 0);
  await p.evaluate(() => { const S = HR.Sim, st = HR.UI.state; S.endRegularSeason(st); S.releasePlayoffs(st); HR.UI.openSub('today'); });
  const inIt = await p.evaluate(() => !!HR.Sim.nextGame(HR.UI.state));   // a career that missed the play-in has the button and the finished bracket all the same
  for (const w of [320, 390]) {
    await size(w); await p.evaluate(() => HR.UI.openSub('today')); const B = p.locator('#hub-body [data-act=bracket]:visible'); assert.equal(await B.count(), 1, 'the button on the home screen'); assert(/VIEW PLAYOFF BRACKET/.test(await B.innerText()));
    const r = await B.boundingBox(); assert(r.x >= 0 && r.x + r.width <= w && r.height >= 36, 'the button fits'); if (w === 390) await shot('home-playoffs');
    await B.click(); await p.locator('.modal.bkm .bt').waitFor(); const o = await tree('career ' + w, { won: !inIt }); assert(o.teams >= 12 && (!inIt || o.me >= 1), 'my team is marked ' + JSON.stringify(o)); await shot('modal-start-' + w);
    await shut();
  }
  // a few rounds in: series to tap, losers dark, the next round filling in
  await p.evaluate(() => { const S = HR.Sim, st = HR.UI.state; for (let k = 0; k < 3 && st.phase === 'playoffs' && !st.playoff.bracket.champion; k++) { st.player.energy = 90; const g = S.startGame(st); if (!g) break; g.simToEnd(); } });
  if (await p.evaluate(() => HR.UI.state.phase === 'playoffs' && !HR.UI.state.playoff.bracket.champion)) {
    await size(390); await p.evaluate(() => HR.UI.openSub('today')); await p.locator('#hub-body [data-act=bracket]:visible').click(); const o = await tree('mid', { won: false }); assert(o.sets >= 8 && o.teams >= 16, JSON.stringify(o)); await shot('modal-mid');
    await series('series-live', '.modal button.bt-m', false, true); await shut();
  }
  await p.evaluate(() => HR.UI.openSub('league:playoffs')); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.snav .btn')].map(b => b.textContent)), ['BRACKET', await p.evaluate(() => HR.UI.state.playoff.conf.toUpperCase()), await p.evaluate(() => HR.Sim.CONFS.find(c => c !== HR.UI.state.playoff.conf).toUpperCase())]);
  for (const w of [320, 390]) { await size(w); await p.evaluate(() => { HR.UI.openSub('league:playoffs'); HR.UI.pickSub('po:all'); }); await tree('page ' + w); if (w === 390) await shot('page'); }
  // the champion, and the summer after
  await p.evaluate(() => { const S = HR.Sim, st = HR.UI.state; for (let k = 0; k < 80 && st.phase === 'playoffs'; k++) { st.player.energy = 90; const g = S.startGame(st); if (!g) { if (S.seasonReady(st)) break; throw new Error('no playoff game'); } g.simToEnd(); } HR.UI.openSub('league:playoffs'); HR.UI.pickSub('po:all'); });
  { const o = await tree('champion', { won: true, sets: 14, dark: 14 }); assert(/CHAMPIONS/.test(o.text)); await shot('page-champion'); await series('series-finals', 'button.bt-f', true); }
  // ---- years from now: a simmed league, with you in it. Its history has a bracket for every season
  await p.evaluate(Y => { const S = HR.Sim, st = S.cmNew({ seed: 12 }); for (let y = 0; y < Y; y++) { for (let i = 0; i < 400 && st.phase !== 'offseason'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); if (y < Y - 1) S.cmOffseason(st); }
    const o = HR.UI.state, c = JSON.parse(JSON.stringify(st)); Object.keys(o).forEach(k => { if (k !== 'player') delete o[k]; }); Object.keys(c).forEach(k => { if (k !== 'player' && k !== 'commish') o[k] = c[k]; }); o.player.teamId = c.playoff.bracket.champion; o.player.career = c.player.career;
    const K = o.league.book.k, s = Object.keys(K).map(Number).sort((a, b) => a - b); window._s = s; delete K[s[1]];                                         // the second season: a save that never kept it
    o.league.champions.unshift({ season: s[0] - 1, teamId: o.league.teams[3].id }); o.league.teams[3].titles = [s[0] - 1].concat(o.league.teams[3].titles || []); }, Y);   // and a title from before the book
  for (const w of [320, 390]) {
    await size(w); await p.evaluate(() => { HR.UI.openSub('league:history'); HR.UI.pickSub('hist:champs'); }); const rows = await p.locator('.hy-row').count(); assert.equal(rows, Y + 1);
    for (const [i, kind] of [[0, 'kept'], [rows - 3, 'rebuilt'], [rows - 2, 'kept'], [rows - 1, 'none']]) {
      await p.locator('.hy-row').nth(i).click(); const M = p.locator('.modal').last(); await M.locator('[data-arg=bk]').click(); await p.waitForTimeout(120); const t = await M.locator('.hy-tab[data-tab=bk]').innerText();
      if (kind === 'none') { assert(/never saved/.test(t) && !(await M.locator('.bt').count()), 'a season before the book has no bracket'); await shut(); continue; }
      const o = await tree('history ' + kind + ' ' + w, { won: true, sets: 14, dark: 14, teams: 28 }), champ = (await M.locator('.hy-sea b').innerText()).toUpperCase(); assert(o.text.toUpperCase().includes(champ), 'the champion of the card is the champion of the bracket');
      const wide = await p.evaluate(() => { const m = [...document.querySelectorAll('.modal')].at(-1), box = m.getBoundingClientRect(); return [...m.querySelectorAll('*')].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > box.right + 1).length; }); assert.equal(wide, 0, 'the card got wider');
      assert.equal(/PLAY-IN/.test(o.text), kind === 'kept'); assert.equal(/Put back together/.test(t), kind === 'rebuilt'); if (!i) assert(o.me >= 1);
      if (w === 390 || !i) await shot('history-' + kind + '-' + (i ? 'old' : 'last') + '-' + w);
      await series('history-series-' + kind + '-' + w, '.modal button.bt-f', kind === 'kept'); await series('history-first-' + kind + '-' + w, '.modal .bt-c.r1 button.bt-m', kind === 'kept'); await shut();
    }
  }
  // the summer screen and the commissioner's home have the button too
  await size(390); await p.evaluate(() => { HR.UI.openSub('today'); }); assert.equal(await p.locator('[data-act=bracket]:visible').count(), 1, 'the button after the Finals'); await shot('home-summer');
  await p.locator('[data-act=bracket]:visible').click(); await tree('summer', { won: true }); await shut();
  // ---- the commissioner: no team of his own, the same button and bracket, in the playoffs and after them
  await p.close(); p = await fresh(); await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForSelector('[data-act=cmGo]', { state: 'attached' });
  await p.evaluate(() => document.querySelector('[data-act=cmGo]').click()); await p.waitForSelector('.cm-intro'); await p.evaluate(() => [...document.querySelectorAll('.modal .btn')].find(x => /START LEAGUE/.test(x.textContent)).click()); await p.waitForSelector('[data-act=cmSim][data-arg=season]');
  await p.addStyleTag({ content: '.hub-body *, .modal-bg, .modal { animation: none !important; transition: none !important; }' });
  assert.equal(await p.locator('[data-act=bracket]').count(), 0, 'no bracket in the regular season');
  await p.evaluate(() => { const S = HR.Sim, st = HR.UI.state; for (let i = 0; i < 400 && st.phase !== 'playoffs'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); for (let i = 0; i < 6; i++) S.cmNight(st, { noSave: true, autoEnd: true }); HR.UI.openSub('today'); });
  for (const w of [320, 390]) { await size(w); await p.evaluate(() => HR.UI.openSub('today')); const B = p.locator('#hub-body [data-act=bracket]:visible'); assert.equal(await B.count(), 1, 'the commissioner has the button'); const r = await B.boundingBox(); assert(r.x >= 0 && r.x + r.width <= w);
    if (w === 390) await shot('cm-home'); await B.click(); const o = await tree('commissioner ' + w, { won: false, me: 0 }); assert(o.sets >= 8); if (w === 390) await shot('cm-modal'); await shut(); }
  await p.evaluate(() => { const S = HR.Sim, st = HR.UI.state; for (let i = 0; i < 200 && st.phase === 'playoffs'; i++) S.cmNight(st, { noSave: true, autoEnd: true }); HR.UI.openSub('today'); });
  await p.locator('#hub-body [data-act=bracket]:visible').click(); await tree('commissioner summer', { won: true, sets: 14, me: 0 }); await shut();
  await p.evaluate(() => { HR.UI.openSub('league:history'); HR.UI.pickSub('hist:champs'); document.querySelector('.hy-row').click(); }); await p.locator('.modal [data-arg=bk]').click(); await tree('commissioner history', { won: true, sets: 14, me: 0 }); await shut();
  await b.close(); srv.close(); assert.deepEqual([...new Set(bad)], []); console.log('ok: the bracket button, the whole bracket in a career (' + (inIt ? 'in the playoffs' : 'out of them') + '), and the BRACKET tab of ' + Y + ' seasons of history');
})().catch(e => { console.error(String(e.stack || e).slice(0, 5000)); process.exit(1); });
