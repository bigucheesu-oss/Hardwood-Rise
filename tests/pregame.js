// v95 the pregame walk-in: node tests/pregame.js [seasons ahead] [games] [first]. Real rosters (today's league or seasons
// ahead) are walked through the whole thing in a browser: in from the lot, down the tunnel to the floor (which has to turn
// you back), into the locker room, suited up, out of the tunnel, the shootaround and the intros. Home and away, unknowns
// and stars, short and tall, phones and a sideways screen. Nobody may leave the building or get stuck, every part must hand
// over to the next, and nothing may be left on the page at the end. Needs Playwright (NODE_PATH=$(npm root -g)).
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('node:assert/strict'), root = path.join(__dirname, '..');
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
const S = require(root + '/sim.js'), AHEAD = +process.argv[2] || 0, GAMES = +process.argv[3] || 3, FIRST = +process.argv[4] || 0, { chromium } = require('playwright');
const L = S.cmNew({ seed: 21 }); for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.mp3': 'audio/mpeg' }, SIZES = [[390, 844], [320, 568], [844, 390], [430, 932]];
(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }); await new Promise(k => srv.listen(0, k));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), bad = [];
  p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (/HR\.Pregame/.test(m.text())) bad.push(m.text()); }); p.on('response', r => { if (r.status() === 404) bad.push('404 ' + r.url()); });
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForFunction(() => window.HR && HR.UI && HR.Pregame); await p.evaluate(() => HR.Scene.sleep(true));
  const T = L.league.teams;
  for (let n = FIRST; n < FIRST + GAMES; n++) {
    const my = T[(n * 7) % T.length], opp = T[(n * 7 + 3) % T.length], card = t => ({ id: t.id, abbr: t.abbr, city: t.city, name: t.name, primary: t.primary, secondary: t.secondary }), men = t => t.roster.map(x => ({ id: x.id, name: x.name, number: x.number, pos: x.pos, look: x.look })), us = men(my), star = Object.assign({}, us[n % 5], { id: 'me', fame: [5, 95, 45, 70][n % 4], look: Object.assign({}, us[n % 5].look, { heightIn: [71, 88, 78][n % 3] }) }), home = n % 2 === 0, [w, h] = SIZES[n % 4];
    await p.setViewportSize({ width: w, height: h });
    const r = await p.evaluate(async o => {
      let end = null; HR.Pregame.run(Object.assign(o, { app: document.body, Snd: null, manual: true })).then(v => { end = v; }); const run = HR.Pregame.run; run.dbg = null; while (!run.dbg && !end) await new Promise(k => setTimeout(k, 30)); const D = run.dbg, out = { slaps: 0, parts: [], stuck: null, gate: 0, t: 0 }, big = document.querySelector('.pg-big'); if (!D) return { end };
      const tick = k => { for (let i = 0; i < k && !end && D.C; i++) { D.step(1 / 30); out.t += 1 / 30; const m = D.me; if (!isFinite(m.x + m.z)) throw new Error('lost him'); } }, part = (nm, max) => { let i = 0; while (D.ph !== nm && i++ < max) tick(1); if (D.ph !== nm) throw new Error('never got to ' + nm + ' from ' + D.ph); out.parts.push(nm); D.draw(); };
      const to = (x, z, max) => { let i = 0; for (; i < max; i++) { const m = D.me, dx = x - m.x, dz = z - m.z; if (Math.hypot(dx, dz) < 0.5) break; const a = Math.atan2(dx, dz) - (D.inp.fr == null ? D.C.yaw : D.inp.fr); D.inp.x = -Math.sin(a); D.inp.y = Math.cos(a); D.inp.m = 1; tick(1); out.slaps = Math.max(out.slaps, D.slaps); if (D.solid(m.x, m.z)) throw new Error('in a wall at ' + m.x.toFixed(2) + ',' + m.z.toFixed(2)); if (/GOTTA GET READY/.test(big.textContent)) out.gate = 1; } D.inp.m = 0; if (i >= max && z > -58) throw new Error('stuck at ' + D.me.x.toFixed(2) + ',' + D.me.z.toFixed(2) + ' on the way to ' + x + ',' + z); };
      try {
        part('walk', 5); tick(220); D.draw(); to(0, 2, 400); to(-0.4, -7.8, 300); to(-4, -7.9, 300); to(-7, -8.8, 300); D.draw(); to(-4, -8.4, 300); to(-1, -7.8, 300); to(5, -7.8, 400); to(1, -7.8, 400); to(0.4, -30, 700); to(0, -50, 600); to(0, -62, 330); D.draw(); if (D.me.z < -57.6) throw new Error('walked onto the floor'); to(0, -40, 600); to(0.3, -23, 500); to(4.2, -23, 300); to(6.6, -23, 300); const st = D.PH.walk.mine.stand; to(st[0], st[1], 400); tick(20); D.draw();
        const bt = document.querySelector('.pg-btn'); if (bt.style.display === 'none' || bt.textContent !== 'SUIT UP') throw new Error('no suit up button'); bt.click(); part('runout', 60); tick(60); D.draw(); to(0, -50, 400); D.draw(); let i = 0; while (D.ph === 'runout' && i++ < 300) { D.inp.x = 0; D.inp.y = 1; D.inp.m = 1; tick(1); } part('shoot', 60);
        for (let s = 0; s < 3; s++) { tick(100); D.PH.shoot.press(); tick(18); D.PH.shoot.release(); } out.shots = D.PH.shoot.shots; D.draw(); document.querySelector('.pg-sk button').click(); part('intro', 60); let k = 0; while (!end && k++ < 1500) { tick(1); if (k % 200 === 0) D.draw(); if (D.fade > 0.98 && k > 300) await new Promise(q => setTimeout(q, 0)); } out.intro = k / 30; await new Promise(q => setTimeout(q, 50));
      } catch (e) { out.err = e.message; }
      out.end = end; out.left = document.querySelectorAll('.pg').length; return out;
    }, { my: card(my), opp: card(opp), home, playoff: n % 5 === 4, label: 'Game ' + (n + 1), seed: n, me: star, us: us.slice(0, 5).map((x, i) => i === n % 5 ? Object.assign({}, x, { id: 'me' }) : x), roster: us.filter((x, i) => i !== n % 5), themRoster: men(opp), kit: { primary: my.primary, secondary: my.secondary }, oppKit: { primary: opp.primary, secondary: opp.secondary } });
    console.log(`${my.abbr} ${home ? 'vs' : 'at'} ${opp.abbr} ${w}x${h}`, JSON.stringify(r)); assert(!r.err, r.err); assert.equal(r.end, 'ok'); assert.equal(r.left, 0); assert.equal(r.parts.join(), 'walk,runout,shoot,intro'); assert(r.gate, 'nobody said you gotta get ready'); assert.equal(r.shots, 3); assert(r.intro > 8 && r.intro < 40);
  }
  await b.close(); srv.close(); assert.deepEqual(bad, []); console.log(`ok: ${GAMES} walk-ins, ${AHEAD} seasons ahead`);
})().catch(e => { console.error(e); process.exit(1); });
