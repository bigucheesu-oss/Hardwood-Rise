// Hardwood Rise offline worker. The build fills in VERSION and FILES ({path: sha256 prefix} for every file the game uses).
// First visit online: every file is saved on the phone. After that the game opens from the phone, with or without internet.
// v53 updates: a new version downloads only the files that changed (others are copied from the saved copy), checks each
// download against its hash, and then waits. The page switches to it at launch, or shows a "tap to update" banner.
const VERSION = 'd5c1a0cde096';
const FILES = {
"./": "f253323f1cc8d9dc",
"index.html": "f253323f1cc8d9dc",
"sprites.js": "fc2ed10656b58e61",
"draft.js": "bf819255e8c7a9ff",
"voice.js": "4ac962d8e134aa9b",
"cityvoice.js": "8e8243bf0560dd25",
"tendencies.js": "be663585088ab1ee",
"badges.js": "3b4c780326432f7b",
"coach.js": "774e2dacb08abc3d",
"money.js": "73147d207ed8f77c",
"loyalty.js": "987e92706c752b4f",
"wants.js": "0b46ebc87c9734ba",
"frontoffice.js": "172e8d4d31557477",
"nicknames.js": "2680f725732dcd7a",
"origins.js": "0d2a72753bd33383",
"hall.js": "ce074e610eb9c3d4",
"history.js": "c92e2463bfed46ff",
"stories.js": "cb35e021c0435c3a",
"saves.js": "77901d2e7e0ba578",
"tools.js": "bcbe5cbe68f7539e",
"impact.js": "74fb9b4defc40193",
"looks.js": "59787450532b2048",
"collegedata.js": "e4eb948100a94d96",
"college.js": "bebc82d014725e5b",
"collegestory.js": "583335ad14da5f14",
"compare.js": "425b388e260aeece",
"sim.js": "7abed955115cb51f",
"dynamite.js": "9c2daf6f4eff496b",
"tweeter.js": "c26397ee110c3ba5",
"endorse.js": "847d6764db123715",
"dribble.js": "c1c1eab32003c20c",
"dribbleai.js": "282327112621b7c1",
"match.js": "eb423f90ee950726",
"contest.js": "243d858130990544",
"moments.js": "d2742407d25af382",
"bowl.js": "dec0d05446635216",
"scene.js": "0af2c9face9b69ca",
"simseason.js": "68e71d89ce02de6a",
"tutorial.js": "031723e458631d0d",
"tutorial-liga.js": "8f179dc0eef7368f",
"tutorial-chosen.js": "91687f2179a4c63d",
"gmsigs.js": "ef6fb29ba707230b",
"signing.js": "324c78008bd901f3",
"studio.js": "6b4f085dfc3395ed",
"dynshow.js": "4853ba16fd91bb6d",
"music.js": "10ac6bea09d0e5f2",
"tweeterui.js": "40a4d047cd80f4e6",
"endorseui.js": "59b040e993b02d17",
"arrival.js": "b0c8a4d7fd3b6cae",
"city.js": "5a4ead54c47f2138",
"stores.js": "b27e54267aa57295",
"kicks.js": "4ec9eb35889614fa",
"jewels.js": "8fd1e97e9f50af73",
"homes.js": "9d993b16d94f713e",
"designer.js": "83caa358af2d7317",
"days.js": "209ef269adbe026e",
"challenge.js": "55926bbe254ccc08",
"lovegfx.js": "d0434d814716765a",
"figure.js": "be544f5e82126bc8",
"figdraw.js": "e8d1b03a77fa1412",
"dateplaces.js": "06d3aac3eae8a4a6",
"dateview.js": "61d5700cf45a8d00",
"lovetext.js": "c1777e84bfd439e3",
"lovearcs.js": "a5647fcdc80f8a96",
"love.js": "77a0d0fe1b9f7c1a",
"lovedates.js": "1d7dd3802cdcfe22",
"datepov.js": "2207462ffb2e5c11",
"playsim.js": "0b101163c4c40e23",
"arcade.js": "9a38584ce1ec652f",
"play.js": "80848ab0986f100e",
"actscene.js": "8ee7783fc7957679",
"loveui.js": "3fa3a757a59078ea",
"practice.js": "36a8bf34b6cf51f7",
"beats.js": "fa91c653ed14fe41",
"songtext.js": "7d51dfcf08a59858",
"songs.js": "2745c5fdd182e976",
"messages.js": "6ece6fe1ebbd862f",
"session.js": "4ebf7f20709736d3",
"phone.js": "8c7aecd1d356ee6b",
"offday.js": "3990b96ef4cd77e2",
"awards.js": "4b86854945d8be8b",
"lottery.js": "5af264de13c0e559",
"tour.js": "7bd9a4cc60896283",
"backstage.js": "8a5f4e9ccedd1eb3",
"pregame.js": "4f631c92b522a9e5",
"collegeui.js": "010129e8aacd3e27",
"courtsound.js": "499309e15b3d6095",
"historyui.js": "0d2efd855942098c",
"ui.js": "e69e4f4abaf78f1e",
"style.css": "f06f1659f55f2e86",
"hall.css": "284987ed2b251c2b",
"history.css": "00a1bf39d7d2952b",
"hub.css": "2e200cd0e81f83a7",
"music/arena.mp3": "ebc129d0dcc1ac03",
"music/chosen.mp3": "f2426b747af2d21d",
"music/crowd_bed.mp3": "1a8560e8129673b4",
"music/crowd_cheer.mp3": "6f1719ff6353d999",
"music/draft.mp3": "e978c2437a1f898d",
"music/liga.mp3": "48fae2d70a430c6e",
"music/menu.mp3": "fab8ff315511a496",
"music/tipoff.mp3": "0009546ecdeea5db",
"music/title.mp3": "9f8aeded02a3cb12",
"sfx/chant_anchors.mp3": "2278a770b1888892",
"sfx/chant_bison.mp3": "5182473cbe130fe2",
"sfx/chant_boars.mp3": "c6a2a5c6e1def328",
"sfx/chant_charge.mp3": "32cea57311f1e0e0",
"sfx/chant_comets.mp3": "997aaa5f68e622b9",
"sfx/chant_condors.mp3": "5ab95f29f2336ad6",
"sfx/chant_corsairs.mp3": "1adff37848085da4",
"sfx/chant_coyotes.mp3": "174584949b370d11",
"sfx/chant_crocs.mp3": "4a91371d80a3c574",
"sfx/chant_de.mp3": "55f8e6eba91726cb",
"sfx/chant_foxes.mp3": "127498f0da40ad89",
"sfx/chant_go.mp3": "bb78c1911078557e",
"sfx/chant_golems.mp3": "e070db65571a0799",
"sfx/chant_gulls.mp3": "b2f707c324ca6ff9",
"sfx/chant_herons.mp3": "eb05e6e8e1e28a28",
"sfx/chant_kites.mp3": "b8d516fb3d467894",
"sfx/chant_krakens.mp3": "331ddc508b172f8f",
"sfx/chant_lanterns.mp3": "fd94e3a5ad2b5ed9",
"sfx/chant_meteors.mp3": "7e1b9e0d4d7ed775",
"sfx/chant_monarchs.mp3": "1923c874ac043a64",
"sfx/chant_mvp.mp3": "a2e3de25b5bd8d02",
"sfx/chant_narwhals.mp3": "8f3577da10ecd894",
"sfx/chant_owls.mp3": "079d69bcdcd714f4",
"sfx/chant_phantoms.mp3": "f5a522872c6a0a9a",
"sfx/chant_rattlers.mp3": "546b96ac8a176981",
"sfx/chant_rhinos.mp3": "ffbb4f52f7725653",
"sfx/chant_scorpions.mp3": "59e9a9c225a72173",
"sfx/chant_stags.mp3": "fde3b4c89d30bf30",
"sfx/chant_stingrays.mp3": "0305ae42bb18893a",
"sfx/chant_sundogs.mp3": "b702a6006aea3c51",
"sfx/chant_tides.mp3": "3239a468d308ef86",
"sfx/chant_volts.mp3": "9ef80ad74daaab9f",
"sfx/chant_wraiths.mp3": "e10b51deaf0cc8fe",
"sfx/chant_yetis.mp3": "6a89b633d690dbd7",
"sfx/court.mp3": "a07223bab5b8c546",
"sfx/crowd.mp3": "73620f286deb96c9",
"sfx/crowd_bed2.mp3": "ba3799d564dfe53c",
"sfx/laugh_duke.mp3": "d4a5a582b167bcd5",
"sfx/laugh_tone.mp3": "c77e889726560a16",
"voice/c_hs.mp3": "132f8ce3e5b097a0",
"voice/c_known.mp3": "04bf4a7e3f84c546",
"voice/c_liga.mp3": "9b04b20df899d64b",
"voice/c_next.mp3": "3dcedfbe522a26f7",
"voice/c_open.mp3": "80d19f51c8bedd63",
"voice/c_pfft.mp3": "bf1c06337de9d488",
"voice/c_sorry.mp3": "10b18c603ffdc7d2",
"voice/n1.mp3": "bfc7f381fa13498d",
"voice/n10.mp3": "0dc7bb4785bb1277",
"voice/n11.mp3": "d87f524f8bf6166a",
"voice/n2.mp3": "727e46513d4f8933",
"voice/n3.mp3": "9cc99885796b5c11",
"voice/n4.mp3": "3308e7ae1df9b59d",
"voice/n5.mp3": "f3498c48f950576e",
"voice/n6.mp3": "48379072ecf04ded",
"voice/n7.mp3": "5b0f2a9f164c741e",
"voice/n8.mp3": "6be789d48b491669",
"voice/n9.mp3": "b9ea290fea1b63eb",
"voice/o_chosen.mp3": "192470b968289937",
"voice/o_liga.mp3": "6b664c701b5be800",
"voice/o_normal.mp3": "a4c736d4a5be5461",
"voice/pa_home.mp3": "bcb68c942675ed84",
"voice/pa_road.mp3": "0ecb627661139bf9",
"voice/r_c1a.mp3": "30e7018fd0485019",
"voice/r_c1b.mp3": "fd7cbd5bb1207da4",
"voice/r_c2.mp3": "301a7e40199576cf",
"voice/r_c3.mp3": "d817f84f1d822f1e",
"voice/r_l1a.mp3": "751fb99b51b000e4",
"voice/r_l1b.mp3": "3f4123630fd48190",
"voice/r_l2.mp3": "75a815ad5a370d91",
"voice/r_l3.mp3": "22713f25176a90a6",
"voice/r_n1a.mp3": "1ad2a0899418bca4",
"voice/r_n1b.mp3": "2cf6e3c0f22a6dfc",
"voice/r_n2_0.mp3": "7f35b2edf6769c09",
"voice/r_n2_1.mp3": "9f3f32a88942dae3",
"voice/r_n2_2.mp3": "5037a556a7f6f30c",
"voice/r_n2_3.mp3": "087bc4cd8ae7baea",
"voice/r_n2_4.mp3": "72143ab7a83c3b5d",
"voice/r_n2_5.mp3": "1599427f13c88f03",
"voice/r_n2_6.mp3": "465766ff6a330dc7",
"voice/r_n2_7.mp3": "955b9e2c68868062",
"voice/r_n2_8.mp3": "d91ddf0326c5b480",
"voice/r_n2_9.mp3": "d33843dafca6195c",
"voice/r_n3.mp3": "bd6ff8fd8ce20778",
"voice/r_n4.mp3": "3936cc5ff1124c90",
"voice/city/cv_ag1.mp3": "6454870668d51576",
"voice/city/cv_ag10.mp3": "d7b5c3cb43493f73",
"voice/city/cv_ag11.mp3": "6a387716d7469400",
"voice/city/cv_ag12.mp3": "548d882b819819fc",
"voice/city/cv_ag13.mp3": "0561c7b7b8cc1673",
"voice/city/cv_ag14.mp3": "a82058691530286c",
"voice/city/cv_ag15.mp3": "d92bb645007a032e",
"voice/city/cv_ag16.mp3": "ce4d430c81034bf1",
"voice/city/cv_ag17.mp3": "6b60502046bd54bd",
"voice/city/cv_ag18.mp3": "f56efb96cb42c5e7",
"voice/city/cv_ag19.mp3": "755c24b38a7e8927",
"voice/city/cv_ag2.mp3": "0386edc7295d350a",
"voice/city/cv_ag20.mp3": "153648cfddc017c2",
"voice/city/cv_ag21.mp3": "7f593c0775ac2043",
"voice/city/cv_ag22.mp3": "efb177808d144429",
"voice/city/cv_ag23.mp3": "12563e8b8aba7f48",
"voice/city/cv_ag24.mp3": "2c053f74c85e4e3d",
"voice/city/cv_ag25.mp3": "9c498fa7d31a586b",
"voice/city/cv_ag26.mp3": "b790df0605471598",
"voice/city/cv_ag27.mp3": "75ad0813593883df",
"voice/city/cv_ag28.mp3": "16562de646c76df1",
"voice/city/cv_ag3.mp3": "e83171ee7316b0af",
"voice/city/cv_ag4.mp3": "5c3345c61dfb9d2b",
"voice/city/cv_ag5.mp3": "f034129c6685b259",
"voice/city/cv_ag6.mp3": "ecc7d3fdb3555faf",
"voice/city/cv_ag7.mp3": "e34eb626f50b69bf",
"voice/city/cv_ag8.mp3": "f9a6997364e6292b",
"voice/city/cv_ag9.mp3": "160fe07b8134ecba",
"voice/city/cv_ba1.mp3": "92be646d21349dba",
"voice/city/cv_ba10.mp3": "207e5a84b1d37523",
"voice/city/cv_ba11.mp3": "7afd47f44f9950fa",
"voice/city/cv_ba12.mp3": "e69696ea7667db3b",
"voice/city/cv_ba13.mp3": "801ec37886af941b",
"voice/city/cv_ba14.mp3": "1c7dd2fda98368b3",
"voice/city/cv_ba15.mp3": "138e49a197381a65",
"voice/city/cv_ba16.mp3": "80c0a18fd241f9a3",
"voice/city/cv_ba17.mp3": "428aa0d56e086c09",
"voice/city/cv_ba18.mp3": "32078878fc599777",
"voice/city/cv_ba19.mp3": "d83c58cdb74149b2",
"voice/city/cv_ba2.mp3": "d3ceeba4e740736b",
"voice/city/cv_ba3.mp3": "c6fab04b615fdd28",
"voice/city/cv_ba4.mp3": "3e91ee50e142a677",
"voice/city/cv_ba5.mp3": "4b16f7fb20500643",
"voice/city/cv_ba6.mp3": "bd0d4d47fc6131fb",
"voice/city/cv_ba7.mp3": "eefa9b05a5deb577",
"voice/city/cv_ba8.mp3": "434058e615c0d940",
"voice/city/cv_ba9.mp3": "cd66543428eac26e",
"voice/city/cv_de1.mp3": "1105764a42eabaea",
"voice/city/cv_de10.mp3": "624fccd2fd2dd95a",
"voice/city/cv_de11.mp3": "083cb5de4c675e53",
"voice/city/cv_de12.mp3": "fce545c257cfe7ac",
"voice/city/cv_de13.mp3": "4944771b9b973464",
"voice/city/cv_de2.mp3": "d87956d776f96653",
"voice/city/cv_de3.mp3": "7ad68ba21fe96da2",
"voice/city/cv_de4.mp3": "a51e734825da3b43",
"voice/city/cv_de5.mp3": "b1ebb6979c64bb92",
"voice/city/cv_de6.mp3": "64dd344301a4dee8",
"voice/city/cv_de7.mp3": "a141d3d114d5d140",
"voice/city/cv_de8.mp3": "01df2795edab82b8",
"voice/city/cv_de9.mp3": "887ac00729c96d2c",
"voice/city/cv_ho1.mp3": "fef839854709e137",
"voice/city/cv_ho10.mp3": "f21941e53e9e001e",
"voice/city/cv_ho11.mp3": "8ec829dd2eb4061a",
"voice/city/cv_ho12.mp3": "887827d11b08e388",
"voice/city/cv_ho13.mp3": "20252911a8624304",
"voice/city/cv_ho14.mp3": "6758ae018ab85b5e",
"voice/city/cv_ho2.mp3": "ed86d6bc5e16bd06",
"voice/city/cv_ho3.mp3": "91b1c3d19d7aeeff",
"voice/city/cv_ho4.mp3": "54ad4cd36b57d7c3",
"voice/city/cv_ho5.mp3": "1048e6a9f5c889b3",
"voice/city/cv_ho6.mp3": "f366164a40de1dc9",
"voice/city/cv_ho7.mp3": "c3298809b476c043",
"voice/city/cv_ho8.mp3": "4127ff96d26e23e3",
"voice/city/cv_ho9.mp3": "7e11fe26d3bd80a3",
"voice/city/cv_je1.mp3": "b22cd33752a19c71",
"voice/city/cv_je10.mp3": "8c4f7b03c7e5a7c1",
"voice/city/cv_je11.mp3": "4320faa9564ee812",
"voice/city/cv_je12.mp3": "d889e449b42f9050",
"voice/city/cv_je13.mp3": "0cfe8fc1ecc6e547",
"voice/city/cv_je14.mp3": "71ba26daa2b07fd5",
"voice/city/cv_je2.mp3": "af9945ee442e2d33",
"voice/city/cv_je3.mp3": "9ec6de789a9d8b6f",
"voice/city/cv_je4.mp3": "3362cb5c97167325",
"voice/city/cv_je5.mp3": "d99e47237df1677c",
"voice/city/cv_je6.mp3": "33401e6517feaec0",
"voice/city/cv_je7.mp3": "369094a1093845a3",
"voice/city/cv_je8.mp3": "aee070c5f9b0c65e",
"voice/city/cv_je9.mp3": "edad3f8d63bebecd",
"voice/city/cv_sh1.mp3": "bf8a05559dea767e",
"voice/city/cv_sh10.mp3": "10598c5860c9be88",
"voice/city/cv_sh11.mp3": "07614a32931d2c48",
"voice/city/cv_sh12.mp3": "d342af90d997dcc9",
"voice/city/cv_sh13.mp3": "cd53ec7c948e9c07",
"voice/city/cv_sh14.mp3": "ddf7f8c62e35f033",
"voice/city/cv_sh2.mp3": "b92b27623fca17e8",
"voice/city/cv_sh3.mp3": "85f34990b2de0fc8",
"voice/city/cv_sh4.mp3": "3687a0943c753a38",
"voice/city/cv_sh5.mp3": "b41357e5dd01b01d",
"voice/city/cv_sh6.mp3": "88d46b2abce25c94",
"voice/city/cv_sh7.mp3": "885c3674d640d899",
"voice/city/cv_sh8.mp3": "cc0562ac20ea5781",
"voice/city/cv_sh9.mp3": "e66325e3e360b8bc",
"video/bloxi-do-your-thing.mp4": "336b18bf84e8081d",
"video/swish-we-do-it-different.mp4": "ae1898dcf692cbc0",
"video/vest-eyes-up-here.mp4": "09bfe6f142e4beb9",
"video/bloxi-poster.jpg": "7ed8d90f2dad9e8b",
"video/swish-poster.jpg": "6b8f81ccf059db3c",
"video/vest-poster.jpg": "5099a26f2f8483f3",
"vendor/fonts/03b2b5287817.woff2": "0c1655655b5a1fa1",
"vendor/fonts/04f6a677b990.woff2": "0f2216c1b7bf13b7",
"vendor/fonts/28c6fc478d5a.woff2": "5bc49d41f32810a1",
"vendor/fonts/390aa96748ee.woff2": "241d0840af819ac1",
"vendor/fonts/4175c286a0bd.woff2": "5b109787a8340d76",
"vendor/fonts/51eb05dfd2ad.woff2": "0276a1c025cd6c8b",
"vendor/fonts/65466e11d2b0.woff2": "3c4afe957dfc7f8a",
"vendor/fonts/66f652a49d82.woff2": "73f94496e8103658",
"vendor/fonts/678e7347cd50.woff2": "a2f92ada1d0eaf10",
"vendor/fonts/694ef762733e.woff2": "50c25f3210bca008",
"vendor/fonts/7ad5b2239bd6.woff2": "960aaed3bedcba7e",
"vendor/fonts/95d3252d25aa.woff2": "3d05f28995376b82",
"vendor/fonts/a0e2420a6683.woff2": "72b641c5c922703e",
"vendor/fonts/a329905f94d6.woff2": "3e1ea894dba11389",
"vendor/fonts/b3f56918e7db.woff2": "e3e520cb7468f2ef",
"vendor/fonts/b48007910ff8.woff2": "34f700a0f2731165",
"vendor/fonts/b48af819f222.woff2": "42144b97bd2942ea",
"vendor/fonts/d185da329a04.woff2": "d55f5f9f9adf4928",
"vendor/fonts/d358a8a9cdf7.woff2": "cc9b52b889858c42",
"vendor/fonts/e54f8e4289da.woff2": "c508fbb0fcf9944e",
"vendor/fonts/e891ddf8a0d7.woff2": "c434a60a1f131cda",
"vendor/fonts/f1b0a36a3326.woff2": "7c32b2ff4e849926",
"vendor/fonts/fonts.css": "87f9681bed9d28b4",
"vendor/fonts/hardwood-text-OFL.txt": "436d5836064cec79",
"vendor/fonts/hardwood-text-latin-ext.woff2": "6ae2e072e4f43494",
"vendor/fonts/hardwood-text-latin.woff2": "6e3bcf2bc4efafc8",
"vendor/three.min.js": "9274bbcec8d96168",
"icons/apple-touch-icon.png": "ed6e35434597c414",
"icons/icon-1024.png": "a8b0d43157ee8875",
"icons/icon-192.png": "d30c3104ed22cdf9",
"icons/icon-512.png": "2ffd3f6acc271ae9",
"manifest.webmanifest": "a6d150ba875e3db9"
};
const CACHE = 'hardwood-rise-' + VERSION;
const HASH_HDR = 'x-hr-hash';

