// v148 the menus in the real game: node tests/menus.js [seasons ahead] [shots folder] [all|career|states|swipe|cm]. Every stop of
// every lane on four phone sizes, career and commissioner: home and the places fit one screen with room left to see where you
// are, the strip and the bar say where you are, a swipe goes to the next stop and back, nothing runs off the screen or is cut
// off, no text is smaller than 10px, no broken words. Needs Playwright (NODE_PATH=$(npm root -g)).
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('node:assert/strict'), root = path.join(__dirname, '..'), { chromium } = require('playwright');
const AHEAD = +process.argv[2] || 0, OUT = process.argv[3], WHAT = process.argv[4] || 'all', TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2' };
const PAGES = ['today', 'today:next', 'player', 'player:ratings', 'player:game', 'player:badges', 'player:stats', 'player:career', 'player:deals', 'player:settings', 'team:roster', 'team:playbook', 'team:coach', 'team:history', 'team:gm', 'team:pay',
  'league:standings', 'league:stars', 'league:players', 'league:leaders', 'league:moves', 'league:draft', 'league:history', 'league:records', 'league:hall', 'city', 'tv', 'tv:news', 'park'], CM = ['today', 'league:standings', 'league:leaders', 'league:draft', 'teams', 'players', 'add', 'scores', 'tv', 'settings'];
