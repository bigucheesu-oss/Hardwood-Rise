// v147 the menus in the real game: node tests/menus.js [seasons ahead] [shots folder] [all|career|cm]. The home screen, every place
// and every page of it on four phone sizes, career and commissioner: the home screen and the places fit one screen with room left
// to see where you are, every tile goes somewhere and the arrow comes back, nothing runs off the screen or is cut off, no text is
// smaller than 10px, no broken words. Needs Playwright (NODE_PATH=$(npm root -g)).
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('node:assert/strict'), root = path.join(__dirname, '..'), { chromium } = require('playwright');
const AHEAD = +process.argv[2] || 0, OUT = process.argv[3], WHAT = process.argv[4] || 'all', TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2' };
const PAGES = ['today', 'today:next', 'player', 'player:ratings', 'player:game', 'player:badges', 'player:stats', 'player:career', 'player:deals', 'player:settings', 'team', 'team:roster', 'team:playbook', 'team:coach', 'team:history', 'team:gm', 'team:pay',
  'league', 'league:standings', 'league:stars', 'league:leaders', 'league:moves', 'league:draft', 'league:history', 'city', 'tv', 'tv:desk', 'tv:news', 'park'], CM = ['today', 'league', 'league:standings', 'league:leaders', 'league:draft', 'teams', 'players', 'add', 'scores', 'tv', 'settings'];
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
  const look = () => p.evaluate(() => { const B = document.querySelector('#hub-body'), N = [...document.querySelectorAll('.snav .btn, .tile b, .chip b')], vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, t = B.innerText, small = new Set();
    const wide = [...B.querySelectorAll('*')].filter(e => { if (!vis(e) || e.closest('.st-scroll,.ticker')) return false; const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).slice(0, 3).map(e => e.className + '|' + e.textContent.slice(0, 30));
    const w = document.createTreeWalker(B, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement; if (w.currentNode.data.trim() && vis(e)) { const c = getComputedStyle(e), f = parseFloat(c.fontSize); if (f < (/Press Start/.test(c.fontFamily.split(',')[0]) ? 9 : 10)) small.add(f + ' ' + e.className + ' < ' + e.parentElement.className); } }
    return { wide, x: B.scrollWidth - B.clientWidth, cut: N.filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), small: [...small].slice(0, 5), broken: (/undefined|NaN|\[object|Infinity|\bnull\b|went wrong/.exec(t) || [''])[0], len: t.length, over: Math.round(B.scrollHeight - B.clientHeight), lv: B.closest('.scr').dataset.lv, open: Math.round((B.querySelector('.tabpage').getBoundingClientRect().top - B.getBoundingClientRect().top) / innerHeight * 100) }; });
  const fails = [], check = (ok, m) => { if (!ok) fails.push(m); }, good = async n => { const o = await look(); check(!o.wide.length && o.x <= 0 && !o.cut.length && !o.small.length && !o.broken && (o.len > 40 || /^(tv|park|city|cm )/.test(n)), n + ' ' + JSON.stringify(o)); if (o.lv !== 'page') check(o.over <= 1 && o.open >= 5, n + ' fits one screen and the room shows ' + JSON.stringify(o)); };
  const open = a => p.evaluate(a => { HR.UI.openSub(a); return HR.UI.at(); }, a), tap = q => p.evaluate(q => { document.querySelector(q).click(); return HR.UI.at(); }, q);
  const S4 = [[390, 844], [320, 568], [375, 667], [430, 932]];
  const walk = async (list, tag) => { for (const [w, h] of S4) { await p.setViewportSize({ width: w, height: h }); for (const a of list) { assert.equal(await open(a), a); await p.waitForTimeout(OUT && w === 390 ? 350 : 30); await good(tag + a + ' ' + w); if (OUT && w === 390) await p.screenshot({ path: path.join(OUT, tag.trim() + a.replace(':', '-') + '.png') });
    for (const s of await p.evaluate(() => [...document.querySelectorAll('.snav .btn[data-act=psub]')].map(b => b.dataset.arg))) { await p.evaluate(s => HR.UI.pickSub(s), s); assert.equal(await p.evaluate(() => document.querySelector('.snav .on').dataset.arg), s); await good(tag + a + ' ' + s + ' ' + w); } } } };
  // every tile that opens a place or a page does, and the arrow comes back to where the tile was
  const doors = async list => { await p.setViewportSize({ width: 390, height: 844 }); for (const a of list) { await open(a); for (const id of await p.evaluate(() => [...document.querySelectorAll('.tile[id]')].map(e => e.id))) { assert.equal('tab-' + (await tap('#' + id)).replace(':', '-'), id); assert.equal(await tap('.hb-back'), a, 'back from ' + id); } } };
  if (WHAT !== 'cm') {
    await walk(PAGES, ''); await doors(['today', 'player', 'team', 'league', 'tv']);
    // a card on a hidden part of a page can be opened; names from when there were tabs still work
    assert.equal(await p.evaluate(() => { HR.UI.openSub('player:game'); HR.UI.reveal(document.querySelector('.tn-card')); return document.querySelector('.snav .on').textContent; }), 'HABITS');
    for (const [a, b] of [['shop', 'city'], ['office', 'team:gm'], ['office:pay', 'team:pay'], ['career', 'player:career']]) assert.equal(await open(a), b);
    // tired, at the end of the season, in the playoffs and over the summer the home screen still fits
    const at = async (n, fn) => { await p.evaluate(fn); for (const [w, h] of S4) { await p.setViewportSize({ width: w, height: h }); for (const a of ['today', 'league', 'team', 'city']) { await open(a); await good(n + ' ' + a + ' ' + w); } } if (OUT) { await open('today'); await p.waitForTimeout(350); await p.screenshot({ path: path.join(OUT, 'state-' + n + '.png') }); } };
    await at('tired', () => { HR.UI.state.player.energy = 8; });
    await at('ready', () => { const S = HR.Sim, st = HR.UI.state; for (let k = 0; k < 200 && !S.seasonReady(st); k++) { st.player.energy = 100; const g = S.startGame(st); if (g) g.simToEnd(); } });
    await at('playoffs', () => HR.Sim.endRegularSeason(HR.UI.state)); if (await p.evaluate(() => !!HR.Sim.playoffView(HR.UI.state))) { await open('league:playoffs'); await good('bracket'); }
  }
  // the commissioner's places
  if (WHAT !== 'career') {
    await p.evaluate(() => HR.UI.goTitle()); await p.evaluate(() => document.querySelector('[data-act=cmGo]').click()); await p.waitForSelector('.cm-intro'); await p.evaluate(() => [...document.querySelectorAll('.modal .btn')].find(x => /START LEAGUE/.test(x.textContent)).click()); await p.waitForSelector('[data-act=cmSim][data-arg=season]'); await p.waitForTimeout(300);
  await walk(CM, 'cm '); await doors(['today', 'league']);
  }
  await b.close(); srv.close(); assert.deepEqual([...new Set(bad)], []); assert(!fails.length, fails.length + ' problems\n' + fails.slice(0, 40).join('\n')); console.log('ok: ' + PAGES.length + ' career screens and ' + CM.length + ' commissioner screens (' + WHAT + ') on ' + S4.length + ' sizes, ' + AHEAD + ' seasons ahead');
})().catch(e => { console.error(String(e.message || e).slice(0, 6000)); process.exit(1); });
