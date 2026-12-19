// Hardwood Rise offline worker. The build fills in VERSION and FILES (every file the game uses).
// First visit online: every file is saved on the phone. After that the game opens from the phone, with or without internet.
const VERSION = '843c4653dfbb';
const FILES = [
"./",
"index.html",
"sprites.js",
"draft.js",
"voice.js",
"cityvoice.js",
"tendencies.js",
"coach.js",
"money.js",
"frontoffice.js",
"nicknames.js",
"origins.js",
"hall.js",
"sim.js",
"dynamite.js",
"tweeter.js",
"endorse.js",
"dribble.js",
"dribbleai.js",
"match.js",
"scene.js",
"simseason.js",
"tutorial.js",
"tutorial-liga.js",
"tutorial-chosen.js",
"gmsigs.js",
"signing.js",
"studio.js",
"dynshow.js",
"music.js",
"tweeterui.js",
"endorseui.js",
"arrival.js",
"city.js",
"stores.js",
"kicks.js",
"jewels.js",
"homes.js",
"designer.js",
"days.js",
"lovegfx.js",
"love.js",
"datepov.js",
"actscene.js",
"offday.js",
"ui.js",
"style.css",
"hall.css",
"music/chosen.mp3",
"music/crowd_bed.mp3",
"music/crowd_cheer.mp3",
"music/draft.mp3",
"music/liga.mp3",
"music/menu.mp3",
"music/tipoff.mp3",
"music/title.mp3",
"sfx/laugh_duke.mp3",
"sfx/laugh_tone.mp3",
"voice/c_hs.mp3",
"voice/c_known.mp3",
"voice/c_liga.mp3",
"voice/c_next.mp3",
"voice/c_open.mp3",
"voice/c_pfft.mp3",
"voice/c_sorry.mp3",
"voice/n1.mp3",
"voice/n10.mp3",
"voice/n11.mp3",
"voice/n2.mp3",
"voice/n3.mp3",
"voice/n4.mp3",
"voice/n5.mp3",
"voice/n6.mp3",
"voice/n7.mp3",
"voice/n8.mp3",
"voice/n9.mp3",
"voice/o_chosen.mp3",
"voice/o_liga.mp3",
"voice/o_normal.mp3",
"voice/r_c1a.mp3",
"voice/r_c1b.mp3",
"voice/r_c2.mp3",
"voice/r_c3.mp3",
"voice/r_l1a.mp3",
"voice/r_l1b.mp3",
"voice/r_l2.mp3",
"voice/r_l3.mp3",
"voice/r_n1a.mp3",
"voice/r_n1b.mp3",
"voice/r_n2_0.mp3",
"voice/r_n2_1.mp3",
"voice/r_n2_2.mp3",
"voice/r_n2_3.mp3",
"voice/r_n2_4.mp3",
"voice/r_n2_5.mp3",
"voice/r_n2_6.mp3",
"voice/r_n2_7.mp3",
"voice/r_n2_8.mp3",
"voice/r_n2_9.mp3",
"voice/r_n3.mp3",
"voice/r_n4.mp3",
"voice/city/cv_ag1.mp3",
"voice/city/cv_ag10.mp3",
"voice/city/cv_ag11.mp3",
"voice/city/cv_ag12.mp3",
"voice/city/cv_ag13.mp3",
"voice/city/cv_ag14.mp3",
"voice/city/cv_ag15.mp3",
"voice/city/cv_ag16.mp3",
"voice/city/cv_ag17.mp3",
"voice/city/cv_ag18.mp3",
"voice/city/cv_ag19.mp3",
"voice/city/cv_ag2.mp3",
"voice/city/cv_ag20.mp3",
"voice/city/cv_ag21.mp3",
"voice/city/cv_ag22.mp3",
"voice/city/cv_ag23.mp3",
"voice/city/cv_ag24.mp3",
"voice/city/cv_ag25.mp3",
"voice/city/cv_ag26.mp3",
"voice/city/cv_ag27.mp3",
"voice/city/cv_ag28.mp3",
"voice/city/cv_ag3.mp3",
"voice/city/cv_ag4.mp3",
"voice/city/cv_ag5.mp3",
"voice/city/cv_ag6.mp3",
"voice/city/cv_ag7.mp3",
"voice/city/cv_ag8.mp3",
"voice/city/cv_ag9.mp3",
"voice/city/cv_ba1.mp3",
"voice/city/cv_ba10.mp3",
"voice/city/cv_ba11.mp3",
"voice/city/cv_ba12.mp3",
"voice/city/cv_ba13.mp3",
"voice/city/cv_ba14.mp3",
"voice/city/cv_ba15.mp3",
"voice/city/cv_ba16.mp3",
"voice/city/cv_ba17.mp3",
"voice/city/cv_ba18.mp3",
"voice/city/cv_ba19.mp3",
"voice/city/cv_ba2.mp3",
"voice/city/cv_ba3.mp3",
"voice/city/cv_ba4.mp3",
"voice/city/cv_ba5.mp3",
"voice/city/cv_ba6.mp3",
"voice/city/cv_ba7.mp3",
"voice/city/cv_ba8.mp3",
"voice/city/cv_ba9.mp3",
"voice/city/cv_de1.mp3",
"voice/city/cv_de10.mp3",
"voice/city/cv_de11.mp3",
"voice/city/cv_de12.mp3",
"voice/city/cv_de13.mp3",
"voice/city/cv_de2.mp3",
"voice/city/cv_de3.mp3",
"voice/city/cv_de4.mp3",
"voice/city/cv_de5.mp3",
"voice/city/cv_de6.mp3",
"voice/city/cv_de7.mp3",
"voice/city/cv_de8.mp3",
"voice/city/cv_de9.mp3",
"voice/city/cv_ho1.mp3",
"voice/city/cv_ho10.mp3",
"voice/city/cv_ho11.mp3",
"voice/city/cv_ho12.mp3",
"voice/city/cv_ho13.mp3",
"voice/city/cv_ho14.mp3",
"voice/city/cv_ho2.mp3",
"voice/city/cv_ho3.mp3",
"voice/city/cv_ho4.mp3",
"voice/city/cv_ho5.mp3",
"voice/city/cv_ho6.mp3",
"voice/city/cv_ho7.mp3",
"voice/city/cv_ho8.mp3",
"voice/city/cv_ho9.mp3",
"voice/city/cv_je1.mp3",
"voice/city/cv_je10.mp3",
"voice/city/cv_je11.mp3",
"voice/city/cv_je12.mp3",
"voice/city/cv_je13.mp3",
"voice/city/cv_je14.mp3",
"voice/city/cv_je2.mp3",
"voice/city/cv_je3.mp3",
"voice/city/cv_je4.mp3",
"voice/city/cv_je5.mp3",
"voice/city/cv_je6.mp3",
"voice/city/cv_je7.mp3",
"voice/city/cv_je8.mp3",
"voice/city/cv_je9.mp3",
"voice/city/cv_sh1.mp3",
"voice/city/cv_sh10.mp3",
"voice/city/cv_sh11.mp3",
"voice/city/cv_sh12.mp3",
"voice/city/cv_sh13.mp3",
"voice/city/cv_sh14.mp3",
"voice/city/cv_sh2.mp3",
"voice/city/cv_sh3.mp3",
"voice/city/cv_sh4.mp3",
"voice/city/cv_sh5.mp3",
"voice/city/cv_sh6.mp3",
"voice/city/cv_sh7.mp3",
"voice/city/cv_sh8.mp3",
"voice/city/cv_sh9.mp3",
"vendor/fonts/03b2b5287817.woff2",
"vendor/fonts/04f6a677b990.woff2",
"vendor/fonts/28c6fc478d5a.woff2",
"vendor/fonts/390aa96748ee.woff2",
"vendor/fonts/4175c286a0bd.woff2",
"vendor/fonts/51eb05dfd2ad.woff2",
"vendor/fonts/65466e11d2b0.woff2",
"vendor/fonts/66f652a49d82.woff2",
"vendor/fonts/678e7347cd50.woff2",
"vendor/fonts/694ef762733e.woff2",
"vendor/fonts/7ad5b2239bd6.woff2",
"vendor/fonts/95d3252d25aa.woff2",
"vendor/fonts/a0e2420a6683.woff2",
"vendor/fonts/a329905f94d6.woff2",
"vendor/fonts/b3f56918e7db.woff2",
"vendor/fonts/b48007910ff8.woff2",
"vendor/fonts/b48af819f222.woff2",
"vendor/fonts/d185da329a04.woff2",
"vendor/fonts/d358a8a9cdf7.woff2",
"vendor/fonts/e54f8e4289da.woff2",
"vendor/fonts/e891ddf8a0d7.woff2",
"vendor/fonts/f1b0a36a3326.woff2",
"vendor/fonts/fonts.css",
"vendor/three.min.js",
"icons/apple-touch-icon.png",
"icons/icon-1024.png",
"icons/icon-192.png",
"icons/icon-512.png",
"manifest.webmanifest"
];
const CACHE = 'hardwood-rise-' + VERSION;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // one file at a time with a retry, so a weak signal doesn't fail the whole download
    for (const f of FILES) {
      if (await c.match(f)) continue;
      for (let i = 0; i < 3; i++) {
        try { const r = await fetch(f, { cache: 'reload' }); if (r.ok) { await c.put(f, r); break; } } catch (err) {}
      }
    }
    const missing = [];
    for (const f of FILES) if (!(await c.match(f))) missing.push(f);
    if (missing.length) throw new Error('missing ' + missing.length + ' files');
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('hardwood-rise-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Safari's music player asks for byte ranges; answer them from the saved file.
async function ranged(req, res) {
  const h = req.headers.get('range');
  if (!h) return res;
  const buf = await res.arrayBuffer(), size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(h);
  let start = 0, end = size - 1;
  if (m) {
    if (m[1] === '' && m[2] !== '') start = Math.max(0, size - +m[2]);
    else { start = +m[1] || 0; if (m[2] !== '') end = Math.min(+m[2], size - 1); }
  }
  return new Response(buf.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
    'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
    'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const key = req.mode === 'navigate' ? './' : req;
    const hit = await c.match(key, { ignoreSearch: true }) || await caches.match(key, { ignoreSearch: true });
    if (hit) return ranged(req, hit);
    try { return await fetch(req); }
    catch (err) { return req.mode === 'navigate' ? (await c.match('./')) : Response.error(); }
  })());
});