(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }); await new Promise(k => srv.listen(0, k));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' }), bad = [];
  p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) bad.push(m.text()); });
  await p.goto('http://localhost:' + srv.address().port + '/#quick'); await p.waitForFunction(() => window.HR && HR.UI && HR.UI.state && document.querySelector('#hub-body'));
  await p.addStyleTag({ content: '.hub-body * { animation: none !important; transition: none !important; }' });   // measured standing still
  await p.evaluate(() => HR.Scene.sleep(true)); await p.waitForTimeout(900); await p.evaluate(() => { const b = [...document.querySelectorAll('.modal .btn')].find(x => /LET'S GO/.test(x.textContent)); if (b) b.click(); });
  await p.evaluate(n => { const S = HR.Sim, st = HR.UI.state, play = k => { while (k-- > 0 && st.phase !== 'offseason') { if (S.seasonReady(st)) { S.endRegularSeason(st); continue; } st.player.energy = 100; const g = S.startGame(st); if (g) g.simToEnd(); } };
    for (let y = 0; y < n; y++) { play(500); S.foOpen(st); for (let g = 0; g < 12 && st.fo.off.stage !== 'done'; g++) { const v = S.foView(st); if (v.stage === 'resign') S.foAct(st, 'sign', v.offers[0].tid); else if (v.mine.fa && !v.mine.signed && v.offers.length && v.day > 2) S.foAct(st, 'sign', v.offers[0].tid); else S.foAct(st, 'wait'); } S.startNextSeason(st); }
    play(24); }, AHEAD);
  const look = () => p.evaluate(() => { const B = document.querySelector('#hub-body'), N = [...document.querySelectorAll('.snav .btn, .tile b, .chip b, .lane .ln-t b, .dk span, .dk-play span, .lcd-n b, .s2 b, .s2 span')], vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, t = B.innerText, small = new Set();
    const wide = [...B.querySelectorAll('*')].filter(e => { if (!vis(e) || e.closest('.st-scroll,.ticker')) return false; const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).slice(0, 3).map(e => e.className + '|' + e.textContent.slice(0, 30));
    const w = document.createTreeWalker(B, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement; if (w.currentNode.data.trim() && vis(e)) { const c = getComputedStyle(e), f = parseFloat(c.fontSize); if (f < (/Press Start/.test(c.fontFamily.split(',')[0]) ? 9 : 10)) small.add(f + ' ' + e.className + ' < ' + e.parentElement.className); } }
    return { wide, x: B.scrollWidth - B.clientWidth, cut: N.filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), small: [...small].slice(0, 5), broken: (/undefined|NaN|\[object|Infinity|\bnull\b|went wrong/.exec(t) || [''])[0], len: t.length, over: Math.round(B.scrollHeight - B.clientHeight), lv: B.closest('.scr').dataset.lv, open: B.querySelector('.lcd-win') ? Math.round(B.querySelector('.lcd-win').offsetHeight / innerHeight * 100) : Math.round((B.querySelector('.tabpage').getBoundingClientRect().top - B.getBoundingClientRect().top) / innerHeight * 100) }; });
  const fails = [], check = (ok, m) => { if (!ok) fails.push(m); }, good = async n => { const o = await look(); check(!o.wide.length && o.x <= 0 && !o.cut.length && !o.small.length && !o.broken && (o.len > 40 || /^(tv|park|city|cm )/.test(n)), n + ' ' + JSON.stringify(o)); if (o.lv !== 'page') check(o.over <= 1 && o.open >= 5, n + ' fits one screen and the room shows ' + JSON.stringify(o)); };
  const open = a => p.evaluate(a => { HR.UI.openSub(a); return HR.UI.at(); }, a), tap = q => p.evaluate(q => { document.querySelector(q).click(); return HR.UI.at(); }, q);
  const S4 = [[390, 844], [320, 568], [375, 667], [430, 932]];
  const walk = async (list, tag) => { for (const [w, h] of S4) { await p.setViewportSize({ width: w, height: h }); for (const a of list) { assert.equal(await open(a), a); await p.waitForTimeout(OUT && w === 390 ? 350 : 30); await good(tag + a + ' ' + w); if (OUT && w === 390) await p.screenshot({ path: path.join(OUT, tag.trim() + a.replace(':', '-') + '.png') });
    for (const s of await p.evaluate(() => [...document.querySelectorAll('.snav .btn[data-act=psub]')].map(b => b.dataset.arg))) { await p.evaluate(s => HR.UI.pickSub(s), s); assert.equal(await p.evaluate(() => document.querySelector('.snav .on').dataset.arg), s); await good(tag + a + ' ' + s + ' ' + w); } } } };
  // the lanes with a thumb: every stop in order and back again, half a swipe, the two ends, up and down, the bar, the list
  const drag = async (dx, dy, slow) => { const y = await p.evaluate(dx => { document.querySelectorAll('#hub-body *').forEach(e => { if (e.scrollWidth > e.clientWidth + 4) e.scrollLeft = dx < 0 ? 9999 : 0; }); return document.elementFromPoint(195, 420).closest('input[type=range]') ? 80 : 420; }, dx); await p.mouse.move(195, y); await p.mouse.down(); for (let i = 1; i <= 6; i++) { await p.mouse.move(195 + dx * i / 6, y + dy * i / 6); if (slow) await p.waitForTimeout(60); } await p.mouse.up(); await p.waitForTimeout(80); await p.waitForFunction(() => !document.querySelector('.scr.hub.swiping')); await p.waitForTimeout(80); return p.evaluate(() => HR.UI.at()); };
  const strip = () => p.evaluate(() => ({ at: HR.UI.at(), L: HR.UI.lane(), t: document.querySelector('.ln-t b').textContent, dots: document.querySelectorAll('.dots i').length, on: [...document.querySelectorAll('.dots i')].findIndex(e => e.className === 'on'), dk: (document.querySelector('.dk.on') || {}).id, peek: document.querySelectorAll('.peek').length, tf: document.querySelector('#hub-body').style.transform }));
  const swipes = async lanes => { await p.setViewportSize({ width: 390, height: 844 });
    for (const k of lanes) { await tap('#tab-' + k); let o = await strip(); assert.equal(o.dk, 'tab-' + k); assert.equal(o.L.i, 0); const L = o.L.list;
      if (L.length < 2) continue; assert.equal(o.dots, L.length);
      for (let i = 1; i < L.length; i++) { assert.equal(await drag(-170, 6), L[i], 'swipe to ' + L[i]); o = await strip(); assert.equal(o.on, i); assert.equal(o.dk, 'tab-' + k); assert.equal(o.peek, 0); assert.equal(o.tf, ''); }
      assert.equal(await drag(-200, 0), L[L.length - 1], 'the end holds'); assert.equal(await drag(200, 0), L[L.length - 2]); assert.equal(await drag(-60, 0, 1), L[L.length - 2], 'a small slow one snaps back');
      assert.equal(await drag(30, -200), L[L.length - 2], 'up and down is a scroll'); await tap('.ln-s.pv'); assert.equal((await strip()).L.i, L.length - 3); await tap('.ln-s.nx'); assert.equal((await strip()).L.i, L.length - 2);
      await p.keyboard.press('ArrowRight'); assert.equal((await strip()).L.i, L.length - 1); await tap('.ln-t'); assert.equal(await p.evaluate(() => document.querySelectorAll('#lane-list .btn').length), L.length); await tap('#lane-list .btn'); assert.equal((await strip()).L.i, 0); assert.equal(await p.evaluate(() => document.querySelectorAll('#lane-list').length), 0); } };
  if (WHAT === 'swipe' || WHAT === 'all') { await swipes(['today', 'player', 'team', 'league']);
    await open('player:stats'); await p.evaluate(() => { document.querySelector('.st-scroll').scrollLeft = 0; }); await p.mouse.move(195, 480); await p.mouse.down(); await p.mouse.move(60, 480, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(250); assert.equal(await p.evaluate(() => HR.UI.at()), 'player:stats', 'a wide table moves first'); }
  if (WHAT === 'career' || WHAT === 'all') {
    await walk(PAGES, '');
    // a card on a hidden part of a page can be opened; names from when there were tabs still work
    assert.equal(await p.evaluate(() => { HR.UI.openSub('player:game'); HR.UI.reveal(document.querySelector('.tn-card')); return document.querySelector('.snav .on').textContent; }), 'HABITS');
    for (const [a, b] of [['shop', 'city'], ['office', 'team:gm'], ['team', 'team:roster'], ['tv:desk', 'tv:news'], ['office:pay', 'team:pay'], ['career', 'player:career']]) assert.equal(await open(a), b);
  }
  if (WHAT === 'states' || WHAT === 'all') {
    // tired, at the end of the season, in the playoffs and over the summer the home screen still fits
    const at = async (n, fn) => { await p.evaluate(fn); for (const [w, h] of S4) { await p.setViewportSize({ width: w, height: h }); for (const a of ['today', 'player', 'league', 'team', 'city']) { await open(a); await good(n + ' ' + a + ' ' + w); } } if (OUT) { await open('today'); await p.waitForTimeout(350); await p.screenshot({ path: path.join(OUT, 'state-' + n + '.png') }); } };
    await at('tired', () => { HR.UI.state.player.energy = 8; });
    await at('ready', () => { const S = HR.Sim, st = HR.UI.state; for (let k = 0; k < 200 && !S.seasonReady(st); k++) { st.player.energy = 100; const g = S.startGame(st); if (g) g.simToEnd(); } });
    await at('playoffs', () => HR.Sim.endRegularSeason(HR.UI.state)); if (await p.evaluate(() => !!HR.Sim.playoffView(HR.UI.state))) { await open('league:playoffs'); await good('bracket'); }
  }
  // the commissioner's places
  if (WHAT === 'cm' || WHAT === 'all') {
    await p.evaluate(() => HR.UI.goTitle()); await p.evaluate(() => document.querySelector('[data-act=cmGo]').click()); await p.waitForSelector('.cm-intro'); await p.evaluate(() => [...document.querySelectorAll('.modal .btn')].find(x => /START LEAGUE/.test(x.textContent)).click()); await p.waitForSelector('[data-act=cmSim][data-arg=season]'); await p.waitForTimeout(300);
  await walk(CM, 'cm '); await swipes(['today', 'league']);
  }
  await b.close(); srv.close(); assert.deepEqual([...new Set(bad)], []); assert(!fails.length, fails.length + ' problems\n' + fails.slice(0, 40).join('\n')); console.log('ok: ' + PAGES.length + ' career screens and ' + CM.length + ' commissioner screens (' + WHAT + ') on ' + S4.length + ' sizes, ' + AHEAD + ' seasons ahead');
})().catch(e => { console.error(String(e.message || e).slice(0, 6000)); process.exit(1); });