async function sha(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(d.slice(0, 8), b => b.toString(16).padStart(2, '0')).join('');
}
async function stamp(buf, res, h) {
  const headers = new Headers();
  headers.set('Content-Type', res.headers.get('Content-Type') || 'application/octet-stream');
  headers.set(HASH_HDR, h);
  return new Response(buf, { status: 200, headers });
}
// an earlier saved copy of this exact file, if any
async function fromOld(path, h) {
  for (const k of await caches.keys()) {
    if (!k.startsWith('hardwood-rise-') || k === CACHE) continue;
    const r = await (await caches.open(k)).match(path);
    if (r && r.headers.get(HASH_HDR) === h) return r;
  }
  return null;
}
async function getOne(c, path, h) {
  const have = await c.match(path);
  if (have && have.headers.get(HASH_HDR) === h) return true;
  const old = await fromOld(path, h);
  if (old) { await c.put(path, old); return true; }
  const url = path === './' ? './?v=' + h : path + '?v=' + h;   // new address per version, so no stale copy is served
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) continue;
      const buf = await r.arrayBuffer();
      if (await sha(buf) !== h) continue;                         // half-deployed or stale file: try again
      await c.put(path, await stamp(buf, r, h));
      return true;
    } catch (err) { /* weak signal: retry */ }
  }
  return false;
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const list = Object.keys(FILES);
    let next = 0, bad = 0;
    const worker = async () => { while (next < list.length) { const p = list[next++]; if (!(await getOne(c, p, FILES[p]))) bad++; } };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    if (bad) throw new Error(bad + ' files did not download');   // keep the current version; the next check tries again
    // first install (nothing saved yet), or replacing the first offline build (whose page can't show the banner):
    // take over now. Later updates wait for the page to say when.
    let legacy = false;
    const olds = (await caches.keys()).filter(k => k.startsWith('hardwood-rise-') && k !== CACHE);
    for (const k of olds) { const r = await (await caches.open(k)).match('./'); if (r && !r.headers.get(HASH_HDR)) legacy = true; }
    if (!olds.length || legacy) await self.skipWaiting();
  })());
});

self.addEventListener('message', e => { if (e.data === 'hr-skip-waiting') self.skipWaiting(); });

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
